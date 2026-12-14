// Eternal Core 3.5.5: the fixes from Vonn's 3.5.4 tours (docs/eternal/CORE-UI.md, "3.5.5 fixes").
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF (sources are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m = loadTs("core3505.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const lib = loadTs("coreLibraryStrip.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---- Item 1: the Library strip's title (Steam-like markup) ----
// Steam's Library as the 3.5.4 tour saw it: the tab row in the Library's page element, the open tab's grid scroller
// with 6 covers a row (the Library's LibraryItemBox capsules, an alt-text image each), the strip inside the page element.
// `rows` rows of covers 375 px apart in a 758 px window: row 3 starts below the window until Steam scrolls it in.
function steamLibrary({ rows = 4, tabs = ["Installed", "PlayStation"], open = 0 } = {}) {
  const names = ["Marvel Rivals", "Marvel vs. Capcom 2", "Marvel's Midnight Suns", "Marvel's Spider-Man Remastered", "Michael Jackson: The Experience", "Persona 3 Portable",
    "Persona 3 Reload", "Persona 4 Golden", "Persona 5 Dancing", "Red Dead Redemption", "Resident Evil 2", "Saints Row 2",
    "Apex Legends", "Aliens: Fireteam Elite", "NBA 2K1", "Bravely Default", "Dragon Ball Z: Shin Budokai", "100% Orange Juice",
    "Batman: Arkham Asylum Game of the Year Edition", "Hades", "Outlast", "Celeste", "Inside", "Limbo"];
  const covers = Array.from({ length: rows * 6 }, (_, i) => `<div class="_2VtGwcPkMtmnoRrJI0Vd7t Panel Focusable" tabindex="0" id="c${i}"><div class="_1XcZ3W8SPeqP_PJ5UJ7F9a"><img alt="${names[i % names.length]}"></div></div>`).join("");
  const dom = new JSDOM(`<body><div class="_3TjOmG3WG1rAF9z7CQBeWj" id="page"><div class="_1gfLNCqXlw9r3iMYrj4Gw2" id="row">${tabs.map((t, i) => `<div class="Tab${i === open ? " Selected" : ""}">${t}<span class="TabCount">${10 + i}</span></div>`).join("")}</div>` +
    `<div class="_3h0ivJ7mTUQGd1qKZZYcvO" id="grid" style="overflow-y:auto">${covers}</div></div></body>`);
  const { window } = dom, doc = window.document;
  Object.defineProperty(window, "innerWidth", { value: 1348 });
  Object.defineProperty(window, "innerHeight", { value: 758 });
  let scroll = 0;
  const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height, width, height, x: left, y: top });
  doc.getElementById("row").getBoundingClientRect = () => box(0, 40, 1348, 60);
  doc.getElementById("grid").getBoundingClientRect = () => box(36, 130, 1276, 628);
  for (let i = 0; i < rows * 6; i++) {
    const r = Math.floor(i / 6), c = i % 6;
    doc.getElementById(`c${i}`).getBoundingClientRect = () => box(44 + c * 218, 160 + r * 300 - scroll, 172, 258);
  }
  const focus = id => { for (const el of doc.querySelectorAll(".gpfocus")) el.classList.remove("gpfocus"); const el = doc.getElementById(id); el.classList.add("gpfocus"); el.focus(); return el; };
  return { window, doc, page: doc.getElementById("page"), row: doc.getElementById("row"), grid: doc.getElementById("grid"), focus, scrollTo: px => { scroll = px; } };
}
const titleOf = doc => doc.querySelector(`#core-library-strip .${strip.FOCUS_STRIP_TITLE_CLASS}`)?.textContent;
const named = (doc, tile) => strip.setFocusStripTitle(doc, tile, () => undefined);

