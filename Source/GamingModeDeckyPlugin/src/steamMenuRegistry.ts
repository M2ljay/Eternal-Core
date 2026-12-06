// SPDX-License-Identifier: BSD-3-Clause
// Copyright (c) LoZazaMastro, Necrosiak, Steam Deck Homebrew.
// Shared menu contract v1; full notice: third-party/steam-menu/LICENSE.
import {SP_REACT} from "./decky";
const {createElement,useSyncExternalStore}=SP_REACT;
import { findInReactTree, getReactRoot } from "@decky/ui";
import { coreNote } from "./coreNotes";

// `hide` (Eternal Core 3.3.11): an entry that adds no item but leaves out native items it matches (Friends & Chat).
// 3.3.12 (TV: a blank row after Library, and Friends & Chat still there): a hiding entry is kept in `hiders`, never in
// the shared `entries` map. Discord's copy of this registry (Eternal-Assemble, implementation "decky-patch-v1") does not
// know `hide`: when it owned the menu it drew the hiding entry as an item with no label and no icon (the blank row at
// position 3, right after Library) and left Friends & Chat in. Older implementations only ever read `entries`.
// `after` (Eternal Core 3.3.17): the entry goes right after the native item it matches (the running game's row) instead
// of at the shared position; with no match it is left out. Copies that do not know `after` draw it at the position.
// `when` (Eternal Core, in-game): an entry drawn only while it answers true (the navigation-column Walkthrough, the fallback
// for the game column's own entry, coreGameColumn.ts). Copies that do not know `when` always draw it.
type Entry = { id: string; label: string; route: string; icon: any; order: number; onSecondary?: () => void; hide?: (item: any, items?: any[]) => boolean; after?: (item: any) => boolean; when?: () => boolean };
type State = { entries: Map<string, Entry>; dispose?: () => void; timer?: any; revision?: number;
  implementation?: number | string; current?: () => boolean; sequence?: number; listeners?: Set<() => void>; unobserveEntries?: () => void;
  hiders?: Map<string, Entry> };
const REVISION = 3; // Registry/cleanup ABI remains compatible with installed Discord v3.
const IMPLEMENTATION = 6; // 5: entries that hide native items. 6: hiders kept apart; Core takes the menu back to apply them.
const KEY = "__necroSteamMenuV1";
// Eternal Core, in-game: Core's patch for the running game's own column (coreGameColumn.ts), run on the main menu's
// output. Only Core's implementation of this registry knows it.
let gameColumn: ((output: any) => any) | undefined;
export function setSteamMenuGameColumn(patch: ((output: any) => any) | undefined) { gameColumn = patch; }
const drawnNow = (entry: Entry) => { if (typeof entry.when !== "function") return true; try { return entry.when() !== false; } catch { return true; } };
const state = (): State => ((window as any)[KEY] ||= { entries: new Map() });
const ownedItem = (item: any) => String(item?.key || "").startsWith("necro-menu:")
  || (item?.key === "steamcord" && item?.props?.route === "/discord");
const isItem = (item: any) => item?.props?.label && (item.props.onFocus || item.props.onGamepadFocus) && item.props.route;

function surface() {
  const root = document.getElementById("root");
  if (!root) return null;
  const stored: any = getReactRoot(root);
  const current = stored?.stateNode?.current || stored;
  const node: any = findInReactTree(current, (item: any) => item?.memoizedProps?.navID === "MainNavMenuContainer");
  const parent = node?.return;
  if (typeof parent?.type !== "function" || typeof parent?.elementType !== "function") return null;
  // A fiber's .type is disposable: React can reconstruct it on the next render.
  // The native memo component is the stable owner used again for future fibers.
  for (let memo = parent.return; memo; memo = memo.return) {
    const owner = memo.elementType;
    if (owner?.$$typeof === Symbol.for("react.memo") && typeof owner.type === "function")
      return { parent, memo, owner };
  }
  return null;
}

