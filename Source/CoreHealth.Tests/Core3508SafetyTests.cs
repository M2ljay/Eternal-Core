using GamingMode.Services;

// Eternal Core 3.5.8 (docs/eternal/CORE-UI.md "Tour safety"): the in-game tour of 15 Dec left Vonn stuck with Red Dead
// Redemption running. The agent had restyled Rockstar's Launcher and SocialClubHelper windows to borderless fullscreen
// and armed the post-game return on them (agent.log 20:16:07-20:16:14). A launcher or helper window is never the game,
// and a window that keeps undoing the restyle is left alone after a few tries.
static class Core3508SafetyTests
{
	internal static void Run(Action<bool, string> Check)
	{
		// ---------- which windows are the game ----------
		foreach (string name in new[] { "Launcher", "Launcher.exe", "SocialClubHelper", "SocialClubHelper.exe", "socialclubhelper", "RockstarService", "LauncherPatcher", "PlayRDR",
			"EADesktop", "upc", "UbisoftConnect", "Battle.net", "EpicGamesLauncher", "EpicWebHelper", "CrashReportClient", "UnityCrashHandler64", "crashpad_handler" })
			Check(GameWindowRolePolicy.IsLauncherOrHelper(name), $"helper: {name} is a launcher or helper, never the game");
		foreach (string name in new[] { "RDR", "RDR.exe", "RDR2", "GTA5", "P3R", "sr2_pc", "Dolphin", "pcsx2-qtx64", "Nuvio", "re2", "", "  " })
			Check(!GameWindowRolePolicy.IsLauncherOrHelper(name), $"helper: '{name}' is not a launcher or helper");
		Check(!GameWindowRolePolicy.IsLauncherOrHelper(null), "helper: no name is not a helper");
		Check(GameWindowRolePolicy.LeftAloneLine("SocialClubHelper", 30672).Contains("SocialClubHelper (30672) left alone"), "helper: the log line names the process once");

		// ---------- a window that undoes the restyle ----------
		var budget = new BorderlessBudget();
		nint helper = 30672, game = 29844;
		long t = 1_000_000;
		Check(budget.Ask(helper, t) == BorderlessBudget.Verdict.Apply && budget.Ask(helper, t + 230) == BorderlessBudget.Verdict.Apply
			&& budget.Ask(helper, t + 440) == BorderlessBudget.Verdict.Apply, "budget: the first three restyles are made");
		Check(budget.Ask(helper, t + 1260) == BorderlessBudget.Verdict.GiveUp, "budget: the fourth within 30 s gives up (3.5.7: five in 3 s)");
		Check(budget.Ask(helper, t + 3090) == BorderlessBudget.Verdict.LeftAlone && budget.Ask(helper, t + 600_000) == BorderlessBudget.Verdict.LeftAlone,
			"budget: then left alone for as long as the window lives, even much later");
		Check(budget.Ask(game, t) == BorderlessBudget.Verdict.Apply, "budget: another window has its own budget");
		Check(budget.Ask(game, t + 31_000) == BorderlessBudget.Verdict.Apply && budget.Ask(game, t + 62_000) == BorderlessBudget.Verdict.Apply
			&& budget.Ask(game, t + 93_000) == BorderlessBudget.Verdict.Apply, "budget: restyles far apart (a game going windowed now and then) are always made");
		budget.Forget(helper);
		Check(budget.Ask(helper, t + 700_000) == BorderlessBudget.Verdict.Apply, "budget: a closed window's handle starts afresh");
		Check(BorderlessBudget.GiveUpLine("SocialClubHelper", 30672).Contains("left alone from now on"), "budget: the give-up line");

		// ---------- the foreground trail ----------
		var trail = new ForegroundTrail();
		Check(trail.ShouldLog("a") && !trail.ShouldLog("a") && trail.ShouldLog("b") && trail.ShouldLog("a"), "trail: a change is logged, a repeat is not");
		var many = new ForegroundTrail();
		int written = Enumerable.Range(0, 200).Count(i => many.ShouldLog($"w{i}"));
		Check(written == ForegroundTrail.MaxLines, "trail: at most MaxLines lines per game");
		many.Reset();
		Check(many.ShouldLog("w0"), "trail: a new game starts a new trail");
		string line = ForegroundTrail.Line("steamwebhelper", 1234, "SDL_app", topmost: false, hung: true, game: false);
		Check(line.Contains("steamwebhelper (1234)") && line.Contains("NOT RESPONDING") && !line.Contains("the game"), "trail: the line says who is in front and whether it hangs");
	}
}
