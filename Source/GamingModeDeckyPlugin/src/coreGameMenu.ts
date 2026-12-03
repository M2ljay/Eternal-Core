// Eternal Core 3.3.11: Steam's own game context menu for Core's tiles (Home's row, Favorites, the Achievements rows,
// the Consoles row's club picks), the same menu a Library capsule opens with the Options button. Steam's menu component
// is found the way losslessProfiles.tsx finds it to add its entry (the module that names "().LibraryContextMenu"; the
// export in it that hands Steam's navigator to the menu), and shown with DFL's showContextMenu for the app's overview.
// Nothing found (another Steam build), no overview: Options does nothing, as before.
//
// 3.3.12 (TV: Start on a Favorites tile broke the whole UI; Decky named Playhub Metadata, "Cannot read properties of
// undefined (reading 'display_status')" in BuildManageSubmenu): the throw is Steam's own menu, in its render, reading the
// per-client record (display_status lives on each per_client_data entry) of the app it was handed. Playhub Metadata only
// shows on the stack because it wraps that render (its patch calls Steam's render outside its own try), so Decky blames
// it. Core handed the menu an overview Steam could not resolve a client record for. Now:
// - the menu opens only for an overview Steam's menu can read (gameMenuReady: a live overview with its per-client record,
//   the one the menu reads, present); otherwise Options does nothing and the reason is logged once;
// - the menu is rendered inside GameMenuBoundary, so any other throw in Steam's menu closes the menu and is logged,
//   never reaching Steam's root (the "error occurred while rendering" page).

import { SP_REACT as React, DFL } from "./decky";
import { coreNote } from "./coreNotes";

type Finder = (filter: (exported: any) => boolean) => any;
let menuComponent: any, looked = false;

// The menu component, looked up once. `find` and `values` are handed in by the tests.
export function steamGameMenu(find: Finder | undefined = (DFL as any)?.findModuleByExport, refresh = false): any {
  if (looked && !refresh) return menuComponent;
  looked = true;
  menuComponent = undefined;
  if (typeof find !== "function") return undefined;
  try {
    const module = find((exported: any) => { try { return !!exported?.toString && String(exported.toString()).includes("().LibraryContextMenu"); } catch { return false; } });
    // 3.3.14: the export that renders Steam's menu with the navigator (its source names both createElement and
    // "navigator:", as SteamGridDB's and HLTB's patches find it); a sibling that only names "navigator:" is the last
    // resort. 3.3.13 took the first sibling naming "navigator:", which need not be the Library's game menu.
    const values = Object.values(module ?? {}).filter((value: any) => typeof value === "function");
    const source = (value: any) => { try { return String(value.toString()); } catch { return ""; } };
    menuComponent = values.find((value: any) => source(value).includes("navigator:") && source(value).includes("createElement"))
      ?? values.find((value: any) => source(value).includes("navigator:"));
  } catch { menuComponent = undefined; }
  return menuComponent;
}

const read = (run: () => any) => { try { return run(); } catch { return undefined; } };

// 3.3.12 checked display_status on every per-client record and refused the menu otherwise. 3.3.13 (TV: Options did
// nothing on every Steam game, only ROMs opened it): a Steam game's per-client records are Steam's own objects (their
// fields can sit behind getters, be unset until Steam fills them, or differ for an app inside another, like Call of
// Duty HQ's games), so that check refused real games. Now only what Steam's menu cannot do without is required: an
// overview from Steam's store with an app id. Anything else is a note (gameMenuNotes), never a refusal: the menu always
// renders inside GameMenuBoundary, so a throw in Steam's menu closes the menu and is logged instead of breaking the UI
// (the 3.3.12 crash). Answers the reason when the menu cannot open ("" when it can).
export function gameMenuReady(overview: any): string {
  if (!overview || typeof overview !== "object") return "no-overview";
  if (!(Number(read(() => overview.appid)) > 0)) return "no-appid";
  return "";
}

// What Core noticed about an overview Steam's menu will read (for the snapshot's notes; never blocks the menu).
export function gameMenuNotes(overview: any): string[] {
  const notes: string[] = [];
  if (!overview || typeof overview !== "object") return notes;
  const clients = read(() => overview.per_client_data);
  if (clients !== undefined && (!Array.isArray(clients) || !clients.length)) notes.push("no-client-data");
  for (const key of ["selected_per_client_data", "local_per_client_data"]) {
    const client = read(() => overview[key]);
    if (client === undefined || client === null) notes.push(`no-${key.replace(/_/g, "-")}`);
  }
  return notes;
}

