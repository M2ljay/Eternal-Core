// Eternal Core 3.4.3 (docs/eternal/CORE-UI.md, "Quick Access > Core: the Quick panel"); redesigned in 3.4.8 (below).
// Quick Access > Core is a short panel that fits on one screen without scrolling: status lines only when something needs attention (an update waiting,
// a Health problem), the few controls people change during play (sound output and volume, the performance profile, the
// controller layout, talk to Jarvis, sleep / restart / turn off), and two entries: "All settings" (the Core Dashboard at
// Settings) and "Health" (the Dashboard at Health). Everything else lives in the Dashboard (dashboardSections.ts).
//
// Pure: tests/core343.test.mjs checks the rows and that the tallest panel fits at 1080p and at 4K.

// 3.4.8 (queue 11, 19, 61; design spec §2): the desktop-first redesign. No logo; a header row with Settings (gear) and
// Power as icon buttons beside "Core" and the alert count on the right; the update line only while something waits;
// Audio output with the device volume inside one card; the quick toggles (Mute microphone, HDR output, Stream mode);
// the performance overlay (Off | FPS | Compact | Full); the per-game settings row (it opens an inline subpane); the
// controller layout and Talk to Jarvis at the bottom. Windows power mode, the Sleep/Restart/Shut down row, "All
// settings" and the Health row are gone from the panel (Power, the gear and the alert count do their work).
// 3.4.15 (QUEUE-3.4.15 item 27, Vonn's decision; coreQuickTv.ts): "display" (the display mode and VRR) and "tv" (the paired
// TV's picture mode and OLED brightness) are rows that open a small pane, like per-game, so the panel still fits on one
// screen; Do not disturb is one of the toggles.
// 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): a "usage" row opens the Usage pane (CPU, GPU, memory, disk,
// network; CoreUsage.tsx).
// 3.4.17 (tour 3.4.16 U10: Controller layout half clipped, Talk to Jarvis off screen): measured on the TV's capture, Big
// Picture lays Quick Access out at 1348 x 758 logical pixels on a 1080p TV (BIG_PICTURE_TV), not 1080 rows: 3.4.16's model
// counted 322 rows that were never there, and Steam's toggle rows drew 72 px, not 44. Now: the four quick toggles are a
// 2 x 2 grid (two 52 px rows), and the update notice and Talk to Jarvis are icon buttons in the header (beside Settings,
// Power and the alert count) instead of rows of their own.
export type QuickRow = "header" | "updates" | "audio" | "brightness" | "toggles" | "display" | "tv" | "overlay" | "overlay-look" | "per-game" | "usage" | "controller" | "jarvis";
// The rows, top to bottom ("updates" and "jarvis" are header buttons now, never rows).
// 3.4.23 (AC12): "brightness", the paired TV's brightness slider under TV volume (only while the TV is paired).
// 3.4.27 (AV11, Vonn): TV picture is part of Display (one row, one pane), so "tv" is no longer a row of its own, and
// "brightness" is the one Brightness slider: the TV's while it is paired, else the software brightness (coreQam3427.ts).
export const QUICK_ROWS: QuickRow[] = ["header", "audio", "brightness", "toggles", "display", "overlay", "overlay-look", "per-game", "usage", "controller"];
// Header buttons that come and go. 3.4.23 (AC12): Settings and Power are gone from the title line (coreQamAc12.ts).
export const QUICK_HEADER_BUTTONS = ["updates", "jarvis", "alerts"] as const;

// 3.4.27 (AV11): brightness, whether a Brightness slider has a path (the paired TV or the software brightness); left out,
// the paired TV alone decides, as before.
// 3.5.6: overlayLook, the row that opens the performance overlay's position and surface (only while Core draws it, it is
// on and the agent knows the strip).
export type QuickState = { updates: boolean; jarvis: boolean; toggles: boolean; overlay: boolean; perGame: boolean; display?: boolean; tv?: boolean; brightness?: boolean; overlayLook?: boolean };
export function quickRows(state: QuickState): QuickRow[] {
  return QUICK_ROWS.filter(row => row === "toggles" ? state.toggles : row === "overlay" ? state.overlay : row === "overlay-look" ? state.overlayLook === true : row === "per-game" ? state.perGame
    : row === "display" ? state.display === true || state.tv === true : row === "brightness" ? (state.brightness ?? state.tv) === true : true);
}

