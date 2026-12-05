// Eternal Core 3.4.8: the words of the Core Dashboard's 3.4.8 pieces (the A hints, Plugins, System's Advanced row,
// Health's fixes) and of Quick Access > Core's redesign (quick toggles, performance overlay, per-game settings), in
// Core's 12 languages. Product and feature names (Core, Jarvis, HDR, FPS, AMD Anti-Lag, Lossless Scaling) stay as
// they are. Self-contained: tests/core348dash.test.mjs loads it alone.

export type Dash348Copy = {
  select: string; advanced: string; advancedHint: string;
  installed: string; update: string; remove: string; removeBody: string; removeFailed: string; off: string; none: string; yours: string;
  fix: string; tryThis: string;
};
export type Qam348Copy = {
  settings: string; power: string; alerts: string;
  muteMic: string; hdr: string; keepTvOut: string; streamMode: string;
  overlay: string; off: string; fps: string; compact: string; full: string;
  perGame: string; noGame: string; back: string; profile: string; profileHint: string; frameLimit: string; unlimited: string;
  antiLag: string; lossless: string; gameHdr: string;
};

const dash: Record<string, Dash348Copy> = {
  en: { select: "Select", advanced: "Advanced", advancedHint: "Shortcuts, stores, typing and repair: the settings you rarely need.",
    installed: "Installed plugins", update: "Update", remove: "Remove", removeBody: "{name} and its settings are removed from this PC. You can install it again from the Store.",
    removeFailed: "{name} can't be removed right now. Try again in a moment.", off: "Off", none: "No plugins are installed.", yours: "Yours",
    fix: "Fix", tryThis: "Try this: {step}" },
  it: { select: "Seleziona", advanced: "Avanzate", advancedHint: "Scorciatoie, store, scrittura e riparazione: le impostazioni che servono di rado.",
    installed: "Plugin installati", update: "Aggiorna", remove: "Rimuovi", removeBody: "{name} e le sue impostazioni vengono rimossi da questo PC. Puoi reinstallarlo dallo Store.",
    removeFailed: "Impossibile rimuovere {name} ora. Riprova tra poco.", off: "Spento", none: "Nessun plugin installato.", yours: "Tuo",
    fix: "Risolvi", tryThis: "Prova così: {step}" },
  es: { select: "Seleccionar", advanced: "Avanzado", advancedHint: "Accesos directos, tiendas, escritura y reparación: los ajustes que casi nunca necesitas.",
    installed: "Plugins instalados", update: "Actualizar", remove: "Quitar", removeBody: "{name} y sus ajustes se quitan de este PC. Puedes volver a instalarlo desde la Tienda.",
    removeFailed: "No se puede quitar {name} ahora. Inténtalo de nuevo en un momento.", off: "Desactivado", none: "No hay plugins instalados.", yours: "Tuyo",
    fix: "Arreglar", tryThis: "Prueba esto: {step}" },
  fr: { select: "Sélectionner", advanced: "Avancé", advancedHint: "Raccourcis, boutiques, saisie et réparation : les réglages rarement utiles.",
    installed: "Plugins installés", update: "Mettre à jour", remove: "Supprimer", removeBody: "{name} et ses réglages sont supprimés de ce PC. Vous pourrez le réinstaller depuis la Boutique.",
    removeFailed: "Impossible de supprimer {name} pour l'instant. Réessayez dans un moment.", off: "Désactivé", none: "Aucun plugin installé.", yours: "À vous",
    fix: "Corriger", tryThis: "Essayez ceci : {step}" },
  de: { select: "Auswählen", advanced: "Erweitert", advancedHint: "Verknüpfungen, Stores, Tippen und Reparatur: die selten gebrauchten Einstellungen.",
    installed: "Installierte Plugins", update: "Aktualisieren", remove: "Entfernen", removeBody: "{name} und seine Einstellungen werden von diesem PC entfernt. Du kannst es im Store wieder installieren.",
    removeFailed: "{name} lässt sich gerade nicht entfernen. Versuche es gleich noch einmal.", off: "Aus", none: "Keine Plugins installiert.", yours: "Deins",
    fix: "Beheben", tryThis: "Versuche: {step}" },
  pt: { select: "Selecionar", advanced: "Avançado", advancedHint: "Atalhos, lojas, escrita e reparação: as definições que raramente precisa.",
    installed: "Plugins instalados", update: "Atualizar", remove: "Remover", removeBody: "{name} e as suas definições são removidos deste PC. Pode voltar a instalá-lo na Loja.",
    removeFailed: "Não é possível remover {name} agora. Tente novamente daqui a pouco.", off: "Desligado", none: "Nenhum plugin instalado.", yours: "Seu",
    fix: "Corrigir", tryThis: "Experimente: {step}" },
  uk: { select: "Вибрати", advanced: "Додатково", advancedHint: "Ярлики, магазини, введення й відновлення: налаштування, потрібні рідко.",
    installed: "Встановлені плагіни", update: "Оновити", remove: "Видалити", removeBody: "{name} і його налаштування буде видалено з цього ПК. Його можна встановити знову з Магазину.",
    removeFailed: "Зараз не вдається видалити {name}. Спробуйте трохи пізніше.", off: "Вимкнено", none: "Плагінів не встановлено.", yours: "Ваш",
    fix: "Виправити", tryThis: "Спробуйте: {step}" },
  ru: { select: "Выбрать", advanced: "Дополнительно", advancedHint: "Ярлыки, магазины, ввод и восстановление: настройки, которые нужны редко.",
    installed: "Установленные плагины", update: "Обновить", remove: "Удалить", removeBody: "{name} и его настройки будут удалены с этого ПК. Его можно снова установить из Магазина.",
    removeFailed: "Сейчас не удаётся удалить {name}. Попробуйте чуть позже.", off: "Выключен", none: "Плагины не установлены.", yours: "Ваш",
    fix: "Исправить", tryThis: "Попробуйте: {step}" },
  zh: { select: "选择", advanced: "高级", advancedHint: "快捷方式、商店、输入和修复：不常用的设置。",
    installed: "已安装的插件", update: "更新", remove: "移除", removeBody: "将从这台电脑上移除 {name} 及其设置。之后可以从商店重新安装。",
    removeFailed: "现在无法移除 {name}。请稍后再试。", off: "已关闭", none: "没有安装插件。", yours: "你的",
    fix: "修复", tryThis: "试试：{step}" },
  ja: { select: "選択", advanced: "詳細設定", advancedHint: "ショートカット、ストア、入力、修復など、あまり使わない設定です。",
    installed: "インストール済みのプラグイン", update: "アップデート", remove: "削除", removeBody: "{name} とその設定をこの PC から削除します。ストアからもう一度インストールできます。",
    removeFailed: "今は {name} を削除できません。しばらくしてからもう一度お試しください。", off: "オフ", none: "プラグインはインストールされていません。", yours: "あなたの",
    fix: "修正", tryThis: "試してください：{step}" },
  ko: { select: "선택", advanced: "고급", advancedHint: "바로 가기, 스토어, 입력, 복구 등 자주 쓰지 않는 설정입니다.",
    installed: "설치된 플러그인", update: "업데이트", remove: "제거", removeBody: "이 PC에서 {name}와(과) 설정이 제거됩니다. 스토어에서 다시 설치할 수 있습니다.",
    removeFailed: "지금은 {name}을(를) 제거할 수 없습니다. 잠시 후 다시 시도하세요.", off: "꺼짐", none: "설치된 플러그인이 없습니다.", yours: "내 플러그인",
    fix: "해결", tryThis: "이렇게 해 보세요: {step}" },
  hi: { select: "चुनें", advanced: "उन्नत", advancedHint: "शॉर्टकट, स्टोर, टाइपिंग और मरम्मत: कम इस्तेमाल होने वाली सेटिंग्स।",
    installed: "इंस्टॉल किए गए प्लगइन", update: "अपडेट करें", remove: "हटाएँ", removeBody: "{name} और उसकी सेटिंग्स इस PC से हट जाएँगी। आप इसे स्टोर से फिर इंस्टॉल कर सकते हैं।",
    removeFailed: "{name} अभी नहीं हट सकता। थोड़ी देर में फिर कोशिश करें।", off: "बंद", none: "कोई प्लगइन इंस्टॉल नहीं है।", yours: "आपका",
    fix: "ठीक करें", tryThis: "यह आज़माएँ: {step}" },
};

