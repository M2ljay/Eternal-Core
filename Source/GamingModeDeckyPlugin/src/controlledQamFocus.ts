export function steamAppId(value: unknown): number {
  const id = Number(value);
  return Number.isInteger(id) && id >= -2147483648 && id <= 4294967295 ? id >>> 0 : 0;
}

export interface QamFocusDependencies {
  runningApp(): number;
  nativeOverlayAvailable(appId: number): Promise<boolean>;
  mainMenu(): { GetOpenSideMenu(): number; OpenQuickAccessMenu(tab?: number): void; OpenSideMenu?(side: number): void } | undefined;
  acquire(requestId: string, appId: number): Promise<{ ok: boolean }>;
  close(requestId: string): Promise<unknown>;
  release(requestId: string): Promise<unknown>;
  requestId(): string;
  warn(error: unknown): void;
  now?(): number;
  // Eternal Core 3.4.18 (QUEUE-3.4.15 V30/V31: Settings from the Steam menu over a game "flashes for a second, then
  // closes"): Big Picture's main-window route, and a timer. With both, a menu that closes is told apart from a menu the
  // user left for a page: Steam's menu items (Settings, Media, Downloads, Store, Core's own links) navigate Big Picture's
  // main window and close the side menu, and that close used to hand the foreground back to the game, so the page
  // flashed and the game covered it. A close that ends on another route keeps Steam in front (released, as a Library
  // navigation always was); a close on the same route restores the game, as before. Without them: the old behaviour.
  route?(): string | undefined;
  defer?(run: () => void, ms: number): void;
  trace?(stage: string): void;
}

// How long a close waits for the menu item's navigation before it restores the game. Steam closes the menu and
// navigates in the same press; the main menu's close animation is the longest gap between the two.
export const CLOSE_SETTLE_MS = 250;

// The pure decision at the end of a main-window handoff: restore the game only when the user stayed where the menu was
// opened (B, Resume, the Guide button again). A route that cannot be read restores, as before 3.4.18.
export function restoresGameAfterClose(openedRoute: string | undefined, closedRoute: string | undefined): boolean {
  if (typeof openedRoute !== "string" || !openedRoute || typeof closedRoute !== "string" || !closedRoute) return true;
  return openedRoute === closedRoute;
}

// Explicit main-window QAM handoff. The game's native overlay stays owned by Steam.
export function createControlledQamFocus(deps: QamFocusDependencies) {
  let pending: { id: string; app: number; side: number; acquired: boolean; route?: string; closing?: boolean } | undefined;
  let disposed = false;
  let openingMain = false;
  let closedAt = -Infinity, closedApp = 0;
  const systemKeys = new Map<string, number>();
  const now = deps.now ?? (() => Date.now());
  const report = (promise: Promise<unknown>) => { void promise.catch(deps.warn); };
  const trace = (stage: string) => { try { deps.trace?.(stage); } catch { /* Diagnostics only. */ } };
  const route = () => { try { const value = deps.route?.(); return typeof value === "string" && value ? value : undefined; } catch { return undefined; } };
  const invalidate = (restore: boolean) => {
    const request = pending;
    pending = undefined;
    if (request) report(restore ? deps.close(request.id) : deps.release(request.id));
  };
  return {
    opened(tab?: number, side = 2) {
      if (disposed || openingMain) return;
      // Opened again while a close waits for its navigation: the same handoff goes on.
      if (pending) { pending.side = side; pending.closing = false; return; }
      const app = deps.runningApp();
      if (!(app > 0) || !deps.mainMenu()) return;
      const request: { id: string; app: number; side: number; acquired: boolean; route?: string; closing?: boolean } = { id: deps.requestId(), app, side, acquired: false, route: route() };
      pending = request;
      void (async () => {
        try {
          // Unknown/failed native-overlay enumeration fails closed: it cannot
          // justify moving the user's foreground away from a working overlay.
          if (await deps.nativeOverlayAvailable(app)) {
            if (pending === request) pending = undefined;
            return;
          }
          if (disposed || pending !== request) return;
          if (deps.runningApp() !== app) { invalidate(false); return; }
          const main = deps.mainMenu();
          if (!main) { invalidate(false); return; }
          // Ask native policy before opening anything in Steam. COM-activated
          // UWP sessions outside the Steam process tree are not eligible.
          const acquired = await deps.acquire(request.id, app);
          if (disposed || pending !== request || deps.runningApp() !== app) {
            if (pending === request) pending = undefined;
            report(deps.release(request.id));
            return;
          }
          if (!acquired.ok) { pending = undefined; trace("acquire refused"); return; }
          request.acquired = true;
          trace(`acquired side=${request.side} route=${request.route ?? "unknown"}`);
          if (deps.mainMenu() !== main) { invalidate(true); return; }
          if (main.GetOpenSideMenu() !== request.side) {
            openingMain = true;
            try {
              if (request.side === 2) main.OpenQuickAccessMenu(tab);
              else if (typeof main.OpenSideMenu === "function") main.OpenSideMenu(1);
              else { invalidate(true); return; }
            } finally { openingMain = false; }
          }
          if (disposed || pending !== request || deps.runningApp() !== app || main.GetOpenSideMenu() !== request.side) {
            if (pending === request) invalidate(deps.runningApp() === app);
            else report(deps.release(request.id));
            return;
          }
        } catch (error) {
          if (pending === request) invalidate(request.acquired);
          deps.warn(error);
        }
      })();
    },
    systemKey(event: { eKey?: number; nControllerIndex?: number; ePressed?: boolean; bPressed?: boolean }) {
      if (disposed || event?.ePressed === false || event?.bPressed === false || (event?.eKey !== 0 && event?.eKey !== 1)) return;
      const time = now(), key = `${event.nControllerIndex ?? -1}:${event.eKey}`;
      if (time - (systemKeys.get(key) ?? -Infinity) < 220) return;
      systemKeys.set(key, time);
      if (systemKeys.size > 64) { systemKeys.clear(); systemKeys.set(key,time); }
      // Steam may already have closed the menu for this same key event.
      if (deps.runningApp() === closedApp && time - closedAt < 220) return;
      this.opened(undefined, event.eKey === 1 ? 2 : 1);
    },
    closed() {
      if (openingMain) return;
      closedAt = now(); closedApp = deps.runningApp();
      const request = pending;
      if (!request) return;
      // Only an acquired handoff with a readable route and a timer waits; anything else ends now, as before.
      if (!request.acquired || !request.route || typeof deps.defer !== "function") { invalidate(true); return; }
      if (!restoresGameAfterClose(request.route, route())) { trace(`kept Steam: left ${request.route} for ${route()}`); invalidate(false); return; }
      request.closing = true;
      try {
        deps.defer(() => {
          if (disposed || pending !== request || !request.closing) return;
          const after = route();
          const restore = restoresGameAfterClose(request.route, after);
          trace(restore ? `restored the game (stayed on ${after ?? "unknown"})` : `kept Steam: left ${request.route} for ${after}`);
          invalidate(restore);
        }, CLOSE_SETTLE_MS);
      } catch { request.closing = false; invalidate(true); }
    },
    applicationSelected() { invalidate(false); },
    dispose() { disposed = true; invalidate(false); },
  };
}
