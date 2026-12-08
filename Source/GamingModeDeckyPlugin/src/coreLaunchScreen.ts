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
//
// Pure apart from installLaunchScreen's DOM (tests hand it fakes): tests/core345fold.test.mjs.

import type { LaunchCopy, LaunchSteps } from "./coreFoldLocale";
import { CORE_FONT_DISPLAY_FAMILY, CORE_FONT_DISPLAY_VAR, CORE_FONTS_STYLE_ID, coreFontsCss } from "./coreFonts";
import { createStarfield, prepareSurface, STARFIELD_MAX_COUNT } from "./coreStarfield";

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
  CheckShaderDepotManifest: "files", VerifyingFiles: "files",
  RunningInstallScript: "installing", ProcessingInstallScript: "installing", InstallingRedistributables: "installing",
  SynchronizingCloud: "cloud", SynchronizingStats: "stats", SynchronizingControllerConfig: "controller",
  // 3.4.22 (Z36, Vonn: Warp is the launch look, Steam's "This game will use the Official Layout" screen is not wanted):
  // Steam's interstitials step no longer hands the screen back for good; Warp stays up through it (as the controller
  // step) until the game's window shows, the safety timeouts still apply, and B still closes it.
  ShowInterstitials: "controller", WaitingOnUserPrompts: "hand-back", ShowLaunchOption: "hand-back", ShowEula: "hand-back",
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

export type LaunchArt = { hero?: string[]; logo: string[]; name: string };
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
};
export type LaunchPhase = "" | "showing" | "ready" | "warp" | "cut";
export type LaunchScreen = {
  start(args: unknown[]): void; task(args: unknown[]): void; end(args: unknown[]): void; error(): void;
  lifetime(appid: number, running: boolean): void; blur(): void; close(reason: string): void;
  visible(): boolean; state(): { appid: number; step: string; running: boolean; ready: boolean; phase: LaunchPhase; progress: number };
};

export const LAUNCH_ROOT_ID = "core-launch-screen";
// The step text's crossfade, the logo's entrance settle and the hand-off warp (the mock-up's 5.3 s to 6.2 s).
export const STEP_FADE_MS = 180;
export const LOGO_SETTLE = 0.985;
export const WARP_MS = 900;
// How far the line has come at each of Steam's steps (it never goes back; the hand-off fills it).
export const STEP_PROGRESS: Record<keyof LaunchSteps, number> = {
  starting: 0.08, updating: 0.14, delayed: 0.18, license: 0.25, installing: 0.36, files: 0.48, cloud: 0.6, stats: 0.68,
  controller: 0.74, preparing: 0.8, confirm: 0.82, waitingGame: 0.9,
};
export const launchProgress = (previous: number, key: keyof LaunchSteps | "") =>
  Math.max(previous, key ? STEP_PROGRESS[key] ?? previous : previous);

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

const DISPLAY_FONT = `var(${CORE_FONT_DISPLAY_VAR},"${CORE_FONT_DISPLAY_FAMILY}","Rajdhani","Motiva Sans",Arial,sans-serif)`;

