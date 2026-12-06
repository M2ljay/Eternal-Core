using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): "Safe to change". A migration that moves data runs only when Core can
// undo it in one step and Core was seen working on this PC:
//   1. a fresh, verified data backup (CoreDataBackup, at most FreshFor old),
//   2. a rollback copy Core Repair will offer afterwards (CoreRollback: kept, and not newer than the installed Core),
//   3. the last automated check (the smoke test the Big Picture plugin runs after every update) passed on the Core that
//      is installed now.
// Check answers what is missing; an empty list means go. The folder move (CoreInstallMove, Installer.MoveLegacyInstall)
// is the first migration wired to it; every later one (IDENTITY.md layers 2 to 7) calls Check before it changes anything.
// Health answers the Quick Access / Dashboard row "Safety net".
//
// The smoke test's outcome lives in %APPDATA%\GamingMode\core-smoke-result.json, written by the agent (POST
// /core/smoke/result) and read by the setup and the agent. Pure apart from ReadSmoke and WriteSmoke (temporary folders in
// Source/SafetyNet.Tests). Depends only on AtomicFile, so every project that links it links one more file.
internal enum CoreSafetyBlocker
{
	NoDataBackup,
	DataBackupStale,
	DataBackupDamaged,
	NoRollbackCopy,
	NoSmokeTest,
	SmokeTestOtherVersion,
	SmokeTestFailed,
}

// The last automated check. `Failed`: the keys of the steps that failed (agent, heartbeat, home, quick-access, core-tab,
// game-launch, game-return, restore). `Trigger`: "update" (after an update) or "manual" (Dashboard > System > Advanced).
internal sealed record CoreSmokeResult(string Version, bool Ok, DateTimeOffset At, string Trigger, IReadOnlyList<string> Failed, string? Run = null);

// What the gate looks at. `BackupAt`/`BackupVerified`: the newest complete data backup (null when none).
internal sealed record CoreSafetyFacts(string? InstalledVersion, DateTimeOffset Now, DateTimeOffset? BackupAt, bool BackupVerified, string? KeptVersion, CoreSmokeResult? Smoke);

internal sealed record CoreSafetyHealth(string Level, string State, IReadOnlyDictionary<string, object?> Data);

internal static class CoreSafetyGate
{
	internal const string SmokeFileName = "core-smoke-result.json";
	// A migration starts from a copy made just before it: the setup makes one in the same run, a later migration makes its
	// own. Older than this is not "fresh".
	internal static readonly TimeSpan FreshFor = TimeSpan.FromHours(2);
	internal static readonly string[] StepKeys = { "agent", "heartbeat", "home", "quick-access", "core-tab", "game-launch", "game-return", "restore" };

	private static readonly Regex Version3 = new(@"^\d{1,5}\.\d{1,5}\.\d{1,5}$", RegexOptions.CultureInvariant);
	private static readonly Regex RunName = new(@"^core-check-\d{1,3}\.\d{1,3}\.\d{1,4}-\d{8}-\d{6}(?:-\d{1,3})?$", RegexOptions.CultureInvariant);

	// ---------- the gate ----------

	internal static IReadOnlyList<CoreSafetyBlocker> Check(CoreSafetyFacts facts)
	{
		var blockers = new List<CoreSafetyBlocker>();
		if (facts.BackupAt is not DateTimeOffset at) blockers.Add(CoreSafetyBlocker.NoDataBackup);
		else if (!facts.BackupVerified) blockers.Add(CoreSafetyBlocker.DataBackupDamaged);
		else if (facts.Now - at > FreshFor || at - facts.Now > TimeSpan.FromMinutes(5)) blockers.Add(CoreSafetyBlocker.DataBackupStale);
		// Core Repair offers the kept copy while it is older than the running Core; after the migration the running Core is at
		// least the installed one, so a kept copy no newer than the installed version is always offered.
		if (Compare(facts.KeptVersion, facts.InstalledVersion) is not (< 0 or 0)) blockers.Add(CoreSafetyBlocker.NoRollbackCopy);
		if (facts.Smoke is null) blockers.Add(CoreSafetyBlocker.NoSmokeTest);
		else if (!string.Equals(facts.Smoke.Version, facts.InstalledVersion, StringComparison.Ordinal)) blockers.Add(CoreSafetyBlocker.SmokeTestOtherVersion);
		else if (!facts.Smoke.Ok) blockers.Add(CoreSafetyBlocker.SmokeTestFailed);
		return blockers;
	}

