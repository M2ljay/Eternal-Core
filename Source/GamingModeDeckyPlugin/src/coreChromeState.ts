// Eternal Core 3.3.13: small pieces of state Core UI writes on Steam's documents, kept pure for the tests.
//
// - data-core-route: the first part of Steam's route ("settings" for /routes/settings/...), on every Steam document, so
//   a rule or the snapshot can find a page by its route when its class map does not (Settings, TV 3.3.12).
// - data-core-side-open: "menu" or "qam" while the Steam menu or Quick Access is open (Steam's MenuStore), so the
//   footer's button hints hide under the full-height panels and come back when they close.
// - --core-home-cut: how far above the screen's bottom Home's screen one ends, measured so screen two's tab names sit
//   on the same line as the footer's button-hint text (TV 3.3.12: the names sat 31 px too high).

export const CORE_ROUTE_ATTRIBUTE = "data-core-route";
export const CORE_SIDE_OPEN_ATTRIBUTE = "data-core-side-open";
export const CORE_HOME_CUT_VAR = "--core-home-cut";

// "/routes/settings/system" -> "settings"; "/library/home" -> "library"; anything else -> "".
export function routeHead(path: unknown): string {
  const parts = String(path ?? "").split(/[?#]/)[0].split("/").filter(Boolean);
  const head = parts[0] === "routes" ? parts[1] : parts[0];
  return head && /^[a-z0-9_-]{1,32}$/i.test(head) ? head.toLowerCase() : "";
}

// 3.3.14: data-core-page names a page Core styles by its route where the route's head is too broad: Decky's own
// settings ("/routes/decky/settings/general", Plugins, Developer, Testing) are "decky-settings"; Decky's store and
// every plugin's page under /decky are not. Anything else "".
export const CORE_PAGE_ATTRIBUTE = "data-core-page";
export function routePage(path: unknown): string {
  const text = String(path ?? "").split(/[?#]/)[0].replace(/^\/routes/, "");
  if (/^\/decky\/settings(\/|$)/i.test(text)) return "decky-settings";
  // 3.3.15 (rest-of-pages review M3 to M5, D1 to D3): Steam's Media page (screenshots and recordings) and Downloads.
  if (/^\/(media|gamerecording|recordings?)(\/|$)/i.test(text)) return "media";
  // 3.3.15 (in-game review I4, I5, I9): a game's Guides and Achievements pages, and Steam's account page.
  if (/\/app\/\d+\/guides(\/|$)|^\/guides(\/|$)/i.test(text)) return "guides";
  if (/\/app\/\d+\/achievements(\/|$)|^\/achievements(\/|$)/i.test(text)) return "achievements";
  if (/^\/account(\/|$)/i.test(text)) return "account";
  if (/^\/decky\/store(\/|$)/i.test(text)) return "decky-store";
  if (/^\/nexus-mods(\/|$)/i.test(text)) return "forge";
  // 3.4.20 (X17, why none of W17 showed on the TV): the Steam menu opens Downloads at /library/downloads (the snapshot's
  // steamMenuItems), not /downloads, which only the UI Tour navigated to; that route was no page at all, so the Downloads
  // reader and every route rule stood down.
  if (/^(\/library)?\/downloads(\/|$)/i.test(text)) return "downloads";
  // 3.4.3 (E1): Search, and a game's own page (its tabs: Activity, Your stuff, Community, Game info), read for Core's palette.
  // 3.4.23 (AC14, Vonn's photos 8999/9000: Controller settings and Community Layouts still all Steam blue): a game's
  // controller configurator (/app/<id>/controllerconfigurator/main, .../chooseconfiguration/community, every page under it)
  // and the standalone one, for Core's look on those pages (coreUiStyles.ts controller-config-3423).
  if (/^\/app\/\d+\/controllerconfigurator(\/|$)|^\/standalonecontrollerconfigurator(\/|$)/i.test(text)) return "controller-config";
  if (/^\/search(\/|$)/i.test(text)) return "search";
  // 3.4.21 (Y5, tour 3.4.20 24/25: Game Info and Mods were never "game"): a tab Steam opens by route is
  // /library/app/<id>/tab/<Tab>, two segments, which the one-segment pattern missed, so every game page rule and the
  // tab row's scroll room stood down on those tabs.
  if (/^\/library\/app\/\d+(\/tab\/[^/]+|\/(?!guides|achievements)[^/]*)?\/?$/i.test(text)) return "game";
  return "";
}

// 3.4.22 (Z24): data-core-game-tab names the open tab of a Steam game page by its route ("/library/app/<id>/tab/<Tab>",
// lower case; the bare page is Activity): one attribute on the document, written with data-core-page on a route change,
// so a tab's static rules (Community's loading skeletons) apply from the tab's first frame. Anything else "".
export const CORE_GAME_TAB_ATTRIBUTE = "data-core-game-tab";
export function routeGameTab(path: unknown): string {
  const text = String(path ?? "").split(/[?#]/)[0].replace(/^\/routes/, "");
  const match = /^\/library\/app\/\d+(?:\/tab\/([A-Za-z]{1,24}))?\/?$/.exec(text);
  return match ? (match[1] ?? "activity").toLowerCase() : "";
}

// 3.3.14: writes data-core-side-open on one document only when it differs ("" removes it). Answers whether it wrote.
export function syncSideOpen(root: any, value: string): boolean {
  try {
    const now = root.getAttribute(CORE_SIDE_OPEN_ATTRIBUTE);
    if (value) { if (now === value) return false; root.setAttribute(CORE_SIDE_OPEN_ATTRIBUTE, value); return true; }
    if (now === null || now === undefined) return false;
    root.removeAttribute(CORE_SIDE_OPEN_ATTRIBUTE);
    return true;
  } catch { return false; }
}

// Steam's side menu numbers (MenuStore.GetOpenSideMenu): 1 the Steam menu, 2 Quick Access; anything else none.
export function sideMenuName(value: unknown): "menu" | "qam" | "" {
  const number = Number(value);
  return number === 1 ? "menu" : number === 2 ? "qam" : "";
}

type Rect = { top: number; height: number } | undefined;
const middle = (rect: Rect) => rect && Number.isFinite(rect.top) && Number.isFinite(rect.height) && rect.height > 0 ? rect.top + rect.height / 2 : undefined;

// The new cut (px above the bottom where screen one ends) that puts the middle of Home's tab row on the middle of the
// footer (where Steam centres its hint text: on the TV the footer is 717-758 and its labels 727-749, both centred at
// 738). Answers undefined when nothing needs to change (within a pixel) or the geometry is not readable. Clamped to
// 0..160 px so a bad reading can never hide the row.
export function homeCutFor(current: number, footer: Rect, tabRow: Rect): number | undefined {
  const target = middle(footer), now = middle(tabRow);
  if (target === undefined || now === undefined || !Number.isFinite(current)) return undefined;
  const delta = target - now;
  if (Math.abs(delta) < 1) return undefined;
  const next = Math.round(Math.max(0, Math.min(160, current - delta)));
  return next === Math.round(current) ? undefined : next;
}

// 3.3.13 (item 23, TV: the in-game Achievements page and Guides in Steam's blue): pages Core has no rule of its own for
// get the base look as a fallback. Steam's game-menu pages (a game's sub-pages: Achievements, Guides, Notes, Game
// Recording, details, the controller configurator) and Settings are named here; on them coreUi.ts marks the page's large
// opaque layers (data-core-fallback-layer: black, no picture touched, buttons and inputs never) and the snapshot records
// the page ("unrecognised-page"). Plugin pages are never touched: only Steam's own route heads count.
export const CORE_FALLBACK_ATTRIBUTE = "data-core-fallback";
export const FALLBACK_LAYER_ATTRIBUTE = "data-core-fallback-layer";
const GAME_SUB_PAGE = /\/app\/\d+\/(?!tab(\/|$))[a-z]/i;
const STEAM_PAGE_HEADS = new Set(["achievements", "guides", "notes", "gamerecording", "recordings", "recording", "media", "friends", "chat", "overlay", "settings", "controllerconfigurator"]);
export function routeName(path: unknown): string {
  return String(path ?? "").split(/[?#]/)[0].replace(/^\/routes/, "").replace(/\d{3,}/g, "<id>").replace(/[^\w/<>-]/g, "").slice(0, 120);
}
export function needsFallback(path: unknown): boolean {
  const text = String(path ?? "").split(/[?#]/)[0];
  return GAME_SUB_PAGE.test(text) || STEAM_PAGE_HEADS.has(routeHead(text));
}
