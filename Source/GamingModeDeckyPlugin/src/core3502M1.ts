// Eternal Core 3.5.2, milestone 1 (docs/eternal/MARK-V-PLAN.md; QUEUE-3.4.15 BF1, BE2; the Media step; the baseline).
//
// Evidence: the 3.5.1 tours (/home/claude/work/tour351/a and /g: index.json, 38-media.jpg, 79/80/81-steam-menu*.jpg,
// 03-ingame-menu.jpg), the 3.4.28 in-game snapshot core-ui-snapshot-ingame-20261210-042705.json (overlayDocuments), the
// 3.5.0 tour's 39-media-steam-menu.json, and agent.log (10 Dec 04:26-04:33, the 3.4.28 in-game tour and Vonn's TV pass).
//
// - BF1, the Steam menu's Down (in and out of a game). Two causes in Core's code, neither one Steam's:
//   1. Core makes the menu's list (mainmenu.Menu) scroll with its own CSS (menu-scroll-3422, ingame-menu-3423); Steam does
//      not know that box as one of its scroll panels and scrolls only the panel nearest the focus (the same trap as Quick
//      Access > Notifications in 3.5.1, coreNotificationsClear.tsx, removed in 3.5.3), so nothing brought a row below the fold into view. In
//      a game's overlay the box is also taller than its window: MainMenu_uid10's Menu starts 40 px down and is 758 px
//      tall in a 758 px window (scroll [0,0,70,798,56,758]), so its last 40 px are under the window's edge while still
//      inside the box's own visible part, and no scroll-into-view (Steam's or the browser's) moves for them. Core now
//      follows the menu's focus itself (followSteamMenu): every focus that lands outside the part of the menu that is on
//      screen (the box clipped to its window) scrolls the menu by the distance needed.
//   2. 3.4.28 made the wrap-around (coreQamRail.ts installWrapNav: Down on the last row goes to the first) read the focus
//      from the document's DOM focus, else its last .gpfocus. In a menu window either can be stale (an earlier DOM focus,
//      the other column's remembered row), so Down on an ordinary row could be taken for Down on the last one, swallowed
//      and sent to the top. The press now answers for the element Steam dispatched it on (eventFocus) before anything else.
//   No capture on hand shows the menu longer than its window at the TV's 1348 x 758 css (every row fits in 79/80/81 and in
//   the overlay snapshots), so which cause Vonn met is not proven; the tour's walk (walkMenuDown) now presses Down through
//   every row, in Big Picture and in the game's overlay, and fails on a row off screen, a jump back or a stuck press.
// - BE2, Walkthrough in the game's list. agent.log, 10 Dec 04:26:50: "game list hooked from its rows (owner wrapped)",
//   then "Walkthrough still missing after hooking the list (already; row found)" for the rest of the step, and no "entries
//   drawn" line. Wrapping the list owner's fiber (coreGameColumn.ts patchFiber) changes what the owner draws the next time
//   it renders, and nothing made it render: the row appeared on the next open of the menu (04:33, Vonn's TV pass) or not
//   during the step at all. The owner is now rendered at once after it is wrapped (rerenderOwner).
// - The Media step (index.json "media": "timeout: page not reached", 3.5.0 and 3.5.1). The route was reached; the step
//   waited for a capture tile or Core's empty state, and neither came: the reader counted a capture tile anywhere in the
//   page's tree, shown or not (no size check), so a hidden one kept the empty state ("No captures yet") from ever being
//   drawn, and with it the empty page's rules that keep the whole page from wearing the focus plate (38-media.jpg: one
//   #4B545D plate with the crimson bar). Tiles now count only when they are on screen (shownTiles); the step records a
//   page that arrived without either as a warning that names what was missing, not as "not reached".
// - The baseline (milestone 1): boot to Home, Home and Quick Access response, Library long tasks, in one line
//   (baselineLine): the tour's "baseline" page in index.json and the tour panel. Only what can be measured: see
//   BASELINE_MISSING.
//
// Pure apart from the DOM it is handed; no imports but the pure quick-scroll helper (and one type, 3.5.3).
import { quickScrollDelta } from "./coreQam3427";
import type { PerfOverlay3503Seen } from "./core3503Perf";
import { lostFocusWords } from "./core3504";
import { coldStartWhy3508, foldVerdict3508 } from "./core3508";

const read = <T,>(run: () => T, fallback: T): T => { try { const value = run(); return value === undefined ? fallback : value; } catch { return fallback; } };

// ---- BF1: the press's own element ----
// The element a gamepad press was dispatched on (Steam dispatches vgp_onbuttondown on its focused element), when it is
// an element of the document other than its body or root; else undefined (the caller falls back to the document's focus).
export function eventFocus(doc: any, event: any): any {
  const target = read(() => event?.target, undefined as any);
  if (!target || read(() => target.nodeType, 0) !== 1) return undefined;
  if (target === read(() => doc?.body, null) || target === read(() => doc?.documentElement, null)) return undefined;
  if (read(() => target.isConnected, true) === false) return undefined;
  return target;
}

