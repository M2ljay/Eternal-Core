using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the agent's half of two
// checks Core's Big Picture plugin runs on its own and writes beside the agent's settings.
//
// 1. The update check (core-smoke.json): after every update of Core (the full setup, or a smaller update of Core's plugin
//    alone), the plugin checks itself once, in under ten seconds and with no user action: the agent's routes, the plugin,
//    Core UI's mark on the page, Home, Quick Access (only with no game and nobody at the controller), the boot cue, the
//    plugins Decky loaded, the frame counter's permission and whether backups are set up. The plugin writes the result;
//    the agent only reads it for Health's "After the update" row. Nothing here can change a setting or start anything.
// 2. The Steam beta check (steam-lab.json): after every Steam client update (its version or branch changed), at an idle
//    moment, the plugin runs the UI tour's quick subset (Core UI's class maps, its selector table, a few key checks) and
//    compares it with the last run that was good. Health's "Steam beta check" row names what Steam changed. Core never
//    changes Steam's beta setting: it reads the branch Steam is on, nothing more.
//
// Both files are plugin data: every field is validated here as if it came from anywhere (names from a closed list or a
// plain-name pattern, short single-line text, bounded lists), and anything else makes the row go away rather than show
// something Core cannot vouch for. Pure apart from Read* (tests: Source/ConsoleBackup.Tests, FoundationsTests.cs).
internal sealed record FoundationHealth(string Level, string State, IReadOnlyDictionary<string, object?> Data);

internal sealed record UpdateSmokeStep(string Key, string Status, string? Reason);

internal sealed record UpdateSmokeResult(string Build, string Version, string Plugin, string? From, string Kind, DateTimeOffset At, bool Ok, int Ms,
	IReadOnlyList<UpdateSmokeStep> Steps, bool UndoOffered);

internal static class CoreUpdateSmoke
{
	internal const string FileName = "core-smoke.json";
	internal const int Format = 1;
	// The steps, in the order the plugin runs them (src/core3505Smoke.ts SMOKE_STEPS).
	internal static readonly string[] Steps = { "agent", "routes", "plugin", "core-ui", "home", "quick-access", "boot-cue", "plugins", "frame-counter", "backup" };
	internal static readonly string[] Statuses = { "ok", "failed", "skipped", "warning" };
	internal static readonly string[] Kinds = { "full", "component", "install" };
	// After this long the row stops speaking about "the update": a two-week-old pass says nothing about today.
	internal static readonly TimeSpan ShownFor = TimeSpan.FromDays(14);

	private static readonly Regex Version3 = new(@"^\d{1,5}\.\d{1,5}\.\d{1,5}$", RegexOptions.CultureInvariant);

