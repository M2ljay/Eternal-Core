using System;
using System.Collections.Generic;
using System.Linq;

namespace GamingMode.Services;

// Eternal Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md, MARK-V-PLAN.md milestone 5). The pure half, tested on Linux
// (Source/LivingRoom.Tests); the Windows calls are in LivingRoom.Windows.cs and the wiring in MarkIIIHost.LivingRoom.cs.
//
// 1. Settings per game (LivingRoomPolicy). A game's profile (QuickGameProfile, stored in %APPDATA%\GamingMode\
//    quick-settings.json, which the console backup copies) can ask for a display mode, a sound output and a volume. When
//    the game starts, each one that differs from what Windows has now is set and remembered with the value from before
//    (LivingApplied, kept on disk); when the game ends, or on the agent's next start after a crash, each is put back, but
//    only while it still holds what Core set: a value the user changed by hand during the game is left as the user left it.
//    HDR on or off is QuickHdrPolicy's (the same rules); the frame cap is quick settings' Radeon Chill profile (the plugin,
//    AMD's ADLX helper; nothing is injected into a game); the controller layout is Steam's own per-game choice.
// 2. Sleep with a game running (LivingSleepPolicy): the game the PC slept with, and what to do on wake.
// 3. Boot into Core (BootIntoCorePolicy): the startup setting's view and the change it makes, never the Windows shell.
internal sealed record LivingMode(int Width, int Height, int RefreshHz)
{
	internal bool Same(int width, int height, int refreshHz) => Width == width && Height == height && Math.Abs(RefreshHz - refreshHz) <= 1;
	internal bool Same(LivingMode? other) => other is not null && Same(other.Width, other.Height, other.RefreshHz);
	public override string ToString() => $"{Width}x{Height} at {RefreshHz} Hz";
}

internal sealed record LivingOutput(string Id, string? Name);

// What the panel may offer: the display's TV-first modes and Windows' sound outputs.
internal sealed record LivingOptions(IReadOnlyList<DisplayModeChoice> DisplayModes, IReadOnlyList<LivingOutput> Outputs)
{
	internal static readonly LivingOptions None = new(Array.Empty<DisplayModeChoice>(), Array.Empty<LivingOutput>());
}

// What a game's settings changed: for each, the value before and the value Core set (both null: not changed). Tries counts
// the agent ticks a put-back waited for a value it could not read yet (the display while the TV is off).
internal sealed record LivingApplied
{
	public uint AppId { get; init; }
	public DateTimeOffset At { get; init; }
	public LivingMode? DisplayBefore { get; init; }
	public LivingMode? DisplaySet { get; init; }
	public string? AudioBefore { get; init; }
	public string? AudioSet { get; init; }
	public string? VolumeDevice { get; init; }
	public int? VolumeBefore { get; init; }
	public int? VolumeSet { get; init; }
	public int Tries { get; init; }

	internal bool Pending => DisplaySet is not null || AudioSet is not null || VolumeSet is not null;
}

// What Windows has now. Display null: not readable (no display, the TV off); Outputs empty: Core Audio not readable.
internal sealed record LivingObserved(
	LivingMode? Display,
	IReadOnlyList<(int Width, int Height, int RefreshHz)> Modes,
	string? Audio,
	IReadOnlyList<string> Outputs,
	IReadOnlyDictionary<string, int> Volumes)
{
	internal IReadOnlyList<DisplayModeChoice> Offered => QuickDisplayPolicy.Offered(Modes);
	internal bool Lists(LivingMode mode) => Modes.Any(item => mode.Same(item.Width, item.Height, item.RefreshHz));
}

internal sealed record LivingVolume(string Device, int Level);

// One step's Windows calls, in this order: the volume put back (on the output the game used), the sound output, the volume
// set (it is the volume of that output), then the display mode.
internal sealed record LivingActions(LivingMode? Display, string? Audio, LivingVolume? Volume, LivingVolume? RestoreVolume = null)
{
	internal static readonly LivingActions Nothing = new(null, null, null);
	internal bool Any => Display is not null || Audio is not null || Volume is not null || RestoreVolume is not null;
}

internal static class LivingRoomPolicy
{
	// About five minutes of 5 s ticks: a value that cannot be read for that long is not put back (the record goes).
	internal const int MaxTries = 60;

