using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Threading;
using System.Windows;
using System.Windows.Media;

namespace GamingMode.Services;

// Eternal Core 3.5.3: the HUD drawn in Core's look (LivePerformanceCoreLook.cs holds the levels, rows, sizes and
// formatting; this file only paints them). Detail 1 = FPS, 3 = Compact, 4 = Full; the older detail 2 (FPS and graph)
// draws as Full. The upstream text-colour and transparent-background options are kept in the contract but no longer
// change the look.
// 3.5.6 (Gemini's consolidated bundle, section 3): one strip docked flush to the top edge (LivePerformanceStrip: the
// cells, heights and colours). Each cell's width is measured from its text with every digit as "0", so the strip never
// changes width as numbers change (tabular, no jitter; Segoe UI's own figures are tabular too). The sparkline and the
// graph are one polyline each, rebuilt only when a sample arrives (never per frame); with the overlay off or hidden
// nothing here runs (the window is hidden and its timers stopped).
internal sealed class LivePerformanceHudSurface : FrameworkElement
{
    private static readonly Pen HairlinePen = FrozenPen(FrozenBrush(LivePerformanceCoreLook.Hairline), LivePerformanceCoreLook.Border);
    private static readonly Brush AccentBrush = FrozenBrush(LivePerformanceCoreLook.Accent);
    private static readonly Pen GraphPen = FrozenPen(AccentBrush, 1.5);
    private static readonly Pen GuidePen = FrozenPen(FrozenBrush(LivePerformanceCoreLook.Hairline), 1);
    private static readonly Brush TextBrush = FrozenBrush(LivePerformanceCoreLook.Text);
    private static readonly Brush MutedBrush = FrozenBrush(LivePerformanceCoreLook.Muted);
    private static readonly Brush TrackBrush = FrozenBrush(LivePerformanceCoreLook.GraphTrack);
    private static readonly Brush ShadowBrush = FrozenBrush((204, 0, 0, 0));
    private static readonly Brush PillBrush = FrozenBrush(LivePerformanceStrip.PillFill);
    private static readonly Brush MarkBackBrush = FrozenBrush(LivePerformanceStrip.MarkBackColour);
    private static readonly Brush MarkOuterBrush = FrozenBrush(LivePerformanceStrip.MarkOuterColour);
    private static readonly Pen MarkEdgePen = FrozenPen(AccentBrush, LivePerformanceStrip.MarkEdge);
    private static readonly Pen MarkRingPen = FrozenPen(AccentBrush, LivePerformanceStrip.MarkRingWidth);
    private static readonly Brush WhiteBrush = FrozenBrush((255, 255, 255, 255));
    private static readonly Brush GlassBrush = FrozenBrush(LivePerformanceStrip.Fill(CoreOverlaySurface.Glass)!.Value);
    private static readonly Brush AmoledBrush = FrozenBrush(LivePerformanceStrip.Fill(CoreOverlaySurface.Amoled)!.Value);
    private static Brush? SurfaceBrush(CoreOverlaySurface surface) => surface switch { CoreOverlaySurface.Glass => GlassBrush, CoreOverlaySurface.Amoled => AmoledBrush, _ => null };
    private static readonly FontFamily Family = new(LivePerformanceCoreLook.FontFamilyName);
    private static readonly Typeface Regular = new(Family, FontStyles.Normal, FontWeights.Normal, FontStretches.Normal);
    private static readonly Typeface Strong = new(Family, FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);
    private static readonly Geometry[] MarkOuter = Frozen(LivePerformanceStrip.MarkOuter), MarkInner = Frozen(LivePerformanceStrip.MarkInner);
    private readonly LivePerformanceHudHistory _history = new();
    private readonly List<(Geometry Shape, Point At, Brush Fill)> _labels = new(24);
    private readonly List<(Rect Track, double Fill)> _bars = new(2);
    private readonly HashSet<string> _seen = new(StringComparer.Ordinal);
    private LivePerformanceHudSettings _settings = new(false);
    private LivePerformanceHudUsage? _usage;
    private CoreOverlayLevel _level = CoreOverlayLevel.Fps;
    private IReadOnlyList<CoreOverlayCell> _cells = Array.Empty<CoreOverlayCell>();
    private double _extraScale = 1, _available, _width = 120, _height = LivePerformanceStrip.Height(CoreOverlayLevel.Fps);
    private Point _markAt;
    private Rect? _spark, _graph, _pill;
    private StreamGeometry? _line;
    private IReadOnlyList<string> _sensors = Array.Empty<string>();
    private readonly LivePerformanceHudDrawAccounting _drawAccounting = new();
    internal Action? DiagnosticsChanged;
    internal int BufferedPoints => _history.Count;
    internal long Draws => _drawAccounting.Attempted;
    internal long CompletedDraws => _drawAccounting.Completed;
    internal long FailedDraws => _drawAccounting.Failed;
    internal string? LastDrawFailure => _drawAccounting.LastFailure;
    internal double MaximumDrawMicroseconds => _drawAccounting.MaximumMicroseconds;
    internal double AverageDrawMicroseconds => _drawAccounting.AverageMicroseconds;
    internal bool HasGraph => _spark is not null || _graph is not null;
    // 3.5.6: the strip redraws when a sample arrives, never on every frame (the 3.5.3 graph scrolled per frame).
    internal bool Animates => false;
    internal CoreOverlayLevel Level => _level;
    internal IReadOnlyList<string> Sensors => _sensors;
    internal IReadOnlyList<CoreOverlayCell> Cells => _cells;
    internal CoreOverlayAlign Align => _settings.Align;
    // The strip's size in layout units (multiply by the placement scale for device pixels).
    internal double LayoutWidth => _width;
    internal double LayoutHeight => _height;

