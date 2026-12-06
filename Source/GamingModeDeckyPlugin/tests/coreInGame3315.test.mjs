import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15 in-game review (docs/eternal/CORE-UI.md, "In-game review"): the QAM overlay (I3), the title
// strip (I1), the in-game icon column (I2), Guides (I4), the reader pages (I5, I9), the controller layout (I6), search
// (I7, focus), the on-screen keyboard (I8). Fake data only.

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
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./decky": "__decky", "./coreNotes": "coreNotes.ts", "./coreChromeState": "coreChromeState.ts", "./coreGuides": "coreGuides.tsx", "./coreQamRail": "coreQamRail.ts" };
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
const fullSheet = maps => styles.buildCoreUiCss(maps, {});


// ---- I3: Quick Access over a running game ----

test("I3. a wrapper wider than the panel is an overlay wrapper; the panel itself is not", () => {
  assert.equal(styles.isQamOverlayWrapper(854, 348), true, "Quick Access's window around the 348 px panel");
  assert.equal(styles.isQamOverlayWrapper(348, 348), false);
  assert.equal(styles.isQamOverlayWrapper(360, 348), false, "rounding and the rail's divider stay inside");
  assert.equal(styles.isQamOverlayWrapper(854, 0), false, "no panel measured: nothing changes");
  assert.deepEqual([...styles.QAM_OVERLAY_HOSTS], ["qam-container", "qam-panel"]);
});

test("I3. while a game runs, the outermost nested wrapper dims the game (never black, never stacked)", () => {
  const sheet = fullSheet({ quickaccess: { Container: "_QC", QuickAccessMenu: "_QAM", Menu: "_QM", ViewPlaceholder: "_QVP" } });
  const css = sheet.css.slice(sheet.css.indexOf("/* qam-overlay */")).split("}")[0];
  assert.ok(sheet.css.includes("/* qam-overlay */"), "rule present");
  assert.match(css, /^\/\* qam-overlay \*\/html\[data-core-ui\] /);
  assert.match(css, /:is\(html\[data-core-game-running\] \*\)/);
  assert.match(css, /\[data-core-ui-host="nested"\]:is\(html\[data-core-game-running\] \*\):not\(/);
  assert.match(css + "}", /\{background-color:rgba\(0, 0, 0, 0\.5\) !important;background-image:none !important\}/);
  assert.doesNotMatch(css, /#000000/);
  assert.doesNotMatch(css, /_QM/, "the panel (Menu) keeps its black and its stars");
  assert.equal(styles.qamOverlayCss([{ id: "home", strong: "._H" }]), "", "no Quick Access host: no rule");
});

test("I3. coreUi marks the documents while a game runs and nests the wrappers around the panel", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /toggleAttribute\(CORE_GAME_RUNNING_ATTRIBUTE, gameRunning\)/);
  assert.match(ui, /removeAttribute\(CORE_GAME_RUNNING_ATTRIBUTE\)/, "cleared when Core UI goes off");
  assert.match(ui, /QAM_OVERLAY_HOSTS\.includes\(host\.id\)/);
  assert.match(ui, /isQamOverlayWrapper\(element\.getBoundingClientRect\(\)\.width, menu\.getBoundingClientRect\(\)\.width\)/);
});

// ---- I1: the title strip ----

