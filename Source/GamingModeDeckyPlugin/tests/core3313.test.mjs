import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.13 (docs/eternal/CORE-UI.md, "3.3.13"): the TV pass after 3.3.12. The lost controller cursor (the
// Steam menu's wrappers reused, no React-tree walk every 5 s, Quick Access not re-rendered or emptied by the status poll,
// the configurator return), the Quick block gone and Power a section, Quick Access a little wider, Steam's ActiveDot not
// drawn, Friends & Chat found by what it does, Home's tab names on the footer's hint line, full-height panels with the
// footer's hints hidden, the power menu keeping what it does not recognise, a console's own collection page, no focus
// ring, Settings found by its route, Steam's game menu for every Steam game, the compact play bar. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const ELEMENT = Symbol.for("test.element");
class Component { constructor(props) { this.props = props; } }
const Fragment = Symbol.for("test.fragment");
const fakeReact = {
  Fragment, Component,
  createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
    props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
  isValidElement: value => !!value && value.$$el === ELEMENT,
  cloneElement: (element, props) => ({ ...element, key: props?.key ?? element.key, props: { ...element.props, ...(props ?? {}) } }),
};
const fakeDfl = { MenuItem: function MenuItem() {}, MenuSeparator: function MenuSeparator() {} };
const sandboxWindow = {};
const cache = new Map();
const local = { "./steamModules": "steamModules.ts", "./coreLearnedClasses": "coreLearnedClasses.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./decky": "__decky", "@decky/ui": "__ui",
  "./coreNotes": "coreNotes.ts", "./coreMenuEntries": "coreMenuEntries.ts", "./coreLibraryIcons": "coreLibraryIcons.ts", "./coreChromeState": "coreChromeState.ts", "./corePalette": "corePalette.ts", "./core3504": "core3504.ts" };
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl };
  if (file === "__ui") return { findInReactTree: () => null, getReactRoot: () => null };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, queueMicrotask, console: { ...console, info: () => {}, warn: () => {}, debug: () => {} },
    encodeURIComponent, decodeURIComponent, Symbol, Function, Error, TypeError, globalThis: sandboxWindow, window: sandboxWindow, document: { getElementById: () => null }, localStorage: { getItem: () => null } });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const styles = load("coreUiStyles.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";

// ---- 1. The lost controller cursor ----

test("1. the Steam menu's wrappers are made once per Steam component: a re-install changes no element type", () => {
  const code = source("steamMenuRegistry.ts");
  assert.match(code, /const wrappersByOwner = new WeakMap<object, Wrappers>\(\);/);
  assert.match(code, /if \(reuse\) wrapper = reuse\.wrapper;/, "the kept wrapper is reused");
  assert.match(code, /const menus = menusByNative;/, "the menu wrapper is kept across installs");
  assert.match(code, /s\.current = \(\) => owner\.type === wrapper;/, "no walk of Steam's React tree on the 5 s refresh");
  assert.doesNotMatch(code, /s\.current = \(\) => \{ const active = surface\(\)/);
});

test("1. the status poll: an unchanged answer is not delivered, a known status survives two failed reads", async () => {
  const timers = [];
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source("statusPoll.ts"), { compilerOptions }).outputText,
    { exports, AbortController, JSON, setTimeout: (fn) => { timers.push(fn); return timers.length; }, clearTimeout: () => {} });
  let answer = { mode: "Gaming" }, fail = false;
  const seen = [];
  exports.pollStatus(async () => { if (fail) throw new Error("slow"); return { ...answer }; }, value => seen.push(value));
  const settle = () => new Promise(resolve => setImmediate(resolve));
  // Each read schedules its abort deadline first and its next read last: run the last one.
  const next = async () => { const fn = timers.at(-1); timers.length = 0; fn?.(); await settle(); };
  await settle();
  assert.equal(seen.length, 1);
  await next(); await next();
  assert.equal(seen.length, 1, "the same status twice: no re-render");
  fail = true; await next(); await next();
  assert.equal(seen.length, 1, "two failures in a row: Quick Access keeps its sections (and the focus)");
  await next();
  assert.equal(seen.length, 2);
  assert.equal(seen.at(-1), undefined, "the third failure says the agent is gone");
  assert.equal(exports.KEEP_THROUGH_FAILURES, 2);
});

test("1. back from Steam's controller configurator: the configurator focus is released and Big Picture focused", () => {
  const ret = load("coreConfiguratorReturn.ts");
  assert.equal(ret.configuratorReturned("/app/2147483649/controllerconfigurator/main", "/library/app/2147483649", false), true);
  assert.equal(ret.configuratorReturned("/app/1/controllerconfigurator/main", "/app/1/controllerconfigurator/edit", false), false, "still inside");
  assert.equal(ret.configuratorReturned("/app/1/controllerconfigurator/main", "/library/home", true), false, "a running game's overlay is Steam's");
  assert.equal(ret.configuratorReturned("/library/home", "/library/app/1", false), false);
  const calls = [];
  const host = { SteamClient: { Input: { ForceConfiguratorFocus: value => calls.push(["force", value]) } },
    SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: { focus: () => calls.push(["focus"]) }, m_history: { location: { pathname: "/library/home" } } } } },
    FocusNavController: { m_navigationSource: { m_currentValue: { eActivationSourceType: 2, nActiveGamepadIndex: -1, nLastActiveGamepadIndex: 0 }, Set: value => calls.push(["source", value.nLastActiveGamepadIndex]) } } };
  assert.equal(JSON.stringify(plain(ret.finishConfiguratorReturn(host))), JSON.stringify(["configurator focus released", "Big Picture focused", "navigation source set again"]));
  assert.deepEqual(calls, [["force", false], ["focus"], ["source", 0]]);
  assert.equal(ret.mainPath(host), "/library/home");
  assert.match(source("index.tsx"), /installConfiguratorReturn\(window, line => coreNote\("configurator-return", line\)\)/);
});

test("1. Core's notes reach the snapshot, once per change", () => {
  const notes = load("coreNotes.ts");
  notes.clearCoreNotes();
  assert.equal(notes.coreNote("k", "one", () => new Date(0)), true);
  assert.equal(notes.coreNote("k", "one"), false, "the same text is not noted again");
  assert.equal(notes.coreNote("k", "two"), true);
  assert.equal(JSON.stringify(notes.coreNotes().map(note => note.text)), JSON.stringify(["one", "two"]));
  assert.match(source("index.tsx"), /notes: coreNotes\(\),/);
  assert.match(source("index.tsx"), /steamMenuItems: \(window as any\)\[STEAM_MENU_ITEMS_KEY\],/);
});

