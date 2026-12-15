// Eternal Core 3.4.23 (agent m4/3423-perf; QUEUE-3.4.15 "Tour 3.4.22" AB1-AB3 and "Vonn's TV review of 3.4.22" AC1, AC2,
// AC7, AC8): the Library's stylesheet A/B, the Library's strip / footer / grid stability, the cover line's paint test,
// brand-coloured console icons, Achievements drawn as data arrives and as 2:3 covers, the Apps page's Steam row, the
// avatar's download arc, the search magnifier's gutter, and the generic truncated-title and runaway-icon checks.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const ab = loadTs("coreStyleAb.ts", {}, new Map());
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const keeper = loadTs("coreLibraryKeeper.ts", {}, new Map());

const anyMap = new Proxy({}, { get: (_, map) => typeof map === "string" ? new Proxy({}, { get: (_, key) => typeof key === "string" ? `M_${map}_${key}` : undefined, has: () => true }) : undefined, has: () => true });
const fullCss = styles.buildCoreUiCssSource(anyMap, {}).css;

// ---- AB1: the stylesheet A/B ----

const SHEET = "/* alpha */.a:has(> .b){color:red}.c [class*=\"x\"]{color:blue}@media (min-width: 1px){.d *{margin:0}}/* beta */.e::after{content:\"{}\"}@keyframes k{0%{opacity:0}100%{opacity:1}}.f,.g{top:0}";

test("AB1: the sheet splits into rules tagged with their group and @media", () => {
  const rules = ab.splitRules(SHEET);
  assert.deepEqual(rules.map(rule => [rule.group, rule.selector]), [["alpha", ".a:has(> .b)"], ["alpha", ".c [class*=\"x\"]"], ["alpha", ".d *"], ["beta", ".e::after"], ["beta", ""], ["beta", ".f,.g"]]);
  assert.equal(rules[2].media, "@media (min-width: 1px)");
  assert.deepEqual(ab.sheetGroups(SHEET), ["alpha", "beta"]);
});

test("AB1: selectors are counted by kind", () => {
  assert.deepEqual(ab.selectorKinds(".a:has(> .b)"), ["has"]);
  assert.deepEqual(ab.selectorKinds(".c [class*=\"x\"]"), ["substring"]);
  assert.deepEqual(ab.selectorKinds(".d *"), ["universal"]);
  assert.deepEqual(ab.selectorKinds('[data-x="*"] .y'), []);
  assert.ok(ab.selectorKinds(".e *::after").includes("universal") && ab.selectorKinds(".e *::after").includes("pseudo"));
  const stats = ab.sheetStats(SHEET);
  assert.equal(stats.selectors, 6);
  assert.deepEqual(plain(stats.kinds), { has: 1, substring: 1, universal: 1, pseudo: 1, is: 0 });
  assert.equal(stats.groups, 2);
  assert.ok(stats.bytes > 100);
});

