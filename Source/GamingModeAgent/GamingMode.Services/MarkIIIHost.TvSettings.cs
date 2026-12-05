using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.5: the settings the desktop app used to own, set from the Core Dashboard (CoreTvSettings.cs checks
// every value). Local requests only, like every agent endpoint; values travel in a small JSON body so a password never
// sits in a URL or a log. The answer never carries the password, only whether one is saved.
internal sealed partial class MarkIIIHost
{
	private object TvSettingsView()
	{
		GamingSettings gaming = _store.LoadConfig().Gaming;
		return new
		{
			server = gaming.CoreHealthServer,
			automations = AutomationsView(),
			bridge = new
			{
				enabled = gaming.HomeAssistantEnabled, host = gaming.HomeAssistantHost, port = HomeAssistantBridgePolicy.CleanPort(gaming.HomeAssistantPort),
				user = gaming.HomeAssistantUser, passwordSaved = CoreSecretStore.HasPassword(_paths.ConfigDirectory),
			},
			// 3.4.11: the TV's power settings and whether it is paired, for Settings > Power (never the pairing key).
			tv = new
			{
				enabled = gaming.Tv?.Enabled ?? false, turnOn = gaming.Tv?.TurnOnWithCore ?? true, turnOff = gaming.Tv?.TurnOffWithCore ?? true,
				input = TvController.CoreInput(gaming.Tv ?? new TvSettings()), address = gaming.Tv?.Address, paired = _pairing.ClientKey is not null,
			},
		};
	}

	private static async Task<Dictionary<string, string?>?> ReadSmallBody(HttpContext context)
	{
		try
		{
			using var body = new MemoryStream();
			await context.Request.Body.CopyToAsync(body, context.RequestAborted).ConfigureAwait(false);
			if (body.Length > 8 * 1024) return null;
			using JsonDocument document = JsonDocument.Parse(body.ToArray());
			if (document.RootElement.ValueKind != JsonValueKind.Object) return null;
			var values = new Dictionary<string, string?>(StringComparer.Ordinal);
			foreach (JsonProperty property in document.RootElement.EnumerateObject())
				values[property.Name] = property.Value.ValueKind switch
				{
					JsonValueKind.String => property.Value.GetString(),
					JsonValueKind.True => "true",
					JsonValueKind.False => "false",
					JsonValueKind.Number => property.Value.GetRawText(),
					_ => null,
				};
			return values;
		}
		catch (Exception error) when (error is JsonException or IOException or OperationCanceledException) { return null; }
	}

	// The setting names this endpoint accepts and what each one changes.
	private (bool Ok, string Result) ApplyTvSetting(string name, string? value)
	{
		ModeConfig config = _store.LoadConfig();
		GamingSettings gaming = config.Gaming;
		bool kickBridge = false;
		switch (name)
		{
			case "server":
			{
				(bool ok, string? server) = CoreTvSettings.Server(value);
				if (!ok) return (false, "invalid");
				gaming.CoreHealthServer = server;
				break;
			}
			case "streamSleep":
				if (CoreTvSettings.Bool(value) is not bool sleep) return (false, "invalid");
				gaming.StreamSleepEnabled = sleep;
				break;
			case "streamSleepMinutes":
				if (CoreTvSettings.Minutes(value) is not int minutes) return (false, "invalid");
				gaming.StreamSleepMinutes = minutes;
				break;
			// 3.4.11: the TV's power settings from Settings > Power (the desktop app's LG webOS card wrote them before).
			case "tvEnabled":
			case "tvTurnOn":
			case "tvTurnOff":
			{
				if (CoreTvSettings.Bool(value) is not bool on) return (false, "invalid");
				gaming.Tv ??= new TvSettings();
				if (name == "tvEnabled") gaming.Tv.Enabled = on;
				else if (name == "tvTurnOn") gaming.Tv.TurnOnWithCore = on;
				else gaming.Tv.TurnOffWithCore = on;
				break;
			}
			case "tvInput":
			{
				if (LgWebOsProtocol.NormalizeInput(value) is not { } input) return (false, "invalid");
				gaming.Tv ??= new TvSettings();
				gaming.Tv.CoreInput = input;
				break;
			}
			case "bridge":
				if (CoreTvSettings.Bool(value) is not bool bridge) return (false, "invalid");
				gaming.HomeAssistantEnabled = bridge;
				kickBridge = true;
				break;
			case "brokerHost":
			{
				(bool ok, string? host) = CoreTvSettings.BrokerHost(value);
				if (!ok) return (false, "invalid");
				gaming.HomeAssistantHost = host!;
				kickBridge = true;
				break;
			}
			case "brokerPort":
				if (CoreTvSettings.Port(value) is not int port) return (false, "invalid");
				gaming.HomeAssistantPort = port;
				kickBridge = true;
				break;
			case "brokerUser":
			{
				(bool ok, string? user) = CoreTvSettings.BrokerUser(value);
				if (!ok) return (false, "invalid");
				gaming.HomeAssistantUser = user;
				kickBridge = true;
				break;
			}
			case "brokerPassword":
			{
				(bool ok, string? password) = CoreTvSettings.BrokerPassword(value);
				if (!ok) return (false, "invalid");
				CoreSecretStore.SavePassword(_paths.ConfigDirectory, password);
				_logger.Info($"Home Assistant: the broker password was {(password is null ? "cleared" : "changed")} from the TV.");
				KickBridge();
				return (true, "saved");
			}
			default:
				if (name.StartsWith("rule:", StringComparison.Ordinal))
				{
					if (CoreTvSettings.Bool(value) is not bool enabled) return (false, "invalid");
					(bool ok, List<CoreAutomationRule> rules) = CoreTvSettings.Toggle(gaming.Automations, name["rule:".Length..], enabled);
					if (!ok) return (false, "unknown-rule");
					gaming.Automations = rules;
					break;
				}
				return (false, "unknown-setting");
		}
		_store.SaveConfig(config);
		// Never the password; the other values are the user's own settings and fine in the log.
		_logger.Info($"Settings: \"{name}\" changed from the TV.");
		if (kickBridge) KickBridge();
		return (true, "saved");
	}

	private void MapTvSettings(WebApplication app)
	{
		app.MapGet("/core/tv-settings", (Func<HttpContext, IResult>)(context => Local(context) ? Results.Json(TvSettingsView()) : Results.StatusCode(403)));
		// Body: {"name": "server", "value": "serverv3"} (rule:<id> for an automation; true/false as strings or JSON).
		app.MapPost("/core/tv-settings", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			Dictionary<string, string?>? body = await ReadSmallBody(context).ConfigureAwait(false);
			string? name = body is not null && body.TryGetValue("name", out string? n) ? n : null;
			if (body is null || string.IsNullOrEmpty(name) || name.Length > 60) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			body.TryGetValue("value", out string? value);
			(bool ok, string result) = (false, "failed");
			try { (ok, result) = ApplyTvSetting(name, value); }
			catch (Exception error) { _logger.Error($"Settings: \"{name}\" could not be saved from the TV.", error); }
			return Results.Json(new { ok, result, settings = TvSettingsView() });
		}));
	}
}
