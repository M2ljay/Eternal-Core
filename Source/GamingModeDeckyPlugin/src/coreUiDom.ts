// Eternal Core: Core UI's look at the live page (docs/eternal/CORE-UI.md). What a stylesheet cannot know from class
// maps alone, checked once a second while Core UI is on:
//
// - clearOpaqueLayers: large opaque layers inside the Steam menu or Quick Access (a plugin's panel wrapper,
//   Decky's, CSS Loader's grey area) would hide the stars; they are tagged data-core-ui-clear and go clear.
// - chromeState: whether the top bar / button-hint bar sits over game art (stays clear) or over a plain page
//   (pure black), by looking at what is behind it.
// - keepBelowLogo: the Steam menu's first row starts below the ring mark's band, whatever Steam's row container does.
//
// Every write is an attribute or an inline style recorded in InlineEdits, so turning Core UI off restores
// Steam's own values exactly. Self-contained (no imports): tests drive it with fake DOM structures.

export type View = {
  innerWidth: number; innerHeight: number;
  getComputedStyle?: (element: any) => any;
};

// Inline style writes that can be undone: Steam's own value and priority are kept per element and property.
export class InlineEdits {
  private saved = new Map<any, Map<string, { value: string; priority: string }>>();
  set(element: any, property: string, value: string) {
    try {
      const style = element?.style;
      if (!style) return;
      let props = this.saved.get(element);
      if (!props) { props = new Map(); this.saved.set(element, props); }
      if (!props.has(property)) props.set(property, { value: String(style.getPropertyValue?.(property) ?? ""), priority: String(style.getPropertyPriority?.(property) ?? "") });
      style.setProperty?.(property, value, "important");
    } catch { /* Left as Steam had it. */ }
  }
  has(element: any): boolean { return this.saved.has(element); }
  restore(element: any) {
    const props = this.saved.get(element);
    if (!props) return;
    this.saved.delete(element);
    for (const [property, old] of props) {
      try {
        if (old.value) element.style.setProperty(property, old.value, old.priority);
        else element.style.removeProperty?.(property);
      } catch { /* The element went with its window. */ }
    }
  }
  restoreAll() { for (const element of [...this.saved.keys()]) this.restore(element); }
  elements() { return [...this.saved.keys()]; }
}

export type Rgba = { r: number; g: number; b: number; a: number };
// "rgb(1, 2, 3)", "rgba(1,2,3,0.5)", "#RRGGBB", "transparent". Unknown: undefined.
export function parseColor(value: unknown): Rgba | undefined {
  const text = String(value ?? "").trim().toLowerCase();
  if (!text) return undefined;
  if (text === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const hex = /^#([0-9a-f]{6})$/.exec(text);
  if (hex) { const n = Number.parseInt(hex[1], 16); return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 }; }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(text);
  if (!fn) return undefined;
  let a = 1;
  if (fn[4] !== undefined) a = fn[4].endsWith("%") ? Number.parseFloat(fn[4]) / 100 : Number.parseFloat(fn[4]);
  return { r: Number(fn[1]), g: Number(fn[2]), b: Number(fn[3]), a: Number.isFinite(a) ? a : 1 };
}

function style(view: View, element: any): any {
  try { return view.getComputedStyle?.(element) ?? undefined; } catch { return undefined; }
}
function rectOf(element: any) {
  try { const r = element.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, right: r.left + r.width, bottom: r.top + r.height }; }
  catch { return undefined; }
}
const px = (value: unknown) => { const n = Number.parseFloat(String(value ?? "")); return Number.isFinite(n) ? n : 0; };

const INTERACTIVE_TAGS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA", "CANVAS", "IMG", "VIDEO", "SVG", "PICTURE", "IFRAME"]);
const INTERACTIVE_ROLES = new Set(["button", "slider", "switch", "checkbox", "option", "tab", "radio", "textbox", "menuitem"]);

export const CLEAR_ATTRIBUTE = "data-core-ui-clear";