// Copy only the changed element/portal branch. No mutation of frozen React props,
// DOM insertion, focus manipulation, or unrelated native menu items.
function replace(tree: any, predicate: (item: any) => boolean, change: (item: any) => any): any {
  if (!tree || typeof tree !== "object") return tree;
  if (predicate(tree)) return change(tree);
  if (Array.isArray(tree)) {
    const values = tree.map(item => replace(item, predicate, change));
    return values.some((item, index) => item !== tree[index]) ? values : tree;
  }
  if (tree.props && "children" in tree.props) {
    const children = replace(tree.props.children, predicate, change);
    return children === tree.props.children ? tree : { ...tree, props: { ...tree.props, children } };
  }
  if ("children" in tree) {
    const children = replace(tree.children, predicate, change);
    return children === tree.children ? tree : { ...tree, children };
  }
  return tree;
}

// 3.3.13 (TV: the controller cursor sometimes lost): Core's wrappers are made once per Steam component and reused by
// every later install. Each claim used to build new `wrapper` / `renderMenu` / menu functions, so a re-install (Core
// taking the menu back from another plugin's copy, or a moment where Steam's menu was not found) changed the element
// types React sees and React unmounted and remounted the whole Steam menu, focus included. With the same functions a
// re-install changes nothing React can see.
type Wrappers = { original: Function; nativeType: Function; renderNative: Function; wrapper: Function };
const wrappersByOwner = new WeakMap<object, Wrappers>();
const menusByNative = new WeakMap<Function, Function>();
// What Core's copy saw in the menu's item list the last time it drew it (Core UI snapshot, "steamMenuItems"), so a TV
// snapshot shows how Steam describes each item (key, route, label, handler names) and which ones a hider matched.
export const STEAM_MENU_ITEMS_KEY = Symbol.for("core.ui.steamMenuItems");
// A native item another plugin may hide: any element in the list with props, other than a plugin's own entry. Steam's
// Friends & Chat need not carry a route (it opens the friends window) or even a label of its own (a wrapper component
// that draws Steam's item with an unread count), so `isItem` (label + focus handler + route) is not required.
const hidable = (item: any) => !!item && typeof item === "object" && !!item.props && !ownedItem(item);
const fnName = (value: any) => typeof value === "function" ? String(value.displayName || value.name || "fn") : typeof value?.type === "function" ? String(value.type.displayName || value.type.name || "memo") : typeof value;
function describeItems(items: any[], hiddenItems: Set<any>) {
  try {
    (window as any)[STEAM_MENU_ITEMS_KEY] = items.slice(0, 24).map((item: any) => ({
      key: String(item?.key ?? ""), route: typeof item?.props?.route === "string" ? item.props.route : undefined,
      label: typeof item?.props?.label === "string" ? item.props.label : undefined, type: fnName(item?.type),
      handlers: item?.props ? Object.keys(item.props).filter(name => /^on[A-Z]/.test(name) && typeof item.props[name] === "function") : [],
      item: !!isItem(item), hidden: hiddenItems.has(item),
    }));
  } catch { /* Diagnostics only. */ }
}
// The items every hider leaves out. A hider that would take more than one item is ignored (a wrong match must never
// empty the menu).
export function hiddenMenuItems(items: any[], hiders: Entry[]): Set<any> {
  const out = new Set<any>();
  for (const entry of hiders) {
    const matched = items.filter(item => { try { return hidable(item) && !!entry.hide!(item, items); } catch { return false; } });
    if (matched.length === 1) out.add(matched[0]);
  }
  return out;
}

