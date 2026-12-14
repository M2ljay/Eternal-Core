// Eternal Core 3.4.19, W21: Library polish (Gemini's spec work/feedback-3418/W21-library-polish-spec.txt, locked by the
// owner; the W14 parts were done in fadf96d). Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const strip = loadTs("coreLibraryStrip.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const TABS = { library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR" }, footer: { BasicFooter: "_F" }, header: { Header: "_H" } };

test("W21: the tab row's spacing (12 px names: Core's smallest size, nine still fit), no L1 / R1, one marker", () => {
  assert.deepEqual(plain(styles.LIBRARY_TAB_ROW), { padding: "24px 28px 8px", gap: "clamp(6px,1.35vw,16px)", fontPx: 12, letterSpacing: "0.06em" });
  const css = part(styles.buildCoreUiCssSource(TABS, {}).css, "library-tabs");
  assert.match(css, /\._L\._L \._TR\._TR\{padding:24px 28px 8px !important;box-sizing:border-box !important\}/);
  assert.match(css, /\._L\._L :has\(> \._T\._T\)\{gap:clamp\(6px,1\.35vw,16px\) !important;justify-content:center !important\}/);
  assert.match(css, /\._T\._T \._TT\._TT\{font-size:12px !important;letter-spacing:0\.06em !important;white-space:nowrap !important\}/);
  assert.doesNotMatch(css, /content:"L1"/);
  // Nine tabs at 12 px: names (61 capitals at about 8.6 px), 24 px icons with their 5 px gap, 16 px gaps, 7 px padding.
  const width = 61 * 8.6 + 9 * (24 + 5) + 8 * 16 + 9 * 14;
  assert.ok(width < 1348 - 56, `${Math.round(width)} px fits the row`);
});

test("W21: the strip between the tab row and the grid: the focused title, the tab's count and sort, nothing made up", () => {
  assert.equal(strip.stripMeta(35, "alpha"), "35 games · sorted A–Z");
  assert.equal(strip.stripMeta(1, undefined), "1 game");
  assert.equal(strip.stripMeta(undefined, "recent"), "sorted by last played");
  assert.equal(strip.stripMeta(undefined, undefined), "");
  assert.equal(strip.sortKeyOf("Alphabetical"), "alpha");
  assert.equal(strip.sortKeyOf(3), undefined, "a number is never guessed");
  assert.equal(strip.stripMeta(4, "alpha", strip.stripWords("it")), "4 giochi · ordine A–Z");
  const chain = [{ tabs: [{ id: "a", content: { props: { collection: { visibleApps: [1, 2, 3], allApps: [1, 2, 3, 4] }, eSortBy: "LastPlayed" } } }, { id: "b" }], activeTab: "a" }];
  assert.deepEqual(plain(strip.tabState(chain)), { count: 3, sort: "recent" });
  assert.deepEqual(plain(strip.tabState([{ tabs: [{ id: "b" }], activeTab: "b" }])), {});
  assert.equal(strip.titleOf([{ app: { appid: 7 } }], appid => appid === 7 ? { display_name: "Persona 3 Reload" } : undefined), "Persona 3 Reload");
  assert.equal(strip.titleOf([], () => undefined, "Hades"), "Hades");
  const L = strip.LIBRARY_STRIP;
  assert.deepEqual([L.heightPx, L.padding, L.title.fontPx, L.title.weight, L.title.color, L.meta.fontPx, L.meta.color], [30, "2px 36px 8px", 15, 800, "#F5F7FA", 11, "#9AA3AE"]);
  assert.match(strip.LIBRARY_STRIP_CSS, /\.core-strip-meta\{[^}]*text-transform:uppercase;color:#9AA3AE\}/);
  // 3.5.5 (item 1): the call also hands over the tab's count reader and the focused cover's re-read.
  assert.match(source("coreUi.ts"), /syncLibraryStrip\(doc, \{ library: route === "library" && !!scroller, tabRow: row, grid: scroller \?\? null, host, count: openTabCount\(row, dom\.tab, dom\.tabSelected, dom\.tabCount\),/);
  assert.match(source("coreCoverEdge.ts"), /try \{ deps\.onFocus\?\.\(doc, tile \?\? undefined\); \}/, "updated on every focus move");
  assert.match(source("index.tsx"), /onFocus: \(doc, tile\) => setLibraryStripTitle\(doc, tile,/);
});

test("W21: the grid is padded the same on both sides (W14d) and the Library's footer takes the game pages' fade", () => {
  assert.equal(styles.LIBRARY_GRID_SIDE_PX, 36);
  const css = styles.buildCoreUiCssSource(TABS, {}).css;
  assert.match(part(css, "chrome-backing"), /\[data-core-library-scroller\]\{padding-left:36px !important;padding-right:36px !important;scroll-padding-inline:36px !important\}/);
  assert.match(part(css, "game-footer-fade"), /body:has\(\._L\._L\) \._F\._F::before\{content:""/);
  assert.doesNotMatch(part(css, "chrome-backing"), /body:has\(\._L\._L\) \._F\._F::before/, "the old band is gone");
});
