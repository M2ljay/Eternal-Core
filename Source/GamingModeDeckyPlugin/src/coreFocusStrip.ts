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
// Pure parts first; the DOM glue at the end. Imports only the pure core3504.ts (tests load both alone).
//
// 3.5.4 (item 6, Vonn's Library video of 13 Dec): the title kept the previous tab's game for about half a second on a
// tab switch (and lagged behind the focus), and long titles lost their start at the screen's left edge. The title is
// now cleared the moment the open tab changes (`tabKey`), set only from a focused cover that is on screen and inside
// the open tab's grid, and read again on the next frames; the strip is kept inside the window and corrected by where it
// actually lands (a page layer can be a fixed element's containing block). Ellipsis at the end only; no text is stripped.
import { clampStrip, stripCorrection } from "./core3504";
import { STALE_TILE_MS, STRIP_FOLLOW_MS, tileAllowed } from "./core3505";
import { coverLabel, stripTabSwitched } from "./core3506";
import { staleRereadDelay } from "./core3507";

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
export const FOCUS_STRIP_CSS = `${at}{position:fixed;z-index:${S.layer};display:flex;flex-direction:row;flex-wrap:nowrap;justify-content:space-between;align-items:baseline;gap:24px;box-sizing:border-box;height:${S.heightPx}px;padding:${S.padding};` +
  `margin:0;background:#000000;pointer-events:none;visibility:visible;opacity:1;transform:none;direction:ltr;overflow:hidden}` +
  `${at}[hidden]{display:none}` +
  `${at} .${FOCUS_STRIP_TITLE_CLASS}{order:0;flex:1 1 auto;min-width:0;text-align:left;direction:ltr;unicode-bidi:isolate;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:${S.title.fontPx}px;font-weight:${S.title.weight};letter-spacing:${S.title.letterSpacing};color:${S.title.color}}` +
  `${at} .${FOCUS_STRIP_META_CLASS}{order:1;flex:0 0 auto;flex-shrink:0;white-space:nowrap;font-size:${S.meta.fontPx}px;font-weight:${S.meta.weight};letter-spacing:${S.meta.letterSpacing};text-transform:uppercase;color:${S.meta.color}}` +
  `html[data-core-side-open] ${at}{visibility:hidden}`;

// Where a strip goes: its top on the bottom edge of the row it follows, as wide as the grid (else the row). Pure.
export type StripRect = { left: number; width: number; bottom: number };
// 3.5.4: `viewWidth` keeps the strip inside the window, `shift` corrects a containing block's offset (stripCorrection).
export function stripPlace(row: StripRect, grid?: { left: number; width: number }, viewWidth = 0, shift = 0): string {
  const box = clampStrip(grid ? grid.left : row.left, grid ? grid.width : row.width, viewWidth);
  return `top:${Math.round(row.bottom)}px;left:${Math.round(box.left + shift)}px;width:${box.width}px`;
}

