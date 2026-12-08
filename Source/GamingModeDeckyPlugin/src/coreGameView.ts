// Eternal Core 3.3.12 (second pass): the game view's structure, Steam games and The Collector's ROMs alike
// (docs/eternal/CORE-UI.md, "3.3.12: the game view, second pass"; the approved board_game_steam / board_game_rom).
// Pure: the React glue is coreGamePage.tsx.
//
// Screen two reads the same on both pages: Activity, Your Stuff, Community, Game Info, Mods. Steam's own tabs already
// carry the first four names (Steam's words, in Steam's language); Mods is Forge's tab. Core adds the How long to beat
// card to Activity and to Game Info, and the Favorite star to the play bar. A ROM page is The Collector's own panel: its
// tabs map onto the same five (ROM_TAB_PLAN), which The Collector has to adopt (CORE-UI.md lists the change); Core adds
// its How long to beat card through The Collector's game page registry (window.__eternalGamePage).

export const GAME_VIEW_TABS = ["Activity", "Your Stuff", "Community", "Game Info", "Mods"] as const;
export type GameViewTab = typeof GAME_VIEW_TABS[number];

// Where each part of a ROM page goes on the five tabs. Nothing is dropped: every part The Collector shows today has a
// place. `from` is The Collector's tab (or pane) today.
export const ROM_TAB_PLAN: Array<{ part: string; from: string; to: GameViewTab }> = [
  { part: "Overview cards: RetroAchievements, Save sync, registered cards (Forge's Mods card, Core's How long to beat)", from: "Overview", to: "Activity" },
  { part: "Play history (last played, play time) and recent RetroAchievements unlocks", from: "Overview / Achievements", to: "Activity" },
  { part: "RetroAchievements list (all achievements, progress)", from: "Achievements", to: "Activity" },
  { part: "Save slots, save sync status and conflicts, savestates", from: "Saves", to: "Your Stuff" },
  { part: "Screenshots, videos and other media", from: "Media", to: "Your Stuff" },
  { part: "Installed content (game content section)", from: "Overview", to: "Your Stuff" },
  { part: "Play Retro Games Club and RetroAchievements leaderboards", from: "(Home's Club tab; RA leaderboards not shown yet)", to: "Community" },
  { part: "Details (genres, release, developer, region, file, versions), How long to beat", from: "Details", to: "Game Info" },
  { part: "BIOS status and files, emulator and core", from: "BIOS", to: "Game Info" },
  { part: "Mods (Forge's tab through window.__eternalGamePage)", from: "Mods (Forge)", to: "Mods" },
];

// The Collector's built-in tab ids onto the five.
export const ROM_TAB_ID_MAP: Record<string, GameViewTab> = {
  info: "Activity", achievements: "Activity", saves: "Your Stuff", media: "Your Stuff", details: "Game Info", bios: "Game Info",
  "ext:forge.mods": "Mods",
};

// The app a game page shows, from Steam's route ("/library/app/<id>", with or without "/routes").
export function appIdFromPath(path: unknown): number {
  const match = /\/library\/app\/(\d+)(?:\/|$|\?)/.exec(String(path ?? ""));
  const id = match ? Number(match[1]) : 0;
  return id > 0 ? id : 0;
}

// The app id an element tree is drawn for: the first `overview.appid` (or `appid` next to an overview or details)
// found in props, a few levels deep. Never follows more than `budget` objects.
export function overviewAppId(node: any, depth = 5, budget = { left: 400 }): number {
  if (!node || typeof node !== "object" || depth < 0 || budget.left-- <= 0) return 0;
  try {
    const props = node.props ?? node;
    const fromOverview = Number(props?.overview?.appid);
    if (fromOverview > 0) return fromOverview;
    if ((props?.overview || props?.details) && Number(props?.appid) > 0) return Number(props.appid);
    for (const key of ["children", "content", "overview"]) {
      const child = props?.[key];
      const list = Array.isArray(child) ? child.slice(0, 20) : [child];
      for (const item of list) { const id = overviewAppId(item, depth - 1, budget); if (id) return id; }
    }
  } catch { /* A hostile prop: nothing here. */ }
  return 0;
}

export type SteamTab = { id?: string; key?: string; title?: unknown; content?: unknown; [key: string]: unknown };

const tabText = (tab: SteamTab) => `${String(tab?.id ?? tab?.key ?? "")} ${typeof tab?.title === "string" ? tab.title : ""}`;
export const isModsTab = (tab: SteamTab) => /forge|\bmods?\b/i.test(tabText(tab));

// Whether a tabbed page's tabs are a game page's (screen two): at least three tabs, and the tab contents are drawn for
// an app (overview / details props) or the route is a game page.
export function isGameTabs(tabs: unknown, routeAppId: number): tabs is SteamTab[] {
  if (!Array.isArray(tabs) || tabs.length < 3 || tabs.length > 12) return false;
  if (!tabs.every(tab => tab && typeof tab === "object" && "content" in tab)) return false;
  return routeAppId > 0 || tabs.some(tab => overviewAppId((tab as SteamTab).content) > 0);
}

