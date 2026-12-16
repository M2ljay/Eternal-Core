// Eternal Core: the UI Tour (docs/eternal/CORE-UI.md, "UI Tour"). Quick Access > Core > System > Run UI Tour walks
// Core's pages on its own, saves a Core UI snapshot (JSON) and the agent's screenshot (PNG) of each into one folder per
// run (%APPDATA%\GamingMode\diagnostics\ui-tour-<version>-<stamp>, quick_settings/ui_tour.py), then compares every page
// with the previous run and marks it Unchanged, Changed, New or Failed.
//
// Safety, by construction:
// - The tour only navigates (Steam's Navigation calls and routes) and opens menus. It never clicks an element: tabs are
//   switched the way Steam's own tab row switches them, through the tab model's setter (Home's setActiveTab, a tabbed
//   page's onShowTab, Quick Access's OpenQuickAccessMenu), and Core's Look section through Core's own section state
//   (3.3.17 TV: a synthetic click on Home's Club tab was followed by Steam's interface reloading). `guardActivation`
//   still vets the one element the tour touches at all (the search field it focuses): never a link or anything inside
//   one, never an element with a navigation handler, never a control whose words or classes say Play, Install,
//   Uninstall, Buy, Delete or any other action (ACTION_WORDS, ACTION_CLASSES).
// - Before each step the step is recorded with the backend (ui_tour_step): if Steam's interface reloads on a step, Core
//   finds the tour in progress at its next start, marks that page Failed and offers to resume after it.
// - Store pages only on the store allowlist's home and app pages (storeUrlAllowed): never cart, checkout, login,
//   account, wallet or gift pages.
// - While it runs every controller button is swallowed (no stray A on a Play button); B cancels. Cancelling still saves
//   what was captured, and the user's starting page is restored either way.
//
// Pure apart from TourDeps: tests/coreUiTour.test.mjs drives the planner, the settle logic, the guard and the whole run
// with fakes. The Steam wiring is CoreUiTour.tsx.
import type { GameGeometry, HomeRowGeometry, LibraryChrome } from "./coreUiChecks";
import type { AbResult, SheetStats, StyleVariant } from "./coreStyleAb";
import { abAverage, abAverageLine, abRounds } from "./coreStyleAb";
import { styleAbWarning3508 } from "./core3508"; // 3.5.8 (item 4)
import { animationHolder, animationTargetHidden } from "./coreCapture3427";
// 3.4.28 (agent m4/3428-perf: AW7/AX1 libraryCoreTask, BB5 Warp after the window).
import { coreTaskWarning3428, warpWindowLine3428 } from "./core3428Perf";
// 3.5.2 milestone 1 (BF1 menu walk, BE2 Walkthrough timing, the Media step, the baseline).
// 3.5.3: a game's launcher in front of the in-game pass (no Steam overlay yet).
import { LAUNCHER_NOTE, LAUNCHER_POLL_MS, LAUNCHER_WAIT_MS, launcherVerdict } from "./core3503InGame";
import { perfOverlay3503Verdict } from "./core3503Perf";
import { requestSearchQuery, SEARCH_SAMPLE_QUERY } from "./core3505Search";
import { stripModeVerdict } from "./core3506";
import { LIVING_TOUR_KEY, LIVING_TOUR_TITLE, livingLine, parseLivingTimings } from "./core3507Living"; // 3.5.7
import { INGAME_HDR_KEY } from "./core3507Hdr"; // 3.5.7 (HDR palette)
import { exitTourGame3508, exitVerdict3508, INGAME_WALKTHROUGH_KEY_3508, tourEndPlan3508, walkthroughLiveVerdict3508 } from "./core3508"; // 3.5.8 (Tour safety, in-game Walkthrough)
import { BASELINE_KEY, BASELINE_MAX_MS, BASELINE_POLL_MS, BASELINE_RUNS, BASELINE_TITLE, baselineFromFacts, baselineLine, bootToHome, libraryLongTasks, medianMs, mediaArrivedNote, menuWalkVerdict, handoffDryRunLine, perfOverlayVerdict, walkthroughTimingProblem, type BaselineInput, type BootTimes, type MenuWalk, type PerfOverlaySeen } from "./core3502M1";

export const CORE_QAM_TAB = 0x50484B;
export const JARVIS_QAM_TAB = 0x4A5256;
// 3.5.4: Core's Home tab (the house through Home Assistant, core3504Home.ts HOME_TAB_ID); homePane3504 is recorded on it.
export const HOME_QAM_TAB = 0x484D45;
export const DECKY_QAM_TAB = 999;

// ---- Page keys ----

export const KEY_MAX = 48;
// A page key: lower case ASCII letters and digits with single dashes (accents stripped first); `fallback` when nothing
// is left (a label in another script).
export function tourKey(text: unknown, fallback = "page"): string {
  let value = String(text ?? "");
  try { value = value.normalize("NFKD").replace(/[̀-ͯ]/g, ""); } catch { /* Older engines: as it is. */ }
  value = value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  value = value.slice(0, KEY_MAX).replace(/-+$/, "");
  return value || fallback;
}
export const validKey = (key: unknown) => typeof key === "string" && key.length > 0 && key.length <= KEY_MAX && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key);
// Keys are unique within a run: a second "home-favorites" becomes "home-favorites-2".
export function uniqueKey(key: string, taken: Set<string>): string {
  let out = key, n = 2;
  while (taken.has(out)) { const suffix = `-${n++}`; out = key.slice(0, KEY_MAX - suffix.length).replace(/-+$/, "") + suffix; }
  taken.add(out);
  return out;
}
export function prefixed(prefix: string, label: unknown, index: number): string {
  return tourKey(`${prefix}-${tourKey(label, `tab-${index + 1}`)}`);
}

// ---- The fixed fallback list (the order a tour visits Core in) ----

