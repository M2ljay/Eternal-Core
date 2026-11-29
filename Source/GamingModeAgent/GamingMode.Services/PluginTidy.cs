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
// Never flagged, never moved: a fork's current folder (the one named after the fork's display name, or its only or
// uniquely named install). A fork with two folders and no clear current one is left alone.
//
// Removal moves a folder to homebrew\plugins-removed\<stamp>\ on the same drive (a rename: recoverable by moving it
// back), never deletes. The action id carries a token of exactly what the user saw ("plugins-tidy-<token>"); when the
// folders changed since, nothing moves. Pure apart from Read (manifests) and Move (renames), both tested on Linux.
internal enum PluginTidyKind { Copy, OlderForkFolder, Replaced }

internal sealed record PluginFolderInfo(string Folder, string? PluginName, string? ForkId);

internal sealed record PluginTidyFinding(string Folder, PluginTidyKind Kind, string Kept);

internal sealed record PluginTidyMove(IReadOnlyList<string> Moved, IReadOnlyList<string> Failed, string? Destination, string Result);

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

	internal static IReadOnlyList<PluginTidyFinding> Find(IReadOnlyList<PluginFolderInfo> folders, IReadOnlyList<ProtectedPluginFork> forks)
	{
		var findings = new List<PluginTidyFinding>();
		var byName = folders.ToDictionary(item => item.Folder, StringComparer.OrdinalIgnoreCase);
		var flagged = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		var current = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

		// A fork's current folder is decided first: it is never flagged, not even when named like a copy.
		var currentByFork = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
		foreach (ProtectedPluginFork fork in forks)
		{
			var installs = folders.Where(item => string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase)).ToList();
			if (installs.Count == 0) continue;
			PluginFolderInfo? chosen = installs.FirstOrDefault(item => item.Folder.Equals(fork.DisplayName, StringComparison.OrdinalIgnoreCase));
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
			if (current.Contains(item.Folder)) continue;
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

	internal static HealthRow Row(IReadOnlyList<PluginTidyFinding> findings)
	{
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["items"] = findings.Select(finding => new Dictionary<string, object?>
			{
				["folder"] = finding.Folder, ["kind"] = Code(finding.Kind), ["kept"] = finding.Kept,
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
				result.Add(new PluginFolderInfo(Path.GetFileName(folder), ReadName(Path.Combine(folder, "plugin.json")), fork?.Fork.Id));
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		return result;
	}

	private static string? ReadName(string path)
	{
		try
		{
			var info = new FileInfo(path);
			if (!info.Exists || info.Length > 256 * 1024) return null;
			using var document = System.Text.Json.JsonDocument.Parse(File.ReadAllBytes(path));
			return document.RootElement.ValueKind == System.Text.Json.JsonValueKind.Object && document.RootElement.TryGetProperty("name", out var name)
				&& name.ValueKind == System.Text.Json.JsonValueKind.String ? name.GetString()?.Trim() : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or System.Text.Json.JsonException) { return null; }
	}

	// Moves exactly the flagged folders, only when the token still matches what is on disk now. Never deletes; never moves
	// a fork's current folder (Find excludes them, and each folder is checked again here).
	internal static PluginTidyMove Move(string pluginsPath, string actionId, IReadOnlyList<ProtectedPluginFork> forks, DateTimeOffset now)
	{
		if (!IsAction(actionId)) return new(Array.Empty<string>(), Array.Empty<string>(), null, "unknown-action");
		IReadOnlyList<PluginFolderInfo> folders = Read(pluginsPath, forks);
		IReadOnlyList<PluginTidyFinding> findings = Find(folders, forks);
		if (findings.Count == 0) return new(Array.Empty<string>(), Array.Empty<string>(), null, "nothing-to-move");
		if (ActionPrefix + Token(findings) != actionId) return new(Array.Empty<string>(), Array.Empty<string>(), null, "changed");
		string root = Path.GetDirectoryName(Path.TrimEndingDirectorySeparator(Path.GetFullPath(pluginsPath)))!;
		string destination = Path.Combine(root, RemovedFolderName, now.ToLocalTime().ToString("yyyyMMdd-HHmmss"));
		for (int n = 2; Directory.Exists(destination) && n < 100; n++)
			destination = Path.Combine(root, RemovedFolderName, now.ToLocalTime().ToString("yyyyMMdd-HHmmss") + "-" + n);
		Directory.CreateDirectory(destination);
		var keep = forks.SelectMany(fork => folders.Where(item => string.Equals(item.ForkId, fork.Id, StringComparison.OrdinalIgnoreCase))
			.Where(item => item.Folder.Equals(fork.DisplayName, StringComparison.OrdinalIgnoreCase)).Select(item => item.Folder))
			.ToHashSet(StringComparer.OrdinalIgnoreCase);
		var moved = new List<string>();
		var failed = new List<string>();
		foreach (PluginTidyFinding finding in findings)
		{
			if (keep.Contains(finding.Folder) || finding.Folder.IndexOfAny(new[] { '/', '\\' }) >= 0 || finding.Folder is "." or "..") { failed.Add(finding.Folder); continue; }
			try
			{
				Directory.Move(Path.Combine(pluginsPath, finding.Folder), Path.Combine(destination, finding.Folder));
				moved.Add(finding.Folder);
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { failed.Add(finding.Folder); }
		}
		if (moved.Count == 0) { try { Directory.Delete(destination); } catch (IOException) { } }
		return new(moved, failed, moved.Count > 0 ? destination : null, failed.Count == 0 ? "moved" : moved.Count > 0 ? "partial" : "failed");
	}
}
