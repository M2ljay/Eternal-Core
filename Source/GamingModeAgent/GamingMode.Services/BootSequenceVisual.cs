using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;

namespace GamingMode.Services;

// Eternal Core Mark IV form (3.4.6): the boot sequence's prelude, drawn natively in WPF (the agent has no WebView). The
// sequence is one continuous 6.6 s vector frame over Core's starfield (docs/eternal/CORE-UI.md, "Boot sequence"); the
// agent draws its first moments before Big Picture exists: the drifting stars (BootPreludeArt.Stars, the plugin's own
// seeded field) and the white four-point spark scaling in and turning (BootPreludeTimeline). There it holds, the stars
// still drifting, until Big Picture is ready (Proceed); then it finishes, the splash steps aside, and Core's plugin,
// which holds the very same frame over Big Picture (the same stars, placed by the cue's clock), plays the rest
// (BootHandoff). Vector on the master's 1600 x 900 stage, filled to the screen like the plugin's ("slice").
//
// The player owns everything time-based: the storyboard, the sound, the stars' clock and the skip polling. Every part is
// optional: if the sound or the input polling cannot start, the animation still plays; if the animation cannot be built,
// the caller shows the plain splash. Completion always resolves: on the hand-off, a skip, a failure, or on Stop.
internal sealed class BootSequencePlayer
{
	private const double Fps = 60;

	private readonly Storyboard _intro = new();
	private readonly Canvas _canvas = new() { Width = BootPreludeTimeline.StageWidth, Height = BootPreludeTimeline.StageHeight, Background = Brushes.Black, ClipToBounds = true };
	private readonly Rectangle _cover = new() { Width = BootPreludeTimeline.StageWidth, Height = BootPreludeTimeline.StageHeight, Fill = Brushes.Black, Opacity = 0, IsHitTestVisible = false };
	private readonly BootStarsVisual _stars = new();
	private readonly TaskCompletionSource _completion = new(TaskCreationOptions.RunContinuationsAsynchronously);
	private readonly bool _sound, _reduced;
	private readonly FileLogger _logger;
	private BootSequenceInput? _input;
	private Dispatcher? _dispatcher;
	private int _started, _finished, _proceed, _introDone, _introBegun;
	private long _shownAt;

	internal FrameworkElement Visual { get; }
	internal Task Completion => _completion.Task;
	internal bool Proceeded => Volatile.Read(ref _proceed) != 0;

	private BootSequencePlayer(bool sound, FileLogger logger)
	{
		_sound = sound;
		_logger = logger;
		_reduced = !SystemParameters.ClientAreaAnimation;
		_stars.Reduced = _reduced;
		Build();
		_intro.Completed += (_, _) => OnIntroDone();
		Visual = new Grid { Background = Brushes.Black, Children = { new Viewbox { Stretch = Stretch.UniformToFill, Child = _canvas } } };
	}

	internal static BootSequencePlayer? TryCreate(bool sound, FileLogger logger)
	{
		try { return new BootSequencePlayer(sound, logger); }
		catch (Exception error) { logger.Error("Boot sequence could not be built; showing the plain splash.", error); return null; }
	}

