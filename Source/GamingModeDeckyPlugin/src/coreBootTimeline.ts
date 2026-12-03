// Eternal Core (Mark IV form): the boot sequence's timeline (docs/eternal/CORE-UI.md, "Boot sequence (Mark IV)").
// Pure: time in, a frame description out. coreBootPlayer.ts draws the frames; tests/coreBoot.test.mjs checks them.
//
// The approved timing (8.7 s, preview docs/eternal/brand/boot/Core-boot-preview.mp4, source/anim.py):
//   glint 0.9   black, a pink glint where Eternal's diamond will be
//   eternal 1.4 the mark rises out of the glint, the glint shrinks into the diamond, a streak runs once round the orbit
//   family 1.6  the branches' worlds ride the orbit (behind and in front of the lock), slowing so Core's settles front
//   dive 0.8    the other worlds fade, the camera dives into Core's world until crimson fills the screen (the last
//               fifth of the beat is solid #E0314A, the colour the agent's prelude hands over on)
//   core 3.0    out of the crimson onto Core's mark (centred, its final size from the first frame) with the reactor
//               dark; the blades light in a slow sweep; the core ignites white-hot; crimson light floods down the
//               stem; one breath at full power
//   home 1.0    the mark gives way to the starfield and Home (no cut)
// Variants: "full" (all of it), "handoff" (Core and Home only: the agent's prelude, drawn before Big Picture exists,
// ends on crimson and Core's plugin takes it from there), "wake" (the Core beat alone, out of black, about 1.5 s).
// Reduced motion: no movement and no zoom, only cross-fades, shorter.

import { WORLD_ORDER, type FAMILY_COLOURS } from "./coreMarkGeometry";

export type BootVariant = "full" | "handoff" | "wake";
export type BeatName = "glint" | "eternal" | "family" | "dive" | "core" | "home";
export type Beat = { name: BeatName; start: number; duration: number };

export const BOOT_BEATS: readonly Beat[] = [
  { name: "glint", start: 0, duration: 0.9 },
  { name: "eternal", start: 0.9, duration: 1.4 },
  { name: "family", start: 2.3, duration: 1.6 },
  { name: "dive", start: 3.9, duration: 0.8 },
  { name: "core", start: 4.7, duration: 3.0 },
  { name: "home", start: 7.7, duration: 1.0 },
];
const WAKE_CORE = 1.1, WAKE_HOME = 0.4;
const REDUCED = { full: [1.2, 1.2, 0.6], handoff: [0, 1.0, 0.5], wake: [0, 0.6, 0.4] } as const;
export const SKIP_FADE = 0.25;

export function bootBeats(variant: BootVariant, reduced = false): Beat[] {
  if (reduced) {
    const [eternal, core, home] = REDUCED[variant];
    const beats: Beat[] = [];
    let at = 0;
    if (eternal) { beats.push({ name: "eternal", start: 0, duration: eternal }); at = eternal; }
    beats.push({ name: "core", start: at, duration: core }); at += core;
    beats.push({ name: "home", start: at, duration: home });
    return beats;
  }
  if (variant === "full") return BOOT_BEATS.map(beat => ({ ...beat }));
  if (variant === "handoff") return [{ name: "core", start: 0, duration: 3.0 }, { name: "home", start: 3.0, duration: 1.0 }];
  return [{ name: "core", start: 0, duration: WAKE_CORE }, { name: "home", start: WAKE_CORE, duration: WAKE_HOME }];
}

export function bootDuration(variant: BootVariant, reduced = false): number {
  const beats = bootBeats(variant, reduced), last = beats[beats.length - 1];
  return Math.round((last.start + last.duration) * 1000) / 1000;
}

export const ease = (t: number) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
const clamp = (v: number) => Math.min(1, Math.max(0, v));
// The dive (3.4.3 review of the rendered frames): the camera goes all the way into Core's world. At DIVE_ZOOM the
// world (radius 7 at the orbit's front) covers the whole 16:9 scene from where it sits (the farthest corner is about
// 423 units away), and the crimson veil is opaque from DIVE_CRIMSON_FULL of the beat on, so the dive's last frames are
// exactly #E0314A and nothing pale shows through. The agent's prelude (BootPreludeTimeline.cs) uses the same numbers.
export const DIVE_ZOOM = 64;
export const DIVE_CRIMSON_START = 0.35, DIVE_CRIMSON_FULL = 0.8;
export const diveCamera = (u: number) => Math.pow(DIVE_ZOOM, ease(u));
export const diveCrimson = (u: number) => ease((u - DIVE_CRIMSON_START) / (DIVE_CRIMSON_FULL - DIVE_CRIMSON_START));

export type WorldFrame = { branch: keyof typeof FAMILY_COLOURS; t: number; alpha: number; scale: number };
export type BootFrame = {
  beat: BeatName; done: boolean; time: number;
  stars: number;                        // the starfield's opacity
  glint: { alpha: number; size: number }; // size: 1 = the glint at its biggest
  eternal: { alpha: number; rise: number; scale: number };
  streak: { head: number; alpha: number } | null;
  worlds: WorldFrame[];
  camera: { scale: number; focus: "heart" | "front" }; // zoom about Eternal's heart or the orbit's front centre
  crimson: number;                      // full-screen crimson
  core: { alpha: number; scale: number; sweep: number; ignite: number; flash: number; flood: number; breath: number };
  home: number;                         // 0: the overlay covers Home, 1: Home is all there is
};

