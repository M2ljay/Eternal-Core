// Eternal Core 3.4.26 (agent m4/3426-pages): queue AN1, AN2, AN3, AN5, AM1, AM4, AM6, AM10, AM11-AM18, each against the
// 3.4.25 tour (ui-tour-3.4.25-20261208-230046, json/) and Vonn's TV review (feedback-3426). Regexes over source files
// never use a bare "\n" (CI checks out with CRLF): sources are normalised first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const checks = loadTs("coreUiChecks.ts", {}, new Map());
const pages = loadTs("corePages3426.ts", {}, new Map());
const keeper = loadTs("coreLibraryKeeper.ts", {}, new Map());
const learned = loadTs("coreLearnedClasses.ts", {}, new Map());
const filters = loadTs("coreLibraryFilters3426.ts", {}, new Map());
const hub = loadTs("coreDownloadsHub3426.ts", {}, new Map());
const reactStub = { createElement: () => null, Fragment: "f", useEffect() {}, useLayoutEffect() {}, useRef: () => ({}), useState: (v) => [v, () => {}], useCallback: (f) => f };
const apps = loadTs("coreApps.tsx", { "./decky": { DFL: {}, SP_REACT: reactStub }, "react-icons/fi": {} }, new Map());
const downloadsUi = loadTs("CoreDownloads3426.tsx", { "./decky": { DFL: {}, SP_REACT: reactStub, routerHook: {} }, "react-dom": { createPortal: () => null }, "react-icons/fi": {} }, new Map());

const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const liveMaps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key, i) => [key, `_h${map.length}${i}x${key.length}`]))]));
const sheet = styles.buildCoreUiCss(liveMaps);
const cls = (map, key) => styles.classSelector(liveMaps[map], key);
const store = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) }; };
const SHORTCUT = 1073741824;

// ---- AN1: Home > Apps ----

test("AN1: every app in Steam is a tile: shortcuts that are not games or ROMs, Steam software and tools; Nuvio and Stremio included", () => {
  const facts = { 2000: { exe: "C:\\Users\\M2lJa\\homebrew\\plugins\\eternal-collector\\bin\\rom-launcher.exe", args: "rom 12" },
    2001: { exe: "C:\\Users\\M2lJa\\AppData\\Local\\Programs\\Eternal\\Core\\Playhub.GameSession.exe", args: "--game x" },
    2002: { exe: "D:\\Emulators\\RetroArch\\retroarch.exe", args: "-L core.dll game.sfc" }, 2003: { exe: "D:\\Emulators\\RetroArch\\retroarch.exe", args: "" },
    2004: { exe: "E:\\Games\\Elden Ring\\eldenring.exe", args: "" }, 2005: { exe: "C:\\Program Files\\Stremio\\stremio.exe", args: "" } };
  const list = [
    { appid: 2000, app_type: SHORTCUT, display_name: "Super Metroid" }, { appid: 2001, app_type: SHORTCUT, display_name: "Fortnite" },
    { appid: 2002, app_type: SHORTCUT, display_name: "Chrono Trigger" }, { appid: 2003, app_type: SHORTCUT, display_name: "RetroArch" },
    { appid: 2004, app_type: SHORTCUT, display_name: "ELDEN RING" }, { appid: 2005, app_type: SHORTCUT, display_name: "Stremio" },
    { appid: 2006, app_type: SHORTCUT, display_name: "Nuvio" }, { appid: 2007, app_type: SHORTCUT, display_name: "Pokemon Emerald" },
    { appid: 2008, app_type: SHORTCUT, display_name: "Claude" }, { appid: 2009, app_type: SHORTCUT, display_name: "Core Repair" },
    { appid: 250820, app_type: 4, display_name: "SteamVR" }, { appid: 431960, app_type: 2, display_name: "Wallpaper Engine" },
    { appid: 228980, app_type: 4, display_name: "Steamworks Common Redistributables" }, { appid: 1493710, app_type: 4, display_name: "Proton Experimental" },
    { appid: 1245620, app_type: 1, display_name: "ELDEN RING" }, { appid: 431961, app_type: 2, display_name: "Hidden Tool", visible_in_game_list: false },
  ];
  const found = plain(apps.homeSteamApps(list, { factsOf: (id) => facts[id], collectorIds: new Set([2007]), own: ["claude"] }));
  assert.deepEqual(found.map((app) => app.name), ["Nuvio", "RetroArch", "SteamVR", "Stremio", "Wallpaper Engine"]);
  assert.deepEqual(found.find((app) => app.name === "Stremio"), { appid: 2005, name: "Stremio", kind: "shortcut" });
  assert.equal(found.find((app) => app.name === "SteamVR").kind, "steam");
});

