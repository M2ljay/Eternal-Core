// Eternal Core 3.3.15 (rest-of-pages review D1, approved): with nothing downloading, Steam's Downloads page keeps a large
// empty area at its top (the active download's place). Core shows one line there instead, "Nothing downloading · Next:
// TEKKEN 8, Friday 6:07 AM" (the first queued or scheduled item, by its own name and status as Steam shows them), and
// the area shrinks to that line (coreUiStyles.ts, downloads-page: [data-core-downloads-idle]). While something
// downloads, Steam's area is left as it is and Core's line goes. Self-contained (tests run it on fake elements).

export const DOWNLOADS_IDLE_ATTRIBUTE = "data-core-downloads-idle";
export const DOWNLOADS_LINE_CLASS = "core-downloads-line";

type Words = { idle: string; next: string; last?: string };
const WORDS: Record<string, Words> = {
  en: { idle: "Nothing downloading", next: "Next", last: "Last finished" },
  it: { idle: "Nessun download in corso", next: "Prossimo", last: "Ultimo completato" },
  es: { idle: "No se descarga nada", next: "Siguiente", last: "Último terminado" },
  fr: { idle: "Aucun téléchargement", next: "Ensuite", last: "Dernier terminé" },
  de: { idle: "Kein Download aktiv", next: "Als Nächstes", last: "Zuletzt fertig" },
  pt: { idle: "Nada sendo baixado", next: "Próximo", last: "Último concluído" },
  ru: { idle: "Ничего не загружается", next: "Далее", last: "Последний завершённый" },
  uk: { idle: "Нічого не завантажується", next: "Далі", last: "Останній завершений" },
  zh: { idle: "没有正在下载的内容", next: "下一个", last: "最近完成" },
  ja: { idle: "ダウンロード中のものはありません", next: "次", last: "最後に完了" },
  ko: { idle: "다운로드 중인 항목 없음", next: "다음", last: "마지막 완료" },
  hi: { idle: "कुछ भी डाउनलोड नहीं हो रहा", next: "अगला", last: "आख़िरी पूरा" },
};
export const DOWNLOADS_LANGUAGES = Object.keys(WORDS);
export function coreDownloadsWords(locale: string): Words {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language] ?? WORDS.en;
}

const clean = (text: unknown) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
// The line's text: the idle words, then the next item when there is one ("Next: <name>, <when>").
// 3.4.27 (AS5, 40-downloads.json: "Nothing downloading · Next: Aliens: Fireteam Elite, Completed: Today 2:06 AM" with the
// Up Next section empty (0) and Aliens the one row of the Completed section): "Next" names only a queued item; with
// nothing queued the line names the last finished download instead ("Last finished: <title>, <time>"). Which is which
// comes from Steam's download items (and The Collector's queue), never from the first row on the page.
export function downloadsLine(words: Words, name?: string, when?: string, kind: "next" | "last" = "next"): string {
  const title = clean(name), at = clean(when);
  const label = kind === "last" ? words.last ?? WORDS.en.last! : words.next;
  return title ? `${words.idle} · ${label}: ${title}${at ? `, ${at}` : ""}` : words.idle;
}
// What the line names: the first queued item, else the newest finished one. `steam` is Steam's download items
// (SteamClient.Downloads.RegisterForDownloadItems: appid, active, completed, paused, queue_position, completed_time in
// seconds), `roms` The Collector's queue (coreDownloadsHub3426.ts RomDownload), `nameOf` an app's display name. Pure.
export type DownloadsHeadline = { kind: "next" | "last"; name: string; at?: number } | undefined;
export function downloadsHeadline3427(steam: any[], roms: Array<{ name: string; state: string; finishedAt: number | null }> = [], nameOf: (appid: number) => string | undefined = () => undefined): DownloadsHeadline {
  const items = (Array.isArray(steam) ? steam : []).slice(0, 400).filter(item => item && Number(item.appid) > 0);
  const queued = items.filter(item => item.completed !== true && item.active !== true)
    .sort((a, b) => (Number(a.queue_position ?? 1e9) < 0 ? 1e9 : Number(a.queue_position ?? 1e9)) - (Number(b.queue_position ?? 1e9) < 0 ? 1e9 : Number(b.queue_position ?? 1e9)));
  for (const item of queued) { const name = clean(nameOf(Number(item.appid))); if (name) return { kind: "next", name }; }
  const rom = roms.find(item => item.state === "queued" || item.state === "paused");
  if (rom && clean(rom.name)) return { kind: "next", name: clean(rom.name) };
  const ms = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : 0; };
  const done = [
    ...items.filter(item => item.completed === true).map(item => ({ name: clean(nameOf(Number(item.appid))), at: ms(item.completed_time ?? item.rt_completed ?? item.time_completed) })),
    ...roms.filter(item => item.state === "done").map(item => ({ name: clean(item.name), at: ms(item.finishedAt) })),
  ].filter(item => item.name).sort((a, b) => b.at - a.at);
  return done[0] ? { kind: "last", name: done[0].name, ...(done[0].at ? { at: done[0].at } : {}) } : undefined;
}
// "2:06 AM" today, else "Dec 8, 2:06 AM", in the page's language.
export function finishedWhen3427(at: number | undefined, locale = "en", now = Date.now()): string {
  if (!at || !Number.isFinite(at)) return "";
  try {
    const date = new Date(at), today = new Date(now);
    const same = date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate();
    return same ? date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }) : date.toLocaleString(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch { return ""; }
}

