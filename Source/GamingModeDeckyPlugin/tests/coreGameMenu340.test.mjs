import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.0 (docs/eternal/CORE-UI.md, "Options on a game tile"): Options on a Steam game's tile. TV, 3 December:
// Persona 3 Reload's menu threw "reading 'display_status'" and was closed, and the on-screen check counted the 13 rows of
// Steam's main menu window (a document titled "Menu") as the game's menu, so Core's own menu never came. The fake menu
// below follows Steam's own code (SteamTracking, steamui/ui.js): BuildManageSubmenu reads
// overview.GetPerClientData(this.props.client).display_status for a game, and GetPerClientData treats a client that is not
// "selected" / "local" / "mostavailable" / "0" (undefined included) as a remote client id. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const fakeReact = {
  Fragment: Symbol.for("test.fragment"), Component: class { constructor(props) { this.props = props; } },
  createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
};
const shown = [];
const fakeDfl = {
  Menu: function Menu() {}, MenuItem: function MenuItem() {},
  showContextMenu: (element, target) => { shown.push({ element, target }); return { Hide() { shown.push({ hidden: element }); } }; },
};
const cache = new Map();
const local = { "./decky": "__decky", "./coreNotes": "coreNotes.ts" };
const sandboxWindow = {};
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date,
    Promise, setTimeout, clearTimeout, console: { ...console, info: () => {}, warn: () => {} }, Symbol, Function, Error, TypeError, globalThis: sandboxWindow, window: sandboxWindow,
    document: { querySelectorAll: () => [] } });
  return exports;
}
const menu = load("coreGameMenu.ts");
const notes = load("coreNotes.ts");

// ---- Steam's shapes, as in steamui/ui.js ----
const SHORTCUT = 1073741824;
function overviewClass({ knowsMostAvailable = true } = {}) {
  const named = knowsMostAvailable ? ["selected", "local", "mostavailable", "0"] : ["selected", "local", "0"];
  return class SteamAppOverview {
    constructor(appid, app_type, records) { Object.assign(this, { appid, app_type, display_name: `App ${appid}`, per_client_data: records, remote_per_client_data: [], selected_clientid: "0", most_available_clientid: "0" }); }
    get selected_per_client_data() { return this.per_client_data.find(e => e.clientid == this.selected_clientid) ?? this.most_available_per_client_data; }
    get most_available_per_client_data() { return this.per_client_data.find(e => e.clientid == this.most_available_clientid) ?? this.per_client_data[0]; }
    get local_per_client_data() { return this.per_client_data.find(e => e.clientid == "0"); }
    BIsShortcut() { return this.app_type === SHORTCUT; }
    BIsPerClientDataLocal(e) { return e && (!e.clientid || e.clientid == "0"); }
    GetPerClientData(e) {
      if (!named.includes(e)) return this.remote_per_client_data.filter(t => t.clientid == e)[0];
      if (e === "local" || e === "0") return this.local_per_client_data;
      if (e === "mostavailable") return this.most_available_per_client_data;
      return this.selected_per_client_data;
    }
  };
}
const Overview = overviewClass();
// The menu class (GetTargetApps, BuildManageSubmenu) and the factory that hands it the navigator, as Steam has them.
class SteamGameMenu extends fakeReact.Component {
  GetTargetApps() { return [this.props.overview]; }
  BuildManageSubmenu(apps, client) {
    const app = apps[0], record = app.GetPerClientData(client);
    if (app.app_type === SHORTCUT) return app.BIsPerClientDataLocal(record) ? ["Properties"] : [];
    const rows = record.display_status === 11 ? ["Uninstall"] : [];
    if (!this.props.bInGamepadUI) rows.push("Back up game files");
    return rows;
  }
  render() { return { type: "Menu", props: { label: this.props.overview.display_name, rows: this.BuildManageSubmenu(this.GetTargetApps(), this.props.client) } }; }
}
function LibraryContextMenuFactory(e) { const marker = "().LibraryContextMenu"; return fakeReact.createElement(SteamGameMenu, { navigator: {}, instance: {}, ...e, marker }); }
function steamModule(filter) { const module = { m: LibraryContextMenuFactory }; return filter(module.m) ? module : undefined; }
// Renders the element Core hands showContextMenu the way React would, through Core's boundary: a throw goes to
// componentDidCatch with a component stack, as React reports it.
function mount(element) {
  const boundary = new element.type(element.props);
  try {
    let node = boundary.render();
    while (node && typeof node.type === "function") node = node.type.prototype?.render ? new node.type(node.props).render() : node.type(node.props);
    return node;
  } catch (error) {
    boundary.state = element.type.getDerivedStateFromError(error);
    boundary.componentDidCatch(error, { componentStack: "\n    at AG (library.js:1:2)\n    at kG (library.js:3:4)\n    at GameMenuBoundary (gaming-mode:5:6)" });
    return null;
  }
}

