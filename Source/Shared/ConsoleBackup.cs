using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading;

namespace Playhub.Shared;

// Core 3.5.1 (Mark V, docs/eternal/BACKUP.md): the whole-console backup and restore. One backup holds Core's data, the
// signed-in Steam user's per-user config (non-Steam shortcuts and their artwork, collections, per-app settings), the
// Steam Input configs, Decky's and every plugin's settings and data, EmuDeck's settings and saves, and the config files
// of the emulators Core's catalogue knows. It goes to a folder chosen in Settings: a local folder or a network share
// (\\server\share\...). The destination holds Core\<this PC>\<yyyyMMdd-HHmmss>-console\<source key>\..., each with a
// manifest.json (every file's size and SHA-256, what was left out and why) written last; a backup appears under its
// final name only once every copy has been hashed again, and the newest complete one is never removed by retention.
//
// Credentials never leave the PC: secret stores are skipped by name (CoreDataBackup.SecretNames, the TV pairing file,
// anything named like a token, secret, credential, password, key or signing file), browser-style profile folders
// (Local Storage, IndexedDB, Cookies, ...) are skipped whole, and settings files (Decky's and the plugins', EmuDeck's,
// the emulators') are copied only after every setting whose name looks like a credential has been removed from the copy
// (The Collector's romm_api_token, steamgriddb_api_key and ra_web_api_key; an emulator's RetroAchievements token). A
// settings file that cannot be parsed is left out, since nobody could say it is clean. The value of a removed setting is
// never kept, logged or compared.
//
// A restore never deletes anything: each backed-up file is put back over the current one (whose current version is
// first copied to a local safety folder), a file that is already identical is left alone, and a cleaned settings file
// is put back only where there is none now (so a restore never wipes a key or a sign-in the user has since entered).
// Every write is staged beside its target, checked against the manifest's SHA-256 and then moved over it, and every
// restored file is hashed once more at the end.
//
// Pure: Decide, Sanitize, the destination rules, the folder names, retention, the restore decision, the source list.
// The file side (Create, Verify, List, Prune, Restore) is tested on Linux with temporary folders (Source/ConsoleBackup.Tests).
internal enum ConsoleSourceKind { Core, SteamUserConfig, SteamControllerConfigs, DeckySettings, DeckyData, EmulatorConfig, EmulatorSaves }

// One place a backup reads. `CoreRootKey`: the CoreDataBackup root whose rules a Core source follows. `Files`: an
// emulator config source copies only these files (relative to Path). `SecretKeys`: setting names to remove besides the
// ones the name rule finds (the catalogue's RetroAchievements token keys).
internal sealed record ConsoleSource(string Key, string Path, ConsoleSourceKind Kind, string? CoreRootKey = null,
	IReadOnlyList<string>? Files = null, IReadOnlyList<string>? SecretKeys = null);

internal enum ConsoleFileAction { Copy, Sanitize, Skip }

internal sealed record ConsoleFileDecision(ConsoleFileAction Action, string? Reason = null);

// What the agent knows about one emulator: its folder (the exe's) and the config files Core's catalogue names there.
internal sealed record ConsoleEmulatorConfig(string Id, string Folder, IReadOnlyList<string> Files, IReadOnlyList<string> SecretKeys);

internal sealed record ConsoleBackupInfo(string Name, string Folder, DateTimeOffset CreatedAt, long Files, long Bytes, string? CoreVersion,
	int Sanitized, int Skipped, int Unreadable);

internal sealed record ConsoleBackupResult(bool Ok, string Code, ConsoleBackupInfo? Backup = null, string? Detail = null);

internal sealed record ConsoleVerifyResult(bool Ok, string Code, string? Detail = null);

internal sealed record ConsoleRestoreResult(bool Ok, string Code, int Restored = 0, int Unchanged = 0, int KeptCurrent = 0, int MissingSource = 0,
	string? SafetyFolder = null, string? Detail = null);

// Stage: "planning", "copying", "verifying", "safety", "restoring", "checking". Done/Total in bytes.
internal sealed record ConsoleProgress(string Stage, long Done, long Total);

// Core 3.5.5: a test restore into a scratch folder (ConsoleBackup.TestRestore).
internal sealed record ConsoleTestRestoreResult(bool Ok, string Code, int Files = 0, int Cleaned = 0, int Parsed = 0, long Bytes = 0, int Sources = 0, string? Detail = null);

internal enum ConsoleRestoreAction { Write, Unchanged, KeepCurrent }

internal static class ConsoleBackup
{
	internal const int ManifestSchema = 1;
	internal const string ManifestKind = "core-console-backup";
	internal const string ManifestName = "manifest.json";
	internal const string IncomingPrefix = ".incoming-";
	internal const string Suffix = "console";
	internal const string ProductFolder = "Core";
	internal const int DefaultKeep = 5;
	internal const int MinKeep = 1;
	internal const int MaxKeep = 30;
	// A single file larger than this is not console state worth carrying (a disc image, a video): left out and named.
	internal const long DefaultMaxFileBytes = 1L * 1024 * 1024 * 1024;
	// Anything larger means an exclusion is missing: the backup is refused before anything is written.
	internal const long DefaultMaxTotalBytes = 200L * 1024 * 1024 * 1024;
	// Room left on the destination after the copy (when the destination can tell; a network share often cannot).
	internal const long MinimumFreeAfterCopy = 1L * 1024 * 1024 * 1024;
	// A settings file is cleaned in memory: anything larger is not a settings file.
	internal const int MaxSanitizeBytes = 8 * 1024 * 1024;

