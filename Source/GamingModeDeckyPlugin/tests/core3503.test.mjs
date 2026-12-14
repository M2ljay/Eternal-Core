// Eternal Core 3.5.3: the fixes from Vonn's 3.5.2 tours (docs/eternal/CORE-UI.md, "3.5.3 fixes").
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF (sources are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const rail = loadTs("coreQamRail.ts", {}, cache);
const ingame = loadTs("core3503InGame.ts", {}, cache);
const control = loadTs("core3502Control.ts", {}, cache);

// ---- Item 2: the Steam menu's Down ----
// A Steam menu in a JSDOM window: `rows` rows of 48 px, Steam's navigator as a bubbling listener that moves .gpfocus one
// row per Down/Up unless the press was taken (defaultPrevented), and follows a DOM focus() Core asks for. `staleActive`:
// the window does not hold the OS focus, so its DOM focus stays on the last row while Steam's mark moves (the overlay's
// 56 px menu); otherwise the DOM focus follows the mark (Big Picture's 240 px menu).
function steamMenu({ rows = 9, width = 56, staleActive = false } = {}) {
  const dom = new JSDOM(`<body><div class="_Menu" style="width:${width}px">${Array.from({ length: rows }, (_, i) => `<div class="_Item" tabindex="0" id="r${i}">row ${i}</div>`).join("")}</div></body>`);
  const { window } = dom, doc = window.document;
  const items = Array.from(doc.querySelectorAll("._Item"));
  items.forEach((item, i) => { item.getBoundingClientRect = () => ({ left: 0, right: width, top: 40 + i * 48, bottom: 88 + i * 48, width, height: 48 }); });
  const mark = node => { for (const item of items) item.classList.toggle("gpfocus", item === node); };
  const at = () => items.findIndex(item => item.classList.contains("gpfocus"));
  doc.addEventListener("focusin", event => { if (items.includes(event.target)) mark(event.target); });
  doc.addEventListener("vgp_onbuttondown", event => {
    if (event.defaultPrevented) return;
    const button = event.detail?.button, i = at();
    const next = button === rail.DIR_DOWN ? i + 1 : button === rail.DIR_UP ? i - 1 : i;
    if (next < 0 || next >= items.length || next === i) return;
    if (staleActive) mark(items[next]); else items[next].focus();
  });
  const timers = [];
  const stop = rail.installWrapNav(doc, () => [{ list: "._Menu", item: "._Item" }], { defer: run => timers.push(run) });
  const press = button => {
    // Steam dispatches on the window's focused element: the stale one in a window without the OS focus.
    const target = staleActive ? items[items.length - 1] : (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : items[Math.max(0, at())]);
    const event = new window.CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail: { button } });
    target.dispatchEvent(event);
    while (timers.length) timers.shift()();
    return event;
  };
  return { doc, items, mark, at, press, stop, window };
}

for (const shape of [{ name: "the overlay's 56 px menu (stale DOM focus on the last row)", width: 56, staleActive: true }, { name: "Big Picture's 240 px menu", width: 240, staleActive: false }]) {
  test(`item 2: Down moves one row per press in ${shape.name}, Up back, and the wrap from the last row still works`, () => {
    const menu = steamMenu(shape);
    if (shape.staleActive) { menu.items[8].focus(); menu.mark(menu.items[0]); } else menu.items[0].focus();
    assert.equal(menu.at(), 0);
    for (let i = 1; i < 9; i++) {
      const event = menu.press(rail.DIR_DOWN);
      assert.equal(event.defaultPrevented, false, "Core never takes Down from Steam");
      assert.equal(menu.at(), i, `press ${i} lands on row ${i}`);
    }
    menu.press(rail.DIR_UP);
    assert.equal(menu.at(), 7, "Up moves one row back");
    menu.press(rail.DIR_DOWN);
    assert.equal(menu.at(), 8);
    menu.press(rail.DIR_DOWN);
    assert.equal(menu.at(), 0, "Down on the last row wraps to the first once Steam moved nothing");
    menu.press(rail.DIR_UP);
    assert.equal(menu.at(), 8, "Up on the first row wraps to the last");
    menu.stop();
  });
}

