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
// Steam's own values exactly. Self-contained but for coreLearnedClasses.ts (itself import-free, 3.4.22 Z22): tests drive
// it with fake DOM structures.
import { learnControllerStat } from "./coreLearnedClasses";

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
// 3.4.15 (items 22-25, "choose the position that looks best"): a read element that is compact (an icon button, a small
// button, a tab: narrow, or not much wider than tall) is marked "compact": its focus is the short line underneath, never
// the left bar, which is for wide text rows only.
export const CORE_SHAPE_ATTRIBUTE = "data-core-pal-shape";
export const COMPACT_MAX_WIDTH_PX = 200;
export function isCompactShape(width: number, height: number): boolean {
  return width > 0 && height > 0 && (width <= COMPACT_MAX_WIDTH_PX || width <= height * 2.5);
}
// 3.4.28 (AW1, 39-media-steam-menu.json: Media's empty div.ClipManager.Panel.Focusable, 1348 x 678, was "compact" and
// drew the plate and line over the whole page when focused): an element covering at least half the window is "page"
// (equal to corePages3428.ts PAGE_SHAPE_3428 / PAGE_SHARE_3428; a test keeps them equal), never "compact": a page-sized
// focusable draws no focus at all (corePages3428.ts pagePlate3428Css).
export const CORE_PAGE_SHAPE = "page";
export const CORE_PAGE_SHARE = 0.5;
export function isPageShape(width: number, height: number, viewWidth: number, viewHeight: number): boolean {
  return viewWidth > 0 && viewHeight > 0 && width > 0 && height > 0 && width * height >= CORE_PAGE_SHARE * viewWidth * viewHeight;
}
// 3.4.15 (the Awesome Mix job's finding, items 24/25): in Quick Access the reader marked a plugin's own parts and the
// palette's focus rules then drew Core's left bar over the plugin's own focus (Mix's Repeat button, its Library tab).
// A plugin's own part is skipped with everything inside it: an element carrying a class of the plugin's own naming (no
// Steam module hash, not one of Steam's or Decky's shared names, not Core's own).
const SHARED_CLASSES = new Set(["DialogButton", "DialogDropDown", "DialogInput", "DialogInputLabelGroup", "DialogCheckbox", "DialogCheckbox_Container", "DialogLabel", "DialogBody",
  "DialogContent", "DialogControlsSection", "DialogFooter", "DialogHeader", "DialogToggle", "Focusable", "Panel", "gpfocus", "gpfocuswithin", "Primary", "Secondary", "Selected", "Active",
  "Disabled", "ReactVirtualized__Grid", "ReactVirtualized__Grid__innerScrollContainer"]);