// 3.4.16 (tour 3.4.15 T1: steps 56-63 "timeout: page not reached" on the removed Dashboard Settings pages): Steam
// Settings > Core's pages, in the sidebar's order: Core's own group (coreSettingsMergeModel.ts CORE_GROUP), then the
// Steam pages Core's card sits on (MERGED_CATEGORIES). Each is opened through Core's own opener (openCoreSettings).
// 3.4.16 (G8): Updates, Plugins, Health and System moved here from the retired Dashboard sections.
// 3.4.17 (G8, U2): Task manager joins them; Plugins is part of Updates & plugins.
// 3.4.20 (X1, X18): Core's group is Voice, Home Assistant, Look, Power, Streaming, Plugins, Health; the retired Updates,
// Task manager and Startup & streaming routes are gone. "updates" is Steam's System page with Core's updates on it.
export const CORE_SETTINGS_TOUR: readonly string[] = ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup", "sound", "display", "controller", "notifications", "updates"];
export const DOWNLOADS_ROUTE = "/library/downloads";
export const coreSettingsKey = (category: string) => `settings-core-${category}`;
export const QAM_USAGE_KEY = "qam-core-usage";
// 3.5.3: Quick Access > Core's Players pane (players3503 is recorded on its capture).
export const QAM_PLAYERS_KEY = "qam-core-players";
// 3.5.5: Quick Access > Core > Search, opened with a sample query (searchEverything3505 is recorded on its capture).
export const QAM_SEARCH_KEY = "qam-core-search";
// 3.5.4: Quick Access > Core's game pane, Core game settings (gameSettings3504 is recorded on its capture). It exists only
// while a game runs, so with no game the step is skipped with that reason.
export const QAM_GAME_SETTINGS_KEY = "qam-core-game-settings";
export const QAM_NO_GAME = "no game is running (Core game settings belong to the running game)";
export const DASHBOARD_REDIRECT_KEY = "dashboard-redirect";
export const DASHBOARD_OLD_ROUTE = "/playhub-dashboard";
function CORE_SETTINGS_TOUR_KEYS(): string[] { return CORE_SETTINGS_TOUR.map(coreSettingsKey); }
// 3.4.23 (AC6, Vonn's video: Steam's own Settings pages in Steam's blue): every Steam page Vonn listed, by its route (the
// settings merge's own routes, tour 3.4.22 36 settingsMerge), captured with the steamBlue and settingsSync probes.
export const STEAM_SETTINGS_TOUR: readonly string[] = ["internet", "display", "customization", "cloud", "gamerecording", "library", "interface", "home", "ingame", "keyboard", "system"];
export const steamSettingsKey = (page: string) => `settings-steam-${page}`;
function STEAM_SETTINGS_TOUR_KEYS(): string[] { return STEAM_SETTINGS_TOUR.map(steamSettingsKey); }
// 3.4.23 (AC6): the sidebar walked fast, the focused row against the page shown at each step (recorded, never captured).
export const SETTINGS_SYNC_KEY = "settings-sync";
export const SETTINGS_SYNC_TITLE = "Settings: the page follows the sidebar";
export const SETTINGS_SYNC = { steps: 14, stepWaitMs: 650, burst: 8, burstIntervalMs: 90, burstSettleMs: 1200 } as const;
export type SettingsSyncSample = { phase: "step" | "burst"; focused: string; heading: string };
const syncLabel = (text: unknown) => String(text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
// Pure: every step's (and the burst's settled) focused row names the page shown. A sample without both names is not
// counted; none at all is a warning (not measured).
export function settingsSyncOutcome(samples: SettingsSyncSample[]): { failure: string | null; warning: string | null } {
  const read = samples.filter(sample => syncLabel(sample.focused) && syncLabel(sample.heading));
  if (!read.length) return { failure: null, warning: "settings sync: not measured (no sidebar focus and page heading read)" };
  const off = read.filter(sample => { const a = syncLabel(sample.focused), b = syncLabel(sample.heading); return !(a === b || a.includes(b) || b.includes(a)); });
  if (!off.length) return { failure: null, warning: null };
  const first = off[0];
  return { failure: `settings sync: ${off.length} of ${read.length} ${first.phase === "burst" ? "after the fast scroll" : "steps"}: "${first.focused.trim().slice(0, 24)}" focused, "${first.heading.trim().slice(0, 24)}" shown`.slice(0, 240), warning: null };
}

export type PageGroup = "home" | "library" | "game-steam" | "game-rom" | "media" | "downloads" | "settings" | "search" | "store" | "steam-menu" | "power-menu" | "qam" | "dashboard" | "toast";
export const TOUR_GROUPS: PageGroup[] = ["home", "library", "game-steam", "game-rom", "media", "downloads", "settings", "search", "store", "steam-menu", "power-menu", "qam", "dashboard", "toast"];
// Used where the live UI cannot be read (no tab row found, an API missing): the pages a tour expects there.
export const FALLBACK_PAGES: Record<PageGroup, string[]> = {
  // 3.4.3: Home and Consoles share one shape: each page's row, then its two tabs on screen two.
  // 3.4.17 (G8): Apps, a Home tab now.
  home: ["home-favorites", "home-achievements", "home-apps", "home-consoles", "consoles-recents", "consoles-club"],
  library: ["library"],
  "game-steam": ["game-steam"],
  "game-rom": ["game-rom"],
  media: ["media"],
  downloads: ["downloads"],
  // 3.4.16 (tour 3.4.15 T1): Steam Settings > Core and each of its pages (the Dashboard's Settings pages are gone).
  settings: ["settings", ...CORE_SETTINGS_TOUR_KEYS(), ...STEAM_SETTINGS_TOUR_KEYS(), SETTINGS_SYNC_KEY],
  search: ["search", "search-focused"],
  store: ["store-front", "store-app"],
  "steam-menu": ["steam-menu"],
  "power-menu": ["power-menu"],
  // 3.4.3: Quick Access > Core is the Quick panel (no Look section there any more); tabs not on Core's rail are skipped.
  // 3.4.17 (G8): Quick Access > Core's Usage pane after the Core tab.
  // 3.4.27 (AS9): Friends, Settings, Performance, Help and Music are off Core's rail by design: no steps.
  // 3.5.3: Players after Usage.
  qam: ["qam-notifications", "qam-core", QAM_USAGE_KEY, QAM_PLAYERS_KEY, QAM_SEARCH_KEY, QAM_GAME_SETTINGS_KEY, "qam-jarvis"],
  // 3.4.17 (G8): the Core Dashboard is retired: Apps is a Home tab (home-apps), Task manager a page of Steam Settings >
  // Core (settings-core-task-manager), Usage a Quick Access pane (qam-core-usage). What is left is its old route, checked
  // to land in Steam Settings > Core.
  dashboard: [DASHBOARD_REDIRECT_KEY],
  toast: ["toast"],
};
// Steam's Quick Access tabs by id (Decky's enum) and Core's own, for names when a rail tab carries no label.
export const QAM_TAB_NAMES: Record<number, string> = { 0: "notifications", 1: "remote-play-together", 2: "voice-chat", 3: "friends", 4: "settings", 5: "performance",
  6: "help", 7: "music", [DECKY_QAM_TAB]: "decky", [CORE_QAM_TAB]: "core", [JARVIS_QAM_TAB]: "jarvis", [HOME_QAM_TAB]: "home" };
// 3.4.27 (AS9, tour 3.4.26 steps 84-88 "not on the rail"): Steam's Friends (3), Settings (4), Performance (5), Help (6) and
// Music (7) tabs are off Core's rail by design (QAM_OFF_RAIL_BY_DESIGN): not a step at all, neither in the fixed list nor
// read from the rail, unless the rail itself shows one (then it is captured as before).
export const QAM_OFF_RAIL_BY_DESIGN: readonly number[] = [3, 4, 5, 6, 7];
export const QAM_FALLBACK_TABS = [0, DECKY_QAM_TAB, CORE_QAM_TAB, JARVIS_QAM_TAB];
// 3.4.2 (3.4.1 TV: "Quick Access: core", "Quick Access: jarvis"): a rail tab is mostly an icon without a label, so the
// page is titled by the tab's own name, never its id. `labels` (CoreUiTour.tsx passes the user's language) wins.
export const QAM_TAB_LABELS: Record<string, string> = { notifications: "Notifications", "remote-play-together": "Remote Play Together", "voice-chat": "Voice chat",
  friends: "Friends", settings: "Settings", performance: "Performance", help: "Help", music: "Music", decky: "Decky", core: "Core", jarvis: "Jarvis", home: "Home" };
export function qamTabLabel(name: string | undefined, labels: Partial<Record<string, string>> = {}): string {
  if (!name) return "";
  return labels[name] || QAM_TAB_LABELS[name] || readableName(name);
}

// A tab row as Steam's own tabbed page holds it: each tab's id and title, the active one, and the setter Steam's tab row
// calls itself when a tab is chosen.
export type TourTab = { id: string; title: string };
export type TourTabModel = { tabs: TourTab[]; active: () => unknown; show: (id: string) => void };
// The tabs of one page as the tour visits them: the live tabs when found (each keyed by its label), else the fallback
// names, each marked `missing` so the run says which expected tab was not on screen.
export type PlannedTab = { key: string; title: string; index: number; id?: string; missing?: boolean };
// A fallback entry may carry the tab's id (Home's tabs: Core knows them); the tour looks for it again at its step.
export function planTabs(prefix: string, live: TourTab[], fallback: Array<{ key: string; title: string; id?: string }>): PlannedTab[] {
  const taken = new Set<string>();
  if (live.length) return live.slice(0, 24).map((tab, index) => {
    // A title that is still a token (a model built without tabTitle) is never shown or keyed as it is.
    const title = tabTitle(tab.title, tab.id);
    return { key: uniqueKey(prefixed(prefix, title || tab.id, index), taken), title: title || `${prefix} ${index + 1}`, index, id: tab.id };
  });
  return fallback.map((tab, index) => ({ key: uniqueKey(tab.key, taken), title: tab.title, index, missing: true, ...(tab.id !== undefined ? { id: String(tab.id) } : {}) }));
}

// Finds a tabbed page's model among the props of a tab row's React ancestors (nearest first): Steam's tabbed pages
// carry `tabs` (each with an id and a title) and either `onShowTab` / `activeTab` or `setActiveTab` / `strActiveTab`.
// Undefined when none is found: the tour then does not switch that row's tabs at all.
//
// A tab's title is what the page shows, never its id: 3.4.0 TV listed the Library's first tab as "#LibraryTab_AllGames"
// (Steam hands that tab a localization token, or an element, where the other tabs carry their label). A token is
// localized through `localize` (the panel passes Steam's LocalizationManager), else made readable ("All games"); a title
// that is an element gives its text; a tab with no title at all gets its id made readable, or "" for a numeric id (the
// Quick Access rail: the tour names those by Steam's tab id).
export type Localize = (token: string) => unknown;
const TOKEN = /^#[A-Za-z0-9_]+$/;
// "#LibraryTab_AllGames" -> "All games"; "#LibraryTab_VR" -> "VR"; "CoreFavorites" -> "Core favorites".
export function readableName(raw: unknown): string {
  let text = String(raw ?? "").trim().replace(/^#/, "");
  if (/_/.test(text)) text = text.slice(text.lastIndexOf("_") + 1) || text.replace(/_/g, " ");
  const words = text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/[-_\s]+/g, " ").trim().split(" ").filter(Boolean);
  return words.map((word, i) => i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : /^[A-Z0-9]{2,}$/.test(word) ? word : word.toLowerCase()).join(" ");
}
// The text of a title Steam gave as an element (a localized-string component or a span): its string children, else a
// token in its props. Bounded: a title is small.
function elementText(node: unknown, depth = 0): string {
  if (node === null || node === undefined || typeof node === "boolean" || depth > 4) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.slice(0, 8).map(child => elementText(child, depth + 1)).join("");
  if (typeof node !== "object") return "";
  const props = (node as any).props;
  if (!props || typeof props !== "object") return "";
  const children = elementText(props.children, depth + 1);
  if (children.trim()) return children;
  for (const name of ["token", "strToken", "label", "title"]) if (typeof props[name] === "string" && props[name].trim()) return props[name];
  return "";
}
export function tabTitle(raw: unknown, id: string, localize?: Localize): string {
  let text = elementText(raw).replace(/\s+/g, " ").trim();
  const fromId = !text;
  if (fromId) text = /^\d+$/.test(id) ? "" : id;
  if (TOKEN.test(text)) {
    let localized: unknown;
    try { localized = localize?.(text); } catch { localized = undefined; }
    const shown = typeof localized === "string" ? localized.replace(/\s+/g, " ").trim() : "";
    text = shown && !shown.startsWith("#") ? shown : readableName(text);
  } else if (fromId && text) text = readableName(text);
  return text.slice(0, 40);
}
function tabsOf(list: any[], localize?: Localize): TourTab[] {
  const tabs: TourTab[] = [];
  for (const tab of list.slice(0, 24)) {
    const id = tab?.id ?? tab?.key ?? tab?.tab;
    if (id === undefined || id === null || typeof id === "object" || typeof id === "function") continue;
    tabs.push({ id: String(id), title: tabTitle(tab?.title, String(id), localize) });
  }
  return tabs;
}
// The tab list alone (Quick Access's rail: its tabs are opened through Steam's MenuStore, not a setter of the rail's).
export function tabListFromProps(chain: any[], localize?: Localize): TourTab[] {
  for (const props of chain.slice(0, 60)) {
    if (!props || typeof props !== "object" || !Array.isArray(props.tabs) || !props.tabs.length) continue;
    const tabs = tabsOf(props.tabs, localize);
    if (tabs.length) return tabs;
  }
  return [];
}

// React keeps two fibers per element (the current one and its alternate) and swaps them on every commit, but a DOM
// node's `__reactFiber$` key keeps pointing at the fiber that created it. Walking `.return` from there reads the props
// of every other commit: after one tab switch the tab row's tabbed page still says the old tab is active, after the next
// it is current again. That is why the 3.3.18 TV run failed every second Library tab (Installed, PlayStation, Sega,
// Retro) on "page not reached". The current path is found from the top instead: the fiber root's `current` HostRoot,
// then down through the children, at each level the child that is the node's ancestor or that ancestor's alternate.
// Undefined when the fiber is not attached to a root (the caller then keeps the plain walk).
export function currentFiberPath(fiber: any, limit = 4000): any[] | undefined {
  const up: any[] = [];
  try {
    for (let node = fiber; node && up.length < limit; node = node.return) up.push(node);
    const top = up[up.length - 1];
    let node = top?.stateNode?.current;
    if (!node || (node !== top && node !== top.alternate)) return undefined;
    const path = [node];
    for (let i = up.length - 2; i >= 0; i--) {
      const want = up[i], twin = up[i].alternate;
      let child = node.child, found: any, count = 0;
      while (child && count++ < 5000) { if (child === want || (twin && child === twin)) { found = child; break; } child = child.sibling; }
      if (!found) return undefined;
      node = found;
      path.push(node);
    }
    return path.reverse();
  } catch { return undefined; }
}
// The props of an element's React fiber and its ancestors (nearest first), from the current tree (currentFiberPath),
// else from the plain walk up.
export function fiberPropsChain(element: any, limit = 40): any[] {
  const out: any[] = [];
  try {
    const key = Object.keys(element ?? {}).find(name => name.startsWith("__reactFiber$"));
    const fiber = key ? element[key] : undefined;
    const path = currentFiberPath(fiber);
    if (path) { for (const node of path) { if (out.length >= limit) break; if (node.memoizedProps && typeof node.memoizedProps === "object") out.push(node.memoizedProps); } return out; }
    let node = fiber;
    for (let depth = 0; node && depth < limit; depth++, node = node.return) if (node.memoizedProps && typeof node.memoizedProps === "object") out.push(node.memoizedProps);
  } catch { /* Not React's. */ }
  return out;
}
export function tabModelFromProps(chain: any[], localize?: Localize): TourTabModel | undefined {
  for (const props of chain.slice(0, 60)) {
    if (!props || typeof props !== "object" || !Array.isArray(props.tabs) || !props.tabs.length) continue;
    const setter = typeof props.onShowTab === "function" ? props.onShowTab : typeof props.setActiveTab === "function" ? props.setActiveTab : undefined;
    if (!setter) continue;
    const tabs = tabsOf(props.tabs, localize);
    if (!tabs.length) continue;
    const activeKey = "activeTab" in props ? "activeTab" : "strActiveTab";
    let active = props[activeKey];
    return { tabs, active: () => active, show: (id: string) => { setter(id); active = id; } };
  }
  return undefined;
}

// ---- Safety: what the tour may activate ----

// Words of a control the tour must never press, in Steam's English UI and the eleven other languages Core speaks are not
// needed: the guard reads classes and roles too, and a tour only ever activates tabs and section headers.
export const ACTION_WORDS = /\b(play|resume|launch|start|stream|install|uninstall|reinstall|update|download|buy|purchase|add to cart|cart|checkout|pay|wallet|gift|redeem|delete|remove|erase|uninstall|verify|move|backup|restore|reset|repair|sign ?in|log ?in|sign ?out|log ?out|account|exit|quit|close game|restart|shut ?down|turn off|sleep|suspend|switch to desktop|desktop mode|send|accept|decline|confirm|apply|save|subscribe|follow|report|block)\b/i;
export const ACTION_CLASSES = /(play|launch|install|uninstall|purchase|buy|cart|checkout|delete|remove|stream|download|update|power|suspend|shutdown|restart)/i;
const NEVER_TAGS = new Set(["input", "textarea", "select", "option", "form", "a", "iframe", "video", "audio"]);

export type GuardVerdict = { ok: true } | { ok: false; reason: string };
// Props of an element (or its React owner) that would take the window somewhere: a link's target, a route, a URL.
const NAVIGATION_PROPS = ["href", "to", "url", "strURL", "route", "onNavigate", "navigate", "onOpenURL"];
function words(element: any): string {
  const parts: string[] = [];
  for (const name of ["aria-label", "title", "data-tooltip", "value"]) { try { const value = element?.getAttribute?.(name); if (value) parts.push(String(value)); } catch { /* Next. */ } }
  try { parts.push(String(element?.textContent ?? "").slice(0, 80)); } catch { /* No text. */ }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
function classText(element: any): string {
  try { const c = element?.className; return String(c?.baseVal ?? c ?? ""); } catch { return ""; }
}
// Answers whether the tour may click `element` (a tab or a section header the caller found). Refused: nothing, a
// detached element, an input / link / form element, a disabled control, anything whose words or classes (its own or
// its nearest ancestors') name an action, and anything holding a button-like descendant that does.
export function guardActivation(element: any): GuardVerdict {
  if (!element || typeof element !== "object") return { ok: false, reason: "nothing to activate" };
  try { if (element.isConnected === false) return { ok: false, reason: "not on screen" }; } catch { /* Fake elements. */ }
  const tag = String(element.tagName ?? "").toLowerCase();
  if (NEVER_TAGS.has(tag) && tag !== "input") return { ok: false, reason: `never a ${tag}` };
  // A link, or anything inside one: activating it can load another document in Steam's own window.
  try { if (element.closest?.("a[href],area[href],[href]")) return { ok: false, reason: "inside a link" }; } catch { /* Fake elements. */ }
  try { if (element.getAttribute?.("href") || element.getAttribute?.("formaction")) return { ok: false, reason: "a link" }; } catch { /* Next. */ }
  for (const props of reactProps(element)) {
    const found = NAVIGATION_PROPS.find(name => props && props[name] !== undefined && props[name] !== null && props[name] !== "");
    if (found) return { ok: false, reason: `navigation handler: ${found}` };
  }
  try { if (element.disabled === true || element.getAttribute?.("aria-disabled") === "true") return { ok: false, reason: "disabled" }; } catch { /* Next. */ }
  const text = words(element);
  if (ACTION_WORDS.test(text)) return { ok: false, reason: `action words: ${text.slice(0, 40)}` };
  let node = element, depth = 0;
  while (node && depth < 3) {
    if (ACTION_CLASSES.test(classText(node))) return { ok: false, reason: `action class: ${classText(node).slice(0, 40)}` };
    node = node.parentElement; depth++;
  }
  try {
    for (const inner of Array.from(element.querySelectorAll?.("button,[role=button],.DialogButton,input,a") ?? []).slice(0, 8) as any[])
      if (ACTION_WORDS.test(words(inner)) || ACTION_CLASSES.test(classText(inner))) return { ok: false, reason: "holds an action control" };
  } catch { /* Fake elements. */ }
  return { ok: true };
}
// The only way the tour touches an element.
// The props React gave an element and its nearest component owners (at most four), for the guard.
export function reactProps(element: any): any[] {
  const out: any[] = [];
  try {
    const key = Object.keys(element ?? {}).find(name => name.startsWith("__reactProps$"));
    if (key) out.push(element[key]);
    const fiberKey = Object.keys(element ?? {}).find(name => name.startsWith("__reactFiber$"));
    let fiber = fiberKey ? element[fiberKey] : undefined;
    for (let depth = 0; fiber && depth < 4; depth++, fiber = fiber.return) if (fiber.memoizedProps && typeof fiber.memoizedProps === "object") out.push(fiber.memoizedProps);
  } catch { /* Not a React element. */ }
  return out;
}
// The one way the tour touches an element: DOM focus on the search field (no click, no key, nothing typed).
export function safeFocus(element: any): GuardVerdict {
  const verdict = guardActivation(element);
  if (!verdict.ok) return verdict;
  if (String(element?.tagName ?? "").toLowerCase() !== "input") return { ok: false, reason: "not an input" };
  try { element.focus?.({ preventScroll: true }); return { ok: true }; } catch (error) { return { ok: false, reason: `focus failed: ${String((error as any)?.message ?? error).slice(0, 60)}` }; }
}

// The store pages a tour may open: the front page and an app page on Steam's own store host, nothing else.
const STORE_HOST = "store.steampowered.com";
export function storeUrlAllowed(url: unknown): boolean {
  let parsed: URL;
  try { parsed = new URL(String(url ?? "")); } catch { return false; }
  if (parsed.protocol !== "https:" || parsed.hostname.toLowerCase() !== STORE_HOST || parsed.port || parsed.username || parsed.password || parsed.search || parsed.hash) return false;
  const path = parsed.pathname.toLowerCase();
  if (/\/\/|\.\.|%2f|%5c|\\/.test(path)) return false;
  return path === "/" || /^\/app\/\d{1,10}\/?$/.test(path);
}
export const STORE_FRONT_URL = "https://store.steampowered.com/";
export const storeAppUrl = (appid: number) => `https://store.steampowered.com/app/${Math.floor(appid)}/`;

// ---- Settle: when a page is ready to capture ----

// 3.4.24 (AD11, step 82 "6 animation(s) still running" with nothing to say which): `running` names the animations
// still counted (name and target, at most RUNNING_NAMES_MAX), so a timeout says what it waited for.
export type SettleSample = { reached: boolean; pendingImages: number; animations: number; nodes: number; running?: string[] };
export const RUNNING_NAMES_MAX = 4;
export type SettleOptions = { timeoutMs: number; quietMs: number; minMs: number; pollMs: number };
export const SETTLE_DEFAULT: SettleOptions = { timeoutMs: 10_000, quietMs: 700, minMs: 600, pollMs: 150 };
export const SETTLE_SLOW: SettleOptions = { timeoutMs: 15_000, quietMs: 900, minMs: 1200, pollMs: 200 };
// The store's page lives in another process: its images and animations are out of reach, so a longer minimum stands in.
export const SETTLE_STORE: SettleOptions = { timeoutMs: 20_000, quietMs: 1500, minMs: 5000, pollMs: 250 };
export const SETTLE_MENU: SettleOptions = { timeoutMs: 6_000, quietMs: 500, minMs: 500, pollMs: 100 };
// A toast is on screen for a few seconds only: captured as soon as it has held still briefly.
export const SETTLE_TOAST: SettleOptions = { timeoutMs: 6_000, quietMs: 300, minMs: 300, pollMs: 100 };
// 3.4.9 (N5): Core's toast window fades in within about half a second and stays at least MIN_DURATION_MS (2 s,
// coreNotify.ts): captured 1.2 s after it is sent, with the settle bounded well inside that.
export const CORE_TOAST_CAPTURE_MS = 1200;
export const SETTLE_CORE_TOAST: SettleOptions = { timeoutMs: 1_800, quietMs: 200, minMs: CORE_TOAST_CAPTURE_MS, pollMs: 100 };
export const HOME_TABS_WAIT_MS = 4000;
// 3.4.3: how long a game page's tab row is waited for (screen two revealed) before its tabs are planned.
export const GAME_TABS_WAIT_MS = 5000;
// The game view's tabs, by name, when no row can be read (the ROM page's are the same as a Steam game's).
export const GAME_TAB_FALLBACK = ["Activity", "Your stuff", "Community", "Game info"];
// 3.4.3: Media and Downloads fill in after their route: a longer minimum, and their content (or empty state) required.
export const SETTLE_CONTENT: SettleOptions = { timeoutMs: 15_000, quietMs: 900, minMs: 1500, pollMs: 200 };
export const QAM_NOT_ON_RAIL = "not on the rail";
// 3.4.5 (3.4.4 tour: Friends, Settings, Performance, Help and Music failed "page not reached"): whether a Quick Access tab
// is on Core's rail, from the rail model itself. In order: the user's hidden tabs (the tab editor's "steam:<id>"), the
// tab ids Core's rail last rendered (qam.ts publishes them), then the tab's rail button (hidden, shown, or absent while
// other rail buttons exist). Undefined when nothing can tell.
export type QamRailFacts = { hidden?: string[]; railKeys?: string[]; node?: "shown" | "hidden" | "absent"; railNodes?: number };
export function qamRailVerdict(id: number, facts: QamRailFacts): boolean | undefined {
  if ((facts.hidden ?? []).includes(`steam:${id}`)) return false;
  if (facts.railKeys && facts.railKeys.length) return facts.railKeys.includes(String(id));
  if (facts.node === "hidden") return false;
  if (facts.node === "shown") return true;
  if (facts.node === "absent" && (facts.railNodes ?? 0) > 0) return false;
  return undefined;
}
export const NO_COLLECTOR_ROM = "no ROM from The Collector in the library";
// 3.4.19 (W19): the parity step's title on the results page.
export const GAME_PARITY_TITLE = "Game pages: Steam and ROM alike";
// 3.4.19 (W20): the Home tab row step's title.
export const HOME_ROW_TITLE = "Home: the tab row holds still";

// 3.4.5: the ROM the tour opens is one of The Collector's: a non-Steam shortcut whose exe is The Collector's launcher
// (rom-launcher, under its plugin folder), or that sits in one of its collections ("RomM: ...", "... (RomM)", "Installed
// ROMs"). Any other shortcut (an app such as Nuvio) never counts. The most recently played wins. Pure: the panel passes
// Steam's overviews, collections (name and app ids) and, where Steam has it, a shortcut's exe.
export const COLLECTOR_COLLECTION = /^romm:\s|\(romm\)\s*$|^(?:romm:\s*)?installed roms(?:\s*\([^()]*\))?$/i;
export const COLLECTOR_LAUNCHER = /[\\/](?:eternal-collector|romm-dock|the collector)[\\/].*rom-launcher(?:\.exe)?|[\\/]rom-launcher(?:\.exe)?["']?$/i;
export function pickCollectorRom(overviews: any[], collections: Array<{ name: string; ids: number[] }>, exeOf?: (appid: number) => string | undefined): number | undefined {
  const members = new Set<number>();
  for (const collection of collections.slice(0, 400)) if (COLLECTOR_COLLECTION.test(String(collection?.name ?? "").trim())) for (const id of (collection.ids ?? []).slice(0, 20000)) members.add(Number(id));
  let best: { appid: number; played: number } | undefined;
  for (const app of overviews.slice(0, 20000)) {
    const appid = Number(app?.appid);
    if (!Number.isFinite(appid) || appid <= 0 || app?.app_type !== 1073741824) continue;
    let exe = "";
    try { exe = String(exeOf?.(appid) ?? ""); } catch { exe = ""; }
    if (!members.has(appid) && !COLLECTOR_LAUNCHER.test(exe)) continue;
    const played = Number(app?.rt_last_time_played ?? 0) || 0;
    if (!best || played > best.played) best = { appid, played };
  }
  return best?.appid;
}

// 3.5.6 (item 5c): game-steam-activity and game-steam-your-stuff waited the full 15.2 s for Steam's community images (2
// and 13 still loading) and so skipped their scroll walks. A page that has arrived, holds still and runs no animation is
// ready IMAGE_GRACE_MS after it went quiet, whatever images are still loading; the capture notes how many.
export const IMAGE_GRACE_MS = 3000;
export function imagesNotWaitedFor(seen: { reached: boolean; pendingImages: number; animations: number; quietForMs: number; waitedMs: number; minMs: number }): boolean {
  return seen.reached && seen.pendingImages > 0 && seen.animations <= 0 && seen.quietForMs >= IMAGE_GRACE_MS && seen.waitedMs >= seen.minMs;
}
export type SettleVerdict = { state: "wait" } | { state: "settled"; waitedMs: number; imagesPending?: number } | { state: "timeout"; waitedMs: number; reason: string; imagesOnly: boolean };
// A pure, stateful judge fed one sample at a time: settled once the route (or menu) is reached, no image is loading, no
// finite animation runs, and the element count has held still for quietMs, but never before minMs. At timeoutMs it
// names what was still missing; `imagesOnly` says the page had arrived and held still and images still loading were
// the one thing missing (3.3.18 TV: artwork that never finishes loading is a note on an arrived page, not a failure).
export function createSettle(options: SettleOptions, startedAt: number) {
  let stableSince: number | undefined, lastNodes = -1, last: SettleSample | undefined;
  return {
    push(sample: SettleSample, now: number): SettleVerdict {
      last = sample;
      const waited = Math.max(0, now - startedAt);
      // Quiet counts from the first sample the page was reached in: a count that held while the route was elsewhere
      // says nothing about the page.
      if (!sample.reached) stableSince = undefined;
      else if (stableSince === undefined || sample.nodes !== lastNodes) stableSince = now;
      lastNodes = sample.nodes;
      const quiet = stableSince !== undefined && now - stableSince >= options.quietMs;
      if (sample.reached && sample.pendingImages <= 0 && sample.animations <= 0 && quiet && waited >= options.minMs) return { state: "settled", waitedMs: waited };
      // 3.5.6 (item 5c): images that never finish (Steam's community art on a game's Activity and Your Stuff tabs) no
      // longer hold an arrived, still page until the timeout: IMAGE_GRACE_MS after it went quiet it is captured, and the
      // capture says how many were still loading.
      if (stableSince !== undefined && imagesNotWaitedFor({ reached: sample.reached, pendingImages: sample.pendingImages, animations: sample.animations, quietForMs: now - stableSince, waitedMs: waited, minMs: options.minMs }))
        return { state: "settled", waitedMs: waited, imagesPending: sample.pendingImages };
      if (waited >= options.timeoutMs) return { state: "timeout", waitedMs: waited, reason: settleReason(last),
        imagesOnly: sample.reached && sample.pendingImages > 0 && sample.animations <= 0 && quiet };
      return { state: "wait" };
    },
  };
}
export function settleReason(sample: SettleSample | undefined): string {
  if (!sample || !sample.reached) return "timeout: page not reached";
  if (sample.pendingImages > 0) return `timeout: ${sample.pendingImages} image(s) still loading`;
  if (sample.animations > 0) return `timeout: ${sample.animations} animation(s) still running${sample.running?.length ? ` (${sample.running.join(", ")})` : ""}`;
  return "timeout: page still changing";
}
export type Clock = { now: () => number; wait: (ms: number) => Promise<void> };
export async function waitForSettle(sample: () => SettleSample, options: SettleOptions, clock: Clock, cancelled: () => boolean = () => false): Promise<{ ok: boolean; reason?: string; waitedMs: number; cancelled?: boolean; imagesOnly?: boolean; imagesPending?: number }> {
  const started = clock.now();
  const judge = createSettle(options, started);
  for (;;) {
    if (cancelled()) return { ok: false, reason: "cancelled", waitedMs: clock.now() - started, cancelled: true };
    let current: SettleSample;
    try { current = sample(); } catch { current = { reached: false, pendingImages: 0, animations: 0, nodes: -1 }; }
    const verdict = judge.push(current, clock.now());
    if (verdict.state === "settled") return { ok: true, waitedMs: verdict.waitedMs, ...(verdict.imagesPending ? { imagesPending: verdict.imagesPending } : {}) };
    if (verdict.state === "timeout") return { ok: false, reason: verdict.reason, waitedMs: verdict.waitedMs, imagesOnly: verdict.imagesOnly };
    await clock.wait(options.pollMs);
  }
}

// Whether an image still loading counts: it has a box and that box is inside its window's viewport. 3.3.18 TV: Home's
// lazy artwork below the fold (`loading="lazy"`, never started until scrolled to) stayed `complete === false` for good,
// so every menu and Quick Access tab opened over Home timed out on "3 image(s) still loading".
function imageInView(image: any): boolean {
  let r: any;
  try { r = image.getBoundingClientRect(); } catch { return true; }
  if (!r || !(r.width > 0 && r.height > 0)) return false;
  let width = NaN, height = NaN;
  try { const view = image.ownerDocument?.defaultView; width = Number(view?.innerWidth); height = Number(view?.innerHeight); } catch { /* Unknown window. */ }
  // A window of unknown size: the box alone decides (as before).
  if (!(width > 0 && height > 0)) return true;
  const top = Number(r.top ?? 0), left = Number(r.left ?? 0);
  const bottom = Number(r.bottom ?? top + r.height), right = Number(r.right ?? left + r.width);
  return bottom > 0 && right > 0 && top < height && left < width;
}
function contains(roots: any[], node: any): boolean {
  for (const root of roots) { try { if (root === node || root.contains?.(node)) return true; } catch { /* Gone. */ } }
  return false;
}
// What a set of Steam documents shows right now (the DOM half of a sample; `reached` is the step's own test). With
// `roots` (the open menu, Quick Access panel or toast, found by the step's `surface`) only what is inside them counts:
// elements, images and animations of the page behind a menu say nothing about the menu.
// 3.4.5 (3.4.4 tour: the toast failed "1 animation(s) still running"): a toast's card carries an animation that lasts as
// long as the toast itself (its countdown, its slide out); waiting for it would outlast the toast. On a toast only the
// short ones count (its entrance): an animation longer than this, or one that loops, is not waited for.
export const TOAST_ENTRANCE_MAX_MS = 1500;
// "name on tag.class" for one animation: its animation name (or the transitioned property) and its target.
export function animationLabel(animation: any): string {
  let name = "";
  try { name = String(animation?.animationName || animation?.transitionProperty || animation?.id || "animation"); } catch { name = "animation"; }
  let target = "";
  try {
    const el = animation?.effect?.target;
    const cls = String(el?.className?.baseVal ?? el?.className ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    target = el?.tagName ? `${String(el.tagName).toLowerCase()}${cls ? `.${cls}` : ""}${animation?.effect?.pseudoElement ?? ""}` : "";
    // 3.4.27 (AS4: "stroke-dashoffset on circle" said nothing about where): a target with no class or id of its own is
    // named with its nearest identifiable holder (coreCapture3427.ts animationHolder).
    const holder = target ? animationHolder(el) : "";
    if (holder) target = `${target} in ${holder}`;
  } catch { target = ""; }
  return `${name}${target ? ` on ${target}` : ""}`.slice(0, 120);
}
export function domSample(docs: any[], reached: boolean, roots: any[] = [], maxAnimationMs?: number): SettleSample {
  let pendingImages = 0, animations = 0, nodes = 0;
  const running: string[] = [];
  const scoped = Array.isArray(roots) && roots.length > 0;
  const areas = scoped ? roots.slice(0, 16) : docs.slice(0, 48);
  const animationDocs: any[] = [];
  for (const area of areas) {
    try { nodes += Number(area.getElementsByTagName?.("*")?.length ?? 0); } catch { /* Closed. */ }
    try {
      const images = Array.from((scoped ? undefined : area.images) ?? area.getElementsByTagName?.("img") ?? []).slice(0, 2000) as any[];
      for (const image of images) if (image.complete === false && imageInView(image)) pendingImages++;
    } catch { /* No images. */ }
    try { const doc = scoped ? (area.ownerDocument ?? area) : area; if (!scoped || !animationDocs.includes(doc)) animationDocs.push(doc); } catch { /* Gone. */ }
  }
  for (const doc of animationDocs) {
    try {
      for (const animation of (doc.getAnimations?.() ?? []).slice(0, 400) as any[]) {
        if (animation.playState !== "running") continue;
        if (scoped && !contains(roots, animation.effect?.target)) continue;
        // 3.4.27 (AS4, tour 3.4.26 steps 1-15): an animation on something not drawn at all (display none or visibility
        // hidden, on it or a holder: Steam's top-bar download indicator Core hides) changes nothing on screen.
        if (animationTargetHidden(animation.effect?.target)) continue;
        let end = Infinity;
        try { end = Number(animation.effect?.getComputedTiming?.().endTime ?? Infinity); } catch { end = Infinity; }
        // An endless animation (a pulse, a spinner that never ends) never settles: only finite ones count.
        if (!Number.isFinite(end)) continue;
        if (maxAnimationMs !== undefined) {
          let iterations = 1;
          try { iterations = Number(animation.effect?.getComputedTiming?.().iterations ?? 1); } catch { iterations = 1; }
          if (!Number.isFinite(iterations) || iterations > 1 || end > maxAnimationMs) continue;
        }
        animations++;
        if (running.length < RUNNING_NAMES_MAX) running.push(animationLabel(animation));
      }
    } catch { /* No animation API. */ }
  }
  return { reached, pendingImages, animations, nodes, ...(running.length ? { running } : {}) };
}

// 3.4.0: a toast is on screen when its card has a box inside its window's viewport (wholly: Steam slides it in from
// the right), nothing hides it (its own or an ancestor's opacity, visibility, display) and its window is shown.
export const TOAST_SHOWN_MS = 8000;
export type ToastBox = { left: number; top: number; right: number; bottom: number; width: number; height: number };
export function toastOnScreen(box: ToastBox | undefined, view: { width: number; height: number }, visible: boolean, docHidden = false): boolean {
  if (!box || !visible || docHidden) return false;
  if (!(box.width > 0 && box.height > 0)) return false;
  if (!(view.width > 0 && view.height > 0)) return true;
  return box.left >= -1 && box.top >= -1 && box.right <= view.width + 1 && box.bottom <= view.height + 1;
}

// ---- The run ----

// 3.4.3: "skipped": not captured on purpose (a Quick Access tab that is not on Core's rail), with its reason.
export type PageStatus = "unchanged" | "changed" | "new" | "failed" | "skipped";
// `warning`: a page that arrived and was captured but did not fully settle (images still loading, a tab that took a second
// switch); it keeps its Unchanged / Changed / New status.
export type TourPageResult = { index?: number; key: string; title: string; route?: string; status: PageStatus; diffScore?: number | null; json?: string | null; png?: string | null; failure?: string | null; warning?: string | null; skipped?: string | null };
export type TourSummary = { ok: boolean; run?: string; folder?: string; previous?: string | null; cancelled?: boolean; counts?: Record<PageStatus, number>; pages?: TourPageResult[]; error?: string;
  // 3.4.21 (Y0): the Library's scroll numbers in one line (the backend's finish_run, from every Library walk's perf).
  perf?: string;
  // 3.5.2 (milestone 1): the baseline line (finish_run, index.json "baseline").
  baseline?: string;
  // 3.5.2 (speed): what loading Core cost this session (coreLoadCost.ts loadCostLine, via the backend's finish_run).
  loadCost?: string };

// 3.5.2 (milestone 1): the baseline line, as the tour recorded it on its "baseline" page (index.json pages[].warning).
export function baselineOf(summary: { baseline?: string; pages?: Array<{ key?: string; warning?: string | null }> } | undefined): string | undefined {
  if (summary?.baseline) return summary.baseline;
  const page = (summary?.pages ?? []).find(item => item?.key === BASELINE_KEY);
  return typeof page?.warning === "string" && page.warning.startsWith("Baseline:") ? page.warning : undefined;
}

export type Expect = { route?: RegExp; routeChanged?: string; sideMenu?: number; qamTab?: number; deckyPlugin?: string; homePage?: string; selected?: () => boolean; visible?: string[] };

export type TourDeps = Clock & {
  backend: {
    start: () => Promise<{ ok?: boolean; run?: string; version?: string; folder?: string; error?: string } | undefined>;
    page: (run: string, index: number, key: string, title: string, route: string, snapshot: string, failure: string | null, warning?: string | null, skipped?: string | null) => Promise<{ ok?: boolean; error?: string } | undefined>;
    finish: (run: string, cancelled: boolean) => Promise<TourSummary | undefined>;
    // Records the step about to run (its number, key and title) before anything on screen changes, so a reload of
    // Steam's interface on that step is found at the next start (ui_tour_step).
    step?: (run: string, index: number, key: string, title: string) => Promise<unknown>;
  };
  // Resuming an interrupted tour: steps up to `after` were done (or are the one that reloaded Steam's interface) and
  // are skipped; `keys` are the pages the run already holds.
  resume?: { after: number; keys: string[] };
  steam: {
    route: () => string;
    navigate: (route: string) => void;
    steamWeb?: (url: string) => void;
    sideMenu: () => number;
    qamTab: () => number | undefined;
    openSteamMenu?: () => void;
    openPowerMenu?: () => void;
    // 3.4.22 (Z19): one gamepad Down in the open Steam menu (after its entry has the focus), and whether it was sent.
    menuDown?: () => void;
    menuDownDone?: () => boolean;
    // 3.4.23 (AC14): the focus moved to the open Steam menu's last row (Downs from the focused one), and whether it got
    // there; the capture's steamMenuScroll check then measures that row against the window.
    menuLast?: () => void;
    menuLastDone?: () => boolean;
    // 3.5.2 (BF1): Down through every row of the open Steam menu, each focused row measured against the menu's part on
    // screen (core3502M1.ts walkMenuDown).
    menuWalk?: () => Promise<MenuWalk>;
    // 3.5.2 (milestone 1): the agent's boot cue as Core's boot sequence read it, and when Core's Home was first drawn.
    bootTimes?: () => BootTimes | undefined;
    // 3.5.7: the agent's living-room timings (main.py core_living_timings; core3507Living.livingLine).
    livingTimings?: () => Promise<unknown>;
    homeFirstAt?: () => number | undefined;
    // 3.5.7: power-on, update size and days clean from the backend (core_baseline_facts), given the boot frame's time.
    baselineFacts?: (cueAt?: number) => Promise<unknown>;
    // 3.4.23 (AC13): the launch screen's wiring (coreLaunchScreen.ts readLaunchProbe), for the launch-probe page.
    launchProbe?: () => { hooks: Record<string, boolean>; wiredAt: string } | undefined;
    openQam?: (tab?: number) => void;
    closeMenus: () => void;
    escape: () => void;
    homePage?: () => string;
    setHomePage?: (page: string) => void;
    // A page's tabs as Core composes them, with their ids: Home's Favorites and Achievements, the Consoles page's
    // Recents and Club (3.4.3).
    homeTabs?: (page?: "home" | "consoles") => Array<{ key: string; title: string; id?: string }>;
    // 3.4.3: whether a Quick Access tab is on Core's trimmed rail (its rail button shown). Undefined: not known.
    qamTabShown?: (id: number) => boolean | undefined;
    // 3.4.16 (T1): Steam Settings > Core at one of its pages (coreSettingsMerge.tsx openCoreSettings); none: Core's group.
    openCoreSettings?: (category?: string) => void;
    // 3.4.17 (G8): a pane of Quick Access > Core (coreQuickPanel.ts requestQuickPane): "usage".
    openQuickPane?: (pane: string) => void;
    // 3.5.4: the running game's app id (0 without one), for the game settings step.
    runningGame?: () => number;
    // The ids Core's and Jarvis's Quick Access tabs carry now (through the Shortcuts bridge they are not Core's own).
    ownQamTabs?: () => { core?: number; jarvis?: number; home?: number };
    deckyPlugins?: () => string[];
    deckyActive?: () => string | undefined;
    openDeckyPlugin?: (name: string) => void;
    closeDeckyPlugin?: () => void;
    // 3.4.21 (Y18): Decky's Quick Access tab back on the rail (true) for the plugin captures, retired again (false).
    revealDeckyTab?: (on: boolean) => void;
    steamGame?: () => number | undefined;
    romGame?: () => number | undefined;
    toast?: (body: string) => void;
    // 3.4.26 (AN2): Steam's Library Filters dialog opened from the Library (the footer's Filter button), whether Core
    // marked it open (coreLibraryFilters3426.ts), and closed again.
    openLibraryFilters?: () => void;
    libraryFiltersOpen?: () => boolean;
    closeLibraryFilters?: () => void;
    // 3.4.20: what Steam's downloads are doing now: one downloading, one paused, queued only, or nothing.
    downloadState?: () => DownloadState | undefined;
    // 3.4.23 (agent m4/3423-perf): activates a plugin page's own tab (by its label, else its place); true when one was.
    pluginTab?: (label: string, index: number) => boolean;
  };
  dom: {
    docs: () => any[];
    // The tab rows the tour reads: "home", "library", "game", "qam".
    // The tab rows the tour switches: "home", "library", "game", "qam" (Steam's own model; never the row's elements).
    tabModel: (scope: "home" | "library" | "game" | "qam") => TourTabModel | undefined;
    visible: (targets: string[]) => boolean;
    // The open surface a menu step settles on (its root elements, in whatever window holds it): the Steam menu, a
    // context menu (the power menu), the Quick Access panel, a toast. Empty when not on screen: the whole documents count.
    surface?: (kind: SurfaceKind) => any[];
    // Quick Access > Core > Look, through Core's own section state (never its header element).
    look: () => { open: () => boolean; set: (open: boolean) => void } | undefined;
    searchInput: () => any;
    // 3.4.0 (UI Tour: every game page "tab" capture was byte-identical to the page's own): brings a page's tab row and
    // tab content (screen two) into view, a scroll only (nothing focused or clicked), and says whether it is in view.
    // 3.4.3: Home's and the Consoles page's tabs too (screen two, where the tab's content is).
    revealTabs?: (scope: "game" | "home") => void;
    tabsInView?: (scope: "game" | "home") => boolean;
    // 3.4.3 (3.4.2 TV: every Steam tab off Core's rail was saved as the Jarvis page): the Quick Access page on screen is
    // the tab asked for. False: another tab's page shows; undefined: not known.
    qamPageIs?: (id: number) => boolean | undefined;
    // 3.4.3 (3.4.2 TV: Downloads and Media saved blank): the page's own content (or its empty state) is drawn.
    pageReady?: (page: "media" | "downloads") => boolean;
    // 3.5.2: what Core's Media reader last decided (html[data-core-media-state]), for a step that arrived without content.
    mediaState?: () => string | undefined;
    // 3.5.2 (milestone 1): Core's Home is drawn (its screen one on screen).
    homeReady?: () => boolean;
    // 3.4.17 (G8): Quick Access > Core shows this pane ("usage").
    quickPaneShows?: (pane: string) => boolean;
    // 3.4.16 (T1, G4): Steam Settings shows Core's page for `category` (its card or link); no category: any page of
    // Core's group.
    coreSettingsShows?: (category?: string) => boolean;
    // 3.4.23 (AC6): walks Steam Settings' sidebar down `steps` rows (waiting up to `stepWaitMs` for the page to follow
    // each), then presses down `burst` times `burstIntervalMs` apart and waits `burstSettleMs`; answers the focused row and
    // the page heading at each step and after the burst. Undefined when the sidebar cannot be driven.
    settingsSidebarSync?: (plan: typeof SETTINGS_SYNC) => Promise<SettingsSyncSample[] | undefined>;
    // 3.4.0 (UI Tour 57-toast.png showed Home): whether the toast carrying `text` is on screen in its own window.
    toastShown?: (text: string) => boolean;
    // 3.4.2 (3.4.1 TV: still "page not reached"): why a toast was not seen. "hidden": Steam's toast card carries it but
    // is hidden (a notifications plugin replaces Steam's pop-ups with its own and hides Steam's card); "absent": no card
    // carries it in any window Core can read.
    toastState?: (text: string) => "shown" | "hidden" | "absent";
    // 3.4.9 (N5, 3.4.8 tour 68: Home and "not observable"): Core's own notifications (3.4.5) take Steam's toasts and draw
    // them in Core's toast window, outside every document the tour reads; the screenshot (the whole screen) shows it.
    toastDrawnByCore?: () => boolean;
    // 3.4.20: unread entries in Quick Access > Notifications (Steam's new-entry marks on screen); undefined not known.
    qamUnread?: () => number | undefined;
    // 3.4.18 (V23): the page's controller walk (CoreUiTourPanel.tsx focusWalker); undefined when nothing scrolls.
    // 3.4.19 (W2): `mode` "content" walks the page's content pane (Settings), never its sidebar.
    focusWalker?: (mode?: WalkMode) => FocusWalker | undefined | Promise<FocusWalker | undefined>;
    // 3.4.23 (AC8): the top bar's own search field (off the Search page).
    headerSearchInput?: () => any;
  };
  capture: (reason: string) => string;
  // 3.5.7 (HDR palette): a capture's colour probes and the HDR state (core3507HdrRuntime.ts tourColourProbe), carried in
  // its snapshot as `hdrProbe` for the agent's screenshot to sample (ui_tour.py). Absent: no colour is measured.
  colourProbe?: (key: string, snapshot: string) => object | undefined;
  // 3.4.23 (AB1): the Library's stylesheet A/B (coreStyleAb.ts, wired in CoreUiTourPanel.tsx): Core's sheet switched off
  // or filtered while the same tab is walked, then restored. Absent: the A/B step is skipped.
  styleAb?: { stats: () => SheetStats | undefined; groups: () => string[]; apply: (variant: StyleVariant) => boolean; restore: () => void;
    variants: StyleVariant[]; verdict: (results: AbResult[]) => { line: string; steams: boolean }; bisectNext: (groups: string[], left?: AbResult, right?: AbResult) => string[] | undefined };
  // 3.4.21 (Y0): a frame-timing probe started for each walk (CoreUiTourPanel.tsx startTourPerf); none when unavailable.
  perf?: { start: () => PerfProbe | undefined };
  // 3.4.24 (AD17): the in-game pass (only when the user starts it: it launches a game). When set, the run holds the in-game
  // steps alone (inGameSteps).
  inGame?: InGameTour;
  // 3.4.20 (X4): the keep-alive for Steam's idle timer, on every step (coreTourGuard.ts createKeepAlive: beats the
  // tour-running flag, nudges real input at most every 20 s), and the screensaver probe before every capture.
  keepAlive?: () => void;
  screensaver?: { active: () => Promise<boolean | undefined>; wake: () => Promise<unknown> };
  overlay: { progress: (done: number, title: string) => void; hide: () => Promise<void>; show: () => void };
  cancelled: () => boolean;
  words: { notification?: string; toast: string; steamGame: string; romGame: string; pages?: Partial<typeof PAGE_TITLES>; qamTabs?: Partial<Record<string, string>>; dashboard?: Partial<Record<string, string>> };
  log?: (line: string) => void;
};

// The parity verdict between the Steam game's captures and the ROM's (pure: tests/core3419parity.test.mjs; here, not in coreUiChecks.ts, so the tour stays free of imports). Every tab
// capture (one whose tab row is on screen) shows the top bar; the tab row starts at the same offset on both pages
// (medians within PARITY_SLACK_PX); Play is the same box on both, the locked 126 x 42. `missing` names what could not be
// measured (no failure on its own).
export const PARITY_SLACK_PX = 2;
// 3.4.23 (AC4): the tab row's place under the play bar, Steam's against the ROM page's.
export const TAB_ROW_PARITY_SLACK_PX = 8;
export const PARITY_PLAY = { widthPx: 126, heightPx: 42, slackPx: 1.5 } as const;
const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); const mid = Math.floor(sorted.length / 2); return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2; };
// 3.4.20 (X5): which page left a part unmeasured and why: no capture of that page carried its shell ("not read"), the
// part never in its document ("not found"), or found but never on screen where it is read ("off screen").
function unmeasured(steamCount: number, romCount: number, steam: GameGeometry[], rom: GameGeometry[], part: "rows" | "plays"): string {
  const why = (shots: GameGeometry[]) => shots.some(shot => (shot.seen?.[part] ?? 0) > 0) ? "off screen" : shots.some(shot => shot.seen) ? "not found" : "not read";
  const sides = [...(steamCount ? [] : [`Steam: ${why(steam)}`]), ...(romCount ? [] : [`ROM: ${why(rom)}`])];
  return sides.length ? ` (${sides.join(", ")})` : "";
}
export function gameParity(steam: GameGeometry[], rom: GameGeometry[]): { ok: boolean; failures: string[]; missing: string[] } {
  const failures: string[] = [], missing: string[] = [];
  for (const [side, shots] of [["Steam", steam], ["ROM", rom]] as const) {
    const hidden = shots.filter(shot => shot.tabRowTop !== undefined && !shot.topBar).map(shot => shot.key ?? "?");
    if (hidden.length) failures.push(`top bar missing on ${side} ${hidden.slice(0, 5).join(", ")}`);
  }
  const rows = (shots: GameGeometry[]) => shots.map(shot => shot.tabRowTop).filter((top): top is number => typeof top === "number");
  const steamRows = rows(steam), romRows = rows(rom);
  // 3.4.23 (AC4, AB4): the ROM page keeps its play bar at the top of screen two and scrolls its page below it, Steam's
  // scrolls the play bar away, so the row is compared where it sits under the play bar (rowBelowPlay), within
  // TAB_ROW_PARITY_SLACK_PX; only when that is not measured on both pages, by its place on screen as before.
  const below = (shots: GameGeometry[]) => shots.map(shot => shot.rowBelowPlay).filter((gap): gap is number => typeof gap === "number");
  const steamBelow = below(steam), romBelow = below(rom);
  if (steamBelow.length && romBelow.length) {
    const a = median(steamBelow), b = median(romBelow);
    // 3.5.5 (item 4): the raw gap to Steam's whole section box (Core's footer room included) beside it, for the next tour.
    const raw = steam.map(shot => (shot as any).rowBelowSection).filter((gap: unknown): gap is number => typeof gap === "number");
    const rawNote = raw.length && median(raw) !== a ? ` (Steam's section box ${median(raw)} px)` : "";
    if (Math.abs(a - b) > TAB_ROW_PARITY_SLACK_PX) failures.push(`tab row ${a} px under the play bar on Steam, ${b} px on the ROM page${rawNote}`);
  } else if (steamRows.length && romRows.length) {
    const a = median(steamRows), b = median(romRows);
    if (Math.abs(a - b) > PARITY_SLACK_PX) failures.push(`tab row at ${a} px on Steam, ${b} px on the ROM page`);
  } else missing.push(`tab row${unmeasured(steamRows.length, romRows.length, steam, rom, "rows")}`);
  const steamPlay = steam.find(shot => shot.play)?.play, romPlay = rom.find(shot => shot.play)?.play;
  if (steamPlay && romPlay) {
    const P = PARITY_PLAY;
    if (Math.abs(steamPlay.width - romPlay.width) > P.slackPx || Math.abs(steamPlay.height - romPlay.height) > P.slackPx || Math.abs(steamPlay.top - romPlay.top) > PARITY_SLACK_PX || Math.abs(steamPlay.left - romPlay.left) > PARITY_SLACK_PX)
      failures.push(`Play ${steamPlay.width}x${steamPlay.height} at ${steamPlay.left},${steamPlay.top} on Steam, ${romPlay.width}x${romPlay.height} at ${romPlay.left},${romPlay.top} on the ROM page`);
    for (const [side, box] of [["Steam", steamPlay], ["ROM", romPlay]] as const)
      if (Math.abs(box.width - P.widthPx) > P.slackPx || Math.abs(box.height - P.heightPx) > P.slackPx) failures.push(`${side} Play is ${box.width}x${box.height}, not ${P.widthPx}x${P.heightPx}`);
  } else missing.push(`Play${unmeasured(steamPlay ? 1 : 0, romPlay ? 1 : 0, steam, rom, "plays")}`);
  return { ok: failures.length === 0, failures, missing };
}

// 3.4.19 (W20, Gemini on Home: the tab row "jumped" between tabs): every capture of a Home page's tabs shows its tab row
// in one place: the same top (within PARITY_SLACK_PX) and each tab at the same left edge (within 1 px), per Home page
// (Home and Consoles have different tabs). Pure: tests/core3419home.test.mjs.
export function homeRowStability(shots: HomeRowGeometry[]): { ok: boolean; failures: string[]; measured: number } {
  const failures: string[] = [];
  for (const page of [...new Set(shots.map(shot => shot.page))]) {
    const same = shots.filter(shot => shot.page === page);
    const first = same[0];
    for (const shot of same.slice(1)) {
      const moved = Math.abs(shot.top - first.top) > PARITY_SLACK_PX;
      const shifted = shot.tabs.length === first.tabs.length ? shot.tabs.some((left, i) => Math.abs(left - first.tabs[i]) > 1) : true;
      if (moved || shifted) failures.push(`${page}: the tab row on ${shot.key ?? "?"} sits at ${shot.top} px, tabs at ${shot.tabs.join("/")}; on ${first.key ?? "?"} ${first.top} px, ${first.tabs.join("/")}`);
    }
  }
  return { ok: failures.length === 0, failures, measured: shots.length };
}
// A Home capture's tab row, and whether a capture key is one of Home's tab captures (not screen one, not a walk's later
// screenful, which scrolls the row away on purpose).
export function homeRowOf(snapshot: string, key: string): HomeRowGeometry | undefined {
  try {
    const row = JSON.parse(snapshot)?.checks?.homeRow;
    return row && typeof row === "object" ? { ...row, key } : undefined;
  } catch { return undefined; }
}
export const isHomeTabCapture = (key: string) => /^(home|consoles)-/.test(key) && key !== "home-consoles" && !/-\d+$/.test(key);

// 3.4.19 (W19): checks that fail a page instead of warning: a game page showing plumbing (an emulator, server or plugin
// name, a file type, a Windows path).
// 3.4.19 (W20): Home's hero title and the top bar on Home's screen two too.
export const FAILING_CHECKS = ["plumbing", "heroTitle", "homeTopBar"] as const;
export function checksFailure(snapshot: string): string | null {
  try {
    const verdict = JSON.parse(snapshot)?.checks?.verdict;
    if (!verdict || typeof verdict !== "object") return null;
    const failed = FAILING_CHECKS.filter(id => typeof verdict[id] === "string" && verdict[id] !== "ok");
    return failed.length ? `checks: ${failed.map(id => `${id}: ${verdict[id]}`).join("; ").slice(0, 240)}` : null;
  } catch { return null; }
}
// 3.4.19 (W19): a game capture's shell geometry (coreUiSnapshot.ts safeChecks `checks.game`), for the parity step.
export function gameGeometryOf(snapshot: string, key: string): GameGeometry | undefined {
  try {
    const game = JSON.parse(snapshot)?.checks?.game;
    return game && typeof game === "object" ? { ...game, key } : undefined;
  } catch { return undefined; }
}
// The parity step's outcome: a failure line, or null (with a warning naming what could not be measured).
export function parityOutcome(steam: GameGeometry[], rom: GameGeometry[]): { failure: string | null; warning: string | null } {
  const verdict = gameParity(steam, rom);
  if (!verdict.ok) return { failure: `parity: ${verdict.failures.join("; ")}`.slice(0, 240), warning: null };
  return { failure: null, warning: verdict.missing.length ? `parity: not measured: ${verdict.missing.join(", ")}` : null };
}

// 3.4.15 (QUEUE-3.4.15: the UI Tour's probes): the first failed check in a page's snapshot (coreUiSnapshot.ts safeChecks:
// `checks.verdict`, one line per check id), as the page's warning; null when every check passed or none ran.
// 3.4.27 (AS9, tour 3.4.26 25-game-steam-your-stuff-2 "12 px", 27-game-steam-game-info-2 "19 px"): tabsClear is about a
// game tab at rest (X8, X16: its first line half under the sticky tab row when the tab opens). A scroll walk's later
// capture (the snapshot carries `scroll`) shows the tab's content scrolled under that row, which every scrolled list does
// at its edge (the captures show the "DLC" and "Achievements" headings passing under it): not a layout fault, so not a
// warning there. The tab's first capture still carries it.
export const WALK_EXEMPT_CHECKS: readonly string[] = ["tabsClear"];
export function checksWarning(snapshot: string): string | null {
  try {
    const parsed = JSON.parse(snapshot);
    const verdict = parsed?.checks?.verdict;
    if (!verdict || typeof verdict !== "object") return null;
    const walk = !!parsed?.scroll;
    const failed = Object.entries(verdict).filter(([id, value]) => typeof value === "string" && value !== "ok" && !(walk && WALK_EXEMPT_CHECKS.includes(id)));
    return failed.length ? `checks: ${failed.map(([id, value]) => `${id}: ${value}`).join("; ").slice(0, 240)}` : null;
  } catch { return null; }
}

// The pages' own names (the results page shows them; CoreUiTour.tsx passes them in the user's language).
export const PAGE_TITLES = { home: "Home", consoles: "Consoles", library: "Library", media: "Media", downloads: "Downloads", settings: "Settings", search: "Search",
  searchFocused: "Search (focused)", settingsCore: "Settings: Core", store: "Store", storeApp: "Store: app page", steamMenu: "Steam menu", powerMenu: "Power menu", quickAccess: "Quick Access", look: "Look", toastPage: "Toast",
  dashboard: "Core Dashboard" };

export type SurfaceKind = "menu" | "context" | "qam" | "toast";
// `surface`: only that surface's elements, images and animations count for the settle. `retryMs`: when the page has not
// been reached after that long, `enter` runs once more (a tab switch Steam dropped).
// `soft`: a page that may not be observable at all (3.4.2: the toast, when another plugin replaces Steam's pop-ups): on a
// timeout it answers the warning to record instead of a failure (null: a failure as usual); the screen is captured.
type Step = { key: string | (() => string); title: string; enter: () => GuardVerdict | void; expect: Expect; settle?: SettleOptions; after?: () => void; surface?: SurfaceKind; retryMs?: number; soft?: (reason: string) => string | null;
  // 3.4.18 (V23): a page that scrolls is walked down with the controller after its first capture (scrollWalk).
  // 3.4.19 (W2): "content", the walk runs in the page's content pane, never a sidebar (Settings); (W13) "grid", a grid of
  // covers or cards: a walk that cannot reach the next row while rows lie below is a failure, not a warning.
  scroll?: boolean | WalkMode;
  // 3.4.20: a line recorded with the capture (what the page could not show: Downloads idle, no unread notification).
  note?: () => string | null };

// ---- 3.4.18 (V23, Vonn: "the tour must scroll"): a scrollable page walked down with the controller ----
// After a page's first capture the tour presses Down (Steam's own gamepad event, through the page's focus) one item at a
// time, and captures again each time the page has moved on by about a screenful (SCROLL_SCREEN_SHARE of the viewport), at
// most SCROLL_MAX_CAPTURES captures in all with the last one always taken. Every capture runs every probe (the page's
// checks are part of each snapshot). Each step is timed: a step slower than WALK_SLOW_MS (the item 33 lag check), one
// whose focus ends outside the viewport, and one whose scroll jumps by more than SCROLL_JUMP_SHARE of the viewport are
// counted. A focusable item the walk never reached (a trap or a dead end) is named. The walk's numbers go into each
// capture's snapshot (`scroll`) and from there into index.json; a problem is also the capture's warning.
export const SCROLL_MAX_CAPTURES = 6;
export const SCROLL_MAX_STEPS = 80;
export const SCROLL_SCREEN_SHARE = 0.8;
export const SCROLL_JUMP_SHARE = 0.95;
export const WALK_SLOW_MS = 250;
export type WalkStep = { moved: boolean; ms: number; inView: boolean; delta: number; top: number; atEnd: boolean; side?: "above" | "below"; label?: string };
// 3.4.20 (X5): a focused item is in view when it is on screen; one taller than the screen counts when it fills it (its
// top on screen), since no scroll can show all of it.
export function walkInView(r: { top: number; bottom: number }, viewport: number): boolean {
  if (!(viewport > 0)) return true;
  if (r.top >= -1 && r.bottom <= viewport + 1) return true;
  return r.bottom - r.top > viewport && r.top >= -1 && r.top < viewport;
}
// unreached(): the items the walk never focused that sit below what the last capture showed (3.4.19 W2: items already
// passed, or beside the focus in a grid, were reported as "unreachable" and buried the real ones). lower(): how many
// focusable items lie below the row the walk stopped on (3.4.19 W13: Favorites' second row, never reached).
export type FocusWalker = { viewport: number; top: () => number; step: () => Promise<WalkStep>; unreached: () => string[]; lower?: () => number;
  // 3.4.23 (AB1): one press Up (the A/B walks back to where it began, so every variant scrolls the same rows).
  stepUp?: () => Promise<WalkStep> };
export type WalkMode = "page" | "content" | "grid";
// 3.4.19 (W2): an item the walk never focused counts as unreachable only when it sits below the last capture: its top at
// or past the bottom of what was on screen (`bottom`, the scroller's visible bottom clipped to the window).
// 3.5.3: an item counted below the focus lies across the window's width (not in a pane laid out beside it). Pure.
export function lowerInWindow(r: { left: number; right: number }, width: number): boolean {
  return !(width > 0) || (r.right > 0 && r.left < width);
}
export function belowLastCapture(top: number, bottom: number): boolean {
  return Number.isFinite(top) && Number.isFinite(bottom) && top >= bottom - 1;
}
// 3.4.19 (W13, Vonn: on Home > Favorites the second row could not be selected; 3.4.18's 1.15x growth from the top edge
// made the focused cover reach into the next row, so Steam's spatial navigation found nothing below it): on a grid, a
// walk that ended with focusable items still below the row it stopped on is a failure. Null when the walk was fine.
export function gridWalkFailure(mode: WalkMode | boolean | undefined, ended: boolean, lower: number): string | null {
  if (mode !== "grid" || !ended || !(lower > 0)) return null;
  return `scroll: next row not reachable (${lower} items below the focus)`;
}
export type WalkSummary = { steps: number; avgMs: number; maxMs: number; slow: number; outOfView: number; jumps: number; unreached: number; unreachedLabels: string[]; captures: number; reachedEnd: boolean;
  // 3.4.21 (Y0): the frame timing and work measured while the walk scrolled (TourPerf), up to this capture.
  perf?: TourPerf;
  // 3.4.20 (X5): where the focus went when it left the screen (above: under the top bar or tab row; below: past the
  // bottom), and the first such items, so the next tour names the cause.
  outAbove?: number; outBelow?: number; outLabels?: string[];
  // 3.5.5 (item 6): the walk stopped at SCROLL_MAX_STEPS before the end of a long list.
  capped?: boolean };
export function shouldCaptureScreen(top: number, lastCaptured: number, viewport: number): boolean {
  return viewport > 0 && top - lastCaptured >= viewport * SCROLL_SCREEN_SHARE;
}
export function walkSummary(steps: WalkStep[], viewport: number, unreached: string[], captures: number): WalkSummary {
  const moved = steps.filter(step => step.moved);
  const times = moved.map(step => step.ms).filter(Number.isFinite);
  return { steps: moved.length, avgMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0, maxMs: times.length ? Math.round(Math.max(...times)) : 0,
    slow: times.filter(ms => ms > WALK_SLOW_MS).length, outOfView: moved.filter(step => !step.inView).length,
    jumps: moved.filter(step => viewport > 0 && Math.abs(step.delta) > viewport * SCROLL_JUMP_SHARE).length,
    unreached: unreached.length, unreachedLabels: unreached.slice(0, 8).map(label => String(label).slice(0, 40)), captures, reachedEnd: steps.some(step => step.atEnd) || (steps.length > 0 && !steps[steps.length - 1].moved),
    // 3.5.5 (item 6, library-all-games-6 "end not reached" after 80 steps over 1,652 games, ~276 rows): the walk's own
    // step cap stopped it, not the page; said so instead of warning.
    ...(moved.length >= SCROLL_MAX_STEPS && !(steps.some(step => step.atEnd) || (steps.length > 0 && !steps[steps.length - 1].moved)) ? { capped: true } : {}),
    ...(moved.some(step => !step.inView && (step.side || step.label)) ? { outAbove: moved.filter(step => !step.inView && step.side === "above").length, outBelow: moved.filter(step => !step.inView && step.side === "below").length,
      outLabels: moved.filter(step => !step.inView && step.label).slice(0, 3).map(step => String(step.label).slice(0, 40)) } : {}) };
}
// ---- 3.4.21 (Y0, Vonn: "the Library is still sluggish, just not as bad"): every build shows a number ----
// While a walk scrolls a page, the tour records the frames the page's window drew (requestAnimationFrame deltas), the
// long tasks the browser reported (PerformanceObserver "longtask", with their attribution), the DOM mutations of the
// page (records, nodes added, class and style changes) and Core's own counted work (corePerf.ts). The time spent
// capturing is left out (the probe is paused). Each capture of the walk carries the numbers so far (scroll.perf, and
// from there `perf` in index.json); the results show one line for the Library's walks (the backend's finish_run).
export const PERF_SLOW_FRAME_MS = 33;
export type TourPerf = { ms: number; frames: number; medianMs: number; p95Ms: number; over33: number; longestMs: number;
  longTasks: number; longTaskMs: number; longTaskBy?: string[];
  // 3.4.22 (Z1): how much of the long tasks' time Core's own handlers account for, the rest (Steam's), and Core's top
  // handlers inside long tasks ("cover-edge 120 ms").
  longTaskCoreMs?: number; longTaskOtherMs?: number; longTaskCoreBy?: string[];
  // 3.4.28 (AW7/AX1): Core's longest single task (timed span) in the stretch, and what it was.
  coreTaskMaxMs?: number; coreTaskMaxBy?: string;
  mutationsPerS: number; addedPerS: number; classPerS: number; stylePerS: number;
  coreMsPerS: number; core: Record<string, { perS: number; msPerS: number }> };
export type PerfProbe = { read: () => TourPerf | undefined; pause: () => void; resume: () => void; stop: () => TourPerf | undefined };
export type PerfInput = { elapsedMs: number; deltas: number[]; longTasks: Array<{ duration: number; by?: string }>;
  mutations: { records: number; added: number; classes: number; styles: number }; core: Record<string, { n: number; ms: number }>;
  longTaskSplit?: { coreMs: number; otherMs: number; by: Record<string, number> };
  coreTask?: { ms: number; by: string } };
const round1 = (value: number) => Math.round(value * 10) / 10;
function quantile(sorted: number[], share: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(share * sorted.length) - 1))];
}
// The numbers of one measured stretch. Pure.
export function perfSummary(input: PerfInput): TourPerf {
  const seconds = Math.max(0.001, (Number(input.elapsedMs) || 0) / 1000);
  const deltas = (input.deltas ?? []).filter(value => Number.isFinite(value) && value > 0);
  const sorted = [...deltas].sort((a, b) => a - b);
  const tasks = (input.longTasks ?? []).filter(task => Number.isFinite(task?.duration) && task.duration > 0);
  const by = new Map<string, number>();
  for (const task of tasks) if (task.by) by.set(task.by, (by.get(task.by) ?? 0) + task.duration);
  const core: Record<string, { perS: number; msPerS: number }> = {};
  let coreMs = 0;
  for (const [name, counter] of Object.entries(input.core ?? {})) {
    const n = Number(counter?.n) || 0, ms = Number(counter?.ms) || 0;
    if (n <= 0 && ms <= 0) continue;
    core[name] = { perS: round1(n / seconds), msPerS: round1(ms / seconds) };
    coreMs += ms;
  }
  const m = input.mutations ?? { records: 0, added: 0, classes: 0, styles: 0 };
  return { ms: Math.round(Number(input.elapsedMs) || 0), frames: deltas.length, medianMs: round1(quantile(sorted, 0.5)), p95Ms: round1(quantile(sorted, 0.95)),
    over33: deltas.filter(value => value > PERF_SLOW_FRAME_MS).length, longestMs: round1(sorted.length ? sorted[sorted.length - 1] : 0),
    longTasks: tasks.length, longTaskMs: Math.round(tasks.reduce((sum, task) => sum + task.duration, 0)),
    ...(by.size ? { longTaskBy: [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, ms]) => `${name.slice(0, 60)} ${Math.round(ms)} ms`) } : {}),
    ...(input.longTaskSplit && tasks.length ? { longTaskCoreMs: Math.round(Number(input.longTaskSplit.coreMs) || 0), longTaskOtherMs: Math.round(Number(input.longTaskSplit.otherMs) || 0),
      longTaskCoreBy: Object.entries(input.longTaskSplit.by ?? {}).filter(([, ms]) => ms >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, ms]) => `${name.slice(0, 40)} ${Math.round(ms)} ms`) } : {}),
    ...(input.coreTask && Number.isFinite(input.coreTask.ms) ? { coreTaskMaxMs: round1(input.coreTask.ms), coreTaskMaxBy: String(input.coreTask.by).slice(0, 40) } : {}),
    mutationsPerS: round1((Number(m.records) || 0) / seconds), addedPerS: round1((Number(m.added) || 0) / seconds), classPerS: round1((Number(m.classes) || 0) / seconds), stylePerS: round1((Number(m.styles) || 0) / seconds),
    coreMsPerS: round1(coreMs / seconds), core };
}
// One line for a page's row or a log: "120 frames: median 16.7 ms, p95 33.4 ms, 6 over 33 ms, longest 88 ms; 2 long
// tasks (140 ms); 40 mutations/s; Core 1.2 ms/s". Pure.
export function perfLine(perf: TourPerf | undefined): string {
  if (!perf || !perf.frames) return "";
  return `${perf.frames} frames: median ${perf.medianMs} ms, p95 ${perf.p95Ms} ms, ${perf.over33} over ${PERF_SLOW_FRAME_MS} ms, longest ${perf.longestMs} ms; ` +
    `${perf.longTasks} long tasks (${perf.longTaskMs} ms${perf.longTaskCoreMs !== undefined ? `, Core ${perf.longTaskCoreMs} ms` : ""}); ${perf.mutationsPerS} mutations/s; Core ${perf.coreMsPerS} ms/s`;
}

