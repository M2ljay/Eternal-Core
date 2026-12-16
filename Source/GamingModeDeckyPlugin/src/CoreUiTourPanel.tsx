import { DFL, SP_REACT as React, toaster } from "./decky";
import { core3420Copy } from "./core3420Locale";
import { coreDrawsToasts } from "./coreFoldRuntime";
import { call } from "./controlBackend";
import { CORE, CORE_FOCUS, CORE_RADII, coreAlpha, coreFocus, corePrimaryCss } from "./corePalette";
import { RESULTS_LAYOUT, RESULTS_MARGIN_PX, nextResultsMaxHeight, resultsFits } from "./coreUiTourFit";
import { CoreStars } from "./CoreStars";
import { coreUiSnapshotControl } from "./coreUiSnapshot";
import { steamUiDocuments, popupDocuments, CORE_UI_CLASS_MAPS_KEY, scrollParent, screenTwoGoal } from "./coreUi";
import { targetSelectors, resolveTemplate, CORE_OWN_DIALOG_ATTRIBUTE, type CoreUiMaps } from "./coreUiStyles";
import { AVATAR_DL_ATTRIBUTE, AVATAR_DL_PAUSED_ATTRIBUTE } from "./coreAvatarRing";
import { downloadCount } from "./coreBrief";
import { mainPath } from "./coreConfiguratorReturn";
import { screensaverSettingsStore, screensaverActive, dismissScreensaver, clientSettingWriter } from "./circlesScreensaver";
import { markTourRunning, clearTourRunning, createKeepAlive } from "./coreTourGuard";
import { holdScreensaver, releaseScreensaver, releaseStaleHold, type ScreensaverHold } from "./coreTourAwake";
import { homePage, setHomePage, type HomePage } from "./coreHomePages";
import { availableHomeTabs, homeTabModel, APPS_ID, FAVORITES_ID, ACHIEVEMENTS_ID, RECENTS_ID, CLUB_TAB_ID, CONSOLE_PAGE_TABS } from "./coreHomeTabs";
import { coreHomeCopy, recentsLabel } from "./coreHomeLocale";
import { managedPluginId } from "./coreLabels";
import { hubCopy, openSettingsLink, settingsPageShownLink } from "./dashboardSections";
import { requestQuickPane } from "./coreQuickPanel";
import { belowLastCapture, lowerInWindow, walkInView, perfSummary, type FocusWalker, type WalkMode, type PerfProbe, type WalkStep, type SettingsSyncSample, type SETTINGS_SYNC } from "./coreUiTour";
import { AB_KIND_VARIANTS, abVerdict, applyStyleVariant, bisectNext, coreSheetText, restoreStyleVariant, sheetGroups, sheetStats } from "./coreStyleAb";
import { attributeLongTasks, perfDelta, perfSnapshot, perfSpanList, perfSpans, type PerfCounters } from "./corePerf";
import { overlapsGap } from "./core3506";
import { longestCoreSpan3428 } from "./core3428Perf"; // 3.4.28 (AW7/AX1)
import { followOpenTab } from "./coreTabFollow";
import { tourSkippedWord } from "./coreUiTourLocale";
// 3.5.2 milestone 1: the Steam menu walk, the baseline's first Home and Media's reader state.
import { BOOT_CUE_KEY, HOME_FIRST_KEY, MEDIA_STATE_ATTRIBUTE, menuVisibleSpan, walkMenuDown, type BootTimes, type MenuWalk } from "./core3502M1";
import { currentCoreQamTabId, currentHomeTabId, currentJarvisTabId, setDeckyTabTourReveal } from "./deckyNativeTabPreference";
import { coreUiTourCopy, fill, type TourCopy } from "./coreUiTourLocale";
import { installCoreUpdatePrompt } from "./coreUpdatePrompt";
import { getQamLayoutPreferences } from "./qamLayoutRuntime";
import { readLaunchProbe, readWarpReport, LAUNCH_ROOT_ID } from "./coreLaunchScreen";
import { loadCostReport } from "./coreLoadCost";
import { baselineOf, inGameTourWords, pickRecentInstalled, INGAME_TOUR_CONTROL_KEY, type InGameTour } from "./coreUiTour";
import { hideSwatch, showSwatch, tourColourProbe, tourHdrState } from "./core3507HdrRuntime"; // 3.5.7 (HDR palette)
import { runTour, pickCollectorRom, qamRailVerdict, tabModelFromProps, tabListFromProps, fiberPropsChain, toastOnScreen, TOAST_SHOWN_MS, collectorTabModel, COLLECTOR_TAB_BAR, type TourTabModel, type TourDeps, type TourSummary, type PageStatus, type SurfaceKind } from "./coreUiTour";

// 3.5.2: the load cost so far, or null (never a reason for the tour not to finish).
function safeLoadCost(): unknown { try { return loadCostReport() ?? null; } catch { return null; } }

// Eternal Core: the UI Tour's Steam half (coreUiTour.ts holds the logic; docs/eternal/CORE-UI.md, "UI Tour").
// - UiTourRow: Quick Access > Core > System > Run UI Tour.
// - The progress panel: a small floating Core panel at the top right of Big Picture's window, hidden for every capture
//   (the PNG never shows it, as the snapshot toast never shows in its PNG).
// - Input: while a tour runs every controller button is swallowed; B (and Escape on a keyboard) cancels.
// - The results page: counts per status and every page with its status chip, Open folder, Close; plus one toast.
const { ButtonItem, PanelSectionRow, Navigation, showModal, ModalRoot, Focusable, DialogButton } = DFL as any;

const BUTTON_CANCEL = 2;
const OVERLAY_ATTRIBUTE = "data-core-ui-tour";
let running = false;

export function UiTourRow({ locale }: { locale: string }) {
  const text = coreUiTourCopy(locale);
  const pending = React.useSyncExternalStore(subscribePending, () => pendingTour, () => pendingTour);
  if (!coreUiSnapshotControl.available()) return null;
  return (
    <>
      {pending ? <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" description={fill(text.reloaded, { title: pending.title || pending.key })} onClick={() => void resumeUiTour(locale)}>{text.resume}</ButtonItem>
      </PanelSectionRow> : null}
      <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" description={text.runHint} onClick={() => void startUiTour(locale)}>{text.run}</ButtonItem>
      </PanelSectionRow>
      {/* 3.4.24 (AD17): the in-game pass, only on request (it launches a game and leaves it running). */}
      <PanelSectionRow>
        <ButtonItem bottomSeparator="none" layout="below" description={inGameTourWords(locale).hint} onClick={() => void startUiTour(locale, undefined, { inGame: true })}>{inGameTourWords(locale).run}</ButtonItem>
      </PanelSectionRow>
    </>
  );
}

// Quick Access > Core > Look through Core's own section state (ControlCenter.tsx hands it over; no import cycle).
let lookSection: { open: () => boolean; set: (open: boolean) => void } | undefined;
export function setUiTourLookSection(control: typeof lookSection) { lookSection = control; }

// ---- A tour Steam's interface reloaded on (ui_tour_recover, at Core's start) ----

export type PendingTour = { run: string; index: number; key: string; title: string; pages: number };
let pendingTour: PendingTour | undefined;
const pendingListeners = new Set<() => void>();
function subscribePending(listener: () => void) { pendingListeners.add(listener); return () => { pendingListeners.delete(listener); }; }
function setPending(next: PendingTour | undefined) { pendingTour = next; for (const listener of [...pendingListeners]) { try { listener(); } catch { /* Gone. */ } } }

// At Core's start (after Steam's interface has settled): a tour that was running when the interface went away is closed
// by the backend (that step Failed, index.json written); one notification offers to resume after that page.
export const RECOVERY_DELAY_MS = 8000;
export function installUiTourRecovery(getLocale: () => string): () => void {
  let alive = true;
  const timer = window.setTimeout(async () => {
    // 3.4.19 (W3): a screensaver hold a reloaded tour left behind goes back to the user's delay.
    try { if (!running) releaseStaleHold(screensaverSettingsStore(), window.localStorage, clientSettingWriter()); } catch { /* Next start. */ }
    const answer = await call<[], any>("ui_tour_recover").catch(() => undefined);
    if (!alive || !answer?.pending || typeof answer.run !== "string") return;
    const pending: PendingTour = { run: answer.run, index: Number(answer.index) || 0, key: String(answer.key ?? ""), title: String(answer.title ?? ""), pages: Number(answer.pages) || 0 };
    setPending(pending);
    if (!answer.fresh) return;
    const text = coreUiTourCopy(getLocale());
    toaster?.toast?.({ title: "Core", body: `${fill(text.reloaded, { title: pending.title || pending.key })} ${text.resume}`,
      onClick: () => void resumeUiTour(getLocale()) });
  }, RECOVERY_DELAY_MS);
  // 3.4.2: after Core updated itself, once per version, a notification offers the tour (coreUpdatePrompt.ts).
  let stopPrompt: () => void = () => {};
  try { stopPrompt = installUiTourUpdatePrompt(getLocale); } catch (error) { console.warn("[Core UI Tour] update prompt not installed", error); }
  return () => { alive = false; window.clearTimeout(timer); stopPrompt(); };
}
// 3.4.2: after Core updated itself, once per version, a Core notification offers the tour (coreUpdatePrompt.ts).
export function installUiTourUpdatePrompt(getLocale: () => string): () => void {
  return installCoreUpdatePrompt({
    ask: () => call<[], any>("ui_tour_update_prompt"),
    busy: () => running || pendingTour !== undefined,
    notify: (body, onClick) => { toaster?.toast?.({ title: "Core", body, onClick }); },
    startTour: () => { void startUiTour(getLocale()); },
    locale: getLocale,
    schedule: (callback, ms) => window.setTimeout(callback, ms),
    cancel: timer => window.clearTimeout(timer as number),
  });
}

export async function resumeUiTour(locale: string) {
  const pending = pendingTour;
  if (!pending || running) return undefined;
  setPending(undefined);
  return startUiTour(locale, pending.run);
}

// ---- Steam ----