// Game Info: Steam's tab named for info (its id or English title), else the last of Steam's own tabs (Mods excluded).
export function gameInfoTabIndex(tabs: SteamTab[]): number {
  const named = tabs.findIndex(tab => !isModsTab(tab) && /info|details/i.test(tabText(tab)));
  if (named >= 0) return named;
  for (let i = tabs.length - 1; i >= 0; i--) if (!isModsTab(tabs[i])) return i;
  return -1;
}

// The tabs with Core's cards in: `activity` goes first in the first tab (Activity), `info` last in Game Info. A tab that
// already holds Core's card (its key) is left as it is. Undefined when nothing changes.
export function planGameTabs(tabs: SteamTab[], wrap: { activity?: (content: unknown) => unknown; info?: (content: unknown) => unknown }): SteamTab[] | undefined {
  if (!Array.isArray(tabs) || !tabs.length) return undefined;
  const out = tabs.slice();
  let changed = false;
  const first = tabs.findIndex(tab => !isModsTab(tab));
  if (first >= 0 && wrap.activity) { out[first] = { ...out[first], content: wrap.activity(out[first].content) }; changed = true; }
  const info = gameInfoTabIndex(tabs);
  if (info >= 0 && info !== first && wrap.info) { out[info] = { ...out[info], content: wrap.info(out[info].content) }; changed = true; }
  return changed ? out : undefined;
}

// ---- The play bar: Steam's component that draws the AppButtons row ----

// A function's source, or "" (a hostile toString).
export function sourceOf(fn: unknown): string {
  try { return typeof fn === "function" ? Function.prototype.toString.call(fn) : ""; } catch { return ""; }
}

const MEMO = Symbol.for("react.memo");
export function isMemo(value: any): boolean {
  try { return !!value && typeof value === "object" && value.$$typeof === MEMO && typeof value.type === "function"; } catch { return false; }
}

// Steam's play section component reads its class map by key, so its minified source names "AppButtons" (the row of
// icon buttons) and the play section's own keys.
// 3.3.15 (game pages review G2: no star on Steam pages, and no note: the hook never ran on this Steam build): the play
// section's component may name only its own container (PlaySection) and hand the row of icon buttons to a child, or
// name the row and the stats (GameStatsSection, StatusAndStats) without the container. Any of these is the play bar.
export function isPlayBarSource(src: string): boolean {
  const row = src.includes("AppButtons"), section = src.includes("PlaySection");
  return (row && (src.includes("ActionRow") || src.includes("ActionButtonAndStatusPanel") || section || src.includes("GameStatsSection") || src.includes("StatusAndStats")))
    || (section && (src.includes("ActionRow") || src.includes("ActionButtonAndStatusPanel") || src.includes("StatusAndStats")));
}

// 3.3.15: React's forwardRef objects (Steam wraps some components in one, alone or inside a memo).
const FORWARD_REF = Symbol.for("react.forward_ref");
export function isForwardRef(value: any): boolean {
  try { return !!value && typeof value === "object" && value.$$typeof === FORWARD_REF && typeof value.render === "function"; } catch { return false; }
}
// The function that draws a memo or a forwardRef (a memo of a forwardRef included), or undefined.
export function drawFunction(value: any): any {
  if (isMemo(value)) return value.type;
  if (isForwardRef(value)) return value.render;
  try { if (value && value.$$typeof === MEMO && isForwardRef(value.type)) return value.type.render; } catch { /* Not readable. */ }
  return undefined;
}
// Swaps the drawing function of a forwardRef (or a memo of one) for build(original), once per load.
export function wrapForwardRef(value: any, build: (original: (...args: any[]) => any) => (...args: any[]) => any): boolean {
  let holder: any;
  try { holder = isForwardRef(value) ? value : value?.$$typeof === MEMO && isForwardRef(value.type) ? value.type : undefined; } catch { holder = undefined; }
  if (!holder) return false;
  try {
    const current = holder.render;
    const original = current[CORE_WRAPPED] ?? current;
    const wrapped: any = build(original);
    wrapped[CORE_WRAPPED] = original;
    holder.render = wrapped;
    return holder.render === wrapped;
  } catch { return false; }
}
export function unwrapForwardRef(value: any): boolean {
  try {
    const holder = isForwardRef(value) ? value : value?.$$typeof === MEMO && isForwardRef(value.type) ? value.type : undefined;
    const original = holder?.render?.[CORE_WRAPPED];
    if (typeof original !== "function") return false;
    holder.render = original;
    return true;
  } catch { return false; }
}

