// Eternal Core 3.5.3: the Steam-bound half of Quick switch and Players (core3503Players.ts holds the pure half). Steam's
// own data and calls only, each guarded: a call Steam does not have answers false and the panel shows what is known.
// - Recent games: appStore's overviews (rt_last_time_played), the running game: SteamUIStore.MainRunningAppID.
// - Art: Steam's landscape capsule for the app (the user's custom grid first: SteamGridDB / The Collector's covers).
// - Resume: closes Quick Access and steps back to the running game (Big Picture's window: NavigateToRunningApp).
// - Switch: SteamClient.Apps.TerminateApp, only after the user said yes, then SteamClient.Apps.RunGame once Steam says the
//   game has closed. Never the other way round, never without the answer.
// - Players: Steam's controller list (ControllerStore), its battery messages and pictures through
//   core3502ControlRuntime.ts (the Control Map's own reader, not a second one), SwapControllerOrder,
//   SetControllerRumbleSetting, IdentifyController and Steam's own Controller settings page for that controller.
import { DFL } from "./decky";
import { logToAgent } from "./api";
import { batteryFor, chargingFor, pictureFor, pingController, registerControllerData } from "./core3502ControlRuntime";
import { openControllerAction, readSteamControllers } from "./controllerNative";
import { CLOSE_POLL_MS, closeVerdict, movePlan, nextRumbleSetting, playersModel, quickSwitchGames, type PlayerRow, type QuickSwitchGame } from "./core3503Players";

const log = (line: string) => { try { logToAgent(`Core 3.5.3: ${line}`); } catch { /* Diagnostics only. */ } };
const host = () => window as any;
const appStore = () => { try { return host().appStore; } catch { return undefined; } };
const apps = () => { try { return host().SteamClient?.Apps; } catch { return undefined; } };
const input = () => { try { return host().SteamClient?.Input; } catch { return undefined; } };
const controllerStore = () => { try { return host().ControllerStore; } catch { return undefined; } };
const controllerList = (): unknown => { try { return controllerStore()?.GetControllers?.() ?? []; } catch { return []; } };

export function runningAppId(): number {
  try { const id = Number(host().SteamUIStore?.MainRunningAppID ?? (DFL as any)?.Router?.MainRunningAppID ?? 0); return Number.isSafeInteger(id) && id > 0 ? id : 0; } catch { return 0; }
}
const overviewFor = (appid: number): any => { try { return appStore()?.GetAppOverviewByAppID?.(appid); } catch { return undefined; } };
const gameIdOf = (appid: number) => { const overview = overviewFor(appid); return String(overview?.m_gameid ?? overview?.gameid ?? appid); };
export const appName = (appid: number) => { const overview = overviewFor(appid); return String(overview?.display_name ?? "").trim() || String(appid); };