// Heights in Big Picture's logical pixels, as the 3.4.16 tour's capture of Quick Access > Core shows them (66-qam-core:
// 1920 x 1080 pixels for 1348 x 758 logical): the header 44 (40 px icon buttons), the audio card 140 (caption, picker,
// TV volume slider), a row 44, the overlay 64 (caption and segments), a toggle cell 52 (two rows of two).
export const QUICK_TOGGLE_CELL_PX = 52;
// 3.4.18 (V19): the icon tile row: the tiles, a 2 px gap and the caption line.
// 3.4.20 (X23): the tiles carry their caption, so the row is the tiles alone.
export const QUICK_TILE_ROW_PX = 58;
// 3.4.18 (V19, replacing the 3.4.17 2 x 2 grid of switches whose names were cut: "Mute mic", "HDR outp", ...; Vonn: symbols,
// like a console's quick settings): Mute microphone, HDR output, Stream mode and Do not disturb are one row of four square
// icon tiles. Off: a grey icon on no plate; on: the icon crimson on a faint crimson tint; focused: the grey plate with the
// short line underneath. One caption line under the row names the focused tile and its state ("Do not disturb · Off"),
// and is empty while no tile has the focus. Each tile's accessible name is the full name.
// 3.4.20 (X23): 58 px tiles with their one-word caption inside (QUICK_TILE_PX), so the separate caption line is gone.
export const QUICK_TILE_PX = 58;
export const QUICK_TILE_CAPTION_PX = 0;
export const QUICK_TILE_IDS = ["mic", "hdr", "stream", "dnd"] as const;
export type QuickTileId = typeof QUICK_TILE_IDS[number];
export type QuickTileWords = { on: string; off: string };
const TILE_WORDS: Record<string, QuickTileWords> = {
  en: { on: "On", off: "Off" }, it: { on: "Attivo", off: "Disattivato" }, es: { on: "Activado", off: "Desactivado" }, fr: { on: "Activé", off: "Désactivé" },
  de: { on: "An", off: "Aus" }, pt: { on: "Ligado", off: "Desligado" }, uk: { on: "Увімкнено", off: "Вимкнено" }, ru: { on: "Вкл.", off: "Выкл." },
  zh: { on: "开", off: "关" }, ja: { on: "オン", off: "オフ" }, ko: { on: "켬", off: "끔" }, hi: { on: "चालू", off: "बंद" },
};
export function quickTileWords(locale: string): QuickTileWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return TILE_WORDS[language === "ua" ? "uk" : language] ?? TILE_WORDS.en;
}
// The caption under the row: the focused tile's name and state, or "" when no tile has the focus.
export function quickTileCaption(focused: { name: string; on: boolean } | undefined, words: QuickTileWords): string {
  return focused ? `${focused.name} · ${focused.on ? words.on : words.off}` : "";
}
// 3.4.20 (X23): the header's icon buttons sit on Quick Access's title row (index.tsx CoreTitle), so the header takes no
// row of the content; the audio block is the Audio output row (44) and the volume row (52); the overlay is its 16 px
// heading and the 42 px segmented strip.
export const ROW_HEIGHT: Record<QuickRow, number> = {
  header: 0, updates: 0, audio: 44 + 52, toggles: QUICK_TILE_ROW_PX, display: 44, tv: 44, brightness: 52, overlay: 16 + 42, "overlay-look": 44, "per-game": 44, usage: 44, controller: 44, jarvis: 0,
};
export const ROW_GAP = 2;
// The per-game subpane: Back, the profile switch, the frame-limit slider and up to three switches.
export const GAME_PANE_HEIGHT = 44 + 52 + 72 + 3 * 44 + 4 * ROW_GAP;
// The space above the content (Quick Access's title: the first row starts 81 logical px down) and below it (Steam's
// footer hints, kept free even when hidden), and the panel's own padding.
export const PANEL_CHROME = { title: 81, footer: 40, padding: 24 } as const;
// Big Picture's layout size on the owner's 1080p TV (logical pixels): it scales the UI by 1920 / 1348.
export const BIG_PICTURE_TV = { width: 1348, height: 758 } as const;
export const TV_SCALE = 1080 / BIG_PICTURE_TV.height;

