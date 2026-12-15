// Eternal Core (Mark IV form, 3.4.6; Mark V art, 3.5): draws the boot sequence (coreBootTimeline.ts) over Big Picture:
// one continuous vector frame on the master's 1600 x 900 stage (Eternal's keyhole hero landing on the branch's hero orb,
// coreMarkArt.ts) over Core's starfield
// (coreStarfield.ts, show profile), the branch's name below it, and its sound (coreBootSound.ts). One overlay, one
// requestAnimationFrame loop, removed when the sequence ends, is skipped, or the plugin unloads. Any button skips.
import { BOOT_HALF_ORBIT, BOOT_HERO_SCALE, BOOT_STAGE_DEFS, BOOT_STAGE_SCENE, BOOT_WORLD, BOOT_WORLD_START_DEG, FAMILY_HEARTS, FAMILY_INFO, FAMILY_ORB_PARTS, type FamilyBranch } from "./coreMarkArt";
import { prefixIds } from "./coreMarkGeometry";
import { createStarfield, STARFIELD_SHOW, type Starfield } from "./coreStarfield";
import { createBootSound, type BootSound } from "./coreBootSound";
import { beamAttributes, beamDefs, beamY, heroBeamY, HERO_BEAM_MARKUP, STEM_BEAM_MARKUP } from "./core3507Living";
import { bootDuration, bootFrame, cuesBetween, HANDOFF_AT, masterTime, skipPlan, STAGE, type BootBranch, type BootFrame, type BootVariant, type BootWorld } from "./coreBootTimeline";

export const BOOT_OVERLAY_ID = "core-boot-sequence";
export const BOOT_VIEWBOX = { x: 0, y: 0, width: STAGE.width, height: STAGE.height };
const ID = "cb-";
// The half orbits' lengths (the sweep masks' stroke-dash, in the keyhole's 256-unit space): the master ring's half length.
const HALF_ORBIT = BOOT_HALF_ORBIT;
const DISPLAY_FONT = 'var(--core-font-display, "Rajdhani", "Motiva Sans", Inter, "Segoe UI", sans-serif)';

export const bootWorlds = (): BootWorld[] => Object.entries(BOOT_WORLD_START_DEG).map(([id, startDeg]) => ({ id, startDeg }));
export const bootBranch = (branch: FamilyBranch): BootBranch => ({ id: branch, hasWorld: FAMILY_INFO[branch].world });

// The stage's markup for one branch: Eternal's keyhole with the hearts, the worlds and the branch's hero orb filled in.
// The orb's layers sit about the head's centre at BOOT_HERO_SCALE stage units per orb unit (its defs go in the stage's).
export function bootSceneMarkup(branch: FamilyBranch = "core"): string {
  const info = FAMILY_INFO[branch], orb = FAMILY_ORB_PARTS[branch];
  const worlds = bootWorlds().map(w => {
    const colour = FAMILY_INFO[w.id as FamilyBranch]?.colour ?? "#FFFFFF", r = BOOT_WORLD.r;
    return `<g id="w-${w.id}" data-boot-world="${w.id}" opacity="0"><circle r="${BOOT_WORLD.gap}" fill="#040407"/><circle r="${r + 2}" fill="${colour}" opacity="0.32" filter="url(#softGlow)"/>` +
      `<circle r="${r}" fill="${colour}"/><circle cx="${-r * 0.3}" cy="${-r * 0.3}" r="${r * 0.3}" fill="#FFFFFF" fill-opacity="0.82"/></g>`;
  }).join("");
  // The orb's layers point at its own defs (moved into the stage's with a bo- prefix): their references get it too.
  const place = (layer: string) => `<g transform="scale(${BOOT_HERO_SCALE}) translate(-128 -128)">${layer.replace(/url\(#([^)]+)\)/g, "url(#bo-$1)")}</g>`;
  const scene = BOOT_STAGE_SCENE
    .replace(/(<g id="eternalHeartSlot"[^>]*)>(<\/g>)/, `$1 data-boot="eternal-heart">${prefixIds(FAMILY_HEARTS.eternal.hero, "eh-")}$2`)
    .replace(/(<g id="branchHeartSlot"[^>]*>)<\/g>/, `$1${FAMILY_HEARTS[branch].hero}</g>`)
    .replace(/(<g id="heroOrbitBack"[^>]*>)<\/g>/, `$1${place(orb["orbit-back"])}</g>`)
    .replace(/(<g id="heroBezelBg"[^>]*>)<\/g>/, `$1${place(orb["orb-bezel"])}</g>`)
    .replace(/(<g id="heroOrbitFront"[^>]*>)<\/g>/, `$1${place(orb["orbit-front"])}</g>`)
    .replace(/(<g id="heroWorldDot"[^>]*>)<\/g>/, info.world ? `$1${place(orb.world)}</g>` : `$1</g>`)
    .replace(/(<g id="worldsLayer"[^>]*>)<\/g>/, `$1${worlds}</g>`)
    .replace(/(<circle id="orbitPulse"[^>]*?)fill="#FF7A89"/, `$1fill="${info.light}"`)
    // 3.5.7 (core3507Living.ts): the "beaming down" stem glow, over the keyhole's occluder and frame, under the hearts; and
    // the wake's beam behind the hero orb's heart. Both hidden until their beam runs.
    .replace(/<\/g><\/g>(<g id="eternalHeartSlot")/, `</g>${STEM_BEAM_MARKUP}</g>$1`)
    .replace(/(<g id="branchHeartSlot">)/, `${HERO_BEAM_MARKUP}$1`);
  const defs = BOOT_STAGE_DEFS.replace(/<\/defs>$/, prefixIds(orb.defs.replace(/^<defs>|<\/defs>$/g, ""), "bo-") + beamDefs(info.colour, info.light) + "</defs>");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STAGE.width} ${STAGE.height}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" style="position:absolute;inset:0;overflow:visible">` +
    defs + scene + `</svg>`;
  return prefixIds(svg, ID);
}

