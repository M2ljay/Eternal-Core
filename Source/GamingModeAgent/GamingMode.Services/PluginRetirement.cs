using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.2 (docs/eternal/CORE-HEALTH.md): putting a plugin folder Core no longer wants away, after the user
// confirmed the list in Quick Access. The Armory row (ArmoryCleanup.cs) was the first; this file holds what every such
// row shares, and two more rows:
// - "fork-renames": a fork's old folder (romm-dock, "Awesome Mix", "Nexus Mods", Discord, playhub-discord) once the fork's own folder
//   (eternal-collector, ...) is installed AND the fork's copy-only migration says it is done
//   (settings\<folder>\.<folder>-migration.json, "status": "done"). Before that the row only says it waits.
// - "metadata-retire": LoZazaMastro's Playhub Metadata (shown as Core Metadata), retired: the owner turned it off and
//   nothing replaces it.
// Only the plugin folder moves (its code); its settings, data and logs stay where they are. Nothing is deleted: the folder
// is renamed, on the same drive, to homebrew\plugins-removed\<name>-<yyyyMMdd-HHmmss>\plugin\<folder>, with cleanup.json
// beside it. The action id carries a token of exactly what the user saw; when the disk changed since, nothing moves. A
// folder whose plugin Decky has loaded (the names Quick Access sends) stays where it is, as for the plugin tidy.
internal sealed record RetireItem(string Kind, string Folder, string Owner, string Name, string Migration, bool Ready);

internal sealed record RetireRun(string Result, IReadOnlyList<string> Moved, IReadOnlyList<string> Skipped, IReadOnlyList<string> Failed, IReadOnlyList<string> Backups);

internal static class PluginRetirement
{
	// FNV-1a over kind and folder (the Armory row's token, unchanged).
	internal static string Token(IEnumerable<(string Kind, string Folder)> items)
	{
		uint hash = 2166136261;
		foreach ((string kind, string folder) in items.OrderBy(item => item.Kind, StringComparer.Ordinal).ThenBy(item => item.Folder, StringComparer.OrdinalIgnoreCase))
			foreach (char c in kind + "|" + folder.ToLowerInvariant() + "\n")
			{
				hash ^= c;
				hash *= 16777619;
			}
		return hash.ToString("x8", CultureInfo.InvariantCulture);
	}

	// "done", "none", "partial"; "unreadable" otherwise.
	internal static string ParseMigrationStatus(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			if (document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("status", out JsonElement status)
				&& status.ValueKind == JsonValueKind.String && status.GetString() is "done" or "none" or "partial") return status.GetString()!;
		}
		catch (JsonException) { }
		return "unreadable";
	}

	// A fork's migration marker: settings\<folder>\<marker>. "missing" without one.
	internal static string ReadMigrationStatus(string homebrew, string folder, string marker)
	{
		string path = Path.Combine(homebrew, "settings", folder, marker);
		try
		{
			if (!File.Exists(path)) return "missing";
			if (new FileInfo(path).Length > 64 * 1024) return "unreadable";
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			return ParseMigrationStatus(reader.ReadToEnd());
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return "unreadable"; }
	}

	internal static bool IsLink(string path)
	{
		try { return new DirectoryInfo(path).Attributes.HasFlag(FileAttributes.ReparsePoint); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return true; }
	}

	internal static string? ManifestName(string path)
	{
		try
		{
			if (!File.Exists(path) || new FileInfo(path).Length > 256 * 1024) return null;
			byte[] bytes = File.ReadAllBytes(path);
			ReadOnlyMemory<byte> json = bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF ? bytes.AsMemory(3) : bytes;
			using JsonDocument document = JsonDocument.Parse(json);
			return document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("name", out JsonElement name)
				&& name.ValueKind == JsonValueKind.String ? name.GetString()?.Trim() : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return null; }
	}

	internal static HashSet<string> Loaded(IReadOnlyCollection<string>? loaded) =>
		new((loaded ?? Array.Empty<string>()).Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name.Trim()), StringComparer.OrdinalIgnoreCase);

	// Moves plugins\<folder> to plugins-removed\<backupName>-<stamp>\plugin\<folder> and writes cleanup.json there.
	// Answers the backup folder, or null (with the reason in `failed`).
	internal static string? MovePluginFolder(string homebrew, string folder, string backupName, string reason, DateTimeOffset now,
		List<string> moved, List<string> failed)
	{
		string source = Path.Combine(homebrew, "plugins", folder);
		string label = "plugins\\" + folder;
		string? backup = PluginTidyPolicy.RemovedTarget(Path.Combine(homebrew, PluginTidyPolicy.RemovedFolderName), backupName, now);
		if (backup is null) { failed.Add(label); return null; }
		string target = Path.Combine(backup, "plugin", folder);
		try
		{
			Directory.CreateDirectory(Path.GetDirectoryName(target)!);
			Directory.Move(source, target);
			moved.Add(label);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException)
		{
			failed.Add(label);
			try { if (Directory.Exists(backup) && !Directory.EnumerateFileSystemEntries(backup, "*", SearchOption.AllDirectories).Any(entry => File.Exists(entry))) Directory.Delete(backup, true); }
			catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException) { }
			return null;
		}
		try
		{
			File.WriteAllText(Path.Combine(backup, "cleanup.json"), JsonSerializer.Serialize(new
			{
				format = 1, reason, at = now.ToString("o", CultureInfo.InvariantCulture),
				moved = new[] { new Dictionary<string, string> { ["from"] = source, ["to"] = target } },
			}, new JsonSerializerOptions { WriteIndented = true }));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		return backup;
	}

	internal static string Result(IReadOnlyCollection<string> moved, IReadOnlyCollection<string> skipped, IReadOnlyCollection<string> failed) =>
		failed.Count == 0 && skipped.Count == 0 ? "moved" : moved.Count > 0 ? "partial" : skipped.Count > 0 && failed.Count == 0 ? "skipped-loaded" : "failed";
}

