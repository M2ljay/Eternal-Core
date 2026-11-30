import type { CoreUiSetting } from "./coreUiSetting";

// Eternal Core 3.3.15: the Store theme's switch reaches the backend, which owns the store pages' DevTools connection
// (main.py store_theme_set, quick_settings/store_theme.py). The theme runs only while "Store theme" and "Core UI" are
// both on; the backend is told the combined state at startup and on every change of either, never twice in a row.
export function storeThemeWanted(storeTheme: CoreUiSetting, coreUi: CoreUiSetting): boolean {
  return storeTheme.get() === true && coreUi.get() === true;
}

export function installStoreThemeSync(storeTheme: CoreUiSetting, coreUi: CoreUiSetting, send: (on: boolean) => Promise<unknown> | unknown): () => void {
  let sent: boolean | undefined;
  const sync = () => {
    const wanted = storeThemeWanted(storeTheme, coreUi);
    if (wanted === sent) return;
    sent = wanted;
    try { Promise.resolve(send(wanted)).catch(() => { sent = undefined; }); } catch { sent = undefined; }
  };
  const stops = [storeTheme.subscribe(sync), coreUi.subscribe(sync)];
  sync();
  return () => { for (const stop of stops) { try { stop(); } catch { /* Gone. */ } } };
}
