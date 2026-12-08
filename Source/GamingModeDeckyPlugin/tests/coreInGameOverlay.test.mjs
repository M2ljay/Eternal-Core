// Eternal Core, in-game (TV test on 3.4.18, 6 December, Persona 3 Reload, a Steam game): the Steam menu and Quick Access
// over a game are the game overlay's windows (SP Overlay, MainMenu_uid109, QuickAccess_uid109), where the main-window
// handoff never runs. Settings routed in the overlay flashed and closed; Core now hands it to Big Picture. Quick Access
// opened on its tab column; Core asks Steam to focus the panel. Walkthrough now sits in the game's own column.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = name => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
const load = name => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source(name), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports, Symbol, Promise, Object });
  return exports;
};
const inGame = load("coreInGame.ts");
const column = load("coreGameColumn.ts");
const settle = () => new Promise(resolve => setImmediate(resolve));

// A Steam overlay window instance with a history v4-style router and Steam's MenuStore.
function overlayWindow({ overlay = true } = {}) {
  const listeners = new Set(), calls = [];
  let open = 0, request = false;
  const history = {
    location: { pathname: "/apprunning" },
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    push(path) { this.location = { pathname: path }; for (const fn of [...listeners]) fn(this.location, "PUSH"); },
    replace(path) { calls.push(["replace", path]); this.location = { pathname: path }; for (const fn of [...listeners]) fn(this.location, "REPLACE"); },
  };
  const MenuStore = {
    GetOpenSideMenu: () => open,
    OpenSideMenu(side) { open = side; },
    ToggleSideMenu(side) { if (open !== side) this.OpenSideMenu(side); else this.CloseSideMenus(); },
    CloseSideMenus() { calls.push(["close"]); open = 0; },
    BQuickAccessContentFocusRequested: () => request,
    SetQuickAccessContentFocusRequested(value) { calls.push(["request", value]); request = value; },
  };
  return { IsGamepadUIOverlayWindow: () => overlay, m_history: history, MenuStore, NavigateToRunningApp(replace) { calls.push(["running-app", replace]); history.location = { pathname: "/apprunning" }; },
    calls, listeners, get request() { return request; } };
}

test("Settings paths in a Steam window are recognised, with or without /routes", () => {
  for (const path of ["/settings", "/settings/", "/settings/core-voice", "/routes/settings/display", "/Settings/Audio"]) assert.equal(inGame.isSettingsPath(path), true, path);
  for (const path of ["/apprunning", "/settingsx", "/library/app/2161700", "", undefined, null, 42]) assert.equal(inGame.isSettingsPath(path), false, String(path));
  assert.equal(inGame.bigPictureSettingsPath("/routes/settings/display/"), "/settings/display");
  assert.equal(inGame.bigPictureSettingsPath("/apprunning"), "/settings");
});

test("only game overlay windows are watched, never Big Picture's", () => {
  const a = overlayWindow(), main = overlayWindow({ overlay: false });
  assert.deepEqual([...inGame.overlayWindows({ OverlayWindows: [main, a, null] })], [a]);
  assert.equal(inGame.overlayWindows({}).length, 0);
  assert.equal(inGame.listenedPath({ location: { pathname: "/settings" }, action: "PUSH" }), "/settings", "history v5 update");
  assert.equal(inGame.listenedPath({ pathname: "/settings" }), "/settings", "history v4 location");
});

