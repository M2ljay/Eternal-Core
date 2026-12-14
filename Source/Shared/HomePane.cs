using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Playhub.Shared;

// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane", JARVIS.md "Home in Quick Access"): the
// house's lights, switches, automations, scripts, scenes and sensors in Quick Access, read and driven through Home
// Assistant's REST API by the agent, with Jarvis's address and long-lived token (the plugin never sees the token).
// Pure rules, tested on Linux (Source/HomePane.Tests): which entities show, what each one is, which service a press calls,
// the household rule that security entities (locks, alarm panels, garage doors and covers) are shown but never driven
// from Core, the favourites list kept in config.json, the room (area) map and the answer the plugin reads.
// Ideas from HA Deck (BSD-3-Clause, (c) 2026 Marker284): the domains it covers, brightness and colour temperature for
// lights, a 30-second refresh only while the panel is open. Core's own code; nothing of HA Deck's was copied.

public sealed record HomeEntity(string Id, string Domain, string Kind, string Name, string State, bool Available, bool? On,
	bool Controllable, bool Security, string? Area, int? Brightness, bool SupportsBrightness, bool SupportsColorTemp,
	int? Kelvin, int MinKelvin, int MaxKelvin, string? Unit, string? DeviceClass);

public sealed record HomeServiceCall(string Domain, string Service, string Body);

// A press decided: the call to send, or why nothing is sent ("security", "not-controllable", "unavailable", "bad-request",
// "not-found"). Every refusal is decided here, before anything leaves the PC.
public sealed record HomeServiceDecision(HomeServiceCall? Call, string? Error);

public static class HomePanePolicy
{
	public const int RefreshSeconds = 30;
	public const int MaxFavorites = 48;
	public const int MaxPicker = 600;
	public const int MaxEntityId = 255;

	public const string KindLight = "light", KindToggle = "toggle", KindAutomation = "automation", KindScript = "script",
		KindScene = "scene", KindSensor = "sensor", KindSecurity = "security";

	// Domains the pane can drive (security aside), domains it only reads, and the household's security domains: shown with
	// their state, never driven (Aincrad's rule: locks, the alarm and the garage need a confirmation on the phone).
	public static readonly string[] ControlDomains = { "light", "switch", "input_boolean", "fan", "automation", "script", "scene" };
	public static readonly string[] SensorDomains = { "sensor", "binary_sensor" };
	public static readonly string[] SecurityDomains = { "lock", "alarm_control_panel", "cover" };
	public static readonly string[] AllDomains = ControlDomains.Concat(SensorDomains).Concat(SecurityDomains).ToArray();

	// The kinds in the order the pane draws its groups.
	public static readonly string[] KindOrder = { KindLight, KindToggle, KindAutomation, KindScript, KindScene, KindSensor, KindSecurity };

	private static readonly Regex EntityId = new(@"^[a-z0-9_]{1,64}\.[a-z0-9_]{1,190}$", RegexOptions.CultureInvariant);

	// A switch, script, scene or automation that drives a lock, the garage, a gate or the alarm by its name or id is a
	// security entity too (a relay wired to the garage door is a switch in Home Assistant). Errs on the side of refusing,
	// like Jarvis's guard; lights are never matched (a "porch door light" stays a light).
	private static readonly Regex SecurityWords = new(
		@"(^|[^a-z])(un)?lock(s|ed|ing)?([^a-z]|$)|dead ?bolt|garage|(^|[^a-z])gates?([^a-z]|$)|alarm|disarm|keypad|security|intruder|request_unlock"
		+ @"|serratur|schloss|verriegel|entriegel|garag|cerradur|serrure|verrou|fechadura|замок|замк|гараж|сигнализац",
		RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);

	public static string? CleanEntityId(string? value)
	{
		string text = (value ?? "").Trim().ToLowerInvariant();
		return text.Length <= MaxEntityId && EntityId.IsMatch(text) ? text : null;
	}

	public static string DomainOf(string entityId)
	{
		int dot = entityId.IndexOf('.');
		return dot > 0 ? entityId[..dot] : "";
	}

	public static bool Shown(string domain) => Array.IndexOf(AllDomains, domain) >= 0;

	public static bool IsSecurity(string domain, string entityId, string? name, string? deviceClass)
	{
		if (Array.IndexOf(SecurityDomains, domain) >= 0) return true;
		if (domain == "light" || Array.IndexOf(SensorDomains, domain) >= 0) return false;
		if (deviceClass is "lock" or "garage" or "garage_door" or "gate" or "door") return true;
		return SecurityWords.IsMatch(entityId.Replace('_', ' ')) || (name is not null && SecurityWords.IsMatch(name));
	}

