using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.18 (queue V29, approved): the timing of the mode-switch transitions, as pure decisions (no WPF), so
// MarkIII.Tests can check them on Linux. The drawing is ModeTransitionVisual.cs; the art is the boot's 2.5D Core mark
// (ModeTransitionArt.cs, from docs/eternal/brand/boot/layers) over Core's starfield (BootPreludeArt.Stars).
//
// The sequence is Gemini's (work/anim-mockups/gemini-transition-spec.txt), in "sequence seconds":
// - Into Gaming Mode: the emblem comes in dark; the crimson world sweeps once round the -16 degree orbit clockwise,
//   filling the orbit crimson behind it (0.25-1.60, ease-in-out cubic); the three outer blades light in turn, clockwise
//   from twelve o'clock (0.55-1.70, ease-out cubic), then the inner ring and the core pupil ignite to #FFF7F6; one
//   crimson shockwave (1.58-2.38, 1.05 to 2.30 times the lock's head); "GAMING MODE" (1.25-1.67); the stars speed up
//   gently (0.020 to 0.075 depth a second).
// - To Desktop, the inverse: it appears lit; the world sweeps back counter-clockwise, draining the crimson to platinum
//   (0.25-1.60), the blades dim in reverse, the pupil goes dark; "DESKTOP" in steel (0.65-1.10); the stars slow
//   (0.045 to 0.002).
// The owner's three changes (V29):
// 1. It never slows the switch. The full sequence plays only when the switch takes that long anyway: the pace is
//    planned from the last switch in the same direction (none yet: assume a quick one). A quick switch plays it
//    compressed to the floor (GamingFloor, DesktopFloor), so it is lit (or dark) by the earliest hand-off. If the
//    hand-off comes before a full-pace sequence is done, the rest catches up by the time the fade starts (never slower
//    than its own pace, never less than CatchUpMin). Past the sequence, while the switch still waits, the core breathes
//    (glow BreathLow to 1, BreathPeriod). The callers' 300 ms fade (HandoffFade) is the hand-off, from whatever frame.
// 2. Reduced motion (Windows' animation effects off, or Core's "Gaming Mode animation" off): a StaticFade crossfade to
//    the steady emblem and label; still stars, no sweep, no shockwave, no breathing.
// 3. The stars are Core's starfield (src/coreStarfield.ts, show profile), not a new set.
internal enum TransitionDirection { ToGaming, ToDesktop }

internal enum TransitionMotion { Full, Static }

internal enum TransitionPhase { Intro, Hold, Still }

internal readonly record struct TransitionSpan(double Begin, double Length)
{
	internal double End => Begin + Length;
	internal double Progress(double s) => Length <= 0 ? (s >= Begin ? 1 : 0) : Math.Clamp((s - Begin) / Length, 0, 1);
}

// One frame of the scene. Turn: where the world is, in turns clockwise from its resting place. Fill: how much of the
// orbit is crimson, in turns clockwise from the resting place (the world rides its head). Outer: the three outer
// blades in lighting order (clockwise from twelve o'clock), 0 dark to 1 lit; Inner: the inner ring; Core: the pupil.
// Glow: the reactor's glow (breathing included). Shock: the shockwave's radius (times the lock's head) and opacity.
internal readonly record struct TransitionFrame(
	double EmblemAlpha, double Turn, double Fill, double Outer0, double Outer1, double Outer2, double Inner, double Core, double Glow,
	double ShockRadius, double ShockAlpha, double LabelAlpha, double LabelRise, double StarSpeed)
{
	internal double Outer(int index) => index switch { 0 => Outer0, 1 => Outer1, 2 => Outer2, _ => throw new ArgumentOutOfRangeException(nameof(index)) };
}

internal static class ModeTransitionTimeline
{
	internal const int OuterBlades = 3;

	// The hand-off: the callers hide the surface with a 300 ms fade (ModeManager, SteamThemeStartupCover), which fades
	// the scene to black before Big Picture or the desktop shows.
	internal static readonly TimeSpan HandoffFade = TimeSpan.FromMilliseconds(300);

	// The quickest each switch can take before the hand-off starts: SteamThemeStartupCover's minimum with the default
	// GamingSplashSettings.MinVisibleMs (1200), and ModeManager's minVisibleMs for Desktop (700).
	internal static readonly TimeSpan GamingFloor = TimeSpan.FromMilliseconds(1200);
	internal static readonly TimeSpan DesktopFloor = TimeSpan.FromMilliseconds(700);

	// Reduced motion: the steady emblem and label crossfade in over this.
	internal static readonly TimeSpan StaticFade = TimeSpan.FromMilliseconds(250);

	// The shortest catch-up when the hand-off comes before a full-pace sequence is done (seconds).
	internal const double CatchUpMin = 0.35;

