// Eternal Core 3.4.23 (QUEUE-3.4.15 AC3, AC4, AC6, AB4, AB7, AA1-AA3; agent m4/3423-pages): Resume and the X stop button,
// Walkthrough and Guides in Community's place, the ROM tab row back under its play bar, Settings on frame 0 and in step
// with its sidebar, Health's sub-pages, the power menu's Starfield, and the Consoles screens. Each fix's tour probe too.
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
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const tour = loadTs("coreUiTour.ts", {}, new Map());
const view = loadTs("coreGameView.ts", {}, new Map());
// The sheet repeats a class to raise a rule's weight (.a.a); read here with each class once.
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "").replace(/(\.[\w-]+)\1+/g, "$1");
// Class names as the 3.4.22 tour snapshots name them (20-game-steam.json, 36-settings.json).
const maps = {
  header: { Header: "_H" }, contextmenu: { contextMenuContents: "oZw50c4oJ6-r0HP8UWv25", contextMenuItem: "_CI", Focused: "_F" },
  appdetails: { AppDetailsContainer: "_2-ns_GqXzymHk0jsXBBWJ1", ActionRow: "_2Gj21aHb49txPLFed_iV9M", ActionButtonAndStatusPanel: "_1fHBRg7vFnKszK6EiOdIEY", PlaySection: "_3scbHORkYB7utTUGfkMCC_" },
  actionbutton: { PlayButtonContainer: "QsZdWtHTlIK9KIKbscNTt", PlayButton: "_3ydigb6zZAjJ0JCDgHwSYA" },
  settings: { PagedSettingsDialog: "_33vqr13-jdnjTkKKTh414f", PagedSettingsDialog_PageListColumn: "_1d6VIquCc410kNE7rDAje6", PagedSettingsDialog_PageListItem: "_2mL2HfT5AkDXRi1YBnRWKa", Active: "_1ELdDY5kb5jxjXe-FpWBo5", PagedSettingDialog_ContentColumn: "_CC" },
  gamepaddialog: { Field: "_GF", Toggle: "_TG", ToggleRail: "_2bl0iQ9xigbq4Zd1NI6NZl", ToggleSwitch: "_TGS", On: "_ON" },
};
const sheet = styles.buildCoreUiCssSource(maps, {}).css;

// ---- AC4 / AB4: the ROM tab row ----

