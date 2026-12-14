// Eternal Core 3.5.2 (Mark V, "Speed"): what loading Core's plugin costs, measured on the TV. The bundle's first module
// (index.tsx imports this one first) stamps the moment Steam started evaluating Core; definePlugin's factory stamps its
// start and the moment it handed Steam the plugin (Core ready); the deferred start (coreDeferredStart.ts) stamps when its
// queue emptied (Core settled). Each startup hook's time is kept by name, and Core's counted work (corePerf.ts) and the
// long tasks of the first ten seconds are summed, so the UI Tour can write one "load cost" line per build.
//
// Self-contained (no imports): it must run before anything else in the bundle, and tests load it alone. Nothing is logged
// or sent anywhere; the tour reads loadCostReport().

export const LOAD_WINDOW_MS = 10000;
const KEY = Symbol.for("core.load.cost");
const PERF_KEY = Symbol.for("core.perf.counters");

type Store = {
  loadAt: number; factoryAt?: number; readyAt?: number; settledAt?: number;
  steps: Record<string, number>; deferred: Record<string, number>;
  perfAtLoad: number; perfAtWindow?: number;
  longTasks: Array<{ start: number; duration: number }>; observing: boolean;
};

export type LoadCost = {
  // ms from the bundle's first statement to: the factory's start (module evaluation), Core ready, Core settled.
  moduleMs: number; readyMs: number; startMs: number; settledMs?: number;
  // The deferred hooks: how many ran and their summed time.
  deferred: number; deferredMs: number;
  // The five slowest startup hooks ("Core UI 42 ms"), eager and deferred.
  slowest: string[];
  // The first ten seconds: Core's own time (module, factory, deferred hooks, counted work), per second, and the long tasks.
  firstMs: number; firstMsPerS: number; longTasks: number; longTaskMs: number; complete: boolean;
};

const clock = (): number => { try { return typeof performance !== "undefined" ? performance.now() : Date.now(); } catch { return Date.now(); } };
function perfTotal(): number {
  try {
    const counters = (globalThis as any)[PERF_KEY];
    if (!counters || typeof counters !== "object") return 0;
    let total = 0;
    for (const counter of Object.values(counters) as any[]) total += Number(counter?.ms) || 0;
    return total;
  } catch { return 0; }
}
// The current measurement: kept here (the bundle's own copy) and on the global object under a registered symbol, so a
// test or a second copy of this module reads the same one.
let current: Store | undefined;
function store(): Store | undefined {
  if (current) return current;
  try { return (globalThis as any)[KEY] as Store | undefined; } catch { return undefined; }
}

// 3.5.3 (the 3.5.2 tour's "232 long tasks (25476 ms)" in a ten-second window): `buffered: true` hands over every long
// task the window had before Core's bundle was evaluated too (Steam's own start-up, minutes of it), and 3.5.2 kept every
// one whose start was not more than ten seconds after the load, the earlier ones included. Only the part of a task
// inside [load, load + LOAD_WINDOW_MS] counts now. Pure.
export function longTaskInWindow(start: number, duration: number, loadAt: number, windowMs = LOAD_WINDOW_MS): { start: number; duration: number } | undefined {
  if (![start, duration, loadAt].every(Number.isFinite) || duration <= 0) return undefined;
  const from = Math.max(start, loadAt), to = Math.min(start + duration, loadAt + windowMs);
  return to > from ? { start: from, duration: to - from } : undefined;
}
// The bundle started. A reload of the plugin starts a new measurement.
export function markModuleStart(now = clock()): number {
  const value: Store = { loadAt: now, steps: {}, deferred: {}, perfAtLoad: perfTotal(), longTasks: [], observing: false };
  current = value;
  try { (globalThis as any)[KEY] = value; } catch { /* This copy keeps it. */ }
  try {
    const Observer = (globalThis as any).PerformanceObserver;
    if (typeof Observer === "function" && Observer.supportedEntryTypes?.includes?.("longtask")) {
      const observer = new Observer((list: any) => {
        for (const entry of list.getEntries?.() ?? []) {
          const task = longTaskInWindow(Number(entry.startTime) || 0, Number(entry.duration) || 0, value.loadAt);
          if (task) value.longTasks.push(task);
        }
      });
      observer.observe({ type: "longtask", buffered: true });
      value.observing = true;
      const timer = (globalThis as any).setTimeout;
      if (typeof timer === "function") timer(() => { try { observer.disconnect(); } catch { /* Gone. */ } value.observing = false; }, LOAD_WINDOW_MS + 500)?.unref?.();
    }
  } catch { /* No long-task timing in this window. */ }
  try {
    const timer = (globalThis as any).setTimeout;
    if (typeof timer === "function") timer(() => { value.perfAtWindow = perfTotal(); }, LOAD_WINDOW_MS)?.unref?.();
  } catch { /* The window closes when the report is read. */ }
  return now;
}
// `loadedAt` is coreLoadClock.ts's stamp: handing it in keeps that module (and its stamp) in the bundle.
export function markFactoryStart(loadedAt?: number, now = clock()): void { const value = store(); if (value && value.factoryAt === undefined && (loadedAt === undefined || loadedAt <= now)) value.factoryAt = now; }
export function markReady(now = clock()): void { const value = store(); if (value && value.readyAt === undefined) value.readyAt = now; }
export function markSettled(now = clock()): void { const value = store(); if (value && value.settledAt === undefined) value.settledAt = now; }
// One startup hook took `ms` (deferred: run by the deferred start after the first screen).
export function loadStep(name: string, ms: number, deferred = false): void {
  const value = store();
  if (!value || !(ms >= 0) || !Number.isFinite(ms)) return;
  const bucket = deferred ? value.deferred : value.steps;
  bucket[name] = (bucket[name] ?? 0) + ms;
}