// The overview Steam's own Library hands its menu: the live one in Steam's store (by app id, else by game id).
export function steamOverview(appid: number, store: any = read(() => (window as any).appStore)): any {
  const id = Number(appid);
  if (!(id > 0) || !store) return undefined;
  return read(() => store.GetAppOverviewByAppID?.(id)) ?? read(() => store.GetAppOverviewByGameID?.(String(id))) ?? undefined;
}

// 3.3.12: Steam's menu inside an error boundary. A throw while rendering it (Steam's BuildManageSubmenu, a plugin's
// patch) hides the menu and is logged; it never reaches Steam's root. The props Steam's context menu hands its child are
// passed on to Steam's menu unchanged.
export function gameMenuBoundary(onError: (error: unknown, info?: any) => void): any {
  const Component: any = (React as any)?.Component;
  if (typeof Component !== "function") return undefined;
  class GameMenuBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: unknown, info?: unknown) { try { onError(error, info); } catch { /* Logged where possible. */ } }
    render() {
      const self: any = this;
      if (self.state.failed) return null;
      const { menu, menuProps, ...passed } = self.props ?? {};
      return React.createElement(menu, { ...passed, ...menuProps });
    }
  }
  return GameMenuBoundary;
}

let Boundary: any;
let hideOpen: (() => void) | undefined;
// 3.3.13: every line also goes to the snapshot's notes (coreNotes.ts), so a TV snapshot says why a menu did not open.
function note(key: string, line: string) { try { coreNote(`game-menu:${key}`, line); } catch { console.warn(line); } }

// 3.4.0 (TV, 3 December: Options on Persona 3 Reload, "failed to render ... reading 'display_status'"; a ROM opened):
// the cause, read in Steam's own client code (SteamDatabase/SteamTracking, ClientExtracted/steamui/ui.js, December 2026).
// The Library's game menu class (the one with GetTargetApps and BuildManageSubmenu) renders
//   BuildManageSubmenu(apps, this.props.client, ...) -> appActions(app, client) -> app.GetPerClientData(client).display_status
// for every game app type, and SteamAppOverview.GetPerClientData treats any client that is not "selected", "local",
// "mostavailable" or "0" as a remote client id, so with no `client` prop it looks up the remote client `undefined`, finds
// none and reads display_status of undefined. A shortcut (a ROM) takes another branch that never reads display_status,
// which is why ROMs opened and Steam games never did. Every caller in Steam passes `client`: the Library capsule and the
// grid `client: "mostavailable"`, the game page `client: "selected"`, together with `bInGamepadUI` (without it the menu
// adds desktop-only rows such as Backup game files), `launchSource` and `ownerWindow`. Core now passes the same props.
export const MENU_CLIENTS = ["mostavailable", "selected", "local"] as const;
export const MENU_LAUNCH_SOURCE = 100; // What Steam's game page hands the same menu.
// The client key Steam's menu should read the app's per-client record with: the first one this Steam build resolves
// for the overview (an older build without "mostavailable" falls back to "selected"). Undefined: none resolves.
export function gameMenuClient(overview: any): string | undefined {
  const lookup = read(() => overview?.GetPerClientData);
  if (typeof lookup !== "function") return MENU_CLIENTS[0];
  for (const client of MENU_CLIENTS) {
    const record = read(() => lookup.call(overview, client));
    if (record && typeof record === "object") return client;
  }
  return undefined;
}
// Steam's shortcut app type (k_EAppType_Shortcut): its menu never reads display_status, so it opens without a record.
export const SHORTCUT_APP_TYPE = 1073741824;
export function isShortcutOverview(overview: any): boolean {
  return Number(read(() => overview?.app_type)) === SHORTCUT_APP_TYPE || !!read(() => overview?.BIsShortcut?.());
}

// The element Steam's menu is shown with: the props Steam's Library hands it, for one app, inside the boundary.
export function gameMenuElement(menu: any, overview: any, boundary: any = undefined, ownerWindow: any = undefined): any {
  if (!menu || gameMenuReady(overview)) return undefined;
  const props: Record<string, unknown> = {
    overview, appid: overview.appid,
    client: gameMenuClient(overview) ?? MENU_CLIENTS[0],
    bInGamepadUI: true,
    launchSource: MENU_LAUNCH_SOURCE,
  };
  if (ownerWindow) props.ownerWindow = ownerWindow;
  return boundary ? React.createElement(boundary, { menu, menuProps: props }) : React.createElement(menu, props);
}

