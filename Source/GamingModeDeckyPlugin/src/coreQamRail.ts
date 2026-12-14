import { focusedIn, takeNavFocus } from "./core3428InGame";
import { eventFocus } from "./core3502M1";
import { rowStillHolds } from "./core3504";
// Eternal Core 3.3.10: Quick Access with its rail on the right (docs/eternal/CORE-UI.md, "Quick Access: the rail on the
// right"). The stylesheet reverses the row Steam lays the rail and the content in (qam-rail-right); this keeps the
// D-pad true to the picture whichever way Steam's navigation reads a row (by child order or by position):
//
// - in the rail, left goes into the content (to where focus last was there, else its first item level with the open
//   tab) and right goes nowhere (the rail is the panel's right edge);
// - in the content, right from its right edge goes to the open tab in the rail; everything else is Steam's (a slider
//   or any control that takes left and right keeps them, and left from the content's left edge stays Steam's).
//
// Steam's controller input reaches the page as `vgp_onbuttondown` events on the focused element; one capture listener
// per Quick Access document reads them. A move is a DOM focus() on a Steam Focusable (Steam follows DOM focus, as the
// On this day cards already rely on), after preventDefault and stopPropagation so Steam does not move as well.

// 3.4.28 (agent m4/3428-ingame: BA6/BC3, QuickAccess_uid8 in core-ui-snapshot-ingame-20261209-173604.json): in a game's
// overlay the gamepad focus is Steam's .gpfocus on the rail's tab while the document's DOM focus can sit on its body, so
// the rail's Left read no focus and Steam's own Left went nowhere (the rail is the row's first child): the content was
// reached only with A. The focus is read from Steam's mark where the DOM has none, and a move whose DOM focus() did not
// hold (a Focusable with no tabindex) asks the target's own navigation node (core3428InGame.ts).
// 3.5.2 (BF1, core3502M1.ts): the element Steam dispatched the press on answers first. The document's DOM focus or its
// last .gpfocus can be stale in a menu window, and the wrap-around then took Down on an ordinary row for Down on the last
// one, swallowed it and sent the focus to the top.
function focusOf(doc: any, event: any): any {
  try { const own = eventFocus(doc, event); if (own) return own; } catch { /* The document's focus below. */ }
  try { if (typeof focusedIn === "function") return focusedIn(doc) ?? event?.target; } catch { /* As before. */ }
  return doc?.activeElement ?? event?.target;
}
function moveFocus(target: any): void {
  if (!target) return;
  try { target.focus?.(); } catch { /* Steam's node below. */ }
  try {
    const doc = target.ownerDocument;
    if (doc && doc.activeElement !== target && !target.classList?.contains?.("gpfocus") && typeof takeNavFocus === "function") takeNavFocus(target);
  } catch { /* Steam's own navigation stands. */ }
}

export const DIR_LEFT = 11;
export const DIR_RIGHT = 12;

export type RailMove = "into-content" | "into-rail" | "stay" | "steam";

// The pure decision. `inRail`: focus is on a rail tab. `rightOfFocus`: the content has a focusable item to the right of
// the focused one. `takesSides`: the focused control uses left and right itself (a slider).
export function railMove(button: unknown, where: { inRail: boolean; rightOfFocus: boolean; takesSides: boolean }): RailMove {
  if (button !== DIR_LEFT && button !== DIR_RIGHT) return "steam";
  if (where.inRail) return button === DIR_LEFT ? "into-content" : "stay";
  if (button === DIR_RIGHT && !where.rightOfFocus && !where.takesSides) return "into-rail";
  return "steam";
}

type Rect = { left: number; right: number; top: number; bottom: number; width: number; height: number };
const rectOf = (element: any): Rect | undefined => { try { return element.getBoundingClientRect(); } catch { return undefined; } };
const visible = (rect: Rect | undefined) => !!rect && rect.width > 0 && rect.height > 0;
// A Steam Focusable with no Focusable inside it: what the D-pad lands on.
function leaves(root: any): any[] {
  let all: any[] = [];
  try { all = Array.from(root.querySelectorAll(".Focusable")); } catch { all = []; }
  return all.filter(node => { try { return !node.querySelector(".Focusable"); } catch { return true; } }).slice(0, 400);
}
export function takesSides(element: any): boolean {
  try { return !!element?.closest?.('[role="slider"], [aria-valuenow], input[type="range"]') || !!element?.querySelector?.('[role="slider"], input[type="range"]'); }
  catch { return false; }
}

