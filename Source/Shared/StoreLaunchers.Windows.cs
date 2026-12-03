using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.Versioning;
using Microsoft.Win32;

namespace Playhub.Shared;

// The Windows half of StoreLaunchers.cs: which store launchers are installed, from two cheap reads (a few
// File.Exists in the default folders, and the DisplayName of each installed-apps entry in HKLM, 64- and 32-bit, and
// HKCU). No administrator rights; every read fails soft (an unreadable key or folder is skipped, never thrown).
[SupportedOSPlatform("windows")]
internal static class StoreLaunchersWindows
{
	private const string UninstallKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";

	internal static IReadOnlyList<StoreLauncher> Installed() =>
		StoreLaunchers.Installed(File.Exists, ProgramRoots(), InstalledNames());

	private static IEnumerable<string?> ProgramRoots() => new[]
	{
		Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
		Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
		Environment.GetEnvironmentVariable("ProgramW6432"),
	};

	private static List<string> InstalledNames()
	{
		var names = new List<string>();
		foreach ((RegistryHive hive, RegistryView view) in new[] { (RegistryHive.LocalMachine, RegistryView.Registry64), (RegistryHive.LocalMachine, RegistryView.Registry32), (RegistryHive.CurrentUser, RegistryView.Default) })
		{
			try
			{
				using RegistryKey root = RegistryKey.OpenBaseKey(hive, view);
				using RegistryKey? uninstall = root.OpenSubKey(UninstallKey);
				if (uninstall is null) continue;
				foreach (string sub in uninstall.GetSubKeyNames())
				{
					try
					{
						using RegistryKey? entry = uninstall.OpenSubKey(sub);
						if (entry?.GetValue("DisplayName") is string name && name.Length is > 0 and < 200) names.Add(name);
					}
					catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or IOException) { }
				}
			}
			catch (Exception error) when (error is System.Security.SecurityException or UnauthorizedAccessException or IOException) { }
		}
		return names;
	}
}