// The focused cover's game name: Steam's overview for the app its props carry, else the cover's alt text.
// 3.5.8 (item 3): the whole chain propsChain read (24 fibers), not its first 12: a focus element deeper inside the cover
// than the capsule (the edge guard's nearest cover selector) had the app's props past the 12th fiber, read no name and
// wrote an empty title that nothing read again.
export function titleOf(chain: any[], overviewOf: (appid: number) => any, alt?: string): string {
  for (const props of chain.slice(0, 24)) {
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
// 3.5.4: per strip, the open tab's grid and key, the containing block's correction, and whether the tab just changed.
// 3.5.5 (item 1): `keyOf` reads the open tab's key again at a focus move (the pass that records it may come later),
// `named` is the cover that last named the title and under which key, `stale` the previous tab's cover after a change,
// `reread` reads the focused cover again (the caller's: Steam's focus lookup) and `rereads` its pending timers.
type StripState = { grid?: Element | null; tabKey?: string; shift: number; changed: boolean; keyOf?: () => string | undefined; named?: Element; stale?: Element; staleUntil?: number; reread?: () => void; rereads?: number; staleTimer?: boolean;
  // 3.5.8 (item 3): why the title is what it is (the last write), for the tour's check: named, empty-name, refused,
  // tab-changed, no-cover.
  why?: string };
const stripState = new WeakMap<Element, StripState>();
const nowMs = () => { try { return Date.now(); } catch { return 0; } };
// A new open tab: the title is cleared at once and the cover that named the previous tab is refused while it is still
// connected (for STALE_TILE_MS at most), so only this tab's focused cover names it.
// 3.5.6 (item 5a): a new count under the same tab name (Library > Completed's count arrives after the tab shows) is the
// same tab: the key is updated, the title kept and its cover not refused (core3506.ts stripTabSwitched).
function tabChanged(strip: Element, state: StripState, key: string) {
  if (state.tabKey !== undefined && stripTabSwitched(state.tabKey, key)) {
    setText(strip.querySelector(`.${FOCUS_STRIP_TITLE_CLASS}`), "");
    state.why = `tab-changed ${state.tabKey} > ${key}`;
    state.changed = true;
    state.stale = state.named;
    state.staleUntil = nowMs() + STALE_TILE_MS;
    state.named = undefined;
  }
  state.tabKey = key;
}
export function syncFocusStrip(doc: Document, id: string, options: { show: boolean; row?: Element | null; grid?: Element | null; host?: Element | null; meta?: string; tabKey?: string; keyOf?: () => string | undefined; reread?: () => void }): boolean {
  const strip = focusStripIn(doc, id, options.show && !!options.row, options.host);
  if (!strip) return false;
  if (!options.show || !options.row) { if (!strip.hidden) strip.hidden = true; return false; }
  let state = stripState.get(strip);
  if (!state) { state = { shift: 0, changed: false }; stripState.set(strip, state); }
  state.grid = options.grid ?? null;
  if (options.keyOf) state.keyOf = options.keyOf;
  if (options.reread) state.reread = options.reread;
  // 3.5.4 (a): a new open tab clears the title at once; the next focused cover of this tab names it.
  if (options.tabKey !== undefined && options.tabKey !== state.tabKey) tabChanged(strip, state, options.tabKey);
  try {
    const row = options.row.getBoundingClientRect();
    const grid = options.grid?.getBoundingClientRect?.();
    const viewWidth = Number(doc.defaultView?.innerWidth) || 0;
    let place = stripPlace(row, grid, viewWidth, state.shift);
    if (strip.getAttribute("style") !== place) strip.setAttribute("style", place);
    if (strip.hidden) strip.hidden = false;
    // 3.5.4 (b): where it landed versus where it was asked to go; a page layer that holds fixed elements moves it.
    const asked = clampStrip(grid ? grid.left : row.left, grid ? grid.width : row.width, viewWidth).left;
    const landedBox = strip.getBoundingClientRect?.();
    // Only a strip that was laid out (a width) says where it landed.
    const shift = landedBox && landedBox.width > 0 ? stripCorrection(asked + state.shift, Number(landedBox.left), state.shift) : state.shift;
    if (shift !== state.shift && Math.abs(shift) < 4000) {
      state.shift = shift;
      place = stripPlace(row, grid, viewWidth, shift);
      if (strip.getAttribute("style") !== place) strip.setAttribute("style", place);
    }
    if (options.meta !== undefined) setText(strip.querySelector(`.${FOCUS_STRIP_META_CLASS}`), options.meta);
  } catch { strip.hidden = true; return false; }
  return true;
}
// Whether the open tab changed since the last ask (the caller then reads the title again on the next frames).
export function focusStripTabChanged(doc: Document, id: string): boolean {
  const strip = doc.getElementById(id);
  const state = strip ? stripState.get(strip) : undefined;
  if (!state?.changed) return false;
  state.changed = false;
  return true;
}
// Whether `tile` may name `strip`'s title. 3.5.5 (item 1): connected and not the previous tab's cover (`stale`, refused
// for STALE_TILE_MS after a tab change while it is still connected). No geometry and no grid test: 3.5.4 measured the
// cover in the focus handler, where Steam has moved its focus but not yet scrolled the cover in (a cover one row below
// the window, Library walks "-2", "-3"), and kept the grid the pass recorded, which the pass held back while the Library
// scrolls could leave pointing at the previous tab's. Both refused the focused cover, and nothing read it again: the
// title stayed empty. The handler reads no layout (3.4.22 Z1: a measure there forced a layout of the whole grid).
export function tileNamesStrip(strip: Element, tile: Element | undefined): boolean {
  if (!tile || (tile as any).isConnected === false) return false;
  const state = stripState.get(strip);
  return tileAllowed({ isStale: !!state?.stale && state.stale === tile && (state.stale as any).isConnected !== false, staleUntil: state?.staleUntil, now: nowMs() });
}

// The open tab's key read again at a focus move: a change seen here clears the title before the cover names it.
function keyNow(strip: Element, state: StripState | undefined) {
  if (!state?.keyOf) return;
  let key: string | undefined;
  try { key = state.keyOf(); } catch { key = undefined; }
  if (key !== undefined && key !== state.tabKey) tabChanged(strip, state, key);
}
// The focused cover read again later (Steam's focus lands after the tab's own frame, or after a refused stale cover).
function rereadLater(strip: Element, state: StripState | undefined, doc: Document) {
  if (!state?.reread || state.rereads) return;
  const view: any = doc.defaultView;
  let left = STRIP_FOLLOW_MS.length;
  state.rereads = left;
  for (const ms of STRIP_FOLLOW_MS) {
    try { view?.setTimeout?.(() => { try { if (--left <= 0) state.rereads = 0; state.reread?.(); } catch { /* The next focus move. */ } }, ms); } catch { state.rereads = 0; }
  }
}

// 3.5.7 (item 5, core3507.ts staleRereadDelay): a cover refused as the previous tab's is read once more just after the
// refusal ends; STRIP_FOLLOW_MS's last read (1400 ms) came before STALE_TILE_MS (1500 ms) ran out, so a focus that stayed
// on that cover (Library > Completed) left the title empty until the next focus move.
function rereadAfterStale(state: StripState | undefined, doc: Document) {
  if (!state?.reread || state.staleTimer) return;
  const delay = staleRereadDelay(state.staleUntil, nowMs());
  if (delay === undefined) return;
  state.staleTimer = true;
  try { (doc.defaultView as any)?.setTimeout?.(() => { state.staleTimer = false; try { state.reread?.(); } catch { /* The next focus move. */ } }, delay); } catch { state.staleTimer = false; }
}
// On a focus move (coreCoverEdge.ts): every strip in the document names the focused cover, or nothing when the focus is
// not on a cover.
export function setFocusStripTitle(doc: Document, tile: Element | undefined, overviewOf: (appid: number) => any) {
  let strips: Element[] = [];
  try { strips = Array.from(doc.querySelectorAll(at)); } catch { strips = []; }
  if (!strips.length) return;
  let alt = "";
  try { alt = (tile?.querySelector("img[alt]") as HTMLImageElement | null)?.alt ?? ""; } catch { alt = ""; }
  // 3.5.6 (item 5a): a cover with neither an overview name nor alt text is named by its own label.
  const title = tile ? titleOf(propsChain(tile), overviewOf, alt) || coverLabel({ ariaLabel: (tile as any).getAttribute?.("aria-label"), title: (tile as any).getAttribute?.("title") }) : "";
  // 3.5.4 (a): the previous tab's cover (still connected for a frame) never names the new tab: the title stays cleared
  // and is read again shortly, until this tab's focused cover names it.
  for (const strip of strips) {
    const state = stripState.get(strip);
    keyNow(strip, state);
    const ok = !!tile && tileNamesStrip(strip, tile);
    // 3.5.8 (item 3): an allowed cover whose name reads empty does not name the strip: it is not recorded as the cover
    // that named it, and it is read again (the caller's read takes the capsule itself).
    const named = ok && !!title;
    setText(strip.querySelector(`.${FOCUS_STRIP_TITLE_CLASS}`), named ? title : "");
    if (state) state.why = named ? "named" : !tile ? "no-cover" : ok ? "empty-name" : "refused";
    if (named && state) { state.named = tile; if (state.stale && state.stale !== tile) state.stale = undefined; }
    else if (tile) { rereadLater(strip, state, doc); rereadAfterStale(state, doc); }
  }
}
// 3.5.8 (item 3): the strip's last reason, for the tour's check line.
export function focusStripWhy(strip: Element | null | undefined): string | undefined { return strip ? stripState.get(strip)?.why : undefined; }
export function removeFocusStrip(doc: Document, id: string) { try { doc.getElementById(id)?.remove(); } catch { /* Gone. */ } }
