// Eternal Core 3.5.7 (Mark V milestone 3, docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): Core's HDR palette. With
// Windows HDR on, Steam's own game page and the overlay over a game are composed brighter than Core's other surfaces
// (QUEUE-3.4.15 AW2/BB1: every colour lifted alike, ~1.6x in the capture's sRGB values, ~2.7x in linear light), so Steam's
// Play reads light beside The Collector's ROM Play. While HDR is on, the documents that are lifted get Core's sheet with
// every colour darkened in linear light by the lift the SDR white level predicts; HDR off gives back the SDR sheet itself.
//
// Pure: no imports, no DOM types at run time; tests/core3507-hdr.test.mjs loads it alone. coreUi.ts (the sheet per
// document), coreUiTour.ts (the in-game crimson page), core3507HdrRuntime.ts (the agent's state, the setting) and
// Core3507HdrUi.tsx (Settings > Core > Display) use it.

// ---- The maths ----
// Windows draws SDR content at the SDR white level W the user set (Settings > Display > HDR > SDR content brightness;
// the agent reads DISPLAYCONFIG_SDR_WHITE_LEVEL: W = level / 1000 x 80 nits). A surface composed as HDR content instead
// puts SDR white at the HDR reference white P = 203 nits (ITU-R BT.2408's diffuse white, the value Chromium uses for SDR
// content in an HDR composition when it does not take Windows' own). Light adds linearly, so such a surface shows every
// colour k = P / W times brighter in linear light than the same colour on a surface Windows draws as SDR. Core paints the
// lifted surfaces with every colour multiplied by s = 1 / k = W / P in linear light, so after the lift it lands where the
// SDR surfaces show it:
//   c' = encode(s x decode(c))   per channel, decode/encode = the sRGB transfer function (IEC 61966-2-1, the curve
//   Windows applies to SDR content in HDR mode), alpha unchanged.
// s is kept within [HDR_MIN_SCALE, 1]: with W at or above P nothing is lifted, so nothing is darkened (and nothing can be
// made brighter than white). Without a white level from Windows, W = 80 nits (the scRGB reference white Windows' own
// level is counted in). The UI Tour measures the real lift on every run (index.json "playColour".lift) beside the
// predicted one (k = P / W), so the reference is checked on the TV instead of assumed.
export const HDR_REFERENCE_WHITE_NITS = 203;
export const SDR_FALLBACK_WHITE_NITS = 80;
export const HDR_MIN_SCALE = 0.2;

export function srgbDecode(value: number): number {
  const v = Math.min(1, Math.max(0, value));
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}
export function srgbEncode(linear: number): number {
  const v = Math.min(1, Math.max(0, linear));
  return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}
// One 0..255 channel through the linear-light scale.
export function scaleChannel(channel: number, scale: number): number {
  if (!(scale < 1)) return Math.round(Math.min(255, Math.max(0, channel)));
  return Math.round(srgbEncode(srgbDecode(channel / 255) * Math.max(0, scale)) * 255);
}
// The linear scale for an SDR white of `whiteNits` (null: unknown, the fallback).
export function hdrScale(whiteNits: number | null | undefined, reference = HDR_REFERENCE_WHITE_NITS): number {
  const white = typeof whiteNits === "number" && Number.isFinite(whiteNits) && whiteNits > 0 ? whiteNits : SDR_FALLBACK_WHITE_NITS;
  return Math.min(1, Math.max(HDR_MIN_SCALE, white / reference));
}
// The lift a lifted surface shows (k = 1 / s), for the tour's "predicted" beside its measured one.
export function predictedLift(whiteNits: number | null | undefined): number { return Math.round((1 / hdrScale(whiteNits)) * 100) / 100; }

