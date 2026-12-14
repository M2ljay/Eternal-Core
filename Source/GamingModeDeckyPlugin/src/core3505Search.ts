// Eternal Core 3.5.5 (Mark V Wave 1): Search everything. The pure half (no imports; tests/core3505-search.test.mjs loads
// it alone): the matcher (accent-insensitive, best match first, initials such as "rdr2" for Red Dead Redemption 2 and
// "gta5" for Grand Theft Auto V, word starts, one typo), the ranking into headed groups (Ask Jarvis always last), the
// catalogues Core can search without asking anyone (every Settings > Core page and its rows with synonyms, Steam's
// Settings pages by route, the Quick Access panes), the words in Core's 12 languages, the debounced session that asks
// every source at once and lets any of them fail quietly to "not available", and the UI tour's searchEverything3505
// check. core3505SearchRuntime.ts is the Steam-bound half (the library, The Collector's ROMs, Awesome Mix, the mods
// bridge, the jumps); CoreSearch3505.tsx draws the Quick Access pane and the block on Steam's Search page.
//
// Nothing here or in the runtime reads a credential: the sources are Steam's own app list, The Collector's collections
// and its mods bridge (which never accepts or answers a path), Awesome Mix's public now-playing record and its routes,
// and Core's own catalogues. The query goes to Jarvis only when the user picks Ask Jarvis.

export const SEARCH_3505_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;
type Lang = typeof SEARCH_3505_LANGUAGES[number];
const languageOf = (locale: unknown): Lang => {
  const raw = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const code = raw === "ua" ? "uk" : raw;
  return (SEARCH_3505_LANGUAGES as readonly string[]).includes(code) ? code as Lang : "en";
};
const indexOf = (locale: unknown) => SEARCH_3505_LANGUAGES.indexOf(languageOf(locale));

// ---- Matching ----

const ROMAN: Record<string, string> = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10", xi: "11", xii: "12", xiii: "13" };
// Lower case, accents and marks gone, ligatures spelled out, every run of punctuation one space.
export function foldText(value: unknown): string {
  let text = String(value ?? "").replace(/[™®©]/g, "");
  try { text = text.normalize("NFKD"); } catch { /* As it is. */ }
  text = text.replace(/[̀-ͯ᪰-᫿⃐-⃿]/g, "").toLowerCase()
    .replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/œ/g, "oe").replace(/ø/g, "o").replace(/đ/g, "d").replace(/ł/g, "l").replace(/&/g, " and ")
    .replace(/[™®©]/g, "");
  try { text = text.replace(/[^\p{L}\p{N}]+/gu, " "); } catch { text = text.replace(/[^a-z0-9À-￿]+/g, " "); }
  return text.replace(/\s+/g, " ").trim();
}
// The first letter of each word; a number word and a Roman numeral count whole ("rdr2", "gta5", "ff7").
export function initialsOf(folded: string): string {
  let out = "";
  for (const word of folded.split(" ")) {
    if (!word) continue;
    if (/^\d+$/.test(word)) out += word;
    else if (ROMAN[word] && out) out += ROMAN[word];
    else out += word[0];
  }
  return out;
}
// Damerau-Levenshtein distance, capped (answers cap + 1 once it is exceeded).
export function editDistance(a: string, b: string, cap = 2): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) { rows.push([i]); }
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = cap + 1;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, rows[i - 2][j - 2] + 1);
      rows[i][j] = value;
      if (value < best) best = value;
    }
    if (best > cap) return cap + 1;
  }
  return rows[a.length][b.length];
}
// How well `query` matches `target`, 0 (not at all) to 1000 (the same words). Both are folded first.
export function matchScore(query: string, target: string): number {
  const q = foldText(query);
  const t = foldText(target);
  if (!q || !t) return 0;
  if (t === q) return 1000;
  if (t.startsWith(q)) return 950 - Math.min(50, t.length - q.length);
  const words = t.split(" ");
  const qc = q.replace(/ /g, "");
  const tc = t.replace(/ /g, "");
  const initials = initialsOf(t);
  if (qc.length >= 2 && initials.length >= 2 && initials.startsWith(qc) && /[a-z]/.test(qc)) return 880 - Math.min(40, initials.length - qc.length);
  if (words.some(word => word.startsWith(q))) return 820;
  const qwords = q.split(" ");
  const used = new Set<number>();
  const allPrefixes = qwords.every(qw => { const at = words.findIndex((word, index) => !used.has(index) && word.startsWith(qw)); if (at < 0) return false; used.add(at); return true; });
  if (allPrefixes) return 760;
  const at = t.indexOf(q);
  if (at >= 0) return 700 - Math.min(60, at);
  if (qc.length >= 3 && tc.includes(qc)) return 650;
  // One typo per query word of four letters or more (each word must still find a home).
  if (qwords.every(qw => qw.length >= 4 ? words.some(word => editDistance(qw, word.slice(0, qw.length), 1) <= 1 || editDistance(qw, word, 1) <= 1) : words.some(word => word.startsWith(qw))) && qwords.some(qw => qw.length >= 4)) return 520;
  // The letters in order, close together ("zlda" in "zelda").
  if (qc.length >= 3) {
    let from = 0, first = -1, last = -1;
    for (const ch of qc) { const found = tc.indexOf(ch, from); if (found < 0) { first = -2; break; } if (first < 0) first = found; last = found; from = found + 1; }
    if (first >= 0) { const span = last - first + 1; const density = qc.length / span; if (density >= 0.5) return Math.round(300 + 200 * density); }
  }
  return 0;
}
export const MATCH_MIN = 300;

// ---- Results ----

export type SearchGroup = "games" | "roms" | "music" | "mods" | "settings" | "steamSettings" | "quick" | "jarvis";
export const SEARCH_GROUPS: readonly SearchGroup[] = ["games", "roms", "music", "mods", "settings", "steamSettings", "quick", "jarvis"];
export const GROUP_LIMITS: Readonly<Record<SearchGroup, number>> = Object.freeze({ games: 6, roms: 6, music: 4, mods: 4, settings: 6, steamSettings: 4, quick: 4, jarvis: 1 });
export type SearchAction =
  | { kind: "game"; appid: number }
  | { kind: "route"; route: string }
  | { kind: "core-settings"; page: string; row?: string; sub?: string; anchor?: string; label?: string }
  | { kind: "qam"; tab: number; pane?: string }
  | { kind: "jarvis"; query: string };
export type SearchItem = { id: string; group: SearchGroup; title: string; subtitle?: string; terms?: readonly string[]; action: SearchAction; boost?: number; art?: string };
export type RankedItem = SearchItem & { score: number };
export type RankedGroup = { group: SearchGroup; items: RankedItem[]; best: number };