	// Called on the splash dispatcher once the first frame is on screen. The gate is the TV becoming ready (or nothing).
	//
	// 3.4.9 (TV: "the boot gets stuck on the first frame for a while"): 3.4.6 started everything, the stars' clock
	// included, only after the gate, which is the TV wake at power-on (MarkIIIHost.WakeTvForBootAsync: the in-use check,
	// Wake-on-LAN, the webOS input switch, then 1.2 s more), up to MaxStartDelay (6 s). Until then the stars were drawn
	// at second 0 every frame and the spark was invisible: one still frame on a TV already showing the PC. Now the clock
	// starts on the first presented frame: the cue (the plugin's sky follows it), the drifting stars and the skip input
	// begin at once; only the spark and its sound still wait for the gate (the TV may still be switching to Core), and
	// never past Big Picture being ready. Each stage is timed in agent.log.
	internal void Start(Dispatcher dispatcher, Task gate)
	{
		if (Interlocked.Exchange(ref _started, 1) != 0) return;
		_dispatcher = dispatcher;
		_shownAt = Environment.TickCount64;
		BootHandoffWriter.Begin("boot", _reduced);
		// The stars' clock is the cue's: the plugin places its stars from the same moment.
		_stars.SkyStart = BootHandoffWriter.StartedAt;
		_stars.SkyStart ??= DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
		_stars.Begin();
		_input = BootSequenceInput.TryStart(() => dispatcher.BeginInvoke(new Action(Skip)), _logger);
		if (gate.IsCompleted) { _logger.Info("Boot sequence: first frame on screen; stars drifting, the TV is ready."); BeginIntro("no TV wait"); return; }
		_logger.Info($"Boot sequence: first frame on screen; stars drifting, the spark waits for the TV (at most {BootSequencePolicy.MaxStartDelay.TotalSeconds:0} s).");
		_ = Task.Run(async () =>
		{
			string why = "the TV is ready";
			try { await gate.WaitAsync(BootSequencePolicy.MaxStartDelay).ConfigureAwait(false); }
			catch (TimeoutException) { why = "the TV wait timed out"; }
			catch { why = "the TV wait failed"; }
			try { await dispatcher.InvokeAsync(() => BeginIntro(why)); }
			catch (Exception error) { _logger.Error("Boot sequence could not start.", error); Finish("failed"); }
		});
	}

	// The spark scales in (0.42 s) and the spark sound plays. On the splash dispatcher; once.
	private void BeginIntro(string why)
	{
		if (Volatile.Read(ref _finished) != 0 || Interlocked.Exchange(ref _introBegun, 1) != 0) return;
		try
		{
			_intro.Begin(_canvas, true);
			if (_sound) BootSequenceSound.Play(_logger);
			_logger.Info($"Boot sequence: spark started {Environment.TickCount64 - _shownAt} ms after the first frame ({why}).");
		}
		catch (Exception error) { _logger.Error("Boot sequence could not start.", error); Finish("failed"); }
	}

	// Big Picture is ready: hand over as soon as the spark has reached its held frame (starting it now if it still
	// waited for the TV). Any thread.
	internal void Proceed()
	{
		if (Interlocked.Exchange(ref _proceed, 1) != 0) return;
		var dispatcher = _dispatcher;
		if (dispatcher is null) { Finish("not started"); return; }
		_logger.Info($"Boot sequence: Big Picture ready {Environment.TickCount64 - _shownAt} ms after the first frame.");
		dispatcher.BeginInvoke(new Action(() =>
		{
			if (Volatile.Read(ref _introDone) != 0) { Finish("finished"); return; }
			BeginIntro("Big Picture is ready");
		}));
	}

	private void OnIntroDone()
	{
		Volatile.Write(ref _introDone, 1);
		_logger.Info($"Boot sequence: held frame reached {Environment.TickCount64 - _shownAt} ms after the first frame{(Proceeded ? "" : "; holding until Big Picture is ready")}.");
		if (Proceeded) Finish("finished");
	}

	// Any controller button or key: the whole sequence is skipped (here and in Core's plugin): black, then Big Picture.
	internal void Skip()
	{
		if (Volatile.Read(ref _finished) != 0) return;
		_cover.Opacity = 1;
		BootHandoffWriter.Skipped();
		Finish("skipped");
	}

	internal void Stop() => Finish("stopped");

	private void Finish(string how)
	{
		if (Interlocked.Exchange(ref _finished, 1) != 0) return;
		try { _input?.Dispose(); } catch { }
		// The stars keep drifting while the splash fades on a hand-over; they stop with the window otherwise.
		if (how != "finished") { BootSequenceSound.Stop(); try { _dispatcher?.BeginInvoke(new Action(_stars.End)); } catch { } }
		_logger.Info($"Boot sequence {how}.");
		_completion.TrySetResult();
	}

