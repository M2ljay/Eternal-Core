// Core 3.5.1 (Mark V, docs/eternal/PLUGIN-KIT.md): Eternal's plugin kit for the companion plugins, as
// window.__eternalKit, version 1. A deep-frozen object built once from eternalKit.tsx: the colours, the kit's stylesheet,
// the focus rule, the components (Row, Toggle, Plate, Section, Hint, Page) and toast(). Every function in it is wrapped so
// that it never throws (a component that fails draws nothing, toast answers false), and nothing in it reaches a path,
// the agent, a backend call or a credential: it is drawing and toasts only. The contract is frozen: a later version adds
// a new global (__eternalKit2) or new members, never a changed meaning.
import { CORE, coreFocus } from "./corePalette";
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