// The walk's problems as one warning line, or null when the walk was clean.
export function walkWarning(summary: WalkSummary): string | null {
  const parts: string[] = [];
  if (summary.slow) parts.push(`${summary.slow} slow steps (max ${summary.maxMs} ms)`);
  if (summary.outOfView) parts.push(`focus left the screen ${summary.outOfView}x${summary.outAbove || summary.outBelow ? ` (${[summary.outAbove ? `${summary.outAbove} above` : "", summary.outBelow ? `${summary.outBelow} below` : ""].filter(Boolean).join(", ")})` : ""}`);
  if (summary.jumps) parts.push(`${summary.jumps} scroll jumps`);
  if (summary.unreached) parts.push(`${summary.unreached} unreachable: ${summary.unreachedLabels.join(", ")}`);
  if (!summary.reachedEnd && !summary.capped) parts.push("end not reached");
  return parts.length ? `scroll: ${parts.join("; ")}`.slice(0, 200) : null;
}

// 3.4.20 (X4): before a capture, whether a screensaver is up; if so it is woken and waited for (SAVER_WAKE_WAIT_MS).
// Same verdict as coreTourGuard.ts saverCaptureVerdict (kept here so the tour stays free of imports).
export const SAVER_WAKE_WAIT_MS = 2500;
export function saverCaptureVerdict(before: boolean | undefined, after: boolean | undefined): { failure: string | null; note: string | null } {
  if (!before) return { failure: null, note: null };
  if (after) return { failure: "screensaver up at capture: the screen shows the screensaver, not the page (woken, still up after 2.5 s)", note: null };
  return { failure: null, note: "screensaver was up before the capture; woken first" };
}
export async function saverProbe(deps: Pick<TourDeps, "screensaver" | "now" | "wait">): Promise<{ failure: string | null; note: string | null }> {
  const probe = deps.screensaver!;
  let before: boolean | undefined;
  try { before = await probe.active(); } catch { before = undefined; }
  if (!before) return saverCaptureVerdict(before, undefined);
  try { await probe.wake(); } catch { /* Checked below. */ }
  let after: boolean | undefined = true;
  const started = deps.now();
  while (deps.now() - started < SAVER_WAKE_WAIT_MS) {
    await deps.wait(250);
    try { after = await probe.active(); } catch { after = undefined; }
    if (!after) break;
  }
  // Steam's interface needs a moment to draw again once the screensaver is gone.
  if (!after) await deps.wait(400);
  return saverCaptureVerdict(before, after);
}

