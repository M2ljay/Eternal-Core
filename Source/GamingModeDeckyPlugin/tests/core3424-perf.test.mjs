// Eternal Core 3.4.24 (agent m4/3424-perf; joint list P0 #1 / queue AD1, P1 #8 / AD2, P2 #14 / AD7, AD8, AD11, AD13).
// AD1: no stylesheet Core injects holds a :has() (the 3.4.23 style A/B: 466 ms/s of long tasks with them, 0 without);
// each :has() of Core's sheet is a Core-set attribute (coreHasMarks.ts), the small sheets use classes Core renders.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, "..", "src");
const source = (file) => readFileSync(join(srcDir, file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const marksTs = loadTs("coreHasMarks.ts", {}, new Map());
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const ab = loadTs("coreStyleAb.ts", {}, new Map());
// The same sheet built with the :has() rewrite switched off: the sheet as its rules are written.
const identity = { ...marksTs, stripHas: (css) => ({ css, marks: [], replaced: 0, direct: 0, dead: [] }) };
const raw = loadTs("coreUiStyles.ts", { "./coreHasMarks": identity }, new Map());

const anyMap = new Proxy({}, { get: (_, map) => typeof map === "string" ? new Proxy({}, { get: (_, key) => typeof key === "string" ? `M_${map}_${key}` : undefined, has: () => true }) : undefined, has: () => true });
// The key lists read from the live client, each key a hashed-looking class.
const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const liveMaps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key, i) => [key, `_h${map.length}${i}x${key.length}`]))]));

// ---- AD1: the rewrite itself ----

