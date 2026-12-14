// Eternal Core 3.5.4 (Mark V, docs/eternal/CORE-UI.md "3.5.4 Achievement sources"): console achievements from the
// emulators on this PC beside Steam's and RetroAchievements'. The backend (quick_settings/core_achievement_sources.py)
// reads RPCS3's PlayStation 3 trophies, shadPS4's PlayStation 4 trophies and Xenia's Xbox 360 achievements, read-only;
// its parsers are ported from Achievement Companion 0.47.0 (BSD-3-Clause, (c) 2026 Achievement Companion contributors).
// RetroAchievements stays The Collector's (coreRaToasts.ts): nothing here reads or duplicates it.
//
// - Toasts: every POLL_MS while a non-Steam shortcut runs (and never otherwise) Core asks core_achsrc_poll; the backend
//   reads only the emulators whose process runs, takes what is there on the first read as seen, and answers the new
//   unlocks. Each one shows once through Core's one sender (coreToastSend.ts via showCoreToast), with Core's chime.
// - The ladder for PlayStation grades (gradeTier), decided for 3.5.4 and written in CORE-UI.md: no share of players is
//   known locally, so a trophy's grade stands in for its rarity, in the ladder's own order: bronze Standard, silver Rare,
//   the third grade Ultra rare, platinum Mastered (a platinum is earned by holding every other trophy: the set's 100 %).
//   A set without a platinum, and an Xbox 360 title, is Mastered by its last unlock; every other Xbox 360 achievement is
//   Standard (gamerscore is points, not rarity). Locked rows are Progress.
// - Home > Achievements and the game page: the summary (core_achsrc_summary) as Core's Unlock / NearlyDone rows, each
//   game matched to its shortcut by name for its cover and its page.
// - Achievement Companion: when it is loaded and Core's sources are on, Core says both draw pop-ups (companionLoaded).
// - Online accounts (PlayStation Network, Xbox network): the read-only shapes below; off, with no sign-in in this build.
// Pure apart from the dependencies it is handed: tests/core3504-achieve.test.mjs loads it alone.

import { rarityTier, type RarityTier } from "./coreRarity";

export const POLL_MS = 5000;
export const SUMMARY_MAX_AGE_MS = 60_000;
export const LOCAL_SOURCES = ["rpcs3", "shadps4", "xenia"] as const;
export type LocalSource = typeof LOCAL_SOURCES[number];
export const isLocalSource = (value: unknown): value is LocalSource => LOCAL_SOURCES.includes(value as LocalSource);
export const SOURCE_CHIPS: Readonly<Record<LocalSource, string>> = Object.freeze({ rpcs3: "PS3", shadps4: "PS4", xenia: "360" });
export const SOURCE_NAMES: Readonly<Record<LocalSource, string>> = Object.freeze({ rpcs3: "PlayStation 3", shadps4: "PlayStation 4", xenia: "Xbox 360" });
// The Collector's platform slugs that each source answers for (the ROM page's platform).
export const SOURCE_PLATFORMS: Readonly<Record<LocalSource, readonly string[]>> = Object.freeze({
  rpcs3: ["ps3", "playstation 3", "playstation-3"], shadps4: ["ps4", "playstation 4", "playstation-4"], xenia: ["xbox360", "xbox 360", "xbox-360", "x360"],
});
// The companion plugin as Decky lists it (plugin.json's name) and its folder.
export const COMPANION_NAME = "Achievement Companion";
export const COMPANION_FOLDER = "achievement-companion";
export const PLUGIN_LIST_PATH = "/decky/settings/plugins";

// 1 bronze, 2 silver, 3 the third grade, 4 platinum; 0 none (Xbox 360).
export type Grade = 0 | 1 | 2 | 3 | 4;
export type LocalItem = { id: number; title: string; description: string; grade: Grade; gamerscore: number; hidden: boolean; unlocked: boolean; at: number };
export type LocalGame = { source: LocalSource; setId: string; title: string; platform: string; unlocked: number; total: number; mastered: boolean; platinum: boolean; lastAt: number; gamerscore: number; items: LocalItem[] };
export type LocalRecent = LocalItem & { source: LocalSource; setId: string; game: string; platform: string };
export type LocalUnlockEvent = LocalRecent & { completes?: boolean; unlockedCount?: number; total?: number };
export type LocalSummary = { enabled: boolean; games: LocalGame[]; recent: LocalRecent[]; counts: { emulators?: number; sets?: number; unlocks?: number } };

const text = (value: unknown, max = 160) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const int = (value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) => { const n = Number(value); return Number.isInteger(n) && n >= min && n <= max ? n : undefined; };
const grade = (value: unknown): Grade => { const n = int(value, 0, 4); return (n ?? 0) as Grade; };

