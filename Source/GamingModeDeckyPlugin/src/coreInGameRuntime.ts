// Eternal Core, in-game: the Steam-bound half of coreInGame.ts and coreGameColumn.ts (the pure halves are tested alone).
import { DFL, SP_REACT as React } from "./decky";
import { logToAgent, requestDashboardSteamFocus } from "./api";
import { createSettingsHandoff, focusedQuickAccessDocument, installInGame, IN_GAME_LOG, qamFocusWhere } from "./coreInGame";
import { collectorAchievementsOpener, createGameColumnPatcher, gameColumnEntries, isShortcutApp, romGuideSearchUrl, romTitleAndConsole } from "./coreGameColumn";
import { refreshSteamMenu, setSteamMenuGameColumn } from "./steamMenuRegistry";
import { walkthroughGameName } from "./coreWalkthroughMenu";
import { romAchievementsLabel, romGuidesLabel, walkthroughLabel } from "./coreGuides";
import { openWalkthrough } from "./coreGamePage";
import { CORE_UI_CLASS_MAPS_KEY, popupDocuments, steamUiDocuments } from "./coreUi";
import { plainSelector } from "./coreUiStyles";
import { applyRail, clearRail, inGameLine, INGAME_LAYOUT_MS, leafTexts, measureInGameMenu, PREVIEW_CLASS, previewFromTexts, previewWords, type InGameSelectors } from "./coreInGameLayout";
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

// 3.4.23 (AC14, Vonn and Gemini 01:21): the card itself. It reads Steam's own layout summary (kept in the page, hidden by
// coreUiStyles.ts ingame-menu-3423 until Controller settings is chosen) once a second while it is drawn, so it names the
// layout the game uses now. Not focusable: the row keeps the focus, A opens Steam's full layout.
// The card's slide-in (Core UI's sheet holds no at-rules; the card brings its own).
export const PREVIEW_KEYFRAMES = "@keyframes core-ingame-preview-in{from{opacity:0;translate:24px 0}to{opacity:1;translate:0 0}}";
function ControllerPreviewCard({ appId, locale }: { appId: number; locale: string }) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const [seen, setSeen] = React.useState<{ name: string; bindings: string[] }>({ name: "", bindings: [] });
  React.useEffect(() => {
    const read = () => {
      const doc = ref.current?.ownerDocument;
      if (!doc) return;
      const panes = inGameSelectors().panes ?? [];
      const pane = panes.map(selector => { try { return doc.querySelector(selector); } catch { return null; } }).find(Boolean);
      const next = pane ? previewFromTexts(leafTexts(pane)) : { name: "", bindings: [] };
      setSeen(current => current.name === next.name && current.bindings.join("|") === next.bindings.join("|") ? current : next);
    };
    read();
    const timer = setInterval(read, 1000);
    return () => clearInterval(timer);
  }, [appId]);
  const words = previewWords(locale);
  return React.createElement("div", { ref, className: PREVIEW_CLASS, "data-core-ingame-preview": appId, "aria-hidden": "true", style: { display: "none" } },
    React.createElement("style", null, PREVIEW_KEYFRAMES),
    React.createElement("div", { className: `${PREVIEW_CLASS}-kicker` }, words.kicker.toLocaleUpperCase()),
    React.createElement("div", { className: `${PREVIEW_CLASS}-name` }, seen.name || "Steam Input"),
    seen.bindings.length ? React.createElement("div", { className: `${PREVIEW_CLASS}-binds` }, ...seen.bindings.map(text => React.createElement("span", { key: text }, text))) : null,
    React.createElement("div", { className: `${PREVIEW_CLASS}-hint` }, `A · ${words.open}`));
}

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
    // 3.4.23 (AC14): the compact controller layout card after Steam's entries (shown by CSS while Controller settings has
    // the focus).
    extra: app => React.createElement(ControllerPreviewCard, { appId: Number(app?.appid) || 0, locale: locale() }),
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
  const stopLayout = installInGameLayout(popups);
  return () => { stop(); stopLayout(); setSteamMenuGameColumn(undefined); gameColumnReady = () => false; };
}

// 3.4.23 (AC14): while a game runs, the game overlay's Steam menu is measured every INGAME_LAYOUT_MS (coreInGameLayout.ts):
// the collapsed rail's attribute and the list's shift on that window's root, one "Core in-game:" line to the agent's log
// whenever what it measured changes, and one Core UI snapshot (with its screenshot) the first time the menu is opened over
// each game, so the next session's files show the in-game menu the UI Tour cannot reach. Nothing runs without a game.
export const INGAME_SNAPSHOT_DELAY_MS = 1500;
function inGameSelectors(): InGameSelectors {
  const maps = (() => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } })();
  return {
    menu: plainSelector(maps.mainmenu, "Menu"), app: plainSelector(maps.mainmenu, "AppColumn"), item: plainSelector(maps.mainmenu, "Item"),
    panes: [plainSelector(maps.configsummary, "ControllerConfiguratorSummary"), plainSelector(maps.configurator, "ControllerConfiguratorMain"), plainSelector(maps.overlay, "ControllerConfiguratorWrapper")].filter(Boolean) as string[],
  };
}
function installInGameLayout(popups: (main: Document) => Document[]): () => void {
  let lastLine = "", touched = new Set<Document>();
  const snapshotFor = new Set<number>();
  const timer = setInterval(() => {
    const app = runningApp();
    let docs: Document[] = [];
    if (app) { try { docs = steamUiDocuments(window, (DFL as any).Router, popups).filter(doc => /^MainMenu/i.test(String(doc.title ?? ""))); } catch { docs = []; } }
    if (!app) { for (const doc of touched) clearRail(doc); touched = new Set(); return; }
    const sel = inGameSelectors();
    for (const doc of docs) {
      const measured = measureInGameMenu(doc, sel);
      if (!measured) continue;
      applyRail(doc, measured);
      touched.add(doc);
      const line = inGameLine(app, measured);
      if (line !== lastLine) { lastLine = line; log(line); }
      if (!snapshotFor.has(app) && coreUiSnapshotControl.available()) {
        snapshotFor.add(app);
        setTimeout(() => { void coreUiSnapshotControl.saveNow().then(answer => log(`${IN_GAME_LOG}: snapshot of the in-game menu ${answer?.ok ? `saved (${String(answer?.path ?? "").split(/[\\/]/).pop()})` : `not saved (${answer?.error ?? "no answer"})`}`)).catch(() => log(`${IN_GAME_LOG}: snapshot of the in-game menu failed`)); }, INGAME_SNAPSHOT_DELAY_MS);
      }
    }
  }, INGAME_LAYOUT_MS);
  return () => { clearInterval(timer); for (const doc of touched) clearRail(doc); };
}

// Whether the game column carries Core's game entries (the navigation-column Walkthrough is then left out).
export let gameColumnReady: () => boolean = () => false;
