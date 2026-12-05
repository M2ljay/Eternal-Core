using System;
using System.Collections.Generic;

namespace GamingMode.Services;

// Eternal Core Mark III (Mark IV form since 3.4.3): the boot sequence (Eternal's lock and the family, then Core) shown on the
// Gaming Mode splash at power-on and on wake from sleep. Pure decisions; the drawing is
// BootSequenceVisual.cs and the input polling BootSequenceInput.cs.
//
// It never holds Gaming Mode back: at power-on it plays on the existing splash while Steam
// starts underneath, and the splash's own deadlines still apply; on wake it is a short,
// time-boxed overlay. Any failure falls back to the plain splash or to nothing.
internal enum BootSequenceTrigger { PowerOn, Wake }

internal static class BootSequencePolicy
{
	// Mark IV form (3.4.6): the agent draws the prelude only (BootPreludeTimeline: the stars and the spark, 0.42 s, then
	// it holds that frame); the rest of the 6.6 s sequence and Home follow over Big Picture, drawn by Core's plugin.
	internal static readonly TimeSpan Length = TimeSpan.FromSeconds(BootPreludeTimeline.HandoffAt);
	// After Big Picture is ready the prelude still gets this long to reach its held frame, even past HardLimit.
	internal static readonly TimeSpan DiveAllowance = TimeSpan.FromMilliseconds(600);
	// Waiting for the TV to show a picture before starting never takes longer than this.
	internal static readonly TimeSpan MaxStartDelay = TimeSpan.FromSeconds(6);
	// The splash never waits for the sequence longer than this after it was shown.
	internal static readonly TimeSpan HardLimit = TimeSpan.FromSeconds(16);
	// On wake the last frame stays this long before the overlay fades.
	internal static readonly TimeSpan WakeHold = TimeSpan.FromMilliseconds(600);

	internal readonly record struct Decision(bool Play, bool Sound, string Reason);

	internal static Decision Decide(BootSequenceTrigger trigger, bool sequenceEnabled, bool soundEnabled, bool splashEnabled,
		bool gamingMode, bool gameRunning, bool protectedGame)
	{
		if (!sequenceEnabled) return new(false, false, "turned off in settings");
		if (!gamingMode) return new(false, false, "not in Gaming Mode");
		// Anti-cheat safe mode: no overlay while a protected game runs; and none over any
		// game on wake, where the player returns to the game they left.
		if (protectedGame) return new(false, false, "a protected game is running");
		if (trigger == BootSequenceTrigger.Wake && gameRunning) return new(false, false, "a game is running");
		if (trigger == BootSequenceTrigger.PowerOn && !splashEnabled) return new(false, false, "the startup splash is off");
		return new(true, soundEnabled, "ok");
	}
}

// Any newly pressed controller button or key skips. "Newly": buttons and keys already held
// when the sequence started (a key stuck down, a controller resting on a button) are
// ignored until released, so the sequence is not skipped by accident.
internal sealed class BootSkipDetector
{
	private readonly Dictionary<int, ulong> _held = new();
	private bool _primed;

	// sources: one value per input source (controller slot, keyboard block), each bit a
	// button or key that is down right now.
	internal bool Observe(IReadOnlyList<ulong> sources)
	{
		bool pressed = false;
		for (int i = 0; i < sources.Count; i++)
		{
			ulong now = sources[i];
			ulong before = _held.TryGetValue(i, out ulong held) ? held : (_primed ? 0UL : now);
			if (_primed && (now & ~before) != 0) pressed = true;
			_held[i] = now;
		}
		if (!_primed) { _primed = true; return false; }
		return pressed;
	}
}
