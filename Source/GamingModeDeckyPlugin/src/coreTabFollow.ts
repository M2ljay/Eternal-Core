// Eternal Core 3.4.16 (tour 3.4.15 G1, Vonn: "one marker per row, always"): moving the focus along a tab row opens the tab
// it lands on, the way Steam's own tab rows behave. 3.4.15 showed two markers at once (the Library's ALL GAMES line with
// the INSTALLED plate; Home's FAVORITES line with the ACHIEVEMENTS plate): the open tab and the focused tab were two tabs.
// With the focus and the open tab always the same tab, the one short line inside the focused plate is the only marker.
//
// The tab is opened through the tabbed page's own setter (onShowTab / setActiveTab, read from React's props as the UI
// Tour reads it), never by a click. Quick Access's rail and The Collector's own row are not touched (they have their own
// models). Pure apart from installTabFollow: tests/core3416.test.mjs.

import { fiberPropsChain, tabModelFromProps, tabTitle, type TourTabModel } from "./coreUiTour";
import { perfCount } from "./corePerf";

// Waits this long after the focus lands before opening the tab, so a held D-pad crossing the row opens only where it rests.
export const TAB_FOLLOW_DELAY_MS = 90;

const clean = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// The id of the tab to open for the focused tab element: matched by its title first (a row may hide tabs the model
// lists), else by its place when the row draws exactly the model's tabs. Undefined when it is already open or unknown.
export function tabToOpen(model: TourTabModel | undefined, index: number, count: number, text: string): string | undefined {
  if (!model || !model.tabs.length || index < 0) return undefined;
  const wanted = clean(text);
  let tab = wanted ? model.tabs.find(item => clean(tabTitle(item.title, item.id)) === wanted) : undefined;
  // 3.4.17 (U4): a tab whose text carries more than its title (a game count after it) matches by the title it starts with.
  if (!tab && wanted) tab = model.tabs.find(item => { const title = clean(tabTitle(item.title, item.id)); return !!title && wanted.startsWith(title + " "); });
  if (!tab && count === model.tabs.length) tab = model.tabs[index];
  if (!tab) return undefined;
  let active: unknown;
  try { active = model.active(); } catch { active = undefined; }
  return String(active) === tab.id ? undefined : tab.id;
}

export const BUMPER_LEFT = 5, BUMPER_RIGHT = 6;
// After L1 / R1 Steam opens the next tab; the focus follows it after this long (the row has re-rendered by then).
export const OPEN_TAB_FOCUS_DELAY_MS = 120;
// 3.4.19 (W14a: with L1 / R1 the open tab and the focused tab traded places a step behind): for this long after a bumper
// the focus landing on a tab never opens it. L1 / R1 have already opened the tab Steam marks; the focus only follows it.
// Before, the focus still on the old tab re-opened it, and the open tab and the focus chased each other.
export const BUMPER_QUIET_MS = 450;

type TabDom = { tabRow?: string; tab?: string; tabSelected?: string; qamRail?: string };
const selectedTab = (tab: Element, dom: TabDom) => tab.getAttribute("aria-selected") === "true" || (!!dom.tabSelected && tab.matches(`${dom.tab}${dom.tabSelected}`));
// The other half (item 10, G1): when the open tab changes while the focus is on another tab of that row (L1 / R1, or the
// UI Tour switching through the model), the focus moves onto the open tab. Answers whether it moved.
export function focusOpenTab(doc: Document, dom: TabDom): boolean {
  if (!dom.tabRow || !dom.tab) return false;
  try {
    const active = doc.activeElement as Element | null;
    const focused = active?.closest?.(dom.tab) as Element | null;
    const row = focused?.closest?.(dom.tabRow) as Element | null;
    if (!focused || !row || (dom.qamRail && focused.closest(dom.qamRail)) || row.closest(".romm-core-page")) return false;
    if (selectedTab(focused, dom)) return false;
    const open = (Array.from(row.querySelectorAll(dom.tab)) as Element[]).find(item => item.closest(dom.tabRow!) === row && selectedTab(item, dom)) as HTMLElement | undefined;
    if (!open || typeof open.focus !== "function") return false;
    open.focus();
    return true;
  } catch { return false; }
}

// The tab selectors the last install used, for followOpenTab (the UI Tour's tab switches go through the model).
let knownDom: TabDom = {};
export function followOpenTab(docs: Document[]): boolean {
  let moved = false;
  for (const doc of docs) moved = focusOpenTab(doc, knownDom) || moved;
  return moved;
}

