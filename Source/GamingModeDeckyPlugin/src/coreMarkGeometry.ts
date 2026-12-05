// Eternal Core (Mark IV form, 3.4.6): the family's geometry and SVG builders, shared by the marks (coreMarks.tsx), the
// boot sequence (coreBoot*.ts) and the tests. Pure: no DOM, no React, no Decky (tests load it alone).
//
// The art is the 2.5D solid-platinum family (docs/eternal/brand/gemini-family-sheets-2026-12-04.html, generated into
// coreMarkArt.ts). Two levels of mark (docs/eternal/brand/README.md):
// - the family mark: the platinum keyhole lock with the branch's heart, its orbit at -19.5 degrees and its world
//   (viewBox 0 0 320 230): boot, About, the update screen, the app icon;
// - the emblem alone: the heart in its platinum bezel with the hero orbit (viewBox 0 0 180 180), or the heart alone
//   (no orbit) below 48 px: Quick Access, the top bar, glyphs, the screensaver.
import { ALONE_BELOW_PX, CORE_EMBLEM_TEMPLATE, FAMILY_EMBLEMS, FAMILY_INFO, FAMILY_LOCK_PARTS, FAMILY_LOCKS, type FamilyBranch } from "./coreMarkArt";

export const MARK_VIEWBOX = "0 0 320 230";
export const EMBLEM_VIEWBOX = "0 0 180 180";
export { ALONE_BELOW_PX };
// The family mark's orbit: an ellipse on (160, 96), radii 98 x 29, turned -19.5 degrees (buildDepthLockSVG). Its world
// sits at (251.5, 65.5); the heart's centre is (160, 81).
export const ORBIT = { cx: 160, cy: 96, rx: 98, ry: 29, rotation: -19.5 } as const;
export const HEART = { x: 160, y: 81 } as const;
export const WORLD = { x: 251.5, y: 65.5 } as const;

export const PLATINUM = "#D6DCE4";
export const NIGHT = "#0B0710";
export const CRIMSON = "#E0314A";
// The family's colours (Vonn, Dec 4). A branch's colour lives only in its heart and its world.
export const FAMILY_COLOURS = Object.fromEntries(Object.entries(FAMILY_INFO).map(([branch, info]) => [branch, info.colour])) as Record<FamilyBranch, string>;
// The five worlds that ride Eternal's orbit, in the boot's and the screensaver's order (crimson first: Core's).
export const WORLD_ORDER: readonly FamilyBranch[] = ["core", "aincrad", "log-pose", "netrunner", "jarvis"];
export const FAMILY_NAMES: Record<FamilyBranch, string> = {
  eternal: "Eternal", core: "Core", aincrad: "Aincrad", "log-pose": "Log Pose", netrunner: "Netrunner", jarvis: "Jarvis",
};

const ROT = (ORBIT.rotation * Math.PI) / 180;
export function orbitPoint(t: number): { x: number; y: number } {
  const x = ORBIT.rx * Math.cos(t), y = ORBIT.ry * Math.sin(t);
  return { x: ORBIT.cx + x * Math.cos(ROT) - y * Math.sin(ROT), y: ORBIT.cy + x * Math.sin(ROT) + y * Math.cos(ROT) };
}
export const isFront = (t: number) => Math.sin(t) > 0;
// The world's angle on the orbit (where (251.5, 65.5) lies): the progress ring starts and ends there.
export const WORLD_T = (() => {
  const dx = WORLD.x - ORBIT.cx, dy = WORLD.y - ORBIT.cy;
  const x = dx * Math.cos(-ROT) - dy * Math.sin(-ROT), y = dx * Math.sin(-ROT) + dy * Math.cos(-ROT);
  return Math.atan2(y / ORBIT.ry, x / ORBIT.rx);
})();

const f = (value: number) => (Math.round(value * 100) / 100).toString();

// One half of the orbit as a path (front: the near half, sin t > 0), running the way the progress ring fills.
export function orbitHalf(front: boolean): string {
  const a = orbitPoint(front ? 0 : Math.PI), b = orbitPoint(front ? Math.PI : 2 * Math.PI);
  return `M${f(a.x)},${f(a.y)} A${ORBIT.rx},${ORBIT.ry} ${ORBIT.rotation} 0 1 ${f(b.x)},${f(b.y)}`;
}

