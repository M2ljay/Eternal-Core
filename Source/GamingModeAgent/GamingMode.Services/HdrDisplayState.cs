using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace GamingMode.Services;

// Eternal Core 3.5.7 (Mark V milestone 3, docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): the display's HDR state for the
// plugin's HDR palette, and the UI Tour's colour probes. Pure: CoreHealth.Tests (Core3507HdrTests.cs) runs it on Linux;
// the Windows half (reading the display, the endpoint, the screenshot) is MarkIIIHost.HdrDisplay.cs and
// DiagnosticScreenshot.cs.
//
//   GET /core/display/hdr?since=<revision>&wait=<ms>
//     {ok, supported, on, sdrWhiteLevel, sdrWhiteNits, sdrBrightness, device, width, height, revision, at}
//   Answers at once when the state's revision differs from `since` (or `since` is absent), else waits up to `wait` ms
//   (at most HdrDisplayPolicy.MaxWaitMs) for the next change: the plugin's long poll, so a toggle reaches Steam's
//   documents within a second without a poll every second.

// One reading of the primary display (the one Big Picture is on). SdrWhiteLevel is Windows' own number
// (DISPLAYCONFIG_SDR_WHITE_LEVEL.SDRWhiteLevel: thousandths of 80 nits), null when Windows did not answer.
public sealed record HdrDisplayReading(bool Supported, bool On, uint? SdrWhiteLevel, string Device = "", int Width = 0, int Height = 0);

public sealed record HdrDisplayState(long Revision, bool Supported, bool On, uint? SdrWhiteLevel, string Device, int Width, int Height, DateTimeOffset At);

public static class HdrDisplayPolicy
{
	// DISPLAYCONFIG_SDR_WHITE_LEVEL: "SDRWhiteLevel ... in thousandths of 80 nits" (wingdi.h). Settings' SDR content
	// brightness slider 0..100 writes 1000..6000 (80..480 nits, ConsoleGuards.Windows.cs SdrWhiteFromLevel).
	public const double ReferenceNits = 80;
	public const uint MinWhiteLevel = 1000, MaxWhiteLevel = 12500;
	public const int MaxWaitMs = 30000;
	// How often the agent reads the display when Windows sends no display-change message (the SDR brightness slider
	// sends none).
	public static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(2);

	// The SDR white in nits, or null when the level is missing or outside what Windows writes.
	public static double? SdrWhiteNits(uint? level) =>
		level is uint value && value >= MinWhiteLevel && value <= MaxWhiteLevel ? Math.Round(value / 1000.0 * ReferenceNits, 1) : null;

	// Settings' slider position (0..100) for that level, as ConsoleGuards.Windows.cs SdrLevelFromWhite reads it.
	public static int? SdrBrightness(uint? level) =>
		level is uint value && value >= MinWhiteLevel && value <= MaxWhiteLevel
			? (int)Math.Round(Math.Clamp((value - 1000.0) / 50, 0, 100), MidpointRounding.AwayFromZero) : null;

	// The SDR white level means something only while HDR is on; off, it is not reported (the palette needs none).
	public static bool Same(HdrDisplayState? before, HdrDisplayReading now) =>
		before is not null && before.Supported == now.Supported && before.On == now.On
		&& (!now.On || before.SdrWhiteLevel == now.SdrWhiteLevel)
		&& string.Equals(before.Device, now.Device, StringComparison.OrdinalIgnoreCase) && before.Width == now.Width && before.Height == now.Height;

	public static object View(HdrDisplayState state) => new
	{
		ok = true,
		supported = state.Supported,
		on = state.On,
		sdrWhiteLevel = state.On ? state.SdrWhiteLevel : null,
		sdrWhiteNits = state.On ? SdrWhiteNits(state.SdrWhiteLevel) : null,
		sdrBrightness = state.On ? SdrBrightness(state.SdrWhiteLevel) : null,
		device = state.Device,
		width = state.Width,
		height = state.Height,
		revision = state.Revision,
		at = state.At.ToString("o", CultureInfo.InvariantCulture),
	};

	// The agent log's line ("HDR display: on, SDR white 240 nits (slider 40), \\.\DISPLAY1 3840x2160.").
	public static string Describe(HdrDisplayState state)
	{
		string where = (string.IsNullOrEmpty(state.Device) ? "the primary display" : state.Device) + (state.Width > 0 && state.Height > 0 ? $" {state.Width}x{state.Height}" : "");
		if (!state.Supported) return $"HDR display: not supported on {where}.";
		if (!state.On) return $"HDR display: off on {where}.";
		double? nits = SdrWhiteNits(state.SdrWhiteLevel);
		string white = nits is double value ? $"SDR white {value.ToString("0.#", CultureInfo.InvariantCulture)} nits (slider {SdrBrightness(state.SdrWhiteLevel)})" : "SDR white unknown";
		return $"HDR display: on, {white}, {where}.";
	}

	// The long poll's query: since (absent or not a number: -1, answer at once) and wait (0..MaxWaitMs).
	public static (long Since, int WaitMs) ParseWait(string? since, string? wait)
	{
		long revision = long.TryParse(since, NumberStyles.Integer, CultureInfo.InvariantCulture, out long parsed) && parsed >= 0 ? parsed : -1;
		int ms = int.TryParse(wait, NumberStyles.Integer, CultureInfo.InvariantCulture, out int value) ? Math.Clamp(value, 0, MaxWaitMs) : 0;
		return (revision, ms);
	}
}

