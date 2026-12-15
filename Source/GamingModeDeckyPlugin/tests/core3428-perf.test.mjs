// Eternal Core 3.4.28 (agent m4/3428-perf): queue AW7/AX1 (Library long tasks), AW5 (Power menu backdrop), BB5 (Warp
// after the game's window), against the 3.4.27 tours (ui-tour-3.4.27-20261209-161323 index.json per-step perf,
// 82-power-menu; in-game tour 20261209-173535 launch notes). Regexes over source files never use a bare "\n" (CI checks
// out with CRLF): sources are normalised first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const perf = loadTs("core3428Perf.ts", {}, cache);
const has = loadTs("coreHasMarks.ts", {}, cache);
const styles = loadTs("coreUiStyles.ts", {}, cache);
const core27 = loadTs("core3427Core.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const launch = loadTs("coreLaunchScreen.ts", {}, cache);
const reactStub = { createElement: () => null, cloneElement: (e) => e, Fragment: "f", useEffect() {}, useLayoutEffect() {}, useRef: () => ({}), useState: (v) => [v, () => {}], useCallback: (f) => f };
const power = loadTs("powerMenuPatch.ts", { "./decky": { DFL: {}, SP_REACT: reactStub } }, new Map());

// Steam's class maps as the fixture names them (key -> _h_<map>_<key>), the sheet built from them, and its marks.
const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const maps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key) => [key, `_h_${map}_${key}`]))]));
const sheet = styles.buildCoreUiCssSource(maps, {});
const marks = sheet.hasMarks;

// A Library page like 17-library-retro (a tab row, 240 covers of 9 nodes, header, footer) in a document of ~2,200 elements.
function libraryDoc(extra = "") {
  const cover = `<div class="_h_portrait_LibraryItemBox Panel Focusable"><div class="a"><div class="b"><img src="x.jpg"></div></div><div class="c"><div class="d"></div><div class="e"><svg><path/></svg></div></div></div>`;
  const tabs = Array.from({ length: 6 }, () => `<div class="_h_tabbedpage_Tab Panel Focusable"><span>Tab</span><svg><path/></svg></div>`).join("");
  return new JSDOM(`<!doctype html><html data-core-ui="1" data-core-page="library" data-core-route="library"><head></head><body><div data-react-nav-root>
<div class="_h_header_Header"><div class="Panel Focusable"><img></div><div class="avatarHolder"><img></div></div>
<div class="_h_library_GamepadLibrary"><div class="_h_tabbedpage_TabRow">${tabs}</div><div class="grid">${Array.from({ length: 40 }, () => `<div class="row">${cover.repeat(6)}</div>`).join("")}</div></div>
<div class="_h_footer_BasicFooter"><div class="Panel"><img></div></div>${extra}</div></body></html>`).window.document;
}
// Before: every mark's relational query over the whole document (3.4.27). After: only the marks whose gates are open.
const runAll = (doc) => { let queries = 0; const out = new Map(); for (const mark of marks) { queries++; out.set(mark.attr, Array.from(doc.querySelectorAll(mark.query))); } return { out, queries }; };
const runGated = (doc) => { let queries = 0; const out = new Map(); const gates = new Map(); for (const mark of marks) { if (has.hasMarkGatesOpen(doc, mark, gates)) { queries++; out.set(mark.attr, Array.from(doc.querySelectorAll(mark.query))); } else out.set(mark.attr, []); } return { out, queries, gates: gates.size }; };
const same = (a, b) => [...a].every(([attr, list]) => { const other = b.get(attr) ?? []; return list.length === other.length && list.every((node, i) => node === other[i]); });
const msPerRun = (fn, doc, runs = 12) => { fn(doc); const t = performance.now(); for (let i = 0; i < runs; i++) fn(doc); return (performance.now() - t) / runs; };

// ---- AW7/AX1: has-marks ----

