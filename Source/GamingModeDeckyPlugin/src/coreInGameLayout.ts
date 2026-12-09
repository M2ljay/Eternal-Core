// Eternal Core 3.4.23 (AC14, Vonn's in-game photos of Persona 3 Reload): the game overlay's Steam menu, measured.
//
// - The collapsed icon rail. With the running game's list focused, Steam slides that list left over the menu's icon
//   column (its soft edge was see-through; Core paints it black), so it covered half of every icon and cut the CORE
//   lockup to "C / by". Steam's collapsed state is in no class Core reads, so it is measured here: the game column's left
//   edge (before Core's shift) against the menu's. While the list sits within RAIL_COLLAPSED_PX of the menu's left edge
//   the rail is "collapsed": the window's root gets INGAME_RAIL_ATTRIBUTE="collapsed" and INGAME_SHIFT_VAR (how far the
//   list must move right to start at the rail's edge), and coreUiStyles.ts ingame-menu-3423 draws the rail INGAME_RAIL_PX
//   wide with the emblem alone and shifts the list. One attribute and one variable on Core's own root, from measurement:
//   nothing static can tell the two states apart.
// - "Core in-game:" diagnostics (logged by the runtime to the agent's log): where the rail ends and the list starts,
//   whether the left menu can scroll and its last row is reachable, whether Walkthrough is in the game's list, and whether
//   the controller diagram is showing. In-game checks cannot run in the UI Tour (no game runs), so the next real game
//   session writes these lines instead, and saves one Core UI snapshot (with a screenshot) the first time the menu is
//   opened over each game.
//
// No imports: tests/core3423-ingame.test.mjs loads it alone and hands it fake documents.

export const INGAME_RAIL_ATTRIBUTE = "data-core-ingame-rail";
export const INGAME_SHIFT_VAR = "--core-ingame-shift";
export const INGAME_RAIL_PX = 56;
// The game list counts as collapsed over the rail while its left edge is this close to the menu's left edge (Steam's
// expanded menu is 240 px wide; the collapsed list starts some 40-60 px in).
export const RAIL_COLLAPSED_PX = 160;
export const INGAME_LAYOUT_MS = 400;
export const INGAME_LOG_PREFIX = "Core in-game:";

type Rect = { left: number; right: number; top: number; bottom: number; width: number; height: number };
const rectOf = (node: any): Rect | undefined => { try { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 && r.height > 0 ? r : undefined; } catch { return undefined; } };
const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

// The plan for one measurement. `appLeftRaw`: the game column's left edge without Core's shift.
export function railPlan(input: { menuLeft: number; appLeftRaw?: number; rail?: number }): { collapsed: boolean; shift: number } {
  const rail = input.rail ?? INGAME_RAIL_PX;
  if (!Number.isFinite(input.menuLeft) || input.appLeftRaw === undefined || !Number.isFinite(input.appLeftRaw)) return { collapsed: false, shift: 0 };
  const collapsed = input.appLeftRaw < input.menuLeft + RAIL_COLLAPSED_PX;
  return { collapsed, shift: collapsed ? Math.max(0, Math.round(input.menuLeft + rail - input.appLeftRaw)) : 0 };
}

export type InGameSelectors = { menu?: string; app?: string; item?: string; panes?: string[] };
export type InGameMeasure = {
  railRight: number; appLeft: number; appLeftRaw: number; shift: number; collapsed: boolean;
  scroll: { height: number; client: number; overflowY: string }; lastRowVisible: boolean | null;
  walkthrough: boolean; guides: boolean; diagram: "shown" | "hidden" | "none";
};

const shiftOf = (doc: any): number => {
  const text = safe(() => String(doc.documentElement.style.getPropertyValue(INGAME_SHIFT_VAR) || ""), "");
  const value = parseFloat(text);
  return Number.isFinite(value) ? value : 0;
};