const steamWindow = () => (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance ?? (DFL as any).Router?.WindowStore?.GamepadUIMainWindowInstance;
const menuStore = () => steamWindow()?.MenuStore;
// Big Picture's own documents: what a page step samples.
const docs = () => { try { return steamUiDocuments(window, (DFL as any).Router); } catch { return [window.document]; } };
// Those plus Steam's BrowserView documents (Quick Access, the Steam menu, toasts and context menus each live in one),
// rescanned every second: where the tour looks for a surface, Quick Access's rail, a toast and Home's tab row. 3.3.18 TV:
// without them the rail was never read (the fixed tab list ran instead) and the toast was never seen ("page not
// reached").
const tourPopups = popupDocuments(undefined, undefined, undefined, 1000);
// 3.4.18 (V13: the steam-menu capture showed no focused entry): once the Steam menu is open, the focus goes onto its open
// page's entry (else its first), the way the controller puts it there, so the capture shows the focused row's look.
export const MENU_FOCUS_DELAY_MS = 350;
// 3.4.19 (W3: the 3.4.18 capture still had no focused entry): the DOM focus alone does not give an entry Steam's focus
// class when the menu's window is not the active one. Each pass checks for a focused entry first; the first pass focuses
// the open page's entry (else the first), a later pass sends Steam's own gamepad Down to the menu (its navigation then
// takes the focus, as a controller press would). MENU_FOCUS_PASSES passes, MENU_FOCUS_DELAY_MS apart.
export const MENU_FOCUS_PASSES = 4;
// 3.4.23 (AB6, tour 3.4.22: steam-menu-down timed out, "one Down never reached"): a merged class map holds every client's
// class for a key, "a|b" (the 3.4.22 snapshot: Menu is :is(.s1FCUcjnu-HHPONgHERgk,._23IDiI-F_FxXotrgpY71r8)); the first
// alternative alone named a class this client does not draw, so the Menu was never found and no Down was sent. Every
// alternative now counts.
export function menuMapSelector(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  const list = value.split("|").map(part => part.trim().split(/\s+/).filter(Boolean)).filter(part => part.length).map(part => "." + part.join("."));
  return list.length === 0 ? undefined : list.length === 1 ? list[0] : `:is(${list.join(",")})`;
}
function focusMenuEntrySoon(pass = 0) {
  window.setTimeout(() => {
    try {
      const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
      const cls = (key: string) => menuMapSelector(maps?.mainmenu?.[key]);
      const item = cls("Item");
      if (!item) return;
      for (const doc of lookupDocs()) {
        const menu = cls("Menu") ? doc.querySelector(cls("Menu")!) : null;
        if (!menu || !visibleElement(menu)) continue;
        if (menu.querySelector(`${item}.gpfocus, ${item} .gpfocus, ${item}:has(.gpfocus)`)) return;
        const active = cls("Active") ? menu.querySelector(`${item}${cls("Active")}`) : null;
        const target = (active ?? menu.querySelector(item)) as HTMLElement | null;
        if (!target) continue;
        if (pass === 0 && typeof target.focus === "function") target.focus();
        else pressDown(doc.activeElement && menu.contains(doc.activeElement) ? doc.activeElement : target);
        break;
      }
    } catch { /* The menu as it opened. */ }
    if (pass + 1 < MENU_FOCUS_PASSES) focusMenuEntrySoon(pass + 1);
  }, MENU_FOCUS_DELAY_MS);
}
// 3.4.22 (Z19): the Steam menu with an entry focused after one Down (Steam's own gamepad Down on the focused entry, after
// focusMenuEntrySoon has put the focus on the open page's entry). menuDownDone: the Down was sent a moment ago.
let menuDownAt = 0;
export const MENU_DOWN_SETTLE_MS = 300;
function menuDownSoon() {
  menuDownAt = 0;
  window.setTimeout(() => {
    try {
      const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
      const cls = (key: string) => menuMapSelector(maps?.mainmenu?.[key]);
      const item = cls("Item");
      for (const doc of lookupDocs()) {
        const menu = cls("Menu") ? doc.querySelector(cls("Menu")!) : null;
        if (!menu || !visibleElement(menu)) continue;
        const focused = menu.querySelector(".gpfocus") ?? (doc.activeElement && menu.contains(doc.activeElement) ? doc.activeElement : null) ?? (item ? menu.querySelector(item) : null);
        if (!focused) continue;
        pressDown(focused);
        menuDownAt = Date.now();
        break;
      }
    } catch { /* The menu as it is. */ }
  }, MENU_FOCUS_DELAY_MS * (MENU_FOCUS_PASSES + 1));
}
// 3.4.23 (AC14, AB6): the Steam menu's last row focused the way the controller gets there: from the focused row, one
// gamepad Down per row below it (Steam's own navigation scrolls each into view), then the check measures the last row.
let menuLastAt = 0;
export const MENU_LAST_STEP_MS = 70;
function menuLastSoon() {
  menuLastAt = 0;
  window.setTimeout(() => {
    try {
      const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
      const item = menuMapSelector(maps?.mainmenu?.Item), menuSel = menuMapSelector(maps?.mainmenu?.Menu);
      if (!item || !menuSel) return;
      for (const doc of lookupDocs()) {
        const menu = doc.querySelector(menuSel);
        if (!menu || !visibleElement(menu)) continue;
        const items = Array.from(menu.querySelectorAll(item));
        if (!items.length) continue;
        let presses = items.length;
        const step = () => {
          const focused = menu.querySelector(".gpfocus") ?? (doc.activeElement && menu.contains(doc.activeElement) ? doc.activeElement : null) ?? items[0];
          const last = items[items.length - 1];
          if (presses-- <= 0 || last === focused || last.contains(focused) || last.matches?.(".gpfocus") || last.querySelector?.(".gpfocus")) { menuLastAt = Date.now(); return; }
          pressDown(focused);
          window.setTimeout(step, MENU_LAST_STEP_MS);
        };
        step();
        break;
      }
    } catch { /* The menu as it is. */ }
  }, MENU_FOCUS_DELAY_MS * (MENU_FOCUS_PASSES + 1));
}
// 3.5.2 (BF1): Down through every row of the open Steam menu (core3502M1.ts walkMenuDown), from its first row.
async function menuWalk(): Promise<MenuWalk> {
  const maps = (() => { try { const value = (window as any)[Symbol.for("core.ui.classMaps")]; return typeof value === "function" ? value() : value; } catch { return undefined; } })();
  const item = menuMapSelector(maps?.mainmenu?.Item), menuSel = menuMapSelector(maps?.mainmenu?.Menu);
  const none: MenuWalk = { result: "no menu", rows: 0, steps: [], scrolled: 0, overflow: false };
  if (!item || !menuSel) return none;
  for (const doc of lookupDocs()) {
    let menu: any;
    try { menu = doc.querySelector(menuSel); } catch { menu = null; }
    if (!menu || !visibleElement(menu)) continue;
    return walkMenuDown({
      items: () => Array.from(menu.querySelectorAll(item)).filter(visibleElement),
      focused: () => menu.querySelector(".gpfocus") ?? (doc.activeElement && menu.contains(doc.activeElement) ? doc.activeElement : null),
      press: target => pressDown(target),
      wait: ms => new Promise<void>(resolve => window.setTimeout(resolve, ms)),
      label: node => String(node?.textContent ?? "").replace(/\s+/g, " ").trim(),
      focusFirst: row => { try { row.focus?.(); } catch { /* From where it is. */ } },
      area: () => { try { const r = menu.getBoundingClientRect(); return menuVisibleSpan({ top: r.top, bottom: r.bottom }, Number(doc.defaultView?.innerHeight) || 0); } catch { return undefined; } },
      scroll: () => ({ top: Number(menu.scrollTop) || 0, overflow: Number(menu.scrollHeight) > Number(menu.clientHeight) + 1 }),
    });
  }
  return none;
}
// 3.5.2 (milestone 1): Core's Home on screen (its screen one), and Media's reader state.
function homeReady(): boolean {
  for (const doc of docs()) { try { const one = doc.querySelector("[data-core-home-one]"); if (one && visibleElement(one)) return true; } catch { /* Next window. */ } }
  return false;
}
function mediaState(): string | undefined {
  for (const doc of docs()) { try { const state = doc.documentElement.getAttribute(MEDIA_STATE_ATTRIBUTE); if (state) return state; } catch { /* Next window. */ } }
  return undefined;
}
const lookupDocs = () => { try { return steamUiDocuments(window, (DFL as any).Router, tourPopups); } catch { return docs(); } };
const deckyState = () => (window as any).DeckyPluginLoader?.deckyState;
// The class maps Core UI resolved on this client (coreUi.ts publishes them for cooperating plugins).
function maps(): CoreUiMaps {
  try { return ((window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}) as CoreUiMaps; } catch { return {} as CoreUiMaps; }
}
const selectors = (target: string): string[] => { try { return targetSelectors(maps(), target, true); } catch { return []; } };
function visibleElement(element: any): boolean {
  try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; }
}
function first(list: string[], within?: any[]): any {
  for (const doc of within ?? lookupDocs()) for (const selector of list) {
    try { const found = Array.from(doc.querySelectorAll(selector)).find(visibleElement); if (found) return found; } catch { /* Next. */ }
  }
  return undefined;
}
// The props of an element's React fiber and its ancestors (nearest first), from React's current tree: where Steam's
// tabbed page keeps its tabs (fiberPropsChain; the plain walk read every other commit's props, 3.3.18 TV).
const fiberChain = (element: any, limit = 40): any[] => fiberPropsChain(element, limit);
// Steam's own label for a tab whose title is a localization token ("#LibraryTab_AllGames"); undefined when Steam lacks it
// (the tour then shows a readable name, coreUiTour.ts tabTitle).
const steamLocalize = (token: string): string | undefined => {
  const host = window as any;
  const manager = host.LocalizationManager;
  const text = typeof manager?.LocalizeString === "function" ? manager.LocalizeString(token) : typeof host.LocalizeString === "function" ? host.LocalizeString(token) : undefined;
  return typeof text === "string" && text && text !== token && !text.startsWith("#") ? text : undefined;
};
// A tab row's model, never its elements: Home's from Core Home (Steam's setActiveTab); the Library's and a game page's
// from their tabbed page's props (onShowTab); Quick Access's tab ids from its rail, opened through Steam's MenuStore.
function tabModel(scope: "home" | "library" | "game" | "qam"): TourTabModel | undefined {
  if (scope === "home") {
    const model = homeTabModel();
    if (model) return { tabs: model.ids.map((id, i) => ({ id, title: model.titles[i] ?? id })), active: () => homeTabModel()?.active,
      show: id => { model.show(id); window.setTimeout(() => { try { followOpenTab(docs()); } catch { /* Focus stays. */ } }, 150); } };
    // Not recorded (yet): Steam's tabbed page itself, above the content of Home's active tab (Core Home marks it with
    // data-core-home-tab; display: contents, so it has no box of its own), read from React's current tree.
    for (const doc of docs()) {
      let content: any;
      try { content = doc.querySelector("[data-core-home-tab]"); } catch { content = undefined; }
      const found = content ? tabModelFromProps(fiberChain(content, 60), steamLocalize) : undefined;
      if (found) return found;
    }
    return undefined;
  }
  if (scope === "qam") {
    const rail = first(selectors("qamRail"));
    const tabs = rail ? tabListFromProps(fiberChain(rail), steamLocalize).filter(tab => Number.isFinite(Number(tab.id))) : [];
    if (!tabs.length) return undefined;
    return { tabs, active: () => { const tab = menuStore()?.GetQuickAccessTab?.(); return tab === undefined ? undefined : String(tab); },
      show: id => { const store = menuStore(); if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(Number(id)); } };
  }
  const page = scope === "library" ? first(selectors("library")) : first([...selectors("gameScreenTwo"), ...selectors("collectorRomPage")]);
  if (!page) return scope === "game" ? collectorTabModel(collectorTabBar()) : undefined;
  let row: any;
  for (const selector of selectors("libraryTabRow")) { try { row = Array.from(page.querySelectorAll(selector)).find(visibleElement); } catch { row = undefined; } if (row) break; }
  const steam = row ? tabModelFromProps(fiberChain(row), steamLocalize) : undefined;
  // 3.4.16 (G1): the focus follows a tab the tour opened (when it sits in that row), as it follows L1 / R1, so a capture
  // never shows the focus plate on one tab and the open tab's line on another.
  if (steam) { const show = steam.show; steam.show = id => { show(id); window.setTimeout(() => { try { followOpenTab(docs()); } catch { /* Focus stays. */ } }, 150); }; }
  // 3.4.6 (queue 6): a ROM's page has The Collector's own tab row, read from the page.
  return steam ?? (scope === "game" ? collectorTabModel(collectorTabBar()) : undefined);
}
// 3.4.6: The Collector's tab row on a ROM's page (coreUiTour.ts collectorTabModel).
function collectorTabBar(): any {
  return first([COLLECTOR_TAB_BAR]);
}
// The open surface a menu step settles on: every visible root of it, in whichever window holds it.
const SURFACE_TARGETS: Record<SurfaceKind, string> = { menu: "menu", context: "context", qam: "qamMenu", toast: "toast" };
function surface(kind: SurfaceKind): any[] {
  const out: any[] = [];
  const list = selectors(SURFACE_TARGETS[kind]);
  for (const doc of lookupDocs()) for (const selector of list) {
    try { for (const found of Array.from(doc.querySelectorAll(selector)).slice(0, 8)) if (visibleElement(found) && !out.some(root => root.contains?.(found))) out.push(found); } catch { /* Next. */ }
  }
  return out.slice(0, 8);
}
// 3.4.0: a game page's tab row and its content (screen two), brought into view by scrolling its page (never a focus or a
// click), and whether the row is in the upper half of its window (the content under it on screen).
function gameTabRow(): any {
  const page = first([...selectors("gameScreenTwo"), ...selectors("collectorRomPage")]);
  if (page) for (const selector of selectors("libraryTabRow")) { try { const row = Array.from(page.querySelectorAll(selector)).find(visibleElement); if (row) return row; } catch { /* Next. */ } }
  return collectorTabBar();
}
// 3.4.6 (queue 6): with no tab row drawn yet, the game page is scrolled down to screen two (a ROM's page draws The
// Collector's row there): the page's scroller moves by most of a screen per look, never by focus or a press.
function scrollPageDown(): void {
  const rom = first(selectors("collectorRomPage"));
  if (rom) { try { rom.scrollIntoView?.({ block: "start", inline: "nearest", behavior: "auto" }); } catch { /* Left where it is. */ } return; }
  const page = first(selectors("gameScreenTwo"));
  const view = page?.ownerDocument?.defaultView ?? window;
  for (let node = page; node; node = node.parentElement) {
    try {
      const overflow = view.getComputedStyle(node).overflowY;
      if (/auto|scroll/.test(overflow) && node.scrollHeight > node.clientHeight + 1) { node.scrollTop = Math.min(node.scrollHeight, node.scrollTop + Math.round(node.clientHeight * 0.8)); return; }
    } catch { return; }
  }
}
// 3.4.3: Home's (and the Consoles page's) tab row: Steam's tabbed page above Core's tab content (data-core-home-tab).
function homeTabRow(): any {
  for (const doc of docs()) {
    let content: any;
    try { content = doc.querySelector("[data-core-home-tab]"); } catch { content = undefined; }
    if (!content) continue;
    let page: any;
    for (const selector of selectors("homeTabPage")) { try { page = content.closest(selector); } catch { page = undefined; } if (page) break; }
    const scope = page ?? content.parentElement;
    for (const selector of selectors("libraryTabRow")) { try { const row = scope?.querySelector?.(selector); if (row && visibleElement(row)) return row; } catch { /* Next. */ } }
    if (page && visibleElement(page)) return page;
  }
  return undefined;
}
function revealTabs(scope: "game" | "home" = "game"): void {
  const row = scope === "home" ? homeTabRow() : gameTabRow();
  if (!row && scope === "game") { scrollPageDown(); return; }
  // 3.4.13 polish (tour 04: screen one's tiles cut off under the top bar above Recents): Home's screen two is given the
  // room to reach the top first (coreUi.ts screenTwoGoal), so the scroll is never stopped short with screen one half on.
  if (scope === "home" && row) {
    try {
      const doc = row.ownerDocument;
      const one = doc?.querySelector?.("[data-core-home-one]");
      const scroller = one ? scrollParent(one, doc) : undefined;
      let two: any = scroller?.querySelector?.("[data-core-home-two]");
      // The tabbed page around the row (never Home as a whole, which holds screen one too).
      for (const selector of two ? [] : selectors("homeTabPage")) { try { const page = row.closest(selector); if (page && !page.contains(one)) { two = page; break; } } catch { /* Next. */ } }
      two = two ?? row;
      if (scroller && scroller.contains(two)) { scroller.scrollTop = screenTwoGoal(scroller, two); return; }
    } catch { /* The row's own scroll below. */ }
  }
  try { row?.scrollIntoView?.({ block: "start", inline: "nearest", behavior: "auto" }); } catch { /* Left where it is. */ }
}
function tabsInView(scope: "game" | "home" = "game"): boolean {
  const row = scope === "home" ? homeTabRow() : gameTabRow();
  if (!row) return false;
  try {
    const r = row.getBoundingClientRect(), height = Number(row.ownerDocument?.defaultView?.innerHeight) || 0;
    return r.bottom > 0 && (!(height > 0) || r.top < height * 0.5);
  } catch { return false; }
}
// 3.4.0: the toast carrying `text` on screen in its own window (Steam's toast window is a BrowserView document of its own).
// 3.4.2 (3.4.1 TV, snapshot 144910: Steam's card held the test toast's text at opacity 0): the notifications plugin replaces
// Steam's pop-ups with its own and hides Steam's card. So a toast also counts as shown when any other element that is on
// screen carries its text in any window Core reads (never Quick Access's notification list, which keeps the history).
function onScreen(element: any): boolean {
  try {
    const view = element.ownerDocument?.defaultView;
    const check = (element as any).checkVisibility;
    const visible = typeof check === "function" ? check.call(element, { checkOpacity: true, checkVisibilityCSS: true }) !== false : true;
    return toastOnScreen(element.getBoundingClientRect(), { width: Number(view?.innerWidth) || 0, height: Number(view?.innerHeight) || 0 }, visible, element.ownerDocument?.visibilityState === "hidden");
  } catch { return false; }
}
function toastCards(want: string): any[] {
  const out: any[] = [];
  for (const doc of lookupDocs()) for (const selector of selectors("toast")) {
    try { for (const card of Array.from(doc.querySelectorAll(selector)).slice(0, 8)) if (String((card as any).textContent ?? "").includes(want) && !out.includes(card)) out.push(card); } catch { /* Next. */ }
  }
  return out;
}
// Elements (not in Steam's card, not in Quick Access's history) whose own text holds `want`: walked by text node, bounded.
function replacementToasts(want: string): any[] {
  const out: any[] = [];
  const history = [...selectors("notificationRow"), ...selectors("qamMenu")];
  for (const doc of lookupDocs()) {
    try {
      if (!String(doc.body?.textContent ?? "").includes(want)) continue;
      const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
      let seen = 0;
      for (let node = walker.nextNode(); node && seen < 20000; node = walker.nextNode(), seen++) {
        if (!String(node.nodeValue ?? "").includes(want.slice(0, 24))) continue;
        let element: any = node.parentElement;
        while (element && !String(element.textContent ?? "").includes(want) && element !== doc.body) element = element.parentElement;
        if (!element || element === doc.body) continue;
        if (selectors("toast").some(selector => { try { return !!element.closest(selector); } catch { return false; } })) continue;
        if (history.some(selector => { try { return !!element.closest(selector); } catch { return false; } })) continue;
        if (!out.includes(element)) out.push(element);
        if (out.length >= 4) return out;
      }
    } catch { /* That window closed. */ }
  }
  return out;
}
function toastShown(text: string): boolean {
  const want = String(text ?? "").trim();
  if (!want) return false;
  return toastCards(want).some(onScreen) || replacementToasts(want).some(onScreen);
}
function toastState(text: string): "shown" | "hidden" | "absent" {
  const want = String(text ?? "").trim();
  if (want && toastShown(want)) return "shown";
  return want && toastCards(want).length > 0 ? "hidden" : "absent";
}
// 3.4.3 (3.4.2 TV: Friends, Settings, Performance, Help and Music saved as the Jarvis page): a Quick Access tab is on
// Core's rail unless its rail button is hidden (qamTabVisibility.ts writes display: none on #quickaccess_tab_<id>).
// 3.4.5: the rail model decides (coreUiTour.ts qamRailVerdict): the tab editor's hidden tabs, the ids Core's rail last
// rendered (qam.ts, Symbol.for("core.qam.rail")), then the rail button in any window Core reads.
function qamTabShown(id: number): boolean | undefined {
  let hidden: string[] = [], railKeys: string[] | undefined;
  try { hidden = getQamLayoutPreferences().hidden ?? []; } catch { hidden = []; }
  try {
    const rail = (window as any)[Symbol.for("core.qam.rail")];
    if (rail && Array.isArray(rail.keys) && Date.now() - Number(rail.at ?? 0) < 10 * 60_000) railKeys = rail.keys.map(String);
  } catch { railKeys = undefined; }
  let node: "shown" | "hidden" | "absent" = "absent", railNodes = 0;
  for (const doc of lookupDocs()) {
    try { railNodes += doc.querySelectorAll('[id^="quickaccess_tab_"]').length; } catch { /* Next. */ }
    let found: any;
    try { found = doc.getElementById(`quickaccess_tab_${id}`); } catch { found = null; }
    if (!found || node !== "absent") continue;
    try {
      const style = found.ownerDocument?.defaultView?.getComputedStyle?.(found);
      node = found.style?.getPropertyValue?.("display") === "none" || style?.display === "none" || style?.visibility === "hidden" ? "hidden" : "shown";
    } catch { node = "shown"; }
  }
  return qamRailVerdict(id, { hidden, railKeys, node, railNodes });
}
// The page Quick Access shows is the tab asked for: Core's is the Quick panel, Jarvis's his tab; any other tab must show
// neither (the wrong page those tabs landed on was always Core's or Jarvis's).
function qamPageIs(id: number): boolean | undefined {
  const roots = surface("qam");
  if (!roots.length) return undefined;
  const has = (selector: string) => roots.some(root => { try { const found = root.querySelector(selector); return !!found && visibleElement(found); } catch { return false; } });
  const core = has("[data-core-quick-panel], .ph-controls"), jarvis = has(".core-jarvis.tab"), home = has("[data-core-home-pane]");
  const own = ownQamTabs();
  const coreId = Number.isSafeInteger(own.core) ? own.core! : 0x50484B, jarvisId = Number.isSafeInteger(own.jarvis) ? own.jarvis! : 0x4A5256;
  const homeId = Number.isSafeInteger(own.home) ? own.home! : 0x484D45; // 3.5.4: Core's Home tab
  if (id === coreId) return core;
  if (id === jarvisId) return jarvis;
  if (id === homeId) return home;
  return !core && !jarvis && !home;
}
// 3.4.3 (3.4.2 TV: Downloads and Media saved blank, though both work when opened): their own content, or their empty
// state, is drawn: enough text and boxes in the page's area under the top bar, no loading throbber.
const MEDIA_READY_TILE = 'html[data-core-page="media"] [data-react-nav-root] .Focusable:has(img):not(:has(.Focusable img)):not([data-core-ui-chrome] *)';
function pageReady(page: "media" | "downloads"): boolean {
  for (const doc of docs()) {
    try {
      if (doc.querySelector(`[data-core-${page}-empty]`)) return true;
      // 3.4.12 (3.4.11 tour 30: Media saved blank, image 31 a moment later had the empty state): the text test below
      // fell back to the whole body, where the top bar's clock and the footer's hints alone pass it. Media is ready only
      // with a tile drawn (or its empty state, above).
      if (page === "media") {
        if (Array.from(doc.querySelectorAll(MEDIA_READY_TILE)).some(visibleElement)) return true;
        continue;
      }
      const throbber = Array.from(doc.querySelectorAll('[class*="Throbber"], [class*="LoadingSpinner"], [class*="throbber"]')).some(visibleElement);
      if (throbber) continue;
      const area = doc.querySelector('[class*="ContentFrame"], [class*="MainContent"], [class*="gamepaddialog_ScrollPanel"]') ?? doc.body;
      const text = String((area as any)?.innerText ?? area?.textContent ?? "").replace(/\s+/g, " ").trim();
      const boxes = Array.from(area?.querySelectorAll?.("img, [class*='Item'], [class*='Row'], [class*='Card']") ?? []).filter(visibleElement).length;
      if (text.length >= 24 || boxes >= 2) return true;
    } catch { /* Next window. */ }
  }
  return false;
}
// 3.4.3: the Core Dashboard shows `section` (and `category` on Settings).
// 3.4.17 (G8): Quick Access > Core shows this pane (data-core-quick-panel, ControlCenter.tsx / CoreUsage.tsx).
function quickPaneShows(pane: string): boolean {
  for (const doc of lookupDocs()) {
    try { const found = doc.querySelector(`[data-core-quick-panel="${pane}"]`); if (found && visibleElement(found)) return true; } catch { /* Next. */ }
  }
  return false;
}

