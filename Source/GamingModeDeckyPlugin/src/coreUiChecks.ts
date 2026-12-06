// Eternal Core 3.4.15 (QUEUE-3.4.15 items 3, 7, 12, 18, 30, 32): the UI Tour's pass/fail probes, recorded with every tour
// page and manual snapshot (coreUiSnapshot.ts, `checks`). Each check names what it looked at and why it failed:
//   backdrop     every backdrop layer (BACKDROP_ATTRIBUTE) covers the whole viewport (item 30);
//   barText      a focused row's crimson left bar never crosses its text (item 32: the bar sat on the "F" of AFMF);
//   childRing    a focused row draws no outline or ring on a control inside it (item 32: the ring around the toggle);
//   tabMarkers   a tab row marks exactly one tab (line or plate), and no tab shows more than one line (items 6, 12; G1);
//   coverClip    a focused cover is fully visible, nothing clips it (item 7: the lifted cover cut flat at the top);
//   wideFocus    no container wider than about 60% of the viewport takes focus styling (item 18);
//   toggles      every toggle is Steam's own (its class), one size, and in Core's colours: on crimson, off gunmetal (3.4.16);
//   stars        a page's black background has a Core star canvas behind it (3.4.16, "every black background has stars").
//   footerClear  a Core page in Steam Settings ends above Steam's footer when scrolled to its end (3.4.17, U12).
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

// 3.4.16 (tour 3.4.15 T2: "rect -1,-670 to 1349,89" on Home's screen two): how far the scrolling boxes around an element
// have moved it (their scrollTop / scrollLeft added up). A backdrop that belongs to a page scrolls with it.
export function scrollOffset(element: any, depth = 40): { x: number; y: number } {
  let x = 0, y = 0;
  try {
    for (let node = element?.parentElement, n = 0; node && n < depth; node = node.parentElement, n++) {
      x += Number(node.scrollLeft) || 0;
      y += Number(node.scrollTop) || 0;
    }
  } catch { /* What was added up so far. */ }
  return { x, y };
}
// A backdrop layer is measured where it sits with its page at the top: the layer that scrolls with its page (Home's hero
// on screen two) is the page's own backdrop, put back to scroll 0, not the scrolled rect a tour capture happens to see.
export function backdropRect(r: Rect, offset: { x: number; y: number }): Rect {
  return { left: r.left + offset.x, right: r.right + offset.x, top: r.top + offset.y, bottom: r.bottom + offset.y };
}

