// Eternal Core 3.4.24 (QUEUE-3.4.15 AD12, joint list 7; tour 3.4.23 51-settings-core-notifications-6 and
// 52-settings-core-updates-2: "12 unreachable"). On Steam Settings > Notifications the controller stopped at "There's a
// major sale" with four more rows below it (A discussion I subscribed to has a reply, I receive a new item in my
// inventory, a gift, a trade offer); on System the walk stopped in Core's Steam updates part, above Steam's own System
// rows (Developer mode, Hostname, OS Name, Steam Version, the build dates, Third-Party Licenses). In both, Down on the
// last row Steam's navigation reached did nothing at all, though rows were below it.
//
// A fallback, never a replacement: Steam moves first. When Up or Down on a row inside Settings' content pane (Steam's
// unhashed .DialogContent, inside the settings dialog) leaves the focus where it was, the next row below (or above) in
// the pane is focused (a DOM focus() on Steam's own Focusable, which Steam follows, as coreQamRail.ts does) and scrolled
// into view. A row is a Focusable with no Focusable inside it, shown, and starting below the focused row's bottom (above
// its top for Up), so a button beside the focus in the same row is never taken for the next row. With nothing below
// and the pane not at its end (rows of plain text under the last control), the pane scrolls down by most of its height,
// so what is under the last control is still shown.
export const NAV_DIR_UP = 9;
export const NAV_DIR_DOWN = 10;
// How long Steam is given to move the focus itself before the fallback acts.
export const SETTINGS_NAV_WAIT_MS = 90;
// What one press scrolls when there is no row left but text below it: this share of the pane's height.
export const SETTINGS_NAV_PAGE_SHARE = 0.7;

export type NavBox = { top: number; bottom: number; left: number; right: number; width: number; height: number };

// Pure: the index of the row to take from `rows` (in document order) when `button` did not move the focus off `from`,
// or -1. Down: the first row starting at or below the focus's bottom (2 px slack); Up: the last one ending at or above
// its top. Hidden rows (no size) are never taken.
export function nextRowIndex(from: NavBox, rows: NavBox[], button: unknown): number {
  const shown = (box: NavBox) => box.width > 0 && box.height > 0;
  if (button === NAV_DIR_DOWN) {
    let best = -1;
    rows.forEach((box, index) => {
      if (!shown(box) || box.top < from.bottom - 2) return;
      if (best < 0 || box.top < rows[best].top - 0.5) best = index;
    });
    return best;
  }
  if (button === NAV_DIR_UP) {
    let best = -1;
    rows.forEach((box, index) => {
      if (!shown(box) || box.bottom > from.top + 2) return;
      if (best < 0 || box.bottom > rows[best].bottom + 0.5) best = index;
    });
    return best;
  }
  return -1;
}

// Pure: how far to scroll the pane when no row is left in that direction (0: nothing to show there).
export function pageStep(button: unknown, pane: { scrollTop: number; scrollHeight: number; clientHeight: number }): number {
  const room = button === NAV_DIR_DOWN ? pane.scrollHeight - pane.clientHeight - pane.scrollTop : button === NAV_DIR_UP ? -pane.scrollTop : 0;
  if (Math.abs(room) < 2) return 0;
  const step = Math.max(40, Math.round(pane.clientHeight * SETTINGS_NAV_PAGE_SHARE));
  return room > 0 ? Math.min(room, step) : Math.max(room, -step);
}

const boxOf = (element: any): NavBox | undefined => { try { return element.getBoundingClientRect(); } catch { return undefined; } };
function rowsIn(pane: any): any[] {
  let all: any[] = [];
  try { all = Array.from(pane.querySelectorAll(".Focusable")); } catch { all = []; }
  return all.filter(node => { try { return !node.querySelector(".Focusable") && !node.closest("[aria-hidden=\"true\"]"); } catch { return false; } }).slice(0, 600);
}
function scrollerOf(element: any): any {
  for (let node = element; node; node = node.parentElement) {
    try {
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 2) return node;
    } catch { return undefined; }
  }
  return undefined;
}

