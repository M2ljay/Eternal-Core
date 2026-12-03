// Eternal Core (Mark IV form): draws the boot sequence (coreBootTimeline.ts) over Big Picture, from the brand's own
// SVG layers (coreMarkArt.ts): vectors, so it is sharp at 4K. One overlay element, one requestAnimationFrame loop,
// removed when the sequence ends, is skipped, or the plugin unloads. Any button or key skips straight to Home.
import { FAMILY_BRANCH_PARTS, FAMILY_LOCK, CORE_REACTOR_BLADES } from "./coreMarkArt";
import { CRIMSON, FAMILY_COLOURS, HEART, NIGHT, PLATINUM, orbitPoint } from "./coreMarkGeometry";
import { bootDuration, bootFrame, skipPlan, type BootFrame, type BootVariant } from "./coreBootTimeline";

export const BOOT_OVERLAY_ID = "core-boot-sequence";
// The scene: the mark's 200-unit box in the middle of a 16:9 view twice its height, so the lock fills about half the
// screen (the mockups); "slice" keeps it full-bleed on any aspect.
export const BOOT_VIEWBOX = { x: -255.6, y: -96, width: 711.1, height: 400 };
const SVG = "http://www.w3.org/2000/svg";
const FRONT_CENTRE = orbitPoint(Math.PI / 2);

function seededStars(count: number) {
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  return Array.from({ length: count }, () => ({ x: BOOT_VIEWBOX.x + rand() * BOOT_VIEWBOX.width, y: BOOT_VIEWBOX.y + rand() * BOOT_VIEWBOX.height,
    r: [0.35, 0.55, 0.8][Math.floor(rand() * 3)], o: 0.25 + rand() * 0.6 }));
}

const MASK = (id: string, inner: string) =>
  `<mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>${inner}</mask>`;

