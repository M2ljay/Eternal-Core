// Eternal Core 3.4.27 (agent m4/3427-qam; QUEUE-3.4.15 AV1, AV11): the Power menu's confirm and entrance, and Quick Access
// > Core's one Brightness slider, its Volume slider, the merged Display row and the panel's controller scrolling.
// Pure (no imports): tests/core3427-qam.test.mjs. CSS rides in Core's motion sheet (coreMotion3425.ts MOTION_CSS), which is
// in every document Core UI styles from its first pass; no has-selector, no substring class selectors.

// ---- AV1: the Power menu ----
// Vonn's TV pass on 3.4.26: Restart's confirmation took only a mouse click. It is Core's own confirm (powerMenuPatch.ts
// StarfieldPowerList), not Steam's dialog: an inline row drawn after the four rows, whose Cancel asked for focus with
// autoFocus, which Steam's navigation does not honour inside a context menu that is already open, so the focus stayed on
// Restart (D-pad Down walked to Turn off, A re-opened the same confirm, B closed the whole menu). Now the confirm is a
// small dialog in the list's place (the emblem and POWER stay): its two buttons are the only focusable things while it is
// up, the focus is put on the confirm button in React's commit (and again on the next frames until it holds), D-pad
// Left/Right moves between Restart and Cancel, A presses the focused one, B cancels from anywhere in it and the focus goes
// back to the row it came from.
export const POWER_CONFIRM_FOCUS_FRAMES = 8;
// Moves the focus onto `selector` inside `root` now and on the next frames until it holds (Steam's navigation can take it
// back for a frame while the menu re-renders). Answers whether the first try landed.
export function focusInside(root: any, selector: string, frame?: (run: () => void) => unknown, frames = POWER_CONFIRM_FOCUS_FRAMES): boolean {
  const take = (): boolean => {
    try {
      const target = root?.querySelector?.(selector);
      if (!target?.focus) return false;
      const doc = target.ownerDocument;
      if (doc?.activeElement === target) return true;
      target.focus({ preventScroll: true });
      return doc?.activeElement === target;
    } catch { return false; }
  };
  const first = take();
  const schedule = frame ?? ((run: () => void) => { try { return (root?.ownerDocument?.defaultView ?? globalThis as any).requestAnimationFrame?.(run); } catch { return undefined; } });
  // Again on each frame until it has held for two frames in a row (at most `frames` frames).
  let left = frames, held = 0;
  const again = () => { if (left-- <= 0) return; if (take()) { if (++held >= 2) return; } else held = 0; schedule(again); };
  try { schedule(again); } catch { /* One try only. */ }
  return first;
}

// The entrance (AN6 did not hold, "jitter on open remains"). Two things moved after the menu mounted:
// - Core's host loop found the menu and the power menu's window as Starfield hosts (coreUiStyles.ts CORE_UI_HOSTS
//   "power-menu", "power-menu-screen") and added two more drifting Starfield canvases a moment after the list was drawn,
//   over the list's own (tour 3.4.25 81-power-menu.json: canvas[data-core-ui-stars="power-menu"] beside the list's
//   div.core-power-backdrop canvas[data-core-stars]): the sky changed under the menu as it opened. While Core's list is
//   open (html[data-core-power-open], set in React's commit before the first paint) those canvases are never drawn; the
//   list's own Starfield, there from the first frame, is the only one.
// - Steam focuses the first row as the menu opens, and the rows' focus transition played the plate and the bar in (X12:
//   focus animates only when the user moves it). The rows take no transition until the focus has moved inside the list
//   once (data-core-power-moved, written on that first move by watchPowerMoves: an attribute, no re-render).
export const POWER_OPEN_ATTRIBUTE = "data-core-power-open";
export const POWER_MOVED_ATTRIBUTE = "data-core-power-moved";
export const POWER_HOST_STARS = ["power-menu", "power-menu-screen"] as const;
const OPEN = `html[${POWER_OPEN_ATTRIBUTE}]`;
export const POWER_3427_CSS = [
  `${POWER_HOST_STARS.map(id => `${OPEN} canvas[data-core-ui-stars="${id}"]`).join(",")}{display:none!important}`,
  `.core-power-list:not([${POWER_MOVED_ATTRIBUTE}]) > *,.core-power-list:not([${POWER_MOVED_ATTRIBUTE}]) > * *,`
    + `.core-power-list:not([${POWER_MOVED_ATTRIBUTE}]) > *::before,.core-power-list:not([${POWER_MOVED_ATTRIBUTE}]) > *::after{transition:none!important;animation:none!important}`,
].join("\n");

