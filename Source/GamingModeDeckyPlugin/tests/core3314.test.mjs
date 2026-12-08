import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.14 (docs/eternal/CORE-UI.md, "3.3.14"): the TV pass after 3.3.13. The footer's stray Starfield, the
// scroll that could not get back to the top (Home's Consoles page, Core's collection page, Quick Access > Core), the
// game view's text, Play's focus and the Favorite star, Steam's game menu on Home, Decky's settings, the in-game menu's
// icon column, the weather while a game runs, the lingering menu panel, the avatar ring and Steam's battery indicator.
// Fake data only.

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
const sandboxWindow = {};
const fakeDfl = { MenuItem: function MenuItem() {}, MenuSeparator: function MenuSeparator() {} };
const cache = new Map();
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./decky": "__decky", "./coreNotes": "coreNotes.ts", "./coreChromeState": "coreChromeState.ts" };
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl };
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
const styles = load("coreUiStyles.ts");
const chrome = load("coreChromeState.ts");
const notes = load("coreNotes.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const fullSheet = maps => styles.buildCoreUiCssSource(maps, {});

// ---- 1. The footer and the Starfield ----

test("1. a surface whose element stopped matching its host (the footer without Opaque) is released with its canvas", () => {
  const ui = load("coreUi.ts");
  const footer = { matches: selector => selector === "._FtB" };
  assert.equal(ui.stillHost(footer, "._FtB._FtO"), false, "Opaque gone: no longer the footer-opaque host");
  assert.equal(ui.stillHost({ matches: () => true }, "._FtB._FtO"), true);
  assert.equal(ui.stillHost({ matches: () => { throw new Error("bad selector"); } }, ":bad("), true, "an unreadable selector keeps the surface");
  assert.match(source("coreUi.ts"), /\|\| !stillHost\(surface\.element, surface\.host\.selector\)\) \{ release\(surface\); continue; \}/, "the sweep releases it");
});

