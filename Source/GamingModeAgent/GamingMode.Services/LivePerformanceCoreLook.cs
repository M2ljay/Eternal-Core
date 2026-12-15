using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace GamingMode.Services;

// Eternal Core 3.5.3 (docs/eternal/CORE-UI.md "3.5.3 Core performance overlay"): what Core's own performance overlay
// shows and where, with no Windows or WPF call, so Source/CoreHealth.Tests (net8.0, Linux) runs all of it.
// - Levels: Off | FPS | Compact | Full (Quick Access > Core), carried to the agent's HUD as its detail 1 / 3 / 4.
//   FPS: the frame rate. Compact: FPS, CPU %, GPU % (each with its temperature when a source answers).
//   Full: FPS and frame time, the frame-time graph, CPU and GPU (% / clock / temperature), VRAM, RAM, power.
// - Look: Core's Option B panel (rgba(11,13,18,0.94), 12 px corners, a 1 px rgba(255,255,255,0.12) hairline), crimson
//   #E0314A for the accent and the graph, values right-aligned in fixed columns (tabular numerals), no Steam blue.
// - Size: the layout is in 96-dpi units, scaled by the monitor's DPI and never below a 1080p-equivalent of the game's
//   window, so a 4K TV at 100 % scaling still gets a readable overlay. Placement: one of the four corners (top left by
//   default), a 24-unit margin.
// - A row whose source never answered on this machine is left out; one that answered and then went quiet shows "—".
internal enum CoreOverlayLevel { Off, Fps, Compact, Full }
internal enum CoreOverlayCorner { TopLeft, TopRight, BottomLeft, BottomRight }

// One reading of everything the overlay can show. Null: no value from its source now.
internal sealed record CoreOverlayReading(double? Fps = null, double? FrameTimeMs = null, double? CpuPercent = null,
    double? GpuPercent = null, double? CpuClockMhz = null, double? GpuClockMhz = null, double? CpuTemperatureC = null,
    double? GpuTemperatureC = null, double? GpuHotspotC = null, long? VideoMemoryBytes = null, long? TotalVideoMemoryBytes = null,
    long? UsedMemoryBytes = null, long? TotalMemoryBytes = null, double? GpuPowerW = null, double? CpuPowerW = null);

// One line under the frame rate: its key, the label (CPU), the main value (42%) and the small values after it.
internal sealed record CoreOverlayRow(string Key, string Label, string Value, string Detail);

internal readonly record struct CoreOverlayBox(double X, double Y, double Width, double Height);

internal sealed record CoreOverlayLayout(double Width, double Height, CoreOverlayBox Fps, CoreOverlayBox FrameTime,
    CoreOverlayBox? Graph, IReadOnlyList<CoreOverlayBox> Rows);

internal static class LivePerformanceCoreLook
{
    // Colours as (alpha, red, green, blue).
    internal static readonly (byte A, byte R, byte G, byte B) Panel = (240, 11, 13, 18);      // rgba(11,13,18,0.94)
    internal static readonly (byte A, byte R, byte G, byte B) Hairline = (31, 255, 255, 255); // rgba(255,255,255,0.12)
    internal static readonly (byte A, byte R, byte G, byte B) Accent = (255, 0xE0, 0x31, 0x4A); // #E0314A
    internal static readonly (byte A, byte R, byte G, byte B) Text = (255, 0xE6, 0xEA, 0xEE);
    internal static readonly (byte A, byte R, byte G, byte B) Muted = (255, 0x9A, 0xA4, 0xAE);
    internal static readonly (byte A, byte R, byte G, byte B) GraphTrack = (20, 255, 255, 255);
    internal const double Radius = 12, Border = 1, Padding = 14, Margin = 24;
    internal const double FpsSize = 30, UnitSize = 12, LabelSize = 13, ValueSize = 15, DetailSize = 13;
    internal const double HeaderHeight = 40, RowHeight = 24, GraphHeight = 44, Gap = 8;
    internal const string FontFamilyName = "Segoe UI, Microsoft YaHei UI, Nirmala UI, Arial";
    internal const string Missing = "—";

    internal static readonly string[] Levels = { "off", "fps", "compact", "full" };
    internal static readonly string[] Corners = { "top-left", "top-right", "bottom-left", "bottom-right" };

