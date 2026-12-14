using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Hosting;
using Playhub.Shared;

namespace GamingMode.Services;

// Core 3.5.1 (Mark V, docs/eternal/BACKUP.md): the whole-console backup and restore, from Steam Settings > Core > Backup.
//
//   GET  /core/backup/state     where backups go and how many are kept, whether that place can be used, the job's
//                               stage and progress, the backups there (newest first) and the last restore's outcome.
//   POST /core/backup/settings  destination (a local folder or \\server\share\...) and keep (1-30). Checked first
//                               (ConsoleBackup.CheckDestination): never a folder inside anything the backup reads.
//   POST /core/backup/run       never during a game: one backup, in the background (ConsoleBackup.Create).
//   POST /core/backup/restore   name=<backup>&confirm=1, never during a game: the backup is verified here first (nothing
//                               stops for a backup that would not restore), then Steam is closed, the request is left
//                               for GamingMode.exe console-restore, that run is started and this agent exits so it can
//                               restore with nothing running. The run starts the agent again, which brings Steam back.
//   GET  /core/backup/test-restore  3.5.5 (restore proof): the last test restore's stage, progress and outcome.
//   POST /core/backup/test-restore  name=<backup> (else the newest), never during a game or beside another job: the
//                               backup is restored into a scratch folder (ConsoleBackup.TestRestore), every hash checked
//                               and the cleaned settings parsed, then the scratch folder is removed. Steam and this agent
//                               keep running; the live files are never written.
//
// Nothing here reads, logs or answers a credential: the backup's own rules leave them out (ConsoleBackup.Decide,
// Sanitize), and the answers carry codes, counts, sizes and dates only.
internal sealed partial class MarkIIIHost
{
	private readonly object _consoleBackupGate = new();
	private string _consoleBackupStage = "idle"; // idle, planning, copying, verifying, stopping-steam, handing-over, failed, done
	private double _consoleBackupProgress;
	private string? _consoleBackupError;
	private string? _consoleBackupJob; // "backup" or "restore"
	private ConsoleBackupInfo? _consoleBackupLast;
	private IHostApplicationLifetime? _lifetime;

	private ConsoleBackupSettings ReadConsoleBackupSettings() => ConsoleBackupSettings.Read(_paths.ConfigDirectory);

	// Everything the backup reads: a destination inside any of these is refused.
	// Kept for a minute: the page asks for the state every few seconds while a job runs.
	private (DateTimeOffset At, IReadOnlyList<string> Paths)? _consoleSourcePaths;

	private IReadOnlyList<string> ConsoleBackupSourcePaths()
	{
		lock (_consoleBackupGate)
			if (_consoleSourcePaths is { } cached && DateTimeOffset.Now - cached.At < TimeSpan.FromMinutes(1)) return cached.Paths;
		IReadOnlyList<string> paths;
		try { paths = ConsoleBackupDiscovery.Current(SteamRoot()).Select(source => source.Path).ToList(); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return Array.Empty<string>(); }
		lock (_consoleBackupGate) _consoleSourcePaths = (DateTimeOffset.Now, paths);
		return paths;
	}

	private static string ConsoleMachineFolder(string destination) => ConsoleBackup.MachineFolder(destination, Environment.MachineName);

	// The backups at the destination, read with a time limit (a share that is asleep must not hold the page), and kept for
	// a minute (each manifest is read; the page asks every 15 seconds). A finished backup forgets the copy.
	private (string Destination, DateTimeOffset At, bool Reachable, IReadOnlyList<ConsoleBackupInfo> Backups)? _consoleBackupList;

