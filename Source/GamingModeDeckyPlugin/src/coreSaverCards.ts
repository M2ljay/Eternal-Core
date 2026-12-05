// Eternal Core (Mark IV form): the screensaver's mode setting and its cards (docs/eternal/CORE-UI.md, "Screensaver
// (Mark IV)"). The cards fade in and out on the saver (screensaver/logic.js, cardAt): what Awesome Mix is playing,
// Jarvis's notices, and now and then a recent game's art. Each source is optional: a plugin that does not publish its
// global simply adds no card. Pure apart from the small localStorage-backed setting; tests drive it with fakes.
import { favoriteArt } from "./coreFavoriteArt";

export type SaverMode = "bounce" | "orbit";
export const SAVER_MODE_KEY = "core.ui.saver-mode";
export const SAVER_MODES: readonly SaverMode[] = ["bounce", "orbit"];
// The DVD theme is the default and never goes away: anything unknown reads as Bounce.
export const normalizeSaverMode = (value: unknown): SaverMode => (value === "orbit" ? "orbit" : "bounce");

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export function createSaverModeSetting(storage: () => Storage | undefined) {
  const listeners = new Set<() => void>();
  return {
    get(): SaverMode { try { return normalizeSaverMode(storage()?.getItem(SAVER_MODE_KEY)); } catch { return "bounce"; } },
    set(mode: SaverMode) {
      try { storage()?.setItem(SAVER_MODE_KEY, normalizeSaverMode(mode)); } catch { /* Kept for this session only. */ }
      for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } }
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export const saverModeSetting = createSaverModeSetting(() => { try { return window.localStorage; } catch { return undefined; } });

// 3.4.6: the saver shows only the Now Playing bar, and only for a song that is playing (`music: true`); elapsed and
// total (seconds) drive its time line when Awesome Mix publishes them.
export type SaverCard = { kind: string; title: string; subtitle?: string; image?: string; music?: boolean; elapsed?: number; total?: number };
export type CardLabels = { nowPlaying: string; jarvis: string; recentGame: string };

// The contracts other plugins publish on Steam's shared window (documented in CORE-UI.md):
//   __eternalAwesomeMixNowPlaying: { title, artist?, art?, playing?, position?, duration? }  (Awesome Mix; seconds;
//                                                                       a paused track adds no card)
//   __eternalJarvisNotices: [{ title, body? }]                         (Jarvis; newest first, at most two are shown)
const text = (value: unknown, max = 120) => typeof value === "string" ? value.trim().slice(0, max) : "";
// Only https or Steam's own loopback images reach the saver page (never file:, data: or javascript:).
const safeImage = (value: unknown) => { const url = text(value, 2048); return /^https:\/\//i.test(url) ? url : undefined; };

export type CardSources = { nowPlaying?: any; notices?: any; apps?: any[]; store?: any; now?: number };

export function recentGame(apps: any[] | undefined, store: any, now = Date.now()): SaverCard | undefined {
  if (!Array.isArray(apps)) return undefined;
  let best: { appid: number; name: string; lastPlayed: number } | undefined;
  for (const app of apps) {
    const appid = Number(app?.appid ?? app?.unAppID);
    const lastPlayed = Number(app?.rt_last_time_played ?? app?.rtLastTimePlayed ?? 0) || 0;
    const name = text(app?.display_name ?? app?.strDisplayName ?? app?.name);
    if (!appid || !name || !lastPlayed) continue;
    if (!best || lastPlayed > best.lastPlayed) best = { appid, name, lastPlayed };
  }
  // Recent means the last 30 days.
  if (!best || now / 1000 - best.lastPlayed > 30 * 86400) return undefined;
  const art = favoriteArt(best.appid, store);
  return { kind: "game", title: best.name, image: [...art.hero, ...art.portrait].find(url => !!safeImage(url)) };
}

export function saverCards(sources: CardSources, labels: CardLabels): SaverCard[] {
  const cards: SaverCard[] = [];
  const music = sources.nowPlaying;
  if (music && music.playing !== false && text(music.title)) {
    const seconds = (value: unknown) => { const n = Number(value); return Number.isFinite(n) && n >= 0 && n < 86400 ? Math.round(n * 10) / 10 : undefined; };
    const total = seconds(music.duration), elapsed = seconds(music.position);
    cards.push({ kind: labels.nowPlaying, title: text(music.title), subtitle: text(music.artist) || undefined, image: safeImage(music.art), music: true,
      ...(total && elapsed !== undefined ? { elapsed: Math.min(elapsed, total), total } : {}) });
  }
  if (Array.isArray(sources.notices)) for (const notice of sources.notices.slice(0, 2)) if (text(notice?.title)) cards.push({ kind: labels.jarvis, title: text(notice.title), subtitle: text(notice?.body, 160) || undefined });
  const game = recentGame(sources.apps, sources.store, sources.now);
  if (game) cards.push({ ...game, kind: labels.recentGame });
  return cards;
}

// What the plugin reads on Steam's window each time it pushes the saver's state.
export function readCardSources(host: any = globalThis): CardSources {
  const store = host?.appStore;
  let apps: any[] | undefined;
  for (const key of ["allApps", "visibleApps"]) { try { const value = store?.[key]; if (Array.isArray(value)) { apps = value; break; } } catch { /* Next. */ } }
  return { nowPlaying: host?.__eternalAwesomeMixNowPlaying, notices: host?.__eternalJarvisNotices, apps, store };
}
