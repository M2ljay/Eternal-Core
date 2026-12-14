// Eternal Core 3.5.2: the Steam-bound half of the in-game Control Map (core3502Control.ts holds the pure half). Reads Steam's
// controller list, battery messages and layout list, the controller's picture through the backend, and runs the Quick
// Controls through Steam's own calls. Everything here is guarded: a call Steam does not have answers "unavailable" and
// the panel still shows what is known.
import { call } from "./controlBackend";
import { logToAgent } from "./api";
import { batteryUpdates } from "./coreAvatarRing";
import { CORE_UI_CLASS_MAPS_KEY } from "./coreUi";
import { plainSelector } from "./coreUiStyles";
import { leafTexts, previewFromTexts } from "./coreInGameLayout";
import {
  CONTROL_MAP_CLASS, CONTROL_MAP_LEFT_VAR, controlMapModel, controlMapWords, flashQuick, layoutsFrom, nextLayout, nextRumble, quickForButton,
  quickControlsLive, readControllers, renderControlMap, summaryPairs, swapPlan, type LayoutEntry, type QuickId,
} from "./core3502Control";
// 3.5.3 (Players, core3503Players.ts): charging from the same battery messages.
import { chargingUpdates } from "./core3503Players";

const log = (line: string) => { try { logToAgent(`Core in-game: ${line}`); } catch { /* Diagnostics only. */ } };
const input = () => (window as any).SteamClient?.Input;
const controllerList = (): unknown => { try { return (window as any).ControllerStore?.GetControllers?.() ?? []; } catch { return []; } };
const classMaps = () => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } };

// ---- Steam's data, registered once ----
const battery = new Map<string, number>();
const charging = new Map<string, boolean>();
const layoutMessages: any[] = [];
const queried = new Set<string>();
const gyroAsked = new Map<number, boolean>();
let registered = false;
function register() {
  if (registered) return;
  registered = true;
  try { input()?.RegisterForControllerBatteryChanges?.((message: unknown) => { for (const { index, level } of batteryUpdates(message)) battery.set(index, level); for (const item of chargingUpdates(message)) charging.set(item.index, item.charging); }); } catch { /* No battery. */ }
  try {
    input()?.RegisterForControllerConfigInfoMessages?.((messages: unknown) => {
      if (!Array.isArray(messages)) return;
      for (const item of messages.slice(0, 200)) if (item && typeof (item as any).URL === "string") {
        const at = layoutMessages.findIndex(old => old.URL === (item as any).URL && old.appID === (item as any).appID);
        if (at >= 0) layoutMessages[at] = item; else layoutMessages.push(item);
      }
      if (layoutMessages.length > 400) layoutMessages.splice(0, layoutMessages.length - 400);
    });
  } catch { /* No layout list. */ }
}
function layoutsFor(appId: number, index: number): LayoutEntry[] {
  const key = `${appId}:${index}`;
  if (!queried.has(key) && appId > 0) {
    queried.add(key);
    try { input()?.QueryControllerConfigsForApp?.(appId, index, false); } catch { /* No list. */ }
  }
  return layoutsFrom(layoutMessages, appId);
}

// ---- The picture: %APPDATA%\GamingMode\controllers\<name>.png through the backend, once per name ----
const pictures = new Map<string, string | null>();
export function pictureFor(name: string, redraw: () => void): string | undefined {
  if (!name) return undefined;
  if (pictures.has(name)) return pictures.get(name) ?? undefined;
  pictures.set(name, null);
  void call<[string], { ok?: boolean; data?: string }>("core_controller_picture", name)
    .then(answer => { if (answer?.ok && typeof answer.data === "string") { pictures.set(name, answer.data); redraw(); } })
    .catch(() => undefined);
  return undefined;
}

// ---- 3.5.3 (Players, core3503PlayersRuntime.ts): the same registrations, the same battery and the same pulse ----
export function registerControllerData(): void { register(); }
export const batteryFor = (index: number): number | undefined => battery.get(String(index));
export const chargingFor = (index: number): boolean | undefined => charging.get(String(index));
// Steam's haptic event on one controller, twice (the Control Map's View ping). False when Steam has no haptic call.
export function pingController(index: number, pulses = 2): boolean {
  const steam = input();
  const fire = steam?.ForceSimpleHapticEvent ?? steam?.TriggerSimpleHapticEvent;
  if (typeof fire !== "function") return false;
  const pulse = () => { try { fire.call(steam, index, 2, 2, 2, 6); } catch { /* No pulse. */ } };
  pulse();
  for (let at = 1; at < pulses; at++) setTimeout(pulse, 160 * at);
  return true;
}

