import { FAMILY_BRANCHES, FAMILY_HEARTS, FAMILY_INFO, type FamilyBranch } from "./coreMarkArt";

// Eternal Core (Mark IV form, 3.5 preview): the family wordmarks (docs/eternal/brand/gemini-wordmarks-2026-12-05.txt).
// One geometric alphabet on a 100-unit cap height with a 14-unit stroke, platinum lettering, and each branch's locked
// 2.5D heart set inside one signature letter. The hearts are the family sheets' own (FAMILY_HEARTS, generated from
// gemini-family-sheets-2026-12-04.html); where a letter is the heart's setting, the parts the letter replaces are
// dropped from the same markup (Aincrad keeps the visor, Log Pose the three domes, Jarvis the five bars).
// Pure: no DOM, no React. coreMarks.tsx wraps it as FamilyWordmark.

export type WordmarkFinish = "metal" | "flat" | "mono-white" | "mono-black";
export type WordmarkOptions = { height?: number; finish?: WordmarkFinish; tracking?: number; idPrefix?: string };

export const WORDMARK_CAP = 100;
export const WORDMARK_STROKE = 14;
export const WORDMARK_TRACKING = 24;
export const WORDMARK_PADDING = 6;
export const WORDMARK_FINISHES: readonly WordmarkFinish[] = ["metal", "flat", "mono-white", "mono-black"];

export type WordmarkGlyph = { w: number; d: string };
export const WORDMARK_ALPHABET: Record<string, WordmarkGlyph> = {
  A: { w: 78, d: "M0,100 L31,0 L47,0 L78,100 L61,100 L54,76 L24,76 L17,100 Z M28,62 L50,62 L39,22 Z" },
  // The A whose crossbar is the heart (Eternal, Jarvis).
  A_OPEN: { w: 80, d: "M0,100 L32,0 L48,0 L80,100 L63,100 L40,22 L17,100 Z" },
  C: { w: 72, d: "M72,22 L59,28 C54,19 46,14 36,14 C21,14 14,27 14,50 C14,73 21,86 36,86 C46,86 54,81 59,72 L72,78 C64,92 52,100 36,100 C13,100 0,82 0,50 C0,18 13,0 36,0 C52,0 64,8 72,22 Z" },
  D: { w: 74, d: "M0,0 L35,0 C59,0 74,17 74,50 C74,83 59,100 35,100 L0,100 Z M15,14 L15,86 L34,86 C50,86 59,74 59,50 C59,26 50,14 34,14 Z" },
  E: { w: 62, d: "M0,0 L62,0 L62,14 L15,14 L15,43 L54,43 L54,57 L15,57 L15,86 L62,86 L62,100 L0,100 Z" },
  G: { w: 76, d: "M75,20 L62,27 C57,18 49,14 38,14 C22,14 15,27 15,50 C15,73 23,86 39,86 C52,86 60,79 61,64 L39,64 L39,50 L76,50 L76,61 C76,86 61,100 38,100 C13,100 0,82 0,50 C0,18 13,0 38,0 C54,0 67,7 75,20 Z" },
  I: { w: 20, d: "M3,0 L17,0 L17,100 L3,100 Z" },
  J: { w: 58, d: "M43,0 L58,0 L58,66 C58,88 45,100 25,100 C12,100 3,95 0,89 L8,77 C12,83 18,86 25,86 C36,86 43,79 43,65 Z" },
  L: { w: 58, d: "M0,0 L15,0 L15,86 L58,86 L58,100 L0,100 Z" },
  N: { w: 74, d: "M0,0 L15,0 L59,72 L59,0 L74,0 L74,100 L59,100 L15,28 L15,100 L0,100 Z" },
  O: { w: 78, d: "M39,0 C64,0 78,18 78,50 C78,82 64,100 39,100 C14,100 0,82 0,50 C0,18 14,0 39,0 Z M39,14 C22,14 15,27 15,50 C15,73 22,86 39,86 C56,86 63,73 63,50 C63,27 56,14 39,14 Z" },
  P: { w: 68, d: "M0,0 L39,0 C57,0 68,11 68,30 C68,49 57,60 39,60 L15,60 L15,100 L0,100 Z M15,14 L15,46 L38,46 C48,46 53,40 53,30 C53,20 48,14 38,14 Z" },
  R: { w: 72, d: "M0,0 L39,0 C57,0 68,11 68,29 C68,44 60,53 47,56 L72,100 L55,100 L32,58 L15,58 L15,100 L0,100 Z M15,14 L15,45 L38,45 C48,45 53,39 53,29 C53,20 48,14 38,14 Z" },
  S: { w: 66, d: "M62,15 L51,25 C46,18 40,14 32,14 C22,14 16,19 16,27 C16,35 22,38 35,42 C53,47 66,54 66,72 C66,89 52,100 32,100 C17,100 5,94 0,83 L12,73 C17,82 24,86 33,86 C44,86 51,81 51,73 C51,64 44,60 30,56 C13,51 1,44 1,28 C1,11 14,0 33,0 C46,0 56,5 62,15 Z" },
  T: { w: 68, d: "M0,0 L68,0 L68,14 L41.5,14 L41.5,100 L26.5,100 L26.5,14 L0,14 Z" },
  U: { w: 74, d: "M0,0 L15,0 L15,61 C15,78 23,86 37,86 C51,86 59,78 59,61 L59,0 L74,0 L74,62 C74,87 60,100 37,100 C14,100 0,87 0,62 Z" },
  V: { w: 78, d: "M0,0 L17,0 L39,77 L61,0 L78,0 L47,100 L31,100 Z" },
  " ": { w: 34, d: "" },
};

