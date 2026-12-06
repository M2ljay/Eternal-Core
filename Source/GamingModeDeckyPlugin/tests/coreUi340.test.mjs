import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.0 (docs/eternal/CORE-UI.md, "3.4.0: the UI Tour findings"): the TV UI Tour of 3 December. One top bar
// on every page, tab rows that fit between L1 and R1, no blank tile, page or Downloads screen, low-resolution art
// softened, Quick Access > Core's rows on Core's rhythm, and the tour's own blind spots (game page tabs, the toast).
// Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./steamModules": "steamModules.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts" };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, console, encodeURIComponent, decodeURIComponent, Symbol, Function, Error, TypeError, URL, globalThis: {}, window: {} });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const empty = load("coreEmptyStates.ts");
const styles = load("coreUiStyles.ts");
const downloads = load("coreDownloads.ts");
const tour = load("coreUiTour.ts");
// The sheet's boost (a class written twice plus :not(#core-ui-boost)) and root prefix removed, so rules read plainly.
const unboost = css => css.replace(/html\[data-core-ui\] /g, "").replace(/(\.[\w-]+)\1:not\(#core-ui-boost\)/g, "$1");
const part = (css, id) => unboost(css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "");
const sheet = maps => styles.buildCoreUiCss(maps, {});
const header = { Header: "_H", Clock: "_C" };
const plain = value => JSON.parse(JSON.stringify(value));

test("constants shared by the sheet and the pure module stay equal", () => {
  assert.deepEqual(plain(styles.TAB_DENSITY), plain(empty.TAB_DENSITY));
  assert.equal(styles.TAB_CLIPPED_ATTRIBUTE, empty.TAB_CLIPPED_ATTRIBUTE);
  assert.equal(styles.HERO_FALLBACK_ATTRIBUTE, empty.HERO_FALLBACK_ATTRIBUTE);
  assert.equal(styles.HERO_COVER_VAR, empty.HERO_COVER_VAR);
  assert.deepEqual(plain(styles.HERO_COVER), plain(empty.HERO_COVER));
  assert.equal(styles.DOWNLOADS_EMPTY_CLASS, downloads.DOWNLOADS_EMPTY_CLASS);
});

// ---- 1. The top bar ----

test("1: one top bar: the clock group keeps Steam's place at the right on every page; search is a magnifier until focused", () => {
  const css = part(sheet({ header, mainmenu: { Menu: "_MM" } }).css, "search-field");
  // Not scoped to Home any more: every page.
  assert.match(css, /_H \[data-playhub-clock-left\]\{order:0 !important\}/);
  assert.doesNotMatch(css, /body:has\(\[data-core-home-one\]\)[^{]*\[data-playhub-clock-left\]/);
  const field = "_H div:has\\(> input\\)";
  assert.match(css, new RegExp(`${field}\\{margin-left:auto !important;max-width:${styles.CORE_SEARCH_ICON_PX}px !important;min-width:${styles.CORE_SEARCH_ICON_PX}px !important;overflow:hidden`));
  assert.match(css, new RegExp(`${field} > input\\{opacity:0 !important`), "the placeholder and text hidden at rest");
  assert.match(css, new RegExp(`${field}:focus-within,[^{]*\\{max-width:${styles.CORE_SEARCH_MAX_PX}px !important;width:${styles.CORE_SEARCH_MAX_PX}px`), "open only with focus");
  assert.match(css, /:has\(input:is\(\.gpfocus\)\) > input\{opacity:1 !important/);
  assert.match(css, /_H :has\(> div > input\)\{justify-content:flex-end/, "the magnifier at the right end of its holder");
  // The input keeps a box (no width 0, no display none): the D-pad still reaches it.
  assert.doesNotMatch(css, /> input\{[^}]*(display:none|width:0)/);
});

// ---- 2. Tab rows ----

test("2: tab rows: L1 / R1 on the box around the scroller, the scroller shrinks and scrolls, spacers gone, tighter with more tabs", () => {
  const maps = { header, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" }, library: { GamepadLibrary: "_L" }, gamepadui: { BasicHome: "_BH" }, mainmenu: { Menu: "_MM" } };
  const css = sheet(maps).css;
  for (const id of ["library-tabs", "home-tabs"]) {
    const rule = part(css, id);
    // 3.4.19 (W14b, Vonn): the Library's row draws no L1 / R1 keys.
    if (id === "home-tabs") {
      assert.match(rule, /:has\(> \* > \._T\)::before\{content:"L1"/, `${id}: L1 outside the scroller`);
      assert.match(rule, /:has\(> \* > \._T\)::after\{content:"R1"/, `${id}: R1 outside the scroller`);
    } else assert.match(rule, /:has\(> \* > \._T\)::before,[^{]*::after\{content:none !important;display:none/, `${id}: no keys`);
    assert.doesNotMatch(rule, /:has\(> \._T\)::before\{content:"L1"/, `${id}: never inside the scroller (it scrolled away)`);
    assert.match(rule, /:has\(> \._T\)\{display:flex !important;align-items:center !important;gap:0 !important;flex:0 1 auto !important;min-width:0 !important;max-width:100% !important;overflow-x:auto/);
    assert.match(rule, /:has\(> \._T\) > :not\(\._T\)\{flex:0 0 0px !important;width:0/, `${id}: Steam's 24 px spacers gone`);
    assert.match(rule, /\._T\[data-core-tab-clipped\]\{visibility:hidden/, `${id}: a cut tab is not drawn`);
    assert.match(rule, /\._T\{margin-left:0 !important;margin-right:0 !important;flex:none !important;white-space:nowrap/, `${id}: a tab never wraps or shrinks mid-word`);
    for (const step of empty.TAB_DENSITY.slice(1))
      // 3.4.8 (queue 43): the step the runtime wrote from the distinct tab names (core348ui).
      assert.match(rule, new RegExp(`:has\\(> \\._T\\)\\[data-core-tab-density="${step.from}"\\] > \\._T\\{padding-left:${step.padPx}px !important;padding-right:${step.padPx}px`), `${id}: ${step.from}+ tabs at ${step.padPx} px`);
  }
  // Home's and a game page's keys still wait for the focus in the tabs; the Library's always show.
  assert.match(part(css, "home-tabs"), /:is\(\.gpfocuswithin,:focus-within\) :has\(> \* > \._T\)::before/);
  assert.doesNotMatch(part(css, "library-tabs"), /transition:opacity 120ms/);
});

test("2: density by count, the selected tab scrolled whole into view, cut tabs found", () => {
  assert.deepEqual(plain(empty.tabDensity(3)), { padPx: 16, gapPx: 8 });
  // 3.4.19 (W14b): nine tabs (the Library's) on one line at 1348 px.
  assert.deepEqual(plain(empty.tabDensity(8)), { padPx: 9, gapPx: 6 });
  assert.deepEqual(plain(empty.tabDensity(9)), { padPx: 7, gapPx: 5 });
  assert.deepEqual(plain(empty.tabDensity(12)), { padPx: 6, gapPx: 5 });
  // The TV's row: COMPLETED (selected) past the right edge of a 1000 px scroller: scrolled just enough, with the pad.
  const view = { left: 100, right: 1100 };
  assert.equal(empty.revealScrollLeft(0, view, { left: 1050, right: 1180 }, 24, 500), 104);
  // Past the left edge.
  assert.equal(empty.revealScrollLeft(300, view, { left: 60, right: 180 }, 24, 500), 236);
  // Already in view: unchanged; never past the scroll range.
  assert.equal(empty.revealScrollLeft(40, view, { left: 400, right: 520 }, 24, 500), 40);
  assert.equal(empty.revealScrollLeft(480, view, { left: 1050, right: 1180 }, 24, 500), 500);
  // Cut by either edge: hidden; wholly inside or wholly outside: left alone.
  assert.deepEqual(plain(empty.clippedTabs(view, [{ left: 80, right: 160 }, { left: 200, right: 300 }, { left: 1050, right: 1180 }, { left: 1200, right: 1300 }])), [0, 2]);
  // The runtime marks them and keeps the selected tab in view (coreUi.ts).
  const ui = source("coreUi.ts");
  assert.match(ui, /function markTabRows\(/);
  assert.match(ui, /markTabRows\(doc, dom\);/);
  assert.match(ui, /revealScrollLeft\(scroller\.scrollLeft, view,/);
  assert.match(ui, /tab\.toggleAttribute\(TAB_CLIPPED_ATTRIBUTE, cut\.has\(index\)\)/);
});

// ---- 3. Empty states ----

test("3a: a tile with no art at all is Core's name tile (gunmetal, the name, the mark faintly), never a grey box", () => {
  assert.equal(empty.tileShowsName({ kind: "fallback" }), true, "Nuvio HTPC: portrait, hero and logo all failed");
  assert.equal(empty.tileShowsName({ kind: "fallback", hero: "h.jpg" }), false);
  assert.equal(empty.tileShowsName({ kind: "fallback", logo: "l.png" }), false);
  assert.equal(empty.tileShowsName({ kind: "portrait", src: "p.jpg" }), false);
  const css = empty.nameTileCss(".core-tile", "data:image/svg+xml,mark");
  assert.match(css, /\.core-tile \.core-name-tile\{position:absolute;inset:0;[^}]*background:#1A1D21/);
  assert.match(css, /\.core-name-tile::before\{content:"";[^}]*background:url\("data:image\/svg\+xml,mark"\) center\/contain no-repeat;opacity:0\.08/);
  assert.match(css, /\.core-name-tile span\{[^}]*-webkit-line-clamp:4;[^}]*color:#D6DCE4/);
  for (const file of ["coreHomeScreen.tsx", "coreHome.tsx"]) {
    const text = source(file);
    assert.match(text, /tileShowsName\(layers\)/, `${file}: the decision`);
    assert.match(text, /<div className=\{NAME_TILE_CLASS\}><span>\{(fallbackName|app\.name)\}<\/span><\/div>/, `${file}: the tile`);
    assert.match(text, /nameTileCss\("\.core-[a-z .-]+", CORE_RING_MARK\)/, `${file}: its rules`);
  }
});

test("3b: a game page with no hero art: the cover blurred and dimmed, else the Starfield", () => {
  const broken = { naturalWidth: 0, complete: true, width: 1348, height: 758 };
  const loading = { naturalWidth: 0, complete: false, width: 1348, height: 758 };
  const art = { naturalWidth: 3840, complete: true, width: 1348, height: 758 };
  const hidden = { naturalWidth: 3840, complete: true, width: 0, height: 0 };
  assert.equal(empty.heroHasArt([broken]), false);
  assert.equal(empty.heroHasArt([]), false, "no image at all");
  assert.equal(empty.heroHasArt([hidden, broken]), false, "Steam's hidden backdrop copy is not art on screen");
  assert.equal(empty.heroHasArt([broken, art]), true);
  assert.equal(empty.heroHasArt([loading]), true, "still loading: decided on the next pass");
  assert.equal(empty.heroFallback(true, { tried: 0, total: 3 }), undefined);
  assert.equal(empty.heroFallback(false, { tried: 0, total: 3 }), "pending");
  assert.equal(empty.heroFallback(false, { tried: 1, total: 3, loaded: "c.jpg" }), "cover");
  assert.equal(empty.heroFallback(false, { tried: 3, total: 3 }), "stars");
  assert.equal(empty.heroFallback(false, { tried: 0, total: 0 }), "stars", "no cover to try");
  const css = sheet({ header, appheader: { TopCapsule: "_TC", ImgSrc: "_IS" }, mainmenu: { Menu: "_MM" } }).css;
  const rule = part(css, "game-hero");
  assert.match(rule, /_TC\[data-core-hero\]\{position:relative !important;overflow:hidden !important;background-color:#000000/);
  assert.match(rule, /_TC\[data-core-hero\] \._IS\{visibility:hidden/, "Steam's broken images not drawn");
  assert.match(rule, /_TC\[data-core-hero="cover"\]::before\{content:"" !important;[^}]*background:var\(--core-hero-cover\) center \/ cover no-repeat !important;filter:blur\(28px\) brightness\(0\.45\)/);
  const host = styles.CORE_UI_HOSTS.find(item => item.id === "game-hero-stars");
  assert.deepEqual(plain(host), { id: "game-hero-stars", map: "appheader", key: "TopCapsule", minArea: 0, page: true, alone: true, when: '[data-core-hero="stars"]' });
  assert.match(source("coreUi.ts"), /if \(route === "library"\) markGameHero\(doc, dom,/);
});

test("3c: Downloads with nothing at all: Core's message in the page's middle, gone once Steam shows anything", () => {
  const made = [];
  const el = (cls = "") => {
    const node = { className: cls, children: [], textContent: "", attrs: {}, removed: false,
      setAttribute(name, value) { node.attrs[name] = value; }, appendChild(child) { node.children.push(child); child.parent = node; return child; },
      remove() { node.removed = true; if (node.parent) node.parent.children = node.parent.children.filter(c => c !== node); },
      querySelector(sel) {
        if (sel === "span") return node.children.find(c => c.tag === "span") ?? null;
        const want = sel.replace(/^:scope > /, "").replace(/^\./, "");
        const all = []; const walk = n => { for (const c of n.children) { all.push(c); walk(c); } }; walk(node);
        return all.find(c => c.className === want) ?? null;
      } };
    return node;
  };
  const page = el("_DP");
  const doc = { querySelector: sel => (sel === "._DP" ? page : null), createElement: tag => { const n = el(); n.tag = tag; made.push(n); return n; } };
  const parts = { page: "._DP", top: "._TS", item: "._SI" };
  const words = downloads.coreDownloadsWords("it");
  assert.equal(downloads.syncDownloadsEmpty(doc, parts, words), true);
  const shown = page.children[0];
  assert.equal(shown.className, downloads.DOWNLOADS_EMPTY_CLASS);
  assert.equal(shown.children[0].textContent, "Nessun download in corso", "Core's words, in the user's language");
  assert.equal(downloads.syncDownloadsEmpty(doc, parts, words), true);
  assert.equal(page.children.length, 1, "one message, not one per pass");
  // Steam shows an item: the message goes.
  const item = el("_SI"); page.appendChild(item);
  assert.equal(downloads.syncDownloadsEmpty(doc, parts, words), false);
  assert.equal(page.children.includes(shown), false);
  // Every language Core has carries the words.
  assert.equal(downloads.DOWNLOADS_LANGUAGES.length, 12);
  const css = part(sheet({ header, downloads: { DownloadsPage: "_DP" }, mainmenu: { Menu: "_MM" } }).css, "downloads-page");
  assert.match(css, /_DP > \.core-downloads-empty\{position:absolute !important;inset:0 !important;[^}]*justify-content:center/);
  assert.match(css, /\.core-downloads-empty > span\{font-family:var\(--core-font-display, inherit\) !important;font-size:28px/);
  assert.match(source("coreUi.ts"), /syncDownloadsEmpty\(doc, dom\.downloads,/);
});

// ---- 4. Low-resolution art ----

test("4: art far below the screen's size is softened (blur + dim), art at the screen's size stays sharp", () => {
  const tv = { width: 1348, height: 758 }, dpr = 3840 / 1348;
  assert.equal(empty.artNeedsSoftening({ width: 1280, height: 720 }, tv, dpr), true, "Punch-Out's 1280 px hero on the 4K TV");
  assert.equal(empty.artNeedsSoftening({ width: 3840, height: 1240 }, tv, dpr), false, "Steam's 4K library hero");
  assert.equal(empty.artNeedsSoftening({ width: 1920, height: 620 }, tv, dpr), false, "Steam's 1920 px library hero, cropped to fill the height by design");
  assert.equal(empty.artNeedsSoftening({ width: 1920, height: 1080 }, tv, 1), false, "a 1080p screen");
  assert.equal(empty.artNeedsSoftening({ width: 0, height: 0 }, tv, dpr), false, "unknown size: left as it is");
  assert.equal(empty.artNeedsSoftening({ width: 1500, height: 844 }, tv, dpr), true);
  assert.ok(Math.abs(empty.artScale({ width: 1920, height: 620 }, tv, dpr) - 2) < 0.01);
  const screen = source("coreHomeScreen.tsx");
  assert.match(screen, /\.core-screen-hero img\.core-art-soft\{filter:\$\{ART_SOFT_FILTER\};transform:scale\(\$\{ART_SOFT\.scale\}\)\}/);
  assert.match(screen, /<Art sources=\{layer\.sources\} soften=\{true\} \/>/);
  assert.equal(empty.ART_SOFT_FILTER, "blur(18px) brightness(0.55)");
});

// ---- 5. Quick Access > Core ----

test("5: Core's tab: the '+' rows on Core's rhythm, a row under the title fades instead of standing as a strip", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.ph-controls \[data-ph-available-row\]\{margin-bottom:4px!important\}/);
  assert.match(center, /\[data-ph-available-row\] \[class\*="FieldLabelRow"\]\{display:none!important\}/);
  assert.match(center, /\[\$\{SCROLLED_ATTRIBUTE\}\]:has\(\.ph-controls\)\{-webkit-mask-image:linear-gradient\(180deg,transparent 0,black \$\{TOP_FADE_PX\}px\)/);
  assert.match(center, /const stopFade=watchTopFade\(onboardingRoot\.current\);/);
  // Declared before the stylesheet that uses them.
  assert.ok(center.indexOf("export const SCROLLED_ATTRIBUTE") < center.indexOf("const css = `"));
  assert.match(source("QamShortcutsView.tsx"), /"data-ph-available-row": "",\s+style: \{[^}]*marginBottom: 4,/);
});

// ---- 6. The UI Tour ----

function tourDeps({ revealWorks = true, toastVisibleAt = 0 } = {}) {
  let now = 0;
  const events = [];
  const state = { route: "/library/home", side: 0, revealed: false, toastSent: undefined };
  const active = { game: "Activity", home: "Favorites", library: "All" };
  const tabs = { game: ["Activity", "Game Info"], home: ["Favorites"], library: ["All"] };
  const deps = {
    now: () => now, wait: async ms => { now += ms; },
    backend: {
      start: async () => ({ ok: true, run: "r" }), step: async () => {},
      page: async (run, index, key) => { events.push(`capture ${key} revealed=${state.revealed}`); return { ok: true }; },
      finish: async () => ({ ok: true }),
    },
    steam: {
      route: () => state.route, navigate: route => { state.route = route; state.revealed = false; events.push(`navigate ${route}`); },
      sideMenu: () => state.side, qamTab: () => undefined, closeMenus: () => { state.side = 0; }, escape: () => {},
      steamGame: () => 2161700, toast: body => { state.toastSent = now; events.push(`toast ${body}`); },
    },
    dom: {
      docs: () => [{ getElementsByTagName: () => ({ length: 10 }), images: [], getAnimations: () => [] }],
      tabModel: scope => ({ tabs: tabs[scope].map(id => ({ id, title: id })), active: () => active[scope], show: id => { active[scope] = id; state.revealed = false; events.push(`show ${id}`); } }),
      visible: targets => targets.includes("toast") && state.toastSent !== undefined,
      look: () => undefined, searchInput: () => undefined,
      revealTabs: () => { events.push("reveal"); if (revealWorks) state.revealed = true; },
      tabsInView: () => state.revealed,
      toastShown: text => state.toastSent !== undefined && now >= state.toastSent + toastVisibleAt && text === "Test toast",
    },
    capture: () => "{}",
    overlay: { progress: () => {}, hide: async () => {}, show: () => {} },
    cancelled: () => false,
    words: { toast: "Test toast", steamGame: "Steam game", romGame: "ROM game" },
  };
  return { deps, events };
}

test("6a: a game page's tabs are captured on screen two (row and content revealed first), the page itself on screen one", async () => {
  const { deps, events } = tourDeps();
  await tour.runTour(deps);
  assert.ok(events.includes("capture game-steam revealed=false"), "the page: screen one");
  for (const key of ["game-steam-activity", "game-steam-game-info"]) assert.ok(events.includes(`capture ${key} revealed=true`), `${key}: screen two`);
  // Revealed after the switch (the switch re-renders the page), before the capture.
  const show = events.indexOf("show Game Info"), reveal = events.indexOf("reveal", show), capture = events.indexOf("capture game-steam-game-info revealed=true");
  assert.ok(show >= 0 && show < reveal && reveal < capture);
  // Home's and the Library's tabs are never scrolled.
  assert.equal(events.filter(e => e === "reveal").length >= 2, true);
  assert.ok(!events.some((e, i) => e === "reveal" && events[i - 1]?.startsWith("show All")));
});

test("6a: a tab whose content never comes into view fails instead of capturing screen one again", async () => {
  const { deps } = tourDeps({ revealWorks: false });
  const pages = [];
  deps.backend.page = async (run, index, key, title, route, snapshot, failure) => { pages.push({ key, snapshot, failure }); return { ok: true }; };
  await tour.runTour(deps);
  const info = pages.find(page => page.key === "game-steam-game-info");
  assert.match(info.failure, /page not reached/);
  assert.equal(info.snapshot, "", "no capture of screen one passed off as the tab");
});

test("6b: the toast step waits until Core's test toast is on screen in its own window", async () => {
  const { deps, events } = tourDeps({ toastVisibleAt: 1200 });
  const page = deps.backend.page;
  const captured = [];
  deps.backend.page = async (run, index, key, title, route, snapshot, failure) => { captured.push({ key, failure, at: deps.now() }); return page(run, index, key); };
  await tour.runTour(deps);
  const toast = captured.find(item => item.key === "toast");
  assert.ok(toast, "the toast step ran");
  assert.equal(toast.failure, null);
  const sent = events.indexOf("toast Test toast");
  assert.ok(sent >= 0);
  assert.ok(toast.at >= 1200, "captured only once the toast is on screen");
  // On screen: a box wholly inside its window, visible, the window shown.
  const view = { width: 320, height: 80 };
  assert.equal(tour.toastOnScreen({ left: 20, top: 20, right: 320, bottom: 60, width: 300, height: 40 }, view, true), true);
  assert.equal(tour.toastOnScreen({ left: 320, top: 20, right: 620, bottom: 60, width: 300, height: 40 }, view, true), false, "still sliding in from the right");
  assert.equal(tour.toastOnScreen({ left: 20, top: 20, right: 320, bottom: 60, width: 300, height: 40 }, view, false), false, "hidden (opacity, visibility)");
  assert.equal(tour.toastOnScreen({ left: 20, top: 20, right: 320, bottom: 60, width: 300, height: 40 }, view, true, true), false, "its window hidden");
  assert.equal(tour.toastOnScreen({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }, view, true), false);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /toast: body => toaster\?\.toast\?\.\(\{ title: "Core", body, duration: TOAST_SHOWN_MS \}\)/);
  assert.match(panel, /revealTabs,\s+tabsInView,\s+(?:qamPageIs,\s+pageReady,\s+(?:dashboardShows|quickPaneShows),\s+(?:coreSettingsShows,\s+)?)?toastShown,/);
});
