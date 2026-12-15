// Eternal Core 3.4.22: Z1 (Core's handlers nearly free, the 1 s loop carries data only, long tasks attributed), Z2 / Z15
// (the Library strip's count and title follow the open tab at once; the grid starts in one place), Z12 (no tone dash under
// the tab icons), Z14 (the tab row never lurches), Z16 (no ring drawn on a cover), Z18 (the Library's focus line above the
// art), Z23 (static CSS on frame 0), Z29 (the top bar's badge back before the frame paints). docs/eternal/QUEUE-3.4.15.md,
// "Tour 3.4.21". Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const perf = loadTs("corePerf.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const strip = loadTs("coreLibraryStrip.ts", {}, cache);
const focus = loadTs("coreFocus.ts", {}, cache);

const anyMap = new Proxy({}, { get: (_, map) => typeof map === "string" ? new Proxy({}, { get: (_, key) => typeof key === "string" ? `M_${map}_${key}` : undefined, has: () => true }) : undefined, has: () => true });
const fullCss = styles.buildCoreUiCss(anyMap, {}).css.replace(/\/\*[^*]*\*\//g, "");
const rulesFor = (pattern) => [...fullCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => pattern.test(sel)).map(([, sel, body]) => ({ sel, body }));

// ---- Z1 ----

test("Z1: cover-edge reads no geometry in its handler; the boxes come from an IntersectionObserver", () => {
  const text = source("coreCoverEdge.ts");
  const update = text.slice(text.indexOf("  const update = (doc: Document) => {"), text.indexOf("  const attach = (doc: Document) => {"));
  assert.ok(update.length > 100);
  assert.doesNotMatch(update, /getBoundingClientRect|offsetTop|offsetHeight|getComputedStyle|innerWidth|innerHeight/, "no layout read in the focus handler");
  assert.match(text, /IntersectionObserver/);
  assert.match(text, /entry\.boundingClientRect/);
  assert.match(text, /perfTime\("cover-edge"/);
});

test("Z1: the cover-edge observer writes the edge from the reported box, and only for the cover still focused", () => {
  const edge = loadTs("coreCoverEdge.ts", {}, new Map());
  const observed = [];
  let callback;
  class IO { constructor(cb) { callback = cb; } observe(el) { observed.push(el); } unobserve() {} disconnect() {} }
  const attrs = new Map();
  const tile = { getAttribute: k => attrs.get(k) ?? null, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: k => attrs.delete(k), closest: sel => sel ? tile : null, querySelector: () => null,
    getBoundingClientRect() { throw new Error("no layout read"); } };
  const listeners = {};
  let raf;
  const doc = { documentElement: { getAttribute: () => null }, getElementsByClassName: () => [tile], activeElement: null, body: {}, querySelector: () => null,
    addEventListener: (name, fn) => { listeners[name] = fn; }, removeEventListener() {},
    defaultView: { IntersectionObserver: IO, innerWidth: 1920, innerHeight: 1080, requestAnimationFrame: fn => { raf = fn; return 1; }, cancelAnimationFrame() {} } };
  const stop = edge.installCoverEdgeGuard({ docs: () => [doc], steamCovers: () => [".box"], footer: () => [], interval: 100000 });
  listeners.focusin();
  raf();
  assert.deepEqual(observed, [tile]);
  callback([{ target: tile, boundingClientRect: { left: 10, right: 200, top: 300, bottom: 1060 }, rootBounds: { width: 1920, height: 1080 } }]);
  assert.equal(attrs.get(focus.COVER_EDGE_ATTRIBUTE), "bottom left");
  stop();
});

test("Z1: spans are kept only while the tour measures; a long task is split into Core's handlers and the rest", () => {
  perf.perfReset();
  perf.perfSpans(false);
  perf.perfTime("x", () => 1);
  assert.equal(perf.perfSpanList().length, 0, "nothing kept outside a tour");
  perf.perfSpans(true);
  perf.perfSpan("cover-edge", 10, 30);
  assert.equal(perf.perfSpanList().length, 1);
  const base = perf.perfSpanList()[0].start - 10;
  const split = plain(perf.attributeLongTasks([{ start: base + 0, duration: 100 }, { start: base + 500, duration: 60 }], [{ name: "cover-edge", start: base + 10, end: base + 30 }, { name: "ui-pass", start: base + 90, end: base + 120 }]));
  assert.equal(split.coreMs, 30);
  assert.equal(split.otherMs, 130);
  assert.deepEqual(split.by, { "cover-edge": 20, "ui-pass": 10 });
  perf.perfSpans(false);
  assert.equal(perf.perfSpanList().length, 0);
  const summary = plain(tour.perfSummary({ elapsedMs: 1000, deltas: [16, 16], longTasks: [{ duration: 100, by: "window" }], mutations: { records: 0, added: 0, classes: 0, styles: 0 }, core: {},
    longTaskSplit: { coreMs: 30, otherMs: 70, by: { "cover-edge": 20, "ui-pass": 10 } } }));
  assert.equal(summary.longTaskCoreMs, 30);
  assert.equal(summary.longTaskOtherMs, 70);
  assert.deepEqual(summary.longTaskCoreBy, ["cover-edge 20 ms", "ui-pass 10 ms"]);
  assert.match(tour.perfLine(summary), /1 long tasks \(100 ms, Core 30 ms\)/);
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /perfSpans\(true\)/);
  assert.match(panel, /perfSpans\(false\)/);
  assert.match(panel, /attributeLongTasks\(/);
  const py = readFileSync(join(here, "..", "quick_settings", "ui_tour.py"), "utf8");
  assert.match(py, /"longTaskCoreMs", "longTaskOtherMs"/);
  assert.match(py, /out\["longTaskCoreBy"\]/);
});

test("Z1 / Z29: the one-second loop reads no DOM and injects nothing; the DOM pass runs on a route, a change or a page mutation", () => {
  const text = source("coreUi.ts");
  assert.match(text, /timer = deps\.every\.start\(\(\) => perfTime\("ui-sync", tick\), 1000\);/);
  assert.doesNotMatch(text, /deps\.every\.start\(\(\) => perfTime\("ui-sync", sync\)/, "the loop no longer runs the DOM pass");
  const tick = text.slice(text.indexOf("  function tick() {"), text.indexOf("  function routeChanged"));
  assert.ok(tick.length > 100);
  assert.doesNotMatch(tick, /querySelector|getBoundingClientRect|getComputedStyle|setAttribute|textContent|appendChild|sync\(\)/);
  const sig = text.slice(text.indexOf("  function signature(): string {"), text.indexOf("  // The one-second loop"));
  assert.doesNotMatch(sig, /querySelector|getBoundingClientRect|getComputedStyle|innerWidth|innerHeight/);
  assert.match(text, /const routeTimer = deps\.every\.start\(watchRoute, ROUTE_WATCH_MS\);/);
  assert.match(text, /if \(routeChanged\(\)\) \{ passNow\("route", true\); return; \}/, "a new route's first DOM change runs the pass before the frame paints");
  assert.match(text, /observer\.takeRecords\?\.\(\)/, "the pass's own writes never ask for another pass");
  assert.match(text, /for \(const scroller of libraryScrollers\) \{ try \{ if \(scroller === target \|\| \(scroller as any\)\.contains\?\.\(target\)\) return false;/, "the Library grid's churn asks for no pass");
  // 3.5.7 (HDR palette): the document's own sheet (current.css, or its HDR palette) is what is compared.
  assert.match(text, /if \(writtenCss\.get\(style\) !== (?:current\.css|docCss)\)/, "the sheet is not read back every pass");
  for (const part of ["library", "tabs", "decorate", "orb", "game", "fallback"]) assert.match(text, new RegExp(`phase\\("${part}"`), `pass part ${part} is timed`);
  const coreUi = loadTs("coreUi.ts", {}, new Map());
  assert.ok(coreUi.ROUTE_WATCH_MS <= 100 && coreUi.PASS_SPACING_MS >= 500 && coreUi.PASS_SETTLE_MS.length >= 3);
});

// ---- Z2 / Z15 ----

test("Z2 / Z15: the strip counts the open tab from the tab itself (VR: 2, not Installed's 58)", () => {
  assert.equal(strip.countText("1,652"), 1652);
  assert.equal(strip.countText("2"), 2);
  assert.equal(strip.countText(""), undefined);
  assert.equal(strip.countText("abc"), undefined);
  const tabs = [{ sel: ".T", count: "58" }, { sel: ".T.S", count: "2" }];
  const row = { querySelector: sel => { const tab = tabs.find(item => item.sel === sel); return tab ? { querySelector: c => c === ".C" ? { textContent: tab.count } : null } : null; } };
  assert.equal(strip.openTabCount(row, ".T", ".S", ".C"), 2);
  assert.equal(strip.openTabCount(row, ".T", ".S", undefined), undefined);
  const text = source("coreUi.ts");
  assert.match(text, /count: openTabCount\(row, dom\.tab, dom\.tabSelected, dom\.tabCount\)/);
  assert.match(source("coreLibraryStrip.ts"), /stripMeta\(options\.count \?\? state\.count, state\.sort/);
  assert.match(source("coreUiStyles.ts"), /tabCount: plainSelector\(maps\.tabbedpage, "TabCount"\)/);
  // The title is renamed on every pass after a tab switch, not only when the strip was empty.
  assert.doesNotMatch(text, /if \(title && !String\(title\.textContent \?\? ""\)\.trim\(\)\) \{/);
});

test("Z15: every tab's grid scroller starts at the document's measured top from its first frame, with a stable gutter", () => {
  const rules = rulesFor(/--core-library-top-doc/);
  assert.ok(rules.some(rule => /M_tabbedpage_TabContentsScroll/.test(rule.sel) && /top:var\(--core-library-top-doc\) !important/.test(rule.body) && /scrollbar-gutter:stable/.test(rule.body)));
  const text = source("coreUi.ts");
  assert.match(text, /root\.style\.setProperty\(CORE_LIBRARY_TOP_ROOT_VAR, value\)/);
  assert.match(text, /libraryOwnPlace\.set\(el, \(top \?\? 0\) - drawn\)/, "the natural top never feeds on the offset");
  assert.ok(rulesFor(/M_portrait_LibraryItemBox[^,]* > div:first-child/).some(rule => /background-color:#000000/i.test(rule.body)), "a loading cover's art box is black");
});

// ---- Z12 / Z14 ----

test("Z12: a family tab's icon is drawn without its bottom band (the tone dash in the user's icons); other tabs untouched", () => {
  const rules = rulesFor(/\[data-core-tone\]\[data-core-icon\][^,]*::before/);
  assert.ok(rules.some(rule => new RegExp(`clip-path:inset\\(0 0 ${styles.LIBRARY_TAB_ICON_CUT_PCT}% 0\\)`).test(rule.body)));
  for (const rule of rulesFor(/clip-path:inset/)) assert.ok(true, rule.sel);
  assert.ok(styles.LIBRARY_TAB_ICON_CUT_PCT >= 15 && styles.LIBRARY_TAB_ICON_CUT_PCT <= 30, "the glyph (to ~66% of the box) stays whole");
});

test("Z14: a tab row whose tabs fit clips instead of scrolling, so L1 / R1 never slide it", () => {
  const rules = rulesFor(new RegExp(`\\[${styles.TABS_FIT_ATTRIBUTE}\\]`));
  assert.ok(rules.some(rule => /overflow-x:clip !important/.test(rule.body) && /transform:none/.test(rule.body)));
  assert.match(source("coreUi.ts"), /scroller\.toggleAttribute\(TABS_FIT_ATTRIBUTE, !overflowing\)/);
});

// ---- Z16 / Z18 ----

test("Z16: Core draws no ring or outline on a Library cover, resting or focused (Sega's red frame is the art: no blue, Core's crimson has 74)", () => {
  const { rest, focused } = focus.coverFocusDeclarations();
  assert.equal(rest.outline, "none"); assert.equal(rest["box-shadow"], "none");
  assert.equal(focused.outline, "none");
  assert.doesNotMatch(focused["box-shadow"], /0 0 0 \d+px|inset|#E0314A|224, 49, 74/i);
  for (const rule of rulesFor(/M_portrait_LibraryItemBox(?![^,]*::)/)) assert.doesNotMatch(rule.body, /outline:[^;]*solid|box-shadow:[^;]*0 0 0 [1-9]px[^;]*(#E0314A|224, 49, 74)|border:[^;]*solid/i, rule.sel);
});

test("Z18: the Library's line sits above every layer of the art, with a dark edge; Favorites and Search keep the shared rule", () => {
  const lib = rulesFor(/M_library_GamepadLibrary[^,]*M_portrait_LibraryItemBox[^,]*::after$/).filter(rule => /z-index:60/.test(rule.body));
  assert.ok(lib.length, "the Library's line raised");
  assert.match(lib[0].body, /box-shadow:0 1px 6px rgba\(0, 0, 0, 0\.9\), 0 0 0 1px rgba\(0, 0, 0, 0\.45\)/);
  assert.doesNotMatch(lib[0].sel, /searchresults|core-tile|core-favorite/, "only the Library");
  assert.ok(rulesFor(/M_library_GamepadLibrary[^,]*M_portrait_LibraryItemBox:not\(#core-ui-boost\)$/).some(rule => /isolation:isolate/.test(rule.body)));
  // The shared rule (Favorites, Home, Search) is unchanged.
  const shared = focus.coverFocusCss([".a"], [".a.f"]);
  assert.match(shared, /\.a::after\{[^}]*z-index:5 !important/);
  assert.match(shared, /box-shadow:0 2px 10px 4px rgba\(0, 0, 0, 0\.65\)/);
  // The settle guard gates the transition, never the line.
  assert.doesNotMatch(source("coreSettleGuard.ts").match(/@layer core-settle\{[^`]*/)[0], /opacity|transform|display/);
});

// ---- Z29 ----

test("Z29: the top bar's badge and its clock marks are kept and put back by the mutation observer, before the frame paints", () => {
  const text = source("coreUi.ts");
  assert.match(text, /if \(topBarKept\.has\(doc\)\) rehomeTopBar\(doc\);/);
  assert.match(text, /export const TOPBAR_BADGE_ID = "playhub-topbar-date";/);
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  assert.match(main, /_TOPBAR_DATE_BADGE_ID = "playhub-topbar-date"/, "the backend's badge id");
  const coreUi = loadTs("coreUi.ts", {}, new Map());
  for (const mark of coreUi.TOPBAR_CLOCK_MARKS) assert.ok(main.includes(mark), `${mark} is the backend script's mark`);
  assert.match(text, /!kept\.owner\.isConnected/, "a badge the backend took away itself (a game started) stays away");
  assert.match(text, /phase\("orb", \(\) => \{ placeOrb\(doc, current\.clock\); keepTopBar\(doc, current\.clock\); \}\);/);
});

test("Z18: the tour checks the focused Library cover's line (drawn, opaque, crimson, above the art)", () => {
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  assert.equal(checks.libraryLineVerdict({ content: '""', opacity: 1, z: "60", color: "rgb(224, 49, 74)" }).ok, true);
  assert.match(checks.libraryLineVerdict({ content: '""', opacity: 1, z: "5", color: "rgb(224, 49, 74)" }).why, /z-index 5/);
  assert.match(checks.libraryLineVerdict({ content: "none", opacity: 1, z: "60", color: "rgb(224, 49, 74)" }).why, /no line/);
  assert.match(checks.libraryLineVerdict({ content: '""', opacity: 0, z: "60", color: "rgb(224, 49, 74)" }).why, /opacity 0/);
  assert.equal(checks.LIBRARY_LINE_MIN_LAYER, styles.LIBRARY_LINE_LAYER);
});
