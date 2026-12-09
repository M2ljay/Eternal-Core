using System;
using System.Collections.Generic;
using System.Net.Sockets;
using System.Net.WebSockets;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;

namespace GamingMode.Services;

// Eternal Core Mark III: what Core does with the TV, and when. Platform-neutral; the
// Windows pieces (DPAPI key storage, ARP lookup, power events) are injected.
//
// Rules:
// - Wake/boot into Gaming Mode: only a TV that was off is taken over (Wake-on-LAN, wait,
//   switch to Core's HDMI). A TV already on is in use, so it is left on whatever it shows.
// - Sleep/shutdown: turn the TV off only while it shows Core's HDMI (ShouldTurnOff).
// - Stream mode (CoreStreamMode.cs): while the PC streams to another device, or "Keep TV out of it"
//   is on, nothing at all is sent to the TV: no Wake-on-LAN, no input switch, no turn-off, no pairing
//   prompt. Every sending entry point asks the hold first and logs why it stopped.
// - Every step is time-boxed and failures are logged without the client key. Nothing
//   here ever blocks Gaming Mode: callers run it beside the mode switch, not before it.
internal interface ITvPairingStore
{
	string? ClientKey { get; }
	string? CertificateSha256 { get; }
	void Save(string clientKey, string? certificateSha256);
	void Clear();
}

internal enum TvOutcome { Done, Disabled, NotConfigured, NotPaired, Unreachable, PromptTimedOut, Rejected, CertificateChanged, SkippedOtherInput, LeftOnInUse, StreamMode, Failed }

internal readonly record struct TvResult(TvOutcome Outcome, string? Detail = null, string? MacAddress = null)
{
	internal bool Ok => Outcome is TvOutcome.Done or TvOutcome.SkippedOtherInput or TvOutcome.LeftOnInUse or TvOutcome.StreamMode;
}

// 3.4.25 (AL1): Windows' SDR content brightness (Settings > Display > HDR > SDR content brightness), the fallback the
// TV brightness slider drives when the TV cannot be reached or refuses every picture write. Level: null while the
// display has no advanced colour (HDR) on, where Windows has no such slider.
internal interface ISdrBrightness
{
	int? Level();
	bool SetLevel(int level);
}

// 3.4.25 (AL1): slider writes, coalesced. One write runs at a time; values that arrive meanwhile replace each other, and
// only the latest is written next, no sooner than Spacing after the previous write started. Every caller whose value was
// replaced gets the answer of the write that carried the newer value, so a drag never queues a burst at the TV.
internal sealed class LatestValueWriter<T>
{
	internal static readonly TimeSpan DefaultSpacing = TimeSpan.FromMilliseconds(130);
	private readonly object _sync = new();
	private readonly Func<int, Task<T>> _write;
	private readonly TimeSpan _spacing;
	private readonly Func<long> _nowMs;
	private readonly Func<TimeSpan, Task> _delay;
	private bool _busy, _hasNext;
	private int _next;
	private long _lastStart = long.MinValue / 2;
	private List<TaskCompletionSource<T>> _waiters = new();

	internal LatestValueWriter(Func<int, Task<T>> write, TimeSpan? spacing = null, Func<long>? nowMs = null, Func<TimeSpan, Task>? delay = null)
	{
		_write = write;
		_spacing = spacing ?? DefaultSpacing;
		_nowMs = nowMs ?? (() => Environment.TickCount64);
		_delay = delay ?? (wait => Task.Delay(wait));
	}

	internal Task<T> Submit(int value)
	{
		var waiter = new TaskCompletionSource<T>(TaskCreationOptions.RunContinuationsAsynchronously);
		lock (_sync)
		{
			_next = value; _hasNext = true; _waiters.Add(waiter);
			if (_busy) return waiter.Task;
			_busy = true;
		}
		_ = PumpAsync();
		return waiter.Task;
	}

	private async Task PumpAsync()
	{
		while (true)
		{
			long wait;
			lock (_sync)
			{
				if (!_hasNext) { _busy = false; return; }
				wait = _lastStart + (long)_spacing.TotalMilliseconds - _nowMs();
			}
			if (wait > 0) await _delay(TimeSpan.FromMilliseconds(wait)).ConfigureAwait(false);
			int value;
			List<TaskCompletionSource<T>> waiters;
			lock (_sync)
			{
				value = _next; _hasNext = false;
				waiters = _waiters; _waiters = new();
				_lastStart = _nowMs();
			}
			try
			{
				T result = await _write(value).ConfigureAwait(false);
				foreach (var waiter in waiters) waiter.TrySetResult(result);
			}
			catch (Exception error)
			{
				foreach (var waiter in waiters) waiter.TrySetException(error);
			}
		}
	}
}

internal sealed class TvController
{
	private readonly Func<TvSettings> _settings;
	private readonly ITvPairingStore _pairing;
	private readonly Action<string> _log;
	// 3.4.22 (Z6): the picture read's failure is logged once per run.
	private bool _pictureReadLogged;
	// 3.4.24 (AD4): the brightness read on its own logged once per run.
	private bool _brightnessReadLogged;
	// 3.4.23 (AC12): which picture key the TV takes for its brightness: "oledLight" (webOS 3.5 to 6 OLEDs) or "backlight"
	// (LCDs, and webOS 22 and later, where an OLED's pixel brightness is "backlight" too). Learnt from the last picture read
	// (the key the TV answered with) or from the last set it accepted; null until then (oledLight is tried first).
	private bool? _brightnessIsOled;
	private readonly Func<string, byte[]?> _resolveMac;
	private readonly int _plainPort;
	private readonly Func<string?> _hold;
	private readonly SemaphoreSlim _gate = new(1, 1);
	// 3.4.25 (AL1, agent.log 8 Dec: every slider move answered "401 insufficient permissions"): picture writes.
	// - 3.4.26 (AN10): the write routes (direct, alert-close, alert-press) and their read-back are described at
	//   TvWriteRoute; what each route did is remembered for this pairing (a fingerprint held in memory only, never the key).
	// - A TV that does not answer is not asked again for TvRetryAfter; the slider drives Windows' SDR brightness meanwhile.
	// - Each failure reason is logged once per run.
	internal static readonly TimeSpan TvRetryAfter = TimeSpan.FromSeconds(15);
	private long _unreachableUntil;
	private string? _brightnessPath;
	private readonly HashSet<string> _loggedReasons = new(StringComparer.Ordinal);
	private readonly ISdrBrightness? _sdr;
	private readonly Func<bool?> _hdr;
	private readonly Func<long> _nowMs;
	private readonly LatestValueWriter<TvPictureState> _brightnessWriter;
	// 3.4.26 (AN10): the pauses of the write routes and their read-back (tests shorten them).
	private readonly Func<TimeSpan, CancellationToken, Task> _pause;
	// 3.4.27 (AV2, TvWake.cs): the Wake-on-LAN rounds (mac, the TV's last address, stop) and where a MAC learnt while the
	// TV is on is saved (config.json, beside the TV's address; never tv-pairing.json).
	private readonly Func<byte[], string?, CancellationToken, Task> _wake;
	private readonly Action<string>? _learnMac;
	private long _macCheckedAt = long.MinValue / 2;
	internal static readonly TimeSpan WakeRoundsLimit = TimeSpan.FromSeconds(15);

