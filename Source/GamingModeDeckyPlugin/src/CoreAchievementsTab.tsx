// Eternal Core 3.3.10: Home's Achievements tab (docs/eternal/CORE-UI.md, "Home in 3.3.10"). 3.3.15: redrawn as the board
// HomeAchievementsV2 (CORE-UI.md, "Next build: Home review"): "Closest to 100%" is the hero, five square gunmetal cards
// (Steam's games and RetroAchievements' together, ordered by share complete; the cover (nothing laid over it), the name, a gunmetal track with a crimson fill, "68 left · 10%"), "This month: N unlocked" beside its heading, and
// "Recent unlocks" a strip of six (icon, name, game · when), one quiet line when there are none. Focus lifts a card and
// draws the 4 px crimson bar along its bottom edge. Data rules are in coreAchievements.ts. Read when the tab opens and
// every ten minutes while it is open; nothing is ever written.

import { SP_REACT as React, DFL } from "./decky";
import { coreFocus } from "./corePalette";
import { coreHomeCopy } from "./coreHomeLocale";
import { gameMenuProps } from "./coreGameMenu";
import { SiSteam } from "react-icons/si";
import {
  CLOSEST_LIMIT, COLLECTOR_ACHIEVEMENTS_READY, MODEL_KEY, RARITY_KEY, RA_RECENT_ASK, RECENT_LIMIT, collectorBridge, gamesWithUnlocks, mergeClosest, mergeUnlocks, monthUnlocks, percentOf,
  raNearlyDone, raUnlock, rarityCache, bridgeRead, modelHasData, sourceLines, sourcesHaveData, rarityStale, ratesFrom, readJson, steamClosest, steamNextUp, steamProgress, steamUnlocks, storeRates, storedModel, uniqueClosest, whenText, withRarity, writeJson,
  type NearlyDone, type NextUp, type RarityCache, type SourceCounts, type Unlock,
} from "./coreAchievements";
import { coreNote } from "./coreNotes";
import { favoriteArt } from "./coreFavoriteArt";
import { RARITY_ATTRIBUTE, rarityCss, rarityStyle, rarityTier, type RarityTier } from "./coreRarity"; // 3.5.1 (Mark V)
import { toastWords } from "./core3501Locale";
import { localHomeRows } from "./Core3504AchieveUi"; // 3.5.4 (console achievements)
import { SOURCE_CHIPS, SOURCE_NAMES, isLocalSource } from "./core3504Achieve";

const { Focusable, Navigation } = DFL as any;

// Steam's achievement progress cache (index.tsx hands in its finder: it is a Steam store found by module search).
let progressSource: () => any = () => undefined;
export function setAchievementProgressSource(source: () => any) { progressSource = source; }

const STEAM_GAMES = 8;       // most recently played Steam games asked for their unlocks
const TIMEOUT_MS = 5000;
const REFRESH_MS = 10 * 60_000;
const SHORTCUT_BASE = 0x80000000; // non-Steam shortcuts have no Steam achievements