export function isPluginOwnedClass(classes: string): boolean {
  return String(classes ?? "").split(/\s+/).some(token => token.length >= 3 && !token.includes("_") && !SHARED_CLASSES.has(token) && !/^(ph-|core-|Core)/.test(token) && /^[A-Za-z][A-Za-z0-9-]*$/.test(token));
}
const SEEN_PALETTE = "data-core-pal-seen";
// 3.3.15 (game pages review, items 2 to 4): "button" for Steam's buttons on the page (Game Info's Store Page, DLC,
// Community Hub, ... row, Manage my media, View all my reviews) and for the floating "Scroll to top" pill (a Steam-blue
// box positioned over the page: raised, never crimson); white text steel (Steam's headings and names; the open tab's
// white is Core's and the tab row is never read); an SVG icon drawn white or blue (Game Info's feature list) steel.
export type PaletteMarks = { pal?: "accent" | "panel" | "track" | "button" | "sliver"; flat?: boolean; ink?: "steel" | "hint"; rule?: boolean; compact?: boolean; outline?: boolean };
export type PaletteHint = { tag?: string; classes?: string; role?: string | null; textOnly?: boolean };
const steamBlue = (c: { r: number; g: number; b: number }) => c.b >= 200 && c.r <= 120 && c.g >= 120 && c.b - c.r >= 100;
const greyish = (c: { r: number; g: number; b: number }) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 40;
const whiteish = (c: { r: number; g: number; b: number }) => Math.min(c.r, c.g, c.b) >= 235;
const CORE_FILLS = new Set(["0,0,0", "26,29,33", "42,47,54", "58,64,72", "215,38,61", "224,49,74"]);
export const PILL_MAX_HEIGHT_PX = 56;
export const SLIVER_MAX_PX = 3;
export function isButtonLike(hint: PaletteHint | undefined): boolean {
  if (!hint) return false;
  const tag = String(hint.tag ?? "").toUpperCase();
  return tag === "BUTTON" || hint.role === "button" || /(^|\s)DialogButton(\s|$)/.test(String(hint.classes ?? ""));
}
// 3.3.15 (QAM review Q1): `whiteInk` false keeps white text as it is (Quick Access: a plugin's own white on its crimson).
export type PaletteOptions = { whiteInk?: boolean; textButtons?: boolean; skipPluginOwned?: boolean; greenAccent?: boolean };
const steamGreen = (c: { r: number; g: number; b: number }) => c.g >= 140 && c.g - c.r >= 40 && c.g - c.b >= 10;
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
  // Only what can take the focus has a shape that matters (a Focusable, a button).
  if (isCompactShape(width, height) && (isButtonLike(hint) || /(^|\s)Focusable(\s|$)/.test(String(hint?.classes ?? "")))) out.compact = true;
  if (bg && bg.a > 0.02 && !knob && !CORE_FILLS.has(`${bg.r},${bg.g},${bg.b}`)) {
    // 3.4.5 (Media capture: a stray 1 px crimson line down the far left edge): a hairline of Steam's blue standing on its
    // end (an edge or scroll marker, at most SLIVER_MAX_PX wide and taller than it is wide many times) is no fill to
    // recolour: it goes clear instead of crimson.
    if (steamBlue(bg) && width > 0 && width <= SLIVER_MAX_PX && height >= width * 8) out.pal = "sliver";
    else if (options.greenAccent && steamGreen(bg)) out.pal = "accent";
    else if (steamBlue(bg)) out.pal = floating && height > 12 && height <= PILL_MAX_HEIGHT_PX ? "button" : "accent";
    else if (greyish(bg) || bg.b >= bg.r) out.pal = isButtonLike(hint) ? "button" : height > 0 && height <= 12 ? "track" : "panel";
  } else if (isButtonLike(hint) && /gradient/i.test(image) && !/url\(/i.test(image)) out.pal = "button";
  // 3.4.12 (3.4.11 tour 22: Game Info's Store Page, Community Hub, ... row showed as bare words 80 px apart): Steam now
  // draws these text buttons with no fill at all. A Steam DialogButton that holds only words (no icon) and no fill of its
  // own is a button too: Core's raised plate, so it reads as one and its focus is the line underneath.
  else if (options.textButtons && hint?.textOnly && /(^|\s)DialogButton(\s|$)/.test(String(hint.classes ?? "")) && (!bg || bg.a <= 0.02) && image === "none") out.pal = "button";
  // 3.4.3 (E5: plugin sliders still Steam's blue): a fill drawn as a gradient of Steam's blue (a slider's track fill,
  // a progress bar) is the accent; a knob keeps its own.
  else if (!knob && /gradient/i.test(image) && !/url\(/i.test(image) && gradientColors(image).some(c => steamBlue(c) || (options.greenAccent === true && steamGreen(c)))) out.pal = height > 0 && height <= 12 ? "accent" : isButtonLike(hint) ? "button" : "accent";
  if (/gradient/i.test(image) && !/url\(/i.test(image)) out.flat = true;
  if (shadow !== "none" && shadow !== "") out.flat = true;
  if (radius !== "0px" && radius !== "" && !radius.includes("%")) out.flat = true;
  // 3.3.15 (QAM review Q1, Q9): a blue or light rule (a border Steam draws between notifications or sections) gunmetal.
  for (const side of ["Top", "Bottom", "Left"]) {
    const widthPx = parseFloat(String(computed[`border${side}Width`] ?? "0")) || 0;
    const edge = parseColor(computed[`border${side}Color`]);
    if (widthPx > 0 && edge && edge.a > 0.05 && (steamBlue(edge) || (edge.b > edge.r + 20 && edge.b >= 140) || whiteish(edge))) out.rule = true;
  }
  // 3.4.18 (tour 3.4.17 V5: the Activity feed's news rows kept faint box outlines): a wide element drawn with a border on
  // all four sides, whatever its colour, is a box outline, not a rule between items: option B has no boxes, so it goes.
  const sides = ["Top", "Right", "Bottom", "Left"].map(side => ({ width: parseFloat(String(computed[`border${side}Width`] ?? "0")) || 0, edge: parseColor(computed[`border${side}Color`]) }));
  if (!floating && width > COMPACT_MAX_WIDTH_PX && sides.every(side => side.width > 0 && !!side.edge && side.edge.a > 0.02)) out.outline = true;
  const ink = parseColor(computed.color);
  if (ink && ink.a > 0.2) {
    if (steamBlue(ink) || (ink.b > ink.r + 30 && ink.b >= 180)) out.ink = "steel";
    else if (whiteish(ink) && options.whiteInk !== false) out.ink = "steel";
    else if (greyish(ink) && ink.r >= 100 && ink.r <= 160) out.ink = "hint";
  }
  return out;
}
// A part of Steam's toggle (its box, rail or knob), by Steam's readable class names ("gamepaddialog_ToggleRail_…",
// "toggle_ToggleSwitch_…"), whatever the hash after them.
export const isTogglePartClass = (classes: string) => /(^|[\s_])Toggle(Rail|Switch|Row)?_/.test(String(classes ?? ""));
// Marks the elements under `root` (at most `limit` read per call, breadth first), skipping images, Core's own parts,
// anything already read and (3.3.15) any subtree `skip` names (the tab row, the play bar: Core draws those). Answers how
// many were marked.
// 3.5.1 (BF2): every element walked counts too, not only the new ones read: a page already read was walked whole on every
// pass (thousands of nodes over a game's overlay). At most PALETTE_VISIT_FACTOR times the limit (at least PALETTE_VISIT_MIN).
export const PALETTE_VISIT_FACTOR = 8;
export const PALETTE_VISIT_MIN = 400;
export function markGamePalette(root: any, view: View, limit = 400, skip?: string, options: PaletteOptions = {}): number {
  if (!root) return 0;
  let looked = 0, marked = 0, visited = 0;
  const visitCap = Math.max(PALETTE_VISIT_MIN, limit * PALETTE_VISIT_FACTOR);
  const queue: any[] = [];
  try { queue.push(...Array.from(root.children ?? [])); } catch { return 0; }
  while (queue.length && looked < limit && visited < visitCap) {
    visited++;
    const element = queue.shift();
    const tag = String(element?.tagName ?? "").toUpperCase();
    let classes = "";
    try { classes = String(element.className?.baseVal ?? element.className ?? ""); } catch { classes = ""; }
    if (tag === "IMG" || tag === "CANVAS" || tag === "VIDEO" || /\b(core-|romm-|forge-)/.test(classes)) continue;
    // 3.4.18 (V14, TV photo: every switch that is on drew a square crimson track beside the round off ones): a toggle's
    // parts are Steam's own, coloured only by the toggles rule. The reader marked a switch's rail when its classes changed
    // to On (data-core-flat, which squares any rounded box to the panel radius); a toggle is never read now.
    if (isTogglePartClass(classes)) continue;
    if (skip) { let skipped = false; try { skipped = element.matches?.(skip) === true; } catch { skipped = false; } if (skipped) continue; }
    if (options.skipPluginOwned && isPluginOwnedClass(classes)) continue;
    let seen = false;
    try { seen = element.hasAttribute?.(SEEN_PALETTE) === true; } catch { seen = false; }
    // 3.4.3 (E1, 3.4.2 tour: a game page tab's panels still Steam's blue-grey): an element read before Steam gave it its
    // loaded classes is read again once its classes change (focus classes aside); its old marks go first.
    const key = paletteClassKey(classes);
    if (seen) {
      let before: string | null = null;
      try { before = element.getAttribute?.(PALETTE_KEY_ATTRIBUTE) ?? null; } catch { before = null; }
      if (before !== null && before !== key) {
        seen = false;
        try { for (const name of [CORE_PALETTE_ATTRIBUTE, CORE_FLAT_ATTRIBUTE, CORE_INK_ATTRIBUTE, CORE_RULE_ATTRIBUTE, CORE_SHAPE_ATTRIBUTE]) element.removeAttribute?.(name); } catch { /* Read below. */ }
      }
    }
    if (!seen) {
      looked++;
      let role: string | null = null;
      try { role = element.getAttribute?.("role") ?? null; } catch { role = null; }
      let textOnly = false;
      try { textOnly = /\S/.test(String(element.textContent ?? "")) && !element.querySelector?.("svg,img"); } catch { textOnly = false; }
      const computed = style(view, element);
      const marks = paletteMarks(computed, { tag, classes, role, textOnly }, options);
      try {
        element.setAttribute(SEEN_PALETTE, "");
        element.setAttribute(PALETTE_KEY_ATTRIBUTE, key);
        if (marks.pal) element.setAttribute(CORE_PALETTE_ATTRIBUTE, marks.pal);
        if (marks.flat) element.setAttribute(CORE_FLAT_ATTRIBUTE, "");
        if (marks.ink) element.setAttribute(CORE_INK_ATTRIBUTE, marks.ink);
        if (marks.outline) element.setAttribute(CORE_RULE_ATTRIBUTE, "box");
        else if (marks.rule) element.setAttribute(CORE_RULE_ATTRIBUTE, "");
        // 3.4.28 (AW1): a page-sized element is "page" (computed size, already read; the window's size, no layout).
        let page = false;
        try { page = isPageShape(parseFloat(String(computed?.width ?? "0")) || 0, parseFloat(String(computed?.height ?? "0")) || 0, Number((view as any).innerWidth) || 0, Number((view as any).innerHeight) || 0); } catch { page = false; }
        if (page) element.setAttribute(CORE_SHAPE_ATTRIBUTE, CORE_PAGE_SHAPE);
        else if (marks.compact) element.setAttribute(CORE_SHAPE_ATTRIBUTE, "compact");
        if (marks.pal || marks.flat || marks.ink || marks.rule || marks.outline) marked++;
      } catch { /* Left as it is. */ }
    }
    // An SVG's inside is the icon's own drawing: its paint follows the mark on the SVG.
    if (tag === "SVG") continue;
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
  }
  return marked;
}
// 3.4.9 (N2, Vonn: "the installing plugin progress bar is blue"): Decky's install confirmation draws Steam's own progress
// bar (ProgressBarWithInfo) in a Steam dialog, which no class map Core reads names and no page reader visited (the game
// page, Media and Quick Access readers only). Inside Steam's dialogs only Steam's blue fills are marked, as the game page
// reader marks them (accent: Core's crimson through "game-palette"); nothing else in a dialog is read or changed.
// An element is read again only when its classes change.
export const BLUE_SEEN_ATTRIBUTE = "data-core-blue-seen";
export const DIALOG_ROOTS = ".ModalPosition_Content, .GenericConfirmDialog, [role=\"dialog\"]";
export function markBlueFills(root: any, view: View, limit = 300): number {
  if (!root) return 0;
  let looked = 0, marked = 0;
  const queue: any[] = [];
  try { queue.push(...Array.from(root.children ?? [])); } catch { return 0; }
  while (queue.length && looked < limit) {
    const element = queue.shift();
    const tag = String(element?.tagName ?? "").toUpperCase();
    if (tag === "IMG" || tag === "CANVAS" || tag === "VIDEO" || tag === "SVG") continue;
    let classes = "";
    try { classes = String(element.className?.baseVal ?? element.className ?? ""); } catch { classes = ""; }
    const key = paletteClassKey(classes);
    let seen: string | null = null;
    try { seen = element.getAttribute?.(BLUE_SEEN_ATTRIBUTE) ?? null; } catch { seen = null; }
    if (seen !== key) {
      looked++;
      let role: string | null = null;
      try { role = element.getAttribute?.("role") ?? null; } catch { role = null; }
      const marks = paletteMarks(style(view, element), { tag, classes, role }, { whiteInk: false });
      try {
        element.setAttribute(BLUE_SEEN_ATTRIBUTE, key);
        if (marks.pal === "accent") { element.setAttribute(CORE_PALETTE_ATTRIBUTE, "accent"); marked++; }
      } catch { /* Left as it is. */ }
    }
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
  }
  return marked;
}
export const PALETTE_SEEN_ATTRIBUTE = SEEN_PALETTE;
export const PALETTE_KEY_ATTRIBUTE = "data-core-pal-key";
// The colours a CSS gradient names (rgb()/rgba() only: that is how a computed style writes them).
export function gradientColors(image: string): Array<{ r: number; g: number; b: number; a: number }> {
  const out: Array<{ r: number; g: number; b: number; a: number }> = [];
  for (const match of String(image ?? "").matchAll(/rgba?\(([^)]*)\)/gi)) {
    const parts = match[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) out.push({ r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 });
    if (out.length >= 8) break;
  }
  return out;
}

// 3.4.3 (F, approved): Search drops Steam's "In library" badge from library results; the Store tab keeps it (a store
// result already in the library is worth saying). The badge is found by its words (Steam's, in Core's 12 languages) on an
// element with no element children, and its row (the element holding it and the library icon) is marked.
export const SEARCH_BADGE_ATTRIBUTE = "data-core-search-badge";
export const SEARCH_STORE_ATTRIBUTE = "data-core-search-store";
export const IN_LIBRARY_WORDS = ["in library", "nella libreria", "in libreria", "en la biblioteca", "dans la bibliothèque", "in der bibliothek", "na biblioteca",
  "у бібліотеці", "в библиотеке", "已在库中", "在库中", "ライブラリ内", "ライブラリにあり", "라이브러리에 있음", "लाइब्रेरी में"];
const STORE_TAB_WORDS = /^(store|negozio|tienda|boutique|magasin|shop|loja|магазин|商店|ストア|상점|स्टोर)$/i;
export const isInLibraryText = (text: unknown) => IN_LIBRARY_WORDS.includes(String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase());
const normalText = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
export const isStoreTabTitle =(text: unknown) => STORE_TAB_WORDS.test(String(text ?? "").replace(/\s+/g, " ").trim());
export function markSearchBadges(root: any, limit = 400): number {
  if (!root) return 0;
  let marked = 0;
  let nodes: any[] = [];
  try { nodes = Array.from(root.querySelectorAll("span,div")).slice(0, 4000); } catch { return 0; }
  for (const node of nodes) {
    if (marked >= limit) break;
    try {
      if (node.children?.length) continue;
      if (!isInLibraryText(node.textContent)) continue;
      // 3.4.12 (Search, 3.4.11 tour 34): the row is the parent only when the badge is all the text it holds (the badge
      // and the library icon). A parent that also holds the game's name or another line keeps it: only the badge and
      // its textless siblings (the icon) go.
      const parent = node.parentElement;
      const alone = !!parent && parent.children.length <= 3 && normalText(parent.textContent) === normalText(node.textContent);
      const rows: any[] = alone ? [parent] : [node, ...Array.from(parent?.children ?? []).filter((sibling: any) => sibling !== node && !normalText(sibling?.textContent))];
      for (const row of rows) if (!row.hasAttribute(SEARCH_BADGE_ATTRIBUTE)) { row.setAttribute(SEARCH_BADGE_ATTRIBUTE, ""); marked++; }
    } catch { /* Next. */ }
  }
  return marked;
}

// 3.4.15 (item 19): Steam's download indicator in the top bar (a square game icon over a thin progress bar, between
// search and the globe). While something downloads, the downloading game's icon is shown in the avatar's circle with
// Core's crimson ring instead (coreAvatarRing.ts), so Steam's indicator is marked and not drawn: a small top-bar item
// that holds a picture and is not the avatar.
export const HEADER_DOWNLOAD_ATTRIBUTE = "data-core-header-download";
export function markHeaderDownload(header: any): number {
  let marked = 0;
  try {
    for (const image of Array.from(header?.querySelectorAll?.("img") ?? []).slice(0, 12) as any[]) {
      if (image.closest?.(".avatarHolder")) continue;
      // Core's own parts in the bar (Jarvis's orb, the weather) are never Steam's indicator.
      if (image.closest?.('[id^="core-"], [class*="core-"], [data-core-orb]')) continue;
      const item = image.closest?.(".Focusable, button, [role='button']") ?? image.parentElement;
      if (!item || item.querySelector?.(".avatarHolder") || item.hasAttribute?.(HEADER_DOWNLOAD_ATTRIBUTE)) continue;
      const rect = item.getBoundingClientRect?.();
      if (rect && (rect.width > 64 || rect.height > 64)) continue;
      item.setAttribute(HEADER_DOWNLOAD_ATTRIBUTE, "");
      marked++;
    }
  } catch { /* Steam's indicator stays. */ }
  return marked;
}

// 3.4.15 (item 8, Vonn: "no badges on cover art"): Steam's small marks over a Library cover's corners (the
// controller badge, the "VR" badge, a count such as "2"). They have no class Core can name, so they are read by where they
// sit: a descendant of a capsule that is not the art (no image in it), much smaller than the capsule and in one of its
// corners (3.4.16: any corner). The outermost one is marked (COVER_BADGE_ATTRIBUTE) and not drawn. Pure on the rects it is handed.
export const COVER_BADGE_ATTRIBUTE = "data-core-cover-badge";
export type Rect = { left: number; top: number; width: number; height: number };
export function isCoverBadgeRect(box: Rect, part: Rect): boolean {
  if (!(box.width > 0 && box.height > 0 && part.width > 0 && part.height > 0)) return false;
  if (part.width > box.width * 0.45 || part.height > box.height * 0.3) return false;
  const cx = part.left + part.width / 2 - box.left, cy = part.top + part.height / 2 - box.top;
  if (cx < 0 || cy < 0 || cx > box.width || cy > box.height) return false;
  // 3.4.16 (tour 3.4.15 T4 and 09: a "2" count at the bottom left, a mark at the top right): any corner, not only the
  // bottom right. A part in the middle band (a title, a centred logo) is never a badge.
  const side = cx <= box.width * 0.35 || cx >= box.width * 0.65;
  const end = cy <= box.height * 0.25 || cy >= box.height * 0.6;
  return side && end;
}
// 3.4.20 (X10): a capsule scanned in the last COVER_BADGES_RESCAN_MS for the cover it shows now (its image's src) is not
// read again: the scan read every part's box of up to 120 capsules on every one-second sync. A badge Steam adds late is
// still caught by the rescan.
export const COVER_BADGES_RESCAN_MS = 8000;
const badgeScans = new WeakMap<object, { src: string; at: number }>();
export function markCoverBadges(boxes: any[], limit = 120, now: number = Date.now()): number {
  let marked = 0;
  for (const box of boxes.slice(0, limit)) {
    try {
      const seen = String(box.querySelector?.("img")?.getAttribute?.("src") ?? "");
      const prior = box && typeof box === "object" ? badgeScans.get(box) : undefined;
      if (seen && prior && prior.src === seen && now - prior.at < COVER_BADGES_RESCAN_MS) continue;
      const outer = box.getBoundingClientRect?.();
      if (!outer) continue;
      for (const part of Array.from(box.querySelectorAll?.("div,span,svg") ?? []) as any[]) {
        if (String(part.tagName).toUpperCase() === "IMG" || part.querySelector?.("img")) continue;
        if (part.closest?.(`[${COVER_BADGE_ATTRIBUTE}]`)) continue;
        if (!isCoverBadgeRect(outer, part.getBoundingClientRect())) continue;
        part.setAttribute(COVER_BADGE_ATTRIBUTE, "");
        marked++;
      }
      // Only once the capsule has a size (a capsule still laying out is scanned again on the next pass).
      if (seen && outer.width > 0 && outer.height > 0 && box && typeof box === "object") badgeScans.set(box, { src: seen, at: now });
    } catch { /* Next capsule. */ }
  }
  return marked;
}

// 3.4.3 (F, approved): Media with nothing in it teaches the screenshot button, in Core's look. Shown only after the
// page has held no tile for two passes (never over a page still loading), gone as soon as a tile appears.
export const MEDIA_EMPTY_ATTRIBUTE = "data-core-media-empty";
const MEDIA_EMPTY_PASSES = "data-core-media-empty-passes";
// 3.4.5 (3.4.4 tour: Media captured as a blank black page): `rendered`, the page has drawn its own frame (its tab row)
// with no tile and nothing loading: the empty state shows on that very pass instead of waiting for a second one.
// 3.4.19 (W22, Gemini's Media polish, locked by the owner): the empty state on the Starfield, centred, borderless: a
// round camera icon, "No captures yet", how to take one, and two pills naming the shortcuts (the keys in crimson).
export type MediaEmptyWords = { title: string; body: string; shot: { key: string; label: string }; clips: { key: string; label: string } };
const SVG_NS = "http://www.w3.org/2000/svg";
function cameraIcon(doc: any): any {
  if (typeof doc.createElementNS !== "function") return doc.createElement("span");
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.6"); svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round");
  const body = doc.createElementNS(SVG_NS, "path"); body.setAttribute("d", "M4 8h3l1.6-2.2h6.8L17 8h3v11H4z");
  const lens = doc.createElementNS(SVG_NS, "circle"); lens.setAttribute("cx", "12"); lens.setAttribute("cy", "13.2"); lens.setAttribute("r", "3.4");
  svg.append(body, lens);
  return svg;
}
function pill(doc: any, words: { key: string; label: string }): any {
  const box = doc.createElement("span"); box.className = "core-media-pill";
  const key = doc.createElement("b"); key.className = "core-media-pill-key"; key.textContent = words.key;
  const label = typeof doc.createTextNode === "function" ? doc.createTextNode(` \u00B7 ${words.label}`) : Object.assign(doc.createElement("span"), { textContent: ` \u00B7 ${words.label}` });
  box.append(key, label);
  return box;
}
export function syncMediaEmpty(doc: any, hasTiles: boolean, loading: boolean, words: MediaEmptyWords, rendered = false): "shown" | "removed" | "waiting" | "none" {
  try {
    const root = doc.querySelector("[data-react-nav-root]") ?? doc.body;
    const existing = doc.querySelector(`[${MEDIA_EMPTY_ATTRIBUTE}]`);
    const html = doc.documentElement;
    if (hasTiles || loading) {
      html.removeAttribute(MEDIA_EMPTY_PASSES);
      if (existing) { existing.remove(); return "removed"; }
      return "none";
    }
    if (existing) return "shown";
    const passes = Number(html.getAttribute(MEDIA_EMPTY_PASSES) ?? 0) + 1;
    html.setAttribute(MEDIA_EMPTY_PASSES, String(passes));
    if (passes < 2 && !rendered) return "waiting";
    const box = doc.createElement("div");
    box.setAttribute(MEDIA_EMPTY_ATTRIBUTE, "");
    box.className = "core-media-empty";
    box.setAttribute("role", "status");
    const icon = doc.createElement("div"); icon.className = "core-media-empty-icon"; icon.append(cameraIcon(doc));
    const title = doc.createElement("div"); title.className = "core-media-empty-title"; title.textContent = words.title;
    const body = doc.createElement("div"); body.className = "core-media-empty-body"; body.textContent = words.body;
    const pills = doc.createElement("div"); pills.className = "core-media-pills"; pills.append(pill(doc, words.shot), pill(doc, words.clips));
    box.append(icon, title, body, pills);
    root.appendChild(box);
    return "shown";
  } catch { return "none"; }
}
// Off Media: the empty state and its pass count go. Answers whether a box was removed.
export function clearMediaEmpty(doc: any): boolean {
  try {
    doc.documentElement?.removeAttribute?.(MEDIA_EMPTY_PASSES);
    const boxes = Array.from(doc.querySelectorAll?.(`[${MEDIA_EMPTY_ATTRIBUTE}]`) ?? []) as any[];
    for (const box of boxes) box.remove();
    return boxes.length > 0;
  } catch { return false; }
}
// Core's 12 languages. "Steam + R1" is the same keys everywhere.
const R1 = "Steam + R1";
export const MEDIA_EMPTY_WORDS: Record<string, MediaEmptyWords> = {
  en: { title: "No captures yet", body: "During a game, press the Steam button and R1 together to take a screenshot. Your captures and clips show up here.",
    shot: { key: R1, label: "Screenshot" }, clips: { key: "Recording", label: "Clips saved automatically" } },
  it: { title: "Ancora nessuna acquisizione", body: "Durante un gioco premi insieme il tasto Steam e R1 per fare uno screenshot. Le tue acquisizioni e le clip compaiono qui.",
    shot: { key: R1, label: "Screenshot" }, clips: { key: "Registrazione", label: "Clip salvate in automatico" } },
  es: { title: "Aún no hay capturas", body: "Durante una partida, pulsa a la vez el botón Steam y R1 para hacer una captura de pantalla. Tus capturas y clips aparecen aquí.",
    shot: { key: R1, label: "Captura de pantalla" }, clips: { key: "Grabación", label: "Clips guardados automáticamente" } },
  fr: { title: "Pas encore de captures", body: "En jeu, appuie en même temps sur le bouton Steam et R1 pour prendre une capture d'écran. Tes captures et tes clips apparaissent ici.",
    shot: { key: R1, label: "Capture d'écran" }, clips: { key: "Enregistrement", label: "Clips enregistrés automatiquement" } },
  de: { title: "Noch keine Aufnahmen", body: "Drücke im Spiel die Steam-Taste und R1 gleichzeitig, um einen Screenshot aufzunehmen. Deine Aufnahmen und Clips erscheinen hier.",
    shot: { key: R1, label: "Screenshot" }, clips: { key: "Aufnahme", label: "Clips werden automatisch gespeichert" } },
  pt: { title: "Ainda sem capturas", body: "Durante um jogo, aperte o botão Steam e R1 juntos para tirar uma captura de tela. Suas capturas e clipes aparecem aqui.",
    shot: { key: R1, label: "Captura de tela" }, clips: { key: "Gravação", label: "Clipes salvos automaticamente" } },
  uk: { title: "Ще немає знімків", body: "Під час гри натисніть разом кнопку Steam і R1, щоб зробити знімок екрана. Ваші знімки та кліпи з'являться тут.",
    shot: { key: R1, label: "Знімок екрана" }, clips: { key: "Запис", label: "Кліпи зберігаються автоматично" } },
  ru: { title: "Снимков пока нет", body: "Во время игры нажмите одновременно кнопку Steam и R1, чтобы сделать скриншот. Ваши снимки и клипы появятся здесь.",
    shot: { key: R1, label: "Скриншот" }, clips: { key: "Запись", label: "Клипы сохраняются автоматически" } },
  zh: { title: "还没有截图或剪辑", body: "游戏中同时按下 Steam 键和 R1 即可截图。你的截图和剪辑会显示在这里。",
    shot: { key: R1, label: "截图" }, clips: { key: "录制", label: "剪辑自动保存" } },
  ja: { title: "キャプチャはまだありません", body: "ゲーム中に Steam ボタンと R1 を同時に押すとスクリーンショットを撮影できます。キャプチャとクリップはここに表示されます。",
    shot: { key: R1, label: "スクリーンショット" }, clips: { key: "録画", label: "クリップは自動で保存されます" } },
  ko: { title: "아직 캡처가 없습니다", body: "게임 중에 Steam 버튼과 R1을 함께 누르면 스크린샷을 찍을 수 있습니다. 캡처와 클립이 여기에 표시됩니다.",
    shot: { key: R1, label: "스크린샷" }, clips: { key: "녹화", label: "클립이 자동으로 저장됩니다" } },
  hi: { title: "अभी कोई कैप्चर नहीं", body: "गेम खेलते समय Steam बटन और R1 एक साथ दबाकर स्क्रीनशॉट लें। आपके कैप्चर और क्लिप यहाँ दिखेंगे।",
    shot: { key: R1, label: "स्क्रीनशॉट" }, clips: { key: "रिकॉर्डिंग", label: "क्लिप अपने-आप सेव होती हैं" } },
};
export function mediaEmptyWords(locale: string): MediaEmptyWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return MEDIA_EMPTY_WORDS[language === "ua" ? "uk" : language] ?? MEDIA_EMPTY_WORDS.en;
}
// An element's classes without Steam's focus classes: what decides whether it is read again.
export function paletteClassKey(classes: string): string {
  return String(classes ?? "").split(/\s+/).filter(name => name && !/^gpfocus|^Focusable$|focus/i.test(name)).sort().join(" ").slice(0, 160);
}