    // ---------- levels and corners, as the contract and the agent's HUD carry them ----------
    internal static CoreOverlayLevel? ParseLevel(string? text) => text switch {
        "off" => CoreOverlayLevel.Off, "fps" => CoreOverlayLevel.Fps, "compact" => CoreOverlayLevel.Compact, "full" => CoreOverlayLevel.Full, _ => null
    };
    internal static string Name(CoreOverlayLevel level) => Levels[(int)level];
    internal static CoreOverlayCorner? ParseCorner(string? text) => text switch {
        "top-left" => CoreOverlayCorner.TopLeft, "top-right" => CoreOverlayCorner.TopRight,
        "bottom-left" => CoreOverlayCorner.BottomLeft, "bottom-right" => CoreOverlayCorner.BottomRight, _ => null
    };
    internal static string Name(CoreOverlayCorner corner) => Corners[(int)corner];

    // The HUD's detail (1 FPS, 2 FPS and graph, 3 + CPU/GPU, 4 full) for a level; 0 for Off.
    internal static int Detail(CoreOverlayLevel level) => level switch {
        CoreOverlayLevel.Fps => 1, CoreOverlayLevel.Compact => 3, CoreOverlayLevel.Full => 4, _ => 0
    };
    internal static CoreOverlayLevel LevelOf(bool enabled, int detail) => !enabled ? CoreOverlayLevel.Off
        : detail <= 1 ? CoreOverlayLevel.Fps : detail >= 4 ? CoreOverlayLevel.Full : CoreOverlayLevel.Compact;

    // The HUD's corner number (1 top left, 2 top centre, 3 top right, 4 bottom left, 5 bottom centre, 6 bottom right).
    internal static int CornerNumber(CoreOverlayCorner corner) => corner switch {
        CoreOverlayCorner.TopRight => 3, CoreOverlayCorner.BottomLeft => 4, CoreOverlayCorner.BottomRight => 6, _ => 1
    };
    // The two centre places of the older HUD settings fall to the left corner on their edge.
    internal static CoreOverlayCorner CornerOf(int number) => number switch {
        3 => CoreOverlayCorner.TopRight, 4 or 5 => CoreOverlayCorner.BottomLeft, 6 => CoreOverlayCorner.BottomRight, _ => CoreOverlayCorner.TopLeft
    };

    // ---------- what the sensors gave ----------
    internal static bool PlausiblePercent(double? value) => value is { } v && double.IsFinite(v) && v is >= 0 and <= 100;
    internal static bool PlausibleTemperature(double? value) => value is { } v && double.IsFinite(v) && v is > 0 and < 130;
    internal static bool PlausibleClock(double? value) => value is { } v && double.IsFinite(v) && v is >= 100 and <= 10000;
    internal static bool PlausiblePower(double? value) => value is { } v && double.IsFinite(v) && v is > 0 and < 2000;
    internal static bool PlausibleMemory(long? used, long? total) => used is >= 0 && total is > 0 && used <= total;

    // The metrics with a value in this reading, in a fixed order (the in-game pass and the HUD's diagnostics name them).
    internal static IReadOnlyList<string> Sensors(CoreOverlayReading r)
    {
        var list = new List<string>(13);
        if (r.Fps is > 0 && double.IsFinite(r.Fps.Value)) list.Add("fps");
        if (r.FrameTimeMs is > 0 && double.IsFinite(r.FrameTimeMs.Value)) list.Add("frametime");
        if (PlausiblePercent(r.CpuPercent)) list.Add("cpu");
        if (PlausiblePercent(r.GpuPercent)) list.Add("gpu");
        if (PlausibleClock(r.CpuClockMhz)) list.Add("cpu-clock");
        if (PlausibleClock(r.GpuClockMhz)) list.Add("gpu-clock");
        if (PlausibleTemperature(r.CpuTemperatureC)) list.Add("cpu-temp");
        if (PlausibleTemperature(r.GpuTemperatureC)) list.Add("gpu-temp");
        if (PlausibleTemperature(r.GpuHotspotC)) list.Add("gpu-hotspot");
        if (PlausibleMemory(r.VideoMemoryBytes, r.TotalVideoMemoryBytes)) list.Add("vram");
        if (PlausibleMemory(r.UsedMemoryBytes, r.TotalMemoryBytes)) list.Add("ram");
        if (PlausiblePower(r.GpuPowerW)) list.Add("gpu-power");
        if (PlausiblePower(r.CpuPowerW)) list.Add("cpu-power");
        return list;
    }

