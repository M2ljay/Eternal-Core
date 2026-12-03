using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

namespace Playhub.Shared;

// Eternal Core (Mark IV, Steam only): the store launchers a Steam game can start by itself, and how Core tells
// whether one is installed. A Steam game from EA, Ubisoft, Rockstar or Activision Blizzard opens that publisher's
// launcher (EA app, Ubisoft Connect, Rockstar Games Launcher, Battle.net), and a few Steam games sign in through the
// Epic Games Launcher. GOG Galaxy and Amazon Games were dropped in 3.4.1: no Steam game starts them. A switch saved for
// them by an earlier version stays in the settings file and is ignored (Find answers null for "gog" and "amazon").
// Used by the Gaming Mode agent (GameExit.cs: closing a launcher after the game it was started for; the Quick Access
// switches, which list installed launchers only) and the desktop app (the same switches). Pure; the Windows probe is
// StoreLaunchers.Windows.cs. docs/eternal/CONSOLE-GUARDS.md ("Store launchers").
internal sealed record StoreLauncher(string Id, string Name, IReadOnlyList<string> Processes, IReadOnlyList<string> InstallFiles, IReadOnlyList<string> UninstallNames);

internal static class StoreLaunchers
{
	// Processes: the process that stays when the launcher sits in the tray (its helpers are children of it).
	// InstallFiles: the launcher's exe relative to Program Files or Program Files (x86) (default install folders).
	// UninstallNames: the DisplayName of its entry in Windows' installed apps (an install in another folder).
	internal static readonly IReadOnlyList<StoreLauncher> All = new List<StoreLauncher>
	{
		new("ea", "EA app", new[] { "EADesktop" },
			new[] { @"Electronic Arts\EA Desktop\EA Desktop\EADesktop.exe" }, new[] { "EA app" }),
		new("ubisoft", "Ubisoft Connect", new[] { "upc", "UbisoftConnect" },
			new[] { @"Ubisoft\Ubisoft Game Launcher\upc.exe", @"Ubisoft\Ubisoft Game Launcher\UbisoftConnect.exe" }, new[] { "Ubisoft Connect", "Uplay" }),
		new("rockstar", "Rockstar Games Launcher", new[] { "LauncherPatcher", "RockstarLauncher" },
			new[] { @"Rockstar Games\Launcher\Launcher.exe", @"Rockstar Games\Launcher\LauncherPatcher.exe" }, new[] { "Rockstar Games Launcher" }),
		new("battlenet", "Battle.net", new[] { "Battle.net" },
			new[] { @"Battle.net\Battle.net Launcher.exe", @"Battle.net\Battle.net.exe" }, new[] { "Battle.net" }),
		new("epic", "Epic Games Launcher", new[] { "EpicGamesLauncher" },
			new[] { @"Epic Games\Launcher\Portal\Binaries\Win64\EpicGamesLauncher.exe", @"Epic Games\Launcher\Portal\Binaries\Win32\EpicGamesLauncher.exe" }, new[] { "Epic Games Launcher" }),
	};

	// Ids earlier versions offered and saved switches for; never shown, never acted on.
	internal static readonly IReadOnlyList<string> Retired = new[] { "gog", "amazon" };

	internal static StoreLauncher? Find(string? id) => id is null ? null : All.FirstOrDefault(launcher => launcher.Id == id);

	// The catalogue's launchers found on this PC, in catalogue order: an exe in a default folder under one of
	// `programRoots`, or an installed-apps entry with one of its exact names (case-insensitive).
	internal static IReadOnlyList<StoreLauncher> Installed(Func<string, bool> fileExists, IEnumerable<string?> programRoots, IEnumerable<string?> installedNames)
	{
		var roots = programRoots.Where(root => !string.IsNullOrWhiteSpace(root)).Select(root => root!.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
		var names = new HashSet<string>(installedNames.Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name!.Trim()), StringComparer.OrdinalIgnoreCase);
		return All.Where(launcher => launcher.UninstallNames.Any(names.Contains)
			|| roots.Any(root => launcher.InstallFiles.Any(file => Exists(fileExists, Path.Combine(root, file))))).ToList();
	}

	private static bool Exists(Func<string, bool> fileExists, string path)
	{
		try { return fileExists(path); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { return false; }
	}
}
