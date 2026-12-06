using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Services;
using Playhub.Shared;

namespace GamingMode.Services;

// Mark IV, 3.4.3 (docs/eternal/UPDATES.md): Core updates itself from the TV, never the desktop.
//
//   GET  /core/update/state     what is waiting (version, release notes), where an install stands (downloading,
//                               starting), the last outcome the setup wrote, and the previous Core kept for going back.
//   POST /core/update/check     reads the release again (3.4.6: force=1 always asks GitHub, at most every 15 seconds).
//   POST /core/update/install   never during a game: downloads Core-Setup.exe from the published release, checks its
//                               size, SHA-256 (required here: nobody watches the download) and shape, then runs it with
//                               --update --unattended, detached. The setup stops this agent, keeps the previous version
//                               (SAFETY-NET.md), installs, starts the agent again and writes core-update-result.json.
//   POST /core/update/rollback  the previous Core, from Big Picture (confirm=1), the same checks as Core Repair's.
//
// Nothing here opens a window: the setup runs with no window and no prompt; a kept setup older than 3.4.3 (which still
// shows one) is hidden and closed by LegacySetupWatcher once its install is done.
internal sealed partial class MarkIIIHost
{
	private readonly object _coreUpdateGate = new();
	private string _coreUpdateStage = "idle"; // idle, downloading, verifying, starting, failed
	private double _coreUpdateProgress;
	private string? _coreUpdateError;
	private string? _coreUpdateVersion;

	private object CoreUpdateView(PlayhubUpdateService.UpdateInfo? info, bool known)
	{
		CoreUpdateResult? result = CoreUpdateFlow.Read(_paths.ConfigDirectory);
		CoreRollbackEntry? kept = null;
		try { kept = CoreRollback.Offer(RollbackRoot(), EternalRelease.Version); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { kept = null; }
		string current = EternalRelease.Version;
		bool available = info?.IsNewer == true && !string.IsNullOrWhiteSpace(info.DownloadUrl);
		string? blocked = available ? CoreUpdateFlow.CanInstall(EternalRelease.UpdateRepository, current, info!.LatestVersion, info.DownloadUrl, info.DownloadSize, info.Sha256Digest) : null;
		lock (_coreUpdateGate)
		{
			return new
			{
				current,
				known,
				available,
				version = available ? info!.LatestVersion : null,
				notes = available ? Trim(info!.Notes, 6000) : null,
				size = available ? info!.DownloadSize : 0,
				installable = available && blocked is null,
				blocked,
				stage = _coreUpdateStage,
				progress = Math.Round(_coreUpdateProgress, 3),
				error = _coreUpdateError,
				installing = _coreUpdateVersion,
				gameRunning = GameRunning(),
				result = result is not null && CoreUpdateFlow.Fresh(result, current, DateTimeOffset.Now)
					? new { version = result.Version, from = result.From, ok = result.Ok, error = result.Error, rollback = result.Rollback, at = result.At } : null,
				previous = kept is null ? null : new { version = kept.Version },
				// Mark IV safety net: the data backup that goes back together with that version (MarkIIIHost.SafetyNet.cs).
				previousData = kept is null || BackupForVersion(kept.Version) is not { } data ? null : new { name = data.Name, at = data.CreatedAt },
				dataRestore = RestoreView(),
			};
		}
	}

	private static string? Trim(string? text, int max) => string.IsNullOrWhiteSpace(text) ? null : text.Length <= max ? text : text[..max];

