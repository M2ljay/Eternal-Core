// Eternal Core 3.4.28 (agent m4/3428-perf): queue AW7/AX1 (Library long tasks), AW5 (Power menu backdrop), BB5 (Warp
// after the game's window), each against the 3.4.27 tours (ui-tour-3.4.27-20261209-161323 index.json per-step perf and
// 82-power-menu; the in-game tour 20261209-173535 index.json and its launch notes). Pure helpers, the Power menu's sheet
// part and this round's tour checks (checks3428Perf, wired into coreUiChecks.ts pageChecks). Self-contained (no
// imports): tests/core3428-perf.test.mjs loads it alone. No has-selector and no class-substring selector in any CSS here.

export type CheckResult3428 = { id: string; ok: boolean; why?: string; where?: string };
const BOOST = ":not(#core-ui-boost)";
const imp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");

// ---- AW7/AX1: Core's work during a Library scroll ----
// What the 3.4.27 records show (index.json, library-*-2..6): every Core long task is one "change-settle" ui-pass (the
// passes PASS_SETTLE_MS after a tab switch) that landed while the walk was scrolling the grid: ui-pass 78-95 ms =
// pass-library 44-52 ms + has-marks 24-30 ms + the rest. The same pass in the full 3.4.26 run (ui-tour-3.4.26-...-014847:
// 36 long tasks) cost 76-110 ms (pass-library 38-57, has-marks 27-37): it did not grow in 3.4.27. The "0 long tasks" of
// 3.4.26 was its second, partial run (020347: two tabs, entered already settled). Nothing of AS12's cover-bar scan or
// AS8's settings marks shows in those tasks (both run outside the timed phases, and the unattributed rest of the pass is
// the same ~11-12 ms in both builds).
// - pass-library reads layout (8 tiles' boxes, the grid scroller's computed style, the strip's and row's boxes, up to 120
//   covers' corner badges): mid-scroll, with Steam's virtualized grid adding rows every frame, each read is a forced
//   layout. A pass that is not a route change (a settle, a mutation, a resize) leaves the Library's layout work out while
//   the page scrolled in the last LIBRARY_SCROLL_IDLE_MS, and runs it once the scrolling stops (coreUi.ts).
// - has-marks: the marks' gates (coreHasMarks.ts hasMarkGates) leave out the relational queries of marks whose parts are
//   not in the document.
export const LIBRARY_SCROLL_IDLE_MS = 350;
export const LIBRARY_CATCHUP_POLL_MS = 150;
export const LIBRARY_CATCHUP_MAX_MS = 10_000;
// Whether a pass leaves the Library's layout work for later. Pure.
export function deferLibraryWork3428(seen: { reason: string; route: string; now: number; scrollAt: number }): boolean {
  if (seen.route !== "library" || !seen.reason || seen.reason === "route") return false;
  return Number.isFinite(seen.scrollAt) && seen.now - seen.scrollAt < LIBRARY_SCROLL_IDLE_MS;
}
// Whether a deferred catch-up runs now: the scrolling stopped, or it has waited LIBRARY_CATCHUP_MAX_MS. Pure.
export function libraryCatchUpDue3428(seen: { now: number; scrollAt: number; since: number }): boolean {
  return seen.now - seen.scrollAt >= LIBRARY_SCROLL_IDLE_MS || seen.now - seen.since >= LIBRARY_CATCHUP_MAX_MS;
}

// The tour's budget: no Core task over CORE_TASK_BUDGET_MS while a Library tab scrolls.
export const CORE_TASK_BUDGET_MS = 50;
export type Span3428 = { name: string; start: number; end: number };
// The longest of Core's timed spans (corePerf.ts, absolute ms) that started at or after `from` and outside the paused
// gaps; nested spans (a pass's phases) are inside their pass, so the longest is the outermost. Pure.
export function longestCoreSpan3428(spans: Span3428[], from: number, gaps: Array<[number, number]> = []): { ms: number; by: string } | undefined {
  let best: { ms: number; by: string } | undefined;
  for (const span of spans ?? []) {
    const start = Number(span?.start), end = Number(span?.end);
    if (!Number.isFinite(start) || !(end >= start) || start < from) continue;
    if (gaps.some(([a, b]) => start >= a && start <= b)) continue;
    const ms = end - start;
    if (!best || ms > best.ms) best = { ms, by: String(span.name) };
  }
  return best ? { ms: Math.round(best.ms * 10) / 10, by: best.by } : undefined;
}
// A Library walk's Core task over the budget. Pure.
export function coreTaskVerdict3428(key: string, perf: { coreTaskMaxMs?: number; coreTaskMaxBy?: string } | undefined): CheckResult3428[] {
  if (!/^library-/.test(String(key ?? "")) || perf?.coreTaskMaxMs === undefined) return [];
  return perf.coreTaskMaxMs > CORE_TASK_BUDGET_MS
    ? [{ id: "libraryCoreTask", ok: false, why: `a Core task took ${Math.round(perf.coreTaskMaxMs)} ms during the Library scroll (${perf.coreTaskMaxBy ?? "?"}; budget ${CORE_TASK_BUDGET_MS} ms)` }]
    : [{ id: "libraryCoreTask", ok: true }];
}
export function coreTaskWarning3428(key: string, perf: { coreTaskMaxMs?: number; coreTaskMaxBy?: string } | undefined): string | null {
  const bad = coreTaskVerdict3428(key, perf).find(result => !result.ok);
  return bad ? `checks: ${bad.id}: ${bad.why}` : null;
}

