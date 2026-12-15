// Eternal Core (Mark IV form, 3.4.6): the boot sequence's timeline (docs/eternal/CORE-UI.md, "Boot sequence").
// Pure: time in, a frame description out. coreBootPlayer.ts draws the frames; tests/coreForm.test.mjs checks them.
//
// The master is Vonn's working page docs/eternal/brand/gemini-boot-sequence-2026-12-04.html: its renderBoot(t) is
// ported here number for number (ranges, easings, behaviour), on its 1600 x 900 stage, over Core's starfield:
//   0.00-0.68  the spark: a white four-point star scales in (easeOutExpo), turns, and pinches to the centre
//   0.56-1.45  Eternal draws in: the open platinum keyhole (Mark V keyhole hero) rises, the orbit sweeps in (a dash
//              mask over its chrome tube), Eternal's diamond glints in
//   1.45-2.80  the five worlds stagger onto the orbit 60 ms apart and glide 27 degrees; the four that are not the
//              branch's fade (2.15-2.65); a light-arc runs from the branch's world into the head (2.58-3.08)
//   2.88-3.48  the branch's heart ignites in the head (easeOutBack pop); Eternal's diamond fades (2.75-3.05)
//   3.55-4.75  the zoom: scale 1 to 1.88 (easeInOutCubic) about the head; the keyhole and family orbit fade
//              (3.65-4.35) while the hero orb's bezel (3.82-4.55) and ring (4.05-4.72) emerge; breathing from 4.6
//   4.35-4.95  the wordmark (CORE) fades in, tracking 0.48em to 0.34em
//   5.85-6.56  hand-off: the wordmark fades (5.75-6.15), the emblem recedes 8% and fades; Home slides up 18 px
//              (6.02-6.60)
// Variants: "full" (all of it: the Look preview), "handoff" (the same timeline from HANDOFF_AT: the Gaming Mode
// agent draws the spark's first moments before Big Picture exists and holds that frame; Core's plugin holds the very
// same frame and carries on), "wake" (Core's part alone, about 1.7 s). Reduced motion: cross-fades only, no movement.

import { stemBeam, STEM_BEAM, NO_BEAM } from "./core3507Living";

export type BootVariant = "full" | "handoff" | "wake";
export const BOOT_LENGTH = 6.6;
// Where the agent's prelude stops and holds: the spark at its fullest (scaled in, turned 14 degrees), nothing else
// on screen but the stars (BootPreludeTimeline.cs holds the same frame).
export const HANDOFF_AT = 0.42;
export const WAKE_LENGTH = 1.7;
export const REDUCED_LENGTH = 2.8, REDUCED_WAKE = 1.0;
export const SKIP_FADE = 0.25;
// The stage: the master's 1600 x 900, the keyhole head at (800, 388) when the zoom has landed.
export const STAGE = { width: 1600, height: 900 } as const;

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const easeOutExpo = (x: number) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x));
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
export const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
export const easeOutBack = (x: number) => 1 + 2.4 * Math.pow(x - 1, 3) + 1.4 * Math.pow(x - 1, 2);

// The keyhole's orbit on the stage (coreMarkArt BOOT_ORBIT; Mark V: the locked trace's orbit scaled so it spans 372
// units, the head's centre at (800, 388)): centre (800.555, 465.152), 186 x 69.83, turned -26.76 degrees.
export const STAGE_ORBIT = { cx: 800.555, cy: 465.152, rx: 186, ry: 69.83, rotation: -26.76 } as const;
// The keyhole's scale on the stage (stage units per mark unit) and the landed hero orb's (before the zoom's 1.88).
export const MARK_SCALE = 1.734913, HERO_SCALE = 1.1;
// The hearts: the keyhole's head holds them at MARK_SCALE; the landed orb at its 1.32 times HERO_SCALE.
export const HEART_ON_LOCK = MARK_SCALE, HEART_ON_HERO = 1.32 * HERO_SCALE;
export function orbitPoint(deg: number): { x: number; y: number } {
  const o = STAGE_ORBIT, rad = (deg * Math.PI) / 180, tilt = (o.rotation * Math.PI) / 180;
  const ex = Math.cos(rad) * o.rx, ey = Math.sin(rad) * o.ry;
  return { x: o.cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y: o.cy + ex * Math.sin(tilt) + ey * Math.cos(tilt) };
}

// The cue times of the boot's sound (the master's playCue, fired once each as the timeline passes them).
export const BOOT_CUES = [
  { name: "spark", at: 0.05 }, { name: "eternal", at: 0.62 }, { name: "family", at: 2.2 }, { name: "ignite", at: 3.05 },
] as const;
export type BootCueName = typeof BOOT_CUES[number]["name"];