// ---- Drawing ----
export function drawControlMap(doc: Document, card: HTMLElement, appId: number, lang: string, panes: string[]): void {
  register();
  const words = controlMapWords(lang);
  const controllers = readControllers(controllerList());
  const p1 = controllers[0];
  const maps = classMaps();
  const pane = panes.map(selector => { try { return doc.querySelector(selector); } catch { return null; } }).find(Boolean) as any;
  const pairs = pane ? summaryPairs(pane, plainSelector(maps.configsummary, "StandardControl"), plainSelector(maps.configsummary, "InputGlyph")) : [];
  const layoutName = pane ? previewFromTexts(leafTexts(pane)).name : "";
  const layouts = p1 ? layoutsFor(appId, p1.index) : [];
  const redraw = () => { try { drawControlMap(doc, card, appId, lang, panes); } catch { /* The next look. */ } };
  const model = controlMapModel({
    controllers, pairs, layoutName, layouts, battery: p1 ? battery.get(String(p1.index)) : undefined,
    gyroOn: p1 ? gyroAsked.get(p1.index) : undefined, picture: p1 ? pictureFor(p1.art, redraw) : undefined,
  }, words);
  if (!card.classList.contains(CONTROL_MAP_CLASS)) card.classList.add(CONTROL_MAP_CLASS);
  renderControlMap(doc, card, model);
}
// The panel's left edge: the game list's right edge (the measured list), else the sheet's 30vw.
export function placeControlMap(doc: Document, listRight: number): void {
  const root = doc.documentElement as any;
  const value = Number.isFinite(listRight) && listRight > 120 ? `${Math.round(listRight)}px` : "";
  try {
    if (value) { if (root.style.getPropertyValue(CONTROL_MAP_LEFT_VAR) !== value) root.style.setProperty(CONTROL_MAP_LEFT_VAR, value); }
    else if (root.style.getPropertyValue(CONTROL_MAP_LEFT_VAR)) root.style.removeProperty(CONTROL_MAP_LEFT_VAR);
  } catch { /* The sheet's default. */ }
}

// ---- The Quick Controls ----
export function runQuick(id: QuickId, appId: number): string {
  const steam = input();
  const controllers = readControllers(controllerList());
  const p1 = controllers[0];
  if (!steam || !p1) return "unavailable";
  try {
    if (id === "rumble") { const next = nextRumble(p1.rumble); steam.SetControllerRumbleSetting?.(p1.index, next); return `rumble ${next === 1 ? "off" : "on"}`; }
    if (id === "swap") { const plan = swapPlan(controllers); if (!plan) return "one controller"; steam.SwapControllerOrder?.(plan.a, plan.b); return "swapped"; }
    if (id === "gyro") {
      if (p1.gyro === false) return "no gyro";
      const next = !(gyroAsked.get(p1.index) ?? true);
      steam.RequestGyroActive?.(p1.index, next); gyroAsked.set(p1.index, next); return `gyro ${next ? "on" : "off"}`;
    }
    if (id === "ping") {
      pingController(p1.index); return "ping";
    }
    if (id === "preset") {
      const next = nextLayout(layoutsFor(appId, p1.index));
      if (!next || !(appId > 0)) return "no other layout";
      steam.SetSelectedConfigForApp?.(appId, p1.index, next.url, false);
      return `layout ${next.kind}`;
    }
  } catch { return "failed"; }
  return "steam";
}
// Steam's gamepad presses in an overlay menu document while the Control Map is up: X, Y, LB, RB and View run their quick
// control and are kept from Steam; every other button (A, B, the directions) is Steam's. 3.5.3: attached only while the
// menu is open with Controller settings focused (the caller detaches it otherwise and when the game ends), and each press
// is checked again at the moment it arrives (quickControlsLive): `state` answers whether the menu is open and the
// controller row that holds the focus.
const listening = new Map<Document, () => void>();
export type QuickControlsState = () => { open: boolean; row?: any };
const shownCard = (card: any): boolean => { try { const r = card.getBoundingClientRect(); const style = card.ownerDocument?.defaultView?.getComputedStyle?.(card); return r.width > 0 && r.height > 0 && style?.display !== "none" && style?.visibility !== "hidden"; } catch { return false; } };
const rowFocused = (row: any, doc: any): boolean => { try { if (!row || row.isConnected === false) return false; if (row.matches?.(".gpfocus") || row.querySelector?.(".gpfocus")) return true; const active = doc.activeElement; return !!active && active !== doc.body && (active === row || !!row.contains?.(active)); } catch { return false; } };
export function listenQuickControls(doc: Document, appId: () => number, focusAttribute: string, state: QuickControlsState = () => ({ open: false })): () => void {
  const known = listening.get(doc);
  if (known) return known;
  const handler = (event: any) => {
    try {
      const id = quickForButton(event?.detail?.button);
      if (!id) return;
      const card = doc.querySelector(`.${CONTROL_MAP_CLASS}`) as HTMLElement | null;
      const now = state();
      const target = event?.target;
      const targetInRow = target && target.nodeType === 1 && target !== doc.body && target !== doc.documentElement && now.row ? (target === now.row || !!now.row.contains?.(target)) : undefined;
      if (!quickControlsLive({ attribute: doc.documentElement.getAttribute(focusAttribute), cardShown: !!card && shownCard(card), menuOpen: now.open, rowFocused: rowFocused(now.row, doc), targetInRow })) return;
      event.preventDefault?.(); event.stopPropagation?.();
      if (event?.detail?.is_repeat === true) return;
      const result = runQuick(id, appId());
      flashQuick(card, id, (run, ms) => { setTimeout(run, ms); });
      log(`Control Map: ${id} (${result})`);
    } catch { /* Steam's own handling stands. */ }
  };
  try { doc.addEventListener("vgp_onbuttondown", handler, true); } catch { return () => {}; }
  const stop = () => { try { doc.removeEventListener("vgp_onbuttondown", handler, true); } catch { /* Gone with its window. */ } if (listening.get(doc) === stop) listening.delete(doc); };
  listening.set(doc, stop);
  return stop;
}
// Detaches the quick controls from a document (the menu closed, Controller settings lost the focus, the game ended).
export function stopQuickControls(doc: Document): boolean {
  const stop = listening.get(doc);
  if (!stop) return false;
  stop();
  return true;
}
