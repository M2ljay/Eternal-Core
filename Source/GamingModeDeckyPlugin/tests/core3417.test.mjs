// Eternal Core 3.4.17: the Core Dashboard retired (QUEUE-3.4.15 G8: Apps a Home tab, Task manager a page of Steam
// Settings > Core, Usage a Quick Access pane, the old route a redirect) and the 3.4.16 tour's findings (U1-U12).
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");

test("G8: the Dashboard is gone; its route only redirects to Steam Settings > Core, taking its place in history", () => {
  for (const file of ["DashboardPage.tsx", "dashboardExit.ts", "dashboardLayers.ts", "dashboardPolling.ts", "coreClock.ts"])
    assert.ok(!existsSync(join(here, "..", "src", file)), `${file} removed`);
  const redirect = source("coreDashboardRedirect.tsx");
  assert.match(redirect, /export const DASHBOARD_ROUTE = "\/playhub-dashboard";/);
  assert.match(redirect, /React\.useEffect\(\(\) => \{ try \{ open\(\{ replace: true \}\); \}/);
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /if \(replace && typeof history\?\.replace === "function"\) history\.replace\(route\); else Navigation\?\.Navigate\?\.\(route\);/);
  const index = source("index.tsx");
  assert.doesNotMatch(index, /DashboardPage|ph-dashboard"|focusDashboardSurface|clearDashboardChrome/);
  assert.match(index, /routerHook\?\.removeRoute\?\.\(DASHBOARD_ROUTE\)/, "the route is removed on unload");
});

test("G8: Apps is a Home tab beside Favorites and Achievements, registered through Home's registry", () => {
  const tabs = loadTs("coreHomeTabs.ts", {}, new Map());
  assert.equal(tabs.APPS_ID, "CoreApps");
  assert.ok(tabs.HOME_TAB_ORDER.achievements < tabs.HOME_TAB_ORDER.apps && tabs.HOME_TAB_ORDER.apps < tabs.HOME_TAB_ORDER.club);
  const stop = tabs.registerHomeTab({ id: tabs.APPS_ID, label: () => "Apps", order: tabs.HOME_TAB_ORDER.apps, component: () => null });
  assert.deepEqual(plain(tabs.tabsForPage("home", tabs.availableHomeTabs()).map(tab => tab.id)), ["CoreApps"], "on Home, not on Consoles");
  assert.deepEqual(plain(tabs.tabsForPage("consoles", tabs.availableHomeTabs())), []);
  stop();
  assert.match(source("coreHome.tsx"), /registerHomeTab\(\{ id: APPS_ID, label: \(locale: string\) => hubCopy\(locale\)\.apps, order: HOME_TAB_ORDER\.apps, component: AppsHomeTab \}\)/);
  const apps = source("coreApps.tsx");
  // 3.4.26 (AN1, AO 3): Add app moved from first to last.
  assert.ok(apps.indexOf('<AppTile id="add"') > apps.lastIndexOf("{shortcuts.map(shortcut =>"), "Add app is the last tile");
  assert.match(apps, /onSecondaryButton=\{onMove/, "X moves an app");
  assert.match(apps, /onOptionsButton=\{!moving && onOptions/, "Menu opens its options");
  assert.match(apps, /strMiddleButtonText=\{copy\.remove\}/, "Remove from the options");
  assert.match(apps, /onCancelButton=\{closeLibrary\}/, "B leaves the app list");
  assert.match(source("CoreUiTourPanel.tsx"), /tab\.id === APPS_ID \? "apps"/, "the tour's key: home-apps");
});

test("G8: moving an app follows the tiles as they are drawn (the D-pad's neighbour)", () => {
  const apps = loadTs("coreApps.tsx", { "./decky": { DFL: { GamepadButton: {} }, SP_REACT: {} }, "./api": {}, "react-icons/fi": {} }, new Map());
  const box = (id, x, y) => ({ id, x, y, width: 150, height: 156 });
  const grid = [box("a", 100, 100), box("b", 270, 100), box("c", 440, 100), box("d", 100, 270), box("e", 270, 270)];
  assert.equal(apps.neighbourTile(grid, "b", "right"), "c");
  assert.equal(apps.neighbourTile(grid, "b", "left"), "a");
  assert.equal(apps.neighbourTile(grid, "b", "down"), "e");
  assert.equal(apps.neighbourTile(grid, "e", "up"), "b");
  assert.equal(apps.neighbourTile(grid, "c", "right"), undefined, "the row's end");
  assert.equal(apps.neighbourTile(grid, "zz", "right"), undefined);
});

test("G8: Task manager is a page of Steam Settings > Core with every function; the shortcut opens it", () => {
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  // 3.4.20 (X18): Task manager lives in Health; a link to it opens Health.
  assert.ok(!model.CORE_GROUP.includes("task-manager") && model.corePageFor("task-manager") === "health");
  assert.match(source("CoreSettings3420.tsx"), /<CoreTaskManager locale=\{locale\} \/>/);
  assert.equal(model.GROUP_ICONS["task-manager"], "windows");
  const hub = loadTs("dashboardSections.ts", {}, new Map());
  const links = [];
  hub.registerSettingsLink(page => links.push(page));
  hub.openDashboardAt("switcher");
  assert.deepEqual(links, ["task-manager"]);
  const page = source("CoreTaskManager.tsx");
  for (const piece of ["onActivate={() => switchToWindow(entry)}", "onSecondaryButton={onClose}", "data-core-task-filter=", "data-core-task-restart=", "data-core-task-end=\"force\""] /* 3.4.23 (AC6): filter pills and the inline confirm replaced the background button and the dialog */) assert.ok(page.includes(piece), piece);
  // Design rules: no box, caps headings; a wide row the left bar, a compact button the line underneath, art its mark.
  assert.match(page, /\.core-tasks h3\{[^}]*font-size:12px;font-weight:600;letter-spacing:\.14em;text-transform:uppercase;color:\$\{CORE\.hint\}/);
  assert.match(page, /\.DialogButton\.core-task-row:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("row", \{ important: true \}\)\}\}/);
  assert.match(page, /\.DialogButton\.core-tasks-button:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/);
  assert.match(page, /background:\$\{CORE\.gunmetal\}!important;background-image:none!important/, "buttons gunmetal at rest");
  assert.doesNotMatch(page, /background:\$\{CORE\.gunmetal\}[^!]*;padding:20px/, "no gunmetal container");
  // The agent names what its shortcut opens; the plugin opens Task manager for it.
  const agent = readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "AgentHost.cs"), "utf8");
  assert.match(agent, /openTarget = open \? DashboardShortcutService\.OpenTarget : null,/);
  assert.match(readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "DashboardShortcutService.cs"), "utf8"), /public const string OpenTarget = "task-manager";/);
  assert.match(source("index.tsx"), /if \(!openSettingsLink\("task-manager"\)\)/);
});

