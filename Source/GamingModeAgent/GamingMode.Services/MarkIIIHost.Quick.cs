using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md, QuickSettings.cs): Quick Access > Core's desktop toggles. Local only:
//   GET  /core/quick         HDR, the performance overlay level, the running game and its profile
//   POST /core/quick         {hdr?: bool, overlay?: "off"|"fps"|"compact"|"full", overlayCorner?, overlaySource?, overlayAlign?, overlaySurface?}
//   POST /core/quick/game    {appId, enabled?, frameLimit?, antiLag?, lossless?, hdr?}
// Each answers the same shape. Relays in main.py (core_quick, core_quick_set, core_quick_game) add the plugin's own
// per-game frame limit, Anti-Lag and Lossless Scaling. Per-game HDR is applied by the Mark III loop (every 5 s).
internal sealed partial class MarkIIIHost
{
	private readonly object _quickSync = new(), _quickCheckSync = new();
	private string _quickPath = "";
	private QuickSettingsState _quick = new();
	private (uint AppId, string? Name) _quickGameName;

	private void StartQuick()
	{
		_quickPath = Path.Combine(_paths.ConfigDirectory, QuickSettingsPolicy.FileName);
		lock (_quickSync) _quick = QuickSettingsPolicy.Load(_quickPath);
	}

	private void SaveQuick(QuickSettingsState state)
	{
		lock (_quickSync) _quick = state;
		try { QuickSettingsPolicy.Save(_quickPath, state); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { _logger.Error("Quick settings: could not be saved; they hold until the agent restarts.", error); }
	}

	private string? QuickGameName(uint appId)
	{
		if (appId == 0) return null;
		(uint AppId, string? Name) known;
		lock (_quickSync) known = _quickGameName;
		if (known.AppId == appId) return known.Name;
		string? name = Batch2Probes.SteamGameName(SteamRoot(), appId);
		lock (_quickSync) _quickGameName = (appId, name);
		return name;
	}

	// Every 5 s from the Mark III loop: the running game's HDR (QuickHdrPolicy).
	private void CheckQuick()
	{
		if (_quickPath.Length == 0) return;
		lock (_quickCheckSync) CheckQuickLocked();
	}

	private void CheckQuickLocked()
	{
		QuickSettingsState state;
		lock (_quickSync) state = _quick;
		uint appId = RunningAppId();
		// 3.5.3 (Living room): the display mode, sound output and volume first (MarkIIIHost.LivingRoom.cs); after a wake, the
		// game's settings are set again once (reapply).
		bool reapply = TakeLivingReapply(appId);
		state = CheckLivingLocked(state, appId, reapply);
		if (state.Applied is null && (appId == 0 || QuickHdrPolicy.Wanted(QuickSettingsPolicy.Profile(state, appId)) is null)) return; // nothing to do: no display call
		(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
		if (reapply && QuickHdrPolicy.Reapply(state, appId, supported, on) is bool again)
		{
			bool done = WindowsDisplays.SetPrimaryHdr(again);
			_logger.Info($"Quick settings: HDR {(again ? "on" : "off")} again after waking: {(done ? "done" : "Windows refused")}.");
			if (done) on = again;
		}
		(bool? set, QuickHdrApplied? applied) = QuickHdrPolicy.Step(state, appId, supported, on);
		if (set is bool value)
		{
			bool done = WindowsDisplays.SetPrimaryHdr(value);
			bool forGame = applied is { } now && now.AppId == appId && appId != 0;
			_logger.Info($"Quick settings: HDR {(value ? "on" : "off")} {(forGame ? $"for {QuickGameName(appId) ?? appId.ToString()}" : "after the game")}: {(done ? "done" : "Windows refused")}.");
			if (!done && forGame) applied = null;
		}
		if (applied != state.Applied) SaveQuick(state with { Applied = applied });
	}

	private object QuickView()
	{
		(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
		uint appId = RunningAppId();
		QuickSettingsState state;
		lock (_quickSync) state = _quick;
		return QuickSettingsPolicy.View(supported, on, state, appId, QuickGameName(appId));
	}

	private void MapQuick(WebApplication app)
	{
		app.MapGet("/core/quick", (Func<HttpContext, IResult>)(context => Local(context) ? Results.Json(QuickView()) : Results.StatusCode(403)));
		app.MapPost("/core/quick", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(QuickSetRequest? request, string? error) = QuickSettingsPolicy.ParseSet(await ReadSmallBody(context).ConfigureAwait(false));
			if (request is null) return Results.Json(new { ok = false, result = error ?? "bad-request" }, statusCode: 400);
			QuickSettingsState state;
			lock (_quickSync) state = _quick;
			if (request.Hdr is bool hdr)
			{
				(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
				if (!supported) return Results.Json(new { ok = false, result = "hdr-unsupported" }, statusCode: 409);
				if (on != hdr)
				{
					bool done = WindowsDisplays.SetPrimaryHdr(hdr);
					_logger.Info($"Quick settings: HDR {(hdr ? "on" : "off")} from the TV: {(done ? "done" : "Windows refused")}.");
					if (!done) return Results.Json(new { ok = false, result = "hdr-refused" }, statusCode: 409);
					// Switched by hand while a game runs: Core neither sets it again nor puts it back for that game.
					state = QuickHdrPolicy.UserChanged(state, RunningAppId(), on);
				}
			}
			state = QuickSettingsPolicy.Apply(state, request); // 3.5.3: level, corner and source
			// 3.5.7 (item 2): the overlay choice is logged (the 3.5.6 in-game tour's Full left no line to follow).
			if (request.Overlay is not null || request.OverlayCorner is not null || request.OverlaySource is not null || request.OverlayAlign is not null || request.OverlaySurface is not null)
				_logger.Info(LivePerformanceLog.Quick(request.Overlay, request.OverlayCorner, request.OverlaySource, request.OverlayAlign, request.OverlaySurface));
			SaveQuick(state);
			return Results.Json(QuickView());
		}));
		app.MapPost("/core/quick/game", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(QuickGameRequest? request, string? error) = QuickSettingsPolicy.ParseGame(await ReadSmallBody(context).ConfigureAwait(false));
			if (request is null) return Results.Json(new { ok = false, result = error ?? "bad-request" }, statusCode: 400);
			QuickSettingsState state;
			lock (_quickSync) state = _quick;
			SaveQuick(QuickSettingsPolicy.Update(state, request, QuickGameName(request.AppId)));
			// A profile changed for the game running now takes effect at once (3.5.3: what the old profile set is put back first).
			if (request.AppId == RunningAppId()) RearmRunningGame(request.AppId);
			return Results.Json(QuickView());
		}));
	}
}
