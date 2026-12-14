using System.Text.Json;
using Playhub.Shared;

// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check's file
// and Health row, the Steam beta check's file and row, Undo after a smaller update (the payload and its marker put back,
// the undone version never offered again), the test restore into a scratch folder, and the agent's wiring of all of it.
internal static class FoundationsTests
{
	private static string Root(string relative) => Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", relative.Replace('/', Path.DirectorySeparatorChar)));

	private static string Smoke(bool ok = true, string kind = "full", string at = "2026-12-14T03:00:00Z", object[]? steps = null, string version = "3.5.5", string plugin = "3.5.5") =>
		JsonSerializer.Serialize(new
		{
			format = 1, version, plugin, from = "3.5.4", kind, at, ok, ms = 6200, undoOffered = !ok,
			steps = steps ?? new object[] { new { key = "agent", status = "ok" }, new { key = "home", status = ok ? "ok" : "failed", reason = ok ? null : "Home did not draw" }, new { key = "backup", status = "warning", reason = "not set up" } },
		});

	private static string Lab(bool ok, object? changes = null) => JsonSerializer.Serialize(new
	{
		format = 1,
		last = new { steamVersion = "1765432100", branch = "publicbeta", at = "2026-12-14T04:00:00Z", ok, maps = 30, targets = 180, baseline = "1764000000",
			changes = changes ?? new { maps = Array.Empty<string>(), keys = Array.Empty<string>(), targets = Array.Empty<string>(), checks = Array.Empty<string>(), routes = Array.Empty<string>() } },
	});