// 3.4.3 (E5, the owner's 3.4.2 review): Quick Access's Decky tab is headed "Plugins" (Core's word, in the user's
// language), never "Decky". Only a text node that reads exactly "Decky" inside Quick Access's title is rewritten (the
// gear button beside it is left alone); React restoring it is answered on the next pass. Answers whether it wrote.
export const CORE_RENAMED_ATTRIBUTE = "data-core-renamed";
export function renameDeckyTitle(root: any, titleSelector: string | undefined, word: string): boolean {
  if (!root || !titleSelector || !word) return false;
  let titles: any[] = [];
  try { titles = Array.from(root.querySelectorAll(titleSelector)).slice(0, 4); } catch { return false; }
  for (const title of titles) {
    const stack: Array<{ node: any; depth: number }> = [{ node: title, depth: 0 }];
    while (stack.length) {
      const { node, depth } = stack.pop()!;
      for (const child of Array.from((node?.childNodes ?? []) as any[]).slice(0, 12)) {
        if (child?.nodeType === 3) {
          if (String(child.nodeValue ?? "").trim() === "Decky") {
            try { child.nodeValue = word; title.setAttribute?.(CORE_RENAMED_ATTRIBUTE, "plugins"); return true; } catch { return false; }
          }
        } else if (child?.nodeType === 1 && depth < 3 && !/^(BUTTON|svg|SVG)$/.test(String(child.tagName ?? "")) && !child.classList?.contains?.("DialogButton")) stack.push({ node: child, depth: depth + 1 });
      }
    }
  }
  return false;
}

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