export type WorldFrame = { branch: string; x: number; y: number; opacity: number; scale: number };
export type BootFrame = {
  time: number; done: boolean;
  backdrop: number;                                     // the overlay's black and stars (0: Home shows through)
  spark: { opacity: number; rotate: number; scale: number };
  keyhole: { opacity: number; y: number };
  orbitDraw: number;                                    // 0..1: the family orbit's sweep (and the neck's shadow)
  eternalHeart: { opacity: number; y: number; scale: number };
  ambientEternal: number;
  worlds: WorldFrame[];
  pulse: { x: number; y: number; opacity: number };
  shell: number;                                        // the stem, the solid head and the family orbit (fade at the zoom)
  stemY: number;
  orbitShown: number;
  heart: { opacity: number; scale: number };            // the branch's heart group and its scale
  bezel: number; heroOrbit: number;
  lock: { opacity: number; targetY: number; scale: number; pivotY: number };
  ambientBranch: number;
  wordmark: { opacity: number; tracking: number; y: number };
  home: { opacity: number; y: number };
  // 3.5.7 (Mark V milestone 4, core3507Living.ts): the "beaming down" stem glow. `beam` runs down the keyhole's opening
  // (boot), `heroBeam` falls from the hero orb's heart (wake). travel 0..1 top to bottom; opacity 0 means not drawn.
  beam: { travel: number; opacity: number };
  heroBeam: { travel: number; opacity: number };
};

export type BootBranch = { id: string; hasWorld: boolean };
export type BootWorld = { id: string; startDeg: number };

function frameAt(t: number, branch: BootBranch, worlds: readonly BootWorld[], showHome = true): BootFrame {
  const b = branch, eternal = b.id === "eternal";
  // 1. The spark.
  const sIn = easeOutExpo(range(t, 0.04, 0.34)), sOut = easeInOutCubic(range(t, 0.42, 0.68));
  const spark = { opacity: sIn * (1 - sOut), rotate: sIn * 14 + sOut * 28, scale: sIn * (1 - sOut) };
  // 2. The open platinum keyhole and the orbit's sweep.
  const khIn = easeOutCubic(range(t, 0.56, 1.12)), khY = (1 - khIn) * 14;
  const orbitDraw = easeOutExpo(range(t, 0.66, 1.36));
  // Eternal's diamond in the head.
  const pinkIn = easeOutCubic(range(t, 0.8, 1.22)), pinkOut = eternal ? 0 : easeInOutCubic(range(t, 2.75, 3.05));
  const pinkOp = pinkIn * (1 - pinkOut);
  const shell = 1 - easeOutCubic(range(t, 3.65, 4.35));
  // 3. The five worlds.
  const glide = easeInOutCubic(range(t, 1.48, 2.75)), othersFade = 1 - easeInOutCubic(range(t, 2.15, 2.65));
  let selected = orbitPoint(-5);
  const worldFrames = worlds.map((w, idx) => {
    const wIn = easeOutCubic(range(t, 1.45 + idx * 0.06, 1.72 + idx * 0.06));
    const pt = orbitPoint(w.startDeg + 27 * glide), isSelected = w.id === b.id;
    if (isSelected) selected = pt;
    const opacity = isSelected ? wIn * shell : wIn * othersFade;
    const scale = isSelected ? 0.72 + 0.28 * wIn + 0.16 * Math.sin(range(t, 2.55, 3.05) * Math.PI) : 0.72 + 0.28 * wIn;
    return { branch: w.id, x: pt.x, y: pt.y, opacity, scale };
  });
  // The light-arc from the branch's world into the head.
  const pulseT = easeInOutCubic(range(t, 2.58, 3.08));
  const pulse = {
    x: selected.x + (800 - selected.x) * pulseT,
    y: selected.y + (388 - selected.y) * pulseT - Math.sin(pulseT * Math.PI) * 20,
    opacity: b.hasWorld && t >= 2.58 && t <= 3.1 ? Math.sin(pulseT * Math.PI) : 0,
  };
  // 4. The heart ignites in the head, then the zoom (the heart settles from the keyhole's scale to the orb's).
  const zoomIn = easeInOutCubic(range(t, 3.55, 4.75));
  const heartIn = eternal ? easeOutCubic(range(t, 3.55, 4.1)) : easeOutCubic(range(t, 2.88, 3.45));
  const heartPop = eternal ? 1 : 0.72 + 0.28 * easeOutBack(range(t, 2.88, 3.48));
  const breathe = t > 4.6 ? 1 + 0.03 * Math.sin((t - 4.6) * 3.8) : 1;
  // 5. The camera and the hand-off.
  const handoff = showHome ? easeInOutCubic(range(t, 5.85, 6.56)) : 0;
  const zoomScale = 1 + 0.88 * zoomIn;
  const wordIn = easeOutCubic(range(t, 4.35, 4.95));
  const homeIn = showHome ? easeOutExpo(range(t, 6.02, 6.6)) : 0;
  return {
    time: t, done: false, backdrop: 1 - homeIn, spark,
    keyhole: { opacity: khIn, y: khY }, orbitDraw,
    eternalHeart: { opacity: pinkOp * (eternal ? shell : 1), y: 388 + khY, scale: HEART_ON_LOCK - 0.26 + 0.26 * pinkIn },
    ambientEternal: pinkOp * 0.95, worlds: worldFrames, pulse, shell, stemY: (1 - shell) * 18,
    orbitShown: (orbitDraw > 0.01 ? 1 : 0) * shell,
    heart: { opacity: heartIn, scale: (HEART_ON_LOCK + (HEART_ON_HERO - HEART_ON_LOCK) * zoomIn) * heartPop * breathe },
    bezel: easeOutCubic(range(t, 3.82, 4.55)), heroOrbit: easeOutCubic(range(t, 4.05, 4.72)),
    lock: { opacity: 1 - handoff, targetY: 445 - 42 * zoomIn - handoff * 14, scale: zoomScale * (1 - handoff * 0.08), pivotY: 445 - 57 * zoomIn },
    ambientBranch: easeOutCubic(range(t, 2.95, 3.65)) * (1 - handoff * 0.65),
    wordmark: { opacity: wordIn * (1 - easeOutCubic(range(t, 5.75, 6.15)) * (showHome ? 1 : 0)), tracking: 0.48 - 0.14 * easeOutExpo(range(t, 4.35, 5.05)), y: (1 - wordIn) * 10 },
    home: { opacity: homeIn, y: (1 - homeIn) * 18 },
    beam: stemBeam(t, STEM_BEAM.boot.start, STEM_BEAM.boot.length), heroBeam: NO_BEAM,
  };
}

