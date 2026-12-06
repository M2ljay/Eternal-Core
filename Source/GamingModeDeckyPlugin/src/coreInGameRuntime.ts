// Eternal Core, in-game: the Steam-bound half of coreInGame.ts and coreGameColumn.ts (the pure halves are tested alone).
import { DFL, SP_REACT as React } from "./decky";
import { logToAgent, requestDashboardSteamFocus } from "./api";
import { createSettingsHandoff, focusedQuickAccessDocument, installInGame, IN_GAME_LOG, qamFocusWhere } from "./coreInGame";
import { collectorAchievementsOpener, createGameColumnPatcher, gameColumnEntries, isShortcutApp } from "./coreGameColumn";
import { refreshSteamMenu, setSteamMenuGameColumn } from "./steamMenuRegistry";
import { walkthroughGameName } from "./coreWalkthroughMenu";
import { romAchievementsLabel, walkthroughLabel } from "./coreGuides";
import { openWalkthrough } from "./coreGamePage";
import { popupDocuments, steamUiDocuments } from "./coreUi";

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
function achievementsFromColumn(app: any, instance: any) {
  const open = collectorAchievementsOpener(window);
  const id = Number(app?.appid) || 0;
  if (!open || !id) return;
  const overlay = (() => { try { return instance?.IsGamepadUIOverlayWindow?.() === true; } catch { return false; } })();
  log(`${IN_GAME_LOG}: ROM Achievements chosen in the game's column (${overlay ? "game overlay" : "Big Picture"}, app ${id})`);
  if (overlay) { try { instance.MenuStore?.CloseSideMenus?.(); } catch { /* Closed. */ } }
  void open(id).then(answer => {
    log(`${IN_GAME_LOG}: The Collector answered ${answer?.ok ? "ok" : String(answer?.reason ?? "no answer")}`);
    if (answer?.ok && overlay) void bringBigPictureForward().then(front => log(`${IN_GAME_LOG}: hand-off taken for Achievements, Big Picture ${front ? "in front" : "front not confirmed"}`));
  }).catch(() => log(`${IN_GAME_LOG}: The Collector did not answer`));
}

export function installCoreInGame(locale: () => string): () => void {
  let wasReady = false, lastDrawn = "";
  const patcher = createGameColumnPatcher(React.createElement as any, {
    entries: (app, instance) => gameColumnEntries(app, { walkthrough: walkthroughLabel(locale()), achievements: collectorAchievementsOpener(window) ? romAchievementsLabel(locale()) : undefined },
      { walkthrough: () => walkthroughFromColumn(app, instance), achievements: () => achievementsFromColumn(app, instance) }),
    drawn: (app, count) => {
      const key = `${Number(app?.appid) || 0}:${count}`;
      if (key !== lastDrawn) { lastDrawn = key; log(`${IN_GAME_LOG}: game column entries drawn (${count}) for app ${Number(app?.appid) || 0}`); }
      if (!wasReady && patcher.ready()) { wasReady = true; setTimeout(refreshSteamMenu, 0); }
    },
    missing: stage => { log(`${IN_GAME_LOG}: game column not hooked (${stage} not found); the Walkthrough row stays in the navigation column`); setTimeout(refreshSteamMenu, 0); },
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
  return () => { stop(); setSteamMenuGameColumn(undefined); gameColumnReady = () => false; };
}

// Whether the game column carries Core's game entries (the navigation-column Walkthrough is then left out).
export let gameColumnReady: () => boolean = () => false;
