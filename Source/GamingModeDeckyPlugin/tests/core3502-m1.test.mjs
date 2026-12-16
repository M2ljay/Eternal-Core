// Eternal Core 3.5.2, milestone 1 (core3502M1.ts): the Steam menu follows its focus and the wrap-around answers for the
// pressed element (BF1), the tour's walk down the menu, the hooked game list rendered at once and Walkthrough's timing
// (BE2), Media's tiles counted only on screen and the Media step's arrived-without-content line, and the baseline
// (boot to Home, Home and Quick Access response, Library long tasks), the in-game performance overlay (item 5) and the
// snapshot and hand-off gate after Vonn's freeze at 17:03 (item 6).
// Source regexes normalise CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m1 = loadTs("core3502M1.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);

// ---- BF1 ----
test("BF1: the press's own element answers before the document's focus", () => {
  const doc = { body: { nodeType: 1 }, documentElement: { nodeType: 1 } };
  const row = { nodeType: 1, isConnected: true };
  assert.equal(m1.eventFocus(doc, { target: row }), row);
  assert.equal(m1.eventFocus(doc, { target: doc.body }), undefined, "the body is no focus");
  assert.equal(m1.eventFocus(doc, { target: doc.documentElement }), undefined);
  assert.equal(m1.eventFocus(doc, { target: { nodeType: 3 } }), undefined, "a text node is no element");
  assert.equal(m1.eventFocus(doc, { target: { nodeType: 1, isConnected: false } }), undefined, "a detached element is stale");
  assert.equal(m1.eventFocus(doc, undefined), undefined);
});

test("BF1: the wrap-around reads the pressed element first (coreQamRail.ts focusOf)", () => {
  const rail = source("coreQamRail.ts");
  assert.match(rail, /import \{ eventFocus \} from "\.\/core3502M1";/);
  const body = rail.slice(rail.indexOf("function focusOf("), rail.indexOf("function moveFocus("));
  assert.ok(body.indexOf("eventFocus(doc, event)") >= 0 && body.indexOf("eventFocus(doc, event)") < body.indexOf("focusedIn(doc)"), "eventFocus before focusedIn");
});

test("BF1: the menu's part on screen is its box clipped to the window (the overlay's 40 px under the edge)", () => {
  // MainMenu_uid10 (core-ui-snapshot-ingame-20261210-042705.json): top 40, 758 tall, in a 758 px window.
  assert.deepEqual(m1.menuVisibleSpan({ top: 40, bottom: 798 }, 758), { top: 40, bottom: 758 });
  assert.equal(m1.menuVisibleSpan({ top: 800, bottom: 900 }, 758), undefined);
  // A row ending at 790 is inside the box but under the window: it must scroll by 790 - (758 - 8).
  assert.equal(m1.menuFollowDelta({ top: 742, bottom: 790 }, { top: 40, bottom: 798 }, 758), 40);
  assert.equal(m1.menuFollowDelta({ top: 554, bottom: 602 }, { top: 40, bottom: 798 }, 758), 0, "a row on screen stays");
  assert.ok(m1.menuFollowDelta({ top: 30, bottom: 78 }, { top: 40, bottom: 798 }, 758) < 0, "a row above scrolls up");
});

function fakeMenu({ rows, top = 40, height = 758, view = 758 }) {
  const listeners = {};
  let observerCallback;
  const window = {
    innerHeight: view,
    MutationObserver: class { constructor(cb) { observerCallback = cb; } observe() {} disconnect() { observerCallback = undefined; } },
  };
  const menu = {
    scrollTop: 0, scrollHeight: rows.length * 48 + 200, clientHeight: height, attrs: {},
    ownerDocument: { defaultView: window },
    addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener: type => { delete listeners[type]; },
    getBoundingClientRect: () => ({ top, bottom: top + height }),
    contains: node => node === menu || items.includes(node),
    getAttribute: name => menu.attrs[name] ?? null, setAttribute: (name, value) => { menu.attrs[name] = value; },
  };
  const items = rows.map((offset, i) => ({
    i, classList: { contains: name => name === "gpfocus" && items[i].focused },
    getBoundingClientRect: () => ({ top: top + offset - menu.scrollTop, bottom: top + offset + 48 - menu.scrollTop, height: 48, width: 48 }),
    closest: () => items[i],
  }));
  return { menu, items, focus: i => listeners.focusin?.({ target: items[i] }), mark: i => { items.forEach(item => { item.focused = false; }); items[i].focused = true; observerCallback?.([{ target: items[i] }]); } };
}

