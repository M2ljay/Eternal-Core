using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using GamingMode.Models;

namespace GamingMode.Services;

internal static class ModeTransitionVisual
{
    internal static string ResolveLanguage(string? fallback)
    {
        // Playhub's language is authoritative, including changes made since agent startup.
        string path = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Playhub", "settings.json");
        foreach (string candidate in new[] { path, path + ".bak" })
        {
            try
            {
                using var document = JsonDocument.Parse(File.ReadAllText(candidate));
                if (document.RootElement.ValueKind != JsonValueKind.Object) continue;
                foreach (var property in document.RootElement.EnumerateObject())
                    if (property.Name.Equals("Language", StringComparison.OrdinalIgnoreCase) && property.Value.ValueKind == JsonValueKind.String)
                        return Normalize(property.Value.GetString());
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            catch (JsonException) { }
        }
        return Normalize(fallback);
    }

    private static string Normalize(string? language)
    {
        if (string.IsNullOrWhiteSpace(language) || language.Equals("auto", StringComparison.OrdinalIgnoreCase))
            language = CultureInfo.CurrentUICulture.TwoLetterISOLanguageName;
        return language.Trim().ToLowerInvariant().Split('-', '_')[0];
    }

    internal static string Title(ModeKind mode, string language)
    {
        bool gaming = mode == ModeKind.Gaming;
        return Normalize(language) switch
        {
            "it" => gaming ? "Passaggio a Gaming Mode" : "Passaggio a Desktop Mode",
            "es" => gaming ? "Cambiando a Gaming Mode" : "Cambiando a Desktop Mode",
            "fr" => gaming ? "Passage en Gaming Mode" : "Passage en Desktop Mode",
            "de" => gaming ? "Wechsel zu Gaming Mode" : "Wechsel zu Desktop Mode",
            "pt" => gaming ? "Mudando para Gaming Mode" : "Mudando para Desktop Mode",
            "uk" or "ua" => gaming ? "Перехід до Gaming Mode" : "Перехід до Desktop Mode",
            "zh" => gaming ? "正在切换到游戏模式" : "正在切换到桌面模式",
            "ja" => gaming ? "ゲーミングモードに切り替え中" : "デスクトップモードに切り替え中",
            "ko" => gaming ? "게이밍 모드로 전환 중" : "데스크톱 모드로 전환 중",
            "hi" => gaming ? "Gaming Mode में जा रहे हैं" : "Desktop Mode में जा रहे हैं",
            "ru" => gaming ? "Переход в Gaming Mode" : "Переход в Desktop Mode",
            _ => gaming ? "Switching to Gaming Mode" : "Switching to Desktop Mode"
        };
    }

    // The label under the emblem: "GAMING MODE" or "DESKTOP" (Core's words in the agent's 12 languages, in capitals).
    internal static string Subtitle(ModeKind mode, string? language) =>
        CoreText.Get(language, mode == ModeKind.Gaming ? "transition.gaming" : "transition.desktop");

    internal static string Label(ModeKind mode, string? language) => Subtitle(mode, language).ToUpper(CultureInfo.InvariantCulture);

    // Eternal Core 3.4.18 (queue V29): the boot's 2.5D Core mark over Core's starfield (ModeTransitionTimeline.cs has the
    // timing and the reasons). The full sentence ("Switching to Gaming Mode") stays as the screen-reader name. Reduced
    // motion: Windows' animation effects off, or Core's "Gaming Mode animation" off.
    internal static FrameworkElement Create(ModeKind mode, string? language, GamingSplashSettings? settings = null)
    {
        string resolved = ResolveLanguage(language);
        var direction = mode == ModeKind.Gaming ? TransitionDirection.ToGaming : TransitionDirection.ToDesktop;
        var motion = ModeTransitionTimeline.MotionFor(settings?.AnimationEnabled != false, SystemParameters.ClientAreaAnimation);
        double rate = ModeTransitionTimeline.PlannedRate(direction, ModeTransitionPace.Last(direction));
        return new ModeTransitionScene(direction, motion, rate, Label(mode, resolved), Title(mode, resolved)).Root;
    }

    // The switch is ready: the hand-off fade starts `fadeStartsIn` from now (SplashScreenService.HideAsync). The rest of
    // the sequence catches up by then, and the switch's length plans the next one's pace.
    internal static void Ready(object? content, TimeSpan fadeStartsIn)
    {
        if (content is FrameworkElement { Tag: ModeTransitionScene scene }) scene.Ready(fadeStartsIn);
    }
}

// The scene: Core's starfield filling the screen (the boot's 1600 x 900 stage, like the boot prelude) and, on a 1920 x
// 1080 canvas scaled to fit, the 2.5D mark and its label. Drawn every frame from TransitionClock while it shows.
internal sealed class ModeTransitionScene
{
    private readonly TransitionClock _clock;
    private readonly Stopwatch _watch = new();
    private readonly TransitionStarsVisual _stars = new();
    private readonly TransitionEmblemVisual _emblem;
    private double _last;
    private bool _running;