// ---- BF1: the menu follows its focus ----
export type Span = { top: number; bottom: number };
export const MENU_FOLLOW_ATTRIBUTE = "data-core-menu-follow";
export const MENU_FOLLOW_PAD = 8;
// The part of the menu on screen: its box clipped to its window (0 .. the window's height).
export function menuVisibleSpan(menu: Span, viewHeight: number): Span | undefined {
  if (![menu.top, menu.bottom, viewHeight].every(Number.isFinite)) return undefined;
  const top = Math.max(menu.top, 0), bottom = Math.min(menu.bottom, viewHeight);
  return bottom > top ? { top, bottom } : undefined;
}
// How far the menu must scroll so `row` shows inside that part (0 when it already does).
export function menuFollowDelta(row: Span, menu: Span, viewHeight: number, pad = MENU_FOLLOW_PAD): number {
  const view = menuVisibleSpan(menu, viewHeight);
  return view ? quickScrollDelta(row, view, pad) : 0;
}
// Follows one menu element: a focus that lands on one of its rows (a DOM focus, or Steam's .gpfocus mark where the window
// does not hold the DOM focus) scrolls the menu so that row shows. `note` gets "visible", "scrolled" or "clipped" (the row
// is off screen and the menu cannot scroll further). Answers the undo.
export function followSteamMenu(menu: any, itemSelector?: string, note?: (outcome: string) => void): () => void {
  if (!menu?.addEventListener) return () => {};
  const view = read(() => menu.ownerDocument?.defaultView, undefined as any);
  const follow = (target: any) => {
    try {
      if (!target || target === menu || !menu.contains?.(target)) return;
      const row = (itemSelector ? read(() => target.closest?.(itemSelector), null) : null) ?? target;
      if (!row?.getBoundingClientRect || row === menu || !menu.contains(row)) return;
      const height = Number(view?.innerHeight) || 0;
      if (!height) return;
      const box = row.getBoundingClientRect(), frame = menu.getBoundingClientRect();
      const delta = menuFollowDelta(box, frame, height);
      if (!delta) { note?.("visible"); return; }
      const before = Number(menu.scrollTop) || 0;
      menu.scrollTop = Math.max(0, before + delta);
      note?.((Number(menu.scrollTop) || 0) !== before ? "scrolled" : "clipped");
    } catch { /* Steam's own scrolling stands. */ }
  };
  const onFocus = (event: any) => follow(event?.target);
  menu.addEventListener("focusin", onFocus);
  let observer: any;
  try {
    const Observer = view?.MutationObserver;
    if (typeof Observer === "function") {
      observer = new Observer((records: any[]) => {
        for (const record of records) {
          const target = record?.target;
          if (read(() => target.classList?.contains?.("gpfocus"), false)) { follow(target); break; }
        }
      });
      observer.observe(menu, { subtree: true, attributes: true, attributeFilter: ["class"] });
    }
  } catch { observer = undefined; }
  return () => { try { menu.removeEventListener("focusin", onFocus); } catch { /* Gone. */ } try { observer?.disconnect?.(); } catch { /* Gone. */ } };
}
// One follower per menu element (Core UI's pass calls this for every menu it finds, every pass).
const followed = new WeakMap<object, () => void>();
export function ensureMenuFollow(menu: any, itemSelector?: string): boolean {
  if (!menu || typeof menu !== "object" || followed.has(menu)) return false;
  const note = (outcome: string) => { try { if (menu.getAttribute?.(MENU_FOLLOW_ATTRIBUTE) !== outcome) menu.setAttribute(MENU_FOLLOW_ATTRIBUTE, outcome); } catch { /* Diagnostics only. */ } };
  followed.set(menu, followSteamMenu(menu, itemSelector, note));
  note("ready");
  return true;
}