// 3.4.16 (T1, G4): Steam Settings shows Core's page for `category`: its card (a page of Core's group, or Core's card on a
// Steam page) or its link (Health, Updates, Plugins). No category: any page of Core's group.
function coreSettingsShows(category?: string): boolean {
  const wanted = category
    ? [`[data-core-settings-merged="${category}"]`, `[data-core-settings-link="${category}"]`]
    : ["[data-core-settings-merged]", "[data-core-settings-link]"];
  for (const doc of lookupDocs()) {
    try { for (const selector of wanted) { const found = doc.querySelector(selector); if (found && visibleElement(found)) return true; } } catch { /* Next. */ }
  }
  // 3.4.19 (W3): Steam's Controller page carries no Core card: shown when the sidebar's open row names it.
  if (category) { try { if (settingsPageShownLink(category)) return true; } catch { /* Not shown. */ } }
  return false;
}

// 3.4.18 (V23): the controller walk down a page (coreUiTour.ts scrollWalk). The focus moves the way a controller moves it:
// Steam's own gamepad event (vgp_onbuttondown, DIR_DOWN, then its button-up) on the element that has the focus, never a
// scrollTop. The page's scroller is the nearest scrolling box around the focused element. Each step waits for the focus
// to move (up to WALK_STEP_WAIT_MS) and reports how long it took, whether the new focus is on screen, and how far the page
// scrolled. unreached(): the focusable items in that scroller the walk never focused (a trap or a dead end).
export const DIR_DOWN = 10;
export const WALK_STEP_WAIT_MS = 700;
const sleep = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));
function scrollingBox(element: any): any {
  for (let node = element?.parentElement; node; node = node.parentElement) {
    try {
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 4) return node;
    } catch { return undefined; }
  }
  return undefined;
}
function focusedElement(): any {
  for (const doc of lookupDocs()) { try { const found = doc.querySelector(".gpfocus"); if (found && visibleElement(found)) return found; } catch { /* Next. */ } }
  return undefined;
}
// 3.4.25 (AF5): inside the walked scroller, the focus is its own last .gpfocus, or the DOM focus when that is inside it
// (Settings' Notifications rows hold the focus in their dropdown, and Steam's sidebar keeps a .gpfocus of its own, first
// in the document). Outside it: undefined, and the document's first .gpfocus is used as before.
function focusedWithin3425(scroller: any): any {
  try {
    const marked = Array.from(scroller.querySelectorAll(".gpfocus")).filter((node: any) => visibleElement(node)) as any[];
    if (marked.length) return marked[marked.length - 1];
    const active = scroller.ownerDocument?.activeElement;
    if (active && active !== scroller && scroller.contains(active) && visibleElement(active)) return active;
  } catch { /* As before. */ }
  return undefined;
}
function pressDown(target: any) { press(target, DIR_DOWN); }
// 3.4.23 (AB1): the same press in any direction (the style A/B walks back up).
export const DIR_UP = 9;
function press(target: any, button: number) {
  const doc = target?.ownerDocument; const view = doc?.defaultView;
  if (!view) return;
  for (const type of ["vgp_onbuttondown", "vgp_onbuttonup"]) {
    try { target.dispatchEvent(new view.CustomEvent(type, { bubbles: true, cancelable: true, detail: { button, source: 1, is_repeat: false } })); } catch { /* Next. */ }
  }
}
// 3.4.26 (AN2): Steam's Library Filters dialog, as Core marks it (coreLibraryFilters3426.ts).
export const LIBRARY_FILTER_BUTTONS_3426 = [3, 4];
function libraryFiltersShown3426(): boolean {
  for (const doc of lookupDocs()) { try { const dialog = doc.querySelector("[data-core-library-filters]"); if (dialog && visibleElement(dialog)) return true; } catch { /* Next. */ } }
  return false;
}
async function openLibraryFilters3426(): Promise<void> {
  for (const button of LIBRARY_FILTER_BUTTONS_3426) {
    const target = focusedElement();
    if (!target) return;
    press(target, button);
    await sleep(800);
    if (libraryFiltersShown3426()) return;
    const now = focusedElement();
    if (now && now !== target) { press(now, BUTTON_CANCEL); await sleep(500); }
  }
}
function itemLabel(element: any): string {
  try { return String(element.getAttribute?.("aria-label") || element.textContent || element.className || "item").replace(/\s+/g, " ").trim().slice(0, 40); } catch { return "item"; }
}
// 3.4.19 (W2): Settings' content pane (Core's merged cards and Steam's own page), where a "content" walk starts.
function settingsContent(): any {
  const classes = (key: string) => { const value = (maps() as any)?.settings?.[key]; return typeof value === "string" && value ? ["." + value.trim().split(/\s+/).join(".")] : []; };
  const pane = first([...classes("PagedSettingDialog_ContentColumn"), ...classes("PagedSettingsDialog_PageContent")]);
  if (pane) return pane;
  const card = first(["[data-core-settings-merged]", "[data-core-settings-link]", ...selectors("settingsRow")]);
  return card ? scrollingBox(card) ?? card.parentElement : undefined;
}
const FOCUSABLES = ".Focusable, .DialogButton, button, [tabindex]";
function firstFocusableIn(root: any): any {
  try { return Array.from(root.querySelectorAll(FOCUSABLES)).find((element: any) => visibleElement(element) && !element.querySelector?.(".Focusable, .DialogButton, button")); } catch { return undefined; }
}
// 3.4.19 (W2: "focus left the screen" and "scroll jumps" on the Library were measured while Steam's smooth scroll was
// still running): a step is measured once the scroller has held still for two frames (at most WALK_SETTLE_MS).
export const WALK_SETTLE_MS = 450;
// 3.4.20 (X5, tour 3.4.19 Steam Community: "focus left the screen 10x"): Steam's own scroll after a focus move is smooth
// and can start a few frames late; two still frames (32 ms) read "settled" before it began, so a tall Community card was
// measured below the screen it was about to scroll onto. The scroll now counts as settled after WALK_STILL_FRAMES still
// frames, and a focused item still out of view is waited for (WALK_VIEW_WAIT_MS) before it counts as having left.
export const WALK_STILL_FRAMES = 6;
export const WALK_VIEW_WAIT_MS = 600;
async function scrollSettled(scroller: any): Promise<void> {
  const began = performance.now();
  let last = Number(scroller.scrollTop) || 0, still = 0;
  while (performance.now() - began < WALK_SETTLE_MS && still < WALK_STILL_FRAMES) {
    await sleep(16);
    const now = Number(scroller.scrollTop) || 0;
    still = Math.abs(now - last) < 0.5 ? still + 1 : 0;
    last = now;
  }
}
async function focusWalker(mode: WalkMode = "page"): Promise<FocusWalker | undefined> {
  let start = focusedElement();
  // 3.4.19 (W2: Settings' walk drove Steam's sidebar, page after page, down to Interface): a "content" walk starts on the
  // content pane's first item; with no content pane found there is no walk (never the sidebar).
  if (mode === "content") {
    const pane = settingsContent();
    if (!pane) return undefined;
    if (!start || !pane.contains(start)) {
      const target = firstFocusableIn(pane);
      if (!target || typeof target.focus !== "function") return undefined;
      try { target.focus(); } catch { return undefined; }
      for (let i = 0; i < 20 && !(focusedElement() && pane.contains(focusedElement())); i++) await sleep(16);
      start = focusedElement();
      if (!start || !pane.contains(start)) return undefined;
    }
  }
  const scroller = start ? scrollingBox(start) : undefined;
  if (!start || !scroller) return undefined;
  const view = scroller.ownerDocument.defaultView;
  const viewport = Number(view?.innerHeight) || 0;
  const visited = new Set<any>([start]);
  let current = start;
  // What the last capture showed reaches down to the scroller's visible bottom (clipped to the window).
  const visibleBottom = () => { try { return Math.min(scroller.getBoundingClientRect().bottom, viewport || Infinity); } catch { return viewport; } };
  const innermost = (): any[] => {
    let all: any[] = [];
    try { all = Array.from(scroller.querySelectorAll(FOCUSABLES)).slice(0, 400); } catch { all = []; }
    return all.filter(element => !visited.has(element) && !element.querySelector?.(".Focusable, .DialogButton, button")
      && !Array.from(visited).some((seen: any) => seen?.contains?.(element) || element.contains?.(seen)));
  };
  // 3.4.23 (AB1): one press (Down for the walk, Up for the style A/B's way back), measured the same way.
  const move = async (button: number): Promise<WalkStep> => {
    const before = Number(scroller.scrollTop) || 0, began = performance.now();
    press(current, button);
    let next = current;
    while (performance.now() - began < WALK_STEP_WAIT_MS) {
      await sleep(16);
      const now = focusedWithin3425(scroller) ?? focusedElement();
      if (now && now !== current) { next = now; break; }
    }
    const ms = performance.now() - began;
    // The scroll that follows the focus, until it holds still.
    await scrollSettled(scroller);
    // A focus that left the scroller (a sidebar, the top bar) ends the walk: it is not followed.
    if (next !== current && !scroller.contains(next)) return { moved: false, ms: 0, inView: true, delta: 0, top: Number(scroller.scrollTop) || 0, atEnd: true };
    const moved = next !== current;
    if (moved) { visited.add(next); current = next; }
    let r = current.getBoundingClientRect?.();
    const seen = (box: any) => !!box && walkInView(box, viewport);
    for (const waitedFrom = performance.now(); moved && !seen(r) && performance.now() - waitedFrom < WALK_VIEW_WAIT_MS;) { await sleep(32); r = current.getBoundingClientRect?.(); }
    const top = Number(scroller.scrollTop) || 0;
    const inView = seen(r);
    return { moved, ms: moved ? ms : 0, inView, ...(!inView && r ? { side: r.top < 0 ? "above" as const : "below" as const, label: itemLabel(current) } : {}), delta: top - before, top,
      atEnd: top >= scroller.scrollHeight - scroller.clientHeight - 1 && !moved };
  };
  return {
    viewport,
    top: () => Number(scroller.scrollTop) || 0,
    step: async () => move(DIR_DOWN),
    stepUp: async () => move(DIR_UP),
    // 3.4.19 (W2): only items never focused AND below the last capture (an item already passed, or one beside the focus
    // in a grid, was on screen and is not unreachable). Items above where the walk began are not counted.
    unreached: () => {
      const bottom = visibleBottom();
      return innermost().filter(element => visibleElement(element) && !!(start.compareDocumentPosition?.(element) & 4)
        && (() => { try { return belowLastCapture(element.getBoundingClientRect().top, bottom); } catch { return false; } })()).map(itemLabel).slice(0, 12);
    },
    // 3.4.19 (W13): focusable items below the row the walk stopped on (their top past the focused item's bottom).
    // 3.5.3 (the 3.5.2 tour's "home-achievements-2: next row not reachable (11 items below the focus)", where the page has
    // two rows and the capture shows nothing under Recent unlocks): only items across the window's width count; an item
    // beside the window (another tab's pane laid out off screen) is no row below the focus.
    lower: () => {
      let floor = Infinity;
      try { const r = current.getBoundingClientRect(); floor = r.bottom; } catch { return 0; }
      const width = Number(view?.innerWidth) || 0;
      return innermost().filter(element => { try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= floor - 1 && lowerInWindow(r, width); } catch { return false; } }).length;
    },
  };
}