// The overlay's markup. Every part the frames move has a data-boot attribute.
export function bootSceneMarkup(): string {
  const eternal = FAMILY_BRANCH_PARTS.eternal, core = FAMILY_BRANCH_PARTS.core;
  const stars = seededStars(260).map(s => `<circle cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${s.r}" fill="#E8ECF2" opacity="${s.o.toFixed(2)}"/>`).join("");
  // Each blade lights on its own as the sweep passes its angle (clockwise from twelve o'clock).
  const blades = CORE_REACTOR_BLADES.map((d, i) => `<path data-boot-blade="${i}" d="${d}" fill="#3E0510"/>`).join("");
  const vb = BOOT_VIEWBOX;
  return `<svg xmlns="${SVG}" viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">` +
    `<defs>${MASK("cbk-e", FAMILY_LOCK.lockCut + eternal.socket)}${MASK("cbk-c", FAMILY_LOCK.lockCut + core.socket)}${MASK("cbb", FAMILY_LOCK.backMask)}` +
    `<clipPath id="cblock"><path d="${FAMILY_LOCK.lock}"/></clipPath>` +
    `<filter id="cbblur" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="2.2"/></filter>` +
    `<filter id="cbbloom" x="-2" y="-2" width="5" height="5"><feGaussianBlur stdDeviation="6"/></filter>` +
    `<radialGradient id="cbhot"><stop offset="0" stop-color="#FFFFFF"/><stop offset="0.35" stop-color="#FFE6EA"/><stop offset="1" stop-color="#FF8A9A" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="cbflood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${CRIMSON}" stop-opacity="0.55"/><stop offset="1" stop-color="${CRIMSON}" stop-opacity="0"/></linearGradient>` +
    `</defs>` +
    `<rect data-boot="night" x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="#000"/>` +
    `<g data-boot="stars">${stars}</g>` +
    `<g data-boot="camera">` +
    `<g data-boot="eternal">` +
    `<path d="${FAMILY_LOCK.back}" fill="${PLATINUM}" mask="url(#cbb)"/>` +
    `<g data-boot="behind"></g>` +
    `<path d="${FAMILY_LOCK.lock}" fill="${PLATINUM}" mask="url(#cbk-e)"/>${eternal.heart}` +
    `<path d="${FAMILY_LOCK.front}" fill="${PLATINUM}"/>` +
    `<g data-boot="before"></g>` +
    `</g>` +
    `<g data-boot="glint"><g filter="url(#cbblur)"><path d="M0,-1 L0.08,0 L0,1 L-0.08,0 Z M-0.75,0 L0,-0.08 L0.75,0 L0,0.08 Z" fill="#FFBEE6"/></g>` +
    `<path d="M0,-1 L0.06,0 L0,1 L-0.06,0 Z M-0.75,0 L0,-0.06 L0.75,0 L0,0.06 Z" fill="#FFFFFF"/></g>` +
    `</g>` +
    `<g data-boot="core">` +
    `<path d="${FAMILY_LOCK.back}" fill="${PLATINUM}" mask="url(#cbb)"/>` +
    `<path d="${FAMILY_LOCK.lock}" fill="${PLATINUM}" mask="url(#cbk-c)"/>` +
    `<rect data-boot="flood" x="60" y="70" width="80" height="0" fill="url(#cbflood)" clip-path="url(#cblock)" mask="url(#cbk-c)"/>` +
    `<circle data-boot="chamber" cx="${HEART.x}" cy="${HEART.y}" r="11" fill="#2A0610"/>${blades}` +
    `<circle data-boot="hot" cx="${HEART.x}" cy="${HEART.y}" r="2.9" fill="#3E0510"/>` +
    `<circle data-boot="glow" cx="${HEART.x}" cy="${HEART.y}" r="18" fill="url(#cbhot)" opacity="0" filter="url(#cbbloom)"/>` +
    `<path d="${FAMILY_LOCK.front}" fill="${PLATINUM}"/>${core.world}` +
    `</g>` +
    `<rect data-boot="crimson" x="${vb.x}" y="${vb.y}" width="${vb.width}" height="${vb.height}" fill="${CRIMSON}" opacity="0"/>` +
    `</svg>`;
}

