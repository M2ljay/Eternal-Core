// Eternal Core (Mark IV form, 3.4.6): builds Core's mark modules from the brand masters in docs/eternal/brand.
//
//   node tools/gen-core-marks.mjs          writes every target below
//   node tools/gen-core-marks.mjs --check  fails if any target is out of date (tests/coreForm.test.mjs runs it)
//
// The masters (Vonn, Dec 4) are working pages, and their own functions draw everything here; nothing is redrawn:
// - gemini-family-sheets-2026-12-04.html: heartMarkup(), buildEmblemSVG(), buildDepthLockSVG() for the six branches
//   and every variant (Hero, Flat, One colour, Family mark, Alone; Alone below 48 px).
// - gemini-boot-sequence-2026-12-04.html: the boot's 1600 x 900 stage (its defs and scene) and the worlds' starting
//   angles. Its renderBoot() timeline is ported to src/coreBootTimeline.ts (tests pin the numbers).
// - src/coreStarfield.ts: the one starfield generator. It is transpiled into the screensaver's marks.js (a classic
//   script), and its first stars are written into the agent's BootPreludeArt.cs, so all three draw the same field.
//
// Targets: src/coreMarkArt.ts, screensaver/marks.js, screensaver/core-display.woff, the agent's BootPreludeArt.cs, and
// the SVG exports in docs/eternal/brand/marks/2.5d (what the icon renderer and people outside the code use).
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const brand = join(plugin, "..", "..", "docs", "eternal", "brand");
const SHEETS = "gemini-family-sheets-2026-12-04.html";
const BOOT = "gemini-boot-sequence-2026-12-04.html";
// Core's ids (the code's) for the sheets' ids.
const IDS = { eternal: "eternal", core: "core", aincrad: "aincrad", logpose: "log-pose", netrunner: "netrunner", jarvis: "jarvis" };
export const ALONE_BELOW_PX = 48;
// 3.4.14 (3.4.13 tour 55: at 24 to 28 px Jarvis's Alone emblem, the voice core in its bezel, read as a sparkle orb on
// the TV): below GLYPH_BELOW_PX a branch with a glyph draws its heart's own bars large, filling GLYPH_FILL of the box,
// with no bezel. Only Jarvis has one (its heart is bars; the other hearts keep Alone).
export const GLYPH_BELOW_PX = 32;
export const GLYPH_FILL = 0.88;
const GLYPH_BRANCHES = ["jarvis"];
// Ids carry the branch and the variant (eRing-core-hero, dPlatHead-core-lock), so several marks in one DOM never collide;
// coreMarkGeometry.prefixIds adds a per-instance prefix on top where one mark is shown more than once.
export const uid = (branch, variant) => `${branch}-${variant}`;

const read = (path) => readFileSync(join(brand, path), "utf8").replace(/\r\n/g, "\n");

// A standalone SVG: viewBox and explicit width and height (Steam's image loader needs a size), xmlns first.
export function standalone(svg, width, height) {
  const open = /^<svg[^>]*>/.exec(svg)[0], viewBox = /viewBox="([^"]+)"/.exec(open)[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">` + svg.slice(open.length);
}
// Flat and One colour use no gradient and no filter: their <defs> go.
const noDefs = (svg) => svg.replace(/<defs>.*?<\/defs>/s, "");

// Tidy one SVG string: no comments, no layout whitespace, no sheet-only attributes. Drawing is unchanged.
export function tidy(svg) {
  return svg.replace(/<!--.*?-->/gs, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").replace(/\s+(\/?>)/g, "$1")
    .replace(/ class="fit-svg"/g, "").replace(/ aria-label="[^"]*"/g, "").trim();
}

// Drop every gradient, filter or clip path the drawing never references (Alone has no orbit or world; Eternal has
// no world), then an empty <defs>. Drawing is unchanged.
export function pruneDefs(svg) {
  let out = svg;
  for (const m of [...svg.matchAll(/<(linearGradient|radialGradient|filter|clipPath)\b[^>]*\bid="([^"]+)"[^>]*>.*?<\/\1>/gs)]) {
    const id = m[2], rest = out.replace(m[0], "");
    if (!rest.includes(`url(#${id})`) && !rest.includes(`href="#${id}"`)) out = rest;
  }
  return out.replace(/<defs><\/defs>/g, "").replace(/<defs\/>/g, "");
}

