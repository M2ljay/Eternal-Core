// Mark IV safety net tests (Linux-runnable), docs/eternal/SAFETY-NET.md: the rollback store (paths, versions, the
// setup's rollback flag and downgrade gate, keeping exactly one previous installer with its SHA-256, the offer and the
// check before it runs) and the data backup before a migration (what is copied and never copied, two kept, restore).
using System.Text.Json;
using Playhub.Shared;

int passed = 0;
void Check(bool condition, string name)
{
	if (!condition) throw new Exception("FAIL " + name);
	passed++;
	Console.WriteLine("PASS " + name);
}

string work = Path.Combine(Path.GetTempPath(), "core-safety-net-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(work);
try
{
	Rollback(Path.Combine(work, "rollback"));
	DataBackup(Path.Combine(work, "data"));
	InstallMove(Path.Combine(work, "move"));
	CoreUpdate(Path.Combine(work, "update"));
	Wiring();
}
finally { Directory.Delete(work, recursive: true); }
Console.WriteLine($"ALL PASS ({passed} checks)");
return 0;

// The drive's free space is not what these checks are about (the refusals pass their own).
static long? Plenty(string path) => null;

// A file shaped like Core's single-file setup: "MZ", a body, a zip payload and the [Int64 length]["PLHB"] footer.
static void FakeSetup(string path, int seed, int size = 200_000)
{
	var bytes = new byte[size];
	new Random(seed).NextBytes(bytes);
	bytes[0] = (byte)'M'; bytes[1] = (byte)'Z';
	BitConverter.GetBytes((long)50_000).CopyTo(bytes, size - 12);
	"PLHB"u8.ToArray().CopyTo(bytes, size - 4);
	Directory.CreateDirectory(Path.GetDirectoryName(path)!);
	File.WriteAllBytes(path, bytes);
}

void Rollback(string root)
{
	DateTimeOffset now = new(2026, 12, 3, 4, 29, 0, TimeSpan.FromHours(-5));
	// ---------- paths and versions ----------
	Check(CoreRollback.Root(@"C:\Users\V\AppData\Local".Replace('\\', Path.DirectorySeparatorChar)).EndsWith(Path.Combine("Playhub", "rollback")), "rollback: %LOCALAPPDATA%\\Playhub\\rollback");
	Check(CoreRollback.FolderFor(root, "v3.3.20") == Path.Combine(root, "3.3.20") && CoreRollback.FolderFor(root, "../3.3.20") is null && CoreRollback.FolderFor(root, "3.3") is null
		&& CoreRollback.FolderFor(root, "3.3.20-beta") is null && CoreRollback.FolderFor(root, null) is null, "rollback: one folder per plain X.Y.Z version; nothing else becomes a path");
	Check(CoreRollback.Compare("3.3.9", "3.3.10") < 0 && CoreRollback.Compare("3.4.0", "3.3.99") > 0 && CoreRollback.Compare("v3.3.20", "3.3.20") == 0 && CoreRollback.Compare("x", "3.3.20") is null,
		"rollback: versions compare as numbers (3.3.9 < 3.3.10), not text");
	Check(CoreRollback.LeadingVersion("3.3.20+2f60fb0") == "3.3.20" && CoreRollback.LeadingVersion("3.3.20.0") == "3.3.20" && CoreRollback.LeadingVersion("Core") is null,
		"rollback: the uninstaller's product version reads as X.Y.Z");
	// ---------- the setup's flag and gate ----------
	Check(CoreRollback.HasFlag(new[] { "--update", "--rollback" }, CoreRollback.RollbackFlag) && CoreRollback.HasFlag(new[] { "/ROLLBACK" }, CoreRollback.RollbackFlag)
		&& !CoreRollback.HasFlag(new[] { "--rollbackx", "--update" }, CoreRollback.RollbackFlag) && !CoreRollback.HasFlag(Array.Empty<string>(), CoreRollback.RollbackFlag),
		"rollback: --rollback or /rollback, nothing that only looks like it");
	Check(CoreRollback.RollbackArguments.Split(' ').SequenceEqual(new[] { "--update", "--rollback", "--unattended" }), "rollback: Core Repair and the TV run the kept setup with --update --rollback --unattended (no questions, explicit downgrade, no window)");
	Check(CoreRollback.Gate("3.3.21", "3.3.20", rollbackFlag: false) == CoreSetupGate.RefuseOlder, "gate: an older setup over a newer Core is refused without the flag");
	Check(CoreRollback.Gate("3.3.21", "3.3.20", rollbackFlag: true) == CoreSetupGate.Rollback, "gate: with --rollback it installs the older version");
	Check(CoreRollback.Gate("3.3.20", "3.3.21", false) == CoreSetupGate.Install && CoreRollback.Gate("3.3.20", "3.3.20", false) == CoreSetupGate.Install
		&& CoreRollback.Gate(null, "3.3.20", false) == CoreSetupGate.Install && CoreRollback.Gate("garbage", "3.3.20", false) == CoreSetupGate.Install
		&& CoreRollback.Gate("3.3.20", "3.3.21", true) == CoreSetupGate.Install, "gate: updates, repairs, fresh installs and unknown versions install as before");
	Check(CoreRollback.ShouldKeep("3.3.20", "3.3.21", false) && !CoreRollback.ShouldKeep("3.3.21", "3.3.21", false) && !CoreRollback.ShouldKeep("3.3.20", "3.3.21", true)
		&& !CoreRollback.ShouldKeep(null, "3.3.21", false) && !CoreRollback.ShouldKeep("3.3.22", "3.3.21", false),
		"keep: only on a real update (installed older than the setup), never during a rollback or a repair");

	// ---------- keeping one previous installer ----------
	string install = Path.Combine(root, "..", "install");
	string uninstaller = Path.Combine(install, "unins-playhub.exe");
	FakeSetup(uninstaller, 19);
	Check(CoreRollback.LooksLikeSetup(uninstaller), "store: the installed uninstaller is a whole Core setup (MZ and the PLHB payload footer)");
	CoreRollbackEntry? first = CoreRollback.Keep(root, uninstaller, "3.3.19", now.AddDays(-7), Plenty);
	Check(first is { Version: "3.3.19", Size: 200_000 } && File.Exists(Path.Combine(root, "3.3.19", CoreRollback.InstallerName)) && File.Exists(Path.Combine(root, "3.3.19", CoreRollback.ManifestName)),
		"store: 3.3.19 kept as rollback\\3.3.19\\Core-Setup.exe with rollback.json");
	string expected = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(File.ReadAllBytes(uninstaller))).ToLowerInvariant();
	Check(first!.Sha256 == expected, "store: the SHA-256 is the copied file's");
	FakeSetup(uninstaller, 20);
	Directory.CreateDirectory(Path.Combine(root, ".incoming-deadbeef"));
	CoreRollbackEntry? second = CoreRollback.Keep(root, uninstaller, "3.3.20", now, Plenty);
	Check(second is { Version: "3.3.20" } && Directory.EnumerateDirectories(root).Select(Path.GetFileName).SequenceEqual(new[] { "3.3.20" }),
		"store: one previous version is kept (3.3.19 and an interrupted copy are removed once 3.3.20 is whole)");
	CoreRollbackEntry? read = CoreRollback.Read(root);
	Check(read is not null && read.Version == "3.3.20" && read.Sha256 == second!.Sha256 && read.Size == second.Size && read.Installer == Path.Combine(root, "3.3.20", CoreRollback.InstallerName),
		"store: the entry reads back from its manifest");
	Check(CoreRollback.Offer(root, "3.3.21")?.Version == "3.3.20" && CoreRollback.Offer(root, "3.3.20") is null && CoreRollback.Offer(root, "3.3.19") is null,
		"offer: Core Repair offers it only while it is older than the running Core (not after going back to it)");
	Check(CoreRollback.Verify(read!), "verify: the untouched copy passes");
	byte[] tampered = File.ReadAllBytes(read!.Installer);
	tampered[1000] ^= 0xFF;
	File.WriteAllBytes(read.Installer, tampered);
	Check(!CoreRollback.Verify(read), "verify: one changed byte and it is refused (never run)");
	File.WriteAllBytes(read.Installer, File.ReadAllBytes(uninstaller));
	Check(CoreRollback.Verify(read), "verify: restored bytes pass again");

	// Refusals leave the store as it was.
	string notSetup = Path.Combine(install, "notes.exe");
	File.WriteAllBytes(notSetup, new byte[100_000]);
	Check(CoreRollback.Keep(root, notSetup, "3.3.21", now) is null && CoreRollback.Keep(root, uninstaller, "3.3", now) is null && CoreRollback.Keep(root, Path.Combine(install, "missing.exe"), "3.3.21", now) is null
		&& CoreRollback.Keep(root, uninstaller, "3.3.21", now, _ => CoreRollback.MinimumFreeAfterCopy) is null && CoreRollback.Read(root)?.Version == "3.3.20",
		"store: not a setup, not a version, missing, or a nearly full drive: nothing kept, the previous entry stays");
	// A damaged manifest is no entry.
	File.WriteAllText(Path.Combine(root, "3.3.20", CoreRollback.ManifestName), "{\"version\":\"3.3.19\"}");
	Check(CoreRollback.Read(root) is null, "store: a manifest that does not match its folder is ignored");
}

