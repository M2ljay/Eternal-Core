using GamingMode.Services;

// Eternal Core 3.5.8 (docs/eternal/CORE-UI.md "Tour safety"): the Windows key always gets the user out. A tap opens Core's
// menu only while Core's plugin is collecting menu requests; with Steam's interface hung or gone (15 Dec: Decky NotLoaded
// at 20:18:24, Vonn stuck), the tap is Windows' own and opens Start.
static class Core3508KeyTests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		const int Win = WindowsKeyTapPolicy.VkLeftWindows;
		var menu = new CoreMenuRequest();
		var policy = new WindowsKeyTapPolicy();
		long now = 10_000;
		policy.MenuReachable = () => menu.PolledWithin(now);
		Check(!menu.PolledWithin(now), "reachable: never polled is not reachable");
		policy.Observe(Win, true, now);
		Check(policy.Observe(Win, false, now + 100) == WindowsKeyVerdict.Pass, "tap: with no poll from Core's plugin the tap goes to Windows (Start)");
		menu.Consume(now);
		now += 500;
		policy.Observe(Win, true, now);
		Check(policy.Observe(Win, false, now + 100) == WindowsKeyVerdict.TapToMenu, "tap: with the plugin polling the tap opens Core's menu");
		now += (long)CoreMenuRequest.PollWindow.TotalMilliseconds + 1000;
		policy.Observe(Win, true, now);
		Check(policy.Observe(Win, false, now + 100) == WindowsKeyVerdict.Pass, "tap: the plugin stopped polling (Steam hung): Windows' own again");
		policy.Observe(Win, true, now);
		Check(policy.Observe(Win, false, now + 2500) == WindowsKeyVerdict.HeldToWindows, "hold: still Windows' escape hatch");
		policy.MenuReachable = () => throw new InvalidOperationException();
		policy.Observe(Win, true, now);
		Check(policy.Observe(Win, false, now + 100) == WindowsKeyVerdict.Pass, "tap: a failing check counts as not reachable (Windows' own)");
		var plain = new WindowsKeyTapPolicy();
		plain.Observe(Win, true, 0);
		Check(plain.Observe(Win, false, 100) == WindowsKeyVerdict.TapToMenu, "tap: without the check (older wiring) as before");
		var request = new CoreMenuRequest();
		request.Request(5000);
		Check(request.Consume(5100) && request.PolledWithin(5100) && request.PolledWithin(5100 + 3000) && !request.PolledWithin(5100 + 3001), "request: a poll is remembered for PollWindow");
	}
}
