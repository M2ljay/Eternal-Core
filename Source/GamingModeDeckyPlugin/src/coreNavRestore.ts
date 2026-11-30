// Eternal Core 3.3.15 (game pages review, item 6): the trackpads as a mouse no longer cost the gamepad its highlight.
//
// What happened (user report): after moving the pointer with the Steam Controller's trackpads (coreMenuInput.ts, the
// agent's SendInput), the D-pad no longer moved the highlight. Two things go wrong together. Steam leaves its pointer
// mode only through ChangeNavigationSource, and only on a real change of source; Core's controller-prompt pin
// (coreInputPrompts.ts) keeps the stored source a controller's while the mouse moves, so the first D-pad press found no
// change and Steam's way back never ran. And a pad click (a left click) lands wherever the pointer is: on empty page it
// takes the DOM focus off the focused element, so there is nothing for the D-pad to move from.
//
// So, on the first navigation press after pointer use (coreMenuInput.ts decides when, pointerModeStep), Core:
// 1. focuses Big Picture's window when its document has lost the focus (a click elsewhere, the desktop);
// 2. hands navigation back to the controller as Steam's own source change (resyncControllerSource);
// 3. focuses the focusable element under the pointer, else the element that had the gamepad focus when the pointer
//    took over (restoreTarget); Steam's nav tree follows the DOM focus, as it does for a mouse click.
// Each step is guarded; one note per restore says which ran ("[Core] gamepad navigation back after the trackpads: ...").

import { restoreTarget } from "./coreMenuInput";
import { resyncControllerSource } from "./coreInputPrompts";

export const NAV_FOCUSABLE = ".Focusable, [tabindex]:not([tabindex='-1']), button, a[href]";

type Host = any;
function read<T>(run: () => T): T | undefined { try { return run(); } catch { return undefined; } }

function mainWindow(host: Host): any {
  const main = read(() => host?.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance);
  return read(() => main?.BrowserWindow ?? main?.m_BrowserWindow);
}

// A focus target Core may use: still in Big Picture's page, not the page itself, and drawn.
export function usableTarget(element: any, doc: any): boolean {
  if (!element || !doc || element === doc.body || element === doc.documentElement) return false;
  if (element.isConnected === false) return false;
  try { if (doc.contains && !doc.contains(element)) return false; } catch { return false; }
  try { const rect = element.getBoundingClientRect?.(); if (rect && !(rect.width > 0 && rect.height > 0)) return false; } catch { /* Unknown size: allowed. */ }
  return true;
}

export function installNavRestore(host: Host, note: (line: string) => void = () => {}) {
  let x: number | undefined, y: number | undefined, last: any;
  let watched: any;
  const onMove = (event: any) => { x = Number(event?.clientX); y = Number(event?.clientY); };
  // The pointer's position in Big Picture's page, from its own mouse events (the agent moves the Windows pointer).
  const watch = () => {
    const view = mainWindow(host);
    const doc = read(() => view?.document);
    if (!doc || doc === watched) return doc;
    try { watched?.removeEventListener?.("mousemove", onMove, true); } catch { /* Gone with its window. */ }
    try { doc.addEventListener("mousemove", onMove, true); watched = doc; } catch { /* No position: the last focus is used. */ }
    return doc;
  };
  watch();
  return {
    pointerStarted() {
      const doc = watch();
      last = read(() => doc?.querySelector?.(".gpfocus")) ?? read(() => doc?.activeElement);
    },
    restoreNavigation() {
      const steps: string[] = [];
      const view = mainWindow(host);
      const doc = watch();
      if (doc && read(() => doc.hasFocus?.()) === false && typeof view?.focus === "function") { try { view.focus(); steps.push("Big Picture focused"); } catch { /* Not focusable. */ } }
      steps.push(...(read(() => resyncControllerSource(host)) ?? []));
      const hit = doc && Number.isFinite(x) && Number.isFinite(y) ? read(() => doc.elementFromPoint?.(x, y)) : undefined;
      const under = read(() => hit?.closest?.(NAV_FOCUSABLE));
      const choice = restoreTarget({ usable: usableTarget(under, doc) }, { usable: usableTarget(last, doc) });
      const target = choice === "under" ? under : choice === "last" ? last : undefined;
      if (target) { try { target.focus({ preventScroll: true }); steps.push(choice === "under" ? "focus under the pointer" : "focus where it was"); } catch { /* Steam keeps its own. */ } }
      last = undefined;
      try { note(`[Core] gamepad navigation back after the trackpads: ${steps.length ? steps.join(", ") : "nothing to do"}`); } catch { /* Diagnostics only. */ }
      return steps;
    },
    stop() { try { watched?.removeEventListener?.("mousemove", onMove, true); } catch { /* Gone. */ } },
  };
}