// 3.4.0: what a render failure names. React's component stack (componentDidCatch's info) gives the components, the
// error's own stack the functions (Steam's are minified, but the names still tell builds apart). Kept short for a note.
export function describeRenderError(error: unknown, info?: any): string {
  const message = String(read(() => (error as any)?.message) ?? error).slice(0, 160);
  const names = (text: unknown, pattern: RegExp, limit: number) => {
    const found: string[] = [];
    for (const match of String(text ?? "").matchAll(pattern)) {
      const name = match[1];
      if (name && !found.includes(name)) found.push(name);
      if (found.length >= limit) break;
    }
    return found;
  };
  const components = names(read(() => info?.componentStack), /(?:^|\n)\s*(?:at|in)\s+([A-Za-z_$][\w$.]*)/g, 6);
  const functions = names(read(() => (error as any)?.stack), /\n\s*at\s+(?:new\s+)?([A-Za-z_$][\w$.<>]*)(?:\s+\[as [^\]]+\])?\s+\(/g, 6);
  let text = message;
  if (functions.length) text += `; at ${functions.join(" < ")}`;
  if (components.length) text += `; in ${components.join(" < ")}`;
  return text;
}

// 3.4.0: called once when Steam's menu for the latest open fails to render (Core's own menu is shown in its place).
let renderFailed: (() => void) | undefined;

export function openGameMenu(appid: number | undefined, event?: any): boolean {
  if (!(Number(appid) > 0)) return false;
  const overview = steamOverview(Number(appid));
  const menu = steamGameMenu();
  let reason = menu ? gameMenuReady(overview) : "no-menu";
  // A game whose per-client record no client key resolves would throw in Steam's menu: Core's own menu instead.
  if (!reason && !gameMenuClient(overview) && !isShortcutOverview(overview)) reason = "no-client-record";
  if (reason) { note(`skip:${Number(appid)}`, `[Core] Steam's game menu not opened for ${Number(appid)}: ${reason}`); return false; }
  const notes = gameMenuNotes(overview);
  if (notes.length) note(`notes:${Number(appid)}`, `[Core] Steam's game menu for ${Number(appid)} (${notes.join(", ")}); opened inside Core's guard`);
  Boundary ??= gameMenuBoundary((error, info) => {
    note("render", `[Core] Steam's game menu failed to render and was closed (${describeRenderError(error, info)})`);
    const hide = hideOpen; hideOpen = undefined;
    try { hide?.(); } catch { /* Already closed. */ }
    const failed = renderFailed; renderFailed = undefined;
    try { failed?.(); } catch { /* Core's menu not shown. */ }
  });
  const target = event?.currentTarget ?? event?.target;
  const ownerWindow = read(() => target?.ownerDocument?.defaultView);
  const element = gameMenuElement(menu, overview, Boundary, ownerWindow);
  const show = (DFL as any)?.showContextMenu;
  if (!element || typeof show !== "function") return false;
  try {
    event?.preventDefault?.(); event?.stopPropagation?.();
    const instance = show(element, target ?? window);
    hideOpen = typeof instance?.Hide === "function" ? () => instance.Hide() : undefined;
    return true;
  } catch (error) {
    console.warn("[Core] Steam's game menu could not open", error);
    return false;
  }
}

// 3.3.14 (TV: Options still did nothing on Steam games, ROMs opened it; no refusal and no render failure was noted):
// Steam's game menu reads the app's details from appDetailsStore. The Collector loads them for every ROM shortcut
// (RegisterForAppDetails), Steam's own Library tile has them by the time its menu opens, but nothing had asked Steam for
// a Steam game's details on Home, so its menu had nothing to draw. Core asks first and opens the menu once they are in
// (or after DETAILS_WAIT_MS, as before), and keeps the registration a while so Steam does not drop them under the menu.
export const DETAILS_WAIT_MS = 1200;
export const DETAILS_HOLD_MS = 60000;
export function hasAppDetails(appid: number, store: any = read(() => (window as any).appDetailsStore)): boolean {
  const id = Number(appid);
  if (!(id > 0) || !store) return false;
  const data = read(() => store.GetAppData?.(id));
  if (data && typeof data === "object" && data.details) return true;
  return !!read(() => store.GetAppDetails?.(id));
}
export type DetailsAnswer = "loaded" | "waited" | "timeout" | "unavailable";
export function ensureAppDetails(appid: number, deps: { store?: any; apps?: any; wait?: (ms: number) => Promise<void>; later?: (run: () => void, ms: number) => void } = {}): Promise<DetailsAnswer> {
  const store = deps.store ?? read(() => (window as any).appDetailsStore);
  const apps = deps.apps ?? read(() => (window as any).SteamClient?.Apps);
  const later = deps.later ?? ((run: () => void, ms: number) => { setTimeout(run, ms); });
  if (hasAppDetails(appid, store)) return Promise.resolve("loaded");
  if (typeof apps?.RegisterForAppDetails !== "function") return Promise.resolve("unavailable");
  return new Promise<DetailsAnswer>(resolve => {
    let done = false, registration: any;
    const finish = (answer: DetailsAnswer) => { if (done) return; done = true; resolve(answer); };
    try {
      registration = apps.RegisterForAppDetails(Number(appid), () => { later(() => finish("waited"), 0); });
    } catch { finish("unavailable"); return; }
    later(() => finish(hasAppDetails(appid, store) ? "waited" : "timeout"), DETAILS_WAIT_MS);
    later(() => { try { registration?.unregister?.(); } catch { /* Already gone. */ } }, DETAILS_HOLD_MS);
  });
}

