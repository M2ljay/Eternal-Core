// Eternal Core 3.4.5: installs Core's notifications (coreNotify.ts) and launch screen (coreLaunchScreen.ts) in Big
// Picture, and keeps each standing down while its standalone plugin (Playhub Notifications, Launch Curtain) is still
// loaded: re-checked every few seconds from Decky's plugin list, so putting a plugin away hands over without a restart
// and a plugin brought back takes over again. Never two toasts for one notification, never two curtains for one launch.

import { call } from "./controlBackend";
import { doNotDisturb } from "./coreDoNotDisturb";
import { foldState } from "./coreFoldState";
import { installNotifyHook, reclaimStandaloneHook, standaloneNotifyRunning } from "./coreNotify";
import { installLaunchScreen, wireLaunchScreen, launchCurtainRunning, reclaimLaunchCurtain, launchDialogVisible, launchDialogInfo } from "./coreLaunchScreen";
import { launchIconFrom, recentApps, warmList, WARM_EVERY_MS, WARM_FIRST_MS } from "./core3502Warp"; // 3.5.2 (Warp)
import { collectorFavorites, favoriteApps, favoritesCollection } from "./coreHomeTabs";
import { launchCopy } from "./coreFoldLocale";
import { favoriteArt } from "./coreFavoriteArt";
import { coreNote } from "./coreNotes";
import { createLaunchLogger } from "./coreLaunchLog";
import { logToAgent } from "./api";
import { ensureMotionSheet, isVrApp, withNova3425 } from "./coreMotion3425"; // 3.4.25 (AE2, AE3)
import { sendCoreToast, type ToastSendDeps } from "./coreToastSend"; // 3.5.1 (Mark V: one toast system)
import { playChime } from "./coreChimes";
import { RARITY_KEY, rarityCache, readJson } from "./coreAchievements";

const STAND_DOWN_POLL_MS = 4000;

// 3.5.2 (Warp): the game's high-resolution icon from Core's agent (main.py core_launch_icon: SteamGridDB, then the game's
// own executable; agent LaunchIcons.cs), remembered for this session once found. "pending": the agent is still fetching.
const launchIcons = new Map<number, string>();
export async function launchIcon(appid: number, name: string, ask: (appid: number, name: string) => Promise<any> = (id, title) => call("core_launch_icon", id, title) as Promise<any>): Promise<string | "pending" | undefined> {
  const known = launchIcons.get(appid);
  if (known) return known;
  let answer: any;
  try { answer = await ask(appid, name); } catch { return undefined; }
  const url = launchIconFrom(answer);
  if (url) { launchIcons.set(appid, url); return url; }
  return answer?.error === "pending" ? "pending" : undefined;
}
// 3.5.2 (Warp): the recently played and favourite games, for the agent's background icon fill (a low rate, agent side).
function warmLaunchIcons(host: any): void {
  try {
    const store = host.collectionStore;
    const lists = store?.userCollections;
    const collections = Array.isArray(lists) ? lists : lists && typeof lists.values === "function" ? Array.from(lists.values()) : [];
    const favorites = favoriteApps(favoritesCollection(store), 40, collectorFavorites(collections));
    const recent = recentApps(host.appStore?.allApps ?? store?.allAppsCollection?.allApps, 24);
    const items = warmList(favorites, recent);
    if (items.length) void call("core_launch_icons_warm", items).catch(() => undefined);
  } catch { /* Next round. */ }
}

// 3.4.23 (AC13): Warp's ring icon and subtitle for an app. A Steam game: its library icon on Steam's CDN (the same image
// Steam's own library draws) and "Steam"; a non-Steam shortcut (a ROM from The Collector, "<title> (<console>)"): no
// icon of its own (Core's emblem stays in the ring) and its console. Nothing about the user.
// 3.5.2 (Warp): that CDN icon is 32 px (sometimes 64), so Warp shows it only at 128 px or more (never upscaled); the
// high-resolution icon comes from Core's agent (launchIcon below, core3502Warp.ts), for ROMs too.
export const STEAM_APP_ICON_URL = "https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps";
export function launchArtExtras(appid: number, overview: any): { icon: string[]; subtitle: string } {
  const shortcut = appid >= 0x80000000 || (() => { try { return overview?.BIsShortcut?.() === true; } catch { return false; } })();
  if (shortcut) {
    const name = String(overview?.display_name ?? "");
    const match = /\(([^()]{1,40})\)\s*$/.exec(name);
    return { icon: [], subtitle: match ? match[1].trim() : "" };
  }
  const hash = String(overview?.icon_hash ?? "");
  return { icon: /^[0-9a-f]{40}$/i.test(hash) && appid > 0 ? [`${STEAM_APP_ICON_URL}/${Math.trunc(appid)}/${hash}.jpg`] : [], subtitle: "Steam" };
}