	public static string KindOf(string domain, bool security) => security ? KindSecurity : domain switch
	{
		"light" => KindLight,
		"switch" or "input_boolean" or "fan" => KindToggle,
		"automation" => KindAutomation,
		"script" => KindScript,
		"scene" => KindScene,
		_ => KindSensor,
	};

	// The favourites as stored: valid entity ids of a domain the pane shows, no repeats, in the user's order, at most 48.
	public static List<string> CleanFavorites(IEnumerable<string?>? values)
	{
		var result = new List<string>();
		if (values is null) return result;
		foreach (string? value in values)
		{
			string? id = CleanEntityId(value);
			if (id is null || !Shown(DomainOf(id)) || result.Contains(id)) continue;
			result.Add(id);
			if (result.Count == MaxFavorites) break;
		}
		return result;
	}

	// "light,switch" from a query: the known domains named, or null for every domain.
	public static IReadOnlyList<string>? CleanDomains(string? csv)
	{
		if (string.IsNullOrWhiteSpace(csv)) return null;
		var list = csv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
			.Select(part => part.ToLowerInvariant()).Where(Shown).Distinct().ToList();
		return list.Count == 0 ? null : list;
	}

	// The pane's status from the last read: ok, not-set-up (no token saved), token-refused, or unreachable (anything else:
	// a closed port, a timeout, an address that is not Home Assistant). The plugin turns each into Core's words.
	public static string StatusFor(string? error) => error switch
	{
		null => "ok",
		"not-set-up" => "not-set-up",
		"token-refused" => "token-refused",
		_ => "unreachable",
	};
}

public static class HomeStates
{
	private static readonly string[] BrightnessModes = { "brightness", "color_temp", "hs", "rgb", "rgbw", "rgbww", "xy", "white" };
	public const int DefaultMinKelvin = 2000, DefaultMaxKelvin = 6500;

