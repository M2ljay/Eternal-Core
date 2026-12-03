// Eternal Core 3.4.3 (docs/eternal/CORE-UI.md, "Quick Access > Core: the Quick panel"): Quick Access > Core is a short
// panel that fits on one screen without scrolling: status lines only when something needs attention (an update waiting,
// a Health problem), the few controls people change during play (sound output and volume, the performance profile, the
// controller layout, talk to Jarvis, sleep / restart / turn off), and two entries: "All settings" (the Core Dashboard at
// Settings) and "Health" (the Dashboard at Health). Everything else lives in the Dashboard (dashboardSections.ts).
//
// Pure: tests/core343.test.mjs checks the rows and that the tallest panel fits at 1080p and at 4K.

export type QuickRow = "updates" | "health" | "output" | "volume" | "performance" | "controller" | "jarvis" | "power" | "all-settings" | "health-entry";
// The order, top to bottom. Status lines first, only when present.
export const QUICK_ROWS: QuickRow[] = ["updates", "health", "output", "volume", "performance", "controller", "jarvis", "power", "all-settings", "health-entry"];

export type QuickState = { updates: boolean; health: boolean; jarvis: boolean; performance: boolean };
export function quickRows(state: QuickState): QuickRow[] {
  return QUICK_ROWS.filter(row => row === "updates" ? state.updates : row === "health" ? state.health : row === "jarvis" ? state.jarvis
    : row === "performance" ? state.performance : true);
}

// Heights in Steam's logical pixels (Big Picture lays Quick Access out at 1080 logical rows at 1080p and at 4K alike:
// at 3840 x 2160 it scales by 2). Core's own CSS: a row is 52 px with a 4 px gap, the power row 44 px. Estimated, with
// room to spare: a dropdown or slider row 64 px, the performance profile at most two rows (96 px). The TV check
// (CORE-UI.md, 3.4.3) confirms them.
export const ROW_HEIGHT: Record<QuickRow, number> = {
  updates: 52, health: 52, output: 64, volume: 64, performance: 96, controller: 52, jarvis: 52, power: 44, "all-settings": 52, "health-entry": 52,
};
export const ROW_GAP = 4;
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