test("item 1: a cover focused below the window (Steam scrolls it in after its focus) names the strip at once", () => {
  const lib3505 = steamLibrary();
  lib.syncLibraryStrip(lib3505.doc, { library: true, tabRow: lib3505.row, grid: lib3505.grid, host: lib3505.page, count: 54, countOf: () => 54 });
  named(lib3505.doc, lib3505.focus("c0"));
  assert.equal(titleOf(lib3505.doc), "Marvel Rivals");
  // Down twice: row 3 (top 760 in a 758 px window) holds Steam's focus before Steam has scrolled it in. 3.5.4 measured
  // it in the focus handler, found it off screen, emptied the title and never read it again.
  const below = lib3505.focus("c12");
  assert.ok(below.getBoundingClientRect().top >= 758, "the focused cover starts below the window");
  named(lib3505.doc, below);
  assert.equal(titleOf(lib3505.doc), "Apex Legends", "the title names the focused cover (3.5.4: \"\")");
  // Back up to row 2 while the page is scrolled down: the cover is above the window at the focus moment.
  lib3505.scrollTo(800);
  const above = lib3505.focus("c6");
  assert.ok(above.getBoundingClientRect().bottom <= 0);
  named(lib3505.doc, above);
  assert.equal(titleOf(lib3505.doc), "Persona 3 Reload", "3.5.4 left \"\" with Persona 3 Reload focused (library-installed-3)");
});

test("item 1: a grid the pass recorded for the previous tab no longer refuses this tab's covers", () => {
  const before = steamLibrary();
  const oldGrid = before.doc.createElement("div");
  before.page.appendChild(oldGrid);
  // The pass held back while the Library scrolled left the strip keyed to a grid that does not hold the focused cover.
  strip.syncFocusStrip(before.doc, "core-library-strip", { show: true, row: before.row, grid: oldGrid, host: before.page, meta: "54 games", tabKey: "Installed|54" });
  named(before.doc, before.focus("c3"));
  assert.equal(titleOf(before.doc), "Marvel's Spider-Man Remastered");
});

test("item 1: a tab switch clears the title in that frame; the previous tab's cover never names the new tab; every later move names it", async () => {
  const page = steamLibrary();
  let key = "Installed|54";
  let rereads = 0;
  const reread = () => { rereads++; named(page.doc, page.doc.querySelector(".gpfocus")); };
  strip.syncFocusStrip(page.doc, "core-library-strip", { show: true, row: page.row, grid: page.grid, host: page.page, meta: "54 games", tabKey: key, keyOf: () => key, reread });
  const old = page.focus("c9");
  named(page.doc, old);
  assert.equal(titleOf(page.doc), "Red Dead Redemption");
  // R1: the tab row says PlayStation before the next pass; the button's release reads the old cover, still connected.
  key = "PlayStation|33";
  named(page.doc, old);
  assert.equal(titleOf(page.doc), "", "cleared, and the previous tab's cover does not name the new tab");
  assert.equal(strip.focusStripTabChanged(page.doc, "core-library-strip"), true, "the pass is told the tab changed (its re-reads follow)");
  // Steam lands its focus on the new tab's first cover after the tab's own frame: the strip's own re-read names it.
  page.focus("c0");
  await sleep(220);
  assert.ok(rereads >= 1, "the strip read the focused cover again after refusing the old one");
  assert.equal(titleOf(page.doc), "Marvel Rivals");
  // The pass that follows records the same key: nothing is cleared again; every focus move names its cover.
  strip.syncFocusStrip(page.doc, "core-library-strip", { show: true, row: page.row, grid: page.grid, host: page.page, meta: "33 games", tabKey: key, keyOf: () => key, reread });
  for (const id of ["c1", "c7", "c13", "c2"]) { named(page.doc, page.focus(id)); assert.equal(titleOf(page.doc), page.doc.getElementById(id).querySelector("img").alt); }
  // Focus off the covers (the tab row): empty, as before.
  named(page.doc, undefined);
  assert.equal(titleOf(page.doc), "");
});

