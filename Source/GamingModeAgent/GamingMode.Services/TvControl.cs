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
	// - The direct ssap write is tried while the TV has not refused it; a 401 is remembered for this pairing (a fingerprint
	//   of the pairing held in memory only, never the key), and writes go straight to the settings service from then on.
	// - The settings service (luna, through the alert method: LgWebOsProtocol.LunaAlertMessage) is remembered the same
	//   way when the TV refuses the alert itself, and the slider then drives Windows' SDR brightness.
	// - A TV that does not answer is not asked again for TvRetryAfter; the slider drives Windows' SDR brightness meanwhile.
	// - Each failure reason is logged once per run.
	internal static readonly TimeSpan TvRetryAfter = TimeSpan.FromSeconds(15);
	private int? _directRefusedFor, _lunaRefusedFor;
	private long _unreachableUntil;
	private string? _brightnessPath;
	private readonly HashSet<string> _loggedReasons = new(StringComparer.Ordinal);
	private readonly ISdrBrightness? _sdr;
	private readonly Func<bool?> _hdr;
	private readonly Func<long> _nowMs;
	private readonly LatestValueWriter<TvPictureState> _brightnessWriter;

	// hold: why the TV must be left alone right now (Stream mode), or null. sdr: Windows' SDR content brightness (the
	// slider's fallback). hdr: whether the PC sends HDR now (picture modes are sent in the TV's HDR spelling).
	internal TvController(Func<TvSettings> settings, ITvPairingStore pairing, Action<string> log,
		Func<string, byte[]?>? resolveMac = null, int plainPort = LgWebOsProtocol.PlainPort, Func<string?>? hold = null,
		ISdrBrightness? sdr = null, Func<bool?>? hdr = null, Func<long>? nowMs = null, TimeSpan? brightnessSpacing = null)
	{
		_settings = settings; _pairing = pairing; _log = log;
		_resolveMac = resolveMac ?? (_ => null);
		_plainPort = plainPort;
		_hold = hold ?? (() => null);
		_sdr = sdr;
		_hdr = hdr ?? (() => null);
		_nowMs = nowMs ?? (() => Environment.TickCount64);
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
	private bool DirectRefused() => _directRefusedFor is { } refused && refused == PairingFingerprint();
	private bool LunaRefused() => _lunaRefusedFor is { } refused && refused == PairingFingerprint();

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
			if (LgWebOsProtocol.TryParseMac(settings.MacAddress, out byte[] mac))
			{
				int sent = await LgWebOsClient.SendWakeAsync(mac, settings.Address, deadline.Token).ConfigureAwait(false);
				_log($"TV: Wake-on-LAN sent ({sent} packets).");
			}
			else _log("TV: no valid MAC address saved; skipping Wake-on-LAN and trying the input switch only.");
			if (string.IsNullOrWhiteSpace(settings.Address)) return new(TvOutcome.NotConfigured);
			if (_pairing.ClientKey is null) return new(TvOutcome.NotPaired);
			// The TV needs a few seconds after Wake-on-LAN before its websocket answers.
			while (true)
			{
				// A stream that starts while the TV is waking still keeps the input where it is.
				if (Held("input switch after wake")) return new(TvOutcome.StreamMode);
				TvResult result = await SwitchCoreInputCoreAsync(settings, TimeSpan.FromSeconds(3), deadline.Token).ConfigureAwait(false);
				if (result.Outcome != TvOutcome.Unreachable) return result;
				await Task.Delay(1500, deadline.Token).ConfigureAwait(false);
			}
		}
		catch (OperationCanceledException) when (!cancellation.IsCancellationRequested)
		{
			_log("TV: did not answer before the wake deadline.");
			return new(TvOutcome.Unreachable);
		}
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
					_directRefusedFor = null; _lunaRefusedFor = null; _unreachableUntil = 0;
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
		bool tvDead = result.Outcome is TvOutcome.Unreachable or TvOutcome.CertificateChanged || (DirectRefused() && LunaRefused());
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

	// mode: one of LgWebOsProtocol.PictureModes; anything else is refused before the TV is asked.
	// 3.4.25 (AL1): the direct ssap write while the TV takes it, then the settings service (PictureWriteAsync); the mode in
	// the TV's HDR spelling while the PC sends HDR (hdrGame, hdrCinema, ...).
	internal async Task<TvPictureState> SetPictureModeAsync(string? mode, TimeSpan budget, CancellationToken cancellation)
	{
		if (LgWebOsProtocol.NormalizePictureMode(mode) is not { } known) return new(TvOutcome.Failed);
		var (settings, key, stop) = Ready("picture mode change");
		if (stop is { } outcome) return new(outcome);
		bool hdr;
		try { hdr = _hdr() == true; } catch { hdr = false; }
		string tvMode = LgWebOsProtocol.PictureModeFor(known, hdr);
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, cancellation, session =>
			PictureWriteAsync(session, "picture mode",
				id => LgWebOsProtocol.SetPictureModeMessage(id, known)!,
				id => LgWebOsProtocol.LunaPictureModeMessage(id, tvMode)!, budget, cancellation)).ConfigureAwait(false);
		if (result.Outcome == TvOutcome.Done) _log($"TV: picture mode set to {tvMode}{(result.Detail is null ? "" : " " + result.Detail)}.");
		return new(result.Outcome, result.Outcome == TvOutcome.Done ? known : null);
	}

	// 3.4.25 (AL1): the slider's writes are coalesced (LatestValueWriter: one in flight plus the latest value).
	internal Task<TvPictureState> SetOledLightAsync(int level, TimeSpan budget, CancellationToken cancellation) =>
		cancellation.CanBeCanceled ? _brightnessWriter.Submit(LgWebOsProtocol.ClampPercent(level)).WaitAsync(cancellation) : _brightnessWriter.Submit(LgWebOsProtocol.ClampPercent(level));

	private async Task<TvPictureState> WriteBrightnessAsync(int wanted, TimeSpan budget)
	{
		var (settings, key, stop) = Ready("OLED light change");
		if (stop is { } outcome) return new(outcome);
		if (_nowMs() < _unreachableUntil || (DirectRefused() && LunaRefused()))
		{
			// Without Windows' slider (HDR off) the TV is asked anyway: it is the only path there is.
			if (SdrWrite(wanted) is { } quick) return quick;
		}
		// 3.4.23 (AC12): the direct write tries the key the TV is known to take first, then the other once (a webOS 22+ OLED
		// answers "oledLight" with an error, an older one "backlight"). 3.4.25 (AL1): the settings service takes "oledLight"
		// unless a direct write proved the TV takes "backlight": the read key says nothing here (the C9 reads its OLED light
		// through "backlight" but is written through "oledLight").
		bool oled = _brightnessIsOled ?? true;
		bool lunaOled = _writeIsOled ?? true;
		bool? taken = null;
		TvResult result = await WithSessionAsync(settings.Address!, key!, budget, CancellationToken.None, async session =>
		{
			if (!DirectRefused())
			{
				var set = await session.RequestAsync(id => LgWebOsProtocol.SetOledLightMessage(id, wanted, oled), budget, CancellationToken.None).ConfigureAwait(false);
				if (set.ReturnValue == true) { taken = oled; return new TvResult(TvOutcome.Done); }
				bool refused = LgWebOsProtocol.IsPermissionRefusal(set);
				if (!refused)
				{
					var other = await session.RequestAsync(id => LgWebOsProtocol.SetOledLightMessage(id, wanted, !oled), budget, CancellationToken.None).ConfigureAwait(false);
					if (other.ReturnValue == true) { taken = !oled; return new TvResult(TvOutcome.Done); }
					refused = LgWebOsProtocol.IsPermissionRefusal(other);
					if (!refused)
					{
						LogOnce("brightness-direct:" + Safe(set.Error) + "|" + Safe(other.Error),
							$"TV: brightness change answered {Safe(set.Error)} (oledLight) and {Safe(other.Error)} (backlight).");
						return new TvResult(TvOutcome.Failed, other.Error ?? set.Error);
					}
				}
				RememberDirectRefused(set.Error);
			}
			TvResult luna = await LunaWriteAsync(session, "brightness", id => LgWebOsProtocol.LunaBrightnessMessage(id, wanted, lunaOled), budget, CancellationToken.None).ConfigureAwait(false);
			if (luna.Outcome == TvOutcome.Done) taken = lunaOled;
			return luna;
		}).ConfigureAwait(false);
		if (taken is bool used && result.Outcome == TvOutcome.Done)
		{
			if (_writeIsOled != used) _log($"TV: brightness is set through \"{(used ? "oledLight" : "backlight")}\"{(DirectRefused() ? " (settings service)" : "")}.");
			_writeIsOled = used;
			if (!DirectRefused()) _brightnessIsOled = used;
			_brightnessPath = "tv";
			return new(TvOutcome.Done, null, used ? wanted : null, used ? null : wanted, "tv");
		}
		if (result.Outcome == TvOutcome.Unreachable) _unreachableUntil = _nowMs() + (long)TvRetryAfter.TotalMilliseconds;
		if (result.Outcome is TvOutcome.Unreachable or TvOutcome.Failed or TvOutcome.CertificateChanged && SdrWrite(wanted) is { } fallback) return fallback;
		return new(result.Outcome);
	}

	// The key the last accepted brightness write used (null until one was accepted).
	private bool? _writeIsOled;

	private void RememberDirectRefused(string? error)
	{
		_directRefusedFor = PairingFingerprint();
		LogOnce("direct-refused", $"TV: picture writes answered {Safe(error)}; they go through the TV's settings service from now on.");
	}

	// Picture mode: the direct write, then the settings service. Detail names the settings service when it was used.
	private async Task<TvResult> PictureWriteAsync(LgWebOsClient.Session session, string what, Func<string, string> direct, Func<string, string> luna,
		TimeSpan budget, CancellationToken cancellation)
	{
		if (!DirectRefused())
		{
			var set = await session.RequestAsync(direct, budget, cancellation).ConfigureAwait(false);
			if (set.ReturnValue == true) return new TvResult(TvOutcome.Done);
			if (!LgWebOsProtocol.IsPermissionRefusal(set))
			{
				LogOnce($"{what}-direct:{Safe(set.Error)}", $"TV: {what} change answered {Safe(set.Error)}.");
				return new TvResult(TvOutcome.Failed, set.Error);
			}
			RememberDirectRefused(set.Error);
		}
		TvResult through = await LunaWriteAsync(session, what, luna, budget, cancellation).ConfigureAwait(false);
		return through.Outcome == TvOutcome.Done ? through with { Detail = "(settings service)" } : through;
	}

	// The settings service through the alert method: createAlert (its handlers call luna), then closeAlert at once, which
	// runs "onclose" and takes the alert off the screen. The luna call's own answer never comes back.
	private async Task<TvResult> LunaWriteAsync(LgWebOsClient.Session session, string what, Func<string, string> alert, TimeSpan budget, CancellationToken cancellation)
	{
		if (LunaRefused()) return new TvResult(TvOutcome.Failed, "settings service refused");
		string created = await session.RequestJsonAsync(alert, budget, cancellation).ConfigureAwait(false);
		LgWebOsProtocol.SsapReply reply = LgWebOsProtocol.ParseReply(created);
		if (LgWebOsProtocol.ParseAlertId(created) is not { } alertId)
		{
			if (LgWebOsProtocol.IsPermissionRefusal(reply)) _lunaRefusedFor = PairingFingerprint();
			LogOnce($"luna-create:{Safe(reply.Error)}", $"TV: the settings service could not be reached for the {what} (alert answered {Safe(reply.Error)}).");
			return new TvResult(TvOutcome.Failed, reply.Error ?? "no alert id");
		}
		var closed = await session.RequestAsync(id => LgWebOsProtocol.CloseAlertMessage(id, alertId), budget, cancellation).ConfigureAwait(false);
		if (closed.ReturnValue != true)
		{
			LogOnce($"luna-close:{Safe(closed.Error)}", $"TV: closing the settings alert for the {what} answered {Safe(closed.Error)}.");
			return new TvResult(TvOutcome.Failed, closed.Error ?? "alert not closed");
		}
		LogOnce("luna-ok:" + what, $"TV: {what} written through the TV's settings service.");
		return new TvResult(TvOutcome.Done);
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
