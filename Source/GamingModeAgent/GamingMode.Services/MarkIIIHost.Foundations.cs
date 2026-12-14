using System;
using System.IO;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations").
//
//   GET /core/update-check/facts  what the plugin's update check needs from the agent in one answer: Core's version, the
//                                 version of Core's plugin installed now (a smaller update makes it newer than Core),
//                                 whether a way back exists (the previous Core kept for the full rollback, the previous
//                                 plugin payload for Undo after a smaller update), the frame counter's permission and
//                                 whether backups have a destination. Cheap: files and settings only, no network.
//
// Health's "After the update" (update-check) and "Steam beta check" (steam-lab) rows read the two files Core's plugin
// writes (core-smoke.json, steam-lab.json); the agent never writes them and never acts on them.
internal sealed partial class MarkIIIHost
{
	private readonly FrameCounterAccessProbe _foundationsFrameProbe = new();

	private HealthRow? UpdateCheckRow() => FoundationRow("update-check", CoreUpdateSmoke.Health(CoreUpdateSmoke.Read(_paths.ConfigDirectory), EternalRelease.Version, DateTimeOffset.Now));

	private HealthRow? SteamLabRow() => FoundationRow("steam-lab", SteamLab.Health(SteamLab.Read(_paths.ConfigDirectory)));

	private static HealthRow? FoundationRow(string id, FoundationHealth? health) => health is null ? null
		: new HealthRow(id, health.Level switch { "ok" => HealthLevel.Ok, "attention" => HealthLevel.Attention, "info" => HealthLevel.Info, _ => HealthLevel.Unknown }, health.State, health.Data);

	private void MapFoundations(WebApplication app)
	{
		app.MapGet("/core/update-check/facts", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string? payload = CorePluginPayload();
			string? kept = null;
			try { kept = CoreRollback.Offer(RollbackRoot(), EternalRelease.Version)?.Version; }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
			string frames = "unknown";
			try { frames = _foundationsFrameProbe.Read().Access; }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException or InvalidOperationException) { }
			string plugin = ComponentPayloadVersion();
			return Results.Json(new
			{
				ok = true,
				version = EternalRelease.Version,
				plugin,
				component = !string.Equals(plugin, EternalRelease.Version, StringComparison.Ordinal),
				componentPrevious = payload is not null && Directory.Exists(payload + ".previous"),
				kept,
				frameAccess = frames,
				backupConfigured = ReadConsoleBackupSettings().Destination is not null,
				gameRunning = GameRunning(),
			});
		}));
	}
}
