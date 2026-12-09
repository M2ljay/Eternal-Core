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

// ---- 3.4.24 (AD10, joint list 13; tour 3.4.23 57: Steam Settings > Game Recording, the chosen recording mode's dot
// div._2sQtvR60AbFF5UzDwY9hit._1gKI37LOWj1Df3QSnxvKyF still filled rgb(26,159,255)) ----
// No class map Core reads names that dot (nor the other small accents Steam fills with its blue on its own Settings
// pages). The first time coreSettingsSegments3421.ts finds such an element filled with Steam's blue (never while it or
// its row holds the focus: a focus-only blue must not become a resting crimson), its full set of hashed classes is kept
// here as one compound (".a.b"), across restarts; coreUiStyles.ts (settings-steam-blue-3424) paints those compounds
// Core's crimson inside Steam Settings' dialog, in the stylesheet itself: frame 0 from then on. Bounded; class names only.
export const LEARNED_BLUE_KEY = "core.ui.learnedSettingsBlue.v1";
export const LEARNED_BLUE_MAX = 12;
const COMPOUND = /^(\.[A-Za-z_][\w-]{5,63}){1,4}$/;
let learnedBlue: string[] | undefined;
export function learnedSettingsBlue(store: Store = storage()): string[] {
  if (!learnedBlue) {
    try { const raw = JSON.parse(store?.getItem(LEARNED_BLUE_KEY) ?? "[]"); learnedBlue = Array.isArray(raw) ? raw.filter((value: unknown) => typeof value === "string" && COMPOUND.test(value)).slice(0, LEARNED_BLUE_MAX) : []; }
    catch { learnedBlue = []; }
  }
  return learnedBlue.slice();
}
// The element's hashed classes as one compound selector, or "" (no hashed class, or more than four).
export function blueCompound(element: any): string {
  try {
    const mine: string[] = Array.from(element?.classList ?? []).map(String).filter(name => CLASS.test(name) && !SHARED.has(name) && !name.startsWith("core-") && !name.startsWith("ph-"));
    const compound = mine.length ? `.${mine.join(".")}` : "";
    return COMPOUND.test(compound) ? compound : "";
  } catch { return ""; }
}
export function learnSettingsBlue(element: any, store: Store = storage()): boolean {
  const compound = blueCompound(element);
  if (!compound) return false;
  const known = learnedSettingsBlue(store);
  if (known.includes(compound)) return false;
  const next = [compound, ...known].slice(0, LEARNED_BLUE_MAX);
  learnedBlue = next;
  revision++;
  try { store?.setItem(LEARNED_BLUE_KEY, JSON.stringify(next)); } catch { /* Kept for this session. */ }
  return true;
}
export function resetLearnedSettingsBlue(): void { learnedBlue = undefined; revision++; }

// ---- 3.4.26 (AN2, AO 4; Vonn's TV photo 06c2bf8c: Steam's Library Filters dialog in Steam's blue, its checkboxes and a
// white selected row) ----
// No tour capture holds the dialog and no class map Core reads names it (the 3.4.25 snapshot's map routes list none).
// coreLibraryFilters3426.ts marks the dialog when it mounts (data-core-library-filters, in the MutationObserver's
// microtask, before the frame is painted) and keeps the dialog root's hashed classes here as one compound, across
// restarts; coreUiStyles.ts (library-filters-3426) then styles that compound in the stylesheet itself: frame 0 from the
// second opening on, even before the mark. Bounded; class names only.
export const LEARNED_FILTERS_KEY = "core.ui.learnedLibraryFilters.v1";
export const LEARNED_FILTERS_MAX = 3;
let learnedFilters: string[] | undefined;
export function learnedLibraryFilters(store: Store = storage()): string[] {
  if (!learnedFilters) {
    try { const raw = JSON.parse(store?.getItem(LEARNED_FILTERS_KEY) ?? "[]"); learnedFilters = Array.isArray(raw) ? raw.filter((value: unknown) => typeof value === "string" && COMPOUND.test(value)).slice(0, LEARNED_FILTERS_MAX) : []; }
    catch { learnedFilters = []; }
  }
  return learnedFilters.slice();
}
export function learnLibraryFilters(element: any, store: Store = storage()): boolean {
  const compound = blueCompound(element);
  if (!compound) return false;
  const known = learnedLibraryFilters(store);
  if (known.includes(compound)) return false;
  learnedFilters = [compound, ...known].slice(0, LEARNED_FILTERS_MAX);
  revision++;
  try { store?.setItem(LEARNED_FILTERS_KEY, JSON.stringify(learnedFilters)); } catch { /* Kept for this session. */ }
  return true;
}
export function resetLearnedLibraryFilters(): void { learnedFilters = undefined; revision++; }