// ---- BF1: the tour's walk down the menu ----
export type MenuWalkStep = { from: number; to: number; label: string; top: number; bottom: number; areaTop: number; areaBottom: number; where?: string };
// 3.5.8: `belowFold`, how many focused rows started below the visible part of the scroller (the fold check).
export type MenuWalk = { result: "walked" | "no menu"; rows: number; steps: MenuWalkStep[]; scrolled: number; overflow: boolean; belowFold?: number };
export type MenuWalkIo = {
  items: () => any[];
  focused: () => any;
  press: (target: any) => void;
  wait: (ms: number) => Promise<void>;
  // The part of the menu on screen (menuVisibleSpan of its box), and the menu's scroll state.
  area: () => Span | undefined;
  scroll: () => { top: number; overflow: boolean };
  label?: (node: any) => string;
  // Puts the focus on the first row before the walk (Steam's own focus where it can).
  focusFirst?: (row: any) => void;
  // 3.5.4: where Steam's focus is when it left the rows ("list", "bigpicture", "none" or a short label).
  elsewhere?: () => string;
};
export const MENU_WALK_STEP_MS = 220;
const box = (node: any): Span | undefined => read(() => { const r = node.getBoundingClientRect(); return r && r.height > 0 ? { top: r.top, bottom: r.bottom } : undefined; }, undefined);
// Presses Down from the first row to the last (at most rows - 1 presses), measuring each focused row against the part of
// the menu on screen. Stops early when a press does not move forward (stuck, or sent back up).
export async function walkMenuDown(io: MenuWalkIo, stepMs = MENU_WALK_STEP_MS): Promise<MenuWalk> {
  const items = read(() => io.items(), [] as any[]).filter(item => !!box(item));
  const start = read(() => io.scroll(), { top: 0, overflow: false });
  if (items.length < 2) return { result: "no menu", rows: items.length, steps: [], scrolled: 0, overflow: start.overflow };
  const indexOf = (node: any) => node ? items.findIndex(item => item === node || read(() => item.contains(node), false) || read(() => node.contains(item), false)) : -1;
  if (indexOf(read(() => io.focused(), undefined)) !== 0 && io.focusFirst) { try { io.focusFirst(items[0]); } catch { /* From where it is. */ } await io.wait(stepMs); }
  // 3.5.8 (the fold check): where each row starts before any press, against the visible part then.
  const fold = read(() => io.area(), undefined);
  const startBottoms = items.map(item => box(item)?.bottom ?? NaN);
  const below = (index: number) => !!fold && Number.isFinite(fold.bottom) && Number.isFinite(startBottoms[index]) && startBottoms[index] > fold.bottom + MENU_WALK_SLACK_PX;
  let belowFold = 0;
  const steps: MenuWalkStep[] = [];
  // 3.5.4: the rows are read again after every press (a menu that draws its rows again, the overlay's rail opening from
  // 56 to 240 px, hands over new elements: 3.5.3 compared against the first read and called a fresh row "outside"), by
  // position; and a press whose focus is not on a row yet gets one more step before it counts as lost.
  let rows = items;
  const fresh = () => { const again = read(() => io.items(), [] as any[]).filter(item => !!box(item)); if (again.length === rows.length) rows = again; };
  const at = (node: any) => node ? rows.findIndex(item => item === node || read(() => item.contains(node), false) || read(() => node.contains(item), false)) : -1;
  for (let n = 0; n < items.length - 1; n++) {
    fresh();
    const before = read(() => io.focused(), undefined);
    const from = at(before);
    try { io.press(before ?? rows[Math.max(0, from)]); } catch { break; }
    await io.wait(stepMs);
    fresh();
    let now = read(() => io.focused(), undefined), to = at(now);
    if (to < 0) { await io.wait(stepMs); fresh(); now = read(() => io.focused(), undefined); to = at(now); }
    const row = box(to >= 0 ? rows[to] : now) ?? { top: NaN, bottom: NaN };
    const area = read(() => io.area(), undefined) ?? { top: NaN, bottom: NaN };
    const where = to < 0 ? read(() => io.elsewhere?.(), undefined) : undefined;
    steps.push({ from, to, label: read(() => io.label?.(now) ?? "", "").slice(0, 32), top: Math.round(row.top), bottom: Math.round(row.bottom), areaTop: Math.round(area.top), areaBottom: Math.round(area.bottom), ...(where ? { where } : {}) });
    if (to >= 0 && to < startBottoms.length && below(to)) belowFold++;
    if (to === items.length - 1 || to <= from) break;
  }
  const end = read(() => io.scroll(), start);
  return { result: "walked", rows: items.length, steps, scrolled: Math.round(end.top - start.top), overflow: start.overflow || end.overflow, belowFold };
}
// The walk's verdict: a failure for a focused row (partly) off the menu's part on screen, a press that sent the focus back
// up before the last row, a press that did not move it, or a walk that never reached the last row; else a line.
export const MENU_WALK_SLACK_PX = 1;
export function menuWalkVerdict(walk: MenuWalk | undefined, where: string): { failure: string | null; line: string } {
  if (!walk || walk.result === "no menu") return { failure: `${where}: no Steam menu rows to walk`, line: `${where}: no menu` };
  const problems: string[] = [];
  for (const step of walk.steps) {
    const name = step.label || `row ${step.to + 1}`;
    if (step.to < 0) { problems.push(`the focus left the menu after row ${step.from + 1}${lostFocusWords(step.where)}`); break; }
    if (step.to === step.from) { problems.push(`Down did not move from ${name}`); break; }
    if (step.to < step.from) { problems.push(`Down jumped from row ${step.from + 1} back to row ${step.to + 1}`); break; }
    if (Number.isFinite(step.areaBottom) && step.bottom > step.areaBottom + MENU_WALK_SLACK_PX) problems.push(`${name} below the visible part (row ends at ${step.bottom} px, the menu shows to ${step.areaBottom} px)`);
    else if (Number.isFinite(step.areaTop) && step.top < step.areaTop - MENU_WALK_SLACK_PX) problems.push(`${name} above the visible part (row starts at ${step.top} px, the menu shows from ${step.areaTop} px)`);
  }
  const last = walk.steps[walk.steps.length - 1];
  if (!problems.length && (!last || last.to !== walk.rows - 1)) problems.push(`the walk did not reach the last row (${last ? last.to + 1 : 0} of ${walk.rows})`);
  // 3.5.8: rows that started below the fold were reached, so the list must have scrolled.
  const fold = foldVerdict3508({ overflow: walk.overflow, scrolled: walk.scrolled, reachedBelowFold: Number(walk.belowFold) || 0 });
  if (fold) problems.push(fold);
  // 3.5.3 (the 3.5.2 tour's "the menu scrolls (moved 0 px)"): a menu box taller than its content area while every row
  // stays on screen needs no scroll; the line says so instead of reading like a stuck scroll.
  const scrollWords = !walk.overflow ? "the menu fits its window" : walk.scrolled ? `the menu scrolled ${walk.scrolled} px to keep the focus on screen` : walk.belowFold ? "rows below the fold, the list never scrolled" : "every row stayed on screen without scrolling (no row started below the fold)";
  const line = `${where}: Down through ${walk.rows} rows, ${walk.steps.length} presses; ${scrollWords}`;
  return { failure: problems.length ? `${where}: ${problems.slice(0, 2).join("; ")}` : null, line };
}