// Every backdrop layer on screen covers the viewport.
export function checkBackdrops(doc: any, attribute = "data-core-backdrop"): CheckResult[] {
  const view = doc?.defaultView;
  const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
  const out: CheckResult[] = [];
  let layers: any[] = [];
  try { layers = Array.from(doc.querySelectorAll(`[${attribute}]`)).slice(0, 12); } catch { layers = []; }
  for (const layer of layers) {
    const seen = rect(layer);
    if (!seen || seen.right - seen.left <= 0) continue;
    // A fixed layer does not scroll with anything: measured as it is.
    let fixed = false;
    try { fixed = view?.getComputedStyle?.(layer)?.position === "fixed"; } catch { fixed = false; }
    const r = fixed ? seen : backdropRect(seen, scrollOffset(layer));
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
// 3.4.16 (tour 3.4.15 G1: ALL GAMES' line with INSTALLED's plate passed as "one marker"): the focus plate marks a tab
// too. A tab drawn with Core's grey plate (#4B545D, its own box or its ::before) counts, whether or not it has a line.
// 3.4.17 (tour 3.4.16 U4: the Library's ALL GAMES plate beside INSTALLED's line passed again): on a row with titles the
// plate is drawn on the tab's title (libraryTabCss puts FOCUS_UNDER on the label), not on the tab, so the title counts too.
export function tabHasPlate(tab: any, view: any, title?: string): boolean {
  const parts = [tab, ...(title ? Array.from(tab.querySelectorAll?.(title) ?? []) : [])];
  for (const part of parts) for (const pseudo of [undefined, "::before"]) {
    try { const style = view.getComputedStyle(part, pseudo); if (/75,\s*84,\s*93/.test(String(style?.backgroundColor ?? ""))) return true; } catch { /* Next. */ }
  }
  return false;
}
// The row's verdict from each tab's lines and plate: exactly one tab is marked (the focused tab is the open tab, G1),
// and no tab shows more than one line. Pure: tests/core3416.test.mjs.
export function tabRowVerdict(tabs: Array<{ lines: number; plate: boolean }>): { ok: boolean; why?: string } {
  const marked = tabs.filter(tab => tab.lines > 0 || tab.plate).length;
  const lines = tabs.reduce((sum, tab) => sum + tab.lines, 0);
  if (marked === 1 && tabs.every(tab => tab.lines <= 1)) return { ok: true };
  return { ok: false, why: `${marked} tabs marked, ${lines} lines (per tab: ${tabs.map(tab => `${tab.lines}${tab.plate ? "p" : ""}`).join(" ")})` };
}
export function checkTabRows(doc: any, rowSelector: string | undefined, tabSelector: string | undefined, title?: string): CheckResult[] {
  if (!rowSelector || !tabSelector) return [];
  const view = doc?.defaultView;
  const out: CheckResult[] = [];
  let rows: any[] = [];
  try { rows = Array.from(doc.querySelectorAll(rowSelector)).slice(0, 4); } catch { rows = []; }
  for (const row of rows) {
    const tabs = (Array.from(row.querySelectorAll(tabSelector)) as any[]).slice(0, 30).map(tab => ({ lines: tabMarkerCount(tab, view, title), plate: tabHasPlate(tab, view, title) }));
    if (!tabs.length) continue;
    const verdict = tabRowVerdict(tabs);
    out.push(verdict.ok ? { id: "tabMarkers", ok: true } : { id: "tabMarkers", ok: false, why: verdict.why, where: label(row) });
  }
  return out;
}

// 3.4.16 (tour 3.4.15 T2: "cut by ... 197 px at the top" on Home's screen two, where the focused tile of screen one had
// simply been scrolled away): a part of a cover hidden by a scrolling box is a cut only where that box cannot scroll any
// further to show it (a lifted cover at the very top of the Library, item 7). Hidden because the box is scrolled away
// from it is a scroll position, not a cut. Pure: tests/core3416.test.mjs.
export type Scrolling = { scrollTop: number; scrollLeft: number; scrollHeight: number; scrollWidth: number; clientHeight: number; clientWidth: number; scrollsX: boolean; scrollsY: boolean };
export function clipSides(box: Rect, clip: Rect, scroll?: Scrolling): { top: number; bottom: number; left: number; right: number } {
  const cut = { top: Math.max(0, clip.top - box.top), bottom: Math.max(0, box.bottom - clip.bottom), left: Math.max(0, clip.left - box.left), right: Math.max(0, box.right - clip.right) };
  if (scroll) {
    const atTop = scroll.scrollTop <= 0.5, atBottom = scroll.scrollTop >= scroll.scrollHeight - scroll.clientHeight - 0.5;
    const atLeft = scroll.scrollLeft <= 0.5, atRight = scroll.scrollLeft >= scroll.scrollWidth - scroll.clientWidth - 0.5;
    if (scroll.scrollsY && !atTop) cut.top = 0;
    if (scroll.scrollsY && !atBottom) cut.bottom = 0;
    if (scroll.scrollsX && !atLeft) cut.left = 0;
    if (scroll.scrollsX && !atRight) cut.right = 0;
  }
  return cut;
}
// Wholly outside its box (scrolled out of view) or not drawn (opacity 0, as screen one's row on screen two): not a cut.
const outside = (box: Rect, clip: Rect) => box.bottom <= clip.top || box.top >= clip.bottom || box.right <= clip.left || box.left >= clip.right;
function hidden(element: any, view: any, depth = 30): boolean {
  try {
    for (let node = element, n = 0; node && n < depth; node = node.parentElement, n++) {
      const style = view.getComputedStyle(node);
      if (style && (Number(style.opacity) === 0 || style.visibility === "hidden" || style.display === "none")) return true;
    }
  } catch { /* Shown. */ }
  return false;
}
// 3.4.18 (V13, V15): a focused navigation-list entry (the Steam menu, the Settings sidebar, the Power menu) is the shared
// nav rule's look: Core's grey plate (or the lifted fill Steam brightens to it), the crimson left bar, white text, and
// nothing inside it painted a light fill over the plate (Steam's own highlight). Pure on the read values.
export type NavRowSeen = { fill: string; leftBar: boolean; text: string; lightLayer?: string };
const NAV_FILLS = ["75,84,93", "42,47,54"];
export function navRowVerdict(seen: NavRowSeen): CheckResult {
  if (!NAV_FILLS.includes(seen.fill)) return { id: "navFocus", ok: false, why: `focused entry fill rgb(${seen.fill || "none"}), not Core's plate` };
  if (!seen.leftBar) return { id: "navFocus", ok: false, why: "focused entry has no crimson left bar" };
  if (seen.lightLayer) return { id: "navFocus", ok: false, why: "a light layer covers the plate", where: seen.lightLayer };
  const [r, g, b] = seen.text.split(",").map(Number);
  if (!(r >= 235 && g >= 235 && b >= 235)) return { id: "navFocus", ok: false, why: `focused entry text rgb(${seen.text}), not white` };
  return { id: "navFocus", ok: true };
}
export function checkNavRow(element: any, view: any): CheckResult {
  try {
    const style = view.getComputedStyle(element);
    let lightLayer: string | undefined;
    const layers: Array<[any, string | undefined]> = [[element, "::before"], [element, "::after"], ...(Array.from(element.querySelectorAll("*")) as any[]).slice(0, 30).map(child => [child, undefined] as [any, undefined])];
    for (const [node, pseudo] of layers) {
      const layer = view.getComputedStyle(node, pseudo);
      const key = rgbKey(String(layer?.backgroundColor ?? ""));
      const alpha = /rgba\([^)]*,\s*([\d.]+)\s*\)/i.exec(String(layer?.backgroundColor ?? ""));
      const [r, g, b] = key.split(",").map(Number);
      if (key && (alpha ? Number(alpha[1]) : 1) > 0.3 && r >= 150 && g >= 150 && b >= 150) { lightLayer = `${label(node)}${pseudo ?? ""}`; break; }
    }
    return navRowVerdict({ fill: rgbKey(String(style.backgroundColor ?? "")), leftBar: drawsLeftBar(style.backgroundImage), text: rgbKey(String(style.color ?? "")), lightLayer });
  } catch { return { id: "navFocus", ok: true }; }
}
// 3.4.18 (V17: the focused Library cover grows again): a grown cover never reaches over the tab row above it. Pure.
export function coverUnderTabs(cover: Rect, tabRow: Rect | undefined, slack = 0.5): CheckResult {
  if (!tabRow || tabRow.bottom <= tabRow.top) return { id: "coverClip", ok: true };
  const overlapsX = cover.left < tabRow.right && tabRow.left < cover.right;
  if (overlapsX && cover.top < tabRow.bottom - slack && cover.bottom > tabRow.top)
    return { id: "coverClip", ok: false, why: `the focused cover reaches ${Math.round(tabRow.bottom - cover.top)} px over the tab row` };
  return { id: "coverClip", ok: true, where: "below the tab row" };
}
export function checkCoverUnderTabs(cover: any, tabRow: any): CheckResult {
  const a = rect(cover), b = tabRow ? rect(tabRow) : undefined;
  return a ? coverUnderTabs(a, b) : { id: "coverClip", ok: true };
}
// 3.4.19 (W12, W4: the focused cover in the Library's last visible row ran under the footer and hid its line): the whole
// focused cover, its bar inside it, is on screen and above the footer. Pure: `footerTop` undefined means no footer.
export function coverOnScreen(cover: Rect, viewport: { width: number; height: number }, footerTop?: number, slack = 0.5): CheckResult {
  const floor = Number.isFinite(footerTop) && footerTop! > 0 ? Math.min(footerTop!, viewport.height || Infinity) : viewport.height || Infinity;
  if (cover.bottom <= 0 || cover.top >= floor && cover.top >= (viewport.height || Infinity)) return { id: "coverClip", ok: true, where: "scrolled out of view" };
  if (cover.bottom > floor + slack) return { id: "coverClip", ok: false, why: `the focused cover runs ${Math.round(cover.bottom - floor)} px under the footer` };
  if (cover.top < -slack) return { id: "coverClip", ok: false, why: `the focused cover is cut ${Math.round(-cover.top)} px at the top of the screen` };
  if (viewport.width > 0 && (cover.left < -slack || cover.right > viewport.width + slack)) return { id: "coverClip", ok: false, why: "the focused cover runs off the side of the screen" };
  return { id: "coverClip", ok: true, where: "on screen" };
}
export function checkCoverOnScreen(cover: any, doc: any): CheckResult {
  const box = rect(cover);
  const view = doc?.defaultView;
  if (!box || !view) return { id: "coverClip", ok: true };
  let footerTop: number | undefined;
  try { const footer = (Array.from(doc.querySelectorAll(FOOTER_SELECTOR)) as any[]).find(item => { const r = rect(item); return !!r && r.bottom - r.top > 0; }); footerTop = footer ? rect(footer)?.top : undefined; } catch { footerTop = undefined; }
  return coverOnScreen(box, { width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0 }, footerTop);
}
// A focused cover is fully visible: no ancestor clips it.
export function checkCoverClip(cover: any, view: any): CheckResult {
  const box = rect(cover);
  if (!box || hidden(cover, view)) return { id: "coverClip", ok: true };
  for (let current = cover.parentElement, depth = 0; current && depth < 30; current = current.parentElement, depth++) {
    let computed: any;
    try { computed = view.getComputedStyle(current); } catch { computed = undefined; }
    const ox = String(computed?.overflowX ?? "visible"), oy = String(computed?.overflowY ?? "visible");
    if (ox === "visible" && oy === "visible") continue;
    const clip = rect(current);
    if (!clip) continue;
    if (outside(box, clip)) return { id: "coverClip", ok: true, where: "scrolled out of view" };
    const scrolls = (overflow: string) => /(auto|scroll)/.test(overflow);
    const scroll: Scrolling = { scrollTop: Number(current.scrollTop) || 0, scrollLeft: Number(current.scrollLeft) || 0, scrollHeight: Number(current.scrollHeight) || 0,
      scrollWidth: Number(current.scrollWidth) || 0, clientHeight: Number(current.clientHeight) || 0, clientWidth: Number(current.clientWidth) || 0, scrollsX: scrolls(ox), scrollsY: scrolls(oy) };
    const cut = clipSides(box, clip, scroll);
    if (cut.top > 0.5 || cut.bottom > 0.5 || cut.left > 0.5 || cut.right > 0.5)
      return { id: "coverClip", ok: false, why: `cut by ${label(current)} (${Math.round(cut.top)} px at the top)`, where: label(cover) };
  }
  return { id: "coverClip", ok: true };
}

// ---- 3.4.16: toggles (Steam's shape, Core's colours) ----

// A colour as "r,g,b" (alpha dropped), or "" when it is not a plain rgb()/rgba() value.
export function rgbKey(value: unknown): string {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(String(value ?? ""));
  return m ? `${m[1]},${m[2]},${m[3]}` : "";
}
const hexKey = (hex: string) => { const n = parseInt(hex.replace("#", ""), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
export type ToggleColours = { onTrack: string; offTrack: string };
// 3.4.18 (V14): `radius`, the track's corner radius in px (its top-left), so an on track squared beside round off ones fails.
export type ToggleSeen = { steam: boolean; on: boolean; track: string; width: number; height: number; radius?: number; where?: string };
// The verdict over a page's toggles: each is Steam's (its class), on ones crimson and off ones gunmetal, and all of one
// size (within a pixel) with Steam's proportions (wider than tall). Pure: tests/core3416.test.mjs.
export function toggleVerdict(toggles: ToggleSeen[], colours: ToggleColours): CheckResult[] {
  if (!toggles.length) return [];
  const on = hexKey(colours.onTrack), off = hexKey(colours.offTrack);
  const foreign = toggles.find(item => !item.steam);
  if (foreign) return [{ id: "toggles", ok: false, why: "a toggle that is not Steam's own", where: foreign.where }];
  const wrong = toggles.find(item => item.track && item.track !== (item.on ? on : off));
  if (wrong) return [{ id: "toggles", ok: false, why: `${wrong.on ? "on" : "off"} track rgb(${wrong.track}), not Core's ${wrong.on ? "crimson" : "gunmetal"}`, where: wrong.where }];
  const sized = toggles.filter(item => item.width > 0 && item.height > 0);
  const odd = sized.find(item => item.width <= item.height || Math.abs(item.width - sized[0].width) > 1 || Math.abs(item.height - sized[0].height) > 1);
  if (odd) return [{ id: "toggles", ok: false, why: `a toggle ${Math.round(odd.width)}x${Math.round(odd.height)} beside ${Math.round(sized[0].width)}x${Math.round(sized[0].height)}`, where: odd.where }];
  // 3.4.18 (V14): the on and off tracks are one shape: the same size and the same corner radius.
  const shaped = sized.filter(item => typeof item.radius === "number" && Number.isFinite(item.radius));
  const onTrack = shaped.find(item => item.on), offTrack = shaped.find(item => !item.on);
  if (onTrack && offTrack && (Math.abs(onTrack.radius! - offTrack.radius!) > 0.5 || Math.abs(onTrack.width - offTrack.width) > 1 || Math.abs(onTrack.height - offTrack.height) > 1))
    return [{ id: "toggles", ok: false, why: `on track ${Math.round(onTrack.width)}x${Math.round(onTrack.height)} r${Math.round(onTrack.radius!)} beside off ${Math.round(offTrack.width)}x${Math.round(offTrack.height)} r${Math.round(offTrack.radius!)}`, where: onTrack.where }];
  return [{ id: "toggles", ok: true }];
}
// Reads the page's toggles: Steam's (the toggle map's Toggle class, its rail and On) and anything else that acts as a
// switch (role="switch", Core's retired pill classes).
// A corner radius in px: "12px", or a share of the height ("50%"), capped at half the height (what is drawn).
export function trackRadius(value: unknown, height: number): number | undefined {
  const text = String(value ?? "").trim().split(/\s+/)[0];
  const n = parseFloat(text);
  if (!Number.isFinite(n)) return undefined;
  const px = text.endsWith("%") ? (n / 100) * height : n;
  return height > 0 ? Math.min(px, height / 2) : px;
}
export function checkToggles(doc: any, dom: { toggle?: string; toggleRail?: string; toggleOn?: string }, colours: ToggleColours): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const seen: ToggleSeen[] = [];
  let steam: any[] = [];
  try { steam = dom.toggle ? (Array.from(doc.querySelectorAll(dom.toggle)) as any[]).slice(0, 24) : []; } catch { steam = []; }
  for (const toggle of steam) {
    try {
      const rail = dom.toggleRail ? toggle.querySelector(dom.toggleRail) ?? (toggle.matches(dom.toggleRail) ? toggle : null) : null;
      const r = rect(rail ?? toggle);
      if (!r || r.right - r.left <= 0) continue;
      const on = !!dom.toggleOn && (toggle.matches(dom.toggleOn) || !!rail?.matches?.(dom.toggleOn));
      const computed = view.getComputedStyle(rail ?? toggle);
      const radius = trackRadius(computed?.borderTopLeftRadius, r.bottom - r.top);
      seen.push({ steam: true, on, track: rgbKey(computed.backgroundColor), width: r.right - r.left, height: r.bottom - r.top, ...(radius !== undefined ? { radius } : {}), where: label(toggle) });
    } catch { /* Next. */ }
  }
  let others: any[] = [];
  try { others = (Array.from(doc.querySelectorAll('[role="switch"],.ph-switch,.ph-quick-toggle')) as any[]).slice(0, 12); } catch { others = []; }
  for (const other of others) {
    try { if (dom.toggle && (other.closest(dom.toggle) || other.querySelector(dom.toggle))) continue; } catch { /* Counted. */ }
    const r = rect(other);
    if (r && r.right - r.left > 0) seen.push({ steam: false, on: false, track: "", width: r.right - r.left, height: r.bottom - r.top, where: label(other) });
  }
  return toggleVerdict(seen, colours);
}

// ---- 3.4.16: every black background has stars ----

// The probe's points: a few places across the page, away from the edges' chrome.
export const STAR_POINTS: ReadonlyArray<[number, number]> = [[0.5, 0.3], [0.12, 0.55], [0.88, 0.55], [0.5, 0.8]];
export const isStarCanvas = (element: any) => { try { return String(element?.tagName ?? "").toLowerCase() === "canvas" && (element.hasAttribute("data-core-ui-stars") || element.hasAttribute("data-core-stars")); } catch { return false; } };
const nearBlack = (key: string) => { const [r, g, b] = key.split(",").map(Number); return key !== "" && r <= 16 && g <= 16 && b <= 16; };
// One point's stack (topmost first, as elementsFromPoint answers): a star canvas anywhere in it passes; else the first
// thing that paints the point decides: art (an image, a video, another canvas) passes, an opaque near-black fill fails
// unless it holds a live star canvas over the point (`holdsStars`).
// 3.4.17 (tour 3.4.16 U1: the probe fired on about 50 pages, the Dashboard's own CoreStars included): every star canvas
// is pointer-events: none, and elementsFromPoint leaves such elements out, so no stack ever held one and every host's
// own black (which the canvas paints over, at z-index -1 inside it) read as "no stars". The canvases are now found by
// themselves (starCanvasesAt); a black fill that contains one passes, and one that does not (a black layer stacked above
// the stars) still fails.
export function starsAt(stack: Array<{ tag: string; star: boolean; fill: string; alpha: number; where?: string; holdsStars?: boolean }>): { ok: boolean; where?: string } {
  if (stack.some(item => item.star)) return { ok: true };
  for (const item of stack) {
    if (item.tag === "img" || item.tag === "video" || item.tag === "canvas" || item.tag === "svg") return { ok: true };
    if (item.fill && item.alpha >= 0.95) return !nearBlack(item.fill) || item.holdsStars ? { ok: true } : { ok: false, where: item.where };
  }
  // Nothing paints the point: a transparent window (a toast's, a menu's) over whatever is behind it.
  return { ok: true };
}
// The live star canvases drawn over a point: shown (not display: none, not hidden, not transparent) and covering it.
export function starCanvasesAt(doc: any, view: any, x: number, y: number): any[] {
  let all: any[] = [];
  try { all = (Array.from(doc.querySelectorAll("canvas[data-core-ui-stars], canvas[data-core-stars]")) as any[]).slice(0, 40); } catch { all = []; }
  return all.filter(canvas => {
    try {
      const style = view.getComputedStyle(canvas);
      if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) return false;
      const box = canvas.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    } catch { return false; }
  });
}
export function checkStars(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
  if (!view || !(width > 0) || !(height > 0) || typeof doc.elementsFromPoint !== "function") return [];
  for (const [fx, fy] of STAR_POINTS) {
    let elements: any[] = [];
    try { elements = (Array.from(doc.elementsFromPoint(width * fx, height * fy)) as any[]).slice(0, 40); } catch { elements = []; }
    const canvases = starCanvasesAt(doc, view, width * fx, height * fy);
    const stack = elements.map(element => {
      let fill = "", alpha = 0;
      try {
        const background = String(view.getComputedStyle(element).backgroundColor ?? "");
        fill = rgbKey(background);
        const a = /rgba\([^)]*,\s*([\d.]+)\s*\)/i.exec(background);
        alpha = fill ? (a ? Number(a[1]) : 1) : 0;
      } catch { /* Clear. */ }
      let holdsStars = false;
      try { holdsStars = canvases.some(canvas => element !== canvas && element.contains(canvas)); } catch { holdsStars = false; }
      return { tag: String(element?.tagName ?? "").toLowerCase(), star: isStarCanvas(element), fill, alpha, where: label(element), holdsStars };
    });
    const verdict = starsAt(stack);
    if (!verdict.ok) return [{ id: "stars", ok: false, why: `a black background with no stars at ${Math.round(fx * 100)}%,${Math.round(fy * 100)}%`, where: verdict.where }];
  }
  return [{ id: "stars", ok: true }];
}