export function quickPanelHeight(rows: QuickRow[]): number {
  const drawn = rows.filter(row => ROW_HEIGHT[row] > 0);
  return drawn.reduce((sum, row) => sum + ROW_HEIGHT[row], 0) + Math.max(0, drawn.length - 1) * ROW_GAP + PANEL_CHROME.padding;
}
// The logical height Quick Access has for its content on a screen `height` physical pixels tall drawn at Big Picture's
// `scale` (TV_SCALE on the owner's 1080p TV; 2 x that at 4K).
export function quickAccessContentHeight(height: number, scale: number): number {
  return Math.floor(height / Math.max(1, scale)) - PANEL_CHROME.title - PANEL_CHROME.footer;
}
export const fitsOnScreen = (rows: QuickRow[], height: number, scale: number) => quickPanelHeight(rows) <= quickAccessContentHeight(height, scale);

// ---- 3.4.8: the agent's quick features (GET/POST /core/quick, POST /core/quick/game; the agent answers the same shape) ----
// Every part is optional: a feature that reports supported: false, or an agent without the endpoint, hides its control.

export const OVERLAY_LEVELS = ["off", "fps", "compact", "full"] as const;
export type OverlayLevel = typeof OVERLAY_LEVELS[number];
// 3.5.3 (core3503Perf.ts re-exports these): the overlay's corner and who draws it (Core's overlay or Steam's monitor).
export const OVERLAY_CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type OverlayCorner = typeof OVERLAY_CORNERS[number];
export const OVERLAY_SOURCES = ["core", "steam"] as const;
export type OverlaySource = typeof OVERLAY_SOURCES[number];
export const isOverlayCorner = (value: unknown): value is OverlayCorner => (OVERLAY_CORNERS as readonly unknown[]).includes(value);
export const isOverlaySource = (value: unknown): value is OverlaySource => (OVERLAY_SOURCES as readonly unknown[]).includes(value);
// 3.5.6 (the same lists as core3506.ts, kept here so this file stays pure; tests/core3506.test.mjs keeps them equal): the
// top-edge strip's position and surface.
export const OVERLAY_ALIGNS_3506 = ["top-left", "top-center", "full-width"] as const;
export const OVERLAY_SURFACES_3506 = ["glass", "amoled", "minimal"] as const;
export type OverlayAlign3506 = typeof OVERLAY_ALIGNS_3506[number];
export type OverlaySurface3506 = typeof OVERLAY_SURFACES_3506[number];
export type CoreQuickGame = {
  appId: number | null; name: string | null;
  supported: { frameLimit: boolean; antiLag: boolean; lossless: boolean; hdr: boolean };
  profile: { enabled: boolean; frameLimit: number | null; antiLag: boolean; lossless: boolean; hdr: boolean };
};
export type CoreQuickState = {
  hdr?: { supported: boolean; on: boolean };
  // 3.5.3 (core3503Perf.ts): corner and source (who draws it: Core's overlay or Steam's monitor); an agent before 3.5.3
  // sends neither, and Core's defaults (top left, Core) apply.
  overlay?: { supported: boolean; levels: OverlayLevel[]; level: OverlayLevel; corner: OverlayCorner; source: OverlaySource; corners: OverlayCorner[]; sources: OverlaySource[];
    // 3.5.6: the top-edge strip's position and surface; an agent before 3.5.6 sends no lists (empty: no control).
    align: OverlayAlign3506; surface: OverlaySurface3506; aligns: OverlayAlign3506[]; surfaces: OverlaySurface3506[] };
  game?: CoreQuickGame;
};
// The frame limit: 0 on the slider is "unlimited" (null); otherwise 20 to 240 frames a second.
export const FRAME_LIMIT = { min: 0, max: 240, step: 5, lowest: 20 } as const;

const yes = (value: unknown) => value === true;
const plainName = (value: unknown) => typeof value === "string"
  ? Array.from(value).filter(character => character >= " " && character !== "\u007f").join("").trim().slice(0, 80) || null : null;
