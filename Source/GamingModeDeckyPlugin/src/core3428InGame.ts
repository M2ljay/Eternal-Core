// Eternal Core 3.4.28 (agent m4/3428-ingame; QUEUE-3.4.15 BA4/BB1/BB2/BC2, BA5/BC4, BA6/BC1/BC3, BB3): the game
// overlay's Steam menu rail and its lines, no live Starfield while a game runs, Quick Access's focus, scrolling and panes
// over a game, and Steam's own gamepad focus taken on purpose (the in-game pass's Controller settings).
//
// Evidence: /home/claude/work/ingame3427 (in-game tour ui-tour-3.4.27-20261209-173535; core-ui-snapshot-ingame-
// 20261209-173604/173606.json `overlayDocuments`: MainMenu_uid8 and QuickAccess_uid8; 03-ingame-menu.png,
// 04-ingame-controller.png, 06-ingame-qam.png) and Vonn's TV videos 9084, 9088, 9090.
//
// - The collapsed rail (BA4/BC2). MainMenu_uid8 with the game's list open: the menu (div._23IDiI-F_FxXotrgpY71r8 =
//   mainmenu.Menu) is the 56 px rail (scroll [0,0,240,798,56,758]: 56 px wide, its rows 240 px), but every row keeps
//   Steam's 240 px (div._1BbM8Qq8OL5N8gL4PYH397 = mainmenu.ItemOuter, div._2w9TpQwxU7vcwaAbf3KGv_ = mainmenu.Item):
//   ingame-menu-3423 centres the icon in the row, so the icon (div._3xZ3ZujYllkNRr5UdDfNmz = mainmenu.ItemIcon) sits
//   100 px into a 56 px rail and is clipped. Home ... Power showed nothing (04-ingame-controller.png: the rail is black
//   under the emblem). The rows are now the rail's width, the icon centred in them, labels out of the flow; the focused
//   one is a compact item (the grey plate with the short crimson line underneath, as Quick Access's rail).
// - The unmatched classes: _1R9r2OBCxAmtuUVrgBEUBw is the game row's icon box inside ItemIcon (Steam's slate
//   rgb(14,20,27) behind the game's icon) and the game logo's holder in the game's list; _33RkHXjHPoThT-d4uAt-n6 is the
//   50x2 gradient divider under the game row (a light streak on the TV, 04-ingame-controller.png at the rail's top);
//   sfthxkhui6WSgvnbllI_n is the wrapper beside the menu; _37a8dECtfsuIJDxkCZuNNg a state class on that wrapper and the
//   game's column; _3FIjYetykQsFYR08l1v7Ls a 0x0 scroll sentinel. None is in a class map: each is reached by its place
//   (ItemIcon's child, the menu's own div that is not a row or Core's host, the menu's next sibling).
// - The light slate (BB1: #798695 on the CDP capture). Not an unstyled Steam plate: the plate computes Core's #4B545D,
//   and the capture shows every overlay colour lifted alike (Core's crimson bar rgb(224,49,74) at (255,69,119), the
//   "Resume game" text rgb(214,220,228) at pure white, Quick Access's tab plate #4B545D at (142,158,174) and its idle
//   icons rgb(139,146,154) at white in 06-ingame-qam.png): the overlay is composed brighter over the HDR game. No filter,
//   blend or opacity of Core's or Steam's is on those nodes (the snapshot records all three). What Core owns is cleared
//   anyway (filter, blend, Steam's slate box), and the lift itself is reported for a decision (no compensated palette
//   is guessed).
// - The lines (BB2): the rail's own inset hairline (menu-panel, box-shadow inset -1px #FFFFFF0F, x 55 on the capture) and
//   the game column's right border (div._12NNtyso3nbzJGi2XxHzcN, border colour NAV_DIVIDER from ingame-menu, x 358-360).
//   In the overlay's wide window (data-core-wide) neither is drawn.
// - No live Starfield in a game's overlay (BA5/BC4, BB3 "decide static black"): a document of the overlay
//   (SP Overlay / MainMenu_ / QuickAccess_) carries INGAME_STILL_ATTRIBUTE on its root while a game runs, gets no star
//   canvas (coreUi.ts attach) and hides any it had; its black stays plain #000.
// - Quick Access over a game (BA6/BC3): the panel opens with the focus on its tab rail (QuickAccess_uid8: gpfocus on the
//   selected Tab, div._1S76C3gQf4oOTbLdTMVH0m._2QHMua1-KysYKpszTPAW_O), so Down walked the rail and the content was
//   reached only with A. Core now puts the focus on the open tab's first item on open; Left from the rail reaches the
//   content (coreQamRail.ts reads Steam's gamepad focus where the overlay's DOM focus is not set, and takes Steam's focus
//   itself where a DOM focus() does nothing); a focus move scrolls the tab's scroller (div._1QO7bWVxsVONFdHDAJGCtF,
//   overflow hidden auto) so the focused item shows.
// - Stacked panels (BC1): every tab's pane is a ContentTransition (div._32AONYfEkmb0E6cwY31wPP, the shown one with
//   oIVg-eNHeYCNPq0blN3Dk); a hidden one computes display none in both snapshots. Core's own CSS keeps no inactive pane
//   visible (no Core rule sets a pane's display); it makes every pane transparent (qam-clear), so while Steam switches
//   tabs and both panes are up, the leaving one shows through the arriving one. The leaving pane is now display none
//   (QAM_PANE_ATTRIBUTE="inactive") from the moment the arriving one is shown.
// - Steam's focus taken on purpose (BB3): the in-game pass's focusRow called DOM focus() on a row that cannot take it
//   (a Panel.Focusable with no tabindex) in a menu window that does not hold the OS focus, so the focus stayed on the
//   rail ("Controller settings did not take the focus (focus: list)", 04-ingame-controller.png shows no focused row).
//   takeSteamFocus asks the row's own navigation node (BTakeFocus) first.
//
// Pure apart from the DOM it is handed; no imports but the pure quick-scroll helper.
import { quickScrollDelta } from "./coreQam3427";