test("G8: Usage is a Quick Access > Core row that opens a live pane (CPU, GPU, memory, disks, network)", () => {
  const usage = loadTs("CoreUsage.tsx", { "./decky": { DFL: {}, SP_REACT: {} }, "./api": {}, "react-icons/tb": {} }, new Map());
  const words = { cpu: "CPU", gpu: "GPU", memory: "Memory", disk: "Disk", network: "Network" };
  const report = { cpuPercent: 93, gpuAvailable: true, gpuPercent: 40, memoryPercent: 50, memoryUsedMb: 8192, memoryTotalMb: 16384, networkBytesPerSecond: 2048,
    disks: [{ name: "C:", kind: "ssd", bytesPerSecond: 1048576 }] };
  const lines = plain(usage.usageLines(report, {}, {}, words));
  assert.deepEqual(lines.map(line => line.key), ["cpu", "gpu", "memory", "disk:C:", "network"]);
  assert.equal(lines[0].high, true, "93% tints the value");
  assert.equal(lines[2].detail, "8.0 / 16.0 GB");
  assert.equal(lines[3].value, "1.0 MB/s"); assert.equal(lines[3].detail, "SSD");
  assert.equal(plain(usage.usageLines(null, {}, {}, words))[1].value, "--", "no GPU reading");
  const center = source("ControlCenter.tsx");
  assert.match(center, /row\("usage", <TbChartLine \/>, hubCopy\(locale\)\.usage, \(\) => setPane\("usage"\), usageValue\)/, "3.4.20 (X23): with its live value");
  assert.match(center, /if \(pane === "usage"\) return <UsagePane /);
  const pane = source("CoreUsage.tsx");
  assert.match(pane, /data-core-quick-panel="usage"/);
  assert.doesNotMatch(pane.slice(pane.indexOf('<div className="core-usage"')), /<Focusable|DialogButton/, "nothing below Back takes focus: no empty scroller");
  const quick = loadTs("coreQuickPanel.ts", {}, new Map());
  quick.requestQuickPane("usage");
  assert.equal(quick.takeQuickPane(), "usage"); assert.equal(quick.takeQuickPane(), undefined, "taken once");
});

