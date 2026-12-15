// Eternal Core 3.4.5 (Vonn's decision: fold Launch Curtain into Core): Core's launch screen. From the moment Steam starts
// launching a game until the game's window takes over, Big Picture shows Core's screen instead of desktop flashes and
// launcher windows: since 3.4.18 "Warp" (below, "The screen"): Core's starfield, the game's logo (or name) and a crimson
// line that runs while Steam works, with what Steam is doing under it when "Launch steps" is on. B closes it at any time. Settings: Core
// Dashboard > Settings > Look > Launch screen (quick_settings/core_launch_screen.py, carried over once from Launch
// Curtain's own settings).
//
// What it replaces: Launch Curtain 3.0.0 by LoZazaMastro (MIT; THIRD-PARTY-NOTICES.md), whose "Modern (in Steam UI)"
// mode drew its curtain in Big Picture. Kept from Launch Curtain: Steam's GameAction events as the source of the launch
// steps (its TASKMAP, src/launchInfo.ts), the close on B from any controller (src/steamControllerClose.ts, including the
// Steam Controller, which the browser cannot see), a fail-open watchdog so a curtain can never stay up, and handing the
// screen back whenever Steam asks the user something (launch options, an agreement, an error). Not carried: the Classic
// (desktop overlay) mode, per-game artwork editing, Soundbites and the asset downloaders (PlayStation Store, iiDB,
// IGDB, SteamGridDB...): Core uses the game's own Steam library art, which needs no download, no key and no desktop.
//
// The launch ends for this screen when Big Picture loses the foreground to the game (plus the exit delay), when the
// game stops, when Steam cancels or asks something, on the timeout when the user set one, and at the latest after
// FAIL_OPEN_MS. Core stands down while the standalone Launch Curtain plugin is still loaded (launchCurtainRunning).
// 3.5.2 (Warp): FAIL_OPEN_MS counts from Steam's last step (longer after a first-run stage, core3502Warp.ts), Steam's
// progress windows stay covered and only a dialog that needs an answer (or an error) takes Warp aside.
//
// Pure apart from installLaunchScreen's DOM (tests hand it fakes): tests/core345fold.test.mjs.

import type { LaunchCopy, LaunchSteps } from "./coreFoldLocale";
import { CORE_FONT_DISPLAY_FAMILY, CORE_FONT_DISPLAY_VAR, CORE_FONTS_STYLE_ID, coreFontsCss } from "./coreFonts";
import { createStarfield, prepareSurface, STARFIELD_MAX_COUNT } from "./coreStarfield";
import { FAMILY_EMBLEMS } from "./coreMarkArt";
import { handoffDelay3428 } from "./core3428Perf"; // 3.4.28 (BB5)
import { launchBeamCss, LAUNCH_BEAM_CLASS, LAUNCH_BEAM_MARKUP } from "./core3507Living"; // 3.5.7 (beaming down)
import { dialogLine, dialogNodeInfo, failOpenAfter, iconShowable, ICON_RETRY_MS, WARP_ICON_MIN_PX, launchDialogVerdict, type DialogInfo, type DialogVerdict } from "./core3502Warp"; // 3.5.2 (Warp)

export type LaunchSettings = { enabled: boolean; launch_info: boolean; timeout_enabled: boolean; timeout_seconds: number; exit_delay_seconds: number; imported_from?: string };
export const DEFAULT_LAUNCH_SETTINGS: LaunchSettings = { enabled: true, launch_info: true, timeout_enabled: false, timeout_seconds: 50, exit_delay_seconds: 3 };
export const FAIL_OPEN_MS = 75_000;
// 3.4.22 (Z30): on Big Picture's document while Steam launches a game (wireLaunchScreen); equal to coreUiStyles.ts
// GAME_LAUNCHING_ATTR (a test keeps them equal).
export const LAUNCHING_ATTRIBUTE = "data-core-game-launching";
// After the game's process runs, the longest the screen waits for Big Picture to lose the foreground.
export const RUNNING_GRACE_MS = 30_000;
// The press that launched the game never closes the screen.
export const CLOSE_IGNORE_MS = 900;

export function normalizeLaunchSettings(raw: any): LaunchSettings {
  const s = raw && typeof raw === "object" ? raw : {};
  const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  return {
    enabled: s.enabled !== false, launch_info: s.launch_info !== false, timeout_enabled: s.timeout_enabled === true,
    timeout_seconds: Math.round(num(s.timeout_seconds, 5, 60, 50)), exit_delay_seconds: Math.round(num(s.exit_delay_seconds, 0, 10, 3) * 2) / 2,
    ...(typeof s.imported_from === "string" && s.imported_from ? { imported_from: s.imported_from } : {}),
  };
}

// Launch Curtain's TASKMAP (Steam's GameAction task names) mapped to Core's words. "hand-back": Steam is asking the user
// something in Big Picture, so the screen steps aside. "" : nothing to show.
const TASKS: Record<string, keyof LaunchSteps | "" | "hand-back"> = {
  Completed: "waitingGame", Done: "waitingGame", None: "", Nothing: "", Cancelled: "", Cancelling: "",
  Starting: "starting", CreatingProcess: "starting", CreatedProcess: "starting", LaunchApp: "starting",
  UpdatingAppTicket: "license", SiteLicenseSeatCheckout: "license", UpdatingDRM: "license",
  VerifyingFiles: "files",
  // 3.5.2 (Warp, Vonn's photo of Red Dead Redemption's first launch: Steam's "Running install script" window): Steam's
  // first-run install scripts in Core's words, shader processing and update checks named; Warp covers each of them.
  RunningInstallScript: "firstRun", ProcessingInstallScript: "firstRun", InstallingRedistributables: "installing",
  CheckShaderDepotManifest: "shaders", ProcessingShaderCache: "shaders", ProcessingShaders: "shaders", PrecachingShaders: "shaders",
  ConnectingToSteam: "starting", RequestingLicense: "license", UpdatingVersion: "checkingUpdates", UpdatingAppInfo: "checkingUpdates", UpdatingUserConfig: "checkingUpdates",
  SynchronizingCloud: "cloud", SynchronizingStats: "stats", SynchronizingControllerConfig: "controller",
  // 3.4.22 (Z36, Vonn: Warp is the launch look, Steam's "This game will use the Official Layout" screen is not wanted):
  // Steam's interstitials step no longer hands the screen back for good; Warp stays up through it (as the controller
  // step) until the game's window shows, the safety timeouts still apply, and B still closes it.
  ShowInterstitials: "controller", WaitingOnUserPrompts: "hand-back", ShowLaunchOption: "hand-back", ShowEula: "hand-back",
  ShowCDKey: "hand-back", ShowGameArgs: "hand-back", ShowVR: "hand-back", Failed: "",
  WaitingForOtherOperations: "delayed", WaitingForOtherApps: "delayed", DelayLaunch: "delayed",
  WaitingGameWindow: "waitingGame", Updating: "updating",
};
export function launchTask(args: unknown[]): keyof LaunchSteps | "" | "hand-back" | undefined {
  let found: keyof LaunchSteps | "" | "hand-back" | undefined;
  for (const value of args) if (typeof value === "string" && Object.prototype.hasOwnProperty.call(TASKS, value)) found = TASKS[value];
  return found;
}
export const isCancelled = (args: unknown[]) => args.some(value => value === "Cancelled" || value === "Cancelling");

// RegisterForGameActionStart(gameActionId, appId, action, ...): the app and whether it is a launch.
export function launchStart(args: unknown[]): { appid: number; launch: boolean } {
  const appid = Number(args.find(value => typeof value === "string" && /^\d+$/.test(value)) ?? args.find(value => typeof value === "number" && value > 100000) ?? 0) || 0;
  const action = args.find(value => typeof value === "string" && /^[A-Za-z]+$/.test(value)) as string | undefined;
  return { appid, launch: action === undefined || /launch|run|play|start/i.test(action) };
}

// ---- Standing down: the standalone plugin still loaded ----
export const LAUNCH_CURTAIN_NAMES = ["launch curtain"];
export function launchCurtainRunning(inventory: any, host?: any): boolean {
  const readable = !!inventory && typeof inventory === "object" && (Array.isArray(inventory.plugins) || Array.isArray(inventory.installedPlugins));
  if (!readable) { try { return !!host?.__playhubLaunchCurtainPlayHook; } catch { return false; } }
  try {
    const name = (p: any) => String(typeof p === "string" ? p : p?.name ?? "").trim().toLowerCase();
    const listed = [...(Array.isArray(inventory?.plugins) ? inventory.plugins : []), ...(Array.isArray(inventory?.installedPlugins) ? inventory.installedPlugins : [])].map(name);
    const disabled = new Set((Array.isArray(inventory?.disabledPlugins) ? inventory.disabledPlugins : []).map(name));
    return listed.some(n => LAUNCH_CURTAIN_NAMES.includes(n) && !disabled.has(n));
  } catch { return false; }
}

