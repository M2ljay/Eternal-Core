// Eternal Core 3.3.17: "Walkthrough on YouTube" in Steam's in-game menu (docs/eternal/CORE-UI.md, "Walkthrough in the
// in-game menu"). The Steam menu row comes from coreMenuEntries.ts (walkthroughMenuEntry, only while a game runs). Its
// route is never a page: Steam's menu navigates in the window it is drawn in, Big Picture's or the game overlay's
// ("SP Overlay: ..."), and Decky's routes reach only Big Picture's router. So Core watches each Steam window's history
// (installed with Core UI's per-window pass, like the overlay's other marks): a navigation to the entry's route opens the
// YouTube search for the running game and steps back to where the menu was, so no empty page stays.
//
// No imports: tests load it on its own.

export const WALKTHROUGH_PATH = "/core/walkthrough";
const WATCHED = Symbol.for("core.walkthroughHistory");

// Steam's routes run under "/routes" in its windows (the snapshots: /routes/library/home); a bare route is accepted too.
export function isWalkthroughUrl(url: unknown): boolean {
  if (url === undefined || url === null) return false;
  let path = String(url);
  try { path = new URL(path, "https://steamloopback.host").pathname; } catch { return false; }
  path = path.replace(/\/+$/, "").toLowerCase();
  return path === WALKTHROUGH_PATH || path === `/routes${WALKTHROUGH_PATH}`;
}

// A ROM shortcut's name carries its platform at the end ("Persona 4 (PS2)", "Metroid Fusion [GBA]", "Halo - Xbox"):
// the search is for the game. Only a trailing bracketed group or a " - <platform>" from the list below is dropped; a
// name that would end up empty is kept whole.
const PLATFORM_WORDS = /^(?:ps[1-5x]|psp|ps ?vita|playstation(?: \d| portable| vita)?|n64|nes|snes|sfc|gbc?|gba|nds|ds|3ds|wii ?u?|switch|gamecube|gc|ngc|dreamcast|dc|saturn|genesis|mega ?drive|md|master system|sms|game gear|gg|xbox(?: 360| one)?|x360|pc ?engine|tg-?16|turbografx(?:-16)?|neo ?geo|arcade|mame|atari \d+|n-?gage|wonderswan|switch 2)$/i;
export function walkthroughGameName(name: unknown): string {
  const whole = String(name ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  let out = whole;
  for (let i = 0; i < 2; i++) {
    const bracket = /\s*[([]([^()[\]]{1,40})[)\]]\s*$/.exec(out);
    if (bracket && out.length > bracket[0].length) { out = out.slice(0, bracket.index).trim(); continue; }
    const dash = /\s+[-–—|]\s+([^-–—|]{1,30})$/.exec(out);
    if (dash && PLATFORM_WORDS.test(dash[1].trim())) { out = out.slice(0, dash.index).trim(); continue; }
    break;
  }
  return out || whole;
}

// 3.5.1 (BF2): whether a window is one of a game overlay's (its own window, its Steam menu or Quick Access); the same
// titles as core3428InGame.ts OVERLAY_DOC_3428 (no imports here).
export const OVERLAY_VIEW_TITLE = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export function isOverlayView(view: any): boolean {
  try { return OVERLAY_VIEW_TITLE.test(String(view?.document?.title ?? "")) && Number(view?.SteamUIStore?.MainRunningAppID ?? (globalThis as any)?.SteamUIStore?.MainRunningAppID ?? 0) > 0; } catch { return false; }
}

// The running game, as Steam names it (Steam games and non-Steam shortcuts alike), or undefined outside a game.
export function runningGame(host: any): { appId: number; name: string } | undefined {
  try {
    const appId = Number(host?.SteamUIStore?.MainRunningAppID);
    if (!Number.isInteger(appId) || appId <= 0) return undefined;
    const overview = host?.appStore?.GetAppOverviewByAppID?.(appId);
    const name = String(overview?.display_name ?? "").trim();
    return name ? { appId, name } : undefined;
  } catch { return undefined; }
}

// Watches one window's history (once per window): a push or replace to the entry's route calls `open` and then goes
// back, after Steam's router has seen the navigation. Every other navigation is Steam's, untouched. Answers the undo.
// 3.5.1 (BF2): `open` answers true when it has taken the window off the route itself (a game overlay's window steps back to
// the game through Core's web hand-off), and the window is then not stepped back here.
export function watchWalkthroughHistory(view: any, open: (view?: any) => boolean | void, defer: (run: () => void) => void = run => setTimeout(run, 0)): (() => void) | undefined {
  const history = view?.history;
  if (!history || typeof history.pushState !== "function" || history[WATCHED]) return undefined;
  const push = history.pushState, replace = history.replaceState;
  const wrap = (original: Function, back: boolean) => function (this: any, ...args: any[]) {
    const result = original.apply(this, args);
    if (isWalkthroughUrl(args[2])) {
      defer(() => {
        let left = false;
        try { left = open(view) === true; } catch { /* No search. */ }
        try { if (back && !left) history.back(); } catch { /* Steam's back button still works. */ }
      });
    }
    return result;
  };
  const pushed = wrap(push, true), replaced = typeof replace === "function" ? wrap(replace, false) : undefined;
  try {
    history.pushState = pushed;
    if (replaced) history.replaceState = replaced;
    history[WATCHED] = true;
  } catch { return undefined; }
  return () => {
    try { if (history.pushState === pushed) history.pushState = push; if (replaced && history.replaceState === replaced) history.replaceState = replace; delete history[WATCHED]; } catch { /* Window gone. */ }
  };
}
