// Eternal Core 3.4.26 (AN5, AO 7; Vonn + Gemini's Downloads redesign, 9 Dec 00:09): one download queue for Steam and The
// Collector's ROMs, and one combined progress value for the avatar ring.
//
// - Steam: SteamClient.Downloads.RegisterForDownloadOverview (the active download: bytes, rates, time left, pause) and
//   RegisterForDownloadItems (the queue, for the active item's "launch when done").
// - The Collector: window.__eternalCollectorDownloads, version 1: list(), pause(romId), resume(romId), cancel(romId),
//   clearCompleted(), subscribe(cb) answering an unsubscribe function. Item: { romId, appId | null, name, console, state
//   "active" | "queued" | "paused" | "done" | "failed", bytes, total, speedBps | null, coverUrl | null, finishedAt | null }.
//   A failure answers { ok: false, reason }. No bridge (an older Collector): Steam only, silently.
// - Published for the motion agent's avatar ring: window.__coreDownloadProgress = { active, fraction 0..1, justCompleted?
//   (a timestamp) }, written on change and at most PROGRESS_MAX_PER_S times a second.
// Pure parts first (tests: tests/core3426-pages.test.mjs); the live glue (installDownloadsHub) last. No imports.

export const COLLECTOR_DOWNLOADS_KEY = "__eternalCollectorDownloads";
export const CORE_DOWNLOAD_PROGRESS_KEY = "__coreDownloadProgress";
export const PROGRESS_MAX_PER_S = 4;
export const PROGRESS_MIN_GAP_MS = Math.ceil(1000 / PROGRESS_MAX_PER_S);
export const GRAPH_SAMPLES = 48;
export const ROM_STATES = ["active", "queued", "paused", "done", "failed"] as const;
export type RomState = typeof ROM_STATES[number];
export type RomDownload = { romId: string; appId: number | null; name: string; console: string; state: RomState; bytes: number; total: number; speedBps: number | null; coverUrl: string | null; finishedAt: number | null };
export type CollectorDownloadsBridge = {
  version: 1; list: () => unknown; pause: (romId: number) => unknown; resume: (romId: number) => unknown; cancel: (romId: number) => unknown;
  clearCompleted: () => unknown; subscribe: (cb: (items?: unknown) => void) => unknown;
};
export type SteamActive = {
  appid: number; state: "downloading" | "updating" | "paused"; bytes: number; total: number; percent: number;
  networkBps: number | null; peakBps: number | null; diskBps: number | null; secondsLeft: number | null; paused: boolean;
};
export type DownloadsSnapshot = { steam?: SteamActive; roms: RomDownload[]; bridge: boolean; launchOnComplete?: boolean; samples: number[] };
export type ProgressValue = { active: boolean; fraction: number; justCompleted?: number };

const num = (value: unknown): number | undefined => { const n = Number(value); return Number.isFinite(n) ? n : undefined; };
const text = (value: unknown, max = 120) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// The Collector's bridge, when it is version 1 with every method; else undefined. Pure on the host given.
export function collectorDownloadsBridge(host: any = globalThis as any): CollectorDownloadsBridge | undefined {
  try {
    const bridge = host?.[COLLECTOR_DOWNLOADS_KEY];
    if (!bridge || bridge.version !== 1) return undefined;
    for (const name of ["list", "pause", "resume", "cancel", "clearCompleted", "subscribe"]) if (typeof bridge[name] !== "function") return undefined;
    return bridge as CollectorDownloadsBridge;
  } catch { return undefined; }
}

// The bridge's items, checked and bounded (at most 200); anything malformed is left out. Pure.
export function normaliseRomItems(list: unknown): RomDownload[] {
  if (!Array.isArray(list)) return [];
  const out: RomDownload[] = [];
  for (const raw of list.slice(0, 200) as any[]) {
    if (!raw || typeof raw !== "object") continue;
    const romId = text(raw.romId, 64), name = text(raw.name);
    const state = String(raw.state ?? "") as RomState;
    if (!romId || !name || !(ROM_STATES as readonly string[]).includes(state)) continue;
    const appId = num(raw.appId);
    const cover = typeof raw.coverUrl === "string" && /^(https?:|data:image\/)/.test(raw.coverUrl) ? raw.coverUrl : null;
    out.push({ romId, appId: appId !== undefined && appId > 0 ? appId : null, name, console: text(raw.console, 40), state,
      bytes: Math.max(0, num(raw.bytes) ?? 0), total: Math.max(0, num(raw.total) ?? 0), speedBps: num(raw.speedBps) ?? null, coverUrl: cover, finishedAt: finishedAtOf(raw.finishedAt) });
  }
  return out;
}