test("AC4/AB4: the ROM row is back in the page under its play bar, with no black band; Steam's gap is the probe's", () => {
  const row = part(sheet, "rom-tab-row-3423");
  assert.match(row, /\.romm-game-view \.romm-tab-bar\{position:relative !important;top:auto !important;border-top:0 !important;margin-top:0 !important;box-shadow:none !important;background-color:transparent !important;background-image:none !important/);
  assert.equal(part(sheet, "rom-tab-row-parity-3422"), "", "Z8's sticky band is gone");
  assert.equal(styles.STEAM_TAB_ROW_GAP_PX, 8);
  assert.equal(checks.ROM_TAB_ROW_GAP.gapPx, styles.STEAM_TAB_ROW_GAP_PX);
  // Tour 3.4.22 27: sticky at 74 px, black fill, a 74 px black shadow, 82 px under the play section (172 -> 254).
  const bad = plain(checks.romTabRowVerdict({ gap: 82, position: "sticky", fill: "rgb(0, 0, 0)", shadow: "rgb(0, 0, 0) 0px -74px 0px 0px" }));
  assert.equal(bad[0].ok, false);
  assert.match(bad[0].why, /sticky/);
  assert.match(plain(checks.romTabRowVerdict({ gap: 8, position: "relative", fill: "rgb(0, 0, 0)", shadow: "none" }))[0].why, /black band over the stars/);
  assert.match(plain(checks.romTabRowVerdict({ gap: 8, position: "relative", fill: "rgba(0, 0, 0, 0)", shadow: "rgb(0, 0, 0) 0px -40px 0px 0px" }))[0].why, /black band above/);
  assert.match(plain(checks.romTabRowVerdict({ gap: 82, position: "relative", fill: "rgba(0, 0, 0, 0)", shadow: "none" }))[0].why, /82 px under its play bar/);
  // Tour 3.4.21 26: play section bottom 758, row 766.
  assert.deepEqual(plain(checks.romTabRowVerdict({ gap: 8, position: "relative", fill: "rgba(0, 0, 0, 0)", shadow: "none" })), [{ id: "romTabRow", ok: true }]);
});

test("AC4: the parity step compares the row under the play bar (+-8 px), not its place on screen", () => {
  assert.equal(tour.TAB_ROW_PARITY_SLACK_PX, 8);
  const play = { left: 38, top: 659, width: 126, height: 42 };
  // Tour 3.4.22: Steam's TabHeaderRowWrapper 8 px under its play section on both screens (764 - 756, 74 - 66); the ROM's 82.
  const failed = tour.gameParity([{ rom: false, topBar: true, tabRowTop: 74, rowBelowPlay: 8, play }], [{ rom: true, topBar: true, tabRowTop: 253.9, rowBelowPlay: 82, play }]);
  assert.equal(failed.ok, false);
  assert.match(failed.failures[0], /tab row 8 px under the play bar on Steam, 82 px on the ROM page/);
  // Back under the play bar: 180 on screen (the ROM page keeps its play bar), 8 under it: equal.
  assert.equal(tour.gameParity([{ rom: false, topBar: true, tabRowTop: 74, rowBelowPlay: 8, play }], [{ rom: true, topBar: true, tabRowTop: 180, rowBelowPlay: 8, play }]).ok, true);
  // Not measured under the play bar: the place on screen, as before.
  assert.equal(tour.gameParity([{ rom: false, topBar: true, tabRowTop: 74, play }], [{ rom: true, topBar: true, tabRowTop: 180, play }]).ok, false);
  assert.match(source("coreUiSnapshot.ts"), /playSection: resolveTemplate\(maps, "\{appdetails\.PlaySection\}", true\)/);
  assert.match(source("coreUiChecks.ts"), /const sectionSelector = rom \? "\.romm-game-view \.romm-play-section-row" : dom\.playSection;/);
});

// ---- AC3: Resume and the X stop button ----

test("AC3: the X stop button is a 42 px gunmetal square 8 px after Resume, crimson with the white line when focused", () => {
  const css = part(sheet, "game-resume-stop-3423");
  assert.ok(css, "built from the action row's maps");
  assert.match(css, /^\/\* game-resume-stop-3423 \*\/html\[data-core-ui\] \.QsZdWtHTlIK9KIKbscNTt:not\(\.romm-game-view \*\),[^{]*\{display:flex !important;flex-direction:row !important;align-items:center !important;gap:8px !important/);
  assert.match(css, /\.QsZdWtHTlIK9KIKbscNTt:not\(\.romm-game-view \*\) > :is\(\.Focusable,\.DialogButton,button,\[role="button"\]\):not\(:first-child\):not\(\._3ydigb6zZAjJ0JCDgHwSYA\)/);
  assert.match(css, /width:42px !important;min-width:42px !important;max-width:42px !important;height:42px !important/);
  assert.match(css, /background-color:#23282E !important/);
  assert.match(css, /:is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.75px\)/);
  assert.equal(styles.PLAY_STOP_GAP_PX, checks.PLAY_STOP.gapPx);
});

test("AC3 probe (playStop): colours at rest and focused, the X's height and gap", () => {
  const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
  const ok = plain(checks.playStopVerdict({ play: { box: box(38, 659, 126, 42), fill: "rgb(35, 40, 46)", focused: false }, stop: { box: box(172, 659, 42, 42), fill: "rgb(224, 49, 74)", focused: true } }));
  assert.deepEqual(ok, [{ id: "playStop", ok: true }]);
  // Vonn's photo: Resume slate, the X translucent and taller, no gap.
  assert.match(plain(checks.playStopVerdict({ play: { box: box(38, 659, 126, 42), fill: "rgb(75, 90, 115)", focused: false } }))[0].why, /Play is rgb\(75, 90, 115\) at rest, not #23282E/);
  assert.match(plain(checks.playStopVerdict({ play: { box: box(38, 659, 126, 42), fill: "rgb(35, 40, 46)", focused: false }, stop: { box: box(164, 657, 46, 46), fill: "rgb(35, 40, 46)", focused: false } }))[0].why, /46 px tall, Resume 42 px/);
  assert.match(plain(checks.playStopVerdict({ play: { box: box(38, 659, 126, 42), fill: "rgb(35, 40, 46)", focused: false }, stop: { box: box(164, 659, 42, 42), fill: "rgb(35, 40, 46)", focused: false } }))[0].why, /0 px after Resume, not 8 px/);
  assert.match(plain(checks.playStopVerdict({ play: { box: box(38, 659, 126, 42), fill: "rgba(255, 255, 255, 0.12)", focused: false }, stop: undefined }))[0].why, /at rest, not #23282E/);
});

// ---- AC3: Walkthrough and Guides in Community's place ----

test("AC3 (01:21): Community keeps its name and place; its content is Core's Walkthrough & Guides; never wrapped twice", () => {
  const tabs = [{ id: "activity", title: "Activity", content: "a" }, { id: "yourstuff", title: "Your Stuff", content: "y" }, { id: "community", title: "Community", content: "c", extra: 1 }, { id: "gameinfo", title: "Game Info", content: "g" }, { id: "forge-mods", title: "Mods", content: "m" }];
  const next = view.planCommunityContent(tabs, () => "CORE");
  assert.deepEqual(plain(next.map(tab => [tab.id, tab.title, tab.content])), [["activity", "Activity", "a"], ["yourstuff", "Your Stuff", "y"], ["community", "Community", "CORE"], ["gameinfo", "Game Info", "g"], ["forge-mods", "Mods", "m"]]);
  assert.equal(next[2].extra, 1, "Steam's own tab props carried");
  assert.equal(view.planCommunityContent(next, () => "CORE", content => content === "CORE"), undefined, "already Core's");
  assert.equal(view.planCommunityContent([{ id: "a", title: "Aktivität" }, { id: "x", title: "Gemeinschaft", content: 1 }, { id: "y" }], () => 2)[1].content, 2, "found in Steam's language");
  assert.equal(view.planCommunityContent([{ id: "a" }, { id: "b" }, { id: "c" }], () => 2), undefined);
  const page = source("coreGamePage.tsx");
  assert.match(page, /const swapped = shortcut \? undefined : planCommunityContent\(tabs, \(\) => <CoreCommunityGuides key="core-community-guides" appId=\{appId\} \/>, isCoreCommunity\);/);
  assert.doesNotMatch(page, /CoreModsHead|from "\.\/coreGuides"/, "the Mods tab is Forge's; no import cycle with coreGuides.tsx");
  assert.match(page, /data-core-walkthrough-strip=\{strip\.state\}/);
  assert.match(page, /data-core-guide-filter=\{id\} aria-pressed=\{filter === id\}/);
  assert.match(page, /\.core-walkthrough-strip\{[^}]*background:rgba\(224,49,74,\.09\)/, "a subtle crimson tint");
});

test("AC3: the guide rows Core can open, the filters they fill, the Continue / Start strip", () => {
  const rows = plain(view.guideRows("Persona 3 Reload", 2161700));
  assert.deepEqual(rows.map(row => [row.id, row.filter, row.kind]), [["walkthrough", "walkthroughs", "youtube"], ["steam-guides", "walkthroughs", "steam"], ["achievements", "trophies", "youtube"], ["bosses", "trophies", "youtube"], ["steam-checklists", "checklists", "steam"]]);
  assert.equal(rows[0].url, "https://www.youtube.com/results?search_query=Persona%203%20Reload%20walkthrough");
  assert.equal(rows[1].url, "https://steamcommunity.com/app/2161700/guides/");
  assert.equal(rows[4].url, "https://steamcommunity.com/app/2161700/guides/?searchText=checklist");
  assert.deepEqual(plain(view.shownGuideFilters(view.guideRows("X", 0x80000001))), ["all", "walkthroughs", "trophies"], "a shortcut: no Steam guides, no checklists");
  assert.deepEqual(plain(view.guideRows("", 0)), []);
  const now = 1_800_000_000_000;
  assert.deepEqual(plain(view.walkthroughStripState(0, now)), { state: "start" });
  assert.deepEqual(plain(view.walkthroughStripState(now - 3 * 86_400_000 - 5, now)), { state: "continue", days: 3 });
  assert.deepEqual(plain(view.walkthroughStripState(now + 3_600_000, now)), { state: "start" }, "a time in the future is not trusted");
  assert.equal(view.steamGuidesUrl(2656731421), undefined, "a shortcut has no community guides");
});

test("AC3 probe (gameTabs): Community kept; when open it shows Core's pane, its strip and a guide row", () => {
  const titles = ["Activity", "Your Stuff", "Community", "Game Info", "Mods"];
  assert.deepEqual(plain(checks.gameTabsVerdict({ titles, communityOpen: false, pane: false, strip: false, rows: 0 })), [{ id: "gameTabs", ok: true }]);
  assert.match(plain(checks.gameTabsVerdict({ titles, communityOpen: true, pane: false, strip: false, rows: 0 }))[0].why, /Community shows Steam's hub/);
  assert.match(plain(checks.gameTabsVerdict({ titles, communityOpen: true, pane: true, strip: false, rows: 3 }))[0].why, /no Walkthrough strip/);
  assert.match(plain(checks.gameTabsVerdict({ titles, communityOpen: true, pane: true, strip: true, rows: 0 }))[0].why, /lists no guide/);
  assert.deepEqual(plain(checks.gameTabsVerdict({ titles, communityOpen: true, pane: true, strip: true, rows: 5 })), [{ id: "gameTabs", ok: true }]);
  assert.match(plain(checks.gameTabsVerdict({ titles: ["Activity", "Your Stuff", "Walkthrough", "Guides"], communityOpen: false, pane: false, strip: false, rows: 0 }))[0].why, /no Community tab/);
  assert.equal(checks.COMMUNITY_TAB.source, /community|communaut|comunidad|comunit|gemeinschaft|сообществ|спільнот|社区|コミュニティ|커뮤니티|समुदाय/i.source);
  assert.ok(source("coreGameView.ts").includes(`isCommunityTab = (tab: SteamTab) => /${checks.COMMUNITY_TAB.source}/i`), "the same words as the planner");
});

test("AC3 probe (modsTab): Forge's Mods content drawing a box at rest fails (Core's generic rules must not paint slabs)", () => {
  const element = (bg, extra = {}) => ({ matches: () => false, getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 40 }), className: "forge-section", tagName: "DIV", bg, ...extra });
  const box = element("rgb(42, 47, 54)");
  const pane = { ...element("rgba(0, 0, 0, 0)"), querySelectorAll: () => [box] };
  const doc = { querySelectorAll: (sel) => sel === ".forge-mods" ? [pane] : [], defaultView: { getComputedStyle: (node) => ({ backgroundColor: node.bg }) } };
  assert.match(plain(checks.checkModsTab(doc))[0].why, /draws a box at rest \(rgb\(42, 47, 54\)\)/);
  box.bg = "rgba(0, 0, 0, 0)";
  assert.deepEqual(plain(checks.checkModsTab(doc)), [{ id: "modsTab", ok: true }]);
});

// ---- AC6: Settings ----

test("AC6: Settings on frame 0 by the class maps: the focused sidebar row, Steam's buttons and dropdowns, toggles, Steam's blue variables", () => {
  const css = part(sheet, "settings-frame0-3423");
  assert.ok(css);
  assert.doesNotMatch(css, /data-core-route|data-core-pal/, "never waits for a pass or a reader's mark");
  assert.match(css, /\._33vqr13-jdnjTkKKTh414f[^{]*\{--gpSystemLightBlue:#E0314A !important;--gpColor-Blue:#E0314A !important/);
  assert.match(css, /\._2mL2HfT5AkDXRi1YBnRWKa:is\(\.gpfocus,:focus-visible,:focus\),html\[data-core-ui\] \._2mL2HfT5AkDXRi1YBnRWKa:has\(\.gpfocus\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px/);
  assert.match(css, /\._CC \.DialogButton:not\(\[class\*="core-"\]\):not\(\[class\*="ph-"\]\)[^{]*\{background-color:#23282E !important/);
  assert.match(css, /\.DialogButton[^{]*:is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#E0314A !important/);
  assert.match(css, /\.DialogDropDown[^{]*:is\(\.gpfocus,:focus-visible,:focus\)[^{]*\{background-color:#4B545D !important/);
  assert.match(css, /\._2bl0iQ9xigbq4Zd1NI6NZl\._ON,[^{]*\{background-color:#E0314A !important/);
});

test("AC6: the merged list is kept between renders and the page follows the sidebar's focus by the row's own focus handler", () => {
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /const merged = listHit && listHit\.language === language \? listHit\.merged : mergeSettingsPages<SettingsEntry>\(steamPages, \{/);
  assert.match(merge, /corePage: \(id, route\) => cachedCorePage\(id, route, language\)/);
  assert.match(merge, /const handler = props\?\.onGamepadFocus \?\? props\?\.onFocus;/);
  assert.doesNotMatch(merge.slice(merge.indexOf("function rowFocusHandler")), /onActivate|\.click\(/, "never activates or clicks (that would move the focus into the page)");
  assert.match(merge, /observer\.observe\(list, \{ subtree: true, attributes: true, attributeFilter: \["class"\] \}\);/);
  assert.match(merge, /export const SIDEBAR_FOLLOW_SETTLE_MS = 260;/);
});

test("AC6: Health is four sub-pages on one segmented row; the probe needs all four", () => {
  const health = source("CoreSettings3420.tsx");
  assert.match(health, /export const HEALTH_SUB_PAGES: HealthSubPage\[\] = \["status", "tasks", "tools", "advanced"\];/);
  assert.deepEqual([...checks.HEALTH_TABS], ["status", "tasks", "tools", "advanced"]);
  assert.match(health, /data-core-health-tab=\{tab\.id\} aria-pressed=\{page === tab\.id\}/);
  assert.match(health, /\{page === "tasks" \? <><div className="core-group-head" data-core-health-tasks="">\{words\.taskManagerNow\}<\/div><CoreTaskManager locale=\{locale\} \/><\/> : null\}/);
  assert.match(health, /state: core3423Copy\(locale\)\.allHealthy, kind: "ok"/, "the header pill: All systems healthy");
  assert.match(health, /<HealthStrip cells=\{healthStrip\(/);
  assert.match(health, /\{sub\.quickCheck\}/);
  for (const piece of ["core_repair_restart_plugins", "replayPlayhubOnboarding", "<UiTourRow", "<CoreCheckRow", 'settings("system-advanced")', "data-core-health-status"]) assert.ok(health.includes(piece), `${piece} kept`);
  assert.match(health, /\.core-segmented\.core-health-tabs\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  assert.match(plain(checks.healthTabsVerdict(undefined))[0].why, /no sub-pages/);
  assert.match(plain(checks.healthTabsVerdict(["status", "tasks"]))[0].why, /no tools, advanced sub-page/);
  assert.deepEqual(plain(checks.healthTabsVerdict(["status", "tasks", "tools", "advanced"])), [{ id: "healthTabs", ok: true }]);
  assert.match(plain(checks.healthPagesVerdict({ open: "status" }))[0].why, /strip has no core, display, storage, thermals column/);
  assert.match(plain(checks.healthPagesVerdict({ open: "status", cells: ["core", "display", "storage", "thermals"] }))[0].why, /no Run quick check/);
  assert.deepEqual(plain(checks.healthPagesVerdict({ open: "status", cells: ["core", "display", "storage", "thermals"], check: true })), []);
  assert.match(plain(checks.healthPagesVerdict({ open: "tasks", filters: ["all"] }))[0].why, /no games, background filter/);
  const locale = loadTs("core3423Locale.ts", {}, new Map());
  assert.equal(locale.CORE_3423_LANGUAGES.length, 12);
  for (const language of locale.CORE_3423_LANGUAGES) for (const [key, value] of Object.entries(locale.core3423Copy(language))) assert.ok(String(value).trim(), `${language} ${key}`);
  assert.equal(locale.core3423Copy("de").healthTasks, "Task-Manager");
});

test("AC6: Health > Status's strip (Core services, Display output, Game storage, Thermals) from what Health already reads", () => {
  const strip = loadTs("coreHealthStrip.ts", {}, new Map());
  const words = { ok: "OK", attention: "Needs attention", unknown: "Unknown" };
  const cells = plain(strip.healthStrip([{ id: "decky-plugins", level: "ok", title: "Plugins", value: "" }, { id: "tv", level: "attention", title: "TV", value: "Not paired" }, { id: "pc-disk", level: "ok", title: "PC disk space", value: "" }], { cpu: 57, gpu: 61 }, words));
  assert.deepEqual(cells.map(cell => [cell.id, cell.state, cell.detail]), [["core", "ok", "OK"], ["display", "attention", "TV"], ["storage", "ok", "OK"], ["thermals", "ok", "CPU 57°C · GPU 61°C"]]);
  const down = plain(strip.healthStrip(undefined, {}, words, true));
  assert.deepEqual(down.map(cell => cell.state), ["attention", "unknown", "unknown", "unknown"], "the agent not answering; no temperature read");
  assert.equal(plain(strip.healthStrip([], { gpu: 93 }, words))[3].state, "attention", "a hot GPU");
  for (const piece of ["data-core-health-strip", "data-core-health-cell={cell.id} data-core-state={cell.state}"]) assert.ok(source("CoreSettings3420.tsx").includes(piece), piece);
});

test("AC6: Task manager's filter pills (All, Games & emulators, Background) and the inline End task confirm", () => {
  const tasks = loadTs("CoreTaskManager.tsx", { "./decky": { DFL: {}, SP_REACT: { useCallback: () => {}, useEffect: () => {}, useMemo: () => {}, useRef: () => ({}), useState: () => [] } }, "react-icons/fi": {}, "react-icons/si": {}, "./coreMarks": {}, "./api": {}, "./dashboardTasks": {}, "./core345Locale": {}, "./coreTasksLocale": {}, "./windowCloseCopy": {},
    "./corePalette": { CORE: {}, CORE_RADII: {}, coreAlpha: () => "", coreFocus: () => "", coreFocusMark: () => "" } }, new Map());
  const split = { apps: [{ process: { id: 1, name: "game.exe" }, title: "Game" }], background: [{ id: 2, name: "helper" }] };
  assert.deepEqual(plain(tasks.taskRows(split, "games")).map(row => row.title), ["Game"]);
  assert.deepEqual(plain(tasks.taskRows(split, "background")).map(row => [row.title, row.background]), [["helper", true]]);
  assert.deepEqual(plain(tasks.taskRows(split, "all")).map(row => row.title), ["Game", "helper"]);
  assert.deepEqual([...tasks.TASK_FILTERS], ["all", "games", "background"]);
  const page = source("CoreTaskManager.tsx");
  assert.match(page, /<DialogButton data-core-task-end="close" onClick=\{\(\) => endTask\(process, false\)\}>\{more\.endTask\}<\/DialogButton>/);
  assert.match(page, /<DialogButton data-core-task-end="force" onClick=\{\(\) => endTask\(process, true\)\}>\{more\.forceClose\}<\/DialogButton>/);
  assert.match(page, /onSecondaryButton=\{\(\) => setEnding\(process\.id\)\}/);
  assert.doesNotMatch(page, /processOptions/, "no dialog for End task");
});

test("AC6 probe (steamBlue): #1A9FFF within tolerance in a fill, a gradient or a drawn edge; the sweep is exported", () => {
  assert.equal(checks.isSteamBlue("rgb(26, 159, 255)"), true);
  assert.equal(checks.isSteamBlue("rgb(50, 140, 240)"), true, "within the tolerance");
  assert.equal(checks.isSteamBlue("rgba(26, 159, 255, 0.1)"), false, "nearly clear");
  assert.equal(checks.isSteamBlue("rgb(75, 84, 93)"), false);
  assert.equal(checks.isSteamBlue("rgb(224, 49, 74)"), false);
  assert.equal(checks.steamBlueIn({ backgroundColor: "rgb(26, 159, 255)" }), "fill");
  assert.equal(checks.steamBlueIn({ backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "linear-gradient(rgb(26, 159, 255), rgb(0, 0, 0))" }), "gradient");
  assert.equal(checks.steamBlueIn({ backgroundColor: "rgba(0, 0, 0, 0)", borderTopWidth: "2px", borderTopColor: "rgb(26, 159, 255)" }), "border");
  assert.equal(checks.steamBlueIn({ backgroundColor: "rgba(0, 0, 0, 0)", borderTopWidth: "0px", borderTopColor: "rgb(26, 159, 255)" }), undefined);
  const node = (bg, focused) => ({ bg, classList: { contains: (name) => focused && name === "gpfocus" }, className: "row", tagName: "DIV", textContent: "System", getBoundingClientRect: () => ({ left: 0, top: 0, right: 10, bottom: 10 }) });
  const root = { querySelectorAll: () => [node("rgb(75, 84, 93)", false), node("rgb(26, 159, 255)", true)] };
  const result = plain(checks.steamBlueSweep(root, { getComputedStyle: (element) => ({ backgroundColor: element.bg }) }, { id: "steamBlue" }));
  assert.equal(result[0].ok, false);
  assert.match(result[0].why, /Steam's blue fill on a focused element/);
  assert.match(result[0].where, /"System"/);
});

test("AC6 probe (settingsSync) and the tour's sidebar step: the focused row names the page shown", () => {
  assert.deepEqual(plain(checks.settingsSyncVerdict({ focused: "System", heading: "System" })), [{ id: "settingsSync", ok: true }]);
  assert.deepEqual(plain(checks.settingsSyncVerdict({ focused: "Friends & Chat", heading: "Friends & chat" })), [{ id: "settingsSync", ok: true }]);
  assert.match(plain(checks.settingsSyncVerdict({ focused: "System", heading: "Health" }))[0].why, /focused "System" while the page shows "Health"/);
  // Vonn's video at 0:03: Audio focused, Display shown.
  const off = tour.settingsSyncOutcome([{ phase: "step", focused: "Display", heading: "Display" }, { phase: "step", focused: "Audio", heading: "Display" }]);
  assert.match(off.failure, /1 of 2 steps: "Audio" focused, "Display" shown/);
  assert.match(tour.settingsSyncOutcome([{ phase: "burst", focused: "Cloud", heading: "Notifications" }]).failure, /after the fast scroll/);
  assert.deepEqual(tour.settingsSyncOutcome([{ phase: "burst", focused: "Cloud", heading: "Cloud" }]), { failure: null, warning: null });
  assert.match(tour.settingsSyncOutcome([]).warning, /not measured/);
  assert.deepEqual([...tour.STEAM_SETTINGS_TOUR], ["internet", "display", "customization", "cloud", "gamerecording", "library", "interface", "home", "ingame", "keyboard", "system"]);
  assert.ok(tour.SETTINGS_SYNC.burstIntervalMs <= 100 && tour.SETTINGS_SYNC.burst >= 6, "a fast scroll");
  assert.match(source("CoreUiTourPanel.tsx"), /settingsSidebarSync,\r?\n/);
  assert.match(source("coreUiTour.ts"), /deps\.steam\.navigate\(`\/settings\/\$\{page\}`\)/);
});

// ---- AB7: the power menu ----

test("AB7: the power menu's Starfield is moved back onto the screen's corner on every frame until it holds still there", () => {
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: { createElement: () => null, cloneElement: () => null }, DFL: {} }, "./coreNotes": { coreNote: () => {} } }, new Map());
  // The open animation: the containing block moves for three frames, then settles at 436,182.
  const offsets = [[300, 120], [400, 170], [436, 182]];
  let base = [500, 200];
  const style = { left: "", top: "", setProperty(key, value) { this[key] = value; } };
  const node = { isConnected: true, style, getBoundingClientRect: () => ({ left: base[0] + (parseFloat(style.left) || 0), top: base[1] + (parseFloat(style.top) || 0) }) };
  const frames = [];
  power.followPowerBackdrop(node, run => frames.push(run));
  for (let i = 0; i < 40 && frames.length; i++) { if (i < offsets.length) base = offsets[i]; frames.shift()(); }
  assert.deepEqual([parseFloat(style.left), parseFloat(style.top)], [-436, -182], "on the corner once the animation ended");
  assert.equal(frames.length, 0, "stops once still");
  const css = part(sheet, "power-menu-3423");
  assert.match(css, /:is\(div,body\):has\(\[data-core-power-list\]\)\{transform:none !important;translate:none !important;scale:none !important;filter:none !important;contain:none !important/);
  assert.match(css, /\.core-power-backdrop\{position:fixed !important;left:0 !important;top:0 !important/);
});

test("AB7 probe (powerStars): the Starfield covers the whole screen and holds a canvas", () => {
  const make = (box) => {
    const backdrop = { getBoundingClientRect: () => box, querySelectorAll: () => [{}] };
    const list = { getBoundingClientRect: () => ({ left: 436, top: 182, right: 912, bottom: 576 }) };
    return { defaultView: { innerWidth: 1348, innerHeight: 758 }, querySelectorAll: (sel) => sel === "[data-core-power-list]" ? [list] : sel === "[data-core-power-backdrop]" ? [backdrop] : [] };
  };
  assert.match(plain(checks.checkPowerStars(make({ left: 436, top: 182, right: 1784, bottom: 940 })))[0].why, /covers 436,182 to 1784,940, not the 1348x758 screen/);
  assert.deepEqual(plain(checks.checkPowerStars(make({ left: 0, top: 0, right: 1348, bottom: 758 }))), [{ id: "powerStars", ok: true }]);
});

// ---- AA1-AA3: the Consoles screens ----

test("AA1-AA3: obsidian pick pills, Recents' title and context label, the Club field and the pick's line", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /export const HOME_PICK_PILL = \{ fill: "rgba\(8,10,14,\.82\)", dotPx: 5, insetPx: 8 \} as const;/);
  assert.doesNotMatch(home, /core-tile-tag" style=\{\{ background: (tag|pick)\.tone \}\}/, "no pink or purple strip");
  assert.match(home, /\.core-tile \.core-tile-tag::before\{content:"";width:\$\{HOME_PICK_PILL\.dotPx\}px;height:\$\{HOME_PICK_PILL\.dotPx\}px;border-radius:50%;background:#E0314A/);
  assert.match(home, /<span className="core-recents-context" data-core-recents-context="">\{`\$\{card\.name\} · \$\{recentsLabel\(getLocale\(\)\)\}`\}<\/span>/);
  assert.match(home, /export const HOME_RECENTS_TITLE_COLOR = "#F5F7FA";/);
  const club = source("club/ClubTab.tsx");
  assert.match(club, /export const CLUB_FIELD = \{ rest: "rgba\(35,40,46,\.62\)", gutterPx: 15 \} as const;/);
  assert.match(club, /\.ph-club-name input:focus,\.ph-club-name \.DialogInput:focus,\.ph-club-name \.gpfocus input,\.ph-club-name \.gpfocuswithin input,\.ph-club-name input\.gpfocus,\.ph-club-name-row>:first-child:focus-within input,\.ph-club-name-row>\.gpfocuswithin:first-child input\{\$\{coreFocus\("row", \{ important: true \}\)\}/);
  assert.match(club, /\.ph-club-card:is\(\.gpfocus,\.gpfocuswithin,:focus-visible\) \.ph-club-art::after\{opacity:1!important/);
  assert.deepEqual(plain(checks.pickPillVerdict({ fill: "rgba(8, 10, 14, 0.82)", radius: 999, height: 20 })), { id: "consoles", ok: true });
  assert.match(plain(checks.pickPillVerdict({ fill: "rgb(143, 124, 176)", radius: 0, height: 20 })).why, /not the frosted obsidian pill/);
  assert.match(plain(checks.pickPillVerdict({ fill: "rgba(8, 10, 14, 0.82)", radius: 0, height: 20 })).why, /not a pill/);
});

test("the 3.4.23 probes run on every page the snapshot reads", () => {
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3423\(doc, dom\),/);
  assert.match(source("coreUiSnapshot.ts"), /settingsItem: anyOf\(maps, \["\{settings\.PagedSettingsDialog_PageListItem\}", "\{settings\.PageListItem\}"\]\)/);
});
