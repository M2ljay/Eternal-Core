// Eternal Core 3.4.25 (queue AE1-AE7, Gemini's motion polish approved by Vonn 8 Dec 04:04): Core's motion pass.
//
// One rule over all of it: motion follows the user or a real event, never a page or tab load (X12). Every animation is
// a transform or an opacity (the Web Animations API, run by the compositor) or one light canvas draw; no frame reads
// layout, and nothing here uses the has() pseudo-class. The CSS lives in its own sheet, MOTION_SHEET_ID, injected into every document
// Core UI styles (installCoreMotion3425, wired next to the tab follow in coreUi.ts) and into Warp's document.
//
// - AE1 Wake Bloom: on Steam's resume from suspend, a ~1.2 s crimson spark blooms from the centre of a black starfield
//   and opens onto Big Picture. The sleep sequence ("To Be Continued", coreSleepPlayer.ts) is not touched.
// - AE2 "Aincrad Link Start": Warp (coreLaunchScreen.ts) for a VR title (Steam's vr_only / vr_supported, a VR shortcut)
//   draws its streaks, ring and line in Aincrad purple with a faint visor-grid sweep.
// - AE3 Nova (#F5C451): a toast for a game's 100 % (its last Steam achievement) or a RetroAchievements Mastery carries
//   `nova`; Core's toast window (quick_settings/helper/core_toast.ps1) then draws the #F5C451 accent and a short radial #F5C451
//   shimmer behind the icon. Every other achievement keeps the crimson bar.
// - AE4 Magnetic tab marker: when the open tab of a tab row changes after the user moved, the 28 x 3 crimson line glides
//   from the old tab to the new one (translateX 160 ms, stretching to 42 px for ~85 ms mid-flight) instead of jumping.
// - AE5 Download ring: when a Steam download completes, the avatar's ring flashes crimson to white and sends one ripple.
// - AE6 Console tab parallax: switching the Library's tabs drifts its starfield ~28 px and blooms the open tab's brand
//   colour faintly at the top edge (Completed #F5C451, VR purple, the consoles their brand tint, Core crimson otherwise).
// - AE7 Jarvis halo: while Jarvis listens, the cyan bars and a halo ring around his orb follow the microphone's level
//   (the agent's /jarvis/listen/state `level`), tinting the stars within ~220 px cyan; back to rest when he stops.
//
// Performance (AE4 and AE6 run while the user moves through the Library): the tab rows are watched by one
// MutationObserver each (attributes "class" and "aria-selected" only, on the row's own subtree, so the grid's focus moves
// and virtualized cells cost nothing); geometry is read once per button press, only when the focus is on a tab row or the
// press is L1 / R1, before Steam handles the press (clean layout, ~10 label rects); the change itself costs one pass over
// the row's tabs (selector matches, no layout) and two element.animate() calls. Nothing runs per animation frame.
//
// Pure helpers are exported for tests/core3425-motion.test.mjs; the DOM parts take the document they work on.

import { CORE_UI_LIVE_ATTRIBUTE, CORE_UI_STARS_ATTRIBUTE, CORE_UI_TAB_ATTRIBUTE, CORE_UI_TONE_ATTRIBUTE, LIBRARY_BRAND_COLOURS, LIBRARY_TAB_TINTS } from "./coreUiStyles";
import { CORE_FOCUS } from "./coreFocus";
import { avatarHolderIn, downloadAppId, downloadRingState } from "./coreAvatarRing";
import { isComplete, progressFrom, type AchievementProgress } from "./autoCompleted";
import { prepareSurface, sharedStarfield } from "./coreStarfield";
import { perfCount } from "./corePerf";
import { MOTION_3426_CSS } from "./coreMotion3426"; // 3.4.26 (AN6, AM5): load-in settle rules ride in this sheet
import { QAM_3427_CSS } from "./coreQam3427"; // 3.4.27 (AV1): the Power menu's entrance

export const MOTION_SHEET_ID = "core-motion-3425";
export const CRIMSON = "#E0314A";
export const NOVA_GOLD = "#F5C451";
export const AINCRAD = { main: "#B44CFF", light: "#D46BFF", deep: "#5B1FA8", grid: "rgba(180,76,255,0.08)" } as const;
export const JARVIS_CYAN = "#39D0FF";
// A tab change counts as the user's own only this long after a button or key press (X12: never on a load).
export const INPUT_WINDOW_MS = 900;
// AE4: the marker's glide.
export const GLIDE = { ms: 160, ease: "cubic-bezier(0.22, 1, 0.36, 1)", restPx: CORE_FOCUS.line.lengthPx, stretchPx: 42, stretchMs: 85, riseShare: 0.2,
  heightPx: CORE_FOCUS.line.heightPx, bottomPx: CORE_FOCUS.line.bottomPx } as const;
