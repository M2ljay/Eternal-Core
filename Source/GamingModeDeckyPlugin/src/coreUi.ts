// Eternal Core: Core UI, phases 1 and 2 (docs/eternal/CORE-UI.md). Core's own look for Steam Big Picture, built into
// Core's Decky plugin instead of a CSS Loader theme, so it keeps working when Steam moves to ES modules
// (Decky 4): the global chrome, the Steam menu and Quick Access.
//
// - One stylesheet (coreUiStyles.ts), built from Steam's class maps, injected into every Steam UI document
//   (the main Big Picture window and its popups: the Steam menu and Quick Access can live in either).
// - "Black means starfield": every surface the stylesheet paints black gets the Core Starfield behind its
//   content (coreStarfield.ts). One shared field, one animation loop, at most 30 frames a second, drawn only
//   while a surface is on screen; held still while a game runs or under reduced motion.
// - One setting, "Core UI" (coreUiSetting.ts), on by default. Off removes every style, attribute and canvas.
//
// Nothing here throws into Steam: a lookup that fails leaves that part of Steam as it was.

import { installTabFollow } from "./coreTabFollow";
import { LIBRARY_STRIP, libraryStripTabChanged, openTabCount, removeLibraryStrip, setLibraryStripTitle, syncLibraryStrip } from "./coreLibraryStrip";
// 3.5.4 (item 6): the strip's title read again after a tab switch (3.5.5: until 1.6 s, core3505.ts).
import { MEDIA_CONTROL_3505, STRIP_REREAD_MS, mediaFollowUpMs, mediaPlainCandidate, qamSizeDue } from "./core3505";
import { MEDIA_EMPTY_ON_3505, MEDIA_PLAIN_3505, PALETTE_SEEN_ATTR } from "./coreUiStyles";
import { FOCUS_STRIP_ATTRIBUTE, FOCUS_STRIP_TITLE_CLASS } from "./coreFocusStrip";
import { coverOf, focusedElement } from "./coreCoverEdge";
import {
  CORE_UI_LIVE_ATTRIBUTE, CORE_HOME_TABS_ATTRIBUTE, CORE_HOME_ONE_OFF_ATTRIBUTE, homeRowOff, CORE_PAGE_SCROLLED_ATTRIBUTE, pageScrolledPast, CORE_LIBRARY_TOP_VAR, CORE_LIBRARY_TOP_ROOT_VAR, TABS_FIT_ATTRIBUTE, LIBRARY_TOP_CLEAR_PX, buildCoreUiCss, findCoreUiMapsDetailed, CORE_UI_ATTRIBUTE, CORE_UI_HOST_ATTRIBUTE, CORE_UI_ORB_ID, CORE_UI_STARS_ATTRIBUTE, CORE_UI_STYLE_ID,
  CORE_UI_CHROME_ATTRIBUTE, CORE_UI_CLEAR_ATTRIBUTE, CORE_MENU_LOGO_BAND, CORE_UI_HEADER_ATTRIBUTE, headerHiddenOnPage, CORE_HOME_PAGE_ATTRIBUTE, CORE_QAM_VISIBLE_ATTRIBUTE, CORE_QAM_VISIBLE_VAR, CORE_QAM_FULL_ATTRIBUTE, CORE_FULL_PANELS_ATTRIBUTE,
  CORE_STEAM_UPDATER_ATTRIBUTE, CORE_HOME_SCREEN_CUT_PX, CORE_WIDE_ATTRIBUTE, isWideWrapper, type CoreUiHost, type CoreUiSheet,
  CORE_MAIN_WINDOW_ATTRIBUTE, isMainWindow, CORE_IN_GAME_HEADER_ATTRIBUTE, CORE_GAME_RUNNING_ATTRIBUTE, QAM_OVERLAY_HOSTS, isQamOverlayWrapper, CORE_OVERLAY_ATTRIBUTE, OVERLAY_TITLE, IN_GAME_HEADER_TITLE, headerBatteryParts, headerButtonSelector, headerNetworkCss, CORE_NET_OK_ATTRIBUTE, CORE_LIBRARY_SCROLLER_ATTRIBUTE, CORE_EDGE_VAR,
} from "./coreUiStyles";
import { hubCopy } from "./dashboardSections";
import { InlineEdits, chromeState, chromeOverTabs, settleChrome, type ChromeMemory, clearOpaqueLayers, keepBelowLogo, markGamePalette, markBlueFills, DIALOG_ROOTS, rereadFocused, hideUnsupportedNotice, renameDeckyTitle, PALETTE_KEY_ATTRIBUTE, CORE_RENAMED_ATTRIBUTE, markSearchBadges, markCoverBadges, markHeaderDownload, isStoreTabTitle, syncMediaEmpty, clearMediaEmpty, mediaEmptyWords, hideNonSteamNotice,
  SEARCH_BADGE_ATTRIBUTE, SEARCH_STORE_ATTRIBUTE, MEDIA_EMPTY_ATTRIBUTE, CORE_RULE_ATTRIBUTE, CORE_HIDDEN_ATTRIBUTE, markControllerStats, CORE_PALETTE_ATTRIBUTE, CORE_FLAT_ATTRIBUTE, CORE_INK_ATTRIBUTE, PALETTE_SEEN_ATTRIBUTE, type View } from "./coreUiDom";
