using System;
using System.IO;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Playhub.Shared;

// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): where Eternal-Gauntlet keeps its
// settings. Gauntlet moves its root to DECKY_HOME with a one-time copy and writes <home>\settings\gauntlet-home.json last
// (its commit point); before that, and without DECKY_HOME, the root is %USERPROFILE%\homebrew (Gauntlet ETERNAL.md,
// "Home folder"). Core reads Gauntlet's reports (failures, containment) and marks its own restarts in the start ledger
// through this one answer. 3.5.7 sets no DECKY_HOME (GauntletSwitches), so this is homebrew unless the variable was set
// by hand. Core's other homebrew users are not routed through here yet (the list is in the doc).
public static class GauntletHome
{
	public const string Variable = "DECKY_HOME";
	public const string MarkerName = "gauntlet-home.json";

	// The DECKY_HOME the loader gets: a value already in the environment wins (GauntletSwitches.Apply keeps it), else
	// Core's switch when it sets one.
	public static string? Configured(Func<string, string?> environment)
	{
		string? value = environment(Variable);
		if (!string.IsNullOrWhiteSpace(value)) return value.Trim();
		foreach ((string name, string switchValue) in GauntletSwitches.Values)
			if (string.Equals(name, Variable, StringComparison.Ordinal) && !string.IsNullOrWhiteSpace(switchValue)) return switchValue.Trim();
		return null;
	}

	// Pure: DECKY_HOME once its marker exists (the move finished), else the old tree. A relative or malformed value is
	// ignored, as Gauntlet ignores it.
	public static string Resolve(string? configured, string userProfile, Func<string, bool> fileExists)
	{
		string legacy = Path.Combine(userProfile, "homebrew");
		if (string.IsNullOrWhiteSpace(configured)) return legacy;
		string home;
		try
		{
			if (!Path.IsPathFullyQualified(configured)) return legacy;
			home = Path.GetFullPath(configured);
		}
		catch (Exception error) when (error is ArgumentException or NotSupportedException or PathTooLongException) { return legacy; }
		try { return fileExists(Path.Combine(home, "settings", MarkerName)) ? home : legacy; }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return legacy; }
	}

	public static string Root() =>
		Resolve(Configured(Environment.GetEnvironmentVariable), Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), File.Exists);

	public static string SettingsFolder() => Path.Combine(Root(), "settings");

	public static string SettingsFile(string name) => Path.Combine(SettingsFolder(), name);
}

public enum GauntletLedgerMark { Marked, AlreadyClean, NoBoot, Missing, Unreadable, Failed }

// Eternal Core 3.5.7: Gauntlet's boot-loop guard counts a start as unclean until it settles (every plugin backend has an
// outcome and the loader stayed up 60 s more) or the loader shut down on purpose. On Windows Core stops the loader with
// TerminateProcess (DeckyProcessTree), so no exit hook runs: a restart Core makes within that minute would look like a
// crash. After Core has stopped the loader on purpose (and before it starts the next one, under DeckyStartupGuard's
// lock), it writes into the newest boot exactly what Gauntlet's own shutdown would have written: "ended": "shutdown",
// plus who and when ("endedBy", "endedAt"; Gauntlet keeps unknown keys). Only an unsettled boot that has not ended is
// touched; everything else in the file is kept. Written as UTF-8 without a BOM (Gauntlet reads it with Python's utf-8).
public static class GauntletStartLedger
{
	public const string FileName = "gauntlet-starts.json";
	public const int MaxBytes = 4 * 1024 * 1024;

	private static readonly JsonSerializerOptions Write = new() { WriteIndented = true, Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

	// Pure: the ledger with its newest boot marked as a deliberate stop, or the reason nothing changed.
	public static (GauntletLedgerMark Mark, string? Json) Mark(string? json, string by, DateTimeOffset now)
	{
		JsonNode? root;
		try { root = JsonNode.Parse(json ?? ""); }
		catch (JsonException) { return (GauntletLedgerMark.Unreadable, null); }
		if (root is not JsonObject ledger || !IsFormatOne(ledger["format"]) || ledger["boots"] is not JsonArray boots)
			return (GauntletLedgerMark.Unreadable, null);
		if (boots.Count == 0 || boots[boots.Count - 1] is not JsonObject boot) return (GauntletLedgerMark.NoBoot, null);
		bool settled = boot["settled"] is JsonValue value && value.GetValueKind() == JsonValueKind.True;
		if (settled || boot["ended"] is not null) return (GauntletLedgerMark.AlreadyClean, null);
		boot["ended"] = "shutdown";
		boot["endedBy"] = by.Length > 60 ? by[..60] : by;
		boot["endedAt"] = now.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", System.Globalization.CultureInfo.InvariantCulture);
		return (GauntletLedgerMark.Marked, ledger.ToJsonString(Write));
	}

	private static bool IsFormatOne(JsonNode? node)
	{
		try { return node is JsonValue value && value.GetValueKind() == JsonValueKind.Number && value.GetValue<double>() == 1; }
		catch (Exception error) when (error is FormatException or InvalidOperationException) { return false; }
	}

	// Reads with sharing, replaces atomically. Never throws: a ledger Core cannot mark is left as it is.
	public static GauntletLedgerMark MarkStopped(string settingsFolder, string by, DateTimeOffset now)
	{
		string path = Path.Combine(settingsFolder, FileName);
		string? temporary = null;
		try
		{
			if (!File.Exists(path)) return GauntletLedgerMark.Missing;
			string text;
			using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
			{
				if (stream.Length > MaxBytes) return GauntletLedgerMark.Unreadable;
				using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
				text = reader.ReadToEnd();
			}
			(GauntletLedgerMark mark, string? json) = Mark(text, by, now);
			if (mark != GauntletLedgerMark.Marked || json is null) return mark;
			temporary = path + "." + Guid.NewGuid().ToString("N") + ".core.tmp";
			File.WriteAllText(temporary, json, new UTF8Encoding(false));
			File.Move(temporary, path, overwrite: true);
			temporary = null;
			return GauntletLedgerMark.Marked;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
		{
			return GauntletLedgerMark.Failed;
		}
		finally
		{
			if (temporary is not null) { try { File.Delete(temporary); } catch (Exception error) when (error is IOException or UnauthorizedAccessException) { } }
		}
	}
}