// The latest state with a revision that counts changes, and the long poll's wait for the next one.
public sealed class HdrDisplayStateBox
{
	private readonly object _gate = new();
	private HdrDisplayState? _current;
	private TaskCompletionSource<HdrDisplayState> _next = new(TaskCreationOptions.RunContinuationsAsynchronously);

	public HdrDisplayState? Current { get { lock (_gate) return _current; } }

	// True when the reading changed the state (the first reading always does).
	public bool Publish(HdrDisplayReading reading, DateTimeOffset at)
	{
		TaskCompletionSource<HdrDisplayState> waiting;
		HdrDisplayState state;
		lock (_gate)
		{
			if (HdrDisplayPolicy.Same(_current, reading)) return false;
			state = new HdrDisplayState((_current?.Revision ?? 0) + 1, reading.Supported, reading.On, reading.On ? reading.SdrWhiteLevel : null,
				reading.Device ?? "", Math.Max(0, reading.Width), Math.Max(0, reading.Height), at);
			_current = state;
			waiting = _next;
			_next = new TaskCompletionSource<HdrDisplayState>(TaskCreationOptions.RunContinuationsAsynchronously);
		}
		waiting.TrySetResult(state);
		return true;
	}

	// The state once its revision differs from `since`, or the current one after `wait` (null before any reading).
	public async Task<HdrDisplayState?> WaitAsync(long since, TimeSpan wait, CancellationToken cancellation)
	{
		Task<HdrDisplayState> next;
		lock (_gate)
		{
			if (_current is not null && (since < 0 || _current.Revision != since)) return _current;
			if (wait <= TimeSpan.Zero) return _current;
			next = _next.Task;
		}
		Task finished = await Task.WhenAny(next, Task.Delay(wait, cancellation)).ConfigureAwait(false);
		return finished == next ? next.Result : Current;
	}
}

// The UI Tour's colour probes (3.5.7): rectangles of the screenshot, in the screen's physical pixels, whose median colour
// the screenshot answers (Steam's Play, the ROM's Play, Core's crimson swatch over a game). The query names them as
// "id:x,y,w,h|id:x,y,w,h".
public sealed record ColourProbeRect(string Id, int X, int Y, int Width, int Height);
public sealed record ColourProbeSample(string Id, int R, int G, int B, int Pixels);

public static class ScreenColourProbe
{
	public const int MaxProbes = 8, MaxSide = 2000;
	private static readonly Regex Item = new(@"^([a-z][a-z0-9-]{0,23}):(\d{1,5}),(\d{1,5}),(\d{1,4}),(\d{1,4})$", RegexOptions.CultureInvariant);

	public static IReadOnlyList<ColourProbeRect> Parse(string? text)
	{
		var probes = new List<ColourProbeRect>();
		if (string.IsNullOrWhiteSpace(text) || text.Length > 600) return probes;
		foreach (string part in text.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
		{
			if (probes.Count >= MaxProbes) break;
			Match match = Item.Match(part);
			if (!match.Success) continue;
			int Number(int group) => int.Parse(match.Groups[group].Value, CultureInfo.InvariantCulture);
			int width = Number(4), height = Number(5);
			if (width < 1 || height < 1 || width > MaxSide || height > MaxSide) continue;
			if (probes.Any(probe => probe.Id == match.Groups[1].Value)) continue;
			probes.Add(new ColourProbeRect(match.Groups[1].Value, Number(2), Number(3), width, height));
		}
		return probes;
	}

	// The median of each channel over the rectangle's pixels inside the picture (32-bit BGRx rows of `stride` bytes);
	// null when nothing of it lies inside. The median, not the mean: a stray edge or a letter does not move it.
	public static ColourProbeSample? Sample(byte[] pixels, int width, int height, int stride, ColourProbeRect probe)
	{
		if (pixels is null || width <= 0 || height <= 0 || stride < width * 4) return null;
		int left = Math.Max(0, probe.X), top = Math.Max(0, probe.Y);
		int right = Math.Min(width, probe.X + probe.Width), bottom = Math.Min(height, probe.Y + probe.Height);
		if (right <= left || bottom <= top) return null;
		int count = (right - left) * (bottom - top);
		var red = new int[256]; var green = new int[256]; var blue = new int[256];
		for (int y = top; y < bottom; y++)
		{
			long row = (long)y * stride;
			if (row + right * 4L > pixels.LongLength) return null;
			for (int x = left; x < right; x++)
			{
				long at = row + x * 4L;
				blue[pixels[at]]++; green[pixels[at + 1]]++; red[pixels[at + 2]]++;
			}
		}
		return new ColourProbeSample(probe.Id, Median(red, count), Median(green, count), Median(blue, count), count);
	}

	public static IReadOnlyList<ColourProbeSample> SampleAll(byte[] pixels, int width, int height, int stride, IReadOnlyList<ColourProbeRect> probes) =>
		probes.Select(probe => Sample(pixels, width, height, stride, probe)).Where(sample => sample is not null).Select(sample => sample!).ToArray();

	private static int Median(int[] histogram, int count)
	{
		int half = (count + 1) / 2, seen = 0;
		for (int value = 0; value < 256; value++) { seen += histogram[value]; if (seen >= half) return value; }
		return 255;
	}
}