export function cleanItem(raw: any): LocalItem | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const id = int(raw.id, 0, 0xffffffff);
  if (id === undefined) return undefined;
  return { id, title: text(raw.title), description: text(raw.description, 400), grade: grade(raw.grade), gamerscore: int(raw.gamerscore, 0, 1000) ?? 0,
    hidden: raw.hidden === true, unlocked: raw.unlocked === true, at: int(raw.at, 0, 4102444800) ?? 0 };
}

// The backend's summary, re-validated (bounded, known sources only).
export function cleanSummary(raw: any): LocalSummary {
  const out: LocalSummary = { enabled: raw?.enabled === true, games: [], recent: [], counts: {} };
  if (!raw || typeof raw !== "object") return out;
  for (const game of (Array.isArray(raw.games) ? raw.games : []).slice(0, 300)) {
    if (!isLocalSource(game?.source)) continue;
    const title = text(game.title), total = int(game.total, 0, 1000) ?? 0, unlocked = int(game.unlocked, 0, 1000) ?? 0;
    if (!title || unlocked > total) continue;
    const items = (Array.isArray(game.items) ? game.items : []).slice(0, 1000).map(cleanItem).filter((item: LocalItem | undefined): item is LocalItem => !!item);
    out.games.push({ source: game.source, setId: text(game.setId, 32), title, platform: text(game.platform, 16), unlocked, total, mastered: game.mastered === true,
      platinum: game.platinum === true, lastAt: int(game.lastAt, 0, 4102444800) ?? 0, gamerscore: int(game.gamerscore, 0, 1_000_000) ?? 0, items });
  }
  for (const row of (Array.isArray(raw.recent) ? raw.recent : []).slice(0, 50)) {
    const item = cleanItem(row);
    if (!item || !item.unlocked || !item.at || !isLocalSource(row?.source)) continue;
    out.recent.push({ ...item, source: row.source, setId: text(row.setId, 32), game: text(row.game), platform: text(row.platform, 16) });
  }
  const counts = raw.counts && typeof raw.counts === "object" ? raw.counts : {};
  for (const key of ["emulators", "sets", "unlocks"] as const) { const n = int(counts[key], 0, 1_000_000); if (n !== undefined) out.counts[key] = n; }
  return out;
}

// Where an unlocked trophy or achievement sits on Core's ladder (see the header). `completes`: this unlock finished its set.
export function gradeTier(item: { grade?: number; unlocked?: boolean }, completes = false): RarityTier {
  if (item.unlocked === false) return rarityTier({ unlocked: false });
  if (item.grade === 4 || completes) return rarityTier({ mastered: true });
  if (item.grade === 3) return "ultra";
  if (item.grade === 2) return "rare";
  return "standard";
}

export type ToastWords3504 = { trophyUnlocked: string; achievementUnlocked: string; rare: string; ultra: string; mastered: string; gamerscore: string };

// The toast for one unlock: Core's achievement tone (mastery for a Mastered one) with the tier and kicker set here, so the
// sender keeps them (coreToastStyle.ts decorateToast keeps a payload's own tier and kicker).
export function localToastPayload(row: LocalUnlockEvent, words: ToastWords3504): Record<string, any> {
  const tier = gradeTier(row, row.completes === true && row.grade !== 4 ? true : false);
  const xbox = row.source === "xenia";
  const lead = xbox ? words.achievementUnlocked : words.trophyUnlocked;
  const label = tier === "rare" ? words.rare : tier === "ultra" ? `✦ ${words.ultra}` : tier === "mastered" ? words.mastered : "";
  const points = xbox && row.gamerscore > 0 ? words.gamerscore.replace("{n}", String(row.gamerscore)) : "";
  return {
    kind: "achievement", tone: tier === "mastered" ? "mastery" : "achievement", tier,
    kicker: [lead, label, points].filter(Boolean).join(" · "),
    title: text(row.title, 140) || SOURCE_NAMES[row.source], body: text(row.description, 260) || text(row.game, 140), subtitle: text(row.game, 140),
    image: "", appid: 0, source: row.source, ...(tier === "mastered" ? { nova: true } : {}),
  };
}

export type LocalToastDeps = {
  poll: () => Promise<any>;
  shortcutRunning: () => boolean;
  show: (payload: Record<string, any>) => unknown;
  words: () => ToastWords3504;
  every: { start: (callback: () => void, ms: number) => any; stop: (handle: any) => void };
  log?: (line: string) => void;
};
export type LocalToaster = { tick(): Promise<number>; stop(): void; stats(): { polls: number; shown: number; running: string[] } };

