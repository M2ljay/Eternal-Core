using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): the agent's half of "Safe to change".
//
//   GET  /core/safety/state      the previous Core kept, the newest data backup and the one taken with the kept version,
//                                the last automated check, the Health verdict and the last restore's outcome.
//   GET  /core/smoke/shortcut    the Core check's non-Steam shortcut: GamingMode.exe smoke-noop (no window, waits a few
//                                seconds and exits). The plugin adds it for one check and removes it afterwards.
//   GET  /core/smoke/conditions  what the check needs before it starts: no game, nobody at the keyboard or mouse, the
//                                plugin's heartbeat.
//   POST /core/smoke/result      the check's outcome (ok, failed steps, trigger, run folder), written for this Core's
//                                version to core-smoke-result.json (CoreSafetyGate), which the setup's migrations read.
// Going back with the data (MarkIIIHost.Rollback.cs, restore=1) starts the running Core's own setup with --restore-data
// (PlayhubSetup/DataRestore.cs), which stops Core, restores, then runs the kept previous setup.
internal sealed partial class MarkIIIHost
{
	internal const string SmokeNoopCommand = "smoke-noop";
	internal const string SmokeShortcutName = "Core check";

	private static string DataBackupRoot() => CoreDataBackup.UserBackupRoot();

	private CoreSafetyFacts SafetyFacts(out CoreDataBackupInfo? latest)
	{
		latest = null;
		try { latest = CoreDataBackup.Latest(DataBackupRoot()); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		string? kept = null;
		try { kept = CoreRollback.Read(RollbackRoot())?.Version; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		// Cheap on purpose (Health asks often): a backup counts as verified when its manifest carries every file's hash; the
		// files themselves are hashed again right before anything restores from them, and by every migration's own backup.
		return new CoreSafetyFacts(EternalRelease.Version, DateTimeOffset.Now, latest?.CreatedAt, latest?.Hashed == true, kept, CoreSafetyGate.ReadSmoke(_paths.ConfigDirectory));
	}

	private HealthRow? SafetyNetRow()
	{
		CoreSafetyFacts facts = SafetyFacts(out CoreDataBackupInfo? latest);
		CoreSafetyHealth verdict = CoreSafetyGate.Health(facts, latest?.Reason);
		HealthLevel level = verdict.Level switch { "ok" => HealthLevel.Ok, "attention" => HealthLevel.Attention, "info" => HealthLevel.Info, _ => HealthLevel.Unknown };
		return new HealthRow("core-safety", level, verdict.State, verdict.Data);
	}

	private static object? BackupView(CoreDataBackupInfo? info) => info is null ? null
		: new { name = info.Name, at = info.CreatedAt, reason = info.Reason, coreVersion = info.CoreVersion, files = info.Files, bytes = info.Bytes, verified = info.Hashed };

	// The backup offered together with going back to `version`: the newest one taken while that version was installed.
	private static CoreDataBackupInfo? BackupForVersion(string? version)
	{
		try { return CoreDataBackup.ForVersion(CoreDataBackup.List(DataBackupRoot()), version); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// The last restore's outcome, for six hours (the page after Core comes back says what happened).
	private object? RestoreView()
	{
		CoreDataRestoreRecord? record = CoreDataBackup.ReadRestoreResult(_paths.ConfigDirectory);
		if (record is null || DateTimeOffset.Now - record.At > TimeSpan.FromHours(6) || record.At - DateTimeOffset.Now > TimeSpan.FromMinutes(5)) return null;
		return new { name = record.Name, ok = record.Ok, code = record.Code, at = record.At, rollback = record.Rollback };
	}

	private void MapSafetyNet(WebApplication app)
	{
		app.MapGet("/core/safety/state", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			CoreSafetyFacts facts = SafetyFacts(out CoreDataBackupInfo? latest);
			CoreSafetyHealth health = CoreSafetyGate.Health(facts, latest?.Reason);
			CoreSmokeResult? smoke = facts.Smoke;
			return Results.Json(new
			{
				current = EternalRelease.Version,
				kept = facts.KeptVersion,
				backup = BackupView(latest),
				backupForKept = BackupView(BackupForVersion(facts.KeptVersion)),
				check = smoke is null ? null : new { version = smoke.Version, ok = smoke.Ok, at = smoke.At, trigger = smoke.Trigger, failed = smoke.Failed, run = smoke.Run },
				health = new { level = health.Level, state = health.State },
				// What a migration would need now (informational: each migration takes its own fresh backup first).
				gate = CoreSafetyGate.Check(facts).Select(blocker => blocker.ToString()).ToArray(),
				restore = RestoreView(),
			});
		}));
		app.MapGet("/core/smoke/shortcut", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string exe = Environment.ProcessPath ?? "";
			return Results.Json(new { name = SmokeShortcutName, exe, startDir = Path.GetDirectoryName(exe) ?? "", launchOptions = SmokeNoopCommand });
		}));
		app.MapGet("/core/smoke/conditions", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			DateTimeOffset now = DateTimeOffset.Now;
			double? idle = Batch2Probes.LastInput() is { } last ? Math.Max(0, (now - last).TotalSeconds) : null;
			double? beat = _decky.LastHeartbeat is { } heartbeat ? Math.Max(0, (now - heartbeat).TotalSeconds) : null;
			return Results.Json(new
			{
				ok = true,
				version = EternalRelease.Version,
				gameRunning = GameRunning(),
				inputIdleSeconds = idle is null ? (double?)null : Math.Round(idle.Value),
				heartbeatAgoSeconds = beat is null ? (double?)null : Math.Round(beat.Value),
				decky = _decky.Verdict.ToString(),
			});
		}));
		app.MapPost("/core/smoke/result", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string failedText = context.Request.Query["failed"].ToString();
			var failed = failedText.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
				.Where(key => CoreSafetyGate.StepKeys.Contains(key)).Distinct().ToList();
			string trigger = context.Request.Query["trigger"].ToString() is "update" ? "update" : "manual";
			string run = context.Request.Query["run"].ToString();
			bool ok = context.Request.Query["ok"].ToString() == "1" && failed.Count == 0;
			var result = new CoreSmokeResult(EternalRelease.Version, ok, DateTimeOffset.Now, trigger, failed, CoreSafetyGate.ValidRun(run) ? run : null);
			try { CoreSafetyGate.WriteSmoke(_paths.ConfigDirectory, result); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{
				_logger.Error("Core check: the result could not be written.", error);
				return Results.Json(new { ok = false, error = "write" });
			}
			_logger.Info(ok ? $"Core check ({trigger}): Core {EternalRelease.Version} passed." : $"Core check ({trigger}): Core {EternalRelease.Version} failed: {string.Join(", ", failed)}.");
			return Results.Json(new { ok = true, passed = ok, failed });
		}));
	}

	// Starts the running Core's own setup (the installed unins-playhub.exe, copied to a temporary folder so the rollback
	// can replace the original) with --restore-data. Only that exact version knows the mode; anything else is refused.
	private bool StartDataRestore(string backupName, bool rollbackAfter)
	{
		if (!CoreDataBackup.ValidName(backupName)) return false;
		try
		{
			string? root = CoreInstallLocation.FindInstalledRoot();
			if (root is null) return false;
			string setup = Path.Combine(root, "unins-playhub.exe");
			if (!File.Exists(setup) || !CoreRollback.LooksLikeSetup(setup)) return false;
			if (CoreRollback.LeadingVersion(FileVersionInfo.GetVersionInfo(setup).ProductVersion) != EternalRelease.Version)
			{
				_logger.Info("Core data restore: the installed setup is not this Core's own; nothing was run.");
				return false;
			}
			string folder = Path.Combine(Path.GetTempPath(), "core-restore-" + Guid.NewGuid().ToString("N"));
			Directory.CreateDirectory(folder);
			string copy = Path.Combine(folder, CoreRollback.InstallerName);
			File.Copy(setup, copy);
			string arguments = "--restore-data " + backupName + (rollbackAfter ? " --rollback-after" : "") + " --unattended";
			using Process? started = Process.Start(new ProcessStartInfo(copy, arguments)
			{
				UseShellExecute = false,
				CreateNoWindow = true,
				WindowStyle = ProcessWindowStyle.Hidden,
				WorkingDirectory = folder,
			});
			return started is not null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or Win32Exception or InvalidOperationException or ArgumentException)
		{
			_logger.Error("Core data restore: the setup could not be started.", error);
			return false;
		}
	}
}
