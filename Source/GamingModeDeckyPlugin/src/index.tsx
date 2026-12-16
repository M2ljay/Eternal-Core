// 3.5.2 (speed): first, so the load cost (coreLoadCost.ts) counts from the moment Steam starts evaluating Core.
import { LOADED_AT } from "./coreLoadClock";
import { readOwnedGameApp, resolveOwnedGameApp } from "./steamOwnedLaunchDispatcher";
import { installCirclesScreensaver } from "./circlesScreensaver";
import { installCoreBoot, type BootCue } from "./coreBoot";
import { installCoreSteamMenu } from "./coreSteamMenu";
// 3.5.1 (Mark V, docs/eternal/PLUGIN-KIT.md): Eternal's plugin kit for the companion plugins (window.__eternalKit, v1).
import { installEternalKit, installEternalKit2 } from "./eternalKitBridge";
// 3.5.5 (Mark V milestone 2, docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check and the Steam beta check.
import { installUpdateCheck, installSteamLab } from "./Core3505Foundations";
import { watchOverlayLsfg } from "./coreQuickOverlay";
import { installHdrPalette } from "./core3507HdrRuntime";
import { TranslationControllerToggle } from "./TranslationControllerToggle";
import { pollStatus } from "./statusPoll";
import { agentAvailability } from "./agentAvailability";
import { optionalAgentCopy } from "./optionalAgentLocale";
import { disposeDisplayConfirmation } from "./quickSettings";
import { initializeQamPreferences } from "./QamSettings";
import { installHomeNews, notifyHomeNewsLanguageChanged } from "./HomeNews";
import { definePlugin, routerHook, toaster, DFL, SP_REACT as React } from "./decky";
import { startRestartPrompt } from "./CoreRestartPrompt";
import { CORE } from "./corePalette";
import { acknowledgeSteamModeCommand, confirmBigPictureForeground, consumeOpenRequest, logToAgent, readEnvironment, readSettings, writeSettings, API_BASE, requestDashboardSteamFocus } from "./api";
import { createSteamKeyFocusReset, createSteamNavigationRecovery, createSteamNavigationWakeup, createSteamOverlayReturnScope, focusReturnedSteamGameAction, hasVisibleSteamNavigationFocus, isConfirmedSteamIdle, isSteamNavigationReturnApp, navigateReturnedSteamGame, recoverSteamNavigation, releaseExitedSteamOverlay, type SteamOverlayScope, type SteamReturnOverlayWindow } from "./steamNavigationReturn";
import { activeSteamController, createSteamReturnControllerLayout } from "./steamReturnControllerLayout";
import { installVirtualControllerName } from "./virtualControllerName";
import { observeSteamOverlayFocus } from "./steamFocusEvents";
import { installSteamModeCommands } from "./steamModeCommands";
import { matchesOverlayApp } from "./dashboardOverlay";
import { DASHBOARD_ROUTE, DashboardRedirect } from "./coreDashboardRedirect";
import { requestQuickPane } from "./coreQuickPanel";
import { APPS_ID, homeTabModel, rememberPageTab } from "./coreHomeTabs";
import { setHomePage } from "./coreHomePages";
import { currentCoreQamTabId, deckyTabFilterState, PLUGINS_TAB_REMOVED } from "./deckyNativeTabPreference";
import { setPluginsTabRetired } from "./deckyHostStandalone";
import { isDeckyTabProjectionDisabled } from "./deckyHostProjection";
import { configureNavigationHaptics, installNavigationHaptics, getNavigationHapticsConfig, getNavigationHapticsRevision, subscribeNavigationHaptics } from "./navigationHaptics";
import { core3420Copy } from "./core3420Locale";
import { installPowerMenuPatch, setPowerBackdrop } from "./powerMenuPatch";
import { CoreStars } from "./CoreStars";
import { bigPictureDoc, stopCoreSleep, triggerCoreSleep } from "./coreSleepPlayer";
import { sleepRoute, wakeToastGoesHome, WAKE_BEATS_MS } from "./core3503Living"; // 3.5.3 (Living room)
import { HomePane, HomeRailIcon, HomeSettings3504, HomeTitle } from "./CoreHome3504"; // 3.5.4 (the Home pane)
import { HOME_TAB_ID } from "./core3504Home";
import { initPlayhubQam } from "./qam";
import { PlayhubQamToggle } from "./PlayhubQamToggle";
import { getPlayhubDiscoverCopy, getModeQuestion } from "./qamLocale";
import { PluginStorePage, PLUGIN_STORE_ROUTE } from "./PluginStorePage";
import { preloadPluginStoreCatalog } from "./pluginStoreData";
import { PlayhubIcon } from "./PlayhubIcon";
import { TbShoppingBag } from "react-icons/tb";
import { ControlCenter } from "./ControlCenter";
import { GameFrameTiming } from "./GameFrameTiming";
import { steamAppId } from "./controlledQamFocus";
import { PluginStoreIntro } from "./PluginStoreIntro";
import { initDeckyHost } from "./deckyHost";
import { call as controlCall } from "./controlBackend";
import { installCoreFold, showCoreToast } from "./coreFoldRuntime";
import { installRaToasts, romGameRunning } from "./coreRaToasts"; // 3.5.1 (Mark V)
import { installLocalAchievements } from "./Core3504AchieveUi"; // 3.5.4 (console achievements)
import { collectorBridge } from "./coreAchievements";
import { installPlayhubOnboarding, refreshOnboardingLocale } from "./onboardingIntegration";
import { installQuickSettings } from "./quickSettings";
import { installDeckyIpcRecovery, type IpcFailure } from "./deckyIpcRecovery";
import { installControlledQamFocus } from "./controlledQamIntegration";
import { createSteamConfiguratorReturn, type SteamConfiguratorReturn } from "./steamConfiguratorReturn";
import { installLivePerformance } from "./quickSettings/livePerformanceRuntime";
import { frameToastDue, frameWords, parseFrameAccess } from "./core3504";
import { coreOverlayDriver } from "./core3503Perf";
import { kitToast } from "./eternalKit";
const FRAME_TOAST_KEY = "core.frameCounter.toast.v1";
import { installUpdateNotice, itemList, parseCoreUpdate, settleForks, type WaitingItem } from "./coreUpdates";
import { readInstalledPlugins } from "./pluginStoreDecky";
import { coreUpdatesCopy, fillCopy } from "./coreUpdatesLocale";
import { parseForkRows } from "./forkUpdates";
import { hubCopy, openDashboardAt, openSettingsLink, registerDashboardPanes, requestHealthSubPage, registerSectionOpener, registerSettingsLink, registerSettingsPageShown, settingsUpdateSentence } from "./dashboardSections";
import { installCoreHeartbeat, ensureCoreRepairTile, heartbeatToast, type CoreRepairShortcut } from "./coreHealth";
import { installAutoCompleted, isComplete, progressFrom, recentGames, settingsFrom, type CompletedOutcome, type CompletedSettings } from "./autoCompleted";
import { findModule, findExport, findClassModule, steamClientKind } from "./steamModules";
import { UpdateNightCard } from "./UpdateNightCard";
import { SteamUpdateCard, steamUpdateCopy, steamUpdateLine, type SteamUpdateState } from "./SteamUpdateCard";
import { setCoreUpdateLine, setSteamSettingsSelectorRewriter } from "./coreSteamSettingsGuard";
import { checkedClassSelectors } from "./classSelectors";
import { installToastFilter } from "./coreToastFilter";
import { installGuidesWalkthrough, installWalkthroughMenu } from "./coreGuides";
import { installDownloadsHub } from "./coreDownloadsHub3426";
import { installDownloadsLayer } from "./CoreDownloads3426";
import { installSettingsMerge, openCoreSettings, settingsMergeStatus, settingsPageShown } from "./coreSettingsMerge";
import { doNotDisturb } from "./coreDoNotDisturb";
import { SteamChannelCard } from "./SteamChannelCard";
import { HealthSection } from "./HealthSection";
import { VoiceSection } from "./VoiceSection";
import { StreamSection } from "./StreamSection";
import { installSteamStreamWatch } from "./streamMode";
import { installGameExitWatch } from "./gameExit";
import { ControlsSection } from "./ControlsSection";
import { createSwipeTyping, keyboardLookups, vaporTypeInstalled, type TypingBackendState } from "./swipeTyping";
import { SwipeTypingSection, setSwipeTypingRuntime } from "./SwipeTypingSection";
import { AutomationsSection } from "./AutomationsSection";
import { installLocalInputWatch } from "./localInput";
import { keyboardBase } from "./keyboardBase";
import { JarvisMark, JarvisOrbIcon, JarvisPage, JarvisSection, JarvisTab, JarvisTitleKicker, JARVIS_ROUTE, jarvisRuntime, setJarvisPresence, setJarvisRuntime } from "./JarvisSection";
import { coreQamHeader, QAM_TITLE_SLOT_ATTRIBUTE } from "./coreQamHeader";
import { BrandWordmark, SmallFamilyMark } from "./coreMarks";
import { createPresence, jarvisMenuStore, orbState, toggleJarvisTab, JARVIS_TAB_ID } from "./jarvisPresence";
import { toggleCoreMenu } from "./coreMenuKey";
import { jarvisRelease } from "./jarvisCombos";
import { installCoreUi, popupDocuments, steamUiDocuments, CORE_UI_CLASS_MAPS_KEY } from "./coreUi";
import { mainPath } from "./coreConfiguratorReturn";
import { watchLibraryFilters } from "./coreLibraryFilters3426";
import { coverlessNameElement, learnCoverlessName } from "./coreLearnedClasses";
import { installSearchPage } from "./coreSearchPage";
import { installCoreGamePage } from "./coreGamePage";
import { CoreCollectionPage } from "./coreCollectionPage";
import { CORE_COLLECTION_ROUTE } from "./coreConsoles";
// 3.5.7 (Mark V resilience): Core's own pages and tabs land on Core's recovery screen, never Steam's raw error page.
import { withCoreRecovery } from "./CoreRecovery";
import { coreNote, coreNotes } from "./coreNotes";
import { installConfiguratorReturn } from "./coreConfiguratorReturn";
import { installAvatarRing } from "./coreAvatarRing";
import { sharedDownloadSource } from "./coreDownloadSource3426"; // 3.4.26 (AE5/AC7)
import { installMotion3425Events, setNovaProgress3425 } from "./coreMotion3425"; // 3.4.25 (AE1, AE3, AE5, AE7)
import { installCoreCapture, captureCopy, playShutter } from "./coreCapture3426"; // 3.4.26 (AR1)
import { foldState as captureFoldState } from "./coreFoldState"; // 3.4.26 (AR1)
import { installCoverEdgeGuard } from "./coreCoverEdge";
import { installSettleGuard } from "./coreSettleGuard";
import { setLibraryStripTitle } from "./coreLibraryStrip";
import { STEAM_MENU_ITEMS_KEY } from "./steamMenuRegistry";
import { humanToastBody } from "./coreToasts";
// 3.5.5: plain-English error toasts with Ask Jarvis, and Search everything on Steam's Search page.
import { installErrorToasts, reportError, rewritePluginToast } from "./core3505ErrorsRuntime";
import { toastText } from "./coreToastFilter";
import { installSearchEverythingPage } from "./CoreSearch3505";
import { CORE_UI_STYLE_ID, targetSelectors } from "./coreUiStyles";
import { createSnapshotProbe, setCoreUiSnapshotControl, withExtraDocs } from "./coreUiSnapshot";
import { createLegacyThemeGuard, cssLoaderName } from "./coreCssLoader";
import { coreUiSetting, storeThemeSetting } from "./coreUiSetting";
import { installUiSounds } from "./core3505SoundsRuntime"; // 3.5.5 (UI sounds)
import { installStoreThemeSync } from "./coreStoreTheme";
import { coreQamCopy } from "./coreQamLocale";
import { createIconStore, createLibraryDecorator } from "./coreLibraryIcons";
import { corePluginGlyph } from "./corePluginLogos";
import { setQamPluginIconFallback } from "./qamLayoutRuntime";
import { setCoreHomeIcons } from "./coreHome";
import { setAchievementProgressSource } from "./CoreAchievementsTab";
import { setGameMenuDocuments, setGameMenuWords } from "./coreGameMenu";
import { coreHomeCopy } from "./coreHomeLocale";
import { CoreRailIcon, CoreUiSection } from "./CoreUiSection";
import { installUiTourRecovery } from "./CoreUiTourPanel";
import { installCoreCheck } from "./CoreCheckPanel";
import { installToastPosition, toastPositionSetting, TOAST_POSITION_READY, DEFAULT_TOAST_POSITION } from "./coreToastPosition";
import { onboardingBrowserViewOwners, setOnboardingSelectorRewriter } from "./onboardingAnchors";
import { createJarvisRuntime, type ListenMode } from "./jarvisRuntime";
import { installJarvisCombos, type ComboKind } from "./jarvisCombos";
import { installMenuInput, menuInputSetting } from "./coreMenuInput";
import { installNavRestore } from "./coreNavRestore";
import { loadStep, markFactoryStart, markReady, markSettled } from "./coreLoadCost";
import { createDeferredStart, ensureOnRoutes } from "./coreDeferredStart";
import { EXIT_CHOSEN_KEY_3508 } from "./core3508"; // 3.5.8 (the SoulCalibur III freeze)

const { useState, useEffect, useMemo } = React;
let hapticSettingsWrite = Promise.resolve();
function saveHapticSettings(changes: Parameters<typeof writeSettings>[0]) {
  hapticSettingsWrite = hapticSettingsWrite.catch(() => {}).then(async () => { await writeSettings(changes); });
}
// 3.5.2 (4K icons): the CORE BY ETERNAL lockup as the brand master's own SVG (coreMarkArt.ts), sharp at any scale; it was a
// 500 px PNG of the Mark IV ring.
const playhubWordmarkImage = <BrandWordmark name="coreByEternal" height={32} label="Core" style={{ display: "block", maxWidth: "100%" }} />;
// Core UI: no logo in Quick Access (the ring mark lives in the Steam menu only); the plain name instead. Core UI off
// brings the wordmark back.
const noSubscribe = () => () => {};
const alwaysOff = () => false;
// Steam's Quick Access title: 22 px, bold, left (quickaccess Title; coreUiStyles.ts qam-title gives Decky's tabs the same).
// 3.4.18 (V22: Jarvis's title grey beside Core's white): one header style for Core's panels (Core, Jarvis), white and
// fully opaque, the same as Steam's titles under Core (coreUiStyles.ts qam-title).
const CORE_QAM_TITLE_STYLE = { fontSize: 22, fontWeight: 700, textAlign: "left", display: "flex", alignItems: "center", lineHeight: 1.2, color: "#FFFFFF", opacity: 1 } as const;
function CoreTitle() {
  const on = React.useSyncExternalStore(coreUiSetting?.subscribe ?? noSubscribe, coreUiSetting?.get ?? alwaysOff, coreUiSetting?.get ?? alwaysOff);
  // 3.3.11 (the QAMCore board): the Core ring, then "Core".
  // 3.4.9 (N8, 3.4.8 tour 52: Steam's title showed the emblem and "Core" above Core's own header row, which said "Core"
  // again): the panel's one title is this plain name, in Steam's title style like every other tab (no logo, no size of
  // its own); the header row below holds only the Settings and Power icons and the alert count.
  // 3.5 (3.4.9 tour 52 vs 53/47: "Core" smaller than Jarvis's and the plugins' titles): Core's own tab draws its title
  // outside Steam's Title element, so it takes Steam's title size and weight itself (CORE_QAM_TITLE_STYLE, Jarvis's too).
  // 3.4.20 (X23, Gemini's spec §1): the mini Core emblem (22 px) and "Core" on the left, and Quick Access > Core's
  // Settings, Power and Jarvis icon buttons right-aligned on the same row (coreQamHeader.ts: the panel hands them over
  // while its main view is up).
  const header = React.useSyncExternalStore(coreQamHeader.subscribe, coreQamHeader.get, coreQamHeader.get) as React.ReactNode;
  if (!on) return playhubWordmarkImage;
  return <div className="core-qam-title-row" data-core-qam-title-row="core" style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minWidth: 0 }}>
    <span className="core-qam-title" style={{ ...CORE_QAM_TITLE_STYLE, gap: 8, flex: "0 1 auto", minWidth: 0 }}><SmallFamilyMark branch="core" size={22} />Core</span>
    {/* 3.4.22 (Z17): an empty slot the panel portals its own Focusable row into (coreQamHeader.ts), so the buttons are in
        the panel's focus tree; the 3.4.20 store is drawn only if an old caller still fills it. */}
    <span className="core-qam-title-slot" {...{ [QAM_TITLE_SLOT_ATTRIBUTE]: "core" }} style={{ marginLeft: "auto", display: "flex", alignItems: "center" }} />
    {header ? <Focusable className="core-qam-title-buttons" data-core-qam-title-buttons="core" flow-children="row" style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>{header}</Focusable> : null}
  </div>;
}
const playhubTitle = <CoreTitle />;
function ModeButtonLabel({ mode }: { mode: "gaming" | "desktop" }) {
  return <span className="ph-mode-action-label"><span>{mode === "gaming" ? "Gaming" : "Desktop"}</span><span>Mode</span></span>;
}
const { PanelSection, PanelSectionRow, ButtonItem, DialogButton, Focusable, DropdownItem, ToggleField, SliderField, Navigation, Router, staticClasses, ConfirmModal, showModal } = DFL as any;

