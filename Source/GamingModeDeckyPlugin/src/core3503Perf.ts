// Eternal Core 3.5.3 (docs/eternal/CORE-UI.md "3.5.3 Core performance overlay", docs/eternal/QUICK-SETTINGS.md): Core
// draws its own performance overlay. The 3.5.2 in-game tour proved Steam draws its performance monitor natively (no HTML
// element in any overlay document), so Core cannot restyle it; the agent's HUD (a click-through, non-activating, topmost
// layered window, LivePerformanceHud.cs) now draws the same levels in Core's look (LivePerformanceCoreLook.cs).
// This file is the pure half the plugin needs: corners and sources as the agent's /core/quick carries them, the HUD
// options for a level, the words of the two new controls, the Warp check, the driver the runtime registers, and the
// in-game pass's verdict (perfOverlay3503). No Steam, Decky or agent call here.
import type { OverlayCorner, OverlayLevel, OverlaySource } from "./coreQuickPanel";
export { OVERLAY_CORNERS, OVERLAY_SOURCES, isOverlayCorner, isOverlaySource } from "./coreQuickPanel";
import { perfOverlay3504Note, type FrameAccess } from "./core3504";
import { lsfgPill, type OverlayAlign, type OverlayLook, type OverlaySurface } from "./core3506";
export type { OverlayCorner, OverlaySource } from "./coreQuickPanel";

// The browser-store key the upstream HUD runtime already reads at start ("steam": leave Steam's monitor alone).
// Same text as quickSettings/livePerformanceRuntime.ts PERFORMANCE_SOURCE (a test keeps them equal).
export const PERFORMANCE_SOURCE_KEY = "playhub.performance-monitor.source";
export const storedSourceValue = (source: OverlaySource) => source === "steam" ? "steam" : "live";

// The HUD's corner numbers (1 top left, 3 top right, 4 bottom left, 6 bottom right; 2 and 5 are the older centres).
export function cornerNumber(corner: OverlayCorner): 1 | 3 | 4 | 6 {
  return corner === "top-right" ? 3 : corner === "bottom-left" ? 4 : corner === "bottom-right" ? 6 : 1;
}
export function cornerOf(number: unknown): OverlayCorner {
  return number === 3 ? "top-right" : number === 4 || number === 5 ? "bottom-left" : number === 6 ? "bottom-right" : "top-left";
}
// The HUD's detail for a level: FPS 1, Compact 3 (FPS, CPU %, GPU %, temperatures), Full 4 (adds the frame-time graph,
// clocks, VRAM, RAM, power).
export function detailFor(level: OverlayLevel): 1 | 3 | 4 | null {
  return level === "fps" ? 1 : level === "compact" ? 3 : level === "full" ? 4 : null;
}
export function levelOfHud(state: { enabled?: unknown; detail?: unknown } | null | undefined): OverlayLevel | null {
  if (!state || typeof state.enabled !== "boolean") return null;
  if (!state.enabled) return "off";
  const detail = Number(state.detail);
  return detail <= 1 ? "fps" : detail >= 4 ? "full" : "compact";
}
// 3.5.6 (core3506.ts): the top-edge strip's place and surface, and the running game's LSFG pill ("" clears it).
export type HudOptions = { enabled: boolean; detail?: 1 | 3 | 4; corner: 1 | 3 | 4 | 6; align?: OverlayAlign; surface?: OverlaySurface; lsfg?: string };
export function hudOptionsFor(level: OverlayLevel, corner: OverlayCorner, look?: Partial<OverlayLook> & { lsfg?: string }): HudOptions {
  const detail = detailFor(level);
  const extra = { ...(look?.align ? { align: look.align } : {}), ...(look?.surface ? { surface: look.surface } : {}), ...(typeof look?.lsfg === "string" ? { lsfg: look.lsfg } : {}) };
  return detail ? { enabled: true, detail, corner: cornerNumber(corner), ...extra } : { enabled: false, corner: cornerNumber(corner), ...extra };
}
// Does the HUD already show this level in this corner (so a sync needs no change)? 3.5.6: and with this look and pill,
// when the agent reports them (an agent before the strip reports neither and is not asked).
export function hudMatches(state: { enabled?: unknown; detail?: unknown; corner?: unknown; align?: unknown; surface?: unknown; lsfg?: unknown } | null | undefined, level: OverlayLevel, corner: OverlayCorner, look?: Partial<OverlayLook> & { lsfg?: string }): boolean {
  const now = levelOfHud(state);
  if (now === null) return false;
  if (level === "off") return now === "off";
  if (now !== level || cornerOf(state!.corner) !== corner) return false;
  if (look && state!.align !== undefined) {
    if (look.align && state!.align !== look.align) return false;
    if (look.surface && state!.surface !== look.surface) return false;
    if (typeof look.lsfg === "string" && (lsfgPill(state!.lsfg) || "") !== look.lsfg) return false;
  }
  return true;
}

