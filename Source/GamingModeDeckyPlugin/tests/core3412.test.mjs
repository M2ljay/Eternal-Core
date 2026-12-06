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
  // 3.4.15 (items 3, 7): no ring and no lift; the short crimson line inside the capsule's bottom edge (its ::after).
  assert.match(css, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\) \._RTI[^{]*\{[^}]*box-shadow:none !important;translate:none/, "the capsule: no ring, no lift");
  assert.match(css, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\) \._RTI[^{,]*::after\{content:"" !important;[^}]*width:28px !important;height:3px !important;[^}]*background-color:#E0314A/, "the capsule's short line");
  assert.match(css, /_RT:not\(#core-ui-boost\) \._TI[^{]*\{color:#D6DCE4 !important;font-size:15px/, "a name Steam writes under the capsule is in Core's type");
  assert.match(css, /_SG:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible,:hover\)\{background-color:#4B545D/, "suggestions stay list rows");
  assert.match(css, /_LIN:not\(#core-ui-boost\) :not\(img,video,canvas\)\{background-color:transparent/, "no Steam blue inside an art-less tile");
  // Without the image key the whole card is the tile.
  const bare = part(styles.buildCoreUiCss({ searchresults: { GamepadSearch: "_GS", ResultTemplate: "_RT" } }, {}).css, "search-pages");
  assert.match(bare, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)\{outline:none[^}]*box-shadow:none/);
  assert.match(bare, /_RT:not\(#core-ui-boost\):is\(\.gpfocus,:focus-visible\)::after\{content:""/);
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
  // 3.4.16 (T5): a game page backs the footer always (the scroll reading still backs the top bar).
  assert.match(css, /body:is\(\[data-core-page="game"\] \*\) \._BF[^{,]*::before\{content:""/);
  assert.match(source("coreUi.ts"), /toggleAttribute\(CORE_PAGE_SCROLLED_ATTRIBUTE, past\)/);
});

// ---- Vonn's decisions and the rest of the 3.4.11 review list ----

test("a crimson left bar means focus only: Health attention cards are tinted, Usage's strip has no bar", () => {
  const health = source("HealthSection.tsx"), dash = source("DashboardPage.tsx");
  // 3.4.15 (item 18, option B): no gunmetal box; the faint crimson tint says "attention".
  assert.ok(health.includes(".core-health-card{background:transparent;background-image:linear-gradient(${coreAlpha(CRIMSON, 0.08)}, ${coreAlpha(CRIMSON, 0.08)});border-radius:6px;"));
  assert.doesNotMatch(health, /\.core-health-card\{background:[^\n]*border-left/);
  assert.match(dash, /\.ph-telemetry \{ margin: 4px 7px 0;[^\n]*min-height: 52px; background-image: none; \}/);
  assert.doesNotMatch(dash, /\.ph-telemetry \{[^\n]*coreEdgeBarCss/);
});

test("Library: the grid starts below the tab row's fade (Steam's own top padding plus the clearance)", () => {
  assert.equal(styles.LIBRARY_TOP_CLEAR_PX, 16);
  const css = part(styles.buildCoreUiCss({ header: { Header: "_HH" }, footer: { BasicFooter: "_BF" } }, {}).css, "chrome-backing");
  assert.match(css, /\[data-core-library-scroller\]\[style\*="--core-library-top"\]\{padding-top:var\(--core-library-top\) !important;scroll-padding-top:var\(--core-library-top\) !important\}/);
  assert.match(source("coreUi.ts"), /el\.style\.setProperty\(CORE_LIBRARY_TOP_VAR, `\$\{Math\.round\(own \+ LIBRARY_TOP_CLEAR_PX\)\}px`\)/);
});

test("top bar: the closed search field shows its magnifier at its end on every page; a scrolled game page backs the bar", () => {
  const idle = styles.searchIdleIconCss("F");
  assert.match(idle, /F:not\(:focus-within\):not\(\.gpfocuswithin\):not\(:has\(input:focus\)\) > svg:first-of-type\{opacity:0 !important\}/);
  assert.match(idle, /> svg:last-of-type\{opacity:1 !important;transform:none !important;translate:none !important\}/);
  const css = part(styles.buildCoreUiCss({ header: { Header: "_HH" }, footer: { BasicFooter: "_BF" } }, {}).css, "chrome-backing");
  assert.match(css, /body:is\(\[data-core-page-scrolled\]\[data-core-page="game"\] \*\) \._HH[^{,]*::before[,{]/);
});

test("game pages: Steam's fill-less text buttons get Core's raised plate (game pages only)", () => {
  const dom = loadTs("coreUiDom.ts");
  const clear = { backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", borderTopLeftRadius: "0px", boxShadow: "none", height: "40px", width: "120px", color: "rgb(214, 220, 228)" };
  assert.equal(dom.paletteMarks(clear, { tag: "DIV", classes: "DialogButton Focusable", textOnly: true }, { textButtons: true }).pal, "button");
  assert.equal(dom.paletteMarks(clear, { tag: "DIV", classes: "DialogButton Focusable", textOnly: true }, {}).pal, undefined, "only where asked (the game page)");
  assert.equal(dom.paletteMarks(clear, { tag: "DIV", classes: "DialogButton Focusable", textOnly: false }, { textButtons: true }).pal, undefined, "an icon button keeps its look");
});

test("Settings list on the title's line; diagnostics on Advanced; no HEALTH under Health; Task manager fits", () => {
  const css = part(styles.buildCoreUiCss({ settings: { PagedSettingsDialog_PageListColumn: "_PLC", PagedSettingsDialog_PageListItem: "_PLI" } }, {}).css, "settings-pages");
  assert.match(css, /_PLC[^{,]* > div > \._PLI[^{,]*:first-child\{margin-top:17px !important\}/);
  const section = source("CoreUiSection.tsx"), control = source("ControlCenter.tsx");
  assert.match(section, /\{bare \? null : <><SnapshotRow locale=\{locale\} \/><IconPackRow locale=\{locale\} \/><\/>\}/);
  assert.match(control, /<CoreDiagnosticsSection locale=\{locale\} \/>/);
  assert.match(source("HealthSection.tsx"), /<PanelSection title=\{page \? undefined : text\.title\}>/);
  assert.match(source("index.tsx"), /health: \(\{ locale \}\) => <HealthSection locale=\{locale\} page=\{true\} \/>/);
  const dash = source("DashboardPage.tsx");
  assert.match(dash, /\.ph-taskman > \.ph-system-page \{ flex: 0 1 auto; max-height: 44%; \}/);
});

test("Quick Access > Core: the audio picker is a raised box; a two-line toggle is a taller row; Jarvis Setup in sentence case", () => {
  const control = source("ControlCenter.tsx");
  assert.match(control, /\[data-core-quick="audio"\] \.DialogButton\.DialogButton:not\(#ph-audio-picker\):not\(\[class~="gpfocus"\]\)\{background:\$\{CORE\.gunmetalRaised\}!important/);
  // 3.4.16: Core's pill toggle is gone (every Quick toggle is Steam's ToggleField); a toggle row is one 44 px line (G3).
  assert.doesNotMatch(control, /\.ph-quick-toggle\{/);
  assert.match(control, /\.ph-quick-toggle-row \[class\*="Field"\]\{min-height:\$\{QUICK_ROW_PX\}px!important/);
  assert.match(source("JarvisSection.tsx"), /\.core-jarvis-setup-row\{[^}]*letter-spacing:0;text-transform:none/);
});

test("tour: Media waits for a tile or its empty state; probes outrank Core's transitions and skip pages under a side menu", () => {
  assert.match(source("CoreUiTourPanel.tsx"), /if \(page === "media"\) \{\n\s+if \(Array\.from\(doc\.querySelectorAll\(MEDIA_READY_TILE\)\)\.some\(visibleElement\)\) return true;\n\s+continue;/);
  const snap = loadTs("coreUiSnapshot.ts");
  assert.match(snap.PROBE_CSS, /^html \[data-core-probe\]:not\(#core-probe-a\):not\(#core-probe-b\):not\(#core-probe-c\):not\(#core-probe-d\),/);
  assert.match(snap.PROBE_CSS, /transition:none !important;animation:none !important\}$/);
  const doc = (open) => ({ documentElement: { getAttribute: name => name === "data-core-side-open" ? open : null } });
  assert.equal(snap.sideMenuOpen([doc(""), doc(null)]), false);
  assert.equal(snap.sideMenuOpen([doc(null), doc("qam")]), true);
});
