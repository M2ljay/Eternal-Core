// Eternal Core 3.4.8: the sleep sequence, "TO BE CONTINUED" (docs/eternal/CORE-UI.md, "Sleep sequence"; the approved
// spec: docs/eternal/brand/gemini-sleep-sequence-2026-12-05.txt, Crimson Homage style, Cinematic pace, 3.85 s).
//
// When Sleep is chosen while Core UI is on (Steam's power menu, powerMenuPatch.ts; Quick Access > Core's Sleep button,
// ControlCenter.tsx), one canvas over Big Picture plays the sequence to pure black and only then calls Steam's suspend.
// Safety first, the animation second:
// - Sleep always happens. A missing document, no 2D canvas, a font that fails to load or any error while drawing calls
//   Steam's suspend at once; a watchdog calls it if the sequence has not ended within its length + 1.5 s.
// - Suspend is called once: one sequence at a time (pressing A again is ignored) and, after a suspend call, further
//   requests are ignored for SLEEP_COOLDOWN_MS of wall-clock time (a real sleep moves the clock on, so a wake re-arms it).
// - Never a stuck black screen: the overlay stays SLEEP_HOLD_MS after the suspend call (Steam's UI must not flash back
//   before Windows sleeps), then goes; it also goes on stop(), on plugin unload, on Steam's resume-from-suspend event,
//   when the window regains focus or visibility after losing it, and on a hard timeout.
// - Controller, keyboard and pointer input is swallowed while the overlay is up (capture listeners on the window, the
//   same preventDefault + stopPropagation Core's tour uses), so B or A does not act on Steam underneath. A press does not
//   cancel the sleep: Sleep was chosen. stop() (plugin unload) also still suspends if the call had not been made yet.
// - Reduced motion: a 0.65 s fade in and out with still stars, no shockwave and no collapse line.
import { CORE_FONT_DISPLAY_FAMILY, CORE_FONTS_STYLE_ID, coreFontsCss } from "./coreFonts";
import { FAMILY_EMBLEMS } from "./coreMarkArt";
import { sleepSequenceSetting } from "./corePowerSettings";

export const SLEEP_OVERLAY_ID = "core-sleep-sequence";
export const SLEEP_CINEMATIC = { total: 3.85, holdEnd: 2.8, collapseStart: 3.47 } as const;
export const SLEEP_REDUCED_TOTAL = 0.65;
export const SLEEP_HOLD_MS = 600;
export const SLEEP_WATCHDOG_GRACE_MS = 1500;
export const SLEEP_COOLDOWN_MS = 5000;
// After the watchdog and the hold, the overlay goes whatever else happened.
export const SLEEP_HARD_TIMEOUT_EXTRA_MS = 2000;
export const SLEEP_FONT = (px: number) => `600 ${px}px "${CORE_FONT_DISPLAY_FAMILY}", "Rajdhani", "Motiva Sans", sans-serif`;
export const SLEEP_EMBLEM_URI = "data:image/svg+xml," + encodeURIComponent(FAMILY_EMBLEMS.core.hero);
const CRIMSON = "#E0314A";
const TOP_STOPS: Array<[number, string]> = [[0, "#FF425C"], [0.38, "#E0314A"], [0.82, "#C21B35"], [1, "#8A0E22"]];
const BOT_STOPS: Array<[number, string]> = [[0, "#FF3B56"], [0.42, "#E0314A"], [0.84, "#BA1831"], [1, "#7F0C1E"]];
const SCALE_X = 0.86, SCALE_Y = 1.24;
const INPUT_EVENTS = ["keydown", "keyup", "keypress", "vgp_onbuttondown", "vgp_onbuttonup", "gamepadbuttondown", "gamepadbuttonup",
  "mousedown", "mouseup", "click", "dblclick", "contextmenu", "wheel", "pointerdown", "pointerup", "touchstart", "touchend"] as const;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : Number.isFinite(v) ? v : 0);
