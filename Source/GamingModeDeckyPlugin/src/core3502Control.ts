// Eternal Core 3.5.2 (Mark V, milestone 4): the in-game Controller menu, the Control Map (MARK-V-ACHIEVEMENTS.md, "In-game
// Controller Menu (Refined Option B · Control Map)", Gemini's spec verbatim).
//
// Where it opens. In a game's overlay the Steam menu's Controller settings row is Steam's own: A on it opens Steam's
// configurator for the game (kept as it is: that is "Edit bindings"). Since 3.4.24 Core drew a small layout card while
// that row held the focus (coreInGameRuntime.ts ensurePreviewCard, BA7/BC7: "the chips mean nothing"). The Control Map
// takes that card's place: the same element, shown on the same marker (the overlay menu's root says the controller row is
// focused), now a plain #000000 panel over the right of the screen, from the game list's edge to the screen's edge:
// - the header: the controller's 40x40 picture (read only from %APPDATA%\GamingMode\controllers\<name>.png on the PC by
//   the backend, main.py core_controller_picture; product photos are never committed, bundled or shipped), else Core's
//   own drawn glyph; its name; the layout, the player number and the battery;
// - the main two-thirds: a three-column Button -> Action map (Face & Action, Shoulders & Triggers, Shortcuts & Extra),
//   controller-aware labels (Xbox, PlayStation, Nintendo, Steam), crimson keycaps and borders on remapped bindings;
// - a lean Quick Controls sidebar: Layout preset cycle, P1/P2 swap, Rumble, Gyro, Ping rumble, Edit bindings.
// Steam's focus stays on Controller settings the whole time (the panel is never in Steam's navigation, it takes no
// pointer events), so the Quick Controls are pressed with the buttons each row names: X, Y, LB, RB and View, read as
// Steam's own gamepad events in the menu's document (vgp_onbuttondown) only while the panel is up; A stays Steam's.
//
// What Steam gives. Controllers: Steam's controller list (name, type, index, rumble preference, Nintendo layout,
// capability bits; ControllerStore / RegisterForControllerListChanges). Battery: RegisterForControllerBatteryChanges.
// Bindings: Steam's own layout summary in the same menu document (class map configsummary: StandardControl rows, each an
// InputGlyph and its binding's words), read when it is there; without it the map shows the controller's buttons with
// "as the game sets it" and says so in its footer (no binding is invented). Layouts: QueryControllerConfigsForApp and
// RegisterForControllerConfigInfoMessages list them, SetSelectedConfigForApp picks one. Rumble: SetControllerRumbleSetting.
// Swap: SwapControllerOrder. Gyro: RequestGyroActive (no per-game gyro state is readable, so the row shows Core's own
// request). Ping: Steam's haptic event (navigationHaptics.ts's call).
//
// Pure apart from the DOM it is handed: tests/core3502-control.test.mjs loads it alone. Imports only pure modules.
import { controllerArt, type ControllerArt } from "./coreToastStyle";

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

export const CONTROL_MAP_CLASS = "core-control-map";
// On the card: what fed the map ("steam:<n>" pairs from Steam's summary, or "buttons"), and the picture ("photo"/"glyph").
export const CONTROL_MAP_SOURCE_ATTRIBUTE = "data-core-control-source";
export const CONTROL_MAP_PICTURE_ATTRIBUTE = "data-core-control-picture";
// On the overlay menu's root: the panel's left edge (the game list's right edge), px.
export const CONTROL_MAP_LEFT_VAR = "--core-control-map-left";
// A quick control just pressed (its row flashes Core's focus plate for CONTROL_MAP_FLASH_MS).
export const CONTROL_MAP_FLASH_ATTRIBUTE = "data-core-qc-flash";
export const CONTROL_MAP_FLASH_MS = 650;
export const CONTROL_MAP_COLOURS = Object.freeze({ black: "#000000", crimson: "#E0314A", plate: "#4B545D", white: "#FFFFFF", steel: "#9AA4AE", hint: "#7D8791", silver: "#CBD5E1", hairline: "rgba(255,255,255,0.12)" });

// ---- Controllers ----
export type ControllerFamily = "xbox" | "playstation" | "nintendo" | "steam" | "generic";
export type ControllerSeen = {
  index: number; name: string; type: number; family: ControllerFamily; art: ControllerArt | "";
  rumble: number; gyro: boolean | null; nintendo: boolean;
};
// Steam's EControllerType (from @decky/ui's typings): 2-4 Steam Controller / Deck, 31-32 Xbox, 33-34 and 45 PlayStation,
// 38-42 and 44 Switch.
const TYPE_FAMILY: Record<number, ControllerFamily> = {
  1: "steam", 2: "steam", 3: "steam", 4: "steam", 31: "xbox", 32: "xbox", 33: "playstation", 34: "playstation", 45: "playstation", 46: "playstation",
  38: "nintendo", 39: "nintendo", 40: "nintendo", 41: "nintendo", 42: "nintendo", 44: "nintendo",
};
const ART_FAMILY: Record<string, ControllerFamily> = { dualsense: "playstation", xbox: "xbox", steam: "steam", pro3: "xbox", n64: "nintendo", gamecube: "nintendo", wiimote: "nintendo", arcade: "generic" };
export function controllerFamily(type: unknown, name: unknown, nintendoLayout = false): ControllerFamily {
  const known = TYPE_FAMILY[Number(type)];
  if (known) return known;
  const art = controllerArt(name);
  if (art && ART_FAMILY[art]) return ART_FAMILY[art];
  return nintendoLayout ? "nintendo" : "generic";
}
const GYRO_BIT = 1n << 11n;
const bits = (value: unknown): bigint | null => safe(() => {
  if (typeof value === "bigint") return value;
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return BigInt(value);
  if (typeof value === "string" && /^\d+$/.test(value)) return BigInt(value);
  return null;
}, null);
// Steam's controller list in its own order (its order is the player order: the first is Player 1).
export function readControllers(list: unknown): ControllerSeen[] {
  const items = Array.isArray(list) ? list : list && typeof (list as any).values === "function" ? Array.from((list as any).values()) : [];
  const out: ControllerSeen[] = [];
  const seen = new Set<number>();
  for (const item of items.slice(0, 16) as any[]) {
    const index = Number(item?.nControllerIndex);
    if (!item || !Number.isSafeInteger(index) || index < 0 || seen.has(index)) continue;
    seen.add(index);
    const name = typeof item.strName === "string" ? item.strName.slice(0, 80) : "";
    const type = Number(item.eControllerType) || 0;
    const nintendo = item.bNintendoLayout === true;
    const caps = bits(item.unCapabilities);
    out.push({ index, name, type, family: controllerFamily(type, name, nintendo), art: controllerArt(name), rumble: Number(item.eRumblePreference) || 0,
      gyro: caps === null ? null : (caps & GYRO_BIT) !== 0n, nintendo });
  }
  return out;
}
// Steam's EControllerRumbleSetting: 0 the controller's preference, 1 off, 2 on. The toggle's next value.
export const RUMBLE = { preference: 0, off: 1, on: 2 } as const;
export const rumbleOn = (value: number) => value !== RUMBLE.off;
export const nextRumble = (value: number) => (rumbleOn(value) ? RUMBLE.off : RUMBLE.on);