export const LAUNCH_CSS = `
#${LAUNCH_ROOT_ID}{position:fixed;inset:0;z-index:2147483600;background:#000;color:#D6DCE4;opacity:0;transition:opacity 220ms ease-out;pointer-events:auto;overflow:hidden;font-family:inherit}
#${LAUNCH_ROOT_ID}.core-ls-in{opacity:1}
#${LAUNCH_ROOT_ID}.core-ls-out{opacity:0;transition:opacity 450ms ease-in}
#${LAUNCH_ROOT_ID} .core-ls-stars{position:absolute;inset:0;width:100%;height:100%;display:block}
#${LAUNCH_ROOT_ID} .core-ls-center{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);width:min(56vw,900px);display:flex;flex-direction:column;align-items:center}
#${LAUNCH_ROOT_ID} .core-ls-logo{max-width:min(40vw,760px);max-height:22vh;object-fit:contain;opacity:0;transform:scale(${LOGO_SETTLE});transition:opacity 700ms cubic-bezier(.22,1,.36,1) 150ms,transform 700ms cubic-bezier(.22,1,.36,1) 150ms}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-logo.core-ls-loaded,#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-name{opacity:1;transform:scale(1)}
#${LAUNCH_ROOT_ID} .core-ls-name{font-size:4.4vh;font-weight:700;letter-spacing:.02em;text-align:center;color:#D6DCE4;opacity:0;transform:scale(${LOGO_SETTLE});transition:opacity 700ms cubic-bezier(.22,1,.36,1) 150ms,transform 700ms cubic-bezier(.22,1,.36,1) 150ms}
#${LAUNCH_ROOT_ID} .core-ls-line{position:relative;margin-top:3.7vh;width:min(22vw,420px);height:3px;border-radius:999px;overflow:hidden}
#${LAUNCH_ROOT_ID} .core-ls-line::before{content:"";position:absolute;left:0;right:0;top:.5px;height:2px;border-radius:999px;background:rgba(255,255,255,.12)}
#${LAUNCH_ROOT_ID} .core-ls-fill{position:absolute;left:0;top:0;height:3px;width:0;border-radius:999px;background:#E0314A;overflow:hidden;transition:width 600ms cubic-bezier(.65,0,.35,1)}
#${LAUNCH_ROOT_ID} .core-ls-fill::after{content:"";position:absolute;top:0;bottom:0;width:34%;left:-34%;background:linear-gradient(90deg,rgba(255,139,155,0),rgba(255,139,155,.85),rgba(255,139,155,0));animation:core-ls-sweep 1.6s cubic-bezier(.65,0,.35,1) infinite}
@keyframes core-ls-sweep{0%{left:-34%}100%{left:100%}}
#${LAUNCH_ROOT_ID} .core-ls-step{position:relative;margin-top:2.2vh;min-height:2.4vh;width:100%}
#${LAUNCH_ROOT_ID} .core-ls-step-text{position:absolute;left:0;right:0;top:0;text-align:center;white-space:nowrap;text-transform:uppercase;letter-spacing:.24em;font-family:${DISPLAY_FONT};font-weight:600;font-size:1.75vh;color:#9AA4AE;opacity:0;transition:opacity ${STEP_FADE_MS}ms ease-in-out}
#${LAUNCH_ROOT_ID} .core-ls-step-text.core-ls-step-on{opacity:1}
#${LAUNCH_ROOT_ID} .core-ls-hint{position:absolute;right:3.2vw;bottom:6.8vh;display:flex;align-items:center;gap:.9vh;font-family:${DISPLAY_FONT};font-weight:600;font-size:1.8vh;letter-spacing:.06em;color:#9AA4AE}
#${LAUNCH_ROOT_ID} .core-ls-glyph{width:2.6vh;height:2.6vh;display:block}
#${LAUNCH_ROOT_ID} .core-ls-cut{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-line,#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-step,#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-hint{opacity:0;transition:opacity calc(var(--core-ls-warp,${WARP_MS}ms) * .33) cubic-bezier(.65,0,.35,1)}
#${LAUNCH_ROOT_ID}.core-ls-warp .core-ls-center{opacity:0;transform:translate(-50%,-50%) scale(1.06);transition:opacity calc(var(--core-ls-warp,${WARP_MS}ms) * .6) cubic-bezier(.65,0,.35,1) calc(var(--core-ls-warp,${WARP_MS}ms) * .28),transform var(--core-ls-warp,${WARP_MS}ms) cubic-bezier(.55,.055,.675,.19)}
#${LAUNCH_ROOT_ID}.core-ls-cutting .core-ls-cut{opacity:1}
@media (prefers-reduced-motion: reduce){#${LAUNCH_ROOT_ID} .core-ls-logo,#${LAUNCH_ROOT_ID} .core-ls-name{transform:none!important;transition:opacity 300ms}#${LAUNCH_ROOT_ID} .core-ls-fill::after{animation:none}#${LAUNCH_ROOT_ID} .core-ls-fill{transition:none}}
`;