	// ---------- drawing ----------

	private static Geometry Parse(string data)
	{
		var geometry = Geometry.Parse(data);
		geometry.Freeze();
		return geometry;
	}

	private void Frames(Storyboard board, UIElement target, PropertyPath path, Func<double, double> value)
	{
		var animation = new DoubleAnimationUsingKeyFrames { FillBehavior = FillBehavior.HoldEnd };
		foreach (double t in Samples(0, BootPreludeTimeline.HandoffAt))
			animation.KeyFrames.Add(new LinearDoubleKeyFrame(value(t), KeyTime.FromTimeSpan(TimeSpan.FromSeconds(t))));
		Storyboard.SetTarget(animation, target);
		Storyboard.SetTargetProperty(animation, path);
		board.Children.Add(animation);
	}

	private void Transform(Storyboard board, UIElement target, Func<double, Matrix> value)
	{
		target.RenderTransform = new MatrixTransform(value(0));
		var animation = new MatrixAnimationUsingKeyFrames { FillBehavior = FillBehavior.HoldEnd };
		foreach (double t in Samples(0, BootPreludeTimeline.HandoffAt))
			animation.KeyFrames.Add(new DiscreteMatrixKeyFrame(value(t), KeyTime.FromTimeSpan(TimeSpan.FromSeconds(t))));
		Storyboard.SetTarget(animation, target);
		Storyboard.SetTargetProperty(animation, new PropertyPath("(UIElement.RenderTransform).(MatrixTransform.Matrix)"));
		board.Children.Add(animation);
	}

	private BootPreludeTimeline.Frame At(double t) => BootPreludeTimeline.At(t, _reduced);

	// Key-frame times from `from` to `to` at Fps, always ending exactly on `to`: the last key frame is the held frame
	// Core's plugin starts from, never one a float step short of it.
	private static IEnumerable<double> Samples(double from, double to)
	{
		int count = Math.Max(1, (int)Math.Ceiling((to - from) * Fps - 1e-9));
		for (int i = 0; i < count; i++) yield return from + i / Fps;
		yield return to;
	}

	private void Build()
	{
		_canvas.Children.Add(_stars);

		// The spark: the master's four-point star in white with its soft glow (feGaussianBlur 5.5 under the shape).
		var spark = new Canvas { Opacity = 0 };
		var shape = Parse(BootPreludeArt.Spark);
		spark.Children.Add(new System.Windows.Shapes.Path { Data = shape, Fill = Brushes.White, Effect = new System.Windows.Media.Effects.BlurEffect { Radius = 16.5 } });
		spark.Children.Add(new System.Windows.Shapes.Path { Data = shape, Fill = Brushes.White });
		_canvas.Children.Add(spark);
		Frames(_intro, spark, new PropertyPath(UIElement.OpacityProperty), t => At(t).SparkOpacity);
		Transform(_intro, spark, t =>
		{
			var f = At(t);
			var m = Matrix.Identity;
			m.Scale(Math.Max(0.0001, f.SparkScale), Math.Max(0.0001, f.SparkScale));
			m.Rotate(f.SparkRotate);
			m.Translate(BootPreludeTimeline.SparkX, BootPreludeTimeline.SparkY);
			return m;
		});
		_canvas.Children.Add(_cover);
	}
}

// Core's starfield on the stage, redrawn every frame from the stars' clock (BootPreludeTimeline.Stars): the same field,
// depth model and drift as the plugin's (src/coreStarfield.ts, show profile). Still under reduced motion.
internal sealed class BootStarsVisual : FrameworkElement
{
	private static readonly SolidColorBrush[] Brushes0 = Array.ConvertAll(BootPreludeArt.StarColours, rgb =>
	{
		var parts = rgb.Split(',');
		var brush = new SolidColorBrush(Color.FromRgb(byte.Parse(parts[0]), byte.Parse(parts[1]), byte.Parse(parts[2])));
		brush.Freeze();
		return brush;
	});
	private bool _running;
	internal long? SkyStart { get; set; }
	internal bool Reduced { get; set; }

