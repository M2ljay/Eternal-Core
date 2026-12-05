using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): Quick Access > Core > System > Your plugins. The agent checks each
// installed fork's own releases (PluginForkUpdateChecker: no token, a cache shared with the desktop app, at most one
// request per fork every six hours, none while GitHub's rate limit is used up) and, when the user presses Update,
// downloads and checks the release ZIP (its .sha256, size, single top folder and plugin.json). Big Picture then hands
// that file to Decky's own install route with the same SHA-256 (Eternal-Gauntlet's transactional install).
internal sealed partial class MarkIIIHost
{
	private PluginForkUpdateChecker? _forkUpdates;
	private Task? _forkRefresh;

	private PluginForkUpdateChecker ForkUpdates => _forkUpdates ??= new PluginForkUpdateChecker(log: line => _logger.Info(line));

	internal static object ForkStatusView(IEnumerable<ForkUpdateStatus> statuses, ForkCheckCache? cache = null) => new
	{
		forks = statuses.Where(status => status.Installed is not null).Select(status => new
		{
			id = status.Fork.Id,
			name = status.Fork.DisplayName,
			state = status.State,
			installedVersion = status.Installed!.Version,
			installedName = status.Installed.Name,
			installedFolder = Path.GetFileName(status.Installed.Folder),
			folder = status.Fork.Folder,
			pluginName = status.Fork.PluginName,
			moves = status.Moves,
			latestVersion = status.Release?.Version,
			releaseUrl = status.Release?.PageUrl,
			// 3.4.5: the release's notes as plain text, for "What's new" (PluginForkUpdates.ReleaseNotes).
			notes = status.State == "update" ? status.Release?.Notes : null,
			checkedAt = status.CheckedAt,
		}).ToList(),
		rateLimitedUntil = cache?.RateLimitedUntil,
	};

	private void MapPluginUpdates(WebApplication app)
	{
		app.MapGet("/plugins/forks", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string plugins = PluginForkUpdates.DefaultPluginsFolder();
			try
			{
				IReadOnlyList<ForkUpdateStatus> statuses;
				if (context.Request.Query["refresh"].ToString() == "1")
					statuses = await ForkUpdates.RefreshAsync(plugins, force: true).ConfigureAwait(false);
				else
				{
					statuses = ForkUpdates.Status(plugins);
					// Due ones are asked in the background; Quick Access reads the answer on its next look.
					if (_forkRefresh is null || _forkRefresh.IsCompleted)
						_forkRefresh = Task.Run(async () =>
						{
							try { await ForkUpdates.RefreshAsync(plugins).ConfigureAwait(false); }
							catch (Exception error) { _logger.Error("Plugin updates: the background check failed.", error); }
						});
				}
				return Results.Json(ForkStatusView(statuses, PluginForkUpdates.LoadCache(ForkUpdates.CachePath)));
			}
			catch (Exception error)
			{
				_logger.Error("Plugin updates: the fork list could not be read.", error);
				return Results.Json(new { forks = Array.Empty<object>() });
			}
		}));
		app.MapPost("/plugins/forks/prepare", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string id = context.Request.Query["id"].ToString();
			ForkUpdateStatus? status = ForkUpdates.Status(PluginForkUpdates.DefaultPluginsFolder()).FirstOrDefault(item => item.Fork.Id == id);
			if (status is null || status.Installed is null) return Results.Json(new { ok = false, result = "not-installed" });
			if (status.State != "update" || status.Release is null) return Results.Json(new { ok = false, result = status.State });
			try
			{
				ForkDownload download = await ForkUpdates.DownloadAsync(status.Fork, status.Release).ConfigureAwait(false);
				_logger.Info($"Plugin updates: {status.Fork.DisplayName} {download.Release.Version} downloaded and checked ({download.Sha256}); handing it to Decky.");
				return Results.Json(new
				{
					ok = true, id = status.Fork.Id, path = download.Path, sha256 = download.Sha256, version = download.Release.Version,
					name = status.Fork.PluginName, folder = status.Fork.Folder, installedName = status.Installed.Name, moves = status.Moves,
				});
			}
			catch (ForkUpdateException error)
			{
				_logger.Info($"Plugin updates: {status.Fork.DisplayName} {status.Release.Version} not installed: {error.Code} ({error.Message}).");
				return Results.Json(new { ok = false, result = error.Code });
			}
		}));
	}
}