// ---- Buttons ----
export type ButtonId = "south" | "east" | "west" | "north" | "up" | "down" | "left" | "right" | "lb" | "rb" | "lt" | "rt" | "lstick" | "rstick"
  | "view" | "menu" | "l3" | "r3" | "l4" | "r4" | "l5" | "r5";
export type ColumnId = "face" | "shoulders" | "extra";
export const COLUMN_BUTTONS: Readonly<Record<ColumnId, readonly ButtonId[]>> = Object.freeze({
  face: ["south", "east", "west", "north", "up", "down", "left", "right"],
  shoulders: ["lb", "rb", "lt", "rt", "lstick", "rstick"],
  extra: ["view", "menu", "l3", "r3", "l4", "r4", "l5", "r5"],
});
// The back grips exist on Steam's own controllers only.
const GRIPS: readonly ButtonId[] = ["l4", "r4", "l5", "r5"];
const BASE_LABELS: Record<ButtonId, string> = {
  south: "A", east: "B", west: "X", north: "Y", up: "↑", down: "↓", left: "←", right: "→", lb: "LB", rb: "RB", lt: "LT", rt: "RT",
  lstick: "LS", rstick: "RS", view: "View", menu: "Menu", l3: "L3", r3: "R3", l4: "L4", r4: "R4", l5: "L5", r5: "R5",
};
const FAMILY_LABELS: Record<ControllerFamily, Partial<Record<ButtonId, string>>> = {
  xbox: {}, generic: {}, steam: {},
  playstation: { south: "✕", east: "○", west: "□", north: "△", lb: "L1", rb: "R1", lt: "L2", rt: "R2", view: "Create", menu: "Options" },
  // Nintendo's own letters at the same places (south is B), its shoulders and its - / + buttons.
  nintendo: { south: "B", east: "A", west: "Y", north: "X", lb: "L", rb: "R", lt: "ZL", rt: "ZR", view: "−", menu: "+" },
};
export function buttonLabel(id: ButtonId, family: ControllerFamily): string {
  return FAMILY_LABELS[family]?.[id] ?? BASE_LABELS[id];
}
export function columnButtons(column: ColumnId, family: ControllerFamily): ButtonId[] {
  return COLUMN_BUTTONS[column].filter(id => family === "steam" || !GRIPS.includes(id));
}

// What a glyph or binding names, as one of the buttons (Steam's glyph file names and alt texts, and binding words such
// as "Left Bumper" or "DPad Up"). Undefined when it names none.
const tokensOf = (text: unknown) => String(text ?? "").toLowerCase().replace(/([a-z])([A-Z])/g, "$1 $2").split(/[^a-z0-9]+/).filter(Boolean);
export function buttonFromWords(text: unknown): ButtonId | undefined {
  const t = tokensOf(text);
  if (!t.length) return undefined;
  const has = (...words: string[]) => words.some(word => t.includes(word));
  const left = has("l", "left", "lft"), right = has("r", "right", "rgt");
  if (has("dpad", "dp") || (has("pad", "directional") && !has("trackpad", "track", "touchpad"))) {
    if (has("up", "north")) return "up";
    if (has("down", "south")) return "down";
    if (has("left", "west")) return "left";
    if (has("right", "east")) return "right";
  }
  if (has("l4")) return "l4"; if (has("r4")) return "r4"; if (has("l5")) return "l5"; if (has("r5")) return "r5";
  if (has("lb", "l1") || (has("bumper", "shoulder") && left)) return "lb";
  if (has("rb", "r1") || (has("bumper", "shoulder") && right)) return "rb";
  if (has("lt", "l2", "zl") || (has("trigger") && left)) return "lt";
  if (has("rt", "r2", "zr") || (has("trigger") && right)) return "rt";
  if (has("l3") || (has("stick", "joystick", "ls") && has("click", "press") && left) || (has("ls") && has("click", "press"))) return "l3";
  if (has("r3") || (has("stick", "joystick", "rs") && has("click", "press") && right) || (has("rs") && has("click", "press"))) return "r3";
  if (has("ls", "lstick", "leftstick") || (has("stick", "joystick") && left)) return "lstick";
  if (has("rs", "rstick", "rightstick") || (has("stick", "joystick") && right)) return "rstick";
  if (has("select", "view", "back", "create", "share", "minus")) return "view";
  if (has("start", "menu", "options", "plus")) return "menu";
  if (has("cross") || (t.length <= 3 && has("a"))) return "south";
  if (has("circle") || (t.length <= 3 && has("b"))) return "east";
  if (has("square") || (t.length <= 3 && has("x"))) return "west";
  if (has("triangle") || (t.length <= 3 && has("y"))) return "north";
  return undefined;
}
// Whether a binding sends something other than its own button: another button, a key or the mouse. A game's own action
// name (Steam Input API layouts, "Jump") is not a remap.
const KEY_WORDS = ["key", "keyboard", "mouse", "space", "enter", "escape", "esc", "shift", "ctrl", "control", "alt", "tab", "scroll", "wheel", "trackpad", "touchpad"];
export function isRemapped(source: ButtonId, action: string): boolean {
  const words = tokensOf(action);
  if (!words.length) return false;
  if (KEY_WORDS.some(word => words.includes(word))) return true;
  if (words.length === 1 && /^[a-z0-9]$/.test(words[0]) && !["a", "b", "x", "y"].includes(words[0])) return true;
  const target = buttonFromWords(action);
  return !!target && target !== source;
}

