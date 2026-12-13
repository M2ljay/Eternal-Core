// Eternal Core 3.4.8 (QUEUE item 66, docs/eternal/SETTINGS-MERGE.md, approved by Vonn on Dec 5): Core's settings inside
// Steam's own Settings page. The pure half: recognising Steam's settings list by its structure and composing the merged
// list. coreSettingsMerge.tsx does the drawing and the route patch.
//
// Steam's Settings page is a sidebar of pages ({ title, content, route?, identifier?, icon? }, or the string
// "separator"). It is recognised by that shape alone, never by its text (Steam runs in many languages):
//   - an element whose props.pages is an array of at least SETTINGS_MIN_PAGES entries, every one either "separator" or
//     an object with a title and content (or a route / link).
// A Steam page is matched to one of Core's categories by the last part of its route or its identifier ("audio",
// "display", "controller", "notifications"), which are route names, not words on screen.
//
// The merged list (Vonn's decisions):
//   1. Core's group first: Voice, Home Assistant, Look, Power & performance, then the links Health and Updates; plus any
//      merged category whose Steam page was not found (so nothing of Core's goes missing).
//   2. A separator after the group, only if Steam's own list already uses separators (proof this Steam draws them).
//   3. Steam's pages, in Steam's order; the four matching ones get Core's card above Steam's own content.
// When no list is found the page is Steam's own (the caller leaves the tree alone).

export const SETTINGS_MIN_PAGES = 4;
export type SettingsPageLike = { title?: unknown; content?: unknown; route?: unknown; identifier?: unknown; link?: unknown; icon?: unknown; [key: string]: unknown };
export type SettingsEntry = SettingsPageLike | "separator";

