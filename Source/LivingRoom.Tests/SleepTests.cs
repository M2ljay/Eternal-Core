using GamingMode.Services;
using static Fixtures;

// 2. Sleep with a game running: the note, the wake decision, the game's window.
static class SleepTests
{
	internal static void Run(Action<bool, string> Check)
	{
		LivingSleep? note = LivingSleepPolicy.Note(null, 1091500, "Cyberpunk\u0007 2077", Now);
		Check(note == new LivingSleep(1091500, "Cyberpunk 2077", Now), "note: the game running when the PC sleeps (its name cleaned)");
		Check(LivingSleepPolicy.Note(note, 0, null, Now) is null, "note: no game, no note");
		Check(LivingSleepPolicy.Note(note, 1091500, "Cyberpunk 2077", Now.AddSeconds(30)) == note, "note: Core's Sleep and Windows' sleep event of one sleep make one note");
		DateTimeOffset woke = Now.AddHours(7);
		Check(LivingSleepPolicy.Decide(note, 1091500, true, woke, 0) == LivingWake.BringBack, "wake: the game survived: bring it back");
		Check(LivingSleepPolicy.Decide(note, 1091500, null, woke, 0) == LivingWake.BringBack, "wake: Steam says it runs (its processes not watched): bring it back");
		Check(LivingSleepPolicy.Decide(note, 0, false, woke, 0) == LivingWake.Wait && LivingSleepPolicy.Decide(note, 0, false, woke, 1) == LivingWake.Wait
			&& LivingSleepPolicy.Decide(note, 0, false, woke, 2) == LivingWake.GameClosed, "wake: the game is gone: Core looks three times, then Home");
		Check(LivingSleepPolicy.Decide(note, 1091500, false, woke, 2) == LivingWake.GameClosed, "wake: Steam's note is stale but the process is gone: Home");
		Check(LivingSleepPolicy.Decide(note, 0, true, woke, 2) == LivingWake.BringBack, "wake: Steam still silent but the game's process lives: bring it back");
		Check(LivingSleepPolicy.Decide(note, 4000, true, woke, 0) == LivingWake.Nothing, "wake: another game runs: not Core's to judge");
		Check(LivingSleepPolicy.Decide(note, 1091500, true, Now.AddHours(25), 0) == LivingWake.Nothing && LivingSleepPolicy.Decide(null, 1091500, true, woke, 0) == LivingWake.Nothing,
			"wake: an old note or none: nothing");
		var windows = new (long, int, bool)[] { (11, 400, true), (12, 500, false), (13, 500, true), (14, 600, true) };
		Check(LivingSleepPolicy.GameWindow(windows, new[] { 500, 501 }) == 13 && LivingSleepPolicy.GameWindow(windows, new[] { 9 }) is null, "window: the game's first usable window in z-order");
		Check(LivingSleepPolicy.ToastId(LivingWake.BringBack, woke).StartsWith("welcomeback-") && LivingSleepPolicy.ToastId(LivingWake.GameClosed, woke).StartsWith("wakehome-")
			&& System.Text.RegularExpressions.Regex.IsMatch(LivingSleepPolicy.ToastId(LivingWake.GameClosed, woke), "^[a-z0-9-]{1,40}$"), "toast ids: the plugin's id rule");
	}
}
