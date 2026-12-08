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
// 3.4.22 (Z1): while the UI Tour measures (perfSpans(true)), each run is also kept as a span (absolute time, so a long
// task reported to another window of the same thread can be matched to it) and written to the window's User Timing as
// a `core:<name>` measure, so DevTools and the tour can tell Core's part of a long task from Steam's.
export function perfTime<T>(name: string, work: () => T): T {
  const started = clock();
  try { return work(); } finally { const ended = clock(); perfCount(name, ended - started); if (spans().on) perfSpan(name, started, ended); }
}

// ---- 3.4.22 (Z1): spans, for attributing long tasks ----
export type PerfSpan = { name: string; start: number; end: number };
export const PERF_SPAN_LIMIT = 4000;
const SPAN_KEY = Symbol.for("core.perf.spans");
type SpanStore = { on: boolean; list: PerfSpan[] };
function spans(): SpanStore {
  const host = globalThis as any;
  let value = host[SPAN_KEY] as SpanStore | undefined;
  if (!value || typeof value !== "object") { value = { on: false, list: [] }; try { host[SPAN_KEY] = value; } catch { /* A plain object then. */ } }
  return value;
}
const origin = (): number => { try { return typeof performance !== "undefined" && Number.isFinite(performance.timeOrigin) ? performance.timeOrigin : 0; } catch { return 0; } };
// Spans are kept (and measures written) only while on: off by default, so nothing grows outside a tour.
export function perfSpans(on: boolean): void {
  const store = spans();
  store.on = !!on;
  if (!on) {
    store.list.length = 0;
    try { for (const name of new Set(((performance as any).getEntriesByType?.("measure") ?? []).map((entry: any) => String(entry.name)).filter((name: string) => name.startsWith("core:")))) performance.clearMeasures(name as string); } catch { /* No User Timing. */ }
  }
}
// One span of `name` from `start` to `end` (this window's performance.now() clock), kept in absolute time.
export function perfSpan(name: string, start: number, end: number): void {
  const store = spans();
  if (!store.on || !(end >= start)) return;
  const base = origin();
  store.list.push({ name, start: base + start, end: base + end });
  if (store.list.length > PERF_SPAN_LIMIT) store.list.splice(0, store.list.length - PERF_SPAN_LIMIT);
  try { (performance as any).measure?.(`core:${name}`, { start, end }); } catch { /* No User Timing L3. */ }
}
// The spans kept so far (absolute ms).
export function perfSpanList(): PerfSpan[] { return spans().list.slice(); }
// How much of each long task (absolute start, duration) Core's spans cover, per handler. Pure.
export function attributeLongTasks(tasks: Array<{ start: number; duration: number }>, list: PerfSpan[]): { coreMs: number; otherMs: number; by: Record<string, number> } {
  const by: Record<string, number> = {};
  let coreMs = 0, total = 0;
  for (const task of tasks ?? []) {
    const from = Number(task?.start), to = from + (Number(task?.duration) || 0);
    if (!Number.isFinite(from) || !(to > from)) continue;
    total += to - from;
    let inTask = 0;
    for (const span of list ?? []) {
      const overlap = Math.min(to, span.end) - Math.max(from, span.start);
      if (overlap > 0) { by[span.name] = (by[span.name] ?? 0) + overlap; inTask += overlap; }
    }
    coreMs += Math.min(inTask, to - from);
  }
  return { coreMs, otherMs: Math.max(0, total - coreMs), by };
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
