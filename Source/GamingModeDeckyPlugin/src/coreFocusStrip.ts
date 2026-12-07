// Eternal Core 3.4.20 (X15): the focus strip, a one-line strip above a grid of covers: left, the focused cover's game
// title (updated on every focus move by the cover-focus edge guard, coreCoverEdge.ts); right, a short meta line the page
// supplies (the Library's "35 GAMES · SORTED A–Z", Search's result count). Shared by every page that shows one: the
// Library (coreLibraryStrip.ts) and Search (X24) call syncFocusStrip with their own id, host and meta; the title follows
// the focus in every strip of the document (setFocusStripTitle).
//
// 3.4.19 (W21) placed the Library's strip in the document's body at z-index 3: on the TV nothing showed (tour 3.4.19,
// 09-17: the room under the tab row stayed empty), since the body-level box sat under Steam's page layers, and its title
// never changed (the focused-cover lookup missed the Library's covers, coreCoverEdge.ts). The strip now lives inside the
// page it belongs to (`host`, the Library's page element), fixed under the row it follows, above the page's own layers.
//
// Pure parts first; the DOM glue at the end. Self-contained (no imports): tests load it alone.

export const FOCUS_STRIP_ATTRIBUTE = "data-core-focus-strip";
export const FOCUS_STRIP = {
  heightPx: 30, padding: "2px 36px 8px", layer: 25,
  title: { fontPx: 15, weight: 800, letterSpacing: "-0.01em", color: "#F5F7FA" },
  meta: { fontPx: 11, weight: 600, letterSpacing: ".06em", color: "#9AA3AE" },
} as const;
export const FOCUS_STRIP_TITLE_CLASS = "core-strip-title";
export const FOCUS_STRIP_META_CLASS = "core-strip-meta";

const S = FOCUS_STRIP;
const at = `[${FOCUS_STRIP_ATTRIBUTE}]`;
// One sheet for every strip (keyed by the attribute, so a page's own strip needs no CSS of its own).
export const FOCUS_STRIP_CSS = `${at}{position:fixed;z-index:${S.layer};display:flex;justify-content:space-between;align-items:baseline;gap:24px;box-sizing:border-box;height:${S.heightPx}px;padding:${S.padding};` +
  `margin:0;background:#000000;pointer-events:none;visibility:visible;opacity:1;transform:none}` +
  `${at}[hidden]{display:none}` +
  `${at} .${FOCUS_STRIP_TITLE_CLASS}{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:${S.title.fontPx}px;font-weight:${S.title.weight};letter-spacing:${S.title.letterSpacing};color:${S.title.color}}` +
  `${at} .${FOCUS_STRIP_META_CLASS}{flex:none;white-space:nowrap;font-size:${S.meta.fontPx}px;font-weight:${S.meta.weight};letter-spacing:${S.meta.letterSpacing};text-transform:uppercase;color:${S.meta.color}}` +
  `html[data-core-side-open] ${at}{visibility:hidden}`;

// Where a strip goes: its top on the bottom edge of the row it follows, as wide as the grid (else the row). Pure.
export type StripRect = { left: number; width: number; bottom: number };
export function stripPlace(row: StripRect, grid?: { left: number; width: number }): string {
  const left = grid ? grid.left : row.left, width = grid ? grid.width : row.width;
  return `top:${Math.round(row.bottom)}px;left:${Math.round(left)}px;width:${Math.round(width)}px`;
}

// The focused cover's game name: Steam's overview for the app its props carry, else the cover's alt text.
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

// React's props from an element upwards (its fiber and the fibers above it), at most `limit`.
export function propsChain(element: any, limit = 24): any[] {
  const out: any[] = [];
  try {
    const key = Object.keys(element ?? {}).find(name => name.startsWith("__reactFiber$"));
    let node = key ? element[key] : undefined;
    for (let depth = 0; node && depth < limit; depth++, node = node.return) if (node.memoizedProps && typeof node.memoizedProps === "object") out.push(node.memoizedProps);
  } catch { /* Not React's. */ }
  return out;
}
function setText(element: Element | null | undefined, text: string) { if (element && element.textContent !== text) element.textContent = text; }

// The strip `id` in `doc`, made when `create` (inside `host`, else the body) and moved into `host` when its page was
// rebuilt around it.
export function focusStripIn(doc: Document, id: string, create: boolean, host?: Element | null): HTMLElement | undefined {
  let strip = doc.getElementById(id) as HTMLElement | null;
  const parent = (host ?? doc.body) as Element | null;
  if (!strip && create && parent) {
    strip = doc.createElement("div");
    strip.id = id;
    strip.setAttribute(FOCUS_STRIP_ATTRIBUTE, "");
    strip.setAttribute("aria-hidden", "true");
    const style = doc.createElement("style"); style.textContent = FOCUS_STRIP_CSS;
    const title = doc.createElement("span"); title.className = FOCUS_STRIP_TITLE_CLASS;
    const meta = doc.createElement("span"); meta.className = FOCUS_STRIP_META_CLASS;
    strip.append(style, title, meta);
    parent.appendChild(strip);
  } else if (strip && create && parent && strip.parentElement !== parent) {
    try { parent.appendChild(strip); } catch { /* Stays where it is. */ }
  }
  return strip ?? undefined;
}

// Every sync of a page that shows a strip: `show` places it under `row` (as wide as `grid`) inside `host` with `meta` on
// its right; otherwise it is hidden. Answers whether the strip is shown.
export function syncFocusStrip(doc: Document, id: string, options: { show: boolean; row?: Element | null; grid?: Element | null; host?: Element | null; meta?: string }): boolean {
  const strip = focusStripIn(doc, id, options.show && !!options.row, options.host);
  if (!strip) return false;
  if (!options.show || !options.row) { if (!strip.hidden) strip.hidden = true; return false; }
  try {
    const row = options.row.getBoundingClientRect();
    const grid = options.grid?.getBoundingClientRect?.();
    const place = stripPlace(row, grid);
    if (strip.getAttribute("style") !== place) strip.setAttribute("style", place);
    if (options.meta !== undefined) setText(strip.querySelector(`.${FOCUS_STRIP_META_CLASS}`), options.meta);
    if (strip.hidden) strip.hidden = false;
  } catch { strip.hidden = true; return false; }
  return true;
}

// On a focus move (coreCoverEdge.ts): every strip in the document names the focused cover, or nothing when the focus is
// not on a cover.
export function setFocusStripTitle(doc: Document, tile: Element | undefined, overviewOf: (appid: number) => any) {
  let strips: Element[] = [];
  try { strips = Array.from(doc.querySelectorAll(at)); } catch { strips = []; }
  if (!strips.length) return;
  let alt = "";
  try { alt = (tile?.querySelector("img[alt]") as HTMLImageElement | null)?.alt ?? ""; } catch { alt = ""; }
  const title = tile ? titleOf(propsChain(tile), overviewOf, alt) : "";
  for (const strip of strips) setText(strip.querySelector(`.${FOCUS_STRIP_TITLE_CLASS}`), title);
}
export function removeFocusStrip(doc: Document, id: string) { try { doc.getElementById(id)?.remove(); } catch { /* Gone. */ } }
