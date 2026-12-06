// Eternal Core 3.4.19 (W1, Vonn's photo of the UI Tour results on the TV: the header and the first rows ran off the top,
// the buttons crowded the bottom): the results dialog fits Big Picture's 1348 x 758 safe area. Pure and import-free:
// CoreUiTourPanel.tsx builds its sheet from these numbers and measures the dialog with them; tests/core3419.test.mjs
// proves the layout fits at 1348 x 758 with them.
//
// The layout, top to bottom: the header (title, then the folder line, at most two lines), the summary chips, the list
// (the only part that grows and shrinks, it scrolls inside), then Open folder and Close. Everything but the list has a
// fixed height, so the list takes what is left and the buttons always stay on screen.

// Big Picture's layout size on the owner's 1080p TV (logical pixels; coreQuickPanel.ts BIG_PICTURE_TV).
export const TOUR_SAFE_AREA = { width: 1348, height: 758 } as const;
// The clear margin kept between the dialog and the window's top and bottom edges.
export const RESULTS_MARGIN_PX = 24;
export const RESULTS_LAYOUT = {
  padTopPx: 20, padBottomPx: 18, padSidePx: 28, borderPx: 1,
  titlePx: 22, titleLine: 1.2, titleGapPx: 4,
  subPx: 13, subLine: 1.4, subLines: 2, subGapPx: 10,
  chipPx: 24, chipGapPx: 12,
  rowPx: 40, rowGapPx: 2, listGapPx: 12,
  buttonPx: 40, buttonGapPx: 6, buttons: 2,
} as const;
// The fewest rows the list must show at the safe area's height.
export const RESULTS_MIN_ROWS = 8;

// Everything but the list, in CSS pixels.
export function resultsChromePx(layout: typeof RESULTS_LAYOUT = RESULTS_LAYOUT): number {
  const l = layout;
  return l.padTopPx + l.padBottomPx + 2 * l.borderPx
    + l.titlePx * l.titleLine + l.titleGapPx
    + l.subPx * l.subLine * l.subLines + l.subGapPx
    + l.chipPx + l.chipGapPx
    + l.listGapPx
    + l.buttons * l.buttonPx + (l.buttons - 1) * l.buttonGapPx;
}
// How many whole rows the list shows in a window `height` pixels tall.
export function resultsVisibleRows(height: number, layout: typeof RESULTS_LAYOUT = RESULTS_LAYOUT): number {
  const list = height - 2 * RESULTS_MARGIN_PX - resultsChromePx(layout);
  return list <= 0 ? 0 : Math.floor((list + layout.rowGapPx) / (layout.rowPx + layout.rowGapPx));
}

// The measurement step: from where the dialog is now (its rect in the window's pixels), the max-height (in the dialog's
// own CSS pixels: `scale` is rect height / offsetHeight, for a zoomed or scaled modal) that keeps it inside the window
// with RESULTS_MARGIN_PX clear above and below. `current` is the max-height set so far (undefined: none yet). The first
// step asks for the whole room; later steps take off whatever still pokes out at either edge (a modal that is not
// centred), and never grow past the room. Never less than `floor`.
export type ResultsMeasure = { top: number; bottom: number; viewportHeight: number; scale: number };
export function nextResultsMaxHeight(current: number | undefined, measure: ResultsMeasure, floor = 160): number {
  const scale = Number.isFinite(measure.scale) && measure.scale > 0 ? measure.scale : 1;
  const vh = Number(measure.viewportHeight) || TOUR_SAFE_AREA.height;
  const room = (vh - 2 * RESULTS_MARGIN_PX) / scale;
  let next = current === undefined ? room : Math.min(current, room);
  const over = Math.max(0, measure.bottom - (vh - RESULTS_MARGIN_PX)) + Math.max(0, RESULTS_MARGIN_PX - measure.top);
  const height = (measure.bottom - measure.top) / scale;
  if (over > 0 && current !== undefined) next = Math.min(next, height - over / scale);
  return Math.max(floor, Math.floor(next));
}
// Whether a dialog at this rect sits inside the window with the margin clear (the probe the results page logs).
export function resultsFits(measure: { top: number; bottom: number; viewportHeight: number }): boolean {
  return measure.top >= RESULTS_MARGIN_PX - 1 && measure.bottom <= measure.viewportHeight - RESULTS_MARGIN_PX + 1;
}