// ---- The map ----
export type Binding = { id: ButtonId; key: string; action: string; remapped: boolean; known: boolean };
export type ControlMapColumn = { id: ColumnId; title: string; rows: Binding[] };
export type SummaryPair = { glyph: string; action: string };
// Steam's summary as pairs (a row's glyph words, its binding's words), first one per button kept; "--" is unbound.
export function bindingsFromSummary(pairs: SummaryPair[]): Map<ButtonId, string> {
  const out = new Map<ButtonId, string>();
  for (const pair of pairs.slice(0, 48)) {
    const id = buttonFromWords(pair?.glyph);
    const action = String(pair?.action ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!id || out.has(id) || !action) continue;
    out.set(id, action);
  }
  return out;
}
export function buildColumns(family: ControllerFamily, steam: Map<ButtonId, string>, words: ControlMapWords): ControlMapColumn[] {
  return (["face", "shoulders", "extra"] as ColumnId[]).map(column => ({
    id: column, title: words.columns[column],
    rows: columnButtons(column, family).map(id => {
      const read = steam.get(id);
      if (read === undefined) return { id, key: buttonLabel(id, family), action: words.native, remapped: false, known: false };
      const unbound = read === "--" || read === "—";
      return { id, key: buttonLabel(id, family), action: unbound ? words.unbound : read, remapped: !unbound && isRemapped(id, read), known: true };
    }),
  }));
}

// ---- Quick Controls ----
export type QuickId = "preset" | "swap" | "rumble" | "gyro" | "ping" | "edit";
export const QUICK_ORDER: readonly QuickId[] = ["preset", "swap", "rumble", "gyro", "ping", "edit"];
// Steam's gamepad buttons (EGamepadButton, as its vgp_onbuttondown events carry them): OK 1 stays Steam's.
export const GAMEPAD = { OK: 1, CANCEL: 2, SECONDARY: 3, OPTIONS: 4, BUMPER_LEFT: 5, BUMPER_RIGHT: 6, SELECT: 13 } as const;
const QUICK_BUTTON: Record<number, QuickId> = { [GAMEPAD.SECONDARY]: "preset", [GAMEPAD.OPTIONS]: "swap", [GAMEPAD.BUMPER_LEFT]: "rumble", [GAMEPAD.BUMPER_RIGHT]: "gyro", [GAMEPAD.SELECT]: "ping" };
// The quick control a press asks for (never A or B: those are Steam's; never a direction).
export const quickForButton = (button: unknown): QuickId | undefined => QUICK_BUTTON[Number(button)];
// 3.5.3: whether a press may be taken from Steam for a quick control. All of it must hold: the window's root says
// Controller settings has the focus, the Control Map is on screen, the menu is open, Controller settings' row holds Steam's
// focus now, and the element Steam dispatched the press on (when it names one) is inside that row. 3.5.2 asked only the
// root's attribute, which stayed "controller" after the menu closed (nothing measured a closed menu), so X, Y, LB, RB and
// View could be kept from Steam with no panel on screen.
export function quickControlsLive(seen: { attribute: string | null | undefined; cardShown: boolean; menuOpen: boolean; rowFocused: boolean; targetInRow?: boolean }): boolean {
  return seen.attribute === "controller" && seen.cardShown && seen.menuOpen && seen.rowFocused && seen.targetInRow !== false;
}
const QUICK_KEY: Record<QuickId, ButtonId> = { preset: "west", swap: "north", rumble: "lb", gyro: "rb", ping: "view", edit: "south" };
export const quickKey = (id: QuickId, family: ControllerFamily) => buttonLabel(QUICK_KEY[id], family);

export type LayoutEntry = { title: string; url: string; selected: boolean; kind: number };
// Steam's layout list for a game (RegisterForControllerConfigInfoMessages' list messages): the game's own, the templates
// and the user's, never the community's (EControllerConfigExportType: 1/2 personal, 3 community, 4 template, 5/6
// official). At most 12, in Steam's order.
export function layoutsFrom(messages: unknown, appId: number): LayoutEntry[] {
  const list = Array.isArray(messages) ? messages : [];
  const out: LayoutEntry[] = [];
  for (const item of list.slice(0, 200) as any[]) {
    if (!item || Number(item.appID) !== appId || typeof item.URL !== "string" || !item.URL) continue;
    const kind = Number(item.eExportType) || 0;
    if (kind === 3 || out.some(entry => entry.url === item.URL)) continue;
    out.push({ title: String(item.Title ?? "").replace(/\s+/g, " ").trim().slice(0, 48) || "Layout", url: item.URL, selected: item.bSelected === true, kind });
    if (out.length >= 12) break;
  }
  return out;
}
// The next layout after the selected one (the first when none is selected); undefined with fewer than two.
export function nextLayout(entries: LayoutEntry[]): LayoutEntry | undefined {
  if (entries.length < 2) return undefined;
  const at = entries.findIndex(entry => entry.selected);
  return entries[(at + 1) % entries.length];
}
export type SwapPlan = { a: number; b: number } | undefined;
// P1/P2 swap: the first two controllers in Steam's order; none with fewer than two.
export const swapPlan = (controllers: ControllerSeen[]): SwapPlan => (controllers.length >= 2 ? { a: controllers[0].index, b: controllers[1].index } : undefined);

