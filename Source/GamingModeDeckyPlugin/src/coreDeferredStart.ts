// Eternal Core 3.5.2 (Mark V, "Speed: lazy plugin loading"): the startup work the first screen does not need runs after
// it, a little at a time. Core's plugin used to install every hook inside definePlugin's factory, one long task while
// Steam was drawing Home. The hooks that serve a later moment (the screensaver, the heartbeat, the update notice, swipe
// typing, the RetroAchievements toasts, the Search and game pages, the Plugin store's catalog, ...) are queued here and
// installed once Core is ready: the first after DEFER_FIRST_MS, then as many as fit in DEFER_BUDGET_MS per idle slice, so
// none of them adds to a long task. A page that needs one of them before its turn (the Search page, a game page, Steam
// Settings, Downloads) runs it at once when its route first opens (ensureFor). Each hook keeps its own guard: a hook that
// throws is skipped with a warning, never the others. Unloading Core cancels what has not run and undoes what has.
//
// Self-contained (no imports): tests drive it with fake timers.

export const DEFER_FIRST_MS = 1200;
export const DEFER_BUDGET_MS = 8;
export const DEFER_IDLE_TIMEOUT_MS = 400;

export type DeferHost = {
  setTimeout: (callback: () => void, ms: number) => any;
  clearTimeout: (handle: any) => void;
  requestIdleCallback?: (callback: (deadline?: any) => void, options?: { timeout: number }) => any;
  cancelIdleCallback?: (handle: any) => void;
};
export type DeferOptions = {
  firstMs?: number; budgetMs?: number; now?: () => number;
  onStep?: (name: string, ms: number) => void; onSettled?: () => void; warn?: (name: string, error: unknown) => void;
};
export type DeferredStart = {
  // Queues `install` under `name`; answers its undo (cancels it while queued, runs its cleanup once it ran).
  add: (name: string, install: () => () => void) => () => void;
  // Starts the queue (Core is ready).
  start: () => void;
  // Runs the named hooks now if they are still queued (a page that needs them opened).
  ensure: (...names: string[]) => void;
  // Runs everything still queued, now.
  flush: () => void;
  // Cancels the queue; hooks that ran keep running until their own undo.
  stop: () => void;
  pending: () => string[];
  settled: () => boolean;
};

type Item = { name: string; install: () => () => void; state: "queued" | "ran" | "cancelled" | "undone"; cleanup?: () => void };

export function createDeferredStart(host: DeferHost, options: DeferOptions = {}): DeferredStart {
  const firstMs = options.firstMs ?? DEFER_FIRST_MS, budget = options.budgetMs ?? DEFER_BUDGET_MS;
  const now = options.now ?? (() => { try { return performance.now(); } catch { return Date.now(); } });
  const items: Item[] = [];
  let started = false, stopped = false, done = false, timer: any, idle: any;

  function run(item: Item) {
    if (item.state !== "queued") return;
    item.state = "ran";
    const began = now();
    try { item.cleanup = item.install(); }
    catch (error) { item.cleanup = undefined; try { options.warn?.(item.name, error); } catch { /* Warned. */ } }
    try { options.onStep?.(item.name, Math.max(0, now() - began)); } catch { /* Counted. */ }
  }
  function settle() {
    if (done || stopped || !started || items.some(item => item.state === "queued")) return;
    done = true;
    try { options.onSettled?.(); } catch { /* Settled anyway. */ }
  }
  function schedule(ms: number) {
    if (stopped || timer !== undefined || idle !== undefined) return;
    if (ms <= 0 && typeof host.requestIdleCallback === "function") {
      try { idle = host.requestIdleCallback(() => { idle = undefined; slice(); }, { timeout: DEFER_IDLE_TIMEOUT_MS }); return; } catch { idle = undefined; }
    }
    try { timer = host.setTimeout(() => { timer = undefined; slice(); }, Math.max(0, ms)); } catch { timer = undefined; }
    if (timer === undefined) slice();
  }
  function slice() {
    if (stopped) return;
    const began = now();
    for (const item of items) {
      if (item.state !== "queued") continue;
      run(item);
      if (now() - began >= budget) break;
    }
    if (items.some(item => item.state === "queued")) schedule(0); else settle();
  }

  return {
    add(name, install) {
      const item: Item = { name, install, state: "queued" };
      items.push(item);
      if (stopped) item.state = "cancelled";
      else if (done) { done = false; schedule(0); }
      return () => {
        if (item.state === "queued") { item.state = "cancelled"; settle(); return; }
        if (item.state !== "ran") return;
        item.state = "undone";
        const cleanup = item.cleanup;
        item.cleanup = undefined;
        cleanup?.();
      };
    },
    start() {
      if (started || stopped) return;
      started = true;
      if (!items.some(item => item.state === "queued")) { settle(); return; }
      schedule(firstMs);
    },
    ensure(...names) {
      if (stopped) return;
      for (const item of items) if (names.includes(item.name)) run(item);
      settle();
    },
    flush() {
      if (stopped) return;
      for (const item of items) run(item);
      settle();
    },
    stop() {
      stopped = true;
      if (timer !== undefined) { try { host.clearTimeout(timer); } catch { /* Gone. */ } timer = undefined; }
      if (idle !== undefined) { try { host.cancelIdleCallback?.(idle); } catch { /* Gone. */ } idle = undefined; }
      for (const item of items) if (item.state === "queued") item.state = "cancelled";
    },
    pending: () => items.filter(item => item.state === "queued").map(item => item.name),
    settled: () => done,
  };
}

// Which queued hooks a route needs at once (a page opened before its hook's turn). Pure.
export const DEFERRED_ROUTES: Array<{ test: RegExp; hooks: string[] }> = [
  { test: /^\/search/, hooks: ["Search page"] },
  { test: /^\/(?:routes\/)?library\/app\//, hooks: ["Core game view"] },
  { test: /^\/(?:routes\/)?settings/, hooks: ["Settings update line"] },
  { test: /^\/playhub\/plugin-store/, hooks: ["Plugin store catalog"] },
];
export function hooksForRoute(path: unknown): string[] {
  const route = typeof path === "string" ? path : "";
  return DEFERRED_ROUTES.filter(entry => entry.test.test(route)).flatMap(entry => entry.hooks);
}

// Runs the hooks a route needs as the main window's router moves (history v4 or v5). Answers the undo, or undefined
// when there is no router to listen to (the queue still runs them in turn).
export function ensureOnRoutes(queue: Pick<DeferredStart, "ensure" | "pending">, history: any): (() => void) | undefined {
  if (!history || typeof history.listen !== "function") return undefined;
  const check = (update?: any) => {
    if (!queue.pending().length) return;
    let path: unknown;
    try { path = update?.location?.pathname ?? update?.pathname ?? history.location?.pathname; } catch { path = undefined; }
    const hooks = hooksForRoute(path);
    if (hooks.length) queue.ensure(...hooks);
  };
  let stop: unknown;
  try { stop = history.listen(check); } catch { return undefined; }
  check();
  return () => { try { if (typeof stop === "function") stop(); } catch { /* Window gone. */ } };
}
