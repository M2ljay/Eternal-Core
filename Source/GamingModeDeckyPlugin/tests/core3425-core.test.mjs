// Eternal Core 3.4.25 (agent m4/3425-core): queue AF2, AF3, AF4, AF5, AF7, AH4 and AK1, each against the 3.4.24 tour
// (ui-tour-3.4.24-20261208-041503). Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const marksTs = loadTs("coreHasMarks.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const keeper = loadTs("coreLibraryKeeper.ts", {}, new Map());
const nav = loadTs("coreSettingsNav3424.ts", {}, new Map());
const icons = loadTs("coreLibraryIcons.ts", {}, new Map());

const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const liveMaps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key, i) => [key, `_h${map.length}${i}x${key.length}`]))]));
const sheet = styles.buildCoreUiCss(liveMaps);
const spec = (selector) => JSON.parse(JSON.stringify(marksTs.selectorSpecificity(selector)));
const beats = (a, b) => (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) > 0;

// ---- AF2 / AH4: the frame never scrolls; Play focused on screen one moves nothing ----

test("AF2/AH4: Big Picture's frame (div.BasicUI.GamepadMode, 22-game-steam: scrollTop 19) is clipped, not scrollable, on the library route", () => {
  assert.ok(sheet.applied.includes("core-frame-3425"));
  assert.match(sheet.css, /html\[data-core-ui\] \.BasicUI\.GamepadMode:is\(\[data-core-route="library"\] \*\):not\(#core-ui-boost\)\{overflow:clip !important\}/);
  assert.equal(styles.CORE_FRAME_3425.frame, ".BasicUI.GamepadMode");
});

test("AF2: the play section's controls cancel the scroll padding's air (Play's bottom 706 sat 5 px inside the 57 px padding)", () => {
  assert.equal(styles.core3425PlayScrollMarginPx(), -(styles.GAME_FOOTER_CLEAR_PX - styles.CORE_BACKING.footerPx));
  assert.equal(styles.core3425PlayScrollMarginPx(), -16);
  const section = styles.classSelector(liveMaps.appdetails, "PlaySection");
  assert.ok(section);
  assert.ok(sheet.css.includes(`${section}:is([data-core-page="game"] *) :is(.Focusable,.DialogButton,button):not(#core-ui-boost){scroll-margin-bottom:-16px !important}`));
  // Steam's Play (bottom 706 when nothing is scrolled) now clears the band: 758 - 57 + 16 = 717, the footer's top.
  assert.ok(706 <= 758 - styles.GAME_FOOTER_CLEAR_PX - styles.core3425PlayScrollMarginPx());
});

test("AF3: every image and video in Core's UI stays in the standard range (the 22-game-steam capture lifted x1.7)", () => {
  assert.match(sheet.css, /html\[data-core-ui\] body,html\[data-core-ui\] :is\(img,video\)\{dynamic-range-limit:standard !important\}/);
});

test("AF3: the playOpaque probe skips a layer drawn under the row (the action row's scrim, z-index -1)", () => {
  assert.match(source("coreUiChecks.ts"), /if \(Number\.parseInt\(String\(p\.zIndex\), 10\) < 0\) continue;/);
});

test("no :has() in the 3.4.25 CSS (rules and comments)", () => {
  assert.doesNotMatch(styles.core3425FrameCss("._x"), /:has\(/);
  const pane = source("coreGamePage.tsx");
  const block = pane.slice(pane.indexOf("export function CORE_COMMUNITY_ROM_CSS_3425"), pane.indexOf("const gameLocale"));
  assert.doesNotMatch(block.replace(/^\s*\/\/.*$/gm, ""), /:has\(/);
});

// ---- AF4: the ROM Community pane ranks over The Collector's plain-button rule ----

test("AF4: the pane's rows, pills and Start Walkthrough out-rank The Collector's page rule (0,4,1)", () => {
  const collector = spec('.romm-core-page button.DialogButton:not([class*="romm-"]):not([style*="background"])');
  const collectorFocus = spec('.romm-core-page button.DialogButton:not([class*="romm-"]):not([style*="background"]).gpfocus');
  const P = ".core-community-guides[data-core-community-guides]";
  const row = `${P} .core-guide-rows[data-core-guide-rows] .DialogButton.core-guide-row`;
  const pill = `${P} .core-guide-filters[data-core-guide-filters] .DialogButton.core-guide-pill`;
  const strip = `${P} .core-walkthrough-strip[data-core-walkthrough-strip] .DialogButton`;
  for (const sel of [row, pill, strip]) assert.ok(beats(spec(sel), collector), sel);
  for (const sel of [`${row}:is(.gpfocus,:focus-visible)`, `${pill}:is(.gpfocus,:focus-visible)`, `${strip}.gpfocus`]) assert.ok(beats(spec(sel), collectorFocus), sel);
  const src = source("coreGamePage.tsx");
  assert.match(src, /const P = "\.core-community-guides\[data-core-community-guides\]";/);
  assert.match(src, /\$\{strip\}\{background-color:#23282E!important\}/);
  assert.match(src, /\$\{row\}\{[^}]*background:transparent!important;background-image:none!important/);
  assert.match(src, /\$\{CORE_COMMUNITY_ROM_CSS_3425\(\)\}`;/, "appended to the pane's own sheet");
});

// ---- AF5: Notifications' rows ----

test("AF5: a row without a tabindex hands the focus to its own dropdown", () => {
  const dom = new JSDOM(`<div class="DialogContent"><div id="row" class="Panel Focusable"><div id="dd" tabindex="0">Email</div></div><div id="b" class="Panel Focusable" tabindex="0"></div><button id="c">x</button></div>`);
  const d = dom.window.document;
  assert.equal(nav.canTakeFocus(d.getElementById("row")), false);
  assert.equal(nav.focusTarget(d.getElementById("row")).id, "dd");
  assert.equal(nav.focusTarget(d.getElementById("b")).id, "b");
  assert.equal(nav.canTakeFocus(d.getElementById("c")), true);
  const src = source("coreSettingsNav3424.ts");
  assert.match(src, /const target = focusTarget\(rows\[index\]\);/);
  assert.match(src, /const focused: any = settingsFocus\(doc, event\.target\);/);
});

test("AF5: the tour's walk reads the focus inside the walked scroller first (Steam's sidebar keeps a .gpfocus of its own)", () => {
  assert.match(source("CoreUiTourPanel.tsx"), /const now = focusedWithin3425\(scroller\) \?\? focusedElement\(\);/);
});

// ---- AF7: marks once per element ----

test("AF7: the header re-marks the focus marks only when its state changed (not once per scroll frame)", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(headerChanged && hasState\.has\(doc\)\) markHasSoon\(doc, "focus"\);/);
  assert.doesNotMatch(ui, /\n    if \(hasState\.has\(doc\)\) markHasSoon\(doc, "focus"\);/);
});

test("AF7: a mark's subject prefix is its query without the trailing :has()", () => {
  const mark = (query, arg) => ({ attr: "data-core-has-1", query, focus: false, arg });
  assert.equal(marksTs.hasMarkPrefix(mark(".a .b:has(> .c)", "> .c")), ".a .b");
  assert.equal(marksTs.hasMarkPrefix(mark("html[data-core-ui] :has(> .w)", "> .w")), "html[data-core-ui] *");
  assert.equal(marksTs.hasMarkPrefix(mark(".x > :has(svg)", "svg")), ".x > *");
  assert.equal(marksTs.hasMarkPrefix(mark(".a:has(.b) .c", ".b")), undefined);
});

test("AF7: a DOM change marks its new elements and the ancestors above it, each once, and leaves the rest alone", () => {
  const dom = new JSDOM(`<body><div id="far" class="p"><i class="f"></i></div><div id="host" class="p"><div id="mid" class="p"></div></div></body>`);
  const d = dom.window.document;
  const marks = [{ attr: "data-core-has-1", query: ".p:has(.f)", focus: false, arg: ".f" }, { attr: "data-core-has-2", query: ".p:has(.gpfocus)", focus: true, arg: ".gpfocus" }];
  const state = marksTs.newHasMarkState();
  const added = d.createElement("div"); added.className = "p"; added.innerHTML = `<b class="f"></b>`;
  d.getElementById("mid").appendChild(added);
  marksTs.applyHasMarksIn(d, marks, state, [added], [d.getElementById("mid")]);
  assert.ok(added.hasAttribute("data-core-has-1"), "the new element");
  assert.ok(d.getElementById("mid").hasAttribute("data-core-has-1") && d.getElementById("host").hasAttribute("data-core-has-1"), "its ancestors");
  assert.ok(!d.getElementById("far").hasAttribute("data-core-has-1"), "an element outside the change is not touched (a pass marks it)");
  assert.ok(!d.querySelector("[data-core-has-2]"), "focus marks are the focus watch's");
  added.remove();
  marksTs.applyHasMarksIn(d, marks, state, [], [d.getElementById("mid")]);
  assert.ok(!d.getElementById("mid").hasAttribute("data-core-has-1") && !d.getElementById("host").hasAttribute("data-core-has-1"), "a removal unmarks the chain");
});

test("AF7: the mutation observer hands its parts to the mark writer (has-marks-new), passes still write every mark", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /perfTime\("has-marks-new", \(\) => \{ try \{ applyHasMarksIn\(doc, marks, entry\.state, subtrees, chains\); \}/);
  assert.match(ui, /markHas\(doc\);\r?\n\s+heads\.set\(doc/); // 3.5.6: the first part of every document ends with the marks
});

// ---- AH4: the focused item stays above the footer ----

test("AH4: a grid Steam did not scroll is corrected on the first check", () => {
  const listeners = {}, timers = [], scrolled = [];
  const scroller = { scrollTop: 100, getBoundingClientRect: () => ({ top: 144, bottom: 758 }), scrollBy: ({ top }) => scrolled.push(top) };
  const item = { closest: () => scroller, getBoundingClientRect: () => ({ top: 487, bottom: 745 }) };
  const view = { innerHeight: 758, setTimeout: (run) => { timers.push(run); return timers.length; }, clearTimeout: () => {}, performance: { now: () => 0 } };
  const doc = { defaultView: view, getElementsByClassName: () => [item], addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: () => {} };
  const stop = keeper.installLibraryKeeper(doc);
  listeners.focusin({ type: "focusin", target: item });
  timers.shift()();
  assert.deepEqual(scrolled, [38], "all-games-6's cover (bottom 745) up to the band (707)");
  stop();
});

test("AH4: on a game page's tab the keeper only scrolls down, and only an item that fits", () => {
  assert.equal(keeper.gamePageDelta({ top: 556, bottom: 801 }, { top: 0, bottom: 758 }, 758), 94);
  assert.equal(keeper.gamePageDelta({ top: 556, bottom: 701 }, { top: 0, bottom: 758 }, 758), 0);
  assert.equal(keeper.gamePageDelta({ top: -40, bottom: 100 }, { top: 0, bottom: 758 }, 758), 0, "never up (the sticky tab row owns the top)");
  assert.equal(keeper.gamePageDelta({ top: 100, bottom: 1400 }, { top: 0, bottom: 758 }, 758), 0, "taller than the band: Steam's");
});

// ---- AK1: Library tab icons one optical size ----

test("AK1 (Mark V): Aincrad's visor sits padded in the shared icon box, inside the other glyphs' 9-15 px", () => {
  const svg = icons.nerveGearIconSvg();
  assert.match(svg, /viewBox="-38 -39\.5 76 76"/);
  const tall = 35 / 76 * styles.CORE_TAB_ICON_PX, wide = 70 / 76 * styles.CORE_TAB_ICON_PX;
  assert.ok(tall >= 9 && tall <= 15 && wide <= styles.CORE_TAB_ICON_PX, `${tall} x ${wide}`);
  // Centred on the visor (y -19..16, centre -1.5).
  assert.equal(-39.5 + 76 / 2, -1.5);
});

// ---- Tour checks ----

test("checks3425Core: verdicts", () => {
  assert.deepEqual(checks.frameScrollVerdict([{ where: "div.BasicUI", top: 19, left: 0, overflow: "hidden" }]).map(r => r.ok), [false]);
  assert.deepEqual(checks.frameScrollVerdict([{ where: "div.BasicUI", top: 0, left: 0, overflow: "hidden" }]).map(r => r.ok), [false]);
  assert.deepEqual(checks.frameScrollVerdict([{ where: "div.BasicUI", top: 0, left: 0, overflow: "clip" }]).map(r => r.ok), [true]);
  assert.equal(checks.focusBandVerdict({ top: 487, bottom: 745 }, 758)[0].ok, false);
  assert.equal(checks.focusBandVerdict({ top: 443, bottom: 707 }, 758)[0].ok, true);
  assert.equal(checks.tabIconsVerdict([{ where: "a", width: 24, height: 24, offset: 0 }, { where: "b", width: 24, height: 24, offset: 0.6 }])[0].ok, true);
  assert.equal(checks.tabIconsVerdict([{ where: "a", width: 24, height: 24, offset: 0 }, { where: "vr", width: 30, height: 30, offset: 0 }])[0].ok, false);
  assert.equal(checks.tabIconsVerdict([{ where: "a", width: 24, height: 24, offset: 0 }, { where: "b", width: 24, height: 24, offset: 2 }])[0].ok, false);
  assert.equal(checks.romCommunityVerdict({ rows: ["rgb(42, 47, 54)"] })[0].ok, false, "33-game-rom-community's slabs");
  assert.equal(checks.romCommunityVerdict({ rows: ["rgba(0, 0, 0, 0)"], start: { fill: "rgb(42, 47, 54)", focused: false } })[0].ok, false);
  assert.equal(checks.romCommunityVerdict({ rows: ["rgba(0, 0, 0, 0)"], start: { fill: "rgb(35, 40, 46)", focused: false } })[0].ok, true);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3425Core\(doc, dom\),/);
});

test("checks3425Core on a page: the scrolled frame is named", () => {
  const dom = new JSDOM(`<html data-core-ui="1" data-core-route="library"><body><div class="BasicUI GamepadMode"></div></body></html>`);
  const frame = dom.window.document.querySelector(".BasicUI");
  Object.defineProperty(frame, "scrollTop", { value: 19 });
  const out = checks.checks3425Core(dom.window.document, {});
  assert.equal(out.find(r => r.id === "frameScroll")?.ok, false);
});