export const GLIDE_ATTRIBUTE = "data-core-glide";
// 3.4.27 (AV8, Vonn's TV pass: switching Library tabs showed two crimson lines, the old place and the new one, during the
// move): while the ghost flies, every tab line of its row is hidden, not only the new tab's (a tab Steam still marks
// open for a frame, the old one, drew its own line beside the ghost), and the ghost flies at the height the real line is
// drawn at (3.4.26 AN2 moved it under the label: the ghost glided 10 px above it and the real one appeared below).
export const GLIDE_ROW_ATTRIBUTE = "data-core-glide-row";
// AE6: the Library's parallax and bloom.
export const DRIFT = { px: 28, outMs: 380, backMs: 520, outEase: "cubic-bezier(0.22, 1, 0.36, 1)", backEase: "cubic-bezier(0.65, 0, 0.35, 1)" } as const;
// Stars move against the direction of travel (a camera panning to the next tab): the next tab to the right drifts them left.
export const PARALLAX_SIGN = -1;
export const BLOOM = { ms: 320, peak: 0.32, heightPx: 240 } as const;
// AE1.
export const WAKE = { ms: 1200, fadeFrom: 0.58 } as const;
export const WAKE_ID = "core-wake-bloom";
// AE5.
export const RING = { flashMs: 300, rippleMs: 650, rippleScale: 2.4, rippleFrom: 0.95, completeFrom: 95 } as const;
// AE7.
export const HALO = { radiusPx: 220, pollMs: 100, checkMs: 300 } as const;
export const AMP_ATTRIBUTE = "data-core-amp";
export const AMP_VAR = "--core-amp";

const BUMPER_LEFT = 5, BUMPER_RIGHT = 6;
const clamp01 = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);

// ---- The sheet ----

