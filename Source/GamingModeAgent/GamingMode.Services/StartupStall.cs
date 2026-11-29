using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace GamingMode.Services;

// Eternal Core 3.3.12: the startup curtain steps aside when Gaming Mode does not come up (docs/eternal/README.md, "3.3.12").
//
// On 2026-11-28 Windows Security quarantined Decky's loader (homebrew\services\PluginLoader_noconsole.exe). Without
// Decky, Core's plugin never loads, so the curtain's readiness gate never answered: the TV stayed on the Core logo for
// the curtain's whole time box (about two minutes) and the agent, which starts its HTTP listener after the curtain,
// looked unresponsive. Now, StepAsideAfter (30 s) into the boot, a curtain still up asks what is missing; when something
// is, it steps aside at once and Core says what is wrong in plain words. When everything Core can see is up and only the
// styling receipt is missing, it waits until QuietStepAsideAfter and steps aside without a notice (the Decky health
// check speaks up later if the plugins really did not load).
//
// Pure: the curtain (SteamThemeStartupCover) gathers the probe once a second after StepAsideAfter.
internal enum StartupStallReason { None, SteamNotRunning, DeckyLoaderMissing, DeckyNotRunning, BigPictureNotUp, CorePluginSilent }

internal readonly record struct StartupStallProbe(
	bool SteamRunning,
	bool BigPictureUp,          // Steam's Big Picture window covers the display
	bool DeckyExpected,         // gaming.deckyRequired: Core starts Decky in Gaming Mode
	bool DeckyLoaderPresent,    // a PluginLoader(_noconsole).exe exists at the configured path or a known folder
	bool DeckyRunning);

internal static class StartupStallPolicy
{
	internal static readonly TimeSpan StepAsideAfter = TimeSpan.FromSeconds(30);
	internal static readonly TimeSpan QuietStepAsideAfter = TimeSpan.FromSeconds(45);
	internal static readonly TimeSpan NoticeFor = TimeSpan.FromSeconds(30);

	internal static StartupStallReason Decide(TimeSpan elapsed, StartupStallProbe probe)
	{
		if (elapsed < StepAsideAfter) return StartupStallReason.None;
		if (!probe.SteamRunning) return StartupStallReason.SteamNotRunning;
		if (probe.DeckyExpected && !probe.DeckyLoaderPresent) return StartupStallReason.DeckyLoaderMissing;
		if (probe.DeckyExpected && !probe.DeckyRunning) return StartupStallReason.DeckyNotRunning;
		if (!probe.BigPictureUp) return StartupStallReason.BigPictureNotUp;
		return elapsed >= QuietStepAsideAfter ? StartupStallReason.CorePluginSilent : StartupStallReason.None;
	}

	// The CoreText key of the notice, or null for a quiet step aside.
	internal static string? NoticeKey(StartupStallReason reason) => reason switch
	{
		StartupStallReason.SteamNotRunning => "startup.steamNotRunning",
		StartupStallReason.DeckyLoaderMissing => "startup.deckyLoaderMissing",
		StartupStallReason.DeckyNotRunning => "startup.deckyNotRunning",
		StartupStallReason.BigPictureNotUp => "startup.bigPictureNotUp",
		_ => null,
	};

	// The log line: what Core saw, in English, for agent.log.
	internal static string Describe(StartupStallReason reason, StartupStallProbe probe, IEnumerable<string> loaderPaths) => reason switch
	{
		StartupStallReason.DeckyLoaderMissing => "Decky's loader is missing (looked at " + string.Join(", ", loaderPaths) + "); Windows Security may have quarantined it.",
		StartupStallReason.SteamNotRunning => "Steam is not running.",
		StartupStallReason.DeckyNotRunning => "Decky's loader is installed but not running.",
		StartupStallReason.BigPictureNotUp => "Steam runs but Big Picture is not on the screen.",
		StartupStallReason.CorePluginSilent => "Steam, Big Picture and Decky are up but Core's plugin has not answered.",
		_ => "nothing missing",
	} + $" (steam={probe.SteamRunning}, bigPicture={probe.BigPictureUp}, deckyExpected={probe.DeckyExpected}, loader={probe.DeckyLoaderPresent}, decky={probe.DeckyRunning})";

	// The loader paths to look at: the configured one first, then the known folders; only PluginLoader executables.
	internal static IReadOnlyList<string> LoaderCandidates(string? configured, IEnumerable<string> fallbacks) =>
		new[] { configured ?? "" }.Concat(fallbacks)
			.Where(path => !string.IsNullOrWhiteSpace(path))
			.Select(path => Environment.ExpandEnvironmentVariables(path.Trim().Trim('"')))
			.Distinct(StringComparer.OrdinalIgnoreCase).ToList();

	internal static bool LoaderPresent(IEnumerable<string> candidates, Func<string, bool> exists) =>
		candidates.Any(path => FileName(path).StartsWith("PluginLoader", StringComparison.OrdinalIgnoreCase) && exists(path));

	// Windows paths, also when the tests run on Linux.
	private static string FileName(string path) => path[(path.LastIndexOfAny(new[] { '\\', '/' }) + 1)..];
}

// 3.3.13 (TV cold boot, 2026-11-29 14:44:57: the curtain stepped aside at 14:45:43 for "Core's plugin has not
// answered", then "Agent listening" at 14:45:43.2 and the plugin's first heartbeat at 14:45:44.7): the plugin answers
// through the agent's HTTP listener, which started only after the curtain's wait, so it could never answer in time.
// The agent's startup is now, in this order: the boot mode (Steam started), the listener, the curtain's wait (lifted by
// the plugin's first heartbeat, or the 30 s / 45 s fallbacks), then the post-startup services (lower priority, the
// Dashboard shortcut, resuming Gaming Mode services after a restart). AgentHost.cs walks AfterListener.
internal enum AgentStartupStep { BootMode, Listener, Curtain, Services }

internal static class AgentStartupOrder
{
	internal static readonly AgentStartupStep[] Steps = { AgentStartupStep.BootMode, AgentStartupStep.Listener, AgentStartupStep.Curtain, AgentStartupStep.Services };
	internal static readonly AgentStartupStep[] AfterListener = { AgentStartupStep.Curtain, AgentStartupStep.Services };

	// Whether the plugin can lift the curtain in this order: the listener comes before the curtain's wait.
	internal static bool PluginCanAnswer(IReadOnlyList<AgentStartupStep> steps)
	{
		int listener = -1, curtain = -1;
		for (int i = 0; i < steps.Count; i++)
		{
			if (steps[i] == AgentStartupStep.Listener && listener < 0) listener = i;
			if (steps[i] == AgentStartupStep.Curtain && curtain < 0) curtain = i;
		}
		return listener >= 0 && curtain >= 0 && listener < curtain;
	}
}

// When Core's plugin lifts the startup curtain: it has answered (first heartbeat), Big Picture is on screen, and the
// curtain's minimum time (gaming.splash.minVisibleMs) has passed. Pure.
internal static class StartupCurtainLift
{
	internal static bool ShouldLift(bool pluginAnswered, bool bigPictureUp, TimeSpan elapsed, TimeSpan minimum) =>
		pluginAnswered && bigPictureUp && elapsed >= minimum;
}