export const INGAME_STILL_ATTRIBUTE = "data-core-ingame-still";
export const QAM_PANE_ATTRIBUTE = "data-core-qam-pane";
export const QAM_OPEN_ATTRIBUTE = "data-core-ingame-qam-open";
// The game overlay's documents (the same titles coreInGameLayout.ts OVERLAY_DOC_TITLE reads).
export const OVERLAY_DOC_3428 = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export function ingameStill(title: unknown, running: boolean): boolean { return !!running && OVERLAY_DOC_3428.test(String(title ?? "")); }
// The collapsed rail's item: 4 px of air on each side of a 48 px item in the 56 px rail.
export const RAIL_ITEM_PX = 48;
// When Core puts the focus into Quick Access's panel after the overlay opened it (after Steam's own first focus).
export const QAM_OPEN_FOCUS_MS = [220, 650] as const;

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

// ---- CSS (coreUiStyles.ts rule "ingame-3428") ----
export type InGame3428Kit = {
  root: string; imp: (block: Record<string, string>) => string; under: Record<string, string>; control: string; divider: string;
  railAttribute: string; wideAttribute: string; railPx: number;
};
export function inGame3428Css(s: (map: string, key: string) => string, k: InGame3428Kit): string {
  const z = ":not(#core-3428-ig):not(#core-3428-ig-b):not(#core-3428-ig-c)";
  const wide = `:is([${k.wideAttribute}] *)`;
  const menu = s("mainmenu", "Menu"), item = s("mainmenu", "Item"), outer = s("mainmenu", "ItemOuter"), icon = s("mainmenu", "ItemIcon"), label = s("mainmenu", "ItemLabel");
  const clear = { "background-color": "transparent", "background-image": "none", "box-shadow": "none" };
  let css = "";
  // BA5/BC4: no Starfield in a game's overlay; the black stays plain.
  css += `${k.root} canvas[data-core-ui-stars]:is(html[${INGAME_STILL_ATTRIBUTE}] *){${k.imp({ display: "none" })}}`;
  // BC1: the pane Steam is taking away is gone at once (never left under the arriving one).
  css += `${k.root} [${QAM_PANE_ATTRIBUTE}="inactive"]${z}{${k.imp({ display: "none" })}}`;
  if (!menu) return css;
  // BB2: no light line at the rail's edge or the game column's edge in the overlay's wide window.
  const columns = ["NavigationColumn", "NavigationBox", "AppRunningControls", "AppColumn", "AppColumnContent", "FocusedColumn", "NavColumnFocused", "ControllerColumnFocused"]
    .map(key => s("mainmenu", key)).filter(Boolean).map(sel => `${k.root} ${sel}${wide}${z}`);
  const menuWide = `${k.root} ${menu}${wide}${z}`;
  css += `${menuWide}{${k.imp({ "box-shadow": "none", "border-color": "transparent" })}}`;
  css += `${menuWide}::after{${k.imp({ "box-shadow": "none", "border-color": "transparent" })}}`;
  if (columns.length) {
    css += `${columns.join(",")}{${k.imp({ "border-color": "transparent", "outline-color": "transparent", "box-shadow": "none" })}}`;
    css += `${columns.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${k.imp({ "border-color": "transparent", "box-shadow": "none" })}}`;
  }
  // The wrapper beside the menu (sfthxkhui6WSgvnbllI_n) and the divider under the game row (_33RkHXjHPoThT-d4uAt-n6).
  css += `${k.root} ${menu}${wide} + div${z}{${k.imp({ "border-color": "transparent", "box-shadow": "none" })}}`;
  css += `${k.root} ${menu}${wide}${z} > div${outer ? `:not(${outer})` : ""}:not([data-core-ui-host]){${k.imp({ "background-image": "none", "background-color": k.divider, "box-shadow": "none", filter: "none" })}}`;
  if (!item) return css;
  // BB1: nothing of Core's or Steam's lifts a row in the overlay (no filter, no blend).
  css += `${menuWide} ${item}{${k.imp({ filter: "none", "mix-blend-mode": "normal" })}}`;
  // BA4/BC2: the collapsed rail's rows are the rail's width; the icon shows, centred; the focused item is compact.
  const rail = `${k.root} ${menu}:is(html[${k.railAttribute}="collapsed"] *)${z}`;
  const px = `${k.railPx}px`, itemPx = `${RAIL_ITEM_PX}px`, side = `${Math.max(0, Math.round((k.railPx - RAIL_ITEM_PX) / 2))}px`;
  if (outer) css += `${rail} ${outer}{${k.imp({ width: px, "min-width": "0", "max-width": px, margin: "0", padding: "0", "box-sizing": "border-box", overflow: "hidden", transform: "none", left: "auto" })}}`;
  css += `${rail} ${item}{${k.imp({ width: itemPx, "min-width": "0", "max-width": itemPx, "margin-left": side, "margin-right": side, "padding-left": "0", "padding-right": "0",
    "box-sizing": "border-box", "justify-content": "center", overflow: "hidden", transform: "none", left: "auto", ...clear, "border-radius": k.control })}}`;
  if (icon) {
    css += `${rail} ${icon}{${k.imp({ margin: "0", flex: "0 0 32px", width: "32px", "min-width": "32px", "max-width": "32px", "justify-content": "center" })}}`;
    css += `${rail} ${icon} > div{${k.imp(clear)}}`;
  }
  if (label) css += `${rail} ${label}{${k.imp({ display: "none" })}}`;
  const focused = [`${rail} ${item}:is(.gpfocus,:focus-visible,:focus,:focus-within)`, ...(outer ? [`${rail} ${outer}:is(.gpfocus,:focus-visible) ${item}`] : [])];
  css += `${focused.join(",")}{${k.imp({ ...k.under, "border-radius": k.control, filter: "none", "mix-blend-mode": "normal" })}}`;
  css += `${focused.flatMap(sel => [`${sel}::before`, `${sel}::after`]).join(",")}{${k.imp({ ...clear, opacity: "0" })}}`;
  return css;
}

