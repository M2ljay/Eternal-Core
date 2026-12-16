// Eternal Core, in-game (TV test on 3.4.18, 6 December, Persona 3 Reload, a Steam game): the Steam menu and Quick Access
// the user sees over a game are the game overlay's own windows ("SP Overlay: ...", with MainMenu_uid<n> and
// QuickAccess_uid<n>), not Big Picture's. Core's main-window handoff (controlledQamFocus.ts) never runs there (the agent
// log of that test holds no "Controlled QAM focus" line), so the two faults had to be fixed in the overlay's windows.
//
// Settings. Steam's menu item pushes "/settings" onto the router of the window the menu is drawn in (Steam's ui.js:
// the main menu's route action is `history.push(route)` then focus to the page), so in a game the overlay window routes
// to Settings. That route asks for the overlay's Opaque state (ComputeOverallMinimumRequestedComposition: Settings,
// Library, Chat, Properties are Opaque), which on Windows has no compositor to hold Steam's page over a full-screen game
// (upstream's own note in OverlayBridge.tsx), and when the overlay is deactivated Steam's OnOverlayActivated sends every
// route that is not an overlay route (/apprunning, the keyboard, a game's AppOverlay pages, the OSK, the configurator's
// mouse page, colour settings) back to /apprunning: the page flashes, then the overlay is the game again. Core now hands
// the request to Big Picture on purpose: the overlay steps back to the running game and closes its menu, and Big
// Picture's own Settings (Core's pages merged in, coreSettingsMerge.tsx) comes to the front over the game, the way Task
// manager does. The way back is Steam's: Resume in the Steam menu, or the Guide button.
//
// Quick Access. Steam's panel puts the focus on its tab column whenever it mounts or its tab changes (ui.js: the
// content is reached by A or right from there), and in a game's overlay the panel's window is fresh, so every open
// started on the tabs: one A press to enter, and up/down walked the tabs instead of moving through the panel. Steam has
// its own request for the other way (MenuStore.SetQuickAccessContentFocusRequested, used by its voice-chat link: the
// panel focuses its content's first item and clears the request); Core makes that request whenever an overlay's Quick
// Access opens, and clears it after Steam's own 1 s.
//
// Every key event writes a "Core in-game:" line to the agent log, so the next TV test shows the path taken.
// No imports: tests load it on its own.

export const IN_GAME_LOG = "Core in-game";
export const APP_RUNNING_PATH = "/apprunning";
export const QUICK_ACCESS_SIDE = 2;
// Steam's own expiry for the content-focus request (its voice-chat link clears it after 1 s).
export const QAM_CONTENT_FOCUS_MS = 1000;
// When Core reads where the focus went after an open (after Steam's deferred focus has run).
export const QAM_FOCUS_CHECK_MS = 450;
// One Settings choice is one hand-off: a second push inside this window (Steam's paged dialog replacing /settings with
// its first page) is the same choice.
export const HANDOFF_GUARD_MS = 1500;

const read = <T>(run: () => T): T | undefined => { try { return run(); } catch { return undefined; } };

// A Settings route in a Steam window ("/settings", "/settings/<page>", with or without the "/routes" prefix).
export function isSettingsPath(path: unknown): boolean {
  if (typeof path !== "string" || !path) return false;
  const clean = path.replace(/^\/routes(?=\/)/, "").replace(/\/+$/, "").toLowerCase();
  return clean === "/settings" || clean.startsWith("/settings/");
}

// The route Big Picture opens for a Settings path from the overlay: the same page, without the "/routes" prefix.
export function bigPictureSettingsPath(path: unknown): string {
  if (!isSettingsPath(path)) return "/settings";
  return String(path).replace(/^\/routes(?=\/)/, "").replace(/\/+$/, "");
}

// Steam's game overlay windows (the gamepad overlay of each running game), never Big Picture's own window.
export function overlayWindows(store: any): any[] {
  const list = read(() => store?.OverlayWindows);
  if (!Array.isArray(list)) return [];
  return list.filter(win => read(() => win?.IsGamepadUIOverlayWindow?.()) === true).slice(0, 8);
}

// A history listener's location (history v4 hands the location, v5 an update holding it).
export function listenedPath(update: any, history?: any): string | undefined {
  const location = update && typeof update === "object" && update.location && typeof update.location === "object" ? update.location : update;
  const path = read(() => location?.pathname) ?? read(() => history?.location?.pathname);
  return typeof path === "string" ? path : undefined;
}