test("AB1: a filtered sheet drops a kind or a group and keeps everything else (at-rules included)", () => {
  const noHas = ab.filterSheet(SHEET, { name: "no-has", drop: ["has"] });
  assert.doesNotMatch(noHas, /:has\(/);
  assert.match(noHas, /@media \(min-width: 1px\)\{\.d \*\{margin:0\}\}/);
  assert.match(noHas, /@keyframes k/);
  const noAlpha = ab.filterSheet(SHEET, { name: "groups", groups: ["alpha"] });
  assert.doesNotMatch(noAlpha, /\.a:has|\.c |\.d \*/);
  assert.match(noAlpha, /\.e::after\{content:"\{\}"\}/);
});

test("AB1: Core's real sheet parses into its named groups, and its :has() count is reported", () => {
  const stats = ab.sheetStats(fullCss);
  assert.ok(stats.groups > 50, `groups: ${stats.groups}`);
  assert.ok(stats.kinds.has > 100, `has: ${stats.kinds.has}`);
  assert.equal(ab.filterSheet(fullCss, { name: "no-has", drop: ["has"] }).includes(":has("), false);
});

test("AB1: the verdict says plainly whether the long tasks are Steam's own", () => {
  const run = (name, longTaskMs, extra = {}) => ({ name, ms: 10000, frames: 600, p95Ms: 40, over33: 10, longTasks: 20, longTaskMs, ...extra });
  const steams = ab.abVerdict([run("core", 3500), run("off", 3300), run("no-has", 3400), run("core", 3600)]);
  assert.equal(steams.steams, true);
  assert.match(steams.line, /the long tasks are Steam's own/);
  const ours = ab.abVerdict([run("core", 3500), run("off", 600), run("no-has", 900), run("no-substring", 3400)]);
  assert.equal(ours.steams, false);
  assert.match(ours.line, /Core's sheet makes Steam's work expensive; cheapest without no-has: 90 ms\/s/);
  assert.match(ab.abVerdict([run("core", 1000)]).line, /not measured/);
  assert.deepEqual(ab.bisectNext(["a", "b", "c", "d"], run("x", 500, { groups: ["a", "b"] }), run("y", 3000, { groups: ["c", "d"] })), ["a", "b"]);
  assert.equal(ab.bisectNext(["a", "b"], run("x", 1000, { groups: ["a"] }), run("y", 1050, { groups: ["b"] })), undefined);
});

test("AB1: a variant switches Core's sheet off or swaps in the filtered copy, and restore always undoes it", () => {
  const { window } = new JSDOM(`<!doctype html><html><head><style id="${ab.CORE_SHEET_ID}">${SHEET}</style></head><body></body></html>`);
  const doc = window.document;
  const sheet = doc.getElementById(ab.CORE_SHEET_ID);
  assert.equal(ab.applyStyleVariant(doc, { name: "off", off: true }), true);
  assert.equal(sheet.media, "not all");
  assert.equal(doc.getElementById(ab.AB_SHEET_ID), null);
  ab.applyStyleVariant(doc, { name: "no-has", drop: ["has"] });
  const copy = doc.getElementById(ab.AB_SHEET_ID);
  assert.ok(copy && copy.nextElementSibling === sheet, "the filtered copy sits just before Core's sheet");
  assert.doesNotMatch(copy.textContent, /:has\(/);
  ab.restoreStyleVariant(doc);
  assert.equal(sheet.media, "");
  assert.equal(doc.getElementById(ab.AB_SHEET_ID), null);
  assert.equal(ab.applyStyleVariant({ getElementById: () => null }, { name: "off", off: true }), false);
});

test("AB1: the tour walks the A/B on the Library, restores the sheet in a finally, and records every variant", () => {
  const text = source("coreUiTour.ts");
  assert.match(text, /if \(deps\.styleAb && deps\.dom\.focusWalker && deps\.perf\) await styleAbStep/);
  assert.match(text, /finally \{ safe\(\(\) => ab\.restore\(\), undefined\); \}/);
  assert.match(text, /`\$\{STYLE_AB_KEY\}-\$\{variant\.name\}\$\{round === 2 \? "-r2" : ""\}`/, "3.5.7: each variant twice, the second run its own page");
  assert.match(text, /styleAb: \{ stats, results, averaged, averages, verdict: verdict\.line, steams: verdict\.steams \}/);
  assert.equal(tour.STYLE_AB_KEY.startsWith("library"), false, "the A/B's pages never count as Library walks in index.json's perf line");
  assert.deepEqual(plain(tour.abResultOf("off", { ms: 5000, frames: 300, p95Ms: 30, over33: 2, longTasks: 4, longTaskMs: 400, longTaskCoreMs: 3 })),
    { name: "off", ms: 5000, frames: 300, p95Ms: 30, over33: 2, longTasks: 4, longTaskMs: 400, longTaskCoreMs: 3 });
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /stepUp: async \(\) => move\(DIR_UP\)/);
  assert.match(panel, /variants: AB_KIND_VARIANTS, verdict: abVerdict, bisectNext/);
});

// ---- AB2 / AC2: the strip, the footer and the grid in one place ----

test("AB2: library-chrome fails on a moved strip or footer, a moved grid, and covers under the strip", () => {
  const shot = (key, extra = {}) => ({ key, strip: { top: 114, height: 30 }, footer: { top: 717.2, height: 41 }, gridTop: 144, shown: true, ...extra });
  assert.equal(tour.libraryChromeStability([shot("library-all-games"), shot("library-all-games-2"), shot("library-nintendo")]).ok, true);
  const moved = tour.libraryChromeStability([shot("library-all-games"), shot("library-nintendo", { strip: { top: 120, height: 30 }, footer: { top: 700, height: 58 } })]);
  assert.equal(moved.ok, false);
  assert.match(moved.failures.join("; "), /strip at 120\+30 on library-nintendo, 114\+30 on library-all-games/);
  assert.match(moved.failures.join("; "), /footer at 700\+58/);
  const under = tour.libraryChromeStability([shot("library-all-games", { gridTop: 130 })]);
  assert.match(under.failures.join("; "), /covers scroll under the strip on library-all-games \(grid top 130 px, strip bottom 144 px\)/);
  assert.equal(tour.libraryChromeOf(JSON.stringify({ checks: { libraryChrome: { gridTop: 144 } } }), "library-x").key, "library-x");
});

test("AB2: the chrome geometry reads the 3.4.22 snapshot's nodes (strip, footer, scroller)", () => {
  // json/10-library-all-games-3.json: [data-core-focus-strip] fixed at 114 (30 high), the footer [data-core-ui-chrome="clear"]
  // at 717.248 (41 high), the grid [data-core-library-scroller="top"] from 144; the top bar carries data-core-ui-header.
  const { window } = new JSDOM(`<!doctype html><html><body><div data-core-ui-chrome="black" data-core-ui-header id="h"></div><div data-core-library-scroller="top" id="g"></div><div data-core-focus-strip id="s"></div><div data-core-ui-chrome="clear" id="f"></div></body></html>`);
  const doc = window.document;
  Object.defineProperty(window, "innerHeight", { value: 758 });
  const rects = { h: [0, 0, 1348, 40], g: [0, 144, 1348, 614], s: [0, 114, 1348, 30], f: [0, 717.248, 1348, 41] };
  for (const [id, [x, y, w, hgt]] of Object.entries(rects)) doc.getElementById(id).getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + hgt, width: w, height: hgt });
  assert.deepEqual(plain(checks.libraryChromeGeometry(doc)), { strip: { top: 114, height: 30 }, footer: { top: 717.2, height: 41 }, gridTop: 144, shown: true });
});

