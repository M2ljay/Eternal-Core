using System.Text;
using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.3.12: stale or duplicate Decky plugins (PluginTidy.cs). Folders are flagged against the real
// ProtectedPluginForks.json; removal moves each to homebrew\plugins-removed\<folder>-<stamp> (3.3.18) and never touches a fork's
// current folder. 3.3.18: orphans (no plugin.json), sizes, and folders whose plugin Decky has loaded are skipped.
static class PluginTidyTests
{
	internal static void Run(Action<bool, string> Check)
	{
		IReadOnlyList<ProtectedPluginFork> forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		PluginFolderInfo F(string folder, string? name = null, string? fork = null) => new(folder, name ?? folder, fork);
		PluginFolderInfo Bare(string folder, string? fork = null) => new(folder, null, fork, false);
		string Kinds(IReadOnlyList<PluginTidyFinding> found) => string.Join(", ", found.Select(item => $"{item.Folder}:{PluginTidyPolicy.Code(item.Kind)}>{item.Kept}"));

		var clean = new[] { F("gaming-mode", "Core"), F("Awesome Mix", fork: "eternal-mix"), F("Forge", fork: "eternal-forge"), F("CSS Loader") };
		Check(PluginTidyPolicy.Find(clean, forks).Count == 0, "plugins: a clean folder has nothing to flag");
		Check(PluginTidyPolicy.Row(PluginTidyPolicy.Find(clean, forks)) is { Level: HealthLevel.Ok, State: "none" } row && !row.Data.ContainsKey("fix"), "plugins: clean row is OK, no button");

		var messy = new[]
		{
			F("gaming-mode", "Core"), F("Awesome Mix", fork: "eternal-mix"), F("Now Playing Plus", fork: "eternal-mix"), F("Now Playing"),
			F("Now Playing - Copy", "Now Playing"), F("Forge", fork: "eternal-forge"), F("Forge (2)", "Forge", "eternal-forge"), F("Discord.bak", "Discord"),
		};
		var found = PluginTidyPolicy.Find(messy, forks);
		Check(Kinds(found) == "Forge (2):copy>Forge, Now Playing:replaced>Awesome Mix, Now Playing - Copy:copy>Now Playing, Now Playing Plus:older-fork>Awesome Mix",
			"plugins: old Now Playing, Now Playing Plus and copies flagged beside Awesome Mix: " + Kinds(found));
		Check(!found.Any(item => item.Folder is "Awesome Mix" or "Forge" or "gaming-mode"), "plugins: a fork's current folder and Core's own plugin are never flagged");
		Check(!found.Any(item => item.Folder == "Discord.bak"), "plugins: a copy of a plugin that is not there is not flagged");

		var alone = new[] { F("Now Playing Plus", fork: "eternal-mix"), F("Now Playing") };
		Check(Kinds(PluginTidyPolicy.Find(alone, forks)) == "Now Playing:replaced>Now Playing Plus", "plugins: Now Playing Plus alone is the current fork; it is kept");
		var unclear = new[] { F("Now Playing Plus", "X", "eternal-mix"), F("Awesome Mix 2", "Y", "eternal-mix") };
		Check(PluginTidyPolicy.Find(unclear, forks).Count == 0, "plugins: two fork folders and no clear current one: hands off");
		var upstream = new[] { F("The Collector", fork: "eternal-collector"), F("romm-dock", "RomM-Dock") };
		Check(Kinds(PluginTidyPolicy.Find(upstream, forks)) == "romm-dock:replaced>The Collector", "plugins: upstream RomM-Dock (no fork marker) beside The Collector");
		var noFork = new[] { F("Now Playing"), F("CSS Loader") };
		Check(PluginTidyPolicy.Find(noFork, forks).Count == 0, "plugins: upstream Now Playing alone (no Awesome Mix) is not stale");

		// 3.3.18: orphans. "yes" (only ytmusic_service.py and vendor\ on Vonn's PC) has no plugin.json: flagged. Never a fork's
		// folder without a manifest, Core's own, a hidden folder, or an installed plugin with a valid plugin.json.
		var orphans = new[] { F("gaming-mode", "Core"), F("Awesome Mix", fork: "eternal-mix"), Bare("yes"), Bare(".git"), Bare("Playhub"),
			Bare("The Collector", "eternal-collector"), F("CSS Loader"), new PluginFolderInfo("Broken", null, null, true) };
		Check(Kinds(PluginTidyPolicy.Find(orphans, forks)) == "yes:orphan>", "plugins: only the folder without plugin.json is an orphan: " + Kinds(PluginTidyPolicy.Find(orphans, forks)));
		Check(PluginTidyPolicy.Find(new[] { Bare("Awesome Mix", "eternal-mix") }, forks).Count == 0, "plugins: a fork's current folder is never flagged, manifest or not");
		var orphanRow = PluginTidyPolicy.Row(PluginTidyPolicy.Find(orphans, forks), folder => folder == "yes" ? 22_000_000 : null);
		var orphanItem = ((System.Collections.IEnumerable)orphanRow.Data["items"]!).Cast<Dictionary<string, object?>>().Single();
		Check((string?)orphanItem["kind"] == "orphan" && (long?)orphanItem["bytes"] == 22_000_000 && orphanRow.Level == HealthLevel.Attention,
			"plugins: the orphan is listed with its size and reason, and offers the move");
		Check(PluginTidyPolicy.Token(PluginTidyPolicy.Find(orphans, forks)) != PluginTidyPolicy.Token(found), "plugins: orphans change the token");

		// Where a folder goes: <folder>-<stamp>, then -2, -3 while taken.
		var at = new DateTimeOffset(2026, 12, 2, 13, 4, 5, TimeSpan.Zero);
		string stamp = at.ToLocalTime().ToString("yyyyMMdd-HHmmss");
		var taken = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		string first = PluginTidyPolicy.RemovedTarget("R", "yes", at, taken.Contains)!;
		Check(first == Path.Combine("R", "yes-" + stamp), "plugins: target is plugins-removed\\<name>-<yyyyMMdd-HHmmss>");
		taken.Add(first);
		string second = PluginTidyPolicy.RemovedTarget("R", "yes", at, taken.Contains)!;
		taken.Add(second);
		Check(second == first + "-2" && PluginTidyPolicy.RemovedTarget("R", "yes", at, taken.Contains) == first + "-3", "plugins: a taken name gets -2, then -3");

		var row2 = PluginTidyPolicy.Row(found);
		string token = PluginTidyPolicy.Token(found);
		Check(row2.Level == HealthLevel.Attention && row2.State == "found" && (string?)row2.Data["fix"] == "plugins-tidy-" + token && PluginTidyPolicy.IsAction("plugins-tidy-" + token),
			"plugins: findings need attention and offer one button carrying a token");
		Check(PluginTidyPolicy.Token(found.Take(2).ToList()) != token, "plugins: a different set of folders has a different token");
		Check(!PluginTidyPolicy.IsAction("plugins-tidy-xyz") && !PluginTidyPolicy.IsAction("display-save"), "plugins: only well-formed tidy ids are accepted");

		// The file system: real folders, real manifests, real moves.
		string root = Path.Combine(Path.GetTempPath(), "core3312-plugins-" + Guid.NewGuid().ToString("N"));
		string plugins = Path.Combine(root, "homebrew", "plugins");
		void Plugin(string folder, string name, string? version = null)
		{
			Directory.CreateDirectory(Path.Combine(plugins, folder));
			File.WriteAllText(Path.Combine(plugins, folder, "plugin.json"), JsonSerializer.Serialize(new { name }), Encoding.UTF8);
			File.WriteAllText(Path.Combine(plugins, folder, "package.json"), JsonSerializer.Serialize(new { version = version ?? "1.0.0" }), Encoding.UTF8);
			File.WriteAllText(Path.Combine(plugins, folder, "main.py"), "# " + folder, Encoding.UTF8);
		}
		try
		{
			Plugin("gaming-mode", "Core");
			Plugin("Awesome Mix", "Awesome Mix", "13.0.0");
			Plugin("Now Playing Plus", "Now Playing Plus", "2.6.0");
			Plugin("Now Playing", "Now Playing", "2.5.2");
			Plugin("Now Playing - Copy", "Now Playing", "2.5.2");
			var read = PluginTidyPolicy.Read(plugins, forks);
			Check(read.Single(item => item.Folder == "Awesome Mix").ForkId == "eternal-mix" && read.Single(item => item.Folder == "Now Playing").ForkId is null,
				"plugins: folders read with their fork identity");
			var onDisk = PluginTidyPolicy.Find(read, forks);
			Check(onDisk.Count == 3, "plugins: three folders to move on disk: " + Kinds(onDisk));
			var now = new DateTimeOffset(2026, 11, 29, 14, 5, 6, TimeSpan.Zero);
			var stale = PluginTidyPolicy.Move(plugins, "plugins-tidy-00000000", forks, now);
			Check(stale.Result == "changed" && stale.Moved.Count == 0 && Directory.Exists(Path.Combine(plugins, "Now Playing")), "plugins: a token that no longer matches moves nothing");
			var moved = PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(onDisk), forks, now);
			string removed = Path.Combine(root, "homebrew", "plugins-removed");
			string stampNow = now.ToLocalTime().ToString("yyyyMMdd-HHmmss");
			Check(moved.Result == "moved" && moved.Moved.Count == 3 && moved.Destination == removed, "plugins: confirmed: all three moved");
			Check(Directory.Exists(Path.Combine(plugins, "Awesome Mix")) && Directory.Exists(Path.Combine(plugins, "gaming-mode")), "plugins: Awesome Mix and Core stay");
			Check(File.Exists(Path.Combine(removed, "Now Playing Plus-" + stampNow, "main.py")) && File.Exists(Path.Combine(removed, "Now Playing - Copy-" + stampNow, "plugin.json")),
				"plugins: each moved folder is whole under plugins-removed\\<name>-<stamp>, nothing deleted");
			Check(moved.Targets.Count == 3 && moved.Targets.All(target => target.StartsWith(removed, StringComparison.Ordinal)), "plugins: the answer names where each went");
			Check(PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(onDisk), forks, now).Result == "nothing-to-move", "plugins: pressing again moves nothing");
			Plugin("Now Playing", "Now Playing", "2.5.2");
			var again = PluginTidyPolicy.Find(PluginTidyPolicy.Read(plugins, forks), forks);
			var second2 = PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(again), forks, now);
			Check(second2.Result == "moved" && Directory.Exists(Path.Combine(removed, "Now Playing-" + stampNow + "-2")) && Directory.Exists(Path.Combine(removed, "Now Playing-" + stampNow)),
				"plugins: the same name moved again in the same second gets -2; the first stays");

			// 3.3.18: the orphan "yes" (no plugin.json) on disk, with its size; moved like the others.
			string yes = Path.Combine(plugins, "yes");
			Directory.CreateDirectory(Path.Combine(yes, "vendor", "ytmusicapi"));
			File.WriteAllBytes(Path.Combine(yes, "ytmusic_service.py"), new byte[1000]);
			File.WriteAllBytes(Path.Combine(yes, "vendor", "ytmusicapi", "a.py"), new byte[2500]);
			var withOrphan = PluginTidyPolicy.Read(plugins, forks);
			Check(withOrphan.Single(item => item.Folder == "Awesome Mix").PluginName == "Awesome Mix", "plugins: a plugin.json with a byte order mark is read (its name)");
			Check(withOrphan.Single(item => item.Folder == "yes").HasManifest == false && withOrphan.Single(item => item.Folder == "Awesome Mix").HasManifest,
				"plugins: a folder without plugin.json is read as such");
			Check(PluginTidyPolicy.FolderSize(yes) == 3500, "plugins: the orphan's size counts its whole tree");
			Check(PluginTidyPolicy.FolderSize(Path.Combine(plugins, "missing")) is null, "plugins: a missing folder has no size");
			// 3.3.19: Health never waits long for a size: over budget answers null, the cached size comes on a later answer.
			Check(PluginTidyPolicy.FolderSize(yes, TimeSpan.Zero) is null, "plugins: a tree over the time budget answers null, not a partial count");
			Check(PluginTidyPolicy.CachedFolderSize(yes) == 3500, "plugins: a small tree is measured within the budget and cached");
			Check(PluginTidyPolicy.CachedFolderSize(Path.Combine(plugins, "missing")) is null, "plugins: a missing folder has no cached size");
			var orphanFound = PluginTidyPolicy.Find(withOrphan, forks);
			Check(Kinds(orphanFound) == "yes:orphan>", "plugins: on disk, only yes is flagged: " + Kinds(orphanFound));

			// Decky has the plugin loaded: skipped and named; the others still move.
			Plugin("Now Playing Plus", "Now Playing Plus", "2.6.0");
			var loadedFound = PluginTidyPolicy.Find(PluginTidyPolicy.Read(plugins, forks), forks);
			var skipping = PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(loadedFound), forks, now, new[] { "Now Playing Plus", "Awesome Mix" });
			Check(skipping.Result == "partial" && skipping.Skipped.SequenceEqual(new[] { "Now Playing Plus" }) && skipping.Moved.SequenceEqual(new[] { "yes" }),
				"plugins: a folder whose plugin Decky has loaded is skipped; the orphan moves: " + skipping.Result);
			Check(Directory.Exists(Path.Combine(plugins, "Now Playing Plus")) && !Directory.Exists(yes) && File.Exists(Path.Combine(removed, "yes-" + stampNow, "vendor", "ytmusicapi", "a.py")),
				"plugins: the loaded folder stays, the orphan is whole in plugins-removed");
			var onlyLoaded = PluginTidyPolicy.Find(PluginTidyPolicy.Read(plugins, forks), forks);
			var none = PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(onlyLoaded), forks, now, new[] { "now playing plus" });
			Check(none.Result == "skipped-loaded" && none.Moved.Count == 0 && none.Destination is null, "plugins: only loaded folders left: nothing moves, the answer says why");
			Check(Directory.Exists(Path.Combine(plugins, "Awesome Mix")) && Directory.Exists(Path.Combine(plugins, "gaming-mode")), "plugins: installed plugins are never touched");
		}
		finally { try { Directory.Delete(root, true); } catch { } }
	}
}
