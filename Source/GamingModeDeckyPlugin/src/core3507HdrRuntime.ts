// Eternal Core 3.5.7 (docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): the HDR palette's live half. Follows the agent's
// HDR state (GET /core/display/hdr, a long poll, so a toggle or a new SDR white level reaches every document within about
// a second), keeps the setting (Settings > Core > Display > HDR palette: Auto / Off, Steam's localStorage) and publishes
// both on the hub coreUi.ts reads (core3507Hdr.ts HDR_HUB_KEY). Also the UI Tour's colour probes and the in-game swatch.

import { readHdrDisplay } from "./api";
import { swatchDocIndex3508 } from "./core3508"; // 3.5.8 (item 2)
import { CORE } from "./corePalette";
import { HDR_HUB_KEY, HDR_PALETTE_SETTING_KEY, SWATCH_CSS_PX, SWATCH_ID, SWATCH_INSET_PX, activeScale, hdrChoice, hdrColourFor, hdrSurfaceLifted, hdrTourState, parseHdrDisplay, physicalRect, playProbe,
  type HdrDisplayState, type HdrHub, type HdrPaletteChoice, type HdrProbeBlock, type ProbeRect } from "./core3507Hdr";

// The long poll: 25 s a request; after a failure (no agent, an older agent without the endpoint) 5 s, doubling to 60 s.
export const HDR_POLL_WAIT_MS = 25_000;
export const HDR_RETRY_MS = [5_000, 10_000, 20_000, 40_000, 60_000] as const;

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const storage = (): Storage | undefined => { try { return typeof localStorage === "undefined" ? undefined : localStorage; } catch { return undefined; } };

let state: HdrDisplayState | null = null;
let choice: HdrPaletteChoice = (() => { try { return hdrChoice(storage()?.getItem(HDR_PALETTE_SETTING_KEY)); } catch { return "auto" as const; } })();
const listeners = new Set<() => void>();
const notify = () => { for (const listener of [...listeners]) { try { listener(); } catch { /* One listener cannot stop the others. */ } } };

export const hdrPalette = {
  state: (): HdrDisplayState | null => state,
  choice: (): HdrPaletteChoice => choice,
  setChoice(next: HdrPaletteChoice) {
    const value = hdrChoice(next);
    try { storage()?.setItem(HDR_PALETTE_SETTING_KEY, value); } catch { /* Kept for this session only. */ }
    if (value === choice) return;
    choice = value;
    notify();
  },
  subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  scale: (): number => activeScale(choice, state),
};

// Applies one answer; true when it changed what the palette does (on/off or the white level).
export function takeHdrAnswer(answer: unknown): boolean {
  const next = parseHdrDisplay(answer);
  if (!next) return false;
  const changed = !state || state.on !== next.on || state.sdrWhiteNits !== next.sdrWhiteNits || state.supported !== next.supported;
  state = next;
  if (changed) notify();
  return changed;
}

// Starts the watch and publishes the hub; answers the stop.
export function installHdrPalette(deps: { read?: typeof readHdrDisplay; later?: (run: () => void, ms: number) => any; cancel?: (handle: any) => void; log?: (line: string) => void } = {}): () => void {
  const read = deps.read ?? readHdrDisplay;
  const later = deps.later ?? ((run: () => void, ms: number) => setTimeout(run, ms));
  const cancel = deps.cancel ?? ((handle: any) => clearTimeout(handle));
  const host: any = globalThis;
  const hub: HdrHub = { state: hdrPalette.state, choice: hdrPalette.choice, subscribe: hdrPalette.subscribe };
  try { host[HDR_HUB_KEY] = hub; } catch { /* coreUi.ts then keeps the SDR sheet. */ }
  let stopped = false, failures = 0, timer: any;
  const abort = typeof AbortController === "undefined" ? undefined : new AbortController();
  const logChange = () => deps.log?.(`[Core HDR palette] ${state?.on ? `HDR on, SDR white ${state.sdrWhiteNits ?? "unknown"} nits, scale ${hdrPalette.scale().toFixed(3)}` : "HDR off: SDR palette"} (${choice})`);
  const unsubscribe = hdrPalette.subscribe(logChange);
  const loop = async () => {
    if (stopped) return;
    let answer: unknown = null;
    try { answer = await read(state?.revision ?? -1, HDR_POLL_WAIT_MS, abort?.signal); } catch { answer = null; }
    if (stopped) return;
    if (answer && parseHdrDisplay(answer)) { failures = 0; takeHdrAnswer(answer); timer = later(() => void loop(), 50); return; }
    const wait = HDR_RETRY_MS[Math.min(failures, HDR_RETRY_MS.length - 1)];
    failures++;
    timer = later(() => void loop(), wait);
  };
  void loop();
  return () => {
    stopped = true;
    unsubscribe();
    try { abort?.abort(); } catch { /* Gone. */ }
    if (timer !== undefined) { try { cancel(timer); } catch { /* Gone. */ } }
    try { if (host[HDR_HUB_KEY] === hub) delete host[HDR_HUB_KEY]; } catch { /* Gone. */ }
  };
}