test("AD1: a :has() becomes a Core-set attribute with the same specificity; the mark's query finds its subject", () => {
  const out = marksTs.stripHas(".a .b:has(> .c):hover{color:red}");
  assert.doesNotMatch(out.css, /:has\(/);
  assert.equal(out.css, ".a .b:where([data-core-has-1]):not(.core-has-pad):hover{color:red}");
  assert.deepEqual(plain(out.marks), [{ attr: "data-core-has-1", query: ".a .b:has(> .c)", focus: false, arg: "> .c" }]);
  assert.deepEqual(plain(marksTs.selectorSpecificity(".a .b:has(> .c):hover")), plain(marksTs.selectorSpecificity(".a .b:where([data-core-has-1]):not(.core-has-pad):hover")));
});

test("AD1: specificity is kept exactly (ids, classes and types of the argument become pads)", () => {
  for (const selector of ["div:has(> input)", ".x.x:not(#core-ui-boost):has(.y.y:not(#core-ui-boost)) .z", "body:has([data-core-home-one]):not(:has([data-core-ui-header=\"backed\"])) canvas",
    ":is(.a,:has(> svg:only-child),[x])", "li:has(img, #id .k)", "a:has(> div > :is(video:has(> source),img))"]) {
    const out = marksTs.stripHas(`${selector}{x:y}`);
    const rewritten = out.css.slice(0, out.css.indexOf("{"));
    assert.doesNotMatch(rewritten, /:has\(/, selector);
    assert.deepEqual(plain(marksTs.selectorSpecificity(rewritten)), plain(marksTs.selectorSpecificity(selector)), selector);
  }
});

test("AD1: the subject of :not(:has()) and :is(..., :has()) is the compound they belong to; nested :has() stays in the query", () => {
  const out = marksTs.stripHas("html[data-core-ui] body:has([data-core-home-one]):not(:has([data-core-ui-header=\"backed\"])) .f > canvas{v:h}");
  assert.deepEqual(out.marks.map(mark => mark.query), ["html[data-core-ui] body:has([data-core-home-one]):has([data-core-ui-header=\"backed\"])", "html[data-core-ui] body:has([data-core-home-one])"]);
  assert.equal(out.marks[0].focus, true, "a Core state Core re-marks on its own change");
  assert.equal(out.marks[1].focus, false);
  const inner = marksTs.stripHas("[data-react-nav-root]:is(html[data-core-page=\"media\"]:has(.core-media-empty) *) .x{a:b}");
  assert.deepEqual(inner.marks.map(mark => mark.query), ["html[data-core-page=\"media\"]:has(.core-media-empty)"], "the subject inside :is() is <html>");
  const nested = marksTs.stripHas(":has(> :is(.menu:has([data-p]))) > :not(.menu){a:b}");
  assert.deepEqual(nested.marks.map(mark => mark.query), [":has(> :is(.menu:has([data-p])))"]);
});

test("AD1: focus states never narrow a mark's query; an argument that is a focus state makes a focus mark", () => {
  const out = marksTs.stripHas(".m .row:is(.gpfocus,:focus-visible):has(.leaf) .x,.m .row.gpfocus:focus-visible:has(.leaf) .y{a:b}");
  assert.deepEqual(out.marks.map(mark => mark.query), [".m .row:has(.leaf)"], "one mark, one query, without the focus states");
  const focus = marksTs.stripHas(".col:has(.FocusedColumn) .a,.col:has(._hashedFocused) .b,.c:has(.row:is(.gpfocus,:focus-visible)) .d{a:b}", { stateClasses: ["_hashedFocused"] });
  assert.deepEqual(focus.marks.map(mark => mark.focus), [true, true, true]);
});

test("AD1: the three focus tests Steam's classes answer take no mark", () => {
  const out = marksTs.stripHas(".i:has(.gpfocus) .a{x:y}.f:has(input:focus){x:y}.g:not(:has(input:is(.gpfocus))){x:y}");
  assert.equal(out.marks.length, 0);
  assert.equal(out.direct, 3);
  assert.match(out.css, /^\.i:where\(\.gpfocuswithin\):not\(\.core-has-pad\) \.a\{/);
  assert.match(out.css, /\.f:where\(:focus-within\):not\(\.core-has-pad\):not\(core-has-pad\)\{/);
  assert.match(out.css, /\.g:not\(:where\(\.gpfocuswithin\):not\(\.core-has-pad\):not\(core-has-pad\)\)\{/);
  assert.equal(marksTs.expandHas(out.css, out.marks), ".i:has(.gpfocus) .a{x:y}.f:has(input:focus){x:y}.g:not(:has(input:is(.gpfocus))){x:y}");
});

test("AD1: a rule Chrome never applied (a :has() nested in a :has(), outside :is()) stays out; inside :is() it is kept", () => {
  assert.equal(marksTs.nestedHasInvalid("> .a:has(.b)"), true);
  assert.equal(marksTs.nestedHasInvalid("> :first-child:not(:has(svg))"), true);
  assert.equal(marksTs.nestedHasInvalid("> div > :is(video:has(> source),img)"), false);
  const out = marksTs.stripHas(".x:has(> .a:has(.b)),.y{c:d}.z:has(> :is(v:has(s),img)){e:f}");
  assert.deepEqual(plain(out.dead), [".x:has(> .a:has(.b)),.y{c:d}"]);
  assert.match(out.css, /^\.z:where\(\[data-core-has-1\]\)/);
});

test("AD1: @media blocks are walked, @keyframes and declarations are left alone, comments kept", () => {
  const css = "/* g */.a:has(img){x:y}@media (min-width:1px){.b:has(svg){c:d}}@keyframes k{0%{opacity:0}100%{opacity:1}}.c::after{content:\":has(x)\"}";
  const out = marksTs.stripHas(css);
  assert.equal(out.marks.length, 2);
  assert.match(out.css, /^\/\* g \*\/\.a:where\(\[data-core-has-1\]\)/);
  assert.match(out.css, /@media \(min-width:1px\)\{\.b:where\(\[data-core-has-2\]\)[^{]*\{c:d\}\}/);
  assert.match(out.css, /@keyframes k\{0%\{opacity:0\}100%\{opacity:1\}\}/);
  assert.match(out.css, /content:":has\(x\)"/, "a declaration's text is not a selector");
  assert.equal(marksTs.expandHas(out.css, out.marks), css);
});

// ---- AD1: Core's whole sheet ----

for (const [name, maps] of [["every class map", anyMap], ["the live client's key lists", liveMaps]]) {
  test(`AD1: Core's sheet (${name}) holds no :has(), and is the written sheet with only the :has() parts replaced`, () => {
    const built = styles.buildCoreUiCss(maps, {});
    const written = raw.buildCoreUiCss(maps, {}).css;
    assert.ok(built.css.length > 1000, "a sheet was built");
    assert.equal(built.css.includes(":has("), false, marksTs.liveHasSelectors(built.css).join(" | "));
    assert.ok(written.includes(":has("), "the rules are still written with :has() (so the rewrite is what removed them)");
    // Rules Chrome never applied (a :has() nested in a :has(): the whole selector list is invalid) stay out, as before.
    const { dead } = marksTs.stripHas(written);
    assert.ok(dead.length <= 2, `dead rules: ${dead.length}`);
    for (const rule of dead) assert.ok(marksTs.nestedHasInvalid(rule.slice(rule.indexOf(":has(") + 5)), rule.slice(0, 120));
    const live = dead.reduce((css, rule) => css.replace(rule, ""), written);
    assert.equal(marksTs.expandHas(built.css, built.hasMarks), live, "putting every mark back gives the written sheet");
    assert.equal(styles.buildCoreUiCssSource(maps, {}).css, live);
    assert.equal(ab.splitRules(built.css).length, ab.splitRules(written).length - dead.length, "the same rules, less the dead ones");
    assert.equal(ab.sheetStats(built.css).kinds.has, 0);
    // Every mark's query is a valid selector (a one-shot query in the page).
    const doc = new JSDOM("<!doctype html><html><body></body></html>").window.document;
    // (jsdom's selector engine rejects a :has() inside a forgiving :is(), which Chrome drops alone.)
    for (const mark of built.hasMarks.filter(mark => !/:is\([^)]*:has\(/.test(mark.arg))) assert.doesNotThrow(() => doc.querySelectorAll(mark.query), mark.query);
    assert.equal(new Set(built.hasMarks.map(mark => mark.attr)).size, built.hasMarks.length);
  });
}

test("AD1: the Library's former :has() rules are marks on its tabbed page and tab row, none on a cover", () => {
  const built = styles.buildCoreUiCss(anyMap, {});
  const queries = built.hasMarks.map(mark => mark.query);
  assert.ok(queries.some(query => /M_tabbedpage_GamepadTabbedPage[^ ]*:has\(\.M_library_GamepadLibrary/.test(query)), "the tabbed page around the Library");
  assert.ok(queries.some(query => /^html\[data-core-ui\] body:has\(\.M_library_GamepadLibrary/.test(query)), "the footer's fade on the Library");
  assert.equal(queries.some(query => /M_portrait_LibraryItemBox|M_appgrid/.test(query)), false, "no mark inside the virtualized grid");
});

// ---- AD1: the marks in a document ----

test("AD1: marks are written on exactly the elements the query finds, taken off when they stop matching, focus marks alone on a focus move", () => {
  const dom = new JSDOM(`<!doctype html><html><body><div class="page"><div class="row" id="r1"><span class="leaf"></span></div><div class="row" id="r2"></div></div><div class="col" id="col"></div></body></html>`);
  const doc = dom.window.document;
  const { marks } = marksTs.stripHas(".page .row:has(.leaf){a:b}.col:has(.FocusedColumn){c:d}");
  const state = marksTs.newHasMarkState();
  assert.equal(marksTs.applyHasMarks(doc, marks, state), 1);
  assert.equal(doc.getElementById("r1").hasAttribute(marks[0].attr), true);
  assert.equal(doc.getElementById("r2").hasAttribute(marks[0].attr), false);
  assert.equal(marksTs.applyHasMarks(doc, marks, state), 0, "nothing rewritten when nothing changed");
  doc.getElementById("r1").innerHTML = "";
  doc.getElementById("r2").innerHTML = "<i class='leaf'></i>";
  doc.getElementById("col").innerHTML = "<b class='FocusedColumn'></b>";
  assert.equal(marksTs.applyHasMarks(doc, marks, state, "focus"), 1, "a focus move re-marks the focus marks only");
  assert.equal(doc.getElementById("col").hasAttribute(marks[1].attr), true);
  assert.equal(doc.getElementById("r1").hasAttribute(marks[0].attr), true, "structural marks wait for the next pass or mutation");
  marksTs.applyHasMarks(doc, marks, state);
  assert.equal(doc.getElementById("r1").hasAttribute(marks[0].attr), false);
  assert.equal(doc.getElementById("r2").hasAttribute(marks[0].attr), true);
  marksTs.clearHasMarks(doc, state);
  assert.equal(doc.querySelectorAll(`[${marks[0].attr}],[${marks[1].attr}]`).length, 0);
});

test("AD1: a marked rule styles what its :has() original styled (the rewritten sheet in a document)", () => {
  const css = ".page .row:has(> .leaf){color:rgb(1, 2, 3)}.page .row:not(:has(> .leaf)){color:rgb(4, 5, 6)}";
  const out = marksTs.stripHas(css);
  const dom = new JSDOM(`<!doctype html><html><head><style>${out.css}</style></head><body><div class="page"><div class="row" id="a"><span class="leaf"></span></div><div class="row" id="b"></div></div></body></html>`);
  const doc = dom.window.document;
  marksTs.applyHasMarks(doc, out.marks, marksTs.newHasMarkState());
  assert.equal(dom.window.getComputedStyle(doc.getElementById("a")).color, "rgb(1, 2, 3)");
  assert.equal(dom.window.getComputedStyle(doc.getElementById("b")).color, "rgb(4, 5, 6)");
});

test("AD1: coreUi writes the marks on every pass, before a new element's first frame, and on focus moves; never from the 1 s loop", () => {
  const ui = source("coreUi.ts");
  // 3.5.6 (items 2 and 4): the marks end every document's first part (sheet, attributes, marks); the hosts start the rest.
  assert.match(ui, /markHas\(doc\);\r?\n\s+heads\.set\(doc/, "in the pass, after the page's attributes and before the hosts");
  assert.match(ui, /let spent = head\.spent, mark = deps\.now\(\);\r?\n\s+try \{\r?\n\s+phase\("attach"/, "the hosts first in the rest");
  // 3.4.25 (AF7): the mutation observer hands over the changed parts (each element marked once).
  assert.match(ui, /if \(fresh\) markHasSoon\(doc, undefined, subtrees\.length < 64 \? \{ subtrees, chains \} : undefined\);/, "the mutation observer, outside the Library's grid");
  assert.match(ui, /doc\.addEventListener\("focusin", handler, true\); entry\.focus = handler;/);
  assert.match(ui, /requestAnimationFrame\(run\)/, "before the next frame paints");
  assert.match(ui, /HAS_BUDGET_MS = 24/, "within a time budget a second");
  const tick = ui.slice(ui.indexOf("  function tick() {"), ui.indexOf("  function routeChanged()"));
  assert.ok(tick.length > 100 && !/markHas/.test(tick), "the one-second loop never marks");
  assert.match(ui, /for \(const doc of \[\.\.\.hasState\.keys\(\)\]\) unmarkHas\(doc\);/, "Core UI off takes every mark off");
  assert.match(source("coreUiStyles.ts"), /const stripped = stripHas\(source, \{ stateClasses \}\);/);
});

// ---- AD1: no other sheet Core injects holds :has() ----

const SELECTOR_ONLY = new Map([
  // One-shot JavaScript queries (querySelector, matches, closest), never a stylesheet.
  ["coreUiChecks.ts", "tour checks"], ["CoreUiTourPanel.tsx", "tour queries"], ["coreUiSnapshot.ts", "snapshot targets"], ["coreUi.ts", "the Media tile query"],
  ["coreCoverEdge.ts", "the edge guard's tile query"],
  // Built into Core's sheet, where buildCoreUiCss rewrites every :has() (the tests above), or comments only.
  ["coreUiStyles.ts", "rewritten by stripHas"], ["coreHasMarks.ts", "the rewrite"], ["coreStyleAb.ts", "the A/B's filter"], ["coreUiTour.ts", "comments"], ["coreFocus.ts", "comments"],
]);
function walk(dir) {
  return readdirSync(dir).flatMap(name => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : /\.(tsx?|css)$/.test(name) ? [path] : []; });
}
test("AD1: no other source file writes :has() (every injected sheet: Health, Club, Quick Access, history, store)", () => {
  const found = [];
  for (const path of walk(srcDir)) {
    const file = relative(srcDir, path).replace(/\\/g, "/");
    if (SELECTOR_ONLY.has(file)) continue;
    if (readFileSync(path, "utf8").includes(":has(")) found.push(file);
  }
  assert.deepEqual(found, []);
  // The files that used to: each now names a class or attribute Core sets.
  assert.match(source("HealthSection.tsx"), /\.core-health-card\.gpfocus:not\(\.core-health-card-actions\)\{/);
  assert.match(source("HealthSection.tsx"), /className=\{fixes\.length > 0 \? "core-health-card core-health-card-actions" : "core-health-card"\}/);
  assert.match(source("club/ClubTab.tsx"), /\.ph-club-card:is\(\.gpfocus,\.gpfocuswithin,:focus-visible\) \.ph-club-art::after/);
  assert.match(source("ControlCenter.tsx"), /\.ph-controls \[data-ph-available-host\]\{padding-top:0!important/);
  assert.match(source("QamShortcutsView.tsx"), /element\?\.parentElement\?\.setAttribute\("data-ph-available-host", ""\)/);
  assert.match(source("ControlCenter.tsx"), /\.ph-controls\.ph-controls-quick\{padding-bottom:0\}/);
  assert.match(source("ControlCenter.tsx"), /React\.useLayoutEffect\(\(\) => \{\r?\n\s+const root = onboardingRoot\.current;/);
  assert.match(source("historyInteractions.tsx"), /\.DialogContent\[data-ph-history-full\]\{/);
  assert.match(source("PluginStorePage.tsx"), /\[data-ph-store-media\] \[class\*="ModalArtCloseButton"\]/);
  assert.match(source("PluginStorePage.tsx"), /ref=\{markStoreMediaModal\}/);
});

// ---- AD1: the UI Tour's check ----

test("AD1: checks3424Perf fails on a :has() in Core's live sheet and only notes one in another sheet", () => {
  const dom = (styleText) => new JSDOM(`<!doctype html><html><head>${styleText}</head><body></body></html>`).window.document;
  const clean = checks.checks3424Perf(dom(`<style id="core-ui-style">.a[data-core-has-1]{x:y}</style>`)).find(r => r.id === "hasRule");
  assert.equal(clean.ok, true);
  const bad = checks.checks3424Perf(dom(`<style id="core-ui-style">.a:has(.b){x:y}</style>`)).find(r => r.id === "hasRule");
  assert.equal(bad.ok, false);
  assert.match(bad.why, /core-ui-style \(1\): \.a:has\(\.b\)/);
  const plugin = checks.checks3424Perf(dom(`<style>.ph-controls:has(.x){a:b}</style>`)).find(r => r.id === "hasRule");
  assert.equal(plugin.ok, false, "a sheet naming Core's own classes counts as Core's");
  const theme = checks.checks3424Perf(dom(`<style id="theme">.steam:has(.x){a:b}</style>`)).find(r => r.id === "hasRule");
  assert.equal(theme.ok, true);
  assert.match(theme.where, /not Core's: theme \(1\)/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3424Perf\(doc\),/, "wired into pageChecks");
});

test("AD1: the style A/B step keeps reporting, and says how many :has() selectors the live sheet holds", () => {
  const tour = source("coreUiTour.ts");
  assert.match(tour, /style A\/B \(\$\{hasCount\} :has\(\) in the sheet\)/);
  const noHas = ab.AB_KIND_VARIANTS.find(variant => variant.name === "no-has");
  assert.ok(noHas, "the no-has variant still runs (now the same sheet as core)");
});

// ---- AD2: the Library's crimson line on top, and no cover under the footer ----

const edge = loadTs("coreCoverEdge.ts", {}, new Map());

test("AD2: the focused Library cover's cell is raised above its neighbours, moved with the focus, and never outside the Library", () => {
  const dom = new JSDOM(`<!doctype html><html><body><div data-core-library-scroller><div class="grid"><div class="cell" id="c1"><div class="cover" id="t1"></div></div><div class="cell" id="c2"><div class="cover" id="t2"></div></div></div></div><div class="row"><div class="core-tile" id="h"></div></div></body></html>`);
  const doc = dom.window.document;
  let lifted = edge.liftCell(doc.getElementById("t1"), undefined);
  assert.equal(lifted, doc.getElementById("c1"));
  assert.equal(doc.getElementById("c1").hasAttribute(edge.COVER_CELL_ATTRIBUTE), true);
  lifted = edge.liftCell(doc.getElementById("t2"), lifted);
  assert.equal(doc.getElementById("c1").hasAttribute(edge.COVER_CELL_ATTRIBUTE), false, "taken off the cell the focus left");
  assert.equal(doc.getElementById("c2").hasAttribute(edge.COVER_CELL_ATTRIBUTE), true);
  lifted = edge.liftCell(doc.getElementById("h"), lifted);
  assert.equal(lifted, undefined, "a Home tile is not the Library's");
  assert.equal(doc.querySelectorAll(`[${edge.COVER_CELL_ATTRIBUTE}]`).length, 0);
  assert.match(source("coreCoverEdge.ts"), /lifted\.set\(doc, liftCell\(tile, lifted\.get\(doc\)\)\);/, "on the focus move the guard already handles");
});

test("AD2: the stylesheet raises the lifted cell, puts the line on the cover's top layer, and keeps the footer's room under every cover", () => {
  const css = styles.buildCoreUiCss(anyMap, {}).css;
  const rule = css.split("\n").find(line => line.startsWith("/* library-line-3424 */")) ?? "";
  assert.match(rule, /\[data-core-library-scroller\] \[data-core-cover-cell\]:not\(#core-ui-boost\)\{position:relative !important;z-index:30 !important\}/);
  assert.match(rule, /\[data-core-library-scroller\] \.Focusable:not\(#core-ui-boost\)\{scroll-margin-bottom:51px !important\}/);
  assert.match(rule, /\.Focusable(:not\(#core-ui-boost\)){6}:is\(\.gpfocus,:focus-visible\)::after\{z-index:2147483000 !important\}/);
  assert.equal(styles.LIBRARY_COVER_BOTTOM_ROOM_PX, loadTs("coreLibraryKeeper.ts", {}, new Map()).KEEPER_BOTTOM_ROOM_PX, "the same room as the keeper's band");
});

test("AD2: the line's paint probe out-ranks Core's own pointer-events:none, so the hit test reads the line", () => {
  const css = styles.buildCoreUiCss(anyMap, {}).css;
  const most = Math.max(...ab.splitRules(css).filter(rule => /::after/.test(rule.selector) && /pointer-events:none/.test(rule.text)).flatMap(rule => marksTs.splitList(rule.selector)).map(sel => marksTs.selectorSpecificity(sel)[0]));
  const probe = marksTs.selectorSpecificity(`${checks.LINE_PROBE_SELECTOR}::after`);
  assert.ok(probe[0] > most, `probe ids ${probe[0]} vs Core's ${most}`);
  assert.match(source("coreUiChecks.ts"), /style\.textContent = `\$\{LINE_PROBE_SELECTOR\}::after\{pointer-events:auto !important\}`;/);
});

// ---- AD7, AD8, AD11, AD13 ----

test("AD7: the focused top-bar search field can never scroll its magnifier out: the input shrinks, the field clips", () => {
  const css = styles.buildCoreUiCssSource(anyMap, {}).css;
  const rule = css.split("\n").find(line => line.startsWith("/* search-field-3422 */")) ?? "";
  assert.match(rule, /:focus-within[^{]*\{overflow:clip !important\}/);
  assert.match(rule, /:focus-within > input[^{]*\{flex:1 1 0 !important;min-width:0 !important;width:auto !important;max-width:100% !important\}/);
});

test("AD8: an app already in Steam shows its own icon (shortcut data, Steam's icon URL, its icon hash, its logo), the grid only without one", () => {
  const apps = loadTs("coreApps.tsx", { "./decky": { DFL: {}, SP_REACT: {} }, "react-icons/fi": {} }, new Map());
  const store = (overview, extra = {}) => ({ GetAppOverviewByAppID: () => overview, ...extra });
  assert.equal(apps.steamAppIcon(1, store({ icon_data: "AAAA", icon_data_format: "png" })), "data:image/png;base64,AAAA");
  assert.equal(apps.steamAppIcon(1, store({}, { GetIconURLForApp: () => "/customimages/1_icon.png" })), "/customimages/1_icon.png");
  assert.equal(apps.steamAppIcon(7, store({ icon_hash: "abcdef0123" })), "https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/7/abcdef0123.jpg");
  assert.equal(apps.steamAppIcon(7, store({}, { GetCachedLogoURLForApp: () => "/assets/7/logo.png" })), "/assets/7/logo.png");
  assert.equal(apps.steamAppIcon(7, store(undefined)), undefined);
  assert.match(source("coreApps.tsx"), /icon=\{steamAppIcon\(app\.appid\)\}/);
  assert.match(source("coreApps.tsx"), /onError=\{\(\) => setFailed\(true\)\}/, "a broken icon falls back to the glyph");
});

test("AD11: entries in Quick Access > Notifications run no animation; a settle timeout names what it waited for", () => {
  const css = styles.buildCoreUiCssSource(anyMap, {}).css;
  assert.match(css, /\[data-core-notif\],html\[data-core-ui\] \[data-core-notif\] \*,[^{]*NewIndicator[^{]*\{animation:none !important\}/);
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  const anim = (name, endTime, target) => ({ playState: "running", animationName: name, effect: { target, getComputedTiming: () => ({ endTime, iterations: 1 }) } });
  const el = { tagName: "DIV", className: "row new" };
  const doc = { getAnimations: () => [anim("pulse", 4000, el), anim("glow", Infinity, el)] };
  const sample = tour.domSample([doc], true);
  assert.equal(sample.animations, 1, "an endless one is never waited for");
  assert.deepEqual(plain(sample.running), ["pulse on div.row.new"]);
  assert.equal(tour.settleReason(sample), "timeout: 1 animation(s) still running (pulse on div.row.new)");
});

test("AD13: the Club name field is grey #4B545D when it holds the focus; the check no longer counts focus elsewhere in the Club", () => {
  assert.match(source("club/ClubTab.tsx"), /\.ph-club-name-row>:first-child:focus-within input,\.ph-club-name-row>\.gpfocuswithin:first-child input\{\$\{coreFocus\("row"/);
  const doc = new JSDOM(`<!doctype html><html><body><div class="gpfocuswithin"><div class="ph-club-name"><div class="ph-club-name-row"><div><input></div></div></div><button class="gpfocus">Save</button></div></body></html>`).window.document;
  const view = doc.defaultView;
  const input = doc.querySelector("input");
  input.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 });
  const results = checks.pageChecks(doc, {}).filter(r => r.id === "consoles" && /Club name field is rgba/.test(r.why ?? ""));
  assert.deepEqual(results, [], "focus on the Save button is not the field's");
  void view;
});

// ---- Vonn's TV review C, D, E ----

test("C, E: the open Completed tab's trophy is gold #F5C451, the open VR tab's icon Aincrad purple #B44CFF", () => {
  assert.deepEqual(plain(styles.LIBRARY_TAB_TINTS), { completed: "#F5C451", vr: "#B44CFF" });
  const css = styles.buildCoreUiCssSource(anyMap, {}).css;
  assert.match(css, /\[data-core-tab="completed"\]\[data-core-icon\][^{]*::before\{background-color:#F5C451 !important;background-image:none !important;-webkit-mask:var\(--core-icon\)/);
  assert.match(css, /\[data-core-tab="vr"\]\[data-core-icon\][^{]*::before\{background-color:#B44CFF !important/);
});

test("E: the VR tab's icon is Aincrad's visor (the master's one-colour heart, slit cut out), whatever the user's icon map says", () => {
  const icons = loadTs("coreLibraryIcons.ts", {}, new Map());
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  const svg = icons.nerveGearIconSvg();
  const paths = art.FAMILY_HEARTS.aincrad.mono.match(/<path\b[^>]*\/>/g);
  for (const path of paths) assert.ok(svg.includes(path), "every path is the master's own");
  assert.match(svg, /<path [^>]*fill="#FFFFFF" fill-rule="evenodd"\/>/, "Mark V: one even-odd path, the slit cut out");
  const pick = icons.tabIconPick("VR", icons.matchTab("VR"), { tabs: { VR: "data:image/png;base64,AAAA" } });
  assert.equal(pick.url, icons.nerveGearIconUrl());
  assert.notEqual(icons.tabIconPick("Installed", icons.matchTab("Installed"), undefined).url, icons.nerveGearIconUrl());
});

test("D: every Aincrad mark is purple (#B44CFF; brand master v6.3: light #DFABFF, deep #521A96); PlayStation keeps its blue", () => {
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  assert.deepEqual([art.FAMILY_INFO.aincrad.colour, art.FAMILY_INFO.aincrad.light, art.FAMILY_INFO.aincrad.dark], ["#B44CFF", "#DFABFF", "#521A96"]);
  const old = /#(3E8BFF|9CC4FF|1A4EA6|12285C|2357B8|6BA8FF|0B193D|081633|5AA0FF|1E4AA8|9CE5FF|0C2252)\b/i;
  const aincrad = [JSON.stringify(art.FAMILY_HEARTS.aincrad), JSON.stringify(art.FAMILY_EMBLEMS.aincrad), JSON.stringify(art.FAMILY_KEYHOLES.aincrad), JSON.stringify(art.FAMILY_LOCK_PARTS.aincrad)].join("");
  assert.doesNotMatch(aincrad, old);
  assert.match(aincrad, /#B44CFF/);
  for (const file of ["coreMarkArt.ts"]) assert.doesNotMatch(source(file), old, file);
  for (const file of ["../screensaver/logic.js", "../screensaver/marks.js"]) assert.doesNotMatch(source(file), old, file);
  assert.match(source("../screensaver/logic.js"), /const FAMILY = \["#E0314A", "#B44CFF",/);
  assert.equal(styles.LIBRARY_BRAND_COLOURS.playstation, "#3E8BFF");
});