// Runs one tour. Never throws: every step that cannot run is a Failed page with its reason, and the end (index,
// prune, restore) always runs.
export async function runTour(deps: TourDeps): Promise<TourSummary> {
  const started = await deps.backend.start().catch(() => undefined);
  if (!started?.ok || !started.run) return { ok: false, error: started?.error ?? "start_failed" };
  const run = started.run;
  const taken = new Set<string>(deps.resume?.keys ?? []);
  const resumeAfter = Math.max(0, Math.floor(Number(deps.resume?.after) || 0));
  // Steps are numbered in the order they come; a page's number is its step's, so a resumed run numbers on.
  let stepNo = 0;
  const startRoute = safe(() => deps.steam.route(), "");
  const startHome = safe(() => deps.steam.homePage?.(), undefined);
  const startPlugin = safe(() => deps.steam.deckyActive?.(), undefined);
  let index = resumeAfter;
  // The Steam game's tabs (ids and titles), the ROM page's fallback.
  let steamGameTabs: Array<{ title: string; id?: string }> = [];
  // 3.5.2 (milestone 1): the Library walks' frame readings (the baseline's long tasks), one per walk.
  const libraryWalks = new Map<string, { frames: number; longTasks: number; longTaskMs: number }>();
  const log = (line: string) => { try { deps.log?.(`[Core UI Tour] ${line}`); } catch { /* Quiet. */ } };
  const t = { ...PAGE_TITLES, ...(deps.words.pages ?? {}) };

  const reached = (expect: Expect): boolean => {
    try {
      if (expect.route && !expect.route.test(deps.steam.route())) return false;
      if (expect.routeChanged !== undefined && deps.steam.route() === expect.routeChanged) return false;
      if (expect.sideMenu !== undefined && deps.steam.sideMenu() !== expect.sideMenu) return false;
      if (expect.qamTab !== undefined && deps.steam.qamTab() !== expect.qamTab) return false;
      if (expect.deckyPlugin !== undefined && deps.steam.deckyActive?.() !== expect.deckyPlugin) return false;
      if (expect.homePage !== undefined && deps.steam.homePage?.() !== expect.homePage) return false;
      if (expect.selected && !expect.selected()) return false;
      if (expect.visible && !deps.dom.visible(expect.visible)) return false;
      return true;
    } catch { return false; }
  };

  // 3.4.19 (W19): the Steam game's and the ROM's captures' shell geometry, compared by the parity step.
  const gameShots: { steam: GameGeometry[]; rom: GameGeometry[] } = { steam: [], rom: [] };
  // 3.4.19 (W20): Home's tab captures' tab row, compared by the home-tab-row step.
  const homeShots: HomeRowGeometry[] = [];
  // 3.4.23 (AB2, AC2): the Library captures' strip, footer and grid top, compared by the library-chrome step.
  const libraryShots: LibraryChrome[] = [];
  const record = async (wanted: string | (() => string), title: string, failure: string | null, capture: boolean, warning: string | null = null, scroll?: WalkSummary, extra?: Record<string, unknown>): Promise<string> => {
    const key = typeof wanted === "function" ? safe(wanted, "page") : wanted;
    const finalKey = uniqueKey(validKey(key) ? key : tourKey(key), taken);
    index = stepNo;
    let snapshot = "";
    // 3.4.20 (X4): a capture the screensaver covers is no capture of the page: woken and waited for, else Failed.
    if (capture && deps.screensaver) {
      const verdict = await saverProbe(deps);
      if (verdict.failure) { failure = failure ?? verdict.failure; capture = false; }
      else if (verdict.note) warning = warning ? `${verdict.note}; ${warning}` : verdict.note;
    }
    await deps.overlay.hide().catch(() => undefined);
    try {
      if (capture) { try { snapshot = deps.capture(`tour: ${finalKey}`); } catch (error) { failure = failure ?? `snapshot: ${String((error as any)?.message ?? error).slice(0, 80)}`; } }
      if (scroll && snapshot) { try { const parsed = JSON.parse(snapshot); parsed.scroll = scroll; snapshot = JSON.stringify(parsed); } catch { /* The snapshot as captured. */ } }
      // 3.4.23 (AB1): a step's own block (the style A/B's numbers) beside the snapshot's.
      if (extra && snapshot) { try { const parsed = JSON.parse(snapshot); Object.assign(parsed, extra); snapshot = JSON.stringify(parsed); } catch { /* The snapshot as captured. */ } }
      // 3.5.7 (HDR palette): Play's (or the in-game swatch's) rectangle and the HDR state, for the screenshot to sample.
      if (deps.colourProbe && snapshot) { try { const probe = deps.colourProbe(finalKey, snapshot); if (probe) { const parsed = JSON.parse(snapshot); parsed.hdrProbe = probe; snapshot = JSON.stringify(parsed); } } catch { /* Not measured. */ } }
      // 3.4.15: a failed check (backdrop, bar over text, ring on a child control, tab markers, clipped cover, a wide
      // container focused) is the page's warning, so the results page names it.
      // 3.4.19 (W19): plumbing on a game page fails it; the game captures' shell geometry is kept for the parity step.
      if (!failure) failure = checksFailure(snapshot);
      if (!failure && !warning) warning = checksWarning(snapshot);
      const geometry = snapshot ? gameGeometryOf(snapshot, finalKey) : undefined;
      if (geometry) (finalKey.startsWith("game-rom") ? gameShots.rom : finalKey.startsWith("game-steam") ? gameShots.steam : [] as GameGeometry[]).push(geometry);
      const homeRow = snapshot && isHomeTabCapture(finalKey) ? homeRowOf(snapshot, finalKey) : undefined;
      if (homeRow) homeShots.push(homeRow);
      // 3.4.23 (AB2, AC2): the Library's strip, footer and grid top on every Library capture, compared at the end.
      const chrome = snapshot && /^library-/.test(finalKey) && finalKey !== LIBRARY_TOGGLE_KEY ? libraryChromeOf(snapshot, finalKey) : undefined;
      if (chrome) libraryShots.push(chrome);
      const answer = await deps.backend.page(run, index, finalKey, title, safe(() => deps.steam.route(), ""), snapshot, failure, failure ? null : warning).catch(() => undefined);
      if (!answer?.ok) log(`page ${finalKey} not saved: ${answer?.error ?? "no answer"}`);
    } finally { deps.overlay.show(); }
    deps.overlay.progress(index, title);
    return finalKey;
  };

  // Numbers the next step; false when a resumed run already has it. The step is recorded with the backend before it runs.
  const begin = async (key: string | (() => string), title: string): Promise<boolean> => {
    stepNo++;
    if (stepNo <= resumeAfter) return false;
    const named = typeof key === "function" ? `step-${stepNo}` : key;
    try { await deps.backend.step?.(run, stepNo, named, title); } catch { /* The tour goes on; only recovery is lost. */ }
    return true;
  };
  const runStep = async (step: Step) => {
    if (deps.cancelled()) return;
    if (!(await begin(step.key, step.title))) return;
    safe(() => deps.keepAlive?.(), undefined);
    deps.overlay.progress(index, step.title);
    let entered: GuardVerdict | void;
    try { entered = step.enter(); } catch (error) { entered = { ok: false, reason: `could not open: ${String((error as any)?.message ?? error).slice(0, 60)}` }; }
    if (entered && entered.ok === false) { await record(step.key, step.title, entered.reason, false); return; }
    const settled = await waitForSettle(stepSample(step), step.settle ?? SETTLE_DEFAULT, deps, deps.cancelled);
    if (settled.cancelled) { safe(() => step.after?.(), undefined); return; }
    // A page that never arrived is Failed without a capture; one that arrived but never settled is Failed with its
    // capture kept (the files say what was on screen). One exception: a page that arrived and held still, with images
    // still loading as the only thing missing, is captured with a note and keeps its status (3.3.18 TV).
    const arrived = reached(step.expect);
    const notes = [...(retried.has(step) ? ["tab switched a second time"] : [])];
    const noted = arrived && step.note ? safe(step.note, null) : null;
    if (noted) notes.push(noted);
    // 3.5.6 (item 5c): captured without waiting for images that were still loading (Steam's own network art).
    if (settled.ok && settled.imagesPending) notes.push(`${settled.imagesPending} image(s) still loading, not waited for`);
    const softly = !settled.ok && !arrived && step.soft ? safe(() => step.soft!(String(settled.reason ?? "timeout")), null) : null;
    if (!settled.ok && arrived && settled.imagesOnly) {
      notes.unshift(`arrived; ${String(settled.reason ?? "").replace(/^timeout: /, "")} after ${Math.round(settled.waitedMs / 100) / 10} s`);
      await record(step.key, step.title, null, true, notes.join("; "));
    } else if (softly) {
      notes.unshift(softly);
      await record(step.key, step.title, null, true, notes.join("; "));
    } else {
      const saved = await record(step.key, step.title, settled.ok ? null : settled.reason ?? "timeout", arrived, notes.length ? notes.join("; ") : null);
      if (settled.ok && arrived && step.scroll) await scrollWalk(saved, step.title, step.scroll === true ? "page" : step.scroll);
    }
    safe(() => step.after?.(), undefined);
  };
  // 3.4.18 (V23): walks the page down (see SCROLL_MAX_CAPTURES) and captures it screenful by screenful.
  const scrollWalk = async (key: string, title: string, mode: WalkMode = "page") => {
    let walker: FocusWalker | undefined;
    try { walker = await deps.dom.focusWalker?.(mode); } catch { walker = undefined; }
    if (!walker) return;
    // 3.4.19 (W2: the Settings walk went down Steam's sidebar, page by page, to Interface): a walk never changes the page.
    const route = safe(() => deps.steam.route(), "");
    const steps: WalkStep[] = [];
    // 3.4.21 (Y0): frame timing while the walk scrolls; paused while a capture is taken.
    const probe = safe(() => deps.perf?.start(), undefined);
    const measured = (summary: WalkSummary): WalkSummary => { const perf = safe(() => probe?.read(), undefined); return perf ? { ...summary, perf } : summary; };
    let last = safe(() => walker.top(), 0), captures = 1, n = 1;
    for (let i = 0; i < SCROLL_MAX_STEPS && !deps.cancelled(); i++) {
      let step: WalkStep;
      safe(() => deps.keepAlive?.(), undefined);
      try { step = await walker.step(); } catch { break; }
      steps.push(step);
      if (safe(() => deps.steam.route(), route) !== route) { log(`${key}: the walk left the page, stopped`); break; }
      if (!step.moved || step.atEnd) break;
      if (captures < SCROLL_MAX_CAPTURES - 1 && shouldCaptureScreen(step.top, last, walker.viewport)) {
        n++; captures++; last = step.top;
        const summary = measured(walkSummary(steps, walker.viewport, [], captures));
        safe(() => probe?.pause(), undefined);
        await record(`${key}-${n}`, `${title} (${n})`, null, true, null, summary);
        safe(() => probe?.resume(), undefined);
      }
    }
    const perf = safe(() => probe?.stop(), undefined);
    if (perf) log(`${key}: ${perfLine(perf)}`);
    // 3.5.2 (milestone 1): a Library walk's reading, for the baseline's long tasks.
    if (perf && /^library-/.test(key) && perf.frames > (libraryWalks.get(key)?.frames ?? -1)) libraryWalks.set(key, { frames: perf.frames, longTasks: perf.longTasks, longTaskMs: perf.longTaskMs });
    if (deps.cancelled()) return;
    // The last screenful is always captured, with the whole walk's numbers and what it never reached.
    // What the walk never reached is read only when it reached the page's end (a walk cut at SCROLL_MAX_STEPS names nothing).
    const ended = steps.some(step => step.atEnd) || (steps.length > 0 && !steps[steps.length - 1].moved);
    const unreached = ended ? safe(() => walker!.unreached(), [] as string[]) : [];
    const lower = ended ? safe(() => walker!.lower?.() ?? 0, 0) : 0;
    const failure = gridWalkFailure(mode, ended, lower);
    const moved = steps.some(step => step.moved);
    if (!moved && !unreached.length && !failure) return;
    n++; captures++;
    const summary = { ...walkSummary(steps, walker.viewport, unreached, captures), ...(perf ? { perf } : {}) };
    // 3.4.28 (AW7/AX1): a Library walk with a Core task over the budget says so (core3428Perf.ts coreTaskVerdict3428).
    const warned = failure ? null : [walkWarning(summary), coreTaskWarning3428(key, perf)].filter(Boolean).join("; ").slice(0, 300) || null;
    await record(`${key}-${n}`, `${title} (${n})`, failure, true, warned, summary);
  };
  // A step's sample: the step's own test, the DOM of its surface (or of every document), and the one retry of `enter`.
  const retried = new WeakSet<Step>();
  const stepSample = (step: Step) => {
    const started = deps.now();
    return (): SettleSample => {
      const now = reached(step.expect);
      if (!now && step.retryMs !== undefined && !retried.has(step) && deps.now() - started >= step.retryMs) {
        retried.add(step);
        log(`${typeof step.key === "string" ? step.key : "step"}: not reached after ${step.retryMs} ms, entering again`);
        try { step.enter(); } catch { /* The settle decides. */ }
      }
      const roots = step.surface ? safe(() => deps.dom.surface?.(step.surface!), undefined) ?? [] : [];
      return domSample(deps.dom.docs(), now, roots, step.surface === "toast" ? TOAST_ENTRANCE_MAX_MS : undefined);
    };
  };

  const missing = async (key: string, title: string, why: string) => { if (!deps.cancelled() && await begin(key, title)) await record(key, title, why, false); };
  // 3.4.3: a page not captured on purpose: recorded as Skipped with its reason, no snapshot, no screenshot.
  const skip = async (key: string, title: string, why: string) => {
    if (deps.cancelled() || !(await begin(key, title))) return;
    const finalKey = uniqueKey(validKey(key) ? key : tourKey(key), taken);
    index = stepNo;
    const answer = await deps.backend.page(run, index, finalKey, title, safe(() => deps.steam.route(), ""), "", null, null, why).catch(() => undefined);
    if (!answer?.ok) log(`page ${finalKey} not saved: ${answer?.error ?? "no answer"}`);
    log(`${finalKey}: skipped (${why})`);
    deps.overlay.progress(index, title);
  };
  // A way between pages (back to Home after the store, Quick Access opened before its rail is read): waited for like
  // a page, never recorded.
  const move = async (enter: () => void, expect: Expect, settle: SettleOptions = SETTLE_MENU, surface?: SurfaceKind) => {
    if (deps.cancelled()) return;
    try { enter(); } catch { return; }
    await waitForSettle(() => domSample(deps.dom.docs(), reached(expect), surface ? safe(() => deps.dom.surface?.(surface), undefined) ?? [] : []), settle, deps, deps.cancelled);
  };
  const navigate = (route: string) => (): GuardVerdict => { deps.steam.navigate(route); return { ok: true }; };
  // Polls `test` until it holds or `ms` passed (or the tour is cancelled).
  const until = async (test: () => boolean, ms: number) => {
    const started = deps.now();
    while (!deps.cancelled() && !safe(test, false) && deps.now() - started < ms) await deps.wait(150);
  };
  const tabSteps = async (scope: "home" | "library" | "game" | "qam", prefix: string, fallback: Array<{ key: string; title: string; id?: string }>, expectBase: Expect, settle?: SettleOptions) => {
    // 3.4.3 (3.4.2 TV: the ROM page's Activity, Your stuff, Community and Game info were no longer captured): a game
    // page's tab row may be drawn only once screen two is in view; it is revealed and waited for before the plan.
    if (scope === "game") {
      safe(() => deps.dom.revealTabs?.("game"), undefined);
      // 3.4.6 (queue 6): revealed again on every look until a row is read (a ROM page draws screen two once in view).
      await until(() => {
        const found = (safe(() => deps.dom.tabModel("game")?.tabs, undefined) ?? []).length > 0;
        if (!found) safe(() => deps.dom.revealTabs?.("game"), undefined);
        return found;
      }, GAME_TABS_WAIT_MS);
    }
    const plan = planTabs(prefix, safe(() => deps.dom.tabModel(scope)?.tabs, undefined) ?? [], fallback);
    for (const tab of plan) {
      if (deps.cancelled()) return;
      // A tab planned from the fallback list: looked for again in the model (by id, else by its key), for up to
      // TAB_RETRY_MS, before it is Failed.
      const lookUp = () => (safe(() => deps.dom.tabModel(scope)?.tabs, undefined) ?? [])
        .find((live, index) => (tab.id !== undefined && live.id === tab.id) || prefixed(prefix, tabTitle(live.title, live.id) || live.id, index) === tab.key);
      if (tab.missing) await until(() => !!lookUp(), TAB_RETRY_MS);
      const found = tab.missing ? lookUp() : undefined;
      const id = found ? found.id : tab.missing ? undefined : tab.id;
      if (id === undefined) { await missing(tab.key, tab.title, "tab not found on screen"); continue; }
      // The model is read again at the moment of the switch and at every check (Steam hands its tabbed page new props on
      // each render); a switch Steam dropped is made once more after TAB_RETRY_MS.
      // 3.4.0: a game page's tab is captured on screen two (its row and content in view), never on the hero.
      // 3.4.3 (3.4.2 TV: Home's tab captures showed screen one): Home's and the Consoles page's tabs too.
      const revealScope = scope === "game" || scope === "home" ? scope : undefined;
      const reveal = revealScope && deps.dom.revealTabs ? () => safe(() => deps.dom.revealTabs!(revealScope), undefined) : undefined;
      const inView = revealScope && deps.dom.tabsInView ? () => safe(() => deps.dom.tabsInView!(revealScope), false) : () => true;
      await runStep({ key: tab.key, title: tab.title, settle, retryMs: TAB_RETRY_MS, scroll: scope === "qam" ? false : scope === "game" ? true : "grid",
        enter: () => { const verdict = switchTab(deps.dom.tabModel(scope), id); if (verdict.ok) reveal?.(); return verdict; },
        expect: { ...expectBase, selected: () => String(safe(() => deps.dom.tabModel(scope)?.active(), undefined)) === id && (inView() || (reveal?.(), inView())) } });
    }
  };

  try {
    // 3.4.24 (AD17): the in-game pass is a run of its own (the user starts it; it launches a game and leaves it running).
    if (deps.inGame) { await inGameSteps(deps, { begin, record, log, until }); throw IN_GAME_DONE; }
    // Home: each tab of screen two, then Consoles.
    await runStep({ key: "home", title: t.home, enter: () => { deps.steam.closeMenus(); deps.steam.setHomePage?.("home"); deps.steam.navigate("/library/home"); }, expect: { route: /^\/library\/home/ } });
    // 3.3.18 TV: Home's tab model is recorded by Core Home when its tab row renders, which can come after the route: the
    // tour read none, planned the fallback list and failed Club ("tab not found on screen") without visiting Favorites or
    // Achievements. The model is waited for (bounded) before the tabs are planned.
    await until(() => (safe(() => deps.dom.tabModel("home")?.tabs, undefined) ?? []).length > 0, HOME_TABS_WAIT_MS);
    const pageFallback = (page: "home" | "consoles") => (safe(() => deps.steam.homeTabs?.(page), undefined) ?? [])
      .map(tab => ({ key: prefixed(page, tab.key || tab.title, 0), title: tab.title, ...(tab.id !== undefined ? { id: tab.id } : {}) }));
    const homeFallback = pageFallback("home");
    await tabSteps("home", "home", homeFallback.length ? homeFallback : FALLBACK_PAGES.home.filter(key => key.startsWith("home-") && key !== "home-consoles").map(key => ({ key, title: key })), { route: /^\/library\/home/, homePage: "home" });
    // 3.4.3: the Consoles page: its row (screen one), then Recents and Club on screen two.
    if (deps.steam.setHomePage) {
      await runStep({ key: "home-consoles", title: t.consoles, enter: () => { deps.steam.setHomePage!("consoles"); deps.steam.navigate("/library/home"); }, expect: { route: /^\/library\/home/, homePage: "consoles" } });
      // A resumed run may have skipped that step: the Consoles page is on screen before its tabs are planned.
      if (!deps.cancelled()) safe(() => deps.steam.setHomePage!("consoles"), undefined);
      await until(() => (safe(() => deps.dom.tabModel("home")?.tabs, undefined) ?? []).some(tab => (deps.steam.homeTabs?.("consoles") ?? []).some(own => own.id === tab.id)), HOME_TABS_WAIT_MS);
      const consolesFallback = pageFallback("consoles");
      await tabSteps("home", "consoles", consolesFallback.length ? consolesFallback : FALLBACK_PAGES.home.filter(key => key.startsWith("consoles-")).map(key => ({ key, title: key })), { route: /^\/library\/home/, homePage: "consoles" });
      safe(() => deps.steam.setHomePage!("home"), undefined);
    }

    // 3.4.19 (W20): Home's tab row in one place on every tab (recorded, never captured), once Home's tabs were captured.
    if (homeShots.length > 1 && !deps.cancelled() && await begin("home-tab-row", HOME_ROW_TITLE)) {
      const rowVerdict = homeRowStability(homeShots);
      await record("home-tab-row", HOME_ROW_TITLE, rowVerdict.ok ? null : `tab row: ${rowVerdict.failures.join("; ")}`.slice(0, 240), false);
    }

    // The Library: every tab of its tab row (collections and console tabs included).
    await runStep({ key: "library", title: t.library, enter: navigate("/library"), expect: { route: /^\/library(?!\/home|\/app)/ } });
    await tabSteps("library", "library", [], { route: /^\/library(?!\/home|\/app)/ });
    // 3.4.10 (queue 6, Vonn: "switching back and forth from Retro to Completed makes it happen every time"): the last two
    // tabs switched back and forth LIBRARY_TOGGLES times, then the row and the footer captured right after the last
    // switch (the snapshot's diagnostics.tabRows holds what the runtime did on each pass).
    await libraryToggleStep(deps, runStep, missing, t);
    // 3.4.26 (AN2): no capture held Steam's Library Filters dialog; this step opens it (the footer's Filter button) so its
    // classes and Core's look on it are recorded (the snapshot's "library-filters" surface, the filtersDialog check).
    if (deps.steam.openLibraryFilters && !deps.cancelled()) await runStep({ key: LIBRARY_FILTERS_KEY_3426, title: LIBRARY_FILTERS_TITLE_3426, settle: SETTLE_MENU,
      enter: () => { deps.steam.openLibraryFilters!(); }, expect: { route: /^\/library(?!\/home|\/app)/, selected: () => deps.steam.libraryFiltersOpen?.() === true },
      after: () => deps.steam.closeLibraryFilters?.() });
    // 3.4.23 (AB2, AC2): the strip, the footer and the grid's top edge in one place on every Library capture.
    if (libraryShots.length > 1 && !deps.cancelled() && await begin(LIBRARY_CHROME_KEY, LIBRARY_CHROME_TITLE)) {
      const verdict = libraryChromeStability(libraryShots);
      await record(LIBRARY_CHROME_KEY, LIBRARY_CHROME_TITLE, verdict.ok ? null : `library chrome: ${verdict.failures.join("; ")}`.slice(0, 240), false);
    }
    // 3.4.23 (AB1): the same Library tab walked with Core's sheet, without it and with rule groups taken out.
    if (deps.styleAb && deps.dom.focusWalker && deps.perf) await styleAbStep(deps, { begin, record, log, t });

    // A Steam game's page and a ROM's (non-Steam) page, each tab.
    const steamGame = safe(() => deps.steam.steamGame?.(), undefined);
    if (steamGame) {
      const route = new RegExp(`^/library/app/${steamGame}(?:/|$)`);
      await runStep({ key: "game-steam", title: deps.words.steamGame, settle: SETTLE_SLOW, enter: navigate(`/library/app/${steamGame}`), expect: { route } });
      await tabSteps("game", "game-steam", [], { route }, SETTLE_SLOW);
      steamGameTabs = (safe(() => deps.dom.tabModel("game")?.tabs, undefined) ?? []).map(tab => ({ title: tabTitle(tab.title, tab.id), id: tab.id }));
      // 3.4.23 (AC14, Vonn's photos 8999/9000): the game's Controller settings and Community Layouts pages, which the tour
      // never visited (no game needs to run); their captures run controllerBlue (no Steam blue there).
      await runStep({ key: "game-steam-controller", title: `${deps.words.steamGame}: ${CONTROLLER_SETTINGS_TITLE}`, settle: SETTLE_SLOW, enter: navigate(controllerSettingsRoute(steamGame)), expect: { route: /controllerconfigurator\/main/ }, scroll: "content" });
      await runStep({ key: "game-steam-layouts", title: `${deps.words.steamGame}: ${COMMUNITY_LAYOUTS_TITLE}`, settle: SETTLE_SLOW, enter: navigate(communityLayoutsRoute(steamGame)), expect: { route: /chooseconfiguration\/community/ } });
    }
    const romGame = safe(() => deps.steam.romGame?.(), undefined);
    // 3.4.5 (the 3.4.4 tour opened Nuvio, an app): the ROM steps need a ROM from The Collector; without one they are
    // Skipped with the reason, never captured on some other non-Steam shortcut.
    if (!romGame && deps.steam.romGame) await skip("game-rom", deps.words.romGame, NO_COLLECTOR_ROM);
    if (romGame) {
      const route = new RegExp(`^/library/app/${romGame}(?:/|$)`);
      await runStep({ key: "game-rom", title: deps.words.romGame, settle: SETTLE_SLOW, enter: navigate(`/library/app/${romGame}`), expect: { route } });
      // The ROM page's tabs are the game view's own (Activity, Your stuff, Community, Game info): when its row is not
      // read, they are looked for by the Steam game's ids, else by their names, and a tab never found is Failed.
      const romFallback = (steamGameTabs.length ? steamGameTabs : GAME_TAB_FALLBACK.map(title => ({ title, id: undefined as string | undefined })))
        .map((tab, i) => ({ key: prefixed("game-rom", tab.title || tab.id, i), title: tab.title || String(tab.id), ...(tab.id !== undefined ? { id: tab.id } : {}) }));
      await tabSteps("game", "game-rom", romFallback, { route }, SETTLE_SLOW);
    }
    // 3.4.19 (W19): the two game pages side by side: the top bar on every tab, the tab row at one offset, one Play box.
    // Recorded as its own page (no capture) once both pages were captured.
    if (steamGame && romGame && !deps.cancelled() && await begin("game-parity", GAME_PARITY_TITLE)) {
      const outcome = parityOutcome(gameShots.steam, gameShots.rom);
      await record("game-parity", GAME_PARITY_TITLE, outcome.failure, false, outcome.warning);
    }

    // 3.4.3 (3.4.2 TV: both saved blank): captured once their content, or their empty state, is drawn.
    const ready = (page: "media" | "downloads") => () => !deps.dom.pageReady || safe(() => deps.dom.pageReady!(page), false);
    // 3.5.2 (index.json 3.5.0/3.5.1: "timeout: page not reached"): the route arrived, the content never did; such a page is
    // captured with a line naming what Core's reader decided, not reported as not reached.
    await runStep({ key: "media", title: t.media, settle: SETTLE_CONTENT, enter: navigate("/media"), expect: { route: /^\/media/, selected: ready("media") },
      soft: () => /^\/media/.test(safe(() => deps.steam.route(), "")) ? mediaArrivedNote(safe(() => deps.dom.mediaState?.(), undefined)) : null });
    // 3.4.10 (queue 18, Vonn: "No screenshots yet" drew over the Steam menu): the Steam menu opened on Media itself.
    if (deps.steam.openSteamMenu) await runStep({ key: "media-steam-menu", title: `${t.media}: ${t.steamMenu}`, settle: SETTLE_MENU, surface: "menu",
      enter: () => { deps.steam.openSteamMenu!(); }, expect: { route: /^\/media/, sideMenu: 1 }, after: () => deps.steam.closeMenus() });
    // 3.4.20 (X17): Downloads where the Steam menu opens it (/library/downloads); with an active download when one runs; otherwise the capture records that it was idle.
    await runStep({ key: "downloads", title: t.downloads, settle: SETTLE_CONTENT, enter: navigate(DOWNLOADS_ROUTE), expect: { route: /^(\/library)?\/downloads/, selected: ready("downloads") }, scroll: true,
      note: () => downloadsNote(safe(() => deps.steam.downloadState?.(), undefined)) });
    await runStep({ key: "settings", title: t.settings, enter: navigate("/settings"), expect: { route: /settings/ }, scroll: "content" });
    await coreSettingsSteps(deps, runStep, missing, t);
    // 3.4.23 (AC6): Steam's own Settings pages Vonn listed, then the sidebar walked step by step and fast.
    for (const page of STEAM_SETTINGS_TOUR) {
      if (deps.cancelled()) break;
      await runStep({ key: steamSettingsKey(page), title: `${t.settings}: ${readableName(page)}`, settle: SETTLE_SLOW, retryMs: 3000,
        enter: () => { safe(() => deps.steam.closeMenus(), undefined); deps.steam.navigate(`/settings/${page}`); }, expect: { route: new RegExp(`^/settings/${page}(?:/|$)`) } });
    }
    if (!deps.cancelled() && await begin(SETTINGS_SYNC_KEY, SETTINGS_SYNC_TITLE)) {
      let samples: SettingsSyncSample[] | undefined;
      try { deps.steam.navigate("/settings"); await deps.wait(1200); samples = deps.dom.settingsSidebarSync ? await deps.dom.settingsSidebarSync(SETTINGS_SYNC) : undefined; } catch { samples = undefined; }
      const outcome = samples ? settingsSyncOutcome(samples) : { failure: null, warning: "settings sync: unavailable" };
      await record(SETTINGS_SYNC_KEY, SETTINGS_SYNC_TITLE, outcome.failure, false, outcome.warning);
    }

    // Search, idle and with its field focused (focus only: nothing is typed or submitted).
    // 3.4.23 (AC8: "Search lag, the same costs as the Library"): the results walked like a Library tab, with its perf.
    await runStep({ key: "search", title: t.search, enter: navigate("/search"), expect: { route: /^\/search/ }, scroll: "grid" });
    let searchField: any;
    await runStep({ key: "search-focused", title: t.searchFocused, settle: SETTLE_MENU,
      enter: () => {
        searchField = deps.dom.searchInput();
        if (!searchField) return { ok: false, reason: "no search field on screen" };
        return safeFocus(searchField);
      },
      expect: { route: /^\/search/, selected: () => !!searchField && searchField.ownerDocument?.activeElement === searchField },
      after: () => { try { searchField?.blur?.(); } catch { /* Gone. */ } } });
    // 3.4.23 (AC8, Vonn's photo 9002: the magnifier clipped by the crimson bar in the top bar's field): the top bar's own
    // field focused on Home (the searchIcon check measures the magnifier against the bar).
    if (deps.dom.headerSearchInput) {
      let headerField: any;
      await runStep({ key: HEADER_SEARCH_KEY, title: `${t.home}: ${t.searchFocused}`, settle: SETTLE_MENU,
        enter: () => { deps.steam.closeMenus(); deps.steam.navigate("/library/home"); return { ok: true }; },
        expect: { route: /^\/library\/home/, selected: () => { headerField = headerField ?? safe(() => deps.dom.headerSearchInput!(), undefined); if (headerField && headerField.ownerDocument?.activeElement !== headerField) safeFocus(headerField); return !!headerField && headerField.ownerDocument?.activeElement === headerField; } },
        after: () => { try { headerField?.blur?.(); } catch { /* Gone. */ } } });
    }
    // 3.4.23 (agent m4/3423-perf, Gemini: runaway icons on plugin pages): the plugins' full-screen pages, so every check
    // (runawayIcon, truncatedTitle, stars, toggles) runs there too.
    await pluginPageSteps(deps, runStep, t);

    // The store: its front page and one app page (the Steam game's), allowlisted.
    if (deps.steam.steamWeb) {
      // The store is a web view of its own: Big Picture's route leaves the page it was on, and stays on the web route
      // from one store page to the next, so both steps compare with the route before the store.
      const before = safe(() => deps.steam.route(), "");
      const storeStep = (key: string, title: string, url: string) => {
        return runStep({ key, title, settle: SETTLE_STORE, enter: () => { if (!storeUrlAllowed(url)) return { ok: false, reason: "store page not on the allowlist" }; deps.steam.steamWeb!(url); return { ok: true }; },
          expect: { routeChanged: before } });
      };
      await storeStep("store-front", t.store, STORE_FRONT_URL);
      if (steamGame) await storeStep("store-app", t.storeApp, storeAppUrl(steamGame));
      await move(() => deps.steam.navigate("/library/home"), { route: /^\/library\/home/ }, SETTLE_DEFAULT);
    } else await missing("store-front", t.store, "store navigation unavailable");

    // The Steam menu and the power menu.
    if (deps.steam.openSteamMenu) await runStep({ key: "steam-menu", title: t.steamMenu, settle: SETTLE_MENU, surface: "menu", enter: () => { deps.steam.openSteamMenu!(); }, expect: { sideMenu: 1 }, after: () => deps.steam.closeMenus() });
    else await missing("steam-menu", t.steamMenu, "unavailable");
    // 3.4.22 (Z19, Vonn's video: moving up and down the Steam menu showed no focus at all): the menu again, with an entry
    // focused after one Down; its capture's checks include steamMenuFocus (the plate and the crimson left bar, and the
    // focused element's classes in MainMenu_uid*).
    if (deps.steam.openSteamMenu && deps.steam.menuDown) await runStep({ key: STEAM_MENU_DOWN_KEY, title: `${t.steamMenu}: ${STEAM_MENU_DOWN_TITLE}`, settle: SETTLE_MENU, surface: "menu",
      enter: () => { deps.steam.closeMenus(); deps.steam.openSteamMenu!(); deps.steam.menuDown!(); },
      expect: { sideMenu: 1, selected: () => safe(() => deps.steam.menuDownDone?.() === true, false) }, after: () => deps.steam.closeMenus() });
    // 3.4.23 (AC14, AB6): the Steam menu with its last row focused (the menu must scroll it into view).
    if (deps.steam.openSteamMenu && deps.steam.menuLast) await runStep({ key: STEAM_MENU_LAST_KEY, title: `${t.steamMenu}: ${STEAM_MENU_LAST_TITLE}`, settle: SETTLE_MENU, surface: "menu",
      enter: () => { deps.steam.closeMenus(); deps.steam.openSteamMenu!(); deps.steam.menuLast!(); },
      expect: { sideMenu: 1, selected: () => safe(() => deps.steam.menuLastDone?.() === true, false) }, after: () => deps.steam.closeMenus() });
    // 3.5.2 (BF1, Vonn's TV pass on 3.4.28: Down no longer scrolled the Steam menu): Down through every row; a focused row
    // off the menu's part on screen, a jump back up or a stuck press fails the page.
    if (deps.steam.openSteamMenu && deps.steam.menuWalk && !deps.cancelled() && await begin(STEAM_MENU_WALK_KEY, `${t.steamMenu}: ${STEAM_MENU_WALK_TITLE}`)) {
      safe(() => deps.steam.closeMenus(), undefined);
      safe(() => deps.steam.openSteamMenu!(), undefined);
      await until(() => deps.steam.sideMenu() === 1, 3000);
      await deps.wait(STEAM_MENU_WALK_SETTLE_MS);
      let walk: MenuWalk | undefined;
      try { walk = await deps.steam.menuWalk(); } catch { walk = undefined; }
      const verdict = menuWalkVerdict(walk, "Steam menu");
      log(verdict.failure ?? verdict.line);
      await record(STEAM_MENU_WALK_KEY, `${t.steamMenu}: ${STEAM_MENU_WALK_TITLE}`, verdict.failure, true, verdict.line);
      safe(() => deps.steam.closeMenus(), undefined);
    }
    // 3.4.23 (AC13): Warp's launch hooks, checked without starting a game (a hook Steam did not take means Warp never
    // sees a launch); recorded as a page of its own, no capture.
    if (deps.steam.launchProbe && !deps.cancelled() && await begin(LAUNCH_PROBE_KEY, LAUNCH_PROBE_TITLE)) {
      const outcome = launchProbeOutcome(safe(() => deps.steam.launchProbe!(), undefined));
      await record(LAUNCH_PROBE_KEY, LAUNCH_PROBE_TITLE, outcome.failure, false, outcome.warning);
    }
    if (deps.steam.openPowerMenu) await runStep({ key: "power-menu", title: t.powerMenu, settle: SETTLE_MENU, surface: "context", enter: () => { deps.steam.closeMenus(); deps.steam.openPowerMenu!(); }, expect: { visible: ["context"] },
      after: () => { deps.steam.escape(); deps.steam.closeMenus(); } });
    else await missing("power-menu", t.powerMenu, "unavailable");
    // Whatever the power menu left behind is gone before Quick Access.
    if (!deps.cancelled()) { deps.steam.closeMenus(); await deps.wait(400); }

    // Quick Access: every tab on Core's rail (others are Skipped), and each Decky plugin's panel.
    await qamSteps(deps, runStep, missing, skip, move, t);

    // 3.4.17 (G8): the retired Core Dashboard's route lands in Steam Settings > Core.
    await dashboardRedirectStep(deps, runStep, t);

    // 3.5.2 (milestone 1): the numbers the next builds are compared with (boot to Home, Home and Quick Access response).
    // Only where the boot times can be read (Core's panel; a test's fake Steam leaves it out).
    if (deps.steam.bootTimes) await baselineStep(deps, { begin, record, log, until }, libraryLongTasks(libraryWalks));

    // A toast: Core's own test toast (harmless; nothing in it can be pressed).
    if (deps.steam.toast) {
      // 3.4.0 (57-toast.png showed Home): reached only once this toast (by its own text) is on screen in the toast's
      // window: a toast element existing somewhere is not enough.
      const shown = deps.dom.toastShown;
      // 3.4.2: a toast that cannot be observed (Steam's card hidden by a notifications plugin, or no card in any window
      // Core reads) is a warning on a captured page, not a failure: the tour cannot tell a missing toast from one drawn
      // where it cannot look.
      // 3.4.9 (N5): when Core draws toasts (its own window, which the screenshot sees but no document holds), the page is
      // captured CORE_TOAST_CAPTURE_MS after the toast is sent, inside its shortest time on screen. 3.4.8 waited the whole
      // 6 s settle for a Steam card that never came, and Core's toast (5 s by default) was gone by then.
      if (safe(() => deps.dom.toastDrawnByCore?.() === true, false)) {
        let sentAt = 0;
        await runStep({ key: "toast", title: t.toastPage, settle: SETTLE_CORE_TOAST, enter: () => { deps.steam.closeMenus(); sentAt = deps.now(); deps.steam.toast!(deps.words.toast); },
          expect: { selected: () => sentAt > 0 && deps.now() - sentAt >= CORE_TOAST_CAPTURE_MS } });
      } else await runStep({ key: "toast", title: t.toastPage, settle: SETTLE_TOAST, surface: "toast", enter: () => { deps.steam.closeMenus(); deps.steam.toast!(deps.words.toast); },
        expect: { visible: ["toast"], ...(shown ? { selected: () => safe(() => shown(deps.words.toast), false) } : {}) },
        soft: () => toastNotObservable(safe(() => deps.dom.toastState?.(deps.words.toast), undefined)) });
    }
  } catch (error) {
    if (error !== IN_GAME_DONE) log(`stopped: ${String((error as any)?.message ?? error).slice(0, 120)}`);
  } finally {
    // Back where the user was. 3.5.8 (Tour safety): only with no game running; a navigation over a running game lands in
    // its overlay and hands Big Picture in front of the game (15 Dec 20:17:06).
    const end = tourEndPlan3508({ running: safe(() => deps.inGame?.runningApp() ?? deps.steam.runningGame?.() ?? 0, 0), inGame: !!deps.inGame });
    log(end.line);
    if (end.restore) {
      safe(() => deps.steam.closeDeckyPlugin?.(), undefined);
      if (startPlugin) safe(() => deps.steam.openDeckyPlugin?.(startPlugin), undefined);
      safe(() => deps.steam.closeMenus(), undefined);
      if (startHome && deps.steam.setHomePage) safe(() => deps.steam.setHomePage!(startHome), undefined);
      safe(() => deps.steam.navigate(restoreRoute(startRoute)), undefined);
    } else safe(() => deps.inGame?.closeMenu(), undefined);
  }
  const summary = await deps.backend.finish(run, deps.cancelled()).catch(() => undefined);
  return summary?.ok ? summary : { ok: false, run, folder: started.folder, cancelled: deps.cancelled(), error: summary?.error ?? "finish_failed" };
}

