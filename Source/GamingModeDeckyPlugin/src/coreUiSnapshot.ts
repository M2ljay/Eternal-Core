// Eternal Core: the Core UI snapshot (docs/eternal/CORE-UI.md, "The snapshot", 3.3.4). Ground truth for Core UI's
// selectors: every selector up to 3.3.3 was inferred from Steam's readable class-map names, never observed, and the TV
// showed most of them missing. The snapshot records how each surface is really built, so the next fixes are exact.
//
// - When: a few seconds after Core UI applies, then the first time each surface opens (the Steam menu, Quick Access and
//   each of its tabs, a context menu, the Library's tab bar, a collection tile and the grid, Home, the footer and the
//   top bar), and on demand (Quick Access > Core > Look > Save Core UI snapshot).
// - What: per surface a pruned tree (at most SNAPSHOT_DEPTH levels and SNAPSHOT_NODES nodes): tag, classes, data-*
//   attribute names, the box, a few computed styles, which Core UI rule matched, and a flag on opaque layers that cover
//   more than 30% of the surface. Plus which class maps resolved and how, the selector table, the documents (main
//   window or popup), the screen size and DPR, icon sources and the CSS Loader state.
// - Never: text beyond short labels (at most 30 characters, and none at all on the grid and Home, where they would be
//   game names), input values, URLs with queries, or anything the user typed.
// - Where: the plugin backend writes it (main.py, save_core_ui_snapshot) to
//   %APPDATA%\GamingMode\diagnostics\core-ui-snapshot-YYYYMMDD-HHMMSS.json, one file per capture (3.3.11; the newest
//   20 kept), at most SNAPSHOT_MAX_BYTES each.
//
// Pure apart from what it is handed (documents, a view, the stylesheet's facts): tests drive it with fake DOMs.

import { targetSelectors, resolvedTargetTable, resolveTemplate, CORE_FOCUS_RING, CORE_TOGGLE, type CoreUiMaps } from "./coreUiStyles";
import { checkNavRow, checkCoverUnderTabs, checkCoverClip, checkCoverOnScreen, checkFocused, pageChecks, gameGeometry, homeRowGeometry, libraryChromeGeometry, type CheckResult, type GameGeometry, type HomeRowGeometry, type LibraryChrome } from "./coreUiChecks";

// 3.3.14: deeper and wider, so text on game pages and settings (8-10 levels down) is reached.
export const SNAPSHOT_DEPTH = 10;
export const SNAPSHOT_NODES = 600;
export const SNAPSHOT_MAX_BYTES = 2 * 1024 * 1024;
export const SNAPSHOT_LABEL = 30;
export const SNAPSHOT_COVER_SHARE = 0.3;
// How long after Core UI applies the first capture runs, and how long a newly opened surface settles before capture.
export const SNAPSHOT_FIRST_MS = 5000;
export const SNAPSHOT_SETTLE_MS = 1500;
export const SNAPSHOT_MIN_GAP_MS = 3000;
// 3.5.2 (speed): the automatic snapshot looks for newly opened surfaces every SNAPSHOT_SCAN_MS (or at once when Steam's
// set of documents changed), not on every one-second tick: each look queries every surface's selectors in every document
// and measures what it finds, which made the one-second loop the largest steady part of Core's time while the Library
// scrolled (3.5.1 tour: 3.5 to 5 ms/s).
export const SNAPSHOT_SCAN_MS = 4000;

// The surfaces, each found through the selector table (coreUiStyles.ts, CORE_UI_TARGETS). `labels`: whether short
// labels are recorded (menus and tabs: yes; the grid and Home: never). `perTab`: one capture per Quick Access tab.
// 3.3.15 `multi`: one record per element (keys "<id>:0".."<id>:<max-1>", plus "<id>:focused" for the one holding focus),
// for the Library's tiles, where the grid's own tree spends its node budget on the tab row before reaching a tile.
// 3.4.10: `plain`, selectors tried after the targets (Core's own pages, which no class map names).
export type SnapshotSurface = { id: string; targets: string[]; labels: boolean; perTab?: boolean; multi?: number; plain?: string[] };
export const SNAPSHOT_SURFACES: SnapshotSurface[] = [
  { id: "steam-menu", targets: ["menu"], labels: true },
  { id: "qam", targets: ["qamPanel", "qamMenu"], labels: true },
  { id: "qam-rail", targets: ["qamRail"], labels: true },
  { id: "qam-title", targets: ["qamTitle"], labels: true },
  { id: "qam-content", targets: ["qamContent"], labels: true, perTab: true },
  { id: "context-menu", targets: ["context"], labels: true },
  { id: "library-tabs", targets: ["libraryTabRow"], labels: true },
  { id: "library-collection-tile", targets: ["collectionTile"], labels: true },
  { id: "library-grid", targets: ["libraryGrid"], labels: false },
  // 3.3.15: the Library's game tiles themselves (the first 12 and the focused one; never labels).
  { id: "library-tile", targets: ["libraryCapsule"], labels: false, multi: 12 },
  { id: "home", targets: ["home"], labels: false },
  { id: "footer", targets: ["footer"], labels: true },
  { id: "top-bar", targets: ["header"], labels: false },
  // 3.3.11: Steam's game page (no labels: game names and the user's activity).
  { id: "game-hero", targets: ["gameHeader"], labels: false },
  { id: "game-playbar", targets: ["gamePlayBar"], labels: false },
  { id: "game-screen-two", targets: ["gameScreenTwo"], labels: false },
  { id: "game-section", targets: ["gameSection"], labels: false },
  // 3.3.7, a host from another plugin: The Collector's ROM game page (no labels: game names).
  { id: "collector-rom-page", targets: ["collectorRomPage"], labels: false },
  // 3.3.13 (TV: Settings still Steam's blue and no snapshot showed it): Steam's Settings page, by its class map and, when
  // that finds nothing, by the route (settingsRoute).
  { id: "settings", targets: ["settingsPage", "settingsRoute"], labels: true },
  // 3.3.13 (item 17): Steam's controller configurator (opened from a game page's controller icon).
  { id: "controller-configurator", targets: ["configurator"], labels: true },
  // 3.3.13 (item 23): any Steam page Core gives only its fallback look (its route is in "documents" and the notes).
  { id: "unrecognised-page", targets: ["fallbackPage"], labels: true },
  // 3.3.15 (rest-of-pages review): no snapshot held a switch, a Settings row's inside, Downloads or Media.
  { id: "toggle", targets: ["toggleRail"], labels: false, multi: 4 },
  { id: "settings-row", targets: ["settingsRow"], labels: true, multi: 12 },
  { id: "downloads", targets: ["downloadsPage"], labels: true },
  { id: "media", targets: ["mediaPage"], labels: false },
  // 3.3.15 (K5: Media's tiles still Steam's grey frames and blue REC badges): the tiles themselves, with their ancestors.
  { id: "media-tile", targets: ["mediaTile"], labels: false, multi: 4 },
  // 3.3.15 (N1): a pop-up toast with its ancestors (which window, which corner, what places it), recorded when it shows.
  { id: "toast", targets: ["toast"], labels: true },
  // 3.4.17 (G8): the Core Dashboard is retired; Task manager is a Steam Settings page and Usage a Quick Access pane.
  { id: "task-manager", targets: [], plain: ["[data-core-task-manager]"], labels: false },
  { id: "usage", targets: [], plain: ['[data-core-quick-panel="usage"]'], labels: true },
  // 3.4.12: Search's result tiles one by one (the first 4 and the focused one; never labels: game names).
  { id: "search-result", targets: ["searchResult"], labels: false, multi: 4 },
  { id: "media-empty", targets: [], plain: [".core-media-empty", "[data-core-downloads-route-empty]"], labels: false },
  // 3.4.24 (AD15, AD16): the game overlay's menu as Core found it (coreInGameLayout.ts applyInGame marks the game's list),
  // with its ancestors (the panel, the right column's holders), and Core's controller layout card. 3.4.23's in-game
  // snapshot held neither, so the Guides row could not be checked against it. Labels: the rows' own words only.
  { id: "ingame-list", targets: [], plain: ["[data-core-ingame-list]"], labels: true },
  { id: "ingame-preview", targets: [], plain: [".core-ingame-preview[data-core-ingame-preview]"], labels: false },
  // 3.4.26 (AN2): Steam's Library Filters dialog as Core marks it (coreLibraryFilters3426.ts), with its rows' words.
  { id: "library-filters", targets: [], plain: ["[data-core-library-filters]"], labels: true },
];

export type SnapshotView = { innerWidth?: number; innerHeight?: number; devicePixelRatio?: number; getComputedStyle?: (element: any, pseudo?: any) => any; screen?: any };

// One node of a pruned tree. Short keys keep 400 nodes per surface well inside the size cap; a style that is the
// browser default is left out.
export type SnapshotNode = {
  t: string; c?: string[]; d?: string[]; r: [number, number, number, number];
  s?: Record<string, string>; m?: string[]; cover?: 1; l?: string; k?: SnapshotNode[]; more?: number;
  // 3.3.14: `x` = text styles of an element that has its own text; `tx` = that text's length (the text itself only as
  // `l`, where labels are allowed); `f` = the element has gamepad or keyboard focus.
  x?: Record<string, string>; tx?: number; f?: 1;
  // 3.4.10: `sc` = [scrollLeft, scrollTop, scrollWidth, scrollHeight, clientWidth, clientHeight] of a box that is
  // scrolled or can scroll (the Library's tab scroller, the Dashboard's list and Steam's route scrollers); `dv` = the
  // values of Core's own data-core-* attributes (a tab row's density, a clipped tab, the open side menu).
  sc?: number[]; dv?: Record<string, string>;
};