export const easeOutCubic = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
export const easeInOutCubic = (v: number) => { const x = clamp01(v); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

export function sleepDuration(reduced = false): number { return reduced ? SLEEP_REDUCED_TOTAL : SLEEP_CINEMATIC.total; }

export type SleepFrame = {
  t: number; total: number; black: boolean;
  starFade: number; starSpeed: number; bars: number;
  enter: number; exit: number; textAlpha: number; stampScale: number;
  botEnter: number; botAlpha: number; botStamp: number; tracking: number;
  oScale: number; oSpin: number;
  shock?: number; collapse?: number;
};

// Every number of one frame at t seconds (pure; the spec's curves).
export function sleepFrame(t: number, reduced = false): SleepFrame {
  if (reduced) {
    const total = SLEEP_REDUCED_TOTAL, fade = 0.25;
    const a = t < fade ? clamp01(t / fade) : clamp01((total - t) / fade);
    return { t, total, black: t >= total, starFade: a, starSpeed: 0, bars: 0.105, enter: 1, exit: 1 - a, textAlpha: a, stampScale: 1,
      botEnter: 1, botAlpha: a, botStamp: 1, tracking: 0.015, oScale: 1, oSpin: 0 };
  }
  const { total, holdEnd, collapseStart } = SLEEP_CINEMATIC;
  const starFade = t < holdEnd ? 1 : clamp01(1 - (t - holdEnd) / (total - holdEnd - 0.15));
  const starSpeed = 0.032 * Math.max(0.04, 1 - easeOutCubic(t / 1.4)) * starFade;
  const enter = easeOutCubic((t - 0.14) / 0.48);
  const exit = t < holdEnd ? 0 : easeInOutCubic((t - holdEnd) / (total - holdEnd - 0.26));
  const botEnter = easeOutCubic((t - 0.22) / 0.48);
  const breath = 0.5 + 0.5 * Math.sin(t * 3.4);
  const frame: SleepFrame = {
    t, total, black: t >= total, starFade, starSpeed, bars: 0.105 * easeOutCubic(t / 0.45),
    enter, exit, textAlpha: enter * (1 - exit), stampScale: 1.12 - 0.12 * enter,
    botEnter, botAlpha: botEnter * (1 - exit), botStamp: 1.12 - 0.12 * botEnter, tracking: 0.09 + (0.015 - 0.09) * botEnter,
    oScale: (0.76 + 0.24 * enter) * (1 + 0.022 * breath), oSpin: (1 - enter) * -0.5 + (t - 0.7) * 0.14,
  };
  if (t >= 0.22 && t <= 1.08) frame.shock = (t - 0.22) / 0.86;
  if (t >= collapseStart && t < total) frame.collapse = (t - collapseStart) / (total - collapseStart);
  return frame;
}

// ---- The starfield: 240 seeded stars (LCG, seed 23), about 4.8 % crimson, the rest platinum or white. ----
export type SleepStar = { x: number; y: number; z: number; crimson: boolean; tone: string };
export function createSleepStars(count = 240, seed = 23): { stars: SleepStar[]; next: () => number } {
  let state = seed >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const stars: SleepStar[] = [];
  for (let i = 0; i < count; i++) {
    const crimson = next() < 0.048;
    stars.push({ x: next() * 2 - 1, y: next() * 2 - 1, z: 0.1 + next() * 0.9, crimson, tone: crimson ? "224,49,74" : next() < 0.5 ? "226,232,242" : "255,255,255" });
  }
  return { stars, next };
}
export function stepSleepStars(field: { stars: SleepStar[]; next: () => number }, speed: number, dt: number) {
  if (!(speed > 0)) return;
  const step = speed * Math.min(0.05, Math.max(0, dt)) * 60;
  for (const star of field.stars) {
    star.z -= step;
    if (star.z <= 0.02 || Math.abs(star.x / star.z) > 4 || Math.abs(star.y / star.z) > 4) { star.z = 1; star.x = field.next() * 2 - 1; star.y = field.next() * 2 - 1; }
  }
}

type Ctx = CanvasRenderingContext2D;
function gradient(ctx: Ctx, size: number, stops: Array<[number, string]>) {
  const g = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
  for (const [at, colour] of stops) g.addColorStop(at, colour);
  return g;
}
// One string at the local origin (left, middle): outline with the crimson glow, the gradient fill, the top bevel rim.
function glyphs(ctx: Ctx, text: string, x: number, size: number, stops: Array<[number, string]>) {
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4, size * 0.048);
  ctx.strokeStyle = "#08090E";
  ctx.shadowColor = "rgba(224,49,74,0.45)";
  ctx.shadowBlur = 22;
  ctx.strokeText(text, x, 0);
  ctx.shadowBlur = 0;
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.fillStyle = gradient(ctx, size, stops);
  ctx.fillText(text, x, 0);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - size, -size * 0.6, size * 4 + size * text.length, size * 0.45);
  ctx.clip();
  ctx.strokeStyle = "rgba(255,155,170,0.35)";
  ctx.lineWidth = Math.max(1.2, size * 0.011);
  ctx.strokeText(text, x, 0);
  ctx.restore();
}

