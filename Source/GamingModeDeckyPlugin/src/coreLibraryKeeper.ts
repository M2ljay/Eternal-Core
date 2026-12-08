// Eternal Core 3.4.21 (Y1, tour 3.4.20: "focus left the screen 32x (32 below)" on All Games, 14x on Nintendo, 6x on
// PlayStation; covers cut under the tab row and the strip): the Library keeps its focused cover fully on screen.
//
// Two halves. The grid's scroller itself starts under the strip (coreUi.ts moves its top edge there, so nothing scrolls
// under the tab row or the strip any more and Steam's own scroll-into-view measures the box it really shows). And this
// keeper: after a focus move inside the Library's grid (coreUi.ts marks its scroller, CORE_LIBRARY_SCROLLER_ATTRIBUTE),
// once Steam's own scroll has stopped, the focused cover is read once; when it is not inside the visible band (just
// under the scroller's top edge, down to the footer's top edge) the grid is scrolled by exactly
// the difference. Steam's virtualized grid scrolled short of the focused row on long tabs (its own row arithmetic), and
// the drift grew with every row.
//
// Cost: two listeners per document and, per focus move, one rect read of the focused element and the scroller after the
// scroll settles (a held D-pad is checked once, where it stops). Pure parts first; the DOM glue at the end. Self-contained
// (no imports): tests load it alone.

export const KEEPER_SCROLLER_ATTRIBUTE = "data-core-library-scroller";
// The band starts this far under the scroller's top edge (its clip). The scroller's own top padding and scroll padding
// (LIBRARY_TOP_CLEAR_PX, 16 px) already leave a lifted cover (8 px up, 3 px of growth) its room.
export const KEEPER_TOP_ROOM_PX = 2;
// The footer's height (CORE_BACKING.footerPx) plus a little air: a cover never ends under the hints.
export const KEEPER_BOTTOM_ROOM_PX = 41 + 10;
// When the check runs: after the focus move, and again while the scroller still moves (Steam's smooth scroll), at most
// KEEPER_MAX_WAITS times.
export const KEEPER_DELAY_MS = 120;
export const KEEPER_MAX_WAITS = 6;
export const KEEPER_MAX_CORRECTIONS = 2;

export type Band = { top: number; bottom: number };
// The visible band of a Library grid: from the scroller's top edge (plus the lift's room) to the footer's top edge (or
// the scroller's bottom, whichever is higher). Pure.
export function keeperBand(scroller: { top: number; bottom: number }, viewportHeight: number): Band {
  const bottom = Math.min(scroller.bottom, viewportHeight > 0 ? viewportHeight : scroller.bottom) - KEEPER_BOTTOM_ROOM_PX;
  return { top: scroller.top + KEEPER_TOP_ROOM_PX, bottom };
}
// How far to scroll so `item` sits inside `band`: positive scrolls down (the item is below), negative up, 0 when it is
// already inside. An item taller than the band is aligned to its top. Pure.
export function keeperDelta(item: { top: number; bottom: number }, band: Band): number {
  if (!(band.bottom > band.top)) return 0;
  const height = item.bottom - item.top;
  if (item.top < band.top - 1 || height > band.bottom - band.top) return Math.round(item.top - band.top);
  if (item.bottom > band.bottom + 1) return Math.round(item.bottom - band.bottom);
  return 0;
}

// ---- DOM ----

function focusedIn(doc: any): any {
  try {
    const marked = doc.getElementsByClassName("gpfocus");
    if (marked.length) return marked[marked.length - 1];
    const active = doc.activeElement;
    return active && active !== doc.body && active !== doc.documentElement ? active : undefined;
  } catch { return undefined; }
}

// Installs the keeper on one document; answers its remover. `count` is told every check that read the page (corePerf).
export function installLibraryKeeper(doc: Document, count?: (name: string, ms?: number) => void): () => void {
  const view: any = doc.defaultView;
  // 3.4.23 (AB2, tour 3.4.22: "focus left the screen 9x" on all-games-6 and covers "cut by BasicUI" at capture time,
  // after the keeper had run): Steam's virtualized grid can scroll back after the keeper's correction (its own row
  // arithmetic, on the re-render the scroll causes). The keeper looks again once its own scroll has stopped and
  // corrects up to KEEPER_MAX_CORRECTIONS times per focus move.
  let timer: any, waits = 0, lastTop = NaN, corrections = 0;
  const check = () => {
    timer = undefined;
    const started = typeof view?.performance?.now === "function" ? view.performance.now() : Date.now();
    try {
      const item: any = focusedIn(doc);
      const scroller: any = item?.closest?.(`[${KEEPER_SCROLLER_ATTRIBUTE}]`);
      if (!item || !scroller || item === scroller) return;
      const top = Number(scroller.scrollTop) || 0;
      // Steam's own smooth scroll is still running: look again once it has stopped.
      if (top !== lastTop && waits < KEEPER_MAX_WAITS) { lastTop = top; waits++; timer = view?.setTimeout?.(check, KEEPER_DELAY_MS); return; }
      const delta = keeperDelta(item.getBoundingClientRect(), keeperBand(scroller.getBoundingClientRect(), Number(view?.innerHeight) || 0));
      if (delta) {
        try { scroller.scrollBy({ top: delta, behavior: corrections > 0 ? "auto" : "smooth" }); } catch { scroller.scrollTop = top + delta; }
        count?.("library-keeper-scroll");
        if (corrections++ < KEEPER_MAX_CORRECTIONS - 1) { waits = 0; lastTop = NaN; timer = view?.setTimeout?.(check, KEEPER_DELAY_MS); }
      }
    } catch { /* Steam's own scrolling stands. */ }
    finally { count?.("library-keeper", (typeof view?.performance?.now === "function" ? view.performance.now() : Date.now()) - started); }
  };
  const schedule = () => {
    waits = 0; lastTop = NaN; corrections = 0;
    try { if (timer !== undefined) view?.clearTimeout?.(timer); } catch { /* A new one below. */ }
    timer = view?.setTimeout?.(check, KEEPER_DELAY_MS);
  };
  try {
    doc.addEventListener("focusin", schedule, { capture: true, passive: true } as any);
    doc.addEventListener("vgp_onbuttonup", schedule, { capture: true, passive: true } as any);
  } catch { return () => {}; }
  return () => {
    try { doc.removeEventListener("focusin", schedule, true); doc.removeEventListener("vgp_onbuttonup", schedule, true); } catch { /* Gone. */ }
    try { if (timer !== undefined) view?.clearTimeout?.(timer); } catch { /* Gone. */ }
  };
}
