using GamingMode.Services;
using Playhub.Shared;

// Core 3.5.1 (docs/eternal/BACKUP.md): the agent's pure half of the whole-console backup's discovery, against Core's own
// emulator catalogue: which config files each emulator contributes, that every one is copied cleaned (never as is) and
// that a separate token file is never named; and which Steam account is the signed-in one.
static class ConsoleBackupDiscoveryTests
{
	internal static void Run(Action<bool, string> Check)
	{
		EmulatorDef pcsx2 = EmulatorCatalog.All.First(def => def.Id == "pcsx2");
		ConsoleEmulatorConfig config = ConsoleBackupDiscoveryPolicy.Config(pcsx2, "/emu/PCSX2-Qt/pcsx2-qtx64.exe");
		Check(config.Files.Contains("inis/PCSX2.ini") && config.SecretKeys.Contains("Token"), "console backup: PCSX2's config file is taken and its token key named");
		Check(config.Folder.Replace('\\', '/').EndsWith("PCSX2-Qt", StringComparison.Ordinal), "console backup: an emulator's folder is its exe's");
		EmulatorDef ppsspp = EmulatorCatalog.All.First(def => def.Id == "ppsspp");
		ConsoleEmulatorConfig psp = ConsoleBackupDiscoveryPolicy.Config(ppsspp, "/emu/PPSSPP/PPSSPPWindows64.exe");
		Check(!psp.Files.Any(file => file.Contains("retroachievements.dat", StringComparison.OrdinalIgnoreCase)) && psp.Files.Any(file => file.EndsWith("ppsspp.ini", StringComparison.Ordinal)),
			"console backup: PPSSPP's config is taken, its RetroAchievements token file never is");
		foreach (EmulatorDef def in EmulatorCatalog.All)
		{
			ConsoleEmulatorConfig each = ConsoleBackupDiscoveryPolicy.Config(def, "/emu/x/" + def.Exes[0]);
			var source = new ConsoleSource("emulator-" + def.Id, each.Folder, ConsoleSourceKind.EmulatorConfig, Files: each.Files, SecretKeys: each.SecretKeys);
			Check(each.Files.All(file => ConsoleBackup.Decide(source, file).Action is ConsoleFileAction.Sanitize or ConsoleFileAction.Skip),
				$"console backup: {def.Id}: every config file is copied cleaned or not at all");
			if (def.Ra is { } ra) Check(ra.Token.All(key => each.SecretKeys.Contains(key.Key)), $"console backup: {def.Id}: every RetroAchievements token key is removed from the copy");
		}
		Check(ConsoleBackupDiscoveryPolicy.AccountId(22202, Array.Empty<(string, bool)>()) == "22202", "console backup: the active user is the signed-in account");
		Check(ConsoleBackupDiscoveryPolicy.AccountId(0, new[] { ("76561197960287930", true), ("76561197960287931", false) }) == "22202", "console backup: with Steam signed out, the most recent account");
		Check(ConsoleBackupDiscoveryPolicy.AccountId(null, new[] { ("76561197960287931", false) }) == "22203", "console backup: a single account is the one");
		Check(ConsoleBackupDiscoveryPolicy.AccountId(null, new[] { ("1", false), ("2", false) }) is null, "console backup: no way to tell, no Steam sources");
	}
}