test("item 1: the strip keeps the no-left-clip placement; the focus handler reads no layout; the tour check needs the cover on screen", () => {
  const page = steamLibrary();
  strip.syncFocusStrip(page.doc, "core-library-strip", { show: true, row: page.row, grid: page.grid, host: page.page, meta: "54 games", tabKey: "Installed|54" });
  assert.match(page.doc.getElementById("core-library-strip").getAttribute("style"), /^top:100px;left:36px;width:1276px$/);
  const tile = page.doc.getElementById("c0");
  let measured = 0;
  tile.getBoundingClientRect = () => { measured++; return { left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 }; };
  named(page.doc, tile);
  assert.equal(measured, 0, "no getBoundingClientRect in the focus path (3.4.22 Z1)");
  const text = source("coreFocusStrip.ts");
  assert.doesNotMatch(text.slice(text.indexOf("export function tileNamesStrip")), /getBoundingClientRect\(\)/);
  assert.match(source("coreUiChecks.ts"), /if \(tile && tileNamesStrip\(strip, tile\) && onScreen\) \{/);
  assert.equal(m.tileAllowed({ isStale: true, staleUntil: 2000, now: 1000 }), false);
  assert.equal(m.tileAllowed({ isStale: true, staleUntil: 2000, now: 2500 }), true);
  assert.equal(m.tileAllowed({ isStale: false, now: 0 }), true);
  // The edge guard reads the focused cover once more after a focus event, and the pass's re-reads reach 1.6 s.
  const edge = source("coreCoverEdge.ts");
  assert.match(edge, /trail = view\.setTimeout\(trailRead, TRAIL_MS\);/);
  assert.deepEqual([...m.STRIP_REREAD_MS], [120, 300, 600, 1000, 1600]);
  assert.match(source("coreUi.ts"), /countOf: \(\) => openTabCount\(tabRow, dom\.tab, dom\.tabSelected, dom\.tabCount\), reread: again \}\);/);
});

// ---- Item 2: Quick Access's sizing pass ----
test("item 2: Quick Access is sized only while open, for a new panel or a resized window; the open sizes at once", () => {
  assert.equal(m.qamSizeDue({ open: false, unseen: false, key: "1348x758", lastKey: "1348x758" }), false, "the Library scrolling with Quick Access closed");
  assert.equal(m.qamSizeDue({ open: true, unseen: false, key: "1348x758", lastKey: "1348x758" }), true);
  assert.equal(m.qamSizeDue({ open: false, unseen: true, key: "1348x758", lastKey: "1348x758" }), true);
  assert.equal(m.qamSizeDue({ open: false, unseen: false, key: "1920x1080", lastKey: "1348x758" }), true);
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(qamSizeNeeded\(docs, current\.dom \?\? \{\}\)\) phase\("qam-size", /);
  assert.match(ui, /if \(now === "qam"\) \{ try \{ perfTime\("qam-size-open", \(\) => sizeQam\(docs, sheet\?\.dom \?\? \{\}\)\); \}/);
  assert.match(ui, /menus\.push\(\{ doc, element \}\); qamSeen\.add\(element\);/);
});

// ---- Item 3: the performance overlay level reaches the agent ----
test("item 3: a Quick Access read never puts back an older level; choices go through /core/quick", () => {
  assert.equal(m.overlayPollMaySync(3, 3, 0), true);
  assert.equal(m.overlayPollMaySync(3, 4, 0), false, "a choice was made while the read was out");
  assert.equal(m.overlayPollMaySync(3, 3, 1), false, "a choice is in flight");
  const api = source("api.ts");
  assert.match(api, /if \(answer\?\.overlay && overlayPollMaySync\(seen, overlayChoice, overlayChoiceBusy\)\) void syncOverlay/);
  assert.match(api, /export async function chooseOverlayLevel\(level: OverlayLevel\): Promise<boolean> \{/);
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /try \{ applied = await chooseOverlayLevel\("full"\); \} catch \{ applied = false; \}/);
  assert.match(rt, /try \{ return await chooseOverlayLevel\(level\); \} catch \{ return false; \}/);
  assert.doesNotMatch(rt, /applied = before === "full" \|\|/, "a stale Full no longer skips the change");
});

test("item 3: applyOverlayLevel reads the HUD fresh before deciding nothing needs changing", async () => {
  const overlay = loadTs("coreQuickOverlay.ts", {}, new Map());
  const key = Symbol.for("core.performanceOverlay.driver.v1");
  let state = { enabled: true, detail: 4, corner: 1, status: "Off" }; // the remembered read: Full; the agent: Off
  const calls = [];
  globalThis[key] = {
    read: () => state,
    refresh: async () => { calls.push("refresh"); state = { enabled: false, detail: 4, corner: 1, status: "Off" }; },
    change: async options => { calls.push(`change:${options.enabled ? options.detail : "off"}`); state = { ...state, enabled: options.enabled, detail: options.detail ?? state.detail }; return true; },
    holdSteam: async () => {}, releaseSteam: async () => {},
  };
  try {
    const ok = await overlay.applyOverlayLevel("full", {}, { source: "core", corner: "top-left" });
    assert.equal(ok, true);
    assert.deepEqual(calls, ["refresh", "change:4"], "the change reaches the agent although the old read said Full");
  } finally { delete globalThis[key]; }
});

test("item 3: the agent logs the frame counter's access once per start; the in-game line names it", () => {
  const host = readFileSync(join(root, "..", "GamingModeAgent", "GamingMode.Services", "AgentHost.cs"), "utf8").replace(/\r\n/g, "\n");
  assert.match(host, /logger\.Info\(\$"Performance overlay: frame counter access \{access\.Access\}/);
  assert.match(host, /frameAccess: frameAccessProbe\.Read\);/);
  const perf = loadTs("core3503Perf.ts", {}, new Map());
  const hud = { visible: false, level: null, rect: null, sensors: [], captureExcluded: false, stage: "NotStarted" };
  assert.match(perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "Off", hud, frameAccess: "missing" }).line, /; frame access missing$/);
});

