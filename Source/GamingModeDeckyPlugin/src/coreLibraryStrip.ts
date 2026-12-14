// Eternal Core 3.4.19 (W21, Gemini's Library polish, locked by the owner): a one-line strip between the Library's tab
// row and its grid. Left: the focused game's title (updated on every focus move, from the cover-focus edge guard,
// coreCoverEdge.ts). Right: the open tab's count and sort ("35 GAMES · SORTED A–Z"), read from Steam's own state: the
// open tab's collection (its visible apps) and the sort it carries. Nothing is made up: a count or sort Core cannot read
// is left out, and with neither the right side is empty.
//
// The strip is Core's own element in the document's body (never inside Steam's React tree), fixed just under the tab
// row and as wide as the grid, on the Library route only; the grid starts LIBRARY_STRIP.heightPx lower to make room
// (coreUi.ts). Pure parts first; the DOM glue at the end.

// 3.4.20 (X15): the strip itself is the shared focus strip (coreFocusStrip.ts): placed inside the Library's page element
// (not the body, where it sat under Steam's page layers and never showed), with its title set by the edge guard, whose
// focused-cover lookup now finds the Library's covers. This file keeps the Library's own parts: its id, its words, and
// the open tab's count and sort.
import { stripTabKey } from "./core3504";
import { FOCUS_STRIP, FOCUS_STRIP_CSS, focusStripTabChanged, propsChain, removeFocusStrip, setFocusStripTitle, syncFocusStrip, titleOf as stripTitleOf } from "./coreFocusStrip";

export const LIBRARY_STRIP = { id: "core-library-strip", ...FOCUS_STRIP } as const;
type StripWords = { games: (n: number) => string; sorted: Record<SortKey, string> };
export type SortKey = "alpha" | "recent" | "playtime" | "added" | "size" | "release";
const EN: StripWords = { games: n => `${n} ${n === 1 ? "game" : "games"}`, sorted: { alpha: "sorted A–Z", recent: "sorted by last played", playtime: "sorted by play time", added: "sorted by date added", size: "sorted by size", release: "sorted by release date" } };
const WORDS: Record<string, StripWords> = {
  en: EN,
  it: { games: n => `${n} ${n === 1 ? "gioco" : "giochi"}`, sorted: { alpha: "ordine A–Z", recent: "per ultima partita", playtime: "per tempo di gioco", added: "per data di aggiunta", size: "per dimensione", release: "per data di uscita" } },
  de: { games: n => `${n} ${n === 1 ? "Spiel" : "Spiele"}`, sorted: { alpha: "A–Z sortiert", recent: "nach zuletzt gespielt", playtime: "nach Spielzeit", added: "nach Hinzufügedatum", size: "nach Größe", release: "nach Erscheinungsdatum" } },
  fr: { games: n => `${n} ${n === 1 ? "jeu" : "jeux"}`, sorted: { alpha: "tri A–Z", recent: "par dernière partie", playtime: "par temps de jeu", added: "par date d'ajout", size: "par taille", release: "par date de sortie" } },
  es: { games: n => `${n} ${n === 1 ? "juego" : "juegos"}`, sorted: { alpha: "orden A–Z", recent: "por última partida", playtime: "por tiempo de juego", added: "por fecha de adición", size: "por tamaño", release: "por fecha de lanzamiento" } },
};
export function stripWords(locale?: string): StripWords { return WORDS[String(locale ?? "en").slice(0, 2).toLowerCase()] ?? EN; }

// Steam's sort, from whatever it carries: a word ("alphabetical", "LastPlayed", ...) or ELibrarySort-like numbers are
// NOT guessed (an unknown value is no sort at all).
export function sortKeyOf(value: unknown): SortKey | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.toLowerCase().replace(/[^a-z]/g, "");
  if (/alpha|name|title/.test(text)) return "alpha";
  if (/lastplayed|recent|played(?!time)/.test(text)) return "recent";
  if (/playtime|hoursplayed|minutesplayed/.test(text)) return "playtime";
  if (/added|purchase|acquired/.test(text)) return "added";
  if (/size|disk/.test(text)) return "size";
  if (/release/.test(text)) return "release";
  return undefined;
}
// The right side: "35 GAMES · SORTED A–Z", either half alone, or "" (shown in capitals by the sheet's text-transform).
export function stripMeta(count: number | undefined, sort: SortKey | undefined, words: StripWords = EN): string {
  const parts: string[] = [];
  if (typeof count === "number" && Number.isFinite(count) && count >= 0) parts.push(words.games(Math.floor(count)));
  if (sort) parts.push(words.sorted[sort]);
  return parts.join(" · ");
}

