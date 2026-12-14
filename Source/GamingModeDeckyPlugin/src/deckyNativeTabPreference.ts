/**
 * Playhub-owned suppression of Steam's native Decky tab.
 *
 * Applied at the QAM tab-projection boundary, so it never depends on Playhub's own
 * tab being mounted and it works with every QAM owner: Playhub standalone, the legacy
 * Shortcuts adapter and the Shortcuts qam-bridge host.
 */
export type ProjectedTab = { id?: number | string; key?: number | string; [key: string]: any };
const PLAYHUB_TAB_ID = 0x50484B;
const NATIVE_DECKY_KEY = "999";
const host = (typeof window === "undefined" ? globalThis : window) as any;
const listeners = new Set<() => void>();
let hidden = false;

// 3.4.21 (Y18, tour 3.4.20 61-67: every Decky plugin capture showed the Jarvis tab): with the Plugins tab retired, Decky's
// tab (999) is not in Quick Access's tab list, so the tour's OpenQuickAccessMenu(999) left Quick Access on the tab it was
// on, while Decky's own state still named the plugin the tour asked for (the step read as reached). While the tour
// captures the plugins' panels it asks for Decky's tab back (setDeckyTabTourReveal); every path that removes it stands
// down until the tour is done.
let tourReveal = false;
export const isDeckyTabTourRevealed = () => tourReveal;
export function setDeckyTabTourReveal(next: boolean) {
  const value = next === true;
  if (value === tourReveal) return false;
  tourReveal = value;
  try { (globalThis as any)[Symbol.for("core.decky-tab.tour-reveal.v1")] = value; } catch { /* This module's filter still knows. */ }
  listeners.forEach(listener => { try { listener(); } catch { /* One consumer cannot block the rest. */ } });
  return true;
}
export const isNativeDeckyHidden = () => hidden && !tourReveal;
export function subscribeNativeDeckyHidden(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setNativeDeckyHidden(next: boolean) {
  const value = next === true;
  if (value === hidden) return false;
  hidden = value;
  listeners.forEach(listener => { try { listener(); } catch { /* One consumer cannot block the rest. */ } });
  return true;
}

/** The owner may renumber Playhub's tab; never hide Decky without a way back to it. */
export function currentPlayhubTabId(): number | undefined {
  try {
    const hook = host.DeckyPluginLoader?.tabsHook ?? host.__TABS_HOOK_INSTANCE;
    const registered = hook?.tabs?.find((tab: any) => tab?.__shortcutsPlugin === "Playhub");
    if (registered && Number.isSafeInteger(Number(registered.id))) return Number(registered.id);
  } catch { /* Unknown owner falls back to Playhub's own identifier. */ }
  return PLAYHUB_TAB_ID;
}
// Eternal Core (UI Tour): Core's tab id under Core's name, and Jarvis's (through the Shortcuts bridge it carries the id
// Shortcuts gave it; undefined when Core owns it, under JARVIS_TAB_ID).
export const currentCoreQamTabId = () => currentPlayhubTabId();
export function currentJarvisTabId(): number | undefined {
  try {
    const hook = host.DeckyPluginLoader?.tabsHook ?? host.__TABS_HOOK_INSTANCE;
    const registered = hook?.tabs?.find((tab: any) => tab?.__shortcutsPlugin === "Jarvis");
    if (registered && Number.isSafeInteger(Number(registered.id))) return Number(registered.id);
  } catch { /* Core's own id. */ }
  return undefined;
}
// 3.5.4: Core's Home tab the same way (undefined when Core owns it, under core3504Home.ts HOME_TAB_ID).
export function currentHomeTabId(): number | undefined {
  try {
    const hook = host.DeckyPluginLoader?.tabsHook ?? host.__TABS_HOOK_INSTANCE;
    const registered = hook?.tabs?.find((tab: any) => tab?.__shortcutsPlugin === "Home");
    if (registered && Number.isSafeInteger(Number(registered.id))) return Number(registered.id);
  } catch { /* Core's own id. */ }
  return undefined;
}
const tabKey = (tab: ProjectedTab) => String(tab?.key ?? tab?.id);

// Eternal Core 3.4.15 (QUEUE-3.4.15 item 26, Vonn's decision): Quick Access has no Plugins tab. Each plugin it listed has
// another way in: Core, Awesome Mix and Assemble their own rail icons; Armory the game's Options menu (its artwork page);
// Forge its Mods tab on the game page; The Collector, the plugin store, updates and every plugin's settings Steam
// Settings > Core > Plugins and the Dashboard's Plugins page. Still fail open: without Core's own tab in the rail, Decky's
// tab stays (it would be the only way to the plugins).
export const PLUGINS_TAB_REMOVED = true;
// 3.4.17 (tour 3.4.16 U11: the plug icon was back on the rail): a tab is told by its key OR its id. Through the Shortcuts
// bridge Core's tab carries the bridge's key while its id is Core's (and Decky's own tab may carry its id only), so 3.4.15,
// which compared keys alone, found no Core tab and failed open on every render: Decky's tab stayed. Why the filter last
// kept or removed the tab is recorded (deckyTabFilterState) for the snapshot.
const tabIds = (tab: ProjectedTab) => [tab?.key, tab?.id].filter(value => value !== undefined && value !== null).map(String);
export const isNativeDeckyTab = (tab: ProjectedTab) => tabIds(tab).includes(NATIVE_DECKY_KEY);
let filterState = "not run";
export const deckyTabFilterState = () => filterState;
export function filterNativeDeckyTabs<T extends ProjectedTab>(tabs: T[]): T[] {
  if ((!hidden && !PLUGINS_TAB_REMOVED) || !Array.isArray(tabs)) { filterState = "off"; return tabs; }
  if (tourReveal) { filterState = "kept: UI Tour"; return tabs; }
  if (!tabs.some(isNativeDeckyTab)) { filterState = "no Decky tab"; return tabs; }
  const playhub = currentPlayhubTabId();
  // Fail open: without Playhub's tab in this projection, Decky must stay reachable.
  if (playhub === undefined || !tabs.some(tab => tabIds(tab).includes(String(playhub)))) { filterState = `kept: no Core tab (${String(playhub)}) among ${tabs.map(tab => tabIds(tab).join("/")).join(", ").slice(0, 160)}`; return tabs; }
  filterState = "removed";
  return tabs.filter(tab => !isNativeDeckyTab(tab));
}