// ---- 3.4.23 (AC6): Steam Settings' sidebar walked step by step, then fast (coreUiTour.ts settingsSyncOutcome) ----
// The focus moves the way a controller moves it (Steam's gamepad DIR_DOWN event on the focused row, pressDown); the
// focused row's words and the page's heading (DialogHeader) are read after each step, once the page names the row or
// `stepWaitMs` passed, and once after the fast burst has settled.
function settingsSidebarRows(): any[] {
  const value = (maps() as any)?.settings;
  const item = value?.PagedSettingsDialog_PageListItem ?? value?.PageListItem;
  if (typeof item !== "string" || !item) return [];
  const selector = item.split("|").map((part: string) => "." + part.trim().split(/\s+/).join(".")).join(",");
  for (const doc of lookupDocs()) { try { const rows = Array.from(doc.querySelectorAll(selector)).filter(visibleElement); if (rows.length) return rows; } catch { /* Next. */ } }
  return [];
}
function settingsSyncRead(phase: SettingsSyncSample["phase"]): SettingsSyncSample {
  const rows = settingsSidebarRows();
  const focused = rows.find((row: any) => row.classList?.contains("gpfocus") || row.querySelector?.(".gpfocus"));
  let heading = "";
  for (const doc of lookupDocs()) { try { const found = Array.from(doc.querySelectorAll(".DialogContent_InnerWidth .DialogHeader, .DialogHeader")).find(visibleElement) as any; if (found) { heading = String(found.textContent ?? ""); break; } } catch { /* Next. */ } }
  return { phase, focused: String(focused?.textContent ?? ""), heading };
}
const syncWords = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
async function settingsSidebarSync(plan: typeof SETTINGS_SYNC): Promise<SettingsSyncSample[] | undefined> {
  const rows = settingsSidebarRows();
  if (!rows.length) return undefined;
  let focused = rows.find((row: any) => row.classList?.contains("gpfocus") || row.querySelector?.(".gpfocus"));
  if (!focused) { try { (rows[0] as any).focus?.(); } catch { return undefined; } await sleep(200); focused = settingsSidebarRows().find((row: any) => row.classList?.contains("gpfocus")); }
  if (!focused) return undefined;
  const out: SettingsSyncSample[] = [];
  for (let i = 0; i < plan.steps; i++) {
    const target = focusedElement() ?? focused;
    pressDown(target);
    const began = performance.now();
    let sample = settingsSyncRead("step");
    while (performance.now() - began < plan.stepWaitMs) {
      await sleep(50);
      sample = settingsSyncRead("step");
      const a = syncWords(sample.focused), b = syncWords(sample.heading);
      if (a && b && (a === b || a.includes(b) || b.includes(a))) break;
    }
    out.push(sample);
  }
  for (let i = 0; i < plan.burst; i++) { pressDown(focusedElement() ?? focused); await sleep(plan.burstIntervalMs); }
  await sleep(plan.burstSettleMs);
  out.push(settingsSyncRead("burst"));
  return out;
}

