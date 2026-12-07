// Eternal Core: the Core palette, in one place. Every colour the plugin's own surfaces use comes
// from here (Quick Access sections, the Dashboard, the Plugin Store, On this day,
// Lossless profiles, device settings). Approved 2026-11-26:
// - black background, gunmetal surfaces, steel secondary text, white primary text;
// - crimson is the one accent: selected/focused/active, and also problems and errors;
// - muted status colours: green = OK, amber = pending/warning/update, crimson = error,
//   steel = neutral/unknown;
// - no gold, no glow/haze/gradient backgrounds, no third-party brand colours as accents.
// One import: coreFocus.ts (pure, import-free), the focus and hover standard every Core page takes its focus from.

import { CORE_FOCUS, focusCssText, focusLineLayers, focusMarkRule, focusRule, focusRingValue, type CoreFocusKind, type CoreFocusOptions } from "./coreFocus";

// 3.4.10: the one focus and hover standard (coreFocus.ts; CORE-UI.md, "One focus standard (3.4.10)"). Core's pages write
// a focused or hovered element's look only through these: `coreFocus("row")` for list-like items (grey fill, crimson
// bar on the left), `coreFocus("under")` where a left bar cannot work (grey fill, crimson line underneath),
// `coreFocus("tile")` for art: 3.4.15 (item 3) no ring; with it, `coreFocusMark(selectors)` draws the short crimson line
// inside the art's bottom edge (the tile's ::after; the tile must be positioned).
export { CORE_FOCUS, focusRule as coreFocusRule, focusRingValue };
export { CORE_PRIMARY, primaryCss as corePrimaryCss } from "./coreFocus";
// 3.4.15: the short line alone (no fill), for the open tab or the chosen segment: the same line the focus draws, in the
// same place, so open and focused never show two lines.
export function coreFocusLine(important = true): string {
  const bang = important ? " !important" : "";
  return Object.entries(focusLineLayers()).map(([key, value]) => `${key}:${value}${bang}`).join(";");
}
export function coreFocusMark(selectors: string | string[], options: { bar?: string; important?: boolean } = { important: true }): string {
  return focusMarkRule(selectors, options);
}
export type { CoreFocusKind, CoreFocusOptions };
export function coreFocus(kind: CoreFocusKind, options: CoreFocusOptions & { important?: boolean } = {}): string {
  return focusCssText(kind, options);
}

export const CORE = {
  black: "#000000",
  gunmetal: "#1A1D21",
  // The lighter step for nested surfaces, focused rows and borders.
  gunmetalRaised: "#2A2F36",
  // Mark IV form (design guide): platinum replaces the old steel #C9D1D9 for secondary text, marks and outlines;
  // the key keeps its name so every surface follows.
  steel: "#D6DCE4",
  platinum: "#D6DCE4",
  night: "#0B0710",
  hint: "#9AA4AE",
  white: "#FFFFFF",
  text: "#E6EAEE",
  // Mark IV form: Core crimson #E0314A (was #D7263D): focus, action and the reactor only.
  crimson: "#E0314A",
  // Crimson as text on black/gunmetal: #E0314A is only 3.8:1 on gunmetal, this tint is 5:1.
  // Fills, bars, dots, rings and underlines use crimson itself.
  crimsonText: "#EA5A68",
  // Crimson pressed/hovered under white text (white keeps 6:1).
  crimsonDeep: "#B01F32",
  ok: "#6FA37F",
  warning: "#C98B4A",
  // Text on a green or amber fill (white there is about 2.9:1).
  onStatus: "#000000",
} as const;

export type CoreStatus = "ok" | "warning" | "error" | "neutral";

// Status as a colour for text or a dot on black/gunmetal (all 4.5:1 or better there).
export const CORE_STATUS: Record<CoreStatus, string> = {
  ok: CORE.ok,
  warning: CORE.warning,
  error: CORE.crimsonText,
  neutral: CORE.steel,
};

// "#RRGGBB" plus an opacity, as rgba() for CSS.
// 3.4.19 (W20): an empty slot's fill (Home > Apps' Add app), a shade between black and gunmetal.
export const CORE_SLOT_FILL = "#181D24";
export function coreAlpha(hex: string, opacity: number): string {
  const value = Number.parseInt(hex.slice(1, 7), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${opacity})`;
}

// 3.4.6 (queue 14b, the "middle ground" corners Vonn approved on Dec 4): the radius tokens for Core's own pages (the
// Dashboard, Quick Access > Core, Home and the Library's Core parts, toasts, the launch screen). Big panels and cards
// 8 px; buttons, rows and tabs 9 px; covers and tiles 10 px; toasts 12 px; checkboxes 4 px; toggles stay pills.
// coreUiStyles.ts carries the same numbers for Steam's surfaces (tests/core346ui.test.mjs keeps them equal).
export const CORE_RADII = { panel: 8, control: 9, tile: 10, toast: 12, small: 4 } as const;
// Core's crimson edge: a 3 px bar with rounded ends, 6 px inside the left edge, 8 px clear of the top and bottom.
export const CORE_EDGE_BAR = { widthPx: 3, insetPx: 6, endPx: 8 } as const;
// A focus ring follows the element's corner, 2 px off it, 3 px wide.
export const CORE_FOCUS_RING = { offsetPx: 2, widthPx: 3 } as const;

// The edge bar as CSS declarations (background layers: two round caps and the bar), for a rule's body. `important`
// adds !important to each (for rules that must beat Steam's own).
export function coreEdgeBarCss(color: string = CORE.crimson, important = false, bar: { widthPx: number; insetPx: number; endPx: number } = CORE_EDGE_BAR): string {
  const r = bar.widthPx / 2, x = bar.insetPx + r, y = bar.endPx + r;
  const cap = (at: string) => `radial-gradient(circle at ${x}px ${at}, ${color} ${r}px, transparent ${r + 0.1}px)`;
  const bang = important ? " !important" : "";
  return [
    `background-image:${cap(`${y}px`)}, ${cap(`calc(100% - ${y}px)`)}, linear-gradient(${color}, ${color})${bang}`,
    `background-size:100% 100%, 100% 100%, ${bar.widthPx}px calc(100% - ${2 * y}px)${bang}`,
    `background-position:0 0, 0 0, ${bar.insetPx}px 50%${bang}`,
    `background-repeat:no-repeat${bang}`,
    `box-shadow:none${bang}`,
  ].join(";");
}
// The focus ring as a box-shadow value (the black gap, then the crimson ring), following the element's border-radius.
export function coreFocusRing(color: string = CORE.crimson, ring: { offsetPx: number; widthPx: number } = CORE_FOCUS_RING): string {
  return `0 0 0 ${ring.offsetPx}px ${CORE.black}, 0 0 0 ${ring.offsetPx + ring.widthPx}px ${color}`;
}

// ---- 3.4.20 (X21, X22, X23; Gemini's Quick Access specs) ----
// steel: secondary text and resting icons on the starfield; kicker: small uppercase headings; ink: the bright text of an
// on tile, a toast title or a Jarvis reply; slate: the faint resting fill of Quick Access's tiles and icon buttons (used
// with coreAlpha); jarvis: Jarvis's accent (Jarvis only; focus stays crimson); cap*: the controller keycap's approved
// gradient; toast: the frosted obsidian of the toast card.
export const CORE_QAM = {
  steel: "#9AA3AE", kicker: "#6E7782", ink: "#F5F7FA", slate: "#23282E", jarvis: "#39D0FF",
  capTop: "#323942", capBottom: "#1E2329", toast: "#0C0E12",
} as const;