void DataBackup(string work)
{
	DateTimeOffset now = new(2026, 12, 3, 4, 29, 0, TimeSpan.FromHours(-5));
	// ---------- what is copied ----------
	foreach (string secret in new[] { "xbox-shell-token", "tv-pairing.json", "home-assistant-secret.json", "jarvis-secrets.json", "sub/My-Api-Token.txt", "certs/core.pem", "nexus.key", "credentials.json", "password.txt" })
		Check(!CoreDataBackup.Include("appdata-gamingmode", secret), $"data: never copies the secret {secret}");
	Check(CoreDataBackup.SecretNames.Contains(CoreSecretStore.FileName) && CoreDataBackup.SecretNames.Contains(JarvisSecretStore.FileName), "data: the secret stores' own file names are on the list");
	foreach (string skipped in new[] { "Cache/x.bin", "artwork-cache/a.png", "EBWebView/Default/Preferences", "logs/agent.log", "agent.log", "temp/a.json", "x.tmp" })
		Check(!CoreDataBackup.Include("appdata-playhub", skipped), $"data: skips {skipped}");
	foreach (string skipped in new[] { "downloads/updates/Core-Setup.exe", "rollback/3.3.20/Core-Setup.exe", "data-backups/20261203-042900-identity/manifest.json", "backups/SteamArtwork/1.png" })
		Check(!CoreDataBackup.Include("localappdata-playhub", skipped), $"data: skips Core's own copies: {skipped}");
	foreach (string kept in new[] { "settings.json", "config.json", "state.json", "icons/map.json", "core-health-alerts.json", "stream-settings.json", "CoreRepair/receipt.json" })
		Check(CoreDataBackup.Include("appdata-gamingmode", kept), $"data: copies {kept}");
	Check(!CoreDataBackup.Include("appdata-playhub", "../x.json") && !CoreDataBackup.Include("appdata-playhub", ""), "data: nothing outside its root");
	Check(CoreDataBackup.FolderName(now, "identity") == now.ToLocalTime().ToString("yyyyMMdd-HHmmss") + "-identity" && CoreDataBackup.FolderName(now, "Identity") is null
		&& CoreDataBackup.FolderName(now, "a b") is null && CoreDataBackup.FolderName(now, "") is null, "data: dated folder <yyyyMMdd-HHmmss>-<reason>, reason a short lowercase code");
	Check(CoreDataBackup.Expired(new[] { "20261201-000000-a", "20261203-000000-c", "20261202-000000-b", "notes" }, 2).SequenceEqual(new[] { "20261201-000000-a" }), "data: the newest two are kept");
	Check(CoreDataBackup.Expired(new[] { "20261201-000000-a", "20261203-000000-c", "20261202-000000-b" }, 2, new[] { "20261201-000000-a" }).Count == 0, "data: a protected backup is never pruned");
	CoreDataRestorePlan plan = CoreDataBackup.RestorePlan("appdata-gamingmode", new[] { "config.json", "new.json", "xbox-shell-token", "logs/agent.log" }, new[] { "config.json", "old.json" });
	Check(plan.Delete.SequenceEqual(new[] { "new.json" }) && plan.Copy.SequenceEqual(new[] { "config.json", "old.json" }), "data: restore deletes what came after, copies the backup back, never touches secrets or logs");

	// ---------- on disk ----------
	string appData = Path.Combine(work, "Roaming"), local = Path.Combine(work, "Local");
	IReadOnlyList<CoreDataRoot> roots = CoreDataBackup.Roots(appData, local);
	string backups = CoreDataBackup.BackupRoot(local);
	void Write(string path, string text) { Directory.CreateDirectory(Path.GetDirectoryName(path)!); File.WriteAllText(path, text); }
	string gm = Path.Combine(appData, "GamingMode"), ph = Path.Combine(appData, "Playhub"), lph = Path.Combine(local, "Playhub");
	Write(Path.Combine(gm, "config.json"), "{\"v\":1}");
	Write(Path.Combine(gm, "xbox-shell-token"), "SECRET-1");
	Write(Path.Combine(gm, "logs", "agent.log"), "log");
	Write(Path.Combine(gm, "icons", "map.json"), "{}");
	Write(Path.Combine(ph, "settings.json"), "{\"lang\":\"it\"}");
	Write(Path.Combine(lph, "downloads", "updates", "Core-Setup.exe"), "big");
	Write(Path.Combine(lph, "image-cache", "1.png"), "png");
	Write(Path.Combine(lph, "library.db"), "db");

	CoreDataBackupResult made = CoreDataBackup.Create(backups, roots, now, "identity", freeBytes: Plenty);
	Check(made is { Ok: true, Backup.Files: 4 } && Directory.Exists(made.Backup!.Folder), "data: a backup of the three roots (4 files)");
	string folder = made.Backup!.Folder;
	Check(File.ReadAllText(Path.Combine(folder, "appdata-gamingmode", "config.json")) == "{\"v\":1}" && File.Exists(Path.Combine(folder, "localappdata-playhub", "library.db"))
		&& !File.Exists(Path.Combine(folder, "appdata-gamingmode", "xbox-shell-token")) && !Directory.Exists(Path.Combine(folder, "appdata-gamingmode", "logs"))
		&& !Directory.Exists(Path.Combine(folder, "localappdata-playhub", "downloads")) && !Directory.Exists(Path.Combine(folder, "localappdata-playhub", "image-cache")),
		"data: settings and state copied; the token, logs, downloads and caches are not");
	Check(!Directory.EnumerateFiles(folder, "*", SearchOption.AllDirectories).Any(file => File.ReadAllText(file).Contains("SECRET-1")), "data: the secret's value is nowhere in the backup");
	using (JsonDocument manifest = JsonDocument.Parse(File.ReadAllText(Path.Combine(folder, CoreDataBackup.ManifestName))))
		Check(manifest.RootElement.GetProperty("complete").GetBoolean() && manifest.RootElement.GetProperty("reason").GetString() == "identity", "data: manifest.json marks it complete");
	Check(CoreDataBackup.Create(backups, roots, now.AddMinutes(1), "identity", maxBytes: 3) is { Ok: false, Code: "too-large" }
		&& CoreDataBackup.Create(backups, roots, now.AddMinutes(1), "identity", freeBytes: _ => 1) is { Ok: false, Code: "no-space" } && CoreDataBackup.List(backups).Count == 1,
		"data: too large or too little room: refused, nothing written");

	// The migration "moves" data: config changes, a file appears, one goes away, the secret is rotated.
	Write(Path.Combine(gm, "config.json"), "{\"v\":2}");
	Write(Path.Combine(gm, "migrated.json"), "{}");
	File.Delete(Path.Combine(gm, "icons", "map.json"));
	Write(Path.Combine(gm, "xbox-shell-token"), "SECRET-2");
	CoreDataRestoreResult restored = CoreDataBackup.Restore(backups, made.Backup.Name, roots, now.AddMinutes(5), freeBytes: Plenty);
	Check(restored is { Ok: true, Code: "restored" } && File.ReadAllText(Path.Combine(gm, "config.json")) == "{\"v\":1}" && File.Exists(Path.Combine(gm, "icons", "map.json"))
		&& !File.Exists(Path.Combine(gm, "migrated.json")), "restore: the roots are as they were before the migration");
	Check(File.ReadAllText(Path.Combine(gm, "xbox-shell-token")) == "SECRET-2" && File.Exists(Path.Combine(gm, "logs", "agent.log")) && File.Exists(Path.Combine(lph, "downloads", "updates", "Core-Setup.exe")),
		"restore: secrets, logs and downloads are left as they are");
	CoreDataBackupInfo safety = restored.SafetyBackup!;
	Check(safety.Reason == "before-restore" && File.ReadAllText(Path.Combine(safety.Folder, "appdata-gamingmode", "config.json")) == "{\"v\":2}", "restore: the state it replaced is backed up first (a restore can be undone)");
	Check(CoreDataBackup.List(backups).Select(info => info.Name).SequenceEqual(new[] { safety.Name, made.Backup.Name }), "restore: the backup restored from and the safety copy are both kept");
	Check(CoreDataBackup.Restore(backups, "../x", roots, now) is { Ok: false, Code: "unknown-backup" } && CoreDataBackup.Restore(backups, "20200101-000000-none", roots, now) is { Ok: false, Code: "unknown-backup" },
		"restore: only a complete backup by its exact name");
	Check(CoreDataBackup.Create(backups, roots, now.AddHours(1), "identity", freeBytes: Plenty).Ok && CoreDataBackup.Create(backups, roots, now.AddHours(2), "identity", freeBytes: Plenty).Ok && CoreDataBackup.List(backups).Count == 2
		&& CoreDataBackup.List(backups)[0].CreatedAt == now.AddHours(2), "data: the last two are kept");
	Directory.CreateDirectory(Path.Combine(backups, CoreDataBackup.IncomingPrefix + "x"));
	Check(CoreDataBackup.List(backups).Count == 2, "data: an interrupted copy is not a backup");
}

