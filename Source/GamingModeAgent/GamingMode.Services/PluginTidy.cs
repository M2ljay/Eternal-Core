using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.3.12: Core Health flags stale or duplicate Decky plugins in homebrew\plugins and offers to move them
// out of the way, only after the user confirms (docs/eternal/CORE-HEALTH.md, "Stale or duplicate plugins").
//
// Two copies of one plugin both load in Decky and fight over the same routes, settings and hotkeys; an old upstream
// plugin beside the user's fork does the same. Flagged:
// - Copy: a folder named like a copy ("Now Playing - Copy", "Forge (2)", "Discord.bak") of a folder that exists, or
//   with the same plugin name as one.
// - OlderForkFolder: an older folder of one of the user's own forks (Source/Shared/ProtectedPluginForks.json) beside
//   the fork's current one ("Now Playing Plus" beside "Awesome Mix").
// - Replaced: the upstream plugin a fork replaces, beside the fork ("Now Playing" beside "Awesome Mix", an upstream
//   "RomM-Dock" without the fork's version marker beside "The Collector").
// - Orphan (3.3.18): a folder with no plugin.json at all, which Decky never loads (on Vonn's PC "yes", holding only
//   ytmusic_service.py and a vendor\ tree: a stray copy of the music plugin's backend, 22 MB). Never a fork's folder
//   (recognised by its markers), never Core's own, never a hidden one (".git").
// Never flagged, never moved: a fork's current folder (its own release folder, the one named after the fork's display
// name, or its only or uniquely named install). A fork with two folders and no clear current one is left alone. A
// renamed fork's old folder beside its own (romm-dock beside eternal-collector) is left to the fork-renames row
// (PluginRetirement.cs), which waits for the fork's migration (3.4.2).
//
// Removal moves each folder to homebrew\plugins-removed\<folder>-<yyyyMMdd-HHmmss> on the same drive (3.3.18; a
// rename: recoverable by moving it back; "-2", "-3"... when that name is taken), never deletes. A folder whose plugin
// Decky has loaded (the names Quick Access sends with the action) is skipped and named in the answer: Decky must not be
// running what is moved. The action id carries a token of exactly what the user saw ("plugins-tidy-<token>"); when the
// folders changed since, nothing moves. Pure apart from Read (manifests) and Move (renames), both tested on Linux.
internal enum PluginTidyKind { Copy, OlderForkFolder, Replaced, Orphan }

internal sealed record PluginFolderInfo(string Folder, string? PluginName, string? ForkId, bool HasManifest = true);

internal sealed record PluginTidyFinding(string Folder, PluginTidyKind Kind, string Kept);

internal sealed record PluginTidyMove(IReadOnlyList<string> Moved, IReadOnlyList<string> Failed, string? Destination, string Result)
{
	// 3.3.18: the folders left where they are because Decky has their plugin loaded, and where each moved folder went.
	public IReadOnlyList<string> Skipped { get; init; } = Array.Empty<string>();
	public IReadOnlyList<string> Targets { get; init; } = Array.Empty<string>();
}

internal static class PluginTidyPolicy
{
	internal const string ActionPrefix = "plugins-tidy-";
	internal const string RemovedFolderName = "plugins-removed";
	internal const int MaxFolders = 200;

	// Upstream plugins a fork replaces whose names are not in the fork's own list (the store must keep offering them
	// where the fork is not installed, so they cannot go into ProtectedPluginForks.json).
	private static readonly Dictionary<string, string[]> Predecessors = new(StringComparer.OrdinalIgnoreCase)
	{
		["eternal-mix"] = new[] { "Now Playing" },
	};

	private static readonly string[] CoreFolders = { "gaming-mode", "Playhub" };

