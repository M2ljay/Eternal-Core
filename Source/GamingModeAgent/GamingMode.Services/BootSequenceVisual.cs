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

// Eternal Core Mark IV form: the boot sequence's prelude, drawn natively in WPF (the agent has no WebView) from the
// brand's own paths (BootPreludeArt.cs, generated from docs/eternal/brand/marks/family). It follows
// BootPreludeTimeline.cs, the same numbers as the plugin's coreBootTimeline.ts: a pink glint on black, Eternal's mark
// rising out of it while a streak runs once round the orbit, the five worlds riding the orbit until Core's settles
// front and centre. There it waits, Core's world breathing, until Big Picture is ready (Proceed); then the camera dives
// into Core's world until crimson fills the screen, and the splash hands over to Core's plugin, which plays Core's
// beat and Home over Big Picture from that same crimson (BootHandoff, docs/eternal/CORE-UI.md "Boot sequence
// (Mark IV)"). Every key frame is sampled from the timeline at 30 frames a second; geometry is vector, sharp at 4K.
//
// The player owns everything time-based: the storyboards, the sound, and the skip polling. Every part is optional: if
// the sound or the input polling cannot start, the animation still plays; if the animation cannot be built, the caller
// shows the plain splash. Completion always resolves: on the end, on a skip, on a failure, or on Stop.
internal sealed class BootSequencePlayer
{
	private const double Fps = 30;
	private static readonly Color CoreCrimson = Color.FromRgb(0xE0, 0x31, 0x4A);

	private readonly Storyboard _intro = new(), _dive = new(), _pulse = new() { RepeatBehavior = RepeatBehavior.Forever, AutoReverse = true };
	private readonly Canvas _canvas = new() { Width = 1280, Height = 720, Background = Brushes.Black, ClipToBounds = true };
	private readonly Rectangle _cover = new() { Width = 1280, Height = 720, Fill = Brushes.Black, Opacity = 0, IsHitTestVisible = false };
	private readonly TaskCompletionSource _completion = new(TaskCreationOptions.RunContinuationsAsynchronously);
	private readonly bool _sound, _reduced;
	private readonly double _introEnd, _diveLength;
	private readonly FileLogger _logger;
	private BootSequenceInput? _input;
	private Dispatcher? _dispatcher;
	private int _started, _finished, _proceed, _introDone, _diving;

	internal FrameworkElement Visual { get; }
	internal Task Completion => _completion.Task;
	internal bool Proceeded => Volatile.Read(ref _proceed) != 0;

	private BootSequencePlayer(bool sound, FileLogger logger)
	{
		_sound = sound;
		_logger = logger;
		_reduced = !SystemParameters.ClientAreaAnimation;
		_introEnd = _reduced ? 1.0 : BootPreludeTimeline.Glint + BootPreludeTimeline.Eternal + BootPreludeTimeline.Family;
		_diveLength = _reduced ? BootPreludeTimeline.ReducedLength - 1.0 : BootPreludeTimeline.Dive;
		Build();
		_intro.Completed += (_, _) => OnIntroDone();
		_dive.Completed += (_, _) => Finish("finished");
		Visual = new Grid { Background = Brushes.Black, Children = { new Viewbox { Stretch = Stretch.UniformToFill, Child = _canvas } } };
	}

	internal static BootSequencePlayer? TryCreate(bool sound, FileLogger logger)
	{
		try { return new BootSequencePlayer(sound, logger); }
		catch (Exception error) { logger.Error("Boot sequence could not be built; showing the plain splash.", error); return null; }
	}

	// Called on the splash dispatcher once the first frame is on screen. The gate is the
	// TV becoming ready (or nothing); it never delays the start beyond MaxStartDelay.
	internal void Start(Dispatcher dispatcher, Task gate)
	{
		if (Interlocked.Exchange(ref _started, 1) != 0) return;
		_dispatcher = dispatcher;
		_ = Task.Run(async () =>
		{
			try { await gate.WaitAsync(BootSequencePolicy.MaxStartDelay).ConfigureAwait(false); }
			catch { /* Timed out or failed: start anyway. */ }
			try
			{
				await dispatcher.InvokeAsync(() =>
				{
					if (Volatile.Read(ref _finished) != 0) return;
					BootHandoffWriter.Begin("boot", _reduced);
					_intro.Begin(_canvas, true);
					if (_sound) BootSequenceSound.Play(_logger);
					_input = BootSequenceInput.TryStart(() => dispatcher.BeginInvoke(new Action(Skip)), _logger);
				});
			}
			catch (Exception error) { _logger.Error("Boot sequence could not start.", error); Finish("failed"); }
		});
	}

