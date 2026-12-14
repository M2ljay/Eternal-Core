using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"; plugin src/CoreHome3504.tsx). Quick
// Access > Home reads and drives the house through Home Assistant's REST API with Jarvis's address (gaming.JarvisHaUrl)
// and long-lived token (jarvis-secrets.json, DPAPI, JarvisSecretStore): the token never leaves the agent. Rules in
// Shared/HomePane.cs, HTTP in Shared/HomeAssistantRest.cs.
//
// - GET /home/state[?view=picker][&domains=light,switch]: the favourites (or, for the picker, every entity the pane can
//   show, with rooms when Home Assistant's template API answers them), and the status in one word.
// - POST /home/service {entityId, action, value?}: the entity is read again from Home Assistant first and decided by
//   HomeServices.Decide, so a security entity (lock, alarm panel, cover, anything driving the garage) is refused here
//   whatever the plugin asks: security actions need the phone.
// - POST /home/favorites {favorites: [...]}: cleaned and kept in config.json (gaming.homePaneFavorites), which the console
//   backup copies with the rest of %APPDATA%\GamingMode.
//
// Logged: what happened and how (status, service name, outcome), never the token or an entity's state. Nothing here runs
// on a timer: the plugin asks every 30 s while the pane is on screen, and stops when it closes.
internal sealed partial class MarkIIIHost
{
	private static readonly TimeSpan HomeReadDeadline = TimeSpan.FromSeconds(8), HomeCallDeadline = TimeSpan.FromSeconds(8),
		HomeAreasDeadline = TimeSpan.FromSeconds(6), HomeAreasKeep = TimeSpan.FromMinutes(10);
	private readonly HomeAssistantRest _homeRest = new();
	private readonly object _homeSync = new();
	private string? _homeAreasUrl;
	private DateTimeOffset _homeAreasAt = DateTimeOffset.MinValue;
	private IReadOnlyDictionary<string, string>? _homeAreas;
	private string? _homeLogged;

	private (string Url, string? Token, List<string> Favorites) HomeSettings()
	{
		GamingSettings gaming = _store.LoadConfig().Gaming;
		return (JarvisConfig.HaUrl(gaming.JarvisHaUrl), Secret(JarvisSecretStore.HaToken), HomePanePolicy.CleanFavorites(gaming.HomePaneFavorites));
	}

	private void NoteHome(string outcome)
	{
		if (Interlocked.Exchange(ref _homeLogged, outcome) != outcome) _logger.Info($"Home: Home Assistant read ({outcome}).");
	}

	// The room map, kept ten minutes per address (a template render walks every entity: not for every 30 s refresh).
	private async Task<IReadOnlyDictionary<string, string>?> HomeAreasAsync(string url, string token)
	{
		lock (_homeSync)
			if (_homeAreasUrl == url && DateTimeOffset.Now - _homeAreasAt < HomeAreasKeep) return _homeAreas;
		HomeRestReply reply = await _homeRest.TemplateAsync(url, token, HomeAreas.RequestBody(), HomeAreasDeadline).ConfigureAwait(false);
		IReadOnlyDictionary<string, string>? map = reply.Error is null ? HomeAreas.Parse(reply.Body) : null;
		if (map is null) _logger.Info($"Home: rooms unavailable ({reply.Error ?? "unreadable"}); the picker groups by kind.");
		lock (_homeSync) { _homeAreasUrl = url; _homeAreasAt = DateTimeOffset.Now; _homeAreas = map; }
		return map;
	}

	private async Task<JsonObject> HomeStateAsync(bool picker, string? domainsCsv)
	{
		(string url, string? token, List<string> favorites) = HomeSettings();
		IReadOnlyList<string>? domains = HomePanePolicy.CleanDomains(domainsCsv);
		if (token is null) return HomePaneAnswers.State("not-set-up", url, favorites, null, picker: picker);
		HomeRestReply reply = await _homeRest.StatesAsync(url, token, HomeReadDeadline).ConfigureAwait(false);
		IReadOnlyDictionary<string, string>? areas = reply.Error is null && picker ? await HomeAreasAsync(url, token).ConfigureAwait(false) : null;
		IReadOnlyList<HomeEntity>? all = reply.Error is null ? HomeStates.ParseAll(reply.Body, areas) : null;
		if (all is null)
		{
			string status = HomePanePolicy.StatusFor(reply.Error ?? "not-home-assistant");
			NoteHome($"{status}, {reply.Error ?? "not-home-assistant"}");
			return HomePaneAnswers.State(status, url, favorites, null, picker: picker);
		}
		NoteHome("ok");
		if (picker) return HomePaneAnswers.State("ok", url, favorites, HomeStates.Picker(all, domains), picker: true, areas: areas is not null);
		(IReadOnlyList<HomeEntity> shown, int missing) = HomeStates.Pane(all, favorites, domains);
		return HomePaneAnswers.State("ok", url, favorites, shown, missing);
	}

