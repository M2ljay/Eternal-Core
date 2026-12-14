// Core 3.5.1 (Mark V, docs/eternal/PLUGIN-KIT.md): Eternal's plugin kit for the companion plugins, as
// window.__eternalKit, version 1. A deep-frozen object built once from eternalKit.tsx: the colours, the kit's stylesheet,
// the focus rule, the components (Row, Toggle, Plate, Section, Hint, Page) and toast(). Every function in it is wrapped so
// that it never throws (a component that fails draws nothing, toast answers false), and nothing in it reaches a path,
// the agent, a backend call or a credential: it is drawing and toasts only. The contract is frozen: a later version adds
// a new global (__eternalKit2) or new members, never a changed meaning.
import { CORE, coreFocus } from "./corePalette";
import { createBus, createLazyOpen } from "./eternalKitBus";
import { KIT_FOCUS_PLATE, KIT_VERSION, KitHint, KitPage, KitPlate, KitRow, KitSection, KitToggle, kitCss, kitToast, type KitToast } from "./eternalKit";

export const KIT_GLOBAL = "__eternalKit";
export const KIT_MEMBERS = ["version", "name", "colors", "css", "focusCss", "components", "toast", "has"] as const;
export const KIT_COMPONENTS = ["Row", "Toggle", "Plate", "Section", "Hint", "Page"] as const;
export const KIT_FEATURES = ["row", "toggle", "plate", "section", "hint", "page", "toast"] as const;
// Toasts a companion may send: at most this many in this window (a burst never floods the screen).
export const TOAST_BURST = 4, TOAST_WINDOW_MS = 10000;

type Deps = { toast?: (options: KitToast, sender?: string) => boolean; now?: () => number; components?: Record<string, (props: any) => any> };

// A component that never throws: a failure draws nothing.
export function safeComponent<P>(component: (props: P) => any): (props: P) => any {
  const wrapped = (props: P) => {
    try { return component((props ?? {}) as P); } catch { return null; }
  };
  return wrapped;
}

export function deepFreeze<T>(value: T, seen = new Set<unknown>()): T {
  if (value && (typeof value === "object" || typeof value === "function") && !seen.has(value)) {
    seen.add(value);
    for (const key of Object.getOwnPropertyNames(value)) {
      if (typeof value === "function" && (key === "caller" || key === "callee" || key === "arguments")) continue;
      try { deepFreeze((value as any)[key], seen); } catch { /* A host property that cannot be read stays as it is. */ }
    }
    Object.freeze(value);
  }
  return value;
}

export function buildKit(deps: Deps = {}) {
  const send = deps.toast ?? kitToast;
  const now = deps.now ?? (() => Date.now());
  const recent: number[] = [];
  const parts: Record<string, (props: any) => any> = deps.components ?? { Row: KitRow, Toggle: KitToggle, Plate: KitPlate, Section: KitSection, Hint: KitHint, Page: KitPage };
  const components: Record<string, (props: any) => any> = {};
  for (const name of KIT_COMPONENTS) components[name] = safeComponent(parts[name] ?? (() => null));
  const kit = {
    version: KIT_VERSION,
    name: "Eternal Kit",
    colors: { crimson: CORE.crimson, focusPlate: KIT_FOCUS_PLATE, text: CORE.white, secondary: CORE.platinum, hint: CORE.hint, background: CORE.black },
    css: kitCss,
    // The focus rule for a companion's own element: "row" (plate and crimson bar), "under" (short crimson line), "tile".
    focusCss: (kind: unknown): string => {
      try { return kind === "row" || kind === "under" || kind === "tile" ? coreFocus(kind, { important: true }) : ""; } catch { return ""; }
    },
    components,
    // { title?, body, kind?: "core" | "info" | "attention", durationMs? }, plus the sending plugin's name. True when shown.
    toast: (options: unknown, sender?: unknown): boolean => {
      try {
        if (!options || typeof options !== "object") return false;
        const at = now();
        while (recent.length && at - recent[0] > TOAST_WINDOW_MS) recent.shift();
        if (recent.length >= TOAST_BURST) return false;
        const sent = send(options as KitToast, typeof sender === "string" ? sender : undefined) === true;
        if (sent) recent.push(at);
        return sent;
      } catch { return false; }
    },
    has: (feature: unknown): boolean => typeof feature === "string" && (KIT_FEATURES as readonly string[]).includes(feature),
  };
  return deepFreeze(kit);
}