test("AW7: a mark's gates are the parts its query cannot match without (classes, attributes; :is/:where/:has arguments; lists as one gate; never :not)", () => {
  const gates = (query) => plain(has.hasMarkGates({ attr: "x", query, focus: false, arg: "" }));
  assert.deepEqual(gates('html[data-core-ui] .Focusable:is([data-core-page="media"] *):has(img)'), [".Focusable", '[data-core-page="media"]']);
  assert.deepEqual(gates("html[data-core-ui] ._A._A:not(#core-ui-boost):not([data-core-wide]) .Panel.Focusable:has(> * > ._C)"), ["._A", ".Panel", ".Focusable", "._C"]);
  assert.deepEqual(gates('html[data-core-ui] [data-react-nav-root]:is(html[data-core-page="media"]:has(.core-media-empty) *) .Focusable:has(img)'),
    ["[data-react-nav-root]", '[data-core-page="media"]', ".core-media-empty", ".Focusable"]);
  assert.deepEqual(gates("html[data-core-ui] :has(> .decky-weather-topbar-temp)"), [".decky-weather-topbar-temp"]);
  assert.deepEqual(gates('html[data-core-ui] :is(.forge-card,.forge-pane,[class*="forge-"][class*="card"]):has(.Focusable)'), ['.forge-card,.forge-pane,[class*="forge-"]', ".Focusable"]);
  assert.deepEqual(gates("html[data-core-ui] :is(.a, div):has(.b)"), [".b"], "a list item with no gate leaves the list ungated");
  assert.deepEqual(gates("html[data-core-ui] .x\\:y .z"), [".z"], "an escaped compound gives no gate (the next one does)");
});

test("AW7 (measured): on a Library page the sheet's 67 has-mark queries become 0, the marks written are the same", () => {
  const doc = libraryDoc();
  assert.equal(marks.length, 67, "the fixture sheet's marks (as on 3.4.27)");
  const before = runAll(doc), after = runGated(doc);
  assert.ok(same(before.out, after.out) && same(after.out, before.out), "identical marks");
  const beforeMs = msPerRun(runAll, doc), afterMs = msPerRun(runGated, doc);
  console.log(`# AW7 has-marks on a Library page (${doc.querySelectorAll("*").length} elements, jsdom): before ${before.queries} relational queries, ${beforeMs.toFixed(1)} ms a run; after ${after.queries} queries + ${after.gates} plain gate lookups, ${afterMs.toFixed(1)} ms a run`);
  assert.equal(before.queries, 67);
  assert.equal(after.queries, 0);
  assert.ok(afterMs < beforeMs, `${afterMs} < ${beforeMs}`);
});

test("AW7: with the parts on the page the gates open and the marks are written as before; a gate that closes takes its mark off", () => {
  const doc = libraryDoc(`<div class="core-hltb-card"><div class="Focusable"></div></div><div class="ModalPosition_Content"><div data-core-own-dialog></div></div><span role="checkbox"><i class="Toggle"></i></span>`);
  const before = runAll(doc), after = runGated(doc);
  assert.ok(same(before.out, after.out) && same(after.out, before.out));
  assert.ok(after.queries >= 3, `${after.queries} marks queried`);
  const state = has.newHasMarkState();
  has.applyHasMarks(doc, marks, state);
  const card = doc.querySelector(".core-hltb-card");
  const attr = [...card.attributes].map(a => a.name).find(name => name.startsWith(has.HAS_MARK_PREFIX));
  assert.ok(attr, "the HLTB card is marked");
  card.querySelector(".Focusable").remove();
  doc.querySelector("[data-core-own-dialog]").remove();
  has.applyHasMarks(doc, marks, state);
  assert.equal(card.hasAttribute(attr), false, "unmarked once its query can no longer match");
});

// ---- AW7/AX1: the Library's layout work off the scroll ----

test("AW7: a settle, mutation or resize pass leaves the Library's layout work while the page scrolled in the last 350 ms; a route pass never", () => {
  const at = (reason, ago, route = "library") => perf.deferLibraryWork3428({ reason, route, now: 10_000, scrollAt: 10_000 - ago });
  assert.equal(at("change-settle", 100), true);
  assert.equal(at("route-settle", 40), true);
  assert.equal(at("mutation", 349), true);
  assert.equal(at("change-settle", 400), false, "the scrolling stopped");
  assert.equal(at("route", 10), false, "the route pass draws the new tab before it paints (Z23)");
  assert.equal(at("", 10), false, "a direct sync");
  assert.equal(at("change-settle", 10, "home"), false);
  assert.equal(perf.libraryCatchUpDue3428({ now: 1000, scrollAt: 900, since: 0 }), false);
  assert.equal(perf.libraryCatchUpDue3428({ now: 1000, scrollAt: 600, since: 0 }), true);
  assert.equal(perf.libraryCatchUpDue3428({ now: 10_500, scrollAt: 10_400, since: 0 }), true, "at most LIBRARY_CATCHUP_MAX_MS");
});