// AS12's cover-bar scan (core3427Core.ts markLibraryBars3427) runs only while something downloads and no bar is learned:
// a cover it has read is not read again for COVER_BAR_RESCAN_MS (Steam draws the bar on the cover it downloads, so a cover
// read without one stays without one until its download starts).
export const COVER_BAR_RESCAN_MS = 10_000;

// ---- AW5: the Power menu's own backdrop ----
// 82-power-menu (3.4.27): powerMenu "the screen behind the menu shows through (rgba(0, 0, 0, 0))" on
// div.ModalOverlayContent.ModalOverlayBackground. 3.4.24 (AD9) cleared that overlay while Core's list is open and left
// the screen to the host loop's Starfield canvases, which 3.4.27 (AV1) hid; what stood behind the menu was then the list's
// own layer (.core-power-backdrop, fixed, z-index -1), placed by a frame-by-frame correction (powerMenuPatch.ts
// followPowerBackdrop) under transforms that a has-mark (written after the first frame) clears. Now, while <html> says
// the list is open (data-core-power-open, written in React's commit, before the first paint):
// - the overlay itself is opaque #000 and a stacking context (isolation), so whatever the list draws at z-index -1 is
//   above that black and nothing of the page behind can show, from the first frame;
// - nothing in the overlay outside the list transforms, filters, contains or animates (an attribute, not a has-mark), so
//   the list's fixed Starfield sits on the screen's corner in the commit;
// - the list's Starfield canvas (the one shared field, CoreStars) shows only once its layer is on the corner
//   (POWER_PLACED_ATTRIBUTE, written by powerMenuPatch.ts placePowerBackdrop / followPowerBackdrop): the sky never
//   slides into place; until then the screen is plain #000.
export const POWER_OPEN_3428 = "data-core-power-open";
export const POWER_PLACED_ATTRIBUTE = "data-core-power-placed";
export function power3428Css(root = "html[data-core-ui]"): string {
  const open = `:is(html[${POWER_OPEN_3428}] *)`;
  const overlay = `${root} .FullModalOverlay${open}`;
  return `${overlay} > .ModalOverlayBackground${BOOST.repeat(4)}{${imp({ "background-color": "#000000", "background-image": "none", "backdrop-filter": "none", isolation: "isolate", opacity: "1" })}}` +
    `${overlay}${BOOST},${overlay} :not(.core-power-list):not(.core-power-list *)${BOOST}{${imp({ transform: "none", translate: "none", scale: "none", rotate: "none", filter: "none", contain: "none", "will-change": "auto", perspective: "none", animation: "none" })}}` +
    `${root} .core-power-backdrop${open}:not([${POWER_PLACED_ATTRIBUTE}]) > canvas${BOOST}{${imp({ visibility: "hidden" })}}`;
}
// Whether the Power menu stands on its own opaque black with the Starfield on the screen's corner. Pure.
const rgba = (value: string): [number, number, number, number] | undefined => {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?/.exec(String(value ?? ""));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : undefined;
};
export function powerBackdropVerdict3428(seen: { overlayFill?: string; backdrop?: { left: number; top: number; right: number; bottom: number }; width: number; height: number; placed: boolean; starsShown: boolean; where?: string }): CheckResult3428[] {
  const out: CheckResult3428[] = [];
  const fill = rgba(String(seen.overlayFill ?? ""));
  if (seen.overlayFill !== undefined) out.push(fill && fill[0] === 0 && fill[1] === 0 && fill[2] === 0 && fill[3] >= 0.99
    ? { id: "powerBackdrop", ok: true } : { id: "powerBackdrop", ok: false, why: `the overlay behind the menu is ${seen.overlayFill}, not opaque #000`, where: seen.where });
  const b = seen.backdrop;
  if (!b) out.push({ id: "powerStarfield", ok: false, why: "the menu's Starfield layer is not on screen" });
  else if (b.left > 1 || b.top > 1 || b.right < seen.width - 1 || b.bottom < seen.height - 1) out.push({ id: "powerStarfield", ok: false, why: `the menu's Starfield layer covers ${Math.round(b.left)},${Math.round(b.top)} to ${Math.round(b.right)},${Math.round(b.bottom)}, not the screen` });
  else if (!seen.placed || !seen.starsShown) out.push({ id: "powerStarfield", ok: false, why: "the menu's Starfield layer is on the corner but its stars are hidden" });
  else out.push({ id: "powerStarfield", ok: true });
  return out;
}

