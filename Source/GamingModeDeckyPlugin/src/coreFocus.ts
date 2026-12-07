// Eternal Core 3.4.10: the one focus and hover standard (docs/eternal/CORE-UI.md, "One focus standard (3.4.10)").
//
// Vonn: "The way the power menu looks should be the standard and that design pattern should be used throughout. Black
// starfield background with crimson bar and gray highlights on hover." And: "If it can't do a left bar it should be a
// crimson line underneath."
//
// 3.4.15 (Vonn's photo feedback, items 3, 12, 22, 23): "We should always be choosing positions that look the best." The
// left bar is for wide, text-led list rows only. Everything compact, short or square (tabs, Quick Access rail icons,
// icon buttons, small buttons, tiles, game art) takes a SHORT crimson line underneath, inside its box. A tab row shows one
// bar only (the open tab's marker and the focus line are the same short line in the same place). No ring on art.
//
// Every focused or hovered thing Core styles takes its look from here, in one of three forms:
//   row   : wide list rows (menu rows, settings rows, toggle and slider rows, list buttons): the soft grey fill, the
//           crimson bar inside the left edge (in a reserved gutter: text never sits under it), white text. Nothing else:
//           no ring, no lift, no glow, no underline, no inset shadow, no outline on a control inside the row.
//   under : compact things (tabs, rail icons, segmented controls, buttons, icon buttons, top-bar items, fields): the same
//           grey fill and a short crimson line centred along the bottom, inside the box.
//   tile  : art (game covers, collection tiles, app icons, window previews): never a fill, never a ring; the same short
//           crimson line, drawn by the tile's ::after inside the bottom of the art (focusMarkDeclarations).
//
// Pure and import-free on purpose: coreUiStyles.ts (Steam's windows) and corePalette.ts (Core's own pages) both build
// on it, and tests load it alone.

// The power menu's focused row as the TV shows it (3.4.9 UI Tour, 37-power-menu.jpg, a capture of Big Picture's frame):
// rgb(75, 84, 93). Inside Steam's context menus Core writes `liftedFill` instead: Steam brightens a focused context-menu
// item on its own (the same tour frame shows every colour in that row lifted about 1.75x: #2A2F36 becomes #4B545D, the
// bar's #E0314A becomes about #FF567D), so writing the target there would land far lighter than the power menu.
export const CORE_FOCUS = {
  fill: "#4B545D",
  liftedFill: "#2A2F36",
  bar: "#E0314A",
  text: "#FFFFFF",
  // The left bar: 3 px wide, 6 px in from the left edge, clear of the top and bottom by 8 px, rounded ends.
  edge: { widthPx: 3, insetPx: 6, endPx: 8 },
  // The line underneath: 3 px tall, 4 px up from the bottom edge, 28 px long and centred, rounded ends (3.4.15: short, the
  // open-tab marker's length, never the box's full width).
  line: { heightPx: 3, bottomPx: 4, lengthPx: 28 },
  // 3.4.15: art's mark is the same short line (28 x 3, centred, 4 px up inside the art), with a hairline of black so it reads on bright art.
  // 3.4.18 (V16, TV photo: the line seemed to sit behind a purple cover and blend in): drawn above every layer of the
  // tile (MARK_LAYER), solid, never blended or filtered, with a thin dark backing (keyline) so it reads on any art.
  mark: { heightPx: 3, bottomPx: 4, lengthPx: 28, keyline: "rgba(0, 0, 0, 0.55)" },
  // The ring is retired on art (3.4.15, item 3). Kept for the few non-art callers that still name it (a checkbox).
  ring: { offsetPx: 2, widthPx: 3 },
  // The text gutter a row reserves for its bar (inset + width + a 6 px gap): a row's own left padding never goes below it.
  gutterPx: 15,
} as const;

export type CoreFocusKind = "row" | "under" | "tile";
export type CoreFocusOptions = { fill?: string; bar?: string; text?: string };

