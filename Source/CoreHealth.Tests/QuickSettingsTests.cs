using System.Text.Json;
using GamingMode.Services;

// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md): Quick Access > Core's desktop toggles: the request checks, the
// answer's shape (the contract the panel reads), the stored profiles and per-game HDR on and back.
static class QuickSettingsTests
{
	internal static void Run(Action<bool, string> Check)
	{
		Dictionary<string, string?> Body(params (string Key, string? Value)[] items) => items.ToDictionary(item => item.Key, item => item.Value);

		// ---------- requests ----------
		Check(QuickSettingsPolicy.ParseSet(Body(("hdr", "true"), ("overlay", "compact"))).Request is { Hdr: true, Overlay: "compact" }, "quick: hdr and overlay read");
		Check(QuickSettingsPolicy.ParseSet(Body(("overlay", "huge"))).Error == "bad-request" && QuickSettingsPolicy.ParseSet(Body(("hdr", "yes"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseSet(Body(("volume", "3"))).Error == "bad-request" && QuickSettingsPolicy.ParseSet(null).Error == "bad-request", "quick: unknown levels, values and fields refused");
		Check(QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("enabled", "true"), ("frameLimit", "60"), ("antiLag", "false"), ("lossless", "true"), ("hdr", "true"))).Request
			is { AppId: 1091500, Enabled: true, FrameLimitGiven: true, FrameLimit: 60, AntiLag: false, Lossless: true, Hdr: true }, "quick: a game profile read");
		Check(QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("frameLimit", null))).Request is { FrameLimitGiven: true, FrameLimit: null }, "quick: frameLimit null clears the limit");
		Check(QuickSettingsPolicy.ParseGame(Body(("appId", "0"))).Error == "bad-request" && QuickSettingsPolicy.ParseGame(Body(("appId", "x"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("frameLimit", "10"))).Error == "bad-request" && QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("frameLimit", "60.5"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("frameLimit", "60"))).Error == "bad-request", "quick: bad app ids and frame limits outside 30-300 refused");

