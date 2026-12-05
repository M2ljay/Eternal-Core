using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.4.5: the plugins Core folded in (Playhub Notifications, Launch Curtain) and Assemble's old folders
// (Discord, playhub-discord) put away on the Renamed plugins row: only after Core's carry-over marker (or the fork's
// migration) says done or none, moved to plugins-removed, settings untouched; and the plugin folders row counting them as
// duplicates. 3.4.6: LoZazaMastro's Weather too, once Core's own weather has its place (its settings stay).
static class FoldRetireTests
{
	internal static void Run(Action<bool, string> Check)
	{
		string home = Path.Combine(Path.GetTempPath(), "core-fold-" + Guid.NewGuid().ToString("N"), "homebrew");
		string plugins = Path.Combine(home, "plugins");
		void Plugin(string folder, string name, string version = "1.0.0")
		{
			Directory.CreateDirectory(Path.Combine(plugins, folder));
			File.WriteAllText(Path.Combine(plugins, folder, "plugin.json"), JsonSerializer.Serialize(new { name, author = "LoZazaMastro", flags = Array.Empty<string>(), version }));
			// 3.4.8: a whole plugin has its frontend bundle (ForkPresencePolicy.Whole).
			Directory.CreateDirectory(Path.Combine(plugins, folder, "dist"));
			File.WriteAllText(Path.Combine(plugins, folder, "dist", "index.js"), "");
		}
		void Marker(string settingsFolder, string file, string status)
		{
			Directory.CreateDirectory(Path.Combine(home, "settings", settingsFolder));
			File.WriteAllText(Path.Combine(home, "settings", settingsFolder, file), "{\"status\":\"" + status + "\"}");
		}
		var forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		var now = new DateTimeOffset(2026, 12, 5, 10, 0, 0, TimeSpan.Zero);
		try
		{
			Plugin("gaming-mode", "Playhub");
			Plugin("playhub-notifications", "Playhub Notifications", "1.3.1");
			Plugin("launch-curtain", "Launch Curtain", "3.0.0");
			Directory.CreateDirectory(Path.Combine(home, "data", "playhub-notifications"));
			File.WriteAllText(Path.Combine(home, "data", "playhub-notifications", "playhub-notifications.json"), "{}");

			var plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Select(item => item.Folder).SequenceEqual(new[] { "launch-curtain", "playhub-notifications" }) && plan.All(item => !item.Ready && item.Migration == "missing"),
				"fold: both folded plugins listed, waiting until Core has carried their settings over; Core itself not listed");
			Check(ForkRenameCleanupPolicy.Row(plan, forks) is { State: "waiting", Level: HealthLevel.Info } row && !row.Data.ContainsKey("fix"), "fold: waiting shows no button");

			Marker("gaming-mode", ".core-notifications-migration.json", "done");
			Marker("gaming-mode", ".core-launch-screen-migration.json", "partial");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single(item => item.Folder == "playhub-notifications").Ready && !plan.Single(item => item.Folder == "launch-curtain").Ready,
				"fold: Core's done marker readies the notifications folder only (a partial marker waits)");
			HealthRow ready = ForkRenameCleanupPolicy.Row(plan, forks)!;
			var items = (List<Dictionary<string, object?>>)ready.Data["items"]!;
			Check(ready.State == "ready" && items.Single(item => (string)item["folder"]! == "playhub-notifications") is var n && (string)n["name"]! == "Core Notifications"
				&& (string)n["oldName"]! == "Playhub Notifications" && n["builtIn"] is true, "fold: the row names Core's built-in replacement and the old plugin");