function install(s: State): boolean {
  const found = surface();
  if (!found) return false;
  const { parent, memo, owner } = found;
  const nativeType = parent.elementType, renderNative = parent.type;
  const kept = wrappersByOwner.get(owner);
  // Core's wrapper may still be on the owner (dispose found no live surface): its original is the real one.
  const original = kept && owner.type === kept.wrapper ? kept.original : owner.type;
  const reuse = kept && kept.original === original && kept.nativeType === nativeType && kept.renderNative === renderNative ? kept : undefined;
  const menus = menusByNative;
  // Read through state() (one shared object), so a reused wrapper never holds an older registry.
  const subscribe = (listener: () => void) => { const live = state(); (live.listeners ||= new Set()).add(listener); return () => { live.listeners?.delete(listener); }; };
  const snapshot = () => state().sequence || 0;
  const menuWrapper = (native: Function) => {
    let wrapped = menus.get(native);
    if (wrapped) return wrapped;
    wrapped = function(this: any, ...args: any[]) {
      useSyncExternalStore(subscribe, snapshot, snapshot);
      const result = native.apply(this, args);
      const s = state();
      return replace(result, value => Array.isArray(value) && value.some(isItem), items => {
        const all = [...s.entries.values()];
        const hiders = [...all, ...(s.hiders?.values() ?? [])].filter(entry => typeof entry.hide === "function");
        const hiddenItems = hiddenMenuItems(items, hiders);
        const hidden = (item: any) => hiddenItems.has(item);
        describeItems(items, hiddenItems);
        if (hiders.length && !hiddenItems.size) try { coreNote("steam-menu-hide", `[Core] Steam menu: nothing hidden; items: ${items.filter(hidable).map((item: any) => `${String(item.key ?? "")}|${String(item.props?.route ?? "")}|${fnName(item.type)}`).join(", ")}`); } catch { /* Diagnostics only. */ }
        const clean = items.filter((item: any) => !ownedItem(item) && !hidden(item));
        const template = clean.find(isItem);
        if (!template) return items;
        const entries = all.filter(entry => typeof entry.hide !== "function").filter(drawnNow).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
        const anchored = entries.filter(entry => typeof entry.after === "function"), placed = entries.filter(entry => typeof entry.after !== "function");
        let position = 3;
        try { position = Number(localStorage.getItem("STEAMCORD_MENU_POSITION") || 3); } catch {}
        if (!Number.isFinite(position) || position < 1 || position > 9) position = 3;
        const indexes = clean.flatMap((item: any, index: number) => isItem(item) ? [index] : []);
        const index = position === 9 ? indexes[indexes.length - 1] + 1 : (indexes[position - 1] ?? indexes[indexes.length - 1] + 1);
        const element = (entry: Entry) => createElement(template.type, {
          key: "necro-menu:" + entry.id, route: entry.route, label: entry.label,
          ...(template.props.onGamepadFocus ? { onGamepadFocus: template.props.onGamepadFocus } : { onFocus: template.props.onFocus }),
          ...(entry.onSecondary ? { onSecondaryActionDescription: "Change Position", onSecondaryButton: entry.onSecondary } : {}),
          ...(template.props.icon ? { icon: entry.icon } : { children: entry.icon }),
        });
        clean.splice(index, 0, ...placed.map(element));
        for (const entry of anchored.reverse()) {
          const at = clean.findIndex((item: any) => { try { return !ownedItem(item) && !!entry.after!(item); } catch { return false; } });
          if (at >= 0) clean.splice(at + 1, 0, element(entry));
        }
        return clean;
      });
    };
    menus.set(native, wrapped);
    return wrapped;
  };
  let wrapper: Function;
  if (reuse) wrapper = reuse.wrapper;
  else {
    const renderMenu = function(this: any, ...args: any[]) {
      const output = renderNative.apply(this, args);
      const element = output?.props?.children?.props?.children?.[0];
      if (typeof element?.type !== "function") return output;
      const menu = replace(output, item => item === element, item => ({ ...item, type: menuWrapper(element.type) }));
      // Eternal Core, in-game: the game's own column (its sibling) carries Core's game entries.
      if (!gameColumn) return menu;
      try { return gameColumn(menu); } catch { return menu; }
    };
    wrapper = function(this: any, ...args: any[]) {
      const output = original.apply(this, args);
      return replace(output, item => item?.type === nativeType, item => ({ ...item, type: renderMenu }));
    };
    wrappersByOwner.set(owner, { original, nativeType, renderNative, wrapper });
  }
  owner.type = wrapper;
  if (memo.type === original) memo.type = wrapper;
  if (memo.alternate?.type === original) memo.alternate.type = wrapper;
  // 3.3.13: no walk of Steam's whole React tree here (Core's 5 s refresh asks this): the owner is Steam's one menu
  // component, so Core's wrapper on it is the answer.
  s.current = () => owner.type === wrapper;
  s.dispose = () => {
    const active = surface();
    if (active && active.owner === owner) {
      if (active.memo.type === wrapper) active.memo.type = original;
      if (active.memo.alternate?.type === wrapper) active.memo.alternate.type = original;
    }
    if (owner.type === wrapper) owner.type = original;
    if (memo.type === wrapper) memo.type = original;
    if (memo.alternate?.type === wrapper) memo.alternate.type = original;
    s.current = undefined;
    if(!s.entries.size&&!s.hiders?.size)s.unobserveEntries?.();
  };
  return true;
}

