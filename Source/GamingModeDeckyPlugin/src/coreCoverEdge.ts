// 3.4.20 (X19): the neighbour dim is gone, so the grid mark is no longer written; (X10) the focused cover is found from
// Steam's focused element (focusedElement, coverOf), not by running every cover selector over the document.
// Eternal Core 3.4.19 (W12, Vonn's locked decision: Kinetic Dock with Edge Guard and Neighbor Dim): the edge guard. The
// shared cover-focus rule (coreFocus.ts coverFocusCss) lifts and scales the focused cover from an origin that follows
// its place on screen, and dims the other covers of the grid or row holding the focus. Steam's grids are virtualized
// (no :last-child tells the bottom visible row), and a :has() across a long Library brought back item 33's scroll lag,
// so both marks are written here, on focus: COVER_EDGE_ATTRIBUTE on the focused cover ("bottom", "left", "right"), and
// COVER_GRID_ATTRIBUTE on its grid (the nearest ancestor holding another cover), taken off the grid it left.
// One listener per Big Picture document (focusin, plus Steam's gamepad button-up, since Steam may move its focus class
// without a DOM focus); the work is one class lookup per focus move, in the next frame; the boxes come from an
// IntersectionObserver (3.4.22, Z1), never from a layout read in the handler.

import { coverEdges, COVER_EDGE_ATTRIBUTE } from "./coreFocus";
import { perfTime } from "./corePerf";

// Core's own covers; Steam's (the Library's and Search's portrait boxes) come from its class map at run time.
// 3.4.19 (W22): Media's capture tiles (no class map: by the page and their shape) take the rule too.
export const MEDIA_CAPTURE_SELECTOR = 'html[data-core-page="media"] [data-react-nav-root] .Focusable:has(img):not(:has(.Focusable img))';
export const CORE_COVER_SELECTORS = [".core-row .core-tile", ".core-two-row .core-tile", ".core-home .core-home-tile", ".core-home .core-favorite", ".core-collection .core-ctile", MEDIA_CAPTURE_SELECTOR];

// 3.4.19 (W21): `onFocus`, told the focused cover (or none) after every focus move: the Library strip's title.
export type CoverEdgeDeps = { docs: () => Document[]; steamCovers: () => string[]; footer: () => string[]; interval?: number; onFocus?: (doc: Document, tile: Element | undefined) => void };

// 3.4.20 (X10, X11): the focused cover, from the one element Steam marks focused (its .gpfocus, else the DOM focus):
// that element when it is a cover, the cover it sits in, or a cover one or two levels inside it (Steam's Library puts its
// focus on the Focusable around the portrait box, so 3.4.19's `cover:is(.gpfocus,:focus-visible)` query never found a
// Library cover: no edge origin and no strip title there). One class lookup and a short ancestor walk per focus move,
// instead of the whole cover selector list run over the document and querySelectorAll over up to six ancestors.
export function focusedElement(doc: any): any {
  try {
    // The last one, as the UI Tour's checks read it (a page may keep a stale mark earlier in the document).
    const marked = doc.getElementsByClassName("gpfocus");
    if (marked.length) return marked[marked.length - 1];
    const active = doc.activeElement;
    return active && active !== doc.body && active !== doc.documentElement ? active : undefined;
  } catch { return undefined; }
}
export function coverOf(element: any, selector: string): any {
  if (!element || !selector) return undefined;
  try {
    const own = element.closest?.(selector);
    if (own) return own;
    const inner = element.querySelector?.(selector);
    if (inner && (inner.parentElement === element || inner.parentElement?.parentElement === element)) return inner;
  } catch { /* No cover. */ }
  return undefined;
}