test("AW7 (measured): a Library walk like the tour's: 3.4.27 ran the layout work mid-scroll on every settle pass, now none, one catch-up when it stops", () => {
  // The tour's walk: a press every 180 ms for 8 s, each scrolling the grid for 150 ms (scroll events every 16 ms); the
  // tab switch at 0 and its settle passes at 150, 450, 1100 and 2400 ms (coreUi.ts PASS_SETTLE_MS), a mutation pass a
  // second. A pass "mid-scroll" is one within 50 ms of a scroll event (the grid still moving: forced layouts).
  const scrolls = [];
  for (let t = 200; t < 8200; t += 180) for (let s = t; s < t + 150; s += 16) scrolls.push(s);
  const lastScroll = (now) => { let at = Number.NEGATIVE_INFINITY; for (const s of scrolls) if (s <= now) at = s; return at; };
  const passes = [[150, "route-settle"], [450, "route-settle"], [1100, "route-settle"], [2400, "route-settle"], ...Array.from({ length: 8 }, (_, i) => [600 + i * 1000, "mutation"])];
  let before = 0, after = 0, deferred = 0;
  for (const [at, reason] of passes) {
    const midScroll = at - lastScroll(at) < 50;
    if (midScroll) before++;
    const hold = perf.deferLibraryWork3428({ reason, route: "library", now: at, scrollAt: lastScroll(at) });
    if (hold) deferred++; else if (midScroll) after++;
  }
  let catchUpAt;
  for (let t = 600; t < 20_000 && catchUpAt === undefined; t += perf.LIBRARY_CATCHUP_POLL_MS) if (perf.libraryCatchUpDue3428({ now: t, scrollAt: lastScroll(t), since: 600 })) catchUpAt = t;
  console.log(`# AW7 library layout work on scroll frames over an 8 s walk: before ${before} of ${passes.length} passes, after ${after} (${deferred} left to one catch-up at ${catchUpAt} ms, ${catchUpAt - lastScroll(catchUpAt)} ms after the last scroll)`);
  assert.ok(before >= 6, `${before}`);
  assert.equal(after, 0);
  assert.ok(catchUpAt > scrolls[scrolls.length - 1] && catchUpAt - scrolls[scrolls.length - 1] >= perf.LIBRARY_SCROLL_IDLE_MS);
});