test("A: Core passes Steam's Library props (client, bInGamepadUI, launchSource), so a Steam game's per-client record resolves", () => {
  const game = new Overview(2161700, 1, [{ clientid: "0", display_status: 11, installed: true }]);
  // Without a client (what 3.3.11 to 3.3.15 passed) Steam's menu throws on a game, exactly as on the TV ...
  assert.throws(() => new SteamGameMenu({ overview: game, appid: game.appid }).render(), /reading 'display_status'/);
  // ... and a ROM (a shortcut) does not, which is why ROMs opened.
  const rom = new Overview(2656731421, SHORTCUT, [{ clientid: "0", installed: true }]);
  assert.deepEqual(new SteamGameMenu({ overview: rom }).render().props.rows, []);
  // The element Core builds now.
  const element = menu.gameMenuElement(LibraryContextMenuFactory, game, undefined, "owner window");
  assert.equal(element.props.client, "mostavailable", "what the Library capsule passes");
  assert.equal(element.props.bInGamepadUI, true);
  assert.equal(element.props.launchSource, menu.MENU_LAUNCH_SOURCE);
  assert.equal(element.props.ownerWindow, "owner window");
  const rendered = new SteamGameMenu(LibraryContextMenuFactory(element.props).props).render();
  assert.deepEqual(rendered.props.rows, ["Uninstall"], "game rows render, and no desktop-only row in Gaming Mode");
  // An older Steam build that does not know "mostavailable": Core picks "selected".
  const Older = overviewClass({ knowsMostAvailable: false });
  assert.equal(menu.gameMenuClient(new Older(10, 1, [{ clientid: "0", display_status: 11 }])), "selected");
  // No record under any key: none; an overview without GetPerClientData (older shape): the Library's own key.
  assert.equal(menu.gameMenuClient(new Overview(10, 1, [])), undefined);
  assert.equal(menu.gameMenuClient({ appid: 10 }), "mostavailable");
  assert.equal(menu.isShortcutOverview(rom), true);
  assert.equal(menu.isShortcutOverview(game), false);
});

test("A/B: the fixed path renders Steam's menu for a Steam game; a game with no client record gets Core's menu at once", async () => {
  const game = new Overview(2161700, 1, [{ clientid: "0", display_status: 11, installed: true }]);
  const broken = new Overview(570, 1, []);
  sandboxWindow.appStore = { GetAppOverviewByAppID: id => ({ 2161700: game, 570: broken })[id] };
  sandboxWindow.appDetailsStore = { GetAppData: () => ({ details: {} }) };
  assert.equal(menu.steamGameMenu(steamModule, true), LibraryContextMenuFactory);
  menu.setGameMenuDocuments(() => []);
  notes.clearCoreNotes(); shown.length = 0;
  const timers = [];
  assert.equal(await menu.openGameMenuWhenReady(2161700, {}, (run, ms) => timers.push({ run, ms })), true);
  const tree = mount(shown[0].element);
  assert.equal(tree?.props.label, "App 2161700");
  assert.deepEqual(tree.props.rows, ["Uninstall"]);
  assert.equal(notes.coreNotes().some(n => n.key === "game-menu:render"), false, "no render failure");
  // No per-client record under any key: Steam's menu would throw, so Core's own menu comes straight away.
  shown.length = 0;
  assert.equal(await menu.openGameMenuWhenReady(570, {}, () => {}), false);
  assert.equal(shown.length, 1);
  assert.equal(shown[0].element.type, fakeDfl.Menu, "Core's own menu");
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:skip:570")?.text ?? "", /no-client-record/);
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:open:570")?.text ?? "", /not shown .*; Core's own menu shown instead/);
});

