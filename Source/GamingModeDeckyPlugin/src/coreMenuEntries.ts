// Eternal Core: which entries Core adds to the Steam menu (Core UI phase 1, docs/eternal/CORE-UI.md).
//
// Awesome Mix (the Eternal-Mix Decky plugin, folder and name "Awesome Mix") gets a Steam menu entry that opens
// its full-screen YouTube Music page, only while Decky has the plugin loaded. Digital stores, which this entry
// replaced, was retired with the store integrations in Mark IV (docs/eternal/STEAM-ONLY.md).
//
// Pure on purpose (no imports): tests/coreUi.test.mjs checks the swap with and without the plugin.

export type CoreMenuEntry = { id: string; label: string; route: string; order: number; hide?: (item: any, items?: any[]) => boolean; after?: (item: any) => boolean };

export const AWESOME_MIX_PLUGIN = "Awesome Mix";
// Registered by Awesome Mix itself (Eternal-Mix src/index.tsx, YOUTUBE_MUSIC_BIG_PICTURE_ROUTE).
export const AWESOME_MIX_ROUTE = "/awesome-mix/youtube-music-big-picture";
// The product name; the same in every language.
export const AWESOME_MIX_ENTRY: CoreMenuEntry = { id: "awesome-mix", label: AWESOME_MIX_PLUGIN, route: AWESOME_MIX_ROUTE, order: 15 };
// The entry this replaces (StoreDigitalPortal registered it until Core UI phase 1).
export const RETIRED_MENU_ENTRIES = ["store-digital"];

type PluginLike = string | { name?: unknown } | null | undefined;
type DeckyPublicState = { plugins?: PluginLike[]; installedPlugins?: PluginLike[]; disabledPlugins?: PluginLike[] } | null | undefined;

const nameOf = (plugin: PluginLike) => String(typeof plugin === "string" ? plugin : plugin?.name ?? "").trim().toLowerCase();

// Loaded plugins count (their routes exist). Only a loader that does not list loaded plugins falls back to
// installed plugins that are not disabled.
export function awesomeMixInstalled(state: DeckyPublicState): boolean {
  try {
    const wanted = AWESOME_MIX_PLUGIN.toLowerCase();
    if (Array.isArray(state?.plugins)) return state!.plugins!.some(plugin => nameOf(plugin) === wanted);
    const disabled = new Set((Array.isArray(state?.disabledPlugins) ? state!.disabledPlugins! : []).map(nameOf));
    const installed = Array.isArray(state?.installedPlugins) ? state!.installedPlugins! : [];
    return installed.some(plugin => nameOf(plugin) === wanted && !disabled.has(wanted));
  } catch { return false; }
}

// `coreUi`: Core UI is on, so Steam's Friends & Chat entry is left out (HIDE_FRIENDS_ENTRY, below).
// `game` (3.3.17): a game is running, so "Walkthrough on YouTube" sits right under its row (walkthroughMenuEntry).
export function coreSteamMenuEntries(state: DeckyPublicState, coreUi = false, game?: RunningGame): CoreMenuEntry[] {
  const walkthrough = game ? walkthroughMenuEntry(game) : undefined;
  return [...(awesomeMixInstalled(state) ? [AWESOME_MIX_ENTRY] : []), ...(walkthrough ? [walkthrough] : []), ...(coreUi ? [HIDE_FRIENDS_ENTRY] : [])];
}

// 3.3.17 (Vonn's decision): "Walkthrough on YouTube" in Steam's in-game menu. Steam's Guides page cannot hold a button
// the controller reaches, so the entry is a Steam menu row of its own, right under the running game's row (the row that
// opens the game's Guides, Achievements and controls; Steam keys it by the game's app id). It exists only while a game
// runs. Its route is never a page: coreWalkthroughMenu.ts sees the navigation in whichever window made it (Big Picture's
// or the game overlay's, whose router Decky's routes do not reach), opens the YouTube search and steps back.
export const WALKTHROUGH_MENU_ROUTE = "/core/walkthrough";
export type RunningGame = { appId: number; label: string };
export function walkthroughMenuEntry(game: RunningGame): CoreMenuEntry | undefined {
  const appId = Number(game?.appId);
  const label = String(game?.label ?? "").trim();
  if (!Number.isInteger(appId) || appId <= 0 || !label) return undefined;
  const key = String(appId);
  return { id: `core-walkthrough-${key}`, label, route: WALKTHROUGH_MENU_ROUTE, order: 16, after: (item: any) => String(item?.key ?? "") === key };
}