test("AW7: coreUi.ts holds the Library phase and the cover-bar scan behind the deferral, names the pass's reason, and catches up off the scroll", () => {
  const ui = source("coreUi.ts");
  // 3.5.6: the pass's reason is read once at its start (reasonNow), since the rest may run in later slices.
  assert.match(ui, /const reasonNow = passReason;/);
  assert.match(ui, /const holdLibrary = deferLibraryWork3428\(\{ reason: reasonNow, route, now: deps\.now\(\), scrollAt: lastScrollAt \}\);\n\s+if \(holdLibrary\) libraryCatchUp3428\(\);\n\s+else phase\("library"/);
  assert.match(ui, /if \(route === "library" && !holdLibrary\) \{ try \{ markLibraryBars3427/);
  assert.match(ui, /passReason = reason; \/\/ 3\.4\.28[^\n]*\n\s+try \{ perfTime\("ui-pass", \(\) => sync\(deps\.slice === true && passSliced\(reason\)\)\); \} finally \{\n\s+passReason = "";/);
  assert.match(ui, /perfTime\("pass-library-idle"/);
  assert.match(ui, /cancelLater\(libraryCatchUpTimer\)/, "disposed with Core UI");
});

test("AW7: AS12's cover-bar scan reads a cover once per COVER_BAR_RESCAN_MS while nothing is learned", () => {
  let reads = 0;
  const part = { getAttribute: () => null, setAttribute() {} };
  const cover = { querySelectorAll: () => [part, part, part] }, small = { querySelectorAll: () => [part] };
  const doc = { documentElement: { hasAttribute: (name) => name === "data-core-dl" }, querySelectorAll: () => [cover, small],
    defaultView: { getComputedStyle: () => { reads++; return { height: "0px", backgroundColor: "rgb(0,0,0)" }; } } };
  core27.markLibraryBars3427(doc, "._L", "._B", 1000);
  assert.equal(reads, 4);
  core27.markLibraryBars3427(doc, "._L", "._B", 5000);
  assert.equal(reads, 4, "read again only after the rescan time");
  core27.markLibraryBars3427(doc, "._L", "._B", 1000 + perf.COVER_BAR_RESCAN_MS);
  assert.equal(reads, 8);
});

// ---- AW7/AX1: the tour's check ----

test("AW7 tour check: the walk's longest Core task, and libraryCoreTask flags one over 50 ms on a Library walk (the 3.4.27 records' 78-95 ms)", () => {
  const spans = [{ name: "ui-pass", start: 1000, end: 1095 }, { name: "pass-library", start: 1010, end: 1062 }, { name: "has-marks", start: 1001, end: 1031 }, { name: "stars-paint", start: 500, end: 700 }, { name: "ui-pass", start: 3000, end: 3060 }];
  assert.deepEqual(plain(perf.longestCoreSpan3428(spans, 900)), { ms: 95, by: "ui-pass" });
  assert.deepEqual(plain(perf.longestCoreSpan3428(spans, 900, [[990, 1100]])), { ms: 60, by: "ui-pass" }, "a capture's pause is left out");
  const summary = tour.perfSummary({ elapsedMs: 1400, deltas: [8, 8, 9], longTasks: [{ duration: 95 }], mutations: { records: 0, added: 0, classes: 0, styles: 0 }, core: {}, coreTask: { ms: 95, by: "ui-pass" } });
  assert.equal(summary.coreTaskMaxMs, 95); assert.equal(summary.coreTaskMaxBy, "ui-pass");
  assert.deepEqual(plain(perf.coreTaskVerdict3428("library-installed", summary)), [{ id: "libraryCoreTask", ok: false, why: "a Core task took 95 ms during the Library scroll (ui-pass; budget 50 ms)" }]);
  assert.match(perf.coreTaskWarning3428("library-installed", summary), /^checks: libraryCoreTask: a Core task took 95 ms/);
  assert.deepEqual(plain(perf.coreTaskVerdict3428("library-installed", { coreTaskMaxMs: 31 })), [{ id: "libraryCoreTask", ok: true }]);
  assert.deepEqual(plain(perf.coreTaskVerdict3428("settings-core", summary)), [], "Library walks only");
  const tourSource = source("coreUiTour.ts");
  assert.match(tourSource, /\[walkWarning\(summary\), coreTaskWarning3428\(key, perf\)\]/, "the walk's last capture carries it");
  assert.match(source("CoreUiTourPanel.tsx"), /longestCoreSpan3428\(perfSpanList\(\), startedAbs, gapsAbs\)/);
});

// ---- AW5: the Power menu's backdrop ----

const powerCss = perf.power3428Css("html[data-core-ui]");
test("AW5: the Power menu's sheet part: opaque #000 overlay as a stacking context, no transform outside the list, stars only once placed; no :has(), no class substring", () => {
  assert.doesNotMatch(powerCss, /:has\(/);
  assert.doesNotMatch(powerCss, /\[class\*=/);
  assert.match(powerCss, /^html\[data-core-ui\] \.FullModalOverlay:is\(html\[data-core-power-open\] \*\) > \.ModalOverlayBackground(:not\(#core-ui-boost\)){4}\{background-color:#000000 !important;[^}]*isolation:isolate !important/);
  assert.match(powerCss, /\.FullModalOverlay:is\(html\[data-core-power-open\] \*\) :not\(\.core-power-list\):not\(\.core-power-list \*\):not\(#core-ui-boost\)\{transform:none !important/);
  assert.match(powerCss, /\.core-power-backdrop:is\(html\[data-core-power-open\] \*\):not\(\[data-core-power-placed\]\) > canvas:not\(#core-ui-boost\)\{visibility:hidden !important\}/);
  assert.ok(sheet.css.includes("/* power-backdrop-3428 */") || sheet.css.includes(powerCss), "in Core's sheet");
  const gaps = sheet.css.slice(sheet.css.indexOf("/* starfield-gaps-3424 */"));
  assert.doesNotMatch(gaps.slice(0, gaps.indexOf("/*", 5)), /ModalOverlayBackground[^{]*\{background-color:transparent/, "3.4.24's clear overlay is gone");
});

test("AW5 (cascade, 82-power-menu's DOM): from the first frame the overlay is opaque black and the stars wait for the corner", () => {
  const ROOT = "html[data-core-ui]";
  const gaps = sheet.css.slice(sheet.css.indexOf("/* starfield-gaps-3424 */")).replace(/^\/\* starfield-gaps-3424 \*\//, "");
  const dom = new JSDOM(`<!doctype html><html data-core-ui="1"><head><style>${gaps.slice(0, gaps.indexOf("/*"))}${powerCss}</style></head><body>
<div class="FullModalOverlay"><div class="ModalOverlayContent ModalOverlayBackground" style="background-color:rgba(0,0,0,0)"><div class="ctx" style="transform:scale(.9)"><div class="core-power-list" data-core-power-list="starfield"><div class="core-power-row" style="transform:translateY(2px)"></div><div class="core-power-backdrop"><canvas></canvas></div></div></div></div></div></body></html>`);
  const { document, getComputedStyle } = dom.window;
  const overlay = document.querySelector(".ModalOverlayBackground"), ctx = document.querySelector(".ctx"), canvas = document.querySelector("canvas"), row = document.querySelector(".core-power-row");
  assert.equal(getComputedStyle(overlay).backgroundColor, "rgba(0, 0, 0, 0)", "closed: Steam's own");
  document.documentElement.setAttribute("data-core-power-open", "1");
  assert.equal(getComputedStyle(overlay).backgroundColor, "rgb(0, 0, 0)");
  assert.equal(getComputedStyle(overlay).isolation, "isolate");
  assert.equal(getComputedStyle(ctx).transform, "none", "the menu's box holds still (no has-mark needed)");
  assert.equal(getComputedStyle(row).transform, "translateY(2px)", "the list's own rows keep theirs");
  assert.equal(getComputedStyle(canvas).visibility, "hidden");
  document.querySelector(".core-power-backdrop").setAttribute("data-core-power-placed", "1");
  assert.equal(getComputedStyle(canvas).visibility, "visible");
});

test("AW5: the layer shows its stars once it is on the screen's corner (in the commit, or on the frame the correction lands)", () => {
  const node = (rect) => ({ attrs: {}, style: { left: "", top: "", setProperty(k, v) { this[k] = v; } }, isConnected: true, ownerDocument: { documentElement: { setAttribute() {}, removeAttribute() {} } },
    getBoundingClientRect() { return rect(); }, getAttribute(k) { return this.attrs[k] ?? null; }, setAttribute(k, v) { this.attrs[k] = v; } });
  const onCorner = node(() => ({ left: 0, top: 0 }));
  power.placePowerBackdrop(onCorner);
  assert.equal(onCorner.attrs["data-core-power-placed"], "1");
  let r = { left: 436, top: 182 };
  const off = node(() => r);
  const frames = [];
  power.followPowerBackdrop(off, (run) => frames.push(run));
  assert.equal(off.attrs["data-core-power-placed"], undefined);
  r = { left: 0, top: 0 }; frames.shift()();
  assert.equal(off.attrs["data-core-power-placed"], "1");
});

test("AW5 tour checks: powerBackdrop and powerStarfield", () => {
  const ok = perf.powerBackdropVerdict3428({ overlayFill: "rgb(0, 0, 0)", backdrop: { left: 0, top: 0, right: 1348, bottom: 758 }, width: 1348, height: 758, placed: true, starsShown: true });
  assert.deepEqual(plain(ok), [{ id: "powerBackdrop", ok: true }, { id: "powerStarfield", ok: true }]);
  const tour3427 = perf.powerBackdropVerdict3428({ overlayFill: "rgba(0, 0, 0, 0)", backdrop: { left: 0, top: 0, right: 1348, bottom: 758 }, width: 1348, height: 758, placed: false, starsShown: false, where: "div.ModalOverlayContent.ModalOverlayBackground" });
  assert.match(tour3427[0].why, /rgba\(0, 0, 0, 0\), not opaque #000/);
  assert.match(tour3427[1].why, /stars are hidden/);
  assert.match(perf.powerBackdropVerdict3428({ overlayFill: "rgb(0,0,0)", backdrop: { left: 436, top: 182, right: 1784, bottom: 940 }, width: 1348, height: 758, placed: true, starsShown: true })[1].why, /covers 436,182/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3428Perf\(doc\),/);
});

// ---- BB5: Warp after the game's window ----

test("BB5 (measured, in-game tour 173535): Warp held 3.0 s after the game's window; now the hand-off only", () => {
  // Shown 35.902; the process ran +3052 ms; the window took the foreground +6351 ms; exit delay 3 s.
  const running = 3052, windowAt = 6351, exit = 3000;
  const before = exit; // 3.4.27: the whole delay from the window.
  const after = perf.handoffDelay3428(exit, windowAt - running, false, launch.WARP_MS);
  console.log(`# BB5 Warp after the game's window: before ${before} ms (closed at +${windowAt + before} ms), after ${after} ms (closes at +${windowAt + after} ms)`);
  assert.equal(after, launch.WARP_MS);
  assert.equal(perf.handoffDelay3428(exit, 500, false, launch.WARP_MS), 2500, "a quick window keeps the rest of the delay over its first frames");
  assert.equal(perf.handoffDelay3428(exit, 6000, true, launch.WARP_MS), 0, "reduced motion: it fades");
  assert.equal(perf.handoffDelay3428(exit, undefined, false, launch.WARP_MS), exit, "no running signal: as before");
  assert.equal(perf.handoffDelay3428(500, 6000, false, launch.WARP_MS), 500, "never longer than the delay itself");
});

function harness(settings = {}) {
  let now = 0; const queue = [];
  const timers = { set: (fn, ms) => { const h = { at: now + ms, fn }; queue.push(h); return h; }, clear: h => { const i = queue.indexOf(h); if (i >= 0) queue.splice(i, 1); } };
  const advance = ms => { const end = now + ms; for (;;) { queue.sort((a, b) => a.at - b.at); const next = queue[0]; if (!next || next.at > end) break; queue.shift(); now = next.at; next.fn(); } now = end; };
  const lines = [];
  const el = () => ({ children: [], classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } }, attrs: {}, style: { setProperty() {} },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); }, remove() { this.removed = true; },
    querySelector: () => null, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
  const doc = { createElement: () => el(), getElementById: () => null, head: el(), body: { appendChild() {} }, documentElement: el(), defaultView: undefined };
  const screen = launch.installLaunchScreen({
    settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS, ...settings }), standDown: () => false,
    copy: () => ({ close: "Close", steps: {} }), art: () => ({ logo: [], name: "Persona 3 Reload", icon: [] }), doc: () => doc, now: () => now, timers, log: line => lines.push(line), reduced: () => false, focused: () => false,
  });
  return { screen, advance, lines, now: () => now };
}

test("BB5 (runtime, the 173535 timeline): Warp closes the hand-off after the game's window, and the report carries the window", () => {
  const { screen, advance, lines } = harness();
  screen.start([1, "2161700", "LaunchApp", 100]);
  advance(3052); screen.lifetime(2161700, true);
  advance(3299); screen.blur();
  const shown = launch.readWarpReport();
  assert.equal(shown.holdMs, launch.WARP_MS);
  advance(launch.WARP_MS - 1);
  assert.ok(!lines.some(line => /Warp closed/.test(line)), "still up during the warp");
  advance(1);
  const closed = lines.find(line => /Warp closed/.test(line));
  assert.match(closed, /Warp closed \(game ready, app 2161700, shown 7251 ms\)/);
  const report = launch.readWarpReport();
  const verdict = tour.warpVerdict({ ...report, shownAt: 0, runningAt: 3052, readyAt: 6351, closedAt: 6351 + launch.WARP_MS }, 2161700, true);
  assert.equal(verdict.failure, null);
  assert.match(verdict.warning, /the game ran after 3052 ms; its window showed after 6351 ms; Warp stayed 900 ms after it \(hand-off 900 ms\)/);
  const late = tour.warpVerdict({ appid: 2161700, shownAt: 0, aside: 0, runningAt: 3052, readyAt: 6351, closedAt: 9361, reason: "game ready", holdMs: 900 }, 2161700, true);
  assert.match(late.warning, /^Warp stayed longer than its hand-off after the game's window; .*Warp stayed 3010 ms after it/);
});

test("BB5: a window that comes right after the process keeps the rest of the exit delay (no flash of the game's first frames)", () => {
  const { screen, advance, lines } = harness();
  screen.start([1, "2161700", "LaunchApp", 100]);
  advance(3000); screen.lifetime(2161700, true);
  advance(400); screen.blur();
  assert.equal(launch.readWarpReport().holdMs, 2600);
  advance(2599); assert.ok(!lines.some(line => /Warp closed/.test(line)));
  advance(1); assert.ok(lines.some(line => /Warp closed \(game ready/.test(line)));
});
