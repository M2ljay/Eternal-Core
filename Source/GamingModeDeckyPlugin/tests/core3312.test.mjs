import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.12 (docs/eternal/CORE-UI.md, "3.3.12: the TV pass after 3.3.11"): the footer band kept free and
// without its edge line, the Steam menu's blank row and Friends & Chat, the trimmed power menu, Steam's updater rows
// hidden in Settings, the Starfield in Settings and Downloads, Home's row back where 3.3.10 had it, and Steam's game menu
// guarded on Core's tiles. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const ELEMENT = Symbol.for("test.element");
class Component { constructor(props) { this.props = props; } }
const Fragment = Symbol.for("test.fragment");
const fakeReact = {
  Fragment, Component,
  createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
    props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
  isValidElement: value => !!value && value.$$el === ELEMENT,
  cloneElement: (element, props, ...children) => ({ ...element, key: props?.key ?? element.key,
    props: { ...element.props, ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
};
const fakeDfl = { MenuItem: function MenuItem() {}, MenuSeparator: function MenuSeparator() {} };
const cache = new Map();
const local = { "./steamModules": "steamModules.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./decky": "__decky", "@decky/ui": "__ui" };
const sandboxWindow = {};
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl };
  if (file === "__ui") return { findInReactTree: () => null, getReactRoot: () => null };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, queueMicrotask, console: { ...console, warn: () => {}, debug: () => {} },
    encodeURIComponent, Symbol, Function, window: sandboxWindow, document: { getElementById: () => null }, localStorage: { getItem: () => null } });
  cache.set(file, exports);
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const styles = load("coreUiStyles.ts");
const fixtures = JSON.parse(readFileSync(new URL("./fixtures/steam-class-maps.json", import.meta.url), "utf8")).maps;
// A fake class map from a live key list: each key's class is "_<prefix><key>" (non-word characters dropped).
const fake = (prefix, keys) => Object.fromEntries(keys.map(key => [key, `_${prefix}${key.replace(/[^\w-]/g, "")}`]));
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";

// ---- 1. The footer ----