const STYLE_KEYS: Array<[string, string, string[]]> = [
  // [short key, computed property, defaults left out]
  ["bg", "backgroundColor", ["rgba(0, 0, 0, 0)", "transparent"]],
  ["img", "backgroundImage", ["none"]],
  ["op", "opacity", ["1"]],
  ["pos", "position", ["static"]],
  ["top", "top", ["auto"]],
  ["bot", "bottom", ["auto"]],
  ["mh", "maxHeight", ["none"]],
  ["ov", "overflow", ["visible"]],
  ["z", "zIndex", ["auto"]],
  ["br", "borderRadius", ["0px"]],
  // 3.3.13 (TV: a square focus outline around rounded tiles): what draws a ring, so a snapshot can name it.
  ["ol", "outlineStyle", ["none"]],
  ["bs", "boxShadow", ["none"]],
  ["bd", "borderTopStyle", ["none"]],
  // 3.3.14: how focus lifts (transform, filter) and the border colour, so a lift and a ring can be told apart.
  ["tf", "transform", ["none"]],
  ["fl", "filter", ["none"]],
  // 3.4.24 (AD6: Steam's Play photographed 1.73x brighter than its computed fill): blends and backdrop filters.
  ["mb", "mixBlendMode", ["normal"]],
  ["bf", "backdropFilter", ["none"]],
  ["bc", "borderTopColor", ["rgba(0, 0, 0, 0)", "transparent"]],
  // 3.3.15: whether an element is drawn at all (a hidden indicator, a hint faded out).
  ["vis", "visibility", ["visible"]],
  ["dsp", "display", ["block"]],
];
// 3.3.14: text styles, recorded only on elements with their own text (the UI review needs fonts, sizes and colours).
const TEXT_KEYS: Array<[string, string]> = [
  ["fc", "color"], ["ff", "fontFamily"], ["fs", "fontSize"], ["fw", "fontWeight"], ["ls", "letterSpacing"],
  ["lh", "lineHeight"], ["tt", "textTransform"], ["ta", "textAlign"], ["to", "textOverflow"], ["ws", "whiteSpace"],
];
const TEXT_DEFAULTS: Record<string, string[]> = { ls: ["normal"], tt: ["none"], ta: ["start"], to: ["clip"], ws: ["normal"] };
export function ownTextLength(element: any): number {
  try {
    let own = "";
    for (const node of Array.from(element.childNodes ?? []) as any[]) if (node?.nodeType === 3) own += node.textContent ?? "";
    return own.replace(/\s+/g, " ").trim().length;
  } catch { return 0; }
}
export function textStylesOf(view: SnapshotView, element: any): Record<string, string> | undefined {
  let computed: any;
  try { computed = view.getComputedStyle?.(element); } catch { computed = undefined; }
  if (!computed) return undefined;
  const out: Record<string, string> = {};
  for (const [key, prop] of TEXT_KEYS) {
    const value = String(computed[prop] ?? computed[prop.replace(/[A-Z]/g, c => "-" + c.toLowerCase())] ?? "");
    if (value && !(TEXT_DEFAULTS[key] ?? []).includes(value)) out[key] = clip(value, key === "ff" ? 48 : 40);
  }
  return Object.keys(out).length ? out : undefined;
}
export function isFocused(element: any): boolean {
  try {
    const list = element.classList;
    if (typeof list?.contains === "function" ? list.contains("gpfocus") : Array.from(list ?? []).includes("gpfocus")) return true;
    const active = element.ownerDocument?.activeElement;
    return !!active && active === element && active !== element.ownerDocument?.body;
  } catch { return false; }
}
// 3.3.13: for the focused element, the same ring properties of its ::before and ::after (Steam draws focus rings there).
const RING_KEYS: Array<[string, string]> = [["ol", "outlineStyle"], ["bs", "boxShadow"], ["bd", "borderTopStyle"], ["br", "borderRadius"], ["bg", "backgroundColor"]];
function ringOf(view: SnapshotView, element: any, pseudo: string): string | undefined {
  let computed: any;
  try { computed = (view.getComputedStyle as any)?.(element, pseudo); } catch { computed = undefined; }
  if (!computed || String(computed.content ?? "none") === "none") return undefined;
  const parts = RING_KEYS.map(([key, prop]) => [key, String(computed[prop] ?? "")]).filter(([, value]) => value && !["none", "0px", "rgba(0, 0, 0, 0)"].includes(value));
  return parts.length ? parts.map(([key, value]) => `${key}=${value}`).join(";").slice(0, 160) : undefined;
}

// "url(...)" -> "url", "linear-gradient(...)" -> "linear-gradient": the type only, never the address.
export function imageType(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text || text === "none") return "none";
  const kinds = new Set<string>();
  for (const match of text.matchAll(/(url|(?:repeating-)?(?:linear|radial|conic)-gradient|image-set|-webkit-image-set|cross-fade)\(/gi)) kinds.add(match[1].toLowerCase());
  return kinds.size ? [...kinds].join("+") : "other";
}

const clip = (value: unknown, max = SNAPSHOT_LABEL) => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? text.slice(0, max) : text;
};

// A short label: aria-label, title, or the element's own text (its direct text nodes only), at most 30 characters.
export function shortLabel(element: any): string | undefined {
  try {
    const aria = element.getAttribute?.("aria-label") || element.getAttribute?.("title");
    if (aria) return clip(aria) || undefined;
    let own = "";
    for (const node of Array.from(element.childNodes ?? []) as any[]) if (node?.nodeType === 3) own += node.textContent ?? "";
    return clip(own) || undefined;
  } catch { return undefined; }
}

function parseAlpha(colour: string): number {
  const text = colour.trim().toLowerCase();
  if (!text || text === "transparent") return 0;
  const fn = /^rgba?\(([^)]*)\)$/.exec(text);
  if (fn) { const parts = fn[1].split(/[\s,/]+/).filter(Boolean); if (parts.length >= 4) { const a = parts[3]; return a.endsWith("%") ? Number.parseFloat(a) / 100 : Number.parseFloat(a); } return 1; }
  return text.startsWith("#") ? 1 : 0;
}

function rectOf(element: any): [number, number, number, number] {
  try { const r = element.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }
  catch { return [0, 0, 0, 0]; }
}

function classesOf(element: any): string[] {
  try {
    const list = element.classList ? Array.from(element.classList as ArrayLike<string>) : String(element.className?.baseVal ?? element.className ?? "").split(/\s+/);
    return list.filter(Boolean).slice(0, 12).map(name => clip(name, 60));
  } catch { return []; }
}

function dataNames(element: any): string[] {
  try {
    const names: string[] = [];
    for (const attribute of Array.from(element.attributes ?? []) as any[]) if (/^data-/.test(attribute?.name ?? "")) names.push(String(attribute.name).slice(0, 40));
    if (!element.attributes && element.dataset) for (const key of Object.keys(element.dataset)) names.push("data-" + key.replace(/[A-Z]/g, c => "-" + c.toLowerCase()));
    return names.slice(0, 12);
  } catch { return []; }
}

// 3.4.10: scroll metrics, only for a box that is scrolled or has more than it shows.
export function scrollOf(element: any): number[] | undefined {
  try {
    const n = (value: unknown) => { const v = Number(value); return Number.isFinite(v) ? Math.round(v) : 0; };
    const [left, top, sw, sh, cw, ch] = [element.scrollLeft, element.scrollTop, element.scrollWidth, element.scrollHeight, element.clientWidth, element.clientHeight].map(n);
    if (!left && !top && sw <= cw + 1 && sh <= ch + 1) return undefined;
    if (!sw && !sh && !cw && !ch) return undefined;
    return [left, top, sw, sh, cw, ch];
  } catch { return undefined; }
}
// 3.4.10: Core's own attributes with their values (at most 12, 24 characters each; never Steam's or a plugin's).
export function coreDataValues(element: any): Record<string, string> | undefined {
  try {
    const out: Record<string, string> = {};
    let count = 0;
    for (const attribute of Array.from(element.attributes ?? []) as any[]) {
      const name = String(attribute?.name ?? "");
      if (!/^data-core-/.test(name) || count >= 12) continue;
      const value = String(attribute?.value ?? "");
      if (value) { out[name.slice(10, 40)] = clip(value, 24); count++; }
    }
    return count ? out : undefined;
  } catch { return undefined; }
}