// Tags every descendant of `host` that covers at least `share` of the host's area and paints an opaque or
// translucent colour (no picture) so the stylesheet makes it clear. Buttons, inputs, sliders and pictures are never
// touched. Bounded: at most `limit` elements are looked at, `depth` levels down. Answers how many were tagged.
export function clearOpaqueLayers(host: any, view: View, options: { share?: number; limit?: number; depth?: number; attribute?: string } = {}): number {
  const hostRect = rectOf(host);
  if (!hostRect || hostRect.width <= 0 || hostRect.height <= 0) return 0;
  const share = options.share ?? 0.3, limit = options.limit ?? 600, maxDepth = options.depth ?? 10;
  // 3.3.13: the fallback look (coreChromeState.ts) marks the same layers with its own attribute.
  const mark = options.attribute ?? CLEAR_ATTRIBUTE;
  const area = hostRect.width * hostRect.height;
  let looked = 0, tagged = 0;
  const queue: Array<[any, number]> = [];
  try { for (const child of Array.from(host.children ?? []) as any[]) queue.push([child, 1]); } catch { return 0; }
  while (queue.length && looked < limit) {
    const [element, depth] = queue.shift()!;
    looked++;
    const tag = String(element?.tagName ?? "").toUpperCase();
    if (INTERACTIVE_TAGS.has(tag)) continue;
    let role = "", classes = "";
    try { role = String(element.getAttribute?.("role") ?? "").toLowerCase(); classes = String(element.className?.baseVal ?? element.className ?? ""); } catch { /* Plain element. */ }
    if (INTERACTIVE_ROLES.has(role) || /\bDialogButton\b/.test(classes)) continue;
    let already = false;
    try { already = element.hasAttribute?.(mark) === true || element.getAttribute?.(mark) != null; } catch { already = false; }
    const rect = rectOf(element);
    if (rect && rect.width * rect.height >= area * share && !already) {
      const computed = style(view, element);
      const colour = parseColor(computed?.backgroundColor ?? computed?.["background-color"]);
      const image = String(computed?.backgroundImage ?? computed?.["background-image"] ?? "none");
      const picture = /url\(/i.test(image);
      if (!picture && ((colour && colour.a > 0.02) || /gradient/i.test(image))) {
        try { element.setAttribute(mark, "1"); tagged++; } catch { /* Left as it is. */ }
      }
    }
    if (depth < maxDepth) { try { for (const child of Array.from(element.children ?? []) as any[]) queue.push([child, depth + 1]); } catch { /* No children. */ } }
  }
  return tagged;
}

export type ChromeState = "black" | "clear";
// What is behind the top bar or the button-hint bar: game art (a picture, a video, an image background) keeps it
// clear; a plain page makes it pure black. Three points along it are checked; any art among them wins.
export function chromeState(element: any, doc: any, view: View, starsAttribute = "data-core-ui-stars"): ChromeState | undefined {
  const rect = rectOf(element);
  if (!rect || rect.width <= 0 || rect.height <= 0 || typeof doc?.elementsFromPoint !== "function") return undefined;
  const y = Math.min(view.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
  for (const fraction of [0.25, 0.5, 0.75]) {
    const x = Math.min(view.innerWidth - 1, Math.max(0, rect.left + rect.width * fraction));
    let stack: any[] = [];
    try { stack = Array.from(doc.elementsFromPoint(x, y) ?? []); } catch { stack = []; }
    for (const below of stack) {
      if (below === element) continue;
      try { if (element.contains?.(below)) continue; } catch { /* Not ours. */ }
      const tag = String(below?.tagName ?? "").toUpperCase();
      if (tag === "CANVAS" && below.getAttribute?.(starsAttribute) != null) break;
      if (tag === "IMG" || tag === "VIDEO" || tag === "PICTURE") return "clear";
      const computed = style(view, below);
      if (/url\(/i.test(String(computed?.backgroundImage ?? computed?.["background-image"] ?? ""))) return "clear";
      const colour = parseColor(computed?.backgroundColor ?? computed?.["background-color"]);
      if (colour && colour.a >= 0.9) break;
    }
  }
  // Nothing but plain colour (or nothing at all: the page's own black) behind it.
  return "black";
}

// 3.4.2 (3.4.1 TV, snapshot 153246: Home's tab row "randomly disappears" while scrolling the recently played row). Home's
// tab row (Favorites, Achievements, Club, L1/R1) sits under the button-hint bar. Behind the bar chromeState found game
// art (Steam's Home hero) and kept the bar clear; while Steam swaps the hero for the next game the hero is plain black
// for a moment, chromeState answered "black", the bar turned solid black (z-index 7000) and covered the tab row until
// the next hero arrived. Two rules, both pure:
// - a bar over a tab row that is on screen stays clear (chromeOverTabs): the tabs must never be covered while they fit;
// - clear turns black only after CHROME_BLACK_HOLD_MS of black in a row (settleChrome): a hero swap never flashes it.
export const CHROME_BLACK_HOLD_MS = 1500;
export type Box = { top: number; bottom: number; left: number; right: number; width: number; height: number };
export function chromeOverTabs(bar: Box | undefined, rows: Array<Box | undefined>): boolean {
  if (!bar || !(bar.width > 0 && bar.height > 0)) return false;
  return rows.some(row => !!row && row.width > 0 && row.height > 0 && row.top < bar.bottom && row.bottom > bar.top && row.left < bar.right && row.right > bar.left);
}
export type ChromeMemory = { state?: ChromeState; blackSince?: number };
// The state to show now, from what was shown, what chromeState answers and when black was first seen in a row.
export function settleChrome(memory: ChromeMemory, next: ChromeState, now: number): { state: ChromeState; memory: ChromeMemory } {
  if (next === "clear") return { state: "clear", memory: { state: "clear" } };
  if (memory.state === undefined || memory.state === "black") return { state: "black", memory: { state: "black" } };
  const since = memory.blackSince ?? now;
  if (now - since >= CHROME_BLACK_HOLD_MS) return { state: "black", memory: { state: "black" } };
  return { state: "clear", memory: { state: "clear", blackSince: since } };
}

// The Steam menu's first row must start below the ring mark's band. If Steam's row container ignores the band (an
// absolutely placed list, say), the container is pushed down by what is missing. Answers the element moved, if any.
export function keepBelowLogo(menu: any, itemSelector: string | undefined, band: number, view: View, edits: InlineEdits): any {
  if (!itemSelector) return undefined;
  const menuRect = rectOf(menu);
  if (!menuRect || menuRect.height <= 0) return undefined;
  let first: any;
  try { first = menu.querySelector(itemSelector); } catch { first = undefined; }
  const itemRect = first ? rectOf(first) : undefined;
  if (!first || !itemRect || itemRect.height <= 0) return undefined;
  const padding = px(style(view, menu)?.paddingTop);
  const wanted = menuRect.top + padding + band;
  const missing = Math.ceil(wanted - itemRect.top);
  if (missing <= 0) return undefined;
  // The menu's own child that holds the first row.
  let container = first;
  while (container && container.parentElement && container.parentElement !== menu) container = container.parentElement;
  if (!container || container.parentElement !== menu) return undefined;
  const computed = style(view, container);
  const position = String(computed?.position ?? "static");
  if (position === "absolute" || position === "fixed") edits.set(container, "top", `${px(computed?.top) + missing}px`);
  else edits.set(container, "margin-top", `${px(computed?.marginTop) + missing}px`);
  return container;
}

// 3.3.15 (game pages review G8, G14, G15): Steam's game-page sections (Your stuff, Community, the Activity feed) draw
// their own palette from hashed classes no class map names: Steam's blue progress fill rgb(26, 159, 255) on a near-black
// rounded track, grey panels (rgb(35, 38, 46), rgb(61, 68, 80)), radial and linear gradients, shadows, 2 to 10 px
// corners, blue and grey text. Core reads the computed style of each element under the sections and marks what it is
// (CORE_PALETTE_ATTRIBUTE: accent, panel, track; CORE_FLAT_ATTRIBUTE: gradient, shadow or corners to drop;
// CORE_INK_ATTRIBUTE: text to recolour); coreUiStyles.ts ("game-palette") paints the marks in Core's palette. Images,
// avatars (50%) and Core's own parts are left alone; each element is read once (the marks stay).
export const CORE_PALETTE_ATTRIBUTE = "data-core-pal";
export const CORE_FLAT_ATTRIBUTE = "data-core-flat";
export const CORE_INK_ATTRIBUTE = "data-core-ink";
export const CORE_RULE_ATTRIBUTE = "data-core-rule";
const SEEN_PALETTE = "data-core-pal-seen";
// 3.3.15 (game pages review, items 2 to 4): "button" for Steam's buttons on the page (Game Info's Store Page, DLC,
// Community Hub, ... row, Manage my media, View all my reviews) and for the floating "Scroll to top" pill (a Steam-blue
// box positioned over the page: raised, never crimson); white text steel (Steam's headings and names; the open tab's
// white is Core's and the tab row is never read); an SVG icon drawn white or blue (Game Info's feature list) steel.
export type PaletteMarks = { pal?: "accent" | "panel" | "track" | "button"; flat?: boolean; ink?: "steel" | "hint"; rule?: boolean };
export type PaletteHint = { tag?: string; classes?: string; role?: string | null };
const steamBlue = (c: { r: number; g: number; b: number }) => c.b >= 200 && c.r <= 120 && c.g >= 120 && c.b - c.r >= 100;
const greyish = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 40;
const whiteish = (c: { r: number; g: number; b: number }) => Math.min(c.r, c.g, c.b) >= 235;
const CORE_FILLS = new Set(["0,0,0", "26,29,33", "42,47,54", "58,64,72", "215,38,61", "224,49,74"]);
export const PILL_MAX_HEIGHT_PX = 56;
export function isButtonLike(hint: PaletteHint | undefined): boolean {
  if (!hint) return false;
  const tag = String(hint.tag ?? "").toUpperCase();
  return tag === "BUTTON" || hint.role === "button" || /(^|\s)DialogButton(\s|$)/.test(String(hint.classes ?? ""));
}
// 3.3.15 (QAM review Q1): `whiteInk` false keeps white text as it is (Quick Access: a plugin's own white on its crimson).
export type PaletteOptions = { whiteInk?: boolean };
export function paletteMarks(computed: any, hint?: PaletteHint, options: PaletteOptions = {}): PaletteMarks {
  const out: PaletteMarks = {};
  if (!computed) return out;
  const tag = String(hint?.tag ?? "").toUpperCase();
  const bg = parseColor(computed.backgroundColor ?? computed["background-color"]);
  const image = String(computed.backgroundImage ?? computed["background-image"] ?? "none");
  const radius = String(computed.borderTopLeftRadius ?? computed.borderRadius ?? "0px");
  const shadow = String(computed.boxShadow ?? "none");
  const height = parseFloat(String(computed.height ?? "0")) || 0;
  const position = String(computed.position ?? "static");
  const floating = position === "fixed" || position === "sticky" || position === "absolute";
  if (tag === "SVG") {
    const fill = parseColor(computed.fill), ink = parseColor(computed.color);
    if ((fill && fill.a > 0.2 && (whiteish(fill) || steamBlue(fill))) || (ink && ink.a > 0.2 && (whiteish(ink) || steamBlue(ink)) && !fill)) out.ink = "steel";
    return out;
  }
  // A knob, a dot or a pill (round and about as wide as tall: a switch's knob, a slider's handle, a status dot) keeps
  // its fill.
  const width = parseFloat(String(computed.width ?? "0")) || 0;
  const radiusPx = parseFloat(radius) || 0;
  const round = radius.includes("%") ? parseFloat(radius) >= 30 : height > 0 && radiusPx >= height / 2 - 0.5;
  const knob = round && height > 0 && width > 0 && width <= height * 2.5;
  if (bg && bg.a > 0.02 && !knob && !CORE_FILLS.has(`${bg.r},${bg.g},${bg.b}`)) {
    if (steamBlue(bg)) out.pal = floating && height > 12 && height <= PILL_MAX_HEIGHT_PX ? "button" : "accent";
    else if (greyish(bg) || bg.b >= bg.r) out.pal = isButtonLike(hint) ? "button" : height > 0 && height <= 12 ? "track" : "panel";
  } else if (isButtonLike(hint) && /gradient/i.test(image) && !/url\(/i.test(image)) out.pal = "button";
  if (/gradient/i.test(image) && !/url\(/i.test(image)) out.flat = true;
  if (shadow !== "none" && shadow !== "") out.flat = true;
  if (radius !== "0px" && radius !== "" && !radius.includes("%")) out.flat = true;
  // 3.3.15 (QAM review Q1, Q9): a blue or light rule (a border Steam draws between notifications or sections) gunmetal.
  for (const side of ["Top", "Bottom", "Left"]) {
    const widthPx = parseFloat(String(computed[`border${side}Width`] ?? "0")) || 0;
    const edge = parseColor(computed[`border${side}Color`]);
    if (widthPx > 0 && edge && edge.a > 0.05 && (steamBlue(edge) || (edge.b > edge.r + 20 && edge.b >= 140) || whiteish(edge))) out.rule = true;
  }
  const ink = parseColor(computed.color);
  if (ink && ink.a > 0.2) {
    if (steamBlue(ink) || (ink.b > ink.r + 30 && ink.b >= 180)) out.ink = "steel";
    else if (whiteish(ink) && options.whiteInk !== false) out.ink = "steel";
    else if (greyish(ink) && ink.r >= 100 && ink.r <= 160) out.ink = "hint";
  }
  return out;
}
// Marks the elements under `root` (at most `limit` read per call, breadth first), skipping images, Core's own parts,
// anything already read and (3.3.15) any subtree `skip` names (the tab row, the play bar: Core draws those). Answers how
// many were marked.
export function markGamePalette(root: any, view: View, limit = 400, skip?: string, options: PaletteOptions = {}): number {
  if (!root) return 0;
  let looked = 0, marked = 0;
  const queue: any[] = [];
  try { queue.push(...Array.from(root.children ?? [])); } catch { return 0; }
  while (queue.length && looked < limit) {
    const element = queue.shift();
    const tag = String(element?.tagName ?? "").toUpperCase();
    let classes = "";
    try { classes = String(element.className?.baseVal ?? element.className ?? ""); } catch { classes = ""; }
    if (tag === "IMG" || tag === "CANVAS" || tag === "VIDEO" || /\b(core-|romm-|forge-)/.test(classes)) continue;
    if (skip) { let skipped = false; try { skipped = element.matches?.(skip) === true; } catch { skipped = false; } if (skipped) continue; }
    let seen = false;
    try { seen = element.hasAttribute?.(SEEN_PALETTE) === true; } catch { seen = false; }
    if (!seen) {
      looked++;
      let role: string | null = null;
      try { role = element.getAttribute?.("role") ?? null; } catch { role = null; }
      const marks = paletteMarks(style(view, element), { tag, classes, role }, options);
      try {
        element.setAttribute(SEEN_PALETTE, "");
        if (marks.pal) element.setAttribute(CORE_PALETTE_ATTRIBUTE, marks.pal);
        if (marks.flat) element.setAttribute(CORE_FLAT_ATTRIBUTE, "");
        if (marks.ink) element.setAttribute(CORE_INK_ATTRIBUTE, marks.ink);
        if (marks.rule) element.setAttribute(CORE_RULE_ATTRIBUTE, "");
        if (marks.pal || marks.flat || marks.ink || marks.rule) marked++;
      } catch { /* Left as it is. */ }
    }
    // An SVG's inside is the icon's own drawing: its paint follows the mark on the SVG.
    if (tag === "SVG") continue;
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
  }
  return marked;
}
export const PALETTE_SEEN_ATTRIBUTE = SEEN_PALETTE;

// 3.3.17 (K5, snapshot 113853): the palette reader reads an element once, but a Media tile's focus glow and its REC badge
// are drawn only once the tile holds the focus, after the tile was read: the focused tile kept Steam's blue glow. The
// focused element under `root` (and what it holds, at most `limit` elements) is read again the first time it holds the
// focus; marks already made stay. Answers how many were cleared for the next read.
export const PALETTE_FOCUS_READ_ATTRIBUTE = "data-core-pal-focus-read";
export function rereadFocused(root: any, limit = 80): number {
  let focused: any;
  try { focused = root?.querySelector?.(".gpfocus"); } catch { focused = undefined; }
  if (!focused) return 0;
  try { if (focused.hasAttribute(PALETTE_FOCUS_READ_ATTRIBUTE)) return 0; focused.setAttribute(PALETTE_FOCUS_READ_ATTRIBUTE, ""); } catch { return 0; }
  let cleared = 0;
  const queue: any[] = [focused];
  while (queue.length && cleared < limit) {
    const element = queue.shift();
    try { if (element.hasAttribute?.(SEEN_PALETTE)) { element.removeAttribute(SEEN_PALETTE); cleared++; } } catch { /* Left as read. */ }
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
  }
  return cleared;
}

// 3.3.15 (QAM review Q9, Vonn's decision): Decky's "Unsupported Installation!" notification already in Steam's history is
// not shown either (new ones never reach it: coreToastFilter.ts). Found by Decky's own English title (Decky writes it in
// English only); the row is the nearest focusable panel above that text, at most five levels up.
export const CORE_HIDDEN_ATTRIBUTE = "data-core-hidden";
// 3.3.17 (snapshots 113438 to 115010: Decky's "Unsupported Installation!" pop-up toast at 16:34:38, Decky toasting it
// while Core's toast filter was not yet installed): `card` names the pop-up toast's card, which is hidden as a whole.
export function hideUnsupportedNotice(root: any, card?: string): number {
  const doc = root?.ownerDocument ?? root;
  if (!root || typeof doc?.createTreeWalker !== "function") return 0;
  let hidden = 0, seen = 0;
  try {
    const walker = doc.createTreeWalker(root, 4);
    for (let node = walker.nextNode(); node && seen < 800; node = walker.nextNode(), seen++) {
      if (!/^\s*unsupported installation!?\s*$/i.test(String(node.nodeValue ?? ""))) continue;
      let row = node.parentElement;
      if (card) { try { row = row?.closest?.(card) ?? null; } catch { row = null; } }
      else for (let step = 0; row && step < 5 && !(row.classList?.contains("Focusable") || row.classList?.contains("Panel")); step++) row = row.parentElement;
      if (row && row !== root && !row.hasAttribute(CORE_HIDDEN_ATTRIBUTE)) { row.setAttribute(CORE_HIDDEN_ATTRIBUTE, "unsupported"); hidden++; }
    }
  } catch { /* Left as Steam shows it. */ }
  return hidden;
}
