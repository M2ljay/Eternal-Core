using System;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Core 3.5.1 (Mark V, docs/eternal/UPDATES.md "Smaller updates"): Core's Big Picture plugin (with its screensaver)
// updates from Core's own release asset core-plugin-<version>.zip, without the full installer. OFF in 3.5.1
// (console-backup.json "componentUpdates": false): every check below runs, but nothing installs until the switch is on.
//
//   GET  /core/component/state     the switch, the plugin version installed now, what the release offers, why it may
//                                  not install, and where an install stands.
//   POST /core/component/settings  enabled=1|0: the switch.
//   POST /core/component/rollback  3.5.5: confirm=1, never during a game: Undo after a smaller update (the update check
//                                  failed, or the user asked). The kept payload goes back (CoreComponentUpdate.
//                                  RollbackPayload), the changed files are copied into Decky's plugin folder and the
//                                  plugins restart; the undone version is not offered again.
//   POST /core/component/install   never during a game, only with the switch on: downloads the zip and its .sha256,
//                                  checks both against GitHub's digest, then component.json and every entry
//                                  (CoreComponentUpdate.Verify); unpacks into Core's plugin payload (the previous one
//                                  kept), copies the changed files into Decky's plugin folder and restarts the plugins.
// The app and this agent never come from a component: they still update only through Core-Setup.exe (UPDATES.md), and
// GamingModePayloadSync's rule (the agent's file version gates startup payload sync) is untouched.
internal sealed partial class MarkIIIHost
{
	private readonly object _componentGate = new();
	private string _componentStage = "idle"; // idle, checking, downloading, verifying, installing, done, failed
	private string? _componentError;
	private ComponentRelease? _componentRelease;
	private DateTimeOffset _componentCheckedAt;

	private static string? CorePluginPayload() =>
		CoreInstallLocation.FindInstalledRoot() is { } root ? Path.Combine(root, "Assets", "GamingModeDeckyPlugin", CoreComponentUpdate.PluginFolder) : null;

	private static string ComponentDownloadFolder() => Path.Combine(ConsoleBackupDiscovery.LocalAppData, "Playhub", "core-component");

	// 3.5.5: the version the user undid (CoreComponentUpdate.ReadUndone), never offered again.
	private static string? ComponentUndone()
	{
		string? payload = CorePluginPayload();
		return payload is null ? null : CoreComponentUpdate.ReadUndone(Path.GetDirectoryName(payload)!);
	}

	private string ComponentPayloadVersion()
	{
		string? payload = CorePluginPayload();
		return CoreComponentUpdate.PayloadVersion(EternalRelease.Version, payload is null ? null : CoreComponentUpdate.ReadMarker(Path.GetDirectoryName(payload)!));
	}

	private static HttpClient ComponentHttp()
	{
		var http = new HttpClient { Timeout = TimeSpan.FromMinutes(5) };
		http.DefaultRequestHeaders.UserAgent.ParseAdd("Core/" + EternalRelease.Version);
		http.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
		return http;
	}

	// Core's release, read again at most every ten minutes.
	private async Task<ComponentRelease?> ComponentReleaseAsync(bool force)
	{
		lock (_componentGate)
			if (!force && DateTimeOffset.Now - _componentCheckedAt < TimeSpan.FromMinutes(10)) return _componentRelease;
		ComponentRelease? release = null;
		try
		{
			using HttpClient http = ComponentHttp();
			http.Timeout = TimeSpan.FromSeconds(15);
			string json = await http.GetStringAsync($"https://api.github.com/repos/{EternalRelease.UpdateRepository}/releases/latest").ConfigureAwait(false);
			release = CoreComponentUpdate.ParseRelease(json, EternalRelease.UpdateRepository, out string reason);
			if (release is null) _logger.Info($"Core component: the release carries no plugin component ({reason}).");
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException)
		{
			_logger.Info("Core component: the release could not be read (" + error.GetType().Name + ").");
		}
		lock (_componentGate) { _componentRelease = release; _componentCheckedAt = DateTimeOffset.Now; }
		return release;
	}