// ---- BB5: Warp after the game's window ----
// In-game tour 173535 (notes launch:2..30): Warp shown 22:35:35.902; the game's process ran 38.954 (+3.05 s); Big
// Picture lost the foreground to the game's window 42.253 (+6.35 s); Warp closed 45.295 (+9.36 s), 3.04 s after the
// window: the "Stay once the game is ready" exit delay (3 s) started at the window. The 3.3 s between the process and
// its window is Warp doing its job (Z36: it covers until the game's window shows); the 3 s after it is not.
// The exit delay now counts from the game's process starting: after the window, Warp holds what is left of it, and at
// least the hand-off (the warp, `warpMs`, so it never cuts away mid-frame; reduced motion: no floor, it fades). A game
// whose window comes quickly keeps the full delay over its first frames; one that shows its window late is not held
// again. With no running signal, the old rule (the whole delay from the window). Pure.
export function handoffDelay3428(exitDelayMs: number, sinceRunningMs: number | undefined, reduced: boolean, warpMs: number): number {
  const exit = Math.max(0, Number(exitDelayMs) || 0);
  if (sinceRunningMs === undefined || !Number.isFinite(sinceRunningMs) || sinceRunningMs < 0) return exit;
  const left = Math.max(0, exit - sinceRunningMs);
  return Math.max(left, reduced ? 0 : Math.min(Math.max(0, warpMs), exit));
}
// The tour's reading: how long Warp stayed after the game's window showed, against what it meant to hold. Pure.
export const WARP_WINDOW_SLACK_MS = 750;
export function warpWindowLine3428(report: { shownAt: number; readyAt?: number; closedAt?: number; holdMs?: number }): { line: string; late: boolean } {
  if (report.readyAt === undefined) return { line: "", late: false };
  const window = Math.max(0, Math.round(report.readyAt - report.shownAt));
  if (report.closedAt === undefined) return { line: `its window showed after ${window} ms`, late: false };
  const after = Math.max(0, Math.round(report.closedAt - report.readyAt));
  const late = report.holdMs !== undefined && after > report.holdMs + WARP_WINDOW_SLACK_MS;
  return { line: `its window showed after ${window} ms; Warp stayed ${after} ms after it${report.holdMs !== undefined ? ` (hand-off ${Math.round(report.holdMs)} ms)` : ""}`, late };
}

// ---- This round's tour checks (coreUiChecks.ts pageChecks) ----
//   powerBackdrop   Power menu: the overlay behind Core's list is opaque #000 (AW5).
//   powerStarfield  Power menu: the list's Starfield layer covers the screen from its corner and shows its stars (AW5).
// (libraryCoreTask, a Core task over 50 ms during a Library walk, is read from the walk's perf: coreUiTour.ts.)
export function checks3428Perf(doc: any): CheckResult3428[] {
  const out: CheckResult3428[] = [];
  const view = doc?.defaultView;
  if (!view) return out;
  try {
    const shown = (node: any) => { try { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 && r.height > 0 ? r : undefined; } catch { return undefined; } };
    const list = Array.from(doc.querySelectorAll?.("[data-core-power-list]") ?? []).find(shown) as any;
    if (!list || !doc.documentElement?.hasAttribute?.(POWER_OPEN_3428)) return out;
    const overlay = list.closest?.(".ModalOverlayBackground");
    const backdrop = list.querySelector?.(".core-power-backdrop");
    const canvas = backdrop?.querySelector?.("canvas");
    let starsShown = false;
    try { starsShown = !!canvas && view.getComputedStyle(canvas).visibility !== "hidden" && view.getComputedStyle(canvas).display !== "none"; } catch { starsShown = false; }
    out.push(...powerBackdropVerdict3428({ overlayFill: overlay ? String(view.getComputedStyle(overlay).backgroundColor) : undefined, backdrop: shown(backdrop), width: Number(view.innerWidth) || 0,
      height: Number(view.innerHeight) || 0, placed: !!backdrop?.hasAttribute?.(POWER_PLACED_ATTRIBUTE), starsShown, where: overlay ? `div.${Array.from(overlay.classList ?? []).slice(0, 2).join(".")}` : undefined }));
  } catch { /* Not read. */ }
  return out;
}
