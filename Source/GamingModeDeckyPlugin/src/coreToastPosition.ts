// Eternal Core 3.3.18 (Vonn's decision): where pop-up notifications appear. Steam's, Decky's and Core's toasts are all
// drawn in Steam's one toast window (the "notificationtoasts" BrowserView popup, 320 x 80 CSS px; 912 x 228 at 4K), which
// Steam places itself: bottom right, flush with the right edge and 30 px above the bottom (snapshot 20261202-125504:
// (1028, 648) on Big Picture's 1348 x 758 window; webhelper log: (2930, 1847) at 4K). Moving that window moves every
// toast, Core's included.
//
// - The setting (core.ui.toastPosition in Steam's localStorage): top-left, top-center, top-right, bottom-left,
//   bottom-center or bottom-right; bottom-right, Steam's own place, is the default and leaves Steam's placement untouched.
// - toastBounds (pure): the window's place for a position, below the top bar and above the footer's hints, inside the
//   window at any size (clamped; a window too small for the insets keeps the toast on screen anyway).
// - installToastPosition: finds the toast window's BrowserView among Big Picture's and sets its bounds whenever Steam
//   has placed it elsewhere (Steam places it again for each toast); back to bottom-right, the bounds Steam last used
//   are restored.
// Self-contained (no imports): tests/coreToastPosition.test.mjs loads it alone.

export type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
export const TOAST_POSITIONS: ToastPosition[] = ["bottom-right", "bottom-center", "bottom-left", "top-right", "top-center", "top-left"];
export const DEFAULT_TOAST_POSITION: ToastPosition = "bottom-right";
// 3.3.19: off for Mark III. On Vonn's TV (3.3.18) the toast window stayed in Steam's place: moving the toast window's
// BrowserView did not move the toasts. The setting is hidden, the mover is not installed, and a saved position goes
// back to Steam's own until this is debugged on a live client in Mark IV.
export const TOAST_POSITION_READY = false;
export const TOAST_POSITION_KEY = "core.ui.toastPosition";
// Steam's own gap under the toast window (snapshot 125504: 758 - 648 - 80) and the fallbacks when the top bar or the
// footer cannot be measured (Core's top bar is 40 px plus 16 at 1348 x 758; the footer's hints 41 px).
export const STEAM_BOTTOM_GAP = 30;
export const FALLBACK_INSETS = { top: 56, bottom: 41 };
export const EDGE_GAP = 8;

