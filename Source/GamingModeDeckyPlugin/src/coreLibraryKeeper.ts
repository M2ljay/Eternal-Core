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

// ---- 3.4.25 (AH4, tour 3.4.24: focus below the screen 3x on game-steam-activity-2, 1x on game-steam-your-stuff-3) ----
// How far to scroll a game page's tab so `item` ends above the footer band: only down (positive), and only for an item
// that fits above the band (a card taller than the screen is Steam's to place). Pure.
// 3.4.27 (AV6): an item ending up to GAME_KEEPER_SLACK_PX into the band's bottom room still ends above the footer (the
// room is the footer plus 10 px of air): no scroll for it. 23-game-steam.json: the play bar's icons
// (div._1thLDT_28YIf6OkgIb6n-4, 1196,661 114x48, bottom 709) against the band's 707 asked for a 2 px scroll.
export const GAME_KEEPER_SLACK_PX = 10;
export function gamePageDelta(item: { top: number; bottom: number }, scroller: { top: number; bottom: number }, viewportHeight: number): number {
  const band = keeperBand(scroller, viewportHeight);
  if (!(band.bottom > band.top) || item.bottom - item.top > band.bottom - band.top) return 0;
  return item.bottom > band.bottom + GAME_KEEPER_SLACK_PX ? Math.round(item.bottom - band.bottom) : 0;
}
// 3.4.26 (AM1): whether the focused item lies wholly under the band (its top past the band's bottom). Pure.
export const keeperOffBelow3426 = (item: { top: number; bottom: number }, band: Band) => band.bottom > band.top && item.top >= band.bottom;
// 3.4.26 (AN3): whether a game page sat at its top (screen one) when the focus moved. Unknown counts as not. Pure.
export const gamePageAtTop3426 = (startTop: number) => Number.isFinite(startTop) && startTop <= 0.5;
function onGamePage(doc: any): boolean {
  try { return doc?.documentElement?.getAttribute?.("data-core-page") === "game"; } catch { return false; }
}
function scrollingAncestor(element: any, view: any): any {
  for (let node = element?.parentElement, i = 0; node && i < 40; node = node.parentElement, i++) {
    try {
      if (node.scrollHeight <= node.clientHeight + 2) continue;
      const overflow = String(view?.getComputedStyle?.(node)?.overflowY ?? "");
      if (/(auto|scroll)/.test(overflow)) return node;
    } catch { return undefined; }
  }
  return undefined;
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
  let timer: any, waits = 0, lastTop = NaN, corrections = 0, startTop = NaN;
  // 3.4.27 (AV6, Vonn's TV pass: D-pad Right from Play still took the page down to the tabs): 3.4.26's guard read the
  // page's scroll at every event, and the D-pad's release (vgp_onbuttonup) comes after Steam has started its own
  // scroll-into-view of the newly focused icon: the release read a few px, the guard saw "not at the top" and the keeper
  // added its correction, which carried Steam's page on to screen two. The scroll read at the focus move itself is
  // kept for the release of the same move (same focused element).
  let movedTo: any;
  const check = () => {
    timer = undefined;
    const started = typeof view?.performance?.now === "function" ? view.performance.now() : Date.now();
    try {
      const item: any = focusedIn(doc);
      // 3.4.25 (AH4): a game page's tabs (Activity, Your stuff, ...) are kept too: their scroller is the item's nearest
      // scrolling ancestor, and there the keeper only ever scrolls down (the sticky tab row owns the top).
      const library: any = item?.closest?.(`[${KEEPER_SCROLLER_ATTRIBUTE}]`);
      const scroller: any = library ?? (onGamePage(doc) ? scrollingAncestor(item, view) : undefined);
      if (!item || !scroller || item === scroller) return;
      // 3.4.26 (AN3, video 9032: D-pad Right from Install to the star scrolled the page down to the tabs): on a game
      // page the keeper never starts a scroll from screen one (the page at its top when the focus moved): a 2 px
      // correction for the play bar's icons (bottom 709 against the band's 707, json/22-game-steam) set Steam's page
      // moving to screen two. Steam scrolls to the tabs itself; the keeper only corrects once the page has moved.
      if (!library && gamePageAtTop3426(startTop)) return;
      const top = Number(scroller.scrollTop) || 0;
      // Steam's own smooth scroll is still running: look again once it has stopped. 3.4.25 (AH4): lastTop starts at the
      // scroll position read at the focus move, so a grid Steam did not scroll at all is corrected on the first check
      // (120 ms) instead of the second (240 ms and more): the tour counted covers still below the screen 600 ms on.
      // 3.4.26 (AM1, tour 3.4.25: focus below the screen 7x on all-games-6, 4x on nintendo-6, 3x on
      // game-steam-activity-2): a focused item wholly under the band (its top past the band's bottom) is not waited on:
      // Steam's own scroll fell short of it, and waiting up to KEEPER_MAX_WAITS x KEEPER_DELAY_MS for that scroll to stop
      // left it off screen for most of a second. It is brought up at once (no smooth scroll), then checked again.
      const offBelow = keeperOffBelow3426(item.getBoundingClientRect(), keeperBand(scroller.getBoundingClientRect(), Number(view?.innerHeight) || 0));
      if (!offBelow && top !== lastTop && waits < KEEPER_MAX_WAITS) { lastTop = top; waits++; timer = view?.setTimeout?.(check, KEEPER_DELAY_MS); return; }
      const raw = keeperDelta(item.getBoundingClientRect(), keeperBand(scroller.getBoundingClientRect(), Number(view?.innerHeight) || 0));
      const delta = library ? raw : gamePageDelta(item.getBoundingClientRect(), scroller.getBoundingClientRect(), Number(view?.innerHeight) || 0);
      if (delta) {
        try { scroller.scrollBy({ top: delta, behavior: corrections > 0 || offBelow ? "auto" : "smooth" }); } catch { scroller.scrollTop = top + delta; }
        count?.("library-keeper-scroll");
        if (corrections++ < KEEPER_MAX_CORRECTIONS - 1) { waits = 0; lastTop = NaN; timer = view?.setTimeout?.(check, KEEPER_DELAY_MS); }
      }
    } catch { /* Steam's own scrolling stands. */ }
    finally { count?.("library-keeper", (typeof view?.performance?.now === "function" ? view.performance.now() : Date.now()) - started); }
  };
  const schedule = (event?: any) => {
    const priorStart = startTop;
    waits = 0; lastTop = NaN; corrections = 0; startTop = NaN;
    // 3.4.25 (AH4): the scroll position at the focus move (see check).
    try {
      const focusin = event?.type === "focusin";
      const target: any = focusin ? event.target : focusedIn(doc);
      const found: any = target?.closest?.(`[${KEEPER_SCROLLER_ATTRIBUTE}]`) ?? (target && onGamePage(doc) ? scrollingAncestor(target, view) : undefined);
      if (found) { lastTop = Number(found.scrollTop) || 0; startTop = lastTop; }
      if (!focusin && target && target === movedTo && Number.isFinite(priorStart)) startTop = Math.min(priorStart, Number.isFinite(startTop) ? startTop : priorStart);
      if (focusin) movedTo = target;
    } catch { /* Read at the first check. */ }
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
