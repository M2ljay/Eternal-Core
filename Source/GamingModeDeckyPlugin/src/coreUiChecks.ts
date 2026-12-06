// Eternal Core 3.4.15 (QUEUE-3.4.15 items 3, 7, 12, 18, 30, 32): the UI Tour's pass/fail probes, recorded with every tour
// page and manual snapshot (coreUiSnapshot.ts, `checks`). Each check names what it looked at and why it failed:
//   backdrop     every backdrop layer (BACKDROP_ATTRIBUTE) covers the whole viewport (item 30);
//   barText      a focused row's crimson left bar never crosses its text (item 32: the bar sat on the "F" of AFMF);
//   childRing    a focused row draws no outline or ring on a control inside it (item 32: the ring around the toggle);
//   tabMarkers   a tab row shows exactly one crimson marker, and no tab more than one (items 6, 12);
//   coverClip    a focused cover is fully visible, nothing clips it (item 7: the lifted cover cut flat at the top);
//   wideFocus    no container wider than about 60% of the viewport takes focus styling (item 18).
// The geometry is pure (tests/core3415.test.mjs); the readers take the DOM and a window.

export type Rect = { left: number; top: number; right: number; bottom: number };
export type CheckResult = { id: string; ok: boolean; why?: string; where?: string };

export const WIDE_FOCUS_SHARE = 0.6;
const CRIMSON = /(224,\s*49,\s*74|#E0314A)/i;
// The left bar's place inside a row (coreFocus.ts CORE_FOCUS.edge: 6 px in, 3 px wide).
export const BAR_INSET_PX = 6, BAR_WIDTH_PX = 3;

export const intersects = (a: Rect, b: Rect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
export function barRect(row: Rect): Rect {
  return { left: row.left + BAR_INSET_PX, right: row.left + BAR_INSET_PX + BAR_WIDTH_PX, top: row.top, bottom: row.bottom };
}
// The bar crosses text when any text box overlaps it.
export function barCrossesText(row: Rect, texts: Rect[]): boolean {
  const bar = barRect(row);
  return texts.some(text => text.right > text.left && intersects(bar, text));
}
export function coversViewport(rect: Rect, width: number, height: number, slack = 1): boolean {
  return rect.left <= slack && rect.top <= slack && rect.right >= width - slack && rect.bottom >= height - slack;
}
// A row's own background draws the left bar (the standard's radial caps at x 7.5 px), not the line underneath.
export const drawsLeftBar = (backgroundImage: unknown) => typeof backgroundImage === "string" && CRIMSON.test(backgroundImage) && /circle at 7\.5px/.test(backgroundImage);
export const drawsLine = (backgroundImage: unknown) => typeof backgroundImage === "string" && CRIMSON.test(backgroundImage) && /calc\(100% - 5\.5px\)/.test(backgroundImage);
export const ringed = (style: any) => !!style && ((style.outlineStyle && style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) || CRIMSON.test(String(style.boxShadow ?? "")));
// Takes focus styling: a fill other than clear, or Core's bar or line.
export const showsFocus = (style: any) => !!style && (drawsLeftBar(style.backgroundImage) || drawsLine(style.backgroundImage) || /75,\s*84,\s*93/.test(String(style.backgroundColor ?? "")));

const rect = (element: any): Rect | undefined => { try { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; } catch { return undefined; } };
const label = (element: any) => { try { return `${String(element.tagName ?? "").toLowerCase()}${element.className && typeof element.className === "string" ? "." + element.className.split(/\s+/).slice(0, 2).join(".") : ""}`.slice(0, 80); } catch { return "?"; } };

function textRects(element: any): Rect[] {
  const out: Rect[] = [];
  try {
    const doc = element.ownerDocument;
    const walker = doc.createTreeWalker(element, 4 /* SHOW_TEXT */);
    for (let node = walker.nextNode(), n = 0; node && n < 40; node = walker.nextNode(), n++) {
      if (!String(node.textContent ?? "").trim()) continue;
      const range = doc.createRange(); range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects() as ArrayLike<any>)) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  } catch { /* No text read. */ }
  return out;
}

// The checks on one element drawn focused (a probe, or the element that has Steam's focus now).
export function checkFocused(element: any, view: any): CheckResult[] {
  const out: CheckResult[] = [];
  const style = (() => { try { return view.getComputedStyle(element); } catch { return undefined; } })();
  const box = rect(element);
  if (!style || !box) return out;
  const width = Number(view.innerWidth) || 0;
  if (width > 0 && box.right - box.left > width * WIDE_FOCUS_SHARE && showsFocus(style) && element.querySelector?.(".Focusable,button,[tabindex]"))
    out.push({ id: "wideFocus", ok: false, why: `a container ${Math.round(box.right - box.left)} px wide takes focus styling`, where: label(element) });
  else out.push({ id: "wideFocus", ok: true });
  if (drawsLeftBar(style.backgroundImage)) {
    const crossed = barCrossesText(box, textRects(element));
    out.push(crossed ? { id: "barText", ok: false, why: "the left bar crosses the row's text", where: label(element) } : { id: "barText", ok: true });
    let ring: any;
    try { ring = Array.from(element.querySelectorAll("*") as ArrayLike<any>).slice(0, 80).find(child => { try { return ringed(view.getComputedStyle(child)); } catch { return false; } }); } catch { ring = undefined; }
    out.push(ring ? { id: "childRing", ok: false, why: "a control inside the focused row draws a ring", where: label(ring) } : { id: "childRing", ok: true });
  }
  return out;
}

// Every backdrop layer on screen covers the viewport.
export function checkBackdrops(doc: any, attribute = "data-core-backdrop"): CheckResult[] {
  const view = doc?.defaultView;
  const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
  const out: CheckResult[] = [];
  let layers: any[] = [];
  try { layers = Array.from(doc.querySelectorAll(`[${attribute}]`)).slice(0, 12); } catch { layers = []; }
  for (const layer of layers) {
    const r = rect(layer);
    if (!r || r.right - r.left <= 0) continue;
    out.push(coversViewport(r, width, height) ? { id: "backdrop", ok: true, where: layer.getAttribute(attribute) }
      : { id: "backdrop", ok: false, why: `rect ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} is not the ${width}x${height} viewport`, where: layer.getAttribute(attribute) });
  }
  return out;
}

// How many crimson markers a tab shows: its plate's line, its label's ::after marker.
export function tabMarkerCount(tab: any, view: any, title?: string): number {
  let count = 0;
  const parts = [tab, ...(title ? Array.from(tab.querySelectorAll?.(title) ?? []) : [])];
  for (const part of parts) {
    try { if (drawsLine(view.getComputedStyle(part).backgroundImage)) count++; } catch { /* Next. */ }
    try { const after = view.getComputedStyle(part, "::after"); if (after && after.content !== "none" && Number(after.opacity) > 0 && after.display !== "none" && CRIMSON.test(String(after.backgroundColor))) count++; } catch { /* Next. */ }
  }
  return count;
}
export function checkTabRows(doc: any, rowSelector: string | undefined, tabSelector: string | undefined, title?: string): CheckResult[] {
  if (!rowSelector || !tabSelector) return [];
  const view = doc?.defaultView;
  const out: CheckResult[] = [];
  let rows: any[] = [];
  try { rows = Array.from(doc.querySelectorAll(rowSelector)).slice(0, 4); } catch { rows = []; }
  for (const row of rows) {
    const counts = (Array.from(row.querySelectorAll(tabSelector)) as any[]).slice(0, 30).map(tab => tabMarkerCount(tab, view, title));
    if (!counts.length) continue;
    const total = counts.reduce((sum, n) => sum + n, 0);
    out.push(total === 1 && counts.every(n => n <= 1) ? { id: "tabMarkers", ok: true } : { id: "tabMarkers", ok: false, why: `${total} markers in the row (per tab: ${counts.join(" ")})`, where: label(row) });
  }
  return out;
}

// A focused cover is fully visible: no ancestor clips it.
export function checkCoverClip(cover: any, view: any): CheckResult {
  const box = rect(cover);
  if (!box) return { id: "coverClip", ok: true };
  for (let current = cover.parentElement, depth = 0; current && depth < 30; current = current.parentElement, depth++) {
    let computed: any;
    try { computed = view.getComputedStyle(current); } catch { computed = undefined; }
    if (String(computed?.overflowX ?? "visible") === "visible" && String(computed?.overflowY ?? "visible") === "visible") continue;
    const clip = rect(current);
    if (!clip) continue;
    if (box.top < clip.top - 0.5 || box.left < clip.left - 0.5 || box.right > clip.right + 0.5 || box.bottom > clip.bottom + 0.5)
      return { id: "coverClip", ok: false, why: `cut by ${label(current)} (${Math.round(Math.max(0, clip.top - box.top))} px at the top)`, where: label(cover) };
  }
  return { id: "coverClip", ok: true };
}

// One page's checks: the backdrops, the tab rows, and the element with Steam's focus now (and, if it is a cover, its clip).
export function pageChecks(doc: any, dom: { tabRow?: string; tab?: string; tabTitle?: string; capsule?: string }): CheckResult[] {
  const view = doc?.defaultView;
  const out: CheckResult[] = [...checkBackdrops(doc), ...checkTabRows(doc, dom.tabRow, dom.tab, dom.tabTitle)];
  let focused: any;
  try { focused = Array.from(doc.querySelectorAll(".gpfocus")).pop(); } catch { focused = undefined; }
  if (focused && view) {
    out.push(...checkFocused(focused, view));
    const cover = dom.capsule ? (focused.matches?.(dom.capsule) ? focused : focused.querySelector?.(dom.capsule)) : undefined;
    if (cover || focused.matches?.(".core-tile,.core-favorite,.core-ctile")) out.push(checkCoverClip(cover ?? focused, view));
  }
  return out;
}