// Launch Curtain's listeners left in Steam's page after it was put away (its unload did not run): released through the
// cleanups it registered itself (its play hook, its launch-info and controller registrations). Answers how many ran.
export function reclaimLaunchCurtain(host: any): number {
  let released = 0;
  const run = (owner: any, key: string, method?: string) => {
    try {
      const value = owner?.[key];
      const fn = method ? value?.[method] : value;
      if (typeof fn === "function") { fn.call(value); released++; }
      if (owner && key in owner) delete owner[key];
    } catch { /* Left as it is. */ }
  };
  run(host, "__playhubLaunchCurtainPlayHook", "cleanup");
  run(host?.SteamClient?.Apps, "__playhubLaunchCurtainLaunchInfoCleanup");
  run(host?.SteamClient?.Input, "__playhubLaunchCurtainControllerCleanup");
  return released;
}

// ---- The screen ----
//
// 3.4.18 (queue V28/V29, approved mock-up work/anim-mockups/launch-B-warp.mp4): "Warp". Black, Core's live starfield
// (coreStarfield.ts, show profile, backed at the device pixel ratio), the game's logo in the middle (its name when no
// logo loads) settling from LOGO_SETTLE to 1, a thin progress line under it (2 px track, a 3 px crimson sweep that also
// advances with Steam's steps) and the step in grey capitals beneath, crossfading over STEP_FADE_MS. Close is the
// four-dot diamond, its right dot lit. At the hand-off (the game's window is up), the last WARP_MS of the exit delay
// streak the stars toward the centre (the starfield's own warp) and the screen cuts to black. Reduced motion: no warp,
// no settle, still stars; it fades. No hero art and no Core emblem: Warp is the game and the stars.

// 3.4.23 (AC13, Vonn and Gemini 01:21): `icon` the game's own icon inside the crimson ring (Core's emblem when none
// loads), `subtitle` the platform (a ROM's console, else "Steam") or a mod line.
// 3.4.25 (AE2): `vr` a VR title, drawn as "Aincrad Link Start" (Aincrad purple and the visor sweep, coreMotion3425.ts).
export type LaunchArt = { hero?: string[]; logo: string[]; name: string; icon?: string[]; subtitle?: string; vr?: boolean };
export type LaunchScreenDeps = {
  settings: () => LaunchSettings;
  standDown: () => boolean;
  copy: () => LaunchCopy;
  art: (appid: number) => LaunchArt;
  // Big Picture's main document.
  doc: () => Document | undefined;
  // Reduced motion (default: the document's prefers-reduced-motion).
  reduced?: () => boolean;
  now?: () => number;
  timers?: { set: (fn: () => void, ms: number) => any; clear: (handle: any) => void };
  log?: (line: string) => void;
  // 3.4.25 (AE2): puts Core's motion sheet (coreMotion3425.ts, VR Warp's rules) into Warp's document.
  motionSheet?: (doc: Document) => void;
  // 3.4.23 (AC13): whether Big Picture's window has the foreground now. When given, a blur before the game's process runs
  // (a launcher, Steam's own window, a console flashing) does not end Warp: it waits for the game (see lifetime).
  focused?: () => boolean;
  // 3.4.23 (AC13): the UI language, for Warp's cancel hint and its "Taking longer than usual" line.
  locale?: () => string;
  // 3.4.24 (AD14): whether one of Steam's own dialogs is on screen in Big Picture now (launchDialogVisible: the launch
  // options, an agreement, an interstitial). Warp steps aside only while one is; absent, Steam's "ask the user" steps
  // never take Warp down.
  dialog?: () => boolean;
  // 3.5.2 (Warp): the dialog on screen now, as launchDialogInfo reads it (buttons, a progress mark). When given, Warp tells
  // Steam's progress windows (an install script, a cloud sync, shaders: covered) from a dialog that needs an answer (two
  // or more buttons, an error, a question Steam announced: Warp steps aside and comes back), and watches for the latter
  // through the whole launch. Absent, `dialog` decides as before.
  dialogInfo?: () => DialogInfo | undefined;
  // 3.5.2 (Warp): the game's high-resolution icon (a PNG data URL from Core's agent), fetched after Warp shows; Core's
  // emblem stays until it arrives, and the launch never waits for it. "pending" asks again once.
  iconLater?: (appid: number, name: string) => Promise<string | "pending" | undefined>;
};
export type LaunchPhase = "" | "showing" | "aside" | "ready" | "warp" | "cut";
export type LaunchScreen = {
  start(args: unknown[]): void; task(args: unknown[]): void; end(args: unknown[]): void; error(): void;
  lifetime(appid: number, running: boolean): void; blur(): void; close(reason: string): void;
  visible(): boolean; state(): { appid: number; step: string; running: boolean; ready: boolean; phase: LaunchPhase; progress: number };
};

export const LAUNCH_ROOT_ID = "core-launch-screen";

// ---- 3.4.24 (AD14, Vonn's in-game test, Persona 3 Reload: Warp closed after 7 ms and never came back) ----
// Steam sends its "ask the user" steps (ShowLaunchOption, WaitingOnUserPrompts, ShowEula) for every launch, also when it
// has nothing to ask (no launch options, no agreement: ShowLaunchOption arrived empty and Steam went straight on). Until
// 3.4.23 such a step closed Warp for good. Now Warp steps aside only while one of Steam's dialogs is actually on screen
// (launchDialogVisible), watched for HANDBACK_WINDOW_MS after the step; it comes back when the dialog is gone or at the
// next launch step, whichever is first. With no dialog it simply stays up.
export const HANDBACK_WINDOW_MS = 2000;
export const HANDBACK_POLL_MS = 250;
export const ASIDE_POLL_MS = 400;
// 3.5.2 (Warp): how often Warp looks for a Steam dialog that needs an answer while it covers the launch (a cloud conflict
// in the middle of a sync, an error), when it can tell one from a progress window (dialogInfo).
export const GUARD_POLL_MS = 700;
// Steam's modal layer (unhashed classes, Steam's ui.js): the active overlay that holds a modal, the modal's frame and
// Steam's generic dialog base (the launch options' chooser, an agreement, a confirmation are all drawn through it). Proven
// against tour 3.4.23 75-store-front.json (div.ModalOverlayContent.active > ... > div.GenericDialogBase.GenericConfirmDialog
// at 344,64 660x664, gpfocuswithin).
export const LAUNCH_DIALOG_SELECTORS = [".ModalOverlayContent.active .GenericDialogBase", ".ModalOverlayContent.active .ModalPosition_Content",
  ".ModalOverlayContent.active [role=\"dialog\"]", ".GenericConfirmDialog", ".ModalPosition_Content"];
