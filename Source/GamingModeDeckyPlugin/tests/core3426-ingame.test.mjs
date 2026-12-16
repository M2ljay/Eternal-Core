// Eternal Core 3.4.26 (QUEUE-3.4.15 AN9, AO item 1; AF8): Core inside the game overlay's own documents. Vonn's TV test of
// 3.4.25 (Persona 3 Reload): the overlay's Steam menu and Quick Access in Steam's own look, no Walkthrough, "Quick Access
// focus not readable", and no "Core in-game: menu over app" line at all: the overlay's BrowserView documents were never
// found. These tests pin the ways Core now reaches them, the diagnostics (log line, in-game snapshot) and the in-game
// pass's new pages and checks.
// Source text is normalised from CRLF before any regex (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const text = (...parts) => readFileSync(join(here, "..", ...parts), "utf8").replace(/\r\n/g, "\n");
const source = file => text("src", file);
const cache = new Map();
const anchors = loadTs("onboardingAnchors.ts", {}, cache);
const layout = loadTs("coreInGameLayout.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);

// coreUi.ts with every import but its pure helpers stubbed (as coreUi.test.mjs loads it).
function loadCoreUi() {
  const exports = {};
  const code = ts.transpileModule(source("coreUi.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: () => ({}), Proxy, Reflect, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, Symbol, console, Date });
  return exports;
}

// ---- Fake React fibers and documents ----
const owner = view => ({ GetViewWindow: () => view, GetBrowserView: () => ({}) });
const view = title => ({ closed: false, document: { title, head: {}, documentElement: {} } });
const hookFiber = (heldOwner, tag = 5) => ({ tag, child: null, sibling: null, return: null, memoizedState: { memoizedState: heldOwner, next: null } });

test("AN9: a game overlay's Steam menu is found from its own window when the walk from the top of Steam's tree stops early", () => {
  // Steam's tree: the root, then Big Picture's part (more fibers than the walk's budget), then the overlay's portal.
  const root = { tag: 3, child: null, sibling: null, return: null, memoizedState: null };
  const big = { tag: 0, child: null, sibling: null, return: root, memoizedState: null };
  root.child = big;
  let last = big;
  for (let i = 0; i < anchors.BROWSER_VIEW_FIBER_BUDGET + 50; i++) { const next = { tag: 0, child: null, sibling: null, return: root, memoizedState: null }; last.sibling = next; last = next; }
  const menuView = view("MainMenu_uid9");
  const portal = { tag: 4, child: null, sibling: null, return: big, memoizedState: null };
  big.child = portal;
  const host = hookFiber(owner(menuView));
  host.return = portal; portal.child = host;
  const element = { ["__reactFiber$t"]: host };
  const overlay = { title: "SP Overlay: 28520/0", querySelectorAll: () => [element] };
  const global = [];
  assert.equal(anchors.walkBrowserViewOwners([root], anchors.BROWSER_VIEW_FIBER_BUDGET, global), true, "the walk from the top stops early");
  assert.equal(global.length, 0, "and never reaches the overlay's part (3.4.25)");
  assert.deepEqual(anchors.windowFiberRoots(overlay), [portal], "the overlay's window hangs from its portal");
  assert.deepEqual(anchors.browserViewDocuments(overlay).map(doc => doc.title), ["MainMenu_uid9"]);
  // Any document whose walk stopped early gets the same second walk (Big Picture's own window on a heavy page).
  const plain = { title: "Steam Big Picture Mode", querySelectorAll: () => [element] };
  assert.deepEqual(anchors.browserViewDocuments(plain).map(doc => doc.title), ["MainMenu_uid9"]);
});

test("AN9: an overlay window's own walk runs even when the walk from the top did not stop, and owners are not listed twice", () => {
  const menuView = view("MainMenu_uid9");
  const shared = owner(menuView);
  const root = { tag: 3, child: null, sibling: null, return: null, memoizedState: null };
  const portal = { tag: 4, child: null, sibling: null, return: root, memoizedState: null };
  root.child = portal;
  const host = hookFiber(shared); host.return = portal; portal.child = host;
  const overlay = { title: "SP Overlay: 1", querySelectorAll: () => [{ ["__reactFiber$t"]: host }] };
  assert.deepEqual(anchors.onboardingBrowserViewOwners(overlay), [shared]);
  // A plain document whose walk ended in budget: one walk only, as before.
  let reads = 0;
  const plain = { get title() { reads++; return "Steam Big Picture Mode"; }, querySelectorAll: () => [{ ["__reactContainer$t"]: { return: null, stateNode: { current: root } } }] };
  anchors.invalidateOnboardingBrowserViewOwners(plain);
  assert.deepEqual(anchors.onboardingBrowserViewOwners(plain), [shared]);
  assert.equal(reads, 1);
});

test("AN9: steamUiDocuments lists each game overlay window and the BrowserViews its instance and menu store hold", () => {
  const coreUi = loadCoreUi();
  const doc = title => ({ title, head: {}, documentElement: {} });
  const main = doc("Steam Big Picture Mode"), overlayDoc = doc("SP Overlay: 28520/0");
  const qam = { closed: false, document: doc("QuickAccess_uid9") }, menu = { closed: false, document: doc("MainMenu_uid9") };
  let getterCalls = 0;
  const store = { m_mapViews: new Map([["qam", owner(qam)]]) };
  Object.defineProperty(store, "Computed", { get() { getterCalls++; return owner(menu); }, enumerable: true });
  const overlay = { BrowserWindow: { document: overlayDoc, closed: false }, MenuStore: store, m_mainMenu: owner(menu), IsGamepadUIOverlayWindow: () => true };
  const host = { document: main, closed: false, SteamUIStore: { WindowStore: { SteamUIWindows: [], OverlayWindows: [overlay] } } };
  const titles = [...coreUi.steamUiDocuments(host, undefined).map(item => item.title)];
  assert.deepEqual(titles, ["Steam Big Picture Mode", "SP Overlay: 28520/0", "MainMenu_uid9", "QuickAccess_uid9"]);
  assert.equal(getterCalls, 0, "no getter of Steam's stores is called");
  assert.equal(coreUi.heldBrowserViewDocuments({ BrowserWindow: { window: null, nodeType: 9 } }).length, 0);
});

test("AN9: a rescan asked for (a panel opened over a game) makes every popup finder look again at once", () => {
  const coreUi = loadCoreUi();
  let scans = 0;
  const main = {};
  const popups = coreUi.popupDocuments(() => 0, () => [], () => { scans++; });
  popups(main); popups(main);
  assert.equal(scans, 1);
  coreUi.requestPopupRescan();
  popups(main);
  assert.equal(scans, 2, "the next call looks again");
  popups(main);
  assert.equal(scans, 2, "once");
});

test("AN9: Core UI asks for the rescan and a pass the moment a panel opens over a game", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(now && read\(\(\) => deps\.running\(\)\) === true\) \{\n\s*try \{ requestPopupRescan\(\); const next = signature\(\); if \(next !== lastSignature\) \{ lastSignature = next; passNow\("overlay", true\); \} \}/);
  assert.match(ui, /for \(const item of values\(store\?\.OverlayWindows\)\.slice\(0, 8\)\)/);
});

// ---- The log line and the in-game snapshot ----

test("AN9: the overlay's documents are told apart and the line names what Core installed into each", () => {
  assert.equal(layout.isOverlayDocTitle("SP Overlay: 28520/0"), true);
  assert.equal(layout.isOverlayDocTitle("MainMenu_uid9"), true);
  assert.equal(layout.isOverlayDocTitle("QuickAccess_uid74"), true);
  assert.equal(layout.isOverlayDocTitle("Steam Big Picture Mode"), false);
  assert.equal(layout.overlaySideOf(1), "menu");
  assert.equal(layout.overlaySideOf(2), "qam");
  assert.equal(layout.overlaySideOf(0), undefined);
  const states = [
    { title: "SP Overlay: 28520/0", kind: "overlay", sheet: true, stars: false, focused: false, rail: "" },
    { title: "MainMenu_uid9", kind: "menu", sheet: true, stars: true, focused: true, rail: "collapsed" },
    { title: "QuickAccess_uid9", kind: "qam", sheet: false, stars: false, focused: false, rail: "" },
  ];
  const line = layout.overlayInstallLine(2161700, "menu", states, 1);
  assert.equal(line, "Core in-game: overlay opened (Steam menu) over app 2161700; overlay windows 1; Core installed into: SP Overlay: 28520/0 (sheet, no stars), MainMenu_uid9 (sheet, stars, focused, rail collapsed); not reached: QuickAccess_uid9 (no sheet, no stars); Steam menu document styled");
  assert.match(layout.overlayInstallLine(2161700, "qam", states, 1), /Quick Access document found, unstyled$/);
  assert.match(layout.overlayInstallLine(2161700, "qam", [], 0), /Core installed into: none; Quick Access document not found$/);
});

test("AN9: overlayDocState reads Core's sheet, a star canvas on screen, the focus and the rail", () => {
  const canvas = { getBoundingClientRect: () => ({ width: 300, height: 700 }) };
  const doc = { title: "QuickAccess_uid9", defaultView: { getComputedStyle: () => ({ display: "block" }) }, querySelectorAll: () => [canvas],
    getElementById: id => (id === "core-ui-style" ? {} : null), hasFocus: () => true, documentElement: { getAttribute: () => null } };
  assert.deepEqual({ ...layout.overlayDocState(doc) }, { title: "QuickAccess_uid9", kind: "qam", sheet: true, stars: true, focused: true, rail: "" });
  assert.equal(layout.overlayDocState({ title: "Steam Big Picture Mode" }), undefined);
  assert.equal(layout.openPanelDoc([{ kind: "qam", focused: false, n: 1 }, { kind: "qam", focused: true, n: 2 }], "qam").n, 2, "the focused one wins");
});

test("AN9: the in-game runtime watches the overlay's panels, logs the line once per change and saves an in-game snapshot", () => {
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /try \{ side = Number\(win\?\.MenuStore\?\.GetOpenSideMenu\?\.\(\)\) \|\| 0; \}/);
  assert.match(runtime, /requestPopupRescan\(\);\n\s*setTimeout\(\(\) => \{ try \{ report\(app, which, wins\.length\); \}/);
  assert.match(runtime, /if \(line !== lastReport\) \{ lastReport = line; log\(line\); \}/);
  // 3.5.2 (item 6): both automatic snapshots go through the hand-off gate (autoSnapshot), which calls saveInGame.
  assert.match(runtime, /autoSnapshot\(key, docs, `\$\{name\} opened over app \$\{app\}`/);
  assert.match(runtime, /autoSnapshot\(`\$\{app\}:menu`, overlayDocs\(\), `game list open over app \$\{app\}`/);
  assert.match(runtime, /void coreUiSnapshotControl\.saveInGame\(docs, why\)/);
  assert.doesNotMatch(runtime, /coreUiSnapshotControl\.saveNow\(docs\)/, "the in-game menu snapshot is the in-game variant now");
  assert.match(runtime, /try \{ watchPanels\(app\); \} catch/);
  assert.match(runtime, /docs: overlayDocs,\n\s*\.\.\.inGameTourControl3426,/);
});

test("AN9: the snapshot's in-game variant is written as core-ui-snapshot-ingame-<stamp>.json with its screenshot", () => {
  const snapshot = source("coreUiSnapshot.ts");
  assert.match(snapshot, /saveInGame: \(currentDocs: any\[\] \| undefined, why: string\) => \{ if \(currentDocs\) docs = currentDocs; return write\(`ingame: \$\{String\(why\)\.slice\(0, 80\)\}`, INGAME_SNAPSHOT_VARIANT\); \}/);
  assert.match(snapshot, /\.\.\.\(variant \? \{ variant \} : \{\}\)/);
  assert.match(source("index.tsx"), /saveInGame: \(extra, why\) => probe\.saveInGame\(withExtraDocs\(steamUiDocuments\(window, \(DFL as any\)\.Router\), extra\), why\)/);
  const main = text("main.py");
  assert.match(main, /prefix = "core-ui-snapshot-ingame-" if variant == _CORE_UI_SNAPSHOT_INGAME else "core-ui-snapshot-"/);
  assert.match(main, /_CORE_UI_SNAPSHOT_NAME = re\.compile\(r"\^core-ui-snapshot-\(\?:ingame-\)\?\\d\{8\}-\\d\{6\}/);
  assert.match(main, /if "logs" in answer or answer\.get\("variant"\) == _CORE_UI_SNAPSHOT_INGAME:/);
  assert.equal(readFileSync(join(here, "..", "main.py"), "utf8"), readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py"), "utf8"), "the shipped main.py is the same file");
  const agent = readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "DiagnosticScreenshotName.cs"), "utf8");
  assert.match(agent, /\^core-ui-snapshot-\(\?:ingame-\)\?\\d\{8\}-\\d\{6\}\(\?:-\\d\{1,3\}\)\?\\\.png\$/);
});

// ---- The in-game pass ----

test("AN9: focus and scroll verdicts", () => {
  const a = {}, b = {};
  assert.equal(layout.focusMoved(a, b), "moved");
  assert.equal(layout.focusMoved(a, a), "stuck");
  assert.equal(layout.focusMoved(a, undefined), "lost");
  assert.equal(layout.scrollVerdict(undefined), "none");
  assert.equal(layout.scrollVerdict({ before: 0, after: 0, height: 600, client: 700 }), "fits");
  assert.equal(layout.scrollVerdict({ before: 0, after: 120, height: 1400, client: 700 }), "scrolls");
  assert.equal(layout.scrollVerdict({ before: 0, after: 0, height: 1400, client: 700 }), "stuck");
});

// 3.4.28 (BA5/BC4): a live Starfield in the overlay is now the failure (the overlay is plain black while a game runs).
test("AN9: overlayVerdict fails an unreached, unstyled or starry panel, a stuck rail and a panel that cannot scroll", () => {
  const menu = { title: "MainMenu_uid9", kind: "menu", sheet: true, stars: false, focused: true, rail: "collapsed" };
  const qam = { title: "QuickAccess_uid9", kind: "qam", sheet: true, stars: false, focused: true, rail: "" };
  assert.equal(tour.overlayVerdict([menu], "menu", { result: "moved" }).failure, null);
  assert.match(tour.overlayVerdict([], "menu", { result: "moved" }).failure, /Steam menu document was not found/);
  assert.match(tour.overlayVerdict([{ ...menu, sheet: false }], "menu").failure, /Core's sheet is not in MainMenu_uid9/);
  assert.match(tour.overlayVerdict([{ ...menu, stars: true }], "menu").failure, /a Starfield is drawn in MainMenu_uid9 while the game runs/);
  assert.match(tour.overlayVerdict([menu], "menu", { result: "stuck" }).failure, /Down on the rail: focus stuck/);
  assert.equal(tour.overlayVerdict([qam], "qam", { result: "fits" }).failure, null);
  assert.equal(tour.overlayVerdict([qam], "qam", { result: "scrolls" }).failure, null);
  assert.match(tour.overlayVerdict([qam], "qam", { result: "stuck" }).failure, /the panel does not scroll \(stuck\)/);
  assert.match(tour.overlayVerdict([menu], "qam").failure, /Quick Access document was not found/);
});

test("AN9: the in-game pass checks Core in the overlay's Steam menu, then opens Quick Access over the game", async () => {
  const steps = [], lines = [];
  let open = false, qamOpen = false;
  const menuDoc = { title: "MainMenu_uid9", kind: "menu", sheet: true, stars: false, focused: true, rail: "collapsed" };
  const qamDoc = { title: "QuickAccess_uid9", kind: "qam", sheet: true, stars: false, focused: true, rail: "" };
  let running = 0, closed;
  const game = {
    launch: () => { running = 7; closed = 1; return { appid: 7, name: "Game" }; }, runningApp: () => running,
    warp: () => ({ appid: 7, shownAt: 0, aside: 0, runningAt: 1, closedAt: closed, reason: "game ready" }), warpVisible: () => true,
    openMenu: () => { open = true; return true; }, focusRow: () => true, closeMenu: () => { open = false; qamOpen = false; },
    state: () => ({ open, railWidth: 56, railRight: 56, listLeft: 56, rows: ["resume", "guides", "core-game:walkthrough"], walkthrough: { present: true, afterGuides: true, anchor: "guides" }, focus: "controller", cardShown: true }),
    overlay: () => (qamOpen ? [menuDoc, qamDoc] : [menuDoc]),
    railDown: async () => ({ result: "moved", from: "Persona 3 Reload", to: "Home" }),
    openQuickAccess: () => { qamOpen = true; return true; },
    qamScroll: async () => ({ result: "scrolls", focus: "row" }),
    // 3.5.8 (Tour safety): the pass ends with Steam's Exit Game for the game it launched.
    exitGame: () => { running = 0; return true; },
    snapshot: async why => { lines.push(`snap ${why}`); return { ok: true, path: "C:\\d\\core-ui-snapshot-ingame-20261209-233334.json" }; },
  };
  const deps = { inGame: game, cancelled: () => false, wait: async () => {}, steam: { closeMenus: () => {} }, keepAlive: () => {} };
  const h = {
    begin: async () => true, log: line => lines.push(line), until: async test => { test(); },
    record: async (key, title, failure, capture, warning) => { steps.push({ key, failure, capture, warning }); return key; },
  };
  await tour.inGameSteps(deps, h);
  assert.deepEqual(steps.map(step => step.key), ["ingame-warp", "ingame-running", "ingame-menu", "ingame-controller", "ingame-overlay", "ingame-qam", "ingame-close"]);
  for (const step of steps) assert.equal(step.failure, null, `${step.key}: ${step.failure}`);
  assert.ok(lines.includes("in-game pass: rail Down moved (Persona 3 Reload -> Home)"));
  assert.ok(lines.includes("in-game pass: Quick Access panel scrolls (focus row)"));
  assert.ok(lines.includes("snap tour: Steam menu") && lines.includes("snap tour: Quick Access"));
  assert.ok(lines.includes("in-game pass: snapshot core-ui-snapshot-ingame-20261209-233334.json"));
  // A runtime without the 3.4.26 half reports its pages as not checked, never as passed.
  steps.length = 0; running = 0;
  const old = { ...game }; delete old.overlay; delete old.railDown; delete old.openQuickAccess; delete old.qamScroll; delete old.snapshot;
  await tour.inGameSteps({ ...deps, inGame: old }, h);
  assert.match(steps.find(step => step.key === "ingame-overlay").failure, /cannot read the overlay's documents/);
  assert.match(steps.find(step => step.key === "ingame-qam").failure, /cannot open the overlay's Quick Access/);
});

test("AN9: the UI Tour panel hands the runtime's 3.4.26 half to the pass", () => {
  assert.match(source("CoreUiTourPanel.tsx"), /\.\.\.\(typeof control\.overlay === "function" \? \{ overlay: \(\) => control\.overlay\(\), railDown: \(\) => control\.railDown\(\), openQuickAccess: \(\) => control\.openQuickAccess\(\),\n\s*qamScroll: \(\) => control\.qamScroll\(\), snapshot: \(why: string\) => control\.snapshot\(why\) \} : \{\}\)/);
});

// ---- checks3426InGame (tour checks on the pass's captures) ----

function checkDoc({ title = "MainMenu_uid9", pass = "menu", sheet = true, stars = false, down, scroll } = {}) {
  const attrs = { "data-core-ingame-pass": pass, "data-core-ingame-down": down, "data-core-ingame-qam-scroll": scroll };
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, right: 300, bottom: 700, width: 300, height: 700 }) };
  return { title, documentElement: { getAttribute: name => attrs[name] ?? null }, getElementById: id => (sheet && id === "core-ui-style" ? {} : null),
    defaultView: { getComputedStyle: () => ({ display: "block" }) }, querySelectorAll: selector => (stars && /data-core-ui-stars/.test(selector) ? [canvas] : []) };
}
test("AN9: checks3426InGame runs only on overlay documents the pass drove, and reads sheet, stars, rail Down and panel scroll", () => {
  const ids = list => list.map(result => `${result.id}:${result.ok}`);
  assert.deepEqual(checks.checks3426InGame(checkDoc({ pass: null })), []);
  assert.deepEqual(checks.checks3426InGame(checkDoc({ title: "Steam Big Picture Mode" })), []);
  assert.deepEqual(ids(checks.checks3426InGame(checkDoc({ down: "moved" }))), ["ingameSheet:true", "ingameStars:true", "ingameRailDown:true"]);
  const bad = checks.checks3426InGame(checkDoc({ sheet: false, stars: true, down: "stuck" }));
  assert.deepEqual(ids(bad), ["ingameSheet:false", "ingameStars:false", "ingameRailDown:false"]);
  assert.match(bad[0].why, /Core's sheet is not in the overlay's Steam menu \(MainMenu_uid9\)/);
  assert.deepEqual(ids(checks.checks3426InGame(checkDoc({ title: "QuickAccess_uid9", pass: "qam", scroll: "fits" }))), ["ingameSheet:true", "ingameStars:true", "ingameQamScroll:true"]);
  assert.deepEqual(ids(checks.checks3426InGame(checkDoc({ title: "QuickAccess_uid9", pass: "qam", scroll: "stuck" }))).at(-1), "ingameQamScroll:false");
});

test("AN9: checks3426InGame is wired into pageChecks with one line, in its own tagged block; no :has() in what this item adds", () => {
  const file = source("coreUiChecks.ts");
  assert.equal(file.match(/\.\.\.checks3426InGame\(doc\),/g)?.length, 1);
  assert.match(file, /\/\/ 3\.4\.26 \(agent m4\/3426-ingame: AN9\): Core inside the game overlay's documents \(in-game pass only\)\.\n\s*\.\.\.checks3426InGame\(doc\),/);
  for (const [file, tag] of [["coreUi.ts", "3.4.26 (AN9)"], ["coreInGameRuntime.ts", "3.4.26 (AN9)"], ["coreInGameLayout.ts", "3.4.26 (AN9"]]) {
    assert.ok(source(file).includes(tag), `${file} carries the item's tag`);
  }
  const added = source("coreInGameLayout.ts").split("3.4.26 (AN9")[1] + source("onboardingAnchors.ts");
  assert.doesNotMatch(added, /:has\(/);
});