// ---- 3.4.25 (AF5, tour 3.4.24 51-settings-core-notifications-6: the same 12 rows still unreachable) ----
// The 3.4.24 fallback read the focus from document.activeElement and focused the next row's Panel.Focusable. On
// Notifications the last reachable row ("There's a major sale", div.eKmEXJCm_lgme24Fp_HWt...Panel.Focusable) holds its
// focus in its dropdown (div._3AocqvUfA7f6sPEQVWiDCC..., data-has-value, no Focusable class, the snapshot's focused node),
// and the rows below are the same shape: the Panel.Focusable has no tabindex, so focus() on it was a no-op. The pane was
// at 2960 of 5097, with 2137 px of rows below. Now: the focus is whichever of the active element, the press's target and
// the last .gpfocus sits inside a settings pane; the next row's focus target is the row itself when it can take the DOM
// focus, else its first part that can (a dropdown, a button, a toggle).
const FOCUSABLE_PART = 'button, select, input, textarea, [tabindex]:not([tabindex="-1"])';
export function canTakeFocus(element: any): boolean {
  try {
    if (!element || element.disabled) return false;
    const tag = String(element.tagName ?? "").toLowerCase();
    if (tag === "button" || tag === "select" || tag === "input" || tag === "textarea") return true;
    const attr = element.getAttribute?.("tabindex");
    return attr !== null && attr !== undefined && attr !== "-1";
  } catch { return false; }
}
export function focusTarget(row: any): any {
  if (canTakeFocus(row)) return row;
  try { return row.querySelector?.(FOCUSABLE_PART) ?? row; } catch { return row; }
}
function settingsFocus(doc: any, target: any): any {
  const inPane = (node: any) => { try { return !!node?.closest?.(".DialogContent"); } catch { return false; } };
  const active = doc?.activeElement;
  if (active && active !== doc.body && inPane(active)) return active;
  if (inPane(target) && target?.classList?.contains?.("gpfocus")) return target;
  try {
    const marked = Array.from(doc.querySelectorAll(".DialogContent .gpfocus")) as any[];
    if (marked.length) return marked[marked.length - 1];
  } catch { /* As below. */ }
  return active ?? target;
}

// `dialog`: Steam Settings' dialog selector (coreUiStyles.ts dom.settingsPage), read on each press.
export function installSettingsNav(doc: Document, dialog: () => string | undefined): () => void {
  const view: any = (doc as any).defaultView;
  const handler = (event: any) => {
    try {
      const button = event?.detail?.button;
      if (button !== NAV_DIR_UP && button !== NAV_DIR_DOWN) return;
      const scope = dialog();
      // 3.4.25 (AF5): the focus Steam moved (a row's dropdown holds the DOM focus, tour 3.4.24 51-...-6), else the press's
      // own target, else the last gpfocus inside a settings pane.
      const focused: any = settingsFocus(doc, event.target);
      const pane = focused?.closest?.(".DialogContent");
      if (!scope || !pane || !pane.closest?.(scope)) return;
      // Sliders, dropdown lists and text fields keep their own keys.
      if (focused.closest?.('[role="slider"], input, textarea, select, [role="listbox"]')) return;
      view?.setTimeout?.(() => {
        try {
          const now: any = settingsFocus(doc, event.target);
          if (now !== focused || !focused.isConnected || !pane.isConnected) return;
          const from = boxOf(focused);
          if (!from) return;
          const rows = rowsIn(pane).filter(node => node !== focused && !focused.contains(node) && !node.contains(focused));
          const index = nextRowIndex(from, rows.map(node => boxOf(node) ?? { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 }), button);
          if (index >= 0) {
            // 3.4.25 (AF5): a row Steam draws as a Panel.Focusable around a dropdown has no tabindex, so focus() on it did
            // nothing and the walk stopped at "There's a major sale"; the row's own focusable part takes the focus.
            const target = focusTarget(rows[index]);
            target.focus?.();
            try { target.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } catch { /* Steam scrolls. */ }
            return;
          }
          const scroller = scrollerOf(pane);
          if (!scroller) return;
          const step = pageStep(button, { scrollTop: Number(scroller.scrollTop) || 0, scrollHeight: Number(scroller.scrollHeight) || 0, clientHeight: Number(scroller.clientHeight) || 0 });
          if (step) scroller.scrollTop = (Number(scroller.scrollTop) || 0) + step;
        } catch { /* Steam's own navigation stands. */ }
      }, SETTINGS_NAV_WAIT_MS);
    } catch { /* Steam's own navigation stands. */ }
  };
  try { doc.addEventListener("vgp_onbuttondown", handler, true); } catch { return () => {}; }
  return () => { try { doc.removeEventListener("vgp_onbuttondown", handler, true); } catch { /* Gone with its window. */ } };
}
