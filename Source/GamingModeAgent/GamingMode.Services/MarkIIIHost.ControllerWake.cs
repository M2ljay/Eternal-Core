using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): wake the PC with any controller.
//
//   GET  /controller/wake          the setting, the one-line status, each way a controller can wake the PC, the last wake.
//   POST /controller/wake?on=1|0   the setting (on by default); arms or undoes at once.
//   POST /controller/wake/arm      arms again now (Health's fix).
//
// The agent reads the device tree (no rights needed), picks the controllers' and receivers' USB nodes and the Bluetooth
// radio (ControllerWake.cs), and asks Core's SYSTEM helper (the "\Core\Windows updates" task) to turn Device Manager's
// "Allow this device to wake the computer" on for them. Again at start, on a new controller or receiver, after a resume,
// after a Windows update job (drivers reset it) and every six hours; never during a game. Helper runs are one at a time
// (WuHelperRunner), so it never meets a Windows updates job.
internal sealed partial class MarkIIIHost
{
	private readonly object _cwSync = new();
	private string _cwSettingsPath = "";
	private WakePlan _cwPlan = WakePlan.Empty;
	private DateTimeOffset? _cwLastRun, _cwDueAt;
	private DateTimeOffset _cwPlanAt = DateTimeOffset.MinValue;
	private bool _cwRunning, _cwHelperOutdated;
	private string? _cwLastError, _cwLogged;

	private void StartControllerWake()
	{
		_cwSettingsPath = Path.Combine(_paths.ConfigDirectory, "controller-wake.json");
		lock (_cwSync) _cwDueAt = DateTimeOffset.Now + ControllerWakePolicy.AfterStart;
	}

	// Asked by a resume or a finished Windows updates job; the next minute's check runs it (or after the game).
	private void RequestControllerWake(TimeSpan after)
	{
		if (_cwSettingsPath.Length == 0) return;
		lock (_cwSync) { DateTimeOffset at = DateTimeOffset.Now + after; if (_cwDueAt is not { } due || at < due) _cwDueAt = at; }
	}

	private bool ControllerWakeEnabled()
	{
		try
		{
			if (_cwSettingsPath.Length == 0 || !File.Exists(_cwSettingsPath) || new FileInfo(_cwSettingsPath).Length > 4096) return true;
			using JsonDocument document = JsonDocument.Parse(File.ReadAllText(_cwSettingsPath));
			return !(document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("enabled", out JsonElement value) && value.ValueKind == JsonValueKind.False);
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or JsonException) { return true; }
	}

