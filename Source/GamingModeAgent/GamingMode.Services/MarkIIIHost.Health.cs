using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Playhub.Services;
using Playhub.Shared;

namespace GamingMode.Services;

// Core Health in the agent: gathers the observations CoreHealthPolicy judges, serves them to the
// Quick Access tab (GET /health/report) and shows a quiet Core notice for serious problems.
//
// GET /health itself is the agent's liveness answer ("ok", AgentHost.cs, upstream since 1.6.0): the app, the
// installer and the wake scripts only check that it answers 200. Core Health once mapped a second GET /health here;
// ASP.NET then refused every GET /health as ambiguous (an empty HTTP 500, logged by Kestrel, never in agent.log),
// which broke both Quick Access's Health and every liveness check. See ARCHITECTURE-NOTES.md, "Core Health".
//
// Cost: the server's status file is read at most once a minute (4 s time box: an offline server
// must not stall Quick Access), the TV is probed with a plain TCP connect (no wake packet, no
// command) at most once a minute, and Core's version comes from the agent's existing cached update
// check. Notices are Core's own over Big Picture (CoreNoticeOverlay), never Windows toasts, so
// Quiet Windows' banner switch does not hide them; like every Core notice, never during a game.
internal sealed partial class MarkIIIHost
{
	private readonly string _healthAlertsPath;
	private readonly object _healthSync = new();
	private (DateTimeOffset At, string? Name, ServerStatusRead Read, ServerStatus? Status)? _serverCache;
	private Task<(ServerStatusRead, ServerStatus?)>? _serverReading;
	private (DateTimeOffset At, string? Address, bool? Reachable)? _tvCache;
	private static readonly TimeSpan ServerCacheFor = TimeSpan.FromMinutes(1), ServerReadBudget = TimeSpan.FromSeconds(4);
	private static readonly Regex HealthId = new("^[a-z-]{1,40}$", RegexOptions.CultureInvariant);
	private readonly HashSet<string> _healthFailuresLogged = new(StringComparer.Ordinal);

	// ---------- observations ----------

	private async Task<(ServerStatusRead Read, ServerStatus? Status)> ReadServerAsync(string? name, bool fresh)
	{
		Task<(ServerStatusRead, ServerStatus?)> reading;
		lock (_healthSync)
		{
			if (!fresh && _serverCache is { } cached && cached.Name == name && DateTimeOffset.Now - cached.At < ServerCacheFor) return (cached.Read, cached.Status);
			if (_serverReading is null || _serverReading.IsCompleted)
			{
				_serverReading = Task.Run(() => ReadServerFile(name));
				_ = _serverReading.ContinueWith(task =>
				{
					if (task.IsCompletedSuccessfully) lock (_healthSync) _serverCache = (DateTimeOffset.Now, name, task.Result.Item1, task.Result.Item2);
				}, TaskScheduler.Default);
			}
			reading = _serverReading;
		}
		if (await Task.WhenAny(reading, Task.Delay(ServerReadBudget)).ConfigureAwait(false) == reading && reading.IsCompletedSuccessfully)
			return reading.Result;
		// Still waiting on the network: an earlier answer for the same server is better than none.
		lock (_healthSync) if (_serverCache is { } cached && cached.Name == name) return (cached.Read, cached.Status);
		return (ServerStatusRead.Unreachable, null);
	}

	private static readonly HttpClient StatusClient = new() { Timeout = TimeSpan.FromSeconds(4) };

