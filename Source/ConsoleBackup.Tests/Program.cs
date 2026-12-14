// Core 3.5.1 (Mark V) whole-console backup tests (Linux-runnable), docs/eternal/BACKUP.md: what is copied, cleaned or
// left out (credentials never leave the PC), the destination rules, the folder names and retention, the sources the
// agent hands in, the backup and verification on real temporary folders, restore (never deletes, a safety copy first,
// a cleaned settings file only where there is none, every write hashed), and the hand-off to the restore run.
using System.Text;
using Playhub.Shared;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

string work = Path.Combine(Path.GetTempPath(), "core-console-backup-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(work);
try
{
	Decisions();
	Cleaning();
	Destinations();
	NamesAndRetention();
	SourcesList();
	RestoreDecisions();
	FileSide(Path.Combine(work, "files"));
	Handoff(Path.Combine(work, "handoff"));
	Settings(Path.Combine(work, "settings"));
	ComponentUpdateTests.Run(Check, Path.Combine(work, "component"));
	WiringTests.Run(Check);
	FoundationsTests.Run(Check, Path.Combine(work, "foundations"));
}
finally { Directory.Delete(work, recursive: true); }
Console.WriteLine($"ALL PASS ({passed} checks)");
return 0;

static long? Plenty(string path) => null;

void Decisions()
{
	var core = new ConsoleSource("core-appdata-gamingmode", "/x", ConsoleSourceKind.Core, "appdata-gamingmode");
	var steam = new ConsoleSource("steam-user-config", "/x", ConsoleSourceKind.SteamUserConfig);
	var settings = new ConsoleSource("decky-settings", "/x", ConsoleSourceKind.DeckySettings);
	var data = new ConsoleSource("decky-data", "/x", ConsoleSourceKind.DeckyData);
	var emulator = new ConsoleSource("emulator-pcsx2", "/x", ConsoleSourceKind.EmulatorConfig, Files: new[] { "inis/PCSX2.ini", "inis/secrets.ini" });
	ConsoleFileAction A(ConsoleSource source, string path) => ConsoleBackup.Decide(source, path).Action;
	string? R(ConsoleSource source, string path) => ConsoleBackup.Decide(source, path).Reason;

	// Credentials, wherever they are.
	Check(R(core, "xbox-shell-token") == "secret", "the Xbox shell token is never copied");
	Check(R(core, "tv-pairing.json") == "secret" && R(data, "x/tv-pairing.json") == "secret", "the TV pairing file is never copied (not even sealed)");
	Check(R(core, "home-assistant-secret.json") == "secret" && R(core, "jarvis-secrets.json") == "secret", "Core's secret stores are never copied");
	Check(R(data, "eternal-collector/auth_token.txt") == "secret" && R(data, "Discord/discord-token") == "secret", "a file named like a token is never copied");
	Check(R(data, "keys/helper-signing.pem") == "secret" && R(data, "x/core-helper-signing-key.txt") == "secret" && R(data, "x/id.key") == "secret", "signing keys and key files are never copied");
	Check(R(steam, "Login Data") == "secret" && R(steam, "Cookies") == "secret" && R(data, "Local State") == "secret", "browser credential files are never copied");
	Check(R(data, "Discord/Local Storage/leveldb/000003.ldb") == "excluded-folder", "Discord's Local Storage is never copied");
	Check(R(data, "x/EBWebView/Default/Preferences") == "excluded-folder" && R(data, "x/User Data/Default/Bookmarks") == "excluded-folder", "browser profiles are never copied");
	Check(R(data, "x/IndexedDB/a") == "excluded-folder" && R(data, "x/Session Storage/a") == "excluded-folder", "IndexedDB and Session Storage are never copied");
	Check(R(emulator, "inis/secrets.ini") == "secret", "PCSX2's secrets.ini is never copied, even when listed");
	// Noise.
	Check(R(data, "x/cache/a.bin") == "excluded-folder" && R(data, "x/ArtCache/a.png") == "excluded-folder", "caches are left out");
	Check(R(data, "x/plugin.log") == "log" && R(data, "x/logs/today.txt") == "excluded-folder", "logs are left out");
	Check(R(data, "x/trailer.mp4") == "media", "video is left out");
	Check(R(data, "../escape") == "path" && R(data, "C:/x") == "path", "a path that leaves its root is refused");
	// Kinds.
	Check(R(core, "core-update-result.json") == "core-rule" && R(core, "diagnostics/a.json") == "core-rule", "Core sources keep the data backup's rules");
	Check(A(core, "config.json") == ConsoleFileAction.Copy, "Core's config is copied");
	Check(A(steam, "shortcuts.vdf") == ConsoleFileAction.Copy && A(steam, "grid/123p.png") == ConsoleFileAction.Copy, "shortcuts and their artwork are copied");
	Check(A(settings, "eternal-collector/settings.json") == ConsoleFileAction.Sanitize && A(settings, "loader.json") == ConsoleFileAction.Sanitize, "plugin settings are copied cleaned");
	Check(R(settings, "x/state.db") == "binary-settings", "a binary file among settings is left out");
	Check(A(data, "eternal-collector/romm.db") == ConsoleFileAction.Copy, "plugin data is copied");
	Check(A(emulator, "inis/PCSX2.ini") == ConsoleFileAction.Sanitize && R(emulator, "pcsx2-qt.exe") == "not-listed", "an emulator source copies only its config files, cleaned");
}

void Cleaning()
{
	string collector = """
	{
	  "romm_url": "https://romm.home",
	  "romm_api_token": "rmm_SECRET1",
	  "romm_api_token_id": 4,
	  "steamgriddb_api_key": "SGDB_SECRET2",
	  "ra_web_username": "vonn",
	  "ra_web_api_key": "RA_SECRET3",
	  "nested": { "password": "SECRET4", "keep": true },
	  "list": [ { "token": "SECRET5", "name": "a" } ]
	}
	""";
	byte[]? clean = ConsoleBackup.Sanitize(Encoding.UTF8.GetBytes(collector), "settings.json", null, out int removed);
	string text = clean is null ? "" : Encoding.UTF8.GetString(clean);
	Check(clean is not null && removed == 6, "The Collector's settings: six credential settings removed");
	Check(!text.Contains("SECRET", StringComparison.Ordinal) && !text.Contains("ra_web_api_key", StringComparison.Ordinal), "no credential value or the RA key setting survives");
	Check(text.Contains("romm.home", StringComparison.Ordinal) && text.Contains("vonn", StringComparison.Ordinal) && text.Contains("\"keep\"", StringComparison.Ordinal), "the other settings stay");
	byte[] plain = Encoding.UTF8.GetBytes("{\"theme\":\"dark\",\"volume\":3}");
	Check(ConsoleBackup.Sanitize(plain, "settings.json", null, out int none) is { } same && same.SequenceEqual(plain) && none == 0, "a file with nothing to remove is copied byte for byte");
	Check(ConsoleBackup.Sanitize(Encoding.UTF8.GetBytes("{ not json"), "settings.json", null, out _) is null, "a settings file that cannot be parsed is left out");
	Check(ConsoleBackup.Sanitize(new byte[] { 1, 0, 2 }, "a.ini", null, out _) is null, "binary text is left out");

	string ini = "\uFEFF[UI]\r\nTheme = dark\r\n[Achievements]\r\nEnabled = true\r\nUsername = vonn\r\nToken = PCSX2_SECRET\r\nLoginTimestamp = 1\r\n";
	byte[]? iniClean = ConsoleBackup.Sanitize(Encoding.UTF8.GetBytes(ini), "PCSX2.ini", new[] { "Token" }, out int iniRemoved);
	string iniText = iniClean is null ? "" : Encoding.UTF8.GetString(iniClean);
	Check(iniClean is not null && iniRemoved == 1 && !iniText.Contains("PCSX2_SECRET", StringComparison.Ordinal), "PCSX2's RetroAchievements token is removed");
	Check(iniText.Contains("Username = vonn\r\n", StringComparison.Ordinal) && iniText.Contains("Theme = dark", StringComparison.Ordinal), "the rest of the INI stays, CRLF kept");
	Check(iniClean![0] == 0xEF && iniClean[1] == 0xBB && iniClean[2] == 0xBF, "a UTF-8 BOM is kept");
	string cfg = "video_fullscreen = \"true\"\ncheevos_username = \"vonn\"\ncheevos_token = \"RA_TOKEN\"\ncheevos_password = \"PW\"\n";
	string cfgText = Encoding.UTF8.GetString(ConsoleBackup.Sanitize(Encoding.UTF8.GetBytes(cfg), "retroarch.cfg", null, out int cfgRemoved)!);
	Check(cfgRemoved == 2 && !cfgText.Contains("RA_TOKEN", StringComparison.Ordinal) && !cfgText.Contains("\"PW\"", StringComparison.Ordinal) && cfgText.Contains("video_fullscreen", StringComparison.Ordinal), "RetroArch's token and password lines are removed");
	string ps1 = "$emulationPath=\"D:\\Emulation\"\n$savesPath=\"D:\\Emulation\\saves\"\n";
	Check(ConsoleBackup.Sanitize(Encoding.UTF8.GetBytes(ps1), "settings.ps1", null, out int ps1Removed) is not null && ps1Removed == 0, "EmuDeck's settings.ps1 keeps its paths");
	Check(ConsoleBackup.IsSecretSetting("ApiToken") && ConsoleBackup.IsSecretSetting("ra_web_api_key") && ConsoleBackup.IsSecretSetting("Achievements.Token"), "credential setting names are recognised");
	Check(!ConsoleBackup.IsSecretSetting("author") && !ConsoleBackup.IsSecretSetting("username") && !ConsoleBackup.IsSecretSetting("romm_url"), "ordinary setting names are not");
	Check(ConsoleBackup.IsSecretSetting("Custom", new[] { "custom" }), "the catalogue's own token keys are removed too");
}

void Destinations()
{
	string[] sources = { @"C:\Users\v\AppData\Roaming\GamingMode", @"C:\Users\v\homebrew\settings" };
	Check(ConsoleBackup.CheckDestination(@"D:\Backups", sources) is null, "a local folder on another drive is accepted");
	Check(ConsoleBackup.CheckDestination(@"\\server\backups\core", sources) is null, "a network share is accepted");
	Check(ConsoleBackup.CheckDestination(@"E:", sources) is null && ConsoleBackup.NormalizeWindows("E:") == @"E:\", "a whole drive is accepted");
	Check(ConsoleBackup.CheckDestination("", sources) == "empty" && ConsoleBackup.CheckDestination(null, sources) == "empty", "an empty destination is refused");
	Check(ConsoleBackup.CheckDestination(@"Backups\Core", sources) == "not-absolute" && ConsoleBackup.CheckDestination("/mnt/x", sources) == "not-absolute", "a relative path is refused");
	Check(ConsoleBackup.CheckDestination(@"\\?\C:\x", sources) == "device-path" && ConsoleBackup.CheckDestination(@"\\.\PhysicalDrive0", sources) == "device-path", "device paths are refused");
	Check(ConsoleBackup.CheckDestination(@"D:\a|b", sources) == "bad-characters" && ConsoleBackup.CheckDestination(@"D:\a\..\b", sources) == "bad-characters", "bad characters and .. are refused");
	Check(ConsoleBackup.CheckDestination(@"C:\Users\v\homebrew\settings\backups", sources) == "inside-source", "a folder inside a source is refused");
	Check(ConsoleBackup.CheckDestination(@"C:\Users\v", sources) == "inside-source", "a folder holding a source is refused");
	Check(ConsoleBackup.CheckDestination("D:/Backups/Core/", sources) is null && ConsoleBackup.NormalizeWindows("D:/Backups//Core/") == @"D:\Backups\Core", "forward slashes are normalised");
	Check(ConsoleBackup.CheckDestination(@"D:\" + new string('a', 250), sources) == "too-long", "an overlong path is refused");
}

void NamesAndRetention()
{
	var now = new DateTimeOffset(2026, 12, 13, 21, 5, 9, TimeSpan.Zero);
	string name = ConsoleBackup.FolderName(now);
	Check(ConsoleBackup.ValidName(name) && name.EndsWith("-console", StringComparison.Ordinal), "a backup is named by its time");
	Check(!ConsoleBackup.ValidName("20261213-210509-update") && !ConsoleBackup.ValidName("../20261213-210509-console"), "other names are not backups");
	Check(ConsoleBackup.MachineName("LIVING ROOM PC!") == "LIVING-ROOM-PC" && ConsoleBackup.MachineName("") == "pc" && ConsoleBackup.MachineName("..") == "pc", "the PC's folder name is safe");
	Check(ConsoleBackup.MachineFolder(@"D:\B", "TV").Replace('\\', '/').EndsWith("Core/TV", StringComparison.Ordinal), "backups go under Core\\<PC>");
	string[] names = { "20261201-000000-console", "20261202-000000-console", "20261203-000000-console", "20261204-000000-console" };
	Check(ConsoleBackup.Expired(names, 2).SequenceEqual(new[] { "20261202-000000-console", "20261201-000000-console" }), "retention keeps the newest");
	Check(ConsoleBackup.Expired(names, 0).Count == 3, "at least one backup is always kept");
	Check(!ConsoleBackup.Expired(names, 1, new[] { "20261201-000000-console" }).Contains("20261201-000000-console"), "a protected backup is never removed");
	Check(ConsoleBackup.ClampKeep(99) == 30 && ConsoleBackup.ClampKeep(-1) == 1, "the retention count stays between 1 and 30");
}

void SourcesList()
{
	var emudeck = new Dictionary<string, string> { ["savesPath"] = @"D:\Emulation\saves", ["biosPath"] = @"D:\Emulation\bios" };
	var emulators = new[] { new ConsoleEmulatorConfig("pcsx2", @"C:\Users\v\AppData\Roaming\EmuDeck\Emulators\PCSX2", new[] { "inis/PCSX2.ini" }, new[] { "Token" }),
		new ConsoleEmulatorConfig("bad id!", @"C:\x", new[] { "a.ini" }, Array.Empty<string>()) };
	var list = ConsoleBackup.Sources(@"C:\Users\v\AppData\Roaming", @"C:\Users\v\AppData\Local", @"C:\Users\v", @"C:\Steam", "22202", emudeck, emulators);
	string[] keys = list.Select(source => source.Key).ToArray();
	Check(keys.Contains("core-appdata-playhub") && keys.Contains("core-localappdata-playhub") && keys.Contains("core-appdata-gamingmode"), "Core's data folders are sources");
	Check(keys.Contains("steam-user-config") && list.First(source => source.Key == "steam-user-config").Path.Replace('\\', '/').EndsWith("userdata/22202/config", StringComparison.Ordinal), "the signed-in user's Steam config is a source");
	Check(list.First(source => source.Key == "steam-controller-configs").Path.Replace('\\', '/').EndsWith("Steam Controller Configs/22202", StringComparison.Ordinal), "the user's Steam Input configs are a source");
	Check(keys.Contains("decky-settings") && keys.Contains("decky-data") && keys.Contains("emudeck-settings"), "Decky's settings and data and EmuDeck's settings are sources");
	Check(list.First(source => source.Key == "emudeck-saves").Path == @"D:\Emulation\saves", "EmuDeck's savesPath is a source");
	Check(keys.Contains("emulator-pcsx2") && !keys.Any(key => key.Contains("bad", StringComparison.Ordinal)), "located emulators are sources; a bad id is dropped");
	Check(!keys.Contains("core-plugin-settings"), "Core's own plugin settings ride with Decky's (cleaned)");
	var noSteam = ConsoleBackup.Sources("/a", "/l", "/u", @"C:\Steam", "0", null, null);
	Check(!noSteam.Any(source => source.Key.StartsWith("steam-", StringComparison.Ordinal)) && !noSteam.Any(source => source.Key == "emudeck-saves"), "no signed-in account: no Steam sources; no EmuDeck: no saves");
	Check(ConsoleBackup.AccountId("76561197960287930") == "22202" && ConsoleBackup.AccountId("123") is null && ConsoleBackup.AccountId("x") is null, "the account id comes from the SteamID64");
	Check(ConsoleBackup.Sources("/a", "/l", "/u", null, null, new Dictionary<string, string> { ["savesPath"] = "relative\\saves" }, null).All(source => source.Key != "emudeck-saves"), "a relative savesPath is ignored");
}

void RestoreDecisions()
{
	Check(ConsoleBackup.RestoreAction(true, true, null, "a") == ConsoleRestoreAction.KeepCurrent, "a cleaned settings file never replaces the current one");
	Check(ConsoleBackup.RestoreAction(true, false, null, "a") == ConsoleRestoreAction.Write, "a cleaned settings file is put back where there is none");
	Check(ConsoleBackup.RestoreAction(false, true, "A", "a") == ConsoleRestoreAction.Unchanged, "an identical file is left alone");
	Check(ConsoleBackup.RestoreAction(false, true, "b", "a") == ConsoleRestoreAction.Write && ConsoleBackup.RestoreAction(false, false, null, "a") == ConsoleRestoreAction.Write, "a changed or missing file is written");
}

void FileSide(string root)
{
	string home = Path.Combine(root, "pc");
	string appData = Path.Combine(home, "Roaming"), localAppData = Path.Combine(home, "Local"), profile = Path.Combine(home, "user"), steamRoot = Path.Combine(home, "Steam");
	void Put(string path, string text) { Directory.CreateDirectory(Path.GetDirectoryName(path)!); File.WriteAllText(path, text); }
	Put(Path.Combine(appData, "Playhub", "settings.json"), "{\"lang\":\"en\"}");
	Put(Path.Combine(appData, "GamingMode", "config.json"), "{\"gaming\":{}}");
	Put(Path.Combine(appData, "GamingMode", "xbox-shell-token"), "SHELL_SECRET");
	Put(Path.Combine(appData, "GamingMode", "tv-pairing.json"), "{\"key\":\"PAIRING_SECRET\"}");
	Put(Path.Combine(appData, "GamingMode", "core-update-result.json"), "{}");
	Put(Path.Combine(steamRoot, "userdata", "22202", "config", "shortcuts.vdf"), "shortcuts-v1");
	Put(Path.Combine(steamRoot, "userdata", "22202", "config", "grid", "123p.png"), "png");
	Put(Path.Combine(steamRoot, "steamapps", "common", "Steam Controller Configs", "22202", "config", "413090", "controller.vdf"), "layout");
	Put(Path.Combine(profile, "homebrew", "settings", "eternal-collector", "settings.json"), "{\"romm_url\":\"https://romm\",\"ra_web_api_key\":\"RA_SECRET\",\"romm_api_token\":\"ROMM_SECRET\"}");
	Put(Path.Combine(profile, "homebrew", "settings", "gaming-mode", "prefs.json"), "{\"look\":1}");
	Put(Path.Combine(profile, "homebrew", "data", "eternal-collector", "romm.db"), "database");
	Put(Path.Combine(profile, "homebrew", "data", "Discord", "Local Storage", "leveldb", "000003.ldb"), "DISCORD_SECRET");
	string saves = Path.Combine(home, "Emulation", "saves");
	Put(Path.Combine(saves, "pcsx2", "saves", "Mcd001.ps2"), "card-v1");
	Put(Path.Combine(saves, "retroarch", "saves", "zelda.srm"), "srm-v1");
	string pcsx2 = Path.Combine(appData, "EmuDeck", "Emulators", "PCSX2");
	Put(Path.Combine(pcsx2, "inis", "PCSX2.ini"), "[Achievements]\nUsername = vonn\nToken = PCSX2_SECRET\n");
	Put(Path.Combine(pcsx2, "pcsx2-qt.exe"), "MZ");
	Put(Path.Combine(appData, "EmuDeck", "settings.ps1"), "$savesPath=\"" + saves + "\"\n");

	var emudeck = new Dictionary<string, string> { ["savesPath"] = saves };
	var emulators = new[] { new ConsoleEmulatorConfig("pcsx2", pcsx2, new[] { "inis/PCSX2.ini", "inis/secrets.ini" }, new[] { "Token" }) };
	IReadOnlyList<ConsoleSource> sources = ConsoleBackup.Sources(appData, localAppData, profile, steamRoot, "22202", emudeck, emulators);
	string machine = Path.Combine(root, "share", "Core", "TV");
	var first = new DateTimeOffset(2026, 12, 13, 20, 0, 0, TimeSpan.Zero);
	var stages = new List<string>();
	ConsoleBackupResult made = ConsoleBackup.Create(machine, sources, first, keep: 3, coreVersion: "3.5.1", progress: step => stages.Add(step.Stage), freeBytes: Plenty);
	Check(made.Ok && made.Backup is not null, "a backup is made");
	string folder = made.Backup!.Folder;
	var all = Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories).ToList();
	string everything = string.Join("\n", all.Select(File.ReadAllText));
	foreach (string secret in new[] { "SHELL_SECRET", "PAIRING_SECRET", "RA_SECRET", "ROMM_SECRET", "PCSX2_SECRET", "DISCORD_SECRET" })
		Check(!everything.Contains(secret, StringComparison.Ordinal), $"the backup holds no {secret}");
	Check(!everything.Contains("ra_web_api_key", StringComparison.Ordinal), "the RA Web API key setting is not in the backup");
	Check(all.Any(path => path.EndsWith("shortcuts.vdf", StringComparison.Ordinal)) && all.Any(path => path.EndsWith("123p.png", StringComparison.Ordinal)), "shortcuts and artwork are in the backup");
	Check(all.Any(path => path.EndsWith("controller.vdf", StringComparison.Ordinal)), "Steam Input configs are in the backup");
	Check(all.Any(path => path.EndsWith("zelda.srm", StringComparison.Ordinal)) && all.Any(path => path.EndsWith("Mcd001.ps2", StringComparison.Ordinal)), "saves are in the backup");
	Check(all.Any(path => path.EndsWith("romm.db", StringComparison.Ordinal)) && all.Any(path => path.EndsWith("prefs.json", StringComparison.Ordinal)), "plugin data and settings are in the backup");
	Check(!all.Any(path => path.EndsWith(".exe", StringComparison.Ordinal)) && !all.Any(path => path.EndsWith("core-update-result.json", StringComparison.Ordinal)), "no emulator binary and no outcome file");
	Check(everything.Contains("https://romm", StringComparison.Ordinal) && everything.Contains("Username = vonn", StringComparison.Ordinal), "cleaned settings keep everything else");
	Check(made.Backup.Sanitized == 2 && made.Backup.CoreVersion == "3.5.1", "two cleaned files, the Core version recorded");
	Check(stages.Contains("copying") && stages.Contains("verifying"), "progress reports copying and verifying");
	Check(ConsoleBackup.Verify(machine, made.Backup.Name).Ok, "the backup verifies");
	Check(!Directory.EnumerateDirectories(machine).Any(path => Path.GetFileName(path).StartsWith(".incoming-", StringComparison.Ordinal)), "no staging folder is left behind");
	Check(ConsoleBackup.Create(machine, sources, first, 3, "3.5.1", freeBytes: Plenty).Code == "exists", "a backup is never overwritten");

	// Tampering is caught, then put right.
	string srm = Directory.EnumerateFiles(folder, "zelda.srm", SearchOption.AllDirectories).Single();
	File.WriteAllText(srm, "srm-XX");
	Check(ConsoleBackup.Verify(machine, made.Backup.Name).Code == "changed", "a changed file fails verification");
	ConsoleRestoreResult refused = ConsoleBackup.Restore(machine, made.Backup.Name, Map(sources), Path.Combine(root, "safety"), first.AddHours(1));
	Check(!refused.Ok && refused.Code == "damaged" && !Directory.Exists(Path.Combine(root, "safety")), "a damaged backup restores nothing");
	File.WriteAllText(srm, "srm-v1");

	// Refusals before anything is written.
	Check(ConsoleBackup.Create(machine, sources, first.AddMinutes(1), 3, "3.5.1", maxTotalBytes: 10, freeBytes: Plenty).Code == "too-large", "a backup larger than the limit is refused");
	Check(ConsoleBackup.Create(machine, sources, first.AddMinutes(2), 3, "3.5.1", freeBytes: _ => 1000).Code == "no-space", "a destination without room is refused");
	Check(ConsoleBackup.List(machine).Count == 1, "refusals leave nothing behind");

	// Retention: three kept, the newest always; leftovers of an interrupted copy go.
	Directory.CreateDirectory(Path.Combine(machine, ".incoming-leftover"));
	Directory.CreateDirectory(Path.Combine(machine, "20261201-000000-console"));
	for (int i = 1; i <= 3; i++) Check(ConsoleBackup.Create(machine, sources, first.AddDays(i), 3, "3.5.1", freeBytes: Plenty).Ok, $"backup {i + 1} is made");
	var listed = ConsoleBackup.List(machine);
	Check(listed.Count == 3 && listed[0].Name == ConsoleBackup.FolderName(first.AddDays(3)), "three backups are kept, newest first");
	Check(!Directory.Exists(Path.Combine(machine, ".incoming-leftover")) && !Directory.Exists(Path.Combine(machine, "20261201-000000-console")), "leftovers and incomplete folders are removed");
	string newest = listed[0].Name;

	// Restore: changed files come back, nothing is deleted, cleaned settings stay as they are now.
	string shortcuts = Path.Combine(steamRoot, "userdata", "22202", "config", "shortcuts.vdf");
	File.WriteAllText(shortcuts, "shortcuts-v2");
	File.Delete(Path.Combine(saves, "retroarch", "saves", "zelda.srm"));
	string newSave = Path.Combine(saves, "retroarch", "saves", "metroid.srm");
	File.WriteAllText(newSave, "new");
	string collector = Path.Combine(profile, "homebrew", "settings", "eternal-collector", "settings.json");
	File.WriteAllText(collector, "{\"romm_url\":\"https://romm\",\"ra_web_api_key\":\"NEW_KEY\"}");
	Directory.Delete(Path.Combine(profile, "homebrew", "settings", "gaming-mode"), recursive: true);
	var restoreStages = new List<string>();
	ConsoleRestoreResult restored = ConsoleBackup.Restore(machine, newest, Map(sources), Path.Combine(root, "safety"), first.AddDays(5), step => restoreStages.Add(step.Stage));
	Check(restored.Ok && restored.Code == "restored", "the restore succeeds");
	Check(File.ReadAllText(shortcuts) == "shortcuts-v1", "a changed file is put back");
	Check(File.ReadAllText(Path.Combine(saves, "retroarch", "saves", "zelda.srm")) == "srm-v1", "a deleted save comes back");
	Check(File.Exists(newSave) && File.ReadAllText(newSave) == "new", "a restore never deletes (a newer save stays)");
	Check(File.ReadAllText(collector).Contains("NEW_KEY", StringComparison.Ordinal), "a cleaned settings file never replaces the current one (the key the user entered stays)");
	Check(File.ReadAllText(Path.Combine(profile, "homebrew", "settings", "gaming-mode", "prefs.json")) == "{\"look\":1}", "a cleaned settings file that is missing now is put back");
	Check(File.ReadAllText(Path.Combine(appData, "GamingMode", "xbox-shell-token")) == "SHELL_SECRET", "secrets on the PC are never touched");
	Check(restored.Restored == 3 && restored.KeptCurrent >= 2 && restored.Unchanged > 0, "the counts say what happened");
	Check(restored.SafetyFolder is { } safety && File.ReadAllText(Directory.EnumerateFiles(safety, "shortcuts.vdf", SearchOption.AllDirectories).Single()) == "shortcuts-v2", "the replaced version is kept in the safety copy");
	Check(restoreStages.Contains("safety") && restoreStages.Contains("restoring") && restoreStages.Contains("checking"), "progress reports the safety copy, the writes and the final check");
	ConsoleRestoreResult again = ConsoleBackup.Restore(machine, newest, Map(sources), Path.Combine(root, "safety"), first.AddDays(6));
	Check(again.Ok && again.Restored == 0 && again.SafetyFolder is null, "restoring again changes nothing");
	var partial = Map(sources).Where(pair => pair.Key != "emudeck-saves").ToDictionary(pair => pair.Key, pair => pair.Value);
	Check(ConsoleBackup.Restore(machine, newest, partial, Path.Combine(root, "safety"), first.AddDays(7)).MissingSource == 2, "a source with no folder now is counted and left alone");
	Check(ConsoleBackup.Restore(machine, "../x", Map(sources), Path.Combine(root, "safety"), first).Code == "unknown-backup", "an unknown backup name is refused");
	Check(ConsoleBackup.SourceKeys(machine, newest).Contains("steam-user-config"), "a backup lists its sources");
	Check(ConsoleBackup.SafeJoin("/r", "../x") is null && ConsoleBackup.SafeJoin("/r", "/abs") is null && ConsoleBackup.SafeJoin("/r", "a/b") is not null, "manifest paths cannot leave their folder");
}

static Dictionary<string, string> Map(IEnumerable<ConsoleSource> sources) => sources.ToDictionary(source => source.Key, source => source.Path);

void Handoff(string folder)
{
	var now = new DateTimeOffset(2026, 12, 13, 22, 0, 0, TimeSpan.Zero);
	ConsoleRestoreHandoff.WriteRequest(folder, new ConsoleRestoreRequest("20261213-210509-console", @"D:\B\Core\TV", 42, new[] { "shell", "--boot" }, now));
	ConsoleRestoreRequest? request = ConsoleRestoreHandoff.TakeRequest(folder, now.AddMinutes(1));
	Check(request is not null && request.AgentArguments.SequenceEqual(new[] { "shell" }), "the request is read with the agent's entry and never --boot");
	Check(ConsoleRestoreHandoff.TakeRequest(folder, now.AddMinutes(1)) is null, "a request is acted on once");
	ConsoleRestoreHandoff.WriteRequest(folder, new ConsoleRestoreRequest("20261213-210509-console", @"D:\B", 42, new[] { "agent" }, now));
	Check(ConsoleRestoreHandoff.TakeRequest(folder, now.AddMinutes(10)) is null, "a stale request is not acted on");
	ConsoleRestoreHandoff.WriteRequest(folder, new ConsoleRestoreRequest("../evil", @"D:\B", 42, new[] { "agent" }, now));
	Check(ConsoleRestoreHandoff.TakeRequest(folder, now) is null, "a request with a bad name is not acted on");
	Check(ConsoleRestoreHandoff.RestartArguments(new[] { "--evil", "x" }).SequenceEqual(new[] { "agent" }), "only the agent's own entries are passed on");
	ConsoleRestoreHandoff.WriteResult(folder, new ConsoleRestoreRecord("20261213-210509-console", false, "whatever", now, 1, 2, 3, true));
	Check(ConsoleRestoreHandoff.ReadResult(folder, now.AddMinutes(1)) is { Code: "unexpected" }, "an unknown code is written as unexpected");
	Check(ConsoleRestoreHandoff.ReadResult(folder, now.AddHours(7)) is null, "an old result is not news");
}

void Settings(string folder)
{
	Check(ConsoleBackupSettings.Read(folder) is { Destination: null, Keep: ConsoleBackup.DefaultKeep, ComponentUpdates: false }, "no settings: no destination, five kept, component updates off");
	ConsoleBackupSettings.Write(folder, new ConsoleBackupSettings(@"\\server\b", 99, false));
	Check(ConsoleBackupSettings.Read(folder) is { Destination: @"\\server\b", Keep: 30 }, "settings are kept, the count clamped");
	File.WriteAllText(Path.Combine(folder, ConsoleBackupSettings.FileName), "{ broken");
	Check(ConsoleBackupSettings.Read(folder).Destination is null, "a broken settings file reads as no settings");
}