	private async Task<JsonObject> HomeServiceAsync(string? rawId, string? action, int? value)
	{
		string? id = HomePanePolicy.CleanEntityId(rawId);
		if (id is null || action is null || Array.IndexOf(HomeServices.Actions, action) < 0) return HomePaneAnswers.Service(false, "bad-request", null);
		(string url, string? token, _) = HomeSettings();
		if (token is null) return HomePaneAnswers.Service(false, "not-set-up", null);
		// The entity as Home Assistant has it now: its domain, device class and name decide, never what the plugin says.
		HomeRestReply current = await _homeRest.StateAsync(url, token, id, HomeReadDeadline).ConfigureAwait(false);
		if (current.Error is not null) return HomePaneAnswers.Service(false, current.Error == "not-found" ? "not-found" : HomePanePolicy.StatusFor(current.Error), null);
		HomeEntity? entity = HomeStates.ParseOne(current.Body);
		HomeServiceDecision decision = HomeServices.Decide(entity, action, value);
		if (decision.Call is not { } call)
		{
			if (decision.Error == "security") _logger.Info("Home: a security entity was refused in Core (nothing sent; it needs the phone).");
			return HomePaneAnswers.Service(false, decision.Error, entity);
		}
		HomeRestReply sent = await _homeRest.CallServiceAsync(url, token, call, HomeCallDeadline).ConfigureAwait(false);
		_logger.Info($"Home: {call.Domain}.{call.Service} ({sent.Error ?? "ok"}).");
		if (sent.Error is not null) return HomePaneAnswers.Service(false, sent.Error == "token-refused" ? "token-refused" : sent.Error is "unreachable" or "timeout" ? "unreachable" : "refused", entity);
		return HomePaneAnswers.Service(true, null, HomeServices.Changed(sent.Body, id) ?? entity);
	}

	private JsonObject SaveHomeFavorites(IEnumerable<string?> ids)
	{
		List<string> clean = HomePanePolicy.CleanFavorites(ids);
		try
		{
			ModeConfig config = _store.LoadConfig();
			config.Gaming.HomePaneFavorites = clean;
			_store.SaveConfig(config);
		}
		catch (Exception error)
		{
			_logger.Error("Home: the favourites could not be saved.", error);
			return HomePaneAnswers.Favorites(false, HomeSettings().Favorites, "save-failed");
		}
		_logger.Info($"Home: {clean.Count} favourite(s) saved from Big Picture.");
		return HomePaneAnswers.Favorites(true, clean);
	}

	private static IResult HomeJson(JsonObject answer) => Results.Content(answer.ToJsonString(), "application/json");

	private void MapHomePane(WebApplication app)
	{
		app.MapGet("/home/state", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			bool picker = context.Request.Query["view"].ToString() == "picker";
			try { return HomeJson(await HomeStateAsync(picker, context.Request.Query["domains"].ToString()).ConfigureAwait(false)); }
			catch (Exception error)
			{
				_logger.Error("Home: the state could not be read.", error);
				return HomeJson(HomePaneAnswers.State("unreachable", HomeSettings().Url, Array.Empty<string>(), null, picker: picker));
			}
		}));
		app.MapPost("/home/service", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			JsonElement? body = await ReadJarvisBodyAsync(context).ConfigureAwait(false);
			int? value = body is { } element && element.TryGetProperty("value", out JsonElement number) && number.ValueKind == JsonValueKind.Number
				&& number.TryGetInt32(out int parsed) ? parsed : null;
			try { return HomeJson(await HomeServiceAsync(BodyText(body, "entityId"), BodyText(body, "action"), value).ConfigureAwait(false)); }
			catch (Exception error)
			{
				_logger.Error("Home: a service call failed.", error);
				return HomeJson(HomePaneAnswers.Service(false, "refused", null));
			}
		}));
		app.MapPost("/home/favorites", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			JsonElement? body = await ReadJarvisBodyAsync(context).ConfigureAwait(false);
			if (body is not { } element || !element.TryGetProperty("favorites", out JsonElement list) || list.ValueKind != JsonValueKind.Array)
				return Results.Json(new { ok = false, error = "bad-request" }, statusCode: 400);
			var ids = list.EnumerateArray().Where(item => item.ValueKind == JsonValueKind.String).Select(item => item.GetString()).Take(HomePanePolicy.MaxFavorites * 2).ToList();
			return HomeJson(SaveHomeFavorites(ids));
		}));
	}
}
