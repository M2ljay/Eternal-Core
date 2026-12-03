using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core Mark IV (docs/eternal/GAUNTLET.md, CORE-HEALTH.md): the plugin failures Eternal-Gauntlet records in
// homebrew\settings\gauntlet-failures.json (the format in Gauntlet's ETERNAL.md), and the old Playhub Artworks beside
// Armory, with real folders in a temporary homebrew.
static class GauntletHealthTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Failures(Check);
		Armory(Check);
	}

	static void Failures(Action<bool, string> Check)
	{
		const string sample = """
		{
		  "format": 1,
		  "updated": "2026-12-03T17:52:24Z",
		  "failures": [
		    { "plugin": "Awesome Mix", "folder": "Awesome Mix", "stage": "start", "error": "Traceback (most recent call last):\n  File \"C:\\Users\\vonn\\homebrew\\plugins\\Awesome Mix\\main.py\", line 3\nModuleNotFoundError: No module named 'ytmusicapi'", "time": "2026-12-03T17:52:24Z", "count": 2, "loader": "v3.3.1" },
		    { "plugin": "Forge", "folder": null, "stage": "install", "error": "OSError: token=abcdef0123456789abcdef0123456789 refused", "time": "2026-12-03T16:00:00Z", "count": 1, "loader": "v3.3.1" },
		    { "plugin": "", "stage": "start", "error": "x" },
		    { "plugin": "Odd", "stage": "teleport", "error": "x" }
		  ]
		}
		""";
		var failures = GauntletFailuresPolicy.Parse(sample);
		Check(failures is { Count: 2 } && failures[0].Stage == "start" && failures[0].Count == 2 && failures[1].Folder is null,
			"gauntlet failures: format 1 parses; entries without a plugin or with an unknown stage are skipped");
		Check(failures![0].Error == "ModuleNotFoundError: No module named 'ytmusicapi'", "gauntlet failures: a traceback shows its last line: " + failures[0].Error);
		Check(!failures[1].Error.Contains("abcdef0123456789"), "gauntlet failures: secrets in the error are masked: " + failures[1].Error);
		Check(GauntletFailuresPolicy.Parse("{\"format\":2,\"failures\":[]}") is null && GauntletFailuresPolicy.Parse("not json") is null,
			"gauntlet failures: another format or broken JSON is not read");

		HealthRow row = GauntletFailuresPolicy.Row(GauntletFailuresRead.Ok, failures);
		var items = (List<Dictionary<string, object?>>)row.Data["items"]!;
		Check(row is { Id: "plugin-failures", Level: HealthLevel.Attention, State: "found" } && (int)row.Data["count"]! == 2
			&& (string)items[0]["plugin"]! == "Awesome Mix" && (string)items[0]["stage"]! == "start",
			"gauntlet failures: a row naming each failing plugin and its stage, newest first");

		string folder = Path.Combine(Path.GetTempPath(), "core-gauntlet-failures-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, GauntletFailuresPolicy.FileName);
			var missing = GauntletFailuresPolicy.Read(path);
			Check(missing.Read == GauntletFailuresRead.Missing && GauntletFailuresPolicy.Row(missing.Read, missing.Failures) is { Level: HealthLevel.Ok, State: "none" },
				"gauntlet failures: no file is no failures (OK)");
			File.WriteAllText(path, "{ half a file");
			var broken = GauntletFailuresPolicy.Read(path);
			Check(broken.Read == GauntletFailuresRead.Unreadable && GauntletFailuresPolicy.Row(broken.Read, broken.Failures) is { Level: HealthLevel.Ok, State: "none" }
				&& (string)GauntletFailuresPolicy.Row(broken.Read, broken.Failures).Data["read"]! == "unreadable",
				"gauntlet failures: an unreadable file is no data, not a problem");
			File.WriteAllText(path, sample);
			// The loader replaces the file while Core reads it: Core must not hold a lock that blocks the rename.
			using (var reader = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
			{
				var shared = GauntletFailuresPolicy.Read(path);
				Check(shared.Read == GauntletFailuresRead.Ok && shared.Failures.Count == 2, "gauntlet failures: read with sharing while another reader has it open");
			}
			string temporary = path + ".tmp";
			File.WriteAllText(temporary, "{\"format\":1,\"failures\":[]}");
			File.Move(temporary, path, overwrite: true);
			Check(GauntletFailuresPolicy.Read(path) is { Read: GauntletFailuresRead.Ok, Failures.Count: 0 }, "gauntlet failures: an atomic replace by the loader is read next round");
		}
		finally { Directory.Delete(folder, true); }

		// The row reaches the answer through the policy.
		var report = CoreHealthPolicy.Evaluate(new CoreHealthInputs
		{
			Now = DateTimeOffset.Now, ServerRead = ServerStatusRead.NotConfigured, PcDrive = "C:\\", PcFreeBytes = 1, PcTotalBytes = 2,
			CoreVersion = "3.4.0", PluginFailures = row,
		});
		Check(report.Rows.Any(item => item.Id == "plugin-failures"), "gauntlet failures: the row is in the Health answer");
	}

	static void Armory(Action<bool, string> Check)
	{
		string home = Path.Combine(Path.GetTempPath(), "core-armory-" + Guid.NewGuid().ToString("N"), "homebrew");
		string plugins = Path.Combine(home, "plugins");
		void Plugin(string folder, string name, string version = "1.0.0")
		{
			Directory.CreateDirectory(Path.Combine(plugins, folder));
			File.WriteAllText(Path.Combine(plugins, folder, "plugin.json"), JsonSerializer.Serialize(new { name, author = "x", flags = Array.Empty<string>() }));
			File.WriteAllText(Path.Combine(plugins, folder, "package.json"), JsonSerializer.Serialize(new { name = folder, version }));
		}
		void Marker(string status)
		{
			Directory.CreateDirectory(Path.Combine(home, "settings", "eternal-armory"));
			File.WriteAllText(Path.Combine(home, "settings", "eternal-armory", ArmoryCleanupPolicy.MigrationMarker), "{\"status\":\"" + status + "\"}");
		}
		var forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		try
		{
			ProtectedPluginFork? armoryFork = forks.FirstOrDefault(fork => fork.Id == "eternal-armory");
			Check(armoryFork is { DisplayName: "Armory", Repository: "M2ljay/Eternal-Armory" } && armoryFork.Supersedes.Contains("LoZazaMastro/Playhub-Artworks")
				&& armoryFork.Folders.SequenceEqual(new[] { "eternal-armory" }) && armoryFork.PluginNames.SequenceEqual(new[] { "Armory" }),
				"armory: the protected fork list knows Armory");
			Check(ArmoryCleanupPolicy.IsOldName("Playhub-Artworks") && ArmoryCleanupPolicy.IsOldName("playhub_artworks") && ArmoryCleanupPolicy.IsOldName("Playhub Artworks")
				&& !ArmoryCleanupPolicy.IsOldName("Playhub-Metadata") && !ArmoryCleanupPolicy.IsOldName("eternal-armory"), "armory: the old plugin in any case or spelling");
			Check(ArmoryCleanupPolicy.ParseMigrationStatus("{\"status\":\"done\",\"copied\":[]}") == "done" && ArmoryCleanupPolicy.ParseMigrationStatus("{\"status\":\"weird\"}") == "unreadable",
				"armory: the migration marker's status");

			Plugin("Playhub-Artworks", "Playhub Artworks");
			Check(ArmoryCleanupPolicy.Plan(home, forks) is null, "armory: without Armory, the old plugin is left alone (no row)");
			Plugin("eternal-armory", "Armory", "1.3.0-eternal.1");
			Plugin("playhub-artworks-store", "Playhub Artworks");
			foreach (string kind in ArmoryCleanupPolicy.DataKinds)
			{
				Directory.CreateDirectory(Path.Combine(home, kind, "Playhub-Artworks"));
				File.WriteAllText(Path.Combine(home, kind, "Playhub-Artworks", kind + ".txt"), kind);
			}
			string icons = Path.Combine(home, "data", "Playhub-Artworks", "automatic_icons");
			Directory.CreateDirectory(icons);
			File.WriteAllText(Path.Combine(icons, "123.png"), "icon");
			Directory.CreateDirectory(Path.Combine(home, "data", "Playhub-Artworks", "perfect_sources"));

			ArmoryCleanupPlan? plan = ArmoryCleanupPolicy.Plan(home, forks);
			Check(plan is { ArmoryFolder: "eternal-armory", MigrationStatus: "missing", HasOldPlugin: true, KeepsIcons: true } && plan.Items.Count == 2
				&& plan.Items.All(item => item.Kind == "plugin") && plan.KeptUntilMigrated.Count == 3,
				"armory: both old plugin folders offered; settings, data and logs wait for Armory's migration");
			HealthRow row = ArmoryCleanupPolicy.Row(plan)!;
			Check(row is { Id: "armory-tidy", Level: HealthLevel.Attention, State: "old-plugin" } && ArmoryCleanupPolicy.IsAction((string)row.Data["fix"]!),
				"armory: an attention row with a confirmed action");

			var stale = ArmoryCleanupPolicy.Run(home, "armory-tidy-00000000", forks, DateTimeOffset.Now);
			Check(stale.Result == "changed" && Directory.Exists(Path.Combine(plugins, "Playhub-Artworks")), "armory: a token for another list moves nothing");

			var loaded = ArmoryCleanupPolicy.Run(home, (string)row.Data["fix"]!, forks, new DateTimeOffset(2026, 12, 3, 22, 0, 0, TimeSpan.Zero), new[] { "Playhub Artworks" });
			Check(loaded.Result == "skipped-loaded" && loaded.Moved.Count == 0 && Directory.Exists(Path.Combine(plugins, "Playhub-Artworks")),
				"armory: nothing moves while Decky has the old plugin loaded");

			Marker("partial");
			plan = ArmoryCleanupPolicy.Plan(home, forks);
			Check(plan!.Items.All(item => item.Kind == "plugin") && plan.MigrationStatus == "partial", "armory: a partial migration keeps the old settings");

			Marker("done");
			plan = ArmoryCleanupPolicy.Plan(home, forks);
			Check(plan!.Items.Count == 5 && plan.KeptUntilMigrated.Count == 0, "armory: a finished migration adds settings, data and logs");
			var now = new DateTimeOffset(2026, 12, 3, 22, 5, 0, TimeSpan.Zero);
			var run = ArmoryCleanupPolicy.Run(home, ArmoryCleanupPolicy.ActionPrefix + ArmoryCleanupPolicy.Token(plan), forks, now);
			string backup = run.Backup!;
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Playhub-Artworks")) && !Directory.Exists(Path.Combine(plugins, "playhub-artworks-store"))
				&& Directory.Exists(Path.Combine(plugins, "eternal-armory")), "armory: the old plugin folders are put away, Armory stays: " + string.Join(", ", run.Moved));
			Check(File.Exists(Path.Combine(backup, "plugin", "Playhub-Artworks", "plugin.json")) && File.ReadAllText(Path.Combine(backup, "settings", "Playhub-Artworks", "settings.txt")) == "settings"
				&& File.Exists(Path.Combine(backup, "logs", "Playhub-Artworks", "logs.txt")) && File.Exists(Path.Combine(backup, "data", "Playhub-Artworks", "data.txt"))
				&& Directory.Exists(Path.Combine(backup, "data", "Playhub-Artworks", "perfect_sources")) && File.Exists(Path.Combine(backup, "cleanup.json")),
				"armory: everything moved is in the dated backup under plugins-removed, with a receipt");
			Check(File.ReadAllText(Path.Combine(icons, "123.png")) == "icon" && !Directory.Exists(Path.Combine(backup, "data", "Playhub-Artworks", "automatic_icons"))
				&& Directory.EnumerateFileSystemEntries(Path.Combine(home, "data", "Playhub-Artworks")).Count() == 1,
				"armory: data\\Playhub-Artworks\\automatic_icons is never moved");
			Check(!Directory.Exists(Path.Combine(home, "settings", "Playhub-Artworks")) && Directory.Exists(Path.Combine(home, "settings", "eternal-armory")),
				"armory: Armory's own settings stay");
			Check(ArmoryCleanupPolicy.Plan(home, forks) is null, "armory: nothing left to put away, no row (the icons alone are not offered)");
		}
		finally { Directory.Delete(Path.GetDirectoryName(home)!, true); }
	}
}
