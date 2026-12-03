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

// Eternal Core Mark IV: Armory (M2ljay/Eternal-Armory, folder eternal-armory) is Vonn's fork of LoZazaMastro's Playhub
// Artworks. With both installed, both patch Steam's library and artwork. Core Health offers, only after the user confirms
// the list in Quick Access, to put the old plugin away (docs/eternal/CORE-HEALTH.md, "Old Playhub Artworks"):
// - the old plugin folder(s) in homebrew\plugins (Playhub-Artworks, playhub-artworks, any case or spelling, or a
//   plugin.json named "Playhub Artworks"; never a folder that is one of the forks);
// - its settings, data and logs folders, only when Armory's own copy-only migration says it is done
//   (settings\eternal-armory\.eternal-armory-migration.json, "status": "done"), and only once no old plugin folder is
//   left (a running old plugin must keep its settings). data\Playhub-Artworks\automatic_icons is NEVER moved: Steam's
//   non-Steam shortcut icons point at it by absolute path. The data folder stays, holding it.
// Nothing is deleted: every folder (or, for data, every entry but automatic_icons) is moved, a rename on the same
// drive, to homebrew\plugins-removed\Playhub-Artworks-<yyyyMMdd-HHmmss>\<plugin|settings|data|logs>\..., with
// cleanup.json listing what went where. That dated folder is the backup; moving the entries back undoes it.
// The action id carries a token of exactly what the user saw ("armory-tidy-<token>"); if the disk changed, nothing
// moves. A folder whose plugin Decky has loaded (names sent by Quick Access) is left in place, as for the plugin tidy.
internal sealed record ArmoryCleanupItem(string Kind, string Folder);

internal sealed record ArmoryCleanupPlan(string ArmoryFolder, string MigrationStatus, IReadOnlyList<ArmoryCleanupItem> Items,
	IReadOnlyList<ArmoryCleanupItem> KeptUntilMigrated, bool KeepsIcons)
{
	public bool HasOldPlugin => Items.Any(item => item.Kind == "plugin");
}

internal sealed record ArmoryCleanupRun(string Result, IReadOnlyList<string> Moved, IReadOnlyList<string> Skipped, IReadOnlyList<string> Failed, string? Backup);

internal static class ArmoryCleanupPolicy
{
	internal const string ActionPrefix = "armory-tidy-";
	internal const string ArmoryForkId = "eternal-armory";
	internal const string ArmoryFolder = "eternal-armory";
	internal const string MigrationMarker = ".eternal-armory-migration.json";
	internal const string KeptDataFolder = "automatic_icons";
	internal const string OldIdentity = "playhubartworks";
	internal static readonly string[] DataKinds = { "settings", "data", "logs" };
	private static readonly Regex Action = new("^armory-tidy-[0-9a-f]{8}$", RegexOptions.CultureInvariant);

	internal static bool IsAction(string id) => Action.IsMatch(id);

	// "Playhub-Artworks", "playhub_artworks", "Playhub Artworks" -> "playhubartworks".
	internal static bool IsOldName(string? name) =>
		name is not null && new string(name.Where(char.IsLetterOrDigit).ToArray()).ToLowerInvariant() == OldIdentity;

	// "done", "none", "partial"; "missing" without a marker, "unreadable" when it cannot be read or parsed.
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

