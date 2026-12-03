using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Mark IV safety net (docs/eternal/SAFETY-NET.md): one step back to the previous Core.
//
// Every install copies the running setup into the install folder as unins-playhub.exe, and the setup is single-file (the
// payload zip is appended after the stub, "PLHB" footer). So before an update replaces anything, the installed
// unins-playhub.exe IS the previous version's complete installer. The setup keeps that file under
// %LOCALAPPDATA%\Playhub\rollback\<version>\Core-Setup.exe with its SHA-256 in rollback.json, keeping exactly one previous
// version. Core Repair's "Go back to the previous Core" verifies the hash and runs it with --update --rollback; the setup
// installs an older version only with --rollback (RefuseOlder otherwise).
//
// Pure apart from Keep (copy, hash, rename, retention), Read and Verify, all tested on Linux with temporary folders
// (Source/SafetyNet.Tests).
internal enum CoreSetupGate { Install, Rollback, RefuseOlder }

internal sealed record CoreRollbackEntry(string Version, string Installer, string Sha256, long Size, DateTimeOffset KeptAt);

internal static class CoreRollback
{
	internal const string FolderName = "rollback";
	internal const string InstallerName = "Core-Setup.exe";
	internal const string ManifestName = "rollback.json";
	internal const string IncomingPrefix = ".incoming-";
	internal const string RollbackFlag = "--rollback";
	// What Core Repair passes to the kept installer: no questions (automatic update mode), the explicit rollback, and (3.4.3)
	// no window at all. A kept setup older than 3.4.3 does not know --unattended and shows its window: the agent then hides
	// it and closes it once the install is done (MarkIIIHost.CoreUpdate.cs, LegacySetupWatcher).
	internal const string RollbackArguments = "--update --rollback --unattended";
	// The first setup that runs with no window under --unattended.
	internal const string FirstUnattendedVersion = "3.4.3";
	// Room left on the drive after the copy: a rollback copy must never be what fills the disk.
	internal const long MinimumFreeAfterCopy = 2L * 1024 * 1024 * 1024;

	private static readonly Regex Strict = new(@"^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})$", RegexOptions.CultureInvariant);
	private static readonly Regex Leading = new(@"^\s*v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})", RegexOptions.CultureInvariant);
	private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
	private static readonly byte[] PayloadMagic = { (byte)'P', (byte)'L', (byte)'H', (byte)'B' };

	// ---------- paths ----------

	internal static string Root(string localAppData) => Path.Combine(localAppData, "Playhub", FolderName);

	// root\<X.Y.Z>; null for anything that is not a plain numeric version (no path can be smuggled in).
	internal static string? FolderFor(string root, string? version) => Normalize(version) is { } plain ? Path.Combine(root, plain) : null;

	// ---------- versions ----------

