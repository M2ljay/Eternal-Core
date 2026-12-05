using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;

// Eternal Core 3.4.8 (QUEUE-3.4.8 items 13, 63, 70; docs/eternal/CORE-HEALTH.md): a folder Renamed plugins lists is not
// also a duplicate; a fork's own folder is never put away (not even unidentified, not while its new copy is half
// installed); a fork that is missing, incomplete or failed to load has its own row with the fix; every attention row
// carries a suggested fix.
static class Core348Tests
{
	internal static void Run(Action<bool, string> Check)
	{
		var forks = PluginForkProtection.Parse(File.ReadAllBytes(Path.Combine(AppContext.BaseDirectory, "ProtectedPluginForks.json")));
		PluginFolderInfo F(string folder, string? name = null, string? fork = null) => new(folder, name ?? folder, fork);

		// ---------- item 13: never counted twice ----------
		var weather = new[] { F("gaming-mode", "Core"), F("Weather-Project", "Weather"), F("weather (2)", "Weather") };
		Check(PluginTidyPolicy.Find(weather, forks).Any(item => item.Folder == "weather (2)"), "348 tidy: without the renamed list a copy is a duplicate");
		var excluded = PluginTidyPolicy.Find(weather, forks, new[] { "Weather-Project", "weather (2)" });
		Check(excluded.Count == 0, "348 tidy: folders the Renamed plugins row lists are never also duplicates");

		// ---------- item 63: a fork's own folder is never flagged ----------
		var unidentified = new[] { F("eternal-assemble", "Assemble", null), F("Discord", "Discord", "eternal-assemble") };
		var flagged = PluginTidyPolicy.Find(unidentified, forks);
		Check(!flagged.Any(item => item.Folder == "eternal-assemble"), "348 tidy: Assemble's own folder is never flagged, even when it was not identified this round: " + string.Join(",", flagged.Select(item => item.Folder)));

		string home = Path.Combine(Path.GetTempPath(), "core-348-" + Guid.NewGuid().ToString("N"), "homebrew");
		string plugins = Path.Combine(home, "plugins");
		void Plugin(string root, string folder, string name, bool bundle = true)
		{
			Directory.CreateDirectory(Path.Combine(root, folder));
			File.WriteAllText(Path.Combine(root, folder, "plugin.json"), JsonSerializer.Serialize(new { name, author = "x", flags = Array.Empty<string>(), version = "1.0.0" }));
			if (bundle) { Directory.CreateDirectory(Path.Combine(root, folder, "dist")); File.WriteAllText(Path.Combine(root, folder, "dist", "index.js"), ""); }
		}
		try
		{
			// A half-installed new folder (no frontend bundle): the old Discord copy that works is never put away.
			Plugin(plugins, "Discord", "Discord");
			Plugin(plugins, "eternal-assemble", "Assemble", bundle: false);
			Directory.CreateDirectory(Path.Combine(home, "settings", "eternal-assemble"));
			File.WriteAllText(Path.Combine(home, "settings", "eternal-assemble", ".eternal-assemble-migration.json"), "{\"status\":\"done\"}");
			IReadOnlyList<RetireItem> plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single() is { Folder: "Discord", Ready: false }, "348 renames: the old copy waits while the new folder is not a whole plugin");
			Check(ForkPresencePolicy.Plan(home, forks, Array.Empty<GauntletFailure>()).Single(item => item.ForkId == "eternal-assemble").State == "broken",
				"348 forks: an incomplete Assemble folder is reported");
			File.WriteAllText(Path.Combine(plugins, "eternal-assemble", "plugin.json"), JsonSerializer.Serialize(new { name = "Assemble", version = "1.0.0" }));
			Directory.CreateDirectory(Path.Combine(plugins, "eternal-assemble", "dist"));
			File.WriteAllText(Path.Combine(plugins, "eternal-assemble", "dist", "index.js"), "");
			plan = ForkRenameCleanupPolicy.Plan(home, forks);
			Check(plan.Single() is { Folder: "Discord", Ready: true }, "348 renames: ready once the new folder is whole");
			RetireRun run = ForkRenameCleanupPolicy.Run(home, ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan), forks, DateTimeOffset.Now);
			Check(run.Result == "moved" && Directory.Exists(Path.Combine(plugins, "eternal-assemble")) && !Directory.Exists(Path.Combine(plugins, "Discord")), "348 renames: only the old Discord moves; eternal-assemble stays");

