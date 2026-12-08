// Eternal Core 3.4.22 (QUEUE-3.4.15 Z22, Vonn's video: the play bar's controller stat still flashed for a moment as a
// game page opened). Steam's controller-type stat has a class of its own (tour 3.4.21 20-game-steam: the stat is
// div._2YTg3hVVde1EN1A4QVkvAE._38kosHRlxdvgwsxUEc7ubJ beside the _1kiZKVbDe-9Ikootk57kpA stats), but no class map Core
// knows names it, and W16's shape selector never matched it, so only the script's mark (data-core-stat-controller) hid it,
// after the first paint. The first time the mark finds the stat, the class names only it carries (none of its siblings)
// are kept here, across restarts (localStorage), and coreUiStyles.ts (game-controller-stat-3422) hides them inside the
// play bar's stats in the stylesheet itself: from then on the stat is never drawn, on frame 0. Bounded; class names only.
// Self-contained (no imports): tests load it directly.

export const LEARNED_STAT_KEY = "core.ui.learnedControllerStat.v1";
export const LEARNED_MAX = 4;
const CLASS = /^[A-Za-z_][\w-]{5,63}$/;
// Never kept: Steam's and Core's shared, unhashed classes.
const SHARED = new Set(["Panel", "Focusable", "gpfocus", "gpfocuswithin", "tool-tip-source", "Active", "Disabled"]);

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;
const storage = (): Store => { try { return (globalThis as any).localStorage; } catch { return undefined; } };
let learned: string[] | undefined;
let revision = 0;

export function learnedControllerStatClasses(store: Store = storage()): string[] {
  if (!learned) {
    try { const raw = JSON.parse(store?.getItem(LEARNED_STAT_KEY) ?? "[]"); learned = Array.isArray(raw) ? raw.filter((name: unknown) => typeof name === "string" && CLASS.test(name) && !SHARED.has(name)).slice(0, LEARNED_MAX) : []; }
    catch { learned = []; }
  }
  return learned.slice();
}
export const learnedRevision = () => revision;

// The class names on `element` that none of its siblings carries (what tells it apart from the other stats).
export function ownClasses(element: any): string[] {
  try {
    const mine: string[] = Array.from(element.classList ?? []).map(String).filter(name => CLASS.test(name) && !SHARED.has(name) && !name.startsWith("core-"));
    const siblings = Array.from(element.parentElement?.children ?? []).filter((other: any) => other !== element) as any[];
    return mine.filter(name => !siblings.some(other => other.classList?.contains?.(name)));
  } catch { return []; }
}

// Keeps the stat's own classes; answers true when something new was learned (the stylesheet is rebuilt then).
export function learnControllerStat(element: any, store: Store = storage()): boolean {
  const own = ownClasses(element);
  if (!own.length) return false;
  const known = learnedControllerStatClasses(store);
  const next = [...new Set([...own, ...known])].slice(0, LEARNED_MAX);
  if (next.length === known.length && next.every(name => known.includes(name))) return false;
  learned = next;
  revision++;
  try { store?.setItem(LEARNED_STAT_KEY, JSON.stringify(next)); } catch { /* Kept for this session. */ }
  return true;
}

export function resetLearnedClasses(): void { learned = undefined; revision++; }