export function itemScore(query: string, item: SearchItem): number {
  let best = matchScore(query, item.title);
  for (const term of item.terms ?? []) { const value = Math.round(matchScore(query, term) * 0.92); if (value > best) best = value; }
  // A query of several words may find them across the name and its synonyms ("kill process": Task manager).
  if (best < MATCH_MIN && /\s/.test(query.trim()) && item.terms?.length) { const value = Math.round(matchScore(query, [item.title, ...item.terms].join(" ")) * 0.85); if (value > best) best = value; }
  return best > 0 ? best + (item.boost ?? 0) : 0;
}
// The groups for a query: every item scored, the weak ones dropped, each group best first and capped, the groups ordered
// by their best match (ties in SEARCH_GROUPS order), and Ask Jarvis last whenever there is a query.
export function rankResults(query: string, items: readonly SearchItem[], locale = "en"): RankedGroup[] {
  const q = String(query ?? "").trim();
  if (!foldText(q)) return [];
  const byGroup = new Map<SearchGroup, RankedItem[]>();
  const seen = new Set<string>();
  for (const item of items) {
    if (item.group === "jarvis" || seen.has(item.id)) continue;
    const score = itemScore(q, item);
    if (score < MATCH_MIN) continue;
    seen.add(item.id);
    const list = byGroup.get(item.group) ?? [];
    list.push({ ...item, score });
    byGroup.set(item.group, list);
  }
  const groups: RankedGroup[] = [];
  for (const [group, list] of byGroup) {
    list.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
    groups.push({ group, items: list.slice(0, GROUP_LIMITS[group]), best: list[0].score });
  }
  groups.sort((a, b) => b.best - a.best || SEARCH_GROUPS.indexOf(a.group) - SEARCH_GROUPS.indexOf(b.group));
  groups.push({ group: "jarvis", best: 0, items: [{ id: "jarvis:ask", group: "jarvis", title: searchWords3505(locale).askJarvis.replace("{q}", q.slice(0, 80)), action: { kind: "jarvis", query: q.slice(0, 500) }, score: 0 }] });
  return groups;
}

// ---- The catalogues ----