	// Home Assistant's /api/states answer, read safely: null when it is not a JSON array (a proxy's page, a cut answer);
	// otherwise every entity of a domain the pane shows. A malformed entry is skipped, never a reason to fail the rest.
	public static IReadOnlyList<HomeEntity>? ParseAll(string? json, IReadOnlyDictionary<string, string>? areas = null)
	{
		if (string.IsNullOrWhiteSpace(json)) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			if (document.RootElement.ValueKind != JsonValueKind.Array) return null;
			var list = new List<HomeEntity>();
			foreach (JsonElement item in document.RootElement.EnumerateArray())
				if (Parse(item, areas) is { } entity) list.Add(entity);
			return list;
		}
		catch (JsonException) { return null; }
	}

	// One entity (GET /api/states/<id>), or null.
	public static HomeEntity? ParseOne(string? json, IReadOnlyDictionary<string, string>? areas = null)
	{
		if (string.IsNullOrWhiteSpace(json)) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(json);
			return Parse(document.RootElement, areas);
		}
		catch (JsonException) { return null; }
	}

	public static HomeEntity? Parse(JsonElement item, IReadOnlyDictionary<string, string>? areas = null)
	{
		if (item.ValueKind != JsonValueKind.Object) return null;
		string? id = HomePanePolicy.CleanEntityId(Text(item, "entity_id"));
		if (id is null) return null;
		string domain = HomePanePolicy.DomainOf(id);
		if (!HomePanePolicy.Shown(domain)) return null;
		string state = Clip(Text(item, "state") ?? "unknown", 64);
		JsonElement attributes = item.TryGetProperty("attributes", out JsonElement found) && found.ValueKind == JsonValueKind.Object ? found : default;
		string name = Clip(Text(attributes, "friendly_name") ?? id, 80);
		string? deviceClass = Text(attributes, "device_class") is { } cls ? Clip(cls.ToLowerInvariant(), 32) : null;
		bool security = HomePanePolicy.IsSecurity(domain, id, name, deviceClass);
		string kind = HomePanePolicy.KindOf(domain, security);
		bool available = state is not ("unavailable" or "unknown");
		bool? on = state switch { "on" => true, "off" => false, _ => null };
		if (domain == "scene" || domain == "sensor" || security) on = null;
		bool controllable = !security && Array.IndexOf(HomePanePolicy.ControlDomains, domain) >= 0;
		string[] modes = Strings(attributes, "supported_color_modes");
		bool supportsBrightness = domain == "light" && modes.Any(mode => Array.IndexOf(BrightnessModes, mode) >= 0);
		bool supportsColorTemp = domain == "light" && modes.Contains("color_temp");
		int? brightness = supportsBrightness && on == true && Number(attributes, "brightness") is { } raw
			? Math.Clamp((int)Math.Round(raw * 100 / 255.0, MidpointRounding.AwayFromZero), 1, 100) : null;
		(int minKelvin, int maxKelvin) = KelvinRange(attributes);
		int? kelvin = supportsColorTemp && on == true ? Kelvin(attributes, minKelvin, maxKelvin) : null;
		string? unit = Text(attributes, "unit_of_measurement") is { } u ? Clip(u, 16) : null;
		string? area = areas is not null && areas.TryGetValue(id, out string? room) ? room : null;
		return new HomeEntity(id, domain, kind, name, state, available, on, controllable, security, area, brightness,
			supportsBrightness, supportsColorTemp, kelvin, minKelvin, maxKelvin, unit, deviceClass);
	}

	// Home Assistant gives colour temperature in kelvin (color_temp_kelvin, min/max_color_temp_kelvin) since 2022.11 and
	// dropped the mired attributes later; an older install answers only mireds (color_temp, min/max_mireds), read as kelvin.
	private static (int Min, int Max) KelvinRange(JsonElement attributes)
	{
		double? min = Number(attributes, "min_color_temp_kelvin"), max = Number(attributes, "max_color_temp_kelvin");
		if (min is null && Number(attributes, "max_mireds") is > 0 and var maxMireds) min = 1_000_000 / maxMireds;
		if (max is null && Number(attributes, "min_mireds") is > 0 and var minMireds) max = 1_000_000 / minMireds;
		int low = min is > 0 ? (int)Math.Round(min.Value) : DefaultMinKelvin;
		int high = max is > 0 ? (int)Math.Round(max.Value) : DefaultMaxKelvin;
		return low < high ? (Math.Clamp(low, 1000, 12000), Math.Clamp(high, 1000, 12000)) : (DefaultMinKelvin, DefaultMaxKelvin);
	}

	private static int? Kelvin(JsonElement attributes, int min, int max)
	{
		double? kelvin = Number(attributes, "color_temp_kelvin");
		if (kelvin is null && Number(attributes, "color_temp") is > 0 and var mireds) kelvin = 1_000_000 / mireds;
		return kelvin is > 0 ? Math.Clamp((int)Math.Round(kelvin.Value), min, max) : null;
	}

	// The pane: the favourites in the user's order (those Home Assistant no longer has are counted, not shown), optionally
	// only some domains.
	public static (IReadOnlyList<HomeEntity> Shown, int Missing) Pane(IReadOnlyList<HomeEntity> all, IReadOnlyList<string> favorites, IReadOnlyCollection<string>? domains)
	{
		var byId = new Dictionary<string, HomeEntity>(StringComparer.Ordinal);
		foreach (HomeEntity entity in all) byId.TryAdd(entity.Id, entity);
		var shown = new List<HomeEntity>();
		int missing = 0;
		foreach (string id in favorites)
		{
			if (!byId.TryGetValue(id, out HomeEntity? entity)) { missing++; continue; }
			if (domains is null || domains.Contains(entity.Domain)) shown.Add(entity);
		}
		return (shown, missing);
	}

	// The picker: every entity the pane could show, by room (when the room map is known) then kind then name, at most 600.
	public static IReadOnlyList<HomeEntity> Picker(IReadOnlyList<HomeEntity> all, IReadOnlyCollection<string>? domains) =>
		all.Where(entity => domains is null || domains.Contains(entity.Domain))
			.OrderBy(entity => entity.Area is null ? 1 : 0)
			.ThenBy(entity => entity.Area ?? "", StringComparer.CurrentCultureIgnoreCase)
			.ThenBy(entity => Array.IndexOf(HomePanePolicy.KindOrder, entity.Kind))
			.ThenBy(entity => entity.Name, StringComparer.CurrentCultureIgnoreCase)
			.ThenBy(entity => entity.Id, StringComparer.Ordinal)
			.Take(HomePanePolicy.MaxPicker).ToList();

	// ---------- reading JSON safely ----------

	private static string? Text(JsonElement element, string name) =>
		element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

	private static double? Number(JsonElement element, string name) =>
		element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out JsonElement value) && value.ValueKind == JsonValueKind.Number
			&& value.TryGetDouble(out double number) && double.IsFinite(number) ? number : null;

	private static string[] Strings(JsonElement element, string name)
	{
		if (element.ValueKind != JsonValueKind.Object || !element.TryGetProperty(name, out JsonElement value) || value.ValueKind != JsonValueKind.Array) return Array.Empty<string>();
		return value.EnumerateArray().Where(item => item.ValueKind == JsonValueKind.String).Select(item => item.GetString() ?? "").Take(16).ToArray();
	}

	private static string Clip(string text, int max)
	{
		string clean = new string(text.Select(c => char.IsControl(c) ? ' ' : c).ToArray()).Trim();
		return clean.Length > max ? clean[..max] : clean;
	}
}

