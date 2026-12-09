import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15 (docs/eternal/CORE-UI.md, "Next build: Home review", "Quick Access and the rest of the pages"): the
// QAM review and the rest-of-pages review (Downloads, Settings, Media), approved by Vonn, calibrated against the
// snapshots (only Steam's own defaults are repainted). Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const cache = new Map();
const local = { "./coreUiStyles": "coreUiStyles.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts" };
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, Array, Object, JSON, Math, Number, String, RegExp, Date, Promise, Symbol, Error, TypeError,
    setTimeout, clearTimeout, console: { ...console, info: () => {} }, globalThis: {}, document: {} });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value));
const styles = load("coreUiStyles.ts");
const sheet = maps => styles.buildCoreUiCssSource(maps, {});
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";

// A small fake DOM: elements with classes, children, attributes, text and the few queries the code makes.
function el(tag, { cls = "", text, kids = [] } = {}) {
  const attrs = new Map();
  const node = { tagName: tag.toUpperCase(), className: cls, classList: { contains: c => cls.split(" ").includes(c) }, children: kids, parentElement: null, textContent: text ?? "",
    setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: k => attrs.get(k) ?? null, hasAttribute: k => attrs.has(k), removeAttribute: k => attrs.delete(k), attrs,
    matches(sel) { return sel.split(",").some(one => one.trim().startsWith(".") && String(this.className).split(" ").includes(one.trim().slice(1))); },
    querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; },
    querySelectorAll(sel) { const out = []; const walk = n => { for (const k of n.children) { if (k.matches(sel.replace(":scope > ", ""))) out.push(k); walk(k); } }; walk(this); return out; },
    insertBefore(child, ref) { child.parentElement = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(child); else this.children.splice(i, 0, child); },
    remove() { const p = this.parentElement; if (p) p.children.splice(p.children.indexOf(this), 1); } };
  for (const k of kids) k.parentElement = node;
  return node;
}

test("D1: nothing downloading: one Core line with the next item; while something downloads, Steam's area as it is", () => {
  const dl = load("coreDownloads.ts");
  const words = dl.coreDownloadsWords("en-US");
  assert.equal(dl.downloadsLine(words, "TEKKEN 8", "Friday 6:07 AM"), "Nothing downloading · Next: TEKKEN 8, Friday 6:07 AM");
  assert.equal(dl.downloadsLine(words), "Nothing downloading");
  assert.equal(dl.coreDownloadsWords("it").idle, "Nessun download in corso");
  assert.equal(dl.coreDownloadsWords("xx").idle, "Nothing downloading");
  const top = el("div", { cls: "_TOP" });
  const item = el("div", { cls: "_ITEM", kids: [el("div", { cls: "_NAME", text: "TEKKEN 8" }), el("div", { cls: "_STATUS", text: "Friday 6:07 AM" })] });
  const page = el("div", { cls: "_PAGE", kids: [top, el("div", { cls: "_SECTION", kids: [item] })] });
  const doc = { querySelector: sel => page.querySelector(sel), createElement: tag => el(tag) };
  const parts = { top: "._TOP", item: "._ITEM", name: "._NAME", status: "._STATUS" };
  // 3.4.27 (AS5): the line is named from Steam's own items (the headline), never from the first row on the page.
  assert.equal(dl.syncDownloadsLine(doc, parts, words), true);
  assert.equal(top.children[0].textContent, "Nothing downloading");
  assert.equal(dl.syncDownloadsLine(doc, parts, words, () => ({ kind: "next", name: "TEKKEN 8" })), true);
  assert.equal(top.children[0].textContent, "Nothing downloading · Next: TEKKEN 8");
  assert.ok(top.hasAttribute(dl.DOWNLOADS_IDLE_ATTRIBUTE));
  top.children.push(el("div", { cls: "_ITEM" }));
  assert.equal(dl.syncDownloadsLine(doc, parts, words), false, "a download running: Steam's area");
  assert.ok(!top.hasAttribute(dl.DOWNLOADS_IDLE_ATTRIBUTE));
  assert.equal(top.children.filter(k => k.className === dl.DOWNLOADS_LINE_CLASS).length, 0);
});

