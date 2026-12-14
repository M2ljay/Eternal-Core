// Eternal Core 3.5.3: the in-game Steam menu after Vonn's 3.5.2 TV pass ("now it didn't work"; 18:32: "Down not
// moving") and the in-game tour's launcher window (docs/eternal/CORE-UI.md, "3.5.3 fixes").
//
// Evidence: agent.log, 13 Dec 18:14:25-18:14:55 (Vonn over Red Dead Redemption, after the in-game tour): "game list hooked
// from its rows (owner wrapped, ...; rendered again: class)" every 1.2-1.4 s for 22 s, the game's list alternating
// between 8 rows (Walkthrough missing) and 9 (Walkthrough under Guides), and both menu documents logging (Big Picture's
// 240 px menu, MainMenu_uid2, and the overlay's 56 px one, MainMenu_uid22). 3.5.1 capped the hooks at 6 per open; 3.5.2
// kept the cap but counted it per game and reset it whenever any menu document measured its list closed, hooked on
// every focus move too, and force-rendered the list's owner (rerenderOwner) after every hook, "already wrapped"
// included. A forced render re-made the list under Steam's focus, the next look found it unwrapped and hooked it again:
// the loop. The decision is now this pure step, one state per document:
// - a list that is closed starts the next open afresh (only a closed-to-open change resets the count);
// - at most `tries` hooks per open, `retryMs` apart; a focus move hooks only an open that was never hooked;
// - at most one forced render per open, and only right after a fresh wrap ("patched"), never for "already";
// - a list that comes back unwrapped (a fresh "patched") more than `remounts` times in one open is left alone for the
//   rest of that open: the wrapper on its fiber takes effect on Steam's own next render.
//
// Pure: tests/core3503.test.mjs loads it alone.

export type OwnerHookSource = "look" | "focus";
export type OwnerHookState = { open: boolean; at: number; n: number; patched: number; rerendered: number; logged: boolean; given: boolean };
export const OWNER_HOOKS = { tries: 6, retryMs: 1200, remounts: 2, rerenders: 1 } as const;
const fresh = (open: boolean): OwnerHookState => ({ open, at: 0, n: 0, patched: 0, rerendered: 0, logged: false, given: false });

export function ownerHookStep(prior: OwnerHookState | undefined,
  seen: { open: boolean; walkthrough: boolean; rows: number; from: OwnerHookSource; now: number },
  limits: { tries: number; retryMs: number; remounts: number } = OWNER_HOOKS): { state: OwnerHookState; hook: boolean; note?: "remounts" } {
  let state = prior ? { ...prior } : fresh(false);
  if (!seen.open) return { state: state.open ? fresh(false) : state, hook: false };
  if (!state.open) state = fresh(true);
  if (seen.walkthrough || seen.rows <= 0) return { state, hook: false };
  if (state.patched > limits.remounts) {
    if (state.given) return { state, hook: false };
    return { state: { ...state, given: true }, hook: false, note: "remounts" };
  }
  if (seen.from === "focus" && state.n > 0) return { state, hook: false };
  if (state.n >= limits.tries) return { state, hook: false };
  if (state.n > 0 && seen.now - state.at < limits.retryMs) return { state, hook: false };
  return { state: { ...state, at: seen.now, n: state.n + 1 }, hook: true };
}
// After a hook: whether the owner is force-rendered now. Only a fresh wrap, and at most `rerenders` times per open.
export function ownerHookAfter(state: OwnerHookState, verdict: string, rerenders: number = OWNER_HOOKS.rerenders): { state: OwnerHookState; rerender: boolean } {
  if (verdict !== "patched") return { state, rerender: false };
  const next = { ...state, patched: state.patched + 1 };
  if (next.rerendered >= rerenders) return { state: next, rerender: false };
  return { state: { ...next, rerendered: next.rerendered + 1 }, rerender: true };
}

// ---- The in-game pass: a game's launcher in front ----
// The in-game tour's 3.5.2 run (tour352/g, 03-ingame-menu.jpg: Rockstar's launcher; agent.log 18:13:01-18:13:12:
// "Applied borderless fullscreen to Launcher (7328)", then SocialClubHelper) failed three pages because the game's
// overlay had no window yet: Steam attaches its overlay to the game's own window, and a launcher shown first has none.
// The pass now waits for an overlay window (at most LAUNCHER_WAIT_MS) and, when none comes while the game runs, names it
// instead of failing: the menu, Controller settings and the overlay walk are recorded as skipped, with this line.
export const LAUNCHER_WAIT_MS = 20000;
export const LAUNCHER_POLL_MS = 1000;
export const LAUNCHER_NOTE = "the game's launcher is in front (Steam has no overlay over it yet): the in-game menu pages were skipped; run the in-game pass again once the game itself is up";
export function launcherVerdict(seen: { running: boolean; overlayWindows: number; waitedMs: number }): "overlay" | "launcher" | "no game" {
  if (!seen.running) return "no game";
  return seen.overlayWindows > 0 ? "overlay" : "launcher";
}
