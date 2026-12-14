// Eternal Core 3.4.20 (X22, Gemini's spec for Quick Access > Notifications): Steam's own Notifications tab in Core's
// Option B look. Steam draws the list (its rows are the toast templates' StandardTemplate cards; Core's own entries are
// Decky's, drawn with the same classes); Core only marks and adds, never moves or removes a node of Steam's:
//
// - every entry's focusable box is marked `data-core-notif` ("new" while Steam shows its unread dot, else "earlier"),
//   so the stylesheet (coreUiStyles.ts notificationsCss) gives it the row focus (grey plate, crimson bar in its gutter)
//   and turns the unread dot into Core's 7 px crimson dot;
// - an entry with no art of its own gets a 28 px contextual icon (Core's arc reactor for Core and its updates, a download
//   arrow, a trophy, # for Assemble, Steam's mark otherwise);
// - the NEW and EARLIER kickers, straight on the starfield, before the first unread and the first read entry, but only
//   while Steam's own order already groups them (unread first): Core never reorders Steam's list, so a mixed list gets no
//   kickers rather than wrong ones;
// - the unread count as a crimson pill after the tab's title (none at 0);
// - "All caught up" when the open tab is Notifications and it holds nothing to focus.
//
// Not here: "Clear all". A button Core adds to Steam's DOM is not in Steam's focus graph (the D-pad never reaches it).
// 3.4.21 (Y14) added one by wrapping the tab's own panel (coreNotificationsClear.tsx); 3.5.3 removed it (Vonn's decision):
// Core no longer wraps or decorates Steam's Notifications tab.
//
// Pure apart from the DOM it is handed: tests/core3420-notifications.test.mjs runs it on a fake document.

import { emblemSvg } from "./coreMarkGeometry";

export const NOTIF_ATTRIBUTE = "data-core-notif";
export const NOTIF_KIND_ATTRIBUTE = "data-core-notif-kind";
export const NOTIF_KICKER_ATTRIBUTE = "data-core-notif-kicker";
export const NOTIF_ICON_ATTRIBUTE = "data-core-notif-icon";
export const NOTIF_PILL_ATTRIBUTE = "data-core-notif-pill";
export const NOTIF_EMPTY_ATTRIBUTE = "data-core-notif-empty";
// 3.4.26 (AM5): equal to coreMotion3426.ts NOTIF_LIST_ATTRIBUTE (a test keeps them equal; this module stays self-contained).
export const NOTIF_LIST_ATTRIBUTE = "data-core-notif-list";
export const NOTIFICATIONS_TAB = 0;
// 3.4.23 (AB5): the mark Core's own toasts carry in Steam's template (coreToasts / the toast renderer set it).
export const TOAST_LOGO_ATTRIBUTE = "data-core-toast-logo";

export type NotifKind = "core" | "download" | "achievement" | "assemble" | "steam";
export type NotifWords = { fresh: string; earlier: string; empty: string; unread: string };

const WORDS: Record<string, NotifWords> = {
  en: { fresh: "New", earlier: "Earlier", empty: "All caught up", unread: "{n} unread" },
  it: { fresh: "Nuove", earlier: "Precedenti", empty: "Tutto letto", unread: "{n} da leggere" },
  es: { fresh: "Nuevas", earlier: "Anteriores", empty: "Todo al día", unread: "{n} sin leer" },
  fr: { fresh: "Nouvelles", earlier: "Plus tôt", empty: "Vous êtes à jour", unread: "{n} non lues" },
  de: { fresh: "Neu", earlier: "Früher", empty: "Alles gelesen", unread: "{n} ungelesen" },
  pt: { fresh: "Novas", earlier: "Anteriores", empty: "Tudo em dia", unread: "{n} por ler" },
  uk: { fresh: "Нові", earlier: "Раніше", empty: "Усе переглянуто", unread: "Непрочитаних: {n}" },
  ru: { fresh: "Новые", earlier: "Ранее", empty: "Всё просмотрено", unread: "Непрочитанных: {n}" },
  zh: { fresh: "新通知", earlier: "较早", empty: "已全部查看", unread: "{n} 条未读" },
  ja: { fresh: "新着", earlier: "以前", empty: "すべて確認済み", unread: "未読 {n} 件" },
  ko: { fresh: "새 알림", earlier: "이전", empty: "모두 확인했습니다", unread: "읽지 않음 {n}개" },
  hi: { fresh: "नई", earlier: "पहले की", empty: "सब देख लिया", unread: "{n} अपठित" },
};
export const notifLanguages = Object.keys(WORDS);
export function notifWords(locale: string): NotifWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// The entry's category from its words (Steam's own English headers and Core's names; anything else is Steam's).
export function notifKind(text: string): NotifKind {
  const value = String(text ?? "").trim();
  if (/^(Core|Eternal|Updates available|Core updated)\b/i.test(value)) return "core";
  if (/^Assemble\b|Discord/i.test(value)) return "assemble";
  if (/\bdownload/i.test(value)) return "download";
  if (/achievement|trophy|unlocked/i.test(value)) return "achievement";
  return "steam";
}