// Whether a document shows one of those, on screen (a closed modal can stay in the page, laid out at zero size). Core's own
// dialogs (the UI Tour's results) and Warp itself never count.
export function launchDialogVisible(doc: any): boolean {
  try {
    const view = doc?.defaultView;
    const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
    for (const selector of LAUNCH_DIALOG_SELECTORS) {
      for (const node of Array.from(doc.querySelectorAll(selector) ?? []).slice(0, 8) as any[]) {
        if (node.closest?.(`#${LAUNCH_ROOT_ID},[data-core-own-dialog]`) || node.querySelector?.("[data-core-own-dialog]")) continue;
        const r = node.getBoundingClientRect?.();
        if (!r || r.width < 40 || r.height < 40) continue;
        if ((width && (r.right <= 0 || r.left >= width)) || (height && (r.bottom <= 0 || r.top >= height))) continue;
        const style = view?.getComputedStyle?.(node);
        if (style && (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0)) continue;
        return true;
      }
    }
  } catch { /* No dialog seen. */ }
  return false;
}
// 3.5.2 (Warp): the first visible launch dialog (as launchDialogVisible finds it) with its buttons and progress mark
// (core3502Warp.ts dialogNodeInfo), or not visible.
export function launchDialogInfo(doc: any): DialogInfo {
  try {
    const view = doc?.defaultView;
    const width = Number(view?.innerWidth) || 0, height = Number(view?.innerHeight) || 0;
    for (const selector of LAUNCH_DIALOG_SELECTORS) {
      for (const node of Array.from(doc.querySelectorAll(selector) ?? []).slice(0, 8) as any[]) {
        if (node.closest?.(`#${LAUNCH_ROOT_ID},[data-core-own-dialog]`) || node.querySelector?.("[data-core-own-dialog]")) continue;
        const r = node.getBoundingClientRect?.();
        if (!r || r.width < 40 || r.height < 40) continue;
        if ((width && (r.right <= 0 || r.left >= width)) || (height && (r.bottom <= 0 || r.top >= height))) continue;
        const style = view?.getComputedStyle?.(node);
        if (style && (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) === 0)) continue;
        return dialogNodeInfo(node);
      }
    }
  } catch { /* No dialog seen. */ }
  return { visible: false, buttons: 0, progress: false };
}
// 3.4.23 (AC13, Vonn and Gemini 01:21): the fade-through once the game's window is live (~0.4 s), the ring's size, how
// long a step may stand before the rail turns to an indeterminate sweep, and when "Taking longer than usual" shows.
export const WARP_FADE_MS = 400;
export const WARP_RING_PX = 96;
export const WARP_STALL_MS = 8000;
export const WARP_SLOW_MS = 30_000;
// The occasional crimson streak's angles (degrees); the white streaks are the starfield's own warp.
export const WARP_CRIMSON_STREAKS = [18, 152, 236, 301, 77];
export type WarpWords = { cancel: string; longer: string };
const WARP_WORDS: Record<string, WarpWords> = {
  en: { cancel: "Cancel launch", longer: "Taking longer than usual" }, it: { cancel: "Annulla avvio", longer: "Ci vuole più del solito" },
  es: { cancel: "Cancelar inicio", longer: "Está tardando más de lo normal" }, fr: { cancel: "Annuler le lancement", longer: "Plus long que d'habitude" },
  de: { cancel: "Start abbrechen", longer: "Dauert länger als üblich" }, pt: { cancel: "Cancelar arranque", longer: "Está a demorar mais do que o habitual" },
  uk: { cancel: "Скасувати запуск", longer: "Триває довше, ніж зазвичай" }, ru: { cancel: "Отменить запуск", longer: "Это дольше обычного" },
  zh: { cancel: "取消启动", longer: "比平时花的时间更长" }, ja: { cancel: "起動をキャンセル", longer: "いつもより時間がかかっています" },
  ko: { cancel: "실행 취소", longer: "평소보다 오래 걸리고 있습니다" }, hi: { cancel: "लॉन्च रद्द करें", longer: "सामान्य से ज़्यादा समय लग रहा है" },
};
export const warpLanguages = Object.keys(WARP_WORDS);
export function warpWords(locale: string): WarpWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WARP_WORDS[language === "ua" ? "uk" : language] ?? WARP_WORDS.en;
}
// The step text's crossfade, the logo's entrance settle and the hand-off warp (the mock-up's 5.3 s to 6.2 s).
export const STEP_FADE_MS = 180;
export const LOGO_SETTLE = 0.985;
export const WARP_MS = 900;
// 3.4.26 (AN8, Vonn's video 9042: Warp stuttered on the TV): the sky's still layers, how long one takes to zoom from the
// centre to past the edges, the most backing pixels per CSS pixel a layer gets (three 4K layers would cost ~100 MB of
// GPU memory for dots that are moving anyway), and the white streaks of the hand-off warp.
export const WARP_LAYERS = 3;
export const WARP_DRIFT_MS = 9000;
export const WARP_LAYER_MAX_DPR = 2;
export const WARP_WHITE_STREAKS = 24;
// How far the line has come at each of Steam's steps (it never goes back; the hand-off fills it).
export const STEP_PROGRESS: Record<keyof LaunchSteps, number> = {
  starting: 0.08, updating: 0.14, delayed: 0.18, license: 0.25, installing: 0.36, files: 0.48, cloud: 0.6, stats: 0.68,
  controller: 0.74, preparing: 0.8, confirm: 0.82, waitingGame: 0.9,
  checkingUpdates: 0.12, firstRun: 0.34, shaders: 0.52, // 3.5.2 (Warp)
};
export const launchProgress = (previous: number, key: keyof LaunchSteps | "") =>
  Math.max(previous, key ? STEP_PROGRESS[key] ?? previous : previous);
// 3.4.26 (AN8): the line at `progress` (0..1) as the two transforms that draw it: the fill slid in from the left and its
// contents (the sweep) slid back by the same amount.
export function fillTransforms(progress: number): { fill: string; inner: string } {
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const off = Math.round((1 - p) * 1000) / 10;
  return { fill: `translate3d(${off ? "-" : ""}${off.toFixed(1)}%,0,0)`, inner: `translate3d(${off.toFixed(1)}%,0,0)` };
}

// The warp at `k` (0..1 of its run), as the mock-up draws it: the field's speed multiplier (1 + 46 ease-in-cubic) and
// how much the stars streak (the starfield's own warp option). The logo and the line leave by CSS (core-ls-warp).
export function warpFrame(k: number): { boost: number; streak: number } {
  const t = Math.max(0, Math.min(1, k));
  const x = Math.max(0, Math.min(1, (t - 0.22) / 0.61));
  return { boost: 1 + 46 * t * t * t, streak: x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 };
}

// When the warp starts after the game is ready, and how long it runs: the last WARP_MS of the exit delay (all of a
// shorter one). Reduced motion: none.
export function warpPlan(exitDelayMs: number, reduced: boolean): { startMs: number; lengthMs: number } | undefined {
  if (reduced) return undefined;
  const delay = Math.max(0, exitDelayMs), length = Math.min(WARP_MS, delay);
  return { startMs: delay - length, lengthMs: length };
}

const esc = (value: string) => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));

// Core's four-dot diamond (the face buttons), the right one (B) lit.
export const CLOSE_GLYPH_SVG = `<svg class="core-ls-glyph" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">`
  + `<circle cx="12" cy="4.5" r="3" fill="rgba(154,164,174,.38)"/><circle cx="4.5" cy="12" r="3" fill="rgba(154,164,174,.38)"/>`
  + `<circle cx="19.5" cy="12" r="3" fill="#E8EEF5"/><circle cx="12" cy="19.5" r="3" fill="rgba(154,164,174,.38)"/></svg>`;

// 3.4.23 (AC13): Core's own emblem (the family's mark, never a new one) in the ring until the game's icon loads.
const CORE_EMBLEM_MARKUP = FAMILY_EMBLEMS.core.alone;

const DISPLAY_FONT = `var(${CORE_FONT_DISPLAY_VAR},"${CORE_FONT_DISPLAY_FAMILY}","Rajdhani","Motiva Sans",Arial,sans-serif)`;