// ---- 2. Quick Access > Core ----

test("2. no Quick block; Power (Sleep, Restart, Shut down, Steam updates) is a section after Display & performance", () => {
  const center = source("ControlCenter.tsx");
  assert.doesNotMatch(center, /QuickRow|className="ph-quick-label"|text\.alwaysOpen/);
  const at = text => { const index = center.indexOf(text); assert.ok(index > 0, text); return index; };
  const order = [at('group("group/display"'), at('group("group/power", text.power, <TbPower />'), at('group("group/controller"')];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // 3.4.3: the Power body (bodies.power) is PowerActions and the Steam update card; the Quick panel shows PowerActions too.
  const body = center.slice(center.indexOf("power: view"), center.indexOf("controller: <>"));
  for (const piece of ["<PowerActions", "{steamUpdates}"]) assert.ok(body.includes(piece), piece);
  const actions = center.slice(center.indexOf("function PowerActions"), center.indexOf("function QuickPanel"));
  // 3.4.8: Sleep goes through sleepAction (Core's sleep sequence, then Steam's SuspendPC; Steam's plain sleep with Core UI off).
  for (const piece of ["onClick={sleepAction}", 'powerAction("RestartPC")', 'powerAction("ShutdownPC")']) assert.ok(actions.includes(piece), piece);
  const sleepAction = center.slice(center.indexOf("const sleepAction"), center.indexOf("function PowerActions"));
  for (const piece of ['powerAction("SuspendPC")', "coreUiSetting.get()", "triggerCoreSleep(bigPictureDoc()"]) assert.ok(sleepAction.includes(piece), piece);
  // The Quick rows' controls are the same elements the sections show.
  const qs = source("quickSettings/index.tsx");
  assert.match(qs, /\{outputControl\}/); assert.match(qs, /\{resolutionControl\}/); assert.match(qs, /\{hdrControl\}/);
  assert.match(center, /overflow-wrap:anywhere/, "a long snapshot path wraps instead of running under the rail");
  assert.ok(load("controlCenterState.ts").CORE_GROUPS.includes("group/power"));
});

test("2. Quick Access is 32 px wider: the placeholder grows to the left, or nothing changes", () => {
  const rail = load("coreQamRail.ts");
  assert.equal(rail.CORE_QAM_EXTRA_PX, 32);
  const edits = () => { const saved = new Map(); return { saved, set(el, prop, value) { el.style[prop] = value; saved.set(el, true); }, has: el => saved.has(el), restore(el) { el.style = {}; saved.delete(el); } }; };
  // Right-anchored (Steam's placeholder at the screen's right edge): wider is enough.
  const right = { style: {}, getBoundingClientRect() { const w = parseFloat(this.style.width) || 348; return { left: 1348 - w, right: 1348, width: w }; } };
  assert.equal(rail.widenQamPlaceholder(right, edits()), "widened");
  assert.equal(right.style.width, "380px");
  // Left-anchored: moved left by the same amount.
  const left = { style: {}, getBoundingClientRect() { const w = parseFloat(this.style.width) || 348, l = 1000 + (parseFloat(this.style["margin-left"]) || 0); return { left: l, right: l + w, width: w }; } };
  assert.equal(rail.widenQamPlaceholder(left, edits()), "widened");
  assert.equal(left.style["margin-left"], "-32px");
  // A placeholder that does not move: Steam's width stays.
  const stuck = { style: {}, getBoundingClientRect: () => ({ left: 1000, right: 1348, width: 348 }) };
  const e = edits();
  assert.equal(rail.widenQamPlaceholder(stuck, e), "refused");
  assert.equal(e.has(stuck), false);
});

