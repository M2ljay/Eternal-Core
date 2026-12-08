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
  assert.match(ui, /markHas\(doc\);\r?\n\s+phase\("attach"/, "in the pass, after the page's attributes and before the hosts");
  assert.match(ui, /if \(fresh\) markHasSoon\(doc\);/, "the mutation observer, outside the Library's grid");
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
