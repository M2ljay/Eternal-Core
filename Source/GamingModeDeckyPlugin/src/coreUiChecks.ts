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
//   plumbing     a game page (Steam's or a ROM's) shows no emulator, server or plugin name, file type or Windows path
//                on its main view or tabs (3.4.19, W19); the tour fails the page on it.
// And per game capture, the geometry the tour's "parity" step compares between the Steam and the ROM page (gameGeometry).
//   heroTitle    Home's screen one names the focused Recent game above the shelf, clear of its covers (3.4.19, W20);
//   homeTopBar   Home's screen two (Favorites, Achievements, Apps) still shows the top bar (W20);
// and per Home capture the tab row's place (homeRowGeometry), which the tour's "home-tab-row" step compares (W20).
//   mediaEmpty   Media shows its captures, or the whole empty state: icon, title, body and both shortcut pills (W22).
//   mediaEmptyPlate, tabsClear, playColour, downloadsBlue: 3.4.20 (X6, X8, X9, X17), at the end of this file.
//   quickCore    Quick Access > Core's main view (X23) fits above the footer without scrolling, every tile has its caption,
//                the audio output shows no Windows "3 - " number, and Settings / Power sit on the title row (3.4.20).
//   jarvisQam    Jarvis's tab (X21) is one screen: the voice core, at most two rows and three footer buttons (no 8-button
//                wall), and its bars move only while it listens (3.4.20).
//   mediaEmptyCentred, powerMenu, quickCoreRows, usageBars, downloadsFont, settingsHeading, settingsBlue, healthPlumbing:
//                3.4.21 (Y4, Y8, Y11, Y12, Y15, Y16, Y17), at the end of this file.
//   notifications Quick Access > Notifications (X22): no green unread dot, the NEW / EARLIER kickers around the groups,
//                the unread pill while anything is unread (3.4.20).
// The geometry is pure (tests/core3415.test.mjs); the readers take the DOM and a window.
import { downloadsHub } from "./coreDownloadsHub3426";

// 3.4.27 (agent m4/3427-core): this round's checks live in core3427Core.ts (checks3427Core).
import { checks3427Core, playImageVerdict3427 } from "./core3427Core";
// 3.4.28 (agent m4/3428-pages: AW1, AW3, AW4, BA3): this round's checks live in corePages3428.ts (checks3428Pages).
import { checks3428Pages, fellThrough3428 } from "./corePages3428";
// 3.4.28 (agent m4/3428-ingame): this round's in-game checks live in core3428InGame.ts (checks3428InGame).
import { checks3428InGame } from "./core3428InGame";
// 3.5.1 (stream C: BF2, BE3, BE4, BE5): the in-game fixes' checks (core3501InGame.ts).
import { checks3501InGame } from "./core3501InGame";
// 3.5.2 (item 5): where the in-game performance overlay lives and whether Core's look applies (core3502M1.ts).
import { checkPerfOverlay3502 } from "./core3502M1";
// 3.5.2 (Mark V milestone 4): the Control Map and the achievements leftovers.
import { checks3502Control } from "./core3502Control";
import { checks3502Achievements } from "./core3502Achievements";
import { insideBox, stripTitleVerdict, titleTileOk } from "./core3504";
import { controlMapMarked3505, mediaCheckDoc, rowUnderPlayBar, starsPaintOver3505 } from "./core3505";
import { starsExempt3506 } from "./core3506";
import { starsExempt3507 } from "./core3507";
// 3.5.5 (item 5): Media's checks judge Big Picture's main window only (core3505.ts mediaCheckDoc).
function mediaJudged3505(doc: any): boolean {
  try { const html = doc.documentElement; return mediaCheckDoc({ main: html.hasAttribute("data-core-main-window"), overlay: html.hasAttribute("data-core-overlay"), title: doc.title }); } catch { return false; }
}
import { FOCUS_STRIP_TITLE_CLASS, focusStripWhy, propsChain, tileNamesStrip, titleOf as stripTitleOf } from "./coreFocusStrip";
import { checks3503Players } from "./core3503Players";
import { checks3504GameSettings } from "./core3504GameSettings";
import { checksHome3504 } from "./core3504Home"; // 3.5.4 (the Home pane)
import { checks3504Achieve } from "./core3504Achieve"; // 3.5.4 (console achievement sources)
import { checksSearch3505 } from "./core3505Search"; // 3.5.5 (Search everything)
import { checksErrors3505 } from "./core3505Errors"; // 3.5.5 (plain-English error toasts)
import { checksUiSounds3505 } from "./core3505Sounds"; // 3.5.5 (UI sounds)
// 3.4.28 (agent m4/3428-perf): AW5 (core3428Perf.ts).
import { checks3428Perf } from "./core3428Perf";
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
export const BACKDROP_SLACK_PX = 3;
// 3.5.1: whether an element paints nothing of its own (its fill transparent, no background image, no shadow, no border).
// A text or image child would answer the hit test itself, so the box alone is what was hit.
export function drawsNothing3501(element: any, view: any): boolean {
  try {
    const style = view?.getComputedStyle?.(element);
    if (!style) return false;
    const fill = /rgba?\(([^)]+)\)/.exec(String(style.backgroundColor ?? ""));
    const alpha = fill ? (fill[1].split(/[,\s/]+/).filter(Boolean)[3] ?? "1") : String(style.backgroundColor ?? "") === "transparent" ? "0" : "1";
    const clear = Number(alpha) === 0 || String(style.backgroundColor) === "transparent";
    const borders = ["Top", "Right", "Bottom", "Left"].every(side => !(parseFloat(String(style[`border${side}Width`] ?? "0")) > 0) || String(style[`border${side}Style`] ?? "none") === "none");
    return clear && String(style.backgroundImage ?? "none") === "none" && String(style.boxShadow ?? "none") === "none" && borders;
  } catch { return false; }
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
  // 3.4.22 (Z10, tour 21 game-steam-activity-2: "a container 1227 px wide takes focus styling", Steam's "Say something
  // about this game" composer, div.QCKBqF2k_sRLcXJ5qQIEl.Panel, the focused item itself, holding only its small emoji
  // button, 52 x 36): a wide focused element is a container only when what it holds is a row of its own (a focusable at
  // least half its width) or several items; a single wide item with a small control inside is a wide row, whose plate and
  // left bar are the design (wideRowItem).
  if (width > 0 && box.right - box.left > width * WIDE_FOCUS_SHARE && showsFocus(style) && element.querySelector?.(".Focusable,button,[tabindex]") && !wideRowItem(box, focusableRects(element)))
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