// Twelve names, in SEARCH_3505_LANGUAGES order.
type Names = readonly [string, string, string, string, string, string, string, string, string, string, string, string];
export type SettingsRow = { id: string; page: string; sub?: string; anchor?: string; names: Names; terms: readonly string[] };
// Settings > Core's pages (Core's group and the Steam pages Core's card sits on), by the id openCoreSettings takes.
export const SETTINGS_PAGES_3505: ReadonlyArray<{ page: string; names: Names; terms: readonly string[] }> = [
  { page: "voice", names: ["Voice", "Voce", "Voz", "Voix", "Sprache", "Voz", "Голос", "Голос", "语音", "音声", "음성", "आवाज़"], terms: ["microphone", "mic", "jarvis", "dictation", "speech"] },
  { page: "home-assistant", names: ["Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant", "Home Assistant"], terms: ["smart home", "house", "lights", "ha", "token"] },
  { page: "look", names: ["Look", "Aspetto", "Aspecto", "Apparence", "Aussehen", "Aparência", "Вигляд", "Внешний вид", "外观", "見た目", "모양", "रूप"], terms: ["theme", "appearance", "style", "ui", "design", "colours", "colors"] },
  { page: "power", names: ["Power", "Alimentazione", "Energía", "Alimentation", "Energie", "Energia", "Живлення", "Питание", "电源", "電源", "전원", "पावर"], terms: ["sleep", "shut down", "restart", "startup", "boot"] },
  { page: "streaming", names: ["Streaming", "Streaming", "Streaming", "Streaming", "Streaming", "Streaming", "Трансляція", "Трансляция", "串流", "ストリーミング", "스트리밍", "स्ट्रीमिंग"], terms: ["stream mode", "remote play", "steam frame", "vr", "cast"] },
  { page: "plugins", names: ["Plugins", "Plugin", "Plugins", "Plugins", "Plugins", "Plugins", "Плагіни", "Плагины", "插件", "プラグイン", "플러그인", "प्लगइन"], terms: ["store", "extensions", "add-ons", "addons"] },
  { page: "health", names: ["Health", "Stato", "Estado", "État", "Status", "Status", "Стан", "Состояние", "状态", "状態", "상태", "स्थिति"], terms: ["diagnostics", "problems", "errors", "repair", "fix", "troubleshoot"] },
  { page: "backup", names: ["Backup", "Backup", "Copia de seguridad", "Sauvegarde", "Sicherung", "Backup", "Резервна копія", "Резервная копия", "备份", "バックアップ", "백업", "बैकअप"], terms: ["restore", "save", "copy"] },
  { page: "sound", names: ["Sound", "Audio", "Sonido", "Son", "Ton", "Som", "Звук", "Звук", "声音", "サウンド", "사운드", "ध्वनि"], terms: ["audio", "volume", "speakers", "headphones"] },
  { page: "display", names: ["Display", "Schermo", "Pantalla", "Affichage", "Anzeige", "Tela", "Дисплей", "Дисплей", "显示", "ディスプレイ", "디스플레이", "डिस्प्ले"], terms: ["screen", "tv", "hdr", "resolution", "graphics", "performance"] },
  { page: "controller", names: ["Controller", "Controller", "Mando", "Manette", "Controller", "Controle", "Контролер", "Контроллер", "控制器", "コントローラー", "컨트롤러", "कंट्रोलर"], terms: ["gamepad", "joypad", "buttons"] },
  { page: "notifications", names: ["Notifications", "Notifiche", "Notificaciones", "Notifications", "Benachrichtigungen", "Notificações", "Сповіщення", "Уведомления", "通知", "通知", "알림", "सूचनाएँ"], terms: ["toasts", "alerts", "popups"] },
  { page: "updates", names: ["Updates", "Aggiornamenti", "Actualizaciones", "Mises à jour", "Updates", "Atualizações", "Оновлення", "Обновления", "更新", "アップデート", "업데이트", "अपडेट"], terms: ["system", "about", "version", "upgrade"] },
];
export const SETTINGS_ROWS_3505: readonly SettingsRow[] = [
  { id: "audio-output", page: "sound", anchor: "[data-core-audio-output]", names: ["Audio output", "Uscita audio", "Salida de audio", "Sortie audio", "Audioausgabe", "Saída de áudio", "Аудіовихід", "Аудиовыход", "音频输出", "音声出力", "오디오 출력", "ऑडियो आउटपुट"], terms: ["speakers", "headphones", "tv sound", "output device"] },
  { id: "app-mixer", page: "sound", names: ["App volume", "Volume app", "Volumen de apps", "Volume des apps", "App-Lautstärke", "Volume dos apps", "Гучність програм", "Громкость приложений", "应用音量", "アプリ音量", "앱 볼륨", "ऐप वॉल्यूम"], terms: ["mixer", "per app volume", "discord volume"] },
  { id: "microphone", page: "voice", anchor: '[data-core-sound="input"]', names: ["Microphone", "Microfono", "Micrófono", "Micro", "Mikrofon", "Microfone", "Мікрофон", "Микрофон", "麦克风", "マイク", "마이크", "माइक्रोफ़ोन"], terms: ["mic", "input", "mute", "dji"] },
  { id: "jarvis", page: "voice", anchor: "[data-core-jarvis-core]", names: ["Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis", "Jarvis"], terms: ["assistant", "talk", "push to talk", "voice assistant", "ai"] },
  { id: "ha-connection", page: "home-assistant", names: ["Home Assistant connection", "Connessione a Home Assistant", "Conexión con Home Assistant", "Connexion à Home Assistant", "Home-Assistant-Verbindung", "Conexão com Home Assistant", "Підключення Home Assistant", "Подключение Home Assistant", "Home Assistant 连接", "Home Assistant の接続", "Home Assistant 연결", "Home Assistant कनेक्शन"], terms: ["address", "server", "token", "lights"] },
  { id: "performance-profile", page: "display", names: ["Performance profile", "Profilo prestazioni", "Perfil de rendimiento", "Profil de performances", "Leistungsprofil", "Perfil de desempenho", "Профіль продуктивності", "Профиль производительности", "性能配置", "パフォーマンスプロファイル", "성능 프로필", "परफ़ॉर्मेंस प्रोफ़ाइल"], terms: ["tdp", "power mode", "fps", "speed"] },
  { id: "frame-timing", page: "display", names: ["Frame timing", "Tempi dei frame", "Tiempo de fotogramas", "Temps d'image", "Frame-Timing", "Tempo de quadros", "Час кадрів", "Время кадров", "帧时间", "フレームタイミング", "프레임 타이밍", "फ़्रेम टाइमिंग"], terms: ["measurement", "fps", "stutter", "overlay"] },
  { id: "game-graphics", page: "display", names: ["Game graphics", "Grafica dei giochi", "Gráficos de juegos", "Graphismes des jeux", "Spielgrafik", "Gráficos dos jogos", "Графіка ігор", "Графика игр", "游戏画面", "ゲームグラフィック", "게임 그래픽", "गेम ग्राफ़िक्स"], terms: ["shaders", "shader cache", "nvidia", "radeon", "amd"] },
  { id: "lossless", page: "display", names: ["Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling", "Lossless Scaling"], terms: ["frame generation", "upscaling", "lsfg"] },
  { id: "startup-mode", page: "power", anchor: "[data-core-startup-mode]", names: ["Startup mode", "Modalità di avvio", "Modo de inicio", "Mode de démarrage", "Startmodus", "Modo de inicialização", "Режим запуску", "Режим запуска", "启动模式", "起動モード", "시작 모드", "स्टार्टअप मोड"], terms: ["boot into gaming mode", "desktop", "gaming mode", "start"] },
  { id: "update-night", page: "power", names: ["Update night", "Notte degli aggiornamenti", "Noche de actualizaciones", "Nuit des mises à jour", "Update-Nacht", "Noite de atualizações", "Ніч оновлень", "Ночь обновлений", "夜间更新", "夜間アップデート", "야간 업데이트", "अपडेट नाइट"], terms: ["windows update", "overnight", "schedule"] },
  { id: "sleep", page: "power", names: ["Sleep", "Sospensione", "Suspensión", "Veille", "Ruhezustand", "Suspensão", "Сон", "Сон", "睡眠", "スリープ", "절전", "स्लीप"], terms: ["standby", "sleep animation", "wake"] },
  { id: "controller-wake", page: "controller", names: ["Wake with a controller", "Riattiva con il controller", "Despertar con el mando", "Réveil par la manette", "Mit dem Controller aufwecken", "Despertar pelo controle", "Пробудження контролером", "Пробуждение контроллером", "用控制器唤醒", "コントローラーで復帰", "컨트롤러로 깨우기", "कंट्रोलर से जगाएँ"], terms: ["wake pc", "bluetooth wake", "power on"] },
  { id: "menu-input", page: "controller", names: ["Back buttons in menus", "Tasti posteriori nei menu", "Botones traseros en menús", "Boutons arrière dans les menus", "Rücktasten in Menüs", "Botões traseiros nos menus", "Задні кнопки в меню", "Задние кнопки в меню", "菜单中的背键", "メニューの背面ボタン", "메뉴의 후면 버튼", "मेनू में पीछे के बटन"], terms: ["paddles", "l4", "r4", "trackpad"] },
  { id: "notification-settings", page: "notifications", anchor: "[data-core-settings-notifications]", names: ["Toasts and sounds", "Notifiche e suoni", "Avisos y sonidos", "Notifications et sons", "Hinweise und Töne", "Avisos e sons", "Сповіщення і звуки", "Уведомления и звуки", "通知与声音", "通知とサウンド", "알림과 소리", "सूचनाएँ और ध्वनियाँ"], terms: ["toast position", "chime", "do not disturb", "achievement popups"] },
  { id: "core-ui", page: "look", names: ["Core UI", "Interfaccia Core", "Interfaz de Core", "Interface Core", "Core-Oberfläche", "Interface do Core", "Інтерфейс Core", "Интерфейс Core", "Core 界面", "Core UI", "Core UI", "Core UI"], terms: ["theme", "big picture style", "styler"] },
  { id: "boot-sound", page: "look", names: ["Boot sound", "Suono di avvio", "Sonido de arranque", "Son de démarrage", "Startton", "Som de inicialização", "Звук запуску", "Звук запуска", "开机声音", "起動音", "부팅 소리", "बूट ध्वनि"], terms: ["startup sound", "intro"] },
  { id: "store-theme", page: "look", names: ["Store theme", "Tema del negozio", "Tema de la tienda", "Thème de la boutique", "Shop-Design", "Tema da loja", "Тема крамниці", "Тема магазина", "商店主题", "ストアのテーマ", "상점 테마", "स्टोर थीम"], terms: ["steam store", "shop"] },
  { id: "launch-screen", page: "look", anchor: "[data-core-settings-launch]", names: ["Launch screen", "Schermata di avvio gioco", "Pantalla de inicio de juego", "Écran de lancement", "Startbildschirm", "Tela de inicialização", "Екран запуску", "Экран запуска", "启动画面", "起動画面", "실행 화면", "लॉन्च स्क्रीन"], terms: ["loading screen", "curtain", "splash"] },
  { id: "weather", page: "look", anchor: "[data-core-weather-head]", names: ["Weather", "Meteo", "Tiempo", "Météo", "Wetter", "Clima", "Погода", "Погода", "天气", "天気", "날씨", "मौसम"], terms: ["temperature", "city", "forecast"] },
  { id: "club", page: "look", names: ["Club", "Club", "Club", "Club", "Club", "Clube", "Клуб", "Клуб", "俱乐部", "クラブ", "클럽", "क्लब"], terms: ["club name", "friends"] },
  { id: "stream-sleep", page: "streaming", anchor: "[data-core-power-stream-sleep]", names: ["Sleep after streaming", "Sospendi dopo lo streaming", "Suspender tras la transmisión", "Veille après le streaming", "Ruhezustand nach dem Streamen", "Suspender após o streaming", "Сон після трансляції", "Сон после трансляции", "串流后睡眠", "ストリーミング後にスリープ", "스트리밍 후 절전", "स्ट्रीमिंग के बाद स्लीप"], terms: ["steam frame", "vr sleep"] },
  { id: "plugin-store", page: "plugins", anchor: "[data-core-plugins-store]", names: ["Plugin store", "Negozio plugin", "Tienda de plugins", "Boutique de plugins", "Plugin-Shop", "Loja de plugins", "Крамниця плагінів", "Магазин плагинов", "插件商店", "プラグインストア", "플러그인 스토어", "प्लगइन स्टोर"], terms: ["install plugin", "browse", "catalog"] },
  { id: "installed-plugins", page: "plugins", anchor: "[data-core-plugins-list]", names: ["Your plugins", "I tuoi plugin", "Tus plugins", "Tes plugins", "Deine Plugins", "Seus plugins", "Ваші плагіни", "Ваши плагины", "你的插件", "あなたのプラグイン", "내 플러그인", "आपके प्लगइन"], terms: ["the collector", "awesome mix", "forge", "assemble", "installed"] },
  { id: "health-status", page: "health", sub: "status", anchor: '[data-core-health-tab="status"]', names: ["Health status", "Stato del sistema", "Estado del sistema", "État du système", "Systemstatus", "Status do sistema", "Стан системи", "Состояние системы", "系统状态", "システム状態", "시스템 상태", "सिस्टम स्थिति"], terms: ["temperatures", "storage", "quick check"] },
  { id: "recent-problems", page: "health", sub: "status", anchor: "[data-core-errors-3505]", names: ["Recent problems", "Problemi recenti", "Problemas recientes", "Problèmes récents", "Letzte Probleme", "Problemas recentes", "Нещодавні проблеми", "Недавние проблемы", "最近的问题", "最近の問題", "최근 문제", "हाल की समस्याएँ"], terms: ["errors", "error log", "what went wrong", "details"] },
  { id: "task-manager", page: "health", sub: "tasks", anchor: '[data-core-health-tab="tasks"]', names: ["Task manager", "Gestione attività", "Administrador de tareas", "Gestionnaire des tâches", "Task-Manager", "Gerenciador de tarefas", "Диспетчер завдань", "Диспетчер задач", "任务管理器", "タスクマネージャー", "작업 관리자", "टास्क मैनेजर"], terms: ["processes", "close app", "kill", "running apps"] },
  { id: "restart-plugins", page: "health", sub: "tools", anchor: "[data-core-health-tools]", names: ["Restart plugins", "Riavvia i plugin", "Reiniciar plugins", "Redémarrer les plugins", "Plugins neu starten", "Reiniciar plugins", "Перезапустити плагіни", "Перезапустить плагины", "重启插件", "プラグインを再起動", "플러그인 다시 시작", "प्लगइन फिर से शुरू करें"], terms: ["repair", "fix", "reload"] },
  { id: "ui-tour", page: "health", sub: "advanced", anchor: '[data-core-system="tour"]', names: ["UI tour", "Tour dell'interfaccia", "Recorrido de la interfaz", "Visite de l'interface", "UI-Tour", "Tour da interface", "Тур інтерфейсом", "Тур по интерфейсу", "界面巡检", "UI ツアー", "UI 투어", "UI टूर"], terms: ["snapshot", "screenshots", "check"] },
  { id: "core-check", page: "health", sub: "advanced", anchor: '[data-core-system="core-check"]', names: ["Core check", "Controllo di Core", "Comprobación de Core", "Vérification de Core", "Core-Prüfung", "Verificação do Core", "Перевірка Core", "Проверка Core", "Core 检查", "Core チェック", "Core 점검", "Core जाँच"], terms: ["test", "diagnose"] },
  { id: "backup-now", page: "backup", names: ["Back up and restore", "Backup e ripristino", "Copia y restauración", "Sauvegarde et restauration", "Sichern und wiederherstellen", "Backup e restauração", "Резервування і відновлення", "Резервное копирование и восстановление", "备份与恢复", "バックアップと復元", "백업 및 복원", "बैकअप और रीस्टोर"], terms: ["whole console backup", "restore", "home server backup"] },
  { id: "core-updates", page: "updates", anchor: "[data-core-updates-about]", names: ["Core updates", "Aggiornamenti di Core", "Actualizaciones de Core", "Mises à jour de Core", "Core-Updates", "Atualizações do Core", "Оновлення Core", "Обновления Core", "Core 更新", "Core のアップデート", "Core 업데이트", "Core अपडेट"], terms: ["version", "about", "check for updates", "changelog"] },
  { id: "windows-updates", page: "updates", names: ["Windows and driver updates", "Aggiornamenti di Windows e driver", "Actualizaciones de Windows y controladores", "Mises à jour Windows et pilotes", "Windows- und Treiber-Updates", "Atualizações do Windows e drivers", "Оновлення Windows і драйверів", "Обновления Windows и драйверов", "Windows 与驱动更新", "Windows とドライバーの更新", "Windows 및 드라이버 업데이트", "Windows और ड्राइवर अपडेट"], terms: ["drivers", "gpu driver", "nvidia", "amd adrenalin"] },
];
// Steam's own Settings pages by route ("/settings/<id>"). Steam's own title in the user's language replaces the English
// name once Steam Settings has drawn this session (the settings merge records Steam's pages).
export const STEAM_SETTINGS_3505: ReadonlyArray<{ id: string; name: string; terms: readonly string[] }> = [
  { id: "general", name: "General", terms: ["account", "language"] }, { id: "system", name: "System", terms: ["steam update", "beta", "about"] },
  { id: "internet", name: "Internet", terms: ["wifi", "network", "ethernet"] }, { id: "display", name: "Display", terms: ["resolution", "scaling", "screen"] },
  { id: "audio", name: "Audio", terms: ["sound", "volume"] }, { id: "bluetooth", name: "Bluetooth", terms: ["pair", "headset"] },
  { id: "controller", name: "Controller", terms: ["gamepad", "steam input"] }, { id: "keyboard", name: "Keyboard", terms: ["on-screen keyboard", "typing"] },
  { id: "customization", name: "Customization", terms: ["startup movie", "theme", "customisation"] }, { id: "notifications", name: "Notifications", terms: ["toasts"] },
  { id: "friends", name: "Friends & Chat", terms: ["chat", "online status"] }, { id: "security", name: "Security", terms: ["pin", "lock screen", "steam guard"] },
  { id: "family", name: "Family", terms: ["parental", "children"] }, { id: "remoteplay", name: "Remote Play", terms: ["stream", "steam link"] },
  { id: "storage", name: "Storage", terms: ["drives", "disk", "space", "library folders"] }, { id: "downloads", name: "Downloads", terms: ["bandwidth", "download region"] },
  { id: "cloud", name: "Cloud", terms: ["steam cloud", "saves"] }, { id: "ingame", name: "In Game", terms: ["overlay", "fps counter", "screenshot"] },
  { id: "gamerecording", name: "Game Recording", terms: ["record", "clips", "video"] }, { id: "library", name: "Library", terms: ["collections", "hidden games"] },
  { id: "interface", name: "Interface", terms: ["language", "big picture"] }, { id: "home", name: "Home", terms: ["home page", "whats new"] },
  { id: "accessibility", name: "Accessibility", terms: ["text size", "high contrast", "reduce motion"] }, { id: "power", name: "Power", terms: ["sleep", "dim"] },
];
// The Quick Access panes and tabs. Core's tab is 0x50484B, Jarvis's 0x4A5256, Home's 0x484D45; Steam's own tabs by
// Steam's numbering (Decky's QuickAccessTab: Notifications 0, Friends 3, Settings 4, Performance 5, Help 6, Music 7).
export const CORE_TAB_3505 = 0x50484B;
export const JARVIS_TAB_3505 = 0x4A5256;
export const HOME_TAB_3505 = 0x484D45;
export type QuickEntry = { id: string; tab: number; pane?: string; word: keyof SearchWords; terms: readonly string[]; needsGame?: boolean };
export const QUICK_ENTRIES_3505: readonly QuickEntry[] = [
  { id: "core", tab: CORE_TAB_3505, pane: "main", word: "qCore", terms: ["quick settings", "volume", "brightness", "quick switch"] },
  { id: "players", tab: CORE_TAB_3505, pane: "players", word: "qPlayers", terms: ["controllers", "battery", "rumble", "p1", "player order"] },
  { id: "usage", tab: CORE_TAB_3505, pane: "usage", word: "qUsage", terms: ["cpu", "gpu", "ram", "temperature"] },
  { id: "audio", tab: CORE_TAB_3505, pane: "audio", word: "qAudio", terms: ["speakers", "headphones", "output"] },
  { id: "display", tab: CORE_TAB_3505, pane: "display", word: "qDisplay", terms: ["hdr", "tv picture", "brightness"] },
  { id: "game", tab: CORE_TAB_3505, pane: "game", word: "qGame", terms: ["this game", "per game", "fps limit"], needsGame: true },
  { id: "jarvis", tab: JARVIS_TAB_3505, word: "qJarvis", terms: ["assistant", "ask", "what's on screen", "talk"] },
  { id: "home", tab: HOME_TAB_3505, word: "qHome", terms: ["lights", "home assistant", "scenes", "house"] },
  { id: "notifications", tab: 0, word: "qNotifications", terms: ["toasts", "alerts"] },
  { id: "friends", tab: 3, word: "qFriends", terms: ["chat", "online"] },
  { id: "steam-quick", tab: 4, word: "qSteamQuick", terms: ["wifi", "bluetooth", "airplane"] },
  { id: "performance", tab: 5, word: "qPerformance", terms: ["fps", "overlay", "tdp", "frame limit"] },
  { id: "help", tab: 6, word: "qHelp", terms: ["manual", "support"] },
  { id: "music", tab: 7, word: "qMusic", terms: ["soundtrack", "steam music"] },
];

