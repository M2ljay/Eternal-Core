// Eternal Core 3.4.3 (docs/eternal/CORE-UI.md, "The Core Dashboard: one system hub") made the Core Dashboard Core's one
// full-screen system hub. 3.4.15-3.4.17 (QUEUE-3.4.15 item 20 and G8, Vonn: retire the Core Dashboard) moved every part of
// it to a home of its own, and the Dashboard is gone:
//
//   settings, updates, plugins, health, system, switcher (Task manager): pages of Steam Settings > Core
//   apps: a Home tab beside Favorites and Achievements (coreApps.tsx)
//   usage: a pane of Quick Access > Core (CoreUsage.tsx)
//
// What stays here: the names of those places (a "section", as every link in Core still calls them), the one opener every
// link goes through (openDashboardAt: update notices, Health's fixes, "Open updates", plugin links, the UI Tour), the
// panes index.tsx registers for Steam Settings, and the words. The old /playhub-dashboard route redirects to Steam
// Settings > Core for one release (index.tsx). Pure apart from the registry: tests/core343.test.mjs, core3417.test.mjs.

export const DASHBOARD_SECTIONS = ["settings", "updates", "plugins", "health", "apps", "switcher", "usage", "system"] as const;
export type DashboardSection = typeof DASHBOARD_SECTIONS[number];
export const isDashboardSection = (value: unknown): value is DashboardSection => (DASHBOARD_SECTIONS as readonly unknown[]).includes(value);
// The sections that are pages of Steam Settings > Core, and the page each opens (Task manager's page is "task-manager").
export const LINK_SECTIONS: readonly DashboardSection[] = ["settings", "updates", "plugins", "health", "switcher", "system"];
export const isLinkSection = (value: unknown) => (LINK_SECTIONS as readonly unknown[]).includes(value);
export const settingsPageFor = (section: DashboardSection, category?: string) =>
  section === "settings" ? category : section === "switcher" ? "task-manager" : section;

// The Settings categories, in order: every control the Quick Access accordions held lives in one of them, unchanged.
// 3.4.5: Notifications (Core's own, folded in from Playhub Notifications: CoreFoldSettings.tsx) before Look.
export const SETTINGS_CATEGORIES = ["sound", "display", "power", "controller", "voice", "home-assistant", "notifications", "look"] as const;
export type SettingsCategory = typeof SETTINGS_CATEGORIES[number];
export const isSettingsCategory = (value: unknown): value is SettingsCategory => (SETTINGS_CATEGORIES as readonly unknown[]).includes(value);

// ---- Registry: index.tsx registers the settings link, the other homes' openers and the panes Steam Settings reuses ----

export type DashboardPanes = {
  // Every Quick Access setting, as categories (ControlCenter in its page view).
  // `category` "system": the general settings (stream mode, typing, update night, stores, Quick Access shortcuts, the
  // Gaming/Desktop mode), on Steam Settings > Core > Startup & streaming.
  // 3.4.8: "system-advanced" (its Advanced row) and "steam-updates" (Steam's update card and channel, on Updates).
  settings?: (props: { category: SettingsCategory | "system" | "system-advanced" | "steam-updates" | "streaming"; onCategory: (category: SettingsCategory) => void; locale: string }) => unknown;
  health?: (props: { locale: string }) => unknown;
};
let panes: DashboardPanes = {};
export function registerDashboardPanes(next: DashboardPanes) { panes = { ...panes, ...next }; return () => { panes = {}; }; }
export const dashboardPanes = () => panes;

// 3.4.17: Apps (Home's Apps tab) and Usage (Quick Access > Core's Usage pane) are opened by what index.tsx registers.
type Opener = () => void;
const openers: Partial<Record<"apps" | "usage", Opener>> = {};
export function registerSectionOpener(section: "apps" | "usage", open: Opener) { openers[section] = open; return () => { if (openers[section] === open) delete openers[section]; }; }
// Opens `section` (and, for Settings, `category`) in its home. False when nothing can open it now.
export function openDashboardAt(section: DashboardSection, category?: SettingsCategory): boolean {
  if (isLinkSection(section)) return openSettingsLink(settingsPageFor(section, category));
  const open = openers[section as "apps" | "usage"];
  if (!open) return false;
  try { open(); return true; } catch { return false; }
}