	// hold: why the TV must be left alone right now (Stream mode), or null. sdr: Windows' SDR content brightness (the
	// slider's fallback). hdr: whether the PC sends HDR now (picture modes are sent in the TV's HDR spelling).
	internal TvController(Func<TvSettings> settings, ITvPairingStore pairing, Action<string> log,
		Func<string, byte[]?>? resolveMac = null, int plainPort = LgWebOsProtocol.PlainPort, Func<string?>? hold = null,
		ISdrBrightness? sdr = null, Func<bool?>? hdr = null, Func<long>? nowMs = null, TimeSpan? brightnessSpacing = null,
		Func<TimeSpan, CancellationToken, Task>? pause = null,
		Func<byte[], string?, CancellationToken, Task>? wake = null, Action<string>? learnMac = null)
	{
		_settings = settings; _pairing = pairing; _log = log;
		_resolveMac = resolveMac ?? (_ => null);
		_plainPort = plainPort;
		_hold = hold ?? (() => null);
		_sdr = sdr;
		_hdr = hdr ?? (() => null);
		_nowMs = nowMs ?? (() => Environment.TickCount64);
		_pause = pause ?? ((wait, cancellation) => Task.Delay(wait, cancellation));
		_wake = wake ?? ((mac, address, stop) => TvWake.SendRoundsAsync(mac, TvWake.Targets(address, TvWake.LocalPrefix(address)),
			LgWebOsClient.SendWakePacketAsync, (wait, token) => Task.Delay(wait, token), _log, stop));
		_learnMac = learnMac;
		_brightnessWriter = new LatestValueWriter<TvPictureState>(level => WriteBrightnessAsync(level, TvBrightnessBudget), brightnessSpacing);
	}

	private static readonly TimeSpan TvBrightnessBudget = TimeSpan.FromSeconds(3);

	// Which path the brightness slider drives now: "tv", "windows-sdr", or null before the first read or write.
	internal string? BrightnessPath => _brightnessPath;

	private void LogOnce(string reason, string line)
	{
		bool first;
		lock (_loggedReasons) first = _loggedReasons.Add(reason);
		if (first) _log(line);
	}

	// A fingerprint of the current pairing, in memory only (string hashes are randomised per process); never logged.
	private int? PairingFingerprint() =>
		_pairing.ClientKey is { } key ? HashCode.Combine(StringComparer.Ordinal.GetHashCode(key), _pairing.CertificateSha256 ?? "") : null;

	// True (and one log line) when Stream mode holds the TV; what names the action that was skipped.
	private bool Held(string what)
	{
		string? reason;
		// A hold that cannot answer keeps the TV alone: the TV must never be disturbed by mistake.
		try { reason = _hold(); }
		catch { reason = "the Stream mode check failed"; }
		if (reason is null) return false;
		_log($"TV: Stream mode ({reason}); nothing sent to the TV ({what}).");
		return true;
	}

	internal static string CoreInput(TvSettings settings) => LgWebOsProtocol.NormalizeInput(settings.CoreInput) ?? LgWebOsProtocol.DefaultCoreInput;

	// ---------- automatic ----------

	internal async Task<TvResult> WakeAndSwitchAsync(TimeSpan budget, CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (!settings.Enabled || !settings.TurnOnWithCore) return new(TvOutcome.Disabled);
		if (Held("wake and input switch")) return new(TvOutcome.StreamMode);
		using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
		deadline.CancelAfter(budget);
		try
		{
			// Asked before Wake-on-LAN: a TV that is already on is someone's, and Core does not
			// switch it away from what they are watching. Unknown (not paired, not answering,
			// a firmware without the power API) is treated as off.
			if (await IsInUseAsync(settings, TimeSpan.FromSeconds(3), deadline.Token).ConfigureAwait(false))
			{
				_log("TV: already on and in use; left as it is.");
				return new(TvOutcome.LeftOnInUse);
			}
			// 3.4.27 (AV2): the magic packet in rounds over about ten seconds (TvWake.cs), beside the reconnect below,
			// which goes on at once; the rounds stop once the TV answers.
			CancellationTokenSource? rounds = StartWakeRounds(settings, cancellation);
			if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
			if (_pairing.ClientKey is null) return new(TvOutcome.NotPaired);
			// The TV needs a few seconds after Wake-on-LAN before its websocket answers.
			while (true)
			{
				// A stream that starts while the TV is waking still keeps the input where it is.
				if (Held("input switch after wake")) { StopWakeRounds(rounds); return new(TvOutcome.StreamMode); }
				TvResult result = await SwitchCoreInputCoreAsync(settings, TimeSpan.FromSeconds(3), deadline.Token).ConfigureAwait(false);
				if (result.Outcome != TvOutcome.Unreachable) { StopWakeRounds(rounds); return result; }
				await Task.Delay(1500, deadline.Token).ConfigureAwait(false);
			}
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested)
		{
			_log("TV: did not answer before the wake deadline.");
			return new(TvOutcome.Unreachable);
		}
	}

	// 3.4.27 (AV2): starts the Wake-on-LAN rounds; null when no valid MAC is saved. They run on their own (at most
	// WakeRoundsLimit), so a wake that ends early (not paired, no address) still sends every round.
	private CancellationTokenSource? StartWakeRounds(TvSettings settings, CancellationToken cancellation)
	{
		if (!LgWebOsProtocol.TryParseMac(settings.MacAddress, out byte[] mac))
		{
			_log("TV: no valid MAC address saved; skipping Wake-on-LAN and trying the input switch only.");
			return null;
		}
		var stop = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
		stop.CancelAfter(WakeRoundsLimit);
		Task run;
		try { run = _wake(mac, settings.Address, stop.Token) ?? Task.CompletedTask; }
		catch (Exception error) { _log("TV wake: Wake-on-LAN could not start (" + error.GetType().Name + ")."); run = Task.CompletedTask; }
		_ = run.ContinueWith(done =>
		{
			if (done.IsFaulted) _log("TV wake: Wake-on-LAN stopped (" + (done.Exception?.InnerException?.GetType().Name ?? "error") + ").");
			lock (stop) stop.Dispose();
		}, TaskScheduler.Default);
		return stop;
	}

	private static void StopWakeRounds(CancellationTokenSource? rounds)
	{
		if (rounds is null) return;
		try { lock (rounds) rounds.Cancel(); } catch (ObjectDisposedException) { /* The rounds already ended. */ }
	}

	// 3.4.27 (AV2): after a session the TV accepted (so the TV is on at that address), the MAC the PC's ARP table holds for
	// it is saved when it differs from the saved one; looked up at most every TvWake.MacRecheck, off the session's path.
	private void LearnMacWhileOn(string address)
	{
		if (_learnMac is null) return;
		long now = _nowMs();
		lock (_loggedReasons)
		{
			if (now - _macCheckedAt < (long)TvWake.MacRecheck.TotalMilliseconds) return;
			_macCheckedAt = now;
		}
		_ = Task.Run(() =>
		{
			try
			{
				if (TvWake.MacToLearn(_settings().MacAddress, _resolveMac(address)) is not { } mac) return;
				_learnMac(mac);
				_log("TV: MAC address learnt while the TV was on and saved (for Wake-on-LAN).");
			}
			catch (Exception error) { LogOnce("mac-learn", "TV: MAC address could not be learnt (" + error.GetType().Name + ")."); }
		});
	}