function stylesOf(view: SnapshotView, element: any): { s?: Record<string, string>; opaque: boolean } {
  let computed: any;
  try { computed = view.getComputedStyle?.(element); } catch { computed = undefined; }
  if (!computed) return { opaque: false };
  const out: Record<string, string> = {};
  for (const [key, prop, defaults] of STYLE_KEYS) {
    let value = String(computed[prop] ?? computed[prop.replace(/[A-Z]/g, c => "-" + c.toLowerCase())] ?? "");
    if (key === "img") value = imageType(value);
    if (value && !defaults.includes(value)) out[key] = clip(value, 60);
  }
  try {
    if (element.classList?.contains?.("gpfocus")) {
      const before = ringOf(view, element, "::before"), after = ringOf(view, element, "::after");
      if (before) out.pb = before;
      if (after) out.pa = after;
    }
  } catch { /* Diagnostics only. */ }
  const alpha = parseAlpha(String(computed.backgroundColor ?? ""));
  const image = imageType(computed.backgroundImage);
  const opacity = Number.parseFloat(String(computed.opacity ?? "1"));
  const opaque = (alpha >= 0.9 || /gradient|url/.test(image)) && (!Number.isFinite(opacity) || opacity >= 0.9);
  return { s: Object.keys(out).length ? out : undefined, opaque };
}

function matchedRules(element: any, rules: Record<string, string>): string[] | undefined {
  const hits: string[] = [];
  for (const [id, selector] of Object.entries(rules)) {
    try { if (element.matches?.(selector)) hits.push(id); } catch { /* A selector this engine cannot read. */ }
  }
  return hits.length ? hits : undefined;
}

export type CaptureOptions = { depth?: number; nodes?: number; labels?: boolean; rules?: Record<string, string> };

// One surface as a pruned tree: breadth-first, so a cut keeps the outer structure (where the panels and their
// backgrounds are) rather than one deep branch. `more` on a node says how many children were left out.
export function captureTree(root: any, view: SnapshotView, options: CaptureOptions = {}): { tree: SnapshotNode; nodes: number; truncated: boolean } {
  const maxDepth = options.depth ?? SNAPSHOT_DEPTH, maxNodes = Math.max(1, options.nodes ?? SNAPSHOT_NODES);
  const rules = options.rules ?? {};
  const rootRect = rectOf(root);
  const area = Math.max(1, rootRect[2] * rootRect[3]);
  let count = 0, truncated = false;
  const make = (element: any): SnapshotNode => {
    count++;
    const node: SnapshotNode = { t: String(element?.tagName ?? "?").toLowerCase(), r: rectOf(element) };
    const c = classesOf(element); if (c.length) node.c = c;
    const d = dataNames(element); if (d.length) node.d = d;
    const { s, opaque } = stylesOf(view, element); if (s) node.s = s;
    if (opaque && node.r[2] * node.r[3] > area * SNAPSHOT_COVER_SHARE) node.cover = 1;
    const m = matchedRules(element, rules); if (m) node.m = m;
    if (options.labels) { const l = shortLabel(element); if (l) node.l = l; }
    const tx = ownTextLength(element);
    if (tx) { node.tx = tx; const x = textStylesOf(view, element); if (x) node.x = x; }
    if (isFocused(element)) node.f = 1;
    const sc = scrollOf(element); if (sc) node.sc = sc;
    const dv = coreDataValues(element); if (dv) node.dv = dv;
    return node;
  };
  const tree = make(root);
  const queue: Array<[any, SnapshotNode, number]> = [[root, tree, 0]];
  while (queue.length) {
    const [element, node, depth] = queue.shift()!;
    let children: any[] = [];
    try { children = Array.from(element.children ?? []); } catch { children = []; }
    if (!children.length) continue;
    if (depth + 1 >= maxDepth) { node.more = children.length; truncated = true; continue; }
    const kids: SnapshotNode[] = [];
    for (const child of children) {
      if (count >= maxNodes) { node.more = (node.more ?? 0) + 1; truncated = true; continue; }
      const kid = make(child);
      kids.push(kid);
      // 3.3.17 (QAM Core tab, 114209 to 115118): Quick Access keeps every tab mounted and hides the others with
      // display: none; their insides used the whole node budget, so the open tab was never recorded. What is not
      // displayed is recorded without its inside (`more` counts its children).
      if (kid.s?.dsp === "none") { let hidden = 0; try { hidden = child.children?.length ?? 0; } catch { hidden = 0; } if (hidden) kid.more = hidden; continue; }
      queue.push([child, kid, depth + 1]);
    }
    if (kids.length) node.k = kids;
  }
  return { tree, nodes: count, truncated };
}

// Up to six ancestors of a surface's root (nearest first): enough to see what clips, scrolls or paints behind it.
export function ancestorsOf(element: any, view: SnapshotView, limit = 8): SnapshotNode[] {
  const out: SnapshotNode[] = [];
  let current = element?.parentElement;
  while (current && out.length < limit) {
    const node: SnapshotNode = { t: String(current.tagName ?? "?").toLowerCase(), r: rectOf(current) };
    const c = classesOf(current); if (c.length) node.c = c;
    const d = dataNames(current); if (d.length) node.d = d;
    const { s } = stylesOf(view, current); if (s) node.s = s;
    const sc = scrollOf(current); if (sc) node.sc = sc;
    const dv = coreDataValues(current); if (dv) node.dv = dv;
    out.push(node);
    current = current.parentElement;
  }
  return out;
}

function visible(element: any): boolean {
  try { const r = element.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; }
}

export type FoundSurface = { id: string; key: string; surface: SnapshotSurface; element: any; doc: any; docIndex: number; via: string };

// Which surfaces are on screen now, across Steam's documents, through the selector table. The first visible element
// of the first strategy that finds one wins. Quick Access content is keyed per open tab ("qam-content:3:Core").
export type MissedSurface = { doc: number; via: string; matches: number; rect: [number, number, number, number] };
export function findSurfaces(docs: any[], maps: CoreUiMaps, surfaces: SnapshotSurface[] = SNAPSHOT_SURFACES, missed: Record<string, MissedSurface> = {}): FoundSurface[] {
  const found: FoundSurface[] = [];
  for (const surface of surfaces) {
    if (surface.multi) { found.push(...findMany(docs, maps, surface)); continue; }
    let hit: FoundSurface | undefined;
    const ways: Array<[string, string]> = [...surface.targets.flatMap(target => targetSelectors(maps, target, true).map(selector => [target, selector] as [string, string])),
      ...(surface.plain ?? []).map(selector => ["plain", selector] as [string, string])];
    for (const [target, selector] of ways) {
      for (let index = 0; index < docs.length && !hit; index++) {
        let list: any[] = [];
        try { list = Array.from(docs[index].querySelectorAll(selector)).slice(0, 12); } catch { list = []; }
        const element = list.find(visible);
        if (element) hit = { id: surface.id, key: surface.id, surface, element, doc: docs[index], docIndex: index, via: `${target}: ${selector}` };
        // 3.4.10 (3.4.9 tour 36: the open Steam menu was not recorded): a surface whose selector matched only boxes with
        // no size is named in `missed`, with the first box, so a missing capture can be told from a missing element.
        else if (list.length && !missed[surface.id]) missed[surface.id] = { doc: index, via: `${target}: ${selector}`, matches: list.length, rect: rectOf(list[0]) };
      }
      if (hit) break;
    }
    if (!hit) continue;
    if (surface.perTab) hit.key = `${surface.id}:${selectedQamTab(hit.doc, maps)}`;
    found.push(hit);
  }
  return found;
}

// 3.3.15: up to `multi` visible elements of the first selector that finds any, plus the focused one.
export const FOCUSED_TILE = ".gpfocus,.gpfocuswithin,:focus-within";
function findMany(docs: any[], maps: CoreUiMaps, surface: SnapshotSurface): FoundSurface[] {
  for (const target of surface.targets) {
    for (const selector of targetSelectors(maps, target, true)) {
      for (let index = 0; index < docs.length; index++) {
        let list: any[] = [];
        try { list = Array.from(docs[index].querySelectorAll(selector)).slice(0, 400).filter(visible); } catch { list = []; }
        if (!list.length) continue;
        const via = `${target}: ${selector}`;
        const out: FoundSurface[] = list.slice(0, surface.multi).map((element, i) => ({ id: surface.id, key: `${surface.id}:${i}`, surface, element, doc: docs[index], docIndex: index, via }));
        const focused = list.find(element => { try { return element.matches?.(FOCUSED_TILE) === true; } catch { return false; } });
        if (focused) out.push({ id: surface.id, key: `${surface.id}:focused`, surface, element: focused, doc: docs[index], docIndex: index, via });
        return out;
      }
    }
  }
  return [];
}

// The open Quick Access tab, as "<index>:<label>" (label at most 30 characters; index alone when it has none).
export function selectedQamTab(doc: any, maps: CoreUiMaps): string {
  const tabs: any[] = [];
  for (const selector of targetSelectors(maps, "qamTab", true)) { try { tabs.push(...Array.from(doc.querySelectorAll(selector))); } catch { /* Next. */ } if (tabs.length) break; }
  const selected = new Set<any>();
  for (const selector of targetSelectors(maps, "qamTabSelected", true)) { try { for (const tab of Array.from(doc.querySelectorAll(selector))) selected.add(tab); } catch { /* Next. */ } }
  const index = tabs.findIndex(tab => selected.has(tab));
  if (index < 0) return "unknown";
  const label = shortLabel(tabs[index]);
  return label ? `${index}:${label}` : String(index);
}

