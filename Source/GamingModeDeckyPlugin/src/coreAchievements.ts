// Eternal Core 3.3.10: the Achievements tab on Home (docs/eternal/CORE-UI.md, "Home in 3.3.10"). Recent unlocks and
// the games closest to 100%, Steam's and RetroAchievements' together. Pure: tests hand it fake answers.
//
// Steam: the client's own answers. Recent unlocks from SteamClient.Apps.GetMyAchievementsForApp for the most recently
// played Steam games (`{ result, data: { achieved, unachieved, hidden } }`, also as a JSON string; each achievement
// `{ strName, strImage, rtUnlocked, flAchieved }`), closest to 100% from Steam's achievement progress cache
// (`{ appid, unlocked, total, percentage }` per game).
// RetroAchievements: only through The Collector's read-only bridge (Collector win.36), window.__eternalCollectorAchievements
// { version: 1, getRecentUnlocks(limit), getClosestToComplete(limit) }, each a promise of { ok: true, items } or
// { ok: false, reason } (not_configured, auth_failed, rate_limited, server_unreachable, backend_error, bridge_error...).
// Unlocks: { romId, appId | null, game, platform, title, description, badgeUrl | null, unlockedAt (ISO UTC), hardcore };
// progress: { romId, appId | null, game, platform, earned, total, percent }. Limits 1 to 50. It may register after Core
// (ready event COLLECTOR_ACHIEVEMENTS_READY). Every failure, an absent bridge or an unknown shape means Steam's alone,
// quietly. Nothing here sees a key or a credential.

// 3.5.4: the console sources on this PC (core3504Achieve.ts: RPCS3, shadPS4, Xenia) sit beside Steam and RetroAchievements.
export type AchievementSource = "steam" | "ra" | "rpcs3" | "shadps4" | "xenia";
export const CONSOLE_SOURCES: readonly AchievementSource[] = ["rpcs3", "shadps4", "xenia"];
const sourceOf = (value: unknown): AchievementSource => value === "ra" || CONSOLE_SOURCES.includes(value as AchievementSource) ? value as AchievementSource : "steam";
const TIERS = ["progress", "standard", "rare", "ultra", "mastered"];
// 3.5.1 (Mark V): `mastered` for a RetroAchievements unlock that mastered its game (The Collector's bridge, version 3).
// 3.5.4: `tier` for a console trophy placed on the ladder by its grade (core3504Achieve.ts gradeTier).
export type Unlock = { source: AchievementSource; name: string; game: string; appId?: number; icon?: string; at: number; rarity?: number; hardcore?: boolean; mastered?: boolean;
  tier?: "progress" | "standard" | "rare" | "ultra" | "mastered" };
export type NearlyDone = { source: AchievementSource; game: string; appId?: number; unlocked: number; total: number };
// 3.4.20 (X14): an achievement still to earn in one of the games closest to 100% (Steam's: its icon and how many players
// hold it).
export type NextUp = { source: AchievementSource; name: string; game: string; appId?: number; icon?: string; rarity?: number };

// 3.3.15 (board HomeAchievementsV2): five games closest to 100% (the hero row), a strip of six recent unlocks.
export const RECENT_LIMIT = 6;
export const CLOSEST_LIMIT = 5;
// RetroAchievements unlocks asked for: enough to count this month's (the strip shows RECENT_LIMIT of them).
export const RA_RECENT_ASK = 50;
// A Steam achievement fewer than this share of players hold shows its rarity ("6.1% of players").
export const RARE_PERCENT = 10;

