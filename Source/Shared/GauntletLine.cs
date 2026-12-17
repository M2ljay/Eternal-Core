using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core Mark IV: Core bundles Eternal-Gauntlet (M2ljay/Eternal-Gauntlet, the owner's Decky Loader fork, GPLv2)
// in two lines, and picks the one that matches the Steam client (docs/eternal/GAUNTLET.md):
// - 3.x (branch eternal/v3) finds Steam's internals through webpack: stable Steam up to the 2026 ES-module switch;
// - 4.x (branch eternal/main) loads only Steam's ES modules: stable from client 1797451042 (December 2026), the beta and the
//   Steam Frame.
// Gauntlet's ETERNAL.md says how the clients differ on disk: the ES-module client's <Steam>\steamui\index.html loads
// <script type="module">. That marker has not been confirmed on a real client yet, so the choice below also weighs the
// live CEF probe (SteamClientKindProbe), logs why, and a manual override (gaming.deckyLine in
// %APPDATA%\GamingMode\config.json: "auto", "3" or "4") wins over both.
//
// Pure apart from the small readers (ReadSteamUi, ReadOverride, ReadMarker), which never throw.
public enum GauntletLineOverride { Auto, Three, Four }

public sealed record GauntletLineChoice(int Major, string Reason, bool Manual = false);

// What Core installed in homebrew\services (core-decky.json, written by the app after a successful install).
public sealed record InstalledDeckyMarker(string Source, int Major, string Version, string? Commit, string? Repository);

public static class GauntletLine
{
	public const int WebpackMajor = 3;
	public const int ModulesMajor = 4;
	public const string OverrideKey = "deckyLine";
	public const string MarkerName = "core-decky.json";
	public const string GauntletSource = "gauntlet";
	public const string UpstreamSource = "upstream";
	internal const int MaxIndexBytes = 2 * 1024 * 1024;

	private static readonly Regex ScriptTag = new(@"<script\b[^>]*>", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
	private static readonly Regex ModuleType = new(@"\btype\s*=\s*(?:""\s*module\s*""|'\s*module\s*'|module(?=[\s/>]))",
		RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

	// "auto" (or anything else), "3"/"3.x"/"v3"/"webpack", "4"/"4.x"/"v4"/"modules".
	public static GauntletLineOverride ParseOverride(string? value) => (value ?? "").Trim().ToLowerInvariant() switch
	{
		"3" or "3.x" or "v3" or "webpack" => GauntletLineOverride.Three,
		"4" or "4.x" or "v4" or "modules" => GauntletLineOverride.Four,
		_ => GauntletLineOverride.Auto,
	};

	public static string OverrideText(GauntletLineOverride value) => value switch
	{
		GauntletLineOverride.Three => "3",
		GauntletLineOverride.Four => "4",
		_ => "auto",
	};

	// <Steam>\steamui\index.html: the ES-module client if any <script> tag has type="module"; webpack if it has scripts
	// but none is a module; Unknown when there is no file, no text or no script at all.
	public static SteamUiKind KindFromIndexHtml(string? html)
	{
		if (string.IsNullOrWhiteSpace(html)) return SteamUiKind.Unknown;
		bool any = false;
		foreach (Match tag in ScriptTag.Matches(html))
		{
			any = true;
			if (ModuleType.IsMatch(tag.Value)) return SteamUiKind.EsModules;
		}
		return any ? SteamUiKind.Webpack : SteamUiKind.Unknown;
	}

	public static int MajorFor(SteamUiKind kind) => kind == SteamUiKind.EsModules ? ModulesMajor : WebpackMajor;

	public static SteamUiKind ClientFor(int major) => major >= ModulesMajor ? SteamUiKind.EsModules : SteamUiKind.Webpack;

	// THE choice. Manual override first; then the file marker and the running Steam (when both are known and disagree,
	// the running Steam wins: the marker is unconfirmed); then whichever is known; else 3.x (today's stable Steam).
	public static GauntletLineChoice Choose(GauntletLineOverride manual, SteamUiKind file, SteamUiKind probe)
	{
		if (manual == GauntletLineOverride.Three) return new(WebpackMajor, "manual override (deckyLine = 3)", Manual: true);
		if (manual == GauntletLineOverride.Four) return new(ModulesMajor, "manual override (deckyLine = 4)", Manual: true);
		if (file != SteamUiKind.Unknown && probe != SteamUiKind.Unknown && file != probe)
			return new(MajorFor(probe), $"steamui\\index.html says {Name(file)} but the running Steam says {Name(probe)}: following the running Steam");
		if (file != SteamUiKind.Unknown) return new(MajorFor(file), $"steamui\\index.html: {Name(file)}" + (probe == file ? " (the running Steam agrees)" : ""));
		if (probe != SteamUiKind.Unknown) return new(MajorFor(probe), $"the running Steam: {Name(probe)} (steamui\\index.html not readable)");
		return new(WebpackMajor, "Steam's client could not be read: 3.x, for today's stable Steam");
	}

	private static string Name(SteamUiKind kind) => kind == SteamUiKind.EsModules ? "ES modules" : kind == SteamUiKind.Webpack ? "webpack" : "unknown";

	// Reads <steamRoot>\steamui\index.html without locking it (Steam may rewrite it during an update).
	public static (SteamUiKind Kind, string Detail) ReadSteamUi(string? steamRoot)
	{
		if (string.IsNullOrWhiteSpace(steamRoot)) return (SteamUiKind.Unknown, "Steam folder not found");
		string path = Path.Combine(steamRoot, "steamui", "index.html");
		try
		{
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			if (stream.Length > MaxIndexBytes) return (SteamUiKind.Unknown, "steamui\\index.html is too large");
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			SteamUiKind kind = KindFromIndexHtml(reader.ReadToEnd());
			return (kind, kind == SteamUiKind.Unknown ? "steamui\\index.html has no script tag" : "steamui\\index.html");
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
		{
			return (SteamUiKind.Unknown, "steamui\\index.html not readable (" + error.GetType().Name + ")");
		}
	}

	// gaming.deckyLine in %APPDATA%\GamingMode\config.json (the agent's ModeConfig; the app reads the same file).
	public static GauntletLineOverride ParseOverrideFromConfig(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			if (document.RootElement.ValueKind != JsonValueKind.Object) return GauntletLineOverride.Auto;
			foreach (JsonProperty section in document.RootElement.EnumerateObject())
			{
				if (!section.NameEquals("gaming") && !section.NameEquals("Gaming")) continue;
				if (section.Value.ValueKind != JsonValueKind.Object) continue;
				foreach (JsonProperty setting in section.Value.EnumerateObject())
					if (string.Equals(setting.Name, OverrideKey, StringComparison.OrdinalIgnoreCase))
						return setting.Value.ValueKind switch
						{
							JsonValueKind.String => ParseOverride(setting.Value.GetString()),
							JsonValueKind.Number => ParseOverride(setting.Value.GetRawText()),
							_ => GauntletLineOverride.Auto,
						};
			}
		}
		catch (JsonException) { }
		return GauntletLineOverride.Auto;
	}

	public static string DefaultConfigPath() =>
		Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "GamingMode", "config.json");

	public static GauntletLineOverride ReadOverride(string? configPath = null)
	{
		try
		{
			string path = configPath ?? DefaultConfigPath();
			if (!File.Exists(path) || new FileInfo(path).Length > 4 * 1024 * 1024) return GauntletLineOverride.Auto;
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			return ParseOverrideFromConfig(reader.ReadToEnd());
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException)
		{
			return GauntletLineOverride.Auto;
		}
	}

	// ---------- the installed marker (homebrew\services\core-decky.json) ----------

	public static string FormatMarker(InstalledDeckyMarker marker) => JsonSerializer.Serialize(new Dictionary<string, object?>
	{
		["format"] = 1,
		["source"] = marker.Source,
		["major"] = marker.Major,
		["version"] = marker.Version,
		["commit"] = marker.Commit,
		["repository"] = marker.Repository,
	}, new JsonSerializerOptions { WriteIndented = true });

	public static InstalledDeckyMarker? ParseMarker(string? json)
	{
		try
		{
			using JsonDocument document = JsonDocument.Parse(json ?? "");
			JsonElement root = document.RootElement;
			if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("format", out JsonElement format)
				|| format.ValueKind != JsonValueKind.Number || !format.TryGetInt32(out int number) || number != 1) return null;
			string source = Text(root, "source") ?? "";
			if (source is not (GauntletSource or UpstreamSource)) return null;
			if (!root.TryGetProperty("major", out JsonElement major) || major.ValueKind != JsonValueKind.Number || !major.TryGetInt32(out int value) || value is < 1 or > 99) return null;
			string version = Text(root, "version") ?? "";
			if (!DeckySteamPairing.TryParseDeckyVersion(version, out Version parsed) || parsed.Major != value) return null;
			string? commit = Text(root, "commit");
			if (commit is not null && !Regex.IsMatch(commit, "^[0-9a-f]{7,40}$", RegexOptions.CultureInvariant)) commit = null;
			return new(source, value, version, commit, Text(root, "repository"));
		}
		catch (JsonException) { return null; }
	}

	public static InstalledDeckyMarker? ReadMarker(string servicesFolder)
	{
		try
		{
			string path = Path.Combine(servicesFolder, MarkerName);
			if (!File.Exists(path) || new FileInfo(path).Length > 64 * 1024) return null;
			using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
			using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
			return ParseMarker(reader.ReadToEnd());
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { return null; }
	}

	// The agent's re-check after a Steam client change: swap only a Gauntlet that Core installed (never the user's own
	// or an upstream Decky), only when the line differs, and only once per (installed, wanted, Steam version): a failed
	// swap is not retried in a loop, but the next Steam version asks again.
	public static bool ShouldSwap(InstalledDeckyMarker? installed, GauntletLineChoice wanted, string? steamVersion, string? lastAttempt, out string attemptKey)
	{
		attemptKey = "";
		if (installed is null || installed.Source != GauntletSource || installed.Major == wanted.Major) return false;
		attemptKey = $"{installed.Major}>{wanted.Major}@{steamVersion ?? "?"}";
		return !string.Equals(attemptKey, lastAttempt, StringComparison.Ordinal);
	}

	// 3.5.8: the Decky a Steam update will run with (docs/eternal/STEAM-UPDATES.md, "The Decky swap"). When the pending
	// client is the other kind than the installed Gauntlet's line, and Core bundles the line for the pending kind, the
	// update job swaps Decky to that line after the backup and before Steam starts, so the gate judges that line, not
	// the installed one. No swap (the installed Decky is judged as before) when: the pending kind is unknown; the
	// installed Decky is not a Gauntlet Core installed (upstream, the user's own, none); the manual override
	// (gaming.deckyLine) is set, since the user chose the line; the line already matches; or the wanted line is not
	// bundled or not valid. bundledVersion: the version of the bundled line for a major (its PACKAGE-MANIFEST.json), or
	// null when that line is not bundled.
	public static SteamUpdateDeckyPlan PlanForSteamUpdate(InstalledDeckyMarker? installed, GauntletLineOverride manual, SteamUiKind pending,
		Func<int, string?> bundledVersion)
	{
		if (pending == SteamUiKind.Unknown) return SteamUpdateDeckyPlan.Keep("the pending client's kind is not known");
		if (installed is null || installed.Source != GauntletSource) return SteamUpdateDeckyPlan.Keep("the installed Decky is not an Eternal-Gauntlet Core installed");
		if (manual != GauntletLineOverride.Auto) return SteamUpdateDeckyPlan.Keep($"the manual override (deckyLine = {OverrideText(manual)}) chooses the line");
		int wanted = MajorFor(pending);
		if (installed.Major == wanted) return SteamUpdateDeckyPlan.Keep($"Eternal-Gauntlet {installed.Version} already matches the pending {Name(pending)} client");
		string? version = bundledVersion(wanted);
		if (version is null || !DeckySteamPairing.TryParseDeckyVersion(version, out Version parsed) || parsed.Major != wanted)
			return SteamUpdateDeckyPlan.Keep($"the pending client is {Name(pending)} but Eternal-Gauntlet {wanted}.x is not bundled");
		return new(installed.Major, wanted, version, parsed,
			$"the pending client is {Name(pending)}: Eternal-Gauntlet {installed.Version} is swapped for the bundled {version} with the update");
	}

	private static string? Text(JsonElement element, string name) =>
		element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}

// What a Steam update does with Decky: keep it (SwapTo null), or swap the installed Gauntlet line (SwapFrom) for the
// bundled line SwapTo (version Version, parsed as Paired for the gate) before Steam starts, and back on a rollback.
public sealed record SteamUpdateDeckyPlan(int? SwapFrom, int? SwapTo, string? Version, Version? Paired, string Reason)
{
	public bool Swaps => SwapFrom is not null && SwapTo is not null;
	public static SteamUpdateDeckyPlan Keep(string reason) => new(null, null, null, null, reason);
}
