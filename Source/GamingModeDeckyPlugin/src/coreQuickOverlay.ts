// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md): the performance overlay levels of Quick Access > Core, drawn by
// Steam's own performance monitor (no download, no administrator rights). The agent keeps the level the user chose
// (POST /core/quick {overlay}, relay core_quick_set); only Big Picture can switch Steam's monitor, so the panel applies
// the level here after the agent answered, and reports a level changed in Steam's own settings back with watchOverlayLevel.
//   off      monitor off
//   fps      Steam's "FPS only" (detail 1)
//   compact  "FPS, CPU and GPU" (detail 3; detail 2, "FPS and graph", also reads as compact)
//   full     "Full details" (detail 4)
// No UI here: the panel (the dash job's QAM Core view) calls these.
// 3.5.3 (core3503Perf.ts): Core draws its own overlay. applyOverlayLevel / readOverlayLevel now go to the drawer the user
// chose (Quick Access > Performance > Drawn by): Core's overlay (default; the agent's HUD through the driver
// livePerformanceRuntime.ts registers, Steam's monitor held off) or Steam's monitor (the 3.4.8 path, kept as
// applySteamOverlayLevel / readSteamOverlayLevel, Core's overlay turned off). Never both at once.
import { steamPerformanceMonitor, type MonitorDetail, type SteamMonitorWindow } from "./quickSettings/steamPerformanceMonitor";
import { DEFAULT_OVERLAY_LOOK, LSFG_WATCH_MS, lsfgPill, overlayLookOf, type OverlayLook } from "./core3506";
import { coreOverlayDriver, hudMatches, hudOptionsFor, isOverlayCorner, isOverlaySource, levelOfHud, PERFORMANCE_SOURCE_KEY, storedSourceValue, type OverlayCorner, type OverlaySource } from "./core3503Perf";

export type OverlayLevel = "off" | "fps" | "compact" | "full";
export const OVERLAY_LEVELS: readonly OverlayLevel[] = ["off", "fps", "compact", "full"];

export function isOverlayLevel(value: unknown): value is OverlayLevel {
  return typeof value === "string" && (OVERLAY_LEVELS as readonly string[]).includes(value);
}

export function overlayLevelOf(state: { corner: number; detail: number } | null | undefined): OverlayLevel | null {
  if (!state) return null;
  if (state.corner === 0) return "off";
  return state.detail <= 1 ? "fps" : state.detail >= 4 ? "full" : "compact";
}

export function monitorFor(level: OverlayLevel): { enabled: boolean; detail?: MonitorDetail } {
  switch (level) {
    case "fps": return { enabled: true, detail: 1 };
    case "compact": return { enabled: true, detail: 3 };
    case "full": return { enabled: true, detail: 4 };
    default: return { enabled: false };
  }
}

function host(target?: SteamMonitorWindow): SteamMonitorWindow | undefined {
  return target ?? (typeof window === "undefined" ? undefined : window as unknown as SteamMonitorWindow);
}

/** The level Steam's monitor shows now; null where this Steam has no monitor to drive. */
export function readSteamOverlayLevel(target?: SteamMonitorWindow): OverlayLevel | null {
  const steam = host(target);
  const monitor = steam ? steamPerformanceMonitor(steam) : null;
  return overlayLevelOf(monitor?.read());
}

/** Switches Steam's monitor to the level; true once Steam reads back that level. Never throws. */
export async function applySteamOverlayLevel(level: OverlayLevel, target?: SteamMonitorWindow): Promise<boolean> {
  const steam = host(target);
  const monitor = steam && isOverlayLevel(level) ? steamPerformanceMonitor(steam) : null;
  if (!monitor) return false;
  try {
    const want = monitorFor(level);
    if (want.enabled && want.detail) {
      await monitor.enableOverlay();
      await monitor.setDetail(want.detail);
    }
    await monitor.setEnabled(want.enabled);
    return overlayLevelOf(monitor.read()) === level;
  } catch {
    return false;
  }
}

