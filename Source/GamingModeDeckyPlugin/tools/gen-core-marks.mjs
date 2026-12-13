// Eternal Core (Mark V, 3.5): builds Core's mark modules from the brand masters in docs/eternal/brand.
//
//   node tools/gen-core-marks.mjs          writes every target below
//   node tools/gen-core-marks.mjs --check  fails if any target is out of date (tests/coreForm.test.mjs runs it)
//
// The masters (Vonn, 13 Dec 2026) are a working page and the SVG files exported from it; nothing here redraws:
// - mark-v-brand-master-v6.3.html: the locked core-reference-trace geometry (core-reference-trace-spec.md), the seven
//   branches' tokens and hearts, and its own functions buildKeyholeSVG(), buildOrbSVG(), buildUpdateRingSVG(), run as
//   written. --check also proves that marks/*.svg (the 56 exported masters) are exactly what those functions draw.
// - gemini-boot-sequence-2026-12-04.html: the boot's 1600 x 900 stage defs and its opening spark (its renderBoot()
//   timeline is ported to src/coreBootTimeline.ts). The boot's lock is now the keyhole hero (src/coreBootPlayer.ts).
// - src/coreStarfield.ts: the one starfield generator. It is transpiled into the screensaver's marks.js (a classic
//   script), and its first stars are written into the agent's BootPreludeArt.cs, so all three draw the same field.
//
// Targets: src/coreMarkArt.ts, screensaver/marks.js, screensaver/core-display.woff, the agent's BootPreludeArt.cs,
// ModeTransitionArt.cs (the keyhole hero's layers as path data for the mode-switch transitions) and
// Assets/core-display.ttf (Core's display face as TrueType: WPF reads no WOFF).
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const brand = join(plugin, "..", "..", "docs", "eternal", "brand");
export const MASTER = "mark-v-brand-master-v6.3.html";
const BOOT = "gemini-boot-sequence-2026-12-04.html";
export const BRANCH_ORDER = ["eternal", "core", "aincrad", "sunny", "netrunner", "jarvis", "latveria"];
// Vonn (13 Dec 2026): small UI uses the micro-alone orb below 64 px.
export const ALONE_BELOW_PX = 64;
export const KEYHOLE_FINISHES = ["hero", "flat", "mono"];
export const ORB_VARIANTS = ["hero", "flat", "mono", "alone", "micro-alone"];
// Ids carry the branch and the variant (core-hero-outer), so several marks in one DOM never collide;
// coreMarkGeometry.prefixIds adds a per-instance prefix on top where one mark is shown more than once.
export const uid = (branch, variant) => `${branch}-${variant}`;

const read = (path) => readFileSync(join(brand, path), "utf8").replace(/\r\n/g, "\n");

// A standalone SVG: viewBox and explicit width and height (Steam's image loader needs a size), xmlns first.
export function standalone(svg, width, height) {
  const open = /^<svg[^>]*>/.exec(svg)[0], viewBox = /viewBox="([^"]+)"/.exec(open)[1];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">` + svg.slice(open.length);
}

// Tidy one SVG string: no comments, no layout whitespace, no page-only attributes. Drawing is unchanged.
export function tidy(svg) {
  return svg.replace(/<!--.*?-->/gs, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").replace(/\s+(\/?>)/g, "$1")
    .replace(/ role="img"/g, "").replace(/ aria-label="[^"]*"/g, "").trim();
}

// Drop every gradient, filter, mask or clip path the drawing never references (Flat and Mono use no gradient; the
// heart's defs are per branch), then an empty <defs>. Drawing is unchanged.
export function pruneDefs(svg) {
  let out = svg, changed = true;
  while (changed) {
    changed = false;
    for (const m of [...out.matchAll(/<(linearGradient|radialGradient|filter|clipPath|mask)\b[^>]*\bid="([^"]+)"[^>]*>.*?<\/\1>/gs)]) {
      const id = m[2], rest = out.replace(m[0], "");
      if (!rest.includes(`url(#${id})`) && !rest.includes(`href="#${id}"`)) { out = rest; changed = true; }
    }
  }
  return out.replace(/<defs><\/defs>/g, "").replace(/<defs\/>/g, "");
}

