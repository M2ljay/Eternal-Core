using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace GamingMode.Services;

// Eternal Core Mark IV (docs/eternal/STEAM-ONLY.md): Core is Steam only. The Steam shortcuts Core created for Epic, GOG,
// Amazon and Xbox games launch "Playhub.GameSession.exe --store-library ...", a mode that no longer exists. The store
// library recorded each one it created in its ownership file (%LOCALAPPDATA%\Playhub\StoreLibrary\steam-library-v1.json,
// written by the retired Playhub.StoreHost's StoreSteamShortcutRegistry, camelCase JSON: { version, owned: [{ appId,
// key: { store, id }, title, executable, arguments, startDirectory, ... }], requests, ... }).
//
// Core Health shows a row while that file lists shortcuts. Only Big Picture can remove a Steam shortcut, so the clean-up
// is two calls from Quick Access, after the user confirmed the list: Begin (the token still matches what was shown; the
// file is copied aside first) answers the shortcuts, Quick Access removes those Steam still shows exactly as Core made
// them, and Forget drops the shortcuts that are gone from the file. Nothing else in the file changes; it is never deleted.
internal sealed record RetiredStoreShortcut(uint AppId, string Store, string Title, string Executable, string Arguments, string StartDirectory);

internal sealed record StoreShortcutBegin(bool Ok, string Result, string? Backup, IReadOnlyList<RetiredStoreShortcut> Shortcuts);

internal sealed record StoreShortcutForget(bool Ok, string Result, int Forgotten, int Left);

internal static class StoreShortcutCleanupPolicy
{
	internal const string RowId = "store-shortcuts";
	internal const string ActionPrefix = "store-shortcuts-";
	internal const string FileName = "steam-library-v1.json";
	private const int MaxShortcuts = 50000;
	private const long MaxFileBytes = 32L * 1024 * 1024;