function overlayMarkup(branch: FamilyBranch): string {
  const info = FAMILY_INFO[branch];
  return `<canvas data-boot="stars" style="position:absolute;inset:0;width:100%;height:100%"></canvas>` +
    `<div data-boot="ambient-eternal" style="position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 45%, rgba(255,79,180,0.15) 0%, transparent 48%)"></div>` +
    `<div data-boot="ambient-branch" style="position:absolute;inset:0;opacity:0;background:radial-gradient(circle at 50% 44%, ${info.colour}36 0%, ${info.colour}10 28%, transparent 58%)"></div>` +
    bootSceneMarkup(branch) +
    `<div data-boot="wordmark" style="position:absolute;left:0;right:0;top:72%;text-align:center;font-family:${DISPLAY_FONT};font-size:clamp(18px,2.5vw,30px);font-weight:500;color:#EEF2F8;letter-spacing:0.46em;padding-left:0.46em;opacity:0;text-shadow:0 0 24px rgba(255,255,255,0.16)">${info.name.toUpperCase()}</div>`;
}

// Applies one frame to the overlay (everything but the stars).
export function drawBootFrame(root: Element, frame: BootFrame) {
  const by = (id: string) => root.querySelector(`#${ID}${id}`) as SVGElement | null;
  const part = (name: string) => root.querySelector(`[data-boot="${name}"]`) as HTMLElement | null;
  const set = (el: Element | null, name: string, value: string | number) => el?.setAttribute(name, String(value));
  const n = (v: number, d = 3) => v.toFixed(d);
  set(by("sparkStar"), "opacity", n(frame.spark.opacity));
  set(by("sparkStar"), "transform", `translate(800, 412) rotate(${n(frame.spark.rotate, 1)}) scale(${n(frame.spark.scale)})`);
  set(by("keyholeGroup"), "opacity", n(frame.keyhole.opacity));
  set(by("keyholeGroup"), "transform", `translate(0, ${n(frame.keyhole.y, 2)})`);
  const offset = n(HALF_ORBIT * (1 - frame.orbitDraw), 2);
  for (const id of ["orbitBackPath", "orbitFrontPath", "orbitFrontKnockout", "orbitFrontSpec"]) { set(by(id), "stroke-dasharray", n(HALF_ORBIT, 2)); set(by(id), "stroke-dashoffset", offset); }
  set(by("orbitNeckShadow"), "opacity", n(frame.orbitDraw));
  set(by("eternalHeartSlot"), "opacity", n(frame.eternalHeart.opacity));
  set(by("eternalHeartSlot"), "transform", `translate(800, ${n(frame.eternalHeart.y, 2)}) scale(${n(frame.eternalHeart.scale)})`);
  for (const w of frame.worlds) {
    const el = root.querySelector(`[data-boot-world="${w.branch}"]`);
    set(el, "opacity", n(w.opacity));
    set(el, "transform", `translate(${n(w.x, 1)}, ${n(w.y, 1)}) scale(${n(w.scale)})`);
  }
  if (!frame.worlds.length) root.querySelectorAll("[data-boot-world]").forEach(el => el.setAttribute("opacity", "0"));
  set(by("orbitPulse"), "cx", n(frame.pulse.x, 1)); set(by("orbitPulse"), "cy", n(frame.pulse.y, 1)); set(by("orbitPulse"), "opacity", n(frame.pulse.opacity));
  set(by("keyholeStem"), "opacity", n(frame.shell));
  set(by("keyholeStem"), "transform", `translate(0, ${n(frame.stemY, 2)})`);
  set(by("keyholeHeadSolid"), "opacity", n(frame.shell));
  set(by("orbitBackGroup"), "opacity", n(frame.orbitShown));
  set(by("orbitFrontGroup"), "opacity", n(frame.orbitShown));
  set(by("branchHeroGroup"), "opacity", n(frame.heart.opacity));
  set(by("branchHeartSlot"), "transform", `scale(${n(frame.heart.scale)})`);
  set(by("heroBezelBg"), "opacity", n(frame.bezel)); set(by("heroBezelRim"), "opacity", n(frame.bezel));
  set(by("heroOrbitBack"), "opacity", n(frame.heroOrbit)); set(by("heroOrbitFront"), "opacity", n(frame.heroOrbit));
  set(by("lockMaster"), "opacity", n(frame.lock.opacity));
  set(by("lockMaster"), "transform", `translate(800, ${n(frame.lock.targetY, 2)}) scale(${n(frame.lock.scale, 4)}) translate(-800, ${n(-frame.lock.pivotY, 2)})`);
  // 3.5.7: the beams (core3507Living.ts). Outside their fall a group is display:none (nothing painted); during it the
  // band moves inside the group (the stem's clip to the keyhole's opening stays put).
  const beam = (group: string, band: string, value: { travel: number; opacity: number } | undefined, y: (travel: number) => number) => {
    const el = by(group);
    if (!el) return;
    const attrs = beamAttributes(value ?? { travel: 0, opacity: 0 }, 0);
    el.setAttribute("style", `display:${attrs.display}`); el.setAttribute("opacity", attrs.opacity);
    if (attrs.display !== "none") set(by(band), "y", n(y(value!.travel), 2));
  };
  beam("stemBeam", "stemBeamBand", frame.beam, beamY);
  beam("heroBeam", "heroBeamBand", frame.heroBeam, heroBeamY);
  const ambientE = part("ambient-eternal"), ambientB = part("ambient-branch"), word = part("wordmark");
  if (ambientE) ambientE.style.opacity = n(frame.ambientEternal * frame.backdrop);
  if (ambientB) ambientB.style.opacity = n(frame.ambientBranch);
  if (word) {
    word.style.opacity = n(frame.wordmark.opacity);
    word.style.letterSpacing = `${n(frame.wordmark.tracking)}em`;
    word.style.paddingLeft = `${n(frame.wordmark.tracking)}em`;
    word.style.transform = `translateY(${n(frame.wordmark.y, 1)}px)`;
  }
  const host = root as HTMLElement;
  if (host.style) host.style.background = `rgba(0,0,0,${n(frame.backdrop)})`;
  const stars = part("stars");
  if (stars) stars.style.opacity = n(frame.backdrop);
}