// 3.4.24 (AD2, libraryLinePaint failing on every Library capture): the focused Library cover's grid cell is raised above
// the cells around it (coreUiStyles.ts library-line-3424), so nothing a neighbouring cell or the next row draws (a
// cover easing back from its own lift, Steam's row wrappers) can sit over the lifted cover or its line. Written on the
// focus move the guard already handles (one attribute moved from the cell it left), never by a :has().
export const COVER_CELL_ATTRIBUTE = "data-core-cover-cell";
export const LIBRARY_SCROLLER_SELECTOR = "[data-core-library-scroller]";
export function liftCell(tile: any, previous: any): any {
  let cell: any;
  try { cell = tile?.closest?.(LIBRARY_SCROLLER_SELECTOR) && tile.parentElement && !tile.parentElement.matches?.(LIBRARY_SCROLLER_SELECTOR) ? tile.parentElement : undefined; } catch { cell = undefined; }
  if (previous && previous !== cell) { try { previous.removeAttribute(COVER_CELL_ATTRIBUTE); } catch { /* Gone. */ } }
  if (cell && !cell.hasAttribute?.(COVER_CELL_ATTRIBUTE)) { try { cell.setAttribute(COVER_CELL_ATTRIBUTE, ""); } catch { /* Not lifted. */ } }
  return cell;
}