    // The CPU's effective clock in MHz (Task Manager's "Speed"): PDH "Processor Frequency" (nominal MHz) times
    // "% Processor Performance" / 100 (above 100 while boosting).
    internal static double? EffectiveClock(double? nominalMhz, double? performancePercent)
    {
        if (nominalMhz is not (> 0 and < 20000) || performancePercent is not (> 0 and < 1000)) return null;
        double mhz = nominalMhz.Value * performancePercent.Value / 100;
        return mhz is >= 100 and <= 10000 ? mhz : null;
    }

    // ---------- formatting ----------
    internal static string Fps(double? fps) => fps is { } v && v > 0 && double.IsFinite(v)
        ? Math.Min(v, 9999).ToString(v < 10 ? "0.0" : "0", CultureInfo.InvariantCulture) : Missing;
    internal static string FrameTime(double? ms) => ms is { } v && v > 0 && double.IsFinite(v)
        ? Math.Min(v, 9999).ToString("0.0", CultureInfo.InvariantCulture) + " ms" : Missing + " ms";
    internal static string Percent(double? value) => PlausiblePercent(value)
        ? Math.Round(value!.Value).ToString("0", CultureInfo.InvariantCulture) + "%" : Missing;
    internal static string Temperature(double? value) => PlausibleTemperature(value)
        ? Math.Round(value!.Value).ToString("0", CultureInfo.InvariantCulture) + "°C" : Missing;
    internal static string Clock(double? mhz) => PlausibleClock(mhz)
        ? (mhz!.Value / 1000).ToString("0.00", CultureInfo.InvariantCulture) + " GHz" : Missing;
    internal static string Power(double? watts) => PlausiblePower(watts)
        ? Math.Round(watts!.Value).ToString("0", CultureInfo.InvariantCulture) + " W" : Missing;
    internal static string Memory(long? used, long? total)
    {
        if (!PlausibleMemory(used, total)) return Missing;
        const double gb = 1024d * 1024 * 1024;
        double size = total!.Value / gb;
        return (used!.Value / gb).ToString("0.0", CultureInfo.InvariantCulture) + " / "
            + size.ToString(size >= 10 ? "0" : "0.0", CultureInfo.InvariantCulture) + " GB";
    }

    // ---------- rows ----------
    // `seen` holds every sensor key that answered since the overlay last appeared (the caller adds this reading's).
    internal static IReadOnlyList<CoreOverlayRow> Rows(CoreOverlayLevel level, CoreOverlayReading r, IReadOnlySet<string> seen)
    {
        var rows = new List<CoreOverlayRow>(5);
        if (level is CoreOverlayLevel.Off or CoreOverlayLevel.Fps) return rows;
        bool full = level == CoreOverlayLevel.Full;
        string Join(params string?[] parts)
        {
            var kept = new List<string>(parts.Length);
            foreach (string? part in parts) if (!string.IsNullOrEmpty(part)) kept.Add(part);
            return string.Join("  ", kept);
        }
        string? If(string key, string value) => seen.Contains(key) ? value : null;
        if (seen.Contains("cpu") || seen.Contains("cpu-temp") || full && seen.Contains("cpu-clock"))
            rows.Add(new("cpu", "CPU", Percent(r.CpuPercent),
                Join(full ? If("cpu-clock", Clock(r.CpuClockMhz)) : null, If("cpu-temp", Temperature(r.CpuTemperatureC)))));
        if (seen.Contains("gpu") || seen.Contains("gpu-temp") || full && seen.Contains("gpu-clock"))
            rows.Add(new("gpu", "GPU", Percent(r.GpuPercent),
                Join(full ? If("gpu-clock", Clock(r.GpuClockMhz)) : null, If("gpu-temp", Temperature(r.GpuTemperatureC)),
                    full && seen.Contains("gpu-hotspot") ? "hot " + Temperature(r.GpuHotspotC) : null)));
        if (!full) return rows;
        if (seen.Contains("vram")) rows.Add(new("vram", "VRAM", Memory(r.VideoMemoryBytes, r.TotalVideoMemoryBytes), ""));
        if (seen.Contains("ram")) rows.Add(new("ram", "RAM", Memory(r.UsedMemoryBytes, r.TotalMemoryBytes), ""));
        if (seen.Contains("gpu-power") || seen.Contains("cpu-power")) {
            string main = seen.Contains("gpu-power") ? Power(r.GpuPowerW) : Power(r.CpuPowerW);
            string detail = seen.Contains("gpu-power") && seen.Contains("cpu-power") ? "CPU " + Power(r.CpuPowerW) : "";
            rows.Add(new("power", seen.Contains("gpu-power") ? "GPU W" : "CPU W", main, detail));
        }
        return rows;
    }

