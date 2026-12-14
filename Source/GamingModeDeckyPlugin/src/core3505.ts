// Eternal Core 3.5.5: the fixes from Vonn's 3.5.4 tours (docs/eternal/CORE-UI.md, "3.5.5 fixes").
// Pure: tests/core3505.test.mjs loads it alone (no imports).
//
// Evidence: the 3.5.4 UI tour (work/tour354/a, index.json: 1 failure, the Library strip on 7 pages, perf "pass-qam-size
// 23.9 ms/s"), the in-game tour (work/tour354/g: perfOverlay3503 "status Off, stage NotStarted") and agent.log of 13 Dec
// (UI tour 23:00-23:12, in-game tour 23:12-23:13, -05:00).

// ---- Item 1: the Library strip's title after a tab switch and on every focus move ----
// The cover that named the previous tab is refused for this long after a tab change (while it is still connected).
export const STALE_TILE_MS = 1500;
// After a refused cover, the focused cover is read again at these times (Steam's focus lands after the tab's frame).
export const STRIP_FOLLOW_MS = [60, 180, 400, 800, 1400] as const;
// After a tab change the pass reads the focused cover again on the next frames and at these times.
export const STRIP_REREAD_MS = [120, 300, 600, 1000, 1600] as const;
export function tileAllowed(seen: { isStale: boolean; staleUntil?: number; now: number }): boolean {
  if (!seen.isStale) return true;
  return !(typeof seen.staleUntil === "number" && seen.now < seen.staleUntil);
}

// ---- Item 2: Quick Access's sizing pass only when it can matter ----
// The 3.5.4 tour: "pass-qam-size 23.9 ms/s (library-completed)", Core's top Library cost, with Quick Access closed. The
// sizing reads Quick Access's placeholder box in the main window (a forced layout of the grid Steam is adding rows to).
// It is due while Quick Access is open, when a Quick Access panel Core has not sized yet appears, or when a window's
// size changed since the last sizing; never otherwise.
export function qamSizeDue(seen: { open: boolean; unseen: boolean; key: string; lastKey: string }): boolean {
  return seen.open || seen.unseen || seen.key !== seen.lastKey;
}

// ---- Item 3: Core's performance overlay level reaches the agent and stays ----
// Quick Access's reads of /core/quick bring the drawer to the agent's level. A read may sync only when no overlay choice
// was made since it left and none is in flight: an older answer never puts back the level the user just changed.
export function overlayPollMaySync(choiceWhenSent: number, choiceNow: number, choicesInFlight: number): boolean {
  return choiceWhenSent === choiceNow && choicesInFlight <= 0;
}

// ---- Item 4: the tab row under the play bar (game-parity) ----
// Steam's play section is 120 px tall with Core's 40 px footer room as its bottom padding (game-playbar), transparent.
// The ROM page's measured row has no such band. Where the tab row's top lies inside that band (screen two: the row over
// the band, "-40 px under the play bar" on three tours with three different games), the bar ends at its content.
export function rowUnderPlayBar(rowTop: number, sectionBottom: number, padBottom: number): number {
  const pad = Number.isFinite(padBottom) && padBottom > 0 ? padBottom : 0;
  const raw = rowTop - sectionBottom;
  const gap = raw < 0 && pad > 0 && rowTop >= sectionBottom - pad - 0.5 ? rowTop - (sectionBottom - pad) : raw;
  return Math.round(gap * 10) / 10;
}

// ---- Item 5: Media's empty state, its marks and the checks' window ----
// What a real control is on Media's page (it keeps its own focus look).
export const MEDIA_CONTROL_3505 = 'button,.DialogButton,[role="tab"],[role="button"],input,select,textarea';
// A focusable or palette-read element of an empty Media page draws no plate when it is not a control, holds no image
// (a capture), is not Core's chrome and is not inside the empty state.
export function mediaPlainCandidate(seen: { control: boolean; image: boolean; chrome: boolean; inEmpty: boolean }): boolean {
  return !seen.control && !seen.image && !seen.chrome && !seen.inEmpty;
}
// One more pass right after the empty state appeared (the sheet's marks for it), none otherwise.
export const MEDIA_FOLLOW_MS = 60;
export function mediaFollowUpMs(hadBox: boolean, hasBox: boolean): number | undefined {
  return !hadBox && hasBox ? MEDIA_FOLLOW_MS : undefined;
}
// The tour's Media checks judge only the window that shows the page (Big Picture's main window): every popup carries
// the page attribute too (QuickAccess_uid2, MainMenu_uid2, notificationtoasts_uid2), and since 3.5.4 only the main
// window draws the empty state, so each popup read "no captures and no empty state".
export const POPUP_TITLE_3505 = /^(?:MainMenu_|QuickAccess_|notificationtoasts_|SP Overlay)/;
export function mediaCheckDoc(seen: { main: boolean; overlay: boolean; title: unknown }): boolean {
  return seen.main && !seen.overlay && !POPUP_TITLE_3505.test(String(seen.title ?? ""));
}

// ---- Item 6: the Control Map is black by design (the stars check) ----
export function controlMapMarked3505(seen: { focus: unknown; present: boolean }): boolean {
  return seen.focus === "controller" && seen.present;
}
// A star canvas that comes after an opaque element in the document (Node.compareDocumentPosition: FOLLOWING) and is not
// inside it (CONTAINED_BY, which the check's `contains` already answers) is painted over it.
export function starsPaintOver3505(position: unknown): boolean {
  const p = Number(position);
  if (!Number.isFinite(p)) return false;
  const FOLLOWING = 4, CONTAINED_BY = 16;
  return (p & FOLLOWING) !== 0 && (p & CONTAINED_BY) === 0;
}