test("I1. Quick Access's sticky title is black, so content scrolls behind it", () => {
  const css = part(fullSheet({ quickaccess: { Title: "_QT", Menu: "_QM" } }).css, "qam-title");
  assert.match(css, /_QT[^{]*\{background-color:#000000 !important;background-image:none !important\}/);
});

// ---- I2: the in-game icon column ----

test("I2. the in-game icon column's icons sit at the strip's left inset, the game's column clipped", () => {
  assert.equal(styles.INGAME_ICON_INSET_PX, 20);
});

// ---- I4: Guides ----

test("I4. Guides: the walkthrough button's label, app id and routes", () => {
  const guides = load("coreGuides.tsx");
  assert.equal(guides.walkthroughLabel("en-US"), "Walkthrough on YouTube");
  assert.equal(guides.walkthroughLabel("it"), "Guida su YouTube");
  assert.equal(guides.walkthroughLabel("ua"), "Проходження на YouTube");
  assert.equal(guides.walkthroughLabel("xx"), "Walkthrough on YouTube", "unknown language: English");
  assert.equal(guides.guidesAppId({ appid: "2161700" }, 0), 2161700);
  assert.equal(guides.guidesAppId({}, 440), 440, "Guides from the in-game menu: the running game");
  assert.equal(guides.guidesAppId({ appid: "x" }, 0), undefined);
  assert.ok(guides.GUIDES_ROUTES.every(path => path.includes("guides")));
});

test("I4. Guides' embedded players stay inside their rows", () => {
  const css = part(fullSheet({ quickaccess: { Menu: "_QM" } }).css, "media-page");
  assert.match(css, /\[data-core-page="guides"\] \*\)\[data-core-pal\]\{overflow:hidden !important;contain:paint !important\}/);
});

// ---- I5, I9: the reader pages ----

test("I5, I9. Guides, Achievements, the account page, Decky's store and Forge are reader pages", () => {
  assert.equal(chrome.routePage("/routes/library/app/2161700/guides"), "guides");
  assert.equal(chrome.routePage("/routes/library/app/2161700/achievements/my/individual"), "achievements");
  assert.equal(chrome.routePage("/routes/account"), "account");
  assert.equal(chrome.routePage("/routes/decky/store"), "decky-store");
  assert.equal(chrome.routePage("/routes/nexus-mods"), "forge");
  // 3.4.3 (E1): Search and a game's own page are read too.
  assert.match(source("coreUi.ts"), /READER_PAGES = new Set\(\["media", "guides", "achievements", "account", "decky-store", "forge", "search", "game", "downloads"\]\)/);
  assert.equal(chrome.routePage("/routes/search"), "search");
  assert.equal(chrome.routePage("/routes/library/app/2161700"), "game");
  assert.equal(chrome.routePage("/library/app/2161700/activity"), "game");
});

// ---- I7 and the search field's focus ----

test("I7. search: art-less results gunmetal, category counts hidden (as the Library's tabs)", () => {
  const css = part(fullSheet({ searchresults: { GamepadSearch: "_GS", ResultsRow: "_RR", ResultTemplate: "_RT", LibraryImageWithName: "_LIN" }, libraryassetimage: {}, tabbedpage: { TabCount: "_TC" } }).css, "search-pages");
  assert.match(css, /_LIN[^{]*\{background-color:#1A1D21 !important;background-image:none !important;color:#D6DCE4/);
  assert.match(source("coreUiStyles.ts"), /count: s\("tabbedpage", "TabCount"\) \|\| undefined/, "the counts hidden through the Library tabs' own rule");
});

test("search focus: the focused field is raised and white over the crimson underline; idle has neither", () => {
  const sheet = fullSheet({ header: { Header: "_HdH" }, searchbar: { SearchFieldBackground: "_SFB" } });
  for (const id of ["search-field", "search-pages"]) {
    const css = part(sheet.css, id);
    // 3.4.10: the focused field is the focus standard's FOCUS_UNDER (grey, the crimson line underneath); no strip in ::after.
    assert.match(css, /:is\(\.gpfocuswithin\)[^{]*:has\(input:is\(\.gpfocus\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px/, `${id}: the standard with gamepad focus`);
    assert.match(css, /::after\{content:none !important;display:none !important\}/, `${id}: no strip, at rest or with focus`);
  }
  assert.match(part(sheet.css, "search-field"), /div:has\(> input\)\{background-color:transparent !important/, "idle has no fill (3.3.17)");
  // 3.3.15 (B2): idle stays gunmetal under the pointer and with nothing in ::before; the hover rule comes before focus.
  const field = part(sheet.css, "search-field");
  assert.match(field, /div:has\(> input\):hover\{background-color:transparent !important/);
  assert.match(field, /div:has\(> input\)::before\{background-color:transparent !important[^}]*opacity:0/);
  assert.ok(field.indexOf(":hover{") < field.indexOf("background-color:#4B545D"), "a focused field under the pointer keeps its focus");
});

// ---- I8: the on-screen keyboard ----

test("I8. the on-screen keyboard: gunmetal square keys, raised with the crimson bar when focused or pressed", () => {
  const css = part(fullSheet({ keyboard: { Keyboard: "_KB", KeyboardKey: "_KK", KeyboardRow: "_KR", KeyboardSpacebar: "_KS" } }).css, "osk");
  assert.match(css, /_KB[^{]*\{background-color:#000000 !important/);
  assert.match(css, /_KK[^{]*\{background-color:#1A1D21 !important;background-image:none !important;color:#D6DCE4 !important;border-radius:var\(--core-r-control, 9px\) !important/);
  assert.match(css, /:is\(\.gpfocus,:focus-visible,:hover,:active\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px/, "3.4.10: keys are the standard's line underneath");
});

// ---- TV screenshots 001512 to 001553 (Persona 3 Reload running) ----

test("I3 (second pass): a game's overlay document paints no page host; its root stays clear over the game", () => {
  assert.equal(styles.OVERLAY_TITLE.test("SP Overlay: 21396/524295/0"), true);
  assert.equal(styles.OVERLAY_TITLE.test("Steam Big Picture Mode"), false);
  const css = part(fullSheet({ gamepadui: { BasicHome: "_BH" } }).css, "home-page");
  assert.match(css, /_BH\._BH:not\(#core-ui-boost\):is\(html\[data-core-overlay\] \*\)\{background-color:transparent !important;background-image:none !important\}/);
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(overlay && host\.page\) excluded = true;/, "no Starfield canvas in the overlay's page hosts");
  assert.match(ui, /toggleAttribute\(CORE_OVERLAY_ATTRIBUTE, overlayDoc\)/);
  assert.match(ui, /removeAttribute\(CORE_OVERLAY_ATTRIBUTE\)/);
});

test("I4/I5 (overlay): Guides and Achievements over a game are read from the overlay's own route", () => {
  assert.equal(chrome.routePage("/library/app/2161700/guides"), "guides");
  assert.equal(chrome.routePage("/library/app/2161700/achievements/my/individual"), "achievements");
  assert.match(source("coreUi.ts"), /String\(doc\.location\?\.pathname \?\? ""\)\.replace\(\/\^\\\/routes\(\?=\\\/\)\/, ""\)/);
});

test("K2: Quick Access never takes more width than is on screen", () => {
  const rail = load("coreQamRail.ts");
  assert.equal(rail.qamVisibleOrDefault(undefined, 855), 348);
  assert.equal(rail.measureQamVisible({ placeholderLeft: 968, hostWidth: 1348, screenX: 1000, screenWidth: 1348, full: 855 }), 348);
});

test("N2: a console's collection page shows no count and fades its last row into the footer's band", () => {
  const page = source("coreCollectionPage.tsx");
  assert.doesNotMatch(page, /core-collection-count/);
  assert.match(page, /<div className="core-collection-fade" aria-hidden="true" \/>/);
  assert.match(page, /COLLECTION_FADE = \{ footerPx: 41, fadePx: 48 \}/);
  assert.equal(styles.CORE_BACKING.footerPx, 41); assert.equal(styles.CORE_BACKING.footerFadePx, 48);
});

test("K3: the Downloads line clears the top bar", () => {
  const css = part(fullSheet({ downloads: { DownloadsPage: "_DP", SectionItem: "_SI", SectionTitle: "_ST", TopSection: "_TS" } }).css, "downloads-page");
  assert.match(css, /_TS\._TS:not\(#core-ui-boost\)\[data-core-downloads-idle\]\{[^}]*padding:56px 38px 12px/);
});

test("L1/R1 beside the tab names: hidden until the focus is in the tabs, faded in over 120 ms (Home's row and a game page)", () => {
  assert.equal(styles.KEYS_FADE_MS, 120);
  const maps = { appdetails: { AppDetailsContainer: "_ADC" }, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" } };
  const game = part(fullSheet(maps).css, "game-screen-two");
  assert.ok(game.includes('content:"L1"'), "the keys are drawn");
  assert.match(game, /::before,[^{]*::after\{opacity:0 !important;transition:opacity 120ms ease-out !important\}/);
  assert.match(game, /_ADC\._ADC:not\(#core-ui-boost\) \._GTP\._GTP:not\(#core-ui-boost\):is\(\.gpfocuswithin,:focus-within\) [^{]*::before[^{]*\{opacity:1 !important\}/, "a game page: the tabbed page's focus, not the hero's");
  // 3.4.18 (V7): Home's keys show only on screen two with the focus in Home's tabbed page (homeKeysReveal).
  assert.match(source("coreUiStyles.ts"), /tabRowExtrasCss\(scopes, t, homeKeysReveal\(/, "Home's row: its own tabbed page");
  assert.match(source("coreUiStyles.ts"), /tabRowExtrasCss\(\[box\], t, s\("tabbedpage", "GamepadTabbedPage"\) \|\| undefined\);/);
});
