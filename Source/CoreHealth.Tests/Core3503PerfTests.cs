using GamingMode.Services;

// Eternal Core 3.5.3 (docs/eternal/CORE-UI.md "3.5.3 Core performance overlay"): Core's own performance overlay, the
// pure half (LivePerformanceCoreLook.cs): levels and corners as the contract and the HUD carry them, the rows each level
// shows, the formatting, the size at a 4K TV's DPI, the corner placement, and the Quick Access contract's new fields.
static class Core3503PerfTests
{
	internal static void Run(Action<bool, string> Check)
	{
		// ---------- levels and corners ----------
		Check(LivePerformanceCoreLook.Detail(CoreOverlayLevel.Fps) == 1 && LivePerformanceCoreLook.Detail(CoreOverlayLevel.Compact) == 3
			&& LivePerformanceCoreLook.Detail(CoreOverlayLevel.Full) == 4 && LivePerformanceCoreLook.Detail(CoreOverlayLevel.Off) == 0, "perf: levels map to HUD detail 1/3/4");
		Check(LivePerformanceCoreLook.LevelOf(false, 4) == CoreOverlayLevel.Off && LivePerformanceCoreLook.LevelOf(true, 1) == CoreOverlayLevel.Fps
			&& LivePerformanceCoreLook.LevelOf(true, 2) == CoreOverlayLevel.Compact && LivePerformanceCoreLook.LevelOf(true, 4) == CoreOverlayLevel.Full, "perf: HUD detail reads back as a level");
		Check(LivePerformanceCoreLook.ParseLevel("compact") == CoreOverlayLevel.Compact && LivePerformanceCoreLook.ParseLevel("huge") is null
			&& LivePerformanceCoreLook.Name(CoreOverlayLevel.Full) == "full", "perf: level names");
		foreach (CoreOverlayCorner corner in Enum.GetValues<CoreOverlayCorner>())
			Check(LivePerformanceCoreLook.CornerOf(LivePerformanceCoreLook.CornerNumber(corner)) == corner
				&& LivePerformanceCoreLook.ParseCorner(LivePerformanceCoreLook.Name(corner)) == corner, $"perf: corner {corner} round trip");
		Check(LivePerformanceCoreLook.CornerOf(2) == CoreOverlayCorner.TopLeft && LivePerformanceCoreLook.CornerOf(5) == CoreOverlayCorner.BottomLeft, "perf: old centre places fall to the left corner");

		// ---------- formatting ----------
		Check(LivePerformanceCoreLook.Fps(143.6) == "144" && LivePerformanceCoreLook.Fps(7.25) == "7.3" && LivePerformanceCoreLook.Fps(null) == "—" && LivePerformanceCoreLook.Fps(double.NaN) == "—", "perf: fps");
		Check(LivePerformanceCoreLook.FrameTime(16.666) == "16.7 ms" && LivePerformanceCoreLook.FrameTime(0) == "— ms", "perf: frame time");
		Check(LivePerformanceCoreLook.Percent(41.6) == "42%" && LivePerformanceCoreLook.Percent(120) == "—", "perf: percent");
		Check(LivePerformanceCoreLook.Temperature(67.4) == "67°C" && LivePerformanceCoreLook.Temperature(0) == "—" && LivePerformanceCoreLook.Temperature(150) == "—", "perf: temperature");
		Check(LivePerformanceCoreLook.Clock(4850) == "4.85 GHz" && LivePerformanceCoreLook.Clock(20) == "—", "perf: clock");
		Check(LivePerformanceCoreLook.Power(254.4) == "254 W" && LivePerformanceCoreLook.Power(-1) == "—", "perf: power");
		const long gb = 1024L * 1024 * 1024;
		Check(LivePerformanceCoreLook.Memory(5 * gb + gb / 5, 16 * gb) == "5.2 / 16 GB" && LivePerformanceCoreLook.Memory(gb, 8 * gb) == "1.0 / 8.0 GB"
			&& LivePerformanceCoreLook.Memory(9 * gb, 8 * gb) == "—", "perf: memory");
		Check(LivePerformanceCoreLook.EffectiveClock(3800, 127.5) is double mhz && Math.Abs(mhz - 4845) < 0.01
			&& LivePerformanceCoreLook.EffectiveClock(null, 100) is null && LivePerformanceCoreLook.EffectiveClock(3800, 0) is null, "perf: CPU effective clock from PDH");

		// ---------- sensors and rows ----------
		var rich = new CoreOverlayReading(Fps: 120, FrameTimeMs: 8.3, CpuPercent: 35, GpuPercent: 97, CpuClockMhz: 4800, GpuClockMhz: 2970,
			GpuTemperatureC: 64, GpuHotspotC: 82, VideoMemoryBytes: 9 * gb, TotalVideoMemoryBytes: 16 * gb, UsedMemoryBytes: 14 * gb, TotalMemoryBytes: 32 * gb, GpuPowerW: 288);
		var sensors = LivePerformanceCoreLook.Sensors(rich);
		Check(sensors.SequenceEqual(new[] { "fps", "frametime", "cpu", "gpu", "cpu-clock", "gpu-clock", "gpu-temp", "gpu-hotspot", "vram", "ram", "gpu-power" }), "perf: sensors present, in order (no CPU temperature or CPU power source)");
		var seen = new HashSet<string>(sensors);
		Check(LivePerformanceCoreLook.Rows(CoreOverlayLevel.Fps, rich, seen).Count == 0, "perf: FPS level has no rows");
		var compact = LivePerformanceCoreLook.Rows(CoreOverlayLevel.Compact, rich, seen);
		Check(compact.Select(r => r.Key).SequenceEqual(new[] { "cpu", "gpu" }) && compact[0] is { Value: "35%", Detail: "" } && compact[1] is { Value: "97%", Detail: "64°C" }, "perf: compact is CPU % and GPU % with temps when available");
		var full = LivePerformanceCoreLook.Rows(CoreOverlayLevel.Full, rich, seen);
		Check(full.Select(r => r.Key).SequenceEqual(new[] { "cpu", "gpu", "vram", "ram", "power" }), "perf: full adds VRAM, RAM, power");
		Check(full[0].Detail == "4.80 GHz" && full[1].Detail == "2.97 GHz  64°C  hot 82°C" && full[2].Value == "9.0 / 16 GB" && full[4] is { Label: "GPU W", Value: "288 W" }, "perf: full rows carry clocks, temps, memory, power");
		var quiet = new CoreOverlayReading(Fps: 60);
		var quietRows = LivePerformanceCoreLook.Rows(CoreOverlayLevel.Full, quiet, seen);
		Check(quietRows.Count == 5 && quietRows[2].Value == "—" && quietRows[0].Value == "—", "perf: a sensor seen earlier and quiet now shows a dash (no jumping layout)");
		Check(LivePerformanceCoreLook.Rows(CoreOverlayLevel.Full, quiet, new HashSet<string> { "fps" }).Count == 0, "perf: sensors never seen leave their rows out");

		// ---------- layout, scale and placement ----------
		var fpsLayout = LivePerformanceCoreLook.Layout(CoreOverlayLevel.Fps, 0);
		var fullLayout = LivePerformanceCoreLook.Layout(CoreOverlayLevel.Full, 5);
		Check(fpsLayout.Graph is null && fpsLayout.Rows.Count == 0 && fpsLayout.Width == 136 && fpsLayout.Height == 68, "perf: FPS panel 136 x 68");
		Check(fullLayout.Graph is { Height: 44 } && fullLayout.Rows.Count == 5 && fullLayout.Rows[^1].Y + fullLayout.Rows[^1].Height + LivePerformanceCoreLook.Padding == fullLayout.Height, "perf: full panel holds the graph and every row");
		Check(LivePerformanceCoreLook.Layout(CoreOverlayLevel.Compact, 2).Graph is null, "perf: compact has no graph");
		Check(LivePerformanceCoreLook.Scale(288, 2160) == 3 && LivePerformanceCoreLook.Scale(96, 2160) == 2 && LivePerformanceCoreLook.Scale(96, 1080) == 1
			&& LivePerformanceCoreLook.Scale(double.NaN, 720) == 1, "perf: scale is the DPI, never below a 1080p-equivalent of the game window");
		var tl = LivePerformanceCoreLook.Place(0, 0, 3840, 2160, fullLayout.Width, fullLayout.Height, 3, CoreOverlayCorner.TopLeft);
		var br = LivePerformanceCoreLook.Place(0, 0, 3840, 2160, fullLayout.Width, fullLayout.Height, 3, CoreOverlayCorner.BottomRight);
		Check(tl.Left == 72 && tl.Top == 72 && tl.Width == 900, "perf: top left at 4K (300 %): 72 px margin, 900 px wide");
		Check(br.Left + br.Width == 3840 - 72 && br.Top + br.Height == 2160 - 72, "perf: bottom right");
		var tr = LivePerformanceCoreLook.Place(100, 50, 1920, 1080, fpsLayout.Width, fpsLayout.Height, 1, CoreOverlayCorner.TopRight);
		var bl = LivePerformanceCoreLook.Place(100, 50, 1920, 1080, fpsLayout.Width, fpsLayout.Height, 1, CoreOverlayCorner.BottomLeft);
		Check(tr == (100 + 1920 - 136 - 24, 74, 136, 68) && bl == (124, 50 + 1080 - 68 - 24, 136, 68), "perf: top right and bottom left inside a moved window");
		var tiny = LivePerformanceCoreLook.Place(0, 0, 100, 40, fullLayout.Width, fullLayout.Height, 1, CoreOverlayCorner.TopLeft);
		Check(tiny.Width == 100 && tiny.Height == 40 && tiny.Left == 0, "perf: never larger than the game window");
		Check(LivePerformanceCoreLook.GraphCeiling(new[] { 8.0, 9.0 }) == 20 && Math.Abs(LivePerformanceCoreLook.GraphCeiling(new[] { 40.0 }) - 46) < 1e-9, "perf: graph ceiling");
		Check(LivePerformanceCoreLook.Describe(CoreOverlayLevel.Full, (72, 72, 900, 600), new[] { "fps", "cpu" }) == "full|72,72,900x600|fps,cpu"
			&& LivePerformanceCoreLook.Describe(CoreOverlayLevel.Fps, null, Array.Empty<string>()) == "fps|none|none", "perf: diagnostics line");

		// ---------- look ----------
		Check(LivePerformanceCoreLook.Panel == (240, 11, 13, 18) && LivePerformanceCoreLook.Hairline == (31, 255, 255, 255)
			&& LivePerformanceCoreLook.Accent == (255, 0xE0, 0x31, 0x4A) && LivePerformanceCoreLook.Radius == 12 && LivePerformanceCoreLook.Border == 1, "perf: Core's panel, hairline, crimson, 12 px corners");

		// ---------- Quick Access contract (QuickSettings.cs) ----------
		Dictionary<string, string?> Body(params (string Key, string? Value)[] items) => items.ToDictionary(item => item.Key, item => item.Value);
		var set = QuickSettingsPolicy.ParseSet(Body(("overlay", "full"), ("overlayCorner", "bottom-right"), ("overlaySource", "steam")));
		Check(set.Request is { Overlay: "full", OverlayCorner: "bottom-right", OverlaySource: "steam" }, "perf: corner and source read");
		Check(QuickSettingsPolicy.ParseSet(Body(("overlayCorner", "middle"))).Error == "bad-request" && QuickSettingsPolicy.ParseSet(Body(("overlaySource", "amd"))).Error == "bad-request", "perf: unknown corner or source refused");
		var state = new QuickSettingsState();
		Check(state.OverlayCorner == "top-left" && state.OverlaySource == "core", "perf: defaults top left, Core's overlay");
		state = QuickSettingsPolicy.Apply(state, set.Request!);
		Check(state is { Overlay: "full", OverlayCorner: "bottom-right", OverlaySource: "steam" }, "perf: applied");
		Check(QuickSettingsPolicy.Apply(state, QuickSettingsPolicy.ParseSet(Body(("hdr", "true"))).Request!) == state, "perf: a request without them keeps them");
		Check(QuickSettingsPolicy.Clean(state with { OverlayCorner = "x", OverlaySource = "y" }) is { OverlayCorner: "top-left", OverlaySource: "core" }, "perf: bad stored values fall back");
		string json = System.Text.Json.JsonSerializer.Serialize(QuickSettingsPolicy.View(false, false, state, 0, null));
		Check(json.Contains("\"corner\":\"bottom-right\"") && json.Contains("\"source\":\"steam\"") && json.Contains("\"corners\":[\"top-left\",\"top-right\",\"bottom-left\",\"bottom-right\"]")
			&& json.Contains("\"sources\":[\"core\",\"steam\"]"), "perf: the answer carries corner and source");
		string folder = Path.Combine(Path.GetTempPath(), "core-perf-" + Guid.NewGuid().ToString("N"));
		Directory.CreateDirectory(folder);
		try
		{
			string path = Path.Combine(folder, QuickSettingsPolicy.FileName);
			File.WriteAllText(path, "{\"overlay\":\"compact\"}");
			Check(QuickSettingsPolicy.Load(path) is { Overlay: "compact", OverlayCorner: "top-left", OverlaySource: "core" }, "perf: a 3.5.2 file reads with the new defaults");
			QuickSettingsPolicy.Save(path, state);
			Check(QuickSettingsPolicy.Load(path) is { OverlayCorner: "bottom-right", OverlaySource: "steam" }, "perf: saved and read back");
		}
		finally { Directory.Delete(folder, true); }
	}
}