test("BF1: followSteamMenu scrolls the menu when the focus lands below its part on screen (DOM focus and .gpfocus)", () => {
  const f = fakeMenu({ rows: [80, 128, 176, 224, 272, 320, 368, 416, 464, 512, 560, 608, 656, 704] });
  const notes = [];
  const stop = m1.followSteamMenu(f.menu, ".item", outcome => notes.push(outcome));
  f.focus(2);
  assert.equal(f.menu.scrollTop, 0);
  assert.equal(notes.at(-1), "visible");
  f.focus(13); // 40 + 704 + 48 = 792 > 758 - 8
  assert.equal(f.menu.scrollTop, 42);
  assert.equal(notes.at(-1), "scrolled");
  f.menu.scrollTop = 0;
  f.mark(13); // the overlay: no DOM focus, only Steam's mark
  assert.equal(f.menu.scrollTop, 42);
  stop();
});

test("BF1: ensureMenuFollow follows each menu once and marks what it did", () => {
  const f = fakeMenu({ rows: [80, 128] });
  assert.equal(m1.ensureMenuFollow(f.menu, ".item"), true);
  assert.equal(m1.ensureMenuFollow(f.menu, ".item"), false);
  assert.equal(f.menu.attrs[m1.MENU_FOLLOW_ATTRIBUTE], "ready");
  f.focus(1);
  assert.equal(f.menu.attrs[m1.MENU_FOLLOW_ATTRIBUTE], "visible");
});

test("BF1: Core UI follows every Steam menu it finds (coreUi.ts reserveLogo)", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /for \(const menu of menus\) \{ try \{ ensureMenuFollow\(menu, dom\.menuItem\); \}/);
});

function walkIo({ rows, stuckAt = -1, jumpAt = -1, area = { top: 40, bottom: 758 }, offsets }) {
  let focused = 0;
  const items = Array.from({ length: rows }, (_, i) => ({ i, getBoundingClientRect: () => ({ top: offsets ? offsets[i] : 100 + i * 48, bottom: (offsets ? offsets[i] : 100 + i * 48) + 48, height: 48 }), contains: node => node === items[i] }));
  return {
    items: () => items, focused: () => items[focused], wait: async () => {},
    press: () => { if (focused === stuckAt) return; focused = focused === jumpAt ? 0 : Math.min(rows - 1, focused + 1); },
    area: () => area, scroll: () => ({ top: 0, overflow: false }), label: node => `row${node.i}`, focusFirst: () => { focused = 0; },
  };
}

test("BF1: the walk presses Down to the last row and passes when every focused row is on screen", async () => {
  const walk = await m1.walkMenuDown(walkIo({ rows: 10 }), 0);
  assert.equal(walk.result, "walked");
  assert.equal(walk.steps.length, 9);
  assert.equal(walk.steps.at(-1).to, 9);
  const verdict = m1.menuWalkVerdict(walk, "Steam menu");
  assert.equal(verdict.failure, null);
  assert.match(verdict.line, /Down through 10 rows, 9 presses; the menu fits its window/);
});

test("BF1: the walk fails a focused row under the visible part, a jump back up and a stuck press", async () => {
  const below = m1.menuWalkVerdict(await m1.walkMenuDown(walkIo({ rows: 14 }), 0), "Steam menu");
  assert.match(below.failure, /row1[0-3] below the visible part \(row ends at \d+ px, the menu shows to 758 px\)/);
  const jump = m1.menuWalkVerdict(await m1.walkMenuDown(walkIo({ rows: 8, jumpAt: 4 }), 0), "Steam menu");
  assert.match(jump.failure, /Down jumped from row 5 back to row 1/);
  const stuck = m1.menuWalkVerdict(await m1.walkMenuDown(walkIo({ rows: 8, stuckAt: 2 }), 0), "Steam menu");
  assert.match(stuck.failure, /Down did not move from row2/);
  assert.match(m1.menuWalkVerdict({ result: "no menu", rows: 0, steps: [], scrolled: 0, overflow: false }, "Steam menu").failure, /no Steam menu rows/);
});

