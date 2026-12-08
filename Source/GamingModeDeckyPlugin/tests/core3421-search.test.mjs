// Eternal Core 3.4.21 (Y7, Y13, tour 3.4.20 49 / 50 and their snapshots json/49-search.json, json/50-search-focused.json):
// the Search pill weighted over the top bar's rules and centred under the bar above the tabs, the voice chip an outlined
// glyph, no line under the placeholder, Search's tabs without the Library's icons, the coverless gradient and tick only
// on coverless results (marked at runtime), and Core's cover focus on the marked art.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const search = loadTs("coreSearchPage.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const icons = loadTs("coreLibraryIcons.ts", {}, cache);

// The class names the tour's snapshot shows for Search (json/49): Steam's header, the search field's holder (the pill),
// the tabbed page and its tabs, a result and its LibraryImageWithName.
const MAPS = { header: { Header: "_1E_SL1bTibeQ3PQRBZoS_-" }, searchbar: { SearchFieldBackground: "_3F4YRi5x8CjExTV0rOdSL-", SearchBox: "_2a1-sPpExCp24Q8dfImB0a", SearchIconLeft: "_2Ya83QVfgqLema1GlOi9_C", SearchIconRight: "_1Ka4TMacsEnWHBXCx3gp52" },
  searchresults: { GamepadSearch: "P_AlEAb9tP0lcq1K5lA_z", ResultsRow: "_RR", ResultTemplate: "_2AspdzRb6jdNiu9dLgTm5Q", LibraryImageWithName: "_3vyTQYwBNtW_e953TTBg9D" },
  tabbedpage: { Tab: "_3eEbSktrstBdLk0dVpnKVI", TabTitle: "_1nq0ibcuVEbRv0z_wk9pIQ", Selected: "_3Gp1bACHx__POxmy6Gd3kG", TabRow: "_19z_50-qWZWxcgXfWNtSWb", GamepadTabbedPage: "_3IBLc81yyL08OJ7rfKtF00" } };
const sheet = styles.buildCoreUiCss(MAPS, {});
const fullCss = sheet.css;
const part = (id) => (fullCss.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "");
const B = styles.CORE_UI_BOOST;

// Specificity of one compound selector list entry (ids, classes/attributes/pseudo-classes, types), enough for the
// selectors these rules write (:not(#id) counts its id, :is/:has their argument).
function specificity(selector) {
  let ids = 0, classes = 0, types = 0;
  let s = selector.replace(/::?(before|after|placeholder)/g, () => { types++; return ""; });
  s = s.replace(/:not\(#[^)]+\)/g, () => { ids++; return ""; });
  s = s.replace(/:(is|has|not)\(([^()]|\([^()]*\))*\)/g, (match) => { classes++; return ""; });
  s = s.replace(/\[[^\]]*\]/g, () => { classes++; return ""; });
  s = s.replace(/\.[A-Za-z0-9_-]+/g, () => { classes++; return ""; });
  s = s.replace(/:[a-z-]+/g, () => { classes++; return ""; });
  for (const word of s.split(/[\s>+~]+/)) if (/^[a-z]+$/i.test(word)) types++;
  return [ids, classes, types];
}
const beats = (a, b) => { for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i]; } return false; };
const rulesFor = (css, test) => css.split("}").map(rule => rule.split("{")).filter(([sel, body]) => sel && body && test(sel, body));