// ---- 3.4.10: focus probes ----
//
// Hover and focus never reach a still: the 3.4.9 tour could not show whether a Home tab's name gets its plate, whether
// Play or the icons are clipped when they lift, or the ROM tab's look when the stick (not L1 / R1) puts focus on it. A
// probe draws one element as focused for the length of one synchronous read: Steam's focus class on it (and a
// transitions-off sheet, so the computed styles are the end state, not a transition's first frame), its pruned tree,
// its ancestors and the first ancestor that clips it, then everything is put back before the browser paints. Nothing
// is focused, clicked or navigated, and Steam's focus never moves. Ancestors do not get Steam's gpfocuswithin.
export const PROBE_ATTRIBUTE = "data-core-probe";
// 3.4.12 (3.4.11 captures: the Home and Library tab probes read the label's resting fill and colour under the focus
// line): Core's tab label rule carries `transition` at id-level specificity (the sheet's boost), which outranked this
// sheet's plain attribute selectors, so the probe read a transition's first frame. Four id-level :not()s outrank any
// rule of Core's sheet (its boost is one id).
const PROBE_BOOST = ":not(#core-probe-a):not(#core-probe-b):not(#core-probe-c):not(#core-probe-d)";
export const PROBE_CSS = ["", " *"].flatMap(tail => ["", "::before", "::after"].map(pseudo => `html [${PROBE_ATTRIBUTE}]${PROBE_BOOST}${tail}${tail ? PROBE_BOOST : ""}${pseudo}`)).join(",") +
  "{transition:none !important;animation:none !important}";
const NOT_SELECTED = ["{tabbedpage.Selected}", '[aria-selected="true"]'];
export const FOCUS_PROBES: Array<{ id: string; templates: string[]; avoid?: string[]; labels?: boolean; sideMenu?: boolean }> = [
  // Queue 2: a Home tab's name on its plate.
  { id: "home-tab", templates: ["{tabbedpage.GamepadTabbedPage}:has([data-core-home-tab]) {tabbedpage.Tab}"], avoid: NOT_SELECTED, labels: true },
  { id: "library-tab", templates: ["{library.GamepadLibrary} {tabbedpage.Tab}"], avoid: NOT_SELECTED, labels: true },
  { id: "game-tab", templates: ["{appdetails.AppDetailsContainer} {tabbedpage.Tab}"], avoid: NOT_SELECTED, labels: true },
  // Queue 15: the open ROM tab as the stick leaves it (focused and open at once).
  { id: "rom-tab-active", templates: [".romm-game-view .romm-tab.romm-tab-active"], labels: true },
  // Queue 8, 12: Play / Install lifted with its ring, and what clips it.
  { id: "game-play", templates: ["{actionbutton.PlayButton}", "{appdetails.AppActionButton}", "{appdetails.ActionButtonAndStatusPanel} > .DialogButton:first-child",
    "{appdetails.ActionButtonAndStatusPanel} > :first-child .DialogButton", ".romm-game-view .romm-native-play", ".romm-game-view .romm-btn-play"] },
  // Queue 9: the controller and cog icons focused.
  { id: "game-icon", templates: ["{appdetails.AppButtons} .Focusable", "{playsection.ControllerConfigButton}", ".romm-game-view .romm-core-playbar .romm-native-menu-btn"] },
  // Queue 10, 11: a game page card focused (radius, padding, what it holds at its corners).
  { id: "game-card", templates: ["{appsection.AppDetailsSectionContainer}", ".romm-game-view .romm-core-card", ".romm-game-view .romm-ext-card > .forge-card"] },
  // 3.4.15 (items 3, 7, 32): a settings row (the bar's gutter, no ring on its toggle) and a Library cover (its line, no clip).
  { id: "settings-row", templates: ["{gamepaddialog.Field}"] },
  { id: "library-cover", templates: ["{library.GamepadLibrary} {portrait.LibraryItemBox}"] },
  // 3.4.18 (V13, V15): a Steam menu entry and a Settings sidebar entry drawn focused (the shared nav rule: plate, bar,
  // white text, no light layer of Steam's over it). The menu's probe also runs while the menu is open (sideMenu).
  { id: "menu-row", templates: ["{mainmenu.Menu} {mainmenu.Item}"], sideMenu: true },
  { id: "settings-sidebar-row", templates: ["{settings.PagedSettingsDialog_PageListItem}", "{settings.PageListItem}"] },
];
export const NAV_PROBES = new Set(["menu-row", "settings-sidebar-row"]);
export type ProbeRecord = { id: string; doc: number; via: string; already: boolean; tree: SnapshotNode; ancestors: SnapshotNode[];
  // 3.4.15: the pass/fail checks on the element while it is drawn focused (coreUiChecks.ts checkFocused).
  checks?: CheckResult[];
  // The first ancestor that clips (overflow other than visible) and how many px of the element and its ring it cuts,
  // [top, right, bottom, left]; absent when nothing up to the document clips it.
  clip?: { t: string; c?: string[]; r: [number, number, number, number]; ov: string; cut: [number, number, number, number] } };
export function clipOf(element: any, view: SnapshotView, pad = CORE_FOCUS_RING.offsetPx + CORE_FOCUS_RING.widthPx): ProbeRecord["clip"] {
  const [x, y, w, h] = rectOf(element);
  const box = { top: y - pad, left: x - pad, right: x + w + pad, bottom: y + h + pad };
  let current = element?.parentElement;
  for (let depth = 0; current && depth < 40; depth++, current = current.parentElement) {
    let computed: any;
    try { computed = view.getComputedStyle?.(current); } catch { computed = undefined; }
    const ox = String(computed?.overflowX ?? computed?.overflow ?? "visible"), oy = String(computed?.overflowY ?? computed?.overflow ?? "visible");
    if (ox === "visible" && oy === "visible") continue;
    const r = rectOf(current);
    const cut: [number, number, number, number] = [Math.max(0, r[1] - box.top), Math.max(0, box.right - (r[0] + r[2])), Math.max(0, box.bottom - (r[1] + r[3])), Math.max(0, r[0] - box.left)];
    const node = { t: String(current.tagName ?? "?").toLowerCase(), r, ov: `${ox} ${oy}`, cut };
    const c = classesOf(current);
    if (cut.some(value => value > 0)) return c.length ? { ...node, c } : node;
  }
  return undefined;
}
export function probeFocus(element: any, view: SnapshotView, rules: Record<string, string>, labels = false): Omit<ProbeRecord, "id" | "doc" | "via"> | undefined {
  const doc = element?.ownerDocument;
  let sheet: any;
  const had = (() => { try { return !!element.classList?.contains?.("gpfocus"); } catch { return false; } })();
  try {
    sheet = doc?.createElement?.("style");
    if (sheet) { sheet.textContent = PROBE_CSS; (doc.head ?? doc.documentElement)?.appendChild?.(sheet); }
    element.setAttribute?.(PROBE_ATTRIBUTE, "");
    if (!had) element.classList?.add?.("gpfocus");
    const { tree } = captureTree(element, view, { depth: 4, nodes: 40, labels, rules });
    let checks: CheckResult[] = [];
    try { checks = checkFocused(element, view); } catch { checks = []; }
    return { already: had, tree, ancestors: ancestorsOf(element, view, 12), clip: clipOf(element, view), ...(checks.length ? { checks } : {}) };
  } catch { return undefined; }
  finally {
    try { if (!had) element.classList?.remove?.("gpfocus"); } catch { /* Put back below or not at all. */ }
    // 3.4.13 polish (tour 04, 06, 07: a grey plate, without its line, on the one tab the probe had drawn focused, in the
    // screenshot the agent takes right after the snapshot): the read above left the focused look as the element's last
    // computed style. Dropping the focus class and the transitions-off sheet in the same breath made the next style pass
    // run Core's 120 ms fill and colour transitions from the focused look back to rest, so the screenshot caught the
    // plate at its first frame (the line, a background image, does not transition and was gone). The rest look is now
    // computed while transitions are still off, so taking the sheet away changes no value and starts no transition.
    settleProbe(element, view);
    // 3.4.18 (tour 3.4.17 V1: the plate stayed on the probed tab in the page's checks and screenshot on every tab row):
    // reading the rest look did not, on Steam's client, become the style a transition starts from, so taking the
    // transitions-off sheet away here still faded the probed element from its focused look. The sheet and the attribute
    // now stay until a later task (PROBE_RELEASE_MS), after the browser's own style pass has made the rest look the
    // element's style; taking them away then changes no value and starts nothing.
    releaseProbeLater(element, sheet, view);
  }
}
export const PROBE_RELEASE_MS = 250;
export function releaseProbeLater(element: any, sheet: any, view: SnapshotView): void {
  const release = () => {
    try { element.removeAttribute?.(PROBE_ATTRIBUTE); } catch { /* Gone. */ }
    try { sheet?.remove?.(); } catch { /* Gone. */ }
  };
  const timer = (view as any)?.setTimeout ?? (globalThis as any).setTimeout;
  try { if (typeof timer === "function") { timer.call(view ?? globalThis, release, PROBE_RELEASE_MS); return; } } catch { /* Released now. */ }
  release();
}
// Reads the element's and its subtree's computed fill and colour (and the label pseudo-elements'), which makes the
// browser compute their current style now. Bounded: the probed tree is small (a tab, a button, a card).
export function settleProbe(element: any, view: SnapshotView, limit = 60): number {
  let read = 0;
  const visit = (node: any) => {
    if (!node || read >= limit) return;
    read++;
    for (const pseudo of [null, "::before", "::after"]) {
      try { const style = view.getComputedStyle?.(node, pseudo); void style?.backgroundColor; void style?.color; void style?.opacity; } catch { /* Gone. */ }
    }
    const children = node.children ? Array.from(node.children as ArrayLike<any>) : [];
    for (const child of children) visit(child);
  };
  visit(element);
  return read;
}
export function captureProbes(docs: any[], maps: CoreUiMaps, rules: Record<string, string>, probes = FOCUS_PROBES): ProbeRecord[] {
  const out: ProbeRecord[] = [];
  for (const probe of probes) {
    const avoid = (probe.avoid ?? []).map(template => resolveTemplate(maps, template, true)).filter((value): value is string => !!value);
    let done = false;
    for (const template of probe.templates) {
      const selector = resolveTemplate(maps, template, true);
      if (!selector) continue;
      for (let index = 0; index < docs.length && !done; index++) {
        let list: any[] = [];
        // 3.4.12 (3.4.11 capture 01: the Home tab probed while Home's tab row was hidden at the page's top): an element
        // drawn hidden is not probed.
        const shown = (element: any) => { try { return docs[index]?.defaultView?.getComputedStyle?.(element)?.visibility !== "hidden"; } catch { return true; } };
        try { list = Array.from(docs[index].querySelectorAll(selector)).slice(0, 40).filter(visible).filter(shown); } catch { list = []; }
        if (!list.length) continue;
        const pick = list.find(element => !avoid.some(sel => { try { return element.matches?.(sel) === true; } catch { return false; } })) ?? list[0];
        const record = probeFocus(pick, docs[index]?.defaultView ?? {}, rules, probe.labels === true);
        if (record && NAV_PROBES.has(probe.id)) {
          const view = docs[index]?.defaultView ?? {};
          const had = (() => { try { return !!pick.classList?.contains?.("gpfocus"); } catch { return false; } })();
          try { if (!had) pick.classList?.add?.("gpfocus"); record.checks = [...(record.checks ?? []), checkNavRow(pick, view)]; } catch { /* Recorded without. */ }
          finally { try { if (!had) pick.classList?.remove?.("gpfocus"); } catch { /* Same. */ } }
        }
        if (record && probe.id === "library-cover") {
          // 3.4.18 (V17): read while the cover is drawn focused (grown): the probe's focus class goes on again for the read.
          const view = docs[index]?.defaultView ?? {};
          const row = (() => { const sel = resolveTemplate(maps, "{tabbedpage.TabRow}", true); try { return sel ? docs[index].querySelector(sel) : null; } catch { return null; } })();
          const had = (() => { try { return !!pick.classList?.contains?.("gpfocus"); } catch { return false; } })();
          try {
            if (!had) pick.classList?.add?.("gpfocus");
            record.checks = [...(record.checks ?? []), checkCoverClip(pick, view), checkCoverUnderTabs(pick, row), checkCoverOnScreen(pick, docs[index])];
          } catch { /* Recorded without. */ }
          finally { try { if (!had) pick.classList?.remove?.("gpfocus"); } catch { /* Same. */ } }
        }
        if (record) { out.push({ id: probe.id, doc: index, via: selector, ...record }); done = true; }
      }
      if (done) break;
    }
  }
  return out;
}

