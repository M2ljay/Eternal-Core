// Eternal Core 3.4.5 (Vonn's decision: fold Launch Curtain into Core): Core's launch screen. From the moment Steam starts
// launching a game until the game's window takes over, Big Picture shows Core's screen instead of desktop flashes and
// launcher windows: the game's hero art darkened, its logo (or name), Core's emblem and a crimson line that runs while
// Steam works, with what Steam is doing under it when "Launch steps" is on. B closes it at any time. Settings: Core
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

export type LaunchSettings = { enabled: boolean; launch_info: boolean; timeout_enabled: boolean; timeout_seconds: number; exit_delay_seconds: number; imported_from?: string };
export const DEFAULT_LAUNCH_SETTINGS: LaunchSettings = { enabled: true, launch_info: true, timeout_enabled: false, timeout_seconds: 50, exit_delay_seconds: 3 };
export const FAIL_OPEN_MS = 75_000;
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
  ShowInterstitials: "hand-back", WaitingOnUserPrompts: "hand-back", ShowLaunchOption: "hand-back", ShowEula: "hand-back",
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

export type LaunchArt = { hero: string[]; logo: string[]; name: string };
export type LaunchScreenDeps = {
  settings: () => LaunchSettings;
  standDown: () => boolean;
  copy: () => LaunchCopy;
  art: (appid: number) => LaunchArt;
  // Big Picture's main document.
  doc: () => Document | undefined;
  emblem: (size: number) => string;
  now?: () => number;
  timers?: { set: (fn: () => void, ms: number) => any; clear: (handle: any) => void };
  log?: (line: string) => void;
};
export type LaunchScreen = {
  start(args: unknown[]): void; task(args: unknown[]): void; end(args: unknown[]): void; error(): void;
  lifetime(appid: number, running: boolean): void; blur(): void; close(reason: string): void;
  visible(): boolean; state(): { appid: number; step: string; running: boolean; ready: boolean };
};

export const LAUNCH_ROOT_ID = "core-launch-screen";

const esc = (value: string) => String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]!));
const cssUrl = (value: string) => `url("${String(value).replace(/["\\\n\r]/g, "")}")`;