// What a list of apps holds: an array, a Set or a Map of overviews or app ids.
function sizeOf(value: any): number | undefined {
  if (Array.isArray(value)) return value.length;
  if (value instanceof Set || value instanceof Map) return value.size;
  return undefined;
}
// The open tab's collection and sort, from the tab row's props (Steam's tabbed page: `tabs`, `activeTab`): the active
// tab's object and its content's props are searched a few levels deep for a collection (visibleApps, else allApps) and a
// sort field (a key named like "sort" holding a word). Bounded; never throws.
export function tabState(chain: any[]): { count?: number; sort?: SortKey } {
  const out: { count?: number; sort?: SortKey } = {};
  try {
    const props = chain.find(item => item && Array.isArray(item.tabs) && ("activeTab" in item || "strActiveTab" in item));
    if (!props) return out;
    const active = props.activeTab ?? props.strActiveTab;
    const tab = props.tabs.find((item: any) => item?.id === active || item?.key === active);
    if (!tab) return out;
    const seen = new Set<any>();
    const budget = { left: 300 };
    const visit = (node: any, depth: number) => {
      if (!node || typeof node !== "object" || seen.has(node) || depth > 5 || budget.left-- <= 0) return;
      seen.add(node);
      if (out.count === undefined) {
        const count = sizeOf(node.visibleApps) ?? sizeOf(node.allApps);
        if (count !== undefined && ("visibleApps" in node || "allApps" in node)) out.count = count;
      }
      for (const key of Object.keys(node).slice(0, 60)) {
        if (out.sort === undefined && /sort/i.test(key)) { const sort = sortKeyOf(node[key]); if (sort) out.sort = sort; }
      }
      for (const key of ["props", "content", "collection", "children", "overview"]) {
        const child = node[key];
        if (Array.isArray(child)) child.slice(0, 10).forEach(item => visit(item, depth + 1)); else visit(child, depth + 1);
      }
    };
    visit(tab, 0);
  } catch { /* What was read. */ }
  return out;
}

// 3.4.22 (Z2, Z15): the open tab's count from the tab itself: the selected tab's count element (Steam's TabCount, hidden
// by Core's sheet but kept in the DOM), "1,652" read as 1652. Undefined when the row has no selected tab or no count.
export function countText(text: unknown): number | undefined {
  const digits = String(text ?? "").replace(/[\s.,'\u00a0\u202f]/g, "");
  return /^\d{1,6}$/.test(digits) ? Number(digits) : undefined;
}
export function openTabCount(row: Element | null | undefined, tab?: string, selected?: string, count?: string): number | undefined {
  if (!row || !tab || !selected || !count) return undefined;
  try {
    const open = row.querySelector(`${tab}${selected}`) ?? row.querySelector(`${tab}[aria-selected="true"]`);
    return countText(open?.querySelector(count)?.textContent);
  } catch { return undefined; }
}

// The focused capsule's game name (the shared strip's rule).
export const titleOf = stripTitleOf;

// ---- DOM ----

export const LIBRARY_STRIP_CSS = FOCUS_STRIP_CSS;

// Every sync: on the Library, the strip sits under the tab row (its bottom edge), inside the Library's page element
// (`host`), as wide as the grid, with the open tab's count and sort; elsewhere it is hidden. Answers whether it is shown.
// 3.4.22 (Z2, Z15, tour 3.4.21 12-library-vr: "58 GAMES" on VR, whose own tab says 2): `count`, when given, is the open
// tab's own count as Steam draws it on the tab (openTabCount), which changes in the same frame as the tab; the props'
// collection (tabState) only answers the sort, and the count when the tab carries none.
// 3.5.4 (item 6): `tabKey`, the open tab's name and count (stripTabKey): a change clears the title at once.
// 3.5.5 (item 1): `countOf` reads the open tab's count again; with it the strip re-reads the key at every focus move
// (libraryTabKeyOf), so a tab change seen before the next pass still clears the title first. `reread`: the caller's
// read of the focused cover, which the strip repeats after it refused the previous tab's cover.
export function syncLibraryStrip(doc: Document, options: { library: boolean; tabRow?: Element | null; grid?: Element | null; host?: Element | null; locale?: string; count?: number; tabKey?: string; countOf?: () => number | undefined; reread?: () => void }): boolean {
  let meta: string | undefined, tabKey = options.tabKey;
  if (options.library && options.tabRow) {
    try {
      const chain = propsChain(options.tabRow, 40);
      const state = tabState(chain);
      meta = stripMeta(options.count ?? state.count, state.sort, stripWords(options.locale));
      tabKey ??= stripTabKey(activeTabOf(chain), options.count ?? state.count);
    } catch { meta = ""; }
  }
  const keyOf = options.tabKey === undefined && options.tabRow && options.countOf ? libraryTabKeyOf(options.tabRow, options.countOf) : undefined;
  return syncFocusStrip(doc, LIBRARY_STRIP.id, { show: options.library, row: options.tabRow, grid: options.grid, host: options.host, meta, tabKey, keyOf, reread: options.reread });
}
// The open tab's key as the sync builds it (the tab's own count, else its collection's), read again at a focus move;
// undefined once Steam replaced the row (the next pass keys the new one).
export function libraryTabKeyOf(row: Element, countOf: () => number | undefined): () => string | undefined {
  return () => {
    if ((row as any).isConnected === false) return undefined;
    const chain = propsChain(row, 40);
    let count = countOf();
    if (count === undefined) count = tabState(chain).count;
    return stripTabKey(activeTabOf(chain), count);
  };
}
// The tab row's active tab id (Steam's tabbed page props: activeTab / strActiveTab), or "".
export function activeTabOf(chain: any[]): string {
  try { const props = chain.find(item => item && Array.isArray(item.tabs) && ("activeTab" in item || "strActiveTab" in item)); return String(props?.activeTab ?? props?.strActiveTab ?? ""); } catch { return ""; }
}
export const libraryStripTabChanged = (doc: Document) => focusStripTabChanged(doc, LIBRARY_STRIP.id);
// On a focus move (coreCoverEdge.ts): every strip of the document (the Library's, Search's) names the focused cover.
export const setLibraryStripTitle = setFocusStripTitle;
export function removeLibraryStrip(doc: Document) { removeFocusStrip(doc, LIBRARY_STRIP.id); }
