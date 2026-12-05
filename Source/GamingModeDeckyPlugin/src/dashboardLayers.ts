// Eternal Core 3.4.6 (queue 21 and 8): the Core Dashboard steps aside for Steam's own layers. The Dashboard is a fixed
// layer at z-index DASHBOARD_Z (6500) so it covers Steam's page, its header and its own scrollers; Steam's modals
// (.ModalPosition: a plugin install's confirmation, Steam's confirm dialogs), Big Picture's context menus (the power
// menu, a game's menu) and their dialogs are drawn in the same window under that, so they opened behind it: the power
// menu "could not be opened" over Updates and Decky's install confirmation sat behind the page. While any of those is
// on screen the Dashboard drops to DASHBOARD_YIELD_Z (its own stacking context at 0, under every positioned Steam
// layer) and comes back as soon as the last one closes. The Steam menu and Quick Access are popup windows of their own
// (CORE-UI.md, 3.3.12): Steam draws them above the main window whatever the z-index, so they need nothing here.
//
// Pure apart from watchSteamLayers (a MutationObserver on the document the Dashboard is drawn in):
// tests/core346ui.test.mjs.

export const DASHBOARD_Z = 6500;
export const DASHBOARD_YIELD_Z = 0;
export const DASHBOARD_YIELD_ATTRIBUTE = "data-ph-yield";

// Steam's unhashed layer classes, Core's power-menu mark (powerMenuPatch.ts, coreUiStyles.ts CORE_POWER_MENU_ATTRIBUTE)
// and the readable spelling of Big Picture's context menu class (older clients and the developer build). The hashed
// context-menu classes come from Core's class maps (contextmenu.contextMenuContents / contextMenu) when Core UI found them.
export const STEAM_LAYER_SELECTORS = [
  ".ModalPosition",
  ".GenericConfirmDialog",
  ".ModalPosition_Content",
  "[data-core-power-menu]",
  "[class*=\"contextMenuContents\"]",
  "[class*=\"ContextMenuPopup\"]",
];

const CLASS_NAME = /^-?[_a-zA-Z][_a-zA-Z0-9-]*$/;
// One selector per alternative of a class-map value ("a b|c d": each "|" part is one copy of the module, its space
// separated names one element's classes).
export function classMapSelectors(value: unknown): string[] {
  if (typeof value !== "string" || !value.trim()) return [];
  return value.split("|").map(part => part.trim().split(/\s+/).filter(Boolean)).filter(names => names.length && names.every(name => CLASS_NAME.test(name)))
    .map(names => "." + names.join("."));
}

// The selector list for every Steam layer the Dashboard yields to, with Core's resolved context-menu classes added.
export function steamLayerSelector(maps?: Record<string, Record<string, string> | undefined> | null): string {
  const menu = maps?.contextmenu ?? {};
  const fromMaps = [...classMapSelectors(menu.contextMenuContents), ...classMapSelectors(menu.contextMenu)];
  return Array.from(new Set([...STEAM_LAYER_SELECTORS, ...fromMaps])).join(",");
}

// Whether one of those layers is on screen in `doc`: an element with a box, outside the Dashboard itself (`root`).
export function steamLayerOpen(doc: any, selector: string, root?: any): boolean {
  let found: any[] = [];
  try { found = Array.from(doc?.querySelectorAll?.(selector) ?? []).slice(0, 40); } catch { return false; }
  return found.some(element => {
    try {
      if (root && (element === root || root.contains?.(element))) return false;
      const rect = element.getBoundingClientRect?.();
      return !rect || (rect.width > 0 && rect.height > 0);
    } catch { return false; }
  });
}

// The z-index the Dashboard takes now.
export const dashboardZ = (yielding: boolean): number => (yielding ? DASHBOARD_YIELD_Z : DASHBOARD_Z);

// The stylesheet part (DashboardPage.tsx STYLE): the attribute set by the watcher, and, without script, a confirm
// dialog or a power menu present in the document (both exist only while shown).
export function dashboardYieldCss(): string {
  return `.ph-dashboard[${DASHBOARD_YIELD_ATTRIBUTE}]{z-index:${DASHBOARD_YIELD_Z} !important}` +
    `:root:has(.GenericConfirmDialog,[data-core-power-menu]) .ph-dashboard{z-index:${DASHBOARD_YIELD_Z} !important}`;
}

type Frame = { request: (run: () => void) => any; cancel: (handle: any) => void };
// Watches `doc` for Steam's layers and sets DASHBOARD_YIELD_ATTRIBUTE on `root` while one is open. `selector` is read on
// every check (Core's class maps may arrive after the Dashboard opened). Answers the undo.
export function watchSteamLayers(doc: any, root: any, selector: () => string, onChange?: (yielding: boolean) => void, frame?: Frame): () => void {
  const view = doc?.defaultView;
  const timing: Frame = frame ?? {
    request: run => (typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(run) : setTimeout(run, 16)),
    cancel: handle => { try { if (typeof view?.cancelAnimationFrame === "function") view.cancelAnimationFrame(handle); else clearTimeout(handle); } catch { /* Gone. */ } },
  };
  let yielding = false, pending: any = null, disposed = false;
  const check = () => {
    pending = null;
    if (disposed) return;
    const now = steamLayerOpen(doc, selector(), root);
    if (now === yielding) return;
    yielding = now;
    try { if (now) root?.setAttribute?.(DASHBOARD_YIELD_ATTRIBUTE, ""); else root?.removeAttribute?.(DASHBOARD_YIELD_ATTRIBUTE); } catch { /* Detached. */ }
    try { onChange?.(now); } catch { /* Logging only. */ }
  };
  const schedule = () => { if (pending === null && !disposed) pending = timing.request(check); };
  let observer: any;
  try {
    const Observer = view?.MutationObserver ?? (globalThis as any).MutationObserver;
    if (typeof Observer === "function" && doc?.body) {
      observer = new Observer((records: any[]) => {
        // The Dashboard's own redraws (polls, clocks) never matter: only nodes added or removed outside it.
        if (records.some(record => !(root && root.contains?.(record.target)) && ((record.addedNodes?.length ?? 0) + (record.removedNodes?.length ?? 0)) > 0)) schedule();
      });
      observer.observe(doc.body, { childList: true, subtree: true });
    }
  } catch { observer = undefined; }
  // A layer can also appear by a class or style change (a menu shown again): a slow safety check covers it.
  const timer = setInterval(schedule, 700);
  check();
  return () => {
    disposed = true;
    try { observer?.disconnect?.(); } catch { /* Gone. */ }
    clearInterval(timer);
    if (pending !== null) timing.cancel(pending);
    try { root?.removeAttribute?.(DASHBOARD_YIELD_ATTRIBUTE); } catch { /* Gone. */ }
  };
}
