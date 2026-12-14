import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15 (docs/eternal/CORE-UI.md, "Next build: Home review"): the Home and Library reviews of the 3.3.14
// TV snapshots and photos. The top bar (avatar ring, Jarvis's orb, Steam's battery and network icons, the black band
// behind it), the footer and the tab rows, Home's screen two, the power menu, Options on Steam games, the Achievements
// and Club tabs as redrawn, the Library's tiles, and the snapshot's own tooling. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const ELEMENT = Symbol.for("test.element");
const fakeReact = {
  Fragment: Symbol.for("test.fragment"), Component: class { constructor(props) { this.props = props; } },
  createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
};
const shown = [];
const fakeDfl = {
  Menu: function Menu() {}, MenuItem: function MenuItem() {},
  showContextMenu: (element, target) => { shown.push({ element, target }); return { Hide() {} }; },
};
const cache = new Map();
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./decky": "__decky", "./coreNotes": "coreNotes.ts", "./coreChromeState": "coreChromeState.ts",
  "./coreHomePages": "coreHomePages.ts", "./coreHomeLocale": "coreHomeLocale.ts", "./coreAvatarRing": "coreAvatarRing.ts" };
const sandboxWindow = {};
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl, toaster: { toast() {} } };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, queueMicrotask, console: { ...console, info: () => {}, warn: () => {}, debug: () => {} },
    encodeURIComponent, decodeURIComponent, Symbol, Function, Error, TypeError, globalThis: sandboxWindow, window: sandboxWindow, document: { getElementById: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null } });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const styles = load("coreUiStyles.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const sheet = maps => styles.buildCoreUiCssSource(maps, {});
const header = { Header: "_H", Clock: "_C" };

// ---- The top bar ----

test("F3/F4/P4: the avatar's ring lies inside its box, focus turns it crimson and brightens, no lift; Steam's status strip hidden", () => {
  const css = part(sheet({ header, mainmenu: { Menu: "_MM" } }).css, "avatar-ring");
  const R = styles.AVATAR_RING;
  assert.deepEqual([R.sizePx, R.widthPx, R.pictureVisiblePx, R.focusBrightness], [32, 2, 28, 1.12]);
  // The bar is 40 px; the box starts 4 px down. Ring, picture and pip all end inside it.
  assert.ok(4 + R.sizePx <= 40 && 4 + R.widthPx + R.pictureVisiblePx + R.pipBelowPx <= 40);
  assert.match(css, /\.avatarHolder\{[^}]*border:2px solid var\(--core-event-ring, #1A1D21\) !important;outline:none !important;translate:none !important;transform:none/);
  assert.doesNotMatch(css, /outline:2px|outline-offset:2px|translate:0 -2px/, "no outline ring, no lift");
  assert.match(css, /\.avatarHolder:is\(\.gpfocus,:focus-visible\)\{translate:none !important;transform:none !important;outline:none !important;border-color:#E0314A/, "focus: crimson ring");
  assert.doesNotMatch(css, /:is\(img,picture,video\)\{filter:brightness/, "3.4.10: the ring alone marks the avatar (the tile form), no brightening");
  assert.match(css, /\.avatarStatus\{display:none !important\}/, "Steam's online strip");
  assert.match(css, /\.Focusable:is\(\.gpfocus,:focus-visible\):not\(input\):not\(:has\(input\)\):not\(:has\(\.avatarHolder\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px[^}]*transform:none !important;translate:none !important/,
    "3.4.10: every top-bar item is the standard's plate with the line underneath, never a lift (a lift leaves the clipped bar)");
  assert.match(css, /:has\(\.avatarHolder\)[^{]*\{[^}]*color:#D6DCE4 !important\}/, "no salmon persona colour on the account button");
});

test("F6: Jarvis's orb is hidden while Jarvis is idle; shown busy or with an answer ready", () => {
  const css = part(sheet({ header }).css, "jarvis-orb");
  assert.match(css, /#core-jarvis-orb:not\(\[data-state="busy"\]\):not\(\[data-state="ready"\]\)\{display:none !important\}/);
  assert.match(css, /\[data-state="busy"\]\{[^}]*animation:core-jarvis-pulse/);
});

test("F5/P10: Steam's controller indicator is hidden whatever the pip knows; the network icon only while online and ordinary", () => {
  const maps = { header: { ...header, ControllerBatteryIndicator: "_CBI", BatteryIcon: "_BI", NetworkStatus: "_NS", NetworkOffline: "_NO" }, mainmenu: { Menu: "_MM" } };
  const css = sheet(maps).css;
  const battery = part(css, "header-battery");
  assert.match(battery, /:has\(\._BI\):not\(:has\(\.Focusable\)\):not\(:has\(\.avatarHolder\)\):not\(:has\(input\)\)[,{]/);
  assert.doesNotMatch(battery, /data-core-battery-known/, "no longer waits for the pip");
  const network = styles.headerNetworkCss(maps);
  assert.deepEqual([...network.keys], ["NetworkStatus"]);
  assert.deepEqual([...network.problems], ["NetworkOffline"]);
  assert.match(network.css, /\.Focusable:has\(\._NS\)[^{]*:not\(:has\(\._NO\)\):is\(\[data-core-net-ok\] \*\)\{display:none !important\}/, "never while offline or showing a problem");
  assert.equal(styles.headerNetworkCss({ header }), undefined, "no network key: the globe stays as Steam draws it");
  assert.ok(sheet(maps).applied.includes("header-network"));
  assert.equal(styles.CORE_NET_OK_ATTRIBUTE, "data-core-net-ok");
  // Re-detected on every pass (a restarted Steam is noted again), with the resolved classes and the pip's state.
  const ui = source("coreUi.ts");
  assert.match(ui, /coreNote\("header-battery", `\[Core\] top bar: battery keys \$\{battery\.keys\.join\(", "\)\} = \$\{battery\.selectors\.join\(" "\)\}; Steam's indicator \$\{/);
  assert.match(ui, /pip \$\{pip \? `\$\{pip\.registered \? "battery messages registered" : "no battery messages"\}, source \$\{pip\.source\}/);
  assert.match(ui, /noteTopBar\(doc, current\.maps\);/);
});

test("F5: the pip reads Steam's battery messages (the controller list has no level); the first message's keys are kept", () => {
  const ring = load("coreAvatarRing.ts");
  assert.deepEqual(JSON.parse(JSON.stringify(ring.batteryUpdates({ nControllerIndex: 2, flBatteryLevel: 0.15 }))), [{ index: "2", level: 15 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(ring.batteryUpdates([{ unControllerIndex: 1, nBatteryLevel: 80 }, { nControllerIndex: 3, nBatteryLevel: 3700 }]))), [{ index: "1", level: 80 }], "millivolts are not a level");
  assert.deepEqual(JSON.parse(JSON.stringify(ring.batteryUpdates({ eControllerType: 2 }))), [], "no level: nothing");
  const attrs = new Map();
  const root = { getAttribute: k => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k), hasAttribute: k => attrs.has(k), style: { setProperty() {}, removeProperty() {} },
    ownerDocument: { querySelector: () => null }, querySelector: () => null };
  let battery, list;
  const host = { setInterval: () => 1, clearInterval() {}, SteamClient: { Input: {
    RegisterForControllerBatteryChanges: cb => { battery = cb; return { unregister() {} }; },
    RegisterForControllerListChanges: cb => { list = cb; return { unregister() {} }; } } } };
  const stop = ring.installAvatarRing(host, () => [{ documentElement: root }], () => false);
  assert.equal(ring.avatarBatteryReport().registered, true);
  battery({ nControllerIndex: 0, nBatteryLevel: 12, eBatteryState: 1 });
  assert.equal(attrs.get(ring.AVATAR_BATTERY_KNOWN_ATTRIBUTE), "1");
  assert.equal(attrs.get(ring.AVATAR_BATTERY_ATTRIBUTE), "1", "low: the pip shows");
  const report = ring.avatarBatteryReport();
  assert.deepEqual([...report.firstKeys], ["eBatteryState", "nBatteryLevel", "nControllerIndex"]);
  assert.equal(report.source, "battery-changes");
  list([{ nControllerIndex: 0, strName: "Steam Controller" }]);
  assert.equal(attrs.get(ring.AVATAR_BATTERY_ATTRIBUTE), "1", "the list carries no level: the level stays");
  list([{ nControllerIndex: 5 }]);
  assert.equal(attrs.has(ring.AVATAR_BATTERY_KNOWN_ATTRIBUTE), false, "its controller gone: forgotten");
  stop();
});

test("P1/L8: black bands that fade, drawn with the one allowed mask: behind the scrolled top bar, the Library's footer and tab row", () => {
  const maps = { header, footer: { BasicFooter: "_F" }, library: { GamepadLibrary: "_L" }, tabbedpage: { TabRow: "_TR", Tab: "_T" }, mainmenu: { Menu: "_MM" } };
  const css = part(sheet(maps).css, "chrome-backing");
  const B = styles.CORE_BACKING;
  assert.match(css, /\[data-core-ui-header="backed"\]::before[^{]*\{[^}]*background-color:#000000 !important;[^}]*height:72px !important;-webkit-mask-image:linear-gradient\(180deg, #000000 56%, transparent 100%\)/);
  // 3.4.19 (W21): the Library's footer takes the game pages' fade (game-footer-fade) instead of this band.
  assert.doesNotMatch(css, /body:has\(\._L\._L:not\(#core-ui-boost\)\) \._F\._F:not\(#core-ui-boost\)::before/, "no band on the Library's footer");
  assert.match(part(sheet(maps).css, "game-footer-fade"), /body:has\(\._L\._L:not\(#core-ui-boost\)\) \._F\._F:not\(#core-ui-boost\)::before\{content:""[^}]*background-image:linear-gradient\(180deg, transparent 0%, rgba\(0,0,0,0\.92\) 45%, #000 100%\)/, "the Library's footer fade");
  assert.match(css, /\._TR\._TR:not\(#core-ui-boost\)::after\{[^}]*top:100% !important;height:16px/, "a soft edge under the Library's tab row");
  assert.match(css, /\[data-core-library-scroller\]\{padding-bottom:72px !important;scroll-padding-bottom:72px/, "the last row clears the hints");
  assert.deepEqual([B.barPx, B.fadePx, B.footerFadePx, B.tabFadePx, B.gridClearPx], [40, 32, 48, 16, 72]);
  assert.match(css, /body:has\(\[data-core-home-one\]\):not\(:has\(\[data-core-ui-header="backed"\]\)\) \._F\._F:not\(#core-ui-boost\)\[data-core-ui-host\] > canvas\[data-core-ui-stars\]\{visibility:hidden/, "I1: no footer stars over screen one's hero");
  assert.doesNotMatch(part(sheet(maps).css, "chrome-header"), /#000000/, "the bar itself stays clear");
  const ui = load("coreUi.ts");
  assert.equal(ui.headerState(true, true), "hidden");
  assert.equal(ui.headerState(false, true), "backed");
  assert.equal(ui.headerState(false, false), "");
  assert.match(source("coreUi.ts"), /const scrolled = homeScrolled\(doc, watch\);\n\s*applyHeader\(doc, dom, hidden, !hidden && scrolled\);/);
});

test("I3/I4/I5/N1/N2/N4/L7: steel text, square hints, one glyph size, one left edge; the clock steel", () => {
  const css = sheet({ header, footer: { BasicFooter: "_F" }, gamepadui: { BasicHome: "_BH" }, mainmenu: { Menu: "_MM" } }).css;
  const footer = part(css, "chrome-footer");
  assert.match(footer, /\._F\._F:not\(#core-ui-boost\)\{color:#D6DCE4 !important;padding-left:0/);
  assert.match(footer, /> :not\(canvas\)\{margin-left:min\(var\(--core-edge, 3\.33vw\), 15vw\) !important;margin-right:min\(var\(--core-edge, 3\.33vw\), 15vw\)/);
  assert.match(footer, /> :not\(canvas\) > div::after\{border-radius:0/);
  assert.match(footer, /> div > div:first-child \*\{transform:none !important;scale:none/);
  assert.match(part(css, "chrome-header"), /\._C\._C:not\(#core-ui-boost\)\{color:#D6DCE4/);
  assert.match(part(css, "chrome-header"), /decky-weather-topbar-temp[^{]*\{color:#D6DCE4/);
  assert.match(part(css, "home-page"), /color:#D6DCE4/);
  const pages = load("coreHomePages.ts");
  assert.equal(styles.CORE_HOME_INSET_VW, pages.HOME_ROW.insetVw);
  assert.deepEqual([styles.CORE_TILE_FOCUS.liftPx, styles.CORE_TILE_FOCUS.barPx], [pages.HOME_ROW.liftPx, pages.HOME_ROW.focusBarPx]);
  const ui = load("coreUi.ts");
  assert.equal(ui.libraryEdge([{ left: 52.4, width: 150, height: 225 }, { left: 260, width: 150, height: 225 }, undefined, { left: 0, width: 0, height: 0 }]), 52);
  assert.equal(ui.libraryEdge([]), undefined);
  // 3.3.15 (B1, snapshots 002401/002408: RB wrapped to All Games): a tile off screen during Steam's tab slide (-220 px)
  // and the next at 595 px made 595 the edge, so the footer's hints (margins on both sides) collapsed into a column and
  // the tab row slid off screen. Only tiles wholly on screen count, and an edge past 15% of the screen is refused.
  assert.equal(ui.libraryEdge([{ left: -220, width: 172, height: 258 }, { left: 595, width: 172, height: 258 }], 1348), undefined);
  assert.equal(ui.libraryEdge([{ left: 1300, width: 172, height: 258 }, { left: 94, width: 172, height: 258 }], 1348), 94, "a tile past the right edge does not count");
  assert.equal(ui.LIBRARY_EDGE_MAX_SHARE, 0.15);
  assert.match(source("coreUi.ts"), /\} \}\), Number\(doc\.defaultView\?\.innerWidth\) \|\| 0\);/);
});

test("I2/P3/N4, L3/L6: both tab rows: the open name white, Core's L1 / R1 keys beside the names, Steam's pills hidden", () => {
  const maps = { header, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" }, library: { GamepadLibrary: "_L" }, gamepadui: { BasicHome: "_BH" }, mainmenu: { Menu: "_MM" } };
  const css = sheet(maps).css;
  const K = styles.CORE_PAGE_KEY;
  for (const id of ["home-tabs", "library-tabs"]) {
    const rule = part(css, id);
    assert.match(rule, /_S[^{]*_TT[^{]*\{color:#FFFFFF !important\}/, `${id}: the open tab's name white`);
    assert.match(rule, /> :has\(> img:only-child\)\{display:none/, `${id}: Steam's L1 / R1 pictures hidden`);
    // 3.4.19 (W14b, W20b, W23): no row draws L1 / R1 keys (the bumpers still switch tabs).
    assert.doesNotMatch(rule, /content:"L1"|content:"R1"/, `${id}: no keys`);
    if (id === "library-tabs") continue;
    assert.match(rule, /margin-left:0 !important;margin-right:0/, `${id}: tabs edge to edge`);
  }
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, new RegExp(`\\.core-pages \\.core-key\\{[^}]*height:${K.heightPx}px;padding:0 ${K.padPx}px;border:${K.borderPx}px solid #9AA4AE;font-size:${K.fontPx}px`), "screen one's keys: the same look");
  assert.match(screen, /\.core-pages \.core-page\{[^}]*font-size:12px/, "the page names on Core's 12 px size");
});

test("P2/I6/P7/P9: screen two is a screen tall; the focused tile lifts with Core's focus (3.4.8: the ring); Consoles' recently played tiles one size", () => {
  const css = sheet({ header, gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_GTP", Tab: "_T" }, mainmenu: { Menu: "_MM" } }).css;
  assert.match(part(css, "home-layers"), /\{min-height:100vh !important\}/);
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, /\.core-two\{position:relative;box-sizing:border-box;[\s\S]{0,80}min-height:100vh\}/);
  // 3.4.15 (items 3, 29): no ring and no lift; the short crimson line inside the art (the focused tile's ::after).
  // 3.4.19 (W12): the shared cover-focus rule (its bar the tile's ::after).
  assert.match(screen, /\$\{coverFocusCss\("\.core-row \.core-tile", \["\.core-row \.core-tile\.gpfocus"/);
  assert.doesNotMatch(screen, /box-shadow:\$\{HOME_TILE_RING\}/);
  assert.match(screen, /\.core-two \.core-tile\{flex:0 0 auto;height:\$\{R\.twoTileVh\}vh;width:auto;aspect-ratio:2\/3/);
  assert.equal(load("coreHomePages.ts").HOME_ROW.focusBarPx, 4);
});

test("LP1/IMPROVE 1: a Library tile lifts with Core's focus ring (3.4.8); every tile one 2:3 box, the cover letterboxed", () => {
  const css = part(sheet({ header, library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" }, mainmenu: { Menu: "_MM" } }).css, "capsule-focus");
  assert.match(css, /_L\._L:not\(#core-ui-boost\) \._B\._B:not\(#core-ui-boost\)\{position:relative !important;aspect-ratio:2 \/ 3 !important;background-color:#000000/);
  assert.match(css, /\._B:not\(#core-ui-boost\) img\{object-fit:contain/);
  // 3.4.15 (items 3, 7): no ring, no lift; the short line inside the cover's bottom edge.
  assert.match(css, /:focus-within\)\{outline:none !important;outline-offset:0 !important;filter:none !important;animation:none !important;box-shadow:none !important;translate:none !important\}/);
  // 3.4.19 (W12): the Kinetic Dock bar scales in on the focused cover.
  assert.match(css, /:focus-within\)::after\{transform:translateX\(-50%\) scaleX\(1\) !important;opacity:1 !important\}/);
});

test("P8/I7/N6: the power menu as tall as its rows; every row steel", () => {
  const css = part(sheet({ header, contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI", BasicContextMenuHeader: "_CH", Destructive: "_D" }, mainmenu: { Menu: "_MM" } }).css, "power-menu");
  assert.match(css, /height:auto !important;min-height:0 !important;padding-top:6px !important;padding-bottom:6px/, "3.4.8: tighter");
  assert.match(css, /\._CI\._CI:not\(#core-ui-boost\)\._D\._D:not\(#core-ui-boost\)\{color:#D6DCE4/);
});

test("search: the same field on every page, Home included: no fill at rest (3.3.17), at most 320 px, steel", () => {
  const css = sheet({ header, mainmenu: { Menu: "_MM" } }).css;
  assert.doesNotMatch(part(css, "home-pages"), /input\)\{display:none/);
  assert.match(part(css, "search-field"), /background-color:transparent !important;[^}]*max-width:320px !important;color:#D6DCE4/);
});

// ---- F1: Options on Steam games ----

test("F1: Options checks what is really on screen, notes where, and opens Core's own menu when Steam's never appears", async () => {
  const menu = load("coreGameMenu.ts");
  const row = (w = 200, h = 40) => ({ getBoundingClientRect: () => ({ width: w, height: h }), closest: () => null });
  const focused = { closest: sel => sel === menu.MENU_ROW ? {} : null };
  const doc = (title, rows, active) => ({ title, querySelectorAll: sel => sel === menu.MENU_ROW ? rows : [], activeElement: active });
  let seen = menu.menusOnScreen([doc("Steam Big Picture Mode", [row(), row(), row(0, 0)], focused), doc("Menu", [], null)]);
  assert.equal(seen.rows, 2); assert.equal(seen.focused, true);
  assert.equal(menu.describeSeen(seen), "2 row(s) in Steam Big Picture Mode (2), focus inside");
  assert.equal(menu.describeSeen(menu.menusOnScreen([doc("x", [], null)])), "no menu on screen");
  // A Steam game whose menu never appears: Core's own menu is shown at the first check, and the note says so.
  sandboxWindow.appStore = { GetAppOverviewByAppID: id => ({ appid: id, display_name: "Persona 3 Reload" }) };
  sandboxWindow.appDetailsStore = { GetAppData: () => ({ details: {} }) };
  menu.steamGameMenu(filter => { const module = { m: function a() { return "().LibraryContextMenu"; }, r: function b(e) { return React.createElement(X, { navigator: e }); } }; return filter(module.m) ? module : undefined; }, true);
  menu.setGameMenuDocuments(() => [doc("Steam Big Picture Mode", [], null)]);
  const timers = [];
  shown.length = 0;
  const notes = load("coreNotes.ts");
  notes.clearCoreNotes();
  const opened = await menu.openGameMenuWhenReady(2161700, { currentTarget: { ownerDocument: undefined } }, (run, ms) => timers.push({ run, ms }));
  assert.equal(opened, true);
  assert.deepEqual(timers.map(t => t.ms), [...menu.MENU_CHECKS_MS]);
  assert.equal(shown.length, 1, "Steam's menu handed to showContextMenu");
  timers[0].run();
  assert.equal(shown.length, 2, "absent at 300 ms: Core's own menu");
  assert.equal(shown[1].element.type, fakeDfl.Menu);
  timers[1].run();
  const line = notes.coreNotes().find(n => n.key === "game-menu:seen:2161700")?.text ?? "";
  assert.match(line, /shown \(details loaded, menu found\); at 300 ms: no menu on screen; Core's own menu shown instead; at 1\.2 s: no menu on screen/);
  // A menu that appeared and then went: "closed".
  timers.length = 0; shown.length = 0;
  let rows = [row()];
  menu.setGameMenuDocuments(() => [doc("Steam Big Picture Mode", rows, null)]);
  await menu.openGameMenuWhenReady(570, {}, (run, ms) => timers.push({ run, ms }));
  timers[0].run(); rows = []; timers[1].run();
  assert.equal(shown.length, 1, "no fallback when Steam's menu was there");
  assert.match(notes.coreNotes().find(n => n.key === "game-menu:seen:570")?.text ?? "", /at 300 ms: 1 row\(s\) in Steam Big Picture Mode \(1\), focus elsewhere; at 1\.2 s: closed/);
});
const React = fakeReact;
const X = function X() {};

// ---- The Achievements tab (HomeAchievementsV2) ----

test("Achievements v2: five closest (Steam and RetroAchievements), six recent, this month counted once, the model keeps it", () => {
  const ach = load("coreAchievements.ts");
  assert.equal(ach.CLOSEST_LIMIT, 5); assert.equal(ach.RECENT_LIMIT, 6);
  const now = Date.UTC(2026, 10, 29, 12) ;
  const at = (d) => Math.floor(Date.UTC(2026, 10, d, 12) / 1000);
  const unlocks = [{ source: "steam", name: "A", game: "G", appId: 1, at: at(2) }, { source: "steam", name: "A", game: "G", appId: 1, at: at(2) },
    { source: "ra", name: "B", game: "H", at: at(28) }, { source: "steam", name: "Old", game: "G", appId: 1, at: Math.floor(Date.UTC(2026, 9, 30, 12) / 1000) }];
  assert.equal(ach.monthUnlocks(unlocks, now), 2, "this month only, each once");
  const model = JSON.parse(JSON.stringify(ach.storedModel({ recent: [], closest: [], month: 12 })));
  assert.equal(model.month, 12);
  assert.equal(ach.storedModel({ recent: [], closest: [] }).month, undefined);
  const tab = source("CoreAchievementsTab.tsx");
  assert.match(tab, /\.core-ach-cards\{display:grid;grid-template-columns:repeat\(\$\{CLOSEST_LIMIT\},minmax\(0,1fr\)\)/);
  assert.match(tab, /\.core-ach-card\{position:relative;height:\$\{L\.cardVh\}vh;box-sizing:border-box;background:#1A1D21;border-radius:8px;/, "gunmetal cards on the panel radius (3.4.6)");
  assert.match(tab, /\.core-ach-track\{margin-top:12px;height:\$\{L\.trackPx\}px;background:#3A4048 !important;background-image:none !important;border-radius:999px;overflow:hidden\}/, "gunmetal track, never Steam's blue (3.4.8: raised, a pill)");
  // 3.3.15 (Vonn's review): nothing over a cover; the source is a chip at the start of the stats line (cards and rows).
  assert.doesNotMatch(tab, /core-ach-source/);
  assert.match(tab, /<div className="core-ach-art"><Cover sources=\{coverOf\(entry\.appId\)\} \/><\/div>/);
  assert.match(tab, /<div className="core-ach-left"><SourceChip source=\{entry\.source\} \/>/);
  assert.match(tab, /<div className="core-ach-sub"><SourceChip source=\{unlock\.source\} \/>/);
  assert.match(tab, /\.core-ach-chip\{[^}]*height:18px;[^}]*background:#2A2F36;color:#D6DCE4;font-size:12px;[^}]*text-transform:uppercase;border-radius:4px\}/);
  assert.match(tab, /source === "ra"\s*\? <span className="core-ach-chip" aria-label=\{sourceName\(source\)\} data-source="ra">RA<\/span>/);
  assert.match(tab, /data-source="steam"><SiSteam aria-hidden="true" \/><\/span>/);
  assert.match(tab, /text\.leftPct\.replace\("\{n\}", String\(entry\.total - entry\.unlocked\)\)\.replace\("\{pct\}", String\(pct\)\)/, "68 left · 10%");
  assert.match(tab, /<p className="core-ach-quiet">\{data(?: && settled)? \? \(closest\.length \? text\.noUnlocksClosest : text\.noUnlocks\) : "…"\}<\/p>/, "no unlocks: one quiet line");
  // 3.4.22 (Z3): read with its status (bridgeRead) for the per-source log line.
  assert.match(tab, /withTimeout\(bridgeRead\(bridge, "getRecentUnlocks", RA_RECENT_ASK, raUnlock\), TIMEOUT_MS\)/);
  assert.doesNotMatch(tab, /`RA · /, "RetroAchievements is never \"RA\"");
});

// ---- The Club tab (HomeClubV2) ----

test("Club v2: dates in the top bar's form, nominations without the period twice, one accent, crimson only at a day or less", () => {
  const time = load("club/clubTime.ts");
  const at = Date.UTC(2026, 11, 1, 0, 0) / 1000;
  const date = time.formatClubDate("en-US", at);
  assert.match(date, /^\d{1,2}\/\d{1,2} · \d{1,2}:00 (AM|PM)$/, date);
  assert.equal(time.nominationTitle({ label: "Game of the Month · December 2026", period: "December 2026" }), "December Game of the Month");
  assert.equal(time.nominationTitle({ label: "January Romhack", period: "January 2027" }), "January Romhack");
  assert.equal(time.nominationTitle({ label: "Romhack of the Month", period: "" }), "Romhack of the Month");
  const tab = source("club/ClubTab.tsx");
  assert.match(tab, /export const CLUB_SOON_DAYS = 1;/);
  assert.match(tab, /left\.days <= CLUB_SOON_DAYS/);
  assert.match(tab, /\.ph-club-tag::before\{content:"";flex:none;width:6px;height:6px;background:\$\{CORE\.crimson\}\}/, "one crimson square for every category");
  assert.match(tab, /\.ph-club-card-art\{[^}]*object-fit:contain/, "the whole cover, the logo never cropped");
  assert.match(tab, /\.ph-club-chip\{[^}]*border-radius:\$\{CORE_RADII\.small\}px;background:\$\{CORE\.gunmetalRaised\}/, "a quiet gunmetal tag");
  assert.doesNotMatch(tab, /CORE\.ok|ph-club-tone|ph-club-actions|ph-club-key/, "no mint pill, no category colours, no inline buttons");
  assert.match(tab, /\.slice\(0, CLUB_LAYOUT\.maxPicks\)/, "five picks in December");
  assert.match(tab, /fill\(copy\.nominationsCount, \{ n: group\.count \?\? group\.items\.length \}\)/);
  // Fully above the footer: tab row (40..98 on the TV) + top padding + cards + gap + boxes, in a 758 px screen.
  const L = { cardVh: 50, boxVh: 18.5, rowGapVh: 3.7 };
  assert.ok(98 + 8 + 758 * (L.cardVh + L.rowGapVh + L.boxVh) / 100 <= 717, "the boxes end above the footer (717)");
});

test("every language has the new words", () => {
  const home = load("coreHomeLocale.ts");
  for (const language of home.coreHomeLanguages) {
    const copy = home.coreHomeCopy(language);
    for (const key of ["thisMonth", "noUnlocks", "leftPct", "play", "openGame"]) assert.ok(copy[key], `${language}.${key}`);
    assert.ok(copy.thisMonth.includes("{n}") && copy.leftPct.includes("{n}") && copy.leftPct.includes("{pct}"), language);
  }
  const club = load("club/clubLocale.ts");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.match(club.clubCopy(language).nominationsCount, /\{n\}/, language);
});

// ---- The snapshot's tooling ----

test("snapshot: the button closes Quick Access first and says where it went in a toast; tiles and visibility recorded", async () => {
  const section = load("CoreUiSection.tsx");
  const steps = [];
  const ok = await section.snapshotAfterClose({ close: () => steps.push("close"), wait: async ms => { steps.push(`wait ${ms}`); }, save: async () => { steps.push("save"); return { ok: true, path: "C:\\d\\s.json" }; },
    toast: (body, details) => steps.push(`toast ${body} | ${details}`), words: { saved: "Snapshot saved", failed: "Could not save" }, now: () => 1000 });
  assert.equal(ok, true);
  // 3.3.15 (N1, K4): "Snapshot saved", the path behind Details (the toast's click).
  assert.deepEqual(steps, ["close", `wait ${section.SNAPSHOT_AFTER_CLOSE_MS}`, "save", "toast Snapshot saved | C:\\d\\s.json"]);
  // A second snapshot two seconds later waits for the first toast to be gone, so it is never in the screenshot.
  const again = [];
  await section.snapshotAfterClose({ close: () => {}, wait: async ms => { again.push(ms); }, save: async () => ({ ok: true }), toast: () => {}, words: { saved: "s", failed: "f" }, now: () => 3000 });
  assert.deepEqual(again, [section.SNAPSHOT_TOAST_CLEAR_MS - 2000]);
  section.resetSnapshotToastClock();
  assert.equal(section.SNAPSHOT_AFTER_CLOSE_MS, 1500);
  const snap = load("coreUiSnapshot.ts");
  const box = (left, focus = false) => ({ getBoundingClientRect: () => ({ left, width: 150, height: 225 }), matches: () => focus });
  const tiles = Array.from({ length: 20 }, (_, i) => box(i * 10, i === 15));
  const doc = { querySelectorAll: sel => sel.includes("_B") ? tiles : [] };
  const found = snap.findSurfaces([doc], { library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" } }, snap.SNAPSHOT_SURFACES.filter(s => s.id === "library-tile"));
  assert.deepEqual(JSON.parse(JSON.stringify(found.map(f => f.key))), [...Array.from({ length: 12 }, (_, i) => `library-tile:${i}`), "library-tile:focused"]);
  assert.equal(found.at(-1).element, tiles[15]);
  assert.equal(snap.SNAPSHOT_SURFACES.find(s => s.id === "library-tile").labels, false, "never game names");
  assert.match(source("coreUiSnapshot.ts"), /\["vis", "visibility", \["visible"\]\],\s*\["dsp", "display", \["block"\]\],/);
  // The grid itself is also found as the tiles' holder (AppGrid and LibraryAppGrid match nothing on the TV).
  assert.ok(styles.CORE_UI_TARGETS.libraryGrid.includes("{library.GamepadLibrary} :has(> {portrait.LibraryItemBox})"));
});

test("notes: the Settings guard is noted once per change; the side menu's store value is in the diagnostics", () => {
  const ui = load("coreUi.ts");
  assert.equal(ui.settingsGuardSummary(["1/10/0/route", "2/30/2/map", "1/12/1/map"]), "2 page(s), 30 control(s), 2 updater row(s) hidden; page by class map");
  assert.equal(ui.settingsGuardSummary([]), "");
  assert.equal(ui.settingsGuardSummary(["1/10/0/route", "2/30/2/map"]), ui.settingsGuardSummary(["2/30/2/map", "1/10/0/route"]), "the same whatever the order: one note per change");
  assert.match(source("coreUi.ts"), /diagnostics\.sideMenu = \{ store:/);
});

// ---- Game pages (review G2, G6, G8, G13-G15, G18, the contract) ----

test("G8/G14/G15: Steam's own palette on a game page's sections is read and marked; Core paints the marks", () => {
  const dom = load("coreUiDom.ts");
  const m = value => JSON.parse(JSON.stringify(dom.paletteMarks(value)));
  assert.deepEqual(m({ backgroundColor: "rgb(26, 159, 255)", height: "10px" }), { pal: "accent" }, "Steam's blue fill: crimson");
  assert.deepEqual(m({ backgroundColor: "rgb(6, 10, 14)", height: "10px", borderTopLeftRadius: "8px" }), { pal: "track", flat: true }, "the rounded near-black track");
  assert.deepEqual(m({ backgroundColor: "rgb(35, 38, 46)", height: "43px" }), { pal: "panel" });
  assert.deepEqual(m({ backgroundColor: "rgb(61, 68, 80)", height: "20px", borderTopLeftRadius: "2px" }), { pal: "panel", flat: true });
  assert.deepEqual(m({ backgroundImage: "radial-gradient(circle, red, blue)", boxShadow: "rgba(0, 0, 0, 0.5) 0px 4px 8px 0px" }), { flat: true });
  assert.deepEqual(m({ backgroundColor: "rgb(26, 29, 33)", borderTopLeftRadius: "50%" }), {}, "Core's gunmetal and a round avatar stay");
  assert.deepEqual(m({ backgroundImage: "url(x.jpg)" }), {}, "a picture stays");
  assert.deepEqual(m({ color: "rgb(179, 223, 255)" }), { ink: "steel" }, "Steam's light blue text");
  assert.deepEqual(m({ color: "rgb(138, 138, 138)" }), { ink: "hint" }, "Steam's greys: the one secondary grey");
  // The sweep: breadth first, images and Core's or The Collector's parts skipped, each element read once.
  const el = (tag, styleOf, children = [], className = "") => { const attrs = new Map(); return { tagName: tag, className, children, style: styleOf, attrs,
    setAttribute: (k, v) => attrs.set(k, v), hasAttribute: k => attrs.has(k), getAttribute: k => attrs.get(k) ?? null }; };
  const fill = el("DIV", { backgroundColor: "rgb(26, 159, 255)", height: "10px" });
  const img = el("IMG", { backgroundColor: "rgb(26, 159, 255)" });
  const core = el("DIV", { backgroundColor: "rgb(26, 159, 255)" }, [], "core-hltb-card");
  const track = el("DIV", { backgroundColor: "rgb(6, 10, 14)", height: "10px", borderTopLeftRadius: "8px" }, [fill]);
  const root = el("DIV", {}, [track, img, core]);
  const view = { getComputedStyle: element => element.style };
  assert.equal(dom.markGamePalette(root, view), 2);
  assert.equal(fill.attrs.get(dom.CORE_PALETTE_ATTRIBUTE), "accent"); assert.equal(track.attrs.get(dom.CORE_PALETTE_ATTRIBUTE), "track");
  assert.ok(track.attrs.has(dom.CORE_FLAT_ATTRIBUTE)); assert.equal(img.attrs.size, 0); assert.equal(core.attrs.size, 0);
  assert.equal(dom.markGamePalette(root, view), 0, "read once");
  assert.deepEqual([dom.CORE_PALETTE_ATTRIBUTE, dom.CORE_FLAT_ATTRIBUTE, dom.CORE_INK_ATTRIBUTE], [styles.CORE_PAL_ATTRIBUTE, styles.CORE_FLAT_ATTR, styles.CORE_INK_ATTR]);
  const css = part(sheet({ header, mainmenu: { Menu: "_MM" } }).css, "game-palette");
  assert.match(css, /\[data-core-pal="accent"\]\{background-color:#E0314A/);
  // 3.4.15 (item 18, option B): a panel Core read is no box: its items sit on the Starfield.
  assert.match(css, /\[data-core-pal="panel"\]\{background-color:transparent/);
  assert.match(css, /\[data-core-pal="track"\]\{background-color:#2A2F36/);
  assert.match(css, /\[data-core-flat\]\{background-image:none !important;box-shadow:none !important;border-radius:var\(--core-radius-float, 8px\)/);
  assert.match(css, /\[data-core-ink="hint"\]\{color:#9AA4AE/);
  const ui = source("coreUi.ts");
  // 3.3.15 game pages photos: read from the app container (the tab row and the play bar skipped); coreGamePages3315.test.mjs.
  assert.match(ui, /if \(page\.closest\?\.\("\.romm-core-page"\) \|\| page\.querySelector\?\.\("\.romm-core-page, \.romm-game-view"\)\) continue;/, "never The Collector's ROM page");
  assert.match(ui, /markGamePalette\(page, doc\.defaultView as any, GAME_PALETTE_PER_PASS, skip, \{ textButtons: true \}\)/);
});

test("G13/G18: Core's sections and info cards square, focus without a ring; the logo at the page's left margin", () => {
  const css = sheet({ header, appsection: { AppDetailsSectionContainer: "_AS" }, appdetails: { GameInfoContainer: "_GI" }, appheader: { TopCapsule: "_TC", ImgSrc: "_IS", BoxSizer: "_BS" }, mainmenu: { Menu: "_MM" } }).css;
  // 3.4.15 (item 18, option B): sections are no boxes and never take focus styling when the focus is inside them; a
  // section focused as a whole (nothing focusable in it) is an item.
  assert.match(part(css, "game-sections"), /_AS\._AS:not\(#core-ui-boost\)\{background-color:transparent !important;[^}]*\}/);
  assert.match(part(css, "game-sections"), /:is\(\.gpfocus,\.gpfocuswithin,:focus-visible,:focus-within\)\{background-color:transparent !important/);
  assert.match(part(css, "game-sections"), /:is\(\.gpfocus,:focus-visible\):not\(:has\(\.Focusable\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
  assert.match(part(css, "game-info-cards"), /background-color:transparent !important/);
  assert.match(part(css, "game-hero"), /\._BS\._BS:not\(#core-ui-boost\)\{left:12px !important;right:auto/);
  assert.match(part(css, "game-hero"), /\._BS\._BS:not\(#core-ui-boost\) img\{left:0 !important;right:auto !important;margin-left:0 !important;object-position:left bottom/);
  assert.equal(styles.CORE_GAME_VIEW.logoLeftPx - styles.CORE_GAME_VIEW.headerInsetPx, 12);
});

test("G2: the play section is recognised by its container or its row, as a memo, a forwardRef or a memo of one; every outcome noted", () => {
  const view = load("coreGameView.ts");
  assert.equal(view.isPlayBarSource("x.AppButtons y.ActionRow"), true);
  assert.equal(view.isPlayBarSource("className:l.PlaySection,children:[(0,n.jsx)(q,{className:l.StatusAndStats})]"), true, "the container naming its stats, the row drawn by a child");
  assert.equal(view.isPlayBarSource("x.AppButtons y.GameStatsSection"), true);
  assert.equal(view.isPlayBarSource("x.AppButtons"), false, "a row alone is not the play section");
  const render = function PlaySection(props, ref) { return { props, ref }; };
  const forward = { $$typeof: Symbol.for("react.forward_ref"), render };
  const memoOfForward = { $$typeof: Symbol.for("react.memo"), type: forward };
  assert.equal(view.drawFunction(forward), render); assert.equal(view.drawFunction(memoOfForward), render);
  assert.equal(view.wrapForwardRef(memoOfForward, original => function Wrapped(props, ref) { return original(props, ref); }), true);
  assert.notEqual(forward.render, render);
  assert.equal(view.unwrapForwardRef(memoOfForward), true); assert.equal(forward.render, render);
  const page = source("coreGamePage.tsx");
  assert.match(page, /coreNote\("game-view:install", `\[Core\] game view: \$\{memos\.size\} tabbed page component\(s\), \$\{playBars\} play section component\(s\) wrapped; /);
  assert.match(page, /coreNote\(`game-view:star:\$\{result\}`/);
});

test("G6: How long to beat finds the search call past nested options, tries /api/search, and retries a 403 with a fresh token", async () => {
  const hltb = load("coreHltb.ts");
  const script = 'a=async()=>{let e=await fetch("/api/search/init?t=".concat(Date.now()));};b=fetch("/api/search",{headers:{"content-type":"application/json","x-auth-token":t},method:"POST",body:JSON.stringify(q)})';
  assert.equal(hltb.searchPathFromScript(script), "/api/search", "headers: { } before method: \"POST\"");
  assert.equal(hltb.searchPathFromScript('fetch("/api/user",{method:"POST"})'), undefined, "never the user call");
  // 3.5.4: the site's current path, /api/search/site, comes first; /api/search stays a fallback (this fake has no /site).
  assert.equal(hltb.HLTB_FALLBACK_SEARCH, "/api/search/site");
  // The site's page has no usable script: /api/search is tried; its first answer is a 403 (a stale token), the retry
  // with a fresh token answers rows.
  const calls = [];
  let searches = 0;
  const fetch = async (url, init) => {
    calls.push(`${init?.method ?? "GET"} ${url.replace(hltb.HLTB_BASE, "")}`);
    if (url === hltb.HLTB_BASE + "/") return { status: 200, text: async () => "<html></html>" };
    if (/\/init\?t=/.test(url)) return { status: 200, text: async () => JSON.stringify({ token: `t${calls.length}` }) };
    if (url === hltb.HLTB_BASE + "/api/search") {
      searches++;
      if (searches === 1) return { status: 403, text: async () => "{\"error\":\"Session expired\"}" };
      return { status: 200, text: async () => JSON.stringify({ data: [{ game_id: 1, game_name: "Persona 3 Reload", comp_main: 36000, comp_plus: 72000, comp_100: 108000, profile_steam: 2161700 }] }) };
    }
    return { status: 404, text: async () => "" };
  };
  const store = new Map();
  const notes = [];
  const client = hltb.createHltbClient({ fetch, storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, wait: async () => {}, log: line => notes.push(line) });
  const times = await client.lookup({ name: "Persona 3 Reload", appId: 2161700 });
  assert.equal(times?.main, 10);
  const older = calls.filter(c => c.includes("/api/") && !c.includes("/api/search/site"));
  assert.deepEqual(older.map(c => c.replace(/\?t=\d+/, "?t=")), ["GET /api/search/init?t=", "POST /api/search", "GET /api/search/init?t=", "POST /api/search"],
    "init, search (403), a fresh init, search again");
  assert.ok(notes.some(n => /\/api\/search failed \(HTTP 403\)/.test(n)), "each failing step is noted");
  assert.match(source("coreGamePage.tsx"), /log: line => \{ try \{ coreNote\(`hltb:/, "the notes reach the snapshot");
});

test("the game view contract (version 3): one look for Steam's page and The Collector's", () => {
  const view = load("coreGameView.ts");
  const S = JSON.parse(JSON.stringify(view.CORE_GAME_VIEW_STYLE));
  assert.equal(S.version, 3);
  assert.deepEqual(S.tabs.fontPx + "/" + S.tabs.fontWeight + "/" + S.tabs.textTransform + "/" + S.tabs.letterSpacingPx + "/" + S.tabs.color, "12/700/uppercase/0.5/#D6DCE4");
  assert.deepEqual([S.stats.layout, S.stats.label.fontPx, S.stats.label.color, S.stats.value.fontPx, S.stats.value.color], ["stacked", 12, "#9AA4AE", 16, "#D6DCE4"]);
  assert.deepEqual([S.page.marginXPx, S.page.logoLeftPx], [38, styles.CORE_GAME_VIEW.logoLeftPx]);
  // 3.4.10: cards and panels take the focus standard's row (no lift, no bottom bar, the 3 px bar on the left).
  // 3.4.15 (item 18): a panel never takes focus styling (insetBarPx 0); a card focused as an item takes the row.
  assert.deepEqual([S.card.radiusPx, S.card.focus.liftPx, S.card.focus.bottomBarPx, S.card.focus.insetBarPx, S.panel.radiusPx, S.panel.focus.insetBarPx], [8, 0, 0, 3, 8, 0]);
  assert.deepEqual([S.progress.track, S.progress.fill, S.progress.radiusPx], ["#2A2F36", "#E0314A", 3]);
  assert.deepEqual([S.hltb.activity, S.hltb.info, S.hltb.hideWhenEmpty], ["first", "last", true]);
  assert.deepEqual([S.text.large, S.text.medium, S.text.small], [16, 13.6, 12]);
  assert.match(source("coreGamePage.tsx"), /version: 3, style: CORE_GAME_VIEW_STYLE,\s*tabs: GAME_VIEW_TABS, romTabs: ROM_TAB_ID_MAP, romPlan: ROM_TAB_PLAN, playbar: CORE_PLAYBAR_LAYOUT, playBar: CORE_PLAY_BAR,/,
    "version 1's fields stay for The Collector win.38");
});