import { createFullHeight } from "./coreFullHeight";
import { CORE_FONTS_STYLE_ID, coreFontsCss } from "./coreFonts";
import { syncDownloadsLine, syncDownloadsEmpty, syncDownloadsRouteEmpty, coreDownloadsWords, markDownloadsParts } from "./coreDownloads";
// 3.4.27 (agent m4/3427-core: AS5, AS8, AS12).
import { downloadsHeadline3427, type DownloadsHeadline } from "./coreDownloads";
import { downloadsHub, steamDownloadItems3427 } from "./coreDownloadsHub3426";
import { markLibraryBars3427, markSettings3427 } from "./core3427Core";
// 3.4.28 (BA3/BC5): the game page holds still while the focus moves along the play bar (corePages3428.ts).
import { installPlayBarStill3428 } from "./corePages3428";
// 3.4.28 (agent m4/3428-perf: AW7/AX1): the Library's layout work waits for the scrolling to stop.
import { deferLibraryWork3428, libraryCatchUpDue3428, LIBRARY_CATCHUP_POLL_MS } from "./core3428Perf";
// AS5: what the Downloads line names, from Steam's items and The Collector's queue (coreDownloads.ts downloadsHeadline3427).
function downloadsHeadlineNow3427(): DownloadsHeadline {
  const store = (window as any).appStore;
  const nameOf = (appid: number) => { try { return String(store?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { return ""; } };
  let roms: any[] = [];
  try { roms = downloadsHub()?.snapshot().roms ?? []; } catch { roms = []; }
  return downloadsHeadline3427(steamDownloadItems3427(), roms, nameOf);
}
import { createEmptyHold, pageCovered } from "./coreCapture3427";
import { holdReaderDoc } from "./core3504";
import { clippedTabs, tabsOverflow, heroBoxArt, heroFallback, heroHasArt, revealScrollLeft, tabDensityStep, HERO_COVER_VAR, HERO_FALLBACK_ATTRIBUTE, TAB_CLIPPED_ATTRIBUTE, TAB_DENSITY_ATTRIBUTE } from "./coreEmptyStates";
import { favoriteArt } from "./coreFavoriteArt";
import { appIdFromPath, isShortcutApp, nonSteamNoticePatterns } from "./coreGameView";
import { core345Copy } from "./core345Locale";
import { prepareSurface, sharedStarfield, STARFIELD_FPS, type Starfield } from "./coreStarfield";
import { installCoreMotion3425 } from "./coreMotion3425"; // 3.4.25 (AE4, AE6)
import { coreUiSetting, fullPanelsSetting, type CoreUiSetting } from "./coreUiSetting";
import { pinControllerPrompts, promptsMemory } from "./coreInputPrompts";
import { browserViewDocuments, invalidateOnboardingBrowserViewOwners } from "./onboardingAnchors";
import { installQamRail, installWrapNav, measureQamVisible, qamVisibleOrDefault, widenQamPlaceholder } from "./coreQamRail";
// 3.4.24 (AD12): Down / Up past the last row Steam reaches in Settings (coreSettingsNav3424.ts).
import { installSettingsNav } from "./coreSettingsNav3424";
import { backToScreenOne } from "./coreHomePages";
import { markManagedPluginRows, relabelContextMenus, relabelQuickAccess } from "./coreLabels";
import { hideSteamUpdaterRows, lastUpdaterScan } from "./coreSteamSettingsGuard";
import { coreNote } from "./coreNotes";
import { learnedRevision } from "./coreLearnedClasses";
// 3.4.28 (agent m4/3428-ingame: BA5/BC4): no Starfield in a game's overlay.
import { ingameStill, INGAME_STILL_ATTRIBUTE } from "./core3428InGame";
import { hdrHub, hdrSheetFor, hdrSignature } from "./core3507Hdr"; // 3.5.7 (HDR palette)
// 3.5.1 (stream C: BF2, BE5): the overlay guard and Quick Access's hosts beside the Steam menu (core3501InGame.ts).
import { guardLine, markGuard, overlayGuard, overlayGuardKey, qamHostLive } from "./core3501InGame";
import { CORE_FALLBACK_ATTRIBUTE, CORE_GAME_TAB_ATTRIBUTE, CORE_HOME_CUT_VAR, CORE_PAGE_ATTRIBUTE, CORE_ROUTE_ATTRIBUTE, CORE_SIDE_OPEN_ATTRIBUTE, FALLBACK_LAYER_ATTRIBUTE, homeCutFor, needsFallback, routeHead, routeName, routeGameTab, routePage, sideMenuName, syncSideOpen } from "./coreChromeState";
import { markSteamSegments } from "./coreSettingsSegments3421";
import { jarvisMenuStore } from "./jarvisPresence";
import { notifWords, syncQamNotifications } from "./coreQamNotifications";
import { avatarBatteryReport, markMenuDownloadsRow } from "./coreAvatarRing";
// 3.4.21 (Y0): Core's own work, counted for the UI Tour (corePerf.ts).
import { perfCount, perfTime } from "./corePerf";
import { installLibraryKeeper } from "./coreLibraryKeeper";
// 3.4.26 (AQ1): the Steam menu opens with a row focused.
import { MENU_FOCUS_DELAYS_MS, focusMenuRow } from "./coreMotion3426";
import { plainSelector as menuSelector3426 } from "./coreUiStyles";
// 3.4.24 (AD1): the attributes that stand for the sheet's former :has() rules.
import { applyHasMarks, clearHasMarks, newHasMarkState, type HasMark, type HasMarkState } from "./coreHasMarks";
// 3.4.25 (AF7): marks written once per element, on the parts of the page that changed.
import { applyHasMarksIn } from "./coreHasMarks";
// 3.5.2 milestone 1 (BF1 menu follow, Media tiles on screen, the baseline's first Home).
import { ensureMenuFollow, HOME_FIRST_KEY, MEDIA_STATE_ATTRIBUTE, shownTiles } from "./core3502M1";
// 3.5.2 (Mark V achievements leftovers): the rarity ladder on game pages and the Library > Completed crest.
import { ACHIEVEMENTS_SHEET_ID, achievementsSheetFor, ensureAchievementsSheet, markCompletedLibrary, markRomAchievements, markSteamAchievements } from "./core3502Achievements";
import { toastWords } from "./core3501Locale";
import { PANEL_CLEAR_RECHECK_MS, STAR_INPUT_HOLD_MS, STAR_UI_FPS, createSlicer, passSliced, recheckDue, starFrameDue, starsHeldByInput } from "./core3506";
// 3.5.7 (items 1 and 4, core3507.ts): the pass whole on the Library and while a game runs; the overlay's documents first and whole.
import { passMaySlice3507, passOrder3507, passWhole3507, starPaintOrder3507, docNeedsPass3507 } from "./core3507";

const read = (run: () => unknown): unknown => { try { return run(); } catch { return undefined; } };
// 3.5.3: the achievements sheet's declarations (core3502Achievements.ts), one function for every pass.
// 3.5.3: how long after a holding Media reading one more pass is asked for (past the hold's own waits, coreCapture3427.ts
// HOLD_3427: 700 ms to confirm an empty page, 900 ms after a side menu closed).
export const MEDIA_RECHECK_MS = 750; // 3.5.5 (item 5): the hold's 700 ms confirm and one frame (was 1000)
const achievementImp = (block: Record<string, string>) => Object.entries(block).map(([key, value]) => `${key}:${value} !important`).join(";");

function storage(): Storage | undefined {
  try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; }
}

export type CoreUiDeps = {
  ui: any;
  documents: () => Document[];
  setting: CoreUiSetting;
  // The Steam menu's logo (Core's ring mark by default). `wordmark` is the phase 1 name, still accepted.
  mark?: string;
  wordmark?: string;
  // A game is running: the stars hold still.
  running: () => boolean;
  // `view` is the window of the surface being drawn: its own animation frames run while it is on screen, even when
  // the main Big Picture window is covered (the Steam menu over a game, a popup).
  frame: { request(callback: (time: number) => void, view?: any): any; cancel(handle: any): void };
  every: { start(callback: () => void, ms: number): any; stop(handle: any): void };
  now: () => number;
  log: (message: string) => void;
  // Jarvis's presence orb in the top bar (jarvisPresence.ts): its state, and a way to hear it change.
  orb?: { state: () => string; subscribe?: (listener: () => void) => () => void };
  // Pins Steam's button hints to controller prompts (coreInputPrompts.ts). Answers how to undo it, or nothing
  // when Steam's navigation source is not found yet (tried again on the next sync).
  pinPrompts?: () => (() => void) | undefined;
  // Phase 2: the Library's tab icons, tones and collection tiles (coreLibraryIcons.ts), once a second per document.
  decorate?: (doc: Document, dom: CoreUiSheet["dom"]) => void;
  undecorate?: (doc: Document) => void;
  // 3.3.4: the snapshot's scheduler (coreUiSnapshot.ts), told about Steam's documents once a second.
  probe?: { tick(docs: Document[]): void };
  // 3.3.13: Steam's route (the SharedJSContext's path) and which side menu is open (MenuStore: 1 menu, 2 Quick Access).
  route?: () => string;
  sideMenu?: () => unknown;
  // 3.4.20 (X22): the open Quick Access tab (Steam's MenuStore), for Notifications' empty state.
  quickTab?: () => unknown;
  // 3.5.6 (items 2 and 4): passes that follow the page run in frame-sized slices (core3506.ts passSliced). Off unless
  // asked for (installCoreUi turns it on), so a test that drives a pass sees all of it at once.
  slice?: boolean;
};

// What the Starfield is doing, for the TV checklist (window[Symbol.for("core.ui.diagnostics")]).
export type CoreUiDiagnostics = { surfaces: number; shown: number; state: "off" | "idle" | "moving" | "still-game" | "still-reduced" | "still-grid"; frames: number; full: Record<string, string>;
  // 3.3.4: how often Core UI's stylesheet was moved back to the end of <head> (after CSS Loader's or another's).
  restyled: number;
  // 3.3.7: per host id, how many elements carry its Starfield right now (Steam's hosts and other plugins' alike).
  hosts: Record<string, number>;
  // 3.3.15: Steam's MenuStore value and the side menu Core read from it (the footer's hints hide while it is open).
  sideMenu?: { store: string; open: string };
  // 3.4.10 (queue 6): the last changes markTabRows made or saw on a tab row (density step, overflow, scroll, cut tabs),
  // newest last, so a snapshot taken after a Retro / Completed toggle shows what moved.
  tabRows?: Array<{ at: number; tabs: number; density: string; overflow: boolean; scroll: number; reset: boolean; sw: number; cw: number; cut: number[]; selected: number }> };

type Surface = { element: HTMLElement; canvas: HTMLCanvasElement; host: CoreUiHost; doc: Document; position?: string; still: boolean; top: number; bottom: number; scroll: number; pageHeight: number; paintedAt?: number };

const MAX_BUILDS = 20;
// The game view's screen two starts this far below the top edge: the top bar's height, so the tab row is not under it.
export const GAME_VIEW_TOP_INSET = 40;
// 3.4.20 (X8): equal to coreUiStyles.ts GAME_TABS_CLEAR_VAR.
export const GAME_TABS_CLEAR_VAR = "--core-game-tabs-clear";

// The nearest ancestor that scrolls vertically (Steam's page scroller), else undefined.
export function scrollParent(element: Element, doc: Document): any {
  const view: any = doc.defaultView;
  for (let node: any = element.parentElement; node; node = node.parentElement) {
    try {
      const overflow = String(view?.getComputedStyle?.(node)?.overflowY ?? "");
      if ((overflow === "auto" || overflow === "scroll" || overflow === "overlay") && node.scrollHeight > node.clientHeight) return node;
    } catch { /* Next ancestor. */ }
  }
  return undefined;
}

// 3.4.13 polish (tour 04, 06: on the Consoles page with Recents or Club shown, screen one's tiles were cut off under the
// top bar): the page could not scroll far enough for screen two to start at the top. The shortfall matched the tab
// content's height (Recents, one row, short by about 190 px; Club, taller, by about 35 px), so screen two's
// `min-height: 100vh` (home-layers) was not reaching the scroller. Screen two is now given the room at run time, on the
// element that starts it: at least the scroller's own height, so the page can always scroll until screen two starts at
// the top and screen one has left the screen entirely.
export const SCREEN_TWO_ROOM_ATTRIBUTE = "data-core-screen-two-room";
// Where screen two starts in the scroller's coordinates, after making sure the page can scroll that far.
export function screenTwoGoal(scroller: any, two: any): number {
  const top = () => Number(scroller.scrollTop) + Math.round(two.getBoundingClientRect().top - scroller.getBoundingClientRect().top);
  try {
    const goal = top();
    const room = Number(scroller.scrollHeight) - Number(scroller.clientHeight);
    const height = Math.round(Number(scroller.clientHeight) || 0);
    if (room < goal - 1 && height > 0) {
      two.style?.setProperty?.("min-height", `${height}px`, "important");
      two.setAttribute?.(SCREEN_TWO_ROOM_ATTRIBUTE, String(height));
    }
  } catch { /* The page scrolls as far as it can. */ }
  return Math.max(0, top());
}
// Whether a resting Home page needs moving, and where to: screen one's row may never be cut by the top bar's band.
// At the top (screen one) or with screen two at the top: nothing. Screen one's row wholly below the band: nothing (it
// sits whole below the bar). Otherwise screen two goes to the top when the page can scroll that far, else the page
// comes back until the row is whole below the band.
export function homeSnapTarget(at: { scrollTop: number; twoTop: number; maxTop: number; rowTop: number; band: number }): number | undefined {
  const { scrollTop, twoTop, maxTop, rowTop, band } = at;
  if (!(scrollTop > 2) || scrollTop >= twoTop - 2) return undefined;
  if (rowTop - scrollTop >= band) return undefined;
  if (maxTop >= twoTop - 2) return Math.round(twoTop);
  return Math.max(0, Math.round(rowTop - band));
}

// 3.3.15: one line for every document's Settings guard finding ("roots/controls/hidden/how"): the one with the most
// rows hidden (then the most controls), as "<roots> page(s), <controls> control(s), <hidden> updater row(s) hidden; page by
// class map|route". Stable while nothing changes, so the note is written once per change.
export function settingsGuardSummary(seen: string[]): string {
  const parsed = seen.map(item => item.split("/")).filter(parts => parts.length === 4).map(([roots, controls, hidden, how]) => ({ roots: Number(roots) || 0, controls: Number(controls) || 0, hidden: Number(hidden) || 0, how }));
  if (!parsed.length) return "";
  parsed.sort((a, b) => b.hidden - a.hidden || b.controls - a.controls || b.roots - a.roots);
  const top = parsed[0];
  return `${top.roots} page(s), ${top.controls} control(s), ${top.hidden} updater row(s) hidden; page by ${top.how === "map" ? "class map" : "route"}`;
}

// 3.3.15 (Library review L7): the left edge of the Library's first tiles (the smallest left of the boxes given, which are
// drawn 16% smaller inside their slots), whole pixels; undefined when none is on screen.
// 3.3.15 (B1, TV: after RB wrapped from TabMaster's tabs to Steam's All Games, the tab row was pushed off screen and the
// footer's hints collapsed into a column): the first tiles read on All Games sat off screen (-220 px, Steam's tab slide)
// and the next one at 595 px, which became the edge of the hints and the tab row. Only a tile wholly on screen counts,
// and an edge past LIBRARY_EDGE_MAX_SHARE of the screen is no Library's left edge: Home's inset then stands.
export const LIBRARY_EDGE_MAX_SHARE = 0.15;
export function libraryEdge(rects: Array<{ left: number; width: number; height: number } | undefined>, viewportWidth = 0): number | undefined {
  const onScreen = (rect: { left: number; width: number }) => rect.left >= 0 && (!(viewportWidth > 0) || rect.left + rect.width <= viewportWidth);
  const lefts = rects.filter(rect => rect && rect.width > 0 && rect.height > 0 && Number.isFinite(rect.left) && onScreen(rect)).map(rect => rect!.left);
  if (!lefts.length) return undefined;
  const edge = Math.round(Math.min(...lefts));
  return viewportWidth > 0 && edge > viewportWidth * LIBRARY_EDGE_MAX_SHARE ? undefined : edge;
}

// 3.3.15: how many of a Steam game page's elements Core reads for its palette marks per pass (new ones only).
export const GAME_PALETTE_PER_PASS = 300;
// 3.3.15: the Steam pages without a class map that the palette reader repaints by their route (coreChromeState.ts routePage).
// 3.4.3 (E1): Search and a game page's whole page too (the floating "Scroll to top" pill sits outside the tabs' content),
// and Settings (by its route, data-core-route="settings").
// The Media page's tiles (CORE_UI_TARGETS.mediaTile, which names no class map).
const MEDIA_TILE_SELECTOR = '.Focusable:has(img):not(:has(.Focusable img)):not([data-core-ui-chrome] *)';
export const READER_PAGES = new Set(["media", "guides", "achievements", "account", "decky-store", "forge", "search", "game", "downloads"]);

// 3.3.15 (P1): the top bar's state from the page under it: hidden wins; backed once Home has scrolled past this.
export const HOME_BACKED_AFTER_PX = 4;
// 3.4.13 polish: how long Home's page rests before a cut screen one is moved (after Core's own smooth scrolls and their
// settle, SETTLE_MS, so a scroll in flight is never fought).
export const HOME_SNAP_IDLE_MS = 1000;
// 3.4.20 (X10): how long after a page's last scroll event the stars stay still (no canvas redraw while the Library's
// grid scrolls).
export const STAR_SCROLL_HOLD_MS = 180;
// 3.4.12, 3.4.19 (W21), 3.4.20 (X7): the Library grid's top padding: Steam's own (`own`) plus the clearance and the strip,
// and never less than the part of the scroller the tab row covers (`rowBottom` - `scrollerTop`) plus the strip and the
// clearance, so a lower tab row moves the grid down with it. Pure.
// 3.4.21 (Y0c): pages whose long grid holds the stars still (drawn once). The Library is found by its marked grid.
export const STARS_HELD_PAGES = ["media", "search"] as const;
// 3.4.22 (Z1): when the DOM pass runs (createCoreUi: the one-second loop carries data only). A route is read every
// ROUTE_WATCH_MS; after a change the pass runs on the next frame and again at PASS_SETTLE_MS; a page change seen by the
// mutation observer waits PASS_DEBOUNCE_MS and keeps PASS_SPACING_MS from the previous pass.
export const ROUTE_WATCH_MS = 100;
export const PASS_SETTLE_MS = [150, 450, 1100, 2400] as const;
export const PASS_DEBOUNCE_MS = 120;
export const PASS_SPACING_MS = 900;
// 3.4.22 (Z29): the backend's top-bar badge (main.py _TOPBAR_DATE_BADGE_ID) and the marks its script puts on the clock.
export const TOPBAR_BADGE_ID = "playhub-topbar-date";
export const TOPBAR_CLOCK_MARKS = ["data-core-clock", "data-core-clock-weather", "data-playhub-clock-left", "data-core-clock-time-only"] as const;
export function starsHeldOnPage(page: string): boolean { return (STARS_HELD_PAGES as readonly string[]).includes(page); }
// 3.4.21 (Y1): a grid scroller Steam positions absolutely (the Library's _TabContentsScroll, top 0 under the tab row in
// every 3.4.20 snapshot) has its top edge moved under the strip instead of a padding: the covers can no longer scroll up
// under the tab row and the strip (rows cut at the top in 10-*-2..6, 14-*-3), and Steam's scroll-into-view measures the
// box the grid really shows. The offset is how far the row reaches over the scroller's own top (Steam's place for it)
// plus the strip; the scroller keeps LIBRARY_TOP_CLEAR_PX of top padding for a lifted first-row cover. Pure.
export const LIBRARY_SCROLLER_TOP_MODE = "top";
export function libraryTopOffset(rowBottom: number | undefined, naturalTop: number | undefined): number {
  const covered = Number.isFinite(rowBottom) && Number.isFinite(naturalTop) ? Math.max(0, rowBottom! - naturalTop!) : 0;
  return Math.round(covered + LIBRARY_STRIP.heightPx);
}
// 3.4.21 (Y2, tour 3.4.20 "no strip" on VR, Xbox, Completed and the tabs toggle): a tab with a row or two of covers does
// not scroll, so scrollParent (which wants overflowing content) found no grid and the strip and the grid's top stayed
// Steam's. The Library's grid scroller is its nearest ancestor that scrolls vertically by its style, overflowing or not.
export function libraryScroller(tile: Element, doc: Document, library?: string): any {
  const found = scrollParent(tile, doc);
  if (found) return found;
  const view: any = doc.defaultView;
  for (let node: any = tile.parentElement, depth = 0; node && depth < 40; node = node.parentElement, depth++) {
    try {
      if (library && node.matches?.(library)) return undefined;
      const overflow = String(view?.getComputedStyle?.(node)?.overflowY ?? "");
      if (overflow === "auto" || overflow === "scroll" || overflow === "overlay") return node;
    } catch { /* Next ancestor. */ }
  }
  return undefined;
}
export function libraryTopPad(own: number, rowBottom?: number, scrollerTop?: number): number {
  const extra = LIBRARY_TOP_CLEAR_PX + LIBRARY_STRIP.heightPx;
  const covered = Number.isFinite(rowBottom) && Number.isFinite(scrollerTop) ? Math.max(0, rowBottom! - scrollerTop!) : 0;
  return Math.round(Math.max(own, covered) + extra);
}
// The top bar's band: its height plus the start of the black fade under it (home's backing).
export const HOME_SNAP_BAND_PAD_PX = 12;
// 3.4.8 (queue 38): Home's L1/R1 row is hidden while Home's page is on screen and still at its top (screen one).
export function homeTabsHidden(homeOnScreen: boolean, scrolled: boolean): boolean { return homeOnScreen && !scrolled; }
export function headerState(hidden: boolean, backed: boolean): "hidden" | "backed" | "" {
  return hidden ? "hidden" : backed ? "backed" : "";
}

function smoothScroll(scroller: any, top: number) {
  const target = Math.max(0, Math.round(top));
  try { if (typeof scroller.scrollTo === "function") { scroller.scrollTo({ top: target, behavior: "smooth" }); return; } } catch { /* Plain set below. */ }
  scroller.scrollTop = target;
}

// 3.3.14: whether an element still matches its host's selector (a surface whose element lost the class that made it a
// host, like the footer without Opaque on a game page, is released with its canvas). A selector this engine cannot
// read keeps the surface (as before).
export function stillHost(element: any, selector: string): boolean {
  try { return typeof element?.matches !== "function" || !selector || element.matches(selector) === true; } catch { return true; }
}

// 3.3.14 (TV: on Home's Consoles page and in Quick Access > Core the page could not be scrolled all the way back up):
// Steam scrolls the focused element into view itself, after Core's smooth scroll started, and any later scroll call
// cancels a smooth scroll halfway. Core's scroll is checked again after Steam's (SETTLE_MS) and finished at once when
// it was cut short, as long as `still()` says the intent holds (focus is still where it was sent).
export const SETTLE_MS = [450, 900];
export function settleScroll(scroller: any, top: number | (() => number), still: () => boolean, timer: (run: () => void, ms: number) => any = (run, ms) => setTimeout(run, ms)): void {
  const target = () => Math.max(0, Math.round(typeof top === "function" ? top() : top));
  for (const ms of SETTLE_MS) {
    timer(() => {
      try {
        if (!still()) return;
        const want = target();
        if (Math.abs(Number(scroller.scrollTop) - want) > 2) scroller.scrollTop = want;
      } catch { /* Left where it is. */ }
    }, ms);
  }
}

// 3.3.14: in Core's own scroll areas (Quick Access > Core, Core's collection page, Home's screen two) the first focusable
// element reveals the top of its scroller and the last one the bottom: Steam only scrolls a focused element into view,
// so a section title above the first row (or a note below the last) could never be reached again. "first" / "last" /
// "" for the index of the focused element among the scroller's focusable elements.
export const CORE_SCROLL_AREAS = ".ph-controls,[data-core-collection],[data-core-home-two]";
// The focusable elements on screen inside `root` that hold no other one (a Panel holding rows is not a row), in document
// order: what the controller can land on.
export function leafFocusables(root: any, max = 400): any[] {
  let all: any[] = [];
  try { all = Array.from(root.querySelectorAll(".Focusable,button,[tabindex]")).slice(0, max); } catch { return []; }
  const shown = all.filter(node => { try { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } });
  return shown.filter(node => !shown.some(other => other !== node && node.contains?.(other)));
}
// 3.4.15 (QUEUE-3.4.15 item 33, Settings lagging behind a held D-pad): the edge check ran on every focus move and read
// every focusable in the list (up to 400 rects) and compared each with every other (contains(), O(n^2): 160 000 calls a
// move on Settings' long list). Only the target's place at an end matters: the first and the last leaf on screen are found
// from each end (a node with no focusable inside it), so a move costs a few nodes, not the whole list.
const FOCUSABLE = ".Focusable,button,[tabindex]";
export function edgeOf(root: any, target: any, max = 400): "first" | "last" | "" {
  let all: any[] = [];
  try { all = Array.from(root.querySelectorAll(FOCUSABLE)).slice(0, max); } catch { return ""; }
  const leaf = (node: any) => { try { if (node.querySelector?.(FOCUSABLE)) return false; const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } };
  const holds = (node: any) => node === target || node?.contains?.(target);
  let first: any, last: any;
  for (let i = 0; i < all.length && !first; i++) if (leaf(all[i])) first = all[i];
  for (let i = all.length - 1; i >= 0 && !last; i--) if (leaf(all[i])) last = all[i];
  if (!first || !last || first === last && !holds(first)) return "";
  if (holds(first)) return first === last ? "" : "first";
  return holds(last) ? "last" : "";
}
export function scrollEdge(index: number, count: number): "first" | "last" | "" {
  if (count < 1 || index < 0 || index >= count) return "";
  if (index === 0) return "first";
  return index === count - 1 ? "last" : "";
}
// A panel candidate wider than this share of the screen is a full-screen wrapper, never the panel (3.3.9: 0.7, so
// Quick Access's own 855 px window on a 1348 px screen counts).
export const PANEL_SHARE = 0.7;

export function createCoreUi(deps: CoreUiDeps) {
  let sheet: CoreUiSheet | undefined, builds = 0, field: Starfield | undefined;
  // 3.4.22 (Z22): the learned-classes revision the sheet was built with.
  let sheetLearned = -1;
  const logged = new Set<string>();
  const styles = new Map<Document, HTMLStyleElement>();
  const surfaces = new Map<HTMLElement, Surface>();
  let loop: any, last: number | undefined, timer: any, disposed = false;
  // 3.4.20 (X10): when a page last scrolled (deps.now); the stars hold still while a page scrolls (STAR_SCROLL_HOLD_MS).
  let lastScrollAt = Number.NEGATIVE_INFINITY;
  // 3.5.6 (item 1): when a press last moved the focus or a key went down in a Core-styled document; the stars hold still
  // STAR_INPUT_HOLD_MS after it, so a D-pad burst gets the frames.
  let lastInputAt = Number.NEGATIVE_INFINITY;
  const inputWatch = new Map<Document, () => void>();
  // 3.4.28 (AW7/AX1, core3428Perf.ts): why the running pass runs ("" for a direct sync), and the Library catch-up a pass
  // that landed mid-scroll left behind (when it was first left, its poll timer).
  let passReason = "", libraryCatchUpSince: number | undefined, libraryCatchUpTimer: any;
  let unpin: (() => void) | undefined, pinTries = 0;
  const orbs = new Set<HTMLElement>();
  // Every inline style Core UI writes on Steam's elements (full height, the logo band), undone on off.
  const edits = new InlineEdits();
  const fullHeight = createFullHeight(edits);
  const chromes = new Set<Element>();
  const observers = new Map<Document, { disconnect(): void; takeRecords?: () => any[] }>();
  // 3.4.22 (Z1): the sheet text each style element was given last.
  const writtenCss = new WeakMap<object, string>();
  let lastDom: CoreUiSheet["dom"] = {};
  const focusWatch = new Map<Document, (event: any) => void>();
  // 3.4.24 (AD1): per document, the elements carrying each :has() mark (coreHasMarks.ts), the marks they were written
  // for, the focus watch that re-marks the focus-state marks, and a frame already asked for.
  const hasState = new Map<Document, { state: HasMarkState; marks?: HasMark[]; focus?: (event: any) => void; frame?: any; frameFocusOnly?: boolean;
    // 3.4.25 (AF7): a frame's pending work: the whole document (full), or only the subtrees a DOM change added and the
    // elements whose children changed (their ancestors are re-tested).
    frameFull?: boolean; subtrees?: Set<Element>; chains?: Set<Element> }>();
  // At most HAS_BUDGET_MS of mutation- and focus-driven re-marking a second (a pass always re-marks).
  const HAS_BUDGET_MS = 24;
  let hasWindowStart = 0, hasSpent = 0;
  // 3.3.10: per document, the scroll listener and the page scroller it last saw (the top bar hides past screen one).
  const scrollWatch = new Map<Document, { handler: (event: any) => void; scroller?: Element; hidden: boolean; home?: Element }>();
  // 3.3.10: per document, Quick Access's flipped rail (coreQamRail.ts) and Home's screen jumps.
  const railWatch = new Map<Document, () => void>();
  const homeWatch = new Map<Document, () => void>();
  const diagnostics: CoreUiDiagnostics = { surfaces: 0, shown: 0, state: "idle", frames: 0, full: {}, restyled: 0, hosts: {} };

  function orbState(): string {
    try { return deps.orb?.state() ?? "hidden"; } catch { return "hidden"; }
  }
  function updateOrbs() {
    const state = orbState();
    for (const orb of [...orbs]) {
      if (!orb.isConnected) { orbs.delete(orb); continue; }
      if (orb.getAttribute("data-state") !== state) orb.setAttribute("data-state", state);
    }
  }
  // ---- 3.4.22 (Z29, Vonn's video 8933: back on Home, the weather popped into the top bar ~1 s after it painted and
  // shifted the status cluster) ----
  // The badge (the date and the weather, TOPBAR_BADGE_ID, drawn by the plugin backend's top-bar script) and its marks on
  // the clock are kept in memory on every pass; when Steam rebuilds the top bar, the mutation observer (which runs
  // before the frame paints) puts the same badge, the clock's marks and Jarvis's orb on the new clock at once. The
  // backend's script then finds everything already in place and changes nothing. Nothing here runs on a timer.
  type KeptTopBar = { badge?: Element; owner?: Element; marks: Array<[string, string]>; clock?: string };
  const topBarKept = new Map<Document, KeptTopBar>();
  function keepTopBar(doc: Document, clockSelector: string | undefined) {
    if (!clockSelector) return;
    try {
      const badge = doc.getElementById(TOPBAR_BADGE_ID);
      const clock = badge?.parentElement;
      if (!badge || !clock || !clock.matches?.(clockSelector)) { if (!topBarKept.has(doc)) topBarKept.set(doc, { marks: [], clock: clockSelector }); else topBarKept.get(doc)!.clock = clockSelector; return; }
      const marks: Array<[string, string]> = [];
      for (const name of TOPBAR_CLOCK_MARKS) { const value = clock.getAttribute(name); if (value !== null) marks.push([name, value]); }
      topBarKept.set(doc, { badge, owner: clock, marks, clock: clockSelector });
    } catch { /* Kept as it was. */ }
  }
  function rehomeTopBar(doc: Document) {
    const kept = topBarKept.get(doc);
    if (!kept?.clock) return;
    const orbGone = !!deps.orb && [...orbs].some(orb => (orb as any).ownerDocument === doc && !orb.isConnected);
    // Only a rebuilt top bar (the clock the badge sat in is gone too): a badge the backend's script took away itself (a
    // game started, the date switched off) stays away.
    const badgeGone = !!kept.badge && !kept.badge.isConnected && !!kept.owner && !kept.owner.isConnected && !kept.marks.some(([name]) => name === "data-core-clock-time-only");
    if (!orbGone && !badgeGone) return;
    perfTime("top-bar-rehome", () => {
      let clock: Element | null = null;
      try { clock = doc.querySelector(kept.clock!); } catch { clock = null; }
      if (!clock) return;
      if (badgeGone && kept.badge && !doc.getElementById(TOPBAR_BADGE_ID)) {
        try {
          for (const [name, value] of kept.marks) if (clock.getAttribute(name) !== value) clock.setAttribute(name, value);
          clock.insertBefore(kept.badge, clock.querySelector("#decky-weather-topbar-badge"));
        } catch { /* The backend's script puts it back. */ }
      }
      if (orbGone) placeOrb(doc, kept.clock);
    });
  }
  // The orb sits right after Steam's clock; put back if Steam re-renders the top bar.
  function placeOrb(doc: Document, clockSelector: string | undefined) {
    if (!deps.orb || !clockSelector) return;
    let clock: Element | null = null;
    try { clock = doc.querySelector(clockSelector); } catch { clock = null; }
    let orb = doc.getElementById(CORE_UI_ORB_ID) as HTMLElement | null;
    if (!clock?.parentElement) { if (orb) { orb.remove(); orbs.delete(orb); } return; }
    if (!orb) {
      orb = doc.createElement("span");
      orb.id = CORE_UI_ORB_ID;
      orb.setAttribute("aria-hidden", "true");
    }
    if (orb.parentElement !== clock.parentElement || (clock as any).nextSibling !== orb) clock.parentElement.insertBefore(orb, (clock as any).nextSibling ?? null);
    orbs.add(orb);
  }
  const unsubscribeOrb = deps.orb?.subscribe?.(() => { if (!disposed && deps.setting.get()) updateOrbs(); }) ?? (() => {});

  function logOnce(key: string, message: string) {
    if (logged.has(key)) return;
    logged.add(key);
    try { deps.log(message); } catch { /* Logging is best effort. */ }
  }

  // 3.5.6 (item 4): which class maps (and how many keys each) the last sheet was built from.
  let builtMapsKey = "";
  const mapsKey = (maps: Record<string, Record<string, string> | undefined> | undefined) => {
    try {
      return Object.keys(maps ?? {}).sort().map(name => { const map = maps![name] ?? {}; let size = 0; for (const key in map) size += key.length + String(map[key] ?? "").length; return `${name}:${Object.keys(map).length}:${size}`; }).join(",");
    } catch { return String(Math.random()); }
  };
  function stylesheet(): CoreUiSheet | undefined {
    // 3.4.22 (Z22): a class newly learned for the stylesheet (coreLearnedClasses.ts) rebuilds it once, event-driven.
    if (sheet && learnedRevision() !== sheetLearned) { sheet = undefined; builds = 0; builtMapsKey = ""; }
    sheetLearned = learnedRevision();
    // Steam builds some class maps late, and Decky 4 fills its scope lists after start: rebuild until every
    // rule applies or MAX_BUILDS tries have passed, then keep what was found.
    if (sheet && (sheet.skipped.length === 0 || builds >= MAX_BUILDS)) return sheet;
    builds++;
    let next: CoreUiSheet | undefined;
    try {
      const found = findCoreUiMapsDetailed(deps.ui);
      // 3.5.6 (item 4): while some class map is missing, the 1 s tick asked for a new sheet every second (up to MAX_BUILDS
      // times), and each build is the whole sheet (about 50-140 ms in a test run). The same maps make the same sheet:
      // it is built again only when Steam's maps changed.
      const key = mapsKey(found.maps);
      if (sheet && key === builtMapsKey) next = sheet;
      else {
        builtMapsKey = key;
        next = buildCoreUiCss(found.maps, { mark: deps.mark ?? deps.wordmark });
        next.routes = found.routes;
        next.candidates = found.candidates;
        next.ambiguous = found.ambiguous;
      }
    } catch { next = undefined; }
    if (next && (!sheet || next.applied.length >= sheet.applied.length)) sheet = next;
    if (sheet && (sheet.skipped.length === 0 || builds >= MAX_BUILDS)) {
      // 3.3.15 (Home review F5): every key of the top bar's class map, once per build (the TV check for which key is
      // Steam's battery and network indicator); what each matched on screen is noted per pass (noteTopBar).
      try { coreNote("header-keys", `[Core] top bar class keys: ${Object.keys(sheet.maps?.header ?? {}).sort().join(", ") || "none"}`); } catch { /* Diagnostics only. */ }
      for (const id of sheet.skipped) logOnce(`skip:${id}`, `[Core UI] ${id}: Steam class map not found on this client; that part keeps Steam's look`);
      // 3.3.10: two modules matched one signature (the Steam menu matched the in-game menu's module first).
      for (const [map, seen] of Object.entries(sheet.ambiguous ?? {})) {
        if (seen) logOnce(`ambiguous:${map}`, `[Core UI] class map ${map}: ${seen.matches} modules match; ${seen.merged > 1 ? `${seen.merged} equal copies merged` : seen.switched ? "took the one with" : "kept the first, with"} ${seen.chosen.join(", ") || "no unique key"}`);
      }
      for (const [map, candidate] of Object.entries(sheet.candidates ?? {})) {
        if (candidate) logOnce(`map:${map}`, `[Core UI] class map ${map} not found; closest module (${Math.round(candidate.score * 100)}%) lacks ${candidate.missing.join(", ")}`);
      }
    }
    return sheet;
  }

  // 3.3.15 (Home review F5, P10): what the top bar's battery and network rules resolve to on this document, and the
  // avatar pip's state. Re-checked on every pass, noted only when the text changes (coreNotes.ts), so a Steam restart
  // (new documents, a rebuilt top bar) is noted again.
  function noteTopBar(doc: Document, maps: CoreUiSheet["maps"]) {
    if (!maps) return;
    try {
      const view: any = doc.defaultView;
      const online = view?.navigator?.onLine === true;
      if (online !== doc.documentElement.hasAttribute(CORE_NET_OK_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_NET_OK_ATTRIBUTE, online);
      const battery = headerBatteryParts(maps);
      if (!battery || !doc.querySelector(battery.header)) return;
      const has = (list: string[]) => { for (const sel of list) { try { if (doc.querySelector(sel)) return true; } catch { /* Next. */ } } return false; };
      const network = headerNetworkCss(maps);
      const pip = (() => { try { return avatarBatteryReport?.(); } catch { return undefined; } })();
      coreNote("header-battery", `[Core] top bar: battery keys ${battery.keys.join(", ")} = ${battery.selectors.join(" ")}; Steam's indicator ${has(headerButtonSelector(battery.header, battery.selectors)) ? "found (hidden)" : "not found"}; ` +
        `network keys ${network ? `${network.keys.join(", ")}${network.problems.length ? ` (problem keys ${network.problems.join(", ")})` : ""}` : "none (the icon stays)"}, online ${online}; ` +
        `pip ${pip ? `${pip.registered ? "battery messages registered" : "no battery messages"}, source ${pip.source}, ${pip.levels} level(s)${pip.low ? ", low" : ""}${pip.firstKeys.length ? `, first message keys ${pip.firstKeys.join(", ")}` : ""}` : "unknown"}`);
    } catch { /* Diagnostics only. */ }
  }

  // 3.3.15 (Library review L7, L4/LP5): while the Library shows, its first tiles' left edge becomes the page's edge
  // (--core-edge: the footer's hints and the tab row start there) and the element scrolling its grid is marked, so its
  // bottom padding keeps the last row clear of the hints. Elsewhere both are removed (Home keeps its own inset).
  const libraryScrollers = new Set<Element>();
  const libraryOwnTop = new WeakMap<object, number>();
  // 3.4.21 (Y1): an absolutely placed grid scroller's own top on screen (before Core moved it), read once.
  const libraryOwnPlace = new WeakMap<object, number>();
  function markLibrary(doc: Document, dom: CoreUiSheet["dom"], route: string) {
    try { markLibraryIn(doc, dom, route); } catch { /* Steam's edges and padding stay. */ }
  }
  function markLibraryIn(doc: Document, dom: CoreUiSheet["dom"], route: string) {
    const root = doc.documentElement;
    if (!root?.style) return;
    let tiles: Element[] = [];
    try { tiles = route === "library" && dom.library && dom.capsule ? Array.from(doc.querySelectorAll(`${dom.library} ${dom.capsule}`)).slice(0, 8) : []; } catch { tiles = []; }
    const edge = libraryEdge(tiles.map(tile => { try { return tile.getBoundingClientRect() as any; } catch { return undefined; } }), Number(doc.defaultView?.innerWidth) || 0);
    if (edge !== undefined) { if (root.style.getPropertyValue(CORE_EDGE_VAR) !== `${edge}px`) root.style.setProperty(CORE_EDGE_VAR, `${edge}px`); }
    else if (root.style.getPropertyValue(CORE_EDGE_VAR)) root.style.removeProperty(CORE_EDGE_VAR);
    // 3.4.15 (item 8): no badges on cover art (Steam's controller, VR and count marks), on every visible capsule.
    try { if (route === "library" && dom.capsule) markCoverBadges(Array.from(doc.querySelectorAll(dom.capsule)).slice(0, 120)); } catch { /* Steam's badges stay. */ }
    const scroller = tiles.length ? libraryScroller(tiles[0], doc, dom.library) : undefined;
    for (const old of [...libraryScrollers]) if (old !== scroller && (old as any).ownerDocument === doc) { try { old.removeAttribute(CORE_LIBRARY_SCROLLER_ATTRIBUTE); (old as any).style?.removeProperty?.(CORE_LIBRARY_TOP_VAR); } catch {} libraryScrollers.delete(old); }
    if (scroller && !scroller.hasAttribute?.(CORE_LIBRARY_SCROLLER_ATTRIBUTE)) { try { scroller.setAttribute(CORE_LIBRARY_SCROLLER_ATTRIBUTE, ""); libraryScrollers.add(scroller); } catch { /* Steam's padding stays. */ } }
    // 3.4.12 (3.4.11 tour 07-17: the focused first-row cover's ring sat under the tab row's fade): the grid starts
    // LIBRARY_TOP_CLEAR_PX lower than Steam put it (Steam's own top padding, read once before Core changes it, plus the
    // clearance), so a lifted, ringed cover in the first row clears the fade.
    // 3.4.20 (X7, X15): the strip first (its row is needed for the grid's top), then the grid's top padding.
    let row: Element | null = null;
    try {
      // 3.4.20 (X15): inside the Library's page element (coreFocusStrip.ts), above the page's own layers.
      const host = route === "library" && dom.library && scroller ? (scroller.closest?.(dom.library) ?? doc.querySelector(dom.library)) : null;
      row = host && dom.tabRow ? host.querySelector(dom.tabRow) : null;
      // 3.4.19 (W21): the strip between the tab row and the grid (coreLibraryStrip.ts), on the Library only.
      // 3.5.4 (item 6a): the strip keys the open tab itself (its active tab and count, coreLibraryStrip.ts) and clears the
      // title in the frame the tab changes.
      // 3.5.5 (item 1): the strip reads the open tab's key again at each focus move (`countOf`: the tab's own count) and
      // reads the focused cover again itself after it refused one (`reread`).
      const capsule = dom.capsule, tabRow = row;
      const again = () => { try { const tile = capsule ? coverOf(focusedElement(doc), capsule) : undefined; if (tile) setLibraryStripTitle(doc, tile, appid => { try { return (window as any).appStore?.GetAppOverviewByAppID?.(appid); } catch { return undefined; } }); } catch { /* The next focus move. */ } };
      const shown = syncLibraryStrip(doc, { library: route === "library" && !!scroller, tabRow: row, grid: scroller ?? null, host, count: openTabCount(row, dom.tab, dom.tabSelected, dom.tabCount),
        countOf: () => openTabCount(tabRow, dom.tab, dom.tabSelected, dom.tabCount), reread: again });
      // 3.5.4 (item 6a): a new open tab: its focused cover is read again on the next frames (Steam mounts the grid and
      // moves its focus after the tab's own frame), not left to the next focus move.
      if (shown && dom.capsule && libraryStripTabChanged(doc)) {
        const view: any = doc.defaultView;
        try { view?.requestAnimationFrame?.(() => { again(); view?.requestAnimationFrame?.(again); }); } catch { /* The timers below. */ }
        for (const ms of STRIP_REREAD_MS) later(again, ms);
      }
      // 3.4.21 (Y2, tour 3.4.20 09 / 10: "the strip does not name the focused cover"): the focus a page lands with comes
      // before the strip exists (no focus move names it); an empty strip is named from the focused cover on the sync.
      // 3.4.22 (Z2, Z15: "Among Us 3D: VR" over the focused "Among Us VR" after L1 / R1): the pass that follows a tab
      // switch (a route change, coreUi's passNow) names the cover that holds the focus in this tab's grid, whatever the
      // strip said, since the edge guard's read at the button's release may have come before the new tab rendered.
      if (shown && dom.capsule) {
        const title = doc.querySelector(`#${LIBRARY_STRIP.id} .${FOCUS_STRIP_TITLE_CLASS}`);
        const tile = title ? coverOf(focusedElement(doc), dom.capsule) : undefined;
        if (tile && scroller?.contains?.(tile)) setLibraryStripTitle(doc, tile, appid => { try { return (window as any).appStore?.GetAppOverviewByAppID?.(appid); } catch { return undefined; } });
      }
    } catch { /* No strip. */ }
    try {
      const el = scroller as any;
      if (el?.style) {
        // Steam's own top padding, read once before Core changes it.
        if (!libraryOwnTop.has(el)) libraryOwnTop.set(el, parseFloat(String(doc.defaultView?.getComputedStyle?.(el)?.paddingTop ?? "0")) || 0);
        // 3.4.20 (X7): the tab row sits LIBRARY_TAB_ROW_DROP_PX lower (clear of the status cluster); when Steam lays the
        // row over the grid's scroller (never a row inside it, which moves with the scroll), the grid starts under the
        // row's real bottom edge, so the strip never covers it.
        let rowBottom: number | undefined, top: number | undefined;
        try { if (row && !el.contains?.(row)) { rowBottom = row.getBoundingClientRect().bottom; top = el.getBoundingClientRect().top; } } catch { rowBottom = top = undefined; }
        // 3.4.21 (Y1): an absolutely placed scroller moves its top edge under the strip (libraryTopOffset); its own top
        // (Steam's, read once) is where it would sit, so the offset does not feed on itself.
        let mode = "";
        try { if (String(doc.defaultView?.getComputedStyle?.(el)?.position) === "absolute") mode = LIBRARY_SCROLLER_TOP_MODE; } catch { mode = ""; }
        // 3.4.22 (Z15): Steam's own place for it is its box's top less the `top` it is drawn with now (Steam's own is 0),
        // whoever set that top (Core's mark on this element, or the document-wide rule a new tab's scroller takes on
        // its first frame), so the offset never feeds on itself.
        if (mode) { let drawn = 0; try { drawn = parseFloat(String(doc.defaultView?.getComputedStyle?.(el)?.top ?? "0")) || 0; } catch { drawn = 0; } libraryOwnPlace.set(el, (top ?? 0) - drawn); }
        const value = mode ? `${libraryTopOffset(rowBottom, libraryOwnPlace.get(el))}px` : `${libraryTopPad(libraryOwnTop.get(el) ?? 0, rowBottom, top)}px`;
        if (el.getAttribute?.(CORE_LIBRARY_SCROLLER_ATTRIBUTE) !== mode) el.setAttribute(CORE_LIBRARY_SCROLLER_ATTRIBUTE, mode);
        if (el.style.getPropertyValue(CORE_LIBRARY_TOP_VAR) !== value) el.style.setProperty(CORE_LIBRARY_TOP_VAR, value);
        // 3.4.22 (Z15, Z23): the same top for the whole document, so the next tab's grid scroller starts in the same place
        // on its first frame (coreUiStyles.ts library-grid-start-3422), not at Steam's 0 until a pass marks it.
        if (mode && rowBottom !== undefined && root.style.getPropertyValue(CORE_LIBRARY_TOP_ROOT_VAR) !== value) root.style.setProperty(CORE_LIBRARY_TOP_ROOT_VAR, value);
      }
    } catch { /* Steam's padding stays. */ }
  }

  // 3.4.20 (QUEUE-3.4.15 X8, X16: Game Info's and Mods' first line scrolled up under the tab row and was cut): every game
  // page scroller (Steam's and The Collector's ROM page) keeps what it scrolls to below its sticky tab row:
  // GAME_TABS_CLEAR_VAR is the row's bottom once stuck (its sticky top plus its height), and the stylesheet turns it into
  // the scroller's scroll padding (plus 16 px), so a tab's content, and the focus inside it, start under the row.
  function markGameTabsClear(doc: Document, dom: CoreUiSheet["dom"]) {
    if (doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) !== "game") return;
    const view: any = doc.defaultView;
    const rows: Element[] = [];
    try { if (dom.tabRow) rows.push(...Array.from(doc.querySelectorAll(dom.tabRow)).slice(0, 3)); } catch { /* None. */ }
    try { rows.push(...Array.from(doc.querySelectorAll(".romm-game-view .romm-tab-bar")).slice(0, 2)); } catch { /* None. */ }
    for (const row of rows) {
      let sticky: any = undefined;
      for (let node: any = row, depth = 0; node && depth < 4; node = node.parentElement, depth++) {
        try { if (String(view?.getComputedStyle?.(node)?.position) === "sticky") sticky = node; } catch { /* Next. */ }
      }
      const scroller = scrollParent(row, doc);
      if (!scroller?.style) continue;
      const anchor = sticky ?? row;
      let top = 0;
      try { top = sticky ? parseFloat(String(view.getComputedStyle(sticky).top)) || 0 : 0; } catch { top = 0; }
      const clear = `${Math.round(top + (Number((anchor as any).offsetHeight) || 0))}px`;
      if (scroller.style.getPropertyValue(GAME_TABS_CLEAR_VAR) !== clear) scroller.style.setProperty(GAME_TABS_CLEAR_VAR, clear);
    }
  }

  // 3.3.15 (game pages review G8, G14, G15): Steam's game page sections in Core's palette (coreUiDom.ts, markGamePalette):
  // screen two of a Steam game page (never The Collector's ROM page), at most GAME_PALETTE_PER_PASS elements read a pass.
  // 3.3.15 (items 2 and 3 of the game pages photos): read from the app page's container, not only its tabbed page, so
  // Steam's floating "Scroll to top" pill (outside the tabs' content) is read too; the tab row and the play bar are
  // never read (Core draws both; the open tab's white is Core's).
  function markGamePage(doc: Document, dom: CoreUiSheet["dom"], route: string) {
    try { markGameTabsClear(doc, dom); } catch { /* Steam's scroll padding stays. */ }
    if (route !== "library" || !dom.appContainer || !dom.tabbedPage) return;
    const skip = [dom.tabRow, dom.playSection].filter(Boolean).join(",") || undefined;
    try {
      for (const page of Array.from(doc.querySelectorAll(dom.appContainer)).slice(0, 2)) {
        if (!page.querySelector?.(dom.tabbedPage)) continue;
        if (page.closest?.(".romm-core-page") || page.querySelector?.(".romm-core-page, .romm-game-view")) continue;
        markGamePalette(page, doc.defaultView as any, GAME_PALETTE_PER_PASS, skip, { textButtons: true });
      }
    } catch { /* Steam's colours stay. */ }
  }

  // 3.3.15 (rest-of-pages review M3, M4): Steam's Media page has no class map Core reads; its tiles' own colours (grey
  // frames, the cyan REC badge and duration) are read like a game page's sections (markGamePalette) while the page is
  // Media (data-core-page="media"): frames gunmetal, the badge crimson, the duration steel. The top bar and the footer
  // are never read.
  // 3.3.15 (in-game review I4, I5, I9): Guides, Achievements and the account page are read the same way (Steam's panels
  // gunmetal, its blue fills crimson, switches' blue rails crimson, its greys hint grey, rounded corners square).
  // 3.4.27 (AV9): Media's and Downloads' empty states wait for a real answer and hold still while a side menu is open
  // (coreCapture3427.ts createEmptyHold): one hold per page, a visit being one stay on the route.
  const mediaHold = createEmptyHold(), downloadsHold = createEmptyHold();
  let mediaRecheck: any; // 3.5.3: the pass asked for while Media's empty state holds.
  const visitOf = (page: string) => `${page}:${String(read(() => deps.route?.()) ?? "")}`;
  // 3.5.4 (item 5, core3504.ts holdReaderDoc): the tour's "Media arrived without a capture or Core's empty state (reader:
  // hold)" in 3.5.2 and 3.5.3. Every Big Picture document carries the page attribute, and the one shared hold was fed by
  // each in turn: the closed popups (MainMenu_uid2, QuickAccess_uid2, notificationtoasts_uid2) are hidden windows, read
  // as "covered", which restarted the hold's wait on every pass, so it never answered "empty". Only the main window
  // judges (and resets) the holds now.
  const readerDoc3504 = (doc: Document) => { try { return holdReaderDoc({ main: doc.documentElement.hasAttribute(CORE_MAIN_WINDOW_ATTRIBUTE), overlay: doc.documentElement.hasAttribute(CORE_OVERLAY_ATTRIBUTE), title: doc.title }); } catch { return false; } };
  // 3.5.5 (item 5): an empty Media page's root says so (MEDIA_EMPTY_ON_3505) and every wrapper of the empty state and
  // every focusable that is not a real control (no image, not a button, tab or input, outside Core's chrome and the
  // empty state itself) carries MEDIA_PLAIN_3505, so none draws a focus plate or line (coreUiStyles.ts media-empty-3505).
  function markMediaPlain3505(doc: Document, root: Element | null, on: boolean) {
    try {
      const html = doc.documentElement;
      const marked = Array.from(doc.querySelectorAll(`[${MEDIA_PLAIN_3505}]`));
      if (!on || !root) {
        if (html.hasAttribute(MEDIA_EMPTY_ON_3505)) html.removeAttribute(MEDIA_EMPTY_ON_3505);
        for (const element of marked) element.removeAttribute(MEDIA_PLAIN_3505);
        return;
      }
      const box = doc.querySelector(`[${MEDIA_EMPTY_ATTRIBUTE}]`);
      const want = new Set<Element>();
      for (let node = box?.parentElement ?? null, depth = 0; node && depth < 16; node = node.parentElement, depth++) { want.add(node); if (node === root) break; }
      for (const element of Array.from(root.querySelectorAll(`.Focusable, [${PALETTE_SEEN_ATTR}]`)).slice(0, 200)) {
        if (mediaPlainCandidate({ control: element.matches(MEDIA_CONTROL_3505), image: !!element.querySelector("img"), chrome: !!element.closest("[data-core-ui-chrome]"), inEmpty: !!box && box.contains(element) })) want.add(element);
      }
      for (const element of marked) if (!want.has(element)) element.removeAttribute(MEDIA_PLAIN_3505);
      for (const element of want) if (!element.hasAttribute(MEDIA_PLAIN_3505)) element.setAttribute(MEDIA_PLAIN_3505, "");
      if (!html.hasAttribute(MEDIA_EMPTY_ON_3505)) html.setAttribute(MEDIA_EMPTY_ON_3505, "");
    } catch { /* Steam's focus look stays. */ }
  }
  function markMediaPage(doc: Document, dom: CoreUiSheet["dom"]) {
    const page = String(doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE));
    const reader = readerDoc3504(doc);
    if (page !== "media" && reader) mediaHold.reset();
    const settings = doc.documentElement.getAttribute(CORE_ROUTE_ATTRIBUTE) === "settings";
    // 3.4.4 (3.4.3 tour): Media's empty state is Media's alone. It hangs off the nav root, so leaving Media took it
    // along over every page (Home, the Steam menu, toasts): any other page removes it first.
    if (page !== "media") { clearMediaEmpty(doc); markMediaPlain3505(doc, null, false); }
    if (!READER_PAGES.has(page) && !settings) return;
    try {
      const root = doc.querySelector("[data-react-nav-root]") ?? doc.body;
      // 3.4.3 (F): Search: the "In library" badge goes from library results (the Store tab keeps it).
      if (page === "search") {
        let store = false;
        try { const selected = dom.tabSelected ? doc.querySelector(dom.tabSelected) : null; store = isStoreTabTitle(selected?.textContent); } catch { store = false; }
        if (store !== doc.documentElement.hasAttribute(SEARCH_STORE_ATTRIBUTE)) doc.documentElement.toggleAttribute(SEARCH_STORE_ATTRIBUTE, store);
        markSearchBadges(root);
      }
      // 3.4.3 (F): Media with nothing in it: the screenshot button, taught in Core's look.
      if (page === "media" && reader) {
        // 3.4.5: only a spinner that is on screen means loading (a hidden one elsewhere held the empty state back), and
        // a page whose own frame (its tab row) is drawn shows the empty state at once.
        let tiles = false, loading = false, rendered = false;
        const shown = (element: Element) => { try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } };
        try {
          // 3.5.2 (core3502M1.ts): a tile counts only on screen (a hidden one kept the empty state away for good).
          tiles = shownTiles(root, MEDIA_TILE_SELECTOR, Number(doc.defaultView?.innerHeight) || 0, Number(doc.defaultView?.innerWidth) || 0) > 0;
          loading = Array.from(root.querySelectorAll('[class*="Throbber"], [class*="LoadingSpinner"]')).some(shown);
          rendered = !!dom.tabRow && Array.from(root.querySelectorAll(dom.tabRow)).some(shown);
        } catch { tiles = true; }
        // 3.4.27 (AV9): pressing Steam on Media re-rendered Steam's page with no tile for a moment and the empty state
        // ("No captures yet") went up at once behind the menu. Only a held answer changes what is shown.
        const covered = pageCovered(doc);
        const verdict = mediaHold.judge({ visit: visitOf(page), content: tiles, loading, ...covered, now: Date.now() });
        try { const state = `${verdict}${tiles ? " tiles" : ""}${loading ? " loading" : ""}${covered.sideOpen ? " side-open" : ""}${covered.hidden ? " hidden" : ""}${rendered ? " frame" : ""}`; if (doc.documentElement.getAttribute(MEDIA_STATE_ATTRIBUTE) !== state) doc.documentElement.setAttribute(MEDIA_STATE_ATTRIBUTE, state); } catch { /* Diagnostics only. */ }
        const hadBox = !!doc.querySelector(`[${MEDIA_EMPTY_ATTRIBUTE}]`);
        if (verdict === "content") syncMediaEmpty(doc, true, false, mediaEmptyWords(String(doc.documentElement.lang || "en")), rendered);
        else if (verdict === "empty") syncMediaEmpty(doc, false, false, mediaEmptyWords(String(doc.documentElement.lang || "en")), true);
        // 3.5.5 (item 5): the empty page's wrappers and non-control focusables marked in this same pass (no plate, no
        // line), and one more pass right after the empty state appeared, so the sheet's own marks follow it at once.
        const hasBox = !!doc.querySelector(`[${MEDIA_EMPTY_ATTRIBUTE}]`);
        markMediaPlain3505(doc, root, hasBox);
        const follow = mediaFollowUpMs(hadBox, hasBox);
        if (follow !== undefined) later(() => requestPass("media-empty"), follow);
        // 3.5.3 (the 3.5.2 tour's Media step: "arrived without a capture or Core's empty state (reader: hold)"): the hold's
        // answer is read only on a pass, and an empty Media page changes nothing that would start one, so the reader stayed
        // on "hold" for good. While it holds, one more pass is asked for once the hold's wait is over.
        else if (verdict === "hold" && !covered.hidden && !mediaRecheck) { mediaRecheck = later(() => { mediaRecheck = undefined; requestPass("media-hold"); }, MEDIA_RECHECK_MS); }
      }
      // 3.4.15 (item 19, the Downloads page's disk-usage line in mint green): Downloads is read too; a green fill there is
      // Core's accent (crimson), never Steam's green.
      if (page === "downloads") {
        markGamePalette(root, doc.defaultView as any, GAME_PALETTE_PER_PASS, [dom.header, dom.footer].filter(Boolean).join(",") || undefined, { greenAccent: true });
        return;
      }
      // A game page: Core draws its tab row and play bar; The Collector's ROM page is its own (never read).
      if (page === "game") {
        if (root.querySelector?.(".romm-core-page, .romm-game-view")) return;
        markGamePalette(root, doc.defaultView as any, GAME_PALETTE_PER_PASS, [dom.header, dom.footer, dom.tabRow, dom.playSection].filter(Boolean).join(",") || undefined, { textButtons: true });
        return;
      }
      // 3.3.17 (K5): a Media tile's glow and badge appear with its focus, after it was read: read it again then.
      if (doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) === "media") rereadFocused(root);
      markGamePalette(root, doc.defaultView as any, GAME_PALETTE_PER_PASS, [dom.header, dom.footer].filter(Boolean).join(",") || undefined);
    } catch { /* Steam's colours stay. */ }
  }
  // 3.3.15 (QAM review Q1, calibrated): Quick Access is already Core's palette where Core styles it (the snapshots:
  // rgb(26, 29, 33) on its content); what is left is Steam's or a plugin's own default (a dark rgb(14, 20, 27) box, white
  // 10% rules, blue fills). Those are read like a game page's sections and repainted; Core's own colours are skipped by
  // the reader (CORE_FILLS), the rail and the title are never read.
  function markQuickAccess(doc: Document, dom: CoreUiSheet["dom"]) {
    if (!dom.qamMenu) return;
    try {
      const menu = doc.querySelector(dom.qamMenu);
      if (menu) { markGamePalette(menu, doc.defaultView as any, GAME_PALETTE_PER_PASS, [dom.qamRail, dom.qamTitle].filter(Boolean).join(",") || undefined, { whiteInk: false, skipPluginOwned: true }); hideUnsupportedNotice(menu); }
      // 3.4.3 (E5): the Decky tab's heading says Plugins.
      if (menu) renameDeckyTitle(menu, dom.qamTitle, hubCopy(String(doc.documentElement.lang || "en")).plugins);
    } catch { /* Steam's colours stay. */ }
    // 3.4.20 (X22): Notifications' NEW / EARLIER kickers, contextual icons, unread pill and empty state.
    try {
      if (dom.notifRow) {
        const tab = Number(read(() => deps.quickTab?.()));
        syncQamNotifications(doc, { row: dom.notifRow, newIndicator: dom.notifNew, title: dom.notifTitle, qamTitle: dom.qamTitle, content: dom.qamContent, menu: dom.qamMenu },
          notifWords(String(doc.documentElement.lang || "en")), Number.isFinite(tab) ? tab : undefined);
      }
    } catch { /* Steam's list as it is. */ }
  }
  // 3.4.9 (N2): Steam's blue fills inside Steam's dialogs (Decky's install progress bar) in Core's crimson
  // (coreUiDom.ts markBlueFills), in every document Core styles (Big Picture's window, Quick Access's).
  function markDialogFills(doc: Document) {
    try {
      for (const dialog of Array.from(doc.querySelectorAll(DIALOG_ROOTS)).slice(0, 4)) markBlueFills(dialog, doc.defaultView as any, GAME_PALETTE_PER_PASS);
    } catch { /* Steam's colours stay. */ }
  }
  // 3.3.15 (D1, approved): with nothing downloading, Downloads' empty top area gives way to one Core line (coreDownloads.ts).
  function downloadsHeld3427(doc: Document, dom: CoreUiSheet["dom"]): boolean {
    // 3.4.27 (AV9): on Downloads, the idle line and the empty screens ("Nothing downloading") change only on a held answer:
    // something listed (an item on Steam's page, or the downloads hub's Steam download or ROM rows) or nothing for long
    // enough with no side menu over the page. While held, Core leaves the page exactly as it is.
    if (doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) === "downloads") {
      // 3.5.4 (core3504.ts holdReaderDoc): only the main window judges; a popup (hidden while closed) restarted the
      // shared hold's wait on every pass. A popup's copy of the page is left as it is.
      if (!readerDoc3504(doc)) return true;
      let content = false;
      try { content = !!(dom.downloads?.item && doc.querySelector(dom.downloads.item)); } catch { content = false; }
      try { const hub = downloadsHub()?.snapshot(); if (hub && (hub.steam || hub.roms.length)) content = true; } catch { /* The page alone. */ }
      if (downloadsHold.judge({ visit: visitOf("downloads"), content, ...pageCovered(doc), now: Date.now() }) === "hold") {
        try { markDownloadsParts(doc.querySelector("[data-react-nav-root]") ?? doc.body, doc.defaultView); } catch { /* Steam's page as it is. */ }
        return true;
      }
    } else if (readerDoc3504(doc)) downloadsHold.reset();
    return false;
  }
  function markDownloadsIdle(doc: Document, dom: CoreUiSheet["dom"]) {
    if (downloadsHeld3427(doc, dom)) return;
    // 3.4.8 (queue 8): Steam draws no Downloads page when there is nothing to show; the empty screen then hangs off the
    // route's container (coreDownloads.ts syncDownloadsRouteEmpty), and goes on any other route.
    try {
      const lang = String(doc.documentElement.lang || "en");
      syncDownloadsRouteEmpty(doc, doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) === "downloads", dom.downloads ?? {}, { ...coreDownloadsWords(lang), body: core345Copy(lang).downloadsEmptyBody });
    } catch { /* Steam's page as it is. */ }
    // 3.4.20 (X17): the page's parts by what they are (coreDownloads.ts markDownloadsParts), on the route itself.
    if (doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) === "downloads") {
      try { markDownloadsParts(doc.querySelector("[data-react-nav-root]") ?? doc.body, doc.defaultView); } catch { /* Steam's page as it is. */ }
    }
    if (!dom.downloads?.page || !doc.querySelector(dom.downloads.page)) return;
    try { const lang = String(doc.documentElement.lang || "en"); syncDownloadsLine(doc, dom.downloads, { ...coreDownloadsWords(lang), body: core345Copy(lang).downloadsEmptyBody }, downloadsHeadlineNow3427, lang); } catch { /* Steam's page as it is. */ }
    // 3.4.0: nothing at all on the page (no top area, no item): Core's message in its middle.
    try { const lang = String(doc.documentElement.lang || "en"); syncDownloadsEmpty(doc, dom.downloads, { ...coreDownloadsWords(lang), body: core345Copy(lang).downloadsEmptyBody }); } catch { /* Steam's page as it is. */ }
  }

  // 3.4.0 (UI Tour 06-library.png): every Core-styled tab row (the Library's, Home's, a game page's) fits between its
  // L1 and R1 keys (coreUiStyles.ts tabRowExtrasCss). When its tabs are wider than the row, the row's scroller keeps the
  // selected tab whole in view (as Steam's own rows do) and a tab its edges would cut is not drawn until scrolled in.
  // 3.4.10 (queue 6): a short history of tab-row states for the snapshot (diagnostics.tabRows), written on change only.
  let lastTabRow = "";
  function noteTabRow(entry: Omit<NonNullable<CoreUiDiagnostics["tabRows"]>[number], "at">) {
    const key = JSON.stringify(entry);
    if (key === lastTabRow) return;
    lastTabRow = key;
    const list = diagnostics.tabRows ?? (diagnostics.tabRows = []);
    list.push({ at: Date.now(), ...entry });
    if (list.length > 24) list.splice(0, list.length - 24);
  }
  // 3.4.15 (item 2, TV photo: with the focus on the Library's tab row only five tabs drawn, a gap to R1, the grid frozen
  // mid-transition with covers doubled and translucent): while the focus is in the row, Steam scrolls the focused tab into
  // view on every move, and Core's pass put the row back at 0 and re-marked tabs as cut from that moving read, so the two
  // fought (each write another mutation, another pass) and the page stopped painting mid-transition. Now: a row that holds
  // the focus is never scrolled by Core (Steam places it), and a tab is hidden as cut only when two passes in a row agree.
  const tabCutVotes = new WeakMap<Element, string>();
  function markTabRows(doc: Document, dom: CoreUiSheet["dom"]) {
    if (!dom.tabRow || !dom.tab) return;
    let rows: Element[] = [];
    try { rows = Array.from(doc.querySelectorAll(dom.tabRow)).slice(0, 4); } catch { rows = []; }
    for (const row of rows) {
      try {
        const tabs = Array.from(row.querySelectorAll(dom.tab)).slice(0, 40) as HTMLElement[];
        const scroller = tabs[0]?.parentElement as HTMLElement | null;
        if (!scroller) continue;
        const own = tabs.filter(tab => tab.parentElement === scroller);
        // 3.4.8 (queue 43): the density step from the distinct tab names, written before measuring.
        const step = String(tabDensityStep(own.map(tab => String(tab.textContent ?? ""))));
        if (scroller.getAttribute(TAB_DENSITY_ATTRIBUTE) !== step) scroller.setAttribute(TAB_DENSITY_ATTRIBUTE, step);
        const box = scroller.getBoundingClientRect();
        const view = { left: box.left, right: box.left + scroller.clientWidth };
        // 3.4.10 (queue 6): overflow read from the tabs' own boxes (scrollLeft taken out), never scrollWidth: the last
        // tab's name plate bleeds past it, so a row whose tabs all fit read as overflowing whenever the last tab was picked.
        const spans = own.map(tab => { const r = tab.getBoundingClientRect(); return { left: r.left + scroller.scrollLeft, right: r.right + scroller.scrollLeft }; });
        const overflowing = tabsOverflow(view, spans);
        // 3.4.22 (Z14): a row whose tabs all fit clips instead of scrolling (coreUiStyles.ts library3422Css).
        if (!overflowing !== scroller.hasAttribute(TABS_FIT_ATTRIBUTE)) scroller.toggleAttribute(TABS_FIT_ATTRIBUTE, !overflowing);
        // A row that fits is never left scrolled (a bleed-driven scroll, or Steam's own, cut ALL GAMES at the left edge).
        let focusedRow = false;
        try { focusedRow = !!row.querySelector(".gpfocus, :focus-visible") || row.matches(".gpfocuswithin, :focus-within"); } catch { focusedRow = false; }
        const resetScroll = !overflowing && !focusedRow && scroller.scrollLeft !== 0;
        if (resetScroll) scroller.scrollLeft = 0;
        if (overflowing && !focusedRow) {
          const selected = dom.tabSelected ? own.find(tab => tab.matches(`${dom.tab}${dom.tabSelected}`) || tab.getAttribute("aria-selected") === "true") : undefined;
          if (selected) {
            const rect = selected.getBoundingClientRect();
            const next = revealScrollLeft(scroller.scrollLeft, view, { left: rect.left, right: rect.right }, undefined, scroller.scrollWidth - scroller.clientWidth);
            if (Math.abs(next - scroller.scrollLeft) > 1) scroller.scrollLeft = next;
          }
        }
        const read = overflowing ? clippedTabs(view, own.map(tab => { const r = tab.getBoundingClientRect(); return { left: r.left, right: r.right }; })) : [];
        const vote = read.join(",");
        const agreed = tabCutVotes.get(scroller) === vote;
        tabCutVotes.set(scroller, vote);
        const cut = new Set(agreed || !read.length ? read : own.map((tab, index) => tab.hasAttribute(TAB_CLIPPED_ATTRIBUTE) && read.includes(index) ? index : -1).filter(index => index >= 0));
        own.forEach((tab, index) => {
          if (cut.has(index) !== tab.hasAttribute(TAB_CLIPPED_ATTRIBUTE)) tab.toggleAttribute(TAB_CLIPPED_ATTRIBUTE, cut.has(index));
        });
        noteTabRow({ tabs: own.length, density: step, overflow: overflowing, scroll: Math.round(scroller.scrollLeft), reset: resetScroll,
          sw: Math.round(scroller.scrollWidth), cw: Math.round(scroller.clientWidth), cut: [...cut], selected: own.findIndex(tab => tab.getAttribute("aria-selected") === "true" || (!!dom.tabSelected && tab.matches(`${dom.tab}${dom.tabSelected}`))) });
      } catch { /* Steam's row as it is. */ }
    }
  }

  // 3.4.5 (the 3.4.4 tour): a non-Steam game's page drops Steam's "is unavailable because it is a non-Steam game"
  // notice (coreUiDom.ts hideNonSteamNotice). The patterns come from Steam's own words in its language, read once.
  let nonSteamPatterns: RegExp[] | undefined;
  // 3.4.18 (V12): the play bar's controller-type stat, told by Steam's own words for it (coreUiDom.ts markControllerStats).
  let controllerWords: Set<string> | undefined;
  function markStatsRow(doc: Document, dom: CoreUiSheet["dom"]) {
    if (!dom.stats) return;
    if (!controllerWords) {
      controllerWords = new Set();
      try {
        const tokens = (globalThis as any).LocalizationManager?.m_mapTokens;
        if (tokens instanceof Map) for (const [key, value] of tokens.entries()) {
          if (/controller/i.test(String(key)) && typeof value === "string" && value.length <= 24 && !/[{%]/.test(value)) controllerWords.add(value.replace(/\s+/g, " ").trim().toLowerCase());
          if (controllerWords.size > 64) break;
        }
      } catch { /* Core's own words only. */ }
    }
    try { for (const row of Array.from(doc.querySelectorAll(dom.stats)).slice(0, 4)) markControllerStats(row, controllerWords); } catch { /* The row as Steam draws it. */ }
  }
  function markNonSteamPage(doc: Document, path: string) {
    const appid = appIdFromPath(path);
    if (!appid) return;
    try {
      const overview = (globalThis as any).appStore?.GetAppOverviewByAppID?.(appid);
      if (!isShortcutApp(appid, overview)) return;
      if (!nonSteamPatterns) {
        const manager = (globalThis as any).LocalizationManager;
        const tokens = manager?.m_mapTokens instanceof Map ? manager.m_mapTokens.entries() : undefined;
        nonSteamPatterns = nonSteamNoticePatterns(tokens);
      }
      const root = doc.querySelector("[data-react-nav-root]") ?? doc.body;
      if (root.querySelector?.(".romm-core-page, .romm-game-view")) return;
      hideNonSteamNotice(root, nonSteamPatterns);
    } catch { /* Steam's notice stays. */ }
  }

  // 3.4.0 (UI Tour 22-game-rom.png): a game page whose header shows no art at all (a non-Steam shortcut Steam never
  // fetched art for) gets the game's cover blurred and dimmed in its place, else black with the Starfield
  // (coreUiStyles.ts heroFallbackCss, the "game-hero-stars" host). Covers are tried once per app, one at a time.
  const heroCovers = new Map<number, { urls: string[]; tried: number; loaded?: string; loading?: boolean }>();
  function markGameHero(doc: Document, dom: CoreUiSheet["dom"], path: string) {
    if (!dom.gameHeader) return;
    let header: HTMLElement | null = null;
    try { header = doc.querySelector(dom.gameHeader) as HTMLElement | null; } catch { header = null; }
    if (!header) return;
    const appid = appIdFromPath(path);
    try {
      const images = (dom.gameHeaderImage ? Array.from(header.querySelectorAll(dom.gameHeaderImage)) : Array.from(header.querySelectorAll("img"))).slice(0, 6) as HTMLImageElement[];
      const hasArt = heroHasArt(images.map(image => { const r = image.getBoundingClientRect(); return { naturalWidth: image.naturalWidth, complete: image.complete, width: r.width, height: r.height }; }));
      let covers = appid ? heroCovers.get(appid) : undefined;
      if (!hasArt && appid && !covers) {
        let urls: string[] = [];
        try { urls = favoriteArt(appid, (globalThis as any).appStore).portrait.slice(0, 6); } catch { urls = []; }
        covers = { urls, tried: 0 };
        heroCovers.set(appid, covers);
        if (heroCovers.size > 40) heroCovers.delete(heroCovers.keys().next().value as number);
      }
      // 3.4.8 (queue 10): box art standing in as the hero is shown as the blurred cover backdrop, never blown up.
      const boxArt = hasArt ? heroBoxArt(images.map(image => ({ naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, complete: image.complete, src: image.currentSrc || image.src }))) : undefined;
      if (boxArt && appid) {
        covers = { urls: [boxArt], tried: 0, loaded: boxArt };
        heroCovers.set(appid, covers);
      }
      const state = boxArt ? "cover" : heroFallback(hasArt, covers ? { tried: covers.tried, total: covers.urls.length, loaded: covers.loaded } : { tried: 0, total: 0 });
      if (state === "pending" && covers && !covers.loading) {
        const entry = covers, url = entry.urls[entry.tried];
        entry.loading = true;
        const probe = new (doc.defaultView?.Image ?? Image)();
        probe.onload = () => { entry.loading = false; if (probe.naturalWidth > 0) entry.loaded = url; else entry.tried++; };
        probe.onerror = () => { entry.loading = false; entry.tried++; };
        probe.src = url;
      }
      const shown = state === "cover" || state === "stars" ? state : undefined;
      if (shown) { if (header.getAttribute(HERO_FALLBACK_ATTRIBUTE) !== shown) header.setAttribute(HERO_FALLBACK_ATTRIBUTE, shown); }
      else if (header.hasAttribute(HERO_FALLBACK_ATTRIBUTE)) header.removeAttribute(HERO_FALLBACK_ATTRIBUTE);
      const cover = state === "cover" && covers?.loaded ? `url("${covers.loaded.replace(/["\\\n]/g, "")}")` : "";
      if (cover) { if (header.style.getPropertyValue(HERO_COVER_VAR) !== cover) header.style.setProperty(HERO_COVER_VAR, cover); }
      else if (header.style.getPropertyValue(HERO_COVER_VAR)) header.style.removeProperty(HERO_COVER_VAR);
    } catch { /* Steam's header as it is. */ }
  }

  // Settings guard notes: the largest finding of this pass (pages/controls/hidden rows), noted only when it changes.
  function noteSettingsGuard(seen: string[]) {
    if (!seen.length) return;
    const best = settingsGuardSummary(seen);
    if (best) coreNote("settings-guard", `[Core] Settings guard: ${best}`);
  }

  function reduced(doc: Document): boolean {
    try { return doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; }
  }

  function shown(surface: Surface): boolean {
    try {
      const { element, doc } = surface;
      if (!element.isConnected || doc.visibilityState === "hidden") return false;
      const rect = element.getBoundingClientRect();
      const view = doc.defaultView;
      const width = view?.innerWidth ?? Infinity, height = view?.innerHeight ?? Infinity;
      if (!(rect.width > 0 && rect.height > 0) || rect.right <= 0 || rect.bottom <= 0 || rect.left >= width || rect.top >= height) return false;
      if (rect.width * rect.height < surface.host.minArea) return false;
      // 3.5.1 (BE5): Quick Access's hosts are not live while the Steam menu is the open side menu outside a game.
      if (!qamHostLive(surface.host.id, read(() => doc.documentElement.getAttribute(CORE_SIDE_OPEN_ATTRIBUTE)) as string | null | undefined, read(() => doc.documentElement.hasAttribute(CORE_GAME_RUNNING_ATTRIBUTE)) !== false)) return false;
      // A closed Steam menu can stay in place with an ancestor hidden or faded out: Chromium's checkVisibility sees
      // through ancestors (display, visibility, opacity), getComputedStyle only sees the element.
      const check = (element as any).checkVisibility;
      if (typeof check === "function" && check.call(element, { checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true }) === false) return false;
      const style = view?.getComputedStyle?.(element);
      if (style && (style.visibility === "hidden" || style.display === "none" || String(style.opacity ?? "1") === "0")) return false;
      // 3.3.8: a plugin's page counts only while its plugin paints it (CORE-UI.md, "Hosts from other plugins": the
      // plugin paints its own page black). A page left behind after its plugin's stylesheet went is not a surface.
      if (surface.host.source === "plugin" && style && transparent(style.backgroundColor)) return false;
      return true;
    } catch { return false; }
  }

  function transparent(colour: unknown): boolean {
    if (typeof colour !== "string" || !colour) return false;
    const value = colour.replace(/\s+/g, "").toLowerCase();
    return value === "transparent" || /^rgba\(\d+,\d+,\d+,0(\.0*)?\)$/.test(value);
  }

  // 3.3.8 (TV: a black, starry band stayed over every page after a ROM page closed): a canvas is visible only while
  // its surface is on screen (data-core-ui-live; without it the stylesheet hides the canvas), and its host is always its
  // containing block, so a canvas can never outlive or reach outside the element it belongs to.
  function setLive(surface: Surface, live: boolean) {
    try {
      if (live) { if (surface.canvas.getAttribute(CORE_UI_LIVE_ATTRIBUTE) !== "1") surface.canvas.setAttribute(CORE_UI_LIVE_ATTRIBUTE, "1"); }
      else if (surface.canvas.getAttribute(CORE_UI_LIVE_ATTRIBUTE) !== null) surface.canvas.removeAttribute(CORE_UI_LIVE_ATTRIBUTE);
    } catch { /* Gone with its window. */ }
  }

  function containingBlock(surface: Surface) {
    try {
      if (surface.doc.defaultView?.getComputedStyle?.(surface.element).position === "static") {
        if (surface.position === undefined) surface.position = surface.element.style.position;
        surface.element.style.position = "relative";
      }
    } catch { /* Left as it is. */ }
  }

  // Every surface whose element left the page, or whose canvas left its element, is released; every Starfield canvas
  // that belongs to no live surface is removed; a surface off screen has its canvas hidden.
  function sweep(docs?: Document[]) {
    for (const surface of [...surfaces.values()]) {
      // 3.3.14 (TV: stars took over the bottom of the screen): an element that no longer matches its host's selector
      // (Steam drops the footer's Opaque class on game pages) is no longer that surface; its canvas goes with it.
      if (!surface.element.isConnected || surface.canvas.parentElement !== surface.element || (docs && !docs.includes(surface.doc))
        || !stillHost(surface.element, surface.host.selector)) { release(surface); continue; }
      if (!shown(surface)) { setLive(surface, false); surface.still = false; }
    }
    const known = new Set<any>([...surfaces.values()].map(surface => surface.canvas));
    for (const doc of docs ?? [...new Set([...surfaces.values()].map(surface => surface.doc))]) {
      let stray: Element[] = [];
      try { stray = Array.from(doc.querySelectorAll(`[${CORE_UI_STARS_ATTRIBUTE}]`)); } catch { stray = []; }
      for (const canvas of stray) if (String(canvas.tagName).toLowerCase() === "canvas" && !known.has(canvas)) { try { canvas.remove(); } catch { /* Gone already. */ } }
    }
  }

  // 3.3.9 (TV: "pressing down from the play bar must jump fully to screen two, the tab row at the top"): when focus
  // moves from the play bar into the rest of a game page, the page scrolls so screen two starts at the top (its tab row
  // when there is one); back up into the play bar, it scrolls to screen one. The Collector does the same on a ROM page,
  // so a ROM page is left to it.
  function watchGameView(doc: Document, dom: CoreUiSheet["dom"]) {
    if (focusWatch.has(doc) || !dom.playSection || !dom.appContainer) return;
    let inBar = false;
    const handler = (event: any) => {
      try {
        const target = event?.target as Element | null;
        const page = target?.closest?.(dom.appContainer!);
        if (!page || page.querySelector(".romm-core-page")) { inBar = false; return; }
        const bar = page.querySelector(dom.playSection!);
        const nowInBar = !!bar && (bar === target || bar.contains(target));
        if (nowInBar === inBar) return;
        inBar = nowInBar;
        const scroller = scrollParent(page, doc);
        if (!scroller) return;
        if (nowInBar) { smoothScroll(scroller, 0); return; }
        const anchor = (dom.tabRow ? page.querySelector(dom.tabRow) : null) ?? (bar?.nextElementSibling as Element | null) ?? null;
        if (!anchor) return;
        // 3.4.20 (X8): the row's black band above it is its own border now (coreUiStyles.ts "3.4.20 (X8)"): the names
        // rest where they did, the border tucked under the top bar.
        let band = 0;
        try { band = parseFloat(String(doc.defaultView?.getComputedStyle?.(anchor)?.borderTopWidth ?? "0")) || 0; } catch { band = 0; }
        const offset = anchor.getBoundingClientRect().top - scroller.getBoundingClientRect().top + band;
        smoothScroll(scroller, scroller.scrollTop + offset - GAME_VIEW_TOP_INSET);
      } catch { /* Steam's own scrolling stands. */ }
    };
    try { doc.addEventListener("focusin", handler, true); focusWatch.set(doc, handler); } catch { /* Steam's own scrolling stands. */ }
  }

  // 3.3.10 (TV: the clock, weather and search sat over Home's tiles): the top bar slides out once the page under it has
  // scrolled past its first screen, and comes back near the top. A page scroller is an element that scrolls vertically
  // and is at least 60% of the window tall (a shelf or carousel scrolling sideways never counts). Checked on every
  // scroll (one capture listener per document) and on every sync, so a route change that removes the scroller brings
  // the bar back.
  function pageScroller(element: any, doc: Document): boolean {
    try {
      const height = Number(doc.defaultView?.innerHeight) || 0;
      return !!element && element.nodeType === 1 && element.clientHeight >= height * 0.6 && element.scrollHeight > element.clientHeight + 1;
    } catch { return false; }
  }
  // 3.3.15 (Home review P1): "hidden", "backed" (a black band fading down behind the bar, while Home's page is scrolled:
  // the scrolled-up row and the tiles no longer show under the clock), or nothing.
  function applyHeader(doc: Document, dom: CoreUiSheet["dom"], hidden: boolean, backed = false) {
    if (!dom.header) return;
    let found: Element[] = [];
    try { found = Array.from(doc.querySelectorAll(dom.header)).slice(0, 4); } catch { found = []; }
    const state = headerState(hidden, backed);
    // 3.4.25 (AF7): whether any bar's state changed (the focus marks follow only a change, below).
    let headerChanged = false;
    for (const element of found) {
      try {
        if (state) { if (element.getAttribute(CORE_UI_HEADER_ATTRIBUTE) !== state) { element.setAttribute(CORE_UI_HEADER_ATTRIBUTE, state); headerChanged = true; } }
        else if (element.getAttribute(CORE_UI_HEADER_ATTRIBUTE) !== null) { element.removeAttribute(CORE_UI_HEADER_ATTRIBUTE); headerChanged = true; }
        chromes.add(element);
        // 3.4.18 (V27b): Steam's indicator is marked and hidden whatever Core's reading of the download says (3.4.15 hid
        // it only while Core showed a ring, so a patching download showed Steam's square icon and no ring).
        markHeaderDownload(element);
      } catch { /* The bar stays as it is. */ }
    }
    // 3.4.24 (AD1): the footer's stars follow the bar's "backed" state (a focus-state :has() mark).
    // 3.4.25 (AF7, tour 3.4.24: has-marks-focus ran 58-81 times a second during every Library scroll, 15-27 ms/s): this
    // runs once per scroll frame (updateHeader), so it re-marked on every scroll tick though the bar's state had not
    // changed. The focus marks are now re-written only when it changes (a focus move still re-marks: focusin).
    if (headerChanged && hasState.has(doc)) markHasSoon(doc, "focus");
  }
  function headerHeight(doc: Document, dom: CoreUiSheet["dom"]): number {
    try { const bar = dom.header ? doc.querySelector(dom.header) : null; return bar ? Math.round(bar.getBoundingClientRect().height) || 0 : 0; } catch { return 0; }
  }
  function updateHeader(doc: Document, dom: CoreUiSheet["dom"], scroller?: Element) {
    const watch = scrollWatch.get(doc);
    if (!watch) return;
    if (scroller) watch.scroller = scroller;
    let hidden = false, past = false;
    const current: any = watch.scroller;
    if (current && current.isConnected !== false && pageScroller(current, doc)) {
      // 3.4.19 (W19): never on a game page (Steam's or a ROM's): the top bar shows on every tab.
      let page: string | null = null;
      try { page = doc.documentElement.getAttribute("data-core-page"); } catch { page = null; }
      // 3.4.19 (W20): Home's screen two keeps the bar as well (its screen one is in the document while Home shows).
      try { if (!page && doc.querySelector("[data-core-home-one]")) page = "home"; } catch { /* As read. */ }
      hidden = headerHiddenOnPage(page, Number(current.scrollTop) || 0, Number(doc.defaultView?.innerHeight) || 0, headerHeight(doc, dom), watch.hidden);
      past = pageScrolledPast(Number(current.scrollTop) || 0, Number(doc.defaultView?.innerHeight) || 0);
    } else watch.scroller = undefined;
    try { if (past !== doc.documentElement.hasAttribute(CORE_PAGE_SCROLLED_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_PAGE_SCROLLED_ATTRIBUTE, past); } catch { /* The footer stays as it is. */ }
    watch.hidden = hidden;
    const scrolled = homeScrolled(doc, watch);
    applyHeader(doc, dom, hidden, !hidden && scrolled);
    // 3.4.8 (queue 38): Home's L1/R1 row only once the page has scrolled down from screen one (coreUiStyles.ts).
    try {
      const want = homeTabsHidden(!!doc.querySelector("[data-core-home-one]"), scrolled);
      const root = doc.documentElement;
      if (want) { if (root.getAttribute(CORE_HOME_TABS_ATTRIBUTE) !== "hidden") root.setAttribute(CORE_HOME_TABS_ATTRIBUTE, "hidden"); }
      else if (root.hasAttribute(CORE_HOME_TABS_ATTRIBUTE)) root.removeAttribute(CORE_HOME_TABS_ATTRIBUTE);
    } catch { /* The row stays as it is. */ }
    // 3.4.19 (W20b): which Home page shows ("home" / "consoles"), on the root element (CORE_HOME_PAGE_ATTRIBUTE).
    try {
      const one = doc.querySelector("[data-core-home-one]")?.getAttribute("data-core-home-one") ?? "";
      const root = doc.documentElement;
      if (one) { if (root.getAttribute(CORE_HOME_PAGE_ATTRIBUTE) !== one) root.setAttribute(CORE_HOME_PAGE_ATTRIBUTE, one); }
      else if (root.hasAttribute(CORE_HOME_PAGE_ATTRIBUTE)) root.removeAttribute(CORE_HOME_PAGE_ATTRIBUTE);
    } catch { /* The keys stay as they are. */ }
    // 3.4.16 (T2): screen one's row scrolled up past the top fades out (coreHomeScreen.tsx).
    try {
      const row = scrolled ? doc.querySelector("[data-core-home-one] .core-row") : null;
      const r = row?.getBoundingClientRect();
      const off = !!r && homeRowOff(r.top, r.bottom);
      if (off !== doc.documentElement.hasAttribute(CORE_HOME_ONE_OFF_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_HOME_ONE_OFF_ATTRIBUTE, off);
    } catch { /* The row stays shown. */ }
  }
  // Whether Home's page (screen one: data-core-home-one, either Home page) has moved down from its top.
  function homeScrolled(doc: Document, watch: { home?: Element }): boolean {
    try {
      const one = doc.querySelector("[data-core-home-one]");
      if (!one) { watch.home = undefined; return false; }
      if (!watch.home || !(watch.home as any).isConnected || !watch.home.contains(one)) watch.home = scrollParent(one, doc);
      return Number((watch.home as any)?.scrollTop) > HOME_BACKED_AFTER_PX;
    } catch { return false; }
  }
  function watchScroll(doc: Document, dom: CoreUiSheet["dom"]) {
    if (!dom.header) return;
    if (scrollWatch.has(doc)) { updateHeader(doc, dom); return; }
    // 3.4.20 (X10): a scroll event fires many times a frame while the Library scrolls; the header (a layout read and a
    // few document queries) is updated once a frame, for the last page scroller that scrolled.
    let frame: any, latest: Element | undefined;
    const view: any = doc.defaultView;
    const run = () => {
      frame = undefined;
      const target = latest; latest = undefined;
      try { updateHeader(doc, sheet?.dom ?? dom, target); } catch { /* The bar stays as it is. */ }
    };
    const handler = (event: any) => {
      try {
        lastScrollAt = deps.now();
        const target = event?.target;
        // 3.3.15: Home's own scroller may be shorter than a page scroller; any scroll re-checks the backing.
        if (pageScroller(target, doc)) latest = target;
        if (frame === undefined) frame = typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(run) : (run(), undefined);
      } catch { /* The bar stays as it is. */ }
    };
    try { doc.addEventListener("scroll", handler, true); scrollWatch.set(doc, { handler, hidden: false }); } catch { /* The bar stays visible. */ }
  }

  // 3.3.10 (the approved board): Home's pages are two screens each, like the game view. Focus moving from screen one
  // (Core's row, data-core-home-one) to anything below it scrolls the page so screen two starts at the top (Home's tab
  // row, or the Consoles page's games); back into screen one, the page scrolls to its top.
  // 3.3.10 (approved addition): on screen two, B, or up from its top row (Home's tab row; the Consoles page's games),
  // goes straight back to screen one: focus returns to the tile it left, and the same scroll brings screen one back.
  // On screen one B stays Steam's.
  function screenTwoOf(target: Element, dom: CoreUiSheet["dom"]): { two: Element | null; topRow: boolean } {
    const consoles = target.closest("[data-core-home-two]");
    if (consoles) return { two: consoles, topRow: !!target.closest(".core-two-row") };
    const tabbed = dom.tabbedPage ? target.closest(dom.tabbedPage) : null;
    if (!tabbed || !tabbed.querySelector("[data-core-home-tab]")) return { two: null, topRow: false };
    return { two: tabbed, topRow: !!(dom.tabRow && target.closest(dom.tabRow)) };
  }
  function watchHomeScreens(doc: Document, dom: CoreUiSheet["dom"]) {
    if (homeWatch.has(doc)) return;
    let inOne = true;
    let lastTile: Element | null = null;
    const back = (event: any) => {
      try {
        const target = ((doc as any).activeElement ?? event?.target) as Element | null;
        const one = doc.querySelector("[data-core-home-one]");
        if (!one || !target || typeof (target as any).closest !== "function" || one.contains(target)) return;
        const where = screenTwoOf(target, sheet?.dom ?? dom);
        if (!backToScreenOne(event?.detail?.button, { inTwo: !!where.two, inTopRow: where.topRow })) return;
        const tile = (lastTile && (lastTile as any).isConnected && one.contains(lastTile) ? lastTile : one.querySelector(".core-tile")) as any;
        if (!tile?.focus) return;
        event.preventDefault?.(); event.stopPropagation?.();
        tile.focus();
      } catch { /* Steam's own navigation stands. */ }
    };
    const handler = (event: any) => {
      try {
        const target = event?.target as Element | null;
        const one = doc.querySelector("[data-core-home-one]");
        if (!one || !target || typeof (target as any).closest !== "function") return;
        const nowInOne = one.contains(target);
        if (nowInOne && target.closest(".core-tile")) lastTile = target.closest(".core-tile");
        if (nowInOne === inOne) return;
        const scroller = scrollParent(one, doc);
        if (!scroller) { inOne = nowInOne; return; }
        // 3.3.14: each scroll is settled after Steam's own scroll-into-view (settleScroll), so it is never left halfway.
        const timer = (run: () => void, ms: number) => (doc.defaultView as any)?.setTimeout?.(run, ms);
        if (nowInOne) {
          inOne = true; smoothScroll(scroller, 0);
          settleScroll(scroller, 0, () => inOne && one.isConnected && one.contains((doc as any).activeElement), timer);
          return;
        }
        const two = screenTwoOf(target, dom).two;
        if (!two || !scroller.contains(two)) { inOne = nowInOne; return; }
        inOne = false;
        const goal = screenTwoGoal(scroller, two);
        smoothScroll(scroller, goal);
        settleScroll(scroller, goal, () => !inOne && two.isConnected && two.contains((doc as any).activeElement), timer);
      } catch { /* Steam's own scrolling stands. */ }
    };
    // 3.4.13 polish: a page left resting with screen one's row cut by the top bar (a scroll Core did not make, one cut
    // short, a tab switch that changed screen two's height) is moved once the scrolling stops (homeSnapTarget).
    let snapTimer: any;
    const snap = () => {
      try {
        const one = doc.querySelector("[data-core-home-one]");
        const scroller = one ? scrollParent(one, doc) : undefined;
        if (!one || !scroller) return;
        const d = sheet?.dom ?? dom;
        const content = doc.querySelector("[data-core-home-tab]");
        const two = scroller.querySelector("[data-core-home-two]") ?? (content && d.tabbedPage ? content.closest(d.tabbedPage) : null);
        if (!two || !scroller.contains(two)) return;
        const row = one.querySelector(".core-row") ?? one;
        const origin = scroller.getBoundingClientRect().top;
        const twoTop = screenTwoGoal(scroller, two);
        const rowTop = Number(scroller.scrollTop) + Math.round(row.getBoundingClientRect().top - origin);
        const band = Math.max(headerHeight(doc, d), 0) + HOME_SNAP_BAND_PAD_PX;
        const goal = homeSnapTarget({ scrollTop: Number(scroller.scrollTop) || 0, twoTop, maxTop: Number(scroller.scrollHeight) - Number(scroller.clientHeight), rowTop, band });
        if (goal === undefined) return;
        smoothScroll(scroller, goal);
        settleScroll(scroller, goal, () => one.isConnected, (run, ms) => (doc.defaultView as any)?.setTimeout?.(run, ms));
      } catch { /* Left where it is. */ }
    };
    const onScroll = (event: any) => {
      try {
        const one = doc.querySelector("[data-core-home-one]");
        if (!one || !event?.target?.contains?.(one)) return;
        const view: any = doc.defaultView;
        view?.clearTimeout?.(snapTimer);
        snapTimer = view?.setTimeout?.(snap, HOME_SNAP_IDLE_MS);
      } catch { /* Left where it is. */ }
    };
    try {
      doc.addEventListener("focusin", handler, true);
      doc.addEventListener("vgp_onbuttondown", back, true);
      doc.addEventListener("scroll", onScroll, true);
      homeWatch.set(doc, () => {
        doc.removeEventListener("focusin", handler, true); doc.removeEventListener("vgp_onbuttondown", back, true); doc.removeEventListener("scroll", onScroll, true);
        try { (doc.defaultView as any)?.clearTimeout?.(snapTimer); } catch { /* Gone. */ }
      });
    } catch { /* Steam's own scrolling stands. */ }
  }
  // 3.3.14: Core's own scroll areas reach their top and bottom again (CORE_SCROLL_AREAS, scrollEdge, settleScroll).
  const edgeWatch = new Map<Document, () => void>();
  // 3.4.16 (G1): focus moving along a tab row opens that tab (coreTabFollow.ts).
  const tabFollowWatch = new Map<Document, () => void>();
  const motionWatch = new Map<Document, () => void>(); // 3.4.25 (AE4, AE6)
  // 3.4.21 (Y1): the Library keeps its focused cover on screen (coreLibraryKeeper.ts).
  const keeperWatch = new Map<Document, () => void>();
  // 3.4.28 (BA3/BC5): the play bar's still guard (corePages3428.ts installPlayBarStill3428).
  const playBarStillWatch = new Map<Document, () => void>();
  function watchScrollEdges(doc: Document) {
    if (edgeWatch.has(doc)) return;
    // 3.4.15 (item 33): with the D-pad held, Steam moves the focus every few frames; only the move a frame ends on is
    // checked (one check per frame, the latest target), and the check itself reads a few nodes (edgeOf).
    let pending: any, frame: any;
    const view: any = doc.defaultView;
    const check = () => {
      frame = undefined;
      const event = pending; pending = undefined;
      try {
        const target = event?.target as any;
        const area = target?.closest?.(CORE_SCROLL_AREAS);
        if (!area) return;
        const scroller = scrollParent(target, doc);
        if (!scroller || !scroller.contains(area) && !area.contains(scroller)) return;
        const edge = edgeOf(scroller, target);
        if (!edge) return;
        const goal = () => edge === "first" ? 0 : Math.max(0, Number(scroller.scrollHeight) - Number(scroller.clientHeight));
        settleScroll(scroller, goal, () => (doc as any).activeElement === target || target.contains?.((doc as any).activeElement),
          (run, ms) => (doc.defaultView as any)?.setTimeout?.(run, ms));
      } catch { /* Steam's own scrolling stands. */ }
    };
    const handler = (event: any) => {
      pending = { target: event?.target };
      if (frame !== undefined) return;
      frame = typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(check) : (check(), undefined);
    };
    try {
      doc.addEventListener("focusin", handler, true);
      edgeWatch.set(doc, () => { doc.removeEventListener("focusin", handler, true); if (frame !== undefined) { try { view?.cancelAnimationFrame?.(frame); } catch { /* Gone. */ } } });
    } catch { edgeWatch.set(doc, () => {}); }
  }
  // 3.3.13 (item 26): wrap-around up / down on Quick Access's rail and in the Steam menu (coreQamRail.ts, installWrapNav).
  const wrapWatch = new Map<Document, () => void>();
  function watchWrap(doc: Document) {
    if (wrapWatch.has(doc)) return;
    try {
      wrapWatch.set(doc, installWrapNav(doc, () => {
        const dom = sheet?.dom ?? {};
        return [{ list: dom.qamRail, item: dom.qamTab }, { list: dom.menu, item: dom.menuItem }];
      }));
    } catch { wrapWatch.set(doc, () => {}); }
  }

  // 3.4.24 (AD12, joint list 7): Settings' rows the controller could not reach (coreSettingsNav3424.ts).
  const settingsNavWatch = new Map<Document, () => void>();
  function watchSettingsNav(doc: Document) {
    if (settingsNavWatch.has(doc)) return;
    try { settingsNavWatch.set(doc, installSettingsNav(doc, () => sheet?.dom?.settingsPage)); } catch { settingsNavWatch.set(doc, () => {}); }
  }

  function watchQamRail(doc: Document) {
    if (railWatch.has(doc)) return;
    try {
      railWatch.set(doc, installQamRail(doc, () => {
        const dom = sheet?.dom ?? {};
        return { menu: dom.qamMenu, rail: dom.qamRail, tab: dom.qamTab, selected: dom.qamTabSelected };
      }));
    } catch { railWatch.set(doc, () => {}); }
  }

  // 3.3.11: the Quick Access Menu takes the width of the part of its window that is on screen, so the rail (the
  // reversed row's last item) sits at the visible right edge (coreQamRail.ts, measureQamVisible).
  const qamSized = new Set<HTMLElement>();
  let qamWidenTried = new WeakSet<object>();
  // 3.5.5 (item 2): the Quick Access panels Core sized, and the windows' sizes at that time (qamSizeDue).
  const qamSeen = new WeakSet<object>();
  let qamSizeKey = "";
  function qamSizeNeeded(docs: Document[], dom: CoreUiSheet["dom"]): boolean {
    if (!dom.qamMenu) return false;
    let unseen = false;
    const sizes: string[] = [];
    for (const doc of docs) {
      try {
        const view: any = doc.defaultView;
        sizes.push(`${Number(view?.innerWidth) || 0}x${Number(view?.innerHeight) || 0}`);
        if (!unseen) for (const element of Array.from(doc.querySelectorAll(dom.qamMenu)).slice(0, 2)) if (!qamSeen.has(element)) { unseen = true; break; }
      } catch { /* Next document. */ }
    }
    const key = sizes.join(",");
    const due = qamSizeDue({ open: sideOpen === "qam", unseen, key, lastKey: qamSizeKey });
    if (due) qamSizeKey = key;
    return due;
  }
  function sizeQam(docs: Document[], dom: CoreUiSheet["dom"]) {
    if (!dom.qamMenu) return;
    const menus: Array<{ doc: Document; element: HTMLElement }> = [];
    for (const doc of docs) {
      try { for (const element of Array.from(doc.querySelectorAll<HTMLElement>(dom.qamMenu)).slice(0, 2)) { menus.push({ doc, element }); qamSeen.add(element); } } catch { /* Next document. */ }
    }
    let placeholderLeft: number | undefined, hostWidth: number | undefined, hostHeight: number | undefined;
    if (dom.qamPlaceholder) {
      for (const doc of docs) {
        if (menus.some(menu => menu.doc === doc)) continue;
        try {
          const width = Number(doc.defaultView?.innerWidth) || 0;
          const holder = doc.querySelector(dom.qamPlaceholder);
          // 3.3.13: Quick Access a little wider (coreQamRail.ts, widenQamPlaceholder); a failed attempt is not retried.
          if (holder && !qamWidenTried.has(holder)) { qamWidenTried.add(holder); try { widenQamPlaceholder(holder, edits); } catch { /* Steam's width. */ } }
          const rect = holder?.getBoundingClientRect();
          if (rect && rect.width > 0 && width > rect.left) { placeholderLeft = rect.left; hostWidth = width; hostHeight = Number(doc.defaultView?.innerHeight) || undefined; break; }
        } catch { /* Next document. */ }
      }
    }
    for (const { doc, element } of menus) {
      try {
        const view = doc.defaultView as any;
        const full = Number(view?.innerWidth) || 0;
        const visible = qamVisibleOrDefault(measureQamVisible({ placeholderLeft, hostWidth, screenX: Number(view?.screenX), screenWidth: Number(view?.screen?.width), full }), full);
        if (visible && visible < full) {
          if (element.style.getPropertyValue(CORE_QAM_VISIBLE_VAR) !== `${visible}px`) element.style.setProperty(CORE_QAM_VISIBLE_VAR, `${visible}px`);
          if (element.getAttribute(CORE_QAM_VISIBLE_ATTRIBUTE) !== "1") element.setAttribute(CORE_QAM_VISIBLE_ATTRIBUTE, "1");
          qamSized.add(element);
        } else unsizeQam(element);
        // 3.3.11: a Quick Access window as tall as the main window (the placeholder no longer leaves the top bar's and
        // the footer's room) gets a top safe area, so its first row is not where the clock sits.
        const tall = !!hostHeight && (Number(view?.innerHeight) || 0) >= hostHeight - 2;
        if (tall) { if (element.getAttribute(CORE_QAM_FULL_ATTRIBUTE) !== "1") element.setAttribute(CORE_QAM_FULL_ATTRIBUTE, "1"); qamSized.add(element); }
        else if (element.hasAttribute?.(CORE_QAM_FULL_ATTRIBUTE)) element.removeAttribute(CORE_QAM_FULL_ATTRIBUTE);
      } catch { /* Left as Steam lays it out. */ }
    }
  }
  function unsizeQam(element: HTMLElement) {
    try { element.removeAttribute(CORE_QAM_VISIBLE_ATTRIBUTE); element.removeAttribute(CORE_QAM_FULL_ATTRIBUTE); element.style.removeProperty(CORE_QAM_VISIBLE_VAR); } catch {}
    qamSized.delete(element);
  }

  // Removals (a route change, a page closing) are swept at once instead of on the next one-second sync.
  // 3.4.24 (AD1): writes the :has() marks in one document (all of them, or the focus-state ones only). A new sheet (new
  // marks) takes the old marks off first. Answers the time it took.
  function markHas(doc: Document, only?: "focus"): number {
    const marks = sheet?.hasMarks;
    let entry = hasState.get(doc);
    if (!entry) { entry = { state: newHasMarkState() }; hasState.set(doc, entry); }
    if (entry.marks !== marks) { try { clearHasMarks(doc, entry.state); } catch { /* Gone. */ } entry.state = newHasMarkState(); entry.marks = marks; only = undefined; }
    if (!marks?.length) return 0;
    const start = deps.now();
    perfTime(only ? "has-marks-focus" : "has-marks", () => { try { applyHasMarks(doc, marks, entry!.state, only); } catch { /* The next pass marks. */ } });
    return Math.max(0, deps.now() - start);
  }
  // 3.4.25 (AF7): the non-focus marks on a DOM change's parts only (coreHasMarks.ts applyHasMarksIn). Answers the time.
  function markHasIn(doc: Document, subtrees: Element[], chains: Element[]): number {
    const marks = sheet?.hasMarks;
    const entry = hasState.get(doc);
    if (!entry || !marks?.length) return 0;
    if (entry.marks !== marks) return markHas(doc);
    const start = deps.now();
    perfTime("has-marks-new", () => { try { applyHasMarksIn(doc, marks, entry.state, subtrees, chains); } catch { /* The next pass marks. */ } });
    return Math.max(0, deps.now() - start);
  }
  // Re-marks before the next frame paints (one frame asked for at a time), within the budget; a pass catches up anything
  // the budget left.
  // 3.4.25 (AF7): `scope` (a DOM change's new subtrees and changed parents) limits a non-focus run to those parts.
  // 3.5.1 (BF2): Core's time in an overlay document goes on the guard; a trip is noted once and marks the root.
  function spendGuard(doc: Document, key: string, ms: number) {
    const trip = overlayGuard().spend(key, ms, deps.now());
    if (trip) { markGuard(doc, true); coreNote(`overlay-guard:${trip.key}`, guardLine(trip)); }
  }
  function markHasSoon(doc: Document, only?: "focus", scope?: { subtrees: Element[]; chains: Element[] }) {
    const entry = hasState.get(doc);
    if (!entry || !sheet?.hasMarks?.length) return;
    const guardKey = overlayGuardKey(doc);
    if (guardKey && !overlayGuard().allow(guardKey, deps.now())) return;
    if (!only) {
      if (scope && !entry.frameFull) {
        entry.subtrees ??= new Set(); entry.chains ??= new Set();
        for (const node of scope.subtrees) entry.subtrees.add(node);
        for (const node of scope.chains) entry.chains.add(node);
      } else if (!scope) { entry.frameFull = true; entry.subtrees = undefined; entry.chains = undefined; }
    }
    if (entry.frame !== undefined) { if (!only) entry.frameFocusOnly = false; return; }
    const now = deps.now();
    if (now - hasWindowStart > 1000) { hasWindowStart = now; hasSpent = 0; }
    if (hasSpent > HAS_BUDGET_MS) { entry.subtrees = entry.chains = undefined; entry.frameFull = false; if (!only) requestPass("has-budget"); return; }
    entry.frameFocusOnly = only === "focus";
    const run = () => {
      entry.frame = undefined;
      const full = !!entry.frameFull, subtrees = entry.subtrees, chains = entry.chains;
      entry.frameFull = false; entry.subtrees = entry.chains = undefined;
      if (disposed || !styles.has(doc)) return;
      if (entry.frameFocusOnly || full || !(subtrees?.size || chains?.size)) { const spent = markHas(doc, entry.frameFocusOnly ? "focus" : undefined); hasSpent += spent; if (guardKey) spendGuard(doc, guardKey, spent); return; }
      const spent = markHasIn(doc, [...subtrees!], [...(chains ?? [])]);
      hasSpent += spent;
      if (guardKey) spendGuard(doc, guardKey, spent);
    };
    try {
      const view: any = doc.defaultView;
      entry.frame = typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(run) : undefined;
    } catch { entry.frame = undefined; }
    if (entry.frame === undefined) run();
  }
  // 3.5.6 (item 1): a press in this document (a focus move, a key) holds the stars still for STAR_INPUT_HOLD_MS.
  function watchInput(doc: Document) {
    if (inputWatch.has(doc)) return;
    const handler = () => { lastInputAt = deps.now(); };
    try {
      doc.addEventListener("focusin", handler, { capture: true, passive: true } as any);
      doc.addEventListener("keydown", handler, { capture: true, passive: true } as any);
      inputWatch.set(doc, () => { try { doc.removeEventListener("focusin", handler, true); doc.removeEventListener("keydown", handler, true); } catch { /* Gone. */ } });
    } catch { /* The stars hold for scrolls only. */ }
  }
  function watchHasFocus(doc: Document) {
    const entry = hasState.get(doc);
    if (!entry || entry.focus || !sheet?.hasMarks?.some(mark => mark.focus)) return;
    const handler = () => markHasSoon(doc, "focus");
    try { doc.addEventListener("focusin", handler, true); entry.focus = handler; } catch { /* Marked on passes. */ }
  }
  function unmarkHas(doc: Document) {
    const entry = hasState.get(doc);
    if (!entry) return;
    if (entry.focus) { try { doc.removeEventListener("focusin", entry.focus, true); } catch { /* Gone. */ } }
    if (entry.frame !== undefined) { try { (doc.defaultView as any)?.cancelAnimationFrame?.(entry.frame); } catch { /* Gone. */ } }
    try { clearHasMarks(doc, entry.state); } catch { /* Gone. */ }
    hasState.delete(doc);
  }

  // 3.5.7 (coordinator item 2): the documents a DOM change or a resize touched since their last pass, and the ones passed
  // at least once (a mutation pass skips the others: core3507.ts docNeedsPass3507).
  const pageDirty = new Set<Document>();
  const passedDocs = new WeakSet<Document>();
  const rootKey3507 = (doc: Document) => { try { const html = doc.documentElement; let key = ""; for (const name of html.getAttributeNames()) if (name !== "style") key += `${name}=${html.getAttribute(name)};`; return key; } catch { return ""; } };
  function observe(doc: Document) {
    if (observers.has(doc)) return;
    const Observer = (doc.defaultView as any)?.MutationObserver;
    if (typeof Observer !== "function" || !doc.body) return;
    try {
      // 3.4.20 (X10: the Library's heavy slowdown): Steam's virtualized Library adds and removes tiles on every scroll
      // step, and each batch ran the context-menu relabel (a document query) and a full sweep (a layout read per
      // surface and a document query). Both now run at most once a frame, and the sweep only when a surface or its
      // canvas actually left the page (isConnected: no layout).
      let added = false, removed = false, pending: any;
      const view: any = doc.defaultView;
      const flush = () => perfTime("ui-observer-flush", () => {
        pending = undefined;
        const relabel = added, check = removed;
        added = removed = false;
        try { if (relabel && lastDom.contextMenu) relabelContextMenus(doc, lastDom.contextMenu); } catch { /* The next sync relabels. */ }
        if (check && surfaces.size && [...surfaces.values()].some(surface => !surface.element.isConnected || surface.canvas.parentElement !== surface.element)) sweep();
      });
      const observer = new Observer((records: any[]) => {
        perfCount("ui-observer");
        notePanelChanges(doc, records); // 3.5.6 (item 2)
        // 3.4.22 (Z1, Z23, Z29): something new on the page (a dialog, a menu, a page's late part) asks for a DOM pass,
        // event-driven instead of the one-second loop. The Library grid's own churn (virtualized covers added and
        // removed on every scroll step) never does: nothing in the pass is needed for a cover scrolled in.
        // 3.4.22 (Z29): before this frame paints, a top bar Steam rebuilt (back on Home) gets the date and weather
        // badge and Jarvis's orb back at once, from what Core kept of them, instead of on a later pass.
        if (topBarKept.has(doc)) rehomeTopBar(doc);
        // 3.4.22 (Z23): the first DOM change of a new route (React committing the new page) runs the pass right here,
        // before that frame paints, so the page's marks (tab icons, the strip, the grid's place) are there on frame 0.
        if (routeChanged()) { passNow("route", true); return; }
        // 3.4.24 (AD1): a new element outside the Library's grid also gets its :has() marks before this frame paints.
        let fresh = false;
        // 3.4.25 (AF7): the new elements and the changed parents, so only they are marked (each element once).
        const subtrees: Element[] = [], chains: Element[] = [];
        for (const record of records) {
          if (!pageChange(record)) continue;
          fresh = true;
          if (record.target?.nodeType === 1) chains.push(record.target);
          const nodes = record.addedNodes;
          for (let i = 0; nodes && i < nodes.length && subtrees.length < 64; i++) if (nodes[i]?.nodeType === 1) subtrees.push(nodes[i]);
        }
        if (fresh) pageDirty.add(doc); // 3.5.7 (coordinator item 2)
        if (fresh && !pagePending) { pagePending = true; requestPass("mutation"); }
        if (fresh) markHasSoon(doc, undefined, subtrees.length < 64 ? { subtrees, chains } : undefined);
        // Covers scrolled into the Library's grid: only their corner badges are looked for (markCoverBadges, which keeps
        // what it scanned), at most once a second, never the whole pass.
        // 3.5.7 (item 4): back to 3.5.5's once-a-second scan. 3.5.6's per-cover queue (a layout read per cover, a flush a
        // frame) cost more on the Library (library-badges up to 5.7 ms/s, 3.5.5 3.5 ms/s), and its writes, made outside a
        // pass, came back to this observer as page changes. The scan's own records are dropped after it.
        if (!badgesPending && lastDom.capsule && libraryScrollers.size && records.some(record => record?.addedNodes?.length && [...libraryScrollers].some(scroller => (scroller as any).contains?.(record.target)))) {
          badgesPending = true;
          later(() => { badgesPending = false; perfTime("library-badges", () => { try { markCoverBadges(Array.from(doc.querySelectorAll(`[${CORE_LIBRARY_SCROLLER_ATTRIBUTE}] ${lastDom.capsule}`)).slice(0, 120)); } catch { /* Steam's badges stay. */ } }); for (const observer of observers.values()) { try { observer.takeRecords?.(); } catch { /* Gone. */ } } }, 1000);
        }
        // 3.3.11: a context menu that just opened shows Core's names at once, not after the next sync.
        if (!added && lastDom.contextMenu && records.some(record => record?.addedNodes?.length)) added = true;
        if (!removed && surfaces.size && records.some(record => record?.removedNodes?.length)) removed = true;
        if ((added || removed) && pending === undefined) {
          try { pending = typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(flush) : (flush(), undefined); } catch { pending = undefined; flush(); }
        }
      });
      observer.observe(doc.body, { childList: true, subtree: true });
      observers.set(doc, observer);
      // 3.4.22 (Z1): a window resized asks for a pass (the one-second loop no longer reads sizes).
      try { view?.addEventListener?.("resize", () => { pageDirty.add(doc); requestPass("resize"); }, { passive: true }); } catch { /* The route watch still passes. */ }
    } catch { /* The one-second sync still sweeps. */ }
  }

  // Where the canvas goes: at the surface's scroll position, and for the Steam menu and Quick Access from the
  // screen's top edge to its bottom edge (the gaps Steam leaves for the top bar and the button hints, at most a
  // quarter of the screen each). Only the canvas moves: the panel's own box, focus and scrolling are untouched.
  // A plugin's page (viewport) scrolls inside Steam's page: its canvas covers exactly the part of the element on
  // screen, so it never reaches outside the element (the hero art above it stays clear). Returns true when anything
  // changed.
  function place(surface: Surface): boolean {
    let top = 0, bottom = 0, scroll = 0, pageHeight = 0;
    try {
      scroll = Math.max(0, Math.round(surface.element.scrollTop || 0));
      if (surface.host.viewport) {
        const rect = surface.element.getBoundingClientRect(), height = surface.doc.defaultView?.innerHeight ?? 0;
        // 3.3.9: a host with `below` starts its stars under that child (the game page's play bar over the art).
        let floor = 0;
        if (surface.host.below) {
          const child = surface.element.querySelector(surface.host.below);
          if (child) floor = Math.max(0, child.getBoundingClientRect().bottom);
        }
        const from = Math.max(0, rect.top, floor), to = Math.min(height, rect.bottom);
        scroll += Math.max(0, Math.round(from - rect.top));
        pageHeight = Math.max(0, Math.round(to - from));
      } else if (surface.host.page) pageHeight = Math.max(0, Math.round(Math.min(surface.element.clientHeight || 0, surface.doc.defaultView?.innerHeight ?? 0)));
      if (surface.host.fullHeight) {
        const rect = surface.element.getBoundingClientRect(), height = surface.doc.defaultView?.innerHeight ?? 0;
        if (height > 0 && rect.height > 0) {
          const limit = Math.round(height / 4);
          top = Math.max(0, Math.min(limit, Math.round(rect.top)));
          bottom = Math.max(0, Math.min(limit, Math.round(height - rect.bottom)));
        }
      }
    } catch { top = bottom = scroll = 0; }
    if (top === surface.top && bottom === surface.bottom && scroll === surface.scroll && pageHeight === surface.pageHeight) return false;
    surface.top = top; surface.bottom = bottom; surface.scroll = scroll; surface.pageHeight = pageHeight;
    try {
      const style: any = surface.canvas.style;
      style.setProperty?.("--core-ui-extend-top", `${top}px`);
      style.setProperty?.("--core-ui-extend-bottom", `${bottom}px`);
      style.setProperty?.("--core-ui-scroll", `${scroll}px`);
      if (surface.host.page) style.setProperty?.("--core-ui-page-height", `${pageHeight}px`);
    } catch { /* The canvas keeps its last place. */ }
    return true;
  }

  function paint(surface: Surface) { perfTime("stars-paint", () => paintNow(surface)); }
  function paintNow(surface: Surface) {
    place(surface);
    setLive(surface, true);
    const canvas = surface.canvas;
    // 3.4.19 (W9): a cover host's canvas is the window's size (coreUiStyles.ts CoreUiHostSpec.cover).
    const coverView: any = surface.host.cover ? (surface.element as any).ownerDocument?.defaultView : undefined;
    const width = coverView ? Math.max(0, Math.round(Number(coverView.innerWidth) || 0)) : Math.max(0, Math.round(surface.element.clientWidth));
    const height = coverView ? Math.max(0, Math.round(Number(coverView.innerHeight) || 0)) : surface.host.page ? surface.pageHeight : Math.max(0, Math.round(surface.element.clientHeight)) + surface.top + surface.bottom;
    // 3.4.16: backed at the window's devicePixelRatio (coreStarfield.ts prepareSurface), drawn in CSS pixels.
    let dpr = 1;
    try { dpr = Number((canvas as any).ownerDocument?.defaultView?.devicePixelRatio) || 1; } catch { dpr = 1; }
    const context = prepareSurface(canvas as any, width, height, dpr);
    if (context && field) field.draw(context as any, width, height);
  }

  function frame(time: number) {
    loop = undefined;
    if (disposed || !deps.setting.get()) return;
    const now = Number.isFinite(time) ? time : deps.now();
    // 3.5.6 (item 1): at most STAR_UI_FPS redraws a second (was STARFIELD_FPS, 60: up to 115 paints a second with two
    // surfaces on a game page).
    if (!starFrameDue(now, last, STAR_UI_FPS)) { loop = deps.frame.request(frame); return; }
    last = now;
    let running = false;
    try { running = deps.running(); } catch { running = false; }
    let moving = false, advanced = false, visible = 0, view: any, still: CoreUiDiagnostics["state"] | undefined;
    // 3.5.7 (coordinator item 1, tour356/a game-rom-your-stuff-2: stars-paint 41.8 a second, game-steam-mods-2 39.9): the
    // 30 a second cap held per frame, and every surface of a frame was painted, so a game page's two surfaces drew up to
    // 60 times a second. Now at most one surface per document is painted a frame, the one painted longest ago first
    // (core3507.ts starPaintOrder3507): a document draws at most STAR_UI_FPS times a second, whatever its surfaces.
    const list = [...surfaces.values()];
    const paintedDocs = new Set<Document>();
    for (const index of starPaintOrder3507(list.map(surface => ({ paintedAt: surface.paintedAt })))) {
      const surface = list[index];
      if (!shown(surface)) { surface.still = false; setLive(surface, false); continue; }
      visible++;
      // 3.4.21 (Y0c): behind a long grid of covers (the Library, Media, Search) the stars are drawn once and held: a
      // full-window canvas at the TV's devicePixelRatio (3842 x 2160 backing at 2.85) repainted sixty times a second
      // under the grid made the compositor redraw the whole screen on every frame, focus moves included.
      const held = running ? "still-game" : reduced(surface.doc) ? "still-reduced" : gridOnScreen(surface.doc) ? "still-grid" : undefined;
      if (held) {
        // Held still: one frame, then nothing until it moves again.
        still = held;
        if (!surface.still) { paint(surface); surface.still = true; }
        continue;
      }
      surface.still = false;
      // 3.4.20 (X10): while a page scrolls the stars hold still (the canvas keeps its place, no redraw), so the frame
      // goes to the scrolling grid; they fly on once it stops.
      // 3.5.6 (item 1): and for STAR_INPUT_HOLD_MS after a press (a focus move or a key).
      if (starsHeldByInput({ now: deps.now(), scrollAt: lastScrollAt, inputAt: lastInputAt, scrollHoldMs: STAR_SCROLL_HOLD_MS, inputHoldMs: STAR_INPUT_HOLD_MS })) { place(surface); moving = true; view ??= surface.doc.defaultView; continue; }
      // A surface never painted (a new canvas) or one that moved or changed size (place) paints at once, whatever its
      // document drew this frame; the others wait for their turn.
      if (paintedDocs.has(surface.doc) && surface.paintedAt !== undefined && !place(surface)) { moving = true; view ??= surface.doc.defaultView; continue; }
      paintedDocs.add(surface.doc);
      if (!advanced) { field?.advanceTo(now); advanced = true; }
      paint(surface);
      surface.paintedAt = now;
      moving = true;
      view ??= surface.doc.defaultView;
    }
    diagnostics.shown = visible; diagnostics.surfaces = surfaces.size;
    diagnostics.state = moving ? "moving" : still ?? "idle";
    if (moving) { diagnostics.frames++; loop = deps.frame.request(frame, view); }
    else last = undefined;
  }

  // 3.4.21 (Y0c): a long grid of covers is on screen in `doc`: the Library's marked grid scroller, or Media / Search.
  function gridOnScreen(doc: Document): boolean {
    try {
      for (const scroller of libraryScrollers) if ((scroller as any).ownerDocument === doc && (scroller as any).isConnected) return true;
      return starsHeldOnPage(doc.documentElement?.getAttribute?.(CORE_PAGE_ATTRIBUTE) ?? "");
    } catch { return false; }
  }

  // The window to animate in: the first surface on screen (the Steam menu or Quick Access may be in a popup).
  function activeView(): any {
    for (const surface of surfaces.values()) if (shown(surface)) return surface.doc.defaultView;
    return undefined;
  }

  function wake() {
    if (loop === undefined && !disposed && surfaces.size) loop = deps.frame.request(frame, activeView());
  }

  function release(surface: Surface) {
    try { fullHeight.release(surface.element); } catch { /* Already gone with its window. */ }
    try { surface.canvas.remove(); } catch { /* Already gone with its window. */ }
    try { surface.canvas.removeAttribute(CORE_UI_LIVE_ATTRIBUTE); } catch { /* Already gone with its window. */ }
    try {
      surface.element.removeAttribute(CORE_UI_HOST_ATTRIBUTE);
      if (surface.position !== undefined) surface.element.style.position = surface.position;
    } catch { /* Already gone with its window. */ }
    surfaces.delete(surface.element);
  }

  // 3.5.6 (item 2): when each panel's opaque layers were last cleared, and the panels something changed inside since.
  const panelCleared = new WeakMap<object, number>();
  const panelDirty = new WeakSet<object>();
  function notePanelChanges(doc: Document, records: any[]) {
    for (const surface of surfaces.values()) {
      if (!surface.host.panel || surface.doc !== doc || panelDirty.has(surface.element)) continue;
      for (const record of records) { try { if (record?.target && (surface.element === record.target || surface.element.contains(record.target))) { panelDirty.add(surface.element); break; } } catch { /* Next. */ } }
    }
  }
  function attach(doc: Document, hosts: CoreUiHost[], screenWidth = 0) {
    if (!hosts.length) return;
    const any = `[${CORE_UI_HOST_ATTRIBUTE}="1"]`;
    // 3.3.9: measured against the screen (the widest Steam window), not the document: Quick Access and the Steam menu
    // are windows of their own (855 and 240 px wide on the TV), and the panel fills its window.
    const width = Math.max(Number(doc.defaultView?.innerWidth) || 0, screenWidth);
    // 3.3.15 (in-game review I3): while a game runs, the Quick Access panel is Steam's Menu alone (qamOverlayCss).
    let running = false;
    try { running = deps.running(); } catch { running = false; }
    const qamMenu = running ? hosts.find(host => host.id === "qam")?.selector : undefined;
    // 3.3.15 (in-game I3): a game's overlay document never paints a page host (black with stars over the game).
    let overlay = false;
    try { overlay = OVERLAY_TITLE.test(String(doc.title ?? "")); } catch { overlay = false; }
    // 3.4.28 (BA5/BC4): a game's overlay documents (SP Overlay, MainMenu_, QuickAccess_) get no Starfield while it runs.
    let still = false;
    try { still = ingameStill(doc.title, running); } catch { still = false; }
    for (const host of hosts) {
      let found: HTMLElement[] = [];
      try { found = Array.from(doc.querySelectorAll<HTMLElement>(host.selector)).slice(0, 8); } catch { found = []; }
      for (const element of found) {
        // A host inside another host stays clear: the outer surface's stars show through it. Hosts are listed outer
        // first, so an outer candidate is already marked when its inner ones are looked at. A panel candidate wider
        // than 60% of the screen is a full-screen wrapper, never the panel: it stays clear too.
        let nested = false;
        // 3.3.12: a host that floats over pages (the power menu) is never nested.
        try { nested = !host.alone && !!element.parentElement?.closest(any); } catch { nested = false; }
        if (!nested && host.panel && width > 0) {
          try { nested = element.getBoundingClientRect().width > width * PANEL_SHARE; } catch { nested = false; }
        }
        if (!nested && qamMenu && QAM_OVERLAY_HOSTS.includes(host.id)) {
          try {
            const menu = element.querySelector(qamMenu);
            nested = !!menu && isQamOverlayWrapper(element.getBoundingClientRect().width, menu.getBoundingClientRect().width);
          } catch { nested = false; }
        }
        if (nested) {
          const prior = surfaces.get(element);
          if (prior) release(prior);
          if (element.getAttribute(CORE_UI_HOST_ATTRIBUTE) !== "nested") element.setAttribute(CORE_UI_HOST_ATTRIBUTE, "nested");
          continue;
        }
        let surface = surfaces.get(element);
        // 3.3.9: an element holding the host's exclusion (a ROM page The Collector draws) is not this host.
        let excluded = false;
        if (host.exclude) { try { excluded = !!element.querySelector(host.exclude); } catch { excluded = false; } }
        if (overlay && host.page) excluded = true;
        if (excluded) {
          if (surface) release(surface);
          if (element.getAttribute(CORE_UI_HOST_ATTRIBUTE) !== null) element.removeAttribute(CORE_UI_HOST_ATTRIBUTE);
          continue;
        }
        if (surface && !surface.canvas.isConnected) { release(surface); surface = undefined; }
        // 3.4.28 (BA5/BC4): the host keeps its mark and its black, without a canvas.
        if (still) {
          if (surface) release(surface);
          if (element.getAttribute(CORE_UI_HOST_ATTRIBUTE) !== "1") element.setAttribute(CORE_UI_HOST_ATTRIBUTE, "1");
          const stillView = doc.defaultView as unknown as View | null;
          if (stillView && host.panel) { try { clearOpaqueLayers(element, stillView); } catch { /* Left as Steam had it. */ } }
          continue;
        }
        if (!surface) {
          const canvas = doc.createElement("canvas");
          canvas.setAttribute(CORE_UI_STARS_ATTRIBUTE, host.id);
          canvas.setAttribute("aria-hidden", "true");
          element.insertBefore(canvas, element.firstChild);
          surface = { element, canvas, host, doc, still: false, top: -1, bottom: -1, scroll: -1, pageHeight: -1 };
          surfaces.set(element, surface);
        }
        // The canvas sits inside the surface: a surface left static becomes the containing block, checked on every
        // pass (a plugin's stylesheet that made it relative can go while the element stays).
        containingBlock(surface);
        if (element.getAttribute(CORE_UI_HOST_ATTRIBUTE) !== "1") element.setAttribute(CORE_UI_HOST_ATTRIBUTE, "1");
        const view = doc.defaultView as unknown as View | null;
        if (view && host.fullHeight && shown(surface)) {
          // The panel itself from the top edge to the bottom one (coreFullHeight.ts); the canvas extension below is
          // the fallback when Steam does not let it stretch.
          let result = "hidden";
          try { result = fullHeight.apply(element, view); } catch { result = "failed"; }
          diagnostics.full[host.id] = result;
        }
        // 3.5.6 (item 2, pass-attach 11.3 ms/s on Settings > Core > Controller): the panel's layers are looked at again
        // only when something inside it changed (panelDirty, from the mutation observer) or PANEL_CLEAR_RECHECK_MS passed
        // (a theme's stylesheet changes no element); up to 600 boxes and computed styles a pass before.
        if (view && host.panel && recheckDue(panelCleared.get(element), deps.now(), PANEL_CLEAR_RECHECK_MS, panelDirty.has(element)) && shown(surface)) {
          // Large opaque layers inside the panel (Decky's plugin panels, CSS Loader's grey area) go clear.
          try { clearOpaqueLayers(element, view); } catch { /* Left as Steam had it. */ }
          panelCleared.set(element, deps.now()); panelDirty.delete(element);
        }
        // A held-still surface that moved or scrolled is painted again in its new place.
        if (place(surface)) surface.still = false;
      }
    }
  }

  // The top bar and the button-hint bar: pure black over a plain page, clear over game art.
  // 3.4.2: never black over a tab row on screen (Home's sits under the hint bar), and black only after black held still
  // (Steam's Home hero is plain black for a moment while it swaps games): coreUiDom.ts, chromeOverTabs / settleChrome.
  const chromeMemory = new WeakMap<Element, ChromeMemory>();
  function tabRowBoxes(doc: Document, dom: CoreUiSheet["dom"]): any[] {
    if (!dom.tabRow) return [];
    try { return Array.from(doc.querySelectorAll(dom.tabRow)).slice(0, 8).map(row => row.getBoundingClientRect()); } catch { return []; }
  }
  function tagChrome(doc: Document, dom: CoreUiSheet["dom"]) {
    const view = doc.defaultView as unknown as View | null;
    if (!view) return;
    const rows = tabRowBoxes(doc, dom);
    for (const selector of [dom.header, dom.footer]) {
      if (!selector) continue;
      let found: Element[] = [];
      try { found = Array.from(doc.querySelectorAll(selector)).slice(0, 4); } catch { found = []; }
      for (const element of found) {
        let state: string | undefined;
        try { state = chromeState(element, doc, view, CORE_UI_STARS_ATTRIBUTE); } catch { state = undefined; }
        if (!state) continue;
        try { if (state === "black" && selector === dom.footer && chromeOverTabs(element.getBoundingClientRect() as any, rows)) state = "clear"; } catch { /* As measured. */ }
        const settled = settleChrome(chromeMemory.get(element) ?? {}, state as "black" | "clear", Date.now());
        chromeMemory.set(element, settled.memory);
        state = settled.state;
        if (element.getAttribute(CORE_UI_CHROME_ATTRIBUTE) !== state) element.setAttribute(CORE_UI_CHROME_ATTRIBUTE, state);
        chromes.add(element);
      }
    }
  }

  // 3.5.2 (milestone 1 baseline, core3502M1.ts): the first moment Core's Home is drawn in this session, once.
  function noteHomeFirst(doc: Document) {
    try {
      const host = window as any;
      if (Number.isFinite(host[HOME_FIRST_KEY])) return;
      const one = doc.querySelector("[data-core-home-one]");
      const r = one?.getBoundingClientRect();
      if (r && r.width > 0 && r.height > 0) host[HOME_FIRST_KEY] = Date.now();
    } catch { /* Not measured. */ }
  }

  // The Steam menu's first row starts below the ring mark's band.
  function reserveLogo(doc: Document, dom: CoreUiSheet["dom"]) {
    const view = doc.defaultView as unknown as View | null;
    if (!view || !dom.menu) return;
    let menus: Element[] = [];
    try { menus = Array.from(doc.querySelectorAll(dom.menu)).slice(0, 2); } catch { menus = []; }
    for (const menu of menus) { try { keepBelowLogo(menu, dom.menuItem, CORE_MENU_LOGO_BAND, view, edits); } catch { /* Left as it is. */ } }
    // 3.5.2 (BF1, core3502M1.ts): the menu follows its own focus (Steam does not scroll a box only Core's CSS made scroll).
    for (const menu of menus) { try { ensureMenuFollow(menu, dom.menuItem); } catch { /* Steam's own scrolling stands. */ } }
  }

  // 3.3.13: Home's screen two tab names on the footer's hint line (coreChromeState.ts, homeCutFor). Measured only while
  // screen one shows (the tab row in the lower part of the screen); written only when it changes.
  function alignHomeTabs(doc: Document, dom: CoreUiSheet["dom"]) {
    try {
      const one = doc.querySelector("[data-core-home-one]");
      if (!one || !dom.footer || !dom.tabRow) return;
      const page = doc.querySelector("[data-core-home-tab]")?.closest(dom.tabbedPage || "[data-core-home-tab]");
      const row = page?.querySelector(dom.tabRow);
      const footer = doc.querySelector(dom.footer);
      const height = Number(doc.defaultView?.innerHeight) || 0;
      if (!row || !footer || !height) return;
      // 3.3.14: measured only with the page at its top. Mid-scroll the row passes the footer's line and the cut was
      // changed under a moving page (screen one's height changing while Steam and Core scroll it).
      const scroller = scrollParent(one, doc);
      if (scroller && Number(scroller.scrollTop) > 1) return;
      const rowRect = row.getBoundingClientRect(), footerRect = footer.getBoundingClientRect();
      if (rowRect.top < height * 0.6 || rowRect.top > height) return;
      const style = doc.documentElement.style;
      const current = Number.parseFloat(style.getPropertyValue(CORE_HOME_CUT_VAR)) || CORE_HOME_SCREEN_CUT_PX;
      const next = homeCutFor(current, { top: footerRect.top, height: footerRect.height }, { top: rowRect.top, height: rowRect.height });
      if (next !== undefined) style.setProperty(CORE_HOME_CUT_VAR, `${next}px`);
    } catch { /* Home keeps its place. */ }
  }

  // 3.3.13 (item 23): Steam's pages Core has no rule for get the base look (coreChromeState.ts, needsFallback): on the
  // full-screen documents (Big Picture's window, a game's overlay), the page's large opaque layers are marked and the
  // stylesheet paints them black. Leaving such a page removes every mark.
  function fallbackLook(doc: Document, route: string, screenWidth: number) {
    try {
      const path = String(read(() => deps.route?.()) ?? "");
      const on = !!route && needsFallback(path);
      const root = doc.documentElement;
      if (!on) {
        if (root.hasAttribute(CORE_FALLBACK_ATTRIBUTE)) {
          root.removeAttribute(CORE_FALLBACK_ATTRIBUTE);
          for (const element of Array.from(doc.querySelectorAll(`[${FALLBACK_LAYER_ATTRIBUTE}]`))) element.removeAttribute(FALLBACK_LAYER_ATTRIBUTE);
        }
        return;
      }
      const width = Number(doc.defaultView?.innerWidth) || 0;
      if (!screenWidth || width < screenWidth * 0.9) return;
      if (root.getAttribute(CORE_FALLBACK_ATTRIBUTE) !== "1") { root.setAttribute(CORE_FALLBACK_ATTRIBUTE, "1"); coreNote("fallback-page", `[Core] Steam page with Core's base look only: ${routeName(path)}`); }
      const view = doc.defaultView as any;
      for (const page of Array.from(doc.querySelectorAll("[data-react-nav-root]")).slice(0, 2)) clearOpaqueLayers(page, view, { share: 0.08, limit: 400, depth: 9, attribute: FALLBACK_LAYER_ATTRIBUTE });
    } catch { /* Steam's look stays. */ }
  }

  // 3.3.13 (item 21): the panels' wrappers that span the window (a game's overlay) are marked and left as Steam draws them.
  function markWide(doc: Document, dom: CoreUiSheet["dom"], width: number) {
    if (!dom.panelWrappers) return;
    try {
      for (const element of Array.from(doc.querySelectorAll(dom.panelWrappers)).slice(0, 8)) {
        const wide = isWideWrapper(element.getBoundingClientRect().width, width);
        if (wide && element.getAttribute(CORE_WIDE_ATTRIBUTE) !== "1") element.setAttribute(CORE_WIDE_ATTRIBUTE, "1");
        else if (!wide && element.hasAttribute(CORE_WIDE_ATTRIBUTE)) element.removeAttribute(CORE_WIDE_ATTRIBUTE);
      }
    } catch { /* Left as it is. */ }
  }

  // 3.3.13: data-core-side-open while the Steam menu or Quick Access is open, on every Steam document (the footer's
  // hints hide under the full-height panels). Every 150 ms; nothing is written unless it changed.
  let sideOpen = "";
  function watchSideMenu() {
    perfCount("side-menu-watch");
    if (disposed || !deps.setting.get()) return;
    const raw = read(() => deps.sideMenu?.());
    const now = sideMenuName(raw);
    // 3.3.15 (Home review F2): what Steam's MenuStore said last, for the snapshot (diagnostics.sideMenu), so a snapshot
    // with a panel open and the hints showing (172316: the Steam menu open, hints visible) says what the store held.
    diagnostics.sideMenu = { store: raw === undefined || raw === null ? "none" : String(raw).slice(0, 12), open: now };
    if (now === sideOpen) return;
    sideOpen = now;
    let docs: Document[] = [];
    try { docs = deps.documents(); } catch { docs = []; }
    for (const doc of docs) {
      try { syncSideOpen(doc.documentElement, now); } catch { /* Next document. */ }
    }
    // 3.5.5 (item 2): Quick Access is sized the moment it opens (the pass sizes it only while it is open).
    if (now === "qam") { try { perfTime("qam-size-open", () => sizeQam(docs, sheet?.dom ?? {})); } catch { /* The next pass sizes it. */ } }
    // 3.4.26 (AN9): a panel opened over a game (the overlay's Steam menu or Quick Access, BrowserViews Steam may have just
    // made): the popups are looked for at once and a new window gets its pass now, not on the next 3 s rescan.
    if (now && read(() => deps.running()) === true) {
      try { requestPopupRescan(); const next = signature(); if (next !== lastSignature) { lastSignature = next; passNow("overlay", true); } } catch { /* The one-second loop finds it. */ }
    }
    // 3.4.26 (AQ1): the Steam menu opens with a row focused (coreMotion3426.ts focusMenuRow); never moves a focus there.
    if (now === "menu") {
      const maps = sheet?.maps?.mainmenu as Record<string, string> | undefined;
      const sel = { menu: menuSelector3426(maps, "Menu"), item: menuSelector3426(maps, "Item"), active: menuSelector3426(maps, "ActiveDot") };
      for (const ms of MENU_FOCUS_DELAYS_MS) (globalThis as any).setTimeout?.(() => {
        if (sideOpen !== "menu" || disposed) return;
        let all: Document[] = [];
        try { all = deps.documents(); } catch { all = []; }
        if (focusMenuRow(all, sel)) coreNote("menu-focus", `[Core] Steam menu opened with no row focused (route ${String(read(() => deps.route?.()) ?? "")}); focused the current page's row after ${ms} ms`);
      }, ms);
    }
  }

  // 3.4.22 (Z1): each part of the DOM pass is timed on its own ("pass-library", ...), so the tour names the costly one.
  const phase = (name: string, work: () => void) => { try { perfTime(`pass-${name}`, work); } catch { /* The part keeps Steam's look. */ } };
  // 3.5.6 (items 2 and 4): a sliced pass's later slices, one a frame, each timed as "ui-pass"; the records its own writes
  // caused are dropped after each, as after a whole pass.
  const passSlicer = createSlicer({
    now: deps.now,
    later: run => { try { return deps.frame.request(() => run()); } catch { return undefined; } },
    cancel: handle => { try { deps.frame.cancel(handle); } catch { /* Gone. */ } },
    wrap: slice => {
      try { perfTime("ui-pass", slice); } finally {
        perfCount("ui-pass:slice");
        for (const observer of observers.values()) { try { observer.takeRecords?.(); } catch { /* Gone. */ } }
      }
    },
  });
  function sync(sliced = false) {
    if (disposed) return;
    passSlicer.cancel(); // 3.5.6: a pass does everything again; one still in slices stops.
    if (!deps.setting.get()) { teardown(); return; }
    const built = stylesheet();
    if (!built || !built.css) return;
    const current: CoreUiSheet = built;
    field ??= sharedStarfield();
    let docs: Document[] = [];
    try { docs = deps.documents().filter(doc => !!doc?.head && !!doc.documentElement); } catch { docs = []; }
    // 3.5.7 (items 1 and 4, core3507.ts passMaySlice3507): whole on the Library and while a game runs, as in 3.5.5.
    if (sliced) {
      let gameNow = false;
      try { gameNow = deps.running(); } catch { gameNow = false; }
      if (!passMaySlice3507({ route: routeHead(read(() => deps.route?.())), gameRunning: gameNow })) sliced = false;
    }
    for (const [doc, style] of styles) if (!docs.includes(doc)) { try { style.remove(); } catch {} styles.delete(doc); }
    sweep(docs);
    let screenWidth = 0;
    for (const doc of docs) { try { screenWidth = Math.max(screenWidth, Number(doc.defaultView?.innerWidth) || 0); } catch {} }
    for (const [doc, observer] of observers) if (!docs.includes(doc)) { try { observer.disconnect(); } catch {} observers.delete(doc); }
    for (const doc of [...hasState.keys()]) if (!docs.includes(doc)) hasState.delete(doc);
    for (const doc of [...pageDirty]) if (!docs.includes(doc)) pageDirty.delete(doc); // 3.5.7
    for (const [doc, handler] of focusWatch) if (!docs.includes(doc)) { try { doc.removeEventListener("focusin", handler, true); } catch {} focusWatch.delete(doc); }
    for (const [doc, watch] of scrollWatch) if (!docs.includes(doc)) { try { doc.removeEventListener("scroll", watch.handler, true); } catch {} scrollWatch.delete(doc); }
    for (const [doc, stop] of railWatch) if (!docs.includes(doc)) { stop(); railWatch.delete(doc); }
    for (const [doc, stop] of wrapWatch) if (!docs.includes(doc)) { stop(); wrapWatch.delete(doc); }
    for (const [doc, stop] of homeWatch) if (!docs.includes(doc)) { try { stop(); } catch {} homeWatch.delete(doc); }
    for (const [doc, stop] of edgeWatch) if (!docs.includes(doc)) { try { stop(); } catch {} edgeWatch.delete(doc); }
    for (const [doc, stop] of tabFollowWatch) if (!docs.includes(doc)) { try { stop(); } catch {} tabFollowWatch.delete(doc); }
    for (const [doc, stop] of motionWatch) if (!docs.includes(doc)) { try { stop(); } catch {} motionWatch.delete(doc); } // 3.4.25 (AE4, AE6)
    for (const [doc, stop] of keeperWatch) if (!docs.includes(doc)) { try { stop(); } catch {} keeperWatch.delete(doc); }
    for (const [doc, stop] of inputWatch) if (!docs.includes(doc)) { stop(); inputWatch.delete(doc); } // 3.5.6 (item 1)
    for (const [doc, stop] of playBarStillWatch) if (!docs.includes(doc)) { try { stop(); } catch {} playBarStillWatch.delete(doc); }
    const guardSeen: string[] = [];
    // 3.5.6 (items 2 and 4): first, every document gets the sheet, the root's attributes and the :has() marks in this task,
    // so no page shows Steam's look; the rest of the pass (the parts below) runs in slices of PASS_FRAME_BUDGET_MS when it
    // follows the page (core3506.ts passSliced), one slice a frame, and all at once otherwise.
    const heads = new Map<Document, { style: HTMLStyleElement; route: string; guardKey: string | undefined; spent: number }>();
    const reasonNow = passReason;
    let hdrRunning = false; // 3.5.7 (HDR palette)
    try { hdrRunning = deps.running(); } catch { hdrRunning = false; }
    for (const doc of docs) {
      try {
        // 3.5.7 (coordinator item 2, core3507.ts docNeedsPass3507): a pass a DOM change asked for re-does only the
        // documents that changed (or whose root this pass changes); the others were passed and nothing in them moved.
        const rootBefore = rootKey3507(doc);
        let style = styles.get(doc);
        if (!style || !style.isConnected) {
          style = (doc.getElementById(CORE_UI_STYLE_ID) as HTMLStyleElement | null) ?? doc.createElement("style");
          style.id = CORE_UI_STYLE_ID;
          doc.head.appendChild(style);
          styles.set(doc, style);
        }
        // 3.4.22 (Z1): the sheet (hundreds of KB) is compared with what Core wrote last, not read back from the DOM.
        // 3.5.7 (HDR palette, core3507Hdr.ts): a document HDR lifts gets the sheet's colours darkened while Windows HDR is on.
        const docCss = hdrSheetFor(current.css, { title: String(read(() => doc.title) ?? ""), running: hdrRunning, route: String(read(() => deps.route?.()) ?? "") });
        if (writtenCss.get(style) !== docCss) { if (style.textContent !== docCss) style.textContent = docCss; writtenCss.set(style, docCss); }
        // 3.3.15 (top bar variant A): Core's display face and --core-font-display (coreFonts.ts), once per document.
        if (!doc.getElementById(CORE_FONTS_STYLE_ID)) {
          const fonts = doc.createElement("style");
          fonts.id = CORE_FONTS_STYLE_ID;
          fonts.textContent = coreFontsCss();
          doc.head.insertBefore(fonts, style);
        }
        // Last in <head>: a stylesheet CSS Loader (or anything else) adds later would otherwise win ties. Moved back
        // only when a stylesheet actually follows it.
        if (laterStylesheet(style)) { doc.head.appendChild(style); diagnostics.restyled++; }
        if (doc.documentElement.getAttribute(CORE_UI_ATTRIBUTE) !== "1") doc.documentElement.setAttribute(CORE_UI_ATTRIBUTE, "1");
        // 3.3.13: Steam's route on every document (coreChromeState.ts), for Settings' rules and the snapshot.
        let route = "";
        try {
          route = routeHead(read(() => deps.route?.()));
          if (route) { if (doc.documentElement.getAttribute(CORE_ROUTE_ATTRIBUTE) !== route) doc.documentElement.setAttribute(CORE_ROUTE_ATTRIBUTE, route); }
          else if (doc.documentElement.hasAttribute(CORE_ROUTE_ATTRIBUTE)) doc.documentElement.removeAttribute(CORE_ROUTE_ATTRIBUTE);
          // 3.3.14: every document follows the side menu's state on each pass, so no window (one opened while a panel
          // was open, or missed by the 150 ms watch) keeps the footer's hints hidden after the panel closed.
          syncSideOpen(doc.documentElement, sideOpen);
          const main = isMainWindow(Number(doc.defaultView?.innerWidth) || 0, screenWidth);
          if (main !== doc.documentElement.hasAttribute(CORE_MAIN_WINDOW_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_MAIN_WINDOW_ATTRIBUTE, main);
          // 3.3.14 (item 8): Steam's Quick Access header exists only while a game runs (the same signal the top bar's
          // date uses to leave that header); there the weather reading leaves it too, and comes back with the game's end.
          const inGameHeader = IN_GAME_HEADER_TITLE.test(String(doc.title ?? ""));
          if (inGameHeader !== doc.documentElement.hasAttribute(CORE_IN_GAME_HEADER_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_IN_GAME_HEADER_ATTRIBUTE, inGameHeader);
          let gameRunning = false;
          try { gameRunning = deps.running(); } catch { gameRunning = false; }
          if (gameRunning !== doc.documentElement.hasAttribute(CORE_GAME_RUNNING_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_GAME_RUNNING_ATTRIBUTE, gameRunning);
          // 3.4.28 (BA5/BC4): a game's overlay document is plain black while the game runs (core3428InGame.ts).
          let still3428 = false;
          try { still3428 = ingameStill(doc.title, gameRunning) === true; } catch { still3428 = false; }
          if (still3428 !== doc.documentElement.hasAttribute(INGAME_STILL_ATTRIBUTE)) doc.documentElement.toggleAttribute(INGAME_STILL_ATTRIBUTE, still3428);
          // 3.3.15 (in-game I4, I5): a game's overlay document shows its own route (Guides, Achievements over the game).
          const overlayDoc = OVERLAY_TITLE.test(String(doc.title ?? ""));
          if (overlayDoc !== doc.documentElement.hasAttribute(CORE_OVERLAY_ATTRIBUTE)) doc.documentElement.toggleAttribute(CORE_OVERLAY_ATTRIBUTE, overlayDoc);
          const page = routePage(overlayDoc ? read(() => String(doc.location?.pathname ?? "").replace(/^\/routes(?=\/)/, "")) : read(() => deps.route?.()));
          if (page) { if (doc.documentElement.getAttribute(CORE_PAGE_ATTRIBUTE) !== page) doc.documentElement.setAttribute(CORE_PAGE_ATTRIBUTE, page); }
          else if (doc.documentElement.hasAttribute(CORE_PAGE_ATTRIBUTE)) doc.documentElement.removeAttribute(CORE_PAGE_ATTRIBUTE);
          // 3.4.22 (Z24): the open game tab, beside the page (coreChromeState.ts routeGameTab).
          const gameTab = page === "game" ? routeGameTab(overlayDoc ? "" : read(() => deps.route?.())) : "";
          if (gameTab) { if (doc.documentElement.getAttribute(CORE_GAME_TAB_ATTRIBUTE) !== gameTab) doc.documentElement.setAttribute(CORE_GAME_TAB_ATTRIBUTE, gameTab); }
          else if (doc.documentElement.hasAttribute(CORE_GAME_TAB_ATTRIBUTE)) doc.documentElement.removeAttribute(CORE_GAME_TAB_ATTRIBUTE);
        } catch { route = ""; }
        // 3.3.12: the full-height Steam menu and Quick Access only while their own switch is on.
        const fullPanels = fullPanelsSetting.get();
        const fullNow = doc.documentElement.getAttribute(CORE_FULL_PANELS_ATTRIBUTE) === "1";
        if (fullPanels && !fullNow) doc.documentElement.setAttribute(CORE_FULL_PANELS_ATTRIBUTE, "1");
        if (!fullPanels && fullNow) doc.documentElement.removeAttribute(CORE_FULL_PANELS_ATTRIBUTE);
        // 3.5.1 (BF2): in a game overlay's document Core's passes have a ceiling (core3501InGame.ts createOverlayGuard):
        // while the guard holds it, the sheet and the root's attributes stay and every other part of the pass waits.
        const guardKey = overlayGuardKey(doc);
        if (guardKey && !overlayGuard().allow(guardKey, deps.now())) { markGuard(doc, true); continue; }
        if (guardKey) markGuard(doc, false);
        const guardStart = deps.now();
        if (!docNeedsPass3507({ reason: reasonNow, passedBefore: passedDocs.has(doc), dirty: pageDirty.has(doc), rootChanged: rootKey3507(doc) !== rootBefore })) { perfCount("ui-pass:doc-skipped"); continue; }
        passedDocs.add(doc);
        // 3.4.24 (AD1): the sheet's :has() marks, after the page's own attributes (the marks' queries read them).
        markHas(doc);
        heads.set(doc, { style, route, guardKey, spent: deps.now() - guardStart });
      } catch { /* A Steam popup may close while it is being styled. */ }
    }
    function* docPass(doc: Document, head: { style: HTMLStyleElement; route: string; guardKey: string | undefined; spent: number }): Generator<void> {
      const { style, route, guardKey } = head;
      let spent = head.spent, mark = deps.now();
      try {
        phase("attach", () => { attach(doc, current.hosts, screenWidth); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        observe(doc);
        watchGameView(doc, current.dom ?? {});
        const dom = current.dom ?? {};
        lastDom = dom;
        phase("context-menus", () => { relabelContextMenus(doc, dom.contextMenu); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.3.15 (QAM review Q5): Decky's plugin list names the suite's plugins as Core does.
        // 3.5.4 (item 4): every part of the pass is timed on its own, so the tour's "top costs" line names it.
        phase("labels", () => {
          relabelQuickAccess(doc, dom.qamMenu);
          // 3.4.8 (queue 65): the plugins Core manages are not listed in Quick Access (coreUiStyles.ts hides the marked rows).
          markManagedPluginRows(doc, dom.qamMenu);
        });
        // 3.3.12: Steam's own updater rows in Settings > System are hidden (they bypass Core's update hold).
        // 3.3.13: also by the route when Settings' class map finds no page; what it found goes to the snapshot's notes.
        if (route === "settings" || dom.settingsPage) phase("settings-guard", () => { try {
          const marked = hideSteamUpdaterRows(doc, dom.settingsPage, dom.field, route === "settings" ? "[data-react-nav-root]" : undefined);
          // 3.3.15 (Library review: 71 of 80 notes were the guard's): what each document found is gathered and noted once
          // per pass under one key, only when the whole changes (noteSettingsGuard).
          if (route === "settings") { const scan = lastUpdaterScan(); guardSeen.push(`${scan.roots}/${scan.controls}/${marked}/${dom.settingsPage && doc.querySelector(dom.settingsPage) ? "map" : "route"}`); }
        } catch { /* Settings stays as Steam draws it. */ } });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("chrome", () => { tagChrome(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("watchers", () => {
          watchScroll(doc, dom);
          watchHomeScreens(doc, dom);
          watchScrollEdges(doc);
        });
        try { if (!tabFollowWatch.has(doc)) tabFollowWatch.set(doc, installTabFollow(doc, dom)); } catch { /* Steam's own tab rows stand. */ }
        try { if (!motionWatch.has(doc)) motionWatch.set(doc, installCoreMotion3425(doc, dom)); } catch { /* 3.4.25 (AE4, AE6): no motion. */ }
        try { if (!keeperWatch.has(doc)) keeperWatch.set(doc, installLibraryKeeper(doc, perfCount)); } catch { /* Steam's own scrolling stands. */ }
        try { if (!playBarStillWatch.has(doc)) playBarStillWatch.set(doc, installPlayBarStill3428(doc, () => sheet?.dom?.playSection, perfCount)); } catch { /* Steam's own scrolling stands. */ }
        phase("home-tabs", () => { alignHomeTabs(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("wide", () => { markWide(doc, dom, screenWidth); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.4.28 (AW7/AX1): a settle, mutation or resize pass while the Library scrolls leaves its layout reads (the
        // tiles' boxes, the grid's computed style, the strip, the cover badges, the cover-bar scan) to one catch-up once
        // the scrolling stops: mid-scroll each read is a forced layout of the grid Steam is still adding rows to.
        const holdLibrary = deferLibraryWork3428({ reason: reasonNow, route, now: deps.now(), scrollAt: lastScrollAt });
        if (holdLibrary) libraryCatchUp3428();
        else phase("library", () => { markLibrary(doc, dom, route); });
        phase("game", () => { markGamePage(doc, dom, route); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("tabs", () => { markTabRows(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("game-hero", () => {
          if (route === "library") markGameHero(doc, dom, String(read(() => deps.route?.()) ?? ""));
          if (route === "library") markNonSteamPage(doc, String(read(() => deps.route?.()) ?? ""));
          if (route === "library") markStatsRow(doc, dom);
        });
        phase("media", () => { markMediaPage(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        noteHomeFirst(doc);
        phase("qam", () => {
          markQuickAccess(doc, dom);
          markDialogFills(doc);
        });
        // 3.4.21 (Y17): Steam Settings' segmented controls: the chosen segment in Core's colours (coreSettingsSegments3421.ts).
        if (route === "settings") { try { markSteamSegments(doc); } catch { /* Steam's blue stays. */ } }
        // 3.4.27 (AS8, AS12): Steam Settings' resting plates and blue words; Steam's cyan bar on Library covers (core3427Core.ts).
        if (route === "settings") { try { markSettings3427(doc); } catch { /* Steam's look stays. */ } }
        phase("library-bars", () => { if (route === "library" && !holdLibrary) { try { markLibraryBars3427(doc, dom.library, dom.capsule); } catch { /* Steam's bar stays. */ } } });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.5.2: Library > Completed's covers crowned (the root's marker), and the rarity ladder on a game page's achievements
        // (Steam's cards by their share line, The Collector's ROM rows) (core3502Achievements.ts).
        phase("achievements", () => { try {
          const completed = markCompletedLibrary(doc, dom.library && dom.tab && dom.tabSelected ? `${dom.library} ${dom.tab}${dom.tabSelected}` : undefined, route === "library" && !holdLibrary);
          const gamePage = route === "library" && !holdLibrary && doc.documentElement.getAttribute("data-core-page") === "game";
          // 3.5.3: the sheet goes in front of Core UI's own (never after it: that moved Core UI's whole sheet), built once.
          if (completed || gamePage) ensureAchievementsSheet(doc, achievementsSheetFor({ root: "html[data-core-ui]", imp: achievementImp, library: dom.library, box: dom.capsule }), style);
          if (gamePage && doc.documentElement.getAttribute("data-core-game-tab") === "yourstuff") markSteamAchievements(doc.body, toastWords(String(doc.documentElement.lang || "en")));
          if (gamePage) markRomAchievements(doc.body);
        } catch { /* Steam's and The Collector's look stays. */ } });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.3.17: Decky's "Unsupported Installation!" toast shown before Core's toast filter was installed: hidden too.
        if (dom.toast) { try { for (const card of Array.from(doc.querySelectorAll(dom.toast)).slice(0, 4)) hideUnsupportedNotice((card as any).parentElement ?? card, dom.toast); } catch { /* Shown as Steam draws it. */ } }
        phase("downloads", () => { markDownloadsIdle(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.4.20 (X20): the Steam menu's Downloads row, for its percentage pill.
        phase("menu-downloads", () => { try { markMenuDownloadsRow(doc, dom.menuItem, (window as any)[Symbol.for("core.ui.steamMenuItems")]); } catch { /* No pill. */ } });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("fallback", () => { fallbackLook(doc, route, screenWidth); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        watchQamRail(doc);
        watchWrap(doc);
        watchSettingsNav(doc);
        phase("logo", () => { reserveLogo(doc, dom); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("decorate", () => { try { deps.decorate?.(doc, dom); } catch { /* The Library keeps Steam's look. */ } });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        phase("orb", () => { placeOrb(doc, current.clock); keepTopBar(doc, current.clock); });
        phase("top-bar-note", () => { noteTopBar(doc, current.maps); });
        { spent += deps.now() - mark; yield; mark = deps.now(); }
        // 3.4.24 (AD1): focus-state :has() marks follow the focus (after the page's own focus watches).
        watchHasFocus(doc);
        watchInput(doc);
      } catch { /* A Steam popup may close while it is being styled. */ }
      if (guardKey) spendGuard(doc, guardKey, spent + deps.now() - mark);
      pageDirty.delete(doc); // 3.5.7: passed in full (a pass cancelled before this keeps it dirty)
    }
    // 3.5.7 (items 1a and 1b): a game overlay's documents first, each passed whole (core3507.ts passOrder3507): in 3.5.6
    // they came last and a newer pass restarted the slices from the first document, so their marks were late or missing.
    const titleOf = (doc: Document) => { try { return doc.title; } catch { return ""; } };
    function* docPasses(): Generator<void> {
      for (const doc of passOrder3507(docs, titleOf)) {
        const head = heads.get(doc);
        if (!head) continue;
        if (passWhole3507(titleOf(doc))) { const steps = docPass(doc, head); while (!steps.next().done) { /* Whole. */ } yield; }
        else yield* docPass(doc, head);
      }
    }
    const finish = () => {
      noteSettingsGuard(guardSeen);
      // 3.5.5 (item 2, the 3.5.4 tour's top Library cost "pass-qam-size 23.9 ms/s (library-completed)"): Quick Access's
      // sizing measures its placeholder in the main window (getBoundingClientRect), a forced layout of the Library grid
      // Steam is still adding rows to, on every pass with Quick Access closed. It runs now only while Quick Access is open,
      // when a Quick Access panel Core has not sized appears, or when a window's size changed (qamSizeDue); the open itself
      // sizes at once (watchSideMenu).
      if (qamSizeNeeded(docs, current.dom ?? {})) phase("qam-size", () => { try { sizeQam(docs, current.dom ?? {}); } catch { /* Quick Access keeps Steam's width. */ } });
      phase("sweep", () => { sweep(docs); });
      const counts: Record<string, number> = {};
      for (const surface of surfaces.values()) counts[surface.host.id] = (counts[surface.host.id] ?? 0) + 1;
      diagnostics.hosts = counts;
      phase("orbs-update", () => { updateOrbs(); });
      phase("probe", () => { try { deps.probe?.tick(docs); } catch { /* The snapshot is diagnostics only. */ } });
      if (!unpin && deps.pinPrompts && pinTries < 120) {
        pinTries++;
        try { unpin = deps.pinPrompts(); } catch { unpin = undefined; }
        if (!unpin && pinTries === 120) logOnce("prompts", "[Core UI] Steam's navigation source was not found; button hints follow Steam's own choice");
      }
      wake();
    };
    passSlicer.run(docPasses(), finish, sliced);
  }

  function teardown() {
    passSlicer.cancel(); // 3.5.6
    for (const doc of [...styles.keys()]) { try { doc.getElementById(ACHIEVEMENTS_SHEET_ID)?.remove(); } catch {} } // 3.5.2
    if (loop !== undefined) { try { deps.frame.cancel(loop); } catch {} loop = undefined; }
    if (unpin) { try { unpin(); } catch {} unpin = undefined; }
    pinTries = 0;
    topBarKept.clear();
    for (const orb of orbs) { try { orb.remove(); } catch {} }
    orbs.clear();
    last = undefined;
    for (const surface of [...surfaces.values()]) release(surface);
    for (const observer of observers.values()) { try { observer.disconnect(); } catch {} }
    observers.clear();
    for (const [doc, handler] of focusWatch) { try { doc.removeEventListener("focusin", handler, true); } catch {} }
    focusWatch.clear();
    for (const doc of [...hasState.keys()]) unmarkHas(doc);
    for (const [doc, watch] of scrollWatch) { try { doc.removeEventListener("scroll", watch.handler, true); } catch {} }
    scrollWatch.clear();
    for (const stop of railWatch.values()) stop();
    railWatch.clear();
    for (const stop of wrapWatch.values()) stop();
    wrapWatch.clear();
    for (const stop of settingsNavWatch.values()) stop();
    settingsNavWatch.clear();
    for (const stop of homeWatch.values()) { try { stop(); } catch {} }
    homeWatch.clear();
    for (const stop of edgeWatch.values()) { try { stop(); } catch {} }
    for (const stop of tabFollowWatch.values()) { try { stop(); } catch {} }
    tabFollowWatch.clear();
    for (const stop of motionWatch.values()) { try { stop(); } catch {} } // 3.4.25 (AE4, AE6)
    motionWatch.clear();
    for (const stop of keeperWatch.values()) { try { stop(); } catch {} }
    keeperWatch.clear();
    for (const stop of inputWatch.values()) stop(); // 3.5.6 (item 1)
    inputWatch.clear();
    for (const stop of playBarStillWatch.values()) { try { stop(); } catch {} }
    playBarStillWatch.clear();
    edgeWatch.clear();
    try { fullHeight.releaseAll(); } catch {}
    for (const element of [...qamSized]) unsizeQam(element);
    edits.restoreAll();
    qamWidenTried = new WeakSet<object>();
    sideOpen = "";
    for (const element of chromes) { try { element.removeAttribute(CORE_UI_CHROME_ATTRIBUTE); element.removeAttribute(CORE_UI_HEADER_ATTRIBUTE); } catch {} }
    for (const element of libraryScrollers) { try { element.removeAttribute(CORE_LIBRARY_SCROLLER_ATTRIBUTE); (element as any).style?.removeProperty?.(CORE_LIBRARY_TOP_VAR); } catch {} }
    libraryScrollers.clear();
    // 3.4.19 (W21): the Library strip goes with Core UI.
    for (const [doc] of styles) { try { removeLibraryStrip(doc as any); } catch { /* Gone. */ } }
    chromes.clear();
    for (const [doc, style] of styles) {
      try { style.remove(); } catch {}
      try { deps.undecorate?.(doc); } catch {}
      try {
        doc.documentElement.removeAttribute(CORE_UI_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_FULL_PANELS_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_ROUTE_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_PAGE_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_MAIN_WINDOW_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_IN_GAME_HEADER_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_GAME_RUNNING_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_OVERLAY_ATTRIBUTE);
        try { doc.getElementById(CORE_FONTS_STYLE_ID)?.remove(); } catch {}
        doc.documentElement.removeAttribute(CORE_NET_OK_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_SIDE_OPEN_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_FALLBACK_ATTRIBUTE);
        for (const element of Array.from(doc.querySelectorAll(`[${FALLBACK_LAYER_ATTRIBUTE}]`))) element.removeAttribute(FALLBACK_LAYER_ATTRIBUTE);
        try { doc.documentElement.style?.removeProperty?.(CORE_HOME_CUT_VAR); doc.documentElement.style?.removeProperty?.(CORE_EDGE_VAR); doc.documentElement.style?.removeProperty?.(CORE_LIBRARY_TOP_ROOT_VAR); } catch { /* No inline style. */ }
        for (const attribute of [CORE_UI_HOST_ATTRIBUTE, CORE_UI_CLEAR_ATTRIBUTE, CORE_UI_CHROME_ATTRIBUTE, CORE_UI_HEADER_ATTRIBUTE, CORE_STEAM_UPDATER_ATTRIBUTE, CORE_WIDE_ATTRIBUTE,
          CORE_PALETTE_ATTRIBUTE, CORE_FLAT_ATTRIBUTE, CORE_INK_ATTRIBUTE, PALETTE_SEEN_ATTRIBUTE, CORE_RULE_ATTRIBUTE, CORE_HIDDEN_ATTRIBUTE]) {
          for (const element of Array.from(doc.querySelectorAll(`[${attribute}]`))) element.removeAttribute(attribute);
        }
        // 3.4.22 (Z14): a tab row's fit mark.
        for (const element of Array.from(doc.querySelectorAll(`[${TABS_FIT_ATTRIBUTE}]`))) element.removeAttribute(TABS_FIT_ATTRIBUTE);
        for (const attribute of [PALETTE_KEY_ATTRIBUTE, CORE_RENAMED_ATTRIBUTE, SEARCH_BADGE_ATTRIBUTE]) for (const element of Array.from(doc.querySelectorAll(`[${attribute}]`))) element.removeAttribute(attribute);
        doc.documentElement.removeAttribute(SEARCH_STORE_ATTRIBUTE);
        doc.documentElement.removeAttribute(CORE_PAGE_SCROLLED_ATTRIBUTE);
        for (const element of Array.from(doc.querySelectorAll(`[${MEDIA_EMPTY_ATTRIBUTE}]`))) element.remove();
      } catch {}
    }
    styles.clear();
    diagnostics.state = "off";
    diagnostics.hosts = {};
  }

  // ---- 3.4.22 (Z1, Z23, Z29: the 1 s loop carries data only) ----
  // The tour of 3.4.21 measured the one-second sync at 30-60 ms per run on long Library tabs: every second it re-read the
  // whole page (document queries, the grid's and the tab row's boxes, computed styles) and wrote whatever had drifted,
  // and every restyle it did showed late (a "flash then fix"). The DOM pass (sync) now runs only when something it
  // depends on changed:
  // - a route change (watched every ROUTE_WATCH_MS by reading the path, no DOM): a pass on the next frame, then the
  //   PASS_SETTLE_MS passes that catch the parts a page mounts late;
  // - Core's documents, a window title, the running game, the sheet (a class map Steam registered late), the online
  //   state or Core's settings changed (the one-second loop compares one string, no DOM);
  // - an element added to a page outside the Library's grid (the mutation observer), or a window resized: one pass,
  //   at least PASS_SPACING_MS after the previous one.
  // Records the pass's own writes cause are dropped (takeRecords), so a pass never asks for the next one.
  let lastSignature = "", lastRoute = "", lastPassAt = Number.NEGATIVE_INFINITY, passTimer: any, pagePending = false, badgesPending = false;
  const settleTimers: any[] = [];
  const docIds = new WeakMap<object, number>();
  let nextDocId = 1, sheetVersion = 0, lastSheet: any;
  const later = (run: () => void, ms: number): any => { try { return (globalThis as any).setTimeout(run, ms); } catch { return undefined; } };
  const cancelLater = (handle: any) => { try { (globalThis as any).clearTimeout(handle); } catch { /* Gone. */ } };
  function pageChange(record: any): boolean {
    const nodes = record?.addedNodes;
    if (!nodes?.length) return false;
    let element = false;
    for (let i = 0; i < nodes.length && i < 16; i++) if (nodes[i]?.nodeType === 1) { element = true; break; }
    if (!element) return false;
    const target = record.target;
    for (const scroller of libraryScrollers) { try { if (scroller === target || (scroller as any).contains?.(target)) return false; } catch { /* Next. */ } }
    try { if (target?.closest?.(`[${FOCUS_STRIP_ATTRIBUTE}]`)) return false; } catch { /* Counted. */ }
    return true;
  }
  // 3.4.28 (AW7/AX1): the Library's layout work a pass left while the grid scrolled, run once the scrolling stops (or after
  // LIBRARY_CATCHUP_MAX_MS), alone in its own task, on every styled document, while the Library is still the route.
  function libraryCatchUp3428() {
    libraryCatchUpSince ??= deps.now();
    if (libraryCatchUpTimer !== undefined) return;
    const poll = () => {
      libraryCatchUpTimer = undefined;
      if (disposed || libraryCatchUpSince === undefined) return;
      if (!libraryCatchUpDue3428({ now: deps.now(), scrollAt: lastScrollAt, since: libraryCatchUpSince })) { libraryCatchUpTimer = later(poll, LIBRARY_CATCHUP_POLL_MS); return; }
      libraryCatchUpSince = undefined;
      const route = routeHead(read(() => deps.route?.()));
      if (route !== "library") return;
      const dom = sheet?.dom ?? lastDom;
      perfTime("pass-library-idle", () => {
        for (const doc of [...styles.keys()]) {
          try { markLibrary(doc, dom, route); } catch { /* The next pass. */ }
          try { markLibraryBars3427(doc, dom.library, dom.capsule); } catch { /* Steam's bar stays. */ }
        }
      });
      for (const observer of observers.values()) { try { observer.takeRecords?.(); } catch { /* Gone. */ } }
    };
    libraryCatchUpTimer = later(poll, LIBRARY_CATCHUP_POLL_MS);
    if (libraryCatchUpTimer === undefined) poll();
  }
  function pass(reason: string) {
    if (disposed) return;
    passTimer = undefined;
    pagePending = false;
    lastPassAt = deps.now();
    passReason = reason; // 3.4.28 (AW7/AX1)
    try { perfTime("ui-pass", () => sync(deps.slice === true && passSliced(reason))); } finally {
      passReason = "";
      perfCount(`ui-pass:${reason}`);
      for (const observer of observers.values()) { try { observer.takeRecords?.(); } catch { /* Gone. */ } }
    }
  }
  function requestPass(reason: string) {
    if (disposed || passTimer !== undefined) return;
    const wait = Math.max(PASS_DEBOUNCE_MS, lastPassAt + PASS_SPACING_MS - deps.now());
    passTimer = later(() => pass(reason), wait);
    if (passTimer === undefined) pass(reason);
  }
  function passNow(reason: string, now = false) {
    for (const handle of settleTimers.splice(0)) cancelLater(handle);
    if (passTimer !== undefined) { cancelLater(passTimer); passTimer = undefined; }
    let first: any;
    if (now) pass(reason);
    else {
      try { first = deps.frame.request(() => pass(reason)); } catch { first = undefined; }
      if (first === undefined) pass(reason);
    }
    for (const ms of PASS_SETTLE_MS) { const handle = later(() => pass(`${reason}-settle`), ms); if (handle !== undefined) settleTimers.push(handle); }
  }
  // What the DOM pass depends on, as one string read without touching the DOM's layout.
  function signature(): string {
    const parts: string[] = [];
    const current = stylesheet();
    if (current !== lastSheet) { lastSheet = current; sheetVersion++; }
    parts.push(`s${sheetVersion}`, `f${fullPanelsSetting.get() ? 1 : 0}`, `r${read(() => deps.route?.()) ?? ""}`);
    let running = false;
    try { running = deps.running(); } catch { running = false; }
    parts.push(`g${running ? 1 : 0}`, hdrSignature()); // 3.5.7 (HDR palette)
    try { parts.push(`o${(globalThis as any).navigator?.onLine === false ? 0 : 1}`); } catch { /* Unknown. */ }
    let docs: Document[] = [];
    try { docs = deps.documents(); } catch { docs = []; }
    for (const doc of docs) {
      let id = docIds.get(doc);
      if (!id) { id = nextDocId++; docIds.set(doc, id); }
      let title = "";
      try { title = String(doc.title ?? ""); } catch { title = ""; }
      parts.push(`${id}:${title}`);
    }
    return parts.join("|");
  }
  // The one-second loop: data only (the signature, the snapshot probe's own tick, the prompt pin, the stars' wake).
  function tick() {
    if (disposed) return;
    if (!deps.setting.get()) { if (styles.size) teardown(); lastSignature = ""; return; }
    const now = signature();
    if (now !== lastSignature) { lastSignature = now; passNow("change"); return; }
    let docs: Document[] = [];
    try { docs = [...styles.keys()]; } catch { docs = []; }
    try { deps.probe?.tick(docs); } catch { /* The snapshot is diagnostics only. */ }
    if (!unpin && deps.pinPrompts && pinTries < 120) {
      pinTries++;
      try { unpin = deps.pinPrompts(); } catch { unpin = undefined; }
    }
    wake();
  }
  function routeChanged(): boolean {
    if (disposed || !deps.setting.get()) return false;
    const route = String(read(() => deps.route?.()) ?? "");
    if (route === lastRoute) return false;
    lastRoute = route;
    perfCount("ui-route");
    return true;
  }
  function watchRoute() { if (routeChanged()) passNow("route"); }

  const unsubscribe = deps.setting.subscribe(() => { lastSignature = ""; sync(); });
  // 3.5.7 (HDR palette): HDR on or off, a new SDR white level or the setting re-writes the sheets at once.
  const unsubscribeHdr = (() => { try { return hdrHub()?.subscribe(() => { if (!disposed) { lastSignature = ""; sync(); } }) ?? (() => {}); } catch { return () => {}; } })();
  timer = deps.every.start(() => perfTime("ui-sync", tick), 1000);
  const sideTimer = deps.every.start(watchSideMenu, 150);
  const routeTimer = deps.every.start(watchRoute, ROUTE_WATCH_MS);
  lastRoute = String(read(() => deps.route?.()) ?? "");
  // 3.5.6 (item 4): Core UI's first pass: the sheet and the root's marks on every document now, the rest in slices.
  sync(deps.slice === true && passSliced("install"));
  lastPassAt = deps.now();
  return {
    sync,
    frame: (time: number) => frame(time),
    surfaces: () => [...surfaces.values()],
    sheet: () => sheet,
    diagnostics: () => diagnostics,
    dispose() {
      if (disposed) return;
      unsubscribe();
      unsubscribeHdr();
      unsubscribeOrb();
      try { deps.every.stop(timer); } catch {}
      try { deps.every.stop(sideTimer); } catch {}
      try { deps.every.stop(routeTimer); } catch {}
      if (passTimer !== undefined) cancelLater(passTimer);
      if (libraryCatchUpTimer !== undefined) { cancelLater(libraryCatchUpTimer); libraryCatchUpTimer = undefined; } // 3.4.28 (AW7/AX1)
      for (const handle of settleTimers.splice(0)) cancelLater(handle);
      teardown();
      disposed = true;
    },
  };
}

// Whether a stylesheet (a <style> or a stylesheet <link>) comes after `style` in its parent.
export function laterStylesheet(style: any): boolean {
  let next = style?.nextElementSibling;
  while (next) {
    const tag = String(next.tagName ?? "").toUpperCase();
    if (tag === "STYLE" || (tag === "LINK" && /\bstylesheet\b/i.test(String(next.getAttribute?.("rel") ?? "")))) return true;
    next = next.nextElementSibling;
  }
  return false;
}

// Steam's UI documents: the Big Picture window, every Steam UI window and their popups (the Steam menu and
// Quick Access are popups on some clients). 3.3.9 (TV snapshot: Quick Access and the Steam menu unstyled): on the
// current client they are BrowserViews, separate windows titled QuickAccess_uid* and MainMenu_uid* that no window store
// lists; `popups` answers those for each document found (popupDocuments below), so every popup gets the stylesheet,
// the Starfield and the full-height logic like the main window.
export function steamUiDocuments(host: any, router: any, popups?: (main: Document) => Document[]): Document[] {
  const documents = new Set<Document>(), windows: any[] = [];
  const values = (value: any): any[] => {
    try { return value?.values ? Array.from(value.values()) : Array.isArray(value) ? value : value && typeof value === "object" ? Object.values(value) : []; }
    catch { return []; }
  };
  const add = (value: any) => {
    try { if (value?.document && !value.closed && !windows.includes(value) && windows.length < 32) { windows.push(value); documents.add(value.document); } } catch {}
  };
  const addWindow = (value: any) => { for (const item of [value, value?.window, value?.m_Window, value?.m_BrowserWindow, value?.BrowserWindow]) add(item); };
  add(host);
  // 3.4.26 (AN9): a game overlay's window ("SP Overlay: <pid>") also from the store's OverlayWindows, and the BrowserViews
  // its own instance and menu store hold (its Steam menu and Quick Access), whatever the React walk reaches.
  const overlays: any[] = [];
  for (const store of [host?.SteamUIStore?.WindowStore, router?.WindowStore]) {
    for (const item of [store?.GamepadUIMainWindowInstance, ...values(store?.SteamUIWindows)]) addWindow(item);
    try { for (const item of values(store?.OverlayWindows).slice(0, 8)) { if (!overlays.includes(item)) overlays.push(item); addWindow(item); } } catch {}
  }
  for (let i = 0; i < windows.length; i++) {
    try { for (const popup of values(windows[i].g_PopupManager?.m_mapPopups)) addWindow(popup); } catch {}
  }
  for (const overlay of overlays) {
    for (const doc of heldBrowserViewDocuments(overlay)) { try { if (doc?.head && doc.documentElement && documents.size < 48) documents.add(doc); } catch {} }
  }
  if (popups) {
    for (const main of [...documents]) {
      let found: Document[] = [];
      try { found = popups(main) ?? []; } catch { found = []; }
      for (const doc of found.slice(0, 16)) { try { if (doc?.head && doc.documentElement && documents.size < 48) documents.add(doc); } catch {} }
    }
  }
  return [...documents];
}

// ---- 3.4.26 (AN9): BrowserViews a window instance holds itself ----
// The documents of the BrowserView owners (GetViewWindow + GetBrowserView) among an instance's own data properties and
// its menu store's, one level down (a Map's or an object's values). Getters are never called (no store is computed).
export function heldBrowserViewDocuments(instance: any): Document[] {
  const out: Document[] = [];
  const owner = (value: any) => { try { return typeof value?.GetViewWindow === "function" && typeof value?.GetBrowserView === "function"; } catch { return false; } };
  const take = (value: any) => {
    try { const view = value.GetViewWindow(); if (view && !view.closed && view.document && !out.includes(view.document)) out.push(view.document); } catch { /* A replaced view. */ }
  };
  const own = (object: any): any[] => {
    const found: any[] = [];
    try {
      for (const name of Object.getOwnPropertyNames(object).slice(0, 96)) {
        const descriptor = Object.getOwnPropertyDescriptor(object, name);
        if (descriptor && "value" in descriptor && descriptor.value && typeof descriptor.value === "object") found.push(descriptor.value);
      }
    } catch { /* Unreadable. */ }
    return found;
  };
  let store: any;
  try { const descriptor = instance && Object.getOwnPropertyDescriptor(instance, "MenuStore"); store = descriptor && "value" in descriptor ? descriptor.value : instance?.m_MenuStore; } catch { store = undefined; }
  for (const object of [instance, store]) {
    if (!object || typeof object !== "object") continue;
    for (const value of own(object)) {
      if (owner(value)) { take(value); continue; }
      try { if (value.window === value || typeof value.nodeType === "number") continue; } catch { continue; } // never a window's or a node's own properties
      let inner: any[] = [];
      try { inner = value instanceof Map ? Array.from(value.values()).slice(0, 32) : Array.isArray(value) ? value.slice(0, 32) : own(value).slice(0, 32); } catch { inner = []; }
      for (const item of inner) if (owner(item)) take(item);
    }
  }
  return out.slice(0, 8);
}
// A rescan asked for now (a game overlay's menu just opened): every popup finder looks again on its next call.
let popupRescanEpoch = 0;
export function requestPopupRescan(): void { popupRescanEpoch++; }

// BrowserView popups, re-discovered every POPUP_RESCAN_MS: Steam creates them lazily and can recreate them, and the
// owner cache only notices a closed one, never a new one.
export const POPUP_RESCAN_MS = 3000;
// `interval`: the UI Tour rescans every second (a toast's BrowserView lives only a few seconds).
export function popupDocuments(now: () => number = () => Date.now(), find: (main: Document) => Document[] = browserViewDocuments,
  invalidate: (main: Document) => void = invalidateOnboardingBrowserViewOwners, interval = POPUP_RESCAN_MS) {
  const scanned = new WeakMap<Document, number>();
  const epochs = new WeakMap<Document, number>(); // 3.4.26 (AN9): requestPopupRescan
  return (main: Document): Document[] => {
    const at = now(), last = scanned.get(main);
    if (last === undefined || at - last >= interval || (epochs.has(main) && epochs.get(main) !== popupRescanEpoch)) { try { invalidate(main); } catch {} scanned.set(main, at); epochs.set(main, popupRescanEpoch); }
    try { return find(main); } catch { return []; }
  };
}

// One animation frame in `view` (the window being drawn), with a timer backstop: a window Steam has stopped
// compositing never answers requestAnimationFrame, and the stars must not freeze because of it. The time passed on
// is always the main window's clock, so frames from different windows share one timeline.
export function frameIn(host: any, view: any, callback: (time: number) => void, fps = STARFIELD_FPS) {
  const target = view && typeof view.requestAnimationFrame === "function" ? view : host;
  const now = () => (typeof host?.performance?.now === "function" ? host.performance.now() : Date.now());
  let done = false, id: any, timer: any;
  const fire = () => { if (done) return; done = true; try { host.clearTimeout?.(timer); } catch {} try { if (id !== undefined) target.cancelAnimationFrame?.(id); } catch {} callback(now()); };
  try { if (typeof target?.requestAnimationFrame === "function") id = target.requestAnimationFrame(fire); } catch { id = undefined; }
  timer = host.setTimeout(fire, id === undefined ? 1000 / fps : 250);
  return { cancel() { done = true; try { host.clearTimeout?.(timer); } catch {} try { if (id !== undefined) target.cancelAnimationFrame?.(id); } catch {} } };
}

export function installCoreUi(options: {
  ui: any; mark?: string; wordmark?: string; setting?: CoreUiSetting; orb?: CoreUiDeps["orb"];
  decorate?: CoreUiDeps["decorate"]; undecorate?: CoreUiDeps["undecorate"]; probe?: CoreUiDeps["probe"];
  onRuntime?: (runtime: ReturnType<typeof createCoreUi>) => void;
}): () => void {
  const host: any = window;
  const runtime = createCoreUi({
    ui: options.ui,
    documents: (() => { const popups = popupDocuments(); return () => steamUiDocuments(host, options.ui?.Router, popups); })(),
    setting: options.setting ?? coreUiSetting,
    mark: options.mark,
    wordmark: options.wordmark,
    decorate: options.decorate,
    undecorate: options.undecorate,
    probe: options.probe,
    running: () => {
      const id = Number(host.SteamUIStore?.MainRunningAppID ?? options.ui?.Router?.MainRunningAppID ?? 0);
      return Number.isFinite(id) && id > 0;
    },
    frame: { request: (callback, view) => frameIn(host, view, callback), cancel: handle => handle?.cancel?.() },
    slice: true, // 3.5.6 (items 2 and 4)
    every: { start: (callback, ms) => host.setInterval(callback, ms), stop: handle => host.clearInterval(handle) },
    now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
    log: message => console.info(message),
    orb: options.orb,
    pinPrompts: () => pinControllerPrompts(host, promptsMemory(storage()), message => console.info(message)),
    route: () => String(host.location?.pathname ?? ""),
    sideMenu: () => {
      const running = Number(host.SteamUIStore?.MainRunningAppID ?? options.ui?.Router?.MainRunningAppID ?? 0) > 0;
      return jarvisMenuStore(host.SteamUIStore?.WindowStore ?? options.ui?.Router?.WindowStore, running ? 1 : 0)?.GetOpenSideMenu?.();
    },
    quickTab: () => {
      const running = Number(host.SteamUIStore?.MainRunningAppID ?? options.ui?.Router?.MainRunningAppID ?? 0) > 0;
      return jarvisMenuStore(host.SteamUIStore?.WindowStore ?? options.ui?.Router?.WindowStore, running ? 1 : 0)?.GetQuickAccessTab?.();
    },
  });
  try { host[Symbol.for("core.ui.diagnostics")] = runtime.diagnostics; } catch { /* Diagnostics are optional. */ }
  // 3.3.12: Core's resolved class maps for cooperating plugins (Forge reads them for screen two): each key holds every
  // duplicate module's class, "|"-separated (mergeMaps). A function, so a reader always gets the current build's maps.
  try { host[CORE_UI_CLASS_MAPS_KEY] = () => publicClassMaps(runtime.sheet()?.maps); } catch { /* Optional. */ }
  try { options.onRuntime?.(runtime); } catch { /* Diagnostics are optional. */ }
  return () => { try { delete host[CORE_UI_CLASS_MAPS_KEY]; } catch { /* Gone. */ } runtime.dispose(); };
}

// 3.3.12: window[Symbol.for("core.ui.classMaps")]: a copy of the maps Core found (map name -> key -> classes), or undefined
// before Core found any. A copy, so a reader cannot change Core's own.
export const CORE_UI_CLASS_MAPS_KEY = Symbol.for("core.ui.classMaps");
export function publicClassMaps(maps: Record<string, Record<string, string> | undefined> | undefined): Record<string, Record<string, string>> | undefined {
  if (!maps || typeof maps !== "object") return undefined;
  const out: Record<string, Record<string, string>> = {};
  for (const [name, map] of Object.entries(maps)) if (map && typeof map === "object") out[name] = { ...map };
  return Object.keys(out).length ? out : undefined;
}