// Marks the list once the focus moves from one of its own elements to another (Steam's opening focus comes from outside the
// list, so it does not count). Answers the undo.
export function watchPowerMoves(list: any): () => void {
  if (!list?.addEventListener) return () => {};
  const moved = (event: any) => {
    try {
      const from = event?.relatedTarget;
      if (from && from !== list && list.contains?.(from) && list.contains?.(event.target)) {
        list.setAttribute(POWER_MOVED_ATTRIBUTE, "1");
        list.removeEventListener("focusin", moved);
      }
    } catch { /* The rows keep no transition. */ }
  };
  list.addEventListener("focusin", moved);
  return () => { try { list.removeEventListener("focusin", moved); } catch { /* Gone. */ } };
}

// ---- AV11: Quick Access > Core ----
// One "Brightness" slider (it replaces OLED brightness in TV picture and TV brightness under TV volume) and one "Volume"
// slider. With the LG TV paired the slider drives the TV's own brightness (agent POST /core/tv/picture, backlight through
// the alert-close route on the C9: agent.log "set through backlight (alert-close); read back 99"; the agent falls back to
// Windows' SDR brightness on its own when the TV refuses or is gone). Without a paired TV, or when the TV never gave a
// level, it is the software brightness (the agent's dimmer, Settings > Display's "Software brightness").
export type BrightnessSource = "tv" | "windows-sdr" | "software";
export function quickBrightness(state: { tvPaired: boolean; tvLevel: number | null; tvPath?: "tv" | "windows-sdr" | null; tvFailed?: boolean;
  software?: { available: boolean; level: number } | null }): { source: BrightnessSource; level: number } | null {
  const pct = (value: number) => Math.max(0, Math.min(100, Math.round(value)));
  if (state.tvPaired && typeof state.tvLevel === "number" && Number.isFinite(state.tvLevel)) return { source: state.tvPath === "windows-sdr" ? "windows-sdr" : "tv", level: pct(state.tvLevel) };
  // Paired and still reading: nothing yet (no slider that jumps from one source to the other).
  if (state.tvPaired && !state.tvFailed) return null;
  const software = state.software;
  return software?.available === true && Number.isFinite(software.level) ? { source: "software", level: pct(software.level) } : null;
}

export type QuickSliderWords = { volume: string; brightness: string; tvPicture: string };
const SLIDER_WORDS: Record<string, QuickSliderWords> = {
  en: { volume: "Volume", brightness: "Brightness", tvPicture: "TV picture" },
  it: { volume: "Volume", brightness: "Luminosità", tvPicture: "Immagine TV" },
  es: { volume: "Volumen", brightness: "Brillo", tvPicture: "Imagen de la TV" },
  fr: { volume: "Volume", brightness: "Luminosité", tvPicture: "Image de la TV" },
  de: { volume: "Lautstärke", brightness: "Helligkeit", tvPicture: "TV-Bild" },
  pt: { volume: "Volume", brightness: "Brilho", tvPicture: "Imagem da TV" },
  uk: { volume: "Гучність", brightness: "Яскравість", tvPicture: "Зображення ТВ" },
  ru: { volume: "Громкость", brightness: "Яркость", tvPicture: "Изображение ТВ" },
  zh: { volume: "音量", brightness: "亮度", tvPicture: "电视画面" },
  ja: { volume: "音量", brightness: "明るさ", tvPicture: "テレビの映像" },
  ko: { volume: "볼륨", brightness: "밝기", tvPicture: "TV 화면" },
  hi: { volume: "वॉल्यूम", brightness: "चमक", tvPicture: "टीवी पिक्चर" },
};
export const quickSliderLanguages = Object.keys(SLIDER_WORDS);
export function quickSliderWords(locale: string): QuickSliderWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return SLIDER_WORDS[language === "ua" ? "uk" : language] ?? SLIDER_WORDS.en;
}

// The Display row's value now that TV picture is part of it: the display mode, then the TV's picture mode ("4K 120 · Game").
export function displayAndPictureValue(display: string, picture: string): string {
  return [display, picture].map(part => String(part ?? "").trim()).filter(Boolean).join(" · ");
}

