using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): a dated copy of Core's user data before a migration moves it, and the
// way back. Not wired into any migration yet: the identity work (Phase 2, docs/eternal/REBRAND.md) calls Create before it
// moves anything and offers Restore as its rollback.
//
// What is copied: %APPDATA%\Playhub, %LOCALAPPDATA%\Playhub and %APPDATA%\GamingMode, without caches, temporary files,
// logs, Core's own backups and downloads, and never a secret (the shell token, the TV pairing key, the Home Assistant
// and Jarvis secrets, or anything named like a token, secret, credential, password or key file). Secrets stay where they
// are: a restore leaves them untouched, like every other excluded path. Two backups are kept.
//
// Where: %LOCALAPPDATA%\Playhub\data-backups\<yyyyMMdd-HHmmss>-<reason>\<root key>\..., with manifest.json written last.
// A backup appears under its final name only once complete (staged in .incoming-<id>). Pure: Include, FolderName,
// Expired, RestorePlan. The file side (Create, List, Restore) is tested on Linux with temporary folders.
internal sealed record CoreDataRoot(string Key, string Path);

internal sealed record CoreDataBackupInfo(string Name, string Folder, string Reason, DateTimeOffset CreatedAt, long Files, long Bytes);

internal sealed record CoreDataBackupResult(bool Ok, string Code, CoreDataBackupInfo? Backup = null, string? Detail = null);

internal sealed record CoreDataRestorePlan(IReadOnlyList<string> Delete, IReadOnlyList<string> Copy);

internal sealed record CoreDataRestoreResult(bool Ok, string Code, CoreDataBackupInfo? SafetyBackup = null, string? Detail = null);

internal static class CoreDataBackup
{
	internal const int Keep = 2;
	internal const string BackupFolderName = "data-backups";
	internal const string ManifestName = "manifest.json";
	internal const string IncomingPrefix = ".incoming-";
	// A migration backup is settings and small state; anything this large means an exclusion is missing.
	internal const long DefaultMaxBytes = 4L * 1024 * 1024 * 1024;
	internal const long MinimumFreeAfterCopy = 2L * 1024 * 1024 * 1024;

	// Secret file names Core writes (Shared/CoreSecretStore.cs, Shared/JarvisSecretStore.cs, TvControl.Windows.cs, the
	// Xbox shell broker); SafetyNet.Tests checks the store constants against this list.
	internal static readonly string[] SecretNames = { "xbox-shell-token", "tv-pairing.json", "home-assistant-secret.json", "jarvis-secrets.json" };
	private static readonly Regex SecretLike = new(@"(token|secret|credential|password|passwd|apikey|api-key|api_key)|\.(key|pfx|p12|pem)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex Reason = new("^[a-z0-9][a-z0-9-]{0,39}$", RegexOptions.CultureInvariant);
	private static readonly Regex BackupName = new(@"^(\d{8}-\d{6})-([a-z0-9][a-z0-9-]{0,39})$", RegexOptions.CultureInvariant);

	// Folder names skipped at any depth (case-insensitive), and any folder whose name contains "cache".
	private static readonly HashSet<string> SkippedFolders = new(StringComparer.OrdinalIgnoreCase)
	{
		"temp", "tmp", "logs", "log", "crashpad", "crashdumps", "ebwebview", "webview2", "gpucache", "dawncache",
	};

	// Top-level folders of a root that are Core's own copies or downloads, never user state worth restoring.
	private static readonly Dictionary<string, string[]> SkippedTopLevel = new(StringComparer.Ordinal)
	{
		["appdata-playhub"] = new[] { "backups" },
		["localappdata-playhub"] = new[] { "backups", "downloads", CoreRollback.FolderName, BackupFolderName },
		["appdata-gamingmode"] = new[] { "diagnostics" },
	};

	// ---------- paths ----------

	internal static IReadOnlyList<CoreDataRoot> Roots(string appData, string localAppData) => new[]
	{
		new CoreDataRoot("appdata-playhub", Path.Combine(appData, "Playhub")),
		new CoreDataRoot("localappdata-playhub", Path.Combine(localAppData, "Playhub")),
		new CoreDataRoot("appdata-gamingmode", Path.Combine(appData, "GamingMode")),
	};

	internal static string BackupRoot(string localAppData) => Path.Combine(localAppData, "Playhub", BackupFolderName);

	// "20261203-042900-identity"; null for a reason that is not a short lowercase code.
	internal static string? FolderName(DateTimeOffset now, string reason) =>
		Reason.IsMatch(reason) ? now.ToLocalTime().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture) + "-" + reason : null;

