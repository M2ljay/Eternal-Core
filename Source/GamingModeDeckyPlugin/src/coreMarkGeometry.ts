// Eternal Core (Mark V, 3.5): the family's geometry and SVG builders, shared by the marks (coreMarks.tsx), the boot
// sequence (coreBoot*.ts) and the tests. Pure: no DOM, no React, no Decky (tests load it alone).
//
// The art is the Mark V console family (docs/eternal/brand/mark-v-brand-master-v6.3.html, generated into
// coreMarkArt.ts). Two levels of mark (docs/eternal/brand/README.md):
// - the family mark: the open platinum keyhole (the locked core-reference trace, core-reference-trace-spec.md) with the
//   branch's heart in its head, its orbit at -26.76 degrees and its world (viewBox 0 0 256 256): boot, About, the update
//   ring, the app icon;
// - the standalone orb: the heart in its platinum bezel with its ring at -19.5 degrees, or the micro-alone orb (no ring,
//   heavier) below 64 px: Quick Access, the top bar, glyphs, the screensaver.
import { ALONE_BELOW_PX, CORE_EMBLEM_TEMPLATE, FAMILY_EMBLEMS, FAMILY_INFO, FAMILY_LOCK_PARTS, KEYHOLE_ORBIT, KEYHOLE_WORLD, UPDATE_RING, type FamilyBranch } from "./coreMarkArt";

export const MARK_VIEWBOX = "0 0 256 256";
export const EMBLEM_VIEWBOX = "0 0 256 256";
export { ALONE_BELOW_PX };
// The keyhole's orbit centre line: an ellipse on (128.32, 142.47), radii 107.21 x 40.25, turned -26.76 degrees about
// its centre (the master's update ring). Its world sits at (223.4, 97.71); the heart's centre is (128, 98).
export const ORBIT = { cx: KEYHOLE_ORBIT.cx, cy: KEYHOLE_ORBIT.cy, rx: KEYHOLE_ORBIT.rx, ry: KEYHOLE_ORBIT.ry, rotation: KEYHOLE_ORBIT.rotation } as const;
export const HEART = { x: 128, y: 98 } as const;
export const WORLD = { x: KEYHOLE_WORLD.x, y: KEYHOLE_WORLD.y } as const;

export const PLATINUM = "#D6DCE4";
export const NIGHT = "#0B0710";
export const CRIMSON = "#E0314A";
// The family's colours (brand master v6.3). A branch's colour lives only in its heart, its beam and its world.
export const FAMILY_COLOURS = Object.fromEntries(Object.entries(FAMILY_INFO).map(([branch, info]) => [branch, info.colour])) as Record<FamilyBranch, string>;
// The six worlds that ride Eternal's orbit, in the boot's and the screensaver's order (crimson first: Core's).
export const WORLD_ORDER: readonly FamilyBranch[] = ["core", "aincrad", "sunny", "netrunner", "jarvis", "latveria"];
export const FAMILY_NAMES = Object.fromEntries(Object.entries(FAMILY_INFO).map(([branch, info]) => [branch, info.name])) as Record<FamilyBranch, string>;

const ROT = (ORBIT.rotation * Math.PI) / 180;
export function orbitPoint(t: number): { x: number; y: number } {
  const x = ORBIT.rx * Math.cos(t), y = ORBIT.ry * Math.sin(t);
  return { x: ORBIT.cx + x * Math.cos(ROT) - y * Math.sin(ROT), y: ORBIT.cy + x * Math.sin(ROT) + y * Math.cos(ROT) };
}
export const isFront = (t: number) => Math.sin(t) > 0;
// The world's angle on the orbit.
export const WORLD_T = KEYHOLE_WORLD.t;

const f = (value: number) => (Math.round(value * 100) / 100).toString();

// One half of the orbit as a path (front: the near half, sin t > 0).
export function orbitHalf(front: boolean): string {
  const a = orbitPoint(front ? 0 : Math.PI), b = orbitPoint(front ? Math.PI : 2 * Math.PI);
  return `M${f(a.x)},${f(a.y)} A${ORBIT.rx},${ORBIT.ry} ${ORBIT.rotation} 0 1 ${f(b.x)},${f(b.y)}`;
}

// How much of the ring, as stroke-dasharray on a path with pathLength="100" (kept as a data attribute for tests).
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
  world?: boolean;          // draw the branch's world (Eternal has none, by design)
  progress?: number;        // 0..1: Core's update ring (v6): crimson sweeps the front half, then the back
  progressColour?: string;
  progressOffset?: number;  // unknown progress: a short arc travels round the ring, starting this far round it
  heart?: boolean;          // false: the keyhole is left without its heart
};

