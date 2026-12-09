using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.4.15 (QUEUE-3.4.15 items 27, 28, Vonn's decisions): Quick Access > Core's display mode and VRR, and the
// paired LG TV's own volume, picture mode and OLED light. Local only, like every agent endpoint:
//   GET  /core/quick/display   {modes, mode, width, height, refreshHz, vrr}       (QuickDisplayPolicy.View)
//   POST /core/quick/display   {mode?: "4k120"|"4k60"|"1440p120"|"1080p120", vrr?: bool}
//   GET  /core/tv/audio        {ok, outcome, volume, muted}
//   POST /core/tv/audio        {volume: 0..100}
//   GET  /core/tv/picture      {ok, outcome, mode, oledLight, backlight, modes, brightnessPath, sdrLevel}
//        3.4.25 (AL1): brightnessPath is the path the TV brightness slider drives: "tv", "windows-sdr" (Windows' SDR content
//        brightness, while the TV cannot be reached or refuses every picture write and HDR is on) or null; sdrLevel is
//        Windows' level (0..100) on that path. The same answer comes back from POST.
//   POST /core/tv/picture      {mode?: one of LgWebOsProtocol.PictureModes, oledLight?: 0..100}
//   POST /core/tv/brightness-test   3.4.26 (AN10): Quick Access > Core > Health's "Test TV brightness" (TvController.
//        TestBrightnessAsync): {ok, outcome, level, readKey, routes: [{route, key, moved, restored, before, after, detail}],
//        working, brightnessPath}. working: the route that moved the brightness ("direct" | "alert-close" | "alert-press") or
//        null; brightnessPath: the path the slider drives after the test. Takes several seconds.
// The TV is reached with the saved pairing (DpapiTvPairingStore: the key stays encrypted at rest and is only handed to
// the TV over the session); Stream mode holds the TV (nothing is sent). Main.py relays them (core_quick_display,
// core_tv_audio, core_tv_picture); the plugin decides when the slider is the TV's (the output is the paired LG TV).
internal sealed partial class MarkIIIHost
{
	private static readonly TimeSpan TvQuickBudget = TimeSpan.FromSeconds(3);

	private static object DisplayView() =>
		QuickDisplayPolicy.View(QuickDisplayPolicy.Offered(WindowsDisplays.PrimaryModes()), WindowsDisplays.PrimaryMode(), WindowsDisplays.Vrr());

	private static object TvAudioView(TvController.TvAudio audio) =>
		new { ok = audio.Outcome == TvOutcome.Done, outcome = audio.Outcome.ToString(), volume = audio.Volume, muted = audio.Muted };

	private static object TvPictureView(TvController.TvPictureState picture) =>
		new { ok = picture.Outcome == TvOutcome.Done, outcome = picture.Outcome.ToString(), mode = picture.Mode, oledLight = picture.OledLight, backlight = picture.Backlight, modes = LgWebOsProtocol.PictureModes,
			brightnessPath = picture.Path, sdrLevel = picture.SdrLevel };

	// 3.4.26 (AN10)
	private static object TvBrightnessTestView(TvController.TvBrightnessTest test) =>
		new { ok = test.Outcome == TvOutcome.Done, outcome = test.Outcome.ToString(), level = test.Level, readKey = test.ReadKey,
			routes = test.Steps.Select(step => new { route = step.Route, key = step.Key, moved = step.Moved, restored = step.Restored, before = step.Before, after = step.After, detail = step.Detail }).ToArray(),
			working = test.Working, brightnessPath = test.Path };

	private static int? Percent(Dictionary<string, string?> body, string name) =>
		body.TryGetValue(name, out string? text) && int.TryParse(text, NumberStyles.Integer, CultureInfo.InvariantCulture, out int value) && value is >= 0 and <= 100 ? value : null;

	private void MapQuickDisplay(WebApplication app)
	{
		app.MapGet("/core/quick/display", (Func<HttpContext, IResult>)(context => Local(context) ? Results.Json(DisplayView()) : Results.StatusCode(403)));
		app.MapPost("/core/quick/display", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(QuickDisplayRequest? request, string? error) = QuickDisplayPolicy.ParseSet(await ReadSmallBody(context).ConfigureAwait(false));
			if (request is null) return Results.Json(new { ok = false, result = error ?? "bad-request" }, statusCode: 400);
			if (request.Mode is { } id)
			{
				DisplayModeChoice? choice = null;
				foreach (DisplayModeChoice offered in QuickDisplayPolicy.Offered(WindowsDisplays.PrimaryModes())) if (offered.Id == id) choice = offered;
				if (choice is null) return Results.Json(new { ok = false, result = "mode-unsupported" }, statusCode: 409);
				bool done = WindowsDisplays.SetPrimaryMode(choice.Width, choice.Height, choice.RefreshHz);
				_logger.Info($"Quick settings: display mode {choice.Width}x{choice.Height} at {choice.RefreshHz} Hz from the TV: {(done ? "done" : "Windows refused")}.");
				if (!done) return Results.Json(new { ok = false, result = "mode-refused" }, statusCode: 409);
			}
			if (request.Vrr is bool vrr)
			{
				bool done = WindowsDisplays.SetVrr(vrr);
				_logger.Info($"Quick settings: variable refresh rate {(vrr ? "on" : "off")} from the TV: {(done ? "done" : "could not be written")}.");
				if (!done) return Results.Json(new { ok = false, result = "vrr-refused" }, statusCode: 409);
			}
			return Results.Json(DisplayView());
		}));
		app.MapGet("/core/tv/audio", (Func<HttpContext, Task<IResult>>)(async context =>
			Local(context) ? Results.Json(TvAudioView(await _tv.GetAudioAsync(TvQuickBudget, context.RequestAborted).ConfigureAwait(false))) : Results.StatusCode(403)));
		app.MapPost("/core/tv/audio", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			Dictionary<string, string?>? body = await ReadSmallBody(context).ConfigureAwait(false);
			if (body is null || Percent(body, "volume") is not int volume) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			return Results.Json(TvAudioView(await _tv.SetVolumeAsync(volume, TvQuickBudget, context.RequestAborted).ConfigureAwait(false)));
		}));
		app.MapGet("/core/tv/picture", (Func<HttpContext, Task<IResult>>)(async context =>
			Local(context) ? Results.Json(TvPictureView(await _tv.GetPictureAsync(TvQuickBudget, context.RequestAborted).ConfigureAwait(false))) : Results.StatusCode(403)));
		app.MapPost("/core/tv/picture", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			Dictionary<string, string?>? body = await ReadSmallBody(context).ConfigureAwait(false);
			if (body is null) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			if (body.TryGetValue("mode", out string? mode))
			{
				if (LgWebOsProtocol.NormalizePictureMode(mode) is null) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
				return Results.Json(TvPictureView(await _tv.SetPictureModeAsync(mode, TvQuickBudget, context.RequestAborted).ConfigureAwait(false)));
			}
			if (Percent(body, "oledLight") is int level)
				return Results.Json(TvPictureView(await _tv.SetOledLightAsync(level, TvQuickBudget, context.RequestAborted).ConfigureAwait(false)));
			return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
		}));
		// 3.4.26 (AN10): not tied to the request's abort: a test that started finishes and restores the brightness.
		app.MapPost("/core/tv/brightness-test", (Func<HttpContext, Task<IResult>>)(async context =>
			Local(context) ? Results.Json(TvBrightnessTestView(await _tv.TestBrightnessAsync(TvQuickBudget, CancellationToken.None).ConfigureAwait(false))) : Results.StatusCode(403)));
	}
}
