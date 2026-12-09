// Eternal Core 3.4.19: the 3.4.18 tour's findings and the owner's notes (docs/eternal/QUEUE-3.4.15.md, "Tour 3.4.18 —
// findings for 3.4.19", W1-W17). Regexes that read a source file never use a bare "\n": CI checks out with CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const focus = loadTs("coreFocus.ts", {}, cache);
const fit = loadTs("coreUiTourFit.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCssSource(maps, {}).css;

// ---- W13 (URGENT): Home > Favorites' second row ----

// How far the focused cover's box reaches past its resting box, read from the shared rule's own CSS (any form: 3.4.18's
// scale property and origin, or 3.4.19's transform), for a cover `height` px tall. Steam's spatial navigation reads the
// moved box, so a cover that reaches into the next row leaves nothing below it.
function focusedReach(css, height) {
  const focused = [...css.matchAll(/([^{}]*\.gpfocus[^{}]*)\{([^}]*)\}/g)].map(([, , body]) => body).find(body => /scale/.test(body)) ?? "";
  const scale = Number((focused.match(/scale\(([\d.]+)\)/) ?? focused.match(/scale:([\d.]+)/) ?? [])[1] ?? 1);
  const lift = Number((focused.match(/translate3d\(0, -([\d.]+)px/) ?? [])[1] ?? 0);
  const origins = [...css.matchAll(/transform-origin:\d+% (\d+)%/g)].map(([, y]) => Number(y) / 100);
  const reach = origins.map(originY => ({ up: (scale - 1) * height * originY + lift, down: (scale - 1) * height * (1 - originY) - lift }));
  return { up: Math.max(0, ...reach.map(r => r.up)), down: Math.max(0, ...reach.map(r => r.down)) };
}

test("W13: a focused Favorites cover never reaches into the next row, so Down and Up always find it (fails on 3.4.18)", () => {
  const css = focus.coverFocusCss(".core-home .core-favorite", [".core-home .core-favorite.gpfocus"]);
  // The TV (1348 x 758): eight across, so each cover is about 145 x 217.
  const height = 217;
  const home = source("coreHome.tsx");
  const gapPx = Number((home.match(/FAVORITE_TILE = \{ across: 8, gap: (\d+) \}/) ?? [])[1]) / 1920 * 1348;
  const minGap = Number((home.match(/FAVORITE_ROW_GAP_MIN_PX = (\d+)/) ?? [, 0])[1]);
  const rowGap = Math.max(gapPx, minGap);
  const reach = focusedReach(css, height);
  assert.ok(reach.down < rowGap, `the focused cover reaches ${reach.down.toFixed(1)} px down into a ${rowGap.toFixed(1)} px gap`);
  assert.ok(reach.up < rowGap, `the focused cover reaches ${reach.up.toFixed(1)} px up into a ${rowGap.toFixed(1)} px gap`);
  // The same for the helper, at every origin the edge guard can set.
  for (const originY of focus.COVER_ORIGIN_Y_SHARES) {
    const r = focus.coverFocusReach(height, originY);
    assert.ok(r.down < rowGap && r.up < rowGap, `origin ${originY}`);
  }
  assert.match(home, /row-gap:max\(calc\(\$\{FAVORITE_TILE\.gap\} \/ 1920 \* 100vw\), \$\{FAVORITE_ROW_GAP_MIN_PX\}px\)/);
});

test("W13: on Home's and the Library's grids an unreachable next row fails the tour, never a warning", () => {
  assert.equal(tour.gridWalkFailure("grid", true, 12), "scroll: next row not reachable (12 items below the focus)");
  assert.equal(tour.gridWalkFailure("grid", true, 0), null);
  assert.equal(tour.gridWalkFailure("grid", false, 12), null, "a walk cut short names nothing");
  assert.equal(tour.gridWalkFailure("page", true, 12), null, "other pages keep warnings");
  const engine = source("coreUiTour.ts");
  assert.match(engine, /scroll: scope === "qam" \? false : scope === "game" \? true : "grid",/);
  // 3.4.28 (AW7/AX1): the warning is the walk's and the Core-task check's (warned); a failure still stands alone.
  assert.match(engine, /const warned = failure \? null : \[walkWarning\(summary\), coreTaskWarning3428\(key, perf\)\][^\n]*\n\s+await record\(`\$\{key\}-\$\{n\}`, `\$\{title\} \(\$\{n\}\)`, failure, true, warned, summary\);/, "the failure is the page's failure");
  assert.match(source("CoreUiTourPanel.tsx"), /lower: \(\) => \{/, "the walker counts what lies below the row it stopped on");
});

// ---- W1: the results dialog fits ----

test("W1: the results dialog fits the 1348 x 758 safe area: header and chips on top, the list scrolling, the buttons on screen", () => {
  const rows = fit.resultsVisibleRows(fit.TOUR_SAFE_AREA.height);
  assert.ok(rows >= fit.RESULTS_MIN_ROWS, `${rows} rows show at 758 px`);
  assert.ok(fit.resultsChromePx() + 2 * fit.RESULTS_MARGIN_PX + fit.RESULTS_LAYOUT.rowPx * 3 < fit.TOUR_SAFE_AREA.height, "everything but the list leaves room for it");
  // The measurement: a dialog running off the top and the bottom (3.4.18's photo) is brought inside the margins.
  let max = fit.nextResultsMaxHeight(undefined, { top: -120, bottom: 880, viewportHeight: 758, scale: 1 });
  assert.equal(max, 758 - 2 * fit.RESULTS_MARGIN_PX);
  // A modal Steam keeps 60 px from the top: the next pass takes off what still pokes out at the bottom.
  max = fit.nextResultsMaxHeight(max, { top: 60, bottom: 60 + max, viewportHeight: 758, scale: 1 });
  assert.ok(60 + max <= 758 - fit.RESULTS_MARGIN_PX, "inside after the second pass");
  // A scaled modal (Steam's zoom): the max-height is in the dialog's own pixels.
  assert.equal(fit.nextResultsMaxHeight(undefined, { top: 0, bottom: 2000, viewportHeight: 758, scale: 2 }), Math.floor((758 - 48) / 2));
  assert.equal(fit.resultsFits({ top: 24, bottom: 734, viewportHeight: 758 }), true);
  assert.equal(fit.resultsFits({ top: -10, bottom: 700, viewportHeight: 758 }), false);
  const panel = source("CoreUiTourPanel.tsx");
  const css = panel.slice(panel.indexOf("export const resultsCss"), panel.indexOf("function statusWord"));
  assert.match(css, /\.core-tour \.core-tour-row\{[^\r\n]*background:transparent;background-image:none;box-shadow:none/, "rows sit on the Starfield");
  assert.match(css, /\.core-tour \.core-tour-row\.gpfocus,\.core-tour \.core-tour-row:focus\{\$\{coreFocus\("row"/, "the focused row: grey plate, crimson bar");
  assert.match(css, /padding:0 16px 0 \$\{CORE_FOCUS\.gutterPx \+ 7\}px/, "the bar has its own gutter");
  assert.match(css, /\$\{corePrimaryCss\("\.core-tour \.core-tour-actions \.DialogButton"/, "buttons: gunmetal, crimson only on focus");
  assert.match(css, /\.core-tour \.core-tour-list\{[^\r\n]*flex:1 1 auto[^\r\n]*min-height:0[^\r\n]*overflow-y:auto/);
  assert.match(css, /\.core-tour \.core-tour-actions\{display:flex;flex-direction:column;flex:none/, "the buttons never shrink away");
  assert.match(panel, /<Focusable className="core-tour-list" flow-children="column" onCancelButton=\{done\}>/, "one column of focusable rows");
  assert.match(panel, /<Focusable key=\{page\.key\} className="core-tour-row" onActivate=\{\(\) => undefined\} noFocusRing=\{true\}>/);
  assert.match(panel, /React\.useEffect\(\(\) => fitResultsDialog\(box\.current\), \[\]\);/);
});

// ---- W2, W3: the tour ----

test("W2: only items never focused AND below the last capture are unreachable; Settings walks its content pane", () => {
  assert.equal(tour.belowLastCapture(760, 758), true);
  assert.equal(tour.belowLastCapture(300, 758), false, "on screen when captured: passed, not unreachable");
  const engine = source("coreUiTour.ts");
  assert.match(engine, /expect: \{ route: \/settings\/ \}, scroll: "content" \}\);/);
  assert.match(engine, /if \(safe\(\(\) => deps\.steam\.route\(\), route\) !== route\) \{ log\(`\$\{key\}: the walk left the page, stopped`\); break; \}/, "a walk never changes the page");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /if \(mode === "content"\) \{\r?\n\s+const pane = settingsContent\(\);\r?\n\s+if \(!pane\) return undefined;/, "no content pane: no walk (never the sidebar)");
  assert.match(panel, /if \(next !== current && !scroller\.contains\(next\)\) return \{ moved: false/, "a focus that leaves the scroller ends the walk");
  assert.match(panel, /await scrollSettled\(scroller\);/, "measured once the scroll holds still");
});

test("W3: no step for the retired Plugins tab; plugin panels through their own route; the controller page by the sidebar's open row", () => {
  assert.ok(!tour.FALLBACK_PAGES.qam.includes("qam-decky"));
  const engine = source("coreUiTour.ts");
  assert.match(engine, /if \(id === DECKY_QAM_TAB\) \{ await decky\(\); continue; \}/);
  // 3.4.21 (Y18): the plugin is chosen, then Decky's tab (asked back for these captures) opens.
  assert.match(engine, /enter: \(\) => \{ deps\.steam\.openDeckyPlugin!\(name\); deps\.steam\.openQam\?\.\(DECKY_QAM_TAB\); \}/);
  assert.match(source("CoreUiTourPanel.tsx"), /if \(category\) \{ try \{ if \(settingsPageShownLink\(category\)\) return true; \}/);
  const merge = source("coreSettingsMerge.tsx");
  assert.match(merge, /if \(wanted && settingsMergeStatus\.active && settingsPageShown\(wanted\)\) return;/, "a page on screen is not navigated away from");
  assert.match(merge, /const concrete = wanted === "controller" \? controllerSettingsRoute\(\(window as any\)\.ControllerStore\) : undefined;/);
});

test("W3: the screensaver is held off during a tour and given back, also after a reload", () => {
  const awake = loadTs("coreTourAwake.ts", {}, new Map());
  const writes = [];
  const store = { clientSettings: { screensaver_current_id: "Core Starfield", screensaver_idle_time: 300 }, SetClientSetting(key, value) { writes.push([key, value]); this.clientSettings[key] = value; } };
  const memory = new Map();
  const storage = { getItem: key => memory.has(key) ? memory.get(key) : null, setItem: (key, value) => memory.set(key, value), removeItem: key => memory.delete(key) };
  assert.equal(awake.screensaverDelayKey(store), "screensaver_idle_time");
  const hold = awake.holdScreensaver(store, storage);
  assert.deepEqual(plain(hold), { key: "screensaver_idle_time", value: 300 });
  assert.equal(store.clientSettings.screensaver_idle_time, awake.SCREENSAVER_HOLD_VALUE);
  assert.ok(memory.has(awake.SCREENSAVER_HOLD_KEY), "kept for a reload");
  // Steam's interface reloads mid-tour: Core's next start gives the delay back.
  assert.equal(awake.releaseStaleHold(store, storage), true);
  assert.equal(store.clientSettings.screensaver_idle_time, 300);
  assert.ok(!memory.has(awake.SCREENSAVER_HOLD_KEY));
  assert.equal(awake.releaseStaleHold(store, storage), false, "nothing held, nothing changed");
  assert.equal(awake.holdScreensaver({ clientSettings: { screensaver_current_id: "x" } }, storage), undefined, "no delay key: left alone");
  const panel = source("CoreUiTourPanel.tsx");
  // 3.4.21 (Y9): through Steam's own setting writer.
  assert.match(panel, /saver = holdScreensaver\(screensaverSettingsStore\(\), storage, clientSettingWriter\(\)\);/);
  assert.match(panel, /releaseScreensaver\(screensaverSettingsStore\(\), storage, saver, clientSettingWriter\(\)\);/);
});

test("W3: the Steam menu capture gets a focused entry (DOM focus, then Steam's own gamepad Down)", () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /export const MENU_FOCUS_PASSES = 4;/);
  assert.match(panel, /if \(pass === 0 && typeof target\.focus === "function"\) target\.focus\(\);\r?\n\s+else pressDown\(/);
});

// ---- W12: Kinetic Dock ----

test("W12: one shared cover-focus rule, Kinetic Dock: tokens, one transform, sheen, bar, neighbour dim, edge origins, reduced motion", () => {
  const K = focus.CORE_COVER_FOCUS;
  assert.deepEqual([K.liftPx, K.scale, K.durInMs, K.durOutMs, K.barWidthPx, K.barHeightPx, K.barBottomPx], [8, 1.022, 222, 190, 28, 3, 4]);
  assert.equal(K.focusedShadow, "0 16px 26px -6px rgba(0, 0, 0, 0.9)", "no white ring on art (Vonn's guide)");
  const css = focus.coverFocusCss(".t", ".t.gpfocus");
  assert.match(css, /\.t\{position:relative !important;overflow:hidden !important;transform-origin:50% 50% !important;[^}]*scale:none !important;translate:none !important;transform:none !important/, "Steam's scale cleared at rest");
  assert.match(css, /\.t\.gpfocus\{z-index:20 !important;scale:none !important;translate:none !important;transform:translate3d\(0, -8px, 0\) scale\(1\.022\) !important;filter:brightness\(1\.07\) contrast\(1\.04\) !important/, "one transform on focus");
  assert.match(css, /\.t\[data-core-edge~="bottom"\]\{transform-origin:50% 88% !important\}/);
  assert.match(css, /\.t\[data-core-edge~="bottom"\]\[data-core-edge~="right"\]\{transform-origin:76% 88% !important\}/);
  // 3.4.20 (X19): no neighbour dim; (X10) nothing promoted at rest, only the focused cover.
  assert.doesNotMatch(css, /data-core-cover-grid|brightness\(0\.78\)/, "no neighbour dim");
  assert.match(css, /\.t\{[^}]*will-change:auto !important/);
  assert.match(css, /\.t\.gpfocus\{[^}]*will-change:transform !important/);
  assert.doesNotMatch(css, /:has\(/, "no :has() in the cover rule (item 33's scroll lag)");
  assert.match(css, /\.t\.gpfocus::before\{animation:coreCoverSheen 420ms/);
  assert.match(css, /\.t::after\{[^}]*bottom:4px !important;width:28px !important;height:3px !important;[^}]*background:#E0314A !important;box-shadow:0 2px 10px 4px rgba\(0, 0, 0, 0\.65\) !important;transform:translateX\(-50%\) scaleX\(0\.25\) !important;opacity:0/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{\.t,\.t::after\{transition:none !important\}\.t::before\{animation:none !important;display:none !important\}\}/);
  // Every cover grid takes it: the Library and Search (Steam's), Home's shelf, Favorites and Recents, the console grids.
  const capsule = part(sheet({ library: { GamepadLibrary: "_L" }, portrait: { LibraryItemBox: "_C" }, searchresults: { GamepadSearch: "_S", ResultsRow: "_R", ResultTemplate: "_T" } }), "capsule-focus");
  assert.match(capsule, /\._S\._S \._C\._C:is\(\.gpfocus[^{]*\{z-index:20/, "Search's covers too");
  for (const [file, selector] of [["coreHomeScreen.tsx", ".core-row .core-tile"], ["coreHomeScreen.tsx", ".core-two .core-two-row .core-tile"], ["coreHome.tsx", ".core-home .core-favorite"], ["coreCollectionPage.tsx", ".core-collection .core-ctile"]])
    assert.ok(source(file).includes(`\${coverFocusCss("${selector}"`), `${file}: ${selector}`);
  // The edge guard: the edges a cover sits at.
  assert.deepEqual(focus.coverEdges({ left: 400, right: 545, top: 500, bottom: 710 }, { width: 1348, height: 758 }, 717), ["bottom"]);
  assert.deepEqual(focus.coverEdges({ left: 20, right: 165, top: 100, bottom: 317 }, { width: 1348, height: 758 }, 717), ["left"]);
  assert.deepEqual(focus.coverEdges({ left: 1200, right: 1330, top: 100, bottom: 317 }, { width: 1348, height: 758 }), ["right"]);
  const edge = loadTs("coreCoverEdge.ts", {}, new Map());
  // 3.4.20 (X10, X11): the focused cover from Steam's focused element: itself, the cover around it, or one just inside it.
  const cover = { parentElement: null };
  const wrapper = { closest: () => null, querySelector: () => cover };
  cover.parentElement = wrapper;
  assert.equal(edge.coverOf(wrapper, ".x"), cover, "the cover inside the focused wrapper");
  assert.equal(edge.coverOf({ closest: () => "own" }, ".x"), "own");
  assert.equal(edge.coverOf({ closest: () => null, querySelector: () => ({ parentElement: { parentElement: { parentElement: null } } }) }, ".x"), undefined, "never a cover deep inside a container");
});

test("W12, W4: the coverClip probe: the whole focused cover and its bar on screen, above the footer", () => {
  assert.equal(plain(checks.coverOnScreen({ left: 10, right: 150, top: 500, bottom: 740 }, { width: 1348, height: 758 }, 717)).ok, false, "under the footer");
  assert.equal(plain(checks.coverOnScreen({ left: 10, right: 150, top: 480, bottom: 700 }, { width: 1348, height: 758 }, 717)).ok, true);
  assert.equal(plain(checks.coverOnScreen({ left: 10, right: 150, top: -6, bottom: 200 }, { width: 1348, height: 758 }, 717)).ok, false, "cut at the top");
  assert.match(source("coreUiSnapshot.ts"), /checkCoverOnScreen\(pick, docs\[index\]\)/);
});

// ---- W5, W8, W14: tab rows and game pages ----

test("W14a, W5: a tab row's one marker comes from the tab Steam marks open, never from the focus", () => {
  const TABS = { library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR" } };
  const tabs = part(sheet(TABS), "library-tabs");
  assert.match(tabs, /\._T\._T\._S\._S \._TT\._TT::after,[^{]*\{opacity:1 !important;background-color:#E0314A/, "the open tab's line");
  assert.doesNotMatch(tabs, /_T\._T:is\(\.gpfocus\)[^{]*\{background-color:#4B545D/, "no plate from the focus");
  assert.doesNotMatch(tabs, /:is\(\.gpfocus\) \._TT\._TT::after\{opacity:0/, "the focus never hides the open tab's line");
  // The palette reader's focus looks never land on a tab (the pill plate and second line on Community and Mods).
  const palette = part(sheet({ library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T" } }), "game-palette");
  assert.match(palette, /:not\(\._T\._T\):not\(\._T\._T \*\):not\(:has\(\.Focusable\)\)/);
  // L1 / R1: after a bumper the focus landing on a tab never re-opens the old one.
  const follow = source("coreTabFollow.ts");
  assert.match(follow, /if \(now\(\) - bumperAt < BUMPER_QUIET_MS\) return;/);
});

test("W14b, W14c, W10: the Library's nine tabs on one line without glyphs; no tab slide; L1 / R1 on game and ROM rows", () => {
  const TABS = { library: { GamepadLibrary: "_L" }, tabbedpage: { Tab: "_T", TabTitle: "_TT", Selected: "_S", TabRow: "_TR", ContentTransition: "_CT" } };
  const lib = part(sheet(TABS), "library-tabs");
  assert.doesNotMatch(lib, /content:"L1"/);
  assert.match(lib, /\._CT\._CT,[^{]*\._CT\._CT > \*\{transition:none !important;animation:none !important/);
  assert.match(lib, /\[class\*="Placeholder"\][^{]*\{background-color:#0E1116/);
  assert.deepEqual(plain(styles.TAB_DENSITY.find(step => step.from === 9)), { from: 9, padPx: 7, gapPx: 5 });
  const game = part(sheet({ appdetails: { AppDetailsContainer: "_ADC" }, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" } }), "game-screen-two");
  // 3.4.19 (W19, the owner's decision superseding W10 for game pages): no L1 / R1 on Steam's or the ROM page's tab row.
  assert.doesNotMatch(game, /content:"L1"|content:"R1"/);
  assert.match(source("coreUiStyles.ts"), /\.romm-game-view \.romm-tab-bar::before,\$\{ROOT\} \.romm-game-view \.romm-tab-bar::after\{\$\{imp\(\{ content: "none", display: "none" \}\)\}\}/);
});

test("W6, W7, W8, W9, W11, W16, W17: Media, boxes, game pages, the power menu, Voice, the controller stat, downloads", () => {
  const css = sheet({ appview: { ScrollContainer: "_SC" } });
  assert.match(part(css, "game-footer-clear"), /\[data-core-page-scrolled\]\[data-core-page="game"\] \*\) \._SC\._SC\{clip-path:inset\(0 0 41px 0\)/, "content stops at the footer");
  const ui = source("coreUiStyles.ts");
  assert.match(ui, /\[data-react-nav-root\]:is\(html\[data-core-page="media"\]:has\(\.core-media-empty\) \*\)/, "Media's empty page: nothing filled");
  assert.match(ui, /\$\{ROOT\} \$\{FORGE_BOXES\}\{\$\{imp\(NO_BOX\)\}\}/, "Forge's boxes are no boxes");
  assert.match(source("club/ClubTab.tsx"), /\.ph-club-box\{border:0;background:transparent;box-shadow:none/);
  assert.equal(styles.CORE_UI_HOSTS.find(host => host.id === "power-menu").cover, true, "the power menu's Starfield is the screen");
  assert.match(source("coreUi.ts"), /const coverView: any = surface\.host\.cover/);
  const voice = loadTs("voiceReport.ts", {}, new Map());
  assert.equal(voice.micView({ mic: { state: "live", hotkey: "Ctrl+Alt+M" } }, "en").detail, "");
  assert.match(ui, /export const STAT_ICON_ONLY = /, "the controller stat hidden by the sheet before the first paint");
  const ring = loadTs("coreAvatarRing.ts", {}, new Map());
  assert.deepEqual(plain(ring.downloadRingState({ appid: 5, bytes_downloaded: 50, bytes_to_download: 100, paused: true })), { percent: 50, paused: true });
  assert.deepEqual(plain(ring.downloadRingState({ appid: 5, bytes_downloaded: 25, bytes_to_download: 100 })), { percent: 25, paused: false });
  assert.equal(ring.downloadRingState({ appid: 5 }), undefined);
  const avatar = part(sheet({ header: { Header: "_H" } }), "avatar-ring");
  assert.match(avatar, /data-core-dl-paused\][^{]*\{filter:grayscale\(0\.6\) brightness\(0\.65\)/);
  assert.match(avatar, /transition:opacity 280ms ease/);
  const dl = part(sheet({ downloads: { DownloadsPage: "_DP", SectionItem: "_SI", SectionItemStatus: "_ST" } }), "downloads-page");
  assert.match(dl, /--gpSystemLightBlue:#E0314A/);
  assert.match(dl, /background-color:rgba\(12, 15, 20, 0\.6\)/);
  assert.doesNotMatch(dl, /linear-gradient\(90deg/, "no gradient on the banner");
});

test("W15: Controller layout goes to Steam's configurator in a game, else Steam Settings > Controller at its concrete route", () => {
  const native = loadTs("controllerNative.ts", {}, new Map());
  const store = { GetControllers: () => [{ nControllerIndex: 2, strName: "Pad", unVendorID: 1, unProductID: 2 }] };
  assert.equal(native.controllerLayoutRoute(730, store), "/app/730/controllerconfigurator/main");
  assert.equal(native.controllerLayoutRoute(0, store), "/settings/controller/controller/2");
  assert.equal(native.controllerLayoutRoute(0, { GetControllers: () => [] }), undefined, "no controller: the sidebar row");
  assert.match(source("ControlCenter.tsx"), /const route = controllerLayoutRoute\(appId, \(window as any\)\.ControllerStore\);/);
  assert.doesNotMatch(source("ControlCenter.tsx"), /Navigate\?\.\("\/settings\/controller"\)/, "never the bare route Steam answers with its first page");
});

// ---- W18: the TV volume slider ----

function writerHarness() {
  const quick = loadTs("coreQuickTv.ts", {}, new Map());
  let now = 0;
  const timers = [];
  const sent = [];
  const resolvers = [];
  const writer = quick.createTvVolumeWriter({
    send: level => { sent.push([now, level]); return new Promise(resolve => resolvers.push(resolve)); },
    now: () => now,
    schedule: (run, ms) => { const timer = { at: now + ms, run }; timers.push(timer); return timer; },
    cancel: timer => { const i = timers.indexOf(timer); if (i >= 0) timers.splice(i, 1); },
  });
  const advance = async ms => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > end) break;
      timers.shift(); now = next.at; next.run();
      await Promise.resolve();
    }
    now = end;
  };
  const answer = async () => { resolvers.shift()?.(); await Promise.resolve(); await Promise.resolve(); };
  return { quick, writer, sent, advance, answer, tick: ms => { now += ms; } };
}

test("W18: the TV volume is written at most once per 120 ms, leading and trailing, one write at a time, the last value always sent", async () => {
  const h = writerHarness();
  assert.equal(h.quick.TV_VOLUME_WRITE_MS, 120);
  // A held D-pad: a tick every 40 ms from 10 to 21.
  h.writer.input(10);
  for (const level of [12, 14, 17, 21]) { await h.advance(40); h.writer.input(level); }
  assert.deepEqual(h.sent.map(([, level]) => level), [10], "leading: the first value at once; the rest wait for the write in flight");
  await h.answer();
  await h.advance(200);
  assert.deepEqual(h.sent.map(([, level]) => level), [10, 21], "trailing: only the latest value, never the stale ones in between");
  await h.answer();
  await h.advance(500);
  assert.equal(h.sent.length, 2, "nothing more once input stopped and the last value went");
  for (let i = 1; i < h.sent.length; i++) assert.ok(h.sent[i][0] - h.sent[i - 1][0] >= 120, "never faster than 120 ms");
});

test("W18: the TV's reports are not taken while the slider moves, while a write is in flight, or for 600 ms after the last move", async () => {
  const h = writerHarness();
  assert.equal(h.quick.TV_VOLUME_LOCKOUT_MS, 600);
  assert.equal(h.writer.accepts(), true, "at rest the TV's value is shown");
  h.writer.input(38);
  assert.equal(h.writer.accepts(), false, "a write in flight: the echo (37) is older than the slider");
  await h.answer();
  await h.advance(300);
  assert.equal(h.writer.accepts(), false, "still inside the lockout");
  await h.advance(301);
  assert.equal(h.writer.accepts(), true, "600 ms after the last move: the TV's value again");
  const source = readFileSync(join(here, "..", "src", "ControlCenter.tsx"), "utf8");
  assert.match(source, /if \(alive && tvVolumeWriter\.current\.accepts\(\)\) setTvAudio\(parseTvAudio\(value\)\);/, "the poll waits for the lockout");
  assert.match(source, /tvVolumeWriter\.current\.input\(level\);/);
  assert.equal(h.quick.TV_SLIDER_GLIDE, "90ms cubic-bezier(0.22,0.9,0.3,1)");
});