			string fix = (string)ready.Data["fix"]!;
			var skipped = ForkRenameCleanupPolicy.Run(home, fix, forks, now, new[] { "Playhub Notifications" });
			Check(skipped.Result == "skipped-loaded" && Directory.Exists(Path.Combine(plugins, "playhub-notifications")), "fold: a folded plugin Decky has loaded stays (moved while Decky is stopped)");
			var run = ForkRenameCleanupPolicy.Run(home, fix, forks, now, loaded: null);
			string removed = Path.Combine(home, "plugins-removed");
			string backup = Directory.EnumerateDirectories(removed).Single(path => Path.GetFileName(path).StartsWith("playhub-notifications-"));
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "playhub-notifications"))
				&& File.Exists(Path.Combine(backup, "plugin", "playhub-notifications", "plugin.json")) && File.ReadAllText(Path.Combine(backup, "cleanup.json")).Contains("folded-into-core:core-notifications"),
				"fold: the notifications folder moves to plugins-removed with cleanup.json saying why");
			Check(File.Exists(Path.Combine(home, "data", "playhub-notifications", "playhub-notifications.json")) && Directory.Exists(Path.Combine(plugins, "launch-curtain"))
				&& Directory.Exists(Path.Combine(plugins, "gaming-mode")),
				"fold: its data, the waiting Launch Curtain and Core stay");

			// "none" (nothing to copy) is as final as "done"; found by plugin.json name in another folder too; Core's
			// settings folder may be named Playhub.
			Directory.Move(Path.Combine(plugins, "launch-curtain"), Path.Combine(plugins, "Launch Curtain"));
			Directory.Delete(Path.Combine(home, "settings", "gaming-mode"), true);
			Marker("Playhub", ".core-launch-screen-migration.json", "none");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single().Folder == "Launch Curtain" && plan.Single().Ready, "fold: Launch Curtain by name, ready on a 'none' marker in settings\\Playhub");
			run = ForkRenameCleanupPolicy.Run(home, ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan), forks, now);
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Launch Curtain")), "fold: Launch Curtain put away");

			// Assemble's old folders: Discord and playhub-discord, once eternal-assemble is installed and has migrated.
			Plugin("Discord", "Discord", "1.0.6");
			Plugin("playhub-discord", "Discord", "1.0.3");
			Check(ForkRenameCleanupPolicy.Plan(home, forks).Count == 0, "discord: without eternal-assemble the old folders are not touched");
			Plugin("eternal-assemble", "Assemble", "1.1.0");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Select(item => item.Folder).SequenceEqual(new[] { "Discord", "playhub-discord" }) && plan.All(item => !item.Ready), "discord: both old folders wait for Assemble's migration");
			HealthRow tidy = new("plugin-tidy", HealthLevel.Ok, "none", new Dictionary<string, object?>(StringComparer.Ordinal));
			HealthRow merged = ForkRenameCleanupPolicy.Consistent(tidy, ForkRenameCleanupPolicy.Row(plan, forks));
			Check(merged is { State: "none", Level: HealthLevel.Ok } && (int)merged.Data["renamedElsewhere"]! == 2, "discord: the old Discord folders are on Renamed plugins only (3.4.8: never counted twice)");
			Marker("eternal-assemble", ".eternal-assemble-migration.json", "done");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			merged = ForkRenameCleanupPolicy.Consistent(tidy, ForkRenameCleanupPolicy.Row(plan, forks));
			Check(plan.All(item => item.Ready) && ForkRenameCleanupPolicy.Row(plan, forks) is { Level: HealthLevel.Attention } readyRow && readyRow.Data.ContainsKey("fix")
				&& merged is { State: "none", Level: HealthLevel.Ok } && !merged.Data.ContainsKey("fix"), "discord: ready after Assemble migrated, with the one-press fix on Renamed plugins only");
			run = ForkRenameCleanupPolicy.Run(home, ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan), forks, now, new[] { "Assemble" });
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Discord")) && !Directory.Exists(Path.Combine(plugins, "playhub-discord")) && Directory.Exists(Path.Combine(plugins, "eternal-assemble")),
				"discord: both old folders put away, Assemble stays");
			Check(ForkRenameCleanupPolicy.Plan(home, forks).Count == 0, "afterwards: nothing left to put away");

			// 3.4.6: the Weather plugin (found by its plugin.json name in any folder), once Core's weather has its place.
			Plugin("Weather-Project", "Weather", "2.1.1");
			Directory.CreateDirectory(Path.Combine(home, "settings", "Weather-Project"));
			File.WriteAllText(Path.Combine(home, "settings", "Weather-Project", "minimal-weather.json"), "{\"location\":\"Brooklyn\",\"location_set\":true}");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single() is { Folder: "Weather-Project", Owner: "core-weather", Ready: false, Migration: "missing" }, "weather: listed, waiting until Core's weather has its place");
			Marker("Playhub", ".core-weather-migration.json", "done");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			var weatherItems = (List<Dictionary<string, object?>>)ForkRenameCleanupPolicy.Row(plan, forks)!.Data["items"]!;
			Check(plan.Single().Ready && (string)weatherItems.Single()["name"]! == "Core Weather" && (string)weatherItems.Single()["oldName"]! == "Weather", "weather: ready once Core has its place; the row names Core Weather");
			string weatherFix = ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan);
			Check(ForkRenameCleanupPolicy.Run(home, weatherFix, forks, now, new[] { "Weather" }).Result == "skipped-loaded" && Directory.Exists(Path.Combine(plugins, "Weather-Project")), "weather: stays while Decky has it loaded");
			run = ForkRenameCleanupPolicy.Run(home, weatherFix, forks, now, loaded: null);
			Check(run.Result == "moved" && !Directory.Exists(Path.Combine(plugins, "Weather-Project")) && File.Exists(Path.Combine(home, "settings", "Weather-Project", "minimal-weather.json")),
				"weather: its folder put away (recoverable from plugins-removed), its settings untouched");
		}
		finally
		{
			try { Directory.Delete(Path.GetDirectoryName(home)!, true); } catch (IOException) { }
		}
	}
}