// Watches one overlay window's router: a Settings route calls `onSettings`. Answers the undo, or undefined when the window
// has no router Core can listen to.
export function watchOverlaySettings(instance: any, onSettings: (path: string, instance: any) => void): (() => void) | undefined {
  const history = read(() => instance?.m_history);
  if (!history || typeof history.listen !== "function") return undefined;
  let stop: unknown;
  try {
    stop = history.listen((update: any) => {
      const path = listenedPath(update, history);
      if (isSettingsPath(path)) { try { onSettings(path as string, instance); } catch { /* Steam's own route stands. */ } }
    });
  } catch { return undefined; }
  return typeof stop === "function" ? () => { try { (stop as () => void)(); } catch { /* Window gone. */ } } : undefined;
}

// The overlay steps back to the running game and closes its menus. Answers how it stepped back.
export function leaveOverlaySettings(instance: any): "running-app" | "replace" | "none" {
  try { instance?.MenuStore?.CloseSideMenus?.(); } catch { /* Already closed. */ }
  try { if (typeof instance?.NavigateToRunningApp === "function") { instance.NavigateToRunningApp(true); return "running-app"; } } catch { /* The router below. */ }
  try { if (typeof instance?.m_history?.replace === "function") { instance.m_history.replace(APP_RUNNING_PATH); return "replace"; } } catch { /* Steam's own route stands. */ }
  return "none";
}

export type HandoffDeps = {
  running(): number;
  now(): number;
  defer(run: () => void, ms: number): void;
  log(line: string): void;
  // Big Picture's Settings at `path`, brought to the front over the game. Answers whether Big Picture is confirmed in front.
  bringForward(path: string): Promise<boolean> | boolean;
  // 3.5.8 (Tour safety): why a hand-off is held (the UI Tour's own navigation), or undefined. A held hand-off only steps
  // the overlay back to the game: Big Picture is never brought over the game.
  held?(): string | undefined;
};

// The deliberate hand-off for a Settings route in a game's overlay. Answers whether this call took it.
export function createSettingsHandoff(deps: HandoffDeps) {
  let busyUntil = -Infinity;
  return (path: string, instance: any): boolean => {
    const app = Number(read(() => deps.running()) ?? 0);
    if (!(app > 0)) return false;
    const now = Number(read(() => deps.now()) ?? 0);
    if (now < busyUntil) return false;
    busyUntil = now + HANDOFF_GUARD_MS;
    const held = read(() => deps.held?.());
    if (held) {
      try { deps.log(`${IN_GAME_LOG}: Settings route in the game overlay (${path}, app ${app}) held: ${held}; the overlay steps back to the game, Big Picture stays behind it`); } catch { /* Diagnostics only. */ }
      deps.defer(() => { leaveOverlaySettings(instance); }, 0);
      return true;
    }
    const target = bigPictureSettingsPath(path);
    try { deps.log(`${IN_GAME_LOG}: Settings chosen in the game overlay (${path}, app ${app}); handing off to Big Picture`); } catch { /* Diagnostics only. */ }
    // Never navigate inside Steam's own history notification.
    deps.defer(() => {
      const left = leaveOverlaySettings(instance);
      Promise.resolve().then(() => deps.bringForward(target)).then(
        front => { try { deps.log(`${IN_GAME_LOG}: hand-off taken: overlay back to the game (${left}), Big Picture's ${target} ${front ? "in front" : "opened, front not confirmed"}`); } catch { /* Diagnostics only. */ } },
        () => { try { deps.log(`${IN_GAME_LOG}: hand-off failed after the overlay stepped back (${left})`); } catch { /* Diagnostics only. */ } });
    }, 0);
    return true;
  };
}

const QAM_WRAPPED = Symbol.for("core.inGame.qamContentFocus");

export type QamFocusDeps = {
  schedule(run: () => void, ms: number): void;
  log(line: string): void;
  // Where the focus is in the overlay's Quick Access a moment after the open ("panel", "tabs", or undefined: unknown).
  where?(): "panel" | "tabs" | undefined;
  // 3.4.28 (BA6/BC3): called once Steam has opened the panel, so the focus can be put into it at once.
  opened?(): void;
};