/** Calls back with the new level when it changes in Steam's own settings. Returns the unsubscribe function. */
export function watchOverlayLevel(listener: (level: OverlayLevel) => void, target?: SteamMonitorWindow): () => void {
  const steam = host(target);
  const monitor = steam ? steamPerformanceMonitor(steam) : null;
  if (!monitor) return () => {};
  let last = overlayLevelOf(monitor.read());
  return monitor.subscribe(() => {
    const now = overlayLevelOf(monitor.read());
    if (now && now !== last) { last = now; listener(now); }
  });
}

// ---- 3.5.3: who draws it (the agent's /core/quick overlay.source and overlay.corner, remembered from its answers) ----
// 3.5.6: and the top-edge strip's position and surface (core3506.ts OverlayLook), and the running game's LSFG pill.
let chosen: { source: OverlaySource; corner: OverlayCorner; look: OverlayLook } | null = null;
let lsfgNow = "";
function store(target?: SteamMonitorWindow): { getItem?(key: string): string | null; setItem?(key: string, value: string): void } | undefined {
  try { return (host(target) as any)?.localStorage; } catch { return undefined; }
}
/** Keeps the drawer and corner of the agent's answer (and mirrors the drawer into the key the HUD runtime reads at start). */
export function rememberOverlay(choice: { source?: unknown; corner?: unknown; align?: unknown; surface?: unknown } | null | undefined, target?: SteamMonitorWindow) {
  if (!choice) return;
  const source = isOverlaySource(choice.source) ? choice.source : chosen?.source ?? "core";
  const corner = isOverlayCorner(choice.corner) ? choice.corner : chosen?.corner ?? "top-left";
  chosen = { source, corner, look: overlayLookOf(choice, chosen?.look ?? DEFAULT_OVERLAY_LOOK) };
  try { store(target)?.setItem?.(PERFORMANCE_SOURCE_KEY, storedSourceValue(source)); } catch { /* This session keeps the choice. */ }
}
export function overlaySource(target?: SteamMonitorWindow): OverlaySource {
  if (chosen) return chosen.source;
  try { return store(target)?.getItem?.(PERFORMANCE_SOURCE_KEY) === "steam" ? "steam" : "core"; } catch { return "core"; }
}
export const overlayCorner = (): OverlayCorner => chosen?.corner ?? "top-left";
export const overlayLook = (): OverlayLook & { lsfg: string } => ({ ...(chosen?.look ?? DEFAULT_OVERLAY_LOOK), lsfg: lsfgNow });
// Only an agent that reports the strip's alignment is sent the look (an agent before 3.5.6 refuses unknown fields).
function lookFor(driver: { read(): { align?: unknown } | null } | undefined): (OverlayLook & { lsfg: string }) | undefined {
  try { return driver?.read()?.align !== undefined ? overlayLook() : undefined; } catch { return undefined; }
}

/** The level the chosen drawer shows now; null when it cannot tell. */
export function readOverlayLevel(target?: SteamMonitorWindow): OverlayLevel | null {
  if (overlaySource(target) === "steam") return readSteamOverlayLevel(target);
  try { return levelOfHud(coreOverlayDriver()?.read()); } catch { return null; }
}

