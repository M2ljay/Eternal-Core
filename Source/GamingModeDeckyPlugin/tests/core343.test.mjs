import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import path from "node:path";
import ts from "typescript";

// Eternal Core 3.4.3 (docs/eternal/UPDATES.md, docs/eternal/CORE-UI.md "3.4.3"): updates from the TV, the Core Dashboard
// as the one system hub, the Quick panel, Home and Consoles in one shape, the Club's Play only when it can play, and
// the polish pass. Pure modules loaded on their own; wiring checked by its shape.
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  cache.set(file, exports);
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  const require = name => {
    if (!name.startsWith(".")) return {};
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), name));
    for (const ext of [".ts", ".tsx"]) { try { readFileSync(new URL(`../src/${target}${ext}`, import.meta.url)); return load(target + ext); } catch { /* Next. */ } }
    return {};
  };
  vm.runInNewContext(code, { exports, require, Map, Set, WeakMap, Array, Object, JSON, Math, Number, String, RegExp, Date, Promise, Symbol, Error, TypeError,
    Intl, setTimeout, clearTimeout, console: { ...console, info: () => {} }, globalThis: {} });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value ?? null));

// ---- A. Updates from the TV ----

const updates = load("coreUpdates.ts");
const updatesLocale = load("coreUpdatesLocale.ts");
const forks = load("forkUpdates.ts");
const coreState = (extra = {}) => ({ current: "3.4.2", known: true, available: true, version: "3.4.3", notes: "## Fixes\n- **Home** row\n<p>Club &amp; more</p>", size: 92_000_000,
  installable: true, stage: "idle", progress: 0, gameRunning: false, ...extra });
const forkRows = forks.parseForkRows({ forks: [
  { id: "eternal-collector", name: "The Collector", state: "update", installedVersion: "0.33.0", pluginName: "The Collector", folder: "eternal-collector", latestVersion: "0.34.0" },
  { id: "eternal-mix", name: "Awesome Mix", state: "up-to-date", installedVersion: "1.2.0", pluginName: "Awesome Mix", folder: "eternal-mix" },
] });

test("A1. the agent's answer: checked field by field, release notes as plain text, codes never raw text", () => {
  const view = updates.parseCoreUpdate(coreState({ error: "C:\\secret\\path failed", result: { version: "3.4.3", ok: false, error: "boom" } }));
  assert.equal(view.version, "3.4.3");
  assert.equal(view.notes, "Fixes\n• Home row\nClub & more");
  assert.equal(view.error, "unexpected", "an unknown code is 'unexpected'");
  assert.equal(view.result.error, "unexpected");
  assert.equal(updates.parseCoreUpdate({ current: "x" }), undefined);
  assert.equal(updates.parseCoreUpdate(coreState({ version: "3.4.3-beta" })).available, false);
});

test("A2. one combined notice for everything waiting; once per version per product; the words never send anyone to the desktop", () => {
  const items = updates.waitingItems(updates.parseCoreUpdate(coreState()), forkRows);
  assert.deepEqual(plain(items), [{ product: "core", name: "Core", version: "3.4.3" }, { product: "eternal-collector", name: "The Collector", version: "0.34.0" }]);
  assert.equal(updatesLocale.fillCopy(updatesLocale.coreUpdatesCopy("en").notice, { list: updates.itemList(items) }), "Updates available: Core 3.4.3, The Collector 0.34.0");
  const seen = updates.markSeen(items, {});
  assert.deepEqual(plain(updates.unseen(items, seen)), []);
  assert.deepEqual(plain(updates.unseen([{ product: "core", name: "Core", version: "3.4.4" }], seen)).map(item => item.version), ["3.4.4"]);
  assert.deepEqual(plain(updates.unseen([{ product: "core", name: "Core", version: "3.4.2" }], seen)), [], "an older version is never announced again");
  assert.deepEqual(plain(updates.readSeen("{\"core\":\"3.4.3\",\"../x\":\"1.0.0\",\"eternal-mix\":\"nope\"}")), { core: "3.4.3" });
});

function noticeFixture({ core = coreState(), inGame = false, ready = true } = {}) {
  let now = 0, saved = null, next, wake;
  const notes = [], calls = [];
  const state = { inGame, ready };
  const stop = updates.installUpdateNotice({
    core: async () => { calls.push(now); return core; },
    forks: async () => ({ forks: [] }),
    parseForks: forks.parseForkRows,
    inGame: () => state.inGame, ready: () => state.ready,
    read: () => saved, write: value => { saved = value; },
    notify: items => notes.push(items.map(item => `${item.name} ${item.version}`).join(", ")),
    now: () => now, random: () => 0.5,
    schedule: callback => { next = callback; return 1; }, cancel: () => { next = undefined; },
    onWake: listener => { wake = listener; return () => { wake = undefined; }; },
  });
  const settle = () => new Promise(done => setImmediate(done));
  const run = async ms => { const end = now + ms; while (now < end) { now += updates.TICK_MS; next?.(); await settle(); } };
  return { stop, notes, calls, state, run, wake: () => wake?.(), jump: ms => { now += ms; }, setCore: value => { core = value; } };
}

