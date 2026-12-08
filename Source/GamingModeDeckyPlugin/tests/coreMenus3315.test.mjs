import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15 (docs/eternal/CORE-UI.md, "Next build: Home review", "The Steam menu and the power menu"): the TV
// photos of the Steam menu and of the power menu opened over a ROM's page. The power menu variant of this Steam build
// (no localization token on Suspend or on Steam's client items, as the 3.3.14 notes recorded it) is pinned here so the
// trim cannot regress to keeping them. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const ELEMENT = Symbol.for("test.element");
const Fragment = Symbol.for("test.fragment");
const fakeReact = {
  Fragment, Component: class { constructor(props) { this.props = props; } },
  createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
    props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
  isValidElement: value => !!value && value.$$el === ELEMENT,
  cloneElement: (element, props) => ({ ...element, key: props?.key ?? element.key, props: { ...element.props, ...(props ?? {}) } }),
};
const fakeDfl = { MenuItem: function MenuItem() {}, MenuSeparator: function MenuSeparator() {} };
const sandboxWindow = {};
const cache = new Map();
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./decky": "__decky", "./coreNotes": "coreNotes.ts" };
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, queueMicrotask, console: { ...console, info: () => {}, warn: () => {}, debug: () => {} },
    Symbol, Function, Error, TypeError, globalThis: sandboxWindow, window: sandboxWindow, document: { getElementById: () => null }, localStorage: { getItem: () => null } });
  return exports;
}
const styles = load("coreUiStyles.ts");
const power = load("powerMenuPatch.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const label = entry => Array.isArray(entry?.props?.children) ? entry.props.children[1]?.props?.children : entry?.props?.children;

// The variant this Steam build draws, Home and game pages alike (3.3.14 snapshot notes): Suspend and Steam's client items
// untokened, Turn Off and Restart tokened, Core's two items after Restart, Exit Steam tokened last.
function variant3314() {
  const plain = (text, action) => fakeReact.createElement("PowerItem", { onSelected: action ?? (() => text), children: text });
  const token = t => fakeReact.createElement("PowerItem", { strDisplayNameLocToken: t, onSelected: () => t });
  const sep = key => fakeReact.createElement("Separator", { key });
  return [plain("Suspend System", function () { return this.m_fnSuspend(); }), token("#Quit_Shutdown"), token("#Quit_Restart"),
    sep("playhub-restart-separator"),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-gaming", onSelected: () => "gaming", children: "Switch to Gaming Mode" }),
    fakeReact.createElement("MenuItem", { key: "playhub-restart-desktop", onSelected: () => "desktop", children: "Switch to Desktop Mode" }),
    sep("a"), sep("b"), plain("Change Account"), plain("Sign Out"), sep("c"), plain("Minimize Steam"), plain("Exit Big Picture Mode"), token("#ExitSteam")];
}

test("power menu (3.3.14 variant): only Sleep, Restart, Turn off and Switch to Desktop Mode, each with its icon; the variant is noted", () => {
  const lines = [];
  power.setPowerMenuNotes((key, line) => lines.push(line));
  const out = power.trimPowerItems(variant3314(), "Sleep", fakeDfl.MenuItem, () => fakeReact.createElement("Separator", { key: "s" }));
  const names = out.map(entry => label(entry) ?? entry.props.strDisplayNameLocToken ?? entry.type);
  assert.deepEqual([...names.slice(0, 5)], ["Sleep", "#Quit_Restart", "#Quit_Shutdown", "Separator", "Switch to Desktop Mode"]);
  assert.equal(out.length, 6, "and the marker; Change Account, Sign Out, Minimize, Exit Big Picture Mode and Exit Steam left out");
  assert.equal(out[0].props.children[0].props.className, "core-power-icon");
  assert.equal(out[4].props.children[0].props.className, "core-power-icon", "Switch to Desktop Mode has its icon");
  assert.match(lines.at(-1), /\?\("Suspend System"\)=sleep, #Quit_Shutdown=shutdown, #Quit_Restart=restart, .*\?\("Change Account"\)=steam, \?\("Sign Out"\)=steam.*\?\("Exit Big Picture Mode"\)=steam, #ExitSteam=steam$/);
});

test("power menu: with Steam's localizer, Restart and Turn off are Core rows (icon, Steam's own words, Steam's action)", () => {
  sandboxWindow.LocalizationManager = { LocalizeString: token => ({ "#Quit_Restart": "Restart System", "#Quit_Shutdown": "Turn Off System" })[token] ?? token };
  try {
    const out = power.trimPowerItems(variant3314(), "Sleep", fakeDfl.MenuItem);
    assert.deepEqual([...out.slice(0, 3).map(label)], ["Sleep", "Restart System", "Turn Off System"]);
    assert.equal(out[1].props.onSelected(), "#Quit_Restart");
    assert.deepEqual([...out.slice(0, 3).map(entry => entry.props.children[0].props.className)], ["core-power-icon", "core-power-icon", "core-power-icon"]);
  } finally { delete sandboxWindow.LocalizationManager; }
  assert.equal(power.textOf(fakeReact.createElement("X", { children: ["Sign ", fakeReact.createElement("b", { children: "Out" })] })), "Sign Out");
});

test("Steam menu: the focused row raised with the crimson bar; the page behind the open menu under the scrim", () => {
  const css = part(styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI" } }, {}).css, "menu-focus");
  // 3.4.18 (V13): the shared navigation-list rule (the Power menu's look).
  assert.match(css, /_MI\._MI:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)[^{]*\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
  assert.match(css, /_MM\._MM:not\(#core-ui-boost\):is\(\.gpfocuswithin\):is\(html\[data-core-side-open="menu"\] \*\)\{outline:100vmax solid rgba\(0,0,0,0\.72\) !important;outline-offset:0/);
  assert.equal(styles.CORE_PAGE_SCRIM, load("coreGameView.ts").CORE_GAME_VIEW_STYLE.backdrop.scrim);
});

test("Assemble's full page is a Starfield host never marked nested; Settings rows keep label and control on one line", () => {
  const sheet = styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM" } }, {});
  const host = JSON.parse(JSON.stringify(sheet.hosts)).find(entry => entry.id === "assemble-page");
  assert.equal(host.alone, true);
  const route = part(sheet.css, "settings-route");
  assert.match(route, /\.DialogControlsSection > \[class\]:is\(\.Panel, \.Focusable\)\)\{flex-wrap:nowrap !important;align-items:center/);
  assert.match(route, /> :last-child:not\(:first-child\)\{flex:0 0 auto !important;width:auto !important;max-width:60%/);
});

test("the Steam menu's close path: the wrapper, the panel and the scrim end with the close itself (3.3.15, the lingering menu)", () => {
  const css = part(styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI", Container: "_MC" } }, {}).css, "menu-panel") +
    part(styles.buildCoreUiCssSource({ mainmenu: { Menu: "_MM", Item: "_MI" } }, {}).css, "menu-focus");
  assert.equal(styles.MENU_OPEN, ":is(.gpfocuswithin)", "open while the Menu holds the focus (the open snapshots), closed at -240 px without it");
  // The wrapper's black follows the open Menu, never a closed one sliding out (the empty black panel that lingered).
  assert.match(css, /_MC\._MC:not\(#core-ui-boost\)[^{]*:has\(\._MM\._MM:not\(#core-ui-boost\):is\(\.gpfocuswithin\)\)\{background-color:#000000/);
  assert.doesNotMatch(css, /_MC\._MC:not\(#core-ui-boost\):not\(\[data-core-wide\]\):not\(\[data-core-main-window\] \*\)\{/, "no wrapper rule without the open test");
  // The scrim needs the open Menu too: it does not wait for the 150 ms side-menu watch.
  assert.doesNotMatch(css, /_MM\._MM:not\(#core-ui-boost\):is\(html\[data-core-side-open="menu"\] \*\)\{outline/);
  // Nothing of Core's animates the close: no transition or animation on the panel or its wrapper.
  assert.doesNotMatch(css, /transition:(?!none)|animation:(?!none)/);
  // In a fake close sequence the open test flips with the focus, in the same frame as Steam's own close.
  const matches = (el, sel) => sel.split(":is(").slice(1).every(piece => el.classes.includes(piece.replace(/[.)]/g, "")));
  const menu = { classes: ["gpfocuswithin"] };
  assert.equal(matches(menu, styles.MENU_OPEN), true, "open");
  menu.classes = [];
  assert.equal(matches(menu, styles.MENU_OPEN), false, "closed: no black wrapper, no scrim");
});
