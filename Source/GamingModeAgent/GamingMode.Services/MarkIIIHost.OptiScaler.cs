using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GamingMode.Models;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace GamingMode.Services;

// Eternal Core 3.5.4, Core game settings (docs/eternal/GAME-SETTINGS.md, "OptiScaler"; rules in OptiScaler.cs, file work in
// OptiScaler.Files.cs, Windows calls in OptiScaler.Windows.cs). Local only, like every agent endpoint:
//   GET  /core/game/optiscaler?appId=        state for that Steam game: installed (version, proxy), refused (anti-cheat),
//                                             the newest release GitHub has (looked up in the background at most every 6
//                                             hours; a page view never waits for GitHub), the INI rows
//   POST /core/game/optiscaler               {appId, action: install|update|restore|check, confirm?}: install needs
//                                             confirm=1 every time (the page warns first); answered at once with busy,
//                                             the work runs in the background and the page reads the state again
//   POST /core/game/optiscaler/option        {appId, id, value}: one INI row (OptiScalerPolicy.Edits)
// Install, update and restore are refused while the game runs (its DLLs are loaded), and install and update always
// refuse a game with kernel anti-cheat (OptiScalerPolicy.AntiCheat), whatever is confirmed.
internal sealed partial class MarkIIIHost
{
	private readonly object _optiSync = new();
	private readonly HashSet<uint> _optiBusy = new();
	private readonly Dictionary<uint, string> _optiLast = new();
	private (OptiRelease? Release, DateTimeOffset At) _optiLatest;
	private DateTimeOffset _optiMissedAt = DateTimeOffset.MinValue;
	private bool _optiLooking;
	private static readonly TimeSpan OptiLatestEvery = TimeSpan.FromHours(6);
	// A lookup that failed (no network yet, GitHub down) is tried again after 20 minutes, never on every page view.
	private static readonly TimeSpan OptiMissedEvery = TimeSpan.FromMinutes(20);

	private AntiCheatSettings OptiAntiCheatSettings()
	{
		GamingSettings gaming = _store.LoadConfig().Gaming;
		return new AntiCheatSettings(gaming.AntiCheatSafeModeEnabled, gaming.AntiCheatTreatEveryGameAsProtected,
			(gaming.AntiCheatProtectedExecutables ?? new List<string>()).ToArray(), gaming.AntiCheatPausedFeatures?.ToArray());
	}

	// The game's folder, the folder of its executable, and the anti-cheat verdict.
	private (string? Folder, string? ExeFolder, string? Exe, AntiCheatVerdict AntiCheat) OptiGame(uint appId)
	{
		string? folder = OptiScalerWindows.InstallFolder(appId, SteamRoot());
		if (folder is null) return (null, null, null, AntiCheatVerdict.None);
		string? relative = OptiScalerPolicy.ChooseExe(OptiScalerWindows.Executables(folder));
		string? exe = relative is null ? null : Path.Combine(folder, relative);
		string exeFolder = exe is null ? folder : Path.GetDirectoryName(exe)!;
		AntiCheatVerdict verdict = OptiScalerPolicy.AntiCheat(OptiAntiCheatSettings(), folder, exe, OptiScalerWindows.ListFolder, OptiScalerWindows.ListSubfolders);
		return (folder, exeFolder, exe, verdict);
	}

	private async Task<OptiRelease?> OptiLatestAsync(bool force, CancellationToken cancellation)
	{
		lock (_optiSync)
			if (!force && _optiLatest.Release is not null && DateTimeOffset.Now - _optiLatest.At < OptiLatestEvery) return _optiLatest.Release;
		OptiRelease? release = await OptiScalerWindows.LatestAsync(cancellation).ConfigureAwait(false);
		lock (_optiSync)
		{
			if (release is not null) _optiLatest = (release, DateTimeOffset.Now);
			else _optiMissedAt = DateTimeOffset.Now;
			return release ?? _optiLatest.Release;
		}
	}

