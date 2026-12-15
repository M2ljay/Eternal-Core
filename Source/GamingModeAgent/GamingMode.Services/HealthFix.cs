using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace GamingMode.Services;

// Eternal Core 3.4.8 (QUEUE-3.4.8 item 70, docs/eternal/CORE-HEALTH.md "Every red row has a fix"): what to do about a row
// that needs attention. Written on the row itself (row.fix, never data.fix: emulator rows use data.fix for their own
// action id) in GET /health/report as
//   "fix": { "action": "<id>", "label": "<button label>", "step": null, "key": "<row>.<state>" }   a fix Core runs
//   "fix": { "action": null, "label": null, "step": "<one plain line>", "key": "<row>.<state>" }   a step to take
// - action: an id Quick Access sends to POST /health/action (core_health_action), so the fix runs from the TV. Ids
//   starting "tv:" are Quick Access's own (the on-screen keyboard for the server address, Dashboard > Settings).
// - label / step are English; key names the suggestion for translations (the plugin's 12 languages).
// Every attention row Core makes has an entry here (CoreHealth.Tests checks the list against the rows' producers);
// a row without one gets the generic line, never nothing. Pure.
internal sealed record HealthFix(string? Action, string Key, string Text)
{
	public string? Label => Action is null ? null : Text;
	public string? Step => Action is null ? Text : null;
}

internal static class HealthFixPolicy
{
	private static readonly Regex ActionId = new("^[a-z0-9-]{1,40}$", RegexOptions.CultureInvariant);

	// Button labels for the actions rows carry in data.fix.
	private static string? Label(string action) => action switch
	{
		"display-restore" => "Restore display settings",
		"sound-restore" => "Switch sound back",
		"bitlocker-suspend" => "Suspend BitLocker for the update",
		"prompts-off" => "Turn Windows' prompts off",
		"wake-check-now" => "Check again now",
		ControllerWakePolicy.ArmAction => "Let controllers wake the PC",
		PcClockPolicy.SyncAction => "Sync now",
		"game-exit-now" => "Close the game now",
		"paddles-setup" => "Set up the back paddles",
		ForkPresencePolicy.RestartAction => "Restart plugins",
		GauntletContainmentPolicy.UpdateAction => "Update plugin support",
		_ when action.StartsWith(PluginTidyPolicy.ActionPrefix, StringComparison.Ordinal) => "Put the extra plugin folders away",
		_ when action.StartsWith(ArmoryCleanupPolicy.ActionPrefix, StringComparison.Ordinal) => "Put the old Artworks plugin away",
		_ when action.StartsWith(ForkRenameCleanupPolicy.ActionPrefix, StringComparison.Ordinal) => "Put the old folders away",
		_ when action.StartsWith(MetadataRetirePolicy.ActionPrefix, StringComparison.Ordinal) => "Put Core Metadata away",
		_ when action.StartsWith(StoreShortcutCleanupPolicy.ActionPrefix, StringComparison.Ordinal) => "Remove the old store shortcuts",
		_ when action.StartsWith(ForkPresencePolicy.ActionPrefix, StringComparison.Ordinal) => "Bring the plugin back",
		_ when action.StartsWith("emu-fix-", StringComparison.Ordinal) => "Fix the emulator's settings",
		_ when action.StartsWith("emu-hotkeys-", StringComparison.Ordinal) => "Put the hotkeys back",
		_ => null,
	};