test("A1. checks while Core runs: after start, every few hours (jittered), on wake, back on Home after a game", async () => {
  const f = noticeFixture();
  await f.run(updates.FIRST_CHECK_MS + updates.TICK_MS);
  assert.equal(f.calls.length, 1, "shortly after Big Picture starts");
  assert.deepEqual(f.notes, ["Core 3.4.3"]);
  await f.run(updates.CHECK_INTERVAL_MS + updates.TICK_MS * 2);
  assert.equal(f.calls.length, 2, "again after the interval");
  assert.deepEqual(f.notes, ["Core 3.4.3"], "the same version is never announced twice");
  // Wake: the clock jumps (the PC slept), or Steam says so.
  f.jump(10 * 60 * 1000);
  await f.run(updates.SETTLE_MS + updates.TICK_MS * 2);
  assert.equal(f.calls.length, 3, "a check after the wake");
  f.wake();
  await f.run(updates.SETTLE_MS + updates.TICK_MS * 2);
  assert.equal(f.calls.length, 4, "a check after Steam's resume event");
  // A game ends: back on Home, a check.
  f.state.inGame = true; await f.run(updates.TICK_MS * 2);
  f.state.inGame = false; await f.run(updates.SETTLE_MS + updates.TICK_MS * 2);
  assert.equal(f.calls.length, 5, "a check back on Home after the game");
  assert.ok(updates.nextCheckDelay(0) >= updates.CHECK_INTERVAL_MS - updates.CHECK_JITTER_MS && updates.nextCheckDelay(1) <= updates.CHECK_INTERVAL_MS + updates.CHECK_JITTER_MS);
  assert.notEqual(updates.nextCheckDelay(0), updates.nextCheckDelay(1));
  f.stop();
});

test("A2. never during a game: the notice waits for the game to end", async () => {
  const f = noticeFixture({ inGame: true });
  await f.run(updates.FIRST_CHECK_MS + updates.TICK_MS * 4);
  assert.deepEqual(f.notes, []);
  f.state.inGame = false;
  await f.run(updates.SETTLE_MS + updates.TICK_MS * 2);
  assert.deepEqual(f.notes, ["Core 3.4.3"]);
  f.stop();
});

test("A3. the update screen: plugins first, then Core; status lines worded, failures with Try again", () => {
  const plan = updates.installPlan(updates.parseCoreUpdate(coreState()), forkRows);
  assert.deepEqual(plain(plan.map(step => step.kind === "fork" ? step.row.id : `core ${step.version}`)), ["eternal-collector", "core 3.4.3"]);
  assert.deepEqual(plain(updates.installPlan(updates.parseCoreUpdate(coreState({ installable: false, blocked: "no-digest" })), [])), []);
  const en = updatesLocale.coreUpdatesCopy("en");
  const line = core => { const status = updates.coreStatus(updates.parseCoreUpdate(core)); return status && { text: updatesLocale.fillCopy(en[status.key], status.values), retry: status.retry }; };
  assert.deepEqual(line(coreState({ stage: "downloading", progress: 0.42, installing: "3.4.3" })).text, "Downloading Core 3.4.3… 42%");
  assert.match(line(coreState({ stage: "starting", installing: "3.4.3" })).text, /restarts by itself and comes back to Home/);
  assert.deepEqual(plain(line(coreState({ stage: "failed", error: "sha256" }))), { text: "The download didn't match the release's checksum, so nothing was installed. Try again.", retry: true });
  assert.equal(line(coreState({ stage: "failed", error: "older" })).retry, false, "the downgrade guard is not retried");
  assert.equal(line({ ...coreState({ available: false }), result: { version: "3.4.3", ok: true } }).text, "Core updated to 3.4.3.");
  assert.equal(line({ ...coreState({ available: false }), result: { version: "3.4.2", ok: true, rollback: true } }).text, "Back on Core 3.4.2.");
  // Every error code has words in every language.
  for (const language of updatesLocale.coreUpdatesLanguages) {
    const copy = updatesLocale.coreUpdatesCopy(language);
    for (const code of updates.ERROR_CODES) assert.ok(copy[updates.errorKey(code)], `${language} ${code}`);
    for (const key of Object.keys(en)) assert.ok(copy[key], `${language}.${key}`);
  }
});