test("U10: Quick Access > Core fits one 1080p screen, measured at Big Picture's 1348 x 758 layout", () => {
  const quick = loadTs("coreQuickPanel.ts", {}, new Map());
  assert.deepEqual(plain(quick.BIG_PICTURE_TV), { width: 1348, height: 758 });
  const all = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  assert.ok(!all.includes("updates") && !all.includes("jarvis"), "the update notice and Talk to Jarvis are header buttons");
  assert.ok(quick.fitsOnScreen(all, 1080, quick.TV_SCALE), `${quick.quickPanelHeight(all)} <= ${quick.quickAccessContentHeight(1080, quick.TV_SCALE)}`);
  // The 3.4.16 panel (four 72 px toggle rows, update and Jarvis rows) did not fit: the model now says so too.
  const old = 44 + 44 + 140 + 4 * 72 + 44 + 44 + 64 + 44 + 44 + 44 + 9 * 2 + quick.PANEL_CHROME.padding;
  assert.ok(old > quick.quickAccessContentHeight(1080, quick.TV_SCALE), "3.4.16's panel overflowed");
  const center = source("ControlCenter.tsx");
  // 3.4.18 (V19): the 2 x 2 grid became one row of icon tiles (core3418.test.mjs).
  assert.match(center, /className="ph-quick-card ph-quick-tiles" flow-children="row"/);
  assert.match(center, /data-core-quick-icon="jarvis"/); assert.match(center, /data-core-quick-icon="updates"/);
});

