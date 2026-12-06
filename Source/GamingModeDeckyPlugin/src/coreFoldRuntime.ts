// Eternal Core 3.4.5: installs Core's notifications (coreNotify.ts) and launch screen (coreLaunchScreen.ts) in Big
// Picture, and keeps each standing down while its standalone plugin (Playhub Notifications, Launch Curtain) is still
// loaded: re-checked every few seconds from Decky's plugin list, so putting a plugin away hands over without a restart
// and a plugin brought back takes over again. Never two toasts for one notification, never two curtains for one launch.

import { call } from "./controlBackend";
import { doNotDisturb } from "./coreDoNotDisturb";
import { foldState } from "./coreFoldState";
import { installNotifyHook, reclaimStandaloneHook, standaloneNotifyRunning } from "./coreNotify";
import { installLaunchScreen, wireLaunchScreen, launchCurtainRunning, reclaimLaunchCurtain } from "./coreLaunchScreen";
import { launchCopy } from "./coreFoldLocale";
import { favoriteArt } from "./coreFavoriteArt";
import { emblemMarkup } from "./coreMarks";

const STAND_DOWN_POLL_MS = 4000;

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

export function installCoreFold(locale: () => string): () => void {
  const host = window as any;
  foldState.attach({ call: (method: string, ...args: unknown[]) => call(method, ...args) as Promise<any> });

  // ---- notifications ----
  const hook = installNotifyHook({
    store: () => host.NotificationStore,
    active: () => foldState.notifyActive(),
    sounds: () => foldState.get().notify.sounds,
    // 3.4.6 (queue 1): the side a Steam panel covers now (Quick Access right, the Steam menu left), so the toast window
    // never draws over it (quick_settings/helper/core_toast.ps1 moves it to the middle of its edge).
    emit: payload => { void call("core_notify_emit", { ...payload, avoid: sidePanel() }).catch(() => undefined); },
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
  const mainDoc = () => { try { return host.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; } };
  const screen = installLaunchScreen({
    settings: () => foldState.get().launch,
    standDown: () => !foldState.launchActive(),
    copy: () => launchCopy(locale()),
    art: appid => {
      const art = favoriteArt(appid, host.appStore);
      let name = "";
      try { name = String(host.appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { name = ""; }
      return { hero: art.hero, logo: art.logo, name };
    },
    doc: mainDoc,
    emblem: size => emblemMarkup(size, "core-ls"),
    log: line => console.info(line),
  });
  const unwire = wireLaunchScreen(screen, host.SteamClient, mainDoc, () => { try { return Array.from(navigator.getGamepads?.() ?? []); } catch { return []; } });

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
    window.clearInterval(hookTimer);
    window.clearInterval(standTimer);
    stopSubscribe();
    hook.uninstall();
    unwire();
    void call("core_notify_active", false).catch(() => undefined);
  };
}
