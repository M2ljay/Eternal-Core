using GamingMode.Services;

// Eternal Core 3.5.6 (docs/eternal/CORE-UI.md "3.5.6 performance overlay"): the top-edge strip's pure half
// (LivePerformanceStrip in LivePerformanceCoreLook.cs): heights, which cells each mode shows and never shows, the
// docking, the sparkline and the guides, the LSFG pill, and Quick Access's two new settings.
static class Core3506OverlayTests
{
	internal static void Run(Action<bool, string> Check)
	{
		const long gb = 1024L * 1024 * 1024;
		Check(LivePerformanceStrip.Height(CoreOverlayLevel.Off) == 0 && LivePerformanceStrip.Height(CoreOverlayLevel.Fps) == 26
			&& LivePerformanceStrip.Height(CoreOverlayLevel.Compact) == 28 && LivePerformanceStrip.Height(CoreOverlayLevel.Full) == 50, "strip: 0 / 26 / 28 / 50 units tall");

		// ---------- cells: honest, never faked ----------
		var rich = new CoreOverlayReading(Fps: 120, FrameTimeMs: 8.3, CpuPercent: 35, GpuPercent: 97, CpuClockMhz: 4800, GpuClockMhz: 2970,
			GpuTemperatureC: 64, GpuHotspotC: 82, VideoMemoryBytes: 9 * gb, TotalVideoMemoryBytes: 16 * gb, UsedMemoryBytes: 14 * gb, TotalMemoryBytes: 32 * gb);
		var all = new HashSet<string>(LivePerformanceCoreLook.Sensors(rich));
		string Keys(IReadOnlyList<CoreOverlayCell> cells) => string.Join(",", cells.Select(cell => cell.Key));
		Check(Keys(LivePerformanceStrip.Cells(CoreOverlayLevel.Fps, rich, all, null)) == "mark,fps", "strip: FPS is the mark and the frame rate");
		Check(Keys(LivePerformanceStrip.Cells(CoreOverlayLevel.Fps, rich, all, "2x")) == "mark,fps,lsfg", "strip: FPS with the LSFG pill");
		var compact = LivePerformanceStrip.Cells(CoreOverlayLevel.Compact, rich, all, "3x");
		Check(Keys(compact) == "mark,fps,frametime,spark,gpu,cpu,vram,lsfg", $"strip: Compact cells ({Keys(compact)})");
		Check(compact.First(c => c.Key == "gpu") is { Text: "97%", Label: "GPU", Detail: "64°C", Bar: null } && compact.First(c => c.Key == "vram").Text == "9.0 GB"
			&& compact.Last().Text == "LS 3x", "strip: Compact's GPU % and °C, VRAM in GB, the pill's multiplier");
		var full = LivePerformanceStrip.Cells(CoreOverlayLevel.Full, rich, all, null);
		Check(Keys(full) == "mark,fps,frametime,graph,gpu,cpu,vram,ram", $"strip: Full cells ({Keys(full)})");
		Check(full.First(c => c.Key == "gpu") is { Detail: "2970 MHz · 64°C · hot 82°C", Bar: 0.97 } && full.First(c => c.Key == "cpu") is { Text: "35%", Detail: "4800 MHz", Bar: 0.35 },
			"strip: Full's GPU % / MHz / temp / hotspot and CPU % / MHz with micro-bars");
		Check(full.First(c => c.Key == "vram").Text == "9.0 / 16 GB" && full.First(c => c.Key == "ram").Text == "14.0 / 32 GB", "strip: VRAM and RAM used / total");
		Check(!full.Any(c => c.Key.Contains("latency")) && !compact.Any(c => c.Key.Contains("latency")), "strip: added latency has no cell (not measured)");
		// A machine whose sources give only FPS, frame time and GPU %: nothing else is drawn, nothing shown as 0.
		var thin = new CoreOverlayReading(Fps: 60, FrameTimeMs: 16.6, GpuPercent: 50);
		var some = new HashSet<string>(LivePerformanceCoreLook.Sensors(thin));
		var thinFull = LivePerformanceStrip.Cells(CoreOverlayLevel.Full, thin, some, null);
		Check(Keys(thinFull) == "mark,fps,frametime,graph,gpu" && thinFull.Last().Detail == "", $"strip: missing sources are left out ({Keys(thinFull)})");
		Check(!thinFull.Any(c => c.Text.StartsWith("0") || c.Detail.Contains(" 0")), "strip: no cell reads 0 for a missing source");
		Check(LivePerformanceStrip.Cells(CoreOverlayLevel.Off, rich, all, "2x").Count == 0, "strip: Off draws nothing");

		// ---------- LSFG ----------
		Check(LivePerformanceStrip.Lsfg("2x") == "2x" && LivePerformanceStrip.Lsfg("20x") == "20x" && LivePerformanceStrip.Lsfg("1x") is null
			&& LivePerformanceStrip.Lsfg("x2") is null && LivePerformanceStrip.Lsfg("") is null && LivePerformanceStrip.Lsfg(null) is null, "strip: LSFG multipliers 2x..20x only");

		// ---------- docking ----------
		Check(LivePerformanceStrip.Place(0, 0, 3840, 2160, 400, 26, 2, CoreOverlayAlign.TopLeft) == (48, 0, 800, 52), "strip: top-left, flush with the top edge");
		Check(LivePerformanceStrip.Place(0, 0, 3840, 2160, 400, 26, 2, CoreOverlayAlign.TopCenter) == (1520, 0, 800, 52), "strip: top-centre");
		Check(LivePerformanceStrip.Place(100, 50, 1920, 1080, 400, 50, 1, CoreOverlayAlign.FullWidth) == (100, 50, 1920, 50), "strip: full width of the game's window, at its top");
		Check(LivePerformanceStrip.Place(0, 0, 300, 200, 400, 26, 1, CoreOverlayAlign.TopLeft) == (0, 0, 300, 26), "strip: never wider than the window");
		Check(LivePerformanceStrip.Width(new double[] { 12, 40, 30 }) == 2 * LivePerformanceStrip.PadX + 82 + 2 * LivePerformanceStrip.CellGap, "strip: width from the measured cells");
		Check(LivePerformanceStrip.AlignOfCorner("top-center") == CoreOverlayAlign.TopCenter && LivePerformanceStrip.AlignOfCorner("bottom-right") == CoreOverlayAlign.TopLeft, "strip: older corners dock at the top");

		// ---------- sparkline and guides ----------
		var times = Enumerable.Range(0, 60).Select(i => i % 2 == 0 ? 8.3 : 16.6).ToList();
		var spark = LivePerformanceStrip.Spark(times, 66, 16);
		Check(spark.Count == LivePerformanceStrip.SparkSamples && spark[0].X == 0 && Math.Abs(spark[^1].X - 66) < 1e-9, "strip: 44 samples across the sparkline");
		Check(spark.All(p => p.Y >= 0 && p.Y <= 16), "strip: inside its box");
		Check(LivePerformanceStrip.Spark(new[] { 8.3 }, 66, 16).Count == 0, "strip: no line from one sample");
		double ceiling = LivePerformanceCoreLook.GraphCeiling(times);
		Check(LivePerformanceStrip.Guide(8.3, ceiling, 38) is double g1 && LivePerformanceStrip.Guide(16.6, ceiling, 38) is double g2 && g1 > g2, "strip: 8.3 ms and 16.6 ms guides, 16.6 above 8.3");
		Check(LivePerformanceStrip.Guide(16.6, 10, 38) is null, "strip: a guide above the range is not drawn");

		// ---------- surfaces ----------
		Check(LivePerformanceStrip.Fill(CoreOverlaySurface.Glass) == (199, 0, 0, 0) && LivePerformanceStrip.Fill(CoreOverlaySurface.Amoled) == (255, 0, 0, 0)
			&& LivePerformanceStrip.Fill(CoreOverlaySurface.Minimal) is null, "strip: Glass rgba(0,0,0,0.78), AMOLED #000000, Minimal clear");
		Check(LivePerformanceStrip.Hairline(CoreOverlaySurface.Amoled) && !LivePerformanceStrip.Hairline(CoreOverlaySurface.Glass)
			&& LivePerformanceStrip.TextShadow(CoreOverlaySurface.Minimal) && !LivePerformanceStrip.TextShadow(CoreOverlaySurface.Amoled), "strip: AMOLED's hairline, Minimal's shadowed text");
		foreach (CoreOverlayAlign align in Enum.GetValues<CoreOverlayAlign>())
			Check(LivePerformanceStrip.ParseAlign(LivePerformanceStrip.Name(align)) == align, $"strip: align {align} round trip");
		foreach (CoreOverlaySurface surface in Enum.GetValues<CoreOverlaySurface>())
			Check(LivePerformanceStrip.ParseSurface(LivePerformanceStrip.Name(surface)) == surface, $"strip: surface {surface} round trip");

		// ---------- Quick Access: one store, the old setting migrated ----------
		static Dictionary<string, string?> Body(params (string Key, string? Value)[] pairs) => pairs.ToDictionary(p => p.Key, p => p.Value);
		var set = QuickSettingsPolicy.ParseSet(Body(("overlayAlign", "full-width"), ("overlaySurface", "glass")));
		Check(set.Request is { OverlayAlign: "full-width", OverlaySurface: "glass" }, "quick: alignment and surface read");
		Check(QuickSettingsPolicy.ParseSet(Body(("overlayAlign", "bottom"))).Error == "bad-request" && QuickSettingsPolicy.ParseSet(Body(("overlaySurface", "blue"))).Error == "bad-request", "quick: unknown alignment or surface refused");
		var applied = QuickSettingsPolicy.Apply(new QuickSettingsState(), set.Request!);
		Check(applied.OverlayAlign == "full-width" && applied.OverlaySurface == "glass", "quick: kept with the overlay setting");
		var old = QuickSettingsPolicy.Clean(new QuickSettingsState { Overlay = "compact", OverlayCorner = "bottom-right" });
		Check(old.Overlay == "compact" && old.OverlayAlign == "top-left" && old.OverlaySurface == "amoled", "quick: a 3.5.5 file keeps its mode and docks top-left on AMOLED");
		Check(QuickSettingsPolicy.Clean(new QuickSettingsState { OverlayAlign = "sideways" }).OverlayAlign == "top-left", "quick: a bad alignment on disk is dropped");
	}
}