	private static readonly Regex Key = new("^[a-z0-9][a-z0-9-]{0,63}$", RegexOptions.CultureInvariant);
	private static readonly Regex BackupName = new(@"^(\d{8}-\d{6})-console$", RegexOptions.CultureInvariant);
	private static readonly Regex Hex64 = new("^[0-9a-f]{64}$", RegexOptions.CultureInvariant);
	private static readonly Regex Version3 = new(@"^\d{1,5}\.\d{1,5}\.\d{1,5}$", RegexOptions.CultureInvariant);
	// File names that are credential stores (in addition to CoreDataBackup.SecretNames and the TV pairing file).
	private static readonly Regex SecretFile = new(@"(token|secret|credential|password|passwd|apikey|api-key|api_key|signing|private[-_]?key)|\.(key|pfx|p12|pem|kdbx)$",
		RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	// Setting names whose value is a credential (JSON properties, INI/cfg keys). The value is dropped, never read on.
	private static readonly Regex SecretSetting = new(@"(token|secret|password|passwd|credential|api[-_]?key|apikey|cookie|session|auth(?!or)|private[-_]?key)",
		RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex Media = new(@"\.(mp4|m4v|webm|mkv|mov|avi|wmv|mp3|m4a|flac|wav|ogg|opus|aac)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex TextSettings = new(@"\.(json|ini|cfg|conf|toml|yaml|yml|txt|ps1|xml|vdf)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex IniKey = new(@"^\s*""?([^=:#;\[\]""\s][^=:""]*?)""?\s*[=:]", RegexOptions.CultureInvariant);

	// Browser and chat-client profile folders (Discord's Local Storage, WebView2's EBWebView, ...), caches, temporary
	// files and logs: skipped at any depth, never walked.
	private static readonly HashSet<string> SkippedFolders = new(StringComparer.OrdinalIgnoreCase)
	{
		"local storage", "session storage", "indexeddb", "cookies", "network", "blob_storage", "service worker", "user data",
		"ebwebview", "webview2", "crashpad", "crashdumps", "gpucache", "dawncache", "code cache", "leveldb", "temp", "tmp", "logs", "log",
	};
	// Browser profile files, wherever they are.
	private static readonly HashSet<string> SkippedNames = new(StringComparer.OrdinalIgnoreCase)
	{
		"cookies", "cookies-journal", "login data", "login data-journal", "web data", "web data-journal", "local state",
	};

	// ---------- what is copied ----------

	// `relative` uses either separator. Copy as it is, copy cleaned, or skip with a reason ("path", "excluded-folder",
	// "secret", "core-rule", "not-listed", "log", "media", "binary-settings").
	internal static ConsoleFileDecision Decide(ConsoleSource source, string relative)
	{
		string[] parts = Split(relative);
		if (parts.Length == 0 || parts.Any(part => part is "." or ".." || part.Contains(':'))) return Skip("path");
		for (int i = 0; i < parts.Length - 1; i++)
			if (SkippedFolders.Contains(parts[i]) || parts[i].Contains("cache", StringComparison.OrdinalIgnoreCase)) return Skip("excluded-folder");
		string name = parts[^1];
		if (IsSecretName(name)) return Skip("secret");
		if (name.EndsWith(".log", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) return Skip("log");
		if (Media.IsMatch(name)) return Skip("media");
		switch (source.Kind)
		{
			case ConsoleSourceKind.Core:
				return source.CoreRootKey is { } root && CoreDataBackup.Include(root, string.Join("/", parts)) && !CoreDataBackup.IsPairing(root, string.Join("/", parts))
					? new(ConsoleFileAction.Copy) : Skip("core-rule");
			case ConsoleSourceKind.EmulatorConfig:
				return source.Files is { } files && files.Any(file => string.Equals(Clean(file), string.Join("/", parts), StringComparison.OrdinalIgnoreCase))
					? new(ConsoleFileAction.Sanitize) : Skip("not-listed");
			case ConsoleSourceKind.DeckySettings:
				// Settings are text: a binary file here cannot be shown to be free of a credential.
				return TextSettings.IsMatch(name) ? new(ConsoleFileAction.Sanitize) : Skip("binary-settings");
			default:
				return new(ConsoleFileAction.Copy);
		}
	}

	// A file name that is a credential store wherever it is.
	internal static bool IsSecretName(string name) =>
		CoreDataBackup.SecretNames.Contains(name, StringComparer.OrdinalIgnoreCase) || name.Equals(CoreDataBackup.PairingFileName, StringComparison.OrdinalIgnoreCase)
		|| SkippedNames.Contains(name) || SecretFile.IsMatch(name);

	// A setting name whose value is a credential.
	internal static bool IsSecretSetting(string name, IReadOnlyCollection<string>? extra = null)
	{
		string trimmed = name.Trim().Trim('"');
		string last = trimmed.Split('.', '\\', '/').Last();
		return SecretSetting.IsMatch(trimmed) || (extra is not null && extra.Any(key => string.Equals(key, trimmed, StringComparison.OrdinalIgnoreCase) || string.Equals(key, last, StringComparison.OrdinalIgnoreCase)));
	}

	private static ConsoleFileDecision Skip(string reason) => new(ConsoleFileAction.Skip, reason);

	// ---------- cleaning a settings file ----------

	// The copy of a settings file with every credential setting removed: JSON properties at any depth, or the lines of
	// an INI/cfg/text file whose key is one. Null when the file is not text that can be read this way (it is then left
	// out). A file with nothing to remove comes back byte for byte; `removed` counts what was taken out (never what).
	internal static byte[]? Sanitize(byte[] bytes, string name, IReadOnlyCollection<string>? secretKeys, out int removed)
	{
		removed = 0;
		if (bytes.Length > MaxSanitizeBytes) return null;
		bool bom = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF;
		int start = bom ? 3 : 0;
		if (Array.IndexOf(bytes, (byte)0, start) >= 0) return null;
		string text;
		try { text = new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(bytes, start, bytes.Length - start); }
		catch (DecoderFallbackException) { return null; }
		if (name.EndsWith(".json", StringComparison.OrdinalIgnoreCase))
		{
			JsonNode? root;
			try { root = JsonNode.Parse(text, documentOptions: new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip }); }
			catch (JsonException) { return null; }
			int count = Strip(root, secretKeys);
			removed = count;
			if (count == 0) return bytes;
			string clean = root?.ToJsonString(new JsonSerializerOptions { WriteIndented = true }) ?? "null";
			return Encode(clean, bom);
		}
		var output = new StringBuilder(text.Length);
		int position = 0;
		int dropped = 0;
		while (position < text.Length)
		{
			int end = text.IndexOf('\n', position);
			int next = end < 0 ? text.Length : end + 1;
			string line = text[position..(end < 0 ? text.Length : end)].TrimEnd('\r');
			Match match = IniKey.Match(line);
			if (match.Success && IsSecretSetting(match.Groups[1].Value, secretKeys)) dropped++;
			else output.Append(text, position, next - position);
			position = next;
		}
		removed = dropped;
		return dropped == 0 ? bytes : Encode(output.ToString(), bom);
	}

	private static byte[] Encode(string text, bool bom)
	{
		byte[] body = new UTF8Encoding(false).GetBytes(text);
		return bom ? new byte[] { 0xEF, 0xBB, 0xBF }.Concat(body).ToArray() : body;
	}

	private static int Strip(JsonNode? node, IReadOnlyCollection<string>? secretKeys)
	{
		int count = 0;
		if (node is JsonObject obj)
		{
			foreach (string name in obj.Select(pair => pair.Key).ToList())
			{
				if (IsSecretSetting(name, secretKeys)) { obj.Remove(name); count++; }
				else count += Strip(obj[name], secretKeys);
			}
		}
		else if (node is JsonArray array)
		{
			foreach (JsonNode? item in array) count += Strip(item, secretKeys);
		}
		return count;
	}

	// ---------- the destination ----------

	// A destination Core may write to: a local folder (X:\...) or a network share (\\server\share\...), never a device
	// path, a relative path or a folder inside (or around) anything the backup reads. Null when it may, else the reason:
	// "empty", "not-absolute", "device-path", "bad-characters", "too-long", "inside-source".
	internal static string? CheckDestination(string? path, IEnumerable<string> sourcePaths)
	{
		if (string.IsNullOrWhiteSpace(path)) return "empty";
		string text = path.Trim();
		if (text.Length > 240) return "too-long";
		if (text.StartsWith(@"\\?\", StringComparison.Ordinal) || text.StartsWith(@"\\.\", StringComparison.Ordinal) || text.StartsWith("//", StringComparison.Ordinal)) return "device-path";
		string normal = NormalizeWindows(text);
		bool drive = Regex.IsMatch(normal, @"^[A-Za-z]:\\", RegexOptions.CultureInvariant) || Regex.IsMatch(normal, "^[A-Za-z]:$", RegexOptions.CultureInvariant);
		bool share = Regex.IsMatch(normal, @"^\\\\[^\\]+\\[^\\]+", RegexOptions.CultureInvariant);
		if (!drive && !share) return "not-absolute";
		string rest = drive ? normal[2..] : normal[2..];
		if (rest.IndexOfAny(new[] { '<', '>', '"', '|', '?', '*', ':', '\0' }) >= 0) return "bad-characters";
		if (normal.Split('\\').Any(part => part is "." or "..")) return "bad-characters";
		string mine = normal.TrimEnd('\\') + "\\";
		foreach (string source in sourcePaths)
		{
			if (string.IsNullOrWhiteSpace(source)) continue;
			string other = NormalizeWindows(source).TrimEnd('\\') + "\\";
			if (mine.StartsWith(other, StringComparison.OrdinalIgnoreCase) || other.StartsWith(mine, StringComparison.OrdinalIgnoreCase)) return "inside-source";
		}
		return null;
	}

	// "C:/Backups//Core\" -> "C:\Backups\Core"; a share keeps its leading \\.
	internal static string NormalizeWindows(string path)
	{
		string text = path.Trim().Replace('/', '\\');
		bool share = text.StartsWith(@"\\", StringComparison.Ordinal);
		string body = string.Join("\\", text.Split('\\', StringSplitOptions.RemoveEmptyEntries));
		body = share ? @"\\" + body : body;
		return body.Length == 2 && body[1] == ':' ? body + "\\" : body;
	}

	// The folder this PC's backups live in: <destination>\Core\<machine>.
	internal static string MachineFolder(string destination, string? machine) => Path.Combine(destination, ProductFolder, MachineName(machine));

	// The PC's name as a folder name: letters, digits and dashes, at most 40; "pc" when nothing is left.
	internal static string MachineName(string? machine)
	{
		string clean = Regex.Replace(machine ?? "", "[^A-Za-z0-9-]", "-", RegexOptions.CultureInvariant).Trim('-');
		clean = Regex.Replace(clean, "-{2,}", "-", RegexOptions.CultureInvariant);
		if (clean.Length > 40) clean = clean[..40].TrimEnd('-');
		return clean.Length == 0 ? "pc" : clean;
	}

	internal static int ClampKeep(int keep) => Math.Clamp(keep, MinKeep, MaxKeep);

	// ---------- names and retention ----------

	internal static string FolderName(DateTimeOffset now) => now.ToLocalTime().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture) + "-" + Suffix;

	internal static bool ValidName(string? name) => name is not null && BackupName.IsMatch(name);

	// The backups to delete so that `keep` remain (newest by name); at least one is always kept; `protect` never goes.
	internal static IReadOnlyList<string> Expired(IEnumerable<string> names, int keep, IEnumerable<string>? protect = null)
	{
		var kept = new HashSet<string>(protect ?? Array.Empty<string>(), StringComparer.Ordinal);
		return names.Where(ValidName).OrderByDescending(name => name, StringComparer.Ordinal)
			.Skip(ClampKeep(keep)).Where(name => !kept.Contains(name)).ToList();
	}

	// ---------- the sources ----------

	// Steam's account id (the userdata folder name) from a SteamID64; null for anything that is not an individual account.
	internal static string? AccountId(string? steamId64)
	{
		if (!ulong.TryParse(steamId64, NumberStyles.None, CultureInfo.InvariantCulture, out ulong id)) return null;
		const ulong Base = 76561197960265728UL;
		if (id <= Base || id - Base > uint.MaxValue) return null;
		return (id - Base).ToString(CultureInfo.InvariantCulture);
	}

	internal static bool ValidAccountId(string? accountId) =>
		accountId is not null && uint.TryParse(accountId, NumberStyles.None, CultureInfo.InvariantCulture, out uint value) && value != 0
		&& value.ToString(CultureInfo.InvariantCulture) == accountId;

	// Every place a backup reads on this PC, from what the agent found: the user folders, Steam's folder and the signed-in
	// account (none: no Steam sources), EmuDeck's settings (savesPath; none: no saves source) and the emulators it located.
	internal static IReadOnlyList<ConsoleSource> Sources(string appData, string localAppData, string userProfile, string? steamRoot, string? accountId,
		IReadOnlyDictionary<string, string>? emuDeckSettings, IEnumerable<ConsoleEmulatorConfig>? emulators)
	{
		var sources = new List<ConsoleSource>();
		foreach (CoreDataRoot root in CoreDataBackup.Roots(appData, localAppData))
			sources.Add(new ConsoleSource("core-" + root.Key, root.Path, ConsoleSourceKind.Core, root.Key));
		if (!string.IsNullOrWhiteSpace(steamRoot) && ValidAccountId(accountId))
		{
			sources.Add(new ConsoleSource("steam-user-config", Path.Combine(steamRoot, "userdata", accountId!, "config"), ConsoleSourceKind.SteamUserConfig));
			sources.Add(new ConsoleSource("steam-controller-configs", Path.Combine(steamRoot, "steamapps", "common", "Steam Controller Configs", accountId!), ConsoleSourceKind.SteamControllerConfigs));
		}
		if (!string.IsNullOrWhiteSpace(userProfile))
		{
			sources.Add(new ConsoleSource("decky-settings", Path.Combine(userProfile, "homebrew", "settings"), ConsoleSourceKind.DeckySettings));
			sources.Add(new ConsoleSource("decky-data", Path.Combine(userProfile, "homebrew", "data"), ConsoleSourceKind.DeckyData));
		}
		if (!string.IsNullOrWhiteSpace(appData))
			sources.Add(new ConsoleSource("emudeck-settings", Path.Combine(appData, "EmuDeck"), ConsoleSourceKind.EmulatorConfig, Files: new[] { "settings.ps1" }));
		if (emuDeckSettings is not null && emuDeckSettings.TryGetValue("savesPath", out string? saves) && IsRootedAnywhere(saves))
			sources.Add(new ConsoleSource("emudeck-saves", saves.Trim(), ConsoleSourceKind.EmulatorSaves));
		foreach (ConsoleEmulatorConfig emulator in emulators ?? Array.Empty<ConsoleEmulatorConfig>())
		{
			string key = "emulator-" + emulator.Id.ToLowerInvariant();
			if (!Key.IsMatch(key) || emulator.Files.Count == 0 || !IsRootedAnywhere(emulator.Folder) || sources.Any(source => source.Key == key)) continue;
			sources.Add(new ConsoleSource(key, emulator.Folder, ConsoleSourceKind.EmulatorConfig, Files: emulator.Files.Distinct(StringComparer.OrdinalIgnoreCase).ToList(), SecretKeys: emulator.SecretKeys));
		}
		return sources;
	}

	private static bool IsRootedAnywhere(string? path) =>
		!string.IsNullOrWhiteSpace(path) && (Path.IsPathFullyQualified(path.Trim()) || Regex.IsMatch(path.Trim(), @"^([A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+)", RegexOptions.CultureInvariant));

	// ---------- restore decisions ----------

	// What happens to one backed-up file: a cleaned settings file goes back only where there is none (a key or sign-in
	// entered since stays); an identical file is left alone; anything else is written (its current version kept first).
	internal static ConsoleRestoreAction RestoreAction(bool sanitized, bool targetExists, string? targetSha256, string backupSha256)
	{
		if (sanitized && targetExists) return ConsoleRestoreAction.KeepCurrent;
		if (targetExists && string.Equals(targetSha256, backupSha256, StringComparison.OrdinalIgnoreCase)) return ConsoleRestoreAction.Unchanged;
		return ConsoleRestoreAction.Write;
	}

	// ---------- the file system ----------

	// Every file of a source with its decision, relative with '/', reparse points (junctions, links) not followed and
	// skipped folders not walked. Secrets are counted, never listed.
	internal static IReadOnlyList<(string Relative, ConsoleFileDecision Decision)> Walk(ConsoleSource source)
	{
		var result = new List<(string, ConsoleFileDecision)>();
		if (!Directory.Exists(source.Path)) return result;
		if (source.Kind == ConsoleSourceKind.EmulatorConfig && source.Files is { } listed)
		{
			// Only the named files: an emulator folder also holds the emulator itself.
			foreach (string file in listed)
			{
				string relative = Clean(file);
				string? path = SafeJoin(source.Path, relative);
				if (path is null) continue;
				try
				{
					var info = new FileInfo(path);
					if (info.Exists && !info.Attributes.HasFlag(FileAttributes.ReparsePoint)) result.Add((relative, Decide(source, relative)));
				}
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
			}
			return result;
		}
		var pending = new Stack<string>();
		pending.Push(source.Path);
		while (pending.Count > 0)
		{
			string folder = pending.Pop();
			IEnumerable<string> entries;
			try { entries = Directory.EnumerateFileSystemEntries(folder).ToList(); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { continue; }
			foreach (string entry in entries)
			{
				FileAttributes attributes;
				try { attributes = File.GetAttributes(entry); }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { continue; }
				if (attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
				string relative = Clean(Path.GetRelativePath(source.Path, entry));
				if (attributes.HasFlag(FileAttributes.Directory))
				{
					// A skipped folder is not even walked (a cache or a browser profile can hold thousands of files).
					if (Decide(source, relative + "/probe.json").Reason is not ("excluded-folder" or "path" or "core-rule")) pending.Push(entry);
				}
				else result.Add((relative, Decide(source, relative)));
			}
		}
		result.Sort((a, b) => StringComparer.OrdinalIgnoreCase.Compare(a.Item1, b.Item1));
		return result;
	}

	// One backup of every source into <machineFolder>\<yyyyMMdd-HHmmss>-console. Refused (nothing written) when the
	// data is larger than maxTotalBytes ("too-large"), the destination would keep less than MinimumFreeAfterCopy
	// ("no-space"), the destination cannot be created ("unreachable"), or a backup of that second exists ("exists"). A
	// file that cannot be read is left out and counted (Unreadable), never silently. The copy is hashed again before it
	// gets its name ("verify-failed" otherwise); then the newest `keep` complete backups stay.
	internal static ConsoleBackupResult Create(string machineFolder, IReadOnlyList<ConsoleSource> sources, DateTimeOffset now, int keep, string? coreVersion,
		Action<ConsoleProgress>? progress = null, CancellationToken cancellation = default, long maxFileBytes = DefaultMaxFileBytes,
		long maxTotalBytes = DefaultMaxTotalBytes, Func<string, long?>? freeBytes = null)
	{
		string name = FolderName(now);
		string? version = coreVersion is not null && Version3.IsMatch(coreVersion) ? coreVersion : null;
		progress?.Invoke(new ConsoleProgress("planning", 0, 0));
		var plan = new List<(ConsoleSource Source, string Relative, ConsoleFileAction Action, long Length)>();
		var skipped = new List<ManifestSkipped>();
		int secrets = 0;
		long total = 0;
		foreach (ConsoleSource source in sources)
		{
			if (!Key.IsMatch(source.Key)) continue;
			foreach ((string relative, ConsoleFileDecision decision) in Walk(source))
			{
				cancellation.ThrowIfCancellationRequested();
				if (decision.Action == ConsoleFileAction.Skip)
				{
					if (decision.Reason == "secret") secrets++;
					else if (decision.Reason is "media" or "binary-settings" or "not-listed") skipped.Add(new ManifestSkipped(source.Key, relative, decision.Reason, 0));
					continue;
				}
				long length;
				try { length = new FileInfo(Path.Combine(source.Path, relative)).Length; }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { skipped.Add(new ManifestSkipped(source.Key, relative, "unreadable", 0)); continue; }
				if (length > maxFileBytes) { skipped.Add(new ManifestSkipped(source.Key, relative, "large", length)); continue; }
				plan.Add((source, relative, decision.Action, length));
				total += length;
			}
		}
		if (total > maxTotalBytes) return new(false, "too-large", Detail: total.ToString(CultureInfo.InvariantCulture));
		try { Directory.CreateDirectory(machineFolder); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { return new(false, "unreachable"); }
		if ((freeBytes ?? FreeBytes)(machineFolder) is long free && free - total < MinimumFreeAfterCopy) return new(false, "no-space");
		string target = Path.Combine(machineFolder, name);
		if (Directory.Exists(target)) return new(false, "exists");
		string staging = Path.Combine(machineFolder, IncomingPrefix + Guid.NewGuid().ToString("N"));
		try
		{
			var files = new List<ManifestFile>();
			var sourceTotals = new Dictionary<string, (long Files, long Bytes)>(StringComparer.Ordinal);
			int sanitized = 0, unreadable = 0;
			long done = 0;
			foreach ((ConsoleSource source, string relative, ConsoleFileAction action, long length) in plan)
			{
				cancellation.ThrowIfCancellationRequested();
				progress?.Invoke(new ConsoleProgress("copying", done, total));
				string from = Path.Combine(source.Path, relative);
				string to = Path.Combine(new[] { staging, source.Key }.Concat(Split(relative)).ToArray());
				Directory.CreateDirectory(Path.GetDirectoryName(to)!);
				try
				{
					long size;
					string sha;
					bool clean = false;
					if (action == ConsoleFileAction.Sanitize)
					{
						byte[]? bytes = ReadShared(from, MaxSanitizeBytes);
						int removed = 0;
						byte[]? copy = bytes is null ? null : Sanitize(bytes, Path.GetFileName(relative), source.SecretKeys, out removed);
						if (copy is null) { skipped.Add(new ManifestSkipped(source.Key, relative, bytes is null ? "unreadable" : "not-parsed", length)); if (bytes is null) unreadable++; done += length; continue; }
						using (var output = new FileStream(to, FileMode.CreateNew, FileAccess.Write, FileShare.None))
						{
							output.Write(copy, 0, copy.Length);
							output.Flush(flushToDisk: true);
						}
						size = copy.Length;
						sha = Convert.ToHexString(SHA256.HashData(copy)).ToLowerInvariant();
						clean = removed > 0;
						if (clean) sanitized++;
					}
					else (size, sha) = CopyShared(from, to);
					files.Add(new ManifestFile(source.Key, relative, size, sha, clean));
					(long f, long b) = sourceTotals.TryGetValue(source.Key, out var seen) ? seen : (0, 0);
					sourceTotals[source.Key] = (f + 1, b + size);
				}
				catch (Exception error) when (error is IOException or UnauthorizedAccessException)
				{
					try { if (File.Exists(to)) File.Delete(to); } catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException) { }
					skipped.Add(new ManifestSkipped(source.Key, relative, "unreadable", length));
					unreadable++;
				}
				done += length;
			}
			var manifestSources = sources.Where(source => Key.IsMatch(source.Key)).Select(source =>
			{
				(long f, long b) = sourceTotals.TryGetValue(source.Key, out var seen) ? seen : (0, 0);
				return new ManifestSource(source.Key, source.Kind.ToString(), source.Path, f, b);
			}).ToList();
			var manifest = new Manifest(ManifestSchema, ManifestKind, now, version, MachineName(Environment.MachineName), true, manifestSources, files, skipped, secrets);
			Directory.CreateDirectory(staging);
			File.WriteAllText(Path.Combine(staging, ManifestName), JsonSerializer.Serialize(manifest, Json));
			progress?.Invoke(new ConsoleProgress("verifying", 0, files.Sum(file => file.Size)));
			ConsoleVerifyResult check = VerifyFolder(staging, progress, cancellation);
			if (!check.Ok) return new(false, "verify-failed", Detail: check.Detail ?? check.Code);
			Directory.Move(staging, target);
			Prune(machineFolder, keep, protect: new[] { name });
			return new(true, "ok", new ConsoleBackupInfo(name, target, now, files.Count, files.Sum(file => file.Size), version, sanitized, skipped.Count, unreadable));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			return new(false, "write-failed", Detail: error.GetType().Name);
		}
		finally
		{
			try { if (Directory.Exists(staging)) Directory.Delete(staging, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// Complete backups of this PC, newest first.
	internal static IReadOnlyList<ConsoleBackupInfo> List(string machineFolder)
	{
		var result = new List<ConsoleBackupInfo>();
		try
		{
			if (!Directory.Exists(machineFolder)) return result;
			foreach (string folder in Directory.EnumerateDirectories(machineFolder))
			{
				string name = Path.GetFileName(folder);
				if (!ValidName(name) || ReadManifest(folder) is not { Complete: true } manifest || manifest.Files is null) continue;
				result.Add(new ConsoleBackupInfo(name, folder, manifest.CreatedAt, manifest.Files.Count, manifest.Files.Sum(file => file.Size),
					manifest.CoreVersion is { } version && Version3.IsMatch(version) ? version : null, manifest.Files.Count(file => file.Sanitized),
					manifest.Skipped?.Count ?? 0, manifest.Skipped?.Count(item => item.Reason == "unreadable") ?? 0));
			}
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return result.OrderByDescending(info => info.Name, StringComparer.Ordinal).ToList();
	}

	// Every file the manifest lists is there with its size and SHA-256 ("unknown-backup", "bad-manifest", "missing",
	// "changed", "unreadable" otherwise).
	internal static ConsoleVerifyResult Verify(string machineFolder, string name, Action<ConsoleProgress>? progress = null, CancellationToken cancellation = default) =>
		!ValidName(name) ? new(false, "unknown-backup") : VerifyFolder(Path.Combine(machineFolder, name), progress, cancellation);

	private static ConsoleVerifyResult VerifyFolder(string folder, Action<ConsoleProgress>? progress, CancellationToken cancellation)
	{
		if (ReadManifest(folder) is not { Complete: true } manifest || manifest.Files is null) return new(false, "unknown-backup");
		if (manifest.Schema != ManifestSchema || manifest.Kind != ManifestKind) return new(false, "unknown-backup");
		long total = manifest.Files.Sum(file => file.Size), done = 0;
		foreach (ManifestFile file in manifest.Files)
		{
			cancellation.ThrowIfCancellationRequested();
			string? path = BackupPath(folder, file);
			if (path is null || file.Sha256 is null || !Hex64.IsMatch(file.Sha256)) return new(false, "bad-manifest", file.Source + "/" + file.Path);
			try
			{
				var info = new FileInfo(path);
				if (!info.Exists) return new(false, "missing", file.Source + "/" + file.Path);
				if (info.Length != file.Size || Hash(path) != file.Sha256) return new(false, "changed", file.Source + "/" + file.Path);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return new(false, "unreadable", file.Source + "/" + file.Path); }
			done += file.Size;
			progress?.Invoke(new ConsoleProgress("verifying", done, total));
		}
		return new(true, "ok");
	}

	// Removes complete backups beyond `keep` (the newest always stays), folders named like a backup without a complete
	// manifest once a complete one exists, and leftovers of an interrupted copy.
	internal static void Prune(string machineFolder, int keep, IEnumerable<string>? protect = null)
	{
		if (!Directory.Exists(machineFolder)) return;
		var names = Directory.EnumerateDirectories(machineFolder).Select(Path.GetFileName).OfType<string>().ToList();
		var complete = names.Where(name => ValidName(name) && ReadManifest(Path.Combine(machineFolder, name)) is { Complete: true }).ToList();
		var doomed = Expired(complete, keep, protect).ToList();
		if (complete.Count > 0) doomed.AddRange(names.Where(name => ValidName(name) && !complete.Contains(name)));
		doomed.AddRange(names.Where(name => name.StartsWith(IncomingPrefix, StringComparison.Ordinal)));
		foreach (string name in doomed.Distinct())
		{
			try { Directory.Delete(Path.Combine(machineFolder, name), recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// Puts backup `name` back. Steam and Core's agent must be stopped first (the caller's job: GamingMode.exe
	// console-restore). The backup is verified first ("damaged": nothing changes). The current version of every file about
	// to be replaced is copied to <safetyRoot>\<yyyyMMdd-HHmmss>-before-restore first ("no-safety-copy": nothing changes).
	// Each file is written beside its target, checked against the manifest's SHA-256 and moved over it ("partial" if one
	// fails: what was written stays, the safety copy holds the rest). Every written file is hashed once more at the end
	// ("verify-failed"). `currentSources`: source key -> folder on this PC now; a key that has no folder now is counted
	// (MissingSource) and left alone.
	internal static ConsoleRestoreResult Restore(string machineFolder, string name, IReadOnlyDictionary<string, string> currentSources, string safetyRoot,
		DateTimeOffset now, Action<ConsoleProgress>? progress = null, CancellationToken cancellation = default)
	{
		if (!ValidName(name)) return new(false, "unknown-backup");
		string folder = Path.Combine(machineFolder, name);
		if (ReadManifest(folder) is not { Complete: true } manifest || manifest.Files is null) return new(false, "unknown-backup");
		ConsoleVerifyResult check = VerifyFolder(folder, progress, cancellation);
		if (!check.Ok) return new(false, "damaged", Detail: check.Code);
		var writes = new List<(ManifestFile File, string Target, bool Exists)>();
		int unchanged = 0, keptCurrent = 0, missingSource = 0;
		foreach (ManifestFile file in manifest.Files)
		{
			cancellation.ThrowIfCancellationRequested();
			if (!currentSources.TryGetValue(file.Source, out string? root) || string.IsNullOrWhiteSpace(root)) { missingSource++; continue; }
			string? target = SafeJoin(root, file.Path);
			if (target is null) return new(false, "bad-manifest", Detail: file.Source + "/" + file.Path);
			bool exists = File.Exists(target);
			string? sha = null;
			if (exists && !file.Sanitized)
			{
				try { sha = Hash(target); }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { sha = null; }
			}
			switch (RestoreAction(file.Sanitized, exists, sha, file.Sha256!))
			{
				case ConsoleRestoreAction.KeepCurrent: keptCurrent++; break;
				case ConsoleRestoreAction.Unchanged: unchanged++; break;
				default: writes.Add((file, target, exists)); break;
			}
		}
		// The safety copy: the current version of everything about to be replaced, verified, before any write.
		string? safety = null;
		var replaced = writes.Where(item => item.Exists).ToList();
		if (replaced.Count > 0)
		{
			safety = Path.Combine(safetyRoot, now.ToLocalTime().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture) + "-before-restore");
			try
			{
				if (Directory.Exists(safety)) return new(false, "no-safety-copy", Detail: "exists");
				var saved = new List<ManifestFile>();
				long total = replaced.Sum(item => item.File.Size), done = 0;
				foreach ((ManifestFile file, string target, _) in replaced)
				{
					cancellation.ThrowIfCancellationRequested();
					string to = Path.Combine(new[] { safety, file.Source }.Concat(Split(file.Path)).ToArray());
					Directory.CreateDirectory(Path.GetDirectoryName(to)!);
					(long size, string sha) = CopyShared(target, to);
					saved.Add(new ManifestFile(file.Source, file.Path, size, sha, false));
					done += file.Size;
					progress?.Invoke(new ConsoleProgress("safety", done, total));
				}
				var safetyManifest = new Manifest(ManifestSchema, ManifestKind, now, null, MachineName(Environment.MachineName), true,
					saved.GroupBy(file => file.Source).Select(group => new ManifestSource(group.Key, "Safety", currentSources[group.Key], group.Count(), group.Sum(file => file.Size))).ToList(),
					saved, new List<ManifestSkipped>(), 0);
				File.WriteAllText(Path.Combine(safety, ManifestName), JsonSerializer.Serialize(safetyManifest, Json));
				if (!VerifyFolder(safety, null, cancellation).Ok) return new(false, "no-safety-copy", SafetyFolder: safety, Detail: "verify");
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{ return new(false, "no-safety-copy", SafetyFolder: safety, Detail: error.GetType().Name); }
		}
		int restored = 0;
		long all = writes.Sum(item => item.File.Size), written = 0;
		foreach ((ManifestFile file, string target, _) in writes)
		{
			cancellation.ThrowIfCancellationRequested();
			string temporary = target + ".core-restore-" + Guid.NewGuid().ToString("N") + ".tmp";
			try
			{
				Directory.CreateDirectory(Path.GetDirectoryName(target)!);
				File.Copy(BackupPath(folder, file)!, temporary, overwrite: false);
				if (Hash(temporary) != file.Sha256) return new(false, "partial", restored, unchanged, keptCurrent, missingSource, safety, file.Source + "/" + file.Path);
				File.Move(temporary, target, overwrite: true);
				restored++;
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{ return new(false, "partial", restored, unchanged, keptCurrent, missingSource, safety, file.Source + "/" + file.Path + ": " + error.GetType().Name); }
			finally { try { if (File.Exists(temporary)) File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
			written += file.Size;
			progress?.Invoke(new ConsoleProgress("restoring", written, all));
		}
		// Every restored file, read back from where it now is.
		long checkedBytes = 0;
		foreach ((ManifestFile file, string target, _) in writes)
		{
			try { if (Hash(target) != file.Sha256) return new(false, "verify-failed", restored, unchanged, keptCurrent, missingSource, safety, file.Source + "/" + file.Path); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{ return new(false, "verify-failed", restored, unchanged, keptCurrent, missingSource, safety, file.Source + "/" + file.Path); }
			checkedBytes += file.Size;
			progress?.Invoke(new ConsoleProgress("checking", checkedBytes, all));
		}
		return new(true, "restored", restored, unchanged, keptCurrent, missingSource, safety);
	}

	// Core 3.5.5 (Mark V milestone 2, "restore proof"; docs/eternal/BACKUP.md "Test restore"): backup `name` restored into a
	// scratch folder under `scratchRoot`, never over the live files: the backup is verified first ("damaged"), every file is
	// copied out of it the way a restore writes it and its SHA-256 checked against the manifest ("verify-failed"), and every
	// cleaned settings file must still parse and hold no credential setting ("parse-failed"). The scratch folder is removed
	// afterwards whatever happened; nothing on this PC outside it is written, and neither Steam nor the agent is touched.
	// "no-room" when the scratch drive cannot hold the copy (when it can tell). Counts only, never a file's content.
	internal static ConsoleTestRestoreResult TestRestore(string machineFolder, string name, string scratchRoot, DateTimeOffset now,
		Action<ConsoleProgress>? progress = null, CancellationToken cancellation = default, Func<string, long?>? freeBytes = null)
	{
		if (!ValidName(name)) return new(false, "unknown-backup");
		string folder = Path.Combine(machineFolder, name);
		if (ReadManifest(folder) is not { Complete: true } manifest || manifest.Files is null) return new(false, "unknown-backup");
		ConsoleVerifyResult check = VerifyFolder(folder, progress, cancellation);
		if (!check.Ok) return new(false, "damaged", Detail: check.Code);
		long total = manifest.Files.Sum(file => file.Size);
		string scratch = Path.Combine(scratchRoot, "test-" + now.ToLocalTime().ToString("yyyyMMdd-HHmmss", CultureInfo.InvariantCulture) + "-" + Guid.NewGuid().ToString("N")[..8]);
		int files = 0, cleaned = 0, parsed = 0;
		long bytes = 0;
		try
		{
			Directory.CreateDirectory(scratchRoot);
			if ((freeBytes ?? FreeBytes)(scratchRoot) is long free && free < total + MinimumFreeAfterCopy) return new(false, "no-room", Files: 0, Bytes: total);
			Directory.CreateDirectory(scratch);
			foreach (ManifestFile file in manifest.Files)
			{
				cancellation.ThrowIfCancellationRequested();
				string? from = BackupPath(folder, file);
				string? to = file.Source is { } source && Key.IsMatch(source) ? SafeJoin(Path.Combine(scratch, source), file.Path) : null;
				if (from is null || to is null) return new(false, "bad-manifest", files, cleaned, parsed, bytes, Detail: file.Source + "/" + file.Path);
				Directory.CreateDirectory(Path.GetDirectoryName(to)!);
				(long size, string sha) = CopyShared(from, to);
				if (size != file.Size || sha != file.Sha256) return new(false, "verify-failed", files, cleaned, parsed, bytes, Detail: file.Source + "/" + file.Path);
				files++;
				bytes += size;
				if (file.Sanitized)
				{
					cleaned++;
					byte[]? read = ReadShared(to, MaxSanitizeBytes);
					// Parses as the backup read it (JSON, or plain settings text), and nothing named like a credential is left.
					if (read is null || Sanitize(read, Path.GetFileName(to), null, out int left) is null || left != 0)
						return new(false, "parse-failed", files, cleaned, parsed, bytes, Detail: file.Source + "/" + file.Path);
					parsed++;
				}
				progress?.Invoke(new ConsoleProgress("test-restoring", bytes, total));
			}
			int sources = manifest.Files.Select(file => file.Source).Distinct(StringComparer.Ordinal).Count();
			return new(true, "would-restore", files, cleaned, parsed, bytes, sources);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{ return new(false, "write-failed", files, cleaned, parsed, bytes, Detail: error.GetType().Name); }
		finally
		{
			try { if (Directory.Exists(scratch)) Directory.Delete(scratch, recursive: true); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
	}

	// The source keys a backup holds (for the restore to map them to this PC's folders).
	internal static IReadOnlyList<string> SourceKeys(string machineFolder, string name) =>
		ValidName(name) && ReadManifest(Path.Combine(machineFolder, name)) is { Complete: true } manifest
			? manifest.Sources.Select(source => source.Key).Where(key => Key.IsMatch(key)).ToList() : Array.Empty<string>();

	// ---------- helpers ----------

	private static string[] Split(string relative) => relative.Split(new[] { '\\', '/' }, StringSplitOptions.RemoveEmptyEntries);

	private static string Clean(string relative) => string.Join("/", Split(relative));

	// root + relative, or null when relative could leave root (.., a drive, a colon, a rooted path).
	internal static string? SafeJoin(string root, string? relative)
	{
		if (string.IsNullOrEmpty(relative)) return null;
		string[] parts = Split(relative);
		if (parts.Length == 0 || parts.Any(part => part is "." or ".." || part.Contains(':') || part.Contains('\0'))) return null;
		if (relative.StartsWith('/') || relative.StartsWith('\\')) return null;
		return Path.Combine(new[] { root }.Concat(parts).ToArray());
	}

	private static string? BackupPath(string folder, ManifestFile file) =>
		file.Source is { } source && Key.IsMatch(source) ? SafeJoin(Path.Combine(folder, source), file.Path) : null;

	private static (long Length, string Sha256) CopyShared(string source, string destination)
	{
		long length;
		string sha;
		using (var input = new FileStream(source, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
		using (var output = new FileStream(destination, FileMode.CreateNew, FileAccess.Write, FileShare.None))
		using (var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256))
		{
			var buffer = new byte[256 * 1024];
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
		try { File.SetLastWriteTimeUtc(destination, File.GetLastWriteTimeUtc(source)); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return (length, sha);
	}

	private static byte[]? ReadShared(string path, int maximum)
	{
		try
		{
			using var input = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			if (input.Length > maximum) return null;
			using var memory = new MemoryStream();
			input.CopyTo(memory);
			return memory.ToArray();
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	internal static string Hash(string path)
	{
		using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
		return Convert.ToHexString(SHA256.HashData(stream)).ToLowerInvariant();
	}

	private static long? FreeBytes(string path)
	{
		try { return Path.GetPathRoot(Path.GetFullPath(path)) is { Length: > 0 } drive && !drive.StartsWith(@"\\", StringComparison.Ordinal) ? new DriveInfo(drive).AvailableFreeSpace : null; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { return null; }
	}

	private static Manifest? ReadManifest(string folder)
	{
		try
		{
			string path = Path.Combine(folder, ManifestName);
			if (!File.Exists(path) || new FileInfo(path).Length > 256L * 1024 * 1024) return null;
			return JsonSerializer.Deserialize<Manifest>(File.ReadAllText(path), Json);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	private sealed record ManifestSource(string Key, string Kind, string Path, long Files, long Bytes);

	private sealed record ManifestFile(string Source, string Path, long Size, string? Sha256, bool Sanitized);

	private sealed record ManifestSkipped(string Source, string Path, string Reason, long Size);

	private sealed record Manifest(int Schema, string Kind, DateTimeOffset CreatedAt, string? CoreVersion, string Machine, bool Complete,
		IReadOnlyList<ManifestSource> Sources, IReadOnlyList<ManifestFile>? Files, IReadOnlyList<ManifestSkipped>? Skipped, int SecretsLeftOut);

	private static readonly JsonSerializerOptions Json = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}

// The agent's settings for the console backup (%APPDATA%\GamingMode\console-backup.json, written only by the agent):
// where backups go and how many are kept. 3.5.1 also carries the switch for component updates (off by default,
// docs/eternal/UPDATES.md "Smaller updates").
internal sealed record ConsoleBackupSettings(string? Destination = null, int Keep = ConsoleBackup.DefaultKeep, bool ComponentUpdates = false)
{
	internal const string FileName = "console-backup.json";

	internal static ConsoleBackupSettings Read(string configDirectory)
	{
		try
		{
			string path = Path.Combine(configDirectory, FileName);
			if (!File.Exists(path) || new FileInfo(path).Length > 16 * 1024) return new();
			var value = JsonSerializer.Deserialize<ConsoleBackupSettings>(File.ReadAllText(path), Options);
			return value is null ? new() : value with { Keep = ConsoleBackup.ClampKeep(value.Keep == 0 ? ConsoleBackup.DefaultKeep : value.Keep), Destination = string.IsNullOrWhiteSpace(value.Destination) ? null : value.Destination.Trim() };
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return new(); }
	}

	internal static void Write(string configDirectory, ConsoleBackupSettings settings)
	{
		Directory.CreateDirectory(configDirectory);
		AtomicFile.WriteAllText(Path.Combine(configDirectory, FileName), JsonSerializer.Serialize(settings with { Keep = ConsoleBackup.ClampKeep(settings.Keep) }, Options));
	}

	private static readonly JsonSerializerOptions Options = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}

// The hand-off from the agent to GamingMode.exe console-restore (%APPDATA%\GamingMode\console-restore-request.json), and
// what that run did (console-restore-result.json), read by Big Picture after Core comes back.
internal sealed record ConsoleRestoreRequest(string Name, string MachineFolder, int AgentProcessId, IReadOnlyList<string> AgentArguments, DateTimeOffset At);

internal sealed record ConsoleRestoreRecord(string Name, bool Ok, string Code, DateTimeOffset At, int Restored, int Unchanged, int KeptCurrent, bool SafetyCopy);

internal static class ConsoleRestoreHandoff
{
	internal const string RequestName = "console-restore-request.json";
	internal const string ResultName = "console-restore-result.json";
	internal const string Command = "console-restore";
	// A request older than this is not acted on (a crash between the agent's hand-off and the restore run).
	internal static readonly TimeSpan RequestFresh = TimeSpan.FromMinutes(5);
	// How long a result is news for Big Picture.
	internal static readonly TimeSpan ResultFresh = TimeSpan.FromHours(6);
	private static readonly string[] Codes = { "restored", "damaged", "no-safety-copy", "partial", "verify-failed", "unknown-backup", "bad-manifest", "agent-running", "steam-running", "stale", "unexpected" };
	private static readonly string[] AllowedArguments = { "agent", "shell" };

	internal static void WriteRequest(string configDirectory, ConsoleRestoreRequest request)
	{
		Directory.CreateDirectory(configDirectory);
		AtomicFile.WriteAllText(Path.Combine(configDirectory, RequestName), JsonSerializer.Serialize(request, Options));
	}

	// The request, once: it is removed as it is read. Null when missing, stale, or not a valid backup name.
	internal static ConsoleRestoreRequest? TakeRequest(string configDirectory, DateTimeOffset now)
	{
		string path = Path.Combine(configDirectory, RequestName);
		try
		{
			if (!File.Exists(path) || new FileInfo(path).Length > 16 * 1024) return null;
			var request = JsonSerializer.Deserialize<ConsoleRestoreRequest>(File.ReadAllText(path), Options);
			if (request is null || !ConsoleBackup.ValidName(request.Name) || string.IsNullOrWhiteSpace(request.MachineFolder)) return null;
			if (now - request.At > RequestFresh || request.At - now > TimeSpan.FromMinutes(1)) return null;
			return request with { AgentArguments = RestartArguments(request.AgentArguments) };
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
		finally { try { if (File.Exists(path)) File.Delete(path); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
	}

	// What the agent is started with again: its own entry ("agent" or "shell") and nothing else (never "--boot": the boot
	// sequence belongs to a cold start).
	internal static IReadOnlyList<string> RestartArguments(IEnumerable<string>? arguments)
	{
		string? first = arguments?.FirstOrDefault(argument => AllowedArguments.Contains(argument, StringComparer.OrdinalIgnoreCase));
		return new[] { first?.ToLowerInvariant() ?? "agent" };
	}

	internal static void WriteResult(string configDirectory, ConsoleRestoreRecord record)
	{
		Directory.CreateDirectory(configDirectory);
		AtomicFile.WriteAllText(Path.Combine(configDirectory, ResultName), JsonSerializer.Serialize(record with { Code = Codes.Contains(record.Code) ? record.Code : "unexpected" }, Options));
	}

	internal static ConsoleRestoreRecord? ReadResult(string configDirectory, DateTimeOffset now)
	{
		try
		{
			string path = Path.Combine(configDirectory, ResultName);
			if (!File.Exists(path) || new FileInfo(path).Length > 16 * 1024) return null;
			var record = JsonSerializer.Deserialize<ConsoleRestoreRecord>(File.ReadAllText(path), Options);
			if (record is null || !ConsoleBackup.ValidName(record.Name) || !Codes.Contains(record.Code)) return null;
			return now - record.At <= ResultFresh && record.At - now <= TimeSpan.FromMinutes(5) ? record : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return null; }
	}

	private static readonly JsonSerializerOptions Options = new() { WriteIndented = true, PropertyNamingPolicy = JsonNamingPolicy.CamelCase };
}