export function frameLimitValue(value: unknown): number | null {
  const number = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : NaN;
  return Number.isNaN(number) || number <= 0 ? null : Math.min(FRAME_LIMIT.max, Math.max(FRAME_LIMIT.lowest, number));
}
export function parseCoreQuick(value: unknown): CoreQuickState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const answer = value as Record<string, any>;
  const out: CoreQuickState = {};
  if (answer.hdr && typeof answer.hdr === "object") out.hdr = { supported: yes(answer.hdr.supported), on: yes(answer.hdr.on) };
  if (answer.overlay && typeof answer.overlay === "object") {
    const levels = (Array.isArray(answer.overlay.levels) ? answer.overlay.levels : []).filter((level: unknown): level is OverlayLevel => (OVERLAY_LEVELS as readonly unknown[]).includes(level));
    const known = OVERLAY_LEVELS.filter(level => levels.includes(level));
    const level = known.includes(answer.overlay.level) ? answer.overlay.level as OverlayLevel : "off";
    const corners = Array.isArray(answer.overlay.corners) ? OVERLAY_CORNERS.filter(corner => answer.overlay.corners.includes(corner)) : [];
    const sources = Array.isArray(answer.overlay.sources) ? OVERLAY_SOURCES.filter(source => answer.overlay.sources.includes(source)) : [];
    out.overlay = { supported: yes(answer.overlay.supported) && known.length > 1, levels: known, level,
      corner: isOverlayCorner(answer.overlay.corner) ? answer.overlay.corner : "top-left",
      source: isOverlaySource(answer.overlay.source) ? answer.overlay.source : "core", corners, sources,
      align: (OVERLAY_ALIGNS_3506 as readonly unknown[]).includes(answer.overlay.align) ? answer.overlay.align : "top-left",
      surface: (OVERLAY_SURFACES_3506 as readonly unknown[]).includes(answer.overlay.surface) ? answer.overlay.surface : "amoled",
      aligns: Array.isArray(answer.overlay.aligns) ? OVERLAY_ALIGNS_3506.filter(align => answer.overlay.aligns.includes(align)) : [],
      surfaces: Array.isArray(answer.overlay.surfaces) ? OVERLAY_SURFACES_3506.filter(surface => answer.overlay.surfaces.includes(surface)) : [] };
  }
  if (answer.game && typeof answer.game === "object") {
    const game = answer.game, supported = game.supported ?? {}, profile = game.profile ?? {};
    const appId = Number.isSafeInteger(game.appId) && game.appId > 0 && game.appId <= 0xffffffff ? game.appId as number : null;
    out.game = {
      appId, name: appId ? plainName(game.name) : null,
      supported: { frameLimit: yes(supported.frameLimit), antiLag: yes(supported.antiLag), lossless: yes(supported.lossless), hdr: yes(supported.hdr) },
      profile: { enabled: yes(profile.enabled), frameLimit: frameLimitValue(profile.frameLimit), antiLag: yes(profile.antiLag), lossless: yes(profile.lossless), hdr: yes(profile.hdr) },
    };
  }
  return out;
}
// What the panel shows from an answer: each control only when its feature is supported.
export function quickFeatures(state: CoreQuickState | null | undefined): { hdr: boolean; overlay: boolean; perGame: boolean } {
  const game = state?.game;
  return {
    hdr: state?.hdr?.supported === true,
    overlay: state?.overlay?.supported === true,
    perGame: !!game && game.appId !== null && Object.values(game.supported).some(Boolean),
  };
}

// ---- Words (Core's 12 languages) ----

export type QuickCopy = { quick: string; allSettings: string; allSettingsHint: string; health: string; controllerLayout: string; jarvisTalk: string; jarvisListening: string };
const en: QuickCopy = { quick: "Quick", allSettings: "All settings", allSettingsHint: "Every setting, updates and plugins, in the Core Dashboard.", health: "Health",
  controllerLayout: "Controller layout", jarvisTalk: "Talk to Jarvis", jarvisListening: "Jarvis is listening…" };
