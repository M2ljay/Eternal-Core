// Eternal Core 3.4.3 (docs/eternal/CORE-UI.md, "Quick Access > Core: the Quick panel"); redesigned in 3.4.8 (below).
// Quick Access > Core is a short panel that fits on one screen without scrolling: status lines only when something needs attention (an update waiting,
// a Health problem), the few controls people change during play (sound output and volume, the performance profile, the
// controller layout, talk to Jarvis, sleep / restart / turn off), and two entries: "All settings" (the Core Dashboard at
// Settings) and "Health" (the Dashboard at Health). Everything else lives in the Dashboard (dashboardSections.ts).
//
// Pure: tests/core343.test.mjs checks the rows and that the tallest panel fits at 1080p and at 4K.

// 3.4.8 (queue 11, 19, 61; design spec §2): the desktop-first redesign. No logo; a header row with Settings (gear) and
// Power as icon buttons beside "Core" and the alert count on the right; the update line only while something waits;
// Audio output with the device volume inside one card; the quick toggles (Mute microphone, HDR output, Keep TV out);
// the performance overlay (Off | FPS | Compact | Full); the per-game settings row (it opens an inline subpane); the
// controller layout and Talk to Jarvis at the bottom. Windows power mode, the Sleep/Restart/Shut down row, "All
// settings" and the Health row are gone from the panel (Power, the gear and the alert count do their work).
// 3.4.15 (QUEUE-3.4.15 item 27, Vonn's decision; coreQuickTv.ts): "display" (the display mode and VRR) and "tv" (the paired
// TV's picture mode and OLED brightness) are rows that open a small pane, like per-game, so the panel still fits on one
// screen; Do not disturb is one of the toggles.
export type QuickRow = "header" | "updates" | "audio" | "toggles" | "display" | "tv" | "overlay" | "per-game" | "controller" | "jarvis";
// The order, top to bottom. The update line only when something waits; the others only when their feature answers.
export const QUICK_ROWS: QuickRow[] = ["header", "updates", "audio", "toggles", "display", "tv", "overlay", "per-game", "controller", "jarvis"];

export type QuickState = { updates: boolean; jarvis: boolean; toggles: boolean; overlay: boolean; perGame: boolean; display?: boolean; tv?: boolean };
export function quickRows(state: QuickState): QuickRow[] {
  return QUICK_ROWS.filter(row => row === "updates" ? state.updates : row === "jarvis" ? state.jarvis : row === "toggles" ? state.toggles
    : row === "overlay" ? state.overlay : row === "per-game" ? state.perGame : row === "display" ? state.display === true : row === "tv" ? state.tv === true : true);
}

// Heights in Steam's logical pixels (Big Picture lays Quick Access out at 1080 logical rows at 1080p and at 4K alike:
// at 3840 x 2160 it scales by 2). Core's own CSS (ControlCenter.tsx): a row 48 px, a toggle row 44 px, gaps 6 px; the
// audio card holds the output picker and the volume slider (64 px each, estimated with room to spare); the toggles card
// holds at most three toggles; the overlay is its label and the segmented control. The TV check confirms them.
// 3.4.16 (G3, tour 3.4.15 54: Performance overlay fell below the fold): the model said the panel fitted, but Steam's
// ToggleField rows drew about 85 px each (a 44 px estimate) with their hint lines, the audio picker 72 px and the volume
// slider 90 px. Core's CSS now holds every main-panel row to QUICK_ROW_PX (44 px, ControlCenter.tsx) with no hint line,
// gaps of 2 px; the audio card is its caption (24), the picker (44) and the slider (60).
export const ROW_HEIGHT: Record<QuickRow, number> = {
  header: 44, updates: 44, audio: 24 + 44 + 60, toggles: 4 * 44, display: 44, tv: 44, overlay: 20 + 4 + 40, "per-game": 44, controller: 44, jarvis: 44,
};
export const ROW_GAP = 2;
// The per-game subpane: Back, the profile switch, the frame-limit slider and up to three switches.
export const GAME_PANE_HEIGHT = 44 + 52 + 72 + 3 * 44 + 4 * ROW_GAP;
// The panel's own padding and the space Steam keeps for Quick Access's title and its footer hints.
export const PANEL_CHROME = { title: 64, footer: 56, padding: 24 } as const;

export function quickPanelHeight(rows: QuickRow[]): number {
  return rows.reduce((sum, row) => sum + ROW_HEIGHT[row], 0) + Math.max(0, rows.length - 1) * ROW_GAP + PANEL_CHROME.padding;
}
// The logical height Quick Access has for its content on a screen `height` physical pixels tall with Big Picture's
// scale (1 at 1080p, 2 at 4K).
export function quickAccessContentHeight(height: number, scale: number): number {
  return Math.floor(height / Math.max(1, scale)) - PANEL_CHROME.title - PANEL_CHROME.footer;
}
export const fitsOnScreen = (rows: QuickRow[], height: number, scale: number) => quickPanelHeight(rows) <= quickAccessContentHeight(height, scale);

// ---- 3.4.8: the agent's quick features (GET/POST /core/quick, POST /core/quick/game; the agent answers the same shape) ----
// Every part is optional: a feature that reports supported: false, or an agent without the endpoint, hides its control.

export const OVERLAY_LEVELS = ["off", "fps", "compact", "full"] as const;
export type OverlayLevel = typeof OVERLAY_LEVELS[number];
export type CoreQuickGame = {
  appId: number | null; name: string | null;
  supported: { frameLimit: boolean; antiLag: boolean; lossless: boolean; hdr: boolean };
  profile: { enabled: boolean; frameLimit: number | null; antiLag: boolean; lossless: boolean; hdr: boolean };
};
export type CoreQuickState = {
  hdr?: { supported: boolean; on: boolean };
  overlay?: { supported: boolean; levels: OverlayLevel[]; level: OverlayLevel };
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
    out.overlay = { supported: yes(answer.overlay.supported) && known.length > 1, levels: known, level };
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
