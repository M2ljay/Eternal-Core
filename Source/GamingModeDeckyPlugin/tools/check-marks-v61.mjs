// Eternal Core 3.5.7: the v6.1 logo polish check (docs/eternal/brand/README.md "v6.1 polish"). Run by
// tests/core3507-living.test.mjs; prints "marks v6.1: OK" or the first failures and exits 1.
//
//   node tools/check-marks-v61.mjs
//
// 1. Locked geometry (core-reference-trace-spec.md): the keyhole's opening and outline (head (128,98), r 43.62 / 61.08),
//    the orbit (centre (128.32,142.47), 107.21 x 40.25, tilt -26.76 degrees, its tube halves), the world ((223.40,97.71),
//    r 13.43, gap 15.3), the hearts (their numbers, pinned) and the layer order orbit-back, stem-glow, keyhole-frame,
//    heart, orbit-front, world, in the master and in every keyhole file in marks/.
// 2. Mono is a one-colour stencil: every visible paint is currentColor or #FFFFFF at opacity 1; #000000 appears only as a
//    knockout inside a <mask>; no gradient, no partial opacity.
// 3. #orbit-front is one neutral machined silver: per finish, the same on all seven branches, and every silver stop has
//    R = G = B.
// 4. Small sizes: at 48 px and below the emblem is the ringless micro-alone orb (the rule is <= 48; Core's own threshold,
//    ALONE_BELOW_PX, is 64, which includes it).
// 5. Shipped rasters made from the marks are 256 px or larger where the interface shows them (cube.png, the ICO's
//    largest frame).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadMaster, BRANCH_ORDER } from "./gen-core-marks.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const repo = join(plugin, "..", "..");
const marksDir = join(repo, "docs", "eternal", "brand", "marks");
const failures = [];
const fail = (what) => { failures.push(what); };