// The master's own functions, run as written: the slice from its locked geometry to its rendering code.
export function loadMaster() {
  const html = read(MASTER);
  const start = html.indexOf("var D_OPENING"), stop = html.indexOf("// 9. RENDERING");
  if (start < 0 || stop < start) throw new Error("brand master: functions not found");
  const body = html.slice(start, html.lastIndexOf("// ====", stop));
  const names = ["BRANCHES", "buildHeart", "buildKeyholeSVG", "buildOrbSVG", "buildUpdateRingSVG", "D_OUTER", "D_OPENING", "D_ORBIT_BACK", "D_ORBIT_FRONT", "CORE_OUTER", "CORE_INNER", "buildWordmarkEternal", "buildWordmarkCoreHorizontal"];
  const api = new Function(`${body}\nreturn { ${names.join(", ")} };`)();
  if (api.BRANCHES.map((b) => b.id).join() !== BRANCH_ORDER.join()) throw new Error("brand master: unexpected branches");
  return api;
}

// One master drawing with its per-call id prefix (s<n>_) made stable: <branch>-<variant>-.
const stable = (svg, prefix) => svg.replace(/\bs\d+_/g, `${prefix}-`);
// The comparison --check makes between a master drawing and its exported file (ids and the size attribute aside).
export const sameDrawing = (a, b) => {
  const norm = (x) => x.replace(/\bs\d+_/g, "P_").replace(/ width="[^"]*" height="[^"]*"/, "").replace(/\s+/g, " ").replace(/>\s+</g, "><").trim();
  return norm(a) === norm(b);
};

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

