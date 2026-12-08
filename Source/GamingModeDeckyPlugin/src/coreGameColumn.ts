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
export function isGameEntryList(value: any): boolean {
  if (!Array.isArray(value)) return false;
  const rows = value.filter(item => isElement(item) && GAME_ITEM_KEYS.includes(keyOf(item)) && typeof read(() => item.props.onActivate) === "function");
  return rows.length >= 2;
}

// The list with Core's entries placed after their first present anchor, as Steam's own row component. Answers undefined
// when there is nothing to add (already there, no anchor, no template).
export function insertGameEntries(items: any[], entries: GameColumnEntry[], createElement: (type: any, props: any) => any): any[] | undefined {
  if (!isGameEntryList(items) || !entries.length) return undefined;
  const template = items.find(item => isElement(item) && GAME_ITEM_KEYS.includes(keyOf(item)) && typeof read(() => item.props.onActivate) === "function");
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
    out.splice(at + 1, 0, createElement(template.type, { key, text: entry.label, disabled: false, active: false, onActivate: () => { try { entry.action(); } catch { /* Steam's menu stays. */ } } }));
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
  return {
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
