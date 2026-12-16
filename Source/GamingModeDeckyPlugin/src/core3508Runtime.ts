// Eternal Core 3.5.8: the Steam-bound half of core3508.ts (the in-game Walkthrough's watch and fallback; the in-game Steam
// menu following its focus). The pure rules are in core3508.ts (tests/core3508.test.mjs).
import { CORE } from "./corePalette";
import { menuScrollDelta3508, menuScrollerIndex3508, webWatchStep3508, webWords3508, WEB_POLL_MS, type ScrollFacts, type WebWatchState } from "./core3508";

const read = <T>(run: () => T): T | undefined => { try { return run(); } catch { return undefined; } };

// ---- The in-game Steam menu follows its focus ----
// The ancestors of `row` up to (not including) `stop`, nearest first, with what decides whether each one scrolls.
function chainOf(row: any, stop: any, limit = 12): { nodes: any[]; facts: ScrollFacts[] } {
  const nodes: any[] = [], facts: ScrollFacts[] = [];
  const view = read(() => row.ownerDocument.defaultView);
  for (let node = read(() => row.parentElement); node && node !== stop && nodes.length < limit; node = read(() => node.parentElement)) {
    nodes.push(node);
    facts.push({ overflowY: String(read(() => view?.getComputedStyle?.(node)?.overflowY) ?? ""), scrollHeight: Number(read(() => node.scrollHeight)) || 0, clientHeight: Number(read(() => node.clientHeight)) || 0 });
  }
  return { nodes, facts };
}
// The box that scrolls `row` (Steam's own column: AppColumn, NavigationColumn or the Menu, reached by the class maps'
// `stop`), or undefined.
export function menuScrollerOf3508(row: any, stop: any): any {
  const { nodes, facts } = chainOf(row, stop);
  const index = menuScrollerIndex3508(facts);
  return index >= 0 ? nodes[index] : undefined;
}
// Scrolls the focused row of the in-game menu into view. Answers the delta.
export function followMenuFocus3508(row: any, stop: any): number {
  const scroller = menuScrollerOf3508(row, stop);
  if (!scroller) return 0;
  const box = read(() => row.getBoundingClientRect()), view = read(() => scroller.getBoundingClientRect());
  if (!box || !view) return 0;
  const delta = menuScrollDelta3508(box, view);
  if (delta) { try { scroller.scrollTop = Math.max(0, (Number(scroller.scrollTop) || 0) + delta); } catch { /* Steam's own scrolling stands. */ } }
  return delta;
}
// Every overlay MainMenu document follows its focus inside `menuSelector` (the class map's Menu). Answers the undo.
export function watchMenuScroll3508(doc: Document, menuSelector: () => string | undefined): () => void {
  const follow = (event: any) => {
    try {
      const selector = menuSelector();
      const target = event?.target;
      const menu = selector ? target?.closest?.(selector) : undefined;
      if (!menu) return;
      // After Steam has moved its focus (and the anchored list rendered): the next frame.
      const view: any = doc.defaultView;
      const run = () => { try { followMenuFocus3508(target, menu.parentElement ?? menu); } catch { /* Steam's own scrolling stands. */ } };
      if (typeof view?.requestAnimationFrame === "function") view.requestAnimationFrame(run); else run();
    } catch { /* Steam's own scrolling stands. */ }
  };
  try { doc.addEventListener("focusin", follow, true); } catch { return () => {}; }
  return () => { try { doc.removeEventListener("focusin", follow, true); } catch { /* Gone with its window. */ } };
}