// 3.3.15: the board's 1920 x 1080 measures in viewport units (CORE_ACH_LAYOUT), its 26 / 18 / 14 px text on Core's
// three sizes (16 / 13.6 / 12 px).
// 3.4.19 (W20, Gemini's Home polish, locked by the owner): "Closest to 100%" loses its grey card slabs: a square cover with
// 6 px corners, the title, a 3 px crimson progress hairline over a faint track, and "X left · Y%", on the Starfield. The
// focused card shows Core's short crimson line inside the cover (no plate: a plate would be the slab again).
export const CORE_ACH_LAYOUT = { cardVh: 46.3, artShare: 68, gapVw: 1.04, stripVh: 10.4, iconVh: 6.67, stripGapVw: 0.94, liftPx: 7, barPx: 4, trackPx: 8 } as const;
export const CORE_ACH_CLOSEST = { coverRadiusPx: 6, hairlinePx: 3, hairline: "#E0314A", track: "rgba(255,255,255,.14)", gapPx: 10 } as const;
// 3.4.23 (AC1): each Closest to 100% card's width (its 2:3 cover is 1.5 times as tall).
export const CORE_ACH_PORTRAIT = { cardVw: 13.5, aspect: "2/3" } as const;
const K = CORE_ACH_CLOSEST;
const L = CORE_ACH_LAYOUT;
const css = `
.core-ach{display:flex;flex-direction:column;gap:22px;padding:28px 2px 24px;color:#D6DCE4}
.core-ach h3{margin:0;font-size:12px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#D6DCE4}
.core-ach-head-row{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 14px}
.core-ach-month{font-size:13.6px;color:#9AA4AE}
.core-ach-month b{font-weight:500;color:#D6DCE4}
.core-ach-cards{display:grid;grid-template-columns:repeat(${CLOSEST_LIMIT},minmax(0,1fr));gap:${L.gapVw}vw}
.core-ach-card{position:relative;height:${L.cardVh}vh;box-sizing:border-box;background:#1A1D21;border-radius:8px;overflow:hidden;outline:none;transition:translate .15s ease-out,background-color .15s ease-out}
.core-ach-card.gpfocus,.core-ach-card:focus-visible{${coreFocus("under", { important: true })}}
.core-ach-card::after,.core-ach-row::after{content:"";position:absolute;left:8px;right:8px;bottom:3px;height:${L.barPx}px;border-radius:999px;background:#E0314A;opacity:0;pointer-events:none}
.core-ach-art{position:relative;height:${L.artShare}%;overflow:hidden;background:linear-gradient(160deg,#2A2F36 0%,#14171B 100%)}
.core-ach-art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center top;display:block}
.core-ach-chip{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:18px;min-width:18px;box-sizing:border-box;padding:0 6px;margin-right:8px;vertical-align:middle;background:#2A2F36;color:#D6DCE4;font-size:12px;font-weight:600;line-height:1;letter-spacing:.08em;text-transform:uppercase;border-radius:4px}
.core-ach-chip svg{width:12px;height:12px;fill:currentColor;display:block}
.core-ach-body{padding:14px 15px 0}
.core-ach-name{font-size:16px;font-weight:600;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 3.4.8 (queue 22, 40): a taller bar (8 px, was 6) on a track that reads (raised gunmetal on the card, lighter with the
   focus), both pills; a started game shows at least a pill's worth of crimson. */
.core-ach-track{margin-top:12px;height:${L.trackPx}px;background:#3A4048 !important;background-image:none !important;border-radius:999px;overflow:hidden}
.core-ach-track i{display:block;height:${L.trackPx}px;background:#E0314A !important;border-radius:999px}
.core-ach-track i:not([style*="width: 0%"]):not([style*="width:0%"]){min-width:${L.trackPx}px}
.core-ach-left{margin-top:9px;font-size:13.6px;color:#9AA4AE}
/* 3.4.19 (W20): no slab. The card is clear (focused too); the cover is square with ${K.coverRadiusPx} px corners; the track a
   ${K.hairlinePx} px hairline; the focus is the short crimson line inside the cover's bottom edge. */
.core-ach-card,.core-ach-card.gpfocus,.core-ach-card:focus-visible{height:auto;background:transparent !important;background-image:none !important;box-shadow:none !important;border-radius:0;overflow:visible}
.core-ach-card::after{content:none;display:none}
.core-ach-card .core-ach-art{height:auto;aspect-ratio:1/1;border-radius:${K.coverRadiusPx}px;background:#14171B}
.core-ach-card .core-ach-art img{object-position:center}
/* 3.4.23 (AC1, Vonn and Gemini on 8974: square covers cropped the box art): native 2:3 portrait covers, the art drawn
   whole (contain, on black), no crop and no blurred fill; the row of five keeps to the board's width. */
.core-ach-cards{grid-template-columns:repeat(${CLOSEST_LIMIT},${CORE_ACH_PORTRAIT.cardVw}vw);justify-content:start}
.core-ach-card .core-ach-art{aspect-ratio:2/3;background:#000000;filter:none}
.core-ach-card .core-ach-art img{object-fit:contain;object-position:center;filter:none}
.core-ach-card .core-ach-art::after{content:"";position:absolute;left:50%;bottom:4px;width:28px;height:3px;margin-left:-14px;border-radius:999px;background:#E0314A;box-shadow:0 0 0 1px rgba(0,0,0,.55);opacity:0;pointer-events:none;z-index:2}
.core-ach-card.gpfocus .core-ach-art::after,.core-ach-card:focus-visible .core-ach-art::after{opacity:1}
.core-ach-card .core-ach-body{padding:${K.gapPx}px 0 0}
.core-ach-card.gpfocus .core-ach-name,.core-ach-card:focus-visible .core-ach-name{color:#FFFFFF}
.core-ach-card .core-ach-track{margin-top:8px;height:${K.hairlinePx}px;background:${K.track} !important}
.core-ach-card .core-ach-track i{height:${K.hairlinePx}px;background:${K.hairline} !important}
.core-ach-card .core-ach-track i:not([style*="width: 0%"]):not([style*="width:0%"]){min-width:${K.hairlinePx}px}
.core-ach-card .core-ach-left{margin-top:7px}
.core-ach-strip{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:${L.stripGapVw}vw}
.core-ach-row{position:relative;display:flex;align-items:center;gap:11px;height:${L.stripVh}vh;box-sizing:border-box;padding:0 ${L.stripGapVw}vw;min-width:0;background:#1A1D21;border-radius:8px;overflow:hidden;outline:none;transition:translate .15s ease-out,background-color .15s ease-out}
.core-ach-row.gpfocus,.core-ach-row:focus-visible{${coreFocus("under", { important: true })}}
.core-ach-icon{width:${L.iconVh}vh;height:${L.iconVh}vh;flex:none;background:linear-gradient(135deg,#2A2F36,#14171B);object-fit:cover}
.core-ach-text{flex:1;min-width:0}
.core-ach-unlock{font-size:13.6px;font-weight:600;color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-ach-sub{font-size:12px;color:#9AA4AE;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.core-ach-quiet{font-size:13.6px;color:#9AA4AE;margin:0}
.core-ach-empty{font-size:13.6px;color:#9AA4AE;padding:8px 2px;text-align:left;outline:none;background:transparent}
@media (prefers-reduced-motion: reduce){.core-ach-row,.core-ach-card{transition:none}}
/* 3.5.1 (Mark V achievements, the five-tier ladder, src/coreRarity.ts): Recent unlocks and Next to earn float on the
   starfield (no #1A1D21 slab at rest; Core's focus plate when focused) with the tier's 4 px inset left bar, its pill
   (Rare, Ultra rare, Mastered) and, for Ultra rare and Mastered, its 1 px hairline. */
.core-ach-row{background:transparent;padding-left:calc(${L.stripGapVw}vw + 12px)}
${rarityCss(".core-ach-row")}
`;