export type SurfaceRecord = {
  id: string; key: string; doc: number; via: string; at: string; rect: [number, number, number, number];
  nodes: number; truncated: boolean; tree: SnapshotNode; ancestors: SnapshotNode[];
};

export function recordSurface(found: FoundSurface, view: SnapshotView, rules: Record<string, string>, nodes = SNAPSHOT_NODES, at = new Date().toISOString()): SurfaceRecord {
  const { tree, nodes: count, truncated } = captureTree(found.element, view, { nodes, labels: found.surface.labels, rules });
  return { id: found.id, key: found.key, doc: found.docIndex, via: found.via, at, rect: tree.r, nodes: count, truncated, tree, ancestors: ancestorsOf(found.element, view) };
}

// 3.3.17: `x` / `y`, where on screen Steam placed the window (screenX / screenY): the toast window's place is Steam's,
// and the snapshots so far gave only its size (notificationtoasts, 320 x 80).
export type DocumentRecord = { index: number; main: boolean; path: string; title: string; width: number; height: number; dpr: number; x?: number; y?: number;
  coreStyle: boolean; coreStyleLast: boolean; stylesAfterCore: number; styles: number };

// What each Steam document is: the main window or a popup, its size and DPR, and where Core UI's stylesheet sits among
// the document's stylesheets (CSS Loader appends its own to <head>; Core UI keeps itself last).
export function documentRecord(doc: any, index: number, main: any, styleId: string): DocumentRecord {
  const view = doc?.defaultView ?? {};
  let path = "", title = "";
  try { path = clip(String(doc.location?.pathname ?? ""), 80); } catch { path = ""; }
  try { title = clip(doc.title ?? "", 40); } catch { title = ""; }
  let styles: any[] = [];
  try { styles = Array.from(doc.head?.querySelectorAll?.("style,link[rel~='stylesheet']") ?? []); } catch { styles = []; }
  const at = styles.findIndex(style => style?.id === styleId);
  const place = (value: unknown) => Number.isFinite(Number(value)) ? Math.round(Number(value)) : undefined;
  return { index, main: doc === main, path, title, width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0, dpr: Number(view.devicePixelRatio) || 1,
    x: place(view.screenX ?? view.screenLeft), y: place(view.screenY ?? view.screenTop),
    coreStyle: at >= 0, coreStyleLast: at >= 0 && at === styles.length - 1, stylesAfterCore: at >= 0 ? styles.length - 1 - at : 0, styles: styles.length };
}

export type SnapshotInput = {
  reason: string; version: string; now: Date;
  docs: any[]; main: any; styleId: string;
  sheet?: { applied?: string[]; skipped?: string[]; routes?: Record<string, string>; maps?: CoreUiMaps; ruleTargets?: Record<string, string>;
    // 3.3.8: per missing class map, the closest module's key names (names only, never hashed classes).
    candidates?: Record<string, { score: number; matched: string[]; missing: string[]; keys: string[] } | undefined>;
    // 3.3.10: per map more than one module matched, which was taken (key names only).
    ambiguous?: Record<string, { matches: number; switched: boolean; chosen: string[]; passedOver: string[][]; merged?: number } | undefined>;
    hosts?: Array<{ id: string; selector: string; source?: string; page?: boolean; fullHeight?: boolean; panel?: boolean }> };
  surfaces: Map<string, SurfaceRecord>;
  extra?: Record<string, unknown>;
};

// The whole snapshot, held under SNAPSHOT_MAX_BYTES: when too big, every surface is captured again with half the nodes
// (callers pass `recapture`), then trees are dropped largest first, each drop named in `dropped`.
export function assembleSnapshot(input: SnapshotInput, recapture?: (nodes: number) => Map<string, SurfaceRecord>): { json: string; bytes: number; nodes: number; dropped: string[] } {
  const firstView: SnapshotView = input.docs[0]?.defaultView ?? {};
  const base = {
    kind: "core-ui-snapshot", format: 1, core: input.version || undefined, reason: input.reason, capturedAt: input.now.toISOString(),
    screen: { width: Number(firstView.innerWidth) || 0, height: Number(firstView.innerHeight) || 0, dpr: Number(firstView.devicePixelRatio) || 1,
      screenWidth: Number(firstView.screen?.width) || 0, screenHeight: Number(firstView.screen?.height) || 0 },
    coreUi: { applied: input.sheet?.applied ?? [], skipped: input.sheet?.skipped ?? [], mapRoutes: input.sheet?.routes ?? {},
      mapCandidates: candidateList(input.sheet?.candidates),
      mapAmbiguity: ambiguityList(input.sheet?.ambiguous),
      selectors: input.sheet?.maps ? resolvedTargetTable(input.sheet.maps) : {},
      // 3.3.7: every Starfield host resolved on this client (Steam's and other plugins'), with its selector.
      hosts: hostList(input.sheet?.hosts) },
    documents: input.docs.map((doc, index) => documentRecord(doc, index, input.main, input.styleId)),
    ...(input.extra ?? {}),
  };
  let surfaces = input.surfaces, dropped: string[] = [];
  const encode = () => {
    const list = [...surfaces.values()].sort((a, b) => a.key.localeCompare(b.key));
    return JSON.stringify({ ...base, surfaces: list, dropped: dropped.length ? dropped : undefined });
  };
  let json = encode();
  const size = (text: string) => utf8Length(text);
  for (let nodes = SNAPSHOT_NODES / 2; size(json) > SNAPSHOT_MAX_BYTES && recapture && nodes >= 25; nodes = Math.floor(nodes / 2)) {
    surfaces = recapture(nodes);
    json = encode();
  }
  while (size(json) > SNAPSHOT_MAX_BYTES && surfaces.size) {
    const largest = [...surfaces.values()].sort((a, b) => JSON.stringify(b).length - JSON.stringify(a).length)[0];
    surfaces = new Map(surfaces); surfaces.delete(largest.key); dropped = [...dropped, largest.key];
    json = encode();
  }
  if (size(json) > SNAPSHOT_MAX_BYTES) json = JSON.stringify({ kind: "core-ui-snapshot", format: 1, core: input.version, reason: input.reason, capturedAt: input.now.toISOString(), error: "too_large" });
  let nodes = 0;
  for (const record of surfaces.values()) nodes += record.nodes;
  return { json, bytes: size(json), nodes, dropped };
}

