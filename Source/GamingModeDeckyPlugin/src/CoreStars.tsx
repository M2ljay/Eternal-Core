import { SP_REACT as React } from "./decky";
import { prepareSurface, sharedStarfield } from "./coreStarfield";
import { STAR_UI_FPS } from "./core3506";
import { coreUiSetting } from "./coreUiSetting";

// Eternal Core: the Core Starfield behind one of Core's own black pages (the Jarvis page), per "black means
// starfield" (docs/eternal/CORE-UI.md). The parent must be positioned with isolation: isolate. Shares the one field
// with Core UI's canvases; draws at most 30 frames a second, holds still while a game runs, while the page is
// hidden and under reduced motion, and shows nothing while the Core UI setting is off.
export function CoreStars() {
  const on = React.useSyncExternalStore(coreUiSetting.subscribe, coreUiSetting.get, coreUiSetting.get);
  const canvas = React.useRef<HTMLCanvasElement | null>(null);
  // 3.4.28 (AW5): set up in the commit (a layout effect) and drawn once there, so the first frame already shows the stars
  // (the Power menu's backdrop and the Jarvis page), not a black canvas until the next animation frame.
  (React.useLayoutEffect ?? React.useEffect)(() => {
    const element = canvas.current;
    if (!on || !element) return;
    const view = element.ownerDocument?.defaultView ?? window;
    const field = sharedStarfield();
    let frame: number | undefined, last: number | undefined, stopped = false;
    const still = () => {
      try {
        const running = Number((window as any).SteamUIStore?.MainRunningAppID ?? 0) > 0;
        return running || view.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
      } catch { return false; }
    };
    // 3.4.16: backed at the window's devicePixelRatio (coreStarfield.ts prepareSurface), drawn in CSS pixels.
    const paint = () => {
      const width = Math.round(element.clientWidth), height = Math.round(element.clientHeight);
      const context = prepareSurface(element, width, height, Number(view.devicePixelRatio) || 1);
      if (context) field.draw(context, width, height);
    };
    const tick = (time: number) => {
      frame = undefined;
      if (stopped) return;
      if (element.ownerDocument?.visibilityState === "hidden") { frame = view.requestAnimationFrame(tick); return; }
      if (last === undefined || time - last >= 1000 / STAR_UI_FPS - 1 /* 3.5.6 (item 1): 30 a second, as this comment always said */) {
        last = time;
        if (!still()) field.advanceTo(time);
        paint();
      }
      // Held still: check again twice a second instead of every frame.
      if (still()) { const timer = view.setTimeout(() => { if (!stopped) frame = view.requestAnimationFrame(tick); }, 500); frame = -timer; }
      else frame = view.requestAnimationFrame(tick);
    };
    try { paint(); } catch { /* The next frame draws. */ } // 3.4.28 (AW5)
    frame = view.requestAnimationFrame(tick);
    return () => {
      stopped = true;
      if (frame !== undefined) { if (frame < 0) view.clearTimeout(-frame); else view.cancelAnimationFrame(frame); }
    };
  }, [on]);
  if (!on) return null;
  return <canvas ref={canvas} aria-hidden="true" data-core-stars="page"
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", zIndex: -1, pointerEvents: "none", background: "#000000" }} />;
}
