using GamingMode.Services;

static class AntiCheatTests
{
	// A fake disk: folder -> entries (files and folders), subfolders derived.
	sealed class Disk
	{
		readonly Dictionary<string, List<string>> _entries = new(StringComparer.OrdinalIgnoreCase);
		readonly HashSet<string> _folders = new(StringComparer.OrdinalIgnoreCase);
		internal Disk Add(string path, bool folder = false)
		{
			string parent = WindowsPath.Parent(path)!;
			if (!_entries.TryGetValue(parent, out List<string>? list)) _entries[parent] = list = new();
			list.Add(WindowsPath.Leaf(path));
			if (folder) _folders.Add(path);
			if (WindowsPath.Parent(parent) is not null && !_folders.Contains(parent)) Add(parent, folder: true);
			return this;
		}
		internal IReadOnlyCollection<string>? List(string folder) => _entries.TryGetValue(folder, out List<string>? list) ? list.Distinct(StringComparer.OrdinalIgnoreCase).ToList() : Array.Empty<string>();
		internal IReadOnlyCollection<string>? Subfolders(string folder) => (List(folder) ?? Array.Empty<string>()).Where(name => _folders.Contains(WindowsPath.Combine(folder, name))).ToList();
	}

	const string Root = @"D:\SteamLibrary\steamapps\common\Game";

	internal static void Run(Action<bool, string> check)
	{
		AntiCheatSettings settings = AntiCheatSettings.Defaults;
		AntiCheatVerdict Check(Disk disk, string? exe, AntiCheatSettings? with = null) => OptiScalerPolicy.AntiCheat(with ?? settings, Root, exe, disk.List, disk.Subfolders);

		var clean = new Disk().Add(Root + @"\Game.exe").Add(Root + @"\Binaries\Win64\Game-Win64-Shipping.exe").Add(Root + @"\Content", folder: true);
		check(!Check(clean, Root + @"\Binaries\Win64\Game-Win64-Shipping.exe").Protected, "Anti-cheat: a game without markers may take OptiScaler");
		var eac = new Disk().Add(Root + @"\Game.exe").Add(Root + @"\EasyAntiCheat", folder: true);
		AntiCheatVerdict found = Check(eac, Root + @"\Game.exe");
		check(found.Protected && found.Reason.Contains("Easy Anti-Cheat"), "Anti-cheat: Easy Anti-Cheat in the install folder refuses");
		var be = new Disk().Add(Root + @"\bin\Game.exe").Add(Root + @"\bin\BEService_x64.exe");
		check(Check(be, Root + @"\bin\Game.exe").Reason.Contains("BattlEye"), "Anti-cheat: BattlEye next to the executable refuses");
		var deep = new Disk().Add(Root + @"\Game.exe").Add(Root + @"\Engine\Binaries\ThirdParty\EasyAntiCheat_EOS", folder: true);
		check(Check(deep, Root + @"\Game.exe").Protected, "Anti-cheat: a marker three levels down is found");
		var deepFile = new Disk().Add(Root + @"\Game.exe").Add(Root + @"\a\b\c\start_protected_game.exe");
		check(Check(deepFile, Root + @"\Game.exe").Protected, "Anti-cheat: a marker file at the walk's depth is found");
		check(Check(clean, Root + @"\Game.exe", settings with { ProtectedExecutables = new[] { "game.exe" } }).Reason.Contains("always protected"), "Anti-cheat: the user's always-protected list refuses");
		check(Check(clean, null, settings with { TreatEveryGameAsProtected = true }).Protected, "Anti-cheat: \"Treat every game as protected\" refuses every game");
		check(Check(eac, Root + @"\Game.exe", settings with { Enabled = false }).Protected, "Anti-cheat: the safe mode's off switch does not lift the refusal");
		check(OptiScalerPolicy.Refuse("install", false, false, true, found, "0.9.5", null) == "anti-cheat", "Anti-cheat: install refused whatever is confirmed");
		check(OptiScalerPolicy.Refuse("update", true, false, true, found, "0.9.6", "0.9.5") == "anti-cheat", "Anti-cheat: update refused too");
		check(OptiScalerPolicy.Refuse("restore", true, false, false, found, null, "0.9.5") is null, "Anti-cheat: restore is always allowed");
		check(OptiScalerPolicy.Refuse("install", false, false, false, AntiCheatVerdict.None, "0.9.5", null) == "confirm", "Install: the ban warning must be confirmed every time");
		check(OptiScalerPolicy.Refuse("install", false, true, true, AntiCheatVerdict.None, "0.9.5", null) == "close-the-game", "Install: never while the game runs");
		check(OptiScalerPolicy.Refuse("update", true, false, false, AntiCheatVerdict.None, "0.9.5", "0.9.5") == "current", "Update: nothing newer, nothing to do");
	}
}