// IL PLUGIN GAMING MODE.
//
// Questo file contiene TUTTO quello che il plugin ha sempre fatto - cambio
// modalita', avvio predefinito, stato dell'agente, traduzioni, salvataggio del
// primo piano - piu' la nuova pagina Playhub Dashboard. Niente e' stato tolto:
// se aggiungi qualcosa qui dentro, controlla di non star sostituendo un pezzo
// che serviva gia' a qualcuno.
//
// SUL CONTROLLER. Quando l'interfaccia di Steam ha il fuoco, il pad lo gestisce
// Steam: navigazione, evidenziazione e icone dei tasti arrivano gratis. Noi non
// leggiamo nessun controller, mai. E' esattamente la strada che faceva
// impazzire lo Steam Controller.

// ---------------------------------------------------------------------------
// Traduzioni
// ---------------------------------------------------------------------------

interface Strings {
  controlCentre: string;
  mode: string;
  switchGaming: string;
  switchDesktop: string;
  defaultStartup: string;
  desktopMode: string;
  gamingMode: string;
  notConnected: string;
  agentReturned: string;
  dashboardShortcut: string;
  dashboardSteamInput: string;
  haptics: string;
  hapticsDescription: string;
  hapticsIntensity: string;
  restartGaming: string;
  restartDesktop: string;
  restartConfirm: string;
  restartNow: string;
  cancel: string;
}

const strings: Record<string, Strings> = {
  en: {
    controlCentre: "Control center",
    mode: "Startup mode",
    switchGaming: "Switch to Gaming Mode",
    switchDesktop: "Switch to Desktop Mode",
    defaultStartup: "Default startup",
    desktopMode: "Desktop Mode",
    gamingMode: "Gaming Mode",
    notConnected: "Agent not connected",
    agentReturned: "Agent returned",
    dashboardShortcut: "Also open it with Ctrl + Alt + P",
    dashboardSteamInput: "In Steam Input, assign this shortcut to Guide + any button for instant controller access.",
    haptics: "Controller feedback",
    hapticsDescription: "Adds tactile feedback while navigating Steam.",
    hapticsIntensity: "Feedback intensity",
    restartGaming: "Restart in Gaming Mode", restartDesktop: "Restart in Desktop Mode",
    restartConfirm: "The system will restart now. Continue?", restartNow: "Restart", cancel: "Cancel",
  },
  it: {
    controlCentre: "Centro di controllo",
    mode: "Modalità del PC",
    switchGaming: "Passa alla modalità Gaming",
    switchDesktop: "Passa alla modalità Desktop",
    defaultStartup: "Avvio predefinito",
    desktopMode: "Modalità Desktop",
    gamingMode: "Modalità Gaming",
    notConnected: "Agent non collegato",
    agentReturned: "Agent ha risposto",
    dashboardShortcut: "Aprila anche con Ctrl + Alt + P",
    dashboardSteamInput: "In Steam Input, assegna questa scorciatoia a Guida + un pulsante per aprirla subito dal controller.",
    haptics: "Feedback del controller",
    hapticsDescription: "Aggiunge una risposta tattile mentre navighi in Steam.",
    hapticsIntensity: "Intensità del feedback",
    restartGaming: "Riavvia in Gaming Mode", restartDesktop: "Riavvia in Desktop Mode",
    restartConfirm: "Il sistema verrà riavviato ora. Vuoi continuare?", restartNow: "Riavvia", cancel: "Annulla",
  },
  es: {
    controlCentre: "Centro de control",
    mode: "Modo de inicio",
    switchGaming: "Cambiar al modo Gaming",
    switchDesktop: "Cambiar al modo Escritorio",
    defaultStartup: "Inicio predeterminado",
    desktopMode: "Modo Escritorio",
    gamingMode: "Modo Gaming",
    notConnected: "Agente no conectado",
    agentReturned: "El agente devolvió",
    dashboardShortcut: "Ábrelo también con Ctrl + Alt + P",
    dashboardSteamInput: "En Steam Input, asigna este atajo a Guía + un botón para abrirlo al instante con el mando.",
    haptics: "Respuesta del mando", hapticsDescription: "Añade respuesta táctil al navegar por Steam.", hapticsIntensity: "Intensidad",
    restartGaming: "Reiniciar en modo Gaming", restartDesktop: "Reiniciar en modo Escritorio",
    restartConfirm: "El sistema se reiniciará ahora. ¿Quieres continuar?", restartNow: "Reiniciar", cancel: "Cancelar",
  },
  fr: {
    controlCentre: "Centre de contrôle",
    mode: "Mode de démarrage",
    switchGaming: "Passer en mode Gaming",
    switchDesktop: "Passer en mode Bureau",
    defaultStartup: "Démarrage par défaut",
    desktopMode: "Mode Bureau",
    gamingMode: "Mode Gaming",
    notConnected: "Agent non connecté",
    agentReturned: "Agent a renvoyé",
    dashboardShortcut: "Ouvrez-le aussi avec Ctrl + Alt + P",
    dashboardSteamInput: "Dans Steam Input, associez ce raccourci à Guide + un bouton pour l'ouvrir instantanément avec la manette.",
    haptics: "Retour de la manette", hapticsDescription: "Ajoute un retour tactile lors de la navigation dans Steam.", hapticsIntensity: "Intensité",
    restartGaming: "Redémarrer en mode Gaming", restartDesktop: "Redémarrer en mode Bureau",
    restartConfirm: "Le système va redémarrer maintenant. Continuer ?", restartNow: "Redémarrer", cancel: "Annuler",
  },
  de: {
    controlCentre: "Kontrollzentrum",
    mode: "Startmodus",
    switchGaming: "In den Gaming-Modus wechseln",
    switchDesktop: "In den Desktop-Modus wechseln",
    defaultStartup: "Standardstart",
    desktopMode: "Desktop-Modus",
    gamingMode: "Gaming-Modus",
    notConnected: "Agent nicht verbunden",
    agentReturned: "Agent meldete",
    dashboardShortcut: "Auch mit Ctrl + Alt + P öffnen",
    dashboardSteamInput: "Weise diese Tastenkombination in Steam Input Guide + einer Taste zu, um das Dashboard direkt per Controller zu öffnen.",
    haptics: "Controller-Feedback", hapticsDescription: "Fügt beim Navigieren in Steam taktiles Feedback hinzu.", hapticsIntensity: "Intensität",
    restartGaming: "Im Gaming-Modus neu starten", restartDesktop: "Im Desktop-Modus neu starten",
    restartConfirm: "Das System wird jetzt neu gestartet. Fortfahren?", restartNow: "Neu starten", cancel: "Abbrechen",
  },
  pt: {
    controlCentre: "Central de controle",
    mode: "Modo de arranque",
    switchGaming: "Mudar para modo Gaming",
    switchDesktop: "Mudar para modo Desktop",
    defaultStartup: "Arranque predefinido",
    desktopMode: "Modo Desktop",
    gamingMode: "Modo Gaming",
    notConnected: "Agente não ligado",
    agentReturned: "Agente devolveu",
    dashboardShortcut: "Abra também com Ctrl + Alt + P",
    dashboardSteamInput: "No Steam Input, atribua este atalho a Guia + um botão para abrir imediatamente pelo comando.",
    haptics: "Resposta do controle", hapticsDescription: "Adiciona resposta tátil ao navegar pelo Steam.", hapticsIntensity: "Intensidade",
    restartGaming: "Reiniciar no modo Gaming", restartDesktop: "Reiniciar no modo Desktop",
    restartConfirm: "O sistema será reiniciado agora. Continuar?", restartNow: "Reiniciar", cancel: "Cancelar",
  },
  uk: {
    controlCentre: "Центр керування",
    mode: "Режим запуску", switchGaming: "Перейти в ігровий режим", switchDesktop: "Перейти в режим робочого столу",
    defaultStartup: "Типовий запуск", desktopMode: "Режим робочого столу", gamingMode: "Ігровий режим",
    notConnected: "Агент не підключено", agentReturned: "Агент повернув",
    
    dashboardShortcut: "Також відкривайте за допомогою Ctrl + Alt + P",
    dashboardSteamInput: "У Steam Input призначте це сполучення на Guide + будь-яку кнопку для миттєвого доступу з контролера.",
    haptics: "Відгук контролера", hapticsDescription: "Додає тактильний відгук під час навігації Steam.", hapticsIntensity: "Інтенсивність",
    restartGaming: "Перезапустити в ігровому режимі", restartDesktop: "Перезапустити в режимі робочого столу",
    restartConfirm: "Систему буде перезапущено зараз. Продовжити?", restartNow: "Перезапустити", cancel: "Скасувати",
  },
  zh: {
    controlCentre: "控制中心",
    mode: "启动模式", switchGaming: "切换到游戏模式", switchDesktop: "切换到桌面模式",
    defaultStartup: "默认启动模式", desktopMode: "桌面模式", gamingMode: "游戏模式",
    notConnected: "代理未连接", agentReturned: "代理返回",
    
    dashboardShortcut: "也可按 Ctrl + Alt + P 打开",
    dashboardSteamInput: "在 Steam Input 中，将此快捷键绑定到 Guide + 任意按钮，即可通过控制器快速打开。",
    haptics: "手柄反馈", hapticsDescription: "在 Steam 中导航时提供触觉反馈。", hapticsIntensity: "反馈强度",
    restartGaming: "重启到游戏模式", restartDesktop: "重启到桌面模式",
    restartConfirm: "系统将立即重启。是否继续？", restartNow: "重启", cancel: "取消",
  },
  ja: {
    controlCentre: "コントロールセンター",
    mode: "起動モード", switchGaming: "ゲーミングモードに切り替え", switchDesktop: "デスクトップモードに切り替え",
    defaultStartup: "既定の起動", desktopMode: "デスクトップモード", gamingMode: "ゲーミングモード",
    notConnected: "エージェントに接続されていません", agentReturned: "エージェントの応答",
    
    dashboardShortcut: "Ctrl + Alt + P でも開けます",
    dashboardSteamInput: "Steam Input でこのショートカットを Guide + 任意のボタンに割り当てると、コントローラーからすぐに開けます。",
    haptics: "コントローラーのフィードバック", hapticsDescription: "Steam の操作に触覚フィードバックを加えます。", hapticsIntensity: "フィードバックの強さ",
    restartGaming: "ゲーミングモードで再起動", restartDesktop: "デスクトップモードで再起動",
    restartConfirm: "システムを今すぐ再起動します。続行しますか？", restartNow: "再起動", cancel: "キャンセル",
  },
  ko: {
    controlCentre: "제어 센터",
    mode: "시작 모드", switchGaming: "게이밍 모드로 전환", switchDesktop: "데스크톱 모드로 전환",
    defaultStartup: "기본 시작", desktopMode: "데스크톱 모드", gamingMode: "게이밍 모드",
    notConnected: "에이전트가 연결되지 않음", agentReturned: "에이전트 응답",
    
    dashboardShortcut: "Ctrl + Alt + P로도 열 수 있습니다",
    dashboardSteamInput: "Steam Input에서 이 단축키를 Guide + 원하는 버튼에 지정하면 컨트롤러로 즉시 열 수 있습니다.",
    haptics: "컨트롤러 피드백", hapticsDescription: "Steam을 탐색할 때 촉각 피드백을 추가합니다.", hapticsIntensity: "피드백 강도",
    restartGaming: "게이밍 모드로 다시 시작", restartDesktop: "데스크톱 모드로 다시 시작",
    restartConfirm: "시스템을 지금 다시 시작합니다. 계속하시겠습니까?", restartNow: "다시 시작", cancel: "취소",
  },
  hi: {
    controlCentre: "कंट्रोल सेंटर",
    mode: "स्टार्टअप मोड", switchGaming: "गेमिंग मोड पर जाएं", switchDesktop: "डेस्कटॉप मोड पर जाएं",
    defaultStartup: "डिफ़ॉल्ट स्टार्टअप", desktopMode: "डेस्कटॉप मोड", gamingMode: "गेमिंग मोड",
    notConnected: "एजेंट कनेक्ट नहीं है", agentReturned: "एजेंट ने लौटाया",
    
    dashboardShortcut: "Ctrl + Alt + P से भी खोलें",
    dashboardSteamInput: "कंट्रोलर से तुरंत खोलने के लिए Steam Input में इस शॉर्टकट को Guide + किसी बटन से जोड़ें।",
    haptics: "कंट्रोलर फ़ीडबैक", hapticsDescription: "Steam में नेविगेट करते समय स्पर्श प्रतिक्रिया जोड़ता है।", hapticsIntensity: "फ़ीडबैक की तीव्रता",
    restartGaming: "गेमिंग मोड में रीस्टार्ट करें", restartDesktop: "डेस्कटॉप मोड में रीस्टार्ट करें",
    restartConfirm: "सिस्टम अब रीस्टार्ट होगा। जारी रखें?", restartNow: "रीस्टार्ट", cancel: "रद्द करें",
  },
  ru: {
    controlCentre: "Центр управления",
    mode: "Режим запуска", switchGaming: "Перейти в игровой режим", switchDesktop: "Перейти в режим рабочего стола",
    defaultStartup: "Запуск по умолчанию", desktopMode: "Режим рабочего стола", gamingMode: "Игровой режим",
    notConnected: "Агент не подключен", agentReturned: "Агент вернул",
    
    dashboardShortcut: "Также открывайте с помощью Ctrl + Alt + P",
    dashboardSteamInput: "В Steam Input назначьте это сочетание на Guide + любую кнопку для мгновенного доступа с контроллера.",
    haptics: "Отклик контроллера", hapticsDescription: "Добавляет тактильный отклик при навигации в Steam.", hapticsIntensity: "Интенсивность",
    restartGaming: "Перезапустить в игровом режиме", restartDesktop: "Перезапустить в режиме рабочего стола",
    restartConfirm: "Система будет перезапущена сейчас. Продолжить?", restartNow: "Перезапустить", cancel: "Отмена",
  },
};

const STEAM_LOCALE_ALIASES: Record<string, string> = {
  english: "en", en: "en", italian: "it", it: "it", spanish: "es", latam: "es", es: "es",
  french: "fr", fr: "fr", german: "de", de: "de", brazilian: "pt", portuguese: "pt", pt: "pt",
  ukrainian: "uk", uk: "uk", schinese: "zh", tchinese: "zh", zh: "zh", japanese: "ja", ja: "ja",
  koreana: "ko", korean: "ko", ko: "ko", hindi: "hi", hi: "hi", russian: "ru", ru: "ru",
};

function normalizeSteamLocale(value: unknown): string | null {
  const candidate = String(value ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!candidate) return null;
  return STEAM_LOCALE_ALIASES[candidate] ?? STEAM_LOCALE_ALIASES[candidate.split("-")[0]] ?? null;
}

function detectSteamLocale(): string {
  const win = window as any;
  const candidates: unknown[] = [];
  [win.LocalizationManager, win.g_LocalizationManager, win.SteamLocalizationManager].filter(Boolean).forEach((manager: any) => {
    candidates.push(manager?.m_strLanguage, manager?.m_language, manager?.m_strCurrentLanguage, manager?.language);
    ["GetLanguage", "GetCurrentLanguage"].forEach((method) => {
      try { const value = manager?.[method]?.(); if (typeof value === "string") candidates.push(value); } catch {}
    });
  });
  candidates.push(win.g_strLanguage, win.g_rgAppContextData?.language, document.documentElement.lang);
  candidates.push(...Array.from(navigator.languages ?? []), navigator.language);
  for (const candidate of candidates) {
    const locale = normalizeSteamLocale(candidate);
    if (locale) return locale;
  }
  return "en";
}

