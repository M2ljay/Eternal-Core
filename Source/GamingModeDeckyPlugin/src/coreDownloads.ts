// Eternal Core 3.3.15 (rest-of-pages review D1, approved): with nothing downloading, Steam's Downloads page keeps a large
// empty area at its top (the active download's place). Core shows one line there instead, "Nothing downloading · Next:
// TEKKEN 8, Friday 6:07 AM" (the first queued or scheduled item, by its own name and status as Steam shows them), and
// the area shrinks to that line (coreUiStyles.ts, downloads-page: [data-core-downloads-idle]). While something
// downloads, Steam's area is left as it is and Core's line goes. Self-contained (tests run it on fake elements).

export const DOWNLOADS_IDLE_ATTRIBUTE = "data-core-downloads-idle";
export const DOWNLOADS_LINE_CLASS = "core-downloads-line";

type Words = { idle: string; next: string };
const WORDS: Record<string, Words> = {
  en: { idle: "Nothing downloading", next: "Next" },
  it: { idle: "Nessun download in corso", next: "Prossimo" },
  es: { idle: "No se descarga nada", next: "Siguiente" },
  fr: { idle: "Aucun téléchargement", next: "Ensuite" },
  de: { idle: "Kein Download aktiv", next: "Als Nächstes" },
  pt: { idle: "Nada sendo baixado", next: "Próximo" },
  ru: { idle: "Ничего не загружается", next: "Далее" },
  uk: { idle: "Нічого не завантажується", next: "Далі" },
  zh: { idle: "没有正在下载的内容", next: "下一个" },
  ja: { idle: "ダウンロード中のものはありません", next: "次" },
  ko: { idle: "다운로드 중인 항목 없음", next: "다음" },
  hi: { idle: "कुछ भी डाउनलोड नहीं हो रहा", next: "अगला" },
};
export const DOWNLOADS_LANGUAGES = Object.keys(WORDS);
export function coreDownloadsWords(locale: string): Words {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language] ?? WORDS.en;
}

const clean = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
// The line's text: the idle words, then the next item when there is one ("Next: <name>, <when>").
export function downloadsLine(words: Words, name?: string, when?: string): string {
  const title = clean(name), at = clean(when);
  return title ? `${words.idle} · ${words.next}: ${title}${at ? `, ${at}` : ""}` : words.idle;
}

type Parts = { top?: string; item?: string; name?: string; status?: string };
// 3.4.6 (queue 4: no Core empty screen with nothing downloading): with a queue, an unscheduled list or finished
// downloads below, the page is not empty, so the full-page message (syncDownloadsEmpty) stays away; the idle top area
// is now Core's empty screen in small: the emblem, the idle line in Core's display face and, when nothing is next, the
// line about what shows up here (DOWNLOADS_BODY_ATTRIBUTE, drawn by the stylesheet).
export const DOWNLOADS_BODY_ATTRIBUTE = "data-core-body";
// Answers whether the idle line is shown.
export function syncDownloadsLine(doc: any, parts: Parts, words: Words & { body?: string }): boolean {
  if (!parts.top || !parts.item) return false;
  const top = doc.querySelector(parts.top);
  if (!top) return false;
  const busy = !!top.querySelector(parts.item);
  let line = top.querySelector(`:scope > .${DOWNLOADS_LINE_CLASS}`);
  if (busy) {
    if (top.hasAttribute(DOWNLOADS_IDLE_ATTRIBUTE)) top.removeAttribute(DOWNLOADS_IDLE_ATTRIBUTE);
    try { line?.remove(); } catch { /* Gone with Steam's area. */ }
    return false;
  }
  const next = doc.querySelector(parts.item);
  const name = parts.name ? next?.querySelector(parts.name)?.textContent : undefined;
  const when = parts.status ? next?.querySelector(parts.status)?.textContent : undefined;
  const text = downloadsLine(words, name, when);
  if (!line) {
    line = doc.createElement("div");
    line.className = DOWNLOADS_LINE_CLASS;
    top.insertBefore(line, top.firstChild ?? null);
  }
  if (line.textContent !== text) line.textContent = text;
  const body = !name && words.body ? words.body : "";
  try {
    if (body) { if (line.getAttribute?.(DOWNLOADS_BODY_ATTRIBUTE) !== body) line.setAttribute(DOWNLOADS_BODY_ATTRIBUTE, body); }
    else if (line.hasAttribute?.(DOWNLOADS_BODY_ATTRIBUTE)) line.removeAttribute(DOWNLOADS_BODY_ATTRIBUTE);
  } catch { /* The line alone. */ }
  if (!top.hasAttribute(DOWNLOADS_IDLE_ATTRIBUTE)) top.setAttribute(DOWNLOADS_IDLE_ATTRIBUTE, "");
  return true;
}