const copy: Record<string, Partial<QuickCopy>> = {
  en,
  it: { quick: "Rapide", allSettings: "Tutte le impostazioni", allSettingsHint: "Tutte le impostazioni, gli aggiornamenti e i plugin, nel Dashboard di Core.", health: "Stato",
    controllerLayout: "Configurazione controller", jarvisTalk: "Parla con Jarvis", jarvisListening: "Jarvis ti ascolta…" },
  es: { quick: "Rápido", allSettings: "Todos los ajustes", allSettingsHint: "Todos los ajustes, las actualizaciones y los plugins, en el Dashboard de Core.", health: "Estado",
    controllerLayout: "Configuración del mando", jarvisTalk: "Hablar con Jarvis", jarvisListening: "Jarvis te escucha…" },
  fr: { quick: "Rapide", allSettings: "Tous les paramètres", allSettingsHint: "Tous les paramètres, les mises à jour et les plugins, dans le Dashboard de Core.", health: "État",
    controllerLayout: "Configuration de la manette", jarvisTalk: "Parler à Jarvis", jarvisListening: "Jarvis écoute…" },
  de: { quick: "Schnell", allSettings: "Alle Einstellungen", allSettingsHint: "Alle Einstellungen, Updates und Plugins im Core Dashboard.", health: "Zustand",
    controllerLayout: "Controller-Layout", jarvisTalk: "Mit Jarvis sprechen", jarvisListening: "Jarvis hört zu…" },
  pt: { quick: "Rápido", allSettings: "Todas as definições", allSettingsHint: "Todas as definições, atualizações e plugins, no Dashboard do Core.", health: "Estado",
    controllerLayout: "Configuração do comando", jarvisTalk: "Falar com o Jarvis", jarvisListening: "O Jarvis está a ouvir…" },
  uk: { quick: "Швидко", allSettings: "Усі налаштування", allSettingsHint: "Усі налаштування, оновлення й плагіни на панелі Core.", health: "Стан",
    controllerLayout: "Розкладка контролера", jarvisTalk: "Поговорити з Jarvis", jarvisListening: "Jarvis слухає…" },
  ru: { quick: "Быстро", allSettings: "Все настройки", allSettingsHint: "Все настройки, обновления и плагины на панели Core.", health: "Состояние",
    controllerLayout: "Раскладка контроллера", jarvisTalk: "Поговорить с Jarvis", jarvisListening: "Jarvis слушает…" },
  zh: { quick: "快捷", allSettings: "全部设置", allSettingsHint: "所有设置、更新和插件都在 Core 控制面板中。", health: "状态",
    controllerLayout: "控制器布局", jarvisTalk: "与 Jarvis 对话", jarvisListening: "Jarvis 正在聆听…" },
  ja: { quick: "クイック", allSettings: "すべての設定", allSettingsHint: "すべての設定、アップデート、プラグインは Core ダッシュボードにあります。", health: "状態",
    controllerLayout: "コントローラーレイアウト", jarvisTalk: "Jarvis と話す", jarvisListening: "Jarvis が聞いています…" },
  ko: { quick: "빠른 설정", allSettings: "모든 설정", allSettingsHint: "모든 설정, 업데이트, 플러그인은 Core 대시보드에 있습니다.", health: "상태",
    controllerLayout: "컨트롤러 레이아웃", jarvisTalk: "Jarvis와 대화", jarvisListening: "Jarvis가 듣고 있습니다…" },
  hi: { quick: "क्विक", allSettings: "सभी सेटिंग्स", allSettingsHint: "सभी सेटिंग्स, अपडेट और प्लगइन Core डैशबोर्ड में हैं।", health: "स्थिति",
    controllerLayout: "कंट्रोलर लेआउट", jarvisTalk: "Jarvis से बात करें", jarvisListening: "Jarvis सुन रहा है…" },
};
export const quickLanguages = Object.keys(copy);
export function quickCopy(locale: string): QuickCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return { ...en, ...(copy[language === "ua" ? "uk" : language] ?? {}) } as QuickCopy;
}

// ---- 3.4.17: a pane asked for from elsewhere (the UI Tour opens Usage; a link may too) ----
// 3.4.20 (X23): "audio", the outputs as rows.
// 3.5.3: "players", the Players pane (CoreQuickSwitch3503.tsx).
// 3.5.5: "search", Search everything (CoreSearch3505.tsx).
export type QuickPane = "main" | "game" | "display" | "tv" | "usage" | "audio" | "players" | "search" | "overlay-look";
let requestedPane: QuickPane | undefined;
const paneListeners = new Set<() => void>();
export function requestQuickPane(pane: QuickPane) {
  requestedPane = pane;
  for (const listener of [...paneListeners]) { try { listener(); } catch { /* Others still hear it. */ } }
}
export function takeQuickPane(): QuickPane | undefined { const pane = requestedPane; requestedPane = undefined; return pane; }
export function subscribeQuickPane(listener: () => void) { paneListeners.add(listener); return () => { paneListeners.delete(listener); }; }

// ---- 3.4.20 (X23, Gemini's Quick Access > Core spec): Option B rows, captions on the tiles, live values ----

// Windows numbers its audio endpoints ("3 - LG TV"); the row shows the device's own name ("LG TV").
export function cleanOutputName(name: unknown): string {
  const text = typeof name === "string" ? name.trim() : "";
  const clean = text.replace(/^\d+\s*-\s*/, "").trim();
  return clean || text;
}

