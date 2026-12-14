// Core 3.5.5 (Mark V milestone 2; docs/eternal/PLUGIN-KIT.md "Version 2"): the plugin kit's message bus and lazy-load
// hook, for window.__eternalKit2. Companion plugins talk to each other through named topics, each under the publishing
// plugin's own namespace ("awesome-mix/now-playing"), with plain JSON payloads only; and they can defer their own work
// until their page opens (`whenOpened`).
//
// Safety, as for version 1: no wrapper throws (a bad call answers false, null or a no-op), nothing here reaches a path,
// the agent, a backend call, storage or the network, and a companion cannot change another's namespace or the bus itself.
// A payload is copied through JSON and checked: plain objects, arrays, strings, finite numbers, booleans and null only;
// no function, symbol, class instance or cycle; no key named like a credential; no string that is a file path, a file:
// URL or a bearer token; at most BUS_LIMITS.payloadBytes once serialised and BUS_LIMITS.depth deep. Publishing is rate
// limited per namespace. Messages reach subscribers on a later tick, deep-frozen, each subscriber in its own try.
// Self-contained (no imports): tests load it on its own (tests/core3505-foundations.test.mjs).

export const BUS_LIMITS = { payloadBytes: 8192, depth: 8, stringChars: 2000, keys: 200, subscriptionsPerHandle: 64, handles: 64, publishBurst: 20, publishWindowMs: 1000, pendingOpens: 64 } as const;
export const NAMESPACE = /^[a-z0-9][a-z0-9-]{1,39}$/;
export const TOPIC = /^[a-z0-9][a-z0-9.-]{0,47}$/;
export const PAGE = /^\/[A-Za-z0-9_\-/:.]{0,95}$/;
// The backup's credential rule (Shared/ConsoleBackup.cs SecretSetting), for payload keys.
const CREDENTIAL_KEY = /(token|secret|password|passwd|credential|api[-_]?key|apikey|cookie|session|auth(?!or)|private[-_]?key)/i;
const PATHLIKE = /^[A-Za-z]:[\\/]|^\\\\|^file:|^~[\\/]|[\\/](Users|home|root|AppData|homebrew)[\\/]/i;
const BEARER = /^\s*bearer\s+\S|^eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\./i;

export type BusMessage = { topic: string; from: string; payload: unknown; at: number };
export type BusHandle = {
  namespace: string;
  publish: (topic: unknown, payload?: unknown) => boolean;
  subscribe: (topic: unknown, listener: unknown) => () => void;
  leave: () => void;
};

const freeze = <T,>(value: T): T => {
  if (value && typeof value === "object") { for (const key of Object.keys(value)) freeze((value as any)[key]); Object.freeze(value); }
  return value;
};

// A plain-JSON copy of `value`, or undefined when it breaks a rule (the caller answers false).
export function cleanPayload(value: unknown): unknown {
  let keys = 0;
  const walk = (item: unknown, depth: number): unknown => {
    if (depth > BUS_LIMITS.depth) throw new Error("depth");
    if (item === null) return null;
    switch (typeof item) {
      case "boolean": return item;
      case "number": if (!Number.isFinite(item)) throw new Error("number"); return item;
      case "string":
        if (item.length > BUS_LIMITS.stringChars || PATHLIKE.test(item) || BEARER.test(item)) throw new Error("string");
        return item.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
      case "object": {
        if (Array.isArray(item)) return item.map(entry => { if (entry === undefined) throw new Error("undefined"); return walk(entry, depth + 1); });
        const proto = Object.getPrototypeOf(item);
        if (proto !== Object.prototype && proto !== null) throw new Error("instance");
        const out: Record<string, unknown> = {};
        for (const key of Object.keys(item as object)) {
          if (++keys > BUS_LIMITS.keys || CREDENTIAL_KEY.test(key) || key.length > 64) throw new Error("key");
          const entry = (item as any)[key];
          if (entry === undefined) continue;
          out[key] = walk(entry, depth + 1);
        }
        return out;
      }
      default: throw new Error("type");
    }
  };
  try {
    const copy = walk(value === undefined ? null : value, 0);
    const text = JSON.stringify(copy);
    if (text === undefined || new TextEncoder().encode(text).length > BUS_LIMITS.payloadBytes) return undefined;
    return JSON.parse(text);
  } catch { return undefined; }
}

type BusDeps = { now?: () => number; later?: (fn: () => void) => void };