	internal async Task<TvResult> TurnOffIfShowingCoreAsync(TimeSpan budget, CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (!settings.Enabled || !settings.TurnOffWithCore) return new(TvOutcome.Disabled);
		if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
		if (_pairing.ClientKey is not { } key) return new(TvOutcome.NotPaired);
		if (Held("turn-off on sleep/shutdown")) return new(TvOutcome.StreamMode);
		string input = CoreInput(settings);
		using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
		deadline.CancelAfter(budget);
		try
		{
		// Each step gets half the budget, so a TV that ignores the saved key is recognised
		// (and reported) before the overall deadline.
		TimeSpan step = TimeSpan.FromTicks(budget.Ticks / 2);
		return await WithSessionAsync(settings.Address!, key, step, deadline.Token, async session =>
		{
			var foreground = await session.RequestAsync(LgWebOsProtocol.ForegroundAppMessage, step, deadline.Token).ConfigureAwait(false);
			if (!LgWebOsProtocol.ShouldTurnOff(foreground.AppId, input))
			{
				_log($"TV: left on; it shows \"{Safe(foreground.AppId)}\", not Core's {input}.");
				return new TvResult(TvOutcome.SkippedOtherInput, foreground.AppId);
			}
			var off = await session.RequestAsync(LgWebOsProtocol.TurnOffMessage, step, deadline.Token).ConfigureAwait(false);
			_log(off.ReturnValue == true ? $"TV: turned off (it was showing Core's {input})." : $"TV: turn-off request answered {Safe(off.Error)}.");
			return new TvResult(off.ReturnValue == true ? TvOutcome.Done : TvOutcome.Failed, off.Error);
		}).ConfigureAwait(false);
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested)
		{
			_log("TV: did not answer before the sleep/shutdown deadline; left as it is.");
			return new(TvOutcome.Unreachable);
		}
	}

	// ---------- from the Gaming Mode page ----------

	internal async Task<TvResult> PairAsync(Action? onPrompt, CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
		// Pairing puts a prompt on the TV's screen.
		if (Held("pairing prompt")) return new(TvOutcome.StreamMode);
		await _gate.WaitAsync(cancellation).ConfigureAwait(false);
		try
		{
			// A new pairing re-pins the certificate, so no pinned value is passed here.
			await using var session = await LgWebOsClient.Session.ConnectAsync(settings.Address!, null, _plainPort, TimeSpan.FromSeconds(5), cancellation).ConfigureAwait(false);
			var result = await session.RegisterAsync(null, TimeSpan.FromSeconds(60), onPrompt, cancellation).ConfigureAwait(false);
			switch (result.Outcome)
			{
				case LgWebOsClient.RegisterOutcome.Registered:
					_pairing.Save(result.ClientKey!, session.Secure ? session.CertificateSha256 : null);
					// 3.4.25 (AL1): a new pairing may grant what the old one was refused.
					// 3.4.26 (AN10): and every write route is tried again.
					_routes = new RouteMemory(); _unreachableUntil = 0;
					string? mac = null;
					if (!LgWebOsProtocol.TryParseMac(settings.MacAddress, out _) && _resolveMac(settings.Address!) is { Length: 6 } found)
						mac = LgWebOsProtocol.FormatMac(found);
					_log($"TV: paired over {(session.Secure ? "wss (port 3001)" : "ws (port 3000)")}.{(mac is null ? "" : " MAC address read from the network.")}");
					return new(TvOutcome.Done, null, mac);
				case LgWebOsClient.RegisterOutcome.Rejected: _log("TV: pairing was declined on the TV."); return new(TvOutcome.Rejected);
				case LgWebOsClient.RegisterOutcome.PromptTimedOut: _log("TV: pairing prompt was not accepted in time."); return new(TvOutcome.PromptTimedOut);
				default: _log("TV: pairing failed: " + Safe(result.Detail)); return new(TvOutcome.Failed, result.Detail);
			}
		}
		catch (Exception error) when (IsNetwork(error))
		{
			_log("TV: not reachable for pairing: " + Safe(error.Message));
			return new(TvOutcome.Unreachable, error.Message);
		}
		finally { _gate.Release(); }
	}

	internal async Task<TvResult> TurnOnAsync(CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (!LgWebOsProtocol.TryParseMac(settings.MacAddress, out byte[] mac)) return new(TvOutcome.NotConfigured);
		if (Held("turn on")) return new(TvOutcome.StreamMode);
		await LgWebOsClient.SendWakeAsync(mac, settings.Address, cancellation).ConfigureAwait(false);
		return new(TvOutcome.Done);
	}

	internal async Task<TvResult> SwitchCoreInputAsync(CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
		if (_pairing.ClientKey is null) return new(TvOutcome.NotPaired);
		if (Held("input switch")) return new(TvOutcome.StreamMode);
		return await SwitchCoreInputCoreAsync(settings, TimeSpan.FromSeconds(5), cancellation).ConfigureAwait(false);
	}

	// The page's own "Turn off" button is an explicit request, so it does not check the input.
	internal async Task<TvResult> TurnOffNowAsync(CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
		if (_pairing.ClientKey is not { } key) return new(TvOutcome.NotPaired);
		if (Held("turn off")) return new(TvOutcome.StreamMode);
		return await WithSessionAsync(settings.Address!, key, TimeSpan.FromSeconds(5), cancellation, async session =>
		{
			var off = await session.RequestAsync(LgWebOsProtocol.TurnOffMessage, TimeSpan.FromSeconds(5), cancellation).ConfigureAwait(false);
			return new TvResult(off.ReturnValue == true ? TvOutcome.Done : TvOutcome.Failed, off.Error);
		}).ConfigureAwait(false);
	}

	// Console guards' wake check: read only, whether the TV shows Core's input right now. Null when it
	// cannot tell (TV control off, not paired, off or not answering, or Stream mode holds the TV).
	internal async Task<bool?> ShowsCoreInputAsync(TimeSpan budget, CancellationToken cancellation)
	{
		TvSettings settings = _settings();
		if (!settings.Enabled || string.IsNullOrWhiteSpace(settings.Address) || _pairing.ClientKey is not { } key) return null;
		if (Held("input check")) return null;
		string input = CoreInput(settings);
		bool? shows = null;
		try
		{
			TvResult result = await WithSessionAsync(settings.Address!, key, budget, cancellation, async session =>
			{
				var foreground = await session.RequestAsync(LgWebOsProtocol.ForegroundAppMessage, budget, cancellation).ConfigureAwait(false);
				shows = LgWebOsProtocol.ForegroundIsInput(foreground.AppId, input);
				return new TvResult(TvOutcome.Done, foreground.AppId);
			}).ConfigureAwait(false);
			return result.Outcome == TvOutcome.Done ? shows : null;
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested) { return null; }
	}

	// ---------- 3.4.15: Quick Access (QUEUE-3.4.15 items 27, 28) ----------
	// The TV's own volume (Quick Access's slider while the output is the paired TV), its picture mode and OLED light. Each
	// call is one short session with the saved key (DPAPI-protected by the pairing store; never read here beyond handing
	// it to the TV). Stream mode holds the TV: nothing is sent, reads included. Unknown values stay null.

