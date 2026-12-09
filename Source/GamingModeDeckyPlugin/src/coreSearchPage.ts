// Eternal Core 3.4.20 (X24, Vonn 19:53, decisions 21:26): the Search page.
//
// - The search pill: always shown, centred above the tabs (at most 560 px wide, 44 px tall, 10 px corners), translucent
//   gunmetal with a faint edge at rest; focused, Core's grey plate with the 3 px crimson left bar in its own gutter (a
//   wide row's form). Placeholder "Search games, friends, or store…", a clear (x) while it holds text, and Jarvis's cyan
//   voice chip on the right (decided: include). Nothing inside the pill draws a focus line of its own (the stray crimson
//   line that floated under the placeholder in Vonn's photo 48 was the input taking the compact-item line).
// - The title + count strip above the results ("21 RESULTS"), self-contained here so the coordinator can unify it with
//   the Library's strip later: the focused result's name (else the open tab's) and the open tab's count (else the
//   results on screen).
// - A settle guard (X12): the results' focus animates only once the user has moved it on this page, never on arrival.
// - Coverless results (approved gradient exception): a dark gradient tile, a faint edge, a short crimson tick top-left,
//   and the game's name.
//
// The styles, their values and the marks are coreUiStyles.ts searchPageCss (the "search-pages" rule); this file holds the runtime (marks Steam's
// own elements and adds the strip, the clear button and the chip) and the pure parts the tests drive.

import { SEARCH_PILL_ATTRIBUTE, SEARCH_EMPTY_ATTRIBUTE, SEARCH_VOICE_ATTRIBUTE, SEARCH_CLEAR_ATTRIBUTE, SEARCH_STRIP_ATTRIBUTE, SEARCH_SETTLED_ATTRIBUTE,
  SEARCH_ART_ATTRIBUTE, SEARCH_ART_WRAP_ATTRIBUTE, SEARCH_COVERLESS_ATTRIBUTE } from "./coreUiStyles";
import { coverlessNameElement, learnCoverlessName } from "./coreLearnedClasses";
export { SEARCH_PILL_ATTRIBUTE, SEARCH_EMPTY_ATTRIBUTE, SEARCH_VOICE_ATTRIBUTE, SEARCH_CLEAR_ATTRIBUTE, SEARCH_STRIP_ATTRIBUTE, SEARCH_SETTLED_ATTRIBUTE,
  SEARCH_ART_ATTRIBUTE, SEARCH_ART_WRAP_ATTRIBUTE, SEARCH_COVERLESS_ATTRIBUTE };

const PLACEHOLDER: Record<string, string> = {
  en: "Search games, friends, or store…", it: "Cerca giochi, amici o negozio…", es: "Busca juegos, amigos o tienda…", fr: "Rechercher des jeux, des amis ou la boutique…",
  de: "Spiele, Freunde oder Shop durchsuchen…", pt: "Pesquisar jogos, amigos ou loja…", uk: "Шукати ігри, друзів або крамницю…", ru: "Искать игры, друзей или магазин…",
  zh: "搜索游戏、好友或商店…", ja: "ゲーム、フレンド、ストアを検索…", ko: "게임, 친구 또는 상점 검색…", hi: "गेम, दोस्त या स्टोर खोजें…",
};
const RESULTS: Record<string, [string, string]> = {
  en: ["result", "results"], it: ["risultato", "risultati"], es: ["resultado", "resultados"], fr: ["résultat", "résultats"], de: ["Ergebnis", "Ergebnisse"],
  pt: ["resultado", "resultados"], uk: ["результат", "результатів"], ru: ["результат", "результатов"], zh: ["个结果", "个结果"], ja: ["件", "件"], ko: ["개 결과", "개 결과"], hi: ["परिणाम", "परिणाम"],
};
const VOICE: Record<string, string> = { en: "Ask Jarvis", it: "Chiedi a Jarvis", es: "Pregunta a Jarvis", fr: "Demander à Jarvis", de: "Jarvis fragen", pt: "Perguntar ao Jarvis",
  uk: "Запитати Jarvis", ru: "Спросить Jarvis", zh: "询问 Jarvis", ja: "Jarvis に聞く", ko: "Jarvis에게 묻기", hi: "Jarvis से पूछें" };