// Where each branch's heart sits: the word, the letter that holds it (index into the word), the glyph drawn there, and
// the heart's transform in that glyph's 100-unit box.
export type WordmarkPlacement = { word: string; accentIndex: number; glyph: string; x: number; y: number; scale: number };
export const WORDMARK_PLACEMENTS: Record<FamilyBranch, WordmarkPlacement> = {
  eternal: { word: "ETERNAL", accentIndex: 5, glyph: "A_OPEN", x: 40, y: 72, scale: 1 },
  core: { word: "CORE", accentIndex: 1, glyph: "O", x: 39, y: 50, scale: 0.96 },
  aincrad: { word: "AINCRAD", accentIndex: 4, glyph: "R", x: 34, y: 31, scale: 1.1 },
  "log-pose": { word: "LOG POSE", accentIndex: 5, glyph: "O", x: 39, y: 49, scale: 1.45 },
  netrunner: { word: "NETRUNNER", accentIndex: 4, glyph: "U", x: 37, y: 44, scale: 0.8 },
  jarvis: { word: "JARVIS", accentIndex: 1, glyph: "A_OPEN", x: 40, y: 79, scale: 0.84 },
};

const METAL_STOPS: [number, string][] = [[0, "#FFFFFF"], [38, "#E4EBF4"], [72, "#B8C4D4"], [100, "#8795A8"]];
const FLAT_FILL = "#D6DCE4";
// 3.4.24 (Vonn's TV review D): Aincrad is purple (Kirito's photon sword), not PlayStation's blue.
const AINCRAD_VISOR_BASE = "#350C52";