    internal Grid Root { get; }
    internal TransitionDirection Direction { get; }
    internal TransitionMotion Motion => _clock.Motion;

    internal ModeTransitionScene(TransitionDirection direction, TransitionMotion motion, double rate, string label, string title)
    {
        Direction = direction;
        _clock = new TransitionClock(direction, motion, rate);
        _emblem = new TransitionEmblemVisual(direction, label);
        Root = new Grid
        {
            Background = Brushes.Black, ClipToBounds = true, IsHitTestVisible = false, Tag = this,
            Children =
            {
                // Stars cover the whole screen whatever its shape; the mark keeps its proportions.
                new Viewbox { Stretch = Stretch.UniformToFill, Child = _stars },
                new Viewbox { Stretch = Stretch.Uniform, Child = _emblem },
            }
        };
        AutomationProperties.SetName(Root, title);
        // The first frame, before anything runs: what a frozen dispatcher would show.
        Apply(0, 0);
        Root.Loaded += (_, _) => Begin();
        Root.Unloaded += (_, _) => End();
    }

    internal void Ready(TimeSpan fadeStartsIn)
    {
        double now = _watch.Elapsed.TotalSeconds;
        _clock.Ready(now, now + Math.Max(0, fadeStartsIn.TotalSeconds));
        if (_clock.Motion == TransitionMotion.Full) ModeTransitionPace.Remember(Direction, now + Math.Max(0, fadeStartsIn.TotalSeconds));
    }

    private void Begin()
    {
        if (_running) return;
        _running = true;
        _watch.Start();
        CompositionTarget.Rendering += OnRendering;
    }

    private void End()
    {
        if (!_running) return;
        _running = false;
        CompositionTarget.Rendering -= OnRendering;
        _watch.Stop();
    }

    private void OnRendering(object? sender, EventArgs e)
    {
        double t = _watch.Elapsed.TotalSeconds, dt = Math.Clamp(t - _last, 0, 0.25);
        _last = t;
        Apply(t, dt);
        // Reduced motion: once the crossfade is done nothing moves; stop asking for frames.
        if (_clock.Motion == TransitionMotion.Static && t > ModeTransitionTimeline.StaticFade.TotalSeconds + 0.1) End();
    }

    private void Apply(double t, double dt)
    {
        var frame = _clock.FrameAt(t);
        _stars.Step(dt, frame.StarSpeed, t, _clock.Motion == TransitionMotion.Full);
        _emblem.Frame = frame;
        _stars.InvalidateVisual();
        _emblem.InvalidateVisual();
    }
}

// Core's starfield (src/coreStarfield.ts, show profile; BootPreludeArt carries the stars), flown at the transition's
// own speed (depth a second) on the boot's stage.
internal sealed class TransitionStarsVisual : FrameworkElement
{
    private static readonly SolidColorBrush[] Palette = Array.ConvertAll(BootPreludeArt.StarColours, rgb =>
    {
        var parts = rgb.Split(',');
        var brush = new SolidColorBrush(Color.FromRgb(byte.Parse(parts[0], CultureInfo.InvariantCulture), byte.Parse(parts[1], CultureInfo.InvariantCulture), byte.Parse(parts[2], CultureInfo.InvariantCulture)));
        brush.Freeze();
        return brush;
    });
    private double _depth, _seconds;

    internal TransitionStarsVisual()
    {
        Width = ModeTransitionTimeline.StageWidth; Height = ModeTransitionTimeline.StageHeight; IsHitTestVisible = false;
    }