// The blades' order round the reactor: the angle of each blade's first point from the heart, clockwise from twelve.
export const BLADE_ORDER: readonly number[] = CORE_REACTOR_BLADES.map(d => {
  const m = /M([-\d.]+),([-\d.]+)/.exec(d);
  const x = Number(m?.[1] ?? HEART.x) - HEART.x, y = Number(m?.[2] ?? HEART.y) - HEART.y;
  return ((Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI);
});
export const bladeLight = (sweep: number, order: number) => Math.min(1, Math.max(0, (sweep - order) * 6));

const mix = (a: string, b: string, k: number) => {
  const pa = Number.parseInt(a.slice(1), 16), pb = Number.parseInt(b.slice(1), 16);
  const c = (shift: number) => Math.round(((pa >> shift) & 255) + ((((pb >> shift) & 255) - ((pa >> shift) & 255)) * Math.min(1, Math.max(0, k))));
  return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`;
};

function world(doc: Document, branch: keyof typeof FAMILY_COLOURS, x: number, y: number, r: number, alpha: number) {
  const g = doc.createElementNS(SVG, "g");
  g.setAttribute("opacity", alpha.toFixed(3));
  const colour = FAMILY_COLOURS[branch];
  g.innerHTML = `<circle cx="${x}" cy="${y}" r="${r * 2.2}" fill="${colour}" opacity="0.18" filter="url(#cbblur)"/>` +
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.38}" fill="#FFFFFF" opacity="0.45"/>`;
  return g;
}

// Applies one frame to the scene.
export function drawBootFrame(root: Element, frame: BootFrame) {
  const doc = root.ownerDocument!;
  const part = (name: string) => root.querySelector(`[data-boot="${name}"]`) as SVGElement | null;
  const set = (el: Element | null, name: string, value: string | number) => el?.setAttribute(name, String(value));
  set(part("night"), "opacity", (1 - frame.home).toFixed(3));
  set(part("stars"), "opacity", frame.stars.toFixed(3));
  const focus = frame.camera.focus === "front" ? FRONT_CENTRE : HEART;
  set(part("camera"), "transform", `translate(${focus.x} ${focus.y}) scale(${frame.camera.scale.toFixed(4)}) translate(${-focus.x} ${-focus.y})`);
  const eternal = part("eternal");
  set(eternal, "opacity", frame.eternal.alpha.toFixed(3));
  set(eternal, "transform", `translate(0 ${frame.eternal.rise.toFixed(2)}) translate(${HEART.x} ${HEART.y}) scale(${frame.eternal.scale.toFixed(4)}) translate(${-HEART.x} ${-HEART.y})`);
  const behind = part("behind"), before = part("before");
  if (behind && before) {
    behind.replaceChildren(); before.replaceChildren();
    // The streak: a short bright tail running round the orbit; behind the lock where the orbit is.
    if (frame.streak && frame.streak.alpha > 0.002) {
      for (let j = 0; j < 27; j++) {
        const a = frame.streak.head - j * 0.04, b = a - 0.04, p = orbitPoint(a), q = orbitPoint(b);
        const line = doc.createElementNS(SVG, "line");
        line.setAttribute("x1", p.x.toFixed(2)); line.setAttribute("y1", p.y.toFixed(2)); line.setAttribute("x2", q.x.toFixed(2)); line.setAttribute("y2", q.y.toFixed(2));
        line.setAttribute("stroke", "#FFE3F2"); line.setAttribute("stroke-linecap", "round");
        line.setAttribute("stroke-width", (2.6 - j * 0.07).toFixed(2)); line.setAttribute("opacity", (frame.streak.alpha * (1 - j / 27)).toFixed(3));
        (Math.sin(a) > 0 ? before : behind).appendChild(line);
      }
    }
    for (const w of [...frame.worlds].sort((a, b) => Math.sin(a.t) - Math.sin(b.t))) {
      if (w.alpha <= 0.002) continue;
      const p = orbitPoint(w.t), front = Math.sin(w.t) > 0;
      (front ? before : behind).appendChild(world(doc, w.branch, p.x, p.y, 7 * w.scale, w.alpha * (front ? 1 : 0.55)));
    }
  }
  const glint = part("glint"), gs = 26 * frame.glint.size;
  set(glint, "opacity", frame.glint.alpha.toFixed(3));
  set(glint, "transform", `translate(${HEART.x} ${HEART.y}) scale(${Math.max(0.001, gs).toFixed(3)})`);
  const core = part("core");
  set(core, "opacity", frame.core.alpha.toFixed(3));
  const breath = 1 + 0.012 * frame.core.breath;
  set(core, "transform", `translate(${HEART.x} ${HEART.y}) scale(${(frame.core.scale * breath).toFixed(4)}) translate(${-HEART.x} ${-HEART.y})`);
  root.querySelectorAll("[data-boot-blade]").forEach(el => {
    const light = bladeLight(frame.core.sweep, BLADE_ORDER[Number(el.getAttribute("data-boot-blade"))] ?? 0);
    el.setAttribute("fill", mix("#3E0510", CRIMSON, light * 0.85 + frame.core.ignite * 0.15));
  });
  set(part("chamber"), "fill", mix("#2A0610", "#9E1028", Math.max(frame.core.sweep * 0.6, frame.core.ignite)));
  set(part("hot"), "fill", mix("#3E0510", "#FFE6EA", frame.core.ignite));
  const glow = part("glow");
  set(glow, "opacity", Math.min(1, frame.core.flash * 0.95 + frame.core.ignite * 0.55 + frame.core.breath * 0.25).toFixed(3));
  set(glow, "r", (10 + 16 * frame.core.ignite + 8 * frame.core.flash).toFixed(2));
  set(part("flood"), "height", (110 * frame.core.flood).toFixed(2));
  set(part("crimson"), "opacity", frame.crimson.toFixed(3));
}

export type BootPlayerDeps = {
  doc: Document;
  now?: () => number;
  raf?: (fn: (time: number) => void) => number;
  cancelRaf?: (handle: number) => void;
  reduced?: boolean;
  // handoff: the agent's prelude ends on crimson; the overlay holds crimson until this answers true (or maxHoldMs).
  ready?: () => boolean;
  maxHoldMs?: number;
  log?: (line: string) => void;
};
export type BootPlayer = { done: Promise<"finished" | "skipped" | "stopped" | "timed-out">; skip(): void; stop(): void; element: HTMLElement };

const SKIP_EVENTS = ["keydown", "mousedown", "vgp_onbuttondown", "gamepadbuttondown"] as const;

export function playBoot(variant: BootVariant, deps: BootPlayerDeps): BootPlayer {
  const { doc } = deps;
  const now = deps.now ?? (() => doc.defaultView?.performance?.now?.() ?? Date.now());
  const raf = deps.raf ?? ((fn) => (doc.defaultView ?? window).requestAnimationFrame(fn));
  const cancelRaf = deps.cancelRaf ?? ((handle) => (doc.defaultView ?? window).cancelAnimationFrame(handle));
  const reduced = deps.reduced ?? (() => { try { return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; } })();
  doc.getElementById(BOOT_OVERLAY_ID)?.remove();
  const element = doc.createElement("div");
  element.id = BOOT_OVERLAY_ID;
  element.setAttribute("data-core-boot", variant);
  element.setAttribute("style", "position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:transparent;contain:strict");
  element.innerHTML = bootSceneMarkup();
  (doc.body ?? doc.documentElement).appendChild(element);
  const total = bootDuration(variant, reduced);
  let holding = variant === "handoff" && !!deps.ready, holdStart = now(), start = holding ? Infinity : now();
  let fadeFrom = 0, fadeStart = 0, handle = 0, finished = false;
  let resolve!: (how: "finished" | "skipped" | "stopped" | "timed-out") => void;
  const done = new Promise<"finished" | "skipped" | "stopped" | "timed-out">(r => { resolve = r; });
  // While holding, the screen is the prelude's last frame: crimson.
  if (holding) drawBootFrame(element, { ...bootFrame("handoff", 0, reduced), crimson: 1, core: { ...bootFrame("handoff", 0, reduced).core, alpha: reduced ? 0 : 1 } });
  else drawBootFrame(element, bootFrame(variant, 0, reduced));
  const end = (how: "finished" | "skipped" | "stopped" | "timed-out") => {
    if (finished) return;
    finished = true;
    cancelRaf(handle);
    for (const name of SKIP_EVENTS) doc.removeEventListener(name, onInput, true);
    element.remove();
    deps.log?.(`[Core] Boot sequence (${variant}) ${how}`);
    resolve(how);
  };
  const skip = () => {
    if (finished || fadeStart) return;
    const elapsed = holding ? 0 : (now() - start) / 1000;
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
      if (k >= 1) { end("skipped"); return; }
    } else if (holding) {
      let go = false;
      try { go = deps.ready!() === true; } catch { go = true; }
      if (go) { holding = false; start = at; }
      else if (at - holdStart > (deps.maxHoldMs ?? 25000)) { fadeStart = at; fadeFrom = 1; }
    } else {
      const t = (at - start) / 1000;
      drawBootFrame(element, bootFrame(variant, t, reduced));
      if (t >= total) { end("finished"); return; }
    }
    handle = raf(tick);
  };
  handle = raf(tick);
  return { done, skip, stop: () => end("stopped"), element };
}

export { NIGHT };