public static class HomeServices
{
	public static readonly string[] Actions = { "toggle", "on", "off", "brightness", "colorTemp", "trigger", "run", "activate" };

	// What a press sends. `entity` is the entity as Home Assistant answered just before the call (the agent reads it again,
	// so a plugin cannot pass off a lock as a light). Security entities are refused here whatever the action.
	public static HomeServiceDecision Decide(HomeEntity? entity, string? action, int? value)
	{
		if (entity is null) return new(null, "not-found");
		if (action is null || Array.IndexOf(Actions, action) < 0) return new(null, "bad-request");
		if (entity.Security) return new(null, "security");
		if (!entity.Controllable) return new(null, "not-controllable");
		if (!entity.Available) return new(null, "unavailable");
		string id = entity.Id;
		switch (entity.Kind)
		{
			case HomePanePolicy.KindLight:
				switch (action)
				{
					case "toggle": return Call("light", entity.On == true ? "turn_off" : "turn_on", Body(id));
					case "on": return Call("light", "turn_on", Body(id));
					case "off": return Call("light", "turn_off", Body(id));
					case "brightness":
						if (!entity.SupportsBrightness || value is null || value < 1 || value > 100) return new(null, "bad-request");
						return Call("light", "turn_on", Body(id, ("brightness_pct", value.Value)));
					case "colorTemp":
						if (!entity.SupportsColorTemp || value is null || value < 1000 || value > 12000) return new(null, "bad-request");
						return Call("light", "turn_on", Body(id, ("color_temp_kelvin", Math.Clamp(value.Value, entity.MinKelvin, entity.MaxKelvin))));
				}
				break;
			case HomePanePolicy.KindToggle:
				if (action is "toggle" or "on" or "off") return Call(entity.Domain, action == "toggle" ? "toggle" : action == "on" ? "turn_on" : "turn_off", Body(id));
				break;
			case HomePanePolicy.KindAutomation:
				if (action == "trigger") return Call("automation", "trigger", Body(id));
				if (action is "toggle" or "on" or "off") return Call("automation", action == "toggle" ? "toggle" : action == "on" ? "turn_on" : "turn_off", Body(id));
				break;
			case HomePanePolicy.KindScript:
				if (action is "run" or "on") return Call("script", "turn_on", Body(id));
				if (action == "off") return Call("script", "turn_off", Body(id));
				break;
			case HomePanePolicy.KindScene:
				if (action is "activate" or "on") return Call("scene", "turn_on", Body(id));
				break;
		}
		return new(null, "bad-request");
	}

	private static HomeServiceDecision Call(string domain, string service, string body) => new(new HomeServiceCall(domain, service, body), null);

	private static string Body(string id, params (string Name, int Value)[] extra)
	{
		var body = new JsonObject { ["entity_id"] = id };
		foreach ((string name, int number) in extra) body[name] = number;
		return body.ToJsonString();
	}

	// The entity in a service call's answer (Home Assistant answers the states the call changed), or null when it did not
	// change or the answer is not readable.
	public static HomeEntity? Changed(string? body, string entityId) =>
		HomeStates.ParseAll(body)?.FirstOrDefault(entity => entity.Id == entityId);
}

// Rooms: Home Assistant's area registry is reached over its websocket API, which the agent does not speak; the REST
// template endpoint (POST /api/template) renders area_name() for every entity the pane could show, as JSON pairs. Without
// it (an older Home Assistant, a refused template), the picker groups by kind instead.
public static class HomeAreas
{
	public static string Template()
	{
		string domains = string.Join(",", HomePanePolicy.AllDomains.Select(domain => "'" + domain + "'"));
		return "{%- set ns = namespace(o=[]) -%}{%- for s in states if s.domain in [" + domains + "] -%}"
			+ "{%- set a = area_name(s.entity_id) -%}{%- if a -%}{%- set ns.o = ns.o + [[s.entity_id, a]] -%}{%- endif -%}"
			+ "{%- endfor -%}{{ ns.o | tojson }}";
	}