// The sheets' own functions, run as written (the slice between their BRANCHES table and the page's DOM code).
export function loadSheets() {
  const html = read(SHEETS);
  const start = html.indexOf("const BRANCHES = ["), end = html.indexOf("const tabsEl");
  if (start < 0 || end < start) throw new Error("family sheets: functions not found");
  const api = new Function(`${html.slice(start, end)}\nreturn { BRANCHES, heartMarkup, buildEmblemSVG, buildDepthLockSVG };`)();
  if (api.BRANCHES.map((b) => b.id).join() !== Object.keys(IDS).join()) throw new Error("family sheets: unexpected branches");
  return api;
}

// The top-level elements of an SVG body, in order (the masters nest only <g>, <svg> and leaf elements).
export function topLevel(body) {
  const out = [];
  let i = 0;
  while (i < body.length) {
    const open = body.indexOf("<", i);
    if (open < 0) break;
    const tag = /^<([a-zA-Z]+)/.exec(body.slice(open))?.[1];
    if (!tag) throw new Error(`unexpected markup at ${open}`);
    const close = body.indexOf(">", open);
    if (body[close - 1] === "/") { out.push(body.slice(open, close + 1)); i = close + 1; continue; }
    let depth = 0, j = open;
    const re = new RegExp(`<${tag}[\\s>]|</${tag}>`, "g");
    re.lastIndex = open;
    for (let m; (m = re.exec(body));) {
      if (m[0].startsWith("</")) depth--; else if (body[body.indexOf(">", m.index) - 1] !== "/") depth++;
      if (depth === 0) { j = m.index + m[0].length; break; }
    }
    out.push(body.slice(open, j)); i = j;
  }
  return out;
}

// The glyph: the heart's flat drawing (the sheets' heartMarkup, "flat"), unchanged, scaled about its centre so its bars'
// box fills GLYPH_FILL of a 180-unit square. The box is read from the drawing's own rects, so it follows the master.
export function glyphSvg(flatHeart) {
  const rects = [...flatHeart.matchAll(/<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1, 5).map(Number));
  if (rects.length < 3) throw new Error("glyph: the heart has no bars");
  const left = Math.min(...rects.map(([x]) => x)), right = Math.max(...rects.map(([x, , w]) => x + w));
  const top = Math.min(...rects.map(([, y]) => y)), bottom = Math.max(...rects.map(([, y, , h]) => y + h));
  const k = Math.round((180 * GLYPH_FILL / Math.max(right - left, bottom - top)) * 1000) / 1000;
  const cx = Math.round(((left + right) / 2) * 1000) / 1000, cy = Math.round(((top + bottom) / 2) * 1000) / 1000;
  return standalone(`<svg viewBox="0 0 180 180"><g transform="translate(90 90) scale(${k}) translate(${-cx} ${-cy})">${flatHeart}</g></svg>`, 180, 180);
}

const svgParts = (svg) => {
  const open = /^<svg[^>]*>/.exec(svg)[0], defs = /<defs>.*?<\/defs>/s.exec(svg)?.[0] ?? "";
  return { open, defs, body: topLevel(svg.slice(open.length, svg.lastIndexOf("</svg>")).replace(defs, "")) };
};

