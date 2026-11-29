using GamingMode.Services;

// Eternal Core 3.3.13 tests: the agent's startup order (the HTTP listener before the startup curtain's wait, so Core's
// plugin can lift the curtain), the curtain's lift rule, and why the taskbar is shown again.
static class Core3313Tests
{
	internal static async Task Run(Action<bool, string> Check)
	{
		await Task.CompletedTask;
		StartupOrder(Check);
		CurtainLift(Check);
		TaskbarReason(Check);
		SteamChannelChoice(Check);
	}

	static void StartupOrder(Action<bool, string> Check)
	{
		Check(AgentStartupOrder.PluginCanAnswer(AgentStartupOrder.Steps), "startup: the listener starts before the curtain's wait (the plugin can answer)");
		Check(!AgentStartupOrder.PluginCanAnswer(new[] { AgentStartupStep.BootMode, AgentStartupStep.Curtain, AgentStartupStep.Listener, AgentStartupStep.Services }),
			"startup: 3.3.12's order (curtain, then listener) is the chicken-and-egg");
		Check(AgentStartupOrder.AfterListener.Length == 2 && AgentStartupOrder.AfterListener[0] == AgentStartupStep.Curtain && AgentStartupOrder.AfterListener[1] == AgentStartupStep.Services,
			"startup: after the listener, the curtain, then the post-startup services");
		// The host follows the order: the listener starts (StartAsync) before the curtain is awaited.
		string host = File.ReadAllText(Path.Combine("..", "GamingModeAgent", "GamingMode.Services", "AgentHost.cs"));
		int start = host.IndexOf("await app.StartAsync();", StringComparison.Ordinal);
		int wait = host.IndexOf("await themedStartup.WaitAsync();", StringComparison.Ordinal);
		Check(start > 0 && wait > start, "startup: AgentHost starts the listener before it awaits the curtain");
		Check(!host.Contains("await app.RunAsync();"), "startup: no RunAsync after the curtain any more");
		Check(host.Contains("markIII.PluginAnswered += themedStartup.PluginAnswered"), "startup: the first heartbeat reaches the curtain");
	}

	static void CurtainLift(Action<bool, string> Check)
	{
		TimeSpan S(double seconds) => TimeSpan.FromSeconds(seconds);
		Check(StartupCurtainLift.ShouldLift(true, true, S(20), S(4)), "curtain: plugin answered and Big Picture up: lift");
		Check(!StartupCurtainLift.ShouldLift(false, true, S(44), S(4)), "curtain: no answer yet: keep waiting (the 45 s fallback stays)");
		Check(!StartupCurtainLift.ShouldLift(true, false, S(20), S(4)), "curtain: Big Picture not on screen yet: keep waiting");
		Check(!StartupCurtainLift.ShouldLift(true, true, S(2), S(4)), "curtain: never before its minimum time");
		// The fallbacks are unchanged.
		StartupStallProbe up = new(true, true, true, true, true);
		Check(StartupStallPolicy.Decide(S(44), up) == StartupStallReason.None && StartupStallPolicy.Decide(S(45), up) == StartupStallReason.CorePluginSilent,
			"curtain: the 45 s quiet fallback is kept");
	}

	static void TaskbarReason(Action<bool, string> Check)
	{
		TaskbarInputs In(bool enabled = true, bool gaming = true, bool stopping = false, long now = 1000, long until = 0) =>
			new(enabled, gaming, false, stopping, true, true, false, now, until);
		Check(GamingTaskbarPolicy.Decide(In()) == TaskbarAction.Leave, "taskbar: Gaming Mode, hidden: left hidden (a tap changes nothing here)");
		Check(GamingTaskbarPolicy.ShowReason(In(until: 5000)).Contains("held"), "taskbar: the escape hatch names the hold");
		Check(GamingTaskbarPolicy.ShowReason(In(gaming: false)).Contains("not Gaming"), "taskbar: a saved mode that is not Gaming is named");
		Check(GamingTaskbarPolicy.ShowReason(In(stopping: true)).Contains("stopping"), "taskbar: stopping is named");
		// A tap never raises the hold: only HeldToWindows does (WindowsKeyMenu.cs).
		var policy = new WindowsKeyTapPolicy();
		policy.Observe(WindowsKeyTapPolicy.VkLeftWindows, true, 100);
		Check(policy.Observe(WindowsKeyTapPolicy.VkLeftWindows, false, 300) == WindowsKeyVerdict.TapToMenu, "taskbar: a tap is TapToMenu, never the hold that shows the taskbar");
	}