    // ---------- layout (96-dpi units) ----------
    internal static double PanelWidth(CoreOverlayLevel level) => level switch {
        CoreOverlayLevel.Fps => 136, CoreOverlayLevel.Compact => 236, _ => 300
    };

    internal static CoreOverlayLayout Layout(CoreOverlayLevel level, int rowCount)
    {
        rowCount = Math.Clamp(rowCount, 0, 8);
        double width = PanelWidth(level), inner = width - 2 * Padding;
        var fps = new CoreOverlayBox(Padding, Padding, inner * (level == CoreOverlayLevel.Full ? 0.55 : 1), HeaderHeight);
        var frameTime = new CoreOverlayBox(Padding + inner * 0.55, Padding, inner * 0.45, HeaderHeight);
        double y = Padding + HeaderHeight;
        CoreOverlayBox? graph = null;
        if (level == CoreOverlayLevel.Full) { y += Gap; graph = new CoreOverlayBox(Padding, y, inner, GraphHeight); y += GraphHeight; }
        var rows = new List<CoreOverlayBox>(rowCount);
        if (rowCount > 0 && level is CoreOverlayLevel.Compact or CoreOverlayLevel.Full) {
            y += Gap / 2;
            for (int i = 0; i < rowCount; i++) { rows.Add(new CoreOverlayBox(Padding, y, inner, RowHeight)); y += RowHeight; }
        }
        return new CoreOverlayLayout(width, y + Padding, fps, frameTime, graph, rows);
    }

    // Device pixels per layout unit: the monitor's DPI, and at least the game window's height over 1080.
    internal static double Scale(double dpi, int boundsHeight)
    {
        double fromDpi = double.IsFinite(dpi) && dpi >= 48 && dpi <= 768 ? dpi / 96 : 1;
        double fromHeight = boundsHeight > 0 ? boundsHeight / 1080d : 1;
        return Math.Clamp(Math.Max(fromDpi, fromHeight), 1, 4);
    }

    // The overlay's rectangle in device pixels inside the game's (left, top, width, height), in the corner asked.
    internal static (int Left, int Top, int Width, int Height) Place(int left, int top, int width, int height,
        double layoutWidth, double layoutHeight, double scale, CoreOverlayCorner corner)
    {
        if (width <= 0 || height <= 0 || !double.IsFinite(scale) || scale <= 0) throw new ArgumentOutOfRangeException(nameof(width));
        int w = Math.Min(width, (int)Math.Ceiling(layoutWidth * scale));
        int h = Math.Min(height, (int)Math.Ceiling(layoutHeight * scale));
        int margin = (int)Math.Round(Margin * scale);
        int mx = Math.Max(0, Math.Min(margin, (width - w) / 2)), my = Math.Max(0, Math.Min(margin, (height - h) / 2));
        bool right = corner is CoreOverlayCorner.TopRight or CoreOverlayCorner.BottomRight;
        bool bottom = corner is CoreOverlayCorner.BottomLeft or CoreOverlayCorner.BottomRight;
        return (right ? left + width - w - mx : left + mx, bottom ? top + height - h - my : top + my, w, h);
    }

    // The graph's vertical range for frame times (ms): at least 20 ms (50 fps), 15 % above the slowest frame shown.
    internal static double GraphCeiling(IEnumerable<double> frameTimes)
    {
        double maximum = 20;
        foreach (double ms in frameTimes) if (double.IsFinite(ms) && ms > 0) maximum = Math.Max(maximum, Math.Min(ms, 1000) * 1.15);
        return maximum;
    }