// ---- 1. Locked geometry ----
export const LOCKED = {
  opening: "M 111.35 138.32 A 43.62 43.62 0 1 1 144.65 138.32 L 162.34 217.53 L 93.66 217.53 Z",
  outer: "M 92.0 147.34 A 61.08 61.08 0 1 1 164.0 147.34 L 183.91 234.92 L 72.09 234.92 Z",
  orbitBack: "M 28.58 194.77 A 112.65 45.86 -26.76 0 1 107.86 101.9 A 112.65 45.86 -26.76 0 1 229.67 93.37 L 219.42 97.23 A 101.76 34.65 -26.76 0 0 112.53 111.16 A 101.76 34.65 -26.76 0 0 37.78 188.82 Z",
  orbitFront: "M 229.1 92.12 A 112.65 45.86 -26.76 0 1 149.16 183.79 A 112.65 45.86 -26.76 0 1 27.92 193.57 L 37.27 187.91 A 101.76 34.65 -26.76 0 0 143.73 173.03 A 101.76 34.65 -26.76 0 0 218.99 96.28 Z",
  centreLine: "M 235.53 142.47 A 107.21 40.25 0 0 1 21.11 142.47",
  centreTurn: "rotate(-26.76 128.32 142.47)",
  head: "translate(128 98)",
  world: '<circle cx="223.4" cy="97.71" r="13.43"',
  gap: '<circle cx="223.4" cy="97.71" r="15.3" fill="#000000"/>',
};
export const LAYERS = ["orbit-back", "stem-glow", "keyhole-frame", "heart", "orbit-front", "world"];
// The hearts' numbers (every coordinate, radius, width and transform; colours aside), per branch and mode, as SHA-256
// prefixes, pinned in tools/marks-v61-hearts.json from the v6.3 master before the polish (fd749d72): the polish moves no heart.
const numbers = (markup) => (markup.replace(/#[0-9A-Fa-f]{3,8}\b/g, "").replace(/\bs\d+_/g, "").match(/-?\d+(?:\.\d+)?/g) ?? []).join(",");
export const heartDigest = (markup) => createHash("sha256").update(numbers(markup)).digest("hex").slice(0, 16);

const m = loadMaster();
if (m.D_OPENING !== LOCKED.opening) fail("the keyhole's opening moved");
if (m.D_OUTER !== LOCKED.outer) fail("the keyhole's outline moved");
if (m.D_ORBIT_BACK !== LOCKED.orbitBack) fail("the orbit's back half moved");
if (m.D_ORBIT_FRONT !== LOCKED.orbitFront) fail("the orbit's front half moved");
const ring = m.buildUpdateRingSVG(100);
if (!ring.includes(LOCKED.centreLine) || !ring.includes(LOCKED.centreTurn)) fail("the orbit's centre line (128.32, 142.47; 107.21 x 40.25; -26.76 degrees) moved");
const pins = JSON.parse(readFileSync(join(here, "marks-v61-hearts.json"), "utf8"));
for (const b of m.BRANCHES) {
  for (const mode of ["hero", "flat", "mono", "micro"]) {
    const key = `${b.id}/${mode}`, got = heartDigest(m.buildHeart(b, mode, mode === "mono" ? "currentColor" : null, "s0_"));
    if (pins[key] !== got) fail(`heart ${key} changed (${got}, pinned ${pins[key]})`);
  }
}

const layerOrder = (svg) => [...svg.matchAll(/<g id="(orbit-back|stem-glow|keyhole-frame|heart|orbit-front|world)"/g)].map((x) => x[1]);
const keyholeFiles = readdirSync(marksDir).filter((name) => /-keyhole-(hero|flat|mono)\.svg$/.test(name));
if (keyholeFiles.length !== BRANCH_ORDER.length * 3) fail(`expected ${BRANCH_ORDER.length * 3} keyhole files, found ${keyholeFiles.length}`);
for (const name of keyholeFiles) {
  const svg = readFileSync(join(marksDir, name), "utf8"), branch = name.split("-")[0];
  if (layerOrder(svg).join() !== LAYERS.join()) fail(`${name}: layer order ${layerOrder(svg).join()}`);
  for (const [what, d] of [["opening", LOCKED.opening], ["outline", LOCKED.outer], ["orbit back", LOCKED.orbitBack], ["orbit front", LOCKED.orbitFront]])
    if (!svg.includes(`d="${d}`) && !svg.includes(`${d}"`) && !svg.includes(` ${d}`)) fail(`${name}: the ${what} is not the locked path`);
  if (!svg.includes(`<g id="heart" transform="${LOCKED.head}">`)) fail(`${name}: the heart is not on the head (128, 98)`);
  const world = /<g id="world">(.*?)<\/g>/s.exec(svg)?.[1] ?? "";
  if (branch === "eternal" ? world !== "" : !world.includes(LOCKED.world)) fail(`${name}: the world is not at (223.40, 97.71) r 13.43`);
}

// ---- 2. Mono: one colour, knockouts only ----
const paints = (svg) => [...svg.matchAll(/\b(fill|stroke|stop-color|color)="([^"]+)"/g)].map((x) => ({ attr: x[1], value: x[2], at: x.index }));
const masks = (svg) => [...svg.matchAll(/<mask\b.*?<\/mask>/gs)].map((x) => [x.index, x.index + x[0].length]);
for (const name of readdirSync(marksDir).filter((n) => /-mono\.svg$/.test(n))) {
  const svg = readFileSync(join(marksDir, name), "utf8"), inMask = masks(svg);
  const masked = (at) => inMask.some(([a, b]) => at > a && at < b);
  if (/<(linearGradient|radialGradient|filter)\b/.test(svg)) fail(`${name}: a gradient or filter in a mono mark`);
  if (/\b(fill-opacity|stroke-opacity|stop-opacity)=/.test(svg)) fail(`${name}: partial opacity`);
  for (const o of svg.matchAll(/\bopacity="([^"]+)"/g)) if (Number(o[1]) !== 1) fail(`${name}: opacity ${o[1]}`);
  for (const p of paints(svg)) {
    if (p.value === "none") continue;
    if (masked(p.at)) { if (p.value !== "#FFFFFF" && p.value !== "#000000") fail(`${name}: mask paint ${p.value}`); continue; }
    if (p.value !== "currentColor" && p.value !== "#FFFFFF") fail(`${name}: visible paint ${p.attr}="${p.value}" (only currentColor or #FFFFFF; #000000 only as a knockout)`);
  }
}
// The mono keyhole's frame is knocked out under the orbit's near half (its depth in one colour).
for (const b of BRANCH_ORDER) {
  const svg = readFileSync(join(marksDir, `${b}-keyhole-mono.svg`), "utf8");
  if (!/<g id="keyhole-frame"><path [^>]*mask="url\(#[^)]+km\)"/.test(svg)) fail(`${b}-keyhole-mono.svg: the frame has no knockout under the orbit's front`);
}

// ---- 3. One neutral silver on #orbit-front ----
const neutral = (hex) => /^#([0-9A-F]{2})\1\1$/i.test(hex);
for (const [kind, finishes] of [["keyhole", ["hero", "flat", "mono"]], ["orb", ["hero", "flat", "mono"]]]) {
  for (const finish of finishes) {
    const fronts = BRANCH_ORDER.map((b) => {
      const svg = readFileSync(join(marksDir, `${b}-${kind}-${finish}.svg`), "utf8");
      const front = /<g id="orbit-front"[^>]*>(.*?<\/g>)(?:<g id="world"|<\/svg>)/s.exec(svg)?.[1] ?? "";
      const ids = [...front.matchAll(/url\(#([^)]+)\)/g)].map((x) => x[1]);
      const defs = ids.map((id) => new RegExp(`<(linearGradient|radialGradient)[^>]*id="${id}".*?</\\1>`, "s").exec(svg)?.[0] ?? `(missing ${id})`);
      for (const def of defs) for (const stop of def.matchAll(/stop-color="([^"]+)"/g)) if (!neutral(stop[1]) && !(stop[1] === "#FFFFFF")) fail(`${b}-${kind}-${finish}: orbit-front stop ${stop[1]} is not neutral`);
      for (const p of front.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{6})"/g)) if (!neutral(p[1])) fail(`${b}-${kind}-${finish}: orbit-front paint ${p[1]} is tinted`);
      return (front + defs.join("")).replace(/\bs\d+_/g, "P_");
    });
    if (new Set(fronts).size !== 1) fail(`${kind} ${finish}: #orbit-front differs between branches`);
  }
}

// ---- 4. Small sizes ----
const art = readFileSync(join(plugin, "src", "coreMarkArt.ts"), "utf8");
const below = Number(/export const ALONE_BELOW_PX = (\d+);/.exec(art)?.[1]);
if (!(below > 48)) fail(`ALONE_BELOW_PX ${below}: a 48 px mark would keep its ring (the rule is <= 48)`);
const geometry = readFileSync(join(plugin, "src", "coreMarkGeometry.ts"), "utf8");
if (!/sizePx < ALONE_BELOW_PX/.test(geometry)) fail("coreMarkGeometry no longer switches small marks by ALONE_BELOW_PX");

// ---- 5. Shipped rasters ----
const pngSize = (path) => { const b = readFileSync(path); return b.toString("latin1", 1, 4) === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [0, 0]; };
for (const path of ["Source/Playhub/Assets/Brand/cube.png", "Source/PlayhubSetup/Assets/cube.png"]) {
  const full = join(repo, path);
  if (existsSync(full) && Math.min(...pngSize(full)) < 256) fail(`${path}: under 256 px`);
}
for (const path of ["docs/eternal/brand/icons/core.ico", "Source/GamingModeAgent/app.ico", "Source/Playhub/Assets/Brand/Playhub.ico", "Source/PlayhubSetup/Assets/Playhub.ico"]) {
  const full = join(repo, path);
  if (!existsSync(full)) continue;
  const b = readFileSync(full), count = b.readUInt16LE(4);
  const sizes = Array.from({ length: count }, (_, i) => b[6 + 16 * i] || 256);
  if (Math.max(...sizes) < 256) fail(`${path}: no 256 px frame`);
}

if (failures.length) { console.error("marks v6.1: FAILED\n- " + failures.join("\n- ")); process.exit(1); }
console.log("marks v6.1: OK (locked geometry, layer order, one-colour mono, one neutral orbit front, <= 48 px alone, rasters >= 256 px)");
