// Eternal Core 3.4.20 (QUEUE-3.4.15 X1, X2, X6, X8, X9, X16, X17, X18, X20): the Settings restructure, the power menu's
// Starfield List, Media's empty state, game tabs clear of their row, Play's crimson, the Downloads page and its menu pill.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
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
const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");

// ---- X1, X18: Settings ----

test("X1: Core's group is Voice, Home Assistant, Look, Power, Streaming, Plugins, Health; the retired pages' links open their new place", () => {
  // 3.5.1 (Mark V): Backup joins after Health (coreBackup.test.mjs).
  assert.deepEqual([...model.CORE_GROUP], ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup"]);
  assert.deepEqual([...model.CORE_SECTION_PAGES], ["streaming", "plugins", "health", "backup"]);
  assert.equal(model.corePageFor("task-manager"), "health", "Task manager lives in Health (X18)");
  assert.equal(model.corePageFor("system"), "streaming", "Startup & streaming's links open Streaming");
  assert.equal(model.corePageFor("plugins"), "plugins");
  assert.equal(model.corePageFor("updates"), "updates");
  for (const id of model.CORE_GROUP) assert.ok(model.GROUP_ICONS[id], `${id} has an icon`);
  // X18: Updates is Steam's System page with Core's card on it.
  const updates = model.MERGED_CATEGORIES.find(entry => entry.category === "updates");
  assert.deepEqual([...updates.steam], ["system"]);
  const pages = [{ title: "System", route: "/settings/system", content: "s" }, { title: "Internet", route: "/settings/internet", content: "i" },
    { title: "Display", route: "/settings/display", content: "d" }, { title: "Audio", route: "/settings/audio", content: "a" }];
  const plan = model.planMerge(pages);
  assert.equal(plan.merged[0], "updates");
  assert.ok(!plan.group.includes("updates"), "found on Steam's page: not in Core's group");
  const status = { active: true, route: "/settings/core-voice", pages: model.summarizePages(pages, plan), group: plan.group };
  assert.equal(model.coreSettingsRoute(status, "updates"), "/settings/system", "a link to Updates opens Steam's System page");
  assert.equal(model.coreSettingsRoute(status, model.corePageFor("task-manager")), "/settings/core-health");
});

test("X1: every link that named a retired page still opens (Dashboard sections, the Task manager shortcut)", () => {
  const hub = loadTs("dashboardSections.ts", {}, new Map());
  const links = [];
  hub.registerSettingsLink(category => links.push(category ?? "core"));
  for (const section of ["updates", "plugins", "health", "system", "switcher"]) assert.equal(hub.openDashboardAt(section), true, section);
  assert.equal(hub.openSettingsLink("streaming"), true);
  assert.equal(hub.openSettingsLink("task-manager"), true);
  assert.deepEqual(links, ["updates", "plugins", "health", "system", "task-manager", "streaming", "task-manager"]);
  assert.match(source("index.tsx"), /if \(!openSettingsLink\("task-manager"\)\)/, "the shortcut's link, aliased to Health");
  for (const language of hub.hubLanguages) assert.doesNotMatch(hub.settingsUpdateSentence(language, "x"), /› Core ›/, language);
});

test("X1: the pages: Streaming, Plugins and Health headers, Health's Task manager and tools, Power's Startup mode", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /id === "streaming" \? <StreamingPage locale=\{locale\} \/> : id === "plugins" \? <PluginsPage locale=\{locale\} \/> : id === "health" \? <HealthPage locale=\{locale\} \/>/);
  assert.match(merge, /if \(category === "updates"\) return <Focusable className="core-settings-merged"/);
  assert.match(merge, /const key = \(category: string\) => category === "updates" \? "system" : category;/, "Steam's System page also known by its word");
  const pages = source("CoreSettings3420.tsx");
  for (const piece of ["<CoreTaskManager locale={locale} />", "core_repair_restart_plugins", "replayPlayhubOnboarding()", "<UiTourRow locale={locale} />", "<CoreCheckRow locale={locale} />",
    'settings("system-advanced")', "<CorePluginsSection locale={locale} />", "<CoreUpdatesPanel locale={locale} pluginList={false} />", "<WindowsUpdatesSection locale={locale} />",
    'category: "steam-updates"', "foldCredit(locale)", "CORE by ETERNAL"]) assert.ok(pages.includes(piece), piece);
  const center = source("ControlCenter.tsx");
  assert.match(center, /power: view === "page" \? <><StartupModeControl locale=\{locale\} \/><PowerPage locale=\{locale\} updateNight=\{updateNight\} \/><\/>/);
  assert.match(center, /streaming: <><StreamSection locale=\{locale\} \/>\{powerExtras \?\? null\}<\/>,/);
  assert.match(pages, /export const startupRoute = \(mode: StartupMode\) => mode === "Gaming" \? "\/default\/gaming" : "\/default\/desktop";/);
  assert.match(pages, /=== true \? "live" : "idle";/);
  assert.match(pages, /export const STATUS_DOT = \{ ok: "#34D399", attention: "#F59E0B", idle: "#6E7782" \} as const;/);
  assert.match(pages, /\.core-segmented \.DialogButton\.core-segment\[aria-pressed="true"\]\{background-color:#4B545D!important;/);
  assert.match(pages, /background-size:28px 3px!important;background-position:50% calc\(100% - 4px\)/, "the active segment's 28 x 3 inner bar");
});

test("X1: the Voice line names the controller way, no keyboard shortcut", () => {
  const words = loadTs("core3420Locale.ts", {}, new Map());
  assert.equal(words.core3420Copy("en").voiceLine, "Microphone live · Toggle from Quick Access or controller chord");
  assert.match(source("VoiceSection.tsx"), /mic\.state === "live" \? core3420Copy\(locale\)\.voiceLine/);
  assert.deepEqual([...words.core3420Languages].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const language of words.core3420Languages) for (const [key, value] of Object.entries(words.core3420Copy(language))) assert.ok(value && typeof value === "string", `${language}.${key}`);
  assert.equal(words.fill3420("Version {version} · {status}", { version: "3.4.20", status: "Up to date" }), "Version 3.4.20 · Up to date");
});

test("X1: Steam Settings' sidebar: CORE and SYSTEM group headers, hairlines, the open page a focused row", () => {
  const maps = { settings: { PagedSettingsDialog_PageListItem: "_LI", PagedSettingsDialog_PageListColumn: "_LC", PageListSeparator: "_SEP", Active: "_ACT" } };
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" }, ...maps }, {}).css, "settings-groups-3420");
  assert.match(css, /content:var\(--core-settings-group-core, "Core"\) !important/);
  assert.match(css, /content:var\(--core-settings-group-system, "System"\) !important/);
  assert.match(css, /\._LI\._LI:has\(\[data-core-settings-icon\]\) \+ \._SEP\._SEP \+ \._LI\._LI/, "the first Steam row after the separator");
  assert.match(css, /font-size:9\.5px !important;font-weight:700 !important;letter-spacing:0\.14em !important;text-transform:uppercase !important;color:#9AA4AE/);
  assert.match(css, /border-bottom:1px solid rgba\(255,255,255,\.07\) !important/);
  assert.match(css, /\._LC\._LC\{border-right:1px solid rgba\(255,255,255,\.07\) !important\}/);
  assert.match(css, /\._LI\._LI\._ACT\._ACT,[^{]*\{background-color:rgba\(75,84,93,\.72\) !important;background-image:radial-gradient/, "the open page: plate and bar");
  assert.match(source("coreSettingsMerge.tsx"), /const words = \{ core: "Core", system: hubCopy\(language\)\.system \};/);
});

test("X1: the tour captures Power, Streaming, Plugins and Health, and Steam's System page; the retired routes are gone", () => {
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  assert.deepEqual([...tour.CORE_SETTINGS_TOUR], ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup", "sound", "display", "controller", "notifications", "updates"]);
  assert.match(source("CoreUiTourPanel.tsx"), /dashboard: \{ \.\.\.hubCopy\(locale\), streaming: core3420Copy\(locale\)\.streaming \} as any/);
});

// ---- X2: the Starfield List ----

const ELEMENT = Symbol("element");
function fakeReact() {
  const hooks = { values: [], index: 0 };
  const React = {
    Fragment: Symbol.for("fragment"),
    createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
      props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
    isValidElement: value => !!value && value.$$el === ELEMENT,
    cloneElement: (element, props) => ({ ...element, key: props?.key ?? element.key, props: { ...element.props, ...(props ?? {}) } }),
    useState: initial => { const at = hooks.index++; if (!(at in hooks.values)) hooks.values[at] = initial; return [hooks.values[at], next => { hooks.values[at] = typeof next === "function" ? next(hooks.values[at]) : next; }]; },
  };
  return { React, render: (component, props) => { hooks.index = 0; return component(props); } };
}
const WORDS = { power: "Power", sleepSub: "Play sleep sequence & turn off TV", restartSub: "Reboot PC back into Gaming Mode", turnOffSub: "Shut down PC & power off TV",
  desktopSub: "Exit to Windows desktop", confirmRestart: "Confirm Restart?", confirmTurnOff: "Confirm Turn off?", cancel: "Cancel" };
const kids = node => (Array.isArray(node?.props?.children) ? node.props.children : [node?.props?.children]).flat().filter(Boolean);

test("X2: with the Starfield words the power menu is Core's list: emblem, POWER, four rows with subtitles, the marker", () => {
  const { React, render } = fakeReact();
  const DFL = { MenuItem: "MenuItem", Focusable: "Focusable", DialogButton: "DialogButton" };
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: React, DFL }, "./coreNotes": { coreNote: () => {} } }, new Map());
  const calls = [];
  const item = (token) => React.createElement("PowerItem", { strDisplayNameLocToken: token, onSelected: () => calls.push(token) });
  const desktop = React.createElement("MenuItem", { key: "playhub-restart-desktop", onSelected: () => calls.push("desktop"), children: "Switch to Desktop Mode" });
  const out = power.trimPowerItems([item("#Power_Suspend"), item("#Quit_Shutdown"), item("#Quit_Restart"), desktop, item("#Quit_ExitSteam")],
    { sleep: "Sleep", restart: "Restart", shutdown: "Turn off", starfield: WORDS }, "MenuItem", undefined, suspend => { calls.push("sleep sequence"); suspend(); });
  assert.equal(out.length, 2, "the list and the marker");
  assert.equal(out[1].props[power.POWER_MENU_MARKER], "1");
  const list = out[0];
  assert.equal(list.type, power.StarfieldPowerList);
  assert.deepEqual(list.props.rows.map(row => [row.kind, row.label]), [["sleep", "Sleep"], ["restart", "Restart"], ["shutdown", "Turn off"], ["desktop", "Switch to Desktop Mode"]]);
  list.props.rows[0].action(); list.props.rows[3].action();
  assert.deepEqual(calls, ["sleep sequence", "#Power_Suspend", "desktop"], "Sleep runs the sleep sequence, Desktop Core's switch");
  calls.length = 0;
  // The list as drawn.
  let tree = render(power.StarfieldPowerList, list.props);
  const [head, ...rows] = kids(tree);
  assert.equal(head.props.className, "core-power-head");
  assert.deepEqual(kids(head).map(child => child.props.className), ["core-power-emblem", "core-power-kicker"]);
  assert.match(kids(head)[0].props.src, /^data:image\/svg\+xml,/, "Core's emblem (the Alone mark)");
  assert.equal(kids(head)[1].props.children, "Power");
  assert.deepEqual(rows.map(row => row.type), ["MenuItem", "Focusable", "Focusable", "MenuItem"], "Restart and Turn off keep the menu open");
  const text = row => (row.props.children.find?.(child => child?.props?.className === "core-power-row-text") ?? row.props.children[1]);
  assert.deepEqual(rows.map(row => kids(text(row)).map(span => span.props.children)), [["Sleep", WORDS.sleepSub], ["Restart", WORDS.restartSub], ["Turn off", WORDS.turnOffSub], ["Switch to Desktop Mode", WORDS.desktopSub]]);
  assert.equal(rows[0].props.children[0].props.width, 20, "20 px icons");
  // Restart: the confirm. 3.4.27 (AV1): a dialog in the rows' place with the focus on its confirm button (A confirms, B
  // cancels: tests/core3427-qam.test.mjs).
  rows[1].props.onActivate();
  tree = render(power.StarfieldPowerList, list.props);
  const confirm = kids(tree).find(child => child?.props?.className === "core-power-confirm");
  assert.ok(confirm, "the confirm row under the list");
  const [title, go, cancel] = kids(confirm);
  assert.equal(title.props.children, "Confirm Restart?");
  assert.equal(go.props.className, "core-power-confirm-go");
  assert.equal(go.props.autoFocus, true, "3.4.27 (AV1): focus on the confirm button");
  assert.equal(calls.length, 0, "nothing runs before the confirm");
  cancel.props.onClick();
  tree = render(power.StarfieldPowerList, list.props);
  assert.ok(!kids(tree).some(child => child?.props?.className === "core-power-confirm"), "Cancel closes it");
  const back = kids(tree).find(child => child?.props?.["data-core-power-row"] === "restart");
  assert.equal(back.props.autoFocus, true, "the focus goes back to Restart");
  // Turn off: confirm runs Steam's action.
  kids(tree).find(child => child?.props?.["data-core-power-row"] === "shutdown").props.onActivate();
  tree = render(power.StarfieldPowerList, list.props);
  const off = kids(tree).find(child => child?.props?.className === "core-power-confirm");
  assert.equal(kids(off)[0].props.children, "Confirm Turn off?");
  kids(off)[1].props.onClick();
  assert.deepEqual(calls, ["#Quit_Shutdown"]);
  // B on the confirm row cancels it (and stops there).
  let stopped = false;
  off.props.onCancelButton({ stopPropagation: () => { stopped = true; } });
  assert.ok(stopped);
});

test("X2: Core UI off keeps Steam's menu; Desktop runs at once only with Core UI on; the Starfield List's look", () => {
  const index = source("index.tsx");
  assert.match(index, /if \(mode === "desktop" && coreUiSetting\.get\(\)\) \{ go\(\); return; \}/);
  assert.match(index, /starfield: core3420Copy\(currentLocale\) \} : undefined\)/);
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" }, contextmenu: { contextMenuContents: "_CM", contextMenuItem: "_CI", Focused: "_F" } }, {}).css, "power-menu-3420");
  assert.match(css, /_CM:has\(\[data-core-power-list\]\)\{background-color:transparent !important;background-image:none !important;border:0 !important;box-shadow:none !important/, "no box");
  assert.match(css, /\.core-power-kicker\{font-size:11px !important;font-weight:800 !important;letter-spacing:0\.18em !important;text-transform:uppercase !important;color:#9AA3AE/);
  assert.match(css, /max-width:440px !important;box-sizing:border-box !important;padding:13px 18px !important;[^}]*border-radius:5px !important/);
  assert.match(css, /\.core-power-row-title\{font-size:15px !important;font-weight:700 !important;color:#F5F7FA/);
  assert.match(css, /\.core-power-row-sub\{font-size:11\.5px !important/);
  assert.match(css, /background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 8\.5px/, "the bar 7 px from each end");
  assert.match(css, /\.core-power-confirm-go\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 10px\) calc\(100% - 4px\), #FFFFFF 1px/, "a 22 x 2 white line 3 px up");
  assert.deepEqual(plain(styles.POWER_LIST), { maxWidthPx: 440, gapPx: 6, barEndPx: 7, title: "#F5F7FA", sub: "#9AA3AE" });
});

// ---- X6: Media's empty state ----

test("X6: on an empty Media page no wrapper or false capture draws the plate or the line", () => {
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" } }, {}).css, "media-empty-3420");
  assert.match(css, /\[data-react-nav-root\]:is\(html\[data-core-page="media"\]:has\(\.core-media-empty\) \*\) \.Focusable:has\(\.core-media-empty\)/);
  assert.match(css, /\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;outline:none !important;filter:none !important;transform:none !important/);
  assert.match(css, /::after\{display:none !important;opacity:0 !important;animation:none !important\}/);
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  const doc = (focusFill) => {
    const nav = { parentElement: null, closest: () => null, matches: () => false, className: "nav", tagName: "DIV" };
    const wrapper = { parentElement: nav, className: "wrap", tagName: "DIV", closest: () => null, matches: () => false, fill: focusFill };
    const empty = { parentElement: wrapper, className: "core-media-empty", tagName: "DIV", fill: "rgba(0, 0, 0, 0)" };
    const body = {};
    nav.parentElement = body;
    // 3.5.5 (item 5): Media's checks judge Big Picture's main window only.
    return { body, title: "Steam Big Picture Mode", documentElement: { getAttribute: () => "media", hasAttribute: name => name === "data-core-main-window" }, querySelector: sel => sel === ".core-media-empty" ? empty : null, querySelectorAll: () => [],
      defaultView: { getComputedStyle: (element, pseudo) => pseudo ? { content: "none" } : { backgroundColor: element.fill ?? "rgba(0, 0, 0, 0)", backgroundImage: "none" } } };
  };
  assert.deepEqual(plain(checks.checkMediaEmptyPlate(doc("rgb(75, 84, 93)")))[0].ok, false);
  assert.deepEqual(plain(checks.checkMediaEmptyPlate(doc("rgba(0, 0, 0, 0)"))), [{ id: "mediaEmptyPlate", ok: true }]);
});

// ---- X8, X16: tab content below the tab row ----

test("X8: the tab row sticks at the top with its band as its border; scrollers keep its height plus 16 px", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /export const GAME_TABS_CLEAR_VAR = "--core-game-tabs-clear";/);
  assert.equal(styles.GAME_TABS_CLEAR_VAR, "--core-game-tabs-clear");
  assert.equal(styles.GAME_TABS_CONTENT_GAP_PX, 16);
  assert.match(ui, /try \{ markGameTabsClear\(doc, dom\); \} catch/);
  assert.match(ui, /const offset = anchor\.getBoundingClientRect\(\)\.top - scroller\.getBoundingClientRect\(\)\.top \+ band;/, "Core's own scroll keeps the names where they were");
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" }, appdetails: { AppDetailsContainer: "_ADC" }, appview: { ScrollContainer: "_SC" }, tabbedpage: { TabRow: "_TR", Tab: "_T", TabTitle: "_TT" } }, {}).css, "game-tabs-clear-3420");
  assert.match(css, /\._ADC\._ADC \._TR\._TR:not\(:is\([^)]*\) \*\)\{top:0 !important;border-top:40px solid #000000 !important;margin-top:-40px !important;box-shadow:none !important\}/);
  assert.match(css, /\._SC\._SC\[style\*="--core-game-tabs-clear"\][^{]*\{scroll-padding-top:calc\(var\(--core-game-tabs-clear\) \+ 16px\) !important\}/);
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  const row = { left: 0, right: 1920, top: 40, bottom: 187 };
  assert.equal(checks.cutByRow({ left: 330, right: 900, top: 175, bottom: 200 }, row), true, "Game Info's first line, cut");
  assert.equal(checks.cutByRow({ left: 330, right: 900, top: 203, bottom: 230 }, row), false, "below the row");
  assert.equal(checks.cutByRow({ left: 630, right: 720, top: 140, bottom: 170 }, row), false, "the row's own names");
});

// ---- X9: Play's crimson ----

test("X9: a focused Steam Play is the crimson fill alone: no shine layers, no inner fills, no animation", () => {
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" }, appdetails: { ActionRow: "_AR", ActionButtonAndStatusPanel: "_P" }, actionbutton: { PlayButton: "_PB" } }, {}).css, "game-play-flat-3420");
  assert.match(css, /\._PB\._PB:is\(\.gpfocus,:focus-visible,:focus\)::before[^{]*\{display:none !important;content:none !important;opacity:0 !important/);
  assert.match(css, /\._PB\._PB:is\(\.gpfocus,:focus-visible,:focus\) :not\(svg\):not\(svg \*\)[^{]*\{background-color:transparent !important;background-image:none !important/);
  assert.match(css, /\._PB\._PB,[^{]*\{animation:none !important/);
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  const page = (fill, layer) => {
    const button = { classList: { contains: name => name === "gpfocus" }, matches: () => true, tagName: "DIV", className: "play" };
    return { documentElement: { getAttribute: () => "game" }, querySelector: () => null, querySelectorAll: () => [button],
      defaultView: { getComputedStyle: (_e, pseudo) => pseudo ? (layer ?? { content: "none" }) : { backgroundColor: fill, filter: "none", opacity: "1" } } };
  };
  // 3.4.22 (Z4): the 3.4.21 lift is withdrawn: Steam's Play is #E0314A, the old lifted value fails.
  assert.equal(checks.checkPlayColour(page("rgb(224, 49, 74)"), "._PB")[0].ok, true);
  assert.equal(checks.checkPlayColour(page("rgb(138, 28, 44)"), "._PB")[0].ok, false);
  assert.equal(checks.checkPlayColour(page("rgb(255, 86, 125)"), "._PB")[0].ok, false);
  assert.equal(checks.checkPlayColour(page("rgb(224, 49, 74)", { content: '""', display: "block", opacity: "0.3", backgroundColor: "rgb(255, 255, 255)", backgroundImage: "none" }), "._PB")[0].why, "a layer is drawn over the focused Play");
  assert.match(source("coreUiSnapshot.ts"), /resolveTemplate\(maps, "\{actionbutton\.PlayButton\}", true\)/);
  assert.match(source("coreUiSnapshot.ts"), /Object\.assign\(dom, \{ play: shell\.play \}\)/);
});

// ---- X17: Downloads ----

test("X17: Downloads is the page at /library/downloads too (the Steam menu's route), and the tour goes there", () => {
  const chrome = loadTs("coreChromeState.ts", {}, new Map());
  assert.equal(chrome.routePage("/library/downloads"), "downloads");
  assert.equal(chrome.routePage("/routes/library/downloads"), "downloads");
  assert.equal(chrome.routePage("/downloads"), "downloads");
  assert.equal(chrome.routePage("/library/app/620"), "game");
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  assert.equal(tour.DOWNLOADS_ROUTE, "/library/downloads");
  assert.match(source("coreUiTour.ts"), /enter: navigate\(DOWNLOADS_ROUTE\), expect: \{ route: \/\^\(\\\/library\)\?\\\/downloads\//);
});

test("X17: the Downloads page's parts are read by what they are; the route's empty screen never covers Steam's content", () => {
  const dl = loadTs("coreDownloads.ts", {}, new Map());
  assert.equal(styles.DOWNLOADS_PART_ATTR, dl.DOWNLOADS_PART_ATTRIBUTE);
  const node = (tag, rect, extra = {}) => ({ tagName: tag, attrs: new Map(), children: [], rect, ...extra,
    getBoundingClientRect() { return this.rect; }, setAttribute(n, v) { this.attrs.set(n, v); }, getAttribute(n) { return this.attrs.get(n) ?? null; }, hasAttribute(n) { return this.attrs.has(n); },
    closest: () => null, matches: sel => tag === "BUTTON" && /button/.test(sel), contains(other) { return other === this || this.children.some(child => child.contains?.(other) || child === other); },
    querySelector(sel) { return sel === "canvas, svg" ? this.children.find(child => child.tagName === "CANVAS" || child.tagName === "SVG") ?? null : null; } });
  const canvas = node("CANVAS", { top: 80, left: 600, right: 1000, width: 400, height: 200 });
  const status = node("DIV", { top: 120, left: 1700, right: 1900, width: 200, height: 20 }, { textContent: "Patching files", scrollWidth: 260, clientWidth: 200, fill: "rgba(0, 0, 0, 0)", over: "ellipsis" });
  const edge = node("DIV", { top: 100, left: 1800, right: 2000, width: 200, height: 60 }, { textContent: "Download", fill: "rgba(0, 0, 0, 0)" });
  const hero = node("DIV", { top: 40, left: 0, right: 1920, width: 1920, height: 320 }, { textContent: "x", fill: "rgba(0, 0, 0, 0)" });
  hero.children.push(canvas, status, edge);
  const pill = node("DIV", { top: 600, left: 300, right: 450, width: 150, height: 22 }, { textContent: "UPDATE ON LAUNCH", fill: "rgb(26, 159, 255)" });
  const button = node("BUTTON", { top: 900, left: 1600, right: 1800, width: 200, height: 40 }, { textContent: "Clear All", fill: "rgb(26, 159, 255)" });
  const root = { children: [hero, pill, button] };
  const view = { innerWidth: 1920, innerHeight: 1080, getComputedStyle: element => ({ backgroundColor: element.fill ?? "rgba(0, 0, 0, 0)", textOverflow: element.over ?? "clip" }) };
  assert.ok(dl.markDownloadsParts(root, view) >= 4);
  assert.equal(hero.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), "hero");
  assert.equal(canvas.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), "graph");
  assert.equal(status.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), "status");
  assert.equal(edge.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), "edge");
  assert.equal(pill.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), "pill");
  assert.equal(button.getAttribute(dl.DOWNLOADS_PART_ATTRIBUTE), null, "a button is the primary form, never a pill");
  // Anything Steam draws on the route (art, the graph) keeps Core's empty screen away.
  const doc = has => ({ documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} }, querySelectorAll: () => [],
    querySelector: sel => sel === "[data-react-nav-root]" ? { querySelector: inner => (has && inner === dl.DOWNLOADS_ROUTE_CONTENT ? {} : null) } : null });
  assert.equal(dl.downloadsRouteHasContent(doc(true)), true);
  assert.equal(dl.syncDownloadsRouteEmpty(doc(true), true, {}, { idle: "Nothing downloading" }), "none");
  assert.match(dl.DOWNLOADS_ROUTE_CONTENT, /canvas:not\(\[data-core-ui-stars\]\)/, "the Starfield's own canvas is not Steam's content");
});

test("X17: the route's stylesheet: blue variables crimson, primary buttons, the graph, the banner, pills, the top bar's indicator gone", () => {
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H", HeaderDownloadContainer: "_HD" } }, {}).css, "downloads-route-3420");
  assert.match(css, /^\/\* downloads-route-3420 \*\/html\[data-core-ui\] \[data-react-nav-root\]:is\(html\[data-core-page="downloads"\] \*\)\{--gpSystemLightBlue:#E0314A !important;--gpColor-Blue:#E0314A !important;--gpStoreBlue:#E0314A !important\}/);
  assert.match(css, /:is\(button,\.DialogButton,\[role="button"\]\):not\(\[data-core-ui-chrome\]\):not\(\[data-core-ui-chrome\] \*\)\{background-color:#2A2F36 !important;background-image:none !important;color:#FFFFFF/, "Core's primary rest form");
  assert.match(css, /\[data-core-dl-part="graph"\][^{]*:is\(canvas\)\{filter:hue-rotate\(146deg\) saturate\(0\.85\) !important\}/);
  assert.match(css, /\[data-core-dl-part="hero"\][^{]*\{background-color:rgba\(12, 15, 20, 0\.6\) !important;box-shadow:none !important/, "a flat dark backing, no gradient");
  assert.match(css, /\[data-core-dl-part="pill"\][^{]*\{background-color:#1A1D21 !important/);
  assert.match(css, /\[data-core-dl-part="status"\][^{]*\{overflow:visible !important;text-overflow:clip !important;white-space:normal/);
  assert.match(css, /html\[data-core-ui\] \._H\._H\{display:none !important\}|html\[data-core-ui\] \._HD\._HD\{display:none !important\}/, "Steam's indicator in the top bar");
  assert.ok(styles.buildCoreUiCssSource({ header: { Header: "_H" } }, {}).applied.includes("downloads-route-3420"));
  const checks = loadTs("coreUiChecks.ts", {}, new Map());
  const page = fill => ({ documentElement: { getAttribute: () => "downloads" }, querySelector: () => ({ querySelectorAll: () => [{ closest: () => null, tagName: "DIV", className: "x" }] }),
    defaultView: { getComputedStyle: () => ({ backgroundColor: fill }) } });
  assert.equal(checks.checkDownloadsBlue(page("rgb(26, 159, 255)"))[0].ok, false);
  assert.equal(checks.checkDownloadsBlue(page("rgb(35, 40, 46)"))[0].ok, true);
});

// ---- X20: the Steam menu's Downloads pill ----

test("X20: a live crimson percentage pill on the Steam menu's Downloads row, gone when idle or complete", () => {
  const ring = loadTs("coreAvatarRing.ts", {}, new Map());
  assert.equal(ring.downloadLabel(42.7), '"42%"');
  assert.equal(ring.downloadLabel(0), '"0%"');
  assert.equal(ring.downloadLabel(100), undefined);
  assert.equal(ring.downloadLabel(undefined), undefined);
  assert.equal(styles.DL_LABEL_VAR, ring.AVATAR_DL_LABEL_VAR);
  assert.equal(styles.MENU_DOWNLOADS_ATTR, ring.MENU_DOWNLOADS_ATTRIBUTE);
  const attrs = new Map(), values = new Map();
  const root = { getAttribute: n => attrs.get(n) ?? null, setAttribute: (n, v) => attrs.set(n, v), hasAttribute: n => attrs.has(n), removeAttribute: n => attrs.delete(n),
    style: { getPropertyValue: k => values.get(k) ?? "", setProperty: (k, v) => values.set(k, v), removeProperty: k => values.delete(k) } };
  let overview;
  const stop = ring.installAvatarRing({ setInterval: () => 1, clearInterval() {}, SteamClient: { Downloads: { RegisterForDownloadOverview: cb => { overview = cb; return { unregister() {} }; } } } },
    () => [{ documentElement: root }], () => false);
  overview({ update_appid: 620, update_bytes_downloaded: 42, update_bytes_to_download: 100 });
  assert.equal(values.get("--core-dl-label"), '"42%"');
  assert.equal(attrs.get("data-core-dl"), "1");
  overview({ update_appid: 0 });
  assert.equal(values.has("--core-dl-label"), false, "idle: no pill");
  stop();
  // The row: Steam's own label for its "downloads" item.
  const row = (text) => { const a = new Map(); return { textContent: text, setAttribute: (n, v) => a.set(n, v), hasAttribute: n => a.has(n), removeAttribute: n => a.delete(n), a }; };
  const rows = [row("Media"), row(" Downloads "), row("Settings")];
  const doc = { querySelectorAll: () => rows };
  assert.equal(ring.markMenuDownloadsRow(doc, "._Item", [{ key: "media", label: "Media" }, { key: "downloads", route: "/library/downloads", label: "Downloads" }]), true);
  assert.deepEqual(rows.map(item => item.a.has("data-core-menu-downloads")), [false, true, false]);
  assert.match(source("coreUi.ts"), /markMenuDownloadsRow\(doc, dom\.menuItem, \(window as any\)\[Symbol\.for\("core\.ui\.steamMenuItems"\)\]\)/);
  const css = part(styles.buildCoreUiCssSource({ header: { Header: "_H" } }, {}).css, "menu-downloads-pill-3420");
  assert.match(css, /\[data-core-menu-downloads\]:is\(html\[data-core-dl\] \*\)::after\{content:var\(--core-dl-label, ""\) !important;margin-left:auto !important;padding:2px 7px !important;border-radius:999px !important;background-color:#E0314A !important;color:#FFFFFF !important;font-size:10px !important;font-weight:800 !important;font-variant-numeric:tabular-nums/);
  assert.match(css, /\[data-core-menu-downloads\]:not\(:is\(html\[style\*="--core-dl-label"\] \*\)\)::after\{display:none !important\}/);
});