// The settings link (index.tsx registers coreSettingsMerge.ts openCoreSettings): Steam Settings > Core, at `category`.
let settingsLink: ((category?: string) => void) | undefined;
export function registerSettingsLink(open: (category?: string) => void) { settingsLink = open; return () => { if (settingsLink === open) settingsLink = undefined; }; }
// The pages of Steam Settings > Core a link may name: a Settings category or a section page (3.4.16; Task manager 3.4.17).
// 3.4.20 (X1): Streaming joins Core's pages; "updates", "system" and "task-manager" stay names a link may use (they open
// Steam's System page, Streaming and Health: coreSettingsMergeModel.ts).
// 3.5.1 (tour: Backup never reached): Backup joins the pages Core can be opened at.
export const SETTINGS_PAGES = ["updates", "plugins", "health", "system", "task-manager", "streaming", "backup"] as const;
export const isSettingsPage = (value: unknown) => isSettingsCategory(value) || (SETTINGS_PAGES as readonly unknown[]).includes(value);
// 3.4.19 (W3): whether Steam Settings shows a category's page (coreSettingsMerge.tsx settingsPageShown, registered by
// index.tsx beside the link, so the UI Tour can ask without importing the merge).
let settingsShown: ((category: string) => boolean) | undefined;
export function registerSettingsPageShown(shown: (category: string) => boolean) { settingsShown = shown; return () => { if (settingsShown === shown) settingsShown = undefined; }; }
export function settingsPageShownLink(category: string): boolean {
  try { return settingsShown?.(category) === true; } catch { return false; }
}
// 3.4.26 (AN1, AO 3): a link may ask Health to open at one of its sub-pages (Home > Apps' Task manager tile asks for
// "tasks"): taken once by the Health page when it mounts, then forgotten.
let healthSubPage: string | undefined;
export function requestHealthSubPage(page: string) { healthSubPage = page; }
export function takeHealthSubPage(): string | undefined { const page = healthSubPage; healthSubPage = undefined; return page; }
export function openSettingsLink(category?: unknown): boolean {
  if (!settingsLink) return false;
  try { settingsLink(isSettingsPage(category) ? String(category) : undefined); return true; } catch { return false; }
}

// ---- Words (Core's 12 languages) ----

