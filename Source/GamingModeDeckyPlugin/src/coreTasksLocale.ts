// Eternal Core 3.4.17 (QUEUE-3.4.15 G8, Vonn: retire the Core Dashboard): the words Apps (a Home tab, coreApps.tsx), Task
// manager (Steam Settings > Core, CoreTaskManager.tsx) and Usage (a Quick Access > Core pane, CoreUsage.tsx) carried
// over from the Dashboard (DashboardPage.tsx COPY and EXTRA_COPY, moved here with only the words still shown), and how
// Steam's language is read. Core's 12 languages; anything else is English.

export type TasksCopy = {
  noWindows: string; noWindowsBody: string; open: string; close: string; cancel: string; remove: string; addApp: string; appLibrary: string;
  loadingApps: string; noApps: string; cpu: string; gpu: string; memory: string; forceClose: string; confirmRemove: string; confirmAction: string;
  minimized: string; continue: string; save: string; options: string; sdl3: string; sdl3Description: string; moveApp: string; placeApp: string;
  network: string; disk: string;
};

export const TASKS_COPY: Record<string, TasksCopy> = {
  en: {noWindows: "Nothing else is open", noWindowsBody: "Your games and apps will appear here as soon as they open.", open: "Open", close: "Close", cancel: "Cancel", remove: "Remove", addApp: "Add app", appLibrary: "Choose an app", loadingApps: "Loading your apps...", noApps: "No apps found", cpu: "CPU", gpu: "GPU", memory: "Memory", forceClose: "Force close", confirmRemove: "Remove this shortcut?", confirmAction: "Continue with this action?", minimized: "Minimized", continue: "Continue", save: "Save", options: "App options", sdl3: "SDL3 native controller", sdl3Description: "Launch this game with native SDL3 controller detection.", moveApp: "Move app", placeApp: "Confirm position", network: "Network", disk: "Disk"},
  it: {noWindows: "Non ci sono altre finestre", noWindowsBody: "Giochi e applicazioni compariranno qui appena vengono aperti.", open: "Apri", close: "Chiudi", cancel: "Annulla", remove: "Rimuovi", addApp: "Aggiungi app", appLibrary: "Scegli un'app", loadingApps: "Caricamento delle app...", noApps: "Nessuna app trovata", cpu: "CPU", gpu: "GPU", memory: "Memoria", forceClose: "Termina", confirmRemove: "Rimuovere questa scorciatoia?", confirmAction: "Continuare con questa azione?", minimized: "Ridotta a icona", continue: "Continua", save: "Salva", options: "Opzioni app", sdl3: "Controller nativo SDL3", sdl3Description: "Avvia questo gioco con il riconoscimento nativo dei controller SDL3.", moveApp: "Sposta app", placeApp: "Conferma posizione", network: "Rete", disk: "Disco"},
  es: {noWindows: "No hay otras ventanas", noWindowsBody: "Tus juegos y aplicaciones apareceran aqui cuando se abran.", open: "Abrir", close: "Cerrar", cancel: "Cancelar", remove: "Eliminar", addApp: "Anadir app", appLibrary: "Elegir una app", loadingApps: "Cargando aplicaciones...", noApps: "No se encontraron aplicaciones", cpu: "CPU", gpu: "GPU", memory: "Memoria", forceClose: "Forzar cierre", confirmRemove: "Eliminar este acceso directo?", confirmAction: "Continuar con esta accion?", minimized: "Minimizada", continue: "Continuar", save: "Guardar", options: "Opciones de la app", sdl3: "Mando nativo SDL3", sdl3Description: "Inicia este juego con la detección nativa de mandos SDL3.", moveApp: "Mover app", placeApp: "Confirmar posición", network: "Red", disk: "Disco"},
  fr: {noWindows: "Aucune autre fenetre", noWindowsBody: "Vos jeux et apps apparaitront ici des leur ouverture.", open: "Ouvrir", close: "Fermer", cancel: "Annuler", remove: "Retirer", addApp: "Ajouter une app", appLibrary: "Choisir une app", loadingApps: "Chargement des apps...", noApps: "Aucune app trouvee", cpu: "CPU", gpu: "GPU", memory: "Memoire", forceClose: "Forcer l'arret", confirmRemove: "Retirer ce raccourci ?", confirmAction: "Continuer cette action ?", minimized: "Reduite", continue: "Continuer", save: "Enregistrer", options: "Options de l'app", sdl3: "Manette native SDL3", sdl3Description: "Lance ce jeu avec la détection native des manettes SDL3.", moveApp: "Déplacer l'app", placeApp: "Confirmer la position", network: "Reseau", disk: "Disque"},
  de: {noWindows: "Keine weiteren Fenster", noWindowsBody: "Geoffnete Spiele und Apps erscheinen hier.", open: "Offnen", close: "Schliessen", cancel: "Abbrechen", remove: "Entfernen", addApp: "App hinzufugen", appLibrary: "App auswahlen", loadingApps: "Apps werden geladen...", noApps: "Keine Apps gefunden", cpu: "CPU", gpu: "GPU", memory: "Arbeitsspeicher", forceClose: "Beenden erzwingen", confirmRemove: "Diese Verknupfung entfernen?", confirmAction: "Mit dieser Aktion fortfahren?", minimized: "Minimiert", continue: "Fortfahren", save: "Speichern", options: "App-Optionen", sdl3: "Nativer SDL3-Controller", sdl3Description: "Starte dieses Spiel mit nativer SDL3-Controllererkennung.", moveApp: "App verschieben", placeApp: "Position bestätigen", network: "Netzwerk", disk: "Datentrager"},
  pt: {noWindows: "Nao ha outras janelas", noWindowsBody: "Os seus jogos e apps aparecem aqui quando forem abertos.", open: "Abrir", close: "Fechar", cancel: "Cancelar", remove: "Remover", addApp: "Adicionar app", appLibrary: "Escolher uma app", loadingApps: "A carregar apps...", noApps: "Nenhuma app encontrada", cpu: "CPU", gpu: "GPU", memory: "Memoria", forceClose: "Forcar encerramento", confirmRemove: "Remover este atalho?", confirmAction: "Continuar com esta acao?", minimized: "Minimizada", continue: "Continuar", save: "Guardar", options: "Opcoes da app", sdl3: "Comando nativo SDL3", sdl3Description: "Inicia este jogo com a deteção nativa de comandos SDL3.", moveApp: "Mover app", placeApp: "Confirmar posição", network: "Rede", disk: "Disco"},
  uk: {noWindows: "Інших вікон немає", noWindowsBody: "Ігри та програми з'являться тут після запуску.", open: "Відкрити", close: "Закрити", cancel: "Скасувати", remove: "Видалити", addApp: "Додати програму", appLibrary: "Вибрати програму", loadingApps: "Завантаження програм...", noApps: "Програм не знайдено", cpu: "ЦП", gpu: "ГП", memory: "Пам'ять", forceClose: "Примусово закрити", confirmRemove: "Видалити цей ярлик?", confirmAction: "Продовжити цю дію?", minimized: "Згорнуто", continue: "Продовжити", save: "Зберегти", options: "Параметри програми", sdl3: "Нативний контролер SDL3", sdl3Description: "Запускати цю гру з нативним розпізнаванням контролерів SDL3.", moveApp: "Перемістити застосунок", placeApp: "Підтвердити позицію", network: "Мережа", disk: "Диск"},
  zh: {noWindows: "没有其他窗口", noWindowsBody: "游戏和应用打开后会显示在这里。", open: "打开", close: "关闭", cancel: "取消", remove: "移除", addApp: "添加应用", appLibrary: "选择应用", loadingApps: "正在加载应用...", noApps: "未找到应用", cpu: "CPU", gpu: "GPU", memory: "内存", forceClose: "强制关闭", confirmRemove: "移除此快捷方式？", confirmAction: "继续执行此操作？", minimized: "已最小化", continue: "继续", save: "保存", options: "应用选项", sdl3: "SDL3 原生控制器", sdl3Description: "启动此游戏时使用 SDL3 原生控制器识别。", moveApp: "移动应用", placeApp: "确认位置", network: "网络", disk: "磁盘"},
  ja: {noWindows: "ほかのウィンドウはありません", noWindowsBody: "ゲームやアプリを開くと、ここに表示されます。", open: "開く", close: "閉じる", cancel: "キャンセル", remove: "削除", addApp: "アプリを追加", appLibrary: "アプリを選択", loadingApps: "アプリを読み込み中...", noApps: "アプリが見つかりません", cpu: "CPU", gpu: "GPU", memory: "メモリ", forceClose: "強制終了", confirmRemove: "このショートカットを削除しますか？", confirmAction: "この操作を続けますか？", minimized: "最小化", continue: "続ける", save: "保存", options: "アプリのオプション", sdl3: "SDL3 ネイティブコントローラー", sdl3Description: "SDL3 のネイティブコントローラー認識でこのゲームを起動します。", moveApp: "アプリを移動", placeApp: "位置を確定", network: "ネットワーク", disk: "ディスク"},
  ko: {noWindows: "다른 창이 없습니다", noWindowsBody: "게임이나 앱을 열면 여기에 표시됩니다.", open: "열기", close: "닫기", cancel: "취소", remove: "제거", addApp: "앱 추가", appLibrary: "앱 선택", loadingApps: "앱 불러오는 중...", noApps: "앱을 찾을 수 없습니다", cpu: "CPU", gpu: "GPU", memory: "메모리", forceClose: "강제 종료", confirmRemove: "이 바로가기를 제거할까요?", confirmAction: "이 작업을 계속할까요?", minimized: "최소화됨", continue: "계속", save: "저장", options: "앱 옵션", sdl3: "SDL3 기본 컨트롤러", sdl3Description: "SDL3 기본 컨트롤러 인식을 사용해 이 게임을 실행합니다.", moveApp: "앱 이동", placeApp: "위치 확정", network: "네트워크", disk: "디스크"},
  hi: {noWindows: "कोई दूसरी विंडो खुली नहीं है", noWindowsBody: "गेम और ऐप खुलने पर यहां दिखाई देंगे।", open: "खोलें", close: "बंद करें", cancel: "रद्द करें", remove: "हटाएं", addApp: "ऐप जोड़ें", appLibrary: "ऐप चुनें", loadingApps: "ऐप लोड हो रहे हैं...", noApps: "कोई ऐप नहीं मिला", cpu: "CPU", gpu: "GPU", memory: "मेमोरी", forceClose: "जबरन बंद करें", confirmRemove: "यह शॉर्टकट हटाएं?", confirmAction: "यह कार्रवाई जारी रखें?", minimized: "मिनिमाइज्ड", continue: "जारी रखें", save: "सहेजें", options: "ऐप विकल्प", sdl3: "SDL3 नेटिव कंट्रोलर", sdl3Description: "इस गेम को SDL3 की मूल कंट्रोलर पहचान सुविधा के साथ शुरू करें।", moveApp: "ऐप ले जाएं", placeApp: "स्थान तय करें", network: "नेटवर्क", disk: "डिस्क"},
  ru: {noWindows: "Других окон нет", noWindowsBody: "Игры и приложения появятся здесь после запуска.", open: "Открыть", close: "Закрыть", cancel: "Отмена", remove: "Удалить", addApp: "Добавить приложение", appLibrary: "Выбрать приложение", loadingApps: "Загрузка приложений...", noApps: "Приложения не найдены", cpu: "ЦП", gpu: "ГП", memory: "Память", forceClose: "Завершить принудительно", confirmRemove: "Удалить этот ярлык?", confirmAction: "Продолжить это действие?", minimized: "Свернуто", continue: "Продолжить", save: "Сохранить", options: "Параметры приложения", sdl3: "Нативный контроллер SDL3", sdl3Description: "Запускать эту игру с нативным распознаванием контроллеров SDL3.", moveApp: "Переместить приложение", placeApp: "Подтвердить позицию", network: "Сеть", disk: "Диск"},
};

