// Eternal Core 3.4.20 (X24, Vonn 19:53, decisions 21:26): the Search page. The pill (centred, 560 x 44, 10 px corners,
// translucent at rest, plate + left bar focused, Jarvis's cyan voice chip, a clear button), no line under the placeholder,
// text-only tabs, the title + count strip, the shared cover rule on results with a settle guard, coverless tiles.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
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
const search = loadTs("coreSearchPage.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const focus = loadTs("coreFocus.ts", {}, cache);

const MAPS = { searchbar: { SearchFieldBackground: "_SFB", SearchBox: "_SB" },
  searchresults: { GamepadSearch: "_GS", ResultsRow: "_RR", ResultTemplate: "_RT", ResultTemplateImage: "_RTI", ResultsGridWrapper: "_RGW", Title: "_TI", LibraryImageWithName: "_LIN" },
  suggestions: { Suggestions: "_SG", Suggestion: "_SGI" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR", TabCount: "_TC" } };
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
// Classes are written doubled for weight (._RT._RT); the tests read them single.
const css = part(styles.buildCoreUiCssSource(MAPS, {}).css, "search-pages").replace(/(\._[A-Za-z]+)\1/g, "$1");

test("X24: the search pill: centred, 560 x 44, 10 px corners, translucent at rest; the plate and left bar focused", () => {
  assert.ok(css.length > 0);
  const P = styles.SEARCH_PILL;
  assert.deepEqual(plain(P), { maxWidthPx: 560, heightPx: 44, radiusPx: 10, rest: "rgba(35,40,46,0.62)", edge: "rgba(255,255,255,0.10)", placeholder: "#9AA3AE" });
  // 3.4.21 (Y7): out of the top bar's flow, centred under it (tests/core3421-search.test.mjs has the placement).
  assert.match(css, /\[data-core-search-pill\]\{position:absolute !important;[^}]*max-width:560px !important;height:44px !important;[^}]*border-radius:10px !important;background-color:rgba\(35,40,46,0\.62\) !important;background-image:none !important;border:1px solid rgba\(255,255,255,0\.10\) !important/);
  assert.match(css, /\[data-core-search-pill\]:focus-within,[^{]*\{background-color:#4B545D !important;[^}]*background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/, "the wide row's plate and left bar");
  assert.match(css, /\[data-core-search-pill\]\{[^}]*padding-left:(\d+)px/, "a gutter for the bar");
});

test("X24: nothing inside the pill draws a line (photo 48: the crimson line under the placeholder)", () => {
  // 3.4.21 (Y7): weighted by three boosts (an id's weight each), not by repeating the mark.
  assert.match(css, /\[data-core-search-pill\] :is\(input,div,span,label\):not\(\[data-core-search-voice\]\):not\(\[data-core-search-clear\]\)\{background-color:transparent !important;background-image:none !important;box-shadow:none !important/);
  assert.match(css, /\[data-core-search-pill\] \*::after,[^{]*\{content:none !important;display:none !important\}/);
  assert.match(css, /\[data-core-search-pill\] input::placeholder\{color:#9AA3AE !important;opacity:1 !important\}/);
  assert.deepEqual(plain(checks.searchPillVerdict({ width: 560, height: 44, innerPaint: [] })), { id: "searchPill", ok: true });
  assert.match(checks.searchPillVerdict({ width: 600, height: 44, innerPaint: [] }).why, /600 px wide/);
  assert.match(checks.searchPillVerdict({ width: 500, height: 44, innerPaint: ["input._SB"] }).why, /input\._SB inside the pill/);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checkSearchPill\(doc\)\];/, "every capture runs it");
});

test("X24: Jarvis's voice chip (cyan, his accent only) and the clear button only while the field holds text", () => {
  assert.equal(styles.SEARCH_VOICE.color, "#39D0FF");
  assert.match(css, /\[data-core-search-voice\]\{[^}]*order:99 !important;[^}]*border:1px solid #39D0FF !important;[^}]*color:#39D0FF !important/);
  assert.match(css, /\[data-core-search-pill\]\[data-core-search-empty\] \[data-core-search-clear\]\{display:none !important\}/);
  assert.match(source("index.tsx"), /(?:installOptionalHook|deferHook)\("Search page", \(\) => installSearchPage\(/);
  assert.match(source("index.tsx"), /talk: \(\) => \{ const jarvis = jarvisRuntime\(\); return jarvis && jarvisLive\?\.enabled\(\) !== false \? \(\) => \{ void jarvis\.start\("talk"\); \} : undefined; \}/);
  assert.equal(search.searchPlaceholder("en"), "Search games, friends, or store…");
  assert.equal(search.searchPlaceholder("it-IT"), "Cerca giochi, amici o negozio…");
  assert.equal(search.searchPlaceholder("xx"), "Search games, friends, or store…");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) {
    assert.ok(search.searchPlaceholder(language).endsWith("…"), language);
    assert.ok(search.searchVoiceLabel(language).includes("Jarvis"), language);
    assert.ok(search.searchClearLabel(language), language);
  }
});

test("X24: tabs are names only, without L1 / R1; one short line inside the open tab", () => {
  assert.match(css, /\._GS \._T :is\(svg,img\)\{display:none !important\}/);
  assert.match(css, /\._GS \._TR > :has\(> img:only-child\)[^{]*\{display:none !important\}/, "Steam's L1 / R1 pills hidden (tabRowExtrasCss)");
});

test("X24: the title + count strip reads the focused result, else the open tab, and the tab's count, else what is drawn", () => {
  assert.equal(search.parseCount("21"), 21);
  assert.equal(search.parseCount("(1,024)"), 1024);
  assert.equal(search.parseCount("ALL"), undefined);
  assert.equal(search.searchCountText(21, "en"), "21 results");
  assert.equal(search.searchCountText(1, "en"), "1 result");
  assert.equal(search.searchCountText(7, "ja"), "7件");
  assert.deepEqual(plain(search.searchStripModel({ focusedTitle: "Batman:  Arkham Asylum", tabTitle: "All", tabCount: 21, drawn: 12 }, "en")), { title: "Batman: Arkham Asylum", count: "21 results" });
  assert.deepEqual(plain(search.searchStripModel({ tabTitle: "Library", drawn: 12 }, "en")), { title: "Library", count: "12 results" });
  assert.match(css, /\[data-core-search-strip-count\]\{[^}]*color:#9AA3AE !important;[^}]*text-transform:uppercase !important/, "\"21 RESULTS\"");
});

test("X24: results take Core's shared cover rule: no ring, no white border, will-change only when focused, settle guard", () => {
  const K = focus.CORE_COVER_FOCUS;
  assert.ok(css.includes(`transform:translate3d(0, -${K.liftPx}px, 0) scale(${K.scale})`), "the Kinetic Dock lift");
  // 3.4.21 (Y7, Y13): on the art coreSearchPage.ts marks ([data-core-search-art]), not on ResultTemplateImage.
  assert.match(css, /\._RT:is\(\.gpfocus,\.gpfocuswithin,:focus-visible,:focus-within\) \[data-core-search-art\]::after\{transform:translateX\(-50%\) scaleX\(1\) !important;opacity:1 !important\}/, "the 28 x 3 line");
  assert.match(css, /\._RT \[data-core-search-art\]\{border:0 !important;outline:none !important;will-change:auto !important\}/);
  assert.match(css, /\._RT:is\(\.gpfocus,\.gpfocuswithin,:focus-visible,:focus-within\) \[data-core-search-art\]\{will-change:transform !important\}/);
  assert.match(css, /\._RT \[data-core-search-art\]:not\(#core-search-dim\)\{filter:none !important\}/, "no neighbour dim (X19), weighted");
  assert.match(css, /html\[data-core-ui\]\[data-core-page="search"\]:not\(\[data-core-search-settled\]\) \._RT \[data-core-search-art\],[^{]*::after\{transition:none !important\}/, "nothing animates before the user moves (X12)");
  assert.doesNotMatch(css.split("/* search-pages */")[1] ?? css, /:has\([^)]*_RTI/, "no :has() on the results");
  const runtime = source("coreSearchPage.ts");
  assert.match(runtime, /if \(!\(event as any\)\.isTrusted\) return;/, "only the user's own presses settle the page");
  assert.match(runtime, /doc\.documentElement\.setAttribute\(SEARCH_SETTLED_ATTRIBUTE, "1"\)/);
});

test("X24: a coverless result is the approved gradient tile with a crimson tick and its name", () => {
  const N = styles.SEARCH_COVERLESS;
  assert.equal(N.gradient, "linear-gradient(145deg,#21262D,#12151A)");
  // 3.4.21 (Y13): only on results coreSearchPage.ts marks coverless; the tick is a background layer (::before is the sheen).
  assert.match(css, /\[data-core-search-coverless\]\{background-color:transparent !important;background-image:linear-gradient\(rgba\(224,49,74,0\.72\),rgba\(224,49,74,0\.72\)\),linear-gradient\(145deg,#21262D,#12151A\) !important;background-size:14px 2px,100% 100% !important;background-position:8px 8px,0 0 !important;background-repeat:no-repeat,no-repeat !important;border:1px solid rgba\(255,255,255,0\.08\) !important/);
  assert.doesNotMatch(css, /\._LIN\{[^}]*linear-gradient\(145deg/, "never on every result");
});

test("X24: friends rows are option B: clear at rest, the plate and left bar on focus", () => {
  assert.match(css, /\._SGI\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;padding-left:/);
  assert.match(css, /\._SGI:is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important/);
});