	internal readonly record struct TvAudio(TvOutcome Outcome, int? Volume = null, bool? Muted = null);
	// 3.4.25 (AL1): Path is the path the brightness slider drives ("tv" or "windows-sdr"); SdrLevel is Windows' SDR content
	// brightness (0..100) while that path is live.
	internal readonly record struct TvPictureState(TvOutcome Outcome, string? Mode = null, int? OledLight = null, int? Backlight = null,
		string? Path = null, int? SdrLevel = null);

	private (TvSettings Settings, string? Key, TvOutcome? Stop) Ready(string what)
	{
		TvSettings settings = _settings();
		if (string.IsNullOrWhiteSpace(settings.Address)) return (settings, null, TvOutcome.NotConfigured);
		if (_pairing.ClientKey is not { } key) return (settings, null, TvOutcome.NotPaired);
		if (Held(what)) return (settings, null, TvOutcome.StreamMode);
		return (settings, key, null);
	}

	internal async Task<TvAudio> GetAudioAsync(TimeSpan budget, CancellationToken cancellation)
	{
		var (settings, key, stop) = Ready("volume read");
		if (stop is { } outcome) return new(outcome);
		LgWebOsProtocol.TvVolume volume = default;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, async session =>
		{
			volume = LgWebOsProtocol.ParseVolume(await session.RequestJsonAsync(LgWebOsProtocol.GetVolumeMessage, budget, cancellation).ConfigureAwait(false));
			return new TvResult(volume.Volume is null ? TvOutcome.Failed : TvOutcome.Done);
		}).ConfigureAwait(false);
		return new(result.Outcome, volume.Volume, volume.Muted);
	}

	internal async Task<TvAudio> SetVolumeAsync(int level, TimeSpan budget, CancellationToken cancellation)
	{
		var (settings, key, stop) = Ready("volume change");
		if (stop is { } outcome) return new(outcome);
		int wanted = LgWebOsProtocol.ClampPercent(level);
		LgWebOsProtocol.TvVolume after = default;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, async session =>
		{
			var set = await session.RequestAsync(id => LgWebOsProtocol.SetVolumeMessage(id, wanted), budget, cancellation).ConfigureAwait(false);
			if (set.ReturnValue != true) { _log($"TV: volume change answered {Safe(set.Error)}."); return new TvResult(TvOutcome.Failed, set.Error); }
			after = LgWebOsProtocol.ParseVolume(await session.RequestJsonAsync(LgWebOsProtocol.GetVolumeMessage, budget, cancellation).ConfigureAwait(false));
			return new TvResult(TvOutcome.Done);
		}).ConfigureAwait(false);
		return new(result.Outcome, after.Volume ?? (result.Outcome == TvOutcome.Done ? wanted : null), after.Muted);
	}

	internal async Task<TvPictureState> GetPictureAsync(TimeSpan budget, CancellationToken cancellation)
	{
		var (settings, key, stop) = Ready("picture read");
		if (stop is { } outcome) return new(outcome);
		// 3.4.25 (AL1): a TV that did not answer a moment ago is not waited for again; Windows' SDR brightness stands in.
		if (_nowMs() < _unreachableUntil && SdrFallbackView() is { } waiting) return waiting;
		LgWebOsProtocol.TvPicture picture = default;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, async session =>
		{
			string reply = await session.RequestJsonAsync(LgWebOsProtocol.GetPictureMessage, budget, cancellation).ConfigureAwait(false);
			picture = LgWebOsProtocol.ParsePicture(reply);
			// 3.4.22 (Z6, tour 3.4.21: Quick Access > Core's TV picture row still had no value): the mode asked on its own when
			// the combined read gave none, and the TV's answer logged once per run so the next tour names the cause.
			if (picture.Mode is null)
			{
				string single = await session.RequestJsonAsync(LgWebOsProtocol.GetPictureModeMessage, budget, cancellation).ConfigureAwait(false);
				LgWebOsProtocol.TvPicture mode = LgWebOsProtocol.ParsePicture(single);
				if (mode.Mode is not null) picture = picture with { Mode = mode.Mode };
				if (!_pictureReadLogged)
				{
					_pictureReadLogged = true;
					_log(mode.Mode is not null
						? $"TV: picture read answered {Safe(LgWebOsProtocol.ParseReply(reply).Error)}; the mode alone was read."
						: $"TV: picture mode read answered {Safe(LgWebOsProtocol.ParseReply(single).Error)}.");
				}
			}
			// 3.4.24 (AD4, tour 3.4.23: no TV brightness slider in Quick Access > Core): the TV that refuses the combined read
			// (the key that is not its own: "backlight" on an older OLED, "oledLight" on an LCD or a webOS 22+ OLED) gave no
			// brightness either, so the slider was never drawn. The brightness key is asked on its own, the key the TV took
			// last first, then the other; the outcome logged once per run.
			if (picture.OledLight is null && picture.Backlight is null)
			{
				bool oledFirst = _brightnessIsOled ?? true;
				foreach (bool oled in new[] { oledFirst, !oledFirst })
				{
					string name = oled ? "oledLight" : "backlight";
					string alone = await session.RequestJsonAsync(id => LgWebOsProtocol.GetPictureKeyMessage(id, name)!, budget, cancellation).ConfigureAwait(false);
					LgWebOsProtocol.TvPicture level = LgWebOsProtocol.ParsePicture(alone);
					int? found = oled ? level.OledLight : level.Backlight;
					if (found is null) continue;
					picture = oled ? picture with { OledLight = found } : picture with { Backlight = found };
					break;
				}
				if (!_brightnessReadLogged)
				{
					_brightnessReadLogged = true;
					_log(picture.OledLight is not null ? "TV: brightness read through \"oledLight\" alone."
						: picture.Backlight is not null ? "TV: brightness read through \"backlight\" alone."
						: "TV: the TV gave no brightness (neither \"oledLight\" nor \"backlight\").");
				}
			}
			return new TvResult(picture.Mode is null && picture.OledLight is null && picture.Backlight is null ? TvOutcome.Failed : TvOutcome.Done);
		}).ConfigureAwait(false);
		if (picture.OledLight is not null) _brightnessIsOled = true;
		else if (picture.Backlight is not null) _brightnessIsOled = false;
		string? shownMode = picture.Mode is { } raw ? LgWebOsProtocol.DisplayPictureMode(raw) : null;
		// 3.4.25 (AL1): which path the slider drives. The TV's while it answers and its writes are not known to be refused;
		// Windows' SDR brightness when the TV did not answer or refuses every write and Windows has the slider (HDR on).
		if (result.Outcome == TvOutcome.Unreachable) _unreachableUntil = _nowMs() + (long)TvRetryAfter.TotalMilliseconds;
		bool tvDead = result.Outcome is TvOutcome.Unreachable or TvOutcome.CertificateChanged || AllRoutesFailed();
		if (tvDead && SdrFallbackView(shownMode) is { } fallback) return fallback;
		bool hasLevel = picture.OledLight is not null || picture.Backlight is not null;
		if (result.Outcome == TvOutcome.Done && hasLevel) _brightnessPath = "tv";
		return new(result.Outcome, shownMode, picture.OledLight, picture.Backlight, hasLevel && !tvDead ? "tv" : null);
	}

	// Windows' SDR content brightness as the slider's value, or null when Windows has none (HDR off, no fallback wired).
	private TvPictureState? SdrFallbackView(string? mode = null)
	{
		int? level;
		try { level = _sdr?.Level(); } catch { level = null; }
		if (level is not int sdr) return null;
		if (_brightnessPath != "windows-sdr") _log("TV: the brightness slider drives Windows' SDR content brightness (the TV does not take picture writes now).");
		_brightnessPath = "windows-sdr";
		return new(TvOutcome.Done, mode, null, null, "windows-sdr", LgWebOsProtocol.ClampPercent(sdr));
	}

	// ---------- 3.4.26 (AN10): write routes, each proven by a read-back ----------
	// 3.4.25's alert route answered success while the C9 changed nothing and showed nothing (agent.log 8 Dec 23:20; Vonn
	// checked the TV's own Picture menu). Every picture write is now read back from the TV after a short pause; a route whose
	// write leaves the value where it was counts as failed for this pairing (one log line with the values) and the next
	// route is tried:
	//   direct       ssap://settings/setSystemSettings (the C9 answers 401);
	//   alert-close  createAlert whose handlers call luna://com.webos.settingsservice/setSystemSettings, closed after
	//                AlertCloseDelay (3.4.25 closed it at once, which may cancel "onclose" on this firmware);
	//   alert-press  the same alert left up and its one button pressed with OK through the pointer input socket, which
	//                runs "onClick" (for firmware where closeAlert does not run "onclose").
	// The route that moved the value is remembered for the pairing and tried first. When none moves it, the slider drives
	// Windows' SDR content brightness (HDR on). Brightness is written under the key the TV reads it by first (the C9 reads
	// "backlight"), then the other, and always read back by the read key: a key the settings service merely stores (a
	// webOS 4.5 OLED's "oledLight", perhaps) would read back as written while the picture stays the same.
	internal enum TvWriteRoute { Direct, AlertClose, AlertPress }
	private static readonly TvWriteRoute[] RouteOrder = { TvWriteRoute.Direct, TvWriteRoute.AlertClose, TvWriteRoute.AlertPress };
	internal static string RouteName(TvWriteRoute route) => route switch { TvWriteRoute.Direct => "direct", TvWriteRoute.AlertClose => "alert-close", _ => "alert-press" };
	internal static readonly TimeSpan AlertCloseDelay = TimeSpan.FromMilliseconds(300);
	internal static readonly TimeSpan AlertRenderDelay = TimeSpan.FromMilliseconds(300);
	internal static readonly TimeSpan AfterPressDelay = TimeSpan.FromMilliseconds(150);
	// The read-back: 250 ms after the write, and once more 450 ms later before the route counts as failed.
	internal static readonly TimeSpan[] VerifyWaits = { TimeSpan.FromMilliseconds(250), TimeSpan.FromMilliseconds(450) };

	// Per pairing (the in-memory fingerprint, never the key). Changed only inside a TV session (_gate held).
	private sealed class RouteMemory
	{
		internal int? Pairing;
		internal TvWriteRoute? Proven;
		internal bool ProvenOled;
		internal readonly HashSet<TvWriteRoute> Failed = new();
		internal TvWriteRoute? ModeProven;
		internal readonly HashSet<TvWriteRoute> ModeFailed = new();
	}
	private RouteMemory _routes = new();
	private RouteMemory Routes()
	{
		int? pairing = PairingFingerprint();
		if (_routes.Pairing != pairing) _routes = new RouteMemory { Pairing = pairing };
		return _routes;
	}
	private bool AllRoutesFailed()
	{
		RouteMemory memory = Routes();
		return memory.Pairing is not null && memory.Failed.Count == RouteOrder.Length;
	}
	// The brightness route proven for this pairing ("direct", "alert-close", "alert-press"), or null.
	internal string? ProvenBrightnessRoute => Routes().Proven is { } route ? RouteName(route) : null;

	private readonly record struct RouteSend(bool Answered, bool Refused, string? Error);

	// One write through one route. Answered: the TV took the request (only the read-back says whether it applied).
	private async Task<RouteSend> SendRouteAsync(LgWebOsClient.Session session, string address, TvWriteRoute route, Func<string, string> direct,
		Func<string, string> alert, TimeSpan budget, CancellationToken cancellation)
	{
		if (route == TvWriteRoute.Direct)
		{
			var set = await session.RequestAsync(direct, budget, cancellation).ConfigureAwait(false);
			return set.ReturnValue == true ? new(true, false, null) : new(false, LgWebOsProtocol.IsPermissionRefusal(set), set.Error ?? "no answer");
		}
		string created = await session.RequestJsonAsync(alert, budget, cancellation).ConfigureAwait(false);
		if (LgWebOsProtocol.ParseAlertId(created) is not { } alertId)
		{
			LgWebOsProtocol.SsapReply reply = LgWebOsProtocol.ParseReply(created);
			return new(false, LgWebOsProtocol.IsPermissionRefusal(reply), reply.Error ?? "no alert id");
		}
		string? pressError = null;
		if (route == TvWriteRoute.AlertClose) await _pause(AlertCloseDelay, cancellation).ConfigureAwait(false);
		else
		{
			await _pause(AlertRenderDelay, cancellation).ConfigureAwait(false);
			pressError = await PressOkAsync(session, address, budget, cancellation).ConfigureAwait(false);
			await _pause(AfterPressDelay, cancellation).ConfigureAwait(false);
		}
		// Closed in every case so nothing stays on screen; after a press the alert is normally gone already ("no such alert").
		var closed = await session.RequestAsync(id => LgWebOsProtocol.CloseAlertMessage(id, alertId), budget, cancellation).ConfigureAwait(false);
		if (route == TvWriteRoute.AlertClose && closed.ReturnValue != true)
			LogOnce("alert-close:" + Safe(closed.Error), $"TV: closing the settings alert answered {Safe(closed.Error)}.");
		return pressError is null ? new(true, false, null) : new(false, false, pressError);
	}

	// OK on the TV's pointer input socket (only an address on the paired TV itself). Null when sent, else why not.
	private async Task<string?> PressOkAsync(LgWebOsClient.Session session, string address, TimeSpan budget, CancellationToken cancellation)
	{
		string reply = await session.RequestJsonAsync(LgWebOsProtocol.PointerSocketMessage, budget, cancellation).ConfigureAwait(false);
		Uri? socket = LgWebOsProtocol.SafePointerSocket(LgWebOsProtocol.ParsePointerSocketPath(reply), address, session.Secure);
		if (socket is null) return "the pointer socket answered " + Safe(LgWebOsProtocol.ParseReply(reply).Error ?? "an address that is not the TV's");
		try
		{
			await LgWebOsClient.SendPointerFrameAsync(socket, session.CertificateSha256, LgWebOsProtocol.PointerButtonFrame("ENTER"), budget, cancellation).ConfigureAwait(false);
			return null;
		}
		catch (Exception error) when (IsNetwork(error) && !cancellation.IsCancellationRequested) { return "the pointer socket failed: " + Safe(error.Message); }
	}

	private static async Task<int?> ReadKeyAsync(LgWebOsClient.Session session, bool oled, TimeSpan budget, CancellationToken cancellation)
	{
		string name = oled ? "oledLight" : "backlight";
		LgWebOsProtocol.TvPicture level = LgWebOsProtocol.ParsePicture(await session.RequestJsonAsync(id => LgWebOsProtocol.GetPictureKeyMessage(id, name)!, budget, cancellation).ConfigureAwait(false));
		return oled ? level.OledLight : level.Backlight;
	}

	// The brightness now and the key the TV reads it by (the learnt key first, then the other).
	private async Task<(int? Level, bool Oled)> ReadBrightnessAsync(LgWebOsClient.Session session, TimeSpan budget, CancellationToken cancellation)
	{
		bool first = _brightnessIsOled ?? true;
		foreach (bool oled in new[] { first, !first })
			if (await ReadKeyAsync(session, oled, budget, cancellation).ConfigureAwait(false) is int level) { _brightnessIsOled = oled; return (level, oled); }
		return (null, first);
	}

	private async Task<int?> ReadBackAsync(LgWebOsClient.Session session, bool oled, int wanted, TimeSpan budget, CancellationToken cancellation)
	{
		int? last = null;
		foreach (TimeSpan wait in VerifyWaits)
		{
			await _pause(wait, cancellation).ConfigureAwait(false);
			last = await ReadKeyAsync(session, oled, budget, cancellation).ConfigureAwait(false);
			if (last == wanted) break;
		}
		return last;
	}

	private static async Task<string?> ReadModeAsync(LgWebOsClient.Session session, TimeSpan budget, CancellationToken cancellation) =>
		LgWebOsProtocol.ParsePicture(await session.RequestJsonAsync(LgWebOsProtocol.GetPictureModeMessage, budget, cancellation).ConfigureAwait(false)).Mode;

	// A route that did not apply: remembered for the pairing (a 401 on the direct write counts for every picture write; a
	// refused alert for both alert routes) and one log line per reason with the values.
	private void RouteFailed(RouteMemory memory, TvWriteRoute route, bool mode, RouteSend sent, string? before, string? after, string wanted)
	{
		(mode ? memory.ModeFailed : memory.Failed).Add(route);
		if (sent.Refused)
			foreach (TvWriteRoute same in route == TvWriteRoute.Direct ? new[] { TvWriteRoute.Direct } : new[] { TvWriteRoute.AlertClose, TvWriteRoute.AlertPress })
			{ memory.Failed.Add(same); memory.ModeFailed.Add(same); }
		if (mode ? memory.ModeProven == route : memory.Proven == route) { if (mode) memory.ModeProven = null; else memory.Proven = null; }
		string what = mode ? "picture mode" : "brightness";
		if (sent.Refused && route == TvWriteRoute.Direct)
			LogOnce("direct-refused", $"TV: picture writes answered {Safe(sent.Error)}; the TV's settings service is tried instead.");
		else if (sent.Refused)
			LogOnce("alert-refused", $"TV: the TV refused the settings alert ({Safe(sent.Error)}).");
		else if (!sent.Answered)
			LogOnce($"route-error:{what}:{RouteName(route)}", $"TV: {what} through {RouteName(route)} failed: {Safe(sent.Error)}.");
		else
			LogOnce($"route-unchanged:{what}:{RouteName(route)}",
				$"TV: {what} through {RouteName(route)} did not apply: before {before ?? "(no read)"}, after {after ?? "(no read)"}, wanted {wanted}.");
	}

	// mode: one of LgWebOsProtocol.PictureModes; anything else is refused before the TV is asked. The mode is sent in the
	// TV's HDR spelling while the PC sends HDR (hdrGame, hdrCinema, ...). 3.4.26 (AN10): through the routes above; a TV that
	// gives no mode to read back (the C9's mode read answers 500) has its route's answer taken as it is, so the route the
	// brightness read-back proved goes first.
	internal async Task<TvPictureState> SetPictureModeAsync(string? mode, TimeSpan budget, CancellationToken cancellation)
	{
		if (LgWebOsProtocol.NormalizePictureMode(mode) is not { } known) return new(TvOutcome.Failed);
		var (settings, key, stop) = Ready("picture mode change");
		if (stop is { } outcome) return new(outcome);
		bool hdr;
		try { hdr = _hdr() == true; } catch { hdr = false; }
		string tvMode = LgWebOsProtocol.PictureModeFor(known, hdr);
		string? used = null;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, async session =>
		{
			string? before = await ReadModeAsync(session, budget, cancellation).ConfigureAwait(false);
			if (string.Equals(before, tvMode, StringComparison.OrdinalIgnoreCase)) return new TvResult(TvOutcome.Done);
			RouteMemory memory = Routes();
			var order = new List<TvWriteRoute>();
			if (memory.ModeProven is { } proven) order.Add(proven);
			if (memory.Proven is { } bright && !order.Contains(bright) && !memory.ModeFailed.Contains(bright)) order.Add(bright);
			foreach (TvWriteRoute route in RouteOrder) if (!order.Contains(route) && !memory.ModeFailed.Contains(route)) order.Add(route);
			string? lastError = null;
			foreach (TvWriteRoute route in order)
			{
				if (memory.ModeFailed.Contains(route)) continue;
				RouteSend sent = await SendRouteAsync(session, settings.Address!, route,
					id => LgWebOsProtocol.SetPictureModeMessage(id, known)!,
					id => LgWebOsProtocol.LunaPictureModeMessage(id, tvMode)!, budget, cancellation).ConfigureAwait(false);
				if (!sent.Answered) { lastError = sent.Error; RouteFailed(memory, route, true, sent, before, null, tvMode); continue; }
				string? after = null;
				foreach (TimeSpan wait in VerifyWaits)
				{
					await _pause(wait, cancellation).ConfigureAwait(false);
					after = await ReadModeAsync(session, budget, cancellation).ConfigureAwait(false);
					if (after is null || string.Equals(after, tvMode, StringComparison.OrdinalIgnoreCase)) break;
				}
				if (after is null) LogOnce("mode-unverified", "TV: the TV gives no picture mode to read back; a mode write is taken as the TV answered it.");
				if (after is null || string.Equals(after, tvMode, StringComparison.OrdinalIgnoreCase))
				{
					memory.ModeProven = route; used = RouteName(route);
					return new TvResult(TvOutcome.Done);
				}
				RouteFailed(memory, route, true, sent, before, after, tvMode);
			}
			return new TvResult(TvOutcome.Failed, lastError ?? "no route changed the picture mode");
		}).ConfigureAwait(false);
		if (result.Outcome == TvOutcome.Done) _log($"TV: picture mode set to {tvMode}{(used is null or "direct" ? "" : $" ({used})")}.");
		return new(result.Outcome, result.Outcome == TvOutcome.Done ? known : null);
	}

	// 3.4.25 (AL1): the slider's writes are coalesced (LatestValueWriter: one in flight plus the latest value).
	internal Task<TvPictureState> SetOledLightAsync(int level, TimeSpan budget, CancellationToken cancellation) =>
		cancellation.CanBeCanceled ? _brightnessWriter.Submit(LgWebOsProtocol.ClampPercent(level)).WaitAsync(cancellation) : _brightnessWriter.Submit(LgWebOsProtocol.ClampPercent(level));

	private async Task<TvPictureState> WriteBrightnessAsync(int wanted, TimeSpan budget)
	{
		var (settings, key, stop) = Ready("OLED light change");
		if (stop is { } outcome) return new(outcome);
		bool away = _nowMs() < _unreachableUntil;
		if (away || AllRoutesFailed())
		{
			if (SdrWrite(wanted) is { } quick) return quick;
			// 3.4.26 (AN10): no route moved the TV's brightness for this pairing and Windows has no slider (HDR off). The TV is
			// not asked again until it is paired again or the brightness test runs; an unreachable TV is asked anyway.
			if (!away) return new(TvOutcome.Failed);
		}
		bool readOled = true;
		int? landed = null;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, CancellationToken.None, async session =>
		{
			var (before, oled) = await ReadBrightnessAsync(session, budget, CancellationToken.None).ConfigureAwait(false);
			readOled = oled;
			if (before == wanted) { landed = before; return new TvResult(TvOutcome.Done); }
			RouteMemory memory = Routes();
			var order = new List<TvWriteRoute>();
			if (memory.Proven is { } proven) order.Add(proven);
			foreach (TvWriteRoute route in RouteOrder) if (!order.Contains(route) && !memory.Failed.Contains(route)) order.Add(route);
			foreach (TvWriteRoute route in order)
			{
				if (memory.Failed.Contains(route)) continue;
				bool firstKey = memory.Proven == route ? memory.ProvenOled : oled;
				RouteSend last = new(false, false, null);
				int? after = before;
				foreach (bool writeOled in new[] { firstKey, !firstKey })
				{
					last = await SendRouteAsync(session, settings.Address!, route,
						id => LgWebOsProtocol.SetOledLightMessage(id, wanted, writeOled),
						id => LgWebOsProtocol.LunaBrightnessMessage(id, wanted, writeOled), budget, CancellationToken.None).ConfigureAwait(false);
					if (last.Refused) break;
					if (!last.Answered) continue;
					if (before is null)
					{
						LogOnce("brightness-unverified", "TV: the TV gives no brightness to read back; a brightness write is taken as the TV answered it.");
						landed = wanted;
						return new TvResult(TvOutcome.Done);
					}
					after = await ReadBackAsync(session, oled, wanted, budget, CancellationToken.None).ConfigureAwait(false);
					if (after == wanted)
					{
						if (memory.Proven != route || memory.ProvenOled != writeOled)
							_log($"TV: brightness is set through \"{(writeOled ? "oledLight" : "backlight")}\" ({RouteName(route)}); read back {after}.");
						memory.Proven = route; memory.ProvenOled = writeOled;
						landed = after;
						return new TvResult(TvOutcome.Done);
					}
				}
				RouteFailed(memory, route, false, last, Text(before), Text(after), Text(wanted)!);
			}
			LogOnce("brightness-no-route", "TV: no write route moved the TV's brightness (direct, alert-close, alert-press); the slider drives Windows' SDR content brightness while HDR is on.");
			return new TvResult(TvOutcome.Failed, "no route moved the brightness");
		}).ConfigureAwait(false);
		if (result.Outcome == TvOutcome.Done)
		{
			_brightnessPath = "tv";
			int level = landed ?? wanted;
			return new(TvOutcome.Done, null, readOled ? level : null, readOled ? null : level, "tv");
		}
		if (result.Outcome == TvOutcome.Unreachable) _unreachableUntil = _nowMs() + (long)TvRetryAfter.TotalMilliseconds;
		if (result.Outcome is TvOutcome.Unreachable or TvOutcome.Failed or TvOutcome.CertificateChanged && SdrWrite(wanted) is { } fallback) return fallback;
		return new(result.Outcome);
	}

	private static string? Text(int? value) => value?.ToString(System.Globalization.CultureInfo.InvariantCulture);

	// ---------- 3.4.26 (AN10): Quick Access > Core > Health > "Test TV brightness" ----------
	// Steps the brightness by 5 (down by 5 from 96 up) and back through every route, each key in turn, reads each step back,
	// and reports which route moved it; one agent.log line per route and one for the verdict. The verdict becomes the
	// pairing's route memory (the first route that moved it is the slider's; the others count as failed), so the test also
	// retries a TV whose routes all failed before.
	internal readonly record struct TvBrightnessTestStep(string Route, string? Key, bool Moved, bool Restored, int? Before, int? After, string? Detail);
	internal readonly record struct TvBrightnessTest(TvOutcome Outcome, int? Level, string? ReadKey, IReadOnlyList<TvBrightnessTestStep> Steps, string? Working,
		string? Path, string? Detail = null);

	internal async Task<TvBrightnessTest> TestBrightnessAsync(TimeSpan budget, CancellationToken cancellation)
	{
		var steps = new List<TvBrightnessTestStep>();
		var (settings, key, stop) = Ready("brightness test");
		if (stop is { } outcome) return new(outcome, null, null, steps, null, null);
		int? level = null;
		bool readOled = true;
		string? working = null;
		_log("TV: brightness test started (each route steps the brightness by 5 and back).");
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, async session =>
		{
			var (before, oled) = await ReadBrightnessAsync(session, budget, cancellation).ConfigureAwait(false);
			level = before; readOled = oled;
			if (before is not int start) return new TvResult(TvOutcome.Failed, "the TV gives no brightness to read");
			int target = start <= 95 ? start + 5 : start - 5;
			var memory = new RouteMemory { Pairing = PairingFingerprint() };
			bool alertsRefused = false;
			foreach (TvWriteRoute route in RouteOrder)
			{
				var step = new TvBrightnessTestStep(RouteName(route), null, false, false, start, null, null);
				bool refused = false;
				if (route != TvWriteRoute.Direct && alertsRefused) step = step with { Detail = "the TV refused the alert" };
				else foreach (bool writeOled in new[] { oled, !oled })
				{
					string keyName = writeOled ? "oledLight" : "backlight";
					RouteSend sent = await SendRouteAsync(session, settings.Address!, route,
						id => LgWebOsProtocol.SetOledLightMessage(id, target, writeOled),
						id => LgWebOsProtocol.LunaBrightnessMessage(id, target, writeOled), budget, cancellation).ConfigureAwait(false);
					if (sent.Refused) { refused = true; step = step with { Key = keyName, Detail = Safe(sent.Error) }; alertsRefused |= route != TvWriteRoute.Direct; break; }
					if (!sent.Answered) { step = step with { Key = keyName, Detail = Safe(sent.Error) }; continue; }
					int? after = await ReadBackAsync(session, oled, target, budget, cancellation).ConfigureAwait(false);
					if (after != target) { step = step with { Key = keyName, After = after, Detail = null }; continue; }
					RouteSend back = await SendRouteAsync(session, settings.Address!, route,
						id => LgWebOsProtocol.SetOledLightMessage(id, start, writeOled),
						id => LgWebOsProtocol.LunaBrightnessMessage(id, start, writeOled), budget, cancellation).ConfigureAwait(false);
					int? restored = back.Answered ? await ReadBackAsync(session, oled, start, budget, cancellation).ConfigureAwait(false) : after;
					step = step with { Key = keyName, Moved = true, Restored = restored == start, After = after, Detail = null };
					if (working is null) { working = step.Route; memory.Proven = route; memory.ProvenOled = writeOled; }
					break;
				}
				if (!step.Moved)
				{
					memory.Failed.Add(route);
					if (refused && route == TvWriteRoute.Direct) memory.ModeFailed.Add(route);
				}
				steps.Add(step);
				_log(step.Moved
					? $"TV: brightness test: {step.Route} (\"{step.Key}\") moved it from {start} to {step.After}{(step.Restored ? " and back" : "; it did not come back")}."
					: $"TV: brightness test: {step.Route} did not move it: before {start}, after {Text(step.After) ?? "(no read)"}, wanted {target}{(step.Detail is null ? "" : $" ({step.Detail})")}.");
			}
			if (alertsRefused) { memory.ModeFailed.Add(TvWriteRoute.AlertClose); memory.ModeFailed.Add(TvWriteRoute.AlertPress); }
			_routes = memory;
			return new TvResult(TvOutcome.Done);
		}).ConfigureAwait(false);
		if (result.Outcome != TvOutcome.Done)
		{
			if (result.Outcome == TvOutcome.Unreachable) _unreachableUntil = _nowMs() + (long)TvRetryAfter.TotalMilliseconds;
			_log($"TV: brightness test stopped: {result.Outcome}{(result.Detail is null ? "" : " (" + Safe(result.Detail) + ")")}.");
			return new(result.Outcome, level, level is null ? null : readOled ? "oledLight" : "backlight", steps, null, null, result.Detail);
		}
		string? path;
		if (working is not null)
		{
			path = _brightnessPath = "tv";
			_log($"TV: brightness test: {working} works; the slider uses it.");
		}
		else
		{
			path = SdrFallbackView() is not null ? "windows-sdr" : null;
			_log("TV: brightness test: no route moved the TV's brightness; " + (path is null ? "Windows has no SDR content brightness (HDR is off)." : "the slider drives Windows' SDR content brightness."));
		}
		return new(TvOutcome.Done, level, readOled ? "oledLight" : "backlight", steps, working, path);
	}

	// Windows' SDR content brightness as the slider's target, or null when Windows has none (HDR off, no fallback wired).
	private TvPictureState? SdrWrite(int wanted)
	{
		if (_sdr is null) return null;
		bool done;
		int? now;
		try
		{
			if (_sdr.Level() is null) { LogOnce("sdr-off", "TV: the TV took no brightness and Windows has no SDR content brightness (HDR is off)."); return null; }
			done = _sdr.SetLevel(wanted);
			now = done ? _sdr.Level() : null;
		}
		catch (Exception error)
		{
			LogOnce("sdr-error", "TV: Windows' SDR content brightness could not be set: " + Safe(error.Message));
			return null;
		}
		if (!done) { LogOnce("sdr-refused", "TV: Windows refused the SDR content brightness."); return null; }
		if (_brightnessPath != "windows-sdr") _log("TV: the brightness slider drives Windows' SDR content brightness (the TV does not take picture writes now).");
		_brightnessPath = "windows-sdr";
		return new(TvOutcome.Done, null, null, null, "windows-sdr", LgWebOsProtocol.ClampPercent(now ?? wanted));
	}

	internal Task<IReadOnlyList<LgWebOsProtocol.DiscoveredTv>> DiscoverAsync(CancellationToken cancellation) =>
		LgWebOsClient.DiscoverAsync(TimeSpan.FromSeconds(3), cancellation);

	// ---------- shared ----------

	private async Task<bool> IsInUseAsync(TvSettings settings, TimeSpan step, CancellationToken cancellation)
	{
		if (string.IsNullOrWhiteSpace(settings.Address) || _pairing.ClientKey is not { } key) return false;
		try
		{
			TvResult probe = await WithSessionAsync(settings.Address!, key, step, cancellation, async session =>
			{
				var power = await session.RequestAsync(LgWebOsProtocol.PowerStateMessage, step, cancellation).ConfigureAwait(false);
				bool? inUse = LgWebOsProtocol.TvInUse(power.PowerState);
				_log($"TV: power state before wake is \"{Safe(power.PowerState)}\".");
				return new TvResult(inUse == true ? TvOutcome.LeftOnInUse : TvOutcome.Done);
			}).ConfigureAwait(false);
			return probe.Outcome == TvOutcome.LeftOnInUse;
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested) { return false; }
	}

	private async Task<TvResult> SwitchCoreInputCoreAsync(TvSettings settings, TimeSpan step, CancellationToken cancellation)
	{
		string input = CoreInput(settings);
		return await WithSessionAsync(settings.Address!, _pairing.ClientKey!, step, cancellation, async session =>
		{
			var foreground = await session.RequestAsync(LgWebOsProtocol.ForegroundAppMessage, step, cancellation).ConfigureAwait(false);
			if (LgWebOsProtocol.ForegroundIsInput(foreground.AppId, input))
			{
				_log($"TV: already on Core's {input}.");
				return new TvResult(TvOutcome.Done);
			}
			var reply = await session.RequestAsync(id => LgWebOsProtocol.SwitchInputMessage(id, input), step, cancellation).ConfigureAwait(false);
			_log(reply.ReturnValue == true ? $"TV: switched to {input}." : $"TV: input switch answered {Safe(reply.Error)}.");
			return new TvResult(reply.ReturnValue == true ? TvOutcome.Done : TvOutcome.Failed, reply.Error);
		}).ConfigureAwait(false);
	}

	private async Task<TvResult> WithSessionAsync(string address, string key, TimeSpan step, CancellationToken cancellation,
		Func<LgWebOsClient.Session, Task<TvResult>> work)
	{
		await _gate.WaitAsync(cancellation).ConfigureAwait(false);
		try
		{
			string? pinned = _pairing.CertificateSha256;
			await using var session = await LgWebOsClient.Session.ConnectAsync(address, pinned, pinned is null ? _plainPort : null, step, cancellation).ConfigureAwait(false);
			var registered = await session.RegisterAsync(key, step, null, cancellation).ConfigureAwait(false);
			if (registered.Outcome != LgWebOsClient.RegisterOutcome.Registered)
			{
				// A key the TV no longer accepts makes it show a pairing prompt; say so once.
				_log("TV: the saved pairing was not accepted. Pair the TV again from Core's Gaming Mode page.");
				return new(TvOutcome.NotPaired);
			}
			LearnMacWhileOn(address);
			return await work(session).ConfigureAwait(false);
		}
		catch (TvCertificateChangedException error)
		{
			_log("TV: " + error.Message);
			return new(TvOutcome.CertificateChanged);
		}
		catch (Exception error) when (IsNetwork(error) && !cancellation.IsCancellationRequested)
		{
			return new(TvOutcome.Unreachable, error.Message);
		}
		finally { _gate.Release(); }
	}

	private static bool IsNetwork(Exception error) =>
		error is WebSocketException or SocketException or System.IO.IOException or System.Net.Http.HttpRequestException
			or OperationCanceledException or TimeoutException;

	// Log text from the TV: short and single-line. Never used for the client key.
	private static string Safe(string? text)
	{
		if (string.IsNullOrWhiteSpace(text)) return "(nothing)";
		string line = text.Replace('\r', ' ').Replace('\n', ' ');
		return line.Length > 120 ? line[..120] : line;
	}
}