test("D1 to D3: the idle area shrinks to the line; one-line rows; Auto-updates clear of the edge", () => {
  const css = part(sheet({ downloads: { DownloadsPage: "_DP", SectionItem: "_SI", TopSection: "_TS", SectionItemContent: "_SC", SectionItemStatus: "_SS", ContentType: "_CT", AutoUpdateSettings: "_AU" }, mainmenu: { Menu: "_MM" } }).css, "downloads-page");
  assert.match(css, /_TS\._TS:not\(#core-ui-boost\)\[data-core-downloads-idle\]\{height:auto !important;min-height:0/);
  assert.match(css, /\[data-core-downloads-idle\] > :not\(\.core-downloads-line\)\{display:none/);
  assert.match(css, /_SC\._SC:not\(#core-ui-boost\)\{display:flex !important;flex-wrap:nowrap/);
  assert.match(css, /_AU\._AU:not\(#core-ui-boost\)\{position:relative !important;z-index:1 !important;margin-right:38px[^}]*white-space:nowrap/);
});

test("S2: the beta picker section after the update check goes; Core's update line sits under the Updates heading", () => {
  const guard = load("coreSteamSettingsGuard.ts");
  const row = el("div", { cls: "Field" });
  const updates = el("div", { cls: "DialogControlsSection", kids: [el("div", { cls: "SettingsDialogSubHeader" }), row] });
  const picker = el("div", { cls: "DialogDropDown" });
  const beta = el("div", { cls: "DialogControlsSection", kids: [el("div", { cls: "SettingsDialogSubHeader" }), el("div", { cls: "Field", kids: [picker] })] });
  const other = el("div", { cls: "DialogControlsSection", kids: [el("div", { cls: "Field", kids: [el("button", { cls: "DialogButton" })] })] });
  updates.nextElementSibling = beta; beta.nextElementSibling = other;
  row.closest = () => updates;
  assert.equal(guard.betaSectionAfter(row), beta);
  const buttonRow = el("div"); buttonRow.closest = () => beta; beta.nextElementSibling = other;
  assert.equal(guard.betaSectionAfter(buttonRow), undefined, "a section with a button is not a picker");
  assert.match(source("coreSteamSettingsGuard.ts"), /if \(target\.getAttribute\(CORE_STEAM_UPDATER_ATTRIBUTE\) !== "check"\) continue;\s*const beta = betaSectionAfter\(target\);/);
  // 3.4.3 (E5): one proper sentence: where Steam stands, then where Core keeps its updates.
  assert.match(source("index.tsx"), /setCoreUpdateLine\(state \? settingsUpdateSentence\(currentLocale, steamUpdateLine\(state, currentLocale\)\) : ""\)/);
  const hub = load("dashboardSections.ts");
  assert.equal(hub.settingsUpdateSentence("en", "Steam is up to date."), "Steam is up to date. Core looks after Steam's updates: Updates & About, at the top of this page.", "3.4.20 (X18): Core's updates are on Steam's System page");
  assert.equal(hub.settingsUpdateSentence("en", ""), "");
  for (const language of hub.hubLanguages) assert.doesNotMatch(hub.settingsUpdateSentence(language, "x"), /Quick Access|·/);
  assert.match(part(sheet({ mainmenu: { Menu: "_MM" } }).css, "settings-route"), /\.core-settings-update-line\{display:block !important;color:#D6DCE4/);
});

test("M3 to M5: Media tiles read like a game page, Core's focus (3.4.10: the lift and the tile ring), the footer's fade band", () => {
  const chrome = load("coreChromeState.ts");
  assert.equal(chrome.routePage("/routes/media"), "media");
  assert.equal(chrome.routePage("/media/screenshots"), "media");
  assert.equal(chrome.routePage("/routes/library/home"), "");
  const css = part(sheet({ mainmenu: { Menu: "_MM" } }).css, "media-page");
  // 3.4.19 (W22): a capture tile takes the shared Kinetic Dock rule with Media's values and its inner bar.
  assert.match(css, /\.Focusable:is\(\[data-core-page="media"\] \*\):has\(img\):not\(:has\(\.Focusable img\)\):not\(\[data-core-ui-chrome\] \*\):is\(\.gpfocus,:focus-visible\)\{z-index:20 !important;scale:none !important;translate:none !important;transform:translate3d\(0, -6px, 0\) scale\(1\.026\) !important/);
  assert.match(css, /:is\(\.gpfocus,:focus-visible\)::after\{transform:translateX\(-50%\) scaleX\(1\) !important;opacity:1 !important\}/, "the inner bar");
  // 3.4.19 (W22): the footer takes the game pages' fade, not the band.
  const band = part(sheet({ header: { Header: "_H" }, footer: { BasicFooter: "_F" }, mainmenu: { Menu: "_MM" } }).css, "chrome-backing");
  assert.doesNotMatch(band, /data-core-page="media"/);
  assert.match(part(sheet({ header: { Header: "_H" }, footer: { BasicFooter: "_F" } }).css, "game-footer-fade"), /body:is\(\[data-core-page="media"\] \*\) \._F\._F:not\(#core-ui-boost\)::before/);
  const dom = load("coreUiDom.ts");
  assert.deepEqual(plain(dom.paletteMarks({ backgroundColor: "rgb(0, 200, 255)", height: "20px", position: "absolute", color: "rgb(0, 200, 255)" })), { pal: "button", ink: "steel" }, "the REC badge (floating, cyan): raised, steel duration");
});

test("Q1: Quick Access keeps Core's own colours; knobs and dots keep their fill; plugin white stays; blue rules gunmetal", () => {
  const dom = load("coreUiDom.ts");
  const m = (computed, options) => plain(dom.paletteMarks(computed, undefined, options));
  assert.deepEqual(m({ backgroundColor: "rgb(26, 29, 33)" }), {}, "Core's gunmetal");
  assert.deepEqual(m({ backgroundColor: "rgb(14, 20, 27)", height: "70px", width: "300px" }), { pal: "panel" }, "Steam's dark box");
  assert.deepEqual(m({ backgroundColor: "rgb(255, 255, 255)", height: "20px", width: "20px", borderTopLeftRadius: "50%" }), {}, "a switch's knob");
  assert.deepEqual(m({ backgroundColor: "rgb(255, 255, 255)", height: "12px", width: "12px", borderTopLeftRadius: "6px" }), { flat: true }, "a round dot keeps its fill");
  assert.deepEqual(m({ color: "rgb(255, 255, 255)" }, { whiteInk: false }), {}, "white text stays in Quick Access");
  assert.deepEqual(m({ borderTopWidth: "1px", borderTopColor: "rgb(103, 193, 245)" }), { rule: true });
  const css = part(sheet({ mainmenu: { Menu: "_MM" } }).css, "game-palette");
  assert.match(css, /\[data-core-rule\]\{border-color:#1A1D21/);
  assert.match(css, /\[data-core-hidden\]\{display:none/);
  // 3.4.15 (the Awesome Mix job's finding): a plugin's own parts are never read in Quick Access.
  assert.match(source("coreUi.ts"), /markGamePalette\(menu, doc\.defaultView as any, GAME_PALETTE_PER_PASS, \[dom\.qamRail, dom\.qamTitle\]\.filter\(Boolean\)\.join\(","\) \|\| undefined, \{ whiteInk: false, skipPluginOwned: true \}\)/);
});

test("Q3, Q6: one title style, left; the title's buttons shrink and wrap; Q5: Decky's rows icon then name; disabled buttons gunmetal", () => {
  const css = sheet({ quickaccess: { Title: "_QT", Menu: "_QM", Tab: "_QTab" }, gamepaddialog: { Field: "_F", FieldLabel: "_FL", FieldChildrenInner: "_FC", FieldDescription: "_FD" }, mainmenu: { Menu: "_MM" } }).css;
  const title = part(css, "qam-title");
  assert.match(title, /_QT\._QT:not\(#core-ui-boost\)\{justify-content:flex-start !important;text-align:left !important;font-size:22px !important;font-weight:700/);
  assert.match(title, /_QT\._QT:not\(#core-ui-boost\) \.DialogButton\{min-width:0 !important;width:auto !important;flex:0 1 auto/);
  const rows = styles.qamRowCss(["._Q .DialogButton"]);
  assert.match(rows, /:is\(:disabled,\[disabled\],\.Disabled\)\{background-color:#1A1D21 !important;background-image:none !important;color:#9AA4AE !important;opacity:1/);
  assert.match(rows, /\[style\*="space-between"\]\{justify-content:flex-start !important;gap:12px/);
  // 3.4.20 (X21): the row spans the title so the status kicker sits at its right.
  assert.match(source("index.tsx"), /title: <div className="core-qam-title" style=\{\{ \.\.\.CORE_QAM_TITLE_STYLE, paddingInline: 16, boxSizing: "border-box", gap: 10, width: "100%" \}\} data-core-qam-title-row="jarvis"><JarvisMark size=\{28\} \/>Jarvis<JarvisTitleKicker/, "3.4.8: with Jarvis's mark");
});

test("Q5: Decky's list names the suite's plugins as Core does (labels only); the store keeps upstream's names", () => {
  const labels = load("coreLabels.ts");
  assert.equal(labels.QAM_PLUGIN_LABELS["Playhub"], "Core");
  assert.equal(labels.QAM_PLUGIN_LABELS["Playhub Notifications"], "Core Notifications");
  assert.equal(labels.QAM_PLUGIN_LABELS["Playhub Artworks"], "Core Artworks");
  assert.equal(labels.QAM_PLUGIN_LABELS["RomM-Dock"], "The Collector");
  assert.equal(labels.corePluginLabel("RomM-Dock"), "RomM-Dock", "the store's upstream entry keeps its name");
  const text = (value) => ({ nodeValue: value });
  const nodes = [text("Playhub"), text(" RomM-Dock "), text("Playhub is great")];
  let i = 0;
  const root = { ownerDocument: { createTreeWalker: () => ({ nextNode: () => nodes[i++] ?? null }) } };
  assert.equal(labels.relabelTree(root, 10, labels.QAM_PLUGIN_LABELS), 2);
  assert.deepEqual(nodes.map(n => n.nodeValue), ["Core", " The Collector ", "Playhub is great"], "whole names only");
});

test("Q4: no LOOK heading inside Look; nested blocks on one edge; one turning chevron", () => {
  assert.match(source("ControlCenter.tsx"), /<CoreUiSection locale=\{locale\} bare=\{true\} \/>/);
  assert.match(source("CoreUiSection.tsx"), /<PanelSection title=\{bare \? undefined : text\.section\}>/);
  assert.match(source("ControlSection.tsx"), /<TbChevronRight className=\{`ph-chevron\$\{collapsed \? "" : " open"\}`\} \/>/);
  assert.match(source("ControlCenter.tsx"), /\.ph-control-section-body \[class\*="PanelSection"\],\.ph-control-section-body \[class\*="PanelSectionRow"\]\{padding-left:0!important/);
  assert.match(source("ControlCenter.tsx"), /\.ph-chevron\.open\{transform:rotate\(90deg\)\}/);
});

test("Q9: Decky's Unsupported Installation toast never shown; repeats dropped; progress lines not kept", () => {
  const filter = load("coreToastFilter.ts");
  const seen = new Map();
  assert.equal(filter.toastDecision({ title: "Unsupported Installation!", body: "No official support will be provided." }, seen, 0), "drop");
  assert.equal(filter.toastDecision({ title: "3 new VR releases", body: "TRI-VIEW Foveated Rendering for RE2 VR - see the Updates tab" }, seen, 1000), "keep");
  assert.equal(filter.toastDecision({ title: "3 new VR releases", body: "TRI-VIEW Foveated Rendering for RE2 VR - see the Updates tab" }, seen, 4 * 60 * 1000), "drop", "4:13 and 4:17");
  assert.equal(filter.toastDecision({ title: "3 new VR releases", body: "TRI-VIEW Foveated Rendering for RE2 VR - see the Updates tab" }, seen, 1000 + filter.DUPLICATE_WINDOW_MS), "keep", "a day later it is news again");
  assert.equal(filter.toastDecision({ title: "Awesome Mix", body: "Restarting plugin services..." }, seen, 0), "transient");
  assert.equal(filter.toastDecision({ title: "Awesome Mix", body: "Plugin services restarted" }, seen, 0), "keep");
  const shown = [];
  const host = { DeckyPluginLoader: { toaster: { toast(data) { shown.push(data); return { data, dismiss() {} }; } } } };
  const memory = new Map();
  const store = { getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) };
  const undo = filter.installToastFilter(host, store, () => 5);
  host.DeckyPluginLoader.toaster.toast({ title: "Unsupported Installation!", body: "No official support will be provided." });
  host.DeckyPluginLoader.toaster.toast({ title: "Awesome Mix", body: "Restarting plugin services…" });
  host.DeckyPluginLoader.toaster.toast({ title: "Awesome Mix", body: "Restarting plugin services…" });
  assert.equal(shown.length, 1);
  assert.equal(shown[0].expiration, filter.TRANSIENT_MS, "shown, then expires from the history");
  assert.ok(memory.get(filter.TOAST_MEMORY_KEY), "repeats remembered across a reload");
  undo();
  host.DeckyPluginLoader.toaster.toast({ title: "Unsupported Installation!", body: "No official support will be provided." });
  assert.equal(shown.length, 2, "undo restores Decky's own toaster");
  const dom = load("coreUiDom.ts");
  const row = { classList: { contains: c => c === "Focusable" }, parentElement: null, attrs: new Map(), hasAttribute(k) { return this.attrs.has(k); }, setAttribute(k, v) { this.attrs.set(k, v); } };
  const label = { classList: { contains: () => false }, parentElement: row };
  const nodes = [{ nodeValue: "Unsupported Installation!", parentElement: label }];
  let i = 0;
  const root = { ownerDocument: { createTreeWalker: () => ({ nextNode: () => nodes[i++] ?? null }) } };
  assert.equal(dom.hideUnsupportedNotice(root), 1);
  assert.equal(row.attrs.get(dom.CORE_HIDDEN_ATTRIBUTE), "unsupported");
});

test("Q10: Jarvis's field and Send on one row, an even button row, sentence-case label, hint grey, disabled consistent", () => {
  const jarvis = source("JarvisSection.tsx");
  assert.match(jarvis, /\.core-jarvis-ask\{display:grid;grid-template-columns:1fr auto;gap:6px;align-items:stretch\}/);
  assert.match(jarvis, /\.core-jarvis-buttons\{display:flex;flex-wrap:wrap;gap:6px\}\n\.core-jarvis-buttons > \*\{flex:1 1 30%;min-width:0\}/);
  assert.match(jarvis, /<div className="core-jarvis-label">\{text\.placeholder\}<\/div>/);
  assert.doesNotMatch(jarvis, /label=\{text\.placeholder\}/, "no uppercase field label");
  assert.match(jarvis, /\.core-jarvis-hint\{[^}]*color:\$\{HINT\}!important\}/);
  assert.match(jarvis, /\.core-jarvis \.DialogButton:disabled[^{]*\{background:\$\{GUNMETAL\}!important;color:\$\{HINT\}!important;opacity:1!important\}/);
});

test("snapshot surfaces: switches, Settings rows, Downloads and Media are recorded", () => {
  const snap = source("coreUiSnapshot.ts");
  for (const id of ["toggle", "settings-row", "downloads", "media"]) assert.match(snap, new RegExp(`\\{ id: "${id}", targets: \\[`), id);
});

test("K5 (113853): the focused Media tile is read again (glow and badge come with focus); the snapshot finds real tiles", () => {
  const dom = load("coreUiDom.ts");
  const el = (className, children = []) => { const attrs = new Map(); return { className, children, attrs, setAttribute: (k, v) => attrs.set(k, v),
    hasAttribute: k => attrs.has(k), removeAttribute: k => attrs.delete(k), getAttribute: k => attrs.get(k) ?? null }; };
  const glow = el("glow"), tile = el("Focusable gpfocus", [glow]);
  for (const node of [tile, glow]) node.setAttribute(dom.PALETTE_SEEN_ATTRIBUTE, "");
  const root = { querySelector: selector => selector === ".gpfocus" ? tile : null };
  assert.equal(dom.rereadFocused(root), 2, "the tile and its glow are read again");
  assert.equal(glow.hasAttribute(dom.PALETTE_SEEN_ATTRIBUTE), false);
  glow.setAttribute(dom.PALETTE_SEEN_ATTRIBUTE, "");
  assert.equal(dom.rereadFocused(root), 0, "once per tile");
  assert.equal(dom.rereadFocused({ querySelector: () => null }), 0);
  assert.match(source("coreUi.ts"), /=== "media"\) rereadFocused\(root\);\s*markGamePalette\(root/);
  const css = part(sheet({ mainmenu: { Menu: "_MM" } }).css, "media-page");
  assert.match(css, /:is\(\.gpfocus,:focus-visible\) :not\(img,video,canvas\)\{box-shadow:none !important;filter:none !important\}/);
  assert.match(source("coreUiStyles.ts"), /mediaTile: \['html\[data-core-page="media"\] \[data-react-nav-root\] \.Focusable:has\(img\):not\(:has\(\.Focusable img\)\):not\(\[data-core-ui-chrome\] \*\)'\]/);
});

test("3.3.17: Decky's Unsupported Installation pop-up toast hidden as a card; the snapshot records where each window sits", () => {
  const dom = load("coreUiDom.ts");
  const card = { attrs: new Map(), hasAttribute(k) { return this.attrs.has(k); }, setAttribute(k, v) { this.attrs.set(k, v); } };
  const label = { closest: selector => selector === "._ST" ? card : null };
  const nodes = [{ nodeValue: "Unsupported Installation!", parentElement: label }, { nodeValue: "Awesome Mix", parentElement: label }];
  let i = 0;
  const root = { ownerDocument: { createTreeWalker: () => ({ nextNode: () => nodes[i++] ?? null }) } };
  assert.equal(dom.hideUnsupportedNotice(root, "._ST"), 1);
  assert.equal(card.attrs.get(dom.CORE_HIDDEN_ATTRIBUTE), "unsupported");
  assert.match(source("coreUi.ts"), /if \(dom\.toast\) \{ try \{ for \(const card of Array\.from\(doc\.querySelectorAll\(dom\.toast\)\)\.slice\(0, 4\)\) hideUnsupportedNotice\(/);
  assert.match(source("coreUiStyles.ts"), /toast: plainSelector\(maps\.toasttemplates, "ShortTemplate"\)/);
  const snap = load("coreUiSnapshot.ts");
  const doc = { defaultView: { innerWidth: 320, innerHeight: 80, devicePixelRatio: 2, screenX: 1514.4, screenY: 640 }, title: "notificationtoasts_uid2", location: { pathname: "/" }, head: { querySelectorAll: () => [] } };
  const record = snap.documentRecord(doc, 3, {}, "core-ui");
  assert.deepEqual([record.x, record.y, record.width, record.height], [1514, 640, 320, 80]);
});

test("3.3.17 (114209: Quick Access > Core cut at the left): Core's tab is border-box, never wider than Quick Access's 300 px", () => {
  const control = source("ControlCenter.tsx");
  // width:100% plus 24 px of padding made a content-box of 324 px in Steam's 300 px tab; Steam's scroller (overflow-x
  // hidden) scrolled it sideways to show a focused row's right end, cutting the first letters of every line.
  assert.match(control, /\n\.ph-controls\{width:100%;max-width:100%;min-width:0;box-sizing:border-box;[^}]*padding:0 12px 24px\}/);
});