	// The wait: the core breathes between BreathLow and 1 every BreathPeriod seconds.
	internal const double BreathLow = 0.82, BreathPeriod = 1.8;
	// To Desktop the pupil rests as a faint ember (what breathes there).
	internal const double DesktopEmber = 0.18;

	// Into Gaming Mode (sequence seconds).
	internal static readonly TransitionSpan EmblemIn = new(0, 0.25);
	internal static readonly TransitionSpan Sweep = new(0.25, 1.35);
	internal const double BladesBegin = 0.55, BladeStagger = 0.30, BladeLight = 0.55;
	internal static readonly TransitionSpan Ignite = new(1.30, 0.40);
	internal static readonly TransitionSpan Shock = new(1.58, 0.80);
	internal const double ShockFrom = 1.05, ShockTo = 2.30;
	internal static readonly TransitionSpan GamingLabel = new(1.25, 0.42);
	internal const double GamingStarsFrom = 0.020, GamingStarsTo = 0.075;

	// To Desktop.
	internal static readonly TransitionSpan Appear = new(0, 0.15);
	internal static readonly TransitionSpan Drain = new(0.25, 1.35);
	internal const double DimBegin = 0.35, DimStagger = 0.30, DimLength = 0.50;
	internal static readonly TransitionSpan Douse = new(1.10, 0.50);
	internal static readonly TransitionSpan DesktopLabel = new(0.65, 0.45);
	internal const double DesktopStarsFrom = 0.045, DesktopStarsTo = 0.002;

	internal const double LabelRise = 10;

	internal static TransitionSpan Blade(TransitionDirection direction, int index)
	{
		if (index < 0 || index >= OuterBlades) throw new ArgumentOutOfRangeException(nameof(index));
		return direction == TransitionDirection.ToGaming
			? new(BladesBegin + index * BladeStagger, BladeLight)
			: new(DimBegin + (OuterBlades - 1 - index) * DimStagger, DimLength);
	}

	internal static TransitionMotion MotionFor(bool animationEnabled, bool systemAnimations) =>
		animationEnabled && systemAnimations ? TransitionMotion.Full : TransitionMotion.Static;

	internal static TimeSpan Floor(TransitionDirection direction) => direction == TransitionDirection.ToGaming ? GamingFloor : DesktopFloor;

	// The whole sequence at full pace (sequence seconds), and when it is lit (or dark).
	internal static double SequenceLength(TransitionDirection direction) =>
		direction == TransitionDirection.ToGaming ? Math.Max(Shock.End, Math.Max(Sweep.End, GamingLabel.End)) : Math.Max(Drain.End, Douse.End);

	internal static double SettledAt(TransitionDirection direction) => direction == TransitionDirection.ToGaming
		? Math.Max(Ignite.End, Math.Max(Blade(direction, OuterBlades - 1).End, Sweep.End))
		: Math.Max(Douse.End, Math.Max(Blade(direction, 0).End, Drain.End));

	// How fast the sequence plays (sequence seconds per second): full pace only when the last switch this way took at
	// least the whole sequence; otherwise compressed to the floor.
	internal static double PlannedRate(TransitionDirection direction, double? lastSwitchSeconds)
	{
		double length = SequenceLength(direction), floor = Floor(direction).TotalSeconds;
		return lastSwitchSeconds is { } last && double.IsFinite(last) && last >= length ? 1 : Math.Max(1, length / floor);
	}

	// When the power-up (or power-down) is complete, at the planned rate (wall seconds).
	internal static double IntroLength(TransitionDirection direction, TransitionMotion motion, double rate = 1) =>
		motion == TransitionMotion.Static ? StaticFade.TotalSeconds : SequenceLength(direction) / Math.Max(1, rate);

	// One frame at sequence time `s` (no breathing, no hand-off).
	internal static TransitionFrame Sequence(TransitionDirection direction, double s)
	{
		if (direction == TransitionDirection.ToGaming)
		{
			double sweep = CubicInOut(Sweep.Progress(s));
			double ignite = CubicOut(Ignite.Progress(s));
			double shock = Shock.Progress(s);
			double label = CubicOut(GamingLabel.Progress(s));
			return new TransitionFrame(
				CubicOut(EmblemIn.Progress(s)), sweep, sweep,
				CubicOut(Blade(direction, 0).Progress(s)), CubicOut(Blade(direction, 1).Progress(s)), CubicOut(Blade(direction, 2).Progress(s)),
				ignite, ignite, ignite,
				ShockFrom + (ShockTo - ShockFrom) * CubicOut(shock), shock > 0 && shock < 1 ? 1 - shock : 0,
				label, (1 - label) * LabelRise,
				GamingStarsFrom + (GamingStarsTo - GamingStarsFrom) * CubicInOut(Math.Clamp(s / SequenceLength(direction), 0, 1)));
		}
		double drain = CubicInOut(Drain.Progress(s));
		double douse = 1 - CubicOut(Douse.Progress(s));
		double word = CubicOut(DesktopLabel.Progress(s));
		return new TransitionFrame(
			CubicOut(Appear.Progress(s)), -drain, 1 - drain,
			1 - CubicOut(Blade(direction, 0).Progress(s)), 1 - CubicOut(Blade(direction, 1).Progress(s)), 1 - CubicOut(Blade(direction, 2).Progress(s)),
			douse, douse, DesktopEmber + (1 - DesktopEmber) * douse,
			0, 0, word, (1 - word) * LabelRise * 0.6,
			DesktopStarsFrom + (DesktopStarsTo - DesktopStarsFrom) * CubicOut(Math.Clamp(s / SequenceLength(direction), 0, 1)));
	}