const hex2 = (value: number) => value.toString(16).padStart(2, "0").toUpperCase();
// "#RRGGBB" (or #RGB, #RRGGBBAA, #RGBA) through the scale, in the same form (case of the digits aside).
export function hdrHex(hex: string, scale: number): string {
  const body = hex.replace(/^#/, "");
  if (!/^(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(body)) return hex;
  const long = body.length <= 4 ? body.split("").map(d => d + d).join("") : body;
  const rgb = [0, 2, 4].map(at => scaleChannel(Number.parseInt(long.slice(at, at + 2), 16), scale));
  const alpha = long.length === 8 ? long.slice(6, 8).toUpperCase() : "";
  return `#${rgb.map(hex2).join("")}${alpha}`;
}
export function hdrRgb(rgb: readonly [number, number, number], scale: number): [number, number, number] {
  return [scaleChannel(rgb[0], scale), scaleChannel(rgb[1], scale), scaleChannel(rgb[2], scale)];
}

// ---- The sheet ----
// Every colour literal in the sheet's declarations (#hex, rgb()/rgba() in either syntax, the keyword white, and %23hex
// inside an encoded data URI) goes through the scale; selectors (an #id, a :pseudo) and everything else stay byte for
// byte. A declaration block is text between "{" and the "}" that closes it with no "{" between (the innermost block);
// quoted strings are skipped while looking for the braces, not inside a block's text.
const COLOUR = /(%23|#)([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])|\brgba?\(\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)\s*[, ]\s*([0-9.]+%?)\s*((?:[,/]\s*[0-9.]+%?\s*)?)\)|(?<![-\w])white(?![-\w])/g;
function channelOf(text: string): number {
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value)) return 0;
  return text.endsWith("%") ? value * 2.55 : value;
}
export function hdrDeclarations(text: string, scale: number): string {
  if (!(scale < 1)) return text;
  return text.replace(COLOUR, (match, mark?: string, hex?: string, r?: string, g?: string, b?: string, alpha?: string) => {
    if (hex !== undefined) return (mark === "%23" ? "%23" : "#") + hdrHex(hex, scale).slice(1);
    if (r !== undefined && g !== undefined && b !== undefined) {
      const [cr, cg, cb] = hdrRgb([channelOf(r), channelOf(g), channelOf(b)], scale);
      const a = String(alpha ?? "").replace(/^[,/]\s*/, "").trim();
      return a ? `rgba(${cr},${cg},${cb},${a})` : `rgb(${cr},${cg},${cb})`;
    }
    if (match === "white") return hdrHex("#FFFFFF", scale);
    return match;
  });
}
export function hdrCss(css: string, scale: number): string {
  if (!(scale < 1) || !css) return css;
  let out = "", at = 0, quote = "", blockStart = -1;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) { if (ch === "\\") i++; else if (ch === quote) quote = ""; continue; }
    if (ch === "\"" || ch === "'") { quote = ch; continue; }
    if (ch === "{") { blockStart = i + 1; continue; }
    if (ch === "}") {
      if (blockStart >= 0 && blockStart >= at) { out += css.slice(at, blockStart) + hdrDeclarations(css.slice(blockStart, i), scale); at = i; }
      blockStart = -1;
    }
  }
  return out + css.slice(at);
}
// The last few transformed sheets (the sheet is hundreds of KB: it is transformed once per sheet and scale, not per pass).
const memo: Array<{ css: string; scale: number; out: string }> = [];
export function hdrSheetText(css: string, scale: number): string {
  if (!(scale < 1)) return css;
  const key = Math.round(scale * 1e4) / 1e4;
  const hit = memo.find(entry => entry.scale === key && entry.css === css);
  if (hit) return hit.out;
  const out = hdrCss(css, key);
  memo.unshift({ css, scale: key, out });
  memo.length = Math.min(memo.length, 3);
  return out;
}