// ---- what the overlay window shows now (the agent's GET /session/live-performance "hud", 3.5.3) ----
export type CoreOverlayHud = { visible: boolean; level: OverlayLevel | null; rect: [number, number, number, number] | null; sensors: string[]; captureExcluded: boolean; stage: string };
const LEVELS = ["off", "fps", "compact", "full"];
export function parseHud(raw: unknown): CoreOverlayHud | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const rect = Array.isArray(value.rect) && value.rect.length === 4 && value.rect.every(n => Number.isInteger(n) && Math.abs(n as number) < 1e6)
    ? value.rect as [number, number, number, number] : null;
  const sensors = Array.isArray(value.sensors) ? value.sensors.filter((s): s is string => typeof s === "string" && /^[a-z-]{2,16}$/.test(s)).slice(0, 16) : [];
  return {
    visible: value.visible === true,
    level: typeof value.level === "string" && LEVELS.includes(value.level) ? value.level as OverlayLevel : null,
    rect, sensors, captureExcluded: value.captureExcluded === true,
    stage: typeof value.stage === "string" ? value.stage.slice(0, 24) : "",
  };
}

// ---- the driver: livePerformanceRuntime.ts registers the agent HUD's controller at install, under a global symbol (the
// runtime imports nothing new, so its strict-dependency tests stay as they are) ----
export const CORE_OVERLAY_DRIVER_KEY = Symbol.for("core.performanceOverlay.driver.v1");
// 3.5.4 (item 3, core3504.ts): frameAccess, where the frame counter's permission stands; frameAccessStamp, the marker's
// time while a sign-out is pending (the one-time toast keys on it).
export type CoreOverlayDriverState = { enabled: boolean; detail: number; corner: number; status?: string; hud?: unknown; frameAccess?: unknown; frameAccessStamp?: unknown;
  align?: unknown; surface?: unknown; lsfg?: unknown };
export type CoreOverlayDriver = {
  read(): CoreOverlayDriverState | null;
  change(options: HudOptions): Promise<boolean>;
  refresh(): Promise<void>;
  holdSteam(): Promise<void>;
  releaseSteam(): Promise<void>;
};
const slot = () => globalThis as unknown as Record<symbol, CoreOverlayDriver | undefined>;
export function setCoreOverlayDriver(next: CoreOverlayDriver | undefined): () => void {
  slot()[CORE_OVERLAY_DRIVER_KEY] = next;
  return () => { if (slot()[CORE_OVERLAY_DRIVER_KEY] === next) delete slot()[CORE_OVERLAY_DRIVER_KEY]; };
}
export const coreOverlayDriver = (): CoreOverlayDriver | undefined => slot()[CORE_OVERLAY_DRIVER_KEY];

// ---- hidden during Warp (Core's launch screen, coreLaunchScreen.ts LAUNCH_ROOT_ID) ----
// The agent already hides the overlay whenever the game is not the foreground window (Big Picture, Warp, Launch Curtain)
// and while the Steam menu or Quick Access is open (the runtime's `suspended`); this adds Warp's own root, so the
// overlay never flashes over the launch screen's last frames.
export const CORE_LAUNCH_ROOT_ID = "core-launch-screen";
export function warpShowing(doc: { getElementById?(id: string): unknown } | null | undefined): boolean {
  try { return !!doc?.getElementById?.(CORE_LAUNCH_ROOT_ID); } catch { return false; }
}