	private static async Task<(ServerStatusRead, ServerStatus?)> ReadServerFile(string? name)
	{
		Uri? url = CoreHealthPolicy.StatusUrl(name);
		if (url is null) return (ServerStatusRead.NotConfigured, null);
		try
		{
			using HttpResponseMessage response = await StatusClient.GetAsync(url, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
			if (response.StatusCode == HttpStatusCode.NotFound) return (ServerStatusRead.Missing, null);
			if (!response.IsSuccessStatusCode) return (ServerStatusRead.Unreadable, null);
			if (response.Content.Headers.ContentLength > 256 * 1024) return (ServerStatusRead.Unreadable, null);
			string json = await response.Content.ReadAsStringAsync().ConfigureAwait(false);
			if (json.Length > 256 * 1024) return (ServerStatusRead.Unreadable, null);
			ServerStatus? status = CoreHealthPolicy.Parse(json);
			return status is null ? (ServerStatusRead.Unreadable, null) : (ServerStatusRead.Ok, status);
		}
		catch (Exception error) when (error is HttpRequestException or TaskCanceledException) { return (ServerStatusRead.Unreachable, null); }
	}

	// Port 3001 (wss) or 3000 (ws) answering means the TV's webOS service is up. A connect, nothing sent.
	private async Task<bool?> TvReachableAsync(TvSettings tv)
	{
		string? address = tv.Address?.Trim();
		if (string.IsNullOrEmpty(address)) return null;
		lock (_healthSync) if (_tvCache is { } cached && cached.Address == address && DateTimeOffset.Now - cached.At < ServerCacheFor) return cached.Reachable;
		bool reachable = false;
		foreach (int port in new[] { 3001, 3000 })
		{
			try
			{
				using var client = new TcpClient();
				using var timeout = new CancellationTokenSource(TimeSpan.FromMilliseconds(800));
				await client.ConnectAsync(address, port, timeout.Token).ConfigureAwait(false);
				reachable = true;
				break;
			}
			catch (Exception error) when (error is SocketException or OperationCanceledException or ArgumentException) { }
		}
		lock (_healthSync) _tvCache = (DateTimeOffset.Now, address, reachable);
		return reachable;
	}

	// Every observation is read on its own: one that throws is logged (once per distinct failure) and left out, and
	// Health answers with the rest. Only the agent's own config is required.
	private async Task<HealthReport> GatherHealthAsync(bool fresh)
	{
		ModeConfig config = _store.LoadConfig();
		GamingSettings gaming = config.Gaming;
		DateTimeOffset now = DateTimeOffset.Now;
		(ServerStatusRead read, ServerStatus? status) = (ServerStatusRead.Unreadable, null);
		try { (read, status) = await ReadServerAsync(gaming.CoreHealthServer, fresh).ConfigureAwait(false); }
		catch (Exception error) { LogHealthFailure("server", error); }
		bool pending = HealthInput("windows-restart", WindowsRestartPending, false);
		(bool offer, DateTimeOffset? scheduledFor) night = HealthInput("update-night", () =>
		{
			UpdateNightState state = UpdateNightPolicy.Observe(UpdateNightPolicy.Load(_updateNightPath), now);
			return (UpdateNightPolicy.ShouldOffer(state, pending, now), state.ScheduledFor);
		}, (false, (DateTimeOffset?)null));
		TvSettings tv = gaming.Tv ?? new TvSettings();
		bool paired = HealthInput("tv", () => _pairing.ClientKey is not null, false);
		// Stream mode: not even a plain connect reaches the TV while it is held (or when Stream mode cannot tell).
		bool streamKnown = true;
		(bool Active, bool Forced, bool Detected, string? Source, string? Device, bool? VirtualDisplay) stream = default;
		try { stream = StreamHealth(); }
		catch (Exception error) { streamKnown = false; LogHealthFailure("streaming", error); }
		bool? tvReachable = null;
		if (tv.Enabled && paired && streamKnown && !stream.Active)
		{
			try { tvReachable = await TvReachableAsync(tv).ConfigureAwait(false); }
			catch (Exception error) { LogHealthFailure("tv", error); }
		}
		string? systemDrive = Path.GetPathRoot(Environment.SystemDirectory);
		long? free = null, total = null;
		try { if (systemDrive is not null) { var info = new DriveInfo(systemDrive); free = info.AvailableFreeSpace; total = info.TotalSize; } }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException or ArgumentException) { }
		(bool known, PlayhubUpdateService.UpdateInfo? update) = HealthInput("core-update", () => PlayhubUpdateNotice.Shared?.Peek() ?? (false, (PlayhubUpdateService.UpdateInfo?)null), (false, null));
		bool? updateAvailable = known && update is not null ? update.IsNewer && !string.IsNullOrWhiteSpace(update.DownloadUrl) : null;
		(string? State, string? CallsMicName, string? CallsMicStatus) mic = HealthInput("microphone", MicHealth, (null, null, null));
		// Console guards (MarkIIIHost.Console.cs): their own probes, time-boxed; a failure leaves their rows out.
		ConsoleGuardInputs? guards = null;
		try { guards = await GatherConsoleAsync(fresh).ConfigureAwait(false); }
		catch (Exception error) { LogHealthFailure("console-guards", error); }
		// 3.3.5: exiting games, back paddles, emulator updates and the emulators (MarkIIIHost.Emulators.cs), time-boxed.
		IReadOnlyList<HealthRow>? emulatorRows = null;
		try { emulatorRows = await EmulatorRowsAsync(fresh).ConfigureAwait(false); }
		catch (Exception error) { LogHealthFailure("emulators", error); }
		// Steam updates: a row only while an automatic update is postponed (SteamUpdateHold.cs).
		(string? Reason, string? FailedCheck, string? Pending, DateTimeOffset? Since, bool Attention) steam = HealthInput("steam-update", () =>
		{
			SteamHoldState steamHold = SteamUpdateHoldPolicy.Load(_holdPath);
			SteamHoldView steamView = SteamUpdateHoldPolicy.View(steamHold, SteamUpdateHoldPolicy.IsHoldFilePresent(SteamRoot()), SoakDays(), Fingerprint(steamHold), now);
			string? reason = steamView.Phase switch
			{
				SteamHoldPhase.Postponed => steamHold.PostponedReason ?? "pending-unknown",
				SteamHoldPhase.WaitingForChange => "rolled-back",
				_ => null,
			};
			return (reason, reason == "rolled-back" ? steamHold.FailedCheck : null, steamHold.PendingVersion, steamHold.PostponedSince ?? steamHold.LastUpdateAt, steamView.Attention);
		}, (null, null, null, null, false));
		// 3.4.5: read once; the plugin folders row agrees with it (a renamed fork's old folder is a duplicate plugin).
		HealthRow? renamesRow = HealthInput("fork-renames", () => ForkRenameCleanupPolicy.Row(ForkRenameCleanupPolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks), PluginForkProtection.Forks), null);
		var batchTwo = new List<HealthRow>();
		foreach (HealthRow row in HealthInput("batch-two", BatchTwoRows, Array.Empty<HealthRow>()) ?? Array.Empty<HealthRow>()) if (row is not null) batchTwo.Add(row);
		if (HealthInput("jarvis", JarvisRow, null) is { } jarvis) batchTwo.Add(jarvis);
		// 3.4.5: Windows updates' one-time permission (green once Core's task exists).
		if (HealthInput("windows-updates-permission", WindowsUpdatesPermissionRow, null) is { } permission) batchTwo.Add(permission);
		// 3.4.10: wake the PC with a controller (docs/eternal/CONTROLLER-WAKE.md).
		if (HealthInput("controller-wake", ControllerWakeRow, null) is { } controllerWake) batchTwo.Add(controllerWake);
		// 3.4.10: the PC clock against network time (docs/eternal/CLOCK.md).
		if (HealthInput("pc-clock", PcClockRow, null) is { } clock) batchTwo.Add(clock);
		// Mark IV safety net (docs/eternal/SAFETY-NET.md): the previous Core kept, the data backup, the last Core check.
		if (HealthInput("core-safety", SafetyNetRow, null) is { } safety) batchTwo.Add(safety);
		// 3.5.5 (docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check after every update, the Steam beta check.
		if (HealthInput("update-check", UpdateCheckRow, null) is { } updateCheck) batchTwo.Add(updateCheck);
		if (HealthInput("steam-lab", SteamLabRow, null) is { } steamLab) batchTwo.Add(steamLab);
		HealthReport report = CoreHealthPolicy.Evaluate(new CoreHealthInputs
		{
			Now = now, ServerName = gaming.CoreHealthServer, ServerRead = read, Server = status,
			RestartPending = pending, UpdateNightOffer = night.offer, UpdateNightScheduledFor = night.scheduledFor,
			TvEnabled = tv.Enabled, TvPaired = paired, TvReachable = tvReachable,
			PcDrive = systemDrive, PcFreeBytes = free, PcTotalBytes = total,
			CoreVersion = EternalRelease.Version, LatestCoreVersion = known ? update?.LatestVersion : null, CoreUpdateAvailable = updateAvailable,
			Microphone = mic.State, CallsMicName = mic.CallsMicName, CallsMicStatus = mic.CallsMicStatus,
			StreamActive = stream.Active, StreamForced = stream.Forced, StreamDetected = stream.Detected, StreamSource = stream.Source, StreamDevice = stream.Device,
			StreamVirtualDisplay = stream.VirtualDisplay, TvHeld = stream.Active,
			SteamPostponedReason = steam.Reason, SteamFailedCheck = steam.FailedCheck, SteamPendingVersion = steam.Pending,
			SteamPostponedSince = steam.Since, SteamPostponedAttention = steam.Attention,
			Guards = guards,
			// Batch 1: the save backup before update night, and Decky with the plugins whose logs report errors.
			SaveBackup = HealthInput<SaveBackupInputs?>("save-backup", SaveBackupHealth, null),
			PluginTidy = PluginTidyRow() is { } tidyRow ? ForkRenameCleanupPolicy.Consistent(tidyRow, renamesRow) : null,
			StoreShortcuts = StoreShortcutsRow(),
			PluginFailures = HealthInput<HealthRow?>("plugin-failures", () =>
			{
				(GauntletFailuresRead read, IReadOnlyList<GauntletFailure> failures) = GauntletFailuresPolicy.Read(GauntletFailuresPolicy.DefaultPath());
				return GauntletFailuresPolicy.Row(read, failures);
			}, null),
			PluginContainment = HealthInput<HealthRow?>(GauntletContainmentPolicy.RowId, ContainmentRow, null),
			// 3.4.8: one of the user's own forks missing, incomplete or failing to load (ForkPresence.cs).
			ForkPresence = HealthInput("plugin-forks", () => ForkPresencePolicy.Row(ForkPresencePolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks, GauntletFailuresPolicy.Read(GauntletFailuresPolicy.DefaultPath()).Failures)), null),
			ArmoryTidy = HealthInput("armory-tidy", () => ArmoryCleanupPolicy.Row(ArmoryCleanupPolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks)), null),
			ForkRenames = RenamesRowWithAttempt(renamesRow),
			MetadataRetire = HealthInput("metadata-retire", () => MetadataRetirePolicy.Row(MetadataRetirePolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks)), null),
			DeckyPlugins = HealthInput<DeckyPluginInputs?>("decky-plugins", () => new DeckyPluginInputs(_decky.Verdict.ToString(), InstalledDeckyLogs()), null),
			BatchTwoRows = batchTwo,
			EmulatorRows = emulatorRows,
		});
		foreach (HealthFailure failure in report.Failed) LogHealthFailure(failure.Section, failure.Error);
		return report;
	}

	private T HealthInput<T>(string section, Func<T> read, T fallback)
	{
		try { return read(); }
		catch (Exception error) { LogHealthFailure(section, error); return fallback; }
	}

	// Each distinct failure is written once (with its stack), not on every Quick Access refresh.
	private void LogHealthFailure(string section, Exception error)
	{
		string key = section + "|" + error.GetType().FullName + "|" + error.Message;
		lock (_healthSync)
		{
			if (_healthFailuresLogged.Count >= 100) _healthFailuresLogged.Clear();
			if (!_healthFailuresLogged.Add(key)) return;
		}
		_logger.Error($"Core Health: \"{section}\" failed and is left out of the answer.", error);
	}

	// ---------- alerts ----------

	private async Task CheckHealthAlertsAsync()
	{
		HealthReport report = await GatherHealthAsync(fresh: true).ConfigureAwait(false);
		DateTimeOffset now = DateTimeOffset.Now;
		Dictionary<string, HealthAlertEntry> before = HealthAlertPolicy.Load(_healthAlertsPath);
		Dictionary<string, HealthAlertEntry> ledger = HealthAlertPolicy.Track(report.Problems, before);
		IReadOnlyList<HealthProblem> due = HealthAlertPolicy.Due(report.Problems, ledger, now);
		// While streaming the notice waits (not marked shown), so it appears once Core is back on the TV.
		if (due.Count > 0 && _store.LoadConfig().Gaming.CoreHealthAlertsEnabled && InGamingMode() && !GameRunning() && !StreamHoldsNotices("Core Health notice"))
		{
			string key = HealthAlertPolicy.NoticeKey(due)!;
			_logger.Info($"Core Health notice: {string.Join(", ", due.Select(problem => problem.Id))}.");
			// One problem with names to say ("Decky: Forge is reporting errors"): its own text, filled in.
			Notice(key, due.Count == 1 ? due[0].Argument : null);
			ledger = HealthAlertPolicy.MarkShown(ledger, due, now);
		}
		if (!SameLedger(before, ledger)) HealthAlertPolicy.Save(_healthAlertsPath, ledger);
	}

	private static bool SameLedger(IReadOnlyDictionary<string, HealthAlertEntry> a, IReadOnlyDictionary<string, HealthAlertEntry> b) =>
		a.Count == b.Count && a.All(pair => b.TryGetValue(pair.Key, out HealthAlertEntry? other) && other == pair.Value);

	// ---------- HTTP ----------

	// ---------- 3.3.12: stale or duplicate plugins (PluginTidy.cs) ----------

	private static string DeckyHomebrewFolder() =>
		Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "homebrew");

	// Mark IV: the old Playhub Artworks beside Armory (ArmoryCleanup.cs). Runs only from Quick Access after the user
	// confirmed the list; the id carries its token; folders of plugins Decky has loaded stay where they are.
	private (bool Ok, string Result) RunArmoryCleanup(string id, IReadOnlyCollection<string>? loaded = null)
	{
		ArmoryCleanupRun run = ArmoryCleanupPolicy.Run(DeckyHomebrewFolder(), id, PluginForkProtection.Forks, DateTimeOffset.Now, loaded);
		_logger.Info($"Core Health: old Playhub Artworks beside Armory: {run.Result}; moved {(run.Moved.Count == 0 ? "nothing" : string.Join(", ", run.Moved))}"
			+ (run.Backup is null ? "" : $" to {run.Backup}") + " (automatic_icons left in place)"
			+ (run.Skipped.Count == 0 ? "" : $"; left {string.Join(", ", run.Skipped)} (Decky has the old plugin loaded, or Armory's migration is not done)")
			+ (run.Failed.Count == 0 ? "." : $"; could not move {string.Join(", ", run.Failed)}."));
		string result = run.Skipped.Count > 0 ? run.Result + ":" + string.Join("|", run.Skipped) : run.Result;
		return (run.Result == "moved", result);
	}

	// 3.4.2: a renamed fork's old folders and the retired Playhub Metadata (PluginRetirement.cs). Runs only from Quick
	// Access after the user confirmed the list; the id carries its token; folders of plugins Decky has loaded stay.
	private (bool Ok, string Result) RunRetirement(string id, IReadOnlyCollection<string>? loaded = null)
	{
		bool renames = ForkRenameCleanupPolicy.IsAction(id);
		RetireRun run = renames
			? ForkRenameCleanupPolicy.Run(DeckyHomebrewFolder(), id, PluginForkProtection.Forks, DateTimeOffset.Now, loaded)
			: MetadataRetirePolicy.Run(DeckyHomebrewFolder(), id, PluginForkProtection.Forks, DateTimeOffset.Now, loaded);
		_logger.Info($"Core Health: {(renames ? "old folders of renamed plugins" : "the retired Playhub Metadata")}: {run.Result}; moved {(run.Moved.Count == 0 ? "nothing" : string.Join(", ", run.Moved))}"
			+ (run.Backups.Count == 0 ? "" : $" to {string.Join(", ", run.Backups)}")
			+ (run.Skipped.Count == 0 ? "" : $"; left {string.Join(", ", run.Skipped)} (Decky has them loaded)")
			+ (run.Failed.Count == 0 ? "." : $"; could not move {string.Join(", ", run.Failed)} (in use? restart Gaming Mode and try again)."));
		string result = run.Skipped.Count > 0 ? run.Result + ":" + string.Join("|", run.Skipped) : run.Result;
		return (run.Result == "moved", result);
	}

	private static string DeckyPluginsFolder() =>
		Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "homebrew", "plugins");

	private HealthRow? PluginTidyRow()
	{
		string plugins = DeckyPluginsFolder();
		try { return PluginTidyPolicy.Row(PluginTidyPolicy.Find(PluginTidyPolicy.Read(plugins, PluginForkProtection.Forks), PluginForkProtection.Forks, RenamedPluginFolders()), folder => PluginTidyPolicy.CachedFolderSize(Path.Combine(plugins, folder))); }
		catch (Exception error) { LogHealthFailure("plugin-tidy", error); return null; }
	}

	// 3.4.8: the folders the Renamed plugins row lists; the plugin tidy leaves them to it (never counted twice).
	private static IReadOnlyCollection<string> RenamedPluginFolders()
	{
		try { return ForkRenameCleanupPolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks).Select(item => item.Folder).ToList(); }
		catch (Exception error) when (error is IOException or UnauthorizedAccessException) { return Array.Empty<string>(); }
	}

	// Runs only from Quick Access after the user confirmed the list (HealthSection.tsx); the id carries its token.
	// 3.3.18: `loaded` are the plugins Decky has loaded (Quick Access sends their names); their folders are skipped. The
	// answer names the skipped folders ("skipped-loaded:<a>|<b>", or "partial:...") so Quick Access can say which.
	private (bool Ok, string Result) RunPluginTidy(string id, IReadOnlyCollection<string>? loaded = null)
	{
		PluginTidyMove move = PluginTidyPolicy.Move(DeckyPluginsFolder(), id, PluginForkProtection.Forks, DateTimeOffset.Now, loaded, RenamedPluginFolders());
		_logger.Info($"Core Health: stale or duplicate plugins: {move.Result}; moved {(move.Moved.Count == 0 ? "nothing" : string.Join(", ", move.Targets))}"
			+ (move.Skipped.Count == 0 ? "" : $"; skipped {string.Join(", ", move.Skipped)} (Decky has them loaded)")
			+ (move.Failed.Count == 0 ? "." : $"; could not move {string.Join(", ", move.Failed)} (in use? restart Decky and try again)."));
		string result = move.Skipped.Count > 0 ? move.Result + ":" + string.Join("|", move.Skipped) : move.Result;
		return (move.Result == "moved", result);
	}

	// ---------- Mark IV: the Steam shortcuts Core made for store games (StoreShortcutCleanup.cs) ----------

	private HealthRow? StoreShortcutsRow()
	{
		try { return StoreShortcutCleanupPolicy.Row(StoreShortcutCleanupPolicy.Read(StoreShortcutCleanupPolicy.DefaultPath())); }
		catch (Exception error) { _logger.Error("Core Health: the store shortcut list could not be read; no store shortcut row this round.", error); return null; }
	}

	// Called only from Quick Access after the user confirmed the list (HealthSection.tsx, storeShortcutCleanup.ts): begin
	// copies the ownership file aside and answers the shortcuts; Big Picture removes them (only it can change Steam
	// shortcuts); forget drops the ones that are gone from the file.
	private void MapStoreShortcuts(WebApplication app)
	{
		app.MapPost("/health/store-shortcuts/begin", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string id = context.Request.Query["id"].ToString();
			if (!StoreShortcutCleanupPolicy.IsAction(id)) return Results.Json(new { ok = false, result = "unknown-action" }, statusCode: 400);
			try
			{
				StoreShortcutBegin begin = StoreShortcutCleanupPolicy.Begin(StoreShortcutCleanupPolicy.DefaultPath(), id, DateTimeOffset.Now);
				_logger.Info(begin.Ok
					? $"Core Health: store shortcut clean-up confirmed for {begin.Shortcuts.Count} shortcuts; ownership file copied to {begin.Backup}."
					: $"Core Health: store shortcut clean-up not started ({begin.Result}).");
				return Results.Json(new
				{
					ok = begin.Ok, result = begin.Result,
					shortcuts = begin.Shortcuts.Select(item => new { appId = item.AppId, title = item.Title, executable = item.Executable, arguments = item.Arguments, startDirectory = item.StartDirectory }).ToArray(),
				});
			}
			catch (Exception error)
			{
				_logger.Error("Core Health: the store shortcut clean-up could not start; nothing changed.", error);
				return Results.Json(new { ok = false, result = "failed", shortcuts = Array.Empty<object>() });
			}
		}));
		app.MapPost("/health/store-shortcuts/forget", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string id = context.Request.Query["id"].ToString();
			if (!StoreShortcutCleanupPolicy.IsAction(id)) return Results.Json(new { ok = false, result = "unknown-action" }, statusCode: 400);
			// The body is {"gone":[appId,...]}: the shortcuts Big Picture removed, or that Steam no longer showed.
			var gone = new List<uint>();
			try
			{
				using var body = new MemoryStream();
				await context.Request.Body.CopyToAsync(body, context.RequestAborted).ConfigureAwait(false);
				if (body.Length > 1024 * 1024) return Results.Json(new { ok = false, result = "too-large" }, statusCode: 400);
				using JsonDocument document = JsonDocument.Parse(body.ToArray());
				if (document.RootElement.ValueKind == JsonValueKind.Object && document.RootElement.TryGetProperty("gone", out JsonElement list) && list.ValueKind == JsonValueKind.Array)
					foreach (JsonElement item in list.EnumerateArray())
						if (item.ValueKind == JsonValueKind.Number && item.TryGetUInt32(out uint appId) && appId != 0) gone.Add(appId);
			}
			catch (JsonException) { return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400); }
			(bool ok, string result) = (false, "failed");
			try
			{
				StoreShortcutForget forget = StoreShortcutCleanupPolicy.Forget(StoreShortcutCleanupPolicy.DefaultPath(), id, gone);
				_logger.Info($"Core Health: store shortcut clean-up: {forget.Result}; {forget.Forgotten} removed from Steam and from the ownership file, {forget.Left} left.");
				(ok, result) = (forget.Ok, $"{forget.Result}:{forget.Forgotten}:{forget.Left}");
			}
			catch (Exception error) { _logger.Error("Core Health: the store shortcut list could not be updated.", error); }
			HealthReport report = await GatherHealthAsync(fresh: false).ConfigureAwait(false);
			return Results.Json(new { ok, action = id, result, health = HealthViewElement(report) });
		}));
	}

	// The same answer as a JSON value, for the action endpoints that carry it as {"health": ...} (not as a string).
	private JsonElement HealthViewElement(HealthReport report)
	{
		using JsonDocument document = JsonDocument.Parse(HealthView(report));
		return document.RootElement.Clone();
	}

	// The answer, row by row (HealthViewJson): a row the serialiser rejects is left out and logged, not the whole answer.
	private string HealthView(HealthReport report)
	{
		Dictionary<string, HealthAlertEntry> ledger = HealthAlertPolicy.Track(report.Problems, HealthAlertPolicy.Load(_healthAlertsPath));
		var failed = new List<HealthFailure>();
		string json = HealthViewJson.Write(report, _store.LoadConfig().Gaming.CoreHealthAlertsEnabled, ledger, failed);
		foreach (HealthFailure failure in failed) LogHealthFailure(failure.Section, failure.Error);
		return json;
	}

	private void MapHealth(WebApplication app)
	{
		// Not GET /health: that route is the agent's liveness answer (AgentHost.cs). Two endpoints on one route and
		// method make ASP.NET refuse both (AmbiguousMatchException, an empty 500); CoreHealth.Tests checks that every
		// route the agent maps is unique.
		app.MapGet("/health/report", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			try
			{
				HealthReport report = await GatherHealthAsync(fresh: false).ConfigureAwait(false);
				return Results.Text(HealthView(report), "application/json");
			}
			catch (Exception error)
			{
				LogHealthFailure("report", error);
				return Results.Text(HealthViewJson.Error(error), "application/json");
			}
		}));
		app.MapPost("/health/dismiss", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string id = context.Request.Query["id"].ToString();
			if (!HealthId.IsMatch(id)) return Results.Json(new { ok = false }, statusCode: 400);
			HealthReport report = await GatherHealthAsync(fresh: false).ConfigureAwait(false);
			Dictionary<string, HealthAlertEntry> ledger = HealthAlertPolicy.Dismiss(HealthAlertPolicy.Track(report.Problems, HealthAlertPolicy.Load(_healthAlertsPath)), id);
			HealthAlertPolicy.Save(_healthAlertsPath, ledger);
			_logger.Info($"Core Health: alert \"{id}\" dismissed until it changes.");
			return Results.Text(HealthView(report), "application/json");
		}));
	}
}