// ---- 3.4.21 (Y0): the frame-timing probe of a walk (coreUiTour.ts perfSummary) ----
// In the window that shows the focused page (Big Picture's, not the plugin's hidden one): requestAnimationFrame deltas,
// PerformanceObserver long tasks (with their attribution), the page's DOM mutations, and Core's own counters
// (corePerf.ts). Paused while a capture is taken: the deltas, long tasks, mutations and Core's work in that time are
// left out. Never throws; a part the window cannot give is simply empty.
// 3.4.23 (AB1): the document whose sheet the style A/B switches: the one holding the focus (Big Picture's window).
function abDoc(): any { return focusedElement()?.ownerDocument ?? lookupDocs().find((doc: any) => (Number(doc?.defaultView?.innerWidth) || 0) > 200) ?? lookupDocs()[0]; }
// 3.4.23 (agent m4/3423-perf): a plugin page's own tab (Awesome Mix's full-screen tabs: role="tablist" > role="tab"), by
// its label or its place, activated through its own handler (Steam's Focusable onActivate), never a click.
function pluginTab(label: string, index: number): boolean {
  for (const doc of lookupDocs()) {
    try {
      const tabs = Array.from(doc.querySelectorAll('[role="tablist"] [role="tab"]')).filter(visibleElement) as any[];
      if (!tabs.length) continue;
      const wanted = tabs.find(tab => String(tab.textContent ?? "").trim().toLowerCase() === label.toLowerCase()) ?? tabs[index];
      if (!wanted) continue;
      for (const props of fiberPropsChain(wanted).slice(0, 6)) {
        if (typeof props?.onActivate === "function") { props.onActivate(); return true; }
        if (typeof props?.onClick === "function") { props.onClick(); return true; }
      }
      wanted.focus?.(); press(wanted, 1);
      return true;
    } catch { /* Next document. */ }
  }
  return false;
}
// 3.4.23 (AC8): the top bar's own search field (off the Search page), for the magnifier check.
function headerSearchInput(): any {
  return first(selectors("header").map(header => `${header} input`));
}
export function startTourPerf(): PerfProbe | undefined {
  const doc: any = focusedElement()?.ownerDocument ?? lookupDocs()[0];
  const view: any = doc?.defaultView;
  if (!view || typeof view.requestAnimationFrame !== "function") return undefined;
  const now = () => Number(view.performance?.now?.() ?? performance.now());
  const deltas: number[] = [], tasks: Array<{ duration: number; by?: string; start: number; abs: number }> = [];
  // 3.4.22 (Z1): Core's handlers are kept as spans while the walk runs (corePerf.ts), so each long task can be split
  // into Core's part and the rest (Steam's own work).
  try { perfSpans(true); } catch { /* No attribution. */ }
  const mutations = { records: 0, added: 0, classes: 0, styles: 0 };
  let paused = false, done = false, last: number | undefined, frame: any, elapsed = 0, since = now();
  let core: PerfCounters = {}, coreFrom = perfSnapshot();
  const gaps: Array<[number, number]> = [];
  let pausedAt = 0;
  // 3.4.28 (AW7/AX1): Core's spans are in absolute time (corePerf.ts), so the walk's start and its paused gaps are too.
  const absNow = () => { try { return (Number(performance.timeOrigin) || 0) + performance.now(); } catch { return Date.now(); } };
  const startedAbs = absNow(), gapsAbs: Array<[number, number]> = [];
  let pausedAbs = 0;
  const tick = (time: number) => {
    if (done) return;
    if (!paused) { if (last !== undefined) deltas.push(time - last); last = time; }
    frame = view.requestAnimationFrame(tick);
  };
  frame = view.requestAnimationFrame(tick);
  const observers: any[] = [];
  for (const host of [view, window as any]) {
    try {
      if (typeof host.PerformanceObserver !== "function" || observers.some(item => item.host === host)) continue;
      const observer = new host.PerformanceObserver((list: any) => {
        for (const entry of list.getEntries()) {
          const by = (entry.attribution ?? []).map((item: any) => [item?.containerType, item?.containerName || item?.containerSrc || item?.containerId, item?.name].filter(Boolean).join(":")).filter(Boolean)[0] || String(entry.name ?? "");
          // The same task can be reported to two windows of one thread: counted once.
          const abs = (Number(host.performance?.timeOrigin) || 0) + (Number(entry.startTime) || 0);
          if (!tasks.some(task => Math.abs(task.abs - abs) < 1 && Math.abs(task.duration - entry.duration) < 1)) tasks.push({ duration: Number(entry.duration) || 0, by, start: Number(entry.startTime) || 0, abs });
        }
      });
      observer.observe({ entryTypes: ["longtask"] });
      observers.push({ host, observer });
    } catch { /* No long tasks from this window. */ }
  }
  let mutationObserver: any;
  try {
    mutationObserver = new view.MutationObserver((records: any[]) => {
      if (paused) return;
      for (const record of records) {
        mutations.records++;
        if (record.type === "childList") mutations.added += record.addedNodes?.length ?? 0;
        else if (record.attributeName === "class") mutations.classes++;
        else if (record.attributeName === "style") mutations.styles++;
      }
    });
    if (doc.body) mutationObserver.observe(doc.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style"] });
  } catch { mutationObserver = undefined; }
  const addCore = () => { const delta = perfDelta(coreFrom, perfSnapshot()); for (const [name, counter] of Object.entries(delta)) { const sum = core[name] ?? (core[name] = { n: 0, ms: 0 }); sum.n += counter.n; sum.ms += counter.ms; } };
  const inGap = (start: number) => gaps.some(([from, to]) => start >= from && start <= to);
  // 3.5.6 (item 5d): a capture's own long task often starts just before the pause and in another window's clock; a task
  // that overlaps a pause in absolute time (core3506.ts overlapsGap) is the capture's, not the page's.
  const captureTask = (task: { abs: number; duration: number }) => overlapsGap(task, gapsAbs);
  const read = () => {
    const running = paused ? 0 : now() - since;
    if (!paused) { addCore(); coreFrom = perfSnapshot(); }
    const kept = tasks.filter(task => !inGap(task.start) && !captureTask(task));
    let split: ReturnType<typeof attributeLongTasks> | undefined;
    try { split = attributeLongTasks(kept.map(task => ({ start: task.abs, duration: task.duration })), perfSpanList()); } catch { split = undefined; }
    let coreTask: { ms: number; by: string } | undefined;
    try { coreTask = longestCoreSpan3428(perfSpanList(), startedAbs, gapsAbs); } catch { coreTask = undefined; }
    return perfSummary({ elapsedMs: elapsed + running, deltas, longTasks: kept, mutations, core, longTaskSplit: split, coreTask });
  };
  return {
    read,
    pause: () => { if (paused || done) return; addCore(); elapsed += now() - since; paused = true; pausedAt = now(); pausedAbs = absNow(); last = undefined; },
    resume: () => { if (!paused || done) return; gaps.push([pausedAt, now()]); gapsAbs.push([pausedAbs, absNow()]); paused = false; since = now(); coreFrom = perfSnapshot(); },
    stop: () => {
      if (done) return undefined;
      const result = read();
      done = true;
      try { view.cancelAnimationFrame(frame); } catch { /* Gone. */ }
      for (const { observer } of observers) { try { observer.disconnect(); } catch { /* Gone. */ } }
      try { mutationObserver?.disconnect(); } catch { /* Gone. */ }
      try { perfSpans(false); } catch { /* Nothing kept. */ }
      return result;
    },
  };
}

// 3.4.20: what Steam's downloads do now, from the marks the avatar ring writes (coreAvatarRing.ts) and Steam's queue.
function downloadState(): "active" | "paused" | "queued" | "idle" {
  for (const doc of lookupDocs()) {
    try {
      const root = doc.documentElement;
      if (root?.hasAttribute(AVATAR_DL_ATTRIBUTE)) return root.hasAttribute(AVATAR_DL_PAUSED_ATTRIBUTE) ? "paused" : "active";
    } catch { /* Next. */ }
  }
  return downloadCount(window) > 0 ? "queued" : "idle";
}
// 3.4.20: unread entries on screen in Quick Access > Notifications (Steam's new-entry mark); undefined when the mark's
// class is not known on this client.
function qamUnread(): number | undefined {
  const mark = resolveTemplate(maps(), "{toasttemplates.NewIndicator}", true);
  if (!mark) return undefined;
  let count = 0;
  for (const root of surface("qam")) { try { count += Array.from(root.querySelectorAll(mark)).filter(visibleElement).length; } catch { /* Next. */ } }
  return count;
}
function searchInput(): any {
  return first(['[data-react-nav-root] input[type="search"]', '[data-react-nav-root] input[type="text"]', 'input[type="search"]']);
}
function overviews(): any[] {
  try { const all = (window as any).appStore?.allApps; return Array.isArray(all) ? all : []; } catch { return []; }
}
const SHORTCUT_TYPE = 1073741824;
// 3.4.5: a ROM from The Collector (by its launcher or its collections), never just any non-Steam shortcut.
function collectorRom(): number | undefined {
  const collections: Array<{ name: string; ids: number[] }> = [];
  try {
    for (const collection of ((window as any).collectionStore?.userCollections ?? []).slice(0, 400)) {
      const apps: any = collection?.allApps ?? collection?.apps, ids: number[] = [];
      const add = (value: any, key?: any) => { const id = Number(value?.appid ?? key ?? value); if (Number.isFinite(id) && id > 0) ids.push(id); };
      if (apps instanceof Map) apps.forEach((value: any, key: any) => add(value, key));
      else if (Array.isArray(apps) || apps instanceof Set) apps.forEach((value: any) => add(value));
      collections.push({ name: String(collection?.displayName ?? collection?.strName ?? collection?.m_strName ?? ""), ids });
    }
  } catch { /* By launcher only. */ }
  const details = (window as any).appDetailsStore;
  return pickCollectorRom(overviews(), collections, appid => { try { return details?.GetAppDetails?.(appid)?.strShortcutExe; } catch { return undefined; } });
}
function lastPlayed(type: number): number | undefined {
  let best: { appid: number; played: number } | undefined;
  for (const app of overviews().slice(0, 20000)) {
    const appid = Number(app?.appid), played = Number(app?.rt_last_time_played ?? 0) || 0;
    if (!Number.isFinite(appid) || appid <= 0 || app?.app_type !== type) continue;
    if (type === 1 && appid > 0x7fffffff) continue;
    if (!best || played > best.played) best = { appid, played };
  }
  return best?.appid;
}
// A page's tabs as Core Home composes them (3.4.3): Home's Favorites and Achievements (always there) and any registered tab
// that is not the Club; the Consoles page's Recents and Club.
function homeTabList(locale: string, page: "home" | "consoles" = "home"): Array<{ key: string; title: string; id: string }> {
  const out: Array<{ key: string; title: string; id: string }> = [];
  if (page === "consoles") {
    try { out.push({ key: "recents", title: recentsLabel(locale), id: RECENTS_ID }); } catch { /* The Club below. */ }
    try { const club = availableHomeTabs().find(tab => tab.id === CLUB_TAB_ID); if (club) out.push({ key: "club", title: typeof club.label === "function" ? club.label(locale) : String(club.label ?? club.id), id: CLUB_TAB_ID }); } catch { /* Recents only. */ }
    return out;
  }
  try { const text = coreHomeCopy(locale); out.push({ key: "favorites", title: text.favorites, id: FAVORITES_ID }, { key: "achievements", title: text.achievements, id: ACHIEVEMENTS_ID }); } catch { /* The registered ones. */ }
  try {
    for (const tab of availableHomeTabs()) {
      if (CONSOLE_PAGE_TABS.has(String(tab.id))) continue;
      const title = typeof tab.label === "function" ? tab.label(locale) : String(tab.label ?? tab.id);
      const key = tab.id === FAVORITES_ID ? "favorites" : tab.id === ACHIEVEMENTS_ID ? "achievements" : tab.id === APPS_ID ? "apps" : String(tab.id).replace(/^Core/, "");
      if (!out.some(item => item.id === tab.id)) out.push({ key, title, id: String(tab.id) });
    }
  } catch { /* What there is. */ }
  return out;
}
// Core's and Jarvis's Quick Access tab ids: through the Shortcuts bridge each carries the id Shortcuts gave it
// (`__shortcutsPlugin` in Decky's tabs hook), else Core's own.
function ownQamTabs(): { core?: number; jarvis?: number; home?: number } {
  return { core: (() => { try { return currentCoreQamTabId(); } catch { return undefined; } })(), jarvis: (() => { try { return currentJarvisTabId(); } catch { return undefined; } })(),
    home: (() => { try { return currentHomeTabId(); } catch { return undefined; } })() };
}
// Escape only in the window that holds a context menu (the power menu): Escape on Big Picture's page itself would be a
// Back.
function escapeMenus() {
  const menus = selectors("context");
  for (const doc of docs()) {
    if (!first(menus, [doc])) continue;
    try {
      const target = doc.activeElement ?? doc.body;
      target?.dispatchEvent(new (doc.defaultView?.KeyboardEvent ?? KeyboardEvent)("keydown", { key: "Escape", code: "Escape", keyCode: 27, bubbles: true, cancelable: true }));
    } catch { /* That window closed. */ }
  }
}

// ---- The progress panel ----

// The panel goes into Big Picture's own window (the plugin's window is Steam's hidden 1 x 1 SharedJSContext).
function bigPictureDocument(): Document {
  try { const doc = steamWindow()?.BrowserWindow?.document ?? steamWindow()?.m_BrowserWindow?.document; if (doc?.body) return doc; } catch { /* Below. */ }
  return window.document;
}
function createOverlay(text: TourCopy) {
  const doc = bigPictureDocument();
  const view: any = doc.defaultView ?? window;
  const panel = doc.createElement("div");
  panel.setAttribute(OVERLAY_ATTRIBUTE, "progress");
  panel.style.cssText = `position:fixed;top:24px;right:24px;z-index:2147483646;min-width:260px;max-width:420px;padding:12px 16px 12px 19px;border-radius:10px;
    background:${CORE.gunmetal};color:${CORE.steel};box-shadow:inset 3px 0 0 ${CORE.crimson};font-size:13.6px;line-height:1.35;pointer-events:none;`;
  const title = doc.createElement("div");
  title.style.cssText = `font-family:var(--core-font-display, inherit);font-size:16px;font-weight:600;color:${CORE.white};`;
  title.textContent = text.running;
  const line = doc.createElement("div");
  line.style.cssText = "margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  const hint = doc.createElement("div");
  hint.style.cssText = `margin-top:6px;font-size:12px;color:${CORE.hint};`;
  hint.textContent = text.cancelHint;
  panel.append(title, line, hint);
  doc.body.appendChild(panel);
  // Two frames of Big Picture's window, each bounded (a hidden window may not draw frames at all).
  const frame = () => new Promise<void>(resolve => { const done = window.setTimeout(resolve, 100); try { view.requestAnimationFrame(() => { window.clearTimeout(done); resolve(); }); } catch { resolve(); } });
  return {
    progress: (done: number, current: string) => { line.textContent = fill(text.progress, { done, title: current }); },
    // Hidden, then two frames and a little more so the compositor has drawn the screen without it.
    hide: async () => { panel.style.visibility = "hidden"; await frame(); await frame(); await new Promise(resolve => window.setTimeout(resolve, 120)); },
    show: () => { panel.style.visibility = "visible"; },
    remove: () => { try { panel.remove(); } catch { /* Gone. */ } },
  };
}

// ---- Input: swallow every button, B cancels ----

function installCancel(onCancel: () => void): () => void {
  const removers: Array<() => void> = [];
  const attach = (doc: Document) => {
    const down = (event: Event) => {
      if (!(event as any).isTrusted) return;
      const button = Number((event as CustomEvent).detail?.button);
      event.preventDefault(); event.stopPropagation();
      if (button === BUTTON_CANCEL) onCancel();
    };
    const up = (event: Event) => { if ((event as any).isTrusted) { event.preventDefault(); event.stopPropagation(); } };
    const key = (event: KeyboardEvent) => {
      if (!event.isTrusted) return;
      event.preventDefault(); event.stopPropagation();
      if (event.key === "Escape" || event.key === "Backspace") onCancel();
    };
    doc.addEventListener("vgp_onbuttondown", down, true);
    doc.addEventListener("vgp_onbuttonup", up, true);
    doc.addEventListener("keydown", key, true);
    removers.push(() => { doc.removeEventListener("vgp_onbuttondown", down, true); doc.removeEventListener("vgp_onbuttonup", up, true); doc.removeEventListener("keydown", key, true); });
  };
  const seen = new Set<Document>();
  const sweep = () => { for (const doc of lookupDocs()) if (!seen.has(doc)) { seen.add(doc); try { attach(doc); } catch { /* Closed. */ } } };
  sweep();
  // Quick Access, the Steam menu and the power menu are windows of their own that appear during the tour.
  const timer = window.setInterval(sweep, 250);
  return () => { window.clearInterval(timer); for (const remove of removers) { try { remove(); } catch { /* Closed. */ } } };
}

// ---- The run ----

// 3.4.24 (AD17): the in-game pass's Steam half. The game launched the way Big Picture's Play does (SteamClient.Apps.RunGame,
// so Warp sees Steam's own launch steps); the overlay's menu through the in-game runtime (coreInGameRuntime.ts
// inGameTourControl). Undefined when the runtime is not there (Core's Steam menu entries are off).
function inGameTourDeps(): InGameTour | undefined {
  const control = (globalThis as any)[INGAME_TOUR_CONTROL_KEY];
  if (!control) return undefined;
  const running = () => { const id = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any)?.Router?.MainRunningAppID ?? 0); return Number.isFinite(id) ? id : 0; };
  return {
    launch: () => {
      const pick = pickRecentInstalled(overviews());
      if (!pick) return undefined;
      try { (window as any).SteamClient.Apps.RunGame(String(pick.appid), "", -1, 100); } catch { return undefined; }
      return pick;
    },
    runningApp: running,
    warp: () => readWarpReport(),
    // Warp is drawn in Big Picture's own window (coreFoldRuntime.ts mainDoc), looked for in every document the tour reads.
    warpVisible: () => lookupDocs().some(doc => { try { const el = doc.getElementById(LAUNCH_ROOT_ID); return !!el && !el.classList.contains("core-ls-aside"); } catch { return false; } }),
    openMenu: () => control.openMenu(),
    focusRow: key => control.focusRow(key),
    state: () => control.state(),
    closeMenu: () => control.closeMenu(),
    // 3.4.26 (AN9): the overlay's documents, the rail's Down, Quick Access and its scroll, the in-game snapshot.
    ...(typeof control.overlay === "function" ? { overlay: () => control.overlay(), railDown: () => control.railDown(), openQuickAccess: () => control.openQuickAccess(),
      qamScroll: () => control.qamScroll(), snapshot: (why: string) => control.snapshot(why) } : {}),
    // 3.5.1 (stream C, BE3, BF2): Controller settings reached the controller's way; the Walkthrough hand-off's dry run.
    ...(typeof control.focusRowWalk === "function" ? { focusRowWalk: (key: string) => control.focusRowWalk(key) } : {}),
    ...(typeof control.webHandoffDryRun === "function" ? { webHandoffDryRun: () => control.webHandoffDryRun() } : {}),
    ...(typeof control.menuWalk === "function" ? { menuWalk: () => control.menuWalk() } : {}),
    ...(typeof control.handoffDryRun === "function" ? { handoffDryRun: () => control.handoffDryRun() } : {}),
    ...(typeof control.perfOverlayOn === "function" ? { perfOverlayOn: () => control.perfOverlayOn(), perfOverlayRestore: () => control.perfOverlayRestore() } : {}),
    // 3.5.7 (item 2): the FPS and Compact captures (3.5.6 added the step but never handed it over, so neither was taken).
    ...(typeof control.perfOverlayMode === "function" ? { perfOverlayMode: (level: "fps" | "compact" | "full") => control.perfOverlayMode(level) } : {}),
    // 3.5.7 (HDR palette): Core's crimson swatch in the overlay's Steam menu window (core3507HdrRuntime.ts).
    ...(typeof control.docs === "function" ? { crimsonSwatch: { show: () => showSwatch(control.docs() ?? []), hide: () => hideSwatch() } } : {}),
    // 3.5.8 (in-game bug 1): the real Walkthrough, watched, and the way back.
    ...(typeof control.walkthroughLive === "function" ? { walkthroughLive: () => control.walkthroughLive(), webBack: () => control.webBack() } : {}),
    // 3.5.8 (Tour safety): the pass closes the game it launched with Steam's own Exit Game (the patched TerminateApp tells
    // the agent, as when the user chooses Exit Game, gameExit.ts).
    exitGame: appid => {
      const apps = (window as any).SteamClient?.Apps;
      if (typeof apps?.TerminateApp !== "function") return false;
      try { apps.TerminateApp(String(appid), false); return true; } catch { return false; }
    },
  };
}