export function familyArt() {
  const { BRANCHES, heartMarkup, buildEmblemSVG, buildDepthLockSVG } = loadSheets();
  const info = {}, hearts = {}, emblems = {}, locks = {}, lockParts = {}, glyphs = {};
  for (const b of BRANCHES) {
    const id = IDS[b.id];
    info[id] = { name: b.name, role: b.role, heart: b.heartName, alone: b.aloneTitle, source: b.source, colour: b.color, light: b.light, dark: b.dark, world: b.hasWorld };
    hearts[id] = { hero: tidy(heartMarkup(b, "hero", false)), onDark: tidy(heartMarkup(b, "hero", true)), flat: tidy(heartMarkup(b, "flat", true)), mono: tidy(heartMarkup(b, "mono", true)) };
    if (GLYPH_BRANCHES.includes(id)) glyphs[id] = glyphSvg(hearts[id].flat);
    emblems[id] = Object.fromEntries(["hero", "flat", "mono", "alone"].map((style) => {
      const svg = standalone(pruneDefs(tidy(buildEmblemSVG(b, style, uid(id, style)))), 180, 180);
      if (style !== "flat" && style !== "mono") return [style, svg];
      const bare = noDefs(svg);
      if (/url\(#/.test(bare)) throw new Error(`${id} ${style}: refers to a removed gradient or filter`);
      return [style, bare];
    }));
    locks[id] = standalone(pruneDefs(tidy(buildDepthLockSVG(b, uid(id, "lock")))), 320, 230);
    // The family mark in the layers the interface animates: the orbit's far half, the platinum lock, the heart's
    // setting, the orbit's near half, the world (Eternal has none).
    const { open, defs, body } = svgParts(locks[id]);
    const [back, lock, heart, front, world = ""] = body;
    if (!back.includes("rotate(-19.5)") || !lock.includes("dSoftDrop") || !heart.includes("dHeartInlay") || !front.includes("rotate(-19.5)") || (b.hasWorld ? !world : world))
      throw new Error(`${id}: unexpected family mark layers`);
    lockParts[id] = { open, defs, back, lock, heart, front, world };
  }
  // The screensaver's emblem: Core's hero emblem with its world repainted per wall hit (the glow stays Core's crimson).
  const core = BRANCHES.find((b) => b.id === "core");
  let template = standalone(tidy(buildEmblemSVG({ ...core, color: "{WORLD}", light: "{WORLD_LIGHT}", dark: "{WORLD_DARK}" }, "hero", uid("core", "saver"))), 180, 180);
  template = template.replace(/(<radialGradient id="eGlow-core-saver".*?<\/radialGradient>)/, (g) => g.replaceAll("{WORLD}", core.color))
    .replace(/(<circle cx="90" cy="90" r="49\.5"[^>]*?)stroke="\{WORLD\}"/, `$1stroke="${core.color}"`);
  if (!template.includes('fill="{WORLD}" opacity="0.4"') || template.includes(`stop-color="{WORLD}" stop-opacity`)) throw new Error("emblem template: world not isolated");
  // Fixed-size renders (128, 64, 32, 16): the sheets switch to Alone below 48 px.
  const sizes = {};
  for (const b of BRANCHES) sizes[IDS[b.id]] = Object.fromEntries([128, 64, 32, 16].map((px) => [px, standalone(pruneDefs(tidy(buildEmblemSVG(b, "hero", uid(IDS[b.id], px < ALONE_BELOW_PX ? `alone-${px}` : `hero-${px}`), px))), px, px)]));
  return { info, hearts, emblems, locks, lockParts, glyphs, template, sizes, order: BRANCHES.map((b) => IDS[b.id]) };
}

// The boot master's stage: its defs and its boot scene, as written, plus the worlds' starting angles.
export function bootArt() {
  const html = read(BOOT);
  const raw = /<svg class="stage-svg"[^>]*>(.*?)<\/svg>/s.exec(html)?.[1];
  if (!raw) throw new Error("boot master: stage not found");
  const stage = tidy(raw);
  const defs = /<defs>.*?<\/defs>/s.exec(stage)[0];
  const scene = topLevel(stage.replace(defs, "").trim()).find((el) => el.startsWith('<g id="bootScene">'));
  if (!scene) throw new Error("boot master: boot scene not found");
  const branches = /const BRANCHES = (\[.*?\]);/s.exec(html)?.[1];
  const table = new Function(`return ${branches};`)();
  const startDeg = Object.fromEntries(table.filter((b) => b.hasWorld).map((b) => [IDS[b.id], b.startDeg]));
  const spark = /<g id="sparkStar"[^>]*>\s*<path d="([^"]+)"/.exec(scene)?.[1];
  const keyhole = ["keyholeStem", "keyholeHeadSolid"].map((id) => /<g id="(\w+)">/.test(scene) && scene.includes(`id="${id}"`));
  if (!spark || keyhole.includes(false)) throw new Error("boot master: unexpected scene");
  return { defs, scene, startDeg, spark };
}

// src/coreStarfield.ts as a classic script (the screensaver loads no modules) and as values for the generator here.
export function starfieldModule() {
  const source = readFileSync(join(plugin, "src", "coreStarfield.ts"), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, removeComments: false } }).outputText;
  const exports = {};
  new Function("exports", js)(exports);
  return { js: js.replace(/\r\n/g, "\n").trim(), api: exports };
}

const header = "// Generated by tools/gen-core-marks.mjs from docs/eternal/brand (" + SHEETS + ", " + BOOT + ").\n" +
  "// Do not edit by hand: change the masters and run `node tools/gen-core-marks.mjs`.\n";