// "fork-renames": the old folder of a renamed fork (see PluginRetirement).
internal static class ForkRenameCleanupPolicy
{
	internal const string ActionPrefix = "fork-renames-";
	private static readonly Regex Action = new("^fork-renames-[0-9a-f]{8}$", RegexOptions.CultureInvariant);

	internal static bool IsAction(string id) => Action.IsMatch(id);

	// Every old folder of a fork whose own folder is installed. Ready: the fork's migration marker says done.
	internal static IReadOnlyList<RetireItem> Plan(string homebrew, IReadOnlyList<ProtectedPluginFork> forks)
	{
		string plugins = Path.Combine(homebrew, "plugins");
		var items = new List<RetireItem>();
		if (!Directory.Exists(plugins)) return items;
		foreach (ProtectedPluginFork fork in forks.Where(fork => fork.HasReleaseChannel && fork.LegacyFolders.Count > 0))
		{
			string current = Path.Combine(plugins, fork.Folder);
			if (!Directory.Exists(current) || PluginRetirement.IsLink(current) || PluginForkProtection.Identify(current, forks)?.Fork.Id != fork.Id) continue;
			// 3.4.8 (QUEUE-3.4.8 item 63): the old copy goes only while the new folder is a whole plugin (plugin.json naming
			// the fork and its frontend bundle): a half-installed new folder must never cost the user the copy that works.
			bool whole = ForkPresencePolicy.Whole(current, fork);
			string? migration = null;
			foreach (string legacy in fork.LegacyFolders)
			{
				string folder = Path.Combine(plugins, legacy);
				// The old folder must be the fork's own copy (an upstream plugin under that name is the plugin tidy's).
				if (!Directory.Exists(folder) || PluginRetirement.IsLink(folder) || PluginForkProtection.Identify(folder, forks)?.Fork.Id != fork.Id) continue;
				// On a case-insensitive disk the old and the new folder can be one.
				if (string.Equals(Path.GetFullPath(folder), Path.GetFullPath(current), OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal)) continue;
				migration ??= PluginRetirement.ReadMigrationStatus(homebrew, fork.Folder, fork.MigrationMarker);
				string name = PluginRetirement.ManifestName(Path.Combine(folder, "plugin.json")) ?? legacy;
				// 3.4.5: "none" (the new copy looked and had nothing to copy) is as final as "done".
				items.Add(new RetireItem("plugin", Path.GetFileName(folder), fork.Id, name, migration, whole && migration is "done" or "none"));
			}
		}
		// 3.4.5: the plugins Core has folded in (FoldedPluginRetirement), on the same row and the same safe move.
		items.AddRange(FoldedPluginRetirement.Plan(homebrew, forks));
		return items.OrderBy(item => item.Folder, StringComparer.OrdinalIgnoreCase).ToList();
	}