	private static readonly Regex CopyName = new(
		@"^(?<base>.+?)(?:\s*-\s*(?:copy|copia|copie|kopie|копия|копія)(?:\s*\(\d+\))?|\s+\(\d+\)|\s+copy(?:\s*\d+)?|\.(?:bak|old|backup))$",
		RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

	private static readonly Regex Action = new("^plugins-tidy-[0-9a-f]{8}$", RegexOptions.CultureInvariant);

	internal static bool IsAction(string id) => Action.IsMatch(id);

	// 3.4.8: `renamed` are the folders the Renamed plugins row already lists (ForkRenameCleanupPolicy.Plan): they are its
	// to put away and never also count here (Weather-Project was "Duplicate plugins: 1" and "Old folders to put away: 1",
	// two buttons, Needs attention one too high). The same list goes to Move, so the token matches.
	internal static IReadOnlyList<PluginTidyFinding> Find(IReadOnlyList<PluginFolderInfo> folders, IReadOnlyList<ProtectedPluginFork> forks,
		IReadOnlyCollection<string>? renamed = null)
	{
		var findings = new List<PluginTidyFinding>();
		var byName = folders.ToDictionary(item => item.Folder, StringComparer.OrdinalIgnoreCase);
		var flagged = new HashSet<string>(renamed ?? Array.Empty<string>(), StringComparer.OrdinalIgnoreCase);
		var current = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		// 3.4.8: a fork's own release folder (eternal-assemble, eternal-mix...) is never flagged, even when it could not be
		// identified this round (an unreadable plugin.json): the tidy must never put a fork's current folder away.
		foreach (ProtectedPluginFork fork in forks.Where(fork => fork.Folder.Length > 0))
			if (byName.ContainsKey(fork.Folder)) current.Add(byName[fork.Folder].Folder);

		// A fork's current folder is decided first: it is never flagged, not even when named like a copy.
		var currentByFork = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
		foreach (ProtectedPluginFork fork in forks)
		{
			var installs = folders.Where(item => string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase)).ToList();
			if (installs.Count == 0) continue;
			// 3.4.2: the fork's own folder (what its releases install) first, then the one named after it.
			PluginFolderInfo? chosen = installs.FirstOrDefault(item => fork.Folder.Length > 0 && item.Folder.Equals(fork.Folder, StringComparison.OrdinalIgnoreCase))
				?? installs.FirstOrDefault(item => item.Folder.Equals(fork.DisplayName, StringComparison.OrdinalIgnoreCase));
			if (chosen is null && installs.Count == 1) chosen = installs[0];
			// A copy of the fork's folder never makes it unclear which one is current.
			var originals = installs.Where(item => !CopyName.IsMatch(item.Folder)).ToList();
			if (chosen is null && originals.Count == 1) chosen = originals[0];
			if (chosen is null)
			{
				var named = installs.Where(item => string.Equals(item.PluginName, fork.DisplayName, StringComparison.OrdinalIgnoreCase)).ToList();
				if (named.Count == 1) chosen = named[0];
			}
			if (chosen is null) { foreach (var item in installs) current.Add(item.Folder); continue; } // unclear: hands off
			currentByFork[fork.Id] = chosen.Folder;
			current.Add(chosen.Folder);
		}

		foreach (PluginFolderInfo item in folders)
		{
			if (current.Contains(item.Folder) || flagged.Contains(item.Folder)) continue;
			Match copy = CopyName.Match(item.Folder);
			if (!copy.Success) continue;
			string baseName = copy.Groups["base"].Value.Trim();
			string? kept = byName.ContainsKey(baseName) ? byName[baseName].Folder
				: item.PluginName is { Length: > 0 } name ? folders.FirstOrDefault(other => other.Folder != item.Folder && !CopyName.IsMatch(other.Folder)
					&& string.Equals(other.PluginName, name, StringComparison.OrdinalIgnoreCase))?.Folder : null;
			if (kept is null) continue;
			findings.Add(new PluginTidyFinding(item.Folder, PluginTidyKind.Copy, kept));
			flagged.Add(item.Folder);
		}

		foreach (ProtectedPluginFork fork in forks)
		{
			if (!currentByFork.TryGetValue(fork.Id, out string? kept)) continue;
			var names = fork.PluginNames.Concat(fork.Folders).Concat(Predecessors.TryGetValue(fork.Id, out string[]? older) ? older : Array.Empty<string>())
				.ToHashSet(StringComparer.OrdinalIgnoreCase);
			foreach (PluginFolderInfo item in folders)
			{
				if (current.Contains(item.Folder) || flagged.Contains(item.Folder) || CoreFolders.Contains(item.Folder, StringComparer.OrdinalIgnoreCase)) continue;
				// 3.4.2: a renamed fork's old folder beside its own is the fork-renames row's (it waits for the fork's migration).
				if (string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase) && kept.Equals(fork.Folder, StringComparison.OrdinalIgnoreCase)
					&& fork.LegacyFolders.Contains(item.Folder, StringComparer.OrdinalIgnoreCase)) continue;
				if (string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase))
				{
					findings.Add(new PluginTidyFinding(item.Folder, PluginTidyKind.OlderForkFolder, kept));
					flagged.Add(item.Folder);
				}
				else if (item.ForkId is null && (names.Contains(item.Folder) || (item.PluginName is { Length: > 0 } name && names.Contains(name))))
				{
					findings.Add(new PluginTidyFinding(item.Folder, PluginTidyKind.Replaced, kept));
					flagged.Add(item.Folder);
				}
			}
		}
		// 3.3.18: orphans. No plugin.json: Decky never loads it. A fork's folder (its markers name it), Core's own folders, a
		// hidden folder and anything already flagged or current are never orphans.
		foreach (PluginFolderInfo item in folders)
		{
			if (item.HasManifest || item.ForkId is not null || current.Contains(item.Folder) || flagged.Contains(item.Folder)) continue;
			if (CoreFolders.Contains(item.Folder, StringComparer.OrdinalIgnoreCase) || item.Folder.StartsWith('.')) continue;
			findings.Add(new PluginTidyFinding(item.Folder, PluginTidyKind.Orphan, ""));
			flagged.Add(item.Folder);
		}
		return findings.OrderBy(finding => finding.Folder, StringComparer.OrdinalIgnoreCase).ToList();
	}

	// FNV-1a over what the user is shown: a different set of folders gives a different token.
	internal static string Token(IReadOnlyList<PluginTidyFinding> findings)
	{
		uint hash = 2166136261;
		foreach (PluginTidyFinding finding in findings.OrderBy(item => item.Folder, StringComparer.OrdinalIgnoreCase))
			foreach (char c in finding.Folder.ToLowerInvariant() + "|" + finding.Kind + "|" + finding.Kept.ToLowerInvariant() + "\n")
			{
				hash ^= c;
				hash *= 16777619;
			}
		return hash.ToString("x8");
	}

	internal static HealthRow Row(IReadOnlyList<PluginTidyFinding> findings, Func<string, long?>? size = null)
	{
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["items"] = findings.Select(finding => new Dictionary<string, object?>
			{
				["folder"] = finding.Folder, ["kind"] = Code(finding.Kind), ["kept"] = finding.Kept,
				// 3.3.18: the folder's size on disk (bytes), when it could be measured.
				["bytes"] = size?.Invoke(finding.Folder),
			}).ToList(),
		};
		if (findings.Count == 0) return new HealthRow("plugin-tidy", HealthLevel.Ok, "none", data);
		data["fix"] = ActionPrefix + Token(findings);
		return new HealthRow("plugin-tidy", HealthLevel.Attention, "found", data);
	}

	internal static string Code(PluginTidyKind kind) => kind switch
	{
		PluginTidyKind.Copy => "copy",
		PluginTidyKind.OlderForkFolder => "older-fork",
		PluginTidyKind.Orphan => "orphan",
		_ => "replaced",
	};

	// ---------- the file system ----------

	// One entry per folder in homebrew\plugins: its plugin.json name and the fork it is, read by PluginForkProtection.
	internal static IReadOnlyList<PluginFolderInfo> Read(string pluginsPath, IReadOnlyList<ProtectedPluginFork> forks)
	{
		var result = new List<PluginFolderInfo>();
		if (string.IsNullOrWhiteSpace(pluginsPath) || !Directory.Exists(pluginsPath)) return result;
		foreach (string folder in Directory.EnumerateDirectories(pluginsPath).Take(MaxFolders))
		{
			try
			{
				if (new DirectoryInfo(folder).Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
				ProtectedForkInstall? fork = PluginForkProtection.Identify(folder, forks);
				string manifest = Path.Combine(folder, "plugin.json");
				result.Add(new PluginFolderInfo(Path.GetFileName(folder), ReadName(manifest), fork?.Fork.Id, File.Exists(manifest)));
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		return result;
	}

	// 3.3.18: a folder's size (bytes): its files, symbolic links and junctions not followed, at most MaxSizeEntries entries
	// (a larger tree answers what was counted). Null when the folder cannot be read at all.
	internal const int MaxSizeEntries = 200_000;
	// 3.3.19: Core Health answered "Core's service is not answering" on Vonn's PC: the leftover "yes" folder holds a
	// large tree, and measuring it inside GET /health outlasted Quick Access's 8-second wait. The size is now measured
	// within a short budget; a tree that needs longer is measured once in the background, and Health shows its size
	// from the next answer on (cached until the folder changes).
	internal static readonly TimeSpan SizeBudget = TimeSpan.FromMilliseconds(750);
	private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, (DateTime Stamp, long? Size)> SizeCache = new(StringComparer.OrdinalIgnoreCase);
	private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, byte> Measuring = new(StringComparer.OrdinalIgnoreCase);
	internal static long? CachedFolderSize(string path)
	{
		DateTime stamp;
		try { if (!Directory.Exists(path)) return null; stamp = Directory.GetLastWriteTimeUtc(path); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
		if (SizeCache.TryGetValue(path, out var cached) && cached.Stamp == stamp) return cached.Size;
		long? quick = FolderSize(path, SizeBudget);
		if (quick is not null) { SizeCache[path] = (stamp, quick); return quick; }
		if (Measuring.TryAdd(path, 0))
		{
			_ = Task.Run(() =>
			{
				try { SizeCache[path] = (stamp, FolderSize(path)); }
				finally { Measuring.TryRemove(path, out _); }
			});
		}
		return null;
	}

	// A budget, when given, makes a tree that takes longer answer null (not measured) instead of a partial count.
	internal static long? FolderSize(string path, TimeSpan? budget = null)
	{
		try
		{
			if (!Directory.Exists(path)) return null;
			var clock = System.Diagnostics.Stopwatch.StartNew();
			long total = 0;
			int seen = 0;
			var pending = new Stack<string>();
			pending.Push(path);
			while (pending.Count > 0 && seen < MaxSizeEntries)
			{
				if (budget is { } limit && clock.Elapsed > limit) return null;
				string folder = pending.Pop();
				IEnumerable<string> entries;
				try { entries = Directory.EnumerateFileSystemEntries(folder).ToList(); }
				catch (Exception error) when (error is IOException or UnauthorizedAccessException) { continue; }
				foreach (string entry in entries)
				{
					if (++seen > MaxSizeEntries) break;
					try
					{
						var info = new FileInfo(entry);
						if (info.Attributes.HasFlag(FileAttributes.ReparsePoint)) continue;
						if (info.Attributes.HasFlag(FileAttributes.Directory)) pending.Push(entry);
						else total += info.Length;
					}
					catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
				}
			}
			return total;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// 3.3.18: where a folder goes: plugins-removed\<folder>-<yyyyMMdd-HHmmss>, then -2, -3... while that name is taken.
	internal static string? RemovedTarget(string removedRoot, string folder, DateTimeOffset now, Func<string, bool>? taken = null)
	{
		taken ??= candidate => Directory.Exists(candidate) || File.Exists(candidate);
		string stem = Path.Combine(removedRoot, folder + "-" + now.ToLocalTime().ToString("yyyyMMdd-HHmmss", System.Globalization.CultureInfo.InvariantCulture));
		if (!taken(stem)) return stem;
		for (int n = 2; n < 1000; n++) if (!taken(stem + "-" + n)) return stem + "-" + n;
		return null;
	}

	private static string? ReadName(string path)
	{
		try
		{
			var info = new FileInfo(path);
			if (!info.Exists || info.Length > 256 * 1024) return null;
			byte[] bytes = File.ReadAllBytes(path);
			// 3.3.18: a plugin.json saved with a UTF-8 byte order mark (Windows editors) read as no name at all.
			ReadOnlyMemory<byte> json = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF ? bytes.AsMemory(3) : bytes;
			using var document = System.Text.Json.JsonDocument.Parse(json);
			return document.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object && document.RootElement.TryGetProperty("name", out var name)
				&& name.ValueKind == System.Text.Json.JsonValueKind.String ? name.GetString()?.Trim() : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Text.Json.JsonException) { return null; }
	}

	// Moves exactly the flagged folders, only when the token still matches what is on disk now. Never deletes; never moves
	// a fork's current folder (Find excludes them, and each folder is checked again here). 3.3.18: each folder goes to
	// plugins-removed\<folder>-<stamp>; a folder whose plugin.json name is among `loaded` (the plugins Decky has loaded,
	// sent by Quick Access) is skipped and named in Skipped.
	internal static PluginTidyMove Move(string pluginsPath, string actionId, IReadOnlyList<ProtectedPluginFork> forks, DateTimeOffset now,
		IReadOnlyCollection<string>? loaded = null, IReadOnlyCollection<string>? renamed = null)
	{
		if (!IsAction(actionId)) return new(Array.Empty<string>(), Array.Empty<string>(), null, "unknown-action");
		IReadOnlyList<PluginFolderInfo> folders = Read(pluginsPath, forks);
		IReadOnlyList<PluginTidyFinding> findings = Find(folders, forks, renamed);
		if (findings.Count == 0) return new(Array.Empty<string>(), Array.Empty<string>(), null, "nothing-to-move");
		if (ActionPrefix + Token(findings) != actionId) return new(Array.Empty<string>(), Array.Empty<string>(), null, "changed");
		string root = Path.GetDirectoryName(Path.TrimEndingDirectorySeparator(Path.GetFullPath(pluginsPath)))!;
		string removed = Path.Combine(root, RemovedFolderName);
		var keep = forks.SelectMany(fork => folders.Where(item => string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase))
			.Where(item => item.Folder.Equals(fork.DisplayName, StringComparison.OrdinalIgnoreCase)).Select(item => item.Folder))
			.Concat(forks.Where(fork => fork.Folder.Length > 0).Select(fork => fork.Folder))
			.ToHashSet(StringComparer.OrdinalIgnoreCase);
		var running = new HashSet<string>((loaded ?? Array.Empty<string>()).Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name.Trim()), StringComparer.OrdinalIgnoreCase);
		var byFolder = folders.ToDictionary(item => item.Folder, StringComparer.OrdinalIgnoreCase);
		var moved = new List<string>();
		var failed = new List<string>();
		var skipped = new List<string>();
		var targets = new List<string>();
		foreach (PluginTidyFinding finding in findings)
		{
			if (keep.Contains(finding.Folder) || finding.Folder.IndexOfAny(new[] { '/', '\\' }) >= 0 || finding.Folder is "." or "..") { failed.Add(finding.Folder); continue; }
			string? name = byFolder.TryGetValue(finding.Folder, out PluginFolderInfo? info) ? info.PluginName : null;
			if (name is { Length: > 0 } && running.Contains(name)) { skipped.Add(finding.Folder); continue; }
			try
			{
				Directory.CreateDirectory(removed);
				string? target = RemovedTarget(removed, finding.Folder, now);
				if (target is null) { failed.Add(finding.Folder); continue; }
				Directory.Move(Path.Combine(pluginsPath, finding.Folder), target);
				moved.Add(finding.Folder);
				targets.Add(target);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { failed.Add(finding.Folder); }
		}
		string result = failed.Count == 0 && skipped.Count == 0 ? "moved" : moved.Count > 0 ? "partial" : skipped.Count > 0 && failed.Count == 0 ? "skipped-loaded" : "failed";
		return new(moved, failed, moved.Count > 0 ? removed : null, result) { Skipped = skipped, Targets = targets };
	}
}