test("item 2: the 3.5.2 wrap swallowed every Down when the pressed element was a stale last row (the regression, pinned)", () => {
  // 3.5.2's decision, replayed: the row read from the pressed element (the stale last row) -> wrapIndex says "wrap" ->
  // preventDefault. With Steam's mark on row 2 that froze the menu. 3.5.3 reads Steam's mark first and never prevents.
  assert.equal(rail.wrapIndex(8, 9, rail.DIR_DOWN), 0, "the stale read alone says wrap");
  const menu = steamMenu({ staleActive: true });
  menu.items[8].focus(); menu.mark(menu.items[2]);
  const event = menu.press(rail.DIR_DOWN);
  assert.equal(event.defaultPrevented, false);
  assert.equal(menu.at(), 3, "Steam's own Down went through");
  const body = source("coreQamRail.ts").slice(source("coreQamRail.ts").indexOf("export function installWrapNav("), source("coreQamRail.ts").indexOf("// 3.3.11: how much"));
  assert.doesNotMatch(body, /preventDefault/, "the wrap never takes a press from Steam");
});

test("item 2: a wrap is cancelled when Steam moved the focus during the wait (a focusin or a .gpfocus change)", () => {
  const menu = steamMenu({ staleActive: true });
  menu.items[8].focus(); menu.mark(menu.items[8]);
  const timers = [];
  menu.stop();
  const stop = rail.installWrapNav(menu.doc, () => [{ list: "._Menu", item: "._Item" }], { defer: run => timers.push(run) });
  menu.items[8].dispatchEvent(new menu.window.CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail: { button: rail.DIR_DOWN } }));
  menu.items[3].focus(); // Steam moved elsewhere (e.g. into another column) before the check.
  menu.mark(menu.items[8]);
  timers.shift()();
  assert.equal(menu.at(), 8, "no wrap after a focus move");
  assert.equal(rail.gpfocusMoved([{ oldValue: "_Item gpfocus", target: { classList: { contains: () => false } } }]), true);
  assert.equal(rail.gpfocusMoved([{ oldValue: "_Item", target: { classList: { contains: () => false } } }]), false, "another class change is no move");
  stop();
});

// ---- Item 2: the re-hook loop ----
// Two menu documents (Big Picture's and the overlay's), looked at every 400 ms and on every focus move, with a list that
// comes back unwrapped after every forced render (the 18:14 pattern). 3.5.2 reset its per-game count whenever either
// document measured its list closed and rendered on every hook: unbounded. 3.5.3: bounded per document and open.
test("item 2: the game list is hooked a bounded number of times per document and open, and rendered at most once", () => {
  const docs = ["MainMenu_uid2", "MainMenu_uid22"];
  const states = new Map();
  let hooks = 0, renders = 0;
  for (let t = 0; t < 22000; t += 200) {
    for (const doc of docs) {
      for (const from of ["look", "focus"]) {
        // Big Picture's menu flickers closed now and then (the cause of 3.5.2's endless resets); the overlay's stays open.
        const open = doc === "MainMenu_uid22" || t % 3000 !== 0;
        const step = ingame.ownerHookStep(states.get(doc), { open, walkthrough: false, rows: 8, from, now: t });
        states.set(doc, step.state);
        if (!step.hook) continue;
        hooks++;
        const after = ingame.ownerHookAfter(step.state, "patched");
        states.set(doc, after.state);
        if (after.rerender) renders++;
      }
    }
  }
  const overlay = states.get("MainMenu_uid22");
  assert.ok(overlay.n <= ingame.OWNER_HOOKS.remounts + 1, `the overlay's list hooked ${overlay.n} times in one open`);
  assert.equal(overlay.rerendered, 1, "one forced render per open");
  assert.ok(hooks < 40, `${hooks} hooks in 22 s (3.5.2: one every 1.2 s per document, forever)`);
  assert.ok(renders < 20, `${renders} forced renders`);
});