// ---- 3.4.26 (AM15, tour 10-library-all-games-2: Steam's blue default capsule on a coverless Library game) ----
// Steam's coverless capsule writes the game's name over its navy placeholder in an element of its own (the Search tour's
// div._3CMVjtuNkVqNt8MqgR3j3j inside the art), which no class map Core reads names. The first time Core sees one (a
// coverless Search tile, coreSearchPage.ts; a focused coverless Library cover, index.tsx's cover-focus hook) its classes
// are kept here; coreUiStyles.ts (library-coverless-3426) draws Core's coverless tile on it at frame 0 from then on.
export const LEARNED_COVERLESS_KEY = "core.ui.learnedCoverlessName.v1";
export const LEARNED_COVERLESS_MAX = 3;
let learnedCoverless: string[] | undefined;
export function learnedCoverlessName(store: Store = storage()): string[] {
  if (!learnedCoverless) {
    try { const raw = JSON.parse(store?.getItem(LEARNED_COVERLESS_KEY) ?? "[]"); learnedCoverless = Array.isArray(raw) ? raw.filter((value: unknown) => typeof value === "string" && COMPOUND.test(value)).slice(0, LEARNED_COVERLESS_MAX) : []; }
    catch { learnedCoverless = []; }
  }
  return learnedCoverless.slice();
}
// The element that writes the name over a coverless capsule: inside `art` (at most three levels down), an element that
// holds text and no image, beside an element that holds the placeholder image. Undefined when the art has a real cover
// (no text over it).
export function coverlessNameElement(art: any): any {
  try {
    const walk = (node: any, depth: number): any => {
      if (!node || depth > 3) return undefined;
      const kids = Array.from(node.children ?? []) as any[];
      const withImage = kids.some(kid => kid.tagName === "IMG" || kid.querySelector?.("img"));
      if (withImage) for (const kid of kids) {
        if (kid.tagName === "IMG" || kid.querySelector?.("img")) continue;
        if (String(kid.textContent ?? "").replace(/\s+/g, "").length >= 2) return kid;
      }
      for (const kid of kids) { const found = walk(kid, depth + 1); if (found) return found; }
      return undefined;
    };
    return walk(art, 0);
  } catch { return undefined; }
}
// `name`, when given, must be the text the element shows (the focused Library game's own name): a badge row never qualifies.
export function learnCoverlessName(element: any, store: Store = storage(), name?: string): boolean {
  if (name !== undefined) { const norm = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase(); if (!norm(name) || norm(element?.textContent) !== norm(name)) return false; }
  const compound = blueCompound(element);
  if (!compound) return false;
  const known = learnedCoverlessName(store);
  if (known.includes(compound)) return false;
  learnedCoverless = [compound, ...known].slice(0, LEARNED_COVERLESS_MAX);
  revision++;
  try { store?.setItem(LEARNED_COVERLESS_KEY, JSON.stringify(learnedCoverless)); } catch { /* Kept for this session. */ }
  return true;
}
export function resetLearnedCoverlessName(): void { learnedCoverless = undefined; revision++; }

// ---- 3.4.27 (agent m4/3427-core: AS8, AS12; core3427Core.ts marks them) ----
// Three more learned compounds, the same shape and bounds as the Settings blue above: Steam Settings' resting row plates
// (the Steam Controller page), a short status word in Steam's blue ("Active"), and Steam's download bar on a Library
// cover. Learned only from what the marks saw; class names only; across restarts.
export const LEARNED_SLAB_3427_KEY = "core.ui.learnedSettingsSlab.v1";
export const LEARNED_TEXT_3427_KEY = "core.ui.learnedSettingsText.v1";
export const LEARNED_BAR_3427_KEY = "core.ui.learnedLibraryBar.v1";
const lists3427 = new Map<string, string[]>();
function learnedList3427(key: string, max: number, store: Store): string[] {
  let list = lists3427.get(key);
  if (!list) {
    try { const raw = JSON.parse(store?.getItem(key) ?? "[]"); list = Array.isArray(raw) ? raw.filter((value: unknown) => typeof value === "string" && COMPOUND.test(value)).slice(0, max) : []; }
    catch { list = []; }
    lists3427.set(key, list);
  }
  return list.slice();
}
function learn3427(key: string, max: number, element: any, store: Store): boolean {
  const compound = blueCompound(element);
  if (!compound) return false;
  const known = learnedList3427(key, max, store);
  if (known.includes(compound)) return false;
  const next = [compound, ...known].slice(0, max);
  lists3427.set(key, next);
  revision++;
  try { store?.setItem(key, JSON.stringify(next)); } catch { /* Kept for this session. */ }
  return true;
}
export const learnedSettingsSlab3427 = (store: Store = storage()) => learnedList3427(LEARNED_SLAB_3427_KEY, 8, store);
export const learnedSettingsText3427 = (store: Store = storage()) => learnedList3427(LEARNED_TEXT_3427_KEY, 6, store);
export const learnedLibraryBar3427 = (store: Store = storage()) => learnedList3427(LEARNED_BAR_3427_KEY, 3, store);
export const learnSettingsSlab3427 = (element: any, store: Store = storage()) => learn3427(LEARNED_SLAB_3427_KEY, 8, element, store);
export const learnSettingsText3427 = (element: any, store: Store = storage()) => learn3427(LEARNED_TEXT_3427_KEY, 6, element, store);
export const learnLibraryBar3427 = (element: any, store: Store = storage()) => learn3427(LEARNED_BAR_3427_KEY, 3, element, store);
export function resetLearned3427(): void { lists3427.clear(); revision++; }