	internal static void Run(Action<bool, string> check, string folder)
	{
		Directory.CreateDirectory(folder);
		var now = new DateTimeOffset(2026, 12, 14, 4, 0, 0, TimeSpan.Zero);

		// The update check's file and Health row.
		UpdateSmokeResult? passed = CoreUpdateSmoke.Parse(Smoke());
		check(passed is { Ok: true, Kind: "full", Version: "3.5.5", From: "3.5.4", Ms: 6200 } && passed.Steps.Count == 3, "smoke: a passed check is read");
		check(CoreUpdateSmoke.Health(passed, "3.5.5", now) is { Level: "info", State: "passed-notes" } notes && ((string[])notes.Data["warnings"]!).SequenceEqual(new[] { "backup" }),
			"smoke: a pass with a note (backups not set up) is information, not a problem");
		string clean = Smoke(steps: new object[] { new { key = "agent", status = "ok" }, new { key = "quick-access", status = "skipped" } });
		check(CoreUpdateSmoke.Health(CoreUpdateSmoke.Parse(clean), "3.5.5", now) is { Level: "ok", State: "passed" }, "smoke: a clean pass is ok");
		UpdateSmokeResult? failed = CoreUpdateSmoke.Parse(Smoke(ok: false, kind: "component", plugin: "3.5.6"));
		check(CoreUpdateSmoke.Health(failed, "3.5.5", now) is { Level: "attention", State: "failed" } bad && ((string[])bad.Data["failed"]!).SequenceEqual(new[] { "home" })
			&& (bool)bad.Data["undoOffered"]! && (string)bad.Data["plugin"]! == "3.5.6", "smoke: a failure is a problem that names its steps (a smaller update included)");
		check(CoreUpdateSmoke.Parse(Smoke(ok: true, steps: new object[] { new { key = "home", status = "failed" } })) is null
			&& CoreUpdateSmoke.Parse(Smoke(ok: false, steps: new object[] { new { key = "home", status = "ok" } })) is null, "smoke: a file whose verdict disagrees with its steps is not believed");
		check(CoreUpdateSmoke.Parse(Smoke(steps: new object[] { new { key = "rm -rf", status = "ok" } })) is null && CoreUpdateSmoke.Parse(Smoke(steps: new object[] { new { key = "home", status = "great" } })) is null
			&& CoreUpdateSmoke.Parse(Smoke(version: "../3")) is null && CoreUpdateSmoke.Parse(Smoke(kind: "magic")) is null && CoreUpdateSmoke.Parse("not json") is null
			&& CoreUpdateSmoke.Parse(Smoke(steps: new object[] { new { key = "home", status = "ok" }, new { key = "home", status = "ok" } })) is null, "smoke: unknown steps, statuses, versions or kinds make no row");
		string reason = new string('x', 400) + "\u0007";
		check(CoreUpdateSmoke.Parse(Smoke(ok: false, steps: new object[] { new { key = "home", status = "failed", reason } }))!.Steps[0].Reason!.Length == 160, "smoke: a reason is one short line");
		check(CoreUpdateSmoke.Health(passed, "3.5.5", now.AddDays(15)) is null, "smoke: after two weeks the row goes");
		check(CoreUpdateSmoke.Health(passed, "3.5.6", now)!.Data["current"] is false, "smoke: a check of another Core says so");
		File.WriteAllText(Path.Combine(folder, CoreUpdateSmoke.FileName), Smoke());
		check(CoreUpdateSmoke.Read(folder) is { Ok: true } && CoreUpdateSmoke.Read(Path.Combine(folder, "none")) is null, "smoke: read from the agent's folder");

		// The Steam beta check's file and row.
		check(SteamLab.Health(SteamLab.Parse(Lab(true))) is { Level: "ok", State: "same" } same && (string)same.Data["branch"]! == "publicbeta", "lab: no change is ok, with Steam's branch");
		var changes = new { maps = new[] { "quickaccess" }, keys = new[] { "gamepaddialog.FieldChildren" }, targets = new[] { "qamPanel" }, checks = new[] { "home" }, routes = new[] { "/library/home" } };
		check(SteamLab.Health(SteamLab.Parse(Lab(false, changes))) is { Level: "attention", State: "changed" } changed
			&& ((IReadOnlyList<string>)changed.Data["missingKeys"]!).SequenceEqual(new[] { "gamepaddialog.FieldChildren" }) && ((IReadOnlyList<string>)changed.Data["missingRoutes"]!).Count == 1,
			"lab: what Steam changed is named (maps, keys, selectors, checks, routes)");
		check(SteamLab.Parse(Lab(true, changes)) is null && SteamLab.Parse(Lab(false)) is null, "lab: a verdict that disagrees with its changes is not believed");
		check(SteamLab.Parse(Lab(false, new { keys = new[] { "<script>", "ok.Key" } }))!.Changes.Keys.SequenceEqual(new[] { "ok.Key" }), "lab: only plain names are kept");
		check(SteamLab.Parse(Lab(false, new { keys = Enumerable.Range(0, 100).Select(i => "K" + i).ToArray() }))!.Changes.Keys.Count == SteamLab.MaxNames, "lab: lists are bounded");
		check(SteamLab.Parse(Lab(true).Replace("publicbeta", "bad branch!")) is null && SteamLab.Health(null) is null, "lab: a strange branch makes no row; no check yet, no row");

		// Undo after a smaller update.
		string install = Path.Combine(folder, "install", "Assets", "GamingModeDeckyPlugin");
		string payload = Path.Combine(install, "gaming-mode");
		Directory.CreateDirectory(payload);
		check(CoreComponentUpdate.RollbackPayload(payload, "3.5.6", now) == "no-previous", "undo: nothing kept, nothing changes");
		Directory.CreateDirectory(payload + ".previous");
		File.WriteAllText(Path.Combine(payload, "main.py"), "new");
		File.WriteAllText(Path.Combine(payload + ".previous", "main.py"), "old");
		string hex = new string('b', 64);
		File.WriteAllText(Path.Combine(install, CoreComponentUpdate.MarkerName), JsonSerializer.Serialize(new { version = "3.5.6", sha256 = hex, at = now }));
		check(CoreComponentUpdate.RollbackPayload(payload, "3.5.6", now) is null && File.ReadAllText(Path.Combine(payload, "main.py")) == "old" && !Directory.Exists(payload + ".previous"),
			"undo: the kept payload is back");
		check(!File.Exists(Path.Combine(install, CoreComponentUpdate.MarkerName)) && CoreComponentUpdate.PayloadVersion("3.5.5", CoreComponentUpdate.ReadMarker(install)) == "3.5.5",
			"undo: with no earlier marker the plugin is Core's own version again");
		check(CoreComponentUpdate.ReadUndone(install) == "3.5.6", "undo: the undone version is recorded");
		var release = new ComponentRelease("3.5.6", "v3.5.6", "core-plugin-3.5.6.zip", "u", 40_000, "s", hex);
		check(CoreComponentUpdate.CanInstall(true, release, "3.5.5", "3.5.5", "3.5.6") == "undone" && CoreComponentUpdate.CanInstall(true, release with { Version = "3.5.7" }, "3.5.5", "3.5.5", "3.5.6") is null,
			"undo: the undone component is not offered again, a newer one is");
		check(!Directory.EnumerateDirectories(install).Any(path => Path.GetFileName(path).StartsWith(".component-undo-", StringComparison.Ordinal)), "undo: no leftover folder");

		// Test restore into a scratch folder.
		TestRestore(check, Path.Combine(folder, "restore"), now);

		// The agent's wiring.
		string backupHost = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.ConsoleBackup.cs"));
		string componentHost = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.ComponentUpdate.cs"));
		string foundations = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.Foundations.cs"));
		string health = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.Health.cs"));
		string coreHealth = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/CoreHealth.cs"));
		string main = File.ReadAllText(Root("GamingModeAgent/GamingMode.Services/MarkIIIHost.cs"));
		string project = File.ReadAllText(Root("GamingModeAgent/GamingMode.csproj"));
		check(project.Contains("../Shared/CoreFoundations.cs", StringComparison.Ordinal) && main.Contains("MapFoundations(app);", StringComparison.Ordinal), "wiring: the agent compiles the shared rules and maps the routes");
		check(backupHost.Split("\"/core/backup/test-restore\"").Length == 3, "wiring: the test restore's state and start are mapped once each");
		string testRoute = backupHost[backupHost.IndexOf("MapPost(\"/core/backup/test-restore\"", StringComparison.Ordinal)..];
		check(testRoute.IndexOf("ConsoleBackupBusy()", StringComparison.Ordinal) < testRoute.IndexOf("Task.Run", StringComparison.Ordinal), "wiring: a test restore never runs beside a backup or a restore");
		string runner = backupHost[backupHost.IndexOf("private void RunConsoleTestRestore", StringComparison.Ordinal)..];
		runner = runner[..runner.IndexOf("\n\t}", StringComparison.Ordinal)];
		check(runner.Contains("ConsoleBackup.TestRestore(", StringComparison.Ordinal) && !runner.Contains("StopSteamAsync", StringComparison.Ordinal) && !runner.Contains("StopApplication", StringComparison.Ordinal)
			&& !runner.Contains("ConsoleBackup.Restore(", StringComparison.Ordinal), "wiring: a test restore never closes Steam or the agent and never restores over the live files");
		check(componentHost.Split("\"/core/component/rollback\"").Length == 2, "wiring: Undo of a smaller update is mapped once");
		string undo = componentHost[componentHost.IndexOf("\"/core/component/rollback\"", StringComparison.Ordinal)..];
		check(undo.IndexOf("confirm\"].ToString() != \"1\"", StringComparison.Ordinal) < undo.IndexOf("RollbackPayload(", StringComparison.Ordinal)
			&& undo.IndexOf("GameRunning()", StringComparison.Ordinal) < undo.IndexOf("RollbackPayload(", StringComparison.Ordinal), "wiring: Undo needs confirm=1 and never runs during a game");
		check(componentHost.Contains("ReadUndone(", StringComparison.Ordinal) && componentHost.Split('\n').Where(line => line.Contains("CanInstall(", StringComparison.Ordinal)).All(line => line.Contains("ComponentUndone()", StringComparison.Ordinal)), "wiring: every install check knows the undone version");
		check(foundations.Split("\"/core/update-check/facts\"").Length == 2 && foundations.Contains("if (!Local(context)) return Results.StatusCode(403);", StringComparison.Ordinal), "wiring: the update check's facts are loopback only");
		check(!foundations.Contains("MapPost", StringComparison.Ordinal) && !foundations.Contains("WriteAllText", StringComparison.Ordinal), "wiring: the agent only reads the plugin's two files");
		check(health.Contains("HealthInput(\"update-check\"", StringComparison.Ordinal) && health.Contains("HealthInput(\"steam-lab\"", StringComparison.Ordinal)
			&& coreHealth.Contains("\"update-check\"", StringComparison.Ordinal) && coreHealth.Contains("\"steam-lab\"", StringComparison.Ordinal), "wiring: both rows reach Health in its row order");
		check(main.Contains("version = SteamVersion()", StringComparison.Ordinal), "wiring: Steam's client version rides along with its channel");
		check(!foundations.Contains("ChannelSet", StringComparison.Ordinal) && !foundations.Contains("/steam/channel/set", StringComparison.Ordinal), "wiring: the Steam beta check never changes Steam's channel");
	}

