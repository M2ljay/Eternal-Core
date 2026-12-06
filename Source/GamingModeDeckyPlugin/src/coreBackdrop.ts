// Eternal Core 3.4.15 (QUEUE-3.4.15 items 9 and 30, TV photos: a dark band across the top above Home's tinted art, and
// the ROM page's bottom tint short of the screen's edges): every backdrop layer (a page's art, its tint, its Starfield)
// is full-bleed: it covers the whole viewport, behind the top bar, whatever box its page starts in. A page whose own box
// starts below the top or right of the left edge (Steam's route wrappers pad it) gets the gap back as negative insets.
//
// BACKDROP_ATTRIBUTE marks a backdrop layer; the UI Tour's probe (coreUiSnapshot.ts) checks that each marked layer's rect
// equals the viewport. Pure apart from useFullBleed (React, the DOM): tests load it alone.

export const BACKDROP_ATTRIBUTE = "data-core-backdrop";
export const BLEED_TOP_VAR = "--core-bleed-top";
export const BLEED_LEFT_VAR = "--core-bleed-left";
export const BLEED_RIGHT_VAR = "--core-bleed-right";

export type Box = { top: number; left: number; right: number; width: number; height: number };

// How far the page's box sits inside the viewport at scroll 0 (top, left, right), never negative, rounded to the pixel.
export function bleedInsets(box: Box, scrollTop: number, viewport: { width: number; height: number }): { top: number; left: number; right: number } {
  const clean = (value: number) => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0);
  return {
    top: clean(box.top + (Number.isFinite(scrollTop) ? scrollTop : 0)),
    left: clean(box.left),
    right: clean(viewport.width - box.right),
  };
}

// The CSS a backdrop layer takes inside a positioned page box: the viewport's size, moved out by the insets.
export const FULL_BLEED_CSS = `top:calc(-1 * var(${BLEED_TOP_VAR}, 0px));left:calc(-1 * var(${BLEED_LEFT_VAR}, 0px));right:calc(-1 * var(${BLEED_RIGHT_VAR}, 0px));` +
  `width:auto;height:calc(100vh + var(${BLEED_TOP_VAR}, 0px))`;

// The probe's test: a backdrop rect equals the viewport (within a pixel), or starts above it and still covers it.
export function coversViewport(rect: { top: number; left: number; right: number; bottom: number }, viewport: { width: number; height: number }, slack = 1): boolean {
  return rect.top <= slack && rect.left <= slack && rect.right >= viewport.width - slack && rect.bottom >= Math.min(viewport.height, rect.top + viewport.height) - slack;
}

function scrollParentTop(element: HTMLElement): number {
  let node: HTMLElement | null = element.parentElement;
  for (let depth = 0; node && depth < 40; depth++, node = node.parentElement) {
    try {
      const overflow = node.ownerDocument?.defaultView?.getComputedStyle(node).overflowY ?? "";
      if (/(auto|scroll)/.test(overflow) && node.scrollHeight > node.clientHeight) return node.scrollTop;
    } catch { return 0; }
  }
  return 0;
}

// Writes the insets on the page box `element` (and again on resize and after Steam's late layout passes).
export function applyFullBleed(element: HTMLElement | null | undefined): void {
  if (!element) return;
  try {
    const view = element.ownerDocument?.defaultView;
    if (!view) return;
    const rect = element.getBoundingClientRect();
    const insets = bleedInsets(rect, scrollParentTop(element), { width: view.innerWidth, height: view.innerHeight });
    element.style.setProperty(BLEED_TOP_VAR, `${insets.top}px`);
    element.style.setProperty(BLEED_LEFT_VAR, `${insets.left}px`);
    element.style.setProperty(BLEED_RIGHT_VAR, `${insets.right}px`);
  } catch { /* The layer keeps the page box's size. */ }
}

export function watchFullBleed(element: HTMLElement | null | undefined): () => void {
  if (!element) return () => {};
  const view = element.ownerDocument?.defaultView;
  const apply = () => applyFullBleed(element);
  apply();
  const timers = [60, 250, 800].map(delay => view?.setTimeout(apply, delay));
  view?.addEventListener("resize", apply);
  return () => { for (const timer of timers) if (timer !== undefined) view?.clearTimeout(timer); view?.removeEventListener("resize", apply); };
}