const CLEAR: Record<string, string> = { en: "Clear", it: "Cancella", es: "Borrar", fr: "Effacer", de: "Löschen", pt: "Limpar", uk: "Очистити", ru: "Очистить", zh: "清除", ja: "クリア", ko: "지우기", hi: "साफ़ करें" };
const lang = (locale: string) => String(locale || "en").toLowerCase().split(/[-_]/)[0];
export const searchPlaceholder = (locale: string) => PLACEHOLDER[lang(locale)] ?? PLACEHOLDER.en;
export const searchVoiceLabel = (locale: string) => VOICE[lang(locale)] ?? VOICE.en;
export const searchClearLabel = (locale: string) => CLEAR[lang(locale)] ?? CLEAR.en;
// "21 RESULTS" (the strip sets it in capitals); CJK languages put the number before the word without a space.
export function searchCountText(count: number, locale: string): string {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  const code = lang(locale);
  const [one, many] = RESULTS[code] ?? RESULTS.en;
  const word = n === 1 ? one : many;
  return code === "zh" || code === "ja" || code === "ko" ? `${n}${word}` : `${n} ${word}`;
}
// A tab's count as Steam writes it ("21", "(21)", "1,024"); undefined when it holds no number.
export function parseCount(text: unknown): number | undefined {
  const digits = String(text ?? "").replace(/[\s,.'  ]/g, "").match(/\d+/);
  return digits ? Number(digits[0]) : undefined;
}
// The strip's model: the focused result's name, else the open tab's name; the open tab's count, else the results drawn.
export function searchStripModel(input: { focusedTitle?: string; tabTitle?: string; tabCount?: number; drawn: number }, locale: string): { title: string; count: string } {
  const title = (input.focusedTitle || input.tabTitle || "").replace(/\s+/g, " ").trim();
  const count = Number.isFinite(input.tabCount) ? input.tabCount! : input.drawn;
  return { title, count: searchCountText(count, locale) };
}

// ---- The runtime ----

type Maps = Record<string, Record<string, string> | undefined>;
const cls = (maps: Maps, map: string, key: string): string | undefined => {
  const value = maps?.[map]?.[key];
  return typeof value === "string" && value.trim() ? "." + value.trim().split(/\s+/).join(".") : undefined;
};
const shown = (element: any) => { try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } };
const firstShown = (root: any, selectors: Array<string | undefined>): any => {
  for (const selector of selectors) { if (!selector) continue; try { const found = Array.from(root.querySelectorAll(selector)).find(shown); if (found) return found; } catch { /* Next. */ } }
  return undefined;
};
const MIC_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/></svg>';
const CLEAR_SVG = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export type SearchPageDeps = {
  docs: () => Document[];
  maps: () => Maps;
  locale: () => string;
  // Jarvis's voice (JarvisSection.tsx jarvisRuntime): talk now; undefined when Jarvis is not set up (no chip then).
  talk: () => (() => void) | undefined;
  every?: (callback: () => void, ms: number) => () => void;
};

export function installSearchPage(deps: SearchPageDeps): () => void {
  const seen = new WeakSet<Document>();
  const listen = (doc: Document) => {
    if (seen.has(doc)) return;
    seen.add(doc);
    // X12: the first controller press on the page lets its focus animate (never on arrival).
    const settle = (event: Event) => {
      if (!(event as any).isTrusted) return;
      try { if (doc.documentElement.getAttribute("data-core-page") === "search") doc.documentElement.setAttribute(SEARCH_SETTLED_ATTRIBUTE, "1"); } catch { /* Closed. */ }
    };
    try { doc.addEventListener("vgp_onbuttondown", settle, true); doc.addEventListener("keydown", settle, true); } catch { /* Closed. */ }
  };
  const tick = () => {
    let docs: Document[] = [];
    try { docs = deps.docs(); } catch { docs = []; }
    for (const doc of docs) {
      try {
        const root = doc.documentElement;
        listen(doc);
        if (root.getAttribute("data-core-page") !== "search") { if (root.hasAttribute(SEARCH_SETTLED_ATTRIBUTE)) root.removeAttribute(SEARCH_SETTLED_ATTRIBUTE); leave(doc); continue; }
        paint(doc);
      } catch { /* Next document. */ }
    }
  };
  // 3.4.22 (Z20): off the Search page Steam's top-bar field is left as Steam's again: the clear and voice buttons Core
  // added to it go, and so do the pill's marks (the stylesheet already hides the buttons there from the first paint).
  // Only once per visit (the document painted on Search): never a full-document query on every tick elsewhere (Z1).
  const painted = new WeakSet<Document>();
  const leave = (doc: Document) => {
    if (!painted.has(doc)) return;
    painted.delete(doc);
    for (const node of Array.from(doc.querySelectorAll(`[${SEARCH_CLEAR_ATTRIBUTE}],[${SEARCH_VOICE_ATTRIBUTE}]`))) { try { node.remove(); } catch { /* Gone. */ } }
    for (const node of Array.from(doc.querySelectorAll(`[${SEARCH_PILL_ATTRIBUTE}]`))) { try { node.removeAttribute(SEARCH_PILL_ATTRIBUTE); node.removeAttribute(SEARCH_EMPTY_ATTRIBUTE); } catch { /* Gone. */ } }
  };
  const paint = (doc: Document) => {
    painted.add(doc);
    const maps = deps.maps() ?? {};
    const locale = deps.locale();
    const input: any = firstShown(doc, [cls(maps, "searchbar", "SearchBox") ? `${cls(maps, "searchbar", "SearchBox")}` : undefined, '[data-react-nav-root] input[type="search"]', '[data-react-nav-root] input[type="text"]']);
    if (input) {
      const pill: any = (cls(maps, "searchbar", "SearchFieldBackground") && input.closest?.(cls(maps, "searchbar", "SearchFieldBackground"))) || input.parentElement;
      const placeholder = searchPlaceholder(locale);
      if (input.getAttribute("placeholder") !== placeholder) input.setAttribute("placeholder", placeholder);
      if (pill) {
        if (!pill.hasAttribute(SEARCH_PILL_ATTRIBUTE)) pill.setAttribute(SEARCH_PILL_ATTRIBUTE, "");
        const empty = !String(input.value ?? "");
        if (pill.hasAttribute(SEARCH_EMPTY_ATTRIBUTE) !== empty) { if (empty) pill.setAttribute(SEARCH_EMPTY_ATTRIBUTE, ""); else pill.removeAttribute(SEARCH_EMPTY_ATTRIBUTE); }
        if (!pill.querySelector(`[${SEARCH_CLEAR_ATTRIBUTE}]`)) {
          const clear = doc.createElement("button");
          clear.type = "button"; clear.setAttribute(SEARCH_CLEAR_ATTRIBUTE, ""); clear.setAttribute("aria-label", searchClearLabel(locale)); clear.tabIndex = -1; clear.innerHTML = CLEAR_SVG;
          clear.addEventListener("click", event => {
            event.preventDefault(); event.stopPropagation();
            try {
              const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")?.set;
              if (setter) setter.call(input, ""); else input.value = "";
              input.dispatchEvent(new (doc.defaultView as any).Event("input", { bubbles: true }));
              input.focus?.();
            } catch { /* Left as it was. */ }
          });
          pill.appendChild(clear);
        }
        const talk = deps.talk();
        const chip = pill.querySelector(`[${SEARCH_VOICE_ATTRIBUTE}]`);
        if (talk && !chip) {
          const voice = doc.createElement("button");
          voice.type = "button"; voice.setAttribute(SEARCH_VOICE_ATTRIBUTE, ""); voice.setAttribute("aria-label", searchVoiceLabel(locale)); voice.tabIndex = -1; voice.innerHTML = MIC_SVG;
          voice.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); try { deps.talk()?.(); } catch { /* Jarvis says why himself. */ } });
          pill.appendChild(voice);
        } else if (!talk && chip) chip.remove();
      }
    }
    strip(doc, maps, locale);
    // 3.4.21 (Y7, Y13): the results' art, its wrappers and the coverless ones (searchPageCss draws from these marks).
    try { const page = firstShown(doc, [cls(maps, "searchresults", "GamepadSearch")]); if (page) markSearchTiles(page, maps); } catch { /* Next tick. */ }
  };
  const strip = (doc: Document, maps: Maps, locale: string) => {
    const page: any = firstShown(doc, [cls(maps, "searchresults", "GamepadSearch")]);
    if (!page) return;
    const grid: any = firstShown(page, [cls(maps, "searchresults", "ResultsGridWrapper"), cls(maps, "searchresults", "ResultsRow")]);
    const tile = cls(maps, "searchresults", "ResultTemplate");
    let box: any = page.querySelector(`[${SEARCH_STRIP_ATTRIBUTE}]`);
    if (!grid || !grid.parentElement) { if (box) box.remove(); return; }
    // Before the results grid (or its first row): the strip is a sibling Steam's React never reorders against.
    const anchor = grid;
    if (!box) {
      box = doc.createElement("div");
      box.setAttribute(SEARCH_STRIP_ATTRIBUTE, "");
      box.innerHTML = '<span data-core-search-strip-title></span><span data-core-search-strip-count></span>';
    }
    if (box.nextElementSibling !== anchor) anchor.parentElement.insertBefore(box, anchor);
    const selectedTab = firstShown(page.ownerDocument, [cls(maps, "tabbedpage", "Selected") && cls(maps, "tabbedpage", "Tab") ? `${cls(maps, "tabbedpage", "Tab")}${cls(maps, "tabbedpage", "Selected")}` : undefined,
      cls(maps, "tabbedpage", "Tab") ? `${cls(maps, "tabbedpage", "Tab")}[aria-selected="true"]` : undefined]);
    const countSel = cls(maps, "tabbedpage", "TabCount");
    const titleSel = cls(maps, "tabbedpage", "TabTitle");
    const tabCount = selectedTab && countSel ? parseCount(selectedTab.querySelector(countSel)?.textContent) : undefined;
    const tabTitle = selectedTab ? String((titleSel ? selectedTab.querySelector(titleSel)?.textContent : undefined) ?? selectedTab.textContent ?? "").replace(/\d[\d,.\s]*$/, "").trim() : "";
    const focused: any = tile ? page.querySelector(`${tile}.gpfocus, ${tile}:focus-within`) : undefined;
    const nameSel = cls(maps, "searchresults", "Title");
    const focusedTitle = focused ? String((nameSel ? focused.querySelector(nameSel)?.textContent : undefined) ?? focused.getAttribute?.("aria-label") ?? "").trim() : "";
    let drawn = 0;
    try { drawn = tile ? page.querySelectorAll(tile).length : 0; } catch { drawn = 0; }
    const model = searchStripModel({ focusedTitle, tabTitle, tabCount, drawn }, locale);
    const [title, count] = [box.children[0], box.children[1]];
    if (title && title.textContent !== model.title) title.textContent = model.title;
    if (count && count.textContent !== model.count) count.textContent = model.count;
  };
  const stop = deps.every ? deps.every(tick, 400) : (() => { const id = setInterval(tick, 400); return () => clearInterval(id); })();
  tick();
  return () => {
    stop();
    for (const doc of (() => { try { return deps.docs(); } catch { return [] as Document[]; } })()) {
      try { doc.querySelectorAll(`[${SEARCH_STRIP_ATTRIBUTE}],[${SEARCH_VOICE_ATTRIBUTE}],[${SEARCH_CLEAR_ATTRIBUTE}]`).forEach(node => node.remove()); } catch { /* Closed. */ }
      try { for (const name of [SEARCH_ART_ATTRIBUTE, SEARCH_ART_WRAP_ATTRIBUTE, SEARCH_COVERLESS_ATTRIBUTE]) doc.querySelectorAll(`[${name}]`).forEach(node => node.removeAttribute(name)); } catch { /* Closed. */ }
    }
  };
}