// Core's Settings categories (dashboardSections.ts SETTINGS_CATEGORIES) that join a Steam page, by the Steam page's
// route name.
// 3.5 (3.4.9 tour 31: "Controller" stood both in Core's group and as Steam's own row): Steam's Controller page is not
// always routed "controller"; any route name that names a controller or gamepad joins it (`match`), so Core's
// controller settings sit on Steam's page (the merge) and join Core's group only when Steam has no such page.
export const MERGED_CATEGORIES: ReadonlyArray<{ category: string; steam: readonly string[]; match?: RegExp }> = [
  { category: "sound", steam: ["audio", "sound"] },
  { category: "display", steam: ["display"] },
  { category: "controller", steam: ["controller", "controllers"], match: /controller|gamepad/ },
  { category: "notifications", steam: ["notifications"] },
  // 3.4.20 (QUEUE-3.4.15 X1, X18, Vonn's decision): the Updates page retires; Core's, Windows' and the drivers' updates
  // (with Core's About) sit on Steam's own System page, beside Steam's updates. A link that names "updates" opens it.
  { category: "updates", steam: ["system"] },
];
export function matchesCategory(entry: { steam: readonly string[]; match?: RegExp }, key: string): boolean {
  return !!key && (entry.steam.includes(key) || !!entry.match?.test(key));
}
// 3.4.11 (3.4.10 tour 33: "Controller" still stood twice, so Steam's Controller page answered to none of 3.4.10's names:
// the snapshot holds no route, so the real one is unknown). A page answers to a category when any of its names does:
// every fixed part of its route and its link (not only the last, which may be a parameter such as ":section"), and its
// identifier. Last of all, by its title: a Steam page whose title is exactly the title Core gives that category in the
// same language (the very duplicate the user sees) is that category's page. The snapshot now records the list
// (`settingsMerge.pages`), so the next tour shows what Steam really uses.
export function pageKeys(page: SettingsEntry): string[] {
  if (!isObject(page)) return [];
  const keys: string[] = [];
  const add = (value: unknown) => { const key = typeof value === "string" ? value.trim().toLowerCase() : ""; if (key && !keys.includes(key)) keys.push(key); };
  add(pageKey(page));
  for (const path of [page.route, page.link]) {
    if (typeof path !== "string") continue;
    for (const part of path.split(/[?#]/)[0].split("/")) if (part && !part.startsWith(":")) add(part.replace(/\?$/, ""));
  }
  add(page.identifier);
  return keys.filter(key => key !== "settings");
}
// A page title as plain text (Steam passes a string; a one-child element is read through), lower-case and trimmed.
export function titleText(title: unknown, depth = 0): string {
  if (typeof title === "string") return title.replace(/\s+/g, " ").trim().toLowerCase();
  if (depth < 3 && isObject(title) && isObject(title.props)) return titleText((title.props as Record<string, unknown>).children, depth + 1);
  return "";
}
export type CategoryTitles = Readonly<Record<string, readonly string[]>>;
export function matchesPage(entry: { category: string; steam: readonly string[]; match?: RegExp }, page: SettingsEntry, titles?: CategoryTitles): "route" | "title" | undefined {
  if (pageKeys(page).some(key => matchesCategory(entry, key))) return "route";
  const title = isObject(page) ? titleText(page.title) : "";
  const wanted = (titles?.[entry.category] ?? []).map(value => titleText(value)).filter(Boolean);
  return title && wanted.includes(title) ? "title" : undefined;
}
// Each page of Core's group carries its own icon (3.5, tour 31: every row showed the same crimson dot), drawn in Steam's
// monochrome sidebar style by coreSettingsMerge.tsx.
export const GROUP_ICONS: Readonly<Record<string, string>> = {
  voice: "mic", "home-assistant": "house", look: "palette", power: "power", health: "heart-pulse", updates: "download", plugins: "plug", system: "chip", "task-manager": "windows",
  streaming: "cast", backup: "archive",
  sound: "speaker", display: "display", controller: "gamepad", notifications: "bell",
};
// Core's own group, top to bottom. "health", "updates" and "plugins" are links to the Core Dashboard.
// 3.4.15 (item 26, Vonn's decision: the Quick Access Plugins tab is gone): the plugin store, the plugins and their updates
// are reached from Settings (this link) and the Dashboard's Plugins page.
// 3.4.16 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): Updates, Plugins, Health and System are Core's own pages
// here (no longer links into the Dashboard), each drawn by coreSettingsMerge.tsx corePage.
// 3.4.17 (QUEUE-3.4.15 G8): Task manager, the last of the Dashboard's pages, joins them.
// 3.4.17 (tour 3.4.16 U2: "Updates & plugins" and "Plugins" side by side, and two "System" entries): Plugins is part of
// Updates & plugins (one page: what waits, then every plugin and the store), and Core's System is "Startup & streaming"
// (hubCopy systemPage), so Steam's own System is the only System. A link that names "plugins" opens Updates & plugins.
// 3.4.20 (QUEUE-3.4.15 X1, Gemini's restructure, and X18, Vonn's decisions): Voice, Home Assistant, Look, Power,
// Streaming, Plugins, Health. Updates retires into Steam's System page (MERGED_CATEGORIES "updates"), Task manager into
// Health, Startup & streaming into Power (startup mode) and Streaming; Plugins is its own page again.
// 3.5.1 (Mark V, docs/eternal/BACKUP.md): Backup, the whole-console backup and restore, after Health.
export const CORE_GROUP: readonly string[] = ["voice", "home-assistant", "look", "power", "streaming", "plugins", "health", "backup"];
export const CORE_LINKS: readonly string[] = [];
// The pages that draw a whole section (not a settings card): coreSettingsMerge.tsx corePage.
export const CORE_SECTION_PAGES: readonly string[] = ["streaming", "plugins", "health", "backup"];
// Pages folded into another: a link to the key opens the value. 3.4.20 (X1, X18): every link that opened a retired page
// opens its new place (Task manager in Health; the old System page's streaming in Streaming).
export const CORE_PAGE_ALIASES: Readonly<Record<string, string>> = { "task-manager": "health", system: "streaming" };
export const corePageFor = (category: string | undefined) => category ? CORE_PAGE_ALIASES[category] ?? category : category;
// Core's pages are told from Steam's by this identifier prefix (and route name, when Steam's pages have routes).
export const CORE_PAGE_PREFIX = "core-";

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const present = (value: unknown) => value !== undefined && value !== null && value !== false && value !== "";

export function isSettingsEntry(entry: unknown): boolean {
  if (entry === "separator") return true;
  if (!isObject(entry)) return false;
  return present(entry.title) && (present(entry.content) || typeof entry.route === "string" || typeof entry.link === "string");
}
export function isSettingsPages(pages: unknown): pages is SettingsEntry[] {
  if (!Array.isArray(pages)) return false;
  const real = pages.filter(entry => entry !== "separator");
  return real.length >= SETTINGS_MIN_PAGES && pages.every(isSettingsEntry);
}

// The route name of a page: the last part of its route, else its identifier, lower-case ("/settings/audio" -> "audio").
export function pageKey(page: SettingsEntry): string {
  if (!isObject(page)) return "";
  const route = typeof page.route === "string" ? page.route.replace(/\/+$/, "").split("/").pop() ?? "" : "";
  const value = route && !route.startsWith(":") ? route : typeof page.identifier === "string" ? page.identifier : "";
  return value.trim().toLowerCase();
}
// The route prefix Steam's pages share ("/settings/"), when they have routes; Core's pages then get routes beside them.
export function routePrefix(pages: readonly SettingsEntry[]): string | undefined {
  for (const page of pages) {
    if (!isObject(page) || typeof page.route !== "string") continue;
    const match = /^(\/[^?#]*\/)[^/?#]+\/?$/.exec(page.route);
    if (match) return match[1];
  }
  return undefined;
}
export const isCorePage = (page: SettingsEntry) => isObject(page) && typeof page.identifier === "string" && page.identifier.startsWith(CORE_PAGE_PREFIX);

export type MergePlan = {
  group: string[];               // Core's group, top to bottom (categories and links)
  merged: Record<number, string>; // index in Steam's list -> Core category drawn above that page
  separator: boolean;
  prefix?: string;
  via: Record<string, "route" | "title">; // how each merged category found its Steam page
};
export function planMerge(pages: readonly SettingsEntry[], titles?: CategoryTitles): MergePlan | undefined {
  if (!isSettingsPages(pages) || pages.some(isCorePage)) return undefined;
  const merged: Record<number, string> = {};
  const via: Record<string, "route" | "title"> = {};
  const missing: string[] = [];
  for (const entry of MERGED_CATEGORIES) {
    const { category } = entry;
    // Names first over the whole list, then titles: a page found by its route always wins over one found by its words.
    let how: "route" | "title" | undefined;
    let index = pages.findIndex((page, at) => !(at in merged) && matchesPage(entry, page) === "route");
    if (index >= 0) how = "route";
    else {
      index = pages.findIndex((page, at) => !(at in merged) && matchesPage(entry, page, titles) === "title");
      if (index >= 0) how = "title";
    }
    if (index >= 0 && how) { merged[index] = category; via[category] = how; } else missing.push(category);
  }
  // The settings pages first (a category with no Steam page joins them), then the section pages (3.4.16) and any link.
  const tail = (id: string) => CORE_LINKS.includes(id) || CORE_SECTION_PAGES.includes(id);
  const group = [...CORE_GROUP.filter(id => !tail(id)), ...missing, ...CORE_GROUP.filter(tail)];
  return { group, merged, separator: pages.includes("separator"), prefix: routePrefix(pages), via };
}

// What the snapshot records about Steam's list (settingsMerge.pages): names and shape only, never content.
export type PageSummary = { title: string; route?: string; identifier?: string; link?: string; keys: string[]; merged?: string; via?: string };
export function summarizePages(pages: readonly SettingsEntry[], plan?: MergePlan): PageSummary[] {
  return pages.slice(0, 60).map((page, index) => {
    if (!isObject(page)) return { title: "|", keys: [] };
    const text = (value: unknown) => typeof value === "string" ? value.slice(0, 80) : undefined;
    const category = plan?.merged[index];
    return { title: titleText(page.title).slice(0, 40), route: text(page.route), identifier: text(page.identifier), link: text(page.link), keys: pageKeys(page).slice(0, 8),
      ...(category ? { merged: category, via: plan?.via[category] } : {}) };
  });
}

// The merged list. `corePage` makes Core's page for a group entry; `mergedContent` wraps a Steam page's content with
// Core's card for a category. Steam's own page objects are kept as they are except for that content.
export function mergeSettingsPages<P extends SettingsEntry>(pages: readonly P[], factories: {
  corePage: (id: string, route: string | undefined) => SettingsPageLike;
  mergedContent: (category: string, steamContent: unknown, page: P) => unknown;
  titles?: CategoryTitles;
  onPlan?: (plan: MergePlan) => void;
}): SettingsEntry[] | undefined {
  const plan = planMerge(pages, factories.titles);
  if (plan) { try { factories.onPlan?.(plan); } catch { /* Diagnostics only. */ } }
  if (!plan) return undefined;
  const group = plan.group.map(id => ({ ...factories.corePage(id, plan.prefix ? `${plan.prefix}${CORE_PAGE_PREFIX}${id}` : undefined), identifier: `${CORE_PAGE_PREFIX}${id}` }));
  const steam = pages.map((page, index) => index in plan.merged && isObject(page)
    ? { ...(page as SettingsPageLike), content: factories.mergedContent(plan.merged[index], (page as SettingsPageLike).content, page) } : page);
  return [...group, ...(plan.separator ? ["separator" as const] : []), ...steam];
}

// Steam's settings list in a rendered tree: the first element (depth-first, through children and the usual child-holding
// props) whose props.pages passes isSettingsPages. Returns the element and a function that rebuilds the tree with a
// replacement element in its place; undefined when there is none.
export type FoundPages = { element: any; replace: (next: any) => any };
export function findSettingsPages(tree: any, isElement: (node: any) => boolean, clone: (element: any, children: any) => any, depth = 0): FoundPages | undefined {
  if (depth > 40 || tree === null || tree === undefined || typeof tree !== "object") return undefined;
  if (Array.isArray(tree)) {
    for (let index = 0; index < tree.length; index += 1) {
      const found = findSettingsPages(tree[index], isElement, clone, depth + 1);
      if (found) return { element: found.element, replace: next => { const copy = tree.slice(); copy[index] = found.replace(next); return copy; } };
    }
    return undefined;
  }
  if (!isElement(tree)) return undefined;
  if (isSettingsPages(tree.props?.pages)) return { element: tree, replace: next => next };
  const children = tree.props?.children;
  if (children === undefined) return undefined;
  const found = findSettingsPages(children, isElement, clone, depth + 1);
  return found ? { element: found.element, replace: next => clone(tree, found.replace(next)) } : undefined;
}

// 3.4.8 (one control per subject): Steam's own output-device picker on its Audio page, told by what its handler does
// (the source of its change handler sets Steam's or Windows' output device), never by its words. Hidden only while
// Core's own Audio output picker is shown and usable on the same page.
export const STEAM_AUDIO_OUTPUT = /SetDefault\w*Output|SetAudioOutput|Output(?:Audio)?Device|AudioOutput|SetDefaultAudioDevice|SelectAudioDevice/i;
export const isAudioOutputHandler = (source: unknown) => typeof source === "string" && source.length > 0 && STEAM_AUDIO_OUTPUT.test(source);
// A Steam dialog field row (gamepaddialog_Field_xxxx), not its children or label parts.
export const isFieldRowClass = (className: unknown) => typeof className === "string" && className.split(/\s+/).some(token => /_Field_[A-Za-z0-9_-]+$/.test(token) && !/_Field(Children|Label|Description)/.test(token));

// 3.4.15 (QUEUE-3.4.15 item 20): where "Settings" opens in Steam Settings > Core, from what the merge saw (coreSettingsMerge.tsx
// settingsMergeStatus). A page of Core's group by its own route; a merged category (Sound, Display, Controller,
// Notifications) by the Steam page Core's card sits on; nothing named: Core's group (its first page). Before the merge
// has drawn: Steam Settings itself, or the route Core's page will have.
export type MergeStatus = { active: boolean; route?: string; pages?: PageSummary[]; group?: string[] };
// 3.4.17 (tour 3.4.16 U7: settings-core-controller "page not reached", Steam showed Core's first page): a Steam page
// whose route carries parameters and that has no concrete link cannot be reached by a route at all ("/settings/controller"
// matches no page and Steam falls back to the first). Such a page is opened by its sidebar row instead: this answers the
// row's title (as the plan recorded it, lower case), or undefined when the route reaches the page.
export function sidebarTitleFor(status: MergeStatus, category?: string): string | undefined {
  if (!category) return undefined;
  const merged = status.pages?.find(page => page.merged === category);
  if (!merged) return undefined;
  const fixed = (path: unknown) => typeof path === "string" && path.startsWith("/") && !/\/:/.test(path);
  if (fixed(merged.link) || fixed(merged.route)) return undefined;
  return merged.title || undefined;
}
// 3.4.18 (tour 3.4.17 V6: settings-core-controller still "page not reached", Steam on Core's first page, Voice): the
// sidebar row was looked for by the plan's title alone, and a title that is not the words Steam draws (a token, a title
// element) found no row, so nothing was clicked. The row is also known by its place: Core's group rows first, then
// Steam's own pages in their order, separators drawn as no row (summarizePages records one as "|"). This answers that
// place among the rows, or undefined when the category is not a merged Steam page.
export function sidebarRowIndexFor(status: MergeStatus, category?: string): number | undefined {
  if (!category || !status.pages) return undefined;
  let row = status.group?.length ?? 0;
  for (const page of status.pages) {
    if (page.title === "|" && !page.route && !page.link) continue;
    if (page.merged === category) return row;
    row++;
  }
  return undefined;
}
// Whether a sidebar row's words name the page: the same words, or the title the row starts with (a row may carry a badge
// or a count after its name). Lower case, spaces folded.
export function sidebarRowMatches(rowText: string, title: string): boolean {
  const fold = (text: string) => text.replace(/\s+/g, " ").trim().toLowerCase();
  const row = fold(rowText), wanted = fold(title);
  return !!wanted && (row === wanted || row.startsWith(`${wanted} `));
}
export function coreSettingsRoute(status: MergeStatus, category?: string): string {
  const first = status.route;
  const prefix = first ? first.replace(/[^/]+\/?$/, "") : "/settings/";
  if (!category) return first ?? "/settings";
  const merged = status.pages?.find(page => page.merged === category && (typeof page.route === "string" || typeof page.link === "string"));
  const concrete = merged ? concreteRoute(merged) : undefined;
  if (concrete) return concrete;
  return status.group?.includes(category) || !status.active ? `${prefix}${CORE_PAGE_PREFIX}${category}` : first ?? "/settings";
}
// 3.4.16 (tour 3.4.15 step 59: "/settings/controller/:type/:controllerIndex", page not reached): a Steam page's route can
// carry parameters, which Navigate takes literally. The page's link when it is concrete, else the route up to its first
// parameter ("/settings/controller"); undefined when nothing concrete is left.
export function concreteRoute(page: { route?: string; link?: string }): string | undefined {
  const fixed = (path: unknown) => typeof path === "string" && path.startsWith("/") && !/\/:/.test(path) ? path.replace(/\/+$/, "") || "/" : undefined;
  const direct = fixed(page.link) ?? fixed(page.route);
  if (direct) return direct;
  if (typeof page.route !== "string") return undefined;
  const cut = page.route.split("/:")[0].replace(/\/+$/, "");
  return cut && cut !== "/settings" && cut.startsWith("/") ? cut : undefined;
}
