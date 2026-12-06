// Eternal Core 3.3.10: Home's two pages, Home and Consoles (docs/eternal/CORE-UI.md, "Home in 3.3.10"), switched with
// L1 and R1 from screen one, and the measures of screen one's row. Pure: tests drive it directly.
//
// Each page is two screens. Screen one is the focused item's art filling the screen with a row on the footer: on Home,
// the recent games Steam lists; on Consoles, one card per console. Screen two is below the fold: on Home, the tabs
// Favorites, Achievements and Club; on Consoles, the focused console's recent games.

export type HomePage = "home" | "consoles";
export const HOME_PAGES: HomePage[] = ["home", "consoles"];

// Steam's gamepad buttons (GamepadButton in @decky/ui): the bumpers switch pages, down leaves screen one.
export const BUTTON = { BUMPER_LEFT: 5, BUMPER_RIGHT: 6, DIR_DOWN: 10 } as const;

let page: HomePage = "home";
let focusedConsole = "";
const listeners = new Set<() => void>();
const notify = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } } };

export const homePage = () => page;
export const focusedConsoleId = () => focusedConsole;
export function subscribeHomePage(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function setHomePage(next: HomePage) {
  if (!HOME_PAGES.includes(next) || next === page) return;
  page = next;
  notify();
}
export function setFocusedConsole(id: string) {
  const next = typeof id === "string" ? id : "";
  if (next === focusedConsole) return;
  focusedConsole = next;
  notify();
}

// The page a bumper leads to: L1 to the page on the left, R1 to the one on the right; no wrap. Anything else: none.
export function pageForButton(current: HomePage, button: unknown): HomePage | undefined {
  const at = HOME_PAGES.indexOf(current);
  if (button === BUTTON.BUMPER_LEFT) return at > 0 ? HOME_PAGES[at - 1] : undefined;
  if (button === BUTTON.BUMPER_RIGHT) return at >= 0 && at < HOME_PAGES.length - 1 ? HOME_PAGES[at + 1] : undefined;
  return undefined;
}

// Screen one's row, from the approved board (1920 x 1080) in viewport units, so the TV's 1348 x 758 gets the board's
// proportions: the focused tile 29% of the height (about 219 px on the TV), the others 25%, sitting 2.6% above the
// footer (28 px on the board). Games are portrait (2:3), consoles landscape (16:9). The focused tile lifts 10 px on the
// board (7 px on the TV); the others are dimmed to 82%.
// 3.3.11 (TV: screen two's tab names were cut off by the footer) ended screen one 100 px above the bottom and measured
// the row from there, which put the row 212 px above the bottom on the TV (it was meant to be 112): too high.
// 3.3.12: the row is back where 3.3.10 had it, at 3.3.10's size (2.6% above the 42 px footer, measured from the bottom of
// the screen), and screen one ends only HOME_SCREEN_CUT_PX above the bottom: screen two's 58 px tab row then sits with its
// middle on the footer band's middle, so the Favorites / Achievements / Club names show inside the footer band instead
// of being cut off.
export const HOME_ROW = {
  // 3.4.19 (W12): a focused tile keeps its size (the shared cover-focus rule lifts and scales it).
  gameFocusedVh: 25.2, gameVh: 25.2, consoleFocusedVh: 17.7, consoleVh: 17.7,
  gapVw: 1.15, insetVw: 3.33, aboveFooterVh: 2.6, footerPx: 42, tabsPx: 58, liftPx: 7, dim: 0.82,
  // 3.3.15 (Home review P9): the focused tile also draws a 4 px crimson bar along its bottom edge (the board's focus,
  // HomeAchievementsV2 / HomeClubV2). P7: the Consoles page's recently played tiles are one size, 34% of the height.
  focusBarPx: 4, twoTileVh: 34,
} as const;
// Screen one's height is the screen less this: half the footer band and half screen two's tab row (50 px on the TV).
export const HOME_SCREEN_CUT_PX = Math.round(HOME_ROW.footerPx / 2 + HOME_ROW.tabsPx / 2);
// The row's bottom inside screen one (whose bottom is HOME_SCREEN_CUT_PX above the screen's): the footer and the 2.6% gap,
// from the bottom of the screen.
// 3.3.13: the cut is a CSS variable (HOME_CUT_CSS) that Core UI measures on the TV (coreChromeState.ts, homeCutFor), so
// the tab names sit on the footer's hint line; HOME_SCREEN_CUT_PX is its starting value. The row's distance from the
// screen's bottom does not depend on the cut.
export const HOME_CUT_CSS = `var(--core-home-cut, ${HOME_SCREEN_CUT_PX}px)`;
export const HOME_ROW_BOTTOM_CSS = `calc(${HOME_ROW.footerPx}px - ${HOME_CUT_CSS} + ${HOME_ROW.aboveFooterVh}vh)`;

// Px at a viewport, for the docs and tests (the CSS uses the vh/vw values directly).
export function rowSizes(width: number, height: number) {
  const vh = (n: number) => Math.round(n * height / 100), vw = (n: number) => Math.round(n * width / 100);
  const portrait = (h: number) => ({ width: Math.round(h * 2 / 3), height: h });
  const landscape = (h: number) => ({ width: Math.round(h * 16 / 9), height: h });
  return {
    game: portrait(vh(HOME_ROW.gameVh)), gameFocused: portrait(vh(HOME_ROW.gameFocusedVh)),
    console: landscape(vh(HOME_ROW.consoleVh)), consoleFocused: landscape(vh(HOME_ROW.consoleFocusedVh)),
    gap: vw(HOME_ROW.gapVw), inset: vw(HOME_ROW.insetVw), bottom: HOME_ROW.footerPx + vh(HOME_ROW.aboveFooterVh),
  };
}

// The recent games Steam hands its Home row: the `games` list of the carousel in the recents section's output (or its
// own props), as app ids. Steam's sentinel 0 and anything not a positive integer are dropped; duplicates once. Undefined
// when no such list is found (then Steam's own row stays).
export function recentGamesIn(tree: unknown, props?: any, depth = 0): number[] | undefined {
  const clean = (list: unknown[]) => [...new Set(list.map(Number).filter(id => Number.isInteger(id) && id > 0))].slice(0, 40);
  if (props && Array.isArray(props.games)) return clean(props.games);
  if (!tree || depth > 24) return undefined;
  if (Array.isArray(tree)) {
    for (const node of tree) { const found = recentGamesIn(node, undefined, depth + 1); if (found) return found; }
    return undefined;
  }
  const own = (tree as any)?.props;
  if (!own || typeof own !== "object") return undefined;
  if (Array.isArray(own.games) && (typeof own.onItemFocus === "function" || "showFeaturedItem" in own || "refOnItemFocus" in own)) return clean(own.games);
  for (const key of ["children", "native"]) {
    const found = recentGamesIn(own[key], undefined, depth + 1);
    if (found) return found;
  }
  return undefined;
}

// ---- 3.3.10 additions (approved after the boards) ----

// The full-screen art follows focus only once it has rested on a tile for HERO_DELAY_MS, then crossfades over
// HERO_FADE_MS; the art of the tiles HERO_PRELOAD either side is loaded ahead.
export const HERO_DELAY_MS = 150;
export const HERO_FADE_MS = 250;
export const HERO_PRELOAD = 2;
export function neighbours(index: number, length: number, reach = HERO_PRELOAD): number[] {
  const out: number[] = [];
  for (let step = 1; step <= reach; step++) for (const at of [index + step, index - step]) if (at >= 0 && at < length) out.push(at);
  return out;
}

// Back to screen one from screen two: B anywhere there, or up from its top row (Home's tab row; the Consoles page's
// games). On screen one B stays Steam's.
export const BUTTON_CANCEL = 2;
export const BUTTON_UP = 9;
export function backToScreenOne(button: unknown, where: { inTwo: boolean; inTopRow: boolean }): boolean {
  if (!where.inTwo) return false;
  return button === BUTTON_CANCEL || (button === BUTTON_UP && where.inTopRow);
}

// The club's current Game of the Week and Game of the Month, when owned, lead the Consoles row (at most those two, in
// that order; nothing when neither is owned). Tags in the pick's colour.
export const CONSOLE_PICK_EVENTS = ["gotw", "gotm"] as const;
export const CONSOLE_PICK_TONES: Record<(typeof CONSOLE_PICK_EVENTS)[number], string> = { gotw: "#8F7CB0", gotm: "#B07A84" };
export type ConsolePick = { event: (typeof CONSOLE_PICK_EVENTS)[number]; label: string; title: string; appId: number; tone: string };
export function consolePicks<P extends { label?: string; title?: string }>(picks: P[] | undefined, eventOf: (pick: P) => string | null,
  match: (pick: P) => { appId: number } | null, ended: (pick: P) => boolean = () => false): ConsolePick[] {
  const out: ConsolePick[] = [];
  for (const event of CONSOLE_PICK_EVENTS) {
    const pick = (Array.isArray(picks) ? picks : []).find(item => { try { return eventOf(item) === event && !ended(item); } catch { return false; } });
    if (!pick) continue;
    let found: { appId: number } | null = null;
    try { found = match(pick); } catch { found = null; }
    if (!found || !(found.appId > 0) || out.some(item => item.appId === found!.appId)) continue;
    out.push({ event, label: String(pick.label ?? ""), title: String(pick.title ?? ""), appId: found.appId, tone: CONSOLE_PICK_TONES[event] });
  }
  return out;
}

// The user's Library icon set (index.tsx hands it in through coreHome.setCoreHomeIcons): a console tile without
// ColorGrade art falls back to its icon.
let iconSource: () => any = () => undefined;
export function setHomeIconSource(source: () => any) { iconSource = source; }
export const homeIconSet = () => { try { return iconSource(); } catch { return undefined; } };

// 3.3.11: the Home row holds games only. Steam's app types: 1 game, 8 demo, 32 mod are kept; tools (SteamVR, the
// Proton runtimes), applications, videos, music and the rest go. A non-Steam shortcut has no type of its own, so a
// launcher, an emulator front end or another app is told by its name (the list below, whole words, any case). VR
// games are games (Beat Saber stays). An app without an overview is kept: Steam handed it to the row.
export const HOME_GAME_TYPES = new Set([1, 8, 32]);
export const HOME_SHORTCUT_TYPE = 1073741824;
export const HOME_NOT_GAMES = [
  "steamvr", "steam link", "steamworks common redistributables", "proton", "steam linux runtime",
  "playnite", "ea app", "ea desktop", "origin", "ubisoft connect", "uplay", "epic games launcher", "epic games", "battle.net", "gog galaxy",
  "xbox", "xbox app", "microsoft store", "amazon games", "itch", "heroic", "lutris", "launchbox", "big box", "es-de", "emulationstation",
  "retroarch", "retrodeck", "emudeck", "steam rom manager", "pegasus", "dolphin", "pcsx2", "rpcs3", "duckstation", "ppsspp", "cemu", "yuzu",
  "ryujinx", "citra", "azahar", "xemu", "xenia", "melonds", "mgba", "vita3k", "eden", "citron", "shadps4", "flycast", "redream",
  "moonlight", "chiaki", "parsec", "sunshine", "chrome", "google chrome", "firefox", "microsoft edge", "edge", "kodi", "plex", "jellyfin",
  "spotify", "discord", "youtube", "netflix", "twitch", "obs studio", "decky", "playhub", "core", "gaming mode", "desktop", "explorer",
] as const;
const notGameNames = new Set<string>(HOME_NOT_GAMES);
const plainName = (value: unknown) => String(value ?? "").toLowerCase().replace(/[™®©]/g, "").replace(/[^a-z0-9.+\- ]+/g, " ").replace(/\s+/g, " ").trim();
export function isHomeGame(overview: any): boolean {
  if (!overview || typeof overview !== "object") return true;
  const type = Number(overview.app_type ?? overview.eAppType);
  const name = plainName(overview.display_name ?? overview.localized_name ?? overview.strDisplayName ?? overview.name);
  if (type === HOME_SHORTCUT_TYPE || (!Number.isFinite(type) && Number(overview.appid) >= 0x80000000)) return !notGameNames.has(name);
  if (Number.isFinite(type) && type > 0) return HOME_GAME_TYPES.has(type);
  return !notGameNames.has(name);
}
export function homeGames(appids: number[], overviewOf: (appid: number) => any): number[] {
  return appids.filter(appid => { let overview: any; try { overview = overviewOf(appid); } catch { overview = undefined; } return isHomeGame(overview); });
}