type Bar = { widthPx: number; insetPx: number; endPx: number };
type Line = { heightPx: number; bottomPx: number; lengthPx: number };

// The left bar as background layers (two round caps and the bar between them): no pseudo-element, survives any corner.
export function focusEdgeLayers(color: string = CORE_FOCUS.bar, bar: Bar = CORE_FOCUS.edge): Record<string, string> {
  const r = bar.widthPx / 2, x = bar.insetPx + r, y = bar.endPx + r;
  const cap = (at: string) => `radial-gradient(circle at ${x}px ${at}, ${color} ${r}px, transparent ${r + 0.1}px)`;
  return {
    "background-image": `${cap(`${y}px`)}, ${cap(`calc(100% - ${y}px)`)}, linear-gradient(${color}, ${color})`,
    "background-size": `100% 100%, 100% 100%, ${bar.widthPx}px calc(100% - ${2 * y}px)`,
    "background-position": `0 0, 0 0, ${bar.insetPx}px 50%`,
    "background-repeat": "no-repeat",
    "box-shadow": "none",
  };
}

// The line underneath, the same way (round caps, a bar between them), so a rounded corner never bends it (3.4.9: the
// inset-shadow underline bent at the corners of rounded tabs). 3.4.15: short and centred (lengthPx), whatever the box's width.
export function focusLineLayers(color: string = CORE_FOCUS.bar, line: Line = CORE_FOCUS.line): Record<string, string> {
  const r = line.heightPx / 2, half = line.lengthPx / 2 - r, y = line.bottomPx + r;
  const cap = (at: string) => `radial-gradient(circle at ${at} calc(100% - ${y}px), ${color} ${r}px, transparent ${r + 0.1}px)`;
  return {
    "background-image": `${cap(`calc(50% - ${half}px)`)}, ${cap(`calc(50% + ${half}px)`)}, linear-gradient(${color}, ${color})`,
    "background-size": `100% 100%, 100% 100%, ${line.lengthPx - line.heightPx}px ${line.heightPx}px`,
    "background-position": `0 0, 0 0, 50% calc(100% - ${line.bottomPx}px)`,
    "background-repeat": "no-repeat",
    "box-shadow": "none",
  };
}

// The tile mark's stacking layer: above the cover's image, its overlays and Steam's badges inside the tile.
export const MARK_LAYER = 50;
// 3.4.15: art's short line as the declarations of a pseudo-element (the tile's ::after): art covers its own background, so
// the line is a small box of its own over the bottom of the art, centred. The tile must be positioned (relative or absolute).
export function focusMarkDeclarations(color: string = CORE_FOCUS.bar, mark: typeof CORE_FOCUS.mark = CORE_FOCUS.mark): Record<string, string> {
  return {
    content: '""', display: "block", position: "absolute", left: "50%", right: "auto", top: "auto", bottom: `${mark.bottomPx}px`,
    width: `${mark.lengthPx}px`, height: `${mark.heightPx}px`, "margin-left": `-${mark.lengthPx / 2}px`, "border-radius": "999px",
    "background-color": color, "background-image": "none", "box-shadow": `0 0 0 1px ${mark.keyline}`, opacity: "1", "pointer-events": "none", "z-index": String(MARK_LAYER),
    outline: "none", transform: "none", "mix-blend-mode": "normal", filter: "none",
  };
}

// The ring as a box-shadow value.
export function focusRingValue(color: string = CORE_FOCUS.bar, ring: { offsetPx: number; widthPx: number } = CORE_FOCUS.ring): string {
  return `0 0 0 ${ring.offsetPx}px #000000, 0 0 0 ${ring.offsetPx + ring.widthPx}px ${color}`;
}

// What every form clears: whatever another rule (Steam's, a plugin's, an older one of Core's) drew for focus.
const CLEARED = { outline: "none", "outline-offset": "0", filter: "none", animation: "none", transform: "none", translate: "none", scale: "none", "text-shadow": "none" } as const;