	// Whether a profile asks anything of this step (HDR is QuickHdrPolicy's).
	internal static bool Wants(QuickGameProfile profile) => profile.Enabled && (profile.Display is not null || profile.AudioOutput is not null || profile.Volume is not null);

	internal static LivingApplied? Clean(LivingApplied? applied)
	{
		if (applied is null || applied.AppId == 0) return null;
		static LivingMode? Mode(LivingMode? mode) => mode is { Width: > 0 and <= 16384, Height: > 0 and <= 16384, RefreshHz: > 0 and <= 1000 } ? mode : null;
		static string? Endpoint(string? id) => QuickSettingsPolicy.ValidEndpoint(id) ? id : null;
		static int? Level(int? level) => level is >= 0 and <= 100 ? level : null;
		var clean = applied with
		{
			DisplayBefore = Mode(applied.DisplayBefore), DisplaySet = Mode(applied.DisplaySet),
			AudioBefore = Endpoint(applied.AudioBefore), AudioSet = Endpoint(applied.AudioSet),
			VolumeDevice = Endpoint(applied.VolumeDevice), VolumeBefore = Level(applied.VolumeBefore), VolumeSet = Level(applied.VolumeSet),
			Tries = Math.Clamp(applied.Tries, 0, MaxTries),
		};
		// A half record (a set value without the one before) cannot be put back: forget that part.
		if (clean.DisplaySet is null || clean.DisplayBefore is null) clean = clean with { DisplaySet = null, DisplayBefore = null };
		if (clean.AudioSet is null || clean.AudioBefore is null) clean = clean with { AudioSet = null, AudioBefore = null };
		if (clean.VolumeSet is null || clean.VolumeBefore is null || clean.VolumeDevice is null) clean = clean with { VolumeSet = null, VolumeBefore = null, VolumeDevice = null };
		return clean;
	}

