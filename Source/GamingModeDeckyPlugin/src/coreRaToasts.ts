// Eternal Core 3.5.1 (Mark V achievements, docs/eternal/MARK-V-ACHIEVEMENTS.md): RetroAchievements unlocks as Core's own
// toasts. The Collector polls RetroAchievements with the user's Web API key, which never leaves The Collector; it
// publishes the unlocks (no key) through its read-only achievements bridge, window.__eternalCollectorAchievements
// (contract: The Collector's docs/architecture/achievement-journal.md). Core reads that bridge about every 6 s while a
// ROM game runs (a non-Steam shortcut is the running app), and not at all otherwise, and shows each new unlock once:
// - getLiveUnlocks() (bridge version 3): the last minutes' unlocks with the achievement id, points, RetroAchievements'
//   own unlock percentage and the Mastery flag, plus whether the user wants them shown in Core (showInCore: The
//   Collector's "Show achievements in Core", which also mutes the emulators' own pop-ups). Older bridges: the newest
//   few of getRecentUnlocks (served from The Collector's ten-minute cache, so later, and without points or rarity).
// - Dedupe by achievement id (and hardcore), remembered in Steam's localStorage (RA_SEEN_KEY, bounded, try/catch): a
//   restart never shows an old unlock again. When a session starts, unlocks older than it are taken as seen, silently.
// Nothing here asks the bridge for a key, a token or a setting value, and no answer carries one.
// Pure apart from the dependencies it is handed: tests/core3501-toasts.test.mjs.

export const RA_POLL_MS = 6000;
export const RA_SEEN_KEY = "core.ra.toasts.seen.v1";
export const RA_SEEN_MAX = 200;
// An unlock stamped up to this long before the session's first read still counts as the session's (clock skew, the
// first read's delay).
export const RA_SESSION_SLACK_MS = 90_000;
export const RA_FALLBACK_LIMIT = 10;
const SHORTCUT_BASE = 0x80000000;

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

export type RaLiveItem = {
  achievementId?: number; romId?: number; appId?: number | null; game?: string; platform?: string; title?: string; description?: string;
  badgeUrl?: string | null; unlockedAt?: string; hardcore?: boolean; points?: number; rarity?: number | null; mastered?: boolean;
};

// The key one unlock is remembered by: its achievement id and mode; without an id (an older bridge), the ROM, the
// title and the time.
export function unlockKey(item: RaLiveItem): string {
  const id = Number(item?.achievementId);
  const mode = item?.hardcore === true ? "h" : "s";
  if (Number.isInteger(id) && id > 0) return `ra:${id}:${mode}`;
  return `ra:${Number(item?.romId) || 0}:${String(item?.title ?? "").slice(0, 80)}:${String(item?.unlockedAt ?? "")}:${mode}`;
}