export type QuickRow = { id: QuickId; key: string; label: string; value: string; enabled: boolean };
export type QuickState = { layouts: LayoutEntry[]; layoutName: string; gyroOn: boolean | undefined };
export function quickRows(controllers: ControllerSeen[], state: QuickState, words: ControlMapWords): QuickRow[] {
  const p1 = controllers[0];
  const family = p1?.family ?? "generic";
  const rows: Record<QuickId, QuickRow> = {
    preset: { id: "preset", key: quickKey("preset", family), label: words.preset, value: state.layouts.length >= 2 ? (state.layoutName || words.default) : words.noLayouts, enabled: state.layouts.length >= 2 },
    swap: { id: "swap", key: quickKey("swap", family), label: words.swap, value: controllers.length >= 2 ? `${controllers.length}` : words.one, enabled: controllers.length >= 2 },
    rumble: { id: "rumble", key: quickKey("rumble", family), label: words.rumble, value: p1 ? (rumbleOn(p1.rumble) ? words.on : words.off) : "", enabled: !!p1 },
    gyro: { id: "gyro", key: quickKey("gyro", family), label: words.gyro, value: !p1 ? "" : p1.gyro === false ? words.noGyro : state.gyroOn === undefined ? words.layout : state.gyroOn ? words.on : words.off, enabled: !!p1 && p1.gyro !== false },
    ping: { id: "ping", key: quickKey("ping", family), label: words.ping, value: "", enabled: !!p1 },
    edit: { id: "edit", key: quickKey("edit", family), label: words.edit, value: "", enabled: true },
  };
  return QUICK_ORDER.map(id => rows[id]);
}

// ---- The model ----
export type ControlMapModel = {
  name: string; family: ControllerFamily; art: ControllerArt | ""; layout: string; player: string; battery: string;
  columns: ControlMapColumn[]; quick: QuickRow[]; quickTitle: string; source: string; footer: string; picture: string | undefined;
};
export function batteryText(level: number | undefined): string {
  return typeof level === "number" && Number.isFinite(level) && level >= 0 && level <= 100 ? `${Math.round(level)}%` : "";
}
export function controlMapModel(input: {
  controllers: ControllerSeen[]; pairs: SummaryPair[]; layoutName: string; battery?: number; layouts: LayoutEntry[]; gyroOn?: boolean; picture?: string;
}, words: ControlMapWords): ControlMapModel {
  const p1 = input.controllers[0];
  const family = p1?.family ?? "generic";
  const steam = bindingsFromSummary(input.pairs ?? []);
  const layoutName = (input.layoutName || input.layouts.find(entry => entry.selected)?.title || "").slice(0, 60);
  const picture = typeof input.picture === "string" && /^[A-Za-z0-9+/=]{16,}$/.test(input.picture) ? input.picture : undefined;
  return {
    name: p1?.name || words.noController, family, art: p1?.art ?? "", layout: layoutName || words.steamInput,
    player: p1 ? words.player.replace("{n}", "1") : "", battery: batteryText(input.battery),
    columns: buildColumns(family, steam, words),
    quick: quickRows(input.controllers, { layouts: input.layouts, layoutName, gyroOn: input.gyroOn }, words), quickTitle: words.quick,
    source: steam.size ? `steam:${steam.size}` : "buttons", footer: steam.size ? words.fromSteam : words.fromButtons, picture,
  };
}
// A short signature of what the panel shows (the renderer rebuilds only when it changes).
export const modelSignature = (m: ControlMapModel) => JSON.stringify([m.quickTitle, m.name, m.family, m.layout, m.player, m.battery, m.source, !!m.picture, m.picture?.length ?? 0,
  m.columns.map(c => c.rows.map(r => `${r.key}=${r.action}${r.remapped ? "*" : ""}`).join(",")), m.quick.map(q => `${q.id}:${q.value}:${q.enabled ? 1 : 0}`)]);

// ---- The glyph (no photo on the PC) ----
// Core's own drawing: a controller outline in silver with crimson face buttons. Never a product image.
export const CONTROLLER_GLYPH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true">'
  + '<path d="M11 12h18c4.4 0 7.4 3.6 8 8.2l1 7.2c.5 3.6-3.8 5.4-6.1 2.6L28.6 26H11.4l-3.3 4c-2.3 2.8-6.6 1-6.1-2.6l1-7.2C3.6 15.6 6.6 12 11 12z" fill="none" stroke="#CBD5E1" stroke-width="1.8" stroke-linejoin="round"/>'
  + '<path d="M11 16.5v5M8.5 19h5" stroke="#CBD5E1" stroke-width="1.8" stroke-linecap="round"/>'
  + '<circle cx="28.5" cy="17" r="1.6" fill="#E0314A"/><circle cx="31.5" cy="20" r="1.6" fill="#E0314A"/><circle cx="25.5" cy="20" r="1.6" fill="#E0314A"/><circle cx="28.5" cy="23" r="1.6" fill="#E0314A"/></svg>';

// ---- Rendering (Core's own element in the overlay's menu document; never part of Steam's tree) ----
const el = (doc: any, tag: string, cls: string, text?: string) => {
  const node = doc.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};