export function installTabFollow(doc: Document, dom: TabDom): () => void {
  if (!dom.tabRow || !dom.tab) return () => {};
  knownDom = dom;
  const view = doc.defaultView;
  let timer: number | undefined;
  let bumperTimer: number | undefined;
  let bumperAt = -Infinity;
  const now = () => { try { return Number(view?.performance?.now?.() ?? Date.now()); } catch { return Date.now(); } };
  const bumper = (event: any) => {
    const button = event?.detail?.button;
    if (button !== BUMPER_LEFT && button !== BUMPER_RIGHT) return;
    bumperAt = now();
    if (bumperTimer !== undefined) view?.clearTimeout(bumperTimer);
    bumperTimer = view?.setTimeout(() => { bumperTimer = undefined; focusOpenTab(doc, dom); }, OPEN_TAB_FOCUS_DELAY_MS) as unknown as number;
  };
  // 3.4.17 (tour 3.4.16 U4: moving along the Library's row still left the open tab behind): Steam's gamepad focus is its
  // .gpfocus class, and a move along a tab row does not always move the DOM focus (no focusin). A tab that takes the
  // class counts as focused too.
  const gamepadFocused = (tab: Element) => tab.classList?.contains("gpfocus") || !!tab.querySelector?.(".gpfocus");
  const handler = (event: Event | { target: Element | null }) => {
    try {
      const target = event.target as Element | null;
      const tab = target?.closest?.(dom.tab!) as Element | null;
      const row = tab?.closest?.(dom.tabRow!) as Element | null;
      if (!tab || !row) return;
      if (now() - bumperAt < BUMPER_QUIET_MS) return;
      if (dom.qamRail && tab.closest(dom.qamRail)) return;
      if (row.closest(".romm-core-page")) return;
      if (timer !== undefined) view?.clearTimeout(timer);
      timer = view?.setTimeout(() => {
        timer = undefined;
        try {
          if (!tab.isConnected || !tab.contains(doc.activeElement) && doc.activeElement !== tab && !gamepadFocused(tab)) return;
          const own = (Array.from(row.querySelectorAll(dom.tab!)) as Element[]).filter(item => item.closest(dom.tabRow!) === row);
          const id = tabToOpen(tabModelFromProps(fiberPropsChain(row, 60)), own.indexOf(tab), own.length, (tab as any).innerText ?? tab.textContent ?? "");
          if (id === undefined) return;
          tabModelFromProps(fiberPropsChain(row, 60))?.show(id);
        } catch { /* Steam's own behaviour stands. */ }
      }, TAB_FOLLOW_DELAY_MS) as unknown as number;
    } catch { /* Steam's own behaviour stands. */ }
  };
  // 3.4.21 (Y0e, the Library's slowness): 3.4.17 watched every class change in the document (a MutationObserver on the
  // body, subtree, attribute "class") to see .gpfocus land on a tab; on the Library every focus move and every cell
  // Steam's virtualized grid re-rendered queued records for it. A tab that takes .gpfocus with no DOM focus is now read
  // at the gamepad button's release, one frame later (Steam's focus class has moved by then): one class lookup per press.
  let frame: number | undefined;
  const released = () => {
    if (frame !== undefined) return;
    const run = () => {
      frame = undefined;
      perfCount("tab-follow");
      try {
        const marked = doc.getElementsByClassName("gpfocus");
        const target = marked.length ? marked[marked.length - 1] as Element : null;
        if (target && target.closest?.(dom.tab!)) handler({ target });
      } catch { /* Steam's own behaviour stands. */ }
    };
    try { frame = (view as any)?.requestAnimationFrame ? (view as any).requestAnimationFrame(run) : (run(), undefined); } catch { frame = undefined; }
  };
  try { doc.addEventListener("focusin", handler, true); doc.addEventListener("vgp_onbuttondown", bumper, true); doc.addEventListener("vgp_onbuttonup", released, true); } catch { return () => {}; }
  return () => {
    try { if (frame !== undefined) (view as any)?.cancelAnimationFrame?.(frame); } catch { /* Gone. */ }
    try { doc.removeEventListener("focusin", handler, true); doc.removeEventListener("vgp_onbuttondown", bumper, true); doc.removeEventListener("vgp_onbuttonup", released, true); } catch { /* Gone. */ }
    if (timer !== undefined) view?.clearTimeout(timer);
    if (bumperTimer !== undefined) view?.clearTimeout(bumperTimer);
  };
}
