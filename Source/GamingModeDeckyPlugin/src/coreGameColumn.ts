// Eternal Core, in-game (TV test on 3.4.18, Persona 3 Reload: "Walkthrough shows as one word now, but still in the wrong
// place"): Core's entries in the running game's own column of the Steam menu (Resume game ... Exit game), which Steam
// draws beside the navigation column in Big Picture's menu and in the game overlay's (MainMenu_uid<n>), instead of a
// row of the navigation column under the game (which in a game is a collapsed icon strip).
//
// How Steam draws that column (Steam's ui.js, December 2026): the main menu (the component that holds the
// MainNavMenuContainer, already wrapped by steamMenuRegistry.ts) renders [navigation list, stream column, game column];
// the game column component renders the game panel with the running app and its window instance; the panel renders
// the game's entry list: one element per entry, keyed resume, controller-settings, details, achievements, guides,
// notes, recording, exit, each Steam's own row component with { text, disabled, active, onActivate }. Core wraps those
// three components (each wrapper made once per Steam component, so React keeps their identity) and adds its entries to
// the list as Steam's own row component, right after their anchor: Walkthrough under Guides. A shortcut (a ROM) has no
// Guides or Details row in Steam's list, so its Walkthrough sits where Guides would be (after Achievements, else after
// Controller settings). Nothing found at any step: Steam's column as it is, and the navigation-column row stays (the
// registry's fallback).
//
// No imports: tests load it on its own; React's createElement is handed in.

export const GAME_ITEM_KEYS = ["resume", "controller-settings", "details", "achievements", "guides", "notes", "recording", "exit"];
export const GAME_ENTRY_PREFIX = "core-game:";
export const SHORTCUT_APP_ID_MIN = 0x80000000;
export type GameColumnEntry = { id: string; label: string; after: string[]; action: () => void };

const read = <T>(run: () => T): T | undefined => { try { return run(); } catch { return undefined; } };
const isElement = (value: any) => !!value && typeof value === "object" && "props" in value && "type" in value;
const keyOf = (value: any) => String(read(() => value?.key) ?? "");

export function isShortcutApp(app: any): boolean {
  const id = Number(read(() => app?.appid));
  return (Number.isFinite(id) && id >= SHORTCUT_APP_ID_MIN) || read(() => app?.BIsShortcut?.()) === true;
}

// The entries for a game. A Steam game: Walkthrough under Guides. A shortcut: Walkthrough where Guides would be.
// 3.4.19: a ROM (The Collector's shortcut) also gets Achievements, when The Collector can open that ROM's achievements
// (its bridge's openRomAchievements, bridge version 2): after Controller settings, with Walkthrough right below it.
// 3.4.22 (Z34, Vonn with SoulCalibur III running: the ROM's column showed neither Achievements nor Walkthrough): a ROM's
// list is Resume game, Controller settings, Achievements, Guides, Walkthrough, Notes, Game Recording, Exit game.
// Achievements no longer waits for the bridge to be there when the column renders (the runtime's action opens the ROM's
// page when the bridge is missing at that moment); Guides (Vonn's decision) is a guide search for the game in Big
// Picture's browser. All three follow Controller settings, in that order.
export function gameColumnEntries(app: any, words: { walkthrough: string; achievements?: string; guides?: string },
  actions: { walkthrough: () => void; achievements?: () => void; guides?: () => void }): GameColumnEntry[] {
  const id = Number(read(() => app?.appid));
  const label = String(words?.walkthrough ?? "").trim();
  if (!(id > 0) || !label) return [];
  const shortcut = isShortcutApp(app);
  const after = shortcut ? ["achievements", "controller-settings", "resume"] : ["guides", "achievements", "details", "controller-settings", "resume"];
  const out: GameColumnEntry[] = [];
  const achievements = String(words?.achievements ?? "").trim();
  if (shortcut && achievements && typeof actions.achievements === "function")
    out.push({ id: "achievements", label: achievements, after: ["controller-settings", "resume"], action: actions.achievements });
  const guides = String(words?.guides ?? "").trim();
  if (shortcut && guides && typeof actions.guides === "function")
    out.push({ id: "guides", label: guides, after: ["achievements", "controller-settings", "resume"], action: actions.guides });
  out.push({ id: "walkthrough", label, after, action: actions.walkthrough });
  return out;
}