// 3.3.15 (Home review F1: Options on a Steam game noted "shown (details loaded, menu found)" at 22:26:04.3, yet the
// snapshot 1.2 s later held no context menu in any of Steam's documents, while a ROM's menu, opened the same way 1.4 s
// earlier, was on screen). "Shown" only meant that showContextMenu did not throw. Now Core checks what is really on
// screen after MENU_CHECKS_MS: how many context-menu rows each Steam document holds, which document (its title), and
// whether the controller's focus is inside one. A menu that never appears is replaced at the first check by Core's own
// small menu for the game (Play, the game's page), so Options always answers; a menu that appeared and was gone by the
// second check is noted as closed (and by whom it cannot say: Steam closes a context menu on its own when its window
// loses focus or its owner element leaves the page).
export const MENU_CHECKS_MS = [300, 1200] as const;
// Steam's context-menu rows carry the unhashed class contextMenuItem (the 3.3.14 snapshot of the power menu).
export const MENU_ROW = ".contextMenuItem";
let menuDocuments: () => Document[] = () => { try { return [document]; } catch { return []; } };
export function setGameMenuDocuments(source: () => Document[]) { menuDocuments = source; }
export type MenuSeen = { rows: number; where: string[]; focused: boolean };
type MenuDoc = { title?: string; querySelectorAll?: (s: string) => ArrayLike<any>; activeElement?: any };
// 3.4.0 (TV, 3 December: "13 row(s) in Menu (13)" counted as Persona 3 Reload's menu, which had failed to render, so
// Core's own menu never came): rows that exist before Core opens a menu (Steam's main menu window, titled "Menu", keeps
// its 13 rows in its document all the time) are not the game's menu. Core takes the rows each document holds before it
// opens the menu, and only counts rows that are new and add to that document's count.
export type MenuRowsBefore = Map<any, { rows: Set<any>; count: number }>;
function visibleRows(doc: MenuDoc): any[] {
  let rows: any[] = [];
  try { rows = Array.from(doc.querySelectorAll?.(MENU_ROW) ?? []); } catch { rows = []; }
  return rows.filter(row => { try { const r = row.getBoundingClientRect?.(); return !r || (r.width > 0 && r.height > 0); } catch { return true; } });
}
export function menuRowsBefore(docs: MenuDoc[]): MenuRowsBefore {
  const before: MenuRowsBefore = new Map();
  for (const doc of docs.slice(0, 24)) { const rows = visibleRows(doc); before.set(doc, { rows: new Set(rows), count: rows.length }); }
  return before;
}
// What is on screen now: rows per document (by title), and whether focus is in a row. With `before`, only the rows that
// appeared since (a document whose count did not grow adds none).
export function menusOnScreen(docs: MenuDoc[], before?: MenuRowsBefore): MenuSeen {
  const seen: MenuSeen = { rows: 0, where: [], focused: false };
  for (const doc of docs.slice(0, 24)) {
    const visible = visibleRows(doc);
    const old = before?.get(doc);
    const fresh = old ? visible.filter(row => !old.rows.has(row)) : visible;
    const count = old ? Math.min(fresh.length, Math.max(0, visible.length - old.count)) : fresh.length;
    if (!count) continue;
    seen.rows += count;
    seen.where.push(`${String(doc.title || "untitled").slice(0, 40)} (${count})`);
    try {
      const row = doc.activeElement?.closest?.(MENU_ROW);
      if (row && !old?.rows.has(row)) seen.focused = true;
    } catch { /* Focus unknown. */ }
  }
  return seen;
}
export function describeSeen(seen: MenuSeen): string {
  return seen.rows ? `${seen.rows} row(s) in ${seen.where.join(", ")}${seen.focused ? ", focus inside" : ", focus elsewhere"}` : "no menu on screen";
}