	internal static UpdateSmokeResult? Parse(string? json)
	{
		if (string.IsNullOrWhiteSpace(json) || json.Length > 64 * 1024) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || Int(root, "format") != Format) return null;
			string? version = Text(root, "version"), plugin = Text(root, "plugin"), from = Text(root, "from"), kind = Text(root, "kind");
			if (version is null || !Version3.IsMatch(version) || plugin is null || !Version3.IsMatch(plugin) || kind is null || !Kinds.Contains(kind)) return null;
			if (from is not null && !Version3.IsMatch(from)) from = null;
			if (!DateTimeOffset.TryParse(Text(root, "at"), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTimeOffset at)) return null;
			if (!root.TryGetProperty("ok", out JsonElement okElement) || okElement.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return null;
			var steps = new List<UpdateSmokeStep>();
			if (!root.TryGetProperty("steps", out JsonElement list) || list.ValueKind != JsonValueKind.Array) return null;
			foreach (JsonElement item in list.EnumerateArray())
			{
				string? key = Text(item, "key"), status = Text(item, "status");
				if (key is null || !Steps.Contains(key) || status is null || !Statuses.Contains(status) || steps.Any(step => step.Key == key)) return null;
				steps.Add(new UpdateSmokeStep(key, status, Line(Text(item, "reason"), 160)));
			}
			bool ok = okElement.GetBoolean();
			// "ok" must agree with the steps: a file that says it passed with a failed step is not believed.
			if (ok == steps.Any(step => step.Status == "failed")) return null;
			int ms = Math.Clamp(Int(root, "ms") ?? 0, 0, 600_000);
			bool undo = root.TryGetProperty("undoOffered", out JsonElement undoElement) && undoElement.ValueKind == JsonValueKind.True;
			return new UpdateSmokeResult(version + "/" + plugin, version, plugin, from, kind, at, ok, ms, steps, undo);
		}
		catch (JsonException) { return null; }
	}

	internal static UpdateSmokeResult? Read(string configDirectory)
	{
		try
		{
			string path = Path.Combine(configDirectory, FileName);
			if (!File.Exists(path) || new FileInfo(path).Length > 64 * 1024) return null;
			return Parse(File.ReadAllText(path));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// Health's "After the update" row: passed (ok), passed with something to look at (info: backups not set up, the frame
	// counter's permission unknown), or failed (attention, with the steps that did not work). No row before the first
	// check, or once the last one is older than ShownFor.
	internal static FoundationHealth? Health(UpdateSmokeResult? result, string runningVersion, DateTimeOffset now)
	{
		if (result is null || now - result.At > ShownFor || result.At - now > TimeSpan.FromDays(1)) return null;
		var failed = result.Steps.Where(step => step.Status == "failed").Select(step => step.Key).ToArray();
		var warnings = result.Steps.Where(step => step.Status == "warning").Select(step => step.Key).ToArray();
		var data = new Dictionary<string, object?>
		{
			["version"] = result.Version, ["plugin"] = result.Plugin, ["from"] = result.From, ["kind"] = result.Kind, ["at"] = result.At,
			["ms"] = result.Ms, ["failed"] = failed, ["warnings"] = warnings, ["undoOffered"] = result.UndoOffered,
			// The check belongs to another Core than the one running now (a rollback since, an update not checked yet).
			["current"] = string.Equals(result.Version, runningVersion, StringComparison.Ordinal),
		};
		if (!result.Ok) return new FoundationHealth("attention", "failed", data);
		return new FoundationHealth(warnings.Length > 0 ? "info" : "ok", warnings.Length > 0 ? "passed-notes" : "passed", data);
	}

	internal static string? Line(string? text, int max)
	{
		if (text is null) return null;
		var clean = new string(text.Where(c => !char.IsControl(c)).ToArray()).Trim();
		return clean.Length == 0 ? null : clean.Length <= max ? clean : clean[..max];
	}

	internal static string? Text(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

	internal static int? Int(JsonElement parent, string name) =>
		parent.ValueKind == JsonValueKind.Object && parent.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out int number) ? number : null;
}

internal sealed record SteamLabChanges(IReadOnlyList<string> Maps, IReadOnlyList<string> Keys, IReadOnlyList<string> Targets, IReadOnlyList<string> Checks, IReadOnlyList<string> Routes)
{
	internal int Count => Maps.Count + Keys.Count + Targets.Count + Checks.Count + Routes.Count;
}

internal sealed record SteamLabRun(string? SteamVersion, string Branch, DateTimeOffset At, bool Ok, int Maps, int Targets, SteamLabChanges Changes, string? Baseline);

internal static class SteamLab
{
	internal const string FileName = "steam-lab.json";
	internal const int Format = 1;
	internal const int MaxNames = 40;

	// A Steam version as the agent and Steam report it (digits, maybe dotted); a branch name as Steam writes it in
	// package\beta (publicbeta, steamdeck_publicbeta, stable...). Names: class map keys, targets, routes, check names.
	private static readonly Regex SteamVersion = new(@"^[0-9][0-9.]{0,23}$", RegexOptions.CultureInvariant);
	private static readonly Regex Branch = new(@"^[A-Za-z0-9_.-]{1,64}$", RegexOptions.CultureInvariant);
	private static readonly Regex Name = new(@"^[A-Za-z0-9_.:/-]{1,96}$", RegexOptions.CultureInvariant);

	internal static SteamLabRun? Parse(string? json)
	{
		if (string.IsNullOrWhiteSpace(json) || json.Length > 256 * 1024) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || CoreUpdateSmoke.Int(root, "format") != Format) return null;
			if (!root.TryGetProperty("last", out JsonElement last) || last.ValueKind != JsonValueKind.Object) return null;
			string? version = CoreUpdateSmoke.Text(last, "steamVersion"), branch = CoreUpdateSmoke.Text(last, "branch");
			if (version is not null && !SteamVersion.IsMatch(version)) return null;
			if (branch is null || !Branch.IsMatch(branch)) return null;
			if (!DateTimeOffset.TryParse(CoreUpdateSmoke.Text(last, "at"), CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out DateTimeOffset at)) return null;
			if (!last.TryGetProperty("ok", out JsonElement okElement) || okElement.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return null;
			JsonElement changes = last.TryGetProperty("changes", out JsonElement found) && found.ValueKind == JsonValueKind.Object ? found : default;
			var parsed = new SteamLabChanges(Names(changes, "maps"), Names(changes, "keys"), Names(changes, "targets"), Names(changes, "checks"), Names(changes, "routes"));
			bool ok = okElement.GetBoolean();
			if (ok != (parsed.Count == 0)) return null;
			string? baseline = CoreUpdateSmoke.Text(last, "baseline");
			if (baseline is not null && !SteamVersion.IsMatch(baseline)) baseline = null;
			return new SteamLabRun(version, branch, at, ok, Math.Clamp(CoreUpdateSmoke.Int(last, "maps") ?? 0, 0, 999), Math.Clamp(CoreUpdateSmoke.Int(last, "targets") ?? 0, 0, 9999), parsed, baseline);
		}
		catch (JsonException) { return null; }
	}

	private static IReadOnlyList<string> Names(JsonElement parent, string name)
	{
		if (parent.ValueKind != JsonValueKind.Object || !parent.TryGetProperty(name, out JsonElement list) || list.ValueKind != JsonValueKind.Array) return Array.Empty<string>();
		var names = new List<string>();
		foreach (JsonElement item in list.EnumerateArray())
			if (item.ValueKind == JsonValueKind.String && item.GetString() is { } text && Name.IsMatch(text) && !names.Contains(text) && names.Count < MaxNames) names.Add(text);
		return names;
	}

	internal static SteamLabRun? Read(string configDirectory)
	{
		try
		{
			string path = Path.Combine(configDirectory, FileName);
			if (!File.Exists(path) || new FileInfo(path).Length > 256 * 1024) return null;
			return Parse(File.ReadAllText(path));
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// Health's "Steam beta check" row: the Steam version and branch the last check ran on; attention when Steam changed
	// something Core relies on (each kind counted, the first names shown), ok otherwise. No row before the first check.
	internal static FoundationHealth? Health(SteamLabRun? run)
	{
		if (run is null) return null;
		var data = new Dictionary<string, object?>
		{
			["steamVersion"] = run.SteamVersion, ["branch"] = run.Branch, ["at"] = run.At, ["baseline"] = run.Baseline,
			["maps"] = run.Maps, ["targets"] = run.Targets,
			["missingMaps"] = run.Changes.Maps, ["missingKeys"] = run.Changes.Keys, ["brokenTargets"] = run.Changes.Targets,
			["failedChecks"] = run.Changes.Checks, ["missingRoutes"] = run.Changes.Routes,
		};
		return run.Ok ? new FoundationHealth("ok", "same", data) : new FoundationHealth("attention", "changed", data);
	}
}