// The landed hero (the zoom done, the lock gone): wake and reduced motion are built from it.
function hero(base: BootFrame, heartIn: number, pop: number, bezel: number, heroOrbit: number, handoff: number, homeIn: number, t: number): BootFrame {
  const breathe = 1 + 0.03 * Math.sin(t * 3.8);
  return {
    ...base, spark: { opacity: 0, rotate: 0, scale: 0 }, keyhole: { opacity: 0, y: 0 }, orbitDraw: 0, eternalHeart: { opacity: 0, y: 388, scale: HEART_ON_LOCK },
    ambientEternal: 0, worlds: [], pulse: { x: 800, y: 388, opacity: 0 }, shell: 0, stemY: 18, orbitShown: 0,
    heart: { opacity: heartIn, scale: HEART_ON_HERO * pop * breathe }, bezel, heroOrbit,
    lock: { opacity: 1 - handoff, targetY: 403 - handoff * 14, scale: 1.88 * (1 - handoff * 0.08), pivotY: 388 },
    ambientBranch: heartIn * (1 - handoff * 0.65), wordmark: { opacity: 0, tracking: 0.34, y: 0 },
    backdrop: 1 - homeIn, home: { opacity: homeIn, y: (1 - homeIn) * 18 },
    beam: NO_BEAM, heroBeam: NO_BEAM,
  };
}

export function bootDuration(variant: BootVariant, reduced = false): number {
  if (variant === "wake") return reduced ? REDUCED_WAKE : WAKE_LENGTH;
  if (reduced) return REDUCED_LENGTH;
  return variant === "handoff" ? Math.round((BOOT_LENGTH - HANDOFF_AT) * 1000) / 1000 : BOOT_LENGTH;
}
// Where a variant's clock (seconds since it started playing) is on the master timeline.
export const masterTime = (variant: BootVariant, time: number) => (variant === "handoff" ? time + HANDOFF_AT : time);

// The six worlds 60 degrees apart; Core's glides its 27 degrees to where the keyhole's world sits (coreMarkArt
// BOOT_WORLD_START_DEG).
export const DEFAULT_WORLDS: readonly BootWorld[] = [
  { id: "core", startDeg: -23 }, { id: "aincrad", startDeg: 37 }, { id: "sunny", startDeg: 97 }, { id: "netrunner", startDeg: 157 }, { id: "jarvis", startDeg: -143 }, { id: "latveria", startDeg: -83 },
];
export const CORE_BRANCH: BootBranch = { id: "core", hasWorld: true };

