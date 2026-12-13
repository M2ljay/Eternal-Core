// Eternal Core 3.5.1 (Mark V toasts and achievements): the words of the new toasts (kickers, rarity pills, the
// controller lines) and of Settings > Notifications' new rows, in Core's 12 languages. No plumbing words. Pure, no
// imports: tests/core3501-toasts.test.mjs loads it alone.

export type ToastWords = {
  unlocked: string; rare: string; ultra: string; mastered: string; progress: string; hardcore: string; points: string;
  connected: string; disconnected: string; player: string; reconnect: string; controller: string;
  autoShot: string; autoShotHint: string; soundsHint: string;
};

const words: Record<string, ToastWords> = {
  en: { unlocked: "Achievement unlocked", rare: "Rare", ultra: "Ultra rare", mastered: "Mastered", progress: "In progress", hardcore: "Hardcore", points: "{n} pts",
    connected: "Controller connected", disconnected: "Controller disconnected", player: "Player {n}", reconnect: "Reconnect", controller: "Controller",
    autoShot: "Auto-screenshot on Rare and Mastery unlocks", autoShotHint: "Keeps a picture of the moment when a rare achievement or a mastery pops.",
    soundsHint: "Core's chimes for system, downloads and achievements; Steam's sound for the rest." },
  it: { unlocked: "Obiettivo sbloccato", rare: "Raro", ultra: "Ultra raro", mastered: "Padroneggiato", progress: "In corso", hardcore: "Hardcore", points: "{n} pt",
    connected: "Controller connesso", disconnected: "Controller disconnesso", player: "Giocatore {n}", reconnect: "Ricollega", controller: "Controller",
    autoShot: "Screenshot automatico per sblocchi rari e padronanza", autoShotHint: "Conserva un'immagine del momento quando compare un obiettivo raro o una padronanza.",
    soundsHint: "I suoni di Core per sistema, download e obiettivi; il suono di Steam per il resto." },
  es: { unlocked: "Logro desbloqueado", rare: "Raro", ultra: "Ultrarraro", mastered: "Dominado", progress: "En curso", hardcore: "Hardcore", points: "{n} pts",
    connected: "Mando conectado", disconnected: "Mando desconectado", player: "Jugador {n}", reconnect: "Reconectar", controller: "Mando",
    autoShot: "Captura automática en logros raros y dominio", autoShotHint: "Guarda una imagen del momento cuando aparece un logro raro o un dominio.",
    soundsHint: "Los sonidos de Core para sistema, descargas y logros; el de Steam para el resto." },
  fr: { unlocked: "Succès débloqué", rare: "Rare", ultra: "Ultra rare", mastered: "Maîtrisé", progress: "En cours", hardcore: "Hardcore", points: "{n} pts",
    connected: "Manette connectée", disconnected: "Manette déconnectée", player: "Joueur {n}", reconnect: "Reconnecter", controller: "Manette",
    autoShot: "Capture auto pour les succès rares et la maîtrise", autoShotHint: "Garde une image du moment quand un succès rare ou une maîtrise apparaît.",
    soundsHint: "Les sons de Core pour le système, les téléchargements et les succès ; celui de Steam pour le reste." },
  de: { unlocked: "Erfolg freigeschaltet", rare: "Selten", ultra: "Ultraselten", mastered: "Gemeistert", progress: "In Arbeit", hardcore: "Hardcore", points: "{n} Pkt.",
    connected: "Controller verbunden", disconnected: "Controller getrennt", player: "Spieler {n}", reconnect: "Neu verbinden", controller: "Controller",
    autoShot: "Auto-Screenshot bei seltenen Erfolgen und Meisterschaft", autoShotHint: "Hält den Moment fest, wenn ein seltener Erfolg oder eine Meisterschaft erscheint.",
    soundsHint: "Cores Klänge für System, Downloads und Erfolge; Steams Ton für den Rest." },
  pt: { unlocked: "Conquista desbloqueada", rare: "Rara", ultra: "Ultrarrara", mastered: "Dominado", progress: "Em curso", hardcore: "Hardcore", points: "{n} pts",
    connected: "Comando ligado", disconnected: "Comando desligado", player: "Jogador {n}", reconnect: "Voltar a ligar", controller: "Comando",
    autoShot: "Captura automática em conquistas raras e domínio", autoShotHint: "Guarda uma imagem do momento quando surge uma conquista rara ou um domínio.",
    soundsHint: "Os sons do Core para sistema, transferências e conquistas; o do Steam para o resto." },
  uk: { unlocked: "Досягнення отримано", rare: "Рідкісне", ultra: "Надрідкісне", mastered: "Опановано", progress: "У процесі", hardcore: "Хардкор", points: "{n} оч.",
    connected: "Контролер під'єднано", disconnected: "Контролер від'єднано", player: "Гравець {n}", reconnect: "Під'єднати знову", controller: "Контролер",
    autoShot: "Автознімок за рідкісні досягнення та опанування", autoShotHint: "Зберігає знімок моменту, коли з'являється рідкісне досягнення або опанування.",
    soundsHint: "Звуки Core для системи, завантажень і досягнень; звук Steam для решти." },
  ru: { unlocked: "Достижение получено", rare: "Редкое", ultra: "Сверхредкое", mastered: "Освоено", progress: "В процессе", hardcore: "Хардкор", points: "{n} очк.",
    connected: "Контроллер подключён", disconnected: "Контроллер отключён", player: "Игрок {n}", reconnect: "Подключить снова", controller: "Контроллер",
    autoShot: "Автоснимок за редкие достижения и освоение", autoShotHint: "Сохраняет снимок момента, когда появляется редкое достижение или освоение.",
    soundsHint: "Звуки Core для системы, загрузок и достижений; звук Steam для остального." },
  zh: { unlocked: "成就已解锁", rare: "稀有", ultra: "极稀有", mastered: "已精通", progress: "进行中", hardcore: "硬核", points: "{n} 分",
    connected: "控制器已连接", disconnected: "控制器已断开", player: "玩家 {n}", reconnect: "重新连接", controller: "控制器",
    autoShot: "稀有与精通解锁时自动截图", autoShotHint: "在稀有成就或精通出现时留下那一刻的画面。",
    soundsHint: "系统、下载和成就使用 Core 的提示音；其他使用 Steam 的声音。" },
  ja: { unlocked: "実績を解除しました", rare: "レア", ultra: "ウルトラレア", mastered: "マスター", progress: "進行中", hardcore: "ハードコア", points: "{n} pt",
    connected: "コントローラーが接続されました", disconnected: "コントローラーが切断されました", player: "プレイヤー {n}", reconnect: "再接続", controller: "コントローラー",
    autoShot: "レア実績とマスター時に自動スクリーンショット", autoShotHint: "レア実績やマスターが出た瞬間を画像で残します。",
    soundsHint: "システム、ダウンロード、実績は Core のチャイム。それ以外は Steam のサウンド。" },
  ko: { unlocked: "도전 과제 달성", rare: "희귀", ultra: "초희귀", mastered: "마스터", progress: "진행 중", hardcore: "하드코어", points: "{n}점",
    connected: "컨트롤러 연결됨", disconnected: "컨트롤러 연결 끊김", player: "플레이어 {n}", reconnect: "다시 연결", controller: "컨트롤러",
    autoShot: "희귀 및 마스터 달성 시 자동 스크린샷", autoShotHint: "희귀 도전 과제나 마스터가 뜨는 순간을 사진으로 남깁니다.",
    soundsHint: "시스템, 다운로드, 도전 과제는 Core의 차임, 나머지는 Steam 소리." },
  hi: { unlocked: "उपलब्धि अनलॉक हुई", rare: "दुर्लभ", ultra: "अति दुर्लभ", mastered: "महारत", progress: "जारी", hardcore: "हार्डकोर", points: "{n} अंक",
    connected: "कंट्रोलर जुड़ा", disconnected: "कंट्रोलर हटा", player: "खिलाड़ी {n}", reconnect: "फिर से जोड़ें", controller: "कंट्रोलर",
    autoShot: "दुर्लभ और महारत अनलॉक पर ऑटो-स्क्रीनशॉट", autoShotHint: "दुर्लभ उपलब्धि या महारत दिखने पर उस पल की तस्वीर रखता है।",
    soundsHint: "सिस्टम, डाउनलोड और उपलब्धियों के लिए Core की ध्वनियाँ; बाकी के लिए Steam की आवाज़।" },
};

const language = (locale: string) => { const l = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return l === "ua" ? "uk" : l; };
export const toastWordLanguages = Object.keys(words);
export const toastWords = (locale: string): ToastWords => words[language(locale)] ?? words.en;
