using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace GamingMode.Services;

// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md): Quick Access > Core's desktop toggles. What the agent owns:
// - HDR on the display Big Picture is on (Windows' advanced colour, no administrator rights; WindowsDisplays);
// - the performance overlay level the user chose ("off", "fps", "compact", "full"), kept here. 3.5.3: drawn by Core's own
//   overlay (the agent's HUD in Core's look, LivePerformanceCoreLook.cs) in the corner chosen here ("top-left" default),
//   or, when the source is "steam", by Steam's own performance monitor, which only Big Picture can switch; the plugin's
//   coreQuickOverlay.ts applies either, and never both at once;
// - per-game profiles, keyed by Steam app id: whether the profile is on, and its HDR, applied when that game starts and
//   put back when it ends (QuickHdrPolicy). Frame limit, AMD Anti-Lag and Lossless Scaling live in the plugin's own
//   per-game profiles (quick_settings: Radeon through AMD's ADLX helper, Lossless Scaling through its own settings), which
//   the plugin relays merge into the same answer; the agent keeps a copy of what was asked and answers them unsupported.
// Pure here (Source/CoreHealth.Tests, QuickSettingsTests): the stored state, the request checks, the answer and the
// per-game HDR steps. The Windows calls are in ConsoleGuards.Windows.cs (WindowsDisplays) and MarkIIIHost.Quick.cs.
internal sealed record QuickGameProfile
{
	public string? Name { get; init; }
	public bool Enabled { get; init; }
	public int? FrameLimit { get; init; }
	public bool AntiLag { get; init; }
	public bool Lossless { get; init; }
	public bool Hdr { get; init; }
}

// Per-game HDR for the game running now: the game, HDR before it started, what Core set (null: nothing, HDR was already
// on) and whether the user switched HDR by hand since (then Core neither sets it again nor puts it back). Kept on disk
// so an agent restart still puts HDR back when the game ends.
internal sealed record QuickHdrApplied(uint AppId, bool Before, bool? Set, bool Released = false);

internal sealed record QuickSettingsState
{
	public string Overlay { get; init; } = "off";
	public string OverlayCorner { get; init; } = "top-left";
	public string OverlaySource { get; init; } = "core";
	public Dictionary<string, QuickGameProfile> Games { get; init; } = new(StringComparer.Ordinal);
	public QuickHdrApplied? Applied { get; init; }
}

internal sealed record QuickSetRequest(bool? Hdr, string? Overlay, string? OverlayCorner = null, string? OverlaySource = null);

internal sealed record QuickGameRequest(uint AppId, bool? Enabled, bool FrameLimitGiven, int? FrameLimit, bool? AntiLag, bool? Lossless, bool? Hdr);

internal static class QuickSettingsPolicy
{
	internal static readonly string[] OverlayLevels = { "off", "fps", "compact", "full" };
	internal static readonly string[] OverlayCorners = { "top-left", "top-right", "bottom-left", "bottom-right" };
	internal static readonly string[] OverlaySources = { "core", "steam" };
	internal const int MinFrameLimit = 30, MaxFrameLimit = 300, MaxGames = 500;
	internal const string FileName = "quick-settings.json";