// The frame `time` seconds into a variant (its own clock: handoff's 0 is the agent's held frame).
export function bootFrame(variant: BootVariant, time: number, reduced = false, branch: BootBranch = CORE_BRANCH, worlds: readonly BootWorld[] = DEFAULT_WORLDS): BootFrame {
  const t = Math.max(0, time), total = bootDuration(variant, reduced);
  const done = t >= total;
  if (variant === "wake") {
    const w = Math.min(t, total), base = frameAt(0, branch, worlds);
    const f = reduced
      ? hero(base, easeOutCubic(range(w, 0, 0.35)), 1, easeOutCubic(range(w, 0, 0.35)), easeOutCubic(range(w, 0, 0.35)), easeInOutCubic(range(w, 0.6, 1)), easeOutExpo(range(w, 0.6, 1)), 0)
      : hero(base, easeOutCubic(range(w, 0, 0.45)), 0.72 + 0.28 * easeOutBack(range(w, 0, 0.5)), easeOutCubic(range(w, 0.05, 0.5)), easeOutCubic(range(w, 0.15, 0.6)),
        easeInOutCubic(range(w, 1.0, 1.6)), easeOutExpo(range(w, 1.1, 1.7)), w);
    return { ...f, time: t, done, heroBeam: reduced ? NO_BEAM : stemBeam(w, STEM_BEAM.wake.start, STEM_BEAM.wake.length) };
  }
  if (reduced) {
    // Cross-fades only: the spark (where the agent held it), Eternal's lock, the branch's hero emblem and its name, Home.
    const r = Math.min(t, total), base = frameAt(1.45, branch, worlds);
    const lockIn = variant === "handoff" ? 1 : easeOutCubic(range(r, 0, 0.4)), lockOut = easeInOutCubic(range(r, 0.9, 1.4));
    const heroIn = easeInOutCubic(range(r, 0.9, 1.4)), handoff = easeInOutCubic(range(r, 2.2, 2.8)), homeIn = easeOutExpo(range(r, 2.2, 2.8));
    const sparkOp = (variant === "handoff" ? 1 : 0) * (1 - easeInOutCubic(range(r, 0, 0.4)));
    const shown = hero(base, heroIn, 1, heroIn, heroIn, handoff, homeIn, 0);
    return {
      ...shown, time: t, done,
      spark: { opacity: sparkOp, rotate: 14, scale: 1 },
      keyhole: { opacity: lockIn * (1 - lockOut), y: 0 }, orbitDraw: 1, shell: 1 - lockOut, orbitShown: 1 - lockOut, stemY: 0,
      eternalHeart: { opacity: lockIn * (1 - lockOut) * easeOutCubic(range(r, 0.1, 0.5)), y: 388, scale: HEART_ON_LOCK },
      lock: { ...shown.lock, scale: 1 + 0.88 * heroIn * (1 - handoff * 0.08), targetY: 445 - 42 * heroIn - handoff * 14, pivotY: 445 - 57 * heroIn },
      wordmark: { opacity: easeOutCubic(range(r, 1.3, 1.8)) * (1 - easeOutCubic(range(r, 2.1, 2.5))), tracking: 0.34, y: 0 },
      // Reduced motion: no beam (it is movement); the cross-fades carry the boot.
      beam: NO_BEAM, heroBeam: NO_BEAM,
    };
  }
  const f = frameAt(Math.min(masterTime(variant, t), BOOT_LENGTH), branch, worlds);
  return { ...f, time: t, done };
}

// Which of the boot's sound cues fall between two points of a variant's clock (each fires once, in order).
export function cuesBetween(variant: BootVariant, from: number, to: number, reduced = false): BootCueName[] {
  if (reduced || variant === "wake") return variant === "wake" && from <= 0 && to > 0 ? ["ignite"] : [];
  const a = masterTime(variant, from), b = masterTime(variant, to);
  return BOOT_CUES.filter(cue => cue.at > a && cue.at <= b && !(variant === "handoff" && cue.at <= HANDOFF_AT)).map(cue => cue.name);
}

// Any button skips: straight to Home with a short fade from wherever the sequence is.
export function skipPlan(variant: BootVariant, time: number, reduced = false): { from: number; fade: number } {
  const total = bootDuration(variant, reduced);
  return { from: Math.min(time, total), fade: time >= total ? 0 : SKIP_FADE };
}