    // The diagnostics line of the overlay (the in-game pass reads it): level, rectangle and the sensors with a value.
    internal static string Describe(CoreOverlayLevel level, (int Left, int Top, int Width, int Height)? rect, IReadOnlyList<string> sensors) =>
        $"{Name(level)}|{(rect is { } r ? $"{r.Left},{r.Top},{r.Width}x{r.Height}" : "none")}|{(sensors.Count == 0 ? "none" : string.Join(",", sensors))}";
}

// ---------- 3.5.6: the top-edge strip (Gemini's consolidated bundle, section 3; docs/eternal/CORE-UI.md "3.5.6 performance
// overlay") ----------
// Docked flush to the top edge (no top margin), one row: FPS 26 units tall (the mini mark, the frame rate, the LSFG pill),
// Compact 28 (adds frame time, a 44-sample sparkline, GPU % and °C, CPU %, VRAM), Full 50 (frame time, a frame-time graph
// with 8.3 and 16.6 ms guides, GPU % / clock / temperature / hotspot with a micro-bar, CPU % / clock with a micro-bar,
// VRAM and RAM used/total, the LSFG pill). Honesty over completeness: a cell whose source never answered on this machine is
// left out, never shown as 0; added latency is not measured, so it has no cell.
internal enum CoreOverlayAlign { TopLeft, TopCenter, FullWidth }
internal enum CoreOverlaySurface { Glass, Amoled, Minimal }
internal enum CoreOverlayCellKind { Mark, Fps, Value, Spark, Graph, Pill }
// One cell of the strip: its key, kind, main text, a small label after it (FPS, GPU), the text after the value (clock,
// temperature) and the micro-bar's fill (0..1) when it has one.
internal sealed record CoreOverlayCell(string Key, CoreOverlayCellKind Kind, string Text = "", string Label = "", string Detail = "", double? Bar = null);

internal static class LivePerformanceStrip
{
    internal static readonly string[] Aligns = { "top-left", "top-center", "full-width" };
    internal static readonly string[] Surfaces = { "glass", "amoled", "minimal" };
    internal static CoreOverlayAlign? ParseAlign(string? text) => text switch {
        "top-left" => CoreOverlayAlign.TopLeft, "top-center" => CoreOverlayAlign.TopCenter, "full-width" => CoreOverlayAlign.FullWidth, _ => null
    };
    internal static string Name(CoreOverlayAlign align) => Aligns[(int)align];
    internal static CoreOverlaySurface? ParseSurface(string? text) => text switch {
        "glass" => CoreOverlaySurface.Glass, "amoled" => CoreOverlaySurface.Amoled, "minimal" => CoreOverlaySurface.Minimal, _ => null
    };
    internal static string Name(CoreOverlaySurface surface) => Surfaces[(int)surface];
    // The older corner setting: the top-centre place stays centred, every other place docks at the top left.
    internal static CoreOverlayAlign AlignOfCorner(string? corner) => corner == "top-center" ? CoreOverlayAlign.TopCenter : CoreOverlayAlign.TopLeft;
    // An LSFG multiplier as Lossless Scaling's per-game profile names it ("2x".."20x"); anything else is no pill.
    internal static string? Lsfg(string? text) =>
        text is { Length: >= 2 and <= 3 } t && t[^1] == 'x' && int.TryParse(t[..^1], NumberStyles.None, CultureInfo.InvariantCulture, out int n) && n is >= 2 and <= 20 ? n.ToString(CultureInfo.InvariantCulture) + "x" : null;