// ---- Steam's own gamepad focus (BB3, BA6) ----
const fiberOf = (element: any): any => safe(() => { const key = Object.keys(element ?? {}).find(name => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$")); return key ? element[key] : undefined; }, undefined);
const isNavNode = (value: any, element: any): boolean => !!value && typeof value === "object" && typeof value.BTakeFocus === "function"
  && (value.m_element === element || value.Element === element || safe(() => value.GetElement?.() === element, false));
// The navigation node Steam keeps for `element` (its Focusable's node: a hook's state or ref, the component, a navRef),
// found from the element's fiber up through at most `depth` owners.
export function navNodeOf(element: any, depth = 14): any {
  let fiber = fiberOf(element);
  for (let level = 0; fiber && level < depth; level++, fiber = fiber.return) {
    const props = safe(() => fiber.memoizedProps, undefined) as any;
    const found: any[] = [safe(() => fiber.stateNode, undefined), props?.navRef, safe(() => props?.navRef?.current, undefined), props?.focusNode];
    let hook = safe(() => fiber.memoizedState, undefined) as any;
    for (let n = 0; hook && typeof hook === "object" && n < 40; n++, hook = safe(() => hook.next, undefined)) {
      found.push(safe(() => hook.memoizedState, undefined), safe(() => hook.memoizedState?.current, undefined), safe(() => hook.current, undefined));
    }
    const node = found.find(value => isNavNode(value, element));
    if (node) return node;
  }
  return undefined;
}
export type FocusTaken = "dom" | "nav" | "tabindex" | "none";
const holds = (element: any): boolean => safe(() => { const doc = element.ownerDocument; return doc?.activeElement === element || !!element.classList?.contains?.("gpfocus"); }, false);
// Puts Steam's focus on `element`. "dom" first (Big Picture's way: Steam follows the DOM focus of an element that can take
// it), or "nav" first (the element's navigation node, for a window that does not hold the OS focus or a row with no
// tabindex). Last resort: tabindex -1 and the DOM focus. Answers how it was taken.
export function takeSteamFocus(element: any, prefer: "dom" | "nav" = "dom"): FocusTaken {
  if (!element) return "none";
  const dom = (): boolean => { try { element.focus?.({ preventScroll: true }); } catch { return false; } return holds(element); };
  const nav = (): boolean => {
    const node = navNodeOf(element);
    if (!node) return false;
    try { if (node.BTakeFocus(1) !== false) return true; } catch { /* The plain call below. */ }
    try { return node.BTakeFocus() !== false; } catch { return false; }
  };
  if (prefer === "nav" ? nav() : dom()) return prefer;
  if (prefer === "nav" ? dom() : nav()) return prefer === "nav" ? "dom" : "nav";
  try {
    if (!element.hasAttribute?.("tabindex")) { element.setAttribute?.("tabindex", "-1"); if (dom()) return "tabindex"; }
  } catch { /* None. */ }
  return "none";
}
// The navigation node's half alone (no DOM focus call): for callers that already tried the DOM focus.
export function takeNavFocus(element: any): boolean {
  const node = navNodeOf(element);
  if (!node) return false;
  try { if (node.BTakeFocus(1) !== false) return true; } catch { /* The plain call below. */ }
  try { return node.BTakeFocus() !== false; } catch { return false; }
}
// Where Steam's gamepad focus is in `doc`: its DOM focus, else the last element it marks .gpfocus on screen.
export function focusedIn(doc: any): any {
  const active = safe(() => doc?.activeElement, undefined) as any;
  if (active && active !== safe(() => doc.body, undefined) && active !== safe(() => doc.documentElement, undefined)) return active;
  const marked = safe(() => Array.from(doc.getElementsByClassName("gpfocus")) as any[], [] as any[]).filter(node => safe(() => { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, false));
  return marked.length ? marked[marked.length - 1] : undefined;
}

// ---- Quick Access over a game (BA6/BC3) ----
type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const boxOf = (node: any): Box | undefined => safe(() => { const r = node.getBoundingClientRect(); return r && r.width > 0 && r.height > 0 ? r : undefined; }, undefined);
// The panel's content (the Menu's child that is not the rail and does not hold it, on screen).
export function qamContentOf(menu: any, rail: any): any {
  return safe(() => (Array.from(menu.children) as any[]).find(child => child !== rail && !child.contains(rail) && child.tagName !== "CANVAS" && boxOf(child)), undefined);
}
// The open tab's first item: the first Steam Focusable with no Focusable inside it, on screen, in reading order.
export function firstPanelItem(content: any, limit = 400): any {
  const all = safe(() => (Array.from(content.querySelectorAll(".Focusable")) as any[]).slice(0, limit), [] as any[]);
  const items = all.filter(node => safe(() => !node.querySelector(".Focusable"), true)).map(node => ({ node, box: boxOf(node) })).filter(entry => entry.box);
  items.sort((a, b) => (a.box!.top - b.box!.top) || (a.box!.left - b.box!.left));
  return items[0]?.node;
}
export type QamOpenFocus = "panel" | "moved" | "no item" | "failed" | "no panel";
// After the overlay opened Quick Access: the focus into the open tab's first item unless it is already in the panel.
export function focusQamPanel(doc: any, sel: { menu?: string; rail?: string }): QamOpenFocus {
  if (!sel.menu || !sel.rail) return "no panel";
  const menu = safe(() => (Array.from(doc.querySelectorAll(sel.menu)) as any[]).find(node => boxOf(node)), undefined) as any;
  const rail = menu ? safe(() => menu.querySelector(sel.rail), null) : null;
  const content = menu && rail ? qamContentOf(menu, rail) : undefined;
  if (!content) return "no panel";
  const focus = focusedIn(doc);
  if (focus && safe(() => content.contains(focus), false)) return "panel";
  const item = firstPanelItem(content);
  if (!item) return "no item";
  return takeSteamFocus(item, "nav") === "none" ? "failed" : "moved";
}
// The scroller above `element` inside `stop` (the first ancestor that scrolls vertically and has more below or above).
export function scrollerOf(element: any, stop?: any): any {
  const view = safe(() => element.ownerDocument.defaultView, undefined) as any;
  for (let node = safe(() => element.parentElement, null) as any; node && node !== stop; node = safe(() => node.parentElement, null)) {
    const overflow = safe(() => String(view?.getComputedStyle?.(node)?.overflowY ?? ""), "");
    if (/auto|scroll/.test(overflow) && (Number(node.scrollHeight) || 0) > (Number(node.clientHeight) || 0) + 1) return node;
  }
  return undefined;
}
// Scrolls the focused element's scroller so it shows (Steam's own scrolling stands when it already did). Answers the delta.
export function followFocus(target: any, stop?: any): number {
  const scroller = scrollerOf(target, stop);
  const box = boxOf(target), view = scroller ? boxOf(scroller) : undefined;
  if (!scroller || !box || !view) return 0;
  const delta = quickScrollDelta(box, view);
  if (delta) safe(() => { scroller.scrollTop = Math.max(0, (Number(scroller.scrollTop) || 0) + delta); }, undefined);
  return delta;
}

// ---- Stacked panes (BC1) ----
// Which of the panes Steam shows stays: the one shown last (the arriving tab); every other shown pane is hidden. `shown`
// in document order, `before` the panes shown at the last look, `active` the one kept then.
export function choosePane<T>(shown: T[], before: Set<T>, active?: T): { keep?: T; hide: T[] } {
  if (shown.length <= 1) return { keep: shown[0], hide: [] };
  const arriving = shown.filter(pane => !before.has(pane));
  const keep = arriving.length ? arriving[arriving.length - 1] : active !== undefined && shown.includes(active) ? active : shown[shown.length - 1];
  return { keep, hide: shown.filter(pane => pane !== keep) };
}
// Watches the panes in one Quick Access document (`panes`: the ContentTransition selector) and keeps one shown. Answers
// the undo.
export function guardPanes(doc: any, panes: string): () => void {
  const Observer = safe(() => doc.defaultView.MutationObserver, undefined) as any;
  if (typeof Observer !== "function" || !panes) return () => {};
  let before = new Set<any>(), active: any;
  const steamShows = (pane: any): boolean => {
    const view = doc.defaultView;
    const marked = safe(() => pane.getAttribute(QAM_PANE_ATTRIBUTE), null);
    if (marked) safe(() => pane.removeAttribute(QAM_PANE_ATTRIBUTE), undefined);
    const shows = safe(() => view.getComputedStyle(pane).display !== "none", false);
    if (marked) safe(() => pane.setAttribute(QAM_PANE_ATTRIBUTE, marked), undefined);
    return shows;
  };
  const look = () => {
    const all = safe(() => (Array.from(doc.querySelectorAll(panes)) as any[]).slice(0, 24), [] as any[]);
    const shown = all.filter(steamShows);
    const { keep, hide } = choosePane(shown, before, active);
    for (const pane of all) {
      const want = hide.includes(pane) ? "inactive" : null;
      if (safe(() => pane.getAttribute(QAM_PANE_ATTRIBUTE), null) !== want) safe(() => (want ? pane.setAttribute(QAM_PANE_ATTRIBUTE, want) : pane.removeAttribute(QAM_PANE_ATTRIBUTE)), undefined);
    }
    before = new Set(shown); active = keep;
  };
  let observer: any;
  try {
    // 3.5.1 (BF2): at most one look a frame (every focus move changes classes in this document).
    let frame: any;
    const soon = () => {
      if (frame !== undefined) return;
      const view = safe(() => doc.defaultView, undefined) as any;
      try { frame = typeof view?.requestAnimationFrame === "function" ? view.requestAnimationFrame(() => { frame = undefined; look(); }) : undefined; } catch { frame = undefined; }
      if (frame === undefined) look();
    };
    observer = new Observer((records: any[]) => {
      if (records.some(record => safe(() => record.type === "childList" || !!record.target?.matches?.(panes), false))) soon();
    });
    observer.observe(doc.body ?? doc.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style"] });
  } catch { return () => {}; }
  look();
  return () => { safe(() => observer.disconnect(), undefined); for (const pane of safe(() => Array.from(doc.querySelectorAll(`[${QAM_PANE_ATTRIBUTE}]`)) as any[], [] as any[])) safe(() => pane.removeAttribute(QAM_PANE_ATTRIBUTE), undefined); };
}

// ---- Tour checks (coreUiChecks.ts pageChecks: checks3428InGame) ----
// On an overlay document the in-game pass drove (data-core-ingame-pass):
//   ingameStill3428     no Starfield canvas drawn (the overlay is plain black while the game runs);
//   ingameRailIcons3428 with the rail collapsed, every rail row's icon lies inside the rail;
//   ingameLines3428     the rail draws no edge line (no box-shadow, no visible right border);
//   ingameQamOpen3428   Quick Access put the focus into its panel on open (QAM_OPEN_ATTRIBUTE);
//   ingameQamPanes3428  at most one tab pane is drawn.
export type CheckResult3428 = { id: string; ok: boolean; why?: string; where?: string };
export function checks3428InGame(doc: any, dom: { menu?: string; menuItem?: string } = {}): CheckResult3428[] {
  const out: CheckResult3428[] = [];
  try {
    const root = doc?.documentElement, view = doc?.defaultView;
    const pass = safe(() => root.getAttribute("data-core-ingame-pass"), null);
    if (!pass || !view || !OVERLAY_DOC_3428.test(String(doc.title ?? ""))) return out;
    const style = (node: any) => safe(() => view.getComputedStyle(node), undefined) as any;
    const live = safe(() => Array.from(doc.querySelectorAll("canvas[data-core-ui-stars]")) as any[], [] as any[]).filter(node => boxOf(node) && style(node)?.display !== "none");
    out.push(live.length ? { id: "ingameStill3428", ok: false, why: `a Starfield is drawn in the overlay while the game runs (${live.length})` } : { id: "ingameStill3428", ok: true });
    if (pass === "menu" && dom.menu) {
      const menu = safe(() => (Array.from(doc.querySelectorAll(dom.menu)) as any[]).find(node => boxOf(node)), undefined) as any;
      const rail = menu ? boxOf(menu) : undefined;
      if (menu && rail && safe(() => root.getAttribute("data-core-ingame-rail"), null) === "collapsed" && dom.menuItem) {
        const rows = safe(() => (Array.from(menu.querySelectorAll(dom.menuItem)) as any[]).slice(0, 20), [] as any[]);
        const cut = rows.map(row => safe(() => row.querySelector("svg,img"), null)).filter(Boolean).map((glyph: any) => boxOf(glyph)).filter(Boolean)
          .filter((box: any) => box.left < rail.left - 1 || box.right > rail.right + 1);
        out.push(cut.length ? { id: "ingameRailIcons3428", ok: false, why: `${cut.length} rail icon(s) outside the ${Math.round(rail.width)} px rail` } : { id: "ingameRailIcons3428", ok: true });
      }
      if (menu) {
        const s = style(menu);
        const shadow = String(s?.boxShadow ?? "none"), border = String(s?.borderRightColor ?? "");
        const line = shadow !== "none" || (Number.parseFloat(String(s?.borderRightWidth ?? "0")) > 0 && !/rgba\(0, 0, 0, 0\)|transparent/.test(border));
        out.push(line ? { id: "ingameLines3428", ok: false, why: `the rail draws an edge line (${shadow !== "none" ? shadow : border})`.slice(0, 160) } : { id: "ingameLines3428", ok: true });
      }
    }
    if (pass === "qam") {
      const open = safe(() => root.getAttribute(QAM_OPEN_ATTRIBUTE), null);
      if (open) out.push(open === "panel" || open === "moved" ? { id: "ingameQamOpen3428", ok: true } : { id: "ingameQamOpen3428", ok: false, why: `Quick Access opened with the focus on its tabs (${open})` });
      const panes = safe(() => (Array.from(doc.querySelectorAll("div")) as any[]).slice(0, 4000), [] as any[])
        .filter(node => safe(() => Array.from(node.classList as ArrayLike<string>).some(name => /^tab_/.test(name)), false) && boxOf(node));
      out.push(panes.length > 1 ? { id: "ingameQamPanes3428", ok: false, why: `${panes.length} tab panes drawn at once` } : { id: "ingameQamPanes3428", ok: true });
    }
  } catch { /* Checks only. */ }
  return out;
}