	private static WakeReport? ControllerWakeRecord()
	{
		try
		{
			string path = Path.Combine(Path.GetDirectoryName(WindowsUpdateHelperWindows.StatusPath())!, ControllerWakeProtocol.RecordFileName);
			return File.Exists(path) && new FileInfo(path).Length <= 1024 * 1024 ? WakeReport.Parse(File.ReadAllText(path)) : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	// The device tree at most every 30 seconds (Quick Access and Health ask often).
	private WakePlan ControllerWakePlan(bool fresh = false)
	{
		lock (_cwSync) if (!fresh && DateTimeOffset.Now - _cwPlanAt < TimeSpan.FromSeconds(30)) return _cwPlan;
		WakePlan plan = WindowsDeviceTree.Read() is { } tree ? ControllerWakePlanner.Plan(tree) : WakePlan.Empty;
		lock (_cwSync) { _cwPlan = plan; _cwPlanAt = DateTimeOffset.Now; }
		return plan;
	}

	private ControllerWakeAccess ControllerWakeHelperAccess() => WindowsUpdateAccess() == WuAccess.WindowsOnly ? ControllerWakeAccess.None : ControllerWakeAccess.Helper;

	// Once a minute from the Mark III loop.
	private void CheckControllerWake()
	{
		if (_cwSettingsPath.Length == 0) return;
		bool enabled = ControllerWakeEnabled();
		WakePlan plan = ControllerWakePlan(fresh: true);
		WakeReport? report = ControllerWakeRecord();
		DateTimeOffset? lastRun, dueAt; bool running;
		lock (_cwSync) { lastRun = _cwLastRun; dueAt = _cwDueAt; running = _cwRunning; }
		if (running || !ControllerWakePolicy.Due(enabled, plan, report, lastRun, dueAt, DateTimeOffset.Now)) return;
		// Never during a game, nor beside a Windows updates job or check (it stays due).
		if (GameRunning()) return;
		lock (_wuSync) if (_wuJob.Active || _wuChecking) return;
		if (ControllerWakeHelperAccess() == ControllerWakeAccess.None)
		{
			lock (_cwSync) { _cwDueAt = null; _cwLastRun = DateTimeOffset.Now; }
			LogControllerWakeOnce("permission", "Controller wake: Core's helper task is not registered here; nothing armed (Health says how).");
			return;
		}
		_ = Task.Run(() => RunControllerWakeAsync(enabled ? "arm" : "disarm", plan, dueAt is not null ? "asked" : "device change or six hours"));
	}

	private async Task<bool> RunControllerWakeAsync(string mode, WakePlan plan, string why)
	{
		lock (_cwSync) { if (_cwRunning) return false; _cwRunning = true; _cwDueAt = null; }
		try
		{
			string nonce = WindowsUpdateHelperProtocol.NewNonce();
			string request = ControllerWakeProtocol.Request(nonce, mode, mode == "arm" ? plan.Candidates.Select(candidate => candidate.InstanceId) : Array.Empty<string>());
			using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(4));
			WuHelperStatus status = await WuHelperRunner.RunAsync(request, nonce, WindowsUpdateAccess(), _ => { }, timeout.Token).ConfigureAwait(false);
			bool ok = status.Stage == "done";
			lock (_cwSync)
			{
				_cwLastRun = DateTimeOffset.Now;
				_cwLastError = ok ? null : status.Error ?? "failed";
				_cwHelperOutdated = !ok && ControllerWakeProtocol.HelperOutdated(status.Error, status.Helper);
			}
			ControllerWakeView view = ControllerWakeCurrentView(plan);
			WakeReport? report = ControllerWakeRecord();
			string paths = string.Join("; ", view.Paths.Select(path => $"{path.Name} ({path.Connection}): {(path.Armed ? "can wake" : path.Programmable ? "not armed" : "Windows offers no wake")}"));
			LogControllerWakeOnce(view.State + "|" + paths,
				$"Controller wake ({mode}, {why}): {(ok ? view.State : "helper " + (status.Error ?? "failed"))}; armed {view.Armed} of {view.Paths.Count}{(paths.Length > 0 ? ": " + paths : "")}; sleep {view.Sleep}"
				+ (report?.LastWakeSource is { } source ? $"; last wake source: {source}" : "") + ".");
			return ok;
		}
		catch (Exception error)
		{
			_logger.Error("Controller wake: the helper run failed; tried again later.", error);
			lock (_cwSync) { _cwLastRun = DateTimeOffset.Now; _cwLastError = "failed"; }
			return false;
		}
		finally { lock (_cwSync) _cwRunning = false; }
	}

	private void LogControllerWakeOnce(string key, string line)
	{
		lock (_cwSync) { if (_cwLogged == key) return; _cwLogged = key; }
		_logger.Info(line);
	}

	private ControllerWakeView ControllerWakeCurrentView(WakePlan? plan = null)
	{
		bool outdated; string? error;
		lock (_cwSync) { outdated = _cwHelperOutdated; error = _cwLastError; }
		return ControllerWakePolicy.Evaluate(new ControllerWakeInputs
		{
			Enabled = ControllerWakeEnabled(), Access = ControllerWakeHelperAccess(), HelperOutdated = outdated, Sleep = WindowsSleepCapabilities.Read(),
			Plan = plan ?? ControllerWakePlan(), Report = ControllerWakeRecord(), LastError = error,
		});
	}

	private Dictionary<string, object?> ControllerWakeData(ControllerWakeView view)
	{
		WakeReport? report = ControllerWakeRecord();
		bool running; lock (_cwSync) running = _cwRunning;
		var data = new Dictionary<string, object?>
		{
			["enabled"] = view.State != "off", ["state"] = view.State, ["armed"] = view.Armed, ["sleep"] = view.Sleep, ["running"] = running,
			["paths"] = view.Paths.Select(path => new Dictionary<string, object?> { ["name"] = path.Name, ["connection"] = path.Connection, ["armed"] = path.Armed, ["programmable"] = path.Programmable }).ToArray(),
			["bluetooth"] = view.Bluetooth.ToArray(),
			["lastWake"] = report?.LastWakeSource, ["lastWakeAt"] = report?.LastWakeAt?.ToString("o"), ["checkedAt"] = report?.At?.ToString("o"),
		};
		if (view.Fix is { } fix) data["fix"] = fix;
		return data;
	}

	// Health: amber information, green when armed, attention when a connected controller can't wake the PC and Core or
	// the BIOS can fix it. No row while the setting is off.
	private HealthRow? ControllerWakeRow()
	{
		if (_cwSettingsPath.Length == 0) return null;
		ControllerWakeView view = ControllerWakeCurrentView();
		if (view.State == "off") return null;
		HealthLevel level = view.Level switch { "ok" => HealthLevel.Ok, "attention" => HealthLevel.Attention, _ => HealthLevel.Info };
		return new HealthRow("controller-wake", level, view.State, ControllerWakeData(view));
	}

	// Health's fix and the setting's "Try again": runs now, answers within 50 seconds (else the run goes on).
	private async Task<(bool Ok, string Result)> ArmControllerWakeNowAsync()
	{
		if (GameRunning()) return (false, "not-while-playing");
		if (ControllerWakeHelperAccess() == ControllerWakeAccess.None) return (false, "permission");
		lock (_cwSync) if (_cwRunning) return (true, "running");
		Task<bool> run = RunControllerWakeAsync(ControllerWakeEnabled() ? "arm" : "disarm", ControllerWakePlan(fresh: true), "asked from the TV");
		if (await Task.WhenAny(run, Task.Delay(TimeSpan.FromSeconds(50))).ConfigureAwait(false) != run) return (true, "running");
		return run.Result ? (true, "armed") : (false, "failed");
	}

	private Dictionary<string, object?> ControllerWakeAnswer()
	{
		ControllerWakeView view = ControllerWakeCurrentView();
		Dictionary<string, object?> data = ControllerWakeData(view);
		data["enabled"] = ControllerWakeEnabled();
		data["level"] = view.Level;
		return data;
	}

	private void MapControllerWake(WebApplication app)
	{
		app.MapGet("/controller/wake", (Func<HttpContext, IResult>)(context => Local(context) ? Results.Json(ControllerWakeAnswer()) : Results.StatusCode(403)));
		app.MapPost("/controller/wake", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string on = context.Request.Query["on"].ToString();
			if (on is not ("1" or "0")) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			try { AtomicFile.WriteAllText(_cwSettingsPath, JsonSerializer.Serialize(new { enabled = on == "1" })); }
			catch (Exception error) when (error is IOException or UnauthorizedAccessException)
			{
				_logger.Error("Controller wake: the setting could not be saved.", error);
				return Results.Json(new { ok = false, result = "failed" });
			}
			_logger.Info($"Controller wake: turned {(on == "1" ? "on" : "off")} on the TV.");
			lock (_cwSync) { _cwLogged = null; _cwLastError = null; }
			RequestControllerWake(TimeSpan.Zero);
			return Results.Json(ControllerWakeAnswer());
		}));
		app.MapPost("/controller/wake/arm", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(bool ok, string result) = await ArmControllerWakeNowAsync().ConfigureAwait(false);
			Dictionary<string, object?> answer = ControllerWakeAnswer();
			answer["ok"] = ok; answer["result"] = result;
			return Results.Json(answer);
		}));
	}
}