// Big Picture's open side menu (MenuStore.GetOpenSideMenu: 1 the Steam menu, 2 Quick Access) as the side it covers.
export function sideFor(open: unknown): "left" | "right" | "" {
  return open === 2 ? "right" : open === 1 ? "left" : "";
}
function sidePanel(): "left" | "right" | "" {
  try {
    const instance = (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance;
    const menu = instance?.MenuStore ?? instance?.m_MenuStore;
    return sideFor(menu?.GetOpenSideMenu?.());
  } catch { return ""; }
}
const HOOK_RETRY_MS = 500, HOOK_RETRIES = 60;
// 3.4.9 (N5): whether Core draws Steam's toasts now (its hook on, not standing down): the UI Tour captures Core's toast
// window by time instead of looking for a Steam card that is never drawn.
let drawingToasts = false;
export const coreDrawsToasts = () => drawingToasts;

// 3.5.1 (Mark V): a Steam achievement's global unlock percentage from Home > Achievements' rarity cache (keyed by the
// achievement's display name, which is the toast's title); undefined until its game's rates were read once.
export function cachedSteamRarity(storage: { getItem(key: string): string | null } | undefined, appid: number, name: string): number | undefined {
  try {
    const pct = rarityCache(readJson(storage, RARITY_KEY)).games[String(appid)]?.rates?.[name];
    return typeof pct === "number" ? pct : undefined;
  } catch { return undefined; }
}
const localStore = () => { try { return window.localStorage; } catch { return undefined; } };

// 3.5.1: the toast sender's wiring, set while Core's fold is installed; Core's own toasts (coreRaToasts.ts) send
// through showCoreToast, falling back to Steam's toaster while Core does not draw toasts.
let toastDeps: ToastSendDeps | undefined;
export function showCoreToast(payload: Record<string, any>): Promise<string> {
  return toastDeps ? sendCoreToast(payload, toastDeps, true) : Promise.resolve("hidden");
}

export function installCoreFold(locale: () => string, fallbackToast?: (toast: { title: string; body: string }) => void): () => void {
  const host = window as any;
  foldState.attach({ call: (method: string, ...args: unknown[]) => call(method, ...args) as Promise<any> });
  toastDeps = {
    call: (method, payload) => call(method, payload) as Promise<any>,
    active: () => drawingToasts,
    sounds: () => foldState.get().notify.sounds,
    quiet: () => doNotDisturb.get(),
    locale,
    side: sidePanel,
    steamRarity: (appid, name) => cachedSteamRarity(localStore(), appid, name),
    chime: name => { playChime(name, window); },
    fallback: fallbackToast,
    // 3.5.1: the auto-screenshot setting is stored; Core has no in-game screenshot call yet (CORE-UI.md, 3.5.1).
    autoShot: { enabled: () => foldState.get().notify.auto_screenshot === true, take: () => { console.info("[Core] auto-screenshot: wanted (no in-game screenshot call yet)"); } },
    log: line => console.info(line),
  };
  const deps = toastDeps;

  // ---- notifications ----
  const hook = installNotifyHook({
    store: () => host.NotificationStore,
    active: () => foldState.notifyActive(),
    sounds: () => foldState.get().notify.sounds,
    // 3.4.6 (queue 1): the side a Steam panel covers now (Quick Access right, the Steam menu left), so the toast window
    // never draws over it (quick_settings/helper/core_toast.ps1 moves it to the middle of its edge).
    // 3.4.25 (AE3): a 100 % or a Mastery carries `nova` (the #F5C451 toast, AE3 Nova).
    // 3.5.1 (Mark V): through the one sender (coreToastSend.ts): tone, rarity tier and kicker, then Core's chime.
    emit: payload => { void withNova3425(payload).then(payload => sendCoreToast(payload, { ...deps, active: () => true })).catch(() => undefined); },
    appStore: () => host.appStore,
    log: line => console.info(line),
    quiet: () => doNotDisturb.get(),
  });
  let tries = 0;
  const hookTimer = window.setInterval(() => {
    if (hook.install() || ++tries >= HOOK_RETRIES) window.clearInterval(hookTimer);
  }, HOOK_RETRY_MS);
  hook.install();

  // ---- launch screen ----
  const launchLog = createLaunchLogger((key, text) => coreNote(key, text), () => { try { return window.localStorage; } catch { return undefined; } });
  // 3.4.23 (AC13): every "Core launch:" line also to the agent's log (a file on the PC).
  const launchLogAll = (line: string) => { launchLog(line); logToAgent(line); };
  const mainDoc = () => { try { return host.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; } };
  const screen = installLaunchScreen({
    settings: () => foldState.get().launch,
    standDown: () => !foldState.launchActive(),
    copy: () => launchCopy(locale()),
    art: appid => {
      const art = favoriteArt(appid, host.appStore);
      let name = "";
      try { name = String(host.appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { name = ""; }
      // 3.4.18 (Warp): the logo or the name only; no hero art on the launch screen.
      // 3.4.23 (AC13): plus the game's icon for the crimson ring and the platform line (launchArtExtras).
      let overview: any;
      try { overview = host.appStore?.GetAppOverviewByAppID?.(appid); } catch { overview = undefined; }
      return { logo: art.logo, name, ...launchArtExtras(appid, overview), vr: isVrApp(overview) }; // 3.4.25 (AE2)
    },
    locale,
    doc: mainDoc,
    motionSheet: doc => { ensureMotionSheet(doc); }, // 3.4.25 (AE2)
    // 3.4.23 (AC13): every launch step as "Core launch:" lines in Core's notes (the next snapshot carries them) and a
    // localStorage ring that survives a reload (coreLaunchLog.ts).
    log: launchLogAll,
    // 3.4.23 (AC13): a blur before the game runs does not end Warp (coreLaunchScreen.ts blur / lifetime).
    focused: () => { const doc = mainDoc(); try { return doc ? doc.hasFocus() && doc.visibilityState !== "hidden" : true; } catch { return true; } },
    // 3.4.24 (AD14): Warp steps aside only while one of Steam's dialogs is on screen in Big Picture.
    dialog: () => { const doc = mainDoc(); return !!doc && launchDialogVisible(doc); },
    // 3.5.2 (Warp): and only for one that needs an answer; Steam's progress windows (install scripts, sync) stay covered.
    dialogInfo: () => { const doc = mainDoc(); return doc ? launchDialogInfo(doc) : undefined; },
    // 3.5.2 (Warp): the high-resolution icon, after Warp shows (never holds the launch).
    iconLater: (appid, name) => launchIcon(appid, name),
  });
  // 3.5.2 (Warp): the agent warms the icons of the recent and favourite games in the background.
  const warmFirst = window.setTimeout(() => warmLaunchIcons(host), WARM_FIRST_MS);
  const warmTimer = window.setInterval(() => warmLaunchIcons(host), WARM_EVERY_MS);
  const unwire = wireLaunchScreen(screen, host.SteamClient, mainDoc, () => { try { return Array.from(navigator.getGamepads?.() ?? []); } catch { return []; } }, launchLogAll);

  // ---- standing down, and telling the backend whether Core draws notifications now ----
  let lastActive: boolean | undefined;
  const check = () => {
    let inventory: any;
    try { inventory = host.DeckyPluginLoader?.deckyState?.publicState?.(); } catch { inventory = undefined; }
    const notifyDown = standaloneNotifyRunning(inventory, host.NotificationStore), launchDown = launchCurtainRunning(inventory, host);
    // Handing over (the plugins put away, Decky restarted while Steam's page stayed): what they left behind is released
    // and Core's hook goes on, at once rather than after a restart of Steam.
    if (!notifyDown) {
      if (reclaimStandaloneHook(host.NotificationStore) > 0) console.info("[Core] notifications: the standalone plugin's leftover hook released");
      if (!hook.installed()) hook.install();
    }
    if (!launchDown && reclaimLaunchCurtain(host) > 0) console.info("[Core] launch screen: Launch Curtain's leftover listeners released");
    foldState.setStandDown(notifyDown, launchDown);
    const active = foldState.notifyActive() && hook.installed();
    drawingToasts = active;
    if (active !== lastActive) { lastActive = active; void call("core_notify_active", active).catch(() => { lastActive = undefined; }); }
  };
  const stopSubscribe = foldState.subscribe(check);
  void foldState.load().then(check, check);
  const standTimer = window.setInterval(check, STAND_DOWN_POLL_MS);

  return () => {
    drawingToasts = false;
    if (toastDeps === deps) toastDeps = undefined;
    window.clearInterval(hookTimer);
    window.clearInterval(standTimer);
    window.clearTimeout(warmFirst);
    window.clearInterval(warmTimer);
    stopSubscribe();
    hook.uninstall();
    unwire();
    void call("core_notify_active", false).catch(() => undefined);
  };
}