    internal void Step(double dt, double speed, double seconds, bool moving)
    {
        if (moving) _depth = ((_depth + dt * speed) % 1 + 1) % 1;
        _seconds = moving ? seconds : 0;
    }

    protected override void OnRender(DrawingContext dc)
    {
        foreach (var star in ModeTransitionTimeline.Stars(_depth, _seconds))
        {
            dc.PushOpacity(Math.Clamp(star.Alpha, 0, 1));
            dc.DrawEllipse(Palette[star.Kind], null, new Point(star.X, star.Y), star.Radius, star.Radius);
            dc.Pop();
        }
    }
}

// The 2.5D mark (ModeTransitionArt: the boot's layers, 200 units) at the approved mock-up's place and size on a 1920 x
// 1080 canvas, and the label under it in Core's display face. Everything is vector, drawn per frame.
internal sealed class TransitionEmblemVisual : FrameworkElement
{
    private const double CanvasWidth = 1920, CanvasHeight = 1080;
    // Mark V: the keyhole mark's centre (128, 136 in its 256-unit space) at (960, 450), 1.6 px a unit (its orbit as wide
    // as the 3.4.18 mock-up's); the label's top at 618.
    private const double MarkX = 128, MarkY = 136, Unit = 1.6, CentreX = 960, CentreY = 450, LabelTop = 618, LabelSize = 36, LabelTracking = 0.2;
    // The keyhole's head (its round top's outer radius), what the shockwave's radius is measured in.
    private const double HeadRadius = 61.08;

    private static readonly Color Crimson = Color.FromRgb(0xE0, 0x31, 0x4A);
    private static readonly Color Gunmetal = Color.FromRgb(0x3A, 0x3F, 0x46);
    private static readonly Color Pupil = Color.FromRgb(0xFF, 0xF7, 0xF6);
    private static readonly Geometry BackShape = Minus(Path(ModeTransitionArt.Back), Path(ModeTransitionArt.BackHole));
    private static readonly Geometry LockShape = Minus(Path(ModeTransitionArt.Lock), Union(Path(ModeTransitionArt.LockGap),
        new EllipseGeometry(new Point(ModeTransitionArt.ChamberX, ModeTransitionArt.ChamberY), ModeTransitionArt.ChamberHole, ModeTransitionArt.ChamberHole)));
    private static readonly Geometry FrontShape = Path(ModeTransitionArt.Front);
    // The keyhole is open: its outline is filled black first (the master's #occluder), so no star shows through it.
    private static readonly Geometry Occluder = Path(ModeTransitionArt.Lock);
    private static readonly Geometry[] BladeShapes = Array.ConvertAll(ModeTransitionArt.Blades, Path);
    private static readonly (int[] Outer, int[] Inner) Order = ModeTransitionTimeline.BladeOrder(ModeTransitionArt.Blades, ModeTransitionArt.ChamberX, ModeTransitionArt.ChamberY);

    // The family mark's platinum and the orbit's finishes (as the 3.4.18 mock-up draws them; Mark V keeps them), and
    // the same finishes in crimson for the charged orbit.
    private static readonly Brush Head = Linear(0.20, 0.05, 0.82, 0.95, ("#FFFFFF", 0), ("#E5ECF5", 0.32), ("#BFCAD9", 0.68), ("#8795AA", 1));
    // v6.1 polish (3.5.7): the orbit's near half is one neutral machined silver (R = G = B), the same on every branch.
    private static readonly Brush FrontFinish = Linear(0, 0, 1, 0.15, ("#9A9A9A", 0), ("#FFFFFF", 0.42), ("#DEDEDE", 0.72), ("#8C8C8C", 1));
    private static readonly Brush BackFinish = Linear(0, 0, 1, 0, ("#5D687A", 0), ("#9BA8BB", 0.5), ("#6E7A8E", 1));
    private static readonly Brush FrontCharged = Linear(0, 0, 1, 0.15, ("#9E1A2C", 0), ("#FF8B9B", 0.42), ("#E0314A", 0.72), ("#8E1426", 1));
    private static readonly Brush BackCharged = Linear(0, 0, 1, 0, ("#5E0E19", 0), ("#A8243A", 0.5), ("#6E1220", 1));
    private static readonly Brush World = Radial(("#FFFFFF", 0), ("#FF8B9B", 0.22), ("#E0314A", 0.62), ("#7F1222", 1));
    private static readonly Brush Chamber = Solid(Color.FromRgb(0x14, 0x07, 0x0B));
    private static readonly Brush Shadow = Solid(Color.FromArgb(0xB3, 0x02, 0x03, 0x07));
    private static readonly Brush RedGlow = Glow(Crimson), WhiteGlow = Glow(Colors.White);