// 3.4.22 (Z10): pure. A wide focused element holding exactly one focusable shown, and that one under half its width, is
// one item (an activity entry with its avatar, a field), not a container of items.
export function wideRowItem(box: Rect, inside: Rect[]): boolean {
  const shown = inside.filter(r => r.right > r.left && r.bottom > r.top);
  if (shown.length !== 1) return false;
  return shown.every(r => (r.right - r.left) < (box.right - box.left) / 2);
}
function focusableRects(element: any): Rect[] {
  try { return (Array.from(element.querySelectorAll(".Focusable,button,[tabindex]") as ArrayLike<any>)).slice(0, 12).map(rect).filter((r): r is Rect => !!r); } catch { return []; }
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
    // 3.5.1 (tour 3.5.0: "rect 0,2 to 1348,760" on Home, nine times): a backdrop measured 2 px down still covers the page
    // (the top bar's 40 px stand over its top edge); BACKDROP_SLACK_PX allows it, a real gap is wider.
    out.push(coversViewport(r, width, height, BACKDROP_SLACK_PX) ? { id: "backdrop", ok: true, where: layer.getAttribute(attribute) }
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
  // 3.4.20 (X5, tour 3.4.19 home-favorites: "cut 180 px at the top" with no cover focused on screen): Home's screen one
  // stays mounted, at opacity 0, while screen two shows; its Recent shelf keeps Steam's focus mark on the cover last
  // focused there, scrolled up under the top bar. A cover that is not drawn is no clip (the capture shows the Favorites
  // grid well below the tab row: the layout was right, the probe measured a hidden cover).
  if (hidden(cover, view)) return { id: "coverClip", ok: true, where: "not drawn" };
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
export type ToggleSeen = { steam: boolean; on: boolean; track: string; width: number; height: number; radius?: number; where?: string; kit?: boolean };
// 3.5.4 (the 3.5.3 tour's settings-core-power: "a toggle that is not Steam's own (button.eternal-kit-row.DialogButton)"):
// Eternal's kit switch (eternalKit.tsx KitToggle, Living room's Boot into Core) is Core's approved toggle: crimson on,
// the #4B545D plate off. It is checked by its own colours and against its own size, never as a foreign switch.
export const KIT_TOGGLE_OFF = "#4B545D";
// The verdict over a page's toggles: each is Steam's (its class), on ones crimson and off ones gunmetal, and all of one
// size (within a pixel) with Steam's proportions (wider than tall). Pure: tests/core3416.test.mjs.
export function toggleVerdict(toggles: ToggleSeen[], colours: ToggleColours): CheckResult[] {
  if (!toggles.length) return [];
  const on = hexKey(colours.onTrack), off = hexKey(colours.offTrack);
  const foreign = toggles.find(item => !item.steam && !item.kit);
  if (foreign) return [{ id: "toggles", ok: false, why: "a toggle that is not Steam's own", where: foreign.where }];
  const kits = toggles.filter(item => item.kit);
  const kitOff = hexKey(KIT_TOGGLE_OFF);
  const kitWrong = kits.find(item => item.track && item.track !== (item.on ? on : kitOff));
  if (kitWrong) return [{ id: "toggles", ok: false, why: `kit ${kitWrong.on ? "on" : "off"} track rgb(${kitWrong.track}), not Core's ${kitWrong.on ? "crimson" : "focus plate"}`, where: kitWrong.where }];
  const kitSized = kits.filter(item => item.width > 0 && item.height > 0);
  const kitOdd = kitSized.find(item => item.width <= item.height || Math.abs(item.width - kitSized[0].width) > 1 || Math.abs(item.height - kitSized[0].height) > 1);
  if (kitOdd) return [{ id: "toggles", ok: false, why: `a kit toggle ${Math.round(kitOdd.width)}x${Math.round(kitOdd.height)} beside ${Math.round(kitSized[0].width)}x${Math.round(kitSized[0].height)}`, where: kitOdd.where }];
  toggles = toggles.filter(item => !item.kit);
  if (!toggles.length) return [{ id: "toggles", ok: true }];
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
    // 3.5.4: Eternal's kit switch, measured by its own track.
    if ((() => { try { return other.getAttribute("data-eternal-kit") === "toggle"; } catch { return false; } })()) {
      try {
        const track = other.querySelector(".eternal-kit-switch") ?? other;
        const r = rect(track);
        if (!r || r.right - r.left <= 0) continue;
        seen.push({ steam: false, kit: true, on: other.getAttribute("aria-checked") === "true", track: rgbKey(view.getComputedStyle(track).backgroundColor), width: r.right - r.left, height: r.bottom - r.top, where: label(other) });
      } catch { /* Next. */ }
      continue;
    }
    const r = rect(other);
    if (r && r.right - r.left > 0) seen.push({ steam: false, on: false, track: "", width: r.right - r.left, height: r.bottom - r.top, where: label(other) });
  }
  return toggleVerdict(seen, colours);
}

// ---- 3.4.16: every black background has stars ----

// The probe's points: a few places across the page, away from the edges' chrome.
export const STAR_POINTS: ReadonlyArray<[number, number]> = [[0.5, 0.3], [0.12, 0.55], [0.88, 0.55], [0.5, 0.8]];
// 3.4.24 (AD9): Awesome Mix's full-screen copy of Core's Starfield (canvas[data-mix-stars], its mixStars.tsx) counts too.
export const isStarCanvas = (element: any) => { try { return String(element?.tagName ?? "").toLowerCase() === "canvas" && (element.hasAttribute("data-core-ui-stars") || element.hasAttribute("data-core-stars") || element.hasAttribute("data-mix-stars")); } catch { return false; } };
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
  try { all = (Array.from(doc.querySelectorAll("canvas[data-core-ui-stars], canvas[data-core-stars], canvas[data-mix-stars]")) as any[]).slice(0, 40); } catch { all = []; }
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
  // 3.5.6 (item 5b, the 3.5.5 in-game tour's ingame-controller "no stars at 50%,30%"): a game overlay's document is plain
  // black while the game runs (3.4.28 BA5/BC4: Core's marker data-core-ingame-still on its root), the Control Map
  // included (#000000, "zero starfield", MARK-V-ACHIEVEMENTS.md). No stars are asked for there.
  try { if (starsExempt3506({ stillMarked: doc.documentElement?.hasAttribute?.("data-core-ingame-still") === true })) return [{ id: "stars", ok: true, where: "game overlay: plain black by design" }]; } catch { /* Checked below. */ }
  // 3.5.7 (item 1c): the document the warning came from is Big Picture's own window behind the game ("Steam Big Picture
  // Mode", not an overlay document, so never marked). A window the user does not see while a game runs is not judged.
  try {
    const html = doc.documentElement;
    const seen = { stillMarked: false, gameRunning: html?.hasAttribute?.("data-core-game-running") === true,
      overlay: html?.hasAttribute?.("data-core-overlay") === true || /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/.test(String(doc.title ?? "")),
      hidden: doc.visibilityState === "hidden", focused: typeof doc.hasFocus === "function" ? doc.hasFocus() === true : true };
    if (starsExempt3507(seen)) return [{ id: "stars", ok: true, where: "Big Picture's window behind the game: not on screen" }];
  } catch { /* Checked below. */ }
  // 3.5.4 (the 3.5.3 in-game tour, ingame-controller: "a black background with no stars at 50%,30%"): the Control Map
  // (Core's card in the overlay's menu, plain #000000 by Gemini's spec, pointer-events: none) is black by design; a
  // point under it is not asked for stars.
  let controlMap: any;
  // 3.5.5 (item 6, the 3.5.4 in-game tour still flagged it): 3.5.4 looked for the old preview card; the Control Map is
  // `.core-control-map`, shown while the root says Controller settings (data-core-ingame-focus="controller"), fixed from
  // its left edge to the window's right, top to bottom. By its own marker: while the root says so and the map is in the
  // document, a point inside its box (or anywhere, when its box cannot be read) is not asked for stars.
  let mapMarked = false;
  try {
    mapMarked = controlMapMarked3505({ focus: doc.documentElement?.getAttribute?.("data-core-ingame-focus"), present: !!doc.querySelector(".core-control-map") });
    const card = doc.querySelector(".core-control-map") ?? doc.querySelector(".core-ingame-preview[data-core-ingame-preview]");
    const style = card ? view.getComputedStyle(card) : null;
    controlMap = card && style && style.display !== "none" && style.visibility !== "hidden" ? card.getBoundingClientRect() : undefined;
  } catch { controlMap = undefined; }
  for (const [fx, fy] of STAR_POINTS) {
    if (insideBox(width * fx, height * fy, controlMap)) continue;
    if (mapMarked && !(controlMap && controlMap.right > controlMap.left)) continue;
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
      // 3.5.5 (item 6, power-menu "no stars at 12%,55% (ModalOverlayContent)" while the capture shows them): the star
      // canvas over Steam's modal backdrop is a later layer of its own (pointer-events: none, so elementsFromPoint never
      // lists it), not a child of the backdrop. A live star canvas over the point that comes after the backdrop in the
      // document paints over it.
      if (!holdsStars) { try { holdsStars = canvases.some(canvas => element !== canvas && starsPaintOver3505(element.compareDocumentPosition?.(canvas))); } catch { /* As read. */ } }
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

// ---- 3.4.20 (X24): the Search pill (coreSearchPage.ts): at most 560 px wide and 44 px tall, and nothing inside it draws a
// line or fill of its own (Vonn's photo 48: a crimson line floated under the placeholder). Pure on the read values. ----
// 3.4.21 (Y7, Y13, tour 3.4.20 49 / 50 passed this check with a 40 px magnifier in the top bar): also where it sits and
// what is around it: at least 300 px wide (not collapsed), below the top bar and above the tabs, centred on the screen
// (within 24 px); no search tab draws an icon; the crimson tick only on coverless results.
export type SearchPillSeen = { width: number; height: number; innerPaint: string[]; top?: number; barBottom?: number; tabsTop?: number; centreOffset?: number;
  iconTabs?: number; tickedCovers?: number };
export function searchPillVerdict(seen: SearchPillSeen): CheckResult {
  if (seen.width > 560.5) return { id: "searchPill", ok: false, why: `the search pill is ${Math.round(seen.width)} px wide (560 at most)` };
  if (seen.top !== undefined && seen.width < 300) return { id: "searchPill", ok: false, why: `the search pill is collapsed (${Math.round(seen.width)} px wide)` };
  if (seen.top !== undefined && seen.barBottom !== undefined && seen.top < seen.barBottom - 0.5) return { id: "searchPill", ok: false, why: "the search pill sits in the top bar, not under it" };
  if (seen.top !== undefined && seen.tabsTop !== undefined && seen.top + seen.height > seen.tabsTop + 0.5) return { id: "searchPill", ok: false, why: "the search pill overlaps the tabs" };
  if (seen.centreOffset !== undefined && Math.abs(seen.centreOffset) > 24) return { id: "searchPill", ok: false, why: `the search pill is ${Math.round(seen.centreOffset)} px off centre` };
  if (seen.iconTabs) return { id: "searchPill", ok: false, why: `${seen.iconTabs} search tab(s) draw an icon` };
  if (seen.tickedCovers) return { id: "searchPill", ok: false, why: `${seen.tickedCovers} result(s) with a cover carry the coverless gradient or tick` };
  if (Math.abs(seen.height - 44) > 1.5) return { id: "searchPill", ok: false, why: `the search pill is ${Math.round(seen.height)} px tall, not 44` };
  if (seen.innerPaint.length) return { id: "searchPill", ok: false, why: `${seen.innerPaint[0]} inside the pill draws its own line or fill` };
  return { id: "searchPill", ok: true };
}
export function checkSearchPill(doc: any): CheckResult[] {
  try {
    if (doc?.documentElement?.getAttribute?.("data-core-page") !== "search") return [];
    const pill = doc.querySelector("[data-core-search-pill]");
    const view = doc.defaultView;
    const box = pill ? rect(pill) : undefined;
    if (!pill || !view || !box || box.right <= box.left) return [];
    const innerPaint: string[] = [];
    for (const node of (Array.from(pill.querySelectorAll("input, div, span, label")) as any[]).slice(0, 30)) {
      if (node.matches?.("[data-core-search-voice], [data-core-search-voice] *, [data-core-search-clear], [data-core-search-clear] *")) continue;
      const style = view.getComputedStyle(node), after = view.getComputedStyle(node, "::after");
      const image = String(style?.backgroundImage ?? "none"), drawn = String(after?.content ?? "none");
      if ((image && image !== "none") || (drawn && drawn !== "none" && drawn !== "normal")) innerPaint.push(label(node));
    }
    // 3.4.21 (Y7, Y13): the pill's place (the top bar is its parent: header > pill), the tabs under it, the tab icons and
    // the results' coverless marks.
    const bar = pill.parentElement ? rect(pill.parentElement) : undefined;
    let tabsTop: number | undefined;
    try { const tagged = Array.from(doc.querySelectorAll("[data-core-tab-density]")).map((node: any) => rect(node)).filter((r: any) => r && r.bottom > r.top) as Rect[]; tabsTop = tagged.length ? Math.min(...tagged.map(r => r.top)) : undefined; } catch { tabsTop = undefined; }
    let iconTabs = 0, tickedCovers = 0;
    try { iconTabs = doc.querySelectorAll("[data-core-tab-density] [data-core-icon]").length; } catch { iconTabs = 0; }
    try {
      for (const art of (Array.from(doc.querySelectorAll("[data-core-search-art]:not([data-core-search-coverless])")) as any[]).slice(0, 40))
        if (String(view.getComputedStyle(art)?.backgroundImage ?? "").includes("gradient")) tickedCovers++;
    } catch { tickedCovers = 0; }
    const width = Number(view.innerWidth) || 0;
    return [searchPillVerdict({ width: box.right - box.left, height: box.bottom - box.top, innerPaint, top: box.top, barBottom: bar && bar.bottom > bar.top && bar.bottom < box.bottom + 200 ? Math.min(bar.bottom, 80) : undefined,
      tabsTop, centreOffset: width ? (box.left + box.right) / 2 - width / 2 : undefined, iconTabs, tickedCovers })];
  } catch { return []; }
}

// ---- 3.5.4 (item 6, Vonn's Library video): the Library strip names the open tab's focused cover, from its first letter ----
//   libraryStrip3504  the strip's title equals the name of the focused cover when that cover is on screen in the open tab's
//                     grid (else the title is empty), and neither the strip nor its title starts left of the screen.
export function checkLibraryStrip3504(doc: any, dom: { capsule?: string }): CheckResult[] {
  try {
    const strip: any = doc?.getElementById?.("core-library-strip");
    if (!strip || strip.hidden) return [];
    const titleEl: any = strip.querySelector(`.${FOCUS_STRIP_TITLE_CLASS}`);
    const title = String(titleEl?.textContent ?? "");
    const active: any = (() => { const marked = Array.from(doc.getElementsByClassName("gpfocus")) as any[]; return marked.length ? marked[marked.length - 1] : doc.activeElement; })();
    const tile: any = dom.capsule && active?.closest ? active.closest(dom.capsule) ?? active.querySelector?.(dom.capsule) : null;
    let expected: string | null = null;
    // 3.5.5 (item 1): the strip's own rule (connected, not the previous tab's cover) plus on screen at capture time.
    const view: any = doc?.defaultView;
    const onScreen = (() => { try { return titleTileOk({ connected: true, rect: tile?.getBoundingClientRect?.(), inGrid: true }, { width: Number(view?.innerWidth) || 0, height: Number(view?.innerHeight) || 0 }); } catch { return false; } })();
    if (tile && tileNamesStrip(strip, tile) && onScreen) {
      const alt = String(tile.querySelector?.("img[alt]")?.alt ?? "");
      expected = stripTitleOf(propsChain(tile), (appid: number) => { try { return (globalThis as any).appStore?.GetAppOverviewByAppID?.(appid); } catch { return undefined; } }, alt);
    }
    const left = (node: any) => { try { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 ? r.left : null; } catch { return null; } };
    const verdict = stripTitleVerdict({ title, expected, titleLeft: left(titleEl), stripLeft: left(strip) });
    // 3.5.8 (item 3): a failure says why the strip holds what it holds (its last write), so the next tour proves the cause.
    const last = focusStripWhy(strip);
    return [verdict.ok ? { id: "libraryStrip3504", ok: true, where: title ? `"${title.slice(0, 40)}"` : "no cover focused" } : { id: "libraryStrip3504", ok: false, why: `${verdict.why}${last ? ` (strip: ${last})` : ""}`, where: "#core-library-strip" }];
  } catch { return []; }
}

export function pageChecks(doc: any, dom: { tabRow?: string; tab?: string; tabTitle?: string; tabSelected?: string; capsule?: string; toggle?: string; toggleRail?: string; toggleOn?: string; toggleColours?: ToggleColours; steamContainer?: string; header?: string; play?: string; settingsItem?: string; settingsPage?: string }): CheckResult[] {
  const view = doc?.defaultView;
  const out: CheckResult[] = [...checkBackdrops(doc), ...checkTabRows(doc, dom.tabRow, dom.tab, dom.tabTitle), ...checkStars(doc), ...checkLibraryStrip3504(doc, dom), ...checkFooterClear(doc), ...checkPlumbing(doc, dom.steamContainer), ...checkHeroTitle(doc), ...checkHomeTopBar(doc, dom.header), ...checkMediaEmpty(doc),
    // 3.4.20 (X6, X8, X9, X17).
    ...checkMediaEmptyPlate(doc), ...checkTabsClear(doc, dom), ...checkPlayColour(doc, dom.play), ...checkDownloadsBlue(doc),
    // 3.4.20 (X21, X22, X23): Quick Access's Jarvis, Notifications and Core panels.
    ...checkQuickCore(doc), ...checkJarvisQam(doc), ...checkQamNotifications(doc),
    // 3.4.21 (Y4, Y8, Y11, Y12, Y15, Y16, Y17).
    ...checks3421(doc),
    // 3.4.22 (agent m4/3422-pages: Z3, Z21, ...).
    ...checksPages3422(doc, dom),
    // 3.4.22 (Z19, Z32).
    ...checkSteamMenuFocus(doc), ...checkSearchChips(doc),
    // 3.4.23 (agent m4/3423-perf: AB3, AC1, AC2, AC7, AC8, and the generic title and icon checks), then agent m4/3423-pages (AC3, AC4, AC6, AB4, AB7, AA1-AA3), then agent m4/3423-qam (AC9, AC12, AC14, AB5, AB6, AB10).
    ...checks3423(doc, dom), ...checksPages3423(doc, dom), ...checksQam3423(doc, dom as Checks3423Dom),
    // 3.4.24 (agent m4/3424-pages: AD3, AD6, AD9, joint list 6, 9, 11).
    ...checks3424Pages(doc, dom),

    // 3.4.24 (agent m4/3424-ingame: AD15, AD16): the game overlay's Steam menu.
    ...checks3424InGame(doc, dom as Checks3424InGameDom),
    // 3.4.24 (agent m4/3424-perf: AD1 :has(), AD2 Library line, AD7 search, AD8 Apps icons, AD11 animations, AD13 Club).
    ...checks3424Perf(doc),
    // 3.4.25 (agent m4/3425-core: AF2, AF3, AF4, AH4, AK1).
    ...checks3425Core(doc, dom),
    // 3.4.25 (agent m4/3425-motion: AE1-AE7).
    ...checks3425Motion(doc),
    // 3.4.26 (agent m4/3426-ingame: AN9): Core inside the game overlay's documents (in-game pass only).
    ...checks3426InGame(doc),
    // 3.4.26 (agent m4/3426-motion: AN1, AN6, AN8, AM5, AE5/AC7, AQ1).
    ...checks3426Motion(doc),
    ...checks3426Pages(doc, dom), // 3.4.26 (agent m4/3426-pages: AN1-AN5, AM11-AM18)
    ...checks3428Perf(doc), // 3.4.28 (agent m4/3428-perf: AW5 powerBackdrop, powerStarfield; core3428Perf.ts)
    ...checks3427Core(doc, dom), // 3.4.27 (agent m4/3427-core: AS1, AS2, AS3/AV7, AS7, AS12; core3427Core.ts)
    ...checks3427Qam(doc), // 3.4.27 (agent m4/3427-qam: AV1, AV11)
    ...checks3427Capture(doc), // 3.4.27 (agent m4/3427-capture: AV9, AV10)
    ...checks3428Pages(doc, dom), // 3.4.28 (agent m4/3428-pages: AW1, AW3, AW4, BA3; corePages3428.ts)
    ...checks3428InGame(doc, dom as { menu?: string; menuItem?: string }), // 3.4.28 (agent m4/3428-ingame: BA4, BA5, BA6, BB2, BC1)
    ...checks3501InGame(doc, dom as { qamPanel?: string; qamMenu?: string }), // 3.5.1 (stream C: BF2, BE3, BE4, BE5)
    ...checkPerfOverlay3502(doc), // 3.5.2 (item 5: the performance overlay; core3502M1.ts)
    ...checks3502Control(doc), ...checks3502Achievements(doc, dom as { library?: string; capsule?: string }), // 3.5.2 (Control Map, rarity, Completed)
    ...checks3503Players(doc), // 3.5.3 (Quick switch and Players: quickSwitch3503, players3503)
    ...checks3504GameSettings(doc), // 3.5.4 (Core game settings: gameSettings3504)
    ...checksHome3504(doc), // 3.5.4 (Quick Access > Home: homePane3504; core3504Home.ts)
    ...checks3504Achieve(), // 3.5.4 (achievementSources3504: sources found, emulators detected, unlocks read)
    ...checksSearch3505(doc), ...checksErrors3505(), // 3.5.5 (searchEverything3505, errorToasts3505)
    ...checksUiSounds3505((globalThis as any).__coreUiSounds3505), // 3.5.5 (uiSounds3505; core3505Sounds.ts)
    ...(dom.toggleColours ? checkToggles(doc, dom, dom.toggleColours) : []), ...checkSearchPill(doc)];
  let focused: any;
  try { focused = Array.from(doc.querySelectorAll(".gpfocus")).pop(); } catch { focused = undefined; }
  if (focused && view) {
    out.push(...checkFocused(focused, view));
    const cover = dom.capsule ? (focused.matches?.(dom.capsule) ? focused : focused.querySelector?.(dom.capsule)) : undefined;
    if (cover || focused.matches?.(".core-tile,.core-favorite,.core-ctile,.core-home-tile")) out.push(checkCoverClip(cover ?? focused, view), checkCoverOnScreen(cover ?? focused, doc));
    // 3.4.20 (X15): a Steam cover focused under a strip (the Library's): the strip names it, on top.
    out.push(...checkFocusStrip(doc, cover));
    // 3.4.23 (AC2): the focused Library cover's line is what paints at its place (hit test, paint chain).
    out.push(...checkLibraryLinePaint(doc, cover));
  }
  return out;
}

// ---- 3.4.19 (W19, game view parity): the plumbing probe and the game page's geometry ----

// What no main game tab may show (equal to coreGameView.ts CORE_GAME_PARITY.plumbing; a test keeps them equal): the
// emulator, the ROM server, the mods plugin, ROM and patch file types, a Windows path. They belong in Properties.
export const PLUMBING_WORDS = ["PCSX2", "RomM", "Forge", ".chd", ".pnach", "C:\\"] as const;
export const PLUMBING_PATTERN = /\bPCSX2\b|\bRomM\b|\bForge\b|\.chd\b|\.pnach\b|C:\\/g;
// The plumbing words found in a text, once each, in the order of PLUMBING_WORDS.
export function plumbingIn(text: unknown): string[] {
  const found = new Set<string>();
  for (const match of String(text ?? "").matchAll(PLUMBING_PATTERN)) found.add(match[0]);
  return PLUMBING_WORDS.filter(word => found.has(word));
}
const isGamePage = (doc: any) => { try { return doc?.documentElement?.getAttribute?.("data-core-page") === "game"; } catch { return false; } };
const ROM_VIEW = ".romm-game-view";
// The game view's root on this document: The Collector's ROM view, else Steam's app details container.
function gameRoot(doc: any, steamContainer?: string): any {
  try { const rom = doc.querySelector(ROM_VIEW); if (rom) return rom; } catch { /* Steam's below. */ }
  try { return steamContainer ? doc.querySelector(steamContainer) : undefined; } catch { return undefined; }
}
// The text on screen inside `root`: text nodes with a line box inside the viewport (a tab's hidden panes and scrolled-away
// parts are not shown, so they do not count). Properties is a dialog outside the game view and never read.
export function visibleText(root: any, viewport: { width: number; height: number }, limit = 4000): string {
  const parts: string[] = [];
  try {
    const doc = root.ownerDocument;
    const walker = doc.createTreeWalker(root, 4 /* SHOW_TEXT */);
    for (let node = walker.nextNode(), n = 0; node && n < limit; node = walker.nextNode(), n++) {
      const text = String(node.textContent ?? "").trim();
      if (!text) continue;
      const range = doc.createRange(); range.selectNodeContents(node);
      const shown = Array.from(range.getClientRects() as ArrayLike<any>).some(r => r.right > r.left && r.bottom > r.top && r.right > 0 && r.bottom > 0 && r.left < viewport.width && r.top < viewport.height);
      if (shown) parts.push(text);
    }
  } catch { /* What was read. */ }
  return parts.join("\n");
}
export function checkPlumbing(doc: any, steamContainer?: string): CheckResult[] {
  if (!isGamePage(doc)) return [];
  const view = doc.defaultView;
  const root = gameRoot(doc, steamContainer);
  if (!root || !view) return [];
  const words = plumbingIn(visibleText(root, { width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0 }));
  return [words.length ? { id: "plumbing", ok: false, why: `shows ${words.join(", ")}`, where: label(root) } : { id: "plumbing", ok: true }];
}

// One game capture's shell, as the parity step compares it (CSS px): whether the top bar is on screen, where the tab
// row starts (when it is on screen, in the top half), and Play's box (when it is on screen).
export type GameGeometry = { rom: boolean; topBar: boolean; tabRowTop?: number; play?: { left: number; top: number; width: number; height: number }; key?: string;
  // 3.4.20 (X5): how many tab rows and Play buttons the probe found in the document (on screen or not), so a capture
  // where one is "not measured" says whether it was absent, off screen or never matched.
  seen?: { rows: number; plays: number };
  // 3.4.23 (AC4, AB4): how far the tab row's top sits below the play bar's bottom (CSS px), on screen or not: the parity
  // the tour compares (Steam's tab row header sits 8 px under its play section on both screens).
  rowBelowPlay?: number; rowBelowSection?: number };
export const ROM_TAB_ROW = ":is(.romm-game-view,.romm-core-page) .romm-tab-bar";
export const ROM_PLAY = ":is(.romm-game-view,.romm-core-page) :is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle)";
function onScreen(element: any, viewport: { width: number; height: number }): Rect | undefined {
  const r = element ? rect(element) : undefined;
  return r && r.right > r.left && r.bottom > r.top && r.bottom > 0 && r.top < viewport.height && r.right > 0 && r.left < viewport.width ? r : undefined;
}
// "a,b" x "c,d" -> "a c,a d,b c,b d" (a scope and a target that may each be a list).
export function descendantList(scope: string | undefined, target: string | undefined): string | undefined {
  if (!target) return undefined;
  const split = (value: string) => value.split(",").map(part => part.trim()).filter(Boolean);
  if (!scope) return split(target).join(",");
  return split(scope).flatMap(a => split(target).map(b => `${a} ${b}`)).join(",") || undefined;
}
// 3.4.20 (X5, tour 3.4.19 game-parity: "not measured: tab row, Play"): the probe read Steam's tab row only as
// {tabbedpage.TabRow} inside {appdetails.AppDetailsContainer} and Play only as {actionbutton.PlayButton}, and wanted the
// row's top at 0 or more. It now reads the row as the tour itself finds it (TabRow or TabHeaderRowWrapper, the
// libraryTabRow target), Play as Core's play rule styles it (PlayButton, the button in PlayButtonContainer, the first
// button of ActionButtonAndStatusPanel), The Collector's row and Play inside its page root (.romm-game-view or
// .romm-core-page), and a sticky row sitting a pixel above 0 still counts. `dom.tabRow` and `dom.play` may be lists.
export function gameGeometry(doc: any, dom: { header?: string; tabRow?: string; steamContainer?: string; play?: string; playSection?: string }): GameGeometry | undefined {
  if (!isGamePage(doc)) return undefined;
  const view = doc.defaultView;
  if (!view) return undefined;
  const viewport = { width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0 };
  // 3.4.21 (Y10): a document with no screen to speak of (Steam's 1 x 1 SharedJSContext, a 65 x 160 menu window) shows no
  // game page, whatever its route says.
  if (viewport.width < GAME_DOC_MIN.widthPx || viewport.height < GAME_DOC_MIN.heightPx) return undefined;
  let rom = false;
  try { rom = !!doc.querySelector(":is(.romm-game-view,.romm-core-page)"); } catch { rom = false; }
  const all = (selector?: string, limit = 8): any[] => { try { return selector ? (Array.from(doc.querySelectorAll(selector)) as any[]).slice(0, limit) : []; } catch { return []; } };
  const header = all(dom.header).find(element => {
    const r = onScreen(element, viewport);
    if (!r) return false;
    try { if (element.getAttribute("data-core-ui-header") === "hidden") return false; const style = view.getComputedStyle(element); return Number(style.opacity) > 0.1 && style.visibility !== "hidden" && style.display !== "none"; } catch { return true; }
  });
  const rowSelector = rom ? ROM_TAB_ROW : descendantList(dom.steamContainer, dom.tabRow);
  // 3.4.21 (Y10): Steam's row read inside its details container first, else anywhere on the page.
  let rows = all(rowSelector, 12);
  if (!rows.length && !rom && dom.tabRow && rowSelector !== dom.tabRow) rows = all(dom.tabRow, 12);
  const row = rows.map(element => onScreen(element, viewport)).filter((r): r is Rect => !!r && r.top >= -2 && r.top < viewport.height * 0.6).sort((a, b) => a.top - b.top)[0];
  const playSelector = rom ? ROM_PLAY : dom.play;
  const plays = all(playSelector, 12);
  const play = plays.map(element => onScreen(element, viewport)).find(r => !!r && r.right - r.left > 20 && r.bottom - r.top > 10);
  const out: GameGeometry = { rom, topBar: !!header, seen: { rows: rows.length, plays: plays.length } };
  if (row) out.tabRowTop = Math.round(Math.max(0, row.top) * 10) / 10;
  // 3.4.23 (AC4): the row's place under the play bar (the topmost row and the page's play section, either screen).
  try {
    const sectionSelector = rom ? ".romm-game-view .romm-play-section-row" : dom.playSection;
    const sectionEl = all(sectionSelector, 4).find(element => { const r = rect(element); return !!r && r.bottom > r.top; });
    const section = sectionEl ? rect(sectionEl) : undefined;
    const top = rows.map(element => rect(element)).filter((r): r is Rect => !!r && r.bottom > r.top).sort((a, b) => a.top - b.top)[0];
    // 3.5.5 (item 4): Steam's play section carries Core's own 40 px footer room at its bottom (game-playbar: 120 px tall,
    // padding-bottom 40, transparent), the ROM page's measured row does not. On screen two Steam's tab row lies over that
    // empty band ("-40 px under the play bar" on every tour since 3.5.2, whatever the game), so the bar's bottom is its
    // content's bottom wherever that band runs under the row (rowUnderPlayBar). The raw gap is kept beside it.
    let pad = 0;
    try { pad = rom || !sectionEl ? 0 : parseFloat(String(view.getComputedStyle(sectionEl)?.paddingBottom ?? "0")) || 0; } catch { pad = 0; }
    if (section && top) { out.rowBelowPlay = rowUnderPlayBar(top.top, section.bottom, pad); out.rowBelowSection = Math.round((top.top - section.bottom) * 10) / 10; }
  } catch { /* Not measured. */ }
  if (play) out.play = { left: Math.round(play.left), top: Math.round(play.top), width: Math.round((play.right - play.left) * 10) / 10, height: Math.round((play.bottom - play.top) * 10) / 10 };
  return out;
}
// The parity verdict between the two pages is coreUiTour.ts gameParity (the tour compares the captures).
// 3.4.21 (Y10): the smallest window that can show a game page.
export const GAME_DOC_MIN = { widthPx: 320, heightPx: 240 } as const;

// ---- 3.4.19 (W20, Home polish): the hero title, the top bar on screen two, the tab row's place ----

const HOME_ONE = "[data-core-home-one]";
const homeOneOff = (doc: any) => { try { return doc.documentElement.hasAttribute("data-core-home-one-off"); } catch { return false; } };
// Pure: the title is shown (words in it) and ends above the shelf's covers.
export function heroTitleVerdict(title: { text: string; bottom: number } | undefined, rowTop: number | undefined): CheckResult {
  if (!title || !title.text.trim()) return { id: "heroTitle", ok: false, why: "no title above the shelf for the focused game" };
  if (rowTop !== undefined && title.bottom > rowTop + 0.5) return { id: "heroTitle", ok: false, why: `the title runs ${Math.round(title.bottom - rowTop)} px into the shelf` };
  return { id: "heroTitle", ok: true };
}
// Home's screen one on screen (3.4.20, X13: either page, Home's Recent games or Consoles), an item focused: the newest
// title layer and the covers' top.
export function checkHeroTitle(doc: any): CheckResult[] {
  let one: any;
  try { one = doc.querySelector('[data-core-home-one="home"], [data-core-home-one="consoles"]'); } catch { one = undefined; }
  if (!one || homeOneOff(doc)) return [];
  let focused: any;
  try { focused = one.querySelector(".core-row .core-tile.gpfocus, .core-row .core-tile:focus"); } catch { focused = undefined; }
  if (!focused || String(focused.className).includes("core-plain")) return [];
  let layer: any;
  // 3.5.1 (tour 3.5.0 01-home: "no title" with Nuvio on screen): since 3.4.28 (AW6) a title that changes before the user
  // moves is drawn still (core-title-still), not faded in (core-title-in); both are the shown title.
  try { layer = Array.from(one.querySelectorAll(".core-hero-title .core-title-in, .core-hero-title .core-title-still") as ArrayLike<any>).pop(); } catch { layer = undefined; }
  let box = layer ? rect(layer) : undefined;
  // 3.4.20 (X13): the text's box, without the padding its clip box keeps for the shadow (coreHomeScreen.tsx clipPadPx).
  if (box) { try { const pad = parseFloat(String(doc.defaultView?.getComputedStyle?.(layer)?.paddingBottom ?? "0")) || 0; box = { ...box, bottom: box.bottom - pad }; } catch { /* As measured. */ } }
  let rowTop: number | undefined;
  try { const tops = (Array.from(one.querySelectorAll(".core-row .core-tile") as ArrayLike<any>).map(tile => rect(tile)?.top).filter((top): top is number => typeof top === "number")); rowTop = tops.length ? Math.min(...tops) : undefined; } catch { rowTop = undefined; }
  return [heroTitleVerdict(layer && box ? { text: String(layer.textContent ?? ""), bottom: box.bottom } : undefined, rowTop)];
}
// Home's screen two (its screen one scrolled away): the top bar is on screen, not hidden.
export function checkHomeTopBar(doc: any, header?: string): CheckResult[] {
  if (!header || !homeOneOff(doc)) return [];
  let present = false;
  try { present = !!doc.querySelector(HOME_ONE); } catch { present = false; }
  if (!present) return [];
  const view = doc.defaultView;
  let bars: any[] = [];
  try { bars = (Array.from(doc.querySelectorAll(header)) as any[]).slice(0, 4); } catch { bars = []; }
  const shown = bars.some(bar => {
    const r = rect(bar);
    if (!r || r.bottom <= 0 || r.bottom - r.top <= 0) return false;
    try { if (bar.getAttribute("data-core-ui-header") === "hidden") return false; return Number(view?.getComputedStyle?.(bar)?.opacity ?? 1) > 0.1; } catch { return true; }
  });
  return [shown ? { id: "homeTopBar", ok: true } : { id: "homeTopBar", ok: false, why: "the top bar is hidden on Home's screen two" }];
}
// One Home capture's tab row: which Home page, the row's top and each tab's left edge (CSS px).
export type HomeRowGeometry = { page: string; top: number; tabs: number[]; key?: string };
export function homeRowGeometry(doc: any, dom: { tabRow?: string; tab?: string }): HomeRowGeometry | undefined {
  if (!dom.tabRow || !dom.tab) return undefined;
  let page = "";
  try { page = doc.querySelector(HOME_ONE)?.getAttribute("data-core-home-one") ?? ""; } catch { page = ""; }
  if (!page) return undefined;
  const view = doc.defaultView;
  const height = Number(view?.innerHeight) || 0;
  let rows: any[] = [];
  try { rows = (Array.from(doc.querySelectorAll(dom.tabRow)) as any[]).slice(0, 4); } catch { rows = []; }
  const row = rows.find(item => { const r = rect(item); return !!r && r.bottom > 0 && r.top < height && r.right > r.left; });
  const box = row ? rect(row) : undefined;
  if (!row || !box) return undefined;
  const tabs = (Array.from(row.querySelectorAll(dom.tab)) as any[]).slice(0, 12).map(tab => rect(tab)?.left).filter((left): left is number => typeof left === "number").map(left => Math.round(left * 10) / 10);
  return { page, top: Math.round(box.top * 10) / 10, tabs };
}

// ---- 3.4.20 (X15): the focus strip above a grid (the Library's, Search's) ----

// Pure: a strip is on screen, names the focused cover, and nothing covers it (`top`: what the page shows at its middle is
// the strip itself or inside it).
export function focusStripVerdict(strip: { shown: boolean; title: string; top: boolean } | undefined): CheckResult {
  if (!strip || !strip.shown) return { id: "focusStrip", ok: false, why: "no strip above the grid for the focused cover" };
  if (!strip.title.trim()) return { id: "focusStrip", ok: false, why: "the strip does not name the focused cover" };
  if (!strip.top) return { id: "focusStrip", ok: false, why: "the strip is covered by the page" };
  return { id: "focusStrip", ok: true };
}
// A cover focused (`cover`) on a page that keeps a strip ([data-core-focus-strip], coreFocusStrip.ts).
export function checkFocusStrip(doc: any, cover: any): CheckResult[] {
  if (!cover) return [];
  let strips: any[] = [];
  try { strips = Array.from(doc.querySelectorAll("[data-core-focus-strip]")); } catch { strips = []; }
  if (!strips.length) return [];
  const strip = strips.find(item => !item.hidden) ?? strips[0];
  const box = rect(strip);
  const shown = !strip.hidden && !!box && box.bottom > box.top && box.right > box.left;
  let top = false;
  // The strip takes no pointer events (it never blocks a click): for the hit test only, it does.
  const prior = strip.getAttribute?.("style");
  try {
    strip.style.pointerEvents = "auto";
    const hit = box ? doc.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2) : null;
    top = !!hit && (hit === strip || strip.contains(hit));
  } catch { top = false; }
  try { if (prior === null || prior === undefined) strip.removeAttribute("style"); else strip.setAttribute("style", prior); } catch { /* The next sync rewrites it. */ }
  let title = "";
  try { title = String(strip.querySelector(".core-strip-title")?.textContent ?? ""); } catch { title = ""; }
  const out = [focusStripVerdict({ shown, title, top })];
  // 3.4.22 (Z18): the focused Library cover's crimson line is drawn above the art.
  try {
    if (cover.closest?.("[data-core-library-scroller]")) {
      const after = doc.defaultView?.getComputedStyle?.(cover, "::after");
      if (after) out.push(libraryLineVerdict({ content: String(after.content ?? ""), opacity: Number(after.opacity), z: String(after.zIndex ?? ""), color: String(after.backgroundColor ?? "") }));
    }
  } catch { /* Not measured. */ }
  // 3.4.21 (Y1): the grid the strip sits over starts under it (nothing scrolls under the strip or the tab row).
  try {
    const scroller = cover.closest?.("[data-core-library-scroller]");
    const grid = scroller ? rect(scroller) : undefined;
    if (grid && box && shown) out.push(gridUnderStripVerdict(grid.top, box.bottom));
  } catch { /* Not measured. */ }
  return out;
}
// 3.4.22 (Z18, tour 3.4.21: no line on Sega's Batman, a faint one on Among Us VR): the focused Library cover's ::after is
// drawn (content, opacity 1), crimson, and layered at least LIBRARY_LINE_MIN_LAYER (above every layer of Steam's art).
export const LIBRARY_LINE_MIN_LAYER = 60;
export function libraryLineVerdict(line: { content: string; opacity: number; z: string; color: string }): CheckResult {
  if (!line.content || line.content === "none" || line.content === "normal") return { id: "libraryLine", ok: false, why: "the focused cover draws no line" };
  if (!(line.opacity >= 0.99)) return { id: "libraryLine", ok: false, why: `the focused cover's line is at opacity ${line.opacity}` };
  const z = Number(line.z);
  if (!(z >= LIBRARY_LINE_MIN_LAYER)) return { id: "libraryLine", ok: false, why: `the line sits at z-index ${line.z || "auto"}, under the art's layers (wants ${LIBRARY_LINE_MIN_LAYER})` };
  if (!/224,\s*49,\s*74/.test(line.color)) return { id: "libraryLine", ok: false, why: `the line is ${line.color}, not crimson` };
  return { id: "libraryLine", ok: true };
}
// 3.4.21 (Y1): a Library grid's scroller whose top edge is above the strip's bottom lets covers scroll under it. Pure.
export function gridUnderStripVerdict(gridTop: number, stripBottom: number): CheckResult {
  return gridTop >= stripBottom - 1 ? { id: "gridUnderStrip", ok: true }
    : { id: "gridUnderStrip", ok: false, why: `the grid starts ${Math.round(stripBottom - gridTop)} px above the strip's bottom (covers scroll under it)` };
}

// ---- 3.4.19 (W22, Media polish): the empty state the tour can always see ----

// Pure: what an empty Media page must hold. `parts` counts what was found on screen.
export function mediaEmptyVerdict(parts: { captures: number; box: boolean; icon: boolean; title: boolean; body: boolean; pills: number }): CheckResult | undefined {
  if (parts.captures > 0) return undefined;
  if (!parts.box) return { id: "mediaEmpty", ok: false, why: "no captures and no empty state" };
  const missing = [!parts.icon && "icon", !parts.title && "title", !parts.body && "body", parts.pills < 2 && `pills (${parts.pills} of 2)`].filter(Boolean);
  return missing.length ? { id: "mediaEmpty", ok: false, why: `the empty state lacks ${missing.join(", ")}` } : { id: "mediaEmpty", ok: true };
}
export function checkMediaEmpty(doc: any): CheckResult[] {
  let page = "";
  try { page = doc.documentElement.getAttribute("data-core-page") ?? ""; } catch { page = ""; }
  if (page !== "media" || !mediaJudged3505(doc)) return [];
  const shown = (element: any) => { const r = element ? rect(element) : undefined; return !!r && r.right > r.left && r.bottom > r.top; };
  const one = (selector: string) => { try { return shown(doc.querySelector(selector)); } catch { return false; } };
  let captures = 0, pills = 0;
  try { captures = (Array.from(doc.querySelectorAll("[data-react-nav-root] .Focusable:has(img):not(:has(.Focusable img))")) as any[]).filter(shown).length; } catch { captures = 0; }
  try { pills = (Array.from(doc.querySelectorAll(".core-media-empty .core-media-pill")) as any[]).filter(shown).length; } catch { pills = 0; }
  const verdict = mediaEmptyVerdict({ captures, box: one(".core-media-empty"), icon: one(".core-media-empty .core-media-empty-icon"), title: one(".core-media-empty .core-media-empty-title"),
    body: one(".core-media-empty .core-media-empty-body"), pills });
  return verdict ? [verdict] : [];
}

// ---- 3.4.20 (QUEUE-3.4.15 X6, X8, X16, X9, X17): the tour's probes for this release's fixes ----
//   mediaEmptyPlate  an empty Media page has no wrapper or false capture drawing focus (X6: one #4B545D plate, a line);
//   tabsClear        no line of a game tab's content sits half under its sticky tab row (X8, X16: Game Info, Mods);
//   playColour       a focused Play is exactly #E0314A with no overlay or filter on it (X9: Steam's read #FF567D);
//   downloadsBlue    nothing on the Downloads page is filled with Steam's blue (X17).
const PLAY_FOCUS = /^rgba?\(\s*224,\s*49,\s*74(\s*,\s*1)?\s*\)$/;
// 3.4.22 (Z4): the 3.4.21 "lifted" Play value (#8A1C2C) is withdrawn; every focused Play is #E0314A (PLAY_FOCUS).
// 3.4.21 (Y6): what composites a focused button with something else and no computed colour shows: a blend mode or a
// backdrop filter on it or on any of its holders (14 up), or a holder's own ::before / ::after painted over it. Names
// the first one, so a tour says where a lift comes from instead of only that the colour is off.
export function blendCulprit(element: any, view: any): { why: string; where: string } | undefined {
  try {
    const box = rect(element);
    let child: any = undefined;
    for (let node = element, depth = 0; node && depth < 14 && node.tagName; child = node, node = node.parentElement, depth++) {
      const style = view.getComputedStyle(node);
      const blend = String(style.mixBlendMode ?? "normal"), backdrop = String(style.backdropFilter ?? (style as any).webkitBackdropFilter ?? "none");
      if (blend && blend !== "normal") return { why: `mix-blend-mode ${blend} ${depth ? "on a holder" : "on it"}`, where: label(node) };
      if (backdrop && backdrop !== "none") return { why: `backdrop-filter ${backdrop} ${depth ? "on a holder" : "on it"}`, where: label(node) };
      if (depth === 0) continue;
      for (const pseudo of ["::before", "::after"]) {
        const layer = view.getComputedStyle(node, pseudo);
        if (!layer || !layer.content || layer.content === "none" || layer.display === "none" || Number(layer.opacity ?? 1) === 0) continue;
        const painted = String(layer.backgroundColor ?? "") !== "rgba(0, 0, 0, 0)" || String(layer.backgroundImage ?? "none") !== "none" || String(layer.backdropFilter ?? "none") !== "none";
        const z = Number(layer.zIndex);
        // 3.4.22 (Z10, tour 26 / 27: "a holder's ::before is painted over it (div.romm-game-view)" while the ROM page's
        // Play photographed exactly #E0314A): a positioned ::before comes first in its holder's tree order, so a later
        // positioned (or stacking) child paints over it unless the ::before has a z-index above 0. Only a ::before over
        // a plain static child, one with a positive z-index, or an ::after counts.
        if (!(painted && (layer.position === "absolute" || layer.position === "fixed") && (!Number.isFinite(z) || z >= 0) && box)) continue;
        if (pseudo === "::before" && !(Number.isFinite(z) && z > 0) && child && pathChildAbove(view, child)) continue;
        return { why: `a holder's ${pseudo} is painted over it`, where: label(node) };
      }
    }
  } catch { /* Nothing named. */ }
  return undefined;
}
// 3.4.22 (Z10): whether a holder's child (on the path to the button) paints after the holder's ::before: it is positioned
// or starts a stacking context of its own.
export function pathChildAbove(view: any, child: any): boolean {
  try {
    const style = view.getComputedStyle(child);
    return (style.position && style.position !== "static") || (style.transform && style.transform !== "none") || Number(style.opacity ?? 1) < 1
      || (style.filter && style.filter !== "none") || (style.isolation === "isolate") || (style.willChange && /transform|opacity/.test(String(style.willChange)));
  } catch { return false; }
}
const steamBlueFill = (value: unknown) => {
  const match = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return false;
  const [r, g, b, a] = [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
  return a > 0.05 && b >= 200 && r <= 120 && g >= 120 && b - r >= 100;
};
const pageIs = (doc: any, name: string) => { try { return doc?.documentElement?.getAttribute?.("data-core-page") === name; } catch { return false; } };
export function checkMediaEmptyPlate(doc: any): CheckResult[] {
  if (!pageIs(doc, "media") || !mediaJudged3505(doc)) return [];
  const view = doc.defaultView;
  let empty: any;
  try { empty = doc.querySelector(".core-media-empty"); } catch { empty = undefined; }
  if (!empty || !view) return [];
  const suspects: any[] = [];
  for (let node = empty; node && node !== doc.body && suspects.length < 12; node = node.parentElement) suspects.push(node);
  try { suspects.push(...Array.from(doc.querySelectorAll("[data-react-nav-root] .gpfocus") as ArrayLike<any>).filter((element: any) => !element.closest?.("[data-core-ui-chrome]") && !element.matches?.("button, .DialogButton, [role='tab'], [role='button']")).slice(0, 8)); } catch { /* None. */ }
  for (const element of suspects) {
    let style: any, after: any;
    try { style = view.getComputedStyle(element); after = view.getComputedStyle(element, "::after"); } catch { continue; }
    const line = after && after.content && after.content !== "none" && CRIMSON.test(String(after.backgroundColor ?? "") + String(after.background ?? ""));
    if (showsFocus(style) || line) return [{ id: "mediaEmptyPlate", ok: false, why: "a wrapper of the empty state draws a focus plate or line", where: label(element) }];
  }
  return [{ id: "mediaEmptyPlate", ok: true }];
}
// Pure: a text box cut by the row's bottom edge (part above it, part below), within the row's width.
export function cutByRow(text: Rect, row: Rect, slack = 0.5): boolean {
  return text.top < row.bottom - slack && text.bottom > row.bottom + slack && text.right > row.left && text.left < row.right;
}
export function checkTabsClear(doc: any, dom: { tabRow?: string; steamContainer?: string }): CheckResult[] {
  if (!isGamePage(doc)) return [];
  let rom = false;
  try { rom = !!doc.querySelector(ROM_VIEW); } catch { rom = false; }
  const selector = rom ? ROM_TAB_ROW : dom.tabRow && dom.steamContainer ? `${dom.steamContainer} ${dom.tabRow}` : undefined;
  let row: any;
  try { row = selector ? doc.querySelector(selector) : undefined; } catch { row = undefined; }
  const box = row ? rect(row) : undefined;
  if (!row || !box || box.bottom <= 0) return [];
  const content = rom ? doc.querySelector(ROM_VIEW) : doc.querySelector(dom.steamContainer!);
  if (!content) return [];
  // The row's own names end above its bottom edge, so only content lines can be cut by it.
  let cut: Rect | undefined;
  try {
    const walker = doc.createTreeWalker(content, 4 /* SHOW_TEXT */);
    for (let node = walker.nextNode(), n = 0; node && n < 600 && !cut; node = walker.nextNode(), n++) {
      if (!String(node.textContent ?? "").trim()) continue;
      const range = doc.createRange(); range.selectNodeContents(node);
      for (const r of Array.from(range.getClientRects() as ArrayLike<any>)) { const text = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; if (cutByRow(text, box)) { cut = text; break; } }
    }
  } catch { cut = undefined; }
  return [cut ? { id: "tabsClear", ok: false, why: `a line of the tab's content runs ${Math.round(box.bottom - cut.top)} px under the tab row` } : { id: "tabsClear", ok: true }];
}
export function checkPlayColour(doc: any, play?: string): CheckResult[] {
  if (!isGamePage(doc)) return [];
  const view = doc.defaultView;
  let rom = false;
  try { rom = !!doc.querySelector(ROM_VIEW); } catch { rom = false; }
  const selector = rom ? ROM_PLAY : play;
  let button: any;
  try { button = selector ? Array.from(doc.querySelectorAll(selector) as ArrayLike<any>).find((element: any) => element.classList?.contains("gpfocus") || element.matches?.(":focus")) : undefined; } catch { button = undefined; }
  if (!button || !view) return [];
  let style: any, before: any, after: any;
  try { style = view.getComputedStyle(button); before = view.getComputedStyle(button, "::before"); after = view.getComputedStyle(button, "::after"); } catch { return []; }
  const overlay = [before, after].some(layer => layer && layer.content && layer.content !== "none" && layer.display !== "none" && Number(layer.opacity ?? 1) > 0
    && (String(layer.backgroundColor ?? "") !== "rgba(0, 0, 0, 0)" || String(layer.backgroundImage ?? "none") !== "none"));
  const filtered = String(style.filter ?? "none") !== "none" || Number(style.opacity ?? 1) < 1;
  // 3.4.22 (Z4): Steam's and The Collector's focused Play are both written and seen at #E0314A (no brightening).
  if (!PLAY_FOCUS.test(String(style.backgroundColor ?? ""))) return [{ id: "playColour", ok: false, why: `focused Play is ${style.backgroundColor}, not #E0314A${rom ? "" : " (Steam's)"}`, where: label(button) }];
  const blend = blendCulprit(button, view);
  if (blend) return [{ id: "playColour", ok: false, why: blend.why, where: blend.where }];
  if (overlay || filtered) return [{ id: "playColour", ok: false, why: overlay ? "a layer is drawn over the focused Play" : "focused Play is filtered or translucent", where: label(button) }];
  // 3.4.27 (AS2): the focused Play's background image is Core's white line alone (two radial caps, one linear bar).
  const image = playImageVerdict3427({ focused: true, image: String(style.backgroundImage ?? "none"), where: label(button) })[0];
  if (image && !image.ok) return [{ id: "playColour", ok: false, why: image.why, where: image.where }];
  return [{ id: "playColour", ok: true }];
}
export function checkDownloadsBlue(doc: any, limit = 400): CheckResult[] {
  if (!pageIs(doc, "downloads")) return [];
  const view = doc.defaultView;
  let root: any;
  try { root = doc.querySelector("[data-react-nav-root]") ?? doc.body; } catch { root = undefined; }
  if (!root || !view) return [];
  let elements: any[] = [];
  try { elements = (Array.from(root.querySelectorAll("*") as ArrayLike<any>)).slice(0, limit); } catch { elements = []; }
  const blue = elements.find(element => { try { return !element.closest?.("[data-core-ui-chrome]") && steamBlueFill(view.getComputedStyle(element).backgroundColor); } catch { return false; } });
  return [blue ? { id: "downloadsBlue", ok: false, why: "Steam's blue is still drawn on Downloads", where: label(blue) } : { id: "downloadsBlue", ok: true }];
}

// ---- 3.4.20 (X21, X22, X23): Quick Access ----

const shownRect = (element: any): Rect | undefined => { const r = element ? rect(element) : undefined; return r && r.right > r.left && r.bottom > r.top ? r : undefined; };
const all = (root: any, selector: string): any[] => { try { return Array.from(root.querySelectorAll(selector)) as any[]; } catch { return []; } };

// Pure: Quick Access > Core's main view on one screen. `bottom`: the panel's last row; `footerTop`: Steam's footer (or the
// window's bottom); `overflow`: how far its scroller can still scroll.
export function quickCoreVerdict(seen: { bottom: number; footerTop: number; overflow: number; tiles: number; captions: number; output?: string; titleButtons: boolean; headerReach?: boolean }): CheckResult[] {
  const out: CheckResult[] = [];
  out.push(seen.bottom <= seen.footerTop + 0.5 && seen.overflow <= 1
    ? { id: "quickCore", ok: true }
    : { id: "quickCore", ok: false, why: seen.overflow > 1 ? `the main view scrolls (${Math.round(seen.overflow)} px more)` : `the last row ends ${Math.round(seen.bottom - seen.footerTop)} px under the footer` });
  if (seen.tiles && seen.captions < seen.tiles) out.push({ id: "quickCore", ok: false, why: `${seen.tiles - seen.captions} of ${seen.tiles} tiles have no caption` });
  if (seen.output && /^\d+\s*-\s*/.test(seen.output)) out.push({ id: "quickCore", ok: false, why: `the audio output shows Windows' number ("${seen.output.slice(0, 40)}")` });
  if (!seen.titleButtons) out.push({ id: "quickCore", ok: false, why: "the alert and Jarvis are not on the title row" });
  // 3.4.22 (Z17): the buttons must be the panel's own Focusable row (QuickHeaderRow, data-core-qam-header-at), never a
  // group drawn by the tab title alone (outside the panel's focus tree: the controller cannot reach it).
  if (seen.titleButtons && seen.headerReach === false) out.push({ id: "quickCore", ok: false, why: "the header buttons are outside the panel's focus tree (not reachable with the controller)" });
  return out;
}
export function checkQuickCore(doc: any): CheckResult[] {
  const panel = all(doc, '[data-core-quick-layout="x23"]').find(shownRect);
  if (!panel) return [];
  const view = doc.defaultView;
  const height = Number(view?.innerHeight) || 0;
  let footerTop = height;
  for (const footer of all(doc, '[class*="Footer"]')) { const r = shownRect(footer); if (r && r.top > height / 2) footerTop = Math.min(footerTop, r.top); }
  const rows = all(panel, ":scope > *").map(shownRect).filter((r): r is Rect => !!r);
  const bottom = rows.length ? Math.max(...rows.map(r => r.bottom)) : (shownRect(panel)?.bottom ?? 0);
  let overflow = 0;
  try { for (let node = panel.parentElement, depth = 0; node && depth < 12; node = node.parentElement, depth++) { const style = view?.getComputedStyle?.(node); if (style && /auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight) { overflow = node.scrollHeight - node.clientHeight; break; } } }
  catch { overflow = 0; }
  const tiles = all(panel, ".ph-quick-tile");
  const captions = tiles.filter(tile => { try { return !!String(tile.querySelector(".ph-quick-tile-label")?.textContent ?? "").trim(); } catch { return false; } }).length;
  let output: string | undefined;
  try { output = String(panel.querySelector('[data-core-quick-value="audio-output"]')?.textContent ?? "").trim() || undefined; } catch { output = undefined; }
  // 3.4.23 (AC12, decision 23:45): the title line holds only the alert and Jarvis (and the update count): those icons, when
  // any is drawn, must sit in the title-row group and in the panel's own focus tree (quickHeader fails Settings or Power).
  const icons = all(panel.ownerDocument ?? doc, '[data-core-quick-icon]:is([data-core-quick-icon="jarvis"],[data-core-quick-icon="alerts"],[data-core-quick-icon="updates"])').filter(node => !!shownRect(node));
  const titleButtons = icons.every(icon => { try { return !!icon.closest("[data-core-qam-title-buttons]"); } catch { return false; } });
  const headerReach = icons.length === 0 || icons.some(icon => { try { return !!icon.closest("[data-core-qam-header-at]"); } catch { return false; } });
  return quickCoreVerdict({ bottom, footerTop, overflow, tiles: tiles.length, captions, output, titleButtons, headerReach });
}

// Pure: Jarvis's tab as one screen. `buttons`: the DialogButtons outside the Setup fields; `animatedAtRest`: bars that
// animate while Jarvis is not listening.
export function jarvisQamVerdict(seen: { core: boolean; buttons: number; animatedAtRest: number; input: boolean; typing: boolean }): CheckResult {
  if (!seen.core) return { id: "jarvisQam", ok: false, why: "no voice core" };
  if (seen.buttons > 6) return { id: "jarvisQam", ok: false, why: `${seen.buttons} buttons (the wall is back)` };
  if (seen.animatedAtRest > 0) return { id: "jarvisQam", ok: false, why: "the bars move while Jarvis is not listening" };
  if (seen.input && !seen.typing) return { id: "jarvisQam", ok: false, why: "an input box stays on screen" };
  return { id: "jarvisQam", ok: true };
}
export function checkJarvisQam(doc: any): CheckResult[] {
  const tab = all(doc, '[data-core-jarvis-layout="x21"]').find(shownRect);
  if (!tab) return [];
  const view = doc.defaultView;
  const buttons = all(tab, ".DialogButton").filter(button => { try { return !button.closest(".core-jarvis-setup-drawer") && !!shownRect(button); } catch { return true; } }).length;
  const animatedAtRest = all(tab, '.core-jarvis-orb[data-listening="false"] .core-jarvis-orb-bar').filter(bar => { try { return String(view?.getComputedStyle?.(bar).animationName ?? "none") !== "none"; } catch { return false; } }).length;
  const typing = all(tab, "[data-core-jarvis-typing]").length > 0;
  const input = all(tab, "input").filter(input => { try { return !input.closest(".core-jarvis-setup-drawer"); } catch { return true; } }).some(shownRect);
  return [jarvisQamVerdict({ core: !!all(tab, "[data-core-jarvis-core]").find(shownRect), buttons, animatedAtRest, input, typing })];
}

// A green unread dot (Steam's own), as a colour: clearly more green than red or blue.
export function isGreen(value: unknown): boolean {
  const match = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return false;
  const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])], alpha = match[4] === undefined ? 1 : Number(match[4]);
  return alpha > 0.2 && g >= 120 && g - r >= 50 && g - b >= 40;
}
export function notificationsVerdict(seen: { rows: number; unread: number; green: number; kickers: string[]; grouped: boolean; pill: boolean }): CheckResult[] {
  if (!seen.rows) return [];
  const out: CheckResult[] = [seen.green ? { id: "notifications", ok: false, why: `${seen.green} green dot(s): Steam's unread mark` } : { id: "notifications", ok: true }];
  if (seen.unread && !seen.pill) out.push({ id: "notifications", ok: false, why: "unread entries but no unread pill" });
  if (seen.grouped) {
    const want = [seen.unread ? "new" : "", seen.rows > seen.unread ? "earlier" : ""].filter(Boolean);
    if (want.join(" ") !== seen.kickers.join(" ")) out.push({ id: "notifications", ok: false, why: `kickers ${seen.kickers.join(" ") || "none"}, wanted ${want.join(" ")}` });
  }
  return out;
}
export function checkQamNotifications(doc: any): CheckResult[] {
  const rows = all(doc, "[data-core-notif]").filter(shownRect);
  if (!rows.length) return [];
  const view = doc.defaultView;
  const unread = rows.filter(row => row.getAttribute("data-core-notif") === "new").length;
  let green = 0;
  for (const row of rows.slice(0, 40)) for (const node of all(row, "*").slice(0, 60)) {
    try { const style = view?.getComputedStyle?.(node); if (style && shownRect(node) && (isGreen(style.backgroundColor) || (isGreen(style.fill) && /svg|circle|path/i.test(node.tagName)))) green++; } catch { /* Next node. */ }
  }
  const kickers = all(doc, "[data-core-notif-kicker]").filter(shownRect).map(node => String(node.getAttribute("data-core-notif-kicker")));
  const first = rows[0]?.parentElement;
  const states = rows.map(row => row.getAttribute("data-core-notif"));
  const grouped = rows.every(row => row.parentElement === first) && (states.indexOf("earlier") < 0 || states.lastIndexOf("new") < states.indexOf("earlier"));
  return notificationsVerdict({ rows: rows.length, unread, green, kickers, grouped, pill: !!all(doc, "[data-core-notif-pill]").find(shownRect) });
}

