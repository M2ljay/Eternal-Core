using System.Text.Json;
using Playhub.Shared;

// Eternal Core Mark IV (docs/eternal/GAUNTLET.md): which Eternal-Gauntlet line a Steam client gets, the manual override,
// the CI package manifest, the installed marker, the agent's swap rule and the switches Core starts the loader with.
static class GauntletLineTests
{
	internal static void Run(Action<bool, string> Check)
	{
		// steamui\index.html: the ES-module client loads <script type="module">.
		const string modules = "<!doctype html><html><head><script type=\"module\" crossorigin src=\"/assets/index-abc.js\"></script></head></html>";
		const string modulesBare = "<html><script src='a.js' type=module></script></html>";
		const string webpack = "<html><head><script src=\"/library.js\"></script><script>window.webpackChunksteamui=[]</script></head></html>";
		Check(GauntletLine.KindFromIndexHtml(modules) == SteamUiKind.EsModules && GauntletLine.KindFromIndexHtml(modulesBare) == SteamUiKind.EsModules,
			"gauntlet: <script type=module> (quoted or bare) is the ES-module client");
		Check(GauntletLine.KindFromIndexHtml(webpack) == SteamUiKind.Webpack, "gauntlet: scripts without type=module are webpack Steam");
		Check(GauntletLine.KindFromIndexHtml("<html><body>no scripts</body></html>") == SteamUiKind.Unknown && GauntletLine.KindFromIndexHtml(null) == SteamUiKind.Unknown
			&& GauntletLine.KindFromIndexHtml("<script type=\"text/javascript\" data-x=\"module\"></script>") == SteamUiKind.Webpack,
			"gauntlet: no script tag is unknown; the word module elsewhere in a tag is not a module script");

		// The choice: override, then the file and the running Steam, else 3.x.
		Check(GauntletLine.Choose(GauntletLineOverride.Auto, SteamUiKind.EsModules, SteamUiKind.Unknown).Major == 4
			&& GauntletLine.Choose(GauntletLineOverride.Auto, SteamUiKind.Webpack, SteamUiKind.Unknown).Major == 3, "gauntlet: the file marker picks the line");
		var disagree = GauntletLine.Choose(GauntletLineOverride.Auto, SteamUiKind.Webpack, SteamUiKind.EsModules);
		Check(disagree.Major == 4 && disagree.Reason.Contains("running Steam"), "gauntlet: when the file and the running Steam disagree, the running Steam wins (logged)");
		Check(GauntletLine.Choose(GauntletLineOverride.Auto, SteamUiKind.Unknown, SteamUiKind.EsModules).Major == 4, "gauntlet: no file, the running Steam decides");
		var unknown = GauntletLine.Choose(GauntletLineOverride.Auto, SteamUiKind.Unknown, SteamUiKind.Unknown);
		Check(unknown.Major == 3 && !unknown.Manual, "gauntlet: nothing known: 3.x, for today's stable Steam");
		var manual = GauntletLine.Choose(GauntletLineOverride.Four, SteamUiKind.Webpack, SteamUiKind.Webpack);
		Check(manual is { Major: 4, Manual: true } && GauntletLine.Choose(GauntletLineOverride.Three, SteamUiKind.EsModules, SteamUiKind.EsModules).Major == 3,
			"gauntlet: the manual override wins over both");
		Check(GauntletLine.ParseOverride("4") == GauntletLineOverride.Four && GauntletLine.ParseOverride(" V3 ") == GauntletLineOverride.Three
			&& GauntletLine.ParseOverride("modules") == GauntletLineOverride.Four && GauntletLine.ParseOverride("auto") == GauntletLineOverride.Auto
			&& GauntletLine.ParseOverride("5") == GauntletLineOverride.Auto && GauntletLine.ParseOverride(null) == GauntletLineOverride.Auto, "gauntlet: override values");
		Check(GauntletLine.ParseOverrideFromConfig("{\"gaming\":{\"deckyLine\":\"4\",\"other\":1}}") == GauntletLineOverride.Four
			&& GauntletLine.ParseOverrideFromConfig("{\"Gaming\":{\"DeckyLine\":3}}") == GauntletLineOverride.Three
			&& GauntletLine.ParseOverrideFromConfig("{\"gaming\":{}}") == GauntletLineOverride.Auto && GauntletLine.ParseOverrideFromConfig("broken") == GauntletLineOverride.Auto,
			"gauntlet: gaming.deckyLine in config.json");

		string folder = Path.Combine(Path.GetTempPath(), "core-gauntlet-" + Guid.NewGuid().ToString("N"));
		try
		{
			Directory.CreateDirectory(Path.Combine(folder, "steamui"));
			Check(GauntletLine.ReadSteamUi(folder).Kind == SteamUiKind.Unknown && GauntletLine.ReadSteamUi(null).Kind == SteamUiKind.Unknown, "gauntlet: no index.html, unknown (never throws)");
			File.WriteAllText(Path.Combine(folder, "steamui", "index.html"), modules);
			using (new FileStream(Path.Combine(folder, "steamui", "index.html"), FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite | FileShare.Delete))
				Check(GauntletLine.ReadSteamUi(folder).Kind == SteamUiKind.EsModules, "gauntlet: index.html is read while Steam holds it open");
			File.WriteAllText(Path.Combine(folder, "config.json"), "{\"gaming\":{\"deckyLine\":\"3\"}}");
			Check(GauntletLine.ReadOverride(Path.Combine(folder, "config.json")) == GauntletLineOverride.Three && GauntletLine.ReadOverride(Path.Combine(folder, "none.json")) == GauntletLineOverride.Auto,
				"gauntlet: the override is read from the agent's config file");
		}
		finally { Directory.Delete(folder, true); }

		// The pin file the release workflow builds from.
		using (JsonDocument pins = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "gauntlet.json"))))
		{
			var lines = pins.RootElement.GetProperty("lines").EnumerateArray().ToList();
			Check(pins.RootElement.GetProperty("repository").GetString() == "M2ljay/Eternal-Gauntlet" && lines.Count == 2, "gauntlet pins: one repository, two lines");
			foreach (JsonElement line in lines)
			{
				int major = line.GetProperty("major").GetInt32();
				string version = line.GetProperty("version").GetString()!;
				Check(DeckySteamPairing.TryParseDeckyVersion(version, out Version parsed) && parsed.Major == major && version.Contains("+eternal.")
					&& DeckySteamPairing.RequiredClient(parsed) == GauntletLine.ClientFor(major)
					&& line.GetProperty("folder").GetString() == GauntletPackage.FolderName(major)
					&& System.Text.RegularExpressions.Regex.IsMatch(line.GetProperty("commit").GetString()!, "^[0-9a-f]{40}$")
					&& line.GetProperty("client").GetString() == (major == 3 ? "webpack" : "modules"),
					$"gauntlet pins: line {major} ({version}) is consistent with the pairing rule");
			}
		}

		// The package manifest the workflow writes.
		const string commit = "5db23b0b1c864a388a11089374dab35e216a9c33";
		string Manifest(string version = "3.3.1+eternal.3", int major = 3, string? extra = null, string sourceName = "sources/Eternal-Gauntlet-" + commit + ".zip")
		{
			string sha = new('a', 64);
			string files = string.Join(",", new[] { "PluginLoader.exe", "PluginLoader_noconsole.exe", "LICENSE", "NOTICE.txt", "SOURCE.json", sourceName }
				.Concat(extra is null ? Array.Empty<string>() : new[] { extra }).Select(path => $"{{\"path\":\"{path}\",\"size\":15000000,\"sha256\":\"{sha}\"}}"));
			return $"{{\"schema\":1,\"major\":{major},\"version\":\"{version}\",\"repository\":\"M2ljay/Eternal-Gauntlet\",\"branch\":\"eternal/v3\",\"commit\":\"{commit}\",\"builtAt\":\"2026-12-03T20:00:00Z\",\"files\":[{files}]}}";
		}
		GauntletPackage? package = GauntletPackage.Parse(Manifest(), 3, "3.3.1+eternal.3");
		Check(package is { Major: 3, Version: "3.3.1+eternal.3", Tag: "v3.3.1+eternal.3" } && package.Files.Count == 6
			&& DeckySteamPairing.TryParseDeckyVersion(package.Tag, out Version tag) && DeckySteamPairing.RequiredClient(tag) == SteamUiKind.Webpack,
			"gauntlet package: a complete manifest parses; its tag pairs with webpack Steam");
		Check(GauntletPackage.Parse(Manifest(), 4) is null, "gauntlet package: a 3.x build in the 4.x folder is refused");
		Check(GauntletPackage.Parse(Manifest(), 3, "3.3.1+eternal.4") is null, "gauntlet package: another version than the pinned one is refused");
		Check(GauntletPackage.Parse(Manifest(version: "3.3.1"), 3) is null, "gauntlet package: an upstream version is not a Gauntlet build");
		Check(GauntletPackage.Parse(Manifest(extra: "../evil.exe"), 3) is null && GauntletPackage.Parse(Manifest(extra: "extra.dll"), 3) is null,
			"gauntlet package: unknown or escaping files are refused");
		Check(GauntletPackage.Parse(Manifest(sourceName: "sources/other.zip"), 3) is null, "gauntlet package: the source archive must be the built commit's");
		Check(GauntletPackage.Parse(Manifest(version: "4.0.0-pre1+eternal.4", major: 4).Replace("eternal/v3", "eternal/main"), 4) is { Major: 4, Tag: "v4.0.0-pre1+eternal.4" },
			"gauntlet package: the 4.x line parses");
		// 3.5.8: the stable 4.0.0 line has no pre-release part.
		Check(GauntletPackage.Parse(Manifest(version: "4.0.0+eternal.7", major: 4).Replace("eternal/v3", "eternal/main"), 4, "4.0.0+eternal.7") is { Major: 4, Tag: "v4.0.0+eternal.7" } stable
			&& DeckySteamPairing.TryParseDeckyVersion(stable.Tag, out Version stableTag) && stableTag == new Version(4, 0, 0)
			&& DeckySteamPairing.RequiredClient(stableTag) == SteamUiKind.EsModules,
			"gauntlet package: a 4.x version without -pre parses and pairs with the ES-module client");

		// 3.5.8: the Decky a Steam update runs with (the swap planned with the update).
		{
			var three = new InstalledDeckyMarker(GauntletLine.GauntletSource, 3, "3.3.1+eternal.5", commit, "M2ljay/Eternal-Gauntlet");
			string? Bundled4(int major) => major == 4 ? "4.0.0+eternal.7" : "3.3.1+eternal.5";
			string? Only3(int major) => major == 3 ? "3.3.1+eternal.5" : null;
			var plan = GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.EsModules, Bundled4);
			Check(plan is { Swaps: true, SwapFrom: 3, SwapTo: 4, Version: "4.0.0+eternal.7" } && plan.Paired == new Version(4, 0, 0),
				"steam update decky: Gauntlet 3 and an ES-module client pending: swap to the bundled 4.x");
			Check(!GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.EsModules, Only3).Swaps
				&& GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.EsModules, Only3).Paired is null,
				"steam update decky: no 4.x bundled: no swap, the installed Decky is judged");
			Check(!GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.Webpack, Bundled4).Swaps,
				"steam update decky: the pending client matches the installed line: no swap");
			Check(!GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.Unknown, Bundled4).Swaps,
				"steam update decky: the pending client's kind unknown: no swap");
			Check(!GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Three, SteamUiKind.EsModules, Bundled4).Swaps
				&& !GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Four, SteamUiKind.EsModules, Bundled4).Swaps,
				"steam update decky: the manual override chooses the line: no swap");
			Check(!GauntletLine.PlanForSteamUpdate(three with { Source = GauntletLine.UpstreamSource }, GauntletLineOverride.Auto, SteamUiKind.EsModules, Bundled4).Swaps
				&& !GauntletLine.PlanForSteamUpdate(null, GauntletLineOverride.Auto, SteamUiKind.EsModules, Bundled4).Swaps,
				"steam update decky: never an upstream, hand-installed or missing Decky");
			Check(!GauntletLine.PlanForSteamUpdate(three, GauntletLineOverride.Auto, SteamUiKind.EsModules, major => major == 4 ? "3.3.1+eternal.5" : null).Swaps,
				"steam update decky: a bundled version of the wrong major is not used");
			var back = GauntletLine.PlanForSteamUpdate(three with { Major = 4, Version = "4.0.0+eternal.7" }, GauntletLineOverride.Auto, SteamUiKind.Webpack, Bundled4);
			Check(back is { SwapFrom: 4, SwapTo: 3 } && back.Paired == new Version(3, 3, 1), "steam update decky: Gauntlet 4 and a webpack client pending: swap to 3.x");
		}

		// The installed marker and the agent's swap rule.
		var marker = new InstalledDeckyMarker(GauntletLine.GauntletSource, 3, "3.3.1+eternal.3", commit, "M2ljay/Eternal-Gauntlet");
		Check(GauntletLine.ParseMarker(GauntletLine.FormatMarker(marker)) == marker, "gauntlet marker: round trip");
		Check(GauntletLine.ParseMarker("{\"format\":1,\"source\":\"gauntlet\",\"major\":4,\"version\":\"3.3.1+eternal.3\"}") is null
			&& GauntletLine.ParseMarker("{\"format\":1,\"source\":\"mine\",\"major\":3,\"version\":\"3.3.1\"}") is null && GauntletLine.ParseMarker("x") is null,
			"gauntlet marker: an inconsistent or foreign marker is ignored");
		var wants4 = new GauntletLineChoice(4, "test");
		Check(GauntletLine.ShouldSwap(marker, wants4, "1764000000", null, out string key) && key == "3>4@1764000000", "gauntlet swap: a Gauntlet 3 on the ES-module client is swapped");
		Check(!GauntletLine.ShouldSwap(marker, wants4, "1764000000", key, out _) && GauntletLine.ShouldSwap(marker, wants4, "1765000000", key, out _),
			"gauntlet swap: once per Steam version, not in a loop");
		Check(!GauntletLine.ShouldSwap(marker, new GauntletLineChoice(3, "test"), "1", null, out _), "gauntlet swap: the right line is left alone");
		Check(!GauntletLine.ShouldSwap(marker with { Source = GauntletLine.UpstreamSource }, wants4, "1", null, out _) && !GauntletLine.ShouldSwap(null, wants4, "1", null, out _),
			"gauntlet swap: never an upstream or unknown Decky");

		// The switches Playhub-DeckyHost sets on every loader it starts.
		var environment = new Dictionary<string, string?>(StringComparer.OrdinalIgnoreCase) { ["PATH"] = "x", ["DECKY_HIDE_STORE"] = "0" };
		GauntletSwitches.Apply(environment);
		Check(environment["DECKY_CORE_MANAGED"] == "1" && environment["DECKY_QUIET_DEVELOPER"] == "1" && environment["DECKY_HIDE_STORE"] == "0"
			&& !environment.ContainsKey("DECKY_STORE_URL"), "gauntlet switches: set unless already set; no store URL");
	}
}