	internal static string ReadMigrationStatus(string homebrew)
	{
		string path = Path.Combine(homebrew, "settings", ArmoryFolder, MigrationMarker);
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

	// Null when Armory is not installed or there is nothing to put away.
	internal static ArmoryCleanupPlan? Plan(string homebrew, IReadOnlyList<ProtectedPluginFork> forks)
	{
		string plugins = Path.Combine(homebrew, "plugins");
		if (!Directory.Exists(plugins)) return null;
		string? armory = null;
		var oldPlugins = new List<ArmoryCleanupItem>();
		foreach (string folder in Directory.EnumerateDirectories(plugins).Take(PluginTidyPolicy.MaxFolders))
		{
			if (IsLink(folder)) continue;
			string name = Path.GetFileName(folder);
			ProtectedForkInstall? fork = PluginForkProtection.Identify(folder, forks);
			if (fork is not null)
			{
				if (fork.Fork.Id == ArmoryForkId && (armory is null || name.Equals(ArmoryFolder, StringComparison.OrdinalIgnoreCase))) armory = name;
				continue;
			}
			if (IsOldName(name) || IsOldName(ManifestName(Path.Combine(folder, "plugin.json")))) oldPlugins.Add(new("plugin", name));
		}
		if (armory is null) return null;
		string status = ReadMigrationStatus(homebrew);
		var data = new List<ArmoryCleanupItem>();
		bool icons = false;
		foreach (string kind in DataKinds)
		{
			string root = Path.Combine(homebrew, kind);
			if (!Directory.Exists(root)) continue;
			foreach (string folder in Directory.EnumerateDirectories(root).Where(folder => IsOldName(Path.GetFileName(folder))).OrderBy(folder => folder, StringComparer.OrdinalIgnoreCase))
			{
				if (IsLink(folder)) continue;
				bool hasIcons = kind == "data" && Directory.Exists(Path.Combine(folder, KeptDataFolder));
				icons |= hasIcons;
				// A data folder holding only automatic_icons has nothing to put away.
				if (kind == "data" && !Directory.EnumerateFileSystemEntries(folder).Any(entry => !IsKept(entry))) continue;
				data.Add(new(kind, Path.GetFileName(folder)));
			}
		}
		var items = oldPlugins.OrderBy(item => item.Folder, StringComparer.OrdinalIgnoreCase).ToList();
		var kept = new List<ArmoryCleanupItem>();
		if (status == "done") items.AddRange(data); else kept.AddRange(data);
		if (items.Count == 0) return null;
		return new ArmoryCleanupPlan(armory, status, items, kept, icons);
	}

	internal static string Token(ArmoryCleanupPlan plan)
	{
		uint hash = 2166136261;
		foreach (ArmoryCleanupItem item in plan.Items.OrderBy(item => item.Kind, StringComparer.Ordinal).ThenBy(item => item.Folder, StringComparer.OrdinalIgnoreCase))
			foreach (char c in item.Kind + "|" + item.Folder.ToLowerInvariant() + "\n")
			{
				hash ^= c;
				hash *= 16777619;
			}
		return hash.ToString("x8", CultureInfo.InvariantCulture);
	}

	// "armory-tidy": Attention while the old plugin is installed (both patch Steam), Info for leftovers only. Null: no row.
	internal static HealthRow? Row(ArmoryCleanupPlan? plan)
	{
		if (plan is null) return null;
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["armory"] = plan.ArmoryFolder,
			["migration"] = plan.MigrationStatus,
			["items"] = plan.Items.Select(item => new Dictionary<string, object?> { ["kind"] = item.Kind, ["folder"] = item.Folder }).ToList(),
			["keptUntilMigrated"] = plan.KeptUntilMigrated.Select(item => item.Kind + "\\" + item.Folder).ToList(),
			["keepsIcons"] = plan.KeepsIcons,
			["fix"] = ActionPrefix + Token(plan),
		};
		return new HealthRow("armory-tidy", plan.HasOldPlugin ? HealthLevel.Attention : HealthLevel.Info, plan.HasOldPlugin ? "old-plugin" : "leftovers", data);
	}