export type HubCopy = Record<DashboardSection, string> & Record<SettingsCategory, string> & {
  about: string; version: string; credit: string; repair: string; restartPlugins: string; restartPluginsHint: string; categories: string;
  // 3.4.17 (tour 3.4.16 U2: two "System" rows in Steam Settings): the title of Core's System page there.
  systemPage: string;
};
const en: HubCopy = {
  settings: "Settings", updates: "Updates", plugins: "Plugins", health: "Health", apps: "Apps", switcher: "Task manager", usage: "Usage", system: "System",
  sound: "Sound", display: "Display & performance", power: "Power", controller: "Controller", voice: "Voice", "home-assistant": "Home Assistant", notifications: "Notifications", look: "Look",
  about: "About", version: "Version {version}", credit: "Core by Eternal. Based on Playhub by Andrea Sgarro (LoZazaMastro).",
  repair: "Core Repair", restartPlugins: "Restart Core's plugins", restartPluginsHint: "Reloads the plugins in Big Picture. Games and settings are not touched.",
  categories: "Categories", systemPage: "Startup & streaming",
};
const copy: Record<string, Partial<HubCopy>> = {
  en,
  it: { settings: "Impostazioni", updates: "Aggiornamenti", plugins: "Plugin", health: "Stato", apps: "App", switcher: "Gestione attività", usage: "Utilizzo", system: "Sistema",
    sound: "Audio", display: "Schermo e prestazioni", power: "Alimentazione", controller: "Controller", voice: "Voce", "home-assistant": "Home Assistant", notifications: "Notifiche", look: "Aspetto",
    about: "Informazioni", version: "Versione {version}", credit: "Core by Eternal. Basato su Playhub di Andrea Sgarro (LoZazaMastro).",
    repair: "Riparazione di Core", restartPlugins: "Riavvia i plugin di Core", restartPluginsHint: "Ricarica i plugin in Big Picture. Giochi e impostazioni restano come sono.", categories: "Categorie", systemPage: "Avvio e streaming" },
  es: { settings: "Ajustes", updates: "Actualizaciones", plugins: "Plugins", health: "Estado", apps: "Apps", switcher: "Administrador de tareas", usage: "Uso", system: "Sistema",
    sound: "Sonido", display: "Pantalla y rendimiento", power: "Energía", controller: "Mando", voice: "Voz", "home-assistant": "Home Assistant", notifications: "Notificaciones", look: "Aspecto",
    about: "Acerca de", version: "Versión {version}", credit: "Core by Eternal. Basado en Playhub de Andrea Sgarro (LoZazaMastro).",
    repair: "Reparación de Core", restartPlugins: "Reiniciar los plugins de Core", restartPluginsHint: "Recarga los plugins en Big Picture. Los juegos y los ajustes no cambian.", categories: "Categorías", systemPage: "Inicio y streaming" },
  fr: { settings: "Paramètres", updates: "Mises à jour", plugins: "Plugins", health: "État", apps: "Apps", switcher: "Gestionnaire des tâches", usage: "Utilisation", system: "Système",
    sound: "Son", display: "Affichage et performances", power: "Alimentation", controller: "Manette", voice: "Voix", "home-assistant": "Home Assistant", notifications: "Notifications", look: "Apparence",
    about: "À propos", version: "Version {version}", credit: "Core by Eternal. Basé sur Playhub d'Andrea Sgarro (LoZazaMastro).",
    repair: "Réparation de Core", restartPlugins: "Redémarrer les plugins de Core", restartPluginsHint: "Recharge les plugins dans Big Picture. Les jeux et les paramètres ne changent pas.", categories: "Catégories", systemPage: "Démarrage et streaming" },
  de: { settings: "Einstellungen", updates: "Updates", plugins: "Plugins", health: "Zustand", apps: "Apps", switcher: "Task-Manager", usage: "Auslastung", system: "System",
    sound: "Ton", display: "Anzeige & Leistung", power: "Energie", controller: "Controller", voice: "Sprache", "home-assistant": "Home Assistant", notifications: "Benachrichtigungen", look: "Aussehen",
    about: "Info", version: "Version {version}", credit: "Core by Eternal. Basiert auf Playhub von Andrea Sgarro (LoZazaMastro).",
    repair: "Core-Reparatur", restartPlugins: "Core-Plugins neu starten", restartPluginsHint: "Lädt die Plugins in Big Picture neu. Spiele und Einstellungen bleiben unverändert.", categories: "Kategorien", systemPage: "Start & Streaming" },
  pt: { settings: "Definições", updates: "Atualizações", plugins: "Plugins", health: "Estado", apps: "Apps", switcher: "Gestor de tarefas", usage: "Utilização", system: "Sistema",
    sound: "Som", display: "Ecrã e desempenho", power: "Energia", controller: "Comando", voice: "Voz", "home-assistant": "Home Assistant", notifications: "Notificações", look: "Aspeto",
    about: "Sobre", version: "Versão {version}", credit: "Core by Eternal. Baseado no Playhub de Andrea Sgarro (LoZazaMastro).",
    repair: "Reparação do Core", restartPlugins: "Reiniciar os plugins do Core", restartPluginsHint: "Recarrega os plugins no Big Picture. Jogos e definições não mudam.", categories: "Categorias", systemPage: "Arranque e streaming" },
  uk: { settings: "Налаштування", updates: "Оновлення", plugins: "Плагіни", health: "Стан", apps: "Програми", switcher: "Диспетчер завдань", usage: "Навантаження", system: "Система",
    sound: "Звук", display: "Екран і продуктивність", power: "Живлення", controller: "Контролер", voice: "Голос", "home-assistant": "Home Assistant", notifications: "Сповіщення", look: "Вигляд",
    about: "Про Core", version: "Версія {version}", credit: "Core by Eternal. На основі Playhub від Andrea Sgarro (LoZazaMastro).",
    repair: "Відновлення Core", restartPlugins: "Перезапустити плагіни Core", restartPluginsHint: "Перезавантажує плагіни в Big Picture. Ігри й налаштування не змінюються.", categories: "Категорії", systemPage: "Запуск і трансляція" },
  ru: { settings: "Настройки", updates: "Обновления", plugins: "Плагины", health: "Состояние", apps: "Приложения", switcher: "Диспетчер задач", usage: "Нагрузка", system: "Система",
    sound: "Звук", display: "Экран и производительность", power: "Питание", controller: "Контроллер", voice: "Голос", "home-assistant": "Home Assistant", notifications: "Уведомления", look: "Внешний вид",
    about: "О Core", version: "Версия {version}", credit: "Core by Eternal. На основе Playhub от Andrea Sgarro (LoZazaMastro).",
    repair: "Восстановление Core", restartPlugins: "Перезапустить плагины Core", restartPluginsHint: "Перезагружает плагины в Big Picture. Игры и настройки не меняются.", categories: "Категории", systemPage: "Запуск и трансляция" },
  zh: { settings: "设置", updates: "更新", plugins: "插件", health: "状态", apps: "应用", switcher: "任务管理器", usage: "使用情况", system: "系统",
    sound: "声音", display: "显示与性能", power: "电源", controller: "控制器", voice: "语音", "home-assistant": "Home Assistant", notifications: "通知", look: "外观",
    about: "关于", version: "版本 {version}", credit: "Core by Eternal。基于 Andrea Sgarro (LoZazaMastro) 的 Playhub。",
    repair: "Core 修复", restartPlugins: "重新启动 Core 的插件", restartPluginsHint: "在大屏幕模式中重新加载插件。游戏和设置不受影响。", categories: "类别", systemPage: "启动与串流" },
  ja: { settings: "設定", updates: "アップデート", plugins: "プラグイン", health: "状態", apps: "アプリ", switcher: "タスクマネージャー", usage: "使用状況", system: "システム",
    sound: "サウンド", display: "ディスプレイとパフォーマンス", power: "電源", controller: "コントローラー", voice: "音声", "home-assistant": "Home Assistant", notifications: "通知", look: "外観",
    about: "情報", version: "バージョン {version}", credit: "Core by Eternal。Andrea Sgarro (LoZazaMastro) の Playhub をもとにしています。",
    repair: "Core の修復", restartPlugins: "Core のプラグインを再起動", restartPluginsHint: "Big Picture のプラグインを読み込み直します。ゲームと設定はそのままです。", categories: "カテゴリ", systemPage: "起動とストリーミング" },
  ko: { settings: "설정", updates: "업데이트", plugins: "플러그인", health: "상태", apps: "앱", switcher: "작업 관리자", usage: "사용량", system: "시스템",
    sound: "사운드", display: "디스플레이 및 성능", power: "전원", controller: "컨트롤러", voice: "음성", "home-assistant": "Home Assistant", notifications: "알림", look: "모양",
    about: "정보", version: "버전 {version}", credit: "Core by Eternal. Andrea Sgarro(LoZazaMastro)의 Playhub 기반.",
    repair: "Core 복구", restartPlugins: "Core 플러그인 다시 시작", restartPluginsHint: "Big Picture의 플러그인을 다시 불러옵니다. 게임과 설정은 그대로입니다.", categories: "카테고리", systemPage: "시작 및 스트리밍" },
  hi: { settings: "सेटिंग्स", updates: "अपडेट", plugins: "प्लगइन", health: "स्थिति", apps: "ऐप्स", switcher: "टास्क मैनेजर", usage: "उपयोग", system: "सिस्टम",
    sound: "ध्वनि", display: "डिस्प्ले और प्रदर्शन", power: "पावर", controller: "कंट्रोलर", voice: "आवाज़", "home-assistant": "Home Assistant", notifications: "सूचनाएँ", look: "रूप",
    about: "परिचय", version: "संस्करण {version}", credit: "Core by Eternal. Andrea Sgarro (LoZazaMastro) के Playhub पर आधारित।",
    repair: "Core मरम्मत", restartPlugins: "Core के प्लगइन फिर से शुरू करें", restartPluginsHint: "Big Picture में प्लगइन फिर से लोड करता है। गेम और सेटिंग्स नहीं बदलतीं।", categories: "श्रेणियाँ", systemPage: "स्टार्टअप और स्ट्रीमिंग" },
};
export const hubLanguages = Object.keys(copy);