// One look at an overlay menu document. Undefined when it holds no visible menu with a game column.
export function measureInGameMenu(doc: any, sel: InGameSelectors): InGameMeasure | undefined {
  if (!sel.menu || !sel.app) return undefined;
  const menu = safe(() => Array.from(doc.querySelectorAll(sel.menu!)).find(node => rectOf(node)), undefined) as any;
  const app = safe(() => Array.from(doc.querySelectorAll(sel.app!)).find(node => rectOf(node)), undefined) as any;
  const m = rectOf(menu), a = rectOf(app);
  // The menu on screen (Steam slides a closed menu out to the left, still laid out).
  if (!m || !a || m.right <= 0 || a.right <= 0) return undefined;
  const shift = shiftOf(doc);
  const appLeftRaw = a.left - shift;
  const plan = railPlan({ menuLeft: m.left, appLeftRaw });
  const view = doc.defaultView;
  const overflowY = safe(() => String(view.getComputedStyle(menu).overflowY), "");
  const rows: any[] = sel.item ? safe(() => Array.from(menu.querySelectorAll(sel.item!)), [] as any[]) : [];
  const last = rows.length ? rectOf(rows[rows.length - 1]) : undefined;
  const viewHeight = Number(view?.innerHeight) || m.bottom;
  const text = String(safe(() => app.textContent, "") ?? "");
  const panes: any[] = (sel.panes ?? []).flatMap(selector => safe(() => Array.from(app.querySelectorAll(selector)), [] as any[]));
  const shownPane = panes.find(node => rectOf(node) && safe(() => view.getComputedStyle(node).visibility !== "hidden", true));
  return {
    railRight: Math.round(m.left + (plan.collapsed ? INGAME_RAIL_PX : m.width)), appLeft: Math.round(a.left), appLeftRaw: Math.round(appLeftRaw), shift: plan.shift, collapsed: plan.collapsed,
    scroll: { height: Math.round(Number(menu.scrollHeight) || 0), client: Math.round(Number(menu.clientHeight) || 0), overflowY },
    lastRowVisible: last ? last.bottom <= Math.min(viewHeight, m.bottom) + 1 && last.top >= m.top - 1 : null,
    walkthrough: /Walkthrough|Procedura|Soluci|Soluce|Komplettl|Detonado|Проходж|Прохожд|攻略|공략|वॉकथ्रू/i.test(text),
    guides: /\bGuides?\b|Guide|Guías|Anleitungen/i.test(text),
    diagram: panes.length === 0 ? "none" : shownPane ? "shown" : "hidden",
  };
}

// Sets the rail's attribute and the shift on the document's root, only when they change. Answers whether it wrote.
export function applyRail(doc: any, plan: { collapsed: boolean; shift: number }): boolean {
  const root = doc?.documentElement;
  if (!root) return false;
  let wrote = false;
  const want = plan.collapsed ? "collapsed" : "open";
  if (safe(() => root.getAttribute(INGAME_RAIL_ATTRIBUTE), null) !== want) { safe(() => root.setAttribute(INGAME_RAIL_ATTRIBUTE, want), undefined); wrote = true; }
  const value = `${plan.collapsed ? plan.shift : 0}px`;
  if (safe(() => root.style.getPropertyValue(INGAME_SHIFT_VAR), "") !== value) { safe(() => root.style.setProperty(INGAME_SHIFT_VAR, value), undefined); wrote = true; }
  return wrote;
}

export function clearRail(doc: any): void {
  const root = doc?.documentElement;
  safe(() => root.removeAttribute(INGAME_RAIL_ATTRIBUTE), undefined);
  safe(() => root.style.removeProperty(INGAME_SHIFT_VAR), undefined);
}

// The diagnostic line for one measurement (no user data: positions, counts and yes/no only).
export function inGameLine(app: number, m: InGameMeasure): string {
  const cover = m.appLeft < m.railRight - 1 ? `covers the rail by ${m.railRight - m.appLeft} px` : "beside the rail";
  const scrolls = m.scroll.height > m.scroll.client + 1 ? (/(auto|scroll)/.test(m.scroll.overflowY) ? "scrolls" : `cannot scroll (overflow-y ${m.scroll.overflowY || "?"})`) : "fits";
  return `${INGAME_LOG_PREFIX} menu over app ${app}: rail ${m.collapsed ? "collapsed" : "open"}, ends at ${m.railRight} px; game list from ${m.appLeft} px (${cover}, shift ${m.shift} px); `
    + `left menu ${scrolls} (${m.scroll.height}/${m.scroll.client} px), last row ${m.lastRowVisible === null ? "unknown" : m.lastRowVisible ? "on screen" : "off screen"}; `
    + `Walkthrough ${m.walkthrough ? "present" : "missing"}${m.guides ? "" : " (no Guides row)"}; controller diagram ${m.diagram}`;
}