// ---- BE2: the wrapped list owner rendered at once ----
export const RERENDER_PROP = "__coreRerender3502";
const isMemo = (type: any) => read(() => type?.$$typeof === Symbol.for("react.memo"), false);
const isClass = (type: any) => read(() => !!type?.prototype?.isReactComponent, false);
// A function or memo component's fiber gets props that compare unequal (a counter key added to what React compares the
// next props with), so a memo between the owner and the class above it cannot skip the render. Host and class fibers are
// left alone (their props reach the DOM or lifecycle methods).
function bust(fiber: any): void {
  for (const node of [fiber, read(() => fiber?.alternate, undefined)]) {
    const type = read(() => node?.type, undefined), element = read(() => node?.elementType, undefined);
    if (!node || isClass(type) || !(typeof type === "function" || isMemo(element) || isMemo(type))) continue;
    const props = read(() => node.memoizedProps, undefined);
    if (!props || typeof props !== "object") continue;
    try { node.memoizedProps = { ...props, [RERENDER_PROP]: (Number(props[RERENDER_PROP]) || 0) + 1 }; } catch { /* Frozen: the next render. */ }
  }
}
// Renders `owner` again now: the nearest class component above it (at most `depth` levels) is force-updated, with the
// function and memo components between them made to render too. Answers how: "class", or "none" (no class above it;
// the wrapper then takes effect on Steam's next render of the list).
export function rerenderOwner(owner: any, depth = 40): "class" | "none" {
  const path: any[] = [owner];
  for (let fiber = read(() => owner?.return, undefined as any), level = 0; fiber && level < depth; fiber = read(() => fiber.return, undefined), level++) {
    const instance = read(() => fiber.stateNode, undefined as any);
    if (instance && typeof instance.forceUpdate === "function" && isClass(read(() => fiber.type, undefined))) {
      for (const node of path) bust(node);
      try { instance.forceUpdate(); return "class"; } catch { return "none"; }
    }
    path.push(fiber);
  }
  return "none";
}
// The in-game pass: Walkthrough drawn within this long after the game's list opened, or it counts as late (BE2).
export const WALKTHROUGH_LATE_MS = 1500;
export function walkthroughTimingProblem(afterMs: number | undefined): string | null {
  if (afterMs === undefined || !Number.isFinite(afterMs)) return null;
  return afterMs > WALKTHROUGH_LATE_MS ? `Walkthrough drawn late (${Math.round(afterMs)} ms after the list opened, ${WALKTHROUGH_LATE_MS} ms allowed)` : null;
}

// ---- The Media step: tiles count only on screen ----
// The elements matching `selector` under `root` that have a size and lie (at least partly) inside the window.
export function shownTiles(root: any, selector: string, viewHeight: number, viewWidth: number, limit = 400): number {
  let found: any[] = [];
  try { found = Array.from(root?.querySelectorAll?.(selector) ?? []).slice(0, limit) as any[]; } catch { found = []; }
  let shown = 0;
  for (const node of found) {
    const r = read(() => node.getBoundingClientRect(), undefined as any);
    if (!r || !(r.width > 0) || !(r.height > 0)) continue;
    if ((viewHeight > 0 && (r.bottom <= 0 || r.top >= viewHeight)) || (viewWidth > 0 && (r.right <= 0 || r.left >= viewWidth))) continue;
    shown++;
  }
  return shown;
}
export const MEDIA_STATE_ATTRIBUTE = "data-core-media-state";
// The Media step's line for a page whose route arrived with neither a capture nor Core's empty state.
export function mediaArrivedNote(state: string | null | undefined): string {
  const seen = String(state ?? "").trim().slice(0, 60);
  return `Media arrived without a capture or Core's empty state${seen ? ` (reader: ${seen})` : ""}`;
}