// Missing maps' closest modules as the snapshot records them: key names only, bounded.
export function candidateList(candidates: NonNullable<SnapshotInput["sheet"]>["candidates"]): Record<string, { score: number; matched: string[]; missing: string[]; keys: string[] }> {
  const out: Record<string, { score: number; matched: string[]; missing: string[]; keys: string[] }> = {};
  if (!candidates || typeof candidates !== "object") return out;
  const names = (list: unknown, max: number) => (Array.isArray(list) ? list : []).slice(0, max).map(key => String(key).slice(0, 80));
  for (const [map, candidate] of Object.entries(candidates).slice(0, 32)) {
    if (!candidate) continue;
    out[map] = { score: Number(candidate.score) || 0, matched: names(candidate.matched, 40), missing: names(candidate.missing, 40), keys: names(candidate.keys, 120) };
  }
  return out;
}

// 3.3.10: maps more than one module matched, as the snapshot records them: key names only, bounded.
export function ambiguityList(ambiguous: NonNullable<SnapshotInput["sheet"]>["ambiguous"]): Record<string, { matches: number; switched: boolean; chosen: string[]; passedOver: string[][]; merged: number }> {
  const out: Record<string, { matches: number; switched: boolean; chosen: string[]; passedOver: string[][]; merged: number }> = {};
  if (!ambiguous || typeof ambiguous !== "object") return out;
  const names = (list: unknown) => (Array.isArray(list) ? list : []).slice(0, 12).map(key => String(key).slice(0, 80));
  for (const [map, seen] of Object.entries(ambiguous).slice(0, 40)) {
    if (!seen) continue;
    out[map] = { matches: Number(seen.matches) || 0, switched: seen.switched === true, chosen: names(seen.chosen),
      passedOver: (Array.isArray(seen.passedOver) ? seen.passedOver : []).slice(0, 8).map(names), merged: Number(seen.merged) || 1 };
  }
  return out;
}

// The host list as the snapshot records it: id, plain selector, where it came from and its kind.
export function hostList(hosts: NonNullable<SnapshotInput["sheet"]>["hosts"]): Array<{ id: string; selector: string; source: string; kind: string }> {
  if (!Array.isArray(hosts)) return [];
  return hosts.slice(0, 64).map(host => ({ id: String(host.id), selector: String(host.selector).slice(0, 200), source: host.source === "plugin" ? "plugin" : "steam",
    kind: host.page ? "page" : host.panel ? "panel" : "surface" }));
}

export function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1; else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; } else bytes += 3;
  }
  return bytes;
}

// ---- The scheduler: when to capture ----

export type ProbeDeps = {
  now: () => number;
  version: string;
  styleId: string;
  main: () => any;
  // The facts of the stylesheet in use (maps, routes, rule targets).
  sheet: () => SnapshotInput["sheet"];
  // Anything else worth recording (icon sources, the CSS Loader state, the Starfield's diagnostics).
  extra?: () => Record<string, unknown>;
  // Writes the JSON (main.py's save_core_ui_snapshot); answers where it went.
  write: (json: string) => Promise<{ ok?: boolean; path?: string; error?: string } | undefined>;
  log?: (message: string) => void;
  // 3.4.26 (AM7): hands the thread back between the parts of an automatic snapshot (default: an idle callback, else a
  // timer). Tests pass their own.
  yieldTask?: () => Promise<void>;
};
// 3.4.26 (AM7, tour 3.4.25 all-games-2: one 941 ms long task entering the Library, "ui-sync 946 ms"): the automatic
// snapshot written when a surface first opens (here: the Library's) ran whole inside Core UI's one-second tick, every
// surface's tree and computed styles read in one go. It now starts in an idle moment and gives the thread back after
// every surface and before it is assembled, so no part of it is one long task. The manual snapshot and the UI Tour's
// capture are unchanged (someone is waiting for them).
export function idleYield(host: any = globalThis): Promise<void> {
  return new Promise(resolve => {
    try {
      if (typeof host?.requestIdleCallback === "function") { host.requestIdleCallback(() => resolve(), { timeout: SNAPSHOT_IDLE_TIMEOUT_MS }); return; }
    } catch { /* A timer below. */ }
    try { host.setTimeout(resolve, 0); } catch { resolve(); }
  });
}
export const SNAPSHOT_IDLE_TIMEOUT_MS = 1000;

// 3.4.12 (3.4.11 captures 53, 54: the Home tab probed on Quick Access pages): with the Steam menu or Quick Access open,
// the page under it is not what the tour page shows; no page probe runs then.
export function sideMenuOpen(docs: any[]): boolean {
  return docs.some(doc => { try { return !!doc?.documentElement?.getAttribute?.("data-core-side-open"); } catch { return false; } });
}
// 3.4.15 (QUEUE-3.4.15 items 3, 7, 12, 18, 30, 32): the page's pass/fail checks (coreUiChecks.ts) on every document, and
// a one-line verdict per check id ("ok", or the first failure) so a tour's results read at a glance.
// The selectors of the templates that resolve on this client, as one list ("a,b"); undefined when none does.
function anyOf(maps: any, templates: string[]): string | undefined {
  const found = templates.map(template => resolveTemplate(maps, template, true)).filter((value): value is string => !!value);
  return found.length ? [...new Set(found)].join(",") : undefined;
}
// 3.4.21 (Y10): of the game documents read, the one that shows the page: the most measured (row and Play on screen),
// then the most found, then a top bar; the first on a tie.
export function gameGeometryPick(games: GameGeometry[]): GameGeometry | undefined {
  const score = (game: GameGeometry) => (game.tabRowTop !== undefined ? 8 : 0) + (game.play ? 8 : 0) + ((game.seen?.rows ?? 0) > 0 ? 2 : 0) + ((game.seen?.plays ?? 0) > 0 ? 2 : 0) + (game.topBar ? 1 : 0) + (game.rom ? 1 : 0);
  let best: GameGeometry | undefined;
  for (const game of games) if (!best || score(game) > score(best)) best = game;
  return best;
}
// 3.4.19 (W19): on a game page also the shell's geometry (`game`: top bar, tab row, Play), which the UI Tour's parity
// step compares between the Steam game's captures and the ROM's.
export function safeChecks(docs: any[], sheet: SnapshotInput["sheet"]): { results: CheckResult[]; verdict: Record<string, string>; game?: GameGeometry; homeRow?: HomeRowGeometry; libraryChrome?: LibraryChrome } {
  const maps = sheet?.maps ?? {};
  const dom = { tabRow: resolveTemplate(maps, "{tabbedpage.TabRow}", true), tab: resolveTemplate(maps, "{tabbedpage.Tab}", true),
    tabTitle: resolveTemplate(maps, "{tabbedpage.TabTitle}", true), tabSelected: resolveTemplate(maps, "{tabbedpage.Selected}", true), capsule: resolveTemplate(maps, "{portrait.LibraryItemBox}", true),
    // 3.4.16: the toggles probe (Steam's toggle in Core's colours), from either toggle map.
    toggle: anyOf(maps, ["{gamepaddialog.Toggle}", "{toggle.Toggle}"]), toggleRail: anyOf(maps, ["{gamepaddialog.ToggleRail}", "{toggle.ToggleRail}"]),
    toggleOn: anyOf(maps, ["{gamepaddialog.On}", "{toggle.On}"]), toggleColours: CORE_TOGGLE,
    steamContainer: resolveTemplate(maps, "{appdetails.AppDetailsContainer}", true), header: resolveTemplate(maps, "{header.Header}", true),
    // 3.4.23 (AC6): Settings' sidebar rows, for the settingsSync and steamBlue probes.
    settingsItem: anyOf(maps, ["{settings.PagedSettingsDialog_PageListItem}", "{settings.PageListItem}"]) };
  // 3.4.20 (X5): the row and Play as the tour and Core's play rule find them (coreUiChecks.ts gameGeometry).
  const playParts = [resolveTemplate(maps, "{actionbutton.PlayButton}", true), ...["{actionbutton.PlayButtonContainer} > .DialogButton", "{actionbutton.PlayButtonContainer} > * > .DialogButton",
    "{appdetails.ActionButtonAndStatusPanel} > .DialogButton:first-child", "{appdetails.ActionButtonAndStatusPanel} > :first-child .DialogButton"].map(template => resolveTemplate(maps, template, true))].filter((part): part is string => !!part);
  const shell = { header: resolveTemplate(maps, "{header.Header}", true), tabRow: anyOf(maps, ["{tabbedpage.TabRow}", "{tabbedpage.TabHeaderRowWrapper}"]),
    steamContainer: dom.steamContainer, play: playParts.length ? [...new Set(playParts)].join(",") : undefined,
    // 3.4.23 (AC4): the play section the tab row sits under.
    playSection: resolveTemplate(maps, "{appdetails.PlaySection}", true) };
  // 3.4.20 (X9): the play colour probe reads the same Play selector.
  Object.assign(dom, { play: shell.play });
  // 3.4.23 (agent m4/3423-qam): the Quick Access rail tab, title and content column, Core's slider parts and the Steam
  // menu's list and rows, for coreUiChecks.ts checks3423.
  Object.assign(dom, { qamTab: resolveTemplate(maps, "{quickaccess.Tab}", true), qamTitle: anyOf(maps, ["{quickaccess.Title}"]),
    qamContent: anyOf(maps, ["{quickaccess.TabContentColumn}", "{quickaccess.AllTabContents}", "{quickaccess.ContentTransition}"]),
    sliderTrack: resolveTemplate(maps, "{slider.SliderTrack}", true), sliderHandle: resolveTemplate(maps, "{slider.SliderHandle}", true),
    menu: resolveTemplate(maps, "{mainmenu.Menu}", true), menuItem: resolveTemplate(maps, "{mainmenu.Item}", true) });
  // 3.4.24 (agent m4/3424-pages): Settings' dialog, for the settingsClip probe (coreUiChecks.ts checks3424Pages).
  Object.assign(dom, { settingsPage: anyOf(maps, ["{settings.PagedSettingsDialog}", "{settings.PagedSettingDialog_ContentColumn}"]) });
  // 3.5.1 (stream C, BE5): Quick Access's panel and menu, for qamBesideMenu3501 (core3501InGame.ts).
  Object.assign(dom, { qamPanel: anyOf(maps, ["{quickaccess.Container}", "{quickaccess.QuickAccessMenu}"]), qamMenu: resolveTemplate(maps, "{quickaccess.Menu}", true) });
  const results: CheckResult[] = [];
  for (const doc of docs) { try { results.push(...pageChecks(doc, dom)); } catch { /* Next document. */ } }
  const verdict: Record<string, string> = {};
  for (const result of results) if (!(result.id in verdict) || (verdict[result.id] === "ok" && !result.ok)) verdict[result.id] = result.ok ? "ok" : `${result.why ?? "failed"}${result.where ? ` (${result.where})` : ""}`;
  // 3.4.21 (Y10, tour 3.4.20 20 and 26: "game": { rom: false, topBar: false, seen: { rows: 0, plays: 0 } } on BOTH pages):
  // the first game document won, and that was Steam's SharedJSContext (1 x 1, the route's data-core-page is set on every
  // Steam document), which holds no page: the ROM page read as Steam's and nothing was ever measured. Every document is
  // read now and the one that shows the page wins (gameGeometryPick).
  const games: GameGeometry[] = [];
  for (const doc of docs) { try { const found = gameGeometry(doc, shell); if (found) games.push(found); } catch { /* Next document. */ } }
  const game = gameGeometryPick(games);
  // 3.4.19 (W20): on Home, its tab row's place, which the tour's "home-tab-row" step compares across Home's tabs.
  let homeRow: HomeRowGeometry | undefined;
  for (const doc of docs) { if (homeRow) break; try { homeRow = homeRowGeometry(doc, dom); } catch { /* Next document. */ } }
  // 3.4.23 (AB2, AC2): on the Library, its strip, footer and grid top, which the tour's "library-chrome" step compares.
  let libraryChrome: LibraryChrome | undefined;
  for (const doc of docs) { if (libraryChrome) break; try { libraryChrome = libraryChromeGeometry(doc); } catch { /* Next document. */ } }
  return { results: results.slice(0, 60), verdict, ...(game ? { game } : {}), ...(homeRow ? { homeRow } : {}), ...(libraryChrome ? { libraryChrome } : {}) };
}
function safeProbes(docs: any[], sheet: SnapshotInput["sheet"]): ProbeRecord[] {
  // With the Steam menu or Quick Access open only the probes of those menus run (the page under them is not this page).
  try { return captureProbes(docs, sheet?.maps ?? {}, sheet?.ruleTargets ?? {}, sideMenuOpen(docs) ? FOCUS_PROBES.filter(probe => probe.sideMenu) : FOCUS_PROBES); } catch { return []; }
}

