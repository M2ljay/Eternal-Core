// Eternal Core 3.3.13: back from Steam's controller configurator, the controller drives Big Picture again.
//
// TV (3.3.12, the Michael Jackson: The Experience ROM page): the play bar's controller icon opens Steam's configurator
// (route /app/<id>/controllerconfigurator/...); after editing and backing out, no element had the gamepad focus, and only
// moving the mouse brought the cursor back. Moving the mouse makes Steam set its navigation source again, which Core's
// controller-prompt pin (coreInputPrompts.ts) turns back into the controller: the focus itself was intact, but Steam
// had not handed the controller back to Big Picture. Steam pairs the configurator with SteamClient.Input
// .ForceConfiguratorFocus(true) and its deactivation can lose the matching false (steamConfiguratorReturn.ts covers that
// only after a game exits); with no game running nothing released it.
//
// So, when the route leaves the configurator and no game runs (a running game's configurator is the overlay's, handled
// by Steam and steamConfiguratorReturn.ts), Core: releases the configurator focus (ForceConfiguratorFocus(false), Steam's
// own deactivation call), focuses Big Picture's window, and sets the navigation source to the last controller (the same
// value Core's prompt pin uses), then notes it (coreNotes.ts: "[Core] back from the controller configurator: ..."). It
// runs once per return; the route is read every 400 ms, and nothing is done while it does not change.

export const CONFIGURATOR_ROUTE = /\/controller-?configurator(\/|$)/i;

// Whether leaving `previous` for `next` is a return from Steam's configurator Core should finish.
export function configuratorReturned(previous: string, next: string, gameRunning: boolean): boolean {
  return !gameRunning && CONFIGURATOR_ROUTE.test(String(previous ?? "")) && !CONFIGURATOR_ROUTE.test(String(next ?? ""));
}

type Host = any;
function read<T>(run: () => T): T | undefined { try { return run(); } catch { return undefined; } }

export function mainPath(host: Host): string {
  const main = read(() => host?.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance);
  return String(read(() => main?.m_history?.location?.pathname) ?? read(() => main?.BrowserWindow?.location?.pathname) ?? "");
}

// The steps of a return, each guarded; answers which ones ran (for the note and the tests).
export function finishConfiguratorReturn(host: Host): string[] {
  const done: string[] = [];
  const input = read(() => host?.SteamClient?.Input);
  if (typeof input?.ForceConfiguratorFocus === "function") { try { input.ForceConfiguratorFocus(false); done.push("configurator focus released"); } catch { /* Steam's own. */ } }
  const main = read(() => host?.SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance);
  const view = read(() => main?.BrowserWindow ?? main?.m_BrowserWindow);
  if (typeof view?.focus === "function") { try { view.focus(); done.push("Big Picture focused"); } catch { /* Not focusable. */ } }
  const controller = read(() => host?.GamepadNavTree?.m_context?.m_controller ?? host?.FocusNavController);
  const source = read(() => controller?.m_navigationSource);
  const value = read(() => source?.m_currentValue);
  if (value && typeof source?.Set === "function" && Number.isInteger(value.nActiveGamepadIndex) && value.nActiveGamepadIndex < 0
      && Number.isInteger(value.nLastActiveGamepadIndex) && value.nLastActiveGamepadIndex >= 0) {
    // A keyboard or mouse source: Core's prompt pin (when installed) turns it into the last controller's.
    try { source.Set({ ...value }); done.push("navigation source set again"); } catch { /* Next input does it. */ }
  }
  return done;
}

export function installConfiguratorReturn(host: Host, note: (line: string) => void, every = 400): () => void {
  let previous = mainPath(host);
  const timer = host.setInterval(() => {
    const next = mainPath(host);
    if (next === previous) return;
    const running = Number(read(() => host?.SteamUIStore?.MainRunningAppID) ?? 0) > 0;
    const returned = configuratorReturned(previous, next, running);
    previous = next;
    if (!returned) return;
    // After Steam's own route change has settled.
    host.setTimeout(() => {
      const done = finishConfiguratorReturn(host);
      try { note(`[Core] back from the controller configurator: ${done.length ? done.join(", ") : "nothing to do"}`); } catch { /* Diagnostics only. */ }
    }, 250);
  }, every);
  return () => host.clearInterval(timer);
}