	internal static string Token(IEnumerable<RetireItem> items) =>
		PluginRetirement.Token(items.Where(item => item.Ready).Select(item => (item.Owner, item.Folder)));

	// Attention while an old folder is ready to go (both copies load in Decky), Info while it waits. Null: no row.
	internal static HealthRow? Row(IReadOnlyList<RetireItem> items, IReadOnlyList<ProtectedPluginFork> forks)
	{
		if (items.Count == 0) return null;
		bool ready = items.Any(item => item.Ready);
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["items"] = items.Select(item =>
			{
				ProtectedPluginFork? fork = forks.FirstOrDefault(candidate => candidate.Id == item.Owner);
				FoldedPluginRetirement.Folded? folded = FoldedPluginRetirement.ForOwner(item.Owner);
				return new Dictionary<string, object?>
				{
					["folder"] = item.Folder, ["fork"] = item.Owner, ["name"] = fork?.DisplayName ?? folded?.DisplayName ?? item.Name, ["oldName"] = item.Name,
					["newFolder"] = fork?.Folder, ["migration"] = item.Migration, ["ready"] = item.Ready, ["builtIn"] = folded is not null,
				};
			}).ToList(),
		};
		if (ready) data["fix"] = ActionPrefix + Token(items);
		return new HealthRow("fork-renames", ready ? HealthLevel.Attention : HealthLevel.Info, ready ? "ready" : "waiting", data);
	}

	// 3.4.8 (QUEUE-3.4.8 item 13): a folder the Renamed plugins row lists counts there only. 3.4.5 also counted it under
	// Plugin folders ("renamed", the same fix): Weather-Project showed twice, with two identical buttons, and Needs
	// attention one too high. The plugin folders row now keeps only its own findings (PluginTidyPolicy.Find leaves these
	// folders out) and notes how many the Renamed plugins row has (`renamedElsewhere`), never as attention.
	internal static HealthRow Consistent(HealthRow tidy, HealthRow? renames)
	{
		if (renames is null || renames.Id != "fork-renames" || !renames.Data.TryGetValue("items", out object? value) || value is not IEnumerable<Dictionary<string, object?>> list) return tidy;
		var renamed = list.Select(item => item.GetValueOrDefault("folder") as string).OfType<string>().ToHashSet(StringComparer.OrdinalIgnoreCase);
		if (renamed.Count == 0) return tidy;
		var data = new Dictionary<string, object?>(tidy.Data, StringComparer.Ordinal) { ["renamedElsewhere"] = renamed.Count };
		// A finding for a folder the Renamed plugins row has (a row read before Find knew the list) is dropped here too;
		// when nothing of the tidy's own is left, its fix goes with it.
		if (tidy.Data.TryGetValue("items", out object? existing) && existing is IEnumerable<Dictionary<string, object?>> found)
		{
			List<Dictionary<string, object?>> own = found.Where(item => item.GetValueOrDefault("folder") is not string folder || !renamed.Contains(folder)).ToList();
			data["items"] = own;
			if (own.Count == 0 && tidy.State == "found")
			{
				data.Remove("fix");
				return new HealthRow("plugin-tidy", HealthLevel.Ok, "none", data);
			}
		}
		return tidy with { Data = data };
	}

	// 3.4.5: what the last put-away from the TV did, for the row's details (null: none since the agent started).
	internal static HealthRow WithAttempt(HealthRow row, string? attempt, DateTimeOffset? at)
	{
		if (attempt is null || at is null) return row;
		var data = new Dictionary<string, object?>(row.Data, StringComparer.Ordinal) { ["attempt"] = attempt, ["attemptAt"] = at };
		return row with { Data = data };
	}

	// Moves the ready old folders, only when the token still matches the disk.
	internal static RetireRun Run(string homebrew, string actionId, IReadOnlyList<ProtectedPluginFork> forks, DateTimeOffset now,
		IReadOnlyCollection<string>? loaded = null)
	{
		var none = Array.Empty<string>();
		if (!IsAction(actionId)) return new("unknown-action", none, none, none, none);
		IReadOnlyList<RetireItem> plan = Plan(homebrew, forks);
		if (!plan.Any(item => item.Ready)) return new("nothing-to-move", none, none, none, none);
		if (ActionPrefix + Token(plan) != actionId) return new("changed", none, none, none, none);
		HashSet<string> running = PluginRetirement.Loaded(loaded);
		var moved = new List<string>();
		var skipped = new List<string>();
		var failed = new List<string>();
		var backups = new List<string>();
		foreach (RetireItem item in plan.Where(item => item.Ready))
		{
			if (FoldedPluginRetirement.ForOwner(item.Owner) is { } folded)
			{
				// A folded plugin Decky has loaded stays (the move then happens while Decky is stopped).
				if (running.Contains(item.Name) || running.Contains(folded.PluginName)) { skipped.Add(item.Folder); continue; }
				if (PluginRetirement.MovePluginFolder(homebrew, item.Folder, item.Folder, "folded-into-core:" + folded.Owner, now, moved, failed) is { } foldedBackup) backups.Add(foldedBackup);
				continue;
			}
			ProtectedPluginFork fork = forks.First(candidate => candidate.Id == item.Owner);
			// Decky has the old plugin loaded (by its own name; a name it shares with the new one says nothing).
			if (!item.Name.Equals(fork.PluginName, StringComparison.OrdinalIgnoreCase) && running.Contains(item.Name)) { skipped.Add(item.Folder); continue; }
			if (PluginRetirement.MovePluginFolder(homebrew, item.Folder, item.Folder, "fork-rename:" + fork.Id, now, moved, failed) is { } backup) backups.Add(backup);
		}
		return new(PluginRetirement.Result(moved, skipped, failed), moved, skipped, failed, backups);
	}
}