test("BF1: the tour walks the Steam menu in Big Picture and in the game's overlay", () => {
  const t = source("coreUiTour.ts");
  assert.match(t, /export const STEAM_MENU_WALK_KEY = "steam-menu-walk";/);
  assert.match(t, /await begin\(STEAM_MENU_WALK_KEY,/);
  assert.match(t, /menuWalkVerdict\(walk, "Steam menu"\)/);
  assert.match(t, /walked = menuWalkVerdict\(walk, "overlay Steam menu"\)/);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /menuWalk: \(\) => menuWalk\(\),/);
  assert.match(panel, /typeof control\.menuWalk === "function" \? \{ menuWalk: \(\) => control\.menuWalk\(\) \}/);
  assert.match(source("coreInGameRuntime.ts"), /async menuWalk\(\): Promise<MenuWalk>/);
});

// ---- BE2 ----
test("BE2: a wrapped list owner is rendered at once through the class above it, memos made to render too", () => {
  let forced = 0;
  class Cls { forceUpdate() { forced++; } }
  Cls.prototype.isReactComponent = {};
  const memoType = { $$typeof: Symbol.for("react.memo"), type: function Inner() {} };
  const classFiber = { type: Cls, stateNode: new Cls() };
  const host = { type: "div", stateNode: {}, memoizedProps: { className: "x" }, return: classFiber };
  const memo = { type: memoType.type, elementType: memoType, memoizedProps: { a: 1 }, alternate: { type: memoType.type, elementType: memoType, memoizedProps: { a: 1 } }, return: host };
  const owner = { type: function Owner() {}, memoizedProps: { app: 1 }, return: memo };
  assert.equal(m1.rerenderOwner(owner), "class");
  assert.equal(forced, 1);
  assert.equal(memo.memoizedProps[m1.RERENDER_PROP], 1, "the memo will not skip");
  assert.equal(memo.alternate.memoizedProps[m1.RERENDER_PROP], 1);
  assert.equal(owner.memoizedProps[m1.RERENDER_PROP], 1);
  assert.equal(host.memoizedProps[m1.RERENDER_PROP], undefined, "host props never touched (they reach the DOM)");
  assert.equal(m1.rerenderOwner({ type: function Lone() {}, return: { type: "div", stateNode: {} } }), "none");
});

