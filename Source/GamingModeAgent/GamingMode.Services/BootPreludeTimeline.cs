using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.Json;

namespace GamingMode.Services;

// Eternal Core Mark IV form: the boot sequence's prelude, the part the agent draws before Big Picture exists
// (docs/eternal/CORE-UI.md, "Boot sequence (Mark IV)"). Same numbers as the plugin's coreBootTimeline.ts "full" variant
// up to the dive (tests on both sides pin them):
//   glint 0.9 s, Eternal assembles 1.4 s, the family 1.6 s, the dive 0.8 s, then crimson, held until Big Picture is
//   ready. Core's beat and Home are drawn by Core's plugin over Big Picture (handoff); BootHandoff carries the cue.
// Pure: no WPF. BootSequenceVisual.cs samples it into key frames.
internal static class BootPreludeTimeline
{
	internal const double Glint = 0.9, Eternal = 1.4, Family = 1.6, Dive = 0.8;
	internal const double Length = Glint + Eternal + Family + Dive; // 4.7 s
	internal const double ReducedLength = 1.6;
	internal const int WorldCount = 5;
	// Crimson (Core), purple (Aincrad), tangerine (Log Pose), green (Netrunner), cyan (Jarvis).
	internal static readonly string[] WorldColours = { "#E0314A", "#8B6CFF", "#FF8A1F", "#8CE43A", "#39D0FF" };
	// The family mark's orbit (viewBox 0 -2 200 200), measured from the brand masters.
	internal const double OrbitCx = 100, OrbitCy = 64, OrbitRx = 86, OrbitRy = 20, OrbitRotation = -16, HeartX = 100, HeartY = 57.6;
	// The dive goes all the way into Core's world: at DiveZoom the world (radius 7 at the orbit's front) covers the whole
	// scene, and the crimson is opaque from DiveCrimsonFull of the beat on, so the prelude ends on solid #E0314A, the
	// frame Core's plugin holds and comes "out of the crimson" from (coreBootTimeline.ts: DIVE_ZOOM, diveCrimson).
	internal const double DiveZoom = 64, DiveCrimsonStart = 0.35, DiveCrimsonFull = 0.8;
	internal static double DiveCamera(double u) => Math.Pow(DiveZoom, Ease(u));
	internal static double DiveCrimson(double u) => Ease((u - DiveCrimsonStart) / (DiveCrimsonFull - DiveCrimsonStart));

	internal readonly record struct World(double T, double Alpha, double Scale);
	internal sealed record Frame(double Stars, double GlintAlpha, double GlintSize, double EternalAlpha, double Rise, double EternalScale,
		double? StreakHead, double StreakAlpha, IReadOnlyList<World> Worlds, double Camera, double Crimson);

	internal static double Ease(double t) { double v = Math.Clamp(t, 0, 1); return v * v * (3 - 2 * v); }

	internal static (double X, double Y) OrbitPoint(double t)
	{
		double r = OrbitRotation * Math.PI / 180, x = OrbitRx * Math.Cos(t), y = OrbitRy * Math.Sin(t);
		return (OrbitCx + x * Math.Cos(r) - y * Math.Sin(r), OrbitCy + x * Math.Sin(r) + y * Math.Cos(r));
	}

	private static IReadOnlyList<World> Worlds(double baseT, double alpha, double others)
	{
		var list = new World[WorldCount];
		for (int j = 0; j < WorldCount; j++)
		{
			double t = baseT + j * 2 * Math.PI / WorldCount;
			list[j] = new World(t, alpha * (j == 0 ? 1 : others), 0.75 + 0.25 * (Math.Sin(t) + 1) / 2);
		}
		return list;
	}

	internal static Frame At(double time, bool reduced = false)
	{
		double t = Math.Max(0, time);
		if (reduced)
		{
			// No movement: Eternal's mark fades in, holds, and gives way to crimson.
			double a = Ease(t / 0.5), c = Ease((t - 1.0) / 0.6);
			return new Frame(0.6, 0, 0, a, 0, 1, null, 0, Array.Empty<World>(), 1, c);
		}
		const double front = Math.PI / 2;
		if (t < Glint)
		{
			double u = t / Glint;
			return new Frame(0.6 * Ease(u), Ease(u / 0.6), 0.25 + 0.75 * Ease(u), 0, 0, 1, null, 0, Array.Empty<World>(), 1, 0);
		}
		if (t < Glint + Eternal)
		{
			double u = (t - Glint) / Eternal;
			return new Frame(0.6, 1 - Ease(u / 0.85), 1 - 0.65 * Ease(u), Ease(u / 0.7), 14 * (1 - Ease(u / 0.8)), 0.92 + 0.08 * Ease(u / 0.8),
				-Math.PI / 2 + u * 2 * Math.PI, Math.Min(1, Ease(u / 0.15)) * (1 - Ease((u - 0.7) / 0.3)), Array.Empty<World>(), 1, 0);
		}
		if (t < Glint + Eternal + Family)
		{
			double u = (t - Glint - Eternal) / Family;
			return new Frame(0.6, 0, 0, 1, 0, 1, null, 0, Worlds(front + (1 - Ease(u)) * -2 * Math.PI, Ease(u / 0.4), 1), 1, 0);
		}
		{
			double u = Math.Min(1, (t - Glint - Eternal - Family) / Dive);
			return new Frame(0.6 * (1 - Ease(u)), 0, 0, 1, 0, 1, null, 0, Worlds(front, 1, 1 - Ease(u / 0.45)), DiveCamera(u), DiveCrimson(u));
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
	internal static bool Skipped() { lock (Sync) return _current is not null && Write("skipped"); }
	internal static void Forget() { lock (Sync) _current = null; }
}