// 3.3.11: Steam's "Friends & Chat" entry is hidden from the Steam menu while Core UI is on. The entry is left out of
// the menu's item list before React renders it (StoreDigitalMenuRegistry.ts), so focus runs from the entry above it to
// the one below with no gap. An entry that matches nothing stays.
// 3.3.13 (TV, with Discord 1.0.5 too: Friends & Chat still shown): 3.3.11 matched only a route or React key naming friends
// or chat, and only on items with a route. Steam's Friends & Chat opens the friends window rather than a route, so it
// matched nothing. It is now told, in this order, by:
//   1. its route or React key (friends / chat), as before;
//   2. what it does: an activation handler (onActivate, onClick, onSelected, onOKButton) whose source opens Steam's
//      friends list or chat (FRIENDS_ACTION);
//   3. its component: when it is not the component the other items share (Steam can draw it with its own wrapper, for the
//      unread count), that component's source naming the friends list or chat (FRIENDS_COMPONENT);
//   4. its label, compared with Steam's own localized "Friends & Chat" (LocalizationManager, FRIENDS_TOKENS), and the
//      English label as the last resort (this living room runs Steam in English).
// The registry ignores a hider that matches more than one item, so a wrong match can never empty the menu.
export const HIDDEN_MENU_ITEM = /(^|[/:_-])(friends?|chat)([/:_-]|$)/i;
export const FRIENDS_ACTION = /ShowFriends|OpenFriends|FriendsList|FriendsUI|ShowChat|OpenChat|ChatStore|FriendStore|friendslist|chatwindow/;
export const FRIENDS_COMPONENT = /#\w*Friends\w*|FriendsList|FriendStore|ChatStore|friendslist/;
export const FRIENDS_TOKENS = ["#MainMenu_Friends", "#MainMenu_FriendsAndChat", "#MainMenu_FriendsChat", "#Menu_FriendsAndChat", "#FriendsAndChat", "#Friends_FriendsAndChat", "#Friends_Title"];
export const FRIENDS_LABEL_EN = "friends & chat";
const HANDLERS = ["onActivate", "onClick", "onSelected", "onOKButton", "onOptionsButton"];
const norm = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const sourceOf = (value: unknown) => { try { return typeof value === "function" ? Function.prototype.toString.call(value) : ""; } catch { return ""; } };
const componentOf = (type: any) => typeof type === "function" ? type : typeof type?.type === "function" ? type.type : typeof type?.render === "function" ? type.render : undefined;

// Steam's localized "Friends & Chat" labels this client knows (a token Steam lacks answers itself or nothing).
export function friendsLabels(host: any = typeof window === "undefined" ? undefined : window): Set<string> {
  const out = new Set<string>([FRIENDS_LABEL_EN]);
  for (const token of FRIENDS_TOKENS) {
    try {
      const manager = host?.LocalizationManager;
      const text = typeof manager?.LocalizeString === "function" ? manager.LocalizeString(token) : typeof host?.LocalizeString === "function" ? host.LocalizeString(token) : undefined;
      if (typeof text === "string" && text && text !== token && !text.startsWith("#")) out.add(norm(text));
    } catch { /* Next token. */ }
  }
  return out;
}

// The component most items in the list share (Steam's menu item), so a shared component is never judged by its source.
function sharedComponent(items: any[] | undefined): unknown {
  if (!Array.isArray(items)) return undefined;
  const counts = new Map<unknown, number>();
  for (const item of items) if (item?.type) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
  let best: unknown, most = 1;
  for (const [type, count] of counts) if (count > most) { best = type; most = count; }
  return best;
}

export function friendsMenuReason(item: any, items?: any[], labels?: Set<string>): string | undefined {
  try {
    const key = String(item?.key ?? "");
    if (key.startsWith("necro-menu:")) return undefined;
    const props = item?.props ?? {};
    const route = String(props.route ?? "");
    if (HIDDEN_MENU_ITEM.test(route)) return "route";
    if (HIDDEN_MENU_ITEM.test(key)) return "key";
    for (const name of HANDLERS) if (FRIENDS_ACTION.test(sourceOf(props[name]))) return "action";
    const shared = sharedComponent(items);
    if (shared !== undefined && item?.type !== shared && FRIENDS_COMPONENT.test(sourceOf(componentOf(item?.type)))) return "component";
    const label = typeof props.label === "string" ? norm(props.label) : "";
    if (label && (labels ?? friendsLabels()).has(label)) return "label";
  } catch { /* Not Friends & Chat. */ }
  return undefined;
}

export function isFriendsMenuItem(item: any, items?: any[]): boolean {
  return friendsMenuReason(item, items) !== undefined;
}

// The registry entry that adds no item and leaves Friends & Chat out.
export const HIDE_FRIENDS_ENTRY: CoreMenuEntry = { id: "core-hide-friends", label: "", route: "", order: 0, hide: isFriendsMenuItem };
