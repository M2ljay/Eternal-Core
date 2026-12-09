// Eternal Core 3.4.26 (queue AE5/AC7 and Vonn's answer of 9 Dec 00:02: "the avatar download ring never shows at all; it
// must appear while anything downloads, with progress"; addition 00:09: downloads combine Steam and ROMs). One source of
// "what downloads now" for the avatar ring (coreAvatarRing.ts) and its completion flash (coreMotion3425.ts AE5).
//
// Why the ring never showed (3.4.23-3.4.25): the ring read only SteamClient.Downloads.RegisterForDownloadOverview and
// computed the progress from update_bytes_* / overall_percent_complete. This Steam client's overview (the shape Core's
// own download power hook reads, quickSettings/downloadPowerController.ts) carries its progress as a `progress` list of
// parts ({ bytes_in_progress, bytes_total }) and an `update_state` such as "Downloading", one overview per client
// (`remote_client_id`, "0" the local one): no field the ring read was there, so every overview read as "nothing
// downloads" and the arc was never drawn. A remote client's overview could also wipe a local one. And the listener only
// learned of a download from an event: one already running when Core loaded showed nothing until Steam sent the next.
//
// Sources, in order:
//   1. window.__coreDownloadProgress = { active, fraction (0..1), justCompleted? (a timestamp) }, the combined Steam + ROM
//      value the Downloads page publishes (at most 4 times a second);
//   2. Steam: the local overview from RegisterForDownloadOverview, else Steam's own downloads store
//      (downloadsStore.m_DownloadOverview), read on each poll.
// A completion: the combined value's justCompleted changing to a new timestamp, or (Steam fallback) a download seen at
// RING.completeFrom % or more that stops.
//
// Polls every POLL_MS (a property read; nothing is written unless the state changes). Self-contained but for the pure
// readers in coreAvatarRing.ts. Tests: tests/core3426-motion.test.mjs.

import { downloadAppId, downloadRingState } from "./coreAvatarRing";

export const COMBINED_DOWNLOAD_KEY = "__coreDownloadProgress";
export const DOWNLOAD_POLL_MS = 250;
// The Steam fallback's completion: a download last seen at this percentage or more.
export const COMPLETE_FROM_PERCENT = 95;
// A justCompleted older than this when Core first reads it is history, not a completion to show.
export const COMPLETE_FRESH_MS = 5000;

export type DownloadState = { source: "combined" | "steam" | "none"; percent?: number; paused: boolean; app?: number };
export type DownloadEvent = { kind: "state"; state: DownloadState } | { kind: "complete"; source: "combined" | "steam" };

const num = (value: unknown) => { const n = Number(value); return Number.isFinite(n) ? n : undefined; };

// The combined value when it is published and well formed (active a boolean, fraction a number); else undefined, which
// means "fall back to Steam".
export function combinedDownload(value: unknown): { active: boolean; percent?: number; justCompleted?: number } | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as any;
  if (typeof v.active !== "boolean") return undefined;
  const fraction = num(v.fraction);
  const justCompleted = num(v.justCompleted);
  if (!v.active) return { active: false, ...(justCompleted !== undefined ? { justCompleted } : {}) };
  if (fraction === undefined) return { active: true, percent: 0, ...(justCompleted !== undefined ? { justCompleted } : {}) };
  const percent = Math.max(0, Math.min(99, Math.floor(Math.max(0, Math.min(1, fraction)) * 100)));
  return { active: true, percent, ...(justCompleted !== undefined ? { justCompleted } : {}) };
}

// Whether an overview is this PC's own (no remote_client_id, or "0").
export function isLocalOverview(overview: any): boolean {
  if (!overview || typeof overview !== "object") return false;
  const id = overview.remote_client_id;
  return id === undefined || id === null || String(id) === "0" || id === 0;
}

// Steam's own downloads store's overview (Steam's UI keeps it current), when the client exposes it.
export function steamStoreOverview(host: any): any {
  try {
    const store = host?.downloadsStore ?? host?.SteamUIStore?.DownloadsStore;
    const overview = store?.m_DownloadOverview ?? store?.DownloadOverview ?? store?.m_overview;
    return overview && typeof overview === "object" ? overview : undefined;
  } catch { return undefined; }
}

// The state from the sources as they stand now.
export function readDownloadState(combined: unknown, overview: any): DownloadState {
  const c = combinedDownload(combined);
  if (c) return c.active ? { source: "combined", percent: c.percent ?? 0, paused: false } : { source: "none", paused: false };
  const ring = isLocalOverview(overview) ? downloadRingState(overview) : undefined;
  if (!ring) return { source: "none", paused: false };
  const app = downloadAppId(overview);
  return { source: "steam", percent: ring.percent, paused: ring.paused, ...(app !== undefined ? { app } : {}) };
}

const same = (a: DownloadState, b: DownloadState) => a.source === b.source && a.percent === b.percent && a.paused === b.paused && a.app === b.app;