	internal static string DefaultPath() => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
		"Playhub", "StoreLibrary", FileName);

	internal static bool IsAction(string? id) =>
		id is { Length: 24 } && id.StartsWith(ActionPrefix, StringComparison.Ordinal) && id[ActionPrefix.Length..].All(Uri.IsHexDigit);

	// The owned shortcuts the file lists. A missing file is no shortcuts; an unreadable one throws (the row is left out).
	internal static IReadOnlyList<RetiredStoreShortcut> Read(string path)
	{
		if (!File.Exists(path)) return Array.Empty<RetiredStoreShortcut>();
		if (new FileInfo(path).Length > MaxFileBytes) throw new InvalidDataException("The store ownership file is too large.");
		using JsonDocument document = JsonDocument.Parse(File.ReadAllBytes(path));
		return Parse(document.RootElement);
	}

	internal static IReadOnlyList<RetiredStoreShortcut> Parse(JsonElement root)
	{
		var found = new List<RetiredStoreShortcut>();
		if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("owned", out JsonElement owned) || owned.ValueKind != JsonValueKind.Array)
			return found;
		var seen = new HashSet<uint>();
		foreach (JsonElement item in owned.EnumerateArray())
		{
			if (found.Count >= MaxShortcuts) break;
			if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("appId", out JsonElement id) || id.ValueKind != JsonValueKind.Number
				|| !id.TryGetUInt32(out uint appId) || appId == 0 || !seen.Add(appId)) continue;
			string? executable = Text(item, "executable");
			// Only shortcuts that launch Core's own session helper are Core's to remove.
			if (executable is null || !string.Equals(executable.Trim().Trim('"').Split('\\', '/')[^1], "Playhub.GameSession.exe", StringComparison.OrdinalIgnoreCase))
				continue;
			string store = item.TryGetProperty("key", out JsonElement key) && key.ValueKind == JsonValueKind.Object ? Text(key, "store") ?? "" : "";
			found.Add(new RetiredStoreShortcut(appId, store.ToLowerInvariant(), Text(item, "title") ?? "", executable,
				Text(item, "arguments") ?? "", Text(item, "startDirectory") ?? ""));
		}
		return found;
	}

	private static string? Text(JsonElement item, string name) =>
		item.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

	// FNV-1a over what the user is shown and what would be removed: another set of shortcuts gives another token.
	internal static string Token(IReadOnlyList<RetiredStoreShortcut> shortcuts)
	{
		uint hash = 2166136261;
		foreach (RetiredStoreShortcut shortcut in shortcuts.OrderBy(item => item.AppId))
			foreach (char c in shortcut.AppId + "|" + shortcut.Executable.ToLowerInvariant() + "|" + shortcut.Arguments + "\n")
			{
				hash ^= c;
				hash *= 16777619;
			}
		return hash.ToString("x8");
	}

	// No row while the file lists nothing (the usual case once cleaned up, and on a PC that never used the stores).
	internal static HealthRow? Row(IReadOnlyList<RetiredStoreShortcut> shortcuts)
	{
		if (shortcuts.Count == 0) return null;
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["count"] = shortcuts.Count,
			["items"] = shortcuts.Take(200).Select(item => new Dictionary<string, object?> { ["title"] = item.Title, ["store"] = item.Store }).ToList(),
			["fix"] = ActionPrefix + Token(shortcuts),
		};
		return new HealthRow(RowId, HealthLevel.Attention, "found", data);
	}

	// Step one, after the user confirmed in Quick Access: the list must still be the one shown, and the file is copied
	// next to itself (steam-library-v1.json.before-cleanup-<yyyyMMdd-HHmmss>) before anything changes.
	internal static StoreShortcutBegin Begin(string path, string id, DateTimeOffset now)
	{
		IReadOnlyList<RetiredStoreShortcut> shortcuts = Read(path);
		if (shortcuts.Count == 0) return new StoreShortcutBegin(false, "nothing", null, Array.Empty<RetiredStoreShortcut>());
		if (!IsAction(id) || id != ActionPrefix + Token(shortcuts)) return new StoreShortcutBegin(false, "changed", null, Array.Empty<RetiredStoreShortcut>());
		string backup = BackupPath(path, now);
		File.Copy(path, backup, overwrite: false);
		return new StoreShortcutBegin(true, "ready", backup, shortcuts);
	}

	internal static string BackupPath(string path, DateTimeOffset now)
	{
		string stem = path + ".before-cleanup-" + now.ToString("yyyyMMdd-HHmmss", System.Globalization.CultureInfo.InvariantCulture);
		string candidate = stem;
		for (int n = 2; File.Exists(candidate); n++) candidate = stem + "-" + n;
		return candidate;
	}

	// Step two: drop the shortcuts Big Picture removed (or that were already gone from Steam) from "owned". Only app ids
	// the file lists, and only with the same token; every other field, request and migration record is kept as it was.
	internal static StoreShortcutForget Forget(string path, string id, IEnumerable<uint> gone)
	{
		IReadOnlyList<RetiredStoreShortcut> shortcuts = Read(path);
		if (!IsAction(id) || shortcuts.Count == 0 || id != ActionPrefix + Token(shortcuts)) return new StoreShortcutForget(false, "changed", 0, shortcuts.Count);
		var listed = shortcuts.Select(item => item.AppId).ToHashSet();
		var drop = gone.Where(listed.Contains).ToHashSet();
		if (drop.Count == 0) return new StoreShortcutForget(true, "none-removed", 0, shortcuts.Count);
		JsonNode root = JsonNode.Parse(File.ReadAllBytes(path)) ?? throw new InvalidDataException("The store ownership file is empty.");
		if (root["owned"] is not JsonArray owned) throw new InvalidDataException("The store ownership file has no owned list.");
		for (int index = owned.Count - 1; index >= 0; index--)
		{
			if (owned[index] is JsonObject entry && entry["appId"] is JsonValue value && value.TryGetValue(out uint appId) && drop.Contains(appId))
			{
				owned.RemoveAt(index);
			}
		}
		string temporary = path + ".writing";
		File.WriteAllText(temporary, root.ToJsonString(new JsonSerializerOptions { WriteIndented = false }));
		File.Move(temporary, path, overwrite: true);
		int left = shortcuts.Count(item => !drop.Contains(item.AppId));
		return new StoreShortcutForget(true, left == 0 ? "removed" : "partial", drop.Count, left);
	}
}