	private async Task<(bool Reachable, IReadOnlyList<ConsoleBackupInfo> Backups)> ConsoleBackupListAsync(string? destination)
	{
		if (destination is null) return (false, Array.Empty<ConsoleBackupInfo>());
		lock (_consoleBackupGate)
			if (_consoleBackupList is { } cached && cached.Destination == destination && DateTimeOffset.Now - cached.At < TimeSpan.FromMinutes(1)) return (cached.Reachable, cached.Backups);
		(bool Reachable, IReadOnlyList<ConsoleBackupInfo> Backups) answer = await ReadConsoleBackupListAsync(destination).ConfigureAwait(false);
		if (answer.Reachable) lock (_consoleBackupGate) _consoleBackupList = (destination, DateTimeOffset.Now, answer.Reachable, answer.Backups);
		return answer;
	}

	private static async Task<(bool Reachable, IReadOnlyList<ConsoleBackupInfo> Backups)> ReadConsoleBackupListAsync(string destination)
	{
		Task<IReadOnlyList<ConsoleBackupInfo>> read = Task.Run(() => ConsoleBackup.List(ConsoleMachineFolder(destination)));
		Task<bool> reach = Task.Run(() => { try { return Directory.Exists(destination); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; } });
		Task finished = await Task.WhenAny(Task.WhenAll(read, reach), Task.Delay(TimeSpan.FromSeconds(8))).ConfigureAwait(false);
		if (!read.IsCompletedSuccessfully || !reach.IsCompletedSuccessfully) return (false, Array.Empty<ConsoleBackupInfo>());
		return (reach.Result, read.Result);
	}

	private static object BackupInfoView(ConsoleBackupInfo info) => new
	{
		name = info.Name, at = info.CreatedAt, files = info.Files, bytes = info.Bytes, coreVersion = info.CoreVersion,
		cleaned = info.Sanitized, leftOut = info.Skipped, unreadable = info.Unreadable,
	};

	private async Task<object> ConsoleBackupViewAsync()
	{
		ConsoleBackupSettings settings = ReadConsoleBackupSettings();
		string? problem = settings.Destination is null ? "no-destination" : ConsoleBackup.CheckDestination(settings.Destination, ConsoleBackupSourcePaths());
		(bool reachable, IReadOnlyList<ConsoleBackupInfo> backups) = problem is null ? await ConsoleBackupListAsync(settings.Destination).ConfigureAwait(false) : (false, Array.Empty<ConsoleBackupInfo>());
		ConsoleRestoreRecord? restore = ConsoleRestoreHandoff.ReadResult(_paths.ConfigDirectory, DateTimeOffset.Now);
		lock (_consoleBackupGate)
		{
			return new
			{
				ok = true,
				destination = settings.Destination,
				keep = settings.Keep,
				destinationProblem = problem ?? (reachable ? null : "unreachable"),
				stage = _consoleBackupStage,
				job = _consoleBackupJob,
				progress = Math.Round(_consoleBackupProgress, 3),
				error = _consoleBackupError,
				last = _consoleBackupLast is null ? null : BackupInfoView(_consoleBackupLast),
				backups = backups.Select(BackupInfoView).ToArray(),
				gameRunning = GameRunning(),
				restore = restore is null ? null : new { name = restore.Name, ok = restore.Ok, code = restore.Code, at = restore.At, restored = restore.Restored, unchanged = restore.Unchanged, keptCurrent = restore.KeptCurrent, safetyCopy = restore.SafetyCopy },
			};
		}
	}

	private bool ConsoleBackupBusy() => _consoleBackupStage is "planning" or "copying" or "verifying" or "stopping-steam" or "handing-over" || _testRestoreBusy;

	// 3.5.5 (restore proof): the test restore's own state, so the page's backup and restore lines are left as they are.
	private bool _testRestoreBusy;
	private string _testRestoreStage = "idle"; // idle, verifying, test-restoring, done, failed
	private double _testRestoreProgress;
	private ConsoleTestRestoreResult? _testRestoreResult;
	private string? _testRestoreName;
	private DateTimeOffset? _testRestoreAt;

	private static string TestRestoreScratch() => Path.Combine(ConsoleBackupDiscovery.LocalAppData, "Playhub", "console-restore-test");