	public static string RequestBody() => new JsonObject { ["template"] = Template() }.ToJsonString();

	public static IReadOnlyDictionary<string, string>? Parse(string? text)
	{
		if (string.IsNullOrWhiteSpace(text)) return null;
		try
		{
			using JsonDocument document = JsonDocument.Parse(text);
			if (document.RootElement.ValueKind != JsonValueKind.Array) return null;
			var map = new Dictionary<string, string>(StringComparer.Ordinal);
			foreach (JsonElement pair in document.RootElement.EnumerateArray())
			{
				if (pair.ValueKind != JsonValueKind.Array || pair.GetArrayLength() != 2) continue;
				JsonElement first = pair[0], second = pair[1];
				if (first.ValueKind != JsonValueKind.String || second.ValueKind != JsonValueKind.String) continue;
				string? id = HomePanePolicy.CleanEntityId(first.GetString());
				string area = (second.GetString() ?? "").Trim();
				if (id is null || area.Length == 0) continue;
				map[id] = area.Length > 60 ? area[..60] : area;
			}
			return map;
		}
		catch (JsonException) { return null; }
	}
}

// The answers the plugin reads (GET /home/state, POST /home/service, POST /home/favorites), built here so their shape is
// tested on Linux. Never carries the token.
public static class HomePaneAnswers
{
	public static JsonObject State(string status, string haUrl, IReadOnlyList<string> favorites, IReadOnlyList<HomeEntity>? entities,
		int missing = 0, bool picker = false, bool areas = false)
	{
		var list = new JsonArray();
		foreach (HomeEntity entity in entities ?? Array.Empty<HomeEntity>()) list.Add(Entity(entity));
		var domains = new JsonArray();
		foreach (string domain in (entities ?? Array.Empty<HomeEntity>()).Select(entity => entity.Domain).Distinct().OrderBy(d => d, StringComparer.Ordinal)) domains.Add(domain);
		var favs = new JsonArray();
		foreach (string id in favorites) favs.Add(id);
		return new JsonObject
		{
			["status"] = status,
			["haUrl"] = haUrl,
			["view"] = picker ? "picker" : "pane",
			["favorites"] = favs,
			["chosen"] = favorites.Count > 0,
			["entities"] = list,
			["count"] = list.Count,
			["domains"] = domains,
			["missing"] = missing,
			["areas"] = areas,
			["refreshSeconds"] = HomePanePolicy.RefreshSeconds,
			["maxFavorites"] = HomePanePolicy.MaxFavorites,
		};
	}

	public static JsonObject Entity(HomeEntity entity)
	{
		var item = new JsonObject
		{
			["id"] = entity.Id,
			["domain"] = entity.Domain,
			["kind"] = entity.Kind,
			["name"] = entity.Name,
			["state"] = entity.State,
			["available"] = entity.Available,
			["controllable"] = entity.Controllable,
			["security"] = entity.Security,
		};
		if (entity.On is { } on) item["on"] = on;
		if (entity.Area is { } area) item["area"] = area;
		if (entity.Unit is { } unit) item["unit"] = unit;
		if (entity.DeviceClass is { } deviceClass) item["deviceClass"] = deviceClass;
		if (entity.Kind == HomePanePolicy.KindLight)
		{
			item["supportsBrightness"] = entity.SupportsBrightness;
			item["supportsColorTemp"] = entity.SupportsColorTemp;
			if (entity.Brightness is { } brightness) item["brightness"] = brightness;
			if (entity.SupportsColorTemp)
			{
				item["minKelvin"] = entity.MinKelvin;
				item["maxKelvin"] = entity.MaxKelvin;
				if (entity.Kelvin is { } kelvin) item["kelvin"] = kelvin;
			}
		}
		return item;
	}

	public static JsonObject Service(bool ok, string? error, HomeEntity? entity)
	{
		var answer = new JsonObject { ["ok"] = ok };
		if (error is not null) answer["error"] = error;
		if (entity is not null) answer["entity"] = Entity(entity);
		return answer;
	}

	public static JsonObject Favorites(bool ok, IReadOnlyList<string> favorites, string? error = null)
	{
		var list = new JsonArray();
		foreach (string id in favorites) list.Add(id);
		var answer = new JsonObject { ["ok"] = ok, ["favorites"] = list };
		if (error is not null) answer["error"] = error;
		return answer;
	}
}