// Core's own small menu for a game: Play and the game's page (DFL's Menu, the same panel Steam's menus use).
export function coreGameMenuElement(appid: number, words: { title: string; play: string; openGame: string }, actions: { play: () => void; open: () => void }): any {
  const { Menu, MenuItem } = (DFL as any) ?? {};
  if (!Menu || !MenuItem) return undefined;
  return React.createElement(Menu, { label: words.title || String(appid) },
    React.createElement(MenuItem, { key: "play", onSelected: actions.play }, words.play),
    React.createElement(MenuItem, { key: "open", onSelected: actions.open }, words.openGame));
}
let fallbackWords: (appid: number) => { title: string; play: string; openGame: string } = appid => ({ title: String(steamOverview(appid)?.display_name ?? ""), play: "Play", openGame: "Open game page" });
export function setGameMenuWords(source: (appid: number) => { title: string; play: string; openGame: string }) { fallbackWords = source; }
function showCoreMenu(appid: number, target: any): boolean {
  const show = (DFL as any)?.showContextMenu;
  const element = coreGameMenuElement(appid, fallbackWords(appid), {
    play: () => { try { (window as any).SteamClient?.Apps?.RunGame?.(String(appid), "", -1, 100); } catch { /* Not started. */ } },
    open: () => { try { (DFL as any)?.Navigation?.Navigate?.(`/library/app/${appid}`); } catch { /* Stay. */ } },
  });
  if (!element || typeof show !== "function") return false;
  try { show(element, target ?? window); return true; } catch { return false; }
}

// Opens the menu once the app's details are in. The target is taken before waiting (the event is Steam's, reused).
// 3.4.0: Core's own menu also comes at once when Steam's menu is not opened at all (no menu, no client record) or fails
// to render (the boundary), instead of waiting for the first check.
export async function openGameMenuWhenReady(appid: number | undefined, event?: any, timer: (run: () => void, ms: number) => void = (run, ms) => { setTimeout(run, ms); }): Promise<boolean> {
  if (!(Number(appid) > 0)) return false;
  const id = Number(appid);
  const target = event?.currentTarget ?? event?.target ?? undefined;
  try { event?.preventDefault?.(); event?.stopPropagation?.(); } catch { /* Steam's event as it is. */ }
  let details: DetailsAnswer = "unavailable";
  try { details = await ensureAppDetails(id); } catch { details = "unavailable"; }
  const docs = () => { try { const list = menuDocuments(); const own = target?.ownerDocument; return own && !list.includes(own) ? [own, ...list] : list; } catch { return []; } };
  const before = menuRowsBefore(docs());
  let fallback = false, failed = false;
  const fallBack = () => { if (!fallback) fallback = showCoreMenu(id, target); };
  const onFailure = () => { failed = true; timer(fallBack, 0); };
  renderFailed = onFailure;
  const opened = openGameMenu(appid, target ? { currentTarget: target } : undefined);
  const head = `[Core] Steam's game menu for ${id}: ${opened ? "shown" : "not shown"} (details ${details}, menu ${steamGameMenu() ? "found" : "not found"})`;
  if (!opened) {
    renderFailed = undefined;
    fallBack();
    note(`open:${id}`, `${head}${fallback ? "; Core's own menu shown instead" : ""}`);
    return false;
  }
  note(`open:${id}`, head);
  let first: MenuSeen | undefined;
  timer(() => {
    first = menusOnScreen(docs(), before);
    if (!first.rows && !fallback) fallBack();
  }, MENU_CHECKS_MS[0]);
  timer(() => {
    if (renderFailed === onFailure) renderFailed = undefined;
    const second = menusOnScreen(docs(), before);
    const at = (ms: number) => `${ms >= 1000 ? `${ms / 1000} s` : `${ms} ms`}`;
    note(`seen:${id}`, `${head}; at ${at(MENU_CHECKS_MS[0])}: ${first ? describeSeen(first) : "not checked"}` +
      `${fallback ? `; Core's own menu shown instead${failed ? " (Steam's failed to render)" : ""}` : ""}; ` +
      `at ${at(MENU_CHECKS_MS[1])}: ${first?.rows && !second.rows ? "closed" : describeSeen(second)}`);
  }, MENU_CHECKS_MS[1]);
  return opened;
}

// The props a Core game tile spreads on its Focusable: Options opens the menu.
export function gameMenuProps(appid: number | undefined): Record<string, unknown> {
  if (!(Number(appid) > 0)) return {};
  return { onMenuButton: (event: any) => { void openGameMenuWhenReady(appid, event); }, onMenuActionDescription: "Options" };
}
