// Eternal Core Mark IV (docs/eternal/STEAM-ONLY.md): Core is Steam only. The Steam shortcuts Core made for Epic, GOG,
// Amazon and Xbox games launched a store mode of Core's session helper that no longer exists. Core Health lists them
// (agent StoreShortcutCleanup.cs, from the retired store library's ownership file); after the user confirms in Quick
// Access this removes exactly those shortcuts, because only Big Picture can change Steam's shortcuts:
// 1. begin: the agent checks the confirmed list is still current and copies the ownership file aside first;
// 2. each shortcut Steam still shows is removed only if its target, launch options and start folder are still the ones
//    Core wrote (a shortcut the user edited since is left alone); one Steam no longer shows counts as gone;
// 3. forget: the agent drops the gone ones from the ownership file, so the row shrinks or goes.
// Pure on purpose (Steam and the backend are passed in): tests/storeShortcutCleanup.test.mjs.

export type RetiredStoreShortcut = { appId: number; title: string; executable: string; arguments: string; startDirectory: string };
export type ShortcutReadback = { unAppID?: number; strShortcutExe?: unknown; strShortcutLaunchOptions?: unknown; strShortcutStartDir?: unknown };
export type CleanupSteam = {
  present(appId: number): boolean;
  details(appId: number): Promise<ShortcutReadback | null>;
  remove(appId: number): unknown;
  wait(ms: number): Promise<void>;
};
export type CleanupBackend<H> = {
  begin(action: string): Promise<{ ok?: boolean; result?: string; shortcuts?: unknown } | undefined>;
  forget(action: string, gone: number[]): Promise<{ ok?: boolean; result?: string; health?: H } | undefined>;
};
export type CleanupOutcome<H> = { ok: boolean; result: string; removed: number; gone: number; kept: string[]; health?: H };

export const STORE_SHORTCUTS_ACTION = /^store-shortcuts-[0-9a-f]{8}$/;

const path = (value: unknown) => typeof value === "string" ? value.trim().replace(/^"|"$/g, "").replace(/[\\/]+$/, "").toLowerCase() : null;

// The shortcut is still exactly as Core made it: same app id, target, launch options and start folder.
export function stillCoreShortcut(proof: ShortcutReadback | null, shortcut: RetiredStoreShortcut): boolean {
  return !!proof && proof.unAppID === shortcut.appId && path(proof.strShortcutExe) === path(shortcut.executable)
    && proof.strShortcutLaunchOptions === shortcut.arguments && path(proof.strShortcutStartDir) === path(shortcut.startDirectory);
}

function shortcutsFrom(value: unknown): RetiredStoreShortcut[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item: any) => item && Number.isSafeInteger(item.appId) && item.appId > 0 && item.appId <= 0xffffffff
    && typeof item.executable === "string" && typeof item.arguments === "string" && typeof item.startDirectory === "string")
    .map((item: any) => ({ appId: item.appId, title: typeof item.title === "string" ? item.title : "", executable: item.executable,
      arguments: item.arguments, startDirectory: item.startDirectory }));
}

export async function cleanUpStoreShortcuts<H>(action: string, backend: CleanupBackend<H>, steam: CleanupSteam): Promise<CleanupOutcome<H>> {
  if (!STORE_SHORTCUTS_ACTION.test(action)) return { ok: false, result: "unknown-action", removed: 0, gone: 0, kept: [] };
  const started = await backend.begin(action);
  if (started?.ok !== true) return { ok: false, result: started?.result ?? "failed", removed: 0, gone: 0, kept: [] };
  const gone: number[] = [], kept: string[] = [];
  let removed = 0;
  for (const shortcut of shortcutsFrom(started.shortcuts)) {
    if (!steam.present(shortcut.appId)) { gone.push(shortcut.appId); continue; }
    if (!stillCoreShortcut(await steam.details(shortcut.appId), shortcut)) { kept.push(shortcut.title || String(shortcut.appId)); continue; }
    try { await Promise.resolve(steam.remove(shortcut.appId)); } catch { kept.push(shortcut.title || String(shortcut.appId)); continue; }
    for (let attempt = 0; attempt < 40 && steam.present(shortcut.appId); attempt++) await steam.wait(50);
    if (steam.present(shortcut.appId)) { kept.push(shortcut.title || String(shortcut.appId)); continue; }
    removed++;
    gone.push(shortcut.appId);
  }
  const forgotten = await backend.forget(action, gone);
  return { ok: forgotten?.ok === true && kept.length === 0, result: forgotten?.result ?? "failed", removed, gone: gone.length, kept, health: forgotten?.health };
}

// Steam's side, from Big Picture (community-typed SteamClient.Apps and appStore; the same calls the store library used).
export function steamShortcutAccess(root: any = globalThis as any): CleanupSteam | undefined {
  const apps = root?.SteamClient?.Apps, store = root?.appStore;
  if (typeof apps?.RemoveShortcut !== "function" || typeof apps?.RegisterForAppDetails !== "function" || typeof store?.GetAppOverviewByAppID !== "function")
    return undefined;
  return {
    present: appId => { try { return !!store.GetAppOverviewByAppID(appId); } catch { return true; } },
    details: appId => new Promise(resolve => {
      // Windows Steam can answer first with the shortcut's fields still empty: wait for a full answer (4 s at most).
      let registration: { unregister?: () => void } | undefined, done = false, latest: ShortcutReadback | null = null;
      const finish = (value: ShortcutReadback | null) => { if (done) return; done = true; clearTimeout(timer); try { registration?.unregister?.(); } catch { /* Quiet. */ } resolve(value); };
      const timer = setTimeout(() => finish(latest), 4000);
      const complete = (details: ShortcutReadback) => [details.strShortcutExe, details.strShortcutLaunchOptions, details.strShortcutStartDir].every(field => typeof field === "string");
      try {
        registration = apps.RegisterForAppDetails(appId, (details: ShortcutReadback) => { latest = details ?? null; if (details && complete(details)) finish(details); });
        if (done) registration?.unregister?.();
      }
      catch { finish(null); }
    }),
    remove: appId => apps.RemoveShortcut(appId),
    wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
  };
}
