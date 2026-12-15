using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md; pure rules in LivingRoom.cs, Windows calls in
// LivingRoom.Windows.cs). Local only, like every agent endpoint:
//   GET  /core/game/settings?appId=      the game's settings (the running game without appId): QuickSettingsPolicy.View
//                                        with the display modes and sound outputs to pick from, and whether it runs
//   POST /core/game/settings             {appId, enabled?, frameLimit?, antiLag?, lossless?, hdr?, hdrMode?, display?,
//                                        audioOutput?, audioOutputName?, volume?}: saved for that game; for the game
//                                        running now, what it changed is put back and the new profile applied at once
//   POST /core/sleep/game                {appId}: the running game is noted and Windows sleeps (the game stays open)
//   GET  /core/boot                      {on, route: "off"|"startup"|"shell"}
//   POST /core/boot?on=1|0&confirm=1     Boot into Core on or off (ModeManager.SetBootIntoCore; never the Windows shell)
// The per-game step runs in CheckQuick (the Mark III loop, every 5 s) and as soon as the running game changes (a 1 s look
// at Steam's RunningAppID, which costs one registry read).
internal sealed partial class MarkIIIHost
{
	private volatile bool _livingReapply;
	private uint _livingLastApp;

	private void StartLiving(CancellationToken stopping)
	{
		_ = Task.Run(async () =>
		{
			while (!stopping.IsCancellationRequested)
			{
				try { await Task.Delay(TimeSpan.FromSeconds(1), stopping).ConfigureAwait(false); }
				catch (OperationCanceledException) { return; }
				try
				{
					uint appId = RunningAppId();
					if (appId == _livingLastApp) continue;
					_livingLastApp = appId;
					CheckQuick();
				}
				catch (Exception error) { _logger.Error("Living room: the game-change check failed this round.", error); }
			}
		});
	}

	// Inside CheckQuick's lock: the running game's display mode, sound output and volume (LivingRoomPolicy). Answers the
	// state as saved.
	private QuickSettingsState CheckLivingLocked(QuickSettingsState state, uint appId, bool reapply)
	{
		if (!LivingRoomPolicy.NeedsLook(state, appId, reapply)) return state;
		LivingObserved now = LivingWindows.Observe();
		(LivingActions actions, LivingApplied? applied) = LivingRoomPolicy.Step(state, appId, now, reapply, DateTimeOffset.Now);
		if (actions.Any)
		{
			string why = applied is { } record && record.AppId == appId && appId != 0 ? (reapply ? "again after waking for " : "for ") + (QuickGameName(appId) ?? appId.ToString(CultureInfo.InvariantCulture)) : "back after the game";
			_logger.Info($"Living room: settings {why}: {string.Join("; ", LivingWindows.Apply(actions))}.");
		}
		if (applied != state.Living)
		{
			state = state with { Living = applied };
			SaveQuick(state);
		}
		return state;
	}