	// ---------- what is copied ----------

	// `relative` uses either separator. False for secrets, caches, temporary files, logs and Core's own copies.
	internal static bool Include(string rootKey, string relative)
	{
		string[] parts = relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);
		if (parts.Length == 0 || parts.Any(part => part is "." or "..")) return false;
		if (SkippedTopLevel.TryGetValue(rootKey, out string[]? top) && top.Contains(parts[0], StringComparer.OrdinalIgnoreCase)) return false;
		for (int i = 0; i < parts.Length - 1; i++)
			if (SkippedFolders.Contains(parts[i]) || parts[i].Contains("cache", StringComparison.OrdinalIgnoreCase)) return false;
		string name = parts[^1];
		if (SecretNames.Contains(name, StringComparer.OrdinalIgnoreCase) || SecretLike.IsMatch(name)) return false;
		if (name.EndsWith(".log", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) return false;
		return true;
	}

	// ---------- retention ----------

	// The backups to delete so that `keep` remain (newest by name, which starts with the time); `protect` is never deleted.
	internal static IReadOnlyList<string> Expired(IEnumerable<string> names, int keep, IEnumerable<string>? protect = null)
	{
		var kept = new HashSet<string>(protect ?? Array.Empty<string>(), StringComparer.Ordinal);
		return names.Where(name => BackupName.IsMatch(name)).OrderByDescending(name => name, StringComparer.Ordinal)
			.Skip(Math.Max(0, keep)).Where(name => !kept.Contains(name)).ToList();
	}

	// ---------- restore ----------

	// What makes a root match its backup: delete the included files the backup does not have, copy every backed-up file.
	// Excluded paths (secrets, caches, logs) are never in either list, so they stay as they are.
	internal static CoreDataRestorePlan RestorePlan(string rootKey, IEnumerable<string> current, IEnumerable<string> backedUp)
	{
		var backup = new HashSet<string>(backedUp.Select(Clean).Where(path => Include(rootKey, path)), StringComparer.OrdinalIgnoreCase);
		var delete = current.Select(Clean).Where(path => Include(rootKey, path) && !backup.Contains(path)).OrderBy(path => path, StringComparer.OrdinalIgnoreCase).ToList();
		return new CoreDataRestorePlan(delete, backup.OrderBy(path => path, StringComparer.OrdinalIgnoreCase).ToList());
	}