export function createSnapshotProbe(deps: ProbeDeps) {
  const captured = new Map<string, SurfaceRecord>();
  const seen = new Set<string>();
  let docs: any[] = [], firstAt: number | undefined, dueAt: number | undefined, lastWrite = -Infinity, writing = false, reason = "start";
  let lastScan = -Infinity, lastDocs: any[] = [];
  let last: { ok?: boolean; path?: string; error?: string; bytes?: number; at?: string } | undefined;

  function captureAll(nodes = SNAPSHOT_NODES): Map<string, SurfaceRecord> {
    const sheet = deps.sheet();
    const maps = sheet?.maps ?? {};
    const rules = sheet?.ruleTargets ?? {};
    const at = new Date(deps.now()).toISOString();
    const next = new Map(captured);
    for (const found of findSurfaces(docs, maps)) {
      try { next.set(found.key, recordSurface(found, found.doc?.defaultView ?? {}, rules, nodes, at)); } catch { /* That surface closed mid-capture. */ }
    }
    return next;
  }

  const yieldTask = deps.yieldTask ?? (() => idleYield());
  // 3.4.26 (AM7): an automatic capture, one surface per task.
  async function captureSpread(): Promise<Map<string, SurfaceRecord>> {
    const sheet = deps.sheet();
    const maps = sheet?.maps ?? {};
    const rules = sheet?.ruleTargets ?? {};
    const next = new Map(captured);
    let found: FoundSurface[] = [];
    try { found = findSurfaces(docs, maps); } catch { found = []; }
    for (const surface of found) {
      await yieldTask();
      try { next.set(surface.key, recordSurface(surface, surface.doc?.defaultView ?? {}, rules, SNAPSHOT_NODES, new Date(deps.now()).toISOString())); } catch { /* That surface closed mid-capture. */ }
    }
    return next;
  }
  async function write(why: string, variant?: string) {
    if (writing) return last;
    writing = true;
    try {
      const manual = why === "manual";
      if (!manual) await yieldTask();
      const fresh = manual ? captureAll() : await captureSpread();
      for (const [key, record] of fresh) captured.set(key, record);
      if (!manual) await yieldTask();
      // 3.4.10: a manual snapshot also carries the focus probes (never the automatic ones: nothing is touched unasked).
      const sheet = deps.sheet();
      // 3.4.26 (AN9): an in-game snapshot (variant "ingame") carries them too, and its variant names its file (main.py).
      const probes = why === "manual" || variant ? safeProbes(docs, sheet) : undefined;
      const checks = why === "manual" || variant ? safeChecks(docs, sheet) : undefined;
      // 3.4.27 (AS6): an in-game snapshot records the overlay's Steam menu and Quick Access documents whole.
      let overlay: OverlayTrees | undefined;
      if (variant) { try { overlay = captureOverlayTrees(docs, sheet?.ruleTargets ?? {}); } catch { overlay = undefined; } }
      const assembled = assembleSnapshot({ reason: why, version: deps.version, now: new Date(deps.now()), docs, main: deps.main(), styleId: deps.styleId,
        sheet, surfaces: captured, extra: { ...(deps.extra?.() ?? {}), ...(probes ? { probes } : {}), ...(checks ? { checks } : {}), ...(variant ? { variant } : {}), ...(overlay ? { overlayDocuments: overlay } : {}) } }, nodes => captureAll(nodes));
      lastWrite = deps.now();
      const answer = await deps.write(assembled.json);
      last = { ok: answer?.ok === true, path: answer?.path, error: answer?.error, bytes: assembled.bytes, at: new Date(deps.now()).toISOString() };
      if (!last.ok) deps.log?.(`[Core UI] snapshot not saved: ${answer?.error ?? "no answer"}`);
      return last;
    } catch (error) {
      last = { ok: false, error: String((error as any)?.message ?? error).slice(0, 120) };
      deps.log?.(`[Core UI] snapshot not saved: ${last.error}`);
      return last;
    } finally { writing = false; }
  }

  return {
    // Called by Core UI once a second with Steam's documents: schedules the first capture and one per newly opened surface.
    tick(currentDocs: any[]) {
      docs = currentDocs;
      const now = deps.now();
      if (firstAt === undefined) { firstAt = now + SNAPSHOT_FIRST_MS; dueAt = firstAt; reason = "start"; }
      const docsChanged = docs.length !== lastDocs.length || docs.some((doc, index) => doc !== lastDocs[index]);
      if (now >= (firstAt ?? 0) && (docsChanged || now - lastScan >= SNAPSHOT_SCAN_MS)) {
        lastScan = now;
        lastDocs = docs.slice();
        let fresh: string[] = [];
        try { fresh = findSurfaces(docs, deps.sheet()?.maps ?? {}).map(found => found.key).filter(key => !seen.has(key)); } catch { fresh = []; }
        if (fresh.length) {
          for (const key of fresh) seen.add(key);
          if (dueAt === undefined) { dueAt = now + SNAPSHOT_SETTLE_MS; reason = `opened: ${fresh.join(", ")}`; }
          else if (reason !== "start") reason = `${reason}, ${fresh.join(", ")}`;
        }
      }
      if (dueAt !== undefined && now >= dueAt && now - lastWrite >= SNAPSHOT_MIN_GAP_MS && !writing) {
        dueAt = undefined;
        void write(reason);
      }
    },
    saveNow: (currentDocs?: any[]) => { if (currentDocs) docs = currentDocs; return write("manual"); },
    // 3.4.26 (AN9): the game overlay's snapshot, written as core-ui-snapshot-ingame-<stamp>.json.
    saveInGame: (currentDocs: any[] | undefined, why: string) => { if (currentDocs) docs = currentDocs; return write(`ingame: ${String(why).slice(0, 80)}`, INGAME_SNAPSHOT_VARIANT); },
    // UI Tour (coreUiTour.ts): the snapshot of what is on screen now only (no surface remembered from earlier pages),
    // assembled but not written: the tour's backend writes it into the run's folder.
    captureNow: (currentDocs: any[], why: string): string => {
      docs = currentDocs;
      const sheet = deps.sheet();
      const fresh = new Map<string, SurfaceRecord>();
      const missed: Record<string, MissedSurface> = {};
      const capture = (nodes: number) => {
        const out = new Map<string, SurfaceRecord>();
        const at = new Date(deps.now()).toISOString();
        for (const found of findSurfaces(docs, sheet?.maps ?? {}, SNAPSHOT_SURFACES, missed)) {
          try { out.set(found.key, recordSurface(found, found.doc?.defaultView ?? {}, sheet?.ruleTargets ?? {}, nodes, at)); } catch { /* Closed mid-capture. */ }
        }
        return out;
      };
      for (const [key, record] of capture(SNAPSHOT_NODES)) fresh.set(key, record);
      // 3.4.10: the tour's pages carry the focus probes and the surfaces matched with no size (`missedSurfaces`).
      const probes = safeProbes(docs, sheet);
      const checks = safeChecks(docs, sheet);
      return assembleSnapshot({ reason: why, version: deps.version, now: new Date(deps.now()), docs, main: deps.main(), styleId: deps.styleId,
        sheet, surfaces: fresh, extra: { ...(deps.extra?.() ?? {}), probes, checks, ...(Object.keys(missed).length ? { missedSurfaces: missed } : {}) } }, capture).json;
    },
    last: () => last,
    keys: () => [...captured.keys()],
  };
}