test("AB2: the keeper looks again after its own scroll (Steam's grid can scroll back)", () => {
  assert.equal(keeper.KEEPER_MAX_CORRECTIONS, 2);
  const text = source("coreLibraryKeeper.ts");
  assert.match(text, /if \(corrections\+\+ < KEEPER_MAX_CORRECTIONS - 1\) \{ waits = 0; lastTop = NaN; timer = view\?\.setTimeout\?\.\(check, KEEPER_DELAY_MS\); \}/);
  assert.match(text, /waits = 0; lastTop = NaN; corrections = 0;/);
});

// ---- AC2: the cover line and the console tab icons ----

test("AC2: the Library line is drawn plain (no blend, clip or mask left from Steam's glow)", () => {
  const css = styles.libraryLine3423Css([".lib .box"]);
  for (const part of ["mix-blend-mode:normal !important", "clip-path:none !important", "mask:none !important", "-webkit-mask:none !important", "position:absolute !important", "visibility:visible !important"])
    assert.ok(css.includes(part), part);
  assert.match(css, /^\.lib \.box::after\{/);
  assert.match(fullCss, /LibraryItemBox(?::not\(#core-ui-boost\))?::after\{mix-blend-mode:normal !important/);
});

test("AC2: libraryLinePaint names what paints over the line, and a blended line fails", () => {
  assert.equal(checks.linePaintVerdict({ hits: [true, true, true], line: "" }).ok, true);
  const over = checks.linePaintVerdict({ hits: [false, true, false], top: "img._24_AuLm (inside the cover)", chain: "img z=auto op=1 pos=absolute", line: "line pos=absolute" });
  assert.equal(over.ok, false);
  assert.match(over.why, /1\/3 points\): img\._24_AuLm \(inside the cover\) paints over it/);
  assert.match(over.where, /z=auto op=1 pos=absolute/);
  assert.match(source("coreUiChecks.ts"), /if \(blend !== "normal" \|\| clip !== "none" \|\| mask !== "none"\) return \[\{ id: "libraryLinePaint", ok: false/);
  assert.match(source("coreUiChecks.ts"), /out\.push\(\.\.\.checkLibraryLinePaint\(doc, cover\)\);/);
});

test("AC2: the open console tab's icon takes its brand colour through a mask; one line only", () => {
  assert.deepEqual(plain(checks.BRAND_COLOURS), plain(styles.LIBRARY_BRAND_COLOURS));
  assert.deepEqual(plain(styles.LIBRARY_BRAND_COLOURS), { playstation: "#3E8BFF", nintendo: "#E60012", sega: "#0089CF", xbox: "#107C10", retro: "#FF8A1F" });
  const t = (id) => ({ libraryTabSelected: [".T.S"], libraryTabTitle: [".TT"] })[id] ?? [];
  const css = styles.libraryBrandIconCss([".scope"], t);
  assert.ok(css.includes('.scope .T.S[data-core-tab][data-core-tone="playstation"][data-core-icon] .TT::before{background-color:#3E8BFF !important'));
  assert.ok(css.includes("-webkit-mask:var(--core-icon) center / contain no-repeat !important"));
  assert.match(fullCss, /data-core-tone="sega"\]\[data-core-icon\] [^{]*M_tabbedpage_TabTitle[^{]*::before\{background-color:#0089CF/);
  // Verdicts: the open PlayStation tab tinted, the rest not, one marker.
  const ok = checks.brandIconVerdict([{ tone: "playstation", selected: true, fill: "62,139,255", masked: true, lines: 1 }, { tone: "nintendo", selected: false, fill: "", masked: false, lines: 0 }]);
  assert.deepEqual(plain(ok), [{ id: "brandIcon", ok: true }]);
  const bad = checks.brandIconVerdict([{ tone: "sega", selected: true, fill: "", masked: false, lines: 1 }, { tone: undefined, selected: false, fill: "", masked: false, lines: 1 }]);
  assert.match(bad.map(r => r.why).join("; "), /open sega tab's icon is not tinted \(no mask\), not #0089CF; 2 tabs carry a marker/);
});

// ---- AB3 / AC1: Home > Achievements ----

test("AB3: Achievements draws what has answered at once (partial models) and stamps when it mounted", () => {
  const text = source("CoreAchievementsTab.tsx");
  assert.match(text, /export async function loadAchievements\(partial\?: \(model: AchievementsModel\) => void\)/);
  assert.match(text, /report\(\);\r?\n  if \(all\.length < RECENT_LIMIT\)/);
  assert.match(text, /loadAchievements\(model => \{ if \(alive && modelHasData\(model\)\) setEarly\(model\); \}\)/);
  assert.match(text, /"data-core-achtab-since": String\(since\)/);
  assert.match(text, /data && settled \? text\.achievementsEmpty : "…"/);
});

test("AB3: achievementsLoading fails a tab still on its loading marks long after it opened", () => {
  assert.deepEqual(plain(checks.achievementsLoadingVerdict({ state: "loading", ageMs: 3000, marks: 2 })), []);
  const stuck = checks.achievementsLoadingVerdict({ state: "loading", ageMs: 20000, marks: 2 });
  assert.equal(stuck[0].ok, false);
  assert.match(stuck[0].why, /still loading 20 s after the tab opened \(2 "…" mark\(s\) on screen\)/);
  assert.equal(checks.achievementsLoadingVerdict({ state: "read", ageMs: 20000, marks: 0 })[0].ok, true);
});

test("AC1: Closest to 100% covers are 2:3, drawn whole on black, no blur", () => {
  const text = source("CoreAchievementsTab.tsx");
  assert.match(text, /\.core-ach-card \.core-ach-art\{aspect-ratio:2\/3;background:#000000;filter:none\}/);
  assert.match(text, /\.core-ach-card \.core-ach-art img\{object-fit:contain;object-position:center;filter:none\}/);
  assert.equal(checks.achievementsArtVerdict([{ width: 200, height: 300, fit: "contain", natural: 1, blurred: false }])[0].ok, true);
  assert.match(checks.achievementsArtVerdict([{ width: 200, height: 200, fit: "cover", blurred: false }])[0].why, /200x200, not 2:3/);
  assert.match(checks.achievementsArtVerdict([{ width: 200, height: 300, fit: "cover", natural: 0.47, blurred: false }])[0].why, /cropped/);
  assert.match(checks.achievementsArtVerdict([{ width: 200, height: 300, fit: "contain", blurred: true }])[0].why, /blurred fill/);
});

test("AC1: Apps: gunmetal slot, Core's plate on focus (never teal), and the TV apps already in Steam", () => {
  const text = source("coreApps.tsx");
  assert.match(text, /export const APPS_ADD_GUNMETAL = CORE_QAM\.slate;/);
  assert.match(text, /\.core-app-tile:is\(\.gpfocus,:focus-visible\):not\(#core-apps-a\):not\(#core-apps-b\)\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/);
  assert.match(text, /data-core-apps-steam=\{String\(media\.length\)\}/);
  assert.match(text, /data-core-apps-steam-tile=""/);
  assert.equal(checks.tealOrLight("120,220,210", 1), true);
  assert.equal(checks.tealOrLight("230,232,235", 0.9), true);
  assert.equal(checks.tealOrLight("75,84,93", 1), false);
  assert.equal(checks.tealOrLight("35,40,46", 1), false);
  assert.match(checks.appsPageVerdict({ empty: true, steamApps: 2, row: 0 })[0].why, /no row of the 2 TV \/ media app/);
  assert.match(checks.appsPageVerdict({ teal: "div x", empty: false, steamApps: 0, row: 0 })[0].why, /teal or light/);
  assert.equal(checks.appsPageVerdict({ empty: true, steamApps: 2, row: 2 })[0].ok, true);
});

test("AC1: the TV / media apps are Steam's non-Steam shortcuts with a media name, not already Core's", () => {
  // coreApps.tsx imports React through ./decky: its pure helpers are read from the source and run here.
  const text = source("coreApps.tsx");
  const list = JSON.parse(/export const STEAM_MEDIA_APPS = (\[[^\]]+\])/.exec(text)[1].replace(/\r?\n/g, ""));
  assert.ok(list.includes("stremio") && list.includes("nuvio"));
  assert.match(text, /if \(Number\(app\?\.app_type\) !== SHORTCUT_APP_TYPE\) continue;/);
  assert.match(text, /const SHORTCUT_APP_TYPE = 1073741824;/);
});

// ---- AC7: the avatar's download arc ----

test("AC7: the arc is found on the top bar's avatar and drawn again on the tick when Steam's re-render dropped it", () => {
  const ring = loadTs("coreAvatarRing.ts", {}, new Map());
  const { window } = new JSDOM(`<!doctype html><html><body><div class="avatarHolder" id="other"></div><div data-core-ui-header><div class="avatarHolder" id="bar"></div></div></body></html>`);
  assert.equal(ring.avatarHolderIn(window.document).id, "bar");
  assert.match(source("coreAvatarRing.ts"), /if \(progress !== undefined\) each\(docs, root => \{ const holder = avatarHolderIn\(root\.ownerDocument\); if \(holder && !holder\.querySelector\?\.\(`\[\$\{AVATAR_ARC_ATTRIBUTE\}\]`\)\) drawArc\(root, progress\); \}\);/);
  assert.match(checks.headerDownloadVerdict({ downloading: true, arc: false })[0].why, /no crimson arc/);
  assert.match(checks.headerDownloadVerdict({ downloading: false, arc: false, steamIcon: "div.x" })[0].why, /Steam's download icon is drawn/);
  assert.deepEqual(plain(checks.headerDownloadVerdict({ downloading: false, arc: false })), []);
  assert.equal(checks.headerDownloadVerdict({ downloading: true, arc: true })[0].ok, true);
});

// ---- AC8: the search magnifier ----

test("AC8: the focused field's magnifier keeps clear of the bar's gutter; the check measures both ways", () => {
  assert.equal(styles.SEARCH_ICON_GAP_PX, 4);
  assert.match(fullCss, /> svg:first-of-type\{left:auto !important;right:auto !important;margin-left:4px !important;flex-shrink:0 !important/);
  const field = { left: 1000, right: 1320, top: 0, bottom: 40 };
  assert.equal(checks.searchIconVerdict(field, { left: 1020, right: 1038, top: 11, bottom: 29 }, true).ok, true);
  assert.match(checks.searchIconVerdict(field, { left: 1005, right: 1023, top: 11, bottom: 29 }, true).why, /starts 5 px in, over the crimson bar \(wants 13\)/);
  assert.match(checks.searchIconVerdict(field, { left: 994, right: 1012, top: 11, bottom: 29 }, true).why, /clipped by its field/);
  assert.match(source("coreUiTour.ts"), /key: "search", title: t\.search, enter: navigate\("\/search"\), expect: \{ route: \/\^\\\/search\/ \}, scroll: "grid"/);
});

// ---- Generic checks ----

test("truncatedTitle and runawayIcon: verdicts and a jsdom page", () => {
  assert.match(checks.truncatedVerdict(["Assem", "Awesome"])[0].why, /cut with an ellipsis: "Assem", "Awesome"/);
  assert.equal(checks.truncatedVerdict([])[0].ok, true);
  assert.match(checks.runawayVerdict([{ where: "div.amHeader", width: 280, height: 280 }])[0].why, /280x280 px in a title or header \(max 48\)/);
  const { window } = new JSDOM(`<!doctype html><html data-core-page="other"><body><div class="amHeader"><svg id="big"></svg></div><h2 id="t">Assemble</h2></body></html>`);
  const doc = window.document;
  doc.getElementById("big").getBoundingClientRect = () => ({ left: 0, top: 0, right: 280, bottom: 280, width: 280, height: 280 });
  const heading = doc.getElementById("t");
  heading.getBoundingClientRect = () => ({ left: 0, top: 300, right: 60, bottom: 320, width: 60, height: 20 });
  heading.style.textOverflow = "ellipsis";
  Object.defineProperty(heading, "scrollWidth", { value: 90 });
  Object.defineProperty(heading, "clientWidth", { value: 60 });
  const results = checks.checks3423(doc, {});
  assert.equal(results.find(r => r.id === "runawayIcon").ok, false);
  assert.equal(results.find(r => r.id === "truncatedTitle").ok, false);
});

test("the tour opens the plugins' full-screen pages and the top bar's field", () => {
  assert.equal(tour.PLUGIN_PAGES.mix.page, "/awesome-mix/youtube-music-big-picture");
  assert.equal(tour.PLUGIN_PAGES.mix.nowPlaying, "/awesome-mix/fullscreen");
  assert.equal(tour.PLUGIN_PAGES.assemble.page, "/discord");
  assert.match(tour.PLUGIN_PAGES.collector.page, /^\/the-collector\/console\//);
  assert.deepEqual(tour.PLUGIN_PAGES.mix.tabs.map(([label]) => label), ["library", "podcasts", "settings"]);
  assert.ok(tour.validKey(tour.HEADER_SEARCH_KEY));
  const text = source("coreUiTour.ts");
  assert.match(text, /await pluginPageSteps\(deps, runStep, t\);/);
  assert.match(source("CoreUiTourPanel.tsx"), /\[role="tablist"\] \[role="tab"\]/);
});
