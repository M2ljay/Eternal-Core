using GamingMode.Services;

// Eternal Core 3.3.12 tests: the Windows key in Gaming Mode, the hidden taskbar, the startup curtain stepping aside,
// the diagnostics bundle's allow-list and stale or duplicate Decky plugins.
static class Core3312Tests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		WindowsKey(Check);
		Taskbar(Check);
		StartupStall(Check);
	}

	static void StartupStall(Action<bool, string> Check)
	{
		StartupStallProbe Up(bool steam = true, bool bp = true, bool expected = true, bool loader = true, bool decky = true) => new(steam, bp, expected, loader, decky);
		TimeSpan S(int seconds) => TimeSpan.FromSeconds(seconds);
		var missing = Up(loader: false, decky: false, bp: false);
		Check(StartupStallPolicy.Decide(S(29), missing) == StartupStallReason.None, "curtain: nothing decided before 30 s");
		Check(StartupStallPolicy.Decide(S(30), missing) == StartupStallReason.DeckyLoaderMissing, "curtain: Decky's loader gone (2026-11-28): steps aside at 30 s and says so");
		Check(StartupStallPolicy.NoticeKey(StartupStallReason.DeckyLoaderMissing) == "startup.deckyLoaderMissing", "curtain: the loader notice has its own text");
		Check(StartupStallPolicy.Decide(S(31), Up(steam: false, loader: false)) == StartupStallReason.SteamNotRunning, "curtain: Steam not running comes first");
		Check(StartupStallPolicy.Decide(S(31), Up(decky: false)) == StartupStallReason.DeckyNotRunning, "curtain: loader installed but not running");
		Check(StartupStallPolicy.Decide(S(31), Up(bp: false)) == StartupStallReason.BigPictureNotUp, "curtain: Steam up, Big Picture not on screen");
		Check(StartupStallPolicy.Decide(S(31), Up(expected: false, loader: false, decky: false)) == StartupStallReason.None, "curtain: Decky off in Core's settings is not a fault");
		Check(StartupStallPolicy.Decide(S(40), Up()) == StartupStallReason.None && StartupStallPolicy.Decide(S(45), Up()) == StartupStallReason.CorePluginSilent,
			"curtain: everything up but no receipt: waits to 45 s, then steps aside");
		Check(StartupStallPolicy.NoticeKey(StartupStallReason.CorePluginSilent) is null, "curtain: that step aside is quiet (the Decky health check speaks later)");
		foreach (StartupStallReason reason in Enum.GetValues<StartupStallReason>())
			if (StartupStallPolicy.NoticeKey(reason) is string key)
				Check(CoreText.Entries.ContainsKey(key) && CoreText.Get("en", key) != key && CoreText.Get("it", key) != CoreText.Get("en", key), $"curtain: notice {key} exists in English and Italian");
		// 3.4.3: the fix is Core Repair's Update Decky, on the TV; no language sends anyone to the desktop.
		Check(CoreText.Get("en", "startup.deckyLoaderMissing").Contains("Windows Security") && CoreText.Get("en", "startup.deckyLoaderMissing").Contains("Core Repair")
			&& CoreText.Get("en", "startup.deckyLoaderMissing").Contains("Update Decky") && !CoreText.Get("en", "startup.deckyLoaderMissing").Contains("Playhub")
			&& new[] { "it", "en", "es", "fr", "de", "pt", "uk", "zh", "ja", "ko", "hi", "ru" }.All(language => !System.Text.RegularExpressions.Regex.IsMatch(CoreText.Get(language, "startup.deckyLoaderMissing"), "desktop|escritorio|bureau|área de trabalho|робоч|桌面|デスクトップ|데스크톱|डेस्कटॉप", System.Text.RegularExpressions.RegexOptions.IgnoreCase)),
			"curtain: the loader notice names Windows Security, the fix and the exclusion, and says Core");
		var candidates = StartupStallPolicy.LoaderCandidates(@"C:\Users\v\homebrew\services\PluginLoader_noconsole.exe", new[] { @"C:\Users\v\homebrew\services\PluginLoader_noconsole.exe", @"C:\Users\v\homebrew\services\PluginLoader.exe", "" });
		Check(candidates.Count == 2, "curtain: loader candidates: configured first, duplicates and blanks dropped");
		Check(!StartupStallPolicy.LoaderPresent(candidates, _ => false) && StartupStallPolicy.LoaderPresent(candidates, path => path.EndsWith("PluginLoader.exe")),
			"curtain: the loader is present when either executable exists");
		Check(!StartupStallPolicy.LoaderPresent(new[] { @"C:\x\notepad.exe" }, _ => true), "curtain: only PluginLoader executables count");
		Check(StartupStallPolicy.Describe(StartupStallReason.DeckyLoaderMissing, missing, candidates).Contains("quarantined"), "curtain: the log line says where it looked and why");
	}

	static void Taskbar(Action<bool, string> Check)
	{
		TaskbarInputs I(bool enabled = true, bool gaming = true, bool changing = false, bool stopping = false, bool hidden = false, bool present = true, bool visible = true, long now = 1000, long showUntil = 0) =>
			new(enabled, gaming, changing, stopping, hidden, present, visible, now, showUntil);
		Check(GamingTaskbarPolicy.Decide(I()) == TaskbarAction.Hide, "taskbar: hidden in Gaming Mode");
		Check(GamingTaskbarPolicy.Decide(I(hidden: true, visible: true)) == TaskbarAction.Hide, "taskbar: Explorer showing it again is hidden again");
		Check(GamingTaskbarPolicy.Decide(I(hidden: true, visible: false)) == TaskbarAction.Leave, "taskbar: already hidden, nothing to do");
		Check(GamingTaskbarPolicy.Decide(I(gaming: false, hidden: true, visible: false)) == TaskbarAction.Show, "taskbar: shown again in Desktop Mode");
		Check(GamingTaskbarPolicy.Decide(I(gaming: false)) == TaskbarAction.Leave, "taskbar: Desktop Mode leaves a taskbar Core did not hide alone");
		Check(GamingTaskbarPolicy.Decide(I(stopping: true, hidden: true, visible: false)) == TaskbarAction.Show, "taskbar: shown again when the agent stops");
		Check(GamingTaskbarPolicy.Decide(I(enabled: false, hidden: true, visible: false)) == TaskbarAction.Show, "taskbar: the switch turned off shows it again");
		Check(GamingTaskbarPolicy.Decide(I(enabled: false)) == TaskbarAction.Leave, "taskbar: switched off, never hidden");
		Check(GamingTaskbarPolicy.Decide(I(changing: true)) == TaskbarAction.Leave, "taskbar: not touched mid-switch");
		Check(GamingTaskbarPolicy.Decide(I(changing: true, gaming: false, hidden: true)) == TaskbarAction.Show, "taskbar: a switch towards Desktop never keeps it hidden");
		Check(GamingTaskbarPolicy.Decide(I(present: false)) == TaskbarAction.Leave, "taskbar: no Explorer taskbar (Explorer-free trial), nothing to hide");
		Check(GamingTaskbarPolicy.Decide(I(hidden: true, visible: false, now: 1000, showUntil: 5000)) == TaskbarAction.Show, "taskbar: the Windows key held for Windows shows it");
		Check(GamingTaskbarPolicy.Decide(I(now: 6000, showUntil: 5000)) == TaskbarAction.Hide, "taskbar: hidden again after the escape hatch time");
		string folder = Path.Combine(Path.GetTempPath(), "core3312-taskbar-" + Guid.NewGuid().ToString("N"));
		try
		{
			Check(!GamingTaskbarPolicy.MarkerExists(folder), "taskbar marker: none at first");
			GamingTaskbarPolicy.WriteMarker(folder, DateTimeOffset.Now);
			Check(GamingTaskbarPolicy.MarkerExists(folder), "taskbar marker: written when Core hides it (a crash leaves it for the next start)");
			GamingTaskbarPolicy.DeleteMarker(folder); GamingTaskbarPolicy.DeleteMarker(folder);
			Check(!GamingTaskbarPolicy.MarkerExists(folder), "taskbar marker: removed once shown, twice is harmless");
		}
		finally { try { Directory.Delete(folder, true); } catch { } }
	}

	static void WindowsKey(Action<bool, string> Check)
	{
		const int Win = WindowsKeyTapPolicy.VkLeftWindows, RWin = WindowsKeyTapPolicy.VkRightWindows;
		var p = new WindowsKeyTapPolicy();
		Check(p.Observe(Win, true, 1000) == WindowsKeyVerdict.Pass, "Windows key: the key-down always reaches Windows");
		Check(p.Observe(Win, false, 1150) == WindowsKeyVerdict.TapToMenu, "Windows key: a tap opens Core's menu");

		p.Observe(Win, true, 2000);
		p.Observe(Win, true, 2500); p.Observe(Win, true, 2600); // the keyboard's own repeats
		Check(p.Observe(Win, false, 2900) == WindowsKeyVerdict.TapToMenu, "Windows key: keyboard repeats while held under 2 s are still a tap");

		p.Observe(Win, true, 3000);
		Check(p.Observe(Win, false, 5000) == WindowsKeyVerdict.HeldToWindows, "Windows key: held 2 s goes to Windows (Start, the desktop)");
		p.Observe(Win, true, 6000);
		Check(p.Observe(Win, false, 9000) == WindowsKeyVerdict.HeldToWindows, "Windows key: held longer also goes to Windows");

		foreach ((string name, int[] keys) in new[] { ("Win+G", new[] { 0x47 }), ("Win+D", new[] { 0x44 }), ("Win+Alt+R", new[] { 0x12, 0x52 }), ("Win+Shift+S", new[] { 0x10, 0x53 }) })
		{
			bool passed = p.Observe(Win, true, 10000) == WindowsKeyVerdict.Pass;
			foreach (int key in keys) passed &= p.Observe(key, true, 10050) == WindowsKeyVerdict.Pass && p.Observe(key, false, 10080) == WindowsKeyVerdict.Pass;
			passed &= p.Observe(Win, false, 10100) == WindowsKeyVerdict.Pass;
			Check(passed, $"Windows key: {name} passes untouched, key-up included");
		}
		Check(p.Observe(Win, true, 11000, modifiersHeld: true) == WindowsKeyVerdict.Pass && p.Observe(0x53, true, 11010) == WindowsKeyVerdict.Pass
			&& p.Observe(Win, false, 11100) == WindowsKeyVerdict.Pass, "Windows key: Shift held first (Shift+Win+S) passes untouched");
		p.Observe(Win, true, 12000); p.Observe(RWin, true, 12010);
		Check(p.Observe(RWin, false, 12020) == WindowsKeyVerdict.Pass && p.Observe(Win, false, 12030) == WindowsKeyVerdict.Pass, "Windows key: both Windows keys together are a combination");
		p.Observe(RWin, true, 13000);
		Check(p.Observe(RWin, false, 13100) == WindowsKeyVerdict.TapToMenu, "Windows key: the right Windows key taps too");

		Check(p.Observe(Win, false, 14000) == WindowsKeyVerdict.Pass, "Windows key: a key-up with no key-down seen passes");
		p.Observe(Win, true, 15000);
		Check(p.Observe(Win, false, 15100, ours: true) == WindowsKeyVerdict.Pass && p.Observe(Win, false, 15120) == WindowsKeyVerdict.TapToMenu,
			"Windows key: Core's own replayed events are ignored");
		p.Observe(Win, true, 16000); p.Reset();
		Check(p.Observe(Win, false, 16100) == WindowsKeyVerdict.Pass, "Windows key: a press half-seen before the hook went away passes");

		p.Enabled = false;
		p.Observe(Win, true, 17000);
		Check(p.Observe(Win, false, 17100) == WindowsKeyVerdict.Pass, "Windows key: switched off, a tap opens Start as usual");
		p.Enabled = true;
		p.Observe(Win, true, 18000);
		Check(p.Observe(Win, false, 18100) == WindowsKeyVerdict.TapToMenu, "Windows key: switched back on, taps open Core's menu again");

		var menu = new CoreMenuRequest();
		Check(!menu.Consume(100), "Core's menu: nothing requested, nothing to open");
		menu.Request(1000);
		Check(menu.Consume(1500) && !menu.Consume(1600), "Core's menu: a request is collected once");
		menu.Request(1000);
		Check(!menu.Consume(1000 + (long)CoreMenuRequest.Expiry.TotalMilliseconds + 1), "Core's menu: an old tap never opens it later");
	}
}
