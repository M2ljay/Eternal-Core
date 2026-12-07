// Eternal Core 3.4.21 (Y0, Vonn: "the Library is still sluggish, just not as bad"): Core's own work, counted. Every hot
// path Core runs while a page is open (the one-second sync, its mutation observer and the flush it schedules, a starfield
// repaint, the cover edge guard, the settle guard, the tab-follow check, the power menu's row patcher, the Library focus
// keeper) adds one to its counter, with the time it took when it is timed. The UI Tour reads the counters before and
// after it scrolls a page (CoreUiTourPanel.tsx startTourPerf) and writes Core's work per second into the tour's index, so
// each build shows a number. Counting is a property write; nothing is logged or sent anywhere.
//
// The store sits on the global object under a registered symbol, so every copy of this module in the bundle shares it.
// Self-contained (no imports): tests load it alone.

export type PerfCounter = { n: number; ms: number };
export type PerfCounters = Record<string, PerfCounter>;
const KEY = Symbol.for("core.perf.counters");

function store(): PerfCounters {
  const host = globalThis as any;
  let value = host[KEY] as PerfCounters | undefined;
  if (!value || typeof value !== "object") { value = {}; try { host[KEY] = value; } catch { /* A plain object then. */ } }
  return value;
}
const clock = (): number => { try { return typeof performance !== "undefined" ? performance.now() : Date.now(); } catch { return Date.now(); } };

// One more `name`, which took `ms` (0 when not timed).
export function perfCount(name: string, ms = 0): void {
  try {
    const counters = store();
    const counter = counters[name] ?? (counters[name] = { n: 0, ms: 0 });
    counter.n++;
    if (ms > 0 && Number.isFinite(ms)) counter.ms += ms;
  } catch { /* Counting never breaks the work it counts. */ }
}

// Runs `work`, counted and timed under `name`; answers what it answers (and throws what it throws).
export function perfTime<T>(name: string, work: () => T): T {
  const started = clock();
  try { return work(); } finally { perfCount(name, clock() - started); }
}

// A copy of every counter now.
export function perfSnapshot(): PerfCounters {
  const out: PerfCounters = {};
  try { for (const [name, counter] of Object.entries(store())) out[name] = { n: counter.n, ms: counter.ms }; } catch { /* Empty. */ }
  return out;
}

// What happened between two snapshots: per counter, how many and how long (only counters that moved). Pure.
export function perfDelta(before: PerfCounters, after: PerfCounters): PerfCounters {
  const out: PerfCounters = {};
  for (const [name, counter] of Object.entries(after ?? {})) {
    const prior = before?.[name] ?? { n: 0, ms: 0 };
    const n = (Number(counter?.n) || 0) - (Number(prior.n) || 0), ms = (Number(counter?.ms) || 0) - (Number(prior.ms) || 0);
    if (n > 0 || ms > 0) out[name] = { n: Math.max(0, n), ms: Math.max(0, ms) };
  }
  return out;
}

// For tests: every counter back to nothing.
export function perfReset(): void { try { const counters = store(); for (const name of Object.keys(counters)) delete counters[name]; } catch { /* Nothing kept. */ } }
