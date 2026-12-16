// Eternal Core, in-game: the Steam-bound half of coreInGame.ts and coreGameColumn.ts (the pure halves are tested alone).
import { DFL, SP_REACT as React } from "./decky";
import { chooseOverlayLevel, logToAgent, readCoreQuick, requestDashboardSteamFocus } from "./api";
import { createSettingsHandoff, focusedQuickAccessDocument, installInGame, IN_GAME_LOG, overlayWindows, qamFocusWhere } from "./coreInGame";
import { collectorAchievementsOpener, createGameColumnPatcher, findListOwner, gameColumnEntries, isShortcutApp, ownerShape, romGuideSearchUrl, romTitleAndConsole, rowKeyOf } from "./coreGameColumn";
import { refreshSteamMenu, setSteamMenuGameColumn } from "./steamMenuRegistry";
import { walkthroughGameName } from "./coreWalkthroughMenu";
import { romAchievementsLabel, romGuidesLabel, walkthroughLabel } from "./coreGuides";
import { openWalkthrough } from "./coreGamePage";
import { CORE_UI_CLASS_MAPS_KEY, popupDocuments, steamUiDocuments } from "./coreUi";
import { plainSelector } from "./coreUiStyles";
import { applyInGame, clearInGame, inGameLine3424, INGAME_LAYOUT_MS, leafTexts, measureInGameMenu3424, PREVIEW_CLASS, previewFromTexts, previewWords, type InGameMeasure3424, type InGameSelectors3424 } from "./coreInGameLayout";
import { coreUiSnapshotControl } from "./coreUiSnapshot";
// 3.4.26 (AN9): the game overlay's documents, what Core installed into them, the in-game pass's focus and scroll checks.
import { requestPopupRescan } from "./coreUi";
// 3.4.28 (agent m4/3428-ingame: BB3, BA6/BC1/BC3): Steam's focus taken on purpose; Quick Access over a game.
import { focusQamPanel, followFocus, guardPanes, QAM_OPEN_ATTRIBUTE, QAM_OPEN_FOCUS_MS, takeSteamFocus } from "./core3428InGame";
// 3.5.1 (stream C: BF2, BE3, BE4): the web hand-off, the overlay guard, the focus walked like the controller, the edges.
import { createWebHandoff, INGAME_CONTROLLER_ATTRIBUTE, INGAME_WEB_ATTRIBUTE, markEdges3501, markGuard, overlayGuard, overlayGuardKey, guardLine, rowHoldsFocus, walkFocusToRow, webHandoffVerdict, WEB_HANDOFF_KEY, type FocusWalk, type WebHandoffStep } from "./core3501InGame";
import { leaveOverlaySettings } from "./coreInGame";
import { walkthroughUrl } from "./coreGameView";
import { coreNote } from "./coreNotes";
import { EXIT_CHOSEN_KEY_3508, exitQuiet3508, foldVerdict3508, handoffHeld3508 } from "./core3508"; // 3.5.8 (Tour safety, in-game menu scroll)
import { menuScrollerOf3508, startWebWatch3508, watchMenuScroll3508, webWatchState3508 } from "./core3508Runtime"; // 3.5.8
import { mainPath } from "./coreConfiguratorReturn";
import { tourRunning } from "./coreTourGuard";
// 3.5.2 milestone 1 (BE2: the wrapped list rendered at once, its timing; BF1: the walk down the overlay's Steam menu).
import { afterSnapshots, createHandoffGate, handoffDryRun, markPerfOverlay, menuVisibleSpan, PERF_PROBE_ATTRIBUTE, perfOverlayVerdict, perfStyled, rerenderOwner, walkMenuDown, type MenuWalk, type PerfOverlaySeen } from "./core3502M1";
import { applyOverlayLevel, overlaySource, readOverlayLevel, readSteamOverlayLevel, type OverlayLevel } from "./coreQuickOverlay";
import { coreOverlayDriver, parseHud, perfOverlay3503Verdict, type PerfOverlay3503Seen } from "./core3503Perf";
// 3.5.2 (Mark V milestone 4): the in-game Controller menu (Control Map) in the layout card's place.
import { drawControlMap, listenQuickControls, placeControlMap, stopQuickControls } from "./core3502ControlRuntime";
import { bigPictureMenuLooked, parseFrameAccess, menuDocRoles, menuDocWord, pickInGameMenu, popupUid, type MenuDocRole, type MenuDocSeen } from "./core3504";
import { OWNER_HOOKS, ownerHookAfter, ownerHookStep, type OwnerHookSource, type OwnerHookState } from "./core3503InGame";
import { INGAME_FOCUS_ATTRIBUTE } from "./coreInGameLayout";
import { focusMoved, INGAME_DOWN_ATTRIBUTE, INGAME_PASS_ATTRIBUTE, INGAME_QAM_SCROLL_ATTRIBUTE, isOverlayDocTitle, openPanelDoc, OVERLAY_REPORT_MS, overlayDocState, overlayInstallLine, overlaySideOf, scrollVerdict, type OverlayDocState, type OverlaySide } from "./coreInGameLayout";

const EWindowBringToFront_AndForceOS = 1;
const windowStore = () => (window as any).SteamUIStore?.WindowStore ?? (DFL as any)?.Router?.WindowStore;
const runningApp = () => { const id = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any)?.Router?.MainRunningAppID ?? 0); return Number.isFinite(id) ? id : 0; };
const log = (line: string) => { try { logToAgent(line); } catch { /* Diagnostics only. */ } };