// ---- 3.4.27 (AV10, Vonn's TV pass on 3.4.26: ROM downloads never showed in Core's Downloads, during or after; the 3.4.26
// tour logged "ring source none; combined value not published" and data-core-dl-reported "0") ----
// What the hub got wrong against The Collector's bridge as it ships (eternal-collector src/utils/collectorDownloadsBridge.ts,
// 0.34.12, installed 01:48 before that tour), all on Core's side:
//   1. list() answers { ok: true, items } (or { ok: false, reason }), not an array: the hub read every answer as "no
//      items", so each list() (the one made when the hub subscribes) wiped the ROM rows.
//   2. The bridge is looked up once: found, it was kept for good. The Collector publishes a new bridge each time it loads
//      (its update through Decky reloads it alone) and withdraws the old one, whose store no event feeds any more: Core
//      kept listening to the dead one and never saw another ROM download. The hub now follows the global: a different
//      bridge (or none) is dropped and the new one subscribed, on the bridge's ready event at once and on every look.
//   3. romId is a number on the bridge (positive safe integer; anything else answers bad_request): the hub sent the string
//      it keeps, so Pause, Resume and Cancel never worked.
//   4. finishedAt is an ISO-8601 string: read as a number it was always null (Completed's order lost).
//   5. A delivery from subscribe is built from The Collector's frontend store, which holds only what its events fed since it
//      loaded; finished downloads the backend queue still lists (after a Steam UI reload) are kept from the last list().
export const COLLECTOR_DOWNLOADS_READY_EVENT = "eternal_collector_downloads_ready";
export function finishedAtOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value !== "string" || !value || value.length > 40) return null;
  const at = Date.parse(value);
  return Number.isFinite(at) && at > 0 ? at : null;
}
// The items of a list() answer: { ok: true, items } (the bridge), or a bare array (older test doubles); else undefined
// (a failure answer, which leaves the rows as they are).
export function listItems(answer: unknown): unknown[] | undefined {
  if (Array.isArray(answer)) return answer;
  if (answer && typeof answer === "object" && (answer as any).ok === true && Array.isArray((answer as any).items)) return (answer as any).items;
  return undefined;
}
// The bridge's romId: the number it was given as (a positive safe integer); undefined for anything else.
export function bridgeRomId(romId: string | number): number | undefined {
  const id = typeof romId === "number" ? romId : /^\d{1,16}$/.test(String(romId)) ? Number(romId) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}
// A subscribe delivery merged with the last list(): what the delivery has wins; a finished (done or failed) ROM only the
// list knows stays, so Completed does not empty itself when a new download starts. Pure.
export function mergeRomItems(delivered: RomDownload[], listed: RomDownload[]): RomDownload[] {
  const seen = new Set(delivered.map(rom => rom.romId));
  return [...delivered, ...listed.filter(rom => !seen.has(rom.romId) && (rom.state === "done" || rom.state === "failed"))];
}