export function installLocalToasts(deps: LocalToastDeps): LocalToaster {
  let busy = false, stopped = false, polls = 0, shown = 0, running: string[] = [];
  const shownKeys = new Set<string>();
  const tick = async (): Promise<number> => {
    if (stopped || busy) return 0;
    let game = false;
    try { game = deps.shortcutRunning(); } catch { game = false; }
    if (!game) { running = []; return 0; }
    busy = true;
    try {
      polls++;
      const answer = await deps.poll();
      if (stopped || answer?.ok !== true) return 0;
      running = (Array.isArray(answer.running) ? answer.running : []).filter(isLocalSource);
      let count = 0;
      for (const raw of (Array.isArray(answer.unlocks) ? answer.unlocks : []).slice(0, 20)) {
        const item = cleanItem(raw);
        if (!item || !isLocalSource(raw?.source)) continue;
        const key = `${raw.source}:${text(raw.setId, 32)}:${item.id}`;
        if (shownKeys.has(key)) continue;
        shownKeys.add(key);
        const row: LocalUnlockEvent = { ...item, source: raw.source, setId: text(raw.setId, 32), game: text(raw.game), platform: text(raw.platform, 16), completes: raw.completes === true };
        try { void deps.show(localToastPayload(row, deps.words())); count++; } catch { /* The next one still shows. */ }
      }
      shown += count;
      if (count) { try { deps.log?.(`[Core] console achievements: ${count} unlock toast${count === 1 ? "" : "s"} (${running.join(", ")})`); } catch { /* Quiet. */ } }
      return count;
    } catch { return 0; } finally { busy = false; }
  };
  const handle = deps.every.start(() => { void tick(); }, POLL_MS);
  return { tick, stats: () => ({ polls, shown, running: [...running] }), stop() { stopped = true; try { deps.every.stop(handle); } catch { /* Gone. */ } } };
}

// ---- Matching a game to its Steam shortcut (cover, page) and to a ROM page ----

// "Halo 3 (USA) [BLUS-30443]" and "halo 3" are one name.
export function normalTitle(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/[™®©]/g, "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
}
export function shortcutFor(title: string, shortcuts: Array<{ appid: number; name: string }>): number | undefined {
  const wanted = normalTitle(title);
  if (!wanted) return undefined;
  const hits = shortcuts.filter(app => normalTitle(app.name) === wanted);
  return hits.length === 1 ? hits[0].appid : undefined;
}
export function gameForPage(summary: LocalSummary, page: { name?: string; platform?: string }): LocalGame | undefined {
  const wanted = normalTitle(page.name);
  if (!wanted) return undefined;
  const platform = String(page.platform ?? "").toLowerCase();
  const fits = (game: LocalGame) => !platform || SOURCE_PLATFORMS[game.source].includes(platform);
  const hits = summary.games.filter(game => fits(game) && normalTitle(game.title) === wanted);
  return hits.length === 1 ? hits[0] : undefined;
}

// ---- Home > Achievements rows (coreAchievements.ts Unlock / NearlyDone shapes) ----

export type HomeUnlock = { source: LocalSource; name: string; game: string; appId?: number; at: number; tier: RarityTier };
export type HomeProgress = { source: LocalSource; game: string; appId?: number; unlocked: number; total: number };
export function homeUnlocks(summary: LocalSummary, appIdOf: (title: string) => number | undefined = () => undefined): HomeUnlock[] {
  const complete = new Map(summary.games.map(game => [`${game.source}:${game.setId}`, game]));
  return summary.recent.map(row => {
    const game = complete.get(`${row.source}:${row.setId}`);
    // The unlock that finished a set without a platinum is its Mastery: the newest unlock of a complete set.
    const last = !!game && game.mastered && !game.platinum && game.lastAt === row.at;
    const appId = appIdOf(row.game);
    return { source: row.source, name: row.title, game: row.game, at: row.at, tier: gradeTier(row, last), ...(appId ? { appId } : {}) };
  });
}
export function homeProgress(summary: LocalSummary, appIdOf: (title: string) => number | undefined = () => undefined): HomeProgress[] {
  return summary.games.filter(game => game.total > 0 && game.unlocked > 0 && game.unlocked < game.total).map(game => {
    const appId = appIdOf(game.title);
    return { source: game.source, game: game.title, unlocked: game.unlocked, total: game.total, ...(appId ? { appId } : {}) };
  });
}

// ---- The summary, read at most every SUMMARY_MAX_AGE_MS and shared (Home, the game page, the tour) ----