    internal LivePerformanceHudSurface() { Focusable = false; IsHitTestVisible = false; SnapsToDevicePixels = true; }

    internal static CoreOverlayLevel LevelFor(int detail) => detail switch {
        1 => CoreOverlayLevel.Fps, 2 or >= 4 => CoreOverlayLevel.Full, _ => CoreOverlayLevel.Compact
    };

    internal void SetData(LivePerformanceHudSettings settings, LiveFrameTelemetry sample, LivePerformanceHudUsage? usage, long now) =>
        SetData(settings, sample, usage, now, 1, 0);

    // extraScale: the placement scale over the monitor's own DPI scale. available: the game window's width in layout
    // units (the full-width strip spans it).
    internal void SetData(LivePerformanceHudSettings settings, LiveFrameTelemetry sample, LivePerformanceHudUsage? usage, long now, double extraScale, double available = 0)
    {
        var normalized = settings.Normalized();
        extraScale = double.IsFinite(extraScale) ? Math.Clamp(extraScale, 1, 4) : 1;
        available = double.IsFinite(available) && available > 0 ? Math.Min(available, 10000) : 0;
        bool configurationChanged = normalized != _settings || usage != _usage || extraScale != _extraScale || available != _available;
        var before = _history.Latest;
        _settings = normalized; _usage = usage; _extraScale = extraScale; _available = available;
        _history.Update(sample, now); _history.Expire(now);
        if (configurationChanged || !ReferenceEquals(before, _history.Latest)) Rebuild();
    }

    internal void Tick(long now)
    {
        if (_history.Expire(now)) Rebuild();
    }

    internal void Clear()
    {
        _history.Clear(); _usage = null; _labels.Clear(); _bars.Clear(); _seen.Clear(); _sensors = Array.Empty<string>(); _line = null; InvalidateVisual();
    }

    private CoreOverlayReading Reading()
    {
        var sample = _history.Latest;
        var u = _usage;
        return new CoreOverlayReading(sample?.PresentedFps, sample?.MeanFrameTimeMs, u?.CpuPercent, u?.GpuPercent,
            u?.CpuClockMhz, u?.GpuClockMhz, u?.CpuTemperatureC, u?.GpuTemperatureC, u?.GpuHotspotC,
            u?.VideoMemoryBytes, u?.TotalVideoMemoryBytes, u?.UsedMemoryBytes, u?.TotalMemoryBytes, u?.GpuPowerW, u?.CpuPowerW);
    }