	// Big Picture is ready: dive into Core's world as soon as the family has settled. Any thread.
	internal void Proceed()
	{
		if (Interlocked.Exchange(ref _proceed, 1) != 0) return;
		var dispatcher = _dispatcher;
		if (dispatcher is null) { Finish("not started"); return; }
		dispatcher.BeginInvoke(new Action(() => { if (Volatile.Read(ref _introDone) != 0) BeginDive(); }));
	}

	private void OnIntroDone()
	{
		Volatile.Write(ref _introDone, 1);
		if (Proceeded) BeginDive();
		else try { _pulse.Begin(_canvas, true); } catch { }
	}

	private void BeginDive()
	{
		if (Volatile.Read(ref _finished) != 0 || Interlocked.Exchange(ref _diving, 1) != 0) return;
		try { _pulse.Stop(_canvas); } catch { }
		_dive.Begin(_canvas, true);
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
		if (how != "finished") BootSequenceSound.Stop();
		_logger.Info($"Boot sequence {how}.");
		_completion.TrySetResult();
	}

	// ---------- drawing ----------

	// Mark units (viewBox 0 -2 200 200) to the 1280x720 canvas: the scene is 400 units tall (the lock fills about half
	// the screen, as in the plugin's BOOT_VIEWBOX), centred on (100, 104).
	private static Matrix Base()
	{
		var m = Matrix.Identity;
		m.Translate(-100, -104);
		m.Scale(1.8, 1.8);
		m.Translate(640, 360);
		return m;
	}

	private static Matrix About(double x, double y, double scale)
	{
		var m = Matrix.Identity;
		m.ScaleAt(scale, scale, x, y);
		return m;
	}

	private static Geometry Parse(string data)
	{
		var geometry = Geometry.Parse(data);
		geometry.Freeze();
		return geometry;
	}

	private static Geometry Exclude(Geometry shape, params string[] holes)
	{
		Geometry cut = Parse(holes[0]);
		for (int i = 1; i < holes.Length; i++) cut = new CombinedGeometry(GeometryCombineMode.Union, cut, Parse(holes[i]));
		var result = new CombinedGeometry(GeometryCombineMode.Exclude, shape, cut);
		result.Freeze();
		return result;
	}

	private static SolidColorBrush Paint(string hex)
	{
		var brush = new SolidColorBrush((Color)ColorConverter.ConvertFromString(hex));
		brush.Freeze();
		return brush;
	}

	private static Matrix Place(double x, double y, double scale)
	{
		var m = Matrix.Identity;
		m.Scale(scale, scale);
		m.Translate(x, y);
		return m;
	}

	private void Opacity(Storyboard board, UIElement target, Func<double, double> value, double from, double to)
		=> Frames(board, target, new PropertyPath(UIElement.OpacityProperty), from, to, t => value(t), (time, v) => new LinearDoubleKeyFrame(v, time));

	private void Transform(Storyboard board, UIElement target, Func<double, Matrix> value, double from, double to)
	{
		if (target.RenderTransform is not MatrixTransform) target.RenderTransform = new MatrixTransform(value(from));
		var animation = new MatrixAnimationUsingKeyFrames { FillBehavior = FillBehavior.HoldEnd };
		foreach (double t in Samples(from, to))
			animation.KeyFrames.Add(new DiscreteMatrixKeyFrame(value(t), KeyTime.FromTimeSpan(TimeSpan.FromSeconds(t - from))));
		Storyboard.SetTarget(animation, target);
		Storyboard.SetTargetProperty(animation, new PropertyPath("(UIElement.RenderTransform).(MatrixTransform.Matrix)"));
		board.Children.Add(animation);
	}