test("U1: the stars probe finds the star canvases elementsFromPoint leaves out; Settings' inner layers are clear", () => {
  // A host's own black over its canvas (the canvas paints at z-index -1 inside it) passes; a black layer above fails.
  assert.equal(checks.starsAt([{ tag: "div", star: false, fill: "0,0,0", alpha: 1, holdsStars: true }]).ok, true);
  assert.equal(checks.starsAt([{ tag: "div", star: false, fill: "0,0,0", alpha: 1, holdsStars: false, where: "div.x" }]).ok, false);
  const canvas = { tagName: "CANVAS", hasAttribute: () => true, getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) };
  const view = { getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }) };
  const doc = { querySelectorAll: () => [canvas] };
  assert.equal(checks.starCanvasesAt(doc, view, 50, 50).length, 1);
  assert.equal(checks.starCanvasesAt(doc, view, 150, 50).length, 0, "not over the point");
  assert.equal(checks.starCanvasesAt(doc, { getComputedStyle: () => ({ display: "none" }) }, 50, 50).length, 0, "not drawn");
  const css = part(styles.buildCoreUiCss({ footer: { BasicFooter: "_F", Opaque: "_O" } }, {}).css, "settings-route");
  assert.match(css, /\.DialogContent_InnerWidth[^{]*\{background-color:transparent/, "no black layer between the stars and the page");
  assert.doesNotMatch(css, /\.DialogContent_InnerWidth[^{]*\{background-color:#000000/);
});

test("U2, U3, U7, U12: Settings > Core: one Updates & plugins page, Startup & streaming, no boxes, Controller by its row, room for the footer", () => {
  const model = loadTs("coreSettingsMergeModel.ts", {}, new Map());
  // 3.4.20 (X1): Plugins is its own page again; Startup & streaming's links open Streaming.
  assert.ok(model.CORE_GROUP.includes("plugins") && !model.CORE_GROUP.includes("system"));
  assert.equal(model.corePageFor("plugins"), "plugins"); assert.equal(model.corePageFor("health"), "health"); assert.equal(model.corePageFor("system"), "streaming");
  const hub = loadTs("dashboardSections.ts", {}, new Map());
  assert.equal(hub.hubCopy("en").systemPage, "Startup & streaming");
  for (const language of hub.hubLanguages) assert.notEqual(hub.hubCopy(language).systemPage, hub.hubCopy(language).system, language);
  assert.match(source("coreSettingsMerge.tsx"), /id === "system" \? words\.systemPage/);
  // U3: no gunmetal boxes on Updates & plugins.
  assert.match(source("CoreUpdatesPanel.tsx"), /\.core-updates-card\{background:transparent;background-image:none;border:0;/);
  assert.match(source("WindowsUpdatesSection.tsx"), /\.core-wu-card\{background:transparent!important;/);
  assert.match(source("CorePluginsSection.tsx"), /\.ph-plugins-card\{background:transparent;border:0;/);
  // U7: a Steam page with only a parameterised route is opened by its sidebar row.
  const status = { active: true, route: "/settings/core-voice", pages: [{ title: "controller", route: "/settings/controller/:type/:controllerIndex", keys: [], merged: "controller" },
    { title: "audio", route: "/settings/audio", keys: [], merged: "sound" }] };
  assert.equal(model.sidebarTitleFor(status, "controller"), "controller");
  assert.equal(model.sidebarTitleFor(status, "sound"), undefined, "a concrete route needs no row");
  assert.equal(model.sidebarTitleFor(status, "voice"), undefined);
  // U12: room for the footer on every Core page, and a probe.
  assert.match(source("coreSettingsMerge.tsx"), /\.core-settings-merged\{padding-bottom:\$\{SETTINGS_FOOTER_CLEAR_PX\}px;scroll-padding-bottom:/);
  assert.equal(checks.clearsFooter(1000, 0, 980), false, "the last row under the footer");
  assert.equal(checks.clearsFooter(1000, 40, 980), true, "it scrolls clear");
  assert.equal(checks.clearsFooter(900, 0, 980), true);
});

test("U4, U8: one marker per tab row: the plate follows Steam's gamepad focus only; the probe reads the title's plate", () => {
  const sheet = styles.buildCoreUiCss({ library: { GamepadLibrary: "_GL" }, tabbedpage: { Tab: "_T", TabTitle: "_Ti", Selected: "_S", TabRow: "_TR" } }, {}).css;
  assert.doesNotMatch(sheet, /_T:is\(\.gpfocus,:focus-visible\) _Ti/, "no stale :focus-visible plate");
  const view = { getComputedStyle: (element) => ({ backgroundColor: element.plate ? "rgb(75, 84, 93)" : "rgba(0, 0, 0, 0)" }) };
  const title = { plate: true };
  const tab = { plate: false, querySelectorAll: () => [title] };
  assert.equal(checks.tabHasPlate(tab, view), false, "3.4.16's probe: the tab alone");
  assert.equal(checks.tabHasPlate(tab, view, "._Ti"), true, "3.4.17: its title's plate counts");
  const follow = loadTs("coreTabFollow.ts", { "./decky": {} }, new Map());
  let active = "all";
  const model = { tabs: [{ id: "all", title: "All Games" }, { id: "installed", title: "Installed" }], active: () => active, show: id => { active = id; } };
  assert.equal(follow.tabToOpen(model, 9, 9, "INSTALLED 42"), "installed", "a count after the title");
  // 3.4.21 (Y0e): read at the gamepad button's release (no document-wide class observer any more).
  assert.match(source("coreTabFollow.ts"), /doc\.addEventListener\("vgp_onbuttonup", released, true\)/, "a tab that takes .gpfocus without a DOM focus counts");
});

test("U5, U9: Install is flat: gunmetal at rest, crimson only focused, on Steam's page and The Collector's", () => {
  const css = part(styles.buildCoreUiCss({ appdetails: { PlaySection: "_PS", ActionRow: "_AR", ActionButtonAndStatusPanel: "_AP", AppButtons: "_AB" },
    actionbutton: { PlayButton: "_PB", PlayButtonContainer: "_PBC" }, playsection: { StatusAndStats: "_SS", GameStatsSection: "_GS", PlayBarDetailLabel: "_PL", PlayBarLabel: "_PBL" } }, {}).css, "game-actions");
  assert.match(css, /\.romm-native-install/);
  assert.match(css, /_PBC\._PBC > \.DialogButton/);
  assert.match(css, /-webkit-mask-image:none !important;mask-image:none !important;filter:none !important/);
  assert.match(css, /_PBC\._PBC::before,[^{]*\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;opacity:0 !important\}/);
});

test("U6: a fork published minutes ago is seen: a 15-minute check, and the Updates page asks again when it opens", () => {
  const shared = readFileSync(join(here, "..", "..", "Shared", "PluginForkUpdates.cs"), "utf8");
  assert.match(shared, /public static readonly TimeSpan CheckInterval = TimeSpan\.FromMinutes\(15\);/);
  assert.match(source("CoreUpdatesPanel.tsx"), /void readForks\(false\)\.then\(\(\) => \{ if \(alive\) void readForks\(true\); \}\);/);
});

test("U11: Quick Access's Plugins tab is told by its key or its id; why it stayed is recorded", () => {
  const pref = loadTs("deckyNativeTabPreference.ts", {}, new Map());
  const core = { id: 0x50484B, key: "shortcuts-bridge-7" };
  const tabs = [{ id: 0 }, { id: 999 }, core];
  assert.deepEqual(plain(pref.filterNativeDeckyTabs(tabs)), plain([{ id: 0 }, core]), "Core's tab found by its id under the bridge's key");
  assert.equal(pref.deckyTabFilterState(), "removed");
  assert.deepEqual(plain(pref.filterNativeDeckyTabs([{ id: 0 }, { key: "999" }])), [{ id: 0 }, { key: "999" }], "fail open without Core's tab");
  assert.match(pref.deckyTabFilterState(), /^kept: no Core tab/);
  assert.match(source("index.tsx"), /deckyTab: \{ filter: deckyTabFilterState\(\), projectionDisabled: isDeckyTabProjectionDisabled\(\) \}/);
});

test("the tour: Apps on Home, Task manager in Settings, Usage in Quick Access, the old route's redirect", () => {
  const tour = loadTs("coreUiTour.ts", {}, new Map());
  assert.ok(tour.FALLBACK_PAGES.home.includes("home-apps"));
  // 3.4.20 (X1): the retired routes are gone; Power, Streaming, Plugins and Health are captured.
  assert.ok(!tour.CORE_SETTINGS_TOUR.includes("task-manager") && ["power", "streaming", "plugins", "health"].every(id => tour.CORE_SETTINGS_TOUR.includes(id)));
  assert.ok(tour.FALLBACK_PAGES.qam.includes(tour.QAM_USAGE_KEY));
  assert.deepEqual([...tour.FALLBACK_PAGES.dashboard], [tour.DASHBOARD_REDIRECT_KEY]);
  assert.equal(tour.DASHBOARD_OLD_ROUTE, "/playhub-dashboard");
});

test("3.4.17: the version and the release notes", () => {
  const release = readFileSync(join(here, "..", "..", "Shared", "EternalRelease.cs"), "utf8");
  // 3.4.18 moved the version on (core3418.test.mjs); the line keeps its form.
  assert.match(release, /internal const string Version = "3\.(?:4\.\d+|[5-9]\.\d+)";\r?\n/);
  const notes = readFileSync(join(here, "..", "..", "..", "docs", "eternal", "releases", "3.4.17.md"), "utf8");
  assert.match(notes, /^# Core 3\.4\.17/m);
  assert.match(notes, /Read all/, "the What's new fix");
  assert.doesNotMatch(notes, /Playhub|Decky/, "no plumbing in the notes");
});