	private static string Clean(string relative) => string.Join("/", relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries));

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

	// Copies every root into a new dated backup, then keeps the newest Keep. Refuses (nothing written) when the data is
	// larger than maxBytes or the drive would keep less than MinimumFreeAfterCopy; a file that cannot be read fails the
	// whole backup ("unreadable"), because a migration must not start from a partial copy.
	internal static CoreDataBackupResult Create(string backupRoot, IReadOnlyList<CoreDataRoot> roots, DateTimeOffset now, string reason,
		long maxBytes = DefaultMaxBytes, Func<string, long?>? freeBytes = null, IEnumerable<string>? protect = null)
	{
		string? name = FolderName(now, reason);
		if (name is null) return new(false, "bad-reason");
		var plan = roots.Select(root => (Root: root, Files: Files(root))).ToList();
		long total = plan.Sum(item => item.Files.Sum(file => new FileInfo(Path.Combine(item.Root.Path, file)).Length));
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
			foreach ((CoreDataRoot root, IReadOnlyList<string> list) in plan)
			{
				long rootBytes = 0;
				foreach (string relative in list)
				{
					string source = Path.Combine(root.Path, relative);
					string destination = Path.Combine(staging, root.Key, relative);
					Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
					try { rootBytes += CopyShared(source, destination); }
					catch (Exception error) when (error is IOException or UnauthorizedAccessException)
					{ return new(false, "unreadable", Detail: root.Key + "/" + relative); }
				}
				files += list.Count;
				bytes += rootBytes;
				manifestRoots.Add(new ManifestRoot(root.Key, root.Path, list.Count, rootBytes));
			}
			File.WriteAllText(Path.Combine(staging, ManifestName), JsonSerializer.Serialize(new Manifest(1, reason, now, manifestRoots, true), Json));
			Directory.Move(staging, target);
			Prune(backupRoot, Keep, protect: (protect ?? Array.Empty<string>()).Append(name));
			return new(true, "ok", new CoreDataBackupInfo(name, target, reason, now, files, bytes));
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
			result.Add(new CoreDataBackupInfo(name, folder, manifest.Reason, manifest.CreatedAt, manifest.Roots.Sum(root => root.Files), manifest.Roots.Sum(root => root.Bytes)));
		}
		return result.OrderByDescending(info => info.Name, StringComparer.Ordinal).ToList();
	}

	// Puts the roots back as they were in backup `name`. Core's processes must be stopped first (the caller's job). The
	// current state is backed up first ("before-restore"), so a restore can itself be undone; that backup and the one
	// restored from are kept whatever the retention says. Excluded paths (secrets, caches, logs) are never touched.
	internal static CoreDataRestoreResult Restore(string backupRoot, string name, IReadOnlyList<CoreDataRoot> roots, DateTimeOffset now,
		long maxBytes = DefaultMaxBytes, Func<string, long?>? freeBytes = null)
	{
		if (!BackupName.IsMatch(name)) return new(false, "unknown-backup");
		string folder = Path.Combine(backupRoot, name);
		if (ReadManifest(folder) is not { Complete: true } manifest) return new(false, "unknown-backup");
		CoreDataBackupResult safety = Create(backupRoot, roots, now, "before-restore", maxBytes, freeBytes, protect: new[] { name });
		if (!safety.Ok) return new(false, "no-safety-backup", Detail: safety.Code);
		foreach (CoreDataRoot root in roots)
		{
			if (manifest.Roots.All(item => item.Key != root.Key)) continue;
			var saved = new CoreDataRoot(root.Key, Path.Combine(folder, root.Key));
			IReadOnlyList<string> backedUp = Files(saved);
			CoreDataRestorePlan plan = RestorePlan(root.Key, Files(root), backedUp);
			try
			{
				foreach (string relative in plan.Delete) File.Delete(Path.Combine(root.Path, relative));
				foreach (string relative in plan.Copy)
				{
					string destination = Path.Combine(root.Path, relative);
					Directory.CreateDirectory(Path.GetDirectoryName(destination)!);
					File.Copy(Path.Combine(saved.Path, relative), destination, overwrite: true);
				}
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{ return new(false, "partial", safety.Backup, root.Key + ": " + error.GetType().Name); }
		}
		return new(true, "restored", safety.Backup);
	}

	internal static void Prune(string backupRoot, int keep, IEnumerable<string>? protect = null)
	{
		if (!Directory.Exists(backupRoot)) return;
		var names = Directory.EnumerateDirectories(backupRoot).Select(Path.GetFileName).OfType<string>().ToList();
		foreach (string name in Expired(names, keep, protect))
		{
			try { Directory.Delete(Path.Combine(backupRoot, name), recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		foreach (string stale in names.Where(name => name.StartsWith(IncomingPrefix, StringComparison.Ordinal)))
		{
			try { Directory.Delete(Path.Combine(backupRoot, stale), recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// Reads a file another process may hold open for writing (the agent's state files), as Windows allows.
	private static long CopyShared(string source, string destination)
	{
		long length;
		using (var input = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
		using (var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None))
		{
			input.CopyTo(output);
			length = output.Length;
		}
		File.SetLastWriteTimeUtc(destination, File.GetLastWriteTimeUtc(source));
		return length;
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

	private sealed record Manifest(int Schema, string Reason, DateTimeOffset CreatedAt, IReadOnlyList<ManifestRoot> Roots, bool Complete);

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}