// ---- The baseline (milestone 1) ----
export const BASELINE_KEY = "baseline";
export const BASELINE_TITLE = "Baseline (boot, Home, Quick Access)";
export const BASELINE_RUNS = 3;
export const BASELINE_POLL_MS = 16;
export const BASELINE_MAX_MS = 6000;
// The three measures that were "n/a" until 3.5.7, by name. Since 3.5.7 the backend reads them (core_baseline_facts,
// quick_settings/core_baseline.py: the firmware's FwPOSTTime plus Windows' start to the boot frame, the full installer
// on disk, days since the Steam beta check last passed); one the backend could not read is still named, never guessed.
export const BASELINE_MISSING = ["power-on to boot frame", "update size", "days clean after a Steam update"] as const;
// Core's Home drawn for the first time in this Big Picture session (coreUi.ts noteHomeFirst writes it once).
export const HOME_FIRST_KEY = Symbol.for("core.baseline.homeFirstAt");
// The agent's boot cue as Core's boot sequence read it (coreBoot.ts noteBootCue): when the agent's boot frame went up
// (the cue's own clock: read time minus its age) and when the agent said it handed off to Big Picture.
export const BOOT_CUE_KEY = Symbol.for("core.baseline.bootCue");
export type BootTimes = { cueAt?: number; handedOffAt?: number };
// The first boot cue of the session is kept (a wake cue never counts); the hand-off time once, when it is first seen.
// 3.5.5 (item 7): `handedOffAgeMs` (core_boot_cue.py, from the cue file's time) is how long ago the agent handed off;
// without it the hand-off is when the plugin first read it (its own load came 3.8 s after the agent's on 13 Dec).
export function noteBootCue(host: any, cue: { kind?: string; ageMs?: number; state?: string; handedOffAgeMs?: number } | null | undefined, now = Date.now()): BootTimes | undefined {
  if (!host || !cue || cue.kind !== "boot") return read(() => host?.[BOOT_CUE_KEY], undefined);
  const kept: BootTimes = read(() => host[BOOT_CUE_KEY], undefined as any) ?? {};
  if (!Number.isFinite(kept.cueAt)) kept.cueAt = now - Math.max(0, Number(cue.ageMs) || 0);
  if (cue.state === "handedOff" && !Number.isFinite(kept.handedOffAt)) {
    const ago = Number(cue.handedOffAgeMs);
    kept.handedOffAt = Number.isFinite(ago) && ago >= 0 && ago <= (Number(cue.ageMs) || 0) + 1000 ? now - ago : now;
  }
  try { host[BOOT_CUE_KEY] = kept; } catch { /* Not measured. */ }
  return kept;
}
// The agent's boot frame to Core's Home. Only a Home drawn after that frame and within 15 minutes of it counts.
export const BOOT_HOME_MAX_MS = 15 * 60_000;
export function bootToHome(boot: BootTimes | undefined, homeFirstAt: number | undefined): { ms?: number; why?: string } {
  if (!boot || !Number.isFinite(boot.cueAt)) return { why: "no boot cue this session" };
  if (!Number.isFinite(homeFirstAt)) return { why: "Home not drawn yet" };
  const start = boot.cueAt!, home = homeFirstAt!;
  if (home < start - 2000) return { why: "Home before the boot frame" };
  if (home - start > BOOT_HOME_MAX_MS) return { why: "Home long after the boot" };
  return { ms: Math.round(home - start) };
}
// The Library's long tasks over the tour's walks: each walk (a tab and its captures) counts once, by its reading with
// the most frames (the same rule as quick_settings/ui_tour.py library_perf).
export function libraryLongTasks(walks: Map<string, { frames: number; longTasks: number; longTaskMs: number }>): { longTasks: number; longTaskMs: number } | undefined {
  if (!walks.size) return undefined;
  let longTasks = 0, longTaskMs = 0;
  for (const perf of walks.values()) { longTasks += Number(perf.longTasks) || 0; longTaskMs += Number(perf.longTaskMs) || 0; }
  return { longTasks, longTaskMs: Math.round(longTaskMs) };
}
const median = (values: number[]) => { const sorted = values.filter(Number.isFinite).sort((a, b) => a - b); if (!sorted.length) return undefined; const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2); };
export function medianMs(values: number[]): number | undefined { return median(values); }
export type BaselineInput = { bootToHomeMs?: number; bootWhy?: string; handOffMs?: number; homeMs?: number; homeRuns?: number; qamMs?: number; qamRuns?: number;
  longTasks?: number; longTaskMs?: number;
  // 3.5.7: power-on to the agent's boot frame, the full update's size, whole days clean after the last Steam update.
  powerOnMs?: number; powerOnWhy?: string; updateBytes?: number; updateWhy?: string; daysClean?: number; daysWhy?: string };