	internal static string Describe(IEnumerable<CoreSafetyBlocker> blockers) => string.Join(", ", blockers.Select(blocker => blocker switch
	{
		CoreSafetyBlocker.NoDataBackup => "no data backup",
		CoreSafetyBlocker.DataBackupStale => "the data backup is not fresh",
		CoreSafetyBlocker.DataBackupDamaged => "the data backup does not verify",
		CoreSafetyBlocker.NoRollbackCopy => "no rollback copy",
		CoreSafetyBlocker.NoSmokeTest => "no automated check yet",
		CoreSafetyBlocker.SmokeTestOtherVersion => "the last automated check ran on another version",
		_ => "the last automated check failed",
	}));

	// ---------- the Health row ("Safety net") ----------

	// attention: the last check on this version failed. info: something the safety net does not have yet (a fresh install
	// has no rollback copy; the check waits for an idle moment). ok: a previous Core kept, a verified backup, the check passed.
	internal static CoreSafetyHealth Health(CoreSafetyFacts facts, string? backupReason = null)
	{
		var data = new Dictionary<string, object?>
		{
			["kept"] = facts.KeptVersion,
			["backupAt"] = facts.BackupAt,
			["backupReason"] = backupReason,
			["checkAt"] = facts.Smoke?.At,
			["checkVersion"] = facts.Smoke?.Version,
			["checkFailed"] = facts.Smoke?.Failed?.Count ?? 0,
			["checkSteps"] = facts.Smoke?.Failed ?? (IReadOnlyList<string>)Array.Empty<string>(),
		};
		bool sameVersion = facts.Smoke is not null && string.Equals(facts.Smoke.Version, facts.InstalledVersion, StringComparison.Ordinal);
		if (sameVersion && !facts.Smoke!.Ok) return new("attention", "check-failed", data);
		if (facts.BackupAt is not null && !facts.BackupVerified) return new("attention", "backup-damaged", data);
		if (Compare(facts.KeptVersion, facts.InstalledVersion) is not < 0) return new("info", "no-rollback", data);
		if (facts.BackupAt is null) return new("info", "no-backup", data);
		if (!sameVersion) return new("info", "check-pending", data);
		return new("ok", "ready", data);
	}

	// ---------- the smoke test's outcome ----------

	internal static CoreSmokeResult? ParseSmoke(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object) return null;
			string version = root.TryGetProperty("version", out JsonElement v) && v.ValueKind == JsonValueKind.String ? v.GetString() ?? "" : "";
			if (!Version3.IsMatch(version)) return null;
			if (!root.TryGetProperty("ok", out JsonElement ok) || ok.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return null;
			if (!root.TryGetProperty("at", out JsonElement at) || at.ValueKind != JsonValueKind.String
				|| !DateTimeOffset.TryParse(at.GetString(), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTimeOffset when)) return null;
			string trigger = root.TryGetProperty("trigger", out JsonElement t) && t.ValueKind == JsonValueKind.String && t.GetString() is "update" or "manual" ? t.GetString()! : "manual";
			var failed = new List<string>();
			if (root.TryGetProperty("failed", out JsonElement list) && list.ValueKind == JsonValueKind.Array)
				foreach (JsonElement item in list.EnumerateArray())
					if (item.ValueKind == JsonValueKind.String && StepKeys.Contains(item.GetString()) && !failed.Contains(item.GetString()!)) failed.Add(item.GetString()!);
			string? run = root.TryGetProperty("run", out JsonElement r) && r.ValueKind == JsonValueKind.String && RunName.IsMatch(r.GetString() ?? "") ? r.GetString() : null;
			// A pass with a failed step is not a pass.
			return new CoreSmokeResult(version, ok.GetBoolean() && failed.Count == 0, when, trigger, failed, run);
		}
		catch (JsonException) { return null; }
	}

	internal static string SerializeSmoke(CoreSmokeResult result) => JsonSerializer.Serialize(new
	{
		version = result.Version,
		ok = result.Ok && result.Failed.Count == 0,
		at = result.At.ToString("o", CultureInfo.InvariantCulture),
		trigger = result.Trigger,
		failed = result.Failed,
		run = result.Run,
	}, new JsonSerializerOptions { WriteIndented = true });

	internal static CoreSmokeResult? ReadSmoke(string configDirectory)
	{
		try { return ParseSmoke(File.ReadAllText(Path.Combine(configDirectory, SmokeFileName))); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	internal static void WriteSmoke(string configDirectory, CoreSmokeResult result)
	{
		Directory.CreateDirectory(configDirectory);
		AtomicFile.WriteAllText(Path.Combine(configDirectory, SmokeFileName), SerializeSmoke(result));
	}

	internal static bool ValidRun(string? run) => run is not null && RunName.IsMatch(run);

	// Negative when a is older than b; null when either is not X.Y.Z.
	internal static int? Compare(string? a, string? b)
	{
		if (a is null || b is null || !Version3.IsMatch(a) || !Version3.IsMatch(b)) return null;
		return Version.Parse(a).CompareTo(Version.Parse(b));
	}
}