test("1. the footer has no edge line, and the full-height panels stop at the footer band", () => {
  const sheet = styles.buildCoreUiCssSource({ footer: { BasicFooter: "_FtB", Opaque: "_FtO" },
    quickaccess: { Menu: "_QM", Tab: "_QT", ViewPlaceholder: "_QVP", Tabs: "_QTs" }, mainmenu: { Menu: "_MM", Item: "_MI", ViewPlaceholder: "_MVP" } }, {});
  const footer = part(sheet.css, "chrome-footer");
  assert.match(footer, /_FtB\._FtB:not\(#core-ui-boost\) > \*::after\{border-top:0 !important;border-bottom:0 !important;border-image:none !important;outline:none !important;box-shadow:none !important\}/,
    "the footer, its pseudo-elements and its inner row: no border, outline or shadow line");
  assert.match(footer, /_FtB\._FtB:not\(#core-ui-boost\)::before,/);
  assert.match(part(sheet.css, "chrome-footer-opaque"), /_FtO\._FtO:not\(#core-ui-boost\)\{[^}]*border-top:0 !important/, "Steam's opaque footer too");
  const full = part(sheet.css, "panels-full-height");
  // 3.3.13 (the user's choice): top to bottom again; the footer's hints hide while a panel is open (core3313.test.mjs).
  assert.match(full, /\{top:0 !important;bottom:0 !important;max-height:none !important\}/);
});

// ---- 2. The Steam menu: no blank row, Friends & Chat hidden even when Discord's registry drew the menu ----

test("2. a hiding entry never enters the shared entries (Discord's copy drew it as a blank row); Core takes the menu back", () => {
  const registry = load("steamMenuRegistry.ts");
  const entries = load("coreMenuEntries.ts");
  const state = sandboxWindow.__necroSteamMenuV1 = { entries: new Map(), implementation: "decky-patch-v1", revision: 3 };
  let disposed = 0;
  state.dispose = () => { disposed++; };
  const discord = { id: "discord", label: "Discord", route: "/discord", icon: null, order: 10 };
  state.entries.set("discord", discord);
  const stop = registry.registerSteamMenu({ ...entries.HIDE_FRIENDS_ENTRY, icon: null });
  assert.deepEqual([...state.entries.keys()], ["discord"], "the hider is not an item for any implementation");
  assert.deepEqual([...state.hiders.keys()], ["core-hide-friends"]);
  assert.equal(disposed, 1, "Discord's copy (no `hide`) gave the menu back through the contract's dispose");
  assert.equal(state.implementation, 6);
  // Discord reloads and takes the menu again: Core's refresh takes it back while it hides anything.
  state.implementation = "decky-patch-v1"; state.dispose = () => { disposed++; }; state.timer = undefined;
  assert.equal(registry.reclaimSteamMenu(), true);
  assert.equal(disposed, 2);
  assert.equal(registry.reclaimSteamMenu(), false, "already Core's");
  stop();
  assert.equal(state.hiders.size, 0);
  assert.equal(registry.reclaimSteamMenu(), false, "nothing hidden: Discord may keep the menu");
  const code = source("steamMenuRegistry.ts");
  assert.match(code, /const hiders = \[\.\.\.all, \.\.\.\(s\.hiders\?\.values\(\) \?\? \[\]\)\]\.filter\(entry => typeof entry\.hide === "function"\);/);
  assert.match(code, /const entries = all\.filter\(entry => typeof entry\.hide !== "function"\)/);
  assert.match(source("coreSteamMenu.tsx"), /try\{reclaimSteamMenu\(\);\}catch\{\}/, "Core's 5 s refresh reclaims the menu");
  delete sandboxWindow.__necroSteamMenuV1;
});

// ---- 3. The power menu ----

const power = load("powerMenuPatch.ts");
const item = (token, extra = {}) => fakeReact.createElement("PowerItem", { strDisplayNameLocToken: token, onSelected: () => token, ...extra });

test("3. power items are told by Steam's localization tokens, never their text", () => {
  assert.equal(power.powerItemKind("#Quit_Restart"), "restart");
  assert.equal(power.powerItemKind("#RestartDevice"), "restart");
  assert.equal(power.powerItemKind("#Power_Suspend"), "sleep");
  assert.equal(power.powerItemKind("#Quit_Sleep"), "sleep");
  assert.equal(power.powerItemKind("#Quit_Shutdown"), "shutdown");
  assert.equal(power.powerItemKind("#Power_TurnOff"), "shutdown");
  // 3.3.13: Steam's own client items are positively identified ("steam", left out); anything else is not recognised.
  for (const steam of ["#Quit_ExitBigPicture", "#Quit_ExitSteam", "#Quit_RestartSteam", "#Quit_ChangeAccount", "#Quit_SignOut", "#Quit_Minimize"])
    assert.equal(power.powerItemKind(steam), "steam", steam);
  for (const other of ["#Button_Cancel", "", undefined]) assert.equal(power.powerItemKind(other), undefined, String(other));
});

test("3. the power menu is Sleep, Restart System, Turn Off System and Switch to Desktop Mode; the rest is left out", () => {
  const sep = () => fakeReact.createElement("Separator", {});
  const list = [item("#Power_Suspend"), item("#Quit_Shutdown"), item("#Quit_Restart"),
    fakeReact.createElement("Separator", { key: "playhub-restart-separator" }),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-gaming", onSelected: () => "gaming", children: "Switch to Gaming Mode" }),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-desktop", onSelected: () => "desktop", children: "Switch to Desktop Mode" }),
    sep(), [item("#Quit_ChangeAccount"), item("#Quit_SignOut")], sep(),
    fakeReact.createElement(Fragment, { children: [item("#Quit_Minimize"), item("#Quit_ExitBigPicture"), item("#Quit_ExitSteam")] }),
    fakeReact.createElement("MenuItem", { onSelected: () => "cancel", children: "Cancel" })];
  const menu = fakeReact.createElement("Menu", { label: "Power", children: list });
  const out = power.trimPowerTree(menu, "Sleep", fakeDfl.MenuItem);
  const kids = out.props.children;
  // 3.3.15 (Vonn's decision restated): an allow-list; Cancel goes too (B closes the menu); Sleep, Restart, Turn off.
  assert.equal(kids.length, 6, "sleep, restart, turn off, a separator, desktop, the marker");
  assert.equal(kids[0].type, fakeDfl.MenuItem); assert.equal(kids[0].props.children[1].props.children, "Sleep", "Suspend System renamed");
  assert.equal(kids[0].props.onSelected(), "#Power_Suspend", "with Steam's own action");
  assert.equal(kids[1].props.strDisplayNameLocToken, "#Quit_Restart", "no localizer here: Steam's own row");
  assert.equal(kids[2].props.strDisplayNameLocToken, "#Quit_Shutdown");
  assert.equal(kids[3].type, "Separator");
  assert.equal(kids[4].key, "playhub-restart-desktop");
  assert.equal(kids[5].props[power.POWER_MENU_MARKER], "1", "the marker Core UI styles the menu by");
  assert.equal(kids[5].props.style.display, "none");
  assert.equal(styles.CORE_POWER_MENU_ATTRIBUTE, power.POWER_MENU_MARKER);
});

test("3. (3.3.15) an allow-list: unknown items go; a Suspend item without an action keeps Steam's own label", () => {
  const list = [item("#Power_Suspend"), item("#Something_New"), item("#Quit_ExitSteam")];
  const out = power.trimPowerItems(list, "Sleep", fakeDfl.MenuItem);
  assert.equal(out.length, 2, "Sleep and the marker");
  assert.equal(out[0].props.children[1].props.children, "Sleep");
  const quiet = power.trimPowerItems([item("#Power_Suspend", { onSelected: undefined }), item("#Quit_Shutdown"), item("#Quit_Restart")], "Sleep", fakeDfl.MenuItem);
  assert.equal(quiet[0].props.strDisplayNameLocToken, "#Power_Suspend");
});

test("3. the trim follows Core UI (index.tsx) and both of Steam's render paths go through it", () => {
  const code = source("powerMenuPatch.ts");
  assert.match(code, /trimmed\(addRestartActions\(result, labels\(\), restart\)\)/, "the menu manager path");
  assert.match(code, /typeof subscriber\.trimmed === "function" \? subscriber\.trimmed\(restarted\) : restarted/, "the class render path");
  // 3.3.15 (K6): Sleep, Restart and Turn off, Core's words, while Core UI is on.
  assert.match(source("index.tsx"), /\(\) => \(coreUiSetting\.get\(\) \? \{ sleep: coreQamCopy\(currentLocale\)\.sleep, restart: [^}]*\} : undefined\)/);
});

test("3. the power menu's look (3.3.15): a floating gunmetal panel, gunmetal edge, steel rows and icons, raised focus with the crimson bar, Cancel hidden", () => {
  const sheet = styles.buildCoreUiCssSource({ contextmenu: { contextMenuContents: "_CmC", contextMenuItem: "_CmI", BasicContextMenuHeader: "_CmH", Focused: "_CmF", Destructive: "_CmD", ContextMenuSeparator: "_CmS" } }, {});
  const rule = part(sheet.css, "power-menu");
  assert.match(rule, /_CmC\._CmC:not\(#core-ui-boost\):has\(\[data-core-power-menu\]\)\{background-color:#000000 !important;[^}]*border:1px solid #1A1D21 !important;outline:none !important;border-radius:var\(--core-radius-float, 8px\)/);
  assert.match(rule, /_CmI\._CmI:not\(#core-ui-boost\)\._CmD\._CmD:not\(#core-ui-boost\)\{color:#D6DCE4/, "no danger red in the power menu");
  assert.match(rule, /_CmI\._CmI:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\),[^{]*\{background-color:#2A2F36 !important;[^}]*background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px[^}]*color:#FFFFFF/);
  assert.match(rule, /\.core-power-icon\{flex:0 0 18px !important;[^}]*color:#D6DCE4/);
  assert.match(rule, /\[data-core-power-menu\] ~ :is\([^)]*_CmI[^{]*\{display:none/, "Cancel, after Core's rows, hidden");
  assert.match(rule, /_CmH\._CmH:not\(#core-ui-boost\)\{color:#FFFFFF !important;font-size:16px !important;font-weight:700 !important;text-align:left/, "the title in Core's title style");
  // 3.4.8 (queue 58): the Starfield behind it again, as its own host (never nested in a page's).
  const host = plain(sheet.hosts).find(entry => entry.id === "power-menu");
  assert.ok(host && host.alone === true && host.selector === "._CmC:has([data-core-power-menu])", "a Starfield host of its own");
});

// ---- 4. Steam's updater rows in Settings ----

const guard = load("coreSteamSettingsGuard.ts");
function fakeElement(tag, props = {}, extra = {}) {
  const element = { tag, attributes: new Map(), parent: null, kids: [], ...extra,
    getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; },
    setAttribute(name, value) { this.attributes.set(name, String(value)); },
    removeAttribute(name) { this.attributes.delete(name); },
    closest(selector) { for (let node = this; node; node = node.parent) if (node.matches(selector)) return node; return null; },
    matches(selector) { return selector.split(",").some(one => one.trim() === `.${this.className}`); },
    contains(other) { for (let node = other; node; node = node.parent) if (node === this) return true; return false; },
    querySelectorAll() { const out = []; const walk = node => { for (const kid of node.kids) { out.push(kid); walk(kid); } }; walk(this); return out.filter(node => node.control); },
  };
  element["__reactFiber$test"] = { memoizedProps: props, return: { memoizedProps: extra.parentProps ?? {}, return: null } };
  return element;
}
function settingsPage(controls) {
  const page = fakeElement("div", {}, { className: "_Page" });
  for (const control of controls) {
    const row = fakeElement("div", {}, { className: "_Field" });
    row.parent = page; page.kids.push(row);
    control.parent = row; row.kids.push(control);
  }
  const doc = {
    querySelectorAll(selector) {
      if (selector === "._Page") return [page];
      if (selector === "[data-core-steam-updater]") { const out = []; const walk = node => { for (const kid of node.kids) { if (kid.attributes.has("data-core-steam-updater")) out.push(kid); walk(kid); } }; walk(page); return out; }
      return [];
    },
  };
  return { page, doc };
}

test("4. Steam's Check For Updates and client beta rows are found by what they call, never by their text", () => {
  assert.equal(guard.updaterKindOfHandler(function () { return SteamClient.Updates.CheckForUpdates(); }), "check");
  assert.equal(guard.updaterKindOfHandler(e => window.SteamClient.Settings.SelectClientBeta(e.data)), "beta");
  assert.equal(guard.updaterKindOfHandler(() => SteamClient.User.StartRestart()), undefined, "Restart Steam stays");
  assert.equal(guard.updaterKindOfHandler("CheckForUpdates"), undefined, "only functions");
  const check = fakeElement("button", { onClick: () => SteamClient.Updates.CheckForUpdates() }, { control: true, className: "DialogButton" });
  const beta = fakeElement("div", { onClick() {} }, { control: true, className: "DialogButton", parentProps: { onChange: option => SteamClient.Settings.SelectClientBeta(option.data) } });
  const other = fakeElement("button", { onClick: () => SteamClient.User.StartRestart() }, { control: true, className: "DialogButton" });
  const labelled = fakeElement("button", { onClick: () => {}, children: "Check For Updates" }, { control: true, className: "DialogButton" });
  const { page, doc } = settingsPage([check, beta, other, labelled]);
  assert.equal(guard.hideSteamUpdaterRows(doc, "._Page", "._Field"), 2);
  assert.equal(check.parent.getAttribute("data-core-steam-updater"), "check", "the whole row, label included");
  assert.equal(beta.parent.getAttribute("data-core-steam-updater"), "beta", "the beta picker by its onChange one component up");
  assert.equal(other.parent.getAttribute("data-core-steam-updater"), null);
  assert.equal(labelled.parent.getAttribute("data-core-steam-updater"), null, "text alone never hides anything");
  assert.equal(guard.hideSteamUpdaterRows(doc, undefined, "._Field"), 0, "no Settings map: nothing");
  // A row that stops matching loses its mark.
  check["__reactFiber$test"].memoizedProps = { onClick() {} };
  assert.equal(guard.hideSteamUpdaterRows(doc, "._Page", "._Field"), 1);
  assert.equal(check.parent.getAttribute("data-core-steam-updater"), null);
  assert.ok(page);
});

test("4. the stylesheet hides marked rows; Core UI off removes the marks; Core's own update card is never looked at", () => {
  const sheet = styles.buildCoreUiCssSource({ settings: fake("S", fixtures.settings.keys), gamepaddialog: { Field: "_GdField", FieldLabel: "_GdLabel" } }, {});
  assert.match(part(sheet.css, "steam-updater-hidden"), /html\[data-core-ui\] \[data-core-steam-updater\]\{display:none !important\}/);
  assert.equal(sheet.dom.field, "._GdField");
  assert.equal(sheet.dom.settingsPage, "._SPagedSettingDialog_ContentColumn,._SPagedSettingsDialog_PageContent,._SResponsiveActivePage,._SPagedSettingsDialog");
  const ui = source("coreUi.ts");
  assert.match(ui, /hideSteamUpdaterRows\(doc, dom\.settingsPage, dom\.field, route === "settings" \? "\[data-react-nav-root\]" : undefined\)/);
  // 3.3.15: the game page's palette marks are removed with them.
  assert.match(ui, /CORE_UI_HEADER_ATTRIBUTE, CORE_STEAM_UPDATER_ATTRIBUTE, CORE_WIDE_ATTRIBUTE,\s*CORE_PALETTE_ATTRIBUTE, CORE_FLAT_ATTRIBUTE, CORE_INK_ATTRIBUTE, PALETTE_SEEN_ATTRIBUTE, CORE_RULE_ATTRIBUTE, CORE_HIDDEN_ATTRIBUTE\]\) \{/, "teardown removes the marks");
  assert.doesNotMatch(source("SteamUpdateCard.tsx"), /data-core-steam-updater/);
});

// ---- 5. The Starfield in Settings and Downloads ----

test("5. Settings and Downloads are Starfield hosts; their inner layers are clear; Downloads in Core's colours", () => {
  const maps = { settings: fake("S", fixtures.settings.keys), downloads: fake("D", fixtures.downloads.keys), gamepaddialog: { Field: "_GdField", FieldLabel: "_GdLabel" } };
  const sheet = styles.buildCoreUiCssSource(maps, {});
  const hosts = plain(sheet.hosts);
  const steam = hosts.filter(host => host.source === "steam");
  assert.deepEqual(steam.map(host => host.id), ["settings", "settings-list", "settings-content", "downloads"]);
  assert.ok(steam.every(host => host.page), "the canvas covers the visible part only");
  assert.equal(hosts.find(host => host.id === "downloads").viewport, true);
  const settings = part(sheet.css, "settings-pages");
  assert.match(settings, /_SPagedSettingsDialog\._SPagedSettingsDialog:not\(#core-ui-boost\),[^{]*_SPagedSettingsDialog_PageListColumn[^{]*_SPagedSettingDialog_ContentColumn[^{]*\{background-color:#000000/, "the hosts black");
  assert.match(settings, /_SResponsiveActivePage\._SResponsiveActivePage:not\(#core-ui-boost\)[^{]*\{background-color:transparent !important;background-image:none/, "the layers between clear, so the stars show");
  assert.match(sheet.css, /\[data-core-ui-host="nested"\]\{background-color:transparent/, "an inner host inside the dialog goes clear");
  const downloads = part(sheet.css, "downloads-page");
  assert.match(downloads, /_DSectionList\._DSectionList:not\(#core-ui-boost\)[^{]*\{background-color:transparent/);
  assert.match(downloads, /_DItemFocusAnim-darkerGrey[^{]*\{animation:none/, "Steam's focus animation off");
  assert.match(downloads, /_DDownloadsPage\._DDownloadsPage:not\(#core-ui-boost\) \.DialogButton[,][^{]*\{background-color:#1A1D21/, "the page's buttons gunmetal");
  // 3.4.10: the page's buttons take the line underneath, its items the left bar (the focus standard).
  // 3.4.18 (V27c): the buttons are primary buttons: crimson only with focus, the short white line underneath.
  assert.match(downloads, /\.DialogButton:is\(\.gpfocus,:focus-visible\)[^{]*\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #FFFFFF 1\.5px/);
  // 3.4.15 (item 18, option B): an item rests on the Starfield and takes focus only for itself (never gpfocuswithin).
  assert.match(downloads, /_DSectionItem\._DSectionItem:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
  assert.match(downloads, /_DSectionItem\._DSectionItem:not\(#core-ui-boost\)\{background-color:transparent/);
});

// ---- 6. Home ----

test("6. Home: the row back at 3.3.10's place and size; screen one ends so the tab names sit inside the footer band", () => {
  const pages = load("coreHomePages.ts");
  assert.equal(pages.HOME_SCREEN_CUT_PX, 50);
  assert.equal(styles.CORE_HOME_SCREEN_CUT_PX, pages.HOME_SCREEN_CUT_PX, "Steam's fallback row the same");
  const R = pages.HOME_ROW;
  // 3.4.19 (W12): a focused tile keeps its size; the shared cover-focus rule lifts and scales it.
  assert.deepEqual([R.gameFocusedVh, R.gameVh, R.consoleFocusedVh, R.consoleVh, R.aboveFooterVh], [25.2, 25.2, 17.7, 17.7, 2.6], "3.3.10's row");
  // The tab row (58 px) is centred on the footer band (42 px): its middle 29 px above the cut, the band's 21 px above the bottom.
  assert.equal(758 - pages.HOME_SCREEN_CUT_PX + R.tabsPx / 2, 758 - R.footerPx / 2);
  // 3.3.13: the cut is measured on the TV (--core-home-cut); the row's distance from the bottom does not depend on it.
  assert.equal(pages.HOME_ROW_BOTTOM_CSS, "calc(42px - var(--core-home-cut, 50px) + 2.6vh)", "62 px from the bottom of the screen on the TV, as in 3.3.10");
  assert.equal(Math.round(-8 + 2.6 * 758 / 100) + pages.HOME_SCREEN_CUT_PX, pages.rowSizes(1348, 758).bottom);
  const tv = pages.rowSizes(1348, 758);
  assert.ok(758 - tv.bottom < 758 - pages.HOME_SCREEN_CUT_PX, "the row ends above screen two's tab row");
  assert.match(source("coreHomeScreen.tsx"), /\.core-row\{position:absolute;left:0;right:0;bottom:\$\{HOME_ROW_BOTTOM_CSS\};/);
});

// ---- 7. Steam's game menu on Core's tiles ----

const menu = load("coreGameMenu.ts");

test("7. Steam's game menu opens only for an overview it can read; a missing per-client record never reaches Steam's render", () => {
  const client = { clientid: "0", display_status: 11 };
  assert.equal(menu.gameMenuReady({ appid: 10, per_client_data: [client], selected_per_client_data: client, display_status: 11 }), "");
  assert.equal(menu.gameMenuReady({ appid: 10 }), "", "an overview without these fields (older shape) is left to Steam");
  assert.equal(menu.gameMenuReady(undefined), "no-overview");
  assert.equal(menu.gameMenuReady({ appid: 0 }), "no-appid");
  // 3.3.13 (TV: no Steam game opened the menu): per-client records are noted, never a refusal; the boundary guards.
  assert.equal(menu.gameMenuReady({ appid: 10, per_client_data: [] }), "");
  assert.deepEqual([...menu.gameMenuNotes({ appid: 10, per_client_data: [] })], ["no-client-data", "no-selected-per-client-data", "no-local-per-client-data"]);
  function SteamMenu() {}
  assert.equal(menu.gameMenuElement(SteamMenu, { appid: 0 }), undefined, "no app id: not shown at all");
});

test("7. Steam's menu renders inside a boundary: a throw closes the menu, never Steam's whole UI", () => {
  const errors = [];
  const Boundary = menu.gameMenuBoundary(error => errors.push(error));
  function SteamMenu() {}
  const element = menu.gameMenuElement(SteamMenu, { appid: 10 }, Boundary);
  assert.equal(element.type, Boundary);
  assert.equal(element.props.menu, SteamMenu);
  const instance = new Boundary({ ...element.props, navigator: "from Steam" });
  const rendered = instance.render();
  assert.equal(rendered.type, SteamMenu);
  assert.equal(rendered.props.overview.appid, 10); assert.equal(rendered.props.appid, 10);
  assert.equal(rendered.props.navigator, "from Steam", "props Steam's context menu hands its child are passed on");
  assert.deepEqual(plain(Boundary.getDerivedStateFromError(new Error("display_status"))), { failed: true });
  instance.state = { failed: true };
  instance.componentDidCatch(new Error("display_status"));
  assert.equal(instance.render(), null);
  assert.equal(errors.length, 1);
  const code = source("coreGameMenu.ts");
  assert.match(code, /hideOpen = typeof instance\?\.Hide === "function" \? \(\) => instance\.Hide\(\) : undefined;/, "the open menu is hidden after a throw");
  assert.match(code, /const element = gameMenuElement\(menu, overview, Boundary, ownerWindow\);/);
  // Every Core tile (Favorites and the Consoles tab's recently played included) goes through the same guarded opener.
  assert.match(source("coreHome.tsx"), /className="core-favorite"[^>]*\{\.\.\.gameMenuProps\(app\.appid\)\}/);
  assert.match(source("coreHomeScreen.tsx"), /function GameTile[\s\S]*?\{\.\.\.gameMenuProps\(appid\)\}/);
});