	internal BootStarsVisual()
	{
		Width = BootPreludeTimeline.StageWidth; Height = BootPreludeTimeline.StageHeight; IsHitTestVisible = false;
	}

	internal void Begin() { if (_running) return; _running = true; CompositionTarget.Rendering += OnRendering; }
	internal void End() { if (!_running) return; _running = false; CompositionTarget.Rendering -= OnRendering; }
	private void OnRendering(object? sender, EventArgs e) => InvalidateVisual();

	protected override void OnRender(DrawingContext dc)
	{
		double seconds = SkyStart is { } start && !Reduced ? Math.Max(0, (DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - start) / 1000.0) : 0;
		foreach (var star in BootPreludeTimeline.Stars(seconds))
		{
			dc.PushOpacity(Math.Clamp(star.Alpha, 0, 1));
			dc.DrawEllipse(Brushes0[star.Kind], null, new Point(star.X, star.Y), star.Radius, star.Radius);
			dc.Pop();
		}
	}
}

// The boot's spark cue (3.4.6: the master's synthesised "spark", rendered to 16-bit PCM WAV by
// docs/eternal/brand/tools/render_boot_spark.py and embedded in GamingMode.exe; the rest of the boot's sound is
// played by Core's plugin, src/coreBootSound.ts). Played with winmm's PlaySound from
// memory, asynchronously: it never blocks, and a missing audio device only means silence.
internal static class BootSequenceSound
{
	private const uint SndAsync = 0x0001, SndNoDefault = 0x0002, SndMemory = 0x0004;
	private static readonly object Sync = new();
	private static GCHandle _pinned;

	internal static void Play(FileLogger logger)
	{
		try
		{
			lock (Sync)
			{
				if (!_pinned.IsAllocated)
				{
					using var stream = typeof(BootSequenceSound).Assembly.GetManifestResourceStream("GamingMode.BootSound.wav");
					if (stream is null) { logger.Info("Boot sound is not embedded in this build; playing silently."); return; }
					var bytes = new byte[stream.Length];
					stream.ReadExactly(bytes);
					// PlaySound reads the buffer while it plays: keep it pinned for the process lifetime.
					_pinned = GCHandle.Alloc(bytes, GCHandleType.Pinned);
				}
				if (!PlaySound(_pinned.AddrOfPinnedObject(), 0, SndAsync | SndNoDefault | SndMemory))
					logger.Info("Boot sound could not be played (no audio device?); playing silently.");
			}
		}
		catch (Exception error) { logger.Error("Boot sound failed; playing silently.", error); }
	}

	internal static void Stop()
	{
		try { lock (Sync) if (_pinned.IsAllocated) PlaySound(0, 0, 0); } catch { }
	}

	[DllImport("winmm.dll", SetLastError = true)]
	[return: MarshalAs(UnmanagedType.Bool)]
	private static extern bool PlaySound(nint sound, nint module, uint flags);
}

// Skip polling while the sequence plays: XInput controllers and the keyboard/mouse
// button state, read-only, every 40 ms, for at most the sequence's hard limit.
//
// Upstream's rule stands: the agent never opens controllers (SDL's HIDAPI drivers fought
// Steam Input; see DashboardShortcutService.cs). XInputGetState only reads the state
// Windows already publishes for XInput pads (and for the virtual pad Steam Input creates);
// it opens no device and changes no configuration. A Steam Controller without Steam
// running is in its keyboard-and-mouse mode, which the key-state read covers.
internal sealed class BootSequenceInput : IDisposable
{
	private readonly Timer _timer;
	private readonly BootSkipDetector _detector = new();
	private readonly Action _skip;
	private readonly long _deadline = Environment.TickCount64 + (long)BootSequencePolicy.HardLimit.TotalMilliseconds;
	private int _disposed, _busy;