export const MOTION_CSS = [
  // AE4: the gliding marker, and the landing tab's own line held back while it flies. The id in :not() lifts the hold
  // above every class-based marker rule (libraryTabCss), whatever their order.
  `.core-motion-glide{position:fixed;left:0;top:0;width:${GLIDE.restPx}px;height:${GLIDE.heightPx}px;pointer-events:none;z-index:7500;opacity:0;will-change:transform,opacity;contain:strict}`,
  `.core-motion-glide>i{display:block;width:100%;height:100%;border-radius:999px;background:${CRIMSON};transform-origin:50% 50%}`,
  `[${GLIDE_ATTRIBUTE}]:not(#${MOTION_SHEET_ID}-none)::after,[${GLIDE_ATTRIBUTE}]:not(#${MOTION_SHEET_ID}-none)>*::after{opacity:0!important}`,
  `[${GLIDE_ROW_ATTRIBUTE}]:not(#${MOTION_SHEET_ID}-none) [${CORE_UI_TAB_ATTRIBUTE}]::after,[${GLIDE_ROW_ATTRIBUTE}]:not(#${MOTION_SHEET_ID}-none) [${CORE_UI_TAB_ATTRIBUTE}]>*::after{opacity:0!important}`,
  // AE6: the bloom at the top edge, behind the page's content (it sits beside the starfield canvas in the same host).
  `.core-motion-bloom{position:fixed;left:0;top:0;width:100vw;height:${BLOOM.heightPx}px;z-index:-1;pointer-events:none;opacity:0;`
    + `background:radial-gradient(ellipse 58% 100% at 50% 0%,var(--core-bloom,${CRIMSON}) 0%,rgba(0,0,0,0) 72%)}`,
  // AE1: the wake bloom.
  `#${WAKE_ID}{position:fixed;inset:0;z-index:2147483500;pointer-events:none;background:#000;overflow:hidden;contain:strict}`,
  `#${WAKE_ID} canvas{position:absolute;inset:0;width:100%;height:100%;display:block}`,
  `#${WAKE_ID} .core-wake-spark{position:absolute;left:50%;top:50%;width:150vmax;height:150vmax;margin:-75vmax 0 0 -75vmax;border-radius:50%;`
    + `background:radial-gradient(circle,#FFFFFF 0,${CRIMSON} 3%,rgba(224,49,74,0.42) 16%,rgba(224,49,74,0.12) 38%,rgba(224,49,74,0) 62%);transform:scale(0.01);opacity:0;will-change:transform,opacity}`,
  `#${WAKE_ID} .core-wake-core{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:#FFFFFF;`
    + `box-shadow:0 0 18px 6px rgba(224,49,74,0.9);transform:scale(0);opacity:0;will-change:transform,opacity}`,
  // AE5: the avatar ring's flash and its ripple.
  `.core-motion-ring{position:fixed;pointer-events:none;z-index:7600;contain:layout}`,
  `.core-motion-ring>i{position:absolute;inset:0;border-radius:50%;box-sizing:border-box;opacity:0;will-change:transform,opacity}`,
  `.core-motion-ring>.core-ring-crimson{border:2px solid ${CRIMSON}}.core-motion-ring>.core-ring-white{border:2px solid #FFFFFF}.core-motion-ring>.core-ring-ripple{border:2px solid ${CRIMSON}}`,
  // AE2: Warp for a VR title. Scoped to Warp's root with the VR class (one id and two classes: above Warp's own rules).
  `#core-launch-screen.core-ls-vr .core-ls-streak{background:${AINCRAD.main}}`,
  `#core-launch-screen.core-ls-vr .core-ls-streak:nth-of-type(even){background:${AINCRAD.light}}`,
  `#core-launch-screen.core-ls-vr .core-ls-ring{border-color:${AINCRAD.main};background:rgba(91,31,168,0.18)}`,
  `#core-launch-screen.core-ls-vr .core-ls-ring::before{content:"";position:absolute;inset:-9px;border-radius:50%;border:2px solid ${AINCRAD.deep};opacity:0;pointer-events:none}`,
  `#core-launch-screen.core-ls-vr .core-ls-fill{background:${AINCRAD.main}}`,
  // 3.4.26 (AN8): the line's sweep is its own element (.core-ls-sweep) now, and the ring's glow its ::after.
  `#core-launch-screen.core-ls-vr .core-ls-sweep{background:linear-gradient(90deg,rgba(212,107,255,0),rgba(212,107,255,.9),rgba(212,107,255,0))}`,
  `#core-launch-screen.core-ls-vr.core-ls-stalled .core-ls-fill{background:rgba(91,31,168,.55)}`,
  `#core-launch-screen.core-ls-vr.core-ls-stalled .core-ls-sweep{background:${AINCRAD.light}}`,
  `#core-launch-screen.core-ls-vr .core-ls-ring::after{border-color:rgba(180,76,255,.55)}`,
  `#core-launch-screen .core-ls-visor{position:absolute;left:0;right:0;top:0;height:34vh;pointer-events:none;opacity:0;`
    + `background-image:repeating-linear-gradient(0deg,${AINCRAD.grid} 0 1px,rgba(0,0,0,0) 1px 22px),repeating-linear-gradient(90deg,${AINCRAD.grid} 0 1px,rgba(0,0,0,0) 1px 22px);`
    + `-webkit-mask-image:linear-gradient(180deg,rgba(0,0,0,0),#000 45%,#000 55%,rgba(0,0,0,0));mask-image:linear-gradient(180deg,rgba(0,0,0,0),#000 45%,#000 55%,rgba(0,0,0,0));will-change:transform,opacity}`,
  `@media (prefers-reduced-motion: no-preference){`
    + `#core-launch-screen.core-ls-vr .core-ls-ring{animation:core-motion-vr-ring 1.8s ease-in-out infinite}`
    + `#core-launch-screen.core-ls-vr .core-ls-ring::before{animation:core-motion-vr-halo 1.8s ease-out infinite}`
    + `#core-launch-screen.core-ls-vr .core-ls-visor{animation:core-motion-visor 3.6s cubic-bezier(.45,0,.55,1) infinite}}`,
  `@keyframes core-motion-vr-ring{0%,100%{transform:scale(1)}50%{transform:scale(1.03)}}`,
  `@keyframes core-motion-vr-halo{0%{opacity:.75;transform:scale(.92)}100%{opacity:0;transform:scale(1.22)}}`,
  `@keyframes core-motion-visor{0%{opacity:0;transform:translate3d(0,-36vh,0)}15%{opacity:1}85%{opacity:1}100%{opacity:0;transform:translate3d(0,102vh,0)}}`,
  // AE7: Jarvis's bars and halo follow the level the runtime writes on the orb (--core-amp, 0..1) while he listens.
  `.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar{animation:none!important;transform:scaleY(calc(0.4 + var(${AMP_VAR},0) * var(--core-amp-k,1) * 0.95));transition:transform 90ms linear}`,
  `.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar:nth-child(1),.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar:nth-child(5){--core-amp-k:.7}`,
  `.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar:nth-child(2),.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar:nth-child(4){--core-amp-k:.88}`,
  `.core-jarvis-orb[${AMP_ATTRIBUTE}]::before{content:"";position:absolute;inset:-9px;border-radius:50%;border:1.5px solid ${JARVIS_CYAN};pointer-events:none;`
    + `opacity:calc(0.25 + var(${AMP_VAR},0) * 0.75);transform:scale(calc(1 + var(${AMP_VAR},0) * 0.22));transition:transform 90ms linear,opacity 90ms linear}`,
  `.core-jarvis-orb[${AMP_ATTRIBUTE}]::after{content:"";position:absolute;left:50%;top:50%;width:${HALO.radiusPx * 2}px;height:${HALO.radiusPx * 2}px;`
    + `margin:-${HALO.radiusPx}px 0 0 -${HALO.radiusPx}px;border-radius:50%;z-index:-1;pointer-events:none;mix-blend-mode:multiply;`
    + `background:radial-gradient(circle,${JARVIS_CYAN} 0,rgba(57,208,255,0.55) 35%,rgba(57,208,255,0) 70%);opacity:calc(var(${AMP_VAR},0) * 0.9);transition:opacity 120ms linear}`,
  `@media (prefers-reduced-motion: reduce){.core-jarvis-orb[${AMP_ATTRIBUTE}] .core-jarvis-orb-bar{transform:none}.core-jarvis-orb[${AMP_ATTRIBUTE}]::before{transform:none}}`,
  MOTION_3426_CSS,
  QAM_3427_CSS,
].join("\n");

// Puts the sheet into `doc` once; answers the style element.
export function ensureMotionSheet(doc: any): any {
  try {
    const found = doc?.getElementById?.(MOTION_SHEET_ID);
    if (found) return found;
    if (!doc?.createElement) return undefined;
    const style = doc.createElement("style");
    style.id = MOTION_SHEET_ID;
    style.textContent = MOTION_CSS;
    (doc.head ?? doc.documentElement)?.appendChild(style);
    return style;
  } catch { return undefined; }
}

const reducedMotion = (doc: any) => { try { return !!doc?.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches; } catch { return false; } };
const canAnimate = (el: any) => !!el && typeof el.animate === "function";
const clock = (doc: any) => { try { return Number(doc?.defaultView?.performance?.now?.() ?? Date.now()); } catch { return Date.now(); } };

