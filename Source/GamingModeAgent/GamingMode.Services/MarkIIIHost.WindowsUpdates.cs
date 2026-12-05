using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/WINDOWS-UPDATES.md): Windows updates and drivers from the TV.
//
//   GET  /windows/updates/state             what is waiting, how Core may install it here, where a job stands, restart.
//   POST /windows/updates/check             Windows Update searched again now (at most once a minute).
//   POST /windows/updates/install           body {"all": true} or {"id": "<update GUID>"}: never during a game or a stream.
//   POST /windows/updates/restart?when=     now (waits for a game to end) or tonight (update night's 5:00 restart).
//   POST /windows/updates/rollback?confirm= the graphics driver before the one Core installed (confirm=1 runs it).
//
// The rules are WindowsUpdates.cs; the Windows calls WindowsUpdates.Windows.cs. A job runs one step at a time on a
// background task; between steps it waits while a game runs. Every failure the TV sees is one code with one sentence.
internal sealed partial class MarkIIIHost
{
	private readonly object _wuSync = new();
	private string _wuMemoryPath = "";
	private IReadOnlyList<WuItem> _wuItems = Array.Empty<WuItem>();
	private DateTimeOffset? _wuCheckedAt;
	private string? _wuCheckError;
	private bool _wuChecking;
	private DateTimeOffset _wuCheckForcedAt = DateTimeOffset.MinValue;
	private WuJob _wuJob = new();
	private (DateTimeOffset At, WuAccess Access)? _wuAccess;
	private AmdOffer? _wuAmdOffer;
	// 3.4.10: what the running (or last) job set out to install, by id, as the list showed it when the job started: the
	// list is checked again after the job, so the TV's restart prompt can still name what went in (job.installedItems).
	private IReadOnlyDictionary<string, WuItem> _wuJobItems = new Dictionary<string, WuItem>(StringComparer.OrdinalIgnoreCase);
	private static readonly TimeSpan WuCheckEvery = TimeSpan.FromHours(6);

	private void StartWindowsUpdates()
	{
		_wuMemoryPath = Path.Combine(_paths.ConfigDirectory, "windows-updates.json");
		WuMemory memory = WuMemoryStore.Load(_wuMemoryPath);
		lock (_wuSync) _wuCheckedAt = null;
		// A "restart now" chosen before the agent stopped is not carried over a restart (the restart happened, or not).
		if (memory.RestartChoice is not null) memory = memory with { RestartChoice = null };
		// 3.4.6: a restart a job asked for stays offered until the PC has started since.
		if (memory.RestartNeededAt is not null && !WindowsRestartSignals.StillNeeded(memory.RestartNeededAt, BootedAt())) memory = memory with { RestartNeededAt = null };
		try { WuMemoryStore.Save(_wuMemoryPath, memory); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { _logger.Error("Windows updates: the memory file could not be written.", error); }
	}

	private static DateTimeOffset BootedAt() => DateTimeOffset.Now - TimeSpan.FromMilliseconds(Environment.TickCount64);

	// 3.4.6: the script version of the registered task, as its last run reported it (status.json, else last-job.json);
	// null before it has run (then it counts as current).
	private static int? WindowsUpdateHelperVersion()
	{
		foreach (string path in new[] { WindowsUpdateHelperWindows.StatusPath(), Path.Combine(Path.GetDirectoryName(WindowsUpdateHelperWindows.StatusPath())!, global::Playhub.Shared.WindowsUpdateHelper.LastJobFileName) })
		{
			try
			{
				if (!File.Exists(path) || new FileInfo(path).Length > 1024 * 1024) continue;
				if (WindowsUpdateHelperProtocol.ParseLastJob(File.ReadAllText(path)) is { Helper: > 0 } status) return status.Helper;
			}
			catch (Exception error) when (error is IOException or UnauthorizedAccessException) { }
		}
		return null;
	}

	private static WuHelperStatus? WindowsUpdateLastJob()
	{
		try
		{
			string path = Path.Combine(Path.GetDirectoryName(WindowsUpdateHelperWindows.StatusPath())!, global::Playhub.Shared.WindowsUpdateHelper.LastJobFileName);
			return File.Exists(path) && new FileInfo(path).Length <= 1024 * 1024 ? WindowsUpdateHelperProtocol.ParseLastJob(File.ReadAllText(path)) : null;
		}
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return null; }
	}