	private static readonly JsonSerializerOptions Json = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase, WriteIndented = true, DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull };

	internal static QuickSettingsState Load(string path)
	{
		try
		{
			if (!File.Exists(path) || new FileInfo(path).Length > 512 * 1024) return new();
			QuickSettingsState? state = JsonSerializer.Deserialize<QuickSettingsState>(File.ReadAllText(path), Json);
			return state is null ? new() : Clean(state);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException or NotSupportedException) { return new(); }
	}

	internal static void Save(string path, QuickSettingsState state) => global::Playhub.Shared.AtomicFile.WriteAllText(path, JsonSerializer.Serialize(Clean(state), Json));

	// Unknown levels, bad app ids and frame limits outside the range are dropped; at most MaxGames profiles.
	internal static QuickSettingsState Clean(QuickSettingsState state)
	{
		var games = new Dictionary<string, QuickGameProfile>(StringComparer.Ordinal);
		foreach ((string key, QuickGameProfile profile) in (state.Games ?? new()).Take(MaxGames))
			if (ValidAppId(key, out uint _) && profile is not null)
				games[key] = profile with { FrameLimit = profile.FrameLimit is int limit && limit is >= MinFrameLimit and <= MaxFrameLimit ? limit : null, Name = Short(profile.Name) };
		return state with
		{
			Overlay = OverlayLevels.Contains(state.Overlay) ? state.Overlay : "off",
			OverlayCorner = OverlayCorners.Contains(state.OverlayCorner) ? state.OverlayCorner : "top-left",
			OverlaySource = OverlaySources.Contains(state.OverlaySource) ? state.OverlaySource : "core",
			Games = games,
		};
	}

	internal static bool ValidAppId(string? text, out uint appId) =>
		uint.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out appId) && appId > 0;

	private static string? Short(string? name)
	{
		string clean = new string((name ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
		return clean.Length == 0 ? null : clean.Length > 120 ? clean[..120] : clean;
	}

	private static bool? Bool(IReadOnlyDictionary<string, string?> body, string name, ref string? error)
	{
		if (!body.TryGetValue(name, out string? value)) return null;
		if (value is "true") return true;
		if (value is "false") return false;
		error = "bad-request";
		return null;
	}

	// POST /core/quick {hdr?: bool, overlay?: "off"|"fps"|"compact"|"full", overlayCorner?: "top-left"|"top-right"|
	// "bottom-left"|"bottom-right", overlaySource?: "core"|"steam"}. Error: "bad-request".
	internal static (QuickSetRequest? Request, string? Error) ParseSet(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Keys.Any(key => key is not ("hdr" or "overlay" or "overlayCorner" or "overlaySource"))) return (null, "bad-request");
		string? error = null;
		bool? hdr = Bool(body, "hdr", ref error);
		string? One(string name, string[] allowed)
		{
			if (!body.TryGetValue(name, out string? value)) return null;
			if (value is not null && allowed.Contains(value)) return value;
			error = "bad-request";
			return null;
		}
		string? overlay = One("overlay", OverlayLevels), corner = One("overlayCorner", OverlayCorners), source = One("overlaySource", OverlaySources);
		return error is null ? (new QuickSetRequest(hdr, overlay, corner, source), null) : (null, error);
	}

	internal static QuickSettingsState Apply(QuickSettingsState state, QuickSetRequest request) => state with
	{
		Overlay = request.Overlay ?? state.Overlay,
		OverlayCorner = request.OverlayCorner ?? state.OverlayCorner,
		OverlaySource = request.OverlaySource ?? state.OverlaySource,
	};

	// POST /core/quick/game {appId, enabled?, frameLimit? (30-300, or null to clear), antiLag?, lossless?, hdr?}.
	internal static (QuickGameRequest? Request, string? Error) ParseGame(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Keys.Any(key => key is not ("appId" or "enabled" or "frameLimit" or "antiLag" or "lossless" or "hdr"))) return (null, "bad-request");
		if (!body.TryGetValue("appId", out string? id) || !ValidAppId(id, out uint appId)) return (null, "bad-request");
		string? error = null;
		bool? enabled = Bool(body, "enabled", ref error), antiLag = Bool(body, "antiLag", ref error), lossless = Bool(body, "lossless", ref error), hdr = Bool(body, "hdr", ref error);
		bool limitGiven = body.TryGetValue("frameLimit", out string? limitText);
		int? limit = null;
		if (limitGiven && limitText is not null)
		{
			if (int.TryParse(limitText, NumberStyles.None, CultureInfo.InvariantCulture, out int value) && value is >= MinFrameLimit and <= MaxFrameLimit) limit = value;
			else error = "bad-request";
		}
		return error is null ? (new QuickGameRequest(appId, enabled, limitGiven, limit, antiLag, lossless, hdr), null) : (null, error);
	}

	internal static QuickGameProfile Profile(QuickSettingsState state, uint appId) =>
		state.Games.TryGetValue(appId.ToString(CultureInfo.InvariantCulture), out QuickGameProfile? profile) ? profile : new QuickGameProfile();

	internal static QuickSettingsState Update(QuickSettingsState state, QuickGameRequest request, string? name)
	{
		QuickGameProfile old = Profile(state, request.AppId);
		QuickGameProfile next = old with
		{
			Name = Short(name) ?? old.Name,
			Enabled = request.Enabled ?? old.Enabled,
			FrameLimit = request.FrameLimitGiven ? request.FrameLimit : old.FrameLimit,
			AntiLag = request.AntiLag ?? old.AntiLag,
			Lossless = request.Lossless ?? old.Lossless,
			Hdr = request.Hdr ?? old.Hdr,
		};
		var games = new Dictionary<string, QuickGameProfile>(state.Games, StringComparer.Ordinal) { [request.AppId.ToString(CultureInfo.InvariantCulture)] = next };
		// A profile that asks nothing is forgotten.
		if (next == new QuickGameProfile { Name = next.Name }) games.Remove(request.AppId.ToString(CultureInfo.InvariantCulture));
		return state with { Games = games.Count > MaxGames ? games.Take(MaxGames).ToDictionary(pair => pair.Key, pair => pair.Value, StringComparer.Ordinal) : games };
	}

	// The answer of GET/POST /core/quick and POST /core/quick/game (the contract the Quick Access > Core panel reads).
	internal static object View(bool hdrSupported, bool hdrOn, QuickSettingsState state, uint appId, string? name)
	{
		QuickGameProfile profile = appId == 0 ? new QuickGameProfile() : Profile(state, appId);
		return new
		{
			hdr = new { supported = hdrSupported, on = hdrSupported && hdrOn },
			overlay = new { supported = true, levels = OverlayLevels, level = state.Overlay, corners = OverlayCorners, corner = state.OverlayCorner, sources = OverlaySources, source = state.OverlaySource },
			game = new
			{
				appId = appId == 0 ? (uint?)null : appId,
				name = appId == 0 ? null : Short(name) ?? profile.Name,
				supported = new { frameLimit = false, antiLag = false, lossless = false, hdr = appId != 0 && hdrSupported },
				profile = new { enabled = profile.Enabled, frameLimit = profile.FrameLimit, antiLag = profile.AntiLag, lossless = profile.Lossless, hdr = profile.Hdr },
			},
		};
	}
}

