// Eternal Core: the text Jarvis's own Quick Access tab adds (Core UI phase 1), in Core's 12 languages. The rest of
// Jarvis's text is jarvisReport.ts. Self-contained: tests load it alone.

type Copy = { tap: string; tapOff: string; last: string };

const en: Copy = { tap: "Tap {talk} to talk · hold it to open or close Jarvis", tapOff: "Tap {talk} to talk · or hold it while you speak", last: "Last answer" };

const copy: Record<string, Copy> = {
  en,
  it: { tap: "Tocca {talk} per parlare · tienilo premuto per aprire o chiudere Jarvis", tapOff: "Tocca {talk} per parlare · oppure tienilo premuto mentre parli", last: "Ultima risposta" },
  es: { tap: "Toca {talk} para hablar · mantenlo para abrir o cerrar Jarvis", tapOff: "Toca {talk} para hablar · o mantenlo mientras hablas", last: "Última respuesta" },
  fr: { tap: "Touchez {talk} pour parler · maintenez pour ouvrir ou fermer Jarvis", tapOff: "Touchez {talk} pour parler · ou maintenez pendant que vous parlez", last: "Dernière réponse" },
  de: { tap: "{talk} tippen zum Sprechen · halten öffnet oder schließt Jarvis", tapOff: "{talk} tippen zum Sprechen · oder beim Sprechen halten", last: "Letzte Antwort" },
  pt: { tap: "Toque em {talk} para falar · segure para abrir ou fechar o Jarvis", tapOff: "Toque em {talk} para falar · ou segure enquanto fala", last: "Última resposta" },
  uk: { tap: "Торкніться {talk}, щоб говорити · утримуйте, щоб відкрити або закрити Jarvis", tapOff: "Торкніться {talk}, щоб говорити · або утримуйте, поки говорите", last: "Остання відповідь" },
  ru: { tap: "Коснитесь {talk}, чтобы говорить · удерживайте, чтобы открыть или закрыть Jarvis", tapOff: "Коснитесь {talk}, чтобы говорить · или удерживайте, пока говорите", last: "Последний ответ" },
  zh: { tap: "轻按 {talk} 对话 · 按住打开或关闭 Jarvis", tapOff: "轻按 {talk} 对话 · 或说话时按住", last: "最新回答" },
  ja: { tap: "{talk} を軽く押して話す · 長押しで Jarvis を開閉", tapOff: "{talk} を軽く押して話す · または話す間長押し", last: "最新の回答" },
  ko: { tap: "{talk}을(를) 짧게 눌러 대화 · 길게 누르면 Jarvis 열기/닫기", tapOff: "{talk}을(를) 짧게 눌러 대화 · 또는 말하는 동안 누르고 있기", last: "마지막 답변" },
  hi: { tap: "बात करने के लिए {talk} टैप करें · Jarvis खोलने या बंद करने के लिए दबाए रखें", tapOff: "बात करने के लिए {talk} टैप करें · या बोलते समय दबाए रखें", last: "आख़िरी जवाब" },
};

export const jarvisTabLanguages = Object.keys(copy);

export function jarvisTabCopy(locale: string): Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? en;
}

// The tab's L5+R5 line (3.3.5: a tap talks; with tapOpens a hold opens or closes the tab, without it a hold is push-to-talk), from the agent's state (combos.talk, tapOpens). Empty when talking has no combo.
export function jarvisTapLine(state: { combos?: { talk?: unknown }; tapOpens?: unknown } | null | undefined, locale: string): string {
  const talk = typeof state?.combos?.talk === "string" && /^[A-Z0-9+]{2,40}$/.test(state.combos.talk) ? state.combos.talk : "";
  if (!talk) return "";
  const text = jarvisTabCopy(locale);
  return (state?.tapOpens === false ? text.tapOff : text.tap).replace("{talk}", talk);
}