test("item 2: ownerHookStep: closed-to-open starts afresh, a focus move never re-hooks, 'already' is never re-rendered", () => {
  let step = ingame.ownerHookStep(undefined, { open: true, walkthrough: false, rows: 8, from: "focus", now: 0 });
  assert.equal(step.hook, true, "the first focus of an open hooks");
  let state = ingame.ownerHookAfter(step.state, "patched").state;
  step = ingame.ownerHookStep(state, { open: true, walkthrough: false, rows: 8, from: "focus", now: 5000 });
  assert.equal(step.hook, false, "a later focus move does not");
  step = ingame.ownerHookStep(state, { open: true, walkthrough: false, rows: 8, from: "look", now: 500 });
  assert.equal(step.hook, false, "not within the retry window");
  step = ingame.ownerHookStep(state, { open: true, walkthrough: false, rows: 8, from: "look", now: 1300 });
  assert.equal(step.hook, true);
  assert.deepEqual(ingame.ownerHookAfter(step.state, "already").rerender, false, "an owner already wrapped is not rendered again");
  step = ingame.ownerHookStep(step.state, { open: true, walkthrough: true, rows: 9, from: "look", now: 4000 });
  assert.equal(step.hook, false, "Walkthrough there: nothing to do");
  step = ingame.ownerHookStep(step.state, { open: false, walkthrough: false, rows: 0, from: "look", now: 5000 });
  assert.equal(step.state.n, 0, "closed: the next open starts afresh");
  step = ingame.ownerHookStep(step.state, { open: false, walkthrough: false, rows: 0, from: "look", now: 5400 });
  step = ingame.ownerHookStep(step.state, { open: true, walkthrough: false, rows: 8, from: "look", now: 5800 });
  assert.equal(step.hook, true);
});

