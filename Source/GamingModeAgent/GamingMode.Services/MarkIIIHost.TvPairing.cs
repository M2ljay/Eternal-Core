using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.4.11: pair the LG TV from the TV (Health's "Pair the TV", Settings > Power's TV line). The policy and
// the two steps are in TvPairFromTv.cs; the pairing itself is TvController.PairAsync, the desktop app's own.
internal sealed partial class MarkIIIHost
{
	private void SaveTv(Action<TvSettings> change)
	{
		ModeConfig config = _store.LoadConfig();
		config.Gaming.Tv ??= new TvSettings();
		change(config.Gaming.Tv);
		_store.SaveConfig(config);
	}

	private void MapTvPairing(WebApplication app)
	{
		app.MapPost("/tv/find", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			TvSettings tv = _store.LoadConfig().Gaming.Tv ?? new TvSettings();
			IReadOnlyList<LgWebOsProtocol.DiscoveredTv> found;
			try { found = await _tv.DiscoverAsync(context.RequestAborted).ConfigureAwait(false); }
			catch (Exception error) when (error is not OperationCanceledException || !context.RequestAborted.IsCancellationRequested)
			{
				_logger.Info("TV: looking for the TV on the network failed: " + error.GetType().Name);
				found = Array.Empty<LgWebOsProtocol.DiscoveredTv>();
			}
			TvPairFromTv.AddressChoice choice = TvPairFromTv.ChooseAddress(tv.Address, found);
			if (!choice.Found) { _logger.Info("TV: no LG TV answered on the network (pairing from the TV)."); return Results.Json(new { ok = false, outcome = "NotFound" }); }
			if (choice.Save)
			{
				SaveTv(settings => settings.Address = choice.Address);
				_logger.Info("TV: address found on the network and saved (pairing from the TV).");
			}
			return Results.Json(new { ok = true, outcome = "Ready", address = choice.Address, name = choice.Name, saved = choice.Save });
		}));
		app.MapPost("/tv/pair-here", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			TvResult result = await _tv.PairAsync(() => _logger.Info("TV: pairing prompt is on the TV (paired from the TV); accept it with the remote."), context.RequestAborted).ConfigureAwait(false);
			if (result.Outcome == TvOutcome.Done)
			{
				TvSettings tv = _store.LoadConfig().Gaming.Tv ?? new TvSettings();
				if (TvPairFromTv.MacToSave(tv.MacAddress, result.MacAddress) is { } mac)
				{
					SaveTv(settings => settings.MacAddress = mac);
					_logger.Info("TV: MAC address saved after pairing from the TV.");
				}
			}
			return Results.Json(new { ok = result.Ok, outcome = result.Outcome.ToString(), paired = _pairing.ClientKey is not null });
		}));
	}
}