export const LAUNCH_CSS = `
#${LAUNCH_ROOT_ID}{position:fixed;inset:0;z-index:2147483600;background:#000;color:#D6DCE4;opacity:0;transition:opacity 220ms ease-out;pointer-events:auto;overflow:hidden;font-family:inherit}
#${LAUNCH_ROOT_ID}.core-ls-in{opacity:1}
#${LAUNCH_ROOT_ID}.core-ls-out{opacity:0;transition:opacity ${WARP_FADE_MS}ms ease-in}
#${LAUNCH_ROOT_ID} .core-ls-stars{position:absolute;inset:0;width:100%;height:100%;display:block}
/* 3.4.26 (AN8): the sky is WARP_LAYERS still canvases drawn once before the first frame, each zooming out of the centre on
   the compositor (transform/opacity only), so Steam's busy main thread during a launch cannot make the stars stutter. */
#${LAUNCH_ROOT_ID} .core-ls-sky{position:absolute;inset:0;overflow:hidden;transform-origin:50% 46%;will-change:transform,opacity;contain:strict}
#${LAUNCH_ROOT_ID} .core-ls-layer{position:absolute;inset:0;width:100%;height:100%;display:block;transform-origin:50% 46%;opacity:0;will-change:transform,opacity;backface-visibility:hidden}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-layer{animation:core-ls-drift ${WARP_DRIFT_MS}ms linear infinite}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-layer:nth-child(2){animation-delay:-${Math.round(WARP_DRIFT_MS / 3)}ms}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-layer:nth-child(3){animation-delay:-${Math.round((WARP_DRIFT_MS * 2) / 3)}ms}
@keyframes core-ls-drift{0%{transform:scale(1);opacity:0}12%{opacity:1}25%{transform:scale(1.27)}50%{transform:scale(1.61)}72%{opacity:1}75%{transform:scale(2.05)}100%{transform:scale(2.6);opacity:0}}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-sky{animation:core-ls-jump var(--core-ls-warp,${WARP_MS}ms) cubic-bezier(.55,.055,.675,.19) forwards}
@keyframes core-ls-jump{0%{transform:scale(1);opacity:1}80%{opacity:1}100%{transform:scale(3.4);opacity:0}}
#${LAUNCH_ROOT_ID} .core-ls-wstreak{position:absolute;left:50%;top:46%;width:12vw;height:2px;border-radius:2px;background:#E8EEF5;opacity:0;transform-origin:0 50%;transform:rotate(var(--a)) translateX(3vw) scaleX(.1);will-change:transform,opacity}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-wstreak{animation:core-ls-wstreak var(--core-ls-warp,${WARP_MS}ms) cubic-bezier(.55,.055,.675,.19) var(--d,0ms) forwards}
@keyframes core-ls-wstreak{0%{opacity:0;transform:rotate(var(--a)) translateX(3vw) scaleX(.1)}35%{opacity:.9}100%{opacity:0;transform:rotate(var(--a)) translateX(72vw) scaleX(2.2)}}
#${LAUNCH_ROOT_ID} .core-ls-center{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);width:min(56vw,900px);display:flex;flex-direction:column;align-items:center}
#${LAUNCH_ROOT_ID} .core-ls-logo{max-width:min(40vw,760px);max-height:22vh;object-fit:contain;opacity:0;transform:scale(${LOGO_SETTLE});transition:opacity 700ms cubic-bezier(.22,1,.36,1) 150ms,transform 700ms cubic-bezier(.22,1,.36,1) 150ms}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-logo.core-ls-loaded,#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-name{opacity:1;transform:scale(1)}
#${LAUNCH_ROOT_ID} .core-ls-name{font-size:4.4vh;font-weight:700;letter-spacing:.02em;text-align:center;color:#D6DCE4;opacity:0;transform:scale(${LOGO_SETTLE});transition:opacity 700ms cubic-bezier(.22,1,.36,1) 150ms,transform 700ms cubic-bezier(.22,1,.36,1) 150ms}
#${LAUNCH_ROOT_ID} .core-ls-line{position:relative;margin-top:3.7vh;width:min(22vw,420px);height:3px;border-radius:999px;overflow:hidden}
#${LAUNCH_ROOT_ID} .core-ls-line::before{content:"";position:absolute;left:0;right:0;top:.5px;height:2px;border-radius:999px;background:rgba(255,255,255,.12)}
/* 3.4.26 (AN8): the line's fill is a full-width bar slid in from the left (translate), its contents slid back by the same
   amount, so the crimson shows the progress and the sweep runs in the line's own coordinates: transforms only, never width. */
#${LAUNCH_ROOT_ID} .core-ls-fill{position:absolute;left:0;top:0;height:3px;width:100%;border-radius:999px;background:#E0314A;overflow:hidden;transform:translate3d(-100%,0,0);transition:transform 600ms cubic-bezier(.65,0,.35,1);will-change:transform}
#${LAUNCH_ROOT_ID} .core-ls-fill-in{position:absolute;inset:0;overflow:hidden;transform:translate3d(100%,0,0);transition:transform 600ms cubic-bezier(.65,0,.35,1);will-change:transform}
#${LAUNCH_ROOT_ID} .core-ls-sweep{position:absolute;top:0;bottom:0;left:0;width:34%;background:linear-gradient(90deg,rgba(255,139,155,0),rgba(255,139,155,.85),rgba(255,139,155,0));transform:translate3d(-100%,0,0);will-change:transform;animation:core-ls-sweep 1.6s cubic-bezier(.65,0,.35,1) infinite}
@keyframes core-ls-sweep{0%{transform:translate3d(-100%,0,0)}100%{transform:translate3d(294%,0,0)}}
#${LAUNCH_ROOT_ID} .core-ls-step{position:relative;margin-top:2.2vh;min-height:2.4vh;width:100%}
#${LAUNCH_ROOT_ID} .core-ls-step-text{position:absolute;left:0;right:0;top:0;text-align:center;white-space:nowrap;text-transform:uppercase;letter-spacing:.24em;font-family:${DISPLAY_FONT};font-weight:600;font-size:1.75vh;color:#9AA4AE;opacity:0;transition:opacity ${STEP_FADE_MS}ms ease-in-out}
#${LAUNCH_ROOT_ID} .core-ls-step-text.core-ls-step-on{opacity:1}
#${LAUNCH_ROOT_ID} .core-ls-hint{position:absolute;right:3.2vw;bottom:6.8vh;display:flex;align-items:center;gap:.9vh;font-family:${DISPLAY_FONT};font-weight:600;font-size:1.8vh;letter-spacing:.06em;color:#9AA4AE}
#${LAUNCH_ROOT_ID} .core-ls-glyph{width:2.6vh;height:2.6vh;display:block}
#${LAUNCH_ROOT_ID} .core-ls-cut{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-line,#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-step,#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-hint{opacity:0;transition:opacity calc(var(--core-ls-warp,${WARP_MS}ms) * .33) cubic-bezier(.65,0,.35,1)}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-center{opacity:0;transform:translate(-50%,-50%) scale(1.06);transition:opacity calc(var(--core-ls-warp,${WARP_MS}ms) * .6) cubic-bezier(.65,0,.35,1) calc(var(--core-ls-warp,${WARP_MS}ms) * .28),transform var(--core-ls-warp,${WARP_MS}ms) cubic-bezier(.55,.055,.675,.19)}
#${LAUNCH_ROOT_ID}.core-ls-cutting .core-ls-cut{opacity:1}
/* 3.4.24 (AD14): stepped aside while one of Steam's dialogs asks the user something (launch options, an agreement). */
#${LAUNCH_ROOT_ID}.core-ls-aside{opacity:0!important;pointer-events:none!important;transition:opacity 150ms ease-out!important}
/* 3.4.23 (AC13): the pulsing crimson Core ring around the game's icon, the title's subtitle, the stalled sweep, the
   "Taking longer than usual" line and the occasional crimson streak over the white warp. */
#${LAUNCH_ROOT_ID} .core-ls-ring{position:relative;width:${WARP_RING_PX}px;height:${WARP_RING_PX}px;margin-bottom:3vh;border-radius:50%;border:3px solid #E0314A;box-sizing:border-box;display:flex;align-items:center;justify-content:center;will-change:transform;animation:core-ls-pulse 1.8s ease-in-out infinite}
/* 3.4.26 (AN8): the ring's glow is its own layer growing and fading (was an animated box-shadow, a repaint every frame). */
#${LAUNCH_ROOT_ID} .core-ls-ring::after{content:"";position:absolute;inset:-3px;border-radius:50%;border:3px solid rgba(224,49,74,.55);box-sizing:border-box;pointer-events:none;opacity:0;will-change:transform,opacity;animation:core-ls-halo 1.8s ease-out infinite}
@keyframes core-ls-halo{0%{transform:scale(1);opacity:.55}100%{transform:scale(1.21);opacity:0}}
#${LAUNCH_ROOT_ID} .core-ls-ring img,#${LAUNCH_ROOT_ID} .core-ls-ring svg{width:62%;height:62%;object-fit:contain;border-radius:12px;display:block}
@keyframes core-ls-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}
#${LAUNCH_ROOT_ID} .core-ls-sub{margin-top:1.2vh;font-family:${DISPLAY_FONT};font-weight:600;font-size:1.7vh;letter-spacing:.18em;text-transform:uppercase;color:#9AA4AE;text-align:center}
#${LAUNCH_ROOT_ID}.core-ls-stalled .core-ls-fill{transform:none!important;background:rgba(224,49,74,.35)}
#${LAUNCH_ROOT_ID}.core-ls-stalled .core-ls-fill-in{transform:none!important}
#${LAUNCH_ROOT_ID}.core-ls-stalled .core-ls-sweep{width:28%;background:#E0314A;animation-name:core-ls-sweep-stalled}
@keyframes core-ls-sweep-stalled{0%{transform:translate3d(-100%,0,0)}100%{transform:translate3d(358%,0,0)}}
#${LAUNCH_ROOT_ID} .core-ls-longer{position:absolute;left:0;right:0;bottom:12vh;text-align:center;font-size:1.7vh;color:#6E7782;opacity:0;transition:opacity 600ms ease}
#${LAUNCH_ROOT_ID}.core-ls-slow .core-ls-longer{opacity:1}
#${LAUNCH_ROOT_ID} .core-ls-streak{position:absolute;left:50%;top:46%;width:9vw;height:2px;border-radius:2px;background:#E0314A;opacity:0;transform-origin:0 50%;animation:core-ls-streak 2.8s cubic-bezier(.55,.055,.675,.19) infinite}
@keyframes core-ls-streak{0%{opacity:0;transform:rotate(var(--a)) translateX(4vw) scaleX(.2)}25%{opacity:.85}100%{opacity:0;transform:rotate(var(--a)) translateX(60vw) scaleX(1.4)}}
@media (prefers-reduced-motion: reduce){#${LAUNCH_ROOT_ID} .core-ls-ring,#${LAUNCH_ROOT_ID} .core-ls-ring::after,#${LAUNCH_ROOT_ID} .core-ls-streak{animation:none}#${LAUNCH_ROOT_ID} .core-ls-streak,#${LAUNCH_ROOT_ID} .core-ls-wstreak{display:none}}
@media (prefers-reduced-motion: reduce){#${LAUNCH_ROOT_ID} .core-ls-logo,#${LAUNCH_ROOT_ID} .core-ls-name{transform:none!important;transition:opacity 300ms}#${LAUNCH_ROOT_ID} .core-ls-sweep{animation:none}#${LAUNCH_ROOT_ID} .core-ls-fill,#${LAUNCH_ROOT_ID} .core-ls-fill-in{transition:none}}
@media (prefers-reduced-motion: reduce){#${LAUNCH_ROOT_ID} .core-ls-layer{animation:none!important;opacity:1}#${LAUNCH_ROOT_ID} .core-ls-layer:not(.core-ls-stars){display:none}#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-sky{animation:none}}
` + launchBeamCss(LAUNCH_ROOT_ID, WARP_RING_PX); // 3.5.7: the "beaming down" stem glow, once per launch