const svgParts = (svg) => {
  const open = /^<svg[^>]*>/.exec(svg)[0], defs = /<defs>.*?<\/defs>/s.exec(svg)?.[0] ?? "";
  return { open, defs, body: topLevel(svg.slice(open.length, svg.lastIndexOf("</svg>")).replace(defs, "")) };
};
// The layers of a master drawing, by their locked ids (#orbit-back, #stem-glow, #keyhole-frame, #heart, ...).
function layers(svg, ids, what) {
  const { open, defs, body } = svgParts(svg);
  const out = { open, defs };
  for (const el of body) {
    const id = /^<g id="([\w-]+)"/.exec(el)?.[1];
    if (!id || !ids.includes(id) || id in out) throw new Error(`${what}: unexpected layer ${el.slice(0, 40)}`);
    out[id] = el;
  }
  for (const id of ids) out[id] ??= "";
  return out;
}
// Every id and every url(#id) in an SVG fragment, prefixed (the same rule as coreMarkGeometry.prefixIds).
export const prefixIds = (svg, prefix) => svg.replace(/\bid="([^"]+)"/g, `id="${prefix}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`);
const num = (v, d = 3) => Number(v.toFixed(d));

export function familyArt() {
  const m = loadMaster();
  const info = {}, hearts = {}, emblems = {}, keyholes = {}, lockParts = {}, orbParts = {}, files = {};
  for (const b of m.BRANCHES) {
    const id = b.id;
    info[id] = { name: b.name, role: b.role, colour: b.color, light: b.hi, dark: b.dark, world: b.hasWorld, beamPeak: b.beamPeak };
    const heart = (mode, mono) => tidy(stable(m.buildHeart(b, mode, mono ?? null, "s0_"), uid(id, `heart-${mode}`)));
    // The hearts, centred on 0,0: hero (2.5D), flat, mono (white) and micro (the micro-alone orb's heavier drawing).
    hearts[id] = { hero: heart("hero"), flat: heart("flat"), mono: heart("mono", "#FFFFFF"), micro: heart("micro") };
    emblems[id] = {};
    for (const variant of ORB_VARIANTS) {
      const drawn = m.buildOrbSVG(b, variant);
      files[`${id}-orb-${variant}.svg`] = drawn;
      emblems[id][variant === "micro-alone" ? "micro" : variant] = standalone(pruneDefs(tidy(stable(drawn, uid(id, variant)))), 256, 256);
    }
    keyholes[id] = {};
    for (const finish of KEYHOLE_FINISHES) {
      const drawn = m.buildKeyholeSVG(b, finish);
      files[`${id}-keyhole-${finish}.svg`] = drawn;
      keyholes[id][finish] = standalone(pruneDefs(tidy(stable(drawn, uid(id, `keyhole-${finish}`)))), 256, 256);
    }
    // The family mark in the layers the interface animates, back to front.
    lockParts[id] = layers(keyholes[id].hero, ["orbit-back", "stem-glow", "keyhole-frame", "heart", "orbit-front", "world"], `${id} keyhole`);
    if (!lockParts[id]["orbit-back"].includes("-26.76") || !lockParts[id]["keyhole-frame"] || (b.hasWorld ? !lockParts[id].world.includes("<circle") : lockParts[id].world !== '<g id="world"></g>'))
      throw new Error(`${id}: unexpected keyhole layers`);
    const p = lockParts[id];
    if (p.open + p.defs + p["orbit-back"] + p["stem-glow"] + p["keyhole-frame"] + p.heart + p["orbit-front"] + p.world + "</svg>" !== keyholes[id].hero) throw new Error(`${id}: keyhole layers do not rebuild the hero`);
    orbParts[id] = layers(emblems[id].hero, ["orbit-back", "orb-bezel", "heart", "orbit-front", "world"], `${id} orb`);
  }
  // The screensaver's emblem: Core's hero orb with its world repainted per wall hit (the heart stays Core's).
  const core = m.BRANCHES.find((b) => b.id === "core");
  const template = standalone(pruneDefs(tidy(stable(m.buildOrbSVG({ ...core, color: "{WORLD}", hi: "{WORLD_LIGHT}", dark: "{WORLD_DARK}" }, "hero"), uid("core", "saver")))), 256, 256);
  const repainted = template.split("{WORLD_LIGHT}").join(core.hi).split("{WORLD_DARK}").join(core.dark).split("{WORLD}").join(core.color).split("core-saver-").join("core-hero-");
  if (repainted !== emblems.core.hero) throw new Error("emblem template: not Core's hero orb with its world isolated");
  // The update ring (v6): the keyhole's continuous chrome track, the crimson progress in two halves (front 0-50%,
  // back 50-100%), the world always on top. The base is the master's ring at 0%; the strokes are read from it at 100%.
  const ringBase = standalone(pruneDefs(tidy(stable(m.buildUpdateRingSVG(0), uid("core", "ring")))), 256, 256);
  const ringFull = tidy(m.buildUpdateRingSVG(100));
  const stroke = (which) => {
    const re = new RegExp(`<g id="orbit-${which}"[^>]*>.*?(<g transform="(rotate\\([^)]+\\))"><path d="([^"]+)" fill="none" stroke="(#[0-9A-F]{6})" stroke-width="([\\d.]+)" stroke-linecap="round" stroke-dasharray="([\\d.]+) 600"\\/><\\/g>)`, "s");
    const x = re.exec(ringFull);
    if (!x) throw new Error(`update ring: no ${which} progress stroke`);
    return { transform: x[2], d: x[3], colour: x[4], width: +x[5], length: +x[6] };
  };
  const front = stroke("front"), back = stroke("back");
  if (front.length !== back.length || front.transform !== back.transform) throw new Error("update ring: the halves differ");
  const ring = { ...layers(ringBase, ["orbit-back", "stem-glow", "keyhole-frame", "heart", "orbit-front", "world"], "update ring"),
    frontLine: front.d, backLine: back.d, lineTransform: front.transform, colour: front.colour, width: front.width, halfLength: front.length };
  // The orbit's centre line (the ring's stroke path): an ellipse turned about its centre.
  const line = /^M ([\d.]+) ([\d.]+) A ([\d.]+) ([\d.]+) 0 0 1 ([\d.]+) ([\d.]+)$/.exec(front.d), rot = /^rotate\((-?[\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(front.transform);
  if (!line || !rot) throw new Error("update ring: unexpected centre line");
  const orbit = { cx: +rot[2], cy: +rot[3], rx: +line[3], ry: +line[4], rotation: +rot[1] };
  if (Math.abs((+line[1] + +line[5]) / 2 - orbit.cx) > 0.01 || +line[2] !== orbit.cy) throw new Error("update ring: centre line off its centre");
  // The world: on the keyhole's orbit (#world), centre and radius, and the gap it cuts.
  const w = /<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="#000000"\/><circle cx="[\d.]+" cy="[\d.]+" r="([\d.]+)"/.exec(lockParts.core.world);
  if (!w) throw new Error("core keyhole: world not found");
  const world = { x: +w[1], y: +w[2], gap: +w[3], r: +w[4] };
  const rad = (orbit.rotation * Math.PI) / 180, dx = world.x - orbit.cx, dy = world.y - orbit.cy;
  const qx = dx * Math.cos(-rad) - dy * Math.sin(-rad), qy = dx * Math.sin(-rad) + dy * Math.cos(-rad);
  world.t = Math.atan2(qy / orbit.ry, qx / orbit.rx);
  world.onOrbit = Math.hypot(qx / orbit.rx, qy / orbit.ry);
  if (Math.abs(world.onOrbit - 1) > 0.03) throw new Error(`core keyhole: the world is off the orbit (${world.onOrbit})`);
  // The two outlined wordmarks: ETERNAL (its A carries the pink diamond) and the horizontal CORE BY ETERNAL lockup.
  const eternalWord = m.buildWordmarkEternal(), coreWord = m.buildWordmarkCoreHorizontal();
  files["eternal-wordmark.svg"] = eternalWord; files["core-by-eternal-horizontal.svg"] = coreWord;
  const wordmarks = { eternal: standalone(tidy(stable(eternalWord, "eternal-word")), 320, 64), coreByEternal: standalone(pruneDefs(tidy(stable(coreWord, "core-word"))), 360, 80) };
  return { master: m, info, hearts, emblems, keyholes, lockParts, orbParts, template, ring, orbit, world, wordmarks, files, order: m.BRANCHES.map((b) => b.id) };
}

// The boot's stage (1600 x 900). The lock is Eternal's keyhole hero, scaled so its orbit spans the master's 372 units,
// its head's centre at (800, 388) where the zoom lands; the branch's hero orb fills in at run time (coreBootPlayer.ts).
export const BOOT_HEAD = { x: 800, y: 388 };
export const BOOT_ORBIT_RX = 186;
// The landed hero orb, in stage units per orb unit (before the zoom's 1.88).
export const BOOT_HERO_SCALE = 1.1;
export function bootArt(fam = familyArt()) {
  const html = read(BOOT);
  const raw = /<svg class="stage-svg"[^>]*>(.*?)<\/svg>/s.exec(html)?.[1];
  if (!raw) throw new Error("boot master: stage not found");
  const stage = tidy(raw);
  const masterDefs = /<defs>(.*?)<\/defs>/s.exec(stage)[1];
  const scene = topLevel(stage.replace(/<defs>.*?<\/defs>/s, "").trim()).find((el) => el.startsWith('<g id="bootScene">'));
  if (!scene) throw new Error("boot master: boot scene not found");
  const sparkEl = topLevel(scene.replace(/^<g id="bootScene">/, "").replace(/<\/g>$/, "")).find((el) => el.startsWith('<g id="sparkStar"'));
  const spark = sparkEl && /<g id="sparkStar"[^>]*>\s*<path d="([^"]+)"/.exec(sparkEl)?.[1];
  if (!spark) throw new Error("boot master: unexpected scene");
  const k = BOOT_ORBIT_RX / fam.orbit.rx, o = fam.orbit;
  const lock = fam.lockParts.eternal, pre = (svg) => prefixIds(svg, "bk-");
  const mark = `translate(${num(BOOT_HEAD.x - 128 * k)} ${num(BOOT_HEAD.y - 98 * k)}) scale(${num(k, 6)})`;
  const sweep = (id, d) => `<mask id="${id === "orbitBackPath" ? "bootSweepBack" : "bootSweepFront"}" maskUnits="userSpaceOnUse" x="-40" y="-40" width="336" height="336">` +
    `<path id="${id}" d="${d}" transform="${fam.ring.lineTransform}" fill="none" stroke="#FFFFFF" stroke-width="26" stroke-linecap="round"/></mask>`;
  const defs = `<defs>${masterDefs}${pre(lock.defs.replace(/^<defs>|<\/defs>$/g, ""))}${sweep("orbitBackPath", fam.ring.backLine)}${sweep("orbitFrontPath", fam.ring.frontLine)}</defs>`;
  const bootScene = '<g id="bootScene"><g id="lockMaster">' +
    `<g transform="${mark}"><g id="orbitBackGroup" opacity="0"><g mask="url(#bootSweepBack)">${pre(lock["orbit-back"])}</g></g>` +
    `<g id="keyholeGroup" opacity="0"><g id="keyholeHeadSolid">${pre(lock["stem-glow"])}</g><g id="keyholeStem">${pre(lock["keyhole-frame"])}</g></g></g>` +
    `<g id="eternalHeartSlot" opacity="0" transform="translate(${BOOT_HEAD.x}, ${BOOT_HEAD.y}) scale(${num(k)})"></g>` +
    `<g id="branchHeroGroup" opacity="0" transform="translate(${BOOT_HEAD.x}, ${BOOT_HEAD.y})"><g id="heroOrbitBack" opacity="0"></g><g id="heroBezelBg" opacity="0"></g>` +
    '<g id="branchHeartSlot"></g><g id="heroOrbitFront" opacity="0"></g><g id="heroWorldDot"></g></g>' +
    `<g transform="${mark}"><g id="orbitFrontGroup" opacity="0"><g mask="url(#bootSweepFront)">${pre(lock["orbit-front"])}</g></g></g>` +
    `<circle id="orbitPulse" cx="950" cy="398" r="8.5" fill="#FF7A89" filter="url(#softGlow)" opacity="0"/><g id="worldsLayer"></g></g>${sparkEl}</g>`;
  if (!masterDefs.includes('id="softGlow"')) throw new Error("boot master: softGlow filter missing");
  // The worlds ride the keyhole's orbit on the stage; the branch's world ends where the keyhole's world sits.
  const orbit = { cx: num(BOOT_HEAD.x + (o.cx - 128) * k), cy: num(BOOT_HEAD.y + (o.cy - 98) * k), rx: BOOT_ORBIT_RX, ry: num(o.ry * k), rotation: o.rotation };
  const worldDeg = Math.round((fam.world.t * 180) / Math.PI);
  const worlds = fam.order.filter((b) => fam.info[b].world);
  const startDeg = Object.fromEntries(worlds.map((b, i) => [b, ((worldDeg - 27 + i * 60) % 360 + 540) % 360 - 180]));
  return { defs, scene: bootScene, startDeg, spark, scale: num(k, 6), orbit, halfOrbit: fam.ring.halfLength, worldRadius: num(fam.world.r * k, 2), worldGap: num(fam.world.gap * k, 2) };
}

