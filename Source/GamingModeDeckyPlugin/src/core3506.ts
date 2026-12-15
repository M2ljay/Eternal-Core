// Eternal Core 3.5.6: performance and fixes from Vonn's 3.5.5 tours and Gemini's review of them (docs/eternal/CORE-UI.md,
// "3.5.6 performance and fixes"). Evidence: work/tour355/a (UI tour), work/tour355/g (in-game tour), agent.log and
// core-smoke.json of 14 Dec.
//
// Pure: no imports, no DOM types at run time; tests/core3506.test.mjs loads it alone. coreUi.ts, coreFocusStrip.ts,
// coreUiTour.ts, coreUiChecks.ts, core3505Smoke.ts and CoreUiTourPanel.tsx use it.

// ---- Item 1: the starfield's redraw rate ----
// The tour's game pages drew the stars up to 115 times a second (game-steam-mods-2: stars-paint 36.8 ms/s): two surfaces
// at the 60 fps cap on a 120 Hz TV. The field drifts at 0.022 depth a second, so 30 redraws a second look the same at rest.
export const STAR_UI_FPS = 30;
// After a press (a focus move or a key) the stars hold still this long, like after a scroll (STAR_SCROLL_HOLD_MS), so
// the frame goes to the page that moves.
export const STAR_INPUT_HOLD_MS = 180;
// Whether a frame may draw the stars: at most `fps` a second (one millisecond of slack for the frame clock's jitter).
export function starFrameDue(now: number, last: number | undefined, fps = STAR_UI_FPS): boolean {
  if (last === undefined || !Number.isFinite(last)) return true;
  return now - last >= 1000 / fps - 1;
}
// Whether the stars hold still now: a scroll or a press in the last hold window.
export function starsHeldByInput(seen: { now: number; scrollAt: number; inputAt: number; scrollHoldMs?: number; inputHoldMs?: number }): boolean {
  const scroll = seen.scrollHoldMs ?? STAR_INPUT_HOLD_MS, input = seen.inputHoldMs ?? STAR_INPUT_HOLD_MS;
  return seen.now - seen.scrollAt < scroll || seen.now - seen.inputAt < input;
}

// ---- Items 2 and 4: the DOM pass in slices ----
// A pass that follows the page (a DOM change, a resize, the settle passes after a route change, Core UI's first pass at
// install) runs in slices of at most PASS_FRAME_BUDGET_MS, one slice a frame, so it never holds a frame for its whole
// length (3.5.5: about 20 ms a pass on the Library, 248 ms for Core UI's install). A route change's own pass is never
// sliced: it runs before the new page's first frame paints (3.4.22 Z23), so the page never shows Steam's look first.
export const PASS_FRAME_BUDGET_MS = 4;
export function passSliced(reason: string): boolean {
  return reason === "mutation" || reason === "has-budget" || reason === "resize" || reason === "install" || /-settle$/.test(reason);
}
// Runs `steps` (an iterator whose every `next()` is one part of the work) within `budgetMs` per slice; the rest waits
// for `later` (the next frame). A newer run cancels the one in flight (the newer pass does everything again). `done`
// runs once after the last step. Answers the cancel.
export type Slicer = { run(steps: Iterator<unknown>, done?: () => void, sliced?: boolean): void; cancel(): void; pending(): boolean };
export function createSlicer(deps: { now: () => number; later: (run: () => void) => any; cancel?: (handle: any) => void; budgetMs?: number; wrap?: (slice: () => void) => void }): Slicer {
  let token = 0, handle: any, waiting = false;
  const budget = deps.budgetMs ?? PASS_FRAME_BUDGET_MS;
  const wrap = deps.wrap ?? (slice => slice());
  const stop = () => { if (waiting && handle !== undefined) { try { deps.cancel?.(handle); } catch { /* Gone. */ } } handle = undefined; waiting = false; };
  return {
    run(steps, done, sliced = true) {
      stop();
      const mine = ++token;
      const slice = (first: boolean) => {
        waiting = false; handle = undefined;
        if (mine !== token) return;
        const start = deps.now();
        let finished = false;
        // The first slice runs inside the caller's own timing; a later one is wrapped (timed, its records dropped).
        (first ? (work: () => void) => work() : wrap)(() => {
          for (;;) {
            let step: IteratorResult<unknown>;
            try { step = steps.next(); } catch { step = { done: true, value: undefined }; }
            if (step.done) { finished = true; break; }
            if (sliced && deps.now() - start >= budget) break;
          }
        });
        if (mine !== token) return;
        if (finished) { try { done?.(); } catch { /* The next pass. */ } return; }
        waiting = true;
        handle = deps.later(() => slice(false));
        if (handle === undefined) { waiting = false; slice(false); }
      };
      slice(true);
    },
    cancel() { token++; stop(); },
    pending: () => waiting,
  };
}