	// A profile changed for the game running now: what the old profile changed is put back first (only what still holds
	// Core's value), so the next step applies the new one with the right "before".
	private void RearmRunningGame(uint appId)
	{
		lock (_quickCheckSync)
		{
			QuickSettingsState state;
			lock (_quickSync) state = _quick;
			if (state.Living is { } living && living.AppId == appId)
			{
				(LivingActions actions, LivingApplied? left) = LivingRoomPolicy.Step(state, 0, LivingWindows.Observe(), false, DateTimeOffset.Now);
				if (actions.Any) _logger.Info($"Living room: the profile changed during the game; put back first: {string.Join("; ", LivingWindows.Apply(actions))}.");
				state = state with { Living = left };
			}
			if (state.Applied is { Released: false } hdr && hdr.AppId == appId)
			{
				(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
				(bool? set, QuickHdrApplied? left) = QuickHdrPolicy.Step(state, 0, supported, on);
				if (set is bool value) _logger.Info($"Living room: HDR {(value ? "on" : "off")} while the profile changes: {(WindowsDisplays.SetPrimaryHdr(value) ? "done" : "Windows refused")}.");
				state = state with { Applied = left };
			}
			SaveQuick(state);
		}
		CheckQuick();
	}

	private bool TakeLivingReapply(uint appId)
	{
		if (!_livingReapply || appId == 0) return false;
		_livingReapply = false;
		return true;
	}

	private object GameSettingsView(uint appId)
	{
		(bool supported, bool on) = WindowsDisplays.PrimaryHdr();
		uint running = RunningAppId();
		if (appId == 0) appId = running;
		QuickSettingsState state;
		lock (_quickSync) state = _quick;
		return QuickSettingsPolicy.View(supported, on, state, appId, QuickGameName(appId), LivingWindows.Options(), running: appId != 0 && appId == running);
	}

	// ---------- sleep with a game running ----------

	// Windows is going to sleep (any way: Core's Sleep, Steam's, Home Assistant's): the running game is noted.
	private void NoteSleepWithGame()
	{
		uint appId = RunningAppId();
		QuickSettingsState state;
		lock (_quickSync) state = _quick;
		LivingSleep? note = LivingSleepPolicy.Note(state.Sleep, appId, appId == 0 ? null : QuickGameName(appId), DateTimeOffset.Now);
		if (note == state.Sleep) return;
		SaveQuick(state with { Sleep = note });
		if (note is not null) _logger.Info($"Living room: going to sleep with {note.Name ?? note.AppId.ToString(CultureInfo.InvariantCulture)} running; it comes back to the front on wake.");
	}

	private void ClearSleepNote()
	{
		QuickSettingsState state;
		lock (_quickSync) state = _quick;
		if (state.Sleep is not null) SaveQuick(state with { Sleep = null });
	}

	// The game's processes Core watched since its launch (GameExit's session), and whether one is still alive; null when
	// Core did not watch this game.
	private (bool? Alive, IReadOnlyCollection<int> Pids) GameProcesses(uint appId)
	{
		List<TrackedProcess>? tree;
		lock (_emuSync) tree = _session is { } session && (session.AppId == appId || session.AppId == 0) ? session.Tree.ToList() : null;
		if (tree is null || tree.Count == 0) return (null, Array.Empty<int>());
		var processes = ProcessSnapshot.Read().Select(item => item.Process).ToList();
		var alive = tree.Where(member => processes.Any(process => process.Pid == member.Pid && process.Started == member.Started)).Select(member => member.Pid).ToList();
		return (alive.Count > 0, alive);
	}

	// After a wake in Gaming Mode: once the TV is on (the TV wake), the game Core slept with comes back to the front with its
	// settings set again, and "Welcome back"; a game that did not survive the sleep: Home, and one sentence that says so.
	private void OnResumeLiving(Task tvReady)
	{
		LivingSleep? sleep;
		lock (_quickSync) sleep = _quick.Sleep;
		if (sleep is null) return;
		// 3.5.7: the resume to the game in front, and any Windows UI seen meanwhile (LivingTimings.cs).
		var timing = new LivingTimingRecorder.WakeWatch(_logger);
		_ = Task.Run(async () =>
		{
			try
			{
				try { await tvReady.WaitAsync(TimeSpan.FromSeconds(35)).ConfigureAwait(false); } catch { /* No TV wake or it timed out: go on. */ }
				for (int look = 0; look < LivingSleepPolicy.Looks; look++)
				{
					await Task.Delay(look == 0 ? TimeSpan.FromSeconds(2) : LivingSleepPolicy.LookEvery).ConfigureAwait(false);
					uint running = RunningAppId();
					(bool? alive, IReadOnlyCollection<int> pids) = GameProcesses(sleep.AppId);
					DateTimeOffset now = DateTimeOffset.Now;
					LivingWake wake = LivingSleepPolicy.Decide(sleep, running, alive, now, look);
					if (wake == LivingWake.Wait) continue;
					ClearSleepNote();
					string name = sleep.Name ?? QuickGameName(sleep.AppId) ?? "";
					if (wake == LivingWake.BringBack)
					{
						_livingReapply = true;
						CheckQuick();
						nint window = LivingWindows.GameWindow(pids);
						bool front = window != 0 && (LivingWindows.Foreground() == window || LivingWindows.BringToFront(window));
						timing.Finish(window == 0 ? "game-no-window" : front ? "game-front" : "game-not-front", front);
						_logger.Info($"Living room: woke with {name} still running; settings set again; the game {(window == 0 ? "has no window Core can find (left as it is)" : front ? "is in front" : "could not be brought to the front")}.");
						QueueLivingToast(LivingSleepPolicy.ToastId(wake, now), CoreText.Get(Language(), "living.welcomeBack"));
					}
					else if (wake == LivingWake.GameClosed)
					{
						_logger.Info($"Living room: woke; {name} did not survive the sleep (its process is gone). Home, with a toast.");
						timing.Finish("game-closed", false);
						QueueLivingToast(LivingSleepPolicy.ToastId(wake, now), CoreText.Format(Language(), "living.gameClosed", name.Length > 0 ? name : CoreText.Get(Language(), "living.theGame")));
					}
					return;
				}
			}
			catch (Exception error) { _logger.Error("Living room: the wake back into the game failed; Big Picture is left as it is.", error); timing.Finish("failed", false); }
		});
	}

	private void QueueLivingToast(string id, string body)
	{
		lock (_batchSync) _pendingToast = (id, body, false, DateTimeOffset.Now + TimeSpan.FromMinutes(3));
	}

	// ---------- endpoints ----------

	private void MapLivingRoom(WebApplication app)
	{
		app.MapGet("/core/game/settings", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string text = context.Request.Query["appId"].ToString();
			uint appId = 0;
			if (text.Length > 0 && !QuickSettingsPolicy.ValidAppId(text, out appId)) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			return Results.Json(GameSettingsView(appId));
		}));
		app.MapPost("/core/game/settings", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(QuickGameRequest? request, string? error) = QuickSettingsPolicy.ParseGame(await ReadSmallBody(context).ConfigureAwait(false));
			if (request is null) return Results.Json(new { ok = false, result = error ?? "bad-request" }, statusCode: 400);
			QuickSettingsState state;
			lock (_quickSync) state = _quick;
			SaveQuick(QuickSettingsPolicy.Update(state, request, QuickGameName(request.AppId)));
			if (request.AppId == RunningAppId()) RearmRunningGame(request.AppId);
			return Results.Json(GameSettingsView(request.AppId));
		}));
		app.MapPost("/core/sleep/game", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			Dictionary<string, string?>? body = await ReadSmallBody(context).ConfigureAwait(false);
			if (body is null || !body.TryGetValue("appId", out string? text) || !QuickSettingsPolicy.ValidAppId(text, out uint appId))
				return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			if (appId != RunningAppId()) return Results.Json(new { ok = false, result = "no-game" }, statusCode: 409);
			NoteSleepWithGame();
			// Answered first: the plugin hears "ok" before Windows sleeps.
			_ = Task.Run(async () =>
			{
				await Task.Delay(700).ConfigureAwait(false);
				if (Batch2Probes.Sleep()) return;
				_logger.Info("Living room: Windows did not go to sleep (SetSuspendState refused); the game keeps running.");
				ClearSleepNote();
			});
			return Results.Json(new { ok = true, result = "sleeping" });
		}));
		// 3.5.7: the living-room timings (cold boot, mid-game wake), for the UI Tour's "living" line.
		app.MapGet("/core/living/timings", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string? path = LivingTimingRecorder.FilePath();
			string? text = null;
			try { if (path is not null && System.IO.File.Exists(path)) text = System.IO.File.ReadAllText(path); } catch (System.IO.IOException) { }
			return Results.Json(new { records = LivingTimingPolicy.Parse(text) }, new System.Text.Json.JsonSerializerOptions { PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase, DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull });
		}));
		app.MapGet("/core/boot", (Func<HttpContext, IResult>)(context =>
			Local(context) ? Results.Json(BootAnswer()) : Results.StatusCode(403)));
		app.MapPost("/core/boot", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			string on = context.Request.Query["on"].ToString();
			if (on is not ("1" or "0") || context.Request.Query["confirm"].ToString() != "1") return Results.Json(new { ok = false, result = "confirm" }, statusCode: 400);
			ApiResult result = _manager.SetBootIntoCore(on == "1", LivingWindows.WinlogonShell());
			_logger.Info($"Boot into Core {(on == "1" ? "on" : "off")} from Settings > Core: {result.Message}");
			return Results.Json(new { ok = result.Ok, view = BootAnswer() });
		}));
	}

	private object BootAnswer()
	{
		BootView view = BootIntoCorePolicy.View(_store.LoadConfig().DefaultMode == ModeKind.Gaming, LivingWindows.WinlogonShell());
		return new { on = view.On, route = view.Route };
	}
}