export function installLaunchScreen(deps: LaunchScreenDeps): LaunchScreen {
  const now = deps.now ?? (() => Date.now());
  const timers = deps.timers ?? { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: any) => clearTimeout(h) };
  let root: HTMLElement | undefined, rootDoc: Document | undefined;
  let appid = 0, step = "", running = false, ready = false, shownAt = 0, progress = 0, phase: LaunchPhase = "";
  let sky: { stop(): void; warp(lengthMs: number): void } | undefined;
  const handles: Record<string, any> = {};
  const arm = (name: string, ms: number, fn: () => void) => { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = timers.set(() => { handles[name] = undefined; fn(); }, Math.max(0, ms)); };
  const disarm = () => { for (const name of Object.keys(handles)) { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = undefined; } };
  const reducedNow = (doc?: Document) => {
    try { return deps.reduced ? deps.reduced() === true : doc?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; }
  };

  const setProgress = (value: number) => {
    progress = Math.max(progress, Math.min(1, value));
    const fill = root?.querySelector?.(".core-ls-fill") as HTMLElement | null;
    if (fill?.style) fill.style.width = `${(progress * 100).toFixed(1)}%`;
  };

  // The step: the old words fade out while the new ones fade in (STEP_FADE_MS), then the old are removed.
  const setStep = (key: keyof LaunchSteps | "") => {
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
    // The next frame: in (a style read first, so the transition runs from 0).
    void (next as any).offsetWidth;
    (doc.defaultView?.requestAnimationFrame ?? ((fn: () => void) => timers.set(fn, 16)))(() => next.classList?.add("core-ls-step-on"));
  };

  // Core's starfield on a canvas the size of the screen, backed at the device pixel ratio. Under reduced motion it is
  // drawn once and stands still. Nothing when the document has no 2D canvas.
  const startSky = (doc: Document, el: HTMLElement, reduced: boolean) => {
    const view: any = doc.defaultView;
    const canvas = el.querySelector?.(".core-ls-stars") as HTMLCanvasElement | null;
    if (!view || !canvas || typeof (canvas as any).getContext !== "function") return undefined;
    const field = createStarfield(STARFIELD_MAX_COUNT, "show");
    const clock = () => (typeof view.performance?.now === "function" ? view.performance.now() : now());
    let alive = true, last = clock(), warpFrom = 0, warpLength = 0, raf: any;
    const draw = () => {
      const width = view.innerWidth || el.clientWidth || 0, height = view.innerHeight || el.clientHeight || 0;
      const context = prepareSurface(canvas, width, height, Number(view.devicePixelRatio) || 1);
      if (!context) return;
      const t = clock(), dt = (t - last) / 1000;
      last = t;
      const frame = warpLength > 0 ? warpFrame((t - warpFrom) / warpLength) : undefined;
      if (!reduced) field.advance(dt, frame?.boost ?? 1);
      field.draw(context, width, height, { warp: frame?.streak ?? 0 });
    };
    const loop = () => { if (!alive) return; try { draw(); } catch { alive = false; return; } raf = view.requestAnimationFrame?.(loop); };
    try { draw(); } catch { return undefined; }
    if (!reduced && typeof view.requestAnimationFrame === "function") raf = view.requestAnimationFrame(loop);
    return {
      stop() { alive = false; try { if (raf !== undefined) view.cancelAnimationFrame?.(raf); } catch { /* Stopped. */ } },
      warp(lengthMs: number) { warpFrom = clock(); warpLength = Math.max(1, lengthMs); },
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
    el.innerHTML = `<canvas class="core-ls-stars" aria-hidden="true"></canvas>`
      + `<div class="core-ls-center">${art.name ? `<div class="core-ls-name" hidden>${esc(art.name)}</div>` : ""}<img class="core-ls-logo" alt="" hidden>`
      + `<div class="core-ls-line"><div class="core-ls-fill"></div></div><div class="core-ls-step" aria-live="polite"></div></div>`
      + `<div class="core-ls-hint">${CLOSE_GLYPH_SVG}<span>${esc(copy.close)}</span></div>`
      + `<div class="core-ls-cut"></div>`;
    (doc.body ?? doc.documentElement).appendChild(el);
    // Logo: the first source that loads; none, the game's name.
    const logo = el.querySelector(".core-ls-logo") as HTMLImageElement, name = el.querySelector(".core-ls-name") as HTMLElement | null;
    const tryLogo = (i: number) => { if (i >= art.logo.length) { if (name) name.hidden = false; return; } logo.onload = () => { logo.hidden = false; logo.classList.add("core-ls-loaded"); }; logo.onerror = () => tryLogo(i + 1); logo.src = art.logo[i]; };
    try { tryLogo(0); } catch { if (name) name.hidden = false; }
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
    if (!el) { stars?.stop(); return; }
    deps.log?.(`[Core] launch screen closed (${reason}, app ${was})`);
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
    if (!settings.enabled || standDown || !id) return;
    const doc = deps.doc();
    if (!doc) return;
    if (root) close("next launch");
    rootDoc = doc;
    try { root = render(doc, id); } catch (error) { root = undefined; deps.log?.(`[Core] launch screen could not be drawn`); return; }
    try { sky = startSky(doc, root, reducedNow(doc)); } catch { sky = undefined; }
    appid = id; shownAt = now(); running = false; ready = false; progress = 0; phase = "showing";
    setStep("starting");
    arm("failOpen", FAIL_OPEN_MS, () => close("fail-open"));
    if (settings.timeout_enabled) arm("timeout", settings.timeout_seconds * 1000, () => close("timeout"));
  };

  // The game is up: the exit delay runs (again from here, on every later blur, as before), its last stretch the warp.
  const finishSoon = (reason: string) => {
    if (!root || phase === "warp") return;
    ready = true; phase = "ready";
    setProgress(1);
    const delay = deps.settings().exit_delay_seconds * 1000;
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
    visible: () => !!root,
    state: () => ({ appid, step, running, ready, phase, progress }),
    start(args) { const { appid: id, launch } = launchStart(args); if (launch) show(id); },
    task(args) {
      if (!root) return;
      if (isCancelled(args)) { close("cancelled"); return; }
      const key = launchTask(args);
      if (key === "hand-back") close("Steam asks the user");
      else if (key !== undefined) setStep(key);
    },
    end(args) { if (!root) return; if (isCancelled(args)) close("cancelled"); else { setStep("waitingGame"); if (running) arm("grace", RUNNING_GRACE_MS, () => close("no window")); } },
    error() { close("error"); },
    lifetime(id, isRunning) {
      if (!root || (id && appid && id !== appid)) return;
      if (!isRunning) { close("game stopped"); return; }
      running = true;
      setStep("waitingGame");
      arm("grace", RUNNING_GRACE_MS, () => close("no window"));
    },
    // Big Picture lost the foreground: the game's window is up.
    blur() { if (root && now() - shownAt > CLOSE_IGNORE_MS) finishSoon("game ready"); },
    close(reason) { if (reason === "B" && now() - shownAt < CLOSE_IGNORE_MS) return; close(reason); },
  };
}