test("Settings chosen in the overlay: the overlay steps back to the game and Big Picture's Settings comes to the front", async () => {
  const win = overlayWindow(), lines = [], forwarded = [], timers = [];
  let now = 1000;
  const handOff = inGame.createSettingsHandoff({ running: () => 2161700, now: () => now, defer: (run, ms) => timers.push({ run, ms }), log: line => lines.push(line),
    bringForward: path => { forwarded.push(path); return true; } });
  const stop = inGame.watchOverlaySettings(win, handOff);
  win.m_history.push("/settings");
  assert.equal(timers.length, 1, "never navigates inside Steam's history notification");
  assert.equal(timers[0].ms, 0);
  // Steam's paged dialog replaces /settings with its first page: the same choice, one hand-off.
  win.m_history.push("/settings/core-voice");
  assert.equal(timers.length, 1);
  timers[0].run(); await settle(); await settle();
  assert.deepEqual(win.calls.slice(0, 2), [["close"], ["running-app", true]], "menus closed, overlay back on the running game (replace)");
  assert.deepEqual(forwarded, ["/settings"]);
  assert.ok(lines.some(line => /^Core in-game: Settings chosen in the game overlay \(\/settings, app 2161700\)/.test(line)));
  assert.ok(lines.some(line => /^Core in-game: hand-off taken: overlay back to the game \(running-app\), Big Picture's \/settings in front$/.test(line)));
  now += inGame.HANDOFF_GUARD_MS + 1;
  win.m_history.push("/settings/display");
  assert.equal(timers.length, 2, "a later choice is a new hand-off");
  stop(); assert.equal(win.listeners.size, 0);
});

test("no game running, or a route that is not Settings: Steam's own navigation, no hand-off", () => {
  const win = overlayWindow(), timers = [];
  const handOff = inGame.createSettingsHandoff({ running: () => 0, now: () => 0, defer: (run, ms) => timers.push(run), log: () => {}, bringForward: () => true });
  inGame.watchOverlaySettings(win, handOff);
  win.m_history.push("/settings"); win.m_history.push("/apprunning/achievements");
  assert.equal(timers.length, 0);
  assert.equal(inGame.watchOverlaySettings({}, () => {}), undefined, "a window without a router is left alone");
});

test("the overlay steps back through its router when Steam's helper is missing", () => {
  const win = overlayWindow(); delete win.NavigateToRunningApp;
  assert.equal(inGame.leaveOverlaySettings(win), "replace");
  assert.deepEqual(win.calls, [["close"], ["replace", "/apprunning"]]);
  assert.equal(inGame.leaveOverlaySettings({}), "none");
});

test("Quick Access in the overlay: every open asks Steam to focus the panel, cleared after Steam's own second", () => {
  const win = overlayWindow(), lines = [], timers = [];
  const native = win.MenuStore.OpenSideMenu;
  const undo = inGame.requestQamContentFocusOnOpen(win.MenuStore, { schedule: (run, ms) => timers.push({ run, ms }), log: line => lines.push(line), where: () => "panel" });
  assert.equal(typeof undo, "function");
  assert.equal(inGame.requestQamContentFocusOnOpen(win.MenuStore, { schedule() {}, log() {} }), undefined, "wrapped once");
  win.MenuStore.ToggleSideMenu(2);
  assert.equal(win.request, true, "Steam's content-focus request is set before the panel opens");
  assert.deepEqual(win.calls[0], ["request", true]);
  assert.ok(lines.some(line => /^Core in-game: Quick Access opened in the game overlay; focus asked into the panel$/.test(line)));
  assert.deepEqual(timers.map(t => t.ms).sort((a, b) => a - b), [inGame.QAM_FOCUS_CHECK_MS, inGame.QAM_CONTENT_FOCUS_MS]);
  for (const timer of timers.splice(0)) timer.run();
  assert.equal(win.request, false, "cleared if Steam did not use it");
  assert.ok(lines.some(line => /^Core in-game: Quick Access focus entered the panel$/.test(line)));
  // The Steam menu opening, or Quick Access already open, asks nothing.
  win.calls.length = 0; win.MenuStore.OpenSideMenu(2); win.MenuStore.CloseSideMenus(); win.MenuStore.OpenSideMenu(1);
  assert.deepEqual(win.calls.filter(call => call[0] === "request"), []);
  undo(); assert.equal(win.MenuStore.OpenSideMenu, native, "Steam's own method back");
});

test("a menu store without Steam's request is left as it is", () => {
  const menu = { OpenSideMenu() {} };
  assert.equal(inGame.requestQamContentFocusOnOpen(menu, { schedule() {}, log() {} }), undefined);
  assert.equal(Object.getOwnPropertyDescriptor(menu, "OpenSideMenu").value.name, "OpenSideMenu");
});

test("where the focus is in Quick Access: a tab of the tab column, the panel, or unknown", () => {
  const el = (closest) => ({ closest: selector => closest[selector] ?? null });
  const body = {};
  assert.equal(inGame.qamFocusWhere({ body, activeElement: el({ '[id^="quickaccess_tab_"]': {} }) }), "tabs");
  assert.equal(inGame.qamFocusWhere({ body, activeElement: el({ "#QuickAccess-Menu": {} }) }), "panel");
  assert.equal(inGame.qamFocusWhere({ body, activeElement: body }), undefined);
  const docs = [{ title: "QuickAccess_uid74", hasFocus: () => false }, { title: "QuickAccess_uid109", hasFocus: () => true }, { title: "MainMenu_uid109", hasFocus: () => true }];
  assert.equal(inGame.focusedQuickAccessDocument(docs), docs[1]);
});

test("installInGame watches each overlay window once and lets go of a closed one", () => {
  const a = overlayWindow(), store = { OverlayWindows: [a] }, intervals = [];
  const native = a.MenuStore.OpenSideMenu;
  const settings = [];
  const stop = inGame.installInGame({ store: () => store, every: (run, ms) => { intervals.push({ run, ms }); return 7; }, stop: handle => intervals.push({ stopped: handle }),
    onSettings: path => settings.push(path), qam: { schedule() {}, log() {} } });
  assert.equal(intervals[0].ms, inGame.IN_GAME_SCAN_MS);
  intervals[0].run();
  assert.equal(a.listeners.size, 1, "one listener, not one per scan");
  a.m_history.push("/settings"); assert.deepEqual(settings, ["/settings"]);
  store.OverlayWindows = []; intervals[0].run();
  assert.equal(a.listeners.size, 0);
  assert.equal(a.MenuStore.OpenSideMenu, native);
  stop(); assert.deepEqual(intervals.at(-1), { stopped: 7 });
});

// Steam's in-game menu structure (ui.js, December 2026), reduced: main menu children [list, stream column, game column];
// the game column renders the panel; the panel renders the entry list owner; that renders the keyed rows.
const h = (type, props, ...children) => ({ $$typeof: "el", type, key: props?.key ?? null, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } });
function Row() {}
function steamTree({ shortcut = false, achievements = true } = {}) {
  const app = { appid: shortcut ? 0x80001234 : 2161700, display_name: shortcut ? "Persona 4 (PS2)" : "Persona 3 Reload", BIsShortcut: () => shortcut };
  const keys = ["resume", "controller-settings", ...(shortcut ? [] : ["details"]), ...(achievements ? ["achievements"] : []), ...(shortcut ? [] : ["guides"]), "notes", "recording", "exit"];
  function EntryList(props) { return h("div", { className: "list" }, h("div", null, keys.map(key => h(Row, { key, text: key, onActivate: () => {} })), h("div", { key: "windows" }))); }
  function Panel(props) { return h("div", null, h("div", null, h(function Kii() {}, { app: props.app }, [h("span", null), h(EntryList, { app: props.app, navRef: {}, collapsible: true }), h("span", null)]))); }
  function GameColumn(props) { return h(Panel, { ...props, collapsible: true, focusedColumn: 0, instance: { overlay: true } }); }
  function NavList() {}
  const menu = h("nav", { navID: "MainNavMenuContainer" }, h("hs", null, [h(NavList, {}), false, h(GameColumn, { app, visible: true, ownerWindow: {} })]));
  return { app, menu };
}
// Renders function elements down the tree (enough of React for the patcher's wrappers).
function render(node) {
  if (Array.isArray(node)) return node.map(render);
  if (!node || typeof node !== "object") return node;
  if (typeof node.type === "function" && node.type !== Row && node.type.name !== "NavList") {
    const out = node.type(node.props);
    if (out !== undefined) return render(out);
  }
  if (node.props && "children" in node.props) return { ...node, props: { ...node.props, children: render(node.props.children) } };
  return node;
}
const rows = tree => { const out = []; const walk = n => { if (Array.isArray(n)) n.forEach(walk); else if (n && typeof n === "object") { if (n.type === Row) out.push(n.key); walk(n.props?.children); } }; walk(tree); return out; };

test("Walkthrough goes directly under Guides in a Steam game's own column", () => {
  const { app, menu } = steamTree(), drawn = [], actions = [];
  const patcher = column.createGameColumnPatcher(h, {
    entries: (game, instance) => column.gameColumnEntries(game, { walkthrough: "Walkthrough" }, { walkthrough: () => actions.push([game.appid, instance]) }),
    drawn: (game, count) => drawn.push([game.appid, count]), missing: stage => drawn.push(["missing", stage]) });
  assert.equal(patcher.ready(), false);
  const out = render(patcher.patch(menu));
  assert.equal(patcher.ready(), true, "found: the navigation-column row steps aside");
  assert.deepEqual(rows(out), ["resume", "controller-settings", "details", "achievements", "guides", "core-game:walkthrough", "notes", "recording", "exit"]);
  assert.deepEqual(drawn, [[2161700, 1]]);
  const find = n => Array.isArray(n) ? n.map(find).find(Boolean) : n && typeof n === "object" ? (n.key === "core-game:walkthrough" ? n : find(n.props?.children)) : undefined;
  const entry = find(out);
  assert.equal(entry.type, Row, "Steam's own row component, so the controller reaches it");
  assert.equal(entry.props.text, "Walkthrough");
  entry.props.onActivate();
  assert.deepEqual(actions, [[2161700, { overlay: true }]], "the action knows the window (overlay or Big Picture)");
  // The same wrapper types on every render (React keeps the column mounted).
  const again = patcher.patch(menu);
  assert.equal(again.props.children.props.children[2].type, patcher.patch(menu).props.children.props.children[2].type);
});

test("a ROM shortcut's Walkthrough sits where Guides would be", () => {
  for (const [achievements, expected] of [[true, ["resume", "controller-settings", "achievements", "core-game:walkthrough", "notes", "recording", "exit"]],
    [false, ["resume", "controller-settings", "core-game:walkthrough", "notes", "recording", "exit"]]]) {
    const { menu } = steamTree({ shortcut: true, achievements });
    const patcher = column.createGameColumnPatcher(h, { entries: game => column.gameColumnEntries(game, { walkthrough: "Walkthrough" }, { walkthrough() {} }) });
    assert.deepEqual(rows(render(patcher.patch(menu))), expected);
  }
  assert.equal(column.isShortcutApp({ appid: 0x80000001 }), true);
  assert.equal(column.isShortcutApp({ appid: 2161700, BIsShortcut: () => false }), false);
});

test("a Steam build whose column differs: nothing added, the navigation-column row stays", () => {
  function Odd(props) { return h("div", null, "no panel here"); }
  const menu = h("nav", null, h("hs", null, [h(function NavList() {}, {}), false, h(Odd, { app: { appid: 5 }, visible: true })]));
  const missing = [];
  const patcher = column.createGameColumnPatcher(h, { entries: game => column.gameColumnEntries(game, { walkthrough: "W" }, { walkthrough() {} }), missing: stage => missing.push(stage) });
  render(patcher.patch(menu));
  assert.deepEqual(missing, ["panel"]);
  assert.equal(patcher.ready(), false);
  assert.equal(column.insertGameEntries([h(Row, { key: "x", onActivate() {} })], [{ id: "w", label: "W", after: ["guides"], action() {} }], h), undefined);
});

test("the registry draws the game column hook and honours an entry's `when`", () => {
  const registry = source("steamMenuRegistry.ts");
  assert.match(registry, /export function setSteamMenuGameColumn\(/);
  assert.match(registry, /if \(!gameColumn\) return menu;\r?\n\s+try \{ return gameColumn\(menu\); \} catch \{ return menu; \}/);
  assert.match(registry, /const entries = all\.filter\(entry => typeof entry\.hide !== "function"\)\.filter\(drawnNow\)/);
  const menu = source("coreSteamMenu.tsx");
  assert.match(menu, /entry\.after\?\{when:\(\)=>!gameColumnReady\(\)\}/, "an anchored entry still waits for the game column");
  assert.match(menu, /syncCoreSteamMenu\(menu,coreSteamMenuEntries\(state,coreUi\),register\)/, "3.4.22 (Z31): no navigation-column Walkthrough");
  assert.match(menu, /stopInGame=installCoreInGame\(locale\);/, "installed with Core's Steam menu entries");
});

test("3.4.19: a ROM gets Achievements (The Collector's opener) above Walkthrough; a Steam game does not", async () => {
  const { gameColumnEntries, collectorAchievementsOpener } = await import("../src/coreGameColumn.ts");
  const rom = { appid: 0x80000001, display_name: "Soulcalibur III" };
  const words = { walkthrough: "Walkthrough", achievements: "Achievements" };
  const acts = { walkthrough: () => {}, achievements: () => {} };
  assert.deepEqual(gameColumnEntries(rom, words, acts).map(e => e.id), ["achievements", "walkthrough"]);
  assert.deepEqual(gameColumnEntries({ appid: 2161700 }, words, acts).map(e => e.id), ["walkthrough"]);
  assert.deepEqual(gameColumnEntries(rom, { walkthrough: "Walkthrough" }, acts).map(e => e.id), ["walkthrough"]);
  assert.equal(collectorAchievementsOpener({}), undefined);
  const calls = [];
  const open = collectorAchievementsOpener({ __eternalCollectorAchievements: { openRomAchievements: id => { calls.push(id); return { ok: true }; } } });
  assert.deepEqual(await open(42), { ok: true });
  assert.deepEqual(calls, [42]);
});
