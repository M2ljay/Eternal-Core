// Eternal Core 3.5.1 (Mark V toasts, Gemini's "custom Core chimes"): the three toast chimes, synthesised with Web Audio
// like the boot cues (coreBootSound.ts) and the shutter (coreCapture3426.ts), so no audio file ships or is downloaded.
// - system: a subtle two-note glass tick (Core's own toasts, system notices, downloads, controllers).
// - trophy: a harmonic three-note rise with a soft octave shimmer (an achievement).
// - mastery: a richer major-ninth chord that blooms (a game at 100 % or a RetroAchievements Mastery).
// Windows' volume and mute apply (Web Audio plays to the default output). Played only when Core's notification sounds
// are on and Do Not Disturb is off (the caller decides). Quiet by design: no chime peaks above 0.07.
// The note tables are pure and exported for tests/core3501-toasts.test.mjs; playChime takes the host it plays on.

import type { ChimeName } from "./coreToastStyle";

export type ChimeNote = { at: number; freq: number; type: "sine" | "triangle"; peak: number; rise: number; end: number };

const note = (at: number, freq: number, type: ChimeNote["type"], peak: number, rise: number, end: number): ChimeNote => ({ at, freq, type, peak, rise, end });

export const CHIMES: Readonly<Record<ChimeName, readonly ChimeNote[]>> = Object.freeze({
  // E6 then B6, very short: present, never a fanfare.
  system: Object.freeze([note(0, 1318.51, "sine", 0.035, 0.008, 0.28), note(0.07, 1975.53, "sine", 0.025, 0.008, 0.34)]),
  // C5 E5 G5 rising, each with its octave in triangle for the shimmer.
  trophy: Object.freeze([
    note(0, 523.25, "sine", 0.05, 0.012, 0.7), note(0, 1046.5, "triangle", 0.012, 0.012, 0.5),
    note(0.09, 659.25, "sine", 0.05, 0.012, 0.75), note(0.09, 1318.51, "triangle", 0.012, 0.012, 0.55),
    note(0.18, 783.99, "sine", 0.055, 0.012, 1.0), note(0.18, 1567.98, "triangle", 0.014, 0.012, 0.8),
  ]),
  // C major ninth, rolled upward, then a high sparkle.
  mastery: Object.freeze([
    note(0, 261.63, "triangle", 0.045, 0.03, 1.8), note(0.05, 329.63, "sine", 0.05, 0.03, 1.8), note(0.1, 392.0, "sine", 0.05, 0.03, 1.8),
    note(0.15, 493.88, "sine", 0.04, 0.03, 1.7), note(0.2, 587.33, "sine", 0.04, 0.03, 1.7), note(0.28, 1046.5, "triangle", 0.03, 0.02, 1.4),
    note(0.42, 2093.0, "sine", 0.018, 0.01, 0.9), note(0.5, 2637.02, "sine", 0.014, 0.01, 0.8),
  ]),
});

export const CHIME_PEAK_MAX = 0.07;

// Plays one chime on the host's Web Audio; answers whether it started. Never throws.
export function playChime(name: ChimeName | undefined, host: any = globalThis as any): boolean {
  const notes = name ? CHIMES[name] : undefined;
  if (!notes) return false;
  try {
    const Ctx = host.AudioContext || host.webkitAudioContext;
    if (!Ctx) return false;
    const ac = new Ctx();
    if (ac.state === "suspended") void ac.resume?.();
    const start = ac.currentTime + 0.01;
    let last = 0;
    for (const n of notes) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = n.type;
      o.frequency.setValueAtTime(n.freq, start + n.at);
      g.gain.setValueAtTime(0.0001, start + n.at);
      g.gain.linearRampToValueAtTime(Math.min(CHIME_PEAK_MAX, n.peak), start + n.at + n.rise);
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.at + n.end);
      o.connect(g).connect(ac.destination);
      o.start(start + n.at); o.stop(start + n.at + n.end + 0.03);
      last = Math.max(last, n.at + n.end);
    }
    host.setTimeout?.(() => { try { ac.close?.(); } catch { /* Gone. */ } }, Math.ceil((last + 0.3) * 1000));
    return true;
  } catch { return false; }
}