export const LAUNCH_CSS = `
#${LAUNCH_ROOT_ID}{position:fixed;inset:0;z-index:2147483600;background:#050608;color:#D6DCE4;opacity:0;transition:opacity 220ms ease-out;pointer-events:auto;overflow:hidden;font-family:inherit}
#${LAUNCH_ROOT_ID}.core-ls-in{opacity:1}
#${LAUNCH_ROOT_ID}.core-ls-out{opacity:0;transition:opacity 450ms ease-in}
#${LAUNCH_ROOT_ID} .core-ls-hero{position:absolute;inset:-3%;background-size:cover;background-position:center;opacity:0;filter:saturate(.85) brightness(.42);transform:scale(1.04);transition:opacity 600ms ease-out,transform 9s linear}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-hero.core-ls-loaded{opacity:1;transform:scale(1)}
#${LAUNCH_ROOT_ID} .core-ls-shade{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 45%,rgba(5,6,8,.15) 0%,rgba(5,6,8,.75) 70%,#050608 100%)}
#${LAUNCH_ROOT_ID} .core-ls-center{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:min(56vw,900px);display:flex;flex-direction:column;align-items:center;gap:3.2vh}
#${LAUNCH_ROOT_ID} .core-ls-logo{max-width:100%;max-height:26vh;object-fit:contain;filter:drop-shadow(0 6px 22px rgba(0,0,0,.65));opacity:0;transform:translateY(8px);transition:opacity 420ms ease-out 120ms,transform 520ms ease-out 120ms}
#${LAUNCH_ROOT_ID}.core-ls-in .core-ls-logo.core-ls-loaded{opacity:1;transform:none}
#${LAUNCH_ROOT_ID} .core-ls-name{font-size:4.4vh;font-weight:700;letter-spacing:.02em;text-align:center;color:#D6DCE4;text-shadow:0 4px 18px rgba(0,0,0,.7)}
#${LAUNCH_ROOT_ID} .core-ls-line{position:relative;width:min(30vw,420px);height:3px;border-radius:999px;background:rgba(214,220,228,.14);overflow:hidden}
#${LAUNCH_ROOT_ID} .core-ls-line::after{content:"";position:absolute;top:0;bottom:0;width:38%;border-radius:999px;background:#E0314A;animation:core-ls-run 1.4s cubic-bezier(.45,0,.2,1) infinite}
@keyframes core-ls-run{0%{left:-38%}100%{left:100%}}
#${LAUNCH_ROOT_ID} .core-ls-step{min-height:2.6vh;font-size:2.1vh;color:#A9B2BC;letter-spacing:.03em;text-align:center;transition:opacity 200ms}
#${LAUNCH_ROOT_ID} .core-ls-emblem{position:absolute;left:50%;bottom:6.5vh;transform:translateX(-50%);width:5.4vh;height:5.4vh;opacity:.9}
#${LAUNCH_ROOT_ID} .core-ls-emblem svg{width:100%;height:100%;display:block}
#${LAUNCH_ROOT_ID} .core-ls-hint{position:absolute;right:3.2vw;bottom:6.8vh;display:flex;align-items:center;gap:.8vh;font-size:1.8vh;color:#A9B2BC}
#${LAUNCH_ROOT_ID} .core-ls-b{display:inline-flex;align-items:center;justify-content:center;width:2.8vh;height:2.8vh;border-radius:50%;background:#2A2F36;color:#D6DCE4;font-weight:700;font-size:1.5vh}
@media (prefers-reduced-motion: reduce){#${LAUNCH_ROOT_ID} .core-ls-line::after{animation-duration:3s}#${LAUNCH_ROOT_ID} .core-ls-hero{transition:opacity 300ms}}
`;

