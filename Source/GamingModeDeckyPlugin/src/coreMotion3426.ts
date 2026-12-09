// Eternal Core 3.4.26 (agent m4/3426-motion; queue AN1, AN6, AN8, AM5, AQ1): load-in settle rules for Core's motion sheet
// (appended to coreMotion3425.ts MOTION_CSS, so they are in every document Core UI styles from its first pass), and
// the Steam menu's opening focus.
//
// One rule over all of it, as in 3.4.25: nothing plays on a page load; transform/opacity only; no has-selector (the attribute
// gates below are written by Core in React's commit or from Steam's MenuStore, before the frame they change).
// Tests: tests/core3426-motion.test.mjs.

// ---- AN6: the Power menu settles at once ----
// Vonn's video 9039: the Power menu jittered as it loaded in. Steam's context menu opens with its own animation, which
// transforms the layers between the overlay and the menu; Core's full-screen starfield behind the menu is a fixed layer
// inside them, so it moved with that animation and was dragged back to the screen's corner frame by frame
// (powerMenuPatch.ts followPowerBackdrop, a layout read and write per frame, one frame late): the stars shook while the
// menu opened. While Core's power list is mounted, <html> carries data-core-power-open (powerMenuPatch.ts markPowerOpen,
// set in React's commit, before the first paint), and the overlay and the menu's own layers neither animate, transition
// nor transform: the menu, its rows and the stars are drawn settled from their first frame. The rows inside Core's list
// keep their focus transitions. Proven against tour 3.4.25 81-power-menu.json (the context-menu surface's ancestors:
// div.BasicUIContextMenu, div.ModalOverlayContent.active, div.FullModalOverlay).
export const POWER_OPEN_ATTRIBUTE = "data-core-power-open";
const POWER = `html[${POWER_OPEN_ATTRIBUTE}]`;
const NOT_LIST = ":not(.core-power-list):not(.core-power-list *)";
export const POWER_SETTLE_CSS = [
  `${POWER} :is(.FullModalOverlay,.ModalOverlayContent,.ModalOverlayBackground,.BasicUIContextMenu),${POWER} .FullModalOverlay ${NOT_LIST},`
    + `${POWER} .FullModalOverlay ${NOT_LIST}::before,${POWER} .FullModalOverlay ${NOT_LIST}::after{animation:none!important;transition:none!important}`,
  `${POWER} .BasicUIContextMenu,${POWER} .BasicUIContextMenu ${NOT_LIST}{transform:none!important;translate:none!important;scale:none!important}`,
].join("\n");

// ---- AM5: Quick Access > Notifications holds still ----
// Tour 3.4.25 step 82 timed out on 9 animations still running (_2PdZZCNo176UV7FcPPdqTt on div._1VRx9qVxigUC4qeM0NWNMR,
// div._3u0Sb5gUTscs0TQlKpA7WZ, ...). The tour's settle ignores endless animations, so these were finite ones started
// again and again: Steam re-creates the list's rows and their entrance animation, meant for the pop-up toast, runs on each.
// AD11 (3.4.24) stopped them only on Core's marked entries ([data-core-notif]); the running ones sit on the list's other
// rows and wrappers (Steam's summaries, its group boxes), which carry no mark. coreQamNotifications.ts now marks the list
// that holds the entries (data-core-notif-list) and nothing inside it animates; focus moves are transitions and stay.
export const NOTIF_LIST_ATTRIBUTE = "data-core-notif-list";
export const NOTIF_STILL_CSS = `[${NOTIF_LIST_ATTRIBUTE}],[${NOTIF_LIST_ATTRIBUTE}] *,[${NOTIF_LIST_ATTRIBUTE}] *::before,[${NOTIF_LIST_ATTRIBUTE}] *::after{animation:none!important}`;

export const MOTION_3426_CSS = [
  "/* 3.4.26 (AN6): the Power menu settled from its first frame. */", POWER_SETTLE_CSS,
  "/* 3.4.26 (AM5): Quick Access > Notifications holds still. */", NOTIF_STILL_CSS,
].join("\n");

// ---- AQ1: the Steam menu opens with a row focused ----
// Vonn + Gemini (video 9051) and tour 3.4.25 38-media-steam-menu.jpg: opened over Media, the Steam menu showed no focused
// row and the D-pad moved on the Media grid behind it. When Steam's MenuStore says the menu is open (coreUi.ts
// watchSideMenu) and no row of the menu's own window holds the focus, the row of the page you are on (the one holding
// Steam's ActiveDot, which Core does not draw but Steam keeps in the row) takes it, else the first row. Proven against
// the full snapshot core-ui-snapshot-20261208-231133.json (MainMenu_uid74: div._23IDiI-F_FxXotrgpY71r8 = mainmenu.Menu,
// its rows div._2w9TpQwxU7vcwaAbf3KGv_ = mainmenu.Item, the Home row's first child div._1uLVHdiiCg78BRnhqLxUID the dot).
export const MENU_FOCUS_DELAYS_MS = [120, 400] as const;
export function menuRowToFocus(doc: any, sel: { menu?: string; item?: string; active?: string }): any {
  if (!doc?.querySelector || !sel.menu || !sel.item) return undefined;
  try {
    const menu = doc.querySelector(sel.menu);
    if (!menu) return undefined;
    if (menu.querySelector(".gpfocus") || menu.classList?.contains("gpfocus")) return undefined;
    const rows = Array.from(menu.querySelectorAll(sel.item) ?? []) as any[];
    if (!rows.length) return undefined;
    const active = sel.active ? rows.find(row => { try { return !!row.querySelector(sel.active!); } catch { return false; } }) : undefined;
    return active ?? rows[0];
  } catch { return undefined; }
}
// Focuses that row in each document that holds the menu. Answers how many rows it focused.
export function focusMenuRow(docs: any[], sel: { menu?: string; item?: string; active?: string }): number {
  let moved = 0;
  for (const doc of docs) {
    const row = menuRowToFocus(doc, sel);
    if (!row?.focus) continue;
    try { row.focus(); moved++; } catch { /* Steam's own focus stands. */ }
  }
  return moved;
}