// The declarations of one form. `fill`, `bar` and `text` change the colours only (a crimson primary button keeps its
// crimson fill and takes a white line; Steam's context menus take liftedFill).
export function focusDeclarations(kind: CoreFocusKind, options: CoreFocusOptions = {}): Record<string, string> {
  const fill = options.fill ?? CORE_FOCUS.fill, bar = options.bar ?? CORE_FOCUS.bar, text = options.text ?? CORE_FOCUS.text;
  if (kind === "tile") return { outline: "none", "outline-offset": "0", filter: "none", animation: "none", "box-shadow": "none" };
  const layers = kind === "row" ? focusEdgeLayers(bar) : focusLineLayers(bar);
  return { "background-color": fill, ...layers, color: text, ...CLEARED };
}

// The same as CSS text ("a:b;c:d"), for Core's own pages (style elements in the components).
export function focusCssText(kind: CoreFocusKind, options: CoreFocusOptions & { important?: boolean } = {}): string {
  const bang = options.important ? " !important" : "";
  return Object.entries(focusDeclarations(kind, options)).map(([key, value]) => `${key}:${value}${bang}`).join(";");
}

// One whole rule: `selectors{declarations}`. The tile form adds its mark: `selectors::after{...}`.
export function focusRule(selectors: string | string[], kind: CoreFocusKind, options: CoreFocusOptions & { important?: boolean } = {}): string {
  const list = (Array.isArray(selectors) ? selectors : [selectors]).filter(Boolean);
  if (!list.length) return "";
  const own = `${list.join(",")}{${focusCssText(kind, options)}}`;
  return kind === "tile" ? own + focusMarkRule(list, options) : own;
}

// The tile's mark alone, as CSS: `a::after,b::after{...}` (Core's own pages, beside a coreFocus("tile") body).
export function focusMarkRule(selectors: string | string[], options: { bar?: string; important?: boolean } = {}): string {
  const list = (Array.isArray(selectors) ? selectors : [selectors]).filter(Boolean);
  if (!list.length) return "";
  const bang = options.important ? " !important" : "";
  const body = Object.entries(focusMarkDeclarations(options.bar ?? CORE_FOCUS.bar)).map(([key, value]) => `${key}:${value}${bang}`).join(";");
  return `${list.map(sel => `${sel}::after`).join(",")}{${body}}`;
}

// 3.4.16 (G2, Vonn's decision 6 Dec 01:02): a primary button (Play, Install, every other primary button of Core's) is
// gunmetal at rest, like any other button, and crimson only while it has focus, with the short white line underneath.
// No gradient, no outer ring, no lift. `rest` is the button's resting fill; `focus` its focused fill and line.
export const CORE_PRIMARY = { rest: "#2A2F36", text: "#FFFFFF", focus: "#E0314A", line: "#FFFFFF" } as const;
export function primaryRestDeclarations(): Record<string, string> {
  return { "background-color": CORE_PRIMARY.rest, "background-image": "none", color: CORE_PRIMARY.text, "box-shadow": "none", outline: "none", filter: "none" };
}
export function primaryFocusDeclarations(): Record<string, string> {
  return focusDeclarations("under", { fill: CORE_PRIMARY.focus, bar: CORE_PRIMARY.line, text: CORE_PRIMARY.text });
}
// Both as one CSS text: `rest{...}focused{...}` for Core's own pages.
export function primaryCss(rest: string | string[], focused: string | string[], important = true): string {
  const bang = important ? " !important" : "";
  const text = (declarations: Record<string, string>) => Object.entries(declarations).map(([key, value]) => `${key}:${value}${bang}`).join(";");
  const list = (value: string | string[]) => (Array.isArray(value) ? value : [value]).filter(Boolean).join(",");
  return `${list(rest)}{${text(primaryRestDeclarations())}}${list(focused)}{${text(primaryFocusDeclarations())}}`;
}