// Replaces the card's content with the model (the card's own <style> child, the keyframes, is kept). Answers whether it
// rebuilt (false: the same model was already drawn).
export function renderControlMap(doc: any, card: any, model: ControlMapModel): boolean {
  const signature = modelSignature(model);
  if (safe(() => card.getAttribute("data-core-control-sig"), null) === signature) return false;
  for (const child of Array.from(card.children ?? []) as any[]) if (String(child.tagName ?? "").toUpperCase() !== "STYLE") safe(() => card.removeChild(child), undefined);
  safe(() => card.setAttribute("data-core-control-sig", signature), undefined);
  safe(() => card.setAttribute(CONTROL_MAP_SOURCE_ATTRIBUTE, model.source), undefined);
  safe(() => card.setAttribute(CONTROL_MAP_PICTURE_ATTRIBUTE, model.picture ? "photo" : "glyph"), undefined);
  const head = el(doc, "div", "ccm-head");
  const pic = el(doc, "div", "ccm-pic");
  if (model.picture) {
    const img = el(doc, "img", "ccm-photo");
    img.setAttribute("alt", "");
    img.setAttribute("src", `data:image/png;base64,${model.picture}`);
    pic.appendChild(img);
  } else pic.innerHTML = CONTROLLER_GLYPH_SVG;
  head.appendChild(pic);
  const id = el(doc, "div", "ccm-id");
  id.appendChild(el(doc, "div", "ccm-name", model.name));
  const meta = el(doc, "div", "ccm-meta");
  for (const text of [model.layout, model.player, model.battery].filter(Boolean)) meta.appendChild(el(doc, "span", "ccm-chip", text));
  id.appendChild(meta);
  head.appendChild(id);
  card.appendChild(head);
  const body = el(doc, "div", "ccm-body");
  const map = el(doc, "div", "ccm-map");
  for (const column of model.columns) {
    const col = el(doc, "div", "ccm-col");
    col.setAttribute("data-core-column", column.id);
    col.appendChild(el(doc, "div", "ccm-title", column.title));
    for (const row of column.rows) {
      const line = el(doc, "div", "ccm-row");
      if (row.remapped) line.setAttribute("data-core-remapped", "1");
      if (!row.known) line.setAttribute("data-core-native", "1");
      line.appendChild(el(doc, "span", "ccm-key", row.key));
      line.appendChild(el(doc, "span", "ccm-act", row.action));
      col.appendChild(line);
    }
    map.appendChild(col);
  }
  body.appendChild(map);
  const side = el(doc, "div", "ccm-side");
  side.appendChild(el(doc, "div", "ccm-title", model.quickTitle));
  for (const row of model.quick) {
    const line = el(doc, "div", "ccm-qc");
    line.setAttribute("data-core-qc", row.id);
    if (!row.enabled) line.setAttribute("data-core-off", "1");
    line.appendChild(el(doc, "span", "ccm-key", row.key));
    line.appendChild(el(doc, "span", "ccm-qc-label", row.label));
    if (row.value) line.appendChild(el(doc, "span", "ccm-qc-value", row.value));
    side.appendChild(line);
  }
  body.appendChild(side);
  card.appendChild(body);
  card.appendChild(el(doc, "div", "ccm-foot", model.footer));
  return true;
}
// Flashes a quick control's row with Core's focus plate.
export function flashQuick(card: any, id: QuickId, defer: (run: () => void, ms: number) => void): void {
  const row = safe(() => card.querySelector(`.ccm-qc[data-core-qc="${id}"]`), null) as any;
  if (!row) return;
  safe(() => row.setAttribute(CONTROL_MAP_FLASH_ATTRIBUTE, "1"), undefined);
  defer(() => safe(() => row.removeAttribute(CONTROL_MAP_FLASH_ATTRIBUTE), undefined), CONTROL_MAP_FLASH_MS);
}

// Steam's summary rows in its (hidden) layout pane: each row's glyph words (alt, title, the image file's name) and its
// binding's words. `rowSelector` is configsummary's StandardControl, `glyphSelector` its InputGlyph (class maps).
export function summaryPairs(pane: any, rowSelector: string | undefined, glyphSelector: string | undefined, limit = 48): SummaryPair[] {
  if (!pane || !rowSelector) return [];
  const rows = safe(() => (Array.from(pane.querySelectorAll(rowSelector)) as any[]).slice(0, limit), [] as any[]);
  const out: SummaryPair[] = [];
  for (const row of rows) {
    const glyph: any = glyphSelector ? safe(() => row.querySelector(glyphSelector), null) : null;
    const image: any = safe(() => (glyph?.matches?.("img") ? glyph : glyph?.querySelector?.("img") ?? row.querySelector("img")), null);
    const words = [image?.getAttribute?.("alt"), image?.getAttribute?.("title"), glyph?.getAttribute?.("aria-label"), String(image?.getAttribute?.("src") ?? "").split(/[\\/]/).pop(), glyph?.textContent]
      .map(text => String(text ?? "").trim()).filter(Boolean).join(" ");
    const all = String(row.textContent ?? "").replace(/\s+/g, " ").trim();
    const own = String(glyph?.textContent ?? "").replace(/\s+/g, " ").trim();
    const action = own && all.startsWith(own) ? all.slice(own.length).trim() : all;
    if (words || action) out.push({ glyph: words, action });
  }
  return out;
}

