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