		// ---------- profiles ----------
		var state = new QuickSettingsState();
		state = QuickSettingsPolicy.Update(state, QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("enabled", "true"), ("hdr", "true"), ("frameLimit", "60"))).Request!, "Cyberpunk 2077");
		state = QuickSettingsPolicy.Update(state, QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("antiLag", "true"))).Request!, null);
		QuickGameProfile profile = QuickSettingsPolicy.Profile(state, 1091500);
		Check(profile is { Enabled: true, Hdr: true, FrameLimit: 60, AntiLag: true, Name: "Cyberpunk 2077" }, "quick: a change keeps the rest of the profile");
		Check(QuickSettingsPolicy.Update(new QuickSettingsState(), QuickSettingsPolicy.ParseGame(Body(("appId", "7"), ("enabled", "false"))).Request!, "X").Games.Count == 0, "quick: a profile that asks nothing is not kept");

		string folder = Path.Combine(Path.GetTempPath(), "core-quick-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, QuickSettingsPolicy.FileName);
			QuickSettingsPolicy.Save(path, state with { Overlay = "full", Applied = new QuickHdrApplied(1091500, false, true) });
			QuickSettingsState loaded = QuickSettingsPolicy.Load(path);
			Check(loaded.Overlay == "full" && QuickSettingsPolicy.Profile(loaded, 1091500) == profile && loaded.Applied == new QuickHdrApplied(1091500, false, true), "quick: saved and read back (the pending HDR revert too)");
			File.WriteAllText(path, "{\"overlay\":\"huge\",\"games\":{\"abc\":{\"enabled\":true},\"42\":{\"enabled\":true,\"frameLimit\":5000}}}");
			loaded = QuickSettingsPolicy.Load(path);
			Check(loaded.Overlay == "off" && loaded.Games.Keys.SequenceEqual(new[] { "42" }) && loaded.Games["42"].FrameLimit is null, "quick: a bad file is cleaned, never trusted");
			File.WriteAllText(path, "not json");
			Check(QuickSettingsPolicy.Load(path).Games.Count == 0, "quick: an unreadable file reads as empty");
		}
		finally { Directory.Delete(folder, true); }

		// ---------- the answer (the panel's contract) ----------
		using (JsonDocument view = JsonDocument.Parse(JsonSerializer.Serialize(QuickSettingsPolicy.View(true, true, state with { Overlay = "fps" }, 1091500, null), new JsonSerializerOptions(JsonSerializerDefaults.Web))))
		{
			JsonElement root = view.RootElement, game = root.GetProperty("game");
			Check(root.GetProperty("hdr").GetProperty("supported").GetBoolean() && root.GetProperty("hdr").GetProperty("on").GetBoolean()
				&& root.GetProperty("overlay").GetProperty("level").GetString() == "fps" && root.GetProperty("overlay").GetProperty("levels").GetArrayLength() == 4,
				"quick view: hdr {supported, on}, overlay {supported, levels, level}");
			Check(game.GetProperty("appId").GetUInt32() == 1091500 && game.GetProperty("name").GetString() == "Cyberpunk 2077"
				&& game.GetProperty("supported").GetProperty("hdr").GetBoolean() && !game.GetProperty("supported").GetProperty("frameLimit").GetBoolean()
				&& game.GetProperty("profile").GetProperty("enabled").GetBoolean() && game.GetProperty("profile").GetProperty("frameLimit").GetInt32() == 60,
				"quick view: game {appId, name, supported, profile} (frame limit, Anti-Lag and Lossless come from the plugin)");
		}
		using (JsonDocument idle = JsonDocument.Parse(JsonSerializer.Serialize(QuickSettingsPolicy.View(false, true, state, 0, null), new JsonSerializerOptions(JsonSerializerDefaults.Web))))
		{
			JsonElement game = idle.RootElement.GetProperty("game");
			Check(game.GetProperty("appId").ValueKind == JsonValueKind.Null && game.GetProperty("name").ValueKind == JsonValueKind.Null && !game.GetProperty("supported").GetProperty("hdr").GetBoolean()
				&& game.GetProperty("profile").GetProperty("frameLimit").ValueKind == JsonValueKind.Null && !idle.RootElement.GetProperty("hdr").GetProperty("on").GetBoolean(),
				"quick view: no game: nulls; a display without HDR is never 'on'");
		}

		// ---------- per-game HDR ----------
		(bool? set, QuickHdrApplied? applied) = QuickHdrPolicy.Step(state, 1091500, true, false);
		Check(set == true && applied == new QuickHdrApplied(1091500, false, true), "hdr: the game starts with its profile: HDR on, remembered");
		state = state with { Applied = applied };
		Check(QuickHdrPolicy.Step(state, 1091500, true, true) == (null, applied), "hdr: while it runs nothing changes");
		Check(QuickHdrPolicy.Step(state, 0, true, true) == (false, null), "hdr: the game ends: HDR back off");
		Check(QuickHdrPolicy.Step(state, 0, true, false) == (null, null), "hdr: already off (the user turned it off): nothing to put back");
		QuickSettingsState released = QuickHdrPolicy.UserChanged(state, 1091500, true);
		Check(QuickHdrPolicy.Step(released, 1091500, true, false) == (null, released.Applied) && QuickHdrPolicy.Step(released, 0, true, true) == (null, null),
			"hdr: switched by hand during the game: not set again, not put back");
		var wasOn = QuickHdrPolicy.Step(state with { Applied = null }, 1091500, true, true);
		Check(wasOn.Set is null && wasOn.Applied == new QuickHdrApplied(1091500, true, null) && QuickHdrPolicy.Step(state with { Applied = wasOn.Applied }, 0, true, true).Set is null,
			"hdr: HDR already on at start: left on afterwards");
		Check(QuickHdrPolicy.Step(state with { Applied = null }, 1091500, false, false) == (null, null), "hdr: a display without HDR is never touched");
		Check(QuickHdrPolicy.Step(state with { Applied = null }, 4000, true, false) == (null, null), "hdr: a game without a profile is never touched");
		var other = QuickSettingsPolicy.Update(state, QuickSettingsPolicy.ParseGame(Body(("appId", "4000"), ("enabled", "true"), ("hdr", "true"))).Request!, "Other");
		Check(QuickHdrPolicy.Step(other, 4000, true, true) == (true, new QuickHdrApplied(4000, false, true)),
			"hdr: straight to another HDR game: HDR stays on, and goes back off after that game (it was off before both)");
		var disabled = QuickSettingsPolicy.Update(state with { Applied = null }, QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("enabled", "false"))).Request!, null);
		Check(QuickHdrPolicy.Step(disabled, 1091500, true, false) == (null, null), "hdr: a profile that is off does nothing");
	}
}
