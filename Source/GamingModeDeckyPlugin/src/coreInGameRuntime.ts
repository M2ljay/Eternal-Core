// Eternal Core, in-game: the Steam-bound half of coreInGame.ts and coreGameColumn.ts (the pure halves are tested alone).
import { DFL, SP_REACT as React } from "./decky";
import { logToAgent, requestDashboardSteamFocus } from "./api";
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

const EWindowBringToFront_AndForceOS = 1;
const windowStore = () => (window as any).SteamUIStore?.WindowStore ?? (DFL as any)?.Router?.WindowStore;
const runningApp = () => { const id = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any)?.Router?.MainRunningAppID ?? 0); return Number.isFinite(id) ? id : 0; };
const log = (line: string) => { try { logToAgent(line); } catch { /* Diagnostics only. */ } };

// Big Picture in front of the running game, at `path` when one is given: the agent's focus helper and Steam's own
// BringToFront first (Task manager's way over a game), then Big Picture's router. Answers whether the helper confirmed it.
export async function bringBigPictureForward(path?: string): Promise<boolean> {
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
  if (overlay) { try { instance.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  openWalkthrough(name);
  if (overlay) void bringBigPictureForward().then(front => log(`${IN_GAME_LOG}: hand-off taken for Walkthrough, Big Picture ${front ? "in front" : "front not confirmed"}`));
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
  if (overlay) { try { instance.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  try { (DFL as any).Navigation?.NavigateToExternalWeb?.(url); } catch { log(`${IN_GAME_LOG}: the guide search could not open`); return; }
  if (overlay) void bringBigPictureForward().then(front => log(`${IN_GAME_LOG}: hand-off taken for Guides, Big Picture ${front ? "in front" : "front not confirmed"}`));
}

// 3.4.23 (AC14, Vonn and Gemini 01:21): the compact controller layout card (3.4.24: drawn by ensurePreviewCard below).
// The card's slide-in (Core UI's sheet holds no at-rules; the card brings its own).
export const PREVIEW_KEYFRAMES = "@keyframes core-ingame-preview-in{from{opacity:0;translate:24px 0}to{opacity:1;translate:0 0}}";

export function installCoreInGame(locale: () => string): () => void {
  let wasReady = false, lastDrawn = "", lastMissing = "";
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
    missing: (stage, shape) => { const key = `${stage}:${shape ?? ""}`; if (key !== lastMissing) { lastMissing = key; log(`${IN_GAME_LOG}: game column not hooked (${stage} not found; saw ${shape || "nothing"})`); } setTimeout(refreshSteamMenu, 0); },
  });
  setSteamMenuGameColumn(output => patcher.patch(output));
  gameColumnReady = patcher.ready;
  const popups = popupDocuments();
  const handOff = createSettingsHandoff({
    running: runningApp, now: () => Date.now(), defer: (run, ms) => { setTimeout(run, ms); }, log,
    bringForward: path => bringBigPictureForward(path),
  });
  const stop = installInGame({
    store: windowStore,
    every: (run, ms) => setInterval(run, ms), stop: handle => clearInterval(handle as any),
    onSettings: (path, instance) => { handOff(path, instance); },
    qam: {
      schedule: (run, ms) => { setTimeout(run, ms); }, log,
      where: () => qamFocusWhere(focusedQuickAccessDocument(steamUiDocuments(window, (DFL as any).Router, popups))),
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
// ---- 3.4.24 (AD17): the in-game pass of the UI Tour (CoreUiTourPanel.tsx) reads and drives the overlay's menu here ----
let layoutPopups: ((main: Document) => Document[]) | undefined;
const overlayMenuDocs = (): Document[] => {
  try { return steamUiDocuments(window, (DFL as any).Router, layoutPopups).filter(doc => /^MainMenu/i.test(String(doc.title ?? ""))); } catch { return []; }
};
const measureOverlay = (): { doc: Document; m: InGameMeasure3424 } | undefined => {
  const sel = inGameSelectors();
  let best: { doc: Document; m: InGameMeasure3424 } | undefined;
  for (const doc of overlayMenuDocs()) {
    const m = (() => { try { return measureInGameMenu3424(doc, sel, rowKeyOf); } catch { return undefined; } })();
    if (m && (!best || (m.open && !best.m.open))) best = { doc, m };
  }
  return best;
};
export type InGameTourState = { open: boolean; railWidth: number; railRight: number; listLeft: number; rows: string[]; walkthrough: { present: boolean; afterGuides: boolean; anchor: string }; focus: string; cardShown: boolean };
export const inGameTourControl = {
  docs: overlayMenuDocs,
  state(): InGameTourState | undefined {
    const found = measureOverlay();
    if (!found) return undefined;
    const { doc, m } = found;
    const card = doc.querySelector(`.${PREVIEW_CLASS}[${PREVIEW_ROOT_ATTRIBUTE}]`) as HTMLElement | null;
    const cardShown = (() => { try { const r = card?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0 && doc.defaultView?.getComputedStyle(card!).display !== "none"; } catch { return false; } })();
    return { open: m.open, railWidth: m.railWidth, railRight: m.railRight, listLeft: m.listLeft, rows: m.rows.map(row => row.key), walkthrough: m.walkthrough, focus: m.focus, cardShown };
  },
  // The Steam menu of the running game's overlay (its own window's menu store), as the Steam button opens it.
  openMenu(): boolean {
    let opened = 0;
    for (const win of overlayWindows(windowStore())) { try { if (typeof win?.MenuStore?.OpenMainMenu === "function") { win.MenuStore.OpenMainMenu(); opened++; } } catch { /* Next window. */ } }
    return opened > 0;
  },
  focusRow(key: string): boolean {
    const row = measureOverlay()?.m.rows.find(item => item.key === key);
    try { row?.node?.focus?.(); } catch { return false; }
    return !!row;
  },
  closeMenu(): void {
    for (const win of overlayWindows(windowStore())) { try { win?.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  },
};
// Published for the UI Tour's in-game pass (coreUiTour.ts INGAME_TOUR_CONTROL_KEY; read there without an import).
try { (globalThis as any)[Symbol.for("core.inGame.tour.v1")] = inGameTourControl; } catch { /* The pass reports it missing. */ }
function installInGameLayout(popups: (main: Document) => Document[], patcher: { patchFiber(fiber: any): string }, locale: () => string): () => void {
  layoutPopups = popups;
  let lastLine = "", touched = new Set<Document>();
  const snapshotFor = new Set<number>();
  const listened = new WeakSet<Document>();
  const ownerTries = new Map<number, { at: number; n: number; logged: boolean }>();
  const measureDoc = (doc: Document, app: number, sel: InGameSelectors3424): InGameMeasure3424 | undefined => {
    const measured = measureInGameMenu3424(doc, sel, rowKeyOf);
    if (!measured) return undefined;
    applyInGame(doc, measured);
    touched.add(doc);
    try { ensurePreviewCard(doc, app, locale(), sel.panes ?? [], measured.focus === "controller"); } catch { /* The card is optional. */ }
    return measured;
  };
  // Focus moves are followed at once (Steam moves the DOM focus with the gamepad's), not only on the next look.
  const listen = (doc: Document) => {
    if (listened.has(doc)) return;
    listened.add(doc);
    try { doc.addEventListener("focusin", () => { const app = runningApp(); if (app) { try { measureDoc(doc, app, inGameSelectors()); } catch { /* The next look. */ } } }, true); } catch { /* The loop still runs. */ }
  };
  const hookOwner = (app: number, measured: InGameMeasure3424) => {
    if (!measured.open || measured.walkthrough.present || !measured.rows.length) return;
    const state = ownerTries.get(app) ?? { at: 0, n: 0, logged: false };
    if (Date.now() - state.at < OWNER_RETRY_MS) return;
    state.at = Date.now(); state.n++;
    ownerTries.set(app, state);
    const { row, owner } = findListOwner(measured.rows[0].node);
    const verdict = owner ? patcher.patchFiber(owner) : "refused";
    if (verdict === "patched") log(`${IN_GAME_LOG}: game list hooked from its rows (owner ${String((owner?.type as any)?.name || "anonymous").slice(0, 24)}, rows ${measured.rows.map(r => r.key).join(",")})`);
    if (!state.logged && state.n >= OWNER_SHAPE_AFTER) {
      state.logged = true;
      log(`${IN_GAME_LOG}: Walkthrough still missing after hooking the list (${verdict}; row ${row ? "found" : "not found"}); list shape: ${owner ? ownerShape(owner) || "none" : "no owner"}`);
    }
  };
  const timer = setInterval(() => {
    const app = runningApp();
    let docs: Document[] = [];
    if (app) { try { docs = steamUiDocuments(window, (DFL as any).Router, popups).filter(doc => /^MainMenu/i.test(String(doc.title ?? ""))); } catch { docs = []; } }
    if (!app) { for (const doc of touched) clearInGame(doc); touched = new Set(); ownerTries.clear(); return; }
    const sel = inGameSelectors();
    for (const doc of docs) {
      listen(doc);
      const measured = measureDoc(doc, app, sel);
      if (!measured) continue;
      hookOwner(app, measured);
      const line = inGameLine3424(app, measured);
      if (line !== lastLine) { lastLine = line; log(line); }
      if (!snapshotFor.has(app) && measured.open && coreUiSnapshotControl.available()) {
        snapshotFor.add(app);
        // 3.4.24 (AD15): the snapshot is taken with the overlay's own windows (3.4.23's held Big Picture's only, so the
        // menu it was meant to show was not in it).
        setTimeout(() => { void coreUiSnapshotControl.saveNow(docs).then(answer => log(`${IN_GAME_LOG}: snapshot of the in-game menu ${answer?.ok ? `saved (${String(answer?.path ?? "").split(/[\\/]/).pop()})` : `not saved (${answer?.error ?? "no answer"})`}`)).catch(() => log(`${IN_GAME_LOG}: snapshot of the in-game menu failed`)); }, INGAME_SNAPSHOT_DELAY_MS);
      }
    }
  }, INGAME_LAYOUT_MS);
  return () => { clearInterval(timer); for (const doc of touched) clearInGame(doc); };
}

// Whether the game column carries Core's game entries (the navigation-column Walkthrough is then left out).
export let gameColumnReady: () => boolean = () => false;