const round = (value: number) => Math.round(value * 10) / 10;
// The numbers so far, or undefined before markModuleStart. `now` closes the ten-second window when it has not closed.
export function loadCostReport(now = clock()): LoadCost | undefined {
  const value = store();
  if (!value) return undefined;
  const factoryAt = value.factoryAt ?? value.loadAt, readyAt = value.readyAt ?? factoryAt;
  const deferredMs = Object.values(value.deferred).reduce((sum, ms) => sum + ms, 0);
  const moduleMs = factoryAt - value.loadAt, startMs = readyAt - factoryAt;
  const counted = Math.max(0, (value.perfAtWindow ?? perfTotal()) - value.perfAtLoad);
  const complete = value.perfAtWindow !== undefined || now - value.loadAt >= LOAD_WINDOW_MS;
  const seconds = Math.max(1, Math.min(LOAD_WINDOW_MS, now - value.loadAt)) / 1000;
  const firstMs = moduleMs + startMs + deferredMs + counted;
  const slowest = [...Object.entries(value.steps), ...Object.entries(value.deferred).map(([name, ms]) => [`${name} (deferred)`, ms] as [string, number])]
    .filter(([, ms]) => ms >= 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, ms]) => `${name.slice(0, 40)} ${Math.round(ms)} ms`);
  return {
    moduleMs: round(moduleMs), readyMs: round(readyAt - value.loadAt), startMs: round(startMs),
    ...(value.settledAt !== undefined ? { settledMs: round(value.settledAt - value.loadAt) } : {}),
    deferred: Object.keys(value.deferred).length, deferredMs: round(deferredMs), slowest,
    firstMs: round(firstMs), firstMsPerS: round(firstMs / (complete ? LOAD_WINDOW_MS / 1000 : seconds)),
    longTasks: value.longTasks.length, longTaskMs: Math.round(value.longTasks.reduce((sum, task) => sum + task.duration, 0)), complete,
  };
}

// "ready in 180 ms (module 120, start 60), settled at 2.4 s (14 deferred, 35 ms); first 10 s: Core 21 ms/s, 2 long
// tasks (190 ms)". Pure.
export function loadCostLine(cost: LoadCost | undefined): string {
  if (!cost) return "";
  const settled = cost.settledMs !== undefined ? `, settled at ${(cost.settledMs / 1000).toFixed(1)} s (${cost.deferred} deferred, ${Math.round(cost.deferredMs)} ms)` : "";
  return `Load cost: ready in ${Math.round(cost.readyMs)} ms (module ${Math.round(cost.moduleMs)}, start ${Math.round(cost.startMs)})${settled}; ` +
    `first 10 s: Core ${cost.firstMsPerS} ms/s, ${cost.longTasks} long tasks (${cost.longTaskMs} ms)${cost.complete ? "" : " (window still open)"}`;
}