export const TRAIL_MS = 180;
export function installCoverEdgeGuard(deps: CoverEdgeDeps): () => void {
  const watched = new Map<Document, () => void>();
  const lifted = new Map<Document, any>();
  // 3.4.20 (X10): Media's capture selector (a :has() pair) only on the Media page, never walked on a Library focus move.
  const selector = (doc: Document) => {
    let media = false;
    try { media = doc.documentElement.getAttribute("data-core-page") === "media"; } catch { media = false; }
    return [...CORE_COVER_SELECTORS.filter(sel => media || sel !== MEDIA_CAPTURE_SELECTOR), ...safeList(deps.steamCovers)].join(",");
  };
  // 3.4.22 (Z1, tour 3.4.21: cover-edge ~50 ms per call, each call a long task): the edge is no longer measured with
  // getBoundingClientRect inside the focus handler, which forced a synchronous layout of the whole 1,652-cover grid right
  // after Steam had moved its focus class (and the attribute written next invalidated it again). The focused cover and
  // the footer are handed to an IntersectionObserver instead: the browser reports their boxes after its own layout of
  // the frame (no forced layout), and the edge is written from that report. The footer's top is kept until the footer
  // element changes. The handler itself reads no geometry at all: a class lookup, a short ancestor walk, the strip title.
  type EdgeWatch = { observer: any; tile?: any; footer?: any; footerTop?: number };
  const edgeWatch = new Map<Document, EdgeWatch>();
  const writeEdges = (doc: Document, tile: any, rect: any, root: any) => {
    const view: any = doc.defaultView;
    const watch = edgeWatch.get(doc);
    const width = Number(root?.width) || Number(view?.innerWidth) || 0, height = Number(root?.height) || Number(view?.innerHeight) || 0;
    const edges = coverEdges(rect, { width, height }, watch?.footerTop).join(" ");
    if (edges) { if (tile.getAttribute(COVER_EDGE_ATTRIBUTE) !== edges) tile.setAttribute(COVER_EDGE_ATTRIBUTE, edges); }
    else if (tile.getAttribute(COVER_EDGE_ATTRIBUTE) !== null) tile.removeAttribute(COVER_EDGE_ATTRIBUTE);
  };
  const watchOf = (doc: Document): EdgeWatch | undefined => {
    let watch = edgeWatch.get(doc);
    if (watch) return watch;
    const Observer = (doc.defaultView as any)?.IntersectionObserver;
    if (typeof Observer !== "function") return undefined;
    try {
      const observer = new Observer((entries: any[]) => perfTime("cover-edge-io", () => {
        const current = edgeWatch.get(doc);
        if (!current) return;
        for (const entry of entries) if (entry.target === current.footer) {
          const r = entry.boundingClientRect;
          if (r && r.height > 0) current.footerTop = r.top;
          try { observer.unobserve(entry.target); } catch { /* Gone. */ }
        }
        for (const entry of entries) {
          if (entry.target === current.footer) continue;
          try { observer.unobserve(entry.target); } catch { /* Gone. */ }
          if (entry.target !== current.tile) continue;
          try { writeEdges(doc, entry.target, entry.boundingClientRect, entry.rootBounds); } catch { /* The centre origin. */ }
        }
      }));
      watch = { observer };
      edgeWatch.set(doc, watch);
      return watch;
    } catch { return undefined; }
  };
  const update = (doc: Document) => {
    const tile: any = coverOf(focusedElement(doc), selector(doc));
    try { deps.onFocus?.(doc, tile ?? undefined); } catch { /* The strip keeps its title. */ }
    lifted.set(doc, liftCell(tile, lifted.get(doc)));
    if (!tile) return;
    const watch = watchOf(doc);
    if (!watch) return;
    try {
      // The footer (a querySelector, no layout): measured again only when Steam rebuilt it.
      let footer: any;
      for (const sel of safeList(deps.footer)) { try { footer = doc.querySelector(sel); } catch { footer = undefined; } if (footer) break; }
      if (footer && footer !== watch.footer) { watch.footer = footer; watch.footerTop = undefined; watch.observer.observe(footer); }
      if (watch.tile && watch.tile !== tile) { try { watch.observer.unobserve(watch.tile); } catch { /* Gone. */ } }
      watch.tile = tile;
      watch.observer.observe(tile);
    } catch { /* The centre origin. */ }
  };
  const attach = (doc: Document) => {
    const view: any = doc.defaultView;
    let frame: number | undefined, trail: any;
    // 3.5.5 (item 1): one more read of the focused cover TRAIL_MS after the last focus event (Steam may move its focus
    // mark after the event, as on a tab switch or a grid that re-renders), for the strip's title only: no lift, no edge.
    const trailRead = () => { trail = undefined; try { deps.onFocus?.(doc, coverOf(focusedElement(doc), selector(doc)) ?? undefined); } catch { /* The next focus move. */ } };
    const schedule = () => {
      if (deps.onFocus) { try { if (trail !== undefined) view.clearTimeout(trail); trail = view.setTimeout(trailRead, TRAIL_MS); } catch { trail = undefined; } }
      if (frame !== undefined) return;
      try { frame = view.requestAnimationFrame(() => { frame = undefined; perfTime("cover-edge", () => update(doc)); }); } catch { frame = undefined; update(doc); }
    };
    try {
      doc.addEventListener("focusin", schedule, { capture: true, passive: true } as any);
      doc.addEventListener("vgp_onbuttonup", schedule, { capture: true, passive: true } as any);
    } catch { return; }
    watched.set(doc, () => {
      try { doc.removeEventListener("focusin", schedule, true); doc.removeEventListener("vgp_onbuttonup", schedule, true); } catch { /* Gone. */ }
      try { edgeWatch.get(doc)?.observer.disconnect(); } catch { /* Gone. */ }
      edgeWatch.delete(doc);
      try { lifted.get(doc)?.removeAttribute?.(COVER_CELL_ATTRIBUTE); } catch { /* Gone. */ }
      lifted.delete(doc);
      if (frame !== undefined) { try { view.cancelAnimationFrame(frame); } catch { /* Gone. */ } }
      if (trail !== undefined) { try { view.clearTimeout(trail); } catch { /* Gone. */ } }
    });
  };
  const sweep = () => {
    const docs = safeList(deps.docs) as Document[];
    for (const doc of docs) if (!watched.has(doc)) attach(doc);
    for (const [doc, stop] of watched) if (!docs.includes(doc)) { stop(); watched.delete(doc); }
  };
  sweep();
  const timer = setInterval(sweep, deps.interval ?? 2000);
  return () => { clearInterval(timer); for (const stop of watched.values()) stop(); watched.clear(); };
}

function safeList<T>(read: () => T[]): T[] { try { const value = read(); return Array.isArray(value) ? value : []; } catch { return []; } }