export type EternalKit = ReturnType<typeof buildKit>;

// Publishes the kit on `host` (Big Picture's window) and returns the clean-up, which removes it only if it is still
// Core's. A kit that cannot be published leaves nothing behind.
export function installEternalKit(host: any, deps: Deps = {}): () => void {
  if (!host || typeof host !== "object") return () => {};
  let kit: EternalKit;
  try {
    kit = buildKit(deps);
    Object.defineProperty(host, KIT_GLOBAL, { value: kit, configurable: true, enumerable: false, writable: false });
  } catch { return () => {}; }
  return () => {
    try { if (host[KIT_GLOBAL] === kit) delete host[KIT_GLOBAL]; } catch { /* Gone with the window. */ }
  };
}

// ---- Version 2 (Core 3.5.5, Mark V milestone 2; docs/eternal/PLUGIN-KIT.md "Version 2") ----
// window.__eternalKit2: every member of version 1 with the same meaning, `version` 2, plus the message bus (`bus.join`)
// and the lazy-load hook (`whenOpened`). Version 1 stays exactly as it is, beside it. Deep-frozen and non-writable like
// version 1; the bus's state lives in closures, so nothing a companion holds can change it.

export const KIT2_GLOBAL = "__eternalKit2";
export const KIT2_MEMBERS = [...KIT_MEMBERS, "bus", "whenOpened"] as const;
export const KIT2_FEATURES = [...KIT_FEATURES, "bus", "lazy"] as const;

type Deps2 = Deps & { route?: () => string; every?: (fn: () => void, ms: number) => () => void; later?: (fn: () => void) => void };

export function buildKit2(deps: Deps2 = {}) {
  const v1 = buildKit(deps);
  const bus = createBus({ now: deps.now, later: deps.later });
  const lazy = createLazyOpen({
    route: deps.route ?? (() => ""),
    every: deps.every ?? ((fn, ms) => { const timer = setInterval(fn, ms); return () => clearInterval(timer); }),
    later: deps.later,
  });
  const kit = {
    ...v1,
    version: 2 as const,
    // join(namespace) -> { namespace, publish(topic, payload), subscribe("namespace/topic" | "namespace/*", fn), leave() } | null
    bus: { join: (namespace: unknown) => { try { return bus.join(namespace); } catch { return null; } } },
    whenOpened: (page: unknown, fn: unknown) => { try { return lazy.whenOpened(page, fn); } catch { return () => {}; } },
    has: (feature: unknown): boolean => typeof feature === "string" && (KIT2_FEATURES as readonly string[]).includes(feature),
  };
  return { kit: deepFreeze(kit), close: () => { try { bus.close(); lazy.close(); } catch { /* Gone. */ } } };
}

export type EternalKit2 = ReturnType<typeof buildKit2>["kit"];

// Publishes version 2 beside version 1 and returns the clean-up: every subscription and pending whenOpened goes, and the
// global is removed only if it is still Core's.
export function installEternalKit2(host: any, deps: Deps2 = {}): () => void {
  if (!host || typeof host !== "object") return () => {};
  let built: ReturnType<typeof buildKit2>;
  try {
    built = buildKit2(deps);
    Object.defineProperty(host, KIT2_GLOBAL, { value: built.kit, configurable: true, enumerable: false, writable: false });
  } catch { return () => {}; }
  return () => {
    built.close();
    try { if (host[KIT2_GLOBAL] === built.kit) delete host[KIT2_GLOBAL]; } catch { /* Gone with the window. */ }
  };
}