// Core's wrapper marker: its value is the component it wraps (so a reload wraps the original, not Core's old wrapper).
export const CORE_WRAPPED = Symbol.for("core.gameView.original");

// Swaps a memo's inner component for build(original), once per load. Another plugin's wrapper (Forge's tabbed page)
// stays inside: Core wraps whatever is there, unless it is Core's own.
export function wrapMemo(memo: any, build: (original: (...args: any[]) => any) => (...args: any[]) => any): boolean {
  if (!isMemo(memo)) return false;
  try {
    const current = memo.type;
    const original = current[CORE_WRAPPED] ?? current;
    const wrapped: any = build(original);
    wrapped[CORE_WRAPPED] = original;
    for (const key of ["displayName", "defaultProps", "propTypes"]) if (original[key] !== undefined) wrapped[key] = original[key];
    memo.type = wrapped;
    return memo.type === wrapped;
  } catch { return false; }
}

// Undo: only while Core's wrapper is still the memo's type (another plugin may have wrapped it since: then Core's
// wrapper stays and passes everything through once Core has unloaded).
export function unwrapMemo(memo: any): boolean {
  try {
    const original = memo?.type?.[CORE_WRAPPED];
    if (typeof original !== "function") return false;
    memo.type = original;
    return true;
  } catch { return false; }
}

// Whether an element's className holds one of `names` as a whole class.
export function hasClassName(node: any, names: string[]): boolean {
  const value = node?.props?.className;
  if (typeof value !== "string" || !value) return false;
  const tokens = value.split(/\s+/);
  return names.some(name => tokens.includes(name));
}

// The first element below `tree` (props.children only, depth first) that `match` accepts.
export function findElement(tree: any, match: (node: any) => boolean, budget = { left: 3000 }): any {
  if (!tree || typeof tree !== "object" || budget.left-- <= 0) return undefined;
  if (Array.isArray(tree)) {
    for (const item of tree) { const hit = findElement(item, match, budget); if (hit) return hit; }
    return undefined;
  }
  try { if (match(tree)) return tree; } catch { /* Not this one. */ }
  return findElement(tree.props?.children, match, budget);
}

// Appends `element` to the AppButtons row in a rendered play section (in place: the tree is this render's own). False
// when the row is not in this render or already holds an element with that key.
export function appendToRow(tree: any, classNames: string[], element: any): boolean {
  if (!classNames.length || !element) return false;
  const row = findElement(tree, node => hasClassName(node, classNames));
  if (!row?.props) return false;
  const children = row.props.children;
  const list = Array.isArray(children) ? children : children === undefined || children === null ? [] : [children];
  if (list.some((child: any) => child?.key != null && child.key === element.key)) return false;
  try { row.props.children = [...list, element]; return true; } catch { return false; }
}

// 3.3.14 (TV: the Favorite star could not be reached with the controller; on Steam's page it was not drawn at all in
// the snapshot): the star goes FIRST in the AppButtons row (Steam's gamepad navigation follows the tree's order, not
// CSS order, so 3.3.13's "order: -1" drew it first but reached it last), and the row is looked for below the play
// section's own output too: on this client the row is drawn by a child component, so appendToRow never found it.
// Answers "placed", "present" (already there), "deferred" (handed to a child component that draws the row) or "missing".
const rowSlot: { classNames: string[]; element: any } = { classNames: [], element: undefined };
const childWrappers = new WeakMap<any, any>();
export const CORE_ROW_CHILD = Symbol.for("core.gameView.rowChild");
export function prependToRow(tree: any, classNames: string[], element: any): "placed" | "present" | "missing" {
  if (!classNames.length || !element) return "missing";
  const row = findElement(tree, node => hasClassName(node, classNames));
  if (!row?.props) return "missing";
  const children = row.props.children;
  const list = Array.isArray(children) ? children : children === undefined || children === null ? [] : [children];
  if (list.some((child: any) => child?.key != null && child.key === element.key)) return "present";
  try { row.props.children = [element, ...list]; return "placed"; } catch { return "missing"; }
}
function childWrapper(original: (...args: any[]) => any): any {
  let wrapper = childWrappers.get(original);
  if (wrapper) return wrapper;
  wrapper = function CoreRowChild(this: any, props: any, ...rest: any[]) {
    const out = original.call(this, props, ...rest);
    try { if (rowSlot.element) prependToRow(out, rowSlot.classNames, rowSlot.element); } catch { /* Steam's row as it is. */ }
    return out;
  };
  wrapper[CORE_ROW_CHILD] = original;
  for (const key of ["displayName", "defaultProps"]) { try { if (original[key as keyof typeof original] !== undefined) wrapper[key] = (original as any)[key]; } catch { /* Not copied. */ } }
  childWrappers.set(original, wrapper);
  return wrapper;
}
export function placeInRow(tree: any, classNames: string[], element: any): "placed" | "present" | "deferred" | "missing" {
  const direct = prependToRow(tree, classNames, element);
  if (direct !== "missing") return direct;
  rowSlot.classNames = classNames; rowSlot.element = element;
  // Function components in this render's output (never class components): each is drawn through one wrapper per
  // component (the same wrapper every render, so React keeps the subtree), which places the star in its own output.
  let deferred = false;
  const budget = { left: 400 };
  const visit = (node: any) => {
    if (!node || typeof node !== "object" || budget.left-- <= 0) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    const type = node.type;
    if (typeof type === "function" && !type.prototype?.isReactComponent) {
      try { node.type = type[CORE_ROW_CHILD] ? type : childWrapper(type); deferred = true; } catch { /* Left alone. */ }
    } else if (isMemo(type) && !type.type[CORE_ROW_CHILD] && !type.type.prototype?.isReactComponent) {
      try { type.type = childWrapper(type.type); deferred = true; } catch { /* Left alone. */ }
    } else if (isMemo(type)) deferred = true;
    visit(node.props?.children);
  };
  visit(tree);
  return deferred ? "deferred" : "missing";
}

