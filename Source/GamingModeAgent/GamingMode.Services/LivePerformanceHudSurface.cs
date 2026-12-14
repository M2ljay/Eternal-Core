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
// draws as Full without the rows. The upstream text-colour and transparent-background options are kept in the
// contract but no longer change the look: Core's panel is always drawn.
internal sealed class LivePerformanceHudSurface : FrameworkElement
{
    private static readonly Brush PanelBrush = FrozenBrush(LivePerformanceCoreLook.Panel);
    private static readonly Pen HairlinePen = FrozenPen(FrozenBrush(LivePerformanceCoreLook.Hairline), LivePerformanceCoreLook.Border);
    private static readonly Brush AccentBrush = FrozenBrush(LivePerformanceCoreLook.Accent);
    private static readonly Pen GraphPen = FrozenPen(AccentBrush, 1.75);
    private static readonly Brush TextBrush = FrozenBrush(LivePerformanceCoreLook.Text);
    private static readonly Brush MutedBrush = FrozenBrush(LivePerformanceCoreLook.Muted);
    private static readonly Brush TrackBrush = FrozenBrush(LivePerformanceCoreLook.GraphTrack);
    private static readonly FontFamily Family = new(LivePerformanceCoreLook.FontFamilyName);
    private static readonly Typeface Regular = new(Family, FontStyles.Normal, FontWeights.Normal, FontStretches.Normal);
    private static readonly Typeface Strong = new(Family, FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);
    private readonly LivePerformanceHudHistory _history = new();
    private readonly List<(Geometry Shape, Point At, Brush Fill)> _labels = new(16);
    private readonly HashSet<string> _seen = new(StringComparer.Ordinal);
    private LivePerformanceHudSettings _settings = new(false);
    private LivePerformanceHudUsage? _usage;
    private CoreOverlayLayout _layout = LivePerformanceCoreLook.Layout(CoreOverlayLevel.Fps, 0);
    private CoreOverlayLevel _level = CoreOverlayLevel.Fps;
    private double _extraScale = 1;
    private Rect _fpsUnderline;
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
    internal bool HasGraph => _layout.Graph is not null;
    internal CoreOverlayLevel Level => _level;
    internal IReadOnlyList<string> Sensors => _sensors;
    // The panel's size in layout units (multiply by the placement scale for device pixels).
    internal double LayoutWidth => _layout.Width;
    internal double LayoutHeight => _layout.Height;

    internal LivePerformanceHudSurface() { Focusable = false; IsHitTestVisible = false; SnapsToDevicePixels = true; }

    internal static CoreOverlayLevel LevelFor(int detail) => detail switch {
        1 => CoreOverlayLevel.Fps, 2 or >= 4 => CoreOverlayLevel.Full, _ => CoreOverlayLevel.Compact
    };

    // extraScale: the placement scale over the monitor's own DPI scale (above 1 when the game's window is larger than
    // the monitor's DPI alone would make the overlay readable, e.g. a 4K TV at 100 %).
    internal void SetData(LivePerformanceHudSettings settings, LiveFrameTelemetry sample, LivePerformanceHudUsage? usage, long now) =>
        SetData(settings, sample, usage, now, 1);

    internal void SetData(LivePerformanceHudSettings settings, LiveFrameTelemetry sample, LivePerformanceHudUsage? usage, long now, double extraScale)
    {
        var normalized = settings.Normalized();
        extraScale = double.IsFinite(extraScale) ? Math.Clamp(extraScale, 1, 4) : 1;
        bool configurationChanged = normalized != _settings || usage != _usage || extraScale != _extraScale;
        var before = _history.Latest;
        _settings = normalized; _usage = usage; _extraScale = extraScale;
        _history.Update(sample, now); _history.Expire(now);
        if (configurationChanged || !ReferenceEquals(before, _history.Latest)) Rebuild();
    }

    internal void Tick(long now)
    {
        bool expired = _history.Expire(now);
        if (expired) Rebuild();
        else if (HasGraph && _history.Count > 0) InvalidateVisual();
    }