let cached: { at: number; summary: LocalSummary } | undefined;
let inflight: Promise<LocalSummary> | undefined;
export const lastLocalSummary = () => cached?.summary;
export function resetLocalSummary() { cached = undefined; inflight = undefined; }
export async function readLocalSummary(call: (method: string) => Promise<any>, now = Date.now(), force = false): Promise<LocalSummary> {
  if (!force && cached && now - cached.at < SUMMARY_MAX_AGE_MS) return cached.summary;
  if (inflight) return inflight;
  inflight = (async () => {
    try { const summary = cleanSummary(await call("core_achsrc_summary")); cached = { at: now, summary }; return summary; }
    catch { return cached?.summary ?? cleanSummary(undefined); }
    finally { inflight = undefined; }
  })();
  return inflight;
}

// ---- Achievement Companion ----

// Whether Decky has the companion plugin loaded now (and not disabled).
export function companionLoaded(state: any): boolean {
  try {
    const disabled = new Set<string>([...(Array.isArray(state?.disabledPlugins) ? state.disabledPlugins : [])].map(String));
    const plugins: any[] = Array.isArray(state?.plugins) ? state.plugins : [];
    return plugins.some(plugin => String(plugin?.name ?? "") === COMPANION_NAME) && !disabled.has(COMPANION_NAME) && !disabled.has(COMPANION_FOLDER);
  } catch { return false; }
}
// The note shows when Core's sources are on and the companion is loaded (or its folder is installed but Decky's state
// is not readable yet).
export const companionNoteWanted = (localOn: boolean, loaded: boolean) => localOn && loaded;

// ---- Online accounts: the read-only data model (off; no sign-in and no token in this build) ----

export type OnlineService = "psn" | "xbox";
export type OnlineTitle = { service: OnlineService; titleId: string; title: string; platform: string; earned: number; total: number; progress: number; lastAt: number };
export type OnlineAccountState = { service: OnlineService; linked: boolean; signIn: "later" };
export const ONLINE_ENABLED_IN_THIS_BUILD = false;
// A future bridge's title list, re-validated; a field that looks like a credential is never kept.
export function cleanOnlineTitles(service: OnlineService, raw: unknown): OnlineTitle[] {
  const list = Array.isArray(raw) ? raw : [];
  return list.slice(0, 500).map((item: any): OnlineTitle | undefined => {
    const title = text(item?.title ?? item?.name), total = int(item?.total ?? item?.definedTrophies ?? item?.totalAchievements, 0, 5000) ?? 0;
    const earned = int(item?.earned ?? item?.earnedTrophies ?? item?.currentAchievements, 0, 5000) ?? 0;
    if (!title || earned > total) return undefined;
    return { service, titleId: text(item?.titleId ?? item?.npCommunicationId ?? item?.titleid, 40), title, platform: text(item?.platform, 16),
      earned, total, progress: total ? Math.floor(earned / total * 100) : 0, lastAt: int(item?.lastAt, 0, 4102444800) ?? 0 };
  }).filter((item): item is OnlineTitle => !!item);
}

// ---- The tour (achievementSources3504) ----

export type Check3504 = { id: string; ok: boolean; where?: string; why?: string };
// What the runtime last learnt (Core3504AchieveUi.tsx notes it), for the tour's synchronous pass.
let tourEmulators: Array<{ id: string; found: boolean; running?: boolean }> | undefined;
let tourToasts: (() => { polls: number; shown: number }) | undefined;
export function noteState3504(state: any) { tourEmulators = Array.isArray(state?.emulators) ? state.emulators.slice(0, 8) : tourEmulators; }
export function noteToasts3504(stats: (() => { polls: number; shown: number }) | undefined) { tourToasts = stats; }
export function checks3504Achieve(): Check3504[] {
  try {
    if (!lastLocalSummary() && !tourEmulators) return [];
    return [check3504Achieve({ summary: lastLocalSummary(), emulators: tourEmulators ?? [], toasts: tourToasts?.() })];
  } catch { return []; }
}
export function check3504Achieve(state: { summary?: LocalSummary; emulators?: Array<{ id: string; found: boolean; running?: boolean }>; toasts?: { polls: number; shown: number } }): Check3504 {
  const summary = state.summary;
  const found = (state.emulators ?? []).filter(row => row.found).map(row => row.id);
  const bySource = LOCAL_SOURCES.map(source => {
    const games = summary?.games.filter(game => game.source === source) ?? [];
    return `${source} ${games.length} set(s) ${games.reduce((n, game) => n + game.unlocked, 0)} unlock(s)`;
  }).join(", ");
  const where = summary
    ? `${summary.enabled ? "on" : "off"}; emulators detected: ${found.length ? found.join(", ") : "none"}; ${bySource}; recent ${summary.recent.length}; toasts ${state.toasts?.shown ?? 0} in ${state.toasts?.polls ?? 0} poll(s)`
    : `not read yet; emulators detected: ${found.length ? found.join(", ") : "unknown"}`;
  return { id: "achievementSources3504", ok: true, where: where.slice(0, 300) };
}