	private object ComponentView(ComponentRelease? release)
	{
		bool enabled = ReadConsoleBackupSettings().ComponentUpdates;
		string payload = ComponentPayloadVersion();
		lock (_componentGate)
		{
			return new
			{
				ok = true,
				enabled,
				installed = payload,
				available = release?.Version,
				blocked = CoreComponentUpdate.CanInstall(enabled, release, EternalRelease.Version, payload, ComponentUndone()),
				previous = CorePluginPayload() is { } kept && Directory.Exists(kept + ".previous"),
				stage = _componentStage,
				error = _componentError,
				gameRunning = GameRunning(),
			};
		}
	}

	private void MapComponentUpdate(WebApplication app)
	{
		app.MapGet("/core/component/state", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			ComponentRelease? release = await ComponentReleaseAsync(context.Request.Query["force"].ToString() == "1").ConfigureAwait(false);
			return Results.Json(ComponentView(release));
		}));
		app.MapPost("/core/component/settings", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string value = context.Request.Query["enabled"].ToString();
			if (value is not ("0" or "1")) return Results.Json(new { ok = false, error = "enabled" });
			try { ConsoleBackupSettings.Write(_paths.ConfigDirectory, ReadConsoleBackupSettings() with { ComponentUpdates = value == "1" }); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { _logger.Error("Core component: the switch could not be written.", error); return Results.Json(new { ok = false, error = "write" }); }
			_logger.Info($"Core component: updates of Core's plugin on their own {(value == "1" ? "on" : "off")}.");
			return Results.Json(new { ok = true });
		}));
		app.MapPost("/core/component/install", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (!ReadConsoleBackupSettings().ComponentUpdates) return Results.Json(new { ok = false, error = "off" });
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			ComponentRelease? release = await ComponentReleaseAsync(force: true).ConfigureAwait(false);
			string? blocked = CoreComponentUpdate.CanInstall(true, release, EternalRelease.Version, ComponentPayloadVersion(), ComponentUndone());
			if (blocked is not null) return Results.Json(new { ok = false, error = blocked });
			lock (_componentGate)
			{
				if (_componentStage is "checking" or "downloading" or "verifying" or "installing") return Results.Json(new { ok = false, error = "busy" });
				_componentStage = "downloading"; _componentError = null;
			}
			_ = Task.Run(() => InstallComponentAsync(release!));
			return Results.Json(new { ok = true, started = "download", version = release!.Version }, statusCode: 202);
		}));
		app.MapPost("/core/component/rollback", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (context.Request.Query["confirm"].ToString() != "1") return Results.Json(new { ok = false, error = "confirm" });
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			string? payload = CorePluginPayload();
			if (payload is null) return Results.Json(new { ok = false, error = "no-previous" });
			lock (_componentGate)
			{
				if (_componentStage is "checking" or "downloading" or "verifying" or "installing") return Results.Json(new { ok = false, error = "busy" });
				_componentStage = "installing"; _componentError = null;
			}
			string undone = ComponentPayloadVersion();
			string? back = CoreComponentUpdate.RollbackPayload(payload, undone == EternalRelease.Version ? null : undone, DateTimeOffset.Now);
			if (back is not null)
			{
				_logger.Info($"Core component: Undo of Core's plugin {undone} did not run ({back}); the payload is as it was.");
				ComponentFailed(back);
				return Results.Json(new { ok = false, error = back });
			}
			string installed = Path.Combine(DeckyHomebrewFolder(), "plugins", CoreComponentUpdate.PluginFolder);
			var changed = CoreComponentUpdate.ChangedFiles(payload, installed);
			string? copied = CoreComponentUpdate.CopyChanged(payload, installed, changed);
			string now = ComponentPayloadVersion();
			_logger.Info($"Core component: Undo: Core's plugin {undone} went back to {now} ({changed.Count} files changed{(copied is null ? "" : ", the copy finishes at the next start")}); restarting the plugins.");
			lock (_componentGate) { _componentStage = "done"; _componentRelease = null; _componentCheckedAt = default; }
			if (!GameRunning()) await _manager.RestartDeckyAsync().ConfigureAwait(false);
			return Results.Json(new { ok = true, version = now, from = undone });
		}));
	}

	private void ComponentFailed(string code)
	{
		lock (_componentGate) { _componentStage = "failed"; _componentError = CoreComponentUpdate.Codes.Contains(code) ? code : "unexpected"; }
	}

	private async Task InstallComponentAsync(ComponentRelease release)
	{
		string folder = ComponentDownloadFolder();
		string zip = Path.Combine(folder, release.ZipName);
		try
		{
			Directory.CreateDirectory(folder);
			string sha;
			using (HttpClient http = ComponentHttp())
			{
				sha = await http.GetStringAsync(release.ShaUrl).ConfigureAwait(false);
				if (sha.Length > 1024) { ComponentFailed("no-digest"); return; }
				using HttpResponseMessage response = await http.GetAsync(release.ZipUrl, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
				response.EnsureSuccessStatusCode();
				if (response.Content.Headers.ContentLength is long length && length != release.ZipSize) { ComponentFailed("size"); return; }
				string part = zip + ".part";
				await using (Stream input = await response.Content.ReadAsStreamAsync().ConfigureAwait(false))
				await using (var output = new FileStream(part, FileMode.Create, FileAccess.Write, FileShare.None))
				{
					var buffer = new byte[256 * 1024];
					long total = 0;
					int read;
					while ((read = await input.ReadAsync(buffer).ConfigureAwait(false)) > 0)
					{
						total += read;
						if (total > CoreComponentUpdate.MaximumZipBytes) { output.Close(); File.Delete(part); ComponentFailed("size"); return; }
						await output.WriteAsync(buffer.AsMemory(0, read)).ConfigureAwait(false);
					}
				}
				File.Move(part, zip, overwrite: true);
			}
			lock (_componentGate) _componentStage = "verifying";
			string? bad = CoreComponentUpdate.Verify(zip, release, sha, out ComponentManifest? manifest);
			if (bad is not null || manifest is null)
			{
				_logger.Info($"Core component: the download of Core's plugin {release.Version} failed Core's checks ({bad}); nothing was installed.");
				File.Delete(zip);
				ComponentFailed(bad ?? "layout");
				return;
			}
			if (GameRunning()) { ComponentFailed("game-running"); return; }
			lock (_componentGate) _componentStage = "installing";
			string? payload = CorePluginPayload();
			if (payload is null) { ComponentFailed("unexpected"); return; }
			string? applied = CoreComponentUpdate.ApplyToPayload(zip, manifest, payload, release.Digest!, DateTimeOffset.Now);
			if (applied is not null) { _logger.Info($"Core component: Core's plugin {release.Version} could not replace the payload ({applied}); the payload is as it was."); ComponentFailed(applied); return; }
			string installed = Path.Combine(DeckyHomebrewFolder(), "plugins", CoreComponentUpdate.PluginFolder);
			var changed = CoreComponentUpdate.ChangedFiles(payload, installed);
			string? copied = CoreComponentUpdate.CopyChanged(payload, installed, changed);
			if (copied is not null)
			{
				// The payload is new: the startup sync finishes the copy on the next start.
				_logger.Info($"Core component: Core's plugin {release.Version} is in the payload; {changed.Count} changed files could not all be copied now ({copied}).");
				ComponentFailed(copied);
				return;
			}
			_logger.Info($"Core component: Core's plugin {release.Version} installed ({changed.Count} files changed, {release.Digest}); restarting the plugins.");
			if (!GameRunning()) await _manager.RestartDeckyAsync().ConfigureAwait(false);
			lock (_componentGate) _componentStage = "done";
			try { File.Delete(zip); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException or IOException or UnauthorizedAccessException)
		{
			_logger.Error($"Core component: Core's plugin {release.Version} could not be downloaded or installed.", error);
			ComponentFailed(error is HttpRequestException or TaskCanceledException ? "download" : "files-in-use");
		}
	}
}