// ---- The sheet (coreUiStyles.ts rule "control-map-3502"): plain classes and attributes only ----
// The card keeps 3.4.23/3.4.24's class (core-ingame-preview, so its show-and-hide rules and the tour's card check still
// apply); with Core's class core-control-map and three ids of weight it becomes the full panel.
// `edge` is Core's crimson edge bar (coreUiStyles.ts edgeBarLayers): the pressed row's plate carries the focus standard.
export function controlMap3502Css(k: { root: string; imp: (block: Record<string, string>) => string; focusAttribute: string; edge?: Record<string, string> }): string {
  const C = CONTROL_MAP_COLOURS;
  const z = ":not(#core-3502-cm):not(#core-3502-cm-b):not(#core-3502-cm-c)";
  const shown = `${k.root} .${CONTROL_MAP_CLASS}:is(html[${k.focusAttribute}="controller"] *)${z}`;
  const at = (tail: string) => `${k.root} .${CONTROL_MAP_CLASS}${z} ${tail}`;
  return `${shown}{${k.imp({ display: "flex", "flex-direction": "column", gap: "22px", position: "fixed", left: `var(${CONTROL_MAP_LEFT_VAR}, 30vw)`, right: "0", top: "0", bottom: "0",
      width: "auto", "max-width": "none", "box-sizing": "border-box", padding: "56px 48px 32px", "border-radius": "0", border: "none", "background-color": C.black, "background-image": "none",
      "box-shadow": "none", "backdrop-filter": "none", "pointer-events": "none", "z-index": "20", overflow: "hidden", color: C.white,
      animation: "core-ingame-preview-in 220ms cubic-bezier(.22,1,.36,1) both" })}}`
    + `${at(".ccm-head")}{${k.imp({ display: "flex", "align-items": "center", gap: "14px", "padding-bottom": "16px", "border-bottom": `1px solid ${C.hairline}` })}}`
    + `${at(".ccm-pic")}{${k.imp({ width: "40px", height: "40px", flex: "0 0 40px", display: "flex", "align-items": "center", "justify-content": "center" })}}`
    + `${at(".ccm-pic > img")}{${k.imp({ width: "40px", height: "40px", "object-fit": "contain" })}}`
    + `${at(".ccm-pic > svg")}{${k.imp({ width: "40px", height: "40px" })}}`
    + `${at(".ccm-name")}{${k.imp({ "font-size": "18px", "font-weight": "700", "line-height": "1.25", color: C.white })}}`
    + `${at(".ccm-meta")}{${k.imp({ display: "flex", gap: "8px", "margin-top": "4px", "flex-wrap": "wrap" })}}`
    + `${at(".ccm-chip")}{${k.imp({ "font-size": "12px", color: C.steel, padding: "1px 8px", "border-radius": "9px", border: `1px solid ${C.hairline}` })}}`
    + `${at(".ccm-body")}{${k.imp({ display: "flex", gap: "28px", flex: "1 1 auto", "min-height": "0" })}}`
    + `${at(".ccm-map")}{${k.imp({ display: "grid", "grid-template-columns": "repeat(3, minmax(0, 1fr))", gap: "24px", flex: "2 1 0", "min-width": "0", "align-content": "start" })}}`
    + `${at(".ccm-side")}{${k.imp({ display: "flex", "flex-direction": "column", gap: "4px", flex: "1 1 0", "min-width": "0", "padding-left": "24px", "border-left": `1px solid ${C.hairline}` })}}`
    + `${at(".ccm-title")}{${k.imp({ "font-size": "11px", "font-weight": "700", "letter-spacing": "0.12em", "text-transform": "uppercase", color: C.hint, "margin-bottom": "8px" })}}`
    + `${at(".ccm-row")}{${k.imp({ display: "flex", "align-items": "center", gap: "10px", "min-height": "30px", "padding-left": "8px", "border-left": "2px solid transparent" })}}`
    + `${at(".ccm-row[data-core-remapped]")}{${k.imp({ "border-left-color": C.crimson })}}`
    + `${at(".ccm-key")}{${k.imp({ display: "inline-flex", "align-items": "center", "justify-content": "center", "min-width": "30px", height: "24px", padding: "0 6px", "box-sizing": "border-box",
      "border-radius": "4px", border: `1px solid ${C.hairline}`, "background-color": "transparent", color: C.white, "font-size": "12px", "font-weight": "700", "white-space": "nowrap" })}}`
    + `${at(".ccm-row[data-core-remapped] .ccm-key")}{${k.imp({ "border-color": C.crimson, color: C.crimson })}}`
    + `${at(".ccm-act")}{${k.imp({ "font-size": "13px", color: C.white, overflow: "hidden", "text-overflow": "ellipsis", "white-space": "nowrap", "min-width": "0" })}}`
    + `${at(".ccm-row[data-core-native] .ccm-act")}{${k.imp({ color: C.hint })}}`
    + `${at(".ccm-qc")}{${k.imp({ display: "flex", "align-items": "center", gap: "10px", "min-height": "40px", padding: "0 12px", "border-radius": "9px", "background-color": "transparent",
      "box-shadow": "none", transition: "background-color 220ms cubic-bezier(.22,1,.36,1)" })}}`
    + `${at(`.ccm-qc[${CONTROL_MAP_FLASH_ATTRIBUTE}]`)}{${k.imp({ ...(k.edge ?? {}), "background-color": C.plate })}}`
    + `${at(".ccm-qc[data-core-off]")}{${k.imp({ opacity: "0.45" })}}`
    + `${at(".ccm-qc-label")}{${k.imp({ "font-size": "14px", color: C.white, flex: "1 1 auto", "min-width": "0" })}}`
    + `${at(".ccm-qc-value")}{${k.imp({ "font-size": "12px", color: C.steel, "white-space": "nowrap", overflow: "hidden", "text-overflow": "ellipsis", "max-width": "45%" })}}`
    + `${at(".ccm-foot")}{${k.imp({ "font-size": "12px", color: C.hint })}}`
    + `@media (prefers-reduced-motion: reduce){${shown}{${k.imp({ animation: "none" })}}}`;
}