// ---- Item 2: a dirty-subtree queue with a frame budget and a decoration guard ----
// Elements to decorate are queued (a mutation's new nodes), coalesced, and worked off at the next frame within
// `budgetMs`; what is left waits for the frame after. An element already decorated for the same key (its appid, its
// art) is skipped; Steam's virtualised lists recycle elements, so a recycled element whose key changed is decorated
// again (a WeakSet alone would skip it for good).
export type DirtyQueue = { add(element: any): void; flush(): number; size(): number; seen(element: any): boolean; dispose(): void };
export function createDirtyQueue(deps: { frame: (run: () => void) => any; cancel?: (handle: any) => void; now: () => number; budgetMs?: number;
  keyOf: (element: any) => string; decorate: (element: any) => boolean | void; connected?: (element: any) => boolean }): DirtyQueue {
  const queue = new Set<any>();
  const done = new WeakMap<object, string>();
  const budget = deps.budgetMs ?? PASS_FRAME_BUDGET_MS;
  let handle: any, scheduled = false, disposed = false;
  const connected = deps.connected ?? ((element: any) => element?.isConnected !== false);
  const schedule = () => {
    if (scheduled || disposed || !queue.size) return;
    scheduled = true;
    handle = deps.frame(() => { scheduled = false; handle = undefined; flush(); });
    if (handle === undefined && scheduled) { scheduled = false; flush(); }
  };
  function flush(): number {
    const start = deps.now();
    let worked = 0;
    for (const element of [...queue]) {
      queue.delete(element);
      if (!element || typeof element !== "object" || !connected(element)) continue;
      let key = "";
      try { key = String(deps.keyOf(element) ?? ""); } catch { key = ""; }
      if (key && done.get(element) === key) continue;
      // `false`: not finished (a capsule still laying out), so it is not remembered and the next sighting does it again.
      let finished: boolean | void = false;
      try { finished = deps.decorate(element); } catch { finished = false; }
      if (key && finished !== false) done.set(element, key);
      worked++;
      if (deps.now() - start >= budget) break;
    }
    if (queue.size) schedule();
    return worked;
  }
  return {
    add(element) { if (disposed || !element) return; queue.add(element); schedule(); },
    flush,
    size: () => queue.size,
    seen(element) { try { const key = String(deps.keyOf(element) ?? ""); return !!key && done.get(element) === key; } catch { return false; } },
    dispose() { disposed = true; queue.clear(); if (handle !== undefined) { try { deps.cancel?.(handle); } catch { /* Gone. */ } } },
  };
}
// A capsule's key for the guard: the app it shows (React's props carry it as appid / appId / app.appid), else its art.
export function capsuleKey(appid: unknown, art: unknown): string {
  const id = Number(appid);
  if (Number.isFinite(id) && id > 0) return `app:${Math.floor(id)}`;
  const src = String(art ?? "");
  return src ? `art:${src.slice(0, 300)}` : "";
}
// How long a panel's opaque-layer clear (up to 600 boxes and computed styles) is trusted before it is done again when
// nothing inside the panel changed (a theme's stylesheet changes no element).
export const PANEL_CLEAR_RECHECK_MS = 3000;
export function recheckDue(last: number | undefined, now: number, every: number, dirty = false): boolean {
  return dirty || last === undefined || !(now - last < every);
}

