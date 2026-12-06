// Eternal Core 3.4.3 (docs/eternal/CORE-UI.md, "The Core Dashboard: one system hub"): the Core Dashboard is Core's one
// full-screen system hub, console-style: a left column of sections, the section's page on the right.
//
//   Settings (3.4.15: a link to Steam Settings > Core), Updates, Plugins, Health, Apps, Task manager, Usage, System (UI Tour,
//   Core Repair actions, About).
//
// L1/R1 move between sections, B goes back one level (a sheet, then the Settings category list, then the section
// column, then out of the Dashboard). Quick Access > Core's "All settings" opens it at Settings, "Health" at Health; the
// update notification at Updates; the Dashboard shortcut at Task manager (as before).
//
// Pure apart from the registry (index.tsx registers the opener and the panes that live there): tests/core343.test.mjs.

export const DASHBOARD_SECTIONS = ["settings", "updates", "plugins", "health", "apps", "switcher", "usage", "system"] as const;
export type DashboardSection = typeof DASHBOARD_SECTIONS[number];
// The Dashboard shortcut (Steam + X, also over a game) opens the open windows, as it always did.
export const DEFAULT_SECTION: DashboardSection = "switcher";
export const isDashboardSection = (value: unknown): value is DashboardSection => (DASHBOARD_SECTIONS as readonly unknown[]).includes(value);
// 3.4.15 (item 20, Vonn's decision): one settings menu, Steam Settings with Core's group. "settings" stays in the column as
// an entry, but it is a link: it opens Steam Settings > Core (the registered settings link) and the Dashboard never draws
// a Settings page. L1 / R1 step over it (PAGE_SECTIONS).
// 3.4.16 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): Updates, Plugins, Health and System moved to Steam Settings >
// Core as pages of their own; their entries (and every deep link: notices, Health fixes, "Open updates", the restart
// prompt, plugin links) open those pages. What is left on the Dashboard: Apps, Task manager and Usage.
export const LINK_SECTIONS: readonly DashboardSection[] = ["settings", "updates", "plugins", "health", "system"];
export const PAGE_SECTIONS: readonly DashboardSection[] = DASHBOARD_SECTIONS.filter(id => !LINK_SECTIONS.includes(id));
export const isLinkSection = (value: unknown) => (LINK_SECTIONS as readonly unknown[]).includes(value);

// The Settings categories, in order: every control the Quick Access accordions held lives in one of them, unchanged.
// 3.4.5: Notifications (Core's own, folded in from Playhub Notifications: CoreFoldSettings.tsx) before Look.
export const SETTINGS_CATEGORIES = ["sound", "display", "power", "controller", "voice", "home-assistant", "notifications", "look"] as const;
export type SettingsCategory = typeof SETTINGS_CATEGORIES[number];
export const isSettingsCategory = (value: unknown): value is SettingsCategory => (SETTINGS_CATEGORIES as readonly unknown[]).includes(value);

// Steam's gamepad buttons (GamepadButton in @decky/ui).
export const BUMPER_LEFT = 5, BUMPER_RIGHT = 6;

// L1 / R1: the section on the left / right, wrapping (the Dashboard always did). Anything else: none.
export function sectionForBumper(current: DashboardSection, button: unknown, sections: readonly DashboardSection[] = PAGE_SECTIONS): DashboardSection | undefined {
  if (button !== BUMPER_LEFT && button !== BUMPER_RIGHT) return undefined;
  const list = (sections.length ? sections : DASHBOARD_SECTIONS).filter(id => !isLinkSection(id));
  const at = Math.max(0, list.indexOf(current));
  return list[(at + (button === BUMPER_LEFT ? -1 : 1) + list.length) % list.length];
}

// B, one level at a time. `where`: what is open now. Answers what B does.
export type BackStep = "close-sheet" | "close-library" | "to-categories" | "to-sections" | "leave";
export function backStep(where: { sheet: boolean; library: boolean; inPane: boolean; inCategoryBody: boolean }): BackStep {
  if (where.sheet) return "close-sheet";
  if (where.library) return "close-library";
  if (where.inCategoryBody) return "to-categories";
  if (where.inPane) return "to-sections";
  return "leave";
}