// Per-game HDR: a game whose profile is on and asks for HDR gets it when it starts (when the display supports it and it is
// off), and the value from before when it ends, unless the user changed HDR in between (then it stays as the user left it).
// A profile without HDR never turns HDR off. One step per agent tick (5 s); the answer is what to set, if anything.
internal static class QuickHdrPolicy
{
	internal static (bool? Set, QuickHdrApplied? Applied) Step(QuickSettingsState state, uint runningAppId, bool hdrSupported, bool hdrOn)
	{
		QuickHdrApplied? applied = state.Applied;
		bool? set = null;
		bool now = hdrOn;
		if (applied is not null && applied.AppId != runningAppId)
		{
			if (!applied.Released && applied.Set is bool was && hdrSupported && now == was && now != applied.Before) { set = applied.Before; now = applied.Before; }
			applied = null;
		}
		if (applied is null && runningAppId != 0 && hdrSupported)
		{
			QuickGameProfile profile = QuickSettingsPolicy.Profile(state, runningAppId);
			if (profile.Enabled && profile.Hdr) applied = now ? new QuickHdrApplied(runningAppId, true, null) : new QuickHdrApplied(runningAppId, false, true);
			if (applied?.Set == true) set = true;
		}
		return (set, applied);
	}

	// The user switched HDR by hand while a game runs: for that game Core neither sets HDR again nor puts it back.
	internal static QuickSettingsState UserChanged(QuickSettingsState state, uint runningAppId, bool hdrBefore) =>
		state with { Applied = runningAppId == 0 ? null : (state.Applied is { } known && known.AppId == runningAppId ? known : new QuickHdrApplied(runningAppId, hdrBefore, null)) with { Released = true } };
}