// ---- Item 5a: the Library strip on Completed ----
// libraryStrip3504 on library-completed-2: the strip's title was "" while the capture (taken later) shows "Milk inside a
// bag of milk inside a bag of milk" (the check's own line cuts names at 40 characters; nothing was truncated on screen).
// The open tab's key is its name and count (core3504.ts stripTabKey: "Completed|10"); Completed's count comes late (its
// collection is Core's and fills after the tab shows), so the key changed under a cover that already named the strip:
// the title was cleared and that cover, now "the previous tab's", was refused for STALE_TILE_MS (1.5 s), longer than every
// re-read but the last. A key change that keeps the tab's name is the same tab: the title stays and nothing is refused.
// Keys with no name (a row whose props were not read) still count a new count as a new tab (3.5.4's rule).
export function stripTabSwitched(previous: string | undefined, next: string): boolean {
  if (previous === undefined || previous === next) return false;
  const name = (key: string) => { const at = key.lastIndexOf("|"); return at < 0 ? key : key.slice(0, at); };
  const before = name(previous), after = name(next);
  if (before && after && before === after) return false;
  return true;
}
// A cover's name when neither Steam's overview nor the art's alt text has one: its own label (aria-label or title),
// trimmed, never an id.
export function coverLabel(seen: { ariaLabel?: unknown; title?: unknown }): string {
  for (const value of [seen.ariaLabel, seen.title]) {
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    if (text && !/^\d+$/.test(text)) return text.slice(0, 120);
  }
  return "";
}

// ---- Item 5b: the in-game Controller page and the stars check ----
// The Control Map is plain #000000 by its spec (MARK-V-ACHIEVEMENTS.md, "zero starfield"), and every game-overlay
// document is plain black while the game runs (3.4.28 BA5/BC4, data-core-ingame-still on its root). The stars check skips
// a document carrying that marker instead of keying on the map's own element (3.5.5's exemption missed the overlay
// document the check read: "div._3sa1NXudhvcc1U7HrlLdNQ._10UEltu4AI_3DLNZNxiwMb at 50%,30%").
export function starsExempt3506(root: { stillMarked: boolean }): boolean { return root.stillMarked; }

// ---- Item 5c: settle does not stall on images that never finish ----
// game-steam-activity and game-steam-your-stuff waited the full 15.2 s for Steam's community images (2 and 13 still
// loading) and so skipped their scroll walks. The rule lives in coreUiTour.ts (IMAGE_GRACE_MS, imagesNotWaitedFor), where
// the settle judge is, so every loader of the tour keeps working.

// ---- Item 5d: the tour's long tasks and its own captures ----
// settings-core-notifications-6 "4 long tasks (4850 ms)", all "window:unknown", Core 0 ms; every long scroll walk had
// about one ~1 s long task per capture (health-6 4/3350, display-5 3/2599, updates-5 2/2064). The walk pauses its
// probe around a capture but dropped only tasks that started inside a pause, in each window's own clock; a capture's
// task that starts just before the pause was counted. A task is now left out when it overlaps a pause (absolute time,
// with CAPTURE_EDGE_MS of slack before it).
export const CAPTURE_EDGE_MS = 50;
export function overlapsGap(task: { abs: number; duration: number }, gaps: Array<[number, number]>, edge = CAPTURE_EDGE_MS): boolean {
  const from = Number(task.abs), to = from + (Number(task.duration) || 0);
  if (!Number.isFinite(from)) return false;
  return gaps.some(([a, b]) => to >= a - edge && from <= b);
}