    private readonly Brush _labelBrush;
    private readonly string _label;
    private FormattedText[]? _glyphs;
    private double _glyphsDpi;

    internal TransitionFrame Frame { get; set; }
    internal string Label => _label;

    internal TransitionEmblemVisual(TransitionDirection direction, string label)
    {
        Width = CanvasWidth; Height = CanvasHeight; IsHitTestVisible = false;
        _label = label ?? "";
        // Gaming Mode in platinum, Desktop in steel.
        _labelBrush = Solid(direction == TransitionDirection.ToGaming ? Color.FromRgb(0xD6, 0xDC, 0xE4) : Color.FromRgb(0x9A, 0xA4, 0xAE));
    }

    protected override void OnRender(DrawingContext dc)
    {
        var f = Frame;
        if (f.EmblemAlpha > 0.001) DrawMark(dc, f);
        if (f.LabelAlpha > 0.001) DrawLabel(dc, f);
    }

    private void DrawMark(DrawingContext dc, TransitionFrame f)
    {
        dc.PushTransform(new MatrixTransform(Unit, 0, 0, Unit, CentreX - MarkX * Unit, CentreY - MarkY * Unit));
        dc.PushOpacity(Math.Clamp(f.EmblemAlpha, 0, 1));

        // Where the world is on the orbit, and the gap it cuts in the orbit wherever it goes.
        double t = ModeTransitionArt.WorldT + 2 * Math.PI * f.Turn;
        Point world = OrbitPoint(t, 1);
        bool far = Math.Sin(t) < 0;
        var outsideGap = Minus(new RectangleGeometry(new Rect(-60, -60, 400, 400)), new EllipseGeometry(world, ModeTransitionArt.WorldGap, ModeTransitionArt.WorldGap));
        Geometry? charged = f.Fill >= 0.999 ? null : f.Fill <= 0.001 ? Geometry.Empty : Wedge(ModeTransitionArt.WorldT, f.Fill);

        // The orbit's far half, platinum, and its crimson charge.
        dc.PushClip(outsideGap);
        dc.DrawGeometry(BackFinish, null, BackShape);
        DrawCharged(dc, BackCharged, BackShape, charged);
        dc.Pop();
        if (far) DrawWorld(dc, world);

        // The open platinum keyhole with its drop shadow, over its black occluder.
        dc.DrawGeometry(Brushes.Black, null, Occluder);
        DrawShadowed(dc, Head, LockShape);

        // The reactor: the chamber, its crimson glow, the blades, the pupil and its white glow.
        var chamber = new Point(ModeTransitionArt.ChamberX, ModeTransitionArt.ChamberY);
        dc.DrawEllipse(Chamber, null, chamber, ModeTransitionArt.ChamberRadius, ModeTransitionArt.ChamberRadius);
        double glow = Math.Clamp(f.Glow, 0, 1);
        if (glow > 0.01) { dc.PushOpacity(0.55 * glow); dc.DrawEllipse(RedGlow, null, chamber, 9.7, 9.7); dc.Pop(); }
        for (int i = 0; i < Order.Outer.Length; i++) dc.DrawGeometry(Solid(Mix(Gunmetal, Crimson, f.Outer(i))), null, BladeShapes[Order.Outer[i]]);
        var inner = Solid(Mix(Gunmetal, Crimson, f.Inner));
        foreach (int index in Order.Inner) dc.DrawGeometry(inner, null, BladeShapes[index]);
        dc.DrawEllipse(Solid(Mix(Gunmetal, Pupil, f.Core)), null, chamber, ModeTransitionArt.CoreRadius, ModeTransitionArt.CoreRadius);
        if (glow > 0.01) { dc.PushOpacity(0.55 * glow); dc.DrawEllipse(WhiteGlow, null, chamber, 5.2, 5.2); dc.Pop(); }

        // The orbit's near half over the lock, and its charge.
        dc.PushClip(outsideGap);
        DrawShadowed(dc, FrontFinish, FrontShape);
        DrawCharged(dc, FrontCharged, FrontShape, charged);
        dc.Pop();
        if (!far) DrawWorld(dc, world);

        // One crimson shockwave from the reactor.
        if (f.ShockAlpha > 0.001)
        {
            var pen = new Pen(Solid(Crimson), 1.6);
            pen.Freeze();
            double radius = f.ShockRadius * HeadRadius;
            dc.PushOpacity(Math.Clamp(f.ShockAlpha, 0, 1));
            dc.DrawEllipse(null, pen, chamber, radius, radius);
            dc.Pop();
        }
        dc.Pop();
        dc.Pop();
    }