// 3.4.5 (the 3.4.4 tour, Nuvio's page): Steam's own notice on a non-Steam game's page ("Some detailed information on
// <name> is unavailable because it is a non-Steam game or mod…") is plumbing on a console: its block is marked and the
// stylesheet hides it. Only an element whose own text (no element children) matches one of `patterns` is taken; the
// block is that element, or its parent when the parent holds little else (an icon beside it). Answers how many.
export const NONSTEAM_NOTICE_ATTRIBUTE = "data-core-nonsteam-note";
export function hideNonSteamNotice(root: any, patterns: RegExp[], limit = 3000): number {
  if (!root || !patterns.length) return 0;
  let nodes: any[] = [];
  try { nodes = Array.from(root.querySelectorAll("div,span,p")).slice(0, limit); } catch { return 0; }
  let marked = 0;
  for (const node of nodes) {
    try {
      if (node.children?.length) continue;
      const text = String(node.textContent ?? "").replace(/\s+/g, " ").trim();
      if (text.length < 24 || text.length > 400 || !patterns.some(pattern => pattern.test(text))) continue;
      const parent = node.parentElement;
      const block = parent && parent !== root && (parent.children?.length ?? 0) <= 2 && String(parent.textContent ?? "").trim().length <= text.length + 40 ? parent : node;
      if (!block.hasAttribute(NONSTEAM_NOTICE_ATTRIBUTE)) { block.setAttribute(NONSTEAM_NOTICE_ATTRIBUTE, ""); marked++; }
    } catch { /* Next. */ }
  }
  return marked;
}

