using GamingMode.Services;

// Eternal Core 3.5.7 (docs/eternal/CORE-UI.md "3.5.7 fixes", item 2): the agent logs every performance overlay level
// request and its outcome (LivePerformanceLog in LivePerformanceCoreLook.cs), so a level that never arrives, is turned
// away or fails to apply is told apart in agent.log.
static class Core3507OverlayLogTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Check(LivePerformanceLog.Level(true, 1) == "fps" && LivePerformanceLog.Level(true, 3) == "compact" && LivePerformanceLog.Level(true, 4) == "full"
			&& LivePerformanceLog.Level(false, 4) == "off" && LivePerformanceLog.Level(null, null) == "?", "log: levels by the HUD's detail");
		string applied = LivePerformanceLog.Configure(true, 4, "top-left", "amoled", "", 2161700, true, null, "NoData");
		Check(applied == "Performance overlay: level full asked for app 2161700, top-left, amoled: applied (status NoData).", $"log: an applied level ({applied})");
		string refused = LivePerformanceLog.Configure(true, 1, null, null, "2x", 2161700, false, "Busy", "Off");
		Check(refused == "Performance overlay: level fps asked for app 2161700, LSFG 2x: refused (Busy).", $"log: a refused level ({refused})");
		Check(LivePerformanceLog.BadRequest("field pid") == "Performance overlay: a level request was refused before it was applied (field pid).", "log: a request turned away");
		Check(LivePerformanceLog.Quick("full", null, null, null, null) == "Quick settings: performance overlay level full.", "log: Quick Access's level");
		Check(LivePerformanceLog.Quick(null, null, "core", "full-width", "glass") == "Quick settings: performance overlay drawn by core, position full-width, surface glass.", "log: the look");
		Check(!LivePerformanceLog.Configure(true, 4, null, null, null, 1, false, new string('x', 200), "Off").Contains(new string('x', 41)), "log: an error is cut to 40 characters");
	}
}