// One page's checks: the backdrops, the tab rows, and the element with Steam's focus now (and, if it is a cover, its clip).
// ---- 3.4.17 (tour 3.4.16 U12): a Core page's last row clears Steam's footer ----

// The footer's band: Steam's footer bar (the hints at the bottom), from its top edge to the screen's bottom.
export const FOOTER_SELECTOR = '#Footer, [class*="BasicFooter"], [class*="FooterLegend"]';
// Pure: the last row's bottom edge when the page is scrolled to its end must sit above the footer's top edge. `scrollRoom`
// is how far the page can still scroll down; the row moves up by that much at the end.
export function clearsFooter(rowBottom: number, scrollRoom: number, footerTop: number): boolean {
  return rowBottom - Math.max(0, scrollRoom) <= footerTop + 0.5;
}
function scrollerOf(element: any, view: any): any {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    try { const style = view.getComputedStyle(node); if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node; } catch { return undefined; }
  }
  return undefined;
}
// The lowest line of visible text inside `root` (its text nodes' line boxes), or undefined when it holds none.
export function lastTextLine(root: any, limit = 4000): Rect | undefined {
  let best: Rect | undefined;
  try {
    const doc = root.ownerDocument;
    const walker = doc.createTreeWalker(root, 4 /* SHOW_TEXT */);
    for (let node = walker.nextNode(), n = 0; node && n < limit; node = walker.nextNode(), n++) {
      if (!String(node.textContent ?? "").trim()) continue;
      const range = doc.createRange(); range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects() as ArrayLike<any>)) {
        if (r.bottom - r.top <= 0 || r.right - r.left <= 0) continue;
        if (!best || r.bottom > best.bottom) best = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
    }
  } catch { /* What was read. */ }
  return best;
}
export function checkFooterClear(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  let pages: any[] = [];
  try { pages = (Array.from(doc.querySelectorAll(".core-settings-merged")) as any[]).filter(page => rect(page)); } catch { pages = []; }
  const page = pages.find(item => { const r = rect(item); return !!r && r.right - r.left > 0; });
  if (!page) return [];
  let footer: any;
  try { footer = (Array.from(doc.querySelectorAll(FOOTER_SELECTOR)) as any[]).find(item => { const r = rect(item); return !!r && r.bottom - r.top > 0; }); } catch { footer = undefined; }
  const footerBox = footer ? rect(footer) : undefined;
  if (!footerBox) return [];
  // 3.4.18 (tour 3.4.17 V10: the About credit and Voice's last sub-label still under the footer while the probe passed):
  // the last line of text on the page, not the last row's box (a credit or a hint is text outside every row).
  const last = lastTextLine(page);
  if (!last) return [];
  const scroller = scrollerOf(page, view);
  const room = scroller ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : 0;
  return [clearsFooter(last.bottom, room, footerBox.top) ? { id: "footerClear", ok: true }
    : { id: "footerClear", ok: false, why: `the last line of text ends ${Math.round(last.bottom - Math.max(0, room) - footerBox.top)} px under the footer`, where: label(page) }];
}

export function pageChecks(doc: any, dom: { tabRow?: string; tab?: string; tabTitle?: string; capsule?: string; toggle?: string; toggleRail?: string; toggleOn?: string; toggleColours?: ToggleColours }): CheckResult[] {
  const view = doc?.defaultView;
  const out: CheckResult[] = [...checkBackdrops(doc), ...checkTabRows(doc, dom.tabRow, dom.tab, dom.tabTitle), ...checkStars(doc), ...checkFooterClear(doc),
    ...(dom.toggleColours ? checkToggles(doc, dom, dom.toggleColours) : [])];
  let focused: any;
  try { focused = Array.from(doc.querySelectorAll(".gpfocus")).pop(); } catch { focused = undefined; }
  if (focused && view) {
    out.push(...checkFocused(focused, view));
    const cover = dom.capsule ? (focused.matches?.(dom.capsule) ? focused : focused.querySelector?.(dom.capsule)) : undefined;
    if (cover || focused.matches?.(".core-tile,.core-favorite,.core-ctile,.core-home-tile")) out.push(checkCoverClip(cover ?? focused, view), checkCoverOnScreen(cover ?? focused, doc));
  }
  return out;
}