// 3.4.18 (V12, Vonn: remove the small controller-type symbols in the play bar's stats row; the controller settings
// icon in the icon row stays): Steam's stat whose value is only a glyph (the controller support it shows for a game) and
// whose label names the controller. The label is told by Steam's own words for it where its localization has them
// (token values naming a controller, `words`), else by the word in Core's 12 languages. Marked with
// STAT_CONTROLLER_ATTRIBUTE; coreUiStyles.ts takes it out of the row, so the remaining stats keep the row's even gap.
export const STAT_CONTROLLER_ATTRIBUTE = "data-core-stat-controller";
export const CONTROLLER_WORDS = /\b(controllers?|gamepad|manette|mando|controle|steuerung)\b|контролер|контроллер|геймпад|コントローラー|手柄|控制器|컨트롤러|कंट्रोलर/i;
export function isControllerStatLabel(label: string, words: ReadonlySet<string> = new Set()): boolean {
  const text = String(label ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  if (!text || text.length > 40) return false;
  return words.has(text) || CONTROLLER_WORDS.test(text);
}
// A stat's value is a glyph: it holds an svg (or an img) and no words of its own beyond its label.
export function markControllerStats(root: any, words: ReadonlySet<string> = new Set(), limit = 24): number {
  let marked = 0;
  if (!root?.querySelectorAll) return 0;
  let stats: any[] = [];
  try { stats = (Array.from(root.querySelectorAll(":scope > *, :scope > * > *")) as any[]).slice(0, limit); } catch { stats = []; }
  for (const stat of stats) {
    try {
      if (!stat.querySelector?.("svg, img")) continue;
      const children = Array.from(stat.children ?? []) as any[];
      if (children.length < 2) continue;
      const label = String(children[0].textContent ?? "");
      const rest = children.slice(1).map(child => String(child.textContent ?? "").trim()).join("");
      if (rest || !isControllerStatLabel(label, words)) continue;
      if (!stat.hasAttribute(STAT_CONTROLLER_ATTRIBUTE)) stat.setAttribute(STAT_CONTROLLER_ATTRIBUTE, "");
      // 3.4.22 (Z22): its own class names, kept for the stylesheet (coreLearnedClasses.ts), so it is hidden on frame 0.
      learnControllerStat(stat);
      marked++;
    } catch { /* Next stat. */ }
  }
  return marked;
}
