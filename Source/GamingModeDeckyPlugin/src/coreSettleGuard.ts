// Eternal Core 3.4.20 (X12, Vonn: "animations play when a screen loads with focus already on something"): the settle
// guard. Steam puts .gpfocus on a page's first item a frame after the page mounts, so every focus effect (a cover's
// 222 ms lift and 420 ms sheen, a row's plate, a tab's line) played on page load and on a tab switch. Rule (Core guide):
// focus animates only when the user moves it.
//
// How: a document is "settled" until the user moves the focus with a direction (the D-pad or stick, Steam's DIR_* nav
// buttons, or the arrow keys). While settled, nothing focused (the focused element, its focus-within ancestors, a
// selected tab, a cover holding the focus, and their ::before / ::after) runs a transition or an animation: the landing item renders already in
// its focused state. The first directional move that really moves the focus (a focusin, or a changed .gpfocus at the
// button's release) arms the document (SETTLE_MOVED_ATTRIBUTE), so that move and every later one animates. Any other
// button (A opening a page, B going back, L1 / R1 switching tabs, Menu, the Quick Access button) or Enter / Escape
// settles it again, so the next page or tab lands still. A direction pressed where the focus cannot move arms nothing
// (no stray sheen on the landing item).
//
// A page container that merely holds the focus is not held, so Steam's page transitions are untouched.
// The rule sits in a cascade layer: an !important declaration in a layer beats every unlayered !important one whatever
// its specificity (Core's cover rules carry boosted selectors), so one short rule holds every focus effect. Reduced
// motion is unaffected (it only removes motion).

import { perfCount } from "./corePerf";

export const SETTLE_MOVED_ATTRIBUTE = "data-core-moved";
export const SETTLE_STYLE_ID = "core-settle-guard";
// Steam's GamepadButton DIR_UP..DIR_RIGHT (the left stick is translated to them).
export const DIRECTION_BUTTONS = [9, 10, 11, 12] as const;
export const DIRECTION_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Tab"] as const;
export const SETTLE_KEYS = ["Enter", "Escape", "Backspace", "GoBack"] as const;
// How long after a directional press its focus move may arrive.
export const SETTLE_ARM_MS = 400;
// 3.4.21 (Y2): when a release that has not seen its move yet looks again (inside SETTLE_ARM_MS).
export const SETTLE_RECHECK_MS = [60, 180] as const;

// The focused element itself (and a selected tab); an element that only holds the focus is held only when it is a cover
// (Core's covers and Steam's portrait box, `covers`): a page container holding the focus keeps Steam's own transitions.
export const SETTLE_COVERS = [".core-tile", ".core-favorite", ".core-ctile", ".core-home-tile"] as const;
export function settleCss(covers: string[] = []): string {
  const within = [...SETTLE_COVERS, ...covers].filter(Boolean).join(",");
  // A cover inside the focused element too (Steam's Library may focus the Focusable around a portrait box).
  const held = `:is(:is(.gpfocus,:focus,:focus-visible,[aria-selected="true"]),:is(${within}):is(.gpfocuswithin,:focus-within),:is(.gpfocus,:focus-visible) :is(${within}))`;
  const gate = `html:not([${SETTLE_MOVED_ATTRIBUTE}])`;
  return `@layer core-settle{${gate} ${held},${gate} ${held}::before,${gate} ${held}::after{transition:none !important;animation:none !important}}`;
}
export const SETTLE_CSS = settleCss();

export type SettleInput = { kind: "button"; button: number } | { kind: "key"; key: string };
// What an input does: "arm" (a direction: the focus move it makes animates), "settle" (anything else that can open a
// page or switch a tab), or nothing. Pure.
export function settleAction(input: SettleInput): "arm" | "settle" | undefined {
  if (input.kind === "button") {
    if ((DIRECTION_BUTTONS as readonly number[]).includes(input.button)) return "arm";
    return input.button > 0 ? "settle" : undefined;
  }
  if ((DIRECTION_KEYS as readonly string[]).includes(input.key)) return "arm";
  if ((SETTLE_KEYS as readonly string[]).includes(input.key)) return "settle";
  return undefined;
}

export type SettleDeps = { docs: () => Document[]; covers?: () => string[]; now?: () => number; interval?: number };