    // Sizes in layout units (96 dpi), scaled like the panel (LivePerformanceCoreLook.Scale).
    internal const double MarkSize = 12, PadX = 12, CellGap = 14, ValueSize = 13, LabelSize = 10, DetailSize = 11, FpsSize = 15;
    internal const double SparkWidth = 66, GraphWidth = 168, BarWidth = 28, BarHeight = 3, PillHeight = 16, Margin = 24;
    internal const int SparkSamples = 44;
    internal static readonly double[] GuideMs = { 8.3, 16.6 };
    internal static double Height(CoreOverlayLevel level) => level switch {
        CoreOverlayLevel.Fps => 26, CoreOverlayLevel.Compact => 28, CoreOverlayLevel.Full => 50, _ => 0
    };
    // Surfaces as (alpha, red, green, blue): Glass rgba(0,0,0,0.78); AMOLED #000000 with a crisp hairline under it; Minimal
    // nothing behind the text (which then carries a shadow).
    internal static (byte A, byte R, byte G, byte B)? Fill(CoreOverlaySurface surface) => surface switch {
        CoreOverlaySurface.Glass => (199, 0, 0, 0), CoreOverlaySurface.Amoled => (255, 0, 0, 0), _ => null
    };
    internal static bool Hairline(CoreOverlaySurface surface) => surface == CoreOverlaySurface.Amoled;
    internal static bool TextShadow(CoreOverlaySurface surface) => surface == CoreOverlaySurface.Minimal;

    // The cells for a level, left to right. `seen` holds every sensor that answered since the overlay appeared.
    internal static IReadOnlyList<CoreOverlayCell> Cells(CoreOverlayLevel level, CoreOverlayReading r, IReadOnlySet<string> seen, string? lsfg)
    {
        var cells = new List<CoreOverlayCell>(12);
        if (level == CoreOverlayLevel.Off) return cells;
        bool full = level == CoreOverlayLevel.Full;
        cells.Add(new("mark", CoreOverlayCellKind.Mark));
        cells.Add(new("fps", CoreOverlayCellKind.Fps, LivePerformanceCoreLook.Fps(r.Fps), "FPS"));
        if (level != CoreOverlayLevel.Fps) {
            if (seen.Contains("frametime")) cells.Add(new("frametime", CoreOverlayCellKind.Value, LivePerformanceCoreLook.FrameTime(r.FrameTimeMs)));
            if (seen.Contains("frametime")) cells.Add(new(full ? "graph" : "spark", full ? CoreOverlayCellKind.Graph : CoreOverlayCellKind.Spark));
            string? Detail(params (string Key, string Text)[] parts)
            {
                var kept = new List<string>(parts.Length);
                foreach (var part in parts) if (seen.Contains(part.Key)) kept.Add(part.Text);
                return kept.Count == 0 ? "" : string.Join(" · ", kept);
            }
            if (seen.Contains("gpu") || seen.Contains("gpu-temp")) {
                string detail = full
                    ? Detail(("gpu-clock", Mhz(r.GpuClockMhz)), ("gpu-temp", LivePerformanceCoreLook.Temperature(r.GpuTemperatureC)), ("gpu-hotspot", "hot " + LivePerformanceCoreLook.Temperature(r.GpuHotspotC)))!
                    : Detail(("gpu-temp", LivePerformanceCoreLook.Temperature(r.GpuTemperatureC)))!;
                cells.Add(new("gpu", CoreOverlayCellKind.Value, seen.Contains("gpu") ? LivePerformanceCoreLook.Percent(r.GpuPercent) : "", "GPU", detail,
                    full && seen.Contains("gpu") ? Fraction(r.GpuPercent) : null));
            }
            if (seen.Contains("cpu") || full && seen.Contains("cpu-clock")) {
                string detail = full ? Detail(("cpu-clock", Mhz(r.CpuClockMhz)))! : "";
                cells.Add(new("cpu", CoreOverlayCellKind.Value, seen.Contains("cpu") ? LivePerformanceCoreLook.Percent(r.CpuPercent) : "", "CPU", detail,
                    full && seen.Contains("cpu") ? Fraction(r.CpuPercent) : null));
            }
            if (seen.Contains("vram")) cells.Add(new("vram", CoreOverlayCellKind.Value, full ? LivePerformanceCoreLook.Memory(r.VideoMemoryBytes, r.TotalVideoMemoryBytes) : Gigabytes(r.VideoMemoryBytes, r.TotalVideoMemoryBytes), "VRAM"));
            if (full && seen.Contains("ram")) cells.Add(new("ram", CoreOverlayCellKind.Value, LivePerformanceCoreLook.Memory(r.UsedMemoryBytes, r.TotalMemoryBytes), "RAM"));
        }
        if (Lsfg(lsfg) is { } multiplier) cells.Add(new("lsfg", CoreOverlayCellKind.Pill, "LS " + multiplier));
        return cells;
    }
    internal static string Mhz(double? mhz) => LivePerformanceCoreLook.PlausibleClock(mhz)
        ? Math.Round(mhz!.Value).ToString("0", CultureInfo.InvariantCulture) + " MHz" : LivePerformanceCoreLook.Missing;
    internal static string Gigabytes(long? used, long? total) => LivePerformanceCoreLook.PlausibleMemory(used, total)
        ? (used!.Value / (1024d * 1024 * 1024)).ToString("0.0", CultureInfo.InvariantCulture) + " GB" : LivePerformanceCoreLook.Missing;
    internal static double? Fraction(double? percent) => LivePerformanceCoreLook.PlausiblePercent(percent) ? Math.Clamp(percent!.Value / 100, 0, 1) : null;

