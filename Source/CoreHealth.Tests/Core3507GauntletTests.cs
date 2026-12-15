using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): Gauntlet's containment report in
// Core Health, Gauntlet's home folder, Core's own restarts marked in the start ledger, and the switches. Tolerant of a
// Gauntlet line without containment (the 3.x line before its port): no file means no row and nothing to mark.
static class Core3507GauntletTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Switches(Check);
		Home(Check);
		Report(Check);
		Ledger(Check);
	}

	static void Switches(Action<bool, string> Check)
	{
		var values = GauntletSwitches.Values.ToDictionary(pair => pair.Key, pair => pair.Value);
		Check(values.TryGetValue("DECKY_CONTAINMENT", out string? mode) && mode == "record", "3507 switches: containment in record mode, said explicitly");
		Check(!values.ContainsKey("DECKY_HOME") && !values.ContainsKey("DECKY_ESSENTIAL_PLUGINS"), "3507 switches: no home folder move, no extra essential plugins");
		var environment = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase) { ["DECKY_CONTAINMENT"] = "off" };
		GauntletSwitches.Apply(environment);
		Check(environment["DECKY_CONTAINMENT"] == "off", "3507 switches: a value set by hand is kept");
	}

	static void Home(Action<bool, string> Check)
	{
		string profile = Path.Combine(Path.GetTempPath(), "core-gauntlet-home-" + Guid.NewGuid().ToString("N"));
		string moved = Path.Combine(profile, "AppData", "Local", "Eternal", "Gauntlet");
		try
		{
			string legacy = Path.Combine(profile, "homebrew");
			Check(GauntletHome.Resolve(null, profile, File.Exists) == legacy, "3507 home: no DECKY_HOME is homebrew");
			Check(GauntletHome.Resolve(moved, profile, File.Exists) == legacy, "3507 home: DECKY_HOME before the move finished is still homebrew");
			Check(GauntletHome.Resolve("relative\\folder", profile, _ => true) == legacy, "3507 home: a relative DECKY_HOME is ignored");
			Directory.CreateDirectory(Path.Combine(moved, "settings"));
			File.WriteAllText(Path.Combine(moved, "settings", GauntletHome.MarkerName), "{\"home\":2}");
			Check(GauntletHome.Resolve(moved, profile, File.Exists) == Path.GetFullPath(moved), "3507 home: DECKY_HOME once its marker exists");
			Check(GauntletHome.Configured(_ => null) is null && GauntletHome.Configured(name => name == "DECKY_HOME" ? " " + moved + " " : null) == moved,
				"3507 home: DECKY_HOME from the environment (Core's switch sets none)");
			Check(GauntletFailuresPolicy.DefaultPath().EndsWith(Path.Combine("settings", GauntletFailuresPolicy.FileName))
				&& GauntletContainmentPolicy.DefaultPath().EndsWith(Path.Combine("settings", GauntletContainmentPolicy.FileName)),
				"3507 home: both reports are read from the resolved settings folder");
		}
		finally { if (Directory.Exists(profile)) Directory.Delete(profile, true); }
	}

	const string SafeStart = """
	{
	  "format": 1, "updated": "2026-12-14T21:00:03Z", "loader": "v3.3.1", "containment": "on",
	  "start": { "id": "3f2a9c1b7d04", "startedAt": "2026-12-14T21:00:00Z", "mode": "safe", "wouldBe": "safe",
	             "reason": "two-unclean-starts", "uncleanStarts": 2, "culprit": "Forge", "settled": false },
	  "skipped": [
	    { "plugin": "Forge", "folder": "eternal-forge", "version": "1.4.0", "reason": "boot-loop", "strikes": 0, "since": "2026-12-14T21:00:00Z", "error": null, "enforced": true },
	    { "plugin": "Awesome Mix", "folder": "eternal-mix", "version": "1.3.0", "reason": "safe-start", "since": "2026-12-14T21:00:00Z", "enforced": true },
	    { "plugin": "Odd", "reason": "teleported", "enforced": true }
	  ],
	  "willSkip": [
	    { "plugin": "Assemble", "folder": "eternal-assemble", "reason": "crashed-at-start", "strikes": 2,
	      "error": "Traceback ...\nModuleNotFoundError: No module named 'pypresence'", "enforced": true }
	  ],
	  "home": null
	}
	""";

	static string Record(string skipped, string willSkip = "[]", string wouldBe = "normal") => $$"""
	{ "format": 1, "containment": "record",
	  "start": { "mode": "normal", "wouldBe": "{{wouldBe}}", "reason": null, "uncleanStarts": 0, "culprit": null, "settled": true },
	  "skipped": {{skipped}}, "willSkip": {{willSkip}}, "home": null }
	""";

	static void Report(Action<bool, string> Check)
	{
		ContainmentReport? safe = GauntletContainmentPolicy.Parse(SafeStart);
		Check(safe is { Mode: "safe", WouldBe: "safe", UncleanStarts: 2, Culprit: "Forge" } && safe.Skipped.Count == 2 && safe.WillSkip.Count == 1,
			"3507 report: format 1 parses; an unknown reason is skipped");
		Check(safe!.WillSkip[0].Error == "ModuleNotFoundError: No module named 'pypresence'", "3507 report: the error's last line, masked");
		Check(GauntletContainmentPolicy.Parse("{\"format\":2}") is null && GauntletContainmentPolicy.Parse("nope") is null, "3507 report: another format or broken JSON is not read");

		HealthRow row = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, safe)!;
		var items = (List<Dictionary<string, object?>>)row.Data["items"]!;
		Check(row is { Id: "plugin-containment", Level: HealthLevel.Attention, State: "safe" }
			&& ((List<string>)row.Data["plugins"]!).SequenceEqual(new[] { "Forge", "Awesome Mix" }),
			"3507 row: a safe start needs attention and names the plugins held back");
		Check(items.Count == 3 && (bool)items[0]["retry"]! && !(bool)items[1]["retry"]! && (bool)items[2]["next"]! && !(bool)items[2]["enforced"]!,
			"3507 row: the boot-loop culprit can be tried again; a safe-start plugin comes back with Load them again; next start's listed apart");
		Check(HealthFixPolicy.For(row) is { Action: "tv:containment-reset", Label: "Load them again" }, "3507 fix: a safe start's fix is Load them again");

		ContainmentReport down = safe with { Mode = "stand-down", WouldBe = "stand-down" };
		HealthRow downRow = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, down)!;
		Check(downRow.State == "stand-down" && HealthFixPolicy.For(downRow) is { Action: "decky-update", Label: "Update plugin support" },
			"3507 fix: a stand-down offers Core Repair's Update Decky");

		ContainmentReport skipped = safe with { Mode = "normal", WouldBe = "normal", Skipped = new[] { safe.Skipped[0] with { Reason = "crashed-at-start" } } };
		HealthRow skippedRow = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, skipped)!;
		Check(skippedRow.State == "skipped" && HealthFixPolicy.For(skippedRow) is { Action: "tv:containment-retry-0", Label: "Try the plugin again" },
			"3507 fix: a plugin held back is tried again from the TV");

		HealthRow? core = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok,
			skipped with { Skipped = new[] { new ContainmentPlugin("Playhub", "gaming-mode", "3.5.7", "crashed-at-start", true, 2, "") } });
		Check(core is not null && ((List<string>)core.Data["plugins"]!).SequenceEqual(new[] { "Core" }), "3507 row: Core's own plugin reads Core, never its internal name");

		// Record mode: what would have been held back is a quiet note, not an alarm.
		HealthRow? would = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, GauntletContainmentPolicy.Parse(Record(
			"""[{ "plugin": "Forge", "folder": "eternal-forge", "reason": "crashed-at-start", "strikes": 2, "enforced": false }]""")));
		Check(would is { Level: HealthLevel.Info, State: "noted" } && ((List<string>)would.Data["plugins"]!).Count == 0 && HealthFixPolicy.For(would) is null,
			"3507 row: record mode's would-have is information with no fix, and names no failure for the update check");
		HealthRow? wouldSafe = GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, GauntletContainmentPolicy.Parse(Record("[]", "[]", "safe")));
		Check(wouldSafe is { Level: HealthLevel.Info, State: "noted" } && (string)wouldSafe.Data["wouldBe"]! == "safe", "3507 row: a safe start that would have happened is a note");
		Check(GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, GauntletContainmentPolicy.Parse(Record("[]"))) is null, "3507 row: a clean start says nothing");
		Check(GauntletContainmentPolicy.Row(GauntletContainmentRead.Ok, GauntletContainmentPolicy.Parse("""{"format":1,"containment":"off","skipped":[],"willSkip":[]}""")) is null,
			"3507 row: containment off says nothing");

		string folder = Path.Combine(Path.GetTempPath(), "core-gauntlet-containment-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, GauntletContainmentPolicy.FileName);
			var missing = GauntletContainmentPolicy.Read(path);
			Check(missing.Read == GauntletContainmentRead.Missing && GauntletContainmentPolicy.Row(missing.Read, missing.Report) is null,
				"3507 read: no file (a Gauntlet without containment) is nothing to say");
			File.WriteAllText(path, "{ half");
			var broken = GauntletContainmentPolicy.Read(path);
			Check(broken.Read == GauntletContainmentRead.Unreadable && GauntletContainmentPolicy.Row(broken.Read, broken.Report) is null, "3507 read: unreadable is no data this round");
			File.WriteAllText(path, SafeStart);
			using (new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
				Check(GauntletContainmentPolicy.Read(path).Read == GauntletContainmentRead.Ok, "3507 read: with sharing, while another reader has it open");
		}
		finally { Directory.Delete(folder, true); }

		var report = CoreHealthPolicy.Evaluate(new CoreHealthInputs
		{
			Now = DateTimeOffset.Now, ServerRead = ServerStatusRead.NotConfigured, PcDrive = "C:\\", PcFreeBytes = 1, PcTotalBytes = 2,
			CoreVersion = "3.5.7", PluginContainment = row,
		});
		Check(report.Rows.Any(item => item.Id == "plugin-containment"), "3507 row: in the Health answer");
	}

	const string Ledger1 = """
	{
	  "format": 1, "resetAt": null, "releases": { "Forge": 1797000000.0 },
	  "boots": [
	    { "id": "a", "epoch": 1797000000.0, "settled": true, "ended": null, "plugins": {}, "order": [] },
	    { "id": "b", "epoch": 1797000100.0, "startedAt": "2026-12-14T21:00:00Z", "mode": "normal", "settled": false, "settledAt": null, "ended": null,
	      "order": ["Mixé"], "plugins": { "Mixé": { "attempts": [ { "outcome": "starting", "epoch": 1797000101.0 } ] } } }
	  ]
	}
	""";

	static void Ledger(Action<bool, string> Check)
	{
		var now = new DateTimeOffset(2026, 12, 14, 21, 0, 30, TimeSpan.Zero);
		(GauntletLedgerMark mark, string? json) = GauntletStartLedger.Mark(Ledger1, "core:restart", now);
		using (var document = System.Text.Json.JsonDocument.Parse(json ?? "{}"))
		{
			var boots = document.RootElement.GetProperty("boots");
			var newest = boots[1];
			Check(mark == GauntletLedgerMark.Marked && newest.GetProperty("ended").GetString() == "shutdown" && newest.GetProperty("endedBy").GetString() == "core:restart"
				&& newest.GetProperty("endedAt").GetString() == "2026-12-14T21:00:30Z", "3507 ledger: Core's restart marks the newest boot as Gauntlet's own shutdown would");
			Check(boots[0].GetProperty("ended").ValueKind == System.Text.Json.JsonValueKind.Null && document.RootElement.GetProperty("releases").GetProperty("Forge").GetDouble() == 1797000000.0
				&& newest.GetProperty("plugins").GetProperty("Mixé").GetProperty("attempts").GetArrayLength() == 1 && json!.Contains("Mixé"),
				"3507 ledger: everything else is kept as it was");
		}
		Check(GauntletStartLedger.Mark(json, "core:restart", now).Mark == GauntletLedgerMark.AlreadyClean, "3507 ledger: an ended boot is not marked twice");
		Check(GauntletStartLedger.Mark(Ledger1.Replace("\"settled\": false", "\"settled\": true"), "x", now).Mark == GauntletLedgerMark.AlreadyClean, "3507 ledger: a settled boot is left alone");
		Check(GauntletStartLedger.Mark("""{"format":1,"boots":[]}""", "x", now).Mark == GauntletLedgerMark.NoBoot
			&& GauntletStartLedger.Mark("""{"format":2,"boots":[]}""", "x", now).Mark == GauntletLedgerMark.Unreadable
			&& GauntletStartLedger.Mark("half", "x", now).Mark == GauntletLedgerMark.Unreadable, "3507 ledger: nothing to mark, another format, broken JSON");

		string folder = Path.Combine(Path.GetTempPath(), "core-gauntlet-ledger-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			Check(GauntletStartLedger.MarkStopped(folder, "core:restart", now) == GauntletLedgerMark.Missing, "3507 ledger: no ledger (containment off, or an older Gauntlet) is left alone");
			string path = Path.Combine(folder, GauntletStartLedger.FileName);
			File.WriteAllText(path, Ledger1);
			Check(GauntletStartLedger.MarkStopped(folder, "core:restart", now) == GauntletLedgerMark.Marked, "3507 ledger: marked on disk");
			byte[] bytes = File.ReadAllBytes(path);
			Check(bytes.Length > 3 && !(bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF), "3507 ledger: written without a BOM (Gauntlet reads it as plain UTF-8)");
			Check(File.ReadAllText(path).Contains("\"ended\": \"shutdown\"") && Directory.GetFiles(folder).Length == 1, "3507 ledger: an atomic replace leaves no temporary file");
			Check(GauntletStartLedger.MarkStopped(folder, "core:restart", now) == GauntletLedgerMark.AlreadyClean, "3507 ledger: a second stop changes nothing");
		}
		finally { Directory.Delete(folder, true); }
	}
}