// ---- Item 6: the update check's "plugins" step ----
// 14 Dec: "plugins failed: plugins did not load; a plugin failed to load", from cec-remote (and Assemble) reporting
// errors. Only Core's own plugins can fail the step: Core's (gaming-mode) and the Eternal companions. Another plugin that
// fails to load is a warning that names it and never offers Undo update.
export const CORE_OWN_PLUGINS: readonly string[] = [
  "gaming-mode", "Playhub", "Core", "Playhub Gaming Mode",
  "eternal-collector", "romm-dock", "The Collector", "RomM-Dock",
  "eternal-mix", "Awesome Mix", "Now Playing Plus",
  "eternal-forge", "Forge", "Nexus Mods",
  "eternal-assemble", "Assemble", "Discord", "playhub-discord",
  "eternal-armory", "Armory",
];
export const pluginIdentity = (name: unknown) => String(name ?? "").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
export function isCoreOwnPlugin(name: unknown, own: readonly string[] = CORE_OWN_PLUGINS): boolean {
  const id = pluginIdentity(name);
  return !!id && own.some(item => pluginIdentity(item) === id);
}
type HealthRow = { id?: string; level?: string; state?: string; data?: Record<string, unknown> };
// The step from Health's two plugin rows: Decky not loaded at all, or one of Core's own plugins failing, fails it; only
// other plugins failing is a warning naming them ("cec-remote didn't load"); a failure that names no plugin fails (it
// cannot be shown to be someone else's).
// 3.5.7 (GAUNTLET-CONTAINMENT.md): the containment row too. A safe start or a stand-down fails the step (Core started
// without its plugins); a plugin held back after failed starts fails it only when it is one of Core's own, otherwise it
// is a warning that names it. Record mode's "would have" is information (level info) and never counts.
export function pluginsStep(rows: HealthRow[], own: readonly string[] = CORE_OWN_PLUGINS): { status: "ok" | "failed" | "warning"; reason?: string } {
  const bad = rows.filter(row => row && (row.id === "plugin-failures" || row.id === "decky-plugins" || row.id === "plugin-containment") && String(row.level ?? "").toLowerCase() === "attention");
  if (!bad.length) return { status: "ok" };
  if (bad.some(row => row.id === "decky-plugins" && row.state === "not-loaded")) return { status: "failed", reason: "plugins did not load" };
  const contained = bad.find(row => row.id === "plugin-containment" && (row.state === "stand-down" || row.state === "safe"));
  if (contained) return { status: "failed", reason: contained.state === "stand-down" ? "Core started without plugins after failed starts" : "Core started without its other plugins after failed starts" };
  const names: string[] = [];
  let unnamed = false;
  for (const row of bad) {
    const listed = Array.isArray(row.data?.plugins) ? (row.data!.plugins as unknown[]).map(item => String(item ?? "").trim()).filter(Boolean) : [];
    if (!listed.length) unnamed = true;
    for (const name of listed) if (!names.some(seen => pluginIdentity(seen) === pluginIdentity(name))) names.push(name);
  }
  const ours = names.filter(name => isCoreOwnPlugin(name, own));
  if (ours.length || unnamed) return { status: "failed", reason: ours.length ? `${listNames(ours)} didn't load` : "a plugin failed to load" };
  return { status: "warning", reason: `${listNames(names)} didn't load` };
}
function listNames(names: string[]): string {
  const shown = names.slice(0, 3).map(name => name.slice(0, 30));
  return names.length > 3 ? `${shown.join(", ")} +${names.length - 3}` : shown.join(", ");
}

// ---- The performance overlay's top-edge strip (Gemini's consolidated bundle, section 3) ----
// Modes stay the levels Off / FPS / Compact / Full (the agent's /core/quick "overlay", the user's setting since 3.4.8).
// New beside them, in the same store (/core/quick overlayAlign, overlaySurface): where the strip docks and what is behind
// its text. The agent draws it (LivePerformanceStrip in LivePerformanceCoreLook.cs).
export const OVERLAY_ALIGNS = ["top-left", "top-center", "full-width"] as const;
export type OverlayAlign = typeof OVERLAY_ALIGNS[number];
export const OVERLAY_SURFACES = ["glass", "amoled", "minimal"] as const;
export type OverlaySurface = typeof OVERLAY_SURFACES[number];
export const isOverlayAlign = (value: unknown): value is OverlayAlign => (OVERLAY_ALIGNS as readonly unknown[]).includes(value);
export const isOverlaySurface = (value: unknown): value is OverlaySurface => (OVERLAY_SURFACES as readonly unknown[]).includes(value);
// AMOLED by default: Glass's 78% tint is drawn without a blur (the HUD is a layered window, which Windows' backdrop
// blur does not reach), so it costs the same; Minimal draws no plate at all.
export const DEFAULT_OVERLAY_SURFACE: OverlaySurface = "amoled";
export type OverlayLook = { align: OverlayAlign; surface: OverlaySurface };
export const DEFAULT_OVERLAY_LOOK: OverlayLook = { align: "top-left", surface: DEFAULT_OVERLAY_SURFACE };
export function overlayLookOf(raw: { align?: unknown; surface?: unknown } | null | undefined, fallback: OverlayLook = DEFAULT_OVERLAY_LOOK): OverlayLook {
  return { align: isOverlayAlign(raw?.align) ? raw!.align as OverlayAlign : fallback.align, surface: isOverlaySurface(raw?.surface) ? raw!.surface as OverlaySurface : fallback.surface };
}
// An LSFG multiplier as the backend answers it ("2x".."20x"), else "" (no pill).
export function lsfgPill(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return /^(?:[2-9]|1[0-9]|20)x$/.test(text) ? text : "";
}
// How often the running game is looked at for a new LSFG profile (a property read; the backend is asked only when the
// game changed).
export const LSFG_WATCH_MS = 3000;