// Steam's active download from its overview, or undefined when nothing downloads (the avatar ring's own reading, kept
// here so the hub needs no import). Updating = patching, staging or committing after the bytes. Pure.
const IDLE = /^(none|stopped|stopping|complete|completed|done)$/i;
export function steamActiveFrom(overview: any): SteamActive | undefined {
  if (!overview) return undefined;
  const appid = num(overview.update_appid ?? overview.appid);
  if (!appid) return undefined;
  const state = typeof overview.update_state === "string" ? overview.update_state.trim() : "";
  if (state && IDLE.test(state)) return undefined;
  const paused = overview.paused === true || overview.update_is_paused === true;
  const bytes = num(overview.update_bytes_downloaded ?? overview.bytes_downloaded) ?? 0, total = num(overview.update_bytes_to_download ?? overview.bytes_to_download) ?? 0;
  const parts: Array<[unknown, unknown]> = [[bytes, total], [overview.update_bytes_processed, overview.update_bytes_to_process], [overview.update_bytes_staged, overview.update_bytes_to_stage]];
  let done = 0, all = 0;
  for (const [a, b] of parts) { const d = num(a), t = num(b); if (t !== undefined && t > 0 && d !== undefined) { done += Math.min(d, t); all += t; } }
  const overall = num(overview.overall_percent_complete);
  const percent = overall !== undefined && overall >= 0 && overall <= 100 ? overall : all > 0 ? (done / all) * 100 : undefined;
  if (percent === undefined) return undefined;
  const bytesDone = total > 0 && bytes >= total;
  return {
    appid, state: paused ? "paused" : bytesDone || /patch|stag|commit|verif|prealloc/i.test(state) ? "updating" : "downloading",
    bytes, total, percent: Math.max(0, Math.min(100, percent)), paused,
    networkBps: num(overview.update_network_bytes_per_second) ?? null, peakBps: num(overview.update_peak_network_bytes_per_second) ?? null,
    diskBps: num(overview.update_disc_bytes_per_second) ?? null, secondsLeft: num(overview.update_seconds_remaining) ?? null,
  };
}

// The item the hero card shows: Steam's active download, else the first active ROM, else the first paused one. Pure.
export type HeroItem = { kind: "steam"; steam: SteamActive } | { kind: "rom"; rom: RomDownload };
export function heroItem(steam: SteamActive | undefined, roms: RomDownload[]): HeroItem | undefined {
  if (steam) return { kind: "steam", steam };
  const rom = roms.find(item => item.state === "active") ?? roms.find(item => item.state === "paused");
  return rom ? { kind: "rom", rom } : undefined;
}

// One progress value for Steam and every active ROM together: done bytes over all bytes (Steam's own percent stands in
// for its bytes when it has no total). active: anything is downloading (a paused download alone is not). Pure.
export function combinedProgress(steam: SteamActive | undefined, roms: RomDownload[]): { active: boolean; fraction: number } {
  let done = 0, total = 0, active = false;
  if (steam && !steam.paused) {
    active = true;
    if (steam.total > 0) { done += Math.min(steam.bytes, steam.total); total += steam.total; }
    else { done += steam.percent; total += 100; }
  }
  for (const rom of roms) {
    if (rom.state !== "active") continue;
    active = true;
    if (rom.total > 0) { done += Math.min(rom.bytes, rom.total); total += rom.total; }
  }
  const fraction = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  return { active, fraction: Math.round(fraction * 1000) / 1000 };
}

// Groups for the lists (Steam's own rows stay Steam's): active, queued (queued and paused) and completed (done and
// failed, newest first). Pure.
export function romGroups(roms: RomDownload[]): { active: RomDownload[]; queued: RomDownload[]; done: RomDownload[] } {
  return {
    active: roms.filter(rom => rom.state === "active"),
    queued: roms.filter(rom => rom.state === "queued" || rom.state === "paused"),
    done: roms.filter(rom => rom.state === "done" || rom.state === "failed").sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0)),
  };
}

