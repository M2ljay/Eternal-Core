using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): a dated copy of Core's user data before every Core update and before
// any migration that moves data, and the way back. The setup takes one before it installs over an older Core
// (Installer.BackUpDataBeforeUpdate, reason "update"); a migration takes its own and refuses to run without a fresh,
// verified one (CoreSafetyGate). Restore is offered together with the rollback (Core Dashboard > Updates, Core Repair).
//
// What is copied: %APPDATA%\Playhub, %LOCALAPPDATA%\Playhub, %APPDATA%\GamingMode (the agent's settings and state) and
// %USERPROFILE%\homebrew\settings\gaming-mode (the settings of Core's own Big Picture plugin), without caches, temporary
// files, logs, video and audio, files larger than MaxFileBytes, Core's own copies and downloads, and Core's outcome
// files (the update, check and restore results describe Core itself, not the user's data). Secrets are never copied
// (the shell token, the Home Assistant and Jarvis secrets, anything named like a token, secret, credential, password or
// key file), with one exception: the TV pairing file is copied byte for byte as it is on disk, only when its key is a
// DPAPI blob (SealedPairing), so it stays encrypted for this Windows user; nothing here ever decrypts it. A restore puts
// it back only when it is missing, so a newer pairing always wins.
//
// Where: %LOCALAPPDATA%\Playhub\data-backups\<yyyyMMdd-HHmmss>-<reason>\<root key>\..., with manifest.json (schema 2:
// every file's size and SHA-256, the Core version the data belongs to, what was skipped and why) written last. A backup
// appears under its final name only once complete and verified (staged in .incoming-<id>, every copy hashed again, then
// renamed). Three are kept; pruning never removes the backup just made, one being restored from, or the last complete one.
// Pure: Include, FolderName, Expired, RestorePlan, SealedPairing. The file side is tested on Linux with temporary folders.
internal sealed record CoreDataRoot(string Key, string Path);

internal sealed record CoreDataBackupInfo(string Name, string Folder, string Reason, DateTimeOffset CreatedAt, long Files, long Bytes,
	string? CoreVersion = null, bool Hashed = false);

internal sealed record CoreDataBackupResult(bool Ok, string Code, CoreDataBackupInfo? Backup = null, string? Detail = null);

internal sealed record CoreDataRestorePlan(IReadOnlyList<string> Delete, IReadOnlyList<string> Copy);

internal sealed record CoreDataRestoreResult(bool Ok, string Code, CoreDataBackupInfo? SafetyBackup = null, string? Detail = null);

internal sealed record CoreDataVerifyResult(bool Ok, string Code, string? Detail = null);

// What a restore did, for the Updates page after Core comes back (core-data-restore-result.json).
internal sealed record CoreDataRestoreRecord(string Name, bool Ok, string Code, DateTimeOffset At, string? SafetyBackup, bool Rollback);

internal static class CoreDataBackup
{
	internal const int Keep = 3;
	internal const int ManifestSchema = 2;
	internal const string BackupFolderName = "data-backups";
	internal const string ManifestName = "manifest.json";
	internal const string IncomingPrefix = ".incoming-";
	internal const string RestoreResultName = "core-data-restore-result.json";
	internal const string PairingFileName = "tv-pairing.json";
	// The settings folder of Core's own Big Picture plugin (homebrew\settings\<plugin folder>).
	internal const string PluginSettingsFolder = "gaming-mode";
	// Settings and small state only: anything this large means an exclusion is missing, and the backup is refused.
	internal const long DefaultMaxBytes = 1L * 1024 * 1024 * 1024;
	// A single file larger than this is media or a database Core can rebuild: skipped (named in the manifest).
	internal const long MaxFileBytes = 64L * 1024 * 1024;
	internal const long MinimumFreeAfterCopy = 2L * 1024 * 1024 * 1024;

