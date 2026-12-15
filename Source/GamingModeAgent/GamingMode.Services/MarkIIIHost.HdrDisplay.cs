using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Win32;

namespace GamingMode.Services;

// Eternal Core 3.5.7 (Mark V milestone 3, docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): the primary display's HDR state
// and SDR white level for the plugin's HDR palette. Read at start, on every display-change message, and every
// HdrDisplayPolicy.PollInterval (Settings' SDR content brightness slider sends no message). Local only:
//   GET /core/display/hdr?since=<revision>&wait=<ms>   HdrDisplayPolicy.View (HdrDisplayState.cs)
internal sealed partial class MarkIIIHost
{
	private readonly HdrDisplayStateBox _hdrDisplay = new();
	private readonly SemaphoreSlim _hdrDisplayChanged = new(0, 1);

	private static HdrDisplayReading ReadHdrDisplay()
	{
		(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
		uint? white = on ? WindowsDisplays.PrimarySdrWhiteLevel() : null;
		(int Width, int Height, int RefreshHz)? mode = WindowsDisplays.PrimaryMode();
		return new HdrDisplayReading(supported, on, white, "primary", mode?.Width ?? 0, mode?.Height ?? 0);
	}

	private void RefreshHdrDisplay()
	{
		HdrDisplayReading reading;
		try { reading = ReadHdrDisplay(); }
		catch (Exception error) { _logger.Error("HDR display: the display could not be read this round.", error); return; }
		if (_hdrDisplay.Publish(reading, DateTimeOffset.Now) && _hdrDisplay.Current is { } state) _logger.Info(HdrDisplayPolicy.Describe(state));
	}

	private void OnHdrDisplayChanged(object? sender, EventArgs args)
	{
		try { _hdrDisplayChanged.Release(); } catch (SemaphoreFullException) { /* A read is already due. */ }
	}

	private void StartHdrDisplay(CancellationToken stopping)
	{
		RefreshHdrDisplay();
		_ = Task.Run(async () =>
		{
			bool subscribed = false;
			try { SystemEvents.DisplaySettingsChanged += OnHdrDisplayChanged; subscribed = true; }
			catch (Exception error) { _logger.Error("HDR display: display-change messages are unavailable; the state is read every 2 s.", error); }
			try
			{
				while (!stopping.IsCancellationRequested)
				{
					try { await _hdrDisplayChanged.WaitAsync(HdrDisplayPolicy.PollInterval, stopping).ConfigureAwait(false); }
					catch (OperationCanceledException) { break; }
					RefreshHdrDisplay();
				}
			}
			finally
			{
				if (subscribed) { try { SystemEvents.DisplaySettingsChanged -= OnHdrDisplayChanged; } catch { } }
			}
		});
	}

	private void MapHdrDisplay(WebApplication app)
	{
		app.MapGet("/core/display/hdr", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(long since, int waitMs) = HdrDisplayPolicy.ParseWait(context.Request.Query["since"], context.Request.Query["wait"]);
			if (_hdrDisplay.Current is null) RefreshHdrDisplay();
			HdrDisplayState? state;
			try { state = await _hdrDisplay.WaitAsync(since, TimeSpan.FromMilliseconds(waitMs), context.RequestAborted).ConfigureAwait(false); }
			catch (OperationCanceledException) { state = _hdrDisplay.Current; }
			return state is null ? Results.Json(new { ok = false, result = "unread" }) : Results.Json(HdrDisplayPolicy.View(state));
		}));
	}
}