// ---- Steam's Favorites ----

function appsIn(collection: any): any[] {
  for (const key of ["allApps", "visibleApps", "apps", "m_rgApps"]) {
    try {
      const value = collection?.[key];
      if (Array.isArray(value)) return value;
      if (value && typeof value.values === "function") return Array.from(value.values());
    } catch { /* Next shape. */ }
  }
  return [];
}

export function isFavoriteApp(collection: any, appid: number): boolean {
  if (!collection || !(appid > 0)) return false;
  try { if (typeof collection.apps?.has === "function" && collection.apps.has(appid)) return true; } catch { /* The list below. */ }
  return appsIn(collection).some(app => Number(typeof app === "number" ? app : app?.appid) === appid);
}

// Adds or removes the app from Steam's Favorites: the collection's own drag-and-drop interface (the one The Collector
// writes its collections with), else the store's favourite setter where the client has one. False when neither worked.
export function setFavoriteApp(store: any, collection: any, overview: any, favorite: boolean): boolean {
  const appid = Number(overview?.appid);
  if (!(appid > 0)) return false;
  try {
    const drag = collection?.AsDragDropCollection?.();
    const call = favorite ? drag?.AddApps : drag?.RemoveApps;
    if (typeof call === "function") { call.call(drag, [overview]); return true; }
  } catch { /* The setter below. */ }
  for (const name of ["SetAppsAsFavorite", "SetAppFavorite"]) {
    try {
      const fn = store?.[name];
      if (typeof fn === "function") { name === "SetAppsAsFavorite" ? fn.call(store, [appid], favorite) : fn.call(store, appid, favorite); return true; }
    } catch { /* Next. */ }
  }
  return false;
}

// 3.3.13: the play bar's layout, for The Collector's ROM play bar to follow exactly (window[Symbol.for("core.gameView")]
// .playbar). Steam's bar gets the same from coreUiStyles.ts (CORE_PLAYBAR; a test keeps the numbers equal). Order, left to
// right: Play, the stats line, then (pushed to the far right) the icons in `icons` order.
export const CORE_PLAYBAR_LAYOUT = Object.freeze({
  version: 1,
  // 3.4.19 (W19, game view parity): Play / Install locked to 126 x 42 with 4 px corners, gunmetal #23282E at rest, flat
  // crimson on focus with a 28 x 2.5 white line 4 px up inside; the stats are the same three, in this order, each with
  // its icon; the icons are the same three (no cloud: cloud sync lives in Your Stuff and Properties).
  play: Object.freeze({ minWidthPx: 126, maxWidthPx: 126, paddingXPx: 12, heightPx: 42, background: "#23282E", focusBackground: "#E0314A", color: "#FFFFFF", radiusPx: 4, fontPx: 18, fontWeight: 600,
    focusLine: Object.freeze({ widthPx: 28, heightPx: 2.5, bottomPx: 4, color: "#FFFFFF" }), focus: "3.4.19: gunmetal #23282E at rest, flat #E0314A focused with a short white 28 x 2.5 line 4 px up inside; no gradient, lift, outline or ring" }),
  stats: Object.freeze({ color: "#9AA4AE", fontPx: 14, gapPx: 24, items: Object.freeze(["lastPlayed", "playtime", "achievements"]),
    icons: Object.freeze({ lastPlayed: "calendar", playtime: "clock", achievements: "trophy" }), achievementsFormat: "{unlocked} / {total}", separator: "\u00B7", boxes: false }),
  icons: Object.freeze({ align: "end", sizePx: 48, glyphPx: 26, gapPx: 8, order: Object.freeze(["favorite", "controller", "settings"]), color: "#D6DCE4", focus: "3.4.15: the grey #4B545D fill and a short crimson 3 px line centred inside the bottom; no lift, no outline" }),
  gapPx: 28,
});

