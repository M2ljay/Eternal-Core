// Eternal Core 3.5.1 (Mark V, one toast system): the one way a toast reaches Core's toast window. Steam's notifications
// (coreNotify.ts, through coreFoldRuntime.ts) and Core's own (RetroAchievements unlocks, coreRaToasts.ts) both pass here:
// the payload is decorated (coreToastStyle.ts: tone, rarity tier, kicker), sent to the backend (core_notify_emit, which
// queues it for quick_settings/helper/core_toast.ps1), and when the window answers that it shows it, Core's chime plays
// (coreChimes.ts) unless the sounds are off or Do Not Disturb is on. When Core does not draw toasts right now (turned off,
// or standing down for the standalone plugin), a toast of Core's own falls back to Steam's toaster, so it is never lost.
// Pure apart from the dependencies it is handed: tests/core3501-toasts.test.mjs.

import { chimeFor, decorateToast, wantsAutoShot, type DecorateContext } from "./coreToastStyle";
import type { ChimeName } from "./coreToastStyle";

export type ToastSendDeps = {
  call: (method: string, payload: Record<string, any>) => Promise<any>;
  // Whether Core draws toasts now (on, not standing down, its hook installed).
  active: () => boolean;
  sounds: () => boolean;
  quiet: () => boolean;
  locale: () => string;
  // The side a Steam panel covers now ("left" the Steam menu, "right" Quick Access): the window keeps clear of it.
  side?: () => "left" | "right" | "";
  steamRarity?: DecorateContext["steamRarity"];
  chime?: (name: ChimeName | undefined) => void;
  // Steam's toaster, for a toast of Core's own while Core does not draw toasts.
  fallback?: (toast: { title: string; body: string }) => void;
  autoShot?: { enabled: () => boolean; take: (payload: Record<string, any>) => void };
  log?: (line: string) => void;
};

export type ToastSendResult = "shown" | "hidden" | "fallback" | "failed";

export async function sendCoreToast(payload: Record<string, any>, deps: ToastSendDeps, own = false): Promise<ToastSendResult> {
  let item: Record<string, any>;
  try { item = decorateToast(payload, { locale: deps.locale(), steamRarity: deps.steamRarity }); } catch { item = { ...payload }; }
  let active = false;
  try { active = deps.active(); } catch { active = false; }
  if (!active && !item.preview) {
    if (own && deps.fallback) {
      try { deps.fallback({ title: String(item.title ?? "Core"), body: [item.kicker, item.body].filter(Boolean).join(" · ") }); return "fallback"; } catch { return "failed"; }
    }
    return "hidden";
  }
  let side: "left" | "right" | "" = "";
  try { side = deps.side?.() ?? ""; } catch { side = ""; }
  let answer: any;
  try { answer = await deps.call("core_notify_emit", { ...item, avoid: side }); } catch { return "failed"; }
  if (answer?.shown !== true) return "hidden";
  let audible = false;
  try { audible = deps.sounds() && !deps.quiet(); } catch { audible = false; }
  if (audible) { try { deps.chime?.(chimeFor(item)); } catch { /* A toast without its chime. */ } }
  try { if (deps.autoShot && wantsAutoShot(item, deps.autoShot.enabled())) deps.autoShot.take(item); } catch { /* Never breaks a toast. */ }
  return "shown";
}
