// Eternal Core 3.4.19, W22: Media polish (Gemini's spec work/feedback-3418/W22-media-polish-spec.txt, locked by the
// owner; W6, no grey slab on the empty page, was done earlier). Regexes that read a source file never use a bare "\n".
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
const focus = loadTs("coreFocus.ts", {}, cache);
const dom = loadTs("coreUiDom.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const MAPS = { header: { Header: "_H" }, footer: { BasicFooter: "_F" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR" } };

test("W22 1: the Starfield fills Media (Steam's wrappers clear) and the top bar stays", () => {
  assert.equal(styles.headerHiddenOnPage("media", 2000, 758, 56, false), false);
  const css = part(styles.buildCoreUiCss(MAPS, {}).css, "media-polish");
  assert.match(css, /\[data-react-nav-root\]:is\(html\[data-core-page="media"\] \*\) > :is\(div,section\):not\(\.Focusable\):not\(:has\(> img\)\):not\(\.core-media-empty\),/);
  assert.match(css, /\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;backdrop-filter:none !important\}$/);
});

test("W22 2: the empty state: camera icon, No captures yet, how to take one, two pills, in Core's 12 languages", () => {
  const E = plain(styles.MEDIA_EMPTY);
  assert.deepEqual([E.iconPx, E.iconEdge, E.iconFill, E.titlePx, E.titleWeight, E.titleColor, E.bodyPx, E.bodyColor, E.pillFill, E.pillEdge],
    [46, "rgba(255,255,255,0.14)", "rgba(255,255,255,0.03)", 18, 800, "#F5F7FA", 13, "#9AA3AE", "rgba(35,40,46,0.72)", "rgba(255,255,255,0.08)"]);
  const en = dom.mediaEmptyWords("en");
  assert.equal(en.title, "No captures yet");
  assert.equal(en.body, "During a game, press the Steam button and R1 together to take a screenshot. Your captures and clips show up here.");
  assert.deepEqual(plain(en.shot), { key: "Steam + R1", label: "Screenshot" });
  assert.deepEqual(plain(en.clips), { key: "Recording", label: "Clips saved automatically" });
  assert.deepEqual(Object.keys(dom.MEDIA_EMPTY_WORDS).sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const [language, copy] of Object.entries(dom.MEDIA_EMPTY_WORDS)) assert.ok(copy.title && copy.body.includes("R1") && copy.shot.key === "Steam + R1" && copy.clips.key && copy.clips.label, language);
  const css = part(styles.buildCoreUiCss(MAPS, {}).css, "polish-343");
  assert.match(css, /\.core-media-empty-icon\{width:46px !important;height:46px !important;box-sizing:border-box !important;border-radius:50% !important;border:1\.5px solid rgba\(255,255,255,0\.14\) !important/);
  assert.match(css, /\.core-media-pill\{[^}]*border-radius:999px !important;background-color:rgba\(35,40,46,0\.72\) !important;border:1px solid rgba\(255,255,255,0\.08\)/);
  assert.match(css, /\.core-media-pill-key\{color:#E0314A !important;font-weight:700 !important\}/);
  // The tour probes the empty state when it cannot fill Media.
  assert.equal(checks.mediaEmptyVerdict({ captures: 3, box: false, icon: false, title: false, body: false, pills: 0 }), undefined, "captures: the gallery, not the empty state");
  assert.deepEqual(plain(checks.mediaEmptyVerdict({ captures: 0, box: true, icon: true, title: true, body: true, pills: 2 })), { id: "mediaEmpty", ok: true });
  assert.equal(checks.mediaEmptyVerdict({ captures: 0, box: true, icon: false, title: true, body: true, pills: 1 }).why, "the empty state lacks icon, pills (1 of 2)");
  assert.equal(checks.mediaEmptyVerdict({ captures: 0, box: false, icon: false, title: false, body: false, pills: 0 }).why, "no captures and no empty state");
});

test("W22 3: filter tabs with one underline and no L1 / R1; 16:9 captures on Kinetic Dock with Media's values; clip badge; footer fade", () => {
  const css = styles.buildCoreUiCss(MAPS, {}).css;
  const tabs = part(css, "media-polish");
  assert.doesNotMatch(tabs, /content:"L1"/);
  assert.match(tabs, /body:is\(\[data-core-page="media"\] \*\) \._T\._T\._S\._S \._TT\._TT::after,[^{]*\{opacity:1 !important;background-color:#E0314A/, "the open tab's one line");
  assert.deepEqual(plain(focus.CORE_MEDIA_COVER_FOCUS), { liftPx: 6, scale: 1.026, neighborFilter: "brightness(0.8) saturate(0.9)" });
  const media = part(css, "media-page");
  assert.match(media, /:not\(\[data-core-ui-chrome\] \*\)\{border-radius:6px !important\}/);
  assert.match(media, /:is\(\[data-core-cover-grid\] \*\):not\([^)]*\)\)\{filter:brightness\(0\.8\) saturate\(0\.9\) !important\}/, "the neighbours dim");
  assert.match(media, /\[data-core-pal="accent"\]\{position:absolute !important;top:8px !important;left:8px !important;z-index:6 !important;background-color:rgba\(0,0,0,0\.58\)/, "the clip badge top left");
  assert.match(media, /\[data-core-pal="accent"\]::before\{content:"" !important;[^}]*width:6px !important;height:6px !important;[^}]*background-color:#E0314A/, "its crimson dot");
  assert.match(source("coreCoverEdge.ts"), /CORE_COVER_SELECTORS = \[[^\]]*MEDIA_CAPTURE_SELECTOR\]/, "the edge guard marks Media's grid for the dim");
  assert.match(part(css, "game-footer-fade"), /body:is\(\[data-core-page="media"\] \*\) \._F\._F::before/);
});