export type QamRailSelectors = { menu?: string; rail?: string; tab?: string; selected?: string };

export function installQamRail(doc: Document, select: () => QamRailSelectors): () => void {
  let lastContent: any;
  const handler = (event: any) => {
    try {
      const button = event?.detail?.button;
      if (button !== DIR_LEFT && button !== DIR_RIGHT) return;
      const { menu: menuSel, rail: railSel, tab: tabSel, selected } = select();
      if (!menuSel || !railSel) return;
      const focused: any = focusOf(doc, event);
      const menu = focused?.closest?.(menuSel);
      if (!menu) return;
      const rail = menu.querySelector(railSel);
      if (!rail) return;
      const inRail = rail.contains(focused);
      const content = Array.from(menu.children as ArrayLike<any>).find((child: any) => child !== rail && !child.contains(rail) && visible(rectOf(child)));
      if (!inRail) lastContent = focused;
      const here = rectOf(focused);
      const rightOfFocus = !inRail && !!here && leaves(content ?? menu).some(node => {
        if (node === focused || rail.contains(node)) return false;
        const r = rectOf(node);
        return visible(r) && r!.left >= here.right - 1 && r!.top < here.bottom && r!.bottom > here.top;
      });
      const move = railMove(button, { inRail, rightOfFocus, takesSides: !inRail && takesSides(focused) });
      if (move === "steam") return;
      event.preventDefault?.(); event.stopPropagation?.();
      if (move === "stay") return;
      if (move === "into-rail") {
        const tab = (selected ? rail.querySelector(selected) : null) ?? (tabSel ? rail.querySelector(tabSel) : null);
        moveFocus(tab);
        return;
      }
      // Into the content: where focus last was there, else the item nearest the open tab's height.
      if (lastContent?.isConnected && content?.contains(lastContent) && visible(rectOf(lastContent))) { moveFocus(lastContent); return; }
      const from = rectOf(focused);
      const targets = leaves(content ?? menu).filter(node => !rail.contains(node) && visible(rectOf(node)));
      const best = targets.sort((a, b) => Math.abs((rectOf(a)!.top + rectOf(a)!.bottom) / 2 - ((from?.top ?? 0) + (from?.bottom ?? 0)) / 2)
        - Math.abs((rectOf(b)!.top + rectOf(b)!.bottom) / 2 - ((from?.top ?? 0) + (from?.bottom ?? 0)) / 2))[0];
      moveFocus(best);
    } catch { /* Steam's own navigation stands. */ }
  };
  try { doc.addEventListener("vgp_onbuttondown", handler, true); } catch { return () => {}; }
  return () => { try { doc.removeEventListener("vgp_onbuttondown", handler, true); } catch { /* Gone with its window. */ } };
}

// 3.3.11: how much of the Quick Access window is on screen. Steam's Quick Access is a window of its own, wider than the
// part of it the user sees (855 px, about 350 px on screen on the TV), so a rail at the window's right edge is off
// screen. Two ways to tell, in order:
// - `placeholder`: the main window's Quick Access placeholder (left edge, in the main window's px) and that window's
//   width: the panel shows from its left edge to the window's right edge;
// - `window`: the Quick Access window's own screenX, width and the screen's width.
// Returns the visible width in px, at most `full` (the Quick Access window's width), or undefined when neither is sane.
export const QAM_MIN_VISIBLE = 160;
export function measureQamVisible(input: { placeholderLeft?: number; hostWidth?: number; screenX?: number; screenWidth?: number; full: number }): number | undefined {
  const full = Number(input.full) || 0;
  if (full < QAM_MIN_VISIBLE) return undefined;
  const sane = (value: number) => Number.isFinite(value) && value >= QAM_MIN_VISIBLE ? Math.round(Math.min(value, full)) : undefined;
  const { placeholderLeft, hostWidth, screenX, screenWidth } = input;
  let fromPlaceholder: number | undefined, fromScreen: number | undefined;
  if (Number.isFinite(placeholderLeft) && Number.isFinite(hostWidth) && (hostWidth as number) > (placeholderLeft as number) && (placeholderLeft as number) >= 0) {
    fromPlaceholder = sane((hostWidth as number) - (placeholderLeft as number));
  }
  if (Number.isFinite(screenX) && Number.isFinite(screenWidth) && (screenWidth as number) > 1 && (screenX as number) >= 0 && (screenX as number) < (screenWidth as number)) {
    fromScreen = sane((screenWidth as number) - (screenX as number));
  }
  // 3.3.15 (K2, TV: the first letters of Quick Access > Core cut off): the placeholder can be wider than the window Steam
  // actually shows (widened by CORE_QAM_EXTRA_PX on the left while the window stayed put), so the panel took more width
  // than was on screen and its left edge ran off. When both readings exist the narrower one is what is visible.
  if (fromPlaceholder && fromScreen) return Math.min(fromPlaceholder, fromScreen);
  return fromPlaceholder ?? fromScreen;
}

