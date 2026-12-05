// Eternal Core 3.4.5: the live state of Core's notifications and launch screen (coreNotify.ts, coreLaunchScreen.ts):
// their settings as the backend keeps them, and whether each stands down for a standalone plugin still loaded. Read by
// the hooks index.tsx installs and by the settings rows (CoreFoldSettings.tsx). Pure apart from the backend calls it is
// handed: tests/core345fold.test.mjs.

import { DEFAULT_NOTIFY_SETTINGS, normalizeNotifySettings, type NotifySettings } from "./coreNotify";
import { DEFAULT_LAUNCH_SETTINGS, normalizeLaunchSettings, type LaunchSettings } from "./coreLaunchScreen";

export type FoldSnapshot = { notify: NotifySettings; launch: LaunchSettings; notifyStandDown: boolean; launchStandDown: boolean; loaded: boolean };
export type FoldBackend = { call: <T = unknown>(method: string, ...args: unknown[]) => Promise<T> };

export function createFoldState(backend?: FoldBackend) {
  let snapshot: FoldSnapshot = { notify: DEFAULT_NOTIFY_SETTINGS, launch: DEFAULT_LAUNCH_SETTINGS, notifyStandDown: false, launchStandDown: false, loaded: false };
  let api = backend;
  const listeners = new Set<() => void>();
  const publish = (next: Partial<FoldSnapshot>) => {
    const merged = { ...snapshot, ...next };
    if (JSON.stringify(merged) === JSON.stringify(snapshot)) return;
    snapshot = merged;
    for (const listener of [...listeners]) { try { listener(); } catch { /* The others still hear it. */ } }
  };
  return {
    get: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    attach(next: FoldBackend) { api = next; },
    // Whether Core draws Steam's notifications / its launch screen right now.
    notifyActive: () => snapshot.loaded && snapshot.notify.enabled && !snapshot.notifyStandDown,
    launchActive: () => snapshot.loaded && snapshot.launch.enabled && !snapshot.launchStandDown,
    setStandDown(notify: boolean, launch: boolean) { publish({ notifyStandDown: notify, launchStandDown: launch }); },
    async load() {
      if (!api) return snapshot;
      const [notify, launch] = await Promise.all([
        api.call("core_notify_settings").catch(() => undefined),
        api.call("core_launch_settings").catch(() => undefined),
      ]);
      publish({ notify: normalizeNotifySettings(notify ?? snapshot.notify), launch: normalizeLaunchSettings(launch ?? snapshot.launch), loaded: true });
      return snapshot;
    },
    // Optimistic: the row moves at once; the backend's answer (normalized) settles it.
    async saveNotify(patch: Partial<NotifySettings>) {
      publish({ notify: normalizeNotifySettings({ ...snapshot.notify, ...patch, duration_by_kind: { ...snapshot.notify.duration_by_kind, ...(patch.duration_by_kind ?? {}) }, visible_kinds: { ...snapshot.notify.visible_kinds, ...(patch.visible_kinds ?? {}) } }) });
      try { const saved = await api?.call("core_notify_save", patch); if (saved) publish({ notify: normalizeNotifySettings(saved) }); } catch { /* The row keeps the choice; the next load settles it. */ }
    },
    async saveLaunch(patch: Partial<LaunchSettings>) {
      publish({ launch: normalizeLaunchSettings({ ...snapshot.launch, ...patch }) });
      try { const saved = await api?.call("core_launch_save", patch); if (saved) publish({ launch: normalizeLaunchSettings(saved) }); } catch { /* As above. */ }
    },
  };
}
export type FoldState = ReturnType<typeof createFoldState>;
export const foldState: FoldState = createFoldState();