// ---- Item 4: the tab row under the play bar ----
test("item 4: Steam's play section's own footer room under the tab row is not counted as the bar", () => {
  // Screen two: the row's top 40 px above the section's padded bottom (Core's 40 px footer room): the bar ends 0 px above.
  assert.equal(m.rowUnderPlayBar(110, 150, 40), 0);
  // At rest: 8 px under the section's bottom, as before.
  assert.equal(m.rowUnderPlayBar(764, 756, 40), 8);
  // A row inside the bar's content (not only its empty band) still reads as an overlap.
  assert.equal(m.rowUnderPlayBar(60, 150, 40), -90);
  // The ROM page (no padding read) is unchanged.
  assert.equal(m.rowUnderPlayBar(766, 758, 0), 8);
  const ui = source("coreUiChecks.ts");
  assert.match(ui, /if \(section && top\) \{ out\.rowBelowPlay = rowUnderPlayBar\(top\.top, section\.bottom, pad\); out\.rowBelowSection = /);
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  const steam = [{ rom: false, topBar: true, rowBelowPlay: 0, rowBelowSection: -40 }];
  const rom = [{ rom: true, topBar: true, rowBelowPlay: 8 }];
  assert.equal(tour.gameParity(steam, rom).ok, true, "0 against 8: within the 8 px slack");
  const off = tour.gameParity([{ rom: false, topBar: true, rowBelowPlay: -30, rowBelowSection: -70 }], rom);
  assert.match(off.failures[0], /tab row -30 px under the play bar on Steam, 8 px on the ROM page \(Steam's section box -70 px\)/);
});

// ---- Item 5: Media's empty state ----
test("item 5: Media's checks judge Big Picture's main window only (each popup read 'no captures and no empty state')", () => {
  const popup = new JSDOM(`<html data-core-page="media" data-core-main-window><head><title>QuickAccess_uid2</title></head><body><div data-react-nav-root></div></body></html>`).window.document;
  assert.deepEqual(checks.checkMediaEmpty(popup), [], "a popup is not asked");
  assert.deepEqual(checks.checkMediaEmptyPlate(popup), []);
  const main = new JSDOM(`<html data-core-page="media" data-core-main-window><head><title>Steam Big Picture Mode</title></head><body><div data-react-nav-root></div></body></html>`).window.document;
  assert.equal(checks.checkMediaEmpty(main).length, 1, "the main window is still judged");
  assert.equal(m.mediaCheckDoc({ main: true, overlay: false, title: "Steam Big Picture Mode" }), true);
  assert.equal(m.mediaCheckDoc({ main: true, overlay: false, title: "MainMenu_uid2" }), false);
  assert.equal(m.mediaCheckDoc({ main: false, overlay: false, title: "Steam Big Picture Mode" }), false);
  assert.equal(m.mediaCheckDoc({ main: true, overlay: true, title: "SP Overlay: 1/2/0" }), false);
});

test("item 5: the empty page's wrapper (the focused Panel) is marked plain in the same pass, by plain attributes", () => {
  assert.equal(m.mediaPlainCandidate({ control: false, image: false, chrome: false, inEmpty: false }), true, "div._1f9_BgoyE1cjqyeKD8dh9u.Panel");
  assert.equal(m.mediaPlainCandidate({ control: true, image: false, chrome: false, inEmpty: false }), false, "a button keeps its focus");
  assert.equal(m.mediaPlainCandidate({ control: false, image: true, chrome: false, inEmpty: false }), false, "a capture keeps its focus");
  assert.equal(m.mediaPlainCandidate({ control: false, image: false, chrome: true, inEmpty: false }), false);
  assert.equal(m.mediaFollowUpMs(false, true), m.MEDIA_FOLLOW_MS, "one more pass right after the empty state appears");
  assert.equal(m.mediaFollowUpMs(true, true), undefined);
  const ui = source("coreUi.ts");
  assert.match(ui, /markMediaPlain3505\(doc, root, hasBox\);/);
  assert.match(ui, /if \(follow !== undefined\) later\(\(\) => requestPass\("media-empty"\), follow\);/);
  assert.match(ui, /export const MEDIA_RECHECK_MS = 750;/);
  const sheet = source("coreUiStyles.ts");
  const rule = sheet.slice(sheet.indexOf('{ id: "media-empty-3505"'), sheet.indexOf("// 3.4.21 (Y5, tour 24 / 25"));
  assert.match(rule, /\$\{ROOT\} \[\$\{MEDIA_PLAIN_3505\}\]:is\(html\[\$\{MEDIA_EMPTY_ON_3505\}\] \*\)\$\{CORE_UI_BOOST\.repeat\(5\)\}/);
  assert.doesNotMatch(rule, /:has\(|\[class\*=/);
  assert.match(sheet, /export const MEDIA_EMPTY_ON_3505 = "data-core-media-empty-on";/);
  assert.match(sheet, /export const MEDIA_PLAIN_3505 = "data-core-media-plain";/);
});

// ---- Item 6: the smaller findings ----
test("item 6: the Control Map is exempt by its own marker; a star layer after the modal backdrop paints over it", () => {
  assert.equal(m.controlMapMarked3505({ focus: "controller", present: true }), true);
  assert.equal(m.controlMapMarked3505({ focus: "controller", present: false }), false);
  assert.equal(m.controlMapMarked3505({ focus: "list", present: true }), false);
  assert.match(source("coreUiChecks.ts"), /const card = doc\.querySelector\("\.core-control-map"\)/);
  assert.equal(m.starsPaintOver3505(4), true, "FOLLOWING");
  assert.equal(m.starsPaintOver3505(2), false, "PRECEDING: the Home Starfield behind a dialog's black");
  assert.equal(m.starsPaintOver3505(4 | 16), false, "a child is `contains`' case");
  // A modal backdrop with Core's star layer after it (pointer-events: none: never listed by elementsFromPoint).
  const { window } = new JSDOM(`<body><div class="ModalOverlayContent ModalOverlayBackground" id="m"></div><canvas data-core-ui-stars id="s"></canvas></body>`);
  const doc = window.document;
  const backdrop = doc.getElementById("m"), canvas = doc.getElementById("s");
  assert.equal(m.starsPaintOver3505(backdrop.compareDocumentPosition(canvas)), true);
});

test("item 6: Downloads' list scrollers are marked by their rows and keep the footer's room", () => {
  const dl = loadTs("coreDownloads.ts", {}, new Map());
  const { window } = new JSDOM(`<body><div id="nav"><div class="lists"><div><div class="_1ugNiylO2vKXhirsGocAxa" id="sched" style="overflow-y:auto"><div data-rbd-draggable-id="a">Marvel Rivals</div></div></div></div>` +
    `<div class="lists2"><section><div><div id="unsched" style="overflow-y:scroll"><div><div data-rbd-draggable-id="b">The Sims 4</div></div></div></div></section></div></div></body>`);
  const nav = window.document.getElementById("nav");
  dl.markDownloadsParts(nav, window);
  assert.equal(window.document.getElementById("sched").hasAttribute(dl.DL_SCROLLER_3505), true);
  assert.equal(window.document.getElementById("unsched").hasAttribute(dl.DL_SCROLLER_3505), true, "a list nested otherwise is marked too");
  const pages = loadTs("corePages3426.ts", {}, new Map());
  const css = pages.downloads3426Css({ lists: [] });
  assert.match(css, /\[data-core-dl-scroller\]:is\(html\[data-core-page="downloads"\] \*\)[^{]*\{padding-bottom:89px !important;scroll-padding-bottom:89px !important/);
  assert.doesNotMatch(css.slice(css.indexOf("data-core-dl-scroller")), /:has\(|\[class\*=/);
});

test("item 6: a walk stopped by its own step cap is not 'end not reached'; Home's title is still once its fade is over", () => {
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  const steps = Array.from({ length: tour.SCROLL_MAX_STEPS }, (_, i) => ({ moved: true, ms: 20, inView: true, delta: 300, top: i * 300, atEnd: false }));
  const summary = tour.walkSummary(steps, 758, [], 6);
  assert.equal(summary.reachedEnd, false);
  assert.equal(summary.capped, true);
  assert.equal(tour.walkWarning(summary), null, "library-all-games-6: 80 steps over 1,652 games");
  const short = tour.walkSummary(steps.slice(0, 10), 758, [], 2);
  assert.equal(short.capped, undefined);
  assert.equal(tour.walkWarning(short), "scroll: end not reached");
  assert.match(source("coreHomeScreen.tsx"), /setLayers\(prior => prior\.slice\(-1\)\.map\(layer => layer\.still \? layer : \{ \.\.\.layer, still: true \}\)\), T\.fadeMs \+ 50\);/);
});

// ---- Item 7: the boot's hand-off ----
test("item 7: the baseline's hand-off is the agent's own (the cue file's time), not the plugin's first read", () => {
  const m1 = loadTs("core3502M1.ts", {}, new Map());
  const host = {};
  m1.noteBootCue(host, { kind: "boot", state: "prelude", ageMs: 1000 }, 101_000);
  // The plugin loads 18.9 s after the boot frame and reads "handedOff" written 3.8 s earlier.
  const kept = m1.noteBootCue(host, { kind: "boot", state: "handedOff", ageMs: 18_900, handedOffAgeMs: 3_800 }, 118_900);
  assert.equal(kept.handedOffAt - kept.cueAt, 15_100);
  const old = {};
  m1.noteBootCue(old, { kind: "boot", state: "handedOff", ageMs: 18_900 }, 118_900);
  assert.equal(old[Symbol.for("core.baseline.bootCue")].handedOffAt - old[Symbol.for("core.baseline.bootCue")].cueAt, 18_900, "an older backend: as before");
  const agent = readFileSync(join(root, "..", "GamingModeAgent", "GamingMode.Services", "ProcessTools.cs"), "utf8").replace(/\r\n/g, "\n");
  assert.match(agent, /internal static bool StartRefused\(int exitCode\) => exitCode is 5 or 1058;/);
  assert.match(agent, /if \(StartRefused\(started\.ExitCode\)\) return false;\n\t\tThread\.Sleep\(250\);/);
  const a = readFileSync(join(root, "quick_settings", "core_boot_cue.py"));
  const b = readFileSync(join(root, "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "core_boot_cue.py"));
  assert.ok(a.equals(b), "the backend copy in Assets is byte-identical");
});

// ---- Rules ----
test("3.5.5: the design brief in new code (no Steam blue, no relational or substring selectors, no 'gold')", () => {
  for (const file of ["core3505.ts", "coreFocusStrip.ts"]) {
    const text = source(file);
    assert.doesNotMatch(text, /\bgold\b/i, file);
    assert.doesNotMatch(text, /:has\(|\[class\*=/, file);
    assert.doesNotMatch(text, /#1a9fff|#1999ff|#00ccff/i, file);
  }
});