test("AN1: The Collector's collections and a Collector launcher anywhere mark a ROM; unknown exe falls back to the collections", () => {
  const coll = { userCollections: [{ displayName: "RomM: Nintendo 64", allApps: [{ appid: 3001 }] }, { displayName: "Favorites", allApps: [{ appid: 3002 }] }, { displayName: "Installed ROMs (12)", apps: new Map([[3003, {}]]) }] };
  assert.deepEqual([...apps.collectorAppIds3426(coll)].sort(), [3001, 3003]);
  assert.equal(apps.isGameShortcut3426(9, undefined, new Set()), false);
  assert.equal(apps.isGameShortcut3426(9, { exe: "C:\\x\\romm-dock\\bin\\rom-launcher", args: "" }, new Set()), true);
});

test("AN1: Core's apps, then Steam's, then Task manager, then Add app last, in one grid; Task manager opens Health at Task manager", () => {
  const text = source("coreApps.tsx");
  const grid = text.slice(text.indexOf("const media = homeSteamApps3427("));
  // 3.4.28 (AZ1): Core's own apps are drawn from ownApps (shortcuts less utilities and hidden ones).
  const order = ["{ownApps.map(shortcut =>", "{media.map(app =>", '<AppTile id="task-manager"', '<AppTile id="add"'].map((piece) => grid.indexOf(piece));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), `order ${order}`);
  assert.match(text, /export function openTaskManager3426\(\): boolean \{ requestHealthSubPage\("tasks"\); return openSettingsLink\("task-manager"\); \}/);
  assert.match(source("CoreSettings3420.tsx"), /const asked = takeHealthSubPage\(\);/);
  assert.match(source("CoreSettings3420.tsx"), /autoFocus=\{opened !== "status" && tab\.id === opened\}/);
  const sections = loadTs("dashboardSections.ts", {}, new Map());
  sections.requestHealthSubPage("tasks");
  assert.equal(sections.takeHealthSubPage(), "tasks");
  assert.equal(sections.takeHealthSubPage(), undefined, "taken once");
});