	// "3.3.20" or "v3.3.20" only: the form Core's tags and EternalRelease.Version use.
	internal static Version? Parse(string? text)
	{
		Match match = text is null ? Match.Empty : Strict.Match(text.Trim());
		return match.Success ? new Version(int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture), int.Parse(match.Groups[2].Value, CultureInfo.InvariantCulture), int.Parse(match.Groups[3].Value, CultureInfo.InvariantCulture)) : null;
	}

	internal static string? Normalize(string? text) => Parse(text) is { } version ? version.ToString(3) : null;

	// The leading X.Y.Z of a file's product version ("3.3.20+abc", "3.3.20.0"), for the installed uninstaller's metadata.
	internal static string? LeadingVersion(string? text)
	{
		Match match = text is null ? Match.Empty : Leading.Match(text);
		return match.Success ? Normalize(match.Groups[1].Value + "." + match.Groups[2].Value + "." + match.Groups[3].Value) : null;
	}

	// Negative when a is older than b; null when either is not a version.
	internal static int? Compare(string? a, string? b) => Parse(a) is { } left && Parse(b) is { } right ? left.CompareTo(right) : null;

	// ---------- the setup ----------

	// "--rollback" or "/rollback", any case.
	internal static bool HasFlag(IEnumerable<string> arguments, string flag) =>
		arguments.Any(argument => argument.Equals(flag, StringComparison.OrdinalIgnoreCase) || argument.Equals("/" + flag.TrimStart('-'), StringComparison.OrdinalIgnoreCase));

	// Installing over a newer Core needs the explicit rollback flag. An unknown installed version (fresh install, or a value
	// that is not X.Y.Z) never blocks: the guard is for downgrades it can prove.
	internal static CoreSetupGate Gate(string? installedVersion, string setupVersion, bool rollbackFlag)
	{
		if (Compare(setupVersion, installedVersion) is not < 0) return CoreSetupGate.Install;
		return rollbackFlag ? CoreSetupGate.Rollback : CoreSetupGate.RefuseOlder;
	}

	// The previous installer is kept only on a real update (installed strictly older than the setup), never during a
	// rollback (the store holds the version being installed, and its folder is where that setup runs from).
	internal static bool ShouldKeep(string? installedVersion, string setupVersion, bool rollbackFlag) =>
		!rollbackFlag && Compare(installedVersion, setupVersion) is < 0;

	// ---------- the store ----------

	// A Core setup: a Windows executable ("MZ") with the payload footer ([zip][Int64 length]["PLHB"]) at its end.
	internal static bool LooksLikeSetup(string path)
	{
		try
		{
			using FileStream stream = File.OpenRead(path);
			if (stream.Length < 64 * 1024 || stream.ReadByte() != 'M' || stream.ReadByte() != 'Z') return false;
			var footer = new byte[12];
			stream.Seek(-12, SeekOrigin.End);
			stream.ReadExactly(footer);
			long length = BitConverter.ToInt64(footer, 0);
			return footer.AsSpan(8).SequenceEqual(PayloadMagic) && length > 0 && length <= stream.Length - 12;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
	}

	// Copies `installer` (the installed unins-playhub.exe) into root\<version>\Core-Setup.exe, hashing while copying, and
	// writes rollback.json; the entry appears only once complete (staged in .incoming-<id>, then renamed). Then every other
	// entry is removed: one previous version is kept. Null (nothing changed) when the version is not X.Y.Z, the file is not
	// a Core setup, or the drive would keep less than MinimumFreeAfterCopy. I/O failures are thrown to the caller, which
	// logs them and goes on with the install: a missing rollback copy never stops an update.
	internal static CoreRollbackEntry? Keep(string root, string installer, string version, DateTimeOffset now, Func<string, long?>? freeBytes = null)
	{
		string? plain = Normalize(version);
		if (plain is null || !File.Exists(installer) || !LooksLikeSetup(installer)) return null;
		long size = new FileInfo(installer).Length;
		Directory.CreateDirectory(root);
		freeBytes ??= FreeBytes;
		if (freeBytes(root) is long free && free - size < MinimumFreeAfterCopy) return null;
		string target = Path.Combine(root, plain);
		string staging = Path.Combine(root, IncomingPrefix + Guid.NewGuid().ToString("N"));
		try
		{
			Directory.CreateDirectory(staging);
			string copy = Path.Combine(staging, InstallerName);
			string sha;
			using (FileStream source = File.OpenRead(installer))
			using (var output = new FileStream(copy, FileMode.CreateNew, FileAccess.Write, FileShare.None))
			using (var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
			{
				var buffer = new byte[1024 * 1024];
				int read;
				while ((read = source.Read(buffer, 0, buffer.Length)) > 0)
				{
					output.Write(buffer, 0, read);
					hash.AppendData(buffer, 0, read);
				}
				output.Flush(flushToDisk: true);
				sha = Convert.ToHexString(hash.GetHashAndReset()).ToLowerInvariant();
			}
			if (new FileInfo(copy).Length != size) throw new IOException("The rollback copy is incomplete.");
			var entry = new CoreRollbackEntry(plain, Path.Combine(target, InstallerName), sha, size, now);
			File.WriteAllText(Path.Combine(staging, ManifestName), JsonSerializer.Serialize(new Manifest(plain, InstallerName, sha, size, now), ManifestJson));
			if (Directory.Exists(target)) Directory.Delete(target, recursive: true);
			Directory.Move(staging, target);
			Prune(root, keep: plain);
			return entry;
		}
		finally
		{
			try { if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// Removes every entry but `keep`, and leftovers of an interrupted copy. Best effort: a locked folder stays until the
	// next update.
	internal static void Prune(string root, string keep)
	{
		if (!Directory.Exists(root)) return;
		foreach (string folder in Directory.EnumerateDirectories(root))
		{
			if (string.Equals(Path.GetFileName(folder), keep, StringComparison.OrdinalIgnoreCase)) continue;
			try { Directory.Delete(folder, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// The kept entry, when its manifest is whole and matches its folder; the newest if several survived a failed prune.
	internal static CoreRollbackEntry? Read(string root)
	{
		if (!Directory.Exists(root)) return null;
		var found = new List<CoreRollbackEntry>();
		foreach (string folder in Directory.EnumerateDirectories(root))
		{
			string name = Path.GetFileName(folder);
			if (Normalize(name) != name) continue;
			try
			{
				var manifest = JsonSerializer.Deserialize<Manifest>(File.ReadAllText(Path.Combine(folder, ManifestName)), ManifestJson);
				if (manifest is null || manifest.Version != name || manifest.Installer != InstallerName || manifest.Sha256 is null || !Hex64.IsMatch(manifest.Sha256) || manifest.Size <= 0) continue;
				string installer = Path.Combine(folder, InstallerName);
				if (!File.Exists(installer)) continue;
				found.Add(new CoreRollbackEntry(name, installer, manifest.Sha256, manifest.Size, manifest.KeptAt));
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { }
		}
		return found.OrderByDescending(entry => Parse(entry.Version)).FirstOrDefault();
	}

	// What Core Repair offers: the kept version, only when it is older than the Core running now.
	internal static CoreRollbackEntry? Offer(string root, string currentVersion) =>
		Read(root) is { } entry && Compare(entry.Version, currentVersion) is < 0 ? entry : null;

	// Right before running it: same size, same SHA-256, still a Core setup.
	internal static bool Verify(CoreRollbackEntry entry)
	{
		try
		{
			var info = new FileInfo(entry.Installer);
			if (!info.Exists || info.Length != entry.Size || !LooksLikeSetup(entry.Installer)) return false;
			using FileStream stream = File.OpenRead(entry.Installer);
			return string.Equals(Convert.ToHexString(SHA256.HashData(stream)), entry.Sha256, StringComparison.OrdinalIgnoreCase);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return false; }
	}

	private static long? FreeBytes(string path)
	{
		try { return Path.GetPathRoot(Path.GetFullPath(path)) is { Length: > 0 } drive ? new DriveInfo(drive).AvailableFreeSpace : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { return null; }
	}

	private sealed record Manifest(string Version, string Installer, string? Sha256, long Size, DateTimeOffset KeptAt);

	private static readonly JsonSerializerOptions ManifestJson = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}