function changed(s: State) { s.sequence = (s.sequence || 0) + 1; for (const listener of [...s.listeners!]) listener(); }
function observeEntries(s: State) {
  if(s.unobserveEntries)return;
  const entries=s.entries, set=entries.set, remove=entries.delete;
  const setDescriptor=Object.getOwnPropertyDescriptor(entries,"set"), removeDescriptor=Object.getOwnPropertyDescriptor(entries,"delete");
  // Observe this one shared registry, not Map.prototype. Legacy Discord v3
  // writes the same map and otherwise cannot notify an already mounted menu.
  const write=function(this:Map<string,Entry>,key:string,value:Entry){const previous=this.get(key);const result=set.call(this,key,value);if(this===entries&&previous!==value)changed(s);return result;};
  const erase=function(this:Map<string,Entry>,key:string){const result=remove.call(this,key);if(this===entries&&result){changed(s);if(!entries.size)queueMicrotask(()=>{if(!entries.size&&!s.dispose&&!s.timer)s.unobserveEntries?.();});}return result;};
  Object.defineProperty(entries,"set",{value:write,configurable:true,writable:true});
  Object.defineProperty(entries,"delete",{value:erase,configurable:true,writable:true});
  s.unobserveEntries=()=>{
    if(entries.set===write){if(setDescriptor)Object.defineProperty(entries,"set",setDescriptor);else delete (entries as any).set;}
    if(entries.delete===erase){if(removeDescriptor)Object.defineProperty(entries,"delete",removeDescriptor);else delete (entries as any).delete;}
    s.unobserveEntries=undefined;
  };
}
// This implementation owns the Steam menu (another plugin's copy, or an older one, is disposed through the contract's
// own `dispose`); then it is installed, retrying while Steam's menu is not mounted yet.
function claim(s: State) {
  if (s.revision !== REVISION || s.implementation !== IMPLEMENTATION || s.current?.() === false) {
    clearInterval(s.timer); s.timer = undefined;
    try { s.dispose?.(); } catch {} s.dispose = undefined;
    s.revision = REVISION; s.implementation = IMPLEMENTATION;
  }
  if (!s.dispose && !s.timer) {
    let attempts = 0;
    const attempt = () => {
      try { if (install(s)) { clearInterval(s.timer); s.timer = undefined; return; } }
      catch (error) { console.debug("[Steam menu] integration unavailable", error); }
      if (++attempts >= 30) { clearInterval(s.timer); s.timer = undefined; }
    };
    s.timer = setInterval(attempt, 2000); attempt();
  }
}
export function registerSteamMenu(entry: Entry): () => void {
  const s = state();
  s.listeners ||= new Set();
  s.hiders ||= new Map();
  observeEntries(s);
  claim(s);
  const hider = typeof entry.hide === "function";
  if (hider) { s.hiders.set(entry.id, entry); changed(s); }
  else s.entries.set(entry.id, entry);
  return () => {
    if (hider) {
      if (s.hiders?.get(entry.id) !== entry) return;
      s.hiders.delete(entry.id); changed(s);
    } else {
      if (s.entries.get(entry.id) !== entry) return;
      s.entries.delete(entry.id);
    }
    if (s.entries.size || s.hiders?.size) return;
    clearInterval(s.timer); s.timer = undefined;
    s.dispose?.(); s.dispose = undefined;
    s.unobserveEntries?.();
  };
}

// 3.3.12: while Core hides a native item, Core's implementation must be the one drawing the menu. Discord re-registers
// (and takes the menu with its own copy) whenever it reloads; Core's periodic refresh calls this to take it back. The
// entries other plugins registered are kept and drawn the same way. Answers whether a takeover was needed.
export function reclaimSteamMenu(): boolean {
  const s = state();
  if (!s.hiders?.size) return false;
  const foreign = s.implementation !== IMPLEMENTATION || s.revision !== REVISION || s.current?.() === false;
  if (!foreign) return false;
  claim(s);
  return true;
}

// Eternal Core, in-game: draws the menu again (an entry's `when` changed: the game column took the Walkthrough).
export function refreshSteamMenu(): void {
  const s = state();
  if (!s.listeners) return;
  try { changed(s); } catch { /* The next render picks it up. */ }
}