test("Y7: the pill out-weighs the top bar's field rules (the 3.4.20 rules lost: 40 px at rest, 320 px and the line focused)", () => {
  const field = part("search-field");
  const pill = part("search-pages");
  // The top bar's heaviest rule on the field's width (topBarLayoutCss, focused) against the pill's own width rule.
  const fieldWidth = rulesFor(field, (sel, body) => /max-width:/.test(body)).flatMap(([sel]) => sel.split(",")).map(specificity)
    .reduce((top, next) => beats(next, top) ? next : top, [0, 0, 0]);
  const pillRule = rulesFor(pill, (sel, body) => /\[data-core-search-pill\]/.test(sel) && /position:absolute/.test(body))[0];
  assert.ok(pillRule, "the pill's own rule");
  assert.ok(beats(specificity(pillRule[0]), fieldWidth), `pill ${specificity(pillRule[0])} over the field ${fieldWidth}`);
  assert.ok(pillRule[0].includes(B + B + B), "three boosts");
  // The FOCUS_UNDER line (search-field's focused field) loses to the pill's plate and left bar.
  const fieldFocus = rulesFor(field, (sel, body) => /background-size:[^;]*25px 3px/.test(body)).flatMap(([sel]) => sel.split(",")).map(specificity)
    .reduce((top, next) => beats(next, top) ? next : top, [0, 0, 0]);
  const pillFocus = rulesFor(pill, (sel, body) => /\[data-core-search-pill\][^,]*:focus-within/.test(sel) && /#4B545D/.test(body))[0];
  assert.ok(pillFocus && beats(specificity(pillFocus[0].split(",")[0]), fieldFocus), "the plate and bar win over the 28x3 line");
});

test("Y7: the pill is centred under the top bar, above the tabs, one size, input and placeholder whole; the tabbed page makes room", () => {
  const css = part("search-pages").replaceAll(B, "");
  const L = styles.SEARCH_PILL_PLACE;
  assert.deepEqual(JSON.parse(JSON.stringify(L)), { topPx: 46, bandPx: 56, sideMarginPx: 48 });
  assert.match(css, /\[data-core-search-pill\]\{position:absolute !important;top:46px !important;left:0 !important;right:0 !important;bottom:auto !important;transform:none !important;[^}]*width:min\(560px, calc\(100% - 96px\)\) !important;min-width:min\(560px, calc\(100% - 96px\)\) !important;max-width:560px !important;height:44px !important/, "3.4.22 (Z11): centred by left / right 0 and auto margins, never a transform the focus clears");
  assert.ok(L.topPx >= 40 && L.topPx + styles.SEARCH_PILL.heightPx <= 40 + L.bandPx, "under the 40 px bar, inside the band above the tabs");
  assert.match(css, /\[data-core-search-pill\] input\{opacity:1 !important;flex:1 1 auto !important;width:auto !important;min-width:0 !important;max-width:none !important/, "the input shown at rest, the whole width");
  assert.match(css, /\[data-core-search-pill\] > svg:first-of-type\{position:static !important;[^}]*opacity:1 !important/, "one magnifier at the start");
  assert.match(css, /\[data-core-search-pill\] > svg:not\(:first-of-type\)\{display:none !important\}/);
  assert.match(css, /\._3IBLc81yyL08OJ7rfKtF00\{margin-top:56px !important;height:calc\(100% - 56px\) !important;max-height:calc\(100% - 56px\) !important/, "the band for the pill");
  assert.equal(styles.headerHiddenOnPage("search", 4000, 758, 40, true), false, "the bar (and the pill in it) never hides on Search");
  assert.equal(styles.headerHiddenOnPage("library", 4000, 758, 40, false), true);
});

test("Y7: Jarvis's chip is the outlined cyan mic, never filled white; nothing in the pill draws the line", () => {
  const css = part("search-pages").replaceAll(B, "");
  assert.match(css, /\[data-core-search-pill\] :is\(\[data-core-search-voice\],\[data-core-search-clear\]\) svg\{display:block !important;position:static !important;[^}]*fill:none !important;stroke:currentColor !important\}/);
  assert.match(css, /\[data-core-search-pill\] :is\(\[data-core-search-voice\],\[data-core-search-clear\]\) svg \*\{fill:none !important;stroke:currentColor !important\}/);
  assert.match(css, /\[data-core-search-pill\] \[data-core-search-voice\] svg,[^{]*\{color:#39D0FF !important\}/);
  // The top bar's "svg *{fill:#FFFFFF}" while focused is the white circle of tour 50: the chip's rule out-weighs it.
  const field = part("search-field");
  const white = rulesFor(field, (sel, body) => /fill:#FFFFFF/.test(body)).flatMap(([sel]) => sel.split(",")).map(specificity).reduce((top, next) => beats(next, top) ? next : top, [0, 0, 0]);
  const chip = rulesFor(part("search-pages"), (sel, body) => /svg \*$/.test(sel.trim()) && /fill:none/.test(body))[0];
  assert.ok(chip && beats(specificity(chip[0].split(",")[0]), white));
  assert.match(css, /\[data-core-search-pill\] \*::after,[^{]*\{content:none !important;display:none !important\}/);
});

test("Y7: Search's tabs carry no Library icon (ALL and LIBRARY matched the all-games key)", () => {
  const dom = new JSDOM(`<html data-core-page="search"><body><div class="_3eEbSktrstBdLk0dVpnKVI"><span class="_1nq0ibcuVEbRv0z_wk9pIQ">All</span></div>
    <div class="_3eEbSktrstBdLk0dVpnKVI"><span class="_1nq0ibcuVEbRv0z_wk9pIQ">Library</span></div></body></html>`);
  const doc = dom.window.document;
  const decorator = icons.createLibraryDecorator({ icons: () => undefined });
  // On the Library (no Search mark) the same names are tagged ...
  doc.documentElement.removeAttribute("data-core-page");
  decorator.decorate(doc, { tab: "._3eEbSktrstBdLk0dVpnKVI", tabTitle: "._1nq0ibcuVEbRv0z_wk9pIQ" });
  assert.equal(doc.querySelectorAll("[data-core-tab]").length, 2);
  // ... and on Search they are cleared and stay clear.
  doc.documentElement.setAttribute("data-core-page", "search");
  decorator.decorate(doc, { tab: "._3eEbSktrstBdLk0dVpnKVI", tabTitle: "._1nq0ibcuVEbRv0z_wk9pIQ" });
  assert.equal(doc.querySelectorAll("[data-core-tab],[data-core-icon]").length, 0);
  assert.equal(icons.isSearchPage(doc), true);
  const css = part("search-pages").replaceAll(B, "").replace(/(\.[A-Za-z0-9_-]+)\1/g, "$1");
  assert.match(css, /\._3eEbSktrstBdLk0dVpnKVI\[data-core-icon\] \._1nq0ibcuVEbRv0z_wk9pIQ::before\{content:none !important;display:none !important\}/, "and no icon is drawn there either way");
});

// The four results of json/49: three with covers, the fourth ("3-D Tetris") with Steam's name over its placeholder.
function results() {
  const tile = (name) => `<div class="_2AspdzRb6jdNiu9dLgTm5Q Panel Focusable"><div class="_3K3BxF9C7wIjPeECKwAMFj Panel Focusable"><div style="display:contents">
    <div class="_3vyTQYwBNtW_e953TTBg9D"><div class="_1R9r2OBCxAmtuUVrgBEUBw"><img class="_24_AuLm54JVe1Zc0AApCDR"></div>${name ? `<div class="_3CMVjtuNkVqNt8MqgR3j3j"><span>${name}</span></div>` : ""}</div></div></div>
    <div class="_19p6sGYKd-YKRASSzBZ3NM"></div></div>`;
  return new JSDOM(`<html data-core-page="search"><body><div class="P_AlEAb9tP0lcq1K5lA_z">${tile("")}${tile("")}${tile("")}${tile("3-D Tetris")}</div></body></html>`).window.document;
}

test("Y13: only the coverless result is marked; every result's art and its wrappers are marked for the cover focus", () => {
  const doc = results();
  const page = doc.querySelector(".P_AlEAb9tP0lcq1K5lA_z");
  assert.equal(search.markSearchTiles(page, MAPS), 4);
  const arts = [...doc.querySelectorAll(`[${search.SEARCH_ART_ATTRIBUTE}]`)];
  assert.equal(arts.length, 4);
  assert.ok(arts.every(art => art.classList.contains("_3vyTQYwBNtW_e953TTBg9D")), "the art is LibraryImageWithName");
  const coverless = [...doc.querySelectorAll(`[${search.SEARCH_COVERLESS_ATTRIBUTE}]`)];
  assert.equal(coverless.length, 1);
  assert.match(coverless[0].textContent, /3-D Tetris/);
  // The wrappers: Steam's 10 px overflow-hidden panel and the display:contents div, never the tile itself.
  const wraps = [...doc.querySelectorAll(`[${search.SEARCH_ART_WRAP_ATTRIBUTE}]`)];
  assert.equal(wraps.length, 8);
  assert.ok(!wraps.some(node => node.classList.contains("_2AspdzRb6jdNiu9dLgTm5Q")));
  // A cover that arrives later loses the coverless mark.
  coverless[0].querySelector("._3CMVjtuNkVqNt8MqgR3j3j").remove();
  search.markSearchTiles(page, MAPS);
  assert.equal(doc.querySelectorAll(`[${search.SEARCH_COVERLESS_ATTRIBUTE}]`).length, 0);
});

test("Y13: the gradient, the tick (a background layer) and the hidden placeholder are for coverless results only", () => {
  const css = part("search-pages").replaceAll(B, "");
  assert.doesNotMatch(css, /\._3vyTQYwBNtW_e953TTBg9D(\._3vyTQYwBNtW_e953TTBg9D)?\{[^}]*linear-gradient\(145deg/, "LibraryImageWithName (every result) never takes the gradient");
  assert.doesNotMatch(css, /\._3vyTQYwBNtW_e953TTBg9D(\._3vyTQYwBNtW_e953TTBg9D)?::before\{[^}]*rgba\(224,49,74,0\.72\)/, "no tick on every result");
  assert.match(css, /\[data-core-search-coverless\]\{background-color:transparent !important;background-image:linear-gradient\(rgba\(224,49,74,0\.72\),rgba\(224,49,74,0\.72\)\),linear-gradient\(145deg,#21262D,#12151A\)/);
  assert.match(css, /\[data-core-search-coverless\] img\{visibility:hidden !important\}/, "Steam's navy placeholder image");
});

test("Y7: the focused result takes Core's cover focus on the marked art; the tile and wrappers draw no plate or line of their own", () => {
  const css = part("search-pages").replaceAll(B, "").replace(/(\.[A-Za-z0-9_-]+)\1/g, "$1");
  assert.match(css, /\._2AspdzRb6jdNiu9dLgTm5Q:is\(\.gpfocus,\.gpfocuswithin,:focus-visible,:focus-within\) \[data-core-search-art\]\{z-index:20 !important;[^}]*transform:translate3d\(0, -8px, 0\) scale\(1\.022\)/);
  assert.match(css, /\._2AspdzRb6jdNiu9dLgTm5Q \[data-core-search-art-wrap\],[^{]*\{background-color:transparent !important;background-image:none !important;[^}]*overflow:visible !important\}/);
  // The palette's compact-item plate and line (game-palette, two boosts in its :not()s) lose to the tile's three.
  const tileRule = rulesFor(part("search-pages"), (sel, body) => /overflow:visible/.test(body) && /\[data-core-search-art-wrap\]/.test(sel))[0];
  assert.ok(tileRule && specificity(tileRule[0].split(",")[0])[0] >= 4, "four ids' weight (the class's boost and three more)");
});

test("Y7, Y13: the tour's searchPill check now fails a collapsed pill, one in the bar, icons on the tabs and ticked covers", () => {
  const ok = { width: 560, height: 44, innerPaint: [], top: 46, barBottom: 40, tabsTop: 108, centreOffset: 0, iconTabs: 0, tickedCovers: 0 };
  assert.equal(checks.searchPillVerdict(ok).ok, true);
  assert.match(checks.searchPillVerdict({ ...ok, width: 40 }).why, /collapsed/);
  assert.match(checks.searchPillVerdict({ ...ok, top: -2 }).why, /in the top bar/);
  assert.match(checks.searchPillVerdict({ ...ok, top: 80 }).why, /overlaps the tabs/);
  assert.match(checks.searchPillVerdict({ ...ok, centreOffset: 140 }).why, /off centre/);
  assert.match(checks.searchPillVerdict({ ...ok, iconTabs: 2 }).why, /2 search tab\(s\) draw an icon/);
  assert.match(checks.searchPillVerdict({ ...ok, tickedCovers: 3 }).why, /3 result\(s\) with a cover/);
  assert.equal(checks.searchPillVerdict({ width: 560, height: 44, innerPaint: [] }).ok, true, "the 3.4.20 shape still reads");
  assert.match(source("coreSearchPage.ts"), /if \(page\) markSearchTiles\(page, maps\);/, "the runtime marks on every tick");
});