// Big Picture in front of the running game, at `path` when one is given: the agent's focus helper and Steam's own
// BringToFront first (Task manager's way over a game), then Big Picture's router. Answers whether the helper confirmed it.
// 3.5.2 (item 6, core3502M1.ts): an automatic in-game snapshot and a hand-off to Big Picture never overlap.
export const handoffGate = createHandoffGate();
export async function bringBigPictureForward(path?: string): Promise<boolean> {
  handoffGate.handoff(Date.now());
  let front = false;
  try { front = await requestDashboardSteamFocus(); } catch { front = false; }
  try { (window as any).SteamClient?.Window?.BringToFront?.(EWindowBringToFront_AndForceOS); } catch { /* Already in front. */ }
  try { (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ }
  if (path) { try { (DFL as any).Navigation?.Navigate?.(path); } catch { /* Big Picture stays where it is. */ } }
  return front;
}

// The game column's Walkthrough: the YouTube search for the game (a ROM without its platform suffix). From a game's overlay
// the search opens in Big Picture's browser, which is then brought over the game (the same hand-off as Settings).
function walkthroughFromColumn(app: any, instance: any) {
  const raw = String(app?.display_name ?? "").trim();
  const name = isShortcutApp(app) ? walkthroughGameName(raw) : raw;
  if (!name) return;
  const overlay = (() => { try { return instance?.IsGamepadUIOverlayWindow?.() === true; } catch { return false; } })();
  log(`${IN_GAME_LOG}: Walkthrough chosen in the game's column (${overlay ? "game overlay" : "Big Picture"}, app ${Number(app?.appid) || 0})`);
  // 3.5.1 (BF2): never a web page over the game: the overlay steps back to the game, Big Picture comes forward, then the
  // page opens there; one hand-off at a time (core3501InGame.ts createWebHandoff).
  if (!overlay) { openWalkthrough(name); return; }
  webHandoff(walkthroughUrl(name), "Walkthrough", true, instance);
}

// A ROM's Achievements from the game column: The Collector opens the ROM's page on its achievements (Your stuff) in Big
// Picture, which is then brought over the game (the same hand-off as Settings and Walkthrough).
// 3.4.22 (Z34): the row is drawn for every ROM; when The Collector's bridge is not there at that moment, the ROM's own page
// opens in Big Picture instead (where The Collector draws its achievements), so the row is never a dead end.
function achievementsFromColumn(app: any, instance: any) {
  const open = collectorAchievementsOpener(window);
  const id = Number(app?.appid) || 0;
  if (!id) return;
  const overlay = (() => { try { return instance?.IsGamepadUIOverlayWindow?.() === true; } catch { return false; } })();
  log(`${IN_GAME_LOG}: ROM Achievements chosen in the game's column (${overlay ? "game overlay" : "Big Picture"}, app ${id}, bridge ${open ? "there" : "missing"})`);
  if (overlay) { try { instance.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  if (!open) { void bringBigPictureForward(`/library/app/${id}`).then(front => log(`${IN_GAME_LOG}: ROM page opened for Achievements, Big Picture ${front ? "in front" : "front not confirmed"}`)); return; }
  void open(id).then(answer => {
    log(`${IN_GAME_LOG}: The Collector answered ${answer?.ok ? "ok" : String(answer?.reason ?? "no answer")}`);
    if (answer?.ok && overlay) void bringBigPictureForward().then(front => log(`${IN_GAME_LOG}: hand-off taken for Achievements, Big Picture ${front ? "in front" : "front not confirmed"}`));
    else if (!answer?.ok) void bringBigPictureForward(`/library/app/${id}`).then(front => log(`${IN_GAME_LOG}: ROM page opened for Achievements, Big Picture ${front ? "in front" : "front not confirmed"}`));
  }).catch(() => log(`${IN_GAME_LOG}: The Collector did not answer`));
}

// 3.4.22 (Z34, Vonn's decision): a ROM's Guides opens a guide search for the game ("<title> <console> guide") in Big
// Picture's browser, which is then brought over the game (the same hand-off as Achievements). The console comes from the
// shortcut's name (The Collector names ROM shortcuts "<title> (<console>)").
function guidesFromColumn(app: any, instance: any) {
  const { title, console: platform } = romTitleAndConsole(app?.display_name, walkthroughGameName);
  const url = romGuideSearchUrl(title, platform);
  if (!url) return;
  const overlay = (() => { try { return instance?.IsGamepadUIOverlayWindow?.() === true; } catch { return false; } })();
  log(`${IN_GAME_LOG}: ROM Guides chosen in the game's column (${overlay ? "game overlay" : "Big Picture"}, app ${Number(app?.appid) || 0}, console ${platform ? "known" : "unknown"})`);
  // 3.5.1 (BF2): the same hand-off as Walkthrough (a web page is never opened over the game).
  if (overlay) { webHandoff(url, "ROM Guides", true, instance); return; }
  try { (DFL as any).Navigation?.NavigateToExternalWeb?.(url); } catch { log(`${IN_GAME_LOG}: the guide search could not open`); }
}

// ---- 3.5.1 (BF2): every web page Core opens from a game's overlay ----
const openExternalWeb = (url: string): boolean => { try { (DFL as any).Navigation?.NavigateToExternalWeb?.(url); return true; } catch { return false; } };
let handoffInstance: any;
const runWebHandoff = createWebHandoff({
  now: () => Date.now(), defer: (run, ms) => { setTimeout(run, ms); }, log,
  // The window that asked steps back to the running game; without one (the menu row's path), every overlay window.
  leaveOverlay: () => {
    const target = handoffInstance; handoffInstance = undefined;
    if (target) return leaveOverlaySettings(target);
    const left = overlayWindows(windowStore()).map(win => leaveOverlaySettings(win));
    return left.length ? left.join("+") : "none";
  },
  bringForward: () => bringBigPictureForward(),
  // 3.5.8 (in-game Walkthrough on a blank starfield): the page is watched; a spinner, then the page, else Core's fallback
  // with Back (core3508Runtime.ts startWebWatch3508). B always gets out.
  openWeb: url => { const ok = openExternalWeb(url); if (ok && runningApp() > 0) watchWalkthroughPage(); return ok; },
});
const mainWindow = () => { try { return (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance; } catch { return undefined; } };
function watchWalkthroughPage(): void {
  startWebWatch3508({
    doc: () => { try { return mainWindow()?.BrowserWindow?.document; } catch { return undefined; } },
    route: () => mainPath(window),
    front: () => { try { return mainWindow()?.BrowserWindow?.document?.hasFocus?.() === true; } catch { return false; } },
    locale: () => { try { return String((window as any).navigator?.language ?? "en"); } catch { return "en"; } },
    now: () => Date.now(),
    every: (run, ms) => setInterval(run, ms), stop: handle => clearInterval(handle),
    back: () => { const id = runningApp(); try { if (id > 0) (DFL as any).Navigation?.Navigate?.(`/library/app/${id}`); else (DFL as any).Navigation?.NavigateBack?.(); } catch { /* Steam's own. */ } },
    log,
  }, "Walkthrough");
}
export function webHandoff(url: string | undefined, what: string, overlay: boolean, instance?: any): WebHandoffStep[] {
  handoffInstance = instance;
  // 3.5.2 (item 6): never while an automatic snapshot is being taken.
  handoffGate.handoff(Date.now());
  if (handoffGate.snapshotInFlight()) {
    log(`${IN_GAME_LOG}: ${what} waits for the in-game snapshot to finish`);
    void afterSnapshots(handoffGate, () => { handoffInstance = instance; runWebHandoff(url, what, overlay); }, ms => new Promise<void>(resolve => { setTimeout(resolve, ms); }));
    return [];
  }
  return runWebHandoff(url, what, overlay);
}
// For coreGuides.tsx's menu row (read there without an import): a web page asked for from a game overlay's window.
try { (globalThis as any)[WEB_HANDOFF_KEY] = (url: string, what: string) => webHandoff(url, what, true); } catch { /* The row keeps its own path. */ }

// 3.4.23 (AC14, Vonn and Gemini 01:21): the compact controller layout card (3.4.24: drawn by ensurePreviewCard below).
// The card's slide-in (Core UI's sheet holds no at-rules; the card brings its own).
export const PREVIEW_KEYFRAMES = "@keyframes core-ingame-preview-in{from{opacity:0;translate:24px 0}to{opacity:1;translate:0 0}}";

export function installCoreInGame(locale: () => string): () => void {
  let wasReady = false, lastDrawn = "", lastMissing = "", lastMissingRefresh = 0;
  const patcher = createGameColumnPatcher(React.createElement as any, {
    entries: (app, instance) => gameColumnEntries(app, { walkthrough: walkthroughLabel(locale()), achievements: romAchievementsLabel(locale()), guides: romGuidesLabel(locale()) },
      { walkthrough: () => walkthroughFromColumn(app, instance), achievements: () => achievementsFromColumn(app, instance), guides: () => guidesFromColumn(app, instance) }),
    drawn: (app, count) => {
      const key = `${Number(app?.appid) || 0}:${count}`;
      if (key !== lastDrawn) { lastDrawn = key; log(`${IN_GAME_LOG}: game column entries drawn (${count}) for app ${Number(app?.appid) || 0}`); }
      if (!wasReady && patcher.ready()) { wasReady = true; setTimeout(refreshSteamMenu, 0); }
    },
    // 3.4.24 (AD16): the compact controller layout card is Core's own element in the overlay's window (installInGameLayout),
    // no longer an extra row of Steam's list (it never showed: the list's column clips it, and its has-selector rule looked in
    // the wrong column).
    app: () => { const id = runningApp(); try { return id ? (window as any).appStore?.GetAppOverviewByAppID?.(id) ?? { appid: id } : undefined; } catch { return id ? { appid: id } : undefined; } },
    // 3.4.22: what the step saw instead goes into the line, once per stage and shape.
    // 3.5.3: the menu is asked to render again at most once per MISSING_REFRESH_MS (a wrapped owner that renders without
    // the list on every render asked for a whole-menu render each time: one more way to re-make the list under the focus).
    missing: (stage, shape) => {
      const key = `${stage}:${shape ?? ""}`; if (key !== lastMissing) { lastMissing = key; log(`${IN_GAME_LOG}: game column not hooked (${stage} not found; saw ${shape || "nothing"})`); }
      const now = Date.now(); if (now - lastMissingRefresh >= MISSING_REFRESH_MS) { lastMissingRefresh = now; setTimeout(refreshSteamMenu, 0); }
    },
  });
  setSteamMenuGameColumn(output => patcher.patch(output));
  gameColumnReady = patcher.ready;
  const popups = popupDocuments();
  const handOff = createSettingsHandoff({
    running: runningApp, now: () => Date.now(), defer: (run, ms) => { setTimeout(run, ms); }, log,
    bringForward: path => bringBigPictureForward(path),
    // 3.5.8 (Tour safety): never while the UI Tour runs (its end navigation landed here on 15 Dec 20:17:06).
    held: () => handoffHeld3508({ tourRunning: tourRunning(Date.now()) }),
  });
  const stop = installInGame({
    store: windowStore,
    every: (run, ms) => setInterval(run, ms), stop: handle => clearInterval(handle as any),
    // 3.5.2 (item 6): the hand-off waits for a snapshot in flight (Vonn's freeze, 13 Dec 17:03: both at once).
    onSettings: (path, instance) => {
      handoffGate.handoff(Date.now());
      if (!handoffGate.snapshotInFlight()) { handOff(path, instance); return; }
      log(`${IN_GAME_LOG}: Settings waits for the in-game snapshot to finish`);
      void afterSnapshots(handoffGate, () => { handOff(path, instance); }, ms => new Promise<void>(resolve => { setTimeout(resolve, ms); }));
    },
    qam: {
      schedule: (run, ms) => { setTimeout(run, ms); }, log,
      where: () => qamFocusWhere(focusedQuickAccessDocument(steamUiDocuments(window, (DFL as any).Router, popups))),
      opened: () => { qamOpened3428(); },
    },
  });
  const stopLayout = installInGameLayout(popups, patcher, locale);
  return () => { stop(); stopLayout(); setSteamMenuGameColumn(undefined); gameColumnReady = () => false; };
}

// 3.4.23 (AC14): while a game runs, the game overlay's Steam menu is measured every INGAME_LAYOUT_MS (coreInGameLayout.ts):
// the collapsed rail's attribute and the list's shift on that window's root, one "Core in-game:" line to the agent's log
// whenever what it measured changes, and one Core UI snapshot (with its screenshot) the first time the menu is opened over
// each game, so the next session's files show the in-game menu the UI Tour cannot reach. Nothing runs without a game.
export const INGAME_SNAPSHOT_DELAY_MS = 1500;
function inGameSelectors(): InGameSelectors3424 {
  const maps = (() => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } })();
  return {
    menu: plainSelector(maps.mainmenu, "Menu"), app: plainSelector(maps.mainmenu, "AppColumn"), item: plainSelector(maps.mainmenu, "Item"),
    // 3.4.24 (AD15): the game's panel and its list, where the rows are looked for (by their keys, coreInGameLayout.ts).
    nav: plainSelector(maps.mainmenu, "NavigationColumn"), running: plainSelector(maps.mainmenu, "AppRunningControls"), navItem: plainSelector(maps.mainmenu, "NavigationMenuItem"),
    label: plainSelector(maps.mainmenu, "ItemLabel"),
    panes: [plainSelector(maps.configsummary, "ControllerConfiguratorSummary"), plainSelector(maps.configurator, "ControllerConfiguratorMain"), plainSelector(maps.overlay, "ControllerConfiguratorWrapper")].filter(Boolean) as string[],
  };
}
// 3.4.24 (AD16): the compact controller layout card, Core's own element in the overlay's menu window (never part of
// Steam's tree): created once per window, hidden by coreUiStyles.ts ingame-menu-3424 unless the window's root says
// Controller settings has the focus; its words follow Steam's own (hidden) layout summary.
export const PREVIEW_ROOT_ATTRIBUTE = "data-core-ingame-preview";
function ensurePreviewCard(doc: Document, appId: number, lang: string, panes: string[], shown: boolean) {
  let card = doc.querySelector(`.${PREVIEW_CLASS}[${PREVIEW_ROOT_ATTRIBUTE}]`) as HTMLElement | null;
  if (!card) {
    card = doc.createElement("div");
    card.className = PREVIEW_CLASS;
    card.setAttribute(PREVIEW_ROOT_ATTRIBUTE, "1");
    card.setAttribute("aria-hidden", "true");
    // Hidden without Core UI's sheet; the sheet shows it (!important) while Controller settings has the focus.
    card.style.display = "none";
    const style = doc.createElement("style");
    style.textContent = PREVIEW_KEYFRAMES;
    card.appendChild(style);
    for (const part of ["kicker", "name", "binds", "hint"]) { const el = doc.createElement("div"); el.className = `${PREVIEW_CLASS}-${part}`; card.appendChild(el); }
    (doc.body ?? doc.documentElement).appendChild(card);
  }
  if (card.getAttribute("data-core-ingame-preview-app") !== String(appId)) card.setAttribute("data-core-ingame-preview-app", String(appId));
  if (!shown) return;
  // 3.5.2: the card is the Control Map (core3502Control.ts); 3.4.24's chips stay only if drawing it fails.
  try { drawControlMap(doc, card, appId, lang, panes); return; } catch { /* The 3.4.24 card below. */ }
  const words = previewWords(lang);
  const pane = panes.map(selector => { try { return doc.querySelector(selector); } catch { return null; } }).find(Boolean);
  const seen = pane ? previewFromTexts(leafTexts(pane)) : { name: "", bindings: [] };
  const put = (part: string, text: string) => { const el = card!.querySelector(`.${PREVIEW_CLASS}-${part}`); if (el && el.textContent !== text) el.textContent = text; };
  put("kicker", words.kicker.toLocaleUpperCase()); put("name", seen.name || "Steam Input"); put("hint", `A · ${words.open}`);
  const binds = card.querySelector(`.${PREVIEW_CLASS}-binds`);
  if (binds && binds.getAttribute("data-binds") !== seen.bindings.join("|")) {
    binds.setAttribute("data-binds", seen.bindings.join("|"));
    binds.textContent = "";
    for (const text of seen.bindings) { const chip = doc.createElement("span"); chip.textContent = text; binds.appendChild(chip); }
  }
}
// 3.4.24 (AD15): how often the list's owner is looked for again while Walkthrough is still missing, and when the list's
// shape is logged instead.
export const OWNER_RETRY_MS = 1200;
export const OWNER_SHAPE_AFTER = 4;
// 3.5.1 (BF2, BE3): how many times one open of the game's list is hooked at most.
export const OWNER_TRIES_PER_OPEN = 6;
// 3.5.3: how often a list the patcher could not find may ask the whole Steam menu to render again.
export const MISSING_REFRESH_MS = 5000;
// 3.5.1 (BE4): how often the overlay menu's column edges are looked for again in one document.
export const EDGE_SCAN_MS = 2000;
// 3.5.2 (BE2): when the game's list opened and when Walkthrough was first seen in it, per game (the in-game pass reads
// the gap), and how the last hooked owner was rendered again.
const walkthroughSeen = new Map<number, { openedAt?: number; presentAt?: number }>();
let lastRerender = "";
// 3.5.2 (item 5): Steam's performance monitor looked for in the overlay's documents (at most every PERF_SCAN_MS, only while
// it is on), so Core's look follows it through every level; and the level the in-game pass found, to put back.
export const PERF_SCAN_MS = 2000;
let perfScanAt = 0, perfLevelBefore: OverlayLevel | null = null;
function scanPerfOverlay(now = Date.now()) {
  if (now - perfScanAt < PERF_SCAN_MS) return;
  perfScanAt = now;
  let level: OverlayLevel | null = null;
  try { level = readSteamOverlayLevel(); } catch { level = null; }
  if (!level || level === "off") return;
  for (const doc of overlayDocs()) { try { markPerfOverlay(doc); } catch { /* The next look. */ } }
}
function noteWalkthrough(app: number, measured: InGameMeasure3424, now = Date.now()) {
  const seen = walkthroughSeen.get(app) ?? {};
  if (!measured.open) { walkthroughSeen.set(app, {}); return; }
  if (seen.openedAt === undefined) seen.openedAt = now;
  if (measured.walkthrough.present && seen.presentAt === undefined) seen.presentAt = now;
  walkthroughSeen.set(app, seen);
}
// ---- 3.4.24 (AD17): the in-game pass of the UI Tour (CoreUiTourPanel.tsx) reads and drives the overlay's menu here ----
let layoutPopups: ((main: Document) => Document[]) | undefined;
// 3.5.4 (items 1 and 2, core3504.ts menuDocRoles): every MainMenu document with its role. Big Picture's own menu
// window (the lowest popup id, MainMenu_uid2) is never the in-game menu: 3.5.3 measured it as one and the tour walked it.
type MenuDocEntry = { doc: Document; role: MenuDocRole; uid?: number };
const titleOf3504 = (doc: Document) => { try { return String(doc.title ?? ""); } catch { return ""; } };
function menuDocEntries(popups?: (main: Document) => Document[]): MenuDocEntry[] {
  let all: Document[] = [];
  try { all = steamUiDocuments(window, (DFL as any).Router, popups ?? layoutPopups); } catch { all = []; }
  const menus = all.filter(doc => /^MainMenu/i.test(String(doc.title ?? "")));
  const roles = menuDocRoles(menus.map(titleOf3504), all.map(titleOf3504));
  return menus.map((doc, index) => ({ doc, role: roles[index], uid: popupUid(titleOf3504(doc)) }));
}
const overlayMenuDocs = (): Document[] => menuDocEntries().filter(entry => entry.role === "overlay").map(entry => entry.doc);
const measureOverlay = (): { doc: Document; m: InGameMeasure3424 } | undefined => {
  const sel = inGameSelectors();
  const seen: Array<{ doc: Document; m: InGameMeasure3424 }> = [];
  const picks: MenuDocSeen[] = [];
  for (const entry of menuDocEntries()) {
    if (entry.role !== "overlay") continue;
    const m = (() => { try { return measureInGameMenu3424(entry.doc, sel, rowKeyOf); } catch { return undefined; } })();
    if (!m) continue;
    seen.push({ doc: entry.doc, m });
    picks.push({ role: "overlay", open: m.open, focused: (() => { try { return entry.doc.hasFocus?.() === true; } catch { return false; } })(), uid: entry.uid });
  }
  const index = pickInGameMenu(picks);
  return index === undefined ? undefined : seen[index];
};
// Whether an overlay menu document has its game list open (the layout loop's last look): Big Picture's menu document is
// left alone meanwhile (core3504.ts bigPictureMenuLooked).
let overlayMenuOpen3504 = false;
export type InGameTourState = { open: boolean; railWidth: number; railRight: number; listLeft: number; rows: string[]; walkthrough: { present: boolean; afterGuides: boolean; anchor: string }; focus: string; cardShown: boolean;
  walkthroughAfterMs?: number; rerender?: string };
// ---- 3.4.26 (AN9): every document of the game overlay (its window, its Steam menu and Quick Access), what Core installed
// into each, and the in-game pass's two live checks: Down on the rail moves the focus, Quick Access's panel scrolls. ----
const overlayDocs = (): Document[] => {
  try { return steamUiDocuments(window, (DFL as any).Router, layoutPopups).filter(doc => isOverlayDocTitle((() => { try { return doc.title; } catch { return ""; } })())); } catch { return []; }
};
type OverlayEntry = OverlayDocState & { doc: Document };
const overlayEntries = (): OverlayEntry[] => overlayDocs().flatMap(doc => { const state = (() => { try { return overlayDocState(doc); } catch { return undefined; } })(); return state ? [{ ...state, doc }] : []; });
const shownNode = (node: any) => { try { const r = node?.getBoundingClientRect?.(); return !!r && r.width > 0 && r.height > 0; } catch { return false; } };
// The element Steam's gamepad focus is on in `doc` (its last .gpfocus on screen, else the DOM focus).
function focusedNode(doc: Document): any {
  try {
    const marked = (Array.from(doc.getElementsByClassName("gpfocus")) as any[]).filter(shownNode);
    if (marked.length) return marked[marked.length - 1];
    const active: any = doc.activeElement;
    return active && active !== doc.body && active !== doc.documentElement ? active : undefined;
  } catch { return undefined; }
}
const nodeLabel = (node: any) => { try { return String(node?.textContent || node?.getAttribute?.("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 32) || (node ? "item" : "none"); } catch { return "item"; } };
// Steam's own gamepad press (vgp_onbuttondown then its button-up) on `target`, as the UI Tour's walks press it.
export const INGAME_DIR_DOWN = 10;
function pressButton(target: any, button: number) {
  const view = target?.ownerDocument?.defaultView;
  if (!view) return;
  for (const type of ["vgp_onbuttondown", "vgp_onbuttonup"]) {
    try { target.dispatchEvent(new view.CustomEvent(type, { bubbles: true, cancelable: true, detail: { button, source: 1, is_repeat: false } })); } catch { /* Next. */ }
  }
}
const pause = (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, ms); });
const markPass = (doc: Document, pass: string, name: string, value: string) => { try { doc.documentElement.setAttribute(INGAME_PASS_ATTRIBUTE, pass); doc.documentElement.setAttribute(name, value); } catch { /* Diagnostics only. */ } };
export type RailDown = { result: "moved" | "stuck" | "lost" | "no rail"; from: string; to: string };
export type QamScroll = { result: "scrolls" | "fits" | "stuck" | "none" | "no panel"; focus: string };
export const inGameTourControl3426 = {
  overlay: (): OverlayDocState[] => overlayEntries().map(({ doc: _doc, ...state }) => state),
  // The rail's first row focused (the running game's row, where Vonn's focus stuck), then one Down: did the focus move?
  async railDown(): Promise<RailDown> {
    const found = measureOverlay();
    if (!found) return { result: "no rail", from: "no menu", to: "" };
    const { doc, m } = found;
    const sel = inGameSelectors();
    const menu: any = sel.menu ? (Array.from(doc.querySelectorAll(sel.menu)) as any[]).find(shownNode) : undefined;
    const rows = m.rows.map(row => row.node);
    const items: any[] = menu && sel.item ? (Array.from(menu.querySelectorAll(sel.item)) as any[]).filter(node => shownNode(node) && !rows.some(row => { try { return row.contains(node) || node.contains(row); } catch { return false; } })) : [];
    if (items.length < 2) { markPass(doc, "menu", INGAME_DOWN_ATTRIBUTE, "no rail"); return { result: "no rail", from: `${items.length} rail rows`, to: "" }; }
    try { takeSteamFocus(items[0], "nav"); } catch { /* Steam's focus stays. */ }
    await pause(250);
    const before = focusedNode(doc);
    pressButton(before ?? items[0], INGAME_DIR_DOWN);
    await pause(450);
    const after = focusedNode(doc);
    const result = focusMoved(before, after);
    markPass(doc, "menu", INGAME_DOWN_ATTRIBUTE, result);
    return { result, from: nodeLabel(before), to: nodeLabel(after) };
  },
  // Quick Access over the game, as the Guide button opens it (Core's wrapper asks Steam to focus the panel).
  openQuickAccess(): boolean {
    let opened = 0;
    for (const win of overlayWindows(windowStore())) { try { if (typeof win?.MenuStore?.OpenSideMenu === "function") { win.MenuStore.OpenSideMenu(2); opened++; } } catch { /* Next window. */ } }
    return opened > 0;
  },
  // The open Quick Access's panel: its first row focused, then Down until its scroller moves (at most 8 presses).
  async qamScroll(): Promise<QamScroll> {
    const open = openPanelDoc(overlayEntries(), "qam");
    if (!open) return { result: "no panel", focus: "" };
    const doc = open.doc, view: any = doc.defaultView;
    const scrollers = (Array.from(doc.querySelectorAll("div")) as any[]).slice(0, 3000).filter(node => {
      try { return shownNode(node) && /(auto|scroll)/.test(String(view.getComputedStyle(node).overflowY)) && !node.querySelector('[id^="quickaccess_tab_"]'); } catch { return false; }
    });
    const scroller = scrollers.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
    if (!scroller) { markPass(doc, "qam", INGAME_QAM_SCROLL_ATTRIBUTE, "none"); return { result: "none", focus: nodeLabel(focusedNode(doc)) }; }
    const first: any = (Array.from(scroller.querySelectorAll(".Focusable")) as any[]).find(shownNode);
    if (first && !scroller.contains(focusedNode(doc))) { try { takeSteamFocus(first, "nav"); } catch { /* Steam's focus stays. */ } await pause(200); }
    const before = Number(scroller.scrollTop) || 0;
    for (let i = 0; i < 8 && (Number(scroller.scrollTop) || 0) <= before + 1; i++) { pressButton(focusedNode(doc) ?? first ?? scroller, INGAME_DIR_DOWN); await pause(180); }
    const result = scrollVerdict({ before, after: Number(scroller.scrollTop) || 0, height: Number(scroller.scrollHeight) || 0, client: Number(scroller.clientHeight) || 0 });
    markPass(doc, "qam", INGAME_QAM_SCROLL_ATTRIBUTE, result);
    return { result, focus: nodeLabel(focusedNode(doc)) };
  },
  snapshot: (why: string) => coreUiSnapshotControl.saveInGame(overlayDocs(), why),
  // 3.5.2 (item 5): Steam's monitor switched to Full, every overlay document searched for it, and the verdict written on
  // each document's root for the capture's check (perfOverlay3502). perfOverlayRestore puts the user's level back.
  // 3.5.2 (item 6): the snapshot and hand-off gate's dry run (nothing opens, nothing is captured).
  handoffDryRun: (): Promise<string[]> => handoffDryRun(pause),
  async perfOverlayOn(): Promise<PerfOverlaySeen> {
    // 3.5.5 (item 3): the user's level is the agent's (/core/quick), and Full is chosen through it like Quick Access does:
    // 3.5.4 set Core's overlay alone (or skipped it when a stale read said Full), and Quick Access's next read of
    // /core/quick turned it back off ("status Off, stage NotStarted").
    let before: OverlayLevel | null = null;
    try { const quick = await readCoreQuick(); before = (quick?.overlay?.level as OverlayLevel | undefined) ?? null; } catch { before = null; }
    if (!before) { try { await coreOverlayDriver()?.refresh(); before = readOverlayLevel(); } catch { before = null; } }
    perfLevelBefore = before;
    let applied = false;
    try { applied = await chooseOverlayLevel("full"); } catch { applied = false; }
    await pause(1500);
    const docs = overlayDocs();
    const found: PerfOverlaySeen["found"] = [];
    for (const doc of docs) {
      let marked: any[] = [];
      try { marked = markPerfOverlay(doc); } catch { marked = []; }
      for (const node of marked) found.push({ doc: String((() => { try { return doc.title; } catch { return "?"; } })()).slice(0, 40), name: String(node?.className?.baseVal ?? node?.className ?? node?.id ?? "").slice(0, 60), styled: false });
    }
    await pause(150);
    let n = 0;
    for (const doc of docs) { try { for (const node of Array.from(doc.querySelectorAll("[data-core-perf-overlay]")) as any[]) { if (found[n]) found[n].styled = perfStyled(node); n++; } } catch { /* As found. */ } }
    // 3.5.3: Core's own overlay (the agent's HUD): its window, level, rectangle and sensors, read back from the agent.
    let core3503: PerfOverlay3503Seen;
    const source = overlaySource();
    if (source === "core") {
      await pause(1000);
      const driver = coreOverlayDriver();
      try { await driver?.refresh(); } catch { /* As last read. */ }
      const state = (() => { try { return driver?.read() ?? null; } catch { return null; } })();
      core3503 = { source, level: "full", applied, status: String(state?.status ?? (driver ? "no state" : "no driver")).slice(0, 40), hud: parseHud(state?.hud), frameAccess: parseFrameAccess(state?.frameAccess) };
    } else core3503 = { source, level: "full", applied, status: "steam", hud: null };
    const seen: PerfOverlaySeen = { level: before, applied, docs: docs.map(doc => { try { return String(doc.title).slice(0, 40); } catch { return "?"; } }), found, core3503 };
    log(`${IN_GAME_LOG}: ${perfOverlay3503Verdict(core3503).line}`);
    const verdict = perfOverlayVerdict(seen);
    const line = `${verdict.ok ? "ok" : "no"}|${verdict.where.replace(/\|/g, "/")}|${String(verdict.why ?? "").replace(/\|/g, "/")}`;
    for (const doc of docs) { try { doc.documentElement.setAttribute(PERF_PROBE_ATTRIBUTE, line); } catch { /* Diagnostics only. */ } }
    log(`${IN_GAME_LOG}: performance overlay at Full: ${verdict.where}${verdict.why ? ` (${verdict.why})` : ""}`);
    return seen;
  },
  // 3.5.6: Core's overlay at one mode for the in-game pass's FPS and Compact captures (perfOverlayRestore puts the user's
  // level back after them, as after Full).
  async perfOverlayMode(level: "fps" | "compact" | "full") {
    let applied = false;
    try { applied = await chooseOverlayLevel(level); } catch { applied = false; }
    await pause(1500);
    const driver = coreOverlayDriver();
    try { await driver?.refresh(); } catch { /* As last read. */ }
    const state = (() => { try { return driver?.read() ?? null; } catch { return null; } })();
    return { applied, hud: parseHud(state?.hud) };
  },
  async perfOverlayRestore(): Promise<boolean> {
    for (const doc of overlayDocs()) { try { doc.documentElement.removeAttribute(PERF_PROBE_ATTRIBUTE); } catch { /* Gone. */ } }
    const level = perfLevelBefore;
    perfLevelBefore = null;
    if (!level || level === "full") return true;
    try { return await chooseOverlayLevel(level); } catch { return false; }
  },
  // 3.5.2 (BF1): Down through every row of the overlay's Steam menu (its rail), each focused row measured against the
  // part of the menu on screen (core3502M1.ts walkMenuDown).
  async menuWalk(): Promise<MenuWalk> {
    const found = measureOverlay();
    if (!found) return { result: "no menu", rows: 0, steps: [], scrolled: 0, overflow: false };
    const { doc, m } = found;
    const sel = inGameSelectors();
    const menu: any = sel.menu ? (Array.from(doc.querySelectorAll(sel.menu)) as any[]).find(shownNode) : undefined;
    const rows = m.rows.map(row => row.node);
    const items = (): any[] => menu && sel.item ? (Array.from(menu.querySelectorAll(sel.item)) as any[]).filter(node => shownNode(node) && !rows.some(row => { try { return row.contains(node) || node.contains(row); } catch { return false; } })) : [];
    let scroller: any;
    const scrollerFor = () => { if (!scroller) { const first = items()[0]; scroller = first ? menuScrollerOf3508(first, menu?.parentElement ?? menu) : undefined; } return scroller; };
    return walkMenuDown({
      items, focused: () => focusedNode(doc), press: target => pressButton(target, INGAME_DIR_DOWN), wait: pause, label: nodeLabel,
      focusFirst: row => { takeSteamFocus(row, "nav"); },
      // 3.5.4: where the focus went when it left the rail (the game's list, Big Picture's menu window, nowhere).
      elsewhere: () => {
        const node = focusedNode(doc);
        if (node && m.rows.some(row => { try { return row.node === node || row.node.contains(node) || node.contains(row.node); } catch { return false; } })) return "list";
        const big = menuDocEntries().find(entry => entry.role === "bigpicture" && (() => { try { return entry.doc.hasFocus?.() === true; } catch { return false; } })());
        if (big) return "bigpicture";
        return node ? nodeLabel(node) : "none";
      },
      // 3.5.8: the box that really scrolls the rows (core3508Runtime.ts menuScrollerOf3508), else the menu itself.
      area: () => { try { const box = scrollerFor() ?? menu; const r = box.getBoundingClientRect(); return menuVisibleSpan({ top: r.top, bottom: r.bottom }, Number(doc.defaultView?.innerHeight) || 0); } catch { return undefined; } },
      scroll: () => { try { const box = scrollerFor() ?? menu; return { top: Number(box.scrollTop) || 0, overflow: Number(box.scrollHeight) > Number(box.clientHeight) + 1 }; } catch { return { top: 0, overflow: false }; } },
    });
  },
  // 3.5.1 (BE3): a row of the game's list focused the way the controller gets there when Steam's own request does not
  // land: the first row, then Down until the row holds the focus. Marked on the menu's root for ingameController3501.
  async focusRowWalk(key: string): Promise<FocusWalk> {
    const rowNode = () => measureOverlay()?.m.rows.find(item => item.key === key)?.node;
    const found = measureOverlay();
    if (!found) return { result: "no row", presses: 0 };
    const doc = found.doc;
    const walk = await walkFocusToRow({
      target: rowNode, first: () => measureOverlay()?.m.rows[0]?.node, holds: node => rowHoldsFocus(node, doc),
      take: node => { takeSteamFocus(node, "nav"); }, press: (node, button) => pressButton(node, button), focused: () => focusedNode(doc),
      wait: pause, max: Math.max(2, found.m.rows.length + 1),
    });
    try { doc.documentElement.setAttribute(INGAME_CONTROLLER_ATTRIBUTE, walk.result); } catch { /* Diagnostics only. */ }
    log(`${IN_GAME_LOG}: tour focus on ${key}: ${walk.result}${walk.presses ? ` after ${walk.presses} Down` : ""}`);
    return walk;
  },
  // 3.5.1 (BF2): the Walkthrough hand-off run with recording stand-ins (nothing opens, nothing moves): its order, and a
  // second press inside it refused. Marked on the menu's root for ingameWalkthrough3501.
  async webHandoffDryRun(): Promise<{ order: string[]; second: string[] }> {
    const order: string[] = [];
    const dry = createWebHandoff({ now: () => Date.now(), defer: (run, ms) => { setTimeout(run, Math.min(ms, 20)); }, log: () => {},
      leaveOverlay: () => { order.push("overlay-back"); return "dry"; }, bringForward: () => { order.push("front"); return true; }, openWeb: () => { order.push("web"); return true; } });
    dry("https://www.youtube.com/results?search_query=dry", "dry run", true);
    const second = dry("https://www.youtube.com/results?search_query=dry", "dry run", true);
    await pause(200);
    const seen = { order, second };
    const verdict = webHandoffVerdict(seen);
    for (const doc of overlayMenuDocs()) { try { doc.documentElement.setAttribute(INGAME_WEB_ATTRIBUTE, verdict.ok ? "ok" : String(verdict.why ?? "failed")); } catch { /* Diagnostics only. */ } }
    return seen;
  },
  // 3.5.8 (in-game bug 1): the real Walkthrough hand-off for the running game, watched until the page held (loaded) or
  // Core's fallback showed, at most `maxMs`. The tour captures it and the backend measures that it is not a blank screen.
  async walkthroughLive(maxMs = 15_000): Promise<{ state: string; route: string; ms: number }> {
    const id = runningApp();
    const app = (() => { try { return id ? (window as any).appStore?.GetAppOverviewByAppID?.(id) ?? { appid: id } : undefined; } catch { return undefined; } })();
    const raw = String(app?.display_name ?? "").trim();
    const name = app && isShortcutApp(app) ? walkthroughGameName(raw) : raw;
    if (!name) return { state: "no game", route: mainPath(window), ms: 0 };
    const started = Date.now();
    webHandoff(walkthroughUrl(name), "Walkthrough (tour)", true);
    let state = "none";
    while (Date.now() - started < maxMs) {
      await pause(250);
      state = webWatchState3508();
      if (state === "loaded" || state === "fallback") break;
    }
    if (state === "loaded") await pause(1500);
    return { state, route: mainPath(window), ms: Date.now() - started };
  },
  // Back from the page (or the fallback) to the running game's page in Big Picture, Steam's own navigation.
  webBack(): void {
    const id = runningApp();
    try { if (id > 0) (DFL as any).Navigation?.Navigate?.(`/library/app/${id}`); else (DFL as any).Navigation?.NavigateBack?.(); } catch { /* Steam's own. */ }
  },
};
export const inGameTourControl = {
  // 3.4.26 (AN9): every overlay document (the Steam menu's and Quick Access's), so the pass's checks run in each.
  docs: overlayDocs,
  ...inGameTourControl3426,
  state(): InGameTourState | undefined {
    const found = measureOverlay();
    if (!found) return undefined;
    const { doc, m } = found;
    const card = doc.querySelector(`.${PREVIEW_CLASS}[${PREVIEW_ROOT_ATTRIBUTE}]`) as HTMLElement | null;
    const cardShown = (() => { try { const r = card?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0 && doc.defaultView?.getComputedStyle(card!).display !== "none"; } catch { return false; } })();
    const app = runningApp();
    const seen = app ? walkthroughSeen.get(app) : undefined;
    const walkthroughAfterMs = seen?.openedAt !== undefined && seen.presentAt !== undefined ? seen.presentAt - seen.openedAt : undefined;
    return { open: m.open, railWidth: m.railWidth, railRight: m.railRight, listLeft: m.listLeft, rows: m.rows.map(row => row.key), walkthrough: m.walkthrough, focus: m.focus, cardShown,
      ...(walkthroughAfterMs !== undefined ? { walkthroughAfterMs } : {}), ...(lastRerender ? { rerender: lastRerender } : {}) };
  },
  // The Steam menu of the running game's overlay (its own window's menu store), as the Steam button opens it.
  openMenu(): boolean {
    let opened = 0;
    for (const win of overlayWindows(windowStore())) { try { if (typeof win?.MenuStore?.OpenMainMenu === "function") { win.MenuStore.OpenMainMenu(); opened++; } } catch { /* Next window. */ } }
    return opened > 0;
  },
  focusRow(key: string): boolean {
    const row = measureOverlay()?.m.rows.find(item => item.key === key);
    // 3.4.28 (BB3): Steam's own focus (the row's navigation node), not a DOM focus() the row cannot take in a window that
    // does not hold the OS focus.
    try { if (row?.node) takeSteamFocus(row.node, "nav"); } catch { return false; }
    return !!row;
  },
  closeMenu(): void {
    for (const win of overlayWindows(windowStore())) { try { win?.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  },
};
// Published for the UI Tour's in-game pass (coreUiTour.ts INGAME_TOUR_CONTROL_KEY; read there without an import).
try { (globalThis as any)[Symbol.for("core.inGame.tour.v1")] = inGameTourControl; } catch { /* The pass reports it missing. */ }
function installInGameLayout(popups: (main: Document) => Document[], patcher: { patchFiber(fiber: any): string; anchor?: () => string }, locale: () => string): () => void {
  layoutPopups = popups;
  // 3.5.2 (item 6): one last line per document (Big Picture's menu and the overlay's were logged in turn against one).
  const lastLines = new WeakMap<Document, string>();
  let touched = new Set<Document>();
  // 3.5.2 (item 6): an automatic snapshot only with the menu still open and no hand-off running; refused, it is tried
  // again on the next open.
  const autoSnapshot = (key: string, docs: Document[], why: string, name: string, open: () => boolean) => {
    const allowed = handoffGate.snapshotAllowed(Date.now(), (() => { try { return open(); } catch { return false; } })());
    if (!allowed.ok) { snapshotFor.delete(key); log(`${IN_GAME_LOG}: snapshot of the ${name} skipped (${allowed.why})`); return; }
    handoffGate.snapshotBegin(Date.now());
    void coreUiSnapshotControl.saveInGame(docs, why)
      .then(answer => log(`${IN_GAME_LOG}: snapshot of the ${name} ${answer?.ok ? `saved (${String(answer?.path ?? "").split(/[\\/]/).pop()})` : `not saved (${answer?.error ?? "no answer"})`}`))
      .catch(() => log(`${IN_GAME_LOG}: snapshot of the ${name} failed`))
      .finally(() => handoffGate.snapshotEnd());
  };
  // 3.4.26 (AN9): one in-game snapshot per game and panel ("<app>:menu", "<app>:qam"), whichever path takes it first.
  const snapshotFor = new Set<string>();
  const listened = new WeakSet<Document>();
  // 3.5.3: the list's hooks are counted per document and per open of its list (ownerHookStep, core3503InGame.ts).
  const ownerTries = new Map<Document, OwnerHookState>();
  // 3.5.4: each menu document's role, as the last look found it.
  const roleOf = new WeakMap<Document, MenuDocRole>();
  const edgeScan = new WeakMap<Document, number>();
  const measureDoc = (doc: Document, app: number, sel: InGameSelectors3424): InGameMeasure3424 | undefined => {
    // 3.5.1 (BF2): the look runs on every focus move and every 400 ms; in an overlay document it has the guard's ceiling.
    const key = overlayGuardKey(doc, "layout");
    const guard = overlayGuard();
    const start = Date.now();
    if (key && !guard.allow(key, start)) { markGuard(doc, true); return undefined; }
    const measured = measureInGameMenu3424(doc, sel, rowKeyOf);
    if (!measured) {
      // 3.5.3: no menu on screen in this document: Controller settings has no focus here and the Control Map's quick
      // controls are detached (3.5.2 kept the root's "controller" after the menu closed, and with it the X/Y/LB/RB/View
      // interception).
      try { if (doc.documentElement.hasAttribute(INGAME_FOCUS_ATTRIBUTE)) doc.documentElement.removeAttribute(INGAME_FOCUS_ATTRIBUTE); } catch { /* Gone. */ }
      try { stopQuickControls(doc); } catch { /* Gone. */ }
    }
    if (measured) {
      applyInGame(doc, measured);
      touched.add(doc);
      try { ensurePreviewCard(doc, app, locale(), sel.panes ?? [], measured.focus === "controller"); } catch { /* The card is optional. */ }
      // 3.5.2: the Control Map starts at the game list's edge. 3.5.3: its Quick Controls hear Steam's presses only while
      // the menu is open with Controller settings focused; otherwise they are detached.
      try {
        placeControlMap(doc, measured.listRight);
        if (measured.open && measured.focus === "controller") {
          listenQuickControls(doc, runningApp, INGAME_FOCUS_ATTRIBUTE, () => {
            const now = (() => { try { return measureInGameMenu3424(doc, inGameSelectors(), rowKeyOf); } catch { return undefined; } })();
            return { open: !!now?.open, row: now?.rows.find(row => row.key === "controller-settings")?.node };
          });
        } else stopQuickControls(doc);
      } catch { /* The sheet's default place. */ }
      // 3.5.1 (BE4): the lines at the open menu's column edges, found by what draws them and marked for the sheet.
      if (measured.open && start - (edgeScan.get(doc) ?? 0) >= EDGE_SCAN_MS) { edgeScan.set(doc, start); try { markEdges3501(doc); } catch { /* The lines stay. */ } }
    }
    if (key) { const trip = guard.spend(key, Date.now() - start, Date.now()); if (trip) { markGuard(doc, true); coreNote(`overlay-guard:${trip.key}`, guardLine(trip)); log(`${IN_GAME_LOG}: ${guardLine(trip)}`); } }
    return measured;
  };
  // Focus moves are followed at once (Steam moves the DOM focus with the gamepad's), not only on the next look.
  const listen = (doc: Document) => {
    if (listened.has(doc)) return;
    listened.add(doc);
    // 3.5.2 (BE2): a focus move also hooks the list (the first one lands as the list opens), not only the 400 ms look.
    try { doc.addEventListener("focusin", () => { const app = runningApp(); if (app && (roleOf.get(doc) !== "bigpicture" || bigPictureMenuLooked(overlayMenuOpen3504))) { try { const measured = measureDoc(doc, app, inGameSelectors()); if (measured) { noteWalkthrough(app, measured); hookOwner(doc, app, measured, "focus"); } } catch { /* The next look. */ } } }, true); } catch { /* The loop still runs. */ }
  };
  const hookOwner = (doc: Document, app: number, measured: InGameMeasure3424, from: OwnerHookSource) => {
    // 3.5.3 (agent.log 13 Dec 18:14:33-18:14:55: "game list hooked from its rows (... rendered again: class)" every
    // 1.2-1.4 s, Walkthrough in and out, the 240 px and 56 px menus both logging): 3.5.2 counted the hooks per game and
    // reset the count whenever any menu document measured its list closed, so with Big Picture's menu and the overlay's
    // both open the cap never held; and it force-rendered the list's owner on every hook, "already" included. Each
    // render re-made the list under Steam's focus (Down landed on a fresh row, Walkthrough dropped), which the next look
    // hooked again: a loop. Now (ownerHookStep): per document and per open (a closed-to-open change starts afresh), at
    // most OWNER_TRIES_PER_OPEN hooks, OWNER_RETRY_MS apart, never from a focus move once the open has been hooked, at
    // most one forced render per open and only for a fresh wrap, and a list that comes back unwrapped more than
    // OWNER_HOOKS.remounts times is left to Steam's next render for the rest of the open.
    const now = Date.now();
    const step = ownerHookStep(ownerTries.get(doc), { open: measured.open, walkthrough: measured.walkthrough.present, rows: measured.rows.length, from, now },
      { tries: OWNER_TRIES_PER_OPEN, retryMs: OWNER_RETRY_MS, remounts: OWNER_HOOKS.remounts });
    ownerTries.set(doc, step.state);
    if (step.note === "remounts") log(`${IN_GAME_LOG}: the game list came back unwrapped ${step.state.patched} times in one open; left to Steam's next render`);
    if (!step.hook) return;
    const { row, owner } = findListOwner(measured.rows[0].node);
    const verdict = owner ? patcher.patchFiber(owner) : "refused";
    const after = ownerHookAfter(step.state, verdict);
    ownerTries.set(doc, after.state);
    // 3.5.2 (BE2, agent.log 10 Dec 04:26:50-04:27: "owner wrapped", then "still missing (already)", no "entries drawn"):
    // a freshly wrapped owner changes what it draws only when it renders again; it is rendered once per open.
    let how = "";
    if (after.rerender) { try { how = rerenderOwner(owner); } catch { how = "none"; } lastRerender = how; }
    if (verdict === "patched") log(`${IN_GAME_LOG}: game list hooked from its rows (owner ${String((owner?.type as any)?.name || "anonymous").slice(0, 24)}, rows ${measured.rows.map(r => r.key).join(",")}; rendered again: ${how || "no"}; parent ${(() => { try { return patcher.anchor?.() || "?"; } catch { return "?"; } })()})`);
    if (!after.state.logged && after.state.n >= OWNER_SHAPE_AFTER) {
      after.state.logged = true;
      log(`${IN_GAME_LOG}: Walkthrough still missing after hooking the list (${verdict}; row ${row ? "found" : "not found"}); list shape: ${owner ? ownerShape(owner) || "none" : "no owner"}`);
    }
  };
  const timer = setInterval(() => {
    const app = runningApp();
    // 3.5.8 (the SoulCalibur III freeze): nothing in a closing game's overlay windows once Exit Game was chosen.
    const exit = (globalThis as any)[EXIT_CHOSEN_KEY_3508];
    if (exitQuiet3508({ exitAt: exit?.at, exitApp: exit?.app, now: Date.now(), app })) return;
    let entries: MenuDocEntry[] = [];
    if (app) { try { entries = menuDocEntries(popups); } catch { entries = []; } }
    // 3.5.4 (items 1 and 2): the overlay's menu documents first; Big Picture's own menu document is looked at only while
    // no overlay menu has its list open (the user is in Big Picture with a game running). 3.5.3 measured, hooked,
    // force-rendered and logged both as the in-game menu (agent.log 20:09:20-30: 8 rows at 222/240 px, 9 at 56 px).
    entries.sort((a, b) => (a.role === "overlay" ? 0 : 1) - (b.role === "overlay" ? 0 : 1));
    const docs = entries.map(entry => entry.doc);
    if (!app) { for (const doc of touched) { clearInGame(doc); try { stopQuickControls(doc); } catch { /* Gone. */ } } touched = new Set(); ownerTries.clear(); walkthroughSeen.clear(); overlayMenuOpen3504 = false; return; }
    const sel = inGameSelectors();
    for (const known of [...ownerTries.keys()]) if (!docs.includes(known)) ownerTries.delete(known);
    let overlayOpen = false;
    // 3.4.26 (AN9): one document's failure no longer ends the look at every other one (3.4.25 logged no menu line at all).
    for (const { doc, role } of entries) {
      try {
      roleOf.set(doc, role);
      if (role === "bigpicture" && !bigPictureMenuLooked(overlayOpen)) continue;
      listen(doc);
      const measured = measureDoc(doc, app, sel);
      if (!measured) continue;
      if (role === "overlay" && measured.open) overlayOpen = true;
      try { noteWalkthrough(app, measured); hookOwner(doc, app, measured, "look"); } catch { /* The next look. */ }
      const line = `${inGameLine3424(app, measured)}; ${menuDocWord(role)} menu`;
      if (line !== lastLines.get(doc)) { lastLines.set(doc, line); log(line); }
      if (!snapshotFor.has(`${app}:menu`) && measured.open && coreUiSnapshotControl.available()) {
        snapshotFor.add(`${app}:menu`);
        // 3.4.24 (AD15): the snapshot is taken with the overlay's own windows (3.4.23's held Big Picture's only, so the
        // menu it was meant to show was not in it). 3.4.26 (AN9): as core-ui-snapshot-ingame-<stamp>.json, with every
        // overlay document (its Quick Access too).
        setTimeout(() => { autoSnapshot(`${app}:menu`, overlayDocs(), `game list open over app ${app}`, "in-game menu", () => runningApp() === app && measureOverlay()?.m.open === true); }, INGAME_SNAPSHOT_DELAY_MS);
      }
      } catch { /* The next look. */ }
    }
    overlayMenuOpen3504 = overlayOpen;
    try { watchPanels(app); } catch { /* The next look. */ }
    try { scanPerfOverlay(); } catch { /* The next look. */ }
    try { watchQam3428(app); } catch { /* The next look. */ }
    try { watchMenus3508(app); } catch { /* The next look. */ }
  }, INGAME_LAYOUT_MS);
  // ---- 3.4.26 (AN9): a panel the game overlay opens (its Steam menu or Quick Access): the popups looked for at once, then
  // one "Core in-game: overlay opened" line naming every overlay document and what Core installed into it, and the first
  // time per game and panel an in-game snapshot (core-ui-snapshot-ingame-<stamp>.json). ----
  const sides = new WeakMap<any, number>();
  let lastReport = "";
  const report = (app: number, side: OverlaySide, windows: number) => {
    if (runningApp() !== app) return;
    const docs = overlayDocs();
    const states = docs.flatMap(doc => { const state = (() => { try { return overlayDocState(doc); } catch { return undefined; } })(); return state ? [state] : []; });
    const line = overlayInstallLine(app, side, states, windows);
    if (line !== lastReport) { lastReport = line; log(line); }
    const key = `${app}:${side}`;
    if (snapshotFor.has(key) || !coreUiSnapshotControl.available()) return;
    snapshotFor.add(key);
    const name = side === "menu" ? "Steam menu" : "Quick Access";
    autoSnapshot(key, docs, `${name} opened over app ${app}`, `overlay's ${name}`, () => overlayWindows(windowStore()).some(win => { try { return overlaySideOf(Number(win?.MenuStore?.GetOpenSideMenu?.()) || 0) === side; } catch { return false; } }));
  };
  const watchPanels = (app: number) => {
    const wins = overlayWindows(windowStore());
    for (const win of wins) {
      let side = 0;
      try { side = Number(win?.MenuStore?.GetOpenSideMenu?.()) || 0; } catch { side = 0; }
      const prior = sides.get(win) ?? 0;
      sides.set(win, side);
      const which = overlaySideOf(side);
      if (!which || side === prior) continue;
      requestPopupRescan();
      setTimeout(() => { try { report(app, which, wins.length); } catch { /* Diagnostics only. */ } }, OVERLAY_REPORT_MS);
      if (which === "qam") qamOpened3428();
    }
  };
  // ---- 3.4.28 (BA6/BC1/BC3): each overlay Quick Access document follows its focus with its scroller and keeps one pane
  // shown; removed with the game. ----
  const qamWatch = new Map<Document, () => void>();
  const watchQam3428 = (app: number) => {
    const docs = app ? overlayDocs().filter(doc => { try { return /^QuickAccess_/.test(String(doc.title ?? "")); } catch { return false; } }) : [];
    for (const [doc, stop] of qamWatch) if (!docs.includes(doc)) { try { stop(); } catch { /* Gone. */ } qamWatch.delete(doc); }
    const panes = qamSelectors3428().pane;
    for (const doc of docs) {
      if (qamWatch.has(doc)) continue;
      const follow = (event: any) => { try { const target = event?.target; const menu = target?.closest?.(qamSelectors3428().menu ?? "#QuickAccess-Menu"); if (menu) followFocus(target, menu); } catch { /* Steam's own scrolling stands. */ } };
      try { doc.addEventListener("focusin", follow, true); } catch { /* No follow. */ }
      const unguard = panes ? guardPanes(doc, panes) : () => {};
      qamWatch.set(doc, () => { try { doc.removeEventListener("focusin", follow, true); } catch { /* Gone. */ } unguard(); });
    }
  };
  // ---- 3.5.8 (in-game bug 2): each overlay Steam menu document follows its focus (the rows below the fold scroll in) ----
  const menuWatch = new Map<Document, () => void>();
  const watchMenus3508 = (app: number) => {
    const docs = app ? menuDocEntries().filter(entry => entry.role === "overlay").map(entry => entry.doc) : [];
    for (const [doc, stop] of menuWatch) if (!docs.includes(doc)) { try { stop(); } catch { /* Gone. */ } menuWatch.delete(doc); }
    for (const doc of docs) if (!menuWatch.has(doc)) menuWatch.set(doc, watchMenuScroll3508(doc, () => inGameSelectors().menu));
  };
  return () => { clearInterval(timer); for (const doc of touched) { clearInGame(doc); try { stopQuickControls(doc); } catch { /* Gone. */ } } for (const stop of qamWatch.values()) { try { stop(); } catch { /* Gone. */ } } qamWatch.clear();
    for (const stop of menuWatch.values()) { try { stop(); } catch { /* Gone. */ } } menuWatch.clear(); };
}
// 3.4.28 (BA6/BC3): Quick Access's parts in the overlay (its Menu, rail, and each tab's pane).
function qamSelectors3428(): { menu?: string; rail?: string; pane?: string } {
  const maps = (() => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } })();
  return { menu: plainSelector(maps.quickaccess, "Menu"), rail: plainSelector(maps.quickaccess, "Tabs") ?? plainSelector(maps.quickaccess, "TabsWithFooter"),
    pane: plainSelector(maps.quickaccess, "ContentTransition") };
}
// When the overlay opens Quick Access, the focus goes into the open tab's first item (twice: after Steam's own first focus,
// and once more in case Steam put it back on the tabs); the result is marked on the document for the in-game pass.
let qamOpenAt = 0;
export function qamOpened3428(): void {
  const now = Date.now();
  if (now - qamOpenAt < 300) return;
  qamOpenAt = now;
  for (const ms of QAM_OPEN_FOCUS_MS) setTimeout(() => {
    try {
      if (!runningApp()) return;
      const doc = openPanelDoc(overlayEntries(), "qam")?.doc;
      if (!doc) return;
      const result = focusQamPanel(doc, qamSelectors3428());
      try { doc.documentElement.setAttribute(QAM_OPEN_ATTRIBUTE, result); } catch { /* Diagnostics only. */ }
      if (result !== "panel") log(`${IN_GAME_LOG}: Quick Access focus into the panel after ${ms} ms: ${result}`);
    } catch { /* Steam's focus stays. */ }
  }, ms);
}

// Whether the game column carries Core's game entries (the navigation-column Walkthrough is then left out).
export let gameColumnReady: () => boolean = () => false;