    private static void DrawCharged(DrawingContext dc, Brush brush, Geometry shape, Geometry? charged)
    {
        if (charged is null) { dc.DrawGeometry(brush, null, shape); return; }
        if (charged.IsEmpty()) return;
        dc.PushClip(charged);
        dc.DrawGeometry(brush, null, shape);
        dc.Pop();
    }

    private static void DrawShadowed(DrawingContext dc, Brush brush, Geometry shape)
    {
        dc.PushTransform(new TranslateTransform(0, 1.6));
        dc.PushOpacity(0.55);
        dc.DrawGeometry(Shadow, null, shape);
        dc.Pop();
        dc.Pop();
        dc.DrawGeometry(brush, null, shape);
    }

    private static void DrawWorld(DrawingContext dc, Point at) => dc.DrawEllipse(World, null, at, ModeTransitionArt.WorldRadius, ModeTransitionArt.WorldRadius);

    // Capitals in Core's display face, tracked 0.2 em, centred under the mark.
    private void DrawLabel(DrawingContext dc, TransitionFrame f)
    {
        double dpi = VisualTreeHelper.GetDpi(this).PixelsPerDip;
        if (_glyphs is null || _glyphsDpi != dpi)
        {
            var typeface = new Typeface(CoreDisplayFont.Family, FontStyles.Normal, FontWeights.SemiBold, FontStretches.Normal);
            var glyphs = new List<FormattedText>();
            foreach (var element in EnumerateGraphemes(_label))
                glyphs.Add(new FormattedText(element, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, typeface, LabelSize, _labelBrush, dpi));
            _glyphs = glyphs.ToArray();
            _glyphsDpi = dpi;
        }
        double tracking = LabelSize * LabelTracking, width = 0;
        foreach (var glyph in _glyphs) width += glyph.WidthIncludingTrailingWhitespace + tracking;
        width -= _glyphs.Length > 0 ? tracking : 0;
        double x = CentreX - width / 2, y = LabelTop + f.LabelRise;
        dc.PushOpacity(Math.Clamp(f.LabelAlpha, 0, 1));
        foreach (var glyph in _glyphs)
        {
            dc.DrawText(glyph, new Point(x, y));
            x += glyph.WidthIncludingTrailingWhitespace + tracking;
        }
        dc.Pop();
    }

    private static IEnumerable<string> EnumerateGraphemes(string text)
    {
        var elements = StringInfo.GetTextElementEnumerator(text);
        while (elements.MoveNext()) yield return elements.GetTextElement();
    }

    // A point on the orbit's centre line (scale 1) or on a larger copy of it (the charge's wedge reaches past the band).
    private static Point OrbitPoint(double t, double scale)
    {
        double rot = ModeTransitionArt.OrbitRotation * Math.PI / 180, x = scale * ModeTransitionArt.OrbitRx * Math.Cos(t), y = scale * ModeTransitionArt.OrbitRy * Math.Sin(t);
        return new Point(ModeTransitionArt.OrbitX + x * Math.Cos(rot) - y * Math.Sin(rot), ModeTransitionArt.OrbitY + x * Math.Sin(rot) + y * Math.Cos(rot));
    }

    // The charged part of the orbit: a wedge from the orbit's centre, clockwise from `from` for `turns` turns.
    private static Geometry Wedge(double from, double turns)
    {
        int steps = Math.Max(2, (int)Math.Ceiling(96 * turns));
        var points = new List<Point>(steps + 1);
        for (int i = 0; i <= steps; i++) points.Add(OrbitPoint(from + 2 * Math.PI * turns * i / steps, 1.9));
        var geometry = new StreamGeometry { FillRule = FillRule.Nonzero };
        using (var context = geometry.Open())
        {
            context.BeginFigure(new Point(ModeTransitionArt.OrbitX, ModeTransitionArt.OrbitY), true, true);
            context.PolyLineTo(points, false, false);
        }
        geometry.Freeze();
        return geometry;
    }