	// The finished frame (what reduced motion shows, and what the sequence ends on).
	internal static TransitionFrame Settled(TransitionDirection direction) => Sequence(direction, SequenceLength(direction) + 1);

	// The core's breath, `seconds` after the sequence ended: 1 down to BreathLow and back every BreathPeriod.
	internal static double Breath(double seconds) =>
		seconds <= 0 ? 1 : BreathLow + (1 - BreathLow) * (0.5 + 0.5 * Math.Cos(seconds * 2 * Math.PI / BreathPeriod));

	internal static TransitionPhase PhaseAt(TransitionDirection direction, TransitionMotion motion, TimeSpan elapsed, double rate = 1)
	{
		if (motion == TransitionMotion.Static) return TransitionPhase.Still;
		return elapsed.TotalSeconds < IntroLength(direction, motion, rate) ? TransitionPhase.Intro : TransitionPhase.Hold;
	}

	// The blades' lighting order from their outlines (ModeTransitionArt.Blades): the outer three (farther from the
	// chamber's centre) clockwise from twelve o'clock, then the inner ring's. Returns indices into `blades`.
	internal static (int[] Outer, int[] Inner) BladeOrder(IReadOnlyList<string> blades, double cx, double cy)
	{
		var shapes = blades.Select((d, i) =>
		{
			var points = PathPoints(d);
			double x = points.Average(p => p.X), y = points.Average(p => p.Y);
			double radius = points.Average(p => Math.Sqrt((p.X - cx) * (p.X - cx) + (p.Y - cy) * (p.Y - cy)));
			double angle = (Math.Atan2(x - cx, -(y - cy)) * 180 / Math.PI + 360) % 360;
			return (Index: i, Radius: radius, Angle: angle);
		}).ToArray();
		double split = shapes.Select(s => s.Radius).OrderBy(r => r).ToArray() is { Length: > 0 } sorted ? (sorted[0] + sorted[^1]) / 2 : 0;
		int[] Order(IEnumerable<(int Index, double Radius, double Angle)> set) => set.OrderBy(s => s.Angle).Select(s => s.Index).ToArray();
		return (Order(shapes.Where(s => s.Radius >= split)), Order(shapes.Where(s => s.Radius < split)));
	}

	// Core's starfield on the boot's stage (src/coreStarfield.ts, show profile: the same seeded stars, projection, sizes,
	// brightness and twinkle as BootPreludeTimeline.Stars), at field depth `depth` and twinkle clock `seconds`. The
	// transition flies it at its own speed, so it takes the depth rather than deriving it from the clock.
	internal const double StageWidth = 1600, StageHeight = 900;

	internal readonly record struct TransitionStar(double X, double Y, double Radius, double Alpha, int Kind);

	internal static IEnumerable<TransitionStar> Stars(double depth, double seconds)
	{
		double zoff = (depth % 1 + 1) % 1, f = Math.Min(StageWidth, StageHeight) * BootPreludeArt.StarFocal;
		foreach (var s in BootPreludeArt.Stars)
		{
			double z = Math.Max(BootPreludeArt.StarMinZ, ((s.Z - zoff) % 1 + 1) % 1);
			double x = StageWidth / 2 + (s.X - 0.5) * f / z, y = StageHeight / 2 + (s.Y - 0.5) * f / z;
			if (x < -10 || x > StageWidth + 10 || y < -10 || y > StageHeight + 10) continue;
			bool red = s.Kind == 1;
			double r = Math.Max(BootPreludeArt.StarMinRadius, (1 - z) * (red ? BootPreludeArt.StarRadiusRed : BootPreludeArt.StarRadius)) * (s.Soft ? 2.1 : 1);
			double twinkle = s.Twinkle < 0 ? 1 : 0.78 + 0.22 * Math.Sin(seconds * 2.1 + s.Twinkle);
			double a = Math.Min(1, (1 - z) * BootPreludeArt.StarAlphaRamp) * (red ? BootPreludeArt.StarAlphaRed : BootPreludeArt.StarAlpha) * twinkle * (s.Soft ? 0.42 : 1);
			yield return new TransitionStar(x, y, r, a, s.Kind);
		}
	}