// 3.4.0 (UI Tour 29-downloads.png): with nothing downloading and nothing queued Steam drew nothing at all (no top area
// for the idle line either): an empty black page. Core then shows one message in the page's middle, over its stars,
// in Core's display face ("Nothing downloading", the same words as the idle line, so every language Core has). It goes
// as soon as Steam shows anything of its own: an item, or the idle line's top area. Answers whether it is shown.
export const DOWNLOADS_EMPTY_CLASS = "core-downloads-empty";
// 3.4.5 (3.4.4 tour): also over Steam's idle top area: with nothing downloading and nothing queued the page is Core's
// empty screen (the idle words, then a line about what shows up here), and the idle line under the top bar goes (the
// stylesheet hides it while the empty screen is up), so the words are never said twice.
export function syncDownloadsEmpty(doc: any, parts: Parts & { page?: string }, words: Words & { body?: string }): boolean {
  if (!parts.page) return false;
  const page = doc.querySelector(parts.page);
  if (!page) return false;
  let empty = page.querySelector(`:scope > .${DOWNLOADS_EMPTY_CLASS}`);
  const busy = !!(parts.item && page.querySelector(parts.item));
  if (busy) { try { empty?.remove(); } catch { /* Gone with the page. */ } return false; }
  if (!empty) {
    empty = doc.createElement("div");
    empty.className = DOWNLOADS_EMPTY_CLASS;
    empty.setAttribute("role", "status");
    const text = doc.createElement("span");
    empty.appendChild(text);
    page.appendChild(empty);
  }
  const text = empty.querySelector("span") ?? empty;
  if (text.textContent !== words.idle) text.textContent = words.idle;
  if (words.body) {
    let body = empty.querySelector(`.${DOWNLOADS_EMPTY_CLASS}-body`);
    if (!body) { body = doc.createElement("div"); body.className = `${DOWNLOADS_EMPTY_CLASS}-body`; empty.appendChild(body); }
    if (body.textContent !== words.body) body.textContent = words.body;
  }
  return true;
}

// 3.4.8 (queue 8; the 3.4.7 tour's DOM capture of /downloads had no downloads region at all): with nothing to show Steam
// does not draw its Downloads page, so DownloadsPage matched nothing and the empty screen above never mounted (a blank
// page). On the Downloads route (data-core-page="downloads") with no Downloads page and no item anywhere, the same empty
// screen is mounted on the route's container ([data-react-nav-root]) instead, after two passes in a row (Steam may still
// be drawing the page). It goes the moment Steam draws its page or an item, and on any other route.
export const DOWNLOADS_ROUTE_EMPTY_ATTRIBUTE = "data-core-downloads-route-empty";
export const DOWNLOADS_ROUTE_PASSES_ATTRIBUTE = "data-core-downloads-empty-passes";
export function clearDownloadsRouteEmpty(doc: any): boolean {
  try {
    doc.documentElement?.removeAttribute?.(DOWNLOADS_ROUTE_PASSES_ATTRIBUTE);
    const boxes = Array.from(doc.querySelectorAll?.(`[${DOWNLOADS_ROUTE_EMPTY_ATTRIBUTE}]`) ?? []) as any[];
    for (const box of boxes) box.remove();
    return boxes.length > 0;
  } catch { return false; }
}
export function syncDownloadsRouteEmpty(doc: any, onDownloads: boolean, parts: Parts & { page?: string }, words: Words & { body?: string }): "shown" | "waiting" | "none" {
  try {
    const page = parts.page ? doc.querySelector(parts.page) : null;
    const items = parts.item ? doc.querySelector(parts.item) : null;
    if (!onDownloads || page || items) { clearDownloadsRouteEmpty(doc); return "none"; }
    const html = doc.documentElement;
    const existing = doc.querySelector(`[${DOWNLOADS_ROUTE_EMPTY_ATTRIBUTE}]`);
    if (existing) return "shown";
    const passes = Number(html.getAttribute(DOWNLOADS_ROUTE_PASSES_ATTRIBUTE) ?? 0) + 1;
    html.setAttribute(DOWNLOADS_ROUTE_PASSES_ATTRIBUTE, String(passes));
    if (passes < 2) return "waiting";
    const root = doc.querySelector("[data-react-nav-root]") ?? doc.body;
    const box = doc.createElement("div");
    box.className = DOWNLOADS_EMPTY_CLASS;
    box.setAttribute(DOWNLOADS_ROUTE_EMPTY_ATTRIBUTE, "");
    box.setAttribute("role", "status");
    const text = doc.createElement("span");
    text.textContent = words.idle;
    box.appendChild(text);
    if (words.body) { const body = doc.createElement("div"); body.className = `${DOWNLOADS_EMPTY_CLASS}-body`; body.textContent = words.body; box.appendChild(body); }
    root.appendChild(box);
    return "shown";
  } catch { return "none"; }
}
