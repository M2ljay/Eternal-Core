import type { ReactNode } from "react";
import { createQamLayoutRuntime } from "./qamLayoutRuntime";
import { createQamTabVisibility } from "./qamTabVisibility";
import { createStandaloneDeckyHost, STANDALONE_HOST } from "./deckyHostStandalone";
import { subscribeNativeDeckyHidden } from "./deckyNativeTabPreference";

const BRIDGE = Symbol.for("shortcuts.qam-bridge.v1");
const INSTANCE = Symbol.for("playhub.qam.v1");
const EVENT = "shortcuts:qam-bridge-changed";
// Identity layer 6, storage keys (3.5.7, docs/eternal/REBRAND.md): Core's key; the Playhub key is read once and copied
// (copy-only, never removed) so a rollback to 3.5.6 still finds its own. Drop the fallback in the release after 3.5.7.
const STORAGE = "core.qam.visible.v1";
const LEGACY_STORAGE = "playhub.qam.visible.v1";
const TAB_ID = 0x50484B;
type Tab = { key?: number | string; id?: number | string; decky?: boolean; [key: string]: any };
type Hook = { tabs: Tab[]; render: (tabs: Tab[], visible: boolean) => unknown };
// Core UI phase 1: Core can own more than one tab (Jarvis's, right after Core's). Each extra tab is rendered by
// Decky's own renderer exactly like Core's, and removed with it.
export interface QamExtraTab { id: number; name: string; content: ReactNode; icon: ReactNode; title?: ReactNode }
export interface PlayhubQamOptions { content: ReactNode; icon: ReactNode; title?: ReactNode; extraTabs?: QamExtraTab[] }
interface Bridge {
  protocol: number;
  register(entry: PlayhubQamOptions & { name: string; defaultVisible: boolean }): Promise<() => void>;
  getVisible(name: string): boolean;
  setVisible(name: string, visible: boolean): Promise<void>;
  subscribe(listener: () => void): () => void;
}
export interface PlayhubQamState { visible: boolean; available: boolean; pending: boolean }
const listeners = new Set<() => void>();
let state: PlayhubQamState = { visible: true, available: false, pending: false };
let changeVisibility: ((visible: boolean) => Promise<void>) | undefined;
export const getPlayhubQamState = () => state;
export function subscribePlayhubQam(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function publish(next: PlayhubQamState) {
  if (JSON.stringify(next) === JSON.stringify(state)) return;
  state = next;
  listeners.forEach((listener) => listener());
}
export async function setPlayhubQamVisible(visible: boolean) {
  await changeVisibility?.(visible);
}
function readVisible(): boolean {
  try {
    let value = localStorage.getItem(STORAGE);
    if (value === null) {
      value = localStorage.getItem(LEGACY_STORAGE);
      if (value !== null) { try { localStorage.setItem(STORAGE, value); } catch { /* The old key still answers. */ } }
    }
    return value !== "false";
  } catch { return true; }
}
function cacheVisible(visible: boolean) {
  localStorage.setItem(STORAGE, String(visible));
}

// Own only the Playhub entry. Decky's renderer still creates its panel shape.
// Never alter Steam bundles, the registry, or unrelated rendered tab objects.
export function installStandaloneQam(hook: Hook, options: PlayhubQamOptions, isVisible: () => boolean) {
  if (!Array.isArray(hook?.tabs) || typeof hook.render !== "function"
      || !hook.tabs.some((tab) => tab.id === 999)
      || hook.tabs.some((tab) => String(tab.id) === String(TAB_ID))) return null;
  const descriptor = Object.getOwnPropertyDescriptor(hook, "render");
  // Unknown wrappers must be left alone, including older Shortcuts versions.
  if (descriptor) return null;
  const previous = hook.render;
  const probe = Object.create(hook);
  Object.defineProperty(probe, "tabs", { value: [{ id: TAB_ID, ...options, title: options.title ?? "Core" }] });
  const sample: Tab[] = [];
  try {
    const result = previous.call(probe, sample, false);
    if (result != null || sample.length !== 1 || String(sample[0].key) !== String(TAB_ID) || sample[0].decky !== true) return null;
  } catch { return null; }
  const WeakReference = (globalThis as any).WeakRef;
  if (typeof WeakReference !== "function") return null;
  const extras = (options.extraTabs ?? []).filter(extra => Number.isSafeInteger(extra.id) && extra.id !== TAB_ID && !hook.tabs.some((tab) => String(tab.id) === String(extra.id)))
    .map(extra => {
      const extraProbe = Object.create(hook);
      Object.defineProperty(extraProbe, "tabs", { value: [{ id: extra.id, content: extra.content, icon: extra.icon, title: extra.title ?? extra.name }] });
      return { id: extra.id, probe: extraProbe };
    });
  const arrays = new Set<{ deref(): Tab[] | undefined }>();
  const arrayStates = new WeakMap<Tab[], { visible: boolean; tab?: Tab; extras?: Map<number, Tab> }>();
  const own = new WeakSet<object>();
  const clean = (tabs: Tab[]) => {
    for (let i = tabs.length - 1; i >= 0; i--) if (own.has(tabs[i])) tabs.splice(i, 1);
  };
  const wrapper = function(this: Hook, tabs: Tab[], visible: boolean) {
    if (this !== hook || !Array.isArray(tabs) || Object.isFrozen(tabs)) return previous.call(this, tabs, visible);
    // Steam renders the QAM with no error boundary above this hook: a throw that escapes
    // here takes down the overlay and Steam itself. Our own faults therefore uninstall
    // the wrapper and fall back to Decky's render; a fault raised by Decky's own render
    // still propagates, because it would have with or without us.
    const detach = () => {
      try { deckyHost.stop(); layout.stop(); visibility.stop(); } catch { /* Already torn down. */ }
      try { clean(tabs); } catch { /* Leave the array as Steam built it. */ }
      try { if (hook.render === wrapper) delete (hook as Partial<Hook>).render; } catch { /* Frozen hook. */ }
    };
    try { deckyHost.beforeRender(tabs); layout.beforeRender(tabs); clean(tabs); }
    catch { detach(); return previous.call(this, tabs, visible); }
    let result: unknown;
    // Decky's own render failing is not our fault, but our host must not keep a lease
    // on a hook that no longer works: tear down, then let the error propagate as before.
    try { result = previous.call(this, tabs, visible); }
    catch (error) { detach(); throw error; }
    try {
      let record = arrayStates.get(tabs);
      if (!record) { record = { visible }; arrayStates.set(tabs, record); arrays.add(new WeakReference(tabs)); }
      record.visible = visible;
      if (isVisible() && !tabs.some((tab) => String(tab.key) === String(TAB_ID))) {
        const created: Tab[] = record.tab ? [record.tab] : [];
        previous.call(probe, created, visible);
        if (created.length === 1) { record.tab = created[0]; own.add(created[0]); tabs.unshift(created[0]); }
      }
      // Extra tabs (Jarvis, then Home since 3.5.4) go right after Core's in their order, or first when Core's is hidden.
      let placed = 0;
      for (const extra of extras) {
        if (tabs.some((tab) => String(tab.key) === String(extra.id))) { placed++; continue; }
        record.extras ??= new Map();
        const known = record.extras.get(extra.id);
        const created: Tab[] = known ? [known] : [];
        previous.call(extra.probe, created, visible);
        if (created.length !== 1 || String(created[0].key) !== String(extra.id)) continue;
        record.extras.set(extra.id, created[0]); own.add(created[0]);
        const core = tabs.findIndex((tab) => String(tab.key) === String(TAB_ID));
        tabs.splice((core >= 0 ? core + 1 : 0) + placed, 0, created[0]);
        placed++;
      }
      layout.afterRender(tabs, visible);
      deckyHost.afterRender(tabs, visible);
      // 3.5.3: no tab decorator any more (3.4.21's Notifications "Clear all" is gone): Steam's tabs are left as Steam drew them.
      visibility.update(layout.getManagedVisibility());
      // 3.4.5: the tab ids the rail shows now (the UI Tour skips the others as "not on the rail").
      try { (window as any)[Symbol.for("core.qam.rail")] = { keys: tabs.map((tab) => String(tab.key)), at: Date.now() }; } catch { /* Tour only. */ }
    } catch { detach(); }
    return result;
  };
  try { Object.defineProperty(hook, "render", { configurable: true, writable: true, value: wrapper }); }
  catch { return null; }
  const refresh = () => {
      for (const reference of arrays) {
        const tabs = reference.deref();
        if (tabs) wrapper.call(hook, tabs, arrayStates.get(tabs)?.visible ?? false);
        else arrays.delete(reference);
      }
  };
  const deckyHost = createStandaloneDeckyHost(hook, previous, TAB_ID,
    () => hook.render === wrapper && isVisible(), refresh);
  const layout = createQamLayoutRuntime(hook, previous, TAB_ID, refresh);
  // Core's tab, Jarvis's (and any extra) and the layout's plugin shortcuts are never hidden by the DOM override.
  const visibility = createQamTabVisibility(undefined, { protectedIds: () => [TAB_ID, ...extras.map(extra => extra.id), ...layout.protectedIds()] });
  (window as any)[STANDALONE_HOST] = deckyHost.capability;
  // 3.4.22 (Z9, tour 3.4.21 61-67: "timeout: page not reached"): the UI Tour's request for Decky's tab back only changed a
  // flag; nothing rendered Quick Access's tabs again, so Decky's tab was still out of the array when the tour opened it.
  // A change of the native tab's visibility (the tour's reveal included) renders the tabs now, which puts it back.
  let unsubscribeHidden = () => {};
  try { unsubscribeHidden = subscribeNativeDeckyHidden(() => { try { refresh(); } catch { /* The next render reconciles. */ } }); } catch { /* No listener. */ }
  return {
    refresh, refreshInventory: layout.refreshInventory,
    stop() {
      try { unsubscribeHidden(); } catch { /* Gone. */ }
      deckyHost.stop();
      layout.stop();
      visibility.stop();
      if ((window as any)[STANDALONE_HOST] === deckyHost.capability) delete (window as any)[STANDALONE_HOST];
      for (const reference of arrays) { const tabs = reference.deref(); if (tabs) clean(tabs); }
      arrays.clear();
      if (hook.render === wrapper) delete (hook as Partial<Hook>).render;
    }
  };
}

// 3.5.8 (Decky Loader 4.0.0, Eternal-Gauntlet 4.0.0+eternal.7): the tabs hook keeps its tabs in a private state and renders
// them through a React wrapper bound once at start, so there is no `tabs` array to read and no `render(tabs, visible)` to
// wrap; installStandaloneQam refuses such a hook. Core's tabs (Core's, then the extras: Jarvis, Home) then go in through
// the hook's public add/removeById, which Decky 3 and 4 both offer, in Core's order after Steam's and Decky's own. What the
// render wrapper adds on Decky 3 (Core's tab first on the rail, the layout's plugin shortcuts, Decky's own tab hidden) is
// not available here; Decky's tab stays, so the plugins are never out of reach. Never throws: a hook that refuses an add
// leaves Quick Access as Decky drew it.
type ModernHook = { add(tab: { id: number; title: ReactNode; content: ReactNode; icon: ReactNode }): unknown; removeById(id: number): unknown };
export function installDecky4Qam(hook: any, options: PlayhubQamOptions, isVisible: () => boolean) {
  if (!hook || Array.isArray(hook.tabs) || typeof hook.add !== "function" || typeof hook.removeById !== "function") return null;
  const modern = hook as ModernHook;
  const entries = [{ id: TAB_ID, core: true, title: options.title ?? "Core", content: options.content, icon: options.icon },
    ...(options.extraTabs ?? []).filter(extra => Number.isSafeInteger(extra.id) && extra.id !== TAB_ID)
      .map(extra => ({ id: extra.id, core: false, title: extra.title ?? extra.name, content: extra.content, icon: extra.icon }))];
  let shown: number[] = [];
  let stopped = false;
  const removeAll = () => {
    for (const id of shown.splice(0)) { try { modern.removeById(id); } catch { /* Already gone. */ } }
  };
  const refresh = () => {
    if (stopped) return;
    const wanted = entries.filter(entry => !entry.core || isVisible()).map(entry => entry.id);
    if (wanted.length === shown.length && wanted.every((id, index) => shown[index] === id)) return;
    // Re-added in Core's order (add appends), so a shown-again Core tab is back before Jarvis's and Home's.
    removeAll();
    for (const entry of entries) {
      if (!wanted.includes(entry.id)) continue;
      try { modern.add({ id: entry.id, title: entry.title, content: entry.content, icon: entry.icon }); shown.push(entry.id); }
      catch { /* This tab stays out; the others still go in. */ }
    }
    try { (window as any)[Symbol.for("core.qam.rail")] = { keys: shown.map(String), at: Date.now(), decky4: true }; } catch { /* Tour only. */ }
  };
  refresh();
  if (!shown.includes(TAB_ID) && isVisible()) { removeAll(); return null; }
  return {
    refresh, refreshInventory: () => {},
    stop() { stopped = true; removeAll(); },
  };
}

export function initPlayhubQam(options: PlayhubQamOptions): () => void {
  const host = window as any;
  host[INSTANCE]?.();
  let visible = readVisible();
  let stopped = false;
  let generation = 0;
  let bridge: Bridge | undefined;
  let unregister: (() => void) | undefined;
  let unregisterExtras: Array<() => void> = [];
  let unsubscribe: (() => void) | undefined;
  let standalone: { refresh(): void; refreshInventory(): void; stop(): void } | null = null;
  let boundHook: Hook | undefined;
  const sync = () => {
    if (!bridge) return;
    visible = bridge.getVisible("Playhub");
    try { cacheVisible(visible); } catch { /* Shortcuts remains authoritative. */ }
    publish({ visible, available: true, pending: false });
  };
  const reconcile = () => {
    if (stopped) return;
    const inventory = host.DeckyPluginLoader?.deckyState?.publicState?.();
    const isShortcuts = (plugin: any) => String(typeof plugin === "string" ? plugin : plugin?.name).toLowerCase() === "shortcuts";
    const shortcutsDisabled = (inventory?.disabledPlugins ?? []).some(isShortcuts);
    // Installed entries survive disabling. Explicit disabled state also invalidates a stale bridge.
    const shortcutsActive = !shortcutsDisabled && [...(inventory?.plugins ?? []), ...(inventory?.installedPlugins ?? [])].some(isShortcuts);
    const candidate: Bridge | undefined = !shortcutsDisabled && host[BRIDGE]?.protocol === 1 ? host[BRIDGE] : undefined;
    if (candidate !== bridge) {
      generation++;
      unregister?.(); unsubscribe?.(); unregister = unsubscribe = undefined;
      for (const release of unregisterExtras.splice(0)) { try { release(); } catch { /* Already gone. */ } }
      standalone?.stop(); standalone = null; boundHook = undefined;
      bridge = candidate;
      if (bridge) {
        const current = generation;
        const activeBridge = bridge;
        publish({ visible, available: false, pending: true });
        void bridge.register({ ...options, name: "Playhub", defaultVisible: visible }).then((release) => {
          if (stopped || generation !== current) { release(); return; }
          unregister = release;
          unsubscribe = activeBridge.subscribe(sync);
          sync();
          // Extra tabs through the same bridge, each under its own name.
          for (const extra of options.extraTabs ?? []) {
            void activeBridge.register({ content: extra.content, icon: extra.icon, title: extra.title ?? extra.name, name: extra.name, defaultVisible: true })
              .then(releaseExtra => { if (stopped || generation !== current) releaseExtra(); else unregisterExtras.push(releaseExtra); }).catch(() => { /* Core's tab still works. */ });
          }
        }).catch(() => { if (!stopped && generation === current) publish({ visible, available: false, pending: false }); });
      }
    }
    if (bridge) return;
    const hook: Hook | undefined = host.__TABS_HOOK_INSTANCE;
    if (boundHook !== hook || shortcutsActive) { standalone?.stop(); standalone = null; boundHook = hook; }
    if (!shortcutsActive && hook && !standalone) standalone = installStandaloneQam(hook, options, () => visible) ?? installDecky4Qam(hook, options, () => visible);
    standalone?.refreshInventory();
    publish({ visible, available: !!standalone, pending: false });
  };
  changeVisibility = async (next) => {
    if (stopped || !state.available || state.pending) return;
    publish({ ...state, pending: true });
    try {
      if (bridge) { await bridge.setVisible("Playhub", next); sync(); }
      else { cacheVisible(next); visible = next; standalone?.refresh(); }
    } finally { if (!stopped) publish({ ...state, visible, pending: false }); }
  };
  const onStorage = (event: StorageEvent) => {
    if (!bridge && (event.key === STORAGE || event.key === LEGACY_STORAGE || event.key === null)) { visible = readVisible(); standalone?.refresh(); reconcile(); }
  };
  const stop = () => {
    if (stopped) return;
    stopped = true; generation++;
    clearInterval(timer);
    window.removeEventListener(EVENT, reconcile);
    window.removeEventListener("storage", onStorage);
    unsubscribe?.(); unregister?.(); standalone?.stop();
    for (const release of unregisterExtras.splice(0)) { try { release(); } catch { /* Already gone. */ } }
    if (host[INSTANCE] === stop) { delete host[INSTANCE]; changeVisibility = undefined; }
  };
  host[INSTANCE] = stop;
  window.addEventListener(EVENT, reconcile);
  window.addEventListener("storage", onStorage);
  const timer = setInterval(reconcile, 1000);
  reconcile();
  return stop;
}