// One set of listeners per Steam document; the style element is added once per document.
export function installSettleGuard(deps: SettleDeps): () => void {
  const now = deps.now ?? (() => Date.now());
  const watched = new Map<Document, () => void>();
  const css = () => { let covers: string[] = []; try { covers = deps.covers?.() ?? []; } catch { covers = []; } return settleCss(covers); };
  const writeStyle = (doc: Document) => {
    try {
      let style = doc.getElementById(SETTLE_STYLE_ID);
      if (!style && doc.head) { style = doc.createElement("style"); style.id = SETTLE_STYLE_ID; doc.head.appendChild(style); }
      const text = css();
      if (style && style.textContent !== text) style.textContent = text;
    } catch { /* Focus effects play as before. */ }
  };
  const attach = (doc: Document) => {
    const root = doc.documentElement;
    if (!root) return;
    writeStyle(doc);
    let armedAt = Number.NEGATIVE_INFINITY, before: Element | null = null;
    const focused = (): Element | null => {
      try { const list = doc.getElementsByClassName("gpfocus"); return list.length ? list[list.length - 1] : (doc.activeElement as Element | null); } catch { return null; }
    };
    const move = () => { if (!root.hasAttribute(SETTLE_MOVED_ATTRIBUTE)) root.setAttribute(SETTLE_MOVED_ATTRIBUTE, ""); };
    const settle = () => { armedAt = Number.NEGATIVE_INFINITY; if (root.hasAttribute(SETTLE_MOVED_ATTRIBUTE)) root.removeAttribute(SETTLE_MOVED_ATTRIBUTE); };
    const input = (action: "arm" | "settle" | undefined) => {
      if (action === "arm") { armedAt = now(); before = focused(); }
      else if (action === "settle") settle();
    };
    const onButtonDown = (event: any) => input(settleAction({ kind: "button", button: Number(event?.detail?.button) || 0 }));
    const onKeyDown = (event: any) => input(settleAction({ kind: "key", key: String(event?.key ?? "") }));
    const armed = () => now() - armedAt <= SETTLE_ARM_MS;
    // 3.4.21 (Y2): a focus that arrives with no direction pressed (a page's or a tab's landing item, a tab opened through
    // Steam's tab model as the UI Tour and L1 / R1's follow do, a focus Core or Steam sets in code) settles the document:
    // that item lands still. 3.4.20 left the document armed from the last D-pad walk, so a tab switched without a button
    // played the whole entrance (lift, sheen, bar scaling in) on its first cover.
    const onFocusIn = () => { perfCount("settle-guard"); if (armed()) move(); else settle(); };
    // Steam may move its focus class without a DOM focus: at the button's release, a changed .gpfocus is a move.
    const onButtonUp = () => { if (armed() && focused() !== before) move(); };
    // 3.4.21 (Y2: the UI Tour's walk presses Down and releases it in the same task, before Steam has moved its focus
    // class): a release that has not seen the move yet looks again a little later, inside the press's window.
    const later: any[] = [];
    const onButtonUpLate = () => {
      if (!armed() || root.hasAttribute(SETTLE_MOVED_ATTRIBUTE) || focused() !== before) return;
      for (const timer of later.splice(0)) clearTimeout(timer);
      for (const ms of SETTLE_RECHECK_MS) { try { later.push(setTimeout(() => { if (armed() && focused() !== before) move(); }, ms)); } catch { /* The focusin still arms it. */ } }
    };
    const onRelease = () => { onButtonUp(); onButtonUpLate(); };
    try {
      doc.addEventListener("vgp_onbuttondown", onButtonDown, true);
      doc.addEventListener("vgp_onbuttonup", onRelease, true);
      doc.addEventListener("keydown", onKeyDown, true);
      doc.addEventListener("focusin", onFocusIn, true);
    } catch { return; }
    watched.set(doc, () => {
      try {
        doc.removeEventListener("vgp_onbuttondown", onButtonDown, true); doc.removeEventListener("vgp_onbuttonup", onRelease, true);
        for (const timer of later) clearTimeout(timer);
        doc.removeEventListener("keydown", onKeyDown, true); doc.removeEventListener("focusin", onFocusIn, true);
        doc.getElementById(SETTLE_STYLE_ID)?.remove(); root.removeAttribute(SETTLE_MOVED_ATTRIBUTE);
      } catch { /* Gone with its window. */ }
    });
  };
  const sweep = () => {
    let docs: Document[] = [];
    try { docs = (deps.docs() ?? []).filter(Boolean); } catch { docs = []; }
    for (const doc of docs) { if (!watched.has(doc)) attach(doc); else writeStyle(doc); }
    for (const [doc, stop] of watched) if (!docs.includes(doc)) { stop(); watched.delete(doc); }
  };
  sweep();
  const timer = setInterval(sweep, deps.interval ?? 2000);
  return () => { clearInterval(timer); for (const stop of watched.values()) stop(); watched.clear(); };
}