test("1. every Starfield canvas is out of the flow and inside its parent, whatever its parent is now", () => {
  const sheet = fullSheet({ footer: { BasicFooter: "_FtB", Opaque: "_FtO" }, mainmenu: { Menu: "_MM" } });
  const base = part(sheet.css, "starfield-base");
  assert.match(base, /^\/\* starfield-base \*\/html\[data-core-ui\] canvas\[data-core-ui-stars\]\{position:absolute !important;left:0 !important;top:0 !important;width:100% !important;height:100% !important;z-index:-1 !important;pointer-events:none !important/);
  // The base comes before the host rules, which are more specific and still place a live host's canvas.
  const at = id => sheet.css.indexOf(`/* ${id} */`);
  assert.ok(at("starfield-base") >= 0 && at("starfield-base") < at("starfield-hosts"));
  assert.match(part(sheet.css, "starfield-hosts"), /\._FtO\[data-core-ui-host\] > canvas\[data-core-ui-stars\][^{]*\{position:absolute/);
});

test("1. with a panel open only the footer's hints fade; the footer band stays; every document follows the menu state", () => {
  const css = part(fullSheet({ quickaccess: { Menu: "_QM", ViewPlaceholder: "_QVP" }, mainmenu: { Menu: "_MM", ViewPlaceholder: "_MVP" }, footer: { BasicFooter: "_FtB" } }).css, "panels-full-height");
  assert.match(css, /\[data-core-side-open\] \._FtB\._FtB:not\(#core-ui-boost\) > :not\(canvas\)\{opacity:0 !important/);
  assert.doesNotMatch(css, /\[data-core-side-open\] \._FtB\._FtB:not\(#core-ui-boost\)\{opacity:0/, "never the footer itself");
  // syncSideOpen: written only on a change; "" removes it, so the hints come back on every document.
  const attrs = new Map();
  const root = { getAttribute: k => attrs.has(k) ? attrs.get(k) : null, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k) };
  assert.equal(chrome.syncSideOpen(root, "qam"), true);
  assert.equal(chrome.syncSideOpen(root, "qam"), false, "unchanged: no write");
  assert.equal(chrome.syncSideOpen(root, ""), true);
  assert.equal(attrs.has(chrome.CORE_SIDE_OPEN_ATTRIBUTE), false, "closed: the hints are back");
  assert.equal(chrome.syncSideOpen(root, ""), false);
  assert.match(source("coreUi.ts"), /syncSideOpen\(doc\.documentElement, sideOpen\);/, "each sync pass brings every document in line");
});

// ---- 2 and 9. Scrolling back to the top ----

test("2/9. a smooth scroll Steam cut short is finished after Steam's own scroll, only while the focus is still there", () => {
  const ui = load("coreUi.ts");
  const runs = [];
  const scroller = { scrollTop: 300 };
  let here = true;
  ui.settleScroll(scroller, 0, () => here, (run, ms) => runs.push({ run, ms }));
  assert.deepEqual(runs.map(r => r.ms), [450, 900]);
  runs[0].run();
  assert.equal(scroller.scrollTop, 0, "finished at the top");
  scroller.scrollTop = 120; here = false; runs[1].run();
  assert.equal(scroller.scrollTop, 120, "focus moved on: left alone");
  const runs2 = [];
  const page = { scrollTop: 10, scrollHeight: 2000, clientHeight: 700 };
  ui.settleScroll(page, () => page.scrollHeight - page.clientHeight, () => true, (run, ms) => runs2.push(run));
  runs2[0]();
  assert.equal(page.scrollTop, 1300, "the bottom, measured when it runs");
});

test("2/9. a long Core section scrolls fully down and back up with the controller: the first row reveals the top, the last the bottom", () => {
  const ui = load("coreUi.ts");
  assert.equal(ui.scrollEdge(0, 12), "first");
  assert.equal(ui.scrollEdge(11, 12), "last");
  assert.equal(ui.scrollEdge(5, 12), "");
  assert.equal(ui.scrollEdge(-1, 12), "");
  // A fake section: a title above the first row, a Panel holding the rows, a note below the last.
  const node = (name, rect, children = []) => { const n = { name, rect, children, getBoundingClientRect: () => rect, contains: other => other === n || n.children.some(c => c.contains(other)) }; return n; };
  const rows = Array.from({ length: 12 }, (_, i) => node(`row${i}`, { width: 300, height: 52 }));
  const panel = node("panel", { width: 300, height: 700 }, rows);
  const hidden = node("hidden", { width: 0, height: 0 });
  const scroller = { querySelectorAll: () => [panel, ...rows, hidden], scrollTop: 0, scrollHeight: 1400, clientHeight: 600 };
  const leaves = ui.leafFocusables(scroller);
  assert.deepEqual(leaves.map(n => n.name), rows.map(r => r.name), "rows only: not the Panel holding them, not a hidden control");
  // Down to the last row: the bottom; back up to the first: the top (the section title shows again).
  const visit = (index) => {
    const runs = [];
    const edge = ui.scrollEdge(index, leaves.length);
    if (edge) ui.settleScroll(scroller, () => edge === "first" ? 0 : scroller.scrollHeight - scroller.clientHeight, () => true, run => runs.push(run));
    for (const run of runs) run();
  };
  scroller.scrollTop = 640; visit(11); assert.equal(scroller.scrollTop, 800, "all the way down");
  scroller.scrollTop = 52; visit(0); assert.equal(scroller.scrollTop, 0, "all the way back up");
  assert.equal(ui.CORE_SCROLL_AREAS, ".ph-controls,[data-core-collection],[data-core-home-two]", "Quick Access > Core, the collection page, Home's screen two");
  const code = source("coreUi.ts");
  assert.match(code, /watchHomeScreens\(doc, dom\);\r?\n\s*watchScrollEdges\(doc\);/);
  assert.match(code, /if \(!two \|\| !scroller\.contains\(two\)\) \{ inOne = nowInOne; return; \}/, "screen state never goes stale");
  assert.match(code, /if \(scroller && Number\(scroller\.scrollTop\) > 1\) return;/, "the Home cut is measured only at the top");
});

test("2. Core's collection page is its own one-screen scroll container with the stars fixed behind it", () => {
  const page = source("coreCollectionPage.tsx");
  assert.match(page, /\.core-collection\{position:relative;height:100vh;[^}]*overflow:hidden\}/);
  assert.match(page, /\.core-collection-scroll\{position:absolute;inset:0;z-index:1;overflow-x:hidden;overflow-y:auto;/);
  assert.match(page, /<CoreStars \/>\s*<div className="core-collection-scroll">/);
});

// ---- 3. The game view ----

const gameMaps = {
  appdetails: { PlaySection: "_PS", ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", AppButtons: "_AB" },
  actionbutton: { PlayButton: "_PB", PlayButtonContainer: "_PBC" },
  playsection: { StatusAndStats: "_SS", GameStatsSection: "_GS", PlayBarDetailLabel: "_PL", PlayBarLabel: "_PBL" },
};

test("3. the stats keep Steam's typography (size, weight, capitals, spacing); Core sets colours only, no dots", () => {
  const css = part(fullSheet(gameMaps).css, "game-actions");
  const stats = css.match(/_SS\._SS:not\(#core-ui-boost\),[^{]*_GS\._GS:not\(#core-ui-boost\)\{([^}]*)\}/)?.[1] ?? "";
  assert.match(stats, /color:#D6DCE4/);
  assert.doesNotMatch(stats, /font-size|letter-spacing|text-transform|line-height|font-weight/);
  const inner = css.match(/_SS\._SS:not\(#core-ui-boost\) \*,[^{]*\{([^}]*)\}/)?.[1] ?? "";
  assert.ok(inner, "the inner reset is there");
  assert.doesNotMatch(inner, /font-size|letter-spacing|text-transform|(^|;)color:/, "Steam's own text inside: no size, spacing, capitals or colour forced");
  assert.match(css, /_PL\._PL:not\(#core-ui-boost\),[^{]*_PBL\._PBL:not\(#core-ui-boost\)\{color:#9AA4AE !important\}/, "labels hint grey, Steam's size and capitals");
  assert.doesNotMatch(css, /::before[^{]*\{content:"\\00B7"/, "no dot inside a stat block");
});

test("3. Play: the holder is clear and unpadded, the button is the crimson part and lifts on focus, on Steam's page and a ROM's", () => {
  const css = part(fullSheet(gameMaps).css, "game-actions");
  assert.match(css, /_PBC\._PBC:not\(#core-ui-boost\)\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;padding:0 !important/);
  assert.doesNotMatch(css, /_PBC\._PBC:not\(#core-ui-boost\)(?![^{]*> )[^{]*\{background-color:#E0314A/, "the holder is never crimson (3.4.17: a button inside it is)");
  // 3.4.16 (G2): gunmetal at rest; crimson only with focus (below).
  assert.match(css, /_PB\._PB:not\(#core-ui-boost\),[^{]*\.romm-game-view :is\(\.romm-native-play,\.romm-btn-play,\.romm-native-install,\.romm-btn-download-idle\)\{background-color:#2A2F36/);
  assert.match(css, /\.romm-game-view :is\(\.romm-native-play,\.romm-btn-play,\.romm-native-install,\.romm-btn-download-idle\):is\(\.gpfocus,:focus-visible,:focus\)\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #FFFFFF 1\.5px/,
    "3.4.10: the same focus on both pages: crimson with the white line underneath, no lift, no ring");
});

test("3. the Favorite star is the first child of the AppButtons row, in the tree, also when a child component draws the row", () => {
  const view = load("coreGameView.ts");
  const star = { key: "core-favorite", props: {} };
  const row = { props: { className: "_AB x", children: [{ key: "cloud" }, { key: "cog" }] } };
  assert.equal(view.prependToRow({ props: { children: [row] } }, ["_AB"], star), "placed");
  assert.equal(JSON.stringify(row.props.children.map(child => child.key)), JSON.stringify(["core-favorite", "cloud", "cog"]), "reached first with the controller");
  assert.equal(view.prependToRow({ props: { children: [row] } }, ["_AB"], star), "present", "once");
  // The row drawn by a child component: the child's type is wrapped once (the same wrapper every render) and places it.
  function Buttons() { return { props: { className: "_AB", children: [{ key: "cloud" }] } }; }
  const output = { props: { children: [{ type: Buttons, props: {} }] } };
  assert.equal(view.placeInRow(output, ["_AB"], star), "deferred");
  const wrapped = output.props.children[0].type;
  assert.notEqual(wrapped, Buttons);
  assert.equal(wrapped[view.CORE_ROW_CHILD], Buttons);
  const drawn = wrapped({});
  assert.equal(JSON.stringify(drawn.props.children.map(child => child.key)), JSON.stringify(["core-favorite", "cloud"]));
  const again = { props: { children: [{ type: Buttons, props: {} }] } };
  view.placeInRow(again, ["_AB"], star);
  assert.equal(again.props.children[0].type, wrapped, "the same wrapper: React keeps the subtree");
  class Steam extends Component {}
  Steam.prototype.isReactComponent = {};
  const classes = { props: { children: [{ type: Steam, props: {} }] } };
  assert.equal(view.placeInRow(classes, ["_AB"], star), "missing", "class components are never wrapped");
  assert.equal(classes.props.children[0].type, Steam);
  assert.doesNotMatch(fullSheet(gameMaps).css, /core-favorite-btn[^{]*\{order:-1/, "no CSS reordering: drawn where it is reached");
  assert.match(source("coreGamePage.tsx"), /placeInRow\(out, classes, <CoreFavoriteButton key="core-favorite" appId=\{appId\} \/>\)/);
  assert.match(source("coreGamePage.tsx"), /coreNote\(`game-view:star:\$\{result\}`/, "a missing row is noted for the snapshot (3.3.15: every outcome, once)");
});

// ---- 4. Steam's game menu on Home ----

test("4. Options on a Steam game: the app's details are asked for first, then Steam's menu opens; each open is noted", async () => {
  const menu = load("coreGameMenu.ts");
  const later = [];
  const deps = (data, apps) => ({ store: { GetAppData: () => data }, apps, later: (run, ms) => later.push({ run, ms }) });
  assert.equal(await menu.ensureAppDetails(570, deps({ details: {} }, {})), "loaded", "already in: no wait");
  let registered = 0, unregistered = 0;
  const apps = { RegisterForAppDetails: (id, cb) => { registered = id; setTimeout(cb, 0); return { unregister: () => { unregistered++; } }; } };
  later.length = 0;
  const pending = menu.ensureAppDetails(570, deps(undefined, apps));
  await new Promise(resolve => setTimeout(resolve, 5));
  for (const item of later.filter(item => item.ms === 0)) item.run();
  assert.equal(await pending, "waited");
  assert.equal(registered, 570);
  assert.deepEqual(later.map(item => item.ms).filter(ms => ms > 0).sort((a, b) => a - b), [menu.DETAILS_WAIT_MS, menu.DETAILS_HOLD_MS], "a time limit, and the registration held under the menu");
  later.find(item => item.ms === menu.DETAILS_HOLD_MS).run();
  assert.equal(unregistered, 1, "released after a while");
  later.length = 0;
  const slow = menu.ensureAppDetails(570, deps(undefined, { RegisterForAppDetails: () => ({ unregister() {} }) }));
  later.find(item => item.ms === menu.DETAILS_WAIT_MS).run();
  assert.equal(await slow, "timeout", "the menu still opens after the limit");
  assert.equal(await menu.ensureAppDetails(570, deps(undefined, undefined)), "unavailable");
  // The menu export: the one naming createElement and the navigator, as HLTB's and SteamGridDB's patches find it.
  const navOnly = function a(e) { return { navigator: e }; };
  const real = function b(e) { return React.createElement(X, { navigator: e }); };
  const found = menu.steamGameMenu(filter => { const module = { navOnly, real, marker: function c() { return "().LibraryContextMenu"; } }; return filter(module.marker) ? module : undefined; }, true);
  assert.equal(found, real);
  const props = menu.gameMenuProps(570);
  assert.deepEqual(Object.keys(props), ["onMenuButton", "onMenuActionDescription"]);
  assert.match(source("coreGameMenu.ts"), /onMenuButton: \(event: any\) => \{ void openGameMenuWhenReady\(appid, event\); \}/);
  // 3.3.15: the same line, then what was really on screen (core3315 tests).
  assert.match(source("coreGameMenu.ts"), /const head = `\[Core\] Steam's game menu for \$\{id\}: \$\{opened \? "shown" : "not shown"\} \(details \$\{details\}/);
  assert.match(source("coreGameMenu.ts"), /note\(`open:\$\{id\}`, head\)/);
});

test("4. the Settings guard no longer floods the snapshot's notes: one key per document", () => {
  // 3.3.15: one key for all documents, written only when the pass's finding changes (core3315 tests).
  assert.match(source("coreUi.ts"), /coreNote\("settings-guard", `\[Core\] Settings guard: \$\{best\}`\)/);
  notes.clearCoreNotes();
  for (let second = 0; second < 30; second++) for (const doc of [0, 1, 2, 3]) notes.coreNote(`settings-guard:${doc}`, `[Core] Settings guard: doc ${doc}`);
  assert.equal(notes.coreNotes().length, 4, "four documents, four notes, however long Settings stays open");
});

// ---- 5 and 6. Decky's settings, the bright line, the routes ----

test("5. Decky's own settings: black page, rows on the Starfield (3.4.15, option B), raised with the crimson bar on focus, steel headers", () => {
  assert.equal(chrome.routePage("/routes/decky/settings/general"), "decky-settings");
  assert.equal(chrome.routePage("/decky/settings/plugins"), "decky-settings");
  // 3.3.15 (in-game review I9): Decky's store is a page of its own (a reader page), never its settings.
  assert.equal(chrome.routePage("/routes/decky/store"), "decky-store", "Decky's store is not its settings");
  assert.equal(chrome.routePage("/routes/settings/system"), "", "Steam's Settings keep their own rules");
  assert.equal(chrome.CORE_PAGE_ATTRIBUTE, styles.CORE_PAGE_ATTRIBUTE);
  const sheet = fullSheet({ gamepaddialog: { Field: "_GF" }, mainmenu: { Menu: "_MM" } });
  const css = part(sheet.css, "decky-settings");
  assert.ok(sheet.applied.includes("decky-settings"));
  assert.match(css, /\.DialogControlsSection:is\(\[data-core-page="decky-settings"\] \*\)[^{]*\{background-color:transparent/);
  assert.match(css, /\.DialogBody \._GF\._GF:not\(#core-ui-boost\):is\(\[data-core-page="decky-settings"\] \*\),[^{]*\.DialogBody \.Field:is\(\[data-core-page="decky-settings"\] \*\)\{background-color:transparent !important;[^}]*border-radius:var\(--core-r-control, 9px\)/);
  assert.match(css, /:is\(\[data-core-page="decky-settings"\] \*\):is\(\.gpfocus,\.gpfocuswithin,:focus-visible\)[^{]*\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
  assert.match(css, /\.DialogControlsSectionHeader:is\(\[data-core-page="decky-settings"\] \*\)\{color:#D6DCE4 !important;letter-spacing:0\.1em !important;text-transform:uppercase/);
  assert.doesNotMatch(css, /outline:\s*[1-9]/, "no ring");
  // 3.3.15 (in-game I4, I5): a game's overlay document reads its own route; every other document Steam's main route.
  assert.match(source("coreUi.ts"), /const page = routePage\(overlayDoc \? read\(\(\) => String\(doc\.location\?\.pathname \?\? ""\)[^;]*: read\(\(\) => deps\.route\?\.\(\)\)\);/);
});

test("5. no light line under the top bar at rest: the search field's underline shows only with focus", () => {
  const sheet = fullSheet({ header: { Header: "_HdH" }, searchbar: { SearchFieldBackground: "_SFB" }, mainmenu: { Menu: "_MM" } });
  for (const id of ["search-field", "search-pages"]) {
    const css = part(sheet.css, id);
    assert.ok(css, id);
    assert.doesNotMatch(css, /inset 0 -1px 0 #D6DCE4/, `${id}: no resting steel line`);
    // 3.4.10: no strip at all; the focused field is the standard's FOCUS_UNDER (grey, the crimson line underneath).
    assert.match(css, /::after\{content:none !important;display:none !important\}/, `${id}: no line at rest`);
    assert.match(css, /:focus-within,[^{]*\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px/, `${id}: the line underneath with focus`);
    assert.doesNotMatch(css, /inset 0 -2px 0 #E0314A/, `${id}: never the full width`);
  }
});

// ---- 6. What the "settings" and "unrecognised-page" snapshots recorded ----

test("6. the unrecognised-page snapshot records the page itself, not Home's nav root mounted under it", () => {
  const with_ = styles.targetSelectors({ gamepadui: { BasicHome: "_BH" } }, "fallbackPage", true);
  assert.equal(JSON.stringify(with_), JSON.stringify(["html[data-core-fallback] [data-react-nav-root]:not(._BH)", "html[data-core-fallback] [data-react-nav-root]"]));
  const without = styles.targetSelectors({}, "fallbackPage", true);
  assert.equal(JSON.stringify(without), JSON.stringify(["html[data-core-fallback] [data-react-nav-root]"]), "no Home map: as before");
  // 161554 was Decky's settings (now "decky-settings"), 161749 Steam's Settings: both routes are styled.
  assert.equal(chrome.routePage("/routes/decky/settings/developer"), "decky-settings");
  assert.equal(chrome.routeHead("/routes/settings"), "settings");
  assert.equal(chrome.needsFallback("/routes/media/grid"), true, "Steam's Media page (noted at 16:18:03) gets the base look");
});

// ---- 7. The in-game Steam menu ----

test("7. in a game the icon column is drawn above the game's column in every state; nothing in it moves on focus or hover", () => {
  const maps = { mainmenu: { Menu: "_MM", Item: "_MI", ItemIcon: "_MII", NavigationColumn: "_NC", NavigationBox: "_NB", AppColumn: "_AC", AppColumnContent: "_ACC", FocusedColumn: "_FC", NavColumnFocused: "_NCF" } };
  const css = part(fullSheet(maps).css, "ingame-menu");
  // A layout fixture (the TV photo, Persona 3 Reload, 1348 px): the icon column 0..64, the game's column from 40, the
  // icons centred at 32. Its z-order is read from the sheet for each state Steam puts the columns in.
  const zOf = (selector) => Number(css.match(new RegExp(`${selector}\\{position:relative !important;z-index:(\\d+)`))?.[1]);
  const nav = zOf("_NC\\._NC:not\\(#core-ui-boost\\),html\\[data-core-ui\\] \\._NB\\._NB:not\\(#core-ui-boost\\)");
  const app = zOf("_AC\\._AC:not\\(#core-ui-boost\\),html\\[data-core-ui\\] \\._ACC\\._ACC:not\\(#core-ui-boost\\)");
  assert.equal(nav, styles.INGAME_LAYERS.nav); assert.equal(app, styles.INGAME_LAYERS.app);
  const layout = { icon: { x: 32 }, columns: [{ id: "nav", from: 0, to: 64, z: nav }, { id: "app", from: 40, to: 1348, z: app }] };
  for (const state of ["resting", "a game row focused", "a game row hovered", "the panel animating in"]) {
    // Steam's state classes (FocusedColumn, NavColumnFocused, hover) carry no z-index of Core's: the order holds.
    assert.doesNotMatch(css, /_FC\._FC:not\(#core-ui-boost\)[^{]*\{[^}]*z-index/, `${state}: FocusedColumn marks either column, never layered`);
    const top = layout.columns.filter(c => layout.icon.x >= c.from && layout.icon.x < c.to).sort((a, b) => b.z - a.z)[0];
    assert.equal(top.id, "nav", `${state}: the icons are whole`);
  }
  // 3.3.15 (I2, second pass): Steam moves its own rows; Core sets no transform or margin in the icon column.
  assert.doesNotMatch(css, /_NC\._NC:not\(#core-ui-boost\) \._MI\._MI:not\(#core-ui-boost\)[^{]*\{[^}]*(transform|margin-left)/);
  assert.match(css, /_NC\._NC:not\(#core-ui-boost\),html\[data-core-ui\] \._NB\._NB:not\(#core-ui-boost\)\{position:relative !important;z-index:3 !important;overflow:visible !important\}/);
});

// ---- 8. The weather while a game runs ----

test("8. the weather reading leaves the top bar on the date's own signal (Steam's Quick Access header) and comes back", () => {
  assert.equal(styles.IN_GAME_HEADER_TITLE.test("QuickAccess_uid2"), true);
  assert.equal(styles.IN_GAME_HEADER_TITLE.test("QuickAccess"), true);
  assert.equal(styles.IN_GAME_HEADER_TITLE.test("Steam Big Picture Mode"), false);
  assert.equal(styles.IN_GAME_HEADER_TITLE.test("QuickAccessory"), false);
  // The date script's own test, in main.py: the two stay the same signal.
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  // 3.3.15 (variant A): the same title test, now inside gameRunning() (the time alone in a game).
  assert.ok(main.includes("if (/^QuickAccess(?:_|$)/.test(document.title || '')) return true;"));
  assert.equal(String(styles.IN_GAME_HEADER_TITLE), "/^QuickAccess(?:_|$)/");
  const css = part(fullSheet({ mainmenu: { Menu: "_MM" } }).css, "weather-in-game");
  assert.equal(css, "/* weather-in-game */html[data-core-ui] #decky-weather-topbar-badge:is([data-core-in-game-header] *),html[data-core-ui] :has(> .decky-weather-topbar-temp):is([data-core-in-game-header] *),html[data-core-ui] :has(> .decky-weather-topbar-icon):is([data-core-in-game-header] *){display:none !important}");
  assert.doesNotMatch(css, /43|°/, "never by its text");
  const code = source("coreUi.ts");
  assert.match(code, /const inGameHeader = IN_GAME_HEADER_TITLE\.test\(String\(doc\.title \?\? ""\)\);/);
  assert.match(code, /toggleAttribute\(CORE_IN_GAME_HEADER_ATTRIBUTE, inGameHeader\)/, "set and removed with the header: back when the game ends");
});

// ---- 10. The Steam menu closing ----

test("10. the Steam menu's outer wrapper is black only in the menu's own window, never in Big Picture's main window", () => {
  const css = part(fullSheet({ mainmenu: { Menu: "_MM", Container: "_MC", MainMenuEmbedded: "_MME" } }).css, "menu-panel");
  assert.match(css, /_MC\._MC:not\(#core-ui-boost\):not\(\[data-core-wide\]\):not\(\[data-core-main-window\] \*\):has\(\._MM\._MM:not\(#core-ui-boost\):is\(\.gpfocuswithin\)\),[^{]*_MME\._MME:not\(#core-ui-boost\):not\(\[data-core-wide\]\):not\(\[data-core-main-window\] \*\):has\(\._MM\._MM:not\(#core-ui-boost\):is\(\.gpfocuswithin\)\)\{background-color:#000000/);
  // The close sequence: open (popup 240 px over the main window), closing (Steam slides the wrapper out), closed. The main
  // window's wrapper is never painted, so nothing of Core's is left behind while Steam animates it away.
  const screen = 1348;
  for (const [phase, width] of [["open", 855], ["closing", 600], ["closed", 0]]) {
    assert.equal(styles.isMainWindow(screen, screen), true, `${phase}: Big Picture's window is the main window`);
    assert.equal(styles.isMainWindow(240, screen), false, `${phase}: the menu's own window is not`);
    assert.equal(styles.isWideWrapper(width, screen), false, `${phase}: a ${width} px wrapper is not wide, so only the window test keeps it clear`);
  }
  assert.match(source("coreUi.ts"), /const main = isMainWindow\(Number\(doc\.defaultView\?\.innerWidth\) \|\| 0, screenWidth\);/);
});

// ---- 11. The avatar ring ----

test("11. the avatar: a 32 px circle clipped on the picture, no box around it, the ring centred, arc and pip outside it", () => {
  const css = part(fullSheet({ header: { Header: "_H" }, mainmenu: { Menu: "_MM" } }).css, "avatar-ring");
  const R = styles.AVATAR_RING;
  assert.match(css, /:is\(\.Panel,\.Focusable,button,div\):has\(\.avatarHolder\)[^{]*\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;outline:none !important;border:0 !important/, "no light box, frame or focus box");
  assert.match(css, /\.avatarHolder :is\(img,picture,video\)\{position:absolute !important;inset:0 !important;width:100% !important;height:100% !important;[^}]*border-radius:50% !important;object-fit:cover !important;[^}]*clip-path:circle\(50% at 50% 50%\)/, "the picture clipped to the circle");
  assert.doesNotMatch(css, /\.avatarHolder\{[^}]*overflow:hidden/, "the holder does not clip: the arc and the pip stay whole");
  // 3.3.15 (Home review F3/F4): everything inside the 32 px box: a 2 px border ring around a 28 px picture, the arc on
  // the ring, the pip ending on the 40 px bar's bottom edge; focus turns the ring crimson, no lift.
  assert.equal(R.sizePx - 2 * R.widthPx, R.pictureVisiblePx);
  assert.ok(4 + R.widthPx + R.pictureVisiblePx + R.pipBelowPx <= 40, "the pip ends inside the bar");
  assert.match(css, new RegExp(`border:${R.widthPx}px solid var\\(--core-event-ring, #1A1D21\\) !important;outline:none`));
  assert.match(css, /\[data-core-avatar-arc\]\{position:absolute !important;inset:-2px/);
  assert.match(css, /\.avatarHolder::before\{[^}]*bottom:-6px/, "the pip below");
  assert.match(css, /:where\(\[data-core-listening\] [\s\S]*?\.avatarHolder\)\{border-color:#E0314A !important/, "Jarvis: the same ring, crimson");
  assert.match(css, /:is\(\.gpfocus,:focus-visible\):has\(\.avatarHolder\) \.avatarHolder[^{]*\{translate:none !important;transform:none !important;outline:none !important;border-color:#E0314A/, "focus: no lift, the ring crimson");
});

// ---- 12. Steam's battery indicator ----

test("12. Steam's controller battery indicator (3.3.15: hidden whenever Core UI is on) and the pip's level", () => {
  const ring = load("coreAvatarRing.ts");
  assert.equal(ring.AVATAR_BATTERY_KNOWN_ATTRIBUTE, styles.AVATAR_BATTERY_KNOWN_ATTRIBUTE);
  assert.equal(ring.batteryKnown([{ nBatteryLevel: 80 }]), true);
  assert.equal(ring.batteryKnown([{ nBatteryLevel: -1 }, {}]), false, "unknown: Steam's indicator stays");
  assert.equal(ring.batteryKnown([]), false, "no controller: stays");
  const built = styles.headerBatteryCss({ header: { Header: "_H", ControllerBattery: "_CB", BatteryIcon: "_BI", Clock: "_C" } });
  assert.equal(JSON.stringify(built.keys), JSON.stringify(["BatteryIcon", "ControllerBattery"]), "by the header map's own keys");
  // 3.3.15 (Home review F5): no longer gated on the pip (whose level never arrived): hidden whenever Core UI is on.
  assert.match(built.css, /\._H \.Focusable:has\(\._BI\):not\(:has\(\.Focusable\)\):not\(:has\(\.avatarHolder\)\):not\(:has\(input\)\)[,{]/);
  assert.doesNotMatch(built.css, /data-core-battery-known/);
  assert.doesNotMatch(built.css, /_C\b/, "the clock is never matched");
  assert.equal(styles.headerBatteryCss({ header: { Header: "_H", Clock: "_C" } }), undefined, "no such key: nothing hidden");
  // Both branches through the controller list.
  const attrs = new Map();
  const root = { getAttribute: k => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k), hasAttribute: k => attrs.has(k), style: { setProperty() {}, removeProperty() {} },
    ownerDocument: { querySelector: () => null }, querySelector: () => null };
  let listener;
  const host = { SteamClient: { Input: { RegisterForControllerListChanges: cb => { listener = cb; return { unregister() {} }; } } }, setInterval: () => 1, clearInterval() {} };
  const stop = ring.installAvatarRing(host, () => [{ documentElement: root }], () => false);
  listener([{ nControllerIndex: 0, nBatteryLevel: 55 }]);
  assert.equal(attrs.get(ring.AVATAR_BATTERY_KNOWN_ATTRIBUTE), "1", "known");
  // 3.3.15: a level is forgotten when its controller leaves the list (the list carries no level of its own on Steam).
  listener([{ nControllerIndex: 1 }]);
  assert.equal(attrs.has(ring.AVATAR_BATTERY_KNOWN_ATTRIBUTE), false, "its controller gone: unknown again");
  stop();
  const sheet = fullSheet({ header: { Header: "_H", ControllerBattery: "_CB" }, mainmenu: { Menu: "_MM" } });
  assert.ok(sheet.applied.includes("header-battery"));
});

const React = fakeReact;
const X = function X() {};