// ---- The in-game Walkthrough: a spinner, then the page or Core's fallback; B always gets out ----
export const WEB_WATCH_ID = "core-web-watch-3508";
const BUTTON_CANCEL = 2;
export type WebWatchDeps = {
  doc: () => Document | undefined;
  route: () => string;
  front: () => boolean;
  locale: () => string;
  now: () => number;
  every: (run: () => void, ms: number) => any;
  stop: (handle: any) => void;
  // Back to the game's page in Big Picture (and the game behind it): Steam's own navigation.
  back: () => void;
  log: (line: string) => void;
};
let current: { stop: () => void; state: WebWatchState } | undefined;
// The last watch's outcome, for the tour's live Walkthrough page.
export function webWatchState3508(): WebWatchState | "none" { return current?.state ?? "none"; }
export function startWebWatch3508(deps: WebWatchDeps, what: string): () => void {
  current?.stop();
  const started = deps.now();
  let browserSince: number | undefined, loadedAt: number | undefined, timer: any, el: HTMLElement | undefined, keys: ((event: any) => void) | undefined;
  const state = { stop: () => {}, state: "spinner" as WebWatchState };
  const remove = () => {
    const doc = read(() => el?.ownerDocument);
    if (keys && doc) { try { doc.removeEventListener("vgp_onbuttondown", keys, true); doc.removeEventListener("keydown", keys, true); } catch { /* Gone. */ } }
    keys = undefined;
    try { el?.remove(); } catch { /* Gone with its window. */ }
    el = undefined;
  };
  const draw = (kind: "spinner" | "fallback") => {
    const doc = deps.doc();
    if (!doc?.body) return;
    const words = webWords3508(read(() => deps.locale()));
    if (!el || el.ownerDocument !== doc) { remove(); el = doc.createElement("div"); el.id = WEB_WATCH_ID; doc.body.appendChild(el); }
    el.setAttribute("data-core-web-watch", kind);
    el.setAttribute("style", `position:fixed;inset:0;z-index:2147483646;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;background:${kind === "fallback" ? CORE.black : "rgba(0,0,0,0.72)"};color:${CORE.white};font-family:"Motiva Sans",Arial,sans-serif;pointer-events:${kind === "fallback" ? "auto" : "none"}`);
    const spinner = `<div style="width:44px;height:44px;border-radius:50%;border:3px solid ${CORE.gunmetalRaised};border-top-color:${CORE.crimson};animation:core-web-spin 900ms linear infinite"></div><style>@keyframes core-web-spin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){#${WEB_WATCH_ID} div{animation:none!important}}</style>`;
    const esc = (text: string) => text.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" } as Record<string, string>)[c]);
    el.innerHTML = kind === "spinner"
      ? `${spinner}<div style="font-size:18px;font-weight:600;color:${CORE.steel}">${esc(words.opening)}</div>`
      : `<div style="font-size:26px;font-weight:700">${esc(words.failed)}</div><div style="font-size:16px;color:${CORE.hint}">${esc(words.hint)}</div>` +
        `<button type="button" class="DialogButton Focusable" style="margin-top:8px;min-width:160px;height:44px;border:0;border-radius:4px;background:${CORE.crimson};color:${CORE.white};font-size:17px;font-weight:700">${esc(words.back)}</button>`;
    const button = el.querySelector("button") as HTMLElement | null;
    if (button) { button.addEventListener("click", () => leave("back")); try { button.focus(); } catch { /* Steam's focus. */ } }
    if (!keys) {
      // B (Steam's cancel) and Escape always close it, spinner or fallback.
      keys = (event: any) => {
        const cancel = event?.type === "keydown" ? event.key === "Escape" || event.key === "Backspace" : Number(event?.detail?.button) === BUTTON_CANCEL;
        if (!cancel) return;
        try { event.preventDefault?.(); event.stopPropagation?.(); } catch { /* Steam's own. */ }
        leave("b");
      };
      try { doc.addEventListener("vgp_onbuttondown", keys, true); doc.addEventListener("keydown", keys, true); } catch { /* The button only. */ }
    }
  };
  const finish = () => { if (timer !== undefined) { try { deps.stop(timer); } catch { /* Gone. */ } timer = undefined; } };
  const leave = (how: string) => {
    finish();
    const was = state.state;
    remove();
    state.state = "done";
    if (how !== "ok") { try { deps.log(`Core in-game: ${what} closed by ${how} (${was})`); } catch { /* Diagnostics only. */ } try { deps.back(); } catch { /* Steam's own. */ } }
  };
  const look = () => {
    const t = deps.now() - started;
    const route = String(read(() => deps.route()) ?? ""), front = read(() => deps.front()) === true;
    if (browserSince === undefined && /^\/(?:externalweb|steamweb)/.test(route) && front) browserSince = t;
    if (browserSince !== undefined && !(/^\/(?:externalweb|steamweb)/.test(route) && front) && loadedAt === undefined) browserSince = undefined;
    const next = webWatchStep3508({ elapsedMs: t, route, front, browserSince, loadedAt });
    if (next !== state.state) { try { deps.log(`Core in-game: ${what} page ${next} after ${Math.round(t)} ms (route ${route.slice(0, 40) || "?"}, Big Picture ${front ? "in front" : "behind"})`); } catch { /* Diagnostics only. */ } }
    if (next === "loaded" && loadedAt === undefined) { loadedAt = t; remove(); }
    if (next === "fallback") { finish(); state.state = "fallback"; draw("fallback"); return; }
    if (next === "done") { finish(); remove(); state.state = "done"; return; }
    state.state = next;
  };
  draw("spinner");
  timer = deps.every(look, WEB_POLL_MS);
  state.stop = () => { finish(); remove(); };
  current = state;
  return state.stop;
}
