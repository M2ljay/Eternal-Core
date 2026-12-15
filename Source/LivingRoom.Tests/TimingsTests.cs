using GamingMode.Services;

// Eternal Core 3.5.7: the living-room timings (LivingTimings.cs): what counts as Windows UI, the cold-boot rule, the
// boot and wake records, the file kept to the last twelve, and the agent's wiring read from its sources.
static class TimingsTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Check(LivingTimingPolicy.WindowsUi("Progman", "explorer") == "desktop" && LivingTimingPolicy.WindowsUi("WorkerW", "explorer.exe") == "desktop", "ui: the desktop");
		Check(LivingTimingPolicy.WindowsUi("Shell_TrayWnd", "explorer") == "taskbar" && LivingTimingPolicy.WindowsUi("Shell_SecondaryTrayWnd", "explorer") == "taskbar", "ui: the taskbar");
		Check(LivingTimingPolicy.WindowsUi("Windows.UI.Core.CoreWindow", "LockApp") == "lock-screen" && LivingTimingPolicy.WindowsUi("x", "LogonUI.exe") == "sign-in"
			&& LivingTimingPolicy.WindowsUi("x", "consent") == "uac" && LivingTimingPolicy.WindowsUi("Windows.UI.Core.CoreWindow", "StartMenuExperienceHost") == "start-menu",
			"ui: the lock screen, sign-in, UAC and Start");
		Check(LivingTimingPolicy.WindowsUi("CabinetWClass", "explorer") == "file-explorer" && LivingTimingPolicy.WindowsUi("#32770", "explorer") == "explorer-dialog", "ui: Explorer's windows");
		Check(LivingTimingPolicy.WindowsUi("SDL_app", "steamwebhelper") is null && LivingTimingPolicy.WindowsUi("HwndWrapper[GamingMode;;1]", "GamingMode") is null
			&& LivingTimingPolicy.WindowsUi("UnrealWindow", "Cyberpunk2077") is null && LivingTimingPolicy.WindowsUi(null, null) is null && LivingTimingPolicy.WindowsUi("#32770", "eldenring") is null,
			"ui: Big Picture, Core's splash, a game and a game's own dialog are not Windows UI");
		Check(LivingTimingPolicy.IsColdBoot(28_000) && LivingTimingPolicy.IsColdBoot(600_000) && !LivingTimingPolicy.IsColdBoot(600_001) && !LivingTimingPolicy.IsColdBoot(-1),
			"boot: a cold boot is an agent started within ten minutes of Windows");
		IReadOnlyList<string> seen = Array.Empty<string>();
		foreach (string? label in new[] { null, "desktop", "desktop", "taskbar", null }) seen = LivingTimingPolicy.Seen(seen, label);
		Check(seen.SequenceEqual(new[] { "desktop", "taskbar" }), "ui: each label once, in the order seen");
		for (int i = 0; i < 20; i++) seen = LivingTimingPolicy.Seen(seen, "x" + i);
		Check(seen.Count == LivingTimingPolicy.MaxLabels, "ui: at most eight labels");

		DateTimeOffset at = Fixtures.Now;
		LivingTiming boot = LivingTimingPolicy.Boot(at, 1_000_000, 1_028_500, 1_041_000, new[] { "desktop" });
		Check(boot.Kind == "boot" && boot.WindowsStartToFrameMs == 28_500 && boot.FrameToBigPictureMs == 12_500 && boot.Outcome == "big-picture", "boot: Windows start to the boot frame, the frame to Big Picture");
		LivingTiming noHandOff = LivingTimingPolicy.Boot(at, 1_000_000, 1_028_500, null, Array.Empty<string>());
		Check(noHandOff.FrameToBigPictureMs is null && noHandOff.Outcome == "no-hand-off", "boot: no hand-off, no number");
		Check(LivingTimingPolicy.Boot(at, 1_000_000, 999_000, null, Array.Empty<string>()).WindowsStartToFrameMs is null, "boot: a frame before Windows' start is not a number");
		LivingTiming wake = LivingTimingPolicy.Wake(at, 9_400, "game-front", Array.Empty<string>());
		Check(wake.Kind == "wake" && wake.ResumeToGameMs == 9_400 && wake.Outcome == "game-front", "wake: resume to the game in front");
		Check(LivingTimingPolicy.Wake(at, null, "game-closed", Array.Empty<string>()).ResumeToGameMs is null, "wake: a game that did not survive has no time");

		string json = LivingTimingPolicy.Serialize(new[] { boot, wake });
		Check(json.Contains("\"records\"") && json.Contains("\"windowsStartToFrameMs\": 28500") && json.Contains("\"resumeToGameMs\": 9400") && json.Contains("\"windowsUi\""),
			"file: camelCase, the names the plugin reads (core3507Living.parseLivingTimings)");
		IReadOnlyList<LivingTiming> back = LivingTimingPolicy.Parse(json);
		Check(back.Count == 2 && back[0].WindowsStartToFrameMs == 28_500 && back[1].Outcome == "game-front" && back[0].WindowsUi!.SequenceEqual(new[] { "desktop" }), "file: read back");
		Check(LivingTimingPolicy.Parse("{not json").Count == 0 && LivingTimingPolicy.Parse(null).Count == 0 && LivingTimingPolicy.Parse("{\"records\":[{\"kind\":\"evil\",\"at\":\"2026-12-14T00:00:00Z\"}]}").Count == 0,
			"file: a broken or foreign file reads as empty");
		IReadOnlyList<LivingTiming> many = Array.Empty<LivingTiming>();
		for (int i = 0; i < 20; i++) many = LivingTimingPolicy.Append(many, LivingTimingPolicy.Wake(at.AddMinutes(i), i, "game-front", Array.Empty<string>()));
		Check(many.Count == LivingTimingPolicy.Keep && many[0].ResumeToGameMs == 8 && many[^1].ResumeToGameMs == 19, "file: the last twelve kept");
		string temp = Path.Combine(Path.GetTempPath(), "living-timings-" + Guid.NewGuid().ToString("N"), LivingTimingPolicy.FileName);
		try
		{
			Check(LivingTimingPolicy.Record(temp, boot) && LivingTimingPolicy.Record(temp, wake) && LivingTimingPolicy.Parse(File.ReadAllText(temp)).Count == 2, "file: records appended on disk");
		}
		finally { try { Directory.Delete(Path.GetDirectoryName(temp)!, true); } catch { } }
		Check(LivingTimingPolicy.Describe(boot).Contains("Windows start to boot frame 28500 ms") && LivingTimingPolicy.Describe(boot).Contains("Windows UI seen: desktop")
			&& LivingTimingPolicy.Describe(wake).Contains("no Windows UI seen"), "log: one plain line per record");

		// Wiring (the Windows half builds only in CI).
		string recorder = WiringTests.Agent("LivingTimings.Windows.cs"), living = WiringTests.Agent("MarkIIIHost.LivingRoom.cs"), host = WiringTests.Agent("AgentHost.cs"), cue = WiringTests.Agent("BootPreludeTimeline.cs");
		Check(host.Contains("LivingTimingRecorder.WatchBoot(logger);") && host.IndexOf("LivingTimingRecorder.WatchBoot(logger);", StringComparison.Ordinal) > host.IndexOf("splashScreen.Show(", StringComparison.Ordinal),
			"wiring: the boot watch starts with the boot splash");
		Check(living.Contains("var timing = new LivingTimingRecorder.WakeWatch(_logger);") && living.Contains("timing.Finish(window == 0 ? \"game-no-window\" : front ? \"game-front\" : \"game-not-front\", front);")
			&& living.Contains("timing.Finish(\"game-closed\", false);"), "wiring: the wake watch ends with the game in front, or closed");
		Check(living.Contains("app.MapGet(\"/core/living/timings\"") && cue.Contains("internal static string? BootState") && cue.Contains("internal static long? BootStartedAt"),
			"wiring: the route and the boot cue's own state");
		Check(!recorder.Contains("SetForegroundWindow") && !recorder.Contains("ShowWindow") && !recorder.Contains("SendInput") && !recorder.Contains("PostMessage") && !recorder.Contains("keybd_event"),
			"wiring: the timings only read the foreground; nothing is touched or typed");
	}
}