// ---- AE4 / AE6: pure parts ----

export type MarkerSpot = { x: number; y: number };
// Where a tab's line sits (fixed coordinates of its centre's left edge and top) from its label's rect: centred, GLIDE.bottomPx
// up from the label's bottom, as libraryTabCss draws it (the label's ::after).
// 3.4.27 (AV8): `line` is the real line's own bottom offset and height (the label's ::after, read once per press), so the
// ghost flies where the line is drawn (under the label since 3.4.26, a negative bottom).
export function markerSpot(rect: { left: number; top: number; width: number; height: number; bottom?: number }, line?: { bottomPx: number; heightPx: number }): MarkerSpot | undefined {
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) return undefined;
  const bottom = Number.isFinite(rect.bottom) ? Number(rect.bottom) : rect.top + rect.height;
  const lineBottom = line && Number.isFinite(line.bottomPx) ? line.bottomPx : GLIDE.bottomPx, lineHeight = line && line.heightPx > 0 ? line.heightPx : GLIDE.heightPx;
  return { x: rect.left + rect.width / 2 - GLIDE.restPx / 2, y: bottom - lineBottom - lineHeight };
}
// The glide's keyframes: the outer box moves (eased), the inner line stretches (linear time: up over riseShare, held for
// stretchMs, back to rest by the end).
export function glideFrames(from: MarkerSpot, to: MarkerSpot) {
  const at = (spot: MarkerSpot) => `translate3d(${Math.round(spot.x * 10) / 10}px, ${Math.round(spot.y * 10) / 10}px, 0)`;
  const k = GLIDE.stretchPx / GLIDE.restPx, hold = GLIDE.riseShare + GLIDE.stretchMs / GLIDE.ms;
  return {
    move: [{ transform: at(from), opacity: 1 }, { transform: at(to), opacity: 1 }],
    stretch: [{ transform: "scaleX(1)" }, { transform: `scaleX(${k})`, offset: GLIDE.riseShare }, { transform: `scaleX(${k})`, offset: Math.min(0.95, hold) }, { transform: "scaleX(1)" }],
  };
}
// AE6: the drift's keyframes for a move to the right (dir 1) or the left (-1).
export function driftFrames(dir: number) {
  const dx = PARALLAX_SIGN * Math.sign(dir || 1) * DRIFT.px, out = DRIFT.outMs / (DRIFT.outMs + DRIFT.backMs);
  return [{ transform: "translate3d(0px, 0, 0)", easing: DRIFT.outEase }, { transform: `translate3d(${dx}px, 0, 0)`, offset: out, easing: DRIFT.backEase }, { transform: "translate3d(0px, 0, 0)" }];
}
// AE6: the bloom colour of a Library tab: its key's tint (Completed, VR), its console's brand colour, else Core crimson.
export function bloomColour(tab: { getAttribute(name: string): string | null } | undefined): string {
  let key = "", tone = "";
  try { key = String(tab?.getAttribute(CORE_UI_TAB_ATTRIBUTE) ?? ""); tone = String(tab?.getAttribute(CORE_UI_TONE_ATTRIBUTE) ?? ""); } catch { /* Crimson. */ }
  return LIBRARY_TAB_TINTS[key] ?? LIBRARY_BRAND_COLOURS[tone] ?? CRIMSON;
}

// ---- AE4 / AE6: the tab rows of one document ----

export type MotionDom = { tabRow?: string; tab?: string; tabTitle?: string; tabSelected?: string; library?: string };
type RowState = { observer?: MutationObserver; selected: Element | null; spots: Map<Element, MarkerSpot> };

// Documents Core UI's motion is installed in (the events below play only there, so only while Core UI is on).
const motionDocs = new Set<Document>();
export function motionDocuments(): Document[] { return [...motionDocs].filter(doc => { try { return !!doc.documentElement?.isConnected; } catch { return false; } }); }

