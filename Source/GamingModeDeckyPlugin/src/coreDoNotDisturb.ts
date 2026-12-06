// Eternal Core 3.4.15 (QUEUE-3.4.15 item 27, Vonn's decision): Quick Access > Core's "Do not disturb". While it is on, no
// pop-up shows: Steam's own toasts (coreNotify.ts, the BShowToast hook: neither Steam's toast nor Core's copy of it) and
// every plugin's toast through the shared toaster (coreToastFilter.ts). Notifications still reach Steam's history; nothing
// is lost, only not shown. Kept in Steam's localStorage under core.dnd ("1" = on); off by default. Self-contained: tests
// load it alone.

export const DND_SETTING_KEY = "core.dnd";

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export type DoNotDisturb = { get(): boolean; set(on: boolean): void; subscribe(listener: () => void): () => void };

export function createDoNotDisturb(storage?: Storage): DoNotDisturb {
  const read = () => { try { return storage?.getItem(DND_SETTING_KEY) === "1"; } catch { return false; } };
  let value = read();
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(on: boolean) {
      const next = on === true;
      try { storage?.setItem(DND_SETTING_KEY, next ? "1" : "0"); } catch { /* This session only. */ }
      if (next === value) return;
      value = next;
      for (const listener of [...listeners]) { try { listener(); } catch { /* The others still hear it. */ } }
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

function defaultStorage(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export const doNotDisturb: DoNotDisturb = createDoNotDisturb(defaultStorage());