// The stars on the stage's coordinates, sliced to the screen like the SVG ("xMidYMid slice").
export function drawBootStars(canvas: HTMLCanvasElement, field: Starfield, warp = 0) {
  const view = canvas.ownerDocument?.defaultView as any;
  const dpr = Math.min(2, Number(view?.devicePixelRatio) || 1);
  const w = Math.max(1, Math.round((canvas.clientWidth || view?.innerWidth || STAGE.width) * dpr));
  const h = Math.max(1, Math.round((canvas.clientHeight || view?.innerHeight || STAGE.height) * dpr));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  let context: any;
  try { context = canvas.getContext?.("2d"); } catch { context = undefined; }
  if (!context) return;
  const s = Math.max(w / STAGE.width, h / STAGE.height);
  context.setTransform?.(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, w, h);
  context.setTransform?.(s, 0, 0, s, (w - STAGE.width * s) / 2, (h - STAGE.height * s) / 2);
  field.draw(context, STAGE.width, STAGE.height, { clear: false, warp });
}

// Core's own Home rises 18 px into place as the overlay lets go (the master's Home hand-off).
function homeShift(doc: Document, y: number) {
  const home = doc.querySelector("[data-core-home-one]") as HTMLElement | null;
  if (!home?.style) return;
  home.style.transform = y > 0.05 ? `translateY(${y.toFixed(1)}px)` : "";
}

export type BootPlayerDeps = {
  doc: Document;
  now?: () => number;
  raf?: (fn: (time: number) => void) => number;
  cancelRaf?: (handle: number) => void;
  reduced?: boolean;
  branch?: FamilyBranch;
  // handoff: the agent's prelude holds the spark; the overlay holds the same frame until this answers true.
  ready?: () => boolean;
  maxHoldMs?: number;
  // When the sky began (epoch ms, the agent's cue): the stars stand where the agent's stars stand.
  skyStart?: number;
  epoch?: () => number;
  sound?: BootSound | false;
  log?: (line: string) => void;
};
export type BootPlayer = { done: Promise<"finished" | "skipped" | "stopped" | "timed-out">; skip(): void; stop(): void; element: HTMLElement };