// ---- 3.4.23 (AC14, Vonn and Gemini 01:21): the compact controller layout card ----
// While Controller settings has the focus in the game's list, a small card slides in on the right instead of Steam's full
// diagram: "Controller layout", the active layout's name and a few of its bindings, read from Steam's own (hidden)
// layout summary; A on the row opens Steam's full layout as before. Pure reading here; the runtime draws it.
export const PREVIEW_CLASS = "core-ingame-preview";
export const PREVIEW_BINDINGS = 4;
export type PreviewWords = { kicker: string; open: string };
const PREVIEW_WORDS: Record<string, PreviewWords> = {
  en: { kicker: "Controller layout", open: "Open controller settings" }, it: { kicker: "Schema controller", open: "Apri impostazioni controller" },
  es: { kicker: "Esquema del mando", open: "Abrir ajustes del mando" }, fr: { kicker: "Configuration de la manette", open: "Ouvrir les réglages de la manette" },
  de: { kicker: "Controller-Layout", open: "Controller-Einstellungen öffnen" }, pt: { kicker: "Esquema do comando", open: "Abrir definições do comando" },
  uk: { kicker: "Схема контролера", open: "Відкрити налаштування контролера" }, ru: { kicker: "Схема контроллера", open: "Открыть настройки контроллера" },
  zh: { kicker: "控制器布局", open: "打开控制器设置" }, ja: { kicker: "コントローラー配置", open: "コントローラー設定を開く" },
  ko: { kicker: "컨트롤러 레이아웃", open: "컨트롤러 설정 열기" }, hi: { kicker: "कंट्रोलर लेआउट", open: "कंट्रोलर सेटिंग्स खोलें" },
};
export const previewLanguages = Object.keys(PREVIEW_WORDS);
export function previewWords(locale: string): PreviewWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return PREVIEW_WORDS[language === "ua" ? "uk" : language] ?? PREVIEW_WORDS.en;
}
// The layout's name (the summary's first line) and up to PREVIEW_BINDINGS short binding labels after it, from the texts
// of Steam's summary in reading order. "--" (unbound) and repeats are skipped.
export function previewFromTexts(texts: string[]): { name: string; bindings: string[] } {
  const clean = texts.map(text => String(text ?? "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const name = clean.find(text => text.length >= 6 && text.length <= 90) ?? "";
  const bindings: string[] = [];
  for (const text of clean) {
    if (text === name || text === "--" || text.length < 2 || text.length > 24 || bindings.includes(text)) continue;
    bindings.push(text);
    if (bindings.length >= PREVIEW_BINDINGS) break;
  }
  return { name, bindings };
}
// The leaf texts of a summary element, in reading order (at most 200 nodes).
export function leafTexts(root: any): string[] {
  const out: string[] = [];
  const walk = (node: any) => {
    if (out.length >= 200 || !node) return;
    const kids = Array.from(node.children ?? []) as any[];
    if (!kids.length) { const text = String(node.textContent ?? "").trim(); if (text) out.push(text); return; }
    for (const kid of kids) walk(kid);
  };
  try { walk(root); } catch { /* Partial. */ }
  return out;
}

// ---- 3.4.24 (AD15, AD16, Vonn's in-game test of 3.4.23, Persona 3 Reload, log tour-3423/ingame-log.txt) ----
// What 3.4.23 measured was the wrong column. The game overlay's menu is [rail (Menu), the game's panel
// (AppRunningControls: the game's logo over its list, NavigationColumn), the content column on the right (AppColumn:
// the controller summary, the achievements or guides preview)]. 3.4.23 took AppColumn for the game's list, so it
// read the list at 544 px (the right column's edge) and never saw a Guides row in it ("Walkthrough missing (no Guides
// row)", while the screenshot shows Guides), and its "collapsed" test (list within 160 px of the menu's edge) never held
// (the rail stayed 240 px open). Now:
// - the game's list is found by its rows' own React keys (resume, controller-settings, details, achievements, guides,
//   notes, recording, exit, and Core's core-game:*), read through the rows' fibers (`keyOf`, handed in), so neither a
//   class nor the language decides; Walkthrough's place is checked by key (right after Guides; a ROM: after Core's
//   Guides, else Achievements);
// - the rail is collapsed (INGAME_RAIL_PX, icons and the emblem) whenever the game's list is on screen, in both of
//   Steam's own states (its 240 px menu and its 44 px strip): the panel is the rail's flex sibling, so it starts at the
//   rail's right edge with no shift (INGAME_SHIFT_VAR stays 0);
// - the window's root carries INGAME_FOCUS_ATTRIBUTE: "controller" while Controller settings has the focus (the compact
//   layout card shows, nothing else on the right), "pane" while the focus is inside the right column (Steam's full
//   controller pages: drawn as before, dark), "" otherwise (the diagram hidden, the right side clear over the paused
//   game: the content column and its ancestors carry INGAME_CLEAR_ATTRIBUTE, the list INGAME_LIST_ATTRIBUTE).
export const INGAME_FOCUS_ATTRIBUTE = "data-core-ingame-focus";
export const INGAME_CLEAR_ATTRIBUTE = "data-core-ingame-clear";
export const INGAME_LIST_ATTRIBUTE = "data-core-ingame-list";
export const GAME_ROW_KEYS = ["resume", "controller-settings", "details", "achievements", "guides", "notes", "recording", "exit"];
export const CORE_ROW_PREFIX = "core-game:";
export type InGameSelectors3424 = InGameSelectors & { nav?: string; running?: string; navItem?: string; label?: string };
export type InGameRow = { key: string; text: string; node: any; rect?: Rect; focused: boolean };
export type InGameFocus = "" | "controller" | "pane";
export type InGameMeasure3424 = {
  railRight: number; railWidth: number; listLeft: number; listRight: number; open: boolean; rows: InGameRow[]; list?: any; content?: any;
  walkthrough: { present: boolean; afterGuides: boolean; anchor: string }; focus: InGameFocus;
  scroll: { height: number; client: number; overflowY: string }; diagram: "shown" | "hidden" | "none"; rightAlpha: number | null;
};

const isRowKey = (key: string) => GAME_ROW_KEYS.includes(key) || key.startsWith(CORE_ROW_PREFIX);
// Walkthrough's place in the list's keys: right after Guides on a Steam game; a ROM (no Steam Guides row): after Core's
// Guides, else Core's Achievements, else Controller settings.
export function walkthroughPlacement(keys: string[]): { present: boolean; afterGuides: boolean; anchor: string } {
  const at = keys.indexOf(`${CORE_ROW_PREFIX}walkthrough`);
  const anchors = ["guides", `${CORE_ROW_PREFIX}guides`, `${CORE_ROW_PREFIX}achievements`, "achievements", "controller-settings", "resume"];
  const anchor = anchors.find(key => keys.includes(key)) ?? "";
  if (at < 0) return { present: false, afterGuides: false, anchor };
  return { present: true, afterGuides: !!anchor && keys[at - 1] === anchor, anchor };
}

// The rows of the game's list in a document: the first candidates (NavigationMenuItem, the menu's Item, then any focusable
// in the running game's panel) whose React key is a game row's. At most `limit` nodes are read.
export function gameRows(doc: any, sel: InGameSelectors3424, keyOf: (node: any) => string, limit = 120): InGameRow[] {
  const seen = new Set<any>(), out: InGameRow[] = [];
  const scope = [sel.running, sel.nav].filter(Boolean).flatMap(selector => safe(() => Array.from(doc.querySelectorAll(selector)), [] as any[])).find(node => rectOf(node));
  const pools = [sel.navItem, sel.item].filter(Boolean).map(selector => safe(() => Array.from((scope ?? doc).querySelectorAll(selector)), [] as any[]));
  if (scope) pools.push(safe(() => Array.from(scope.querySelectorAll(".Focusable")), [] as any[]));
  let read = 0;
  for (const pool of pools) {
    for (const node of pool) {
      if (read++ >= limit) break;
      if (seen.has(node)) continue;
      const key = safe(() => keyOf(node), "");
      if (!key || !isRowKey(key) || out.some(row => row.key === key)) continue;
      // The outermost node for a key (a row's inner label can carry the same fiber chain).
      if (out.some(row => safe(() => row.node.contains(node), false))) continue;
      seen.add(node);
      const focused = safe(() => !!(node.matches?.(".gpfocus,:focus") || node.querySelector?.(".gpfocus") || node.contains?.(doc.activeElement)), false);
      out.push({ key, text: String(safe(() => node.textContent, "") ?? "").replace(/\s+/g, " ").trim().slice(0, 40), node, rect: rectOf(node), focused });
    }
    if (out.length >= 2) break;
  }
  // Reading order.
  return out.sort((a, b) => (a.rect?.top ?? 0) - (b.rect?.top ?? 0));
}

// The smallest element that holds every row (the list), from the first row up.
export function commonList(rows: InGameRow[]): any {
  if (!rows.length) return undefined;
  let node = rows[0].node?.parentElement;
  while (node && !rows.every(row => safe(() => node.contains(row.node), false))) node = node.parentElement;
  return node;
}

// One look at the overlay's menu document. Undefined when no menu is on screen.
export function measureInGameMenu3424(doc: any, sel: InGameSelectors3424, keyOf: (node: any) => string): InGameMeasure3424 | undefined {
  if (!sel.menu) return undefined;
  const menu = safe(() => Array.from(doc.querySelectorAll(sel.menu!)).find(node => rectOf(node)), undefined) as any;
  const m = rectOf(menu);
  if (!m || m.right <= 0) return undefined;
  const view = doc.defaultView;
  const viewWidth = Number(view?.innerWidth) || 0;
  const rows = gameRows(doc, sel, keyOf);
  const list = commonList(rows);
  const l = rectOf(list) ?? (rows.length ? rows.map(row => row.rect).filter(Boolean).reduce((a: any, r: any) => ({ left: Math.min(a.left, r.left), right: Math.max(a.right, r.right) }), { left: Infinity, right: -Infinity }) : undefined);
  const shown = (node: any) => safe(() => { const style = view.getComputedStyle(node); return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0.05; }, true);
  const open = !!l && rows.length >= 2 && l.right > 0 && (!viewWidth || l.left < viewWidth) && (l.right - l.left) >= 80 && shown(list ?? rows[0].node);
  const content: any = sel.app ? safe(() => (Array.from(doc.querySelectorAll(sel.app!)) as any[]).find(node => rectOf(node) && !(list && safe(() => node.contains(list), false))), undefined) : undefined;
  const active = safe(() => doc.querySelector(".gpfocus") ?? doc.activeElement, undefined) as any;
  const controllerRow = rows.find(row => row.key === "controller-settings");
  const focus: InGameFocus = content && active && safe(() => content.contains(active), false) ? "pane"
    : controllerRow?.focused || safe(() => !!active?.closest?.(`.${PREVIEW_ROW_CLASS}`), false) ? "controller" : "";
  const panes: any[] = (sel.panes ?? []).flatMap(selector => safe(() => Array.from(doc.querySelectorAll(selector)), [] as any[]));
  const shownPane = panes.find(node => rectOf(node) && shown(node));
  const overflowY = safe(() => String(view.getComputedStyle(menu).overflowY), "");
  const rightAlpha = content ? safe(() => alphaOfColour(String(view.getComputedStyle(content).backgroundColor)), null) : null;
  return {
    railRight: Math.round(m.right), railWidth: Math.round(m.width), listLeft: l ? Math.round(l.left) : -1, listRight: l ? Math.round(l.right) : -1, open, rows, list, content,
    walkthrough: walkthroughPlacement(rows.map(row => row.key)), focus,
    scroll: { height: Math.round(Number(menu.scrollHeight) || 0), client: Math.round(Number(menu.clientHeight) || 0), overflowY },
    diagram: panes.length === 0 ? "none" : shownPane ? "shown" : "hidden", rightAlpha,
  };
}
// The row class coreGameColumn.ts gives Controller settings (equal to its GAME_ROW_CONTROLLER_CLASS; a test keeps them equal).
export const PREVIEW_ROW_CLASS = "core-game-row-controller";
export function alphaOfColour(value: string): number {
  const match = /rgba?\(([^)]+)\)/.exec(value);
  if (!match) return value === "transparent" ? 0 : 1;
  const parts = match[1].split(",").map(part => parseFloat(part));
  return parts.length >= 4 && Number.isFinite(parts[3]) ? parts[3] : 1;
}

// The rail and focus state on the window's root, the content column's ancestors marked clear and the list marked (only
// when they change). Answers whether it wrote.
export function applyInGame(doc: any, m: { open: boolean; focus: InGameFocus; list?: any; content?: any }): boolean {
  const root = doc?.documentElement;
  if (!root) return false;
  let wrote = false;
  const set = (node: any, name: string, value: string | null) => {
    const now = safe(() => node.getAttribute(name), null);
    if (now === value) return;
    safe(() => value === null ? node.removeAttribute(name) : node.setAttribute(name, value), undefined);
    wrote = true;
  };
  set(root, INGAME_RAIL_ATTRIBUTE, m.open ? "collapsed" : "open");
  set(root, INGAME_FOCUS_ATTRIBUTE, m.focus || null);
  if (safe(() => root.style.getPropertyValue(INGAME_SHIFT_VAR), "") !== "0px") { safe(() => root.style.setProperty(INGAME_SHIFT_VAR, "0px"), undefined); wrote = true; }
  if (m.open && m.list) set(m.list, INGAME_LIST_ATTRIBUTE, "1");
  // The content column and every ancestor up to the body (the list's own ancestors among them: the list paints itself).
  if (m.open && m.content) for (let node = m.content; node && node !== root && node !== doc.body; node = node.parentElement) set(node, INGAME_CLEAR_ATTRIBUTE, "1");
  return wrote;
}
export function clearInGame(doc: any): void {
  clearRail(doc);
  const root = doc?.documentElement;
  safe(() => root.removeAttribute(INGAME_FOCUS_ATTRIBUTE), undefined);
}

// The diagnostic line (positions, counts, keys and yes/no only).
export function inGameLine3424(app: number, m: InGameMeasure3424): string {
  const keys = m.rows.map(row => row.key.replace(CORE_ROW_PREFIX, "+")).join(",");
  const beside = m.listLeft < 0 ? "no list" : m.listLeft < m.railRight - 1 ? `covers the rail by ${m.railRight - m.listLeft} px` : "beside the rail";
  const scrolls = m.scroll.height > m.scroll.client + 1 ? (/(auto|scroll)/.test(m.scroll.overflowY) ? "scrolls" : "cannot scroll") : "fits";
  const walk = m.walkthrough.present ? (m.walkthrough.afterGuides ? `Walkthrough under ${m.walkthrough.anchor}` : `Walkthrough misplaced (anchor ${m.walkthrough.anchor || "none"})`)
    : `Walkthrough missing (anchor ${m.walkthrough.anchor || "none"})`;
  return `${INGAME_LOG_PREFIX} menu over app ${app}: game list ${m.open ? "open" : "closed"} (${m.rows.length} rows: ${keys || "none"}); rail ${m.railWidth} px, ends at ${m.railRight} px; `
    + `list ${m.listLeft}-${m.listRight} px (${beside}); left menu ${scrolls}; ${walk}; focus ${m.focus || "list"}; controller diagram ${m.diagram}; right side ${m.rightAlpha === null ? "?" : m.rightAlpha < 0.05 ? "clear" : `painted (${m.rightAlpha.toFixed(2)})`}`;
}

// ---- 3.4.26 (AN9, Vonn's TV test of 3.4.25: the overlay's Steam menu and Quick Access in Steam's own look) ----
// Which of Steam's documents belong to a game's overlay (its window and its Steam menu and Quick Access BrowserViews; Big
// Picture's own MainMenu_ / QuickAccess_ windows share those names, so each is listed with whether it holds the focus),
// what Core installed into each (its sheet, the Starfield), and the line logged when the overlay opens a panel.
export const OVERLAY_DOC_TITLE = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export const CORE_SHEET_ID = "core-ui-style";
export const INGAME_PASS_ATTRIBUTE = "data-core-ingame-pass";
export const INGAME_DOWN_ATTRIBUTE = "data-core-ingame-down";
export const INGAME_QAM_SCROLL_ATTRIBUTE = "data-core-ingame-qam-scroll";
export const OVERLAY_REPORT_MS = 900;
export type OverlaySide = "menu" | "qam";
export type OverlayDocState = { title: string; kind: "overlay" | "menu" | "qam"; sheet: boolean; stars: boolean; focused: boolean; rail: string };
export function isOverlayDocTitle(title: unknown): boolean { return OVERLAY_DOC_TITLE.test(String(title ?? "")); }
// Steam's side menus: 1 the Steam menu, 2 Quick Access.
export function overlaySideOf(side: unknown): OverlaySide | undefined { return Number(side) === 1 ? "menu" : Number(side) === 2 ? "qam" : undefined; }
export function overlayDocState(doc: any): OverlayDocState | undefined {
  const title = String(safe(() => doc.title, "") ?? "");
  if (!isOverlayDocTitle(title)) return undefined;
  const kind = /^MainMenu_/.test(title) ? "menu" : /^QuickAccess_/.test(title) ? "qam" : "overlay";
  const view = safe(() => doc.defaultView, undefined) as any;
  const stars = safe(() => (Array.from(doc.querySelectorAll("canvas[data-core-ui-stars]")) as any[]).some(node => !!rectOf(node) && view?.getComputedStyle?.(node)?.display !== "none"), false);
  return { title: title.slice(0, 32), kind, sheet: !!safe(() => doc.getElementById(CORE_SHEET_ID), null), stars, focused: safe(() => doc.hasFocus?.() === true, false),
    rail: String(safe(() => doc.documentElement.getAttribute(INGAME_RAIL_ATTRIBUTE), "") ?? "") };
}
// The document an open panel lives in: the focused one of its kind, else the first of its kind.
export function openPanelDoc<T extends { kind: string; focused: boolean }>(states: T[], side: OverlaySide): T | undefined {
  const kind = side === "menu" ? "menu" : "qam";
  return states.find(state => state.kind === kind && state.focused) ?? states.find(state => state.kind === kind);
}
// The line logged when a game overlay opens a panel (titles and yes/no only).
export function overlayInstallLine(app: number, side: OverlaySide, states: OverlayDocState[], windows: number): string {
  const name = side === "menu" ? "Steam menu" : "Quick Access";
  const flags = (state: OverlayDocState) => [state.sheet ? "sheet" : "no sheet", state.stars ? "stars" : "no stars", ...(state.focused ? ["focused"] : []), ...(state.rail ? [`rail ${state.rail}`] : [])].join(", ");
  const reached = states.filter(state => state.sheet), missed = states.filter(state => !state.sheet);
  const open = openPanelDoc(states, side);
  return `${INGAME_LOG_PREFIX} overlay opened (${name}) over app ${app}; overlay windows ${windows}; Core installed into: `
    + `${reached.length ? reached.map(state => `${state.title} (${flags(state)})`).join(", ") : "none"}`
    + `${missed.length ? `; not reached: ${missed.map(state => `${state.title} (${flags(state)})`).join(", ")}` : ""}`
    + `; ${name} document ${open ? (open.sheet ? "styled" : "found, unstyled") : "not found"}`;
}
// Whether a Down press moved the focus: the focused element before and after it.
export function focusMoved(before: any, after: any): "moved" | "stuck" | "lost" {
  if (!after) return "lost";
  return before && after === before ? "stuck" : "moved";
}
// A panel's scroll after Down presses: "scrolls" (its scroller moved), "fits" (nothing to scroll), "stuck" (more below,
// never reached), "none" (no scroller found).
export function scrollVerdict(scroller: { before: number; after: number; height: number; client: number } | undefined): "scrolls" | "fits" | "stuck" | "none" {
  if (!scroller) return "none";
  if (scroller.height <= scroller.client + 2) return "fits";
  return scroller.after > scroller.before + 1 ? "scrolls" : "stuck";
}