export type DownloadSource = {
  subscribe(listener: (event: DownloadEvent) => void): () => void;
  state(): DownloadState;
  // For the snapshot's notes: where the state came from and the first local overview's keys.
  report(): { registered: boolean; overviews: number; firstKeys: string[]; combinedSeen: boolean; source: string };
  // One poll now (tests; the timer calls it).
  poll(): void;
};

// `note`: one line for Core's notes (the snapshot carries them) whenever where the state comes from changes.
export function reportLine(r: { registered: boolean; overviews: number; firstKeys: string[]; combinedSeen: boolean; source: string }): string {
  return `[Core] downloads: ring source ${r.source}; combined value ${r.combinedSeen ? "seen" : "not published"}; Steam overview ${r.registered ? "registered" : "not registered"}`
    + `${r.overviews ? ", local overviews seen" : ""}${r.firstKeys.length ? `, keys ${r.firstKeys.join(", ")}` : ""}`;
}
export function createDownloadSource(host: any, now: () => number = () => Date.now(), note?: (line: string) => void): DownloadSource & { stop(): void } {
  const listeners = new Set<(event: DownloadEvent) => void>();
  let current: DownloadState = { source: "none", paused: false };
  let lastOverview: any, lastSteamPercent: number | undefined, lastSteamApp: number | undefined;
  let completedSeen: number | undefined, firstPoll = true;
  const info = { registered: false, overviews: 0, firstKeys: [] as string[], combinedSeen: false };
  const emit = (event: DownloadEvent) => { for (const listener of [...listeners]) { try { listener(event); } catch { /* Next listener. */ } } };
  const poll = () => {
    let combined: unknown;
    try { combined = host?.[COMBINED_DOWNLOAD_KEY]; } catch { combined = undefined; }
    const c = combinedDownload(combined);
    if (c) info.combinedSeen = true;
    const overview = lastOverview ?? steamStoreOverview(host);
    const next = readDownloadState(combined, overview);
    // Completions.
    if (c && c.justCompleted !== undefined && c.justCompleted !== completedSeen) {
      const fresh = !firstPoll || now() - c.justCompleted < COMPLETE_FRESH_MS;
      completedSeen = c.justCompleted;
      if (fresh) emit({ kind: "complete", source: "combined" });
    } else if (!c && current.source === "steam" && lastSteamPercent !== undefined && lastSteamPercent >= COMPLETE_FROM_PERCENT
      && (next.source === "none" ? !next.paused : next.app !== undefined && lastSteamApp !== undefined && next.app !== lastSteamApp)) {
      emit({ kind: "complete", source: "steam" });
    }
    firstPoll = false;
    lastSteamPercent = next.source === "steam" ? next.percent : undefined;
    lastSteamApp = next.source === "steam" ? next.app : undefined;
    if (!same(next, current)) { current = next; emit({ kind: "state", state: next }); }
    if (note) { const line = reportLine({ ...info, source: current.source }); if (line !== noted) { noted = line; try { note(line); } catch { /* Diagnostics only. */ } } }
  };
  let noted = "";
  let registration: any;
  try {
    registration = host?.SteamClient?.Downloads?.RegisterForDownloadOverview?.((overview: any) => {
      if (!isLocalOverview(overview)) return;
      info.overviews++;
      if (!info.firstKeys.length) { try { info.firstKeys = Object.keys(overview).slice(0, 24).sort(); } catch { info.firstKeys = []; } }
      lastOverview = overview;
      poll();
    });
    info.registered = !!registration;
  } catch { registration = undefined; }
  const timer = host?.setInterval?.(poll, DOWNLOAD_POLL_MS);
  poll();
  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    state: () => current,
    report: () => ({ ...info, firstKeys: info.firstKeys.slice(), source: current.source }),
    poll,
    stop() {
      try { host?.clearInterval?.(timer); } catch { /* Gone. */ }
      try { (registration?.unregister ?? registration?.Unregister)?.call(registration); } catch { /* Gone. */ }
      listeners.clear();
    },
  };
}

// One source per window, shared by every reader; stopped when the last reader leaves.
const SHARED_KEY = Symbol.for("core.downloads.source.v1");
export function sharedDownloadSource(host: any, note?: (line: string) => void): { source: DownloadSource; release: () => void } {
  let holder: { source: DownloadSource & { stop(): void }; users: number } | undefined;
  try { holder = host?.[SHARED_KEY]; } catch { holder = undefined; }
  if (!holder) {
    holder = { source: createDownloadSource(host, undefined, note), users: 0 };
    try { host[SHARED_KEY] = holder; } catch { /* Not shared. */ }
  }
  holder.users++;
  let released = false;
  const kept = holder;
  return {
    source: kept.source,
    release: () => {
      if (released) return;
      released = true;
      kept.users--;
      if (kept.users <= 0) { kept.source.stop(); try { if (host[SHARED_KEY] === kept) delete host[SHARED_KEY]; } catch { /* Gone. */ } }
    },
  };
}