// The 28 px icons (the tile's fill and size are the stylesheet's). currentColor is the tile's steel; Core's reactor
// carries its crimson heart.
const SVG = (body: string) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
// 3.4.22 (Z26): Core's small emblem (the heart alone, as below 48 px everywhere), 20 px in the 28 px tile.
export const CORE_NOTIF_EMBLEM = emblemSvg("core", "alone", "core-notif-", 20).replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, '<svg$1 width="20" height="20" aria-hidden="true"');
export const NOTIF_ICONS: Record<NotifKind, string> = {
  // 3.4.22 (Z26, Vonn: "Core's notification icon is used nowhere else"): Core's own emblem (the brand masters' art,
  // coreMarkGeometry.ts; the same small mark as Quick Access > Core's title and the Steam menu), never a hand-drawn glyph.
  core: CORE_NOTIF_EMBLEM,
  download: SVG(`<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>`),
  achievement: SVG(`<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4"/><path d="M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4"/><path d="M8 20h8"/>`),
  assemble: SVG(`<path d="M9 4L7 20"/><path d="M17 4l-2 16"/><path d="M4 9h16"/><path d="M3 15h16"/>`),
  steam: SVG(`<circle cx="15.5" cy="8.5" r="3.5"/><circle cx="8" cy="16" r="3"/><path d="M10.6 14.6l2.6-3.4"/>`),
};

export type NotifSelectors = { row?: string; newIndicator?: string; title?: string; qamTitle?: string; content?: string; menu?: string };
type Node = any;

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };
const visible = (node: Node) => safe(() => { const rect = node.getBoundingClientRect(); return rect.width > 0 && rect.height > 0; }, true);

// An entry's box: the nearest Focusable around Steam's template (what the D-pad lands on), else the template itself.
function unitOf(row: Node, root: Node): Node {
  let node = row;
  for (let depth = 0; node && node !== root && depth < 4; depth++, node = node.parentElement) {
    if (safe(() => node.classList?.contains("Focusable"), false)) return node;
  }
  return row;
}

export type NotifSyncResult = { rows: number; unread: number; grouped: boolean; empty: boolean };