// ---- The UI Tour ----
const mainRunning = (): boolean => { try { const id = Number((globalThis as any).SteamUIStore?.MainRunningAppID ?? 0); return Number.isFinite(id) && id > 0; } catch { return false; } };
const viewOf = (doc: any) => { const view = doc?.defaultView; return { dpr: Number(view?.devicePixelRatio) || 1, screenX: Number(view?.screenX) || 0, screenY: Number(view?.screenY) || 0 }; };
// Big Picture's window among the documents: the widest.
function mainDoc(docs: any[]): any {
  let best: any, width = 0;
  for (const doc of docs) { const w = Number(doc?.defaultView?.innerWidth) || 0; if (w > width) { best = doc; width = w; } }
  return best;
}
let swatch: { doc: any; rect: ProbeRect; drawn: string; lifted: boolean } | undefined;
// The block a capture's snapshot carries (coreUiTour.ts record, deps.colourProbe): a game capture's Play, the in-game
// swatch while it is shown, and the HDR state. Undefined when the capture has nothing to measure.
export function tourColourProbe(snapshot: string, docs: () => any[], route: () => string): HdrProbeBlock | undefined {
  const rects: ProbeRect[] = [];
  let lifted = false, drawn: string | undefined;
  if (swatch && swatch.doc?.getElementById?.(SWATCH_ID)) { rects.push(swatch.rect); lifted = swatch.lifted; drawn = swatch.drawn; }
  else {
    const doc = mainDoc((() => { try { return docs(); } catch { return []; } })());
    const play = doc ? playProbe(snapshot, viewOf(doc)) : undefined;
    if (play) { rects.push(play); lifted = hdrSurfaceLifted({ title: String(doc?.title ?? ""), running: mainRunning(), route: route() }); }
  }
  if (!rects.length) return undefined;
  return { rects, hdr: hdrTourState(choice, state, lifted), ...(drawn ? { drawn } : {}) };
}
// The tour's finish: the HDR state for index.json.
export function tourHdrState(): HdrProbeBlock["hdr"] { return hdrTourState(choice, state, false); }

// The in-game page's swatch: Core's crimson as Core's palette draws it in the overlay's Steam menu window (else the
// overlay's own window), at a fixed place clear of the menu's rows. Removed by hideSwatch (and by the next show).
export function showSwatch(docs: any[]): boolean {
  hideSwatch();
  const list = (Array.isArray(docs) ? docs : []).filter(doc => doc?.body && doc.defaultView);
  // 3.5.8 (item 2): the overlay's own menu window, never Big Picture's MainMenu behind the game (core3508.ts).
  const index = swatchDocIndex3508(list.map(d => ({ title: (() => { try { return d.title; } catch { return ""; } })(), focused: (() => { try { return d.hasFocus?.() === true; } catch { return false; } })() })));
  const doc = index >= 0 ? list[index] : undefined;
  if (!doc) return false;
  try {
    const surface = { title: String(doc.title ?? ""), running: mainRunning(), route: "" };
    const drawn = hdrColourFor(CORE.crimson, surface);
    const el = doc.createElement("div");
    el.id = SWATCH_ID;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText = `position:fixed;left:${SWATCH_INSET_PX.left}px;bottom:${SWATCH_INSET_PX.bottom}px;width:${SWATCH_CSS_PX}px;height:${SWATCH_CSS_PX}px;background:${drawn};z-index:2147483647;pointer-events:none;border-radius:0;`;
    doc.body.appendChild(el);
    const box = el.getBoundingClientRect();
    const rect = physicalRect("swatch", { left: box.left + box.width * 0.25, top: box.top + box.height * 0.25, width: box.width * 0.5, height: box.height * 0.5 }, viewOf(doc));
    if (!rect) { el.remove(); return false; }
    swatch = { doc, rect, drawn, lifted: hdrSurfaceLifted(surface) };
    return true;
  } catch { hideSwatch(); return false; }
}
export function hideSwatch(): void {
  const doc = swatch?.doc;
  swatch = undefined;
  try { doc?.getElementById?.(SWATCH_ID)?.remove(); } catch { /* Gone with its window. */ }
}