test("2. switches are crimson when on through either map's On class, never Steam's blue", () => {
  const css = part(styles.buildCoreUiCssSource({ gamepaddialog: { Field: "_F", FieldLabel: "_FL", ToggleRail: "_GR", Toggle: "_GT", On: "_GOn" }, toggle: { ToggleRail: "_TR", Toggle: "_TT", On: "_TOn" } }, {}).css, "toggles");
  assert.match(css, /_TT\._TT:not\(#core-ui-boost\)\._TOn\._TOn:not\(#core-ui-boost\) \._TR\._TR:not\(#core-ui-boost\)[^{]*\{background-color:#E0314A/);
  assert.match(css, /_GT\._GT:not\(#core-ui-boost\)\._GOn\._GOn:not\(#core-ui-boost\) \._GR\._GR:not\(#core-ui-boost\)[^{]*\{background-color:#E0314A/);
  assert.doesNotMatch(css, /#1a9fff|76, ?180, ?255/i);
});

// ---- 3. The Steam menu's line ----

test("3. Steam's ActiveDot (the stretched crimson line) is not drawn; the focused row keeps its bar", () => {
  const css = styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_MIc", ItemLabel: "_ML", ActiveDot: "_AD", Active: "_MA", mainMenuCloseDurationMS: "1" } }, {}).css;
  assert.match(part(css, "menu-active"), /_AD\._AD:not\(#core-ui-boost\)\{display:none !important/);
  assert.match(part(css, "menu-focus"), /background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
});

// ---- 4. Friends & Chat ----

test("4. Friends & Chat is found by its route, its action, its own component or Steam's label; one match only", () => {
  const entries = load("coreMenuEntries.ts");
  const Item = function MenuItem() {};
  const row = (key, props = {}, type = Item) => ({ key, type, props: { label: key, onFocus() {}, ...props } });
  const items = [row("home", { route: "/library/home" }), row("library", { route: "/library" }), row("store", { route: "/steamweb" }), row("media", { route: "/media" })];
  assert.equal(entries.friendsMenuReason(row("x", { route: "/chat" }), items), "route");
  const opener = row("y", { onActivate: function open() { return window.SteamUIStore.ShowFriendsList(); } });
  assert.equal(entries.friendsMenuReason(opener, items), "action", "no route: told by what it does");
  function FriendsMenuEntry() { return "#MainMenu_Friends" + FriendStore.unread; }
  const own = { key: "z", type: FriendsMenuEntry, props: {} };
  assert.equal(entries.friendsMenuReason(own, [...items, own]), "component", "its own wrapper component, no label prop");
  assert.equal(entries.friendsMenuReason(own, undefined), undefined, "a component is judged only beside the items it differs from");
  assert.equal(entries.friendsMenuReason(row("q", { label: "Friends & Chat" }), items, new Set(["friends & chat"])), "label");
  assert.equal(entries.friendsMenuReason(row("necro-menu:discord", { route: "/discord" }), items), undefined, "a plugin's entry stays");
  for (const item of items) assert.equal(entries.friendsMenuReason(item, items, new Set(["friends & chat"])), undefined, item.key);
  // Steam's own localized label when the client has the token.
  const labels = entries.friendsLabels({ LocalizationManager: { LocalizeString: token => token === "#MainMenu_Friends" ? "Freunde & Chat" : token } });
  assert.ok(labels.has("freunde & chat") && labels.has("friends & chat"));
  // The registry ignores a hider that matches more than one item.
  const registry = load("steamMenuRegistry.ts");
  const hider = { id: "h", hide: (item) => item.key !== "home" };
  assert.equal(registry.hiddenMenuItems(items, [hider]).size, 0, "a wrong match never empties the menu");
  const friends = row("friends-entry", { onActivate: () => "OpenFriendsList" });
  const all = [...items, friends];
  const found = registry.hiddenMenuItems(all, [{ id: "core-hide-friends", hide: entries.isFriendsMenuItem }]);
  assert.equal(found.size, 1); assert.ok(found.has(friends));
});

test("4. both registry copies: Core's draws without Friends & Chat; Assemble 1.0.5 needs the route-free test too", () => {
  const code = source("steamMenuRegistry.ts");
  assert.match(code, /const hidable = \(item: any\) => !!item && typeof item === "object" && !!item\.props && !ownedItem\(item\);/, "a hider sees items without a route");
  assert.match(code, /entry\.hide!\(item, items\)/, "the list goes with the item (the component test)");
  assert.match(code, /const IMPLEMENTATION = 6;/, "the contract Assemble 1.0.5 defers to (numeric, 5 or later)");
});

// ---- 5. Home's tab names on the footer's hint line ----

test("5. Home's cut is measured from the footer's geometry (the TV: tab names 31 px too high)", () => {
  const chrome = load("coreChromeState.ts");
  // 3.3.12 on the TV: footer 717.25..758.25 (hint labels centred at 738), tab row 678..736 (names centred at 707).
  assert.equal(chrome.homeCutFor(50, { top: 717.25, height: 41 }, { top: 678, height: 58 }), 19);
  assert.equal(chrome.homeCutFor(19, { top: 717.25, height: 41 }, { top: 708.75, height: 58 }), undefined, "aligned: nothing written");
  assert.equal(chrome.homeCutFor(50, { top: 717, height: 0 }, { top: 678, height: 58 }), undefined, "no footer: left alone");
  assert.equal(chrome.homeCutFor(10, { top: 0, height: 41 }, { top: 700, height: 58 }), 160, "clamped");
  const pages = load("coreHomePages.ts");
  assert.equal(pages.HOME_CUT_CSS, "var(--core-home-cut, 50px)");
  assert.match(source("coreHomeScreen.tsx"), /\.core-screen\{position:relative;width:100%;height:calc\(100vh - \$\{HOME_CUT_CSS\}\)/);
  assert.match(source("coreUi.ts"), /alignHomeTabs\(doc, dom\);/);
  assert.equal(chrome.CORE_HOME_CUT_VAR, "--core-home-cut");
});

// ---- 6. Full height, footer hints hidden while a panel is open ----

test("6. the panels reach the bottom edge; the footer's hints hide while the Steam menu or Quick Access is open", () => {
  const css = part(styles.buildCoreUiCssSource({ footer: { BasicFooter: "_FtB", Opaque: "_FtO" }, quickaccess: { Menu: "_QM", Tab: "_QT", ViewPlaceholder: "_QVP", Tabs: "_QTs" },
    mainmenu: { Menu: "_MM", Item: "_MI", ViewPlaceholder: "_MVP" } }, {}).css, "panels-full-height");
  assert.match(css, /\{top:0 !important;bottom:0 !important;max-height:none !important\}/);
  // 3.3.14: the hints only (the footer's children), never the footer band (core3314.test.mjs).
  assert.match(css, /html\[data-core-ui\]\[data-core-full-panels\]\[data-core-side-open\] \._FtB\._FtB:not\(#core-ui-boost\) > :not\(canvas\)\{opacity:0 !important;pointer-events:none !important/);
  const chrome = load("coreChromeState.ts");
  assert.equal(chrome.CORE_SIDE_OPEN_ATTRIBUTE, styles.CORE_SIDE_OPEN_ATTRIBUTE);
  assert.deepEqual([1, 2, 0, undefined, "x"].map(chrome.sideMenuName), ["menu", "qam", "", "", ""]);
  assert.match(source("coreUi.ts"), /const sideTimer = deps\.every\.start\(watchSideMenu, 150\);/);
  assert.match(source("coreUi.ts"), /if \(now === sideOpen\) return;/, "nothing written while nothing changes");
});

// ---- 7. The power menu ----

test("7. only positively identified items go; Suspend is found by its handler and renamed Sleep; the tokens are noted", () => {
  const power = load("powerMenuPatch.ts");
  const lines = [];
  power.setPowerMenuNotes((key, line) => lines.push(line));
  const item = (token, extra = {}) => fakeReact.createElement("PowerItem", { strDisplayNameLocToken: token, onSelected: () => token, ...extra });
  const suspend = fakeReact.createElement("PowerItem", { onSelected: function () { return SteamClient.System.SuspendPC(); } });
  const list = [suspend, item("#Quit_Restart"), item("#Quit_Shutdown"), item("#Quit_RestartSteam"), item("#Quit_ExitBigPicture"), item("#Something_New"),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-gaming", onSelected: () => "gaming", children: "Switch to Gaming Mode" }),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-desktop", onSelected: () => "desktop", children: "Switch to Desktop Mode" })];
  const out = power.trimPowerItems(list, "Sleep", fakeDfl.MenuItem, () => fakeReact.createElement("Separator", { key: "s" }));
  const label = entry => Array.isArray(entry.props.children) ? entry.props.children[1].props.children : entry.props.children;
  const names = out.map(entry => label(entry) ?? entry.props.strDisplayNameLocToken ?? entry.type);
  // 3.3.15: an allow-list (Vonn's decision): #Something_New goes too.
  assert.equal(JSON.stringify(names.slice(0, 3)), JSON.stringify(["Sleep", "#Quit_Restart", "#Quit_Shutdown"]));
  assert.equal(names[3], "Separator"); assert.equal(names[4], "Switch to Desktop Mode");
  assert.equal(out[0].props.onSelected.toString().includes("SuspendPC"), true, "Steam's own action");
  assert.equal(power.powerNodeKind(suspend), "sleep");
  assert.match(lines[0], /^\[Core\] power menu tokens: .*#Quit_Restart=restart.*#Quit_RestartSteam=steam.*#Something_New=left out/);
});

test("7b (3.3.15, K6). the rows say Sleep, Restart and Turn off (Core's words, not Restart System / Turn Off System)", () => {
  const power = load("powerMenuPatch.ts");
  const item = (token) => fakeReact.createElement("PowerItem", { strDisplayNameLocToken: token, onSelected: () => token });
  const suspend = fakeReact.createElement("PowerItem", { onSelected: function () { return SteamClient.System.SuspendPC(); } });
  const out = power.trimPowerItems([suspend, item("#Quit_Restart"), item("#Quit_Shutdown")], { sleep: "Sleep", restart: "Restart", shutdown: "Turn off" }, fakeDfl.MenuItem);
  const label = entry => Array.isArray(entry.props.children) ? entry.props.children[1].props.children : entry.props.children;
  assert.equal(JSON.stringify(out.slice(0, 3).map(label)), JSON.stringify(["Sleep", "Restart", "Turn off"]));
  assert.equal(out[2].props.onSelected(), "#Quit_Shutdown", "Steam's own action");
  assert.match(source("index.tsx"), /restart: coreQamCopy\(currentLocale\)\.restart, shutdown: coreQamCopy\(currentLocale\)\.turnOff/);
  assert.equal(load("coreQamLocale.ts").coreQamCopy("en").turnOff, "Turn off");
});

// ---- 8. A console's own page ----

test("8. a console opens Core's collection page while TabMaster replaces the Library's tabs, else Steam's", () => {
  const consoles = load("coreConsoles.ts");
  assert.equal(consoles.tabMasterLoaded({ plugins: [{ name: "TabMaster" }, "Awesome Mix"] }), true);
  assert.equal(consoles.tabMasterLoaded({ plugins: ["Tab Master"] }), true);
  assert.equal(consoles.tabMasterLoaded({ plugins: ["romm-dock"] }), false);
  assert.deepEqual(plain(consoles.collectionDestination("uc-3datvTCtmA9n", true)), { route: "/core/collection/uc-3datvTCtmA9n", via: "core" });
  assert.deepEqual(plain(consoles.collectionDestination("uc-3datvTCtmA9n", false)), { route: "/library/collection/uc-3datvTCtmA9n", via: "steam" });
  assert.equal(consoles.collectionDestination("", true), undefined);
  const store = { userCollections: [{ id: "uc-1", displayName: "RomM: PlayStation 2", allApps: [{ appid: 7, display_name: "B", rt_last_time_played: 5 }, { appid: 8, display_name: "A", rt_last_time_played: 9 }, { appid: 7 }] }] };
  const page = consoles.collectionGames(store, "uc-1");
  assert.equal(page.games.map(game => game.appid).join(","), "8,7", "most recently played first, once each");
  assert.equal(consoles.collectionGames(store, "nope"), undefined);
  assert.equal(consoles.CORE_COLLECTION_ROUTE, "/core/collection/:id");
  assert.match(source("index.tsx"), /routerHook\?\.addRoute\?\.\(CORE_COLLECTION_ROUTE, \(props: any\) => withCoreRecovery\("Collection", <CoreCollectionPage \{\.\.\.props\} \/>, \(\) => currentLocale\), \{ exact: true \}\);/);
  assert.match(source("coreCollectionPage.tsx"), /noFocusRing=\{true\}/);
});

// ---- 10. No focus ring ----

test("10. focus is a lift with no ring, everywhere Core UI is on", () => {
  const css = part(styles.buildCoreUiCssSource({ footer: { BasicFooter: "_F", Opaque: "_O" }, focusring: { FocusRing: "_FR" } }, {}).css, "focus-no-ring");
  assert.match(css, /^\/\* focus-no-ring \*\/html\[data-core-ui\] :is\(\.gpfocus,:focus-visible\)\{outline:none !important;outline-offset:0 !important\}/);
  assert.match(css, /::after\{outline:none !important;border-radius:inherit !important\}/, "a ring Steam still draws follows the element's radius");
  assert.match(css, /\.core-tile,\.core-ctile/);
  assert.match(css, /_FR\._FR:not\(#core-ui-boost\)\{display:none !important\}/, "Steam's focus-ring element, where this client has one");
  assert.equal(styles.buildCoreUiCssSource({}).css, "", "alone it never makes a stylesheet");
});

// ---- 12. Settings ----

test("12. Settings: the guard reads beta pickers by their options, searches by the route, and the snapshot records the page", () => {
  const guard = load("coreSteamSettingsGuard.ts");
  assert.equal(guard.betaOptions({ rgOptions: [{ data: "", label: "None" }, { data: "publicbeta", label: "Steam Beta Update" }] }), true);
  assert.equal(guard.betaOptions({ rgOptions: [{ data: "steamdeck_publicbeta" }, { data: "" }] }), true);
  assert.equal(guard.betaOptions({ rgOptions: [{ data: 1 }, { data: 2 }] }), false);
  assert.equal(guard.betaOptions({ rgOptions: [{ data: "english" }, { data: "german" }] }), false, "a language picker stays");
  const chrome = load("coreChromeState.ts");
  assert.equal(chrome.routeHead("/routes/settings/system"), "settings");
  assert.equal(chrome.routeHead("/library/home"), "library");
  assert.equal(chrome.routeHead(""), "");
  const snapshot = source("coreUiSnapshot.ts");
  assert.match(snapshot, /\{ id: "settings", targets: \["settingsPage", "settingsRoute"\], labels: true \}/);
  assert.match(snapshot, /\["ol", "outlineStyle", \["none"\]\]/, "the snapshot records outlines and box shadows (item 10)");
  const css = part(styles.buildCoreUiCssSource({ footer: { BasicFooter: "_F", Opaque: "_O" } }, {}).css, "settings-route");
  assert.match(css, /html\[data-core-ui\] :where\(\[data-core-route="settings"\] \.DialogContent\)/);
});

// ---- 14. Steam's game menu for every Steam game ----

test("14. Steam's game menu opens for a Steam game, a shortcut and a Call of Duty HQ game; notes, never refusals", () => {
  const menu = load("coreGameMenu.ts");
  const client = { clientid: "0", display_status: 11 };
  // A normal Steam game: per-client records Steam fills itself (here behind getters, display_status unset).
  const steamGame = { appid: 620, get per_client_data() { return [{ clientid: "0" }]; }, get selected_per_client_data() { return { clientid: "0" }; }, local_per_client_data: { clientid: "0" } };
  const shortcut = { appid: 3000000001, app_type: 1073741824, per_client_data: [client], selected_per_client_data: client, local_per_client_data: client, display_status: 11 };
  // Call of Duty: Modern Warfare III inside Call of Duty HQ (1938090): its own app id, no per-client data of its own.
  const hqChild = { appid: 2519060, per_client_data: [], selected_per_client_data: undefined, local_per_client_data: undefined };
  for (const overview of [steamGame, shortcut, hqChild]) assert.equal(menu.gameMenuReady(overview), "", String(overview.appid));
  assert.equal(JSON.stringify(menu.gameMenuNotes(hqChild)), JSON.stringify(["no-client-data", "no-selected-per-client-data", "no-local-per-client-data"]));
  assert.equal(menu.gameMenuReady(undefined), "no-overview");
  const store = { GetAppOverviewByAppID: id => (id === 620 ? steamGame : undefined), GetAppOverviewByGameID: id => (id === "2519060" ? hqChild : undefined) };
  assert.equal(menu.steamOverview(620, store), steamGame);
  assert.equal(menu.steamOverview(2519060, store), hqChild, "by game id when the app id lookup finds nothing");
  function SteamMenu() {}
  const Boundary = menu.gameMenuBoundary(() => {});
  const element = menu.gameMenuElement(SteamMenu, hqChild, Boundary);
  assert.equal(element.type, Boundary, "always inside Core's guard");
  assert.match(source("coreGameMenu.ts"), /note\(`skip:\$\{Number\(appid\)\}`/, "a refusal is in the snapshot's notes");
});

// ---- 16. The play bar ----

test("16. the play bar: compact Play, a quiet stats line, the icons at the far right; the rule is published for The Collector", () => {
  const css = part(styles.buildCoreUiCssSource({ appdetails: { AppDetailsContainer: "_AC", PlaySection: "_PS", ActionRow: "_AR", AppButtons: "_AB", ActionButtonAndStatusPanel: "_P" },
    playsection: { StatusAndStats: "_SS", CloudStatusLabel: "_CL" }, actionbutton: { PlayButtonContainer: "_PBC", PlayButton: "_PB" } }, {}).css, "game-actions");
  // 3.4.19 (W19): one locked Play (126 x 42, 12 px each side), see core3419parity.test.mjs.
  assert.match(css, /min-width:126px !important;width:auto !important;max-width:126px !important;padding-left:12px !important;padding-right:12px !important;flex:0 0 auto/);
  // 3.3.14: Steam's own typography in the stats, Core's colours only (core3314.test.mjs).
  assert.match(css, /_SS\._SS:not\(#core-ui-boost\)\{display:flex !important;align-items:center !important;gap:24px !important;[^}]*color:#D6DCE4 !important\}/);
  assert.match(css, /_AB\._AB:not\(#core-ui-boost\)[^{]*\{margin-left:auto !important;flex:0 0 auto !important;display:flex !important;gap:8px !important;justify-content:flex-end/);
  // 3.3.14: the star leads the icon group in the tree (placeInRow), not by CSS order (core3314.test.mjs).
  assert.doesNotMatch(css, /\.core-favorite-btn\.core-favorite-btn\{order:-1 !important\}/, "the star leads the icon group by the tree");
  assert.doesNotMatch(css, /24vw/);
  const view = load("coreGameView.ts");
  const L = view.CORE_PLAYBAR_LAYOUT, P = styles.CORE_PLAYBAR;
  assert.deepEqual([L.play.minWidthPx, L.play.maxWidthPx, L.play.paddingXPx, L.play.heightPx, L.stats.gapPx, L.stats.fontPx, L.icons.sizePx, L.icons.glyphPx, L.icons.gapPx, L.gapPx],
    [P.playMinPx, P.playMaxPx, P.playPadPx, P.heightPx, P.statsGapPx, P.statsFontPx, P.iconPx, P.glyphPx, P.iconGapPx, P.barGapPx], "Steam's bar and The Collector's follow one rule");
  // 3.4.19 (W19): the same three icons on both pages; no cloud (cloud sync lives in Your Stuff and Properties).
  assert.equal(L.icons.order.join(","), "favorite,controller,settings");
  assert.match(source("coreGamePage.tsx"), /playbar: CORE_PLAYBAR_LAYOUT, playBar: CORE_PLAY_BAR,/);
  assert.equal(JSON.stringify(view.CORE_PLAY_BAR), JSON.stringify({ playMinWidth: 126, playMaxWidth: 126, playHeight: 42, statSeparator: "\u00B7", iconsAtEnd: true }), "the names The Collector win.38 reads");
  // 3.3.14: no "·" inside Steam's stat blocks (Steam's label over value); The Collector's own one-line stats keep the
  // separator it reads from CORE_PLAY_BAR.
  assert.doesNotMatch(css, /_SS\._SS:not\(#core-ui-boost\) > \* \+ \*::before/, "Steam's stat blocks as Steam draws them");
});

// ---- 19. Plugin icons in the Steam menu ----

test("19. every Steam menu icon, Steam's or a plugin's, renders in Steam's 24 px box", () => {
  const css = part(styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_MIc", ItemLabel: "_ML", mainMenuCloseDurationMS: "1" } }, {}).css, "menu-rows");
  assert.match(css, /_MIc\._MIc:not\(#core-ui-boost\) > :is\(span,div\)\{width:24px !important;height:24px !important;min-width:24px !important;min-height:24px !important;max-width:24px !important;max-height:24px !important;display:flex/);
  assert.match(css, /_MIc\._MIc:not\(#core-ui-boost\) > :is\(span,div\) :is\(svg,img\)\{width:100% !important;height:100% !important;object-fit:contain/);
});

// ---- 20. A tabbed page Forge wrapped first ----

test("20. a Steam tabbed page Forge wrapped before Core is still found by its own source", () => {
  const view = load("coreGameView.ts");
  function SteamTabs(props) { return [props.activeTab, "TabRowTabs"]; }
  function ForgeTabs(props) { return SteamTabs(props); }
  ForgeTabs[Symbol.for("forge.tabbedPage.original")] = SteamTabs;
  function CoreOverForge(props) { return ForgeTabs(props); }
  CoreOverForge[Symbol.for("core.gameView.original")] = ForgeTabs;
  assert.equal(view.innermost(ForgeTabs), SteamTabs);
  assert.equal(view.innermost(CoreOverForge), SteamTabs, "both markers, in turn");
  assert.equal(view.innermost(SteamTabs), SteamTabs);
  const src = view.sourceOf(view.innermost(ForgeTabs));
  assert.ok(src.includes("TabRowTabs") && src.includes("activeTab"));
  // 3.3.15: the same, through drawFunction (a memo's type or a forwardRef's render).
  assert.match(source("coreGamePage.tsx"), /const src = sourceOf\(innermost\(drawFunction\(memo\)\)\);/);
});

// ---- 21 and 22. In a game: Quick Access and the Steam menu in the overlay ----

test("21. a panel wrapper spanning the overlay is left as Steam draws it; Big Picture's popups are not wide", () => {
  assert.equal(styles.isWideWrapper(1348, 1348), true, "the overlay's full-screen wrapper");
  assert.equal(styles.isWideWrapper(855, 1348), false, "Quick Access's own popup window");
  assert.equal(styles.isWideWrapper(240, 1348), false, "the Steam menu's own popup window");
  const css = styles.buildCoreUiCssSource({ quickaccess: { Menu: "_QM", Tab: "_QT", Tabs: "_QTs", TabGroupPanel: "_QG", Title: "_QTi", AllTabContents: "_QA", QuickAccessMenu: "_QQ" },
    mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_MIc", ItemLabel: "_ML", Container: "_MC", mainMenuCloseDurationMS: "1" } }, {}).css;
  assert.match(part(css, "qam-panel"), /_QM\._QM:not\(#core-ui-boost\):not\(\[data-core-wide\]\)\{background-color:#000000/);
  assert.match(part(css, "qam-rail-right"), /_QM\._QM:not\(#core-ui-boost\):not\(\[data-core-wide\]\)\{display:flex !important;flex-direction:row-reverse/);
  // 3.3.14: and never in Big Picture's main window (core3314.test.mjs, item 10).
  assert.match(part(css, "menu-panel"), /_MC\._MC:not\(#core-ui-boost\):not\(\[data-core-wide\]\):not\(\[data-core-main-window\] \*\):has\(\._MM\._MM:not\(#core-ui-boost\):is\(\.gpfocuswithin\)\)\{background-color:#000000/);
  assert.match(source("coreUi.ts"), /markWide\(doc, dom, screenWidth\);/);
});

test("22. in a game the Steam menu's icon column keeps Steam's geometry; edges gunmetal; no stretched dot", () => {
  const css = styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_MIc", ItemLabel: "_ML", ActiveDot: "_AD", NavigationColumn: "_NC", AppColumn: "_APC", mainMenuCloseDurationMS: "1" } }, {}).css;
  const ingame = part(css, "ingame-menu");
  // 3.3.15 (I2, second pass, TV 001527/001544/001553): no geometry of Core's in the icon column at all; Core's row
  // rules (menu-rows) stop at the navigation column.
  assert.doesNotMatch(ingame, /_NC\._NC:not\(#core-ui-boost\) \._MI\._MI:not\(#core-ui-boost\)[^{]*\{[^}]*(padding|justify-content|margin|transform)/);
  const rowsCss = part(css, "menu-rows");
  assert.match(rowsCss, /\._MI\._MI:not\(#core-ui-boost\):not\(:is\(\._NC\._NC:not\(#core-ui-boost\)\) \*\)\{display:flex !important/, "the inset stops at the icon column");
  assert.match(rowsCss, /\._MIc\._MIc:not\(#core-ui-boost\):not\(:is\(\._NC\._NC:not\(#core-ui-boost\)\) \*\)\{flex:0 0 32px/);
  assert.match(ingame, /_APC\._APC:not\(#core-ui-boost\)\{position:relative !important;z-index:\d+ !important;overflow:hidden/, "the game's column clips a focused row");
  assert.match(ingame, /border-color:#1A1D21 !important;outline-color:#1A1D21/);
  assert.match(part(css, "menu-active"), /display:none/);
});

// ---- 23. Steam's pages without a rule of their own ----

test("23. Steam's game-menu pages and Settings get the base look; plugin pages never; the snapshot records them", () => {
  const chrome = load("coreChromeState.ts");
  for (const path of ["/routes/library/app/2161700/achievements", "/library/app/2161700/guides", "/app/2161700/controllerconfigurator/main", "/routes/settings/system", "/routes/achievements/2161700", "/routes/notes"])
    assert.equal(chrome.needsFallback(path), true, path);
  for (const path of ["/routes/library/home", "/library/app/2161700", "/library/app/2161700/tab/details", "/routes/library/collection/uc-1", "/awesome-mix/youtube-music-big-picture", "/discord", "/core/collection/uc-1", "/routes/downloads"])
    assert.equal(chrome.needsFallback(path), false, path);
  assert.equal(chrome.routeName("/routes/library/app/2161700/achievements"), "/library/app/<id>/achievements");
  const css = part(styles.buildCoreUiCssSource({ footer: { BasicFooter: "_F", Opaque: "_O" } }, {}).css, "fallback-pages");
  assert.match(css, /html\[data-core-ui\] \[data-core-fallback-layer\]\{background-color:#000000 !important;background-image:none !important/);
  assert.match(css, /:where\(\[data-core-fallback\] \.DialogInput\)/);
  assert.doesNotMatch(css, /#1a9fff/i);
  assert.match(source("coreUiSnapshot.ts"), /\{ id: "unrecognised-page", targets: \["fallbackPage"\], labels: true \}/);
  assert.match(source("coreUi.ts"), /clearOpaqueLayers\(page, view, \{ share: 0\.08, limit: 400, depth: 9, attribute: FALLBACK_LAYER_ATTRIBUTE \}\)/);
  // The layer finder with its own attribute: a large blue panel is marked, a button never.
  const dom = load("coreUiDom.ts");
  const element = (rect, bg, extra = {}) => ({ tagName: "DIV", attributes: new Map(), children: [], rect, bg, getAttribute(name) { return this.attributes.get(name) ?? null; },
    hasAttribute(name) { return this.attributes.has(name); }, setAttribute(name, value) { this.attributes.set(name, value); }, getBoundingClientRect() { return this.rect; }, className: "", ...extra });
  const panel = element({ width: 1200, height: 600 }, "rgb(64, 120, 200)");
  const button = element({ width: 1200, height: 600 }, "rgb(64, 120, 200)", { tagName: "BUTTON" });
  const host = element({ width: 1348, height: 758 }, "rgb(0, 0, 0)", { children: [panel, button] });
  const view = { getComputedStyle: el => ({ backgroundColor: el.bg, backgroundImage: "none" }) };
  assert.equal(dom.clearOpaqueLayers(host, view, { share: 0.08, attribute: "data-core-fallback-layer" }), 1);
  assert.equal(panel.getAttribute("data-core-fallback-layer"), "1");
  assert.equal(button.getAttribute("data-core-fallback-layer"), null);
});

// ---- 13. Steam's client channel in Quick Access ----

test("13. Steam's channel beside the update card: Stable recommended, a beta not without evidence, switching through Core's gate", () => {
  const card = load("SteamChannelCard.tsx");
  assert.equal(card.steamChannelLanguages.length, 12);
  for (const language of card.steamChannelLanguages) for (const key of Object.keys(card.steamChannelCopy("en"))) assert.ok(card.steamChannelCopy(language)[key], `${language}.${key}`);
  assert.equal(card.channelOptionLine({ id: "stable", current: true, recommended: true }, "en"), "Stable · Current · Recommended");
  assert.equal(card.channelOptionLine({ id: "beta", current: false, recommended: false }, "en"), "Beta · Not recommended: Core has not checked this beta with your plugins");
  assert.equal(card.channelAnswer({ ok: false, confirm: "not-recommended" }, "en").confirm, true);
  assert.equal(card.channelAnswer({ ok: false, confirm: "not-recommended-again" }, "en").message, "Last confirmation: press once more to switch.");
  assert.match(card.channelAnswer({ ok: true }, "en").message, /^Switching: Core saves a copy/);
  assert.equal(card.channelAnswer({ ok: false, busy: true }, "en").message, "A Steam job is already running.");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def core_steam_channel\(self\):/);
  assert.match(main, /if target not in \("stable", "beta"\)/, "only the two channels reach the agent");
  assert.equal(main, readFileSync(new URL("../../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py", import.meta.url), "utf8"), "main.py mirrored");
  assert.match(source("SteamChannelCard.tsx"), /call<\[string, number\], any>\("core_steam_channel_set", target, confirmations\)/);
  assert.match(source("index.tsx"), /<SteamChannelCard locale=\{locale\} \/>/);
  assert.match(part(styles.buildCoreUiCssSource({ footer: { BasicFooter: "_F", Opaque: "_O" } }, {}).css, "steam-updater-hidden"), /\[data-core-steam-updater\]\{display:none/, "Steam's own picker stays hidden");
});

// ---- 11. The avatar ring ----

test("11. the avatar's ring: the download arc, Jarvis's glow, the event hook and the low-battery pip", () => {
  const ring = load("coreAvatarRing.ts");
  assert.equal(ring.downloadProgress({ update_appid: 620, update_bytes_downloaded: 250, update_bytes_to_download: 1000 }), 25);
  assert.equal(ring.downloadProgress({ update_appid: 620, update_bytes_downloaded: 250, update_bytes_to_download: 1000, paused: true }), undefined, "paused: no arc");
  assert.equal(ring.downloadProgress({ update_appid: 0 }), undefined, "nothing downloading");
  assert.equal(ring.downloadProgress({ update_appid: 620, update_bytes_downloaded: 1000, update_bytes_to_download: 1000 }), undefined, "done");
  assert.equal(ring.batteryLow([{ nBatteryLevel: 80 }, { nBatteryLevel: 15 }]), true);
  assert.equal(ring.batteryLow([{ flBatteryLevel: 0.1 }]), true);
  assert.equal(ring.batteryLow([{ nBatteryLevel: 50 }]), false);
  assert.equal(ring.batteryLow([{ eControllerType: 2 }]), false, "unknown level: no pip");
  // The installer writes only on change, and only these attributes.
  const root = { attrs: new Map(), style: new Map(), getAttribute(n) { return this.attrs.get(n) ?? null; }, setAttribute(n, v) { this.attrs.set(n, v); }, hasAttribute(n) { return this.attrs.has(n); },
    removeAttribute(n) { this.attrs.delete(n); } };
  root.style = { values: new Map(), setProperty(k, v) { this.values.set(k, v); }, removeProperty(k) { this.values.delete(k); } };
  let overview, list, listening = false;
  const host = { setInterval: () => 1, clearInterval: () => {}, SteamClient: { Downloads: { RegisterForDownloadOverview: cb => { overview = cb; return { unregister() {} }; } },
    Input: { RegisterForControllerListChanges: cb => { list = cb; return { unregister() {} }; } } } };
  const stop = ring.installAvatarRing(host, () => [{ documentElement: root }], () => listening);
  overview({ update_appid: 620, update_bytes_downloaded: 1, update_bytes_to_download: 2 });
  assert.equal(root.getAttribute("data-core-dl"), "1"); assert.equal(root.style.values.get("--core-dl"), "50");
  list([{ nBatteryLevel: 5 }]);
  assert.equal(root.getAttribute("data-core-battery-low"), "1");
  stop();
  assert.equal(root.hasAttribute("data-core-dl"), false); assert.equal(root.hasAttribute("data-core-battery-low"), false);
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H", HeaderOpaque: "_HO" } }, {}).css, "avatar-ring");
  // 3.3.14: a fixed 32 px circle. 3.3.15 (Home review F3): the ring is the box's own 2 px border (core3315 tests).
  assert.match(css, /_H\._H:not\(#core-ui-boost\) \.avatarHolder\{position:relative !important;width:32px !important;[^}]*border-radius:50% !important;[^}]*border:2px solid var\(--core-event-ring, #1A1D21\) !important;outline:none/);
  assert.match(css, /\._H\._H:not\(#core-ui-boost\) \.avatarHolder:is\(\[data-core-dl\] \*\) \[data-core-avatar-arc\]\{display:block/);
  // 3.4.10: the top bar's focus is the standard's line underneath (background layers), the only gradient here.
  // 3.4.15: the line is short and centred (caps at 50% minus and plus half its length).
  assert.doesNotMatch(css.replace(/background-image:radial-gradient\(circle at calc\(50% - [\d.]+px\) calc\(100% - [\d.]+px\), #(?:E0314A|FFFFFF) [\d.]+px, transparent [\d.]+px\), radial-gradient\(circle at calc\(50% \+ [\d.]+px\) calc\(100% - [\d.]+px\), #(?:E0314A|FFFFFF) [\d.]+px, transparent [\d.]+px\), linear-gradient\(#(?:E0314A|FFFFFF), #(?:E0314A|FFFFFF)\) !important/g, "").replaceAll(`background-image:${styles.GAME_FOOTER_FADE} !important`, ""), /gradient/, "no gradients in Core's sheet (3.4.19 W19: but the approved footer fade)");
  assert.equal(ring.arcDash(37.4), "37 100"); assert.equal(ring.arcDash(undefined), undefined);
  assert.match(css, /\.avatarHolder:is\(\[data-core-listening\] \*\)/);
  assert.match(css, /\._H\._H:not\(#core-ui-boost\) \.avatarHolder:is\(\[data-core-battery-low\] \*\)::before\{display:block/);
  assert.match(css, /\.avatarHolder:is\(\[data-core-listening\] \*\)\{border-color:#E0314A !important/, "Jarvis listening: the ring turns crimson");
});

// ---- 15. The top bar's date ----

test("15. the date is the short numeric month and day in the locale's order, smaller and grey after a thin dot", () => {
  const date = load("topbarDateLocale.ts");
  const options = date.topbarDateOptions("en", new Date(2026, 10, 29));
  assert.equal(options[0].data, "auto");
  // 3.4.8 (queue 17): automatic is "Sun, Nov 29" in en-US (the date script writes the same, after the time and a dot).
  assert.match(options[0].label, /\(Sun, Nov 29\)$/, "automatic: Sun, Nov 29 in en-US");
  assert.equal(options.find(option => option.data === "short_numeric").label, "11/29");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /short_numeric: \{month:'numeric',day:'numeric'\},/);
  assert.match(main, /if \(config\.format === 'auto'\) \{/, "automatic: the weekday, month and day");
  assert.match(main, /"iso", "short_numeric"\)/);
  // 3.4.8 (queue 17): the date in hint grey after a middle dot, "1:20 AM · Sat, Dec 5" (tests/coreTopbarClock.test.mjs).
  assert.match(main, /font-size:13px;letter-spacing:0;line-height:1;color:#9AA4AE;/);
  assert.match(main, /\.core-clock-divider\{display:inline;color:#9AA4AE;font-size:16px;\}/);
  assert.match(main, /"group\/voice", "group\/home-assistant", "group\/power"\)/, "the groups' open state is saved");
  assert.ok(load("controlCenterState.ts").normalizeControlPreferences({ topbarDateFormat: "short_numeric" }).topbarDateFormat === "short_numeric");
  assert.equal(load("controlCenterState.ts").normalizeControlPreferences({ topbarDateFormat: "dd_mm_yyyy" }).topbarDateFormat, "dd_mm_yyyy", "an explicit choice stays");
});

// ---- 24, 25, 26, 27 ----

test("24. the walkthrough search carries only the game's title (and a ROM's platform)", () => {
  const view = load("coreGameView.ts");
  assert.equal(view.walkthroughUrl("Persona 3 Reload"), "https://www.youtube.com/results?search_query=Persona%203%20Reload%20walkthrough");
  assert.equal(view.walkthroughUrl("Michael Jackson: The Experience", "Wii"), "https://www.youtube.com/results?search_query=Michael%20Jackson%3A%20The%20Experience%20Wii%20walkthrough");
  assert.equal(view.walkthroughUrl("  "), undefined);
  assert.match(source("coreGamePage.tsx"), /openWalkthrough,/, "published in core.gameView for The Collector");
});

test("25. Core's rail mark is the generated Core emblem, alone at rail size, with Core's crimson heart", () => {
  const icon = source("PlayhubIcon.tsx");
  // Mark V: drawn by CoreEmblem from the generated marks; below ALONE_BELOW_PX (64, Vonn's rule) it is the micro-alone orb.
  assert.match(icon, /<CoreEmblem size=\{24\} world=\{CORE_MARK_CRIMSON\}/);
  assert.match(source("coreMarkArt.ts"), /export const ALONE_BELOW_PX = 64;/);
  assert.match(source("coreMarks.tsx"), /export const PLAIN_BELOW_PX = ALONE_BELOW_PX;/, "the micro orb at rail size (24 < 64)");
  assert.match(icon, /CORE_MARK_CRIMSON = "#E0314A"/);
});

test("26. up and down wrap on Quick Access's rail and in the Steam menu", () => {
  const rail = load("coreQamRail.ts");
  assert.equal(rail.wrapIndex(5, 6, rail.DIR_DOWN), 0);
  assert.equal(rail.wrapIndex(0, 6, rail.DIR_UP), 5);
  assert.equal(rail.wrapIndex(2, 6, rail.DIR_DOWN), undefined, "inside the list: Steam's own move");
  assert.equal(rail.wrapIndex(0, 1, rail.DIR_UP), undefined);
  assert.equal(rail.wrapIndex(-1, 6, rail.DIR_UP), undefined, "focus not in the list");
  // The listener (3.5.3): Steam keeps every press; Down on the last item focuses the first only when Steam moved nothing.
  const listeners = {};
  const node = name => ({ name, nodeType: 1, focused: 0, focus() { this.focused++; }, contains(other) { return other === this; }, getBoundingClientRect: () => ({ left: 0, right: 10, top: 0, bottom: 10, width: 10, height: 10 }) });
  const items = [node("a"), node("b"), node("c")];
  const container = { querySelectorAll: () => items, getElementsByClassName: () => [] };
  for (const item of items) item.closest = sel => (sel === "._list" ? container : null);
  const timers = [];
  // 3.5.4 (core3504.ts rowStillHolds): a DOM focus counts only in a window that holds the OS focus (Big Picture's here).
  const doc = { activeElement: items[2], hasFocus: () => true, querySelectorAll: sel => (sel === "._list" ? [container] : []), addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {} };
  rail.installWrapNav(doc, () => [{ list: "._list", item: "._item" }], { defer: run => timers.push(run) });
  let stopped = 0;
  listeners.vgp_onbuttondown({ target: items[2], detail: { button: rail.DIR_DOWN }, preventDefault() { stopped++; }, stopPropagation() {} });
  assert.equal(stopped, 0, "never taken from Steam");
  timers.shift()();
  assert.equal(items[0].focused, 1, "Steam did not move: wrapped to the first");
  doc.activeElement = items[1];
  listeners.vgp_onbuttondown({ target: items[1], detail: { button: rail.DIR_DOWN }, preventDefault() { stopped++; }, stopPropagation() {} });
  assert.equal(timers.length, 0, "the middle: Steam moves, nothing scheduled");
  assert.match(source("coreUi.ts"), /\[\{ list: dom\.qamRail, item: dom\.qamTab \}, \{ list: dom\.menu, item: dom\.menuItem \}\]/);
});

test("27. the tab arrangement rows are square gunmetal rows with plain buttons and Core's focus", () => {
  const css = load("QamSettings.tsx").QAM_ARRANGE_CSS;
  assert.match(css, /\.core-arrange-card\{border-radius:0!important;background:#1A1D21!important/);
  // 3.4.10: the row's small buttons sit side by side: the focus standard's line underneath.
  assert.match(css, /\.core-arrange-card \.DialogButton:is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A/);
  assert.match(source("QamShortcutsView.tsx"), /className: "core-arrange-card"/);
});
