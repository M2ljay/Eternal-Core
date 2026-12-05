// Eternal Core (Mark IV form, 3.4.6): the boot sequence's sound. Four short synthesised cues, exactly the master's
// playCue() (docs/eternal/brand/gemini-boot-sequence-2026-12-04.html): spark, eternal, family, ignite. They replace
// the old recorded boot sound. The spark plays from the Gaming Mode agent (its WAV is the same cue, rendered by
// docs/eternal/brand/tools/render_boot_spark.py), the rest from here as the timeline passes them (coreBootTimeline.ts
// BOOT_CUES).
//
// Rules: Windows' volume and mute apply (Web Audio goes to the default output); never while a game runs; Core's own
// switch (localStorage BOOT_SOUND_KEY = "off") silences it; a skip stops it with the animation.

export const BOOT_SOUND_KEY = "core.ui.boot-sound";
export type BootSound = { cue(name: string): void; stop(): void };

type Host = { AudioContext?: any; webkitAudioContext?: any; localStorage?: { getItem(key: string): string | null }; SteamUIStore?: any };

export function bootSoundAllowed(host: Host = globalThis as any): boolean {
  try { if (host.localStorage?.getItem(BOOT_SOUND_KEY) === "off") return false; } catch { /* Allowed. */ }
  try { if (Number(host.SteamUIStore?.MainRunningAppID ?? 0) > 0) return false; } catch { /* Allowed. */ }
  return true;
}

const SILENT: BootSound = { cue() {}, stop() {} };

export function createBootSound(host: Host = globalThis as any, volume = 1): BootSound {
  if (!bootSoundAllowed(host)) return SILENT;
  let ac: any, master: any, stopped = false;
  const context = () => {
    if (stopped) return undefined;
    try {
      if (!ac) {
        const Ctx = host.AudioContext || host.webkitAudioContext;
        if (!Ctx) return undefined;
        ac = new Ctx();
        master = ac.createGain();
        master.gain.value = Math.max(0, Math.min(1, volume));
        master.connect(ac.destination);
      }
      if (ac.state === "suspended") void ac.resume?.();
      return ac;
    } catch { return undefined; }
  };
  const tone = (type: string, at: number, f0: number, f1: number | undefined, sweep: number, peak: number, rise: number, end: number) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== undefined) o.frequency.exponentialRampToValueAtTime(f1, at + sweep);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak, at + rise);
    g.gain.exponentialRampToValueAtTime(0.0001, at + end);
    o.connect(g).connect(master);
    o.start(at); o.stop(at + end + 0.03);
  };
  return {
    cue(name: string) {
      const audio = context();
      if (!audio || !bootSoundAllowed(host)) return;
      try {
        const now = audio.currentTime;
        if (name === "spark") tone("sine", now, 1174.66, 1567.98, 0.12, 0.055, 0.015, 0.45);
        else if (name === "eternal") [587.33, 880.0].forEach((f, i) => tone("triangle", now + i * 0.05, f, undefined, 0, 0.03, 0.08, 0.7));
        else if (name === "family") tone("sine", now, 73.42, 110.0, 0.7, 0.085, 0.35, 0.9);
        else if (name === "ignite") [293.66, 440.0, 739.99].forEach((f, i) => tone(i === 0 ? "sine" : "triangle", now + i * 0.035, f, undefined, 0, i === 2 ? 0.028 : 0.062, 0.025, 1.2));
      } catch { /* Silent. */ }
    },
    stop() {
      stopped = true;
      try { master?.disconnect(); } catch { /* Gone. */ }
      try { void ac?.close?.(); } catch { /* Gone. */ }
    },
  };
}
