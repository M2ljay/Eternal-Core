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
    menuComponent = Object.values(module ?? {}).find((value: any) => { try { return typeof value === "function" && String(value.toString()).includes("navigator:"); } catch { return false; } });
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
export function gameMenuBoundary(onError: (error: unknown) => void): any {
  const Component: any = (React as any)?.Component;
  if (typeof Component !== "function") return undefined;
  class GameMenuBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: unknown) { try { onError(error); } catch { /* Logged where possible. */ } }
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

// The element Steam's menu is shown with: its overview (what the Library hands it), for one app, inside the boundary.
export function gameMenuElement(menu: any, overview: any, boundary: any = undefined): any {
  if (!menu || gameMenuReady(overview)) return undefined;
  const props = { overview, appid: overview.appid };
  return boundary ? React.createElement(boundary, { menu, menuProps: props }) : React.createElement(menu, props);
}

export function openGameMenu(appid: number | undefined, event?: any): boolean {
  if (!(Number(appid) > 0)) return false;
  const overview = steamOverview(Number(appid));
  const menu = steamGameMenu();
  const reason = menu ? gameMenuReady(overview) : "no-menu";
  if (reason) { note(`skip:${Number(appid)}`, `[Core] Steam's game menu not opened for ${Number(appid)}: ${reason}`); return false; }
  const notes = gameMenuNotes(overview);
  if (notes.length) note(`notes:${Number(appid)}`, `[Core] Steam's game menu for ${Number(appid)} (${notes.join(", ")}); opened inside Core's guard`);
  Boundary ??= gameMenuBoundary(error => {
    note("render", `[Core] Steam's game menu failed to render and was closed (${String((error as any)?.message ?? error).slice(0, 160)})`);
    const hide = hideOpen; hideOpen = undefined;
    try { hide?.(); } catch { /* Already closed. */ }
  });
  const element = gameMenuElement(menu, overview, Boundary);
  const show = (DFL as any)?.showContextMenu;
  if (!element || typeof show !== "function") return false;
  try {
    event?.preventDefault?.(); event?.stopPropagation?.();
    const instance = show(element, event?.currentTarget ?? event?.target ?? window);
    hideOpen = typeof instance?.Hide === "function" ? () => instance.Hide() : undefined;
    return true;
  } catch (error) {
    console.warn("[Core] Steam's game menu could not open", error);
    return false;
  }
}

// The props a Core game tile spreads on its Focusable: Options opens the menu.
export function gameMenuProps(appid: number | undefined): Record<string, unknown> {
  if (!(Number(appid) > 0)) return {};
  return { onMenuButton: (event: any) => { openGameMenu(appid, event); }, onMenuActionDescription: "Options" };
}