// 3.5.7: the backend's answer (core_baseline_facts) as the baseline's fields; anything malformed is left out.
export function baselineFromFacts(facts: any): Partial<BaselineInput> {
  const out: Partial<BaselineInput> = {};
  const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0;
  const why = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9 ().,'-]{1,48}$/.test(value) ? value : undefined;
  const power = facts?.powerOn, update = facts?.update, clean = facts?.daysClean;
  if (finite(power?.ms)) out.powerOnMs = power.ms; else if (why(power?.why)) out.powerOnWhy = why(power.why);
  if (finite(update?.bytes)) out.updateBytes = update.bytes; else if (why(update?.why)) out.updateWhy = why(update.why);
  if (finite(clean?.days)) out.daysClean = Math.floor(clean.days); else if (why(clean?.why)) out.daysWhy = why(clean.why);
  return out;
}
const seconds = (ms: number) => `${Math.round(ms / 100) / 10} s`;
// The one baseline line (the tour's "baseline" page in index.json, and the tour panel), at most 200 characters (a page's
// line is kept to that). Boot: the agent's boot frame to Core's Home, with the hand-off to Big Picture; Home: Library to
// Core's Home drawn; Quick Access: closed to its panel drawn (medians); what was not measured is named.
// 3.5.8: 300 (the backend keeps 600; the cold-start hint did not fit in 200).
export const BASELINE_LINE_MAX = 300;
export function baselineLine(b: BaselineInput): string {
  const parts: string[] = [];
  parts.push(Number.isFinite(b.bootToHomeMs) ? `boot to Home ${seconds(b.bootToHomeMs!)}${Number.isFinite(b.handOffMs) ? ` (hand-off ${seconds(b.handOffMs!)})` : ""}` : `boot: ${coldStartWhy3508(b.bootWhy, "boot") || "not measured"}`);
  parts.push(Number.isFinite(b.homeMs) ? `Home ${Math.round(b.homeMs!)} ms` : "Home: not measured");
  parts.push(Number.isFinite(b.qamMs) ? `Quick Access ${Math.round(b.qamMs!)} ms` : "Quick Access: not measured");
  parts.push(Number.isFinite(b.longTasks) ? `Library ${b.longTasks} long tasks (${Math.round(b.longTaskMs ?? 0)} ms)` : "Library: not measured");
  const missing: string[] = [];
  if (Number.isFinite(b.powerOnMs)) parts.push(`power-on ${seconds(b.powerOnMs!)}`); else if (b.powerOnWhy) parts.push(`power-on: ${coldStartWhy3508(b.powerOnWhy, "power-on")}`); else missing.push(BASELINE_MISSING[0]);
  if (Number.isFinite(b.updateBytes)) parts.push(`update ${Math.round(b.updateBytes! / 1048576)} MB`); else if (b.updateWhy) parts.push(`update: ${b.updateWhy}`); else missing.push(BASELINE_MISSING[1]);
  if (Number.isFinite(b.daysClean)) parts.push(`${b.daysClean} ${b.daysClean === 1 ? "day" : "days"} clean`); else if (b.daysWhy) parts.push(`clean: ${b.daysWhy}`); else missing.push(BASELINE_MISSING[2]);
  return `Baseline: ${parts.join(" | ")}${missing.length ? ` | n/a: ${missing.join(", ")}` : ""}`.slice(0, BASELINE_LINE_MAX);
}

