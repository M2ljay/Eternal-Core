// The agent's wiring, read from its sources (the agent builds only on Windows). Filled as each part lands.
static class WiringTests
{
	internal static string Agent(string name) => File.ReadAllText(Path.Combine(Root(), "GamingModeAgent", "GamingMode.Services", name));
	internal static string Root()
	{
		string? dir = AppContext.BaseDirectory;
		while (dir is not null && !Directory.Exists(Path.Combine(dir, "GamingModeAgent"))) dir = Path.GetDirectoryName(dir);
		return dir ?? throw new DirectoryNotFoundException("Source");
	}
	internal static string Models(string name) => File.ReadAllText(Path.Combine(Root(), "GamingModeAgent", "GamingMode.Models", name));
	internal static void Run(Action<bool, string> Check)
	{
		string living = Agent("MarkIIIHost.LivingRoom.cs"), quick = Agent("MarkIIIHost.Quick.cs"), host = Agent("MarkIIIHost.cs"), windows = Agent("LivingRoom.Windows.cs");
		string modes = Agent("ModeManager.cs");
		foreach (string route in new[] { "\"/core/game/settings\"", "\"/core/sleep/game\"", "\"/core/boot\"" })
			Check(living.Contains(route) && living.Split(route).Length - 1 == (route.Contains("settings") || route.Contains("boot") ? 2 : 1), "routes: " + route + " mapped (GET and POST where both)");
		Check(living.Split("if (!Local(context)) return Results.StatusCode(403);").Length - 1 == 5 && living.Split("Local(context) ? Results.Json").Length - 1 == 1, "routes: loopback only");
		Check(host.Contains("MapLivingRoom(app);") && host.Contains("StartLiving(stopping);") && host.Contains("NoteSleepWithGame();") && host.Contains("OnResumeLiving(tvReady);"),
			"host: routes, the game-change look, the sleep note and the wake are wired");
		Check(quick.Contains("state = CheckLivingLocked(state, appId, reapply);") && quick.Contains("QuickHdrPolicy.Reapply(") && quick.Contains("RearmRunningGame(request.AppId)"),
			"loop: per-game display, sound and volume in the 5 s loop; HDR again after a wake; a changed profile re-armed");
		Check(living.Contains("confirm") && living.Contains("_manager.SetBootIntoCore("), "boot: changed only with confirm=1, through ModeManager");
		Check(modes.Contains("BootIntoCorePolicy.WriteShellAtBoot(") && modes.Contains("modeConfig.Gaming.BootKeepsWindowsShell = false;")
			&& modes.Split("internal ApiResult SetBootIntoCore")[1].Split("SetNextBootMode")[0] is var boot && !boot.Contains("SetGamingShell") && !boot.Contains("SetShellForMode"),
			"boot: Settings > Core never makes Core the Windows shell; sign-in leaves the shell alone when it was turned on there");
		Check(Models("GamingSettings.cs").Contains("public bool BootKeepsWindowsShell { get; set; }"), "boot: the flag is a config setting (default off: today's startup unchanged)");
		Check(!windows.Contains("keybd_event") && !windows.Contains("SendInput") && !windows.Contains("WriteProcessMemory") && !windows.Contains("CreateRemoteThread")
			&& !living.Contains("OverlayWindowTools.Activate("), "anti-cheat: nothing injected or typed into a game; the window is raised without a synthesized key");
		Check(living.Contains("Batch2Probes.Sleep()") && !living.Contains("SetSuspendState(true") && living.Contains("if (appId != RunningAppId()) return Results.Json(new { ok = false, result = \"no-game\" }"),
			"sleep: Windows sleep (never hibernate), only for the game running now");
		Check(Agent("CoreText.cs").Contains("[\"living.welcomeBack\"]") && Agent("CoreText.cs").Contains("[\"living.gameClosed\"]"), "wake: the toasts' words are Core's (12 languages, MarkIII.Tests checks)");
	}
}