	static void SteamChannelChoice(Action<bool, string> Check)
	{
		Check(SteamChannelPolicy.Channel(null) == SteamChannel.Stable && SteamChannelPolicy.Channel("  ") == SteamChannel.Stable, "channel: no package\\beta file is Stable");
		Check(SteamChannelPolicy.Channel("publicbeta") == SteamChannel.Beta && SteamChannelPolicy.Channel("some_branch") == SteamChannel.Other, "channel: publicbeta is Beta, another branch Other");
		var options = SteamChannelPolicy.Options(SteamChannel.Stable);
		Check(options[0].Id == "stable" && options[0].Recommended && options[0].Current, "channel: Stable recommended (the default)");
		Check(options[1].Id == "beta" && !options[1].Recommended && options[1].Reason == "beta-unchecked", "channel: Beta not recommended without evidence");
		Check(SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannel.Stable, 0) == SteamChannelAnswer.AlreadyThere, "switch: already there");
		Check(SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannel.Beta, 0) == SteamChannelAnswer.ConfirmNotRecommended
			&& SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannel.Beta, 1) == SteamChannelAnswer.ConfirmNotRecommendedAgain
			&& SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannel.Beta, 2) == SteamChannelAnswer.Go, "switch: to Beta takes two confirmations");
		Check(SteamChannelPolicy.Decide(SteamChannel.Beta, SteamChannel.Stable, 0) == SteamChannelAnswer.Confirm
			&& SteamChannelPolicy.Decide(SteamChannel.Beta, SteamChannel.Stable, 1) == SteamChannelAnswer.Go, "switch: back to Stable takes one");
		Check(SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannel.Beta, 1, betaChecked: true) == SteamChannelAnswer.Go, "switch: a checked beta takes one");
		Check(SteamChannelPolicy.Decide(SteamChannel.Stable, SteamChannelPolicy.Parse("nightly"), 2) == SteamChannelAnswer.Unknown, "switch: only stable or beta");
		Check(SteamChannelPolicy.FileContent(SteamChannel.Beta) == "publicbeta" && SteamChannelPolicy.FileContent(SteamChannel.Stable) is null, "switch: the channel file's content");
		string root = Path.Combine(Path.GetTempPath(), "core3313-steam-" + Guid.NewGuid().ToString("N"));
		try
		{
			Check(SteamChannelPolicy.Write(root, SteamChannel.Beta) && File.ReadAllText(Path.Combine(root, "package", "beta")) == "publicbeta", "switch: Beta writes package\\beta");
			Check(SteamChannelPolicy.Write(root, SteamChannel.Stable) && !File.Exists(Path.Combine(root, "package", "beta")), "switch: Stable removes it");
			Check(!SteamChannelPolicy.Write(root, SteamChannel.Other), "switch: never another branch");
		}
		finally { try { Directory.Delete(root, true); } catch { } }
		// The backup keeps package\beta (only these folders are left out), so a rollback restores the old channel.
		Check(!SteamClientBackup.ExcludedFolders.Contains("package"), "switch: the client backup includes the channel file");
		string host = File.ReadAllText(Path.Combine("..", "GamingModeAgent", "GamingMode.Services", "MarkIIIHost.cs"));
		Check(host.Contains("SteamUpdateJobAsync(false, false, cancellation, () => SteamChannelPolicy.Write(root, target))"), "switch: through the update job (backup, smoke test, rollback)");
	}
}
