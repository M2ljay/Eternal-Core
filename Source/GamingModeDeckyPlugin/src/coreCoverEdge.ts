// Eternal Core 3.4.19 (W12, Vonn's locked decision: Kinetic Dock with Edge Guard and Neighbor Dim): the edge guard. The
// shared cover-focus rule (coreFocus.ts coverFocusCss) lifts and scales the focused cover from an origin that follows
// its place on screen, and dims the other covers of the grid or row holding the focus. Steam's grids are virtualized
// (no :last-child tells the bottom visible row), and a :has() across a long Library brought back item 33's scroll lag,
// so both marks are written here, on focus: COVER_EDGE_ATTRIBUTE on the focused cover ("bottom", "left", "right"), and
// COVER_GRID_ATTRIBUTE on its grid (the nearest ancestor holding another cover), taken off the grid it left.
// One listener per Big Picture document (focusin, plus Steam's gamepad button-up, since Steam may move its focus class
// without a DOM focus); the work is one querySelector and two rects per focus move, in the next frame.

import { coverEdges, COVER_EDGE_ATTRIBUTE, COVER_GRID_ATTRIBUTE } from "./coreFocus";

// Core's own covers; Steam's (the Library's and Search's portrait boxes) come from its class map at run time.
// 3.4.19 (W22): Media's capture tiles (no class map: by the page and their shape) take the rule too.
export const MEDIA_CAPTURE_SELECTOR = 'html[data-core-page="media"] [data-react-nav-root] .Focusable:has(img):not(:has(.Focusable img))';
export const CORE_COVER_SELECTORS = [".core-row .core-tile", ".core-two-row .core-tile", ".core-home .core-home-tile", ".core-home .core-favorite", ".core-collection .core-ctile", MEDIA_CAPTURE_SELECTOR];
export const COVER_GRID_DEPTH = 6;

// 3.4.19 (W21): `onFocus`, told the focused cover (or none) after every focus move: the Library strip's title.
export type CoverEdgeDeps = { docs: () => Document[]; steamCovers: () => string[]; footer: () => string[]; interval?: number; onFocus?: (doc: Document, tile: Element | undefined) => void };

// The grid a cover belongs to: the nearest ancestor (within COVER_GRID_DEPTH) that holds another cover.
export function coverGrid(tile: any, selector: string): any {
  let node = tile?.parentElement;
  for (let depth = 0; node && depth < COVER_GRID_DEPTH; depth++, node = node.parentElement) {
    try { if (node.querySelectorAll(selector).length > 1) return node; } catch { return undefined; }
  }
  return undefined;
}

export function installCoverEdgeGuard(deps: CoverEdgeDeps): () => void {
  const watched = new Map<Document, () => void>();
  const grids = new WeakMap<Document, any>();
  const selector = () => [...CORE_COVER_SELECTORS, ...safeList(deps.steamCovers)].join(",");
  const update = (doc: Document) => {
    const view: any = doc.defaultView;
    const list = selector();
    let tile: any;
    try { tile = doc.querySelector(list.split(",").map(sel => `${sel}:is(.gpfocus,:focus-visible)`).join(",")); } catch { tile = undefined; }
    const previous = grids.get(doc);
    const grid = tile ? coverGrid(tile, list) : undefined;
    if (previous && previous !== grid) { try { previous.removeAttribute(COVER_GRID_ATTRIBUTE); } catch { /* Gone. */ } }
    if (grid && grid.getAttribute(COVER_GRID_ATTRIBUTE) === null) grid.setAttribute(COVER_GRID_ATTRIBUTE, "");
    grids.set(doc, grid);
    try { deps.onFocus?.(doc, tile ?? undefined); } catch { /* The strip keeps its title. */ }
    if (!tile) return;
    try {
      const rect = tile.getBoundingClientRect();
      let footerTop: number | undefined;
      for (const sel of safeList(deps.footer)) {
        const footer = doc.querySelector(sel);
        const r = footer?.getBoundingClientRect();
        if (r && r.height > 0) { footerTop = r.top; break; }
      }
      const edges = coverEdges(rect, { width: Number(view?.innerWidth) || 0, height: Number(view?.innerHeight) || 0 }, footerTop).join(" ");
      if (edges) { if (tile.getAttribute(COVER_EDGE_ATTRIBUTE) !== edges) tile.setAttribute(COVER_EDGE_ATTRIBUTE, edges); }
      else if (tile.getAttribute(COVER_EDGE_ATTRIBUTE) !== null) tile.removeAttribute(COVER_EDGE_ATTRIBUTE);
    } catch { /* The centre origin. */ }
  };
  const attach = (doc: Document) => {
    const view: any = doc.defaultView;
    let frame: number | undefined;
    const schedule = () => {
      if (frame !== undefined) return;
      try { frame = view.requestAnimationFrame(() => { frame = undefined; update(doc); }); } catch { frame = undefined; update(doc); }
    };
    try {
      doc.addEventListener("focusin", schedule, { capture: true, passive: true } as any);
      doc.addEventListener("vgp_onbuttonup", schedule, { capture: true, passive: true } as any);
    } catch { return; }
    watched.set(doc, () => {
      try { doc.removeEventListener("focusin", schedule, true); doc.removeEventListener("vgp_onbuttonup", schedule, true); } catch { /* Gone. */ }
      if (frame !== undefined) { try { view.cancelAnimationFrame(frame); } catch { /* Gone. */ } }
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