	private bool WindowsRestartWanted(WuMemory memory)
	{
		bool job; lock (_wuSync) job = _wuJob.Restart;
		return job || WindowsRestartPending() || WindowsRestartSignals.StillNeeded(memory.RestartNeededAt, BootedAt());
	}

	private WuAccess WindowsUpdateAccess()
	{
		lock (_wuSync) if (_wuAccess is { } cached && DateTimeOffset.Now - cached.At < TimeSpan.FromMinutes(1)) return cached.Access;
		WuAccess access = WuAccessProbe.Detect();
		lock (_wuSync) _wuAccess = (DateTimeOffset.Now, access);
		return access;
	}

	private bool StreamingNow() { lock (_streamSync) return _stream.Active; }

	// Once a minute from the Mark III loop: the six-hourly check (Big Picture, no game), and a chosen restart.
	private async Task CheckWindowsUpdatesAsync()
	{
		if (_wuMemoryPath.Length == 0) return;
		bool due;
		lock (_wuSync) due = !_wuChecking && !_wuJob.Active && (_wuCheckedAt is not { } at || DateTimeOffset.Now - at >= WuCheckEvery);
		if (due && InGamingMode() && !GameRunning()) StartWindowsUpdateCheck("every six hours");
		WuMemory memory = WuMemoryStore.Load(_wuMemoryPath);
		bool restartNeeded = WindowsRestartWanted(memory);
		DateTimeOffset? tonight = UpdateNightPolicy.Load(_updateNightPath).ScheduledFor;
		if (WindowsRestartPolicy.Decide(restartNeeded, memory.RestartChoice, GameRunning(), tonight) != WuRestartAction.RestartNow) return;
		WuMemoryStore.Save(_wuMemoryPath, memory with { RestartChoice = null });
		await BackupSavesAsync("Windows updates").ConfigureAwait(false);
		if (GameRunning()) { WuMemoryStore.Save(_wuMemoryPath, memory); _logger.Info("Windows updates: a game started during the save backup; the restart waits."); return; }
		SuspendBitLockerForFirmware("Windows updates");
		_logger.Info("Windows updates: restarting into Gaming Mode to finish the updates (chosen on the TV).");
		_manager.RestartInMode(ModeKind.Gaming);
	}

