using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): Core Health reads the containment
// report Eternal-Gauntlet writes (format in Gauntlet's ETERNAL.md, "Plugin containment"):
// <Gauntlet home>\settings\gauntlet-containment.json, rewritten by the loader with an atomic replace. Read the way
// GauntletFailures.cs reads its file: with sharing (never locked), a missing file says nothing (containment off, or a
// Gauntlet line without it, such as 3.x before the port), an unreadable one is no data this round.
// The row ("plugin-containment") is drawn only when there is something to say:
// - "stand-down" (attention): no plugin loaded after three failed starts; the fix is Core Repair's Update Decky.
// - "safe" (attention): only Core's own plugin loaded after two failed starts; the fix is Load them again.
// - "skipped" (attention): plugins held back for failing their starts; the fix is Try <plugin> again.
// - "noted" (info): record mode's "would have" (nothing was held back), or plugins that will be held back next start.
// Plugin names are Gauntlet's (Decky's plugin names, needed by eternal/retry_plugin); "name" is what the TV shows (Core's
// own plugin reads "Core", never its internal name).
internal enum GauntletContainmentRead { Missing, Unreadable, Ok }

internal sealed record ContainmentPlugin(string Plugin, string? Folder, string? Version, string Reason, bool Enforced, int Strikes, string Error);

internal sealed record ContainmentReport(string Containment, string Mode, string WouldBe, string? StartReason, int UncleanStarts, string? Culprit,
	bool Settled, IReadOnlyList<ContainmentPlugin> Skipped, IReadOnlyList<ContainmentPlugin> WillSkip, bool HomeError);

internal static class GauntletContainmentPolicy
{
	internal const string FileName = "gauntlet-containment.json";
	internal const string RowId = "plugin-containment";
	internal const int MaxBytes = 1024 * 1024;
	internal const int MaxShown = 12;
	// Health actions, all run from Quick Access: "decky-update" starts Core Repair's Update Decky job (POST
	// /core/repair/run, main.py core_repair_update_decky); the "tv:" ones call Gauntlet's eternal/retry_plugin and
	// eternal/containment_reset routes in Big Picture.
	internal const string UpdateAction = "decky-update";
	internal const string ResetAction = "tv:containment-reset";
	internal const string RetryPrefix = "tv:containment-retry-";
	internal static readonly string[] Modes = { "normal", "safe", "stand-down" };
	internal static readonly string[] Reasons = { "crashed-at-start", "hung-at-start", "boot-loop", "safe-start", "stand-down" };
	// Reasons that last until the plugin is released or a new version comes (Try <plugin> again applies to these).
	internal static readonly string[] StickyReasons = { "crashed-at-start", "hung-at-start", "boot-loop" };

	internal static string DefaultPath() => GauntletHome.SettingsFile(FileName);

	internal static bool IsCorePlugin(string? plugin, string? folder) =>
		string.Equals(folder, "gaming-mode", StringComparison.OrdinalIgnoreCase)
		|| string.Equals(plugin, "Playhub", StringComparison.OrdinalIgnoreCase) || string.Equals(plugin, "gaming-mode", StringComparison.OrdinalIgnoreCase);

	internal static string DisplayName(ContainmentPlugin item) => IsCorePlugin(item.Plugin, item.Folder) ? "Core" : item.Plugin;

