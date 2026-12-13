using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Playhub.Shared;

namespace GamingMode.Services;

// Core 3.5.1 (docs/eternal/BACKUP.md): what the agent hands the whole-console backup, from what Core already knows. The
// pure half (linked into Source/ConsoleBackup.Tests): which config files of a catalogue emulator are backed up and which
// of their settings hold credentials, and which Steam account is the signed-in one. The Windows half (registry, process
// list, EmuDeck probes) is ConsoleBackupDiscovery.Windows.cs.
internal static class ConsoleBackupDiscoveryPolicy
{
	// The config files Core's catalogue names for an emulator (its settings checks, its RetroAchievements switches and
	// its hotkey writes), relative to the emulator's folder, and the setting names that hold a RetroAchievements token
	// (removed from the copy besides whatever the name rule finds). The token file some emulators keep on its own
	// (PPSSPP) is never named here, so it is never copied.
	internal static ConsoleEmulatorConfig Config(EmulatorDef def, string exe)
	{
		var files = new List<string>();
		void Add(string? file) { if (!string.IsNullOrWhiteSpace(file) && !files.Contains(file, StringComparer.OrdinalIgnoreCase)) files.Add(file); }
		foreach (SettingCheck check in def.Settings) Add(check.Where.File);
		if (def.Ra is { } ra)
		{
			Add(ra.Enabled.File);
			Add(ra.User.File);
			foreach (ConfigKey key in ra.Token) Add(key.File);
		}
		foreach (HotkeyWrite write in EmulatorCatalog.Hotkeys(def.Id).Writes) Add(write.Where.File);
		if (def.Ra?.TokenFile is { } tokenFile) files.RemoveAll(file => string.Equals(file, tokenFile, StringComparison.OrdinalIgnoreCase));
		var secretKeys = def.Ra?.Token.Select(key => key.Key).Distinct(StringComparer.OrdinalIgnoreCase).ToList() ?? new List<string>();
		string folder = Path.GetDirectoryName(exe.Replace('/', Path.DirectorySeparatorChar)) ?? "";
		return new ConsoleEmulatorConfig(def.Id, folder, files, secretKeys);
	}

	// The signed-in account: HKCU\Software\Valve\Steam\ActiveProcess "ActiveUser" while Steam runs and someone is signed
	// in, else the account loginusers.vdf marks as the most recent (Steam stopped, or the sign-in screen up). Null when
	// neither says.
	internal static string? AccountId(object? activeUser, IEnumerable<(string SteamId, bool MostRecent)> users)
	{
		string? active = activeUser switch { int value when value > 0 => value.ToString(System.Globalization.CultureInfo.InvariantCulture), long value when value is > 0 and <= uint.MaxValue => value.ToString(System.Globalization.CultureInfo.InvariantCulture), _ => null };
		if (ConsoleBackup.ValidAccountId(active)) return active;
		var list = users.ToList();
		(string SteamId, bool MostRecent)? recent = list.Where(user => user.MostRecent).Select(user => ((string, bool)?)user).FirstOrDefault()
			?? (list.Count == 1 ? list[0] : null);
		return recent is { } user2 ? ConsoleBackup.AccountId(user2.SteamId) : null;
	}
}
