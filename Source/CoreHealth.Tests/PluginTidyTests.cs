using System.Text;
using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.3.12: stale or duplicate Decky plugins (PluginTidy.cs). Folders are flagged against the real
// ProtectedPluginForks.json; removal moves them to homebrew\plugins-removed\<stamp>\ and never touches a fork's current folder.
static class PluginTidyTests
{
	internal static void Run(Action<bool, string> Check)
	{
		IReadOnlyList<ProtectedPluginFork> forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		PluginFolderInfo F(string folder, string? name = null, string? fork = null) => new(folder, name ?? folder, fork);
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
			string removed = Path.Combine(root, "homebrew", "plugins-removed", now.ToLocalTime().ToString("yyyyMMdd-HHmmss"));
			Check(moved.Result == "moved" && moved.Moved.Count == 3 && moved.Destination == removed, "plugins: confirmed: all three moved");
			Check(Directory.Exists(Path.Combine(plugins, "Awesome Mix")) && Directory.Exists(Path.Combine(plugins, "gaming-mode")), "plugins: Awesome Mix and Core stay");
			Check(File.Exists(Path.Combine(removed, "Now Playing Plus", "main.py")) && File.Exists(Path.Combine(removed, "Now Playing - Copy", "plugin.json")),
				"plugins: moved folders are whole and recoverable, nothing deleted");
			Check(PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(onDisk), forks, now).Result == "nothing-to-move", "plugins: pressing again moves nothing");
			Plugin("Now Playing", "Now Playing", "2.5.2");
			var again = PluginTidyPolicy.Find(PluginTidyPolicy.Read(plugins, forks), forks);
			var second = PluginTidyPolicy.Move(plugins, "plugins-tidy-" + PluginTidyPolicy.Token(again), forks, now);
			Check(second.Result == "moved" && second.Destination == removed + "-2", "plugins: a second move in the same second gets its own folder");
		}
		finally { try { Directory.Delete(root, true); } catch { } }
	}
}