// ---- Item 5 (Vonn, 13 Dec 16:54): the in-game performance overlay in Core's look ----
// Core's Quick Access "Performance overlay" (Off | FPS | Compact | Full, coreQuickOverlay.ts) switches Steam's own
// monitor through client settings only (overlay_fps_counter_corner / _detail_level / _bgopacity); Core never draws it.
// Where Steam draws it on Windows is not in any capture yet (core-ui-snapshot-ingame-20261213-161048.json was taken with
// the monitor off: its documents are SP Overlay, MainMenu_uid*, QuickAccess_uid*, notificationtoasts_uid*, none named
// for a monitor). The in-game pass now turns it to Full for one capture and looks in every overlay document for it
// (findPerfOverlay); what it finds is marked (PERF_OVERLAY_ATTRIBUTE) and drawn in Core's look by perfOverlay3502Css,
// whatever the level. When no document holds it, the monitor is drawn natively by Steam's overlay renderer and no
// stylesheet can reach it: the check says so and nothing replaces it in this build.
export const PERF_OVERLAY_ATTRIBUTE = "data-core-perf-overlay";
export const PERF_PROBE_ATTRIBUTE = "data-core-perf-probe";
export const PERF_OVERLAY_LOOK = { fill: "rgba(11,13,18,0.94)", border: "rgba(255,255,255,0.12)", radius: "12px", accent: "#E0314A", text: "#E6EAEE" } as const;
// The overlay documents that cannot hold the monitor (Core's and Steam's menus, Quick Access, toasts).
export const PERF_SKIP_TITLE = /^(?:MainMenu_|QuickAccess_|notificationtoasts_|Menu$)/;
const PERF_NAME = /perf(?:ormance)?[_-]?(?:monitor|overlay|stats|counter)|fps[_-]?counter|framerate[_-]?(?:counter|overlay)/i;
const PERF_TEXT = /^\s*\d{1,3}(?:[.,]\d)?\s*FPS\s*$|^\s*FPS\s*:?\s*\d{1,3}\s*$/i;
const nameOf = (node: any) => `${read(() => String(node.className?.baseVal ?? node.className ?? ""), "")} ${read(() => String(node.id ?? ""), "")}`;
// The monitor's root elements in `doc`: an element named for it (class or id), else the box around an "NN FPS" leaf,
// grown while it stays a corner box (under half the window's width and 60 % of its height). Core's own parts never count.
export function findPerfOverlay(doc: any, limit = 4000): any[] {
  if (PERF_SKIP_TITLE.test(read(() => String(doc?.title ?? ""), ""))) return [];
  const view = read(() => doc.defaultView, undefined as any);
  const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
  let all: any[] = [];
  try { all = Array.from(doc.body?.querySelectorAll?.("*") ?? []).slice(0, limit) as any[]; } catch { all = []; }
  const own = (node: any) => read(() => !!node.closest?.("[data-core-ui-chrome],[data-core-ui-host],.ph-controls,[data-core-quick-panel]"), false);
  const corner = (node: any) => read(() => { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!width || r.width < width * 0.5) && (!height || r.height < height * 0.6); }, false);
  const roots: any[] = [];
  const add = (node: any) => { if (node && !own(node) && !roots.some(root => root === node || read(() => root.contains(node), false))) roots.push(node); };
  for (const node of all) if (PERF_NAME.test(nameOf(node)) && corner(node)) add(node);
  if (!roots.length) {
    for (const node of all) {
      if (read(() => node.children?.length, 0) > 0 || !PERF_TEXT.test(read(() => String(node.textContent ?? ""), ""))) continue;
      let box = node;
      for (let up = read(() => node.parentElement, null as any), i = 0; up && up !== doc.body && i < 6 && corner(up); up = read(() => up.parentElement, null), i++) box = up;
      if (corner(box)) add(box);
    }
  }
  return roots.slice(0, 4);
}
// Marks what was found (and unmarks what is gone); answers the marked roots.
export function markPerfOverlay(doc: any): any[] {
  const found = findPerfOverlay(doc);
  try { for (const old of Array.from(doc.querySelectorAll?.(`[${PERF_OVERLAY_ATTRIBUTE}]`) ?? []) as any[]) if (!found.includes(old)) old.removeAttribute(PERF_OVERLAY_ATTRIBUTE); } catch { /* Left marked. */ }
  for (const node of found) { try { node.setAttribute(PERF_OVERLAY_ATTRIBUTE, ""); } catch { /* Not marked. */ } }
  return found;
}
// Core's look for a marked monitor (Option B: the dark pill, hairline, 12 px corners, crimson graph lines, tabular
// numerals). Plain attribute selectors only.
export function perfOverlay3502Css(k: { root: string; imp: (block: Record<string, string>) => string }): string {
  const L = PERF_OVERLAY_LOOK, box = `${k.root} [${PERF_OVERLAY_ATTRIBUTE}]`;
  return `${box}{${k.imp({ "background-color": L.fill, "background-image": "none", border: `1px solid ${L.border}`, "border-radius": L.radius, "box-shadow": "none",
      color: L.text, "font-variant-numeric": "tabular-nums", "font-feature-settings": "\"tnum\" 1", "backdrop-filter": "none", filter: "none", overflow: "hidden" })}}` +
    `${box} *{${k.imp({ "background-color": "transparent", "background-image": "none", "box-shadow": "none", "text-shadow": "none", color: "inherit", "font-variant-numeric": "tabular-nums", "border-color": L.border })}}` +
    `${box} :is(svg path,svg polyline,svg line){${k.imp({ stroke: L.accent })}}` +
    `${box} :is(canvas,img){${k.imp({ filter: "none" })}}`;
}
export type PerfOverlaySeen = { level: string | null; applied: boolean; docs: string[]; found: Array<{ doc: string; name: string; styled: boolean }>;
  // 3.5.3 (core3503Perf.ts): Core's own overlay window at the level asked (perfOverlay3503).
  core3503?: PerfOverlay3503Seen };
// The pass's verdict (check perfOverlay3502): where the monitor lives and whether Core's look applies.
export function perfOverlayVerdict(seen: PerfOverlaySeen | undefined): { ok: boolean; where: string; why?: string } {
  if (!seen) return { ok: false, where: "not probed", why: "the in-game runtime could not switch the performance overlay" };
  if (!seen.applied) return { ok: false, where: `level ${seen.level ?? "unknown"}`, why: "Steam's monitor did not switch to Full (no monitor to drive on this Steam)" };
  if (!seen.found.length) return { ok: false, where: `native: no element in ${seen.docs.length} overlay documents (${seen.docs.join(", ").slice(0, 120)})`,
    why: "drawn natively by Steam's overlay renderer: no HTML element, Core's style cannot apply" };
  const unstyled = seen.found.filter(item => !item.styled);
  const where = seen.found.map(item => `${item.doc}: ${item.name || "element"}`).join("; ").slice(0, 160);
  return unstyled.length ? { ok: false, where: `html: ${where}`, why: "found, but Core's look did not apply" } : { ok: true, where: `html: ${where}; Core's look applies` };
}
// The check on a document the pass marked (PERF_PROBE_ATTRIBUTE holds the verdict line as "ok|where|why").
export function checkPerfOverlay3502(doc: any): Array<{ id: string; ok: boolean; why?: string; where?: string }> {
  const probe = read(() => doc?.documentElement?.getAttribute?.(PERF_PROBE_ATTRIBUTE), null as any);
  if (!probe) return [];
  const [ok, where, why] = String(probe).split("|");
  return [ok === "ok" ? { id: "perfOverlay3502", ok: true, where } : { id: "perfOverlay3502", ok: false, why: why || "not styled", where }];
}
// Whether Core's look is on a marked element (its computed fill is Core's).
export function perfStyled(node: any): boolean {
  return read(() => { const style = node.ownerDocument.defaultView.getComputedStyle(node); return /rgba\(\s*11,\s*13,\s*18,\s*0\.94\s*\)/.test(String(style.backgroundColor)); }, false);
}

