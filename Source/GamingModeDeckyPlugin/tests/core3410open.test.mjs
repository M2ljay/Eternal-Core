import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.10, the open items of Vonn's TV review (docs/eternal/QUEUE-3.4.10.md, CORE-UI.md "3.4.10: the open
// items"): the Library tab row that shifted on Retro / Completed, the Dashboard list that stayed scrolled, Play's
// label, the cards' inner corners, Forge's card in The Collector's slot, and the diagnostics the next UI Tour carries
// (focus probes, scroll metrics, the new tour pages). Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./steamModules": "steamModules.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts" };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date, Intl,
    Promise, setTimeout, clearTimeout, console, encodeURIComponent, decodeURIComponent, Symbol, Function, Error, TypeError, URL, globalThis: {}, window: {} });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const empty = load("coreEmptyStates.ts");
const snap = load("coreUiSnapshot.ts");
const tour = load("coreUiTour.ts");

test("queue 6: a row whose tabs fit never reads as overflowing, whatever bleeds past the last tab", () => {
  // The 3.4.9 tour's row (08 capture): scroller 208..1139, ALL GAMES 208..328 ... COMPLETED 1014..1139. The name plate
  // around COMPLETED reaches 4 px past it; scrollWidth counted that, the tabs' own boxes do not.
  const view = { left: 208, right: 1139 };
  const tabs = [[208, 328], [328, 445], [445, 510], [510, 643], [644, 759], [759, 841], [840, 923], [924, 1015], [1014, 1139]].map(([left, right]) => ({ left, right }));
  assert.equal(empty.tabsOverflow(view, tabs), false);
  // Wider than the scroller: overflowing.
  assert.equal(empty.tabsOverflow(view, [...tabs, { left: 1139, right: 1260 }]), true);
  assert.equal(empty.tabsOverflow(view, []), false);
  const ui = source("coreUi.ts");
  const mark = ui.slice(ui.indexOf("function markTabRows("), ui.indexOf("// 3.4.5 (the 3.4.4 tour): a non-Steam game's page"));
  assert.match(mark, /const overflowing = tabsOverflow\(view, spans\);/);
  assert.doesNotMatch(mark, /scrollWidth > scroller\.clientWidth/, "overflow is never read from scrollWidth");
  assert.match(mark, /if \(resetScroll\) scroller\.scrollLeft = 0;/, "a row that fits is put back at 0");
  assert.match(mark, /noteTabRow\(\{/, "each change lands in diagnostics.tabRows");
  assert.match(ui, /if \(list\.length > 24\) list\.splice/);
  // The scroller jumps instead of gliding.
  const css = source("coreUiStyles.ts");
  assert.match(css, /"scrollbar-width": "none", "scroll-behavior": "auto" \}\)\}\}` \+/);
  assert.doesNotMatch(css, /"scroll-behavior": "smooth"/);
});

test("queue 6: the tour switches the Library's last two tabs back and forth and captures the last switch", () => {
  assert.equal(tour.LIBRARY_TOGGLES % 2, 1, "odd: the captured switch is a real one, onto the last tab");
  assert.equal(tour.LIBRARY_TOGGLE_KEY, "library-tabs-toggle");
  const src = source("coreUiTour.ts");
  assert.match(src, /switchTab\(deps\.dom\.tabModel\("library"\), i % 2 === 0 \? before : last\)/);
  assert.match(src, /key: LIBRARY_TOGGLE_KEY, title, settle: SETTLE_MENU, enter: \(\) => switchTab\(deps\.dom\.tabModel\("library"\), last\)/);
  // Queue 18: the Steam menu opened on Media.
  assert.match(src, /key: "media-steam-menu"[\s\S]{0,200}expect: \{ route: \/\^\\\/media\/, sideMenu: 1 \}/);
});

test("queue 29: a left-column row puts the Dashboard and Steam's boxes above it back at the top", () => {
  const page = source("DashboardPage.tsx");
  const start = page.indexOf("export function unscrollDashboard(");
  const fn = page.slice(start, page.indexOf("\n}\n", start) + 2).replace("export ", "");
  const code = ts.transpileModule(fn + "\nexports.unscroll = unscrollDashboard;", { compilerOptions }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports });
  const box = (scrollTop, parent = null, cls = "") => ({ scrollTop, scrollLeft: 0, parentElement: parent, cls });
  const route = box(120);
  const steam = box(40, route);
  const dashboard = box(30, steam, "ph-dashboard");
  const nav = { closest: sel => (sel === ".ph-dashboard" ? dashboard : null) };
  assert.equal(exports.unscroll(nav), 3);
  assert.deepEqual([dashboard.scrollTop, steam.scrollTop, route.scrollTop], [0, 0, 0]);
  assert.equal(exports.unscroll(nav), 0, "nothing left to do");
  assert.equal(exports.unscroll(null), 0);
  assert.match(page, /if \(!item \|\| !list\) return;\n  unscrollDashboard\(list\);/);
});

test("queue 8, 11, 13: Play's label takes the button's type, card insides are rounded, Forge's slot is clear", () => {
  const css = source("coreUiStyles.ts");
  assert.match(css, /`\$\{sel\} :not\(svg,svg \*\)`\)\.join\(","\)\}\{\$\{imp\(\{ "font-size": "inherit", "font-weight": "inherit"/);
  assert.match(css, /`\$\{sel\} svg \*`\)\.join\(","\)\}\{\$\{imp\(\{ opacity: "1" \}\)\}\}/);
  assert.match(css, /sections\.map\(sel => `\$\{sel\} \.Panel\.Focusable`\)\.join\(","\)\}\{\$\{imp\(\{ "border-radius": CONTROL \}\)\}\}/);
  assert.match(css, /\$\{rom\} \.romm-ext-card:has\(> \.forge-card\)\{\$\{imp\(\{ "background-color": "transparent", "background-image": "none", overflow: "visible" \}\)\}\}/);
});

test("queue 5: a Club title too long for two lines ends in an ellipsis", () => {
  assert.match(source("club/ClubTab.tsx"), /\.ph-club-title\{font-size:16px;.*height:2\.4em;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;text-overflow:ellipsis\}/);
});

// ---- The snapshot's new evidence ----

function el(tag, { cls = [], rect = [0, 0, 100, 100], style = {}, attrs = {}, scroll, children = [] } = {}) {
  const list = [...cls];
  const node = {
    tagName: tag.toUpperCase(), children, parentElement: null, childNodes: [], style,
    classList: Object.assign(list, { contains: c => list.includes(c), add: c => { if (!list.includes(c)) list.push(c); }, remove: c => { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); } }),
    attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })),
    getAttribute: name => attrs[name] ?? null,
    setAttribute(name, value) { attrs[name] = value; this.attributes = Object.entries(attrs).map(([n, v]) => ({ name: n, value: v })); },
    removeAttribute(name) { delete attrs[name]; this.attributes = Object.entries(attrs).map(([n, v]) => ({ name: n, value: v })); },
    getBoundingClientRect: () => ({ left: rect[0], top: rect[1], width: rect[2], height: rect[3] }),
    matches: selector => selector.split(",").some(part => { const want = [...part.trim().matchAll(/\.([\w-]+)/g)].map(m => m[1]); return want.length > 0 && want.every(c => list.includes(c)); }),
    ...(scroll ? { scrollLeft: scroll[0], scrollTop: scroll[1], scrollWidth: scroll[2], scrollHeight: scroll[3], clientWidth: scroll[4], clientHeight: scroll[5] } : {}),
  };
  for (const child of children) child.parentElement = node;
  return node;
}

test("snapshot: scroll metrics and Core's attribute values on a node", () => {
  assert.equal(snap.scrollOf({ scrollLeft: 0, scrollTop: 0, scrollWidth: 931, scrollHeight: 58, clientWidth: 931, clientHeight: 58 }), undefined, "fits, not scrolled: nothing");
  assert.deepEqual([...snap.scrollOf({ scrollLeft: 4, scrollTop: 0, scrollWidth: 935, scrollHeight: 58, clientWidth: 931, clientHeight: 58 })], [4, 0, 935, 58, 931, 58]);
  assert.deepEqual({ ...snap.coreDataValues({ attributes: [{ name: "data-core-tab-density", value: "10" }, { name: "data-tab-id", value: "x" }, { name: "class", value: "a" }] }) }, { "tab-density": "10" });
  const view = { getComputedStyle: element => element.style };
  const { tree } = snap.captureTree(el("div", { attrs: { "data-core-tab-density": "10" }, scroll: [2, 0, 935, 58, 931, 58] }), view);
  assert.deepEqual([...tree.sc], [2, 0, 935, 58, 931, 58]);
  assert.equal(tree.dv["tab-density"], "10");
});

test("snapshot: a focus probe draws the element focused for one read and puts everything back", () => {
  const appended = [];
  const doc = { createElement: () => ({ textContent: "", remove() { appended.splice(appended.indexOf(this), 1); } }), head: { appendChild: node => appended.push(node) } };
  const label = el("span", { cls: ["title"], rect: [110, 655, 80, 30] });
  const play = el("div", { cls: ["play"], rect: [38, 656, 140, 48], children: [label] });
  play.ownerDocument = doc;
  // The row clips (overflow hidden) and starts 3 px under the ring's top edge.
  const row = el("div", { cls: ["row"], rect: [0, 654, 1348, 120], style: { overflowX: "hidden", overflowY: "hidden" }, children: [play] });
  el("div", { rect: [0, 0, 1348, 758], children: [row] });
  let seen, settled;
  const view = { getComputedStyle: element => {
    const state = { focused: play.classList.contains("gpfocus"), probe: play.getAttribute(snap.PROBE_ATTRIBUTE) !== null, sheets: appended.length };
    if (element === play) { if (!seen) seen = state; else if (!state.focused) settled = state; }
    return element.style;
  } };
  const record = snap.probeFocus(play, view, {});
  assert.deepEqual(seen, { focused: true, probe: true, sheets: 1 }, "read while drawn focused, transitions off");
  // 3.4.13 polish (tour 04/06/07: a plate left on the probed tab): the rest look is computed with transitions still
  // off, before the sheet goes, so no transition runs from the focused look back to rest.
  assert.deepEqual(settled, { focused: false, probe: true, sheets: 1 }, "settled at rest before the transitions-off sheet is removed");
  assert.equal(play.classList.contains("gpfocus"), false, "Steam's focus class taken off again");
  assert.equal(play.getAttribute(snap.PROBE_ATTRIBUTE), null);
  assert.equal(appended.length, 0, "the transitions-off sheet removed");
  assert.equal(record.already, false);
  assert.deepEqual([...record.clip.cut], [3, 0, 0, 0], "the ring's top 3 px cut by the row");
  assert.match(snap.PROBE_CSS, /transition:none !important;animation:none !important/);
  // An element that already had focus keeps it.
  play.classList.add("gpfocus");
  assert.equal(snap.probeFocus(play, view, {}).already, true);
  assert.equal(play.classList.contains("gpfocus"), true);
  // What the next tour probes.
  assert.deepEqual([...snap.FOCUS_PROBES.map(probe => probe.id)], ["home-tab", "library-tab", "game-tab", "rom-tab-active", "game-play", "game-icon", "game-card", "settings-row", "library-cover"]);
});

test("snapshot: Core's own pages by plain selector, and surfaces matched with no size named", () => {
  const ids = snap.SNAPSHOT_SURFACES.map(surface => surface.id);
  assert.ok(ids.includes("dashboard") && ids.includes("media-empty"));
  const dash = el("div", { cls: ["ph-dashboard"], rect: [0, 0, 1348, 758] });
  const hidden = el("div", { cls: ["menu"], rect: [0, 0, 0, 0] });
  const doc = { querySelectorAll: sel => (sel === ".ph-dashboard" ? [dash] : sel === "._Mm" ? [hidden] : []), defaultView: {} };
  const missed = {};
  const found = snap.findSurfaces([doc], { mainmenu: { Menu: "_Mm" } }, snap.SNAPSHOT_SURFACES.filter(s => s.id === "dashboard" || s.id === "steam-menu"), missed);
  assert.deepEqual([...found.map(f => f.id)], ["dashboard"]);
  assert.equal(found[0].via, "plain: .ph-dashboard");
  assert.equal(missed["steam-menu"].matches, 1);
  const src = source("coreUiSnapshot.ts");
  assert.match(src, /const probes = why === "manual" \? safeProbes\(docs, sheet\) : undefined;/, "automatic snapshots never probe");
  assert.match(src, /extra: \{ \.\.\.\(deps\.extra\?\.\(\) \?\? \{\}\), probes, checks, \.\.\.\(Object\.keys\(missed\)\.length \? \{ missedSurfaces: missed \} : \{\}\) \}/);
});