	private void Frames(Storyboard board, UIElement target, PropertyPath path, double from, double to, Func<double, double> value, Func<KeyTime, double, DoubleKeyFrame> frame)
	{
		var animation = new DoubleAnimationUsingKeyFrames { FillBehavior = FillBehavior.HoldEnd };
		foreach (double t in Samples(from, to))
			animation.KeyFrames.Add(frame(KeyTime.FromTimeSpan(TimeSpan.FromSeconds(t - from)), value(t)));
		Storyboard.SetTarget(animation, target);
		Storyboard.SetTargetProperty(animation, path);
		board.Children.Add(animation);
	}

	private BootPreludeTimeline.Frame At(double t) => BootPreludeTimeline.At(t, _reduced);

	// Key-frame times from `from` to `to` at Fps, always ending exactly on `to`: the dive's last key frame is the
	// prelude's last frame (solid crimson), never one a float step short of it.
	private static IEnumerable<double> Samples(double from, double to)
	{
		int count = Math.Max(1, (int)Math.Ceiling((to - from) * Fps - 1e-9));
		for (int i = 0; i < count; i++) yield return from + i / Fps;
		yield return to;
	}

	// Both storyboards are built over the same elements: the intro from 0 to the family's end, the dive after it.
	private void Both(Action<Storyboard, double, double> build)
	{
		build(_intro, 0, _introEnd);
		build(_dive, _introEnd, _introEnd + _diveLength);
	}

	private static UIElement WorldVisual(string hex)
	{
		var colour = (Color)ColorConverter.ConvertFromString(hex);
		var glow = new Ellipse { Width = 30, Height = 30, Fill = new RadialGradientBrush(Color.FromArgb(90, colour.R, colour.G, colour.B), Color.FromArgb(0, colour.R, colour.G, colour.B)) };
		Canvas.SetLeft(glow, -15); Canvas.SetTop(glow, -15);
		var body = new Ellipse { Width = 14, Height = 14, Fill = new SolidColorBrush(colour) };
		Canvas.SetLeft(body, -7); Canvas.SetTop(body, -7);
		var light = new Ellipse { Width = 5.3, Height = 5.3, Fill = new SolidColorBrush(Color.FromArgb(115, 255, 255, 255)) };
		Canvas.SetLeft(light, -5.1); Canvas.SetTop(light, -5.1);
		return new Canvas { Children = { glow, body, light }, Opacity = 0 };
	}