export async function startUiTour(locale: string, resumeRun?: string, options?: { inGame?: boolean }): Promise<TourSummary | undefined> {
  const text = coreUiTourCopy(locale);
  if (running) { toaster?.toast?.({ title: "Core", body: text.busy }); return undefined; }
  running = true;
  let cancelled = false;
  let overlay: ReturnType<typeof createOverlay> | undefined;
  let stopCancel: (() => void) | undefined;
  // 3.4.19 (W3): Steam's screensaver is held off while the tour runs (coreTourAwake.ts).
  let saver: ScreensaverHold | undefined;
  const storage = (() => { try { return window.localStorage; } catch { return undefined; } })();
  try {
    try { Navigation?.CloseSideMenus?.(); } catch { /* Already closed. */ }
    await new Promise(resolve => window.setTimeout(resolve, 700));
    // Resuming: the backend reopens the run and says which step reloaded Steam's interface (skipped with those before).
    let resume: TourDeps["resume"];
    let resumed: any;
    if (resumeRun) {
      resumed = await call<[string], any>("ui_tour_resume", resumeRun).catch(() => undefined);
      if (!resumed?.ok) { toaster?.toast?.({ title: "Core", body: text.failedStart }); return undefined; }
      resume = { after: Number(resumed.after) || 0, keys: Array.isArray(resumed.keys) ? resumed.keys.map(String) : [] };
    } else setPending(undefined);
    overlay = createOverlay(text);
    stopCancel = installCancel(() => { cancelled = true; });
    try { saver = holdScreensaver(screensaverSettingsStore(), storage, clientSettingWriter()); } catch { saver = undefined; }
    // 3.4.20 (X4): the tour-running flag Core's screensaver checks (cleared in finally; stale after 3 min without a
    // beat if this tour dies), and the keep-alive every step sends (coreTourGuard.ts).
    markTourRunning(Date.now(), storage);
    const keepAlive = createKeepAlive({ now: () => Date.now(), pointer: (dx, dy, buttons) => call<[number, number, string[]], unknown>("core_pointer_input", dx, dy, buttons), storage });
    const steam: TourDeps["steam"] = {
      route: () => mainPath(window),
      navigate: route => Navigation.Navigate(route),
      steamWeb: typeof Navigation?.NavigateToSteamWeb === "function" ? url => Navigation.NavigateToSteamWeb(url) : undefined,
      sideMenu: () => Number(menuStore()?.GetOpenSideMenu?.() ?? 0),
      qamTab: () => { const tab = menuStore()?.GetQuickAccessTab?.(); return Number.isFinite(Number(tab)) ? Number(tab) : undefined; },
      openSteamMenu: () => { const store = menuStore(); if (typeof store?.OpenMainMenu === "function") store.OpenMainMenu(); else Navigation.OpenMainMenu(); focusMenuEntrySoon(); },
      menuDown: () => menuDownSoon(),
      menuDownDone: () => menuDownAt > 0 && Date.now() - menuDownAt >= MENU_DOWN_SETTLE_MS,
      menuLast: () => menuLastSoon(),
      menuLastDone: () => menuLastAt > 0 && Date.now() - menuLastAt >= MENU_DOWN_SETTLE_MS,
      menuWalk: () => menuWalk(),
      bootTimes: () => { const kept = (globalThis as any)[BOOT_CUE_KEY]; return kept && typeof kept === "object" ? kept as BootTimes : undefined; },
      livingTimings: () => call<[], unknown>("core_living_timings"), // 3.5.7
      homeFirstAt: () => { const at = Number((window as any)[HOME_FIRST_KEY]); return Number.isFinite(at) ? at : undefined; },
      baselineFacts: cueAt => call<[number | null], { facts?: unknown }>("core_baseline_facts", cueAt ?? null).then(answer => answer?.facts),
      launchProbe: () => readLaunchProbe(),
      openPowerMenu: typeof Navigation?.OpenPowerMenu === "function" ? () => Navigation.OpenPowerMenu() : undefined,
      openQam: tab => { const store = menuStore(); if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(tab); else Navigation.OpenQuickAccessMenu(tab); },
      closeMenus: () => { try { Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ } },
      escape: escapeMenus,
      homePage: () => homePage(),
      setHomePage: page => setHomePage(page as HomePage),
      homeTabs: page => homeTabList(locale, page),
      qamTabShown,
      // 3.4.17 (G8): Quick Access > Core's Usage pane, through Core's own request (never a click).
      openQuickPane: pane => { if (pane === "usage" || pane === "main" || pane === "players" || pane === "game") requestQuickPane(pane); else if (pane === "search") requestQuickPane(pane); },
      runningGame: () => { const id = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any)?.Router?.MainRunningAppID ?? 0); return Number.isFinite(id) ? id : 0; },
      // 3.4.16 (T1): Steam Settings > Core at a page, through Core's own opener.
      openCoreSettings: category => { openSettingsLink(category); },
      ownQamTabs,
      deckyPlugins: () => {
        const state = deckyState()?.publicState?.();
        const hidden = new Set<string>(Array.isArray(state?.hiddenPlugins) ? state.hiddenPlugins : []);
        return (Array.isArray(state?.plugins) ? state.plugins : []).map((plugin: any) => String(plugin?.name ?? "")).filter((name: string) => name && name !== "Playhub" && !hidden.has(name)
          // 3.4.26 (AM10, tour 3.4.25 89: TabMaster's raw error page): the plugins Core manages (TabMaster: Core owns the
          // Library tabs) are not listed in Quick Access, so the tour does not open them there either.
          && !managedPluginId(name));
      },
      deckyActive: () => { const active = deckyState()?.publicState?.()?.activePlugin; return active?.name ? String(active.name) : undefined; },
      openDeckyPlugin: name => deckyState()?.setActivePlugin?.(name),
      closeDeckyPlugin: () => deckyState()?.closeActivePlugin?.(),
      revealDeckyTab: on => { setDeckyTabTourReveal(on); },
      steamGame: () => lastPlayed(1),
      romGame: () => collectorRom(),
      // 3.4.0: long enough to be captured (TOAST_SHOWN_MS), Core's own toast.
      toast: body => toaster?.toast?.({ title: "Core", body, duration: TOAST_SHOWN_MS }),
      downloadState,
      // 3.4.26 (AN2): the footer's Filter button is X or Y on this client: X first, then Y; whatever else opens is closed
      // with B before the next try (B only when the focus moved into what opened, never on the Library itself).
      openLibraryFilters: () => { void openLibraryFilters3426(); },
      libraryFiltersOpen: () => libraryFiltersShown3426(),
      closeLibraryFilters: () => { const inside = focusedElement(); if (libraryFiltersShown3426() && inside) press(inside, BUTTON_CANCEL); },
      pluginTab,
    };
    const stamp = new Date().toTimeString().slice(0, 8);
    // 3.4.24 (AD17): the in-game pass (never on a resume: a resumed run is the full tour).
    const inGame = options?.inGame && !resumeRun ? inGameTourDeps() : undefined;
    if (options?.inGame && !inGame) { toaster?.toast?.({ title: "Core", body: text.failedStart }); return undefined; }
    const summary = await runTour({
      now: () => Date.now(),
      wait: ms => new Promise(resolve => window.setTimeout(resolve, ms)),
      backend: {
        start: () => resumed ? Promise.resolve(resumed) : call<[], any>("ui_tour_start"),
        step: (run, index, key, title) => call<any[], any>("ui_tour_step", run, index, key, title),
        page: (run, index, key, title, route, snapshot, failure, warning, skipped) => call<any[], any>("ui_tour_page", run, index, key, title, route, snapshot, failure, warning ?? null, skipped ?? null),
        // 3.5.2 (speed): the run also records what loading Core cost this session (coreLoadCost.ts).
        // 3.5.7 (HDR palette): and the HDR state at the end (index.json "hdr").
        finish: (run, wasCancelled) => call<any[], any>("ui_tour_finish", run, wasCancelled, safeLoadCost(), tourHdrState()),
      },
      steam,
      resume,
      dom: {
        docs,
        tabModel,
        visible: targets => !!first(targets.flatMap(selectors)),
        surface,
        look: () => lookSection,
        searchInput,
        revealTabs,
        tabsInView,
        qamPageIs,
        pageReady,
        quickPaneShows,
        coreSettingsShows,
        toastShown,
        toastState,
        toastDrawnByCore: coreDrawsToasts,
        qamUnread,
        focusWalker,
        headerSearchInput,
        // 3.5.2 (milestone 1): Media's reader state, Core's Home drawn.
        mediaState,
        homeReady,
        settingsSidebarSync,
      },
      // 3.4.24 (AD17): the in-game pass reads the game overlay's menu windows too.
      capture: reason => coreUiSnapshotControl.captureNow(reason, inGame ? (globalThis as any)[INGAME_TOUR_CONTROL_KEY]?.docs?.() : undefined) ?? "",
      ...(inGame ? { inGame } : {}),
      // 3.5.7 (HDR palette): Play's colour (and the in-game swatch's) sampled by the screenshot, with the HDR state.
      colourProbe: (_key, snapshot) => tourColourProbe(snapshot, () => inGame ? [...lookupDocs(), ...(((globalThis as any)[INGAME_TOUR_CONTROL_KEY]?.docs?.() as any[]) ?? [])] : lookupDocs(), () => mainPath(window)),
      perf: { start: startTourPerf },
      // 3.4.23 (AB1): the style A/B in the window that shows the Library (Big Picture's).
      styleAb: {
        stats: () => { const text = coreSheetText(abDoc()); return text ? sheetStats(text) : undefined; },
        groups: () => sheetGroups(coreSheetText(abDoc())),
        apply: variant => applyStyleVariant(abDoc(), variant),
        restore: () => { for (const doc of lookupDocs()) restoreStyleVariant(doc); },
        variants: AB_KIND_VARIANTS, verdict: abVerdict, bisectNext,
      },
      keepAlive: () => keepAlive.beat(),
      // 3.4.21 (Y9): woken the way Steam ends a screensaver (Screensaver.ForceScreensaver false), then real input.
      screensaver: { active: screensaverActive, wake: async () => { await dismissScreensaver(); return keepAlive.wake(); } },
      overlay: { progress: (done, current) => overlay?.progress(done, current), hide: () => overlay?.hide() ?? Promise.resolve(), show: () => overlay?.show() },
      cancelled: () => cancelled,
      // The toast's body carries the time: Core's toast filter drops the same title and body within six hours.
      words: { notification: `${text.toast} · ${stamp} · 1`, toast: `${text.toast} · ${stamp}`, steamGame: text.steamGame, romGame: text.romGame, pages: text.pages, dashboard: { ...hubCopy(locale), streaming: core3420Copy(locale).streaming } as any },
      log: line => console.info(line),
    });
    overlay.remove(); overlay = undefined;
    stopCancel(); stopCancel = undefined;
    announce(summary, text);
    showResults(summary, text);
    return summary;
  } catch (error) {
    console.warn("[Core UI Tour] failed", error);
    toaster?.toast?.({ title: "Core", body: text.failedStart });
    return undefined;
  } finally {
    overlay?.remove();
    stopCancel?.();
    try { releaseScreensaver(screensaverSettingsStore(), storage, saver, clientSettingWriter()); } catch { /* Released at the next start. */ }
    clearTourRunning(storage);
    try { setDeckyTabTourReveal(false); } catch { /* Retired again on the next render. */ }
    running = false;
  }
}
export const uiTourRunning = () => running;