// ---- Item 6 (Vonn's TV, 13 Dec 17:03, Core 3.5.1, app 2668510): Settings from the Steam menu in a game froze Steam ----
// agent.log 17:02:56-17:03:01.7: the game's list opened (the first open over that game), Settings was chosen at
// 17:03:00.88, the hand-off ran (overlay back to the game, Big Picture forced in front) at 17:03:01.32-01.55, and the
// automatic in-game snapshot Core takes on the first open over each game, whose page capture had started at 17:03:00.84
// (core-ui-snapshot-ingame-20261213-170301.json capturedAt), was written with the agent's screenshot at 17:03:01.72,
// in the middle of that hand-off (its PNG is black). Then the log stops. The same hand-off at 16:10:56 (app 2161700, no
// snapshot running) went through. What froze inside Steam is not in any log; what differs is the snapshot and its
// screen capture racing the window switch, so the two never overlap now: a hand-off waits for a snapshot in flight
// (at most HANDOFF_WAIT_MS), and no automatic snapshot starts during a hand-off or HANDOFF_QUIET_MS after one, or when
// the menu it was meant to show is no longer open.
// The 3.5.1 overlay guard could not catch this: it budgets Core's own passes in an overlay document (its pass, its marks,
// the in-game look), run by run; a one-shot snapshot and a window switch are not passes, and a freeze inside Steam stops
// the very JavaScript that would measure it.
// The "rail 240 px / 56 px" lines every 0.4 s were not a flap: Big Picture's MainMenu_uid2 (240 px) and the overlay's
// menu (56 px) were measured in turn and logged against one "last line"; each document now keeps its own.
export const HANDOFF_QUIET_MS = 6000;
export const HANDOFF_WAIT_MS = 4000;
export function createHandoffGate(quietMs = HANDOFF_QUIET_MS) {
  let handoffAt = -Infinity, snapshots = 0, snapshotSince = 0;
  return {
    handoff(now: number) { handoffAt = now; },
    snapshotBegin(now: number) { if (snapshots++ === 0) snapshotSince = now; },
    snapshotEnd() { snapshots = Math.max(0, snapshots - 1); },
    snapshotInFlight: () => snapshots > 0,
    // Whether an automatic snapshot may start now (the menu it shows still open, no hand-off running or just done).
    snapshotAllowed(now: number, menuOpen: boolean): { ok: boolean; why?: string } {
      if (!menuOpen) return { ok: false, why: "the menu is no longer open" };
      if (now - handoffAt < quietMs) return { ok: false, why: "a hand-off to Big Picture is running" };
      return { ok: true };
    },
    since: () => snapshotSince,
  };
}
// Runs `run` once no snapshot is in flight (polling every `stepMs`, at most `maxMs`); answers how long it waited.
export async function afterSnapshots(gate: { snapshotInFlight: () => boolean }, run: () => void, wait: (ms: number) => Promise<void>, maxMs = HANDOFF_WAIT_MS, stepMs = 100): Promise<number> {
  let waited = 0;
  while (read(() => gate.snapshotInFlight(), false) && waited < maxMs) { await wait(stepMs); waited += stepMs; }
  run();
  return waited;
}
// The in-game pass's check: a Settings hand-off dry run with a snapshot in flight must wait for it.
export function handoffOrderVerdict(order: string[]): { ok: boolean; why?: string } {
  const end = order.indexOf("snapshot-end"), hand = order.indexOf("handoff");
  if (!order.includes("snapshot-refused")) return { ok: false, why: "a snapshot could start during a hand-off" };
  if (hand < 0) return { ok: false, why: "the hand-off never ran" };
  if (end < 0 || hand < end) return { ok: false, why: "the hand-off ran while a snapshot was in flight" };
  return { ok: true };
}
// The dry run the in-game pass makes (nothing opens, nothing is captured): a snapshot in flight, a hand-off asked for
// meanwhile, then a snapshot asked for during the hand-off. Answers the order of events.
export async function handoffDryRun(wait: (ms: number) => Promise<void>, now: () => number = () => Date.now()): Promise<string[]> {
  const gate = createHandoffGate(), order: string[] = [];
  gate.snapshotBegin(now());
  const ending = wait(300).then(() => { order.push("snapshot-end"); gate.snapshotEnd(); });
  const handed = afterSnapshots(gate, () => { order.push("handoff"); gate.handoff(now()); }, wait, HANDOFF_WAIT_MS, 50);
  await Promise.all([ending, handed]);
  if (!gate.snapshotAllowed(now(), true).ok) order.push("snapshot-refused");
  return order;
}
export function handoffDryRunLine(order: string[] | undefined): string {
  const verdict = handoffOrderVerdict(order ?? []);
  return `Settings hand-off and snapshot ${(order ?? []).join(" > ") || "none"}: ${verdict.ok ? "ok" : verdict.why}`;
}
