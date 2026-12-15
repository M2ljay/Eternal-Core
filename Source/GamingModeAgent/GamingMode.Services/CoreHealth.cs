using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;

namespace GamingMode.Services;

// Eternal Core: "Core Health". One place that says whether the living-room setup is fine: the
// home server's nightly backup and health (read from http://<server>:8123/local/core-status.json, written
// by the Aincrad repo's nightly scripts/backup.sh), Windows restarts and update night, the TV, the PC's system drive
// and Core's own version, plus the console guards (ConsoleGuards.cs). Pure: observations in, rows and problems out. The agent gathers the
// observations (MarkIIIHost) and the Quick Access tab renders the rows (src/HealthSection.tsx).
internal enum ServerStatusRead { NotConfigured, Unreachable, Missing, Unreadable, Ok }

internal enum HealthLevel { Ok, Attention, Info, Unknown }

internal sealed record ServerCategory(bool Ok, long Files, long Bytes);

// core-status.json, schema 1. Unknown fields are ignored and missing ones are null, so a newer
// server script (schema > 1 adds fields) still reads.
internal sealed record ServerStatus
{
	public int Schema { get; init; }
	public DateTimeOffset? WrittenAt { get; init; }
	public string? Server { get; init; }
	public string? BackupResult { get; init; }
	public DateTimeOffset? BackupStartedAt { get; init; }
	public DateTimeOffset? BackupFinishedAt { get; init; }
	public string? BackupMessage { get; init; }
	public long? UploadedBytes { get; init; }
	public int ConsecutiveFailures { get; init; }
	public DateTimeOffset? LastSuccessAt { get; init; }
	public IReadOnlyDictionary<string, ServerCategory> Categories { get; init; } = new Dictionary<string, ServerCategory>();
	public IReadOnlyList<string> SkippedPlatforms { get; init; } = Array.Empty<string>();
	public long? PoolUsedBytes { get; init; }
	public long? PoolTotalBytes { get; init; }
	public DateTimeOffset? RestoreAt { get; init; }
	public string? RestoreResult { get; init; }
	public string? RestoreMessage { get; init; }
	public string? DriveLabel { get; init; }
	public string? DriveHealth { get; init; }
	public long? DriveFreeBytes { get; init; }
	public long? DriveTotalBytes { get; init; }
	public string? DriveMessage { get; init; }
	public bool? RommReachable { get; init; }
	public DateTimeOffset? RommCheckedAt { get; init; }
	public string? RommMessage { get; init; }
}

