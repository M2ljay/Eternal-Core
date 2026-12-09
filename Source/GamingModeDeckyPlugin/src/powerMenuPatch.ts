import { DFL, SP_REACT as React } from "./decky";
import { coreNote } from "./coreNotes";
import { FAMILY_EMBLEMS } from "./coreMarkArt";
import { perfCount } from "./corePerf";
import { focusInside, watchPowerMoves } from "./coreQam3427"; // 3.4.27 (AV1)
import { POWER_PLACED_ATTRIBUTE } from "./core3428Perf"; // 3.4.28 (AW5)

type Labels = { gaming: string; desktop: string };
type RestartMode = "gaming" | "desktop";

const PATCH_MARKER = Symbol.for("playhub.power-menu-patch.v2");
const RESTART_TOKENS = new Set(["#Quit_Restart", "#RestartDevice", "#Restart"]);

function collectionValues(value: any): any[] {
  if (!value) return [];
  try {
    if (typeof value.values === "function") return Array.from(value.values());
    if (typeof value[Symbol.iterator] === "function") return Array.from(value);
  } catch {}
  try { return Object.values(value); } catch { return []; }
}
function popupWindows(host: any): any[] {
  const manager = host?.g_PopupManager;
  const popups = collectionValues(manager?.m_mapPopups);
  const output: any[] = [];
  for (const entry of popups) {
    const popup = entry?.m_popup ?? entry?.popup ?? entry?.window;
    if (popup) output.push(popup);
  }
  return output;
}

function navigationWindows(host: any): any[] {
  const output: any[] = [];
  try {
    const controller = host?.GamepadNavTree?.m_context?.m_controller
      ?? host?.FocusNavController;
    const contexts = [
      controller?.m_ActiveContext,
      controller?.m_LastActiveContext,
      controller?.m_DefaultContext,
      ...collectionValues(controller?.m_rgAllContexts),
    ];
    for (const context of contexts) {
      for (const tree of collectionValues(context?.m_rgGamepadNavigationTrees)) {
        const treeWindow = tree?.Root?.Element?.ownerDocument?.defaultView;
        if (treeWindow) output.push(treeWindow);
      }
    }
  } catch {}
  return output;
}

function steamWindows(): Window[] {
  const roots = new Set<Window>();
  const pending: any[] = [];
  const add = (candidate: any) => {
    try {
      if (!candidate?.document || candidate.closed || roots.has(candidate)) return;
      roots.add(candidate);
      pending.push(candidate);
    } catch {}
  };

  add(window);
  try {
    const sp = (DFL as any)?.findSP?.();
    add(sp?.window ?? sp);
    for (const tree of collectionValues((DFL as any)?.getGamepadNavigationTrees?.())) {
      add(tree?.Root?.Element?.ownerDocument?.defaultView);
    }
  } catch {}

  // Steam renders Quick Access, the main UI and its modal menus in sibling
  // popups owned by SharedJSContext. Navigation trees can temporarily be empty,
  // so walk the popup registry as well and repeat this discovery throughout the
  // plugin lifetime.
  for (let index = 0; index < pending.length && index < 64; index += 1) {
    const host: any = pending[index];
    try { add(host.opener); } catch {}
    try { if (host.parent !== host) add(host.parent); } catch {}
    try { if (host.top !== host) add(host.top); } catch {}
    for (const popup of popupWindows(host)) add(popup);
    for (const navigationWindow of navigationWindows(host)) add(navigationWindow);
  }

  return Array.from(roots);
}