// "1.2 GB" (binary units, one decimal from GB up). Pure.
export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = Math.max(0, Number(bytes) || 0), unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return `${unit >= 3 || (unit > 0 && value < 10) ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}
export function formatRate(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps) || bps < 0) return "—";
  const bits = bps * 8;
  return bits >= 1e9 ? `${(bits / 1e9).toFixed(1)} Gbps` : bits >= 1e6 ? `${(bits / 1e6).toFixed(1)} Mbps` : `${Math.round(bits / 1e3)} Kbps`;
}
export function formatEta(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return "";
  const s = Math.round(seconds), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : m ? `${m} min` : `${s} s`;
}

// The published value's throttle: a change is written at once when the last write is PROGRESS_MIN_GAP_MS old, else at
// the end of that gap (the latest value). justCompleted is stamped when active goes from true to false. Pure but for
// the host it writes to and the timers it is given.
export function createProgressPublisher(host: any, now: () => number = () => Date.now(), timers: { set: (run: () => void, ms: number) => any; clear: (handle: any) => void } = { set: (run, ms) => setTimeout(run, ms), clear: handle => clearTimeout(handle) }) {
  let last: ProgressValue | undefined, lastAt = -Infinity, pending: ProgressValue | undefined, timer: any, justCompleted: number | undefined;
  const write = (value: ProgressValue) => {
    lastAt = now(); last = value; pending = undefined;
    try { host[CORE_DOWNLOAD_PROGRESS_KEY] = Object.freeze({ ...value }); } catch { /* Read-only host. */ }
  };
  const same = (a: ProgressValue | undefined, b: ProgressValue) => !!a && a.active === b.active && a.fraction === b.fraction && a.justCompleted === b.justCompleted;
  return {
    publish(next: { active: boolean; fraction: number }) {
      const base = last ?? pending;
      if (base?.active && !next.active) justCompleted = now();
      const value: ProgressValue = { active: next.active, fraction: next.fraction, ...(justCompleted !== undefined ? { justCompleted } : {}) };
      if (same(pending ?? last, value)) return;
      const wait = PROGRESS_MIN_GAP_MS - (now() - lastAt);
      if (wait <= 0) { if (timer !== undefined) { timers.clear(timer); timer = undefined; } write(value); return; }
      pending = value;
      if (timer === undefined) timer = timers.set(() => { timer = undefined; if (pending) write(pending); }, wait);
    },
    value: () => last,
    stop() { if (timer !== undefined) timers.clear(timer); timer = undefined; },
  };
}

// ---- Live glue ----

type Listener = (snapshot: DownloadsSnapshot) => void;
export type DownloadsHub = { snapshot: () => DownloadsSnapshot; subscribe: (listener: Listener) => () => void; bridge: () => CollectorDownloadsBridge | undefined; stop: () => void;
  // 3.4.27 (AV10): Clear on ROM Completed: the bridge clears, the kept list() items go and the queue is read again.
  clearCompleted: () => Promise<boolean> };
let current: DownloadsHub | undefined;
// 3.4.27 (AS5): Steam's download items as last seen (queued, active, completed), for the Downloads headline.
let steamItems3427: any[] = [];
export const steamDownloadItems3427 = (): any[] => steamItems3427;
export const downloadsHub = () => current;

// Installs the hub on `host` (Steam's window): one overview and one items registration, the bridge looked up on every
// pass of `bridgeLookMs` until found (The Collector may load after Core) and subscribed once.
export function installDownloadsHub(host: any = globalThis as any, bridgeLookMs = 5000): DownloadsHub {
  current?.stop();
  const listeners = new Set<Listener>();
  const publisher = createProgressPublisher(host);
  let steam: SteamActive | undefined, roms: RomDownload[] = [], launch: boolean | undefined, items: any[] = [], samples: number[] = [];
  let bridge: CollectorDownloadsBridge | undefined, unsubscribeBridge: (() => void) | undefined, stopped = false;
  const snapshot = (): DownloadsSnapshot => ({ steam, roms, bridge: !!bridge, launchOnComplete: launch, samples });
  const emit = () => {
    publisher.publish(combinedProgress(steam, roms));
    const snap = snapshot();
    for (const listener of Array.from(listeners)) { try { listener(snap); } catch { /* Next. */ } }
  };
  const readLaunch = () => {
    const active = steam ? items.find((item: any) => num(item?.appid) === steam!.appid) : undefined;
    launch = active ? active.launch_on_completion === true || active.bLaunchOnCompletion === true : undefined;
  };
  const sample = () => {
    const hero = heroItem(steam, roms);
    const rate = hero?.kind === "steam" ? hero.steam.networkBps : hero?.kind === "rom" ? hero.rom.speedBps : null;
    samples = hero ? [...samples, Math.max(0, rate ?? 0)].slice(-GRAPH_SAMPLES) : [];
  };
  const registrations: Array<{ unregister?: () => void }> = [];
  try {
    const downloads = host?.SteamClient?.Downloads;
    const overview = downloads?.RegisterForDownloadOverview?.((value: any) => { steam = steamActiveFrom(value); readLaunch(); sample(); emit(); });
    if (overview) registrations.push(overview);
    const list = downloads?.RegisterForDownloadItems?.((_active: unknown, value: unknown) => { items = Array.isArray(value) ? value.slice(0, 400) : []; steamItems3427 = items; readLaunch(); emit(); });
    if (list) registrations.push(list);
  } catch { /* No Steam downloads on this client. */ }
  // 3.4.27 (AV10): the last list()'s items (finished ROMs the Collector's store may not hold).
  let listed: RomDownload[] = [];
  const readBridge = async () => {
    const asked = bridge;
    if (!asked) return;
    let items: unknown[] | undefined;
    try { items = listItems(await Promise.resolve(asked.list())); } catch { items = undefined; }
    if (stopped || asked !== bridge || !items) return;
    listed = normaliseRomItems(items);
    roms = listed;
    sample(); emit();
  };
  const dropBridge = () => {
    try { unsubscribeBridge?.(); } catch { /* Gone with its plugin. */ }
    unsubscribeBridge = undefined; bridge = undefined; listed = [];
    if (roms.length) { roms = []; sample(); emit(); }
  };
  const lookForBridge = () => {
    if (stopped) return;
    const found = collectorDownloadsBridge(host);
    if (found === bridge) return;
    if (bridge) dropBridge();
    if (!found) return;
    bridge = found;
    try {
      const off = found.subscribe(items => {
        if (found !== bridge || stopped) return;
        if (Array.isArray(items)) { roms = mergeRomItems(normaliseRomItems(items), listed); sample(); emit(); } else void readBridge();
      });
      unsubscribeBridge = typeof off === "function" ? off as () => void : undefined;
    } catch { unsubscribeBridge = undefined; }
    void readBridge();
  };
  lookForBridge();
  const look = setInterval(lookForBridge, bridgeLookMs);
  // A Node test run never waits on it (unref exists only there).
  try { (look as any)?.unref?.(); } catch { /* A browser timer id. */ }
  const onReady = () => lookForBridge();
  try { host?.addEventListener?.(COLLECTOR_DOWNLOADS_READY_EVENT, onReady); } catch { /* The interval finds it. */ }
  const hub: DownloadsHub = {
    snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    bridge: () => bridge,
    async clearCompleted() {
      const asked = bridge;
      if (!asked) return false;
      let ok = false;
      try { const answer: any = await Promise.resolve(asked.clearCompleted()); ok = !(answer && answer.ok === false); } catch { ok = false; }
      if (ok && asked === bridge) { listed = []; roms = roms.filter(rom => rom.state !== "done" && rom.state !== "failed"); sample(); emit(); void readBridge(); }
      return ok;
    },
    stop() {
      stopped = true; clearInterval(look); publisher.stop();
      try { host?.removeEventListener?.(COLLECTOR_DOWNLOADS_READY_EVENT, onReady); } catch { /* Gone. */ }
      for (const item of registrations) { try { item?.unregister?.(); } catch { /* Gone. */ } }
      try { unsubscribeBridge?.(); } catch { /* Gone. */ }
      listeners.clear();
      if (current === hub) current = undefined;
    },
  };
  current = hub;
  return hub;
}

// Steam's actions for the hero (pause, resume, launch when done) and the bridge's for a ROM; each answers whether it
// was sent. A bridge failure ({ ok: false, reason }) answers false.
export async function bridgeAction(bridge: CollectorDownloadsBridge | undefined, action: "pause" | "resume" | "cancel", romId: string | number): Promise<boolean> {
  const id = bridgeRomId(romId);
  if (!bridge || id === undefined) return false;
  try { const answer: any = await Promise.resolve(bridge[action](id)); return !(answer && answer.ok === false); } catch { return false; }
}
export function steamPause(host: any, appid: number, pause: boolean): boolean {
  const downloads = host?.SteamClient?.Downloads;
  try {
    if (pause && typeof downloads?.PauseAppUpdate === "function") { downloads.PauseAppUpdate(appid); return true; }
    if (!pause && typeof downloads?.ResumeAppUpdate === "function") { downloads.ResumeAppUpdate(appid); return true; }
    if (typeof downloads?.EnableAllDownloads === "function") { downloads.EnableAllDownloads(!pause); return true; }
  } catch { /* Not sent. */ }
  return false;
}
export function steamLaunchOnComplete(host: any, appid: number, on: boolean): boolean {
  try { const set = host?.SteamClient?.Downloads?.SetLaunchOnUpdateComplete; if (typeof set !== "function") return false; set(appid, on); return true; } catch { return false; }
}