const blank = (beat: BeatName, time: number): BootFrame => ({
  beat, done: false, time, stars: 0, glint: { alpha: 0, size: 0 }, eternal: { alpha: 0, rise: 0, scale: 1 }, streak: null, worlds: [],
  camera: { scale: 1, focus: "heart" }, crimson: 0, core: { alpha: 0, scale: 1, sweep: 0, ignite: 0, flash: 0, flood: 0, breath: 0 }, home: 0,
});

const FRONT = Math.PI / 2;
function worlds(base: number, alpha: number, others = 1): WorldFrame[] {
  return WORLD_ORDER.map((branch, j) => {
    const t = base + (j * 2 * Math.PI) / WORLD_ORDER.length;
    return { branch, t, alpha: alpha * (j === 0 ? 1 : others), scale: 0.75 + 0.25 * (Math.sin(t) + 1) / 2 };
  });
}

// The Core beat, c in seconds from its start, over `length` seconds (3.0 normally, 1.1 on wake).
function coreBeat(frame: BootFrame, c: number, length: number, fromBlack: boolean) {
  const k = length / 3.0, s = c / k; // s runs 0..3 like the approved beat
  const p = s * 2.6 / 3.0;           // the preview's own clock (anim.py compresses its 2.6 s beat into 3.0)
  frame.core.alpha = fromBlack ? ease(s / 0.35) : 1;
  frame.crimson = fromBlack ? 0 : 1 - ease(s / 0.35);
  // One position and one size from the beat's first frame (centred, as it stands lit and at full power): the mark is
  // already in place under the crimson and the crimson lifts off it. No zoom of its own, so nothing jumps between the
  // dark reactor, the sweep and the ignition (3.4.3 review: the dark frame stood larger and off to one side).
  frame.core.scale = 1;
  frame.core.sweep = ease((p - 0.35) / 1.05);
  frame.core.ignite = ease((p - 1.5) / 0.6);
  frame.core.flash = Math.max(0, 1 - Math.abs(p - 1.45) / 0.25);
  frame.core.flood = ease((p - 1.6) / 0.6);
  frame.core.breath = p > 2.1 ? Math.max(0, Math.sin(((p - 2.1) * Math.PI) / 0.5)) : 0;
  frame.stars = fromBlack ? 0.6 * ease(s / 0.6) : 0.6 * ease((s - 0.2) / 0.6);
}

export function bootFrame(variant: BootVariant, time: number, reduced = false): BootFrame {
  const beats = bootBeats(variant, reduced), total = bootDuration(variant, reduced);
  const t = Math.max(0, time);
  const beat = beats.find(b => t < b.start + b.duration) ?? beats[beats.length - 1];
  const u = clamp((t - beat.start) / beat.duration);
  const frame = blank(beat.name, t);
  if (t >= total) {
    frame.done = true; frame.home = 1; frame.stars = 0;
    return frame;
  }
  if (reduced) {
    // Cross-fades only: Eternal's mark, then Core's lit, then Home.
    if (beat.name === "eternal") { frame.eternal.alpha = ease(u / 0.4) * (1 - ease((u - 0.7) / 0.3)); frame.stars = 0.6; }
    else if (beat.name === "core") {
      frame.core = { alpha: ease(u / 0.4), scale: 1, sweep: 1, ignite: 1, flash: 0, flood: 1, breath: 0 };
      frame.crimson = variant === "handoff" ? 1 - ease(u / 0.4) : 0; frame.stars = 0.6;
    } else { frame.core = { alpha: 1 - ease(u), scale: 1, sweep: 1, ignite: 1, flash: 0, flood: 1, breath: 0 }; frame.home = ease(u); frame.stars = 0.6 * (1 - ease(u)); }
    return frame;
  }
  switch (beat.name) {
    case "glint":
      frame.stars = 0.6 * ease(u);
      frame.glint = { alpha: ease(u / 0.6), size: 0.25 + 0.75 * ease(u) };
      break;
    case "eternal":
      frame.stars = 0.6;
      frame.eternal = { alpha: ease(u / 0.7), rise: 14 * (1 - ease(u / 0.8)), scale: 0.92 + 0.08 * ease(u / 0.8) };
      frame.glint = { alpha: 1 - ease(u / 0.85), size: 1 - 0.65 * ease(u) };
      frame.streak = { head: -Math.PI / 2 + u * 2 * Math.PI, alpha: Math.min(1, ease(u / 0.15)) * (1 - ease((u - 0.7) / 0.3)) };
      break;
    case "family": {
      frame.stars = 0.6; frame.eternal.alpha = 1;
      // Two turns that slow to a stop with Core's world (index 0) at the orbit's front centre.
      frame.worlds = worlds(FRONT + (1 - ease(u)) * -2 * Math.PI, ease(u / 0.4));
      break;
    }
    case "dive": {
      frame.stars = 0.6 * (1 - ease(u)); frame.eternal.alpha = 1;
      frame.worlds = worlds(FRONT, 1, 1 - ease(u / 0.45));
      frame.camera = { scale: diveCamera(u), focus: "front" };
      frame.crimson = diveCrimson(u);
      break;
    }
    case "core":
      coreBeat(frame, t - beat.start, beat.duration, variant === "wake");
      break;
    case "home": {
      const k = ease(u / 0.9);
      frame.core = { alpha: 1 - k, scale: 1 - 0.08 * k, sweep: 1, ignite: 1, flash: 0, flood: 1, breath: 0 };
      frame.stars = 0.6 * (1 - k);
      frame.home = k;
      break;
    }
  }
  return frame;
}

// Any button skips: straight to Home with a short fade from wherever the sequence is.
export function skipPlan(variant: BootVariant, time: number, reduced = false): { from: number; fade: number } {
  const total = bootDuration(variant, reduced);
  return { from: Math.min(time, total), fade: time >= total ? 0 : SKIP_FADE };
}
