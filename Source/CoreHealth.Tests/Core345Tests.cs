using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.4.5 (docs/eternal/CORE-HEALTH.md): the plugin folders row agrees with Renamed plugins (a renamed fork's
// old folder is a duplicate), errors from plugins that are no longer installed are ignored, and every setting the Core
// Dashboard now sets from the TV is checked before it is saved.
static class Core345Tests
{
	internal static void Run(Action<bool, string> Check)
	{
		DateTimeOffset now = new(2026, 12, 4, 21, 0, 0, TimeSpan.Zero);

		// ---------- the plugin folders row and Renamed plugins agree ----------
		var renameItems = new List<Dictionary<string, object?>>
		{
			new() { ["folder"] = "romm-dock", ["fork"] = "eternal-collector", ["name"] = "The Collector", ["ready"] = true },
			new() { ["folder"] = "Awesome Mix", ["fork"] = "eternal-mix", ["name"] = "Awesome Mix", ["ready"] = true },
		};
		var renames = new HealthRow("fork-renames", HealthLevel.Attention, "ready", new Dictionary<string, object?> { ["items"] = renameItems, ["fix"] = "fork-renames-0a1b2c3d" });
		HealthRow clean = PluginTidyPolicy.Row(Array.Empty<PluginTidyFinding>());
		HealthRow tidy = ForkRenameCleanupPolicy.Consistent(clean, renames);
		Check(tidy is { Id: "plugin-tidy", Level: HealthLevel.Attention, State: "renamed" } && (string?)tidy.Data["fix"] == "fork-renames-0a1b2c3d" && (int?)tidy.Data["renamed"] == 2,
			"345 tidy: two loaded copies of renamed plugins are duplicates, with the same one-press fix (never 'No stale or duplicate plugins')");
		var tidyItems = (List<Dictionary<string, object?>>)tidy.Data["items"]!;
		Check(tidyItems.Count == 2 && (string?)tidyItems[0]["kind"] == "older-fork" && (string?)tidyItems[0]["kept"] == "The Collector", "345 tidy: each old folder is listed as an older folder of the fork");
		var waiting = renames with { Level = HealthLevel.Info, State = "waiting", Data = new Dictionary<string, object?> { ["items"] = renameItems } };
		Check(ForkRenameCleanupPolicy.Consistent(clean, waiting) is { Level: HealthLevel.Info, State: "renamed" } waitingRow && !waitingRow.Data.ContainsKey("fix"), "345 tidy: waiting folders are amber duplicates without a button");
		Check(ForkRenameCleanupPolicy.Consistent(clean, null) == clean && ForkRenameCleanupPolicy.Consistent(clean, renames with { Data = new Dictionary<string, object?> { ["items"] = new List<Dictionary<string, object?>>() } }) == clean,
			"345 tidy: no renamed folders, nothing changes");
		var found = new HealthRow("plugin-tidy", HealthLevel.Attention, "found", new Dictionary<string, object?> { ["items"] = new List<Dictionary<string, object?>> { new() { ["folder"] = "Forge (2)", ["kind"] = "copy", ["kept"] = "Forge" } }, ["fix"] = "plugins-tidy-00000001" });
		HealthRow merged = ForkRenameCleanupPolicy.Consistent(found, renames);
		Check(merged.State == "found" && (string?)merged.Data["fix"] == "plugins-tidy-00000001" && ((List<Dictionary<string, object?>>)merged.Data["items"]!).Count == 3, "345 tidy: other findings keep their own fix and list the renamed folders too");
		HealthRow attempt = ForkRenameCleanupPolicy.WithAttempt(renames, "failed", now);
		Check((string?)attempt.Data["attempt"] == "failed" && ForkRenameCleanupPolicy.WithAttempt(renames, null, null) == renames, "345 renames: the last attempt from the TV rides along");

		// ---------- logs of plugins that are gone ----------
		var logs = new DeckyLogState
		{
			Plugins = new(StringComparer.OrdinalIgnoreCase)
			{
				["Bluetooth"] = new DeckyPluginErrors { LastErrorAt = now.AddMinutes(-10), Count = 3, Line = "adapter gone" },
				["eternal-forge"] = new DeckyPluginErrors { LastErrorAt = now.AddMinutes(-5), Count = 1, Line = "x" },
				["gaming-mode"] = new DeckyPluginErrors { LastErrorAt = now.AddMinutes(-1), Count = 1, Line = "y" },
				["now-playing"] = new DeckyPluginErrors { LastErrorAt = now.AddMinutes(-2), Count = 1, Line = "z" },
			},
		};
		DeckyLogState installed = DeckyLogPolicy.OnlyInstalled(logs, new[] { "eternal-forge", "Forge", "Now Playing" });
		Check(!installed.Plugins.ContainsKey("Bluetooth") && installed.Plugins.ContainsKey("eternal-forge") && installed.Plugins.ContainsKey("gaming-mode") && installed.Plugins.ContainsKey("now-playing"),
			"345 logs: a deleted plugin's errors are ignored; installed ones (folder or plugin name, any spelling) and Core's own stay");
		Check(DeckyLogPolicy.OnlyInstalled(logs, null) == logs, "345 logs: an unreadable plugins folder hides nothing");
		var problems = new List<HealthProblem>();
		HealthRow decky = DeckyLogPolicy.Row("Healthy", DeckyLogPolicy.OnlyInstalled(logs, Array.Empty<string>()), now, problems);
		Check(decky.State == "errors" && ((string[])decky.Data["plugins"]!).SequenceEqual(new[] { "Core" }), "345 logs: with nothing installed only Core's own errors remain");

		// ---------- settings set from the TV ----------
		Check(CoreTvSettings.Server("serverv3") == (true, "serverv3") && CoreTvSettings.Server(" 192.168.1.109:8123 ") == (true, "192.168.1.109:8123")
			&& CoreTvSettings.Server("https://serverv3.tail.ts.net") == (true, "https://serverv3.tail.ts.net"), "345 server: names, addresses and URLs accepted");
		Check(CoreTvSettings.Server("") == (true, null) && CoreTvSettings.Server(null) == (true, null), "345 server: empty clears it");
		Check(!CoreTvSettings.Server("bad host").Ok && !CoreTvSettings.Server("http://user:pw@serverv3").Ok && !CoreTvSettings.Server("a\u0007b").Ok && !CoreTvSettings.Server(new string('a', 300)).Ok,
			"345 server: spaces, credentials, control characters and long text refused");
		Check(CoreTvSettings.Bool("true") == true && CoreTvSettings.Bool("false") == false && CoreTvSettings.Bool("yes") is null, "345 settings: on and off");
		Check(CoreTvSettings.Minutes("10") == 10 && CoreTvSettings.Minutes("0") is null && CoreTvSettings.Minutes("121") is null && CoreTvSettings.Minutes("-5") is null, "345 settings: sleep minutes 1 to 120");
		Check(CoreTvSettings.Port("1883") == 1883 && CoreTvSettings.Port("70000") is null, "345 settings: broker port");
		Check(CoreTvSettings.BrokerHost("serverv3") == (true, "serverv3") && !CoreTvSettings.BrokerHost("").Ok && !CoreTvSettings.BrokerHost("mqtt://serverv3").Ok, "345 settings: broker host is a name or an address");
		Check(CoreTvSettings.BrokerUser("core") == (true, "core") && CoreTvSettings.BrokerUser("") == (true, null) && !CoreTvSettings.BrokerUser(new string('u', 65)).Ok, "345 settings: broker user");
		Check(CoreTvSettings.BrokerPassword(" p a ss ") == (true, " p a ss ") && CoreTvSettings.BrokerPassword("") == (true, null) && !CoreTvSettings.BrokerPassword("a\nb").Ok, "345 settings: the password is kept as typed");
		(bool ok, List<CoreAutomationRule> rules) = CoreTvSettings.Toggle(null, "wake-profiles", true);
		Check(ok && rules.Single(rule => rule.Id == "wake-profiles").Enabled && rules.Single(rule => rule.Id == "controller-tv").Enabled && rules.Count == CoreAutomations.Defaults().Count,
			"345 automations: switching one on writes the defaults out with that one changed");
		(ok, rules) = CoreTvSettings.Toggle(rules, "controller-tv", false);
		Check(ok && !rules.Single(rule => rule.Id == "controller-tv").Enabled, "345 automations: switching one off");
		Check(!CoreTvSettings.Toggle(rules, "nope", true).Ok, "345 automations: unknown rules change nothing");
	}
}