// 3.4.3 (E5): Settings > System's Updates line as one sentence: where Steam stands, then where Core keeps it.
// 3.4.16 (G8): Updates is a page of Steam Settings > Core now.
// 3.4.20 (X18): Core's updates (Steam's included, as Core holds them) sit at the top of this same System page, under
// Updates & About.
const steamWhere: Record<string, string> = {
  en: "Core looks after Steam's updates: Updates & About, at the top of this page.",
  it: "Core gestisce gli aggiornamenti di Steam: Aggiornamenti e informazioni, in cima a questa pagina.",
  es: "Core se encarga de las actualizaciones de Steam: Actualizaciones e información, arriba en esta página.",
  fr: "Core s'occupe des mises à jour de Steam : Mises à jour et à propos, en haut de cette page.",
  de: "Core kümmert sich um die Steam-Updates: Updates & Info, oben auf dieser Seite.",
  pt: "O Core trata das atualizações do Steam: Atualizações e sobre, no topo desta página.",
  uk: "Core стежить за оновленнями Steam: Оновлення та відомості, угорі цієї сторінки.",
  ru: "Core следит за обновлениями Steam: Обновления и сведения, вверху этой страницы.",
  zh: "Core 负责 Steam 的更新：见本页顶部的“更新与关于”。",
  ja: "Steam のアップデートは Core が管理します：このページ上部の「アップデートと情報」。",
  ko: "Steam 업데이트는 Core가 관리합니다: 이 페이지 위쪽의 업데이트 및 정보.",
  hi: "Steam के अपडेट Core सँभालता है: इसी पेज के ऊपर अपडेट और परिचय में।",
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