export function installCoreMotion3425(doc: Document, dom: MotionDom): () => void {
  ensureMotionSheet(doc);
  motionDocs.add(doc);
  const rows = new Map<Element, RowState>();
  let inputAt = -Infinity;
  let ghost: HTMLElement | undefined;
  let flight: { move?: Animation; stretch?: Animation; target?: Element; row?: Element; timer?: any } = {};
  const view: any = doc.defaultView;

  const ownTabs = (row: Element): Element[] => {
    if (!dom.tab) return [];
    try { return (Array.from(row.querySelectorAll(dom.tab)) as Element[]).filter(tab => tab.closest(dom.tabRow!) === row).slice(0, 24); } catch { return []; }
  };
  const isSelected = (tab: Element) => { try { return tab.getAttribute("aria-selected") === "true" || (!!dom.tabSelected && tab.matches(`${dom.tab}${dom.tabSelected}`)); } catch { return false; } };
  const selectedOf = (row: Element) => ownTabs(row).find(isSelected) ?? null;

  const land = () => {
    const was = flight;
    flight = {};
    try { if (was.timer !== undefined) view?.clearTimeout(was.timer); } catch { /* Gone. */ }
    try { was.target?.removeAttribute(GLIDE_ATTRIBUTE); } catch { /* Gone. */ }
    try { was.row?.removeAttribute(GLIDE_ROW_ATTRIBUTE); } catch { /* Gone. */ }
  };
  const glide = (from: MarkerSpot, to: MarkerSpot, target: Element, row?: Element) => {
    if (!ghost || !ghost.isConnected) {
      try { ghost = doc.createElement("div"); ghost.className = "core-motion-glide"; ghost.setAttribute("aria-hidden", "true"); ghost.appendChild(doc.createElement("i")); (doc.body ?? doc.documentElement).appendChild(ghost); }
      catch { ghost = undefined; return; }
    }
    const line = ghost.firstElementChild as HTMLElement | null;
    if (!canAnimate(ghost) || !canAnimate(line)) return;
    try { flight.move?.cancel(); flight.stretch?.cancel(); } catch { /* Gone. */ }
    land();
    const frames = glideFrames(from, to);
    try {
      target.setAttribute(GLIDE_ATTRIBUTE, "");
      row?.setAttribute(GLIDE_ROW_ATTRIBUTE, "");
      const move = ghost.animate(frames.move as Keyframe[], { duration: GLIDE.ms, easing: GLIDE.ease });
      const stretch = line!.animate(frames.stretch as Keyframe[], { duration: GLIDE.ms, easing: "linear" });
      flight = { move, stretch, target, row, timer: view?.setTimeout(land, GLIDE.ms + 220) };
      move.onfinish = () => { if (flight.move === move) land(); };
      move.oncancel = () => { if (flight.move === move) land(); };
    } catch { land(); }
  };
  // AE6: the Library's stars drift and its open tab's colour blooms at the top edge. The canvas is the live starfield
  // whose host holds this row (coreUi.ts puts it first in the host); the bloom goes in beside it and leaves after.
  const parallax = (row: Element, dir: number, tab: Element) => {
    if (!dom.library) return;
    try { if (!row.closest(dom.library)) return; } catch { return; }
    let canvas: HTMLElement | null = null;
    try {
      for (const found of Array.from(doc.querySelectorAll(`canvas[${CORE_UI_STARS_ATTRIBUTE}][${CORE_UI_LIVE_ATTRIBUTE}]`)).slice(0, 8) as HTMLElement[]) {
        if (found.parentElement?.contains(row)) { canvas = found; break; }
      }
    } catch { canvas = null; }
    if (!canvas || !canAnimate(canvas)) return;
    try { canvas.animate(driftFrames(dir) as Keyframe[], { duration: DRIFT.outMs + DRIFT.backMs, easing: "linear" }); } catch { /* Stars stay. */ }
    try {
      const bloom = doc.createElement("div");
      bloom.className = "core-motion-bloom";
      bloom.setAttribute("aria-hidden", "true");
      bloom.style.setProperty("--core-bloom", bloomColour(tab));
      canvas.after(bloom);
      const run = bloom.animate([{ opacity: 0 }, { opacity: BLOOM.peak, offset: 0.35 }, { opacity: 0 }], { duration: BLOOM.ms, easing: "ease-out" });
      const gone = () => { try { bloom.remove(); } catch { /* Gone. */ } };
      run.onfinish = gone; run.oncancel = gone;
      view?.setTimeout(gone, BLOOM.ms + 300);
    } catch { /* No bloom. */ }
  };

  const changed = (row: Element) => {
    perfCount("motion-3425");
    const state = rows.get(row);
    if (!state) return;
    const next = selectedOf(row);
    if (next === state.selected) return;
    const prev = state.selected;
    state.selected = next;
    if (!prev || !next || clock(doc) - inputAt > INPUT_WINDOW_MS || reducedMotion(doc)) return;
    const from = state.spots.get(prev), to = state.spots.get(next);
    if (from && to && Math.abs(from.x - to.x) > 1) glide(from, to, next, row);
    const dir = from && to ? Math.sign(to.x - from.x) : (prev.compareDocumentPosition(next) & 4 ? 1 : -1);
    if (next.hasAttribute(CORE_UI_TAB_ATTRIBUTE)) parallax(row, dir, next);
  };
  const watch = (row: Element): RowState => {
    let state = rows.get(row);
    if (state) return state;
    state = { selected: selectedOf(row), spots: new Map() };
    try {
      const Observer = view?.MutationObserver ?? (globalThis as any).MutationObserver;
      if (Observer) { state.observer = new Observer(() => changed(row)); state.observer!.observe(row, { subtree: true, attributes: true, attributeFilter: ["class", "aria-selected"] }); }
    } catch { state.observer = undefined; }
    rows.set(row, state);
    return state;
  };
  // Reads the row's line spots now (before Steam handles the press: layout is clean). Rows that left are let go.
  const measure = (row: Element) => {
    for (const [known, state] of rows) if (!known.isConnected) { try { state.observer?.disconnect(); } catch { /* Gone. */ } rows.delete(known); }
    const state = watch(row);
    state.spots.clear();
    // 3.4.27 (AV8): the real line's offset, read once from the open tab's label (style only; the rects below are the
    // press's one layout read).
    let line: { bottomPx: number; heightPx: number } | undefined;
    for (const tab of ownTabs(row)) {
      let label: Element = tab;
      try { if (dom.tabTitle) label = tab.querySelector(dom.tabTitle) ?? tab; } catch { label = tab; }
      if (!line && isSelected(tab)) {
        try { const after = view?.getComputedStyle?.(label, "::after"); const b = Number.parseFloat(String(after?.bottom ?? "")), h = Number.parseFloat(String(after?.height ?? "")); if (Number.isFinite(b) && h > 0) line = { bottomPx: b, heightPx: h }; } catch { line = undefined; }
      }
    }
    for (const tab of ownTabs(row)) {
      let label: Element = tab;
      try { if (dom.tabTitle) label = tab.querySelector(dom.tabTitle) ?? tab; } catch { label = tab; }
      try { const spot = markerSpot(label.getBoundingClientRect(), line); if (spot) state.spots.set(tab, spot); } catch { /* Not measured. */ }
    }
    state.selected = selectedOf(row);
  };
  const pressed = (bumper: boolean) => {
    inputAt = clock(doc);
    if (!dom.tabRow || !dom.tab) return;
    try {
      if (bumper) { for (const row of Array.from(doc.querySelectorAll(dom.tabRow)).slice(0, 3)) measure(row); return; }
      const marked = doc.getElementsByClassName("gpfocus");
      const focused = (marked.length ? marked[marked.length - 1] : doc.activeElement) as Element | null;
      const row = focused?.closest?.(dom.tabRow) ?? null;
      if (row) measure(row);
    } catch { /* No glide this time. */ }
  };
  const onButton = (event: any) => { const button = event?.detail?.button; pressed(button === BUMPER_LEFT || button === BUMPER_RIGHT); };
  const onKey = (event: any) => { pressed(event?.key === "PageUp" || event?.key === "PageDown"); };
  try { doc.addEventListener("vgp_onbuttondown", onButton, true); doc.addEventListener("keydown", onKey, true); } catch { /* No glide. */ }
  return () => {
    try { doc.removeEventListener("vgp_onbuttondown", onButton, true); doc.removeEventListener("keydown", onKey, true); } catch { /* Gone. */ }
    for (const state of rows.values()) { try { state.observer?.disconnect(); } catch { /* Gone. */ } }
    rows.clear();
    try { flight.move?.cancel(); flight.stretch?.cancel(); } catch { /* Gone. */ }
    land();
    try { ghost?.remove(); } catch { /* Gone. */ }
    try { doc.getElementById(MOTION_SHEET_ID)?.remove(); } catch { /* Gone. */ }
    motionDocs.delete(doc);
  };
}