// ---- Quick switch ----
export function readQuickSwitch(): QuickSwitchGame[] {
  const store = appStore();
  let list: unknown = [];
  try { list = store?.allApps ?? host().collectionStore?.allAppsCollection?.allApps ?? []; } catch { list = []; }
  return quickSwitchGames(list, runningAppId());
}
// Steam's landscape art for the row (wide, so it is drawn sharp at the row's size): the custom grid first, then Steam's.
export function quickSwitchArt(appid: number): string {
  const store = appStore();
  const overview = overviewFor(appid);
  if (!store || !overview) return "";
  const attempts: Array<() => unknown> = [
    () => store.GetCustomLandcapeImageURLs?.(overview)?.[0],
    () => store.GetLandscapeImageURLForApp?.(overview),
    () => store.GetCustomImageURLs?.(overview)?.[0],
  ];
  for (const attempt of attempts) { try { const url = attempt(); if (typeof url === "string" && url) return url; } catch { /* Next. */ } }
  return "";
}
const closeMenus = () => { try { (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ } };
// Back to the running game: Quick Access closes (over a game's overlay that alone is the game again), and Big Picture's
// window steps to the running app the way Steam's own Resume does.
export function resumeGame(appid: number): string {
  closeMenus();
  const store = host().SteamUIStore?.WindowStore ?? (DFL as any)?.Router?.WindowStore;
  const main = (() => { try { return store?.GamepadUIMainWindowInstance; } catch { return undefined; } })();
  for (const target of [main, (DFL as any)?.Router]) {
    try { if (typeof target?.NavigateToRunningApp === "function") { target.NavigateToRunningApp(true); log(`Quick switch: resume ${appid} (running app)`); return "running-app"; } } catch { /* Next. */ }
  }
  log(`Quick switch: resume ${appid} (menus closed)`);
  return "closed";
}
export function launchGame(appid: number): boolean {
  const steam = apps();
  if (typeof steam?.RunGame !== "function") return false;
  try { closeMenus(); steam.RunGame(gameIdOf(appid), "", -1, 100); log(`Quick switch: start ${appid}`); return true; } catch { return false; }
}
// Only ever called after the user answered yes. Closes the running game with Steam's own call, waits for Steam to say it
// has closed, then starts the other. Answers what happened ("started", "timeout": still open, nothing started; "other":
// something else runs now, nothing started; "unavailable").
export async function switchGame(running: number, next: number, wait: (ms: number) => Promise<void> = ms => new Promise(done => setTimeout(done, ms))): Promise<"started" | "timeout" | "other" | "unavailable"> {
  const steam = apps();
  if (typeof steam?.TerminateApp !== "function" || typeof steam?.RunGame !== "function" || !(running > 0)) return "unavailable";
  try { steam.TerminateApp(gameIdOf(running), false); } catch { return "unavailable"; }
  log(`Quick switch: closing ${running} for ${next} (confirmed)`);
  const started = Date.now();
  for (;;) {
    const verdict = closeVerdict({ running: runningAppId(), closing: running, elapsedMs: Date.now() - started });
    if (verdict === "closed") break;
    if (verdict !== "wait") { log(`Quick switch: ${verdict} while closing ${running}; ${next} not started`); return verdict; }
    await wait(CLOSE_POLL_MS);
  }
  return launchGame(next) ? "started" : "unavailable";
}

// ---- Players ----
export function readPlayers(): PlayerRow[] {
  registerControllerData();
  return playersModel(controllerList(), batteryFor, chargingFor);
}
export const playerPicture = (art: string, redraw: () => void) => (art ? pictureFor(art, redraw) : undefined);
export type PlayerAction = "up" | "down" | "rumble-test" | "rumble" | "identify" | "settings";
export function runPlayerAction(action: PlayerAction, index: number): string {
  const steam = input();
  const rows = readPlayers();
  const row = rows.find(item => item.index === index);
  if (!row) return "changed";
  try {
    if (action === "up" || action === "down") {
      const plan = movePlan(rows, index, action);
      if (!plan || typeof steam?.SwapControllerOrder !== "function") return "unavailable";
      steam.SwapControllerOrder(plan.a, plan.b);
      return "swapped";
    }
    if (action === "rumble-test") return pingController(index) ? "pulsed" : "unavailable";
    if (action === "rumble") {
      if (typeof steam?.SetControllerRumbleSetting !== "function") return "unavailable";
      const next = nextRumbleSetting(row.rumbleSetting);
      steam.SetControllerRumbleSetting(index, next);
      return next === 1 ? "rumble off" : "rumble on";
    }
    if (action === "identify") {
      if (typeof steam?.IdentifyController === "function") { steam.IdentifyController(index); return "identify"; }
      return pingController(index, 3) ? "identify (pulses)" : "unavailable";
    }
    if (action === "settings") {
      const device = readSteamControllers(controllerStore()).find(item => item.index === index);
      const router = (DFL as any)?.Router?.Navigate ? (DFL as any).Router : (DFL as any)?.Navigation;
      const reason = openControllerAction("settings", device, controllerStore(), router);
      if (reason !== "ready") { try { closeMenus(); input()?.ShowControllerSettings?.(); return "steam settings"; } catch { return reason; } }
      return "settings";
    }
  } catch { return "failed"; } finally { log(`Players: ${action} on controller ${index}`); }
  return "unknown";
}
// Live: Steam's controller list changes, its battery messages (read through the shared map, so polled), and the controller
// notification Core's toast hook announces (coreNotify.ts, "core:controller-notice").
export const CONTROLLER_NOTICE_EVENT = "core:controller-notice";
export function subscribePlayers(listener: () => void): () => void {
  registerControllerData();
  const stops: Array<() => void> = [];
  try {
    const handle = input()?.RegisterForControllerListChanges?.(() => { try { listener(); } catch { /* Next change. */ } });
    if (handle?.unregister) stops.push(() => handle.unregister());
  } catch { /* No list changes on this client. */ }
  const onNotice = () => { try { listener(); } catch { /* Next notice. */ } };
  try { window.addEventListener(CONTROLLER_NOTICE_EVENT, onNotice); stops.push(() => window.removeEventListener(CONTROLLER_NOTICE_EVENT, onNotice)); } catch { /* No window events. */ }
  const timer = window.setInterval(onNotice, 3000);
  stops.push(() => window.clearInterval(timer));
  return () => { for (const stop of stops) { try { stop(); } catch { /* Gone. */ } } };
}