export function settingsItems(locale: string): SearchItem[] {
  const at = indexOf(locale);
  const pageName = new Map(SETTINGS_PAGES_3505.map(page => [page.page, page.names[at] || page.names[0]]));
  const words = searchWords3505(locale);
  const out: SearchItem[] = SETTINGS_PAGES_3505.map(page => ({ id: `settings:${page.page}`, group: "settings" as const, title: page.names[at] || page.names[0], subtitle: words.coreSettings,
    terms: [page.names[0], ...page.terms], action: { kind: "core-settings" as const, page: page.page } }));
  for (const row of SETTINGS_ROWS_3505) {
    const title = row.names[at] || row.names[0];
    out.push({ id: `settings:${row.page}:${row.id}`, group: "settings", title, subtitle: `${words.coreSettings} › ${pageName.get(row.page) ?? row.page}`, terms: [row.names[0], ...row.terms],
      action: { kind: "core-settings", page: row.page, row: row.id, sub: row.sub, anchor: row.anchor, label: title } });
  }
  return out;
}
// Steam's pages: Steam's own titles (and routes) when the settings merge has recorded them, else the list above.
export function steamSettingsItems(locale: string, recorded?: ReadonlyArray<{ title?: unknown; route?: unknown; identifier?: unknown; merged?: unknown }>): SearchItem[] {
  const words = searchWords3505(locale);
  const out: SearchItem[] = [];
  const seen = new Set<string>();
  for (const page of Array.isArray(recorded) ? recorded : []) {
    const route = typeof page?.route === "string" ? page.route.split(/[?#]/)[0] : "";
    const title = typeof page?.title === "string" ? page.title.trim() : "";
    const id = route.split("/").filter(Boolean).pop() ?? "";
    if (!route.startsWith("/settings/") || !title || route.includes(":") || String(page?.identifier ?? "").startsWith("core-") || page?.merged) continue;
    const known = STEAM_SETTINGS_3505.find(entry => entry.id === id);
    seen.add(id);
    out.push({ id: `steam:${id}`, group: "steamSettings", title: title.slice(0, 60), subtitle: words.steamSettings, terms: known ? [known.name, ...known.terms] : [], action: { kind: "route", route } });
  }
  for (const entry of STEAM_SETTINGS_3505) {
    if (seen.has(entry.id)) continue;
    out.push({ id: `steam:${entry.id}`, group: "steamSettings", title: entry.name, subtitle: words.steamSettings, terms: entry.terms, action: { kind: "route", route: `/settings/${entry.id}` } });
  }
  return out;
}
export function quickItems(locale: string, options: { gameRunning?: boolean; jarvis?: boolean; home?: boolean } = {}): SearchItem[] {
  const words = searchWords3505(locale);
  return QUICK_ENTRIES_3505.filter(entry => (!entry.needsGame || options.gameRunning) && (entry.id !== "jarvis" || options.jarvis !== false) && (entry.id !== "home" || options.home !== false))
    .map(entry => ({ id: `quick:${entry.id}`, group: "quick" as const, title: String(words[entry.word]), subtitle: words.quickAccess, terms: [String(WORDS.en[entry.word]), ...entry.terms],
      action: { kind: "qam" as const, tab: entry.tab, pane: entry.pane } }));
}

// ---- Words ----

export type SearchWords = {
  title: string; placeholder: string; games: string; roms: string; music: string; mods: string; coreSettings: string; steamSettings: string; quickAccess: string; jarvis: string;
  askJarvis: string; askJarvisHint: string; installed: string; notInstalled: string; unavailable: string; noResults: string; typeToSearch: string; searching: string;
  playing: string; openMix: string; youtubeMusic: string; yourMusic: string; nowPlaying: string; modsFor: string; search: string; back: string;
  qCore: string; qPlayers: string; qUsage: string; qAudio: string; qDisplay: string; qGame: string; qJarvis: string; qHome: string; qNotifications: string;
  qFriends: string; qSteamQuick: string; qPerformance: string; qHelp: string; qMusic: string;
};
const WORDS: Record<Lang, SearchWords> = {
  en: { title: "Search everything", placeholder: "Games, ROMs, music, mods, settings…", games: "Games", roms: "ROMs", music: "Music", mods: "Mods", coreSettings: "Core settings", steamSettings: "Steam settings", quickAccess: "Quick Access", jarvis: "Jarvis",
    askJarvis: "Ask Jarvis: “{q}”", askJarvisHint: "Jarvis answers in his pane", installed: "Installed", notInstalled: "Not installed", unavailable: "Not available right now", noResults: "Nothing found for “{q}”.", typeToSearch: "Type to search everything on this console.", searching: "Searching…",
    playing: "Playing now", openMix: "Open Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Your Music", nowPlaying: "Now playing", modsFor: "Mods for {game}", search: "Search", back: "Back",
    qCore: "Core", qPlayers: "Players", qUsage: "Usage", qAudio: "Audio output", qDisplay: "Display", qGame: "Game settings", qJarvis: "Jarvis", qHome: "Home", qNotifications: "Notifications",
    qFriends: "Friends", qSteamQuick: "Steam quick settings", qPerformance: "Performance", qHelp: "Help", qMusic: "Steam music" },
  it: { title: "Cerca ovunque", placeholder: "Giochi, ROM, musica, mod, impostazioni…", games: "Giochi", roms: "ROM", music: "Musica", mods: "Mod", coreSettings: "Impostazioni di Core", steamSettings: "Impostazioni di Steam", quickAccess: "Accesso rapido", jarvis: "Jarvis",
    askJarvis: "Chiedi a Jarvis: “{q}”", askJarvisHint: "Jarvis risponde nel suo pannello", installed: "Installato", notInstalled: "Non installato", unavailable: "Non disponibile ora", noResults: "Nessun risultato per “{q}”.", typeToSearch: "Scrivi per cercare in tutta la console.", searching: "Ricerca…",
    playing: "In gioco ora", openMix: "Apri Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "La tua musica", nowPlaying: "In riproduzione", modsFor: "Mod per {game}", search: "Cerca", back: "Indietro",
    qCore: "Core", qPlayers: "Giocatori", qUsage: "Utilizzo", qAudio: "Uscita audio", qDisplay: "Schermo", qGame: "Impostazioni del gioco", qJarvis: "Jarvis", qHome: "Casa", qNotifications: "Notifiche",
    qFriends: "Amici", qSteamQuick: "Impostazioni rapide di Steam", qPerformance: "Prestazioni", qHelp: "Aiuto", qMusic: "Musica di Steam" },
  es: { title: "Buscar en todo", placeholder: "Juegos, ROM, música, mods, ajustes…", games: "Juegos", roms: "ROM", music: "Música", mods: "Mods", coreSettings: "Ajustes de Core", steamSettings: "Ajustes de Steam", quickAccess: "Acceso rápido", jarvis: "Jarvis",
    askJarvis: "Pregunta a Jarvis: “{q}”", askJarvisHint: "Jarvis responde en su panel", installed: "Instalado", notInstalled: "No instalado", unavailable: "No disponible ahora", noResults: "No se encontró nada para “{q}”.", typeToSearch: "Escribe para buscar en toda la consola.", searching: "Buscando…",
    playing: "Jugando ahora", openMix: "Abrir Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Tu música", nowPlaying: "Sonando", modsFor: "Mods de {game}", search: "Buscar", back: "Atrás",
    qCore: "Core", qPlayers: "Jugadores", qUsage: "Uso", qAudio: "Salida de audio", qDisplay: "Pantalla", qGame: "Ajustes del juego", qJarvis: "Jarvis", qHome: "Casa", qNotifications: "Notificaciones",
    qFriends: "Amigos", qSteamQuick: "Ajustes rápidos de Steam", qPerformance: "Rendimiento", qHelp: "Ayuda", qMusic: "Música de Steam" },
  fr: { title: "Tout rechercher", placeholder: "Jeux, ROM, musique, mods, paramètres…", games: "Jeux", roms: "ROM", music: "Musique", mods: "Mods", coreSettings: "Paramètres de Core", steamSettings: "Paramètres de Steam", quickAccess: "Accès rapide", jarvis: "Jarvis",
    askJarvis: "Demander à Jarvis : « {q} »", askJarvisHint: "Jarvis répond dans son panneau", installed: "Installé", notInstalled: "Non installé", unavailable: "Indisponible pour le moment", noResults: "Rien trouvé pour « {q} ».", typeToSearch: "Tape pour chercher dans toute la console.", searching: "Recherche…",
    playing: "En cours", openMix: "Ouvrir Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Ta musique", nowPlaying: "En lecture", modsFor: "Mods pour {game}", search: "Rechercher", back: "Retour",
    qCore: "Core", qPlayers: "Joueurs", qUsage: "Utilisation", qAudio: "Sortie audio", qDisplay: "Affichage", qGame: "Paramètres du jeu", qJarvis: "Jarvis", qHome: "Maison", qNotifications: "Notifications",
    qFriends: "Amis", qSteamQuick: "Réglages rapides de Steam", qPerformance: "Performances", qHelp: "Aide", qMusic: "Musique Steam" },
  de: { title: "Alles durchsuchen", placeholder: "Spiele, ROMs, Musik, Mods, Einstellungen…", games: "Spiele", roms: "ROMs", music: "Musik", mods: "Mods", coreSettings: "Core-Einstellungen", steamSettings: "Steam-Einstellungen", quickAccess: "Schnellzugriff", jarvis: "Jarvis",
    askJarvis: "Jarvis fragen: „{q}“", askJarvisHint: "Jarvis antwortet in seinem Bereich", installed: "Installiert", notInstalled: "Nicht installiert", unavailable: "Gerade nicht verfügbar", noResults: "Nichts gefunden für „{q}“.", typeToSearch: "Tippe, um die ganze Konsole zu durchsuchen.", searching: "Suche…",
    playing: "Läuft gerade", openMix: "Awesome Mix öffnen", youtubeMusic: "YouTube Music", yourMusic: "Deine Musik", nowPlaying: "Läuft gerade", modsFor: "Mods für {game}", search: "Suchen", back: "Zurück",
    qCore: "Core", qPlayers: "Spieler", qUsage: "Auslastung", qAudio: "Audioausgabe", qDisplay: "Anzeige", qGame: "Spieleinstellungen", qJarvis: "Jarvis", qHome: "Zuhause", qNotifications: "Benachrichtigungen",
    qFriends: "Freunde", qSteamQuick: "Steam-Schnelleinstellungen", qPerformance: "Leistung", qHelp: "Hilfe", qMusic: "Steam-Musik" },
  pt: { title: "Pesquisar tudo", placeholder: "Jogos, ROMs, música, mods, configurações…", games: "Jogos", roms: "ROMs", music: "Música", mods: "Mods", coreSettings: "Configurações do Core", steamSettings: "Configurações do Steam", quickAccess: "Acesso rápido", jarvis: "Jarvis",
    askJarvis: "Perguntar ao Jarvis: “{q}”", askJarvisHint: "O Jarvis responde no painel dele", installed: "Instalado", notInstalled: "Não instalado", unavailable: "Indisponível agora", noResults: "Nada encontrado para “{q}”.", typeToSearch: "Digite para pesquisar em todo o console.", searching: "Pesquisando…",
    playing: "Jogando agora", openMix: "Abrir Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Sua música", nowPlaying: "Tocando agora", modsFor: "Mods de {game}", search: "Pesquisar", back: "Voltar",
    qCore: "Core", qPlayers: "Jogadores", qUsage: "Uso", qAudio: "Saída de áudio", qDisplay: "Tela", qGame: "Configurações do jogo", qJarvis: "Jarvis", qHome: "Casa", qNotifications: "Notificações",
    qFriends: "Amigos", qSteamQuick: "Configurações rápidas do Steam", qPerformance: "Desempenho", qHelp: "Ajuda", qMusic: "Música do Steam" },
  uk: { title: "Шукати все", placeholder: "Ігри, ROM, музика, моди, налаштування…", games: "Ігри", roms: "ROM", music: "Музика", mods: "Моди", coreSettings: "Налаштування Core", steamSettings: "Налаштування Steam", quickAccess: "Швидкий доступ", jarvis: "Jarvis",
    askJarvis: "Запитати Jarvis: «{q}»", askJarvisHint: "Jarvis відповість у своїй панелі", installed: "Встановлено", notInstalled: "Не встановлено", unavailable: "Зараз недоступно", noResults: "Нічого не знайдено за «{q}».", typeToSearch: "Почніть вводити, щоб шукати по всій консолі.", searching: "Пошук…",
    playing: "Грає зараз", openMix: "Відкрити Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Ваша музика", nowPlaying: "Зараз грає", modsFor: "Моди для {game}", search: "Пошук", back: "Назад",
    qCore: "Core", qPlayers: "Гравці", qUsage: "Використання", qAudio: "Аудіовихід", qDisplay: "Дисплей", qGame: "Налаштування гри", qJarvis: "Jarvis", qHome: "Дім", qNotifications: "Сповіщення",
    qFriends: "Друзі", qSteamQuick: "Швидкі налаштування Steam", qPerformance: "Продуктивність", qHelp: "Довідка", qMusic: "Музика Steam" },
  ru: { title: "Искать везде", placeholder: "Игры, ROM, музыка, моды, настройки…", games: "Игры", roms: "ROM", music: "Музыка", mods: "Моды", coreSettings: "Настройки Core", steamSettings: "Настройки Steam", quickAccess: "Быстрый доступ", jarvis: "Jarvis",
    askJarvis: "Спросить Jarvis: «{q}»", askJarvisHint: "Jarvis ответит в своей панели", installed: "Установлено", notInstalled: "Не установлено", unavailable: "Сейчас недоступно", noResults: "Ничего не найдено по «{q}».", typeToSearch: "Начните вводить, чтобы искать по всей консоли.", searching: "Поиск…",
    playing: "Сейчас играет", openMix: "Открыть Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "Ваша музыка", nowPlaying: "Сейчас играет", modsFor: "Моды для {game}", search: "Поиск", back: "Назад",
    qCore: "Core", qPlayers: "Игроки", qUsage: "Нагрузка", qAudio: "Аудиовыход", qDisplay: "Дисплей", qGame: "Настройки игры", qJarvis: "Jarvis", qHome: "Дом", qNotifications: "Уведомления",
    qFriends: "Друзья", qSteamQuick: "Быстрые настройки Steam", qPerformance: "Производительность", qHelp: "Справка", qMusic: "Музыка Steam" },
  zh: { title: "全局搜索", placeholder: "游戏、ROM、音乐、模组、设置…", games: "游戏", roms: "ROM", music: "音乐", mods: "模组", coreSettings: "Core 设置", steamSettings: "Steam 设置", quickAccess: "快速访问", jarvis: "Jarvis",
    askJarvis: "询问 Jarvis：“{q}”", askJarvisHint: "Jarvis 会在他的面板中回答", installed: "已安装", notInstalled: "未安装", unavailable: "暂时不可用", noResults: "没有找到“{q}”。", typeToSearch: "输入内容即可搜索整台主机。", searching: "正在搜索…",
    playing: "正在游玩", openMix: "打开 Awesome Mix", youtubeMusic: "YouTube Music", yourMusic: "你的音乐", nowPlaying: "正在播放", modsFor: "{game} 的模组", search: "搜索", back: "返回",
    qCore: "Core", qPlayers: "玩家", qUsage: "使用情况", qAudio: "音频输出", qDisplay: "显示", qGame: "游戏设置", qJarvis: "Jarvis", qHome: "家居", qNotifications: "通知",
    qFriends: "好友", qSteamQuick: "Steam 快速设置", qPerformance: "性能", qHelp: "帮助", qMusic: "Steam 音乐" },
  ja: { title: "すべてを検索", placeholder: "ゲーム、ROM、音楽、MOD、設定…", games: "ゲーム", roms: "ROM", music: "音楽", mods: "MOD", coreSettings: "Core の設定", steamSettings: "Steam の設定", quickAccess: "クイックアクセス", jarvis: "Jarvis",
    askJarvis: "Jarvis に聞く：「{q}」", askJarvisHint: "Jarvis が自分のパネルで答えます", installed: "インストール済み", notInstalled: "未インストール", unavailable: "現在は利用できません", noResults: "「{q}」は見つかりませんでした。", typeToSearch: "入力するとこの本体全体を検索します。", searching: "検索中…",
    playing: "プレイ中", openMix: "Awesome Mix を開く", youtubeMusic: "YouTube Music", yourMusic: "あなたの音楽", nowPlaying: "再生中", modsFor: "{game} の MOD", search: "検索", back: "戻る",
    qCore: "Core", qPlayers: "プレイヤー", qUsage: "使用状況", qAudio: "音声出力", qDisplay: "ディスプレイ", qGame: "ゲーム設定", qJarvis: "Jarvis", qHome: "ホーム", qNotifications: "通知",
    qFriends: "フレンド", qSteamQuick: "Steam のクイック設定", qPerformance: "パフォーマンス", qHelp: "ヘルプ", qMusic: "Steam ミュージック" },
  ko: { title: "모두 검색", placeholder: "게임, ROM, 음악, 모드, 설정…", games: "게임", roms: "ROM", music: "음악", mods: "모드", coreSettings: "Core 설정", steamSettings: "Steam 설정", quickAccess: "빠른 액세스", jarvis: "Jarvis",
    askJarvis: "Jarvis에게 묻기: “{q}”", askJarvisHint: "Jarvis가 자기 창에서 답합니다", installed: "설치됨", notInstalled: "설치 안 됨", unavailable: "지금은 사용할 수 없음", noResults: "“{q}”에 대한 결과가 없습니다.", typeToSearch: "입력하면 콘솔 전체를 검색합니다.", searching: "검색 중…",
    playing: "지금 플레이 중", openMix: "Awesome Mix 열기", youtubeMusic: "YouTube Music", yourMusic: "내 음악", nowPlaying: "지금 재생 중", modsFor: "{game} 모드", search: "검색", back: "뒤로",
    qCore: "Core", qPlayers: "플레이어", qUsage: "사용량", qAudio: "오디오 출력", qDisplay: "디스플레이", qGame: "게임 설정", qJarvis: "Jarvis", qHome: "홈", qNotifications: "알림",
    qFriends: "친구", qSteamQuick: "Steam 빠른 설정", qPerformance: "성능", qHelp: "도움말", qMusic: "Steam 음악" },
  hi: { title: "सब कुछ खोजें", placeholder: "गेम, ROM, संगीत, मॉड, सेटिंग्स…", games: "गेम", roms: "ROM", music: "संगीत", mods: "मॉड", coreSettings: "Core सेटिंग्स", steamSettings: "Steam सेटिंग्स", quickAccess: "क्विक एक्सेस", jarvis: "Jarvis",
    askJarvis: "Jarvis से पूछें: “{q}”", askJarvisHint: "Jarvis अपने पैनल में जवाब देगा", installed: "इंस्टॉल है", notInstalled: "इंस्टॉल नहीं", unavailable: "अभी उपलब्ध नहीं", noResults: "“{q}” के लिए कुछ नहीं मिला।", typeToSearch: "पूरे कंसोल में खोजने के लिए टाइप करें।", searching: "खोज रहे हैं…",
    playing: "अभी खेल रहे हैं", openMix: "Awesome Mix खोलें", youtubeMusic: "YouTube Music", yourMusic: "आपका संगीत", nowPlaying: "अभी चल रहा है", modsFor: "{game} के मॉड", search: "खोजें", back: "वापस",
    qCore: "Core", qPlayers: "खिलाड़ी", qUsage: "उपयोग", qAudio: "ऑडियो आउटपुट", qDisplay: "डिस्प्ले", qGame: "गेम सेटिंग्स", qJarvis: "Jarvis", qHome: "होम", qNotifications: "सूचनाएँ",
    qFriends: "दोस्त", qSteamQuick: "Steam क्विक सेटिंग्स", qPerformance: "परफ़ॉर्मेंस", qHelp: "मदद", qMusic: "Steam संगीत" },
};
export function searchWords3505(locale: string): SearchWords { return { ...WORDS.en, ...WORDS[languageOf(locale)] }; }
export const groupTitle = (group: SearchGroup, locale: string): string => {
  const words = searchWords3505(locale);
  return group === "settings" ? words.coreSettings : group === "steamSettings" ? words.steamSettings : group === "quick" ? words.quickAccess : (words as any)[group] ?? group;
};

// ---- The session: debounced, every source at once, each optional ----

export type SearchSource = { group: SearchGroup; key: string; items: (query: string) => SearchItem[] | Promise<SearchItem[]> };
export type SourceState = "ok" | "unavailable";
export type SearchState = { query: string; status: "idle" | "searching" | "done"; groups: RankedGroup[]; sources: Record<string, SourceState> };
export const SEARCH_DEBOUNCE_MS = 180;
export const SOURCE_TIMEOUT_MS = 1500;
export type SessionDeps = { sources: readonly SearchSource[]; locale: () => string; debounceMs?: number; timeoutMs?: number;
  schedule?: (run: () => void, ms: number) => () => void };
export type SearchSession = { set: (query: string) => void; now: (query: string) => Promise<SearchState>; get: () => SearchState; subscribe: (listener: () => void) => () => void; stop: () => void };

const withTimeout = <T,>(value: T | Promise<T>, ms: number, schedule: NonNullable<SessionDeps["schedule"]>): Promise<T> => new Promise((resolve, reject) => {
  let done = false;
  const cancel = schedule(() => { if (!done) { done = true; reject(new Error("timeout")); } }, ms);
  Promise.resolve(value).then(result => { if (!done) { done = true; cancel(); resolve(result); } }, error => { if (!done) { done = true; cancel(); reject(error); } });
});

export function createSearchSession(deps: SessionDeps): SearchSession {
  const schedule = deps.schedule ?? ((run: () => void, ms: number) => { const id = setTimeout(run, ms); return () => clearTimeout(id); });
  let state: SearchState = { query: "", status: "idle", groups: [], sources: {} };
  const listeners = new Set<() => void>();
  let cancel: (() => void) | undefined;
  let ticket = 0;
  let stopped = false;
  const emit = (next: SearchState) => { state = next; for (const listener of [...listeners]) { try { listener(); } catch { /* Others still hear it. */ } } };
  const run = async (query: string): Promise<SearchState> => {
    const mine = ++ticket;
    const q = query.trim();
    if (!foldText(q)) { const idle: SearchState = { query, status: "idle", groups: [], sources: state.sources }; if (mine === ticket && !stopped) emit(idle); return idle; }
    if (!stopped) emit({ ...state, query, status: "searching" });
    const sources: Record<string, SourceState> = {};
    const lists = await Promise.all(deps.sources.map(async source => {
      try {
        const items = await withTimeout(source.items(q), deps.timeoutMs ?? SOURCE_TIMEOUT_MS, schedule);
        sources[source.key] = "ok";
        return Array.isArray(items) ? items : [];
      } catch { sources[source.key] = "unavailable"; return [] as SearchItem[]; }
    }));
    let locale = "en";
    try { locale = deps.locale(); } catch { locale = "en"; }
    const result: SearchState = { query, status: "done", groups: rankResults(q, lists.flat(), locale), sources };
    if (mine === ticket && !stopped) emit(result);
    return result;
  };
  return {
    set(query) {
      cancel?.();
      if (!foldText(query)) { cancel = undefined; void run(query); return; }
      cancel = schedule(() => { cancel = undefined; void run(query); }, deps.debounceMs ?? SEARCH_DEBOUNCE_MS);
    },
    now: query => { cancel?.(); cancel = undefined; return run(query); },
    get: () => state,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    stop() { stopped = true; cancel?.(); listeners.clear(); },
  };
}

// The sources line the panel writes for the tour ("games:ok roms:unavailable ...").
export const sourcesLine = (sources: Record<string, SourceState>) => Object.keys(sources).sort().map(key => `${key}:${sources[key]}`).join(" ");

// ---- UI tour check ----
//   searchEverything3505  The Search everything panel on screen (Quick Access > Core > Search, or the block on Steam's
//                         Search page; the tour opens the pane with a sample query): the sources that answered and the
//                         ones not available (data-core-search-sources), the sample query's result groups in order
//                         (data-core-search-group). Fails when the panel holds a query but no group, when Ask Jarvis is
//                         not the last group, or when a result row carries no action.
export const SEARCH_SAMPLE_QUERY = "sound";
export type CheckResult3505Search = { id: string; ok: boolean; why?: string; where?: string };
export function checksSearch3505(doc: any): CheckResult3505Search[] {
  try {
    const panels = Array.from(doc.querySelectorAll("[data-core-search-3505]")) as any[];
    const panel = panels.find(node => { try { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; } catch { return false; } });
    if (!panel) return [];
    const query = String(panel.getAttribute("data-core-search-query") ?? "");
    const sources = String(panel.getAttribute("data-core-search-sources") ?? "");
    const groups = (Array.from(panel.querySelectorAll("[data-core-search-group]")) as any[]).map(node => String(node.getAttribute("data-core-search-group")));
    const rows = Array.from(panel.querySelectorAll("[data-core-search-result]")) as any[];
    const bare = rows.filter(row => !row.getAttribute("data-core-search-action")).length;
    const where = `query "${query.slice(0, 40)}"; sources ${sources || "none yet"}; groups ${groups.join(" > ") || "none"}; ${rows.length} row(s)`;
    if (!query) return [{ id: "searchEverything3505", ok: true, where: `${where} (idle)` }];
    if (panel.getAttribute("data-core-search-status") === "searching") return [{ id: "searchEverything3505", ok: true, where: `${where} (still searching)` }];
    if (!groups.length) return [{ id: "searchEverything3505", ok: false, why: "a query with no result group (Ask Jarvis is always there)", where }];
    if (groups[groups.length - 1] !== "jarvis") return [{ id: "searchEverything3505", ok: false, why: "Ask Jarvis is not the last group", where }];
    if (bare) return [{ id: "searchEverything3505", ok: false, why: `${bare} result row(s) without an action`, where }];
    return [{ id: "searchEverything3505", ok: true, where }];
  } catch { return [{ id: "searchEverything3505", ok: false, why: "the check could not run" }]; }
}

// ---- The tour's sample query and a query asked for from elsewhere ----
let pendingQuery: string | undefined;
export function requestSearchQuery(query: string) { pendingQuery = String(query ?? "").slice(0, 200); }
export function takeSearchQuery(): string | undefined { const query = pendingQuery; pendingQuery = undefined; return query; }

// ---- The sheet (CoreSearch3505.tsx): Core's own classes and attributes only ----
// Option B rows: a hairline between rows, the #4B545D plate with the crimson bar on focus (Steam's .gpfocus or the DOM's
// :focus-visible), crimson group headings in small capitals, steel subtitles. No Steam class, no substring class
// selector, no relational selector.
export const SEARCH_COLOURS = Object.freeze({ crimson: "#E0314A", plate: "#4B545D", white: "#FFFFFF", steel: "#D6DCE4", hint: "#9AA4AE", hairline: "rgba(255,255,255,0.06)", field: "#1A1D21" });
export const SEARCH_ROW_PX = 48;
export function search3505Css(k: { focusRow: string; focusUnder: string; gutterPx: number }): string {
  const C = SEARCH_COLOURS;
  const z = ":not(#core-3505-a):not(#core-3505-b)";
  const at = (tail: string) => `html .core-se ${tail}${z}`;
  return [
    `html .core-se${z}{display:flex;flex-direction:column;gap:2px;min-width:0;color:${C.white}}`,
    `html .core-se[data-core-search-mode="page"]${z}{max-width:1100px;margin:8px auto 18px;padding:0 24px}`,
    `${at(".core-se-head")}{display:flex;align-items:center;gap:8px;min-height:40px}`,
    `${at(".core-se-title")}{font-size:15px;font-weight:700;letter-spacing:.02em}`,
    `${at(".core-se-field")}{margin:4px 0 6px}`,
    `${at(".core-se-field input")}{background:${C.field}!important;border:0!important;border-bottom:2px solid transparent!important;border-radius:6px!important;color:${C.white}!important;font-size:15px!important;box-shadow:none!important}`,
    `${at(".core-se-field input:focus")}{border-bottom-color:${C.crimson}!important;background:#2A2F36!important}`,
    `${at(".core-se-hint")}{font-size:12.5px;color:${C.hint};padding:8px 4px;line-height:1.35}`,
    `${at(".core-se-group")}{height:26px;line-height:26px;margin-top:8px;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${C.crimson};padding:0 4px}`,
    `${at(".core-se-row")}{display:flex!important;align-items:center;gap:10px;width:100%!important;min-width:0!important;min-height:${SEARCH_ROW_PX}px!important;margin:0!important;padding:4px 10px 4px ${k.gutterPx}px!important;`
      + `background:transparent!important;background-color:transparent!important;border:0!important;border-bottom:1px solid ${C.hairline}!important;border-radius:5px!important;box-shadow:none!important;color:${C.white}!important;font-size:15px!important;text-align:left}`,
    `${at(".core-se-row.gpfocus")}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(".core-se-row:focus-visible")}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(".core-se-icon")}{flex:0 0 22px;width:22px;height:22px;display:flex;align-items:center;justify-content:center;color:${C.hint}}`,
    `${at(".core-se-icon > svg")}{width:18px;height:18px}`,
    `${at(".core-se-row.gpfocus .core-se-icon")}{color:${C.white}}`,
    `${at(".core-se-text")}{display:flex;flex-direction:column;justify-content:center;flex:1 1 auto;min-width:0;line-height:1.25}`,
    `${at(".core-se-name")}{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
    `${at(".core-se-sub")}{font-size:11.5px;color:${C.hint};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
    `${at('.core-se-row[data-core-search-action="jarvis"] .core-se-name')}{color:#39D0FF}`,
    `${at(".core-se-off")}{font-size:11.5px;color:${C.hint};padding:6px 4px 0}`,
    `${at(".core-se-back")}{flex:none;width:34px!important;min-width:34px!important;height:34px!important;padding:0!important;margin:0!important;display:flex!important;align-items:center;justify-content:center;background:rgba(255,255,255,0.05)!important;border:0!important;border-radius:8px!important;color:${C.steel}!important}`,
    `${at(".core-se-back.gpfocus")}{${k.focusUnder};color:${C.white}!important}`,
  ].join("\n");
}