// Words (Core's 12 languages): the pane's row, its two headings, the three places and the three surfaces.
export type OverlayLookWords = { look: string; align: string; surface: string; aligns: Record<OverlayAlign, string>; surfaces: Record<OverlaySurface, string> };
const LOOK_WORDS: Record<string, [string, string, string, string, string, string, string, string]> = {
  en: ["Overlay style", "Position", "Surface", "Top left", "Top centre", "Full width", "Glass", "Minimal"],
  it: ["Stile overlay", "Posizione", "Superficie", "In alto a sinistra", "In alto al centro", "Larghezza intera", "Vetro", "Minimale"],
  es: ["Estilo de la superposición", "Posición", "Superficie", "Arriba a la izquierda", "Arriba al centro", "Ancho completo", "Cristal", "Mínimo"],
  fr: ["Style de la surcouche", "Position", "Surface", "En haut à gauche", "En haut au centre", "Pleine largeur", "Verre", "Minimal"],
  de: ["Overlay-Stil", "Position", "Oberfläche", "Oben links", "Oben mittig", "Volle Breite", "Glas", "Minimal"],
  pt: ["Estilo da sobreposição", "Posição", "Superfície", "Em cima à esquerda", "Em cima ao centro", "Largura total", "Vidro", "Mínimo"],
  uk: ["Стиль накладки", "Положення", "Поверхня", "Угорі ліворуч", "Угорі по центру", "На всю ширину", "Скло", "Мінімальний"],
  ru: ["Стиль оверлея", "Положение", "Поверхность", "Вверху слева", "Вверху по центру", "Во всю ширину", "Стекло", "Минимальный"],
  zh: ["叠加层样式", "位置", "背景", "左上", "顶部居中", "全宽", "玻璃", "极简"],
  ja: ["オーバーレイのスタイル", "位置", "背景", "左上", "上部中央", "全幅", "ガラス", "ミニマル"],
  ko: ["오버레이 스타일", "위치", "배경", "왼쪽 위", "위쪽 가운데", "전체 너비", "유리", "미니멀"],
  hi: ["ओवरले शैली", "स्थान", "सतह", "ऊपर बाएँ", "ऊपर बीच में", "पूरी चौड़ाई", "ग्लास", "न्यूनतम"],
};
export const overlayLookLanguages = Object.keys(LOOK_WORDS);
export function overlayLookWords(locale: string): OverlayLookWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const [look, align, surface, left, centre, full, glass, minimal] = LOOK_WORDS[language === "ua" ? "uk" : language] ?? LOOK_WORDS.en;
  return { look, align, surface, aligns: { "top-left": left, "top-center": centre, "full-width": full }, surfaces: { glass, amoled: "AMOLED", minimal } };
}

// The in-game tour's line for one mode's capture: the strip's level, that it docks at the top edge and its height.
// Heights in the agent's layout units (26 / 28 / 50), times the placement scale the rectangle carries.
export const STRIP_HEIGHT: Record<"fps" | "compact" | "full", number> = { fps: 26, compact: 28, full: 50 };
export function stripModeVerdict(mode: "fps" | "compact" | "full", hud: { visible: boolean; level: string | null; rect: [number, number, number, number] | null } | null | undefined, windowTop = 0): { ok: boolean; line: string } {
  if (!hud || !hud.visible) return { ok: false, line: `overlay ${mode}: not up` };
  if (hud.level !== mode) return { ok: false, line: `overlay ${mode}: up at ${hud.level ?? "?"}` };
  if (!hud.rect) return { ok: true, line: `overlay ${mode}: up (no rectangle read)` };
  const [, top, width, height] = hud.rect, scale = height / STRIP_HEIGHT[mode];
  const docked = Math.abs(top - windowTop) <= 1;
  const ok = docked && scale >= 0.9 && scale <= 4.1;
  return { ok, line: `overlay ${mode}: ${width}x${height} at top ${top}${docked ? " (docked)" : ` (not at the top edge ${windowTop})`}, scale ${scale.toFixed(2)}` };
}