function announce(summary: TourSummary, text: TourCopy) {
  if (!summary.ok) { toaster?.toast?.({ title: "Core", body: text.failedStart }); return; }
  const counts = summary.counts ?? { unchanged: 0, changed: 0, new: 0, failed: 0, skipped: 0 };
  const body = summary.cancelled ? fill(text.cancelled, { count: summary.pages?.length ?? 0 }) : fill(text.finished, { changed: counts.changed, failed: counts.failed });
  // The time in the title: the toast filter would drop a second tour's identical line within six hours.
  toaster?.toast?.({ title: `Core · ${new Date().toTimeString().slice(0, 5)}`, body });
}

// ---- The results page ----

// 3.4.13 polish: the results are a Core dialog of their own (Steam's frame cleared, coreUiStyles.ts steam-dialogs,
// CORE_OWN_DIALOG_ATTRIBUTE): black with the Starfield and a gunmetal edge, Core's type, status chips in Core's status
// colours (green unchanged, amber changed, platinum new, crimson failed, hint skipped), a zero count dimmed.
// 3.4.19 (W1, Vonn's photo of the 3.4.18 results: the header and the first rows ran off the top, the buttons crowded the
// bottom, and every row was a big blue-grey box): the dialog fits the 1348 x 758 safe area (coreUiTourFit.ts): the
// header and the chips at the top, the list scrolling inside, Open folder and Close always on screen at the bottom.
// The dialog is measured once drawn and its max-height set so it stays RESULTS_MARGIN_PX clear of both edges, whatever
// Steam's modal does around it. Rows sit on the Starfield (no box at rest); the focused row is the standard's row form
// (the grey plate, the crimson bar in its gutter). The buttons are Core's primary buttons: gunmetal at rest, crimson
// with the short white line only while focused. Every row is a focusable item in one column, and Down from the last row
// reaches the buttons.
const STATUS_TONE: Record<PageStatus, string> = {
  unchanged: CORE.ok,
  changed: CORE.warning,
  new: CORE.steel,
  failed: CORE.crimsonText,
  skipped: CORE.hint,
};
export function chipStyle(status: PageStatus, count?: number): { background: string; color: string; boxShadow: string } {
  const tone = count === 0 ? CORE.hint : STATUS_TONE[status];
  return { background: coreAlpha(tone, count === 0 ? 0.08 : 0.16), color: tone, boxShadow: `inset 0 0 0 1px ${coreAlpha(tone, count === 0 ? 0.3 : 0.55)}` };
}
const L = RESULTS_LAYOUT;
export const resultsCss = `
.core-tour{position:relative;isolation:isolate;display:flex;flex-direction:column;background:${CORE.black};color:${CORE.steel};padding:${L.padTopPx}px ${L.padSidePx}px ${L.padBottomPx}px;width:100%;max-width:100%;min-width:0;max-height:calc(100vh - ${2 * RESULTS_MARGIN_PX}px);box-sizing:border-box;overflow:hidden;border:${L.borderPx}px solid ${CORE.gunmetalRaised};border-radius:${CORE_RADII.panel}px;font-family:"Motiva Sans","Segoe UI",sans-serif;font-size:15px}
.core-tour>canvas{position:absolute;inset:0;z-index:-1;pointer-events:none}
.core-tour h1{flex:none;margin:0 0 ${L.titleGapPx}px;font-family:var(--core-font-display, inherit);font-size:${L.titlePx}px;font-weight:600;line-height:${L.titleLine};color:${CORE.white};text-transform:uppercase;letter-spacing:.14em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-tour .core-tour-sub{flex:none;font-size:${L.subPx}px;line-height:${L.subLine};max-height:${L.subPx * L.subLine * L.subLines}px;color:${CORE.hint};margin-bottom:${L.subGapPx}px;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:${L.subLines};-webkit-box-orient:vertical}
.core-tour .core-tour-counts{flex:none;display:flex;gap:8px;margin-bottom:${L.chipGapPx}px;flex-wrap:nowrap;overflow:hidden}
.core-tour .core-tour-chip{display:inline-flex;flex-shrink:0;align-items:center;height:${L.chipPx}px;padding:0 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;border-radius:${CORE_RADII.small}px;white-space:nowrap}
.core-tour .core-tour-row .core-tour-chip{height:22px;min-width:96px;justify-content:center;box-sizing:border-box}
.core-tour .core-tour-list{display:flex;flex-direction:column;gap:${L.rowGapPx}px;flex:1 1 auto;width:100%;max-width:100%;min-width:0;min-height:0;box-sizing:border-box;overflow-y:auto;overflow-x:hidden;margin-bottom:${L.listGapPx}px;padding:0;scroll-padding:${L.rowPx}px 0;scrollbar-width:none}
.core-tour .core-tour-list::-webkit-scrollbar{display:none}
.core-tour .core-tour-row{display:flex;align-items:center;gap:14px;width:100%;max-width:100%;min-width:0;box-sizing:border-box;flex-shrink:0;min-height:${L.rowPx}px;padding:0 16px 0 ${CORE_FOCUS.gutterPx + 7}px;background:transparent;background-image:none;box-shadow:none;border-radius:${CORE_RADII.control}px;color:${CORE.steel}}
.core-tour .core-tour-row.gpfocus,.core-tour .core-tour-row:focus{${coreFocus("row", { important: true })}}
.core-tour .core-tour-row .core-tour-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px}
.core-tour .core-tour-row .core-tour-why{flex:0 1 auto;min-width:0;font-size:13px;color:${CORE.crimsonText};max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-tour .core-tour-row .core-tour-note{flex:0 1 auto;min-width:0;font-size:13px;color:${CORE.hint};max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.core-tour .core-tour-row .core-tour-score{flex-shrink:0;font-size:13px;font-variant-numeric:tabular-nums;color:${CORE.hint};min-width:52px;text-align:right}
/* 3.4.2 (3.4.1 TV: the two buttons stood one above the other while focus moved sideways, so Down never reached Close):
   one column, laid out and navigated the same way. */
.core-tour .core-tour-actions{display:flex;flex-direction:column;flex:none;align-items:stretch;gap:${L.buttonGapPx}px;max-width:360px}
.core-tour .core-tour-actions .DialogButton{width:100%!important;min-width:0!important;height:${L.buttonPx}px!important;min-height:0!important;margin:0!important;padding:0 16px!important;border:0!important;border-radius:${CORE_RADII.control}px!important;outline:none!important;filter:none!important;font-size:16px!important;font-weight:600!important;transform:none}
${corePrimaryCss(".core-tour .core-tour-actions .DialogButton", [".core-tour .core-tour-actions .DialogButton.gpfocus", ".core-tour .core-tour-actions .DialogButton:focus"])}
`;