			// Present and loading: an OK row, no fix.
			IReadOnlyList<ForkPresence> presence = ForkPresencePolicy.Plan(home, forks, Array.Empty<GauntletFailure>());
			Check(presence.Single().State == "ok" && ForkPresencePolicy.Row(presence) is { Level: HealthLevel.Ok, State: "ok" } okRow && HealthFixPolicy.For(okRow) is null,
				"348 forks: Assemble in place: OK, nothing to fix");
			// Gauntlet recorded a start failure: Restart plugins.
			var failure = new GauntletFailure("Assemble", "eternal-assemble", "start", "ImportError", DateTimeOffset.Now, 3, "gauntlet");
			HealthRow failedRow = ForkPresencePolicy.Row(ForkPresencePolicy.Plan(home, forks, new[] { failure }))!;
			Check(failedRow is { Level: HealthLevel.Attention, State: "failed" } && HealthFixPolicy.For(failedRow) is { Action: ForkPresencePolicy.RestartAction },
				"348 forks: a load failure Gauntlet recorded asks for Restart plugins");

			// Missing, with a copy in plugins-removed (as a Health button leaves it): one press brings it back.
			string removed = Path.Combine(home, PluginTidyPolicy.RemovedFolderName);
			Directory.CreateDirectory(Path.Combine(removed, "eternal-assemble-20261205-010000", "plugin"));
			Directory.Move(Path.Combine(plugins, "eternal-assemble"), Path.Combine(removed, "eternal-assemble-20261205-010000", "plugin", "eternal-assemble"));
			Plugin(removed, "eternal-assemble-20261204-090000", "Assemble"); // an older copy in the tidy's layout
			Plugin(Path.Combine(removed, "junk-20261206-000000", "plugin"), "eternal-assemble", "Something else");
			presence = ForkPresencePolicy.Plan(home, forks, Array.Empty<GauntletFailure>());
			ForkPresence missing = presence.Single();
			Check(missing is { State: "missing" } && missing.Copy == Path.Combine("eternal-assemble-20261205-010000", "plugin", "eternal-assemble"),
				"348 forks: Assemble missing; the newest whole copy of it is offered (not another plugin's folder): " + missing.Copy);
			HealthRow missingRow = ForkPresencePolicy.Row(presence)!;
			HealthFix? fix = HealthFixPolicy.For(missingRow);
			Check(missingRow.Level == HealthLevel.Attention && fix is { } restore && ForkPresencePolicy.IsAction(restore.Action!) && restore.Text == "Bring the plugin back",
				"348 forks: the row's fix is the restore button");
			Check(ForkPresencePolicy.Restore(home, "forks-restore-00000000", forks, Array.Empty<GauntletFailure>()).Result == "changed", "348 forks: a stale button moves nothing");
			run = ForkPresencePolicy.Restore(home, fix!.Action!, forks, Array.Empty<GauntletFailure>());
			Check(run.Result == "moved" && ForkPresencePolicy.Whole(Path.Combine(plugins, "eternal-assemble"), forks.Single(item => item.Id == "eternal-assemble")),
				"348 forks: Assemble is back in plugins\\eternal-assemble");
			Check(ForkPresencePolicy.Plan(home, forks, Array.Empty<GauntletFailure>()).Single().State == "ok", "348 forks: afterwards it is in place");
			// Never installed and nothing put away: no row at all.
			Check(ForkPresencePolicy.Row(ForkPresencePolicy.Plan(Path.Combine(home, "nowhere"), forks, Array.Empty<GauntletFailure>())) is null, "348 forks: nothing installed, no row");
		}
		finally
		{
			try { Directory.Delete(Path.GetDirectoryName(home)!, true); } catch (IOException) { }
		}

		// ---------- item 70: every attention row carries a fix ----------
		string[] attentionRows =
		{
			"server-backup.unreachable", "server-backup.missing", "server-backup.unreadable", "server-backup.stale", "server-backup.partial", "server-backup.failed",
			"restore-check.failed", "restore-check.overdue", "server-drive.warning", "server-drive.unhealthy", "romm.unreachable", "update-night.waiting",
			"steam-update.postponed", "tv.not-paired", "tv.unreachable", "microphone.partial", "pc-disk.low", "save-backup.failed", "game-exit.did-not-exit",
			"steam-sign-in.signed-out", "steam-sign-in.no-remember", "auto-sign-in.off", "auto-sign-in.expires", "auto-sign-in.passwordless",
			"bitlocker.suspended", "bitlocker.firmware-no-guard", "bitlocker.no-recovery-key", "decky-plugins.errors", "decky-plugins.not-loaded",
			"plugin-failures.found", "wake-check.network-down", "wake-check.problem", "plugin-forks.broken", "health-error.error",
			"controller-wake.bios", "controller-wake.not-armed", "controller-wake.failed", "pc-clock.off-permission",
		};
		foreach (string key in attentionRows)
		{
			string[] parts = key.Split('.');
			HealthFix? row = HealthFixPolicy.For(new HealthRow(parts[0], HealthLevel.Attention, parts[1], new Dictionary<string, object?>()));
			Check(row is { Key: var k, Text.Length: > 10 } && k == key, "348 fix: " + key + " has its own fix");
		}
		// Rows whose fix is in data.fix (display, sound, BitLocker for firmware, a stuck game, the plugin rows, emulators).
		foreach ((string id, string state, string action) in new[] { ("display", "changed", "display-restore"), ("sound-output", "changed", "sound-restore"), ("bitlocker", "firmware-pending", "bitlocker-suspend"),
			("game-exit", "untracked", "game-exit-now"), ("plugin-tidy", "found", "plugins-tidy-0a1b2c3d"), ("armory-tidy", "old-plugin", "armory-tidy-0a1b2c3d"), ("fork-renames", "ready", "fork-renames-0a1b2c3d"),
			("store-shortcuts", "found", "store-shortcuts-0a1b2c3d"), ("controller-wake", "not-armed", ControllerWakePolicy.ArmAction), ("pc-clock", "off", PcClockPolicy.SyncAction), ("pc-clock", "sync-failed", PcClockPolicy.SyncAction) })
		{
			HealthFix? row = HealthFixPolicy.For(new HealthRow(id, HealthLevel.Attention, state, new Dictionary<string, object?> { ["fix"] = action }));
			Check(row is { Action: var a, Text.Length: > 5 } && a == action, $"348 fix: {id} runs {action} from the TV");
		}
		Check(HealthFixPolicy.For(new HealthRow("something-new", HealthLevel.Attention, "odd", new Dictionary<string, object?>())) is { Key: HealthFixPolicy.GenericKey, Action: null },
			"348 fix: an unknown attention row still says what to do");
		Check(HealthFixPolicy.For(new HealthRow("tv", HealthLevel.Info, "off", new Dictionary<string, object?>())) is null, "348 fix: information rows carry none");
		// The answer carries it.
		var report = new HealthReport(1, new[] { new HealthRow("pc-disk", HealthLevel.Attention, "low", new Dictionary<string, object?>()), new HealthRow("tv", HealthLevel.Ok, "reachable", new Dictionary<string, object?>()) }, Array.Empty<HealthProblem>());
		using JsonDocument answer = JsonDocument.Parse(HealthViewJson.Write(report, true, new Dictionary<string, HealthAlertEntry>()));
		JsonElement first = answer.RootElement.GetProperty("rows")[0], second = answer.RootElement.GetProperty("rows")[1];
		JsonElement stepFix = first.GetProperty("fix");
		Check(stepFix.GetProperty("key").GetString() == "pc-disk.low" && stepFix.GetProperty("action").ValueKind == JsonValueKind.Null && stepFix.GetProperty("label").ValueKind == JsonValueKind.Null
			&& stepFix.GetProperty("step").GetString()!.Length > 10 && !second.TryGetProperty("fix", out _) && !first.GetProperty("data").TryGetProperty("fix", out _),
			"348 fix: GET /health/report writes row.fix {action, label, step} beside attention rows only (never data.fix)");
		using JsonDocument error = JsonDocument.Parse(HealthViewJson.Error(new InvalidOperationException()));
		JsonElement actionFix = error.RootElement.GetProperty("rows")[0].GetProperty("fix");
		Check(actionFix.GetProperty("action").GetString() == ForkPresencePolicy.RestartAction && actionFix.GetProperty("label").GetString() == "Restart plugins" && actionFix.GetProperty("step").ValueKind == JsonValueKind.Null,
			"348 fix: an action fix carries its button label; even the error answer offers Restart plugins");
	}
}
