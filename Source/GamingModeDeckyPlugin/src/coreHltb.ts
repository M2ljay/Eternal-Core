// Eternal Core 3.3.12: How long to beat, for every game view (Steam games and The Collector's ROMs), in Activity and in
// Game Info (docs/eternal/CORE-UI.md, "3.3.12: the game view, second pass").
//
// The route, and why. RomM 4.x can store HowLongToBeat times, but only when the server runs with HLTB_API_ENABLED,
// The Collector does not hand them to other plugins, and Core holds no RomM credentials. So Core asks HowLongToBeat
// itself, the way the HLTB for Deck plugin (SDH-Stewardship/hltb-for-deck) does: from the Decky frontend through
// Decky's fetchNoCors (Decky's backend makes the request, so the site's CORS rules do not apply). HowLongToBeat has no
// public API and changes its site often; the search call below follows HowLongToBeat-PythonAPI (ScrappyCocco, October
// 2026), the most closely maintained client:
//   1. GET https://howlongtobeat.com/ and read its Next.js chunks for the search call (a fetch("/api/...") made with
//      method "POST"; "/api/s" when no chunk names one);
//   2. GET <search path>/init?t=<ms> for a short-lived token ({ token, <...key...>, <...val...> });
//   3. POST <search path> with the token (x-auth-token, x-hp-key, x-hp-val) and the search terms; the answer's `data`
//      rows carry comp_main / comp_plus / comp_100 in seconds.
// The match: the row whose profile_steam is the Steam app id (when the search returns it), else the exact name, else
// the closest name (edit distance, then the most submitted times).
//
// Never blocks the page and fails quietly: every call answers null on any trouble, and the card hides. Results are
// cached per game in localStorage (a hit for 7 days, "no data" for 1 day), lookups run one at a time at most one
// HowLongToBeat request every 1.5 s, the token is reused for 10 minutes, and a refused or failing site (429, 403, 5xx,
// an answer that does not parse) pauses every lookup for 30 minutes.
//
// Pure apart from what is handed in (fetch, storage, clock), so the tests drive it with fakes.

export type HltbTimes = {
  // Hours, rounded to one decimal; 0 when HowLongToBeat has no time for that style.
  main: number; extras: number; completionist: number;
  gameId: number; name: string;
};

export type HltbGame = { name: string; appId?: number; rom?: boolean };

export type HltbFetch = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) =>
  Promise<{ status: number; text(): Promise<string> }>;

export type HltbStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export const HLTB_BASE = "https://howlongtobeat.com";
export const HLTB_CACHE_PREFIX = "core.hltb.v1:";
export const HLTB_HIT_TTL_MS = 7 * 24 * 3600 * 1000;
export const HLTB_MISS_TTL_MS = 24 * 3600 * 1000;
export const HLTB_GAP_MS = 1500;
export const HLTB_TOKEN_TTL_MS = 10 * 60 * 1000;
export const HLTB_PAUSE_MS = 30 * 60 * 1000;
// 3.5.4: HowLongToBeat's search moved again, to "/api/search/site" (init "/api/search/site/init?t=<ms>"), with a new body
// (platform, year and gameplay filters as { mode, values }), as the HLTB for Deck plugin (SDH-Stewardship/hltb-for-deck,
// MIT, v1.5.1, November 2026) shows; Core's lookup follows it. The older paths stay as fallbacks.
export const HLTB_FALLBACK_SEARCH = "/api/search/site";
// 3.3.15 (game pages review G6: nothing for any game, Persona 3 Reload included): the paths tried after the one the site's
// scripts name, in order. The site's search moved from "/api/s" to "/api/search" (its init call is
// "/api/search/init?t=<ms>"); 3.3.12 fell back to "/api/s" alone.
export const HLTB_SEARCH_PATHS = ["/api/search/site", "/api/search", "/api/s"] as const;

// Names as HowLongToBeat writes them: trademark signs and edition noise dropped, spaces folded, lower case.
export function normalizeGameName(name: string): string {
  return String(name ?? "")
    .replace(/[™®©]/g, "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/\((?:usa|europe|japan|world|rev [^)]*|v\d[^)]*|en[^)]*)\)/gi, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/[:\-–—_.,!?'"]/g, " ")
    .replace(/\s+/g, " ").trim().toLowerCase();
}

// The cache key: a Steam game by its app id, a ROM (or a shortcut) by its name.
export function hltbCacheKey(game: HltbGame): string {
  const id = Number(game.appId);
  return HLTB_CACHE_PREFIX + (!game.rom && id > 0 && id < 0x80000000 ? `app:${id}` : `name:${normalizeGameName(game.name)}`);
}