export function installLaunchScreen(deps: LaunchScreenDeps): LaunchScreen {
  const now = deps.now ?? (() => Date.now());
  const timers = deps.timers ?? { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (h: any) => clearTimeout(h) };
  let root: HTMLElement | undefined;
  let appid = 0, step = "", running = false, ready = false, shownAt = 0;
  const handles: Record<string, any> = {};
  const arm = (name: string, ms: number, fn: () => void) => { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = timers.set(() => { handles[name] = undefined; fn(); }, Math.max(0, ms)); };
  const disarm = () => { for (const name of Object.keys(handles)) { if (handles[name] !== undefined) timers.clear(handles[name]); handles[name] = undefined; } };

  const setStep = (key: keyof LaunchSteps | "") => {
    step = key;
    if (!root) return;
    const line = root.querySelector?.(".core-ls-step") as HTMLElement | null;
    if (line) line.textContent = key && deps.settings().launch_info ? deps.copy().steps[key] : "";
  };

  const render = (doc: Document, id: number) => {
    const art = (() => { try { return deps.art(id); } catch { return { hero: [], logo: [], name: "" }; } })();
    const copy = deps.copy();
    let style = doc.getElementById(`${LAUNCH_ROOT_ID}-style`);
    if (!style) { style = doc.createElement("style"); style.id = `${LAUNCH_ROOT_ID}-style`; style.textContent = LAUNCH_CSS; (doc.head ?? doc.documentElement).appendChild(style); }
    doc.getElementById(LAUNCH_ROOT_ID)?.remove();
    const el = doc.createElement("div");
    el.id = LAUNCH_ROOT_ID;
    el.setAttribute("data-core-launch-screen", String(id));
    el.setAttribute("role", "status");
    el.innerHTML = `<div class="core-ls-hero"></div><div class="core-ls-shade"></div>`
      + `<div class="core-ls-center">${art.name ? `<div class="core-ls-name" hidden>${esc(art.name)}</div>` : ""}<img class="core-ls-logo" alt="" hidden>`
      + `<div class="core-ls-line"></div><div class="core-ls-step"></div></div>`
      + `<div class="core-ls-emblem">${deps.emblem(64)}</div>`
      + `<div class="core-ls-hint"><span class="core-ls-b">B</span><span>${esc(copy.close)}</span></div>`;
    (doc.body ?? doc.documentElement).appendChild(el);
    // Hero: the first source that loads; none, the dark backdrop stays.
    const hero = el.querySelector(".core-ls-hero") as HTMLElement;
    const tryHero = (i: number) => { if (i >= art.hero.length) return; const img = new (doc.defaultView as any ?? globalThis).Image(); img.onload = () => { hero.style.backgroundImage = cssUrl(art.hero[i]); hero.classList.add("core-ls-loaded"); }; img.onerror = () => tryHero(i + 1); img.src = art.hero[i]; };
    // Logo: the first source that loads; none, the game's name.
    const logo = el.querySelector(".core-ls-logo") as HTMLImageElement, name = el.querySelector(".core-ls-name") as HTMLElement | null;
    const tryLogo = (i: number) => { if (i >= art.logo.length) { if (name) name.hidden = false; return; } logo.onload = () => { logo.hidden = false; logo.classList.add("core-ls-loaded"); }; logo.onerror = () => tryLogo(i + 1); logo.src = art.logo[i]; };
    try { tryHero(0); } catch { /* Backdrop only. */ }
    try { tryLogo(0); } catch { if (name) name.hidden = false; }
    // Next frame: the fade in.
    (doc.defaultView?.requestAnimationFrame ?? ((fn: () => void) => timers.set(fn, 16)))(() => el.classList.add("core-ls-in"));
    return el;
  };

  const close = (reason: string) => {
    disarm();
    const el = root;
    root = undefined;
    const was = appid;
    appid = 0; step = ""; running = false; ready = false;
    if (!el) return;
    deps.log?.(`[Core] launch screen closed (${reason}, app ${was})`);
    try { el.classList.remove("core-ls-in"); el.classList.add("core-ls-out"); } catch { /* Removed below. */ }
    timers.set(() => { try { el.remove(); } catch { /* Gone with the page. */ } }, 480);
  };

  const show = (id: number) => {
    const settings = deps.settings();
    let standDown = false;
    try { standDown = deps.standDown(); } catch { standDown = true; }
    if (!settings.enabled || standDown || !id) return;
    const doc = deps.doc();
    if (!doc) return;
    if (root) close("next launch");
    try { root = render(doc, id); } catch (error) { root = undefined; deps.log?.(`[Core] launch screen could not be drawn`); return; }
    appid = id; shownAt = now(); running = false; ready = false;
    setStep("starting");
    arm("failOpen", FAIL_OPEN_MS, () => close("fail-open"));
    if (settings.timeout_enabled) arm("timeout", settings.timeout_seconds * 1000, () => close("timeout"));
  };

  const finishSoon = (reason: string) => { if (!root) return; ready = true; arm("finish", deps.settings().exit_delay_seconds * 1000, () => close(reason)); };

  return {
    visible: () => !!root,
    state: () => ({ appid, step, running, ready }),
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
  try { keep(apps?.RegisterForGameActionStart?.((...args: unknown[]) => screen.start(args))); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionTaskChange?.((...args: unknown[]) => screen.task(args))); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionEnd?.((...args: unknown[]) => screen.end(args))); } catch { /* Not on this client. */ }
  try { keep(apps?.RegisterForGameActionShowError?.(() => screen.error())); } catch { /* Not on this client. */ }
  try { keep(sessions?.RegisterForAppLifetimeNotifications?.((note: any) => screen.lifetime(Number(note?.unAppID) || 0, !!note?.bRunning))); } catch { /* Not on this client. */ }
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