export const isToastPosition = (value: unknown): value is ToastPosition => TOAST_POSITIONS.includes(value as ToastPosition);

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export type ToastPositionSetting = { get(): ToastPosition; set(position: ToastPosition): void; subscribe(listener: () => void): () => void };
export function createToastPositionSetting(storage?: Storage): ToastPositionSetting {
  const read = (): ToastPosition => { try { const value = storage?.getItem(TOAST_POSITION_KEY); return isToastPosition(value) ? value : DEFAULT_TOAST_POSITION; } catch { return DEFAULT_TOAST_POSITION; } };
  let value = read();
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(position: ToastPosition) {
      const next = isToastPosition(position) ? position : DEFAULT_TOAST_POSITION;
      try { storage?.setItem(TOAST_POSITION_KEY, next); } catch { /* This session only. */ }
      if (next === value) return;
      value = next;
      for (const listener of [...listeners]) { try { listener(); } catch { /* The others still hear it. */ } }
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
function defaultStorage(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}
export const toastPositionSetting: ToastPositionSetting = createToastPositionSetting(defaultStorage());

export type Box = { x: number; y: number; width: number; height: number };
export type Insets = { top: number; bottom: number };

// Where the toast window goes, in Big Picture's CSS px. Top positions sit EDGE_GAP under the top bar, bottom ones
// above the footer's hints (never closer to the bottom than Steam's own 30 px); left and right flush with the edge as
// Steam does (the card has its own 20 px inside the window); top-center and bottom-center centred (bottom-center above
// the footer's hints like the other bottom places). Always inside the window: when the
// space between the bars is too small, the toast is clamped to the window itself.
export function toastBounds(position: ToastPosition, view: { width: number; height: number }, size: { width: number; height: number }, insets: Insets = FALLBACK_INSETS): Box {
  const W = Math.max(0, Number(view.width) || 0), H = Math.max(0, Number(view.height) || 0);
  const w = Math.max(1, Math.min(Number(size.width) || 0, W || Number(size.width) || 1)), h = Math.max(1, Math.min(Number(size.height) || 0, H || Number(size.height) || 1));
  const top = Math.max(0, Number(insets.top) || 0) + EDGE_GAP;
  // 3.4.14 (3.4.13 tour 71: a toast over the footer's hints): a bottom place keeps EDGE_GAP of air above the footer band.
  const bottom = Math.max(STEAM_BOTTOM_GAP, Math.max(0, Number(insets.bottom) || 0) + (Number(insets.bottom) > 0 ? EDGE_GAP : 0));
  let x = position.endsWith("left") ? 0 : position.endsWith("center") ? Math.round((W - w) / 2) : W - w;
  let y = position.startsWith("top") ? top : H - bottom - h;
  const clamp = (value: number, max: number) => Math.round(Math.min(Math.max(0, value), Math.max(0, max)));
  x = clamp(x, W - w);
  y = clamp(y, H - h);
  return { x, y, width: w, height: h };
}

const close = (a: Box | undefined, b: Box | undefined) => !!a && !!b && Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1;

export type ToastPositionDeps = {
  setting: ToastPositionSetting;
  // Big Picture's main document (the toast window's bounds are in its CSS px).
  main: () => Document | undefined;
  // Big Picture's BrowserView owners (onboardingAnchors.ts): each has GetViewWindow() and GetBrowserView().
  owners: (main: Document) => any[];
  // Where the top bar ends and the footer's hints begin (CSS px), when Core can measure them.
  insets: (main: Document) => Partial<Insets> | undefined;
  every: { start: (callback: () => void, ms: number) => any; stop: (handle: any) => void };
  log?: (line: string) => void;
};
export const TOAST_POSITION_POLL_MS = 250;

// The toast window's owner: its view window's document is Steam's notificationtoasts popup.
export function toastOwner(owners: any[]): any {
  for (const owner of owners) {
    try {
      const view = owner?.GetViewWindow?.();
      const title = String(view?.document?.title ?? view?.name ?? "");
      if (view && !view.closed && /^notificationtoasts/i.test(title)) return owner;
    } catch { /* A replaced view. */ }
  }
  return undefined;
}

// One pass: answers what it did ("steam", "placed", "restored", "kept", "none").
export function applyToastPosition(deps: ToastPositionDeps, memory: { steam?: Box; ours?: Box }): string {
  const main = deps.main();
  if (!main) return "none";
  const owner = toastOwner(deps.owners(main));
  const view = owner?.GetBrowserView?.();
  if (!view || typeof view.GetBounds !== "function" || typeof view.SetBounds !== "function") return "none";
  let now: Box | undefined;
  try { const b = view.GetBounds(); if (b && [b.x, b.y, b.width, b.height].every(Number.isFinite) && b.width > 0 && b.height > 0) now = { x: b.x, y: b.y, width: b.width, height: b.height }; } catch { now = undefined; }
  if (!now) return "none";
  // Anything that is not the place Core set is Steam's own placement: remembered for going back to bottom-right.
  if (!close(now, memory.ours)) memory.steam = now;
  const position = deps.setting.get();
  if (position === DEFAULT_TOAST_POSITION) {
    if (memory.ours && memory.steam && close(now, memory.ours)) {
      try { view.SetBounds(memory.steam.x, memory.steam.y, memory.steam.width, memory.steam.height); } catch { return "none"; }
      memory.ours = undefined;
      return "restored";
    }
    memory.ours = undefined;
    return "steam";
  }
  const win = main.defaultView as any;
  const measured = (() => { try { return deps.insets(main) ?? {}; } catch { return {}; } })();
  const target = toastBounds(position, { width: Number(win?.innerWidth) || 0, height: Number(win?.innerHeight) || 0 }, memory.steam ?? now,
    { top: Number.isFinite(measured.top) ? measured.top! : FALLBACK_INSETS.top, bottom: Number.isFinite(measured.bottom) ? measured.bottom! : FALLBACK_INSETS.bottom });
  if (close(now, target)) { memory.ours = target; return "kept"; }
  try { view.SetBounds(target.x, target.y, target.width, target.height); } catch { return "none"; }
  memory.ours = target;
  return "placed";
}

export function installToastPosition(deps: ToastPositionDeps): () => void {
  const memory: { steam?: Box; ours?: Box } = {};
  let last = "";
  const tick = () => {
    let did = "none";
    try { did = applyToastPosition(deps, memory); } catch { did = "none"; }
    if (did !== last && did !== "none" && did !== "kept") { last = did; try { deps.log?.(`[Core] toast window: ${did} (${deps.setting.get()})`); } catch { /* Quiet. */ } }
  };
  const handle = deps.every.start(tick, TOAST_POSITION_POLL_MS);
  const stop = deps.setting.subscribe(tick);
  tick();
  return () => { try { deps.every.stop(handle); } catch { /* Gone. */ } stop(); };
}