export function build() {
  const fam = familyArt(), boot = bootArt(), field = starfieldModule();
  const j = (v, indent) => JSON.stringify(v, null, indent);
  const ts = header +
    "/* eslint-disable */\n" +
    `export const FAMILY_BRANCHES = ${j(fam.order)} as const;\n` +
    "export type FamilyBranch = typeof FAMILY_BRANCHES[number];\n" +
    `export const ALONE_BELOW_PX = ${ALONE_BELOW_PX};\n` +
    "// Every SVG below is standalone (viewBox, width, height); its ids end in -<branch>-<variant>.\n" +
    "export type FamilyInfo = { name: string; role: string; heart: string; alone: string; source: string; colour: string; light: string; dark: string; world: boolean };\n" +
    `export const FAMILY_INFO: Record<FamilyBranch, FamilyInfo> = ${j(fam.info, 1)};\n` +
    "// The hearts, centred on 0,0 (about 22 units each way): hero (on the platinum lock), onDark (inside an emblem), flat, mono.\n" +
    "export type FamilyHearts = { hero: string; onDark: string; flat: string; mono: string };\n" +
    `export const FAMILY_HEARTS: Record<FamilyBranch, FamilyHearts> = ${j(fam.hearts, 1)};\n` +
    "// The emblem alone (viewBox 0 0 180 180): Hero (2.5D), Flat, One colour (white on black), Alone (no orbit).\n" +
    "export type FamilyEmblems = { hero: string; flat: string; mono: string; alone: string };\n" +
    `export const FAMILY_EMBLEMS: Record<FamilyBranch, FamilyEmblems> = ${j(fam.emblems, 1)};\n` +
    "// The glyph (viewBox 0 0 180 180), below GLYPH_BELOW_PX: the heart's flat bars filling the box, no bezel (Jarvis only).\n" +
    `export const GLYPH_BELOW_PX = ${GLYPH_BELOW_PX};\n` +
    `export const FAMILY_GLYPHS: Partial<Record<FamilyBranch, string>> = ${j(fam.glyphs, 1)};\n` +
    "// The family mark (viewBox 0 0 320 230), whole and in layers: back (orbit's far half), lock (platinum keyhole),\n" +
    "// heart (its setting), front (orbit's near half), world.\n" +
    `export const FAMILY_LOCKS: Record<FamilyBranch, string> = ${j(fam.locks, 1)};\n` +
    "export type FamilyLockParts = { open: string; defs: string; back: string; lock: string; heart: string; front: string; world: string };\n" +
    `export const FAMILY_LOCK_PARTS: Record<FamilyBranch, FamilyLockParts> = ${j(fam.lockParts, 1)};\n` +
    `export const CORE_EMBLEM_TEMPLATE = ${j(fam.template)};\n` +
    "// The boot's stage (viewBox 0 0 1600 900): the master's gradients and filters, and its scene.\n" +
    `export const BOOT_STAGE_DEFS = ${j(boot.defs)};\n` +
    `export const BOOT_STAGE_SCENE = ${j(boot.scene)};\n` +
    `export const BOOT_WORLD_START_DEG: Record<string, number> = ${j(boot.startDeg)};\n`;
  const js = header +
    "// Loaded by screensaver/index.html before main.js (a classic script: no modules in Steam's screensaver page).\n" +
    '"use strict";\n' +
    "globalThis.CoreSaverMarks = " + j({
      emblemTemplate: fam.template,
      eternal: fam.locks.eternal,
      family: fam.order.filter((b) => fam.info[b].world).map((b) => ({ branch: b, colour: fam.info[b].colour, light: fam.info[b].light, dark: fam.info[b].dark })),
    }) + ";\n" +
    "// Core's one starfield (src/coreStarfield.ts, transpiled).\n" +
    "(function () {\nvar exports = {};\n" + field.js + "\nglobalThis.CoreStarfield = exports;\n})();\n";
  // The agent's prelude (BootSequenceVisual.cs) draws the opening spark and the first stars natively in WPF.
  const stars = field.api.makeStars(field.api.STARFIELD_MAX_COUNT);
  const kind = (s) => (s.c === field.api.STARFIELD_COLOURS.crimson ? 1 : s.c === field.api.STARFIELD_COLOURS.white ? 2 : 0);
  const n = (v) => v.toFixed(6);
  const cs = "// <auto-generated> by Source/GamingModeDeckyPlugin/tools/gen-core-marks.mjs from docs/eternal/brand/" + BOOT + "\n" +
    "// and src/coreStarfield.ts. Do not edit by hand: change the masters and run `node tools/gen-core-marks.mjs` in the plugin folder.\n" +
    "namespace GamingMode.Services;\n\n" +
    "// The boot prelude's art: the opening spark on the boot's 1600 x 900 stage, and Core's starfield (the same seeded stars\n" +
    "// the plugin draws, so the hand-over shows one sky).\n" +
    "internal static class BootPreludeArt\n{\n" +
    `\tinternal const string Spark = ${j(boot.spark)};\n` +
    `\tinternal const double StarSpeed = ${field.api.STARFIELD_SHOW.speed}, StarFocal = ${field.api.STARFIELD_SHOW.focal}, StarMinZ = ${field.api.STARFIELD_SHOW.minZ};\n` +
    `\tinternal const double StarRadius = ${field.api.STARFIELD_SHOW.radius}, StarRadiusRed = ${field.api.STARFIELD_SHOW.radiusRed}, StarMinRadius = ${field.api.STARFIELD_SHOW.minRadius};\n` +
    `\tinternal const double StarAlpha = ${field.api.STARFIELD_SHOW.alpha}, StarAlphaRed = ${field.api.STARFIELD_SHOW.alphaRed}, StarAlphaRamp = ${field.api.STARFIELD_SHOW.alphaRamp};\n` +
    "\t// Kind: 0 platinum, 1 crimson, 2 white. Soft: one of the few larger, softer stars. Twinkle: phase, or -1.\n" +
    `\tinternal static readonly string[] StarColours = { ${["steel", "crimson", "white"].map((k) => j(field.api.STARFIELD_COLOURS[k])).join(", ")} };\n` +
    "\tinternal static readonly (double X, double Y, double Z, int Kind, bool Soft, double Twinkle)[] Stars =\n\t{\n" +
    stars.map((s) => `\t\t(${n(s.x)}, ${n(s.y)}, ${n(s.z)}, ${kind(s)}, ${s.soft ? "true" : "false"}, ${s.twinkle < 0 ? "-1" : n(s.twinkle)}),\n`).join("") +
    "\t};\n}\n";
  // SVG exports for people and tools outside the code (tools/render_icons.py reads these).
  const svgs = {};
  const doc = (svg) => svg + "\n";
  for (const b of fam.order) {
    for (const style of ["hero", "flat", "mono", "alone"]) svgs[`${b}-${style}.svg`] = doc(fam.emblems[b][style]);
    svgs[`${b}-family.svg`] = doc(fam.locks[b]);
    if (fam.glyphs[b]) svgs[`${b}-glyph.svg`] = doc(fam.glyphs[b]);
    for (const px of [128, 64, 32, 16]) svgs[`${b}-${px}.svg`] = doc(fam.sizes[b][px]);
  }
  return { ts, js, cs, svgs };
}