async function readSteamLocale(): Promise<string> {
  try {
    const value = await (window as any).SteamClient?.Settings?.GetCurrentLanguage?.();
    const locale = normalizeSteamLocale(value);
    if (locale) return locale;
  } catch {}
  return detectSteamLocale();
}

let currentLocale = detectSteamLocale();

function t(): Strings {
  return strings[currentLocale] ?? strings.en;
}

function confirmModeSwitch(mode: "gaming" | "desktop", action: () => void) {
  const local = t();
  showModal(
    <ConfirmModal
      strTitle={getModeQuestion(currentLocale, mode)}
      strOKButtonText="Ok"
      strCancelButtonText={local.cancel}
      onOK={action}
    />
  );
}

// ---------------------------------------------------------------------------
// Agente
// ---------------------------------------------------------------------------

interface AgentStatus {
  currentMode?: string;
  defaultMode?: string;
  [key: string]: unknown;
}

interface AgentResult {
  ok?: boolean;
  message?: string;
  status?: AgentStatus;
}

async function getStatus(signal?: AbortSignal): Promise<AgentStatus> {
  try {
    const response = await fetch(`${API_BASE}/status`, { signal });
    if (!response.ok) throw new Error(`${t().agentReturned} ${response.status}`);
    const status = await response.json();
    agentAvailability.available();
    return status;
  } catch (error) {
    agentAvailability.unavailable();
    throw error;
  }
}

async function post(path: string): Promise<AgentResult> {
  const response = await fetch(`${API_BASE}${path}`, { method: "POST" });
  if (!response.ok) {
    throw new Error(`${t().agentReturned} ${response.status}`);
  }
  const result = await response.json() as AgentResult;
  if (result.ok === false) throw new Error(result.message || t().notConnected);
  return result;
}

// ---------------------------------------------------------------------------
// Apertura della Dashboard richiesta da fuori
// ---------------------------------------------------------------------------

// Mentre giochi, l'interfaccia di Steam non riceve input: nessun codice che
// vive qui dentro potrebbe accorgersi della scorciatoia da tastiera. Se ne
// occupa l'agente, che pero' non apre niente per conto suo: alza una
// bandierina, e qui sotto c'e' chi la raccoglie. La bandierina si consuma alla
// lettura, quindi due schede in ascolto non aprono la pagina due volte.
//
// QUESTO NON E' UN COMPONENTE, ED E' IL PUNTO.
//
// Prima l'attesa viveva dentro il pannello del Quick Access Menu. Decky monta
// il pannello di UN plugin per volta - quello selezionato - quindi la
// scorciatoia funzionava solo quando Gaming Mode era la voce aperta, e
// "rinveniva" appena si tornava sul suo pannello. Il sintomo era esattamente
// quello: premi la combinazione e non succede niente, apri il QAM e di colpo
// riparte. Qui l'attesa e' agganciata al plugin, non alla sua interfaccia:
// resta accesa finche' Decky e' caricato, QAM aperto o chiuso, pannello
// selezionato o no.
// APRIRE LA DASHBOARD.
//
// UNA SOLA INTERFACCIA, SEMPRE LA STESSA.
//
// Per un po' ce ne sono state due: una schermata disegnata da Steam e una
// finestra nativa. Era uno spreco e una confusione. Chi usa Playhub deve vedere
// la stessa cosa che apra dal Quick Access Menu o dalla scorciatoia, dentro o
// fuori da un gioco, e non deve chiedersi perche' a volte e' diversa.
//
// Il plugin Decky disegna la Dashboard e possiede navigazione e input. Non
// vengono create finestre native o mirror DWM: se Steam non puo' mostrare la
// route, la richiesta termina senza sovrapporre superfici al gioco.
// 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): the shortcut (Ctrl + Alt + P, Steam Input's chord) opens
// Task manager, a page of Steam Settings > Core (CoreTaskManager.tsx), the way the Dashboard used to open at it. Steam
// comes to the front first (the focus helper, as the Dashboard did), over a running game too: Task manager is how the
// user switches back to it.
async function openTaskManager(reason = "richiesta") {
  logToAgent(`Task manager: apertura richiesta (${reason})`);
  const environment = await readEnvironment();
  if (!environment?.enabled) {
    toaster.toast({ title: "Core", body: optionalAgentCopy(currentLocale).AgentRequired });
    return;
  }
  try { await requestDashboardSteamFocus(); } catch { /* Steam may already be in front. */ }
  try { (window as any).SteamClient?.Window?.BringToFront?.(EWindowBringToFront_AndForceOS); } catch { /* Already in front. */ }
  try { Navigation?.CloseSideMenus?.(); } catch { /* Closed. */ }
  requestHealthSubPage("tasks"); // 3.4.26 (AN1): Health opens at Task manager.
  if (!openSettingsLink("task-manager")) logToAgent("Task manager: Steam Settings not reachable");
}

// 3.4.26 (AM15): a focused coverless Library cover teaches the stylesheet Steam's name overlay (coreLearnedClasses.ts),
// only when the overlay shows the game's own name (its placeholder's alt).
function learnFocusedCoverless3426(tile: any): void {
  try { const name = String(tile?.querySelector?.("img[alt]")?.alt ?? ""); const overlay = name ? coverlessNameElement(tile) : undefined; if (overlay) learnCoverlessName(overlay, undefined, name); } catch { /* Next focus. */ }
}