// Step 1: the search call's path in one of the site's scripts ("/api/search", "/api/s/abc", "/api/finder/v2"...).
// 3.3.15 (G6): the call's options hold nested objects (headers: { ... }) before method: "POST", which the 3.3.12 pattern
// ([^}]* up to the method) could never cross, so no script ever matched and the stale "/api/s" was used. Now: any
// fetch("/api/<path>"...) with "POST" in the next SEARCH_CALL_SPAN characters, never the init, user or error calls.
const SEARCH_CALL_SPAN = 600;
export function searchPathFromScript(script: string): string | undefined {
  const text = String(script ?? "");
  const call = /fetch\s*\(\s*["'`]\/api\/([a-zA-Z0-9_/]+)["'`]/gi;
  let match: RegExpExecArray | null;
  while ((match = call.exec(text))) {
    const path = match[1].replace(/\/+$/, "");
    if (/(^|\/)(init|user|logout|error|game)(\/|$)/i.test(path)) continue;
    if (/method\s*:\s*["']POST["']/i.test(text.slice(match.index, match.index + SEARCH_CALL_SPAN))) return `/api/${path}`;
  }
  return undefined;
}

// The site's Next.js chunk scripts, in page order.
export function chunkScripts(html: string): string[] {
  const out: string[] = [];
  const pattern = /<script[^>]+src=["']([^"']*\/_next\/static\/chunks\/[^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(String(html ?? ""))) && out.length < 40) {
    const src = match[1];
    out.push(/^https?:/i.test(src) ? src : HLTB_BASE + (src.startsWith("/") ? "" : "/") + src);
  }
  return out;
}

export type HltbToken = { token?: string; key?: string; value?: string };

// Step 2: { token, hpKey, hpVal } (field names vary; the key field names a "key", the value field a "val").
export function tokenFromJson(json: any): HltbToken | undefined {
  if (!json || typeof json !== "object") return undefined;
  const out: HltbToken = {};
  if (typeof json.token === "string") out.token = json.token;
  for (const [name, value] of Object.entries(json)) {
    if (typeof value !== "string" || name === "token") continue;
    if (/key/i.test(name)) out.key = value;
    else if (/val/i.test(name)) out.value = value;
  }
  return out.token || out.key ? out : undefined;
}

export const HLTB_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
export function searchHeaders(token: HltbToken | undefined): Record<string, string> {
  // 3.5.4: a browser's User-Agent, as HLTB for Deck sends (the site refuses bare clients).
  const headers: Record<string, string> = { "content-type": "application/json", accept: "*/*", Origin: HLTB_BASE, Referer: HLTB_BASE + "/",
    "User-Agent": HLTB_USER_AGENT };
  if (token?.token) headers["x-auth-token"] = token.token;
  if (token?.key) headers["x-hp-key"] = token.key;
  if (token?.value !== undefined && token?.key) headers["x-hp-val"] = token.value;
  return headers;
}

export function searchBody(name: string, token: HltbToken | undefined): string {
  const body: Record<string, unknown> = {
    searchType: "games", searchTerms: normalizeGameName(name).split(" ").filter(Boolean), searchPage: 1, size: 20,
    // 3.5.4: the site's current search options (HLTB for Deck 1.5.1): filters as { mode: "include", values: [] }, the
    // time range as nulls, no modifier.
    searchOptions: {
      games: { userId: 0, platform: { mode: "include", values: [] }, sortCategory: "popular", rangeCategory: "main", rangeTime: { min: null, max: null },
        year: { mode: "include", values: [] },
        gameplay: { perspective: { mode: "include", values: [] }, flow: { mode: "include", values: [] }, genre: { mode: "include", values: [] } }, modifier: "" },
      users: { sortCategory: "postcount" }, lists: { sortCategory: "follows" }, filter: "", sort: 0, randomizer: 0,
    },
    useCache: true,
  };
  if (token?.key) body[token.key] = token.value ?? "";
  return JSON.stringify(body);
}

export type HltbRow = { game_id: number; game_name: string; comp_main?: number; comp_plus?: number; comp_100?: number; comp_all_count?: number; profile_steam?: number; game_alias?: string };

// Step 3's answer: the rows that carry a game id and a name; anything else is not trusted.
export function searchRows(json: any): HltbRow[] | undefined {
  if (!json || typeof json !== "object" || !Array.isArray(json.data)) return undefined;
  return json.data.filter((row: any) => row && typeof row === "object" && Number(row.game_id) > 0 && typeof row.game_name === "string").slice(0, 40);
}

// Levenshtein distance (short names only; HowLongToBeat names are short).
export function editDistance(a: string, b: string): number {
  const s = a.slice(0, 120), t = b.slice(0, 120);
  let previous = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i++) {
    const current = [i];
    for (let j = 1; j <= t.length; j++) current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (s[i - 1] === t[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[t.length];
}

// The row for this game: the Steam app id first, then the exact name (or an alias), then the closest name. A closest
// name further than a third of the name's length away is not this game.
export function pickRow(rows: HltbRow[], game: HltbGame): HltbRow | undefined {
  if (!rows.length) return undefined;
  const id = Number(game.appId);
  if (!game.rom && id > 0) {
    const byId = rows.find(row => Number(row.profile_steam) === id);
    if (byId) return byId;
  }
  const want = normalizeGameName(game.name);
  if (!want) return undefined;
  const exact = rows.find(row => normalizeGameName(row.game_name) === want
    || String(row.game_alias ?? "").split(",").some(alias => normalizeGameName(alias) === want));
  if (exact) return exact;
  const ranked = rows.map(row => ({ row, distance: editDistance(want, normalizeGameName(row.game_name)) }))
    .sort((a, b) => a.distance - b.distance || Number(b.row.comp_all_count ?? 0) - Number(a.row.comp_all_count ?? 0));
  return ranked[0].distance <= Math.max(2, Math.floor(want.length / 3)) ? ranked[0].row : undefined;
}

const hours = (seconds: unknown) => { const value = Number(seconds); return value > 0 ? Math.round(value / 360) / 10 : 0; };

export function timesFromRow(row: HltbRow): HltbTimes | undefined {
  const times = { main: hours(row.comp_main), extras: hours(row.comp_plus), completionist: hours(row.comp_100), gameId: Number(row.game_id), name: String(row.game_name) };
  return times.main || times.extras || times.completionist ? times : undefined;
}

// "32 h", "45 min", "1.5 h".
export function formatHours(value: number): string {
  if (!(value > 0)) return "--";
  if (value < 1) return `${Math.max(1, Math.round(value * 60))} min`;
  return `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)} h`;
}

// Progress from the time played against the main story (else main + extras, else completionist): "about 40% through the
// main story". Nothing before a few minutes of play; past the end it says so.
export type HltbProgress = { percent: number; target: "main" | "extras" | "completionist"; beyond: boolean };
export function hltbProgress(times: HltbTimes | undefined, playedMinutes: number): HltbProgress | undefined {
  const played = Number(playedMinutes) / 60;
  if (!times || !(played >= 0.1)) return undefined;
  const target = times.main > 0 ? "main" : times.extras > 0 ? "extras" : times.completionist > 0 ? "completionist" : undefined;
  if (!target) return undefined;
  const total = times[target];
  const percent = Math.round(played / total * 100);
  return { percent: Math.min(percent, 100), target, beyond: percent > 100 };
}

// Cache entries: { at, times } or { at, none: true }.
type Entry = { at: number; times?: HltbTimes; none?: boolean };
export function readCache(storage: HltbStorage | undefined, key: string, now: number): Entry | undefined {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return undefined;
    const entry = JSON.parse(raw) as Entry;
    if (!entry || typeof entry.at !== "number") return undefined;
    const ttl = entry.times ? HLTB_HIT_TTL_MS : HLTB_MISS_TTL_MS;
    return now - entry.at <= ttl && now >= entry.at ? entry : undefined;
  } catch { return undefined; }
}
export function writeCache(storage: HltbStorage | undefined, key: string, entry: Entry): void {
  try { storage?.setItem(key, JSON.stringify(entry)); } catch { /* A full or missing store: no cache. */ }
}

export type HltbClient = {
  // Cached answer only (no request): undefined when the cache has nothing.
  cached(game: HltbGame): HltbTimes | null | undefined;
  // The times, or null for "no data" (also on any failure). Never throws.
  lookup(game: HltbGame): Promise<HltbTimes | null>;
};

export function createHltbClient(deps: { fetch: HltbFetch | undefined; storage?: HltbStorage; now?: () => number;
  wait?: (ms: number) => Promise<void>; log?: (line: string) => void }): HltbClient {
  const now = deps.now ?? (() => Date.now());
  const wait = deps.wait ?? (ms => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const log = (line: string) => { try { deps.log?.(line); } catch { /* Best effort. */ } };
  let searchPath: string | undefined, token: HltbToken | undefined, tokenPath: string | undefined, tokenAt = 0, pausedUntil = 0, lastRequest = -Infinity;
  let queue: Promise<unknown> = Promise.resolve();
  const pending = new Map<string, Promise<HltbTimes | null>>();

  class Refused extends Error {}
  async function request(url: string, init?: Parameters<HltbFetch>[1]): Promise<string> {
    if (!deps.fetch) throw new Refused("no fetch");
    const gap = lastRequest + HLTB_GAP_MS - now();
    if (gap > 0) await wait(gap);
    lastRequest = now();
    const response = await deps.fetch(url, init);
    if (response.status === 429 || response.status === 403 || response.status >= 500) throw new Refused(`HTTP ${response.status}`);
    if (response.status !== 200) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  }

  async function discover(): Promise<string> {
    if (searchPath) return searchPath;
    try {
      const html = await request(HLTB_BASE + "/");
      for (const script of chunkScripts(html).slice(0, 40)) {
        let text = "";
        try { text = await request(script); } catch (error) { if (error instanceof Refused) throw error; continue; }
        const found = searchPathFromScript(text);
        if (found) { log(`[Core] How long to beat: search path ${found} (from the site's scripts)`); return (searchPath = found); }
      }
      log("[Core] How long to beat: no search call in the site's scripts; trying the known paths");
    } catch (error) { if (error instanceof Refused) throw error; log(`[Core] How long to beat: the site's page could not be read (${(error as Error).message})`); }
    return (searchPath = HLTB_FALLBACK_SEARCH);
  }

  async function authToken(path: string, fresh = false): Promise<HltbToken | undefined> {
    // 3.5.4: a token belongs to the path whose init gave it (the site's paths each have their own init).
    if (!fresh && token && tokenPath === path && now() - tokenAt < HLTB_TOKEN_TTL_MS) return token;
    try {
      const text = await request(`${HLTB_BASE}${path}/init?t=${Math.floor(now())}`);
      token = tokenFromJson(JSON.parse(text)); tokenAt = now(); tokenPath = path;
    } catch (error) {
      // 3.3.15: a 403 here is a path without an init call (or a refused one): the search is tried without a token.
      if (error instanceof Refused && !/HTTP 403/.test(error.message)) throw error;
      log(`[Core] How long to beat: no token from ${path}/init (${(error as Error).message})`);
      token = undefined;
    }
    return token;
  }

  // 3.3.15 (G6): the discovered path, then the known ones; per path once with the current token and once with a fresh
  // one. A 403 on the search itself is first taken as a stale token ("Session expired") and retried, and only a 403
  // that a fresh token does not cure pauses the lookups (3.3.12 paused on the first 403, before any retry).
  async function search(name: string): Promise<HltbRow[] | undefined> {
    const first = await discover();
    const paths = [first, ...HLTB_SEARCH_PATHS.filter(path => path !== first)];
    let refused: Refused | undefined;
    for (const path of paths) {
      for (const fresh of [false, true]) {
        const auth = await authToken(path, fresh);
        try {
          const text = await request(HLTB_BASE + path, { method: "POST", headers: searchHeaders(auth), body: searchBody(name, auth) });
          const rows = searchRows(JSON.parse(text));
          if (rows) { searchPath = path; return rows; }
          log(`[Core] How long to beat: ${path} answered without rows`);
        } catch (error) {
          if (error instanceof Refused && !/HTTP 403/.test(error.message)) throw error;
          if (error instanceof Refused) refused = error;
          log(`[Core] How long to beat: ${path} ${fresh ? "with a fresh token " : ""}failed (${(error as Error).message})`);
        }
      }
    }
    searchPath = undefined;
    if (refused) throw refused;
    return undefined;
  }

  async function run(game: HltbGame, key: string): Promise<HltbTimes | null> {
    if (now() < pausedUntil) return null;
    try {
      const rows = await search(game.name);
      if (!rows) { log(`[Core] How long to beat: no answer for "${game.name}"`); return null; }
      const row = pickRow(rows, game);
      const times = row ? timesFromRow(row) : undefined;
      writeCache(deps.storage, key, times ? { at: now(), times } : { at: now(), none: true });
      return times ?? null;
    } catch (error) {
      if (error instanceof Refused) { pausedUntil = now() + HLTB_PAUSE_MS; log(`[Core] How long to beat paused for 30 minutes (${(error as Error).message})`); }
      return null;
    }
  }

  return {
    cached(game) {
      if (!game?.name) return null;
      const entry = readCache(deps.storage, hltbCacheKey(game), now());
      return entry ? entry.times ?? null : undefined;
    },
    lookup(game) {
      if (!game || !normalizeGameName(game.name)) return Promise.resolve(null);
      const key = hltbCacheKey(game);
      const entry = readCache(deps.storage, key, now());
      if (entry) return Promise.resolve(entry.times ?? null);
      const running = pending.get(key);
      if (running) return running;
      const next = queue.then(() => run(game, key), () => run(game, key)).catch(() => null)
        .finally(() => { pending.delete(key); });
      queue = next;
      pending.set(key, next);
      return next;
    },
  };
}