export type SleepScene = { width: number; height: number; stars?: SleepStar[]; emblem?: CanvasImageSource | null; reduced?: boolean };

// Draws one frame (CSS pixels; the caller set the device-pixel transform). Throws on a broken context: the player then
// sleeps at once.
export function drawSleepFrame(ctx: Ctx, scene: SleepScene, f: SleepFrame) {
  const { width: w, height: h } = scene;
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  if (f.black) return;
  const cx = w / 2, cy = h * 0.49;
  // Stars.
  if (scene.stars && f.starFade > 0) {
    const sx = w * 0.25, sy = h * 0.25, mx = w / 2, my = h / 2;
    for (const star of scene.stars) {
      const px = mx + (star.x / star.z) * sx, py = my + (star.y / star.z) * sy;
      if (px < 0 || py < 0 || px > w || py > h) continue;
      const depth = 1 - star.z;
      ctx.fillStyle = `rgba(${star.tone},${(Math.min(1, 0.25 + depth * 1.2) * f.starFade).toFixed(3)})`;
      const r = Math.max(0.5, depth * 2.2);
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
  }
  // Cinema bars.
  const bar = h * f.bars;
  if (bar > 0) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, bar);
    ctx.fillRect(0, h - bar, w, bar);
    ctx.fillStyle = `rgba(255,255,255,${(0.07 * f.starFade).toFixed(3)})`;
    ctx.fillRect(0, bar - 1, w, 1);
    ctx.fillRect(0, h - bar, w, 1);
  }
  const unit = Math.min(w, h);
  const topFont = Math.round(Math.min(235, Math.max(72, unit * 0.255)));
  const botFont = Math.round(Math.min(212, Math.max(64, unit * 0.235)));
  const rowGap = topFont * 0.62, topY = cy - rowGap * 0.92, botY = cy + rowGap * 0.96;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  // Top row: T [Core emblem] BE.
  if (f.textAlpha > 0.001) {
    ctx.font = SLEEP_FONT(topFont);
    const wT = ctx.measureText("T").width * SCALE_X, wBE = ctx.measureText("BE").width * SCALE_X;
    const emblemH = topFont * 1.18, emblemW = emblemH * 0.88, tightGap = topFont * 0.03, wordSpace = topFont * 0.22;
    const total = wT + tightGap + emblemW + wordSpace + wBE;
    const fit = Math.min(1, (w * 0.86) / Math.max(1, total));
    const left = -total / 2, oCX = left + wT + tightGap + emblemW / 2, oCY = -topFont * 0.02;
    ctx.save();
    ctx.translate(cx, topY);
    ctx.scale(f.stampScale * fit, f.stampScale * fit);
    ctx.globalAlpha = f.textAlpha;
    const glow = ctx.createRadialGradient(oCX, oCY, 0, oCX, oCY, emblemH * 1.15);
    glow.addColorStop(0, "rgba(224,49,74,0.52)"); glow.addColorStop(0.5, "rgba(224,49,74,0.14)"); glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(oCX - emblemH * 1.15, oCY - emblemH * 1.15, emblemH * 2.3, emblemH * 2.3);
    if (f.shock !== undefined && !scene.reduced) {
      const rk = clamp01(f.shock);
      ctx.save();
      ctx.globalAlpha = (1 - rk) * 0.72;
      ctx.strokeStyle = CRIMSON;
      ctx.lineWidth = 4 * (1 - rk * 0.55);
      ctx.beginPath();
      ctx.arc(oCX, oCY, emblemH * (0.45 + 0.95 * easeOutCubic(rk)), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save(); ctx.scale(SCALE_X, SCALE_Y); glyphs(ctx, "T", left / SCALE_X, topFont, TOP_STOPS); ctx.restore();
    ctx.save(); ctx.scale(SCALE_X, SCALE_Y); glyphs(ctx, "BE", (left + wT + tightGap + emblemW + wordSpace) / SCALE_X, topFont, TOP_STOPS); ctx.restore();
    const img = scene.emblem as any;
    if (img && (img.complete === undefined || img.complete) && (img.naturalWidth === undefined || img.naturalWidth > 0)) {
      const s = emblemH * 1.06 * f.oScale;
      ctx.save();
      ctx.translate(oCX, oCY);
      ctx.rotate(f.oSpin);
      ctx.shadowBlur = 26;
      ctx.shadowColor = "rgba(224,49,74,0.55)";
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
    ctx.restore();
  }
  // Bottom row: CONTINUED, tracking tightening as it lands.
  if (f.botAlpha > 0.001) {
    ctx.font = SLEEP_FONT(botFont);
    const letters = "CONTINUED".split("");
    const widths = letters.map(letter => ctx.measureText(letter).width * SCALE_X);
    const tracking = f.tracking * botFont;
    const totalBotW = widths.reduce((sum, v) => sum + v, 0) + tracking * (letters.length - 1);
    const fit = Math.min(1, (w * 0.86) / Math.max(1, totalBotW));
    ctx.save();
    ctx.translate(cx, botY);
    ctx.scale(f.botStamp * fit, f.botStamp * fit);
    ctx.globalAlpha = f.botAlpha;
    let x = -totalBotW / 2;
    letters.forEach((letter, index) => {
      ctx.save(); ctx.scale(SCALE_X, SCALE_Y); glyphs(ctx, letter, x / SCALE_X, botFont, BOT_STOPS); ctx.restore();
      x += widths[index] + tracking;
    });
    ctx.restore();
  }
  // The OLED collapse line, resolving to pure black.
  if (f.collapse !== undefined && !scene.reduced) {
    const ck = clamp01(f.collapse);
    ctx.save();
    ctx.globalAlpha = Math.sin(ck * Math.PI) * 0.9;
    ctx.fillStyle = "#FFFFFF";
    ctx.shadowColor = CRIMSON;
    ctx.shadowBlur = 16;
    const beam = w * 0.42 * (1 - easeInOutCubic(ck));
    ctx.fillRect(w / 2 - beam / 2, h / 2 - 1.2, beam, 2.4);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 4.5 * (1 - ck * 0.7), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

// ---- The player ----
export type CoreSleepDeps = {
  doc: Document;
  onSuspend: () => void;
  reduced?: boolean;
  log?: (line: string) => void;
  // Documents whose input is swallowed as well (the window the button was pressed in, e.g. Quick Access).
  inputDocs?: Array<Document | undefined | null>;
  // Steam's resume-from-suspend registration: the overlay goes the moment the PC wakes.
  onWake?: (listener: () => void) => (() => void) | undefined | void;
  // Test seams.
  now?: () => number;
  wall?: () => number;
  raf?: (fn: (time: number) => void) => number;
  cancelRaf?: (handle: number) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};
export type CoreSleepPlayer = { done: Promise<"finished" | "stopped">; stop(): void };

let active: CoreSleepPlayer | undefined;
let lastSuspendAt = -Infinity;
const emblems = new WeakMap<object, HTMLImageElement>();

export function coreSleepActive(): boolean { return !!active; }
export function stopCoreSleep() { try { active?.stop(); } catch { /* Gone. */ } }
// Tests only: forget the lock and the cooldown.
export function resetCoreSleepForTests() { active = undefined; lastSuspendAt = -Infinity; }

const wallClock = () => Date.now();
// Calls Steam's suspend unless one was called in the last SLEEP_COOLDOWN_MS (mashing A, a queued press).
function guardedSuspend(suspend: () => void, wall: () => number, log?: (line: string) => void): boolean {
  const at = wall();
  if (at - lastSuspendAt < SLEEP_COOLDOWN_MS) { log?.("[Core] Sleep: suspend already requested, ignored"); return false; }
  lastSuspendAt = at;
  try { suspend(); } catch (error) { log?.(`[Core] Sleep: Steam's suspend failed: ${String(error)}`); }
  return true;
}
function inCooldown(wall: () => number) { return wall() - lastSuspendAt < SLEEP_COOLDOWN_MS; }

// 3.5.2 (4K icons): the sleep sequence draws Core's mark and the CORE ... CONTINUED letters into its canvas, so the canvas is
// backed at the TV's full device pixel ratio (2.85 at 3840 x 2160); at the old cap of 2 the mark was upscaled and soft.
export const SLEEP_MAX_DPR = 3;
function emblemFor(doc: Document): HTMLImageElement | undefined {
  const view = doc.defaultView as any;
  if (!view) return undefined;
  const cached = emblems.get(view);
  if (cached) return cached;
  try {
    const Ctor = view.Image;
    if (typeof Ctor !== "function") return undefined;
    const img: HTMLImageElement = new Ctor();
    img.decoding = "async";
    img.src = SLEEP_EMBLEM_URI;
    emblems.set(view, img);
    return img;
  } catch { return undefined; }
}

function ensureFonts(doc: Document) {
  if (doc.getElementById(CORE_FONTS_STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = CORE_FONTS_STYLE_ID;
  style.textContent = coreFontsCss();
  (doc.head ?? doc.documentElement).appendChild(style);
}

export function playCoreSleep(deps: CoreSleepDeps): CoreSleepPlayer {
  if (active) { deps.log?.("[Core] Sleep sequence already playing; ignored"); return active; }
  const wall = deps.wall ?? wallClock;
  if (inCooldown(wall)) { deps.log?.("[Core] Sleep: suspend already requested, ignored"); return { done: Promise.resolve("stopped"), stop() {} }; }
  const { doc } = deps;
  const view = (doc.defaultView ?? (globalThis as any)) as Window & typeof globalThis;
  const now = deps.now ?? (() => { try { return view.performance.now(); } catch { return Date.now(); } });
  const raf = deps.raf ?? ((fn) => view.requestAnimationFrame(fn));
  const cancelRaf = deps.cancelRaf ?? ((handle) => view.cancelAnimationFrame(handle));
  const setTimer = deps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((handle) => clearTimeout(handle as any));
  const log = deps.log;
  let reduced = false;
  try { reduced = deps.reduced ?? view.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { reduced = deps.reduced === true; }
  const total = sleepDuration(reduced);

  let resolve!: (how: "finished" | "stopped") => void;
  const done = new Promise<"finished" | "stopped">(r => { resolve = r; });
  let suspended = false, finished = false, handle = 0, sawAway = false;
  let overlay: HTMLElement | undefined;
  const timers: unknown[] = [];
  const removers: Array<() => void> = [];
  const player: CoreSleepPlayer = { done, stop: () => finish("stopped", true) };
  active = player;

  const suspendNow = (why: string) => {
    if (suspended) return;
    suspended = true;
    log?.(`[Core] Sleep sequence: suspend (${why})`);
    guardedSuspend(deps.onSuspend, wall, log);
  };
  function finish(how: "finished" | "stopped", suspendIfNeeded: boolean) {
    if (finished) return;
    if (suspendIfNeeded) suspendNow(how === "stopped" ? "stopped" : "cleanup");
    finished = true;
    try { cancelRaf(handle); } catch { /* No frame pending. */ }
    for (const timer of timers) { try { clearTimer(timer); } catch { /* Gone. */ } }
    for (const remove of removers.splice(0)) { try { remove(); } catch { /* Gone with its window. */ } }
    try { overlay?.remove(); } catch { /* Gone with its window. */ }
    if (active === player) active = undefined;
    log?.(`[Core] Sleep sequence ${how}`);
    resolve(how);
  }
  // Suspend now, keep the black overlay for the hold, then clean up.
  const sleepAndHold = (why: string) => {
    if (suspended || finished) return;
    try { cancelRaf(handle); } catch { /* No frame pending. */ }
    suspendNow(why);
    timers.push(setTimer(() => finish("finished", false), SLEEP_HOLD_MS));
  };

  try {
    // Watchdog and hard timeout first, so nothing below can leave Steam awake or the screen black.
    timers.push(setTimer(() => sleepAndHold("watchdog"), total * 1000 + SLEEP_WATCHDOG_GRACE_MS));
    timers.push(setTimer(() => finish("finished", true), total * 1000 + SLEEP_WATCHDOG_GRACE_MS + SLEEP_HOLD_MS + SLEEP_HARD_TIMEOUT_EXTRA_MS));
    doc.getElementById(SLEEP_OVERLAY_ID)?.remove();
    overlay = doc.createElement("div");
    overlay.id = SLEEP_OVERLAY_ID;
    overlay.setAttribute("data-core-sleep", reduced ? "reduced" : "cinematic");
    overlay.setAttribute("aria-hidden", "true");
    overlay.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;background:#000;pointer-events:all;contain:strict;overflow:hidden;cursor:none");
    const canvas = doc.createElement("canvas");
    canvas.setAttribute("style", "position:absolute;inset:0;width:100%;height:100%;display:block");
    overlay.appendChild(canvas);
    (doc.body ?? doc.documentElement).appendChild(overlay);

    // Input: swallowed, never a cancel.
    const swallow = (event: Event) => { try { event.preventDefault(); event.stopImmediatePropagation(); } catch { /* Odd event. */ } };
    const windows = new Set<any>([view]);
    for (const other of deps.inputDocs ?? []) { try { if (other?.defaultView) windows.add(other.defaultView); } catch { /* Gone. */ } }
    for (const win of windows) {
      for (const name of INPUT_EVENTS) {
        try { win.addEventListener(name, swallow, true); removers.push(() => win.removeEventListener(name, swallow, true)); } catch { /* Not a window. */ }
      }
    }
    // Wake: Steam's resume event, or focus / visibility back after the suspend call took them away.
    const away = () => { if (suspended) sawAway = true; };
    const back = () => { if (suspended && sawAway && (doc.visibilityState === undefined || doc.visibilityState !== "hidden")) finish("finished", false); };
    const onVisibility = () => { if (doc.visibilityState === "hidden") away(); else back(); };
    try {
      doc.addEventListener("visibilitychange", onVisibility);
      view.addEventListener("blur", away);
      view.addEventListener("focus", back);
      removers.push(() => doc.removeEventListener("visibilitychange", onVisibility), () => view.removeEventListener("blur", away), () => view.removeEventListener("focus", back));
    } catch { /* The timers stand. */ }
    try {
      const unregister = deps.onWake?.(() => { if (suspended) finish("finished", false); });
      if (typeof unregister === "function") removers.push(unregister);
    } catch { /* The timers stand. */ }

    const ctx = canvas.getContext("2d");
    if (!ctx) { log?.("[Core] Sleep sequence: no 2D canvas, sleeping at once"); sleepAndHold("no canvas"); return player; }
    ensureFonts(doc);
    try {
      const loading = (doc as any).fonts?.load?.(`600 120px "${CORE_FONT_DISPLAY_FAMILY}"`);
      if (loading && typeof loading.then === "function") {
        loading.then((faces: unknown) => {
          if (Array.isArray(faces) && faces.length === 0) { log?.("[Core] Sleep sequence: Core Display did not load, sleeping at once"); sleepAndHold("font"); }
        }, (error: unknown) => { log?.(`[Core] Sleep sequence: font failed (${String(error)}), sleeping at once`); sleepAndHold("font"); });
      }
    } catch (error) { log?.(`[Core] Sleep sequence: font failed (${String(error)}), sleeping at once`); sleepAndHold("font"); return player; }
    const emblem = emblemFor(doc);
    const field = createSleepStars();
    const start = now();
    let last = start, cssW = 0, cssH = 0, dpr = 1;
    const fit = () => {
      const width = Math.max(1, Math.round(view.innerWidth || doc.documentElement?.clientWidth || 1920));
      const height = Math.max(1, Math.round(view.innerHeight || doc.documentElement?.clientHeight || 1080));
      const ratio = Math.min(view.devicePixelRatio || 1, SLEEP_MAX_DPR);
      if (width === cssW && height === cssH && ratio === dpr) return;
      cssW = width; cssH = height; dpr = ratio;
      canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    };
    const frame = (at: number) => {
      const t = Math.max(0, (at - start) / 1000);
      fit();
      const f = sleepFrame(t, reduced);
      stepSleepStars(field, f.starSpeed, (at - last) / 1000);
      last = at;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSleepFrame(ctx, { width: cssW, height: cssH, stars: field.stars, emblem, reduced }, f);
      return f;
    };
    const tick = () => {
      if (finished || suspended) return;
      try {
        const f = frame(now());
        if (f.black) { sleepAndHold("finished"); return; }
      } catch (error) { log?.(`[Core] Sleep sequence: drawing failed (${String(error)}), sleeping at once`); sleepAndHold("error"); return; }
      handle = raf(tick);
    };
    frame(start);
    handle = raf(tick);
  } catch (error) {
    log?.(`[Core] Sleep sequence failed (${String(error)}), sleeping at once`);
    sleepAndHold("error");
  }
  return player;
}

// `sequence`: false plays no sequence (Settings > Power > Sleep animation off); left out, the saved setting decides.
export type CoreSleepOptions = Omit<Partial<CoreSleepDeps>, "doc" | "onSuspend" | "log"> & { closeMenus?: () => void; sequence?: boolean };

// Steam's resume-from-suspend registration, when Steam has it.
export function steamOnWake(listener: () => void): (() => void) | undefined {
  try {
    const registration = (globalThis as any).SteamClient?.System?.RegisterForOnResumeFromSuspend?.(listener);
    return () => { try { registration?.unregister?.(); } catch { /* Gone. */ } };
  } catch { return undefined; }
}
// Big Picture's own document (the main GamepadUI window).
export function bigPictureDoc(): Document | undefined {
  try { return (globalThis as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; }
}

// Plays the sequence on `doc` and then suspends; without a document, or if the player cannot start, suspends directly.
export function triggerCoreSleep(doc: Document | undefined, suspend: () => void, log?: (line: string) => void, options: CoreSleepOptions = {}) {
  const wall = options.wall ?? wallClock;
  if (active) { log?.("[Core] Sleep sequence already playing; ignored"); return; }
  if (inCooldown(wall)) { log?.("[Core] Sleep: suspend already requested, ignored"); return; }
  // Quick Access and the Steam menu are windows above Big Picture: closed so the sequence is seen (and not stacked over).
  try { options.closeMenus?.(); } catch { /* Steam closes them itself on sleep. */ }
  // 3.5: Settings > Power > Sleep animation off: Steam's suspend at once (the cooldown still guards a double press).
  if (options.sequence === false || (options.sequence === undefined && !sleepSequenceSetting.get())) { log?.("[Core] Sleep animation off: sleeping at once"); guardedSuspend(suspend, wall, log); return; }
  if (!doc) { log?.("[Core] Sleep sequence: no Big Picture document, sleeping at once"); guardedSuspend(suspend, wall, log); return; }
  try {
    const { closeMenus: _closeMenus, sequence: _sequence, ...rest } = options;
    playCoreSleep({ onWake: steamOnWake, ...rest, doc, onSuspend: suspend, log });
  } catch (error) {
    log?.(`[Core] Sleep sequence unavailable (${String(error)}), sleeping at once`);
    const playing = active as CoreSleepPlayer | undefined;
    if (playing) { try { playing.stop(); } catch { /* Gone. */ } }
    else guardedSuspend(suspend, wall, log);
  }
}