test("B/C: a render failure shows Core's menu at once and names the stack; Steam's main menu's rows are never the game's menu", async () => {
  // Steam's main menu window: a document titled "Menu" that holds 13 rows all the time (the same elements).
  const row = () => ({ getBoundingClientRect: () => ({ width: 200, height: 40 }), closest: () => null });
  let mainMenuRows = Array.from({ length: 13 }, row);
  let bigPictureRows = [];
  const mainMenu = { title: "Menu", querySelectorAll: () => mainMenuRows, activeElement: null };
  const bigPicture = { title: "Steam Big Picture Mode", querySelectorAll: () => bigPictureRows, activeElement: null };
  menu.setGameMenuDocuments(() => [bigPicture, mainMenu]);
  // A menu that still throws (another Steam change): the boundary closes it, Core's own menu follows at once.
  const game = new Overview(2161700, 1, [{ clientid: "0", display_status: 11 }]);
  sandboxWindow.appStore = { GetAppOverviewByAppID: () => game };
  sandboxWindow.appDetailsStore = { GetAppData: () => ({ details: {} }) };
  menu.steamGameMenu(steamModule, true);
  const throwing = SteamGameMenu.prototype.BuildManageSubmenu;
  SteamGameMenu.prototype.BuildManageSubmenu = function () { return undefined.display_status; };
  notes.clearCoreNotes(); shown.length = 0;
  const timers = [];
  await menu.openGameMenuWhenReady(2161700, {}, (run, ms) => timers.push({ run, ms }));
  assert.equal(mount(shown[0].element), null, "Steam's menu failed and was closed");
  SteamGameMenu.prototype.BuildManageSubmenu = throwing;
  assert.ok(shown.some(s => s.hidden), "Steam's open menu hidden");
  const failure = notes.coreNotes().find(n => n.key === "game-menu:render")?.text ?? "";
  assert.match(failure, /reading .display_status./);
  assert.match(failure, /in AG < kG < GameMenuBoundary/, "component names from React's stack");
  assert.match(failure, /; at [^;]*BuildManageSubmenu/, "function names from the error's stack");
  const zero = timers.find(t => t.ms === 0);
  assert.ok(zero, "Core's menu is queued at once, not at the first check");
  zero.run();
  assert.equal(shown.filter(s => s.element?.type === fakeDfl.Menu).length, 1);
  timers.find(t => t.ms === menu.MENU_CHECKS_MS[0]).run();
  timers.find(t => t.ms === menu.MENU_CHECKS_MS[1]).run();
  assert.equal(shown.filter(s => s.element?.type === fakeDfl.Menu).length, 1, "shown once");
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:seen:2161700")?.text ?? "", /Core's own menu shown instead \(Steam's failed to render\)/);

  // No throw, yet nothing new appears (only the 13 rows that were there before): the fallback still comes at 300 ms.
  const quiet = new Overview(620, 1, [{ clientid: "0", display_status: 11 }]);
  sandboxWindow.appStore = { GetAppOverviewByAppID: () => quiet };
  notes.clearCoreNotes(); shown.length = 0; timers.length = 0;
  await menu.openGameMenuWhenReady(620, {}, (run, ms) => timers.push({ run, ms }));
  timers[0].run();
  assert.equal(shown.length, 2, "Core's own menu, although a document titled Menu holds 13 rows");
  assert.equal(shown[1].element.type, fakeDfl.Menu);
  timers[1].run();
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:seen:620")?.text ?? "", /at 300 ms: no menu on screen; Core's own menu shown instead; at 1\.2 s: no menu on screen/);

  // The ROM on the TV: Steam's menu adds 9 rows to Big Picture's document; those count, the main menu's 13 do not.
  const rom = new Overview(2656731421, SHORTCUT, [{ clientid: "0", installed: true }]);
  sandboxWindow.appStore = { GetAppOverviewByAppID: () => rom };
  notes.clearCoreNotes(); shown.length = 0; timers.length = 0;
  await menu.openGameMenuWhenReady(2656731421, {}, (run, ms) => timers.push({ run, ms }));
  bigPictureRows = Array.from({ length: 9 }, row);
  bigPicture.activeElement = { closest: () => bigPictureRows[0] };
  timers[0].run(); timers[1].run();
  assert.equal(shown.length, 1, "no fallback when Steam's menu appeared");
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:seen:2656731421")?.text ?? "", /at 300 ms: 9 row\(s\) in Steam Big Picture Mode \(9\), focus inside/);

  // menusOnScreen without a snapshot counts everything (as before); with one, only rows that are new and add to a count.
  const before = menu.menuRowsBefore([mainMenu]);
  assert.equal(menu.menusOnScreen([mainMenu]).rows, 13);
  assert.equal(menu.menusOnScreen([mainMenu], before).rows, 0);
  mainMenuRows = mainMenuRows.map(row);
  assert.equal(menu.menusOnScreen([mainMenu], before).rows, 0, "re-created rows that add nothing to the count are not a new menu");
});

test("C: describeRenderError keeps the message and names functions and components", () => {
  const error = new Error("Cannot read properties of undefined (reading 'display_status')");
  error.stack = `TypeError: ${error.message}\n    at dBn (https://steamloopback.host/library.js:1:1)\n    at AG.BuildManageSubmenu (https://steamloopback.host/library.js:2:2)\n    at AG.render (x:3:3)`;
  assert.equal(menu.describeRenderError(error, { componentStack: "\n    in AG\n    in kG\n    in GameMenuBoundary" }),
    "Cannot read properties of undefined (reading 'display_status'); at dBn < AG.BuildManageSubmenu < AG.render; in AG < kG < GameMenuBoundary");
  assert.equal(menu.describeRenderError("plain"), "plain");
});
