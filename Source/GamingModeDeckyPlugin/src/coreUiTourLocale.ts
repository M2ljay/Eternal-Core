// Eternal Core: the UI Tour's text in Core's 12 languages (Quick Access > Core > System > Run UI Tour; coreUiTour.ts).
// "UI Tour" is the feature's name and stays in English, like "Core UI". Self-contained: tests/coreUiTour.test.mjs
// loads it alone.

export type TourCopy = {
  run: string; runHint: string; running: string; progress: string; cancelHint: string;
  title: string; unchanged: string; changed: string; added: string; failed: string;
  finished: string; cancelled: string; openFolder: string; close: string; failedStart: string; busy: string;
  toast: string; steamGame: string; romGame: string; compared: string; firstTour: string; folderFailed: string;
  // A tour Steam's interface reloaded on: what happened, and the offer to go on after that page.
  reloaded: string; resume: string;
  // The pages' own names on the results page (tabs and plugins keep the names Steam and Decky show).
  pages: TourPageTitles;
};
export type TourPageTitles = { home: string; consoles: string; library: string; media: string; downloads: string; settings: string; settingsCore: string; search: string; searchFocused: string; store: string; storeApp: string; steamMenu: string; powerMenu: string; quickAccess: string; look: string; toastPage: string; dashboard: string };

const en: TourCopy = {
  run: "Run UI Tour",
  runHint: "Core opens each of its pages on its own, saves a screenshot and a snapshot of each, and compares them with the last tour. Nothing is launched, installed or bought. B cancels.",
  running: "UI Tour", progress: "{done} saved · {title}", cancelHint: "B Cancel",
  title: "UI Tour", unchanged: "Unchanged", changed: "Changed", added: "New", failed: "Failed",
  finished: "UI Tour finished: {changed} changed, {failed} failed", cancelled: "UI Tour cancelled: {count} pages saved",
  openFolder: "Open folder", close: "Close", failedStart: "The UI Tour could not start.", busy: "A UI Tour is already running.",
  toast: "Test toast from the UI Tour", steamGame: "Steam game page", romGame: "ROM game page",
  compared: "Compared with {run}", firstTour: "First tour: every page is new.", folderFailed: "The folder could not be opened here.",
  reloaded: "UI Tour stopped: Steam's interface reloaded on {title}.", resume: "Resume tour (skips that page)",
  pages: { home: "Home", consoles: "Consoles", library: "Library", media: "Media", downloads: "Downloads", settings: "Settings", settingsCore: "Settings: Core", search: "Search", searchFocused: "Search (focused)", store: "Store", storeApp: "Store: app page", steamMenu: "Steam menu", powerMenu: "Power menu", quickAccess: "Quick Access", look: "Look", toastPage: "Toast", dashboard: "Core Dashboard" },
};