    // The strip's width in layout units from its cells' measured widths: padding, the cells and the gaps between them.
    internal static double Width(IReadOnlyList<double> cellWidths)
    {
        double width = 2 * PadX;
        for (int i = 0; i < cellWidths.Count; i++) width += Math.Max(0, cellWidths[i]) + (i > 0 ? CellGap : 0);
        return width;
    }

    // The strip's rectangle in device pixels inside the game's (left, top, width, height): flush with the top edge; at the
    // left (a margin from the side), centred, or across the whole width.
    internal static (int Left, int Top, int Width, int Height) Place(int left, int top, int width, int height,
        double layoutWidth, double layoutHeight, double scale, CoreOverlayAlign align)
    {
        if (width <= 0 || height <= 0 || !double.IsFinite(scale) || scale <= 0) throw new ArgumentOutOfRangeException(nameof(width));
        int h = Math.Min(height, (int)Math.Ceiling(layoutHeight * scale));
        if (align == CoreOverlayAlign.FullWidth) return (left, top, width, h);
        int w = Math.Min(width, (int)Math.Ceiling(layoutWidth * scale));
        if (align == CoreOverlayAlign.TopCenter) return (left + (width - w) / 2, top, w, h);
        int margin = Math.Max(0, Math.Min((int)Math.Round(Margin * scale), width - w));
        return (left + margin, top, w, h);
    }

    // The last SparkSamples frame times (oldest first) and where each sits in a box of (width x height), 0 at the bottom
    // of the graph's range (GraphCeiling). Pure; the surface draws one polyline from them.
    internal static IReadOnlyList<(double X, double Y)> Spark(IReadOnlyList<double> frameTimes, double width, double height, int samples = SparkSamples)
    {
        var points = new List<(double, double)>(samples);
        int from = Math.Max(0, frameTimes.Count - samples), count = frameTimes.Count - from;
        if (count < 2 || width <= 0 || height <= 0) return points;
        var shown = new List<double>(count);
        for (int i = from; i < frameTimes.Count; i++) shown.Add(frameTimes[i]);
        double ceiling = LivePerformanceCoreLook.GraphCeiling(shown);
        for (int i = 0; i < count; i++) {
            double ms = double.IsFinite(shown[i]) && shown[i] > 0 ? shown[i] : 0;
            points.Add((width * i / (samples - 1), height - height * Math.Clamp(ms / ceiling, 0, 1)));
        }
        return points;
    }
    // Where a guide line (8.3 or 16.6 ms) sits in a graph of `height` with this ceiling; null when it is off the graph.
    internal static double? Guide(double ms, double ceiling, double height) =>
        ceiling > 0 && ms > 0 && ms < ceiling ? height - height * ms / ceiling : null;