    private static Geometry Path(string data)
    {
        var geometry = Geometry.Parse("F1 " + data);
        geometry.Freeze();
        return geometry;
    }

    private static Geometry Minus(Geometry a, Geometry b)
    {
        var geometry = new CombinedGeometry(GeometryCombineMode.Exclude, a, b);
        geometry.Freeze();
        return geometry;
    }

    private static Geometry Union(Geometry a, Geometry b)
    {
        var geometry = new GeometryGroup { FillRule = FillRule.Nonzero };
        geometry.Children.Add(a);
        geometry.Children.Add(b);
        geometry.Freeze();
        return geometry;
    }

    private static Color Hex(string value) => (Color)ColorConverter.ConvertFromString(value);

    private static Color Mix(Color a, Color b, double k)
    {
        k = Math.Clamp(k, 0, 1);
        byte Lerp(byte x, byte y) => (byte)Math.Round(x + (y - x) * k);
        return Color.FromRgb(Lerp(a.R, b.R), Lerp(a.G, b.G), Lerp(a.B, b.B));
    }

    private static SolidColorBrush Solid(Color color)
    {
        var brush = new SolidColorBrush(color);
        brush.Freeze();
        return brush;
    }

    private static Brush Linear(double x1, double y1, double x2, double y2, params (string Colour, double At)[] stops)
    {
        var gradient = new GradientStopCollection();
        foreach (var (colour, at) in stops) gradient.Add(new GradientStop(Hex(colour), at));
        var brush = new LinearGradientBrush(gradient, new Point(x1, y1), new Point(x2, y2));
        brush.Freeze();
        return brush;
    }

    private static Brush Radial(params (string Colour, double At)[] stops)
    {
        var gradient = new GradientStopCollection();
        foreach (var (colour, at) in stops) gradient.Add(new GradientStop(Hex(colour), at));
        var brush = new RadialGradientBrush(gradient) { GradientOrigin = new Point(0.34, 0.30), Center = new Point(0.34, 0.30), RadiusX = 0.68, RadiusY = 0.68 };
        brush.Freeze();
        return brush;
    }

    // A soft round glow (the mock-up's blurred circles): opaque at the centre, gone at the edge.
    private static Brush Glow(Color colour)
    {
        var brush = new RadialGradientBrush(new GradientStopCollection
        {
            new GradientStop(colour, 0), new GradientStop(Color.FromArgb(0x99, colour.R, colour.G, colour.B), 0.45), new GradientStop(Color.FromArgb(0, colour.R, colour.G, colour.B), 1),
        });
        brush.Freeze();
        return brush;
    }
}

// Core's display face (Rajdhani SemiBold, SIL OFL 1.1; the plugin's subset as TrueType, Assets/core-display.ttf, written
// by tools/gen-core-marks.mjs) for the label. WPF reads fonts from files: the embedded copy is written once to the
// temporary folder. Anything missing falls back to Segoe UI Semibold (also for the scripts the subset lacks).
internal static class CoreDisplayFont
{
    private const string Fallback = "Segoe UI Semibold";
    private static FontFamily? _family;

    internal static FontFamily Family => _family ??= Load();

    private static FontFamily Load()
    {
        try
        {
            using var stream = typeof(CoreDisplayFont).Assembly.GetManifestResourceStream("GamingMode.CoreDisplay.ttf");
            if (stream is null) return new FontFamily(Fallback);
            string folder = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "Core");
            Directory.CreateDirectory(folder);
            string name = $"core-display-{stream.Length}.ttf", path = System.IO.Path.Combine(folder, name);
            if (!File.Exists(path) || new FileInfo(path).Length != stream.Length)
            {
                string part = path + "." + Environment.ProcessId + ".tmp";
                using (var file = File.Create(part)) stream.CopyTo(file);
                File.Move(part, path, overwrite: true);
            }
            return new FontFamily(new Uri(folder + System.IO.Path.DirectorySeparatorChar), $"./{name}#Rajdhani, ./{name}#Rajdhani SemiBold, {Fallback}");
        }
        catch (Exception) { return new FontFamily(Fallback); }
    }
}
