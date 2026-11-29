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
const local = { "./coreUiStyles": "coreUiStyles.ts", "./decky": "__decky", "./coreNotes": "coreNotes.ts", "./coreChromeState": "coreChromeState.ts",
  "./coreHomePages": "coreHomePages.ts", "./coreHomeLocale": "coreHomeLocale.ts", "./coreAvatarRing": "coreAvatarRing.ts" };
const sandboxWindow = {};
function load(file) {
  if (file === "__decky") return { SP_REACT: fakeReact, DFL: fakeDfl, toaster: { toast() {} } };
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, queueMicrotask, console: { ...console, info: () => {}, warn: () => {}, debug: () => {} },
    encodeURIComponent, decodeURIComponent, Symbol, Function, Error, TypeError, globalThis: sandboxWindow, window: sandboxWindow, document: { getElementById: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null } });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const styles = load("coreUiStyles.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const sheet = maps => styles.buildCoreUiCss(maps, {});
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
  assert.match(css, /\.avatarHolder:is\(\.gpfocus,:focus-visible\)\{translate:none !important;transform:none !important;outline:none !important;border-color:#D7263D/, "focus: crimson ring");
  assert.match(css, /:is\(img,picture,video\)\{filter:brightness\(1\.12\) !important\}/, "focus: brighter picture");
  assert.match(css, /\.avatarStatus\{display:none !important\}/, "Steam's online strip");
  assert.match(css, /\.Focusable:is\(\.gpfocus,:focus-visible\):not\(:has\(input\)\):not\(:has\(\.avatarHolder\)\)\{translate:none !important;transform:none !important;filter:brightness\(1\.12\)/,
    "every top-bar item brightens instead of lifting (a lift leaves the clipped bar)");
  assert.match(css, /:has\(\.avatarHolder\)[^{]*\{[^}]*color:#C9D1D9 !important\}/, "no salmon persona colour on the account button");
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
  assert.match(css, /\[data-core-ui-header="backed"\]::before\{[^}]*background-color:#000000 !important;[^}]*height:72px !important;-webkit-mask-image:linear-gradient\(180deg, #000000 56%, transparent 100%\)/);
  assert.match(css, /body:has\(\._L\._L:not\(#core-ui-boost\)\) \._F\._F:not\(#core-ui-boost\)::before\{[^}]*bottom:0 !important;height:calc\(100% \+ 48px\) !important;transform:rotate\(180deg\)/, "the Library's footer band fades upward");
  assert.match(css, /\._TR\._TR:not\(#core-ui-boost\)::after\{[^}]*top:100% !important;height:16px/, "a soft edge under the Library's tab row");
  assert.match(css, /\[data-core-library-scroller\]\{padding-bottom:72px !important;scroll-padding-bottom:72px/, "the last row clears the hints");
  assert.deepEqual([B.barPx, B.fadePx, B.footerFadePx, B.tabFadePx, B.gridClearPx], [40, 32, 48, 16, 72]);
  assert.match(css, /body:has\(\[data-core-home-one\]\):not\(:has\(\[data-core-ui-header="backed"\]\)\) \._F\._F:not\(#core-ui-boost\)\[data-core-ui-host\] > canvas\[data-core-ui-stars\]\{visibility:hidden/, "I1: no footer stars over screen one's hero");
  assert.doesNotMatch(part(sheet(maps).css, "chrome-header"), /#000000/, "the bar itself stays clear");
  const ui = load("coreUi.ts");
  assert.equal(ui.headerState(true, true), "hidden");
  assert.equal(ui.headerState(false, true), "backed");
  assert.equal(ui.headerState(false, false), "");
  assert.match(source("coreUi.ts"), /applyHeader\(doc, dom, hidden, !hidden && homeScrolled\(doc, watch\)\);/);
});

test("I3/I4/I5/N1/N2/N4/L7: steel text, square hints, one glyph size, one left edge; the clock steel", () => {
  const css = sheet({ header, footer: { BasicFooter: "_F" }, gamepadui: { BasicHome: "_BH" }, mainmenu: { Menu: "_MM" } }).css;
  const footer = part(css, "chrome-footer");
  assert.match(footer, /\._F\._F:not\(#core-ui-boost\)\{color:#C9D1D9 !important;padding-left:0/);
  assert.match(footer, /> :not\(canvas\)\{margin-left:var\(--core-edge, 3\.33vw\) !important;margin-right:var\(--core-edge, 3\.33vw\)/);
  assert.match(footer, /> :not\(canvas\) > div::after\{border-radius:0/);
  assert.match(footer, /> div > div:first-child \*\{transform:none !important;scale:none/);
  assert.match(part(css, "chrome-header"), /\._C\._C:not\(#core-ui-boost\)\{color:#C9D1D9/);
  assert.match(part(css, "chrome-header"), /decky-weather-topbar-temp[^{]*\{color:#C9D1D9/);
  assert.match(part(css, "home-page"), /color:#C9D1D9/);
  const pages = load("coreHomePages.ts");
  assert.equal(styles.CORE_HOME_INSET_VW, pages.HOME_ROW.insetVw);
  assert.deepEqual([styles.CORE_TILE_FOCUS.liftPx, styles.CORE_TILE_FOCUS.barPx], [pages.HOME_ROW.liftPx, pages.HOME_ROW.focusBarPx]);
  const ui = load("coreUi.ts");
  assert.equal(ui.libraryEdge([{ left: 52.4, width: 150, height: 225 }, { left: 260, width: 150, height: 225 }, undefined, { left: 0, width: 0, height: 0 }]), 52);
  assert.equal(ui.libraryEdge([]), undefined);
});

test("I2/P3/N4, L3/L6: both tab rows: the open name white, Core's L1 / R1 keys beside the names, Steam's pills hidden", () => {
  const maps = { header, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" }, library: { GamepadLibrary: "_L" }, gamepadui: { BasicHome: "_BH" }, mainmenu: { Menu: "_MM" } };
  const css = sheet(maps).css;
  const K = styles.CORE_PAGE_KEY;
  for (const id of ["home-tabs", "library-tabs"]) {
    const rule = part(css, id);
    assert.match(rule, /_S[^{]*_TT[^{]*\{color:#FFFFFF !important\}/, `${id}: the open tab's name white`);
    assert.match(rule, /> :has\(> img:only-child\)\{display:none/, `${id}: Steam's L1 / R1 pictures hidden`);
    assert.match(rule, /::before\{content:"L1" !important;[^}]*border:1\.5px solid #9AA4AE/, `${id}: Core's L1 key`);
    assert.match(rule, /::after\{content:"R1"/, `${id}: Core's R1 key`);
    assert.match(rule, /margin-left:0 !important;margin-right:0/, `${id}: tabs edge to edge`);
  }
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, new RegExp(`\\.core-pages \\.core-key\\{[^}]*height:${K.heightPx}px;padding:0 ${K.padPx}px;border:${K.borderPx}px solid #9AA4AE;font-size:${K.fontPx}px`), "screen one's keys: the same look");
  assert.match(screen, /\.core-pages \.core-page\{[^}]*font-size:12px/, "the page names on Core's 12 px size");
});

test("P2/I6/P7/P9: screen two is a screen tall; the focused tile lifts with a crimson bar; Consoles' recently played tiles one size", () => {
  const css = sheet({ header, gamepadui: { BasicHome: "_BH" }, tabbedpage: { GamepadTabbedPage: "_GTP", Tab: "_T" }, mainmenu: { Menu: "_MM" } }).css;
  assert.match(part(css, "home-layers"), /\{min-height:100vh !important\}/);
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, /\.core-two\{position:relative;box-sizing:border-box;[\s\S]{0,80}min-height:100vh\}/);
  assert.match(screen, /\.core-row \.core-tile::after,\.core-two-row \.core-tile::after\{content:"" !important;[^}]*height:\$\{R\.focusBarPx\}px;background:#D7263D;opacity:0/);
  assert.match(screen, /:is\(\.gpfocus,:focus-visible,:focus\)::after[^{]*\{opacity:1\}/);
  assert.match(screen, /\.core-two \.core-tile\{flex:0 0 auto;height:\$\{R\.twoTileVh\}vh;width:auto;aspect-ratio:2\/3/);
  assert.equal(load("coreHomePages.ts").HOME_ROW.focusBarPx, 4);
});

test("LP1/IMPROVE 1: a Library tile lifts with the crimson bar; every tile one 2:3 box, the cover letterboxed", () => {
  const css = part(sheet({ header, library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_B" }, mainmenu: { Menu: "_MM" } }).css, "capsule-focus");
  assert.match(css, /_L\._L:not\(#core-ui-boost\) \._B\._B:not\(#core-ui-boost\)\{position:relative !important;aspect-ratio:2 \/ 3 !important;background-color:#000000/);
  assert.match(css, /\._B:not\(#core-ui-boost\) img\{object-fit:contain/);
  assert.match(css, /:focus-within\)\{translate:0 -7px !important\}/);
  assert.match(css, /::after\{content:"" !important;[^}]*height:4px !important;background-color:#D7263D/);
});

test("P8/I7/N6: the power menu as tall as its rows; every row steel", () => {
  const css = part(sheet({ header, contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI", BasicContextMenuHeader: "_CH", Destructive: "_D" }, mainmenu: { Menu: "_MM" } }).css, "power-menu");
  assert.match(css, /height:auto !important;min-height:0 !important;padding-bottom:8px/);
  assert.match(css, /\._CI\._CI:not\(#core-ui-boost\)\._D\._D:not\(#core-ui-boost\)\{color:#C9D1D9/);
});

test("search: the same field on every page, Home included: gunmetal, at most 320 px, steel", () => {
  const css = sheet({ header, mainmenu: { Menu: "_MM" } }).css;
  assert.doesNotMatch(part(css, "home-pages"), /input\)\{display:none/);
  assert.match(part(css, "search-field"), /background-color:#1A1D21 !important;[^}]*max-width:320px !important;color:#C9D1D9/);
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
  assert.match(tab, /\.core-ach-card\{position:relative;height:\$\{L\.cardVh\}vh;box-sizing:border-box;background:#1A1D21;border-radius:0;/, "square gunmetal cards");
  assert.match(tab, /\.core-ach-track\{margin-top:12px;height:\$\{L\.trackPx\}px;background:#2A2F36 !important;background-image:none !important\}/, "gunmetal track, never Steam's blue");
  assert.match(tab, /className="core-ach-source">\{sourceName\(entry\.source\)\}/, "the source in full on the cover");
  assert.match(tab, /text\.leftPct\.replace\("\{n\}", String\(entry\.total - entry\.unlocked\)\)\.replace\("\{pct\}", String\(pct\)\)/, "68 left · 10%");
  assert.match(tab, /<p className="core-ach-quiet">\{data \? text\.noUnlocks : "…"\}<\/p>/, "no unlocks: one quiet line");
  assert.match(tab, /withTimeout\(fromBridge\(bridge, "getRecentUnlocks", RA_RECENT_ASK, raUnlock\), TIMEOUT_MS\)/);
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
  assert.match(tab, /\.ph-club-chip\{[^}]*border-radius:0;background:\$\{CORE\.gunmetalRaised\}/, "a quiet gunmetal tag");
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
    toast: body => steps.push(`toast ${body}`), words: { saved: "Saved to", failed: "Could not save" } });
  assert.equal(ok, true);
  assert.deepEqual(steps, ["close", `wait ${section.SNAPSHOT_AFTER_CLOSE_MS}`, "save", "toast Saved to C:\\d\\s.json"]);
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
