using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Playhub.Shared;

namespace GamingMode.Services;

// Eternal Core 3.4.5 (docs/eternal/CORE-HEALTH.md, "Renamed plugins"): Core puts the old folders of renamed plugins away
// itself, from the TV. 3.4.2 moved them only from the Health button and left a folder in place while Decky had its plugin
// loaded, and Windows can refuse to rename a folder a running plugin still holds: The Collector then appeared twice in
// Quick Access (romm-dock beside eternal-collector). Now the move happens while Decky is stopped:
// - automatically, right before Core starts Decky (entering Gaming Mode, Restart plugins: ModeManager.BeforeDeckyStart);
// - from the Health row's one button: the agent answers at once, then restarts Core's plugins, putting the folders away
//   while Decky is down. Never during a game.
// The same safety as before (PluginRetirement.cs): only a fork's own old copy, only once the new folder's copy-only
// migration says "done", a rename to homebrew\plugins-removed (nothing deleted), settings, data and logs never touched,
// and the user's protected forks' current folders never moved.
// 3.4.5 (fold-in): the same row and the same moves cover the plugins Core folded in (Playhub Notifications, Launch
// Curtain) once Core's carry-over marker says done or none, and Assemble's old Discord / playhub-discord folders
// (PluginRetirement.cs, FoldedPluginRetirement). After the restart Core's built-in versions take over at once
// (src/coreFoldRuntime.ts re-checks Decky's plugin list every few seconds).
internal sealed partial class MarkIIIHost
{
	private readonly object _renameSync = new();
	private int _renameBusy;
	private (string Result, DateTimeOffset At)? _renameAttempt;

	// ModeManager.BeforeDeckyStart: Decky is not running. Moves every ready old folder; logs and remembers the outcome.
	private void PutAwayRenamedPlugins(string why)
	{
		string homebrew = DeckyHomebrewFolder();
		IReadOnlyList<RetireItem> plan = ForkRenameCleanupPolicy.Plan(homebrew, PluginForkProtection.Forks);
		if (!plan.Any(item => item.Ready)) return;
		RetireRun run = ForkRenameCleanupPolicy.Run(homebrew, ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan), PluginForkProtection.Forks, DateTimeOffset.Now, loaded: null);
		_logger.Info($"Renamed plugins ({why}, Decky stopped): {run.Result}; moved {(run.Moved.Count == 0 ? "nothing" : string.Join(", ", run.Moved))}"
			+ (run.Backups.Count == 0 ? "" : $" to {string.Join(", ", run.Backups)}")
			+ (run.Failed.Count == 0 ? "." : $"; could not move {string.Join(", ", run.Failed)} (a file in it is still open)."));
		lock (_renameSync) _renameAttempt = (run.Result, DateTimeOffset.Now);
	}

	// The Health row's button (POST /health/action?id=fork-renames-<token>). Answers before anything stops: restarting
	// Decky ends the request that asked for it (Quick Access talks to the agent through Core's plugin).
	private (bool Ok, string Result) StartRenamedPluginsFix(string id)
	{
		if (!ForkRenameCleanupPolicy.IsAction(id)) return (false, "unknown-action");
		IReadOnlyList<RetireItem> plan = ForkRenameCleanupPolicy.Plan(DeckyHomebrewFolder(), PluginForkProtection.Forks);
		if (!plan.Any(item => item.Ready)) return (false, "nothing-to-move");
		if (ForkRenameCleanupPolicy.ActionPrefix + ForkRenameCleanupPolicy.Token(plan) != id) return (false, "changed");
		if (GameRunning()) return (false, "not-while-playing");
		if (Interlocked.CompareExchange(ref _renameBusy, 1, 0) != 0) return (true, "restarting");
		_logger.Info("Renamed plugins: put away from the TV; Core's plugins restart in a moment.");
		_ = Task.Run(async () =>
		{
			try
			{
				await Task.Delay(TimeSpan.FromMilliseconds(1500)).ConfigureAwait(false);
				if (GameRunning()) { _logger.Info("Renamed plugins: a game started; nothing moved, plugins not restarted."); return; }
				await _manager.RestartDeckyAsync().ConfigureAwait(false);
			}
			catch (Exception error) { _logger.Error("Renamed plugins: the restart of Core's plugins failed.", error); lock (_renameSync) _renameAttempt = ("failed", DateTimeOffset.Now); }
			finally { Interlocked.Exchange(ref _renameBusy, 0); }
		});
		return (true, "restarting");
	}

	// 3.4.8 (ForkPresence.cs): Health's "Restart plugins" (plugins-restart) and "Bring the plugin back"
	// (forks-restore-<token>). Both answer first and restart Core's plugins a moment later (restarting Decky ends the
	// request that asked for it); never during a game. The restore moves the newest whole copy back from
	// homebrew\plugins-removed first, only into a free folder.
	private (bool Ok, string Result) StartForkFix(string id)
	{
		bool restore = ForkPresencePolicy.IsAction(id);
		if (!restore && id != ForkPresencePolicy.RestartAction) return (false, "unknown-action");
		if (GameRunning()) return (false, "not-while-playing");
		if (restore)
		{
			(GauntletFailuresRead _, IReadOnlyList<GauntletFailure> failures) = GauntletFailuresPolicy.Read(GauntletFailuresPolicy.DefaultPath());
			RetireRun run = ForkPresencePolicy.Restore(DeckyHomebrewFolder(), id, PluginForkProtection.Forks, failures);
			_logger.Info($"Your plugins: bring back from plugins-removed: {run.Result}; restored {(run.Moved.Count == 0 ? "nothing" : string.Join(", ", run.Moved))}"
				+ (run.Failed.Count == 0 ? "." : $"; could not restore {string.Join(", ", run.Failed)} (the folder is taken or in use)."));
			if (run.Moved.Count == 0) return (false, run.Result);
		}
		if (Interlocked.CompareExchange(ref _renameBusy, 1, 0) != 0) return (true, "restarting");
		_logger.Info($"Your plugins: Core's plugins restart from the TV ({(restore ? "a plugin was brought back" : "Restart plugins")}).");
		_ = Task.Run(async () =>
		{
			try
			{
				await Task.Delay(TimeSpan.FromMilliseconds(1500)).ConfigureAwait(false);
				if (GameRunning()) { _logger.Info("Your plugins: a game started; plugins not restarted."); return; }
				await _manager.RestartDeckyAsync().ConfigureAwait(false);
			}
			catch (Exception error) { _logger.Error("Your plugins: the restart of Core's plugins failed.", error); }
			finally { Interlocked.Exchange(ref _renameBusy, 0); }
		});
		return (true, "restarting");
	}

	// The fork-renames row with the last attempt's outcome (shown when it did not move everything).
	private HealthRow? RenamesRowWithAttempt(HealthRow? row)
	{
		if (row is null) return null;
		(string Result, DateTimeOffset At)? attempt;
		lock (_renameSync) attempt = _renameAttempt;
		return attempt is { } last && last.Result != "moved" ? ForkRenameCleanupPolicy.WithAttempt(row, last.Result, last.At) : row;
	}
}