    // The existing mini mark: Core's arc-reactor heart from the master (WORDMARK_CORE_BY_ETERNAL's heart, viewBox
    // -34..34), drawn at MarkSize. Outer segments (#6E1526, crimson edge), inner crimson segments, the crimson ring and the
    // white core. Geometry unchanged; only scaled.
    internal const double MarkViewBox = 68;
    internal static readonly string[] MarkOuter = {
        "M -8.22 -32.98 A 33.98 33.98 0 0 0 -32.67 9.37 L -22.36 6.41 A 23.26 23.26 0 0 1 -5.63 -22.57 Z",
        "M -24.45 23.61 A 33.98 33.98 0 0 0 24.45 23.61 L 16.73 16.16 A 23.26 23.26 0 0 1 -16.73 16.16 Z",
        "M 32.67 9.37 A 33.98 33.98 0 0 0 8.22 -32.98 L 5.63 -22.57 A 23.26 23.26 0 0 1 22.36 6.41 Z",
    };
    internal static readonly string[] MarkInner = {
        "M 16.29 -13.67 A 21.27 21.27 0 0 0 -16.29 -13.67 L -9.95 -8.35 A 12.99 12.99 0 0 1 9.95 -8.35 Z",
        "M -19.98 -7.27 A 21.27 21.27 0 0 0 -3.69 20.94 L -2.26 12.79 A 12.99 12.99 0 0 1 -12.21 -4.44 Z",
        "M 3.69 20.94 A 21.27 21.27 0 0 0 19.98 -7.27 L 12.21 -4.44 A 12.99 12.99 0 0 1 2.26 12.79 Z",
    };
    internal const double MarkBack = 26.61, MarkRing = 9.53, MarkRingWidth = 2.93, MarkCore = 8.07, MarkEdge = 1.78;
    internal static readonly (byte A, byte R, byte G, byte B) MarkBackColour = (255, 0x4A, 0x11, 0x20);
    internal static readonly (byte A, byte R, byte G, byte B) MarkOuterColour = (255, 0x6E, 0x15, 0x26);
    // The pill's colours: crimson text on a crimson-tinted plate, never Steam blue.
    internal static readonly (byte A, byte R, byte G, byte B) PillFill = (56, 0xE0, 0x31, 0x4A);

    // The in-game pass's line: level, alignment, surface, rectangle and the cells shown.
    internal static string Describe(CoreOverlayLevel level, CoreOverlayAlign align, CoreOverlaySurface surface, IReadOnlyList<CoreOverlayCell> cells) =>
        $"{LivePerformanceCoreLook.Name(level)}|{Name(align)}|{Name(surface)}|{string.Join(",", cells.Select(cell => cell.Key))}";
}

// 3.5.7 (item 2, the 3.5.6 in-game tour: "the level was not confirmed (status Off)" and no agent line at all): every level
// request the agent receives, and what came of it, is one log line, so a failure names where the chain broke (a request
// that never arrives was refused before the agent: the plugin's relay).
internal static class LivePerformanceLog
{
    private static readonly string[] LevelNames = { "off", "fps", "fps", "compact", "full" };
    // Core's levels by the HUD's detail (1 FPS, 3 Compact, 4 Full; 2 is the older Compact).
    internal static string Level(bool? enabled, int? detail) =>
        enabled == false ? "off" : detail is >= 1 and <= 4 ? LevelNames[detail.Value] : "?";
    // A configure from the plugin: the level asked, the strip's look, for which game, and the result.
    internal static string Configure(bool? enabled, int? detail, string? align, string? surface, string? lsfg, uint appId, bool ok, string? error, string status) =>
        $"Performance overlay: level {Level(enabled, detail)} asked for app {appId.ToString(CultureInfo.InvariantCulture)}" +
        $"{(align is null ? "" : $", {align}")}{(surface is null ? "" : $", {surface}")}{(string.IsNullOrEmpty(lsfg) ? "" : $", LSFG {lsfg}")}: " +
        (ok ? $"applied (status {Short(status)})." : $"refused ({Short(error ?? "unknown")}).");
    // A request the endpoint turned away before the controller saw it (an unknown field, a bad value).
    internal static string BadRequest(string why) => $"Performance overlay: a level request was refused before it was applied ({Short(why)}).";
    // Quick Access > Core's choice (/core/quick): the level the user (or the tour) chose, before the plugin drives the HUD.
    internal static string Quick(string? overlay, string? corner, string? source, string? align, string? surface) =>
        "Quick settings: performance overlay " + string.Join(", ", new[] {
            overlay is null ? null : $"level {overlay}", corner is null ? null : $"corner {corner}", source is null ? null : $"drawn by {source}",
            align is null ? null : $"position {align}", surface is null ? null : $"surface {surface}" }.Where(part => part is not null)) + ".";
    private static string Short(string text) => text.Length <= 40 ? text : text[..40];
}