test("BE2: the runtime renders the hooked owner and the pass fails a late Walkthrough", () => {
  const rt = source("coreInGameRuntime.ts");
  // 3.5.3: rendered once per open, only after a fresh wrap (ownerHookAfter, core3503InGame.ts); per document.
  assert.match(rt, /if \(after\.rerender\) \{ try \{ how = rerenderOwner\(owner\); \}/);
  assert.match(rt, /noteWalkthrough\(app, measured\); hookOwner\(doc, app, measured, "look"\);/);
  assert.equal(m1.walkthroughTimingProblem(400), null);
  assert.match(m1.walkthroughTimingProblem(3200), /Walkthrough drawn late \(3200 ms after the list opened, 1500 ms allowed\)/);
  const seen = { open: true, railWidth: 56, railRight: 56, listLeft: 58, rows: ["resume", "guides", "core-game:walkthrough"], walkthrough: { present: true, afterGuides: true, anchor: "guides" }, focus: "list", cardShown: false };
  assert.equal(tour.menuVerdict({ ...seen, walkthroughAfterMs: 120, rerender: "class" }).failure, null);
  assert.match(tour.menuVerdict({ ...seen, walkthroughAfterMs: 120, rerender: "class" }).warning, /Walkthrough after 120 ms; list rendered again: class/);
  assert.match(tour.menuVerdict({ ...seen, walkthroughAfterMs: 2600 }).failure, /Walkthrough drawn late/);
});

// ---- Media ----
test("Media: a tile counts only on screen (a hidden one no longer keeps the empty state away)", () => {
  const node = r => ({ getBoundingClientRect: () => r });
  const rootEl = { querySelectorAll: () => [node({ width: 0, height: 0, top: 0, bottom: 0, left: 0, right: 0 }), node({ width: 100, height: 100, top: 900, bottom: 1000, left: 0, right: 100 }), node({ width: 100, height: 100, top: 100, bottom: 200, left: 2000, right: 2100 })] };
  assert.equal(m1.shownTiles(rootEl, ".x", 758, 1348), 0);
  rootEl.querySelectorAll = () => [node({ width: 100, height: 100, top: 100, bottom: 200, left: 10, right: 110 })];
  assert.equal(m1.shownTiles(rootEl, ".x", 758, 1348), 1);
  const ui = source("coreUi.ts");
  assert.match(ui, /tiles = shownTiles\(root, MEDIA_TILE_SELECTOR,/);
  assert.match(ui, /doc\.documentElement\.setAttribute\(MEDIA_STATE_ATTRIBUTE, state\)/);
});

test("Media: an arrived page without content is captured with a line, not 'not reached'", () => {
  assert.equal(m1.mediaArrivedNote("hold side-open frame"), "Media arrived without a capture or Core's empty state (reader: hold side-open frame)");
  assert.equal(m1.mediaArrivedNote(undefined), "Media arrived without a capture or Core's empty state");
  const t = source("coreUiTour.ts");
  assert.match(t, /soft: \(\) => \/\^\\\/media\/\.test\(safe\(\(\) => deps\.steam\.route\(\), ""\)\) \? mediaArrivedNote\(/);
});

// ---- Baseline ----
test("Baseline: the boot cue's clock is kept once per session (a wake cue never counts) and boot to Home is measured from it", () => {
  const host = {};
  assert.equal(m1.noteBootCue(host, { kind: "wake", ageMs: 10, state: "prelude" }, 5000), undefined);
  assert.deepEqual(m1.noteBootCue(host, { kind: "boot", ageMs: 12_000, state: "prelude" }, 1_012_000), { cueAt: 1_000_000 });
  assert.deepEqual(m1.noteBootCue(host, { kind: "boot", ageMs: 20_000, state: "handedOff" }, 1_014_000), { cueAt: 1_000_000, handedOffAt: 1_014_000 }, "the first clock stays");
  const boot = host[m1.BOOT_CUE_KEY];
  assert.deepEqual(m1.bootToHome(boot, 1_052_000), { ms: 52_000 });
  assert.match(m1.bootToHome(boot, 990_000).why, /before the boot frame/);
  assert.match(m1.bootToHome(boot, 1_000_000 + 20 * 60_000).why, /long after the boot/);
  assert.match(m1.bootToHome(undefined, 5).why, /no boot cue/);
  assert.match(m1.bootToHome(boot, undefined).why, /Home not drawn/);
  assert.equal(m1.medianMs([300, 100, 200]), 200);
  assert.equal(m1.medianMs([]), undefined);
  assert.match(source("coreBoot.ts"), /latest = await deps\.cue\(\);\n      try \{ noteBootCue\(globalThis, latest\); \}/);
});

test("Baseline: the line names what it spans and what is not measured, within a page line's 200 characters", () => {
  const line = m1.baselineLine({ bootToHomeMs: 52_340, handOffMs: 13_875, homeMs: 412, homeRuns: 3, qamMs: 188, qamRuns: 3, longTasks: 13, longTaskMs: 4445 });
  assert.equal(line, "Baseline: boot to Home 52.3 s (hand-off 13.9 s) | Home 412 ms | Quick Access 188 ms | Library 13 long tasks (4445 ms) | n/a: power-on to boot frame, update size, days clean after a Steam update");
  assert.ok(line.length <= 200);
  const empty = m1.baselineLine({ bootWhy: "no boot cue this session" });
  assert.equal(empty, "Baseline: boot: no cold start this session | Home: not measured | Quick Access: not measured | Library: not measured | n/a: power-on to boot frame, update size, days clean after a Steam update");
  assert.ok(empty.length <= 200);
});

test("Baseline: the Library's long tasks add up one reading per walk", () => {
  const walks = new Map([["library-all-games", { frames: 900, longTasks: 2, longTaskMs: 120.4 }], ["library-installed", { frames: 800, longTasks: 3, longTaskMs: 300 }]]);
  assert.deepEqual(m1.libraryLongTasks(walks), { longTasks: 5, longTaskMs: 420 });
  assert.equal(m1.libraryLongTasks(new Map()), undefined);
  const t = source("coreUiTour.ts");
  assert.match(t, /if \(perf && \/\^library-\/\.test\(key\) && perf\.frames > \(libraryWalks\.get\(key\)\?\.frames \?\? -1\)\) libraryWalks\.set\(key,/);
  assert.match(t, /await baselineStep\(deps, \{ begin, record, log, until \}, libraryLongTasks\(libraryWalks\)\);/);
});

test("Baseline: the line lives on the tour's baseline page (index.json) and the panel shows it", () => {
  assert.equal(tour.baselineOf({ pages: [{ key: "home", warning: null }, { key: "baseline", warning: "Baseline: boot to Home 50 s" }] }), "Baseline: boot to Home 50 s");
  assert.equal(tour.baselineOf({ pages: [{ key: "baseline", warning: "something else" }] }), undefined);
  assert.equal(tour.baselineOf(undefined), undefined);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /baselineOf\(summary\) \? <div className="core-tour-sub core-tour-perf core-tour-baseline">\{baselineOf\(summary\)\}<\/div>/);
  assert.match(panel, /bootTimes: \(\) => \{ const kept = \(globalThis as any\)\[BOOT_CUE_KEY\];/);
  assert.match(source("coreUi.ts"), /host\[HOME_FIRST_KEY\] = Date\.now\(\);/);
});

test("Baseline: timeUntil measures from the start call to the first true sample", async () => {
  let now = 0;
  const clock = { now: () => now, wait: async ms => { now += ms; }, cancelled: () => false };
  let ready = false;
  const ms = await tour.timeUntil(clock, () => { setReady(); }, () => ready && now >= 48, 1000, 16);
  function setReady() { ready = true; }
  assert.equal(ms, 48);
  assert.equal(await tour.timeUntil(clock, () => {}, () => false, 100, 16), undefined);
});

// ---- Item 5: the performance overlay ----
function perfDoc({ title = "SP Overlay: 1/2/0", nodes }) {
  const body = { querySelectorAll: () => nodes };
  const doc = { title, body, defaultView: { innerWidth: 1348, innerHeight: 758 }, documentElement: { attrs: {}, getAttribute(n) { return this.attrs[n] ?? null; }, setAttribute(n, v) { this.attrs[n] = v; } },
    querySelectorAll: () => nodes.filter(node => node.attrs["data-core-perf-overlay"] !== undefined) };
  return doc;
}
function el({ cls = "", text = "", rect = { width: 200, height: 80 }, children = 0, parent = null, own = false }) {
  const node = { className: cls, id: "", textContent: text, children: { length: children }, parentElement: parent, attrs: {},
    getBoundingClientRect: () => rect, closest: () => own ? {} : null, contains: other => other === node,
    setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; } };
  return node;
}

test("item 5: a monitor drawn as HTML is found by its name or its FPS box, marked, and Core's look targets the mark", () => {
  const named = el({ cls: "PerformanceMonitor_Root abc" });
  const doc = perfDoc({ nodes: [el({ cls: "Other" }), named] });
  assert.deepEqual(m1.findPerfOverlay(doc), [named]);
  assert.deepEqual(m1.markPerfOverlay(doc), [named]);
  assert.equal(named.attrs[m1.PERF_OVERLAY_ATTRIBUTE], "");
  const box = el({ cls: "x", rect: { width: 180, height: 90 } });
  const leaf = el({ text: "144 FPS", parent: box, rect: { width: 60, height: 20 } });
  assert.deepEqual(m1.findPerfOverlay(perfDoc({ nodes: [box, leaf] })), [box]);
  assert.deepEqual(m1.findPerfOverlay(perfDoc({ nodes: [el({ text: "60 FPS", own: true })] })), [], "Core's own parts never count");
  assert.deepEqual(m1.findPerfOverlay(perfDoc({ title: "QuickAccess_uid12", nodes: [named] })), [], "menus and Quick Access cannot hold it");
  assert.deepEqual(m1.findPerfOverlay(perfDoc({ nodes: [el({ cls: "PerformanceMonitor", rect: { width: 1348, height: 758 } })] })), [], "a full-window box is no monitor");
  const css = m1.perfOverlay3502Css({ root: "html[data-core-ui]", imp: b => Object.entries(b).map(([k, v]) => `${k}:${v} !important`).join(";") });
  assert.match(css, /html\[data-core-ui\] \[data-core-perf-overlay\]\{background-color:rgba\(11,13,18,0\.94\) !important/);
  assert.match(css, /border:1px solid rgba\(255,255,255,0\.12\) !important;border-radius:12px !important/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
  assert.match(css, /stroke:#E0314A/);
  assert.doesNotMatch(css, /:has\(|\[class\*=|#1a9fff/i);
  assert.match(source("coreUiStyles.ts"), /\{ id: "perf-overlay-3502", needs: \[\["mainmenu", "Menu"\]\], css: \(\) => perfOverlay3502Css\(\{ root: ROOT, imp \}\) \}/);
});

test("item 5: the verdict says where the monitor lives and whether Core's look applies (check perfOverlay3502)", () => {
  const docs = ["SP Overlay: 1/2/0", "MainMenu_uid12"];
  const native = m1.perfOverlayVerdict({ level: "off", applied: true, docs, found: [] });
  assert.equal(native.ok, false);
  assert.match(native.where, /^native: no element in 2 overlay documents/);
  assert.match(native.why, /drawn natively by Steam's overlay renderer/);
  assert.equal(m1.perfOverlayVerdict({ level: "fps", applied: true, docs, found: [{ doc: "SP Overlay", name: "PerfMon", styled: true }] }).ok, true);
  assert.match(m1.perfOverlayVerdict({ level: "fps", applied: true, docs, found: [{ doc: "SP Overlay", name: "PerfMon", styled: false }] }).why, /did not apply/);
  assert.match(m1.perfOverlayVerdict({ level: null, applied: false, docs, found: [] }).why, /did not switch to Full/);
  const doc = { documentElement: { getAttribute: () => "no|native: no element in 2 overlay documents|drawn natively" } };
  assert.deepEqual(m1.checkPerfOverlay3502(doc), [{ id: "perfOverlay3502", ok: false, why: "drawn natively", where: "native: no element in 2 overlay documents" }]);
  assert.deepEqual(m1.checkPerfOverlay3502({ documentElement: { getAttribute: () => null } }), []);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checkPerfOverlay3502\(doc\),/);
});

test("item 5: the in-game pass turns the overlay to Full for one capture and puts the user's level back", () => {
  const t = source("coreUiTour.ts");
  assert.match(t, /export const INGAME_PERF_KEY = "ingame-perf-overlay";/);
  const at = t.indexOf("await page(INGAME_PERF_KEY");
  assert.ok(at > 0);
  assert.ok(t.indexOf("await game.perfOverlayRestore?.()", at) > at, "restored after the page");
  const rt = source("coreInGameRuntime.ts");
  // 3.5.5 (item 3): Full and the way back go through /core/quick (api.ts chooseOverlayLevel).
  assert.match(rt, /try \{ applied = await chooseOverlayLevel\("full"\); \} catch \{ applied = false; \}/);
  assert.match(rt, /if \(!level \|\| level === "full"\) return true;\n    try \{ return await chooseOverlayLevel\(level\); \}/);
  assert.match(rt, /try \{ scanPerfOverlay\(\); \}/);
  assert.match(source("CoreUiTourPanel.tsx"), /perfOverlayOn: \(\) => control\.perfOverlayOn\(\), perfOverlayRestore: \(\) => control\.perfOverlayRestore\(\)/);
});

// ---- Item 6: Settings from the Steam menu in a game froze Steam (13 Dec 17:03) ----
test("item 6: no automatic snapshot during a hand-off or with the menu closed; a hand-off waits for a snapshot in flight", async () => {
  const gate = m1.createHandoffGate(6000);
  assert.deepEqual(gate.snapshotAllowed(1000, true), { ok: true });
  assert.match(gate.snapshotAllowed(1000, false).why, /no longer open/);
  gate.handoff(10_000);
  assert.match(gate.snapshotAllowed(12_000, true).why, /hand-off to Big Picture is running/);
  assert.equal(gate.snapshotAllowed(16_000, true).ok, true);
  gate.snapshotBegin(20_000);
  assert.equal(gate.snapshotInFlight(), true);
  let ran = 0, clock = 0;
  const waited = m1.afterSnapshots(gate, () => { ran++; }, async ms => { clock += ms; if (clock >= 300) gate.snapshotEnd(); }, 4000, 100);
  assert.equal(await waited, 300);
  assert.equal(ran, 1);
  gate.snapshotBegin(0);
  assert.equal(await m1.afterSnapshots(gate, () => { ran++; }, async () => {}, 400, 100), 400, "never waits past the limit");
  assert.equal(ran, 2);
});

test("item 6: the in-game pass's dry run of the gate, and its verdict", async () => {
  const order = await m1.handoffDryRun(ms => new Promise(resolve => setTimeout(resolve, Math.min(ms, 5))));
  assert.deepEqual(order, ["snapshot-end", "handoff", "snapshot-refused"]);
  assert.match(m1.handoffDryRunLine(order), /: ok$/);
  assert.match(m1.handoffDryRunLine(["handoff", "snapshot-end", "snapshot-refused"]), /ran while a snapshot was in flight/);
  assert.match(m1.handoffDryRunLine(["snapshot-end", "handoff"]), /could start during a hand-off/);
  const t = source("coreUiTour.ts");
  assert.match(t, /gate = handoffDryRunLine\(await game\.handoffDryRun\(\)\)/);
  assert.match(source("CoreUiTourPanel.tsx"), /handoffDryRun: \(\) => control\.handoffDryRun\(\)/);
});

test("item 6: the runtime gates every automatic snapshot and both hand-offs, and logs each menu document on its own", () => {
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /export async function bringBigPictureForward\(path\?: string\): Promise<boolean> \{\n  handoffGate\.handoff\(Date\.now\(\)\);/);
  assert.match(rt, /if \(!handoffGate\.snapshotInFlight\(\)\) \{ handOff\(path, instance\); return; \}/);
  assert.match(rt, /if \(handoffGate\.snapshotInFlight\(\)\) \{\n    log\(`\$\{IN_GAME_LOG\}: \$\{what\} waits for the in-game snapshot to finish`\);/);
  assert.match(rt, /autoSnapshot\(`\$\{app\}:menu`, overlayDocs\(\), `game list open over app \$\{app\}`, "in-game menu", \(\) => runningApp\(\) === app && measureOverlay\(\)\?\.m\.open === true\)/);
  assert.match(rt, /autoSnapshot\(key, docs, `\$\{name\} opened over app \$\{app\}`/);
  assert.doesNotMatch(rt, /void coreUiSnapshotControl\.saveInGame\(docs, `\$\{name\} opened/, "no ungated snapshot left");
  assert.match(rt, /if \(line !== lastLines\.get\(doc\)\) \{ lastLines\.set\(doc, line\); log\(line\); \}/);
});

// ---- The brief ----
test("design brief: the milestone's new code adds no :has(), no [class*=], no Steam blue and never the word gold", () => {
  const text = source("core3502M1.ts");
  assert.doesNotMatch(text, /:has\(/);
  assert.doesNotMatch(text, /\[class\*=/);
  assert.doesNotMatch(text, /#1a9fff|rgb\(26,\s*159,\s*255\)/i);
  assert.doesNotMatch(text, /gold/i);
});
