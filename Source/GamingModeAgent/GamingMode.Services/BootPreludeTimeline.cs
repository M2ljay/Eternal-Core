using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.Json;

namespace GamingMode.Services;

// Eternal Core Mark IV form (3.4.6): the boot sequence's prelude, the part the agent draws before Big Picture exists
// (docs/eternal/CORE-UI.md, "Boot sequence"). The sequence is one continuous 6.6 s vector frame (the master:
// docs/eternal/brand/gemini-boot-sequence-2026-12-04.html, ported to the plugin's coreBootTimeline.ts). The agent draws
// its first HandoffAt seconds: the stars and the white four-point spark scaling in (easeOutExpo) and turning; then it
// holds that frame, the stars still drifting, until Big Picture is ready. Core's plugin holds the very same frame over
// Big Picture (the same seeded stars, placed by the cue's clock) and plays the rest from it; BootHandoff carries the
// cue. Same numbers as coreBootTimeline.ts (tests on both sides pin them). Pure: no WPF; BootSequenceVisual.cs draws it.
internal static class BootPreludeTimeline
{
	// The spark at its fullest: scaled in, turned 14 degrees, nothing else on screen (coreBootTimeline.ts HANDOFF_AT).
	internal const double HandoffAt = 0.42;
	internal const double Length = HandoffAt;
	internal const double ReducedLength = HandoffAt;
	// The stage (the master's 1600 x 900) and where the spark stands on it.
	internal const double StageWidth = 1600, StageHeight = 900, SparkX = 800, SparkY = 412;
	internal const double SparkIn0 = 0.04, SparkIn1 = 0.34, SparkTurn = 14;

	internal sealed record Frame(double SparkOpacity, double SparkRotate, double SparkScale);

	internal static double Range(double t, double a, double b) => Math.Clamp((t - a) / (b - a), 0, 1);
	internal static double EaseOutExpo(double x) => x >= 1 ? 1 : 1 - Math.Pow(2, -10 * x);

	internal static Frame At(double time, bool reduced = false)
	{
		double t = Math.Clamp(time, 0, HandoffAt);
		// Reduced motion: no movement, the spark only fades in where it will hold.
		if (reduced) return new Frame(Range(t, 0, HandoffAt), SparkTurn, 1);
		double sIn = EaseOutExpo(Range(t, SparkIn0, SparkIn1));
		return new Frame(sIn, sIn * SparkTurn, sIn);
	}

	// Core's starfield at `seconds` since the sky began (src/coreStarfield.ts, show profile; BootPreludeArt carries the
	// stars): where each star stands on the stage, how large and how bright.
	internal readonly record struct StarDot(double X, double Y, double Radius, double Alpha, int Kind, bool Soft);

	internal static IEnumerable<StarDot> Stars(double seconds)
	{
		double zoff = ((seconds * BootPreludeArt.StarSpeed) % 1 + 1) % 1, f = Math.Min(StageWidth, StageHeight) * BootPreludeArt.StarFocal;
		foreach (var s in BootPreludeArt.Stars)
		{
			double z = Math.Max(BootPreludeArt.StarMinZ, ((s.Z - zoff) % 1 + 1) % 1);
			double x = StageWidth / 2 + (s.X - 0.5) * f / z, y = StageHeight / 2 + (s.Y - 0.5) * f / z;
			if (x < -10 || x > StageWidth + 10 || y < -10 || y > StageHeight + 10) continue;
			bool red = s.Kind == 1;
			double r = Math.Max(BootPreludeArt.StarMinRadius, (1 - z) * (red ? BootPreludeArt.StarRadiusRed : BootPreludeArt.StarRadius)) * (s.Soft ? 2.1 : 1);
			double twinkle = s.Twinkle < 0 ? 1 : 0.78 + 0.22 * Math.Sin(seconds * 2.1 + s.Twinkle);
			double a = Math.Min(1, (1 - z) * BootPreludeArt.StarAlphaRamp) * (red ? BootPreludeArt.StarAlphaRed : BootPreludeArt.StarAlpha) * twinkle * (s.Soft ? 0.42 : 1);
			yield return new StarDot(x, y, r, a, s.Kind, s.Soft);
		}
	}
}

// The cue the plugin reads (quick_settings/core_boot_cue.py): %APPDATA%\GamingMode\core-boot-cue.json.
internal static class BootHandoff
{
	internal const string FileName = "core-boot-cue.json";
	internal static readonly string[] States = { "prelude", "handedOff", "skipped" };

	internal static string Json(string kind, string id, long atUnixMs, string state, bool reducedMotion)
	{
		if (kind is not ("boot" or "wake")) throw new ArgumentException("kind", nameof(kind));
		if (Array.IndexOf(States, state) < 0) throw new ArgumentException("state", nameof(state));
		return JsonSerializer.Serialize(new Dictionary<string, object> { ["kind"] = kind, ["id"] = id, ["at"] = atUnixMs, ["state"] = state, ["reducedMotion"] = reducedMotion });
	}

	internal static string NewId() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture) + "-" + Guid.NewGuid().ToString("N")[..8];
}

// Writes the cue (atomically: a temp file, then a replace). One cue at a time; a failure only means the plugin plays
// nothing after the prelude, so every error is swallowed and reported as false.
internal static class BootHandoffWriter
{
	private static readonly object Sync = new();
	private static (string Kind, string Id, long At, bool Reduced)? _current;
	// 3.5.7 (LivingTimings.Windows.cs): the boot cue's last state and start, kept apart from a later wake cue.
	private static string? _bootState;
	private static long? _bootAt;
	internal static string? Folder { get; set; }

	private static string? Path()
	{
		string? folder = Folder ?? (Environment.GetEnvironmentVariable("APPDATA") is { Length: > 0 } appData ? System.IO.Path.Combine(appData, "GamingMode") : null);
		return folder is null ? null : System.IO.Path.Combine(folder, BootHandoff.FileName);
	}

	private static bool Write(string state)
	{
		try
		{
			var cue = _current;
			string? path = Path();
			if (cue is null || path is null) return false;
			System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(path)!);
			string temporary = path + ".tmp";
			System.IO.File.WriteAllText(temporary, BootHandoff.Json(cue.Value.Kind, cue.Value.Id, cue.Value.At, state, cue.Value.Reduced));
			System.IO.File.Move(temporary, path, overwrite: true);
			if (cue.Value.Kind == "boot") { _bootState = state; _bootAt = cue.Value.At; }
			return true;
		}
		catch { return false; }
	}

	internal static bool Begin(string kind, bool reducedMotion, string state = "prelude")
	{
		lock (Sync)
		{
			_current = (kind, BootHandoff.NewId(), DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), reducedMotion);
			return Write(state);
		}
	}

	internal static bool HandedOff() { lock (Sync) return _current is { Kind: "boot" } && Write("handedOff"); }
	// When the current cue began (unix ms): the moment the boot's stars started drifting, on both sides of the hand-over.
	internal static long? StartedAt { get { lock (Sync) return _current?.At; } }
	internal static bool Skipped() { lock (Sync) return _current is not null && Write("skipped"); }
	internal static void Forget() { lock (Sync) _current = null; }
	internal static string? BootState { get { lock (Sync) return _bootState; } }
	internal static long? BootStartedAt { get { lock (Sync) return _bootAt; } }
}