// ---- AE1: Wake Bloom ----

export function wakeFrames() {
  return {
    spark: [{ transform: "scale(0.01)", opacity: 0 }, { transform: "scale(0.06)", opacity: 1, offset: 0.12 }, { transform: "scale(1)", opacity: 0.85, offset: 0.62 }, { transform: "scale(1.25)", opacity: 0 }],
    core: [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(1.2)", opacity: 1, offset: 0.1 }, { transform: "scale(0.6)", opacity: 0.6, offset: 0.4 }, { transform: "scale(0)", opacity: 0 }],
    veil: [{ opacity: 1 }, { opacity: 1, offset: WAKE.fadeFrom }, { opacity: 0 }],
  };
}
// Plays the bloom over `doc`. False when it stood down (reduced motion, a game in front, no document, no animations).
export function playWakeBloom(doc: any): boolean {
  if (!doc?.body || !doc.createElement || reducedMotion(doc)) return false;
  try { if (doc.documentElement?.hasAttribute?.("data-core-game-running") || doc.visibilityState === "hidden") return false; } catch { return false; }
  try { doc.getElementById(WAKE_ID)?.remove(); } catch { /* None. */ }
  ensureMotionSheet(doc);
  const veil = doc.createElement("div");
  veil.id = WAKE_ID;
  veil.setAttribute("aria-hidden", "true");
  veil.innerHTML = `<canvas></canvas><i class="core-wake-spark"></i><i class="core-wake-core"></i>`;
  if (!canAnimate(veil)) return false;
  doc.body.appendChild(veil);
  // One still draw of Core's sky (no loop).
  try {
    const view = doc.defaultView, canvas = veil.querySelector("canvas");
    const width = view?.innerWidth || 1920, height = view?.innerHeight || 1080;
    const context = prepareSurface(canvas, width, height, Number(view?.devicePixelRatio) || 1);
    if (context) sharedStarfield().draw(context, width, height);
  } catch { /* Black without stars. */ }
  const frames = wakeFrames();
  const gone = () => { try { veil.remove(); } catch { /* Gone. */ } };
  try {
    veil.querySelector(".core-wake-spark").animate(frames.spark, { duration: WAKE.ms * 0.9, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
    veil.querySelector(".core-wake-core").animate(frames.core, { duration: WAKE.ms * 0.6, easing: "ease-out", fill: "forwards" });
    const run = veil.animate(frames.veil, { duration: WAKE.ms, easing: "ease-in", fill: "forwards" });
    run.onfinish = gone; run.oncancel = gone;
  } catch { gone(); return false; }
  try { doc.defaultView?.setTimeout(gone, WAKE.ms + 600); } catch { /* The animation's end removes it. */ }
  return true;
}

// ---- AE5: the download ring ----

// Whether the overview means the download Core was showing at `previous` % has just completed: it was near the end, and
// now nothing downloads (and nothing is paused) or another app has started.
export function downloadCompleted(previous: { percent: number; app?: number } | undefined, overview: any): boolean {
  if (!previous || !(previous.percent >= RING.completeFrom)) return false;
  const ring = downloadRingState(overview);
  if (!ring) {
    const paused = overview?.paused === true || overview?.update_is_paused === true;
    return !paused;
  }
  const app = downloadAppId(overview);
  return previous.app !== undefined && app !== undefined && app !== previous.app;
}
export function ringFrames() {
  return {
    crimson: [{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }],
    white: [{ opacity: 0 }, { opacity: 1, offset: 0.45 }, { opacity: 0 }],
    ripple: [{ transform: "scale(1)", opacity: RING.rippleFrom }, { transform: `scale(${RING.rippleScale})`, opacity: 0 }],
  };
}
// Plays the flash and the ripple on the avatar of `doc` (its rect read once, at the event). False when there is none.
export function playDownloadFlash(doc: any): boolean {
  if (!doc?.body || reducedMotion(doc)) return false;
  try { if (doc.documentElement?.hasAttribute?.("data-core-game-running")) return false; } catch { return false; }
  const holder = avatarHolderIn(doc);
  if (!holder) return false;
  let rect: any;
  try { rect = holder.getBoundingClientRect(); } catch { return false; }
  if (!rect || !(rect.width > 0)) return false;
  ensureMotionSheet(doc);
  const box = doc.createElement("div");
  box.className = "core-motion-ring";
  box.setAttribute("aria-hidden", "true");
  box.style.left = `${rect.left}px`; box.style.top = `${rect.top}px`; box.style.width = `${rect.width}px`; box.style.height = `${rect.height}px`;
  box.innerHTML = `<i class="core-ring-crimson"></i><i class="core-ring-white"></i><i class="core-ring-ripple"></i>`;
  doc.body.appendChild(box);
  const frames = ringFrames();
  const gone = () => { try { box.remove(); } catch { /* Gone. */ } };
  try {
    const [crimson, white, ripple] = Array.from(box.children) as any[];
    if (!canAnimate(ripple)) { gone(); return false; }
    crimson.animate(frames.crimson, { duration: RING.flashMs, easing: "ease-out" });
    white.animate(frames.white, { duration: RING.flashMs, easing: "ease-in-out" });
    const run = ripple.animate(frames.ripple, { duration: RING.rippleMs, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    run.onfinish = gone; run.oncancel = gone;
  } catch { gone(); return false; }
  try { doc.defaultView?.setTimeout(gone, RING.rippleMs + 300); } catch { /* The ripple's end removes it. */ }
  return true;
}

// ---- AE7: the Jarvis halo ----

// The microphone's RMS level (0..1, speech around 0.02 to 0.2) as the halo's 0..1.
export function ampFromLevel(level: unknown): number { const n = Number(level); return n > 0 ? clamp01(Math.sqrt(n) * 2.4) : 0; }
// Quick to rise, slower to fall.
export function smoothAmp(previous: number, target: number): number { const k = target > previous ? 0.6 : 0.3; return clamp01(previous + (target - previous) * k); }
// Writes the level on every Jarvis orb of the documents (undefined clears it: the bars go back to their own loop).
export function applyAmp(docs: any[], amp: number | undefined) {
  for (const doc of docs) {
    let orbs: any[] = [];
    try { orbs = Array.from(doc.getElementsByClassName("core-jarvis-orb") ?? []).slice(0, 4) as any[]; } catch { orbs = []; }
    for (const orb of orbs) {
      try {
        if (amp === undefined) { if (orb.hasAttribute(AMP_ATTRIBUTE)) { orb.removeAttribute(AMP_ATTRIBUTE); orb.style.removeProperty(AMP_VAR); } continue; }
        if (!orb.hasAttribute(AMP_ATTRIBUTE)) orb.setAttribute(AMP_ATTRIBUTE, "");
        orb.style.setProperty(AMP_VAR, amp.toFixed(2));
      } catch { /* Next orb. */ }
    }
  }
}

// ---- AE3: Nova ----

export type NovaProgressSource = { cached?: (appid: number) => unknown; fetch?: (appid: number) => Promise<unknown> };
let novaSource: NovaProgressSource | undefined;
export function setNovaProgress3425(source: NovaProgressSource | undefined) { novaSource = source; }
export const NOVA_FETCH_MS = 700;
const MASTERY = /\bmaster(?:ed|y)\b/i;
const NOT_AN_UNLOCK = new Set(["message", "invite", "friend"]);
// A RetroAchievements Mastery said in the toast's own words ("Mastered", "Mastery"), never in a chat message.
export function masteryToast(payload: any): boolean {
  if (!payload || NOT_AN_UNLOCK.has(String(payload.kind))) return false;
  return MASTERY.test(`${payload.title ?? ""} ${payload.body ?? ""} ${payload.subtitle ?? ""}`);
}
// The verdict from what is known: a Mastery, or a Steam achievement whose game now stands at 100 %.
export function novaVerdict(payload: any, progress: AchievementProgress | undefined): boolean {
  if (masteryToast(payload)) return true;
  return payload?.kind === "achievement" && Number(payload?.appid) > 0 && isComplete(progress);
}
// The payload with `nova: true` when it is a 100 % or a Mastery. Steam's progress cache answers at once when it already
// counts this unlock; when it cannot tell (no entry, or one achievement short: the unlock may not be counted yet), Steam
// is asked once, for at most NOVA_FETCH_MS. Any failure leaves the payload as it was: the toast is never lost or held long.
export async function withNova3425<T extends Record<string, any>>(payload: T): Promise<T> {
  try {
    if (masteryToast(payload)) return { ...payload, nova: true };
    const appid = Number(payload?.appid);
    if (payload?.kind !== "achievement" || !(appid > 0)) return payload;
    let progress: AchievementProgress | undefined;
    try { progress = progressFrom(novaSource?.cached?.(appid)); } catch { progress = undefined; }
    if (novaVerdict(payload, progress)) return { ...payload, nova: true };
    const unsure = !progress || progress.total - progress.unlocked === 1;
    if (unsure && novaSource?.fetch) {
      let timer: any;
      const late = new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), NOVA_FETCH_MS); });
      const answer = await Promise.race([Promise.resolve(novaSource.fetch(appid)).catch(() => undefined), late]);
      clearTimeout(timer);
      if (novaVerdict(payload, progressFrom(answer))) return { ...payload, nova: true };
    }
  } catch { /* As it was. */ }
  return payload;
}

// ---- AE2: VR titles ----

// A VR title for Warp: Steam's overview says VR only or VR supported, or a non-Steam shortcut is marked VR.
export function isVrApp(overview: any): boolean {
  try { return overview?.vr_only === true || overview?.vr_supported === true || overview?.bShortcutIsVR === true || overview?.shortcut_is_vr === true; } catch { return false; }
}

// ---- AE1, AE5, AE7: the events (one install for the plugin, index.tsx) ----

export type MotionEventDeps = {
  host: any;
  // The Big Picture document (coreSleepPlayer.ts bigPictureDoc).
  mainDoc: () => Document | undefined;
  // Whether Jarvis is listening now.
  listening: () => boolean;
  // The agent's listen state ({ recording, ended, level }), for the level.
  listenState?: () => Promise<any>;
  // 3.4.26: Core's download source (coreDownloadSource3426.ts); its "complete" events play AE5.
  downloads?: { subscribe(listener: (event: any) => void): () => void };
};
export function installMotion3425Events(deps: MotionEventDeps): () => void {
  const host = deps.host;
  const stops: Array<() => void> = [];
  const inMotion = (doc: Document | undefined) => !!doc && motionDocs.has(doc);
  // AE1: on resume, two frames after the compositor runs again (the bloom is not spent while the screen wakes).
  try {
    const registration = host?.SteamClient?.System?.RegisterForOnResumeFromSuspend?.(() => {
      const doc = deps.mainDoc();
      if (!inMotion(doc)) return;
      const view: any = doc!.defaultView;
      const raf = (fn: () => void) => { try { view?.requestAnimationFrame ? view.requestAnimationFrame(fn) : view?.setTimeout(fn, 16); } catch { fn(); } };
      raf(() => raf(() => { playWakeBloom(doc); }));
    });
    if (registration?.unregister) stops.push(() => registration.unregister());
  } catch { /* No wake event on this client. */ }
  // AE5: a download that completes. 3.4.26 (Vonn + Gemini 00:09): from Core's one download source
  // (coreDownloadSource3426.ts): the combined Steam + ROM value's justCompleted, else Steam's own overview.
  const flash = () => {
    const main = deps.mainDoc();
    for (const doc of inMotion(main) ? [main!] : motionDocuments()) if (playDownloadFlash(doc)) break;
  };
  if (deps.downloads) {
    try { stops.push(deps.downloads.subscribe(event => { if (event?.kind === "complete") flash(); })); } catch { /* No flash. */ }
  } else {
    let last: { percent: number; app?: number } | undefined;
    try {
      const registration = host?.SteamClient?.Downloads?.RegisterForDownloadOverview?.((overview: any) => {
        const done = downloadCompleted(last, overview);
        const ring = downloadRingState(overview);
        last = ring ? { percent: ring.percent, app: downloadAppId(overview) } : undefined;
        if (done) flash();
      });
      if (registration?.unregister) stops.push(() => registration.unregister());
    } catch { /* No download events on this client. */ }
  }
  // AE7: while Jarvis listens, the level about ten times a second (one request at a time).
  let polling = false, amp = 0, pollTimer: any;
  const stopPoll = () => { polling = false; amp = 0; try { host.clearTimeout?.(pollTimer); } catch { /* None. */ } applyAmp(motionDocuments(), undefined); };
  const poll = () => {
    if (!polling || !deps.listenState) return;
    Promise.resolve(deps.listenState()).then(state => {
      if (!polling) return;
      if (typeof state?.level !== "number") { applyAmp(motionDocuments(), undefined); return; }
      amp = smoothAmp(amp, ampFromLevel(state.level));
      applyAmp(motionDocuments(), amp);
    }, () => undefined).finally(() => { if (polling) pollTimer = host.setTimeout?.(poll, HALO.pollMs); });
  };
  const check = () => {
    let now = false;
    try { now = deps.listening(); } catch { now = false; }
    if (now && !polling) { polling = true; poll(); } else if (!now && polling) stopPoll();
  };
  const checkTimer = host.setInterval?.(check, HALO.checkMs);
  stops.push(() => { try { host.clearInterval?.(checkTimer); } catch { /* Gone. */ } stopPoll(); });
  return () => { for (const stop of stops) { try { stop(); } catch { /* Gone. */ } } };
}