	// The plain step per row and state (rows without an action of their own).
	private static readonly Dictionary<string, string> Steps = new(StringComparer.Ordinal)
	{
		["server-backup.unreachable"] = "Check that the home server is on and connected; Health looks again by itself.",
		["server-backup.missing"] = "Run the home server's nightly backup once; it writes the status Health reads.",
		["server-backup.unreadable"] = "Run the home server's nightly backup once to rewrite its status file.",
		["server-backup.stale"] = "The home server hasn't reported for a day and a half: check that it is on and its backup still runs.",
		["server-backup.partial"] = "Some of last night's backup didn't copy: run the home server's backup again.",
		["server-backup.failed"] = "Last night's backup failed: check the home server's backup drive, then run the backup again.",
		["restore-check.failed"] = "Run the restore check on the home server again and look at what it couldn't read back.",
		["restore-check.overdue"] = "Run the restore check on the home server (once a month keeps backups trustworthy).",
		["server-drive.warning"] = "The home server's drive reports wear: plan to replace it, the backup still has your files.",
		["server-drive.unhealthy"] = "Replace the home server's drive soon; your files are in the backup.",
		["romm.unreachable"] = "Start RomM on the home server (its container may have stopped).",
		["update-night.waiting"] = "Choose Restart tonight on the Update night card in Core Dashboard > Settings > Power.",
		["steam-update.postponed"] = "Core holds Steam's update until it is safe and tries again by itself; if it stays, update Steam from Core Dashboard > Updates.",
		// 3.4.11 (3.4.10 tour 66): "tv.not-paired" is an action now (Pair the TV, from the TV: Actions below).
		["tv.unreachable"] = "Turn the TV on and check it is on the same network.",
		["microphone.partial"] = "Mute or unmute all microphones together with Mute microphone in Quick Access > Core.",
		["pc-disk.low"] = "Free some space on the Windows drive: uninstall a game you have finished.",
		// Mark IV safety net (docs/eternal/SAFETY-NET.md).
		["core-safety.check-failed"] = "Run Core check again from Core Dashboard > System; if it fails again, go back to the previous Core from Core Dashboard > Updates.",
		["core-safety.backup-damaged"] = "Core makes a new copy of your settings before the next update; until then, avoid going back with settings.",
		["save-backup.failed"] = "The save backup before update night failed: check that Ludusavi can reach its backup folder.",
		["game-exit.did-not-exit"] = "Part of the last game kept running: restart the PC if it still uses the controller or sound.",
		["steam-sign-in.signed-out"] = "Sign in to Steam with Remember me ticked.",
		["steam-sign-in.no-remember"] = "Sign out of Steam and sign in again with Remember me ticked.",
		["auto-sign-in.off"] = "Turn automatic sign-in back on with Quiet Windows on the PC.",
		["auto-sign-in.expires"] = "Turn automatic sign-in on again with Quiet Windows on the PC so it no longer runs out.",
		["auto-sign-in.passwordless"] = "Turn off Windows' passwordless-only sign-in so the PC can sign in by itself.",
		["bitlocker.suspended"] = "Restart the PC: BitLocker turns itself back on.",
		["bitlocker.firmware-no-guard"] = "On the PC, open Core > Gaming Mode > Quiet Windows and press Apply so Core can pause BitLocker for firmware updates.",
		["bitlocker.no-recovery-key"] = "Save BitLocker's recovery key to your Microsoft account.",
		["decky-plugins.errors"] = "Restart plugins; if a plugin keeps reporting errors, update it from Core Dashboard > Plugins.",
		["plugin-forks.broken"] = "Install the plugin again: its folder is incomplete, so it can't load.",
		["health-error.error"] = "Restart plugins; Health builds its list again.",
		// 3.4.10 (docs/eternal/CONTROLLER-WAKE.md): Windows offers wake for none of the connected controllers' USB devices.
		// 3.4.10 (docs/eternal/CLOCK.md): without Core's helper task, only Windows can set the clock.
		["pc-clock.off-permission"] = "Core needs its one-time permission to set the clock (see the Windows updates row); after that, Sync now fixes it from here.",
		["controller-wake.bios"] = "Turn on USB wake in the PC's BIOS (Resume by USB device or USB wake from S3) and turn off ErP; Core arms the receiver after that.",
	};

	// Rows whose fix is an action Core runs but that do not carry it in data.fix.
	private static readonly Dictionary<string, string> Actions = new(StringComparer.Ordinal)
	{
		["decky-plugins.not-loaded"] = ForkPresencePolicy.RestartAction,
		["plugin-failures.found"] = ForkPresencePolicy.RestartAction,
		["wake-check.network-down"] = "wake-check-now",
		["wake-check.problem"] = "wake-check-now",
		["health-error.error"] = ForkPresencePolicy.RestartAction,
		["controller-wake.not-armed"] = ControllerWakePolicy.ArmAction,
		["controller-wake.failed"] = ControllerWakePolicy.ArmAction,
		["pc-clock.off"] = PcClockPolicy.SyncAction,
		["pc-clock.sync-failed"] = PcClockPolicy.SyncAction,
		// 3.4.11 (3.4.10 tour 66: a step that sent the user to the PC broke the rule that nothing needs the desktop): the plugin pairs
		// the TV itself (POST /tv/find, /tv/pair-here; MarkIIIHost.TvPairing.cs) and the TV shows its own accept prompt.
		["tv.not-paired"] = TvPairAction,
		// 3.5.7 (GauntletContainment.cs): after failed starts. The "tv:" ones run in Quick Access (Gauntlet's routes).
		["plugin-containment.stand-down"] = GauntletContainmentPolicy.UpdateAction,
		["plugin-containment.safe"] = GauntletContainmentPolicy.ResetAction,
		["plugin-containment.skipped"] = GauntletContainmentPolicy.RetryPrefix + "0",
	};
	internal const string TvPairAction = "tv:pair";

	internal const string GenericKey = "generic";
	internal const string GenericText = "Open this row for what Core found; it checks again by itself.";

	internal static IReadOnlyCollection<string> KnownKeys => Steps.Keys.Concat(Actions.Keys).Distinct().ToList();

	// Null for a row that does not need attention.
	internal static HealthFix? For(HealthRow row)
	{
		if (row.Level != HealthLevel.Attention) return null;
		string key = row.Id + "." + row.State;
		string? action = row.Data.TryGetValue("fix", out object? value) && value is string own && ActionId.IsMatch(own) ? own : null;
		if (action is null && Actions.TryGetValue(key, out string? mapped)) action = mapped;
		if (action is not null)
		{
			string? label = action == TvPairAction ? "Pair the TV" : action == GauntletContainmentPolicy.ResetAction ? "Load them again"
				: action.StartsWith(GauntletContainmentPolicy.RetryPrefix, StringComparison.Ordinal) ? "Try the plugin again"
				: action.StartsWith("tv:", StringComparison.Ordinal) ? "Set the server address" : Label(action);
			if (label is not null) return new HealthFix(action, key, label);
		}
		if (Steps.TryGetValue(key, out string? step)) return new HealthFix(null, key, step);
		return new HealthFix(null, GenericKey, GenericText);
	}
}