	private void Build()
	{
		var stars = CoreMarkDrawing.StarField();
		stars.Opacity = 0;
		_canvas.Children.Add(stars);
		Both((board, from, to) => Opacity(board, stars, t => At(t).Stars, from, to));

		// Matrix of the whole mark at time t: Eternal's own rise and scale, the camera's dive, the screen mapping.
		var front = BootPreludeTimeline.OrbitPoint(Math.PI / 2);
		Matrix Mark(double t)
		{
			var f = At(t);
			var m = About(BootPreludeTimeline.HeartX, BootPreludeTimeline.HeartY, f.EternalScale);
			m.Translate(0, f.Rise);
			m.Append(About(front.X, front.Y, f.Camera));
			m.Append(Base());
			return m;
		}
		Matrix Scene(double t) { var m = About(front.X, front.Y, At(t).Camera); m.Append(Base()); return m; }

		var mark = new Canvas { Opacity = 0 };
		_canvas.Children.Add(mark);
		Both((board, from, to) => { Opacity(board, mark, t => At(t).EternalAlpha, from, to); Transform(board, mark, Mark, from, to); });
		var platinum = Paint("#D6DCE4");
		mark.Children.Add(new System.Windows.Shapes.Path { Data = Exclude(Parse(BootPreludeArt.Back), BootPreludeArt.BackGap), Fill = platinum });
		var behind = new Canvas();
		mark.Children.Add(behind);
		mark.Children.Add(new System.Windows.Shapes.Path { Data = Exclude(Parse(BootPreludeArt.Lock), BootPreludeArt.LockCut, BootPreludeArt.EternalSocket), Fill = platinum });
		foreach (var (data, fill) in BootPreludeArt.EternalHeart) mark.Children.Add(new System.Windows.Shapes.Path { Data = Parse(data), Fill = Paint(fill) });
		mark.Children.Add(new System.Windows.Shapes.Path { Data = Parse(BootPreludeArt.Front), Fill = platinum });
		var before = new Canvas();
		mark.Children.Add(before);

		// The worlds: one copy behind the lock and one in front; each shows only on its side of the orbit.
		for (int j = 0; j < BootPreludeTimeline.WorldCount; j++)
		{
			int index = j;
			foreach (bool near in new[] { false, true })
			{
				var world = WorldVisual(BootPreludeTimeline.WorldColours[j]);
				(near ? before : behind).Children.Add(world);
				Both((board, from, to) =>
				{
					Opacity(board, world, t =>
					{
						var worlds = At(t).Worlds;
						if (worlds.Count <= index) return 0;
						var w = worlds[index];
						return (Math.Sin(w.T) > 0) == near ? w.Alpha * (near ? 1 : 0.55) : 0;
					}, from, to);
					Transform(board, world, t =>
					{
						var worlds = At(t).Worlds;
						if (worlds.Count <= index) return Matrix.Identity;
						var p = BootPreludeTimeline.OrbitPoint(worlds[index].T);
						return Place(p.X, p.Y, worlds[index].Scale);
					}, from, to);
				});
				// Core's world breathes while the family waits for Big Picture.
				if (index == 0 && near)
				{
					var pulse = new DoubleAnimation(1, 0.7, TimeSpan.FromSeconds(1.4)) { EasingFunction = new SineEase() };
					Storyboard.SetTarget(pulse, ((Canvas)world).Children[0]);
					Storyboard.SetTargetProperty(pulse, new PropertyPath(UIElement.OpacityProperty));
					_pulse.Children.Add(pulse);
				}
			}
		}

		// The streak: a short bright tail that runs once round the orbit (12 dots each side of the lock).
		var streakBrush = Paint("#FFE3F2");
		for (int j = 0; j < 12; j++)
		{
			int index = j;
			foreach (bool near in new[] { false, true })
			{
				double r = 1.4 - index * 0.08;
				var dot = new Ellipse { Width = 2 * r, Height = 2 * r, Fill = streakBrush, Opacity = 0 };
				Canvas.SetLeft(dot, -r); Canvas.SetTop(dot, -r);
				var holder = new Canvas { Children = { dot } };
				(near ? before : behind).Children.Add(holder);
				Both((board, from, to) =>
				{
					Opacity(board, dot, t =>
					{
						var f = At(t);
						if (f.StreakHead is not { } head) return 0;
						double a = head - index * 0.09;
						return (Math.Sin(a) > 0) == near ? f.StreakAlpha * (1 - index / 12.0) : 0;
					}, from, to);
					Transform(board, holder, t =>
					{
						var f = At(t);
						var p = BootPreludeTimeline.OrbitPoint((f.StreakHead ?? 0) - index * 0.09);
						return Place(p.X, p.Y, 1);
					}, from, to);
				});
			}
		}

		// The glint where Eternal's diamond will be: a four-pointed star in pink light.
		var glint = new Canvas { Opacity = 0 };
		var star = Parse("M0,-1 L0.08,0 L0,1 L-0.08,0 Z M-0.75,0 L0,-0.08 L0.75,0 L0,0.08 Z");
		glint.Children.Add(new System.Windows.Shapes.Path { Data = star, Fill = Paint("#FFBEE6"), Effect = new System.Windows.Media.Effects.BlurEffect { Radius = 0.12 } });
		glint.Children.Add(new System.Windows.Shapes.Path { Data = star, Fill = Brushes.White });
		_canvas.Children.Add(glint);
		Both((board, from, to) =>
		{
			Opacity(board, glint, t => At(t).GlintAlpha, from, to);
			Transform(board, glint, t =>
			{
				var m = Place(BootPreludeTimeline.HeartX, BootPreludeTimeline.HeartY, Math.Max(0.001, 26 * At(t).GlintSize));
				m.Append(Scene(t));
				return m;
			}, from, to);
		});

		var crimson = new Rectangle { Width = 1280, Height = 720, Fill = new SolidColorBrush(CoreCrimson), Opacity = 0, IsHitTestVisible = false };
		_canvas.Children.Add(crimson);
		Both((board, from, to) => Opacity(board, crimson, t => At(t).Crimson, from, to));
		_canvas.Children.Add(_cover);
	}
}

// The arcade boot sound (docs/eternal/brand/sound/eternal-core-boot.ogg, converted to
// 16-bit PCM WAV and embedded in GamingMode.exe). Played with winmm's PlaySound from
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