// ---- 3.4.21 (QUEUE-3.4.15 Y4, Y8, Y11, Y12, Y15, Y16, Y17): the agent m4/3421-pages probes ----
// Each selector below is one the 3.4.20 tour's snapshots show (named per check), unless said otherwise.
//   mediaEmptyCentred  the empty Media state is centred on the page (tour 33: .core-media-empty's left edge sat at the
//                      page's centre, X6 having cleared its centring);
//   powerMenu          the power menu is on an opaque backdrop, Steam's "Power" title is not drawn, Steam's focused row is
//                      written lifted (tour 54: .FullModalOverlay > .ModalOverlayBackground, .BasicUIContextMenu > the
//                      header beside the box holding [data-core-power-menu], .contextMenuItem);
//   quickCoreRows      Quick Access > Core's rows sit on the Starfield with no box, and TV picture shows its mode
//                      ([data-core-quick-layout="x23"] .ph-quick-row: Core's own marks; the tour's Quick Access window
//                      was not captured in 3.4.20, so these are proven against ControlCenter.tsx, not a snapshot);
//   usageBars          Usage's storage and network bars are near empty while idle (data-core-usage, CoreUsage.tsx);
//   downloadsFont      Downloads' idle line is in Core's text face (tour 35: .core-downloads-line, "Core Display");
//   settingsHeading    a Core page in Steam Settings names itself once (tour 41-43: .DialogHeader and
//                      [data-core-page-head] h2 both "Streaming" / "Plugins" / "Health");
//   settingsBlue       nothing in Steam Settings' page column is filled with Steam's blue (.DialogContent_InnerWidth);
//   healthPlumbing     Health's status shows no Windows path and no "RomM" (tour 43: [data-core-health-status]).
const routeIs = (doc: any, name: string) => { try { return doc?.documentElement?.getAttribute?.("data-core-route") === name; } catch { return false; } };
const alphaOf = (value: unknown) => { const match = /rgba?\(\s*\d+[,\s]+\d+[,\s]+\d+(?:[,\s/]+([\d.]+))?/.exec(String(value ?? "")); return match ? (match[1] === undefined ? 1 : Number(match[1])) : 0; };
const rgbIs = (value: unknown, r: number, g: number, b: number) => new RegExp(`^rgba?\\(\\s*${r},\\s*${g},\\s*${b}(\\s*,\\s*1)?\\s*\\)$`).test(String(value ?? "").trim());

// Pure: whether a box is centred on the page across (within `share` of the page's width).
export function centredVerdict(box: Rect, width: number, share = 0.08): CheckResult {
  const off = (box.left + box.right) / 2 - width / 2;
  return Math.abs(off) <= width * share ? { id: "mediaEmptyCentred", ok: true } : { id: "mediaEmptyCentred", ok: false, why: `the empty state sits ${Math.round(off)} px ${off > 0 ? "right" : "left"} of the centre` };
}
export function checkMediaEmptyCentred(doc: any): CheckResult[] {
  if (!pageIs(doc, "media")) return [];
  const box = shownRect(all(doc, ".core-media-empty")[0]);
  const width = Number(doc.defaultView?.innerWidth) || 0;
  return box && width ? [centredVerdict(box, width)] : [];
}

// 3.4.26 (AM6): whether the power menu's Starfield canvas covers the window with an opaque black. Pure.
export function powerStarsCover3426(box: Rect | undefined, width: number, height: number, fill: string): boolean {
  return !!box && width > 0 && height > 0 && box.left <= 1 && box.top <= 1 && box.right >= width - 1 && box.bottom >= height - 1 && rgbKey(fill) === "0,0,0" && alpha3426(fill) >= 0.99;
}
// 3.4.26 (AM4): whether Play is on screen (screen one). Pure.
export function playOnScreen3426(box: Rect | undefined, height: number): boolean { return !!box && height > 0 && box.top >= 0 && box.bottom <= height; }
// 3.5.3: a page scrolled further than this share of its window is a capture scrolled to the tab row (playStill skips it).
export const PLAY_STILL_TAB_SHARE = 0.5;
export function playStillTabCapture(scrollTop: number, height: number): boolean { return height > 0 && scrollTop > height * PLAY_STILL_TAB_SHARE; }
export function checkPowerMenu(doc: any): CheckResult[] {
  const list = all(doc, "[data-core-power-list]").find(shownRect);
  if (!list) return [];
  const view = doc.defaultView;
  const out: CheckResult[] = [];
  const dim = all(doc, ".FullModalOverlay:has([data-core-power-menu]) > .ModalOverlayBackground")[0];
  // 3.4.26 (AM6, tour 3.4.25 81: "transparent" while the capture showed the stars behind the menu): the screen behind the
  // menu is the power menu host's own Starfield (canvas[data-core-ui-stars="power-menu"], live, fixed, 0,0 1348x758, black,
  // inside contextmenu.contextMenuContents div.oZw50c4oJ6-r0HP8UWv25), not the overlay, which stays clear on purpose.
  const cover = all(doc, 'canvas[data-core-ui-stars="power-menu"][data-core-ui-live]').find(canvas => powerStarsCover3426(shownRect(canvas), Number(view?.innerWidth) || 0, Number(view?.innerHeight) || 0, String(view?.getComputedStyle?.(canvas)?.backgroundColor ?? "")));
  if (cover) out.push({ id: "powerMenu", ok: true });
  else try {
    const fill = dim ? view.getComputedStyle(dim) : undefined;
    out.push(!fill || (alphaOf(fill.backgroundColor) >= 0.99 && String(fill.backdropFilter ?? "none") === "none")
      ? { id: "powerMenu", ok: true } : { id: "powerMenu", ok: false, why: `the screen behind the menu shows through (${fill.backgroundColor}${String(fill.backdropFilter ?? "none") !== "none" ? `, ${fill.backdropFilter}` : ""})`, where: label(dim) });
  } catch { /* Not read. */ }
  const title = all(doc, ".BasicUIContextMenu:has([data-core-power-menu]) > :not(:has([data-core-power-menu]))").find(element => shownRect(element) && String(element.textContent ?? "").trim());
  if (title) out.push({ id: "powerMenu", ok: false, why: `Steam's title "${String(title.textContent).trim().slice(0, 20)}" is drawn above the menu`, where: label(title) });
  const focused = all(list, ".contextMenuItem").find(element => element.classList?.contains("gpfocus"));
  // 3.4.22 (Z4): Steam's focused row is the standard's #4B545D plate (the 3.4.21 "lifted" #2A2F36 showed as written).
  try { if (focused && !rgbIs(view.getComputedStyle(focused).backgroundColor, 75, 84, 93)) out.push({ id: "powerMenu", ok: false, why: `Steam's focused row is ${view.getComputedStyle(focused).backgroundColor}, not #4B545D`, where: label(focused) }); } catch { /* Not read. */ }
  return out;
}

export function checkQuickCoreRows(doc: any): CheckResult[] {
  const panel = all(doc, '[data-core-quick-layout="x23"]').find(shownRect);
  if (!panel) return [];
  const view = doc.defaultView;
  const out: CheckResult[] = [];
  const boxed = all(panel, ".ph-quick-row").find(row => { try { return shownRect(row) && !row.classList.contains("gpfocus") && alphaOf(view.getComputedStyle(row).backgroundColor) > 0.1; } catch { return false; } });
  out.push(boxed ? { id: "quickCoreRows", ok: false, why: `a row sits in a box (${view.getComputedStyle(boxed).backgroundColor})`, where: String(boxed.getAttribute("data-core-quick") ?? label(boxed)) } : { id: "quickCoreRows", ok: true });
  const tv = all(panel, '[data-core-quick-value="tv"]')[0];
  if (tv && !String(tv.textContent ?? "").trim()) out.push({ id: "quickCoreRows", ok: false, why: "TV picture shows no value" });
  return out;
}

// Pure: an idle reading ("0 B/s" to "999 KB/s") whose bar is drawn more than a quarter full.
export function idleBarVerdict(lines: Array<{ key: string; value: string; fill: number }>): CheckResult[] {
  const full = lines.find(line => /^\d+(\.\d+)?\s*(B|KB)\/s$/.test(line.value.trim()) && line.fill > 0.25);
  return lines.length ? [full ? { id: "usageBars", ok: false, why: `${full.key} is idle (${full.value}) but its bar is ${Math.round(full.fill * 100)}% full` } : { id: "usageBars", ok: true }] : [];
}
export function checkUsageBars(doc: any): CheckResult[] {
  const lines = all(doc, '[data-core-quick-panel="usage"] :is([data-core-usage^="disk:"],[data-core-usage="network"])').filter(shownRect).map(line => {
    const value = String(line.querySelector(".core-usage-value")?.textContent ?? "");
    const bar = line.querySelector(".core-usage-bar"), inner = bar?.firstElementChild;
    const outer = shownRect(bar), fill = inner ? rect(inner) : undefined;
    return { key: String(line.getAttribute("data-core-usage")), value, fill: outer && fill ? Math.max(0, fill.right - fill.left) / Math.max(1, outer.right - outer.left) : 0 };
  });
  return idleBarVerdict(lines);
}

export function checkDownloadsFont(doc: any): CheckResult[] {
  const line = all(doc, ".core-downloads-line").find(shownRect);
  if (!line) return [];
  let family = "";
  try { family = String(doc.defaultView.getComputedStyle(line).fontFamily ?? ""); } catch { family = ""; }
  return [/^\s*"?(Core Display|Rajdhani)/i.test(family) ? { id: "downloadsFont", ok: false, why: `the idle line is in the display face (${family.slice(0, 40)})`, where: label(line) } : { id: "downloadsFont", ok: true }];
}

export function checkSettingsHeading(doc: any): CheckResult[] {
  if (!routeIs(doc, "settings")) return [];
  const header = all(doc, ".DialogHeader").find(shownRect);
  if (!header) return [];
  const name = String(header.textContent ?? "").trim().toLowerCase();
  const twin = all(doc, "[data-core-page-head] h2, [data-core-settings-section] h2").find(element => shownRect(element) && String(element.textContent ?? "").trim().toLowerCase() === name);
  return [twin ? { id: "settingsHeading", ok: false, why: `"${name}" is named twice (Steam's header and Core's page head)`, where: label(twin) } : { id: "settingsHeading", ok: true }];
}

export function checkSettingsBlue(doc: any, limit = 900): CheckResult[] {
  if (!routeIs(doc, "settings")) return [];
  const column = all(doc, ".DialogContent_InnerWidth")[0];
  const view = doc.defaultView;
  if (!column || !view) return [];
  const blue = all(column, "*").slice(0, limit).find(element => {
    try { if (!shownRect(element)) return false; const style = view.getComputedStyle(element); return steamBlueFill(style.backgroundColor) || (/gradient/i.test(String(style.backgroundImage)) && /rgba?\([^)]*\)/.test(String(style.backgroundImage)) && String(style.backgroundImage).match(/rgba?\([^)]*\)/g)!.some(steamBlueFill)); } catch { return false; }
  });
  return [blue ? { id: "settingsBlue", ok: false, why: "Steam's blue is drawn in Settings", where: `${label(blue)} "${String(blue.textContent ?? "").trim().slice(0, 24)}"` } : { id: "settingsBlue", ok: true }];
}