// Core's display face (src/coreFonts.ts, Rajdhani SemiBold subset, OFL) as a file beside the screensaver page.
export function coreDisplayFont() {
  const source = readFileSync(join(plugin, "src", "coreFonts.ts"), "utf8");
  const base64 = /RAJDHANI_SEMIBOLD_SUBSET = "data:font\/woff;base64,([A-Za-z0-9+/=]+)"/.exec(source)?.[1];
  if (!base64) throw new Error("Core's display face not found in src/coreFonts.ts");
  return Buffer.from(base64, "base64");
}

const crlf = (text) => text.replace(/\r?\n/g, "\r\n");
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const { ts: tsText, js, cs, svgs } = build();
  const exportDir = join(brand, "marks", "2.5d");
  const targets = [[join(plugin, "src", "coreMarkArt.ts"), tsText], [join(plugin, "screensaver", "marks.js"), js],
    [join(plugin, "..", "GamingModeAgent", "GamingMode.Services", "BootPreludeArt.cs"), cs],
    ...Object.entries(svgs).map(([name, text]) => [join(exportDir, name), text])];
  const font = coreDisplayFont(), fontPath = join(plugin, "screensaver", "core-display.woff");
  if (process.argv.includes("--check")) {
    const stale = targets.filter(([path, text]) => !existsSync(path) || readFileSync(path, "utf8").replace(/\r\n/g, "\n") !== text);
    if (!existsSync(fontPath) || !readFileSync(fontPath).equals(font)) stale.push([fontPath, ""]);
    const extra = existsSync(exportDir) ? readdirSync(exportDir).filter((name) => !(name in svgs)) : [];
    for (const name of extra) stale.push([join(exportDir, name) + " (not generated)", ""]);
    if (stale.length) { console.error("Out of date: " + stale.map(([path]) => path).join(", ")); process.exit(1); }
    console.log("Core marks up to date.");
  } else {
    mkdirSync(exportDir, { recursive: true });
    for (const [path, text] of targets) writeFileSync(path, path.endsWith(".svg") ? text : crlf(text));
    writeFileSync(fontPath, font);
    console.log(`Wrote ${targets.length} files.`);
  }
}