// 3.4.10 (queue 6): the Library's last two tabs, switched back and forth through Steam's own tab model (never a click).
// Odd, so the loop ends on the next-to-last tab and the captured switch is a real one, onto the last.
export const LIBRARY_TOGGLES = 5;
export const LIBRARY_TOGGLE_GAP_MS = 450;
export const LIBRARY_TOGGLE_KEY = "library-tabs-toggle";
// 3.4.26 (AN2): the Library Filters step.
export const LIBRARY_FILTERS_KEY_3426 = "library-filters";
export const LIBRARY_FILTERS_TITLE_3426 = "Library: Filters";
async function libraryToggleStep(deps: TourDeps, runStep: (step: Step) => Promise<void>, missing: (key: string, title: string, why: string) => Promise<void>, t: typeof PAGE_TITLES) {
  if (deps.cancelled()) return;
  const tabs = safe(() => deps.dom.tabModel("library")?.tabs, undefined) ?? [];
  const title = `${t.library}: ${tabs.length >= 2 ? `${tabTitle(tabs[tabs.length - 2].title, tabs[tabs.length - 2].id)} / ${tabTitle(tabs[tabs.length - 1].title, tabs[tabs.length - 1].id)}` : "last two tabs"}`;
  if (tabs.length < 2) { await missing(LIBRARY_TOGGLE_KEY, title, "fewer than two Library tabs"); return; }
  const before = tabs[tabs.length - 2].id, last = tabs[tabs.length - 1].id;
  for (let i = 0; i < LIBRARY_TOGGLES && !deps.cancelled(); i++) {
    safe(() => switchTab(deps.dom.tabModel("library"), i % 2 === 0 ? before : last), undefined);
    await deps.wait(LIBRARY_TOGGLE_GAP_MS);
  }
  await runStep({ key: LIBRARY_TOGGLE_KEY, title, settle: SETTLE_MENU, enter: () => switchTab(deps.dom.tabModel("library"), last),
    expect: { route: /^\/library(?!\/home|\/app)/, selected: () => String(safe(() => deps.dom.tabModel("library")?.active(), undefined)) === last } });
}

