using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.5.8 (docs/eternal/CORE-UI.md "Tour safety"): which windows of a Steam game's process tree are the game.
// A Steam game's tree also holds its publisher's launcher and that launcher's helpers. Red Dead Redemption starts
// Rockstar's Launcher.exe and SocialClubHelper.exe (its sign-in and overlay UI, a browser window) before RDR.exe; 3.5.7
// restyled both to borderless fullscreen (agent.log 15 Dec 20:16:07-20:16:14: Launcher once, SocialClubHelper five times)
// and armed the post-game return on them. A launcher or helper window is never the game: Core leaves its style, size and
// focus alone and never arms the return on it. Pure.
internal static class GameWindowRolePolicy
{
	// Launchers and their helpers that sit in a Steam game's tree (the store launchers of Shared/StoreLaunchers.cs, their
	// sign-in and web helpers, publisher bootstrappers and crash reporters).
	private static readonly HashSet<string> Helpers = new(StringComparer.OrdinalIgnoreCase)
	{
		// Rockstar Games Launcher: Launcher.exe (its window), its patcher, the Social Club UI and service, the Steam helper.
		"Launcher", "LauncherPatcher", "RockstarLauncher", "SocialClubHelper", "RockstarService", "RockstarSteamHelper", "RockstarErrorHandler",
		"PlayRDR", "PlayRDR2", "PlayGTAV", "PlayGTAIV",
		// EA app and Origin.
		"EADesktop", "EALauncher", "EABackgroundService", "EALocalHostSvc", "EACefSubProcess", "EAConnect_microsoft", "Origin", "OriginWebHelperService", "OriginThinSetupInternal",
		// Ubisoft Connect.
		"upc", "UbisoftConnect", "UplayWebCore", "UbisoftGameLauncher", "UbisoftGameLauncher64", "UplayService", "UplayCrashReporter",
		// Battle.net, Epic, 2K, Paradox, Bethesda.
		"Battle.net", "Battle.net Launcher", "EpicGamesLauncher", "EpicWebHelper", "EpicOnlineServicesUserHelper", "2KLauncher", "Paradox Launcher", "BethesdaNetLauncher",
		// Crash reporters a game leaves behind.
		"CrashReportClient", "UnityCrashHandler64", "UnityCrashHandler32", "crashpad_handler", "BsSndRpt", "BsSndRpt64",
	};

	internal static bool IsLauncherOrHelper(string? processName)
	{
		// Only ".exe" is an extension here: "Battle.net" is a whole process name.
		string name = Path.GetFileName((processName ?? "").Trim());
		if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name[..^4];
		if (name.Length == 0) return false;
		return Helpers.Contains(name) || StoreLaunchers.All.Any(launcher => launcher.Processes.Any(process => process.Equals(name, StringComparison.OrdinalIgnoreCase)));
	}

	// The log line for a launcher or helper window Core left alone (once per process).
	internal static string LeftAloneLine(string processName, uint processId)
		=> $"Borderless: {processName} ({processId}) left alone: a launcher or helper window, not the game (no restyle, no post-game return).";
}

// A window that keeps undoing Core's borderless fullscreen (it resizes itself each time) is restyled at most
// MaxApplies times in Period, then left alone for as long as it lives: Core never fights a window in a loop, which would
// keep pulling focus and messages from whatever the user is doing (3.5.7: SocialClubHelper five times in 3 s). Pure.
internal sealed class BorderlessBudget
{
	internal const int MaxApplies = 3;
	internal const long PeriodMs = 30_000;
	private readonly Dictionary<nint, List<long>> _applied = new();
	private readonly HashSet<nint> _given = new();

	internal enum Verdict { Apply, GiveUp, LeftAlone }

	// Asked before each restyle of `window` at `nowMs`. GiveUp is answered once (log it), LeftAlone after that.
	internal Verdict Ask(nint window, long nowMs)
	{
		if (_given.Contains(window)) return Verdict.LeftAlone;
		if (!_applied.TryGetValue(window, out List<long>? times)) _applied[window] = times = new List<long>();
		times.RemoveAll(at => nowMs - at >= PeriodMs);
		if (times.Count >= MaxApplies)
		{
			_given.Add(window);
			_applied.Remove(window);
			return Verdict.GiveUp;
		}
		times.Add(nowMs);
		return Verdict.Apply;
	}

	// The window is gone (closed or hidden): a new window with the same handle starts afresh.
	internal void Forget(nint window)
	{
		_applied.Remove(window);
		_given.Remove(window);
	}

	internal void Clear()
	{
		_applied.Clear();
		_given.Clear();
	}

	internal static string GiveUpLine(string processName, uint processId)
		=> $"Borderless: {processName} ({processId}) undid borderless fullscreen {MaxApplies} times in {PeriodMs / 1000} s: left alone from now on.";
}

// 3.5.8 (Tour safety): the foreground trail. While a game runs, each change of the foreground window is logged with its
// owner, class and whether Windows calls it hung, so a "stuck on a window" report can be read from agent.log (3.5.7 logged
// nothing between the hand-off at 20:17:07 and Decky going NotLoaded at 20:18:24). A repeat of the same window is not
// logged again, and at most MaxLines lines are written per game. Pure.
internal sealed class ForegroundTrail
{
	internal const int MaxLines = 60;
	private string? _last;
	private int _written;

	internal bool ShouldLog(string key)
	{
		if (key == _last || _written >= MaxLines) return false;
		_last = key;
		_written++;
		return true;
	}

	internal void Reset()
	{
		_last = null;
		_written = 0;
	}

	internal static string Line(string processName, uint processId, string className, bool topmost, bool hung, bool game)
		=> $"Foreground: {processName} ({processId}), class {className}{(topmost ? ", topmost" : "")}{(hung ? ", NOT RESPONDING" : "")}{(game ? ", the game" : "")}.";
}