// Eternal Core 3.4.5 (docs/eternal/CORE-UI.md, "Notifications and the launch screen"): plugins Core has folded in. Their
// standalone folders (Playhub Notifications in playhub-notifications, Launch Curtain in launch-curtain) are put away like a
// renamed fork's old folder (same row, same automatic move before Decky starts, same Health button), once Core's built-in
// replacement has carried their settings over: Core's plugin writes settings\<Core's folder>\.<marker> ("done" after a
// copy, "none" when there was nothing to copy; quick_settings/core_notifications.py, core_launch_screen.py). Found by
// folder name or plugin.json name; never a link, never one of the user's protected forks. Only the plugin folder moves:
// the plugin's own settings and data stay, so it can be brought back from homebrew\plugins-removed as it was.
// 3.4.6: LoZazaMastro's Weather (folder weather, plugin.json name Weather), once Core's own weather has its place
// (quick_settings/core_weather.py writes .core-weather-migration.json: "done" with a place, "none" with nothing to carry).
internal static class FoldedPluginRetirement
{
	internal sealed record Folded(string Owner, string Folder, string PluginName, string DisplayName, string Marker);

	internal static readonly IReadOnlyList<Folded> Plugins = new[]
	{
		new Folded("core-notifications", "playhub-notifications", "Playhub Notifications", "Core Notifications", ".core-notifications-migration.json"),
		new Folded("core-launch-screen", "launch-curtain", "Launch Curtain", "Core launch screen", ".core-launch-screen-migration.json"),
		new Folded("core-weather", "weather", "Weather", "Core Weather", ".core-weather-migration.json"),
	};

	// Core's own plugin folder (its settings folder has the same name).
	internal static readonly string[] CoreFolders = { "gaming-mode", "Playhub" };

	internal static Folded? ForOwner(string owner) => Plugins.FirstOrDefault(plugin => plugin.Owner == owner);

	// The marker in Core's settings folder: the first one found, else "missing".
	internal static string Status(string homebrew, Folded plugin)
	{
		string status = "missing";
		foreach (string core in CoreFolders)
		{
			status = PluginRetirement.ReadMigrationStatus(homebrew, core, plugin.Marker);
			if (status != "missing") return status;
		}
		return status;
	}