	private object TestRestoreView()
	{
		lock (_consoleBackupGate)
		{
			ConsoleTestRestoreResult? result = _testRestoreResult;
			return new
			{
				ok = true,
				stage = _testRestoreStage,
				progress = Math.Round(_testRestoreProgress, 3),
				name = _testRestoreName,
				at = _testRestoreAt,
				result = result is null ? null : new { ok = result.Ok, code = result.Code, files = result.Files, cleaned = result.Cleaned, parsed = result.Parsed, bytes = result.Bytes, sources = result.Sources },
			};
		}
	}

	private void MapConsoleBackup(WebApplication app)
	{
		_lifetime = app.Lifetime;
		ResumeSteamAfterConsoleRestore();
		app.MapGet("/core/backup/state", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			return Results.Json(await ConsoleBackupViewAsync().ConfigureAwait(false));
		}));
		app.MapPost("/core/backup/settings", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			ConsoleBackupSettings settings = ReadConsoleBackupSettings();
			string? destination = context.Request.Query.ContainsKey("destination") ? context.Request.Query["destination"].ToString() : settings.Destination;
			int keep = int.TryParse(context.Request.Query["keep"].ToString(), out int value) ? value : settings.Keep;
			if (destination is not null)
			{
				destination = ConsoleBackup.NormalizeWindows(destination);
				if (ConsoleBackup.CheckDestination(destination, ConsoleBackupSourcePaths()) is { } problem) return Results.Json(new { ok = false, error = problem });
			}
			try { ConsoleBackupSettings.Write(_paths.ConfigDirectory, settings with { Destination = destination, Keep = ConsoleBackup.ClampKeep(keep) }); lock (_consoleBackupGate) _consoleBackupList = null; }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{
				_logger.Error("Console backup: the settings could not be written.", error);
				return Results.Json(new { ok = false, error = "write" });
			}
			_logger.Info($"Console backup: settings changed (keep {ConsoleBackup.ClampKeep(keep)}).");
			return Results.Json(new { ok = true });
		}));
		app.MapPost("/core/backup/run", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			ConsoleBackupSettings settings = ReadConsoleBackupSettings();
			if (settings.Destination is null) return Results.Json(new { ok = false, error = "no-destination" });
			if (ConsoleBackup.CheckDestination(settings.Destination, ConsoleBackupSourcePaths()) is { } problem) return Results.Json(new { ok = false, error = problem });
			lock (_consoleBackupGate)
			{
				if (ConsoleBackupBusy()) return Results.Json(new { ok = false, error = "busy" });
				_consoleBackupStage = "planning"; _consoleBackupProgress = 0; _consoleBackupError = null; _consoleBackupJob = "backup";
			}
			_ = Task.Run(() => RunConsoleBackup(settings));
			return Results.Json(new { ok = true, started = "backup" }, statusCode: 202);
		}));
		app.MapGet("/core/backup/test-restore", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			return Results.Json(TestRestoreView());
		}));
		app.MapPost("/core/backup/test-restore", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			string name = context.Request.Query["name"].ToString();
			if (name.Length > 0 && !ConsoleBackup.ValidName(name)) return Results.Json(new { ok = false, error = "unknown-backup" });
			ConsoleBackupSettings settings = ReadConsoleBackupSettings();
			if (settings.Destination is null) return Results.Json(new { ok = false, error = "no-destination" });
			lock (_consoleBackupGate)
			{
				if (ConsoleBackupBusy()) return Results.Json(new { ok = false, error = "busy" });
				_testRestoreBusy = true; _testRestoreStage = "verifying"; _testRestoreProgress = 0; _testRestoreResult = null; _testRestoreName = name.Length > 0 ? name : null;
			}
			_ = Task.Run(() => RunConsoleTestRestore(settings.Destination, name));
			return Results.Json(new { ok = true, started = "test-restore" }, statusCode: 202);
		}));
		app.MapPost("/core/backup/restore", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (context.Request.Query["confirm"].ToString() != "1") return Results.Json(new { ok = false, error = "confirm" });
			if (GameRunning()) return Results.Json(new { ok = false, error = "game-running" });
			string name = context.Request.Query["name"].ToString();
			if (!ConsoleBackup.ValidName(name)) return Results.Json(new { ok = false, error = "unknown-backup" });
			ConsoleBackupSettings settings = ReadConsoleBackupSettings();
			if (settings.Destination is null) return Results.Json(new { ok = false, error = "no-destination" });
			lock (_consoleBackupGate)
			{
				if (ConsoleBackupBusy()) return Results.Json(new { ok = false, error = "busy" });
				_consoleBackupStage = "verifying"; _consoleBackupProgress = 0; _consoleBackupError = null; _consoleBackupJob = "restore";
			}
			_ = Task.Run(() => RunConsoleRestoreAsync(settings.Destination, name));
			return Results.Json(new { ok = true, started = "restore" }, statusCode: 202);
		}));
	}

	private void ConsoleBackupProgress(ConsoleProgress step)
	{
		lock (_consoleBackupGate)
		{
			_consoleBackupStage = step.Stage;
			_consoleBackupProgress = step.Total <= 0 ? 0 : Math.Clamp((double)step.Done / step.Total, 0, 1);
		}
	}

	private void ConsoleBackupFailed(string code)
	{
		lock (_consoleBackupGate) { _consoleBackupStage = "failed"; _consoleBackupError = code; }
	}

	private void RunConsoleBackup(ConsoleBackupSettings settings)
	{
		try
		{
			IReadOnlyList<ConsoleSource> sources = ConsoleBackupDiscovery.Current(SteamRoot());
			ConsoleBackupResult result = ConsoleBackup.Create(ConsoleMachineFolder(settings.Destination!), sources, DateTimeOffset.Now, settings.Keep, EternalRelease.Version, ConsoleBackupProgress);
			if (!result.Ok)
			{
				_logger.Info($"Console backup: not made ({result.Code}).");
				ConsoleBackupFailed(result.Code);
				return;
			}
			ConsoleBackupInfo info = result.Backup!;
			_logger.Info($"Console backup: {info.Name} made, {info.Files} files, {info.Bytes} bytes ({info.Sanitized} settings files cleaned of credentials, {info.Skipped} left out, {info.Unreadable} unreadable).");
			lock (_consoleBackupGate) { _consoleBackupStage = "done"; _consoleBackupProgress = 1; _consoleBackupLast = info; _consoleBackupList = null; }
		}
		catch (Exception error)
		{
			_logger.Error("Console backup failed.", error);
			ConsoleBackupFailed("unexpected");
		}
	}

	private async Task RunConsoleRestoreAsync(string destination, string name)
	{
		try
		{
			string machine = ConsoleMachineFolder(destination);
			ConsoleVerifyResult check = await Task.Run(() => ConsoleBackup.Verify(machine, name, ConsoleBackupProgress)).ConfigureAwait(false);
			if (!check.Ok)
			{
				_logger.Info($"Console restore: backup {name} did not verify ({check.Code}); nothing was stopped.");
				ConsoleBackupFailed(check.Code == "unknown-backup" ? "unknown-backup" : "damaged");
				return;
			}
			if (GameRunning()) { ConsoleBackupFailed("game-running"); return; }
			lock (_consoleBackupGate) { _consoleBackupStage = "stopping-steam"; _consoleBackupProgress = 0; }
			if (!await _steamHost.StopSteamAsync(CancellationToken.None).ConfigureAwait(false))
			{
				ConsoleBackupFailed("steam-running");
				return;
			}
			lock (_consoleBackupGate) _consoleBackupStage = "handing-over";
			string[] arguments = Environment.GetCommandLineArgs().Skip(1).ToArray();
			ConsoleRestoreHandoff.WriteRequest(_paths.ConfigDirectory, new ConsoleRestoreRequest(name, machine, Environment.ProcessId, arguments, DateTimeOffset.Now));
			string exe = Environment.ProcessPath ?? "";
			using (Process.Start(new ProcessStartInfo(exe, ConsoleRestoreHandoff.Command)
			{
				UseShellExecute = false,
				CreateNoWindow = true,
				WindowStyle = ProcessWindowStyle.Hidden,
				WorkingDirectory = Path.GetDirectoryName(exe) ?? "",
			})) { }
			_logger.Info($"Console restore: backup {name} verified, Steam closed; the agent exits so the restore runs with nothing open.");
			_lifetime?.StopApplication();
		}
		catch (Exception error) when (error is Win32Exception or InvalidOperationException or IOException or UnauthorizedAccessException)
		{
			_logger.Error("Console restore could not start.", error);
			ConsoleBackupFailed("unexpected");
			// Steam may already be closed: bring it back rather than leave the TV dark.
			try { await _manager.RestartSteamAsync().ConfigureAwait(false); } catch (Exception restart) { _logger.Error("Console restore: Steam could not be started again.", restart); }
		}
	}

	// 3.5.5 (restore proof): the newest backup (or the one named) restored into a scratch folder and checked; nothing else.
	private void RunConsoleTestRestore(string destination, string name)
	{
		ConsoleTestRestoreResult result;
		try
		{
			string machine = ConsoleMachineFolder(destination);
			if (name.Length == 0) name = ConsoleBackup.List(machine).FirstOrDefault()?.Name ?? "";
			lock (_consoleBackupGate) _testRestoreName = name.Length > 0 ? name : null;
			result = name.Length == 0 ? new ConsoleTestRestoreResult(false, "no-backup")
				: ConsoleBackup.TestRestore(machine, name, TestRestoreScratch(), DateTimeOffset.Now, step =>
				{
					lock (_consoleBackupGate) { _testRestoreStage = step.Stage; _testRestoreProgress = step.Total <= 0 ? 0 : Math.Clamp((double)step.Done / step.Total, 0, 1); }
				});
			_logger.Info($"Console backup: test restore of {(name.Length > 0 ? name : "(none)")} {(result.Ok ? "would succeed" : "failed")} ({result.Code}; {result.Files} files, {result.Cleaned} cleaned settings files parsed {result.Parsed}, {result.Bytes} bytes).");
		}
		catch (Exception error)
		{
			_logger.Error("Console backup: the test restore failed.", error);
			result = new ConsoleTestRestoreResult(false, "unexpected");
		}
		lock (_consoleBackupGate)
		{
			_testRestoreResult = result; _testRestoreAt = DateTimeOffset.Now; _testRestoreBusy = false;
			_testRestoreStage = result.Ok ? "done" : "failed"; _testRestoreProgress = result.Ok ? 1 : _testRestoreProgress;
		}
	}

	// After GamingMode.exe console-restore started this agent again: Steam is still closed, so Gaming Mode brings it back
	// (once, within ten minutes of the restore's outcome).
	private void ResumeSteamAfterConsoleRestore()
	{
		_ = Task.Run(async () =>
		{
			try
			{
				await Task.Delay(TimeSpan.FromSeconds(4)).ConfigureAwait(false);
				ConsoleRestoreRecord? record = ConsoleRestoreHandoff.ReadResult(_paths.ConfigDirectory, DateTimeOffset.Now);
				if (record is null || DateTimeOffset.Now - record.At > TimeSpan.FromMinutes(10) || !InGamingMode() || ConsoleBackupDiscovery.SteamRunning()) return;
				_logger.Info($"Console restore ({record.Code}): starting Steam again.");
				await _manager.RestartSteamAsync().ConfigureAwait(false);
			}
			catch (Exception error) { _logger.Error("Console restore: Steam could not be started again.", error); }
		});
	}
}