// 3.3.13 (item 20, from Forge .79): a component another plugin wrapped first. Core's marker and Forge's
// (Symbol.for("forge.tabbedPage.original")) are unwrapped in turn until neither is present, so a Steam tabbed page Forge
// wrapped before Core loaded is still recognised by its own source (TabRowTabs / activeTab).
export const WRAPPER_MARKERS = [Symbol.for("core.gameView.original"), Symbol.for("forge.tabbedPage.original")];
export function innermost(fn: any): any {
  let current = fn;
  for (let step = 0; step < 8 && current; step++) {
    let next: any;
    for (const marker of WRAPPER_MARKERS) { try { if (typeof current[marker] === "function") { next = current[marker]; break; } } catch { /* Not readable. */ } }
    if (!next || next === current) break;
    current = next;
  }
  return current;
}

// 3.3.13 (item 24): a YouTube walkthrough search for a game, opened in Steam's own browser (the overlay's in a game).
// Only the game's title (and, for a ROM, its platform) goes into the URL: never anything about the user.
export function walkthroughUrl(title: unknown, platform?: unknown): string | undefined {
  const clean = (value: unknown) => String(value ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const name = clean(title);
  if (!name) return undefined;
  const words = [name, clean(platform), "walkthrough"].filter(Boolean).join(" ");
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`;
}

// 3.3.15 (game pages review: "no visible difference between Steam games and ROMs"): the game view's look as one
// contract, so The Collector's ROM page matches Steam's page as Core draws it, measure for measure
// (window[Symbol.for("core.gameView")].style; docs/eternal/CORE-UI.md, "The game view contract"). Px at the TV's
// 1348 x 758. Steam's stacked stats (a small label over its value) are the standard for both pages (the user's
// decision, G16): `stats.layout` "stacked" supersedes playBar.statSeparator.
export const CORE_GAME_VIEW_STYLE = Object.freeze({
  version: 3,
  colors: Object.freeze({ black: "#000000", gunmetal: "#1A1D21", raised: "#2A2F36", raisedFocus: "#3A4048", crimson: "#E0314A", crimsonText: "#EA5A68", steel: "#D6DCE4", hint: "#9AA4AE", white: "#FFFFFF" }),
  // Core's three text sizes; one secondary grey (hint).
  text: Object.freeze({ large: 16, medium: 13.6, small: 12 }),
  page: Object.freeze({ marginXPx: 38, logoLeftPx: 38, logoMaxHeightPx: 120, logoAlign: "left bottom" }),
  tabs: Object.freeze({ fontPx: 12, fontWeight: 700, textTransform: "uppercase", letterSpacingPx: 0.5, lineHeightPx: 24, color: "#D6DCE4", activeColor: "#FFFFFF",
    // The open tab changes colour and gains the marker only (never its weight or size: no width jitter).
    // 3.4.15 (items 6, 10, 12: Vonn's rule for every tab row: one bar only, short, INSIDE the box): the marker sits inside
    // the tab's plate, bottomPx up from its bottom edge, exactly where the focus line is drawn, so a focused open tab
    // shows one line. `belowPx` is 0 (never under the plate) for readers of version 2.
    marker: Object.freeze({ widthPx: 28, heightPx: 3, belowPx: 0, inside: true, bottomPx: 4, color: "#E0314A", radiusPx: 999 }), paddingXPx: 16, gapPx: 0, align: "center", bumpers: "LB / RB switch tabs" }),
  stats: Object.freeze({ layout: "stacked", gapPx: 24, separator: "",
    label: Object.freeze({ fontPx: 12, fontWeight: 700, textTransform: "uppercase", letterSpacingPx: 0.5, lineHeightPx: 22, color: "#9AA4AE" }),
    value: Object.freeze({ fontPx: 16, fontWeight: 500, lineHeightPx: 20, color: "#D6DCE4" }) }),
  heading: Object.freeze({ fontPx: 12, fontWeight: 600, textTransform: "uppercase", letterSpacingEm: 0.14, color: "#D6DCE4", marginBottomPx: 10 }),
  // 3.4.10: Core's one focus standard (coreFocus.ts CORE_FOCUS; CORE-UI.md, "One focus standard (3.4.10)"), for The
  // Collector to draw its own focus from. `row`: list-like items (grey fill, the crimson bar inside the left edge, white
  // text); `under`: what cannot take a left bar (tabs, buttons in a row): the grey fill and a crimson line underneath;
  // `tile`: art. Never a lift, a glow, or an inset-shadow underline.
  // 3.4.15 (items 3, 12, 22, 23; "always choose the position that looks best"): the left bar for wide text rows only, in a
  // reserved gutter (`row.gutterPx`: text starts at least that far in); `under` is a SHORT line (lengthPx, centred) inside the
  // bottom of compact things (tabs, icon buttons, small buttons); `tile` has no ring (ringWidthPx 0): the same short line
  // inside the art's bottom edge (`tile.line`). Never an outline on a control inside a focused row.
  focus: Object.freeze({ fill: "#4B545D", bar: "#E0314A", text: "#FFFFFF",
    row: Object.freeze({ barWidthPx: 3, insetPx: 6, endPx: 8, gutterPx: 15 }), under: Object.freeze({ heightPx: 3, bottomPx: 4, lengthPx: 28 }),
    tile: Object.freeze({ ringGapPx: 0, ringWidthPx: 0, line: Object.freeze({ heightPx: 3, bottomPx: 4, lengthPx: 28 }) }) }),
  // A section or large panel (Activity's feed, Game Info): gunmetal, 8 px corners (3.4.6), no shadow; focused the standard's
  // row (3.4.10: the grey fill with the 3 px crimson bar on its left edge).
  // 3.4.15 (item 18, Vonn's decision: option B): no large gunmetal boxes. A panel is no box (transparent, no frame): its items
  // sit on the Starfield under the section heading (`heading`, small grey caps), and a panel never takes focus styling
  // (`focus.never`); only the item inside it does. `fieldFill`: a small input field keeps this subtle translucent fill.
  panel: Object.freeze({ background: "transparent", radiusPx: 8, shadow: "none", paddingPx: 16, fieldFill: "rgba(255,255,255,0.06)", focus: Object.freeze({ never: true, background: "transparent", insetBarPx: 0, barColor: "#E0314A", liftPx: 0 }) }),
  // A card (Activity's cards, Your stuff's tiles, Community): gunmetal, 8 px corners, no shadow; 3.4.10: focused the
  // standard's row too (grey, the crimson bar on its left, no lift, no bottom bar). Never an outline ring.
  // 3.4.15 (option B): an item card rests on the Starfield (no fill); focused it is the standard's grey plate.
  card: Object.freeze({ background: "transparent", radiusPx: 8, shadow: "none", gapPx: 20, focus: Object.freeze({ background: "#4B545D", liftPx: 0, insetBarPx: 3, bottomBarPx: 0, barColor: "#E0314A", outline: "none" }) }),
  // Progress (achievements): a gunmetal-on-raised track with a crimson fill, rounded ends.
  progress: Object.freeze({ heightPx: 6, track: "#2A2F36", fill: "#E0314A", radiusPx: 3 }),
  // A tag or chip: raised, 4 px corners, small text.
  chip: Object.freeze({ background: "#2A2F36", color: "#D6DCE4", fontPx: 12, heightPx: 22, paddingXPx: 8, radiusPx: 4 }),
  // Core's How long to beat card: first in Activity, last in Game Info, on both pages; nothing drawn (no empty card)
  // until there is data.
  hltb: Object.freeze({ activity: "first", info: "last", hideWhenEmpty: true }),
  // 3.3.15 (game pages photos, the "white hue"): screen two reads AMOLED black with Core's Starfield. Steam's blurred,
  // mirrored copy of the art behind the tabs (ImgBlurBackdrop) is not drawn on either page (Core's sheet hides it); any
  // blurred or art background a page draws of its own behind its tab content sits under this black scrim.
  backdrop: Object.freeze({ steamBlur: "hidden", scrim: "rgba(0,0,0,0.72)", page: "#000000", starfield: true }),
  // 3.3.15: a button on screen two (Store Page, DLC, ... ; "Scroll to top"): raised, square, steel; 3.4.10: focused the
  // standard's line underneath (the grey fill, a 3 px crimson line along its bottom), never a ring or a lift.
  button: Object.freeze({ background: "#2A2F36", color: "#D6DCE4", radiusPx: 9, shadow: "none", focus: Object.freeze({ background: "#4B545D", color: "#FFFFFF", bottomBarPx: 3, barColor: "#E0314A", outline: "none", liftPx: 0 }) }),
});

// 3.4.19 (W19, game view parity: Gemini's spec with the owner's decisions in QUEUE-3.4.15 W19): what makes a Steam game
// page and a ROM page look identical, for The Collector and Forge to follow (window[Symbol.for("core.gameView")].parity).
// Core applies the shell itself on both pages (top bar, tab row, footer, Play); the rest is each plugin's content.
// - topBar: shown on every tab of a game page, never hidden by scrolling.
// - tabs: no L1 / R1 keys on the row; the one marker is the open tab's 28 x 3 crimson line 4 px up inside its box (no
//   plate, no second line); the row is sticky at topInsetPx under the top bar on an opaque black backing.
// - heading: a section's heading is Title Case on the Starfield, Steam's 18 px / 500 white ("Post-Game Summary"); a
//   kicker (a small label over a group: ENHANCEMENTS, LIBRARY) stays grey caps.
// - rows: no outlines or boxes at rest; focused, the grey plate and the 3 px crimson bar in a gutter of their own.
// - footer: the dark fade behind the footer row only (the owner's approved exception to the no-gradient rule).
// - plumbing: words no main game tab may show (emulator, server and plugin names, file types, Windows paths); they
//   belong in Properties. The UI Tour's plumbing probe fails on them (coreUiChecks.ts PLUMBING_PATTERN).
export const CORE_GAME_PARITY = Object.freeze({
  version: 1,
  topBar: "always",
  tabs: Object.freeze({ keys: false, sticky: true, topInsetPx: 40, backing: "#000000", marker: Object.freeze({ widthPx: 28, heightPx: 3, bottomPx: 4, inside: true, color: "#E0314A" }), plate: false }),
  heading: Object.freeze({ textTransform: "none", case: "title", fontPx: 18, fontWeight: 500, color: "#FFFFFF" }),
  kicker: Object.freeze({ textTransform: "uppercase", fontPx: 12, fontWeight: 700, letterSpacingPx: 0.5, color: "#9AA4AE" }),
  rows: Object.freeze({ outline: "none", box: "none", focus: "row", gutterPx: 15 }),
  footer: Object.freeze({ fade: "linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.92) 45%, #000 100%)", only: "behind the footer row" }),
  plumbing: Object.freeze(["PCSX2", "RomM", "Forge", ".chd", ".pnach", "C:\\"]),
});

// 3.3.13: the same rule under the names The Collector (win.38) reads: window[Symbol.for("core.gameView")].playBar.
export const CORE_PLAY_BAR = Object.freeze({
  playMinWidth: CORE_PLAYBAR_LAYOUT.play.minWidthPx, playMaxWidth: CORE_PLAYBAR_LAYOUT.play.maxWidthPx, playHeight: CORE_PLAYBAR_LAYOUT.play.heightPx,
  statSeparator: CORE_PLAYBAR_LAYOUT.stats.separator, iconsAtEnd: CORE_PLAYBAR_LAYOUT.icons.align === "end",
});

// ---- 3.4.5: a non-Steam game's page (a shortcut Steam draws itself: an app, a ROM outside The Collector's page) ----

// Steam's shortcut ids (non-Steam games and apps) have the top bit set; Steam's app_type for a shortcut is 1 << 30.
export const SHORTCUT_APP_TYPE = 1073741824;
export const isShortcutApp = (appId: number, overview?: any) => appId >= 0x80000000 || overview?.app_type === SHORTCUT_APP_TYPE;

// The tabs Steam draws empty for a non-Steam game: Community has no hub, no guides, no reviews for a shortcut (the
// 3.4.4 tour: Nuvio's Community was a blank page). Dropped from a shortcut's tab row; a Steam game keeps every tab.
export const isCommunityTab = (tab: SteamTab) => /community|communaut|comunidad|comunit|gemeinschaft|сообществ|спільнот|社区|コミュニティ|커뮤니티|समुदाय/i.test(tabText(tab));
export function planShortcutTabs(tabs: SteamTab[]): SteamTab[] | undefined {
  if (!Array.isArray(tabs)) return undefined;
  const kept = tabs.filter(tab => !isCommunityTab(tab));
  // Never a page without tabs, and never a row of one Mods tab alone.
  return kept.length === tabs.length || !kept.some(tab => !isModsTab(tab)) ? undefined : kept;
}

// Core's activity summary for a non-Steam game: what Steam itself knows (last played, play time), so Activity is never
// just another plugin's card. Every line comes from the overview; nothing is made up. `notPlayed` when Steam has neither.
export type ShortcutActivityWords = { lastPlayed: string; playTime: string; notPlayed: string };
export function shortcutActivityLines(overview: any, words: ShortcutActivityWords, when: (epochSeconds: number) => string, hours: (minutes: number) => string): string[] {
  const out: string[] = [];
  const last = Number(overview?.rt_last_time_played ?? overview?.rt_last_time_locally_played ?? 0);
  const minutes = Number(overview?.minutes_playtime_forever ?? 0);
  if (Number.isFinite(last) && last > 86400) out.push(words.lastPlayed.replace("{when}", when(last)));
  if (Number.isFinite(minutes) && minutes > 0) out.push(words.playTime.replace("{hours}", hours(minutes)));
  return out.length ? out : [words.notPlayed];
}

// Steam's own notice under a shortcut's page ("Some detailed information on <name> is unavailable because it is a
// non-Steam game or mod…"): found by its words, in Steam's language. Steam's localization tokens whose key names a
// non-Steam game give the patterns (their %1$s / {name} placeholders match anything); English stays as the fallback.
export const NONSTEAM_NOTICE_EN = /is unavailable because it is a non-Steam game/i;
export function nonSteamNoticePatterns(tokens: Iterable<[string, unknown]> | undefined): RegExp[] {
  const out: RegExp[] = [NONSTEAM_NOTICE_EN];
  if (!tokens) return out;
  let looked = 0;
  for (const [key, value] of tokens) {
    if (++looked > 60000 || out.length > 6) break;
    if (typeof value !== "string" || !/non_?steam/i.test(String(key)) || !/disclaim|unavail|detail|limited/i.test(String(key)) || value.length < 24) continue;
    const parts = value.split(/%\d\$s|%s|\{\w+\}/).map(part => part.trim()).filter(part => part.length >= 12);
    const longest = parts.sort((a, b) => b.length - a.length)[0];
    if (longest) out.push(new RegExp(longest.slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "i"));
  }
  return out;
}

// ---- 3.4.23 (AC3; Vonn's decision 23:48, refined 01:21): Community holds Walkthrough & Guides ----
// The tab keeps its name and place (Activity · Your Stuff · Community · Game Info · Mods on both pages); on a Steam game's
// page its content is Core's Walkthrough & Guides pane instead of Steam's community hub. A row without a Community tab is
// left as it is (undefined); a tab whose content is already Core's is never wrapped twice (`isCore`).
export function planCommunityContent(tabs: SteamTab[], make: (community: SteamTab) => unknown, isCore: (content: unknown) => boolean = () => false): SteamTab[] | undefined {
  if (!Array.isArray(tabs)) return undefined;
  const at = tabs.findIndex(tab => tab && isCommunityTab(tab));
  if (at < 0 || isCore(tabs[at].content)) return undefined;
  const out = tabs.slice();
  out[at] = { ...tabs[at], content: make(tabs[at]) };
  return out;
}
// The guide rows the pane offers, by filter, from what Core can open (no guide list is fetched): Core's Walkthrough (a
// YouTube search for the game, openWalkthrough) for walkthroughs and for trophies and bosses, Steam's community guides
// for the game (its guides page, all of them or searched for checklists). Pure: the URLs carry only the game's title or id.
export type GuideFilter = "all" | "walkthroughs" | "trophies" | "checklists";
export const GUIDE_FILTERS: GuideFilter[] = ["all", "walkthroughs", "trophies", "checklists"];
export type GuideRow = { id: string; filter: Exclude<GuideFilter, "all">; kind: "youtube" | "steam"; url: string };
// 3.4.24 (AD3, joint list 6): `platform` is a ROM's console (The Collector's page, through core.gameView.WalkthroughGuides):
// it goes into the YouTube searches after the title, as openWalkthrough does, and a ROM has no Steam community guides.
export function guideRows(title: unknown, appId: unknown, platform?: unknown): GuideRow[] {
  const out: GuideRow[] = [];
  const clean = (value: unknown) => String(value ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const console = clean(platform).slice(0, 60);
  const youtube = (words: string) => { const name = clean(title); return name ? `https://www.youtube.com/results?search_query=${encodeURIComponent([name, console, words].filter(Boolean).join(" "))}` : undefined; };
  const steam = console ? undefined : steamGuidesUrl(appId);
  const push = (id: string, filter: GuideRow["filter"], kind: GuideRow["kind"], url: string | undefined) => { if (url) out.push({ id, filter, kind, url }); };
  push("walkthrough", "walkthroughs", "youtube", youtube("walkthrough"));
  push("steam-guides", "walkthroughs", "steam", steam);
  push("achievements", "trophies", "youtube", youtube("all achievements guide"));
  push("bosses", "trophies", "youtube", youtube("all bosses guide"));
  push("steam-checklists", "checklists", "steam", steam ? `${steam}?searchText=${encodeURIComponent("checklist")}` : undefined);
  return out;
}
// The filters shown: All, then only the ones with a row.
export const shownGuideFilters = (rows: GuideRow[]): GuideFilter[] => GUIDE_FILTERS.filter(filter => filter === "all" || rows.some(row => row.filter === filter));
// The Continue Walkthrough strip: Core remembers when the game's walkthrough was last opened (Core's Walkthrough keeps no
// progress of its own); never opened: "Start", else "Continue" with the day it was last opened.
export function walkthroughStripState(lastOpened: unknown, now: number): { state: "start" } | { state: "continue"; days: number } {
  const at = Number(lastOpened);
  if (!Number.isFinite(at) || at <= 0 || at > now + 60_000) return { state: "start" };
  return { state: "continue", days: Math.max(0, Math.floor((now - at) / 86_400_000)) };
}
// Steam's community guides for a game (its app id only goes into the URL).
export function steamGuidesUrl(appId: unknown): string | undefined {
  const id = Number(appId);
  return Number.isInteger(id) && id > 0 && id < 0x80000000 ? `https://steamcommunity.com/app/${id}/guides/` : undefined;
}