// The owner's acceptance rule: no user-facing string in the update path mentions the desktop or the PC.
const DESKTOP = /desktop|escritorio|bureau|scrivania|área de trabalho|робоч|桌面|デスクトップ|데스크톱|डेस्कटॉप|\bPC\b|\bПК\b|电脑|パソコン|컴퓨터|कंप्यूटर|on your computer/i;
test("A. acceptance: nothing in the update path tells anyone to go to the desktop or the PC", () => {
  const tables = [];
  for (const language of updatesLocale.coreUpdatesLanguages) tables.push([`coreUpdates ${language}`, updatesLocale.coreUpdatesCopy(language)]);
  const forkLocale = load("forkUpdatesLocale.ts");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) tables.push([`forkUpdates ${language}`, forkLocale.forkUpdatesCopy(language)]);
  const prompt = load("coreUpdatePrompt.ts");
  for (const language of prompt.coreUpdatePromptLanguages) tables.push([`updatePrompt ${language}`, { body: prompt.coreUpdatePromptBody(language, "3.4.3") }]);
  const hub = load("dashboardSections.ts");
  for (const language of hub.hubLanguages) tables.push([`hub ${language}`, { ...hub.hubCopy(language), steam: hub.settingsUpdateSentence(language, "x") }]);
  const quick = load("coreQuickPanel.ts");
  for (const language of quick.quickLanguages) tables.push([`quick ${language}`, quick.quickCopy(language)]);
  for (const [name, table] of tables) for (const [key, value] of Object.entries(table)) assert.doesNotMatch(String(value), DESKTOP, `${name}.${key}: ${value}`);
  // "Open Core on your PC to update" is gone from Core's own code.
  for (const file of ["index.tsx", "coreUpdates.ts", "CoreUpdatesPanel.tsx", "coreUpdatesLocale.ts"]) assert.doesNotMatch(source(file), /Open Core on your PC/, file);
});