    internal void Clear()
    {
        _history.Clear(); _usage = null; _labels.Clear(); _seen.Clear(); _sensors = Array.Empty<string>(); InvalidateVisual();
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
        var rows = _settings.Detail == 2 ? Array.Empty<CoreOverlayRow>() : LivePerformanceCoreLook.Rows(_level, reading, _seen);
        _layout = LivePerformanceCoreLook.Layout(_level, rows.Count);
        double width = _layout.Width * _extraScale, height = _layout.Height * _extraScale;
        if (Width != width) Width = width;
        if (Height != height) Height = height;

        _labels.Clear();
        var fps = _layout.Fps;
        var number = Text(LivePerformanceCoreLook.Fps(reading.Fps), LivePerformanceCoreLook.FpsSize, Strong, TextBrush);
        double baseline = fps.Y + (fps.Height - number.Height) / 2;
        Add(number, TextBrush, fps.X, baseline);
        var unit = Text("FPS", LivePerformanceCoreLook.UnitSize, Strong, MutedBrush);
        double unitX = fps.X + number.WidthIncludingTrailingWhitespace + 6;
        double unitY = baseline + number.Baseline - unit.Baseline;
        Add(unit, MutedBrush, unitX, unitY);
        _fpsUnderline = new Rect(unitX, unitY + unit.Height + 1, Math.Max(unit.Width, 14), 2);
        if (_level == CoreOverlayLevel.Full) {
            var box = _layout.FrameTime;
            var ms = Text(LivePerformanceCoreLook.FrameTime(reading.FrameTimeMs), LivePerformanceCoreLook.ValueSize, Regular, TextBrush);
            Add(ms, TextBrush, box.X + box.Width - ms.Width, box.Y + (box.Height - ms.Height) / 2);
        }
        for (int i = 0; i < rows.Count && i < _layout.Rows.Count; i++) {
            var row = rows[i]; var at = _layout.Rows[i];
            var label = Text(row.Label, LivePerformanceCoreLook.LabelSize, Strong, MutedBrush);
            Add(label, MutedBrush, at.X, at.Y + (at.Height - label.Height) / 2);
            if (row.Detail.Length == 0) {
                var value = Text(row.Value, LivePerformanceCoreLook.ValueSize, Regular, TextBrush);
                Add(value, TextBrush, at.X + at.Width - value.Width, at.Y + (at.Height - value.Height) / 2);
            } else {
                double column = at.X + at.Width * 0.36;
                var value = Text(row.Value, LivePerformanceCoreLook.ValueSize, Regular, TextBrush);
                Add(value, TextBrush, Math.Max(at.X + label.Width + 6, column - value.Width), at.Y + (at.Height - value.Height) / 2);
                var detail = Text(row.Detail, LivePerformanceCoreLook.DetailSize, Regular, MutedBrush);
                Add(detail, MutedBrush, at.X + at.Width - detail.Width, at.Y + (at.Height - detail.Height) / 2);
            }
        }
        InvalidateVisual();
    }

    private FormattedText Text(string text, double size, Typeface face, Brush brush) =>
        new(text, CultureInfo.InvariantCulture, FlowDirection.LeftToRight, face, size, brush, VisualTreeHelper.GetDpi(this).PixelsPerDip);

    private void Add(FormattedText text, Brush fill, double x, double y)
    {
        Geometry shape = text.BuildGeometry(new Point(0, 0)); shape.Freeze();
        _labels.Add((shape, new(x, y), fill));
    }

    protected override void OnRender(DrawingContext drawing)
    {
        _drawAccounting.Measure(() => {
            drawing.PushTransform(new ScaleTransform(_extraScale, _extraScale));
            double half = LivePerformanceCoreLook.Border / 2;
            drawing.DrawRoundedRectangle(PanelBrush, HairlinePen,
                new Rect(half, half, _layout.Width - 2 * half, _layout.Height - 2 * half), LivePerformanceCoreLook.Radius, LivePerformanceCoreLook.Radius);
            drawing.DrawRectangle(AccentBrush, null, _fpsUnderline);
            foreach (var label in _labels) {
                drawing.PushTransform(new TranslateTransform(label.At.X, label.At.Y));
                drawing.DrawGeometry(label.Fill, null, label.Shape);
                drawing.Pop();
            }
            if (_layout.Graph is { } graph) DrawGraph(drawing, graph, Environment.TickCount64);
            drawing.Pop();
        }, DiagnosticsChanged);
    }

    private void DrawGraph(DrawingContext drawing, CoreOverlayBox box, long now)
    {
        drawing.DrawRoundedRectangle(TrackBrush, null, new Rect(box.X, box.Y, box.Width, box.Height), 6, 6);
        var times = new List<double>(_history.Count);
        foreach (var point in _history.Points) times.Add(point.Milliseconds);
        double maximum = LivePerformanceCoreLook.GraphCeiling(times);
        var graph = new StreamGeometry();
        bool first = true;
        using (var context = graph.Open()) {
            foreach (var point in _history.Points) {
                double age = now - point.Tick;
                if (age < 0 || age > LivePerformanceHudHistory.DurationMs) continue;
                var position = new Point(box.X + 4 + (box.Width - 8) * (1 - age / LivePerformanceHudHistory.DurationMs),
                    box.Y + box.Height - 4 - (box.Height - 8) * Math.Clamp(point.Milliseconds / maximum, 0, 1));
                if (first) { context.BeginFigure(position, false, false); first = false; }
                else context.LineTo(position, true, false);
            }
        }
        graph.Freeze();
        drawing.DrawGeometry(null, GraphPen, graph);
    }

    private static Brush FrozenBrush((byte A, byte R, byte G, byte B) c) { var brush = new SolidColorBrush(Color.FromArgb(c.A, c.R, c.G, c.B)); brush.Freeze(); return brush; }
    private static Pen FrozenPen(Brush brush, double width) { var pen = new Pen(brush, width); pen.Freeze(); return pen; }
}