// Every open of this overlay window's Quick Access asks Steam to focus the panel's content (Steam's own request, cleared
// after QAM_CONTENT_FOCUS_MS). Answers the undo, or undefined when the menu store lacks the request or is already watched.
export function requestQamContentFocusOnOpen(menu: any, deps: QamFocusDeps): (() => void) | undefined {
  if (!menu || typeof menu.OpenSideMenu !== "function" || typeof menu.SetQuickAccessContentFocusRequested !== "function") return undefined;
  if (read(() => menu[QAM_WRAPPED])) return undefined;
  const original = menu.OpenSideMenu;
  const own = Object.getOwnPropertyDescriptor(menu, "OpenSideMenu");
  if (own && !("value" in own)) return undefined;
  const wrapper = function (this: any, ...args: any[]) {
    let asked = false;
    if (this === menu && Number(args[0]) === QUICK_ACCESS_SIDE && read(() => menu.GetOpenSideMenu?.()) !== QUICK_ACCESS_SIDE) {
      try { menu.SetQuickAccessContentFocusRequested(true); asked = true; } catch { asked = false; }
    }
    const result = original.apply(this, args);
    if (asked) {
      const opened = read(() => menu.GetOpenSideMenu?.()) === QUICK_ACCESS_SIDE;
      try { deps.log(`${IN_GAME_LOG}: Quick Access opened in the game overlay; focus asked into the panel${opened ? "" : " (Steam kept it closed)"}`); } catch { /* Diagnostics only. */ }
      deps.schedule(() => { try { if (read(() => menu.BQuickAccessContentFocusRequested?.()) === true) menu.SetQuickAccessContentFocusRequested(false); } catch { /* Steam clears it on use. */ } }, QAM_CONTENT_FOCUS_MS);
      if (opened && deps.opened) { try { deps.opened(); } catch { /* The open watch tries again. */ } }
      if (opened && deps.where) deps.schedule(() => {
        const where = read(() => deps.where!());
        try { deps.log(`${IN_GAME_LOG}: Quick Access focus ${where === "panel" ? "entered the panel" : where === "tabs" ? "stayed on the tabs" : "not readable"}`); } catch { /* Diagnostics only. */ }
      }, QAM_FOCUS_CHECK_MS);
    }
    return result;
  };
  try {
    Object.defineProperty(menu, "OpenSideMenu", { configurable: true, writable: true, enumerable: own?.enumerable ?? false, value: wrapper });
    Object.defineProperty(menu, QAM_WRAPPED, { configurable: true, value: true });
  } catch { return undefined; }
  return () => {
    try {
      if (Object.getOwnPropertyDescriptor(menu, "OpenSideMenu")?.value === wrapper) {
        if (own) Object.defineProperty(menu, "OpenSideMenu", own); else delete menu.OpenSideMenu;
      }
      delete menu[QAM_WRAPPED];
    } catch { /* Window gone. */ }
  };
}

// Where the focus is in a Quick Access document: on a tab of its tab column (Steam ids them quickaccess_tab_<id>), in
// the panel, or unknown.
export const QAM_TAB_SELECTOR = '[id^="quickaccess_tab_"]';
export function qamFocusWhere(doc: any): "panel" | "tabs" | undefined {
  const active = read(() => doc?.activeElement);
  if (!active || active === read(() => doc.body) || active === read(() => doc.documentElement)) return undefined;
  if (read(() => active.closest?.(QAM_TAB_SELECTOR))) return "tabs";
  return read(() => active.closest?.("#QuickAccess-Menu")) ? "panel" : undefined;
}
// The overlay's Quick Access document: a QuickAccess_* window that holds the focus (Big Picture's own is not focused while
// the overlay is).
export function focusedQuickAccessDocument(docs: any[]): any {
  for (const doc of docs.slice(0, 48)) {
    if (/^QuickAccess(?:_|$)/.test(String(read(() => doc?.title) ?? "")) && read(() => doc.hasFocus?.()) === true) return doc;
  }
  return undefined;
}

export type InGameDeps = {
  store(): any;
  every(run: () => void, ms: number): unknown;
  stop(handle: unknown): void;
  onSettings(path: string, instance: any): void;
  qam: QamFocusDeps;
};
export const IN_GAME_SCAN_MS = 1000;
// Each game overlay window, once: its Settings route handed off, its Quick Access opened on the panel. Answers the undo.
export function installInGame(deps: InGameDeps): () => void {
  const undo = new Map<any, Array<() => void>>();
  const scan = () => {
    const live = overlayWindows(read(() => deps.store()));
    for (const [win, stops] of undo) if (!live.includes(win)) { for (const stop of stops) { try { stop(); } catch { /* Gone. */ } } undo.delete(win); }
    for (const win of live) {
      if (undo.has(win)) continue;
      const stops: Array<() => void> = [];
      const settings = watchOverlaySettings(win, deps.onSettings); if (settings) stops.push(settings);
      const qam = requestQamContentFocusOnOpen(read(() => win.MenuStore), deps.qam); if (qam) stops.push(qam);
      undo.set(win, stops);
    }
  };
  scan();
  const timer = deps.every(scan, IN_GAME_SCAN_MS);
  return () => { deps.stop(timer); for (const stops of undo.values()) for (const stop of stops) { try { stop(); } catch { /* Gone. */ } } undo.clear(); };
}