test("A. wiring: the backend relays, the agent's routes, the notice opens the Dashboard at Updates", () => {
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  for (const name of ["core_update_state", "core_update_check", "core_update_install", "core_update_rollback"]) assert.match(main, new RegExp(`async def ${name}\\(`), name);
  assert.match(main, /"\/core\/update\/rollback\?confirm=" \+ str\(confirm\)/);
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/MarkIIIHost.CoreUpdate.cs", import.meta.url), "utf8");
  for (const route of ["/core/update/state", "/core/update/check", "/core/update/install", "/core/update/rollback"]) assert.ok(agent.includes(`"${route}"`), route);
  const index = source("index.tsx");
  assert.match(index, /installUpdateNotice\(\{/);
  assert.match(index, /onClick: \(\) => \{ openDashboardAt\("updates"\); \}/);
  assert.match(index, /RegisterForOnResumeFromSuspend/);
  assert.doesNotMatch(index, /playhubUpdateNotice|get_playhub_update_notice/);
  const panel = source("CoreUpdatesPanel.tsx");
  assert.match(panel, /call<\[\], unknown>\("core_update_install"\)/);
  assert.match(panel, /call<\[number\], unknown>\("core_update_rollback", 1\)/);
  assert.match(panel, /gameRunningNow\(\)/, "never during a game");
  // 3.4.3 merge: the update screen's progress is form's OrbitProgress (Core's orbit filling crimson), not a bar of its own.
  assert.match(panel, /import \{ OrbitProgress \} from "\.\/coreMarks";/);
  assert.match(panel, /<OrbitProgress progress=\{core!\.stage === "downloading" \? core!\.progress : undefined\}/);
  assert.doesNotMatch(panel, /core-updates-bar/);
});

// ---- G. The Core Dashboard: one system hub; the Quick panel ----

const hub = load("dashboardSections.ts");
test("G. the Dashboard's sections in order; L1/R1 move between them; B goes back one level", () => {
  assert.deepEqual([...hub.DASHBOARD_SECTIONS], ["settings", "updates", "plugins", "health", "apps", "switcher", "usage", "system"]);
  assert.deepEqual([...hub.SETTINGS_CATEGORIES], ["sound", "display", "power", "controller", "voice", "home-assistant", "notifications", "look"]);
  // 3.4.15 (item 20): "settings" is a link to Steam Settings > Core: L1 / R1 step over it. 3.4.16 (G8): so are Updates,
  // Plugins, Health and System (pages of Steam Settings > Core now).
  assert.deepEqual([...hub.PAGE_SECTIONS], ["apps", "switcher", "usage"]);
  assert.equal(hub.sectionForBumper("apps", hub.BUMPER_RIGHT), "switcher");
  assert.equal(hub.sectionForBumper("apps", hub.BUMPER_LEFT), "usage", "wraps, past the links");
  assert.equal(hub.sectionForBumper("usage", hub.BUMPER_RIGHT), "apps");
  assert.equal(hub.sectionForBumper("apps", 9), undefined);
  assert.equal(hub.backStep({ sheet: true, library: true, inPane: true, inCategoryBody: true }), "close-sheet");
  assert.equal(hub.backStep({ sheet: false, library: false, inPane: true, inCategoryBody: true }), "to-categories");
  assert.equal(hub.backStep({ sheet: false, library: false, inPane: true, inCategoryBody: false }), "to-sections");
  assert.equal(hub.backStep({ sheet: false, library: false, inPane: false, inCategoryBody: false }), "leave");
  assert.equal(hub.DEFAULT_SECTION, "switcher", "the Dashboard shortcut still opens the open windows");
  // "All settings", "Health" and the notice ask for their section.
  const opened = [];
  hub.registerDashboardOpener(section => opened.push(section));
  // 3.4.15 (item 20): Settings opens Steam Settings > Core (the registered link), never the Dashboard.
  assert.equal(hub.openDashboardAt("settings", "voice"), false, "no settings link yet: nothing opens");
  const links = [];
  hub.registerSettingsLink(category => links.push(category));
  assert.equal(hub.openDashboardAt("settings", "voice"), true);
  assert.deepEqual(links, ["voice"]);
  assert.equal(hub.takeRequestedSection(), undefined, "the Dashboard is never asked for Settings");
  // 3.4.16 (G8): Health opens its page in Steam Settings > Core, never the Dashboard.
  hub.openDashboardAt("health");
  assert.deepEqual(links, ["voice", "health"]);
  assert.deepEqual(opened, []);
  hub.openDashboardAt("usage");
  assert.deepEqual(opened, ["usage"]);
  hub.requestDashboardSection("nowhere");
  assert.deepEqual(plain(hub.takeRequestedSection()), { section: "usage" });
  for (const language of hub.hubLanguages) for (const key of Object.keys(hub.hubCopy("en"))) assert.ok(hub.hubCopy(language)[key], `${language}.${key}`);
});

test("G. the Dashboard page: a left column of sections, every old Dashboard function kept, the overlay as before", () => {
  const page = source("DashboardPage.tsx");
  assert.match(page, /function SectionNav\(/);
  assert.match(page, /DASHBOARD_SECTIONS\.map\(\(id\) =>/);
  assert.match(page, /const next = sectionForBumper\(tab, button, tabs\);/, "L1/R1 between sections");
  assert.match(page, /if \(active\?\.closest\?\.\("\.ph-settings-body"\)\) \{ focusDashboard\("\.ph-settings-cat\.ph-active"\)/, "B: a setting back to its category");
  assert.match(page, /if \(active\?\.closest\?\.\("\.ph-main"\)\) \{ focusDashboard\("\.ph-nav \.ph-tab\.ph-active"\)/, "B: a page back to the section column");
  for (const piece of ["<TaskSwitcher copy={copy}", "<AppsTab copy={copy}", 'part="processes"', 'part="usage"',
    "createPortal(<DashboardSurface />, portalTarget)", "restoreDashboardSourceFocus", "releaseDashboardFocus", "switchOverlayWindow", "launchOverlayShortcut"])
    assert.ok(page.includes(piece), piece);
  // 3.4.16 (G8): Updates, Plugins, Health and System moved to Steam Settings > Core, every function with them.
  const merge = source("coreSettingsMerge.tsx"), system = source("CoreSystemPage.tsx");
  for (const piece of ["<CoreUpdatesPanel", "<CorePluginsSection", "<WindowsUpdatesSection", "dashboardPanes().health"]) assert.ok(merge.includes(piece), piece);
  for (const piece of ["<UiTourRow", "<CoreCheckRow", "core_repair_restart_plugins", "replayPlayhubOnboarding", "foldCredit(locale)", '"system-advanced"']) assert.ok(system.includes(piece), piece);
  assert.match(page, /useState<TabId>\(initial\?\.section && !isLinkSection\(initial\.section\) \? initial\.section : DEFAULT_SECTION\)/);
  const index = source("index.tsx");
  assert.match(index, /registerDashboardOpener\(section => \{ void openDashboard\("hub", section\); \}\)/);
  assert.match(index, /settings: \(\{ category \}\) => <Content origin="decky" view="page" category=\{category\} \/>/);
  assert.match(index, /health: \(\{ locale \}\) => <HealthSection locale=\{locale\} page=\{true\} \/>/);
});

test("G. every setting the Quick Access accordions held is in a Settings category (or the System page), unchanged", () => {
  const center = source("ControlCenter.tsx");
  // 3.4.8: the microphone group is defined just above the bodies (Sound in Quick Access's tour, Voice on the pages).
  const bodies = center.slice(center.indexOf("const micGroup = "), center.indexOf('if (view === "page")'));
  for (const piece of ["parts.sound.volume", "parts.sound.output", "parts.sound.microphone", "parts.sound.input", "parts.sound.spatial", "<CoreAppMixer", "parts.quick.power", "parts.sections.display", "frameTiming", "parts.sections.shaders",
    "parts.sections.nvidia", "parts.sections.radeon", "parts.sections.lossless", "<PowerActions", "{steamUpdates}", "<DeviceSettings", "<MsiChargeLimit", "{controller}",
    "<MenuInputToggle", "voice ??", "homeAssistant ??", "<CoreUiSection", "setting={fullPanelsSetting}", "setting={storeThemeSetting}", "<ToastPositionRow", "<TopbarDateSettings",
    "<ClubSettings", "parts.sections.agent", "{session}", "{store}", "<QamSettings"])
    assert.ok(bodies.includes(piece), piece);
  for (const key of ["sound", "display", "power", "controller", "voice", '"home-assistant"', "look", "system"]) assert.match(bodies, new RegExp(`\\n\\s+${key}: `), key);
  // Settings keys unchanged: the same preferences object and sections.
  assert.match(center, /update\(\{ \.\.\.prefs, expandedSections:/);
});

test("G. the Quick panel fits on one screen at 1080p and at 4K, and opens the Dashboard at Settings and Health", () => {
  // 3.4.8 (queue 61, spec §2): the desktop-first panel; Settings and Health open from the header's gear and alert count.
  const quick = load("coreQuickPanel.ts");
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  assert.deepEqual(plain(tallest), plain(quick.QUICK_ROWS));
  for (const [width, height, scale] of [[1920, 1080, 1], [3840, 2160, 2]])
    assert.ok(quick.fitsOnScreen(tallest, height, scale), `${width}x${height}: ${quick.quickPanelHeight(tallest)} <= ${quick.quickAccessContentHeight(height, scale)}`);
  assert.deepEqual(plain(quick.quickRows({ updates: false, jarvis: false, toggles: false, overlay: false, perGame: false })), ["header", "audio", "controller"]);
  const center = source("ControlCenter.tsx");
  // 3.4.8 (item 66): the gear opens Core's group in Steam Settings, the Dashboard's Settings until the merge has drawn.
  assert.match(center, /data-core-quick-icon="settings"[^\n]*onClick=\{openCoreSettings\}/);
  // 3.4.15 (item 20): Steam Settings > Core is the one settings menu; before the merge has drawn, Steam Settings opens first.
  assert.match(source("coreSettingsMerge.tsx"), /go\("\/settings"\);/);
  assert.doesNotMatch(source("coreSettingsMerge.tsx"), /openDashboardAt\("settings"\)/);
  assert.match(center, /data-core-quick-icon="alerts"[^\n]*onClick=\{\(\) => openDashboardAt\("health"\)\}/);
  assert.match(center, /row\("updates", <TbDownload \/>, fillCopy\(updateWords\.notice/);
  assert.match(center, /if \(!showcasing\) return <QuickPanel /, "the onboarding tour keeps the old list while it runs");
  for (const language of quick.quickLanguages) for (const key of Object.keys(quick.quickCopy("en"))) assert.ok(quick.quickCopy(language)[key], `${language}.${key}`);
});

// ---- B. Home and Consoles share one shape ----

test("B. Home: Favorites and Achievements; Consoles: Recents and Club; each page keeps its own tab", () => {
  const tabs = load("coreHomeTabs.ts");
  const all = [{ id: "CoreFavorites" }, { id: "CoreAchievements" }, { id: tabs.RECENTS_ID }, { id: "club" }];
  assert.deepEqual(plain(tabs.tabsForPage("home", all)).map(tab => tab.id), ["CoreFavorites", "CoreAchievements"]);
  assert.deepEqual(plain(tabs.tabsForPage("consoles", all)).map(tab => tab.id), [tabs.RECENTS_ID, "club"]);
  const consoles = [{ id: tabs.RECENTS_ID }, { id: "club" }];
  assert.equal(tabs.activeForPage("consoles", "CoreFavorites", consoles), tabs.RECENTS_ID, "Home's tab is not the Consoles page's");
  tabs.rememberPageTab("consoles", "club");
  assert.equal(tabs.activeForPage("consoles", "CoreFavorites", consoles), "club");
  assert.equal(tabs.activeForPage("home", "club", [{ id: "CoreFavorites" }, { id: "CoreAchievements" }]), "CoreFavorites");
  const locale = load("coreHomeLocale.ts");
  assert.equal(locale.recentsLabel("en"), "Recents");
  assert.equal(locale.recentsLabel("it"), "Recenti");
});

// ---- C. The Club: Play only when it can play ----

test("C. A plays an installed game, installs one in the library, opens the page of one that is not", () => {
  const tab = source("club/ClubTab.tsx");
  const pickAction = new Function("match", "state", ts.transpileModule(tab.slice(tab.indexOf("export function pickAction"), tab.indexOf("\n}\n", tab.indexOf("export function pickAction")) + 3), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText.replace("export function pickAction", "function pickAction") + "return pickAction(match, state);");
  assert.equal(pickAction(null, () => "installed"), "open", "not in the library: never a launch");
  assert.equal(pickAction({ appId: 1 }, () => "installed"), "play");
  assert.equal(pickAction({ appId: 1 }, () => "not-installed"), "install");
  assert.equal(pickAction({ appId: 1 }, () => { throw new Error("no store"); }), "install", "unknown counts as not installed");
  assert.match(tab, /data-club-action=\{action\}/);
  assert.match(tab, /<TextField label=\{more\.enterName\}/, "the club name typed on the Club card");
  assert.doesNotMatch(tab, /onActivate=\{match \? play/);
});

test("C. install state: Steam's own flag for a game, The Collector's Installed ROMs collection for a ROM; the club's own pages only", () => {
  const exports = {};
  const store = { allApps: [], GetAppOverviewByAppID: id => ({ 10: { appid: 10, installed: true }, 11: { appid: 11, installed: false, per_client_data: [{ installed: false }] },
    3000000000: { appid: 3000000000, app_type: 1073741824 }, 3000000001: { appid: 3000000001, app_type: 1073741824 } })[id] };
  const installs = [];
  const globals = { appStore: store, collectionStore: { userCollections: [{ displayName: "Installed ROMs", allApps: [{ appid: 3000000000 }] }] },
    SteamClient: { Installs: { OpenInstallWizard: ids => installs.push(ids) } } };
  globals.window = globals;
  const code = ts.transpileModule(source("club/clubLibrary.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: () => ({ platformOf: () => "" }), globalThis: globals, Map, Set, Array, Number, String });
  assert.equal(exports.installState(10), "installed");
  assert.equal(exports.installState(11), "not-installed");
  assert.equal(exports.installState(3000000000), "installed", "a ROM in Installed ROMs");
  assert.equal(exports.installState(3000000001), "not-installed");
  const routes = [];
  assert.equal(exports.installApp(11, route => routes.push(route)), "steam-install");
  assert.deepEqual(plain(installs), [[11]]);
  assert.equal(exports.installApp(3000000001, route => routes.push(route)), "game-page", "a ROM: its page (The Collector's Download)");
  assert.deepEqual(routes, ["/library/app/3000000001"]);
  assert.equal(exports.clubPageUrl("https://www.playretrogamesclub.com/games/chrono-trigger"), "https://www.playretrogamesclub.com/games/chrono-trigger");
  for (const bad of ["https://evil.example/", "http://www.playretrogamesclub.com/x", "https://www.playretrogamesclub.com/../x", "javascript:alert(1)"]) assert.equal(exports.clubPageUrl(bad), "", bad);
  const locale = load("club/clubLocale.ts");
  for (const language of locale.clubLanguages) {
    for (const key of ["install", "open", "notInstalled", "enterName", "nameHere", "nameSaved"]) assert.ok(locale.clubCopy343(language)[key], `${language}.${key}`);
    assert.doesNotMatch(locale.clubCopy(language).setName, /Quick Access/, language);
  }
});

// ---- E, F. The polish pass ----

const dom = load("coreUiDom.ts");
function el(tag, { text = "", kids = [], attrs = {}, cls = "" } = {}) {
  const node = { tagName: tag.toUpperCase(), nodeType: 1, className: cls, attrs: { ...attrs }, childNodes: [], children: [], parentElement: null,
    getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }, setAttribute(name, value) { this.attrs[name] = String(value); },
    hasAttribute(name) { return name in this.attrs; }, removeAttribute(name) { delete this.attrs[name]; }, classList: { contains: () => false },
    get textContent() { return this.childNodes.map(child => child.nodeType === 3 ? child.nodeValue : child.textContent).join(""); },
    set textContent(value) { this.childNodes = [{ nodeType: 3, nodeValue: String(value) }]; } };
  if (text) node.childNodes.push({ nodeType: 3, nodeValue: text });
  for (const kid of kids) { kid.parentElement = node; node.childNodes.push(kid); node.children.push(kid); }
  node.querySelectorAll = () => { const out = []; const walk = n => { for (const c of n.children) { out.push(c); walk(c); } }; walk(node); return out; };
  return node;
}

test("E5. Quick Access's Decky heading reads Plugins (the gear button is left alone)", () => {
  const title = el("div", { text: "Decky", kids: [el("button", { text: "Decky" })] });
  const menu = el("div", { kids: [title] });
  menu.querySelectorAll = () => [title];
  assert.equal(dom.renameDeckyTitle(menu, ".Title", "Plugins"), true);
  assert.equal(title.childNodes[0].nodeValue, "Plugins");
  assert.equal(title.children[0].childNodes[0].nodeValue, "Decky", "a button's text is not touched");
  assert.equal(dom.renameDeckyTitle(menu, ".Title", "Plugins"), false, "nothing left to rename");
  assert.equal(load("dashboardSections.ts").hubCopy("it").plugins, "Plugin");
});

test("E1, E5. Steam's blue drawn as a gradient (a slider's fill) is the accent; a re-classed element is read again", () => {
  const read = (style, hint) => plain(dom.paletteMarks({ backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", borderTopLeftRadius: "0px", boxShadow: "none", height: "6px", width: "200px", color: "rgb(201, 209, 217)", ...style }, hint));
  assert.equal(read({ backgroundImage: "linear-gradient(to right, rgb(26, 159, 255) 0%, rgb(26, 159, 255) 40%, rgb(61, 68, 80) 40%)" }).pal, "accent");
  assert.equal(read({ backgroundImage: "linear-gradient(rgb(200, 30, 50), rgb(120, 20, 30))" }).pal, undefined, "a plugin's own warm gradient keeps its colour");
  assert.deepEqual(plain(dom.gradientColors("linear-gradient(rgba(26, 159, 255, 0.5), rgb(1 2 3))")).map(c => [c.r, c.g, c.b]), [[26, 159, 255], [1, 2, 3]]);
  assert.equal(dom.paletteClassKey("b a gpfocus Focusable"), "a b", "focus classes never cause a re-read");
  assert.match(source("coreUiDom.ts"), /if \(before !== null && before !== key\) \{\n\s+seen = false;/);
});

test("F. Search: the In library badge leaves library results; the Store tab keeps it", () => {
  const badge = el("span", { text: "IN LIBRARY" });
  const row = el("div", { kids: [el("svg"), badge] });
  const other = el("span", { text: "In library now with friends" });
  const root = el("div", { kids: [el("div", { kids: [row] }), other] });
  assert.equal(dom.markSearchBadges(root), 1);
  assert.ok(row.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE));
  assert.ok(!other.hasAttribute(dom.SEARCH_BADGE_ATTRIBUTE));
  assert.equal(dom.isInLibraryText("Nella libreria"), true);
  assert.equal(dom.isStoreTabTitle("STORE"), true);
  assert.equal(dom.isStoreTabTitle("Library"), false);
  const styles = load("coreUiStyles.ts");
  const css = styles.buildCoreUiSheet ? "" : "";
  void css;
  assert.match(source("coreUiStyles.ts"), /\[data-core-search-badge\]:not\(\[data-core-search-store\] \*\)\{\$\{imp\(\{ display: "none" \}\)\}\}/);
});

test("F. Media's empty state teaches the screenshot button, in 12 languages, never over a page still loading", () => {
  const appended = [];
  const html = el("html");
  const doc = { documentElement: html, querySelector: selector => selector.includes(dom.MEDIA_EMPTY_ATTRIBUTE) ? appended[0] ?? null : { appendChild: node => appended.push(node) },
    createElement: tag => { const node = el(tag); node.append = (...kids) => kids.forEach(k => node.children.push(k)); node.remove = () => appended.splice(appended.indexOf(node), 1); return node; }, body: {} };
  const words = dom.mediaEmptyWords("en");
  assert.equal(dom.syncMediaEmpty(doc, false, true, words), "none", "loading: nothing");
  assert.equal(dom.syncMediaEmpty(doc, false, false, words), "waiting", "one empty pass is not enough");
  assert.equal(dom.syncMediaEmpty(doc, false, false, words), "shown");
  assert.match(appended[0].children[1].textContent, /Steam button and R1/);
  assert.equal(dom.syncMediaEmpty(doc, true, false, words), "removed");
  assert.equal(Object.keys(dom.MEDIA_EMPTY_WORDS).length, 12);
  for (const [language, copy] of Object.entries(dom.MEDIA_EMPTY_WORDS)) assert.ok(copy.title && copy.body.includes("R1"), language);
});

test("3.4.4: Media's empty state never leaves Media (the 3.4.3 tour found it over every page)", () => {
  const appended = [];
  const html = el("html");
  const doc = { documentElement: html, querySelector: selector => selector.includes(dom.MEDIA_EMPTY_ATTRIBUTE) ? appended[0] ?? null : { appendChild: node => appended.push(node) },
    querySelectorAll: selector => selector.includes(dom.MEDIA_EMPTY_ATTRIBUTE) ? [...appended] : [],
    createElement: tag => { const node = el(tag); node.append = (...kids) => kids.forEach(k => node.children.push(k)); node.remove = () => appended.splice(appended.indexOf(node), 1); return node; }, body: {} };
  const words = dom.mediaEmptyWords("en");
  dom.syncMediaEmpty(doc, false, false, words); dom.syncMediaEmpty(doc, false, false, words);
  assert.equal(appended.length, 1);
  assert.equal(dom.clearMediaEmpty(doc), true);
  assert.equal(appended.length, 0);
  assert.equal(dom.clearMediaEmpty(doc), false);
  assert.match(source("coreUi.ts"), /if \(page !== "media"\) clearMediaEmpty\(doc\);\s*\n\s*if \(!READER_PAGES\.has\(page\)/);
});

test("E1, E2. reader pages: Search and a game's own page; the Library's focus wrapper shows the lift and the bar", () => {
  const chrome = load("coreChromeState.ts");
  assert.equal(chrome.routePage("/routes/search/results"), "search");
  assert.equal(chrome.routePage("/routes/library/app/2161700"), "game");
  assert.equal(chrome.routePage("/routes/library/app/2161700/guides"), "guides");
  const styles = source("coreUiStyles.ts");
  assert.match(styles, /\{ id: "polish-343", needs: \[\], css: s => \{/);
  assert.match(styles, /const ALWAYS_ON = new Set\(\["checkboxes", "polish-343",/);
  assert.match(styles, /:has\(\$\{box\}\):not\(\$\{box\}\)/);
  assert.match(styles, /input\[type="checkbox"\]:checked/);
  assert.match(styles, /"accent-color": C\.crimson/);
});

test("E4. Jarvis is set up from the TV: a field for what is missing, hidden once saved; no desktop in his words", () => {
  const exports = {};
  const section = source("JarvisSection.tsx");
  const start = section.indexOf("export function jarvisSetupNeeds"), end = section.indexOf("\n}\n", start) + 3;
  vm.runInNewContext(ts.transpileModule(section.slice(start, end), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
  assert.deepEqual(plain(exports.jarvisSetupNeeds({ status: "not-set-up", backend: "ha", screenHelper: false })), ["haToken", "anthropicKey"]);
  assert.deepEqual(plain(exports.jarvisSetupNeeds({ status: "connected", backend: "ha", screenHelper: true })), [], "set up: no field, no setup text");
  assert.deepEqual(plain(exports.jarvisSetupNeeds({ status: "key-refused", backend: "claude", screenHelper: true })), ["anthropicKey"]);
  assert.match(section, /call<\[string, string\], \{ ok\?: boolean \}>\("core_jarvis_secret", name, value\.trim\(\)\)/);
  assert.match(section, /bIsPassword=\{true\}/);
  const report = load("jarvisReport.ts");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) {
    const copy = report.jarvisCopy(language);
    for (const key of ["stNotSetUp", "eNeedsKey", "helperOff"]) assert.doesNotMatch(copy[key], DESKTOP, `${language}.${key}`);
  }
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def core_jarvis_secret\(self, name, value\):\n\s+if name not in \("haToken", "anthropicKey"\)/);
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/MarkIIIHost.Jarvis.cs", import.meta.url), "utf8");
  assert.match(agent, /app\.MapPost\("\/jarvis\/secret"/);
  assert.doesNotMatch(agent.slice(agent.indexOf('"/jarvis/secret"'), agent.indexOf('"/jarvis/reload"')), /value = value|text = value|Results\.Json\(new \{ ok = true, value/, "the secret is never answered back");
});