// ---- Words (Core's 12 languages; no plumbing words) ----
export type ControlMapWords = {
  columns: Record<ColumnId, string>; quick: string; preset: string; swap: string; rumble: string; gyro: string; ping: string; edit: string;
  on: string; off: string; layout: string; default: string; noLayouts: string; one: string; noGyro: string; player: string;
  native: string; unbound: string; fromSteam: string; fromButtons: string; noController: string; steamInput: string;
};
const W = (columns: [string, string, string], rest: Omit<ControlMapWords, "columns">): ControlMapWords => ({ columns: { face: columns[0], shoulders: columns[1], extra: columns[2] }, ...rest });
const WORDS: Record<string, ControlMapWords> = {
  en: W(["Face & Action", "Shoulders & Triggers", "Shortcuts & Extra"], { quick: "Quick controls", preset: "Layout preset", swap: "Swap P1 / P2", rumble: "Rumble", gyro: "Gyro", ping: "Ping rumble", edit: "Edit bindings",
    on: "On", off: "Off", layout: "Layout's", default: "Default", noLayouts: "Only one layout", one: "One controller", noGyro: "No gyro", player: "P{n}",
    native: "As the game sets it", unbound: "Unbound", fromSteam: "Bindings from Steam's layout for this game", fromButtons: "Steam shares no bindings here: the controller's buttons as the game reads them", noController: "No controller", steamInput: "Steam Input" }),
  it: W(["Frontali e azione", "Dorsali e grilletti", "Scorciatoie ed extra"], { quick: "Controlli rapidi", preset: "Schema", swap: "Scambia G1 / G2", rumble: "Vibrazione", gyro: "Giroscopio", ping: "Prova vibrazione", edit: "Modifica comandi",
    on: "Sì", off: "No", layout: "Dello schema", default: "Predefinito", noLayouts: "Un solo schema", one: "Un controller", noGyro: "Niente giroscopio", player: "G{n}",
    native: "Come lo imposta il gioco", unbound: "Non assegnato", fromSteam: "Comandi dallo schema Steam di questo gioco", fromButtons: "Steam non indica i comandi qui: i tasti del controller come li legge il gioco", noController: "Nessun controller", steamInput: "Steam Input" }),
  es: W(["Frontales y acción", "Laterales y gatillos", "Atajos y extra"], { quick: "Controles rápidos", preset: "Esquema", swap: "Cambiar J1 / J2", rumble: "Vibración", gyro: "Giroscopio", ping: "Probar vibración", edit: "Editar controles",
    on: "Sí", off: "No", layout: "Del esquema", default: "Predeterminado", noLayouts: "Un solo esquema", one: "Un mando", noGyro: "Sin giroscopio", player: "J{n}",
    native: "Como lo define el juego", unbound: "Sin asignar", fromSteam: "Controles del esquema de Steam de este juego", fromButtons: "Steam no indica controles aquí: los botones del mando como los lee el juego", noController: "Ningún mando", steamInput: "Steam Input" }),
  fr: W(["Façade et action", "Tranches et gâchettes", "Raccourcis et extra"], { quick: "Contrôles rapides", preset: "Configuration", swap: "Échanger J1 / J2", rumble: "Vibration", gyro: "Gyroscope", ping: "Tester la vibration", edit: "Modifier les commandes",
    on: "Oui", off: "Non", layout: "De la config", default: "Par défaut", noLayouts: "Une seule configuration", one: "Une manette", noGyro: "Pas de gyroscope", player: "J{n}",
    native: "Comme le jeu le définit", unbound: "Non attribué", fromSteam: "Commandes de la configuration Steam du jeu", fromButtons: "Steam n'indique pas les commandes ici : les boutons de la manette tels que le jeu les lit", noController: "Aucune manette", steamInput: "Steam Input" }),
  de: W(["Front und Aktion", "Schultern und Trigger", "Kurzbefehle und Extra"], { quick: "Schnellsteuerung", preset: "Layout", swap: "S1 / S2 tauschen", rumble: "Vibration", gyro: "Gyro", ping: "Vibration testen", edit: "Belegung bearbeiten",
    on: "An", off: "Aus", layout: "Vom Layout", default: "Standard", noLayouts: "Nur ein Layout", one: "Ein Controller", noGyro: "Kein Gyro", player: "S{n}",
    native: "Wie das Spiel es festlegt", unbound: "Nicht belegt", fromSteam: "Belegung aus Steams Layout für dieses Spiel", fromButtons: "Steam nennt hier keine Belegung: die Tasten des Controllers, wie das Spiel sie liest", noController: "Kein Controller", steamInput: "Steam Input" }),
  pt: W(["Frontais e ação", "Ombros e gatilhos", "Atalhos e extra"], { quick: "Controlos rápidos", preset: "Esquema", swap: "Trocar J1 / J2", rumble: "Vibração", gyro: "Giroscópio", ping: "Testar vibração", edit: "Editar comandos",
    on: "Sim", off: "Não", layout: "Do esquema", default: "Predefinido", noLayouts: "Só um esquema", one: "Um comando", noGyro: "Sem giroscópio", player: "J{n}",
    native: "Como o jogo define", unbound: "Sem atribuição", fromSteam: "Comandos do esquema Steam deste jogo", fromButtons: "O Steam não indica comandos aqui: os botões do comando como o jogo os lê", noController: "Nenhum comando", steamInput: "Steam Input" }),
  uk: W(["Лицьові та дії", "Бампери та тригери", "Ярлики та додаткові"], { quick: "Швидке керування", preset: "Схема", swap: "Обміняти Г1 / Г2", rumble: "Вібрація", gyro: "Гіроскоп", ping: "Перевірити вібрацію", edit: "Змінити кнопки",
    on: "Увімк.", off: "Вимк.", layout: "Зі схеми", default: "Типова", noLayouts: "Лише одна схема", one: "Один контролер", noGyro: "Без гіроскопа", player: "Г{n}",
    native: "Як задає гра", unbound: "Не призначено", fromSteam: "Кнопки зі схеми Steam для цієї гри", fromButtons: "Steam не показує призначень тут: кнопки контролера, як їх читає гра", noController: "Немає контролера", steamInput: "Steam Input" }),
  ru: W(["Лицевые и действия", "Бамперы и триггеры", "Ярлыки и дополнительные"], { quick: "Быстрое управление", preset: "Схема", swap: "Поменять И1 / И2", rumble: "Вибрация", gyro: "Гироскоп", ping: "Проверить вибрацию", edit: "Изменить кнопки",
    on: "Вкл.", off: "Выкл.", layout: "Из схемы", default: "Стандартная", noLayouts: "Только одна схема", one: "Один контроллер", noGyro: "Без гироскопа", player: "И{n}",
    native: "Как задаёт игра", unbound: "Не назначено", fromSteam: "Кнопки из схемы Steam для этой игры", fromButtons: "Steam не показывает назначения здесь: кнопки контроллера, как их читает игра", noController: "Нет контроллера", steamInput: "Steam Input" }),
  zh: W(["正面与动作", "肩键与扳机", "快捷与其他"], { quick: "快速控制", preset: "布局", swap: "交换 P1 / P2", rumble: "震动", gyro: "陀螺仪", ping: "测试震动", edit: "编辑按键",
    on: "开", off: "关", layout: "按布局", default: "默认", noLayouts: "只有一个布局", one: "一个控制器", noGyro: "无陀螺仪", player: "P{n}",
    native: "由游戏决定", unbound: "未绑定", fromSteam: "按键来自此游戏的 Steam 布局", fromButtons: "Steam 在此未提供按键：显示游戏读取的控制器按键", noController: "无控制器", steamInput: "Steam Input" }),
  ja: W(["フェイスとアクション", "ショルダーとトリガー", "ショートカットとその他"], { quick: "クイック操作", preset: "配置", swap: "P1 / P2 を入れ替え", rumble: "振動", gyro: "ジャイロ", ping: "振動テスト", edit: "割り当てを編集",
    on: "オン", off: "オフ", layout: "配置どおり", default: "既定", noLayouts: "配置は 1 つだけ", one: "コントローラー 1 台", noGyro: "ジャイロなし", player: "P{n}",
    native: "ゲームの設定どおり", unbound: "未割り当て", fromSteam: "このゲームの Steam 配置からの割り当て", fromButtons: "Steam はここで割り当てを示しません: ゲームが読むコントローラーのボタン", noController: "コントローラーなし", steamInput: "Steam Input" }),
  ko: W(["페이스 및 액션", "숄더 및 트리거", "바로 가기 및 기타"], { quick: "빠른 제어", preset: "레이아웃", swap: "P1 / P2 바꾸기", rumble: "진동", gyro: "자이로", ping: "진동 테스트", edit: "버튼 편집",
    on: "켬", off: "끔", layout: "레이아웃 설정", default: "기본", noLayouts: "레이아웃 하나뿐", one: "컨트롤러 1개", noGyro: "자이로 없음", player: "P{n}",
    native: "게임 설정대로", unbound: "할당 안 됨", fromSteam: "이 게임의 Steam 레이아웃 버튼", fromButtons: "Steam이 여기서 버튼을 알려 주지 않음: 게임이 읽는 컨트롤러 버튼", noController: "컨트롤러 없음", steamInput: "Steam Input" }),
  hi: W(["फ़ेस और एक्शन", "शोल्डर और ट्रिगर", "शॉर्टकट और अतिरिक्त"], { quick: "त्वरित नियंत्रण", preset: "लेआउट", swap: "P1 / P2 बदलें", rumble: "कंपन", gyro: "जाइरो", ping: "कंपन जाँचें", edit: "बटन बदलें",
    on: "चालू", off: "बंद", layout: "लेआउट के अनुसार", default: "डिफ़ॉल्ट", noLayouts: "केवल एक लेआउट", one: "एक कंट्रोलर", noGyro: "जाइरो नहीं", player: "P{n}",
    native: "जैसा गेम तय करे", unbound: "असाइन नहीं", fromSteam: "इस गेम के Steam लेआउट से बटन", fromButtons: "Steam यहाँ बटन नहीं बताता: कंट्रोलर के बटन जैसे गेम पढ़ता है", noController: "कोई कंट्रोलर नहीं", steamInput: "Steam Input" }),
};
export const controlMapLanguages = Object.keys(WORDS);
export function controlMapWords(locale: string): ControlMapWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// ---- Tour check (coreUiChecks.ts pageChecks) ----
//   controlMap3502  in an overlay menu document with Controller settings focused, the Control Map shows: plain #000000,
//                   three columns, the six quick controls; `where` records what fed the map (Steam's summary or the
//                   controller's buttons) and the picture (photo or glyph), so the TV run says what Steam gave.
export type CheckResult3502 = { id: string; ok: boolean; why?: string; where?: string };
export function checks3502Control(doc: any): CheckResult3502[] {
  try {
    const root = doc?.documentElement, view = doc?.defaultView;
    if (!root || !view) return [];
    if (safe(() => root.getAttribute("data-core-ingame-focus"), null) !== "controller") return [];
    const card: any = safe(() => doc.querySelector(`.${CONTROL_MAP_CLASS}`), null);
    if (!card) return [{ id: "controlMap3502", ok: false, why: "Controller settings is focused but the Control Map is not in the menu's document" }];
    const style = safe(() => view.getComputedStyle(card), null) as any;
    const r = safe(() => card.getBoundingClientRect(), null) as any;
    if (!style || style.display === "none" || !r || !(r.width > 0) || !(r.height > 0)) return [{ id: "controlMap3502", ok: false, why: "the Control Map did not show with Controller settings focused" }];
    const bg = String(style.backgroundColor ?? "").replace(/\s+/g, "");
    const columns = safe(() => card.querySelectorAll(".ccm-col").length, 0);
    const quick = safe(() => card.querySelectorAll(".ccm-qc").length, 0);
    const where = `source ${card.getAttribute(CONTROL_MAP_SOURCE_ATTRIBUTE) ?? "?"}, picture ${card.getAttribute(CONTROL_MAP_PICTURE_ATTRIBUTE) ?? "?"}, ${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)}`;
    if (bg !== "rgb(0,0,0)" && bg !== "rgba(0,0,0,1)") return [{ id: "controlMap3502", ok: false, why: `the Control Map is not plain black (${bg || "no fill"})`, where }];
    if (columns !== 3 || quick !== QUICK_ORDER.length) return [{ id: "controlMap3502", ok: false, why: `the Control Map has ${columns} columns and ${quick} quick controls (wanted 3 and ${QUICK_ORDER.length})`, where }];
    return [{ id: "controlMap3502", ok: true, where }];
  } catch { return []; }
}