	// What a page view uses: the release known now, never waiting for GitHub. A stale or missing one is looked up in the
	// background (at most one lookup at a time; a miss waits OptiMissedEvery), and the page's next read shows it.
	private OptiRelease? OptiLatestCached()
	{
		lock (_optiSync)
		{
			DateTimeOffset now = DateTimeOffset.Now;
			bool stale = _optiLatest.Release is null || now - _optiLatest.At >= OptiLatestEvery;
			if (stale && !_optiLooking && now - _optiMissedAt >= OptiMissedEvery)
			{
				_optiLooking = true;
				_ = Task.Run(async () =>
				{
					try { await OptiLatestAsync(force: true, CancellationToken.None).ConfigureAwait(false); }
					catch (Exception error) { _logger.Error("OptiScaler: the release lookup failed.", error); }
					finally { lock (_optiSync) _optiLooking = false; }
				});
			}
			return _optiLatest.Release;
		}
	}

	private object OptiView(uint appId, OptiRelease? latest)
	{
		(string? folder, _, _, AntiCheatVerdict antiCheat) = OptiGame(appId);
		OptiInstall? install = OptiScalerWindows.LoadInstall(appId);
		bool busy;
		string? last;
		lock (_optiSync) { busy = _optiBusy.Contains(appId); last = _optiLast.TryGetValue(appId, out string? value) ? value : null; }
		(string? name, string? device) = OptiScalerWindows.Adapter();
		string? latestVersion = latest is not null && OptiScalerSource.PickAsset(latest) is not null ? OptiScalerSource.Version(latest.Tag) : null;
		return OptiScalerPolicy.View(appId, folder is not null, RunningAppId() == appId, busy, install, antiCheat, latestVersion,
			install is null ? null : OptiScalerFiles.ReadOptions(install), OptiScalerPolicy.IsRdna4(name, device), last);
	}

	private void OptiRun(uint appId, string action)
	{
		lock (_optiSync)
		{
			if (!_optiBusy.Add(appId)) return;
			_optiLast.Remove(appId);
		}
		_ = Task.Run(async () =>
		{
			string result;
			try { result = await OptiWorkAsync(appId, action).ConfigureAwait(false); }
			catch (Exception error) { _logger.Error($"OptiScaler: {action} for app {appId} failed.", error); result = "failed"; }
			lock (_optiSync) { _optiBusy.Remove(appId); _optiLast[appId] = action + ":" + result; }
		});
	}

	private async Task<string> OptiWorkAsync(uint appId, string action)
	{
		string game = QuickGameName(appId) ?? appId.ToString(CultureInfo.InvariantCulture);
		(string? folder, string? exeFolder, string? exe, AntiCheatVerdict antiCheat) = OptiGame(appId);
		if (folder is null || exeFolder is null) return "not-found";
		OptiInstall? current = OptiScalerWindows.LoadInstall(appId);
		Action<string> log = _logger.Info;
		if (action == "restore" && current is not null)
		{
			(bool ok, IReadOnlyList<string> kept) = OptiScalerFiles.Restore(current, log);
			if (ok) OptiScalerWindows.ForgetInstall(appId);
			_logger.Info($"OptiScaler: restored {game}'s original files{(kept.Count > 0 ? "; left as changed since Core installed them: " + string.Join(", ", kept) : "")}.");
			return ok ? (kept.Count > 0 ? "restored-kept" : "restored") : "restore-failed";
		}
		// Install or update: the gate is checked again here, just before any file moves.
		if (antiCheat.Protected) { _logger.Info($"OptiScaler: refused for {game}: {antiCheat.Reason}."); return "anti-cheat"; }
		if (RunningAppId() == appId) return "close-the-game";
		OptiRelease? release = await OptiLatestAsync(force: true, CancellationToken.None).ConfigureAwait(false);
		if (release is null || OptiScalerSource.Version(release.Tag) is not { } version) return "release-unavailable";
		if (action == "update" && current is not null && !OptiScalerSource.Newer(version, current.Version)) return "current";
		(string? extracted, OptiVerdict verdict, string sha) = await OptiScalerWindows.EnsureCachedAsync(release, version, _logger, CancellationToken.None).ConfigureAwait(false);
		if (extracted is null) return verdict.Refused ?? "download-failed";
		IReadOnlyDictionary<string, string>? carried = null;
		if (current is not null)
		{
			// An update is a restore of the old copy, then a fresh install with the same choices in its INI.
			(bool ok, IReadOnlyList<string> kept) = OptiScalerFiles.Restore(current, log);
			if (!ok) return "restore-failed";
			OptiScalerWindows.ForgetInstall(appId);
			carried = current.Options;
			if (kept.Count > 0) _logger.Info($"OptiScaler: before the update, left as changed since Core installed them: {string.Join(", ", kept)}.");
		}
		(OptiInstall? install, string result) = OptiScalerFiles.Install(appId, folder, exeFolder, extracted, version, OptiScalerSource.PickAsset(release)!.Name, sha, verdict.How,
			OptiScalerWindows.Backups, DateTimeOffset.Now, carried, log);
		if (install is null) { _logger.Info($"OptiScaler: {action} for {game} did not complete ({result}); the game's folder is as it was."); return result; }
		OptiScalerWindows.SaveInstall(install);
		_logger.Info($"OptiScaler {version} {(current is null ? "installed in" : "updated for")} {game} as {install.Proxy} next to {Path.GetFileName(exe ?? folder)} ({install.Files.Count} files; {install.Files.Count(file => file.Backup is not null)} originals backed up; verified {verdict.How}).");
		return current is null ? "installed" : "updated";
	}