	private BootSequenceInput(Action skip)
	{
		_skip = skip;
		_timer = new Timer(_ => Poll(), null, 0, 40);
	}

	internal static BootSequenceInput? TryStart(Action skip, FileLogger logger)
	{
		try { return new BootSequenceInput(skip); }
		catch (Exception error) { logger.Error("Boot sequence skip input is unavailable; it plays to the end.", error); return null; }
	}

	private void Poll()
	{
		if (Volatile.Read(ref _disposed) != 0 || Interlocked.Exchange(ref _busy, 1) != 0) return;
		try
		{
			if (Environment.TickCount64 > _deadline) { Dispose(); return; }
			var sources = new List<ulong>(8);
			for (uint pad = 0; pad < 4; pad++) sources.Add(XInputPad.ButtonsAndTriggers(pad));
			// Virtual keys 1..254 (mouse buttons included), packed 64 per source.
			for (int block = 0; block < 4; block++)
			{
				ulong bits = 0;
				for (int bit = 0; bit < 64; bit++)
				{
					int vk = block * 64 + bit;
					if (vk is 0 or 255) continue;
					if ((GetAsyncKeyState(vk) & 0x8000) != 0) bits |= 1UL << bit;
				}
				sources.Add(bits);
			}
			if (_detector.Observe(sources)) { Dispose(); _skip(); }
		}
		catch { Dispose(); }
		finally { Volatile.Write(ref _busy, 0); }
	}

	public void Dispose()
	{
		if (Interlocked.Exchange(ref _disposed, 1) != 0) return;
		_timer.Dispose();
	}

	[DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
}

// Read-only XInput state (see BootSequenceInput for why this does not break the rule).
internal static class XInputPad
{
	internal const ushort DpadUp = 0x0001, DpadDown = 0x0002, A = 0x1000, B = 0x2000;

	[StructLayout(LayoutKind.Sequential)]
	private struct Gamepad { public ushort Buttons; public byte LeftTrigger, RightTrigger; public short LeftX, LeftY, RightX, RightY; }

	[StructLayout(LayoutKind.Sequential)]
	private struct State { public uint Packet; public Gamepad Pad; }

	private static int _unavailable;

	internal readonly record struct Reading(bool Connected, ushort Buttons, short LeftY);

	internal static Reading Read(uint index)
	{
		if (Volatile.Read(ref _unavailable) != 0) return default;
		try { return XInputGetState(index, out State state) == 0 ? new(true, state.Pad.Buttons, state.Pad.LeftY) : default; }
		catch (DllNotFoundException) { Volatile.Write(ref _unavailable, 1); return default; }
		catch (EntryPointNotFoundException) { Volatile.Write(ref _unavailable, 1); return default; }
	}

	// Buttons in the low 16 bits, triggers past a third of their travel as bits 16 and 17.
	internal static ulong ButtonsAndTriggers(uint index)
	{
		if (Volatile.Read(ref _unavailable) != 0) return 0;
		try
		{
			if (XInputGetState(index, out State state) != 0) return 0;
			ulong bits = state.Pad.Buttons;
			if (state.Pad.LeftTrigger > 85) bits |= 1UL << 16;
			if (state.Pad.RightTrigger > 85) bits |= 1UL << 17;
			return bits;
		}
		catch (DllNotFoundException) { Volatile.Write(ref _unavailable, 1); return 0; }
		catch (EntryPointNotFoundException) { Volatile.Write(ref _unavailable, 1); return 0; }
	}

	[DllImport("xinput1_4.dll")] private static extern uint XInputGetState(uint index, out State state);
}