// 3.5.1: the tier of one row of the Achievements tab: an unlock by its rarity (and a RetroAchievements Mastery), the
// next achievement to earn is Progress.
export function unlockTier(unlock: { rarity?: number; mastered?: boolean; tier?: RarityTier }): RarityTier {
  // 3.5.4: a console trophy carries its tier (its grade on the ladder, core3504Achieve.ts).
  if (unlock.tier) return unlock.tier;
  return rarityTier({ percent: unlock.rarity, mastered: unlock.mastered === true });
}
function RarityPill({ tier, locale }: { tier: RarityTier; locale: string }) {
  if (!rarityStyle(tier).pill) return null;
  const words = toastWords(locale);
  const label = tier === "rare" ? words.rare : tier === "ultra" ? `\u2726 ${words.ultra}` : `\u2726 ${words.mastered}`;
  return <span className="core-rarity-pill">{label}</span>;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(undefined), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, () => { clearTimeout(timer); resolve(undefined); });
  });
}

// The most recently played Steam games (no shortcuts), for their unlocks.
function recentSteamGames(limit = STEAM_GAMES): Array<{ appid: number; name: string }> {
  try {
    const all = (window as any).appStore?.allApps;
    const list: any[] = Array.isArray(all) ? all : all && typeof all.values === "function" ? Array.from(all.values()) : [];
    return list.filter(app => Number(app?.appid) > 0 && Number(app.appid) < SHORTCUT_BASE && Number(app?.rt_last_time_played) > 0)
      .sort((a, b) => Number(b.rt_last_time_played) - Number(a.rt_last_time_played)).slice(0, limit)
      .map(app => ({ appid: Number(app.appid), name: String(app.display_name ?? "") }));
  } catch { return []; }
}
const nameOf = (appid: number) => { try { return String((window as any).appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { return ""; } };

const storage = (): Storage | undefined => { try { return window.localStorage; } catch { return undefined; } };
// The rarity cache, shared by every render (coreAchievements.ts: per game, at most every 24 hours).
let rarity: RarityCache = rarityCache(readJson(storage(), RARITY_KEY));
const rarityListeners = new Set<() => void>();
let rarityRevision = 0;
function keepRates(appId: number, rates: Record<string, number>) {
  if (!Object.keys(rates).length) return;
  rarity = storeRates(rarity, appId, rates, Math.floor(Date.now() / 1000));
  writeJson(storage(), RARITY_KEY, rarity);
  rarityRevision++;
  for (const listener of [...rarityListeners]) { try { listener(); } catch { /* Others still hear it. */ } }
}
const subscribeRarity = (listener: () => void) => { rarityListeners.add(listener); return () => { rarityListeners.delete(listener); }; };

// Read in the background; each game's rarity is kept as its answer arrives (only when its cached rates are stale).
// 3.4.20 (X14, Vonn: "This month: 0", Recent unlocks empty): the tab always shows something. Unlocks of any date: when the
// most recently played Steam games hold fewer than RECENT_LIMIT, more games are asked (every game Steam's progress
// cache shows with an unlock, most recently played first, FALLBACK_BATCH at a time, at most FALLBACK_GAMES). With no
// unlock at all (Steam's or RetroAchievements'), the next achievement to earn in each Steam game closest to 100%.
const FALLBACK_GAMES = 24, FALLBACK_BATCH = 8;
const lastPlayedOf = (appid: number) => { try { return Number((window as any).appStore?.GetAppOverviewByAppID?.(appid)?.rt_last_time_played) || 0; } catch { return 0; } };
// 3.4.22 (Z3): what each source answered on the last read (counts and fixed codes only), for the log lines and the tour.
let lastCounts: SourceCounts | undefined;
export const lastAchievementCounts = () => lastCounts;
// 3.4.23 (AB3, tour 3.4.22 03: CLOSEST TO 100% and RECENT UNLOCKS kept their "…" marks for the whole capture, while on
// the TV they filled in much later): the read waited for every source before drawing anything: up to eight Steam games
// and both RetroAchievements reads (5 s each at worst), then up to three batches of eight more games, then the next
// achievement of each game. `partial` hands the model over as soon as the first round has answered (and after each
// further batch), so the tab draws what it has at once and fills in as the rest arrives.
export type AchievementsModel = { recent: Unlock[]; closest: NearlyDone[]; month: number; next?: NextUp[] };
export async function loadAchievements(partial?: (model: AchievementsModel) => void): Promise<AchievementsModel> {
  const apps = (window as any).SteamClient?.Apps;
  // 3.4.21 (Y3): every answer is kept (by game), so the closest-to-100% row and the next achievements to earn can come
  // from the games asked when Steam's progress cache is empty.
  const answers = new Map<number, { game: { appid: number; name: string }; answer: unknown }>();
  let askedCount = 0;
  const ask = async (game: { appid: number; name: string }) => {
    if (typeof apps?.GetMyAchievementsForApp !== "function") return undefined;
    askedCount++;
    const answer = await withTimeout(Promise.resolve().then(() => apps.GetMyAchievementsForApp(String(game.appid))), TIMEOUT_MS);
    if (answer !== undefined && rarityStale(rarity, game.appid, Math.floor(Date.now() / 1000))) keepRates(game.appid, ratesFrom(answer));
    if (answer !== undefined) answers.set(game.appid, { game, answer });
    return answer;
  };
  const recentGames = recentSteamGames();
  const steam = await Promise.all(recentGames.map(async game => steamUnlocks(await ask(game), game)));
  let cache: any;
  try { cache = progressSource()?.m_achievementProgress?.mapCache; } catch { cache = undefined; }
  const bridge = collectorBridge(window);
  // 3.4.22 (Z3): read with what happened (bridgeRead), so the log line says why RetroAchievements gave nothing.
  const timedOut = { status: "timeout", raw: 0, items: [] as never[] };
  const [raRecentRead, raClosestRead] = await Promise.all([
    withTimeout(bridgeRead(bridge, "getRecentUnlocks", RA_RECENT_ASK, raUnlock), TIMEOUT_MS).then(read => read ?? timedOut),
    withTimeout(bridgeRead(bridge, "getClosestToComplete", CLOSEST_LIMIT, raNearlyDone), TIMEOUT_MS).then(read => read ?? timedOut),
  ]);
  const raRecent: Unlock[] = raRecentRead.items;
  // 3.5.4: the console sources on this PC (RPCS3, shadPS4, Xenia), read by the backend; nothing when they are off.
  const local = (await withTimeout(localHomeRows(), TIMEOUT_MS)) ?? { recent: [], closest: [] };
  const raClosest: NearlyDone[] = [...raClosestRead.items, ...local.closest];
  const all = [...steam.flat(), ...(raRecent ?? []), ...local.recent];
  const progressSoFar = () => [...answers.values()].map(({ game, answer }) => steamProgress(answer, { appid: game.appid, name: game.name || nameOf(game.appid) })).filter((entry): entry is NearlyDone => !!entry);
  const report = () => { try { partial?.({ recent: mergeUnlocks([all]), closest: mergeClosest([uniqueClosest([steamClosest(cache, nameOf), progressSoFar(), raClosest ?? []])]), month: monthUnlocks(all, Date.now()) }); } catch { /* The final model still comes. */ } };
  report();
  if (all.length < RECENT_LIMIT) {
    // 3.4.21 (Y3): Steam's progress cache can be empty (it fills as Steam shows achievements); the most recently played
    // Steam games after the first STEAM_GAMES are asked too.
    const asked = recentGames.map(game => game.appid);
    const played = recentSteamGames(STEAM_GAMES + FALLBACK_GAMES).map(game => game.appid).filter(appid => !asked.includes(appid));
    const more = [...new Set([...gamesWithUnlocks(cache, lastPlayedOf, asked, FALLBACK_GAMES), ...played])].slice(0, FALLBACK_GAMES);
    for (let at = 0; at < more.length && all.length < RECENT_LIMIT; at += FALLBACK_BATCH) {
      const batch = await Promise.all(more.slice(at, at + FALLBACK_BATCH).map(async appid => { const game = { appid, name: nameOf(appid) }; return steamUnlocks(await ask(game), game); }));
      all.push(...batch.flat());
      report();
    }
  }
  const asked = [...answers.values()].map(({ game, answer }) => steamProgress(answer, { appid: game.appid, name: game.name || nameOf(game.appid) })).filter((entry): entry is NearlyDone => !!entry);
  const closest = mergeClosest([uniqueClosest([steamClosest(cache, nameOf), asked, raClosest ?? []])]);
  let next: NextUp[] | undefined;
  if (!all.length) {
    const found = await Promise.all(closest.filter(entry => entry.source === "steam" && entry.appId).map(async entry => { const game = { appid: entry.appId!, name: entry.game }; return steamNextUp(answers.get(game.appid)?.answer ?? await ask(game), game); }));
    // 3.4.21 (Y3): with no game started, the next achievement of any Steam game already asked.
    if (!found.some(Boolean)) for (const { game, answer } of answers.values()) found.push(steamNextUp(answer, { appid: game.appid, name: game.name || nameOf(game.appid) }));
    next = found.filter((item): item is NextUp => !!item).slice(0, RECENT_LIMIT);
  }
  // 3.4.22 (Z3): one line per source with counts, noted when it changes (coreNotes.ts: the tour's snapshot carries it).
  let cacheSize = 0;
  try { cacheSize = cache && typeof cache.size === "number" ? cache.size : cache && typeof cache === "object" ? Object.keys(cache).length : 0; } catch { cacheSize = 0; }
  const steamUnlockCount = all.filter(unlock => unlock.source === "steam").length;
  lastCounts = {
    steam: { games: askedCount, answered: answers.size, unlocks: steamUnlockCount,
      progress: uniqueClosest([steamClosest(cache, nameOf), asked]).length, cache: cacheSize },
    ra: { bridge: bridge ? `v${Number.isInteger((bridge as any).version) ? (bridge as any).version : "?"}` : "absent",
      recent: { status: raRecentRead.status, raw: raRecentRead.raw, read: raRecent.length }, closest: { status: raClosestRead.status, raw: raClosestRead.raw, read: raClosestRead.items.length } },
  };
  const lines = sourceLines(lastCounts);
  try { coreNote("home-achievements:steam", lines.steam); coreNote("home-achievements:ra", lines.ra); } catch { /* Diagnostics only. */ }
  return { recent: mergeUnlocks([all]), closest, month: monthUnlocks(all, Date.now()), ...(next?.length ? { next } : {}) };
}

const openAchievements = (appId?: number) => { if (appId) { try { Navigation?.Navigate?.(`/library/app/${appId}/achievements`); } catch { /* Stay on Home. */ } } };

// One image from a list of sources, the next on each failure; the gunmetal gradient when all fail.
function Cover({ sources }: { sources: string[] }) {
  const [failed, setFailed] = React.useState(0);
  React.useEffect(() => setFailed(0), [sources.join("|")]);
  const src = sources[failed];
  return src ? <img key={src} alt="" loading="lazy" src={src} onError={() => setFailed(n => n + 1)} /> : null;
}
const coverOf = (appId?: number) => { if (!appId) return []; try { const art = favoriteArt(appId, (window as any).appStore); return [...art.portrait, ...art.hero]; } catch { return []; } };
export const sourceName = (source: string) => source === "ra" ? "RetroAchievements" : isLocalSource(source) ? SOURCE_NAMES[source] : "Steam";
// 3.3.15 (Vonn's review of the Achievements tab: the source's dark box over the art, missing on one cover, a stray dot on
// another): nothing is laid over a cover. The source is a small chip at the start of the stats line instead: "RA" for
// RetroAchievements, Steam's glyph for Steam (12 px, uppercase, raised gunmetal, steel). The full name stays for screen
// readers (aria-label).
// Steam's glyph: Simple Icons' "steam" through react-icons (already bundled for the dashboard).
export function SourceChip({ source }: { source: string }) {
  // 3.5.4: PS3, PS4 and 360 for the console sources.
  if (isLocalSource(source)) return <span className="core-ach-chip" aria-label={sourceName(source)} data-source={source}>{SOURCE_CHIPS[source]}</span>;
  return source === "ra"
    ? <span className="core-ach-chip" aria-label={sourceName(source)} data-source="ra">RA</span>
    : <span className="core-ach-chip" aria-label={sourceName(source)} data-source="steam"><SiSteam aria-hidden="true" /></span>;
}

type Model = { recent: Unlock[]; closest: NearlyDone[]; month?: number; next?: NextUp[] };
export function CoreAchievementsTab({ locale }: { locale: string }) {
  const text = coreHomeCopy(locale);
  // Drawn at once from the last model shown (never waiting on the network), then refreshed in the background.
  let [data, setData] = React.useState<Model | null>(() => storedModel(readJson(storage(), MODEL_KEY)) ?? null);
  // 3.4.22 (Z3): whether this mount's read has answered; until it has, a stored model with nothing in it draws the loading
  // marks, not the empty line.
  const [fresh, setFresh] = React.useState(false);
  const [counts, setCounts] = React.useState<SourceCounts | undefined>(() => lastAchievementCounts());
  // 3.4.23 (AB3): what the first round has already answered (drawn while the rest is read), and when this tab mounted
  // (the tour's achievementsLoading check reads it: still loading long after is a stuck tab, not a slow one).
  const [early, setEarly] = React.useState<Model | null>(null);
  const [since] = React.useState(() => Date.now());
  React.useSyncExternalStore(subscribeRarity, () => rarityRevision, () => rarityRevision);
  React.useEffect(() => {
    let alive = true;
    const read = () => void loadAchievements(model => { if (alive && modelHasData(model)) setEarly(model); }).then(next => { if (alive) { setData(next); setFresh(true); setEarly(null); setCounts(lastAchievementCounts()); writeJson(storage(), MODEL_KEY, next); } })
      .catch(() => { if (alive) { setFresh(true); setData(prior => prior ?? { recent: [], closest: [] }); } });
    read();
    const timer = window.setInterval(read, REFRESH_MS);
    // The Collector's bridge may register after Core: read again when it says it is ready.
    const ready = () => read();
    try { window.addEventListener(COLLECTOR_ACHIEVEMENTS_READY, ready); } catch { /* The next refresh reads it. */ }
    return () => { alive = false; window.clearInterval(timer); try { window.removeEventListener(COLLECTOR_ACHIEVEMENTS_READY, ready); } catch { /* Gone. */ } };
  }, []);
  const now = Date.now();
  if (!fresh && !modelHasData(data)) data = null;
  // 3.4.23 (AB3): until this mount's read is complete, what has answered so far is drawn (never the "…" marks while the
  // first round already gave entries); an empty section still shows its mark until the read is done.
  const partialOnly = !fresh && !!early;
  if (partialOnly) data = early;
  // 3.4.22 (Z3): the tour's achievementsData check reads these (Core's own element): how many entries are drawn, and
  // whether any source answered something.
  const diag = { "data-core-achtab-state": fresh ? "read" : partialOnly ? "partial" : "loading", "data-core-achtab-data": counts ? (sourcesHaveData(counts) ? "data" : "none") : "unknown", "data-core-achtab-since": String(since) };
  // An empty section of a partial model still waits for the rest of the read.
  const settled = fresh;
  const recent = (data?.recent ?? []).map(unlock => withRarity(unlock, rarity)), closest = data?.closest ?? [];
  const next = recent.length ? [] : data?.next ?? [];
  // 3.4.20 (X14): beside the heading, this month's count; with none this month but older unlocks shown, when the last
  // one was (never "This month: 0" over a strip of unlocks).
  const monthLine = typeof data?.month === "number" && (data.month > 0 || !recent.length)
    ? <span className="core-ach-month">{text.thisMonth.split("{n}")[0]}<b>{text.thisMonth.includes("{n}") ? data.month : ""}</b>{text.thisMonth.split("{n}").slice(1).join("{n}")}</span>
    : recent.length ? <span className="core-ach-month">{text.lastUnlock.replace("{when}", whenText(recent[0].at, now, locale))}</span> : null;
  // Nothing to show at all (once read): one line of hint text where the lists would start.
  // 3.4.21 (Y3): the next achievements to earn count as something to show (3.4.20 hid them behind this line).
  const shown = recent.length + closest.length + next.length;
  if (data && !shown && settled) return <div className="core-home" {...diag} data-core-achtab-shown="0"><style>{css}</style>
    <Focusable className="core-ach-empty" focusable={true}>{text.achievementsEmpty}</Focusable></div>;
  return <div className="core-home" {...diag} data-core-achtab-shown={String(shown)}><style>{css}</style>
    <Focusable className="core-ach" flow-children="column">
      <div>
        <div className="core-ach-head-row"><h3>{text.closest}</h3>
          {monthLine}</div>
        {!closest.length ? <p className="core-ach-quiet">{data && settled ? text.achievementsEmpty : "…"}</p> : <Focusable className="core-ach-cards" flow-children="row">{closest.map((entry, i) => {
          const pct = percentOf(entry);
          return <Focusable key={`${entry.source}-${entry.appId ?? entry.game}-${i}`} className="core-ach-card" focusable={true} aria-label={`${entry.game}, ${pct}%`}
            onActivate={() => openAchievements(entry.appId)} onClick={() => openAchievements(entry.appId)} {...gameMenuProps(entry.appId)}>
            <div className="core-ach-art"><Cover sources={coverOf(entry.appId)} /></div>
            <div className="core-ach-body">
              <div className="core-ach-name">{entry.game}</div>
              <div className="core-ach-track"><i style={{ width: `${pct}%` }} /></div>
              <div className="core-ach-left"><SourceChip source={entry.source} />{text.leftPct.replace("{n}", String(entry.total - entry.unlocked)).replace("{pct}", String(pct))}</div>
            </div>
          </Focusable>;
        })}</Focusable>}
      </div>
      <div>
        <div className="core-ach-head-row"><h3>{next.length ? text.nextToEarn : text.recentUnlocks}</h3></div>
        {recent.length ? <Focusable className="core-ach-strip" flow-children="row">{recent.map((unlock, i) =>
          <Focusable key={`${unlock.source}-${unlock.appId ?? unlock.game}-${unlock.name}-${i}`} className="core-ach-row" focusable={true}
            aria-label={`${unlock.name}, ${unlock.game}, ${sourceName(unlock.source)}`} onActivate={() => openAchievements(unlock.appId)} onClick={() => openAchievements(unlock.appId)} {...gameMenuProps(unlock.appId)}
            {...{ [RARITY_ATTRIBUTE]: unlockTier(unlock) }}>
            <span className="core-rarity-bar" aria-hidden="true" />
            {unlock.icon ? <img className="core-ach-icon" alt="" src={unlock.icon} /> : <span className="core-ach-icon" />}
            <div className="core-ach-text"><div className="core-ach-unlock">{unlock.name}<RarityPill tier={unlockTier(unlock)} locale={locale} /></div>
              <div className="core-ach-sub"><SourceChip source={unlock.source} />{[unlock.game, whenText(unlock.at, now, locale)].filter(Boolean).join(" · ")}</div></div>
          </Focusable>)}</Focusable>
          : next.length ? <Focusable className="core-ach-strip" flow-children="row">{next.map((entry, i) =>
            <Focusable key={`next-${entry.appId ?? entry.game}-${entry.name}-${i}`} className="core-ach-row core-ach-next" focusable={true}
              aria-label={`${entry.name}, ${entry.game}`} onActivate={() => openAchievements(entry.appId)} onClick={() => openAchievements(entry.appId)} {...gameMenuProps(entry.appId)}
              {...{ [RARITY_ATTRIBUTE]: "progress" }}>
              <span className="core-rarity-bar" aria-hidden="true" />
              {entry.icon ? <img className="core-ach-icon" alt="" src={entry.icon} /> : <span className="core-ach-icon" />}
              <div className="core-ach-text"><div className="core-ach-unlock">{entry.name}</div>
                <div className="core-ach-sub"><SourceChip source={entry.source} />{[entry.game, entry.rarity !== undefined ? text.players.replace("{n}", String(Math.round(entry.rarity * 10) / 10)) : ""].filter(Boolean).join(" · ")}</div></div>
            </Focusable>)}</Focusable>
          : <p className="core-ach-quiet">{data && settled ? (closest.length ? text.noUnlocksClosest : text.noUnlocks) : "…"}</p>}
      </div>
    </Focusable>
  </div>;
}