export function readSeen(storage: Storage | undefined): string[] {
  try {
    const raw = JSON.parse(storage?.getItem(RA_SEEN_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((k: unknown) => typeof k === "string" && k.length <= 200).slice(-RA_SEEN_MAX) : [];
  } catch { return []; }
}
export function writeSeen(storage: Storage | undefined, keys: string[]) {
  try { storage?.setItem(RA_SEEN_KEY, JSON.stringify(keys.slice(-RA_SEEN_MAX))); } catch { /* This session only. */ }
}

// The toast payload for one unlock (coreToastSend.ts decorates it: tone, tier, kicker).
export function raToastPayload(item: RaLiveItem): Record<string, any> {
  const mastered = item?.mastered === true, hardcore = item?.hardcore === true;
  const rarity = typeof item?.rarity === "number" && Number.isFinite(item.rarity) && item.rarity >= 0 && item.rarity <= 100 ? item.rarity : undefined;
  const points = Number(item?.points);
  return {
    kind: "achievement",
    tone: mastered ? "mastery" : hardcore ? "hardcore" : "achievement",
    title: String(item?.title ?? "").slice(0, 140) || "RetroAchievements",
    body: String(item?.description ?? "").slice(0, 260) || String(item?.game ?? ""),
    subtitle: String(item?.game ?? "").slice(0, 140),
    image: typeof item?.badgeUrl === "string" ? item.badgeUrl : "",
    appid: 0,
    hardcore,
    ...(mastered ? { nova: true } : {}),
    ...(rarity !== undefined ? { rarity } : {}),
    ...(Number.isInteger(points) && points > 0 && points <= 1000 ? { points } : {}),
    source: "ra",
  };
}

const epochMs = (iso: unknown) => { const t = Date.parse(String(iso ?? "")); return Number.isFinite(t) ? t : 0; };

// Whether the running app is a ROM game: a non-Steam shortcut (The Collector's ROMs are shortcuts).
export function romGameRunning(host: any): boolean {
  try {
    const appid = Number(host?.SteamUIStore?.MainRunningAppID ?? 0);
    if (!(appid > 0)) return false;
    if (appid >= SHORTCUT_BASE) return true;
    return host?.appStore?.GetAppOverviewByAppID?.(appid)?.BIsShortcut?.() === true;
  } catch { return false; }
}

// One read of the bridge: the unlocks and whether to show them. A missing bridge, a failure or a throw is nothing.
export async function readLiveUnlocks(bridge: any): Promise<{ items: RaLiveItem[]; show: boolean; source: "live" | "recent" | "none" }> {
  try {
    if (bridge && typeof bridge.getLiveUnlocks === "function") {
      const answer = await bridge.getLiveUnlocks();
      if (answer?.ok === true && Array.isArray(answer.items)) return { items: answer.items.slice(0, 50), show: answer.showInCore !== false, source: "live" };
      return { items: [], show: false, source: "none" };
    }
    if (bridge && typeof bridge.getRecentUnlocks === "function") {
      const answer = await bridge.getRecentUnlocks(RA_FALLBACK_LIMIT);
      if (answer?.ok === true && Array.isArray(answer.items)) return { items: answer.items.slice(0, RA_FALLBACK_LIMIT), show: true, source: "recent" };
    }
  } catch { /* Nothing this time. */ }
  return { items: [], show: false, source: "none" };
}

export type RaToastDeps = {
  bridge: () => any;
  romRunning: () => boolean;
  storage: () => Storage | undefined;
  show: (payload: Record<string, any>) => unknown;
  now: () => number;
  every: { start: (callback: () => void, ms: number) => any; stop: (handle: any) => void };
  log?: (line: string) => void;
};

export type RaToaster = { tick(): Promise<number>; stop(): void };

export function installRaToasts(deps: RaToastDeps): RaToaster {
  let sessionStart: number | undefined, busy = false, stopped = false;
  const tick = async (): Promise<number> => {
    if (stopped || busy) return 0;
    let running = false;
    try { running = deps.romRunning(); } catch { running = false; }
    if (!running) { sessionStart = undefined; return 0; }
    const bridge = (() => { try { return deps.bridge(); } catch { return undefined; } })();
    if (!bridge) return 0;
    busy = true;
    try {
      const firstRead = sessionStart === undefined;
      if (firstRead) sessionStart = deps.now();
      const read = await readLiveUnlocks(bridge);
      if (stopped || read.source === "none") return 0;
      const storage = deps.storage();
      const seen = readSeen(storage), known = new Set(seen);
      // Oldest first, so several unlocks queue in the order they happened.
      const fresh = read.items.filter(item => item && typeof item === "object" && !known.has(unlockKey(item)))
        .sort((a, b) => epochMs(a.unlockedAt) - epochMs(b.unlockedAt));
      let shown = 0;
      for (const item of fresh) {
        const key = unlockKey(item);
        seen.push(key); known.add(key);
        const before = epochMs(item.unlockedAt) < (sessionStart ?? 0) - RA_SESSION_SLACK_MS;
        if (before || !read.show) continue;
        try { void deps.show(raToastPayload(item)); shown++; } catch { /* The next one still shows. */ }
      }
      if (fresh.length) writeSeen(storage, seen);
      if (shown) { try { deps.log?.(`[Core] RetroAchievements: ${shown} unlock toast${shown === 1 ? "" : "s"} (${read.source})`); } catch { /* Quiet. */ } }
      return shown;
    } finally { busy = false; }
  };
  const handle = deps.every.start(() => { void tick(); }, RA_POLL_MS);
  return { tick, stop() { stopped = true; try { deps.every.stop(handle); } catch { /* Gone. */ } } };
}
