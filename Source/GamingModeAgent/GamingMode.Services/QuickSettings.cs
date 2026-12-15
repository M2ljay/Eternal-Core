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
	// 3.5.3 (Living room, docs/eternal/LIVING-ROOM.md): HDR off for this game (Hdr wins when both are set; Clean keeps one);
	// the display mode (a QuickDisplayPolicy choice id), the sound output (a Windows endpoint id and its name) and the
	// volume (0-100) the game starts with. Each is put back when the game ends (LivingRoomPolicy).
	public bool HdrOff { get; init; }
	public string? Display { get; init; }
	public string? AudioOutput { get; init; }
	public string? AudioOutputName { get; init; }
	public int? Volume { get; init; }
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
	// 3.5.6: the top-edge strip's alignment and surface (LivePerformanceStrip). A file from before 3.5.6 has neither: the
	// alignment follows its corner (top-left; the strip always docks at the top edge) and the surface is AMOLED.
	public string? OverlayAlign { get; init; }
	public string? OverlaySurface { get; init; }
	public Dictionary<string, QuickGameProfile> Games { get; init; } = new(StringComparer.Ordinal);
	public QuickHdrApplied? Applied { get; init; }
	// 3.5.3: what the running game's settings changed (and what to put back), and the game the PC went to sleep with.
	public LivingApplied? Living { get; init; }
	public LivingSleep? Sleep { get; init; }
}

internal sealed record QuickSetRequest(bool? Hdr, string? Overlay, string? OverlayCorner = null, string? OverlaySource = null,
	string? OverlayAlign = null, string? OverlaySurface = null);

