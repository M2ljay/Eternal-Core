using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CLOCK.md): the PC clock. The agent measures the Windows clock against network time
// (PcClockProbe: SNTP, else an HTTPS Date header) every 30 minutes, 2 minutes after it starts and a minute after a
// resume; when the clock is more than 30 seconds off, and after every start and resume, it asks Core's SYSTEM helper to
// make sure the Windows Time service runs and to resync ("clock-sync"), then measures again. Health's "PC clock" row
// shows the offset, with Sync now when it is off. Never during a game (the resync waits for it to end).
internal sealed partial class MarkIIIHost
{
	private readonly object _clockSync = new();
	private bool _clockStarted, _clockMeasuring, _clockSyncing, _clockSyncAsked;
	private ClockReading? _clockReading;
	private DateTimeOffset? _clockDueAt, _clockLastSync;
	private string? _clockSyncError, _clockLogged;

	private void StartPcClock()
	{
		lock (_clockSync) { _clockStarted = true; _clockDueAt = DateTimeOffset.Now + PcClockPolicy.AfterStart; _clockSyncAsked = true; }
	}

	// A resume: measure a minute later and resync whatever it finds (Windows' own sync can lag after a long sleep).
	private void RequestPcClockCheck(TimeSpan after, bool sync)
	{
		lock (_clockSync)
		{
			if (!_clockStarted) return;
			DateTimeOffset at = DateTimeOffset.Now + after;
			if (_clockDueAt is not { } due || at < due) _clockDueAt = at;
			if (sync) _clockSyncAsked = true;
		}
	}

	// Once a minute from the Mark III loop.
	private void CheckPcClock()
	{
		ClockReading? last; DateTimeOffset? dueAt; bool busy;
		lock (_clockSync) { if (!_clockStarted) return; last = _clockReading; dueAt = _clockDueAt; busy = _clockMeasuring || _clockSyncing; }
		if (busy || !PcClockPolicy.MeasureDue(last, dueAt, DateTimeOffset.Now)) return;
		lock (_clockSync) { _clockMeasuring = true; _clockDueAt = null; }
		_ = Task.Run(async () =>
		{
			ClockReading reading;
			try { reading = await PcClockProbe.MeasureAsync(CancellationToken.None).ConfigureAwait(false); }
			catch (Exception error) { _logger.Error("PC clock: the measurement failed.", error); reading = new ClockReading(DateTimeOffset.Now, null, "none", "failed"); }
			bool asked; DateTimeOffset? lastSync;
			lock (_clockSync) { _clockReading = reading; _clockMeasuring = false; asked = _clockSyncAsked; lastSync = _clockLastSync; }
			LogPcClock(reading);
			if (!reading.Known) return;
			if (PcClockPolicy.SyncWanted(reading, asked, lastSync, DateTimeOffset.Now)) StartPcClockSync(asked ? "after a start or resume" : "the clock is off");
		});
	}

	private void LogPcClock(ClockReading reading)
	{
		string key = !reading.Known ? "unknown" : PcClockPolicy.Off(reading.Offset) ? "off:" + PcClockPolicy.Describe(reading.Offset!.Value) : "ok";
		lock (_clockSync) { if (_clockLogged == key) return; _clockLogged = key; }
		_logger.Info(!reading.Known ? $"PC clock: no time server answered ({reading.Error}); checked again in 5 minutes."
			: $"PC clock: {PcClockPolicy.Describe(reading.Offset!.Value)} ({reading.Offset.Value.TotalSeconds:0.0} s, {reading.Source}){(PcClockPolicy.Off(reading.Offset) ? "; more than 30 seconds off" : "")}.");
	}

	// Starts a resync through the helper unless one runs, a game runs (it stays asked) or there is no helper.
	private bool StartPcClockSync(string why)
	{
		if (GameRunning()) { lock (_clockSync) { _clockSyncAsked = true; _clockDueAt ??= DateTimeOffset.Now + TimeSpan.FromMinutes(5); } return false; }
		if (WindowsUpdateAccess() == WuAccess.WindowsOnly) { lock (_clockSync) _clockSyncAsked = false; return false; }
		lock (_clockSync) { if (_clockSyncing) return false; _clockSyncing = true; _clockSyncAsked = false; _clockLastSync = DateTimeOffset.Now; }
		_ = Task.Run(() => RunPcClockSyncAsync(why));
		return true;
	}

