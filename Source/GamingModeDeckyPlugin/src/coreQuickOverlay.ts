// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md): the performance overlay levels of Quick Access > Core, drawn by
// Steam's own performance monitor (no download, no administrator rights). The agent keeps the level the user chose
// (POST /core/quick {overlay}, relay core_quick_set); only Big Picture can switch Steam's monitor, so the panel applies
// the level here after the agent answered, and reports a level changed in Steam's own settings back with watchOverlayLevel.
//   off      monitor off
//   fps      Steam's "FPS only" (detail 1)
//   compact  "FPS, CPU and GPU" (detail 3; detail 2, "FPS and graph", also reads as compact)
//   full     "Full details" (detail 4)
// No UI here: the panel (the dash job's QAM Core view) calls these.
import { steamPerformanceMonitor, type MonitorDetail, type SteamMonitorWindow } from "./quickSettings/steamPerformanceMonitor";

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
export function readOverlayLevel(target?: SteamMonitorWindow): OverlayLevel | null {
  const steam = host(target);
  const monitor = steam ? steamPerformanceMonitor(steam) : null;
  return overlayLevelOf(monitor?.read());
}

/** Switches Steam's monitor to the level; true once Steam reads back that level. Never throws. */
export async function applyOverlayLevel(level: OverlayLevel, target?: SteamMonitorWindow): Promise<boolean> {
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