	// Moves exactly the planned folders, only when the token still matches the disk.
	internal static ArmoryCleanupRun Run(string homebrew, string actionId, IReadOnlyList<ProtectedPluginFork> forks, DateTimeOffset now,
		IReadOnlyCollection<string>? loaded = null)
	{
		var none = Array.Empty<string>();
		if (!IsAction(actionId)) return new("unknown-action", none, none, none, null);
		ArmoryCleanupPlan? plan = Plan(homebrew, forks);
		if (plan is null) return new("nothing-to-move", none, none, none, null);
		if (ActionPrefix + Token(plan) != actionId) return new("changed", none, none, none, null);
		var running = new HashSet<string>((loaded ?? Array.Empty<string>()).Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name.Trim()), StringComparer.OrdinalIgnoreCase);
		string? backup = PluginTidyPolicy.RemovedTarget(Path.Combine(homebrew, PluginTidyPolicy.RemovedFolderName), "Playhub-Artworks", now);
		if (backup is null) return new("failed", none, none, none, null);
		var moved = new List<string>();
		var skipped = new List<string>();
		var failed = new List<string>();
		var receipt = new List<Dictionary<string, string>>();
		void Move(string source, string target, string label)
		{
			try
			{
				Directory.CreateDirectory(Path.GetDirectoryName(target)!);
				if (Directory.Exists(source)) Directory.Move(source, target); else File.Move(source, target);
				moved.Add(label);
				receipt.Add(new() { ["from"] = source, ["to"] = target });
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { failed.Add(label); }
		}
		foreach (ArmoryCleanupItem item in plan.Items.Where(item => item.Kind == "plugin"))
		{
			string folder = Path.Combine(homebrew, "plugins", item.Folder);
			string? name = ManifestName(Path.Combine(folder, "plugin.json"));
			if ((name is { Length: > 0 } && running.Contains(name)) || running.Contains(item.Folder)) { skipped.Add(item.Folder); continue; }
			Move(folder, Path.Combine(backup, "plugin", item.Folder), "plugins\\" + item.Folder);
		}
		// Settings, data and logs only once no old plugin folder is left: a running old plugin must keep its own files.
		bool oldPluginGone = !Directory.EnumerateDirectories(Path.Combine(homebrew, "plugins"))
			.Any(folder => !IsLink(folder) && PluginForkProtection.Identify(folder, forks) is null
				&& (IsOldName(Path.GetFileName(folder)) || IsOldName(ManifestName(Path.Combine(folder, "plugin.json")))));
		foreach (ArmoryCleanupItem item in plan.Items.Where(item => item.Kind != "plugin"))
		{
			string label = item.Kind + "\\" + item.Folder;
			if (!oldPluginGone || plan.MigrationStatus != "done") { skipped.Add(label); continue; }
			string source = Path.Combine(homebrew, item.Kind, item.Folder);
			string target = Path.Combine(backup, item.Kind, item.Folder);
			if (item.Kind != "data") { Move(source, target, label); continue; }
			// data\Playhub-Artworks: every entry but automatic_icons; the folder itself stays.
			foreach (string entry in Directory.EnumerateFileSystemEntries(source).Where(entry => !IsKept(entry)).ToList())
				Move(entry, Path.Combine(target, Path.GetFileName(entry)), label + "\\" + Path.GetFileName(entry));
		}
		if (receipt.Count > 0)
		{
			try
			{
				File.WriteAllText(Path.Combine(backup, "cleanup.json"), JsonSerializer.Serialize(new
				{
					format = 1, reason = "armory", at = now.ToString("o", CultureInfo.InvariantCulture), migration = plan.MigrationStatus,
					kept = Path.Combine(homebrew, "data", "Playhub-Artworks", KeptDataFolder), moved = receipt,
				}, new JsonSerializerOptions { WriteIndented = true }));
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		string result = failed.Count == 0 && skipped.Count == 0 ? "moved" : moved.Count > 0 ? "partial"
			: skipped.Count > 0 && failed.Count == 0 ? "skipped-loaded" : "failed";
		return new(result, moved, skipped, failed, moved.Count > 0 ? backup : null);
	}

	private static bool IsKept(string entry) => Path.GetFileName(entry).Equals(KeptDataFolder, StringComparison.OrdinalIgnoreCase);

	private static bool IsLink(string path)
	{
		try { return new DirectoryInfo(path).Attributes.HasFlag(FileAttributes.ReparsePoint); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return true; }
	}

	private static string? ManifestName(string path)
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
}
