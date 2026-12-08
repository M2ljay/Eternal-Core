// Eternal Core 3.4.21 (QUEUE-3.4.15 Y17, tour 47: Steam Settings > Notifications, "Flash window when I receive a chat
// message", Always | Only when minimized | Never, still filled with Steam's blue). No class map Core reads names
// Steam's segmented control, so the chosen segment is found by what it is: inside Steam Settings' page column
// (.DialogContent_InnerWidth, a fixed class the tour's snapshot shows), an element filled with Steam's blue (its colour
// or a gradient of it) that carries a short label and sits among 2 to 6 sibling segments. It is marked
// data-core-steam-segment="on" (coreUiStyles.ts settings-segments-3421 draws it as Core's own chosen segment). An element
// is read again only when its classes change (focus classes aside), which is when Steam moves the choice; a marked one
// is unmarked before it is read, so Core's own paint never decides it.
import { paletteClassKey } from "./coreUiDom";
// 3.4.24 (AD10): Steam's blue accents that are not a segment (Game Recording's chosen-mode dot) are marked and learned.
import { learnSettingsBlue } from "./coreLearnedClasses";
export const STEAM_BLUE_ATTRIBUTE = "data-core-steam-blue";

export const STEAM_SEGMENT_ATTRIBUTE = "data-core-steam-segment";
export const STEAM_SEGMENT_SEEN = "data-core-steam-segment-seen";
export const SETTINGS_PAGE_COLUMN = ".DialogContent_InnerWidth";

type Rgba = { r: number; g: number; b: number; a: number };
function colours(value: unknown): Rgba[] {
  const out: Rgba[] = [];
  for (const match of String(value ?? "").matchAll(/rgba?\(([^)]*)\)/gi)) {
    const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    if (parts.length >= 3 && parts.slice(0, 3).every(Number.isFinite)) out.push({ r: parts[0], g: parts[1], b: parts[2], a: Number.isFinite(parts[3]) ? parts[3] : 1 });
    if (out.length >= 8) break;
  }
  return out;
}
// Steam's blue (its accent fill and its gradient partners), the same test the palette reader uses.
export const isSteamBlue = (c: Rgba) => c.a > 0.4 && c.b >= 200 && c.r <= 120 && c.g >= 120 && c.b - c.r >= 100;
export function blueFill(style: { backgroundColor?: unknown; backgroundImage?: unknown } | undefined): boolean {
  if (!style) return false;
  return colours(style.backgroundColor).some(isSteamBlue) || (/gradient/i.test(String(style.backgroundImage ?? "")) && colours(style.backgroundImage).some(isSteamBlue));
}
// Pure: whether an element read as below is the chosen segment of a segmented control.
export function isChosenSegment(seen: { blue: boolean; label: string; siblings: number; labelledSiblings: number; height: number }): boolean {
  const label = seen.label.trim();
  return seen.blue && label.length > 0 && label.length <= 40 && seen.siblings >= 2 && seen.siblings <= 6 && seen.labelledSiblings >= seen.siblings - 1 && seen.height >= 20 && seen.height <= 72;
}

// 3.4.24 (AD10): a blue accent is small (a dot, a pip, a badge, a slider's fill): at most 240 x 72 px.
export const isBlueAccent = (box: { width: number; height: number }) => box.width > 0 && box.height > 0 && box.width <= 240 && box.height <= 72;
export function markSteamSegments(doc: any, limit = 120): number {
  let column: any;
  try { column = doc?.querySelector?.(SETTINGS_PAGE_COLUMN); } catch { column = undefined; }
  const view = doc?.defaultView;
  if (!column || !view) return 0;
  let looked = 0, marked = 0;
  const queue: any[] = Array.from(column.children ?? []);
  for (let index = 0; index < queue.length && index < 4000 && looked < limit; index++) {
    const element = queue[index];
    const tag = String(element?.tagName ?? "").toUpperCase();
    if (tag === "IMG" || tag === "SVG" || tag === "CANVAS" || tag === "VIDEO" || tag === "STYLE") continue;
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
    let key = "";
    try { key = paletteClassKey(String(element.className?.baseVal ?? element.className ?? "")); } catch { key = ""; }
    if (element.getAttribute?.(STEAM_SEGMENT_SEEN) === key) continue;
    looked++;
    try {
      element.setAttribute(STEAM_SEGMENT_SEEN, key);
      const was = element.getAttribute(STEAM_SEGMENT_ATTRIBUTE);
      if (was) element.removeAttribute(STEAM_SEGMENT_ATTRIBUTE);
      if (element.getAttribute(STEAM_BLUE_ATTRIBUTE) !== null) element.removeAttribute(STEAM_BLUE_ATTRIBUTE);
      const parent = element.parentElement;
      const siblings = parent ? Array.from(parent.children ?? []) as any[] : [];
      const labelled = siblings.filter(sibling => String(sibling.textContent ?? "").trim().length > 0).length;
      const rect = element.getBoundingClientRect?.();
      const blue = blueFill(view.getComputedStyle(element));
      const chosen = isChosenSegment({ blue, label: String(element.textContent ?? ""), siblings: siblings.length, labelledSiblings: labelled,
        height: Number(rect?.height) || 0 });
      if (chosen) { element.setAttribute(STEAM_SEGMENT_ATTRIBUTE, "on"); marked++; }
      // 3.4.24 (AD10): any other small element Steam fills with its blue (an accent, never a page-wide panel) is Core's
      // crimson now, and, unless the focus is on it or its row, its classes are learned for the stylesheet (frame 0).
      else if (blue && isBlueAccent({ width: Number(rect?.width) || 0, height: Number(rect?.height) || 0 })) {
        element.setAttribute(STEAM_BLUE_ATTRIBUTE, "1"); marked++;
        if (!element.closest?.(".gpfocus,:focus")) learnSettingsBlue(element);
      }
    } catch { /* Left as Steam drew it. */ }
  }
  return marked;
}