// 3.4.17 (G8): Home's Apps tab (coreApps.tsx) and Quick Access > Core's Usage pane (CoreUsage.tsx), for every link that
// still names the Dashboard's Apps or Usage.
function openAppsTab() {
  rememberPageTab("home", APPS_ID);
  try { setHomePage("home"); } catch { /* Home's first page already. */ }
  try { Navigation?.CloseSideMenus?.(); Navigation?.Navigate?.("/library/home"); } catch { /* Stays. */ }
  let tries = 0;
  const show = () => { const model = homeTabModel(); if (model?.ids.includes(APPS_ID)) { model.show(APPS_ID); return; } if (++tries < 12) window.setTimeout(show, 150); };
  window.setTimeout(show, 150);
}
function openUsagePane() {
  requestQuickPane("usage");
  const tab = (() => { try { return currentCoreQamTabId(); } catch { return undefined; } })();
  const store = (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.MenuStore ?? (DFL as any).Router?.WindowStore?.GamepadUIMainWindowInstance?.MenuStore;
  try { if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(tab); else Navigation?.OpenQuickAccessMenu?.(tab); } catch { /* Not opened. */ }
}

function openPluginStore() {
  try {
    Navigation?.CloseSideMenus?.();
    window.setTimeout(() => Navigation?.Navigate?.(PLUGIN_STORE_ROUTE), 40);
  } catch (error) {
    console.warn("Playhub Plugin Store: rotta non raggiungibile", error);
  }
}

function currentSteamGame(): number {
  return steamAppId((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID);
}

function steamWindowStore() {
  return (window as any).SteamUIStore?.WindowStore ?? (DFL as any)?.Router?.WindowStore;
}

function bigPictureMainWindow() {
  const main = steamWindowStore()?.GamepadUIMainWindowInstance;
  return main?.IsGamepadUIOverlayWindow?.() === false ? main : undefined;
}

function steamNavigationController() {
  return (DFL as any)?.getFocusNavController?.() ?? (window as any).FocusNavController;
}

function returnOverlayWindows(appId: number): SteamReturnOverlayWindow[] | undefined {
  const store = steamWindowStore();
  const windows = store?.OverlayWindows;
  return Array.isArray(windows) ? windows : store?.GetOverlayInstances?.(appId);
}

function matchesReturnOverlay(overlay: SteamReturnOverlayWindow, appId: number): boolean {
  const info = overlay.params?.browserInfo;
  return matchesOverlayApp({ appID: info?.m_unAppID, gameID: info?.m_gameID }, appId);
}

function restoreSteamNavigationFocus(reason: string, exitedApp: number, retainedOverlay?: SteamOverlayScope,
  nativeForegroundConfirmed = false): boolean {
  const main = bigPictureMainWindow();
  const browserWindow = main?.m_BrowserWindow ?? main?.BrowserWindow;
  const context = main?.GetFocusNavContext?.() ?? main?.m_FocusNavContext;
  const canRestore = () => bigPictureMainWindow() === main && isSteamNavigationReturnApp(currentSteamGame(), exitedApp);
  if (!main || !browserWindow || !context || !canRestore() || context.BIsGamepadInputSuppressed?.() === true) return false;

  const controller = steamNavigationController();
  const activeContext = () => typeof controller?.GetActiveContext === "function"
    ? controller.GetActiveContext() : controller?.m_ActiveContext;
  const pointsToMain = () => controller ? activeContext() === context : context.BIsActive?.() === true;
  const ownsContext = () => pointsToMain() && context.BIsActive?.() !== false
    && (context.ActiveWindow == null || context.ActiveWindow === browserWindow);
  const nativeForeground = () => nativeForegroundConfirmed && canRestore();
  const mayFocusMain = () => canRestore() && (browserWindow.document?.hasFocus?.() === true || nativeForeground());
  const focused = recoverSteamNavigation({
    hasDocumentFocus: () => canRestore() && browserWindow.document?.hasFocus?.() === true,
    hasNativeForeground: nativeForeground,
    hasNavigationFocus: () => {
      if (!canRestore() || !ownsContext()) return false;
      if (typeof controller?.GetActiveNavTree === "function") {
        const tree = controller.GetActiveNavTree();
        return Boolean(tree && hasVisibleSteamNavigationFocus(browserWindow.document, tree));
      }
      return hasVisibleSteamNavigationFocus(browserWindow.document, context.m_LastActiveFocusNavTree ?? context.m_LastActiveNavTree);
    },
    requestKeyFocus: () => {
      if (!canRestore() || bigPictureMainWindow() !== main) return;
      // Foregrounding SDL alone can leave Win32 focus on the container. Steam's
      // own activation targets its CEF child as well, under the fresh exit proof.
      if (nativeForegroundConfirmed) browserWindow.SteamClient?.Window?.BringToFront?.(1);
      if (canRestore()) browserWindow.SteamClient?.Window?.SetKeyFocus?.(true);
    },
    focusApplication: () => {
      if (!canRestore()) return;
      if (!ownsContext()) {
        const previous = activeContext();
        const released = previous != null && previous !== context && releaseExitedSteamOverlay(exitedApp, browserWindow,
          canRestore, activeContext, () => controller?.GetActiveNavTree?.(), returnOverlayWindows, retainedOverlay,
          matchesReturnOverlay, nativeForeground);
        if (previous != null && previous !== context && !released) return;
        const mayActivateMain = () => mayFocusMain() && (activeContext() == null || activeContext() === context);
        if (!mayActivateMain()) return;
        if (!ownsContext()) context.OnActivate?.(browserWindow);
        // An overlay can leave the main context internally active even though
        // Steam's navigation controller no longer points to it.
        if (!ownsContext() && mayActivateMain()
            && context.BIsActive?.() === true && context.ActiveWindow === browserWindow) {
          context.OnDeactivate?.(browserWindow);
          if (mayActivateMain()) context.OnActivate?.(browserWindow);
        }
      }
      if (!canRestore() || !ownsContext()) return;
      {
        main.FocusApplicationRoot?.();
        const tree = controller?.GetActiveNavTree?.();
        if (canRestore() && ownsContext() && exitedApp > 0
            && main.MenuStore?.GetOpenSideMenu?.() === 0 && !main.m_ModalManager?.modals?.length
            && !hasVisibleSteamNavigationFocus(browserWindow.document, tree)) {
          // Steam's root activation preserves an existing node, even when that
          // node belongs to a hidden running-game panel. Focus the actual game
          // action on this exact route before declaring navigation restored.
          const classes = (DFL as any).findModule?.((value: any) =>
            value?.AppActionButton && value?.ActionButtonAndStatusPanel && value?.AppDetailSectionList);
          focusReturnedSteamGameAction(browserWindow.document, main.m_locationPathname, exitedApp, undefined, classes);
        }
      }
    },
  });
  return focused;
}

function startOpenRequestWatcher(configuratorReturn: SteamConfiguratorReturn): () => void {
  let alive = true;
  let inFlight = false;
  let runAgain = false;
  let launchRevision = 0;
  let armGame = 0, fastArmUntil = 0, nextArm = 0, armed = false, arming = false;
  let launchPatch: { unpatch(): void } | undefined;
  const steam = (window as any).SteamClient;
  const overlayScope = createSteamOverlayReturnScope(matchesReturnOverlay);
  const rememberOverlay = (appId: number) => {
    if (appId <= 0) { overlayScope.observe(appId, undefined); return; }
    // A new RunGame can precede Steam clearing the old app's overlay list.
    if (launchRevision > 0 && (!armed || armGame !== appId)) {
      overlayScope.observe(appId, undefined);
      return;
    }
    try {
      const controller = steamNavigationController();
      overlayScope.observe(appId, returnOverlayWindows(appId), controller?.GetActiveContext?.() ?? controller?.m_ActiveContext);
    } catch { /* Steam can remove the browser while the event is delivered. */ }
  };
  const layout = typeof steam?.URL?.ExecuteSteamURL === "function"
    ? createSteamReturnControllerLayout(url => {
      try {
        steam.URL.ExecuteSteamURL(url);
        logToAgent(url.endsWith("/769") ? "Steam Input menu layout restored after game exit" : "Steam Input automatic layout restored");
      }
      catch (error) { console.warn("Playhub Dashboard: Steam Input layout unavailable", error); }
    }, (callback, delay) => window.setTimeout(callback, delay), timer => window.clearTimeout(timer),
      () => activeSteamController((window as any).ControllerStore))
    : undefined;
  const keyFocusReset = createSteamKeyFocusReset((callback, delay) => window.setTimeout(callback, delay),
    timer => window.clearTimeout(timer));
  const readReturnNavigation = () => {
    const main = bigPictureMainWindow();
    const browser = main?.m_BrowserWindow ?? main?.BrowserWindow;
    const document = browser?.document;
    if (!main || !document || browser.closed === true) return;
    const tree = steamNavigationController()?.GetActiveNavTree?.();
    const node = tree?.GetLastFocusedNode?.()?.Element ?? document.activeElement;
    return { main, browser, document, route: main.m_locationPathname, node,
      blocked: main.MenuStore?.GetOpenSideMenu?.() !== 0 || Boolean(main.m_ModalManager?.modals?.length),
      focused: document.hasFocus?.() === true && document.body?.classList?.contains("WindowFocus") === true
        && hasVisibleSteamNavigationFocus(document, tree) };
  };
  let returnNavigation: { version: number; view: ReturnType<typeof readReturnNavigation>; yielded: boolean } | undefined;
  const observeReturnNavigation = (held = returnNavigation) => {
    const view = readReturnNavigation();
    if (held && (held !== returnNavigation || !view || !held.view || view.main !== held.view.main
        || view.browser !== held.view.browser || view.document !== held.view.document
        || view.route !== held.view.route || view.node !== held.view.node || view.blocked)) held.yielded = true;
    return view;
  };
  const acceptReturnNavigation = (held: typeof returnNavigation, route: unknown) => {
    const view = readReturnNavigation();
    if (!held || held !== returnNavigation || !view || !held.view || view.main !== held.view.main
        || view.browser !== held.view.browser || view.document !== held.view.document
        || view.route !== route || view.blocked) { if (held) held.yielded = true; return; }
    held.view = view;
    // Once Steam has real visible navigation, retries own cleanup only.
    if (view.focused) held.yielded = true;
  };
  const focusRecovery = createSteamNavigationRecovery(
    version => {
      if (returnNavigation?.version !== version || !returnNavigation?.view) {
        const view = readReturnNavigation();
        returnNavigation = { version, view, yielded: !view || view.blocked
          || view.focused && view.route !== "/apprunning" };
      } else observeReturnNavigation();
      return confirmBigPictureForeground(version);
    },
    async (appId, usedCompanion, recovery) => {
      const navigation = returnNavigation;
      observeReturnNavigation(navigation);
      const target = bigPictureMainWindow();
      const targetWindow = target?.m_BrowserWindow ?? target?.BrowserWindow;
      const targetDocument = targetWindow?.document;
      const mayResetKeys = () => {
        const runningStore = (window as any).SteamUIStore ?? (DFL as any).Router;
        const currentWindow = target?.m_BrowserWindow ?? target?.BrowserWindow;
        const context = target?.GetFocusNavContext?.() ?? target?.m_FocusNavContext;
        observeReturnNavigation(navigation);
        return navigation != null && navigation === returnNavigation && !navigation.yielded
          && alive && recovery.isCurrent() && appId > 0 && target && bigPictureMainWindow() === target
          && targetWindow && targetWindow.closed !== true && currentWindow === targetWindow
          && targetWindow.document === targetDocument && targetDocument
          && isConfirmedSteamIdle(runningStore?.MainRunningAppID, runningStore?.IsAnyAppRunning?.())
          && context && context.RootWindow === targetWindow && context.BIsGamepadInputSuppressed?.() !== true
          && target.MenuStore?.GetOpenSideMenu?.() === 0 && !target.m_ModalManager?.modals?.length
          && typeof targetWindow.SteamClient?.Window?.SetKeyFocus === "function";
      };
      if (mayResetKeys()) {
        await keyFocusReset.reset({
          context: recovery,
          canRestore: mayResetKeys,
          hasRealFocus: () => targetDocument?.hasFocus?.() === true
            && targetDocument.body?.classList?.contains("WindowFocus") === true,
          setKeyFocus: value => targetWindow.SteamClient.Window.SetKeyFocus(value),
        });
      }
      if (!alive || !recovery.isCurrent() || !await recovery.confirmForeground()) return false;
      const view = observeReturnNavigation(navigation);
      if (!navigation || navigation !== returnNavigation || !view || !navigation.view
          || navigation.view.main !== target || navigation.view.browser !== targetWindow || navigation.view.document !== targetDocument
          || view.main !== target || view.browser !== targetWindow || view.document !== targetDocument) return false;
      if (!navigation.yielded && view.route === "/apprunning" && view.document.hasFocus?.() === true && !view.blocked) {
        navigateReturnedSteamGame(view.main, appId);
        acceptReturnNavigation(navigation, `/library/app/${appId}`);
      }
      observeReturnNavigation(navigation);
      const route = target.m_locationPathname;
      const focused = navigation.yielded ? readReturnNavigation()?.focused === true
        : restoreSteamNavigationFocus("chiusura gioco", launchPatch ? appId : 0, overlayScope.get(appId), true);
      if (!navigation.yielded) acceptReturnNavigation(navigation, route);
      if (focused) overlayScope.clear();
      if (launchPatch && appId > 0) {
        const main = bigPictureMainWindow();
        const returnedWindow = main?.m_BrowserWindow ?? main?.BrowserWindow;
        const document = returnedWindow?.document;
        // A verified exit may leave Steam routing input to the running-game
        // view while the launcher helper retires.
        if (currentSteamGame() === appId && (usedCompanion || main?.m_locationPathname === "/apprunning"))
          layout?.begin(appId, currentSteamGame());
        if (document?.hasFocus?.() === true && main?.MenuStore?.GetOpenSideMenu?.() === 0 && !main?.m_ModalManager?.modals?.length) {
          // A retiring shortcut may outlive real Main navigation. Wait only
          // for owned cleanup; never pin the user's route or selected control.
          const runningStore = (window as any).SteamUIStore ?? (DFL as any).Router;
          if (!isConfirmedSteamIdle(runningStore?.MainRunningAppID, runningStore?.IsAnyAppRunning?.())) return false;
          const returnedRoute = main.m_locationPathname;
          if (typeof returnedRoute !== "string" || returnedRoute.includes("/controllerconfigurator")) return false;
          const tree = steamNavigationController()?.GetActiveNavTree?.();
          const button = document.activeElement;
          const highlighted = button?.matches?.(".gpfocus") === true || Boolean(button?.querySelector?.(".gpfocus"));
          if (!focused || !document.hasFocus() || !document.body?.classList?.contains("WindowFocus")
              || !highlighted || !hasVisibleSteamNavigationFocus(document, tree)) return false;
          const input = () => (window as any).SteamClient?.Input;
          const canReleaseConfigurator = () => {
            const store = (window as any).SteamUIStore;
            const currentMain = bigPictureMainWindow();
            const currentWindow = currentMain?.m_BrowserWindow ?? currentMain?.BrowserWindow;
            const context = currentMain?.GetFocusNavContext?.() ?? currentMain?.m_FocusNavContext;
            const controller = steamNavigationController();
            const active = controller?.GetActiveContext?.();
            const modals = currentMain?.m_ModalManager?.modals;
            const activeTree = controller?.GetActiveNavTree?.();
            return alive && recovery.isCurrent() && currentMain === main && currentWindow === returnedWindow && currentWindow?.document === document
              && currentWindow?.closed !== true && store?.IsAnyAppRunning?.() === false
              && isConfirmedSteamIdle(store?.MainRunningAppID, false)
              && currentMain?.m_locationPathname === returnedRoute
              && context != null && active === context && context.RootWindow === currentWindow
              && context.ActiveWindow === currentWindow && context.BIsActive?.() === true
              && context.BIsGamepadInputSuppressed?.() === false
              && currentMain?.MenuStore?.GetOpenSideMenu?.() === 0 && Array.isArray(modals) && modals.length === 0
              && document.hasFocus() === true && document.body?.classList?.contains("WindowFocus") === true
              && document.activeElement === button && (button?.matches?.(".gpfocus") === true || Boolean(button?.querySelector?.(".gpfocus")))
              && hasVisibleSteamNavigationFocus(document, activeTree);
          };
          if (await configuratorReturn.release(appId, recovery, canReleaseConfigurator, input))
            logToAgent("Steam native configurator focus released after owned mirror game exit");
          if (!alive || !recovery.isCurrent() || configuratorReturn.pending(appId)) return false;
          logToAgent("Steam navigation focus settled after game exit");
          return true;
        }
        return false;
      }
      return focused;
    },
    currentSteamGame,
  );
  const apps = steam?.Apps;
  try {
    if (typeof apps?.RunGame === "function" && typeof (DFL as any).beforePatch === "function") {
      launchPatch = (DFL as any).beforePatch(apps, "RunGame", () => {
        configuratorReturn.forget();
        layout?.release();
        overlayScope.clear();
        launchRevision++;
        armGame = 0;
        armed = false;
        focusRecovery.launchStarted();
      });
    }
  } catch (error) {
    console.warn("Playhub Dashboard: could not observe Steam game launches", error);
  }

  const modeCommands = installSteamModeCommands(window, {
    alive: () => alive,
    exit: () => {
      layout?.release();
      overlayScope.clear();
      focusRecovery.cancel(0);
      Navigation?.CloseSideMenus?.();
      if (typeof steam?.UI?.ExitBigPictureMode !== "function") throw new Error("Steam desktop transition unavailable");
      return steam.UI.ExitBigPictureMode();
    },
    readDesktop: async () => {
      if (typeof steam?.UI?.GetUIMode !== "function" || typeof steam?.UI?.GetDesiredSteamUIWindows !== "function") return false;
      let timer = 0;
      try {
        const observation = Promise.all([steam.UI.GetUIMode(), steam.UI.GetDesiredSteamUIWindows()]).then(([mode, desired]) =>
          mode === 7 && Array.isArray(desired) && desired.some(value => value?.windowType === 5)
          && !desired.some(value => value?.windowType === 0));
        return await Promise.race([observation, new Promise<boolean>(resolve => { timer = window.setTimeout(() => resolve(false), 200); })]);
      } finally { window.clearTimeout(timer); }
    },
    ack: acknowledgeSteamModeCommand,
    now: () => performance.now(),
    delay: ms => new Promise(resolve => window.setTimeout(resolve, ms)),
  });

  async function poll(urgent = false) {
    if (!alive) return;
    overlayFocusObserver.refresh();
    if (inFlight) {
      runAgain ||= urgent;
      return;
    }
    inFlight = true;
    try {
      const activeApp = currentSteamGame();
      rememberOverlay(activeApp);
      const main = bigPictureMainWindow();
      layout?.observe(activeApp, (main?.m_BrowserWindow ?? main?.BrowserWindow)?.document?.hasFocus?.() === true);
      const knownArmApp=readOwnedGameApp(activeApp);
      const selectedArmApp=armed&&armGame===knownArmApp?knownArmApp:resolveOwnedGameApp(activeApp);
      const armApp=typeof selectedArmApp==="number"?selectedArmApp:await selectedArmApp;
      if(!alive)return;
      const now = Date.now();
      if (armGame !== armApp) {
        armGame = armApp;
        fastArmUntil = now + 20000;
        nextArm = 0;
        armed = false;
      }
      if (armApp && !armed && !arming && now >= nextArm && bigPictureMainWindow()) {
        const revision = launchRevision;
        arming = true;
        // Steam reports the shortcut before some launchers create a game window.
        nextArm = now + (now < fastArmUntil ? 1000 : 5000);
        void controlCall<[number], { ok: boolean }>("arm_big_picture_return", armApp).then(result => {
          if (!alive || revision !== launchRevision || armGame !== armApp || readOwnedGameApp(currentSteamGame()) !== armApp) return;
          armed = result?.ok === true;
          if (armed) {
            rememberOverlay(armApp);
            focusRecovery.gameArmed();
          }
        }).catch(() => {}).finally(() => { arming = false; });
      }
      const signal = await consumeOpenRequest();
      if (!alive) return;
      if (signal.steamModeCommand) {
        await modeCommands.process(signal.steamModeCommand);
        return;
      }
      if (signal.open) {
        focusRecovery.cancel(signal.focusRecovery);
        void openTaskManager("scorciatoia");
        return;
      }
      if (signal.openMenu) {
        const running = Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) > 0;
        toggleCoreMenu(jarvisMenuStore((window as any).SteamUIStore?.WindowStore ?? (DFL as any).Router?.WindowStore, running ? 1 : 0), line => console.warn(line));
      }
      await focusRecovery.observe(signal.focusRecovery, signal.steamForeground);
    } catch (error) {
      console.warn("Playhub Dashboard: attesa dell'apertura non riuscita", error);
    } finally {
      inFlight = false;
      if (runAgain) {
        runAgain = false;
        void poll();
      }
    }
  }

  const wakeup = createSteamNavigationWakeup(() => { void poll(true); },
    (callback, delay) => window.setTimeout(callback, delay), id => window.clearTimeout(id));
  const onFocus = () => { overlayFocusObserver.refresh(); if (bigPictureMainWindow()) wakeup.wake(); };
  const overlayFocusObserver = observeSteamOverlayFocus(
    () => (window as any).FocusedAppWindowStore,
    (appId, pid) => {
      if (appId === 0 || pid === 0) onFocus();
      else rememberOverlay(currentSteamGame());
    },
  );
  overlayFocusObserver.refresh();
  const timer = window.setInterval(() => poll(), 500);
  const steamUi = (window as any).SteamClient?.System?.UI;
  const subscriptions: Array<{ unregister?: () => void }> = [];
  try {
    const focus = steamUi?.RegisterForFocusChangeEvents?.(onFocus);
    if (focus) subscriptions.push(focus);
  } catch (error) {
    console.warn("Playhub Dashboard: could not observe Steam focus changes", error);
  }

  return () => {
    alive = false;
    focusRecovery.cancel();
    configuratorReturn.forget();
    layout?.release();
    overlayScope.clear();
    overlayFocusObserver.dispose();
    wakeup.stop();
    window.clearInterval(timer);
    for (const subscription of subscriptions) {
      try { subscription.unregister?.(); } catch { /* Steam may have already disposed the browser view. */ }
    }
    launchPatch?.unpatch();
  };
}

// ---------------------------------------------------------------------------
// Pannello del Quick Access Menu
// ---------------------------------------------------------------------------

// 3.4.3: `view` "page" is one Settings category in the Core Dashboard (dashboardSections.ts); Quick Access is "qam".
function Content({ origin = "decky", view = "qam", category = "sound" }: { origin?: "qam" | "decky"; view?: "qam" | "page"; category?: string }) {
  const [locale, setLocale] = useState(currentLocale);
  const local = strings[locale] ?? strings.en;
  const optional = optionalAgentCopy(locale);
  const [status, setStatus] = useState<AgentStatus | undefined>();
  const [busy, setBusy] = useState(false);
  const [dashboardEnabled, setDashboardEnabled] = useState(true);
  const { enabled: hapticsEnabled, intensity: hapticsIntensity } = React.useSyncExternalStore(subscribeNavigationHaptics, getNavigationHapticsConfig);

  const defaultOptions = useMemo(
    () => [
      { data: "Desktop", label: "Desktop" },
      { data: "Gaming", label: "Gaming" },
    ],
    []
  );

  const refresh = async () => {
    try {
      setStatus(await getStatus());
    } catch {
      setStatus(undefined);
    }
  };

  const run = async (path: string, title: string) => {
    if (!status) return;
    setBusy(true);
    try {
      const result = await post(path);
      toaster.toast({ title, body: result.message });
      if (result.status) {
        setStatus(result.status);
      } else {
        await refresh();
      }
    } catch (error) {
      // 3.5.5: the raw error becomes Core's line with its code (core3505ErrorsRuntime.ts), deduped and rate-limited.
      if (!reportError(error, { source: "agent", action: title })) toaster.toast({ title, body: humanToastBody(error, local.notConnected) });
    } finally {
      setBusy(false);
    }
  };

  const setDefault = async (option: { data: string }) => {
    await run(option.data === "Gaming" ? "/default/gaming" : "/default/desktop", local.defaultStartup);
  };

  useEffect(() => {
    let alive = true;
    void readSteamLocale().then((value) => {
      const localeChanged = currentLocale !== value;
      currentLocale = value;
      if (localeChanged) notifyHomeNewsLanguageChanged();
      refreshOnboardingLocale();
      if (alive) setLocale(value);
    });
    const stopStatus = pollStatus(getStatus, setStatus);
    void readEnvironment().then((environment) => setDashboardEnabled(environment?.enabled !== false));
    const hapticRevision = getNavigationHapticsRevision();
    void hapticSettingsWrite.catch(() => {}).then(() => readSettings()).then((settings) => {
      if (!alive || !settings || hapticRevision !== getNavigationHapticsRevision()) return;
      const enabled = settings.navigationHapticsEnabled === true;
      const intensity = Math.max(5, Math.min(100, Number(settings.navigationHapticsIntensity) || 55));
      configureNavigationHaptics({ enabled, intensity });
    });
    return () => { alive = false; stopStatus(); };
  }, []);

  const gameAppId = steamAppId((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID);
  return (
    <><ControlCenter locale={locale} origin={origin} view={view} category={category} homeTitle={local.controlCentre} gameAppId={gameAppId} gamingMode={status?.currentMode === "Gaming"}
      frameTiming={origin === "qam" && status && gameAppId !== 0 ? <GameFrameTiming key={gameAppId} appId={gameAppId} locale={locale} /> : null}
      // 3.3.12 (second pass, the QAMCore board): Voice and Home Assistant are sections of their own, Steam updates sit
      // under Quick > Power; Core UI's switch is in Look only (it was also here).
      voice={status ? <>{<VoiceSection locale={locale} />}{status && origin !== "qam" && <JarvisSection locale={locale} />}</> : null}
      // 3.5.4: Home's connection (Jarvis's address and token) and the picker lead the Home Assistant page.
      homeAssistant={status ? <>{view === "page" ? <HomeSettings3504 locale={locale} /> : null}<AutomationsSection locale={locale} /></> : null}
      steamUpdates={status ? <><SteamUpdateCard locale={locale} /><SteamChannelCard locale={locale} /></> : null}
      // 3.4.8 (queue 71): on the Dashboard's System page, typing and the controller reference sit under Advanced.
      advanced={status && view === "page" ? <><SwipeTypingSection locale={locale} /><ControlsSection locale={locale} /></> : null}
      // 3.4.8: update night on the Power page (Dashboard and Steam Settings).
      updateNight={status && view === "page" ? <UpdateNightCard locale={locale} /> : null}
      // 3.5 (tour 56): sleep after streaming moved from Home Assistant to Power.
      powerExtras={status && view === "page" ? <AutomationsSection locale={locale} part="power" /> : null}
      session={<>
      {status && <StreamSection locale={locale} />}
      {status && view !== "page" && <SwipeTypingSection locale={locale} />}
      {status && view !== "page" && <UpdateNightCard locale={locale} />}
      {status && view !== "page" && <ControlsSection locale={locale} />}
      {/* 3.4.3: Health has its own section in the Core Dashboard. */}
      {status && view !== "page" && <HealthSection locale={locale} />}
      {!status && <PanelSection><PanelSectionRow>
        <div role="status" style={{ margin: "8px 0 16px", padding: "16px", borderRadius: 10,
          background: CORE.gunmetal, border: `1px solid ${CORE.gunmetalRaised}`, borderLeft: `3px solid ${CORE.warning}` }}>
          <div style={{ fontSize: 16, fontWeight: 650, marginBottom: 8 }}>{optional.Title}</div>
          <div style={{ fontSize: 13, lineHeight: 1.5, opacity: .8 }}>{optional.AgentRequired}</div>
        </div>
      </PanelSectionRow></PanelSection>}
      {view !== "page" && <PanelSection>
        <PanelSectionRow>
          <ButtonItem
            disabled={!dashboardEnabled || !status}
            bottomSeparator="none"
            layout="below"
            onClick={() => { void openTaskManager("Quick Access"); }}
          >
            {hubCopy(locale).switcher}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <style>{`
            @keyframes phShortcutPulse { 0%,100% { opacity:.62; transform:scale(.96); } 50% { opacity:1; transform:scale(1); } }
            @keyframes phShortcutTravel { 0%,100% { transform:translateX(-3px); opacity:.35; } 50% { transform:translateX(3px); opacity:1; } }
            .ph-dashboard-shortcut { box-sizing:border-box; width:100%; padding:9px 16px 14px; color:rgba(255,255,255,.88); }
            .ph-dashboard-shortcut-figure { width:min(100%,292px); min-height:42px; margin:0 auto; display:flex; align-items:center; justify-content:center; gap:7px; color:#fff; }
            .ph-dashboard-keys { display:flex; align-items:center; gap:4px; }
            .ph-dashboard-key { min-width:28px; height:24px; padding:0 6px; display:grid; place-items:center; border:1.5px solid rgba(255,255,255,.88); border-radius:6px; font-size:9px; line-height:1; font-weight:700; background:transparent; }
            .ph-dashboard-plus { font-size:13px; opacity:.58; }
            .ph-dashboard-flow { width:22px; height:15px; flex:0 0 auto; animation:phShortcutTravel 1.6s ease-in-out infinite; }
            .ph-dashboard-flow path { fill:rgba(255,255,255,.82); }
            .ph-dashboard-pad { width:48px; height:29px; flex:0 0 auto; animation:phShortcutPulse 1.6s ease-in-out infinite; }
            .ph-dashboard-pad .pad-shell, .ph-dashboard-pad .pad-detail { fill:none; stroke:rgba(255,255,255,.88); stroke-width:1.5px; vector-effect:non-scaling-stroke; stroke-linecap:round; stroke-linejoin:round; }
            .ph-dashboard-shortcut-title { margin-top:3px; text-align:center; font-size:14px; line-height:1.3; font-weight:650; }
            .ph-dashboard-shortcut-copy { width:calc(100% - 42px); margin:6px auto 0; max-width:278px; text-align:center; color:rgba(255,255,255,.58); font-size:12px; line-height:1.4; }
          `}</style>
          <div className="ph-dashboard-shortcut">
            <div className="ph-dashboard-shortcut-figure" aria-hidden="true">
              <div className="ph-dashboard-keys">
                <span className="ph-dashboard-key">CTRL</span><span className="ph-dashboard-plus">+</span>
                <span className="ph-dashboard-key">ALT</span><span className="ph-dashboard-plus">+</span>
                <span className="ph-dashboard-key">P</span>
              </div>
              <svg className="ph-dashboard-flow" viewBox="0 0 28 18" focusable="false">
                <path d="M1 7.25h18.4l-4.2-4.2L17.25 1 25 8.75l-7.75 7.75-2.05-2.05 4.2-4.2H1z" />
              </svg>
              <svg className="ph-dashboard-pad" viewBox="0 3 24 18" focusable="false">
                {/* Lucide Gamepad2, ISC; see quick_settings/THIRD-PARTY-NOTICES.md. */}
                <path className="pad-shell" d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z" />
                <path className="pad-detail" d="M6 11h4M8 9v4M15 12h.01M18 10h.01" />
              </svg>
            </div>
            <div className="ph-dashboard-shortcut-title">{local.dashboardShortcut}</div>
            <div className="ph-dashboard-shortcut-copy">{local.dashboardSteamInput}</div>
          </div>
        </PanelSectionRow>
      </PanelSection>}

      <PanelSection title={local.mode}>
        <PanelSectionRow>
          <style>{`
            .ph-mode-actions{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;width:100%;box-sizing:border-box;padding:4px 0 10px}
            .ph-mode-actions .ph-mode-action{width:100%!important;min-width:0!important;max-width:none!important;height:96px!important;padding:10px 6px!important;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;transform:none!important}
            .ph-mode-action-icons{height:32px;display:flex;align-items:center;justify-content:center;gap:7px;font-family:'Segoe Fluent Icons','Segoe MDL2 Assets';font-size:30px;font-weight:400;line-height:1}
            .ph-mode-action-label{display:grid;grid-template-rows:repeat(2,1.2em);width:100%;text-align:center;font-size:13px;line-height:1.2;white-space:normal;overflow-wrap:anywhere}
          `}</style>
          <Focusable className="ph-mode-actions" flow-children="row">
            <DialogButton className={`ph-mode-action${status?.currentMode === "Gaming" ? " on" : ""}`} aria-pressed={status?.currentMode === "Gaming"} disabled={busy || !status} onClick={() => confirmModeSwitch("gaming", () => { void run("/mode/gaming/switch", local.gamingMode); })}>
              <span className="ph-mode-action-icons" aria-hidden="true">{'\uE7FC'}</span>
              <ModeButtonLabel mode="gaming" />
            </DialogButton>
            <DialogButton className={`ph-mode-action${status?.currentMode === "Desktop" ? " on" : ""}`} aria-pressed={status?.currentMode === "Desktop"} disabled={busy || !status} onClick={() => confirmModeSwitch("desktop", () => { void run("/mode/desktop/switch", local.desktopMode); })}>
              <span className="ph-mode-action-icons" aria-hidden="true"><span>{'\uE765'}</span><span style={{fontSize:24}}>{'\uE962'}</span></span>
              <ModeButtonLabel mode="desktop" />
            </DialogButton>
          </Focusable>
        </PanelSectionRow>
        <PanelSectionRow>
          <DropdownItem
            label={local.defaultStartup}
            bottomSeparator="none"
            disabled={busy || !status}
            rgOptions={defaultOptions}
            selectedOption={status?.defaultMode ?? "Desktop"}
            onChange={setDefault}
          />
        </PanelSectionRow>
      </PanelSection>

    </>} store={<PanelSection>
        <PanelSectionRow>
          <PluginStoreIntro description={getPlayhubDiscoverCopy(locale)[1]} button={<ButtonItem bottomSeparator="none" layout="below" onClick={openPluginStore}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
              <TbShoppingBag aria-hidden="true" />
              <span>Plugin Store</span>
            </span>
          </ButtonItem>} />
        </PanelSectionRow>
      </PanelSection>
    } controller={<PanelSection>
        <TranslationControllerToggle locale={locale} />
        <PanelSectionRow>
          <ToggleField
            bottomSeparator="none"
            label={local.haptics}
            description={local.hapticsDescription}
            checked={hapticsEnabled}
            onChange={(enabled: boolean) => {
              configureNavigationHaptics({ enabled });
              saveHapticSettings({ navigationHapticsEnabled: enabled });
            }}
          />
        </PanelSectionRow>
        {hapticsEnabled && (
          <PanelSectionRow>
            <SliderField
              bottomSeparator="none"
              label={local.hapticsIntensity}
              value={hapticsIntensity}
              min={5}
              max={100}
              step={5}
              valueSuffix="%"
              showValue
              onChange={(intensity: number) => {
                const value = Math.max(5, Math.min(100, Math.round(intensity)));
                configureNavigationHaptics({ intensity: value });
                saveHapticSettings({ navigationHapticsIntensity: value });
              }}
            />
          </PanelSectionRow>
        )}
      </PanelSection>} settings={<PlayhubQamToggle locale={locale} />} /></>
  );
}

const EWindowBringToFront_AndForceOS = 1;

// ---------------------------------------------------------------------------

// Batch 1 (Auto-Completed): a Steam store by its global name (Decky 3, stable Steam), else through the Decky 3/4
// module lookups (steamModules.ts). Undefined when neither finds it; the feature then waits for the next try.
function steamStore(globalName: string, is: (value: any) => boolean): any {
  const check = (value: any) => { try { return !!value && typeof value === "object" && is(value); } catch { return false; } };
  try { const value = (window as any)[globalName]; if (check(value)) return value; } catch { /* fall through */ }
  const module = findModule(DFL, (candidate: any) => {
    try { return check(candidate) || (!!candidate && typeof candidate === "object" && Object.values(candidate).some(check)); } catch { return false; }
  });
  if (check(module)) return module;
  try { return module && typeof module === "object" ? Object.values(module).find(check) : undefined; } catch { return undefined; }
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([work, new Promise<undefined>(resolve => window.setTimeout(() => resolve(undefined), ms))]);
}

// 3.5.2 (speed): each hook's install time is kept for the load cost (coreLoadCost.ts, the UI Tour's "Load cost" line).
function installOptionalHook(name: string, install: () => () => void): () => void {
  const began = performance.now();
  try { return install(); }
  catch (error) {
    console.warn(`[Playhub] ${name} unavailable; continuing startup`, error);
    return () => {};
  }
  finally { loadStep(name, performance.now() - began); }
}

export default definePlugin(() => {
  markFactoryStart(LOADED_AT);
  // 3.5.2 (Mark V, speed: docs/eternal/CORE-UI.md, "3.5.2 4K icons and speed"): the hooks the first screen does not need
  // (deferHook) are installed after Core is ready, a few at a time in idle slices (coreDeferredStart.ts); a page that
  // needs one before its turn runs it when its route first opens. Everything else installs here, as before.
  const deferredStart = createDeferredStart(window as any, {
    onStep: (name, ms) => loadStep(name, ms, true),
    onSettled: () => markSettled(),
    warn: (name, error) => console.warn(`[Playhub] ${name} unavailable; continuing startup`, error),
  });
  const deferHook = (name: string, install: () => () => void): (() => void) => deferredStart.add(name, install);
  // Eternal Core (DECKY-4.md): the pure modules' [class*=] selectors through Steam's class map, so they also match the
  // ES-module client's hashed classes. Each keeps its selector as written if this fails.
  const stopClassSelectors = installOptionalHook("Class-map selectors", () => {
    const classSelectors = checkedClassSelectors((css: string) => (DFL as any).coreClassSelectors?.(css) ?? css);
    setOnboardingSelectorRewriter(classSelectors);
    setSteamSettingsSelectorRewriter(classSelectors);
    return () => { setOnboardingSelectorRewriter(null); setSteamSettingsSelectorRewriter(null); };
  });
  // Mark IV (docs/eternal/STEAM-ONLY.md): Core's Steam menu entries, formerly beside the retired Digital stores route.
  const stopCoreSteamMenu = installOptionalHook("Core Steam menu", () => installCoreSteamMenu(() => currentLocale));
  // 3.5.1 (Mark V): the plugin kit, published once for the companion plugins (rows, focus plates, toggles, toasts).
  const stopEternalKit = installOptionalHook("Eternal kit", () => installEternalKit(window));
  // 3.5.5: version 2 beside it, with the message bus and whenOpened (Big Picture's page read from the main window's route).
  const stopEternalKit2 = installOptionalHook("Eternal kit 2", () => installEternalKit2(window, { route: () => mainPath(window) }));
  // Core UI phase 1 (docs/eternal/CORE-UI.md): Core's look for the global chrome, the Steam menu and Quick Access,
  // with Jarvis's presence orb next to the clock (src/jarvisPresence.ts; fed by the Jarvis hook below).
  const presence = createPresence();
  setJarvisPresence(presence);
  let jarvisLive: { enabled: () => boolean; snapshot: () => { listening: unknown; working: boolean } } | undefined;
  const gameRunning = () => Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) > 0;
  // Core UI phase 2: the Library's icons (the user's own set from %APPDATA%\\GamingMode\\icons, else Core's originals),
  // Core's plugin logos on the Quick Access rail and Core Home's console icons, all only while Core UI is on
  // (docs/eternal/CORE-UI.md). Inside the optional hook: a failure here leaves Core UI off, never the plugin.
  const stopCoreUi = installOptionalHook("Core UI", () => {
    const coreIcons = createIconStore(() => controlCall<[], any>("get_core_icons"), Date.now, message => console.info(message));
    const library = createLibraryDecorator({ icons: coreIcons.get });
    // 3.3.4: the Eternal plugins' glyphs at Steam's own rail size (CoreRailIcon, 30px while Core UI is on).
    const railIcon = (name: string) => {
      const glyph = coreUiSetting.get() ? corePluginGlyph(name) : undefined;
      return glyph ? <CoreRailIcon glyph={glyph} /> : undefined;
    };
    // 3.3.4: CSS Loader's legacy Core themes go off while Core UI is on (coreCssLoader.ts), back on when it is off.
    const legacyThemes = createLegacyThemeGuard({
      backend: action => controlCall<[string], any>("core_ui_legacy_themes", action),
      bridge: {
        name: () => { try { return cssLoaderName((window as any).DeckyPluginLoader?.deckyState?.publicState?.()); } catch { return undefined; } },
        call: (route, ...args) => { const bridge = (window as any).DeckyBackend; return typeof bridge?.call === "function" ? bridge.call(route, ...args) : Promise.reject(new Error("no bridge")); },
      },
      now: Date.now,
      log: message => console.info(message),
    });
    let legacyOn = coreUiSetting.get();
    const legacyTimer = window.setTimeout(() => { if (coreUiSetting.get()) void legacyThemes.disable(); }, 8000);
    const stopLegacy = coreUiSetting.subscribe(() => {
      const on = coreUiSetting.get();
      if (on === legacyOn) return;
      legacyOn = on;
      void (on ? legacyThemes.disable() : legacyThemes.restore());
    });
    // 3.3.4: the Core UI snapshot (coreUiSnapshot.ts): written a few seconds after Core UI applies, when each surface
    // first opens, and from Quick Access > Core > Look.
    let runtime: any;
    const probe = createSnapshotProbe({
      now: Date.now, version: "", styleId: CORE_UI_STYLE_ID, main: () => window.document,
      sheet: () => runtime?.sheet?.(),
      extra: () => ({
        diagnostics: runtime?.diagnostics?.(),
        icons: { store: coreIcons.status(), library: library.report() },
        cssLoader: { loaded: !!cssLoaderName((window as any).DeckyPluginLoader?.deckyState?.publicState?.()), legacy: legacyThemes.report(),
          styleTags: steamUiDocuments(window, (DFL as any).Router).map(doc => { try { return doc.head.querySelectorAll("style").length; } catch { return 0; } }) },
        settings: { coreUi: coreUiSetting.get() },
        // 3.4.17 (U11): why Quick Access's Plugins tab was last kept or removed, and whether the projection gave up.
        deckyTab: { filter: deckyTabFilterState(), projectionDisabled: isDeckyTabProjectionDisabled() },
        // 3.3.13: what Core noted (power menu tokens, game menu refusals, the Settings guard) and the Steam menu's items.
        notes: coreNotes(),
        steamMenuItems: (window as any)[STEAM_MENU_ITEMS_KEY],
        // 3.4.11: what the Settings merge saw in Steam's list (routes, identifiers, which page each category joined).
        settingsMerge: { ...settingsMergeStatus },
      }),
      write: json => controlCall<[string], any>("save_core_ui_snapshot", json),
      log: message => console.info(message),
    });
    // 3.4.24 (AD15, AD17): plus the documents handed in (the game overlay's menu windows).
    setCoreUiSnapshotControl({ saveNow: extra => probe.saveNow(withExtraDocs(steamUiDocuments(window, (DFL as any).Router), extra)),
      captureNow: (reason, extra) => probe.captureNow(withExtraDocs(steamUiDocuments(window, (DFL as any).Router), extra), reason),
      // 3.4.26 (AN9): the game overlay's snapshot (core-ui-snapshot-ingame-<stamp>.json).
      saveInGame: (extra, why) => probe.saveInGame(withExtraDocs(steamUiDocuments(window, (DFL as any).Router), extra), why) });
    const stopLook = installCoreUi({ ui: DFL, decorate: library.decorate, undecorate: library.undecorate, probe, onRuntime: value => { runtime = value; }, orb: {
    state: () => {
      const live = jarvisLive?.snapshot();
      return orbState({ enabled: jarvisLive?.enabled() === true, listening: !!live?.listening, working: live?.working === true,
        readyUntil: presence.readyUntil(), now: Date.now(), gameRunning: gameRunning() });
    },
    subscribe: presence.subscribe,
  } });
    setQamPluginIconFallback(railIcon);
    setCoreHomeIcons(coreIcons.get);
    // 3.3.10: the Achievements tab on Home reads Steam's achievement progress cache (closest to 100%).
    setAchievementProgressSource(() => steamStore("appAchievementProgressCache", value => !!value.m_achievementProgress));
    // 3.3.15 (Home review F1): where Options looks for the game menu it opened, and the words of Core's own menu.
    setGameMenuDocuments(() => steamUiDocuments(window, (DFL as any).Router));
    setGameMenuWords(appid => { const text = coreHomeCopy(currentLocale); let title = ""; try { title = String((window as any).appStore?.GetAppOverviewByAppID?.(appid)?.display_name ?? ""); } catch { title = ""; } return { title, play: text.play, openGame: text.openGame }; });
    const stopRailIcons = coreUiSetting.subscribe(() => { setQamPluginIconFallback(railIcon); void coreIcons.refresh(true); });
    // 3.4.19 (W12): the cover-focus edge guard and neighbour-dim scope (coreCoverEdge.ts), part of Core UI.
    let stopCoverEdge: () => void = () => {};
    try {
      stopCoverEdge = installCoverEdgeGuard({
        docs: () => steamUiDocuments(window, (DFL as any).Router),
        steamCovers: () => { const maps = (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; const box = maps?.portrait?.LibraryItemBox; return typeof box === "string" && box ? ["." + box.trim().split(/\s+/)[0]] : []; },
        footer: () => { try { return targetSelectors((window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}, "footer", true); } catch { return []; } },
        // 3.4.19 (W21): the Library strip's title follows the focused cover.
        // 3.4.26 (AM15): a focused coverless cover also teaches the stylesheet Steam's name overlay (learnFocusedCoverless3426).
        onFocus: (doc, tile) => setLibraryStripTitle(doc, tile, appid => { try { return (window as any).appStore?.GetAppOverviewByAppID?.(appid); } catch { return undefined; } }) ?? learnFocusedCoverless3426(tile),
      });
    } catch (error) { console.warn("[Core] cover edge guard not installed", error); }
    // 3.4.20 (X12): no focus animation on a page load or a tab switch, only when the user moves the focus (coreSettleGuard.ts).
    let stopSettle: () => void = () => {};
    try {
      stopSettle = installSettleGuard({
        docs: () => steamUiDocuments(window, (DFL as any).Router),
        covers: () => { const maps = (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; const box = maps?.portrait?.LibraryItemBox; return typeof box === "string" && box ? ["." + box.trim().split(/\s+/)[0]] : []; },
      });
    } catch (error) { console.warn("[Core] settle guard not installed", error); }
    // 3.4.26 (AN2): Steam's Library Filters dialog is marked as it mounts (coreLibraryFilters3426.ts), in every Big Picture
    // document Core styles; a document that appears later is watched from the next look (every 5 s, attach only).
    const filterWatches = new Map<any, () => void>();
    const watchFilters = () => { try { for (const doc of steamUiDocuments(window, (DFL as any).Router)) if (doc && !filterWatches.has(doc)) filterWatches.set(doc, watchLibraryFilters(doc, () => mainPath(window))); } catch { /* Next look. */ } };
    watchFilters();
    const filterTimer = window.setInterval(watchFilters, 5000);
    const stopFilters = () => { window.clearInterval(filterTimer); for (const stop of filterWatches.values()) stop(); filterWatches.clear(); };
    return () => { stopFilters(); stopSettle(); stopCoverEdge(); stopRailIcons(); stopLegacy(); window.clearTimeout(legacyTimer); setCoreUiSnapshotControl(undefined); setQamPluginIconFallback(undefined); stopLook(); };
  });
  // 3.3.12: Core's parts of the game view: How long to beat, the Favorite star, the ROM page's card (coreGamePage.tsx).
  const stopCoreGamePage = deferHook("Core game view", installCoreGamePage);
  // UI Tour: a tour Steam's interface reloaded on is closed and offered to resume (CoreUiTourPanel.tsx); 3.4.2: the same
  // hook offers the tour once after Core updated itself (coreUpdatePrompt.ts).
  const stopUiTourRecovery = deferHook("UI Tour recovery", () => installUiTourRecovery(() => currentLocale));
  // Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check after every update, at an idle moment.
  const stopCoreCheck = deferHook("Core check", () => installCoreCheck(() => currentLocale));
  // 3.5.5: the update check once after every update (under ten seconds, invisible when it passes), and the Steam beta
  // check after every Steam client update at an idle moment (core3505Smoke.ts, core3505SteamLab.ts).
  const stopUpdateCheck = deferHook("Update check", () => installUpdateCheck(() => currentLocale));
  const stopSteamLab = deferHook("Steam beta check", () => installSteamLab(() => currentLocale));
  // 3.5.6: the performance overlay's LSFG pill follows the running game's own Lossless Scaling profile (coreQuickOverlay.ts).
  const stopOverlayLsfg = deferHook("Overlay LSFG", () => watchOverlayLsfg({
    runningApp: () => Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0),
    lsfg: appId => controlCall<[number], any>("core_overlay_lsfg", appId),
  }));
  // 3.5.7 (HDR palette, core3507HdrRuntime.ts): the agent's HDR state for Core's sheet, live.
  const stopHdrPalette = deferHook("HDR palette", () => installHdrPalette({ log: line => console.info(line) }));
  // 3.3.13: back from Steam's controller configurator, the controller drives Big Picture again (coreConfiguratorReturn.ts).
  const stopConfiguratorReturn = deferHook("Configurator return", () => installConfiguratorReturn(window, line => coreNote("configurator-return", line)));
  // 3.3.13 (item 11): the avatar ring: download arc, Jarvis listening, low controller battery (coreAvatarRing.ts).
  // 3.4.20 (X24): the Search page's pill (placeholder, clear, Jarvis's voice chip), its title + count strip, its settle guard.
  const stopSearchPage = deferHook("Search page", () => installSearchPage({
    docs: () => steamUiDocuments(window, (DFL as any).Router), maps: () => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } },
    locale: () => currentLocale,
    talk: () => { const jarvis = jarvisRuntime(); return jarvis && jarvisLive?.enabled() !== false ? () => { void jarvis.start("talk"); } : undefined; } }));
  // 3.4.26 (AE5/AC7): driven by Core's one download source (coreDownloadSource3426.ts: Steam + ROM, else Steam).
  const stopAvatarRing = installOptionalHook("Avatar ring", () => {
    const downloads = sharedDownloadSource(window, line => coreNote("downloads-source", line));
    const stop = installAvatarRing(window, () => steamUiDocuments(window, (DFL as any).Router), () => !!jarvisLive?.snapshot()?.listening || jarvisLive?.snapshot()?.working === true, undefined, downloads.source);
    return () => { stop(); downloads.release(); };
  });
  // 3.4.25 (AE1, AE3, AE5, AE7): the wake bloom, the download ring's flash, Jarvis's halo and Nova's (AE3) progress source.
  const stopMotion3425 = installOptionalHook("Core motion", () => {
    setNovaProgress3425({
      cached: appId => steamStore("appAchievementProgressCache", value => !!value.m_achievementProgress)?.m_achievementProgress?.mapCache?.get?.(appId),
      fetch: async appId => { const apps = (window as any).SteamClient?.Apps; return typeof apps?.GetMyAchievementsForApp === "function" ? apps.GetMyAchievementsForApp(String(appId)) : undefined; },
    });
    const downloads = sharedDownloadSource(window); // 3.4.26: AE5 from the combined Steam + ROM downloads
    const stop = installMotion3425Events({ host: window, mainDoc: bigPictureDoc, listening: () => !!jarvisLive?.snapshot()?.listening,
      listenState: () => controlCall<[], any>("core_jarvis_listen_state"), downloads: downloads.source });
    return () => { stop(); downloads.release(); setNovaProgress3425(undefined); };
  });
  // 3.4.3 (docs/eternal/UPDATES.md, coreUpdates.ts): one notice for everything waiting (Core and the owner's plugins),
  // checked while Core runs (start, every few hours, wake, back from a game), never during a game. Pressing it opens the
  // Core Dashboard at Updates. Nothing in it sends anyone to the desktop.
  const stopUpdateNotice = deferHook("Update notice", () => installUpdateNotice({
    core: () => controlCall<[], unknown>("core_update_state"),
    forks: () => controlCall<[boolean], unknown>("core_plugin_updates", false),
    // 3.4.5: rows Decky has already installed at the release's version never count as waiting.
    parseForks: answer => settleForks(parseForkRows(answer), readInstalledPlugins()),
    inGame: () => {
      const steam = (window as any).SteamUIStore;
      return Number(steam?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0) > 0 || steam?.IsAnyAppRunning?.() === true;
    },
    ready: () => {
      const steam = (window as any).SteamUIStore;
      const store = steam?.WindowStore ?? (DFL as any).Router?.WindowStore;
      const main = store?.GamepadUIMainWindowInstance;
      const browser = main?.BrowserWindow ?? main?.m_BrowserWindow;
      try { return main?.IsMainGamepadUIWindow?.() === true && main?.IsGamepadUIOverlayWindow?.() !== true && browser?.closed !== true; }
      catch { return false; }
    },
    read: () => window.localStorage.getItem("core.update-notice.seen"),
    write: value => window.localStorage.setItem("core.update-notice.seen", value),
    notify: (items: WaitingItem[]) => {
      toaster.toast({ title: "Core", body: fillCopy(coreUpdatesCopy(currentLocale).notice, { list: itemList(items) }),
        onClick: () => { openDashboardAt("updates"); } } as any);
    },
    now: () => Date.now(),
    random: () => Math.random(),
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer as number),
    onWake: listener => {
      try {
        const registration = (window as any).SteamClient?.System?.RegisterForOnResumeFromSuspend?.(listener);
        return () => { try { registration?.unregister?.(); } catch { /* Gone. */ } };
      } catch { return undefined; }
    },
    log: line => console.info(line),
  }));
  // 3.4.3: after Core updated (or went back) from the TV, Big Picture returns to Home and says how it went, once.
  const stopUpdateReturn = installOptionalHook("Update return", () => {
    let alive = true;
    const timer = window.setTimeout(() => {
      void controlCall<[], unknown>("core_update_state").then(answer => {
        const view = parseCoreUpdate(answer);
        const result = view?.result;
        if (!alive || !result) return;
        const key = `${result.version}|${result.ok}|${result.rollback}|${result.error ?? ""}|${(answer as any)?.result?.at ?? ""}`;
        try { if (window.localStorage.getItem("core.update-return") === key) return; window.localStorage.setItem("core.update-return", key); } catch { /* Shown once this session. */ }
        const text = coreUpdatesCopy(currentLocale);
        const body = result.ok ? fillCopy(result.rollback ? text.rolledBack : text.updated, { version: result.version })
          : fillCopy((text as any)[`error_${String(result.error ?? "unexpected").replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase())}`] ?? text.error_unexpected, { version: result.version });
        try { if (Number((window as any).SteamUIStore?.MainRunningAppID ?? 0) === 0) Navigation?.Navigate?.("/library/home"); } catch { /* Stay. */ }
        // A plain update is announced by the UI Tour prompt ("Core updated to 3.4.3. Run the UI Tour?", coreUpdatePrompt.ts).
        if (result.ok && !result.rollback) return;
        toaster.toast({ title: "Core", body, ...(result.ok ? {} : { onClick: () => { openDashboardAt("updates"); } }) } as any);
      }).catch(() => {});
    }, 6000);
    return () => { alive = false; window.clearTimeout(timer); };
  });
  // 3.4.3: the Core Dashboard is the one system hub (dashboardSections.ts): Quick Access's "All settings" and "Health"
  // and the update notice open it at their section; the Settings and Health pages reuse Quick Access's own parts.
  const stopDashboardHub = installOptionalHook("Dashboard hub", () => {
    // 3.4.17 (G8): the Dashboard is gone; Apps and Usage open in their new homes.
    const stopApps = registerSectionOpener("apps", openAppsTab);
    const stopUsage = registerSectionOpener("usage", openUsagePane);
    const stopOpener = () => { stopApps(); stopUsage(); };
    // 3.4.15 (item 20): "Settings" anywhere in Core opens Steam Settings > Core, the one settings menu.
    const stopLink = registerSettingsLink(category => openCoreSettings(category));
    const stopShown = registerSettingsPageShown(category => settingsPageShown(category));
    const stopPanes = registerDashboardPanes({
      settings: ({ category }) => <Content origin="decky" view="page" category={category} />,
      health: ({ locale }) => <HealthSection locale={locale} page={true} />,
    });
    return () => { stopOpener(); stopLink(); stopShown(); stopPanes(); };
  });
  // Mark III: prove to the agent that Decky's UI loaded, and keep a Core Repair tile in the library.
  // Batch 1: the beat's answer may carry a bedtime reminder, shown once with Steam's toaster (it appears over games).
  const seenToasts = new Set<string>();
  // Batch 2 (B13): when Steam last saw controller input here; the beat carries it for sleep after streaming.
  let localInput: ReturnType<typeof installLocalInputWatch> | undefined;
  const stopLocalInput = deferHook("Local input watch", () => {
    localInput = installLocalInputWatch({ input: () => (window as any).SteamClient?.Input, now: () => Date.now() });
    return localInput.stop;
  });
  // 3.3.11: the back buttons and trackpads in Steam's menus (coreMenuInput.ts), only outside games.
  // 3.3.15 (in-game review I4): a walkthrough button on Steam's Guides page (coreGuides.tsx).
  const stopGuidesWalkthrough = installOptionalHook("Guides walkthrough", () => installGuidesWalkthrough(() => currentLocale));
  // 3.4.26 (AN5, AO 7): one download queue (Steam + The Collector's ROMs), the combined progress for the avatar ring
  // (window.__coreDownloadProgress) and Core's hero card and ROM rows on Steam's Downloads page.
  const stopDownloadsHub = installOptionalHook("Downloads hub", () => { const hub = installDownloadsHub(window); return () => hub.stop(); });
  const stopDownloadsLayer = installOptionalHook("Downloads layer", () => installDownloadsLayer(() => currentLocale));
  // 3.4.8 (QUEUE item 66, approved): Core's settings inside Steam's own Settings page (coreSettingsMerge.tsx).
  const stopSettingsMerge = installOptionalHook("Settings merge", () => installSettingsMerge(() => currentLocale));
  // 3.3.17: "Walkthrough on YouTube" in Steam's in-game menu: the row (StoreDigitalPortal.tsx, coreMenuEntries.ts) and
  // its navigation in Big Picture's and the game overlay's windows (coreGuides.tsx installWalkthroughMenu).
  const stopWalkthroughMenu = deferHook("Walkthrough menu", () => { const popups = popupDocuments(); return installWalkthroughMenu(() => steamUiDocuments(window, (DFL as any).Router, popups), window); });
  // 3.3.15: the Store theme follows "Store theme" AND "Core UI" (coreStoreTheme.ts, main.py store_theme_set).
  const stopStoreTheme = installOptionalHook("Store theme", () => installStoreThemeSync(storeThemeSetting, coreUiSetting, on => controlCall<[boolean], unknown>("store_theme_set", on)));
  // 3.3.15 (QAM review Q9): Decky's toasts in Steam's history: no "Unsupported Installation", no repeats, progress lines
  // not kept (coreToastFilter.ts).
  // 3.3.18: where pop-up notifications appear (Quick Access > Core > Look); Steam's toast window moves with the setting.
  // 3.3.19: off until it works on a live client (coreToastPosition.ts TOAST_POSITION_READY); a saved place goes back to Steam's.
  if (!TOAST_POSITION_READY) { try { toastPositionSetting.set(DEFAULT_TOAST_POSITION); } catch { /* Quiet. */ } }
  const stopToastPosition = !TOAST_POSITION_READY ? (() => {}) : installOptionalHook("Toast position", () => installToastPosition({
    setting: toastPositionSetting,
    main: () => { try { return (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; } },
    owners: main => onboardingBrowserViewOwners(main),
    insets: main => {
      const maps = (() => { try { return (window as any)[CORE_UI_CLASS_MAPS_KEY]?.() ?? {}; } catch { return {}; } })();
      const box = (target: string) => { for (const selector of targetSelectors(maps, target, true)) { try { const el = main.querySelector(selector); const r = el?.getBoundingClientRect(); if (r && r.height > 0) return r; } catch { /* Next. */ } } return undefined; };
      const header = box("header"), footer = box("footer"), height = main.defaultView?.innerHeight ?? 0;
      return { top: header ? Math.max(0, header.bottom) : undefined, bottom: footer && height ? Math.max(0, height - footer.top) : undefined };
    },
    every: { start: (callback, ms) => window.setInterval(callback, ms), stop: handle => window.clearInterval(handle) },
    log: line => console.info(line),
  }));
  // 3.4.5: Core's notifications and launch screen, folded in from Playhub Notifications and Launch Curtain
  // (coreFoldRuntime.ts); each stands down while its standalone plugin is still loaded.
  const stopCoreFold = installOptionalHook("Core notifications and launch screen", () => installCoreFold(() => currentLocale, toast => toaster.toast({ title: toast.title, body: toast.body, duration: 6000 })));
  // 3.5.1 (Mark V): RetroAchievements unlocks as Core toasts, read from The Collector's achievements bridge every 6 s
  // while a ROM game runs (coreRaToasts.ts); the Web API key never leaves The Collector.
  const stopRaToasts = deferHook("RetroAchievements toasts", () => { const toaster3501 = installRaToasts({
    bridge: () => collectorBridge(window), romRunning: () => romGameRunning(window), storage: () => { try { return window.localStorage; } catch { return undefined; } },
    show: payload => showCoreToast(payload), now: () => Date.now(),
    every: { start: (callback, ms) => window.setInterval(callback, ms), stop: handle => window.clearInterval(handle) },
    log: line => console.info(line),
  }); return () => toaster3501.stop(); });
  // 3.5.4 (Mark V): console achievements from RPCS3, shadPS4 and Xenia on this PC (Core3504AchieveUi.tsx): Core toasts while
  // a shortcut game runs, the ROM page's trophies card. RetroAchievements stays above, through The Collector.
  const stopLocalAchievements = deferHook("Console achievements", () => installLocalAchievements(() => currentLocale, payload => showCoreToast(payload)));
  // 3.5.5: the one place raw errors become Core's words (core3505ErrorsRuntime.ts); a plugin's raw-error toast is rewritten
  // on its way through the filter below.
  const stopErrorToasts = installOptionalHook("Error toasts", () => installErrorToasts(() => currentLocale, () => !!jarvisRuntime() && jarvisLive?.enabled() !== false));
  const stopToastFilter = installOptionalHook("Toast filter", () => installToastFilter(window, (() => { try { return window.localStorage; } catch { return undefined; } })(), undefined, () => doNotDisturb.get(), data => rewritePluginToast(data, toastText)) ?? (() => {}));
  // 3.5.5: Search everything's block on Steam's Search page (CoreSearch3505.tsx).
  const stopSearchEverything = installOptionalHook("Search everything", () => installSearchEverythingPage(() => currentLocale));
  // 3.3.15 (rest-of-pages review S2): Settings > System's empty Updates heading shows where Steam's updates stand under
  // Core's gate (coreSteamSettingsGuard.ts); read every minute, the same answer as Quick Access's Steam update card.
  const stopUpdateLine = deferHook("Settings update line", () => {
    const read = () => { try { void Promise.resolve(controlCall<[], SteamUpdateState>("core_steam_update")).then((state: SteamUpdateState | undefined) => {
      // 3.4.3 (E5): one proper sentence (was "Steam updates: Steam is up to date · Quick Access › Core").
      setCoreUpdateLine(state ? settingsUpdateSentence(currentLocale, steamUpdateLine(state, currentLocale)) : "");
    }).catch(() => undefined); } catch { /* No backend yet: the next minute's read. */ } };
    let timer: number | undefined;
    const loop = () => { read(); timer = window.setTimeout(loop, 60000); };
    loop();
    return () => { if (timer !== undefined) window.clearTimeout(timer); };
  });
  // 3.3.15 (game pages review, item 6): the first navigation press after the trackpads hands navigation back (coreNavRestore.ts).
  const stopMenuInput = installOptionalHook("Menu input", () => {
    let navRestore: ReturnType<typeof installNavRestore> | undefined;
    try { navRestore = installNavRestore(window, line => coreNote("nav-restore", line)); } catch { navRestore = undefined; }
    const stop = installMenuInput({
      input: () => (window as any).SteamClient?.Input,
      enabled: menuInputSetting.get,
      runningAppId: () => Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0),
      navController: steamNavigationController,
      send: (dx, dy, buttons) => controlCall<[number, number, string[]], unknown>("core_pointer_input", dx, dy, buttons),
      pointerStarted: () => navRestore?.pointerStarted(),
      restoreNavigation: () => { navRestore?.restoreNavigation(); },
    });
    return () => { stop(); navRestore?.stop(); };
  });
  // 3.4.26 (AR1): Steam button + R1 outside games takes Core's screenshot of Big Picture (coreCapture3426.ts); in a game
  // Steam's own chord does it and Core stays out of the way.
  const stopCapture3426 = deferHook("Core screenshot", () => installCoreCapture({
    input: () => (window as any).SteamClient?.Input,
    runningAppId: () => Number((window as any).SteamUIStore?.MainRunningAppID ?? (DFL as any).Router?.MainRunningAppID ?? 0),
    take: () => { const copy = captureCopy(currentLocale); return controlCall<[string, string], any>("core_screenshot", copy.saved, copy.where); },
    sound: () => ({ sounds: captureFoldState.get().notify.sounds !== false, quiet: doNotDisturb.get() }),
    now: () => Date.now(),
    log: line => console.info(line),
    feedback: result => {
      if (result.shutter) playShutter(window);
      const copy = captureCopy(currentLocale);
      if (result.toast === "steam-saved") toaster.toast({ title: copy.saved, body: copy.where, duration: 5000, playSound: false,
        ...(result.thumb ? { logo: <img src={`data:image/jpeg;base64,${result.thumb}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> } : {}) });
      else if (result.toast === "failed") toaster.toast({ title: copy.failed, body: copy.failedBody, duration: 5000 });
    },
  }));
  const showHeartbeatToast = (answer: unknown) => {
    const toast = heartbeatToast(answer, seenToasts);
    if (!toast) return;
    toaster.toast({ title: toast.title, body: toast.body, playSound: !toast.quiet, duration: 8000 });
    // 3.5.3: the game the PC slept with is gone: Big Picture goes Home (the toast says why).
    if (wakeToastGoesHome(toast.id)) { try { (DFL as any).Navigation?.Navigate?.("/library/home"); } catch { /* Stay where Steam is. */ } }
  };
  const stopCoreHeartbeat = deferHook("Core heartbeat", () => installCoreHeartbeat({
    beat: () => {
      const ago = localInput?.secondsAgo();
      return ago === undefined ? controlCall<[], unknown>("core_heartbeat") : controlCall<[number], unknown>("core_heartbeat", ago);
    },
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer as number),
    onAnswer: answer => showHeartbeatToast(answer),
  }));
  // 3.5.3 (Living room): the agent decides what a wake means (the game back in front with "Welcome back", or Home when the
  // game did not survive the sleep) and hands the toast over in a heartbeat answer; after Steam's resume event the plugin
  // asks at once and a few times after, instead of waiting for the 30 s beat.
  const stopWakeBeats = installOptionalHook("Wake beats", () => {
    const timers: number[] = [];
    const beat = () => { void controlCall<[], unknown>("core_heartbeat").then(answer => showHeartbeatToast(answer)).catch(() => {}); };
    let registration: any;
    try {
      registration = (window as any).SteamClient?.System?.RegisterForOnResumeFromSuspend?.(() => {
        for (const delay of WAKE_BEATS_MS) timers.push(window.setTimeout(beat, delay));
      });
    } catch { /* The 30 s beat still carries the toast. */ }
    return () => { for (const timer of timers) window.clearTimeout(timer); try { registration?.unregister?.(); } catch { /* Gone. */ } };
  });
  // Batch 1 (B9): games at 100% achievements join the Steam collection "Completed" (src/autoCompleted.ts).
  let completedSettings: { at: number; value: CompletedSettings } | undefined;
  const stopAutoCompleted = deferHook("Auto-Completed", () => installAutoCompleted({
    settings: async () => {
      if (completedSettings && Date.now() - completedSettings.at < 300000) return completedSettings.value;
      const value = settingsFrom(await controlCall<[], unknown>("core_completed_settings").catch(() => undefined));
      completedSettings = { at: Date.now(), value };
      return value;
    },
    progress: async appId => {
      const cache = steamStore("appAchievementProgressCache", value => !!value.m_achievementProgress);
      let progress = progressFrom(cache?.m_achievementProgress?.mapCache?.get?.(appId));
      if (!isComplete(progress)) {
        const apps = (window as any).SteamClient?.Apps;
        if (typeof apps?.GetMyAchievementsForApp === "function") {
          const answer = progressFrom(await withTimeout(Promise.resolve(apps.GetMyAchievementsForApp(String(appId))), 5000).catch(() => undefined));
          if (answer) progress = answer;
        }
      }
      return progress;
    },
    collections: () => steamStore("collectionStore", value => typeof value.GetCollection === "function" && "userCollections" in value),
    overview: appId => steamStore("appStore", value => typeof value.GetAppOverviewByAppID === "function")?.GetAppOverviewByAppID?.(appId),
    register: callback => {
      const sessions = (window as any).SteamClient?.GameSessions;
      if (typeof sessions?.RegisterForAchievementNotification !== "function") return undefined;
      const registration = sessions.RegisterForAchievementNotification(callback);
      return () => registration?.unregister?.();
    },
    recent: () => recentGames(steamStore("appStore", value => typeof value.GetAppOverviewByAppID === "function")?.allApps, Date.now()),
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer as number),
    now: () => Date.now(),
    readSweep: () => Number(window.localStorage.getItem("core.completed.sweep") ?? 0),
    writeSweep: at => window.localStorage.setItem("core.completed.sweep", String(at)),
    report: (appId: number, outcome: CompletedOutcome) => { void controlCall<[number, string], unknown>("core_completed_report", appId, outcome).catch(() => undefined); },
  }));
  // Batch 2 (B7): swipe typing on Steam's keyboard, adapted from VaporType (MIT; src/swipeTyping.ts). Its keyboard files
  // ship in dist/keyboard/; Decky 3/4 lookups through steamModules.ts.
  const stopSwipeTyping = deferHook("Swipe typing", () => {
    const typing = createSwipeTyping({
      load: () => controlCall<[], TypingBackendState>("core_typing_load"),
      setEnabled: on => controlCall<[boolean], { enabled?: unknown }>("core_typing_set_enabled", on),
      saveWords: (payload, epoch) => controlCall<[object, number], { saved?: boolean; rev?: number | null; epoch?: number }>("core_typing_save_words", payload, epoch),
      appendLog: (batch, epoch) => controlCall<[{ lines: string[] }, number], { saved?: boolean; epoch?: number }>("core_typing_append_log", batch, epoch),
      requests: (payload, session) => controlCall<[string, string], { epoch?: number; rev?: number | null; ok?: boolean }>("core_typing_requests", payload, session),
      forget: () => controlCall<[], { epoch?: number; ok?: boolean }>("core_typing_forget"),
      fetchText: async file => {
        const response = await fetch(new URL(file, keyboardBase()).href, { cache: "no-store" });
        if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
        return response.text();
      },
      evaluate: source => (0, eval)(source),
      globals: window as any,
      clientKind: () => steamClientKind(),
      standalone: () => vaporTypeInstalled((window as any).DeckyPluginLoader?.deckyState?.publicState?.()),
      lookups: keyboardLookups(DFL, { findExport, findClassModule }),
      schedule: (callback, delay) => window.setTimeout(callback, delay),
      cancel: timer => window.clearTimeout(timer as number),
      now: () => Date.now(),
      removeStoredWords: () => window.localStorage?.removeItem("oskSwipeUserWords"),
    });
    setSwipeTypingRuntime(typing);
    void typing.start();
    return () => { setSwipeTypingRuntime(undefined); typing.shutdown(); };
  });
  // Jarvis (docs/eternal/JARVIS.md): push-to-talk and the screen helper on controller combos, watched inside Steam
  // (src/jarvisCombos.ts); the agent records, transcribes, answers and takes the screenshot.
  const stopJarvis = installOptionalHook("Jarvis", () => {
    let settings: { enabled: boolean; combos: Partial<Record<ComboKind, string | null>>; tapOpens: boolean } = { enabled: false, combos: {}, tapOpens: true };
    let refresh: number | undefined;
    let stopped = false;
    const load = async () => {
      let state: { enabled?: boolean; combos?: Partial<Record<ComboKind, string | null>>; tapOpens?: boolean } | undefined;
      try { state = await controlCall<[], { enabled?: boolean; combos?: Partial<Record<ComboKind, string | null>>; tapOpens?: boolean }>("core_jarvis_state"); } catch { state = undefined; }
      if (state && typeof state === "object") settings = { enabled: state.enabled === true, combos: state.combos ?? {}, tapOpens: state.tapOpens !== false };
      if (!stopped) refresh = window.setTimeout(() => { void load(); }, 30000);
    };
    const runtime = createJarvisRuntime({
      backend: {
        listenStart: (mode: ListenMode, auto?: boolean) => controlCall<[string, boolean], any>("core_jarvis_listen_start", mode, auto === true),
        listenState: () => controlCall<[], any>("core_jarvis_listen_state"),
        listenStop: (steamTyping: boolean) => controlCall<[boolean], any>("core_jarvis_listen_stop", steamTyping),
        listenCancel: () => controlCall<[], unknown>("core_jarvis_listen_cancel"),
        screen: (question: string) => controlCall<[string], any>("core_jarvis_screen", question),
        type: (text: string) => controlCall<[string], any>("core_jarvis_type", text),
      },
      input: () => (window as any).SteamClient?.Input,
      toast: (title, body) => toaster.toast({ title, body, duration: 8000 }),
      locale: () => currentLocale,
      enabled: () => settings.enabled,
      schedule: (callback, delay) => window.setTimeout(callback, delay),
    });
    setJarvisRuntime(runtime);
    jarvisLive = { enabled: () => settings.enabled, snapshot: () => runtime.snapshot() };
    const stopPresence = runtime.subscribe(() => presence.observe(runtime.snapshot()));
    const watch = installJarvisCombos({
      input: () => (window as any).SteamClient?.Input,
      combos: () => (settings.enabled ? settings.combos : {}),
      onPress: kind => runtime.press(kind),
      // 3.3.5: tap L5+R5 to talk (the game stays on screen; listening ends on a pause or another tap), hold it to open
      // or close Jarvis's Quick Access tab (also over a game). Recording began on the press, so a hold cancels it.
      onRelease: (kind, heldMs) => {
        const action = jarvisRelease(kind, heldMs, settings.tapOpens);
        runtime.release(kind, action);
        if (action !== "open") return;
        toggleJarvisTab({
          menuStore: () => jarvisMenuStore((window as any).SteamUIStore?.WindowStore ?? (DFL as any).Router?.WindowStore, gameRunning() ? 1 : 0),
          navigation: () => (DFL as any).Navigation,
        });
      },
    });
    void load();
    return () => { stopped = true; if (refresh !== undefined) window.clearTimeout(refresh); watch.stop(); stopPresence(); jarvisLive = undefined; setJarvisRuntime(undefined); };
  });
  // Stream mode: tell the agent when Steam streams from this PC (Remote Play, Steam Link, a Steam Frame).
  const stopSteamStreamWatch = deferHook("Core stream watch", () => installSteamStreamWatch({
    remotePlay: () => (window as any).SteamClient?.RemotePlay,
    report: report => controlCall<[boolean, string], unknown>("core_stream_report", report.active, report.device),
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer as number),
  }));
  // 3.3.5: exiting games through Steam. Steam's app lifetime and its Exit Game go to the agent, which closes what a
  // launch leaves running (docs/eternal/CONSOLE-GUARDS.md, "Exiting games").
  const stopGameExitWatch = installOptionalHook("Core game exit watch", () => installGameExitWatch({
    steam: () => (window as any).SteamClient,
    title: appId => String((window as any).appStore?.GetAppOverviewByAppID?.(appId)?.display_name ?? ""),
    lifetime: (appId, running, title) => controlCall<[number, boolean, string], unknown>("core_game_lifetime", appId, running, title),
    // 3.5.8 (the SoulCalibur III freeze): Core's in-game loop stands still while the game closes (core3508.ts exitQuiet3508).
    exitChosen: () => {
      try { (globalThis as any)[EXIT_CHOSEN_KEY_3508] = { at: Date.now(), app: Number((window as any).SteamUIStore?.MainRunningAppID ?? 0) || 0 }; } catch { /* The loop runs as before. */ }
      return controlCall<[], unknown>("core_game_exit_chosen");
    },
  }));
  const coreRepairTileTimer = window.setTimeout(() => {
    void ensureCoreRepairTile({
      info: () => controlCall<[], CoreRepairShortcut>("core_repair_shortcut"),
      apps: () => (window as any).SteamClient?.Apps,
      overview: appId => (window as any).appStore?.GetAppOverviewByAppID?.(appId),
      shortcuts: () => (window as any).appStore?.allApps ?? [],
      read: () => window.localStorage.getItem("core.repair-tile.appid"),
      write: value => window.localStorage.setItem("core.repair-tile.appid", value),
      sleep: ms => new Promise(resolve => window.setTimeout(resolve, ms)),
    }).then(result => { if (result !== "present") console.info(`[Core] Core Repair tile: ${result}`); });
  }, 15000);
  const stopDeckyIpcRecovery = deferHook("Decky IPC recovery", () => installDeckyIpcRecovery({
    scan: () => controlCall<[], IpcFailure[]>("get_decky_ipc_failures"),
    claim: failure => controlCall<[string, string, string], { ok: boolean; name?: string }>("claim_decky_ipc_recovery", failure.folder, failure.session, failure.log),
    reload: name => {
      const bridge = (window as any).DeckyBackend;
      if (typeof bridge?.call !== "function") return Promise.reject(new Error("Decky reload bridge unavailable"));
      return bridge.call("loader/reload_plugin", name);
    },
    schedule: (callback, delay) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer as number),
    warn: error => console.warn("[Playhub] Decky IPC startup recovery unavailable", error),
  }));
  const uninstallCircles = deferHook("Screensaver", () => installCirclesScreensaver(() => currentLocale));
  // Mark IV form: the boot sequence's Core beat after the agent's prelude, and the wake beat (coreBoot.ts).
  const stopCoreBoot = installOptionalHook("Boot sequence", () => installCoreBoot({
    cue: () => controlCall<[], { cue?: BootCue | null }>("core_boot_cue").then(answer => answer?.cue ?? null),
    doc: () => { try { return (window as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document ?? undefined; } catch { return undefined; } },
    log: line => console.info(line),
  }));
  const uninstallOnboarding = installOptionalHook("Onboarding", () => installPlayhubOnboarding(() => currentLocale));
  const uninstallDeckyHost = installOptionalHook("Decky host", () => initDeckyHost(() => controlCall<[], { deckyHostEnabled?: boolean }>("get_panel_preferences")));
  const uninstallQuickSettings = installOptionalHook("Quick settings", installQuickSettings);
  const configuratorReturn = createSteamConfiguratorReturn();
  const uninstallControlledQamFocus = installOptionalHook("QAM focus", () => installControlledQamFocus(
    (app, presentation) => configuratorReturn.admitted(app, presentation, (window as any).SteamClient?.Input),
    (app, proof, browser) => configuratorReturn.nativeAdmitted(app, proof, browser, (window as any).SteamClient?.Input)));
  const uninstallLivePerformance = deferHook("Performance monitor", installLivePerformance);
  // 3.5.4 (item 3, core3504.ts frameToastDue): Core Setup added the user to Performance Log Users; Windows applies it at
  // the next sign-in, which Core says once (per marker) in a toast.
  const stopFrameToast = deferHook("Frame counter notice", () => {
    const check = () => {
      try {
        const state = coreOverlayDriver()?.read();
        const access = parseFrameAccess(state?.frameAccess), stamp = typeof state?.frameAccessStamp === "string" ? state.frameAccessStamp : undefined;
        let shown: string | null = null;
        try { shown = window.localStorage?.getItem(FRAME_TOAST_KEY) ?? null; } catch { shown = null; }
        if (!frameToastDue(access, stamp, shown)) return;
        const words = frameWords(currentLocale);
        if (kitToast({ title: words.toastTitle, body: words.toastBody, kind: "info", durationMs: 8000 })) { try { window.localStorage?.setItem(FRAME_TOAST_KEY, stamp!); } catch { /* Shown again next session. */ } }
      } catch { /* The Quick Access line still says it. */ }
    };
    // A chain of timeouts (no interval): it stops itself once the toast was shown or the hook is undone.
    let timer: any, stopped = false;
    const next = (ms: number) => { if (!stopped) timer = window.setTimeout(() => { check(); next(30000); }, ms); };
    next(5000);
    return () => { stopped = true; window.clearTimeout(timer); };
  });
  void initializeQamPreferences().catch(error=>console.warn('[Playhub QAM] Preferences unavailable',error));
  let uninstallHomeNews = () => {};
  try { uninstallHomeNews = installHomeNews(() => currentLocale); }
  catch (error) { console.warn("[Playhub News] Home integration unavailable", error); }
  // 3.5.2 (speed): the Plugin store's catalog is fetched after the first screen (or when the store opens first).
  const stopCatalogPreload = deferHook("Plugin store catalog", () => { void preloadPluginStoreCatalog().catch(() => {}); return () => {}; });
  const stopOpenRequestWatcher = startOpenRequestWatcher(configuratorReturn);
  const uninstallNavigationHaptics = installOptionalHook("Navigation haptics", installNavigationHaptics);
  // 3.5.5 (docs/eternal/CORE-UI.md "3.5.5 UI sounds"): Core's UI sounds replace Steam's navigation sounds; the haptic tick.
  const stopUiSounds = deferHook("UI sounds", installUiSounds);
  const uninstallVirtualControllerName = deferHook("Virtual controller name", installVirtualControllerName);
  // 3.5.3 (Vonn's decision): Quick Access > Notifications is Steam's own again. Core no longer wraps or decorates the tab
  // (3.4.21's "Clear all" and its scroll follower are gone; docs/eternal/CORE-UI.md "3.5.3 fixes").
  // 3.4.18 (V3): Decky's Plugins tab leaves Quick Access in Decky's own tab render, the path that also places Core's tabs.
  try { setPluginsTabRetired(PLUGINS_TAB_REMOVED); } catch { /* Decky's tab stays: never a reason not to start. */ }
  const uninstallPlayhubQam = initPlayhubQam({ content: withCoreRecovery("Quick Access", <Content origin="qam" />, () => currentLocale), icon: <CoreRailIcon><PlayhubIcon /></CoreRailIcon>, title: <div style={{ paddingInline: 16, boxSizing: "border-box", width: "100%" }}>{playhubTitle}</div>,
    // Core UI phase 1: Jarvis's own tab, right after Core's.
    extraTabs: [{ id: JARVIS_TAB_ID, name: "Jarvis", content: withCoreRecovery("Jarvis tab", <JarvisTab locale={() => currentLocale} />, () => currentLocale), icon: <CoreRailIcon><JarvisOrbIcon /></CoreRailIcon>,
      // 3.3.15 (QAM review Q3): Core's title style (Steam's 22 px bold, left), as Core's own tab title.
      // 3.4.8 (queue 60, design spec 3): Jarvis's family mark before its name.
      // 3.4.20 (X21): the status kicker (READY / LISTENING... / SETUP NEEDED) right-aligned on the same row.
      title: <div className="core-qam-title" style={{ ...CORE_QAM_TITLE_STYLE, paddingInline: 16, boxSizing: "border-box", gap: 10, width: "100%" }} data-core-qam-title-row="jarvis"><JarvisMark size={28} />Jarvis<JarvisTitleKicker locale={() => currentLocale} /></div> },
      // 3.5.4 (docs/eternal/CORE-UI.md "3.5.4 Home pane"): the house through Home Assistant, its own tab after Jarvis's.
      { id: HOME_TAB_ID, name: "Home", content: withCoreRecovery("Home tab", <HomePane locale={() => currentLocale} />, () => currentLocale), icon: <CoreRailIcon><HomeRailIcon /></CoreRailIcon>,
        title: <div className="core-qam-title" style={{ ...CORE_QAM_TITLE_STYLE, paddingInline: 16, boxSizing: "border-box", width: "100%" }} data-core-qam-title-row="home"><HomeTitle locale={() => currentLocale} /></div> }] });
  // 3.4.21 (Y8): the power menu's Starfield List draws Core's Starfield full screen behind it.
  if (typeof setPowerBackdrop === "function") setPowerBackdrop(CoreStars);
  const uninstallPowerMenuPatch = installOptionalHook("Power menu", () => installPowerMenuPatch(
    () => ({ gaming: t().switchGaming, desktop: t().switchDesktop }),
    // 3.4.20 (X2): with Core UI on, Switch to Desktop Mode in the Starfield List runs Core's Desktop transition at once
    // (the agent's switch); the confirmation stays for Steam's own menu (Core UI off).
    (mode) => {
      const go = () => { void post(`/mode/${mode}/switch`).catch((error) => { if (!reportError(error, { source: "agent", action: `switch to ${mode} mode` })) toaster.toast({ title: "Core", body: humanToastBody(error, optionalAgentCopy(currentLocale).AgentRequired) }); }); };
      if (mode === "desktop" && coreUiSetting.get()) { go(); return; }
      confirmModeSwitch(mode, go);
    },
    // 3.3.12: while Core UI is on, the power menu is Sleep, Restart, Turn Off and Switch to Desktop Mode.
    // 3.3.15 (K6): Restart and Turn off, Core's approved words.
    // 3.4.20 (X2): and the Starfield List's words (its subtitles, the POWER kicker, the inline confirm).
    () => (coreUiSetting.get() ? { sleep: coreQamCopy(currentLocale).sleep, restart: coreQamCopy(currentLocale).restart, shutdown: coreQamCopy(currentLocale).turnOff, starfield: core3420Copy(currentLocale) } : undefined),
    // 3.4.8: Sleep plays Core's sleep sequence, then calls Steam's own suspend (coreSleepPlayer.ts); Core UI off: Steam's.
    // 3.5.3 (Living room): with a game running, Sleep goes to the agent: Windows sleeps with the game left open, and on wake
    // the game comes back to the front (core3503Living.ts sleepRoute). Big Picture is not on screen then, so no sleep
    // sequence. If the agent does not answer "ok", Steam's own suspend as before.
    (suspend) => {
      const running = currentSteamGame();
      if (sleepRoute(running) === "game") {
        try { (DFL as any).Navigation?.CloseSideMenus?.(); } catch { /* Windows closes them by sleeping. */ }
        void controlCall<[number], any>("core_sleep_with_game", running).then(answer => { if (answer?.ok !== true) suspend(); }).catch(() => suspend());
        return;
      }
      if (!coreUiSetting.get()) { suspend(); return; }
      triggerCoreSleep(bigPictureDoc(), suspend, line => console.info(line), { closeMenus: () => { (DFL as any).Navigation?.CloseSideMenus?.(); } });
    },
  ));

  // 3.4.10: "Restart to finish" in the middle of the screen when an update or driver install needs a restart.
  const stopRestartPrompt = deferHook("Restart prompt", () => startRestartPrompt(() => currentLocale));

  const hapticRevision = getNavigationHapticsRevision();
  void hapticSettingsWrite.catch(() => {}).then(() => readSettings()).then((settings) => {
    if (settings && hapticRevision === getNavigationHapticsRevision()) configureNavigationHaptics({
      enabled: settings.navigationHapticsEnabled === true,
      intensity: settings.navigationHapticsIntensity,
    });
  });

  try {
    // 3.4.17 (G8): the retired Dashboard's route redirects to Steam Settings > Core (one release).
    routerHook?.addRoute?.(DASHBOARD_ROUTE, () => <DashboardRedirect open={options => openCoreSettings(undefined, options)} />, { exact: true });
  } catch (error) {
    console.warn("Playhub Dashboard: rotta non aggiunta", error);
  }
  try {
    routerHook?.addRoute?.(PLUGIN_STORE_ROUTE, () => withCoreRecovery("Plugin store", <PluginStorePage />, () => currentLocale), { exact: true });
  } catch (error) {
    console.warn("Playhub Plugin Store: rotta non aggiunta", error);
  }
  // 3.3.13: Core's own collection page (Home's Consoles row while TabMaster replaces Steam's Library tabs).
  try {
    routerHook?.addRoute?.(CORE_COLLECTION_ROUTE, (props: any) => withCoreRecovery("Collection", <CoreCollectionPage {...props} />, () => currentLocale), { exact: true });
  } catch (error) {
    console.warn("Core collection page: route not added", error);
  }
  try {
    routerHook?.addRoute?.(JARVIS_ROUTE, () => withCoreRecovery("Jarvis", <JarvisPage locale={() => currentLocale} />, () => currentLocale), { exact: true });
  } catch (error) {
    console.warn("Core Jarvis: route not added", error);
  }

  let stopRouteEnsure: (() => void) | undefined;
  try { stopRouteEnsure = ensureOnRoutes(deferredStart, (DFL as any).Router?.WindowStore?.GamepadUIMainWindowInstance?.m_history); } catch { stopRouteEnsure = undefined; }
  markReady();
  deferredStart.start();
  return {
    name: "Playhub",
    titleView: <div className={staticClasses?.Title}>{playhubTitle}</div>,
    content: <Content />,
    icon: <PlayhubIcon />,
    onDismount() {
      const cleanups = [
        () => { stopRouteEnsure?.(); deferredStart.stop(); }, stopCatalogPreload, // 3.5.2: what has not started yet never starts
        stopCoreSteamMenu, stopCoreGamePage, stopConfiguratorReturn, stopAvatarRing, stopMotion3425, stopSearchPage, stopClassSelectors, stopUiTourRecovery, stopCoreCheck,
        stopUpdateNotice, stopUpdateReturn, stopDashboardHub,
        stopCoreHeartbeat, stopWakeBeats, stopLocalInput, stopMenuInput, stopUpdateLine, stopToastFilter, stopErrorToasts, stopSearchEverything, stopCoreFold, stopRaToasts, stopLocalAchievements, stopToastPosition, stopGuidesWalkthrough, stopDownloadsHub, stopDownloadsLayer, stopSettingsMerge, stopWalkthroughMenu, stopStoreTheme, stopSwipeTyping, stopJarvis, stopAutoCompleted, () => window.clearTimeout(coreRepairTileTimer), stopSteamStreamWatch, stopGameExitWatch,
        stopDeckyIpcRecovery, stopEternalKit, // 3.5.1: the plugin kit
        stopEternalKit2, stopUpdateCheck, stopSteamLab, // 3.5.5: kit v2, the update check, the Steam beta check
        stopOverlayLsfg, // 3.5.6
        stopHdrPalette, // 3.5.7
        stopCapture3426, // 3.4.26 (AR1)
        uninstallCircles, stopCoreBoot, disposeDisplayConfirmation, uninstallOnboarding,
        uninstallDeckyHost, uninstallQuickSettings, uninstallControlledQamFocus, uninstallLivePerformance, stopFrameToast, uninstallHomeNews,
        stopOpenRequestWatcher, uninstallNavigationHaptics, stopUiSounds, uninstallVirtualControllerName,
        uninstallPowerMenuPatch, stopCoreSleep, stopCoreUi, stopRestartPrompt, uninstallPlayhubQam,
      ];
      for (const cleanup of cleanups) {
        try { cleanup(); } catch (error) {
          console.warn("[Playhub] Cleanup failed; continuing remaining cleanup", error);
        }
      }
      try {
        routerHook?.removeRoute?.(DASHBOARD_ROUTE);
      } catch (error) {
        console.warn("Playhub Dashboard: rotta non rimossa", error);
      }
      try {
        routerHook?.removeRoute?.(PLUGIN_STORE_ROUTE);
      } catch (error) {
        console.warn("Playhub Plugin Store: rotta non rimossa", error);
      }
      try {
        routerHook?.removeRoute?.(JARVIS_ROUTE);
      } catch (error) {
        console.warn("Core Jarvis: route not removed", error);
      }
      try { routerHook?.removeRoute?.(CORE_COLLECTION_ROUTE); } catch { /* Gone. */ }
    },
  };
});