const STEAM_LOCALE_ALIASES: Record<string, string> = {
  english: "en", en: "en", italian: "it", it: "it", spanish: "es", latam: "es", es: "es", french: "fr", fr: "fr", german: "de", de: "de",
  brazilian: "pt", portuguese: "pt", pt: "pt", ukrainian: "uk", uk: "uk", schinese: "zh", tchinese: "zh", zh: "zh", japanese: "ja", ja: "ja",
  koreana: "ko", korean: "ko", ko: "ko", hindi: "hi", hi: "hi", russian: "ru", ru: "ru",
};
export function normalizeSteamLocale(value: unknown): string | null {
  const candidate = String(value ?? "").trim().toLowerCase().replace(/_/g, "-");
  if (!candidate) return null;
  return STEAM_LOCALE_ALIASES[candidate] ?? STEAM_LOCALE_ALIASES[candidate.split("-")[0]] ?? null;
}
// Steam's language as Core names it, from what the page knows now (Steam's localization managers, the document, the browser).
export function detectSteamLocale(host: any = typeof window === "undefined" ? undefined : window): string {
  const candidates: unknown[] = [];
  try {
    [host?.LocalizationManager, host?.g_LocalizationManager, host?.SteamLocalizationManager].filter(Boolean).forEach((manager: any) => {
      candidates.push(manager?.m_strLanguage, manager?.m_language, manager?.m_strCurrentLanguage, manager?.language);
      for (const method of ["GetLanguage", "GetCurrentLanguage"]) { try { const value = manager?.[method]?.(); if (typeof value === "string") candidates.push(value); } catch { /* Next. */ } }
    });
    candidates.push(host?.g_strLanguage, host?.g_rgAppContextData?.language, host?.document?.documentElement?.lang);
    candidates.push(...Array.from((host?.navigator?.languages ?? []) as string[]), host?.navigator?.language);
  } catch { /* English. */ }
  for (const candidate of candidates) { const locale = normalizeSteamLocale(candidate); if (locale) return locale; }
  return "en";
}
export function tasksCopy(locale: string): TasksCopy {
  return TASKS_COPY[normalizeSteamLocale(locale) ?? "en"] ?? TASKS_COPY.en;
}

// 3.4.5 / 3.5: Usage's numbers, moved from DashboardPage.tsx. A CPU, GPU or memory reading this high tints its value.
export const USAGE_HIGH_PERCENT = 90;
export const usageHigh = (percent: unknown) => Number.isFinite(Number(percent)) && Number(percent) >= USAGE_HIGH_PERCENT;
export function formatRate(value: number): string {
  if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB/s`;
  if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB/s`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB/s`;
  return `${Math.round(value)} B/s`;
}

// 3.4.17: Task manager's heading over the open games and apps.
const OPEN_NOW: Record<string, string> = {
  en: "Open now", it: "Aperti ora", es: "Abiertos ahora", fr: "Ouverts maintenant", de: "Jetzt geöffnet", pt: "Abertos agora",
  uk: "Відкрито зараз", zh: "当前打开", ja: "開いているもの", ko: "지금 열려 있음", hi: "अभी खुले हुए", ru: "Открыто сейчас",
};
export const openNowWord = (locale: string) => OPEN_NOW[normalizeSteamLocale(locale) ?? "en"] ?? OPEN_NOW.en;