	private void StartWindowsUpdateCheck(string why)
	{
		lock (_wuSync) { if (_wuChecking) return; _wuChecking = true; }
		_ = Task.Run(async () =>
		{
			(IReadOnlyList<WuRaw>? raws, string? error) = (null, "failed");
			try { (raws, error) = WuaReader.Search(TimeSpan.FromMinutes(4)); }
			catch (Exception failure) { _logger.Error("Windows updates: the search failed.", failure); }
			// Drivers, Core only: Quiet Windows hides them from Windows Update, so with the permission the helper searches
			// for them with the exclusion lifted for that search only (DriverPolicyLift). Without it, what Windows shows.
			if (raws is not null && WindowsUpdateAccess() != WuAccess.WindowsOnly)
			{
				try
				{
					string nonce = WindowsUpdateHelperProtocol.NewNonce();
					using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(6));
					WuHelperStatus found = await WuHelperRunner.RunAsync(WindowsUpdateHelperProtocol.Request("search-drivers", Array.Empty<string>(), nonce), nonce, WindowsUpdateAccess(), _ => { }, timeout.Token).ConfigureAwait(false);
					if (found.Stage == "done") raws = raws.Where(raw => raw.Type != 2).Concat(found.Drivers).ToList();
					else _logger.Info($"Windows updates: the driver search did not finish ({found.Error ?? "failed"}); drivers as Windows shows them.");
				}
				catch (Exception failure) { _logger.Error("Windows updates: the driver search failed; drivers as Windows shows them.", failure); }
			}
			IReadOnlyList<WuItem> items = raws is null ? Array.Empty<WuItem>() : WindowsUpdateClassifier.Items(raws);
			// AMD card: AMD's own Adrenalin release beside (or instead of) Windows Update's AMD driver, the newer one only.
			AmdOffer? amd = null;
			try
			{
				string? installed = AmdGpuInfo.InstalledDriverVersion();
				if (installed is not null && raws is not null)
				{
					using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(2));
					amd = AmdAdrenalin.Offer(installed, await AmdReleaseSource.LatestAsync(_logger.Info, timeout.Token).ConfigureAwait(false));
					items = AmdAdrenalin.Choose(items, amd);
				}
			}
			catch (Exception failure) when (failure is not OutOfMemoryException) { amd = null; }
			lock (_wuSync)
			{
				_wuChecking = false;
				_wuCheckedAt = DateTimeOffset.Now;
				_wuCheckError = raws is null ? error ?? "failed" : null;
				if (raws is not null) { _wuItems = items; _wuAmdOffer = amd; }
			}
			_logger.Info(raws is null ? $"Windows updates: check ({why}) failed: {error}." : $"Windows updates: check ({why}): {items.Count} waiting ({items.Count(item => item.Kind != WuKind.Windows)} drivers).");
			try { WuMemoryStore.Save(_wuMemoryPath, WuMemoryStore.Load(_wuMemoryPath) with { LastCheck = DateTimeOffset.Now }); } catch (Exception) { }
		});
	}

	private (bool Ok, string Result) StartWindowsUpdateJob(bool all, string? id)
	{
		WuAccess access = WindowsUpdateAccess();
		IReadOnlyList<WuItem> items;
		AmdOffer? amd;
		bool busy;
		lock (_wuSync) { items = _wuItems; amd = _wuAmdOffer; busy = _wuJob.Active || _wuChecking; }
		string? blocked = WindowsUpdateRules.Blocked(GameRunning(), StreamingNow(), busy);
		if (blocked is not null) return (false, blocked);
		(IReadOnlyList<WuStep> steps, string? error) = WindowsUpdateRules.Plan(items, all, id, access);
		// AMD Software: Adrenalin Edition: AMD's installer through the helper (restore point first), not Windows Update.
		// 3.4.6: never while Windows waits for a restart, nor through a task registered before 3.4.6.
		if (error is null && !all && AmdAdrenalin.IsOffer(id, amd))
		{
			// 3.4.9: "a restart is pending" means Windows Update's or servicing's marker, a replacement under System32 / the
			// DriverStore / AMD's folders, or a restart Core's own job asked for (WindowsRestartSignals); the log names which.
			RestartReading restart = WindowsRestartSignals.ForDriverInstall(WindowsRestartReading(), _wuMemoryPath.Length == 0 ? null : WuMemoryStore.Load(_wuMemoryPath).RestartNeededAt, BootedAt());
			string? gate = WindowsUpdateRules.AmdGate(restart.Pending, access, WindowsUpdateHelperVersion());
			if (gate is not null) { _logger.Info($"Windows updates: AMD Software not started ({gate}{(gate == "restart-pending" ? ": " + restart.Signal : "")})."); return (false, gate); }
			steps = new[] { new WuStep("install-amd", new[] { amd!.Id }, true, WuKind.GraphicsDriver) };
		}
		if (error is not null) return (false, error);
		WuJob job = WindowsUpdateMachine.Start(steps, DateTimeOffset.Now);
		var jobItems = new Dictionary<string, WuItem>(StringComparer.OrdinalIgnoreCase);
		foreach (WuItem item in items) if (steps.Any(step => step.Ids.Contains(item.Id, StringComparer.OrdinalIgnoreCase))) jobItems[item.Id] = item;
		lock (_wuSync) { _wuJob = job; _wuJobItems = jobItems; }
		_logger.Info($"Windows updates: {(all ? "Install all" : "one update")} started from the TV ({string.Join(", ", steps.Select(step => $"{step.Op} {step.Ids.Count}"))}; access {access}).");
		_ = Task.Run(() => RunWindowsUpdateJobAsync(access));
		return (true, "started");
	}

	private async Task RunWindowsUpdateJobAsync(WuAccess access)
	{
		try
		{
			while (true)
			{
				WuJob job; lock (_wuSync) job = _wuJob;
				if (!job.Active || job.Step is not { } step) break;
				// Never during a game: the next step waits for it to end.
				WuJob checkedJob = WindowsUpdateMachine.BetweenSteps(job, GameRunning());
				if (checkedJob.Stage == "paused")
				{
					if (job.Stage != "paused") _logger.Info("Windows updates: a game is running; the next step waits.");
					lock (_wuSync) _wuJob = checkedJob;
					await Task.Delay(TimeSpan.FromSeconds(15)).ConfigureAwait(false);
					continue;
				}
				lock (_wuSync) _wuJob = checkedJob;
				WuStepOutcome outcome = step.Op == "windows" ? await RunWindowsServiceStepAsync(step).ConfigureAwait(false) : await RunHelperStepAsync(step, access).ConfigureAwait(false);
				if (step.Op == "install-amd" && outcome.Ok)
				{
					AmdOffer? installedOffer; lock (_wuSync) installedOffer = _wuAmdOffer;
					if (installedOffer is not null)
						WuMemoryStore.Save(_wuMemoryPath, WuMemoryStore.Load(_wuMemoryPath) with { Graphics = new WuGraphicsInstall(installedOffer.Title, AmdAdrenalin.Provider, installedOffer.Version, DateTimeOffset.Now) });
				}
				else if (outcome.Ok && step.Kind == WuKind.GraphicsDriver)
				{
					WuItem? item; lock (_wuSync) item = _wuItems.FirstOrDefault(candidate => step.Ids.Contains(candidate.Id));
					if (item is not null) WuMemoryStore.Save(_wuMemoryPath, WuMemoryStore.Load(_wuMemoryPath) with { Graphics = new WuGraphicsInstall(item.Title, item.Provider, item.Version, DateTimeOffset.Now) });
				}
				lock (_wuSync) _wuJob = WindowsUpdateMachine.StepDone(_wuJob, outcome, DateTimeOffset.Now);
			}
		}
		catch (Exception error)
		{
			_logger.Error("Windows updates: the job stopped.", error);
			lock (_wuSync) _wuJob = _wuJob with { Stage = "failed", Error = "failed", Current = null };
		}
		WuJob end; lock (_wuSync) end = _wuJob;
		_logger.Info($"Windows updates: job {end.Stage}{(end.Error is null ? "" : " (" + end.Error + ")")}; installed {end.Installed.Count}, failed {end.Failed.Count}{(end.Restart ? ", restart needed" : "")}.");
		// 3.4.6: Restart now / tonight stays offered after an agent restart, until the PC has restarted.
		if (end.Restart) { try { WuMemoryStore.Save(_wuMemoryPath, WuMemoryStore.Load(_wuMemoryPath) with { RestartNeededAt = DateTimeOffset.Now }); } catch (Exception) { } }
		StartWindowsUpdateCheck("after installing");
		// 3.4.10: a driver update can reset a device's wake setting: controllers are armed again after any job.
		RequestControllerWake(TimeSpan.FromMinutes(2));
	}

	private async Task<WuStepOutcome> RunHelperStepAsync(WuStep step, WuAccess access)
	{
		string nonce = WindowsUpdateHelperProtocol.NewNonce();
		string request;
		if (step.Op == "install-amd")
		{
			AmdOffer? amd; lock (_wuSync) amd = _wuAmdOffer;
			if (amd is null) return new(false, false, Array.Empty<string>(), Array.Empty<string>(), "changed");
			request = WindowsUpdateHelperProtocol.Request("install-amd", step.Ids, nonce, step.RestorePoint, url: amd.DownloadUrl);
		}
		else request = WindowsUpdateHelperProtocol.Request("install", step.Ids, nonce, step.RestorePoint, drivers: step.Kind != WuKind.Windows);
		WuHelperStatus status = await WuHelperRunner.RunAsync(request, nonce, access, read =>
		{
			lock (_wuSync) _wuJob = WindowsUpdateMachine.Progress(_wuJob, read.Progress, read.Current);
		}, CancellationToken.None).ConfigureAwait(false);
		if (status.Amd is { } amdResult)
			_logger.Info($"Windows updates: AMD Software {(status.Stage == "done" ? "installed" : "failed (" + (amdResult.Reason ?? status.Error ?? "failed") + ")")}; unpacked by {amdResult.ExtractedBy ?? "nothing"}, Setup.exe exit {(amdResult.ExitCode?.ToString() ?? "none")}, result code {(amdResult.ResultCode?.ToString() ?? "none")}, log {amdResult.Log ?? "none"}.");
		WuStepOutcome outcome = WindowsUpdateMachine.Outcome(status);
		if (step.Op != "install") return outcome;
		// 3.4.6: what really went in. Only Windows updates are searched again here: drivers stay hidden from a search
		// without the helper's lift, so a driver's missing result is never taken as installed.
		IReadOnlyCollection<string>? stillOffered = null;
		if (step.Kind == WuKind.Windows && step.Ids.Any(id => !outcome.Installed.Contains(id, StringComparer.OrdinalIgnoreCase) && !outcome.Failed.Contains(id, StringComparer.OrdinalIgnoreCase)))
		{
			(IReadOnlyList<WuRaw>? raws, _) = WuaReader.Search(TimeSpan.FromMinutes(3));
			stillOffered = raws?.Where(raw => !raw.Installed && !raw.RebootRequired).Select(raw => raw.Id.ToLowerInvariant()).ToList();
		}
		IReadOnlyList<WuItem> listed; lock (_wuSync) listed = _wuItems;
		WuStepOutcome real = WindowsUpdateMachine.Reconcile(outcome, step.Ids, stillOffered, listed, WindowsRestartPending());
		if (real.Installed.Count != outcome.Installed.Count || real.Restart != outcome.Restart)
			_logger.Info($"Windows updates: after the step, {real.Installed.Count} installed (Windows reported {outcome.Installed.Count}){(real.Restart ? ", Windows wants a restart" : "")}.");
		return real;
	}

	// Without Core's task: Windows' own service installs its usual set; Core follows by searching again every minute
	// until the chosen updates are in (or wait for a restart), at most three hours.
	private async Task<WuStepOutcome> RunWindowsServiceStepAsync(WuStep step)
	{
		if (!UsoRunner.Start()) return new(false, false, Array.Empty<string>(), Array.Empty<string>(), "failed");
		DateTimeOffset started = DateTimeOffset.Now;
		while (DateTimeOffset.Now - started < TimeSpan.FromHours(3))
		{
			await Task.Delay(TimeSpan.FromMinutes(1)).ConfigureAwait(false);
			(IReadOnlyList<WuRaw>? raws, _) = WuaReader.Search(TimeSpan.FromMinutes(3));
			if (raws is null) continue;
			var pending = raws.Where(raw => step.Ids.Contains(raw.Id, StringComparer.OrdinalIgnoreCase) && !raw.Installed && !raw.RebootRequired).ToList();
			int done = step.Ids.Count - pending.Count;
			lock (_wuSync) _wuJob = WindowsUpdateMachine.Progress(_wuJob, (double)done / Math.Max(1, step.Ids.Count), null);
			if (pending.Count == 0)
				return new(true, WindowsRestartPending() || raws.Any(raw => raw.RebootRequired), step.Ids, Array.Empty<string>(), null);
		}
		return new(false, WindowsRestartPending(), Array.Empty<string>(), Array.Empty<string>(), "timeout");
	}

	private (bool Ok, string Result) StartGraphicsRollback(bool confirm)
	{
		WuAccess access = WindowsUpdateAccess();
		WuMemory memory = WuMemoryStore.Load(_wuMemoryPath);
		if (!WuMemoryStore.OfferRollback(memory, DateTimeOffset.Now)) return (false, "no-previous");
		if (access == WuAccess.WindowsOnly) return (false, "needs-permission");
		bool busy; lock (_wuSync) busy = _wuJob.Active;
		string? blocked = WindowsUpdateRules.Blocked(GameRunning(), StreamingNow(), busy);
		if (blocked is not null) return (false, blocked);
		if (!confirm) return (true, "confirm");
		var step = new WuStep("rollback-graphics", Array.Empty<string>(), false, WuKind.GraphicsDriver);
		lock (_wuSync) { _wuJob = WindowsUpdateMachine.Start(new[] { step }, DateTimeOffset.Now); _wuJobItems = new Dictionary<string, WuItem>(StringComparer.OrdinalIgnoreCase); }
		_logger.Info($"Windows updates: going back to the previous graphics driver ({memory.Graphics!.Provider}) from the TV.");
		_ = Task.Run(async () =>
		{
			WuStepOutcome outcome;
			try
			{
				string nonce = WindowsUpdateHelperProtocol.NewNonce();
				string request = WindowsUpdateHelperProtocol.Request("rollback-graphics", Array.Empty<string>(), nonce, provider: WindowsUpdateHelperProtocol.Provider(memory.Graphics.Provider));
				WuHelperStatus status = await WuHelperRunner.RunAsync(request, nonce, access, read => { lock (_wuSync) _wuJob = WindowsUpdateMachine.Progress(_wuJob, read.Progress, null); }, CancellationToken.None).ConfigureAwait(false);
				outcome = WindowsUpdateMachine.Outcome(status);
			}
			catch (Exception error) { _logger.Error("Windows updates: the graphics driver rollback failed.", error); outcome = new(false, false, Array.Empty<string>(), Array.Empty<string>(), "failed"); }
			if (outcome.Ok) WuMemoryStore.Save(_wuMemoryPath, WuMemoryStore.Load(_wuMemoryPath) with { Graphics = null });
			lock (_wuSync) _wuJob = WindowsUpdateMachine.StepDone(_wuJob, outcome, DateTimeOffset.Now) with { Restart = outcome.Restart };
			_logger.Info($"Windows updates: graphics driver rollback {(outcome.Ok ? "done" : "failed (" + outcome.Error + ")")}.");
		});
		return (true, "started");
	}

	// 3.4.5 (Vonn: "one last desktop step"): Health's row for the one-time permission. Information while it is missing
	// (never a problem, no notice), green once Core's task exists or the agent runs elevated.
	private HealthRow? WindowsUpdatesPermissionRow()
	{
		WuAccess access = WindowsUpdateAccess();
		int? helper = access == WuAccess.Helper ? WindowsUpdateHelperVersion() : null;
		string mode = WindowsUpdateRules.PermissionState(access, helper);
		var data = new Dictionary<string, object?> { ["access"] = access.ToString().ToLowerInvariant() };
		// 3.4.6: a task registered by an older Core: the same one-time step (Quiet Windows' Apply) registers this one.
		if (!WindowsUpdateRules.HelperCurrent(helper)) data["helperOutdated"] = true;
		return new HealthRow("windows-updates-permission", mode == "ready" ? HealthLevel.Ok : HealthLevel.Info, mode, data);
	}

	private object WindowsUpdatesView()
	{
		WuAccess access = WindowsUpdateAccess();
		WuMemory memory = _wuMemoryPath.Length == 0 ? new WuMemory() : WuMemoryStore.Load(_wuMemoryPath);
		UpdateNightState night = UpdateNightPolicy.Load(_updateNightPath);
		bool pending = WindowsRestartPending() || WindowsRestartSignals.StillNeeded(memory.RestartNeededAt, BootedAt());
		int? helper = access == WuAccess.Helper ? WindowsUpdateHelperVersion() : null;
		WuHelperStatus? last = WindowsUpdateLastJob();
		lock (_wuSync)
		{
			return new
			{
				access = access switch { WuAccess.Agent => "agent", WuAccess.Helper => "helper", _ => "windows" },
				checking = _wuChecking,
				checkedAt = _wuCheckedAt?.ToString("o"),
				checkError = _wuCheckError,
				items = _wuItems.Select(item => new
				{
					id = item.Id, kind = item.Kind switch { WuKind.GraphicsDriver => "graphics", WuKind.Driver => "driver", _ => "windows" }, category = item.Category,
					title = item.Title, month = item.Month, kb = item.Kb, bytes = item.Bytes, downloaded = item.Downloaded, optional = item.Optional, restart = item.Restart,
					provider = item.Provider, version = item.Version, device = item.Device, installable = WindowsUpdateRules.CanInstall(item, access), inAll = WindowsUpdateClassifier.InAll(item),
					source = AmdAdrenalin.IsOffer(item.Id, _wuAmdOffer) ? "amd" : "windows-update",
				}).ToArray(),
				job = new
				{
					stage = _wuJob.Stage, progress = Math.Round(_wuJob.Progress, 3), current = _wuJob.Current, error = _wuJob.Error,
					installed = _wuJob.Installed.Count, failed = _wuJob.Failed.Count, step = (_wuJob.Step ?? _wuJob.Steps.LastOrDefault())?.Op, kind = (_wuJob.Step ?? _wuJob.Steps.LastOrDefault())?.Kind.ToString().ToLowerInvariant(),
					// 3.4.10: when the job last moved (its end, once finished): the TV's restart prompt asks once per job by it.
					at = _wuJob.At?.ToString("o"),
					// 3.4.10: what went in, as the list showed it when the job started (the prompt's sentence names it).
					installedItems = _wuJob.Installed.Select(id => _wuJobItems.TryGetValue(id, out WuItem? item) ? item : null).OfType<WuItem>().Take(8).Select(item => new
					{
						kind = item.Kind switch { WuKind.GraphicsDriver => "graphics", WuKind.Driver => "driver", _ => "windows" }, category = item.Category, title = item.Title, month = item.Month,
						provider = item.Provider, version = item.Version, source = AmdAdrenalin.IsOffer(item.Id, _wuAmdOffer) ? "amd" : "windows-update",
					}).ToArray(),
				},
				restartNeeded = _wuJob.Restart || pending,
				restartChoice = memory.RestartChoice,
				tonight = night.ScheduledFor?.ToString("o"),
				gameRunning = GameRunning(),
				streaming = StreamingNow(),
				rollback = WuMemoryStore.OfferRollback(memory, DateTimeOffset.Now) ? new { title = memory.Graphics!.Title, provider = memory.Graphics.Provider, version = memory.Graphics.Version, at = memory.Graphics.At.ToString("o") } : null,
				// 3.4.6: the helper's script is older than this Core's (Quiet Windows' Apply registers it again).
				helperCurrent = WindowsUpdateRules.HelperCurrent(helper),
				// 3.4.6: the helper's last job (last-job.json), kept apart from the driver searches that follow it.
				lastJob = last is null ? null : new
				{
					op = last.Op, stage = last.Stage, error = last.Error, at = last.At, restart = last.Restart,
					amd = last.Amd is null ? null : new { reason = last.Amd.Reason, exitCode = last.Amd.ExitCode, resultCode = last.Amd.ResultCode, extractedBy = last.Amd.ExtractedBy, log = last.Amd.Log },
				},
			};
		}
	}

	private void MapWindowsUpdates(WebApplication app)
	{
		app.MapGet("/windows/updates/state", (Func<HttpContext, IResult>)(context => Local(context) ? Results.Json(WindowsUpdatesView()) : Results.StatusCode(403)));
		app.MapPost("/windows/updates/check", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			lock (_wuSync)
			{
				if (DateTimeOffset.Now - _wuCheckForcedAt < TimeSpan.FromMinutes(1)) return Results.Json(WindowsUpdatesView());
				_wuCheckForcedAt = DateTimeOffset.Now;
			}
			AmdReleaseSource.Invalidate();
			StartWindowsUpdateCheck("Check again on the TV");
			return Results.Json(WindowsUpdatesView());
		}));
		app.MapPost("/windows/updates/install", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			Dictionary<string, string?>? body = await ReadSmallBody(context).ConfigureAwait(false);
			if (body is null) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			bool all = body.TryGetValue("all", out string? a) && a == "true";
			string? id = body.TryGetValue("id", out string? i) ? i : null;
			if (!all && !WindowsUpdateClassifier.ValidId(id)) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			(bool ok, string result) = (false, "failed");
			try { (ok, result) = StartWindowsUpdateJob(all, id); }
			catch (Exception error) { _logger.Error("Windows updates: the install could not start.", error); }
			return Results.Json(new { ok, result, state = WindowsUpdatesView() });
		}));
		app.MapPost("/windows/updates/restart", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string when = context.Request.Query["when"].ToString();
			if (when is not ("now" or "tonight" or "cancel")) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			DateTimeOffset now = DateTimeOffset.Now;
			WuMemory memory = WuMemoryStore.Load(_wuMemoryPath);
			if (when == "tonight")
			{
				UpdateNightPolicy.Save(_updateNightPath, UpdateNightPolicy.Observe(UpdateNightPolicy.Load(_updateNightPath), now) with { ScheduledFor = UpdateNightPolicy.NextRestart(now) });
				WuMemoryStore.Save(_wuMemoryPath, memory with { RestartChoice = null });
				_logger.Info("Windows updates: restart tonight at 5:00 (update night), chosen on the TV.");
			}
			else
			{
				WuMemoryStore.Save(_wuMemoryPath, memory with { RestartChoice = when == "now" ? "now" : null });
				_logger.Info(when == "now" ? "Windows updates: restart now chosen on the TV (it waits for a game to end)." : "Windows updates: restart choice cleared.");
			}
			return Results.Json(new { ok = true, result = when, state = WindowsUpdatesView() });
		}));
		app.MapPost("/windows/updates/rollback", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string confirm = context.Request.Query["confirm"].ToString();
			if (confirm is not ("0" or "1")) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			(bool ok, string result) = (false, "failed");
			try { (ok, result) = StartGraphicsRollback(confirm == "1"); }
			catch (Exception error) { _logger.Error("Windows updates: the rollback could not start.", error); }
			return Results.Json(new { ok, result, state = WindowsUpdatesView() });
		}));
	}
}