	// The step the agent runs when the running game changes, every 5 s while something is applied, and once after a wake
	// (`reapply`). Answers what to set now and the record to keep.
	internal static (LivingActions Actions, LivingApplied? Applied) Step(QuickSettingsState state, uint runningAppId, LivingObserved now, bool reapply, DateTimeOffset at)
	{
		LivingApplied? applied = state.Living;
		LivingMode? display = null; string? audio = null; LivingVolume? volume = null, restoreVolume = null;

		// The game ended (or another started): put back what still holds Core's value.
		if (applied is not null && applied.AppId != runningAppId)
		{
			LivingApplied left = applied with { DisplaySet = null, DisplayBefore = null, AudioSet = null, AudioBefore = null, VolumeSet = null, VolumeBefore = null, VolumeDevice = null };
			if (applied.DisplaySet is { } displaySet && applied.DisplayBefore is { } displayBefore)
			{
				if (now.Display is null || now.Modes.Count == 0) left = left with { DisplaySet = displaySet, DisplayBefore = displayBefore };
				else if (displaySet.Same(now.Display) && !displayBefore.Same(now.Display) && now.Lists(displayBefore)) display = displayBefore;
			}
			bool outputsKnown = now.Outputs.Count > 0;
			if (applied.AudioSet is { } audioSet && applied.AudioBefore is { } audioBefore)
			{
				if (!outputsKnown) left = left with { AudioSet = audioSet, AudioBefore = audioBefore };
				else if (now.Audio == audioSet && audioBefore != audioSet && now.Outputs.Contains(audioBefore)) audio = audioBefore;
			}
			if (applied.VolumeSet is int volumeSet && applied.VolumeBefore is int volumeBefore && applied.VolumeDevice is { } device)
			{
				if (!outputsKnown) left = left with { VolumeSet = volumeSet, VolumeBefore = volumeBefore, VolumeDevice = device };
				else if (now.Volumes.TryGetValue(device, out int level) && level == volumeSet && volumeBefore != volumeSet) restoreVolume = new LivingVolume(device, volumeBefore);
			}
			if (left.Pending && applied.Tries < MaxTries) return (new LivingActions(display, audio, null, restoreVolume), left with { Tries = applied.Tries + 1 });
			applied = null;
		}

		// A game starts with a profile: what differs is set and remembered.
		if (applied is null)
		{
			if (runningAppId == 0) return (new LivingActions(display, audio, null, restoreVolume), null);
			QuickGameProfile profile = QuickSettingsPolicy.Profile(state, runningAppId);
			if (!Wants(profile)) return (new LivingActions(display, audio, null, restoreVolume), null);
			var record = new LivingApplied { AppId = runningAppId, At = at };
			// What Windows has once this step's put-backs are done.
			LivingMode? displayNow = display ?? now.Display;
			string? audioNow = audio ?? now.Audio;
			if (profile.Display is { } id && displayNow is { } current && now.Offered.FirstOrDefault(choice => choice.Id == id) is { } choice && !current.Same(choice.Width, choice.Height, choice.RefreshHz))
			{
				var wanted = new LivingMode(choice.Width, choice.Height, choice.RefreshHz);
				display = wanted;
				record = record with { DisplayBefore = current, DisplaySet = wanted };
			}
			if (profile.AudioOutput is { } output && audioNow is { } currentAudio && output != currentAudio && now.Outputs.Contains(output))
			{
				audio = output;
				record = record with { AudioBefore = currentAudio, AudioSet = output };
			}
			string? target = record.AudioSet ?? audioNow;
			int? levelNow = target is null ? null : restoreVolume is { } back && back.Device == target ? back.Level : now.Volumes.TryGetValue(target, out int read) ? read : null;
			if (profile.Volume is int level && target is not null && levelNow is int currentLevel && currentLevel != level)
			{
				volume = new LivingVolume(target, level);
				record = record with { VolumeDevice = target, VolumeBefore = currentLevel, VolumeSet = level };
			}
			return (new LivingActions(display, audio, volume, restoreVolume), record);
		}

		// Same game, after a wake: what Core set and Windows (or the TV) changed meanwhile is set again.
		if (reapply)
		{
			if (applied.DisplaySet is { } displaySet && now.Display is { } current && !displaySet.Same(current) && now.Lists(displaySet)) display = displaySet;
			if (applied.AudioSet is { } audioSet && now.Audio is not null && now.Audio != audioSet && now.Outputs.Contains(audioSet)) audio = audioSet;
			if (applied.VolumeSet is int volumeSet && applied.VolumeDevice is { } device && now.Volumes.TryGetValue(device, out int level) && level != volumeSet) volume = new LivingVolume(device, volumeSet);
		}
		return (new LivingActions(display, audio, volume), applied);
	}

	// Whether the agent needs to read Windows at all this tick (reading the display and the sound outputs costs a little).
	internal static bool NeedsLook(QuickSettingsState state, uint runningAppId, bool reapply)
	{
		if (state.Living is { } applied) return applied.AppId != runningAppId || reapply;
		return runningAppId != 0 && Wants(QuickSettingsPolicy.Profile(state, runningAppId));
	}

	// One plain line for agent.log.
	internal static string Describe(LivingActions actions)
	{
		var parts = new List<string>();
		if (actions.RestoreVolume is { } back) parts.Add($"volume back to {back.Level}%");
		if (actions.Audio is not null) parts.Add("sound output");
		if (actions.Volume is { } volume) parts.Add($"volume {volume.Level}%");
		if (actions.Display is { } display) parts.Add("display " + display);
		return parts.Count == 0 ? "nothing" : string.Join(", ", parts);
	}
}

// ---------- 2. Sleep with a game running ----------

internal sealed record LivingSleep(uint AppId, string? Name, DateTimeOffset At);

internal enum LivingWake { Nothing, Wait, BringBack, GameClosed }

internal static class LivingSleepPolicy
{
	// A note older than this is not a sleep Core remembers (the PC was off, or the note is a leftover).
	internal static readonly TimeSpan MaxSleep = TimeSpan.FromHours(24);
	// Steam may take a few seconds after a wake to report the game again: three looks, five seconds apart.
	internal const int Looks = 3;
	internal static readonly TimeSpan LookEvery = TimeSpan.FromSeconds(5);

	internal static LivingSleep? Clean(LivingSleep? sleep) => sleep is { AppId: > 0 } ? sleep with { Name = Plain(sleep.Name) } : null;