// ---- Which documents are lifted ----
// The evidence (QUEUE-3.4.15): AW2, Steam's own game page in Big Picture's window (its footer's text 125 against 78 on the
// ROM page in the same tour; Core's Home, Library and The Collector's ROM page read true); BB1, every document of the
// overlay over a game (Core's crimson bar 224,49,74 at 255,69,119). So the HDR palette goes to:
// - a game's overlay documents (SP Overlay, MainMenu_, QuickAccess_) while the game runs;
// - every other document (Big Picture's window, Quick Access and the Steam menu out of a game: popups of that window,
//   composed with it) while Big Picture shows a Steam game's own page (/library/app/<id> or below it, a Steam app id;
//   a ROM is a shortcut, 0x80000000 and up).
// Core's own pages (Home, the Library, a ROM's page) keep the SDR palette: they were never lifted.
export const HDR_OVERLAY_DOC = /^(?:SP Overlay(?::|$)|MainMenu_|QuickAccess_)/;
export function steamAppPage(route: unknown): boolean {
  const match = /^(?:\/routes)?\/library\/app\/(\d+)(?:\/|$|\?|#)/.exec(String(route ?? ""));
  if (!match) return false;
  const id = Number(match[1]);
  return Number.isFinite(id) && id > 0 && id < 0x80000000;
}
export type HdrSurface = { title: string; running: boolean; route: string };
export function hdrSurfaceLifted(surface: HdrSurface): boolean {
  if (surface.running && HDR_OVERLAY_DOC.test(String(surface.title ?? ""))) return true;
  return steamAppPage(surface.route);
}

// ---- The agent's state and the setting ----
export type HdrDisplayState = { on: boolean; supported: boolean; sdrWhiteNits: number | null; sdrBrightness: number | null; revision: number };
export function parseHdrDisplay(answer: unknown): HdrDisplayState | null {
  const value = answer as any;
  if (!value || typeof value !== "object" || value.ok !== true || typeof value.on !== "boolean") return null;
  const nits = Number(value.sdrWhiteNits), level = Number(value.sdrBrightness), revision = Number(value.revision);
  return {
    on: value.on, supported: value.supported === true || value.on,
    sdrWhiteNits: value.on && value.sdrWhiteNits !== null && Number.isFinite(nits) && nits > 0 ? nits : null,
    sdrBrightness: value.on && value.sdrBrightness !== null && Number.isFinite(level) ? Math.round(level) : null,
    revision: Number.isFinite(revision) ? revision : -1,
  };
}
// Settings > Core > Display > HDR palette: Auto (the default: on while Windows HDR is on) or Off. Steam's localStorage.
export type HdrPaletteChoice = "auto" | "off";
export const HDR_PALETTE_SETTING_KEY = "core.ui.hdrPalette";
export const HDR_PALETTE_CHOICES: readonly HdrPaletteChoice[] = ["auto", "off"];
export function hdrChoice(value: unknown): HdrPaletteChoice { return value === "off" ? "off" : "auto"; }
// The scale every lifted document gets now: 1 (the SDR sheet itself) unless Auto and Windows HDR is on.
export function activeScale(choice: HdrPaletteChoice, state: HdrDisplayState | null | undefined): number {
  return choice === "auto" && state?.on === true ? hdrScale(state.sdrWhiteNits) : 1;
}

// The runtime (core3507HdrRuntime.ts) publishes itself here, so coreUi.ts reads the palette without importing the
// runtime (and its agent calls): no hub, no HDR palette.
export const HDR_HUB_KEY = Symbol.for("core.hdr.palette.v1");
export type HdrHub = { state(): HdrDisplayState | null; choice(): HdrPaletteChoice; subscribe(listener: () => void): () => void };
export function hdrHub(host: any = globalThis): HdrHub | undefined {
  try { const hub = host?.[HDR_HUB_KEY]; return hub && typeof hub.state === "function" && typeof hub.choice === "function" ? hub : undefined; } catch { return undefined; }
}
export function hubScale(host: any = globalThis): number {
  const hub = hdrHub(host);
  if (!hub) return 1;
  try { return activeScale(hdrChoice(hub.choice()), hub.state()); } catch { return 1; }
}
// What a pass's sheet depends on (coreUi.ts signature): the scale now.
export function hdrSignature(host: any = globalThis): string { return `h${Math.round(hubScale(host) * 1e4)}`; }
// The sheet one document gets.
export function hdrSheetFor(css: string, surface: HdrSurface, host: any = globalThis): string {
  const scale = hubScale(host);
  if (!(scale < 1)) return css;
  let lifted = false;
  try { lifted = hdrSurfaceLifted(surface); } catch { lifted = false; }
  return lifted ? hdrSheetText(css, scale) : css;
}
// A palette colour as a lifted document shows it now (the in-game swatch, a component that colours inline).
export function hdrColourFor(hex: string, surface: HdrSurface, host: any = globalThis): string {
  const scale = hubScale(host);
  return scale < 1 && hdrSurfaceLifted(surface) ? hdrHex(hex, scale) : hex;
}

// ---- The UI Tour (Steam's Play against the ROM's, in captured pixels) ----
// The capture's colour is read by the agent's screenshot (ScreenColourProbe: the median of a rectangle). On Play the
// rectangle is a band near its top (12% to 28% of its height, 15% to 85% of its width): clear of the label, the icon,
// the rounded corners and the focus line at its foot.
export const PLAY_BAND = { top: 0.12, bottom: 0.28, left: 0.15, right: 0.85 } as const;
export type CssRect = { left: number; top: number; width: number; height: number };
export type ViewGeometry = { dpr: number; screenX: number; screenY: number };
export type ProbeRect = { id: string; x: number; y: number; w: number; h: number };
export function physicalRect(id: string, rect: CssRect, view: ViewGeometry, band: { top: number; bottom: number; left: number; right: number } = { top: 0, bottom: 1, left: 0, right: 1 }): ProbeRect | undefined {
  const dpr = Number.isFinite(view.dpr) && view.dpr > 0 ? view.dpr : 1;
  if (![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) || rect.width <= 0 || rect.height <= 0) return undefined;
  const left = (rect.left + rect.width * band.left + (view.screenX || 0)) * dpr, right = (rect.left + rect.width * band.right + (view.screenX || 0)) * dpr;
  const top = (rect.top + rect.height * band.top + (view.screenY || 0)) * dpr, bottom = (rect.top + rect.height * band.bottom + (view.screenY || 0)) * dpr;
  const x = Math.round(left), y = Math.round(top), w = Math.max(1, Math.round(right - left)), h = Math.max(1, Math.round(bottom - top));
  return x >= 0 && y >= 0 ? { id, x, y, w, h } : undefined;
}
// The probe a game capture carries: its Play (Steam's or the ROM's, from the snapshot's checks.game).
export function playProbe(snapshot: string, view: ViewGeometry): ProbeRect | undefined {
  try {
    const game = JSON.parse(snapshot)?.checks?.game;
    if (!game?.play) return undefined;
    return physicalRect(game.rom ? "rom-play" : "steam-play", game.play, view, PLAY_BAND);
  } catch { return undefined; }
}
// The in-game page: a swatch of Core's crimson, drawn the way Core's palette draws it in that document (the overlay has
// no Play button), compared with the ROM's Play crimson.
export const INGAME_HDR_KEY = "ingame-hdr-crimson";
export const SWATCH_ID = "core-hdr-swatch";
export const SWATCH_CSS_PX = 48;
export const SWATCH_INSET_PX = { left: 72, bottom: 96 } as const;
// The block a capture's snapshot carries for the backend (ui_tour.py page_probe): the rectangles and the HDR state.
export type HdrProbeBlock = { rects: ProbeRect[]; hdr: { on: boolean | null; sdrWhiteNits: number | null; sdrBrightness: number | null; choice: HdrPaletteChoice; scale: number; predictedLift: number | null; lifted: boolean }; drawn?: string };
export function hdrTourState(choice: HdrPaletteChoice, state: HdrDisplayState | null | undefined, lifted: boolean): HdrProbeBlock["hdr"] {
  const scale = activeScale(choice, state);
  return { on: state ? state.on : null, sdrWhiteNits: state?.sdrWhiteNits ?? null, sdrBrightness: state?.sdrBrightness ?? null, choice,
    scale: Math.round(scale * 1e4) / 1e4, predictedLift: state?.on ? predictedLift(state.sdrWhiteNits) : null, lifted };
}
export function probeQuery(rects: ProbeRect[]): string {
  return rects.slice(0, 8).filter(r => /^[a-z][a-z0-9-]{0,23}$/.test(r.id)).map(r => `${r.id}:${r.x},${r.y},${r.w},${r.h}`).join("|");
}

// ---- Words (Settings > Core > Display), Core's 12 languages ----
export type HdrWords = { title: string; hint: string; auto: string; off: string; on: string; offState: string; white: string };
const HDR_WORDS: Record<string, HdrWords> = {
  en: { title: "HDR palette", hint: "While Windows HDR is on, Core darkens its colours on Steam's pages and over games so they match the rest of Core.", auto: "Auto", off: "Off",
    on: "Windows HDR is on", offState: "Windows HDR is off", white: "SDR white {nits} nits" },
  it: { title: "Palette HDR", hint: "Con l'HDR di Windows attivo, Core scurisce i suoi colori sulle pagine di Steam e sopra i giochi per uniformarli al resto di Core.", auto: "Automatica", off: "No",
    on: "HDR di Windows attivo", offState: "HDR di Windows disattivato", white: "Bianco SDR {nits} nit" },
  es: { title: "Paleta HDR", hint: "Con el HDR de Windows activado, Core oscurece sus colores en las páginas de Steam y sobre los juegos para que coincidan con el resto de Core.", auto: "Automática", off: "No",
    on: "HDR de Windows activado", offState: "HDR de Windows desactivado", white: "Blanco SDR {nits} nits" },
  fr: { title: "Palette HDR", hint: "Quand le HDR de Windows est actif, Core assombrit ses couleurs sur les pages de Steam et par-dessus les jeux pour les accorder au reste de Core.", auto: "Auto", off: "Non",
    on: "HDR de Windows actif", offState: "HDR de Windows inactif", white: "Blanc SDR {nits} nits" },
  de: { title: "HDR-Farbpalette", hint: "Bei aktivem Windows-HDR dunkelt Core seine Farben auf Steams Seiten und über Spielen ab, damit sie zum Rest von Core passen.", auto: "Automatisch", off: "Aus",
    on: "Windows-HDR ist an", offState: "Windows-HDR ist aus", white: "SDR-Weiß {nits} Nits" },
  pt: { title: "Paleta HDR", hint: "Com o HDR do Windows ligado, o Core escurece as suas cores nas páginas do Steam e sobre os jogos para condizerem com o resto do Core.", auto: "Automática", off: "Não",
    on: "HDR do Windows ligado", offState: "HDR do Windows desligado", white: "Branco SDR {nits} nits" },
  uk: { title: "Палітра HDR", hint: "Коли HDR у Windows увімкнено, Core затемнює свої кольори на сторінках Steam і поверх ігор, щоб вони збігалися з рештою Core.", auto: "Авто", off: "Вимк.",
    on: "HDR у Windows увімкнено", offState: "HDR у Windows вимкнено", white: "Білий SDR {nits} ніт" },
  ru: { title: "Палитра HDR", hint: "Когда HDR в Windows включён, Core затемняет свои цвета на страницах Steam и поверх игр, чтобы они совпадали с остальным Core.", auto: "Авто", off: "Выкл.",
    on: "HDR в Windows включён", offState: "HDR в Windows выключен", white: "Белый SDR {nits} нит" },
  zh: { title: "HDR 调色板", hint: "Windows HDR 开启时，Core 会在 Steam 页面和游戏上方调暗自己的颜色，使其与 Core 的其他部分一致。", auto: "自动", off: "关",
    on: "Windows HDR 已开启", offState: "Windows HDR 已关闭", white: "SDR 白色 {nits} 尼特" },
  ja: { title: "HDR パレット", hint: "Windows の HDR がオンのとき、Core は Steam のページとゲームの上で自身の色を暗くし、Core のほかの画面とそろえます。", auto: "自動", off: "オフ",
    on: "Windows の HDR はオン", offState: "Windows の HDR はオフ", white: "SDR の白 {nits} ニト" },
  ko: { title: "HDR 팔레트", hint: "Windows HDR이 켜져 있으면 Core는 Steam 페이지와 게임 위에서 자신의 색을 어둡게 해 Core의 나머지 화면과 맞춥니다.", auto: "자동", off: "끔",
    on: "Windows HDR 켜짐", offState: "Windows HDR 꺼짐", white: "SDR 흰색 {nits}니트" },
  hi: { title: "HDR पैलेट", hint: "Windows HDR चालू होने पर Core, Steam के पेजों पर और गेम के ऊपर अपने रंग गहरे करता है ताकि वे बाकी Core से मेल खाएँ।", auto: "स्वचालित", off: "बंद",
    on: "Windows HDR चालू है", offState: "Windows HDR बंद है", white: "SDR सफ़ेद {nits} निट" },
};
export const hdrLanguages = Object.keys(HDR_WORDS);
export function hdrWords(locale: string): HdrWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return HDR_WORDS[language] ?? HDR_WORDS.en;
}
// The setting's status line: "Windows HDR is on · SDR white 240 nits", "Windows HDR is off", "" before the agent answered.
export function hdrStatusLine(locale: string, state: HdrDisplayState | null | undefined): string {
  if (!state) return "";
  const words = hdrWords(locale);
  if (!state.on) return words.offState;
  return state.sdrWhiteNits ? `${words.on} · ${words.white.replace("{nits}", String(Math.round(state.sdrWhiteNits)))}` : words.on;
}
