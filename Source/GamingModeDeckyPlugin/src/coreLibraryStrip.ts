// Eternal Core 3.4.19 (W21, Gemini's Library polish, locked by the owner): a one-line strip between the Library's tab
// row and its grid. Left: the focused game's title (updated on every focus move, from the cover-focus edge guard,
// coreCoverEdge.ts). Right: the open tab's count and sort ("35 GAMES · SORTED A–Z"), read from Steam's own state: the
// open tab's collection (its visible apps) and the sort it carries. Nothing is made up: a count or sort Core cannot read
// is left out, and with neither the right side is empty.
//
// The strip is Core's own element in the document's body (never inside Steam's React tree), fixed just under the tab
// row and as wide as the grid, on the Library route only; the grid starts LIBRARY_STRIP.heightPx lower to make room
// (coreUi.ts). Pure parts first; the DOM glue at the end.

export const LIBRARY_STRIP = {
  id: "core-library-strip", heightPx: 30, padding: "2px 36px 8px",
  title: { fontPx: 15, weight: 800, letterSpacing: "-0.01em", color: "#F5F7FA" },
  meta: { fontPx: 11, weight: 600, letterSpacing: ".06em", color: "#9AA3AE" },
} as const;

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

// The focused capsule's game name: Steam's overview for the app its props carry, else the cover's alt text.
export function titleOf(chain: any[], overviewOf: (appid: number) => any, alt?: string): string {
  for (const props of chain.slice(0, 12)) {
    try {
      const direct = props?.app ?? props?.overview;
      const name = direct?.display_name;
      if (typeof name === "string" && name.trim()) return name.trim().slice(0, 120);
      const appid = Number(direct?.appid ?? props?.appid ?? props?.appId);
      if (appid > 0) { const found = overviewOf(appid)?.display_name; if (typeof found === "string" && found.trim()) return found.trim().slice(0, 120); }
    } catch { /* Next. */ }
  }
  return typeof alt === "string" ? alt.trim().slice(0, 120) : "";
}

// ---- DOM ----

function propsChain(element: any, limit = 24): any[] {
  const out: any[] = [];
  try {
    const key = Object.keys(element ?? {}).find(name => name.startsWith("__reactFiber$"));
    let node = key ? element[key] : undefined;
    for (let depth = 0; node && depth < limit; depth++, node = node.return) if (node.memoizedProps && typeof node.memoizedProps === "object") out.push(node.memoizedProps);
  } catch { /* Not React's. */ }
  return out;
}
const S = LIBRARY_STRIP;
export const LIBRARY_STRIP_CSS = `#${S.id}{position:fixed;z-index:3;display:flex;justify-content:space-between;align-items:baseline;gap:24px;box-sizing:border-box;height:${S.heightPx}px;padding:${S.padding};` +
  `background:#000000;pointer-events:none}` +
  `#${S.id}[hidden]{display:none}` +
  `#${S.id} .core-lib-title{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:${S.title.fontPx}px;font-weight:${S.title.weight};letter-spacing:${S.title.letterSpacing};color:${S.title.color}}` +
  `#${S.id} .core-lib-meta{flex:none;white-space:nowrap;font-size:${S.meta.fontPx}px;font-weight:${S.meta.weight};letter-spacing:${S.meta.letterSpacing};text-transform:uppercase;color:${S.meta.color}}` +
  `html[data-core-side-open] #${S.id}{visibility:hidden}`;

function stripIn(doc: Document, create: boolean): HTMLElement | undefined {
  let strip = doc.getElementById(S.id) as HTMLElement | null;
  if (!strip && create && doc.body) {
    strip = doc.createElement("div");
    strip.id = S.id;
    strip.setAttribute("aria-hidden", "true");
    const style = doc.createElement("style"); style.textContent = LIBRARY_STRIP_CSS;
    const title = doc.createElement("span"); title.className = "core-lib-title";
    const meta = doc.createElement("span"); meta.className = "core-lib-meta";
    strip.append(style, title, meta);
    doc.body.appendChild(strip);
  }
  return strip ?? undefined;
}
function setText(element: Element | null | undefined, text: string) { if (element && element.textContent !== text) element.textContent = text; }

// Every sync: on the Library, the strip sits under the tab row (its bottom edge), as wide as the grid, with the open tab's
// count and sort; elsewhere it is hidden. Answers whether the strip is shown.
export function syncLibraryStrip(doc: Document, options: { library: boolean; tabRow?: Element | null; grid?: Element | null; locale?: string }): boolean {
  const strip = stripIn(doc, options.library && !!options.tabRow);
  if (!strip) return false;
  if (!options.library || !options.tabRow) { if (!strip.hidden) strip.hidden = true; return false; }
  try {
    const row = options.tabRow.getBoundingClientRect();
    const grid = options.grid?.getBoundingClientRect?.();
    const left = grid ? grid.left : row.left, width = grid ? grid.width : row.width;
    const place = `top:${Math.round(row.bottom)}px;left:${Math.round(left)}px;width:${Math.round(width)}px`;
    if (strip.getAttribute("style") !== place) strip.setAttribute("style", place);
    const state = tabState(propsChain(options.tabRow, 40));
    setText(strip.querySelector(".core-lib-meta"), stripMeta(state.count, state.sort, stripWords(options.locale)));
    if (strip.hidden) strip.hidden = false;
  } catch { strip.hidden = true; return false; }
  return true;
}
// On a focus move (coreCoverEdge.ts): the focused cover's title, or nothing when the focus is not on a cover.
export function setLibraryStripTitle(doc: Document, tile: Element | undefined, overviewOf: (appid: number) => any) {
  const strip = stripIn(doc, false);
  if (!strip) return;
  let alt = "";
  try { alt = (tile?.querySelector("img[alt]") as HTMLImageElement | null)?.alt ?? ""; } catch { alt = ""; }
  setText(strip.querySelector(".core-lib-title"), tile ? titleOf(propsChain(tile), overviewOf, alt) : "");
}
export function removeLibraryStrip(doc: Document) { try { doc.getElementById(S.id)?.remove(); } catch { /* Gone. */ } }