export const HEALTH_PLUMBING = /\bRomM\b|\b[A-Za-z]:\\/;
export function checkHealthPlumbing(doc: any): CheckResult[] {
  const status = all(doc, "[data-core-health-status]")[0];
  const view = doc.defaultView;
  if (!status || !view) return [];
  const text = visibleText(status, { width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0 });
  const found = HEALTH_PLUMBING.exec(text);
  return [found ? { id: "healthPlumbing", ok: false, why: `Health shows "${found[0]}"` } : { id: "healthPlumbing", ok: true }];
}

export function checks3421(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [checkMediaEmptyCentred, checkPowerMenu, checkQuickCoreRows, checkUsageBars, checkDownloadsFont, checkSettingsHeading, checkSettingsBlue, checkHealthPlumbing]) {
    try { out.push(...check(doc)); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.22 (QUEUE-3.4.15 Z3, Z21, ...): the agent m4/3422-pages probes ----
//   achievementsData  Home > Achievements is never empty while a source answered something (Z3: the tab drew "Unlock an
//                     achievement..." after every Steam answer had been misread). CoreAchievementsTab.tsx marks its own
//                     root: data-core-achtab-state (loading | read), data-core-achtab-data (data | none | unknown),
//                     data-core-achtab-shown (entries drawn).
export function achievementsVerdict(seen: { state: string; data: string; shown: number }): CheckResult[] {
  if (seen.state !== "read") return [];
  if (seen.data === "data" && seen.shown <= 0) return [{ id: "achievementsData", ok: false, why: "the tab is empty while a source answered achievements (see the home-achievements notes)" }];
  return [{ id: "achievementsData", ok: true }];
}
export function checkAchievementsData(doc: any): CheckResult[] {
  const root = all(doc, "[data-core-achtab-state]").find(shownRect);
  if (!root) return [];
  return achievementsVerdict({ state: String(root.getAttribute("data-core-achtab-state")), data: String(root.getAttribute("data-core-achtab-data")), shown: Number(root.getAttribute("data-core-achtab-shown")) || 0 });
}

// 3.4.22 (Z21): a toggle is a pill. Its rail's corner radius is half its height (within a pixel), and nothing around the
// rail (the Toggle holding it) paints a box of its own: the 3.4.21 snapshot's square toggles were the Toggle filled
// crimson at 4 px while the rail itself measured round, so the rail alone could not see it.
export type ToggleShapeSeen = { railWidth: number; railHeight: number; railRadius?: number; holderFill: number; holderRadius?: number; where?: string };
export function toggleShapeVerdict(toggles: ToggleShapeSeen[]): CheckResult[] {
  const sized = toggles.filter(item => item.railWidth > 0 && item.railHeight > 0);
  if (!sized.length) return [];
  const square = sized.find(item => item.railRadius !== undefined && item.railRadius < item.railHeight / 2 - 1);
  if (square) return [{ id: "toggleShape", ok: false, why: `a square rail: radius ${Math.round(square.railRadius!)} px on a ${Math.round(square.railHeight)} px rail`, where: square.where }];
  const boxed = sized.find(item => item.holderFill > 0.05 && (item.holderRadius ?? 0) < item.railHeight / 2 - 1);
  if (boxed) return [{ id: "toggleShape", ok: false, why: `the toggle around the rail paints a box (radius ${Math.round(boxed.holderRadius ?? 0)} px)`, where: boxed.where }];
  return [{ id: "toggleShape", ok: true }];
}
export function checkToggleShape(doc: any, dom: { toggle?: string; toggleRail?: string }): CheckResult[] {
  const view = doc?.defaultView;
  if (!view || !dom.toggleRail) return [];
  const seen: ToggleShapeSeen[] = [];
  for (const rail of all(doc, dom.toggleRail).slice(0, 24)) {
    try {
      const r = shownRect(rail);
      if (!r) continue;
      const height = r.bottom - r.top, style = view.getComputedStyle(rail);
      const holder = (dom.toggle ? rail.closest?.(dom.toggle) : null) ?? rail.parentElement;
      const held = holder && holder !== rail ? view.getComputedStyle(holder) : undefined;
      seen.push({ railWidth: r.right - r.left, railHeight: height, railRadius: trackRadius(style.borderTopLeftRadius, height),
        holderFill: held ? alphaOf(held.backgroundColor) : 0, holderRadius: held ? trackRadius(held.borderTopLeftRadius, height) : undefined, where: label(holder ?? rail) });
    } catch { /* Next. */ }
  }
  return toggleShapeVerdict(seen);
}

export function checksPages3422(doc: any, dom: { toggle?: string; toggleRail?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [() => checkAchievementsData(doc), () => checkToggleShape(doc, dom)]) {
    try { out.push(...check()); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.22 (Z19, Z32, Vonn's videos: the Steam menu showed no focus while moving, at home and in a game's overlay) ----
// In a Steam menu window (MainMenu_uid*), the focused row must carry Core's row focus: the #4B545D plate and the crimson
// left bar (a background layer). `where` names the focused element's classes either way, so the tour logs which element
// carries .gpfocus there. Pure verdict; checkSteamMenuFocus reads the window.
export function steamMenuFocusVerdict(seen: { classes: string; background: string; image: string }): CheckResult {
  const plate = /rgb\(\s*75,\s*84,\s*93\s*\)|#4B545D/i.test(seen.background);
  const bar = CRIMSON.test(seen.image);
  const where = seen.classes.slice(0, 120);
  if (plate && bar) return { id: "steamMenuFocus", ok: true, where };
  return { id: "steamMenuFocus", ok: false, why: !plate && !bar ? "the focused Steam menu row shows no focus (no plate, no left bar)" : !plate ? "the focused Steam menu row has no #4B545D plate" : "the focused Steam menu row has no crimson left bar", where };
}
export function checkSteamMenuFocus(doc: any): CheckResult[] {
  try {
    if (!/^MainMenu/i.test(String(doc?.title ?? ""))) return [];
    const view = doc.defaultView;
    const focused = all(doc, ".gpfocus").filter(node => !!shownRect(node)).pop();
    if (!focused || !view) return [];
    // The row: the focused element, or the nearest focusable row around a focused child (a row wraps its label).
    const style = view.getComputedStyle(focused);
    return [steamMenuFocusVerdict({ classes: String(focused.className?.baseVal ?? focused.className ?? ""), background: String(style?.backgroundColor ?? ""), image: String(style?.backgroundImage ?? "") })];
  } catch { return []; }
}

// 3.4.22 (Z20): off the Search page no clear or voice chip of Core's is drawn in Steam's top-bar field (the stray "--").
export function searchChipsVerdict(seen: { page: string; chips: number }): CheckResult[] {
  if (seen.page === "search") return [];
  return [seen.chips > 0 ? { id: "searchChips", ok: false, why: `${seen.chips} search chip(s) drawn off the Search page` } : { id: "searchChips", ok: true }];
}
export function checkSearchChips(doc: any): CheckResult[] {
  try {
    const page = String(doc?.documentElement?.getAttribute?.("data-core-page") ?? "");
    const chips = all(doc, "[data-core-search-clear],[data-core-search-voice]").filter(node => !!shownRect(node)).length;
    if (!chips && page !== "search") return [];
    return searchChipsVerdict({ page, chips });
  } catch { return []; }
}

// ---- 3.4.23 (agent m4/3423-perf: AB1-AB3, AC1, AC2, AC7, AC8): checks that find this round's list by themselves ----
//   libraryLinePaint  the focused Library cover's crimson line is what paints at its own place: a hit test at three points
//                     along the line (its ::after taking pointer events for that read only) answers the cover itself; else
//                     the element on top is named with its z-index / opacity / position chain up to the cover, and the
//                     line's own computed box (AC2: the line "still invisible on the TV", the 3.4.22 libraryLine probe
//                     passing on computed style alone).
//   brandIcon         the open console tab's icon is tinted in its family's brand colour (a mask over the icon, the brand
//                     fill), the other tabs' icons are not, and one tab only carries a marker (AC2).
//   achievementsLoading  Home > Achievements does not sit on its "…" loading marks: a tab mounted more than
//                     ACH_LOADING_MAX_MS ago still loading fails (AB3).
//   achievementsArt   the Closest to 100% covers are 2:3 portrait boxes, the art drawn whole (no cover crop of art of
//                     another shape) and no blurred fill (AC1).
//   appsPage          the Apps page shows no teal or light plate, and an empty page shows the row of TV / media apps
//                     already in Steam when there are any (AC1).
//   headerDownload    while Steam downloads: Core's crimson arc around the avatar is drawn and Steam's own download icon
//                     is not (AC7).
//   searchIcon        the focused search field's magnifier is clear of the crimson bar (4 px air) and not clipped (AC8).
//   truncatedTitle    no heading or tab label is cut with an ellipsis (scrollWidth over clientWidth).
//   runawayIcon       no title or header icon (an svg, or a logo picture on a Core or plugin page) is drawn larger than
//                     RUNAWAY_ICON_PX square (Awesome Mix's 280 px cassette, AC5).
// And per Library capture its chrome (libraryChromeGeometry): the strip, the footer and the grid's top edge, compared
// across captures by the tour's library-chrome step.

export type Box = { top: number; height: number };
export type LibraryChrome = { strip?: Box; footer?: Box; gridTop?: number; shown?: boolean; key?: string };
const boxOf = (r: Rect): Box => ({ top: Math.round(r.top * 10) / 10, height: Math.round((r.bottom - r.top) * 10) / 10 });
export function libraryChromeGeometry(doc: any): LibraryChrome | undefined {
  const scroller = all(doc, "[data-core-library-scroller]").find(shownRect);
  if (!scroller) return undefined;
  const view = doc.defaultView;
  const height = Number(view?.innerHeight) || 0;
  const strip = all(doc, "[data-core-focus-strip]")[0];
  const stripBox = strip && !strip.hidden ? shownRect(strip) : undefined;
  const footer = all(doc, "[data-core-ui-chrome]:not([data-core-ui-header])").map(element => ({ element, r: shownRect(element) }))
    .find(item => !!item.r && height > 0 && item.r.bottom >= height - 2 && item.r.top > height / 2)?.r;
  const grid = shownRect(scroller);
  return { ...(stripBox ? { strip: boxOf(stripBox) } : {}), ...(footer ? { footer: boxOf(footer) } : {}), ...(grid ? { gridTop: Math.round(grid.top * 10) / 10 } : {}), shown: !!stripBox || !strip };
}

// The paint chain from `node` up to (not including) `stop`: tag.class z / opacity / position, nearest first.
export function paintChain(node: any, stop: any, view: any, depth = 8): string {
  const parts: string[] = [];
  try {
    for (let current = node, n = 0; current && current !== stop && n < depth; current = current.parentElement, n++) {
      const style = view.getComputedStyle(current);
      parts.push(`${label(current)} z=${style.zIndex} op=${style.opacity} pos=${style.position}${style.transform && style.transform !== "none" ? " tf" : ""}${style.willChange && style.willChange !== "auto" ? ` wc=${style.willChange}` : ""}${style.isolation === "isolate" ? " iso" : ""}`);
    }
  } catch { /* What was read. */ }
  return parts.join(" < ").slice(0, 300);
}
export const LINE_PROBE_ATTRIBUTE = "data-core-line-probe";
export const LINE_PROBE_SELECTOR = `html [${LINE_PROBE_ATTRIBUTE}][${LINE_PROBE_ATTRIBUTE}]${":not(#core-line-probe)".repeat(12)}`;
// Pure: the verdict from the three hits (true: the cover itself answered) and what was on top.
export function linePaintVerdict(seen: { hits: boolean[]; top?: string; chain?: string; line: string }): CheckResult {
  if (seen.hits.length && seen.hits.every(Boolean)) return { id: "libraryLinePaint", ok: true };
  if (!seen.hits.length) return { id: "libraryLinePaint", ok: true, where: "not measured" };
  return { id: "libraryLinePaint", ok: false, why: `the line is not on top (${seen.hits.filter(Boolean).length}/${seen.hits.length} points): ${seen.top ?? "nothing"} paints over it; ${seen.line}`.slice(0, 220), where: (seen.chain ?? "").slice(0, 300) };
}
export function checkLibraryLinePaint(doc: any, cover: any): CheckResult[] {
  if (!cover?.closest?.("[data-core-library-scroller]")) return [];
  const view = doc?.defaultView;
  const box = shownRect(cover);
  if (!view || !box) return [];
  let after: any;
  try { after = view.getComputedStyle(cover, "::after"); } catch { after = undefined; }
  if (!after || !after.content || after.content === "none") return [{ id: "libraryLinePaint", ok: false, why: "the focused cover draws no ::after line" }];
  const blend = String(after.mixBlendMode ?? "normal"), clip = String(after.clipPath ?? "none"), mask = String(after.webkitMaskImage ?? after.maskImage ?? "none");
  const line = `line pos=${after.position} dsp=${after.display} ${after.width}x${after.height} bottom=${after.bottom} left=${after.left} z=${after.zIndex} op=${after.opacity} vis=${after.visibility} blend=${blend}${clip !== "none" ? ` clip=${clip.slice(0, 30)}` : ""}${mask !== "none" ? " mask" : ""} tf=${String(after.transform).slice(0, 40)}`;
  // A line blended into the art (Steam's own ::after blend mode) reads as no line on bright covers.
  if (blend !== "normal" || clip !== "none" || mask !== "none") return [{ id: "libraryLinePaint", ok: false, why: `the line is blended or clipped into the art: ${line}`.slice(0, 220) }];
  // The line's centre: inside the cover's bottom edge (its bottom offset and half its height, scaled with the cover).
  const scale = (box.right - box.left) / Math.max(1, Number(cover.offsetWidth) || (box.right - box.left));
  const bottom = (parseFloat(after.bottom) || 4) + (parseFloat(after.height) || 3) / 2;
  // 3.4.27 (AS7): the line may sit under the cover (its ::after's top past the cover's height): read it from the top.
  const lineTop = parseFloat(after.top), coverHeight = Number(cover.offsetHeight) || 0;
  const under = Number.isFinite(lineTop) && coverHeight > 0 && lineTop >= coverHeight - 0.5;
  const y = under ? box.top + (lineTop + (parseFloat(after.height) || 3) / 2) * scale : box.bottom - bottom * scale, mid = (box.left + box.right) / 2;
  const style = doc.createElement("style");
  // 3.4.24 (AD2): the probe must out-rank Core's own line rule (pointer-events:none !important behind several id-weight
  // boosts), or the hit test reads through the line to whatever is under it (3.4.23: tvCvy... inside the cover, the grid
  // itself outside it, on every Library capture).
  style.textContent = `${LINE_PROBE_SELECTOR}::after{pointer-events:auto !important}`;
  const hits: boolean[] = [];
  let top: any;
  try {
    doc.head.appendChild(style);
    cover.setAttribute(LINE_PROBE_ATTRIBUTE, "");
    for (const dx of [-8, 0, 8]) {
      const hit = doc.elementFromPoint(mid + dx * scale, y);
      const ok = hit === cover;
      hits.push(ok);
      if (!ok && !top) top = hit;
    }
  } catch { /* Not measured. */ }
  finally { try { cover.removeAttribute(LINE_PROBE_ATTRIBUTE); style.remove(); } catch { /* Gone. */ } }
  // 3.4.28 (AW4, 17-library-retro.json: the hit answered div._3vHkmRShhzwd67_MtEq8-n, the grid, the cover's own ancestor):
  // an ancestor paints under the cover's positioned subtree, so its answer is the hit test falling through Steam's cover,
  // not a paint over the line (the capture shows the line). Reported as such; the stacking itself is libraryLineStack's.
  if (top && hits.length && fellThrough3428(top, cover)) return [{ id: "libraryLinePaint", ok: true, where: `hit test fell through to ${label(top)} (an ancestor of the cover)` }];
  // 3.5.1 (tour 3.5.0, 22 warnings: "div._3vHkmRShhzwd67_MtEq8-n (outside the cover) paints over it", while the captures
  // show the line): the line sits under the cover, in the gap where the grid's next row box begins. A box that draws
  // nothing (no fill, no image, no shadow, no border) answers the hit test without painting over the line.
  if (top && hits.length && !cover.contains(top) && drawsNothing3501(top, view)) return [{ id: "libraryLinePaint", ok: true, where: `hit test answered by ${label(top)}, which draws nothing` }];
  const chain = top ? paintChain(top, cover.contains(top) ? cover : null, view) : undefined;
  return [linePaintVerdict({ hits, top: top ? `${label(top)}${cover.contains(top) ? " (inside the cover)" : " (outside the cover)"}` : undefined, chain, line })];
}

// AC2: the brand colours of the console tabs (equal to coreUiStyles.ts LIBRARY_BRAND_COLOURS; a test keeps them equal).
export const BRAND_COLOURS: Record<string, string> = { playstation: "#3E8BFF", nintendo: "#E60012", sega: "#0089CF", xbox: "#107C10", retro: "#FF8A1F" };
export function brandIconVerdict(tabs: Array<{ tone?: string; selected: boolean; fill: string; masked: boolean; lines: number }>): CheckResult[] {
  if (!tabs.length) return [];
  const out: CheckResult[] = [];
  const open = tabs.find(tab => tab.selected);
  if (open?.tone && BRAND_COLOURS[open.tone]) {
    const want = hexKey(BRAND_COLOURS[open.tone]);
    out.push(open.masked && open.fill === want ? { id: "brandIcon", ok: true } : { id: "brandIcon", ok: false, why: `the open ${open.tone} tab's icon is ${open.masked ? `rgb(${open.fill || "none"})` : "not tinted (no mask)"}, not ${BRAND_COLOURS[open.tone]}` });
  }
  const stray = tabs.find(tab => !tab.selected && tab.masked && tab.fill !== "" && tab.fill !== "0,0,0");
  if (stray) out.push({ id: "brandIcon", ok: false, why: `a tab that is not open (${stray.tone ?? "?"}) has a tinted icon` });
  const marked = tabs.filter(tab => tab.lines > 0).length;
  if (marked > 1) out.push({ id: "brandIcon", ok: false, why: `${marked} tabs carry a marker (one only)` });
  if (!out.length) out.push({ id: "brandIcon", ok: true });
  return out;
}
export function checkBrandIcons(doc: any, dom: { tabTitle?: string; tabSelected?: string }): CheckResult[] {
  const view = doc?.defaultView;
  if (!view || !pageIs(doc, "library")) return [];
  const tabs = all(doc, "[data-core-tab][data-core-icon]").filter(shownRect).slice(0, 14);
  if (!tabs.length) return [];
  const seen = tabs.map(tab => {
    const title = dom.tabTitle ? tab.querySelector?.(dom.tabTitle) : null;
    let fill = "", masked = false, lines = 0;
    try {
      const icon = view.getComputedStyle(title ?? tab, "::before");
      const mask = String(icon.webkitMaskImage ?? icon.maskImage ?? "none");
      masked = mask !== "none" && mask !== "";
      fill = masked ? rgbKey(String(icon.backgroundColor ?? "")) : "";
      const marker = view.getComputedStyle(title ?? tab, "::after");
      if (marker && marker.content && marker.content !== "none" && Number(marker.opacity) > 0.5 && CRIMSON.test(String(marker.backgroundColor ?? ""))) lines++;
    } catch { /* Not read. */ }
    const selected = (dom.tabSelected ? !!tab.matches?.(dom.tabSelected) : false) || tab.getAttribute?.("aria-selected") === "true";
    return { tone: tab.getAttribute?.("data-core-tone") ?? undefined, selected, fill, masked, lines };
  });
  return brandIconVerdict(seen);
}

// AB3: a tab still loading this long after it mounted is stuck (the TV filled it later; the tour must see why).
export const ACH_LOADING_MAX_MS = 8000;
export function achievementsLoadingVerdict(seen: { state: string; ageMs: number; marks: number }): CheckResult[] {
  if (seen.state !== "loading" && seen.marks === 0) return [{ id: "achievementsLoading", ok: true }];
  if (seen.ageMs < ACH_LOADING_MAX_MS) return [];
  return [{ id: "achievementsLoading", ok: false, why: `still loading ${Math.round(seen.ageMs / 1000)} s after the tab opened (${seen.marks} "…" mark(s) on screen)` }];
}
export function checkAchievementsLoading(doc: any, now: number = Date.now()): CheckResult[] {
  const root = all(doc, "[data-core-achtab-state]").find(shownRect);
  if (!root) return [];
  const since = Number(root.getAttribute("data-core-achtab-since")) || 0;
  const marks = all(root, ".core-ach-quiet").filter(element => String(element.textContent ?? "").trim() === "…").length;
  return achievementsLoadingVerdict({ state: String(root.getAttribute("data-core-achtab-state")), ageMs: since ? now - since : ACH_LOADING_MAX_MS, marks });
}

// AC1: the covers of Closest to 100%.
export function achievementsArtVerdict(arts: Array<{ width: number; height: number; fit: string; natural?: number; blurred: boolean }>): CheckResult[] {
  if (!arts.length) return [];
  const notPortrait = arts.find(art => art.width > 0 && Math.abs(art.height / art.width - 1.5) > 0.05);
  if (notPortrait) return [{ id: "achievementsArt", ok: false, why: `a cover box is ${Math.round(notPortrait.width)}x${Math.round(notPortrait.height)}, not 2:3` }];
  const cropped = arts.find(art => art.fit === "cover" && art.natural !== undefined && Math.abs(art.natural - 1.5) > 0.05);
  if (cropped) return [{ id: "achievementsArt", ok: false, why: `a cover of shape ${cropped.natural!.toFixed(2)}:1 is cropped (object-fit: cover)` }];
  if (arts.some(art => art.blurred)) return [{ id: "achievementsArt", ok: false, why: "a blurred fill is drawn behind a cover" }];
  return [{ id: "achievementsArt", ok: true }];
}
export function checkAchievementsArt(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const arts = all(doc, ".core-ach-card .core-ach-art").filter(shownRect).slice(0, 8).map(art => {
    const r = shownRect(art)!;
    const img = art.querySelector?.("img");
    let fit = "", natural: number | undefined, blurred = false;
    try {
      if (img) { fit = String(view.getComputedStyle(img).objectFit ?? ""); if (img.naturalWidth > 0) natural = img.naturalHeight / img.naturalWidth; }
      blurred = [art, ...all(art, "*")].some(node => /blur\(/.test(String(view.getComputedStyle(node).filter ?? "")) || /blur\(/.test(String(view.getComputedStyle(node, "::before").filter ?? "")));
    } catch { /* Not read. */ }
    return { width: r.right - r.left, height: r.bottom - r.top, fit, natural, blurred };
  });
  return achievementsArtVerdict(arts);
}

// AC1: teal (green and blue both well above red) or a light plate (all channels high) is never Core's.
export function tealOrLight(key: string, alpha: number): boolean {
  if (!key || alpha < 0.3) return false;
  const [r, g, b] = key.split(",").map(Number);
  return (g > r + 40 && b > r + 40) || (r >= 170 && g >= 170 && b >= 170);
}
export function appsPageVerdict(seen: { teal?: string; empty: boolean; steamApps: number; row: number }): CheckResult[] {
  if (seen.teal) return [{ id: "appsPage", ok: false, why: `a teal or light fill on the Apps page`, where: seen.teal }];
  if (seen.empty && seen.steamApps > 0 && seen.row === 0) return [{ id: "appsPage", ok: false, why: `the empty page shows no row of the ${seen.steamApps} TV / media app(s) already in Steam` }];
  return [{ id: "appsPage", ok: true }];
}
export function checkAppsPage(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  const root = all(doc, '[data-core-apps="apps"]').find(shownRect);
  if (!root || !view) return [];
  let teal: string | undefined;
  for (const node of [root, ...all(root, "*")].slice(0, 200)) {
    try {
      if (!shownRect(node)) continue;
      const style = view.getComputedStyle(node);
      if (tealOrLight(rgbKey(String(style.backgroundColor ?? "")), alphaOf(style.backgroundColor))) { teal = `${label(node)} ${style.backgroundColor}`; break; }
    } catch { /* Next. */ }
  }
  return appsPageVerdict({ teal, empty: !!root.querySelector?.("[data-core-apps-empty]"), steamApps: Number(root.getAttribute("data-core-apps-steam")) || 0, row: all(root, "[data-core-apps-steam-tile]").length });
}

// AC7: while something downloads.
export function headerDownloadVerdict(seen: { downloading: boolean; arc: boolean; steamIcon?: string }): CheckResult[] {
  if (seen.steamIcon) return [{ id: "headerDownload", ok: false, why: "Steam's download icon is drawn in the top bar", where: seen.steamIcon }];
  if (!seen.downloading) return [];
  return [seen.arc ? { id: "headerDownload", ok: true } : { id: "headerDownload", ok: false, why: "a download runs and no crimson arc is drawn around the avatar" }];
}
export function checkHeaderDownload(doc: any, header?: string): CheckResult[] {
  const view = doc?.defaultView;
  if (!view || !header) return [];
  const bar = all(doc, header).find(shownRect);
  if (!bar) return [];
  const downloading = !!doc.documentElement?.hasAttribute?.("data-core-dl");
  const arcEl = all(bar, "[data-core-avatar-arc]")[0];
  let arc = false;
  try { arc = !!arcEl && view.getComputedStyle(arcEl).display !== "none" && !!shownRect(arcEl); } catch { arc = false; }
  // Steam's indicator: a small top-bar item holding a picture that is not the avatar's nor Core's own.
  const icon = all(bar, "img").find(image => {
    if (image.closest?.(".avatarHolder") || image.closest?.('[id^="core-"],[class*="core-"],[data-core-orb]')) return false;
    const item = image.closest?.(".Focusable,button,[role='button']") ?? image.parentElement;
    const r = item ? shownRect(item) : undefined;
    return !!r && r.right - r.left <= 64 && r.bottom - r.top <= 64 && !hidden(item, view);
  });
  return headerDownloadVerdict({ downloading, arc, steamIcon: icon ? label(icon.closest?.(".Focusable,button,[role='button']") ?? icon) : undefined });
}

// AC8: the focused search field's magnifier and the crimson bar.
export const SEARCH_ICON_AIR_PX = 4;
export function searchIconVerdict(field: Rect, icon: Rect, bar: boolean): CheckResult {
  if (icon.left < field.left - 0.5 || icon.right > field.right + 0.5 || icon.top < field.top - 0.5 || icon.bottom > field.bottom + 0.5)
    return { id: "searchIcon", ok: false, why: `the magnifier is clipped by its field (icon ${Math.round(icon.left)}-${Math.round(icon.right)}, field ${Math.round(field.left)}-${Math.round(field.right)})` };
  const barRight = field.left + BAR_INSET_PX + BAR_WIDTH_PX;
  if (bar && icon.left < barRight + SEARCH_ICON_AIR_PX) return { id: "searchIcon", ok: false, why: `the magnifier starts ${Math.round(icon.left - field.left)} px in, over the crimson bar (wants ${BAR_INSET_PX + BAR_WIDTH_PX + SEARCH_ICON_AIR_PX})` };
  return { id: "searchIcon", ok: true };
}
export function checkSearchIcon(doc: any, header?: string): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const fields = [...all(doc, "[data-core-search-pill]"), ...(header ? all(doc, `${header} div:has(> input)`) : [])]
    .filter(field => shownRect(field) && (field.matches?.(":focus-within") || field.querySelector?.("input.gpfocus, input:focus")));
  const field = fields[0];
  if (!field) return [];
  const icon = (Array.from(field.children ?? []) as any[]).find(child => String(child.tagName).toLowerCase() === "svg" && shownRect(child) && view.getComputedStyle(child).opacity !== "0");
  const r = shownRect(field), i = icon ? shownRect(icon) : undefined;
  if (!r || !i) return [];
  let bar = false;
  try { bar = drawsLeftBar(view.getComputedStyle(field).backgroundImage); } catch { bar = false; }
  return [searchIconVerdict(r, i, bar)];
}

// Headings and tab labels cut with an ellipsis.
export function truncatedVerdict(cut: string[]): CheckResult[] {
  return [cut.length ? { id: "truncatedTitle", ok: false, why: `cut with an ellipsis: ${cut.slice(0, 4).map(text => `"${text}"`).join(", ")}${cut.length > 4 ? ` (+${cut.length - 4})` : ""}` } : { id: "truncatedTitle", ok: true }];
}
export function checkTruncatedTitles(doc: any, dom: { tabTitle?: string } = {}): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const width = Number(view.innerWidth) || 0, height = Number(view.innerHeight) || 0;
  const candidates = all(doc, ["h1", "h2", "h3", "h4", '[role="tab"]', ...(dom.tabTitle ? [dom.tabTitle] : [])].join(",")).slice(0, 160);
  const cut: string[] = [];
  for (const element of candidates) {
    try {
      const r = shownRect(element);
      if (!r || r.right <= 0 || r.bottom <= 0 || (width && r.left >= width) || (height && r.top >= height)) continue;
      const holders = [element, ...(Array.from(element.children ?? []) as any[]).slice(0, 4)];
      const clipped = holders.find(node => { const style = view.getComputedStyle(node); return style.textOverflow === "ellipsis" && node.scrollWidth > node.clientWidth + 1; });
      if (clipped) cut.push(String(element.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30));
    } catch { /* Next. */ }
  }
  return truncatedVerdict(cut);
}

// A title or header icon that grew past its size (Awesome Mix's cassette at 280 px).
export const RUNAWAY_ICON_PX = 48;
const TITLE_LIKE = /(title|header|logo|brand|masthead|topbar)/i;
export function runawayVerdict(found: Array<{ where: string; width: number; height: number }>): CheckResult[] {
  return [found.length ? { id: "runawayIcon", ok: false, why: `an icon ${Math.round(found[0].width)}x${Math.round(found[0].height)} px in a title or header (max ${RUNAWAY_ICON_PX})`, where: found[0].where } : { id: "runawayIcon", ok: true }];
}
function titleLike(element: any, depth = 6): boolean {
  for (let node = element?.parentElement, n = 0; node && n < depth; node = node.parentElement, n++) {
    const tag = String(node.tagName ?? "").toLowerCase();
    if (/^h[1-4]$/.test(tag) || tag === "header") return true;
    const cls = typeof node.className === "string" ? node.className : String(node.className?.baseVal ?? "");
    if (TITLE_LIKE.test(cls)) return true;
  }
  return false;
}
export function checkRunawayIcons(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const page = String(doc.documentElement?.getAttribute?.("data-core-page") ?? "");
  // Game pages and the Library draw big art on purpose (a game's logo, covers): only svgs count there.
  const pictures = !/^(game|library|home)$/.test(page);
  const found: Array<{ where: string; width: number; height: number }> = [];
  for (const element of all(doc, pictures ? "svg, img" : "svg").slice(0, 400)) {
    try {
      if (element.closest?.("svg") && element.closest("svg") !== element) continue;
      const r = shownRect(element);
      if (!r) continue;
      const w = r.right - r.left, h = r.bottom - r.top;
      if (w <= RUNAWAY_ICON_PX || h <= RUNAWAY_ICON_PX) continue;
      if (element.closest?.("[data-core-ui-stars],[data-core-backdrop],.avatarHolder")) continue;
      const tag = String(element.tagName).toLowerCase();
      if (tag === "img") { const cls = String(element.className ?? "") + " " + String(element.parentElement?.className ?? ""); if (!/(logo|icon|brand|mark)/i.test(cls)) continue; }
      if (!titleLike(element)) continue;
      found.push({ where: label(element.parentElement ?? element), width: w, height: h });
      break;
    } catch { /* Next. */ }
  }
  return runawayVerdict(found);
}

export function checks3423(doc: any, dom: { tabTitle?: string; tabSelected?: string; header?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [() => checkBrandIcons(doc, dom), () => checkAchievementsLoading(doc), () => checkAchievementsArt(doc), () => checkAppsPage(doc),
    () => checkHeaderDownload(doc, dom.header), () => checkSearchIcon(doc, dom.header), () => checkTruncatedTitles(doc, dom), () => checkRunawayIcons(doc)]) {
    try { out.push(...check()); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.23 (QUEUE-3.4.15 AC3, AC4, AC6, AB4, AB7, AA1-AA3; agent m4/3423-pages): this round's probes ----
//   playStop         a game page's Play / Resume is gunmetal #23282E at rest and #E0314A focused; the X stop button beside
//                    Resume has Resume's height (within 1.5 px), sits 8 px after it (within 1.5 px) and has the same colours;
//   gameTabs         a Steam game's tab row keeps Community, and Community shows Core's Walkthrough & Guides pane: its
//                    Walkthrough strip and at least one guide row (AC3);
//   modsTab          the Mods tab (Forge's content) draws no box at rest, whoever paints it (AC3: Core's generic rules must
//                    not paint slabs into it);
//   romTabRow        the ROM page's tab row sits STEAM_TAB_ROW_GAP_PX (+-8) under its play bar, as Steam's, and draws no
//                    black band of its own (not sticky, no opaque fill, no black shadow) (AC4, AB4);
//   settingsSync     with the focus in Steam Settings' sidebar, the focused row names the page shown (AC6);
//   steamBlue        no focused row, button or toggle on a Settings page is filled or edged in Steam's blue rgb(26,159,255) (AC6;
//                    steamBlueSweep is exported for other pages, e.g. the controller configurator);
//   healthTabs       Health shows its four sub-pages: Status, Task manager, Tools, Advanced; Status its four-column strip
//                    and Run quick check, Task manager its three filters (AC6);
//   powerStars       the power menu's Starfield covers the whole screen from its corner (AB7);
//   consoles         the club picks' tags are frosted obsidian pills, a focused tile shows its crimson line, Recents names
//                    the focused game in #F5F7FA with the console's context label, the Club field is Core's (AA1-AA3).
const rgbaOf = (value: unknown): { r: number; g: number; b: number; a: number } | undefined => {
  const match = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/.exec(String(value ?? ""));
  return match ? { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: match[4] === undefined ? 1 : Number(match[4]) } : undefined;
};
// Steam's blue (rgb(26,159,255), rgb 26 159 255), within `tolerance` on each channel, not (nearly) transparent.
export const STEAM_BLUE = { r: 26, g: 159, b: 255 } as const;
export function isSteamBlue(value: unknown, tolerance = 40): boolean {
  const c = rgbaOf(value);
  return !!c && c.a > 0.3 && Math.abs(c.r - STEAM_BLUE.r) <= tolerance && Math.abs(c.g - STEAM_BLUE.g) <= tolerance && Math.abs(c.b - STEAM_BLUE.b) <= tolerance;
}
const gradientStops = (image: unknown): string[] => String(image ?? "").match(/rgba?\([^)]*\)/g) ?? [];
// Pure: what one element's computed style shows of Steam's blue: its fill, a gradient stop, or an edge drawn (width > 0).
export function steamBlueIn(style: any): string | undefined {
  if (!style) return undefined;
  if (isSteamBlue(style.backgroundColor)) return "fill";
  if (gradientStops(style.backgroundImage).some(stop => isSteamBlue(stop))) return "gradient";
  for (const side of ["Top", "Right", "Bottom", "Left"]) if (parseFloat(String(style[`border${side}Width`] ?? "0")) > 0 && isSteamBlue(style[`border${side}Color`])) return "border";
  return undefined;
}
export const STEAM_BLUE_CANDIDATES = '.gpfocus, .gpfocuswithin, .DialogButton, button, [role="button"], [role="switch"], [role="checkbox"], [aria-pressed]';
// The sweep: every focused row, button and toggle under `root` (and `extra`, e.g. Steam's toggle rails or Settings'
// sidebar rows), shown on screen, read for Steam's blue. One failure names the first element found.
export function steamBlueSweep(root: any, view: any, options: { extra?: string; limit?: number; id?: string } = {}): CheckResult[] {
  const id = options.id ?? "steamBlue";
  if (!root || !view) return [];
  let elements: any[] = [];
  try { elements = (Array.from(root.querySelectorAll(options.extra ? `${STEAM_BLUE_CANDIDATES}, ${options.extra}` : STEAM_BLUE_CANDIDATES)) as any[]).slice(0, options.limit ?? 600); } catch { elements = []; }
  for (const element of elements) {
    try {
      if (!shownRect(element)) continue;
      const what = steamBlueIn(view.getComputedStyle(element));
      if (what) return [{ id, ok: false, why: `Steam's blue ${what} on ${element.classList?.contains("gpfocus") ? "a focused" : "an"} element`, where: `${label(element)} "${String(element.textContent ?? "").trim().slice(0, 24)}"` }];
    } catch { /* Next. */ }
  }
  return elements.length ? [{ id, ok: true }] : [];
}

// playStop
export const PLAY_STOP = { gapPx: 8, slackPx: 1.5, rest: [35, 40, 46] as const, focus: [224, 49, 74] as const } as const;
export type PlayStopSeen = { play: { box: Rect; fill: string; focused: boolean }; stop?: { box: Rect; fill: string; focused: boolean } };
export function playStopVerdict(seen: PlayStopSeen): CheckResult[] {
  const out: CheckResult[] = [];
  const colour = (part: { fill: string; focused: boolean }, name: string) => {
    const want = part.focused ? PLAY_STOP.focus : PLAY_STOP.rest;
    if (!rgbIs(part.fill, want[0], want[1], want[2])) out.push({ id: "playStop", ok: false, why: `${name} is ${part.fill} ${part.focused ? "focused, not #E0314A" : "at rest, not #23282E"}` });
  };
  colour(seen.play, "Play");
  if (seen.stop) {
    colour(seen.stop, "the X stop button");
    const ph = seen.play.box.bottom - seen.play.box.top, sh = seen.stop.box.bottom - seen.stop.box.top;
    if (Math.abs(ph - sh) > PLAY_STOP.slackPx) out.push({ id: "playStop", ok: false, why: `the X stop button is ${Math.round(sh)} px tall, Resume ${Math.round(ph)} px` });
    const gap = seen.stop.box.left - seen.play.box.right;
    if (Math.abs(gap - PLAY_STOP.gapPx) > PLAY_STOP.slackPx) out.push({ id: "playStop", ok: false, why: `the X stop button sits ${Math.round(gap)} px after Resume, not ${PLAY_STOP.gapPx} px` });
  }
  return out.length ? out.slice(0, 1) : [{ id: "playStop", ok: true }];
}
export function checkPlayStop(doc: any, play?: string): CheckResult[] {
  if (!isGamePage(doc) || !play) return [];
  try { if (doc.querySelector(ROM_VIEW)) return []; } catch { return []; }
  const view = doc.defaultView;
  const button = all(doc, play).find(shownRect);
  if (!button || !view) return [];
  const focusedOf = (element: any) => { try { return element.classList?.contains("gpfocus") || element.matches?.(":focus-visible") === true; } catch { return false; } };
  const read = (element: any) => ({ box: shownRect(element)!, fill: String(view.getComputedStyle(element).backgroundColor ?? ""), focused: focusedOf(element) });
  const holder = button.parentElement;
  const siblings = holder ? (Array.from(holder.children) as any[]).filter(child => child !== button) : [];
  const control = (element: any) => { try { return element.matches?.('.Focusable, .DialogButton, button, [role="button"]') ? element : element.children?.length === 1 && element.firstElementChild?.matches?.('.Focusable, .DialogButton, button, [role="button"]') ? element.firstElementChild : undefined; } catch { return undefined; } };
  const stop = siblings.map(control).find(element => element && shownRect(element));
  try { return playStopVerdict({ play: read(button), ...(stop ? { stop: read(stop) } : {}) }); } catch { return []; }
}

// gameTabs (3.4.23, Vonn and Gemini 01:21: the tab keeps its name "Community", its content is Core's Walkthrough &
// Guides). Community's words are coreGameView.ts isCommunityTab's (a test keeps them equal).
export const COMMUNITY_TAB = /community|communaut|comunidad|comunit|gemeinschaft|сообществ|спільнот|社区|コミュニティ|커뮤니티|समुदाय/i;
export function gameTabsVerdict(seen: { titles: string[]; communityOpen: boolean; pane: boolean; strip: boolean; rows: number }): CheckResult[] {
  const clean = seen.titles.map(title => title.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (clean.length < 3) return [];
  if (!clean.some(title => COMMUNITY_TAB.test(title))) return [{ id: "gameTabs", ok: false, why: "no Community tab on the Steam game page (it keeps its name and holds Walkthrough & Guides)" }];
  if (!seen.communityOpen) return [{ id: "gameTabs", ok: true }];
  if (!seen.pane) return [{ id: "gameTabs", ok: false, why: "Community shows Steam's hub, not Core's Walkthrough & Guides" }];
  if (!seen.strip) return [{ id: "gameTabs", ok: false, why: "Walkthrough & Guides has no Walkthrough strip" }];
  return [seen.rows > 0 ? { id: "gameTabs", ok: true } : { id: "gameTabs", ok: false, why: "Walkthrough & Guides lists no guide" }];
}
export function checkGameTabs(doc: any, dom: { tabRow?: string; tab?: string }): CheckResult[] {
  if (!isGamePage(doc) || !dom.tabRow || !dom.tab) return [];
  try { if (doc.querySelector(ROM_VIEW)) return []; } catch { return []; }
  const row = all(doc, dom.tabRow).find(shownRect);
  if (!row) return [];
  let communityOpen = false;
  try { communityOpen = doc.documentElement.getAttribute("data-core-game-tab") === "community"; } catch { communityOpen = false; }
  const pane = all(doc, "[data-core-community-guides]").find(shownRect);
  return gameTabsVerdict({ titles: all(row, dom.tab).map(tab => String(tab.textContent ?? "")), communityOpen, pane: !!pane,
    strip: !!(pane && all(pane, "[data-core-walkthrough-strip]").find(shownRect)), rows: pane ? all(pane, "[data-core-guide-row]").filter(shownRect).length : 0 });
}

// modsTab
export function checkModsTab(doc: any): CheckResult[] {
  const pane = all(doc, ".forge-mods").find(shownRect);
  const view = doc?.defaultView;
  if (!pane || !view) return [];
  const out: CheckResult[] = [];
  const boxed = all(pane, "*").slice(0, 400).find(element => {
    try {
      if (!shownRect(element) || element.matches?.('img, svg, svg *, canvas, video, .DialogButton, button, [role="button"], [role="switch"], [class*="Toggle"], .gpfocus, .gpfocuswithin')) return false;
      return alphaOf(view.getComputedStyle(element).backgroundColor) > 0.12;
    } catch { return false; }
  });
  if (boxed) out.push({ id: "modsTab", ok: false, why: `the Mods tab draws a box at rest (${view.getComputedStyle(boxed).backgroundColor})`, where: label(boxed) });
  return out.length ? out : [{ id: "modsTab", ok: true }];
}

// romTabRow (equal to coreUiStyles.ts STEAM_TAB_ROW_GAP_PX; a test keeps them equal)
export const ROM_TAB_ROW_GAP = { gapPx: 8, slackPx: 8 } as const;
export function romTabRowVerdict(seen: { gap?: number; position: string; fill: string; shadow: string }): CheckResult[] {
  const out: CheckResult[] = [];
  if (seen.position === "sticky") out.push({ id: "romTabRow", ok: false, why: "the ROM tab row is sticky (it should sit under the play bar, in the page)" });
  const fill = rgbaOf(seen.fill);
  if (fill && fill.a > 0.5 && fill.r <= 16 && fill.g <= 16 && fill.b <= 16) out.push({ id: "romTabRow", ok: false, why: "the ROM tab row draws a black band over the stars" });
  if (/rgb\(0, 0, 0\)[^,]*-\d/.test(seen.shadow) || /-\d+px[^,]*rgb\(0, 0, 0\)/.test(seen.shadow)) out.push({ id: "romTabRow", ok: false, why: "the ROM tab row casts a black band above it" });
  if (seen.gap !== undefined && Math.abs(seen.gap - ROM_TAB_ROW_GAP.gapPx) > ROM_TAB_ROW_GAP.slackPx) out.push({ id: "romTabRow", ok: false, why: `the ROM tab row sits ${Math.round(seen.gap)} px under its play bar, not ${ROM_TAB_ROW_GAP.gapPx} px (Steam's)` });
  return out.length ? out.slice(0, 1) : [{ id: "romTabRow", ok: true }];
}
export function checkRomTabRow(doc: any): CheckResult[] {
  const row = all(doc, ".romm-game-view .romm-tab-bar").find(shownRect);
  const view = doc?.defaultView;
  if (!row || !view) return [];
  try {
    const style = view.getComputedStyle(row);
    const bar = all(doc, ".romm-game-view .romm-play-section-row")[0];
    const barBox = bar ? rect(bar) : undefined, rowBox = rect(row)!;
    return romTabRowVerdict({ gap: barBox && barBox.bottom > barBox.top ? rowBox.top - barBox.bottom : undefined, position: String(style.position ?? ""), fill: String(style.backgroundColor ?? ""), shadow: String(style.boxShadow ?? "none") });
  } catch { return []; }
}

// settingsSync
export const normalLabel = (text: unknown) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function settingsSyncVerdict(seen: { focused: string; heading: string }): CheckResult[] {
  const a = normalLabel(seen.focused), b = normalLabel(seen.heading);
  if (!a || !b) return [];
  return [a === b || a.includes(b) || b.includes(a) ? { id: "settingsSync", ok: true } : { id: "settingsSync", ok: false, why: `the sidebar's focused "${seen.focused.trim().slice(0, 24)}" while the page shows "${seen.heading.trim().slice(0, 24)}"` }];
}
export function settingsSidebarFocused(doc: any, item?: string): string | undefined {
  const rows = item ? all(doc, item) : [];
  const focused = rows.find(row => { try { return row.classList.contains("gpfocus") || !!row.querySelector(".gpfocus"); } catch { return false; } });
  return focused ? String(focused.textContent ?? "") : undefined;
}
export function settingsHeading(doc: any): string | undefined {
  const header = all(doc, ".DialogContent_InnerWidth .DialogHeader, .DialogHeader").find(shownRect);
  return header ? String(header.textContent ?? "") : undefined;
}
export function checkSettingsSync(doc: any, item?: string): CheckResult[] {
  if (!routeIs(doc, "settings")) return [];
  const focused = settingsSidebarFocused(doc, item), heading = settingsHeading(doc);
  return focused !== undefined && heading !== undefined ? settingsSyncVerdict({ focused, heading }) : [];
}
export function checkSettingsSteamBlue(doc: any, dom: { toggleRail?: string; settingsItem?: string }): CheckResult[] {
  if (!routeIs(doc, "settings")) return [];
  return steamBlueSweep(doc.body ?? doc, doc.defaultView, { extra: [dom.toggleRail, dom.settingsItem].filter(Boolean).join(", ") || undefined, id: "steamBlue" });
}

// healthTabs (equal to CoreSettings3420.tsx HEALTH_SUB_PAGES)
export const HEALTH_TABS = ["status", "tasks", "tools", "advanced"] as const;
export function healthTabsVerdict(tabs: string[] | undefined): CheckResult[] {
  if (!tabs) return [{ id: "healthTabs", ok: false, why: "Health shows no sub-pages (Status, Task manager, Tools, Advanced)" }];
  const missing = HEALTH_TABS.filter(tab => !tabs.includes(tab));
  return [missing.length ? { id: "healthTabs", ok: false, why: `Health has no ${missing.join(", ")} sub-page` } : { id: "healthTabs", ok: true }];
}
// 3.4.23 (01:21): Status shows its four-column strip (Core services, Display output, Game storage, Thermals) and Run quick
// check; Task manager its three filter pills.
export const HEALTH_STRIP_CELLS = ["core", "display", "storage", "thermals"] as const;
export function healthPagesVerdict(seen: { open?: string; cells?: string[]; check?: boolean; filters?: string[] }): CheckResult[] {
  if (seen.open === "status") {
    const missing = HEALTH_STRIP_CELLS.filter(cell => !(seen.cells ?? []).includes(cell));
    if (!seen.cells || missing.length) return [{ id: "healthTabs", ok: false, why: `Health > Status's strip has no ${(seen.cells ? missing : HEALTH_STRIP_CELLS).join(", ")} column` }];
    if (!seen.check) return [{ id: "healthTabs", ok: false, why: "Health > Status has no Run quick check" }];
  }
  if (seen.open === "tasks") {
    const missing = ["all", "games", "background"].filter(filter => !(seen.filters ?? []).includes(filter));
    if (missing.length) return [{ id: "healthTabs", ok: false, why: `Task manager has no ${missing.join(", ")} filter` }];
  }
  return [];
}
export function checkHealthTabs(doc: any): CheckResult[] {
  const page = all(doc, '[data-core-settings-section="health"]').find(shownRect);
  if (!page) return [];
  const row = all(page, "[data-core-health-tabs]").find(shownRect);
  const tabs = healthTabsVerdict(row ? all(row, "[data-core-health-tab]").map(tab => String(tab.getAttribute("data-core-health-tab"))) : undefined);
  if (!tabs[0]?.ok || !row) return tabs;
  const open = String(row.getAttribute("data-core-health-tabs") ?? "");
  const strip = all(page, "[data-core-health-strip]").find(shownRect);
  const filters = all(page, "[data-core-task-filters]").find(shownRect);
  const pages = healthPagesVerdict({ open, cells: strip ? all(strip, "[data-core-health-cell]").map(cell => String(cell.getAttribute("data-core-health-cell"))) : undefined,
    check: !!all(page, "[data-core-health-check]").find(shownRect), filters: filters ? all(filters, "[data-core-task-filter]").map(pill => String(pill.getAttribute("data-core-task-filter"))) : undefined });
  return pages.length ? pages : tabs;
}

// powerStars
export function checkPowerStars(doc: any): CheckResult[] {
  const list = all(doc, "[data-core-power-list]").find(shownRect);
  const view = doc?.defaultView;
  if (!list || !view) return [];
  const backdrop = all(doc, "[data-core-power-backdrop]")[0];
  if (!backdrop) return [{ id: "powerStars", ok: false, why: "the power menu has no Starfield behind it" }];
  const box = rect(backdrop);
  const width = Number(view.innerWidth) || 0, height = Number(view.innerHeight) || 0;
  if (!box || !coversViewport(box, width, height, 2)) return [{ id: "powerStars", ok: false, why: `the power menu's Starfield covers ${box ? `${Math.round(box.left)},${Math.round(box.top)} to ${Math.round(box.right)},${Math.round(box.bottom)}` : "nothing"}, not the ${width}x${height} screen` }];
  return [all(backdrop, "canvas").length ? { id: "powerStars", ok: true } : { id: "powerStars", ok: false, why: "the power menu's Starfield holds no star canvas" }];
}

// consoles
export function pickPillVerdict(seen: { fill: string; radius: number; height: number }): CheckResult {
  const fill = rgbaOf(seen.fill);
  if (!fill || fill.r > 30 || fill.g > 30 || fill.b > 30 || fill.a < 0.6) return { id: "consoles", ok: false, why: `a club pick's tag is ${seen.fill}, not the frosted obsidian pill` };
  if (seen.radius < seen.height / 2 - 1) return { id: "consoles", ok: false, why: "a club pick's tag is not a pill" };
  return { id: "consoles", ok: true };
}
export function checkConsoles(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  const out: CheckResult[] = [];
  for (const tag of all(doc, "[data-core-home-one] .core-tile-tag").filter(shownRect).slice(0, 4)) {
    try { const style = view.getComputedStyle(tag); const box = rect(tag)!; const verdict = pickPillVerdict({ fill: String(style.backgroundColor), radius: parseFloat(String(style.borderTopLeftRadius)) || 0, height: box.bottom - box.top }); if (!verdict.ok) { out.push(verdict); break; } } catch { /* Next. */ }
  }
  const tile = all(doc, ".core-row .core-tile.gpfocus, .core-two-row .core-tile.gpfocus").find(shownRect);
  if (tile) { try { const after = view.getComputedStyle(tile, "::after"); if (!(Number(after.opacity) > 0.5) || after.content === "none" || after.display === "none") out.push({ id: "consoles", ok: false, why: "the focused tile shows no crimson line", where: label(tile) }); } catch { /* Not read. */ } }
  const recents = all(doc, "[data-core-console-recents]").find(shownRect);
  if (recents) {
    const context = all(recents, "[data-core-recents-context]").find(shownRect);
    if (!context || !String(context.textContent ?? "").trim()) out.push({ id: "consoles", ok: false, why: "Recents has no context label (console · Recents)" });
    const title = all(recents, ".core-hero-title-text.core-title-in").find(shownRect);
    try { if (title && !rgbIs(view.getComputedStyle(title).color, 245, 247, 250)) out.push({ id: "consoles", ok: false, why: `Recents' title is ${view.getComputedStyle(title).color}, not #F5F7FA` }); } catch { /* Not read. */ }
  }
  const field = all(doc, ".ph-club-name input").find(shownRect);
  if (field) {
    try {
      const style = view.getComputedStyle(field);
      // 3.4.24 (AD13): focused means the field itself (its input, or Steam's focus on a box inside the name block), never
      // a page or column around the whole Club that merely holds the focus somewhere else (gpfocuswithin on the tab).
      const holder = field.closest?.(".gpfocus, .gpfocuswithin");
      const focused = field.matches?.(":focus, .gpfocus") || !!(holder && holder.closest?.(".ph-club-name"));
      if (isSteamBlue(style.backgroundColor) || isSteamBlue(style.borderTopColor)) out.push({ id: "consoles", ok: false, why: "the Club name field is Steam's blue" });
      else if (focused && !rgbIs(style.backgroundColor, 75, 84, 93)) out.push({ id: "consoles", ok: false, why: `the focused Club name field is ${style.backgroundColor}, not #4B545D` });
      const blueHolder = field.parentElement && steamBlueSweep(field.closest?.(".ph-club-name-row") ?? field.parentElement, view, { id: "consoles" }).find(result => !result.ok);
      if (blueHolder) out.push({ ...blueHolder, why: "Steam's blue around the Club name field" });
    } catch { /* Not read. */ }
  }
  const card = all(doc, ".ph-club-card.gpfocus .ph-club-art").find(shownRect);
  if (card) { try { if (!(Number(view.getComputedStyle(card, "::after").opacity) > 0.5)) out.push({ id: "consoles", ok: false, why: "the focused Club pick shows no crimson line" }); } catch { /* Not read. */ } }
  if (!out.length && (tile || recents || field || card || all(doc, "[data-core-home-one] .core-tile-tag").some(shownRect))) out.push({ id: "consoles", ok: true });
  return out.slice(0, 2);
}

export function checksPages3423(doc: any, dom: { play?: string; tabRow?: string; tab?: string; toggleRail?: string; settingsItem?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [() => checkPlayStop(doc, dom.play), () => checkGameTabs(doc, dom), () => checkModsTab(doc), () => checkRomTabRow(doc), () => checkSettingsSync(doc, dom.settingsItem),
    () => checkSettingsSteamBlue(doc, dom), () => checkHealthTabs(doc), () => checkPowerStars(doc), () => checkConsoles(doc)]) {
    try { out.push(...check()); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.23 (agent m4/3423-qam: AC9, AC12, AC14, AB5, AB6, AB10; Vonn: the tour must spot this round's list itself) ----
//   qamRailMarkers   no Quick Access rail icon draws more than one crimson marker (AC9: two lines under Notifications and
//                    Awesome Mix): the tab's own background layers, its ::before and its ::after each count once.
//   notifEmblems     a Core notification row shows one Core mark (AB5: Core's tile and the toast's own emblem side by side).
//   notifUntouched   3.5.3 (replaces notifClearRow): Steam's Notifications tab carries nothing of Core's wrapper (no Clear
//                    all, no panel anchor, no scroll follower's mark); Vonn removed Clear all, so Core leaves the tab alone.
//   quickHeader      Quick Access > Core's title line holds no Settings or Power button (AC12, decision 23:45).
//   quickSliderKnob  a Core Quick Access slider's knob is centred on its track: knob centre within 2 px of the track's
//                    midline (AC12: the TV volume knob sat ~4 px above the track).
//   quickTileWhite   no focused quick tile is drawn white (AC12: the focused Mic tile).
//   qamTitleFit      no Quick Access title is cut (scrollWidth > clientWidth: "Assem...", "Awesome ..."; AB8, AB9).
//   qamTabsLit       one lit tab per tab row in a plugin's Quick Access page (AC11's "double-lit tabs").
//   qamSlab          no large boxed slab in a Quick Access page (Option B: rows on the starfield; AC10, AC11).
//   steamMenuScroll  with the Steam menu's last row focused, that row is on screen (AC14: the menu could not scroll).
//   controllerBlue   no Steam blue on a game's Controller settings / Community Layouts pages (AC14).
const CRIMSON_RGB = /224,\s*49,\s*74/;
const isCrimsonFill = (value: unknown) => CRIMSON_RGB.test(String(value ?? "")) && alphaOf(value) > 0.3;
// How many crimson markers one element draws: its own background image (Core's line or bar layers), and each pseudo-element
// that shows a crimson fill or crimson layers.
export function markerCount(styles: Array<{ backgroundImage?: string; backgroundColor?: string; content?: string; display?: string; opacity?: string } | undefined>): number {
  let count = 0;
  styles.forEach((style, index) => {
    if (!style) return;
    if (index > 0 && (style.content === "none" || style.content === "normal" || style.display === "none" || Number(style.opacity ?? 1) === 0)) return;
    if (CRIMSON.test(String(style.backgroundImage ?? ""))) count++;
    else if (index > 0 && isCrimsonFill(style.backgroundColor)) count++;
  });
  return count;
}
export function checkQamRailMarkers(doc: any, tabSelector?: string): CheckResult[] {
  if (!tabSelector) return [];
  const view = doc?.defaultView;
  if (!view) return [];
  const tabs = all(doc, tabSelector).filter(tab => !!shownRect(tab));
  if (!tabs.length) return [];
  for (const tab of tabs) {
    const styles = [undefined, "::before", "::after"].map(pseudo => { try { return view.getComputedStyle(tab, pseudo as any); } catch { return undefined; } });
    const count = markerCount(styles as any);
    if (count > 1) return [{ id: "qamRailMarkers", ok: false, why: `${count} crimson markers under one Quick Access rail icon`, where: label(tab) }];
  }
  return [{ id: "qamRailMarkers", ok: true }];
}

export function checkNotifEmblems(doc: any): CheckResult[] {
  const rows = all(doc, '[data-core-notif-kind="core"]').filter(row => !!shownRect(row));
  if (!rows.length) return [];
  const doubled = rows.find(row => all(row, "[data-core-notif-icon], [data-core-toast-logo]").filter(mark => !!shownRect(mark)).length > 1);
  return [doubled ? { id: "notifEmblems", ok: false, why: "a Core notification row shows two Core marks", where: label(doubled) } : { id: "notifEmblems", ok: true }];
}
// 3.5.3: the marks 3.4.21-3.5.2's Notifications wrapper left in Steam's tab (Clear all, the panel's anchor, the follower).
export const NOTIF_WRAPPER_MARKS = ["data-core-notif-clear", "data-core-notif-panel", "data-core-notif-follow"] as const;
export function checkNotifUntouched(doc: any): CheckResult[] {
  const tab = all(doc, ".tab_Notifications").find(node => !!shownRect(node));
  if (!tab) return [];
  const scope = tab.parentElement ?? tab;
  const found = NOTIF_WRAPPER_MARKS.find(mark => all(scope, `[${mark}]`).length > 0);
  return [found ? { id: "notifUntouched", ok: false, why: `Steam's Notifications tab still carries Core's ${found}`, where: label(tab) } : { id: "notifUntouched", ok: true }];
}

export function checkQuickHeader(doc: any): CheckResult[] {
  if (!all(doc, '[data-core-quick-layout="x23"]').find(shownRect)) return [];
  const extra = all(doc, '[data-core-qam-title-buttons] :is([data-core-quick-icon="settings"],[data-core-quick-icon="power"])').find(node => !!shownRect(node));
  return [extra ? { id: "quickHeader", ok: false, why: `Quick Access > Core's title line still shows ${extra.getAttribute?.("data-core-quick-icon") === "power" ? "Power" : "Settings"}` } : { id: "quickHeader", ok: true }];
}

// Pure: the knob's centre against the track's midline.
export const KNOB_SLACK_PX = 2;
export function sliderKnobVerdict(track: Rect, knob: Rect): CheckResult {
  const off = (knob.top + knob.bottom) / 2 - (track.top + track.bottom) / 2;
  return Math.abs(off) <= KNOB_SLACK_PX ? { id: "quickSliderKnob", ok: true }
    : { id: "quickSliderKnob", ok: false, why: `the slider knob sits ${Math.abs(Math.round(off * 10) / 10)} px ${off < 0 ? "above" : "below"} its track` };
}
export function checkQuickSliderKnob(doc: any, dom: { sliderTrack?: string; sliderHandle?: string }): CheckResult[] {
  if (!dom.sliderTrack || !dom.sliderHandle) return [];
  const out: CheckResult[] = [];
  for (const slider of all(doc, ".ph-quick-slider").filter(node => !!shownRect(node))) {
    const track = all(slider, dom.sliderTrack).map(shownRect).find(Boolean), knob = all(slider, dom.sliderHandle).map(shownRect).find(Boolean);
    if (!track || !knob) continue;
    const verdict = sliderKnobVerdict(track, knob);
    out.push(verdict.ok ? verdict : { ...verdict, where: String(slider.getAttribute?.("data-core-quick-toggle") ?? "slider") });
    if (!verdict.ok) break;
  }
  return out.length ? [out.find(result => !result.ok) ?? out[0]] : [];
}

export function isWhiteFill(value: unknown): boolean {
  const match = /rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return false;
  const [r, g, b, a] = [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
  return a >= 0.5 && r >= 220 && g >= 220 && b >= 220;
}
export function checkQuickTileWhite(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  const tile = all(doc, ".ph-quick-tile:is(.gpfocus,:focus-visible)").find(node => !!shownRect(node));
  if (!tile || !view) return [];
  let fill = "";
  try { fill = String(view.getComputedStyle(tile).backgroundColor ?? ""); } catch { fill = ""; }
  return [isWhiteFill(fill) ? { id: "quickTileWhite", ok: false, why: `the focused quick tile is white (${fill})`, where: String(tile.getAttribute?.("data-core-quick-toggle") ?? "tile") } : { id: "quickTileWhite", ok: true }];
}

// Pure: a box is cut when its content is wider than it and it hides the rest.
export const cutBox = (seen: { scrollWidth: number; clientWidth: number; overflowX?: string; textOverflow?: string }) =>
  seen.clientWidth > 0 && seen.scrollWidth > seen.clientWidth + 1 && (/hidden|clip/.test(String(seen.overflowX ?? "")) || /ellipsis/.test(String(seen.textOverflow ?? "")));
export function checkQamTitleFit(doc: any, titleSelector?: string): CheckResult[] {
  if (!titleSelector) return [];
  const view = doc?.defaultView;
  const titles = all(doc, titleSelector).filter(node => !!shownRect(node));
  if (!titles.length || !view) return [];
  for (const title of titles) {
    for (const node of [title, ...all(title, "*").slice(0, 40)]) {
      try {
        if (!shownRect(node)) continue;
        const style = view.getComputedStyle(node);
        if (cutBox({ scrollWidth: node.scrollWidth, clientWidth: node.clientWidth, overflowX: style.overflowX, textOverflow: style.textOverflow }))
          return [{ id: "qamTitleFit", ok: false, why: `a Quick Access title is cut ("${String(title.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30)}")`, where: label(node) }];
      } catch { /* Next. */ }
    }
  }
  return [{ id: "qamTitleFit", ok: true }];
}

// A plugin's Quick Access page: its tab rows (role="tab", or a plugin's own unhashed "tab" classes) with more than one tab
// lit (a fill or a crimson marker), and large boxed slabs (an opaque, non-black box most of the column wide and tall).
export const SLAB_MIN = { share: 0.8, heightPx: 120, alpha: 0.35 } as const;
export function slabVerdict(box: { width: number; height: number; alpha: number; dark: boolean }, columnWidth: number): boolean {
  return columnWidth > 0 && box.width >= columnWidth * SLAB_MIN.share && box.height >= SLAB_MIN.heightPx && box.alpha >= SLAB_MIN.alpha && !box.dark;
}
export function checkQamPluginPage(doc: any, contentSelector?: string): CheckResult[] {
  if (!contentSelector) return [];
  const view = doc?.defaultView;
  const column = all(doc, contentSelector).find(node => !!shownRect(node));
  if (!column || !view) return [];
  const out: CheckResult[] = [];
  const width = shownRect(column)!.right - shownRect(column)!.left;
  const tabs = all(column, '[role="tab"], [class*="tab" i]:is(button,.DialogButton,[role="button"])').filter(node => !!shownRect(node)).slice(0, 60);
  const rows = new Map<any, number>();
  for (const tab of tabs) {
    try {
      const style = view.getComputedStyle(tab);
      const lit = (alphaOf(style.backgroundColor) > 0.15 && !nearBlack(rgbKey(style.backgroundColor))) || CRIMSON.test(String(style.backgroundImage ?? ""));
      if (lit) rows.set(tab.parentElement, (rows.get(tab.parentElement) ?? 0) + 1);
    } catch { /* Next. */ }
  }
  const doubled = [...rows.entries()].find(([, count]) => count > 1);
  out.push(doubled ? { id: "qamTabsLit", ok: false, why: `${doubled[1]} tabs lit in one tab row`, where: label(doubled[0]) } : { id: "qamTabsLit", ok: true });
  const slab = all(column, "div,section").slice(0, 400).find(node => {
    try {
      const r = shownRect(node); if (!r) return false;
      const style = view.getComputedStyle(node);
      return slabVerdict({ width: r.right - r.left, height: r.bottom - r.top, alpha: alphaOf(style.backgroundColor), dark: nearBlack(rgbKey(style.backgroundColor)) }, width);
    } catch { return false; }
  });
  out.push(slab ? { id: "qamSlab", ok: false, why: "a large boxed slab in a Quick Access page", where: label(slab) } : { id: "qamSlab", ok: true });
  return out;
}

// Pure: the focused last row of the Steam menu against the window (and the menu's own box).
export function menuLastVerdict(row: Rect, viewHeight: number, menu?: Rect): CheckResult {
  const bottom = Math.min(viewHeight, menu?.bottom ?? viewHeight);
  return row.bottom <= bottom + 1 && row.top >= (menu?.top ?? 0) - 1 ? { id: "steamMenuScroll", ok: true }
    : { id: "steamMenuScroll", ok: false, why: `the Steam menu's last row is off screen when focused (${Math.round(row.bottom - bottom)} px below): the menu does not scroll` };
}
export function checkSteamMenuScroll(doc: any, dom: { menu?: string; menuItem?: string }): CheckResult[] {
  try {
    if (!/^MainMenu/i.test(String(doc?.title ?? "")) || !dom.menu || !dom.menuItem) return [];
    const view = doc.defaultView;
    const menu = all(doc, dom.menu).find(node => !!shownRect(node));
    if (!menu || !view) return [];
    const items = all(menu, dom.menuItem);
    const last = items[items.length - 1];
    if (!last || !(last.matches?.(".gpfocus") || last.querySelector?.(".gpfocus") || last.closest?.(".gpfocus"))) return [];
    const r = rect(last);
    return r ? [menuLastVerdict(r, Number(view.innerHeight) || r.bottom, shownRect(menu))] : [];
  } catch { return []; }
}

// A small Steam-blue sweep (the same reading as Downloads' and Settings' probes: a fill or a gradient stop in Steam's
// blue) for one page kind; the coordinator may fold it into the shared sweep.
export function firstSteamBlue(root: any, view: any, limit = 900): any {
  return all(root, "*").slice(0, limit).find(element => {
    try {
      if (!shownRect(element) || element.closest?.("[data-core-ui-chrome]")) return false;
      const style = view.getComputedStyle(element);
      const stops = String(style.backgroundImage ?? "").match(/rgba?\([^)]*\)/g) ?? [];
      return steamBlueFill(style.backgroundColor) || stops.some(steamBlueFill) || steamBlueFill(style.borderTopColor) && parseFloat(style.borderTopWidth) >= 2;
    } catch { return false; }
  });
}
export function checkControllerBlue(doc: any): CheckResult[] {
  if (!pageIs(doc, "controller-config")) return [];
  const view = doc.defaultView;
  let root: any;
  try { root = doc.querySelector("[data-react-nav-root]") ?? doc.body; } catch { root = undefined; }
  if (!root || !view) return [];
  const blue = firstSteamBlue(root, view);
  return [blue ? { id: "controllerBlue", ok: false, why: "Steam's blue is still drawn on the controller pages", where: `${label(blue)} "${String(blue.textContent ?? "").trim().slice(0, 24)}"` } : { id: "controllerBlue", ok: true }];
}

export type Checks3423Dom = { qamTab?: string; qamTitle?: string; qamContent?: string; sliderTrack?: string; sliderHandle?: string; menu?: string; menuItem?: string };
export function checksQam3423(doc: any, dom: Checks3423Dom = {}): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [() => checkQamRailMarkers(doc, dom.qamTab), checkNotifEmblems.bind(null, doc), checkNotifUntouched.bind(null, doc), checkQuickHeader.bind(null, doc),
    () => checkQuickSliderKnob(doc, dom), checkQuickTileWhite.bind(null, doc), () => checkQamTitleFit(doc, dom.qamTitle), () => checkQamPluginPage(doc, dom.qamContent),
    () => checkSteamMenuScroll(doc, dom), checkControllerBlue.bind(null, doc)]) {
    try { out.push(...check()); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.24 (agent m4/3424-pages: AD3, AD6, AD10, AD12, joint list 6, 7, 9, 11, 12, 13) ----
//   sideScroll     on a game page (Steam's or a ROM's), no scroller above the tab row or Core's Walkthrough & Guides pane
//                  is scrolled sideways (AD3: the page's scroller at scrollLeft 485, the tab row from "ITY").
//   settingsClip   Settings' content pane (.DialogContent) is clipped below the top bar's band (joint list 9: a row ran
//                  under the clock).
//   playOpaque     Steam's focused Play is the flat crimson with nothing over or blended into it: its fill #E0314A, and
//                  neither it nor a holder up to the action row has a filter, backdrop filter, blend or opacity, and the
//                  topmost element at its centre is Play itself (or inside it). The first culprit is named (AD6: the
//                  capture showed #FF557F while the fill computed exact).
// Settings' reachability (AD12) and the stars (AD9) are the walk's "unreachable" warning and the stars probe.
export const PLAY_CRIMSON_RGB = "224,49,74";
export function sideScrollVerdict(scrolled: Array<{ where: string; left: number }>): CheckResult {
  const first = scrolled.find(item => item.left > 0.5);
  return first ? { id: "sideScroll", ok: false, why: `the game page is scrolled ${Math.round(first.left)} px sideways`, where: first.where } : { id: "sideScroll", ok: true };
}
export function checkSideScroll(doc: any): CheckResult[] {
  const anchor = all(doc, "[data-core-community-guides], [data-core-tab-density]").find(node => !!shownRect(node));
  if (!anchor || !pageIs(doc, "game")) return [];
  const scrolled: Array<{ where: string; left: number }> = [];
  for (let node = anchor.parentElement, i = 0; node && i < 30; node = node.parentElement, i++) {
    const left = Number(node.scrollLeft) || 0;
    if (left > 0) scrolled.push({ where: label(node), left });
  }
  return [sideScrollVerdict(scrolled)];
}
export function checkSettingsClip(doc: any, settingsPage?: string): CheckResult[] {
  const view = doc?.defaultView;
  if (!settingsPage || !view) return [];
  const pane = all(doc, settingsPage).flatMap(page => all(page, ".DialogContent")).find(node => !!shownRect(node));
  if (!pane) return [];
  let clip = "";
  try { clip = String(view.getComputedStyle(pane).clipPath ?? ""); } catch { clip = ""; }
  return [/inset\(\s*\d/.test(clip) ? { id: "settingsClip", ok: true } : { id: "settingsClip", ok: false, why: `Settings' pane is not clipped below the top bar (clip-path ${clip || "none"})`, where: label(pane) }];
}
// Pure: the first thing that lifts or covers Play (undefined when there is none).
export function playOpaqueCulprit(seen: { fill: string; layers: Array<{ where: string; filter?: string; backdrop?: string; blend?: string; opacity?: string }>; topmostInside: boolean; topmost?: string }): string | undefined {
  if (rgbKey(seen.fill) !== PLAY_CRIMSON_RGB) return `Play's fill is ${seen.fill}, not #E0314A`;
  for (const layer of seen.layers) {
    if (layer.filter && layer.filter !== "none") return `${layer.where} has filter ${layer.filter}`;
    if (layer.backdrop && layer.backdrop !== "none") return `${layer.where} has backdrop-filter ${layer.backdrop}`;
    if (layer.blend && layer.blend !== "normal") return `${layer.where} blends (${layer.blend})`;
    if (layer.opacity !== undefined && Number(layer.opacity) < 1) return `${layer.where} has opacity ${layer.opacity}`;
  }
  if (!seen.topmostInside) return `${seen.topmost ?? "something"} lies over Play`;
  return undefined;
}
export function checkPlayOpaque(doc: any, play?: string): CheckResult[] {
  const view = doc?.defaultView;
  if (!play || !view || !pageIs(doc, "game")) return [];
  const button = all(doc, play).find(node => !!shownRect(node) && (node.matches?.(".gpfocus") || node.querySelector?.(".gpfocus")) && !node.closest?.(".romm-game-view"));
  if (!button) return [];
  try {
    const target = button.matches?.(".gpfocus") ? button : button.querySelector(".gpfocus") ?? button;
    const layers: Array<{ where: string; filter?: string; backdrop?: string; blend?: string; opacity?: string }> = [];
    for (let node = target, i = 0; node && i < 5; node = node.parentElement, i++) {
      const style = view.getComputedStyle(node);
      layers.push({ where: label(node), filter: style.filter, backdrop: style.backdropFilter, blend: style.mixBlendMode, opacity: style.opacity });
      for (const pseudo of ["::before", "::after"]) {
        const p = view.getComputedStyle(node, pseudo);
        if (!p || p.content === "none" || p.content === "normal" || p.display === "none") continue;
        // 3.4.25 (AF3): a layer drawn under the row's content (the action row's scrim, ::before at z-index -1 inside its
        // isolated row) cannot cover or tint Play; 3.4.24's probe named it ("ActionRow::before has opacity 0.72").
        if (Number.parseInt(String(p.zIndex), 10) < 0) continue;
        layers.push({ where: `${label(node)}${pseudo}`, filter: p.filter, backdrop: p.backdropFilter, blend: p.mixBlendMode, opacity: p.opacity });
      }
    }
    const r = shownRect(target)!;
    const top = doc.elementFromPoint?.((r.left + r.right) / 2, r.top + 3);
    const culprit = playOpaqueCulprit({ fill: String(view.getComputedStyle(target).backgroundColor ?? ""), layers, topmostInside: !top || target.contains(top) || top === target, topmost: top ? label(top) : undefined });
    return [culprit ? { id: "playOpaque", ok: false, why: culprit, where: label(target) } : { id: "playOpaque", ok: true }];
  } catch { return []; }
}
export function checks3424Pages(doc: any, dom: { play?: string; settingsPage?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [() => checkSideScroll(doc), () => checkSettingsClip(doc, dom.settingsPage), () => checkPlayOpaque(doc, dom.play)]) {
    try { out.push(...check()); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.24 (agent m4/3424-ingame: AD15, AD16; the tour's in-game pass, AD17) ----
// Run on the game overlay's menu window while the game's list is on screen (the root's data-core-ingame-rail="collapsed",
// set by coreInGameLayout.ts applyInGame; nowhere else):
//   ingameRail         the rail is at most 58 px wide (56 px wanted; it stayed 240 px open on 3.4.23).
//   ingameListBeside   the game's list (data-core-ingame-list) starts at or right of the rail's edge.
//   ingameWalkthrough  Walkthrough is in the game's list, right under Guides (a ROM: under Core's Guides, else
//                      Achievements), read from the rows' React keys (3.4.23 looked for "Guides" in the wrong column).
//   ingamePreview      the controller layout card shows exactly while Controller settings has the focus.
//   ingameRightClear   with the focus outside the right column, nothing Core keeps clear paints an opaque fill there.
export type Checks3424InGameDom = { menu?: string };
export const INGAME_CHECK_KEYS = ["resume", "controller-settings", "details", "achievements", "guides", "notes", "recording", "exit"];
// The React key of the game row a node belongs to ("" when none): its fiber, then up to 10 parents.
export function ingameRowKey(node: any): string {
  try {
    const name = Object.keys(node ?? {}).find(key => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"));
    let fiber = name ? node[name] : undefined;
    for (let i = 0; fiber && i < 10; i++, fiber = fiber.return) {
      const key = fiber.key;
      if (typeof key === "string" && (INGAME_CHECK_KEYS.includes(key) || key.startsWith("core-game:"))) return key;
    }
  } catch { /* No key. */ }
  return "";
}
// Pure: Walkthrough's place among the list's keys.
export function ingameWalkthroughVerdict(keys: string[]): CheckResult {
  const at = keys.indexOf("core-game:walkthrough");
  const anchor = ["guides", "core-game:guides", "core-game:achievements", "achievements", "controller-settings", "resume"].find(key => keys.includes(key)) ?? "";
  if (at < 0) return { id: "ingameWalkthrough", ok: false, why: `Walkthrough missing from the game's list (rows: ${keys.join(",") || "none"})` };
  return keys[at - 1] === anchor ? { id: "ingameWalkthrough", ok: true } : { id: "ingameWalkthrough", ok: false, why: `Walkthrough not right under ${anchor || "Guides"} (rows: ${keys.join(",")})` };
}
export function checks3424InGame(doc: any, dom: Checks3424InGameDom = {}): CheckResult[] {
  try {
    const root = doc?.documentElement, view = doc?.defaultView;
    if (!root || !view || root.getAttribute?.("data-core-ingame-rail") !== "collapsed") return [];
    const out: CheckResult[] = [];
    const menu = dom.menu ? all(doc, dom.menu).find(node => !!shownRect(node)) : undefined;
    const rail = menu ? shownRect(menu) : undefined;
    if (rail) out.push(rail.right - rail.left <= 58 ? { id: "ingameRail", ok: true } : { id: "ingameRail", ok: false, why: `the rail is ${Math.round(rail.right - rail.left)} px with the game's list open (56 px wanted)`, where: label(menu) });
    const list = all(doc, "[data-core-ingame-list]").find(node => !!shownRect(node));
    const box = list ? shownRect(list) : undefined;
    if (box && rail) out.push(box.left >= rail.right - 1 ? { id: "ingameListBeside", ok: true } : { id: "ingameListBeside", ok: false, why: `the game's list covers the rail by ${Math.round(rail.right - box.left)} px`, where: label(list) });
    if (list) {
      const keys: string[] = [];
      for (const node of all(list, ".Focusable,[tabindex]").slice(0, 120)) {
        const key = ingameRowKey(node);
        if (key && !keys.includes(key)) keys.push(key);
      }
      if (keys.length >= 2) out.push(ingameWalkthroughVerdict(keys));
    }
    const focus = root.getAttribute?.("data-core-ingame-focus") ?? "";
    const card = all(doc, ".core-ingame-preview[data-core-ingame-preview]")[0];
    if (card) {
      const shown = !!shownRect(card) && view.getComputedStyle(card)?.display !== "none";
      out.push(shown === (focus === "controller") ? { id: "ingamePreview", ok: true }
        : { id: "ingamePreview", ok: false, why: shown ? "the controller layout card shows without Controller settings focused" : "the controller layout card is hidden with Controller settings focused" });
    }
    if (focus !== "pane") {
      const painted = all(doc, "[data-core-ingame-clear]").slice(0, 20).find(node => { try { return !!shownRect(node) && alphaOf(view.getComputedStyle(node).backgroundColor) > 0.5; } catch { return false; } });
      out.push(painted ? { id: "ingameRightClear", ok: false, why: "the right side over the paused game is painted", where: label(painted) } : { id: "ingameRightClear", ok: true });
    }
    return out;
  } catch { return []; }
}

// ---- 3.4.26 (agent m4/3426-ingame: AN9, Vonn's TV test of 3.4.25: the overlay's Steam menu and Quick Access unstyled) ----
// Run only on a game overlay document the in-game pass drove (coreInGameRuntime.ts marks its root data-core-ingame-pass:
// "menu" or "qam"), so Big Picture's own MainMenu_ / QuickAccess_ windows and every other tour page are untouched:
//   ingameSheet      Core's sheet (#core-ui-style) is in the overlay's document (3.4.25: never reached);
//   ingameStars      no live Starfield in it (3.4.28, BA5/BC4: a game's overlay is plain black while the game runs);
//   ingameRailDown   Down from the rail's first row moved the focus (data-core-ingame-down, set by the pass's railDown);
//   ingameQamScroll  Quick Access's panel scrolls, or fits (data-core-ingame-qam-scroll, set by the pass's qamScroll).
// The 56 px rail and Walkthrough under Guides stay checks3424InGame's (ingameRail, ingameWalkthrough).
export const INGAME_PASS_DOC_TITLE = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export function checks3426InGame(doc: any): CheckResult[] {
  try {
    const root = doc?.documentElement;
    const pass = root?.getAttribute?.("data-core-ingame-pass");
    if (!pass || !INGAME_PASS_DOC_TITLE.test(String(doc?.title ?? ""))) return [];
    const out: CheckResult[] = [];
    const title = String(doc.title ?? "").slice(0, 32);
    out.push(doc.getElementById?.("core-ui-style") ? { id: "ingameSheet", ok: true } : { id: "ingameSheet", ok: false, why: `Core's sheet is not in the overlay's ${pass === "qam" ? "Quick Access" : "Steam menu"} (${title})` });
    const view = doc.defaultView;
    const stars = all(doc, "canvas[data-core-ui-stars]").some(node => { try { return !!shownRect(node) && view?.getComputedStyle?.(node)?.display !== "none"; } catch { return false; } });
    out.push(!stars ? { id: "ingameStars", ok: true } : { id: "ingameStars", ok: false, why: `a Starfield is drawn in the overlay's ${pass === "qam" ? "Quick Access" : "Steam menu"} while the game runs (${title})` });
    const down = root.getAttribute?.("data-core-ingame-down");
    if (down) out.push(down === "moved" ? { id: "ingameRailDown", ok: true } : { id: "ingameRailDown", ok: false, why: `Down on the in-game rail: focus ${down}` });
    const scroll = root.getAttribute?.("data-core-ingame-qam-scroll");
    if (scroll) out.push(scroll === "scrolls" || scroll === "fits" ? { id: "ingameQamScroll", ok: true } : { id: "ingameQamScroll", ok: false, why: `Quick Access's panel over the game does not scroll (${scroll})` });
    return out;
  } catch { return []; }
}

// ---- 3.4.24 (agent m4/3424-perf: AD1, AD2, AD7, AD8, AD11, AD13) ----
//   hasRule    no stylesheet of Core's holds a :has() (3.4.23 style A/B: Core's :has() rules alone cost Steam 466 ms/s
//              of long tasks on a Library scroll; every one is now a Core-set attribute, coreHasMarks.ts). Core's sheet
//              is #core-ui-style; any other <style> whose text names Core's own classes or attributes counts too. A
//              :has() in a sheet that is not Core's (a CSS Loader theme) is only noted.
export function hasRuleVerdict(sheets: Array<{ id: string; core: boolean; selectors: string[] }>): CheckResult {
  const bad = sheets.filter(sheet => sheet.core && sheet.selectors.length);
  const other = sheets.filter(sheet => !sheet.core && sheet.selectors.length);
  if (bad.length) return { id: "hasRule", ok: false, why: `Core's stylesheet still holds :has(): ${bad.map(sheet => `${sheet.id} (${sheet.selectors.length}): ${sheet.selectors[0]}`).join("; ")}`.slice(0, 220),
    where: bad.flatMap(sheet => sheet.selectors.slice(0, 3)).join(" | ").slice(0, 300) };
  return { id: "hasRule", ok: true, ...(other.length ? { where: `not Core's: ${other.map(sheet => `${sheet.id} (${sheet.selectors.length})`).join(", ")}`.slice(0, 200) } : {}) };
}
const CORE_SHEET_TEXT = /\.ph-|\.core-|data-core-|data-ph-|\.romm-core|\.assemble-core/;
export function sheetHasSelectors(text: string, limit = 6): string[] {
  const out: string[] = [];
  const css = String(text ?? "");
  let i = 0;
  while ((i = css.indexOf(":has(", i)) >= 0 && out.length < limit) {
    const comment = css.lastIndexOf("*/", i);
    const from = Math.max(css.lastIndexOf("}", i), css.lastIndexOf("{", i), comment < 0 ? -1 : comment + 1) + 1;
    const open = css.indexOf("{", i);
    out.push(css.slice(from, open < 0 ? Math.min(css.length, i + 160) : Math.min(open, from + 160)).trim());
    i += 5;
  }
  return out;
}
export function checkHasRules(doc: any): CheckResult[] {
  const sheets: Array<{ id: string; core: boolean; selectors: string[] }> = [];
  let styles: any[] = [];
  try { styles = Array.from(doc.querySelectorAll("style")); } catch { styles = []; }
  styles.forEach((style: any, index: number) => {
    const text = String(style?.textContent ?? "");
    if (!text.includes(":has(")) return;
    const id = String(style.id || "") || `style#${index}`;
    sheets.push({ id, core: id.startsWith("core-ui-style") || CORE_SHEET_TEXT.test(text), selectors: sheetHasSelectors(text) });
  });
  return [hasRuleVerdict(sheets)];
}
export function checks3424Perf(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [checkHasRules]) {
    try { out.push(...check(doc)); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.25 (agent m4/3425-core: AF2, AF3, AF4, AF5, AF7, AH4, AK1) ----
//   frameScroll    on the Library, Home and game pages (data-core-route="library") Big Picture's frame
//                  (div.BasicUI.GamepadMode) is never scrolled and is no scroll container (overflow: clip). AF2 / AH4:
//                  22-game-steam had it at 19 px (every surface 19 px high, Play 640 against the ROM page's 664),
//                  21-styleab-core-2 at 40 px.
//   playStill      Steam's or a ROM's Play focused on screen one has not scrolled its page (the page's scroller at 0): the
//                  two Play buttons then sit at the same place (AF2 parity).
//   hdrLimit       the game page's images are held to the standard range (dynamic-range-limit: standard, where the client
//                  knows the property): AF3, the capture lifted x1.7 while an HDR hero was on screen.
//   romCommunity   The Collector's Community pane (Core's, data-core-community-guides="rom") draws its rows clear (no slab)
//                  and Start Walkthrough gunmetal #23282E at rest, as Steam's (AF4).
//   focusBand      the focused item of a Library grid or a game page's tab ends above the footer's band (AH4).
//   tabIcons       every Library tab icon is one box size, centred on its label within 1 px (AK1).
// AF5 (Notifications' rows) and AF7 (the marks' cost) are the walk's "unreachable" and the perf step's Core ms/s.
export const CHECK3425_FOOTER_PX = 41;
export const CHECK3425_GUNMETAL = "35,40,46";
export function frameScrollVerdict(frames: Array<{ where: string; top: number; left: number; overflow: string }>): CheckResult[] {
  if (!frames.length) return [];
  const moved = frames.find(frame => Math.abs(frame.top) > 0.5 || Math.abs(frame.left) > 0.5);
  if (moved) return [{ id: "frameScroll", ok: false, why: `Big Picture's frame is scrolled ${Math.round(moved.top)} px (the whole screen moved up)`, where: moved.where }];
  const open = frames.find(frame => !/clip/.test(frame.overflow));
  return [open ? { id: "frameScroll", ok: false, why: `Big Picture's frame can still be scrolled (overflow ${open.overflow})`, where: open.where } : { id: "frameScroll", ok: true }];
}
export function focusBandVerdict(item: { top: number; bottom: number } | undefined, viewportHeight: number, where = ""): CheckResult[] {
  if (!item || !(viewportHeight > 0)) return [];
  const bottom = viewportHeight - CHECK3425_FOOTER_PX;
  if (item.bottom - item.top > bottom) return [];
  return [item.bottom > bottom + 1 ? { id: "focusBand", ok: false, why: `the focused item ends ${Math.round(item.bottom - bottom)} px under the footer's top`, where } : { id: "focusBand", ok: true }];
}
export function tabIconsVerdict(icons: Array<{ where: string; width: number; height: number; offset: number }>): CheckResult[] {
  if (icons.length < 2) return [];
  const first = icons[0];
  const odd = icons.find(icon => Math.abs(icon.width - first.width) > 0.5 || Math.abs(icon.height - first.height) > 0.5);
  if (odd) return [{ id: "tabIcons", ok: false, why: `tab icon ${odd.width}x${odd.height} beside ${first.width}x${first.height}`, where: odd.where }];
  const off = icons.find(icon => Math.abs(icon.offset) > 1);
  return [off ? { id: "tabIcons", ok: false, why: `tab icon ${Math.round(off.offset * 10) / 10} px off its label's centre`, where: off.where } : { id: "tabIcons", ok: true }];
}
export function romCommunityVerdict(seen: { rows: string[]; start?: { fill: string; focused: boolean } }): CheckResult[] {
  if (!seen.rows.length && !seen.start) return [];
  const slab = seen.rows.find(fill => { const m = /rgba?\(([^)]*)\)/.exec(fill); if (!m) return false; const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return parts.length >= 3 && (parts.length < 4 || parts[3] > 0.01); });
  if (slab) return [{ id: "romCommunity", ok: false, why: `a guide row is drawn on a slab (${slab})` }];
  if (seen.start && !seen.start.focused && rgbKey(seen.start.fill) !== CHECK3425_GUNMETAL) return [{ id: "romCommunity", ok: false, why: `Start Walkthrough at rest is ${seen.start.fill}, not #23282E` }];
  return [{ id: "romCommunity", ok: true }];
}
export function checks3425Core(doc: any, dom: { play?: string; tab?: string; tabTitle?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  const view = doc?.defaultView;
  const route = (() => { try { return doc?.documentElement?.getAttribute?.("data-core-route") ?? ""; } catch { return ""; } })();
  const style = (node: any, pseudo?: string) => { try { return view.getComputedStyle(node, pseudo); } catch { return undefined; } };
  const steps: Array<() => CheckResult[]> = [
    () => route !== "library" || !view ? [] : frameScrollVerdict(all(doc, ".BasicUI.GamepadMode").map(node => ({ where: label(node), top: Number(node.scrollTop) || 0, left: Number(node.scrollLeft) || 0, overflow: String(style(node)?.overflowY ?? "") }))),
    () => {
      if (!dom.play || !view || !pageIs(doc, "game")) return [];
      const play = all(doc, `${dom.play}.gpfocus, ${dom.play} .gpfocus`).find(node => !!shownRect(node));
      if (!play) return [];
      // 3.4.26 (AM4, tour 3.4.25 31-35: "scrolled 740 px" on the ROM tab captures, which are scrolled to the tabs on purpose):
      // only on screen one, Play itself on screen; a capture scrolled away from Play is not about focusing it.
      if (!playOnScreen3426(shownRect(play), Number(view.innerHeight) || 0)) return [];
      for (let node = play.parentElement, i = 0; node && i < 30; node = node.parentElement, i++) {
        if (node.scrollHeight > node.clientHeight + 2 && /(auto|scroll)/.test(String(style(node)?.overflowY ?? ""))) {
          const top = Number(node.scrollTop) || 0;
          // 3.5.3 (the 3.5.2 tour: "focusing Play scrolled the page 644 px" on every Steam tab capture but Activity): those
          // captures are scrolled to the tab row on purpose (644 px of a 758 px window), and on Red Dead Redemption's page
          // Play's row still peeks in under the top bar, so the 3.4.26 "Play on screen" test let them through. A scroll of
          // more than PLAY_STILL_TAB_SHARE of the window is the tour's own scroll to the tabs, not Play's focus.
          if (playStillTabCapture(top, Number(view.innerHeight) || 0)) return [];
          return [top > 0.5 ? { id: "playStill", ok: false, why: `focusing Play scrolled the page ${Math.round(top)} px`, where: label(node) } : { id: "playStill", ok: true }];
        }
      }
      return [];
    },
    () => {
      if (!view || !pageIs(doc, "game")) return [];
      let supported = false;
      try { supported = !!view.CSS?.supports?.("dynamic-range-limit", "standard"); } catch { supported = false; }
      if (!supported) return [];
      const image = all(doc, "img").find(node => !!shownRect(node));
      if (!image) return [];
      const limit = String((style(image) as any)?.dynamicRangeLimit ?? (style(image) as any)?.getPropertyValue?.("dynamic-range-limit") ?? "");
      return [limit === "standard" ? { id: "hdrLimit", ok: true } : { id: "hdrLimit", ok: false, why: `images may leave SDR (dynamic-range-limit ${limit || "unset"})`, where: label(image) }];
    },
    () => {
      const pane = all(doc, '[data-core-community-guides="rom"]').find(node => !!shownRect(node));
      if (!pane || !view) return [];
      const rows = all(pane, "[data-core-guide-row]").filter(node => !!shownRect(node) && !node.matches?.(".gpfocus,:focus-visible")).map(node => String(style(node)?.backgroundColor ?? ""));
      const button = all(pane, "[data-core-walkthrough-strip] .DialogButton").find(node => !!shownRect(node));
      return romCommunityVerdict({ rows, start: button ? { fill: String(style(button)?.backgroundColor ?? ""), focused: !!button.matches?.(".gpfocus,:focus-visible") } : undefined });
    },
    () => {
      if (!view || route !== "library") return [];
      const focused = (() => { try { return Array.from(doc.querySelectorAll(".gpfocus")).pop() as any; } catch { return undefined; } })();
      if (!focused || !(focused.closest?.("[data-core-library-scroller]") || (pageIs(doc, "game") && focused.closest?.('[data-core-game-tab] *, [data-core-community-guides], .romm-tab-content')))) return [];
      return focusBandVerdict(shownRect(focused), Number(view.innerHeight) || 0, label(focused));
    },
    () => {
      if (!view || !dom.tab || route !== "library" || pageIs(doc, "game")) return [];
      const tabs = all(doc, `${dom.tab}[data-core-tab][data-core-icon]`).filter(node => !!shownRect(node)).slice(0, 12);
      const icons = tabs.map(tab => {
        const host = (dom.tabTitle ? tab.querySelector(dom.tabTitle) : null) ?? tab;
        const before = style(host, "::before");
        const box = shownRect(host);
        let text: Rect | undefined;
        try { const range = doc.createRange(); range.selectNodeContents(host); const r = range.getBoundingClientRect(); text = r && r.height > 0 ? r : undefined; } catch { text = undefined; }
        const own = style(host);
        const padTop = Number.parseFloat(String(own?.paddingTop ?? "0")) || 0, padBottom = Number.parseFloat(String(own?.paddingBottom ?? "0")) || 0;
        const height = Number.parseFloat(String(before?.height ?? "0")) || 0, width = Number.parseFloat(String(before?.width ?? "0")) || 0;
        // With align-items: center the icon's centre is the label's content box centre; the name's own line box is the text's.
        const centre = box ? (box.top + padTop + (box.bottom - padBottom)) / 2 : 0;
        const offset = text && String(own?.alignItems ?? "") === "center" ? centre - (text.top + text.bottom) / 2 : (String(own?.alignItems ?? "") === "center" ? 0 : 99);
        return { where: label(tab), width, height, offset };
      }).filter(icon => icon.width > 0);
      return tabIconsVerdict(icons);
    },
  ];
  for (const step of steps) { try { out.push(...step()); } catch { /* The next check. */ } }
  return out;
}

// ---- 3.4.25 (agent m4/3425-motion: AE1-AE7, Core's motion pass, coreMotion3425.ts) ----
// The names below equal coreMotion3425.ts (MOTION_SHEET_ID, GLIDE_ATTRIBUTE, WAKE_ID, AMP_ATTRIBUTE; a test keeps them
// equal; this file imports nothing). At rest nothing of the motion pass may be left on screen: no landing tab whose own
// line is held back (that tab would show no marker), no gliding marker drawn, no wake veil, no ring flash, no bloom,
// and no Jarvis level on an orb while Jarvis is not listening.
export const MOTION_3425 = { sheet: "core-motion-3425", glide: "data-core-glide", wake: "core-wake-bloom", amp: "data-core-amp" } as const;
export function checkMotionSheet3425(doc: any): CheckResult[] {
  if (!doc?.documentElement?.hasAttribute?.("data-core-ui")) return [];
  const sheet = doc.getElementById?.(MOTION_3425.sheet);
  if (!sheet) return [{ id: "motionSheet", ok: false, why: "Core's motion sheet (core-motion-3425) is not in this document" }];
  const text = String(sheet.textContent ?? "");
  if (text.includes(":has(")) return [{ id: "motionSheet", ok: false, why: "the motion sheet holds :has()" }];
  return [{ id: "motionSheet", ok: true }];
}
export function checkMotionAtRest3425(doc: any): CheckResult[] {
  if (!doc?.documentElement?.hasAttribute?.("data-core-ui") || !doc.querySelectorAll) return [];
  const left: string[] = [];
  try {
    const held = doc.querySelectorAll(`[${MOTION_3425.glide}]`).length;
    if (held) left.push(`${held} tab(s) with the line held back`);
    if (doc.getElementById(MOTION_3425.wake)) left.push("the wake veil");
    const rings = doc.querySelectorAll(".core-motion-ring").length, blooms = doc.querySelectorAll(".core-motion-bloom").length;
    if (rings) left.push(`${rings} ring flash(es)`);
    if (blooms) left.push(`${blooms} bloom(s)`);
    const view = doc.defaultView;
    for (const ghost of Array.from(doc.querySelectorAll(".core-motion-glide")).slice(0, 2) as any[]) {
      const opacity = Number(view?.getComputedStyle?.(ghost)?.opacity ?? 0);
      if (opacity > 0.01 && !(ghost.getAnimations?.() ?? []).length) left.push("the gliding marker drawn at rest");
    }
  } catch { return []; }
  return [{ id: "motionAtRest", ok: left.length === 0, ...(left.length ? { why: `left on screen: ${left.join(", ")}` } : {}) }];
}
export function checks3425Motion(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [checkMotionSheet3425, checkMotionAtRest3425]) {
    try { out.push(...check(doc)); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.26 (agent m4/3426-motion: AN1, AN6, AN8, AM5, AE5/AC7, AQ1) ----
// Names equal coreLaunchScreen.ts (LAUNCH_ROOT_ID), coreMotion3426.ts (POWER_OPEN_ATTRIBUTE, NOTIF_LIST_ATTRIBUTE),
// coreDownloadSource3426.ts (COMBINED_DOWNLOAD_KEY) and coreAvatarRing.ts (data-core-dl); a test keeps them equal (this
// file imports nothing).
export const MOTION_3426 = { launch: "core-launch-screen", powerOpen: "data-core-power-open", notifList: "data-core-notif-list", combined: "__coreDownloadProgress",
  layers: 3, shiftWindowMs: 2500, shiftLimit: 0.01 } as const;
// The finite animations running now whose target `inside` accepts (the tour's settle ignores endless ones, so do these).
function runningFinite(doc: any, inside: (el: any) => boolean): string[] {
  const out: string[] = [];
  try {
    for (const animation of (doc.getAnimations?.() ?? []).slice(0, 400) as any[]) {
      if (animation.playState !== "running") continue;
      let end = Infinity;
      try { end = Number(animation.effect?.getComputedTiming?.().endTime ?? Infinity); } catch { end = Infinity; }
      if (!Number.isFinite(end)) continue;
      const el = animation.effect?.target;
      if (!el || !inside(el)) continue;
      out.push(`${String(animation.animationName || animation.transitionProperty || "animation")} on ${label(el)}`);
      if (out.length >= 4) break;
    }
  } catch { /* No animation API. */ }
  return out;
}
// AN8: Warp's sheet animates transforms and opacities only (no width, no left, no box-shadow pulse); a Warp on screen
// has its pre-drawn sky layers.
export function warpSheetVerdict(css: string, layers?: number): CheckResult[] {
  const bad = [/transition:width/, /@keyframes core-ls-sweep\{0%\{left/, /@keyframes core-ls-pulse\{[^}]*box-shadow/].filter(pattern => pattern.test(css));
  const out: CheckResult[] = [bad.length ? { id: "warpComposited", ok: false, why: `Warp's sheet animates layout or paint (${bad.map(String).join(", ")})` } : { id: "warpComposited", ok: true }];
  if (layers !== undefined) out.push(layers >= MOTION_3426.layers ? { id: "warpLayers", ok: true } : { id: "warpLayers", ok: false, why: `Warp is on screen with ${layers} sky layer(s), not ${MOTION_3426.layers}` });
  return out;
}
export function checkWarp3426(doc: any): CheckResult[] {
  const style = doc?.getElementById?.(`${MOTION_3426.launch}-style`);
  if (!style) return [];
  const root = doc.getElementById(MOTION_3426.launch);
  return warpSheetVerdict(String(style.textContent ?? ""), root ? all(root, ".core-ls-layer").length : undefined);
}
// AN1: Home at rest after a page load (the user has not moved yet): no hero crossfade, no title fading in, no art
// still waiting to be shown.
export function homeSettledVerdict(seen: { fading: number; titleIn: number; waiting: number }): CheckResult[] {
  const left = [seen.fading ? "the hero fading in" : "", seen.titleIn ? "the title fading in" : "", seen.waiting ? "hero art never shown (waiting)" : ""].filter(Boolean);
  return [{ id: "homeSettled", ok: left.length === 0, ...(left.length ? { why: `Home loaded with ${left.join(", ")}` } : {}) }];
}
export function checkHomeSettled3426(doc: any): CheckResult[] {
  if (!doc?.querySelector?.("[data-core-home-one]") || doc.documentElement?.hasAttribute?.("data-core-moved")) return [];
  return homeSettledVerdict({ fading: all(doc, "[data-core-home-one] .core-screen-layer.core-fade-in").length, titleIn: all(doc, "[data-core-home-one] .core-hero-title-text.core-title-in").length,
    waiting: all(doc, "[data-core-home-one] img.core-art-wait").filter(img => img.complete === true).length });
}
// AN6: the Power menu open: <html> marked, nothing around Core's list animating.
export function checkPowerSettled3426(doc: any): CheckResult[] {
  const list = all(doc, "[data-core-power-list]").find(shownRect);
  if (!list) return [];
  if (!doc.documentElement?.hasAttribute?.(MOTION_3426.powerOpen)) return [{ id: "powerSettled", ok: false, why: "the Power menu is open and <html> lacks data-core-power-open" }];
  const moving = runningFinite(doc, el => !!el.closest?.(".FullModalOverlay") && !el.closest?.(".core-power-list"));
  return [moving.length ? { id: "powerSettled", ok: false, why: `the Power menu's layers still animate: ${moving.join(", ")}` } : { id: "powerSettled", ok: true }];
}
// AM5: Quick Access > Notifications: the list is marked and nothing in it animates.
export function checkNotifStill3426(doc: any): CheckResult[] {
  const units = all(doc, "[data-core-notif]").filter(shownRect);
  if (!units.length) return [];
  if (!all(doc, `[${MOTION_3426.notifList}]`).length) return [{ id: "notifStill", ok: false, why: "the notifications list is not marked (data-core-notif-list)" }];
  const moving = runningFinite(doc, el => !!el.closest?.(`[${MOTION_3426.notifList}]`));
  return [moving.length ? { id: "notifStill", ok: false, why: `animations run in the notifications list: ${moving.join(", ")}` } : { id: "notifStill", ok: true }];
}
// AE5/AC7: the combined download value says something downloads; the avatar ring must say so too.
export function downloadRingVerdict(seen: { combinedActive: boolean; marked: boolean; avatar: boolean }): CheckResult[] {
  if (!seen.avatar || !seen.combinedActive) return [];
  return [seen.marked ? { id: "downloadRing", ok: true } : { id: "downloadRing", ok: false, why: "a download runs (window.__coreDownloadProgress.active) and the avatar ring is not shown (no data-core-dl)" }];
}
export function checkDownloadRing3426(doc: any): CheckResult[] {
  let combined: any;
  try { combined = (globalThis as any)[MOTION_3426.combined]; } catch { combined = undefined; }
  return downloadRingVerdict({ combinedActive: combined?.active === true, marked: !!doc?.documentElement?.hasAttribute?.("data-core-dl"), avatar: !!doc?.querySelector?.(".avatarHolder") });
}
// AQ1: the Steam menu open (its window's panel on screen, Steam's MenuStore saying so) holds a focused row.
export function checkMenuFocus3426(doc: any): CheckResult[] {
  if (doc?.documentElement?.getAttribute?.("data-core-side-open") !== "menu") return [];
  const canvas = all(doc, 'canvas[data-core-ui-stars="menu"]')[0];
  const menu = canvas?.parentElement;
  const box = menu ? shownRect(menu) : undefined;
  if (!menu || !box || box.left < -1) return [];
  return [menu.querySelector(".gpfocus") ? { id: "menuFocus", ok: true } : { id: "menuFocus", ok: false, why: "the Steam menu is open with no row focused", where: label(menu) }];
}
// AQ1: nothing behind an open side menu shifts. Layout shifts are watched per window (a buffered PerformanceObserver set up
// the first time a page is checked); shifts in the last shiftWindowMs while a side menu is open fail.
const shiftLogs = new WeakMap<object, Array<{ at: number; value: number; where: string }>>();
export function shiftVerdict(entries: Array<{ at: number; value: number; where: string }>, now: number): CheckResult[] {
  const recent = entries.filter(entry => now - entry.at <= MOTION_3426.shiftWindowMs);
  const total = recent.reduce((sum, entry) => sum + entry.value, 0);
  if (total <= MOTION_3426.shiftLimit) return [{ id: "menuNoShift", ok: true }];
  return [{ id: "menuNoShift", ok: false, why: `the page behind the open menu shifted (${total.toFixed(3)})`, where: [...new Set(recent.map(entry => entry.where).filter(Boolean))].slice(0, 3).join(", ") }];
}
export function checkMenuShift3426(doc: any): CheckResult[] {
  const view = doc?.defaultView;
  if (!view) return [];
  let log = shiftLogs.get(view);
  if (!log) {
    log = [];
    shiftLogs.set(view, log);
    try {
      const Observer = view.PerformanceObserver;
      const kept = log;
      if (Observer) new Observer((list: any) => {
        for (const entry of list.getEntries?.() ?? []) {
          if (entry.hadRecentInput) continue;
          const where = (() => { try { return label(entry.sources?.[0]?.node); } catch { return ""; } })();
          kept.push({ at: Number(entry.startTime) || 0, value: Number(entry.value) || 0, where });
          if (kept.length > 200) kept.splice(0, kept.length - 200);
        }
      }).observe({ type: "layout-shift", buffered: true });
    } catch { /* No layout-shift entries on this client. */ }
  }
  if (!doc.documentElement?.hasAttribute?.("data-core-side-open")) return [];
  return shiftVerdict(log, Number(view.performance?.now?.()) || 0);
}
export function checks3426Motion(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  for (const check of [checkWarp3426, checkHomeSettled3426, checkPowerSettled3426, checkNotifStill3426, checkDownloadRing3426, checkMenuFocus3426, checkMenuShift3426]) {
    try { out.push(...check(doc)); } catch { /* The next check. */ }
  }
  return out;
}

// ---- 3.4.26 (agent m4/3426-pages: AN1, AN2, AN3, AN5, AM4, AM6, AM11-AM18) ----
//   appsTiles      Home > Apps: Task manager then Add app last; every tile one compact Core tile (gunmetal at rest,
//                  #4B545D focused, no slab taller than APPS_TILE_MAX_PX) (AN1).
//   tabLineGap     the open Library tab's line sits TAB_LINE_GAP 6-8 px under its icon and label, centred on them (AN2).
//   filtersDialog  Steam's Library Filters dialog draws no Steam blue and no white row (AN2).
//   primaryLine    a focused ROM Play and a focused View Layout carry the white short line (AM11, AM18).
//   forgeBar       a focused Forge row carries the 3 px left bar, not the line underneath (AM17).
//   settingsRows   Steam's Settings rows at rest draw no slab (AM12); settingsCut: no row rests across the 40 px clip (AM16).
//   coverlessTile  a coverless Library capsule shows Core's gradient tile, never Steam's navy placeholder (AM15).
//   dlHero / dlGraph / dlFooter / dlRoms   Downloads: the hero card's columns and lines never overlap, the speed graph sits
//                  on no light box, the lists clear the footer, ROM items are listed whenever the bridge reports some (AN5).
export const APPS_TILE_MAX_PX = 140;
export const TAB_LINE_GAP_3426 = { min: 6, max: 8 } as const;
export const SETTINGS_CLIP_3426 = 40;
export const DL_FOOTER_PAD_MIN = 41;
const alpha3426 = (value: unknown) => { const m = /rgba?\(([^)]*)\)/.exec(String(value ?? "")); if (!m) return 0; const parts = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return parts.length >= 4 ? parts[3] : parts.length >= 3 ? 1 : 0; };
const light3426 = (value: unknown) => { const key = rgbKey(value); if (!key || alpha3426(value) < 0.5) return false; const [r, g, b] = key.split(",").map(Number); return r > 200 && g > 200 && b > 200; };
const steamBlue3426 = (value: unknown) => { const key = rgbKey(value); if (!key || alpha3426(value) < 0.3) return false; const [r, g, b] = key.split(",").map(Number); return b > 150 && b > r + 60 && b > g + 20; };
export function appsTilesVerdict(tiles: Array<{ id: string; fill: string; focused: boolean; height: number }>): CheckResult[] {
  if (!tiles.length) return [];
  if (tiles[tiles.length - 1].id !== "add") return [{ id: "appsTiles", ok: false, why: `Add app is not the last tile (${tiles[tiles.length - 1].id})` }];
  if (tiles.length < 2 || tiles[tiles.length - 2].id !== "task-manager") return [{ id: "appsTiles", ok: false, why: "no Task manager tile before Add app" }];
  const tall = tiles.find(tile => tile.height > APPS_TILE_MAX_PX);
  if (tall) return [{ id: "appsTiles", ok: false, why: `tile ${tall.id} is ${Math.round(tall.height)} px tall (a slab)` }];
  const rest = tiles.find(tile => !tile.focused && rgbKey(tile.fill) !== "35,40,46");
  if (rest) return [{ id: "appsTiles", ok: false, why: `tile ${rest.id} rests ${rest.fill}, not gunmetal #23282E` }];
  const focus = tiles.find(tile => tile.focused && rgbKey(tile.fill) !== "75,84,93");
  if (focus) return [{ id: "appsTiles", ok: false, why: `focused tile ${focus.id} is ${focus.fill}, not #4B545D` }];
  return [{ id: "appsTiles", ok: true }];
}
export function tabLineGapVerdict(seen: { gap: number; offset: number; where?: string } | undefined): CheckResult[] {
  if (!seen) return [];
  if (seen.gap < TAB_LINE_GAP_3426.min - 0.5 || seen.gap > TAB_LINE_GAP_3426.max + 0.5) return [{ id: "tabLineGap", ok: false, why: `the open tab's line sits ${Math.round(seen.gap * 10) / 10} px under its icon and label (6-8)`, where: seen.where }];
  if (Math.abs(seen.offset) > 1) return [{ id: "tabLineGap", ok: false, why: `the open tab's line is ${Math.round(seen.offset * 10) / 10} px off the centre of its icon and label`, where: seen.where }];
  return [{ id: "tabLineGap", ok: true }];
}
export function filtersDialogVerdict(fills: Array<{ fill: string; where: string }>): CheckResult[] {
  if (!fills.length) return [];
  const blue = fills.find(item => steamBlue3426(item.fill));
  if (blue) return [{ id: "filtersDialog", ok: false, why: `Steam's blue (${blue.fill}) in the Library Filters dialog`, where: blue.where }];
  const white = fills.find(item => light3426(item.fill));
  if (white) return [{ id: "filtersDialog", ok: false, why: `a white row (${white.fill}) in the Library Filters dialog`, where: white.where }];
  return [{ id: "filtersDialog", ok: true }];
}
export function primaryLineVerdict(buttons: Array<{ image: string; where: string }>): CheckResult[] {
  if (!buttons.length) return [];
  const bare = buttons.find(button => !/gradient/.test(button.image) || !/255,\s*255,\s*255/.test(button.image));
  return [bare ? { id: "primaryLine", ok: false, why: "a focused primary button has no white short line", where: bare.where } : { id: "primaryLine", ok: true }];
}
export function forgeBarVerdict(rows: Array<{ size: string; where: string }>): CheckResult[] {
  if (!rows.length) return [];
  const under = rows.find(row => !/^3px\s/.test(String(row.size.split(",").pop() ?? "").trim()));
  return [under ? { id: "forgeBar", ok: false, why: `a focused Forge row has no 3 px left bar (${under.size})`, where: under.where } : { id: "forgeBar", ok: true }];
}
// 3.4.27 (AS9, tour 3.4.26 52-settings-core-notifications-6 (34..95), 53-settings-core-updates-4 (-13..52) and -5 (34..81)):
// those rows' boxes crossed the clip while every line of their text sat wholly below it (or, for the -13..52 row, wholly
// above it, only its hairline showing), so nothing on screen was cut. With `text` (the row's line boxes) a row counts only
// when one of its lines crosses the clip; without it the box decides, as before.
export function settingsCutVerdict(rows: Array<{ top: number; bottom: number; where: string; text?: Array<{ top: number; bottom: number }> }>, clip = SETTINGS_CLIP_3426): CheckResult[] {
  if (!rows.length) return [];
  const crosses = (box: { top: number; bottom: number }) => box.top < clip - 2 && box.bottom > clip + 2;
  const cut = rows.find(row => crosses(row) && (!row.text || row.text.some(crosses)));
  return [cut ? { id: "settingsCut", ok: false, why: `a row rests across the ${clip} px clip (${Math.round(cut.top)}..${Math.round(cut.bottom)})`, where: cut.where } : { id: "settingsCut", ok: true }];
}
export function dlHeroVerdict(seen: { columns: Rect[]; lines: Rect[] } | undefined): CheckResult[] {
  if (!seen || !seen.columns.length) return [];
  const sorted = [...seen.columns].sort((a, b) => a.left - b.left);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].left < sorted[i - 1].right - 1) return [{ id: "dlHero", ok: false, why: `hero columns overlap by ${Math.round(sorted[i - 1].right - sorted[i].left)} px` }];
  const lines = seen.lines.filter(r => r.bottom > r.top);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) return [{ id: "dlHero", ok: false, why: "two lines of the hero card are drawn over each other" }];
  }
  return [{ id: "dlHero", ok: true }];
}
export function checks3426Pages(doc: any, dom: { tab?: string; tabTitle?: string; tabSelected?: string } = {}): CheckResult[] {
  const out: CheckResult[] = [];
  const view = doc?.defaultView;
  if (!view) return out;
  const style = (node: any, pseudo?: string) => { try { return view.getComputedStyle(node, pseudo); } catch { return undefined; } };
  const focused = (node: any) => { try { return !!node.matches?.(".gpfocus,:focus-visible"); } catch { return false; } };
  const steps: Array<() => CheckResult[]> = [
    () => {
      const root = all(doc, '[data-core-apps="apps"]').find(node => !!shownRect(node));
      if (!root) return [];
      const tiles = all(root, "[data-core-app-id]").filter(node => !!shownRect(node)).map(node => ({ id: String(node.getAttribute("data-core-app-id")), fill: String(style(node)?.backgroundColor ?? ""), focused: focused(node), height: (shownRect(node)!.bottom - shownRect(node)!.top) }));
      return appsTilesVerdict(tiles);
    },
    () => {
      if (!dom.tabSelected || !dom.tabTitle) return [];
      const tab = all(doc, `${dom.tabSelected}[data-core-tab][data-core-icon]`).find(node => !!shownRect(node));
      const title = tab?.querySelector?.(dom.tabTitle);
      const box = shownRect(title), own = title ? style(title) : undefined, after = title ? style(title, "::after") : undefined;
      if (!box || !own || !after || after.content === "none") return [];
      const padBottom = Number.parseFloat(String(own.paddingBottom ?? "0")) || 0, bottom = Number.parseFloat(String(after.bottom ?? "0")) || 0, height = Number.parseFloat(String(after.height ?? "0")) || 0;
      const lineTop = box.bottom - bottom - height, contentBottom = box.bottom - padBottom;
      const width = Number.parseFloat(String(after.width ?? "0")) || 0, marginLeft = Number.parseFloat(String(after.marginLeft ?? "0")) || 0, left = Number.parseFloat(String(after.left ?? "0")) || 0;
      const lineCentre = box.left + left + marginLeft + width / 2;
      return tabLineGapVerdict({ gap: lineTop - contentBottom, offset: lineCentre - (box.left + box.right) / 2, where: label(tab) });
    },
    () => {
      const dialog = all(doc, "[data-core-library-filters]").find(node => !!shownRect(node));
      if (!dialog) return [];
      const nodes = [dialog, ...all(dialog, "*").slice(0, 400)].filter(node => !!shownRect(node));
      return filtersDialogVerdict(nodes.map(node => ({ fill: String(style(node)?.backgroundColor ?? ""), where: label(node) })));
    },
    () => {
      const buttons = [...all(doc, ".romm-game-view :is(.romm-native-play,.romm-btn-play,.romm-native-install,.romm-btn-download-idle):is(.gpfocus,:focus-visible)"),
        ...all(doc, 'html[data-core-fallback] [data-react-nav-root] .DialogButton.Primary:is(.gpfocus,:focus-visible)')].filter(node => !!shownRect(node));
      return primaryLineVerdict(buttons.map(node => ({ image: String(style(node)?.backgroundImage ?? ""), where: label(node) })));
    },
    () => {
      const rows = all(doc, "button.forge-row:is(.gpfocus,:focus-visible)").filter(node => !!shownRect(node));
      return forgeBarVerdict(rows.map(node => ({ size: String(style(node)?.backgroundSize ?? ""), where: label(node) })));
    },
    () => {
      if (doc.documentElement?.getAttribute?.("data-core-route") !== "settings") return [];
      const rows = all(doc, ".DialogControlsSection > .Panel.Focusable").filter(node => !!shownRect(node));
      const slab = rows.find(node => !node.matches?.(".gpfocus,.gpfocuswithin,:focus-visible") && alpha3426(style(node)?.backgroundColor) > 0.05);
      const out3426: CheckResult[] = rows.length ? [slab ? { id: "settingsRows", ok: false, why: `a Settings row rests on a slab (${style(slab)?.backgroundColor})`, where: label(slab) } : { id: "settingsRows", ok: true }] : [];
      return [...out3426, ...settingsCutVerdict(rows.map(node => ({ ...shownRect(node)!, where: label(node), text: lineBoxes3427(doc, node) })))];
    },
    () => {
      const scroller = all(doc, "[data-core-library-scroller]")[0];
      if (!scroller) return [];
      const navy = all(scroller, "img[alt]").slice(0, 60).map(img => img.parentElement?.parentElement).filter(Boolean).find((art: any) => {
        const text = all(art, ":scope > *").find((kid: any) => !kid.querySelector?.("img") && kid.tagName !== "IMG" && String(kid.textContent ?? "").trim().length >= 2);
        return text && !/gradient/.test(String(style(text)?.backgroundImage ?? ""));
      });
      return navy ? [{ id: "coverlessTile", ok: false, why: "a coverless capsule shows Steam's placeholder, not Core's tile", where: label(navy) }] : [];
    },
    () => {
      const hero = all(doc, "[data-core-dl-hero-card]").find(node => !!shownRect(node));
      if (!hero) return [];
      const columns = all(hero, "[data-core-dlh-col]").map(node => shownRect(node)).filter(Boolean) as Rect[];
      const lines = all(hero, ".core-dlh-kicker,.core-dlh-title,.core-dlh-bytes,.core-dlh-stats,.core-dlh-graph,.core-dlh-bar").map(node => shownRect(node)).filter(Boolean) as Rect[];
      const out3426 = dlHeroVerdict({ columns, lines });
      const graph = all(hero, "[data-core-dlh-graph]")[0];
      if (graph) {
        let lit: any;
        for (let node = graph; node && node !== hero.parentElement; node = node.parentElement) if (light3426(style(node)?.backgroundColor)) { lit = node; break; }
        out3426.push(lit ? { id: "dlGraph", ok: false, why: `the speed graph sits on a light box (${style(lit)?.backgroundColor})`, where: label(lit) } : { id: "dlGraph", ok: true });
      }
      return out3426;
    },
    () => {
      if (!pageIs(doc, "downloads")) return [];
      const out3426: CheckResult[] = [];
      const steamGraph = all(doc, '[data-core-dl-part="graph"]').find(node => !!shownRect(node) && light3426(style(node)?.backgroundColor));
      if (steamGraph) out3426.push({ id: "dlGraph", ok: false, why: "Steam's speed graph sits on a light box", where: label(steamGraph) });
      const rows = all(doc, "[data-rbd-draggable-id]").filter(node => !!shownRect(node));
      const scroller = rows[0] ? (() => { for (let node = rows[0].parentElement; node; node = node.parentElement) { if (/(auto|scroll)/.test(String(style(node)?.overflowY ?? ""))) return node; } return undefined; })() : undefined;
      if (scroller) {
        const pad = Number.parseFloat(String(style(scroller)?.paddingBottom ?? "0")) || 0;
        out3426.push(pad >= DL_FOOTER_PAD_MIN ? { id: "dlFooter", ok: true } : { id: "dlFooter", ok: false, why: `the lists keep ${Math.round(pad)} px under their last row (the footer is ${DL_FOOTER_PAD_MIN})`, where: label(scroller) });
      }
      const reported = Number(doc.documentElement?.getAttribute?.("data-core-dl-reported") ?? 0) || 0;
      if (reported > 0) { const listed = all(doc, "[data-core-dl-rom]").length; out3426.push(listed > 0 ? { id: "dlRoms", ok: true } : { id: "dlRoms", ok: false, why: `The Collector reports ${reported} ROM download(s), none listed` }); }
      return out3426;
    },
    // AM2 (Vonn: Steam's focused Play reads light on the TV itself; 3.4.25's dynamic-range-limit did not take): what the
    // page's colour pipeline is, recorded on every game page capture (never a failure): whether the display is reported
    // HDR, whether this client knows dynamic-range-limit, and the hero image's format, so the next round can tie the lift
    // to an HDR hero (the 22-game-steam capture lifted x1.7 only while that page's hero showed).
    () => {
      if (!pageIs(doc, "game")) return [];
      const media = (query: string) => { try { return !!view.matchMedia?.(query)?.matches; } catch { return false; } };
      let limit = false;
      try { limit = !!view.CSS?.supports?.("dynamic-range-limit", "standard"); } catch { limit = false; }
      const hero = all(doc, "img").filter(node => !!shownRect(node)).sort((a, b) => { const ra = shownRect(a)!, rb = shownRect(b)!; return (rb.right - rb.left) * (rb.bottom - rb.top) - (ra.right - ra.left) * (ra.bottom - ra.top); })[0];
      const src = String(hero?.currentSrc ?? hero?.src ?? "");
      const format = /\.(avif|png|jpe?g|webp|jxl)(\?|$)/i.exec(src)?.[1]?.toLowerCase() ?? (src.startsWith("data:") ? "data" : "?");
      return [{ id: "playHdr", ok: true, where: `display ${media("(dynamic-range: high)") ? "HDR" : "SDR"}, video ${media("(video-dynamic-range: high)") ? "HDR" : "SDR"}, dynamic-range-limit ${limit ? "known" : "unknown"}, hero ${format}` }];
    },
  ];
  for (const step of steps) { try { out.push(...step()); } catch { /* The next check. */ } }
  return out;
}

// ---- 3.4.27 (agent m4/3427-qam: AV1, AV11) ----
//   powerConfirm   Power menu: while Restart's or Turn off's confirm is up, the focus is inside it and no row of the list
//                  is drawn beside it (a dialog the controller drives, AV1).
//   powerStars     Power menu: while Core's list is open, the host loop's Starfield canvases (power-menu, power-menu-screen)
//                  are not drawn over the list's own (the entrance does not change the sky, AV1).
//   quickSliders   Quick Access > Core: one "Brightness" slider (no TV brightness or OLED brightness beside it) and no
//                  separate TV picture row (AV11).
//   quickScroller  Quick Access > Core: no scroller of its own inside Core's tab (Steam's tab is the one the focus scrolls,
//                  AV11).
export function powerConfirmVerdict(seen: { open: boolean; focusInside: boolean; rowsShown: number }): CheckResult[] {
  if (!seen.open) return [];
  if (!seen.focusInside) return [{ id: "powerConfirm", ok: false, why: "the confirm is up and the focus is not on it (only a click could reach it)" }];
  if (seen.rowsShown > 0) return [{ id: "powerConfirm", ok: false, why: `${seen.rowsShown} row(s) of the list are drawn beside the confirm (the D-pad can leave it)` }];
  return [{ id: "powerConfirm", ok: true }];
}
export function quickSlidersVerdict(seen: { panel: boolean; brightness: number; old: string[]; tvRow: boolean }): CheckResult[] {
  if (!seen.panel) return [];
  if (seen.old.length) return [{ id: "quickSliders", ok: false, why: `an old brightness slider is drawn (${seen.old.join(", ")})` }];
  if (seen.brightness > 1) return [{ id: "quickSliders", ok: false, why: `${seen.brightness} Brightness sliders` }];
  if (seen.tvRow) return [{ id: "quickSliders", ok: false, why: "TV picture is still a row of its own (it is part of Display)" }];
  return [{ id: "quickSliders", ok: true }];
}
export function checks3427Qam(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  const view = doc?.defaultView;
  const steps: Array<() => CheckResult[]> = [
    () => {
      const confirm = all(doc, "[data-core-power-confirm]").find(shownRect);
      const active = doc?.activeElement, focused = all(doc, ".gpfocus").pop();
      const inside = !!confirm && ((active && confirm.contains?.(active) && active !== doc.body) || (focused && confirm.contains?.(focused)));
      return powerConfirmVerdict({ open: !!confirm, focusInside: !!inside, rowsShown: confirm ? all(doc, "[data-core-power-list] [data-core-power-row]").filter(shownRect).length : 0 });
    },
    () => {
      if (!all(doc, "[data-core-power-list]").find(shownRect) || !doc.documentElement?.hasAttribute?.("data-core-power-open")) return [];
      const drawn = all(doc, 'canvas[data-core-ui-stars="power-menu"],canvas[data-core-ui-stars="power-menu-screen"]').filter(canvas => { try { return view.getComputedStyle(canvas).display !== "none"; } catch { return false; } });
      return [drawn.length ? { id: "powerStars", ok: false, why: `${drawn.length} host Starfield canvas(es) drawn over the list's own` } : { id: "powerStars", ok: true }];
    },
    () => {
      const panel = all(doc, '[data-core-quick-layout="x23"]').find(shownRect);
      return quickSlidersVerdict({ panel: !!panel, brightness: panel ? all(panel, '[data-core-quick-toggle="brightness"]').length : 0,
        old: panel ? ["tv-brightness", "oled"].filter(id => all(panel, `[data-core-quick-toggle="${id}"]`).length) : [], tvRow: panel ? all(panel, '[data-core-quick="tv"]').length > 0 : false });
    },
    () => {
      const root = all(doc, ".ph-controls.ph-controls-quick").find(shownRect);
      if (!root) return [];
      const nested = all(root, "*").find(node => { try { return /auto|scroll/.test(view.getComputedStyle(node).overflowY); } catch { return false; } });
      return [nested ? { id: "quickScroller", ok: false, why: "a scroller inside Core's tab takes the controller's scrolling from Steam's tab", where: label(nested) } : { id: "quickScroller", ok: true }];
    },
  ];
  for (const step of steps) { try { out.push(...step()); } catch { /* The next check. */ } }
  return out;
}

// 3.4.27 (AS9): the line boxes of an element's text (at most 80 text nodes), for settingsCut. Undefined when none can be
// read (the check then judges the row's box, as before).
export function lineBoxes3427(doc: any, node: any): Array<{ top: number; bottom: number }> | undefined {
  try {
    const out: Array<{ top: number; bottom: number }> = [];
    const walker = doc.createTreeWalker(node, 4 /* SHOW_TEXT */);
    for (let text = walker.nextNode(), n = 0; text && n < 80; text = walker.nextNode(), n++) {
      if (!String(text.textContent ?? "").trim()) continue;
      const range = doc.createRange(); range.selectNodeContents(text);
      for (const r of Array.from(range.getClientRects() as ArrayLike<any>)) if (r.height > 0) out.push({ top: r.top, bottom: r.bottom });
    }
    return out.length ? out : undefined;
  } catch { return undefined; }
}

// ---- 3.4.27 (agent m4/3427-capture: AV9, AV10) ----
//   mediaEmptyOver  Media's empty state ("No captures yet") is never up while a capture tile is on the page (AV9: the empty
//                   state flashed over the page when the Steam menu opened; coreCapture3427.ts createEmptyHold).
//   dlBridge        on Downloads, Core's hub follows the Collector's current downloads bridge (AV10: 3.4.26 kept a
//                   withdrawn one after The Collector reloaded, so no ROM download ever showed); the line names how many
//                   ROM items the hub holds.
export const MEDIA_TILE_3427 = '.Focusable:has(img):not(:has(.Focusable img)):not([data-core-ui-chrome] *)';
export function dlBridgeVerdict(seen: { published: boolean; followed: boolean; roms: number } | undefined): CheckResult[] {
  if (!seen || !seen.published) return [];
  return [seen.followed ? { id: "dlBridge", ok: true, where: `${seen.roms} ROM item(s)` } : { id: "dlBridge", ok: false, why: "The Collector's downloads bridge is published and Core's hub does not follow it (ROM downloads would not show)" }];
}
export function checks3427Capture(doc: any): CheckResult[] {
  const out: CheckResult[] = [];
  try {
    if (pageIs(doc, "media")) {
      const empty = all(doc, ".core-media-empty").find(node => !!shownRect(node));
      const root = doc.querySelector("[data-react-nav-root]") ?? doc.body;
      let tile = false;
      try { tile = (Array.from(root?.querySelectorAll?.(MEDIA_TILE_3427) ?? []) as any[]).some(node => !!shownRect(node)); } catch { tile = false; }
      if (empty || tile) out.push(empty && tile ? { id: "mediaEmptyOver", ok: false, why: "Media's empty state is shown over capture tiles" } : { id: "mediaEmptyOver", ok: true });
    }
    if (pageIs(doc, "downloads")) {
      const host = doc.defaultView;
      const published = !!host?.__eternalCollectorDownloads;
      const hub = downloadsHub();
      out.push(...dlBridgeVerdict({ published, followed: !!hub && hub.bridge() === host.__eternalCollectorDownloads, roms: hub?.snapshot().roms.length ?? 0 }));
    }
  } catch { /* Nothing measured. */ }
  return out;
}
