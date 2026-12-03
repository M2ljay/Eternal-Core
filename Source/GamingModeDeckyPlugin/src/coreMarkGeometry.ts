// Eternal Core (Mark IV form): the family mark's geometry and SVG builders, shared by the marks (coreMarks.tsx), the
// boot sequence (coreBoot*.ts) and the screensaver's tests. Pure: no DOM, no React, no Decky (tests load it alone).
//
// The family mark is drawn on a viewBox of 0 -2 200 200 (docs/eternal/brand/marks/family). Its orbit is an ellipse
// centred on (100, 64), radii 86 x 20, turned -16 degrees; the near (front) half is where sin(t) > 0. Core's world sits
// on the orbit at t = WORLD_T. These numbers are measured from the masters (boot/layers/Lfront.svg, Lback.svg).
import { FAMILY_BRANCH_PARTS, FAMILY_LOCK, CORE_EMBLEM_TEMPLATE, type FamilyBranch } from "./coreMarkArt";

export const MARK_VIEWBOX = "0 -2 200 200";
export const ORBIT = { cx: 100, cy: 64, rx: 86, ry: 20, rotation: -16 } as const;
export const HEART = { x: 100, y: 57.6 } as const;
export const WORLD_T = 0.4887;
export const WORLD_RADIUS = 8.5;

export const PLATINUM = "#D6DCE4";
export const NIGHT = "#0B0710";
export const CRIMSON = "#E0314A";
// The family's colours (design guide, Mark IV form). A branch's colour lives only in its heart and its world.
export const FAMILY_COLOURS: Record<FamilyBranch, string> = {
  eternal: "#FF4FB4", core: "#E0314A", aincrad: "#8B6CFF", "log-pose": "#FF8A1F", netrunner: "#8CE43A", jarvis: "#39D0FF",
};
// The five worlds that ride Eternal's orbit, in the boot's and the screensaver's order (crimson first: Core's).
export const WORLD_ORDER: readonly FamilyBranch[] = ["core", "aincrad", "log-pose", "netrunner", "jarvis"];
export const FAMILY_NAMES: Record<FamilyBranch, string> = {
  eternal: "Eternal", core: "Core", aincrad: "Aincrad", "log-pose": "Log Pose", netrunner: "Netrunner", jarvis: "Jarvis",
};

const ROT = (ORBIT.rotation * Math.PI) / 180;

export function orbitPoint(t: number, scale = 1): { x: number; y: number } {
  const x = ORBIT.rx * scale * Math.cos(t), y = ORBIT.ry * scale * Math.sin(t);
  return { x: ORBIT.cx + x * Math.cos(ROT) - y * Math.sin(ROT), y: ORBIT.cy + x * Math.sin(ROT) + y * Math.cos(ROT) };
}
export const isFront = (t: number) => Math.sin(t) > 0;
// Nearer worlds are larger: 0.75 at the back, 1 at the front.
export const depthScale = (t: number) => 0.75 + 0.25 * (Math.sin(t) + 1) / 2;

const f = (value: number) => (Math.round(value * 100) / 100).toString();

// The whole orbit as one path that starts (and ends) at t0 and runs the way the worlds travel (increasing t).
export function orbitPath(t0 = WORLD_T, scale = 1): string {
  const a = orbitPoint(t0, scale), b = orbitPoint(t0 + Math.PI, scale);
  const arc = (p: { x: number; y: number }) => `A${f(ORBIT.rx * scale)},${f(ORBIT.ry * scale)} ${ORBIT.rotation} 0 1 ${f(p.x)},${f(p.y)}`;
  return `M${f(a.x)},${f(a.y)} ${arc(b)} ${arc(a)}`;
}

// The progress ring: how much of the orbit, as stroke-dasharray on a path with pathLength="100".
export function orbitDash(progress: number): string {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return `${f(p * 100)} ${f(100 - p * 100 + 0.01)}`;
}

// SVG ids must be unique per document: every id (and every url(#id) that points at it) gets the prefix.
export function prefixIds(svg: string, prefix: string): string {
  return svg.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`);
}

const MASK = (id: string, inner: string) =>
  `<mask id="${id}" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><rect x="-60" y="-60" width="320" height="320" fill="#fff"/>${inner}</mask>`;

export type FamilyMarkOptions = {
  id: string;
  lock?: string;            // the platinum (another colour for a one-colour mark)
  world?: boolean;          // draw the branch's world (Eternal has none)
  progress?: number;        // 0..1: the orbit fills with crimson from Core's world (OrbitProgress)
  progressColour?: string;
  heart?: boolean;          // false: the socket is left empty (the boot lights the heart itself)
};

// A family mark's inner SVG (no <svg> wrapper), built from the masters' parts.
export function familyMarkBody(branch: FamilyBranch, options: FamilyMarkOptions): string {
  const p = FAMILY_BRANCH_PARTS[branch], id = options.id, lock = options.lock ?? PLATINUM;
  const k = `${id}k`, b = `${id}b`;
  let body = `<defs>${MASK(k, FAMILY_LOCK.lockCut + p.socket)}${MASK(b, FAMILY_LOCK.backMask)}`;
  const progress = options.progress;
  if (progress !== undefined) {
    // The fill: the orbit's own band in crimson, shown only along the first `progress` of the orbit.
    body += `<mask id="${id}p" maskUnits="userSpaceOnUse" x="-60" y="-60" width="320" height="320"><path d="${orbitPath()}" pathLength="100" fill="none" stroke="#fff" stroke-width="16" stroke-dasharray="${orbitDash(progress)}" data-core-orbit-progress="${f(Math.max(0, Math.min(1, progress)))}"/></mask>`;
  }
  body += `</defs>`;
  const back = `<path d="${FAMILY_LOCK.back}" fill="${lock}" mask="url(#${b})"/>`;
  const front = `<path d="${FAMILY_LOCK.front}" fill="${lock}"/>`;
  const fill = options.progressColour ?? CRIMSON;
  body += back;
  if (progress !== undefined) body += `<g mask="url(#${id}p)"><path d="${FAMILY_LOCK.back}" fill="${fill}" mask="url(#${b})"/></g>`;
  body += `<path d="${FAMILY_LOCK.lock}" fill="${lock}" mask="url(#${k})"/>`;
  if (options.heart !== false) body += p.heart;
  body += front;
  if (progress !== undefined) body += `<g mask="url(#${id}p)"><path d="${FAMILY_LOCK.front}" fill="${fill}"/></g>`;
  if (options.world !== false) body += p.world;
  return body;
}

export function familyMarkSvg(branch: FamilyBranch, options: FamilyMarkOptions): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VIEWBOX}">${familyMarkBody(branch, options)}</svg>`;
}

// Core's emblem (housing, reactor, orbit) with its world in any colour (the screensaver repaints it per wall hit).
export function coreEmblemSvg(world = CRIMSON, idPrefix = "ce"): string {
  return prefixIds(CORE_EMBLEM_TEMPLATE.replace("{WORLD}", world), idPrefix);
}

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
