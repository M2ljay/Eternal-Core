using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;

namespace GamingMode.Services;

// Eternal Core 3.5.4 (docs/eternal/GAME-SETTINGS.md, "OptiScaler"): the file work of an OptiScaler install, update, option
// change and restore, in plain System.IO so GameSettings.Tests runs it on temporary folders. The plans come from
// OptiScalerPolicy (OptiScaler.cs); downloading and unpacking the release is OptiScaler.Windows.cs.
//
// Order of an install: (1) every file about to be replaced is copied to Core's backup folder and the copy's SHA-256
// checked against the original; nothing in the game's folder has changed yet, so a failed backup leaves the game as it
// was. (2) Each file is written next to its target and moved over it. (3) A failure in (2) puts back what was already
// changed (Core's files deleted, originals restored) before answering. The manifest records the SHA-256 of every file
// Core wrote, which is what Restore goes by.
internal static class OptiScalerFiles
{
	internal const string TempSuffix = ".core-tmp";

	internal static string Sha256(string path)
	{
		using FileStream stream = File.OpenRead(path);
		return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
	}

	private static string? ShaOrNull(string path)
	{
		try { return File.Exists(path) ? Sha256(path) : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	private static string Local(string folder, string relative) => Path.Combine(folder, relative.Replace('\\', Path.DirectorySeparatorChar));

	// Write next to the target, then move over it: the game's folder never holds half a file.
	private static void Replace(string source, string target)
	{
		Directory.CreateDirectory(Path.GetDirectoryName(target)!);
		string temporary = target + TempSuffix;
		File.Copy(source, temporary, true);
		File.Move(temporary, target, true);
	}

	private static void WriteText(string target, string text)
	{
		string temporary = target + TempSuffix;
		File.WriteAllText(temporary, text, new UTF8Encoding(false));
		File.Move(temporary, target, true);
	}

	internal static IReadOnlyList<string> ArchiveFiles(string extracted) =>
		Directory.EnumerateFiles(extracted, "*", SearchOption.AllDirectories).Select(path => Path.GetRelativePath(extracted, path).Replace(Path.DirectorySeparatorChar, '\\')).ToList();

	// Install from an unpacked, verified release. `options` (id -> value) are written into the fresh INI (an update
	// carries the previous install's choices over).
	internal static (OptiInstall? Install, string Result) Install(uint appId, string installFolder, string exeFolder, string extracted, string version,
		string asset, string archiveSha256, string verification, string backupRoot, DateTimeOffset now, IReadOnlyDictionary<string, string>? options, Action<string> log)
	{
		IReadOnlyList<string> files = ArchiveFiles(extracted);
		OptiInstallPlan plan = OptiScalerPolicy.PlanInstall(files, relative => File.Exists(Local(exeFolder, relative)), _ => false);
		if (plan.Refused is { } refused) return (null, refused);
		string backupFolder = Path.Combine(backupRoot, $"{appId}-{now:yyyyMMdd-HHmmss}");
		var record = new List<OptiFile>();
		var backups = new Dictionary<string, (string Backup, string Sha)>(StringComparer.OrdinalIgnoreCase);
		// (1) Backups first.
		try
		{
			foreach (string relative in plan.Backups)
			{
				string original = Local(exeFolder, relative);
				string copy = Local(backupFolder, relative);
				Directory.CreateDirectory(Path.GetDirectoryName(copy)!);
				File.Copy(original, copy, false);
				string before = Sha256(original), after = Sha256(copy);
				if (!string.Equals(before, after, StringComparison.Ordinal)) return (null, "backup-failed");
				backups[relative] = (relative, after);
			}
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			log($"OptiScaler: the backup of the game's files failed ({error.GetType().Name}); nothing was changed.");
			return (null, "backup-failed");
		}
		var newDirs = plan.NewDirs.Where(dir => !Directory.Exists(Local(exeFolder, dir))).ToList();
		var written = new List<string>();
		try
		{
			// (2) The files.
			foreach (OptiCopy copy in plan.Copies)
			{
				string target = Local(exeFolder, copy.To);
				Replace(Local(extracted, copy.From), target);
				written.Add(copy.To);
				backups.TryGetValue(copy.To, out var saved);
				record.Add(new OptiFile(copy.To, Sha256(target), saved.Backup, saved.Sha));
			}
			var install = new OptiInstall
			{
				AppId = appId, Folder = installFolder, ExeFolder = exeFolder, Proxy = plan.Proxy, Version = version, Asset = asset,
				ArchiveSha256 = archiveSha256, Verification = verification, At = now, BackupFolder = backupFolder, Files = record, Dirs = newDirs,
			};
			foreach ((string id, string value) in options ?? new Dictionary<string, string>())
			{
				(OptiInstall? next, string? why) = SetOption(install, id, value, now, log);
				if (next is not null) install = next;
				else log($"OptiScaler: the option {id} = {value} was not carried over ({why}).");
			}
			return (install, "installed");
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			// (3) Undo what was written: Core's files out, the originals back.
			log($"OptiScaler: copying into the game's folder failed ({error.GetType().Name}); undoing.");
			foreach (OptiFile file in record)
			{
				try
				{
					string target = Local(exeFolder, file.Path);
					if (ShaOrNull(target) == file.Sha256) File.Delete(target);
					if (file.Backup is { } backup) Replace(Local(backupFolder, backup), target);
				}
				catch (Exception undo) when (undo is IOException or UnauthorizedAccessException) { log($"OptiScaler: could not undo {file.Path} ({undo.GetType().Name})."); }
			}
			foreach (string dir in newDirs.OrderByDescending(dir => dir.Length))
				try { if (Directory.Exists(Local(exeFolder, dir)) && !Directory.EnumerateFileSystemEntries(Local(exeFolder, dir)).Any()) Directory.Delete(Local(exeFolder, dir)); } catch (IOException) { }
			return (null, "copy-failed");
		}
	}

	// One row's INI keys. An INI that changed since Core last wrote it (OptiScaler's own menu saves it) is first copied to
	// the backup folder as OptiScaler.ini.<stamp>.user, so nothing the user set is lost; then the keys are set and the
	// recorded hash follows, so Restore recognises the file as Core's.
	internal static (OptiInstall? Install, string? Error) SetOption(OptiInstall install, string id, string value, DateTimeOffset now, Action<string> log)
	{
		IReadOnlyList<(string Section, string Key, string Value)>? edits = OptiScalerPolicy.Edits(id, value);
		if (edits is null) return (null, "bad-request");
		string path = Local(install.ExeFolder, OptiScalerPolicy.Ini);
		if (!File.Exists(path)) return (null, "ini-missing");
		try
		{
			string? recorded = install.Files.FirstOrDefault(file => string.Equals(file.Path, OptiScalerPolicy.Ini, StringComparison.OrdinalIgnoreCase))?.Sha256;
			if (recorded is not null && Sha256(path) != recorded && install.BackupFolder.Length > 0)
			{
				string copy = Path.Combine(install.BackupFolder, $"{OptiScalerPolicy.Ini}.{now:yyyyMMdd-HHmmss}.user");
				Directory.CreateDirectory(install.BackupFolder);
				File.Copy(path, copy, true);
				log($"OptiScaler: the game's OptiScaler.ini was changed outside Core; kept a copy in {copy}.");
			}
			string text = File.ReadAllText(path);
			foreach ((string section, string key, string setting) in edits) text = OptiIni.Set(text, section, key, setting);
			WriteText(path, text);
			OptiInstall next = OptiScalerPolicy.WithOption(OptiScalerPolicy.WithFileHash(install, OptiScalerPolicy.Ini, Sha256(path)), id, value);
			return (next, null);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			return (null, "ini-unwritable");
		}
	}

	internal static Dictionary<string, string>? ReadOptions(OptiInstall install)
	{
		string path = Local(install.ExeFolder, OptiScalerPolicy.Ini);
		try { return File.Exists(path) ? OptiScalerPolicy.ReadOptions(File.ReadAllText(path)) : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// Restore: answers what stayed (changed since Core wrote it). The manifest is gone only when nothing was left behind
	// that Restore could not handle; a failure leaves it, so Restore can be pressed again.
	internal static (bool Ok, IReadOnlyList<string> Kept) Restore(OptiInstall install, Action<string> log)
	{
		OptiRestorePlan plan = OptiScalerPolicy.PlanRestore(install, relative => ShaOrNull(Local(install.ExeFolder, relative)),
			relative => ShaOrNull(Local(install.BackupFolder, relative)));
		bool ok = true;
		foreach (string relative in plan.Delete)
		{
			try { File.Delete(Local(install.ExeFolder, relative)); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { ok = false; log($"OptiScaler: could not delete {relative} ({error.GetType().Name})."); }
		}
		foreach ((string backup, string to) in plan.PutBack)
		{
			try { Replace(Local(install.BackupFolder, backup), Local(install.ExeFolder, to)); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { ok = false; log($"OptiScaler: could not put back {to} ({error.GetType().Name})."); }
		}
		foreach (string dir in plan.RemoveDirs)
		{
			string path = Local(install.ExeFolder, dir);
			try { if (Directory.Exists(path) && !Directory.EnumerateFileSystemEntries(path).Any()) Directory.Delete(path); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { log($"OptiScaler: left the folder {dir} ({error.GetType().Name})."); }
		}
		return (ok, plan.Kept);
	}
}