function statusWord(status: PageStatus, text: TourCopy) {
  return status === "unchanged" ? text.unchanged : status === "changed" ? text.changed : status === "new" ? text.added : status === "skipped" ? tourSkippedWord(text) : text.failed;
}
export function Chip({ status, text, count }: { status: PageStatus; text: TourCopy; count?: number }) {
  const style = chipStyle(status, count);
  return <span className="core-tour-chip" style={style}>{count !== undefined ? `${statusWord(status, text)} ${count}` : statusWord(status, text)}</span>;
}

function TourResults({ summary, text, closeModal, close }: { summary: TourSummary; text: TourCopy; closeModal?: () => void; close?: () => void }) {
  const [folderLine, setFolderLine] = React.useState<string | undefined>();
  // 3.4.2: B and Close always close it: Steam's closeModal when the modal was given one, else the handle showModal
  // returned (3.4.1 TV: B did nothing on the results window).
  const done = () => { if (closeModal) closeModal(); else close?.(); };
  const counts: Partial<Record<PageStatus, number>> = summary.counts ?? { unchanged: 0, changed: 0, new: 0, failed: 0, skipped: 0 };
  const pages = summary.pages ?? [];
  const openFolder = async () => {
    const answer = await call<[string], any>("ui_tour_open_folder", summary.run ?? "").catch(() => undefined);
    if (!answer?.ok) setFolderLine(text.folderFailed);
  };
  const sub = [summary.folder ?? summary.run ?? "", summary.previous ? fill(text.compared, { run: summary.previous }) : text.firstTour].filter(Boolean).join(" · ");
  // 3.4.19 (W1): measured once drawn (and on every resize): the max-height that keeps the dialog inside the window.
  const box = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => fitResultsDialog(box.current), []);
  return (
    // 3.4.0 TV (3840x2160): a width in vw sized the content past Steam's dialog frame (the frame ended near 69% of the
    // screen, the rows ran to its edge). The content takes the frame's width, never the viewport's.
    <ModalRoot closeModal={done} onCancel={done} style={{ width: "100%", maxWidth: "100%", minWidth: 0, boxSizing: "border-box", padding: 0, background: "transparent", boxShadow: "none" }}>
      <style>{resultsCss}</style>
      <div className="core-tour" ref={box} {...{ [CORE_OWN_DIALOG_ATTRIBUTE]: "ui-tour" }}>
        <CoreStars />
        <h1>{text.title}{summary.cancelled ? ` · ${fill(text.cancelled, { count: pages.length })}` : ""}</h1>
        <div className="core-tour-sub">{sub}</div>
        <div className="core-tour-counts">
          {(["unchanged", "changed", "new", "failed", "skipped"] as PageStatus[]).filter(status => status !== "skipped" || (counts.skipped ?? 0) > 0).map(status => <Chip key={status} status={status} text={text} count={counts[status] ?? 0} />)}
        </div>
        {/* 3.4.21 (Y0): the Library's scroll numbers (frames, long tasks, Core's work), one line per build. */}
        {summary.perf ? <div className="core-tour-sub core-tour-perf">{summary.perf}</div> : null}
        {/* 3.5.2 (milestone 1): the baseline the next builds are compared with. */}
        {baselineOf(summary) ? <div className="core-tour-sub core-tour-perf core-tour-baseline">{baselineOf(summary)}</div> : null}
        {/* 3.5.2 (speed): what loading Core cost (ready, settled, Core ms/s in the first 10 s), one line per build. */}
        {summary.loadCost ? <div className="core-tour-sub core-tour-perf">{summary.loadCost}</div> : null}
        <Focusable className="core-tour-list" flow-children="column" onCancelButton={done}>
          {pages.map(page => (
            <Focusable key={page.key} className="core-tour-row" onActivate={() => undefined} noFocusRing={true}>
              <Chip status={page.status} text={text} />
              <span className="core-tour-name">{page.title || page.key}</span>
              {page.failure ? <span className="core-tour-why">{page.failure}</span> : page.skipped ? <span className="core-tour-note">{`${tourSkippedWord(text)}: ${page.skipped}`}</span> : page.warning ? <span className="core-tour-note">{page.warning}</span> : null}
              <span className="core-tour-score">{typeof page.diffScore === "number" ? `${Math.round(page.diffScore * 1000) / 10}%` : ""}</span>
            </Focusable>
          ))}
        </Focusable>
        {folderLine ? <div className="core-tour-sub">{folderLine}</div> : null}
        <Focusable className="core-tour-actions" flow-children="column" onCancelButton={done}>
          {summary.run ? <DialogButton onClick={() => void openFolder()}>{text.openFolder}</DialogButton> : null}
          <DialogButton onClick={done}>{text.close}</DialogButton>
        </Focusable>
      </div>
    </ModalRoot>
  );
}

// 3.4.19 (W1): the fit, run a few times while Steam's modal settles (its open animation scales it) and on every resize.
// The probe: a dialog that still does not fit after the last pass is logged.
export const RESULTS_FIT_PASSES_MS = [0, 16, 60, 180, 400];
function fitResultsDialog(element: HTMLDivElement | null): () => void {
  if (!element) return () => {};
  const view: any = element.ownerDocument?.defaultView ?? window;
  let current: number | undefined;
  const timers: number[] = [];
  const measure = () => {
    try {
      const r = element.getBoundingClientRect();
      const scale = element.offsetHeight > 0 ? r.height / element.offsetHeight : 1;
      const next = nextResultsMaxHeight(current, { top: r.top, bottom: r.bottom, viewportHeight: Number(view.innerHeight) || 0, scale });
      if (next !== current) { current = next; element.style.maxHeight = `${next}px`; }
    } catch { /* The sheet's own max-height stands. */ }
  };
  for (const ms of RESULTS_FIT_PASSES_MS) timers.push(view.setTimeout(measure, ms));
  timers.push(view.setTimeout(() => {
    try { const r = element.getBoundingClientRect(); if (!resultsFits({ top: r.top, bottom: r.bottom, viewportHeight: Number(view.innerHeight) || 0 })) console.warn("[Core UI Tour] results dialog does not fit", Math.round(r.top), Math.round(r.bottom)); } catch { /* No probe. */ }
  }, 600));
  const resized = () => { current = undefined; measure(); };
  try { view.addEventListener("resize", resized); } catch { /* No resize. */ }
  return () => { for (const timer of timers) { try { view.clearTimeout(timer); } catch { /* Gone. */ } } try { view.removeEventListener("resize", resized); } catch { /* Gone. */ } };
}

function showResults(summary: TourSummary, text: TourCopy) {
  if (!summary.ok || typeof showModal !== "function" || !ModalRoot) return;
  try {
    let handle: any;
    const close = () => { try { handle?.Close?.(); } catch { /* Already closed. */ } };
    handle = showModal(<TourResults summary={summary} text={text} close={close} />);
  } catch (error) { console.warn("[Core UI Tour] results not shown", error); }
}

// Mark IV safety net: the Core check (CoreCheckPanel.tsx) reads Big Picture the same way the tour does.
export const uiTourSteam = { docs, lookupDocs, menuStore, homeTabRow, qamPageIs, ownQamTabs, overviews };