internal sealed record CoreHealthInputs
{
	public DateTimeOffset Now { get; init; }
	public string? ServerName { get; init; }
	public ServerStatusRead ServerRead { get; init; }
	public ServerStatus? Server { get; init; }
	public bool RestartPending { get; init; }
	public bool UpdateNightOffer { get; init; }
	public DateTimeOffset? UpdateNightScheduledFor { get; init; }
	public bool TvEnabled { get; init; }
	public bool TvPaired { get; init; }
	public bool? TvReachable { get; init; }
	public string? PcDrive { get; init; }
	public long? PcFreeBytes { get; init; }
	public long? PcTotalBytes { get; init; }
	public string CoreVersion { get; init; } = "";
	public string? LatestCoreVersion { get; init; }
	public bool? CoreUpdateAvailable { get; init; }
	// Core Voice: "muted", "live", "partial" (some default microphones muted) or "none" (no
	// microphone); null when Windows could not say.
	public string? Microphone { get; init; }
	// The calls mic chosen in Core > Voice: its name and "active", "absent", "changed" or "failed";
	// null when none is chosen. Information only: an absent calls mic is never a problem (it often
	// lives on another PC), so it adds no attention and no notice.
	public string? CallsMicName { get; init; }
	public string? CallsMicStatus { get; init; }
	// Stream mode (CoreStreamMode.cs): on, forced by "Keep TV out of it", seen streaming; the source code
	// ("steam", "steamvr", "sunshine", "apollo") and the device when known; Apollo's virtual display when
	// Apollo runs. Information only. While on, the TV is not probed (TvHeld): nothing is sent to it.
	public bool StreamActive { get; init; }
	public bool StreamForced { get; init; }
	public bool StreamDetected { get; init; }
	public string? StreamSource { get; init; }
	public string? StreamDevice { get; init; }
	public bool? StreamVirtualDisplay { get; init; }
	public bool TvHeld { get; init; }
	// Steam updates (SteamUpdateHold.cs): set only while an automatic Steam update is postponed (the gate said
	// no or could not tell, or the last try failed and waits for a change). The reason is a gate code, or
	// "rolled-back" with the failed smoke check. Attention once postponed PostponeAttentionDays past the soak.
	public string? SteamPostponedReason { get; init; }
	public string? SteamFailedCheck { get; init; }
	public string? SteamPendingVersion { get; init; }
	public DateTimeOffset? SteamPostponedSince { get; init; }
	public bool SteamPostponedAttention { get; init; }
	// Console guards (ConsoleGuards.cs, docs/eternal/CONSOLE-GUARDS.md): the PC stays a console. Null leaves
	// their rows out (the server-only checks and their tests).
	public ConsoleGuardInputs? Guards { get; init; }
	// Batch 1 (docs/eternal/BATCH-1.md): the update-night save backup (SaveBackup.cs) and Decky's heartbeat with the
	// plugins whose logs report errors (DeckyPluginLogs.cs). Null leaves their rows out.
	public SaveBackupInputs? SaveBackup { get; init; }
	public DeckyPluginInputs? DeckyPlugins { get; init; }
	// 3.3.12: stale or duplicate plugins in homebrew\plugins, already judged by PluginTidyPolicy. Null leaves the row out.
	public HealthRow? PluginTidy { get; init; }
	// Mark IV (docs/eternal/STEAM-ONLY.md): the Steam shortcuts Core made for store games, already judged by
	// StoreShortcutCleanupPolicy. Null leaves the row out (the usual case: nothing left to clean up).
	public HealthRow? StoreShortcuts { get; init; }
	// Mark IV (docs/eternal/GAUNTLET.md): the plugin failures Eternal-Gauntlet records (GauntletFailuresPolicy), and the old
	// Playhub Artworks beside Armory (ArmoryCleanupPolicy). Null leaves the row out.
	public HealthRow? PluginFailures { get; init; }
	// 3.5.7 (GauntletContainment.cs): plugins Gauntlet held back after failed starts. Null leaves the row out.
	public HealthRow? PluginContainment { get; init; }
	public HealthRow? ArmoryTidy { get; init; }
	// 3.4.2 (docs/eternal/CORE-HEALTH.md): a renamed fork's old folders (ForkRenameCleanupPolicy) and the retired Playhub
	// Metadata (MetadataRetirePolicy). Null leaves the row out.
	public HealthRow? ForkRenames { get; init; }
	public HealthRow? MetadataRetire { get; init; }
	// 3.4.8 (ForkPresence.cs): one of the user's own forks is missing, incomplete or failed to load. Null leaves the row out.
	public HealthRow? ForkPresence { get; init; }
	// Batch 2 (docs/eternal/BATCH-2.md): sleep after streaming, Wake-on-LAN readiness and the Home Assistant bridge, already
	// judged by their own policies (StreamPower.cs, HomeAssistantBridge.cs); shown after the Streaming row. Null leaves them out.
	public IReadOnlyList<HealthRow>? BatchTwoRows { get; init; }
	// 3.3.5 (docs/eternal/CONSOLE-GUARDS.md, EMULATOR-UPDATES.md): already judged by their own policies. Null leaves them out.
	public IReadOnlyList<HealthRow>? EmulatorRows { get; init; }
}

internal sealed record HealthRow(string Id, HealthLevel Level, string State, IReadOnlyDictionary<string, object?> Data);

// A problem that may raise a notice. The fingerprint changes when the problem changes in a way the
// user should hear about again (a new failure streak, a worse drive state, a new stale file). Argument fills the
// notice text's {0} (the failing Decky plugins' names).
internal sealed record HealthProblem(string Id, string RowId, string Fingerprint, string NoticeKey, string? Argument = null);

internal sealed record HealthReport(int Attention, IReadOnlyList<HealthRow> Rows, IReadOnlyList<HealthProblem> Problems)
{
	// 3.3.21: the sections whose rows threw and were left out of this answer (the agent logs them; the rest still answers).
	public IReadOnlyList<HealthFailure> Failed { get; init; } = Array.Empty<HealthFailure>();
}

// A section of the Health answer that could not be built or written this round: its name and why.
internal sealed record HealthFailure(string Section, Exception Error);

internal static class CoreHealthPolicy
{
	internal static readonly TimeSpan StaleAfter = TimeSpan.FromHours(36);
	internal static readonly TimeSpan RestoreOverdueAfter = TimeSpan.FromDays(45);
	internal const int FailuresBeforeAlert = 2;
	internal const double PcMinFreeFraction = 0.10;
	internal const long PcMinFreeBytes = 20L * 1000 * 1000 * 1000;

	// The order the Quick Access section shows the rows in.
	internal static readonly string[] RowOrder = { "server-backup", "restore-check", "server-drive", "romm", "windows-restart", "update-night", "save-backup", "steam-update", "steam-lab", "decky-plugins", "plugin-tidy", "store-shortcuts", "tv", "streaming", "stream-sleep", "wake-on-lan", "home-assistant", "jarvis", "windows-updates-permission", "core-safety", "update-check", "microphone", "pc-disk", "core-update" };

