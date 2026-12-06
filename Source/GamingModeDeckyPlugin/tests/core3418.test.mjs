// Eternal Core 3.4.18: the 3.4.17 tour's findings (docs/eternal/QUEUE-3.4.15.md, "Tour 3.4.17 — findings for 3.4.18",
// V1-V27) and the first-run introduction's new homes.
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const focus = loadTs("coreFocus.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCss(maps, {}).css;
const TABS = { library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR", GamepadTabbedPage: "_GTP" } };

// ---- V1: one marker per tab row ----

test("V1: a tab's plate and its line come and go together: no fill or colour transition on the tab label (3.4.17 faded the fill)", () => {
  const tabs = part(sheet(TABS), "library-tabs");
  const label = [...tabs.matchAll(/([^{}]*_TT\._TT)\{([^}]*)\}/g)].map(([, , body]) => body).join(";");
  assert.match(label, /transition:none !important/, "the label rule turns transitions off");
  // 3.4.17's rule: `transition:background-color 120ms ease-out, color 120ms ease-out` on the label. The line is a
  // background image, which never transitions, so a fading fill was a plate without its line: the second marker.
  assert.doesNotMatch(tabs, /transition:background-color/, "no fade between the plate and rest");
  // 3.4.19 (W14a): no plate from the focus at all; the one marker is the open tab's line.
  assert.doesNotMatch(tabs, /_T\._T:is\(\.gpfocus\) \._TT\._TT(,[^{]*)?\{background-color:#4B545D/, "no plate from Steam's gamepad focus");
});

test("V1: the tour's focus probe keeps transitions off until a later task, so it can never leave a plate behind", () => {
  const snap = loadTs("coreUiSnapshot.ts", { "./decky": {} }, new Map());
  const appended = [];
  const doc = { createElement: () => ({ textContent: "", remove() { appended.splice(appended.indexOf(this), 1); } }), head: { appendChild: node => appended.push(node) } };
  const attributes = new Map();
  const classes = new Set();
  const tab = { ownerDocument: doc, classList: { contains: c => classes.has(c), add: c => classes.add(c), remove: c => classes.delete(c) },
    setAttribute: (k, v) => attributes.set(k, v), getAttribute: k => attributes.has(k) ? attributes.get(k) : null, removeAttribute: k => attributes.delete(k),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 30, right: 100, bottom: 30 }), children: [], childNodes: [], attributes: [], parentElement: null, tagName: "DIV" };
  const timers = [];
  const view = { setTimeout: (fn, ms) => timers.push({ fn, ms }), getComputedStyle: () => ({}) };
  snap.probeFocus(tab, view, {});
  assert.equal(classes.has("gpfocus"), false, "Steam's focus class is off again at once");
  assert.equal(appended.length, 1, "the transitions-off sheet outlives the read (3.4.17 removed it in the same breath)");
  assert.notEqual(tab.getAttribute(snap.PROBE_ATTRIBUTE), null);
  assert.equal(timers[0].ms, snap.PROBE_RELEASE_MS);
  assert.ok(snap.PROBE_RELEASE_MS >= 100, "past at least one rendered frame");
  timers[0].fn();
  assert.equal(appended.length, 0); assert.equal(tab.getAttribute(snap.PROBE_ATTRIBUTE), null);
  // The probe that picks the tab: the first one that is not open (tab 0, or tab 1 when tab 0 is open), the pattern the
  // 3.4.17 tour reported on every row.
  assert.match(source("coreUiSnapshot.ts"), /const pick = list\.find\(element => !avoid\.some/);
});

test("V1: the tab-row verdict: a plate with no line beside the open tab's line is two markers", () => {
  assert.deepEqual(plain(checks.tabRowVerdict([{ lines: 1, plate: false }, { lines: 0, plate: true }, { lines: 0, plate: false }])).ok, false);
  assert.deepEqual(plain(checks.tabRowVerdict([{ lines: 1, plate: true }, { lines: 0, plate: false }])), { ok: true });
});

// ---- V3: the plug icon off the rail ----

const compile = (file) => ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
class Hook {
  tabs = [{ id: 999, content: {} }];
  render(tabs) { for (const tab of this.tabs) if (!tabs.some(item => item.key === tab.id)) tabs.push({ key: tab.id, decky: true, panel: tab.content }); }
}
function standalone() { const api = {}; vm.runInNewContext(compile("deckyHostStandalone.ts"), { exports: api, WeakRef, setInterval: () => 1, clearInterval() {} }); return api; }

test("V3: with the Plugins tab retired, Decky's tab leaves the rail in Decky's own render path while Core's tab is there", () => {
  const api = standalone();
  const hook = new Hook();
  const core = 0x50484B;
  hook.tabs.push({ id: core, content: {} });
  const tabs = [];
  const adapter = api.createStandaloneDeckyHost(hook, Hook.prototype.render, core, () => true, () => {});
  const render = () => { adapter.beforeRender(tabs); hook.render(tabs); adapter.afterRender(tabs, true); };
  render();
  assert.ok(tabs.some(tab => tab.key === 999), "a host without Core's say keeps Decky's tab (3.4.17's behaviour)");
  api.setPluginsTabRetired(true);
  render();
  assert.equal(tabs.some(tab => tab.key === 999), false, "retired: no plug icon, with no preference and no lease");
  assert.ok(tabs.some(tab => tab.key === core));
  render(); render();
  assert.equal(tabs.some(tab => tab.key === 999), false, "every render");
  // Fail open: no Core tab in the array, Decky's tab stays.
  const other = [];
  const lone = new Hook();
  const adapter2 = api.createStandaloneDeckyHost(lone, Hook.prototype.render, core, () => true, () => {});
  adapter2.beforeRender(other); lone.render(other); adapter2.afterRender(other, true);
  assert.ok(other.some(tab => tab.key === 999), "without Core's tab Decky stays reachable");
  api.setPluginsTabRetired(false);
  adapter.stop(); adapter2.stop();
});

test("V3: Core turns the retirement on at start; the React projection asks for the running load's filter", () => {
  const index = source("index.tsx");
  assert.match(index, /try \{ setPluginsTabRetired\(PLUGINS_TAB_REMOVED\); \} catch/);
  assert.ok(index.indexOf("setPluginsTabRetired(PLUGINS_TAB_REMOVED)") < index.indexOf("const uninstallPlayhubQam = initPlayhubQam("), "before Quick Access is installed");
  const projection = source("deckyHostProjection.tsx");
  assert.match(projection, /Symbol\.for\("playhub\.decky-tab-projection-filter\.v1"\)/);
  assert.match(projection, /currentDeckyTabFilter\(\)\(source\)/);
  assert.equal(loadTs("deckyNativeTabPreference.ts", {}, new Map()).PLUGINS_TAB_REMOVED, true);
});

// ---- V4, V5, V6 ----

test("V4: Updates & plugins draws one plugin list", () => {
  assert.match(source("coreSettingsMerge.tsx"), /<CoreUpdatesPanel locale=\{locale\} pluginList=\{false\} \/>/);
  assert.match(source("CoreUpdatesPanel.tsx"), /\{pluginList \? <section className="core-updates-card" data-core-updates-plugins="true">/);
});

test("V5: the game page is its own Starfield host; a wide four-sided outline is no box", () => {
  const host = plain(styles.buildCoreUiCss({ appdetails: { AppDetailsContainer: "_A", PlaySection: "_P" } }, {}).hosts).find(entry => entry.id === "game-page");
  assert.equal(host.alone, true);
  const dom = loadTs("coreUiDom.ts", {}, new Map());
  const edge = { borderTopWidth: "1px", borderRightWidth: "1px", borderBottomWidth: "1px", borderLeftWidth: "1px", borderTopColor: "rgba(255, 255, 255, 0.1)", borderRightColor: "rgba(255, 255, 255, 0.1)", borderBottomColor: "rgba(255, 255, 255, 0.1)", borderLeftColor: "rgba(255, 255, 255, 0.1)" };
  assert.equal(dom.paletteMarks({ ...edge, width: "900px", height: "90px", position: "static" }).outline, true, "a news row's outline");
  assert.equal(dom.paletteMarks({ ...edge, width: "120px", height: "40px", position: "static" }).outline, undefined, "a small button keeps its border");
  assert.match(sheet({ mainmenu: { Menu: "_M" } }), /\[data-core-rule="box"\]\{border-color:transparent !important\}/);
});

test("V6: a merged Steam page is opened by its sidebar row, found by its words or its place", () => {
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  const status = { active: true, group: ["voice", "look"], pages: [{ title: "System", route: "/settings/system", keys: [] }, { title: "|", keys: [] }, { title: "controller", route: "/settings/controller/:type/:i", keys: [], merged: "controller" }] };
  assert.equal(model.sidebarRowIndexFor(status, "controller"), 3, "two group rows, System, then Controller (the separator is no row)");
  assert.equal(model.sidebarRowIndexFor(status, "voice"), undefined);
  assert.equal(model.sidebarRowMatches("  Controller ", "controller"), true);
  assert.equal(model.sidebarRowMatches("Controller 2", "controller"), true);
  assert.equal(model.sidebarRowMatches("Controllers", "controller"), false);
  // 3.4.19 (W3): "there" is Core's card or the sidebar's open row naming the page (Steam's Controller page has no card).
  assert.match(source("coreSettingsMerge.tsx"), /if \(settingsPageShown\(category, doc\)\) return;/, "nothing is picked once the page is there");
});

// ---- V7: Home's L1 / R1 ----

test("V7: Home's names always show; its L1 / R1 fade in only on screen two with the focus in Home's tabbed page", () => {
  const maps = { gamepadui: { BasicHome: "_BH" }, tabbedpage: TABS.tabbedpage };
  const home = part(sheet(maps), "home-tabs");
  assert.match(home, /::before[^{]*\{opacity:0 !important;visibility:visible !important;transition:opacity 180ms ease-in-out !important\}/, "hidden by opacity, never display: the names never move");
  assert.match(home, /html\[data-core-ui\] body:not\(:is\(\[data-core-home-tabs="hidden"\] \*\)\) \._GTP\._GTP:has\(\[data-core-home-tab\]\):is\(\.gpfocuswithin,:focus-within\) [^{]*::before[^{]*\{opacity:1 !important\}/);
  assert.doesNotMatch(home, /_BH\._BH:has\(\[data-core-home-tab\]\):is\(\.gpfocuswithin,:focus-within\) :has/, "never BasicHome's focus (it holds the shelf: 3.4.17's bug)");
  assert.match(home, /@media \(prefers-reduced-motion: reduce\)/);
  // 3.4.19 (W14b, Vonn): the Library's row draws no L1 / R1 glyphs (the bumpers still switch tabs).
  assert.doesNotMatch(part(sheet(TABS), "library-tabs"), /::before\{content:"L1"/);
});

// ---- V8, V11: no band over a game page's bottom ----

test("V8, V11: a game page has no footer band (it shaded Install into a gradient); its scroller clears the footer", () => {
  const backing = part(sheet({ header: { Header: "_H" }, footer: { BasicFooter: "_F" } }), "chrome-backing");
  assert.doesNotMatch(backing, /data-core-page="game"\] \*\) \._F\._F::before/);
  const clear = part(sheet({ appview: { ScrollContainer: "_SC" } }), "game-footer-clear");
  assert.match(clear, new RegExp(`_SC\\._SC\\{padding-bottom:${styles.GAME_FOOTER_CLEAR_PX}px !important;scroll-padding-bottom:${styles.GAME_FOOTER_CLEAR_PX}px`));
  assert.ok(styles.GAME_FOOTER_CLEAR_PX > styles.CORE_BACKING.footerPx);
});

// ---- V9 ----

test("V9: the GPU line names the card without its maker and memory without VRAM; only the name gives way", () => {
  const tasks = loadTs("dashboardTasks.ts", {}, new Map());
  assert.equal(tasks.shortGpuName("AMD Radeon RX 9070 XT"), "RX 9070 XT");
  assert.equal(tasks.shortGpuName("NVIDIA GeForce RTX 4090"), "RTX 4090");
  assert.equal(tasks.shortGpuName("Intel(R) Arc(TM) A770 Graphics"), "Arc A770");
  const words = loadTs("core345Locale.ts", {}, new Map());
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.doesNotMatch(words.core345Copy(language).vram, /VRAM|显存/, language);
  const details = tasks.usageDetails({ gpuName: "AMD Radeon RX 9070 XT", vramMb: 16384 }, { peak: "Peak {value}", cores: "{n} cores", vram: "{n} GB" }, {}, { gpu: 59 }, String);
  assert.equal(details.gpu, "RX 9070 XT · 16 GB · 59 °C");
  const usage = loadTs("CoreUsage.tsx", { "./decky": { DFL: {}, SP_REACT: { useEffect() {}, useState: v => [v, () => {}] } }, "react-icons/tb": {}, "./corePalette": { CORE: {} }, "./api": {}, "./dashboardTasks": tasks, "./core345Locale": words, "./coreTasksLocale": {} }, new Map());
  assert.deepEqual(plain(usage.usageDetailParts("RX 9070 XT · 16 GB · 59 °C")), ["RX 9070 XT", "16 GB · 59 °C"]);
  assert.match(source("CoreUsage.tsx"), /\.core-usage-detail-value\{flex:0 0 auto\}/);
});

// ---- V10 ----

test("V10: every Settings pane ends with room for the footer; footerClear measures the last line of text", () => {
  const css = part(sheet({ settings: { PagedSettingsDialog_PageListColumn: "_C", PagedSettingsDialog_PageListItem: "_I", PagedSettingsDialog_PageContent: "_PC" } }), "settings-pages");
  assert.match(css, new RegExp(`_PC\\._PC::after\\{content:"" !important;display:block !important;flex:0 0 ${styles.SETTINGS_PANE_FOOTER_PX}px`));
  assert.match(source("coreSettingsMerge.tsx"), /\.core-settings-merged::after\{content:"";display:block;flex:0 0 \$\{SETTINGS_FOOTER_CLEAR_PX\}px/);
  assert.match(source("coreUiChecks.ts"), /const last = lastTextLine\(page\);/);
  assert.equal(checks.clearsFooter(700, 0, 690), false);
});

// ---- V12 ----

test("V12: the controller-type stat is taken out of the stats row; the controller settings icon stays", () => {
  const dom = loadTs("coreUiDom.ts", {}, new Map());
  assert.equal(dom.isControllerStatLabel("CONTROLLER"), true);
  assert.equal(dom.isControllerStatLabel("Manette"), true);
  assert.equal(dom.isControllerStatLabel("コントローラー"), true);
  assert.equal(dom.isControllerStatLabel("Play time"), false);
  assert.equal(dom.isControllerStatLabel("Steuerung"), true);
  assert.equal(dom.isControllerStatLabel("Full", new Set(["full"])), true, "Steam's own words for it");
  const css = part(sheet({ appdetails: { ActionRow: "_AR" }, playsection: { StatusAndStats: "_SS" } }), "game-page-348");
  assert.match(css, /\[data-core-stat-controller\]\{display:none !important\}/);
  assert.match(sheet({ appdetails: { ActionRow: "_AR", AppButtons: "_AB" }, playsection: { ControllerConfigButton: "_CC" } }), /_CC\._CC/, "the icon row's controller button is still styled, not hidden");
});

// ---- V13, V15, V24: one navigation-list rule ----

test("V13, V15, V24: the Steam menu, the Settings sidebar, the Power menu and the in-game columns share one focus rule", () => {
  const maps = { mainmenu: { Menu: "_M", Item: "_I", AppColumn: "_AC", NavigationMenuItem: "_NI", AppRunningControls: "_ARC" }, settings: { PagedSettingsDialog_PageListColumn: "_SC", PagedSettingsDialog_PageListItem: "_SI", PageListSeparator: "_SEP" },
    contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI" } };
  const css = sheet(maps);
  const plate = "background-color:#4B545D !important;background-image:radial-gradient(circle at 7.5px 9.5px, #E0314A";
  for (const [id, item] of [["menu-focus", "_I"], ["settings-pages", "_SI"], ["ingame-menu", "_NI"]]) {
    const rule = part(css, id);
    assert.ok(rule.includes(`${item}._${item.slice(1)}:is(.gpfocus,:focus-visible)`) && rule.includes(plate), `${id}: the plate and the bar`);
    assert.ok(rule.includes(`${item}._${item.slice(1)}::before,`), `${id}: Steam's highlight layers cleared`);
  }
  assert.match(part(css, "power-menu"), /background-color:#2A2F36 !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A/, "the Power menu: the lifted fill Steam brightens to the plate");
  assert.match(part(css, "settings-pages"), /:not\(:focus-within\):not\(:has\(\.gpfocus\)\) [^{]*\{background-color:#4B545D !important;background-image:none !important/, "the open page: a quiet plate without the bar while the focus is in the page");
  assert.match(part(css, "settings-pages"), /_SEP\._SEP\{background-color:rgba\(255, 255, 255, 0\.11\)/, "grey dividers");
  assert.match(part(css, "ingame-menu"), /_ARC\._ARC :is\(\[class\*="Separator"\],\[class\*="Divider"\],\[class\*="Underline"\],hr\)\{background-color:rgba\(255, 255, 255, 0\.11\)/);
  assert.match(source("coreUiStyles.ts"), /export function navListFocusCss\(/);
  // The probe.
  assert.deepEqual(plain(checks.navRowVerdict({ fill: "75,84,93", leftBar: true, text: "255,255,255" })), { id: "navFocus", ok: true });
  assert.equal(checks.navRowVerdict({ fill: "255,255,255", leftBar: false, text: "0,0,0" }).ok, false, "Steam's white highlight");
  assert.equal(checks.navRowVerdict({ fill: "75,84,93", leftBar: true, text: "255,255,255", lightLayer: "div::before" }).ok, false);
  const snap = loadTs("coreUiSnapshot.ts", { "./decky": {} }, new Map());
  assert.ok(snap.FOCUS_PROBES.find(probe => probe.id === "menu-row").sideMenu, "the menu's probe runs with the menu open");
  assert.match(source("CoreUiTourPanel.tsx"), /openSteamMenu: \(\) => \{[^\r\n]*focusMenuEntrySoon\(\); \}/, "the tour's menu capture has a focused entry");
});

// ---- V14: toggles ----

test("V14: a toggle's parts are never squared by the palette reader; the probe compares the on and off tracks", () => {
  const dom = loadTs("coreUiDom.ts", {}, new Map());
  assert.equal(dom.isTogglePartClass("gamepaddialog_ToggleRail_abc12 gamepaddialog_On_x"), true);
  assert.equal(dom.isTogglePartClass("toggle_ToggleSwitch_9"), true);
  assert.equal(dom.isTogglePartClass("gamepaddialog_Field_1"), false);
  assert.match(part(sheet({ gamepaddialog: { ToggleRail: "_TR", Toggle: "_TG", ToggleSwitch: "_TS" } }), "game-palette"), /\[data-core-flat\]:not\(:is\(\._TG\._TG,\._TR\._TR,\._TS\._TS\)\)\{/);
  const on = { steam: true, on: true, track: "224,49,74", width: 40, height: 20, radius: 3 };
  const off = { steam: true, on: false, track: "42,47,54", width: 40, height: 20, radius: 10 };
  assert.equal(checks.toggleVerdict([on, off], { onTrack: "#E0314A", offTrack: "#2A2F36" })[0].ok, false, "a squared on track beside a round off one");
  assert.equal(checks.toggleVerdict([{ ...on, radius: 10 }, off], { onTrack: "#E0314A", offTrack: "#2A2F36" })[0].ok, true);
  assert.equal(checks.trackRadius("50%", 20), 10);
  assert.equal(checks.trackRadius("999px", 20), 10);
  // The rule writes colours only.
  const toggles = part(sheet({ gamepaddialog: { ToggleRail: "_TR", Toggle: "_TG", ToggleSwitch: "_TS", On: "_ON" } }), "toggles");
  assert.doesNotMatch(toggles, /border-radius|width:|height:|padding/);
});

// ---- V16, V17, V18: one cover-focus rule ----

test("V16, V17, V18: the cover line is drawn over the art; covers grow by one shared amount from their top edge", () => {
  const mark = plain(focus.focusMarkDeclarations());
  assert.equal(mark["z-index"], String(focus.MARK_LAYER)); assert.ok(focus.MARK_LAYER >= 10);
  assert.equal(mark["box-shadow"], "0 0 0 1px rgba(0, 0, 0, 0.55)");
  assert.equal(mark["mix-blend-mode"], "normal");
  assert.deepEqual([mark.width, mark.height, mark.bottom], ["28px", "3px", "4px"]);
  // 3.4.19 (W12): superseded by the Kinetic Dock (tests/core3419.test.mjs): one shared amount, one rule.
  assert.equal(styles.LIBRARY_FOCUS_SCALE, focus.COVER_FOCUS_SCALE);
  const css = focus.coverFocusCss(".tile", ".tile.gpfocus");
  assert.match(css, /\.tile\.gpfocus::after\{transform:translateX\(-50%\) scaleX\(1\) !important;opacity:1/);
  for (const file of ["coreHome.tsx", "coreHomeScreen.tsx"]) assert.match(source(file), /\$\{coverFocusCss\(/, file);
  assert.deepEqual(plain(checks.coverUnderTabs({ left: 0, right: 100, top: 90, bottom: 300 }, { left: 0, right: 1348, top: 60, bottom: 100 })).ok, false);
  assert.deepEqual(plain(checks.coverUnderTabs({ left: 0, right: 100, top: 110, bottom: 300 }, { left: 0, right: 1348, top: 60, bottom: 100 })).ok, true);
});

// ---- V19, V20: Quick Access toggles as tiles, Stream mode ----

test("V19: Quick Access > Core's four toggles are one row of icon tiles with a caption; it still fits at 1348 x 758", () => {
  const quick = loadTs("coreQuickPanel.ts", {}, new Map());
  assert.equal(quick.ROW_HEIGHT.toggles, quick.QUICK_TILE_ROW_PX);
  const all = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  assert.ok(quick.fitsOnScreen(all, 1080, quick.TV_SCALE));
  assert.equal(quick.quickTileCaption({ name: "Do not disturb", on: false }, quick.quickTileWords("en")), "Do not disturb · Off");
  assert.equal(quick.quickTileCaption(undefined, quick.quickTileWords("en")), "", "no tile focused: empty");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) { const w = quick.quickTileWords(language); assert.ok(w.on && w.off && w.on !== w.off, language); }
  const center = source("ControlCenter.tsx");
  for (const icon of ["TbMicrophoneOff", "TbHdr", "TbCast", "TbMoon"]) assert.match(center, new RegExp(`icon: <${icon} />`));
  assert.match(center, /role="switch" aria-checked=\{tile\.on\} aria-label=\{tile\.name\}/);
  assert.match(center, /onClick=\{\(\) => \{ if \(!tile\.disabled\) tile\.onChange\(!tile\.on\); \}\}/, "A toggles");
  assert.match(center, /\.ph-quick-tile:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/, "focus: the plate and the short line");
  assert.match(center, /\.ph-quick-tile\.on\{color:\$\{CORE\.crimson\}!important;background-color:\$\{CORE_QUICK_TILE_TINT\}!important\}/);
});

test("V20: Keep TV out is Stream mode everywhere it shows", () => {
  const words = loadTs("core348DashLocale.ts", {}, new Map());
  const stream = loadTs("streamReport.ts", {}, new Map());
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) {
    assert.equal(words.qam348Copy(language).keepTvOut, words.qam348Copy(language).streamMode, language);
    assert.equal(stream.streamCopy(language).keep, stream.streamCopy(language).title, language);
  }
  assert.equal(stream.streamCopy("en").forcedOn, "On · held on by you");
  for (const file of ["core348DashLocale.ts", "streamReport.ts", "healthReport.ts", "batchTwoReport.ts", "ControlCenter.tsx"]) assert.doesNotMatch(source(file), /Keep TV out|keep the TV out/, file);
});

test("V22: Core's Quick Access titles share one white header style", () => {
  const index = source("index.tsx");
  assert.match(index, /const CORE_QAM_TITLE_STYLE = \{[^}]*color: "#FFFFFF", opacity: 1 \}/);
  assert.match(index, /title: <div className="core-qam-title" style=\{\{ \.\.\.CORE_QAM_TITLE_STYLE/, "Jarvis's");
  assert.match(part(sheet({ quickaccess: { Title: "_QT" } }), "qam-title"), /\.core-qam-title\{color:#FFFFFF !important;opacity:1 !important/);
});

// ---- V23: the tour scrolls ----

test("V23: the tour walks a scrollable page down with the controller and captures it screenful by screenful", () => {
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  assert.equal(tour.SCROLL_MAX_CAPTURES, 6);
  assert.equal(tour.shouldCaptureScreen(700, 0, 758), true);
  assert.equal(tour.shouldCaptureScreen(400, 0, 758), false);
  const steps = [{ moved: true, ms: 40, inView: true, delta: 60, top: 60, atEnd: false }, { moved: true, ms: 400, inView: false, delta: 900, top: 960, atEnd: false }, { moved: false, ms: 0, inView: true, delta: 0, top: 960, atEnd: true }];
  const summary = plain(tour.walkSummary(steps, 758, ["Save"], 3));
  assert.deepEqual(summary, { steps: 2, avgMs: 220, maxMs: 400, slow: 1, outOfView: 1, jumps: 1, unreached: 1, unreachedLabels: ["Save"], captures: 3, reachedEnd: true });
  assert.match(tour.walkWarning(summary), /^scroll: 1 slow steps \(max 400 ms\); focus left the screen 1x; 1 scroll jumps; 1 unreachable: Save$/);
  assert.equal(tour.walkWarning(plain(tour.walkSummary([steps[0], steps[2]], 758, [], 2))), null);
  const engine = source("coreUiTour.ts");
  // 3.4.19 (W2, W13): Settings walks its content pane; Home's and the Library's grids fail on an unreachable row.
  assert.match(engine, /scroll: "content",\r?\n\s+enter: \(\) => \{ safe\(\(\) => deps\.steam\.closeMenus\(\), undefined\); deps\.steam\.openCoreSettings!\(category\); \}/, "every Settings > Core page");
  assert.match(engine, /scroll: scope === "qam" \? false : scope === "game" \? true : "grid",/, "Home's grids, the Library and the game page's tabs");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /new view\.CustomEvent\(type, \{ bubbles: true, cancelable: true, detail: \{ button: DIR_DOWN/, "the controller's own event, never a scrollTop");
  const python = readFileSync(join(here, "..", "quick_settings", "ui_tour.py"), "utf8");
  assert.match(python, /entry\["scroll"\] = /); assert.match(python, /item\["scroll"\] = page\["scroll"\]/);
  assert.equal(python, readFileSync(join(here, "..", "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "ui_tour.py"), "utf8"));
  assert.match(readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "UiTourCompact.cs"), "utf8"), /internal const int MaxPages = 400;/);
});

// ---- V25, V27 ----

test("V25: the walkthrough is one word in every language and its label never scrolls", () => {
  const guides = loadTs("coreGuides.tsx", { "./decky": { DFL: {}, SP_REACT: {}, routerHook: {} }, "./coreGamePage": {}, "./coreWalkthroughMenu": {} }, new Map());
  assert.equal(guides.walkthroughLabel("en"), "Walkthrough");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) assert.doesNotMatch(guides.walkthroughLabel(language), /YouTube|\s/, language);
  assert.match(part(sheet({ mainmenu: { Menu: "_M", Item: "_I", ItemIcon: "_II", ItemLabel: "_IL" } }), "menu-rows"), /_IL\._IL \*\{animation:none !important;transform:none !important/);
});

test("V27: Downloads: Steam's indicator never drawn; a patching download still fills the avatar's ring; Core's palette", () => {
  const ring = loadTs("coreAvatarRing.ts", {}, new Map());
  assert.equal(ring.downloadProgress({ update_appid: 9, update_bytes_downloaded: 100, update_bytes_to_download: 100, update_bytes_processed: 30, update_bytes_to_process: 100, update_state: "Updating" }), 65, "downloaded, still patching");
  assert.equal(ring.downloadProgress({ update_appid: 9, update_bytes_downloaded: 100, update_bytes_to_download: 100, update_state: "Updating" }), 99, "every byte through, still working");
  assert.equal(ring.downloadProgress({ update_appid: 9, update_bytes_downloaded: 100, update_bytes_to_download: 100, update_state: "None" }), undefined, "done");
  assert.equal(ring.downloadProgress({ update_appid: 9, overall_percent_complete: 42, update_state: "Updating" }), 42);
  assert.equal(ring.downloadProgress({ update_appid: 9, update_bytes_downloaded: 10, update_bytes_to_download: 100 }), 10, "3.4.15's case");
  assert.equal(ring.downloadProgress({ paused: true, update_appid: 9, update_bytes_downloaded: 10, update_bytes_to_download: 100 }), undefined);
  const avatar = part(sheet({ header: { Header: "_H" } }), "avatar-ring");
  assert.match(avatar, /\[data-core-header-download\]\{display:none !important\}/, "always, not only while Core shows a ring");
  assert.match(source("coreUi.ts"), /\/\/ it only while Core showed a ring[^\r\n]*\r?\n\s+markHeaderDownload\(element\);/);
  const downloads = part(sheet({ downloads: { DownloadsPage: "_D", TopSection: "_T" } }), "downloads-page");
  assert.match(downloads, /_D\._D \.DialogButton:is\(\.gpfocus,:focus-visible\)[^{]*\{background-color:#E0314A/, "buttons crimson only with focus");
  assert.match(downloads, /_D\._D :is\(\[class\*="Rule"\],\[class\*="Divider"\],\[class\*="Separator"\],hr\)\{background-color:rgba\(255, 255, 255, 0\.11\)/);
  assert.match(downloads, /svg :is\(path,polyline,line\)\[stroke\]:not\(\[stroke="none"\]\)\{stroke:#E0314A !important\}/);
  assert.match(downloads, /_T\._T\{padding-right:min\(var\(--core-edge/, "the top area keeps the right inset");
});

// ---- The first-run introduction, the version ----

test("onboarding: no Dashboard; Steam Settings > Core, the Apps tab and Task manager in all 12 languages", () => {
  const text = source("onboardingLocale.ts");
  assert.doesNotMatch(text, /Dashboard/);
  assert.equal((text.match(/> Core/g) ?? []).length, 36, "36 strings name Steam Settings > Core");
  const api = loadTs("onboardingLocale.ts", { "./pluginStoreLocale": loadTs("pluginStoreLocale.ts", {}, new Map()) }, new Map());
  assert.match(api.getOnboardingCopy("en").open, /Steam Settings > Core/);
  assert.match(api.getOnboardingCopy("en").playhub, /Home's Apps tab and switch between what's running in Task manager/);
  assert.match(text, /Settings live in Steam Settings > Core, your apps in Home's Apps tab, and what's running in Task manager\./);
});

test("3.4.18: the version and the release notes", () => {
  const release = readFileSync(join(here, "..", "..", "Shared", "EternalRelease.cs"), "utf8");
  assert.match(release, /internal const string Version = "3\.4\.(1[89]|[2-9][0-9])";\r?\n/); // 3.4.18 or later
  const notes = readFileSync(join(here, "..", "..", "..", "docs", "eternal", "releases", "3.4.18.md"), "utf8");
  assert.match(notes, /^# Core 3\.4\.18/m);
  assert.doesNotMatch(notes, /Playhub|Decky/, "no plumbing in the notes");
});
