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

// 3.4.18 (V16, V17, V18, Vonn: the focused game grows a little everywhere, as on Home's shelf, and its line is drawn on top
// of the art): one cover-focus rule for every cover grid (the Library, Home's Favorites / Achievements / Apps, the
// Consoles page's Recents). The focused cover grows by COVER_FOCUS_SCALE (Home's shelf grows its tiles by the same amount
// through their height, coreHomePages.ts HOME_ROW; a test keeps the two equal) from its top edge, so it grows down and
// to the sides and never above its own top: never over a tab row, never cut by a scroller's top edge. Its line is the
// tile mark (focusMarkDeclarations), above every layer of the art.
export const COVER_FOCUS_SCALE = 1.15;
export const COVER_FOCUS_MS = 150;
export function coverFocusDeclarations(): { rest: Record<string, string>; focused: Record<string, string> } {
  return {
    rest: { "transform-origin": "50% 0%", transition: `scale ${COVER_FOCUS_MS}ms ease-out` },
    focused: { scale: String(COVER_FOCUS_SCALE), "transform-origin": "50% 0%", translate: "none", transform: "none", "z-index": "2" },
  };
}
// The room a scroller of covers keeps under and beside them so a grown cover is never cut: the growth below a cover of
// `heightCss` and beside one of `widthCss` (CSS lengths).
export const coverGrowthBelow = (heightCss: string) => `calc(${heightCss} * ${(COVER_FOCUS_SCALE - 1).toFixed(3)})`;
export const coverGrowthBeside = (widthCss: string) => `calc(${widthCss} * ${((COVER_FOCUS_SCALE - 1) / 2).toFixed(3)})`;
export function coverFocusCss(rest: string | string[], focused: string | string[], important = true): string {
  const bang = important ? " !important" : "";
  const text = (declarations: Record<string, string>) => Object.entries(declarations).map(([key, value]) => `${key}:${value}${bang}`).join(";");
  const list = (value: string | string[]) => (Array.isArray(value) ? value : [value]).filter(Boolean);
  const { rest: at, focused: on } = coverFocusDeclarations();
  return `${list(rest).join(",")}{${text(at)}}${list(focused).join(",")}{${text(on)}}` + focusMarkRule(list(focused), { important }) +
    `@media (prefers-reduced-motion: reduce){${list(rest).join(",")}{transition:none${bang}}}`;
}
