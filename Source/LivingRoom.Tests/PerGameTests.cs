using System.Text.Json;
using GamingMode.Services;
using Playhub.Shared;
using static Fixtures;

// 1. Settings per game: the requests, the stored profile, the answer, and the apply / put-back steps.
static class PerGameTests
{
	internal static void Run(Action<bool, string> Check)
	{
		// ---------- requests ----------
		var request = QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("display", "4k60"), ("audioOutput", Headset), ("audioOutputName", "Headset"), ("volume", "40"), ("hdrMode", "off"))).Request;
		Check(request is { DisplayGiven: true, Display: "4k60", AudioGiven: true, AudioOutput: Headset, AudioOutputName: "Headset", VolumeGiven: true, Volume: 40, Hdr: false, HdrOff: true },
			"request: display, sound output, volume and HDR off read");
		Check(QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("display", "8k240"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("volume", "101"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("volume", "-1"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("audioOutput", "bad id\n"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("hdrMode", "auto"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("hdrMode", "on"), ("hdr", "true"))).Error == "bad-request"
			&& QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("resolution", "4k"))).Error == "bad-request",
			"request: unknown modes, volumes outside 0-100, odd endpoint ids, HDR modes and fields refused");
		Check(QuickSettingsPolicy.ParseGame(Body(("appId", "5"), ("display", ""), ("audioOutput", null), ("volume", null))).Request is { DisplayGiven: true, Display: null, AudioGiven: true, AudioOutput: null, VolumeGiven: true, Volume: null },
			"request: empty or null clears");

		// ---------- the profile ----------
		var state = With(new QuickSettingsState(), 1091500, ("display", "4k60"), ("audioOutput", Headset), ("audioOutputName", "Headset"), ("volume", "40"), ("hdrMode", "off"), ("frameLimit", "60"));
		QuickGameProfile profile = QuickSettingsPolicy.Profile(state, 1091500);
		Check(profile is { Enabled: true, Display: "4k60", AudioOutput: Headset, AudioOutputName: "Headset", Volume: 40, Hdr: false, HdrOff: true, FrameLimit: 60 }, "profile: every setting kept");
		var changed = With(state, 1091500, ("volume", "55"));
		Check(QuickSettingsPolicy.Profile(changed, 1091500) is { Display: "4k60", AudioOutput: Headset, Volume: 55, HdrOff: true }, "profile: one change keeps the rest");
		var on = With(state, 1091500, ("hdr", "true"));
		Check(QuickSettingsPolicy.Profile(on, 1091500) is { Hdr: true, HdrOff: false }, "profile: hdr true clears HDR off (one of the two)");
		var cleared = With(state, 1091500, ("audioOutput", null));
		Check(QuickSettingsPolicy.Profile(cleared, 1091500) is { AudioOutput: null, AudioOutputName: null }, "profile: clearing the output clears its name");
		var empty = QuickSettingsPolicy.Update(new QuickSettingsState(), QuickSettingsPolicy.ParseGame(Body(("appId", "9"), ("display", "4k60"))).Request!, null);
		empty = QuickSettingsPolicy.Update(empty, QuickSettingsPolicy.ParseGame(Body(("appId", "9"), ("display", null))).Request!, null);
		Check(empty.Games.Count == 0, "profile: a profile that asks nothing is forgotten");

		string folder = Path.Combine(Path.GetTempPath(), "core-living-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, QuickSettingsPolicy.FileName);
			var applied = new LivingApplied { AppId = 1091500, At = Now, DisplayBefore = K120, DisplaySet = K60, AudioBefore = Tv, AudioSet = Headset, VolumeDevice = Headset, VolumeBefore = 70, VolumeSet = 40 };
			QuickSettingsPolicy.Save(path, state with { Living = applied, Sleep = new LivingSleep(1091500, "Cyberpunk 2077", Now) });
			QuickSettingsState loaded = QuickSettingsPolicy.Load(path);
			Check(QuickSettingsPolicy.Profile(loaded, 1091500) == profile && loaded.Living == applied && loaded.Sleep == new LivingSleep(1091500, "Cyberpunk 2077", Now),
				"file: profiles, what to put back and the sleep note survive an agent restart (quick-settings.json)");
			File.WriteAllText(path, "{\"games\":{\"7\":{\"enabled\":true,\"display\":\"8k\",\"volume\":400,\"audioOutput\":\"x\\ny\",\"hdr\":true,\"hdrOff\":true}},"
				+ "\"living\":{\"appId\":7,\"displaySet\":{\"width\":3840,\"height\":2160,\"refreshHz\":60}},\"sleep\":{\"appId\":0}}");
			loaded = QuickSettingsPolicy.Load(path);
			Check(loaded.Games["7"] is { Display: null, Volume: null, AudioOutput: null, Hdr: true, HdrOff: false } && loaded.Living is { DisplaySet: null, Pending: false } && loaded.Sleep is null,
				"file: a bad file is cleaned (unknown modes, volumes, ids; half a put-back record; a sleep without a game)");
		}
		finally { Directory.Delete(folder, true); }
		Check(CoreDataBackup.Include("appdata-gamingmode", QuickSettingsPolicy.FileName), "backup: quick-settings.json (the per-game settings) is in Core's data the console backup copies");

		// ---------- the answer ----------
		var options = new LivingOptions(QuickDisplayPolicy.Offered(C9), new[] { new LivingOutput(Tv, "LG TV"), new LivingOutput(Headset, "Headset") });
		using (JsonDocument view = JsonDocument.Parse(JsonSerializer.Serialize(QuickSettingsPolicy.View(true, true, state, 1091500, "Cyberpunk 2077", options, running: false), new JsonSerializerOptions(JsonSerializerDefaults.Web))))
		{
			JsonElement viewGame = view.RootElement.GetProperty("game");
			Check(!viewGame.GetProperty("running").GetBoolean() && viewGame.GetProperty("supported").GetProperty("display").GetBoolean() && viewGame.GetProperty("supported").GetProperty("audio").GetBoolean()
				&& viewGame.GetProperty("profile").GetProperty("hdrMode").GetString() == "off" && viewGame.GetProperty("profile").GetProperty("display").GetString() == "4k60"
				&& viewGame.GetProperty("profile").GetProperty("volume").GetInt32() == 40 && viewGame.GetProperty("profile").GetProperty("audioOutputName").GetString() == "Headset"
				&& viewGame.GetProperty("options").GetProperty("displayModes").GetArrayLength() == 4 && viewGame.GetProperty("options").GetProperty("outputs")[1].GetProperty("name").GetString() == "Headset",
				"view: a selected game (not running): supported, profile with hdrMode/display/output/volume, the options to pick from");
		}
		using (JsonDocument old = JsonDocument.Parse(JsonSerializer.Serialize(QuickSettingsPolicy.View(true, false, state, 1091500, null), new JsonSerializerOptions(JsonSerializerDefaults.Web))))
			Check(!old.RootElement.GetProperty("game").GetProperty("supported").GetProperty("display").GetBoolean() && old.RootElement.GetProperty("game").GetProperty("running").GetBoolean(),
				"view: without options (3.4.8's callers) display and audio answer unsupported");

		// ---------- the steps ----------
		var game = With(new QuickSettingsState(), 1091500, ("display", "4k60"), ("audioOutput", Headset), ("volume", "40"));
		(LivingActions start, LivingApplied? record) = LivingRoomPolicy.Step(game, 1091500, Seen(K120, Tv), false, Now);
		Check(start.Display == new LivingMode(3840, 2160, 60) && start.Audio == Headset && start.Volume == new LivingVolume(Headset, 40), "start: display mode, sound output and its volume set");
		Check(record is { AppId: 1091500, DisplayBefore: var before, DisplaySet: var set, AudioBefore: Tv, AudioSet: Headset, VolumeDevice: Headset, VolumeBefore: 70, VolumeSet: 40 } && before == K120 && set == new LivingMode(3840, 2160, 60),
			"start: each remembered with the value from before (the volume is the headset's own)");
		game = game with { Living = record };
		Check(LivingRoomPolicy.Step(game, 1091500, Seen(new LivingMode(3840, 2160, 60), Headset, headsetVolume: 40), false, Now) == (LivingActions.Nothing, record), "running: nothing more happens");
		Check(!LivingRoomPolicy.NeedsLook(game, 1091500, false) && LivingRoomPolicy.NeedsLook(game, 1091500, true) && LivingRoomPolicy.NeedsLook(game, 0, false), "running: Windows is read only on a change or a wake");
		(LivingActions end, LivingApplied? after) = LivingRoomPolicy.Step(game, 0, Seen(new LivingMode(3840, 2160, 60), Headset, headsetVolume: 40), false, Now);
		Check(end.Display == K120 && end.Audio == Tv && end.RestoreVolume == new LivingVolume(Headset, 70) && end.Volume is null && after is null, "end: everything put back, the record goes");
		(LivingActions byHand, _) = LivingRoomPolicy.Step(game, 0, Seen(P1440, Tv, headsetVolume: 25), false, Now);
		Check(byHand == LivingActions.Nothing, "end: what the user changed by hand during the game stays as the user left it");
		(LivingActions crash, LivingApplied? crashLeft) = LivingRoomPolicy.Step(game, 0, Seen(null, Headset, headsetVolume: 40), false, Now);
		Check(crash.Display is null && crash.Audio == Tv && crashLeft is { DisplaySet: not null, AudioSet: null, Tries: 1 },
			"crash or agent restart, the display not readable yet (TV off): the sound goes back now, the display waits");
		var waiting = game with { Living = crashLeft };
		Check(LivingRoomPolicy.Step(waiting, 0, Seen(new LivingMode(3840, 2160, 60), Tv), false, Now) == (new LivingActions(K120, null, null), null), "crash: the display goes back once it can be read");
		Check(LivingRoomPolicy.Step(game with { Living = crashLeft! with { Tries = LivingRoomPolicy.MaxTries } }, 0, Seen(null, Tv), false, Now).Applied is null, "crash: a display unreadable for five minutes is given up");
		(LivingActions wake, LivingApplied? kept) = LivingRoomPolicy.Step(game, 1091500, Seen(K120, Tv, headsetVolume: 40), true, Now);
		Check(wake == new LivingActions(new LivingMode(3840, 2160, 60), Headset, null) && kept == record, "wake: what Windows or the TV changed during the sleep is set again, the record kept");
		var second = With(game, 4000, ("volume", "20"));
		(LivingActions swap, LivingApplied? next) = LivingRoomPolicy.Step(second, 4000, Seen(new LivingMode(3840, 2160, 60), Headset, headsetVolume: 40), false, Now);
		Check(swap.Display == K120 && swap.Audio == Tv && next is { AppId: 4000, VolumeDevice: Tv, VolumeBefore: 30, VolumeSet: 20 } && swap.RestoreVolume == new LivingVolume(Headset, 70) && swap.Volume == new LivingVolume(Tv, 20),
			"straight to another game: the first one's settings go back, the second's apply (its volume on the output in use after the put-back)");
		var same = With(new QuickSettingsState(), 1091500, ("display", "4k120"), ("audioOutput", Tv), ("volume", "30"));
		(LivingActions none, LivingApplied? marked) = LivingRoomPolicy.Step(same, 1091500, Seen(K120, Tv), false, Now);
		Check(none == LivingActions.Nothing && marked is { AppId: 1091500, Pending: false }, "start: settings already as asked: nothing set, nothing to put back");
		var off = QuickSettingsPolicy.Update(game with { Living = null }, QuickSettingsPolicy.ParseGame(Body(("appId", "1091500"), ("enabled", "false"))).Request!, null);
		Check(LivingRoomPolicy.Step(off, 1091500, Seen(K120, Tv), false, Now) == (LivingActions.Nothing, null) && !LivingRoomPolicy.NeedsLook(off, 1091500, false), "a profile that is off does nothing");
		var gone = With(new QuickSettingsState(), 1091500, ("audioOutput", Headset));
		Check(LivingRoomPolicy.Step(gone, 1091500, new LivingObserved(K120, C9, Tv, new[] { Tv }, new Dictionary<string, int> { [Tv] = 30 }), false, Now).Actions == LivingActions.Nothing,
			"start: a sound output that is not connected is not chosen");
		Check(LivingRoomPolicy.Step(With(new QuickSettingsState(), 1, ("display", "1440p120")), 1, new LivingObserved(K120, new[] { (3840, 2160, 120) }, Tv, new[] { Tv }, new Dictionary<string, int> { [Tv] = 30 }), false, Now).Actions.Display is null,
			"start: a mode the display does not offer is not set");
		Check(LivingRoomPolicy.Describe(start) == "sound output, volume 40%, display 3840x2160 at 60 Hz", "log: one plain line");

		// ---------- HDR on or off for the game (QuickHdrPolicy) ----------
		var hdrOff = With(new QuickSettingsState(), 1091500, ("hdrMode", "off"));
		(bool? hdrSet, QuickHdrApplied? hdrApplied) = QuickHdrPolicy.Step(hdrOff, 1091500, true, true);
		Check(hdrSet == false && hdrApplied == new QuickHdrApplied(1091500, true, false), "hdr off for a game: HDR off at start, remembered on");
		Check(QuickHdrPolicy.Step(hdrOff with { Applied = hdrApplied }, 0, true, false) == (true, null), "hdr off for a game: back on when it ends");
		Check(QuickHdrPolicy.Step(hdrOff with { Applied = null }, 1091500, true, false) == (null, new QuickHdrApplied(1091500, false, null)), "hdr off for a game: already off, nothing to put back");
		Check(QuickHdrPolicy.Reapply(hdrOff with { Applied = hdrApplied }, 1091500, true, true) == false && QuickHdrPolicy.Reapply(hdrOff with { Applied = hdrApplied! with { Released = true } }, 1091500, true, true) is null,
			"hdr on wake: set again, unless switched by hand during the game");
		Check(QuickHdrPolicy.Wanted(new QuickGameProfile { Enabled = true }) is null, "hdr keep: a profile without HDR never touches it");
	}
}