const text = (value: unknown, max = 120) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const number = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : undefined; };
// Seconds or milliseconds since the epoch, or an ISO date: seconds out.
export function epochSeconds(value: unknown): number {
  if (typeof value === "string" && value && !/^\d+(\.\d+)?$/.test(value)) { const ms = Date.parse(value); return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0; }
  const n = number(value);
  if (!n || n <= 0) return 0;
  return Math.floor(n > 1e12 ? n / 1000 : n);
}
// Only https or Steam's own loopback images (never a data: or javascript: URL from a bridge).
export function safeImage(value: unknown): string | undefined {
  const url = text(value, 2048);
  return /^https:\/\/[^\s"'()<>]+$/i.test(url) ? url : undefined;
}

function parse(answer: unknown): any {
  if (typeof answer !== "string") return answer;
  try { return JSON.parse(answer); } catch { return undefined; }
}

// ---- 3.4.22 (Z3, Home > Achievements still empty after 3.4.21's bridge fix): the real cause ----
// Steam's GetMyAchievementsForApp answers `{ result, data: { rgAchievements: AppAchievement[] } }` (@decky/ui
// steam-client App.d.ts AppAchievementResponse): ONE flat list, each achievement carrying bAchieved / bHidden. Core read
// only `data.achieved` / `data.unachieved` (a shape no current Steam client sends) and a bare array, so every Steam game
// answered with no unlock, no progress, no next achievement and no rarity, and with RetroAchievements not configured
// the tab drew its empty line. The lists are now read from every shape Steam uses: rgAchievements (the answer),
// achieved / unachieved / hidden (arrays or maps, older clients and the tests), vecHighlight / vecUnachieved /
// vecAchievedHidden (appDetailsStore's AppAchievements) and a bare array. A failed answer (result other than 1) with no
// list is no list.
export type AchievementLists = { achieved: any[]; locked: any[] };
const listOf = (value: unknown): any[] => Array.isArray(value) ? value : value && typeof value === "object" ? Object.values(value as object) : [];
export function achievementLists(answer: unknown): AchievementLists | undefined {
  const whole = parse(answer);
  const data = whole && typeof whole === "object" && !Array.isArray(whole) && whole.data !== undefined ? parse(whole.data) : whole;
  if (!data || typeof data !== "object") return undefined;
  const split = (items: any[]): AchievementLists => {
    const achieved: any[] = [], locked: any[] = [];
    for (const item of items.slice(0, 1000)) { if (!item || typeof item !== "object") continue; (item.bAchieved === true || item.achieved === true || item.achieved === 1 ? achieved : locked).push(item); }
    return { achieved, locked };
  };
  if (Array.isArray(data)) return split(data);
  if (Array.isArray(data.rgAchievements)) return split(data.rgAchievements);
  if (data.achieved !== undefined || data.unachieved !== undefined) {
    const achieved = listOf(data.achieved).slice(0, 1000).filter(item => item && typeof item === "object");
    const locked = [...listOf(data.unachieved), ...listOf(data.hidden).filter(item => item?.bAchieved !== true)].slice(0, 1000).filter(item => item && typeof item === "object");
    return { achieved, locked };
  }
  if (Array.isArray(data.vecHighlight) || Array.isArray(data.vecUnachieved) || Array.isArray(data.vecAchievedHidden))
    return split([...listOf(data.vecHighlight), ...listOf(data.vecAchievedHidden), ...listOf(data.vecUnachieved)]);
  return undefined;
}

// Steam's unlocked achievements of one game, from GetMyAchievementsForApp's answer.
export function steamUnlocks(answer: unknown, game: { appid: number; name: string }): Unlock[] {
  // 3.4.22 (Z3): every answer shape (achievementLists).
  const achieved = achievementLists(answer)?.achieved ?? [];
  const out: Unlock[] = [];
  for (const item of achieved.slice(0, 500)) {
    const at = epochSeconds(item?.rtUnlocked ?? item?.unlock_time);
    const name = text(item?.strName ?? item?.name);
    if (!at || !name) continue;
    const rarity = number(item?.flAchieved);
    out.push({ source: "steam", name, game: game.name, appId: game.appid, icon: safeImage(item?.strImage), at,
      ...(rarity !== undefined && rarity >= 0 && rarity <= 100 ? { rarity } : {}) });
  }
  return out;
}

// 3.4.20 (X14, Vonn: the tab showed nothing): the next achievement to earn in a Steam game: the locked, visible one the
// most players hold (the likeliest next unlock), from the same GetMyAchievementsForApp answer.
export function steamNextUp(answer: unknown, game: { appid: number; name: string }): NextUp | undefined {
  const locked = achievementLists(answer)?.locked ?? [];
  let best: NextUp | undefined, bestRate = -1;
  for (const item of locked.slice(0, 500)) {
    const name = text(item?.strName ?? item?.name);
    if (!name || item?.bHidden === true) continue;
    const rate = number(item?.flAchieved) ?? 0;
    if (rate > bestRate) { bestRate = rate; best = { source: "steam", name, game: game.name, appId: game.appid, icon: safeImage(item?.strImage), ...(rate >= 0 && rate <= 100 ? { rarity: rate } : {}) }; }
  }
  return best;
}

// 3.4.20 (X14): more Steam games to ask for unlocks when the most recently played ones have none: every game Steam's
// progress cache shows with at least one unlock (finished ones too), most recently played first, without `asked`.
export function gamesWithUnlocks(cache: unknown, lastPlayed: (appid: number) => number, asked: number[], limit = 24): number[] {
  let values: any[] = [];
  try { values = cache && typeof (cache as any).values === "function" ? Array.from((cache as any).values()) : cache && typeof cache === "object" ? Object.values(cache as object) : []; }
  catch { values = []; }
  const skip = new Set(asked);
  const ids = values.slice(0, 5000).map(entry => ({ appid: number(entry?.appid) ?? 0, unlocked: number(entry?.unlocked) ?? 0 }))
    .filter(entry => entry.appid > 0 && entry.appid < 0x80000000 && entry.unlocked > 0 && !skip.has(entry.appid)).map(entry => entry.appid);
  return [...new Set(ids)].sort((a, b) => (lastPlayed(b) || 0) - (lastPlayed(a) || 0)).slice(0, limit);
}

// 3.4.21 (Y3): a Steam game's progress from its own GetMyAchievementsForApp answer (achieved and unachieved lists),
// when Steam's progress cache holds nothing for it: started and not finished, else undefined.
export function steamProgress(answer: unknown, game: { appid: number; name: string }): NearlyDone | undefined {
  const lists = achievementLists(answer);
  if (!lists) return undefined;
  const achieved = lists.achieved.length, unachieved = lists.locked.length;
  const total = achieved + unachieved;
  if (!game.name || achieved <= 0 || unachieved <= 0) return undefined;
  return { source: "steam", game: game.name, appId: game.appid, unlocked: achieved, total };
}
// 3.4.21 (Y3): the same game listed twice (Steam's cache and its own answer) counts once: the first one kept.
export function uniqueClosest(lists: NearlyDone[][]): NearlyDone[] {
  const seen = new Set<string>();
  return lists.flat().filter(entry => { const key = `${entry.source}|${entry.appId ?? entry.game}`; if (seen.has(key)) return false; seen.add(key); return true; });
}

// Steam's progress cache (a Map or a plain object of { appid, unlocked, total }): games started and not finished.
export function steamClosest(cache: unknown, name: (appid: number) => string): NearlyDone[] {
  let values: any[] = [];
  try { values = cache && typeof (cache as any).values === "function" ? Array.from((cache as any).values()) : cache && typeof cache === "object" ? Object.values(cache as object) : []; }
  catch { values = []; }
  const out: NearlyDone[] = [];
  for (const entry of values.slice(0, 5000)) {
    const appId = number(entry?.appid), unlocked = number(entry?.unlocked), total = number(entry?.total);
    if (!appId || appId <= 0 || !total || total <= 0 || unlocked === undefined || unlocked <= 0 || unlocked >= total) continue;
    const game = text(name(appId));
    if (game) out.push({ source: "steam", game, appId, unlocked, total });
  }
  return out;
}

// The Collector's bridge, if loaded.
export const COLLECTOR_ACHIEVEMENTS_READY = "eternal_collector_achievements_ready";
// 3.4.21 (Y3, Home > Achievements empty since 3.4.20): The Collector 0.34.6 published the bridge as version 2 (it added
// openRomAchievements; the two reads are unchanged), and this check took only version 1, so RetroAchievements' "Closest to
// 100%" vanished. The bridge's versions only add methods: any version from 1 up is read, through the methods it has.
export const COLLECTOR_BRIDGE_VERSIONS = [1, 2] as const;
export function collectorBridge(host: any): any {
  try {
    const bridge = host?.__eternalCollectorAchievements;
    if (!bridge || typeof bridge !== "object") return undefined;
    const version = bridge.version;
    if (version !== undefined && !(Number.isInteger(version) && version >= 1)) return undefined;
    return typeof bridge.getRecentUnlocks === "function" || typeof bridge.getClosestToComplete === "function" ? bridge : undefined;
  } catch { return undefined; }
}

// One RA unlock from the bridge, whatever spelling it uses for its fields; undefined when it lacks a name or a date.
export function raUnlock(item: any): Unlock | undefined {
  if (!item || typeof item !== "object") return undefined;
  const name = text(item.name ?? item.title ?? item.achievement);
  const game = text(item.game ?? item.gameTitle ?? item.game_title ?? item.gameName ?? item.game_name);
  const at = epochSeconds(item.unlockedAt ?? item.unlocked_at ?? item.date ?? item.at ?? item.when);
  if (!name || !at) return undefined;
  const appId = number(item.appId ?? item.app_id ?? item.steamAppId);
  // 3.5.1: RetroAchievements' own unlock percentage and the Mastery flag, when The Collector's bridge sends them (v3).
  const rarity = typeof item.rarity === "number" ? number(item.rarity) : undefined;
  return { source: "ra", name, game, at, hardcore: item.hardcore === true || item.mode === "hardcore",
    icon: safeImage(item.icon ?? item.badge ?? item.badgeUrl ?? item.image), ...(appId && appId > 0 ? { appId } : {}),
    ...(rarity !== undefined && rarity >= 0 && rarity <= 100 ? { rarity } : {}), ...(item.mastered === true ? { mastered: true } : {}) };
}

export function raNearlyDone(item: any): NearlyDone | undefined {
  if (!item || typeof item !== "object") return undefined;
  const game = text(item.game ?? item.title ?? item.gameTitle ?? item.game_title ?? item.name);
  const total = number(item.total ?? item.max ?? item.max_possible ?? item.numAchievements);
  const unlocked = number(item.unlocked ?? item.earned ?? item.awarded ?? item.num_awarded);
  if (!game || !total || total <= 0 || unlocked === undefined || unlocked < 0 || unlocked >= total) return undefined;
  const appId = number(item.appId ?? item.app_id ?? item.steamAppId);
  return { source: "ra", game, unlocked, total, ...(appId && appId > 0 ? { appId } : {}) };
}

// Calls one bridge method; a throw, a rejection or a non-list answer is an empty list.
export async function fromBridge<T>(bridge: any, method: string, limit: number, map: (item: any) => T | undefined): Promise<T[]> {
  return (await bridgeRead(bridge, method, limit, map)).items;
}
// 3.4.22 (Z3): the same read with what happened, for the tour's log line: "ok", "absent" (no bridge or no such method),
// the bridge's own reason code (not_configured, auth_failed, ...; only a plain lower-case code, never a message) or
// "error". `raw` is how many items the bridge answered before mapping, `items` the ones Core could read.
export type BridgeStatus = { status: string; raw: number };
export async function bridgeRead<T>(bridge: any, method: string, limit: number, map: (item: any) => T | undefined): Promise<BridgeStatus & { items: T[] }> {
  try {
    if (typeof bridge?.[method] !== "function") return { status: "absent", raw: 0, items: [] };
    const answer = parse(await Promise.resolve(bridge[method](Math.max(1, Math.min(50, Math.floor(limit) || 1)))));
    if (answer && typeof answer === "object" && !Array.isArray(answer) && answer.ok === false)
      return { status: typeof answer.reason === "string" && /^[a-z_]{1,40}$/.test(answer.reason) ? answer.reason : "failed", raw: 0, items: [] };
    const list = Array.isArray(answer) ? answer : Array.isArray(answer?.items) ? answer.items : [];
    const items = list.slice(0, 50).map(map).filter((item: T | undefined): item is T => item !== undefined);
    return { status: "ok", raw: list.length, items };
  } catch { return { status: "error", raw: 0, items: [] }; }
}

// 3.4.22 (Z3): one log line per source with counts (numbers and fixed codes only: no name, key, token or URL), noted for
// the tour's snapshot (coreNotes.ts) whenever it changes.
export type SourceCounts = { steam: { games: number; answered: number; unlocks: number; progress: number; cache: number }; ra: { bridge: string; recent: BridgeStatus & { read: number }; closest: BridgeStatus & { read: number } } };
export function sourceLines(counts: SourceCounts): { steam: string; ra: string } {
  const s = counts.steam, r = counts.ra;
  return {
    steam: `[Core] Home achievements, Steam: ${s.games} game(s) asked, ${s.answered} answered, ${s.unlocks} unlock(s), ${s.progress} game(s) in progress, progress cache ${s.cache} game(s)`,
    ra: `[Core] Home achievements, RetroAchievements: bridge ${r.bridge}; recent ${r.recent.status} ${r.recent.read}/${r.recent.raw}; closest ${r.closest.status} ${r.closest.read}/${r.closest.raw}`,
  };
}
// Whether any source had something to show (the tour's achievementsData check fails an empty tab when this is true).
// 3.4.22 (Z3): a stored model with nothing in it is not drawn first: the tab shows its loading marks until the read
// answers, never the empty line left over from an earlier read that found nothing (the tour captured exactly that).
export const modelHasData = (model: { recent?: unknown[]; closest?: unknown[]; next?: unknown[] } | undefined | null) =>
  !!model && !!((model.recent?.length ?? 0) + (model.closest?.length ?? 0) + (model.next?.length ?? 0));
export const sourcesHaveData = (counts: SourceCounts) => counts.steam.unlocks + counts.steam.progress + counts.ra.recent.read + counts.ra.closest.read > 0;

// Both sources together: the newest unlocks first; the games nearest to 100% first (by share, then fewest left).
export function mergeUnlocks(lists: Unlock[][], limit = RECENT_LIMIT): Unlock[] {
  return lists.flat().sort((a, b) => b.at - a.at).slice(0, limit);
}
export function mergeClosest(lists: NearlyDone[][], limit = CLOSEST_LIMIT): NearlyDone[] {
  return lists.flat().sort((a, b) => b.unlocked / b.total - a.unlocked / a.total || (a.total - a.unlocked) - (b.total - b.unlocked)).slice(0, limit);
}

export const percentOf = (entry: NearlyDone) => Math.floor(entry.unlocked / entry.total * 100);

// 3.3.15: "This month: N unlocked": unlocks dated in the current calendar month (local time), from everything read
// (Steam's recently played games and RetroAchievements' last RA_RECENT_ASK unlocks), each counted once.
export function monthUnlocks(unlocks: Unlock[], nowMs: number): number {
  const now = new Date(nowMs);
  const start = Math.floor(new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000);
  const seen = new Set<string>();
  for (const unlock of unlocks) {
    if (!(unlock.at >= start) || unlock.at > nowMs / 1000 + 60) continue;
    seen.add(`${unlock.source}|${unlock.appId ?? unlock.game}|${unlock.name}`);
  }
  return seen.size;
}

// The crimson note beside an unlock: Hardcore for an RA unlock earned in hardcore, "6.1% of players" for a rare Steam one.
export function unlockNote(unlock: Unlock, words: { hardcore: string; players: string }): string {
  if (unlock.source === "ra") return unlock.hardcore ? words.hardcore : "";
  if (unlock.rarity !== undefined && unlock.rarity < RARE_PERCENT) return words.players.replace("{n}", (Math.round(unlock.rarity * 10) / 10).toLocaleString("en", { maximumFractionDigits: 1 }));
  return "";
}

// "2 hours ago", "yesterday", "3 days ago", "last week", or the date, in the user's language (Intl).
export function whenText(at: number, now: number, locale: string): string {
  const seconds = Math.max(0, Math.floor(now / 1000) - at);
  try {
    const rtf = new Intl.RelativeTimeFormat(locale || "en", { numeric: "auto" });
    if (seconds < 3600) return rtf.format(-Math.max(1, Math.round(seconds / 60)), "minute");
    if (seconds < 86400) return rtf.format(-Math.round(seconds / 3600), "hour");
    if (seconds < 7 * 86400) return rtf.format(-Math.round(seconds / 86400), "day");
    if (seconds < 30 * 86400) return rtf.format(-Math.round(seconds / (7 * 86400)), "week");
    return new Intl.DateTimeFormat(locale || "en", { day: "numeric", month: "short", year: "numeric" }).format(new Date(at * 1000));
  } catch { return new Date(at * 1000).toISOString().slice(0, 10); }
}

// ---- 3.3.10 (approved addition): rarity cached, the tab drawn from cache ----
//
// Steam's global unlock percentages per game are kept with the time they were read and read again at most every
// RARITY_MAX_AGE_S per game, in the background. The tab draws at once from the last model it showed (MODEL_KEY) with the
// cached rarity, and fills in as answers arrive: it never waits on the network to draw. Bounded; names and numbers
// only (no keys, no credentials).
export const RARITY_KEY = "core.home.achievementRarity.v1";
export const MODEL_KEY = "core.home.achievements.v1";
export const RARITY_MAX_AGE_S = 24 * 3600;
export const RARITY_GAMES = 120;
export type RarityCache = { v: 1; games: Record<string, { at: number; rates: Record<string, number> }> };

export function readJson<T>(storage: { getItem(key: string): string | null } | undefined, key: string): T | undefined {
  try { const text = storage?.getItem(key); return text ? JSON.parse(text) as T : undefined; } catch { return undefined; }
}
export function writeJson(storage: { setItem(key: string, value: string): void } | undefined, key: string, value: unknown) {
  try { storage?.setItem(key, JSON.stringify(value)); } catch { /* Kept in memory only. */ }
}

export function rarityCache(raw: unknown): RarityCache {
  const games: RarityCache["games"] = {};
  const source = (raw as any)?.v === 1 && (raw as any).games && typeof (raw as any).games === "object" ? (raw as any).games : {};
  for (const [id, entry] of Object.entries(source).slice(0, RARITY_GAMES * 2)) {
    const at = number((entry as any)?.at), rates = (entry as any)?.rates;
    if (!/^\d{1,10}$/.test(id) || !at || !rates || typeof rates !== "object") continue;
    const clean: Record<string, number> = {};
    for (const [name, pct] of Object.entries(rates).slice(0, 500)) { const n = number(pct); if (n !== undefined && n >= 0 && n <= 100) clean[text(name)] = n; }
    games[id] = { at, rates: clean };
  }
  return { v: 1, games };
}

export const rarityStale = (cache: RarityCache, appId: number, nowSeconds: number) => {
  const entry = cache.games[String(appId)];
  return !entry || nowSeconds - entry.at >= RARITY_MAX_AGE_S;
};

// Every achievement's global percentage in one GetMyAchievementsForApp answer (achieved, unachieved and hidden alike).
export function ratesFrom(answer: unknown): Record<string, number> {
  const lists = achievementLists(answer);
  const out: Record<string, number> = {};
  for (const list of [lists?.achieved, lists?.locked]) {
    if (!Array.isArray(list)) continue;
    for (const item of list.slice(0, 500)) {
      const name = text(item?.strName ?? item?.name), pct = number(item?.flAchieved);
      if (name && pct !== undefined && pct >= 0 && pct <= 100) out[name] = pct;
    }
  }
  return out;
}

// Stores a game's rates; the oldest games go past RARITY_GAMES.
export function storeRates(cache: RarityCache, appId: number, rates: Record<string, number>, nowSeconds: number): RarityCache {
  const games = { ...cache.games, [String(appId)]: { at: nowSeconds, rates } };
  const kept = Object.entries(games).sort((a, b) => b[1].at - a[1].at).slice(0, RARITY_GAMES);
  return { v: 1, games: Object.fromEntries(kept) };
}

// A Steam unlock's rarity from the cache (none while its game's rates have not arrived yet).
export function withRarity(unlock: Unlock, cache: RarityCache): Unlock {
  if (unlock.source !== "steam" || !unlock.appId) return unlock;
  const pct = cache.games[String(unlock.appId)]?.rates?.[unlock.name];
  const { rarity: _drop, ...rest } = unlock;
  void _drop;
  return pct === undefined ? rest : { ...rest, rarity: pct };
}

// The last model shown, as stored: bounded and re-validated on read.
export function storedModel(raw: unknown): { recent: Unlock[]; closest: NearlyDone[]; month?: number; next?: NextUp[] } | undefined {
  const value = raw as any;
  if (!value || !Array.isArray(value.recent) || !Array.isArray(value.closest)) return undefined;
  const recent = value.recent.slice(0, RECENT_LIMIT).map((item: any) => {
    const name = text(item?.name), at = epochSeconds(item?.at), source = sourceOf(item?.source);
    if (!name || !at) return undefined;
    const appId = number(item?.appId);
    const rarity = typeof item?.rarity === "number" ? number(item.rarity) : undefined;
    return { source, name, game: text(item?.game), at, hardcore: item?.hardcore === true, icon: safeImage(item?.icon), ...(appId && appId > 0 ? { appId } : {}),
      ...(source === "ra" && rarity !== undefined && rarity >= 0 && rarity <= 100 ? { rarity } : {}), ...(source === "ra" && item?.mastered === true ? { mastered: true } : {}),
      ...(CONSOLE_SOURCES.includes(source) && TIERS.includes(item?.tier) ? { tier: item.tier } : {}) } as Unlock;
  }).filter(Boolean) as Unlock[];
  const closest = value.closest.slice(0, CLOSEST_LIMIT).map((item: any) => {
    const entry = raNearlyDone(item);
    return entry ? { ...entry, source: sourceOf(item?.source) } as NearlyDone : undefined;
  }).filter(Boolean) as NearlyDone[];
  const month = number(value.month);
  // 3.4.20 (X14): the next achievements to earn (shown only when there is no unlock at all).
  const next = (Array.isArray(value.next) ? value.next : []).slice(0, RECENT_LIMIT).map((item: any) => {
    const name = text(item?.name), game = text(item?.game), appId = number(item?.appId), rarity = number(item?.rarity);
    if (!name) return undefined;
    return { source: "steam", name, game, icon: safeImage(item?.icon), ...(appId && appId > 0 ? { appId } : {}), ...(rarity !== undefined && rarity >= 0 && rarity <= 100 ? { rarity } : {}) } as NextUp;
  }).filter(Boolean) as NextUp[];
  return { recent, closest, ...(month !== undefined && month >= 0 && month <= 100000 ? { month: Math.floor(month) } : {}), ...(next.length ? { next } : {}) };
}