// The update ring's progress spans on the ring's loop (0..1: the front half first, then the back), as
// [half, start, length] in path units of each half's centre line.
export function ringSpans(progress: number, offset?: number): Array<{ front: boolean; start: number; length: number }> {
  const half = UPDATE_RING.halfLength, out: Array<{ front: boolean; start: number; length: number }> = [];
  const add = (a: number, b: number) => {
    for (const [lo, hi, front] of [[0, 0.5, true], [0.5, 1, false]] as const) {
      const s = Math.max(a, lo), e = Math.min(b, hi);
      if (e - s > 1e-6) out.push({ front, start: Math.round((s - lo) * 2 * half * 100) / 100, length: Math.round((e - s) * 2 * half * 100) / 100 });
    }
  };
  if (offset === undefined) { add(0, clamp01(progress)); return out; }
  const a = ((offset % 1) + 1) % 1, len = clamp01(progress), b = a + len;
  if (b <= 1) add(a, b); else { add(a, 1); add(0, b - 1); }
  return out;
}

function ringStroke(span: { start: number; length: number }, front: boolean, colour: string): string {
  const offset = span.start > 0 ? ` stroke-dashoffset="${f(-span.start)}"` : "";
  return `<g transform="${UPDATE_RING.lineTransform}"><path d="${front ? UPDATE_RING.frontLine : UPDATE_RING.backLine}" fill="none" stroke="${colour}" stroke-width="${UPDATE_RING.width}" stroke-linecap="round" stroke-dasharray="${f(span.length)} 600"${offset}/></g>`;
}
const intoGroup = (group: string, inner: string) => inner ? group.replace(/<\/g>$/, `${inner}</g>`) : group;

// Core's update ring (the master's buildUpdateRingSVG): the continuous chrome track stays whole at every percentage.
export function updateRingSvg(progress: number, id: string, colour = UPDATE_RING.colour, offset?: number): string {
  const r = UPDATE_RING, spans = ringSpans(progress, offset);
  const back = spans.filter(s => !s.front).map(s => ringStroke(s, false, colour)).join(""), front = spans.filter(s => s.front).map(s => ringStroke(s, true, colour)).join("");
  const body = r.defs + intoGroup(r["orbit-back"], back) + r["stem-glow"] + r["keyhole-frame"] + r.heart + intoGroup(r["orbit-front"], front) + r.world;
  return prefixIds(`${r.open}<g data-core-orbit-progress="${f(clamp01(progress))}" data-core-orbit-dash="${orbitDash(progress)}"></g>${body}</svg>`, id);
}

// A family mark's SVG (the keyhole hero, viewBox 0 0 256 256); with progress it is Core's update ring.
export function familyMarkSvg(branch: FamilyBranch, options: FamilyMarkOptions): string {
  if (options.progress !== undefined) return updateRingSvg(options.progress, options.id, options.progressColour ?? CRIMSON, options.progressOffset);
  const p = FAMILY_LOCK_PARTS[branch];
  const body = p.defs + p["orbit-back"] + p["stem-glow"] + p["keyhole-frame"] + (options.heart === false ? "" : p.heart) + p["orbit-front"] + (options.world === false ? "" : p.world);
  return prefixIds(`${p.open}${body}</svg>`, options.id);
}

export type EmblemStyle = "hero" | "flat" | "mono" | "alone" | "micro";
// The orb at a display size: below 64 px the hero, flat and alone orbs become the micro-alone orb (Vonn, 13 Dec 2026).
export const emblemStyleAt = (style: EmblemStyle, sizePx?: number): EmblemStyle =>
  sizePx !== undefined && sizePx < ALONE_BELOW_PX && (style === "hero" || style === "flat" || style === "alone") ? "micro" : style;
export function emblemSvg(branch: FamilyBranch, style: EmblemStyle, id: string, sizePx?: number): string {
  return prefixIds(FAMILY_EMBLEMS[branch][emblemStyleAt(style, sizePx)], id);
}

// Core's hero orb with its world in any family colour (the screensaver repaints it per wall hit).
export function coreEmblemSvg(world = CRIMSON, idPrefix = "ce", light?: string, dark?: string): string {
  const info = Object.values(FAMILY_INFO).find(item => item.colour.toLowerCase() === world.toLowerCase());
  const svg = String(CORE_EMBLEM_TEMPLATE).split("{WORLD_LIGHT}").join(light ?? info?.light ?? world).split("{WORLD_DARK}").join(dark ?? info?.dark ?? world).split("{WORLD}").join(world);
  return prefixIds(svg, idPrefix);
}

export const familyLockSvg = (branch: FamilyBranch, id: string) => familyMarkSvg(branch, { id });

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
