using Playhub.Shared;

static class StatesTests
{
	internal static void Run(Action<bool, string> check)
	{
		IReadOnlyList<HomeEntity>? all = HomeStates.ParseAll(Fixtures.Read("states.json"));
		check(all is not null, "states: the fixture parses");
		var byId = all!.ToDictionary(entity => entity.Id);
		check(!byId.ContainsKey("media_player.tv") && !byId.ContainsKey("conversation.jarvis") && !byId.ContainsKey("sun.sun"), "states: domains the pane does not show are left out");
		check(all!.Count == 19, $"states: 19 entities kept, malformed entries skipped (got {all.Count})");
		check(byId.ContainsKey("switch.kettle") && byId["switch.kettle"].Name == "switch.kettle", "states: attributes that are not an object: the id is the name");

		HomeEntity living = byId["light.living_room"];
		check(living.Kind == "light" && living.On == true && living.Controllable && !living.Security, "light: kind, on, controllable");
		check(living.Brightness == 60, $"light: brightness 153/255 is 60% (got {living.Brightness})");
		check(living.SupportsBrightness && living.SupportsColorTemp && living.Kelvin == 2700 && living.MinKelvin == 2202 && living.MaxKelvin == 6535, "light: colour temperature in kelvin with its range");
		HomeEntity bedroom = byId["light.bedroom"];
		check(bedroom.Kelvin == 4000 && bedroom.MinKelvin == 2203 && bedroom.MaxKelvin == 6536, $"light: an older Home Assistant's mireds read as kelvin ({bedroom.Kelvin}, {bedroom.MinKelvin}-{bedroom.MaxKelvin})");
		check(bedroom.Brightness == 100, "light: full brightness is 100%");
		HomeEntity hall = byId["light.hall"];
		check(!hall.SupportsBrightness && !hall.SupportsColorTemp && hall.On == false && hall.Brightness is null, "light: on/off only, off");
		HomeEntity desk = byId["light.desk"];
		check(!desk.Available && desk.On is null, "light: unavailable");

		check(byId["switch.tv_plug"].Kind == "toggle" && byId["input_boolean.sleep_mode"].Kind == "toggle" && byId["fan.bedroom"].Kind == "toggle", "toggles: switch, input_boolean, fan");
		check(byId["automation.night_lights"].Kind == "automation" && byId["script.movie_time"].Kind == "script" && byId["scene.cosy"].Kind == "scene", "automation, script, scene");
		check(byId["scene.cosy"].On is null, "scene: no on/off (its state is the last activation)");
		HomeEntity temperature = byId["sensor.living_room_temperature"];
		check(temperature.Kind == "sensor" && !temperature.Controllable && temperature.Unit == "\u00b0C" && temperature.State == "21.4", "sensor: read only, with its unit");
		check(byId["binary_sensor.front_door"].Kind == "sensor" && !byId["binary_sensor.front_door"].Security, "binary sensor: a door sensor is a sensor (nothing to drive)");

		// The household rule: shown with their state, never driven.
		foreach (string id in new[] { "lock.front_door", "alarm_control_panel.home", "cover.garage_door", "switch.garage_door_opener", "automation.unlock_on_arrival" })
		{
			HomeEntity entity = byId[id];
			check(entity.Security && entity.Kind == "security" && !entity.Controllable, $"security: {id} is shown, never driven");
		}
		check(byId["lock.front_door"].State == "locked" && byId["alarm_control_panel.home"].State == "armed_away", "security: the state is kept for the row");
		check(!HomePanePolicy.IsSecurity("light", "light.garage", "Garage light", null), "security: a light is never matched by name");
		check(HomePanePolicy.IsSecurity("switch", "switch.relay_3", "Portone", "gate"), "security: a gate device class");
		check(HomePanePolicy.IsSecurity("script", "script.open_gate", null, null), "security: a script that opens the gate");
		check(!HomePanePolicy.IsSecurity("switch", "switch.clock_display", "Clock", null), "security: 'clock' is not 'lock'");
		check(!HomePanePolicy.IsSecurity("input_boolean", "input_boolean.blocked_calls", "Blocked calls", null), "security: 'blocked' is not 'lock'");

		check(HomeStates.ParseAll("<html>proxy</html>") is null && HomeStates.ParseAll("{\"message\":\"x\"}") is null && HomeStates.ParseAll("") is null, "states: an answer that is not a list is unreadable, never an empty house");
		check(HomeStates.ParseAll("[]")!.Count == 0, "states: an empty list is an empty house");
		check(HomeStates.ParseOne("{\"entity_id\":\"lock.back\",\"state\":\"unlocked\",\"attributes\":{}}")!.Security, "states: one entity read");
		string noisy = "[{\"entity_id\":\"switch.a\",\"state\":\"on\",\"attributes\":{\"friendly_name\":\"" + new string('x', 300) + "\\u0007\"}}]";
		check(HomeStates.ParseAll(noisy)![0].Name.Length == 80, "states: names are cut and cleaned");

		// Favourites.
		var favorites = HomePanePolicy.CleanFavorites(new[] { "light.hall", "LIGHT.LIVING_ROOM", "light.hall", "media_player.tv", "bad", null, "lock.front_door", "sensor.gone" });
		check(favorites.SequenceEqual(new[] { "light.hall", "light.living_room", "lock.front_door", "sensor.gone" }), "favourites: cleaned, lower case, no repeats, known domains only, order kept");
		check(HomePanePolicy.CleanFavorites(Enumerable.Range(0, 100).Select(i => "light.l" + i)).Count == HomePanePolicy.MaxFavorites, "favourites: at most 48");
		check(HomePanePolicy.CleanFavorites(null).Count == 0, "favourites: none");
		(IReadOnlyList<HomeEntity> shown, int missing) = HomeStates.Pane(all, favorites, null);
		check(shown.Select(entity => entity.Id).SequenceEqual(new[] { "light.hall", "light.living_room", "lock.front_door" }) && missing == 1, "pane: favourites in order; one Home Assistant no longer has is counted");
		(IReadOnlyList<HomeEntity> lights, _) = HomeStates.Pane(all, favorites, HomePanePolicy.CleanDomains("light, nonsense"));
		check(lights.Count == 2, "pane: filtered by domain");
		check(HomePanePolicy.CleanDomains("nonsense") is null && HomePanePolicy.CleanDomains(null) is null, "domains: nothing known means every domain");

		// Rooms.
		IReadOnlyDictionary<string, string>? areas = HomeAreas.Parse(Fixtures.Read("areas.json"));
		check(areas is not null && areas.Count == 4 && areas["light.bedroom"] == "Bedroom", "rooms: the template's pairs read, bad pairs skipped");
		check(HomeAreas.Parse("TemplateError: area_name") is null && HomeAreas.Parse(null) is null, "rooms: a template error means no rooms");
		string template = HomeAreas.Template();
		check(template.Contains("area_name(s.entity_id)") && template.Contains("'light'") && template.Contains("'lock'") && template.Contains("tojson"), "rooms: the template asks area_name for the shown domains");
		IReadOnlyList<HomeEntity> roomed = HomeStates.ParseAll(Fixtures.Read("states.json"), areas)!;
		IReadOnlyList<HomeEntity> picker = HomeStates.Picker(roomed, null);
		check(picker[0].Area == "Bedroom" && picker[0].Kind == "light", "picker: rooms first, by name, lights first in a room");
		check(picker.Last().Area is null, "picker: entities without a room last");
		check(picker.Count == roomed.Count, "picker: every entity");

		// Status words.
		check(HomePanePolicy.StatusFor(null) == "ok" && HomePanePolicy.StatusFor("token-refused") == "token-refused" && HomePanePolicy.StatusFor("not-set-up") == "not-set-up", "status: ok, token refused, not set up");
		check(HomePanePolicy.StatusFor("timeout") == "unreachable" && HomePanePolicy.StatusFor("unreachable") == "unreachable" && HomePanePolicy.StatusFor("not-home-assistant") == "unreachable", "status: everything else is unreachable");

		// The answer.
		var answer = HomePaneAnswers.State("ok", "http://serverv3:8123", favorites, shown, missing);
		string json = answer.ToJsonString();
		check((string?)answer["status"] == "ok" && (int?)answer["count"] == 3 && (int?)answer["missing"] == 1 && (int?)answer["refreshSeconds"] == 30, "answer: status, count, missing, refresh");
		check(answer["domains"]!.AsArray().Select(node => (string?)node).SequenceEqual(new[] { "light", "lock" }), "answer: the domains shown");
		check(!json.Contains("token", StringComparison.OrdinalIgnoreCase) && !json.Contains("Bearer"), "answer: never a token");
		var light = HomePaneAnswers.Entity(living);
		check((int?)light["brightness"] == 60 && (int?)light["kelvin"] == 2700 && (bool?)light["on"] == true, "answer: a light's brightness and warmth");
		var lockAnswer = HomePaneAnswers.Entity(byId["lock.front_door"]);
		check((bool?)lockAnswer["security"] == true && (bool?)lockAnswer["controllable"] == false && lockAnswer["on"] is null, "answer: a lock is security, not controllable");
		var empty = HomePaneAnswers.State("not-set-up", "http://serverv3:8123", Array.Empty<string>(), null);
		check((int?)empty["count"] == 0 && (bool?)empty["chosen"] == false && (string?)empty["haUrl"] == "http://serverv3:8123", "answer: not set up carries the address and nothing else");
	}
}