	private static void TestRestore(Action<bool, string> check, string root, DateTimeOffset now)
	{
		void Put(string path, string text) { Directory.CreateDirectory(Path.GetDirectoryName(path)!); File.WriteAllText(path, text); }
		string home = Path.Combine(root, "pc");
		string appData = Path.Combine(home, "Roaming"), local = Path.Combine(home, "Local"), profile = Path.Combine(home, "user"), steam = Path.Combine(home, "Steam");
		Put(Path.Combine(appData, "GamingMode", "config.json"), "{\"gaming\":{\"x\":1}}");
		Put(Path.Combine(steam, "userdata", "22202", "config", "shortcuts.vdf"), "shortcuts");
		Put(Path.Combine(profile, "homebrew", "settings", "eternal-collector", "settings.json"), "{\"romm_url\":\"https://romm\",\"romm_api_token\":\"ROMM_SECRET\"}");
		Put(Path.Combine(profile, "homebrew", "data", "eternal-collector", "romm.db"), "database");
		IReadOnlyList<ConsoleSource> sources = ConsoleBackup.Sources(appData, local, profile, steam, "22202", new Dictionary<string, string>(), Array.Empty<ConsoleEmulatorConfig>());
		string machine = Path.Combine(root, "share", "Core", "TV");
		ConsoleBackupResult made = ConsoleBackup.Create(machine, sources, now, keep: 3, coreVersion: "3.5.5", freeBytes: _ => null);
		check(made.Ok, "test restore: a backup to test");
		string name = made.Backup!.Name;
		string live = Path.Combine(appData, "GamingMode", "config.json");
		DateTime liveStamp = File.GetLastWriteTimeUtc(live);
		string scratch = Path.Combine(root, "scratch");
		var stages = new List<string>();
		ConsoleTestRestoreResult result = ConsoleBackup.TestRestore(machine, name, scratch, now, step => stages.Add(step.Stage), freeBytes: _ => null);
		check(result is { Ok: true, Code: "would-restore" } && result.Files == made.Backup.Files && result.Cleaned >= 1 && result.Parsed == result.Cleaned && result.Sources >= 3,
			"test restore: every file restored into the scratch folder, hashed and the cleaned settings parsed (counts)");
		check(stages.Contains("verifying") && stages.Contains("test-restoring"), "test restore: it verifies first, then restores into scratch");
		check(!Directory.Exists(scratch) || !Directory.EnumerateFileSystemEntries(scratch).Any(), "test restore: the scratch folder is gone afterwards");
		check(File.GetLastWriteTimeUtc(live) == liveStamp && File.ReadAllText(live) == "{\"gaming\":{\"x\":1}}", "test restore: the live files are never touched");
		check(ConsoleBackup.TestRestore(machine, name, scratch, now, freeBytes: _ => 10).Code == "no-room", "test restore: no room on the scratch drive, nothing written");
		check(ConsoleBackup.TestRestore(machine, "x", scratch, now).Code == "unknown-backup" && ConsoleBackup.TestRestore(machine, "20000101-000000-console", scratch, now).Code == "unknown-backup",
			"test restore: an unknown backup is refused");
		string cleaned = Directory.EnumerateFiles(made.Backup.Folder, "settings.json", SearchOption.AllDirectories).First(path => path.Contains("eternal-collector", StringComparison.Ordinal));
		string before = File.ReadAllText(cleaned);
		File.WriteAllText(cleaned, before + " ");
		check(ConsoleBackup.TestRestore(machine, name, scratch, now, freeBytes: _ => null) is { Ok: false, Code: "damaged" }, "test restore: a damaged backup is caught before anything is copied");
		File.WriteAllText(cleaned, before);
		check(ConsoleBackup.TestRestore(machine, name, scratch, now, freeBytes: _ => null).Ok, "test restore: idempotent");
	}
}