internal sealed record QuickGameRequest(uint AppId, bool? Enabled, bool FrameLimitGiven, int? FrameLimit, bool? AntiLag, bool? Lossless, bool? Hdr,
	bool? HdrOff = null, bool DisplayGiven = false, string? Display = null, bool AudioGiven = false, string? AudioOutput = null, string? AudioOutputName = null,
	bool VolumeGiven = false, int? Volume = null);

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
				games[key] = profile with
				{
					FrameLimit = profile.FrameLimit is int limit && limit is >= MinFrameLimit and <= MaxFrameLimit ? limit : null, Name = Short(profile.Name),
					HdrOff = profile.HdrOff && !profile.Hdr,
					Display = ValidDisplay(profile.Display) ? profile.Display : null,
					AudioOutput = ValidEndpoint(profile.AudioOutput) ? profile.AudioOutput : null,
					AudioOutputName = ValidEndpoint(profile.AudioOutput) ? Short(profile.AudioOutputName) : null,
					Volume = profile.Volume is int volume && volume is >= 0 and <= 100 ? volume : null,
				};
		return state with { Overlay = OverlayLevels.Contains(state.Overlay) ? state.Overlay : "off", OverlayCorner = OverlayCorners.Contains(state.OverlayCorner) ? state.OverlayCorner : "top-left", OverlaySource = OverlaySources.Contains(state.OverlaySource) ? state.OverlaySource : "core",
			OverlayAlign = LivePerformanceStrip.ParseAlign(state.OverlayAlign) is not null ? state.OverlayAlign : LivePerformanceStrip.Name(LivePerformanceStrip.AlignOfCorner(state.OverlayCorner)),
			OverlaySurface = LivePerformanceStrip.ParseSurface(state.OverlaySurface) is not null ? state.OverlaySurface : "amoled", Games = games, Living = LivingRoomPolicy.Clean(state.Living), Sleep = LivingSleepPolicy.Clean(state.Sleep) };
	}

	// 3.5.3: a display mode is one of Quick Access' TV-first choices; a sound output is Windows' endpoint id as Core Audio
	// gives it ("{0.0.0.00000000}.{guid}"): printable, at most 200 characters.
	internal static bool ValidDisplay(string? id) => id is not null && QuickDisplayPolicy.Choices.Any(choice => choice.Id == id);

	internal static bool ValidEndpoint(string? id) => id is { Length: > 0 and <= 200 } && id.All(c => c > ' ' && c < '\u007f');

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
		if (body is null || body.Keys.Any(key => key is not ("hdr" or "overlay" or "overlayCorner" or "overlaySource" or "overlayAlign" or "overlaySurface"))) return (null, "bad-request");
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
		string? align = One("overlayAlign", LivePerformanceStrip.Aligns), surface = One("overlaySurface", LivePerformanceStrip.Surfaces); // 3.5.6
		return error is null ? (new QuickSetRequest(hdr, overlay, corner, source, align, surface), null) : (null, error);
	}

	internal static QuickSettingsState Apply(QuickSettingsState state, QuickSetRequest request) => state with
	{
		Overlay = request.Overlay ?? state.Overlay,
		OverlayCorner = request.OverlayCorner ?? state.OverlayCorner,
		OverlaySource = request.OverlaySource ?? state.OverlaySource,
		OverlayAlign = request.OverlayAlign ?? state.OverlayAlign,
		OverlaySurface = request.OverlaySurface ?? state.OverlaySurface,
	};

	// POST /core/quick/game {appId, enabled?, frameLimit? (30-300, or null to clear), antiLag?, lossless?, hdr?}.
	// 3.5.3 (Living room): hdrMode? ("on" | "off" | "keep"; not together with hdr), display? (a choice id, null or "" clears),
	// audioOutput? (an endpoint id, null or "" clears), audioOutputName?, volume? (0-100, null clears).
	internal static (QuickGameRequest? Request, string? Error) ParseGame(IReadOnlyDictionary<string, string?>? body)
	{
		if (body is null || body.Keys.Any(key => key is not ("appId" or "enabled" or "frameLimit" or "antiLag" or "lossless" or "hdr" or "hdrMode" or "display" or "audioOutput" or "audioOutputName" or "volume"))) return (null, "bad-request");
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
		bool? hdrOff = hdr == true ? false : null;
		if (body.TryGetValue("hdrMode", out string? mode))
		{
			if (hdr is not null) error = "bad-request";
			switch (mode)
			{
				case "on": hdr = true; hdrOff = false; break;
				case "off": hdr = false; hdrOff = true; break;
				case "keep": hdr = false; hdrOff = false; break;
				default: error = "bad-request"; break;
			}
		}
		bool displayGiven = body.TryGetValue("display", out string? display);
		if (string.IsNullOrEmpty(display)) display = null;
		else if (!ValidDisplay(display)) error = "bad-request";
		bool audioGiven = body.TryGetValue("audioOutput", out string? audio);
		if (string.IsNullOrEmpty(audio)) audio = null;
		else if (!ValidEndpoint(audio)) error = "bad-request";
		body.TryGetValue("audioOutputName", out string? audioName);
		if (audioName is { Length: > 200 }) error = "bad-request";
		bool volumeGiven = body.TryGetValue("volume", out string? volumeText);
		int? volume = null;
		if (volumeGiven && volumeText is not null)
		{
			if (int.TryParse(volumeText, NumberStyles.None, CultureInfo.InvariantCulture, out int level) && level is >= 0 and <= 100) volume = level;
			else error = "bad-request";
		}
		return error is null
			? (new QuickGameRequest(appId, enabled, limitGiven, limit, antiLag, lossless, hdr, hdrOff, displayGiven, display, audioGiven, audio, Short(audioName), volumeGiven, volume), null)
			: (null, error);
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
			HdrOff = request.Hdr == true ? false : request.HdrOff ?? old.HdrOff,
			Display = request.DisplayGiven ? request.Display : old.Display,
			AudioOutput = request.AudioGiven ? request.AudioOutput : old.AudioOutput,
			AudioOutputName = request.AudioGiven ? (request.AudioOutput is null ? null : request.AudioOutputName ?? old.AudioOutputName) : old.AudioOutputName,
			Volume = request.VolumeGiven ? request.Volume : old.Volume,
		};
		var games = new Dictionary<string, QuickGameProfile>(state.Games, StringComparer.Ordinal) { [request.AppId.ToString(CultureInfo.InvariantCulture)] = next };
		// A profile that asks nothing is forgotten.
		if (next == new QuickGameProfile { Name = next.Name }) games.Remove(request.AppId.ToString(CultureInfo.InvariantCulture));
		return state with { Games = games.Count > MaxGames ? games.Take(MaxGames).ToDictionary(pair => pair.Key, pair => pair.Value, StringComparer.Ordinal) : games };
	}

	// The answer of GET/POST /core/quick and POST /core/quick/game (the contract the Quick Access > Core panel reads).
	// 3.5.3 (Living room): with `options` (the display modes the screen offers and the sound outputs Windows lists), the game
	// part also answers supported.{display, audio, volume}, profile.{hdrMode, display, audioOutput, audioOutputName,
	// volume}, options.{displayModes, outputs} and running (whether this game is the one running now).
	internal static object View(bool hdrSupported, bool hdrOn, QuickSettingsState state, uint appId, string? name, LivingOptions? options = null, bool running = true)
	{
		QuickGameProfile profile = appId == 0 ? new QuickGameProfile() : Profile(state, appId);
		LivingOptions known = options ?? LivingOptions.None;
		return new
		{
			hdr = new { supported = hdrSupported, on = hdrSupported && hdrOn },
			overlay = new { supported = true, levels = OverlayLevels, level = state.Overlay, corners = OverlayCorners, corner = state.OverlayCorner, sources = OverlaySources, source = state.OverlaySource,
				aligns = LivePerformanceStrip.Aligns, align = state.OverlayAlign ?? LivePerformanceStrip.Name(LivePerformanceStrip.AlignOfCorner(state.OverlayCorner)),
				surfaces = LivePerformanceStrip.Surfaces, surface = state.OverlaySurface ?? "amoled" },
			game = new
			{
				appId = appId == 0 ? (uint?)null : appId,
				name = appId == 0 ? null : Short(name) ?? profile.Name,
				running = appId != 0 && running,
				supported = new
				{
					frameLimit = false, antiLag = false, lossless = false, hdr = appId != 0 && hdrSupported,
					display = appId != 0 && known.DisplayModes.Count > 0, audio = appId != 0 && known.Outputs.Count > 0, volume = appId != 0 && known.Outputs.Count > 0,
				},
				profile = new
				{
					enabled = profile.Enabled, frameLimit = profile.FrameLimit, antiLag = profile.AntiLag, lossless = profile.Lossless, hdr = profile.Hdr,
					hdrMode = profile.Hdr ? "on" : profile.HdrOff ? "off" : "keep",
					display = profile.Display, audioOutput = profile.AudioOutput, audioOutputName = profile.AudioOutputName, volume = profile.Volume,
				},
				options = new
				{
					displayModes = known.DisplayModes.Select(choice => new { id = choice.Id, width = choice.Width, height = choice.Height, refreshHz = choice.RefreshHz }).ToArray(),
					outputs = known.Outputs.Select(output => new { id = output.Id, name = output.Name }).ToArray(),
				},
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
			// 3.5.3: a profile can also ask for HDR off for its game (put back on when it ends, unless changed by hand).
			if (Wanted(QuickSettingsPolicy.Profile(state, runningAppId)) is bool want) applied = now == want ? new QuickHdrApplied(runningAppId, now, null) : new QuickHdrApplied(runningAppId, now, want);
			if (applied?.Set is bool value) set = value;
		}
		return (set, applied);
	}

	// What a profile asks of HDR: on, off, or nothing (null).
	internal static bool? Wanted(QuickGameProfile profile) => !profile.Enabled ? null : profile.Hdr ? true : profile.HdrOff ? false : null;

	// 3.5.3 (wake): the game's HDR again for the same game after the PC woke up (Windows or the TV may have changed it), unless
	// the user switched it by hand during the game.
	internal static bool? Reapply(QuickSettingsState state, uint runningAppId, bool hdrSupported, bool hdrOn) =>
		state.Applied is { Released: false, Set: bool want } applied && applied.AppId == runningAppId && runningAppId != 0 && hdrSupported && hdrOn != want ? want : null;

	// The user switched HDR by hand while a game runs: for that game Core neither sets HDR again nor puts it back.
	internal static QuickSettingsState UserChanged(QuickSettingsState state, uint runningAppId, bool hdrBefore) =>
		state with { Applied = runningAppId == 0 ? null : (state.Applied is { } known && known.AppId == runningAppId ? known : new QuickHdrApplied(runningAppId, hdrBefore, null)) with { Released = true } };
}
