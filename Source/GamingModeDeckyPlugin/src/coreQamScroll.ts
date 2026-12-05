// Eternal Core 3.3.18: Quick Access > Core is never left scrolled sideways (snapshots 20261202-125405/125412/125447:
// with focus on a row inside an open section the tab's whole column was shifted left, its first letters cut). The
// cause was CSS (Steam's fields' negative right margin, ControlCenter.tsx); this is the backstop. Self-contained:
// tests/coreQamScroll.test.mjs loads it alone.
// Core's tab content and every ancestor up to `levels` up is held at scrollLeft 0, now and
// on each of its scroll events. Answers the undo.
export function pinScrollLeft(element: any, levels = 6): () => void {
  const undo: Array<() => void> = [];
  let node = element;
  for (let depth = 0; node && depth <= levels; depth++, node = node.parentElement) {
    const target = node;
    const reset = () => { try { if (target.scrollLeft !== 0) target.scrollLeft = 0; } catch { /* Detached. */ } };
    reset();
    try { target.addEventListener("scroll", reset, { passive: true }); undo.push(() => target.removeEventListener("scroll", reset)); } catch { /* Not an element. */ }
  }
  return () => { for (const stop of undo) { try { stop(); } catch { /* Gone. */ } } };
}


// 3.4.6 (queue 20: Quick Access > Core scrolled again once focus moved past the volume slider, a 3.4.5 regression): the
// Quick panel fits on one screen (coreQuickPanel.ts), but the tab's own bottom padding and Steam's slider row (its
// notches and value under the track, taller than the 3.4.3 estimate) left the column a few pixels taller than Steam's
// scroller, so Steam's scroll-into-view moved the whole panel up for every row below the slider and the column was no
// longer the fixed panel 3.4.3 made. The padding is gone (ControlCenter.tsx) and, as long as the panel itself fits in
// the scroller, the scroller is held at its top: only a panel really taller than the screen (a very large UI scale)
// scrolls, so no row is ever out of reach.
export const QUICK_PANEL_SELECTOR = "[data-core-quick-panel]";
// Whether a panel whose bottom edge sits `panelBottom` px below the scroller's content top fits in `clientHeight`.
export function quickPanelFits(panelBottom: number, clientHeight: number, slack = 1): boolean {
  return Number.isFinite(panelBottom) && Number.isFinite(clientHeight) && clientHeight > 0 && panelBottom <= clientHeight + slack;
}
export function holdTopWhileFits(element: any, levels = 10, selector = QUICK_PANEL_SELECTOR): () => void {
  const undo: Array<() => void> = [];
  let node = element?.parentElement;
  for (let depth = 0; node && depth <= levels; depth++, node = node.parentElement) {
    const target = node;
    const hold = () => {
      try {
        if (!(Number(target.scrollTop) > 0)) return;
        const panel = element.querySelector?.(selector);
        if (!panel) return;
        const bottom = panel.getBoundingClientRect().bottom - target.getBoundingClientRect().top + Number(target.scrollTop);
        if (quickPanelFits(bottom, Number(target.clientHeight))) target.scrollTop = 0;
      } catch { /* Detached. */ }
    };
    hold();
    try { target.addEventListener("scroll", hold, { passive: true }); undo.push(() => target.removeEventListener("scroll", hold)); } catch { /* Not an element. */ }
  }
  return () => { for (const stop of undo) { try { stop(); } catch { /* Gone. */ } } };
}