const copy: Record<string, TourCopy> = {
  en,
  it: { run: "Avvia UI Tour", runHint: "Core apre da solo ognuna delle sue pagine, salva di ciascuna uno screenshot e un'istantanea e le confronta con l'ultimo tour. Nulla viene avviato, installato o acquistato. B annulla.",
    running: "UI Tour", progress: "{done} salvate · {title}", cancelHint: "B Annulla", title: "UI Tour", unchanged: "Invariata", changed: "Cambiata", added: "Nuova", failed: "Non riuscita",
    finished: "UI Tour finito: {changed} cambiate, {failed} non riuscite", cancelled: "UI Tour annullato: {count} pagine salvate", openFolder: "Apri cartella", close: "Chiudi",
    failedStart: "Impossibile avviare l'UI Tour.", busy: "Un UI Tour è già in corso.", toast: "Notifica di prova dell'UI Tour", steamGame: "Pagina di un gioco Steam", romGame: "Pagina di una ROM",
    compared: "Confrontato con {run}", firstTour: "Primo tour: ogni pagina è nuova.", folderFailed: "Impossibile aprire la cartella da qui.", reloaded: "UI Tour interrotto: l'interfaccia di Steam si è ricaricata su {title}.", resume: "Riprendi il tour (salta quella pagina)",
    pages: { home: "Home", consoles: "Console", library: "Libreria", media: "Contenuti multimediali", downloads: "Download", settings: "Impostazioni", settingsCore: "Impostazioni: Core", search: "Ricerca", searchFocused: "Ricerca (selezionata)", store: "Negozio", storeApp: "Negozio: pagina del gioco", steamMenu: "Menu Steam", powerMenu: "Menu di spegnimento", quickAccess: "Accesso rapido", look: "Aspetto", toastPage: "Notifica", dashboard: "Dashboard di Core" } },
  es: { run: "Ejecutar UI Tour", runHint: "Core abre por sí solo cada una de sus páginas, guarda una captura y una instantánea de cada una y las compara con el último recorrido. No se inicia, instala ni compra nada. B cancela.",
    running: "UI Tour", progress: "{done} guardadas · {title}", cancelHint: "B Cancelar", title: "UI Tour", unchanged: "Sin cambios", changed: "Cambiada", added: "Nueva", failed: "Fallida",
    finished: "UI Tour terminado: {changed} cambiadas, {failed} fallidas", cancelled: "UI Tour cancelado: {count} páginas guardadas", openFolder: "Abrir carpeta", close: "Cerrar",
    failedStart: "No se pudo iniciar el UI Tour.", busy: "Ya hay un UI Tour en curso.", toast: "Notificación de prueba del UI Tour", steamGame: "Página de un juego de Steam", romGame: "Página de una ROM",
    compared: "Comparado con {run}", firstTour: "Primer recorrido: todas las páginas son nuevas.", folderFailed: "No se pudo abrir la carpeta desde aquí.", reloaded: "UI Tour detenido: la interfaz de Steam se recargó en {title}.", resume: "Reanudar el recorrido (omite esa página)",
    pages: { home: "Inicio", consoles: "Consolas", library: "Biblioteca", media: "Multimedia", downloads: "Descargas", settings: "Ajustes", settingsCore: "Ajustes: Core", search: "Búsqueda", searchFocused: "Búsqueda (seleccionada)", store: "Tienda", storeApp: "Tienda: página del juego", steamMenu: "Menú de Steam", powerMenu: "Menú de apagado", quickAccess: "Acceso rápido", look: "Aspecto", toastPage: "Notificación", dashboard: "Dashboard de Core" } },
  fr: { run: "Lancer l'UI Tour", runHint: "Core ouvre seul chacune de ses pages, enregistre une capture et un instantané de chacune et les compare au dernier tour. Rien n'est lancé, installé ni acheté. B annule.",
    running: "UI Tour", progress: "{done} enregistrées · {title}", cancelHint: "B Annuler", title: "UI Tour", unchanged: "Inchangée", changed: "Modifiée", added: "Nouvelle", failed: "Échec",
    finished: "UI Tour terminé : {changed} modifiées, {failed} en échec", cancelled: "UI Tour annulé : {count} pages enregistrées", openFolder: "Ouvrir le dossier", close: "Fermer",
    failedStart: "Impossible de lancer l'UI Tour.", busy: "Un UI Tour est déjà en cours.", toast: "Notification de test de l'UI Tour", steamGame: "Page d'un jeu Steam", romGame: "Page d'une ROM",
    compared: "Comparé à {run}", firstTour: "Premier tour : toutes les pages sont nouvelles.", folderFailed: "Le dossier ne peut pas être ouvert ici.", reloaded: "UI Tour interrompu : l'interface de Steam s'est rechargée sur {title}.", resume: "Reprendre le tour (ignore cette page)",
    pages: { home: "Accueil", consoles: "Consoles", library: "Bibliothèque", media: "Médias", downloads: "Téléchargements", settings: "Paramètres", settingsCore: "Paramètres : Core", search: "Recherche", searchFocused: "Recherche (sélectionnée)", store: "Magasin", storeApp: "Magasin : page du jeu", steamMenu: "Menu Steam", powerMenu: "Menu d'alimentation", quickAccess: "Accès rapide", look: "Apparence", toastPage: "Notification", dashboard: "Dashboard de Core" } },
  de: { run: "UI Tour starten", runHint: "Core öffnet jede seiner Seiten von selbst, speichert von jeder einen Screenshot und eine Momentaufnahme und vergleicht sie mit der letzten Tour. Nichts wird gestartet, installiert oder gekauft. B bricht ab.",
    running: "UI Tour", progress: "{done} gespeichert · {title}", cancelHint: "B Abbrechen", title: "UI Tour", unchanged: "Unverändert", changed: "Geändert", added: "Neu", failed: "Fehlgeschlagen",
    finished: "UI Tour fertig: {changed} geändert, {failed} fehlgeschlagen", cancelled: "UI Tour abgebrochen: {count} Seiten gespeichert", openFolder: "Ordner öffnen", close: "Schließen",
    failedStart: "Die UI Tour konnte nicht starten.", busy: "Es läuft bereits eine UI Tour.", toast: "Testbenachrichtigung der UI Tour", steamGame: "Seite eines Steam-Spiels", romGame: "Seite einer ROM",
    compared: "Verglichen mit {run}", firstTour: "Erste Tour: Jede Seite ist neu.", folderFailed: "Der Ordner lässt sich hier nicht öffnen.", reloaded: "UI Tour gestoppt: Steams Oberfläche wurde bei {title} neu geladen.", resume: "Tour fortsetzen (überspringt diese Seite)",
    pages: { home: "Startseite", consoles: "Konsolen", library: "Bibliothek", media: "Medien", downloads: "Downloads", settings: "Einstellungen", settingsCore: "Einstellungen: Core", search: "Suche", searchFocused: "Suche (ausgewählt)", store: "Shop", storeApp: "Shop: Spielseite", steamMenu: "Steam-Menü", powerMenu: "Ein/Aus-Menü", quickAccess: "Schnellzugriff", look: "Aussehen", toastPage: "Benachrichtigung", dashboard: "Core Dashboard" } },
  pt: { run: "Executar UI Tour", runHint: "O Core abre sozinho cada uma de suas páginas, salva uma captura e um instantâneo de cada uma e as compara com o último tour. Nada é iniciado, instalado ou comprado. B cancela.",
    running: "UI Tour", progress: "{done} salvas · {title}", cancelHint: "B Cancelar", title: "UI Tour", unchanged: "Inalterada", changed: "Alterada", added: "Nova", failed: "Falhou",
    finished: "UI Tour concluído: {changed} alteradas, {failed} com falha", cancelled: "UI Tour cancelado: {count} páginas salvas", openFolder: "Abrir pasta", close: "Fechar",
    failedStart: "Não foi possível iniciar o UI Tour.", busy: "Já há um UI Tour em andamento.", toast: "Notificação de teste do UI Tour", steamGame: "Página de um jogo Steam", romGame: "Página de uma ROM",
    compared: "Comparado com {run}", firstTour: "Primeiro tour: todas as páginas são novas.", folderFailed: "Não foi possível abrir a pasta aqui.", reloaded: "UI Tour interrompido: a interface do Steam recarregou em {title}.", resume: "Retomar o tour (pula essa página)",
    pages: { home: "Início", consoles: "Consoles", library: "Biblioteca", media: "Mídia", downloads: "Downloads", settings: "Configurações", settingsCore: "Configurações: Core", search: "Pesquisa", searchFocused: "Pesquisa (selecionada)", store: "Loja", storeApp: "Loja: página do jogo", steamMenu: "Menu Steam", powerMenu: "Menu de energia", quickAccess: "Acesso rápido", look: "Aparência", toastPage: "Notificação", dashboard: "Dashboard do Core" } },
  uk: { run: "Запустити UI Tour", runHint: "Core сам відкриває кожну свою сторінку, зберігає знімок екрана й знімок структури кожної та порівнює їх з останнім туром. Нічого не запускається, не встановлюється й не купується. B скасовує.",
    running: "UI Tour", progress: "Збережено: {done} · {title}", cancelHint: "B Скасувати", title: "UI Tour", unchanged: "Без змін", changed: "Змінено", added: "Нова", failed: "Помилка",
    finished: "UI Tour завершено: змінено {changed}, помилок {failed}", cancelled: "UI Tour скасовано: збережено сторінок {count}", openFolder: "Відкрити папку", close: "Закрити",
    failedStart: "Не вдалося запустити UI Tour.", busy: "UI Tour уже виконується.", toast: "Тестове сповіщення UI Tour", steamGame: "Сторінка гри Steam", romGame: "Сторінка ROM",
    compared: "Порівняно з {run}", firstTour: "Перший тур: усі сторінки нові.", folderFailed: "Тут не вдалося відкрити папку.", reloaded: "UI Tour зупинено: інтерфейс Steam перезавантажився на {title}.", resume: "Продовжити тур (пропускає цю сторінку)",
    pages: { home: "Головна", consoles: "Консолі", library: "Бібліотека", media: "Медіа", downloads: "Завантаження", settings: "Налаштування", settingsCore: "Налаштування: Core", search: "Пошук", searchFocused: "Пошук (вибрано)", store: "Крамниця", storeApp: "Крамниця: сторінка гри", steamMenu: "Меню Steam", powerMenu: "Меню живлення", quickAccess: "Швидкий доступ", look: "Вигляд", toastPage: "Сповіщення", dashboard: "Панель Core" } },
  ru: { run: "Запустить UI Tour", runHint: "Core сам открывает каждую свою страницу, сохраняет снимок экрана и снимок структуры каждой и сравнивает их с прошлым туром. Ничего не запускается, не устанавливается и не покупается. B отменяет.",
    running: "UI Tour", progress: "Сохранено: {done} · {title}", cancelHint: "B Отмена", title: "UI Tour", unchanged: "Без изменений", changed: "Изменена", added: "Новая", failed: "Ошибка",
    finished: "UI Tour завершён: изменено {changed}, ошибок {failed}", cancelled: "UI Tour отменён: сохранено страниц {count}", openFolder: "Открыть папку", close: "Закрыть",
    failedStart: "Не удалось запустить UI Tour.", busy: "UI Tour уже выполняется.", toast: "Тестовое уведомление UI Tour", steamGame: "Страница игры Steam", romGame: "Страница ROM",
    compared: "Сравнение с {run}", firstTour: "Первый тур: все страницы новые.", folderFailed: "Здесь не удалось открыть папку.", reloaded: "UI Tour остановлен: интерфейс Steam перезагрузился на {title}.", resume: "Продолжить тур (пропускает эту страницу)",
    pages: { home: "Главная", consoles: "Консоли", library: "Библиотека", media: "Медиа", downloads: "Загрузки", settings: "Настройки", settingsCore: "Настройки: Core", search: "Поиск", searchFocused: "Поиск (выбран)", store: "Магазин", storeApp: "Магазин: страница игры", steamMenu: "Меню Steam", powerMenu: "Меню питания", quickAccess: "Быстрый доступ", look: "Внешний вид", toastPage: "Уведомление", dashboard: "Панель Core" } },
  zh: { run: "运行 UI Tour", runHint: "Core 会自动打开它的每个页面，为每页保存截图和快照，并与上一次巡览比较。不会启动、安装或购买任何内容。按 B 取消。",
    running: "UI Tour", progress: "已保存 {done} · {title}", cancelHint: "B 取消", title: "UI Tour", unchanged: "未变", changed: "已变", added: "新增", failed: "失败",
    finished: "UI Tour 完成：{changed} 页已变，{failed} 页失败", cancelled: "UI Tour 已取消：已保存 {count} 页", openFolder: "打开文件夹", close: "关闭",
    failedStart: "无法启动 UI Tour。", busy: "UI Tour 正在运行。", toast: "UI Tour 测试通知", steamGame: "Steam 游戏页面", romGame: "ROM 游戏页面",
    compared: "与 {run} 比较", firstTour: "首次巡览：所有页面均为新增。", folderFailed: "无法在此打开文件夹。", reloaded: "UI Tour 已停止：Steam 界面在 {title} 重新加载。", resume: "继续巡览（跳过该页面）",
    pages: { home: "主页", consoles: "主机", library: "库", media: "媒体", downloads: "下载", settings: "设置", settingsCore: "设置：Core", search: "搜索", searchFocused: "搜索（已选中）", store: "商店", storeApp: "商店：游戏页面", steamMenu: "Steam 菜单", powerMenu: "电源菜单", quickAccess: "快速访问", look: "外观", toastPage: "通知", dashboard: "Core 控制面板" } },
  ja: { run: "UI Tour を実行", runHint: "Core が各ページを自動で開き、それぞれのスクリーンショットとスナップショットを保存して前回のツアーと比較します。起動・インストール・購入は一切しません。B で中止します。",
    running: "UI Tour", progress: "{done} 件保存 · {title}", cancelHint: "B 中止", title: "UI Tour", unchanged: "変更なし", changed: "変更あり", added: "新規", failed: "失敗",
    finished: "UI Tour 完了：変更 {changed} 件、失敗 {failed} 件", cancelled: "UI Tour を中止しました：{count} ページ保存", openFolder: "フォルダーを開く", close: "閉じる",
    failedStart: "UI Tour を開始できませんでした。", busy: "UI Tour はすでに実行中です。", toast: "UI Tour のテスト通知", steamGame: "Steam ゲームのページ", romGame: "ROM のページ",
    compared: "{run} と比較", firstTour: "初回のツアー：すべてのページが新規です。", folderFailed: "ここではフォルダーを開けません。", reloaded: "UI Tour を停止しました：{title} で Steam のインターフェースが再読み込みされました。", resume: "ツアーを再開（そのページは飛ばします）",
    pages: { home: "ホーム", consoles: "コンソール", library: "ライブラリ", media: "メディア", downloads: "ダウンロード", settings: "設定", settingsCore: "設定：Core", search: "検索", searchFocused: "検索（選択中）", store: "ストア", storeApp: "ストア：ゲームページ", steamMenu: "Steam メニュー", powerMenu: "電源メニュー", quickAccess: "クイックアクセス", look: "外観", toastPage: "通知", dashboard: "Core ダッシュボード" } },
  ko: { run: "UI Tour 실행", runHint: "Core가 모든 페이지를 스스로 열어 각 페이지의 스크린샷과 스냅샷을 저장하고 지난 투어와 비교합니다. 아무것도 실행, 설치, 구매하지 않습니다. B로 취소합니다.",
    running: "UI Tour", progress: "{done}개 저장 · {title}", cancelHint: "B 취소", title: "UI Tour", unchanged: "변경 없음", changed: "변경됨", added: "새 페이지", failed: "실패",
    finished: "UI Tour 완료: 변경 {changed}개, 실패 {failed}개", cancelled: "UI Tour 취소됨: {count}개 페이지 저장", openFolder: "폴더 열기", close: "닫기",
    failedStart: "UI Tour를 시작할 수 없습니다.", busy: "UI Tour가 이미 실행 중입니다.", toast: "UI Tour 테스트 알림", steamGame: "Steam 게임 페이지", romGame: "ROM 게임 페이지",
    compared: "{run}과(와) 비교", firstTour: "첫 투어: 모든 페이지가 새 페이지입니다.", folderFailed: "여기서는 폴더를 열 수 없습니다.", reloaded: "UI Tour 중지: {title}에서 Steam 인터페이스가 다시 로드되었습니다.", resume: "투어 계속 (해당 페이지 건너뜀)",
    pages: { home: "홈", consoles: "콘솔", library: "라이브러리", media: "미디어", downloads: "다운로드", settings: "설정", settingsCore: "설정: Core", search: "검색", searchFocused: "검색 (선택됨)", store: "상점", storeApp: "상점: 게임 페이지", steamMenu: "Steam 메뉴", powerMenu: "전원 메뉴", quickAccess: "빠른 실행", look: "모양", toastPage: "알림", dashboard: "Core 대시보드" } },
  hi: { run: "UI Tour चलाएँ", runHint: "Core अपने हर पेज को खुद खोलता है, हर पेज का स्क्रीनशॉट और स्नैपशॉट सहेजता है और पिछले टूर से तुलना करता है। कुछ भी लॉन्च, इंस्टॉल या खरीदा नहीं जाता। B रद्द करता है।",
    running: "UI Tour", progress: "{done} सहेजे गए · {title}", cancelHint: "B रद्द करें", title: "UI Tour", unchanged: "अपरिवर्तित", changed: "बदला", added: "नया", failed: "विफल",
    finished: "UI Tour पूरा: {changed} बदले, {failed} विफल", cancelled: "UI Tour रद्द: {count} पेज सहेजे गए", openFolder: "फ़ोल्डर खोलें", close: "बंद करें",
    failedStart: "UI Tour शुरू नहीं हो सका।", busy: "एक UI Tour पहले से चल रहा है।", toast: "UI Tour की परीक्षण सूचना", steamGame: "Steam गेम पेज", romGame: "ROM गेम पेज",
    compared: "{run} से तुलना", firstTour: "पहला टूर: हर पेज नया है।", folderFailed: "फ़ोल्डर यहाँ नहीं खोला जा सका।", reloaded: "UI Tour रुका: {title} पर Steam का इंटरफ़ेस फिर से लोड हुआ।", resume: "टूर जारी रखें (वह पेज छोड़ देता है)",
    pages: { home: "होम", consoles: "कंसोल", library: "लाइब्रेरी", media: "मीडिया", downloads: "डाउनलोड", settings: "सेटिंग्स", settingsCore: "सेटिंग्स: Core", search: "खोज", searchFocused: "खोज (चुनी हुई)", store: "स्टोर", storeApp: "स्टोर: गेम पेज", steamMenu: "Steam मेनू", powerMenu: "पावर मेनू", quickAccess: "क्विक एक्सेस", look: "रूप", toastPage: "सूचना", dashboard: "Core डैशबोर्ड" } },
};

export const coreUiTourLanguages = Object.keys(copy);

// 3.4.3: a page the tour did not capture on purpose (a Quick Access tab that is not on Core's rail), by language (found
// from the copy in use: each language's "Failed" word is its own).
const SKIPPED_BY_FAILED: Record<string, string> = {
  Failed: "Skipped", "Non riuscita": "Saltata", Fallida: "Omitida", "Échec": "Ignorée", Fehlgeschlagen: "Übersprungen", Falhou: "Ignorada",
  "Помилка": "Пропущено", "Ошибка": "Пропущено", "失败": "已跳过", "失敗": "スキップ", "실패": "건너뜀", "विफल": "छोड़ा गया",
};
export function tourSkippedWord(text: TourCopy): string { return SKIPPED_BY_FAILED[text.failed] ?? "Skipped"; }

export function coreUiTourCopy(locale: string): TourCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? en;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all));
}