// src/coreStarfield.ts as a classic script (the screensaver loads no modules) and as values for the generator here.
export function starfieldModule() {
  const source = readFileSync(join(plugin, "src", "coreStarfield.ts"), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019, removeComments: false } }).outputText;
  const exports = {};
  new Function("exports", js)(exports);
  return { js: js.replace(/\r\n/g, "\n").trim(), api: exports };
}

const header = "// Generated by tools/gen-core-marks.mjs from docs/eternal/brand (" + MASTER + ", " + BOOT + ").\n" +
  "// Do not edit by hand: change the masters and run `node tools/gen-core-marks.mjs`.\n";

export function build() {
  const fam = familyArt(), boot = bootArt(fam), field = starfieldModule();
  const j = (v, indent) => JSON.stringify(v, null, indent);
  const tsText = header +
    "/* eslint-disable */\n" +
    `export const FAMILY_BRANCHES = ${j(fam.order)} as const;\n` +
    "export type FamilyBranch = typeof FAMILY_BRANCHES[number];\n" +
    "// Below this the emblem is the micro-alone orb (Vonn, 13 Dec 2026).\n" +
    `export const ALONE_BELOW_PX = ${ALONE_BELOW_PX};\n` +
    "// Every SVG below is standalone (viewBox 0 0 256 256, width, height); its ids end in -<branch>-<variant>-.\n" +
    "export type FamilyInfo = { name: string; role: string; colour: string; light: string; dark: string; world: boolean; beamPeak: number };\n" +
    `export const FAMILY_INFO: Record<FamilyBranch, FamilyInfo> = ${j(fam.info, 1)};\n` +
    "// The hearts, centred on 0,0 (about 30 units each way): hero (2.5D), flat, mono (white), micro (heavier, for the micro orb).\n" +
    "export type FamilyHearts = { hero: string; flat: string; mono: string; micro: string };\n" +
    `export const FAMILY_HEARTS: Record<FamilyBranch, FamilyHearts> = ${j(fam.hearts, 1)};\n` +
    "// The standalone orb: Hero (2.5D, ring at -19.5 degrees), Flat, Mono (currentColor), Alone (no ring), Micro (alone, heavier).\n" +
    "export type FamilyEmblems = { hero: string; flat: string; mono: string; alone: string; micro: string };\n" +
    `export const FAMILY_EMBLEMS: Record<FamilyBranch, FamilyEmblems> = ${j(fam.emblems, 1)};\n` +
    "// The keyhole family mark (locked core-reference trace, orbit at -26.76 degrees): Flat, Mono (currentColor). The Hero\n" +
    "// is FAMILY_LOCK_PARTS joined (coreMarkGeometry.familyLockSvg), kept once.\n" +
    "export type FamilyKeyholes = { flat: string; mono: string };\n" +
    `export const FAMILY_KEYHOLES: Record<FamilyBranch, FamilyKeyholes> = ${j(Object.fromEntries(fam.order.map((b) => [b, { flat: fam.keyholes[b].flat, mono: fam.keyholes[b].mono }])), 1)};\n` +
    "// The keyhole hero in its layers, back to front (Eternal's world layer is empty by design: it has no world).\n" +
    "export type FamilyLockParts = { open: string; defs: string; \"orbit-back\": string; \"stem-glow\": string; \"keyhole-frame\": string; heart: string; \"orbit-front\": string; world: string };\n" +
    `export const FAMILY_LOCK_PARTS: Record<FamilyBranch, FamilyLockParts> = ${j(fam.lockParts, 1)};\n` +
    "// The hero orb in its layers (the boot lands on it).\n" +
    "export type FamilyOrbParts = { open: string; defs: string; \"orbit-back\": string; \"orb-bezel\": string; heart: string; \"orbit-front\": string; world: string };\n" +
    `export const FAMILY_ORB_PARTS: Record<FamilyBranch, FamilyOrbParts> = ${j(fam.orbParts, 1)};\n` +
    `export const CORE_EMBLEM_TEMPLATE = ${j(fam.template)};\n` +
    "// The outlined wordmarks: ETERNAL (viewBox 0 0 320 64) and the horizontal CORE BY ETERNAL lockup (viewBox 0 0 360 80).\n" +
    `export const WORDMARK_ETERNAL = ${j(fam.wordmarks.eternal)};\n` +
    `export const WORDMARK_CORE_BY_ETERNAL = ${j(fam.wordmarks.coreByEternal)};\n` +
    "// The update ring (v6): the master's ring at 0% in layers, and its progress strokes (front 0-50%, back 50-100%).\n" +
    `export const UPDATE_RING = ${j(fam.ring, 1)};\n` +
    "// The keyhole's orbit centre line (an ellipse on cx, cy turned `rotation` degrees about its centre) and its world.\n" +
    `export const KEYHOLE_ORBIT = ${j(fam.orbit)};\n` +
    `export const KEYHOLE_WORLD = ${j({ x: fam.world.x, y: fam.world.y, r: fam.world.r, gap: fam.world.gap, t: num(fam.world.t, 6) })};\n` +
    "// The boot's stage (viewBox 0 0 1600 900): the master's gradients and filters, Eternal's keyhole hero, and its scene.\n" +
    `export const BOOT_STAGE_DEFS = ${j(boot.defs)};\n` +
    `export const BOOT_STAGE_SCENE = ${j(boot.scene)};\n` +
    `export const BOOT_WORLD_START_DEG: Record<string, number> = ${j(boot.startDeg)};\n` +
    `export const BOOT_MARK_SCALE = ${boot.scale};\n` +
    `export const BOOT_HERO_SCALE = ${BOOT_HERO_SCALE};\n` +
    `export const BOOT_ORBIT = ${j(boot.orbit)};\n` +
    `export const BOOT_HALF_ORBIT = ${boot.halfOrbit};\n` +
    `export const BOOT_WORLD = ${j({ r: boot.worldRadius, gap: boot.worldGap })};\n`;
  const js = header +
    "// Loaded by screensaver/index.html before main.js (a classic script: no modules in Steam's screensaver page).\n" +
    '"use strict";\n' +
    "globalThis.CoreSaverMarks = " + j({
      emblemTemplate: fam.template,
      eternal: fam.keyholes.eternal.hero,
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
  // The agent's mode-switch transitions (ModeTransitionVisual.cs) draw the keyhole hero's layers.
  const art = transitionArt(fam), q = (v) => j(v);
  const transition = "// <auto-generated> by Source/GamingModeDeckyPlugin/tools/gen-core-marks.mjs from docs/eternal/brand/" + MASTER + ".\n" +
    "// Do not edit by hand: change the master and run `node tools/gen-core-marks.mjs` in the plugin folder.\n" +
    "namespace GamingMode.Services;\n\n" +
    "// Core's keyhole family mark in its layers (the locked core-reference trace, 256-unit space; SVG path data, nonzero\n" +
    "// fill), drawn by the mode-switch transitions (ModeTransitionVisual.cs). Back to front: the orbit's far half (Back, minus\n" +
    "// BackHole, the keyhole's outline it passes behind), the open keyhole (Lock, minus LockGap, its opening), the reactor's\n" +
    "// chamber, its six blades (three outer, then the inner ring), the core, the orbit's near half (Front) and the world.\n" +
    "internal static class ModeTransitionArt\n{\n" +
    `\tinternal const string BackHole = ${q(art.backHole)};\n` +
    `\tinternal const string Back = ${q(art.back)};\n` +
    `\tinternal const string LockGap = ${q(art.lockGap)};\n` +
    `\tinternal const string Lock = ${q(art.lock)};\n` +
    `\tinternal const string Front = ${q(art.front)};\n` +
    "\tinternal static readonly string[] Blades =\n\t{\n" + art.blades.map((d) => `\t\t${q(d)},\n`).join("") + "\t};\n" +
    `\tinternal const double ChamberX = ${art.chamber[0]}, ChamberY = ${art.chamber[1]}, ChamberRadius = ${art.chamber[2]}, ChamberHole = ${art.hole}, CoreRadius = ${art.core};\n` +
    `\tinternal const double WorldX = ${art.world[0]}, WorldY = ${art.world[1]}, WorldRadius = ${art.world[2]}, WorldGap = ${art.gap};\n` +
    "\t// The orbit's centre line: an ellipse on (OrbitX, OrbitY), radii OrbitRx x OrbitRy, turned OrbitRotation degrees; the\n" +
    "\t// world rests at parameter WorldT on it (sin t > 0 is the near half).\n" +
    `\tinternal const double OrbitX = ${fam.orbit.cx}, OrbitY = ${fam.orbit.cy}, OrbitRx = ${fam.orbit.rx}, OrbitRy = ${fam.orbit.ry}, OrbitRotation = ${fam.orbit.rotation};\n` +
    `\tinternal const double WorldT = ${fam.world.t.toFixed(6)};\n` +
    "}\n";
  return { ts: tsText, js, cs, transition, files: fam.files };
}

// A path's coordinates moved by (dx, dy): M and L points and each arc's end point (radii, rotation and flags stay).
export function translatePath(d, dx, dy) {
  const tokens = d.trim().split(/\s+/), out = [];
  const f = (v) => String(num(+v + 0, 2));
  for (let i = 0; i < tokens.length;) {
    const c = tokens[i++];
    if (c === "M" || c === "L") { out.push(c, f(+tokens[i] + dx), f(+tokens[i + 1] + dy)); i += 2; }
    else if (c === "A") { out.push(c, ...tokens.slice(i, i + 5), f(+tokens[i + 5] + dx), f(+tokens[i + 6] + dy)); i += 7; }
    else if (c === "Z") out.push(c);
    else throw new Error(`path: unexpected command ${c}`);
  }
  return out.join(" ");
}

const clockwise = (paths) => paths.map((d) => {
  const pts = [...d.matchAll(/(?:M|L) (-?[\d.]+) (-?[\d.]+)|A (?:-?[\d.]+ ){5}(-?[\d.]+) (-?[\d.]+)/g)].map((x) => [+(x[1] ?? x[3]), +(x[2] ?? x[4])]);
  const cx = pts.reduce((v, p) => v + p[0], 0) / pts.length, cy = pts.reduce((v, p) => v + p[1], 0) / pts.length;
  return { d, at: (Math.atan2(cx, -cy) + 2 * Math.PI) % (2 * Math.PI) };
}).sort((a, b) => a.at - b.at).map((x) => x.d);

// The keyhole hero's layers for the agent's transitions: the master's locked paths, Core's reactor set in the head.
export function transitionArt(fam = familyArt()) {
  const m = fam.master, head = { x: 128, y: 98 };
  const heart = fam.hearts.core.flat;
  const chamber = /<circle r="([\d.]+)" fill="#4A1120"\/>/.exec(heart), core = /<circle r="([\d.]+)" fill="#FFFFFF"\/>/.exec(heart);
  if (!chamber || !core || m.CORE_OUTER.length !== 3 || m.CORE_INNER.length !== 3) throw new Error("core heart: unexpected reactor");
  return {
    backHole: m.D_OUTER, back: m.D_ORBIT_BACK, lockGap: m.D_OPENING, lock: m.D_OUTER, front: m.D_ORBIT_FRONT,
    // Each ring clockwise from twelve o'clock (by the mean of its points), the order the transitions light them in.
    blades: [...clockwise(m.CORE_OUTER), ...clockwise(m.CORE_INNER)].map((d) => translatePath(d, head.x, head.y)),
    // The keyhole is open: the chamber sits in its opening, so the hole it once cut in a solid lock is the chamber itself.
    chamber: [head.x, head.y, +chamber[1]], hole: +chamber[1], core: +core[1],
    world: [fam.world.x, fam.world.y, fam.world.r], gap: fam.world.gap,
  };
}

// WOFF 1.0 to TrueType (sfnt): the same tables, inflated, in the same order. Lossless.
export function woffToSfnt(woff) {
  if (woff.toString("latin1", 0, 4) !== "wOFF") throw new Error("not a WOFF file");
  const flavor = woff.readUInt32BE(4), count = woff.readUInt16BE(12);
  const tables = [];
  for (let i = 0; i < count; i++) {
    const at = 44 + i * 20, tag = woff.toString("latin1", at, at + 4), offset = woff.readUInt32BE(at + 4);
    const compLength = woff.readUInt32BE(at + 8), origLength = woff.readUInt32BE(at + 12), checksum = woff.readUInt32BE(at + 16);
    const raw = woff.subarray(offset, offset + compLength);
    const data = compLength < origLength ? inflateSync(raw) : Buffer.from(raw);
    if (data.length !== origLength) throw new Error(`WOFF table ${tag}: wrong length`);
    tables.push({ tag, checksum, data });
  }
  let power = 1, log = 0;
  while (power * 2 <= count) { power *= 2; log++; }
  const header = Buffer.alloc(12 + 16 * count);
  header.writeUInt32BE(flavor, 0); header.writeUInt16BE(count, 4); header.writeUInt16BE(power * 16, 6); header.writeUInt16BE(log, 8); header.writeUInt16BE(count * 16 - power * 16, 10);
  const bodies = [];
  let offset = header.length;
  tables.forEach((t, i) => {
    const at = 12 + i * 16;
    header.write(t.tag, at, "latin1"); header.writeUInt32BE(t.checksum, at + 4); header.writeUInt32BE(offset, at + 8); header.writeUInt32BE(t.data.length, at + 12);
    const padded = Buffer.alloc((t.data.length + 3) & ~3);
    t.data.copy(padded);
    bodies.push(padded); offset += padded.length;
  });
  return Buffer.concat([header, ...bodies]);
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
  const { ts: tsText, js, cs, transition, files } = build();
  const targets = [[join(plugin, "src", "coreMarkArt.ts"), tsText], [join(plugin, "screensaver", "marks.js"), js],
    [join(plugin, "..", "GamingModeAgent", "GamingMode.Services", "BootPreludeArt.cs"), cs],
    [join(plugin, "..", "GamingModeAgent", "GamingMode.Services", "ModeTransitionArt.cs"), transition]];
  const font = coreDisplayFont(), fontPath = join(plugin, "screensaver", "core-display.woff");
  const ttf = woffToSfnt(font), ttfPath = join(plugin, "..", "GamingModeAgent", "Assets", "core-display.ttf");
  // The exported masters (marks/*.svg) must be exactly what the master page draws; the generator never writes them.
  const marksDir = join(brand, "marks");
  const drift = Object.entries(files).filter(([name, svg]) => !existsSync(join(marksDir, name)) || !sameDrawing(svg, readFileSync(join(marksDir, name), "utf8")));
  const unknown = readdirSync(marksDir).filter((name) => name.endsWith(".svg") && !(name in files));
  if (drift.length || unknown.length) { console.error("marks/ differs from the master: " + [...drift.map(([n]) => n), ...unknown.map((n) => n + " (unknown)")].join(", ")); process.exit(1); }
  if (process.argv.includes("--check")) {
    const stale = targets.filter(([path, text]) => !existsSync(path) || readFileSync(path, "utf8").replace(/\r\n/g, "\n") !== text);
    if (!existsSync(fontPath) || !readFileSync(fontPath).equals(font)) stale.push([fontPath, ""]);
    if (!existsSync(ttfPath) || !readFileSync(ttfPath).equals(ttf)) stale.push([ttfPath, ""]);
    if (stale.length) { console.error("Out of date: " + stale.map(([path]) => path).join(", ")); process.exit(1); }
    console.log("Core marks up to date.");
  } else {
    for (const [path, text] of targets) writeFileSync(path, crlf(text));
    writeFileSync(fontPath, font);
    writeFileSync(ttfPath, ttf);
    console.log(`Wrote ${targets.length} files.`);
  }
}