// Wires the screen to Steam: GameAction events, app lifetime, Big Picture's focus and the B button. Answers the undo.
export function wireLaunchScreen(screen: LaunchScreen, steam: any, doc: () => Document | undefined, gamepads: () => any[] = () => []): () => void {
  const releases: Array<() => void> = [];
  const keep = (registration: any) => {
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
  try { keep(apps?.RegisterForGameActionStart?.((...args: unknown[]) => { launching(launchStart(args).launch); screen.start(args); })); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionTaskChange?.((...args: unknown[]) => screen.task(args))); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionEnd?.((...args: unknown[]) => { launching(false); screen.end(args); })); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionShowError?.(() => { launching(false); screen.error(); })); } catch { /* Not on this client. */ }
  try { keep(sessions?.RegisterForAppLifetimeNotifications?.((note: any) => { launching(false); screen.lifetime(Number(note?.unAppID) || 0, !!note?.bRunning); })); } catch { /* Not on this client. */ }
  try {
    keep(input?.RegisterForControllerInputMessages?.(() => {
      if (!screen.visible()) return;
      let pads: any[] = [];
      try { pads = gamepads().filter(Boolean); } catch { pads = []; }
      const b = pads.some(pad => pad?.buttons?.[1]?.pressed);
      // Launch Curtain's rule, narrowed: B on a pad the browser sees (a stick moved there never closes); with no pad
      // the browser can see (the Steam Controller), its input closes.
      if (b || pads.length === 0) screen.close("B");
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
  bind();
  const rebind = setInterval(bind, 5000);
  return () => { clearInterval(rebind); unbind(); for (const release of releases.splice(0)) release(); screen.close("unload"); };
}
