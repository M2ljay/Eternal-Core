// Eternal Core 3.3.12: a tap of the Windows key in Gaming Mode opens Core's menu (the Steam menu in Core's look). The
// agent sees the tap (GamingMode.Services/WindowsKeyMenu.cs) and raises a one-shot flag, openMenu, on the poll Core's
// plugin already makes every 500 ms (GET /dash/open-requested). This opens the menu, or closes it when it is already
// open, in the window Steam's menus belong to: the running game's overlay, else Big Picture (jarvisMenuStore).
// Self-contained (no imports): tests/coreMenuKey.test.mjs runs it against fake Steam stores.

// Steam's side menu numbers (MenuStore.GetOpenSideMenu): 1 = the Steam menu, 2 = Quick Access.
export const STEAM_MENU = 1;

type MenuStore = { GetOpenSideMenu?: () => number; OpenMainMenu?: () => void; OpenSideMenu?: (side: number) => void; CloseSideMenus?: () => void };

export function toggleCoreMenu(store: MenuStore | undefined, log?: (text: string) => void): "opened" | "closed" | "unavailable" {
  try {
    if (!store) { log?.("Windows key: no Steam menu to open."); return "unavailable"; }
    if (store.GetOpenSideMenu?.() === STEAM_MENU && typeof store.CloseSideMenus === "function") { store.CloseSideMenus(); return "closed"; }
    if (typeof store.OpenMainMenu === "function") { store.OpenMainMenu(); return "opened"; }
    if (typeof store.OpenSideMenu === "function") { store.OpenSideMenu(STEAM_MENU); return "opened"; }
  } catch (error) {
    log?.(`Windows key: the Steam menu could not be opened (${String((error as any)?.message ?? error).slice(0, 80)}).`);
  }
  return "unavailable";
}