// The leaf elements of a heart (the sheets' hearts are one <g> of self-closing elements).
const leaves = (heart: string): string[] => heart.match(/<[a-z]+\b[^>]*\/>/g) ?? [];
const group = (parts: string[]) => `<g>${parts.join("")}</g>`;
const swapMono = (svg: string) => svg.replace(/#(FFFFFF|000000)\b/g, (_m, hex: string) => (hex === "FFFFFF" ? "#000000" : "#FFFFFF"));

type HeartStyle = "hero" | "flat" | "mono";
// The heart as it sits inside its letter: the family sheets' heart (onDark for the metal finish), reduced where the
// letter itself is the setting.
export function wordmarkHeart(branch: FamilyBranch, style: HeartStyle): string {
  const source = FAMILY_HEARTS[branch][style === "hero" ? "onDark" : style];
  const parts = leaves(source);
  if (branch === "aincrad") {
    // The visor only (no helmet shell): visor, then (hero) its glow lens, then the highlight.
    const visorIndex = parts.findIndex((p) => p.includes("M -14.2,-6.4"));
    if (visorIndex < 0) throw new Error("aincrad heart: visor not found");
    const visor = parts.slice(visorIndex);
    if (style === "hero") visor[0] = visor[0].replace(/fill="#210833"/, `fill="${AINCRAD_VISOR_BASE}"`);
    if (style === "flat") visor[0] = visor[0].replace(/fill="#C16BFF"/, `fill="${FAMILY_INFO.aincrad.colour}"`);
    // One colour: the shell was the white field round a black visor; alone, the visor is the white shape.
    if (style === "mono") return swapMono(group(visor));
    return group(visor);
  }
  if (branch === "log-pose") {
    // The three domes only: the letter O is the bezel. Every bezel ring is a circle centred on 0,0.
    return group(parts.filter((p) => !/^<circle cx="0" cy="0"/.test(p)));
  }
  if (branch === "jarvis") {
    // The five bars and the filament, without the backing disc, its ring and the baseline.
    return group(parts.filter((p) => p.startsWith("<rect")));
  }
  return group(parts);
}

const num = (value: number) => String(Math.round(value * 100) / 100);

export function wordmarkWidthUnits(branch: FamilyBranch, tracking = WORDMARK_TRACKING): number {
  const place = WORDMARK_PLACEMENTS[branch];
  const chars = [...place.word];
  const widths = chars.map((ch, i) => WORDMARK_ALPHABET[i === place.accentIndex ? place.glyph : ch].w);
  return widths.reduce((sum, w) => sum + w, 0) + tracking * (chars.length - 1) + WORDMARK_PADDING * 2;
}

// A standalone SVG of the branch's wordmark. `height` is the SVG's rendered height in px (cap height is 100/112 of
// it); the width follows. `idPrefix` makes the gradient id unique where several wordmarks share one DOM.
export function buildFamilyWordmarkSvg(branch: FamilyBranch, options: WordmarkOptions = {}): string {
  const place = WORDMARK_PLACEMENTS[branch];
  if (!place) throw new Error(`unknown family branch: ${String(branch)}`);
  const finish: WordmarkFinish = options.finish ?? "metal";
  const tracking = options.tracking ?? WORDMARK_TRACKING;
  const height = options.height ?? 24;
  const prefix = options.idPrefix ?? "";
  const pad = WORDMARK_PADDING;
  const vbW = wordmarkWidthUnits(branch, tracking), vbH = WORDMARK_CAP + pad * 2;
  const width = height * vbW / vbH;
  const gradientId = `${prefix}cwm-metal-${branch}`;
  const fill = finish === "metal" ? `url(#${gradientId})` : finish === "flat" ? FLAT_FILL : finish === "mono-white" ? "#FFFFFF" : "#000000";
  const heartStyle: HeartStyle = finish === "metal" ? "hero" : finish === "flat" ? "flat" : "mono";
  let heart = wordmarkHeart(branch, heartStyle);
  if (finish === "mono-black") heart = swapMono(heart);

  let x = pad, letters = "", heartAt = "";
  [...place.word].forEach((ch, i) => {
    const accent = i === place.accentIndex;
    const glyph = WORDMARK_ALPHABET[accent ? place.glyph : ch];
    if (!glyph) throw new Error(`wordmark: no glyph for ${JSON.stringify(ch)}`);
    if (glyph.d) letters += `<path transform="translate(${num(x)} ${pad})" d="${glyph.d}"/>`;
    if (accent) heartAt = `<g data-wordmark-heart="${branch}" transform="translate(${num(x + place.x)} ${num(pad + place.y)}) scale(${place.scale})">${heart}</g>`;
    x += glyph.w + tracking;
  });
  const defs = finish === "metal"
    ? `<defs><linearGradient id="${gradientId}" gradientUnits="userSpaceOnUse" x1="0" y1="${pad}" x2="0" y2="${pad + WORDMARK_CAP}">` +
      METAL_STOPS.map(([offset, colour]) => `<stop offset="${offset}%" stop-color="${colour}"/>`).join("") + "</linearGradient></defs>"
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${num(width)}" height="${num(height)}" viewBox="0 0 ${num(vbW)} ${vbH}" data-wordmark="${branch}" data-wordmark-finish="${finish}">` +
    `${defs}<g fill="${fill}" fill-rule="evenodd">${letters}</g>${heartAt}</svg>`;
}

export const WORDMARK_BRANCHES = FAMILY_BRANCHES;