/** Shows the level with the chosen drawer (and corner); the other drawer is turned off first. True once confirmed. Never throws. */
export async function applyOverlayLevel(level: OverlayLevel, target?: SteamMonitorWindow, choice?: { source?: OverlaySource; corner?: OverlayCorner }): Promise<boolean> {
  if (!isOverlayLevel(level)) return false;
  const source = choice?.source ?? overlaySource(target), corner = choice?.corner ?? overlayCorner();
  const driver = coreOverlayDriver();
  if (source === "steam") {
    try { if (driver && levelOfHud(driver.read()) !== "off") await driver.change({ ...hudOptionsFor("off", corner) }); } catch { /* Steam's monitor below. */ }
    try { await driver?.releaseSteam(); } catch { /* Steam's own setting below. */ }
    return applySteamOverlayLevel(level, target);
  }
  if (!driver) return false;
  try {
    if (level !== "off") {
      try { await driver.holdSteam(); } catch { /* No monitor in this Steam: nothing to hold. */ }
      if (readSteamOverlayLevel(target) !== null && readSteamOverlayLevel(target) !== "off") await applySteamOverlayLevel("off", target);
    }
    // 3.5.5 (item 3): the HUD's state read fresh first: a remembered "already at this level" (the controller re-reads the
    // agent only while the overlay is on) must not skip the change the agent never received.
    try { await driver.refresh(); } catch { /* As last read. */ }
    const look = lookFor(driver);
    if (hudMatches(driver.read(), level, corner, look)) return true;
    return await driver.change(hudOptionsFor(level, corner, look));
  } catch { return false; }
}

/** After an agent answer: remember the drawer and corner, and bring the drawer to the answer's level when it differs. */
export async function syncOverlay(answer: { level?: unknown; source?: unknown; corner?: unknown; align?: unknown; surface?: unknown } | null | undefined, target?: SteamMonitorWindow): Promise<boolean> {
  if (!answer || !isOverlayLevel(answer.level)) return false;
  rememberOverlay(answer, target);
  const level = answer.level as OverlayLevel;
  if (overlaySource(target) === "core") {
    const driver = coreOverlayDriver();
    try { if (driver && hudMatches(driver.read(), level, overlayCorner(), lookFor(driver))) return true; } catch { /* Apply below. */ }
  } else {
    let hudOff = true;
    try { const now = levelOfHud(coreOverlayDriver()?.read()); hudOff = now === null || now === "off"; } catch { hudOff = true; }
    if (hudOff && readSteamOverlayLevel(target) === level) return true;
  }
  return applyOverlayLevel(level, target);
}

// ---- 3.5.6: the LSFG pill follows the running game's own Lossless Scaling profile ----
// Every LSFG_WATCH_MS the running game's id is read (a property, no call); when it changed, the backend says which
// multiplier the game's profile turns on ("2x", or ""), and Core's overlay, when it is up and Core draws it, gets the pill.
let lsfgRecheck: (() => void) | null = null;
export function watchOverlayLsfg(deps: { runningApp: () => number; lsfg: (appId: number) => Promise<unknown>; every?: (run: () => void, ms: number) => () => void }): () => void {
  let lastApp = -1, alive = true;
  const check = async () => {
    let app = 0;
    try { app = Number(deps.runningApp()) || 0; } catch { app = 0; }
    if (app === lastApp) return;
    lastApp = app;
    let pill = "";
    if (app > 0) { try { const answer: any = await deps.lsfg(app); pill = lsfgPill(answer?.lsfg); } catch { pill = ""; } }
    if (!alive || pill === lsfgNow) return;
    lsfgNow = pill;
    if (overlaySource() !== "core") return;
    const driver = coreOverlayDriver();
    try { const level = levelOfHud(driver?.read()); const look = lookFor(driver); if (driver && look && level && level !== "off") await driver.change({ ...hudOptionsFor(level, overlayCorner(), look) }); } catch { /* The next game start. */ }
  };
  const every = deps.every ?? ((run, ms) => { const timer = setInterval(run, ms); return () => clearInterval(timer); });
  lsfgRecheck = () => { lastApp = -1; void check(); }; // 3.5.7: an in-game Lossless Scaling change
  const stop = every(() => { void check(); }, LSFG_WATCH_MS);
  void check();
  return () => { alive = false; lsfgRecheck = null; stop(); };
}
export const overlayLsfgNow = () => lsfgNow;
// 3.5.7 (Core3507Lsfg.tsx): the pill follows an in-game change at once (the watcher otherwise asks only when the game changes).
export function recheckOverlayLsfg(): void { try { lsfgRecheck?.(); } catch { /* The next game start. */ } }