	// Secret file names Core writes (Shared/CoreSecretStore.cs, Shared/JarvisSecretStore.cs, the Xbox shell broker);
	// SafetyNet.Tests checks the store constants against this list. Never copied, never touched by a restore.
	internal static readonly string[] SecretNames = { "xbox-shell-token", "home-assistant-secret.json", "jarvis-secrets.json" };
	// Core's outcome files: they describe Core (what the last update, check or restore did), so a restore must not put
	// back an older answer. Top level of %APPDATA%\GamingMode.
	internal static readonly string[] CoreStateNames = { "core-update-result.json", CoreSafetyGate.SmokeFileName, RestoreResultName };
	private static readonly Regex SecretLike = new(@"(token|secret|credential|password|passwd|apikey|api-key|api_key)|\.(key|pfx|p12|pem)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex Media = new(@"\.(mp4|m4v|webm|mkv|mov|avi|wmv|mp3|m4a|flac|wav|ogg|opus|aac)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex Reason = new("^[a-z0-9][a-z0-9-]{0,39}$", RegexOptions.CultureInvariant);
	private static readonly Regex BackupName = new(@"^(\d{8}-\d{6})-([a-z0-9][a-z0-9-]{0,39})$", RegexOptions.CultureInvariant);
	private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
	private static readonly Regex Version3 = new(@"^\d{1,5}\.\d{1,5}\.\d{1,5}$", RegexOptions.CultureInvariant);

	// Folder names skipped at any depth (case-insensitive), and any folder whose name contains "cache".
	private static readonly HashSet<string> SkippedFolders = new(StringComparer.OrdinalIgnoreCase)
	{
		"temp", "tmp", "logs", "log", "crashpad", "crashdumps", "ebwebview", "webview2", "gpucache", "dawncache",
	};

	// Top-level folders of a root that are Core's own copies, downloads or media, never user state worth restoring.
	private static readonly Dictionary<string, string[]> SkippedTopLevel = new(StringComparer.Ordinal)
	{
		["appdata-playhub"] = new[] { "backups" },
		["localappdata-playhub"] = new[] { "backups", "downloads", CoreRollback.FolderName, BackupFolderName, "install-move" },
		["appdata-gamingmode"] = new[] { "diagnostics" },
	};

	// ---------- paths ----------

	internal static IReadOnlyList<CoreDataRoot> Roots(string appData, string localAppData, string? userProfile = null)
	{
		var roots = new List<CoreDataRoot>
		{
			new("appdata-playhub", Path.Combine(appData, "Playhub")),
			new("localappdata-playhub", Path.Combine(localAppData, "Playhub")),
			new("appdata-gamingmode", Path.Combine(appData, "GamingMode")),
		};
		if (!string.IsNullOrEmpty(userProfile)) roots.Add(new("plugin-settings", Path.Combine(userProfile, "homebrew", "settings", PluginSettingsFolder)));
		return roots;
	}

	// The roots on this PC (the setup and the agent run as the user).
	internal static IReadOnlyList<CoreDataRoot> UserRoots() => Roots(
		Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
		Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
		Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));

	internal static string BackupRoot(string localAppData) => Path.Combine(localAppData, "Playhub", BackupFolderName);

