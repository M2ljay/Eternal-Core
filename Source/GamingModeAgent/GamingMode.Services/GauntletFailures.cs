using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;

namespace GamingMode.Services;

// Eternal Core Mark IV: Core Health reads the plugin failures Eternal-Gauntlet records (docs/eternal/GAUNTLET.md;
// format in Gauntlet's ETERNAL.md): %USERPROFILE%\homebrew\settings\gauntlet-failures.json, the failures that are
// still current, written by the loader with an atomic replace. Read with sharing (never locked, so the loader's
// rename is never blocked); a missing file means no failures recorded, an unreadable one is "no data this round".
// The row names each failing plugin and the stage it failed at ("Awesome Mix: start"), with one masked error line.
internal enum GauntletFailuresRead { Missing, Unreadable, Ok }

internal sealed record GauntletFailure(string Plugin, string? Folder, string Stage, string Error, DateTimeOffset? Time, int Count, string? Loader);

internal static class GauntletFailuresPolicy
{
	internal const string FileName = "gauntlet-failures.json";
	internal const int MaxBytes = 1024 * 1024;
	internal const int MaxShown = 12;
	internal static readonly string[] Stages = { "scan", "load", "start", "frontend", "install", "uninstall" };

	// 3.5.7: through Gauntlet's home (Shared/GauntletHome.cs): homebrew today, DECKY_HOME once Gauntlet has moved there.
	internal static string DefaultPath() => global::Playhub.Shared.GauntletHome.SettingsFile(FileName);

	// Format 1 only; entries with an unknown stage or no plugin name are skipped, not fatal.
	internal static IReadOnlyList<GauntletFailure>? Parse(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("format", out JsonElement format)
				|| format.ValueKind != JsonValueKind.Number || !format.TryGetInt32(out int number) || number != 1) return null;
			if (!root.TryGetProperty("failures", out JsonElement list) || list.ValueKind != JsonValueKind.Array) return null;
			var result = new List<GauntletFailure>();
			foreach (JsonElement item in list.EnumerateArray())
			{
				if (item.ValueKind != JsonValueKind.Object) continue;
				string plugin = Clean(Text(item, "plugin"), 60);
				string stage = Text(item, "stage") ?? "";
				if (plugin.Length == 0 || !Stages.Contains(stage)) continue;
				string? folder = Text(item, "folder") is { } f ? Clean(f, 80) : null;
				DateTimeOffset? time = Text(item, "time") is { } t && DateTimeOffset.TryParse(t, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out DateTimeOffset parsed) ? parsed : null;
				int count = item.TryGetProperty("count", out JsonElement c) && c.ValueKind == JsonValueKind.Number && c.TryGetInt32(out int n) && n > 0 ? n : 1;
				result.Add(new(plugin, folder, stage, ErrorLine(Text(item, "error")), time, count, Text(item, "loader") is { } l ? Clean(l, 30) : null));
				if (result.Count >= 50) break;
			}
			return result;
		}
		catch (JsonException) { return null; }
	}

	// A traceback's last line is the exception ("ModuleNotFoundError: No module named 'x'"); masked for the TV.
	internal static string ErrorLine(string? error)
	{
		string last = (error ?? "").Split('\n').Select(line => line.Trim()).LastOrDefault(line => line.Length > 0) ?? "";
		return last.Length == 0 ? "" : DeckyLogPolicy.Sanitize(last);
	}

	internal static (GauntletFailuresRead Read, IReadOnlyList<GauntletFailure> Failures) Read(string path)
	{
		try
		{
			if (!File.Exists(path)) return (GauntletFailuresRead.Missing, Array.Empty<GauntletFailure>());
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			if (stream.Length > MaxBytes) return (GauntletFailuresRead.Unreadable, Array.Empty<GauntletFailure>());
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			IReadOnlyList<GauntletFailure>? failures = Parse(reader.ReadToEnd());
			return failures is null ? (GauntletFailuresRead.Unreadable, Array.Empty<GauntletFailure>()) : (GauntletFailuresRead.Ok, failures);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
		{
			return (GauntletFailuresRead.Unreadable, Array.Empty<GauntletFailure>());
		}
	}

	// "plugin-failures": OK "none" (also when there is no file or it could not be read this round: no data is not a
	// problem), Attention "found" with the newest failures first.
	internal static HealthRow Row(GauntletFailuresRead read, IReadOnlyList<GauntletFailure> failures)
	{
		var data = new Dictionary<string, object?>(StringComparer.Ordinal)
		{
			["read"] = read switch { GauntletFailuresRead.Ok => "ok", GauntletFailuresRead.Missing => "missing", _ => "unreadable" },
		};
		if (failures.Count == 0) return new HealthRow("plugin-failures", HealthLevel.Ok, "none", data);
		var shown = failures.OrderByDescending(item => item.Time ?? DateTimeOffset.MinValue).Take(MaxShown).ToList();
		data["count"] = failures.Count;
		data["plugins"] = failures.Select(item => item.Plugin).Distinct(StringComparer.OrdinalIgnoreCase).Take(MaxShown).ToList();
		data["items"] = shown.Select(item => new Dictionary<string, object?>
		{
			["plugin"] = item.Plugin, ["stage"] = item.Stage, ["count"] = item.Count, ["error"] = item.Error,
			["time"] = item.Time?.ToString("o", CultureInfo.InvariantCulture),
		}).ToList();
		return new HealthRow("plugin-failures", HealthLevel.Attention, "found", data);
	}

	private static string Clean(string? text, int max)
	{
		string value = new string((text ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
		return value.Length > max ? value[..max] : value;
	}

	private static string? Text(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