	internal static IReadOnlyList<RetireItem> Plan(string homebrew, IReadOnlyList<ProtectedPluginFork> forks)
	{
		string plugins = Path.Combine(homebrew, "plugins");
		var items = new List<RetireItem>();
		if (!Directory.Exists(plugins)) return items;
		foreach (string folder in Directory.EnumerateDirectories(plugins).Take(PluginTidyPolicy.MaxFolders))
		{
			string name = Path.GetFileName(folder);
			if (CoreFolders.Contains(name, StringComparer.OrdinalIgnoreCase) || PluginRetirement.IsLink(folder) || PluginForkProtection.Identify(folder, forks) is not null) continue;
			string? manifest = PluginRetirement.ManifestName(Path.Combine(folder, "plugin.json"));
			Folded? plugin = Plugins.FirstOrDefault(candidate => name.Equals(candidate.Folder, StringComparison.OrdinalIgnoreCase)
				|| (manifest is not null && manifest.Equals(candidate.PluginName, StringComparison.OrdinalIgnoreCase)));
			if (plugin is null) continue;
			string status = Status(homebrew, plugin);
			items.Add(new RetireItem("plugin", name, plugin.Owner, manifest ?? plugin.PluginName, status, status is "done" or "none"));
		}
		return items;
	}
}

// "metadata-retire": Playhub Metadata, retired (see PluginRetirement).
internal static class MetadataRetirePolicy
{
	internal const string ActionPrefix = "metadata-retire-";
	internal const string OldIdentity = "playhubmetadata";
	private static readonly Regex Action = new("^metadata-retire-[0-9a-f]{8}$", RegexOptions.CultureInvariant);

	internal static bool IsAction(string id) => Action.IsMatch(id);

	// "Playhub-Metadata", "playhub_metadata", "Playhub Metadata" -> "playhubmetadata".
	internal static bool IsOldName(string? name) =>
		name is not null && new string(name.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant() == OldIdentity;

	internal static IReadOnlyList<RetireItem> Plan(string homebrew, IReadOnlyList<ProtectedPluginFork> forks)
	{
		string plugins = Path.Combine(homebrew, "plugins");
		var items = new List<RetireItem>();
		if (!Directory.Exists(plugins)) return items;
		foreach (string folder in Directory.EnumerateDirectories(plugins).Take(PluginTidyPolicy.MaxFolders))
		{
			if (PluginRetirement.IsLink(folder) || PluginForkProtection.Identify(folder, forks) is not null) continue;
			string? name = PluginRetirement.ManifestName(Path.Combine(folder, "plugin.json"));
			if (IsOldName(Path.GetFileName(folder)) || IsOldName(name))
				items.Add(new RetireItem("plugin", Path.GetFileName(folder), "playhub-metadata", name ?? Path.GetFileName(folder), "", true));
		}
		return items.OrderBy(item => item.Folder, StringComparer.OrdinalIgnoreCase).ToList();
	}

	internal static string Token(IEnumerable<RetireItem> items) => PluginRetirement.Token(items.Select(item => (item.Kind, item.Folder)));

	// Info (amber): retired, not broken. Null: not installed, no row.
	internal static HealthRow? Row(IReadOnlyList<RetireItem> items)
	{
		if (items.Count == 0) return null;
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["items"] = items.Select(item => new Dictionary<string, object?> { ["kind"] = item.Kind, ["folder"] = item.Folder, ["name"] = item.Name }).ToList(),
			["fix"] = ActionPrefix + Token(items),
		};
		return new HealthRow("metadata-retire", HealthLevel.Info, "installed", data);
	}

	internal static RetireRun Run(string homebrew, string actionId, IReadOnlyList<ProtectedPluginFork> forks, DateTimeOffset now,
		IReadOnlyCollection<string>? loaded = null)
	{
		var none = Array.Empty<string>();
		if (!IsAction(actionId)) return new("unknown-action", none, none, none, none);
		IReadOnlyList<RetireItem> plan = Plan(homebrew, forks);
		if (plan.Count == 0) return new("nothing-to-move", none, none, none, none);
		if (ActionPrefix + Token(plan) != actionId) return new("changed", none, none, none, none);
		HashSet<string> running = PluginRetirement.Loaded(loaded);
		var moved = new List<string>();
		var skipped = new List<string>();
		var failed = new List<string>();
		var backups = new List<string>();
		foreach (RetireItem item in plan)
		{
			if (running.Contains(item.Name) || running.Contains(item.Folder)) { skipped.Add(item.Folder); continue; }
			if (PluginRetirement.MovePluginFolder(homebrew, item.Folder, "Playhub-Metadata", "metadata-retired", now, moved, failed) is { } backup) backups.Add(backup);
		}
		return new(PluginRetirement.Result(moved, skipped, failed), moved, skipped, failed, backups);
	}
}