const SKIP_EVENTS = ["keydown", "mousedown", "vgp_onbuttondown", "gamepadbuttondown"] as const;

export function playBoot(variant: BootVariant, deps: BootPlayerDeps): BootPlayer {
  const { doc } = deps;
  const branchId = deps.branch ?? "core", branch = bootBranch(branchId), worlds = bootWorlds();
  const now = deps.now ?? (() => doc.defaultView?.performance?.now?.() ?? Date.now());
  const epoch = deps.epoch ?? (() => Date.now());
  const raf = deps.raf ?? ((fn) => (doc.defaultView ?? window).requestAnimationFrame(fn));
  const cancelRaf = deps.cancelRaf ?? ((handle) => (doc.defaultView ?? window).cancelAnimationFrame(handle));
  const reduced = deps.reduced ?? (() => { try { return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; } })();
  doc.getElementById(BOOT_OVERLAY_ID)?.remove();
  const element = doc.createElement("div");
  element.id = BOOT_OVERLAY_ID;
  element.setAttribute("data-core-boot", variant);
  element.setAttribute("data-core-boot-branch", branchId);
  element.setAttribute("style", "position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:#000;contain:strict;overflow:hidden");
  element.innerHTML = overlayMarkup(branchId);
  (doc.body ?? doc.documentElement).appendChild(element);
  const canvas = element.querySelector('[data-boot="stars"]') as HTMLCanvasElement | null;
  const field = createStarfield(undefined, "show"), skyStart = deps.skyStart ?? epoch();
  const sky = () => { const seconds = Math.max(0, (epoch() - skyStart) / 1000); field.setDepth(reduced ? 0 : seconds * STARFIELD_SHOW.speed, seconds); if (canvas) drawBootStars(canvas, field); };
  const sound = deps.sound === false ? { cue() {}, stop() {} } : deps.sound ?? createBootSound(doc.defaultView as any);
  const total = bootDuration(variant, reduced);
  let holding = variant === "handoff" && !!deps.ready, holdStart = now(), start = holding ? Infinity : now();
  let fadeFrom = 0, fadeStart = 0, handle = 0, finished = false, lastT = -1;
  let resolve!: (how: "finished" | "skipped" | "stopped" | "timed-out") => void;
  const done = new Promise<"finished" | "skipped" | "stopped" | "timed-out">(r => { resolve = r; });
  const draw = (t: number) => { const frame = bootFrame(variant, t, reduced, branch, worlds); drawBootFrame(element, frame); homeShift(doc, frame.home.y * (frame.home.opacity > 0 ? 1 : 0)); return frame; };
  // While holding, the screen is the agent's last frame: the spark at its fullest over the stars.
  draw(0); sky();
  const end = (how: "finished" | "skipped" | "stopped" | "timed-out") => {
    if (finished) return;
    finished = true;
    cancelRaf(handle);
    for (const name of SKIP_EVENTS) doc.removeEventListener(name, onInput, true);
    if (how !== "finished") sound.stop();
    homeShift(doc, 0);
    element.remove();
    deps.log?.(`[Core] Boot sequence (${variant}) ${how}`);
    resolve(how);
  };
  const skip = () => {
    if (finished || fadeStart) return;
    const elapsed = holding ? 0 : (now() - start) / 1000;
    sound.stop();
    const plan = skipPlan(variant, elapsed, reduced);
    if (!plan.fade) { end("skipped"); return; }
    fadeStart = now(); fadeFrom = Number(element.style.opacity || 1);
  };
  function onInput() { skip(); }
  for (const name of SKIP_EVENTS) doc.addEventListener(name, onInput, true);
  const tick = () => {
    if (finished) return;
    const at = now();
    if (fadeStart) {
      const k = (at - fadeStart) / 250;
      element.style.opacity = String(Math.max(0, fadeFrom * (1 - k)));
      homeShift(doc, 0);
      if (k >= 1) { end("skipped"); return; }
    } else if (holding) {
      sky();
      let go = false;
      try { go = deps.ready!() === true; } catch { go = true; }
      if (go) { holding = false; start = at; }
      else if (at - holdStart > (deps.maxHoldMs ?? 25000)) { fadeStart = at; fadeFrom = 1; }
    } else {
      const t = (at - start) / 1000;
      for (const cue of cuesBetween(variant, lastT, t, reduced)) sound.cue(cue);
      lastT = t;
      draw(t); sky();
      if (t >= total) { end("finished"); return; }
    }
    handle = raf(tick);
  };
  handle = raf(tick);
  return { done, skip, stop: () => end("stopped"), element };
}

export { HANDOFF_AT, masterTime };