// The progress ring: how much of the orbit, as stroke-dasharray on a path with pathLength="100".
export function orbitDash(progress: number): string {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return `${f(p * 100)} ${f(100 - p * 100 + 0.01)}`;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

// SVG ids must be unique per document: every id (and every url(#id) that points at it) gets the prefix.
export function prefixIds(svg: string, prefix: string): string {
  return svg.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`);
}

export type FamilyMarkOptions = {
  id: string;
  world?: boolean;          // draw the branch's world (Eternal has none)
  progress?: number;        // 0..1: the orbit fills with crimson from Core's world, clockwise (OrbitProgress)
  progressColour?: string;
  progressOffset?: number;  // turns the filled arc's start round the orbit (unknown progress)
  heart?: boolean;          // false: the lock is left without its heart (the boot lights the heart itself)
};

// The progress fill rides each half of the orbit: the far half under the lock, the near half over it. The ring starts
// at Core's world (on the near half's far right, at WORLD_T) and runs the way the worlds travel.
function progressHalf(front: boolean, progress: number, colour: string, offset: number): string {
  // Turns of the orbit each half covers, from the world: near half [0, w0) then far, then the near half's rest.
  const start = ((WORLD_T + offset * 2 * Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  const p = clamp01(progress), spans: Array<[number, number]> = [];
  // Arc from `start` to `start + p` turns, split at the half boundaries (0 and pi).
  let a = start, left = p * 2 * Math.PI;
  while (left > 1e-6) {
    const halfEnd = a < Math.PI ? Math.PI : 2 * Math.PI, step = Math.min(left, halfEnd - a);
    const isFrontSpan = a < Math.PI;
    if (isFrontSpan === front) spans.push([a, a + step]);
    left -= step; a = (a + step) % (2 * Math.PI);
  }
  // Each span in short arcs (a quarter turn at most): an arc between nearly opposite points is ambiguous in SVG.
  return spans.map(([s, e]) => {
    const steps = Math.max(1, Math.ceil((e - s) / (Math.PI / 2))), p0 = orbitPoint(s);
    let d = `M${f(p0.x)},${f(p0.y)}`;
    for (let i = 1; i <= steps; i++) { const p = orbitPoint(s + ((e - s) * i) / steps); d += ` A${ORBIT.rx},${ORBIT.ry} ${ORBIT.rotation} 0 1 ${f(p.x)},${f(p.y)}`; }
    return `<path d="${d}" fill="none" stroke="${colour}" stroke-width="7.2" stroke-linecap="round"/>`;
  }).join("");
}

// A family mark's SVG (the 2.5D lock, viewBox 0 0 320 230) with optional progress and without its heart or world.
export function familyMarkSvg(branch: FamilyBranch, options: FamilyMarkOptions): string {
  const p = FAMILY_LOCK_PARTS[branch];
  const progress = options.progress, colour = options.progressColour ?? CRIMSON, offset = options.progressOffset ?? 0;
  let body = p.defs + p.back;
  if (progress !== undefined) body += `<g data-core-orbit-progress="${f(clamp01(progress))}" data-core-orbit-dash="${orbitDash(progress)}">${progressHalf(false, progress, colour, offset)}</g>`;
  body += p.lock;
  if (options.heart !== false) body += p.heart;
  body += p.front;
  if (progress !== undefined) body += `<g>${progressHalf(true, progress, colour, offset)}</g>`;
  if (options.world !== false) body += p.world;
  return prefixIds(`${p.open}${body}</svg>`, options.id);
}

export type EmblemStyle = "hero" | "flat" | "mono" | "alone";
// The emblem alone at a display size: the sheets switch to Alone below 48 px.
export function emblemSvg(branch: FamilyBranch, style: EmblemStyle, id: string, sizePx?: number): string {
  const chosen: EmblemStyle = sizePx !== undefined && sizePx < ALONE_BELOW_PX && style === "hero" ? "alone" : style;
  return prefixIds(FAMILY_EMBLEMS[branch][chosen], id);
}

// Core's hero emblem with its world in any family colour (the screensaver repaints it per wall hit).
export function coreEmblemSvg(world = CRIMSON, idPrefix = "ce", light?: string, dark?: string): string {
  const info = Object.values(FAMILY_INFO).find(item => item.colour.toLowerCase() === world.toLowerCase());
  const svg = String(CORE_EMBLEM_TEMPLATE).split("{WORLD_LIGHT}").join(light ?? info?.light ?? world).split("{WORLD_DARK}").join(dark ?? info?.dark ?? world).split("{WORLD}").join(world);
  return prefixIds(svg, idPrefix);
}

export const familyLockSvg = (branch: FamilyBranch, id: string) => prefixIds(FAMILY_LOCKS[branch], id);

const ROMAN: Array<[number, string]> = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export function roman(value: number): string {
  let n = Math.max(0, Math.floor(value)), out = "";
  for (const [size, letters] of ROMAN) while (n >= size) { out += letters; n -= size; }
  return out;
}
// "3.4.2" -> Mark IV, Update 2 (Mark N = 3.N.x; the patch number is the update). Unknown -> undefined.
export function markOf(version: string | undefined): { mark: string; update: number } | undefined {
  const m = /^v?3\.(\d+)\.(\d+)/.exec(String(version ?? "").trim());
  if (!m || Number(m[1]) < 1) return undefined;
  return { mark: `Mark ${roman(Number(m[1]))}`, update: Number(m[2]) };
}