	internal static string UserBackupRoot() => BackupRoot(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData));

	// "20261203-042900-identity"; null for a reason that is not a short lowercase code.
	internal static string? FolderName(DateTimeOffset now, string reason) =>
		Reason.IsMatch(reason) ? now.ToLocalTime().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture) + "-" + reason : null;

	internal static bool ValidName(string? name) => name is not null && BackupName.IsMatch(name);

	// ---------- what is copied ----------

	// `relative` uses either separator. False for secrets, caches, temporary files, logs, media and Core's own copies and
	// outcome files. The TV pairing file (top level of %APPDATA%\GamingMode) is included here; Create copies it only when
	// SealedPairing holds for its bytes.
	internal static bool Include(string rootKey, string relative)
	{
		string[] parts = relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
		if (parts.Length == 0 || parts.Any(part => part is "." or "..")) return false;
		if (SkippedTopLevel.TryGetValue(rootKey, out string[]? top) && top.Contains(parts[0], StringComparer.OrdinalIgnoreCase)) return false;
		for (int i = 0; i < parts.Length - 1; i++)
			if (SkippedFolders.Contains(parts[i]) || parts[i].Contains("cache", StringComparison.OrdinalIgnoreCase)) return false;
		string name = parts[^1];
		if (IsPairing(rootKey, relative)) return true;
		if (rootKey == "appdata-gamingmode" && parts.Length == 1 && CoreStateNames.Contains(name, StringComparer.OrdinalIgnoreCase)) return false;
		if (SecretNames.Contains(name, StringComparer.OrdinalIgnoreCase) || name.Equals(PairingFileName, StringComparison.OrdinalIgnoreCase) || SecretLike.IsMatch(name)) return false;
		if (name.EndsWith(".log", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase) || Media.IsMatch(name)) return false;
		return true;
	}

	// The TV pairing file in its one place: %APPDATA%\GamingMode\tv-pairing.json.
	internal static bool IsPairing(string rootKey, string relative)
	{
		string[] parts = relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
		return rootKey == "appdata-gamingmode" && parts.Length == 1 && parts[0].Equals(PairingFileName, StringComparison.OrdinalIgnoreCase);
	}

	// The pairing file as DpapiTvPairingStore writes it: {"key": base64 of a DPAPI blob, "certificate": ...}. A DPAPI blob
	// starts with its version (1) and the provider GUID df9d8cd0-1501-11d1-8c7a-00c04fc297eb. Anything else (a plain key,
	// a file another tool wrote) is never copied. Only the shape is read: the key is never decrypted.
	private static readonly byte[] DpapiHeader = { 0x01, 0x00, 0x00, 0x00, 0xD0, 0x8C, 0x9D, 0xDF, 0x01, 0x15, 0xD1, 0x11, 0x8C, 0x7A, 0x00, 0xC0, 0x4F, 0xC2, 0x97, 0xEB };

	internal static bool SealedPairing(byte[] bytes)
	{
		try
		{
			if (bytes.Length is 0 or > 64 * 1024) return false;
			using JsonDocument document = JsonDocument.Parse(bytes);
			if (document.RootElement.ValueKind != JsonValueKind.Object || !document.RootElement.TryGetProperty("key", out JsonElement key) || key.ValueKind != JsonValueKind.String)
				return false;
			byte[] blob = Convert.FromBase64String(key.GetString() ?? "");
			return blob.Length > DpapiHeader.Length + 16 && blob.AsSpan(0, DpapiHeader.Length).SequenceEqual(DpapiHeader);
		}
		catch (Exception error) when (error is JsonException or FormatException) { return false; }
	}

	// ---------- retention ----------

	// The backups to delete so that `keep` remain (newest by name, which starts with the time); `protect` is never deleted.
	internal static IReadOnlyList<string> Expired(IEnumerable<string> names, int keep, IEnumerable<string>? protect = null)
	{
		var kept = new HashSet<string>(protect ?? Array.Empty<string>(), StringComparer.Ordinal);
		return names.Where(name => BackupName.IsMatch(name)).OrderByDescending(name => name, StringComparer.Ordinal)
			.Skip(Math.Max(1, keep)).Where(name => !kept.Contains(name)).ToList();
	}

	// ---------- restore ----------

	// What makes a root match its backup: delete the included files the backup does not have, copy every backed-up file.
	// Excluded paths (secrets, caches, logs) are never in either list, so they stay as they are. The TV pairing file is
	// never deleted, and copied back only when there is none now (a pairing made after the backup is the current one).
	internal static CoreDataRestorePlan RestorePlan(string rootKey, IEnumerable<string> current, IEnumerable<string> backedUp)
	{
		var now = new HashSet<string>(current.Select(Clean), StringComparer.OrdinalIgnoreCase);
		var backup = new HashSet<string>(backedUp.Select(Clean).Where(path => Include(rootKey, path)), StringComparer.OrdinalIgnoreCase);
		var delete = now.Where(path => Include(rootKey, path) && !IsPairing(rootKey, path) && !backup.Contains(path)).OrderBy(path => path, StringComparer.OrdinalIgnoreCase).ToList();
		var copy = backup.Where(path => !(IsPairing(rootKey, path) && now.Contains(path))).OrderBy(path => path, StringComparer.OrdinalIgnoreCase).ToList();
		return new CoreDataRestorePlan(delete, copy);
	}

	private static string Clean(string relative) => string.Join("/", relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries));

	// ---------- choosing a backup ----------

	// The newest complete backup taken while Core `version` was installed (not a restore's safety copy): the one offered
	// together with going back to that version.
	internal static CoreDataBackupInfo? ForVersion(IEnumerable<CoreDataBackupInfo> backups, string? version) =>
		version is null ? null : backups.Where(info => info.Hashed && info.Reason != "before-restore" && string.Equals(info.CoreVersion, version, StringComparison.Ordinal))
			.OrderByDescending(info => info.Name, StringComparer.Ordinal).FirstOrDefault();

	// ---------- the file system ----------

	// Every included file of a root, relative with '/', reparse points (junctions, links) not followed.
	internal static IReadOnlyList<string> Files(CoreDataRoot root)
	{
		var result = new List<string>();
		if (!Directory.Exists(root.Path)) return result;
		var pending = new Stack<string>();
		pending.Push(root.Path);
		while (pending.Count > 0)
		{
			string folder = pending.Pop();
			foreach (string entry in Directory.EnumerateFileSystemEntries(folder))
			{
				var info = new FileInfo(entry);
				if (info.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
				string relative = Clean(Path.GetRelativePath(root.Path, entry));
				if (info.Attributes.HasFlag(FileAttributes.Directory))
				{
					// A skipped folder is not even walked (a cache can hold thousands of files).
					if (Include(root.Key, relative + "/probe")) pending.Push(entry);
				}
				else if (Include(root.Key, relative)) result.Add(relative);
			}
		}
		result.Sort(StringComparer.OrdinalIgnoreCase);
		return result;
	}

	// Copies every root into a new dated backup, hashes every copy again, then keeps the newest Keep. Refuses (nothing
	// written) when the data is larger than maxBytes or the drive would keep less than MinimumFreeAfterCopy; a file that
	// cannot be read fails the whole backup ("unreadable"), because a migration must not start from a partial copy. Files
	// over MaxFileBytes and a pairing file that is not sealed are skipped on purpose and named in the manifest.
	// `coreVersion`: the Core version this data belongs to (the installed one, before an update replaces it).
	internal static CoreDataBackupResult Create(string backupRoot, IReadOnlyList<CoreDataRoot> roots, DateTimeOffset now, string reason,
		long maxBytes = DefaultMaxBytes, Func<string, long?>? freeBytes = null, IEnumerable<string>? protect = null, string? coreVersion = null)
	{
		string? name = FolderName(now, reason);
		if (name is null) return new(false, "bad-reason");
		string? version = coreVersion is not null && Version3.IsMatch(coreVersion) ? coreVersion : null;
		var plan = new List<(CoreDataRoot Root, List<string> Files)>();
		var skipped = new List<ManifestSkipped>();
		long total = 0;
		foreach (CoreDataRoot root in roots)
		{
			var keep = new List<string>();
			foreach (string relative in Files(root))
			{
				string path = Path.Combine(root.Path, relative);
				long length;
				try { length = new FileInfo(path).Length; }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return new(false, "unreadable", Detail: root.Key + "/" + relative); }
				if (length > MaxFileBytes) { skipped.Add(new ManifestSkipped(root.Key, relative, "large", length)); continue; }
				if (IsPairing(root.Key, relative) && !SealedPairing(ReadShared(path))) { skipped.Add(new ManifestSkipped(root.Key, relative, "not-sealed", length)); continue; }
				keep.Add(relative);
				total += length;
			}
			plan.Add((root, keep));
		}
		if (total > maxBytes) return new(false, "too-large", Detail: total.ToString(CultureInfo.InvariantCulture));
		Directory.CreateDirectory(backupRoot);
		if ((freeBytes ?? FreeBytes)(backupRoot) is long free && free - total < MinimumFreeAfterCopy) return new(false, "no-space");
		string target = Path.Combine(backupRoot, name);
		if (Directory.Exists(target)) return new(false, "exists");
		string staging = Path.Combine(backupRoot, IncomingPrefix + Guid.NewGuid().ToString("N"));
		try
		{
			long files = 0, bytes = 0;
			var manifestRoots = new List<ManifestRoot>();
			var manifestFiles = new List<ManifestFile>();
			foreach ((CoreDataRoot root, List<string> list) in plan)
			{
				long rootBytes = 0;
				foreach (string relative in list)
				{
					string source = Path.Combine(root.Path, relative);
					string destination = Path.Combine(staging, root.Key, relative);
					Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
					try
					{
						(long length, string sha) = CopyShared(source, destination);
						rootBytes += length;
						manifestFiles.Add(new ManifestFile(root.Key, relative, length, sha));
					}
					catch (Exception error) when (error is IOException or UnauthorizedAccessException)
					{ return new(false, "unreadable", Detail: root.Key + "/" + relative); }
				}
				files += list.Count;
				bytes += rootBytes;
				manifestRoots.Add(new ManifestRoot(root.Key, root.Path, list.Count, rootBytes));
			}
			var manifest = new Manifest(ManifestSchema, reason, now, manifestRoots, true, version, manifestFiles, skipped);
			File.WriteAllText(Path.Combine(staging, ManifestName), JsonSerializer.Serialize(manifest, Json));
			// Every copy read back and hashed before the backup gets its name: a backup that exists is a backup that verifies.
			CoreDataVerifyResult check = VerifyFolder(staging);
			if (!check.Ok) return new(false, "verify-failed", Detail: check.Detail ?? check.Code);
			Directory.Move(staging, target);
			Prune(backupRoot, Keep, protect: (protect ?? Array.Empty<string>()).Append(name));
			return new(true, "ok", new CoreDataBackupInfo(name, target, reason, now, files, bytes, version, true));
		}
		finally
		{
			try { if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// Complete backups, newest first.
	internal static IReadOnlyList<CoreDataBackupInfo> List(string backupRoot)
	{
		var result = new List<CoreDataBackupInfo>();
		if (!Directory.Exists(backupRoot)) return result;
		foreach (string folder in Directory.EnumerateDirectories(backupRoot))
		{
			string name = Path.GetFileName(folder);
			if (!BackupName.IsMatch(name) || ReadManifest(folder) is not { Complete: true } manifest) continue;
			result.Add(Info(name, folder, manifest));
		}
		return result.OrderByDescending(info => info.Name, StringComparer.Ordinal).ToList();
	}

	internal static CoreDataBackupInfo? Latest(string backupRoot) => List(backupRoot).FirstOrDefault();

	private static CoreDataBackupInfo Info(string name, string folder, Manifest manifest) =>
		new(name, folder, manifest.Reason, manifest.CreatedAt, manifest.Roots.Sum(root => root.Files), manifest.Roots.Sum(root => root.Bytes),
			manifest.CoreVersion is { } version && Version3.IsMatch(version) ? version : null, manifest.Schema >= ManifestSchema && manifest.Files is not null);

	// Every file the manifest lists is there with its size and SHA-256. A backup from before schema 2 has no hashes and
	// does not verify ("no-hashes"): nothing restores from a copy it cannot check.
	internal static CoreDataVerifyResult Verify(string backupRoot, string name)
	{
		if (!BackupName.IsMatch(name)) return new(false, "unknown-backup");
		return VerifyFolder(Path.Combine(backupRoot, name));
	}

	private static CoreDataVerifyResult VerifyFolder(string folder)
	{
		if (ReadManifest(folder) is not { Complete: true } manifest) return new(false, "unknown-backup");
		if (manifest.Schema < ManifestSchema || manifest.Files is null) return new(false, "no-hashes");
		foreach (ManifestFile file in manifest.Files)
		{
			string? path = SafePath(folder, file.Root, file.Path);
			if (path is null || file.Sha256 is null || !Hex64.IsMatch(file.Sha256)) return new(false, "bad-manifest", file.Root + "/" + file.Path);
			try
			{
				var info = new FileInfo(path);
				if (!info.Exists) return new(false, "missing", file.Root + "/" + file.Path);
				if (info.Length != file.Size || Hash(path) != file.Sha256) return new(false, "changed", file.Root + "/" + file.Path);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return new(false, "unreadable", file.Root + "/" + file.Path); }
		}
		return new(true, "ok");
	}

	// Puts the roots back as they were in backup `name`. Core's processes must be stopped first (the caller's job: the
	// setup's --restore-data). The backup is verified first ("damaged": nothing changes); the current state is backed up
	// ("before-restore", itself verified), so a restore can be undone; that backup and the one restored from are kept
	// whatever the retention says. Each file is written beside its target and moved over it once its hash matches, so no
	// file is ever left half written. Excluded paths (secrets, caches, logs) are never touched.
	internal static CoreDataRestoreResult Restore(string backupRoot, string name, IReadOnlyList<CoreDataRoot> roots, DateTimeOffset now,
		long maxBytes = DefaultMaxBytes, Func<string, long?>? freeBytes = null, string? coreVersion = null)
	{
		if (!BackupName.IsMatch(name)) return new(false, "unknown-backup");
		string folder = Path.Combine(backupRoot, name);
		if (ReadManifest(folder) is not { Complete: true } manifest) return new(false, "unknown-backup");
		CoreDataVerifyResult check = VerifyFolder(folder);
		if (!check.Ok) return new(false, "damaged", Detail: check.Code + (check.Detail is null ? "" : ": " + check.Detail));
		CoreDataBackupResult safety = Create(backupRoot, roots, now, "before-restore", maxBytes, freeBytes, protect: new[] { name }, coreVersion: coreVersion);
		if (!safety.Ok) return new(false, "no-safety-backup", Detail: safety.Code);
		foreach (CoreDataRoot root in roots)
		{
			if (manifest.Roots.All(item => item.Key != root.Key)) continue;
			var saved = manifest.Files!.Where(file => file.Root == root.Key).ToDictionary(file => Clean(file.Path), StringComparer.OrdinalIgnoreCase);
			CoreDataRestorePlan plan = RestorePlan(root.Key, Files(root), saved.Keys);
			try
			{
				foreach (string relative in plan.Copy)
				{
					ManifestFile file = saved[relative];
					string destination = Path.Combine(root.Path, relative);
					Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
					string temporary = destination + ".core-restore-" + Guid.NewGuid().ToString("N") + ".tmp";
					try
					{
						File.Copy(SafePath(folder, file.Root, file.Path)!, temporary, overwrite: false);
						if (Hash(temporary) != file.Sha256) return new(false, "partial", safety.Backup, root.Key + ": changed " + relative);
						File.Move(temporary, destination, overwrite: true);
					}
					finally { try { if (File.Exists(temporary)) File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
				}
				// A file the backup skipped on purpose (too large to copy) is not "new since the backup": it stays.
				foreach (string relative in plan.Delete)
				{
					string path = Path.Combine(root.Path, relative);
					if (new FileInfo(path).Length > MaxFileBytes) continue;
					File.Delete(path);
				}
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{ return new(false, "partial", safety.Backup, root.Key + ": " + error.GetType().Name); }
		}
		return new(true, "restored", safety.Backup);
	}

	// Removes backups beyond `keep` and leftovers of an interrupted copy. Only complete backups count towards `keep`, and
	// the newest complete one is never removed (Expired keeps at least one).
	internal static void Prune(string backupRoot, int keep, IEnumerable<string>? protect = null)
	{
		if (!Directory.Exists(backupRoot)) return;
		var names = Directory.EnumerateDirectories(backupRoot).Select(Path.GetFileName).OfType<string>().ToList();
		var complete = names.Where(name => BackupName.IsMatch(name) && ReadManifest(Path.Combine(backupRoot, name)) is { Complete: true }).ToList();
		var doomed = Expired(complete, keep, protect).ToList();
		// A folder named like a backup without a complete manifest is not a backup (a copy cut short by a crash).
		if (complete.Count > 0) doomed.AddRange(names.Where(name => BackupName.IsMatch(name) && !complete.Contains(name)));
		doomed.AddRange(names.Where(name => name.StartsWith(IncomingPrefix, StringComparison.Ordinal)));
		foreach (string name in doomed)
		{
			try { Directory.Delete(Path.Combine(backupRoot, name), recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// ---------- the restore outcome ----------

	internal static void WriteRestoreResult(string configDirectory, CoreDataRestoreRecord record)
	{
		Directory.CreateDirectory(configDirectory);
		AtomicFile.WriteAllText(Path.Combine(configDirectory, RestoreResultName), JsonSerializer.Serialize(record, Json));
	}

	internal static CoreDataRestoreRecord? ReadRestoreResult(string configDirectory)
	{
		try
		{
			var record = JsonSerializer.Deserialize<CoreDataRestoreRecord>(File.ReadAllText(Path.Combine(configDirectory, RestoreResultName)), Json);
			return record is not null && BackupName.IsMatch(record.Name ?? "") && Reason.IsMatch(record.Code ?? "") ? record : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	// ---------- helpers ----------

	// Reads a file another process may hold open for writing (the agent's state files), as Windows allows, hashing while
	// it copies; the copy is flushed to disk before it counts.
	private static (long Length, string Sha256) CopyShared(string source, string destination)
	{
		long length;
		string sha;
		using (var input = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
		using (var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None))
		using (var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
		{
			var buffer = new byte[81920];
			int read;
			while ((read = input.Read(buffer, 0, buffer.Length)) > 0)
			{
				output.Write(buffer, 0, read);
				hash.AppendData(buffer, 0, read);
			}
			output.Flush(flushToDisk: true);
			length = output.Length;
			sha = Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
		}
		File.SetLastWriteTimeUtc(destination, File.GetLastWriteTimeUtc(source));
		return (length, sha);
	}

	private static byte[] ReadShared(string path)
	{
		try
		{
			using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			if (input.Length > 64 * 1024) return Array.Empty<byte>();
			using var memory = new MemoryStream();
			input.CopyTo(memory);
			return memory.ToArray();
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return Array.Empty<byte>(); }
	}

	private static string Hash(string path)
	{
		using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
		return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
	}

	// A manifest entry's file inside the backup folder; null for anything that would point outside it.
	private static string? SafePath(string folder, string? root, string? relative)
	{
		if (string.IsNullOrEmpty(root) || string.IsNullOrEmpty(relative) || !Reason.IsMatch(root)) return null;
		string[] parts = relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
		if (parts.Length == 0 || parts.Any(part => part is "." or ".." || part.Contains(':'))) return null;
		return Path.Combine(new[] { folder, root }.Concat(parts).ToArray());
	}

	private static Manifest? ReadManifest(string folder)
	{
		try { return JsonSerializer.Deserialize<Manifest>(File.ReadAllText(Path.Combine(folder, ManifestName)), Json); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	private static long? FreeBytes(string path)
	{
		try { return Path.GetPathRoot(Path.GetFullPath(path)) is { Length: > 0 } drive ? new DriveInfo(drive).AvailableFreeSpace : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { return null; }
	}

	private sealed record ManifestRoot(string Key, string Path, long Files, long Bytes);

	private sealed record ManifestFile(string Root, string Path, long Size, string? Sha256);

	private sealed record ManifestSkipped(string Root, string Path, string Reason, long Size);

	private sealed record Manifest(int Schema, string Reason, DateTimeOffset CreatedAt, IReadOnlyList<ManifestRoot> Roots, bool Complete,
		string? CoreVersion = null, IReadOnlyList<ManifestFile>? Files = null, IReadOnlyList<ManifestSkipped>? Skipped = null);

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}
