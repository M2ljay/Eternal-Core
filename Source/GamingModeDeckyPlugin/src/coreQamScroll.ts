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