// 3.4.2: the warning a toast that was not seen leaves on its page.
export function toastNotObservable(state: "shown" | "hidden" | "absent" | undefined): string {
  if (state === "hidden") return "toast not observable: Steam's pop-up is hidden (another notifications plugin shows it)";
  if (state === "absent") return "toast not observable: no pop-up window Core can read shows it";
  return "toast not observable";
}

// Where to go back to: the starting route when it is one of Big Picture's own pages, else Home.
export function restoreRoute(route: string): string {
  const text = String(route ?? "");
  return /^\/(?!steamweb|externalweb)[a-z0-9]/i.test(text) && !/[?#]/.test(text) ? text : "/library/home";
}

// 3.4.17 (G8): the Core Dashboard is retired; its old route redirects to Steam Settings > Core for one release. The step
// goes there by the route and is reached once a page of Core's group shows.
async function dashboardRedirectStep(deps: TourDeps, runStep: (step: Step) => Promise<void>, t: typeof PAGE_TITLES) {
  if (deps.cancelled()) return;
  await runStep({ key: DASHBOARD_REDIRECT_KEY, title: `${t.dashboard}: ${t.settingsCore}`, settle: SETTLE_SLOW, retryMs: 3000,
    enter: () => { safe(() => deps.steam.closeMenus(), undefined); deps.steam.navigate(DASHBOARD_OLD_ROUTE); },
    expect: { route: /settings/, selected: () => !deps.dom.coreSettingsShows || safe(() => deps.dom.coreSettingsShows!(), false) } });
}

// 3.4.16 (T1): Steam Settings > Core, each page through Core's own opener (never a click on the sidebar). A page is
// reached when Steam Settings is the route and Core's card (or link) for that category is drawn.
async function coreSettingsSteps(deps: TourDeps, runStep: (step: Step) => Promise<void>, missing: (key: string, title: string, why: string) => Promise<void>, t: typeof PAGE_TITLES) {
  if (!deps.steam.openCoreSettings) { await missing(coreSettingsKey("voice"), t.settingsCore, "unavailable"); return; }
  for (const category of CORE_SETTINGS_TOUR) {
    if (deps.cancelled()) break;
    const label = deps.words.dashboard?.[category] ?? readableName(category);
    await runStep({ key: coreSettingsKey(category), title: `${t.settingsCore}: ${label}`, settle: SETTLE_SLOW, retryMs: 3000, scroll: "content",
      enter: () => { safe(() => deps.steam.closeMenus(), undefined); deps.steam.openCoreSettings!(category); },
      expect: { route: /settings/, selected: () => !deps.dom.coreSettingsShows || safe(() => deps.dom.coreSettingsShows!(category), false) } });
  }
}

async function qamSteps(deps: TourDeps, runStep: (step: Step) => Promise<void>, missing: (key: string, title: string, why: string) => Promise<void>,
  skip: (key: string, title: string, why: string) => Promise<void>,
  move: (enter: () => void, expect: Expect, settle?: SettleOptions, surface?: SurfaceKind) => Promise<void>, t: typeof PAGE_TITLES) {
  if (!deps.steam.openQam) { await missing("qam", t.quickAccess, "unavailable"); return; }
  // Core's and Jarvis's tab ids as they are now (the Shortcuts bridge gives them its own), named like Core's own.
  const own = safe(() => deps.steam.ownQamTabs?.(), undefined) ?? {};
  const coreId = Number.isSafeInteger(own.core) ? own.core! : CORE_QAM_TAB;
  const jarvisId = Number.isSafeInteger(own.jarvis) ? own.jarvis! : JARVIS_QAM_TAB;
  const homeId = Number.isSafeInteger(own.home) ? own.home! : HOME_QAM_TAB;
  const names: Record<number, string> = { ...QAM_TAB_NAMES, [coreId]: "core", [jarvisId]: "jarvis", [homeId]: "home" };
  // 3.4.3 (3.4.2 TV: Friends, Settings, Performance, Help and Music were each saved as the Jarvis page): a tab that is
  // not on Core's trimmed rail is Skipped ("not on the rail"); one that is must land on its own page (qamPageIs), else it
  // never counts as reached and nothing wrong is saved.
  const onRail = (id: number) => id === coreId || id === jarvisId || id === homeId || id === DECKY_QAM_TAB || safe(() => deps.steam.qamTabShown?.(id), undefined) !== false;
  const isPage = (id: number) => safe(() => deps.dom.qamPageIs?.(id), undefined) !== false;
  let deckyDone = false;
  const decky = async () => {
    if (deckyDone) return;
    deckyDone = true;
    const plugins = (safe(() => deps.steam.deckyPlugins?.(), undefined) ?? []).slice(0, 40);
    if (!deps.steam.openDeckyPlugin) return;
    const taken = new Set<string>();
    // 3.4.21 (Y18, tour 3.4.20 61-67 all showed the Jarvis tab): Decky's tab is retired from the rail, so opening it
    // left Quick Access where it was, and the step read as reached because Decky's own state named the plugin. Its tab is
    // asked back for these captures (and retired again after them, whatever happens), the plugin is chosen before the
    // tab opens, and the step is reached only once Quick Access shows neither Core's nor Jarvis's page.
    safe(() => deps.steam.revealDeckyTab?.(true), undefined);
    // 3.4.22 (Z9): Quick Access renders its tabs again on the reveal (qam.ts); give the rail that render before the first
    // plugin opens, and open a step once more if Steam dropped the switch to Decky's tab.
    if (!deps.cancelled()) await deps.wait(DECKY_REVEAL_WAIT_MS);
    try {
      for (const name of plugins) {
        if (deps.cancelled()) return;
        const key = uniqueKey(prefixed("qam-decky", name, 0), taken);
        await runStep({ key, title: `Plugin: ${name}`, settle: SETTLE_MENU, surface: "qam", retryMs: DECKY_RETRY_MS,
          enter: () => { deps.steam.openDeckyPlugin!(name); deps.steam.openQam?.(DECKY_QAM_TAB); },
          expect: { sideMenu: 2, qamTab: DECKY_QAM_TAB, deckyPlugin: name, selected: () => isPage(DECKY_QAM_TAB) },
          after: () => deps.steam.closeDeckyPlugin?.() });
      }
    } finally { safe(() => deps.steam.revealDeckyTab?.(false), undefined); }
  };
  // 3.4.17 (G8): Quick Access > Core's Usage pane (the retired Dashboard's Usage), then back to the Core tab's main panel.
  const usage = async () => {
    if (deps.cancelled()) return;
    const title = `${t.quickAccess}: ${qamTabLabel("core", deps.words.qamTabs)}: ${deps.words.dashboard?.usage ?? "Usage"}`;
    if (!deps.steam.openQuickPane) { await missing(QAM_USAGE_KEY, title, "unavailable"); return; }
    await runStep({ key: QAM_USAGE_KEY, title, settle: SETTLE_MENU, surface: "qam",
      enter: () => { deps.steam.openQuickPane!("usage"); deps.steam.openQam!(coreId); },
      expect: { sideMenu: 2, qamTab: coreId, selected: () => !deps.dom.quickPaneShows || safe(() => deps.dom.quickPaneShows!("usage"), false) },
      after: () => deps.steam.openQuickPane!("main") });
    // 3.5.3: the Players pane the same way (players3503: the controllers Steam lists, P1 to P4).
    if (deps.cancelled()) return;
    const players = `${t.quickAccess}: ${qamTabLabel("core", deps.words.qamTabs)}: ${deps.words.dashboard?.players ?? "Players"}`;
    await runStep({ key: QAM_PLAYERS_KEY, title: players, settle: SETTLE_MENU, surface: "qam",
      enter: () => { deps.steam.openQuickPane!("players"); deps.steam.openQam!(coreId); },
      expect: { sideMenu: 2, qamTab: coreId, selected: () => !deps.dom.quickPaneShows || safe(() => deps.dom.quickPaneShows!("players"), false) },
      after: () => deps.steam.openQuickPane!("main") });
    // 3.5.5: Search everything with a sample query (searchEverything3505: the sources and the sample's groups).
    if (deps.cancelled()) return;
    const searchTitle = `${t.quickAccess}: ${qamTabLabel("core", deps.words.qamTabs)}: ${deps.words.dashboard?.search ?? "Search everything"}`;
    await runStep({ key: QAM_SEARCH_KEY, title: searchTitle, settle: SETTLE_MENU, surface: "qam",
      enter: () => { safe(() => requestSearchQuery(SEARCH_SAMPLE_QUERY ?? "sound"), undefined); deps.steam.openQuickPane!("search"); deps.steam.openQam!(coreId); },
      expect: { sideMenu: 2, qamTab: coreId, selected: () => !deps.dom.quickPaneShows || safe(() => deps.dom.quickPaneShows!("search"), false) },
      after: () => deps.steam.openQuickPane!("main") });
    // 3.5.4: the game pane, Core game settings (gameSettings3504: groups, AMD controls, Lossless Scaling, OptiScaler).
    if (deps.cancelled()) return;
    const gameTitle = `${t.quickAccess}: ${qamTabLabel("core", deps.words.qamTabs)}: ${deps.words.dashboard?.gameSettings ?? "Game settings"}`;
    if (!safe(() => deps.steam.runningGame?.() ?? 0, 0)) { await skip(QAM_GAME_SETTINGS_KEY, gameTitle, QAM_NO_GAME); return; }
    await runStep({ key: QAM_GAME_SETTINGS_KEY, title: gameTitle, settle: SETTLE_MENU, surface: "qam",
      enter: () => { deps.steam.openQuickPane!("game"); deps.steam.openQam!(coreId); },
      expect: { sideMenu: 2, qamTab: coreId, selected: () => !deps.dom.quickPaneShows || safe(() => deps.dom.quickPaneShows!("game"), false) },
      after: () => deps.steam.openQuickPane!("main") });
  };
  // 3.4.20 (X22 tour check): Quick Access > Notifications is captured with at least one unread entry and a live toast:
  // Core's harmless test toast (nothing in it can be pressed) is sent just before the tab opens, so it is on screen and
  // in Steam's list when the capture is taken. The capture records how many unread entries it showed.
  let seeded = false;
  const seedNotification = async () => {
    if (seeded || !deps.steam.toast || deps.cancelled()) return;
    seeded = true;
    safe(() => deps.steam.toast!(deps.words.notification ?? `${deps.words.toast} · 1`), undefined);
    await deps.wait(NOTIFICATION_SEED_MS);
  };
  const unreadNote = () => unreadVerdict(safe(() => deps.dom.qamUnread?.(), undefined));
  // Open Quick Access, then read its rail: each tab in the rail's order, named by Steam's tab id where it is a known one
  // (a rail tab is often an icon without a label), else by its label.
  await move(() => { deps.steam.closeMenus(); deps.steam.openQam!(0); }, { sideMenu: 2 }, SETTLE_MENU, "qam");
  const rail = safe(() => deps.dom.tabModel("qam")?.tabs, undefined) ?? [];
  if (rail.length) {
    for (let i = 0; i < rail.length && i < 24; i++) {
      if (deps.cancelled()) return;
      const tab = rail[i];
      const id = Number(tab.id);
      if (!Number.isFinite(id)) continue;
      const known = names[id];
      const key = known ? `qam-${known}` : prefixed("qam", tab.title, i);
      const title = `${t.quickAccess}: ${(tab.title && tab.title.toLowerCase() !== known ? tab.title : qamTabLabel(known, deps.words.qamTabs)) || tab.title || i + 1}`;
      // 3.4.19 (W3): the Plugins tab is retired (no page of its own): each plugin's panel is still captured, through
      // its own route (decky()), but the tab itself is no step.
      if (id === DECKY_QAM_TAB) { await decky(); continue; }
      if (!onRail(id) && QAM_OFF_RAIL_BY_DESIGN.includes(id)) continue;
      if (!onRail(id)) { await skip(key, title, QAM_NOT_ON_RAIL); continue; }
      if (id === NOTIFICATIONS_QAM_TAB) await seedNotification();
      await runStep({ key, title, settle: SETTLE_MENU, surface: "qam",
        enter: () => { deps.steam.openQam!(id); }, expect: { sideMenu: 2, qamTab: id, selected: () => isPage(id) },
        ...(id === NOTIFICATIONS_QAM_TAB ? { note: unreadNote } : {}) });
      if (id === coreId) await usage();
    }
  } else {
    for (const fixed of QAM_FALLBACK_TABS) {
      if (deps.cancelled()) return;
      const id = fixed === CORE_QAM_TAB ? coreId : fixed === JARVIS_QAM_TAB ? jarvisId : fixed;
      const name = names[id] ?? `tab-${id}`;
      const title = `${t.quickAccess}: ${qamTabLabel(names[id], deps.words.qamTabs) || name}`;
      if (id === DECKY_QAM_TAB) { await decky(); continue; }
      if (!onRail(id)) { await skip(`qam-${name}`, title, QAM_NOT_ON_RAIL); continue; }
      if (id === NOTIFICATIONS_QAM_TAB) await seedNotification();
      await runStep({ key: `qam-${name}`, title, settle: SETTLE_MENU, surface: "qam", enter: () => { deps.steam.openQam!(id); }, expect: { sideMenu: 2, qamTab: id, selected: () => isPage(id) },
        ...(id === NOTIFICATIONS_QAM_TAB ? { note: unreadNote } : {}) });
      if (id === coreId) await usage();
    }
  }
  safe(() => deps.steam.closeMenus(), undefined);
}

// 3.4.23 (AC14, AB6): the Steam menu with its last row focused.
export const STEAM_MENU_LAST_KEY = "steam-menu-last";
export const STEAM_MENU_LAST_TITLE = "last row";
// 3.4.23 (AC14): a game's controller configurator pages (Steam's routes: /app/<id>/controllerconfigurator/main and
// .../chooseconfiguration/community).
export const CONTROLLER_SETTINGS_TITLE = "Controller settings";
export const COMMUNITY_LAYOUTS_TITLE = "Community Layouts";
export const controllerSettingsRoute = (appId: number) => `/app/${Math.trunc(appId)}/controllerconfigurator/main`;
export const communityLayoutsRoute = (appId: number) => `/app/${Math.trunc(appId)}/controllerconfigurator/chooseconfiguration/community`;
// 3.4.23 (AC13): the launch probe's page. A failure when Warp's wiring is missing or one of the hooks a launch needs
// (start, step, end, the app's lifetime) did not register; the hooks as the warning line either way.
export const LAUNCH_PROBE_KEY = "launch-probe";
export const LAUNCH_PROBE_TITLE = "Launch screen (Warp) hooks";
export const LAUNCH_HOOKS_NEEDED = ["GameActionStart", "GameActionTaskChange", "GameActionEnd", "AppLifetime"] as const;
export function launchProbeOutcome(probe: { hooks: Record<string, boolean>; wiredAt: string } | undefined): { failure: string | null; warning: string | null } {
  if (!probe || !probe.hooks) return { failure: "Warp is not wired (the launch screen never registered its hooks)", warning: null };
  const missing = LAUNCH_HOOKS_NEEDED.filter(name => probe.hooks[name] !== true);
  const line = `hooks: ${Object.entries(probe.hooks).map(([name, on]) => `${name} ${on ? "on" : "missing"}`).join(", ")} (wired ${probe.wiredAt})`;
  return missing.length ? { failure: `Warp's ${missing.join(", ")} hook${missing.length > 1 ? "s" : ""} did not register: Warp cannot follow a launch`, warning: line } : { failure: null, warning: line };
}
// 3.5.2 (BF1): the Steam menu walked down row by row (core3502M1.ts walkMenuDown, menuWalkVerdict).
export const STEAM_MENU_WALK_KEY = "steam-menu-walk";
export const STEAM_MENU_WALK_TITLE = "Down through every row";
export const STEAM_MENU_WALK_SETTLE_MS = 1800;
// 3.5.2 (milestone 1): the baseline step. Home: from the Library to Home, timed until Core's Home is drawn; Quick Access:
// from closed to its panel drawn; each BASELINE_RUNS times, the median kept. Boot to Home from the agent's boot lines and
// the first Home of this session (bootToHome). Recorded as a page without a capture; its line is also index.json's.
type BaselineHelpers = { begin: (key: string, title: string) => Promise<boolean>; record: (key: string, title: string, failure: string | null, capture: boolean, warning?: string | null) => Promise<string>;
  log: (line: string) => void; until: (test: () => boolean, ms: number) => Promise<void> };
export async function timeUntil(deps: Clock & { cancelled: () => boolean }, start: () => void, done: () => boolean, maxMs = BASELINE_MAX_MS, pollMs = BASELINE_POLL_MS): Promise<number | undefined> {
  const t0 = deps.now();
  try { start(); } catch { return undefined; }
  while (!deps.cancelled() && deps.now() - t0 < maxMs) {
    if (safe(done, false)) return Math.round(deps.now() - t0);
    await deps.wait(pollMs);
  }
  return undefined;
}
export async function baselineStep(deps: TourDeps, h: BaselineHelpers, library?: { longTasks: number; longTaskMs: number }): Promise<BaselineInput | undefined> {
  if (deps.cancelled() || !(await h.begin(BASELINE_KEY, BASELINE_TITLE))) return undefined;
  const out: BaselineInput = library ? { longTasks: library.longTasks, longTaskMs: library.longTaskMs } : {};
  const homeDrawn = () => /^\/library\/home/.test(deps.steam.route()) && (!deps.dom.homeReady || deps.dom.homeReady());
  const home: number[] = [], qam: number[] = [];
  for (let i = 0; i < BASELINE_RUNS && !deps.cancelled(); i++) {
    safe(() => deps.steam.closeMenus(), undefined);
    deps.steam.navigate("/library");
    await h.until(() => /^\/library(?!\/home|\/app)/.test(deps.steam.route()), 3000);
    await deps.wait(900);
    const ms = await timeUntil(deps, () => deps.steam.navigate("/library/home"), homeDrawn);
    if (ms !== undefined) home.push(ms);
  }
  if (deps.steam.openQam && deps.dom.surface) {
    for (let i = 0; i < BASELINE_RUNS && !deps.cancelled(); i++) {
      safe(() => deps.steam.closeMenus(), undefined);
      await h.until(() => deps.steam.sideMenu() === 0, 2000);
      await deps.wait(700);
      const ms = await timeUntil(deps, () => deps.steam.openQam!(), () => deps.steam.sideMenu() === 2 && (deps.dom.surface!("qam") ?? []).length > 0);
      if (ms !== undefined) qam.push(ms);
    }
    safe(() => deps.steam.closeMenus(), undefined);
  }
  out.homeMs = medianMs(home); out.homeRuns = home.length;
  out.qamMs = medianMs(qam); out.qamRuns = qam.length;
  const boot: BootTimes | undefined = safe(() => deps.steam.bootTimes?.(), undefined);
  const verdict = bootToHome(boot, safe(() => deps.steam.homeFirstAt?.(), undefined));
  if (verdict.ms !== undefined) out.bootToHomeMs = verdict.ms; else out.bootWhy = verdict.why;
  if (boot && Number.isFinite(boot.cueAt) && Number.isFinite(boot.handedOffAt)) out.handOffMs = Math.round(boot.handedOffAt! - boot.cueAt!);
  if (deps.steam.baselineFacts) {
    try { Object.assign(out, baselineFromFacts(await deps.steam.baselineFacts(Number.isFinite(boot?.cueAt) ? boot!.cueAt : undefined))); } catch { /* Named as not measured. */ }
  }
  const line = baselineLine(out);
  h.log(line);
  await h.record(BASELINE_KEY, BASELINE_TITLE, null, false, line.slice(0, 200));
  // 3.5.7 (ROADMAP milestone 5's gate): the last cold boot and mid-game wake as the agent recorded them, against the
  // baseline, with any Windows UI seen. Its own page, so the baseline line keeps its 200 characters.
  if (deps.steam.livingTimings && !deps.cancelled() && (await h.begin(LIVING_TOUR_KEY, LIVING_TOUR_TITLE))) {
    let answer: unknown;
    try { answer = await deps.steam.livingTimings(); } catch { answer = undefined; }
    const living = livingLine(parseLivingTimings(answer), out.bootToHomeMs);
    h.log(living);
    await h.record(LIVING_TOUR_KEY, LIVING_TOUR_TITLE, null, false, living);
  }
  return out;
}
// 3.4.22 (Z19): the Steam menu's capture after one Down.
export const STEAM_MENU_DOWN_KEY = "steam-menu-down";
export const STEAM_MENU_DOWN_TITLE = "one Down";
// 3.4.22 (Z9): the wait after Decky's tab is asked back, and when a plugin step opens its tab once more.
export const DECKY_REVEAL_WAIT_MS = 600;
export const DECKY_RETRY_MS = 2500;
// 3.4.20: Quick Access > Notifications' tab id, and how long the seeded test toast is given to reach Steam's list.
export const NOTIFICATIONS_QAM_TAB = 0;
export const NOTIFICATION_SEED_MS = 1200;
export function unreadVerdict(count: number | undefined): string | null {
  if (count === undefined) return null;
  return count > 0 ? null : "notifications: no unread entry shown (the tour's test toast did not reach Steam's list)";
}
export type DownloadState = "active" | "paused" | "queued" | "idle";
// 3.4.20: the Downloads capture's line: nothing when a download runs, else what the page showed instead.
export function downloadsNote(state: DownloadState | undefined): string | null {
  if (state === "idle") return "downloads idle: no download was running, so the active-download look was not captured";
  if (state === "paused") return "download paused: the paused look was captured, not an active download";
  if (state === "queued") return "downloads queued: nothing was downloading at capture time";
  return null;
}

// A tab switch not seen by the tab model after this long is made once more.
export const TAB_RETRY_MS = 2000;
// Switches a tab row through its own model (what Steam's tab row calls when a tab is chosen). Never touches an element.
// A tab already active is left as it is (no second call into Steam's setter).
// 3.4.6 (queue 6: the ROM steps opened SoulCalibur III but said "tab not found on screen"): a ROM's page is The
// Collector's, and its tab row is its own (`.romm-tab-bar`: one `.romm-tab` button per tab, `data-tab-id`, the open one
// `.romm-tab-active`), not Steam's tabbed page, so no tab model could be read from React's props; and it sits on screen
// two, below the hero. The tour scrolls the page down to it (CoreUiTourPanel.tsx revealTabs) and reads that row from
// the page itself. `press` opens a tab the way A does (the button's own click).
export const COLLECTOR_TAB_BAR = ".romm-tab-bar";
export const COLLECTOR_TAB = ".romm-tab";
export const COLLECTOR_TAB_ACTIVE = "romm-tab-active";
export function collectorTabModel(bar: any, press: (button: any) => void = button => button?.click?.()): TourTabModel | undefined {
  if (!bar?.querySelectorAll) return undefined;
  const buttons = (): any[] => { try { return Array.from(bar.querySelectorAll(COLLECTOR_TAB)); } catch { return []; } };
  const idOf = (button: any) => String(button?.dataset?.tabId ?? button?.getAttribute?.("data-tab-id") ?? "");
  const tabs = buttons().map(button => ({ id: idOf(button), title: String(button?.textContent ?? "").replace(/\s+/g, " ").trim() || idOf(button) })).filter(tab => tab.id);
  if (!tabs.length) return undefined;
  return {
    tabs,
    active: () => { const open = buttons().find(button => button?.classList?.contains?.(COLLECTOR_TAB_ACTIVE)); return open ? idOf(open) : undefined; },
    show: id => { const button = buttons().find(candidate => idOf(candidate) === id); if (!button) throw new Error("tab gone"); press(button); },
  };
}

export function switchTab(model: TourTabModel | undefined, id: string): GuardVerdict {
  if (!model) return { ok: false, reason: "tab row not found" };
  if (!model.tabs.some(tab => tab.id === id)) return { ok: false, reason: "tab no longer there" };
  try { if (String(model.active()) === id) return { ok: true }; } catch { /* Switch below. */ }
  try { model.show(id); return { ok: true }; } catch (error) { return { ok: false, reason: `tab not switched: ${String((error as any)?.message ?? error).slice(0, 60)}` }; }
}

function safe<T>(run: () => T, fallback: T): T { try { const value = run(); return value === undefined ? fallback : value; } catch { return fallback; } }

// ---- 3.4.23 (AB2, AC2: "covers scroll under the title strip again", the strip and footer jumping on the TV) ----
// Every Library capture keeps its focus strip, its footer and its grid's top edge in one place (within
// LIBRARY_CHROME_SLACK_PX), and no grid starts above the strip's bottom. A walk's later screenfuls count too: the strip and
// the footer never scroll. Pure: tests/core3423-tour.test.mjs.
export const LIBRARY_CHROME_KEY = "library-chrome";
export const LIBRARY_CHROME_TITLE = "Library: strip and footer in one place";
export const LIBRARY_CHROME_SLACK_PX = 1;
export function libraryChromeOf(snapshot: string, key: string): LibraryChrome | undefined {
  try {
    const chrome = JSON.parse(snapshot)?.checks?.libraryChrome;
    return chrome && typeof chrome === "object" ? { ...chrome, key } : undefined;
  } catch { return undefined; }
}
const boxText = (box?: { top: number; height: number }) => box ? `${Math.round(box.top * 10) / 10}+${Math.round(box.height * 10) / 10}` : "none";
export function libraryChromeStability(shots: LibraryChrome[]): { ok: boolean; failures: string[] } {
  const failures: string[] = [];
  const near = (a?: { top: number; height: number }, b?: { top: number; height: number }) => !!a && !!b && Math.abs(a.top - b.top) <= LIBRARY_CHROME_SLACK_PX && Math.abs(a.height - b.height) <= LIBRARY_CHROME_SLACK_PX;
  const first = { strip: shots.find(shot => shot.strip), footer: shots.find(shot => shot.footer), grid: shots.find(shot => typeof shot.gridTop === "number") };
  for (const shot of shots) {
    if (shot.strip && first.strip && !near(shot.strip, first.strip.strip)) failures.push(`strip at ${boxText(shot.strip)} on ${shot.key ?? "?"}, ${boxText(first.strip.strip)} on ${first.strip.key ?? "?"}`);
    if (shot.footer && first.footer && !near(shot.footer, first.footer.footer)) failures.push(`footer at ${boxText(shot.footer)} on ${shot.key ?? "?"}, ${boxText(first.footer.footer)} on ${first.footer.key ?? "?"}`);
    if (typeof shot.gridTop === "number" && first.grid && Math.abs(shot.gridTop - first.grid.gridTop!) > LIBRARY_CHROME_SLACK_PX) failures.push(`grid top ${Math.round(shot.gridTop)} px on ${shot.key ?? "?"}, ${Math.round(first.grid.gridTop!)} px on ${first.grid.key ?? "?"}`);
    if (shot.strip && typeof shot.gridTop === "number" && shot.gridTop < shot.strip.top + shot.strip.height - LIBRARY_CHROME_SLACK_PX) failures.push(`covers scroll under the strip on ${shot.key ?? "?"} (grid top ${Math.round(shot.gridTop)} px, strip bottom ${Math.round(shot.strip.top + shot.strip.height)} px)`);
    if (shot.strip && shot.shown === false) failures.push(`no strip drawn on ${shot.key ?? "?"}`);
  }
  return { ok: failures.length === 0, failures: [...new Set(failures)].slice(0, 6) };
}

// ---- 3.4.23 (AB1, TOP PRIORITY: does Core's stylesheet make Steam's own work expensive?) ----
// On the Library's first tab: for each variant (Core's sheet as shipped, off, without :has(), without [class*=], without
// universal descendants, then halves of the named groups while one half is clearly cheaper), the sheet is switched,
// left to settle, and the grid walked AB_STEPS down and back up under the frame-timing probe. Each variant is a capture
// of its own ("styleab-<name>", the screenshot shows the page in that variant; index.json carries its perf), and the
// "styleab" page holds the verdict line and every number (snapshot `styleAb`). The sheet is always restored, even when
// the tour is cancelled mid-way.
export const STYLE_AB_KEY = "styleab";
export const STYLE_AB_TITLE = "Library: style A/B";
export const STYLE_AB_STEPS = 10;
export const STYLE_AB_SETTLE_MS = 900;
export const STYLE_AB_BISECT_DEPTH = 3;
type AbHelpers = { begin: (key: string, title: string) => Promise<boolean>; record: (key: string, title: string, failure: string | null, capture: boolean, warning?: string | null, scroll?: WalkSummary, extra?: Record<string, unknown>) => Promise<string>;
  log: (line: string) => void; t: typeof PAGE_TITLES };
export function abResultOf(name: string, perf: TourPerf | undefined, groups?: string[]): AbResult {
  return { name, ms: perf?.ms ?? 0, frames: perf?.frames ?? 0, p95Ms: perf?.p95Ms ?? 0, over33: perf?.over33 ?? 0, longTasks: perf?.longTasks ?? 0, longTaskMs: perf?.longTaskMs ?? 0,
    ...(typeof perf?.longestMs === "number" ? { longestMs: perf.longestMs } : {}),
    ...(perf?.longTaskCoreMs !== undefined ? { longTaskCoreMs: perf.longTaskCoreMs } : {}), ...(groups?.length ? { groups } : {}) };
}
async function styleAbStep(deps: TourDeps, h: AbHelpers) {
  const ab = deps.styleAb!;
  if (deps.cancelled() || !(await h.begin(STYLE_AB_KEY, STYLE_AB_TITLE))) return;
  const tabs = safe(() => deps.dom.tabModel("library")?.tabs, undefined) ?? [];
  if (tabs.length) {
    safe(() => switchTab(deps.dom.tabModel("library"), tabs[0].id), undefined);
    await deps.wait(1200);
  }
  const stats = safe(() => ab.stats(), undefined);
  const results: AbResult[] = [];
  const measure = async (variant: StyleVariant, round: 1 | 2 = 1) => {
    if (deps.cancelled()) return undefined;
    if (!safe(() => ab.apply(variant), false)) { h.log(`styleab: ${variant.name} not applied`); return undefined; }
    try {
      await deps.wait(STYLE_AB_SETTLE_MS);
      let walker: FocusWalker | undefined;
      try { walker = await deps.dom.focusWalker!("grid"); } catch { walker = undefined; }
      if (!walker) { h.log(`styleab: ${variant.name}: no walk`); return undefined; }
      const probe = safe(() => deps.perf!.start(), undefined);
      const steps: WalkStep[] = [];
      let down = 0;
      for (let i = 0; i < STYLE_AB_STEPS && !deps.cancelled(); i++) {
        safe(() => deps.keepAlive?.(), undefined);
        let step: WalkStep;
        try { step = await walker.step(); } catch { break; }
        steps.push(step);
        if (!step.moved) break;
        down++;
      }
      for (let i = 0; i < down && walker.stepUp && !deps.cancelled(); i++) {
        try { const step = await walker.stepUp(); steps.push(step); if (!step.moved) break; } catch { break; }
      }
      const perf = safe(() => probe?.stop(), undefined);
      const result = abResultOf(variant.name, perf, variant.groups);
      results.push(result);
      h.log(`styleab: ${variant.name}: ${perfLine(perf)}`);
      const summary = { ...walkSummary(steps, walker.viewport, [], 1), ...(perf ? { perf } : {}) };
      await h.record(`${STYLE_AB_KEY}-${variant.name}${round === 2 ? "-r2" : ""}`, `${STYLE_AB_TITLE}: ${variant.name}${round === 2 ? " (second run)" : ""}`, null, true, perf ? `${variant.name}: ${perfLine(perf)}`.slice(0, 200) : null, summary,
        { styleAbVariant: { ...variant, ...(variant.groups ? { groups: variant.groups.slice(0, 60) } : {}) } });
      return result;
    } finally { safe(() => ab.restore(), undefined); }
  };
  try {
    // 3.5.7 (coordinator item 3, coreStyleAb.ts abRounds): every variant twice, the second round in the reverse order (so
    // the full sheet is walked first and last, as before), each judged on the average of its two runs.
    for (const { variant, round } of abRounds(ab.variants)) await measure(variant, round);
    // The halves of the named groups, while one half is clearly the cheaper one to take out.
    let pool = safe(() => ab.groups(), [] as string[]);
    const averagedKinds = abAverage(results);
    const off = averagedKinds.find(r => r.name === "off"), core = averagedKinds.find(r => r.name === "core");
    const worth = !!off && !!core && core.ms > 0 && off.ms > 0 && (off.longTaskMs / off.ms) < (core.longTaskMs / core.ms) * 0.7;
    for (let depth = 0; worth && depth < STYLE_AB_BISECT_DEPTH && pool.length >= 2 && !deps.cancelled(); depth++) {
      const half = Math.ceil(pool.length / 2);
      const left = await measure({ name: `groups-${depth + 1}a`, groups: pool.slice(0, half) });
      const right = await measure({ name: `groups-${depth + 1}b`, groups: pool.slice(half) });
      const next = safe(() => ab.bisectNext(pool, left, right), undefined);
      if (!next) break;
      pool = next;
    }
    // 3.5.7: the full sheet is walked last already (the second round ends with it).
  } finally { safe(() => ab.restore(), undefined); }
  const averaged = abAverage(results);
  const measured = safe(() => ab.verdict(averaged), { line: "style A/B: not measured", steams: false });
  const averages = abAverageLine(averaged);
  h.log(averages);
  // 3.4.24 (AD1): the sheet holds no :has() any more (coreHasMarks.ts), so the no-has variant measures the same sheet as
  // core; the line says how many :has() selectors the live sheet holds, so a regression shows at once.
  const hasCount = (stats as any)?.kinds?.has;
  const verdict = { ...measured, line: typeof hasCount === "number" ? measured.line.replace(/^style A\/B/, `style A/B (${hasCount} :has() in the sheet)`) : measured.line };
  h.log(verdict.line);
  // 3.5.8 (item 4): the averages first and whole. 3.5.7 put them after the verdict, and the backend cut every page's
  // warning at 200 characters, right after "style A/B averages: " (ui_tour.py WARNING_MAX, now 600).
  await h.record(STYLE_AB_KEY, STYLE_AB_TITLE, null, true, styleAbWarning3508(averages, verdict.line), undefined, { styleAb: { stats, results, averaged, averages, verdict: verdict.line, steams: verdict.steams } });
}

// ---- 3.4.23 (agent m4/3423-perf): the plugins' full-screen pages ----
// Awesome Mix's full-screen pages (its YouTube Music page on Home, Library, Podcasts and Settings, and Now Playing),
// Assemble's expanded view (its /discord route opens it) and The Collector's console page. Only for the plugins that are
// installed (Decky's list); a tab not found is recorded as failed with its reason.
export const HEADER_SEARCH_KEY = "home-search-field";
export const PLUGIN_PAGES = {
  mix: { plugin: /awesome mix|eternal-mix|now playing/i, page: "/awesome-mix/youtube-music-big-picture", nowPlaying: "/awesome-mix/fullscreen", tabs: [["library", 1], ["podcasts", 2], ["settings", 3]] as Array<[string, number]> },
  assemble: { plugin: /assemble|discord/i, page: "/discord" },
  collector: { plugin: /collector|romm/i, page: "/the-collector/console/ps2" },
} as const;
async function pluginPageSteps(deps: TourDeps, runStep: (step: Step) => Promise<void>, t: typeof PAGE_TITLES) {
  const plugins = safe(() => deps.steam.deckyPlugins?.() ?? [], [] as string[]);
  const has = (pattern: RegExp) => plugins.some(name => pattern.test(name));
  const P = PLUGIN_PAGES;
  if (has(P.mix.plugin)) {
    const route = /^\/awesome-mix\/youtube-music-big-picture/;
    await runStep({ key: "plugin-mix-home", title: "Awesome Mix: Home", settle: SETTLE_CONTENT, enter: () => { deps.steam.closeMenus(); deps.steam.navigate(P.mix.page); return { ok: true }; }, expect: { route } });
    for (const [label, index] of deps.steam.pluginTab ? P.mix.tabs : []) {
      let switched = false;
      await runStep({ key: `plugin-mix-${label}`, title: `Awesome Mix: ${label[0].toUpperCase()}${label.slice(1)}`, settle: SETTLE_CONTENT,
        enter: () => { if (!deps.steam.pluginTab) return { ok: false, reason: "plugin tabs unavailable" }; switched = safe(() => deps.steam.pluginTab!(label, index), false); return switched ? { ok: true } : { ok: false, reason: `${label} tab not found on screen` }; },
        expect: { route, selected: () => switched } });
    }
    await runStep({ key: "plugin-mix-now-playing", title: "Awesome Mix: Now Playing", settle: SETTLE_CONTENT, enter: () => { deps.steam.navigate(P.mix.nowPlaying); return { ok: true }; }, expect: { route: /^\/awesome-mix\/fullscreen/ } });
  }
  if (has(P.assemble.plugin)) {
    await runStep({ key: "plugin-assemble-expanded", title: "Assemble: expanded view", settle: SETTLE_CONTENT, enter: () => { deps.steam.closeMenus(); deps.steam.navigate(P.assemble.page); return { ok: true }; }, expect: {},
      after: () => { safe(() => deps.steam.escape(), undefined); } });
  }
  if (has(P.collector.plugin)) {
    await runStep({ key: "plugin-collector-console", title: "The Collector: console page", settle: SETTLE_CONTENT, enter: () => { deps.steam.closeMenus(); deps.steam.navigate(P.collector.page); return { ok: true }; },
      expect: { route: /^\/the-collector\/console\// } });
  }
  void t;
  if (!deps.cancelled()) safe(() => deps.steam.navigate("/library/home"), undefined);
}

// ---- 3.4.24 (AD17, joint list P0 #4: "the tour must catch AD14-AD16 itself") ----
// The UI Tour's in-game pass, a run of its own that only the user starts (Quick Access > Core > System > "In-game pass"),
// because it launches a game: the most recently played installed Steam game. Its pages:
//   ingame-warp        Warp on screen a moment after the launch (a capture of Warp itself);
//   ingame-running     the game ran with Warp up until its window took over (warpVerdict: Warp never closed before the
//                      game's process ran, and closed by the hand-off, not by Steam's empty ask-the-user step, AD14);
//   ingame-menu        the game overlay's Steam menu opened, the focus in the game's list: the rail 56 px, the list
//                      beside it, Walkthrough right under Guides (menuVerdict, AD15, AD16), captured with the overlay's
//                      own windows so checks3424InGame runs there too;
//   ingame-controller  Controller settings focused: the compact layout card on screen (controllerVerdict, AD16);
//   ingame-close       the menu closed again. The game is left running (exiting it is not reversible: unsaved progress),
//                      and the page says so.
export const IN_GAME_DONE = Symbol.for("core.tour.inGameDone");
export const INGAME_KEYS = { warp: "ingame-warp", running: "ingame-running", menu: "ingame-menu", controller: "ingame-controller", close: "ingame-close" } as const;
// 3.4.26 (AN9): the overlay's own documents (Core's sheet and stars there, the focus walking the rail) and its Quick Access.
export const INGAME_KEYS_3426 = { overlay: "ingame-overlay", qam: "ingame-qam" } as const;
export const INGAME_WARP_WAIT_MS = 6000;
export const INGAME_WARP_CAPTURE_MS = 1500;
export const INGAME_LAUNCH_MAX_MS = 120_000;
export const INGAME_SETTLE_MS = 5000;
export const INGAME_MENU_WAIT_MS = 8000;
export const INGAME_WALKTHROUGH_WAIT_MS = 4000;
export const INGAME_RAIL_MAX_PX = 58;
export type WarpSeen = { appid: number; shownAt: number; aside: number; runningAt?: number; closedAt?: number; reason?: string; ready?: boolean; readyAt?: number; holdMs?: number };
export type InGameSeen = { open: boolean; railWidth: number; railRight: number; listLeft: number; rows: string[]; walkthrough: { present: boolean; afterGuides: boolean; anchor: string }; focus: string; cardShown: boolean;
  // 3.5.2 (BE2): how long after the list opened Walkthrough was first seen, and how the hooked list was rendered again.
  walkthroughAfterMs?: number; rerender?: string };
export type InGameTour = {
  launch: () => { appid: number; name: string } | undefined;
  runningApp: () => number;
  warp: () => WarpSeen | undefined;
  warpVisible: () => boolean;
  openMenu: () => boolean;
  focusRow: (key: string) => boolean;
  state: () => InGameSeen | undefined;
  closeMenu: () => void;
  // 3.4.26 (AN9): optional, so a runtime without them reports its pages as not checked.
  overlay?: () => OverlaySeen[];
  railDown?: () => Promise<{ result: string; from: string; to: string }>;
  openQuickAccess?: () => boolean;
  qamScroll?: () => Promise<{ result: string; focus: string }>;
  snapshot?: (why: string) => Promise<{ ok?: boolean; path?: string; error?: string } | undefined>;
  // 3.5.1 (stream C, BE3, BF2): optional too: Controller settings reached the controller's way, and the Walkthrough
  // hand-off's dry run (its order: the overlay back to the game, Big Picture in front, then the page).
  focusRowWalk?: (key: string) => Promise<{ result: string; presses: number }>;
  webHandoffDryRun?: () => Promise<{ order: string[]; second: string[] }>;
  // 3.5.2 (BF1): Down through every row of the overlay's Steam menu (core3502M1.ts walkMenuDown).
  menuWalk?: () => Promise<MenuWalk>;
  // 3.5.2 (item 5): Steam's performance monitor at Full, looked for in every overlay document; then the user's level back.
  perfOverlayOn?: () => Promise<PerfOverlaySeen>;
  // 3.5.2 (item 6): a hand-off waits for a snapshot in flight, and no snapshot starts during a hand-off (dry run).
  handoffDryRun?: () => Promise<string[]>;
  perfOverlayRestore?: () => Promise<boolean>;
  // 3.5.6: Core's overlay at one mode (FPS, Compact), chosen like Quick Access does, and its window read back.
  perfOverlayMode?: (level: "fps" | "compact" | "full") => Promise<{ applied: boolean; hud: { visible: boolean; level: string | null; rect: [number, number, number, number] | null } | null }>;
  // 3.5.7 (HDR palette): a swatch of Core's crimson in the overlay's Steam menu window, as Core's palette draws it there
  // (core3507HdrRuntime.ts showSwatch), for the in-game colour page.
  crimsonSwatch?: { show: () => boolean; hide: () => void };
  // 3.5.8 (Tour safety): Steam's own Exit Game for the game the pass launched (SteamClient.Apps.TerminateApp, the call
  // Steam's Exit Game makes). Absent: the pass cannot close the game and says so.
  exitGame?: (appid: number) => boolean;
  // 3.5.8 (in-game bug 1): the real Walkthrough hand-off, watched (core3508Runtime.ts), and the way back from it.
  walkthroughLive?: () => Promise<{ state: string; route: string; ms: number }>;
  webBack?: () => void;
};
// 3.4.26 (AN9): one overlay document as the runtime reads it (coreInGameLayout.ts overlayDocState).
export type OverlaySeen = { title: string; kind: string; sheet: boolean; stars: boolean; focused: boolean; rail: string };
type Verdict = { failure: string | null; warning: string | null };
// Warp over one launch.
export function warpVerdict(report: WarpSeen | undefined, appid: number, ran: boolean): Verdict {
  if (!report || report.appid !== appid) return { failure: "Warp never showed for the launch", warning: null };
  const after = (at?: number) => (at === undefined ? "?" : `${Math.max(0, Math.round(at - report.shownAt))} ms`);
  // 3.4.28 (BB5): the game's window (Big Picture losing the foreground) and how long Warp stayed after it.
  const windowSeen = warpWindowLine3428(report);
  const line = `Warp up ${report.closedAt === undefined ? "still" : after(report.closedAt)}; the game ran after ${after(report.runningAt)}${windowSeen.line ? `; ${windowSeen.line}` : ""}; stepped aside ${report.aside}x${report.reason ? `; closed: ${report.reason}` : ""}`;
  if (report.closedAt !== undefined && (report.runningAt === undefined || report.closedAt < report.runningAt))
    return { failure: `Warp closed before the game ran (${report.reason ?? "?"}, after ${after(report.closedAt)})`, warning: line };
  if (!ran) return { failure: `the game did not run within ${Math.round(INGAME_LAUNCH_MAX_MS / 1000)} s`, warning: line };
  if (report.reason && report.reason !== "game ready") return { failure: null, warning: `Warp ended by "${report.reason}", not by the game's window; ${line}` };
  if (windowSeen.late) return { failure: null, warning: `Warp stayed longer than its hand-off after the game's window; ${line}` };
  return { failure: null, warning: line };
}
// The menu with the game's list open.
export function menuVerdict(state: InGameSeen | undefined): Verdict {
  if (!state) return { failure: "the game overlay's Steam menu is not on screen", warning: null };
  const line = `rail ${state.railWidth} px, list from ${state.listLeft} px; rows ${state.rows.join(",") || "none"}${Number.isFinite(state.walkthroughAfterMs) ? `; Walkthrough after ${Math.round(state.walkthroughAfterMs!)} ms` : ""}${state.rerender ? `; list rendered again: ${state.rerender}` : ""}`;
  if (!state.open) return { failure: "the game's list is not on screen in the Steam menu", warning: line };
  const problems: string[] = [];
  if (state.railWidth > INGAME_RAIL_MAX_PX) problems.push(`rail ${state.railWidth} px with the game's list open (56 px wanted)`);
  if (state.listLeft >= 0 && state.listLeft < state.railRight - 1) problems.push(`the list covers the rail by ${state.railRight - state.listLeft} px`);
  if (!state.walkthrough.present) problems.push(`Walkthrough missing (anchor ${state.walkthrough.anchor || "none"})`);
  else if (!state.walkthrough.afterGuides) problems.push(`Walkthrough not right under ${state.walkthrough.anchor || "Guides"}`);
  // 3.5.2 (BE2): present, but only after the step had waited for it.
  const late = state.walkthrough.present ? walkthroughTimingProblem(state.walkthroughAfterMs) : null;
  if (late) problems.push(late);
  return { failure: problems.length ? problems.join("; ") : null, warning: line };
}
// 3.5.1 (BF2): the dry run's line ("...: ok" when the order and the guard hold).
export function webHandoffLine3501(seen: { order: string[]; second: string[] } | undefined): string {
  const order = Array.isArray(seen?.order) ? seen!.order : [];
  const good = order.join(",") === "overlay-back,front,web" && Array.isArray(seen?.second) && seen!.second[0] === "busy";
  return `Walkthrough hand-off ${order.join(" > ") || "none"}, second press ${Array.isArray(seen?.second) ? seen!.second.join(",") || "none" : "?"}: ${good ? "ok" : "wrong"}`;
}
// Controller settings focused.
export function controllerVerdict(state: InGameSeen | undefined): Verdict {
  if (!state) return { failure: "the game overlay's Steam menu is not on screen", warning: null };
  if (state.focus !== "controller") return { failure: `Controller settings did not take the focus (focus: ${state.focus || "list"})`, warning: null };
  return state.cardShown ? { failure: null, warning: null } : { failure: "the controller layout card did not show with Controller settings focused", warning: null };
}
// 3.4.26 (AN9): Core in the overlay's open panel: its document found, Core's sheet and the Starfield in it; for the Steam
// menu also the focus walking down the rail (railDown), for Quick Access its panel scrolling (qamScroll).
export function overlayVerdict(docs: OverlaySeen[] | undefined, kind: "menu" | "qam", live?: { result: string } | undefined): Verdict {
  const list = Array.isArray(docs) ? docs : [];
  const name = kind === "menu" ? "Steam menu" : "Quick Access";
  const line = list.length ? list.map(doc => `${doc.title}${doc.sheet ? "" : " (no sheet)"}${doc.stars ? " (stars)" : ""}${doc.focused ? " (focused)" : ""}`).join(", ") : "no overlay document";
  const doc = list.find(item => item.kind === kind && item.focused) ?? list.find(item => item.kind === kind);
  if (!doc) return { failure: `the overlay's ${name} document was not found (Core cannot reach it)`, warning: line };
  const problems: string[] = [];
  if (!doc.sheet) problems.push(`Core's sheet is not in ${doc.title}`);
  // 3.4.28 (BA5/BC4, BB3: "decide static black"): the overlay draws no Starfield while the game runs.
  if (doc.stars) problems.push(`a Starfield is drawn in ${doc.title} while the game runs`);
  if (kind === "menu" && live && live.result !== "moved") problems.push(`Down on the rail: focus ${live.result}`);
  if (kind === "qam" && live && (live.result === "stuck" || live.result === "none" || live.result === "no panel")) problems.push(`the panel does not scroll (${live.result})`);
  return { failure: problems.length ? problems.join("; ") : null, warning: `${line}${live ? `; ${kind === "menu" ? "rail Down" : "panel"}: ${live.result}` : ""}` };
}
type InGameHelpers = {
  begin: (key: string, title: string) => Promise<boolean>;
  record: (key: string, title: string, failure: string | null, capture: boolean, warning?: string | null) => Promise<string>;
  log: (line: string) => void;
  until: (test: () => boolean, ms: number) => Promise<void>;
};
export async function inGameSteps(deps: TourDeps, h: InGameHelpers): Promise<void> {
  const game = deps.inGame!;
  const page = async (key: string, title: string, run: () => Promise<Verdict & { capture: boolean }>) => {
    if (deps.cancelled() || !(await h.begin(key, title))) return;
    safe(() => deps.keepAlive?.(), undefined);
    let outcome: Verdict & { capture: boolean };
    try { outcome = await run(); } catch (error) { outcome = { failure: `step failed: ${String((error as any)?.message ?? error).slice(0, 80)}`, warning: null, capture: false }; }
    await h.record(key, title, outcome.failure, outcome.capture, outcome.failure ? null : outcome.warning);
  };
  safe(() => deps.steam.closeMenus(), undefined);
  let launched: { appid: number; name: string } | undefined;
  let ran = false;
  await page(INGAME_KEYS.warp, "In game: Warp (launch)", async () => {
    if (safe(() => game.runningApp(), 0)) return { failure: "a game is already running: exit it first (the pass launches one itself)", warning: null, capture: false };
    launched = safe(() => game.launch(), undefined);
    if (!launched) return { failure: "no installed Steam game to launch", warning: null, capture: false };
    h.log(`in-game pass: launching app ${launched.appid}`);
    await h.until(() => safe(() => game.warp()?.appid === launched!.appid && game.warpVisible(), false), INGAME_WARP_WAIT_MS);
    const shown = safe(() => game.warp()?.appid === launched!.appid, false);
    if (shown) await deps.wait(INGAME_WARP_CAPTURE_MS);
    return { failure: shown ? null : "Warp never showed for the launch", warning: `app ${launched.appid}`, capture: true };
  });
  if (!launched) return;
  await page(INGAME_KEYS.running, "In game: the game runs (Warp held)", async () => {
    await h.until(() => safe(() => game.runningApp() === launched!.appid && game.warp()?.closedAt !== undefined, false), INGAME_LAUNCH_MAX_MS);
    ran = safe(() => game.runningApp() === launched!.appid, false);
    if (ran) await deps.wait(INGAME_SETTLE_MS);
    return { ...warpVerdict(safe(() => game.warp(), undefined), launched!.appid, ran), capture: true };
  });
  if (!ran) return;
  // 3.5.3 (the 3.5.2 in-game tour, 03-ingame-menu.jpg: Rockstar's launcher in front, three pages failed "no overlay
  // window"): Steam's overlay comes with the game's own window, so the menu is asked for again every LAUNCHER_POLL_MS for
  // up to LAUNCHER_WAIT_MS; when no overlay window comes while the game runs, a launcher is in front and the menu pages
  // are recorded as skipped with that line instead of failing.
  let launcher = false;
  await page(INGAME_KEYS.menu, "In game: Steam menu (rail, Walkthrough)", async () => {
    let opened = safe(() => game.openMenu(), false);
    for (let waited = 0; !opened && waited < LAUNCHER_WAIT_MS && !deps.cancelled(); waited += LAUNCHER_POLL_MS) {
      await deps.wait(LAUNCHER_POLL_MS);
      opened = safe(() => game.openMenu(), false);
    }
    if (!opened) {
      const verdict = launcherVerdict({ running: safe(() => game.runningApp() === launched!.appid, false), overlayWindows: 0, waitedMs: LAUNCHER_WAIT_MS });
      if (verdict === "launcher") { launcher = true; h.log(`in-game pass: ${LAUNCHER_NOTE}`); return { failure: null, warning: LAUNCHER_NOTE, capture: true }; }
      return { failure: "the game overlay's Steam menu could not be opened (the game is no longer running)", warning: null, capture: false };
    }
    await h.until(() => safe(() => game.state()?.open === true, false), INGAME_MENU_WAIT_MS);
    // The focus into the game's list (Resume game), as the controller puts it there; Core's rows draw on that render.
    safe(() => game.focusRow("resume"), false);
    await h.until(() => safe(() => game.state()?.walkthrough.present === true, false), INGAME_WALKTHROUGH_WAIT_MS);
    return { ...menuVerdict(safe(() => game.state(), undefined)), capture: true };
  });
  await page(INGAME_KEYS.controller, "In game: Controller settings (layout card)", async () => {
    if (launcher) return { failure: null, warning: "skipped: the game's launcher is in front (no Steam overlay)", capture: false };
    // 3.5.1 (BE3): Steam's own request first, then the controller's way (the first row and Down) when it did not land.
    if (game.focusRowWalk) {
      let walk: { result: string; presses: number } | undefined;
      try { walk = await game.focusRowWalk("controller-settings"); } catch { walk = { result: "failed", presses: 0 }; }
      h.log(`in-game pass: Controller settings focus ${walk.result}${walk.presses ? ` (${walk.presses} Down)` : ""}`);
      if (walk.result === "no row") return { failure: "no Controller settings row in the game's list", warning: null, capture: true };
    } else if (!safe(() => game.focusRow("controller-settings"), false)) return { failure: "no Controller settings row in the game's list", warning: null, capture: true };
    await h.until(() => safe(() => game.state()?.cardShown === true, false), 2500);
    return { ...controllerVerdict(safe(() => game.state(), undefined)), capture: true };
  });
  // ---- 3.4.26 (AN9): Core inside the overlay's own documents; Quick Access over the game ----
  const snap = async (why: string) => { try { const answer = await game.snapshot?.(why); if (answer) h.log(`in-game pass: snapshot ${answer.ok ? String(answer.path ?? "").split(/[\\/]/).pop() : `not saved (${answer.error ?? "?"})`}`); } catch { /* Diagnostics only. */ } };
  await page(INGAME_KEYS_3426.overlay, "In game: Core in the overlay (sheet, stars, rail focus)", async () => {
    if (launcher) return { failure: null, warning: "skipped: the game's launcher is in front (no Steam overlay)", capture: false };
    if (!game.overlay || !game.railDown) return { failure: "the in-game runtime cannot read the overlay's documents", warning: null, capture: false };
    if (!safe(() => game.state()?.open === true, false)) { safe(() => game.openMenu(), false); await h.until(() => safe(() => game.state()?.open === true, false), INGAME_MENU_WAIT_MS); }
    let down: { result: string; from: string; to: string } | undefined;
    try { down = await game.railDown(); } catch { down = { result: "failed", from: "", to: "" }; }
    h.log(`in-game pass: rail Down ${down.result} (${down.from} -> ${down.to})`);
    // 3.5.1 (BF2): Walkthrough's hand-off checked without opening anything (marked for ingameWalkthrough3501).
    let handoff = "";
    if (game.webHandoffDryRun) {
      try { const seen = await game.webHandoffDryRun(); handoff = webHandoffLine3501(seen); } catch { handoff = "Walkthrough hand-off: dry run failed"; }
      h.log(`in-game pass: ${handoff}`);
    }
    await snap("tour: Steam menu");
    const verdict = overlayVerdict(safe(() => game.overlay!(), [] as OverlaySeen[]), "menu", down);
    // 3.5.2 (BF1): Down through every row of the overlay's Steam menu.
    let walked: { failure: string | null; line: string } | undefined;
    if (game.menuWalk) {
      let walk: MenuWalk | undefined;
      try { walk = await game.menuWalk(); } catch { walk = undefined; }
      walked = menuWalkVerdict(walk, "overlay Steam menu");
      h.log(`in-game pass: ${walked.failure ?? walked.line}`);
    }
    // 3.5.2 (item 6, Vonn's freeze at 17:03): the snapshot and hand-off gate.
    let gate = "";
    if (game.handoffDryRun) {
      try { gate = handoffDryRunLine(await game.handoffDryRun()); } catch { gate = handoffDryRunLine(undefined); }
      h.log(`in-game pass: ${gate}`);
    }
    const extra = [handoff, walked?.line, gate].filter(Boolean).join("; ");
    const failures = [verdict.failure, handoff && !handoff.endsWith(": ok") ? handoff : null, walked?.failure ?? null, gate && !gate.endsWith(": ok") ? gate : null].filter(Boolean);
    if (failures.length) return { failure: failures.join("; "), warning: verdict.warning, capture: true };
    return { ...verdict, warning: extra ? `${verdict.warning ?? ""}; ${extra}` : verdict.warning, capture: true };
  });
  await page(INGAME_KEYS_3426.qam, "In game: Quick Access (sheet, stars, panel scrolls)", async () => {
    if (!game.overlay || !game.openQuickAccess || !game.qamScroll) return { failure: "the in-game runtime cannot open the overlay's Quick Access", warning: null, capture: false };
    safe(() => game.closeMenu(), undefined);
    await deps.wait(400);
    if (!safe(() => game.openQuickAccess!(), false)) return { failure: "the overlay's Quick Access could not be opened (no overlay window)", warning: null, capture: false };
    await h.until(() => safe(() => game.overlay!().some(doc => doc.kind === "qam" && doc.focused), false), INGAME_MENU_WAIT_MS);
    await deps.wait(600);
    let scroll: { result: string; focus: string } | undefined;
    try { scroll = await game.qamScroll(); } catch { scroll = { result: "failed", focus: "" }; }
    h.log(`in-game pass: Quick Access panel ${scroll.result} (focus ${scroll.focus || "?"})`);
    await snap("tour: Quick Access");
    return { ...overlayVerdict(safe(() => game.overlay!(), [] as OverlaySeen[]), "qam", scroll), capture: true };
  });
  // 3.5.7 (HDR palette): Core's crimson over the game, captured for the colour check (ui_tour.py play_colour: against the
  // ROM's Play crimson). The overlay has no Play button, so a swatch drawn the way Core's palette draws crimson there.
  if (game.crimsonSwatch && !launcher) {
    try {
      await page(INGAME_HDR_KEY, "In game: Core's crimson over the game (HDR check)", async () => {
        safe(() => game.closeMenu(), undefined);
        await deps.wait(400);
        if (!safe(() => game.openMenu(), false)) return { failure: "the overlay's Steam menu could not be opened", warning: null, capture: false };
        await h.until(() => safe(() => game.state()?.open === true, false), INGAME_MENU_WAIT_MS);
        await deps.wait(300);
        const shown = safe(() => game.crimsonSwatch!.show(), false);
        if (shown) await deps.wait(250);
        return { failure: shown ? null : "no overlay window for the crimson swatch", warning: shown ? "colour: see the run's playColour (index.json)" : null, capture: true };
      });
    } finally { safe(() => game.crimsonSwatch!.hide(), undefined); }
  }
  // 3.5.2 (item 5): the performance overlay at Full for one capture (where it lives, whether Core's look applies), then
  // back to the user's level whatever happened.
  if (game.perfOverlayOn) {
    await page(INGAME_PERF_KEY, "In game: performance overlay (Full)", async () => {
      safe(() => game.closeMenu(), undefined);
      await deps.wait(400);
      let seen: PerfOverlaySeen | undefined;
      try { seen = await game.perfOverlayOn!(); } catch { seen = undefined; }
      await snap("tour: performance overlay");
      const verdict = perfOverlayVerdict(seen);
      h.log(`in-game pass: performance overlay ${verdict.where}${verdict.why ? ` (${verdict.why})` : ""}`);
      // 3.5.3: Core draws its own overlay; perfOverlay3503 records its window (level, rectangle, sensors present).
      const core = perfOverlay3503Verdict(seen?.core3503);
      h.log(`in-game pass: ${core.line}`);
      const steamLine = `perfOverlay3502: ${verdict.ok ? verdict.where : `${verdict.why}; ${verdict.where}`}`;
      return { failure: core.ok ? null : core.line.slice(0, 200), warning: `${core.line}; ${steamLine}`.slice(0, 400), capture: true };
    });
    // 3.5.6: the top-edge strip captured at FPS and Compact too (Full is the page above), each docked at the top edge.
    if (game.perfOverlayMode) {
      for (const mode of ["fps", "compact"] as const) {
        await page(`${INGAME_PERF_KEY}-${mode}`, `In game: performance overlay (${mode === "fps" ? "FPS" : "Compact"})`, async () => {
          let seen: Awaited<ReturnType<NonNullable<InGameTour["perfOverlayMode"]>>> | undefined;
          try { seen = await game.perfOverlayMode!(mode); } catch { seen = undefined; }
          await snap(`tour: performance overlay ${mode}`);
          const verdict = stripModeVerdict(mode, seen?.hud);
          h.log(`in-game pass: ${verdict.line}`);
          return { failure: verdict.ok ? null : verdict.line.slice(0, 200), warning: verdict.ok ? verdict.line.slice(0, 200) : null, capture: true };
        });
      }
    }
    try { await game.perfOverlayRestore?.(); } catch { /* The level stays at Full: Quick Access > Core sets it back. */ }
  }
  // 3.5.8 (in-game bug 1): the real Walkthrough from the overlay: the page must hold in Big Picture's browser (not a blank
  // starfield); Core's fallback, or no page, fails. ui_tour.py measures the capture's lit share (walkthroughPage). Then
  // back to the game's page, the way B does.
  if (game.walkthroughLive && !launcher) {
    try {
      await page(INGAME_WALKTHROUGH_KEY_3508, "In game: Walkthrough page (loaded, not blank)", async () => {
        safe(() => game.closeMenu(), undefined);
        await deps.wait(400);
        let seen: { state: string; route: string; ms: number } | undefined;
        try { seen = await game.walkthroughLive!(); } catch { seen = undefined; }
        h.log(`in-game pass: Walkthrough page ${seen?.state ?? "?"} after ${seen?.ms ?? "?"} ms (route ${seen?.route ?? "?"})`);
        const verdict = walkthroughLiveVerdict3508(seen);
        return { failure: verdict.failure, warning: verdict.line, capture: true };
      });
    } finally { safe(() => game.webBack?.(), undefined); await deps.wait(800); }
  }
  // 3.5.8 (Tour safety, CORE-UI.md): the pass ends in the game it started, then closes it the way the user would, with
  // Steam's Exit Game, and checks that Steam reports it closed. Never a kill. Nothing is handed to Big Picture here.
  await page(INGAME_KEYS.close, "In game: exited through Steam's Exit Game", async () => {
    safe(() => game.closeMenu(), undefined);
    await deps.wait(600);
    const open = safe(() => game.state()?.open === true, false);
    const seen = game.exitGame
      ? await exitTourGame3508({ running: () => game.runningApp(), exit: appid => game.exitGame!(appid), wait: ms => deps.wait(ms), now: () => (typeof deps.now === "function" ? deps.now() : Date.now()) }, launched!.appid)
      : { outcome: "unavailable" as const, waitedMs: 0 };
    const verdict = exitVerdict3508(seen, launched!.appid);
    h.log(`in-game pass: exit ${seen.outcome} (${seen.waitedMs} ms)`);
    const failure = [open ? "the Steam menu stayed open" : null, verdict.failure].filter(Boolean).join("; ") || null;
    return { failure, warning: verdict.warning, capture: false };
  });
}
// The game the in-game pass launches: the most recently played Steam game (app type 1, not a shortcut) that is installed.
export function overviewInstalled(app: any): boolean {
  if (typeof app?.installed === "boolean") return app.installed;
  const local = app?.local_per_client_data;
  if (local && typeof local.installed === "boolean") return local.installed;
  const list = app?.per_client_data;
  return Array.isArray(list) && list.some((entry: any) => entry?.installed === true);
}
export function pickRecentInstalled(apps: any[]): { appid: number; name: string } | undefined {
  let best: { appid: number; name: string; played: number } | undefined;
  for (const app of (Array.isArray(apps) ? apps : []).slice(0, 20000)) {
    const appid = Number(app?.appid), played = Number(app?.rt_last_time_played ?? 0) || 0;
    if (!Number.isFinite(appid) || appid <= 0 || appid > 0x7fffffff || app?.app_type !== 1 || played <= 0 || !overviewInstalled(app)) continue;
    if (!best || played > best.played) best = { appid, name: String(app?.display_name ?? ""), played };
  }
  return best ? { appid: best.appid, name: best.name } : undefined;
}
// The pass's words (Quick Access > Core > System), Core's 12 languages.
export type InGameTourWords = { run: string; hint: string };
const INGAME_TOUR_WORDS: Record<string, InGameTourWords> = {
  en: { run: "Run in-game pass", hint: "Launches your most recent installed game, checks Warp and the in-game Steam menu, and leaves the game running." },
  it: { run: "Esegui passaggio in gioco", hint: "Avvia il gioco installato più recente, controlla Warp e il menu Steam in gioco e lascia il gioco aperto." },
  es: { run: "Ejecutar pasada en juego", hint: "Inicia tu juego instalado más reciente, revisa Warp y el menú de Steam en el juego y deja el juego abierto." },
  fr: { run: "Lancer la passe en jeu", hint: "Lance votre jeu installé le plus récent, vérifie Warp et le menu Steam en jeu, et laisse le jeu ouvert." },
  de: { run: "In-Game-Durchlauf starten", hint: "Startet dein zuletzt gespieltes installiertes Spiel, prüft Warp und das Steam-Menü im Spiel und lässt das Spiel laufen." },
  pt: { run: "Executar passagem no jogo", hint: "Inicia o seu jogo instalado mais recente, verifica o Warp e o menu Steam no jogo e deixa o jogo aberto." },
  uk: { run: "Запустити перевірку в грі", hint: "Запускає останню встановлену гру, перевіряє Warp і меню Steam у грі та залишає гру запущеною." },
  ru: { run: "Запустить проверку в игре", hint: "Запускает последнюю установленную игру, проверяет Warp и меню Steam в игре и оставляет игру запущенной." },
  zh: { run: "运行游戏内检查", hint: "启动你最近玩过的已安装游戏，检查 Warp 和游戏内 Steam 菜单，并让游戏保持运行。" },
  ja: { run: "ゲーム内パスを実行", hint: "最近プレイしたインストール済みのゲームを起動し、Warp とゲーム内の Steam メニューを確認して、ゲームは起動したままにします。" },
  ko: { run: "게임 내 점검 실행", hint: "최근에 플레이한 설치된 게임을 실행해 Warp와 게임 내 Steam 메뉴를 확인하고 게임은 계속 실행해 둡니다." },
  hi: { run: "इन-गेम जाँच चलाएँ", hint: "आपका हाल का इंस्टॉल किया गेम चलाता है, Warp और गेम के अंदर Steam मेनू जाँचता है, और गेम चलता छोड़ देता है।" },
};
export const inGameTourLanguages = Object.keys(INGAME_TOUR_WORDS);
export function inGameTourWords(locale: string): InGameTourWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return INGAME_TOUR_WORDS[language === "ua" ? "uk" : language] ?? INGAME_TOUR_WORDS.en;
}
// The in-game half the runtime publishes (coreInGameRuntime.ts inGameTourControl), read without an import.
export const INGAME_TOUR_CONTROL_KEY = Symbol.for("core.inGame.tour.v1");
// 3.5.2 (item 5): the in-game pass's performance overlay page.
export const INGAME_PERF_KEY = "ingame-perf-overlay";