function fiberOf(node: HTMLElement): any {
  const key = Object.keys(node).find((name) =>
    name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$"));
  return key ? (node as any)[key] : null;
}

function powerMenuInstance(row: HTMLElement): any {
  let fiber = fiberOf(row);
  for (let step = 0; fiber && step < 48; step += 1, fiber = fiber.return) {
    const instance = fiber.stateNode;
    if (
      typeof instance?.forceUpdate === "function"
      && typeof instance.render === "function"
      && (containsRestart(instance.props?.children) || containsRestart(fiber.memoizedProps?.children))
    ) return instance;
  }
  return null;
}

function containsRestart(node: any): boolean {
  if (Array.isArray(node)) return node.some(containsRestart);
  if (!node || typeof node !== "object") return false;
  return RESTART_TOKENS.has(node.props?.strDisplayNameLocToken)
    || containsRestart(node.props?.children);
}

function addRestartActions(node: any, labels: Labels, restart: (mode: RestartMode) => void): any {
  if (Array.isArray(node)) {
    if (node.some((child) => child?.key === "playhub-restart-gaming")) return node;
    const output: any[] = [];
    for (const child of node) {
      output.push(addRestartActions(child, labels, restart));
      if (!RESTART_TOKENS.has(child?.props?.strDisplayNameLocToken)) continue;
      const MenuItem = (DFL as any).MenuItem;
      const MenuSeparator = (DFL as any).MenuSeparator;
      if (MenuSeparator) output.push(React.createElement(MenuSeparator, { key: "playhub-restart-separator" }));
      output.push(
        React.createElement(MenuItem, {
          key: "playhub-restart-gaming",
          tone: "destructive",
          onSelected: () => restart("gaming"),
          children: labels.gaming,
        }),
        React.createElement(MenuItem, {
          key: "playhub-restart-desktop",
          tone: "destructive",
          onSelected: () => restart("desktop"),
          children: labels.desktop,
        }),
      );
    }
    return output;
  }
  if (!React.isValidElement(node)) return node;
  const element = node as React.ReactElement<any>;
  if (!element.props?.children) return node;
  const children = element.props.children;
  return React.cloneElement(element, undefined, addRestartActions(
    RESTART_TOKENS.has(children?.props?.strDisplayNameLocToken) ? [children] : children,
    labels,
    restart,
  ));
}

// ---- 3.3.12: the power menu, trimmed (CORE-UI.md, "3.3.12"); 3.3.13: only what is positively identified goes ----
// While Core UI is on the power menu shows Sleep (Steam's Suspend, renamed), Restart System, Turn Off System and Core's
// Switch to Desktop Mode. 3.3.12 kept only what it recognised, so Steam's Suspend, whose token it did not match, vanished
// (TV, 3.3.12: no Sleep). 3.3.13 turns the rule round: an item is left out only when it is positively identified as one
// of Steam's own client items (Change Account, Sign Out, Minimize Steam, Exit Big Picture Mode, Exit Steam, Restart
// Steam: STEAM_ITEM) or as Core's Switch to Gaming Mode (Gaming Mode is where the menu is open). Anything not recognised
// stays, in Steam's order. Steam's items are told by their localization token (strDisplayNameLocToken, the same in every
// language), never by their text; Suspend also by what it does (its handler calls Steam's SuspendPC / sleep), so a
// token Steam renames still finds it. Every set of tokens seen is noted once (coreNotes.ts, the snapshot's "notes").
export type PowerItemKind = "sleep" | "restart" | "shutdown" | "steam";
export const POWER_MENU_MARKER = "data-core-power-menu";
const STEAM_ITEM = /restart_?steam|steam_?(restart|exit|quit|shut_?down)|quit_?steam|exit_?steam|big_?picture|bpm|gamepad_?ui|account|switch_?user|change_?user|sign_?out|log_?out|logoff|minimi[sz]e|exit/i;
const SLEEP_ACTION = /SuspendPC|Suspend\(|\.Suspend\b|SleepPC|EnterSleep|#\w*Suspend|#\w*Sleep/;
export function powerItemKind(token: unknown): PowerItemKind | undefined {
  if (typeof token !== "string" || !token) return undefined;
  if (RESTART_TOKENS.has(token)) return "restart";
  if (/cancel/i.test(token)) return undefined;
  if (STEAM_ITEM.test(token)) return "steam";
  if (/suspend|sleep/i.test(token)) return "sleep";
  if (/shut_?down|power_?off|turn_?off/i.test(token)) return "shutdown";
  if (/restart|reboot/i.test(token)) return "restart";
  return undefined;
}

const tokenOf = (node: any) => node?.props?.strDisplayNameLocToken;
const sourceOf = (value: unknown) => { try { return typeof value === "function" ? Function.prototype.toString.call(value) : ""; } catch { return ""; } };
const actionOf = (node: any) => typeof node?.props?.onSelected === "function" ? node.props.onSelected : typeof node?.props?.onClick === "function" ? node.props.onClick : undefined;
// An item's kind: its token first; without one, a handler (or its own component) that suspends the PC is Sleep.
export function powerNodeKind(node: any): PowerItemKind | undefined {
  const byToken = powerItemKind(tokenOf(node));
  if (byToken) return byToken;
  if (tokenOf(node)) return undefined;
  const type = node?.type;
  const component = typeof type === "function" ? type : typeof type?.type === "function" ? type.type : undefined;
  if (SLEEP_ACTION.test(sourceOf(actionOf(node))) || SLEEP_ACTION.test(sourceOf(node?.props?.onActivate)) || SLEEP_ACTION.test(sourceOf(component))) return "sleep";
  return undefined;
}
const FRAGMENT = (React as any).Fragment;
// The menu's items in order: arrays and fragments flattened.
function flatItems(node: any, out: any[] = []): any[] {
  if (Array.isArray(node)) { for (const child of node) flatItems(child, out); return out; }
  if (node && typeof node === "object" && FRAGMENT && node.type === FRAGMENT) return flatItems(node.props?.children, out);
  if (node !== null && node !== undefined && node !== false && node !== true && node !== "") out.push(node);
  return out;
}
function holdsPowerItems(children: any): boolean {
  return flatItems(children).some(child => { const kind = powerItemKind(tokenOf(child)); return kind !== undefined && kind !== "steam"; });
}
const isSeparator = (item: any) => !!item && typeof item === "object" && !tokenOf(item) && !item.props?.onSelected && !item.props?.onClick && !item.props?.children
  && !String(item.key ?? "").startsWith("playhub-restart-");
let noteLine: (key: string, line: string) => void = (_key, line) => { try { console.info(line); } catch { /* No console. */ } };
export function setPowerMenuNotes(write: (key: string, line: string) => void) { noteLine = write; }

// 3.3.15 (TV photo of the power menu over a ROM's page, 3.3.14): the menu still listed Suspend System, Change Account,
// Sign Out, Minimize Steam, Exit Big Picture Mode and Cancel. It was not another variant: the snapshot notes of that
// build show this same menu trimmed through the context-menu manager on Home and on game pages alike ("power menu
// tokens: ?=kept, #Quit_Shutdown=shutdown, #Quit_Restart=restart, ..., ?=kept, ?=kept, ?=kept, ?=kept, #ExitSteam=steam";
// Switch to Gaming Mode gone and Switch to Desktop Mode moved last, as the trim does). On this Steam build Suspend and
// Steam's client items carry no localization token ("?"), and 3.3.13 left out only what it positively identified.
// Vonn's decision (3.3.12, restated): the menu is Sleep, Restart, Turn off and Switch to Desktop Mode, nothing else,
// Cancel included (B closes the menu). So the rule is an allow-list again, and an item without a token is placed by
// where Steam puts it: Steam's power actions come first (Suspend, Turn Off, Restart), so an untokened item before the
// first tokened power action is Suspend (also found by its handler or its English text), and one after them is one of
// Steam's client items. Each kept row gets a small steel icon (core-power-icon), as the Steam menu's rows have.
export const POWER_ORDER: PowerItemKind[] = ["sleep", "restart", "shutdown"];
const SLEEP_TEXT = /\b(suspend|sleep)\b/i;
export function textOf(node: any, depth = 0): string {
  if (depth > 6 || node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(child => textOf(child, depth + 1)).join("");
  return textOf(node?.props?.children, depth + 1);
}
// The icons: a moon, a circular arrow, the power symbol and a monitor (24 x 24, stroked in currentColor).
const ICON_PATHS: Record<string, string[]> = {
  sleep: ["M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"],
  restart: ["M20 12a8 8 0 1 1-2.34-5.66", "M20 4v4h-4"],
  shutdown: ["M12 3v8", "M6.3 6.3a8 8 0 1 0 11.4 0"],
  desktop: ["M3 5h18v11H3z", "M9 20h6", "M12 16v4"],
};
export function powerIcon(kind: string): any {
  const paths = ICON_PATHS[kind] ?? [];
  return React.createElement("svg", { key: "icon", className: "core-power-icon", viewBox: "0 0 24 24", width: 18, height: 18, fill: "none", stroke: "currentColor",
    strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, ...paths.map((d, index) => React.createElement("path", { key: String(index), d })));
}
function localized(token: unknown): string | undefined {
  if (typeof token !== "string" || !token) return undefined;
  try {
    const manager = (globalThis as any).LocalizationManager;
    const text = manager?.LocalizeString?.(token);
    return typeof text === "string" && text && text !== token ? text : undefined;
  } catch { return undefined; }
}
function powerRow(menuItem: any, key: string, kind: string, action: any, label: string): any {
  return React.createElement(menuItem, { key, onSelected: action, children: [powerIcon(kind), React.createElement("span", { key: "label", className: "core-power-label" }, label)] });
}

// One list of the menu's items, trimmed. `sleepLabel` names Steam's Suspend item; `separator` builds a separator when
// the menu had none to reuse.
// 3.3.15 (K6, approved naming): the rows say Sleep, Restart and Turn off, Core's words (Steam's were "Restart System" and
// "Turn Off System"); a label left out keeps Steam's localized one.
export type PowerLabels = { sleep: string; restart?: string; shutdown?: string; starfield?: StarfieldWords };
// 3.4.20 (QUEUE-3.4.15 X2, Gemini's "Starfield List", locked by Vonn): the words of the power menu's own list.
export type StarfieldWords = { power: string; sleepSub: string; restartSub: string; turnOffSub: string; desktopSub: string; confirmRestart: string; confirmTurnOff: string; cancel: string };
// 3.4.8 (sleep sequence, coreSleepPlayer.ts): `onSleep`, when given, receives Steam's own suspend instead of Sleep calling
// it directly; Core plays its sleep sequence and calls it at the end (or at once when it cannot play).
export type SleepHook = (suspend: () => void) => void;
function sleepAction(action: any, onSleep?: SleepHook): any {
  if (typeof action !== "function" || typeof onSleep !== "function") return action;
  return (...args: any[]) => onSleep(() => action(...args));
}
export function trimPowerItems(children: any, sleepLabel: string | PowerLabels, menuItem?: any, separator?: () => any, onSleep?: SleepHook): any {
  const names: PowerLabels = typeof sleepLabel === "string" ? { sleep: sleepLabel } : sleepLabel;
  const items = flatItems(children);
  const tokenedPower = (item: any) => { const kind = powerItemKind(tokenOf(item)); return kind === "sleep" || kind === "restart" || kind === "shutdown"; };
  const firstPower = items.findIndex(tokenedPower);
  const isCore = (item: any) => String(item?.key ?? "").startsWith("playhub-restart-");
  // An item's kind on this menu: its token or handler first; without a token, its place (before Steam's power actions:
  // Suspend; after them: Steam's client items) or its English text.
  const kindOf = (item: any, index: number): PowerItemKind | undefined => {
    const known = powerNodeKind(item);
    if (known || tokenOf(item) || isCore(item) || isSeparator(item)) return known;
    if (SLEEP_TEXT.test(textOf(item))) return "sleep";
    if (firstPower >= 0 && index < firstPower && actionOf(item)) return "sleep";
    return "steam";
  };
  const seen = items.map((item, index) => {
    const name = tokenOf(item) || (isCore(item) ? String(item.key) : `?${textOf(item) ? `("${textOf(item).slice(0, 32)}")` : ""}`);
    return `${name}=${kindOf(item, index) ?? (isSeparator(item) ? "separator" : isCore(item) ? "core" : "left out")}`;
  }).join(", ");
  noteLine("power-menu", `[Core] power menu tokens: ${seen || "none"}`);
  let desktop: any, firstSeparator: any;
  const kept = new Map<PowerItemKind, any>();
  items.forEach((item, index) => {
    const key = String(item?.key ?? "");
    if (key === "playhub-restart-desktop") { desktop = item; return; }
    if (isCore(item)) return;
    if (isSeparator(item)) { firstSeparator ??= item; return; }
    const kind = kindOf(item, index);
    if (!kind || kind === "steam" || kept.has(kind)) return;
    const action = actionOf(item);
    if (kind === "sleep") {
      // Renamed through DFL's MenuItem with Steam's own action; without an action Steam's item stays as it is.
      const sleep = sleepAction(action, onSleep);
      if (action && menuItem && names.sleep) { kept.set(kind, powerRow(menuItem, "core-power-sleep", "sleep", sleep, names.sleep)); return; }
      // Steam's own row, its handler routed through onSleep as well.
      const handler = typeof item?.props?.onSelected === "function" ? "onSelected" : "onClick";
      kept.set(kind, action && sleep !== action && React.isValidElement(item) ? React.cloneElement(item as any, { [handler]: sleep }) : item);
      return;
    }
    const label = (kind === "restart" ? names.restart : names.shutdown) || localized(tokenOf(item));
    kept.set(kind, action && menuItem && label ? powerRow(menuItem, `core-power-${kind}`, kind, action, label) : item);
  });
  // 3.4.20 (X2): with the Starfield List's words (Core UI on), the menu is Core's own list: the emblem and the POWER
  // kicker, four rows with a subtitle and an icon, and an inline confirm for Restart and Turn off (StarfieldPowerList).
  // Each row runs Steam's own action (Sleep through onSleep, Desktop through Core's switch).
  if (names.starfield && menuItem) {
    const rows: StarfieldRow[] = [];
    for (const kind of POWER_ORDER) {
      const item = kept.get(kind);
      const action = item ? actionOf(item) : undefined;
      const label = kind === "sleep" ? names.sleep : kind === "restart" ? names.restart : names.shutdown;
      if (typeof action === "function" && label) rows.push({ kind: kind as StarfieldRow["kind"], label, action });
    }
    const desktopAction = desktop ? actionOf(desktop) : undefined, desktopLabel = desktop ? textOf(desktop) : "";
    if (typeof desktopAction === "function" && desktopLabel) rows.push({ kind: "desktop", label: desktopLabel, action: desktopAction });
    if (rows.length) return [React.createElement(StarfieldPowerList, { key: "core-power-starfield", rows, words: names.starfield, menuItem }),
      React.createElement("div", { key: "core-power-marker", [POWER_MENU_MARKER]: "1", "aria-hidden": "true", style: { display: "none" } })];
  }
  const out: any[] = POWER_ORDER.filter(kind => kept.has(kind)).map(kind => kept.get(kind));
  if (desktop) {
    const divider = firstSeparator ? React.cloneElement(firstSeparator, { key: "core-power-separator" }) : separator?.();
    if (divider) out.push(divider);
    const action = actionOf(desktop), label = textOf(desktop);
    out.push(action && menuItem && label ? powerRow(menuItem, "playhub-restart-desktop", "desktop", action, label) : desktop);
  }
  // Core UI styles this menu by the marker (a context menu holding it: Core's floating panel, Core's rows). Steam's
  // Cancel, drawn by the menu itself after these items, is hidden by the same rule (coreUiStyles.ts, power-menu).
  out.push(React.createElement("div", { key: "core-power-marker", [POWER_MENU_MARKER]: "1", "aria-hidden": "true", style: { display: "none" } }));
  return out;
}

// ---- 3.4.20 (QUEUE-3.4.15 X2): the Starfield List ----
// Centred on the full-screen Starfield (coreUiStyles.ts power-menu and "3.4.20 (X2)"): Core's emblem (the Alone mark,
// 36 px) above an 11 px POWER kicker, then Sleep, Restart, Turn off and Switch to Desktop Mode, each a title, a subtitle
// and a 20 px line icon. Sleep and Switch to Desktop Mode are Steam menu items (selecting one closes the menu and runs
// the sleep sequence or Core's Desktop transition). Restart and Turn off are Core's own focusable rows that keep the menu
// open and reveal an inline confirm under the list ("Confirm Restart?"): the flat crimson confirm runs Steam's action,
// Cancel (focused, so B or A on it cancels) puts the focus back on the row.
export type StarfieldRow = { kind: "sleep" | "restart" | "shutdown" | "desktop"; label: string; action: (...args: any[]) => void };
export const STARFIELD_CONFIRMS: ReadonlyArray<StarfieldRow["kind"]> = ["restart", "shutdown"];
export function starfieldEmblem(): string {
  try { return "data:image/svg+xml," + encodeURIComponent(FAMILY_EMBLEMS.core.alone); } catch { return ""; }
}
export const starfieldSubtitle = (kind: StarfieldRow["kind"], words: StarfieldWords) =>
  kind === "sleep" ? words.sleepSub : kind === "restart" ? words.restartSub : kind === "shutdown" ? words.turnOffSub : words.desktopSub;
export const starfieldConfirmTitle = (kind: StarfieldRow["kind"], words: StarfieldWords) => kind === "restart" ? words.confirmRestart : words.confirmTurnOff;
function starfieldRowBody(row: StarfieldRow, words: StarfieldWords) {
  const icon = powerIcon(row.kind);
  return [React.cloneElement(icon, { key: "icon", className: "core-power-icon core-power-row-icon", width: 20, height: 20 }),
    React.createElement("span", { key: "text", className: "core-power-row-text" },
      React.createElement("span", { key: "title", className: "core-power-label core-power-row-title" }, row.label),
      React.createElement("span", { key: "sub", className: "core-power-row-sub" }, starfieldSubtitle(row.kind, words)))];
}
// 3.4.21 (Y8, tour 54: the menu sat over the blurred Home): the full-screen Starfield behind the list, drawn by the list
// itself (index.tsx registers Core's Starfield canvas), as its last child: a fixed layer under the rows that covers the
// screen (coreUiStyles.ts power-menu-3421 lets it reach past Steam's clipping box). None registered: the opaque black
// (.core-power-list::before) alone.
let powerBackdrop: any = undefined;
export function setPowerBackdrop(component: any) { powerBackdrop = component; }
// 3.4.22 (Z7, tour 54: "a black background with no stars at 12%,55%" on ModalOverlayBackground): the "fixed" backdrop
// measured at 436,182 (the menu's box), not 0,0: an ancestor of the list (Steam's contextMenuContents) is its containing
// block, so the Starfield covered only the screen right of and below the menu's corner. coreUiStyles.ts (power-menu-3422)
// clears what makes that box a containing block, and this ref puts the layer back on the screen's corner whatever is left:
// it runs in React's commit, before the first paint (no flash), once per mount, and moves it by its own measured offset.
// 3.4.24 (AD9, tour 3.4.23 81: Steam's ModalOverlayBackground painted black under the menu's own Starfield): while the
// list is mounted its document's <html> carries POWER_OPEN_ATTRIBUTE (coreUiStyles.ts starfield-gaps-3424 clears the
// overlay's black then, without a has-selector); React calls this ref with null when the list goes, which removes it.
export const POWER_OPEN_ATTRIBUTE = "data-core-power-open";
let powerOpenRoot: any;
export function markPowerOpen(node: any): void {
  try {
    if (node) {
      const root = node.ownerDocument?.documentElement;
      if (powerOpenRoot && powerOpenRoot !== root) powerOpenRoot.removeAttribute?.(POWER_OPEN_ATTRIBUTE);
      powerOpenRoot = root;
      root?.setAttribute?.(POWER_OPEN_ATTRIBUTE, "1");
    } else if (powerOpenRoot) { powerOpenRoot.removeAttribute?.(POWER_OPEN_ATTRIBUTE); powerOpenRoot = undefined; }
  } catch { /* Steam's black stays behind the menu. */ }
}
export function placePowerBackdrop(node: any): void {
  markPowerOpen(node);
  try {
    // 3.4.28 (AW5): a layer that cannot be measured shows its stars as it is (nothing to wait for).
    if (!correctPowerBackdrop(node)) { markPowerPlaced(node); return; }
    if (powerBackdropOnCorner(node)) markPowerPlaced(node);
    followPowerBackdrop(node);
  } catch { markPowerPlaced(node); /* The opaque black stays behind the menu. */ }
}
// 3.4.28 (AW5): the layer's stars show once it sits on the screen's corner (core3428Perf.ts power3428Css), so the sky never
// slides into place; before that the overlay's opaque #000 is the screen. Written once.
export function powerBackdropOnCorner(node: any): boolean {
  try { const r = node?.getBoundingClientRect?.(); return !!r && Math.abs(r.left) < 0.5 && Math.abs(r.top) < 0.5; } catch { return false; }
}
export function markPowerPlaced(node: any): void {
  try { if (node?.getAttribute?.(POWER_PLACED_ATTRIBUTE) !== "1") node?.setAttribute?.(POWER_PLACED_ATTRIBUTE, "1"); } catch { /* Stars stay hidden; the black stays. */ }
}
// 3.4.23 (AB7, tour 3.4.22 55: the stars probe still failed at 12%,55% on ModalOverlayBackground, Z7 did not land): the
// ref measured once, in the commit, while Steam's menu was still opening (its open animation transforms an ancestor, so
// the fixed layer's box moved with it and settled elsewhere), and a correction made against that moving box was wrong
// once the animation ended. The layer is now measured and moved back onto the screen's corner on every frame until it
// has held still on the corner for POWER_BACKDROP_STILL_FRAMES frames (at most POWER_BACKDROP_MAX_FRAMES).
export const POWER_BACKDROP_STILL_FRAMES = 6;
export const POWER_BACKDROP_MAX_FRAMES = 120;
// Moves the layer by its own measured offset; answers whether it can be measured at all.
export function correctPowerBackdrop(node: any): boolean {
  if (!node?.getBoundingClientRect || !node.style) return false;
  const r = node.getBoundingClientRect();
  if (Math.abs(r.left) < 0.5 && Math.abs(r.top) < 0.5) return true;
  const left = parseFloat(node.style.left) || 0, top = parseFloat(node.style.top) || 0;
  node.style.setProperty("left", `${left - r.left}px`, "important");
  node.style.setProperty("top", `${top - r.top}px`, "important");
  return true;
}
const followed = new WeakSet<object>();
export function followPowerBackdrop(node: any, frame: (run: () => void) => unknown = run => (node?.ownerDocument?.defaultView ?? globalThis as any).requestAnimationFrame?.(run)): void {
  if (!node || followed.has(node)) return;
  followed.add(node);
  let frames = 0, still = 0;
  const tick = () => {
    try {
      if (!node.isConnected && node.isConnected !== undefined) return;
      const r = node.getBoundingClientRect();
      if (Math.abs(r.left) < 0.5 && Math.abs(r.top) < 0.5) { still++; markPowerPlaced(node); } // 3.4.28 (AW5)
      else { still = 0; correctPowerBackdrop(node); }
      if (still >= POWER_BACKDROP_STILL_FRAMES || ++frames >= POWER_BACKDROP_MAX_FRAMES) { markPowerPlaced(node); return; }
      frame(tick);
    } catch { markPowerPlaced(node); /* Stops (3.4.28 AW5: with its stars shown). */ }
  };
  try { frame(tick); } catch { /* One correction only. */ }
}
export function StarfieldPowerList({ rows, words, menuItem }: { rows: StarfieldRow[]; words: StarfieldWords; menuItem: any }) {
  const [confirming, setConfirming] = (React as any).useState(undefined as StarfieldRow["kind"] | undefined);
  const [returnTo, setReturnTo] = (React as any).useState(undefined as StarfieldRow["kind"] | undefined);
  const [generation, setGeneration] = (React as any).useState(0);
  const { Focusable, DialogButton } = DFL as any;
  const cancel = () => { const kind = confirming; setConfirming(undefined); setReturnTo(kind); setGeneration((value: number) => value + 1); };
  const open = confirming ? rows.find(row => row.kind === confirming) : undefined;
  // ---- 3.4.27 (AV1, coreQam3427.ts): the confirm is a dialog the controller drives ----
  // While it is up it stands in the rows' place (its two buttons are the only things to focus), the focus is put on the
  // confirm button in React's commit and held for a few frames, D-pad Left/Right moves between the two, A presses the
  // focused one, and B (on the dialog or on either button) cancels it and puts the focus back on its row. The list's ref
  // is stable (one callback for the list's life), so <html>'s data-core-power-open is written once, and the first focus
  // move inside the list switches the rows' focus transition on (watchPowerMoves, an attribute: nothing re-renders).
  const hooks = React as any;
  const listRef = hooks.useRef ? hooks.useRef(null) : { current: null };
  const stopMoves = hooks.useRef ? hooks.useRef(undefined) : { current: undefined };
  const attachList = hooks.useCallback ? hooks.useCallback((node: any) => {
    markPowerOpen(node);
    listRef.current = node;
    try { stopMoves.current?.(); } catch { /* Gone. */ }
    stopMoves.current = node ? watchPowerMoves(node) : undefined;
  }, []) : markPowerOpen;
  const useCommit = hooks.useLayoutEffect ?? (() => {});
  useCommit(() => {
    const list = listRef.current;
    if (!list) return;
    if (open) focusInside(list, ".core-power-confirm-go");
    else if (returnTo) focusInside(list, `[data-core-power-row="${returnTo}"]`);
  }, [open?.kind, returnTo, generation]);
  const cancelButton = (event: any) => { try { event?.stopPropagation?.(); } catch { /* The menu closes instead. */ } cancel(); };
  // 3.4.26 (AN6): the list itself marks <html> (data-core-power-open) in React's commit, before the first paint, so the
  // menu is drawn settled (coreMotion3426.ts) even when no Starfield backdrop is registered.
  return React.createElement("div", { className: "core-power-list", "data-core-power-list": "starfield", ref: attachList },
    React.createElement("div", { key: "head", className: "core-power-head", "aria-hidden": "true" },
      React.createElement("img", { key: "emblem", className: "core-power-emblem", src: starfieldEmblem(), alt: "", width: 36, height: 36 }),
      React.createElement("span", { key: "kicker", className: "core-power-kicker" }, words.power)),
    ...(open && Focusable && DialogButton ? [] : rows.map(row => STARFIELD_CONFIRMS.includes(row.kind) && Focusable
      ? React.createElement(Focusable, { key: `core-power-${row.kind}-${returnTo === row.kind ? generation : 0}`, className: "core-power-row", "data-core-power-row": row.kind,
          "aria-pressed": confirming === row.kind, autoFocus: returnTo === row.kind, focusable: true, noFocusRing: true,
          onActivate: () => { setConfirming(row.kind); setReturnTo(undefined); } }, ...starfieldRowBody(row, words))
      : React.createElement(menuItem, { key: `core-power-${row.kind}`, onSelected: row.action, children: starfieldRowBody(row, words) }))),
    open && Focusable && DialogButton ? React.createElement(Focusable, { key: `core-power-confirm-${open.kind}`, className: "core-power-confirm", "data-core-power-confirm": open.kind,
      role: "alertdialog", "aria-label": starfieldConfirmTitle(open.kind, words), "flow-children": "row", onCancelButton: cancelButton, onCancelActionDescription: words.cancel },
      React.createElement("span", { key: "title", className: "core-power-confirm-title" }, starfieldConfirmTitle(open.kind, words)),
      React.createElement(DialogButton, { key: "go", className: "core-power-confirm-go", autoFocus: true, onClick: () => open.action(), onCancelButton: cancelButton }, open.label),
      React.createElement(DialogButton, { key: "cancel", className: "core-power-confirm-cancel", onClick: cancel, onCancelButton: cancelButton }, words.cancel)) : null,
    powerBackdrop ? React.createElement("div", { key: "backdrop", className: "core-power-backdrop", "aria-hidden": "true", "data-core-power-backdrop": "starfield", ref: placePowerBackdrop }, React.createElement(powerBackdrop)) : null);
}

// The tree with its power items trimmed: the element whose children hold Steam's power items gets the trimmed list.
export function trimPowerTree(node: any, sleepLabel: string | PowerLabels, menuItem?: any, separator?: () => any, depth = 0, onSleep?: SleepHook): any {
  if (depth > 12 || !node || typeof node !== "object") return node;
  if (Array.isArray(node)) {
    if (holdsPowerItems(node)) return trimPowerItems(node, sleepLabel, menuItem, separator, onSleep);
    let changed = false;
    const out = node.map(child => { const next = trimPowerTree(child, sleepLabel, menuItem, separator, depth + 1, onSleep); if (next !== child) changed = true; return next; });
    return changed ? out : node;
  }
  if (!React.isValidElement(node)) return node;
  const children = (node as any).props?.children;
  if (children === undefined) return node;
  if (holdsPowerItems(children) && !flatItems(children).some(child => holdsPowerItems(child?.props?.children))) {
    return React.cloneElement(node as any, undefined, trimPowerItems(children, sleepLabel, menuItem, separator, onSleep));
  }
  const next = trimPowerTree(children, sleepLabel, menuItem, separator, depth + 1, onSleep);
  return next === children ? node : React.cloneElement(node as any, undefined, next);
}

export function installPowerMenuPatch(
  labels: () => Labels,
  restart: (mode: RestartMode) => void,
  // 3.3.12: the Sleep label while Core UI trims the menu; undefined leaves the menu as Steam draws it (Core UI off).
  trim: () => string | PowerLabels | undefined = () => undefined,
  // 3.4.8: Sleep's handler while the menu is trimmed (Core UI on): Core's sleep sequence, then Steam's suspend.
  onSleep?: SleepHook,
): () => void {
  type Subscriber = { labels: () => Labels; restart: (mode: RestartMode) => void; trimmed: (tree: any) => any };
  type SharedPatch = { patch: any; subscribers: Map<symbol, Subscriber> };

  try { setPowerMenuNotes((key, line) => coreNote(key, line)); } catch { /* Console only. */ }
  const owner = Symbol("playhub-power-menu-owner");
  const observers = new Map<Document, MutationObserver>();
  const sharedPatches = new Set<SharedPatch>();
  const refreshedInstances = new WeakSet<object>();
  const pendingRefreshes = new Set<() => void>();
  let disposed = false;
  const managerPatches = new Map<any, any>();
  let menuRegistry: any;
  const trimmed = (tree: any) => {
    let sleep: string | PowerLabels | undefined;
    try { sleep = trim(); } catch { sleep = undefined; }
    if (!sleep) return tree;
    try {
      const MenuSeparator = (DFL as any).MenuSeparator;
      return trimPowerTree(tree, sleep, (DFL as any).MenuItem, MenuSeparator ? () => React.createElement(MenuSeparator, { key: "core-power-separator" }) : undefined, 0, onSleep);
    } catch (error) {
      console.warn("[Core] power menu left as Steam's", error);
      return tree;
    }
  };

  const bindNativeMenuManager = (win: Window) => {
    try {
      menuRegistry ??= (DFL as any).findModuleExport?.((value: any) =>
        typeof value?.GetContextMenuManager === "function"
        && typeof value?.GetContextMenuManagerFromWindow === "function");
      const manager = menuRegistry?.GetContextMenuManager(win);
      if (!manager || managerPatches.has(manager)) return;
      // Current Steam creates the power menu from a MobX functional component.
      // Intercept its root before mounting, while the localized item tokens are
      // still present in the returned React tree, not in the rendered DOM.
      const patch = (DFL as any).beforePatch(manager, "CreateContextMenuInstance", (args: any[]) => {
        const element = args[0];
        if (!React.isValidElement(element)) return;
        const type: any = element.type;
        const component = typeof type === "function" ? type : type?.type;
        if (typeof component !== "function" || component.prototype?.isReactComponent) return;
        const PowerMenuRoot = (props: any) => {
          const result = component(props);
          return !disposed && containsRestart(result)
            ? trimmed(addRestartActions(result, labels(), restart)) : result;
        };
        args[0] = React.createElement(PowerMenuRoot, { ...(element.props as any), key: element.key });
      });
      managerPatches.set(manager, patch);
    } catch {}
  };

  const attachPatch = (target: any): SharedPatch | null => {
    let shared = target?.[PATCH_MARKER] as SharedPatch | undefined;
    if (shared?.patch?.hasUnpatched || !(shared?.subscribers instanceof Map)) {
      try { delete target[PATCH_MARKER]; } catch {}
      shared = undefined;
    }
    if (!shared) {
      const created: SharedPatch = { patch: null, subscribers: new Map() };
      try {
        created.patch = (DFL as any).afterPatch(
          target,
          "render",
          function (this: any, _args: any[], result: any) {
            const subscribers = Array.from(created.subscribers.values());
            const subscriber = subscribers[subscribers.length - 1];
            if (!subscriber || !containsRestart(this?.props?.children)) return result;
            try {
              const restarted = addRestartActions(result, subscriber.labels(), subscriber.restart);
              return typeof subscriber.trimmed === "function" ? subscriber.trimmed(restarted) : restarted;
            } catch {
              return result;
            }
          },
        );
        Object.defineProperty(target, PATCH_MARKER, { value: created, configurable: true });
        shared = created;
      } catch {
        try { created.patch?.unpatch?.(); } catch {}
        return null;
      }
    }
    shared.subscribers.delete(owner);
    shared.subscribers.set(owner, { labels, restart, trimmed });
    sharedPatches.add(shared);
    return shared;
  };

  const refreshInstance = (instance: any, row: HTMLElement) => {
    if (refreshedInstances.has(instance)) return;
    refreshedInstances.add(instance);
    const view = row.ownerDocument.defaultView ?? window;
    let frame: number | undefined;
    const refresh = () => {
      if (disposed) return;
      const mounted = row.isConnected || Array.from(
        row.ownerDocument.querySelectorAll<HTMLElement>("[role='menuitem']"),
      ).some((candidate) => powerMenuInstance(candidate) === instance);
      if (mounted) {
        try { instance.forceUpdate(); } catch {}
      }
    };
    const cancel = () => {
      view.clearTimeout(timeout);
      if (frame !== undefined) view.cancelAnimationFrame(frame);
    };
    const timeout = view.setTimeout(() => {
      refresh();
      frame = view.requestAnimationFrame(() => {
        refresh();
        pendingRefreshes.delete(cancel);
      });
    }, 0);
    pendingRefreshes.add(cancel);
  };

  const patchRow = (row: HTMLElement) => {
    const instance = powerMenuInstance(row);
    if (!instance) return;
    // Some Steam components bind render on the instance. Patching only their
    // prototype cannot update the menu that is already mounted.
    const target = Object.prototype.hasOwnProperty.call(instance, "render")
      ? instance : Object.getPrototypeOf(instance);
    if (!target) return;
    if (!attachPatch(target)) return;
    // A new instance can mount after prototype discovery but before the first
    // refresh. It still needs its own refresh even when the prototype is patched.
    refreshInstance(instance, row);
  };
  const patchDocument = (doc: Document) => {
    for (const row of Array.from(doc.querySelectorAll<HTMLElement>("[role='menuitem']"))) patchRow(row);
  };

  const bind = () => {
    const activeDocuments = new Set<Document>();
    for (const win of steamWindows()) {
      bindNativeMenuManager(win);
      let doc: Document;
      try { doc = win.document; } catch { continue; }
      if (!doc.documentElement) continue;
      activeDocuments.add(doc);
      patchDocument(doc);
      if (observers.has(doc)) continue;
      const Observer = (win as any).MutationObserver as typeof MutationObserver;
      if (!Observer) continue;
      // 3.4.21 (Y0e, the Library's slowness): every mutation batch ran patchDocument, a [role='menuitem'] scan of the
      // whole document, many times a frame while Steam's virtualized Library grid re-rendered. Batches are gathered and
      // only the added nodes are searched, once a frame (the 500 ms bind still sweeps the whole document).
      let added: Element[] = [], whole = false, frame: number | undefined;
      const flush = () => {
        frame = undefined;
        const nodes = added, all = whole; added = []; whole = false;
        const started = Date.now();
        if (all) patchDocument(doc);
        else for (const node of nodes) {
          try {
            if (!node.isConnected) continue;
            const rows = node.matches?.("[role='menuitem']") ? [node] : Array.from(node.querySelectorAll?.("[role='menuitem']") ?? []);
            for (const row of rows) patchRow(row as HTMLElement);
          } catch { /* The next bind sweeps it. */ }
        }
        try { perfCount("power-menu-rows", Date.now() - started); } catch { /* Not counted. */ }
      };
      const observer = new Observer((records: MutationRecord[]) => {
        // A batch that does not say what it added (or too many nodes) is a sweep of the whole document, as before.
        if (!Array.isArray(records)) whole = true;
        else for (const record of records) record.addedNodes?.forEach(node => { if (node.nodeType !== 1) return; if (added.length < 400) added.push(node as Element); else whole = true; });
        if ((added.length || whole) && frame === undefined) { try { frame = win.requestAnimationFrame(flush); } catch { flush(); } }
      });
      observer.observe(doc.documentElement, { childList: true, subtree: true });
      observers.set(doc, observer);
    }
    for (const [doc, observer] of observers) {
      if (activeDocuments.has(doc)) continue;
      observer.disconnect();
      observers.delete(doc);
    }
  };

  bind();
  const timer = window.setInterval(bind, 500);
  return () => {
    disposed = true;
    window.clearInterval(timer);
    managerPatches.forEach((patch) => { try { patch.unpatch(); } catch {} });
    managerPatches.clear();
    pendingRefreshes.forEach((cancel) => cancel());
    pendingRefreshes.clear();
    observers.forEach((observer) => observer.disconnect());
    observers.clear();
    sharedPatches.forEach((shared) => {
      shared.subscribers.delete(owner);
      if (shared.subscribers.size > 0) return;
      const target = shared.patch?.object;
      try { if (target?.[PATCH_MARKER] === shared) delete target[PATCH_MARKER]; } catch {}
      try { if (!shared.patch?.hasUnpatched) shared.patch?.unpatch?.(); } catch {}
    });
    sharedPatches.clear();
  };
}