// 3.3.15 (K2, TV screenshots: the first letters of Quick Access > Core cut off, the content 806 px wide in a window of
// which 348 px are on screen): when neither reading gives a width narrower than the window, the panel is Steam's own,
// 300 px of content and the 48 px rail, never the whole window.
export const QAM_DEFAULT_VISIBLE = 348;
export function qamVisibleOrDefault(measured: number | undefined, full: number): number | undefined {
  if (measured && measured < full) return measured;
  return full > QAM_DEFAULT_VISIBLE + QAM_MIN_VISIBLE ? QAM_DEFAULT_VISIBLE : undefined;
}

// 3.3.13 (TV: since the rail moved right, Quick Access felt cut off): Quick Access is CORE_QAM_EXTRA_PX wider. Its
// window is placed by Steam from the main window's placeholder (the same way the full-height switch moves it), so the
// placeholder is widened towards the left: wider first, and when that grew it to the right (it is left-anchored), moved
// left by the same amount. When the placeholder does not end up exactly that much wider on the left, every change is
// undone and Steam's width stays. Writes go through `edits` (InlineEdits), so Core UI off restores Steam's values.
export const CORE_QAM_EXTRA_PX = 32;
type Box = { left: number; right: number; width: number };
type Edits = { set(element: any, property: string, value: string): void; has(element: any): boolean; restore(element: any): void };
export function widenQamPlaceholder(holder: any, edits: Edits, extra = CORE_QAM_EXTRA_PX): "widened" | "kept" | "refused" {
  const box = (): Box | undefined => { try { const r = holder.getBoundingClientRect(); return r && r.width > 0 ? { left: r.left, right: r.right, width: r.width } : undefined; } catch { return undefined; } };
  if (!holder || extra <= 0) return "refused";
  if (edits.has(holder)) return "kept";
  const before = box();
  if (!before) return "refused";
  const goal = before.left - extra;
  edits.set(holder, "width", `${Math.round(before.width + extra)}px`);
  edits.set(holder, "max-width", "none");
  let after = box();
  if (after && Math.abs(after.left - goal) > 2 && Math.abs(after.left - before.left) <= 2) {
    edits.set(holder, "margin-left", `${-extra}px`);
    after = box();
  }
  if (!after || Math.abs(after.left - goal) > 2 || Math.abs(after.right - before.right) > 2) { edits.restore(holder); return "refused"; }
  return "widened";
}