export function createBus(deps: BusDeps = {}) {
  const now = deps.now ?? (() => Date.now());
  const later = deps.later ?? ((fn: () => void) => { setTimeout(fn, 0); });
  type Sub = { topic: string; prefix?: string; listener: (message: BusMessage) => void; handle: object };
  let subs: Sub[] = [];
  const handles = new Set<object>();
  const recent = new Map<string, number[]>();
  let closed = false;

  const parseTopic = (topic: unknown): { exact?: string; prefix?: string } | undefined => {
    if (typeof topic !== "string") return undefined;
    const [space, name, extra] = topic.split("/");
    if (extra !== undefined || !space || !NAMESPACE.test(space) || name === undefined) return undefined;
    if (name === "*") return { prefix: space + "/" };
    return TOPIC.test(name) ? { exact: `${space}/${name}` } : undefined;
  };

  const join = (namespace: unknown): BusHandle | null => {
    try {
      if (closed || typeof namespace !== "string" || !NAMESPACE.test(namespace) || handles.size >= BUS_LIMITS.handles) return null;
      const token = {};
      handles.add(token);
      let left = false;
      const handle: BusHandle = {
        namespace,
        publish: (topic, payload) => {
          try {
            if (left || closed || typeof topic !== "string" || !TOPIC.test(topic)) return false;
            const at = now();
            const times = (recent.get(namespace) ?? []).filter(time => at - time < BUS_LIMITS.publishWindowMs);
            if (times.length >= BUS_LIMITS.publishBurst) { recent.set(namespace, times); return false; }
            const clean = cleanPayload(payload);
            if (clean === undefined) return false;
            times.push(at);
            recent.set(namespace, times);
            const full = `${namespace}/${topic}`;
            const message = freeze({ topic: full, from: namespace, payload: clean, at });
            for (const sub of subs.filter(item => item.topic === full || (item.prefix !== undefined && full.startsWith(item.prefix)))) {
              later(() => { if (subs.includes(sub)) { try { sub.listener(message); } catch { /* A subscriber's failure stays with it. */ } } });
            }
            return true;
          } catch { return false; }
        },
        subscribe: (topic, listener) => {
          try {
            const parsed = parseTopic(topic);
            if (left || closed || !parsed || typeof listener !== "function" || subs.filter(sub => sub.handle === token).length >= BUS_LIMITS.subscriptionsPerHandle) return () => {};
            const sub: Sub = { topic: parsed.exact ?? "", prefix: parsed.prefix, listener: listener as (message: BusMessage) => void, handle: token };
            subs.push(sub);
            return () => { try { subs = subs.filter(item => item !== sub); } catch { /* Gone. */ } };
          } catch { return () => {}; }
        },
        leave: () => {
          try { left = true; subs = subs.filter(sub => sub.handle !== token); handles.delete(token); } catch { /* Gone. */ }
        },
      };
      return Object.freeze(handle);
    } catch { return null; }
  };
  // Core's plugin unloading: every subscription goes, and the bus answers nothing any more.
  const close = () => { closed = true; subs = []; handles.clear(); recent.clear(); };
  return { join, close, size: () => subs.length };
}

type OpenDeps = { route: () => string; every: (fn: () => void, ms: number) => () => void; later?: (fn: () => void) => void; pollMs?: number };

// whenOpened(page, fn): `fn` runs once, on a later tick, the first time Big Picture's page is `page` or under it (a route
// such as "/library/app/" or a companion's own "/eternal-collector"), at once if it already is. Answers a cancel. The
// route is read on a light poll that runs only while something waits.
export function createLazyOpen(deps: OpenDeps) {
  const later = deps.later ?? ((fn: () => void) => { setTimeout(fn, 0); });
  type Wait = { page: string; fn: () => void };
  let waits: Wait[] = [];
  let stop: (() => void) | undefined;
  let closed = false;
  const read = () => { try { return String(deps.route() ?? ""); } catch { return ""; } };
  const matches = (route: string, page: string) => route === page || route.startsWith(page.endsWith("/") ? page : page + "/") || (page.endsWith("/") && route.startsWith(page));
  const fire = (wait: Wait) => { waits = waits.filter(item => item !== wait); later(() => { try { wait.fn(); } catch { /* The companion's own. */ } }); };
  const look = () => {
    const route = read();
    for (const wait of [...waits]) if (matches(route, wait.page)) fire(wait);
    if (waits.length === 0 && stop) { stop(); stop = undefined; }
  };
  const whenOpened = (page: unknown, fn: unknown): (() => void) => {
    try {
      if (closed || typeof page !== "string" || !PAGE.test(page) || page.includes("..") || typeof fn !== "function" || waits.length >= BUS_LIMITS.pendingOpens) return () => {};
      const wait: Wait = { page, fn: fn as () => void };
      waits.push(wait);
      if (matches(read(), page)) fire(wait);
      else if (!stop) stop = deps.every(look, deps.pollMs ?? 500);
      return () => { try { waits = waits.filter(item => item !== wait); if (waits.length === 0 && stop) { stop(); stop = undefined; } } catch { /* Gone. */ } };
    } catch { return () => {}; }
  };
  const close = () => { closed = true; waits = []; if (stop) { stop(); stop = undefined; } };
  return { whenOpened, close, pending: () => waits.length };
}