// Mark IV door: the folder move's decision (pure, Windows paths), its all-or-nothing execution (temporary folders, with a
// symbolic link standing in for the junction) and its record.
void InstallMove(string work)
{
	const string local = @"C:\Users\v\AppData\Local";
	const string legacy = @"C:\Users\v\AppData\Local\Programs\Playhub", core = @"C:\Users\v\AppData\Local\Programs\Eternal\Core";
	CoreInstallMoveFacts Facts(string? root = legacy) => new(Enabled: true, Rollback: false, LocalAppData: local, InstalledRoot: root,
		InstalledIsLink: false, TargetHasEntries: false, InstalledVersion: "3.4.0", KeptVersion: "3.4.0");
	bool Only(CoreInstallMovePlan plan, CoreInstallMoveBlocker blocker) => !plan.Move && plan.Blockers.SequenceEqual(new[] { blocker });

	CoreInstallMovePlan ready = CoreInstallMove.Plan(Facts());
	Check(ready.Move && ready.From == legacy && CoreInstallLocation.Normalize(ready.To) == core, "move: Programs\\Playhub moves to Programs\\Eternal\\Core when everything holds");
	Check(CoreInstallMove.Plan(Facts(@"c:\users\V\appdata\local\programs\PLAYHUB\")).Move, "move: the old folder is recognised as Windows would (case, trailing separator)");
	Check(CoreInstallMove.Plan(Facts(null)) is { From: null, Move: false } plain && plain.Blockers.Count == 0, "move: a fresh install has nothing to move");
	Check(CoreInstallMove.Plan(Facts(core)) is { From: null, Move: false }, "move: an install already in Core's folder has nothing to move");
	Check(Only(CoreInstallMove.Plan(Facts(@"D:\Games\Playhub")), CoreInstallMoveBlocker.CustomFolder) is false
		&& CoreInstallMove.Plan(Facts(@"D:\Games\Playhub")).Blockers.Contains(CoreInstallMoveBlocker.CustomFolder)
		&& CoreInstallMove.Plan(Facts(@"D:\Games\Playhub")).Blockers.Contains(CoreInstallMoveBlocker.OtherVolume), "move: a folder the user chose stays where it is");
	Check(Only(CoreInstallMove.Plan(Facts(@"C:\Users\v\AppData\Local\Programs\Playhub2")), CoreInstallMoveBlocker.CustomFolder), "move: a sibling that only starts like the old folder is not it");
	Check(Only(CoreInstallMove.Plan(Facts() with { Enabled = false }), CoreInstallMoveBlocker.Off), "move: off unless switched on or asked for with --move-install");
	Check(Only(CoreInstallMove.Plan(Facts() with { Rollback = true }), CoreInstallMoveBlocker.Rollback), "move: never during Core Repair's rollback");
	Check(Only(CoreInstallMove.Plan(Facts() with { InstalledIsLink = true }), CoreInstallMoveBlocker.AlreadyMoved), "move: an old folder that is already a link is not moved again");
	Check(Only(CoreInstallMove.Plan(Facts() with { TargetHasEntries = true }), CoreInstallMoveBlocker.TargetInUse), "move: never into a Core folder that already holds files");
	Check(Only(CoreInstallMove.Plan(Facts() with { KeptVersion = null }), CoreInstallMoveBlocker.NoRollbackCopy)
		&& Only(CoreInstallMove.Plan(Facts() with { KeptVersion = "3.4.1" }), CoreInstallMoveBlocker.NoRollbackCopy)
		&& Only(CoreInstallMove.Plan(Facts() with { KeptVersion = "x" }), CoreInstallMoveBlocker.NoRollbackCopy)
		&& Only(CoreInstallMove.Plan(Facts() with { InstalledVersion = null }), CoreInstallMoveBlocker.NoRollbackCopy),
		"move: never without a kept copy Core Repair would offer afterwards (none, unreadable, or newer than the installed Core)");
	Check(CoreInstallMove.Plan(Facts() with { KeptVersion = "3.3.20" }).Move, "move: a repair over 3.4.0 with 3.3.20 kept may move (Core Repair still goes back to 3.3.20)");
	Check(CoreInstallMove.MoveFlag == "--move-install" && CoreRollback.HasFlag(new[] { "--update", "/move-install" }, CoreInstallMove.MoveFlag), "move: --move-install or /move-install");

	// ---------- execution ----------
	static bool Symlink(string link, string target) { Directory.CreateSymbolicLink(link, target); return CoreInstallMove.IsForwardingLink(link, target); }
	string Install(string name)
	{
		string root = Path.Combine(work, name, "Programs", "Playhub");
		Directory.CreateDirectory(Path.Combine(root, "Assets"));
		File.WriteAllText(Path.Combine(root, "Playhub.exe"), "app");
		File.WriteAllText(Path.Combine(root, "Playhub.GameSession.exe"), "session");
		File.WriteAllText(Path.Combine(root, "Assets", "a.txt"), "asset");
		return root;
	}
	string To(string name) => Path.Combine(work, name, "Programs", "Eternal", "Core");

	string from = Install("ok"), to = To("ok");
	Check(CoreInstallMove.Execute(from, to, Symlink) == CoreInstallMoveOutcome.Moved && File.ReadAllText(Path.Combine(to, "Assets", "a.txt")) == "asset"
		&& CoreInstallMove.IsLink(from) && CoreInstallMove.IsForwardingLink(from, to), "move: the folder is in Core's place and the old path is a link to it");
	Check(File.ReadAllText(Path.Combine(from, "Playhub.GameSession.exe")) == "session", "move: an exact path into the old folder (a Steam shortcut) still reaches the file");
	Check(!CoreInstallMove.IsForwardingLink(to, from) && !CoreInstallMove.IsForwardingLink(from, Path.Combine(work, "ok")), "move: a link counts only for the folder it points at");
	Directory.Delete(from);
	Check(!Directory.Exists(from) && File.Exists(Path.Combine(to, "Playhub.exe")), "move: removing the link (as the uninstaller does) leaves the install untouched");

	from = Install("busy"); to = To("busy");
	Directory.CreateDirectory(to);
	File.WriteAllText(Path.Combine(to, "other.txt"), "someone else's");
	Check(CoreInstallMove.Execute(from, to, Symlink) == CoreInstallMoveOutcome.NotMoved && File.Exists(Path.Combine(from, "Playhub.exe")) && !CoreInstallMove.IsLink(from),
		"move: a target with files: nothing moves");

	from = Install("empty"); to = To("empty");
	Directory.CreateDirectory(to);
	Check(CoreInstallMove.Execute(from, to, Symlink) == CoreInstallMoveOutcome.Moved, "move: an empty Core folder (an interrupted earlier attempt) is fine");

	from = Install("nolink"); to = To("nolink");
	Check(CoreInstallMove.Execute(from, to, (_, _) => false) == CoreInstallMoveOutcome.NotMoved && File.Exists(Path.Combine(from, "Assets", "a.txt")) && !CoreInstallMove.IsLink(from)
		&& !File.Exists(Path.Combine(to, "Playhub.exe")), "move: no junction, no move: the rename is undone");
	Check(CoreInstallMove.Execute(from, to, (_, _) => throw new IOException("mklink failed")) == CoreInstallMoveOutcome.NotMoved && File.Exists(Path.Combine(from, "Playhub.exe")),
		"move: a junction that throws is undone the same way");
	Check(CoreInstallMove.Execute(Path.Combine(work, "missing"), To("missing"), Symlink) == CoreInstallMoveOutcome.NotMoved, "move: a rename that fails changes nothing");

	// ---------- the record ----------
	string records = Path.Combine(work, "record");
	Check(CoreInstallMove.ReadRecord(records) is null, "move record: none before a move");
	var record = new CoreInstallMoveRecord(legacy, core, "3.4.1", new DateTimeOffset(2026, 12, 3, 5, 0, 0, TimeSpan.Zero), CoreInstallMoveOutcome.Moved,
		new List<CoreInstallMoveChange> { new("run", "Core", "\"" + legacy + "\\Playhub.exe\" --tray", "\"" + core + "\\Playhub.exe\" --tray") });
	CoreInstallMove.WriteRecord(records, record);
	var read = CoreInstallMove.ReadRecord(records);
	Check(read is not null && read.From == legacy && read.To == core && read.Outcome == CoreInstallMoveOutcome.Moved && read.Changes.Single().Before!.Contains(legacy, StringComparison.Ordinal)
		&& File.ReadAllText(Path.Combine(records, CoreInstallMove.RecordName)).Contains("\"Moved\"", StringComparison.Ordinal), "move record: every change keeps its old value (readable JSON)");
	Check(CoreInstallMove.RecordFolder(@"C:\L".Replace('\\', Path.DirectorySeparatorChar)).EndsWith(Path.Combine("Playhub", "install-move"), StringComparison.Ordinal), "move record: %LOCALAPPDATA%\\Playhub\\install-move");
}

// The setup and the agent build only on Windows (CI); their use of the store is checked by its shape here.
void Wiring()
{
	string source = SourceRoot();
	string app = File.ReadAllText(Path.Combine(source, "PlayhubSetup", "App.xaml.cs"));
	string installer = File.ReadAllText(Path.Combine(source, "PlayhubSetup", "Installer.cs"));
	Check(app.Contains("CoreRollback.HasFlag(e.Args, CoreRollback.RollbackFlag)", StringComparison.Ordinal), "wiring: the setup reads --rollback");
	int gate = installer.IndexOf("CoreRollback.Gate(", StringComparison.Ordinal), keep = installer.IndexOf("KeepPreviousInstaller(", StringComparison.Ordinal),
		stop = installer.IndexOf("StopRunningPlayhub();", StringComparison.Ordinal), extract = installer.IndexOf("ExtractPayload(options.InstallDir", StringComparison.Ordinal);
	Check(gate > 0 && keep > gate && gate < stop && keep < extract, "wiring: the downgrade gate runs before anything is stopped, and the previous installer is kept before the payload replaces it");
	string host = File.ReadAllText(Path.Combine(source, "GamingModeAgent", "GamingMode.Services", "MarkIIIHost.Rollback.cs"));
	int verify = host.IndexOf("CoreRollback.Verify(", StringComparison.Ordinal), start = host.IndexOf("StartSetup(", StringComparison.Ordinal);
	Check(verify > 0 && start > verify && host.Contains("CoreRollback.RollbackArguments", StringComparison.Ordinal), "wiring: Core Repair checks the SHA-256 right before it runs the kept setup with --update --rollback --unattended");
	CoreUpdateWiring(source, app, installer);
	string csproj = File.ReadAllText(Path.Combine(source, "PlayhubSetup", "PlayhubSetup.csproj")) + File.ReadAllText(Path.Combine(source, "GamingModeAgent", "GamingMode.csproj"));
	Check(System.Text.RegularExpressions.Regex.Matches(csproj, "Shared/CoreRollback.cs").Count == 2, "wiring: the setup and the agent compile the same store");

	// Mark IV door: the folder move and the hidden pre-Mark IV uninstall key.
	int moveAt = installer.IndexOf("MoveLegacyInstall(options, installed)", StringComparison.Ordinal), agent = installer.IndexOf("StopRunningGamingModeForPayload(options.InstallDir);", StringComparison.Ordinal);
	Check(moveAt > keep && moveAt > stop && moveAt > agent && moveAt < extract, "wiring: the folder moves after Core is stopped and the rollback copy is kept, before the payload is written");
	Check(installer.Contains("CoreInstallMove.Execute(plan.From, plan.To, Playhub.Shared.CoreInstallMove.CreateJunction", StringComparison.Ordinal)
		&& installer.Contains("RetargetLegacyLaunchers(move)", StringComparison.Ordinal) && installer.Contains("WriteMoveRecord(move)", StringComparison.Ordinal),
		"wiring: the move leaves a junction, rewrites launchers and writes its record");
	Check(installer.Contains("WriteUninstallRegistry(LegacyUninstallKey, options.InstallDir, exePath, hidden: true)", StringComparison.Ordinal)
		&& installer.Contains("key.SetValue(\"SystemComponent\", 1, RegistryValueKind.DWord)", StringComparison.Ordinal)
		&& installer.Contains("key.DeleteValue(\"SystemComponent\"", StringComparison.Ordinal), "wiring: the Playhub key stays as a hidden copy with the real install folder; Core's key is always visible");
	int uninstall = installer.IndexOf("public static async Task UninstallAsync", StringComparison.Ordinal);
	Check(uninstall > 0 && installer.IndexOf("RemoveForwardingLink(installDir)", uninstall, StringComparison.Ordinal) > 0
		&& installer.IndexOf("DeleteSubKeyTree(LegacyUninstallKey", uninstall, StringComparison.Ordinal) > 0, "wiring: uninstall removes the forwarding junction and both keys");
	Check(app.Contains("CoreRollback.HasFlag(e.Args, CoreInstallMove.MoveFlag)", StringComparison.Ordinal) && csproj.Contains("Shared/CoreInstallMove.cs", StringComparison.Ordinal),
		"wiring: the setup reads --move-install and compiles the move");
}


// 3.4.3 (docs/eternal/UPDATES.md): Core updates itself from the TV. What may be installed, the check of the download,
// the setup's outcome file, and (wiring) that nothing in the path can open a window, a prompt or a console.
void CoreUpdate(string root)
{
	const string repo = "M2ljay/Eternal-Core";
	string url = "https://github.com/M2ljay/Eternal-Core/releases/download/v3.4.3/Core-Setup.exe";
	string digest = "sha256:" + new string('a', 64);
	Check(CoreUpdateFlow.UpdateArguments == "--update --unattended" && CoreRollback.HasFlag(CoreUpdateFlow.UpdateArguments.Split(' '), CoreUpdateFlow.UnattendedFlag),
		"update: the agent runs the setup with --update --unattended");
	Check(CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", url, 90_000_000, digest) is null, "update: a newer published release with a size and a SHA-256 installs from the TV");
	Check(CoreUpdateFlow.CanInstall(repo, "3.4.3", "3.4.3", url, 90_000_000, digest) == "not-newer" && CoreUpdateFlow.CanInstall(repo, "3.4.3", "3.4.2", url, 90_000_000, digest) == "not-newer"
		&& CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3-beta", url, 90_000_000, digest) == "not-newer", "update: never the same, an older or a prerelease version (the downgrade guard stays the setup's)");
	Check(CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", url, 90_000_000, null) == "no-digest" && CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", url, 90_000_000, "sha256:xyz") == "no-digest",
		"update: no SHA-256, no TV install (nobody watches the download)");
	Check(CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", url, 0, digest) == "size" && CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", url, 3L * 1024 * 1024 * 1024, digest) == "size",
		"update: the release's size is required and plausible");
	foreach (string bad in new[] { "http://github.com/M2ljay/Eternal-Core/releases/download/v3.4.3/Core-Setup.exe", "https://example.com/M2ljay/Eternal-Core/releases/download/v3.4.3/Core-Setup.exe",
		"https://github.com/Someone/Else/releases/download/v3.4.3/Core-Setup.exe", "https://github.com/M2ljay/Eternal-Core/releases/download/v3.4.3/Core-Setup.zip",
		"https://github.com/M2ljay/Eternal-Core/releases/download/v3.4.3/Core-Setup.exe?x=1", "https://github.com/M2ljay/Eternal-Core/releases/download/../../x/Core-Setup.exe" })
		Check(CoreUpdateFlow.CanInstall(repo, "3.4.2", "3.4.3", bad, 90_000_000, digest) == "no-installer", "update: refused URL " + bad);
	Check(CoreUpdateFlow.Digest("sha256:" + new string('A', 64)) == new string('a', 64) && CoreUpdateFlow.Digest(new string('b', 64)) == new string('b', 64) && CoreUpdateFlow.Digest("sha1:abc") is null,
		"update: GitHub's asset digest read as lower-case hex");

	// The download right before it runs.
	string setup = Path.Combine(root, "Core-Setup.exe");
	FakeSetup(setup, 7, 1_200_000);
	long size = new FileInfo(setup).Length;
	string sha;
	using (FileStream stream = File.OpenRead(setup)) sha = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(stream)).ToLowerInvariant();
	Check(CoreUpdateFlow.Verify(setup, size, "sha256:" + sha) is null, "update: the right file passes (size, SHA-256, Core's setup shape)");
	Check(CoreUpdateFlow.Verify(setup, size + 1, sha) == "size", "update: a different size is refused");
	Check(CoreUpdateFlow.Verify(setup, size, new string('0', 64)) == "sha256", "update: a different SHA-256 is refused");
	Check(CoreUpdateFlow.Verify(setup, size, null) == "no-digest", "update: no SHA-256, not run");
	string notSetup = Path.Combine(root, "other.exe");
	File.WriteAllBytes(notSetup, new byte[size]);
	Check(CoreUpdateFlow.Verify(notSetup, size, sha) == "not-setup", "update: a file that is not Core's setup is refused");
	Check(CoreUpdateFlow.Verify(Path.Combine(root, "missing.exe"), size, sha) == "size", "update: a missing file is refused");

	// The setup's outcome.
	string config = Path.Combine(root, "GamingMode");
	DateTimeOffset at = new(2026, 12, 3, 22, 0, 0, TimeSpan.Zero);
	Check(CoreUpdateFlow.Read(config) is null, "result: none before an update");
	CoreUpdateFlow.Write(config, new CoreUpdateResult("3.4.3", "3.4.2", true, "ignored", at));
	var ok = CoreUpdateFlow.Read(config);
	Check(ok is not null && ok.Ok && ok.Version == "3.4.3" && ok.From == "3.4.2" && ok.Error is null && !ok.Rollback, "result: a success is read back (no error on a success)");
	Check(CoreUpdateFlow.Fresh(ok!, "3.4.3", at.AddMinutes(3)) && !CoreUpdateFlow.Fresh(ok!, "3.4.2", at.AddMinutes(3)) && !CoreUpdateFlow.Fresh(ok!, "3.4.3", at.AddHours(7)),
		"result: a success is news only while it is the running version, for six hours");
	CoreUpdateFlow.Write(config, new CoreUpdateResult("3.4.3", "3.4.2", false, "C:\\secret path\\boom", at));
	var failed = CoreUpdateFlow.Read(config);
	Check(failed is not null && !failed.Ok && failed.Error == "unexpected" && CoreUpdateFlow.Fresh(failed, "3.4.2", at.AddMinutes(1)), "result: a failure keeps only a known code (never raw text)");
	CoreUpdateFlow.Write(config, new CoreUpdateResult("3.4.2", "3.4.3", true, null, at, Rollback: true));
	Check(CoreUpdateFlow.Read(config)!.Rollback, "result: a rollback says so");
	File.WriteAllText(CoreUpdateFlow.ResultPath(config), "{ not json");
	Check(CoreUpdateFlow.Read(config) is null, "result: a damaged file is no outcome");
	Check(!Directory.GetFiles(config).Any(file => file.EndsWith(".tmp", StringComparison.Ordinal)), "result: written through a staging file, none left behind");
	Check(CoreUpdateFlow.ErrorCode(new IOException("x")) == "files-in-use" && CoreUpdateFlow.ErrorCode(new UnauthorizedAccessException()) == "access-denied"
		&& CoreUpdateFlow.ErrorCode(new InvalidDataException()) == "package" && CoreUpdateFlow.ErrorCode(new Exception()) == "unexpected", "result: the setup's failures as codes");
}

// The update path never needs the desktop: the setup has a no-window mode that writes its outcome and starts the agent
// again; the agent starts setups with no window and no shell; the controller driver never asks for elevation then.
void CoreUpdateWiring(string source, string app, string installer)
{
	int unattended = app.IndexOf("CoreUpdateFlow.UnattendedFlag", StringComparison.Ordinal), window = app.IndexOf("new MainWindow(", StringComparison.Ordinal);
	Check(unattended > 0 && window > unattended && app.Contains("RunUnattendedUpdate(rollback, moveInstall);\r\n            return;", StringComparison.Ordinal),
		"wiring: --update --unattended returns before any window is created");
	int run = app.IndexOf("private async void RunUnattendedUpdate", StringComparison.Ordinal);
	string body = app[run..app.IndexOf("private async void RunSilentUninstall", StringComparison.Ordinal)];
	Check(body.Contains("Unattended: true", StringComparison.Ordinal) && body.Contains("CoreUpdateFlow.Write(", StringComparison.Ordinal)
		&& body.Contains("Installer.EnsureGamingModeAgentRunning();", StringComparison.Ordinal) && !body.Contains("MessageBox", StringComparison.Ordinal)
		&& !body.Contains(".Show(", StringComparison.Ordinal) && !body.Contains("LaunchApp", StringComparison.Ordinal),
		"wiring: the unattended run writes its outcome, starts the agent again, and never shows anything or launches the desktop app");
	Check(installer.Contains("allowElevation: !options.Unattended", StringComparison.Ordinal), "wiring: no permission prompt for the controller driver during an unattended update");
	string driver = File.ReadAllText(Path.Combine(source, "PlayhubSetup", "ControllerDriverDependency.cs"));
	int refuse = driver.IndexOf("if (!allowElevation) return", StringComparison.Ordinal), runas = driver.IndexOf("Verb = \"runas\"", StringComparison.Ordinal);
	Check(refuse > 0 && runas > refuse, "wiring: the driver's elevated install is skipped before it can start");
	int ensure = installer.IndexOf("internal static void EnsureGamingModeAgentRunning()", StringComparison.Ordinal);
	string ensureBody = installer[ensure..installer.IndexOf("private static void RemoveUWPHook()", StringComparison.Ordinal)];
	Check(ensureBody.Contains("UseShellExecute = false", StringComparison.Ordinal) && ensureBody.Contains("CreateNoWindow = true", StringComparison.Ordinal),
		"wiring: the agent is started again hidden");
	string update = File.ReadAllText(Path.Combine(source, "GamingModeAgent", "GamingMode.Services", "MarkIIIHost.CoreUpdate.cs"));
	int start = update.IndexOf("private bool StartSetup(", StringComparison.Ordinal);
	string startBody = update[start..update.IndexOf("private void LegacySetupWatcher(", StringComparison.Ordinal)];
	Check(startBody.Contains("UseShellExecute = false", StringComparison.Ordinal) && startBody.Contains("CreateNoWindow = true", StringComparison.Ordinal)
		&& !update.Contains("UseShellExecute = true", StringComparison.Ordinal) && !update.Contains("runas", StringComparison.Ordinal), "wiring: the agent starts setups with no shell, no window and no elevation");
	int game = update.IndexOf("if (GameRunning()) return Results.Json(new { ok = false, error = \"game-running\" });", StringComparison.Ordinal),
		download = update.IndexOf("Task.Run(() => InstallCoreUpdateAsync(info))", StringComparison.Ordinal);
	Check(game > 0 && download > game && update.Contains("CoreUpdateFlow.Verify(path, info.DownloadSize, info.Sha256Digest)", StringComparison.Ordinal)
		&& update.Contains("CoreUpdateFlow.UpdateArguments", StringComparison.Ordinal), "wiring: never during a game; size and SHA-256 checked again before the unattended setup runs");
	Check(update.Contains("-WindowStyle Hidden", StringComparison.Ordinal) && update.Contains("ShowWindow($h, 0)", StringComparison.Ordinal),
		"wiring: an older kept setup's window is moved off screen, hidden and closed");
	string csproj = File.ReadAllText(Path.Combine(source, "PlayhubSetup", "PlayhubSetup.csproj")) + File.ReadAllText(Path.Combine(source, "GamingModeAgent", "GamingMode.csproj"));
	Check(System.Text.RegularExpressions.Regex.Matches(csproj, "Shared/CoreUpdateFlow.cs").Count == 2, "wiring: the setup and the agent compile the same update flow");
	Check(File.ReadAllText(Path.Combine(source, "GamingModeAgent", "GamingMode.Services", "MarkIIIHost.cs")).Contains("MapCoreUpdate(app);", StringComparison.Ordinal), "wiring: the agent maps /core/update");
}

static string SourceRoot()
{
	for (DirectoryInfo? folder = new(AppContext.BaseDirectory); folder is not null; folder = folder.Parent)
		if (Directory.Exists(Path.Combine(folder.FullName, "PlayhubSetup")) && Directory.Exists(Path.Combine(folder.FullName, "Shared"))) return folder.FullName;
	throw new DirectoryNotFoundException("Source/ not found");
}
