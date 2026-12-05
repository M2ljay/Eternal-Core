// The family wordmarks (src/coreWordmarks.ts; docs/eternal/brand/gemini-wordmarks-2026-12-05.txt) and where Core uses
// them (brand README, "Wordmarks").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const wm = loadTs("coreWordmarks.ts");
const art = loadTs("coreMarkArt.ts");
const { buildFamilyWordmarkSvg, wordmarkHeart, WORDMARK_PLACEMENTS, WORDMARK_ALPHABET, WORDMARK_FINISHES } = wm;
const COLOURS = { eternal: "#FF4FB4", core: "#E0314A", aincrad: "#3E8BFF", "log-pose": "#FF8A1F", netrunner: "#D9F23A", jarvis: "#39D0FF" };
const ids = (svg) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const heartOf = (svg) => /<g data-wordmark-heart="[^"]+" transform="[^"]+">(.*)<\/g><\/svg>$/.exec(svg)?.[1] ?? "";

test("every family branch has a wordmark, in the locked order", () => {
  assert.deepEqual(Object.keys(WORDMARK_PLACEMENTS), [...art.FAMILY_BRANCHES]);
  assert.deepEqual(Object.keys(COLOURS), [...art.FAMILY_BRANCHES]);
  for (const b of art.FAMILY_BRANCHES) assert.equal(art.FAMILY_INFO[b].colour, COLOURS[b], `${b}: locked colour`);
});

test("each wordmark is a valid standalone SVG with sizes, viewBox and one heart in its signature letter", () => {
  for (const b of art.FAMILY_BRANCHES) for (const finish of WORDMARK_FINISHES) {
    const svg = buildFamilyWordmarkSvg(b, { finish, height: 24, idPrefix: "t-" });
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="[\d.]+" height="24" viewBox="0 0 [\d.]+ 112"/, `${b} ${finish}`);
    assert.ok(svg.endsWith("</svg>"));
    assert.equal((svg.match(/data-wordmark-heart=/g) ?? []).length, 1, `${b} ${finish}: one heart`);
    const place = WORDMARK_PLACEMENTS[b];
    const letters = [...place.word].filter((ch) => ch !== " ").length;
    assert.equal((svg.match(/<path transform="translate\(/g) ?? []).length, letters, `${b}: one path per letter`);
    // The accent letter is drawn with its placement's glyph (A_OPEN for Eternal and Jarvis).
    assert.ok(svg.includes(`d="${WORDMARK_ALPHABET[place.glyph].d}"`), `${b}: accent glyph`);
    // Balanced tags: the heart's elements are all self-closing, so only <svg>, <g>, <defs>, <linearGradient> open.
    for (const tag of ["svg", "g", "defs", "linearGradient"]) {
      const open = (svg.match(new RegExp(`<${tag}[\\s>]`, "g")) ?? []).length, close = (svg.match(new RegExp(`</${tag}>`, "g")) ?? []).length;
      assert.equal(open, close, `${b} ${finish}: <${tag}> balanced`);
    }
  }
});

test("the accent index names the letter that holds the heart", () => {
  const expected = { eternal: "A", core: "O", aincrad: "R", "log-pose": "O", netrunner: "U", jarvis: "A" };
  for (const b of art.FAMILY_BRANCHES) {
    const place = WORDMARK_PLACEMENTS[b];
    assert.equal(place.word[place.accentIndex], expected[b], b);
    assert.ok(place.glyph.startsWith(expected[b]), `${b}: glyph ${place.glyph}`);
  }
  assert.equal(WORDMARK_PLACEMENTS["log-pose"].word, "LOG POSE");
  assert.equal(WORDMARK_PLACEMENTS["log-pose"].accentIndex, 5, "the O in POSE");
});

test("width follows the word, the tracking and the height", () => {
  const a = buildFamilyWordmarkSvg("core", { height: 24 }), b = buildFamilyWordmarkSvg("core", { height: 48 }), c = buildFamilyWordmarkSvg("core", { height: 24, tracking: 40 });
  const w = (svg) => Number(/width="([\d.]+)"/.exec(svg)[1]);
  assert.ok(Math.abs(w(b) - 2 * w(a)) < 0.02);
  assert.ok(w(c) > w(a));
  // CORE: C 72 + O 78 + R 72 + E 62, three gaps of 24, padding 6 each side.
  assert.equal(wm.wordmarkWidthUnits("core"), 72 + 78 + 72 + 62 + 3 * 24 + 12);
  assert.match(a, /viewBox="0 0 368 112"/);
});

test("gradient ids are scoped by idPrefix, so several wordmarks can share one DOM", () => {
  const seen = new Set();
  for (const b of art.FAMILY_BRANCHES) for (const prefix of ["a-", "b-"]) {
    const svg = buildFamilyWordmarkSvg(b, { finish: "metal", idPrefix: prefix });
    const own = ids(svg);
    assert.ok(own.length >= 1, `${b}: metal has a gradient`);
    for (const id of own) {
      assert.ok(id.startsWith(prefix), `${id} carries ${prefix}`);
      assert.ok(!seen.has(id), `${id} unique across branches and prefixes`);
      seen.add(id);
      assert.ok(svg.includes(`url(#${id})`), `${id} is used`);
    }
    assert.ok(svg.includes('stop-color="#FFFFFF"') && svg.includes('stop-color="#E4EBF4"') && svg.includes('stop-color="#B8C4D4"') && svg.includes('stop-color="#8795A8"'));
  }
  for (const finish of ["flat", "mono-white", "mono-black"]) assert.deepEqual(ids(buildFamilyWordmarkSvg("core", { finish, idPrefix: "x-" })), [], `${finish}: no ids`);
});

test("metal and flat carry each branch's locked colour in its heart", () => {
  for (const b of art.FAMILY_BRANCHES) for (const finish of ["metal", "flat"]) {
    const heart = heartOf(buildFamilyWordmarkSvg(b, { finish }));
    assert.ok(heart.toUpperCase().includes(COLOURS[b]), `${b} ${finish}: ${COLOURS[b]}`);
  }
  assert.ok(buildFamilyWordmarkSvg("core", { finish: "flat" }).includes('fill="#D6DCE4"'), "flat letters are platinum");
  assert.ok(heartOf(buildFamilyWordmarkSvg("core")).includes("#FFF7F6"), "Core's hot core");
  assert.ok(heartOf(buildFamilyWordmarkSvg("jarvis")).includes("#F2FDFF"), "Jarvis's filament");
});

test("one-colour finishes emit no colour, only white or black", () => {
  for (const b of art.FAMILY_BRANCHES) for (const finish of ["mono-white", "mono-black"]) {
    const svg = buildFamilyWordmarkSvg(b, { finish });
    const hexes = new Set((svg.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).map((h) => h.toUpperCase()));
    for (const hex of hexes) assert.ok(hex === "#FFFFFF" || hex === "#000000", `${b} ${finish}: ${hex}`);
    assert.ok(!/url\(#/.test(svg), `${b} ${finish}: no gradient`);
    const letters = finish === "mono-white" ? "#FFFFFF" : "#000000";
    assert.ok(svg.includes(`<g fill="${letters}" fill-rule="evenodd">`), `${b} ${finish}: letters`);
  }
});

test("Log Pose drops its bezel (the O is the bezel): three domes, no circle centred on the heart", () => {
  for (const style of ["hero", "flat", "mono"]) {
    const heart = wordmarkHeart("log-pose", style);
    assert.ok(!/<circle cx="0" cy="0"/.test(heart), `${style}: no bezel ring`);
    const domes = new Set([...heart.matchAll(/<circle cx="(-?[\d.]+)" cy="(-?[\d.]+)" r="5\.[58]"/g)].map((m) => `${m[1]},${m[2]}`));
    assert.deepEqual([...domes].sort(), ["-6.9,-4.6", "0,7.4", "6.9,-4.6"], `${style}: the three domes`);
    assert.equal((heart.match(/<line /g) ?? []).length, 3, `${style}: three needles`);
  }
  assert.ok(wordmarkHeart("log-pose", "hero").includes('stroke="#FFF6EB"'), "white needles");
});

test("Aincrad keeps only the NerveGear visor inside the R: no helmet shell", () => {
  const shell = "M 0,-21.5";
  for (const style of ["hero", "flat", "mono"]) {
    const heart = wordmarkHeart("aincrad", style);
    assert.ok(!heart.includes(shell), `${style}: no shell`);
    assert.ok(heart.includes("M -14.2,-6.4"), `${style}: visor`);
    assert.ok(!heart.includes("<circle"), `${style}: no helmet studs`);
  }
  const hero = wordmarkHeart("aincrad", "hero");
  for (const colour of ["#0C2252", "#5AA0FF", "#3E8BFF", "#F0F8FF"]) assert.ok(hero.includes(colour), `hero visor: ${colour}`);
  assert.equal((hero.match(/<path /g) ?? []).length, 3, "visor, glow lens, highlight");
  // One colour: alone, the visor is the white shape (the shell was the white field round a black visor).
  assert.match(wordmarkHeart("aincrad", "mono"), /^<g><path d="M -14\.2,-6\.4[^"]*" fill="#FFFFFF"\/>/);
});

test("Jarvis keeps the five bars and the filament, without the backing disc", () => {
  const hero = wordmarkHeart("jarvis", "hero");
  assert.ok(!hero.includes("<circle") && !hero.includes("<line"));
  assert.equal((hero.match(/<rect /g) ?? []).length, 6, "five bars and the filament");
  assert.equal((wordmarkHeart("jarvis", "flat").match(/<rect /g) ?? []).length, 5);
});

test("the full hearts are the family sheets' own (nothing redrawn)", () => {
  for (const b of ["eternal", "core", "netrunner"]) {
    assert.equal(wordmarkHeart(b, "hero"), art.FAMILY_HEARTS[b].onDark, b);
    assert.equal(wordmarkHeart(b, "flat"), art.FAMILY_HEARTS[b].flat, b);
    assert.equal(wordmarkHeart(b, "mono"), art.FAMILY_HEARTS[b].mono, b);
  }
});

test("Phase 2 wiring, by Vonn's rule: one brand mark per screen, never a wordmark beside its own emblem", () => {
  const marks = readFileSync(join(src, "coreMarks.tsx"), "utf8");
  assert.match(marks, /export function FamilyWordmark\(/);
  assert.match(marks, /useId\("cwm"\)/);
  assert.match(marks, /buildFamilyWordmarkSvg\(branch, \{ height, finish, tracking, idPrefix: id \}\)/);
  // About: CORE wordmark as the title, no large family mark beside it; ETERNAL (flat) only in the maker line.
  const about = /export function CoreAbout[\s\S]*?\n}\n?/.exec(marks)[0];
  assert.match(about, /<FamilyWordmark branch="core" height=\{44\}/);
  assert.match(about, /<MakerLine maker=\{copy\.maker\} \/>/);
  assert.doesNotMatch(about, /<CoreMark |<CoreEmblem /, "no emblem beside the wordmark");
  const maker = /export function MakerLine[\s\S]*?\n}\n/.exec(marks)[0];
  assert.match(maker, /<FamilyWordmark branch="eternal" height=\{height\} finish="flat" tracking=\{28\} \/>/);
  assert.match(maker, /height = 16/, "the maker wordmark at 16 px or more");
  // CoreLockup has no caller: left as it was (the Steam menu's lockup is CSS, coreUiStyles.ts).
  const lockup = /export function CoreLockup[\s\S]*?\n}\n/.exec(marks)[0];
  assert.ok(!lockup.includes("FamilyWordmark"));
  // Dashboard header: the wordmark alone.
  const dash = readFileSync(join(src, "DashboardPage.tsx"), "utf8");
  const header = dash.slice(dash.indexOf("function Header"), dash.indexOf("ph-section-name", dash.indexOf("function Header")));
  assert.match(header, /<FamilyWordmark branch="core" height=\{30\} \/>/);
  assert.doesNotMatch(header, /CoreEmblem|ph-brand-word/);
  // Only CORE and ETERNAL wordmarks anywhere in Core's UI, and ETERNAL only in coreMarks.tsx (About's maker line).
  for (const file of readdirSync(src).filter((f) => /\.(ts|tsx)$/.test(f))) {
    const text = readFileSync(join(src, file), "utf8");
    for (const m of text.matchAll(/(?:FamilyWordmark branch=|buildFamilyWordmarkSvg\()"([a-z-]+)"/g)) {
      assert.ok(m[1] === "core" || (m[1] === "eternal" && file === "coreMarks.tsx"), `${file}: ${m[1]} wordmark`);
    }
  }
});

test("the maker line keeps a localized prefix and falls back to plain text", () => {
  const marks = loadTs("coreMarks.tsx", { "./decky": { SP_REACT: { useMemo: (f) => f() } } });
  assert.deepEqual(marks.splitMaker("by Eternal"), { prefix: "by" });
  assert.deepEqual(marks.splitMaker("di Eternal"), { prefix: "di" });
  assert.deepEqual(marks.splitMaker("Eternal"), { prefix: "" });
  assert.equal(marks.splitMaker("by Someone"), undefined);
});

test("an unknown branch throws instead of drawing nothing", () => {
  assert.throws(() => buildFamilyWordmarkSvg("vault"), /unknown family branch/);
});
