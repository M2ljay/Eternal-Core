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

// 3.3.12: whether Steam's game menu can be rendered for this overview. Steam's menu reads display_status from the app's
// per-client record (Manage's submenu); an overview without one (no per_client_data entry, or a selected/local record
// that resolves to nothing) is what threw. Answers the reason when not ready ("" when ready).
export function gameMenuReady(overview: any): string {
  if (!overview || typeof overview !== "object") return "no-overview";
  if (!(Number(overview.appid) > 0)) return "no-appid";
  if ("per_client_data" in overview) {
    const clients = read(() => overview.per_client_data);
    if (!Array.isArray(clients) || !clients.length) return "no-client-data";
    if (clients.some((client: any) => !client || typeof client !== "object" || client.display_status === undefined)) return "client-without-status";
  }
  for (const key of ["selected_per_client_data", "local_per_client_data"]) {
    if (!(key in overview)) continue;
    const client = read(() => overview[key]);
    if (!client || typeof client !== "object" || client.display_status === undefined) return `no-${key.replace(/_/g, "-")}`;
  }
  if ("display_status" in overview && read(() => overview.display_status) === undefined) return "no-display-status";
  return "";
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
const logged = new Set<string>();
function logOnce(key: string, ...line: unknown[]) {
  if (logged.has(key)) return;
  logged.add(key);
  console.warn(...line);
}

// The element Steam's menu is shown with: its overview (what the Library hands it), for one app, inside the boundary.
export function gameMenuElement(menu: any, overview: any, boundary: any = undefined): any {
  if (!menu || gameMenuReady(overview)) return undefined;
  const props = { overview, appid: overview.appid };
  return boundary ? React.createElement(boundary, { menu, menuProps: props }) : React.createElement(menu, props);
}

export function openGameMenu(appid: number | undefined, event?: any): boolean {
  if (!(Number(appid) > 0)) return false;
  let overview: any;
  try { overview = (window as any).appStore?.GetAppOverviewByAppID?.(Number(appid)); } catch { overview = undefined; }
  const menu = steamGameMenu();
  const reason = menu ? gameMenuReady(overview) : "no-menu";
  if (reason) { logOnce(`skip:${reason}`, `[Core] Steam's game menu not opened for ${Number(appid)}: ${reason}`); return false; }
  Boundary ??= gameMenuBoundary(error => {
    console.warn("[Core] Steam's game menu failed to render and was closed", error);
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