	// The home server running Aincrad: "serverv3", "192.168.1.109", "serverv3:8123" or a full http(s) URL.
	// Its nightly backup writes core-status.json into Home Assistant's www/ folder, served without a
	// login at /local/. A leading "\\\\" from the old file-share setting is tolerated.
	internal const int HomeAssistantPort = 8123;
	internal const string StatusUrlPath = "/local/core-status.json";

	internal static Uri? StatusUrl(string? server)
	{
		if (string.IsNullOrWhiteSpace(server)) return null;
		string value = server.Trim();
		if (!value.StartsWith("http://", StringComparison.OrdinalIgnoreCase) && !value.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
		{
			value = value.TrimStart('\\', '/').Split('\\', '/')[0];
			if (value.Length == 0) return null;
			value = "http://" + value;
			if (!Uri.TryCreate(value, UriKind.Absolute, out Uri? bare) || bare.UserInfo.Length > 0) return null;
			return new UriBuilder(bare.Scheme, bare.Host, bare.IsDefaultPort ? HomeAssistantPort : bare.Port, StatusUrlPath).Uri;
		}
		if (!Uri.TryCreate(value, UriKind.Absolute, out Uri? url) || url.UserInfo.Length > 0 || url.Host.Length == 0) return null;
		if (url.AbsolutePath is "" or "/") return new UriBuilder(url.Scheme, url.Host, url.Port, StatusUrlPath).Uri;
		return url;
	}

	// ---------- core-status.json ----------

	internal static ServerStatus? Parse(string json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || Int(root, "schema") is not int schema || schema < 1) return null;
			JsonElement backup = Obj(root, "backup"), drive = Obj(root, "drive"), romm = Obj(root, "romm");
			JsonElement pool = Obj(backup, "pool"), restore = Obj(backup, "restore_check"), categories = Obj(backup, "categories");
			var parsedCategories = new Dictionary<string, ServerCategory>(StringComparer.Ordinal);
			if (categories.ValueKind == JsonValueKind.Object)
				foreach (JsonProperty category in categories.EnumerateObject())
					if (category.Value.ValueKind == JsonValueKind.Object)
						parsedCategories[category.Name] = new ServerCategory(Bool(category.Value, "ok") == true, Long(category.Value, "files") ?? 0, Long(category.Value, "bytes") ?? 0);
			var skipped = new List<string>();
			if (backup.ValueKind == JsonValueKind.Object && backup.TryGetProperty("roms_skipped_platforms", out JsonElement list) && list.ValueKind == JsonValueKind.Array)
				foreach (JsonElement item in list.EnumerateArray())
					if (item.ValueKind == JsonValueKind.String && item.GetString() is { Length: > 0 and <= 40 } name) skipped.Add(name);
			return new ServerStatus
			{
				Schema = schema,
				WrittenAt = Time(root, "written_at"),
				Server = Text(root, "server"),
				BackupResult = Text(backup, "result"),
				BackupStartedAt = Time(backup, "started_at"),
				BackupFinishedAt = Time(backup, "finished_at"),
				BackupMessage = Text(backup, "message"),
				UploadedBytes = Long(backup, "uploaded_bytes"),
				ConsecutiveFailures = Int(backup, "consecutive_failures") ?? 0,
				LastSuccessAt = Time(backup, "last_success_at"),
				Categories = parsedCategories,
				SkippedPlatforms = skipped,
				PoolUsedBytes = Long(pool, "used_bytes"),
				PoolTotalBytes = Long(pool, "total_bytes"),
				RestoreAt = Time(restore, "at"),
				RestoreResult = Text(restore, "result"),
				RestoreMessage = Text(restore, "message"),
				DriveLabel = Text(drive, "label"),
				DriveHealth = Text(drive, "health"),
				DriveFreeBytes = Long(drive, "free_bytes"),
				DriveTotalBytes = Long(drive, "total_bytes"),
				DriveMessage = Text(drive, "message"),
				RommReachable = Bool(romm, "reachable"),
				RommCheckedAt = Time(romm, "checked_at"),
				RommMessage = Text(romm, "message"),
			};
		}
		catch (JsonException) { return null; }
	}

	private static JsonElement Obj(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Object ? value : default;

	private static string? Text(JsonElement parent, string name)
	{
		if (parent.ValueKind != JsonValueKind.Object || !parent.TryGetProperty(name, out JsonElement value) || value.ValueKind != JsonValueKind.String) return null;
		string text = value.GetString() ?? "";
		return text.Length > 400 ? text[..400] + "…" : text;
	}

	private static long? Long(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt64(out long number) ? number : null;

	private static int? Int(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : null;

	private static bool? Bool(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind is JsonValueKind.True or JsonValueKind.False ? value.GetBoolean() : null;

	private static DateTimeOffset? Time(JsonElement parent, string name) =>
		Text(parent, name) is { } text && DateTimeOffset.TryParse(text, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTimeOffset time) ? time : null;

	// ---------- verdict ----------

	internal static HealthReport Evaluate(CoreHealthInputs input)
	{
		var allRows = new List<HealthRow>();
		var allProblems = new List<HealthProblem>();
		var failed = new List<HealthFailure>();
		// Every section builds its rows and problems on its own: one that throws is left out (named in Failed, which the
		// agent logs) and the rest of the answer still stands. Core Health must never be taken down by one row.
		void Section(string name, Action<List<HealthRow>, List<HealthProblem>> build)
		{
			var sectionRows = new List<HealthRow>();
			var sectionProblems = new List<HealthProblem>();
			try { build(sectionRows, sectionProblems); }
			catch (Exception error) { failed.Add(new HealthFailure(name, error)); return; }
			allRows.AddRange(sectionRows);
			allProblems.AddRange(sectionProblems);
		}

		ServerStatus? server = input.Server;
		ServerStatusRead read = input.ServerRead;
		if (read == ServerStatusRead.Ok && (server is null || server.WrittenAt is null)) read = ServerStatusRead.Unreadable;
		bool stale = read == ServerStatusRead.Ok && input.Now - server!.WrittenAt!.Value > StaleAfter;
		var source = new Dictionary<string, object?> { ["server"] = input.ServerName, ["read"] = Code(read), ["stale"] = stale, ["writtenAt"] = server?.WrittenAt };

		// Server backup.
		Section("server-backup", (rows, problems) =>
		{
			if (read != ServerStatusRead.Ok)
			{
				HealthLevel level = read == ServerStatusRead.NotConfigured ? HealthLevel.Info : HealthLevel.Attention;
				rows.Add(new HealthRow("server-backup", level, Code(read), source));
				return;
			}
			var data = new Dictionary<string, object?>(source)
			{
				["result"] = server!.BackupResult, ["lastSuccessAt"] = server.LastSuccessAt, ["finishedAt"] = server.BackupFinishedAt,
				["consecutiveFailures"] = server.ConsecutiveFailures, ["skippedPlatforms"] = server.SkippedPlatforms, ["message"] = server.BackupMessage,
				["uploadedBytes"] = server.UploadedBytes, ["poolUsedBytes"] = server.PoolUsedBytes, ["poolTotalBytes"] = server.PoolTotalBytes,
				["categories"] = server.Categories.ToDictionary(pair => pair.Key, pair => (object?)new Dictionary<string, object?> { ["ok"] = pair.Value.Ok, ["files"] = pair.Value.Files, ["bytes"] = pair.Value.Bytes }),
			};
			if (stale)
			{
				rows.Add(new HealthRow("server-backup", HealthLevel.Attention, "stale", data));
				problems.Add(new HealthProblem("status-stale", "server-backup", "stale|" + Stamp(server.WrittenAt), "health.statusStale"));
			}
			else
			{
				(HealthLevel level, string state) = server.BackupResult switch
				{
					"ok" => (HealthLevel.Ok, "ok"),
					"partial" => (HealthLevel.Attention, "partial"),
					"failed" => (HealthLevel.Attention, "failed"),
					"never" => (HealthLevel.Info, "never"),
					_ => (HealthLevel.Unknown, "unknown"),
				};
				rows.Add(new HealthRow("server-backup", level, state, data));
			}
			if (server.ConsecutiveFailures >= FailuresBeforeAlert)
				problems.Add(new HealthProblem("backup-failing", "server-backup", "backup|" + Stamp(server.LastSuccessAt), "health.backupFailing"));
		});

		// Restore check, server drive, RomM: only from a fresh status file.
		Section("server-checks", (rows, problems) =>
		{
			if (read != ServerStatusRead.Ok)
			{
				foreach (string id in new[] { "restore-check", "server-drive", "romm" }) rows.Add(new HealthRow(id, HealthLevel.Unknown, Code(read), source));
				return;
			}
			var restore = new Dictionary<string, object?>(source) { ["result"] = server!.RestoreResult, ["at"] = server.RestoreAt, ["message"] = server.RestoreMessage };
			(HealthLevel level, string state) restoreVerdict = server.RestoreResult switch
			{
				"failed" => (HealthLevel.Attention, "failed"),
				"ok" when server.RestoreAt is { } at && input.Now - at > RestoreOverdueAfter => (HealthLevel.Attention, "overdue"),
				"ok" => (HealthLevel.Ok, "ok"),
				"never" or null => (HealthLevel.Info, "never"),
				_ => (HealthLevel.Unknown, "unknown"),
			};
			rows.Add(new HealthRow("restore-check", stale ? HealthLevel.Unknown : restoreVerdict.level, stale ? "stale" : restoreVerdict.state, restore));

			var drive = new Dictionary<string, object?>(source) { ["label"] = server.DriveLabel, ["health"] = server.DriveHealth, ["freeBytes"] = server.DriveFreeBytes, ["totalBytes"] = server.DriveTotalBytes, ["message"] = server.DriveMessage };
			(HealthLevel level, string state) driveVerdict = server.DriveHealth switch
			{
				"healthy" => (HealthLevel.Ok, "healthy"),
				"warning" => (HealthLevel.Attention, "warning"),
				"unhealthy" => (HealthLevel.Attention, "unhealthy"),
				_ => (HealthLevel.Unknown, "unknown"),
			};
			rows.Add(new HealthRow("server-drive", stale ? HealthLevel.Unknown : driveVerdict.level, stale ? "stale" : driveVerdict.state, drive));
			if (server.DriveHealth is "warning" or "unhealthy")
				problems.Add(new HealthProblem("server-drive", "server-drive", "drive|" + server.DriveHealth, "health.driveWarning"));

			var romm = new Dictionary<string, object?>(source) { ["reachable"] = server.RommReachable, ["checkedAt"] = server.RommCheckedAt, ["message"] = server.RommMessage };
			(HealthLevel level, string state) rommVerdict = server.RommReachable switch
			{
				true => (HealthLevel.Ok, "reachable"),
				false => (HealthLevel.Attention, "unreachable"),
				null => (HealthLevel.Unknown, "unknown"),
			};
			rows.Add(new HealthRow("romm", stale ? HealthLevel.Unknown : rommVerdict.level, stale ? "stale" : rommVerdict.state, romm));
		});

		// Windows restart: information; update night carries the call to action.
		Section("windows-restart", (rows, _) =>
		{
			rows.Add(new HealthRow("windows-restart", input.RestartPending ? HealthLevel.Info : HealthLevel.Ok, input.RestartPending ? "pending" : "none",
				new Dictionary<string, object?> { ["pending"] = input.RestartPending }));
			var night = new Dictionary<string, object?> { ["scheduledFor"] = input.UpdateNightScheduledFor, ["offer"] = input.UpdateNightOffer, ["hour"] = UpdateNightPolicy.RestartHour };
			if (input.UpdateNightScheduledFor is not null) rows.Add(new HealthRow("update-night", HealthLevel.Ok, "scheduled", night));
			else if (input.UpdateNightOffer) rows.Add(new HealthRow("update-night", HealthLevel.Attention, "waiting", night));
			else rows.Add(new HealthRow("update-night", HealthLevel.Ok, "nothing", night));
		});

		// Save backup before update night (Ludusavi): "last night OK", "failed" or "Ludusavi not installed".
		if (input.SaveBackup is { } saves) Section("save-backup", (rows, _) => rows.Add(SaveBackupPolicy.Row(saves.Enabled, saves.Installed, saves.State, input.Now)));

		// Steam updates: a row only while an automatic update is postponed ("Steam update postponed: <reason>").
		if (input.SteamPostponedReason is { Length: > 0 } steamReason)
			Section("steam-update", (rows, _) =>
			{
				var steam = new Dictionary<string, object?> { ["reason"] = steamReason, ["failedCheck"] = input.SteamFailedCheck, ["pending"] = input.SteamPendingVersion, ["since"] = Stamp(input.SteamPostponedSince) };
				rows.Add(new HealthRow("steam-update", input.SteamPostponedAttention ? HealthLevel.Attention : HealthLevel.Info, "postponed", steam));
			});

		// Decky: the heartbeat's verdict, and the plugins whose logs reported errors lately ("Decky: Forge is reporting errors").
		if (input.DeckyPlugins is { } decky) Section("decky-plugins", (rows, problems) => rows.Add(DeckyLogPolicy.Row(decky.Verdict, decky.Logs, input.Now, problems)));
		if (input.PluginTidy is { } tidy) Section("plugin-tidy", (rows, _) => rows.Add(tidy));
		if (input.StoreShortcuts is { } storeShortcuts) Section("store-shortcuts", (rows, _) => rows.Add(storeShortcuts));
		if (input.PluginFailures is { } pluginFailures) Section("plugin-failures", (rows, _) => rows.Add(pluginFailures));
		if (input.PluginContainment is { } pluginContainment) Section(GauntletContainmentPolicy.RowId, (rows, _) => rows.Add(pluginContainment));
		if (input.ArmoryTidy is { } armoryTidy) Section("armory-tidy", (rows, _) => rows.Add(armoryTidy));
		if (input.ForkRenames is { } forkRenames) Section("fork-renames", (rows, _) => rows.Add(forkRenames));
		if (input.ForkPresence is { } forkPresence) Section("plugin-forks", (rows, _) => rows.Add(forkPresence));
		if (input.MetadataRetire is { } metadataRetire) Section("metadata-retire", (rows, _) => rows.Add(metadataRetire));

		// TV: read only; never woken for this.
		Section("tv", (rows, _) =>
		{
			var tv = new Dictionary<string, object?> { ["enabled"] = input.TvEnabled, ["paired"] = input.TvPaired, ["reachable"] = input.TvReachable };
			if (!input.TvEnabled) rows.Add(new HealthRow("tv", HealthLevel.Info, "off", tv));
			else if (!input.TvPaired) rows.Add(new HealthRow("tv", HealthLevel.Attention, "not-paired", tv));
			else if (input.TvHeld) rows.Add(new HealthRow("tv", HealthLevel.Info, "stream-mode", tv));
			else if (input.TvReachable == true) rows.Add(new HealthRow("tv", HealthLevel.Ok, "reachable", tv));
			else if (input.TvReachable == false) rows.Add(new HealthRow("tv", HealthLevel.Attention, "unreachable", tv));
			else rows.Add(new HealthRow("tv", HealthLevel.Unknown, "unknown", tv));
		});

		// Streaming: information only ("idle", "streaming" to a device, or "kept-out" by the override).
		Section("streaming", (rows, _) =>
		{
			var stream = new Dictionary<string, object?> { ["source"] = input.StreamDetected ? input.StreamSource : null, ["device"] = input.StreamDevice, ["forced"] = input.StreamForced, ["virtualDisplay"] = input.StreamVirtualDisplay };
			rows.Add(!input.StreamActive ? new HealthRow("streaming", HealthLevel.Ok, "idle", stream)
				: input.StreamDetected ? new HealthRow("streaming", HealthLevel.Info, "streaming", stream)
				: new HealthRow("streaming", HealthLevel.Info, "kept-out", stream));
		});
		if (input.BatchTwoRows is { } batchTwo)
			Section("batch-two", (rows, _) => rows.AddRange(batchTwo.Where(row => row is not null && RowOrder.Contains(row.Id)).OrderBy(row => Array.IndexOf(RowOrder, row.Id))));

		// Microphone: information only. Muted is a choice, not a problem (the plugin shows it in crimson).
		// Partly muted is worth a look: a call may use the muted one while the badge's other mic is live.
		// The calls mic's name and connected/absent ride along as data; they never change the level.
		Section("microphone", (rows, _) =>
		{
			var mic = new Dictionary<string, object?> { ["state"] = input.Microphone, ["callsMic"] = input.CallsMicName, ["callsMicStatus"] = input.CallsMicStatus };
			rows.Add(input.Microphone switch
			{
				"muted" => new HealthRow("microphone", HealthLevel.Info, "muted", mic),
				"partial" => new HealthRow("microphone", HealthLevel.Attention, "partial", mic),
				"live" => new HealthRow("microphone", HealthLevel.Ok, "live", mic),
				"none" => new HealthRow("microphone", HealthLevel.Info, "none", mic),
				_ => new HealthRow("microphone", HealthLevel.Unknown, "unknown", mic),
			});
		});

		// Console guards: display, sound, controllers, sign-ins, BitLocker, Windows' prompts and update policy,
		// launchers and the wake checks, between the microphone and the PC's disk (ConsoleGuardPolicy.RowOrder).
		if (input.Guards is { } guards) Section("console-guards", (rows, problems) => rows.AddRange(ConsoleGuardPolicy.Rows(guards with { StreamActive = input.StreamActive }, input.Now, problems)));

		// 3.3.5: exiting games, back paddles, emulator updates, then one row per emulator and one hotkeys row per emulator
		// (GameExit.cs, StreamProfiles.cs, EmulatorUpdates.cs, EmulatorHealth.cs), after the console guards. A game that
		// did not exit raises a notice; the emulator rows never do.
		if (input.EmulatorRows is { } emulatorRows)
			Section("emulators", (rows, problems) =>
			{
				rows.AddRange(emulatorRows.Where(row => row is not null));
				if (emulatorRows.FirstOrDefault(row => row?.Id == "game-exit" && row.Level == HealthLevel.Attention) is { } exit)
					problems.Add(new HealthProblem("game-not-exited", "game-exit", "exit|" + exit.State + "|" + (exit.Data.TryGetValue("title", out object? title) ? title : null) + "|" + (exit.Data.TryGetValue("at", out object? at) ? at : null), "console.gameNotExited"));
			});

		// PC system drive.
		Section("pc-disk", (rows, _) =>
		{
			var pc = new Dictionary<string, object?> { ["drive"] = input.PcDrive, ["freeBytes"] = input.PcFreeBytes, ["totalBytes"] = input.PcTotalBytes };
			if (input.PcFreeBytes is not long free || input.PcTotalBytes is not long total || total <= 0) rows.Add(new HealthRow("pc-disk", HealthLevel.Unknown, "unknown", pc));
			else if (free < PcMinFreeBytes || free < total * PcMinFreeFraction) rows.Add(new HealthRow("pc-disk", HealthLevel.Attention, "low", pc));
			else rows.Add(new HealthRow("pc-disk", HealthLevel.Ok, "ok", pc));
		});

		// Core's version against the last cached release check.
		Section("core-update", (rows, _) =>
		{
			var core = new Dictionary<string, object?> { ["current"] = input.CoreVersion, ["latest"] = input.LatestCoreVersion };
			rows.Add(input.CoreUpdateAvailable switch
			{
				true => new HealthRow("core-update", HealthLevel.Info, "available", core),
				false => new HealthRow("core-update", HealthLevel.Ok, "current", core),
				null => new HealthRow("core-update", HealthLevel.Unknown, "unknown", core),
			});
		});

		return new HealthReport(allRows.Count(row => row.Level == HealthLevel.Attention), allRows, allProblems) { Failed = failed };
	}

	internal static string Code(ServerStatusRead read) => read switch
	{
		ServerStatusRead.NotConfigured => "not-configured",
		ServerStatusRead.Unreachable => "unreachable",
		ServerStatusRead.Missing => "missing",
		ServerStatusRead.Unreadable => "unreadable",
		_ => "ok",
	};

	internal static string Code(HealthLevel level) => level switch
	{
		HealthLevel.Ok => "ok",
		HealthLevel.Attention => "attention",
		HealthLevel.Info => "info",
		_ => "unknown",
	};

	private static string Stamp(DateTimeOffset? time) => time?.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture) ?? "never";
}

// ---------- alerts: at most once a day per problem; a dismissed problem returns only if it changes ----------

internal sealed record HealthAlertEntry
{
	public string Fingerprint { get; init; } = "";
	public DateTimeOffset? LastShown { get; init; }
	public string? DismissedFingerprint { get; init; }
}

internal static class HealthAlertPolicy
{
	internal static readonly TimeSpan Repeat = TimeSpan.FromHours(24);

	// The ledger keeps only problems that exist now: a problem that clears and comes back is new.
	internal static Dictionary<string, HealthAlertEntry> Track(IReadOnlyList<HealthProblem> problems, IReadOnlyDictionary<string, HealthAlertEntry> ledger)
	{
		var next = new Dictionary<string, HealthAlertEntry>(StringComparer.Ordinal);
		foreach (HealthProblem problem in problems)
		{
			HealthAlertEntry entry = ledger.TryGetValue(problem.Id, out HealthAlertEntry? known) ? known : new HealthAlertEntry { Fingerprint = problem.Fingerprint };
			if (entry.Fingerprint != problem.Fingerprint) entry = entry with { Fingerprint = problem.Fingerprint, LastShown = null };
			next[problem.Id] = entry;
		}
		return next;
	}

	internal static IReadOnlyList<HealthProblem> Due(IReadOnlyList<HealthProblem> problems, IReadOnlyDictionary<string, HealthAlertEntry> tracked, DateTimeOffset now) =>
		problems.Where(problem => tracked.TryGetValue(problem.Id, out HealthAlertEntry? entry)
			&& entry.DismissedFingerprint != problem.Fingerprint
			&& (entry.LastShown is null || now - entry.LastShown.Value >= Repeat || entry.LastShown.Value > now)).ToList();

	internal static Dictionary<string, HealthAlertEntry> MarkShown(IReadOnlyDictionary<string, HealthAlertEntry> tracked, IEnumerable<HealthProblem> shown, DateTimeOffset now)
	{
		var next = new Dictionary<string, HealthAlertEntry>(tracked, StringComparer.Ordinal);
		foreach (HealthProblem problem in shown)
			if (next.TryGetValue(problem.Id, out HealthAlertEntry? entry)) next[problem.Id] = entry with { LastShown = now };
		return next;
	}

	internal static Dictionary<string, HealthAlertEntry> Dismiss(IReadOnlyDictionary<string, HealthAlertEntry> tracked, string id)
	{
		var next = new Dictionary<string, HealthAlertEntry>(tracked, StringComparer.Ordinal);
		if (next.TryGetValue(id, out HealthAlertEntry? entry)) next[id] = entry with { DismissedFingerprint = entry.Fingerprint };
		return next;
	}

	// One notice for everything due: the problem's own text, or a summary for several.
	internal static string? NoticeKey(IReadOnlyList<HealthProblem> due) => due.Count switch
	{
		0 => null,
		1 => due[0].NoticeKey,
		// "A few things on the server" only when they are all the server's; otherwise the PC's wording.
		_ => due.Any(problem => problem.NoticeKey.StartsWith("console.", StringComparison.Ordinal)) ? "console.several" : "health.several",
	};

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

	internal static Dictionary<string, HealthAlertEntry> Load(string path)
	{
		try
		{
			if (!File.Exists(path)) return new(StringComparer.Ordinal);
			var loaded = JsonSerializer.Deserialize<Dictionary<string, HealthAlertEntry>>(File.ReadAllText(path), Json);
			return loaded is null ? new(StringComparer.Ordinal) : new(loaded, StringComparer.Ordinal);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return new(StringComparer.Ordinal); }
	}

	internal static void Save(string path, IReadOnlyDictionary<string, HealthAlertEntry> ledger)
	{
		string temporary = path + ".tmp";
		File.WriteAllText(temporary, JsonSerializer.Serialize(ledger, Json));
		File.Move(temporary, path, true);
	}
}

// ---------- the answer Quick Access reads (GET /health/report) ----------

// Written row by row with the web JSON defaults plus enum names (what Results.Json wrote with the agent's JsonOptions), so a
// row whose data the serialiser rejects (a NaN, a cycle, a type it cannot write) is left out and named in `failed`
// instead of taking the whole answer down. Attention counts the rows actually written.
internal static class HealthViewJson
{
	internal static readonly JsonSerializerOptions Options = CreateOptions();

	private static JsonSerializerOptions CreateOptions()
	{
		var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
		options.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter());
		return options;
	}

	// row.fix: { action, label, step, key } (HealthFix.cs).
	private static object? FixJson(HealthFix? fix) => fix is null ? null : new { action = fix.Action, label = fix.Label, step = fix.Step, key = fix.Key };

	internal static string Write(HealthReport report, bool alertsEnabled, IReadOnlyDictionary<string, HealthAlertEntry> ledger, ICollection<HealthFailure>? failed = null)
	{
		var rows = new List<string>();
		var written = new HashSet<string>(StringComparer.Ordinal);
		int attention = 0;
		foreach (HealthRow row in report.Rows)
		{
			try
			{
				// 3.4.8: every row that needs attention carries its suggested fix (HealthFixPolicy).
				HealthFix? fix = HealthFixPolicy.For(row);
				rows.Add(fix is null
					? JsonSerializer.Serialize(new { id = row.Id, level = CoreHealthPolicy.Code(row.Level), state = row.State, data = row.Data }, Options)
					: JsonSerializer.Serialize(new { id = row.Id, level = CoreHealthPolicy.Code(row.Level), state = row.State, data = row.Data, fix = FixJson(fix) }, Options));
				written.Add(row.Id);
				if (row.Level == HealthLevel.Attention) attention++;
			}
			catch (Exception error) { failed?.Add(new HealthFailure("row " + row.Id, error)); }
		}
		using var buffer = new MemoryStream();
		using (var writer = new Utf8JsonWriter(buffer))
		{
			writer.WriteStartObject();
			writer.WriteNumber("attention", attention);
			writer.WriteBoolean("alertsEnabled", alertsEnabled);
			writer.WriteStartArray("rows");
			foreach (string row in rows) writer.WriteRawValue(row, skipInputValidation: true);
			writer.WriteEndArray();
			writer.WriteStartArray("alerts");
			foreach (HealthProblem problem in report.Problems)
			{
				writer.WriteStartObject();
				writer.WriteString("id", problem.Id);
				writer.WriteString("rowId", problem.RowId);
				writer.WriteBoolean("dismissed", ledger.TryGetValue(problem.Id, out HealthAlertEntry? entry) && entry.DismissedFingerprint == problem.Fingerprint);
				writer.WriteEndObject();
			}
			writer.WriteEndArray();
			writer.WriteEndObject();
		}
		return System.Text.Encoding.UTF8.GetString(buffer.ToArray());
	}

	// What Health answers when even building the report failed: one row saying so, never an empty 500.
	internal static string Error(Exception error) => JsonSerializer.Serialize(new
	{
		attention = 1, alertsEnabled = false,
		rows = new[] { new { id = "health-error", level = "attention", state = "error", data = new { error = error.GetType().Name }, fix = FixJson(HealthFixPolicy.For(new HealthRow("health-error", HealthLevel.Attention, "error", new Dictionary<string, object?>()))) } },
		alerts = Array.Empty<object>(),
	}, Options);
}
