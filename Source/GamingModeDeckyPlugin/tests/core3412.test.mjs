// Eternal Core 3.4.12 polish: what the 3.4.11 UI Tour still showed (docs/eternal/CORE-UI.md "3.4.12 polish").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const styles = loadTs("coreUiStyles.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const searchMaps = { searchresults: { GamepadSearch: "_GS", ResultTemplate: "_RT", ResultTemplateImage: "_RTI", Title: "_TI", Description: "_DE", LibraryImageWithName: "_LIN" },
  suggestions: { Suggestions: "_SS", Suggestion: "_SG" }, tabbedpage: { TabCount: "_TC" } };

test("tour 34/35: a search result is a tile: no gunmetal box, no row focus, the ring and lift on the capsule", () => {
  const css = part(styles.buildCoreUiCss(searchMaps, {}).css, "search-pages");
  assert.match(css, /_RT:not\(#core-ui-boost\),[^{]*_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\),[^{]*:hover\{background-color:transparent !important;background-image:none !important/);
  assert.doesNotMatch(css, /_RT:is\([^)]*\)\{background-color:#4B545D/, "the result card never takes the row form");
  assert.match(css, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\) \._RTI[^{]*\{[^}]*box-shadow:0 0 0 2px #000000, 0 0 0 5px #E0314A !important;translate:0 -\d+px/, "the capsule takes the tile ring and lift");
  assert.match(css, /_RT:not\(#core-ui-boost\) \._TI[^{]*\{color:#D6DCE4 !important;font-size:15px/, "a name Steam writes under the capsule is in Core's type");
  assert.match(css, /_SG:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible,:hover\)\{background-color:#4B545D/, "suggestions stay list rows");
  assert.match(css, /_LIN:not\(#core-ui-boost\) :not\(img,video,canvas\)\{background-color:transparent/, "no Steam blue inside an art-less tile");
  // Without the image key the whole card is the tile.
  const bare = part(styles.buildCoreUiCss({ searchresults: { GamepadSearch: "_GS", ResultTemplate: "_RT" } }, {}).css, "search-pages");
  assert.match(bare, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)\{outline:none[^}]*box-shadow:0 0 0 2px #000000, 0 0 0 5px #E0314A/);
});

test("search badge: only the badge (and its icon) goes when its parent also holds the game's name", () => {
  const dom = loadTs("coreUiDom.ts");
  const el = (tag, { text = "", kids = [] } = {}) => {
    const node = { tagName: tag.toUpperCase(), attrs: {}, childNodes: [], children: [], parentElement: null,
      setAttribute(n, v) { this.attrs[n] = String(v); }, hasAttribute(n) { return n in this.attrs; },
      get textContent() { return this.childNodes.map(c => c.nodeType === 3 ? c.nodeValue : c.textContent).join(""); } };
    if (text) node.childNodes.push({ nodeType: 3, nodeValue: text });
    for (const kid of kids) { kid.parentElement = node; node.childNodes.push(kid); node.children.push(kid); }
    node.querySelectorAll = () => { const out = []; const walk = n => { for (const c of n.children) { out.push(c); walk(c); } }; walk(node); return out; };
    return node;
  };
  const title = el("div", { text: "Alice: Madness Returns" }), icon = el("svg"), badge = el("span", { text: "In library" });
  const text = el("div", { kids: [title, icon, badge] });
  assert.equal(dom.markSearchBadges(el("div", { kids: [text] })), 2);
  assert.ok(badge.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE) && icon.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE));
  assert.ok(!text.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE) && !title.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE), "the name stays");
});

test("the next tour captures Search's result tiles", () => {
  const snapshot = loadTs("coreUiSnapshot.ts");
  const surface = snapshot.SNAPSHOT_SURFACES.find(item => item.id === "search-result");
  assert.ok(surface && surface.multi >= 4 && surface.labels === false);
  assert.deepEqual([...styles.targetSelectors(searchMaps, "searchResult", true)], ["._RT"]);
});

test("tour 70: the System card ends with Default startup (the Dashboard sheet goes through Steam's class map)", () => {
  const dashboard = source("DashboardPage.tsx");
  assert.match(dashboard, /<style>\{\(\(DFL as any\)\.coreClassSelectors\?\.\(STYLE\) \?\? STYLE\)\}<\/style>/);
  assert.match(dashboard, /\.ph-system-block \.ph-settings-page > :last-child > :last-child > :last-child > :last-child \{ margin-bottom: 0 !important; padding-bottom: 0 !important; \}/);
});

test("tour 70: Startup tiles raised at rest, the current mode a crimson tick, focus the line underneath", () => {
  const index = source("index.tsx"), control = source("ControlCenter.tsx");
  assert.match(index, /ph-mode-action\$\{status\?\.currentMode === "Gaming" \? " on" : ""\}/);
  assert.match(index, /ph-mode-action\$\{status\?\.currentMode === "Desktop" \? " on" : ""\}/);
  assert.match(control, /\.ph-mode-action\.DialogButton\{position:relative;background:\$\{CORE\.gunmetalRaised\}!important/);
  assert.match(control, /\.ph-mode-action\.DialogButton\.on::after\{content:"";[^}]*background:\$\{MODE_TICK\}/);
  assert.match(control, /\.ph-mode-action\.DialogButton:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/);
});

test("tour 58/61/56/62: automations rows on the page's surface; Core's own headings on the rows' edge", () => {
  const control = source("ControlCenter.tsx");
  assert.match(control, /\.ph-controls-page \.core-autos-row:not\(\.gpfocus\):not\(:focus-visible\)\{background:transparent!important\}/);
  assert.match(control, /\.ph-controls-page :is\(\.ph-power-info,\.core-tv-power-head,\.ph-core-subhead,\.ph-core-fold-hint\),\.ph-controls-page \.qsDropdownField>\.qsMeta\{padding-left:12px!important;padding-right:12px!important\}/);
});

test("tour 19: a game page scrolled to its tabs backs the footer like the Library", () => {
  assert.equal(styles.pageScrolledPast(0, 758), false);
  assert.equal(styles.pageScrolledPast(200, 758), false);
  assert.equal(styles.pageScrolledPast(640, 758), true);
  const css = part(styles.buildCoreUiCss({ header: { Header: "_HH" }, footer: { BasicFooter: "_BF" } }, {}).css, "chrome-backing");
  assert.match(css, /body:is\(\[data-core-page-scrolled\]\[data-core-page="game"\] \*\) \._BF[^{,]*::before\{content:""/);
  assert.match(source("coreUi.ts"), /toggleAttribute\(CORE_PAGE_SCROLLED_ATTRIBUTE, past\)/);
});