// 3.4.23 (AC13): the prefix of every launch diagnostic line, and Steam's event arguments as one short readable line (strings
// and numbers only, nothing longer than 40 characters each, at most 6).
export const LAUNCH_LOG_PREFIX = "Core launch:";
export function describeArgs(args: unknown[]): string {
  const parts = (Array.isArray(args) ? args : []).slice(0, 6).map(value =>
    typeof value === "string" ? JSON.stringify(value.slice(0, 40)) : typeof value === "number" || typeof value === "boolean" ? String(value) : value == null ? String(value) : typeof value);
  return `[${parts.join(", ")}]`;
}

export function installLaunchScreen(deps: LaunchScreenDeps): LaunchScreen {
  const now = deps.now ?? (() => Date.now());
  const timers = deps.timers ?? { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: any) => clearTimeout(h) };
  let root: HTMLElement | undefined, rootDoc: Document | undefined;
  let appid = 0, step = "", running = false, ready = false, shownAt = 0, progress = 0, phase: LaunchPhase = "";
  let sky: { stop(): void; warp(lengthMs: number): void } | undefined;
  const handles: Record<string, any> = {};
  // 3.4.23 (AC13, Vonn: Warp did not play on the TV at all on 3.4.22): every launch step Core sees, as "Core launch:" lines
  // (coreFoldRuntime.ts keeps them in Core's notes, so the next Core UI snapshot carries them, and across a reload).
  let blurredEarly = false;
  // 3.4.24 (AD14): Warp stands aside for one of Steam's dialogs (the screen kept, only hidden), and why.
  let aside = false;
  // 3.4.28 (BB5): when the game's process was first seen running (now()), for the hand-off after its window.
  let runningAtMs: number | undefined;
  const trace = (line: string) => { try { deps.log?.(`${LAUNCH_LOG_PREFIX} ${line}`); } catch { /* Diagnostics only. */ } };
  const arm = (name: string, ms: number, fn: () => void) => { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = timers.set(() => { handles[name] = undefined; fn(); }, Math.max(0, ms)); };
  const disarm = () => { for (const name of Object.keys(handles)) { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = undefined; } };
  const safeFocused = () => { try { return deps.focused?.() !== false; } catch { return true; } };
  const reducedNow = (doc?: Document) => {
    try { return deps.reduced ? deps.reduced() === true : doc?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; }
  };

  const setProgress = (value: number) => {
    progress = Math.max(progress, Math.min(1, value));
    // 3.4.26 (AN8): transforms only (fillTransforms), no width change and so no layout.
    const fill = root?.querySelector?.(".core-ls-fill") as HTMLElement | null, inner = root?.querySelector?.(".core-ls-fill-in") as HTMLElement | null;
    const moves = fillTransforms(progress);
    if (fill?.style) fill.style.transform = moves.fill;
    if (inner?.style) inner.style.transform = moves.inner;
  };

  // The step: the old words fade out while the new ones fade in (STEP_FADE_MS), then the old are removed.
  const setStep = (key: keyof LaunchSteps | "") => {
    // 3.4.23 (AC13): a step that stands longer than WARP_STALL_MS turns the rail into an indeterminate sweep.
    if (root) { try { root.classList.remove("core-ls-stalled"); } catch { /* Next step. */ } arm("stall", WARP_STALL_MS, () => { try { root?.classList.add("core-ls-stalled"); } catch { /* Still runs. */ } trace(`step "${step || "none"}" stalled (sweep shown)`); }); }
    if (key !== step) trace(`Warp shows step ${key || "none"}`);
    step = key;
    setProgress(launchProgress(progress, key));
    if (!root) return;
    const line = root.querySelector?.(".core-ls-step") as HTMLElement | null;
    if (!line) return;
    const words = key && deps.settings().launch_info ? deps.copy().steps[key] : "";
    if (line.getAttribute?.("data-step") === words) return;
    line.setAttribute?.("data-step", words);
    line.setAttribute?.("aria-label", words);
    const doc = rootDoc;
    const old = Array.from((line as any).children ?? []) as HTMLElement[];
    for (const el of old) { el.classList?.remove("core-ls-step-on"); timers.set(() => { try { el.remove(); } catch { /* Gone. */ } }, STEP_FADE_MS + 40); }
    if (!words || !doc?.createElement) return;
    const next = doc.createElement("span");
    next.className = "core-ls-step-text";
    next.textContent = words;
    line.appendChild(next);
    // Two frames later: in (the first frame paints it at 0, so the transition runs from there). 3.4.26 (AN8): no forced
    // style read (offsetWidth) any more.
    const raf = doc.defaultView?.requestAnimationFrame?.bind(doc.defaultView) ?? ((fn: () => void) => timers.set(fn, 16));
    raf(() => raf(() => next.classList?.add("core-ls-step-on")));
  };

  // Core's starfield. 3.4.26 (AN8, video 9042: the canvas loop redrew 420 stars every frame on the main thread, which Steam
  // keeps busy while it launches, so frames were dropped): each of the WARP_LAYERS canvases is drawn once, here, before
  // the screen fades in (the layers are promoted and painted while the root is still transparent: pre-warmed), and the
  // motion is CSS on the compositor (core-ls-drift, then core-ls-jump and the white streaks for the hand-off warp). No
  // frame reads layout or draws. Under reduced motion the first layer alone stands still. Nothing when the document has
  // no 2D canvas.
  const startSky = (doc: Document, el: HTMLElement, _reduced: boolean) => {
    const view: any = doc.defaultView;
    const canvases = Array.from(el.querySelectorAll?.(".core-ls-layer") ?? []) as HTMLCanvasElement[];
    const first = canvases.length ? canvases : ([el.querySelector?.(".core-ls-stars")].filter(Boolean) as HTMLCanvasElement[]);
    if (!view || !first.length || typeof (first[0] as any).getContext !== "function") return undefined;
    const width = view.innerWidth || el.clientWidth || 0, height = view.innerHeight || el.clientHeight || 0;
    const dpr = Math.min(WARP_LAYER_MAX_DPR, Number(view.devicePixelRatio) || 1);
    let drawn = 0;
    first.forEach((canvas, i) => {
      try {
        const context = prepareSurface(canvas, width, height, dpr);
        if (!context) return;
        const field = createStarfield(STARFIELD_MAX_COUNT, "show");
        field.setDepth(i / Math.max(1, first.length), i * 7.3);
        field.draw(context, width, height);
        drawn++;
      } catch { /* That layer stays black. */ }
    });
    if (!drawn) return undefined;
    return {
      stop() { /* CSS motion: it ends with the screen. */ },
      warp(_lengthMs: number) { /* core-ls-warp (set by finishSoon with --core-ls-warp) runs the jump. */ },
    };
  };

  const render = (doc: Document, id: number) => {
    const art = (() => { try { return deps.art(id); } catch { return { logo: [], name: "" } as LaunchArt; } })();
    const copy = deps.copy();
    let style = doc.getElementById(`${LAUNCH_ROOT_ID}-style`);
    if (!style) { style = doc.createElement("style"); style.id = `${LAUNCH_ROOT_ID}-style`; style.textContent = (doc.getElementById(CORE_FONTS_STYLE_ID) ? "" : coreFontsCss()) + LAUNCH_CSS; (doc.head ?? doc.documentElement).appendChild(style); }
    doc.getElementById(LAUNCH_ROOT_ID)?.remove();
    const el = doc.createElement("div");
    el.id = LAUNCH_ROOT_ID;
    el.setAttribute("data-core-launch-screen", String(id));
    el.setAttribute("role", "status");
    if (art.vr) { el.classList.add("core-ls-vr"); try { deps.motionSheet?.(doc); } catch { /* Crimson Warp. */ } } // 3.4.25 (AE2)
    const words = warpWords((() => { try { return deps.locale?.() ?? "en"; } catch { return "en"; } })());
    // 3.5.7 (core3507Living.ts): the beam falls once from the ring; never in reduced motion. Removed when it has fallen.
    const beamOn = !reducedNow(doc);
    // 3.4.26 (AN8): the sky's layers (the first keeps its old class, the reduced-motion still sky) and the warp's white streaks.
    el.innerHTML = `<div class="core-ls-sky" aria-hidden="true">${Array.from({ length: WARP_LAYERS }, (_, i) => `<canvas class="${i === 0 ? "core-ls-stars " : ""}core-ls-layer" aria-hidden="true"></canvas>`).join("")}</div>`
      + Array.from({ length: WARP_WHITE_STREAKS }, (_, i) => `<i class="core-ls-wstreak" aria-hidden="true" style="--a:${Math.round((i * 360) / WARP_WHITE_STREAKS + (i % 3) * 5)}deg;--d:${(i % 4) * 40}ms"></i>`).join("")
      + (art.vr ? `<i class="core-ls-visor" aria-hidden="true"></i>` : "") // 3.4.25 (AE2)
      + WARP_CRIMSON_STREAKS.map((angle, i) => `<i class="core-ls-streak" aria-hidden="true" style="--a:${angle}deg;animation-delay:${(i * 0.9).toFixed(1)}s"></i>`).join("")
      + `<div class="core-ls-center">${beamOn ? LAUNCH_BEAM_MARKUP : ""}<div class="core-ls-ring" aria-hidden="true">${CORE_EMBLEM_MARKUP}</div>${art.name ? `<div class="core-ls-name" hidden>${esc(art.name)}</div>` : ""}<img class="core-ls-logo" alt="" hidden>`
      + (art.subtitle ? `<div class="core-ls-sub">${esc(art.subtitle)}</div>` : "")
      + `<div class="core-ls-line"><div class="core-ls-fill"><div class="core-ls-fill-in"><i class="core-ls-sweep"></i></div></div></div><div class="core-ls-step" aria-live="polite"></div></div>`
      + `<div class="core-ls-hint">${CLOSE_GLYPH_SVG}<span>${esc(`B · ${words.cancel}`)}</span></div>`
      + `<div class="core-ls-longer" role="status">${esc(words.longer)}</div>`
      + `<div class="core-ls-cut"></div>`;
    void copy;
    (doc.body ?? doc.documentElement).appendChild(el);
    const beamEl = el.querySelector(`.${LAUNCH_BEAM_CLASS}`);
    beamEl?.addEventListener?.("animationend", () => beamEl.remove(), { once: true });
    // Logo: the first source that loads; none, the game's name.
    const logo = el.querySelector(".core-ls-logo") as HTMLImageElement, name = el.querySelector(".core-ls-name") as HTMLElement | null;
    const tryLogo = (i: number) => { if (i >= art.logo.length) { if (name) name.hidden = false; return; } logo.onload = () => { logo.hidden = false; logo.classList.add("core-ls-loaded"); }; logo.onerror = () => tryLogo(i + 1); logo.src = art.logo[i]; };
    try { tryLogo(0); } catch { if (name) name.hidden = false; }
    // 3.4.23 (AC13): the game's icon in the ring, the first that loads; none, Core's emblem stays.
    // 3.5.2 (Warp, Vonn's TV: the icon looked low resolution): never upscaled. An icon whose natural size is under
    // WARP_ICON_MIN_PX (Steam's 32 px community icon) is not shown; the agent's high-resolution icon (iconLater) replaces
    // whatever is shown when it arrives, and a smaller one never replaces a larger one.
    const ring = el.querySelector(".core-ls-ring") as HTMLElement | null;
    const icons = Array.isArray(art.icon) ? art.icon.filter(Boolean) : [];
    let shownPx = 0;
    const placeIcon = (src: string, what: string, next?: () => void) => {
      if (!ring || !doc.createElement) return;
      const img = doc.createElement("img");
      img.alt = "";
      img.onload = () => {
        const size = Math.min(Number(img.naturalWidth) || 0, Number(img.naturalHeight) || 0);
        if (!iconShowable(img.naturalWidth, img.naturalHeight)) { trace(`${what} icon is ${size} px, under the ${WARP_ICON_MIN_PX} px floor: not shown (never upscaled)`); next?.(); return; }
        if (size <= shownPx) return;
        try { ring.innerHTML = ""; ring.appendChild(img); shownPx = size; trace(`${what} icon shown (${size} px)`); } catch { /* The emblem stays. */ }
      };
      img.onerror = () => next?.();
      img.src = src;
    };
    const tryIcon = (i: number) => { if (i < icons.length) placeIcon(icons[i], "Steam's", () => tryIcon(i + 1)); };
    try { tryIcon(0); } catch { /* The emblem stays. */ }
    const askIcon = (again: boolean) => {
      let asked: Promise<string | "pending" | undefined> | undefined;
      try { asked = deps.iconLater?.(id, art.name); } catch { asked = undefined; }
      asked?.then(src => {
        if (root !== el) return;
        if (src === "pending") { if (!again) timers.set(() => { if (root === el) askIcon(true); }, ICON_RETRY_MS); return; }
        if (src) placeIcon(src, "the high-resolution");
      }, () => undefined);
    };
    askIcon(false);
    // Next frame: the fade in.
    (doc.defaultView?.requestAnimationFrame ?? ((fn: () => void) => timers.set(fn, 16)))(() => el.classList.add("core-ls-in"));
    return el;
  };

  const close = (reason: string) => {
    disarm();
    const el = root, warped = phase === "warp";
    const stars = sky;
    root = undefined; sky = undefined;
    const was = appid;
    appid = 0; step = ""; running = false; ready = false; progress = 0; phase = "";
    blurredEarly = false; aside = false; runningAtMs = undefined; errorAsked = false; coveredLogged = "";
    if (!el) { stars?.stop(); return; }
    trace(`Warp closed (${reason}, app ${was}, shown ${Math.round(now() - shownAt)} ms)`);
    if (readWarpReport()?.appid === was && readWarpReport()?.closedAt === undefined) patchWarpReport({ closedAt: Date.now(), reason, ready: reason === "game ready" });
    // The hand-off after the warp: a cut to black, then gone. Anything else fades.
    if (warped || (reason === "game ready" && warpPlan(0, reducedNow(rootDoc)))) {
      phase = "";
      try { el.classList.add("core-ls-cutting"); } catch { /* Removed below. */ }
      stars?.stop();
      timers.set(() => { try { el.remove(); } catch { /* Gone with the page. */ } }, 60);
      return;
    }
    try { el.classList.remove("core-ls-in"); el.classList.add("core-ls-out"); } catch { /* Removed below. */ }
    timers.set(() => { stars?.stop(); try { el.remove(); } catch { /* Gone with the page. */ } }, 480);
  };

  const show = (id: number) => {
    const settings = deps.settings();
    let standDown = false;
    try { standDown = deps.standDown(); } catch { standDown = true; }
    if (!settings.enabled || standDown || !id) { trace(`Warp not shown (app ${id}: ${!id ? "no app id" : !settings.enabled ? "launch screen off in Settings" : "standing down for the Launch Curtain plugin"})`); return; }
    const doc = deps.doc();
    if (!doc) { trace(`Warp not shown (app ${id}: Big Picture's document not found)`); return; }
    if (root) close("next launch");
    rootDoc = doc;
    try { root = render(doc, id); } catch (error) { root = undefined; trace(`Warp could not be drawn (app ${id}: ${String((error as any)?.message ?? error).slice(0, 120)})`); return; }
    trace(`Warp shown (app ${id}, exit delay ${settings.exit_delay_seconds} s${settings.timeout_enabled ? `, timeout ${settings.timeout_seconds} s` : ""})`);
    try { sky = startSky(doc, root, reducedNow(doc)); } catch { sky = undefined; }
    runningAtMs = undefined; // 3.4.28 (BB5)
    appid = id; shownAt = now(); running = false; ready = false; progress = 0; phase = "showing";
    setWarpReport({ appid: id, shownAt: Date.now(), aside: 0 });
    setStep("starting");
    arm("slow", WARP_SLOW_MS, () => { try { root?.classList.add("core-ls-slow"); } catch { /* Still runs. */ } trace("taking longer than usual (hint shown)"); });
    arm("failOpen", failOpenAfter("starting", 0, FAIL_OPEN_MS), () => close("fail-open"));
    guard();
    if (settings.timeout_enabled) arm("timeout", settings.timeout_seconds * 1000, () => close("timeout"));
  };

  // 3.4.24 (AD14): one of Steam's dialogs on screen now (false when Core cannot tell).
  const dialogShown = () => { try { return deps.dialog?.() === true; } catch { return false; } };
  // 3.5.2 (Warp): what the dialog on screen is, for this stage: "answer" (Warp steps aside), "progress" (Steam working:
  // covered) or "" (none). `asked`: Steam announced a question or an error, so any dialog up is the one asking. Without
  // dialogInfo, any dialog `dialog` sees counts as asking (as in 3.4.24).
  const dialogVerdict = (asked: boolean, stage: string): DialogVerdict => {
    if (!deps.dialogInfo) return dialogShown() ? "answer" : "";
    let info: DialogInfo | undefined;
    try { info = deps.dialogInfo(); } catch { info = undefined; }
    return launchDialogVerdict(info, stage, asked);
  };
  // Steam reported an error: Warp steps aside for its dialog and closes once that is answered (unless Steam goes on).
  let errorAsked = false;
  // The last stage whose progress window was logged as covered.
  let coveredLogged = "";
  // 3.5.2 (Warp): through the whole launch, a dialog that needs an answer (a cloud conflict in the middle of a sync)
  // takes Warp aside; Steam's progress windows stay covered. Only with dialogInfo (the 3.4.24 probe cannot tell them).
  const guard = () => {
    if (!deps.dialogInfo) return;
    arm("guard", GUARD_POLL_MS, () => {
      if (!root || aside || phase === "ready" || phase === "warp") return;
      const verdict = dialogVerdict(false, step);
      if (verdict === "answer") { stepAside(`Steam asks during ${step || "the launch"}`); return; }
      if (verdict === "progress" && coveredLogged !== step) { coveredLogged = step; trace(`Warp stays: ${dialogLine("progress", step)}`); }
      guard();
    });
  };
  // 3.5.2 (Warp): the stage the dialog is judged by while aside (the one that took Warp aside), and whether Steam asked.
  let asideStage = "", asideAsked = false;
  const stepAside = (why: string, stage = step, asked = false) => {
    if (!root || aside) return;
    aside = true; asideStage = stage; asideAsked = asked;
    phase = "aside";
    patchWarpReport({ aside: (readWarpReport()?.aside ?? 0) + 1 });
    try { root.classList.add("core-ls-aside"); } catch { /* Hidden by the next frame. */ }
    if (handles.handback !== undefined) { timers.clear(handles.handback); handles.handback = undefined; }
    trace(`Warp steps aside (${why}: a Steam dialog is on screen) and comes back once it is answered`);
    // 3.5.2 (Warp): back once the dialog is answered (or only Steam's progress window is left); after an error, closed.
    const watch = () => arm("aside", ASIDE_POLL_MS, () => {
      if (!root || !aside) return;
      if (dialogVerdict(asideAsked || errorAsked, asideStage) === "answer") { watch(); return; }
      if (errorAsked) { close("error answered"); return; }
      comeBack("the dialog was answered");
    });
    watch();
  };
  const comeBack = (why: string) => {
    if (!root || !aside) return;
    aside = false;
    phase = ready ? "ready" : "showing";
    if (handles.aside !== undefined) { timers.clear(handles.aside); handles.aside = undefined; }
    try { root.classList.remove("core-ls-aside"); } catch { /* Shown by the next frame. */ }
    trace(`Warp back (${why})`);
    if (!ready) guard();
  };
  // Steam's "ask the user" step: aside at once when its dialog is up, else watched for HANDBACK_WINDOW_MS; Warp stays.
  // 3.5.2 (Warp): only a dialog that asks, judged by the stage Steam is in (Steam's questions, launch options, an
  // agreement, a CD key, VR or not, offer two or more buttons; a one-button window during a progress stage is Steam
  // working, covered), and only until Steam's next step (task cancels the watch), so an install script's window opening
  // just after is never taken for Steam's question.
  const handBack = (args: unknown[]) => {
    const asking = () => dialogVerdict(false, step) === "answer";
    if (asking()) { stepAside(String(args.find(value => typeof value === "string" && /^[A-Z]/.test(value) && value !== "LaunchApp") ?? "Steam asks")); return; }
    trace("Steam's ask-the-user step with no dialog on screen: Warp stays (watching for one)");
    const until = now() + HANDBACK_WINDOW_MS;
    const poll = () => arm("handback", HANDBACK_POLL_MS, () => { if (!root || aside) return; if (asking()) stepAside("a dialog came up"); else if (now() < until) poll(); });
    poll();
  };

  // The game is up: the exit delay runs (again from here, on every later blur, as before), its last stretch the warp.
  const finishSoon = (reason: string) => {
    if (!root || phase === "warp") return;
    ready = true; phase = "ready";
    setProgress(1);
    // 3.4.28 (BB5, in-game tour 173535: the window at +6.35 s, Warp closed at +9.36 s): the exit delay counts from the game's
    // process starting, so after its window Warp holds only what is left of it, and at least the warp's hand-off
    // (core3428Perf.ts handoffDelay3428); a window that comes late is not held again for the whole delay.
    const delay = handoffDelay3428(deps.settings().exit_delay_seconds * 1000, runningAtMs === undefined ? undefined : now() - runningAtMs, reducedNow(rootDoc), WARP_MS);
    if (readWarpReport()?.appid === appid && readWarpReport()?.readyAt === undefined) patchWarpReport({ readyAt: Date.now(), holdMs: Math.round(delay) });
    if (handles.stall !== undefined) { timers.clear(handles.stall); handles.stall = undefined; }
    try { root.classList.remove("core-ls-stalled"); } catch { /* Ready anyway. */ }
    const plan = warpPlan(delay, reducedNow(rootDoc));
    if (plan && plan.lengthMs > 0) arm("warp", plan.startMs, () => {
      if (!root) return;
      phase = "warp";
      try { root.classList.add("core-ls-warp"); } catch { /* Still closes. */ }
      try { root.style?.setProperty?.("--core-ls-warp", `${Math.round(plan.lengthMs)}ms`); } catch { /* The CSS default. */ }
      sky?.warp(plan.lengthMs);
    });
    arm("finish", delay, () => close(reason));
  };

  return {
    // 3.4.24 (AD14): stepped aside counts as not visible (B then belongs to Steam's dialog).
    visible: () => !!root && !aside,
    state: () => ({ appid, step, running, ready, phase, progress }),
    start(args) { const { appid: id, launch } = launchStart(args); trace(`start ${describeArgs(args)} -> app ${id}${launch ? "" : " (not a launch)"}`); if (launch) show(id); },
    task(args) {
      const key = launchTask(args);
      trace(`step ${describeArgs(args)} -> ${key === undefined ? "unknown" : key || "none"}${root ? "" : " (Warp not up)"}`);
      if (!root) return;
      if (isCancelled(args)) { close("cancelled"); return; }
      // 3.4.24 (AD14): a hand-back only while a dialog is actually up; any later step brings Warp back.
      if (key === "hand-back") handBack(args);
      else if (key !== undefined) {
        // 3.5.2 (Warp): Steam went on: the ask-the-user watch and an error's close are over.
        if (handles.handback !== undefined) { timers.clear(handles.handback); handles.handback = undefined; }
        errorAsked = false;
        comeBack(`step ${key || "none"}`); setStep(key);
      }
      // 3.5.2 (Warp): Steam is still working: the fail-open counts from its last word, longer on a first-run stage
      // (install scripts, shaders, updates), never past FAIL_OPEN_MAX_MS from the start (core3502Warp.ts failOpenAfter).
      if (!ready) arm("failOpen", failOpenAfter(step, now() - shownAt, FAIL_OPEN_MS), () => close("fail-open"));
    },
    end(args) {
      trace(`end ${describeArgs(args)}${root ? "" : " (Warp not up)"}`);
      if (!root) return; if (isCancelled(args)) close("cancelled"); else { setStep("waitingGame"); if (running) arm("grace", RUNNING_GRACE_MS, () => close("no window")); }
    },
    // 3.5.2 (Warp): Steam's error dialog must be answerable: Warp steps aside for it (waiting up to HANDBACK_WINDOW_MS for
    // it to show) and closes once it is answered; a step after it (Steam retried) brings Warp back. With no way to see a
    // dialog it closes at once, as before.
    error() {
      trace(`Steam reported an error${root ? "" : " (Warp not up)"}`);
      if (!root || (!deps.dialog && !deps.dialogInfo)) { close("error"); return; }
      errorAsked = true;
      if (aside) return;
      if (dialogVerdict(true, step) === "answer") { stepAside("Steam reports an error", "", true); return; }
      const until = now() + HANDBACK_WINDOW_MS;
      const poll = () => arm("handback", HANDBACK_POLL_MS, () => { if (!root || aside) return; if (dialogVerdict(true, step) === "answer") stepAside("Steam reports an error", "", true); else if (now() < until) poll(); else close("error"); });
      poll();
    },
    lifetime(id, isRunning) {
      trace(`app ${id} ${isRunning ? "running" : "stopped"}${root ? "" : " (Warp not up)"}`);
      if (!root || (id && appid && id !== appid)) return;
      if (!isRunning) { close("game stopped"); return; }
      running = true;
      runningAtMs ??= now(); // 3.4.28 (BB5)
      if (readWarpReport()?.runningAt === undefined) patchWarpReport({ runningAt: Date.now() });
      comeBack("the game runs");
      setStep("waitingGame");
      arm("grace", RUNNING_GRACE_MS, () => close("no window"));
      // 3.4.23 (AC13): Big Picture already lost the foreground before the game ran (and has not had it back): the game's
      // window is what holds it now.
      if (blurredEarly && deps.focused && !safeFocused()) { blurredEarly = false; finishSoon("game ready"); }
    },
    // Big Picture lost the foreground: the game's window is up. 3.4.23 (AC13): with `focused` known, only once the game's
    // process runs; before that Warp stays (a launcher or Steam's own window took the foreground) and lifetime finishes it.
    blur() {
      if (!root) return;
      if (now() - shownAt <= CLOSE_IGNORE_MS) { trace("Big Picture lost the foreground (ignored: the launch press)"); return; }
      if (deps.focused && !running) { blurredEarly = true; trace("Big Picture lost the foreground before the game runs (Warp stays)"); return; }
      if (phase !== "ready" && phase !== "warp") trace("Big Picture lost the foreground: the game is up");
      finishSoon("game ready");
    },
    close(reason) { if (reason === "B" && now() - shownAt < CLOSE_IGNORE_MS) return; close(reason); },
  };
}