// The section to open next time the Dashboard mounts (set by "All settings", "Health" and the update notice).
let requested: { section: DashboardSection; category?: SettingsCategory } | undefined;
const listeners = new Set<() => void>();
export function requestDashboardSection(section: unknown, category?: unknown) {
  if (!isDashboardSection(section) || isLinkSection(section)) return;
  requested = { section, ...(isSettingsCategory(category) ? { category } : {}) };
  for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } }
}
export function takeRequestedSection(): { section: DashboardSection; category?: SettingsCategory } | undefined {
  const value = requested;
  requested = undefined;
  return value;
}
// A Dashboard already on screen follows a new request (the update notice pressed while it is open).
export function subscribeSectionRequests(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

// ---- Registry: index.tsx owns the opener and the Quick Access parts the Settings and Health panes reuse ----

export type DashboardPanes = {
  // Every Quick Access setting, as categories (ControlCenter in its page view).
  // `category` "system": the general settings (stream mode, typing, update night, stores, Quick Access shortcuts, the
  // Gaming/Desktop mode), shown on the Dashboard's System page.
  // 3.4.8: "system-advanced" (System's Advanced row: typing, the controller reference, stores, Quick Access shortcuts, the
  // service controls) and "steam-updates" (Steam's update card and channel, on the Updates page).
  settings?: (props: { category: SettingsCategory | "system" | "system-advanced" | "steam-updates"; onCategory: (category: SettingsCategory) => void; locale: string }) => unknown;
  health?: (props: { locale: string }) => unknown;
};
let panes: DashboardPanes = {};
let opener: ((section: DashboardSection) => void) | undefined;
export function registerDashboardPanes(next: DashboardPanes) { panes = { ...panes, ...next }; return () => { panes = {}; }; }
export const dashboardPanes = () => panes;
export function registerDashboardOpener(open: (section: DashboardSection) => void) { opener = open; return () => { if (opener === open) opener = undefined; }; }
// Opens the Core Dashboard at `section` (and, for Settings, `category`). False when no opener is registered.
export function openDashboardAt(section: DashboardSection, category?: SettingsCategory): boolean {
  if (isLinkSection(section)) return openSettingsLink(section === "settings" ? category : section);
  requestDashboardSection(section, category);
  if (!opener) return false;
  try { opener(section); return true; } catch { return false; }
}

// The settings link (index.tsx registers coreSettingsMerge.ts openCoreSettings): Steam Settings > Core, at `category`.
let settingsLink: ((category?: string) => void) | undefined;
export function registerSettingsLink(open: (category?: string) => void) { settingsLink = open; return () => { if (settingsLink === open) settingsLink = undefined; }; }
// 3.4.16 (G8): the pages of Steam Settings > Core a link may name: a Settings category or a moved section.
export const SETTINGS_PAGES = ["updates", "plugins", "health", "system"] as const;
export const isSettingsPage = (value: unknown) => isSettingsCategory(value) || (SETTINGS_PAGES as readonly unknown[]).includes(value);
export function openSettingsLink(category?: unknown): boolean {
  if (!settingsLink) return false;
  try { settingsLink(isSettingsPage(category) ? String(category) : undefined); return true; } catch { return false; }
}

// ---- Words (Core's 12 languages) ----

export type HubCopy = Record<DashboardSection, string> & Record<SettingsCategory, string> & {
  about: string; version: string; credit: string; repair: string; restartPlugins: string; restartPluginsHint: string; categories: string;
};
const en: HubCopy = {
  settings: "Settings", updates: "Updates", plugins: "Plugins", health: "Health", apps: "Apps", switcher: "Task manager", usage: "Usage", system: "System",
  sound: "Sound", display: "Display & performance", power: "Power", controller: "Controller", voice: "Voice", "home-assistant": "Home Assistant", notifications: "Notifications", look: "Look",
  about: "About", version: "Version {version}", credit: "Core by Eternal. Based on Playhub by Andrea Sgarro (LoZazaMastro).",
  repair: "Core Repair", restartPlugins: "Restart Core's plugins", restartPluginsHint: "Reloads the plugins in Big Picture. Games and settings are not touched.",
  categories: "Categories",
};
const copy: Record<string, Partial<HubCopy>> = {
  en,
  it: { settings: "Impostazioni", updates: "Aggiornamenti", plugins: "Plugin", health: "Stato", apps: "App", switcher: "Gestione attività", usage: "Utilizzo", system: "Sistema",
    sound: "Audio", display: "Schermo e prestazioni", power: "Alimentazione", controller: "Controller", voice: "Voce", "home-assistant": "Home Assistant", notifications: "Notifiche", look: "Aspetto",
    about: "Informazioni", version: "Versione {version}", credit: "Core by Eternal. Basato su Playhub di Andrea Sgarro (LoZazaMastro).",
    repair: "Riparazione di Core", restartPlugins: "Riavvia i plugin di Core", restartPluginsHint: "Ricarica i plugin in Big Picture. Giochi e impostazioni restano come sono.", categories: "Categorie" },
  es: { settings: "Ajustes", updates: "Actualizaciones", plugins: "Plugins", health: "Estado", apps: "Apps", switcher: "Administrador de tareas", usage: "Uso", system: "Sistema",
    sound: "Sonido", display: "Pantalla y rendimiento", power: "Energía", controller: "Mando", voice: "Voz", "home-assistant": "Home Assistant", notifications: "Notificaciones", look: "Aspecto",
    about: "Acerca de", version: "Versión {version}", credit: "Core by Eternal. Basado en Playhub de Andrea Sgarro (LoZazaMastro).",
    repair: "Reparación de Core", restartPlugins: "Reiniciar los plugins de Core", restartPluginsHint: "Recarga los plugins en Big Picture. Los juegos y los ajustes no cambian.", categories: "Categorías" },
  fr: { settings: "Paramètres", updates: "Mises à jour", plugins: "Plugins", health: "État", apps: "Apps", switcher: "Gestionnaire des tâches", usage: "Utilisation", system: "Système",
    sound: "Son", display: "Affichage et performances", power: "Alimentation", controller: "Manette", voice: "Voix", "home-assistant": "Home Assistant", notifications: "Notifications", look: "Apparence",
    about: "À propos", version: "Version {version}", credit: "Core by Eternal. Basé sur Playhub d'Andrea Sgarro (LoZazaMastro).",
    repair: "Réparation de Core", restartPlugins: "Redémarrer les plugins de Core", restartPluginsHint: "Recharge les plugins dans Big Picture. Les jeux et les paramètres ne changent pas.", categories: "Catégories" },
  de: { settings: "Einstellungen", updates: "Updates", plugins: "Plugins", health: "Zustand", apps: "Apps", switcher: "Task-Manager", usage: "Auslastung", system: "System",
    sound: "Ton", display: "Anzeige & Leistung", power: "Energie", controller: "Controller", voice: "Sprache", "home-assistant": "Home Assistant", notifications: "Benachrichtigungen", look: "Aussehen",
    about: "Info", version: "Version {version}", credit: "Core by Eternal. Basiert auf Playhub von Andrea Sgarro (LoZazaMastro).",
    repair: "Core-Reparatur", restartPlugins: "Core-Plugins neu starten", restartPluginsHint: "Lädt die Plugins in Big Picture neu. Spiele und Einstellungen bleiben unverändert.", categories: "Kategorien" },
  pt: { settings: "Definições", updates: "Atualizações", plugins: "Plugins", health: "Estado", apps: "Apps", switcher: "Gestor de tarefas", usage: "Utilização", system: "Sistema",
    sound: "Som", display: "Ecrã e desempenho", power: "Energia", controller: "Comando", voice: "Voz", "home-assistant": "Home Assistant", notifications: "Notificações", look: "Aspeto",
    about: "Sobre", version: "Versão {version}", credit: "Core by Eternal. Baseado no Playhub de Andrea Sgarro (LoZazaMastro).",
    repair: "Reparação do Core", restartPlugins: "Reiniciar os plugins do Core", restartPluginsHint: "Recarrega os plugins no Big Picture. Jogos e definições não mudam.", categories: "Categorias" },
  uk: { settings: "Налаштування", updates: "Оновлення", plugins: "Плагіни", health: "Стан", apps: "Програми", switcher: "Диспетчер завдань", usage: "Навантаження", system: "Система",
    sound: "Звук", display: "Екран і продуктивність", power: "Живлення", controller: "Контролер", voice: "Голос", "home-assistant": "Home Assistant", notifications: "Сповіщення", look: "Вигляд",
    about: "Про Core", version: "Версія {version}", credit: "Core by Eternal. На основі Playhub від Andrea Sgarro (LoZazaMastro).",
    repair: "Відновлення Core", restartPlugins: "Перезапустити плагіни Core", restartPluginsHint: "Перезавантажує плагіни в Big Picture. Ігри й налаштування не змінюються.", categories: "Категорії" },
  ru: { settings: "Настройки", updates: "Обновления", plugins: "Плагины", health: "Состояние", apps: "Приложения", switcher: "Диспетчер задач", usage: "Нагрузка", system: "Система",
    sound: "Звук", display: "Экран и производительность", power: "Питание", controller: "Контроллер", voice: "Голос", "home-assistant": "Home Assistant", notifications: "Уведомления", look: "Внешний вид",
    about: "О Core", version: "Версия {version}", credit: "Core by Eternal. На основе Playhub от Andrea Sgarro (LoZazaMastro).",
    repair: "Восстановление Core", restartPlugins: "Перезапустить плагины Core", restartPluginsHint: "Перезагружает плагины в Big Picture. Игры и настройки не меняются.", categories: "Категории" },
  zh: { settings: "设置", updates: "更新", plugins: "插件", health: "状态", apps: "应用", switcher: "任务管理器", usage: "使用情况", system: "系统",
    sound: "声音", display: "显示与性能", power: "电源", controller: "控制器", voice: "语音", "home-assistant": "Home Assistant", notifications: "通知", look: "外观",
    about: "关于", version: "版本 {version}", credit: "Core by Eternal。基于 Andrea Sgarro (LoZazaMastro) 的 Playhub。",
    repair: "Core 修复", restartPlugins: "重新启动 Core 的插件", restartPluginsHint: "在大屏幕模式中重新加载插件。游戏和设置不受影响。", categories: "类别" },
  ja: { settings: "設定", updates: "アップデート", plugins: "プラグイン", health: "状態", apps: "アプリ", switcher: "タスクマネージャー", usage: "使用状況", system: "システム",
    sound: "サウンド", display: "ディスプレイとパフォーマンス", power: "電源", controller: "コントローラー", voice: "音声", "home-assistant": "Home Assistant", notifications: "通知", look: "外観",
    about: "情報", version: "バージョン {version}", credit: "Core by Eternal。Andrea Sgarro (LoZazaMastro) の Playhub をもとにしています。",
    repair: "Core の修復", restartPlugins: "Core のプラグインを再起動", restartPluginsHint: "Big Picture のプラグインを読み込み直します。ゲームと設定はそのままです。", categories: "カテゴリ" },
  ko: { settings: "설정", updates: "업데이트", plugins: "플러그인", health: "상태", apps: "앱", switcher: "작업 관리자", usage: "사용량", system: "시스템",
    sound: "사운드", display: "디스플레이 및 성능", power: "전원", controller: "컨트롤러", voice: "음성", "home-assistant": "Home Assistant", notifications: "알림", look: "모양",
    about: "정보", version: "버전 {version}", credit: "Core by Eternal. Andrea Sgarro(LoZazaMastro)의 Playhub 기반.",
    repair: "Core 복구", restartPlugins: "Core 플러그인 다시 시작", restartPluginsHint: "Big Picture의 플러그인을 다시 불러옵니다. 게임과 설정은 그대로입니다.", categories: "카테고리" },
  hi: { settings: "सेटिंग्स", updates: "अपडेट", plugins: "प्लगइन", health: "स्थिति", apps: "ऐप्स", switcher: "टास्क मैनेजर", usage: "उपयोग", system: "सिस्टम",
    sound: "ध्वनि", display: "डिस्प्ले और प्रदर्शन", power: "पावर", controller: "कंट्रोलर", voice: "आवाज़", "home-assistant": "Home Assistant", notifications: "सूचनाएँ", look: "रूप",
    about: "परिचय", version: "संस्करण {version}", credit: "Core by Eternal. Andrea Sgarro (LoZazaMastro) के Playhub पर आधारित।",
    repair: "Core मरम्मत", restartPlugins: "Core के प्लगइन फिर से शुरू करें", restartPluginsHint: "Big Picture में प्लगइन फिर से लोड करता है। गेम और सेटिंग्स नहीं बदलतीं।", categories: "श्रेणियाँ" },
};
export const hubLanguages = Object.keys(copy);

// 3.4.3 (E5): Settings > System's Updates line as one sentence: where Steam stands, then where Core keeps it.
// 3.4.16 (G8): Updates is a page of Steam Settings > Core now.
const steamWhere: Record<string, string> = {
  en: "Core looks after Steam's updates: Settings › Core › Updates.",
  it: "Core gestisce gli aggiornamenti di Steam: Impostazioni › Core › Aggiornamenti.",
  es: "Core se encarga de las actualizaciones de Steam: Ajustes › Core › Actualizaciones.",
  fr: "Core s'occupe des mises à jour de Steam : Paramètres › Core › Mises à jour.",
  de: "Core kümmert sich um die Steam-Updates: Einstellungen › Core › Updates.",
  pt: "O Core trata das atualizações do Steam: Definições › Core › Atualizações.",
  uk: "Core стежить за оновленнями Steam: Налаштування › Core › Оновлення.",
  ru: "Core следит за обновлениями Steam: Настройки › Core › Обновления.",
  zh: "Core 负责 Steam 的更新：设置 › Core › 更新。",
  ja: "Steam のアップデートは Core が管理します：設定 › Core › アップデート。",
  ko: "Steam 업데이트는 Core가 관리합니다: 설정 › Core › 업데이트.",
  hi: "Steam के अपडेट Core सँभालता है: सेटिंग्स › Core › अपडेट।",
};
export function settingsUpdateSentence(locale: string, line: string): string {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const where = steamWhere[language === "ua" ? "uk" : language] ?? steamWhere.en;
  const first = String(line ?? "").trim();
  return first ? `${/[.!?。।]$/.test(first) ? first : first + "."} ${where}` : "";
}
export function hubCopy(locale: string): HubCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return { ...en, ...(copy[language === "ua" ? "uk" : language] ?? {}) } as HubCopy;
}