// The one-word caption under each tile, as the four tiles really are: Mic (Muted while muted), HDR (its glyph says HDR,
// so the caption is On / Off), Stream (Stream mode) and DND (Do not disturb: three words would not fit a quarter of the
// panel, so the short form every console uses).
export type QuickTileLabels = { mic: string; muted: string; stream: string; dnd: string };
const TILE_LABELS: Record<string, QuickTileLabels> = {
  en: { mic: "Mic", muted: "Muted", stream: "Stream", dnd: "DND" },
  it: { mic: "Microfono", muted: "Muto", stream: "Stream", dnd: "Silenzio" },
  es: { mic: "Micro", muted: "Silencio", stream: "Stream", dnd: "No molestar" },
  fr: { mic: "Micro", muted: "Coupé", stream: "Stream", dnd: "Silence" },
  de: { mic: "Mikro", muted: "Stumm", stream: "Stream", dnd: "Ruhe" },
  pt: { mic: "Micro", muted: "Mudo", stream: "Stream", dnd: "Silêncio" },
  uk: { mic: "Мікрофон", muted: "Вимкн.", stream: "Стрім", dnd: "Тиша" },
  ru: { mic: "Микрофон", muted: "Выкл.", stream: "Стрим", dnd: "Тишина" },
  zh: { mic: "麦克风", muted: "已静音", stream: "串流", dnd: "勿扰" },
  ja: { mic: "マイク", muted: "ミュート", stream: "配信", dnd: "おやすみ" },
  ko: { mic: "마이크", muted: "음소거", stream: "스트림", dnd: "방해 금지" },
  hi: { mic: "माइक", muted: "म्यूट", stream: "स्ट्रीम", dnd: "शांत" },
};
export function quickTileLabels(locale: string): QuickTileLabels {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return TILE_LABELS[language === "ua" ? "uk" : language] ?? TILE_LABELS.en;
}
export function quickTileLabel(id: QuickTileId, on: boolean, labels: QuickTileLabels, words: QuickTileWords): string {
  if (id === "mic") return on ? labels.muted : labels.mic;
  if (id === "hdr") return on ? words.on : words.off;
  return id === "stream" ? labels.stream : labels.dnd;
}

// The Display row's value: "4K · 120" (the resolution class and the refresh rate, numbers only, in any language).
const MODE_VALUE: Record<string, string> = { "4k120": "4K · 120", "4k60": "4K · 60", "1440p120": "1440p · 120", "1080p120": "1080p · 120" };
export function displayRowValue(display: { mode?: string | null; width?: number | null; height?: number | null; refreshHz?: number | null } | null | undefined): string {
  if (!display) return "";
  if (display.mode && MODE_VALUE[display.mode]) return MODE_VALUE[display.mode];
  const height = Number(display.height) || 0, hz = Math.round(Number(display.refreshHz) || 0);
  const size = height >= 2160 ? "4K" : height >= 1440 ? "1440p" : height >= 1080 ? "1080p" : height > 0 ? `${height}p` : "";
  return [size, hz > 0 ? String(hz) : ""].filter(Boolean).join(" · ");
}
// The Usage row's value: the CPU load and, when Windows reports it, the CPU temperature ("23% · 57°C").
export function usageRowValue(cpuPercent: unknown, temperatureC: unknown): string {
  const cpu = typeof cpuPercent === "number" && Number.isFinite(cpuPercent) ? `${Math.max(0, Math.min(100, Math.round(cpuPercent)))}%` : "";
  const temp = typeof temperatureC === "number" && Number.isFinite(temperatureC) && temperatureC > 0 && temperatureC < 150 ? `${Math.round(temperatureC)}°C` : "";
  return [cpu, temp].filter(Boolean).join(" · ");
}
// The Controller layout row's value: the controller in use by its short name ("DualSense"), never Core's own virtual
// pad (the ViGEm Xbox 360 identity, 045e:7eb0) when a real one is connected.
const VIRTUAL_PAD = "045e:7eb0";
export function controllerRowValue(controllers: Array<{ name: string; hardware?: string }> | null | undefined): string {
  const list = Array.isArray(controllers) ? controllers.filter(item => item && typeof item.name === "string" && item.name.trim()) : [];
  const real = list.find(item => item.hardware !== VIRTUAL_PAD) ?? list[0];
  if (!real) return "";
  const name = real.name.trim().replace(/\s+/g, " ");
  const short = name.replace(/\s+(Wireless\s+)?Controller$/i, "").trim();
  return (short || name).slice(0, 32);
}