test("item 2: the runtime counts hooks per document, renders only a fresh wrap, and throttles the menu refresh", () => {
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /const ownerTries = new Map<Document, OwnerHookState>\(\);/);
  assert.match(rt, /hookOwner\(doc, app, measured, "focus"\)/);
  assert.match(rt, /hookOwner\(doc, app, measured, "look"\)/);
  assert.match(rt, /if \(after\.rerender\) \{ try \{ how = rerenderOwner\(owner\); \}/);
  assert.doesNotMatch(rt, /verdict === "patched" \|\| verdict === "already"\) \{ try \{ how = rerenderOwner/);
  assert.match(rt, /if \(now - lastMissingRefresh >= MISSING_REFRESH_MS\) \{ lastMissingRefresh = now; setTimeout\(refreshSteamMenu, 0\); \}/);
});

// ---- Item 2: the Control Map's quick controls ----
test("item 2: the Control Map takes X/Y/LB/RB/View only while it is on screen, the menu open and Controller settings focused", () => {
  const live = { attribute: "controller", cardShown: true, menuOpen: true, rowFocused: true };
  assert.equal(control.quickControlsLive(live), true);
  assert.equal(control.quickControlsLive({ ...live, menuOpen: false }), false, "menu closed (3.5.2 kept swallowing)");
  assert.equal(control.quickControlsLive({ ...live, cardShown: false }), false, "panel not visible");
  assert.equal(control.quickControlsLive({ ...live, rowFocused: false }), false, "the focus moved off the row");
  assert.equal(control.quickControlsLive({ ...live, targetInRow: false }), false, "the press was for another element");
  assert.equal(control.quickControlsLive({ ...live, attribute: null }), false);
  for (const button of [9, 10, 11, 12, 1, 2]) assert.equal(control.quickForButton(button), undefined, `button ${button} stays Steam's`);
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /try \{ stopQuickControls\(doc\); \} catch/, "detached when no menu is on screen and when the game ends");
  assert.match(source("core3502ControlRuntime.ts"), /if \(!quickControlsLive\(\{ attribute: doc\.documentElement\.getAttribute\(focusAttribute\)/);
});

// ---- Item 1: Notifications ----
test("item 1: Core leaves Steam's Notifications tab untouched (no Clear all, no wrapper, no follower, no decorator)", () => {
  assert.equal(existsSync(join(root, "src", "coreNotificationsClear.tsx")), false);
  for (const file of ["index.tsx", "qam.ts", "coreDeferredStart.ts", "coreUiStyles.ts"]) {
    assert.doesNotMatch(source(file), /coreNotificationsClear|installNotificationsClear|tabs-decorator|data-core-notif-clear/, file);
  }
  assert.match(source("coreUiChecks.ts"), /checkNotifUntouched\.bind\(null, doc\)/);
});

// ---- Item 3: Library > Completed and the load cost ----
test("item 3: the Completed crest's selector carries the root's marker itself (no :is() walk), built once", () => {
  const ach = loadTs("core3502Achievements.ts", {}, cache);
  const k = { root: "html[data-core-ui]", imp: b => Object.entries(b).map(([key, v]) => `${key}:${v} !important`).join(";"), library: "._lib", box: "._box" };
  const css = ach.achievements3502Css(k);
  assert.match(css, /html\[data-core-ui\]\[data-core-library-completed\] \._lib \._box > :first-child/);
  assert.doesNotMatch(css, /:is\(|:has\(|\[class\*=/);
  assert.equal(ach.achievementsSheetFor(k), ach.achievementsSheetFor({ ...k }), "the same text for the same class maps");
});

test("item 3: the achievements sheet goes in front of Core UI's sheet, so Core UI never moves its own (laterStylesheet)", () => {
  const ach = loadTs("core3502Achievements.ts", {}, cache);
  const doc = new JSDOM("<head><style id=\"core-ui\">a{}</style></head><body></body>").window.document;
  const coreStyle = doc.getElementById("core-ui");
  assert.equal(ach.ensureAchievementsSheet(doc, "b{}", coreStyle), true);
  assert.equal(coreStyle.previousElementSibling?.id, ach.ACHIEVEMENTS_SHEET_ID);
  assert.equal(coreStyle.nextElementSibling, null, "nothing after Core UI's sheet");
  // An older build's sheet after Core UI's is moved in front once.
  const old = new JSDOM(`<head><style id="core-ui">a{}</style><style id="${ach.ACHIEVEMENTS_SHEET_ID}">b{}</style></head>`).window.document;
  ach.ensureAchievementsSheet(old, "b{}", old.getElementById("core-ui"));
  assert.equal(old.getElementById("core-ui").nextElementSibling, null);
  assert.match(source("coreUi.ts"), /ensureAchievementsSheet\(doc, achievementsSheetFor\(\{[^)]*\}\), style\);/);
});

test("item 3: the load cost counts only the part of a long task inside the ten seconds after Core's load", () => {
  const cost = loadTs("coreLoadCost.ts", {}, new Map());
  assert.equal(cost.longTaskInWindow(100, 500, 10000), undefined, "Steam's start-up before Core: not Core's window");
  assert.deepEqual(cost.longTaskInWindow(9800, 400, 10000), { start: 10000, duration: 200 }, "only the part after the load");
  assert.deepEqual(cost.longTaskInWindow(19900, 300, 10000), { start: 19900, duration: 100 }, "only the part before the window closes");
  assert.equal(cost.longTaskInWindow(20500, 100, 10000), undefined);
  assert.match(source("coreLoadCost.ts"), /const task = longTaskInWindow\(Number\(entry\.startTime\) \|\| 0, Number\(entry\.duration\) \|\| 0, value\.loadAt\);/);
});

// ---- Item 4: the Starfield behind Home's hero ----
test("item 4: a hero whose every art source failed shows the Starfield, not plain black", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /export function heroShowsStars\(sources: string\[\], exhausted: string\): boolean \{\s+return !sources\.length \|\| \(!!exhausted && exhausted === sources\.join\("\|"\)\);/);
  assert.match(home, /\{heroShowsStars\(top\?\.sources \?\? \[\], exhausted\) \? <CoreStars \/> : null\}/);
  assert.match(home, /if \(sources\.length && failed >= sources\.length\) \{ try \{ onExhausted\?\.\(\); \}/);
  assert.match(home, /onExhausted=\{layer === top \? \(\) => setExhausted\(topKey\) : undefined\}/);
});

// ---- Item 5: the other tour findings ----
test("item 5: playStill skips a capture scrolled to the tab row; the walk counts only rows across the window", () => {
  const checks = loadTs("coreUiChecks.ts", {}, cache);
  assert.equal(checks.playStillTabCapture(644, 758), true, "the 3.5.2 tab captures (644 px of 758)");
  assert.equal(checks.playStillTabCapture(40, 758), false, "a real scroll on focusing Play still fails");
  const tour = loadTs("coreUiTour.ts", {}, cache);
  assert.equal(tour.lowerInWindow({ left: 1400, right: 1600 }, 1348), false, "a pane beside the window");
  assert.equal(tour.lowerInWindow({ left: 40, right: 300 }, 1348), true);
  assert.match(source("CoreUiTourPanel.tsx"), /r\.top >= floor - 1 && lowerInWindow\(r, width\)/);
});

test("item 5: the Steam menu walk's line says the rows stayed on screen instead of 'scrolls (moved 0 px)'", () => {
  const m1 = loadTs("core3502M1.ts", {}, cache);
  const walk = { result: "walked", rows: 3, steps: [{ from: 0, to: 1, label: "a", top: 100, bottom: 140, areaTop: 0, areaBottom: 700 }, { from: 1, to: 2, label: "b", top: 150, bottom: 190, areaTop: 0, areaBottom: 700 }], scrolled: 0, overflow: true };
  const verdict = m1.menuWalkVerdict(walk, "Steam menu");
  assert.equal(verdict.failure, null);
  assert.match(verdict.line, /every row stayed on screen without scrolling/);
  assert.doesNotMatch(verdict.line, /moved 0 px/);
});

test("item 5: Media's holding reader asks for one more pass once the hold's wait is over", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /else if \(verdict === "hold" && !covered\.hidden && !mediaRecheck\) \{ mediaRecheck = later\(\(\) => \{ mediaRecheck = undefined; requestPass\("media-hold"\); \}, MEDIA_RECHECK_MS\); \}/);
  // 3.5.5 (item 5): 750 ms (the hold's 700 ms confirm and a frame).
  assert.match(ui, /export const MEDIA_RECHECK_MS = 750;/);
});

test("item 5: the in-game pass names a game's launcher (no overlay window) instead of failing three pages", async () => {
  assert.equal(ingame.launcherVerdict({ running: true, overlayWindows: 0, waitedMs: 20000 }), "launcher");
  assert.equal(ingame.launcherVerdict({ running: true, overlayWindows: 1, waitedMs: 0 }), "overlay");
  assert.equal(ingame.launcherVerdict({ running: false, overlayWindows: 0, waitedMs: 20000 }), "no game");
  const tour = loadTs("coreUiTour.ts", {}, cache);
  const records = [];
  let opens = 0, now = 0;
  const game = { runningApp: () => 7, launch: () => ({ appid: 7, name: "RDR" }), warp: () => ({ appid: 7, closedAt: 1 }), warpVisible: () => true, openMenu: () => { opens++; return false; },
    state: () => undefined, focusRow: () => false, closeMenu: () => {}, overlay: () => [], railDown: async () => ({ result: "moved", from: "", to: "" }) };
  let first = true;
  game.runningApp = () => (first ? 0 : 7);
  const deps = { inGame: game, cancelled: () => false, wait: async ms => { now += ms; }, steam: { closeMenus: () => {} }, keepAlive: () => {} };
  const h = { begin: async () => true, record: async (key, title, failure, capture, warning) => { records.push({ key, failure, warning }); if (key.includes("warp")) first = false; }, log: () => {}, until: async () => {} };
  await tour.inGameSteps(deps, h);
  const menu = records.find(r => /menu/.test(r.key) && !/close/.test(r.key));
  assert.ok(menu, JSON.stringify(records));
  assert.equal(menu.failure, null);
  assert.match(menu.warning, /launcher is in front/);
  assert.ok(opens > 10, "asked again while waiting for the overlay");
  for (const r of records.filter(r => /controller|overlay/.test(r.key))) { assert.equal(r.failure, null, r.key); assert.match(r.warning ?? "", /skipped: the game's launcher/); }
});