// 3.4.22 (Z34): a ROM shortcut's name split into the game and its console ("Persona 4 (PS2)" -> "Persona 4", "PS2"):
// `title` is the name without its platform suffix (coreWalkthroughMenu.ts walkthroughGameName, handed in), the console
// the trailing part that was dropped, without its brackets or dash.
export function romTitleAndConsole(name: unknown, strip: (name: string) => string): { title: string; console: string } {
  const whole = String(name ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim();
  const title = String(read(() => strip(whole)) ?? whole).trim() || whole;
  const rest = whole.startsWith(title) ? whole.slice(title.length) : "";
  const platform = rest.replace(/^[\s\-\u2013\u2014|]+/, "").replace(/[()[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return { title, console: platform };
}
// The guide search a ROM's Guides row opens: "<title> <console> guide" (only the game's title and console, never
// anything about the user).
export function romGuideSearchUrl(title: unknown, platform?: unknown): string | undefined {
  const clean = (value: unknown) => String(value ?? "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  const name = clean(title);
  if (!name) return undefined;
  return `https://www.google.com/search?q=${encodeURIComponent([name, clean(platform), "guide"].filter(Boolean).join(" "))}`;
}

// The Collector's opener for one ROM's achievements (bridge version 2), when it is loaded.
export function collectorAchievementsOpener(win: any): ((appId: number) => Promise<{ ok: boolean; reason?: string }>) | undefined {
  const bridge = read(() => win?.__eternalCollectorAchievements);
  const open = read(() => bridge?.openRomAchievements);
  return typeof open === "function" ? (appId: number) => Promise.resolve(open.call(bridge, appId)) : undefined;
}

// Steam's game entry list: an array of elements, at least two keyed like Steam's game entries, each with a text and an
// onActivate.
// 3.4.24 (AD15): a row's action may be any of Steam's row handlers (onActivate on the December 2026 client; onClick or
// onOKButton on others): the row counts when it carries one of them.
export const GAME_ROW_HANDLERS = ["onActivate", "onClick", "onOKButton"];
const hasHandler = (item: any) => GAME_ROW_HANDLERS.some(name => typeof read(() => item.props[name]) === "function");
export function isGameEntryList(value: any): boolean {
  if (!Array.isArray(value)) return false;
  const rows = value.filter(item => isElement(item) && GAME_ITEM_KEYS.includes(keyOf(item)) && hasHandler(item));
  return rows.length >= 2;
}
// 3.4.24 (AD15): Core's row as a copy of Steam's own row element (its type and every prop it has), with Core's label in
// the prop that holds the template's label (text, label or title) and Core's action in each handler the template has.
export function coreRowProps(template: any, key: string, label: string, action: () => void): any {
  const props = { ...(read(() => template.props) ?? {}) };
  delete props.children; delete props.className;
  const textKey = ["text", "label", "title"].find(name => typeof props[name] === "string") ?? "text";
  const run = () => { try { action(); } catch { /* Steam's menu stays. */ } };
  const handlers = GAME_ROW_HANDLERS.filter(name => typeof props[name] === "function");
  for (const name of handlers.length ? handlers : ["onActivate"]) props[name] = run;
  return { ...props, key, [textKey]: label, disabled: false, active: false };
}

// The list with Core's entries placed after their first present anchor, as Steam's own row component. Answers undefined
// when there is nothing to add (already there, no anchor, no template).
export function insertGameEntries(items: any[], entries: GameColumnEntry[], createElement: (type: any, props: any) => any): any[] | undefined {
  if (!isGameEntryList(items) || !entries.length) return undefined;
  const template = items.find(item => isElement(item) && GAME_ITEM_KEYS.includes(keyOf(item)) && hasHandler(item) && keyOf(item) !== "controller-settings")
    ?? items.find(item => isElement(item) && GAME_ITEM_KEYS.includes(keyOf(item)) && hasHandler(item));
  if (typeof read(() => template.type) !== "function" && typeof read(() => template.type) !== "object") return undefined;
  const out = items.slice();
  let added = 0;
  for (const entry of entries) {
    const key = GAME_ENTRY_PREFIX + entry.id;
    if (out.some(item => keyOf(item) === key)) continue;
    let at = -1;
    for (const anchor of entry.after) { at = out.findIndex(item => keyOf(item) === anchor); if (at >= 0) break; }
    if (at < 0) continue;
    // After the anchor and after Core entries already placed behind it.
    while (at + 1 < out.length && keyOf(out[at + 1]).startsWith(GAME_ENTRY_PREFIX)) at++;
    out.splice(at + 1, 0, createElement(template.type, coreRowProps(template, key, entry.label, entry.action)));
    added++;
  }
  return added ? out : undefined;
}

// 3.4.23 (AC14): Steam's Controller settings row carries GAME_ROW_CONTROLLER_CLASS (Steam's row component adds its
// className prop to its own classes, steamui ui.js dai), so the stylesheet knows when that row has the focus (the compact
// controller card shows then) with nothing stamped after mount. Answers the same array when nothing changed.
export const GAME_ROW_CONTROLLER_CLASS = "core-game-row-controller";
export const GAME_EXTRA_KEY = "core-game:extra";
export function tagGameRows(items: any[]): any[] {
  let changed = false;
  const out = items.map(item => {
    if (!isElement(item) || keyOf(item) !== "controller-settings") return item;
    const className = String(read(() => item.props.className) ?? "");
    if (className.split(/\s+/).includes(GAME_ROW_CONTROLLER_CLASS)) return item;
    changed = true;
    return { ...item, props: { ...item.props, className: `${className} ${GAME_ROW_CONTROLLER_CLASS}`.trim() } };
  });
  return changed ? out : items;
}

// Copies only the changed branch of a React element tree (the registry's replace, kept here so tests load this alone).
export function replaceIn(tree: any, predicate: (item: any) => boolean, change: (item: any) => any, depth = 0): any {
  if (!tree || typeof tree !== "object" || depth > 40) return tree;
  if (predicate(tree)) return change(tree);
  if (Array.isArray(tree)) {
    const values = tree.map(item => replaceIn(item, predicate, change, depth + 1));
    return values.some((item, index) => item !== tree[index]) ? values : tree;
  }
  if (tree.props && "children" in tree.props) {
    const children = replaceIn(tree.props.children, predicate, change, depth + 1);
    return children === tree.props.children ? tree : { ...tree, props: { ...tree.props, children } };
  }
  return tree;
}

// The game column element in the main menu's children (props: the running app, visible, its window), the game panel in
// the column's output (props: the app, its instance, collapsible, focusedColumn) and the entry list's owner in the
// panel's output (props: the app, navRef, collapsible).
const fn = (item: any) => typeof read(() => item?.type) === "function";
const hasApp = (item: any) => Number(read(() => item?.props?.app?.appid)) > 0;
// 3.4.22 (Z31, Z34: in the game overlay's menu Core's entries never reached the column): the column element may carry
// its window instance there; it is told from the panel by the panel's own props (collapsible, focusedColumn).
export const isGameColumnElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "visible" in item.props && !("stream" in item.props)
  && !("collapsible" in item.props && "focusedColumn" in item.props) && !("navRef" in item.props);
export const isGamePanelElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "instance" in item.props && "collapsible" in item.props && "focusedColumn" in item.props;
export const isGameEntriesElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "navRef" in item.props && "collapsible" in item.props && !("instance" in item.props);

export type GameColumnHook = {
  entries(app: any, instance: any): GameColumnEntry[];
  // The structure was found and the entries drawn (count), or a step found nothing.
  drawn?(app: any, count: number): void;
  // 3.4.22: `shape`, what the step saw instead (outline: the first elements' prop names), for the log.
  missing?(stage: "column" | "panel" | "entries" | "list", shape?: string): void;
  // 3.4.23 (AC14, Vonn and Gemini 01:21): an element drawn after Steam's entries (the compact controller layout card,
  // shown while Controller settings has the focus; coreUiStyles.ts ingame-menu-3423).
  extra?(app: any, instance: any): any;
  // 3.4.24 (AD15): the running game, for a list owner hooked from its fiber that carries no app prop.
  app?(): any;
};
export const CORE_INSTANCE_PROP = "coreInstance";

// 3.4.23 (AC14): whether a React output holds an element whose props carry a running app (an appid above 0).
export function containsApp(tree: any, depth = 0): boolean {
  if (!tree || typeof tree !== "object" || depth > 30) return false;
  if (Array.isArray(tree)) return tree.some(item => containsApp(item, depth + 1));
  if (isElement(tree) && hasApp(tree)) return true;
  return containsApp(read(() => tree.props?.children), depth + 1);
}

// 3.4.22: a short outline of a React output for the "not hooked" log line: up to six elements, each its type's name and
// its prop names ("Fn(app,visible,instance)"). Never a prop's value.
export function outline(tree: any): string {
  const out: string[] = [];
  const visit = (node: any, depth: number) => {
    if (out.length >= 6 || depth > 6 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) { for (const item of node) visit(item, depth + 1); return; }
    if (!isElement(node)) return;
    const type = node.type, name = typeof type === "string" ? type : String(read(() => type?.displayName || type?.name) || "Fn");
    const keys = Object.keys(read(() => node.props) ?? {}).filter(key => key !== "children").slice(0, 8);
    out.push(`${name.slice(0, 24)}(${keys.join(",")})`);
    visit(read(() => node.props?.children), depth + 1);
  };
  try { visit(tree, 0); } catch { /* Partial. */ }
  return out.join(" ").slice(0, 400);
}

// The patcher the registry runs on the main menu's output. Wrappers are made once per Steam component.
export function createGameColumnPatcher(createElement: (type: any, props: any) => any, hook: GameColumnHook) {
  const columns = new WeakMap<Function, Function>(), panels = new WeakMap<Function, Function>(), lists = new WeakMap<Function, Function>();
  const owners = new WeakMap<Function, Function>(), wrappedOwners = new WeakSet<Function>();
  // 3.5.7 (item 1b, core3507.ts anchorOwner): the list owner's parent, wrapped so every later mount of the list is Core's.
  const parentWrappers = new WeakMap<Function, Map<Function, Function>>(), anchoredParents = new WeakSet<Function>();
  let lastAnchor = "";
  let armed = false, failed = false;
  // 3.4.22 (Z31, Z34): the entries merged into Steam's list wherever it is found (the list's owner, or a panel or column
  // that renders the list itself, as the game overlay's menu may). Answers the output (changed or not) and whether a list
  // was found. A step that finds its target clears an earlier failure (3.4.19 kept the first miss for good, so one
  // collapsed render left the column "not ready" for the rest of the session).
  const merge = (output: any, app: any, instance: any): { next: any; found: boolean } => {
    let entries: GameColumnEntry[] = [];
    try { entries = hook.entries(app, instance) ?? []; } catch { entries = []; }
    if (!entries.length) return { next: output, found: true };
    let drawn = 0, found = false;
    const next = replaceIn(output, isGameEntryList, items => {
      found = true;
      const merged = insertGameEntries(items, entries, createElement);
      drawn = merged ? merged.length - items.length : items.filter((item: any) => keyOf(item).startsWith(GAME_ENTRY_PREFIX)).length;
      const tagged = tagGameRows(merged ?? items);
      let extra: any;
      try { extra = hook.extra?.(app, instance); } catch { extra = undefined; }
      return extra && !tagged.some((item: any) => keyOf(item) === GAME_EXTRA_KEY) ? [...tagged, { ...extra, key: GAME_EXTRA_KEY }] : tagged;
    });
    if (found) { failed = false; try { hook.drawn?.(app, drawn); } catch { /* Diagnostics only. */ } }
    return { next, found };
  };
  const miss = (stage: "panel" | "entries" | "list", output: any) => {
    failed = true;
    try { hook.missing?.(stage, outline(output)); } catch { /* Diagnostics only. */ }
  };
  const wrapList = (native: Function): Function => {
    let wrapped = lists.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, props: any, ...rest: any[]) {
      const output = native.call(this, props, ...rest);
      const { next, found } = merge(output, props?.app, props?.[CORE_INSTANCE_PROP]);
      if (!found) { miss("list", output); return output; }
      return next;
    };
    lists.set(native, wrapped);
    return wrapped;
  };
  const wrapPanel = (native: Function): Function => {
    let wrapped = panels.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, props: any, ...rest: any[]) {
      const output = native.call(this, props, ...rest);
      if (output === null || output === undefined) return output;
      let found = false;
      const next = replaceIn(output, isGameEntriesElement, item => { found = true; return { ...item, type: wrapList(item.type), props: { ...item.props, [CORE_INSTANCE_PROP]: props?.instance } }; });
      if (found) { failed = false; return next; }
      // The panel drawing the list itself.
      const direct = merge(output, props?.app, props?.instance);
      if (direct.found) return direct.next;
      miss("entries", output);
      return output;
    };
    panels.set(native, wrapped);
    return wrapped;
  };
  const wrapColumn = (native: Function): Function => {
    let wrapped = columns.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, ...args: any[]) {
      const output = native.apply(this, args);
      if (output === null || output === undefined) return output;
      let found = false;
      let next = replaceIn(output, isGamePanelElement, item => { found = true; return { ...item, type: wrapPanel(item.type) }; });
      if (found) return next;
      // A column that renders the list's owner, or the list, without a panel between.
      const props = args[0];
      next = replaceIn(output, isGameEntriesElement, item => { found = true; return { ...item, type: wrapList(item.type), props: { ...item.props, [CORE_INSTANCE_PROP]: props?.instance } }; });
      if (found) { failed = false; return next; }
      const direct = merge(output, props?.app, props?.instance);
      if (direct.found) return direct.next;
      miss("panel", output);
      return output;
    };
    columns.set(native, wrapped);
    return wrapped;
  };
  // 3.4.24 (AD15, Vonn's test of 3.4.23 in Persona 3 Reload: no Walkthrough, and no "game column" line in the log at all):
  // the overlay's menu never ran through the registry's patch with a running app, so nothing was hooked. The list's own
  // owner is now found from the rows on screen (findListOwner: a row's fiber, keyed like Steam's game entries, up to the
  // component that renders them) and that one fiber (and its alternate) is given the list wrapper, the way the registry
  // patches the menu's own fiber. React keeps a fiber's type when it reuses it, so the wrapper stays for as long as the
  // menu is mounted; a remount is found again on the next look. `app` is the owner's own prop when it has one, else the
  // running game (hook.app).
  const wrapOwner = (native: Function): Function => {
    let wrapped = owners.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, props: any, ...rest: any[]) {
      const output = native.call(this, props, ...rest);
      let app = props?.app;
      if (!(Number(read(() => app?.appid)) > 0)) { try { app = hook.app?.(); } catch { app = undefined; } }
      const { next, found } = merge(output, app, props?.[CORE_INSTANCE_PROP] ?? props?.instance);
      if (!found) { miss("list", output); return output; }
      return next;
    };
    owners.set(native, wrapped);
    wrappedOwners.add(wrapped);
    return wrapped;
  };
  const patchFiber = (fiber: any): "patched" | "already" | "refused" => {
    const type = read(() => fiber?.type);
    if (typeof type !== "function" || read(() => type.prototype?.isReactComponent)) return "refused";
    if (wrappedOwners.has(type)) return "already";
    const wrapped = wrapOwner(type);
    try {
      fiber.type = wrapped;
      if (fiber.alternate && fiber.alternate.type === type) fiber.alternate.type = wrapped;
    } catch { return "refused"; }
    // 3.5.7 (item 1b, agent.log 14 Dec 22:08:21-33: the list hooked six times in 12 s, Walkthrough in and out): a fresh
    // mount of the list (Steam drawing the game panel again) had Steam's own type and lost Walkthrough until the next look.
    // The owner's parent now draws Core's wrapper itself, and the live owner fiber is matched to it (no remount).
    try { lastAnchor = anchorOwner(fiber, type, wrapped, replaceIn, parentWrappers, anchoredParents); } catch { lastAnchor = "refused"; }
    armed = true;
    return "patched";
  };
  return {
    patchFiber,
    // 3.5.7: how the last hooked list was anchored ("anchored", "already", "no parent", "refused"), for the in-game log line.
    anchor: () => lastAnchor,
    // The main menu's output with the game column's component wrapped (undefined children: unchanged).
    patch(output: any): any {
      try {
        let found = false;
        const next = replaceIn(output, isGameColumnElement, item => { found = true; armed = true; return { ...item, type: wrapColumn(item.type) }; });
        if (found) return next;
        // 3.4.23 (AC14, Vonn: Walkthrough missing under Guides in game on 3.4.22): a menu that renders the game's panel (or
        // its entry list's owner) without the column element between (the game overlay's menu on some clients) is hooked
        // at that level instead; and a menu output that holds a running app but none of these shapes is reported once
        // with its outline, so the next session's log names the shape that was there (until now that case was silent).
        const panel = replaceIn(output, isGamePanelElement, item => { found = true; armed = true; return { ...item, type: wrapPanel(item.type) }; });
        if (found) return panel;
        const list = replaceIn(output, isGameEntriesElement, item => { found = true; armed = true; return { ...item, type: wrapList(item.type) }; });
        if (found) return list;
        if (containsApp(output)) { failed = true; try { hook.missing?.("column", outline(output)); } catch { /* Diagnostics only. */ } }
        return output;
      } catch { return output; }
    },
    // The game column has been found once and no step has failed since: Core's entries live there, not in the
    // navigation column.
    ready: () => armed && !failed,
  };
}

// ---- 3.4.24 (AD15): the game list's rows found on screen, through their React fibers ----
// A DOM node's fiber (React's own expando on the node).
export function fiberOf(node: any): any {
  try { const key = Object.keys(node ?? {}).find(name => name.startsWith("__reactFiber$") || name.startsWith("__reactInternalInstance$")); return key ? node[key] : undefined; } catch { return undefined; }
}
const rowKey = (key: unknown) => typeof key === "string" && (GAME_ITEM_KEYS.includes(key) || key.startsWith(GAME_ENTRY_PREFIX));
// The game row a node belongs to: the first fiber up from it (at most `depth`) keyed like a game entry; "" when none.
export function rowKeyOf(node: any, depth = 10): string {
  let fiber = fiberOf(node);
  for (let i = 0; fiber && i < depth; i++, fiber = fiber.return) { const key = read(() => fiber.key); if (rowKey(key)) return String(key); }
  return "";
}
// The fiber keyed like a game entry above a row's node, and the component that renders it: the first function
// component up from that fiber (the element list sits in its output).
export function findListOwner(node: any, depth = 10): { row?: any; owner?: any } {
  let fiber = fiberOf(node), row: any;
  for (let i = 0; fiber && i < depth; i++, fiber = fiber.return) if (rowKey(read(() => fiber.key))) { row = fiber; break; }
  if (!row) return {};
  for (let up = row.return, i = 0; up && i < 12; up = up.return, i++) {
    const type = read(() => up.type);
    if (typeof type === "function" && !read(() => type.prototype?.isReactComponent)) return { row, owner: up };
  }
  return { row };
}
// The keys and prop names of the rows' fibers under a list owner, for the log when the list was not recognised (names
// only, never values).
export function ownerShape(owner: any): string {
  const out: string[] = [];
  const visit = (fiber: any, depth: number) => {
    for (let child = read(() => fiber?.child), n = 0; child && n < 40 && out.length < 10; child = child.sibling, n++) {
      const key = read(() => child.key);
      if (key !== null && key !== undefined) out.push(`${String(key).slice(0, 24)}(${Object.keys(read(() => child.memoizedProps) ?? {}).filter(name => name !== "children").slice(0, 6).join(",")})`);
      else if (depth < 4) visit(child, depth + 1);
    }
  };
  try { visit(owner, 0); } catch { /* Partial. */ }
  return out.join(" ").slice(0, 400);
}

// ---- 3.5.7 (item 1b, core3507.ts): the game list's parent anchored ----
export type FiberLike = { type?: any; elementType?: any; return?: FiberLike | null; alternate?: FiberLike | null; tag?: number; stateNode?: any };
const isFn = (value: unknown): value is Function => typeof value === "function";
const isClassType = (value: any) => { try { return !!value?.prototype?.isReactComponent; } catch { return false; } };
// The first function component above `fiber` (at most `depth` levels), with only host or fragment fibers between (their
// type is a string, a symbol or nothing). A memo, a class, a context or a forwardRef between them: undefined (the
// element the parent draws is then not the owner's type itself).
export function ownerParent(fiber: FiberLike | undefined, depth = 8): FiberLike | undefined {
  let up = fiber?.return ?? undefined;
  for (let i = 0; up && i < depth; i++, up = up.return ?? undefined) {
    let type: any;
    try { type = up.type; } catch { return undefined; }
    if (isFn(type)) return isClassType(type) ? undefined : up;
    if (type && typeof type === "object") return undefined;
  }
  return undefined;
}
// Wraps `parent` (its fiber and alternate) so its output draws `wrapped` where it drew `native`, and the live owner fiber
// (and its alternate) so React matches the new element against it. `replace` is coreGameColumn.ts replaceIn; `parents`
// keeps one wrapper per Steam parent component and native owner. Answers what was done.
export function anchorOwner(owner: FiberLike, native: Function, wrapped: Function, replace: (tree: any, predicate: (item: any) => boolean, change: (item: any) => any) => any,
  parents: WeakMap<Function, Map<Function, Function>>, anchored: WeakSet<Function>): "anchored" | "already" | "no parent" | "refused" {
  if (!owner || !isFn(native) || !isFn(wrapped)) return "refused";
  let elementType: any;
  try { elementType = owner.elementType; } catch { return "refused"; }
  // A memo or forwardRef owner: the parent draws the memo object, not the function; left as before.
  if (elementType !== undefined && elementType !== native && elementType !== wrapped) return "no parent";
  const parent = ownerParent(owner);
  if (!parent) return "no parent";
  let parentType: any;
  try { parentType = parent.type; } catch { return "refused"; }
  if (anchored.has(parentType)) { setElementType(owner, native, wrapped); return "already"; }
  let byOwner = parents.get(parentType);
  if (!byOwner) { byOwner = new Map(); parents.set(parentType, byOwner); }
  let parentWrapper = byOwner.get(native);
  if (!parentWrapper) {
    const nativeParent = parentType;
    parentWrapper = function (this: any, ...args: any[]) {
      const output = nativeParent.apply(this, args);
      try { return replace(output, item => !!item && typeof item === "object" && item.type === native, item => ({ ...item, type: wrapped })); } catch { return output; }
    };
    byOwner.set(native, parentWrapper);
    anchored.add(parentWrapper);
  }
  try {
    parent.type = parentWrapper;
    if (parent.alternate && parent.alternate.type === parentType) parent.alternate.type = parentWrapper;
  } catch { return "refused"; }
  setElementType(owner, native, wrapped);
  return "anchored";
}
function setElementType(owner: FiberLike, native: Function, wrapped: Function) {
  for (const node of [owner, owner.alternate]) {
    if (!node) continue;
    try { if (node.elementType === native || node.elementType === undefined) node.elementType = wrapped; if (node.type === native) node.type = wrapped; } catch { /* Frozen: Steam's next mount. */ }
  }
}