// 3.4.18 (V16, V17, V18): one cover-focus rule for every cover grid. 3.4.19 (W12, Vonn's locked decision 6 Dec: Gemini's
// "Kinetic Dock · Smooth" with Neighbor Dim, Glass Sheen and Edge Guard; it replaces 3.4.18's 1.15x growth from the top
// edge and W4's anchor-by-position): the focused cover lifts CORE_COVER_FOCUS.liftPx and scales by CORE_COVER_FOCUS.scale
// (one transform: Steam's own scale and translate on the same element are cleared, so only one scale ever applies),
// brightens a touch and drops a shadow; a one-shot glass sheen crosses it (its ::before); the 28 x 3 crimson bar scales in
// 4 px up inside the art over a dark scrim (its ::after). The other covers of the grid or row holding the focus dim
// (the grid is marked by the edge guard, coreCoverEdge.ts: no :has() across a long Library, which brought back item
// 33's scroll lag). The origin follows the cover's place on screen (COVER_EDGE_ATTRIBUTE, written by the edge guard on
// focus, since Steam's grids are virtualized): a cover in the bottom row grows up and away from the footer, one at the
// left or right edge grows inwards. Reduced motion: no motion and no sheen.
// One deviation from the spec, from Vonn's guide (no rings on art): the focused shadow has no 1 px white ring.
// 3.4.20 (X19, Vonn's decision 18:59): no neighbour dim on any cover grid (Favorites, Library, Consoles, Media): the
// hover is the same everywhere. 3.4.20 (X10, the Library's heavy slowdown): nothing is promoted or filtered at rest;
// `will-change` and the filter are on the one focused cover only (every resting cover in a long Library carried
// `will-change: transform, filter, box-shadow` and the dim's filter: dozens of promoted, filtered layers).
export const CORE_COVER_FOCUS = {
  liftPx: 8,
  scale: 1.022,
  durInMs: 222,
  durOutMs: 190,
  easeIn: "cubic-bezier(0.2, 1.15, 0.35, 1)",
  easeOut: "cubic-bezier(0.25, 0.9, 0.3, 1)",
  focusedFilter: "brightness(1.07) contrast(1.04)",
  focusedShadow: "0 16px 26px -6px rgba(0, 0, 0, 0.9)",
  sheenDurMs: 420,
  sheenEase: "cubic-bezier(0.22, 0.85, 0.32, 1)",
  barWidthPx: 28,
  barHeightPx: 3,
  barBottomPx: 4,
  barScrim: "0 2px 10px 4px rgba(0, 0, 0, 0.65)",
} as const;
export const COVER_FOCUS_SCALE = CORE_COVER_FOCUS.scale;
// 3.4.19 (W22, Gemini's Media polish, locked by the owner): the same rule with Media's values for its 16:9 capture tiles.
// 3.4.20 (X19): no neighbour dim (its filter token is gone).
export type CoverFocusTokens = { liftPx: number; scale: number };
export const CORE_MEDIA_COVER_FOCUS: CoverFocusTokens = { liftPx: 6, scale: 1.026 };
export const COVER_FOCUS_MS = CORE_COVER_FOCUS.durInMs;
// The edge guard's mark on a cover: the edges of the screen it sits at ("bottom", "left", "right", space separated).
// 3.4.20 (X19): the grid mark (COVER_GRID_ATTRIBUTE, the neighbour dim's scope) is no longer written.
export const COVER_EDGE_ATTRIBUTE = "data-core-edge";
export const COVER_EDGE_ORIGINS: Record<string, string> = { "": "50% 50%", bottom: "50% 88%", left: "24% 50%", right: "76% 50%", "bottom left": "24% 88%", "bottom right": "76% 88%" };
// 3.4.19 (W20): Home's Recent shelf grows from 86% of its height (the shelf sits on the footer, so every cover is a
// bottom-edge cover); the edge guard's left and right x origins stay. Written after coverFocusCss, at its specificity.
export const SHELF_ORIGIN_Y_PCT = 86;
export function shelfOriginCss(tiles: string): string {
  const x = (edges: string) => (COVER_EDGE_ORIGINS[edges] ?? "50% 50%").split(" ")[0];
  const at = (edges: string) => edges ? `${tiles}${edges.split(" ").map(edge => `[${COVER_EDGE_ATTRIBUTE}~="${edge}"]`).join("")}` : tiles;
  return Object.keys(COVER_EDGE_ORIGINS).map(edges => `${at(edges)}{transform-origin:${x(edges)} ${SHELF_ORIGIN_Y_PCT}% !important}`).join("");
}
// How near an edge counts: a cover within EDGE_SIDE_PX of the left or right side, or whose bottom is within EDGE_BOTTOM_PX
// of the footer's top (or the window's bottom when there is no footer).
export const COVER_EDGE_SIDE_PX = 64;
export const COVER_EDGE_BOTTOM_PX = 28;
export const COVER_EDGE_FOOTER_PX = 64;
export type EdgeRect = { left: number; right: number; top: number; bottom: number };
// The edges a cover at `rect` sits at, in the window (`width` x `height`), with the footer's top at `footerTop`. Pure.
export function coverEdges(rect: EdgeRect, view: { width: number; height: number }, footerTop?: number): string[] {
  const height = Number(view.height) || 1080, width = Number(view.width) || 1920;
  const floor = Number.isFinite(footerTop) && footerTop! > 0 && footerTop! <= height ? footerTop! : height - COVER_EDGE_FOOTER_PX;
  const edges: string[] = [];
  if (rect.bottom >= floor - COVER_EDGE_BOTTOM_PX) edges.push("bottom");
  if (rect.left <= COVER_EDGE_SIDE_PX) edges.push("left");
  else if (rect.right >= width - COVER_EDGE_SIDE_PX) edges.push("right");
  return edges;
}
export function coverFocusDeclarations(tokens?: Partial<CoverFocusTokens>): { rest: Record<string, string>; focused: Record<string, string> } {
  const k = { ...CORE_COVER_FOCUS, ...(tokens ?? {}) };
  return {
    rest: { position: "relative", overflow: "hidden", "transform-origin": COVER_EDGE_ORIGINS[""], "will-change": "auto", outline: "none", "box-shadow": "none",
      scale: "none", translate: "none", transform: "none", filter: "none",
      transition: `transform ${k.durOutMs}ms ${k.easeOut}, filter ${k.durOutMs}ms ease-out, box-shadow ${k.durOutMs}ms ease-out` },
    focused: { "z-index": "20", scale: "none", translate: "none", transform: `translate3d(0, -${k.liftPx}px, 0) scale(${k.scale})`, filter: k.focusedFilter, "box-shadow": k.focusedShadow, outline: "none", "will-change": "transform",
      transition: `transform ${k.durInMs}ms ${k.easeIn}, filter 120ms ease-out, box-shadow 140ms ease-out` },
  };
}
export const COVER_SHEEN_KEYFRAMES = "coreCoverSheen";
// The room a scroller of covers keeps under and beside them: the lift above, the growth below and beside a cover of
// `heightCss` / `widthCss` (CSS lengths).
export const coverGrowthBelow = (heightCss: string) => `calc(${heightCss} * ${((COVER_FOCUS_SCALE - 1) / 2).toFixed(3)})`;
export const coverGrowthBeside = (widthCss: string) => `calc(${widthCss} * ${((COVER_FOCUS_SCALE - 1) / 2).toFixed(3)})`;
// The whole rule for the covers `rest` (and `focused`: the same covers with the focus): see CORE_COVER_FOCUS.
export function coverFocusCss(rest: string | string[], focused: string | string[], important = true, tokens?: Partial<CoverFocusTokens>): string {
  const bang = important ? " !important" : "";
  const k = { ...CORE_COVER_FOCUS, ...(tokens ?? {}) };
  const text = (declarations: Record<string, string>) => Object.entries(declarations).map(([key, value]) => `${key}:${value}${bang}`).join(";");
  const list = (value: string | string[]) => (Array.isArray(value) ? value : [value]).filter(Boolean);
  const tiles = list(rest), on = list(focused);
  if (!tiles.length) return "";
  const { rest: at, focused: lifted } = coverFocusDeclarations(tokens);
  const join = (tail: string, from: string[] = tiles) => from.map(sel => `${sel}${tail}`).join(",");
  const origins = Object.entries(COVER_EDGE_ORIGINS).filter(([edges]) => edges).map(([edges, origin]) =>
    `${join(edges.split(" ").map(edge => `[${COVER_EDGE_ATTRIBUTE}~="${edge}"]`).join(""))}{transform-origin:${origin}${bang}}`).join("");
  const sheen = `${join("::before")}{${text({ content: '""', display: "block", position: "absolute", inset: "-20%",
    background: "linear-gradient(115deg, rgba(255, 255, 255, 0) 35%, rgba(255, 255, 255, 0.22) 48%, rgba(255, 255, 255, 0.06) 54%, rgba(255, 255, 255, 0) 64%)",
    transform: "translateX(-110%) skewX(-12deg)", opacity: "0", "pointer-events": "none", "z-index": "4", "box-shadow": "none", outline: "none" })}}` +
    (on.length ? `${join("::before", on)}{animation:${COVER_SHEEN_KEYFRAMES} ${k.sheenDurMs}ms ${k.sheenEase} forwards${bang}}` : "") +
    `@keyframes ${COVER_SHEEN_KEYFRAMES}{0%{transform:translateX(-110%) skewX(-12deg);opacity:0}18%{opacity:1}100%{transform:translateX(115%) skewX(-12deg);opacity:0}}`;
  const bar = `${join("::after")}{${text({ content: '""', display: "block", position: "absolute", left: "50%", right: "auto", top: "auto", bottom: `${k.barBottomPx}px`,
    width: `${k.barWidthPx}px`, height: `${k.barHeightPx}px`, margin: "0", "border-radius": `${k.barHeightPx / 2}px`, background: CORE_FOCUS.bar, "box-shadow": k.barScrim,
    transform: "translateX(-50%) scaleX(0.25)", opacity: "0", "pointer-events": "none", "z-index": "5", outline: "none", filter: "none",
    transition: "transform 180ms cubic-bezier(0.22, 1.3, 0.36, 1), opacity 130ms ease-out" })}}` +
    (on.length ? `${join("::after", on)}{${text({ transform: "translateX(-50%) scaleX(1)", opacity: "1" })}}` : "");
  return `${tiles.join(",")}{${text(at)}}` + origins + (on.length ? `${on.join(",")}{${text(lifted)}}` : "") + sheen + bar +
    `@media (prefers-reduced-motion: reduce){${tiles.join(",")},${join("::after")}{transition:none${bang}}${join("::before")}{animation:none${bang};display:none${bang}}}`;
}
// 3.4.19 (W13: Home > Favorites' second row could not be reached): how far a focused cover's box moves past its resting
// box, up and down, for a cover `heightPx` tall with its transform origin `originY` (0 top .. 1 bottom). Steam's spatial
// navigation reads the moved box: a focused cover that reaches into the next row leaves nothing "below" it (3.4.18:
// 1.15x from the top edge, 0.15 x 217 = 33 px into a 14 px gap). Positive `down` is past the bottom, positive `up` past
// the top. Pure.
export function coverFocusReach(heightPx: number, originY: number, focus: { liftPx: number; scale: number } = CORE_COVER_FOCUS): { up: number; down: number } {
  const grow = (focus.scale - 1) * heightPx;
  return { up: grow * originY + focus.liftPx, down: grow * (1 - originY) - focus.liftPx };
}
// The vertical origin shares the edge guard can set (COVER_EDGE_ORIGINS).
export const COVER_ORIGIN_Y_SHARES = [0.5, 0.88] as const;