// 3.3.13 (item 26): wrap-around up and down on Quick Access's rail and in the Steam menu (Big Picture's and a game's
// collapsed one): down on the last item goes to the first, up on the first to the last. Everywhere else Steam's own
// navigation stands. A move is a DOM focus() on Steam's own Focusable after preventDefault / stopPropagation, the same
// as the rail's left and right above (Steam follows DOM focus), so nothing is remounted and focus never leaves the list.
export const DIR_UP = 9;
export const DIR_DOWN = 10;
export function wrapIndex(index: number, count: number, button: unknown): number | undefined {
  if (count < 2 || index < 0 || index >= count) return undefined;
  if (button === DIR_DOWN && index === count - 1) return 0;
  if (button === DIR_UP && index === 0) return count - 1;
  return undefined;
}
export type WrapList = { list?: string; item?: string };
// 3.5.3 (Vonn, 13 Dec 18:32: "Down not moving" in the in-game Steam menu). 3.5.2 read the pressed row from the element
// Steam dispatched the press on (eventFocus) and, when that read said "the last row", swallowed Down
// (preventDefault/stopPropagation) and focused the first row. In a menu window that element can be the document's stale
// DOM focus (the last row, Exit or Power) while Steam's focus is elsewhere: every Down was then swallowed and "moved" to
// the first row, so the highlight never moved. The wrap no longer takes the press from Steam at all: Steam handles every
// Up and Down; WRAP_CHECK_MS later, only if Steam moved nothing (no focusin, no .gpfocus change in the window) and the
// row that held the focus is the list's last (Down) or first (Up), the focus goes to the other end. A stale read can
// then at worst do nothing: Steam's own move always produces a focus change, which cancels the wrap.
export const WRAP_CHECK_MS = 90;
// Whether class mutation records put Steam's focus mark on or off an element.
export function gpfocusMoved(records: any[]): boolean {
  for (const record of records ?? []) {
    try { if (/(^|\s)gpfocus(\s|$)/.test(String(record?.oldValue ?? "")) !== !!record?.target?.classList?.contains?.("gpfocus")) return true; } catch { /* Next. */ }
  }
  return false;
}
export type WrapDeps = { defer?: (run: () => void, ms: number) => void };
export function installWrapNav(doc: Document, lists: () => WrapList[], deps: WrapDeps = {}): () => void {
  let moves = 0;
  const onFocus = () => { moves++; };
  const defer = deps.defer ?? ((run: () => void, ms: number) => { try { ((doc as any).defaultView ?? window).setTimeout(run, ms); } catch { /* No wrap. */ } });
  // The list, its shown items and the index of the row that holds the focus (Steam's .gpfocus mark in the list first, then
  // the pressed element, then the document's focus), or undefined when the focus is in none of the lists.
  const where = (event: any): { items: any[]; index: number; container: any } | undefined => {
    const candidates: any[] = [];
    for (const { list, item } of lists()) {
      if (!list || !item) continue;
      let containers: any[] = [];
      try { containers = Array.from(doc.querySelectorAll(list)) as any[]; } catch { containers = []; }
      for (const container of containers) {
        const items = (Array.from(container.querySelectorAll(item)) as any[]).filter(node => visible(rectOf(node)));
        if (items.length < 2) continue;
        let marked: any[] = [];
        try { marked = (Array.from(container.getElementsByClassName("gpfocus")) as any[]).filter(node => visible(rectOf(node))); } catch { marked = []; }
        candidates.length = 0;
        candidates.push(...marked.reverse());
        try { candidates.push(eventFocus(doc, event)); } catch { /* The next reading. */ }
        try { candidates.push(focusOf(doc, event)); } catch { /* The next reading. */ }
        for (const focused of candidates) {
          if (!focused) continue;
          const index = items.findIndex(node => node === focused || node.contains?.(focused));
          if (index >= 0) return { items, index, container };
        }
      }
    }
    return undefined;
  };
  const handler = (event: any) => {
    try {
      const button = event?.detail?.button;
      if (button !== DIR_UP && button !== DIR_DOWN) return;
      if (event?.defaultPrevented) return;
      const seen = where(event);
      if (!seen || wrapIndex(seen.index, seen.items.length, button) === undefined) return;
      const before = moves, row = seen.items[seen.index];
      // Steam's .gpfocus moving inside the list during the wait counts as a move too (a window without the DOM focus gets
      // no focusin). Watched only for this one press, on this one list.
      let observer: any;
      try {
        const Observer = (doc as any).defaultView?.MutationObserver;
        if (typeof Observer === "function") {
          observer = new Observer((records: any[]) => { if (gpfocusMoved(records)) moves++; });
          observer.observe(seen.container, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
        }
      } catch { observer = undefined; }
      defer(() => {
        try { if (gpfocusMoved(observer?.takeRecords?.() ?? [])) moves++; observer?.disconnect?.(); } catch { /* Gone. */ }
        try {
          if (moves !== before || row?.isConnected === false) return;
          const now = where(undefined);
          if (!now || now.items[now.index] !== row) return;
          // 3.5.4 (core3504.ts rowStillHolds): only where Steam's focus is: the row still carries Steam's mark, or the
          // document holds the OS focus with its DOM focus in the row. A stale DOM focus in a window behind the overlay
          // (Big Picture's menu) never takes Steam's focus into that window.
          if (!rowStillHolds(row, doc)) return;
          const next = wrapIndex(now.index, now.items.length, button);
          if (next !== undefined) moveFocus(now.items[next]);
        } catch { /* Steam's own navigation stands. */ }
      }, WRAP_CHECK_MS);
    } catch { /* Steam's own navigation stands. */ }
  };
  try {
    doc.addEventListener("vgp_onbuttondown", handler, true);
    doc.addEventListener("focusin", onFocus, true);
  } catch { return () => {}; }
  return () => {
    try { doc.removeEventListener("vgp_onbuttondown", handler, true); } catch { /* Gone with its window. */ }
    try { doc.removeEventListener("focusin", onFocus, true); } catch { /* Gone. */ }
  };
}