	private async Task<bool> RunPcClockSyncAsync(string why)
	{
		try
		{
			string nonce = WindowsUpdateHelperProtocol.NewNonce();
			string request = System.Text.Json.JsonSerializer.Serialize(new Dictionary<string, object?> { ["op"] = "clock-sync", ["nonce"] = nonce });
			using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(4));
			WuHelperStatus status = await WuHelperRunner.RunAsync(request, nonce, WindowsUpdateAccess(), _ => { }, timeout.Token).ConfigureAwait(false);
			ClockSyncRecord? record = PcClockSyncRecord();
			bool ok = status.Stage == "done";
			string? error = ok ? null : ControllerWakeProtocol.HelperOutdated(status.Error, status.Helper) ? "helper-outdated" : status.Error ?? "failed";
			lock (_clockSync) _clockSyncError = error;
			_logger.Info($"PC clock: resync ({why}): {(ok ? "done" : error)}"
				+ (record is null ? "" : $"; Windows Time was {record.StartBefore ?? "?"}, server {record.Server ?? "?"}, type {record.Type ?? "?"}{(record.Changed.Length > 0 ? ", changed " + string.Join("/", record.Changed) : "")}, w32tm exit {record.Resync?.ToString() ?? "?"}") + ".");
			return ok;
		}
		catch (Exception error)
		{
			_logger.Error("PC clock: the resync failed; tried again when the clock is checked next.", error);
			lock (_clockSync) _clockSyncError = "failed";
			return false;
		}
		finally
		{
			lock (_clockSync) { _clockSyncing = false; _clockDueAt = DateTimeOffset.Now + PcClockPolicy.AfterSync; }
		}
	}

	private static ClockSyncRecord? PcClockSyncRecord()
	{
		try
		{
			string path = Path.Combine(Path.GetDirectoryName(WindowsUpdateHelperWindows.StatusPath())!, "clock-sync.json");
			return File.Exists(path) && new FileInfo(path).Length <= 65536 ? ClockSyncRecord.Parse(File.ReadAllText(path)) : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// Health: green within 30 seconds, attention with Sync now when off, amber when no time server answered.
	private HealthRow? PcClockRow()
	{
		ClockReading? reading; string? syncError; bool syncing;
		lock (_clockSync) { if (!_clockStarted) return null; reading = _clockReading; syncError = _clockSyncError; syncing = _clockSyncing; }
		ClockView view = PcClockPolicy.Evaluate(reading, WindowsUpdateAccess() != WuAccess.WindowsOnly, syncError);
		var data = new Dictionary<string, object?> { ["offsetSeconds"] = view.OffsetSeconds, ["source"] = view.Source, ["measuredAt"] = view.MeasuredAt?.ToString("o"), ["syncing"] = syncing };
		if (syncError is not null) data["syncError"] = syncError;
		if (view.Fix is { } fix) data["fix"] = fix;
		HealthLevel level = view.Level switch { "ok" => HealthLevel.Ok, "attention" => HealthLevel.Attention, _ => HealthLevel.Info };
		return new HealthRow("pc-clock", level, view.State, data);
	}

	// Health's Sync now: resync, then measure again; answers within 50 seconds.
	private async Task<(bool Ok, string Result)> SyncPcClockNowAsync()
	{
		if (GameRunning()) return (false, "not-while-playing");
		if (WindowsUpdateAccess() == WuAccess.WindowsOnly) return (false, "permission");
		lock (_clockSync) { if (_clockSyncing) return (true, "running"); _clockSyncing = true; _clockSyncAsked = false; _clockLastSync = DateTimeOffset.Now; }
		Task<bool> run = RunPcClockSyncAsync("asked from the TV");
		if (await Task.WhenAny(run, Task.Delay(TimeSpan.FromSeconds(45))).ConfigureAwait(false) != run) return (true, "running");
		if (!run.Result) return (false, "failed");
		ClockReading reading = await PcClockProbe.MeasureAsync(CancellationToken.None).ConfigureAwait(false);
		lock (_clockSync) { _clockReading = reading; _clockDueAt = null; }
		LogPcClock(reading);
		return (true, "synced");
	}
}
