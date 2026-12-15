using System.Text.Json;
using GamingMode.Services;

// Eternal Core 3.5.7 (docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): the agent's HDR state for the plugin's HDR
// palette (HdrDisplayState.cs: the SDR white level in nits, the revision and the long poll, the answer) and the UI Tour's
// colour probes (the query, the median over a capture's pixels).
static class Core3507HdrTests
{
	internal static void Run(Action<bool, string> Check)
	{
		// ---------- the SDR white level ----------
		Check(HdrDisplayPolicy.SdrWhiteNits(1000) == 80 && HdrDisplayPolicy.SdrWhiteNits(3000) == 240 && HdrDisplayPolicy.SdrWhiteNits(6000) == 480,
			"white: thousandths of 80 nits (slider 0 = 80, 40 = 240, 100 = 480 nits)");
		Check(HdrDisplayPolicy.SdrWhiteNits(2538) == 203.0, "white: 2538 is BT.2408's 203 nits");
		Check(HdrDisplayPolicy.SdrWhiteNits(null) is null && HdrDisplayPolicy.SdrWhiteNits(0) is null && HdrDisplayPolicy.SdrWhiteNits(999) is null && HdrDisplayPolicy.SdrWhiteNits(20000) is null,
			"white: missing or impossible levels are unknown, never guessed");
		Check(HdrDisplayPolicy.SdrBrightness(1000) == 0 && HdrDisplayPolicy.SdrBrightness(3000) == 40 && HdrDisplayPolicy.SdrBrightness(6000) == 100 && HdrDisplayPolicy.SdrBrightness(3025) == 41,
			"white: the Settings slider's position, as ConsoleGuards reads it");

		// ---------- the state box: revisions only on a change ----------
		var box = new HdrDisplayStateBox();
		DateTimeOffset at = new(2026, 12, 14, 22, 0, 0, TimeSpan.FromHours(-5));
		Check(box.Current is null, "box: nothing before the first reading");
		Check(box.Publish(new HdrDisplayReading(true, true, 3000, "primary", 3840, 2160), at) && box.Current!.Revision == 1, "box: the first reading is revision 1");
		Check(!box.Publish(new HdrDisplayReading(true, true, 3000, "primary", 3840, 2160), at.AddSeconds(2)) && box.Current!.Revision == 1, "box: the same reading is no change");
		Check(box.Publish(new HdrDisplayReading(true, true, 2000, "primary", 3840, 2160), at) && box.Current!.Revision == 2 && box.Current.SdrWhiteLevel == 2000,
			"box: the SDR brightness slider moving is a change");
		Check(box.Publish(new HdrDisplayReading(true, false, 2000, "primary", 3840, 2160), at) && box.Current!.Revision == 3 && box.Current.SdrWhiteLevel is null,
			"box: HDR off is a change and drops the white level");
		Check(!box.Publish(new HdrDisplayReading(true, false, 4000, "primary", 3840, 2160), at), "box: with HDR off the white level is not a change");
		Check(box.Publish(new HdrDisplayReading(true, false, null, "primary", 1920, 1080), at) && box.Current!.Revision == 4, "box: a mode change is a change (the display changed)");

		// ---------- the long poll ----------
		Check(HdrDisplayPolicy.ParseWait(null, null) == (-1, 0) && HdrDisplayPolicy.ParseWait("4", "25000") == (4, 25000) && HdrDisplayPolicy.ParseWait("x", "99999") == (-1, 30000)
			&& HdrDisplayPolicy.ParseWait("-3", "-5") == (-1, 0), "poll: since and wait parsed and bounded");
		HdrDisplayState? now = box.WaitAsync(-1, TimeSpan.FromSeconds(5), CancellationToken.None).GetAwaiter().GetResult();
		Check(now?.Revision == 4, "poll: no revision answers at once");
		Check(box.WaitAsync(3, TimeSpan.FromSeconds(5), CancellationToken.None).GetAwaiter().GetResult()?.Revision == 4, "poll: an old revision answers at once");
		var watch = System.Diagnostics.Stopwatch.StartNew();
		Check(box.WaitAsync(4, TimeSpan.FromMilliseconds(80), CancellationToken.None).GetAwaiter().GetResult()?.Revision == 4 && watch.ElapsedMilliseconds >= 60,
			"poll: the current revision waits, then answers the same state");
		Task<HdrDisplayState?> pending = box.WaitAsync(4, TimeSpan.FromSeconds(10), CancellationToken.None);
		Check(!pending.IsCompleted, "poll: waiting for the next change");
		box.Publish(new HdrDisplayReading(true, true, 2538, "primary", 3840, 2160), at);
		Check(pending.Wait(2000) && pending.Result?.Revision == 5 && pending.Result.On, "poll: HDR toggled on wakes the waiting poll with the new state");
		var cancel = new CancellationTokenSource();
		Task<HdrDisplayState?> cancelled = box.WaitAsync(5, TimeSpan.FromSeconds(10), cancel.Token);
		cancel.Cancel();
		bool threw = false;
		try { cancelled.Wait(2000); } catch (AggregateException) { threw = true; }
		Check(threw || cancelled.Result?.Revision == 5, "poll: a closed request stops waiting");

		// ---------- the answer ----------
		string json = JsonSerializer.Serialize(HdrDisplayPolicy.View(box.Current!));
		using (JsonDocument view = JsonDocument.Parse(json))
		{
			JsonElement root = view.RootElement;
			Check(root.GetProperty("ok").GetBoolean() && root.GetProperty("on").GetBoolean() && root.GetProperty("supported").GetBoolean(), "view: ok, supported, on");
			Check(root.GetProperty("sdrWhiteLevel").GetInt32() == 2538 && root.GetProperty("sdrWhiteNits").GetDouble() == 203.0 && root.GetProperty("sdrBrightness").GetInt32() == 31,
				"view: the white level raw, in nits and as the slider");
			Check(root.GetProperty("revision").GetInt64() == 5 && root.GetProperty("width").GetInt32() == 3840, "view: revision and size");
		}
		box.Publish(new HdrDisplayReading(true, false, null, "primary", 3840, 2160), at);
		using (JsonDocument off = JsonDocument.Parse(JsonSerializer.Serialize(HdrDisplayPolicy.View(box.Current!))))
			Check(!off.RootElement.GetProperty("on").GetBoolean() && off.RootElement.GetProperty("sdrWhiteNits").ValueKind == JsonValueKind.Null, "view: HDR off reports no white level");
		Check(HdrDisplayPolicy.Describe(new HdrDisplayState(1, true, true, 3000, @"\\.\DISPLAY1", 3840, 2160, at)) == @"HDR display: on, SDR white 240 nits (slider 40), \\.\DISPLAY1 3840x2160.",
			"log: the HDR line names the white level");
		Check(HdrDisplayPolicy.Describe(new HdrDisplayState(1, true, false, null, "", 0, 0, at)) == "HDR display: off on the primary display.", "log: off");

		// ---------- the tour's colour probes ----------
		var probes = ScreenColourProbe.Parse("play:100,200,60,8|rom-play:5,6,7,8|bad|x:1,2,0,4|play:1,1,1,1|Swatch:1,1,1,1|swatch:10,10,4000,4");
		Check(probes.Count == 2 && probes[0] == new ColourProbeRect("play", 100, 200, 60, 8) && probes[1].Id == "rom-play",
			"probes: parsed; bad, empty, duplicate, upper-case and oversized ones dropped");
		Check(ScreenColourProbe.Parse(null).Count == 0 && ScreenColourProbe.Parse(new string('a', 700)).Count == 0, "probes: none or an over-long query");
		// A 20 x 10 BGRx picture: crimson (224,49,74) with a white letter in it and a black edge.
		int width = 20, height = 10, stride = width * 4;
		var pixels = new byte[stride * height];
		void Paint(int x, int y, byte r, byte g, byte b) { int at2 = y * stride + x * 4; pixels[at2] = b; pixels[at2 + 1] = g; pixels[at2 + 2] = r; pixels[at2 + 3] = 255; }
		for (int y = 0; y < height; y++) for (int x = 0; x < width; x++) Paint(x, y, 224, 49, 74);
		for (int y = 3; y < 6; y++) Paint(10, y, 255, 255, 255);
		for (int y = 0; y < height; y++) Paint(0, y, 0, 0, 0);
		ColourProbeSample? sample = ScreenColourProbe.Sample(pixels, width, height, stride, new ColourProbeRect("play", 0, 0, 20, 10));
		Check(sample is { R: 224, G: 49, B: 74, Pixels: 200 }, $"probes: the median ignores the letter and the edge ({sample})");
		Check(ScreenColourProbe.Sample(pixels, width, height, stride, new ColourProbeRect("play", 15, 8, 50, 50)) is { Pixels: 10 }, "probes: a rectangle is clipped to the picture");
		Check(ScreenColourProbe.Sample(pixels, width, height, stride, new ColourProbeRect("play", 30, 30, 5, 5)) is null, "probes: a rectangle off the picture is not measured");
		Check(ScreenColourProbe.SampleAll(pixels, width, height, stride, probes) is [{ Id: "rom-play", Pixels: 28 }], "probes: only those inside the picture are answered");
	}
}