// ---- the two new controls (Quick Access > Performance: the corner and who draws it), Core's 12 languages ----
export type PerfWords = { corner: string; source: string; core: string; steam: string; corners: Record<OverlayCorner, string> };
const ARROWS: Record<OverlayCorner, string> = { "top-left": "↖", "top-right": "↗", "bottom-left": "↙", "bottom-right": "↘" };
const WORDS: Record<string, [string, string]> = {
  en: ["Corner", "Drawn by"], it: ["Angolo", "Disegnato da"], es: ["Esquina", "Dibujado por"], fr: ["Coin", "Affiché par"],
  de: ["Ecke", "Angezeigt von"], pt: ["Canto", "Desenhado por"], uk: ["Кут", "Показує"], ru: ["Угол", "Показывает"],
  zh: ["角落", "显示方"], ja: ["位置", "表示元"], ko: ["모서리", "표시 방식"], hi: ["कोना", "दिखाने वाला"],
};
export const perfLanguages = Object.keys(WORDS);
export function perfWords(locale: string): PerfWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const [corner, source] = WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
  return { corner, source, core: "Core", steam: "Steam", corners: { ...ARROWS } };
}

// ---- the in-game pass (coreUiTour.ts page ingame-perf-overlay, check perfOverlay3503) ----
export type PerfOverlay3503Seen = { source: OverlaySource; level: OverlayLevel; applied: boolean; status: string; hud: CoreOverlayHud | null; frameAccess?: FrameAccess };
export function perfOverlay3503Verdict(seen: PerfOverlay3503Seen | undefined): { ok: boolean; line: string } {
  if (!seen) return { ok: false, line: "perfOverlay3503: the in-game runtime gave no answer" };
  if (seen.source === "steam") return { ok: true, line: "perfOverlay3503: drawn by Steam (the user chose Steam's monitor); Core's overlay off" };
  const hud = seen.hud;
  const sensors = hud?.sensors.length ? hud.sensors.join(",") : "none";
  const rect = hud?.rect ? `${hud.rect[0]},${hud.rect[1]} ${hud.rect[2]}x${hud.rect[3]}` : "no rect";
  // 3.5.5 (item 3): where the frame counter's permission stands, on every line (the 3.5.4 tour could not tell).
  const tail = `rect ${rect}; sensors ${sensors}${hud?.captureExcluded ? "; excluded from capture" : ""}${seen.frameAccess && seen.frameAccess !== "unknown" ? `; frame access ${seen.frameAccess}` : ""}`;
  if (!seen.applied) return { ok: false, line: `perfOverlay3503: the level was not confirmed (status ${seen.status || "?"}); ${tail}` };
  if (seen.status === "AntiCheat") return { ok: true, line: `perfOverlay3503: hidden, anti-cheat safe mode is on; ${tail}` };
  // 3.5.4 (item 3): frames refused (PermissionDenied): the overlay is up with the sensors and says why in Core's words.
  const refused = perfOverlay3504Note(seen.status, seen.frameAccess ?? "unknown", !!hud?.visible);
  if (refused && hud?.visible && hud.level === seen.level) return { ok: true, line: `perfOverlay3503: Core's overlay up at ${hud.level}; ${refused}; ${tail}` };
  if (refused) return { ok: false, line: `perfOverlay3503: ${refused} (status ${seen.status}, stage ${hud?.stage || "?"}); ${tail}` };
  if (!hud || !hud.visible) return { ok: false, line: `perfOverlay3503: Core's overlay not up (status ${seen.status || "?"}, stage ${hud?.stage || "?"}); ${tail}` };
  if (hud.level !== seen.level) return { ok: false, line: `perfOverlay3503: up at ${hud.level ?? "?"}, asked ${seen.level}; ${tail}` };
  return { ok: true, line: `perfOverlay3503: Core's overlay up at ${hud.level}; ${tail}` };
}