// ---- 3.4.27 (AS6, agent m4/3427-capture; in-game snapshots core-ui-snapshot-ingame-20261209-0158{26,47}.json) ----
// The overlay's Steam menu and Quick Access were still in Steam's look although Core's sheet was in their documents
// (agent.log "Core installed into: SP Overlay..., MainMenu_uid253 (sheet, no stars), QuickAccess_uid253"): the rules
// did not match the overlay's classes, and the in-game snapshot held only the surfaces Big Picture's selector table finds
// (a closed menu at -240 px, a few Quick Access parts), so the overlay's class map could not be learned. An in-game
// snapshot now also records each MainMenu_* and QuickAccess_* document whole (`overlayDocuments`): its body's tree in the
// surfaces' node format (classes, box, computed background, border and colours, text styles on text, matched Core rule
// groups, short labels), labelled per document (title, kind, focused, Core's sheet and stars in it), with per document
// how many nodes matched a Core rule and the classes most often seen on nodes no rule matched, and one summary note.
// Completeness over size: up to OVERLAY_TREE_3427.nodes nodes per document, OVERLAY_TREE_3427.depth levels, halved
// until the block fits OVERLAY_TREE_3427.maxBytes (the whole file stays under SNAPSHOT_MAX_BYTES; surfaces are dropped
// first when it would not).
export const OVERLAY_DOC_TITLE_3427 = /^(?:MainMenu_|QuickAccess_)/;
export const OVERLAY_TREE_3427 = { nodes: 2000, depth: 40, docs: 4, maxBytes: 1_400_000, minNodes: 60, unmatched: 40 } as const;
export type OverlayTreeRecord = { doc: number; title: string; kind: "menu" | "qam"; focused: boolean; sheet: boolean; stars: boolean; width: number; height: number;
  nodes: number; truncated: boolean; ruleNodes: number; rules: Record<string, number>; unmatched: Array<[string, number]>; tree: SnapshotNode };
export type OverlayTrees = { note: string; nodesPerDoc: number; documents: OverlayTreeRecord[] };
function overlayTally(tree: SnapshotNode, limit: number): { ruleNodes: number; rules: Record<string, number>; unmatched: Array<[string, number]> } {
  let ruleNodes = 0;
  const rules: Record<string, number> = {}, classes = new Map<string, number>();
  const stack: SnapshotNode[] = [tree];
  while (stack.length) {
    const node = stack.pop()!;
    if (node.m?.length) { ruleNodes++; for (const id of node.m) rules[id] = (rules[id] ?? 0) + 1; }
    else for (const name of node.c ?? []) classes.set(name, (classes.get(name) ?? 0) + 1);
    for (const kid of node.k ?? []) stack.push(kid);
  }
  const unmatched = [...classes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
  return { ruleNodes, rules, unmatched };
}
export function captureOverlayTrees(docs: any[], rules: Record<string, string>, limits: { nodes: number; depth: number; docs: number; maxBytes: number; minNodes: number; unmatched: number } = OVERLAY_TREE_3427): OverlayTrees | undefined {
  const picked: Array<{ doc: any; index: number; title: string }> = [];
  docs.forEach((doc, index) => {
    let title = "";
    try { title = String(doc?.title ?? ""); } catch { title = ""; }
    if (OVERLAY_DOC_TITLE_3427.test(title) && picked.length < limits.docs) picked.push({ doc, index, title: clip(title, 40) });
  });
  if (!picked.length) return undefined;
  const take = (nodes: number): OverlayTreeRecord[] => picked.flatMap(({ doc, index, title }) => {
    try {
      const root = doc.body ?? doc.documentElement;
      if (!root) return [];
      const view: SnapshotView = doc.defaultView ?? {};
      const { tree, nodes: count, truncated } = captureTree(root, view, { nodes, depth: limits.depth, labels: true, rules });
      let focused = false, sheet = false, stars = false;
      try { focused = doc.hasFocus?.() === true; } catch { focused = false; }
      try { sheet = !!doc.getElementById?.("core-ui-style"); } catch { sheet = false; }
      try { stars = !!doc.querySelector?.("canvas[data-core-ui-stars]"); } catch { stars = false; }
      return [{ doc: index, title, kind: /^MainMenu_/.test(title) ? "menu" as const : "qam" as const, focused, sheet, stars,
        width: Number(view.innerWidth) || 0, height: Number(view.innerHeight) || 0, nodes: count, truncated, ...overlayTally(tree, limits.unmatched), tree }];
    } catch { return []; }
  });
  let nodes = limits.nodes, documents = take(nodes);
  while (utf8Length(JSON.stringify(documents)) > limits.maxBytes && nodes > limits.minNodes) { nodes = Math.max(limits.minNodes, Math.floor(nodes / 2)); documents = take(nodes); }
  const note = `overlay documents recorded: ${documents.map(d => `${d.title} (${d.kind}${d.focused ? ", focused" : ""}, ${d.sheet ? "sheet" : "no sheet"}, ${d.stars ? "stars" : "no stars"}, `
    + `${d.nodes} nodes${d.truncated ? ", cut" : ""}, ${d.ruleNodes} matched a Core rule)`).join("; ") || "none"}; up to ${nodes} nodes each`;
  return { note, nodesPerDoc: nodes, documents };
}

// ---- The Look section's button ----

// 3.4.24 (AD15, AD17): `extra`, more documents to read with Big Picture's own (the game overlay's menu windows, which the
// in-game snapshot of 3.4.23 left out: its menu was not in the file).
// 3.4.26 (AN9): saveInGame, the game overlay's snapshot (its documents handed in, `why` in its reason).
export const INGAME_SNAPSHOT_VARIANT = "ingame";
type Control = { available(): boolean; saveNow(extra?: any[]): Promise<{ ok?: boolean; path?: string; error?: string } | undefined>; captureNow(reason: string, extra?: any[]): string | undefined;
  saveInGame(extra: any[] | undefined, why: string): Promise<{ ok?: boolean; path?: string; error?: string } | undefined> };
type ControlImpl = { saveNow: (extra?: any[]) => Promise<any>; captureNow?: (reason: string, extra?: any[]) => string; saveInGame?: (extra: any[] | undefined, why: string) => Promise<any> };
let control: ControlImpl | undefined;
export function setCoreUiSnapshotControl(next: ControlImpl | undefined) { control = next; }
export const coreUiSnapshotControl: Control = {
  available: () => !!control,
  saveNow: (extra?: any[]) => control ? control.saveNow(extra) : Promise.resolve({ ok: false, error: "unavailable" }),
  saveInGame: (extra: any[] | undefined, why: string) => control?.saveInGame ? control.saveInGame(extra, why) : Promise.resolve({ ok: false, error: "unavailable" }),
  // UI Tour: the current screen's snapshot JSON, or undefined while Core UI's snapshot is not running.
  captureNow: (reason: string, extra?: any[]) => control?.captureNow ? control.captureNow(reason, extra) : undefined,
};
// The documents of a capture: Big Picture's, then any extra one not already among them.
export function withExtraDocs(base: any[], extra?: any[]): any[] {
  const out = [...base];
  for (const doc of extra ?? []) if (doc && !out.includes(doc)) out.push(doc);
  return out;
}