    private void Rebuild()
    {
        _level = LevelFor(_settings.Detail);
        var reading = Reading();
        _sensors = LivePerformanceCoreLook.Sensors(reading);
        foreach (string key in _sensors) _seen.Add(key);
        _cells = LivePerformanceStrip.Cells(_level, reading, _seen, _settings.Lsfg);
        _height = LivePerformanceStrip.Height(_level);
        bool full = _level == CoreOverlayLevel.Full;
        _labels.Clear(); _bars.Clear(); _spark = _graph = _pill = null;
        double x = LivePerformanceStrip.PadX, line = full ? _height / 2 - 9 : _height / 2;
        var widths = new List<double>(_cells.Count);
        foreach (var cell in _cells) {
            double start = x, width = 0;
            switch (cell.Kind) {
                case CoreOverlayCellKind.Mark:
                    width = LivePerformanceStrip.MarkSize;
                    _markAt = new Point(start, (_height - width) / 2);
                    break;
                case CoreOverlayCellKind.Fps: {
                    var number = Text(cell.Text, LivePerformanceStrip.FpsSize, Strong);
                    double slot = Text(Template(cell.Text), LivePerformanceStrip.FpsSize, Strong).WidthIncludingTrailingWhitespace;
                    Add(number, TextBrush, start + slot - number.WidthIncludingTrailingWhitespace, line - number.Height / 2);
                    var unit = Text(cell.Label, LivePerformanceStrip.LabelSize, Strong);
                    Add(unit, MutedBrush, start + slot + 4, line - unit.Height / 2 + 1);
                    width = slot + 4 + unit.WidthIncludingTrailingWhitespace;
                    break;
                }
                case CoreOverlayCellKind.Value: {
                    double at = start;
                    if (cell.Label.Length > 0) {
                        var label = Text(cell.Label, LivePerformanceStrip.LabelSize, Strong);
                        Add(label, MutedBrush, at, line - label.Height / 2 + 1);
                        at += label.WidthIncludingTrailingWhitespace + 5;
                    }
                    double valueEnd = at;
                    if (cell.Text.Length > 0) {
                        var value = Text(cell.Text, LivePerformanceStrip.ValueSize, Regular);
                        double slot = Text(Template(cell.Text), LivePerformanceStrip.ValueSize, Regular).WidthIncludingTrailingWhitespace;
                        Add(value, TextBrush, at + slot - value.WidthIncludingTrailingWhitespace, line - value.Height / 2);
                        valueEnd = at + slot;
                    }
                    width = valueEnd - start;
                    if (cell.Detail.Length > 0) {
                        var detail = Text(cell.Detail, LivePerformanceStrip.DetailSize, Regular);
                        double slot = Text(Template(cell.Detail), LivePerformanceStrip.DetailSize, Regular).WidthIncludingTrailingWhitespace;
                        if (full) { Add(detail, MutedBrush, start, _height / 2 + 9 - detail.Height / 2); width = Math.Max(width, slot); }
                        else { Add(detail, MutedBrush, valueEnd + 5, line - detail.Height / 2 + 1); width = valueEnd + 5 + slot - start; }
                    }
                    if (full && cell.Bar is { } fill) {
                        double barWidth = Math.Max(LivePerformanceStrip.BarWidth, width);
                        _bars.Add((new Rect(start, _height - 6, barWidth, LivePerformanceStrip.BarHeight), fill));
                        width = Math.Max(width, barWidth);
                    }
                    break;
                }
                case CoreOverlayCellKind.Spark:
                    width = LivePerformanceStrip.SparkWidth;
                    _spark = new Rect(start, (_height - 16) / 2, width, 16);
                    break;
                case CoreOverlayCellKind.Graph:
                    width = LivePerformanceStrip.GraphWidth;
                    _graph = new Rect(start, 6, width, _height - 12);
                    break;
                case CoreOverlayCellKind.Pill: {
                    var text = Text(cell.Text, LivePerformanceStrip.LabelSize + 1, Strong);
                    width = text.WidthIncludingTrailingWhitespace + 12;
                    _pill = new Rect(start, (_height - LivePerformanceStrip.PillHeight) / 2, width, LivePerformanceStrip.PillHeight);
                    Add(text, AccentBrush, start + 6, _height / 2 - text.Height / 2);
                    break;
                }
            }
            widths.Add(width);
            x = start + width + LivePerformanceStrip.CellGap;
        }
        _width = LivePerformanceStrip.Width(widths);
        if (_settings.Align == CoreOverlayAlign.FullWidth && _available > _width) _width = _available;
        _line = BuildLine();
        double w = _width * _extraScale, h = _height * _extraScale;
        if (Width != w) Width = w;
        if (Height != h) Height = h;
        InvalidateVisual();
    }

    // Every digit as "0": the width a number can take, so the strip does not move as it changes.
    private static string Template(string text)
    {
        var chars = text.ToCharArray();
        for (int i = 0; i < chars.Length; i++) if (char.IsDigit(chars[i])) chars[i] = '0';
        return new string(chars);
    }

    private StreamGeometry? BuildLine()
    {
        var box = _graph ?? _spark;
        if (box is not { } r) return null;
        var times = new List<double>(_history.Count);
        foreach (var point in _history.Points) times.Add(point.Milliseconds);
        var points = LivePerformanceStrip.Spark(times, r.Width - 4, r.Height - 4);
        if (points.Count < 2) return null;
        var geometry = new StreamGeometry();
        using (var context = geometry.Open()) {
            context.BeginFigure(new Point(r.X + 2 + points[0].X, r.Y + 2 + points[0].Y), false, false);
            for (int i = 1; i < points.Count; i++) context.LineTo(new Point(r.X + 2 + points[i].X, r.Y + 2 + points[i].Y), true, false);
        }
        geometry.Freeze();
        return geometry;
    }

