using System;
using System.Collections.Generic;
using System.Globalization;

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