	// Format 1 only; entries without a plugin name or with an unknown reason are skipped, not fatal.
	internal static ContainmentReport? Parse(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("format", out JsonElement format)
				|| format.ValueKind != JsonValueKind.Number || !format.TryGetInt32(out int number) || number != 1) return null;
			string containment = Text(root, "containment") is { } c && c is "off" or "record" or "on" ? c : "record";
			JsonElement start = root.TryGetProperty("start", out JsonElement s) && s.ValueKind == JsonValueKind.Object ? s : default;
			string mode = Pick(start, "mode"), wouldBe = Pick(start, "wouldBe");
			string? reason = start.ValueKind == JsonValueKind.Object ? Text(start, "reason") is { } r ? Clean(r, 40) : null : null;
			int unclean = start.ValueKind == JsonValueKind.Object && start.TryGetProperty("uncleanStarts", out JsonElement u) && u.ValueKind == JsonValueKind.Number && u.TryGetInt32(out int n) && n > 0 ? n : 0;
			string? culprit = start.ValueKind == JsonValueKind.Object && Text(start, "culprit") is { } k && Clean(k, 60) is { Length: > 0 } kc ? kc : null;
			bool settled = start.ValueKind == JsonValueKind.Object && start.TryGetProperty("settled", out JsonElement st) && st.ValueKind == JsonValueKind.True;
			bool homeError = root.TryGetProperty("home", out JsonElement home) && home.ValueKind == JsonValueKind.Object
				&& home.TryGetProperty("error", out JsonElement he) && he.ValueKind == JsonValueKind.String && (he.GetString() ?? "").Length > 0;
			return new ContainmentReport(containment, mode, wouldBe, reason, unclean, culprit, settled, Plugins(root, "skipped", true), Plugins(root, "willSkip", false), homeError);
		}
		catch (JsonException) { return null; }
	}

	private static string Pick(JsonElement start, string name) =>
		start.ValueKind == JsonValueKind.Object && Text(start, name) is { } value && Modes.Contains(value) ? value : "normal";

	private static IReadOnlyList<ContainmentPlugin> Plugins(JsonElement root, string name, bool defaultEnforced)
	{
		var result = new List<ContainmentPlugin>();
		if (!root.TryGetProperty(name, out JsonElement list) || list.ValueKind != JsonValueKind.Array) return result;
		foreach (JsonElement item in list.EnumerateArray())
		{
			if (item.ValueKind != JsonValueKind.Object) continue;
			string plugin = Clean(Text(item, "plugin"), 60);
			string reason = Text(item, "reason") ?? "";
			if (plugin.Length == 0 || !Reasons.Contains(reason)) continue;
			bool enforced = item.TryGetProperty("enforced", out JsonElement e) ? e.ValueKind == JsonValueKind.True : defaultEnforced;
			int strikes = item.TryGetProperty("strikes", out JsonElement s) && s.ValueKind == JsonValueKind.Number && s.TryGetInt32(out int n) && n > 0 ? n : 0;
			result.Add(new(plugin, Text(item, "folder") is { } f ? Clean(f, 80) : null, Text(item, "version") is { } v ? Clean(v, 30) : null,
				reason, enforced, strikes, GauntletFailuresPolicy.ErrorLine(Text(item, "error"))));
			if (result.Count >= 50) break;
		}
		return result;
	}

	internal static (GauntletContainmentRead Read, ContainmentReport? Report) Read(string path)
	{
		try
		{
			if (!File.Exists(path)) return (GauntletContainmentRead.Missing, null);
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			if (stream.Length > MaxBytes) return (GauntletContainmentRead.Unreadable, null);
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			ContainmentReport? report = Parse(reader.ReadToEnd());
			return report is null ? (GauntletContainmentRead.Unreadable, null) : (GauntletContainmentRead.Ok, report);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
		{
			return (GauntletContainmentRead.Unreadable, null);
		}
	}

	// Null when there is nothing to say (no file, unreadable this round, containment off, a clean start with nothing held
	// back): the row is not drawn.
	internal static HealthRow? Row(GauntletContainmentRead read, ContainmentReport? report)
	{
		if (read != GauntletContainmentRead.Ok || report is null || report.Containment == "off") return null;
		var heldBack = report.Skipped.Where(item => item.Enforced).ToList();
		var watched = report.Skipped.Where(item => !item.Enforced).ToList();
		string state;
		HealthLevel level = HealthLevel.Attention;
		if (report.Mode == "stand-down") state = "stand-down";
		else if (report.Mode == "safe") state = "safe";
		else if (heldBack.Count > 0) state = "skipped";
		else if (watched.Count > 0 || report.WouldBe != "normal" || report.WillSkip.Count > 0) { state = "noted"; level = HealthLevel.Info; }
		else return null;

		// Shown items: what was held back (attention) or what would have been / will be (the note), each once.
		var items = new List<Dictionary<string, object?>>();
		var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
		void Add(ContainmentPlugin item, bool next)
		{
			if (items.Count >= MaxShown || !seen.Add(item.Plugin)) return;
			items.Add(new Dictionary<string, object?>
			{
				["plugin"] = item.Plugin, ["name"] = DisplayName(item), ["reason"] = item.Reason, ["enforced"] = item.Enforced && !next,
				["next"] = next, ["strikes"] = item.Strikes, ["error"] = item.Error, ["core"] = IsCorePlugin(item.Plugin, item.Folder),
				["retry"] = !next && item.Enforced && StickyReasons.Contains(item.Reason),
			});
		}
		foreach (ContainmentPlugin item in level == HealthLevel.Attention ? heldBack : watched) Add(item, false);
		foreach (ContainmentPlugin item in report.WillSkip) Add(item, true);

		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["containment"] = report.Containment, ["mode"] = report.Mode, ["wouldBe"] = report.WouldBe, ["reason"] = report.StartReason,
			["uncleanStarts"] = report.UncleanStarts, ["settled"] = report.Settled, ["homeError"] = report.HomeError,
			["culprit"] = report.Culprit is null ? null : DisplayName(new ContainmentPlugin(report.Culprit, null, null, "boot-loop", true, 0, "")),
			["items"] = items,
			// Names the update check's plugins step reads (core3506.ts pluginsStep): only what was really held back.
			["plugins"] = level == HealthLevel.Attention
				? heldBack.Select(DisplayName).Distinct(StringComparer.OrdinalIgnoreCase).Take(MaxShown).ToList()
				: new List<string>(),
		};
		return new HealthRow(RowId, level, state, data);
	}

	private static string Clean(string? text, int max)
	{
		string value = new string((text ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
		return value.Length > max ? value[..max] : value;
	}

	private static string? Text(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