const qam: Record<string, Qam348Copy> = {
  en: { settings: "Settings", power: "Power", alerts: "{n} need attention", muteMic: "Mute microphone", hdr: "HDR output", keepTvOut: "Keep TV out", streamMode: "Stream mode",
    overlay: "Performance overlay", off: "Off", fps: "FPS", compact: "Compact", full: "Full",
    perGame: "Per-game settings", noGame: "No game running", back: "Back", profile: "Profile for this game", profileHint: "These settings apply whenever this game runs.",
    frameLimit: "Frame limit", unlimited: "Unlimited", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR for this game" },
  it: { settings: "Impostazioni", power: "Alimentazione", alerts: "{n} da controllare", muteMic: "Silenzia microfono", hdr: "Uscita HDR", keepTvOut: "Lascia stare la TV", streamMode: "Modalità streaming",
    overlay: "Overlay prestazioni", off: "Spento", fps: "FPS", compact: "Compatto", full: "Completo",
    perGame: "Impostazioni per gioco", noGame: "Nessun gioco in corso", back: "Indietro", profile: "Profilo per questo gioco", profileHint: "Queste impostazioni valgono ogni volta che parte questo gioco.",
    frameLimit: "Limite fotogrammi", unlimited: "Nessun limite", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR per questo gioco" },
  es: { settings: "Ajustes", power: "Energía", alerts: "{n} requieren atención", muteMic: "Silenciar micrófono", hdr: "Salida HDR", keepTvOut: "Deja la TV tranquila", streamMode: "Modo streaming",
    overlay: "Indicador de rendimiento", off: "No", fps: "FPS", compact: "Compacto", full: "Completo",
    perGame: "Ajustes por juego", noGame: "Ningún juego en marcha", back: "Atrás", profile: "Perfil para este juego", profileHint: "Estos ajustes se aplican cada vez que se ejecuta este juego.",
    frameLimit: "Límite de fotogramas", unlimited: "Sin límite", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR para este juego" },
  fr: { settings: "Paramètres", power: "Alimentation", alerts: "{n} à vérifier", muteMic: "Couper le micro", hdr: "Sortie HDR", keepTvOut: "Laisser la TV tranquille", streamMode: "Mode streaming",
    overlay: "Affichage des performances", off: "Non", fps: "FPS", compact: "Compact", full: "Complet",
    perGame: "Réglages par jeu", noGame: "Aucun jeu en cours", back: "Retour", profile: "Profil pour ce jeu", profileHint: "Ces réglages s'appliquent chaque fois que ce jeu tourne.",
    frameLimit: "Limite d'images", unlimited: "Illimité", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR pour ce jeu" },
  de: { settings: "Einstellungen", power: "Energie", alerts: "{n} brauchen Aufmerksamkeit", muteMic: "Mikrofon stumm", hdr: "HDR-Ausgabe", keepTvOut: "TV in Ruhe lassen", streamMode: "Streaming-Modus",
    overlay: "Leistungsanzeige", off: "Aus", fps: "FPS", compact: "Kompakt", full: "Voll",
    perGame: "Spieleinstellungen", noGame: "Kein Spiel läuft", back: "Zurück", profile: "Profil für dieses Spiel", profileHint: "Diese Einstellungen gelten, wann immer dieses Spiel läuft.",
    frameLimit: "Bildratenlimit", unlimited: "Unbegrenzt", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR für dieses Spiel" },
  pt: { settings: "Definições", power: "Energia", alerts: "{n} precisam de atenção", muteMic: "Silenciar microfone", hdr: "Saída HDR", keepTvOut: "Deixar a TV em paz", streamMode: "Modo streaming",
    overlay: "Indicador de desempenho", off: "Não", fps: "FPS", compact: "Compacto", full: "Completo",
    perGame: "Definições por jogo", noGame: "Nenhum jogo a correr", back: "Voltar", profile: "Perfil para este jogo", profileHint: "Estas definições aplicam-se sempre que este jogo corre.",
    frameLimit: "Limite de fotogramas", unlimited: "Sem limite", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR para este jogo" },
  uk: { settings: "Налаштування", power: "Живлення", alerts: "Потребують уваги: {n}", muteMic: "Вимкнути мікрофон", hdr: "Вихід HDR", keepTvOut: "Не чіпати телевізор", streamMode: "Режим трансляції",
    overlay: "Показник продуктивності", off: "Вимк.", fps: "FPS", compact: "Стисло", full: "Повністю",
    perGame: "Налаштування гри", noGame: "Гра не запущена", back: "Назад", profile: "Профіль для цієї гри", profileHint: "Ці налаштування діють щоразу, коли запущено цю гру.",
    frameLimit: "Ліміт кадрів", unlimited: "Без обмежень", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR для цієї гри" },
  ru: { settings: "Настройки", power: "Питание", alerts: "Требуют внимания: {n}", muteMic: "Выключить микрофон", hdr: "Вывод HDR", keepTvOut: "Не трогать телевизор", streamMode: "Режим трансляции",
    overlay: "Индикатор производительности", off: "Выкл.", fps: "FPS", compact: "Кратко", full: "Полностью",
    perGame: "Настройки игры", noGame: "Игра не запущена", back: "Назад", profile: "Профиль для этой игры", profileHint: "Эти настройки действуют всякий раз, когда запущена эта игра.",
    frameLimit: "Ограничение кадров", unlimited: "Без ограничений", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "HDR для этой игры" },
  zh: { settings: "设置", power: "电源", alerts: "{n} 项需要注意", muteMic: "麦克风静音", hdr: "HDR 输出", keepTvOut: "不打扰电视", streamMode: "串流模式",
    overlay: "性能浮层", off: "关", fps: "FPS", compact: "简洁", full: "完整",
    perGame: "单个游戏设置", noGame: "没有正在运行的游戏", back: "返回", profile: "此游戏的配置", profileHint: "每次运行此游戏时都会使用这些设置。",
    frameLimit: "帧率限制", unlimited: "不限制", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "此游戏使用 HDR" },
  ja: { settings: "設定", power: "電源", alerts: "{n} 件の確認事項", muteMic: "マイクをミュート", hdr: "HDR 出力", keepTvOut: "テレビに触れない", streamMode: "ストリームモード",
    overlay: "パフォーマンス表示", off: "オフ", fps: "FPS", compact: "コンパクト", full: "フル",
    perGame: "ゲームごとの設定", noGame: "実行中のゲームはありません", back: "戻る", profile: "このゲームのプロファイル", profileHint: "このゲームを起動するたびにこの設定が使われます。",
    frameLimit: "フレームレート上限", unlimited: "上限なし", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "このゲームで HDR" },
  ko: { settings: "설정", power: "전원", alerts: "확인 필요 {n}개", muteMic: "마이크 음소거", hdr: "HDR 출력", keepTvOut: "TV 건드리지 않기", streamMode: "스트리밍 모드",
    overlay: "성능 오버레이", off: "끔", fps: "FPS", compact: "간단히", full: "전체",
    perGame: "게임별 설정", noGame: "실행 중인 게임 없음", back: "뒤로", profile: "이 게임의 프로필", profileHint: "이 게임을 실행할 때마다 이 설정이 적용됩니다.",
    frameLimit: "프레임 제한", unlimited: "제한 없음", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "이 게임에서 HDR" },
  hi: { settings: "सेटिंग्स", power: "पावर", alerts: "{n} पर ध्यान दें", muteMic: "माइक्रोफ़ोन म्यूट", hdr: "HDR आउटपुट", keepTvOut: "TV को न छेड़ें", streamMode: "स्ट्रीम मोड",
    overlay: "परफ़ॉर्मेंस ओवरले", off: "बंद", fps: "FPS", compact: "छोटा", full: "पूरा",
    perGame: "हर गेम की सेटिंग्स", noGame: "कोई गेम नहीं चल रहा", back: "वापस", profile: "इस गेम की प्रोफ़ाइल", profileHint: "यह गेम जब भी चले, ये सेटिंग्स लागू होती हैं।",
    frameLimit: "फ़्रेम सीमा", unlimited: "कोई सीमा नहीं", antiLag: "AMD Anti-Lag", lossless: "Lossless Scaling", gameHdr: "इस गेम के लिए HDR" },
};

const language = (locale: string) => {
  const value = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return value === "ua" ? "uk" : value;
};
export const dash348Languages = Object.keys(dash);
export const qam348Languages = Object.keys(qam);
export function dash348Copy(locale: string): Dash348Copy { return { ...dash.en, ...(dash[language(locale)] ?? {}) }; }
export function qam348Copy(locale: string): Qam348Copy { return { ...qam.en, ...(qam[language(locale)] ?? {}) }; }
export function fill348(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => key in values ? String(values[key]) : match);
}
