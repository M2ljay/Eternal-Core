// Eternal Core 3.4.21: Y0 (Library speed: measured, then cheaper), Y1 (the focused cover stays on screen), Y2 (visible
// focus, the strip on every tab), Y3 (Home > Achievements never empty). docs/eternal/QUEUE-3.4.15.md, "Tour 3.4.20".
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const perf = loadTs("corePerf.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const keeper = loadTs("coreLibraryKeeper.ts", {}, cache);
const settle = loadTs("coreSettleGuard.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const ach = loadTs("coreAchievements.ts", {}, cache);

// Every rule of the sheet, with a class map that answers every key (so every rule is built).
const anyMap = new Proxy({}, { get: (_, map) => typeof map === "string" ? new Proxy({}, { get: (_, key) => typeof key === "string" ? `M_${map}_${key}` : undefined, has: () => true }) : undefined, has: () => true });
const fullCss = styles.buildCoreUiCss(anyMap, {}).css.replace(/\/\*[^*]*\*\//g, "");
const splitTop = (text) => { const parts = []; let depth = 0, current = ""; for (const c of text) { if (c === "(") depth++; if (c === ")") depth--; if (c === "," && !depth) { parts.push(current); current = ""; } else current += c; } parts.push(current); return parts.map(part => part.trim()); };
const selectors = [...fullCss.matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap(([, selector]) => splitTop(selector));
const hasArgs = (selector) => { const out = []; let at = 0; while ((at = selector.indexOf(":has(", at)) >= 0) { let depth = 0, end = at + 4; for (; end < selector.length; end++) { if (selector[end] === "(") depth++; else if (selector[end] === ")" && !--depth) break; } out.push(selector.slice(at + 5, end)); at = end; } return out; };

// ---- Y0 (a): the tour measures ----

test("Y0a: Core's own work is counted and timed; a delta keeps only what moved", () => {
  perf.perfReset();
  perf.perfCount("a"); perf.perfCount("a", 2);
  assert.equal(perf.perfTime("b", () => 7), 7);
  const before = perf.perfSnapshot();
  perf.perfCount("a", 1);
  const delta = plain(perf.perfDelta(before, perf.perfSnapshot()));
  assert.deepEqual(Object.keys(delta), ["a"]);
  assert.equal(delta.a.n, 1);
  for (const [file, name] of [["coreUi.ts", "ui-sync"], ["coreUi.ts", "ui-observer"], ["coreUi.ts", "stars-paint"], ["coreCoverEdge.ts", "cover-edge"], ["coreSettleGuard.ts", "settle-guard"],
    ["coreTabFollow.ts", "tab-follow"], ["powerMenuPatch.ts", "power-menu-rows"], ["coreLibraryKeeper.ts", "library-keeper"]]) assert.match(source(file), new RegExp(`"${name}"`), `${file} counts ${name}`);
});

test("Y0a: a walk's frame timing: median, p95, frames over 33 ms, longest, long tasks with attribution, mutations and Core per second", () => {
  const deltas = [...Array(90).fill(16.7), ...Array(8).fill(40), 120, 16.6];
  const summary = plain(tour.perfSummary({ elapsedMs: 2000, deltas, longTasks: [{ duration: 80, by: "window:BPM" }, { duration: 60, by: "window:BPM" }, { duration: 55, by: "self" }],
    mutations: { records: 100, added: 300, classes: 40, styles: 10 }, core: { "ui-sync": { n: 2, ms: 6 }, idle: { n: 0, ms: 0 } } }));
  assert.equal(summary.frames, 100);
  assert.equal(summary.medianMs, 16.7);
  assert.equal(summary.p95Ms, 40);
  assert.equal(summary.over33, 9);
  assert.equal(summary.longestMs, 120);
  assert.equal(summary.longTasks, 3);
  assert.equal(summary.longTaskMs, 195);
  assert.deepEqual(summary.longTaskBy, ["window:BPM 140 ms", "self 55 ms"]);
  assert.equal(summary.mutationsPerS, 50);
  assert.equal(summary.classPerS, 20);
  assert.deepEqual(summary.core, { "ui-sync": { perS: 1, msPerS: 3 } });
  assert.equal(summary.coreMsPerS, 3);
  assert.match(tour.perfLine(summary), /^100 frames: median 16\.7 ms, p95 40 ms, 9 over 33 ms, longest 120 ms; 3 long tasks \(195 ms\); 50 mutations\/s; Core 3 ms\/s$/);
  assert.equal(tour.perfLine(undefined), "");
});

test("Y0a: every walk is measured, paused while it captures, and its numbers ride on each capture into index.json", () => {
  const text = source("coreUiTour.ts");
  assert.match(text, /const probe = safe\(\(\) => deps\.perf\?\.start\(\), undefined\);/);
  assert.match(text, /safe\(\(\) => probe\?\.pause\(\), undefined\);\r?\n\s+await record\(`\$\{key\}-\$\{n\}`/);
  assert.match(text, /const perf = safe\(\(\) => probe\?\.stop\(\), undefined\);/);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /perf: \{ start: startTourPerf \},/);
  assert.match(panel, /observe\(\{ entryTypes: \["longtask"\] \}\)/);
  assert.match(panel, /view\.requestAnimationFrame\(tick\)/, "frames of the page's own window");
  assert.match(panel, /summary\.perf \? <div className="core-tour-sub core-tour-perf">/, "the results show the line");
  const py = readFileSync(join(here, "..", "quick_settings", "ui_tour.py"), "utf8");
  assert.equal(py, readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "ui_tour.py"), "utf8"), "the shipped backend matches");
  assert.match(py, /perf = clean_perf\(scroll\.get\("perf"\)\)/);
  assert.match(py, /index\["perf"\] = perf/);
});

// ---- Y0 (b): no :has() anchored on an ancestor of the Library whose argument changes with the focus ----

test("Y0b: no :has() on <html> or <body> whose argument follows the focus; the Media empty-state rule uses Core's attribute", () => {
  const focusy = /gpfocus|:focus|aria-selected|data-core-moved|data-core-edge/;
  const high = selectors.filter(sel => /(^|[\s(])(html|body)(\[[^\]]*\])*:has\(/.test(sel) && hasArgs(sel).some(arg => focusy.test(arg)));
  assert.deepEqual(high, [], "a :has() at the document's root re-ran on every D-pad move");
  assert.ok(selectors.some(sel => sel.includes(":is(.core-media-empty,[data-core-downloads-route-empty]):is(html[data-core-side-open] *)")));
  // The audit, as numbers (the report's evidence): every focus-dependent :has() left is anchored on a menu row, a
  // Settings list item, the top bar's search field or Search's pill, never on an ancestor of the Library's grid.
  const left = selectors.filter(sel => hasArgs(sel).some(arg => focusy.test(arg)));
  for (const sel of left) assert.doesNotMatch(sel, /GamepadLibrary[^ ]*:has\(|GamepadTabbedPage[^ ]*:has\([^)]*(gpfocus|focus)|LibraryItemBox[^ ]*:has\(/, sel.slice(0, 120));
});

// ---- Y0 (c): the stars hold still behind a long grid ----

test("Y0c: behind the Library (its marked grid), Media and Search the stars are drawn once, not every frame", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /: gridOnScreen\(surface\.doc\) \? "still-grid" : undefined;/);
  assert.match(ui, /for \(const scroller of libraryScrollers\) if \(\(scroller as any\)\.ownerDocument === doc && \(scroller as any\)\.isConnected\) return true;/);
  const coreUi = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  assert.equal(coreUi.starsHeldOnPage("media"), true);
  assert.equal(coreUi.starsHeldOnPage("search"), true);
  assert.equal(coreUi.starsHeldOnPage("game"), false);
  assert.equal(coreUi.starsHeldOnPage(""), false, "Home keeps its moving stars");
});

// ---- Y0 (d): Steam's per-cover glow is not drawn ----

test("Y0d: Steam's blurred glow copy behind every Library cover is display:none", () => {
  const css = styles.buildCoreUiCss({ appgrid: { AppGridSectionLabel: "_AL", LibraryImageBackgroundGlow: "_GLOW" } }, {}).css;
  assert.match(css, /_GLOW\._GLOW[^{]*\{opacity:0 !important;display:none !important;filter:none !important\}/);
});

// ---- Y0 (e): Core's observers on the Library ----

test("Y0e: no document-wide class observer; the power menu's patcher reads added nodes once a frame", () => {
  const follow = source("coreTabFollow.ts");
  assert.doesNotMatch(follow, /\.observe\(|attributeFilter:/);
  const power = source("powerMenuPatch.ts");
  assert.match(power, /if \(\(added\.length \|\| whole\) && frame === undefined\) \{ try \{ frame = win\.requestAnimationFrame\(flush\);/);
  assert.doesNotMatch(power, /new Observer\(\(\) => patchDocument\(doc\)\)/);
});

// ---- Y1: the grid starts under the strip; the focused cover is kept on screen ----

test("Y1: an absolutely placed grid scroller starts under the strip (no cover under the tab row or the strip)", () => {
  const coreUi = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  // 14-library-nintendo-3.json: _TabContentsScroll top 0, the tab row's host ends at 122, the strip is 30 px.
  assert.equal(coreUi.libraryTopOffset(122, 0), 152);
  assert.equal(coreUi.libraryTopOffset(30, 40), 30, "a row above the scroller: the strip only");
  assert.equal(coreUi.libraryTopOffset(undefined, 0), 30);
  const css = styles.buildCoreUiCss({ header: { Header: "_H" } }, {}).css;
  assert.match(css, /\[data-core-library-scroller="top"\]\[style\*="--core-library-top"\]\{top:var\(--core-library-top\) !important;padding-top:16px !important;scroll-padding-top:16px !important\}/);
  assert.match(css, /\[data-core-library-scroller\]:not\(\[data-core-library-scroller="top"\]\)\[style\*="--core-library-top"\]\{padding-top:var\(--core-library-top\)/, "the padding only for a scroller in the flow");
  assert.match(source("coreUi.ts"), /if \(String\(doc\.defaultView\?\.getComputedStyle\?\.\(el\)\?\.position\) === "absolute"\) mode = LIBRARY_SCROLLER_TOP_MODE;/);
  // The tour check: a grid above the strip's bottom.
  assert.equal(checks.gridUnderStripVerdict(152, 152).ok, true);
  assert.match(checks.gridUnderStripVerdict(0, 152).why, /152 px above/);
});

test("Y1: the keeper scrolls the focused cover into the band under the strip and above the footer", () => {
  // 10-library-all-games-6.json: the focused cover at 835..1099 in a 758 px window (32x below in the walk).
  const band = keeper.keeperBand({ top: 152, bottom: 758 }, 758);
  assert.deepEqual(plain(band), { top: 154, bottom: 758 - 51 });
  assert.equal(keeper.keeperDelta({ top: 835, bottom: 1099 }, band), 1099 - 707);
  assert.equal(keeper.keeperDelta({ top: 100, bottom: 364 }, band), 100 - 154, "under the strip: scrolled up");
  assert.equal(keeper.keeperDelta({ top: 300, bottom: 564 }, band), 0, "inside: left alone");
  assert.equal(keeper.keeperDelta({ top: 200, bottom: 900 }, band), 46, "taller than the band: its top");
  assert.match(source("coreUi.ts"), /keeperWatch\.set\(doc, installLibraryKeeper\(doc, perfCount\)\)/);
});

test("Y1: the keeper waits for Steam's scroll to stop, then scrolls once", () => {
  const listeners = {}, timers = [];
  let scrollTop = 0, scrolled = [];
  const scroller = { get scrollTop() { return scrollTop; }, getBoundingClientRect: () => ({ top: 152, bottom: 758 }), scrollBy: ({ top }) => { scrolled.push(top); } };
  // 3.4.26 (AM1): a cover partly on screen (wholly under the band, it is brought up at once: core3426-pages.test.mjs).
  const item = { closest: () => scroller, getBoundingClientRect: () => ({ top: 600, bottom: 864 }) };
  const view = { innerHeight: 758, setTimeout: (run) => { timers.push(run); return timers.length; }, clearTimeout: () => {}, performance: { now: () => 0 } };
  const doc = { defaultView: view, getElementsByClassName: () => [item], addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: () => {} };
  const stop = keeper.installLibraryKeeper(doc);
  listeners.focusin();
  // 3.4.25 (AH4): the keeper reads the scroll position at the focus move; Steam has started its own scroll since.
  scrollTop = 20;
  timers.shift()(); // first look: the scroll position is new, look again
  scrollTop = 40; timers.shift()(); // still moving
  timers.shift()(); // still: scroll by the difference
  assert.deepEqual(scrolled, [157]);
  stop();
});

// ---- Y2: the strip on every tab, named from the landing cover; the guard keeps the end state ----

test("Y2: a tab that does not scroll still has its grid found (VR, Xbox, Completed: 'no strip')", () => {
  const coreUi = loadTs("coreUi.ts", { "./decky": {} }, new Map());
  const scroller = { overflowY: "auto", scrollHeight: 400, clientHeight: 758, matches: () => false };
  const cell = { overflowY: "visible", scrollHeight: 10, clientHeight: 10, matches: () => false, parentElement: scroller };
  const tile = { parentElement: cell };
  scroller.parentElement = { overflowY: "visible", matches: () => true, parentElement: null };
  const doc = { defaultView: { getComputedStyle: (node) => ({ overflowY: node.overflowY }) } };
  assert.equal(coreUi.scrollParent(tile, doc), undefined, "nothing overflows");
  assert.equal(coreUi.libraryScroller(tile, doc, "._L"), scroller);
  assert.match(source("coreUi.ts"), /const scroller = tiles\.length \? libraryScroller\(tiles\[0\], doc, dom\.library\) : undefined;/);
  // 3.4.22 (Z2, Z15): every pass after a tab switch names the landing cover, empty strip or not.
  assert.match(source("coreUi.ts"), /const tile = title \? coverOf\(focusedElement\(doc\), dom\.capsule\) : undefined;/, "the strip is named from the landing cover");
});

test("Y2: the settle guard holds only transitions and animations, never the focused end state; a focus with no direction settles", () => {
  const css = settle.settleCss([".cover"]);
  const bodies = [...css.matchAll(/\{([^{}]*)\}/g)].map(match => match[1]).filter(body => body.includes(":"));
  assert.ok(bodies.length);
  for (const body of bodies) for (const declaration of body.split(";").filter(Boolean)) assert.match(declaration.trim(), /^(transition|animation):none !important$/, declaration);
  const listeners = {}, attrs = new Set();
  const doc = { documentElement: { hasAttribute: name => attrs.has(name), setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name) },
    head: { appendChild: () => {} }, getElementById: () => null, createElement: () => ({}), activeElement: null, marks: [{ id: "A" }], getElementsByClassName() { return this.marks; },
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); }, removeEventListener: () => {} };
  let now = 0;
  const stop = settle.installSettleGuard({ docs: () => [doc], now: () => now, interval: 1e9 });
  const fire = (type, detail) => { for (const fn of listeners[type] ?? []) fn({ detail }); };
  fire("vgp_onbuttondown", { button: 10 }); doc.marks = [{ id: "B" }]; now += 30; fire("vgp_onbuttonup", {});
  assert.equal(attrs.has("data-core-moved"), true, "the D-pad moved it");
  now += 2000; fire("focusin", {});
  assert.equal(attrs.has("data-core-moved"), false, "a tab opened through the model lands still");
  stop();
});

test("Y2: the tour's press counts once Steam has moved its focus class, even after the release", async () => {
  const listeners = {}, attrs = new Set();
  const doc = { documentElement: { hasAttribute: name => attrs.has(name), setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name) },
    head: { appendChild: () => {} }, getElementById: () => null, createElement: () => ({}), activeElement: null, marks: [{ id: "A" }], getElementsByClassName() { return this.marks; },
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); }, removeEventListener: () => {} };
  const stop = settle.installSettleGuard({ docs: () => [doc], now: () => Date.now(), interval: 1e9 });
  const fire = (type, detail) => { for (const fn of listeners[type] ?? []) fn({ detail }); };
  fire("vgp_onbuttondown", { button: 10 }); fire("vgp_onbuttonup", {});
  assert.equal(attrs.has("data-core-moved"), false, "not moved yet");
  doc.marks = [{ id: "B" }];
  await new Promise(resolve => setTimeout(resolve, 90));
  assert.equal(attrs.has("data-core-moved"), true, "the late move counts");
  stop();
});

// ---- Y3: Home > Achievements ----

test("Y3: The Collector's version-2 bridge is read (3.4.20 took version 1 only, so RetroAchievements vanished)", async () => {
  const bridge = { version: 2, getRecentUnlocks: async () => ({ ok: false, reason: "not_configured" }), openRomAchievements: async () => ({ ok: true }),
    getClosestToComplete: async () => ({ ok: true, items: [{ romId: 4, appId: 2147483900, game: "Super Metroid", platform: "SNES", earned: 44, total: 50, percent: 88 }] }) };
  const found = ach.collectorBridge({ __eternalCollectorAchievements: bridge });
  assert.equal(found, bridge);
  const closest = plain(await ach.fromBridge(found, "getClosestToComplete", 5, ach.raNearlyDone));
  assert.deepEqual(closest.map(entry => [entry.game, entry.unlocked, entry.total]), [["Super Metroid", 44, 50]]);
  assert.equal(ach.collectorBridge({ __eternalCollectorAchievements: { version: 2 } }), undefined, "a bridge without its reads is not one");
});

test("Y3: Steam's own answers fill the closest row and the next to earn when its progress cache is empty", () => {
  const answer = { data: { achieved: [{ strName: "A", rtUnlocked: 1 }], unachieved: [{ strName: "B", flAchieved: 40 }, { strName: "C", flAchieved: 10 }] } };
  assert.deepEqual(plain(ach.steamProgress(answer, { appid: 7, name: "Hades" })), { source: "steam", game: "Hades", appId: 7, unlocked: 1, total: 3 });
  assert.equal(ach.steamProgress({ data: { achieved: [], unachieved: [{}] } }, { appid: 7, name: "Hades" }), undefined, "not started");
  assert.equal(ach.steamProgress({ data: { achieved: [{}], unachieved: [] } }, { appid: 7, name: "Hades" }), undefined, "finished");
  const twice = ach.uniqueClosest([[{ source: "steam", game: "Hades", appId: 7, unlocked: 1, total: 3 }], [{ source: "steam", game: "Hades", appId: 7, unlocked: 1, total: 3 }]]);
  assert.equal(twice.length, 1);
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /const played = recentSteamGames\(STEAM_GAMES \+ FALLBACK_GAMES\)/, "more played games asked, not only those in the cache");
  assert.match(tab, /mergeClosest\(\[uniqueClosest\(\[steamClosest\(cache, nameOf\), asked, raClosest \?\? \[\]\]\)\]\)/);
  // 3.4.22 (Z3): the same rule, counted once for the tour's attributes.
  assert.match(tab, /const shown = recent\.length \+ closest\.length \+ next\.length;\r?\n\s*if \(data && !shown(?: && settled)?\) return/, "the next to earn is something to show");
});