	private void MapCoreUpdate(WebApplication app)
	{
		app.MapGet("/core/update/state", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			var notice = PlayhubUpdateNotice.Shared;
			if (notice is null) return Results.Json(CoreUpdateView(null, false));
			// Answers at once: a check still running is reported as not known yet, never waited for here.
			// 3.4.6: the Updates page opening asks GitHub again when the last answer is older than 5 minutes (the previous
			// answer shows meanwhile).
			notice.Refresh(PlayhubUpdateNotice.DashboardFreshMs);
			(bool known, PlayhubUpdateService.UpdateInfo? info) = notice.Peek();
			await Task.CompletedTask.ConfigureAwait(false);
			return Results.Json(CoreUpdateView(info, known));
		}));
		app.MapPost("/core/update/check", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			var notice = PlayhubUpdateNotice.Shared;
			if (notice is null) return Results.Json(CoreUpdateView(null, false));
			// 3.4.6: Check again always asks GitHub (no 30-minute memory), at most once every 15 seconds.
			if (context.Request.Query["force"].ToString() == "1") notice.Force();
			PlayhubUpdateService.UpdateInfo? info = await notice.Read().ConfigureAwait(false);
			return Results.Json(CoreUpdateView(info, true));
		}));
		app.MapPost("/core/update/install", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			var notice = PlayhubUpdateNotice.Shared;
			PlayhubUpdateService.UpdateInfo? info = notice is null ? null : await notice.Read().ConfigureAwait(false);
			if (info is null) return Results.Json(new { ok = false, error = "offline" });
			string? blocked = CoreUpdateFlow.CanInstall(EternalRelease.UpdateRepository, EternalRelease.Version, info.LatestVersion, info.DownloadUrl, info.DownloadSize, info.Sha256Digest);
			if (blocked is not null) return Results.Json(new { ok = false, error = blocked });
			lock (_coreUpdateGate)
			{
				if (_coreUpdateStage is "downloading" or "verifying" or "starting") return Results.Json(new { ok = false, error = "busy" });
				_coreUpdateStage = "downloading"; _coreUpdateProgress = 0; _coreUpdateError = null; _coreUpdateVersion = info.LatestVersion;
			}
			_ = Task.Run(() => InstallCoreUpdateAsync(info));
			return Results.Json(new { ok = true, started = "download", version = info.LatestVersion }, statusCode: 202);
		}));
		app.MapPost("/core/update/rollback", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (GameRunning()) return Results.Json(new { ok = false, reason = "game-running" });
			return RollbackCore(context);
		}));
	}

	private void CoreUpdateFailed(string code)
	{
		lock (_coreUpdateGate) { _coreUpdateStage = "failed"; _coreUpdateError = code; }
	}

	private async Task InstallCoreUpdateAsync(PlayhubUpdateService.UpdateInfo info)
	{
		string path;
		try
		{
			var progress = new Progress<PlayhubUpdateService.DownloadProgress>(step => { lock (_coreUpdateGate) _coreUpdateProgress = step.Fraction; });
			path = await new PlayhubUpdateService().DownloadInstallerAsync(info, progress).ConfigureAwait(false);
		}
		catch (Exception error)
		{
			_logger.Error($"Core update: Core {info.LatestVersion} could not be downloaded.", error);
			CoreUpdateFailed(error is InvalidDataException && error.Message.Contains("SHA-256", StringComparison.OrdinalIgnoreCase) ? "sha256"
				: error is InvalidDataException ? "size" : "download");
			return;
		}
		lock (_coreUpdateGate) { _coreUpdateStage = "verifying"; _coreUpdateProgress = 1; }
		// The download already compared size and SHA-256 while it wrote; checked once more right before it runs.
		string? bad = CoreUpdateFlow.Verify(path, info.DownloadSize, info.Sha256Digest);
		if (bad is not null)
		{
			_logger.Info($"Core update: the download of Core {info.LatestVersion} failed Core's checks ({bad}); nothing was run.");
			try { File.Delete(path); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
			CoreUpdateFailed(bad);
			return;
		}
		if (GameRunning())
		{
			// A game started while the file downloaded: never install over a running game. The file stays for the retry.
			CoreUpdateFailed("game-running");
			return;
		}
		lock (_coreUpdateGate) _coreUpdateStage = "starting";
		if (!StartSetup(path, CoreUpdateFlow.UpdateArguments, info.LatestVersion, legacy: false))
		{
			CoreUpdateFailed("start-failed");
			return;
		}
		_logger.Info($"Core update: Core {info.LatestVersion} downloaded and checked ({CoreUpdateFlow.Digest(info.Sha256Digest)}); the setup runs unattended.");
	}

	// Starts a Core setup detached with no window. `legacy`: a kept setup older than 3.4.3 shows its window even with
	// --unattended; a hidden watcher moves it off screen, hides it and closes it once the install is done.
	private bool StartSetup(string installer, string arguments, string version, bool legacy)
	{
		try
		{
			using Process? setup = Process.Start(new ProcessStartInfo(installer, arguments)
			{
				UseShellExecute = false,
				CreateNoWindow = true,
				WindowStyle = ProcessWindowStyle.Hidden,
				WorkingDirectory = Path.GetDirectoryName(installer) ?? "",
			});
			if (setup is null) return false;
			if (legacy) LegacySetupWatcher(setup.Id, version);
			return true;
		}
		catch (Exception error) when (error is Win32Exception or InvalidOperationException or IOException)
		{
			_logger.Error($"Core update: the setup of Core {version} could not be started.", error);
			return false;
		}
	}

	// A kept setup from before 3.4.3 (Core Repair or the TV going back to it): its window opens over Big Picture and
	// waits for Finish. A hidden PowerShell moves it off screen as soon as it exists (WPF still renders it, so the
	// setup's automatic update starts), hides it, and closes it when the setup's own version is the installed one and
	// the agent answers again, or after ten minutes. It never presses anything in the setup.
	private void LegacySetupWatcher(int setupId, string version)
	{
		string script = """
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace Core -Name Win -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);'
$deadline = (Get-Date).AddMinutes(10); $hidden = $false; $seen = $null
while ((Get-Date) -lt $deadline) {
  $p = Get-Process -Id {ID} -ErrorAction SilentlyContinue
  if (-not $p) { break }
  $h = $p.MainWindowHandle
  if ($h -ne [IntPtr]::Zero) {
    [Core.Win]::SetWindowPos($h, [IntPtr]::Zero, -32000, -32000, 0, 0, 0x0015) | Out-Null
    if (-not $seen) { $seen = Get-Date }
    if (-not $hidden -and ((Get-Date) - $seen).TotalSeconds -ge 3) { [Core.Win]::ShowWindow($h, 0) | Out-Null; $hidden = $true }
  }
  $installed = $null
  foreach ($k in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\EternalCore','HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Playhub') {
    $v = (Get-ItemProperty -Path $k -Name DisplayVersion -ErrorAction SilentlyContinue).DisplayVersion; if ($v) { $installed = $v; break }
  }
  $agent = $false
  try { $agent = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri 'http://127.0.0.1:47991/health').StatusCode -eq 200 } catch { }
  if ($installed -eq '{VERSION}' -and $agent -and $hidden) { Start-Sleep -Seconds 2; $p.CloseMainWindow() | Out-Null; Start-Sleep -Seconds 5; if (-not $p.HasExited) { $p.Kill() }; break }
  Start-Sleep -Milliseconds 300
}
Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue
""".Replace("{ID}", setupId.ToString(System.Globalization.CultureInfo.InvariantCulture), StringComparison.Ordinal)
			.Replace("{VERSION}", CoreRollback.Normalize(version) ?? "0.0.0", StringComparison.Ordinal);
		try
		{
			// A temporary .ps1 run with -File (never an encoded command line: antivirus heuristics flag those, see
			// GamingModeDeckyPlugin/tests/test_no_encoded_powershell.py); the script removes itself when it ends.
			string file = Path.Combine(Path.GetTempPath(), "core-setup-watch-" + Guid.NewGuid().ToString("N") + ".ps1");
			File.WriteAllText(file, script, new System.Text.UTF8Encoding(encoderShouldEmitUTF8Identifier: true));
			using Process? watcher = Process.Start(new ProcessStartInfo(
				Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe"),
				"-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File \"" + file + "\"")
			{
				UseShellExecute = false,
				CreateNoWindow = true,
				WindowStyle = ProcessWindowStyle.Hidden,
			});
		}
		catch (Exception error) when (error is Win32Exception or InvalidOperationException or IOException)
		{
			_logger.Error("Core update: the watcher for an older setup's window could not be started.", error);
		}
	}
}