	private void MapOptiScaler(WebApplication app)
	{
		app.MapGet("/core/game/optiscaler", (Func<HttpContext, IResult>)(context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			if (!QuickSettingsPolicy.ValidAppId(context.Request.Query["appId"].ToString(), out uint appId)) return Results.Json(new { ok = false, result = "bad-request" }, statusCode: 400);
			return Results.Json(OptiView(appId, OptiLatestCached()));
		}));
		app.MapPost("/core/game/optiscaler", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(uint appId, string action, bool confirmed, string? error) = OptiScalerPolicy.ParseAction(await ReadSmallBody(context).ConfigureAwait(false));
			if (error is not null) return Results.Json(new { ok = false, result = error }, statusCode: 400);
			OptiRelease? latest = action == "check" ? await OptiLatestAsync(force: true, context.RequestAborted).ConfigureAwait(false) : OptiLatestCached();
			if (action == "check") return Results.Json(new { ok = true, result = "checked", view = OptiView(appId, latest) });
			OptiInstall? install = OptiScalerWindows.LoadInstall(appId);
			AntiCheatVerdict antiCheat = action == "restore" ? AntiCheatVerdict.None : OptiGame(appId).AntiCheat;
			string? latestVersion = latest is null ? null : OptiScalerSource.Version(latest.Tag);
			string? refused = OptiScalerPolicy.Refuse(action, install is not null, RunningAppId() == appId, confirmed, antiCheat, latestVersion, install?.Version);
			if (refused is not null) return Results.Json(new { ok = false, result = refused, view = OptiView(appId, latest) }, statusCode: 409);
			OptiRun(appId, action);
			return Results.Json(new { ok = true, result = "busy", view = OptiView(appId, latest) });
		}));
		app.MapPost("/core/game/optiscaler/option", (Func<HttpContext, Task<IResult>>)(async context =>
		{
			if (!Local(context)) return Results.StatusCode(403);
			(uint appId, string id, string value, string? error) = OptiScalerPolicy.ParseOption(await ReadSmallBody(context).ConfigureAwait(false));
			if (error is not null) return Results.Json(new { ok = false, result = error }, statusCode: 400);
			OptiInstall? install = OptiScalerWindows.LoadInstall(appId);
			if (install is null) return Results.Json(new { ok = false, result = "not-installed" }, statusCode: 409);
			lock (_optiSync) if (_optiBusy.Contains(appId)) return Results.Json(new { ok = false, result = "busy" }, statusCode: 409);
			(OptiInstall? next, string? why) = OptiScalerFiles.SetOption(install, id, value, DateTimeOffset.Now, _logger.Info);
			if (next is null) return Results.Json(new { ok = false, result = why ?? "failed" }, statusCode: 409);
			OptiScalerWindows.SaveInstall(next);
			OptiRelease? latest;
			lock (_optiSync) latest = _optiLatest.Release;
			return Results.Json(new { ok = true, result = "saved", view = OptiView(appId, latest) });
		}));
	}
}