// One pass over one Quick Access document. `tab`: the open Quick Access tab (Steam's MenuStore), when known.
export function syncQamNotifications(doc: Document, sel: NotifSelectors, words: NotifWords, tab?: number): NotifSyncResult {
  const result: NotifSyncResult = { rows: 0, unread: 0, grouped: false, empty: false };
  if (!sel.row) return result;
  const menu: Node = sel.menu ? safe(() => doc.querySelector(sel.menu!), null) : doc.body;
  if (!menu) return result;
  const rows: Node[] = safe(() => Array.from(menu.querySelectorAll(sel.row!)).slice(0, 200), [] as Node[]);
  // Nested template classes (StandardTemplate inside StandardTemplateContainer) count once: the outermost.
  const outer = rows.filter(row => !rows.some(other => other !== row && safe(() => other.contains(row), false)));
  const units: Node[] = [];
  for (const row of outer) {
    const unit = unitOf(row, menu);
    if (units.includes(unit)) continue;
    units.push(unit);
    const unread = !!sel.newIndicator && safe(() => !!unit.querySelector(sel.newIndicator!), false);
    if (unit.getAttribute(NOTIF_ATTRIBUTE) !== (unread ? "new" : "earlier")) unit.setAttribute(NOTIF_ATTRIBUTE, unread ? "new" : "earlier");
    if (unread) result.unread++;
    const kind = notifKind(String(safe(() => (sel.title ? unit.querySelector(sel.title)?.textContent : null) ?? unit.textContent, "") ?? "").slice(0, 120));
    if (unit.getAttribute(NOTIF_KIND_ATTRIBUTE) !== kind) unit.setAttribute(NOTIF_KIND_ATTRIBUTE, kind);
    // The contextual icon, only where Steam drew no art (an avatar, a game's icon) of its own.
    const icon = safe(() => row.querySelector(`[${NOTIF_ICON_ATTRIBUTE}]`), null);
    // 3.4.23 (AB5, tour 3.4.22 56: Core's rows showed two Core marks, Core's 28 px tile and the toast's own 44 px emblem):
    // the art Steam's template already draws counts, an <img> or Core's toast logo ([data-core-toast-logo], an inline SVG
    // inside the template's logo box), so a Core row keeps its one emblem and gets no tile.
    const hasArt = safe(() => !!row.querySelector(`img:not([${NOTIF_ICON_ATTRIBUTE}] img), [${TOAST_LOGO_ATTRIBUTE}]:not([${NOTIF_ICON_ATTRIBUTE}] *)`), false);
    if (!hasArt && (!icon || icon.getAttribute(NOTIF_ICON_ATTRIBUTE) !== kind)) {
      icon?.remove?.();
      const tile = doc.createElement("span");
      tile.setAttribute(NOTIF_ICON_ATTRIBUTE, kind);
      tile.setAttribute("aria-hidden", "true");
      tile.innerHTML = NOTIF_ICONS[kind];
      safe(() => row.insertBefore(tile, row.firstChild), undefined);
    } else if (hasArt && icon) icon.remove?.();
  }
  result.rows = units.length;
  // 3.4.26 (AM5): the list that holds the entries is marked (coreMotion3426.ts NOTIF_STILL_CSS: nothing in it animates;
  // Steam's other rows and wrappers there replayed their toast entrance animations). Only a box that holds an entry.
  const lists = new Set<Element>();
  for (const unit of units) { const parent = safe(() => (unit as any).parentElement as Element | null, null); if (parent && parent !== menu) lists.add(parent); }
  for (const old of safe(() => Array.from(menu.querySelectorAll(`[${NOTIF_LIST_ATTRIBUTE}]`)) as Element[], [] as Element[])) if (!lists.has(old)) old.removeAttribute(NOTIF_LIST_ATTRIBUTE);
  for (const list of lists) if (!list.hasAttribute(NOTIF_LIST_ATTRIBUTE)) list.setAttribute(NOTIF_LIST_ATTRIBUTE, "");
  // Grouped only if every unread entry comes before every read one, and they share one list.
  const firstEarlier = units.findIndex(unit => unit.getAttribute(NOTIF_ATTRIBUTE) === "earlier");
  const lastNew = units.map(unit => unit.getAttribute(NOTIF_ATTRIBUTE)).lastIndexOf("new");
  const parent = units[0]?.parentElement;
  result.grouped = units.length > 0 && (firstEarlier < 0 || lastNew < firstEarlier) && units.every(unit => unit.parentElement === parent);
  const kickers: Node[] = safe(() => Array.from(menu.querySelectorAll(`[${NOTIF_KICKER_ATTRIBUTE}]`)), [] as Node[]);
  const place = (which: "new" | "earlier", before: Node | undefined) => {
    let kicker = kickers.find(node => node.getAttribute(NOTIF_KICKER_ATTRIBUTE) === which);
    if (!result.grouped || !before) { kicker?.remove?.(); return; }
    if (!kicker) { kicker = doc.createElement("div"); kicker.setAttribute(NOTIF_KICKER_ATTRIBUTE, which); }
    const text = which === "new" ? words.fresh : words.earlier;
    if (kicker.textContent !== text) kicker.textContent = text;
    if (before.previousSibling !== kicker) safe(() => before.parentElement.insertBefore(kicker, before), undefined);
  };
  place("new", result.unread ? units.find(unit => unit.getAttribute(NOTIF_ATTRIBUTE) === "new") : undefined);
  place("earlier", firstEarlier >= 0 ? units[firstEarlier] : undefined);
  // The unread count after the tab's title (the title above the list's own column).
  const titles: Node[] = sel.qamTitle ? safe(() => Array.from(menu.querySelectorAll(sel.qamTitle!)), [] as Node[]) : [];
  const titleFor = (unit: Node) => {
    for (let node = unit?.parentElement, depth = 0; node && depth < 12; node = node.parentElement, depth++) {
      const found = titles.find(title => safe(() => node.contains(title), false));
      if (found) return found;
    }
    return undefined;
  };
  const title = units.length ? titleFor(units[0]) : undefined;
  for (const pill of safe(() => Array.from(menu.querySelectorAll(`[${NOTIF_PILL_ATTRIBUTE}]`)), [] as Node[])) {
    if (!title || pill.parentElement !== title || result.unread === 0) pill.remove?.();
  }
  if (title && result.unread > 0) {
    let pill = safe(() => title.querySelector(`[${NOTIF_PILL_ATTRIBUTE}]`), null);
    if (!pill) { pill = doc.createElement("span"); pill.setAttribute(NOTIF_PILL_ATTRIBUTE, "true"); safe(() => title.appendChild(pill), undefined); }
    const count = String(Math.min(99, result.unread));
    if (pill.textContent !== count) pill.textContent = count;
    const label = words.unread.replace("{n}", count);
    if (pill.getAttribute("aria-label") !== label) pill.setAttribute("aria-label", label);
  }
  // "All caught up": the Notifications tab is open, and its column holds no entry.
  const columns: Node[] = sel.content ? safe(() => Array.from(menu.querySelectorAll(sel.content!)), [] as Node[]) : [];
  const open = columns.find(column => visible(column));
  // Steam's inventory and support summaries are focusable rows too: with any of them, the tab is not empty.
  result.empty = tab === NOTIFICATIONS_TAB && units.length === 0 && !!open && !safe(() => open.querySelector(".Focusable"), null);
  for (const node of safe(() => Array.from(menu.querySelectorAll(`[${NOTIF_EMPTY_ATTRIBUTE}]`)), [] as Node[])) {
    if (!result.empty || node.parentElement !== open) node.remove?.();
  }
  if (result.empty && open && !safe(() => open.querySelector(`:scope > [${NOTIF_EMPTY_ATTRIBUTE}]`), null)) {
    const empty = doc.createElement("div");
    empty.setAttribute(NOTIF_EMPTY_ATTRIBUTE, "true");
    empty.setAttribute("role", "status");
    empty.textContent = words.empty;
    safe(() => open.appendChild(empty), undefined);
  }
  return result;
}