// ---- 3.4.21 (Y7, Y13: the tick on EVERY result, "3-D Tetris" still navy, no visible focused result) ----
// Steam's LibraryImageWithName wraps every result's art (tour 3.4.20 json/49: ResultTemplate > Panel (10 px, overflow
// hidden) > contents > LibraryImageWithName > image layer > <img>), with or without a cover; on a coverless result it also
// holds the game's name over Steam's navy placeholder image (json/49, the fourth tile: a div with a <span> after the
// <img>). So: the art is LibraryImageWithName (else ResultTemplateImage, else the <img>'s holder); it is coverless while it
// holds text; the elements between the tile and the art are its wrappers. Answers how many tiles it read.
export function markSearchTiles(page: any, maps: Maps): number {
  const tileSel = cls(maps, "searchresults", "ResultTemplate");
  if (!page || !tileSel) return 0;
  const artSel = [cls(maps, "searchresults", "LibraryImageWithName"), cls(maps, "searchresults", "ResultTemplateImage")].filter(Boolean) as string[];
  let tiles: any[] = [];
  try { tiles = Array.from(page.querySelectorAll(tileSel)).slice(0, 400); } catch { tiles = []; }
  const set = (element: any, name: string, on: boolean) => { if (element.hasAttribute(name) !== on) { if (on) element.setAttribute(name, ""); else element.removeAttribute(name); } };
  for (const tile of tiles) {
    let art: any;
    for (const sel of artSel) { try { art = tile.querySelector(sel); } catch { art = undefined; } if (art) break; }
    if (!art) { const img = tile.querySelector?.("img"); art = img?.parentElement?.parentElement && img.parentElement.parentElement !== tile ? img.parentElement.parentElement : img?.parentElement; }
    if (!art || art === tile) continue;
    for (const old of Array.from(tile.querySelectorAll(`[${SEARCH_ART_ATTRIBUTE}]`)) as any[]) if (old !== art) { old.removeAttribute(SEARCH_ART_ATTRIBUTE); old.removeAttribute(SEARCH_COVERLESS_ATTRIBUTE); }
    set(art, SEARCH_ART_ATTRIBUTE, true);
    const coverless = !!String(art.textContent ?? "").replace(/\s+/g, "").length;
    set(art, SEARCH_COVERLESS_ATTRIBUTE, coverless);
    // 3.4.26 (AM15): the name overlay's classes, for the Library's coverless tiles (coreLearnedClasses.ts).
    if (coverless) { try { const overlay = coverlessNameElement(art); if (overlay) learnCoverlessName(overlay); } catch { /* Next pass. */ } }
    const wraps = new Set<any>();
    for (let at = art.parentElement; at && at !== tile; at = at.parentElement) wraps.add(at);
    for (const old of Array.from(tile.querySelectorAll(`[${SEARCH_ART_WRAP_ATTRIBUTE}]`)) as any[]) if (!wraps.has(old)) old.removeAttribute(SEARCH_ART_WRAP_ATTRIBUTE);
    for (const wrap of wraps) set(wrap, SEARCH_ART_WRAP_ATTRIBUTE, true);
  }
  return tiles.length;
}