type Parts = { top?: string; item?: string; name?: string; status?: string };
// 3.4.6 (queue 4: no Core empty screen with nothing downloading): with a queue, an unscheduled list or finished
// downloads below, the page is not empty, so the full-page message (syncDownloadsEmpty) stays away; the idle top area
// is now Core's empty screen in small: the emblem, the idle line in Core's display face and, when nothing is next, the
// line about what shows up here (DOWNLOADS_BODY_ATTRIBUTE, drawn by the stylesheet).
export const DOWNLOADS_BODY_ATTRIBUTE = "data-core-body";
// Answers whether the idle line is shown.
export function syncDownloadsLine(doc: any, parts: Parts, words: Words & { body?: string }, headline?: () => DownloadsHeadline, locale = "en"): boolean {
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
  // 3.4.27 (AS5): named from Steam's own items (headline), never from the first row on the page, which may be a
  // finished one. Without them the line says the idle words alone.
  let named: DownloadsHeadline;
  try { named = headline?.(); } catch { named = undefined; }
  const name = named?.name;
  const text = downloadsLine(words, name, named?.kind === "last" ? finishedWhen3427(named.at, locale) : undefined, named?.kind ?? "next");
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
export const DOWNLOADS_ROUTE_CONTENT = "img:not([data-core-ui-chrome] img):not([data-core-ui-chrome]), canvas:not([data-core-ui-stars]):not([data-core-stars])";
export function downloadsRouteHasContent(doc: any): boolean {
  try { const root = doc.querySelector("[data-react-nav-root]") ?? doc.body; return !!root?.querySelector?.(DOWNLOADS_ROUTE_CONTENT); } catch { return false; }
}
export function syncDownloadsRouteEmpty(doc: any, onDownloads: boolean, parts: Parts & { page?: string }, words: Words & { body?: string }): "shown" | "waiting" | "none" {
  try {
    const page = parts.page ? doc.querySelector(parts.page) : null;
    const items = parts.item ? doc.querySelector(parts.item) : null;
    // 3.4.20 (X17): Downloads is also /library/downloads now, and the class map may name nothing on Steam's page there:
    // anything Steam draws on the route (a game's art, the speed graph) means the page is not empty.
    if (!onDownloads || page || items || downloadsRouteHasContent(doc)) { clearDownloadsRouteEmpty(doc); return "none"; }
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

// ---- 3.4.20 (QUEUE-3.4.15 X17: "none of the W17 download spec landed") ----
// Why: W17's page rules hung off the `downloads` class map's DownloadsPage and on class-name fragments ([class*="Graph"],
// [class*="Pill"], [class*="TopSection"]...). Steam's class names are hashed (no tour capture ever recorded a "downloads"
// surface, even on the Downloads route), so the fragments never matched anything, and the menu opens Downloads at
// /library/downloads, which was not the Downloads page for Core (coreChromeState.ts routePage) until 3.4.20. Now the page
// is the route (html[data-core-page="downloads"], as Media is) and its parts are read by what they are, not by their
// class: this marks them (DOWNLOADS_PART_ATTRIBUTE) and coreUiStyles.ts ("3.4.20 (X17)") paints the marks.
//   hero     the active download's banner: the first wide box near the top holding the speed graph (a canvas or an svg);
//   graph    the speed graph (each canvas, and each svg wider than an icon);
//   pill     a small rounded label filled with Steam's blue or green that is not a button (Update on launch);
//   status   a short line of text in the hero cut by its own box (the "Patching f…" status), shown whole;
//   edge     a box in the hero whose right edge runs past the screen (the right column cut off): it may shrink.
export const DOWNLOADS_PART_ATTRIBUTE = "data-core-dl-part";
const isBlueOrGreen = (value: unknown) => {
  const match = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/.exec(String(value ?? ""));
  if (!match) return false;
  const [r, g, b, a] = [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])];
  if (a <= 0.05) return false;
  const blue = b >= 180 && r <= 120 && b - r >= 90;
  const green = g >= 140 && g - r >= 40 && g - b >= 10;
  return blue || green;
};
const buttonLike = (element: any) => { try { return element.matches?.("button, .DialogButton, [role='button']") === true; } catch { return false; } };
const mark = (element: any, part: string) => { try { if (element.getAttribute?.(DOWNLOADS_PART_ATTRIBUTE) !== part) element.setAttribute(DOWNLOADS_PART_ATTRIBUTE, part); return 1; } catch { return 0; } };
// Answers how many parts were marked this pass. `root` is the route's container; `view` its window.
export function markDownloadsParts(root: any, view: any, limit = 600): number {
  if (!root || !view) return 0;
  const width = Number(view.innerWidth) || 0, height = Number(view.innerHeight) || 0;
  const style = (element: any) => { try { return view.getComputedStyle(element); } catch { return undefined; } };
  const box = (element: any) => { try { return element.getBoundingClientRect(); } catch { return undefined; } };
  let marked = 0, looked = 0, hero: any;
  const queue: any[] = Array.from(root.children ?? []);
  while (queue.length && looked < limit) {
    const element = queue.shift();
    looked++;
    let chrome = false;
    try { chrome = !!element.closest?.("[data-core-ui-chrome]") || element.hasAttribute?.("data-core-ui-chrome"); } catch { chrome = false; }
    if (chrome) continue;
    const tag = String(element?.tagName ?? "").toUpperCase();
    const r = box(element);
    if (tag === "CANVAS") { marked += mark(element, "graph"); continue; }
    if (tag === "SVG") { if (r && r.width > 48) marked += mark(element, "graph"); continue; }
    if (tag === "IMG" || tag === "VIDEO") continue;
    if (!hero && r && r.top < height * 0.45 && r.width >= width * 0.6 && r.height >= 120 && r.height < height * 0.7) {
      let graph = false;
      try { graph = !!element.querySelector?.("canvas, svg"); } catch { graph = false; }
      if (graph) { hero = element; marked += mark(element, "hero"); }
    }
    const computed = r && r.width > 0 ? style(element) : undefined;
    if (computed && !buttonLike(element) && r.height > 0 && r.height <= 32 && isBlueOrGreen(computed.backgroundColor) && /\S/.test(String(element.textContent ?? ""))) marked += mark(element, "pill");
    else if (computed && hero && hero.contains?.(element) && element !== hero) {
      if (r.right > width + 0.5) marked += mark(element, "edge");
      else if (computed.textOverflow === "ellipsis" && element.scrollWidth > element.clientWidth + 1) marked += mark(element, "status");
    }
    try { queue.push(...Array.from(element.children ?? [])); } catch { /* No children. */ }
  }
  // 3.5.5 (item 6, the 3.5.4 tour's downloads-2 "dlFooter: the lists keep 0 px under their last row"): the footer room
  // was given by class path (ItemLists > div > div, corePages3426.ts), which misses a list Steam nests otherwise (the
  // Scheduled list over an idle page). Each list's own scroller (the first scrolling ancestor of its rows, as the tour's
  // check finds it) is marked here and keeps the room by the mark.
  try {
    const scrollers = new Set<any>();
    for (const row of (Array.from(root.querySelectorAll?.("[data-rbd-draggable-id]") ?? []) as any[]).slice(0, 60)) {
      for (let node = row.parentElement, depth = 0; node && node !== root && depth < 12; node = node.parentElement, depth++) {
        if (/(auto|scroll)/.test(String(style(node)?.overflowY ?? ""))) { scrollers.add(node); break; }
      }
    }
    for (const old of Array.from(root.querySelectorAll?.(`[${DL_SCROLLER_3505}]`) ?? []) as any[]) if (!scrollers.has(old)) old.removeAttribute(DL_SCROLLER_3505);
    for (const node of scrollers) if (!node.hasAttribute(DL_SCROLLER_3505)) { node.setAttribute(DL_SCROLLER_3505, ""); marked++; }
  } catch { /* The class path's room stays. */ }
  return marked;
}
export const DL_SCROLLER_3505 = "data-core-dl-scroller";