// The panel scrolls with the controller. Quick Access > Core sat in a scroll panel of its own (Core's ScrollPanel inside
// Steam's tab, plus Quick Settings' column, overflow-x hidden and so a scroller too: core-ui-snapshot-20261208-231133.json,
// qamContent: div._1QO7bWVxsVONFdHDAJGCtF (Steam's tab, overflow hidden auto, 671 px) > div.ph-controls > div
// ._29WypCpglgRKsR_fMPsoFX (Core's ScrollPanel, overflow hidden auto, exactly the panel's height) > ... > div.qsRedesign
// (overflow hidden auto)). Steam scrolls the scroll panel nearest the focus, Core's, which is never shorter than its
// content, so nothing moved and rows below the fold could not be reached. In Quick Access the panel now has no scroll
// panel of its own (ControlCenter.tsx), qsRedesign clips sideways without becoming a scroller, and as a backstop a focus
// move that lands outside Steam's tab scroller scrolls it by the distance needed (QUICK_SCROLL_PAD from the edge).
export const QUICK_SCROLL_PAD = 12;
// How far to scroll a scroller showing view (its visible top and bottom) so the focused box is inside it: negative up,
// positive down, 0 when it already shows.
export function quickScrollDelta(box: { top: number; bottom: number }, view: { top: number; bottom: number }, pad = QUICK_SCROLL_PAD): number {
  if (![box.top, box.bottom, view.top, view.bottom].every(Number.isFinite) || view.bottom <= view.top) return 0;
  if (box.bottom - box.top >= view.bottom - view.top - 2 * pad) return box.top - (view.top + pad);
  if (box.bottom > view.bottom - pad) return box.bottom - (view.bottom - pad);
  if (box.top < view.top + pad) return box.top - (view.top + pad);
  return 0;
}
// The scroller above `element` (the first ancestor that scrolls vertically and is not inside `.ph-controls`).
export function quickScroller(element: any): any {
  try {
    const view = element?.ownerDocument?.defaultView;
    for (let node = element?.parentElement; node; node = node.parentElement) {
      if (node.closest?.(".ph-controls")) continue;
      const overflow = view?.getComputedStyle?.(node)?.overflowY ?? "";
      if (!/auto|scroll/.test(overflow)) continue;
      // 3.5.1: a box that may scroll but has nothing to scroll is passed over (scrolling it moves nothing).
      const height = Number(node.scrollHeight), client = Number(node.clientHeight);
      if (Number.isFinite(height) && Number.isFinite(client) && client > 0 && height <= client + 1) continue;
      return node;
    }
  } catch { /* None. */ }
  return undefined;
}
// Follows the focus inside `root` (Core's tab): each focus that lands outside the scroller's visible part scrolls it. Answers
// the undo.
// `note` (3.5.1) hears each outcome ("scrolled", "visible", "no-scroller"), for the tour's diagnostics.
export function followQuickFocus(root: any, note?: (outcome: string) => void): () => void {
  if (!root?.addEventListener) return () => {};
  const follow = (event: any) => {
    try {
      const target = event?.target;
      if (!target?.getBoundingClientRect) return;
      const scroller = quickScroller(target) ?? quickScroller(root);
      if (!scroller?.getBoundingClientRect) { note?.("no-scroller"); return; }
      const box = target.getBoundingClientRect(), view = scroller.getBoundingClientRect();
      const delta = quickScrollDelta(box, view);
      if (delta) scroller.scrollTop = Math.max(0, Number(scroller.scrollTop) + delta);
      note?.(delta ? "scrolled" : "visible");
    } catch { /* Steam's own scrolling stands. */ }
  };
  root.addEventListener("focusin", follow);
  return () => { try { root.removeEventListener("focusin", follow); } catch { /* Gone. */ } };
}

// ---- Tour checks (coreUiChecks.ts checks3427Qam reads these names) ----
export const QAM_3427 = { powerConfirm: "data-core-power-confirm", powerList: "data-core-power-list", brightness: "data-core-brightness-source" } as const;

export const QAM_3427_CSS = [
  "/* 3.4.27 (AV1): the Power menu drawn settled, one Starfield, no focus transition until the user moves. */", POWER_3427_CSS,
].join("\n");