// 3.4.24 (AD17): the last launch as Warp saw it, for the UI Tour's in-game pass (coreUiTour.ts inGameSteps): whether Warp
// showed, how often it stepped aside, when the game's process ran, and when and why Warp closed. Times are Date.now().
// 3.4.28 (BB5): `readyAt` when the game's window took the foreground, `holdMs` what Warp then meant to hold.
export type WarpReport = { appid: number; shownAt: number; aside: number; runningAt?: number; closedAt?: number; reason?: string; ready?: boolean; readyAt?: number; holdMs?: number };
const REPORT_KEY = Symbol.for("core.launch.warpReport.v1");
export function setWarpReport(report: WarpReport | undefined): void { try { (globalThis as any)[REPORT_KEY] = report; } catch { /* Diagnostics only. */ } }
export function readWarpReport(): WarpReport | undefined { try { return (globalThis as any)[REPORT_KEY]; } catch { return undefined; } }
const patchWarpReport = (patch: Partial<WarpReport>) => { const current = readWarpReport(); if (current) setWarpReport({ ...current, ...patch }); };

// 3.4.23 (AC13): the launch screen's wiring as the UI Tour reads it (coreUiTour.ts "launch-probe" step logs it).
export type LaunchProbe = { hooks: Record<string, boolean>; wiredAt: string };
const PROBE_KEY = Symbol.for("core.launch.probe.v1");
export function setLaunchProbe(probe: LaunchProbe | undefined): void { try { (globalThis as any)[PROBE_KEY] = probe; } catch { /* Diagnostics only. */ } }
export function readLaunchProbe(): LaunchProbe | undefined { try { return (globalThis as any)[PROBE_KEY]; } catch { return undefined; } }