test("AN1: one compact Core tile: gunmetal #23282E at rest, Core's plate and 28x3 line focused, no lift, Add app the same tile", () => {
  assert.deepEqual(plain(apps.APPS_TILE_3426), { sizePx: 128, gapPx: 16, radiusPx: 10, iconPx: 52, glyphPx: 36, rest: "#23282E", addEdge: "rgba(255,255,255,0.16)" });
  const text = source("coreApps.tsx");
  assert.match(text, /\.core-apps \.core-app-tile:not\(#core-apps-a\):not\(#core-apps-b\)\{width:\$\{APPS_TILE_3426\.sizePx\}px;height:\$\{APPS_TILE_3426\.sizePx\}px;/);
  assert.match(text, /\.core-apps \.core-app-tile:is\(\.gpfocus,:focus-visible\):not\(#core-apps-a\):not\(#core-apps-b\):not\(#core-apps-c\)\{\$\{coreFocus\("under", \{ important: true \}\)\};transform:none!important/);
  const tile = (id, fill, focused = false, height = 128) => ({ id, fill, focused, height });
  assert.equal(checks.appsTilesVerdict([tile("x", "rgb(35, 40, 46)"), tile("task-manager", "rgb(35, 40, 46)"), tile("add", "rgb(75, 84, 93)", true)])[0].ok, true);
  assert.match(checks.appsTilesVerdict([tile("add", "rgb(35, 40, 46)"), tile("x", "rgb(35, 40, 46)")])[0].why, /not the last tile/);
  assert.match(checks.appsTilesVerdict([tile("x", "rgb(35, 40, 46)"), tile("add", "rgb(35, 40, 46)")])[0].why, /no Task manager/);
  assert.match(checks.appsTilesVerdict([tile("x", "rgb(35, 40, 46)", false, 156), tile("task-manager", "rgb(35, 40, 46)"), tile("add", "rgb(35, 40, 46)")])[0].why, /156 px tall/);
  assert.match(checks.appsTilesVerdict([tile("x", "rgba(0, 0, 0, 0)"), tile("task-manager", "rgb(35, 40, 46)"), tile("add", "rgb(35, 40, 46)")])[0].why, /not gunmetal/);
});

// ---- AN2: Library tab line, Library Filters ----

test("AN2: the open tab's line sits 7 px under its icon and label (json/12-library-vr: line 86..89 over the icon 65..89) and is centred on the label", () => {
  assert.equal(pages.libraryTabLineBottomPx(), -6);
  const css = pages.libraryTabLine3426Css(["html[data-core-ui]"], ["._t"], ["._tt"]);
  assert.equal(css, 'html[data-core-ui] ._t[data-core-tab][data-core-icon]:not(#core-ui-boost) ._tt::after{bottom:-6px !important;left:50% !important;right:auto !important;width:28px !important;margin-left:-14px !important;transform:none !important}');
  // VR label 61..93 (4 px padding): content bottom 89; the line now 96..99, 7 px under it.
  const labelBottom = 93, lineTop = labelBottom - pages.libraryTabLineBottomPx() - 3;
  assert.equal(lineTop - (labelBottom - pages.LIBRARY_TAB_LABEL_PAD_PX), 7);
  assert.equal(checks.tabLineGapVerdict({ gap: 7, offset: 0.4 })[0].ok, true);
  assert.match(checks.tabLineGapVerdict({ gap: -3, offset: 0 })[0].why, /-3 px under/);
  assert.match(checks.tabLineGapVerdict({ gap: 7, offset: 6 })[0].why, /off the centre/);
  assert.match(source("coreUiStyles.ts"), /\{ id: "library-tab-line-3426", needs: \[\], targets: \["libraryTab", "libraryTabTitle"\], css: \(_s, t\) => libraryTabLine3426Css\(\[ROOT\], t\("libraryTab"\), t\("libraryTabTitle"\)\) \},/);
});

test("AN2: the Library Filters dialog is found as it mounts (a dialog on the Library with checkboxes or radio rows) and marked before paint", () => {
  assert.equal(filters.LIBRARY_FILTERS_ATTRIBUTE, styles.LIBRARY_FILTERS_ATTRIBUTE_3426);
  const { window } = new JSDOM(`<!doctype html><html><body><div id="grid"></div></body></html>`);
  const doc = window.document;
  const dialog = doc.createElement("div");
  dialog.className = "ModalPosition_Content _abcdef1 _ghijkl2";
  dialog.innerHTML = '<div role="radio" aria-checked="true">Verified</div><div role="radio">All Games</div><div class="DialogCheckbox"></div><div class="DialogCheckbox"></div>';
  assert.equal(filters.isLibraryFiltersDialog(dialog, "/library"), true);
  assert.equal(filters.isLibraryFiltersDialog(dialog, "/library/app/1245620"), false, "a game page's dialog is not it");
  assert.equal(filters.isLibraryFiltersDialog(dialog, "/library/home"), false);
  const few = doc.createElement("div"); few.className = "DialogContent"; few.innerHTML = '<div class="DialogCheckbox"></div>';
  assert.equal(filters.isLibraryFiltersDialog(few, "/library"), false);
  return new Promise((resolve) => {
    const stop = filters.watchLibraryFilters(doc, () => "/library");
    const wrapper = doc.createElement("div"); wrapper.appendChild(dialog);
    doc.body.appendChild(wrapper);
    queueMicrotask(() => setTimeout(() => {
      assert.ok(dialog.hasAttribute("data-core-library-filters"));
      assert.ok(dialog.classList.contains("core-library-filters"));
      stop();
      resolve();
    }, 0));
  });
});

test("AN2: the dialog's own classes are learned, so the stylesheet styles it from the first frame of the next opening", () => {
  const kept = store();
  learned.resetLearnedLibraryFilters();
  const element = { classList: ["ModalPosition_Content", "_abcdef1", "_ghijkl2", "Panel", "core-library-filters"] };
  assert.equal(learned.learnLibraryFilters(element, kept), true);
  learned.resetLearnedLibraryFilters();
  assert.deepEqual(learned.learnedLibraryFilters(kept), [".ModalPosition_Content._abcdef1._ghijkl2"]);
  learned.resetLearnedLibraryFilters();
});

test("AN2: Core's look on the dialog: black over its own stars, hairline rows, #4B545D plate and left bar, crimson accents, no white row", () => {
  assert.ok(sheet.applied.includes("library-filters-3426"));
  const css = pages.libraryFilters3426Css(["[data-core-library-filters]"]);
  assert.match(css, /html\[data-core-ui\] \[data-core-library-filters\]:not\(#core-ui-boost\)\{background-color:#000000 !important;/);
  assert.match(css, /border-bottom:1px solid rgba\(255,255,255,\.06\) !important/);
  assert.match(css, /:is\(\.gpfocus,:focus-visible\):not\(#core-ui-boost\):not\(#core-ui-boost\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px/);
  assert.match(css, /--gpSystemLightBlue:#E0314A !important/);
  assert.ok(sheet.hosts.some((host) => host.id === "library-filters" && host.selector === ".core-library-filters"));
  assert.match(checks.filtersDialogVerdict([{ fill: "rgb(26, 159, 255)", where: "a" }])[0].why, /Steam's blue/);
  assert.match(checks.filtersDialogVerdict([{ fill: "rgb(255, 255, 255)", where: "a" }])[0].why, /white row/);
  assert.equal(checks.filtersDialogVerdict([{ fill: "rgb(0, 0, 0)", where: "a" }, { fill: "rgb(75, 84, 93)", where: "b" }])[0].ok, true);
});

test("AN2: the tour opens the dialog (X, then Y; B only inside what opened) and records it as a surface", () => {
  const tour = source("coreUiTour.ts");
  assert.match(tour, /await runStep\(\{ key: LIBRARY_FILTERS_KEY_3426, title: LIBRARY_FILTERS_TITLE_3426, settle: SETTLE_MENU,/);
  assert.ok(tour.indexOf("await libraryToggleStep(") < tour.indexOf("key: LIBRARY_FILTERS_KEY_3426"));
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /export const LIBRARY_FILTER_BUTTONS_3426 = \[3, 4\];/);
  assert.match(panel, /if \(now && now !== target\) \{ press\(now, BUTTON_CANCEL\); await sleep\(500\); \}/);
  assert.match(source("coreUiSnapshot.ts"), /\{ id: "library-filters", targets: \[\], plain: \["\[data-core-library-filters\]"\], labels: true \},/);
});

// ---- AN3: game page ----

test("AN3 (video 9032): the keeper never starts a scroll from a game page's screen one (Right from Install to the star scrolled to the tabs)", () => {
  assert.equal(keeper.gamePageAtTop3426(0), true);
  assert.equal(keeper.gamePageAtTop3426(767), false);
  assert.equal(keeper.gamePageAtTop3426(Number.NaN), false);
  // json/22-game-steam: the star's bottom 709 against the band's 707 asked for a 2 px scroll.
  // 3.4.27 (AV6): that 2 px is inside the band's footer room (GAME_KEEPER_SLACK_PX): no scroll at all now.
  assert.equal(keeper.gamePageDelta({ top: 661, bottom: 709 }, { top: 0, bottom: 758 }, 758), 0);
  assert.match(source("coreLibraryKeeper.ts"), /if \(!library && gamePageAtTop3426\(startTop\)\) return;/);
  assert.match(source("coreLibraryKeeper.ts"), /if \(found\) \{ lastTop = Number\(found\.scrollTop\) \|\| 0; startTop = lastTop; \}/);
});

test("AM11 (json/30-game-rom: focused ROM Play crimson without its line): three boosts, Core's crimson fill and white line", () => {
  assert.ok(sheet.applied.includes("game-pages-3426"));
  assert.match(pages.romPlayLine3426Css(), /^html\[data-core-ui\] \.romm-game-view :is\(\.romm-native-play,\.romm-btn-play,\.romm-native-install,\.romm-btn-download-idle\):is\(\.gpfocus,:focus-visible,:focus\):not\(#core-ui-boost\):not\(#core-ui-boost\):not\(#core-ui-boost\)\{background-color:#E0314A !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #FFFFFF/);
  assert.equal(checks.primaryLineVerdict([{ image: "radial-gradient(circle, rgb(255, 255, 255) 1.5px, transparent 1.6px), linear-gradient(rgb(255, 255, 255), rgb(255, 255, 255))", where: "a" }])[0].ok, true);
  assert.match(checks.primaryLineVerdict([{ image: "none", where: "a" }])[0].why, /no white short line/);
  assert.match(checks.primaryLineVerdict([{ image: "linear-gradient(rgb(224, 49, 74), rgb(224, 49, 74))", where: "a" }])[0].why, /no white/);
});

test("AM18 (json/28-game-steam-controller): View Layout takes the white line; the Official Layout row (CurrentConfigurationButton) is a hairline row", () => {
  const main = cls("configurator", "ControllerConfiguratorMain"), current = cls("configurator", "CurrentConfigurationButton");
  assert.ok(main && current);
  assert.ok(sheet.css.includes(`html[data-core-ui] ${main} .DialogButton.Primary:is(.gpfocus,:focus-visible):not(#core-ui-boost):not(#core-ui-boost):not(#core-ui-boost){background-color:#E0314A !important`));
  assert.ok(sheet.css.includes(`html[data-core-ui] ${current}:not(#core-ui-boost):not(#core-ui-boost){background-color:transparent !important;background-image:none !important;box-shadow:none !important;border-radius:0 !important;border:0 !important;border-bottom:1px solid rgba(255,255,255,.06) !important`));
});

test("AM17 / AM13: Forge's focused rows carry the 3 px left bar; Forge's card on the Activity tab is a hairline row", () => {
  const css = pages.forgeRows3426Css();
  assert.match(css, /button\.forge-row:is\(\.gpfocus,:focus-visible\):not\(#core-ui-boost\):not\(#core-ui-boost\):not\(#core-ui-boost\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px/);
  assert.match(css, /button\.forge-card\[data-forge-steam-tab\]:not\(#core-ui-boost\):not\(#core-ui-boost\)\{width:100% !important;max-width:100% !important;height:auto !important;min-height:0 !important;border-bottom:1px solid rgba\(255,255,255,\.06\)/);
  assert.equal(checks.forgeBarVerdict([{ size: "100% 100%, 100% 100%, 3px 29px", where: "a" }])[0].ok, true);
  assert.match(checks.forgeBarVerdict([{ size: "100% 100%, 100% 100%, 25px 3px", where: "a" }])[0].why, /no 3 px left bar/);
});

test("AM4: playStill runs only on screen one (Play on screen); AM6: the power menu's own Starfield canvas counts as the screen behind it", () => {
  assert.equal(checks.playOnScreen3426({ left: 38, top: 664, right: 164, bottom: 706 }, 758), true);
  assert.equal(checks.playOnScreen3426({ left: 38, top: -128, right: 164, bottom: -86 }, 758), false, "31-35: scrolled to the tabs");
  assert.match(source("coreUiChecks.ts"), /if \(!playOnScreen3426\(shownRect\(play\), Number\(view\.innerHeight\) \|\| 0\)\) return \[\];/);
  // json/81-power-menu: canvas[data-core-ui-stars="power-menu"] fixed 0,0 1348x758, rgb(0, 0, 0).
  assert.equal(checks.powerStarsCover3426({ left: 0, top: 0, right: 1348, bottom: 758 }, 1348, 758, "rgb(0, 0, 0)"), true);
  assert.equal(checks.powerStarsCover3426({ left: 436, top: 189, right: 912, bottom: 568 }, 1348, 758, "rgb(0, 0, 0)"), false);
  assert.equal(checks.powerStarsCover3426({ left: 0, top: 0, right: 1348, bottom: 758 }, 1348, 758, "rgba(0, 0, 0, 0)"), false);
});

// ---- AM1: focus band ----

test("AM1: a focused item wholly under the band is brought up at once (no waiting on Steam's own scroll)", () => {
  assert.equal(keeper.keeperOffBelow3426({ top: 720, bottom: 978 }, { top: 2, bottom: 707 }), true);
  assert.equal(keeper.keeperOffBelow3426({ top: 600, bottom: 858 }, { top: 2, bottom: 707 }), false, "partly on screen: Steam's scroll is waited on");
  const text = source("coreLibraryKeeper.ts");
  assert.match(text, /if \(!offBelow && top !== lastTop && waits < KEEPER_MAX_WAITS\)/);
  assert.match(text, /behavior: corrections > 0 \|\| offBelow \? "auto" : "smooth"/);
});

// ---- AN5: Downloads ----

const romItem = (over = {}) => ({ romId: "r1", appId: null, name: "Chrono Trigger", console: "SNES", state: "active", bytes: 2 * 1024 ** 2, total: 4 * 1024 ** 2, speedBps: 1e6, coverUrl: null, finishedAt: null, ...over });
const fakeBridge = (items) => ({ version: 1, list: () => items, pause: () => ({ ok: true }), resume: () => ({ ok: false, reason: "busy" }), cancel: () => ({ ok: true }), clearCompleted: () => ({ ok: true }), subscribe: () => () => {} });

test("AN5: The Collector's bridge is used only when it is version 1 with every method; its items are checked", () => {
  assert.equal(hub.collectorDownloadsBridge({}), undefined, "older Collector: Steam only");
  assert.equal(hub.collectorDownloadsBridge({ __eternalCollectorDownloads: { ...fakeBridge([]), version: 2 } }), undefined);
  assert.ok(hub.collectorDownloadsBridge({ __eternalCollectorDownloads: fakeBridge([]) }));
  const items = plain(hub.normaliseRomItems([romItem(), { romId: "", name: "x", state: "active" }, { romId: "r2", name: "Y", state: "weird" }, romItem({ romId: "r3", coverUrl: "javascript:alert(1)", appId: -5 })]));
  assert.deepEqual(items.map((item) => item.romId), ["r1", "r3"]);
  assert.equal(items[1].coverUrl, null);
  assert.equal(items[1].appId, null);
});

test("AN5: Steam's active download, the hero item and the groups", () => {
  const steam = plain(hub.steamActiveFrom({ update_appid: 1091500, update_state: "Downloading", update_bytes_downloaded: 1.2e9, update_bytes_to_download: 5.2e9, update_network_bytes_per_second: 88e6,
    update_peak_network_bytes_per_second: 112e6, update_disc_bytes_per_second: 190e6, update_seconds_remaining: 3600 }));
  assert.equal(steam.state, "downloading");
  assert.equal(Math.round(steam.percent), 23);
  assert.equal(plain(hub.steamActiveFrom({ update_appid: 1, update_state: "Patching", update_bytes_downloaded: 10, update_bytes_to_download: 10, update_bytes_processed: 1, update_bytes_to_process: 10 })).state, "updating");
  assert.equal(hub.steamActiveFrom({ update_appid: 1, update_state: "None" }), undefined);
  assert.equal(hub.heroItem(undefined, [romItem({ state: "queued" })]), undefined);
  assert.equal(plain(hub.heroItem(undefined, [romItem({ state: "queued" }), romItem({ romId: "r9" })])).rom.romId, "r9");
  assert.equal(plain(hub.heroItem(steam, [romItem()])).kind, "steam");
  const groups = plain(hub.romGroups([romItem(), romItem({ romId: "q", state: "paused" }), romItem({ romId: "d1", state: "done", finishedAt: 1 }), romItem({ romId: "d2", state: "failed", finishedAt: 5 })]));
  assert.deepEqual([groups.active.length, groups.queued.length, groups.done.map((item) => item.romId)], [1, 1, ["d2", "d1"]]);
  const words = downloadsUi.downloadsWords3426("en");
  assert.equal(downloadsUi.heroKicker({ kind: "steam", steam: { ...steam, state: "updating" } }, words), "DOWNLOADING · UPDATING FILES");
  assert.equal(downloadsUi.heroKicker({ kind: "rom", rom: romItem() }, words), "DOWNLOADING · SNES · ROM");
  assert.equal(downloadsUi.romBadge(romItem(), words), "SNES · ROM");
  assert.equal(downloadsUi.graphPoints([0, 10]), "0,40 100,2");
});

test("AN5: one combined progress (Steam + ROM) for the avatar ring, written on change and at most 4 times a second, with justCompleted", () => {
  assert.deepEqual(plain(hub.combinedProgress({ paused: false, bytes: 1, total: 4, percent: 25 }, [romItem({ bytes: 1, total: 4 })])), { active: true, fraction: 0.25 });
  assert.deepEqual(plain(hub.combinedProgress({ paused: true, bytes: 1, total: 4, percent: 25 }, [])), { active: false, fraction: 0 });
  const host = {};
  let now = 1000;
  const pending = [];
  const publisher = hub.createProgressPublisher(host, () => now, { set: (run, ms) => { pending.push({ run, at: now + ms }); return pending.length; }, clear: () => {} });
  publisher.publish({ active: true, fraction: 0.1 });
  assert.deepEqual(plain(host.__coreDownloadProgress), { active: true, fraction: 0.1 });
  now += 50; publisher.publish({ active: true, fraction: 0.2 });
  now += 50; publisher.publish({ active: true, fraction: 0.3 });
  assert.equal(host.__coreDownloadProgress.fraction, 0.1, "throttled");
  assert.equal(pending.length, 1, "one trailing write");
  assert.equal(pending[0].at, 1000 + hub.PROGRESS_MIN_GAP_MS);
  now = pending[0].at; pending[0].run();
  assert.equal(host.__coreDownloadProgress.fraction, 0.3, "the latest value");
  now += 1000; publisher.publish({ active: false, fraction: 0 });
  assert.equal(host.__coreDownloadProgress.active, false);
  assert.equal(host.__coreDownloadProgress.justCompleted, now);
  assert.equal(hub.PROGRESS_MAX_PER_S, 4);
  assert.match(source("index.tsx"), /installOptionalHook\("Downloads hub", \(\) => \{ const hub = installDownloadsHub\(window\); return \(\) => hub\.stop\(\); \}\)/);
});

test("AN5: the hub reads the bridge and publishes; bridge failures ({ ok: false }) answer false", async () => {
  const host = { __eternalCollectorDownloads: fakeBridge([romItem()]) };
  const live = hub.installDownloadsHub(host, 60_000);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(live.snapshot().roms.length, 1);
  assert.equal(live.snapshot().bridge, true);
  assert.deepEqual(plain(host.__coreDownloadProgress), { active: true, fraction: 0.5 });
  // 3.4.27 (AV10): the bridge's romId is a number; the hub sends it as one (a non-numeric id never reaches the bridge).
  assert.equal(await hub.bridgeAction(live.bridge(), "pause", "1"), true);
  assert.equal(await hub.bridgeAction(live.bridge(), "resume", "1"), false);
  assert.equal(await hub.bridgeAction(live.bridge(), "pause", "r1"), false);
  assert.equal(await hub.bridgeAction(undefined, "cancel", "r1"), false);
  live.stop();
});

test("AN5: Steam's top area gives way to Core's hero card; rows are hairline rows; the lists clear the footer and fade into it; no light graph box", () => {
  assert.ok(sheet.applied.includes("downloads-3426"));
  const top = cls("downloads", "TopSection"), row = cls("downloads", "SectionItem"), lists = cls("downloads", "ItemLists"), name = cls("downloads", "Name");
  assert.ok(sheet.css.includes(`html[data-core-ui] ${top}[data-core-dl-hero] > :not(.core-dl-hero-host):not(#core-ui-boost){display:none !important}`));
  assert.ok(sheet.css.includes(`html[data-core-ui] ${row}:not(#core-ui-boost):not(#core-ui-boost):is(.gpfocus,:focus-visible){background-color:#4B545D !important`));
  assert.ok(sheet.css.includes(`html[data-core-ui] ${lists} > div > div:not(#core-ui-boost){padding-bottom:89px !important;scroll-padding-bottom:89px !important`));
  assert.ok(sheet.css.includes(`html[data-core-ui] ${lists}:not(#core-ui-boost)::after{content:"" !important;position:absolute !important`));
  assert.ok(sheet.css.includes(`html[data-core-ui][data-core-dl-mixed] ${row} ${name}::after{content:"STEAM" !important`));
  assert.match(sheet.css, /\[data-core-dl-part="graph"\] rect\[fill\]:not\(\[fill="none"\]\)\{fill:transparent !important\}/);
  assert.equal(pages.DOWNLOADS_BOTTOM_PAD_PX >= checks.DL_FOOTER_PAD_MIN, true);
});

test("AN5: the hero card's three columns never overlap; its graph is drawn transparent; ROM rows carry the ROM badge colours", () => {
  const r = (left, top, right, bottom) => ({ left, top, right, bottom });
  assert.equal(checks.dlHeroVerdict({ columns: [r(0, 0, 400, 168), r(400, 0, 1076, 168), r(1076, 0, 1276, 168)], lines: [r(420, 20, 900, 34), r(420, 40, 900, 66)] })[0].ok, true);
  assert.match(checks.dlHeroVerdict({ columns: [r(0, 0, 420, 168), r(400, 0, 1076, 168)], lines: [] })[0].why, /overlap by 20 px/);
  assert.match(checks.dlHeroVerdict({ columns: [r(0, 0, 400, 168)], lines: [r(420, 20, 900, 40), r(600, 30, 800, 50)] })[0].why, /over each other/);
  const ui = source("CoreDownloads3426.tsx");
  assert.match(ui, /\.core-dlh-graph\{display:block;width:100%;height:\$\{DL_HERO\.graphPx\}px;background:transparent\}/);
  assert.match(ui, /grid-template-columns:minmax\(0,\$\{DL_HERO\.artShare\}%\) minmax\(0,1fr\) \$\{DL_HERO\.actionsPx\}px/);
  assert.match(ui, /border-left:1px solid \$\{DL_HERO\.hairline\}/);
  assert.equal(downloadsUi.DL_HERO.romInk, "#D46BFF");
  assert.equal(downloadsUi.DL_HERO.romFill, "rgba(180,76,255,.18)");
  assert.equal(downloadsUi.DL_HERO.network, "#39D0FF");
});

test("AN5: dlRoms: ROM items reported by the bridge must be listed (a fake bridge's count on <html>)", () => {
  const page = (rows) => new JSDOM(`<!doctype html><html data-core-ui data-core-page="downloads" data-core-dl-reported="2"><body>${rows}</body></html>`).window.document;
  const fail = checks.checks3426Pages(page("")).find((item) => item.id === "dlRoms");
  assert.match(fail.why, /reports 2 ROM download/);
  const pass = checks.checks3426Pages(page('<div data-core-dl-rom="active"></div>')).find((item) => item.id === "dlRoms");
  assert.equal(pass.ok, true);
});

// ---- AM12, AM16: Settings ----

test("AM12: Steam's Controller and Notifications rows (gamepaddialog Field rows under .DialogControlsSection, rgb(35,38,46)) rest as hairline rows", () => {
  assert.ok(sheet.applied.includes("settings-rows-3426"));
  assert.match(sheet.css, /html\[data-core-ui\] \.DialogControlsSection:is\(\[data-core-route="settings"\] \*\) > \.Panel\.Focusable:not\(#core-ui-boost\):not\(#core-ui-boost\):not\(\.gpfocus\):not\(\.gpfocuswithin\):not\(:focus-visible\)\{background-color:transparent !important;background-image:none !important;box-shadow:none !important;border-radius:0 !important;border-bottom:1px solid rgba\(255,255,255,\.07\) !important\}/);
});

test("AM16: Settings' pane keeps the focused row clear of its 40 px clip and rests on a row's top (json/40-settings-2)", () => {
  const pane = cls("settings", "PagedSettingsDialog");
  assert.ok(sheet.css.includes(`html[data-core-ui] ${pane} .DialogContent:not(#core-ui-boost),`));
  assert.match(sheet.css, /\.DialogContent:not\(#core-ui-boost\)\{scroll-padding-top:56px !important;scroll-snap-type:y proximity !important\}/);
  assert.equal(checks.settingsCutVerdict([{ top: 30, bottom: 76, where: "row" }])[0].ok, false);
  assert.equal(checks.settingsCutVerdict([{ top: 56, bottom: 102, where: "row" }])[0].ok, true);
});

// ---- AM15: coverless Library capsule ----

test("AM15: Steam's coverless name overlay is learned (only with the game's own name) and drawn as Core's coverless tile", () => {
  const { window } = new JSDOM(`<!doctype html><div id="tile"><div class="_art"><img alt="Aliens: Fireteam Elite"></div><div class="_3CMVjtuNkVqNt8MqgR3j3j">Aliens: Fireteam Elite</div><div class="badges"></div></div>`);
  const tile = window.document.getElementById("tile");
  const overlay = learned.coverlessNameElement(tile);
  assert.equal(overlay.className, "_3CMVjtuNkVqNt8MqgR3j3j");
  const kept = store();
  learned.resetLearnedCoverlessName();
  assert.equal(learned.learnCoverlessName(overlay, kept, "Some Other Game"), false, "a badge row or another text never qualifies");
  assert.equal(learned.learnCoverlessName(overlay, kept, "Aliens: Fireteam Elite"), true);
  learned.resetLearnedCoverlessName();
  assert.deepEqual(learned.learnedCoverlessName(kept), ["._3CMVjtuNkVqNt8MqgR3j3j"]);
  learned.resetLearnedCoverlessName();
  const { window: covered } = new JSDOM(`<!doctype html><div id="tile"><div class="_art"><img alt="x"></div><div class="badges"></div></div>`);
  assert.equal(learned.coverlessNameElement(covered.document.getElementById("tile")), undefined);
  const css = pages.coverless3426Css("._lib", "._box", ["._3CMVjtuNkVqNt8MqgR3j3j"]);
  assert.match(css, /html\[data-core-ui\] \._lib \._box \._3CMVjtuNkVqNt8MqgR3j3j:not\(#core-ui-boost\):not\(#core-ui-boost\)\{position:absolute !important;/);
  assert.match(css, /linear-gradient\(145deg,#21262D,#12151A\)/);
  assert.match(css, /box-shadow:inset 0 0 0 1px rgba\(255,255,255,0\.08\) !important/);
  assert.equal(pages.coverless3426Css("._lib", "._box", ["._x y"]), "", "no unsafe compound");
});

// ---- AM10: TabMaster ----

test("AM10: TabMaster (a plugin Core manages) is not opened in Quick Access by the tour; Decky's list already hides it", () => {
  assert.match(source("CoreUiTourPanel.tsx"), /&& !managedPluginId\(name\)\);/);
  assert.equal(loadTs("coreLabels.ts", {}, new Map()).managedPluginId("TabMaster"), "tabmaster");
});

// ---- Rules for every 3.4.26 part ----

test("no :has() in the 3.4.26 sources (rules and comments) and the built 3.4.26 rules", () => {
  for (const file of ["corePages3426.ts", "coreLibraryFilters3426.ts", "coreDownloadsHub3426.ts", "CoreDownloads3426.tsx"]) assert.doesNotMatch(source(file), /:has\(/, file);
  const parts = sheet.css.split("\n").filter((part) => /^\/\* (library-filters|game-pages|settings-rows|downloads)-3426 \*\//.test(part));
  assert.equal(parts.length, 4);
  for (const part of parts) assert.doesNotMatch(part, /:has\(/);
  assert.match(source("coreUiChecks.ts"), /\n    \.\.\.checks3426Pages\(doc, dom\), \/\/ 3\.4\.26/);
});

test("AN5: the Downloads footer fade is the approved game-page footer fade, value for value", () => {
  assert.equal(pages.DOWNLOADS_FOOTER_FADE, styles.GAME_FOOTER_FADE);
});
