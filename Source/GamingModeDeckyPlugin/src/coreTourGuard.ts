// Eternal Core 3.4.20 (X4, tour 3.4.19: from capture 49 every capture was Core's starfield screensaver). 3.4.19's hold
// through Steam's idle setting (coreTourAwake.ts, kept) did not stop it, so the tour now guards itself three ways:
//
// 1. A tour-running flag. The tour sets it at its start, beats it on every step and clears it at its end (finished,
//    cancelled or failed). It lives in memory and in localStorage with the time of its last beat, so a tour that
//    crashed or whose interface reloaded under it holds nothing for longer than TOUR_FLAG_TIMEOUT_MS: a stale flag
//    reads as "not running" and is removed. Core's screensaver (circlesScreensaver.ts tick) checks it: while a tour runs
//    the screensaver refuses to stay up (it is woken at once and gets no state, so it never draws the page over).
// 2. A keep-alive for Steam's own idle timer, on every step (throttled to one per TOUR_KEEPALIVE_MS). Steam's JavaScript
//    offers no documented input-activity call (none is known to Core), so the harmless equivalent is real input: a
//    net-zero pointer nudge (+1 px, then -1 px) through the agent's SendInput path (main.py core_pointer_input, the same
//    path the trackpads use in Steam's menus). Real input resets the computer's last-input time, which an idle timer
//    counts from, and it wakes a screensaver that already started.
// 3. A probe: before each capture the tour asks whether a screensaver is up. If it is, it wakes it and waits; a capture
//    the screensaver still covers fails with a clear reason instead of saving the screensaver as the page.
//
// Pure apart from the module's in-memory mirror of the flag; tests/core3420-tour.test.mjs drives it with fakes.

export const TOUR_RUNNING_KEY = "core.tour.running";
// A flag not beaten for this long is stale (a crashed tour, or one Steam's interface reloaded under).
export const TOUR_FLAG_TIMEOUT_MS = 180_000;
// The keep-alive's pace: well inside Steam's shortest screensaver delay (one minute).
export const TOUR_KEEPALIVE_MS = 20_000;

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
export type TourFlag = { since: number; beat: number };

let memory: TourFlag | undefined;
const localStore = (): Storage | undefined => { try { return (globalThis as any).localStorage ?? undefined; } catch { return undefined; } };

function read(storage: Storage | undefined): TourFlag | undefined {
  try {
    const text = storage?.getItem(TOUR_RUNNING_KEY);
    if (!text) return undefined;
    const flag = JSON.parse(text);
    return Number.isFinite(Number(flag?.since)) && Number.isFinite(Number(flag?.beat)) ? { since: Number(flag.since), beat: Number(flag.beat) } : undefined;
  } catch { return undefined; }
}
function write(storage: Storage | undefined, flag: TourFlag): void {
  try { storage?.setItem(TOUR_RUNNING_KEY, JSON.stringify(flag)); } catch { /* The memory copy still holds. */ }
}
export const flagFresh = (flag: TourFlag | undefined, now: number, timeout = TOUR_FLAG_TIMEOUT_MS): boolean =>
  !!flag && now - flag.beat >= -1000 && now - flag.beat < timeout;

export function markTourRunning(now: number, storage: Storage | undefined = localStore()): TourFlag {
  memory = { since: now, beat: now };
  write(storage, memory);
  return memory;
}
export function beatTour(now: number, storage: Storage | undefined = localStore()): void {
  const flag = memory ?? read(storage);
  if (!flag) return;
  memory = { since: flag.since, beat: now };
  write(storage, memory);
}
export function clearTourRunning(storage: Storage | undefined = localStore()): void {
  memory = undefined;
  try { storage?.removeItem(TOUR_RUNNING_KEY); } catch { /* Expires on its own. */ }
}
// Whether a tour runs now: a fresh flag in memory or in storage. A stale stored flag is removed.
export function tourRunning(now: number, storage: Storage | undefined = localStore()): boolean {
  if (flagFresh(memory, now)) return true;
  if (memory) memory = undefined;
  const stored = read(storage);
  if (flagFresh(stored, now)) return true;
  if (stored) { try { storage?.removeItem(TOUR_RUNNING_KEY); } catch { /* Gone. */ } }
  return false;
}

// Core's screensaver while a tour runs: up is refused (woken at once, no state).
export function saverAction(active: boolean | undefined, running: boolean): "refuse" | "show" | "idle" {
  if (!active) return "idle";
  return running ? "refuse" : "show";
}

// The keep-alive's pace: due when none was sent yet or the last is TOUR_KEEPALIVE_MS old.
export const keepAliveDue = (last: number | undefined, now: number, every = TOUR_KEEPALIVE_MS): boolean => last === undefined || now - last >= every || now < last;

export type PointerCall = (dx: number, dy: number, buttons: string[]) => Promise<unknown>;
// One net-zero nudge: right one pixel and back. Answers whether the agent took both moves.
export async function nudgeActivity(pointer: PointerCall): Promise<boolean> {
  try {
    const a: any = await pointer(1, 0, []);
    const b: any = await pointer(-1, 0, []);
    return a?.ok !== false && b?.ok !== false;
  } catch { return false; }
}

// A keep-alive the tour calls on every step: beats the flag every time, nudges at most once per TOUR_KEEPALIVE_MS.
export function createKeepAlive(deps: { now: () => number; pointer: PointerCall; storage?: Storage; every?: number }) {
  let last: number | undefined;
  return {
    beat(): void {
      const now = deps.now();
      beatTour(now, deps.storage ?? localStore());
      if (!keepAliveDue(last, now, deps.every)) return;
      last = now;
      void nudgeActivity(deps.pointer);
    },
    // Now, whatever the pace (a screensaver found up).
    wake(): Promise<boolean> { last = deps.now(); return nudgeActivity(deps.pointer); },
    last: () => last,
  };
}
// The capture probe's verdict is coreUiTour.ts saverCaptureVerdict (the tour stays free of imports).