    private FormattedText Text(string text, double size, Typeface face) =>
        new(text, CultureInfo.InvariantCulture, FlowDirection.LeftToRight, face, size, TextBrush, VisualTreeHelper.GetDpi(this).PixelsPerDip);

    private void Add(FormattedText text, Brush fill, double x, double y)
    {
        Geometry shape = text.BuildGeometry(new Point(0, 0)); shape.Freeze();
        _labels.Add((shape, new(x, y), fill));
    }

    protected override void OnRender(DrawingContext drawing)
    {
        _drawAccounting.Measure(() => {
            drawing.PushTransform(new ScaleTransform(_extraScale, _extraScale));
            var surface = _settings.Surface;
            if (SurfaceBrush(surface) is { } back) drawing.DrawRectangle(back, null, new Rect(0, 0, _width, _height));
            if (LivePerformanceStrip.Hairline(surface)) drawing.DrawLine(HairlinePen, new Point(0, _height - 0.5), new Point(_width, _height - 0.5));
            DrawMark(drawing);
            if (_pill is { } pill) drawing.DrawRoundedRectangle(PillBrush, null, pill, pill.Height / 2, pill.Height / 2);
            bool shadow = LivePerformanceStrip.TextShadow(surface);
            foreach (var label in _labels) {
                if (shadow) {
                    drawing.PushTransform(new TranslateTransform(label.At.X + 1, label.At.Y + 1));
                    drawing.DrawGeometry(ShadowBrush, null, label.Shape);
                    drawing.Pop();
                }
                drawing.PushTransform(new TranslateTransform(label.At.X, label.At.Y));
                drawing.DrawGeometry(label.Fill, null, label.Shape);
                drawing.Pop();
            }
            foreach (var (track, part) in _bars) {
                drawing.DrawRectangle(TrackBrush, null, track);
                drawing.DrawRectangle(AccentBrush, null, new Rect(track.X, track.Y, track.Width * Math.Clamp(part, 0, 1), track.Height));
            }
            if (_graph is { } graph) {
                drawing.DrawRectangle(TrackBrush, null, graph);
                var times = new List<double>(_history.Count);
                foreach (var point in _history.Points) times.Add(point.Milliseconds);
                double ceiling = LivePerformanceCoreLook.GraphCeiling(times);
                foreach (double ms in LivePerformanceStrip.GuideMs)
                    if (LivePerformanceStrip.Guide(ms, ceiling, graph.Height - 4) is { } y)
                        drawing.DrawLine(GuidePen, new Point(graph.X, graph.Y + 2 + y), new Point(graph.Right, graph.Y + 2 + y));
            }
            if (_line is not null) drawing.DrawGeometry(null, GraphPen, _line);
            drawing.Pop();
        }, DiagnosticsChanged);
    }

    // Core's arc-reactor heart at MarkSize (the master's own paths, scaled; LivePerformanceStrip.MarkOuter/MarkInner).
    private void DrawMark(DrawingContext drawing)
    {
        double scale = LivePerformanceStrip.MarkSize / LivePerformanceStrip.MarkViewBox, half = LivePerformanceStrip.MarkSize / 2;
        drawing.PushTransform(new TranslateTransform(_markAt.X + half, _markAt.Y + half));
        drawing.PushTransform(new ScaleTransform(scale, scale));
        drawing.DrawEllipse(MarkBackBrush, null, new Point(0, 0), LivePerformanceStrip.MarkBack, LivePerformanceStrip.MarkBack);
        foreach (var shape in MarkOuter) drawing.DrawGeometry(MarkOuterBrush, MarkEdgePen, shape);
        foreach (var shape in MarkInner) drawing.DrawGeometry(AccentBrush, null, shape);
        drawing.DrawEllipse(null, MarkRingPen, new Point(0, 0), LivePerformanceStrip.MarkRing, LivePerformanceStrip.MarkRing);
        drawing.DrawEllipse(WhiteBrush, null, new Point(0, 0), LivePerformanceStrip.MarkCore, LivePerformanceStrip.MarkCore);
        drawing.Pop(); drawing.Pop();
    }

    private static Geometry[] Frozen(string[] paths)
    {
        var shapes = new Geometry[paths.Length];
        for (int i = 0; i < paths.Length; i++) { shapes[i] = Geometry.Parse(paths[i]); shapes[i].Freeze(); }
        return shapes;
    }
    private static Brush FrozenBrush((byte A, byte R, byte G, byte B) c) { var brush = new SolidColorBrush(Color.FromArgb(c.A, c.R, c.G, c.B)); brush.Freeze(); return brush; }
    private static Pen FrozenPen(Brush brush, double width) { var pen = new Pen(brush, width); pen.Freeze(); return pen; }
}