	// The end points of an absolute SVG path made of M, L, A and Z (an arc's radii and flags are not points).
	internal static (double X, double Y)[] PathPoints(string data)
	{
		var points = new List<(double X, double Y)>();
		var numbers = new List<double>();
		char command = ' ';
		void Flush()
		{
			int size = command switch { 'M' or 'L' => 2, 'A' => 7, _ => 0 };
			for (int at = 0; size > 0 && at + size <= numbers.Count; at += size) points.Add((numbers[at + size - 2], numbers[at + size - 1]));
			numbers.Clear();
		}
		foreach (Match token in Regex.Matches(data, @"[A-Za-z]|-?\d*\.?\d+(?:[eE][-+]?\d+)?"))
		{
			if (char.IsLetter(token.Value[0])) { Flush(); command = char.ToUpperInvariant(token.Value[0]); }
			else numbers.Add(double.Parse(token.Value, CultureInfo.InvariantCulture));
		}
		Flush();
		return points.ToArray();
	}

	internal static double CubicInOut(double t)
	{
		t = Math.Clamp(t, 0, 1);
		return t < 0.5 ? 4 * t * t * t : 1 - Math.Pow(-2 * t + 2, 3) / 2;
	}

	internal static double CubicOut(double t)
	{
		t = Math.Clamp(t, 0, 1);
		return 1 - Math.Pow(1 - t, 3);
	}
}

// The scene's clock: wall seconds since the first frame to sequence seconds, with the hand-off's catch-up, the breath
// and the reduced-motion crossfade. Pure (the visual reads it once a frame).
internal sealed class TransitionClock
{
	private double? _readyAt, _readySequence, _catchUpEnd;

	internal TransitionDirection Direction { get; }
	internal TransitionMotion Motion { get; }
	internal double Rate { get; }

	internal TransitionClock(TransitionDirection direction, TransitionMotion motion, double rate)
	{
		Direction = direction;
		Motion = motion;
		Rate = double.IsFinite(rate) ? Math.Max(1, rate) : 1;
	}

	internal double Length => ModeTransitionTimeline.SequenceLength(Direction);

	// The switch is ready at `at` (wall seconds); its hand-off fade starts at `handoffAt` (not before the floor). The rest of
	// the sequence catches up by then: never slower than its own pace, never in less than CatchUpMin.
	internal void Ready(double at, double handoffAt)
	{
		if (_readyAt is not null || !double.IsFinite(at)) return;
		double s = SequenceAt(at), remaining = Length - s;
		_readyAt = at;
		_readySequence = s;
		if (remaining <= 0) return;
		double ownPace = remaining / Rate, window = Math.Max(handoffAt - at, ModeTransitionTimeline.CatchUpMin);
		_catchUpEnd = at + Math.Min(ownPace, window);
	}

	internal double SequenceAt(double t)
	{
		t = Math.Max(0, t);
		if (_readyAt is { } r && _catchUpEnd is { } e && t >= r)
			return t >= e ? Length : _readySequence!.Value + (Length - _readySequence.Value) * (t - r) / (e - r);
		return Math.Min(Length, t * Rate);
	}

	// When the sequence ended (wall seconds).
	internal double DoneAt => _readyAt is not null && _catchUpEnd is { } e ? e : Length / Rate;

	internal TransitionFrame FrameAt(double t)
	{
		if (Motion == TransitionMotion.Static)
		{
			var still = ModeTransitionTimeline.Settled(Direction);
			double k = Math.Clamp(t / ModeTransitionTimeline.StaticFade.TotalSeconds, 0, 1);
			return still with { EmblemAlpha = k, LabelAlpha = k, LabelRise = 0, ShockAlpha = 0, StarSpeed = 0 };
		}
		var frame = ModeTransitionTimeline.Sequence(Direction, SequenceAt(t));
		double breath = ModeTransitionTimeline.Breath(t - DoneAt);
		return breath < 1 ? frame with { Glow = frame.Glow * breath } : frame;
	}
}

// What the last switch in each direction took (this agent process), to plan the next one's pace.
internal static class ModeTransitionPace
{
	private static readonly object Sync = new();
	private static double? _gaming, _desktop;

	internal static double? Last(TransitionDirection direction) { lock (Sync) return direction == TransitionDirection.ToGaming ? _gaming : _desktop; }

	internal static void Remember(TransitionDirection direction, double seconds)
	{
		if (!double.IsFinite(seconds) || seconds < 0) return;
		lock (Sync) { if (direction == TransitionDirection.ToGaming) _gaming = seconds; else _desktop = seconds; }
	}
}
