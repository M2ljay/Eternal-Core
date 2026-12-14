using System.Text.Json.Nodes;
using Playhub.Shared;

static class ServiceTests
{
	internal static void Run(Action<bool, string> check)
	{
		var byId = HomeStates.ParseAll(Fixtures.Read("states.json"))!.ToDictionary(entity => entity.Id);
		HomeServiceCall? Call(string id, string action, int? value = null) => HomeServices.Decide(byId[id], action, value).Call;
		string? Error(string id, string action, int? value = null) => HomeServices.Decide(byId[id], action, value).Error;
		JsonObject Body(HomeServiceCall call) => JsonNode.Parse(call.Body)!.AsObject();

		HomeServiceCall off = Call("light.living_room", "toggle")!;
		check(off.Domain == "light" && off.Service == "turn_off" && (string?)Body(off)["entity_id"] == "light.living_room", "light: toggle an on light is light.turn_off");
		check(Call("light.hall", "toggle")!.Service == "turn_on", "light: toggle an off light is light.turn_on");
		check(Call("light.hall", "on")!.Service == "turn_on" && Call("light.living_room", "off")!.Service == "turn_off", "light: on and off");
		HomeServiceCall dim = Call("light.living_room", "brightness", 35)!;
		check(dim.Service == "turn_on" && (int?)Body(dim)["brightness_pct"] == 35, "light: brightness is light.turn_on with brightness_pct");
		check(Error("light.living_room", "brightness", 0) == "bad-request" && Error("light.living_room", "brightness", 101) == "bad-request" && Error("light.living_room", "brightness") == "bad-request", "light: brightness out of range");
		check(Error("light.hall", "brightness", 50) == "bad-request", "light: no brightness on an on/off light");
		HomeServiceCall warm = Call("light.living_room", "colorTemp", 1500)!;
		check((int?)Body(warm)["color_temp_kelvin"] == 2202, "light: colour temperature held to the light's range (kelvin)");
		check((int?)Body(Call("light.living_room", "colorTemp", 4000)!)["color_temp_kelvin"] == 4000, "light: colour temperature in range");
		check(Error("light.hall", "colorTemp", 3000) == "bad-request", "light: no colour temperature on a light without it");
		check(Error("light.desk", "toggle") == "unavailable", "light: unavailable lights are not called");

		check(Call("switch.tv_plug", "toggle") is { Domain: "switch", Service: "toggle" }, "switch: toggle");
		check(Call("input_boolean.sleep_mode", "toggle") is { Domain: "input_boolean", Service: "toggle" }, "input_boolean: toggle");
		check(Call("fan.bedroom", "on") is { Domain: "fan", Service: "turn_on" }, "fan: on");
		check(Call("automation.night_lights", "trigger") is { Domain: "automation", Service: "trigger" }, "automation: trigger");
		check(Call("automation.night_lights", "toggle") is { Domain: "automation", Service: "toggle" }, "automation: toggle (enable or disable)");
		check(Call("script.movie_time", "run") is { Domain: "script", Service: "turn_on" }, "script: script.turn_on");
		check(Call("scene.cosy", "activate") is { Domain: "scene", Service: "turn_on" }, "scene: scene.turn_on");
		check(Error("scene.cosy", "off") == "bad-request" && Error("script.movie_time", "brightness", 3) == "bad-request" && Error("switch.tv_plug", "trigger") == "bad-request", "actions a kind does not have");
		check(Error("sensor.living_room_temperature", "toggle") == "not-controllable", "sensor: never driven");
		check(Error("switch.tv_plug", "explode") == "bad-request", "unknown action");
		check(HomeServices.Decide(null, "toggle", null).Error == "not-found", "an entity Home Assistant does not have");

		foreach (string id in new[] { "lock.front_door", "alarm_control_panel.home", "cover.garage_door", "switch.garage_door_opener", "automation.unlock_on_arrival" })
			foreach (string action in HomeServices.Actions)
				check(Error(id, action, 50) == "security", $"security: {id} {action} refused before anything is sent");

		HomeEntity? changed = HomeServices.Changed(Fixtures.Read("service-light-on.json"), "light.hall");
		check(changed is { On: true }, "service answer: the changed state read back");
		check(HomeServices.Changed("[]", "light.hall") is null && HomeServices.Changed("oops", "light.hall") is null, "service answer: nothing changed, or unreadable");
		var answer = HomePaneAnswers.Service(false, "security", byId["lock.front_door"]);
		check((string?)answer["error"] == "security" && (bool?)answer["entity"]!["security"] == true, "service answer: the refusal and the entity");
	}
}
