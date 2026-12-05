using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.4.2 (docs/eternal/CORE-HEALTH.md): a renamed fork's old folders (fork-renames) and the retired Playhub
// Metadata (metadata-retire), with real folders in a temporary homebrew; and the plugin tidy leaving renamed forks' old
// folders to the rename row.
static class PluginRetirementTests
{
	internal static void Run(Action<bool, string> Check)
	{
		string home = Path.Combine(Path.GetTempPath(), "core-retire-" + Guid.NewGuid().ToString("N"), "homebrew");
		string plugins = Path.Combine(home, "plugins");
		void Plugin(string folder, string name, string version = "1.0.0")
		{
			Directory.CreateDirectory(Path.Combine(plugins, folder));
			File.WriteAllText(Path.Combine(plugins, folder, "plugin.json"), JsonSerializer.Serialize(new { name, author = "x", flags = Array.Empty<string>(), version }));
			// 3.4.8: a whole plugin has its frontend bundle (ForkPresencePolicy.Whole).
			Directory.CreateDirectory(Path.Combine(plugins, folder, "dist"));
			File.WriteAllText(Path.Combine(plugins, folder, "dist", "index.js"), "");
		}
		void Marker(string fork, string status)
		{
			Directory.CreateDirectory(Path.Combine(home, "settings", fork));
			File.WriteAllText(Path.Combine(home, "settings", fork, "." + fork + "-migration.json"), "{\"status\":\"" + status + "\",\"copied\":[]}");
		}
		var forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		var now = new DateTimeOffset(2026, 12, 4, 21, 0, 0, TimeSpan.Zero);
		try
		{
			// ---------- fork renames ----------
			Plugin("romm-dock", "RomM-Dock", "0.33.0-win.17");
			Plugin("Nexus Mods", "Nexus Mods", "1.21.32-anygame.57");
			Plugin("Discord", "Discord", "1.0.3");
			Check(ForkRenameCleanupPolicy.Plan(home, forks).Count == 0, "renames: no new folder installed, no row (the old folders are the forks)");
			Plugin("eternal-collector", "The Collector", "1.0.0");
			Plugin("eternal-assemble", "Assemble", "1.0.0");
			var plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Select(item => item.Folder).SequenceEqual(new[] { "Discord", "romm-dock" }) && plan.All(item => !item.Ready && item.Migration == "missing"),
				"renames: romm-dock and Discord wait while their forks' migrations have not run (Nexus Mods has no eternal-forge yet)");
			HealthRow row = ForkRenameCleanupPolicy.Row(plan, forks)!;
			Check(row is { Id: "fork-renames", Level: HealthLevel.Info, State: "waiting" } && !row.Data.ContainsKey("fix"), "renames: waiting is information, with no button");
			Check(ForkRenameCleanupPolicy.Run(home, "fork-renames-00000000", forks, now).Result == "nothing-to-move", "renames: nothing moves before a migration is done");
			Marker("eternal-collector", "partial");
			Check(ForkRenameCleanupPolicy.Plan(home, forks).All(item => !item.Ready), "renames: a partial migration still waits");
			Marker("eternal-collector", "done");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single(item => item.Folder == "romm-dock").Ready && !plan.Single(item => item.Folder == "Discord").Ready, "renames: The Collector's done marker readies romm-dock only");
			row = ForkRenameCleanupPolicy.Row(plan, forks)!;
			string fix = (string)row.Data["fix"]!;
			Check(row is { Level: HealthLevel.Attention, State: "ready" } && ForkRenameCleanupPolicy.IsAction(fix), "renames: a ready old folder needs attention and offers the move");
			var items = (List<Dictionary<string, object?>>)row.Data["items"]!;
			Check(items.Single(item => (string)item["folder"]! == "romm-dock") is var romm && (string)romm["name"]! == "The Collector" && (string)romm["newFolder"]! == "eternal-collector"
				&& (string)romm["oldName"]! == "RomM-Dock", "renames: the row names the fork, its new folder and the old plugin");
			Check(ForkRenameCleanupPolicy.Run(home, "fork-renames-00000000", forks, now).Result == "changed" && Directory.Exists(Path.Combine(plugins, "romm-dock")),
				"renames: a token for another list moves nothing");
			var loaded = ForkRenameCleanupPolicy.Run(home, fix, forks, now, new[] { "RomM-Dock" });
			Check(loaded.Result == "skipped-loaded" && Directory.Exists(Path.Combine(plugins, "romm-dock")), "renames: an old plugin Decky has loaded stays where it is");
			var run = ForkRenameCleanupPolicy.Run(home, fix, forks, now, new[] { "The Collector", "Assemble" });
			string removed = Path.Combine(home, "plugins-removed");
			string backup = Directory.EnumerateDirectories(removed).Single(path => Path.GetFileName(path).StartsWith("romm-dock-"));
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "romm-dock")) && File.Exists(Path.Combine(backup, "plugin", "romm-dock", "plugin.json"))
				&& File.Exists(Path.Combine(backup, "cleanup.json")), "renames: romm-dock moves to plugins-removed\\romm-dock-<stamp>\\plugin, with cleanup.json");
			Check(Directory.Exists(Path.Combine(plugins, "Discord")) && Directory.Exists(Path.Combine(plugins, "eternal-collector")) && Directory.Exists(Path.Combine(home, "settings", "eternal-collector")),
				"renames: the waiting folder, the new plugin and the settings stay");
			Check(ForkRenameCleanupPolicy.Row(ForkRenameCleanupPolicy.Plan(home, forks), forks) is { State: "waiting" }, "renames: afterwards only Discord waits");
			// Awesome Mix: the old folder carries the same plugin name as the new one.
			Plugin("Awesome Mix", "Awesome Mix", "1.1.7");
			Plugin("eternal-mix", "Awesome Mix", "1.2.0");
			Marker("eternal-mix", "done");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single(item => item.Folder == "Awesome Mix").Ready, "renames: Awesome Mix's old folder is ready once eternal-mix migrated");
			run = ForkRenameCleanupPolicy.Run(home, ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan), forks, now, new[] { "Awesome Mix" });
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Awesome Mix")) && Directory.Exists(Path.Combine(plugins, "eternal-mix")),
				"renames: a name it shares with the new plugin does not keep the old folder (Decky's loaded name says nothing about which copy)");
			// An upstream plugin under an old name is the plugin tidy's, never this row's.
			Directory.Delete(Path.Combine(plugins, "Nexus Mods"), true);
			Plugin("Nexus Mods", "Nexus Mods", "1.21.40");
			Plugin("eternal-forge", "Forge", "1.0.0");
			Marker("eternal-forge", "done");
			Check(!ForkRenameCleanupPolicy.Plan(home, forks).Any(item => item.Folder == "Nexus Mods"), "renames: an upstream decky-nexus in 'Nexus Mods' is not Forge's old folder");

			// ---------- the plugin tidy leaves renamed forks' old folders alone ----------
			string tidyHome = Path.Combine(Path.GetDirectoryName(home)!, "tidy");
			Directory.CreateDirectory(tidyHome);
			var folders = new List<PluginFolderInfo>
			{
				new("eternal-collector", "The Collector", "eternal-collector"), new("romm-dock", "RomM-Dock", "eternal-collector"),
				new("eternal-mix", "Awesome Mix", "eternal-mix"), new("Now Playing Plus", "Now Playing Plus", "eternal-mix"),
			};
			var findings = PluginTidyPolicy.Find(folders, forks);
			Check(!findings.Any(finding => finding.Folder == "romm-dock"), "tidy: romm-dock beside eternal-collector is the rename row's (it waits for the migration)");
			Check(findings.Any(finding => finding.Folder == "Now Playing Plus" && finding.Kind == PluginTidyKind.OlderForkFolder && finding.Kept == "eternal-mix"),
				"tidy: an older folder that is not a rename (Now Playing Plus) is still flagged, beside the new folder");

			// ---------- Playhub Metadata ----------
			Check(MetadataRetirePolicy.Row(MetadataRetirePolicy.Plan(home, forks)) is null, "metadata: not installed, no row");
			Plugin("Playhub-Metadata", "Playhub Metadata", "1.8.13");
			plan = MetadataRetirePolicy.Plan(home, forks);
			row = MetadataRetirePolicy.Row(plan)!;
			Check(row is { Id: "metadata-retire", Level: HealthLevel.Info, State: "installed" } && MetadataRetirePolicy.IsAction((string)row.Data["fix"]!),
				"metadata: installed is information with a confirmed move");
			Check(MetadataRetirePolicy.IsOldName("playhub_metadata") && !MetadataRetirePolicy.IsOldName("Playhub Artworks"), "metadata: the old name in any spelling, nothing else");
			Check(MetadataRetirePolicy.Run(home, (string)row.Data["fix"]!, forks, now, new[] { "Playhub Metadata" }).Result == "skipped-loaded"
				&& Directory.Exists(Path.Combine(plugins, "Playhub-Metadata")), "metadata: left in place while Decky has it loaded");
			run = MetadataRetirePolicy.Run(home, (string)row.Data["fix"]!, forks, now);
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Playhub-Metadata"))
				&& Directory.EnumerateDirectories(removed).Any(path => Path.GetFileName(path).StartsWith("Playhub-Metadata-") && File.Exists(Path.Combine(path, "plugin", "Playhub-Metadata", "plugin.json"))),
				"metadata: moved to plugins-removed\\Playhub-Metadata-<stamp>\\plugin");
			Check(MetadataRetirePolicy.Run(home, (string)row.Data["fix"]!, forks, now).Result == "nothing-to-move", "metadata: a second press moves nothing");

			// ---------- in the Health answer ----------
			HealthReport report = CoreHealthPolicy.Evaluate(new CoreHealthInputs
			{
				Now = now, ServerRead = ServerStatusRead.NotConfigured, CoreVersion = "3.4.2",
				ForkRenames = ForkRenameCleanupPolicy.Row(ForkRenameCleanupPolicy.Plan(home, forks), forks),
				MetadataRetire = MetadataRetirePolicy.Row(new[] { new RetireItem("plugin", "Playhub-Metadata", "playhub-metadata", "Playhub Metadata", "", true) }),
			});
			Check(report.Rows.Any(item => item.Id == "fork-renames") && report.Rows.Any(item => item.Id == "metadata-retire"), "health: both rows are in the answer");
		}
		finally
		{
			try { Directory.Delete(Path.GetDirectoryName(home)!, true); } catch { }
		}
	}
}