// 3.4.23 (AC13): what a controller input message means for Warp: "B" (close) or "" (nothing).
export const GAMEPAD_BUTTON_B = 1;
export function launchCloseVerdict(message: unknown[], pads: any[]): "B" | "" {
  const button = Array.isArray(message) ? message[1] : undefined, pressed = Array.isArray(message) ? message[2] : undefined;
  if (typeof button === "number") return button === GAMEPAD_BUTTON_B && pressed !== false ? "B" : "";
  return pads.some(pad => pad?.buttons?.[GAMEPAD_BUTTON_B]?.pressed) ? "B" : "";
}

// Wires the screen to Steam: GameAction events, app lifetime, Big Picture's focus and the B button. Answers the undo.
export function wireLaunchScreen(screen: LaunchScreen, steam: any, doc: () => Document | undefined, gamepads: () => any[] = () => [], log?: (line: string) => void): () => void {
  const releases: Array<() => void> = [];
  // 3.4.23 (AC13): which of Steam's launch hooks took Core's listener, for the log and the UI Tour's launch probe
  // (launchProbe below), so a launch Warp never saw can be told from a hook that never registered.
  const hooks: Record<string, boolean> = {};
  let current = "";
  const keep = (registration: any) => {
    if (current) hooks[current] = !!registration;
    if (!registration) return;
    releases.push(() => { try { if (typeof registration === "function") registration(); else (registration.unregister ?? registration.Unregister)?.call(registration); } catch { /* Gone. */ } });
  };
  const apps = steam?.Apps, sessions = steam?.GameSessions, input = steam?.Input;
  // 3.4.22 (Z30): while Steam launches a game (its own launch screen, whether or not Core's Warp is up), Big Picture's
  // document carries LAUNCHING_ATTRIBUTE, event-driven, so coreUiStyles.ts (game-launch-3422) keeps Core's wide-row plate
  // off Steam's launch status panel, which holds the focus there. Cleared on the action's end, an error, the game's own
  // lifetime note, and at the latest after FAIL_OPEN_MS.
  let launchingTimer: ReturnType<typeof setTimeout> | undefined;
  const launching = (on: boolean) => {
    if (launchingTimer) { clearTimeout(launchingTimer); launchingTimer = undefined; }
    try { const root = doc()?.documentElement; if (root) { if (on) root.setAttribute(LAUNCHING_ATTRIBUTE, "1"); else root.removeAttribute(LAUNCHING_ATTRIBUTE); } } catch { /* Next launch. */ }
    if (on) launchingTimer = setTimeout(() => launching(false), FAIL_OPEN_MS);
  };
  releases.push(() => launching(false));
  try { current = "GameActionStart"; hooks[current] = false; keep(apps?.RegisterForGameActionStart?.((...args: unknown[]) => { launching(launchStart(args).launch); screen.start(args); })); } catch { /* Not on this client. */ }
  try { current = "GameActionTaskChange"; hooks[current] = false; keep(apps?.RegisterForGameActionTaskChange?.((...args: unknown[]) => screen.task(args))); } catch { /* Not on this client. */ }
  try { current = "GameActionEnd"; hooks[current] = false; keep(apps?.RegisterForGameActionEnd?.((...args: unknown[]) => { launching(false); screen.end(args); })); } catch { /* Not on this client. */ }
  try { current = "GameActionShowError"; hooks[current] = false; keep(apps?.RegisterForGameActionShowError?.(() => { launching(false); screen.error(); })); } catch { /* Not on this client. */ }
  try { current = "AppLifetime"; hooks[current] = false; keep(sessions?.RegisterForAppLifetimeNotifications?.((note: any) => { launching(false); screen.lifetime(Number(note?.unAppID) || 0, !!note?.bRunning); })); } catch { /* Not on this client. */ }
  try {
    current = "ControllerInput"; hooks[current] = false; keep(input?.RegisterForControllerInputMessages?.((...message: unknown[]) => {
      if (!screen.visible()) return;
      // 3.4.23 (AC13): Steam calls this with (controller, button, pressed, x, y) for every controller input (steamui ui.js
      // HandleControllerInputMessages; EGamepadButton B is 1). Until 3.4.22, with no pad the browser could see (always the
      // case in Big Picture, where Steam Input owns the pads) ANY input closed Warp, an A release or a bumper included.
      // Now only B pressed closes it; a call without a button number falls back to a B on a pad the browser sees.
      const verdict = launchCloseVerdict(message, (() => { try { return gamepads().filter(Boolean); } catch { return []; } })());
      if (verdict === "B") screen.close("B");
    }));
  } catch { /* Not on this client. */ }
  // Big Picture's window: losing the foreground means the game is up; Escape / Backspace close from a keyboard.
  let bound: Document | undefined;
  const onBlur = () => screen.blur();
  const onVisibility = () => { if (bound?.visibilityState === "hidden") screen.blur(); };
  const onKey = (event: KeyboardEvent) => { if (screen.visible() && (event.key === "Escape" || event.key === "Backspace")) { event.preventDefault?.(); screen.close("B"); } };
  const bind = () => {
    const next = doc();
    if (next === bound) return;
    unbind();
    bound = next;
    try { bound?.defaultView?.addEventListener("blur", onBlur); bound?.addEventListener("visibilitychange", onVisibility); bound?.addEventListener("keydown", onKey as any, true); } catch { /* Next pass. */ }
  };
  const unbind = () => { try { bound?.defaultView?.removeEventListener("blur", onBlur); bound?.removeEventListener("visibilitychange", onVisibility); bound?.removeEventListener("keydown", onKey as any, true); } catch { /* Gone. */ } bound = undefined; };
  current = "";
  bind();
  const rebind = setInterval(bind, 5000);
  setLaunchProbe({ hooks: { ...hooks }, wiredAt: new Date().toISOString() });
  try { log?.(`${LAUNCH_LOG_PREFIX} hooks ${Object.entries(hooks).map(([name, on]) => `${name}=${on ? "on" : "MISSING"}`).join(" ")}`); } catch { /* Diagnostics only. */ }
  return () => { clearInterval(rebind); unbind(); for (const release of releases.splice(0)) release(); screen.close("unload"); };
}
