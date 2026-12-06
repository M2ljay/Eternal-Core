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
export function gameColumnEntries(app: any, words: { walkthrough: string; achievements?: string },
  actions: { walkthrough: () => void; achievements?: () => void }): GameColumnEntry[] {
  const id = Number(read(() => app?.appid));
  const label = String(words?.walkthrough ?? "").trim();
  if (!(id > 0) || !label) return [];
  const shortcut = isShortcutApp(app);
  const after = shortcut ? ["achievements", "controller-settings", "resume"] : ["guides", "achievements", "details", "controller-settings", "resume"];
  const out: GameColumnEntry[] = [];
  const achievements = String(words?.achievements ?? "").trim();
  if (shortcut && achievements && typeof actions.achievements === "function")
    out.push({ id: "achievements", label: achievements, after: ["controller-settings", "resume"], action: actions.achievements });
  out.push({ id: "walkthrough", label, after, action: actions.walkthrough });
  return out;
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
export const isGameColumnElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "visible" in item.props && !("stream" in item.props) && !("instance" in item.props);
export const isGamePanelElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "instance" in item.props && "collapsible" in item.props && "focusedColumn" in item.props;
export const isGameEntriesElement = (item: any) => isElement(item) && fn(item) && hasApp(item) && "navRef" in item.props && "collapsible" in item.props && !("instance" in item.props);

export type GameColumnHook = {
  entries(app: any, instance: any): GameColumnEntry[];
  // The structure was found and the entries drawn (count), or a step found nothing.
  drawn?(app: any, count: number): void;
  missing?(stage: "panel" | "entries" | "list"): void;
};
export const CORE_INSTANCE_PROP = "coreInstance";

// The patcher the registry runs on the main menu's output. Wrappers are made once per Steam component.
export function createGameColumnPatcher(createElement: (type: any, props: any) => any, hook: GameColumnHook) {
  const columns = new WeakMap<Function, Function>(), panels = new WeakMap<Function, Function>(), lists = new WeakMap<Function, Function>();
  let armed = false, failed = false;
  const wrapList = (native: Function): Function => {
    let wrapped = lists.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, props: any, ...rest: any[]) {
      const output = native.call(this, props, ...rest);
      let entries: GameColumnEntry[] = [];
      try { entries = hook.entries(props?.app, props?.[CORE_INSTANCE_PROP]) ?? []; } catch { entries = []; }
      if (!entries.length) return output;
      let drawn = 0, found = false;
      const next = replaceIn(output, isGameEntryList, items => {
        found = true;
        const merged = insertGameEntries(items, entries, createElement);
        drawn = merged ? merged.length - items.length : items.filter((item: any) => keyOf(item).startsWith(GAME_ENTRY_PREFIX)).length;
        return merged ?? items;
      });
      if (!found) { failed = true; try { hook.missing?.("list"); } catch { /* Diagnostics only. */ } return output; }
      try { hook.drawn?.(props?.app, drawn); } catch { /* Diagnostics only. */ }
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
      if (!found) { failed = true; try { hook.missing?.("entries"); } catch { /* Diagnostics only. */ } }
      return next;
    };
    panels.set(native, wrapped);
    return wrapped;
  };
  const wrapColumn = (native: Function): Function => {
    let wrapped = columns.get(native); if (wrapped) return wrapped;
    wrapped = function (this: any, ...args: any[]) {
      const output = native.apply(this, args);
      let found = false;
      const next = replaceIn(output, isGamePanelElement, item => { found = true; return { ...item, type: wrapPanel(item.type) }; });
      if (!found && output) { failed = true; try { hook.missing?.("panel"); } catch { /* Diagnostics only. */ } }
      return next;
    };
    columns.set(native, wrapped);
    return wrapped;
  };
  return {
    // The main menu's output with the game column's component wrapped (undefined children: unchanged).
    patch(output: any): any {
      try {
        return replaceIn(output, isGameColumnElement, item => { armed = true; return { ...item, type: wrapColumn(item.type) }; });
      } catch { return output; }
    },
    // The game column has been found once and no step has failed since: Core's entries live there, not in the
    // navigation column.
    ready: () => armed && !failed,
  };
}