	private static string? Plain(string? name)
	{
		string clean = new string((name ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
		return clean.Length == 0 ? null : clean.Length > 120 ? clean[..120] : clean;
	}

	// The note written when the PC goes to sleep: the game running then (a newer sleep of the same game keeps its time).
	internal static LivingSleep? Note(LivingSleep? existing, uint runningAppId, string? name, DateTimeOffset now) =>
		runningAppId == 0 ? null : existing is { } known && known.AppId == runningAppId && now - known.At < TimeSpan.FromMinutes(2) ? known : new LivingSleep(runningAppId, Plain(name), now);

	// On wake, look `look` (0, 1, 2): the game is still there (Steam says it runs and, when Core watched its processes, one is
	// alive): bring it back; it is gone: Home. Steam reporting nothing yet: wait for the next look.
	internal static LivingWake Decide(LivingSleep? sleep, uint runningAppId, bool? processAlive, DateTimeOffset now, int look)
	{
		if (sleep is null || now - sleep.At > MaxSleep || sleep.At - now > TimeSpan.FromMinutes(5)) return LivingWake.Nothing;
		if (runningAppId != 0 && runningAppId != sleep.AppId) return LivingWake.Nothing; // something else runs: not Core's to judge
		if (runningAppId == sleep.AppId && processAlive != false) return LivingWake.BringBack;
		bool last = look >= Looks - 1;
		if (last && processAlive == true) return LivingWake.BringBack; // Steam still silent, but the game's process lives
		return last ? LivingWake.GameClosed : LivingWake.Wait;
	}

	// The game's window to bring to the front: the first usable top-level window of one of the game's processes, in Windows'
	// z-order (the order the list comes in).
	internal static long? GameWindow(IEnumerable<(long Handle, int Pid, bool Usable)> windows, IReadOnlyCollection<int> gamePids)
	{
		foreach ((long handle, int pid, bool usable) in windows)
			if (usable && handle != 0 && gamePids.Contains(pid)) return handle;
		return null;
	}

	// Toast ids (Core's plugin reads them: "wakehome-" also takes Big Picture to Home).
	internal static string ToastId(LivingWake wake, DateTimeOffset now) => (wake == LivingWake.BringBack ? "welcomeback-" : "wakehome-") + now.ToUnixTimeSeconds();
}

// ---------- 3. Boot into Core ----------

// on: Windows sign-in starts Gaming Mode and Big Picture. route: "off"; "startup" (Core's startup entry starts the agent
// after Windows' own desktop; the shell stays Explorer, so the desktop may show for a moment); "shell" (an older setup
// made Core the per-user sign-in shell: no desktop at all; kept as it is until the setting is turned off).
internal sealed record BootView(bool On, string Route);

// What turning the setting on or off writes. RestoreExplorerShell removes Core's own per-user shell entry only (Windows'
// default shell comes back); nothing else of Windows' sign-in is touched.
internal sealed record BootChange(bool Changed, bool GamingDefault, bool KeepsWindowsShell, bool RestoreExplorerShell);

internal static class BootIntoCorePolicy
{
	// HKCU\...\Winlogon "Shell" written by ShellTools.SetGamingShell: "<path>\GamingMode.exe" shell.
	internal static bool ShellIsCore(string? shell) =>
		!string.IsNullOrWhiteSpace(shell) && shell.Contains("GamingMode.exe", StringComparison.OrdinalIgnoreCase)
		&& shell.TrimEnd().EndsWith(" shell", StringComparison.OrdinalIgnoreCase);

	internal static BootView View(bool gamingDefault, string? shell) =>
		new(gamingDefault, !gamingDefault ? "off" : ShellIsCore(shell) ? "shell" : "startup");

	internal static BootChange Plan(bool gamingDefault, string? shell, bool wantOn)
	{
		if (wantOn == gamingDefault) return new BootChange(false, gamingDefault, false, false);
		return wantOn ? new BootChange(true, true, true, false) : new BootChange(true, false, false, ShellIsCore(shell));
	}

	// At sign-in the agent syncs the shell with the startup mode (ModeManager.ApplyBootModeAsync). With the setting turned on
	// from Settings > Core (KeepsWindowsShell) the shell is left alone: Core never makes itself the shell from there.
	internal static bool WriteShellAtBoot(bool gamingMode, bool keepsWindowsShell) => !(gamingMode && keepsWindowsShell);
}