// ---- 3.4.20 (X21, Gemini's Jarvis in Quick Access spec): the one-screen voice panel's words ----
// kicker*: the status on the title row (shown in capitals); orb / orbListening: the label under the voice core; keys:
// the hint row ({keys} is where the keycaps go); screenHint / type / typeHint: the two rows; privacy: the setup state's
// line; openSetup: its one row; setup: the footer's third button.
export type JarvisX21Copy = {
  kickerReady: string; kickerListening: string; kickerSetup: string; kickerOffline: string;
  orb: string; orbListening: string; keys: string; keysOff: string;
  screenHint: string; type: string; typeHint: string; privacy: string; openSetup: string; setup: string;
};
const x21en: JarvisX21Copy = {
  kickerReady: "Ready", kickerListening: "Listening…", kickerSetup: "Setup needed", kickerOffline: "Offline",
  orb: "Talk to Jarvis", orbListening: "Listening - speak now", keys: "Tap {keys} to talk · Hold to open or close", keysOff: "Tap {keys} to talk · Hold while you speak",
  screenHint: "Ask about game", type: "Type a question", typeHint: "Keyboard",
  privacy: "Nothing is sent until you ask. Locks, garage, and alarm always stay on your phone.", openSetup: "Open Setup · Add API key", setup: "Setup",
};
const x21: Record<string, JarvisX21Copy> = {
  en: x21en,
  it: { kickerReady: "Pronto", kickerListening: "In ascolto…", kickerSetup: "Da configurare", kickerOffline: "Non in linea",
    orb: "Parla con Jarvis", orbListening: "In ascolto - parla ora", keys: "Tocca {keys} per parlare · Tieni premuto per aprire o chiudere", keysOff: "Tocca {keys} per parlare · Tieni premuto mentre parli",
    screenHint: "Chiedi del gioco", type: "Scrivi una domanda", typeHint: "Tastiera",
    privacy: "Non viene inviato niente finché non lo chiedi. Serrature, garage e allarme restano sempre sul telefono.", openSetup: "Apri Configurazione · Aggiungi la chiave API", setup: "Configurazione" },
  es: { kickerReady: "Listo", kickerListening: "Escuchando…", kickerSetup: "Falta configurar", kickerOffline: "Sin conexión",
    orb: "Hablar con Jarvis", orbListening: "Escuchando - habla ahora", keys: "Toca {keys} para hablar · Mantén para abrir o cerrar", keysOff: "Toca {keys} para hablar · Mantén mientras hablas",
    screenHint: "Pregunta sobre el juego", type: "Escribe una pregunta", typeHint: "Teclado",
    privacy: "No se envía nada hasta que lo pidas. Cerraduras, garaje y alarma siempre se quedan en tu teléfono.", openSetup: "Abrir Configuración · Añadir clave API", setup: "Configuración" },
  fr: { kickerReady: "Prêt", kickerListening: "À l'écoute…", kickerSetup: "À configurer", kickerOffline: "Hors ligne",
    orb: "Parler à Jarvis", orbListening: "À l'écoute - parlez", keys: "Touchez {keys} pour parler · Maintenez pour ouvrir ou fermer", keysOff: "Touchez {keys} pour parler · Maintenez pendant que vous parlez",
    screenHint: "Question sur le jeu", type: "Écrire une question", typeHint: "Clavier",
    privacy: "Rien n'est envoyé tant que vous ne demandez pas. Serrures, garage et alarme restent toujours sur votre téléphone.", openSetup: "Ouvrir la configuration · Ajouter la clé API", setup: "Configuration" },
  de: { kickerReady: "Bereit", kickerListening: "Hört zu…", kickerSetup: "Einrichtung nötig", kickerOffline: "Offline",
    orb: "Mit Jarvis sprechen", orbListening: "Hört zu - jetzt sprechen", keys: "{keys} tippen zum Sprechen · Halten öffnet oder schließt", keysOff: "{keys} tippen zum Sprechen · Beim Sprechen halten",
    screenHint: "Frage zum Spiel", type: "Frage eintippen", typeHint: "Tastatur",
    privacy: "Nichts wird gesendet, bevor du fragst. Schlösser, Garage und Alarm bleiben immer auf deinem Telefon.", openSetup: "Einrichtung öffnen · API-Schlüssel hinzufügen", setup: "Einrichtung" },
  pt: { kickerReady: "Pronto", kickerListening: "A ouvir…", kickerSetup: "Falta configurar", kickerOffline: "Offline",
    orb: "Falar com o Jarvis", orbListening: "A ouvir - fale agora", keys: "Toque em {keys} para falar · Segure para abrir ou fechar", keysOff: "Toque em {keys} para falar · Segure enquanto fala",
    screenHint: "Pergunte sobre o jogo", type: "Escrever uma pergunta", typeHint: "Teclado",
    privacy: "Nada é enviado até você pedir. Fechaduras, garagem e alarme ficam sempre no seu telefone.", openSetup: "Abrir Configuração · Adicionar chave API", setup: "Configuração" },
  uk: { kickerReady: "Готово", kickerListening: "Слухаю…", kickerSetup: "Потрібне налаштування", kickerOffline: "Офлайн",
    orb: "Поговорити з Jarvis", orbListening: "Слухаю - говоріть", keys: "Торкніться {keys}, щоб говорити · Утримуйте, щоб відкрити або закрити", keysOff: "Торкніться {keys}, щоб говорити · Утримуйте, поки говорите",
    screenHint: "Запитати про гру", type: "Ввести запитання", typeHint: "Клавіатура",
    privacy: "Нічого не надсилається, доки ви не попросите. Замки, гараж і сигналізація завжди лишаються на телефоні.", openSetup: "Відкрити налаштування · Додати ключ API", setup: "Налаштування" },
  ru: { kickerReady: "Готово", kickerListening: "Слушаю…", kickerSetup: "Нужна настройка", kickerOffline: "Офлайн",
    orb: "Поговорить с Jarvis", orbListening: "Слушаю - говорите", keys: "Коснитесь {keys}, чтобы говорить · Удерживайте, чтобы открыть или закрыть", keysOff: "Коснитесь {keys}, чтобы говорить · Удерживайте, пока говорите",
    screenHint: "Спросить об игре", type: "Ввести вопрос", typeHint: "Клавиатура",
    privacy: "Ничего не отправляется, пока вы не попросите. Замки, гараж и сигнализация всегда остаются на телефоне.", openSetup: "Открыть настройку · Добавить ключ API", setup: "Настройка" },
  zh: { kickerReady: "就绪", kickerListening: "正在聆听…", kickerSetup: "需要设置", kickerOffline: "离线",
    orb: "与 Jarvis 对话", orbListening: "正在聆听 - 请说话", keys: "轻按 {keys} 对话 · 按住打开或关闭", keysOff: "轻按 {keys} 对话 · 说话时按住",
    screenHint: "询问游戏", type: "输入问题", typeHint: "键盘",
    privacy: "在你提问之前不会发送任何内容。门锁、车库和警报始终只在你的手机上操作。", openSetup: "打开设置 · 添加 API 密钥", setup: "设置" },
  ja: { kickerReady: "準備完了", kickerListening: "聞いています…", kickerSetup: "設定が必要", kickerOffline: "オフライン",
    orb: "Jarvis と話す", orbListening: "聞いています - どうぞ", keys: "{keys} を軽く押して話す · 長押しで開閉", keysOff: "{keys} を軽く押して話す · 話す間長押し",
    screenHint: "ゲームについて質問", type: "質問を入力", typeHint: "キーボード",
    privacy: "質問するまで何も送信されません。ロック、ガレージ、アラームは常にスマートフォンで操作します。", openSetup: "セットアップを開く · API キーを追加", setup: "セットアップ" },
  ko: { kickerReady: "준비됨", kickerListening: "듣는 중…", kickerSetup: "설정 필요", kickerOffline: "오프라인",
    orb: "Jarvis와 대화", orbListening: "듣는 중 - 말씀하세요", keys: "{keys}을(를) 짧게 눌러 대화 · 길게 눌러 열기/닫기", keysOff: "{keys}을(를) 짧게 눌러 대화 · 말하는 동안 누르기",
    screenHint: "게임에 대해 묻기", type: "질문 입력", typeHint: "키보드",
    privacy: "요청하기 전에는 아무것도 전송되지 않습니다. 잠금, 차고, 경보는 항상 휴대폰에서만 다룹니다.", openSetup: "설정 열기 · API 키 추가", setup: "설정" },
  hi: { kickerReady: "तैयार", kickerListening: "सुन रहा है…", kickerSetup: "सेटअप ज़रूरी", kickerOffline: "ऑफ़लाइन",
    orb: "Jarvis से बात करें", orbListening: "सुन रहा है - अब बोलें", keys: "बात करने के लिए {keys} टैप करें · खोलने या बंद करने के लिए दबाए रखें", keysOff: "बात करने के लिए {keys} टैप करें · बोलते समय दबाए रखें",
    screenHint: "गेम के बारे में पूछें", type: "सवाल टाइप करें", typeHint: "कीबोर्ड",
    privacy: "आपके पूछने तक कुछ नहीं भेजा जाता। ताले, गैराज और अलार्म हमेशा आपके फ़ोन पर रहते हैं।", openSetup: "सेटअप खोलें · API कुंजी जोड़ें", setup: "सेटअप" },
};
export const jarvisX21Languages = Object.keys(x21);
export function jarvisX21Copy(locale: string): JarvisX21Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return x21[language === "ua" ? "uk" : language] ?? x21en;
}
// The talk combo's keys for the hint row's keycaps ("L5+R5" -> ["L5", "R5"]); empty when talking has no combo.
export function jarvisTalkKeys(state: { combos?: { talk?: unknown } } | null | undefined): string[] {
  const talk = typeof state?.combos?.talk === "string" && /^[A-Z0-9+]{2,40}$/.test(state.combos.talk) ? state.combos.talk : "";
  return talk ? talk.split("+").filter(Boolean).slice(0, 4) : [];
}
// The title row's kicker from the agent's state and whether Jarvis is listening now.
export function jarvisKicker(state: { enabled?: boolean; status?: string } | null | undefined, listening: boolean): "ready" | "listening" | "setup" | "offline" | null {
  if (state === undefined) return null;
  if (!state || state.enabled === false || state.status === "off") return "offline";
  if (state.status === "not-set-up" || state.status === "token-refused" || state.status === "key-refused") return "setup";
  if (listening) return "listening";
  return state.status === "connected" || state.status === "ready" || !state.status ? "ready" : "offline";
}
