// Eternal Core 3.5.3, Living room (docs/eternal/LIVING-ROOM.md, CORE-UI.md "3.5.3 Living room"). The pure half: the words in
// Core's 12 languages, the agent's answer read safely, the values each "This game" row steps through, the request a step
// sends, where Sleep goes while a game runs, and what a wake toast does. CoreThisGame.tsx draws the rows with Eternal's
// kit (Option B rows, crimson, the #4B545D focus plate, never Steam's blue); index.tsx wires Sleep and the wake toasts;
// CoreSettings3420.tsx draws Boot into Core. Pure: tests/core3503-living.test.mjs loads it alone.

export const LIVING_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;
export type LivingWords = {
  thisGame: string; use: string; useHint: string; display: string; hdr: string; frameCap: string; sound: string; volume: string; controller: string;
  asItIs: string; on: string; off: string; noGame: string; appliesNext: string; appliesNow: string; restored: string; layoutChanged: string; noLayout: string;
  boot: string; bootHint: string; bootShell: string; bootOnTitle: string; bootOnBody: string; bootOffTitle: string; bootOffBody: string; confirm: string; cancel: string;
};
const WORDS: Record<string, LivingWords> = {
  en: { thisGame: "This game", use: "Use these settings", useHint: "Set when this game starts, put back when it ends.", display: "Display", hdr: "HDR", frameCap: "Frame cap",
    sound: "Sound output", volume: "Volume", controller: "Controller layout", asItIs: "As it is", on: "On", off: "Off", noGame: "No game selected",
    appliesNext: "Takes effect the next time this game starts.", appliesNow: "Applied now.", restored: "Put back when the game ends, even after a crash.",
    layoutChanged: "Layout changed. Steam keeps it for this game.", noLayout: "No other layout for this game.",
    boot: "Boot into Core", bootHint: "After Windows signs in, Core starts straight away. Hold Shift while signing in to start on the desktop instead.",
    bootShell: "Core starts as the sign-in shell (set up before 3.5.3).",
    bootOnTitle: "Boot into Core?", bootOnBody: "After Windows signs in, Core and Steam start on their own. Windows itself is not changed. Hold Shift while signing in to start on the desktop.",
    bootOffTitle: "Start on the desktop?", bootOffBody: "After Windows signs in, the desktop opens. Core starts when you open it.", confirm: "OK", cancel: "Cancel" },
  it: { thisGame: "Questo gioco", use: "Usa queste impostazioni", useHint: "Applicate quando parte il gioco, ripristinate quando finisce.", display: "Schermo", hdr: "HDR", frameCap: "Limite FPS",
    sound: "Uscita audio", volume: "Volume", controller: "Layout controller", asItIs: "Com'è", on: "Attivo", off: "Disattivato", noGame: "Nessun gioco selezionato",
    appliesNext: "Vale dalla prossima volta che parte il gioco.", appliesNow: "Applicato ora.", restored: "Ripristinato quando il gioco finisce, anche dopo un arresto anomalo.",
    layoutChanged: "Layout cambiato. Steam lo tiene per questo gioco.", noLayout: "Nessun altro layout per questo gioco.",
    boot: "Avvia in Core", bootHint: "Dopo l'accesso a Windows, Core parte subito. Tieni premuto Maiusc durante l'accesso per partire dal desktop.",
    bootShell: "Core parte come shell di accesso (impostato prima della 3.5.3).",
    bootOnTitle: "Avviare in Core?", bootOnBody: "Dopo l'accesso a Windows, Core e Steam partono da soli. Windows non viene modificato. Tieni premuto Maiusc durante l'accesso per partire dal desktop.",
    bootOffTitle: "Partire dal desktop?", bootOffBody: "Dopo l'accesso a Windows si apre il desktop. Core parte quando lo apri.", confirm: "OK", cancel: "Annulla" },
  es: { thisGame: "Este juego", use: "Usar estos ajustes", useHint: "Se aplican al iniciar el juego y se restauran al cerrarlo.", display: "Pantalla", hdr: "HDR", frameCap: "Límite de FPS",
    sound: "Salida de audio", volume: "Volumen", controller: "Diseño del mando", asItIs: "Como está", on: "Activado", off: "Desactivado", noGame: "Ningún juego seleccionado",
    appliesNext: "Se aplica la próxima vez que se inicie el juego.", appliesNow: "Aplicado ahora.", restored: "Se restaura al cerrar el juego, incluso tras un fallo.",
    layoutChanged: "Diseño cambiado. Steam lo guarda para este juego.", noLayout: "No hay otro diseño para este juego.",
    boot: "Iniciar en Core", bootHint: "Tras iniciar sesión en Windows, Core se abre al momento. Mantén Mayús al iniciar sesión para empezar en el escritorio.",
    bootShell: "Core se inicia como shell de inicio de sesión (configurado antes de 3.5.3).",
    bootOnTitle: "¿Iniciar en Core?", bootOnBody: "Tras iniciar sesión en Windows, Core y Steam se abren solos. Windows no se modifica. Mantén Mayús al iniciar sesión para empezar en el escritorio.",
    bootOffTitle: "¿Empezar en el escritorio?", bootOffBody: "Tras iniciar sesión en Windows se abre el escritorio. Core se inicia cuando lo abras.", confirm: "Aceptar", cancel: "Cancelar" },
  fr: { thisGame: "Ce jeu", use: "Utiliser ces réglages", useHint: "Appliqués au lancement du jeu, rétablis à sa fermeture.", display: "Affichage", hdr: "HDR", frameCap: "Limite d'IPS",
    sound: "Sortie audio", volume: "Volume", controller: "Disposition de la manette", asItIs: "Tel quel", on: "Activé", off: "Désactivé", noGame: "Aucun jeu sélectionné",
    appliesNext: "Prend effet au prochain lancement du jeu.", appliesNow: "Appliqué maintenant.", restored: "Rétabli à la fermeture du jeu, même après un plantage.",
    layoutChanged: "Disposition changée. Steam la garde pour ce jeu.", noLayout: "Aucune autre disposition pour ce jeu.",
    boot: "Démarrer sur Core", bootHint: "Après l'ouverture de session Windows, Core démarre aussitôt. Maintiens Maj pendant l'ouverture de session pour démarrer sur le bureau.",
    bootShell: "Core démarre comme shell de session (réglé avant la 3.5.3).",
    bootOnTitle: "Démarrer sur Core ?", bootOnBody: "Après l'ouverture de session Windows, Core et Steam démarrent seuls. Windows n'est pas modifié. Maintiens Maj pendant l'ouverture de session pour démarrer sur le bureau.",
    bootOffTitle: "Démarrer sur le bureau ?", bootOffBody: "Après l'ouverture de session Windows, le bureau s'ouvre. Core démarre quand tu l'ouvres.", confirm: "OK", cancel: "Annuler" },
  de: { thisGame: "Dieses Spiel", use: "Diese Einstellungen verwenden", useHint: "Beim Spielstart gesetzt, beim Beenden zurückgesetzt.", display: "Anzeige", hdr: "HDR", frameCap: "FPS-Limit",
    sound: "Audioausgabe", volume: "Lautstärke", controller: "Controller-Layout", asItIs: "Wie es ist", on: "An", off: "Aus", noGame: "Kein Spiel ausgewählt",
    appliesNext: "Gilt ab dem nächsten Spielstart.", appliesNow: "Jetzt angewendet.", restored: "Beim Beenden des Spiels zurückgesetzt, auch nach einem Absturz.",
    layoutChanged: "Layout geändert. Steam behält es für dieses Spiel.", noLayout: "Kein anderes Layout für dieses Spiel.",
    boot: "In Core starten", bootHint: "Nach der Windows-Anmeldung startet Core sofort. Halte bei der Anmeldung Umschalt gedrückt, um auf dem Desktop zu starten.",
    bootShell: "Core startet als Anmelde-Shell (vor 3.5.3 eingerichtet).",
    bootOnTitle: "In Core starten?", bootOnBody: "Nach der Windows-Anmeldung starten Core und Steam von selbst. Windows selbst wird nicht verändert. Halte bei der Anmeldung Umschalt gedrückt, um auf dem Desktop zu starten.",
    bootOffTitle: "Auf dem Desktop starten?", bootOffBody: "Nach der Windows-Anmeldung öffnet sich der Desktop. Core startet, wenn du es öffnest.", confirm: "OK", cancel: "Abbrechen" },
  pt: { thisGame: "Este jogo", use: "Usar estas definições", useHint: "Aplicadas quando o jogo inicia, repostas quando termina.", display: "Ecrã", hdr: "HDR", frameCap: "Limite de FPS",
    sound: "Saída de áudio", volume: "Volume", controller: "Esquema do comando", asItIs: "Como está", on: "Ligado", off: "Desligado", noGame: "Nenhum jogo selecionado",
    appliesNext: "Aplica-se da próxima vez que o jogo iniciar.", appliesNow: "Aplicado agora.", restored: "Reposto quando o jogo termina, mesmo após uma falha.",
    layoutChanged: "Esquema alterado. O Steam guarda-o para este jogo.", noLayout: "Nenhum outro esquema para este jogo.",
    boot: "Arrancar no Core", bootHint: "Depois de iniciar sessão no Windows, o Core abre logo. Mantém Shift ao iniciar sessão para começar no ambiente de trabalho.",
    bootShell: "O Core arranca como shell de sessão (configurado antes da 3.5.3).",
    bootOnTitle: "Arrancar no Core?", bootOnBody: "Depois de iniciar sessão no Windows, o Core e o Steam abrem sozinhos. O Windows não é alterado. Mantém Shift ao iniciar sessão para começar no ambiente de trabalho.",
    bootOffTitle: "Começar no ambiente de trabalho?", bootOffBody: "Depois de iniciar sessão no Windows, abre o ambiente de trabalho. O Core arranca quando o abrires.", confirm: "OK", cancel: "Cancelar" },
  uk: { thisGame: "Ця гра", use: "Використовувати ці налаштування", useHint: "Застосовуються під час запуску гри, повертаються після виходу.", display: "Дисплей", hdr: "HDR", frameCap: "Обмеження FPS",
    sound: "Аудіовихід", volume: "Гучність", controller: "Розкладка контролера", asItIs: "Як є", on: "Увімкнено", off: "Вимкнено", noGame: "Гру не вибрано",
    appliesNext: "Діятиме з наступного запуску гри.", appliesNow: "Застосовано зараз.", restored: "Повертається після виходу з гри, навіть після збою.",
    layoutChanged: "Розкладку змінено. Steam зберігає її для цієї гри.", noLayout: "Інших розкладок для цієї гри немає.",
    boot: "Запуск у Core", bootHint: "Після входу у Windows Core запускається одразу. Утримуйте Shift під час входу, щоб почати з робочого столу.",
    bootShell: "Core запускається як оболонка входу (налаштовано до 3.5.3).",
    bootOnTitle: "Запускати в Core?", bootOnBody: "Після входу у Windows Core і Steam запускаються самі. Сам Windows не змінюється. Утримуйте Shift під час входу, щоб почати з робочого столу.",
    bootOffTitle: "Починати з робочого столу?", bootOffBody: "Після входу у Windows відкривається робочий стіл. Core запуститься, коли ви його відкриєте.", confirm: "OK", cancel: "Скасувати" },
  ru: { thisGame: "Эта игра", use: "Использовать эти настройки", useHint: "Применяются при запуске игры, возвращаются после выхода.", display: "Дисплей", hdr: "HDR", frameCap: "Ограничение FPS",
    sound: "Аудиовыход", volume: "Громкость", controller: "Раскладка контроллера", asItIs: "Как есть", on: "Вкл.", off: "Выкл.", noGame: "Игра не выбрана",
    appliesNext: "Подействует при следующем запуске игры.", appliesNow: "Применено сейчас.", restored: "Возвращается после выхода из игры, даже после сбоя.",
    layoutChanged: "Раскладка изменена. Steam сохранит её для этой игры.", noLayout: "Других раскладок для этой игры нет.",
    boot: "Запуск в Core", bootHint: "После входа в Windows Core запускается сразу. Удерживайте Shift при входе, чтобы начать с рабочего стола.",
    bootShell: "Core запускается как оболочка входа (настроено до 3.5.3).",
    bootOnTitle: "Запускать в Core?", bootOnBody: "После входа в Windows Core и Steam запускаются сами. Сама Windows не меняется. Удерживайте Shift при входе, чтобы начать с рабочего стола.",
    bootOffTitle: "Начинать с рабочего стола?", bootOffBody: "После входа в Windows открывается рабочий стол. Core запустится, когда вы его откроете.", confirm: "OK", cancel: "Отмена" },
  zh: { thisGame: "此游戏", use: "使用这些设置", useHint: "游戏启动时应用，结束时恢复。", display: "显示", hdr: "HDR", frameCap: "帧率上限",
    sound: "音频输出", volume: "音量", controller: "控制器布局", asItIs: "保持原样", on: "开", off: "关", noGame: "未选择游戏",
    appliesNext: "下次启动此游戏时生效。", appliesNow: "已立即应用。", restored: "游戏结束时恢复，即使游戏崩溃也是如此。",
    layoutChanged: "布局已更改。Steam 会为此游戏保留它。", noLayout: "此游戏没有其他布局。",
    boot: "开机进入 Core", bootHint: "登录 Windows 后，Core 会立即启动。登录时按住 Shift 可从桌面启动。",
    bootShell: "Core 作为登录外壳启动（3.5.3 之前设置）。",
    bootOnTitle: "开机进入 Core？", bootOnBody: "登录 Windows 后，Core 和 Steam 会自动启动。不会更改 Windows 本身。登录时按住 Shift 可从桌面启动。",
    bootOffTitle: "从桌面启动？", bootOffBody: "登录 Windows 后打开桌面。打开 Core 时它才会启动。", confirm: "确定", cancel: "取消" },
  ja: { thisGame: "このゲーム", use: "この設定を使う", useHint: "ゲームの起動時に適用し、終了時に元に戻します。", display: "ディスプレイ", hdr: "HDR", frameCap: "フレームレート上限",
    sound: "オーディオ出力", volume: "音量", controller: "コントローラーレイアウト", asItIs: "そのまま", on: "オン", off: "オフ", noGame: "ゲームが選択されていません",
    appliesNext: "次にこのゲームを起動したときに有効になります。", appliesNow: "今すぐ適用しました。", restored: "ゲームの終了時に元に戻します。クラッシュしたときも同じです。",
    layoutChanged: "レイアウトを変更しました。Steam がこのゲーム用に保持します。", noLayout: "このゲームにほかのレイアウトはありません。",
    boot: "Core で起動", bootHint: "Windows にサインインすると、すぐに Core が起動します。デスクトップで始めるには、サインイン中に Shift を押し続けてください。",
    bootShell: "Core はサインインシェルとして起動します（3.5.3 より前に設定）。",
    bootOnTitle: "Core で起動しますか？", bootOnBody: "Windows にサインインすると、Core と Steam が自動で起動します。Windows 自体は変更しません。デスクトップで始めるには、サインイン中に Shift を押し続けてください。",
    bootOffTitle: "デスクトップで始めますか？", bootOffBody: "Windows にサインインするとデスクトップが開きます。Core は開いたときに起動します。", confirm: "OK", cancel: "キャンセル" },
  ko: { thisGame: "이 게임", use: "이 설정 사용", useHint: "게임이 시작될 때 적용하고 끝나면 되돌립니다.", display: "디스플레이", hdr: "HDR", frameCap: "프레임 제한",
    sound: "오디오 출력", volume: "볼륨", controller: "컨트롤러 레이아웃", asItIs: "그대로", on: "켬", off: "끔", noGame: "선택한 게임 없음",
    appliesNext: "다음에 이 게임을 시작할 때 적용됩니다.", appliesNow: "지금 적용했어요.", restored: "게임이 끝나면 되돌립니다. 게임이 비정상 종료되어도 마찬가지예요.",
    layoutChanged: "레이아웃을 바꿨어요. Steam이 이 게임에 계속 사용합니다.", noLayout: "이 게임에 다른 레이아웃이 없어요.",
    boot: "Core로 부팅", bootHint: "Windows에 로그인하면 Core가 바로 시작됩니다. 바탕 화면으로 시작하려면 로그인할 때 Shift를 누르고 계세요.",
    bootShell: "Core가 로그인 셸로 시작됩니다(3.5.3 이전에 설정됨).",
    bootOnTitle: "Core로 부팅할까요?", bootOnBody: "Windows에 로그인하면 Core와 Steam이 저절로 시작됩니다. Windows 자체는 바뀌지 않아요. 바탕 화면으로 시작하려면 로그인할 때 Shift를 누르고 계세요.",
    bootOffTitle: "바탕 화면으로 시작할까요?", bootOffBody: "Windows에 로그인하면 바탕 화면이 열립니다. Core는 열 때 시작됩니다.", confirm: "확인", cancel: "취소" },
  hi: { thisGame: "यह गेम", use: "ये सेटिंग्स इस्तेमाल करें", useHint: "गेम शुरू होने पर लागू, खत्म होने पर वापस।", display: "डिस्प्ले", hdr: "HDR", frameCap: "फ़्रेम सीमा",
    sound: "ऑडियो आउटपुट", volume: "आवाज़", controller: "कंट्रोलर लेआउट", asItIs: "जैसा है", on: "चालू", off: "बंद", noGame: "कोई गेम नहीं चुना",
    appliesNext: "अगली बार गेम शुरू होने पर लागू होगा।", appliesNow: "अभी लागू किया गया।", restored: "गेम खत्म होने पर वापस, क्रैश के बाद भी।",
    layoutChanged: "लेआउट बदला गया। Steam इसे इस गेम के लिए रखता है।", noLayout: "इस गेम के लिए कोई और लेआउट नहीं।",
    boot: "Core में बूट करें", bootHint: "Windows में साइन इन के बाद Core तुरंत शुरू होता है। डेस्कटॉप पर शुरू करने के लिए साइन इन करते समय Shift दबाए रखें।",
    bootShell: "Core साइन-इन शेल के रूप में शुरू होता है (3.5.3 से पहले सेट किया गया)।",
    bootOnTitle: "Core में बूट करें?", bootOnBody: "Windows में साइन इन के बाद Core और Steam अपने आप शुरू होते हैं। Windows खुद नहीं बदलता। डेस्कटॉप पर शुरू करने के लिए साइन इन करते समय Shift दबाए रखें।",
    bootOffTitle: "डेस्कटॉप पर शुरू करें?", bootOffBody: "Windows में साइन इन के बाद डेस्कटॉप खुलता है। Core तब शुरू होगा जब आप उसे खोलेंगे।", confirm: "ठीक है", cancel: "रद्द करें" },
};
export function livingCopy(locale: unknown): LivingWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// ---- The agent's answer (GET/POST /core/game/settings through main.py core_game_settings) ----
export const DISPLAY_IDS = ["4k120", "4k60", "1440p120", "1080p120"] as const;
export type DisplayId = typeof DISPLAY_IDS[number];
export type HdrMode = "keep" | "on" | "off";
export type LivingGame = {
  appId: number; name: string; running: boolean;
  supported: { display: boolean; hdr: boolean; frameLimit: boolean; audio: boolean; volume: boolean };
  profile: { enabled: boolean; display: DisplayId | null; hdrMode: HdrMode; frameLimit: number | null; audioOutput: string | null; audioOutputName: string | null; volume: number | null };
  displayModes: Array<{ id: DisplayId; width: number; height: number; refreshHz: number }>;
  outputs: Array<{ id: string; name: string }>;
};
const plain = (value: unknown, max = 80) => typeof value === "string"
  ? Array.from(value).filter(character => character >= " " && character !== "\u007f").join("").trim().slice(0, max) : "";
const int = (value: unknown, low: number, high: number) => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high ? value : null;
export function parseLivingGame(answer: unknown): LivingGame | null {
  try {
    const game = (answer as any)?.game;
    const appId = int(game?.appId, 1, 0xFFFFFFFF);
    if (!game || appId === null) return null;
    const supported = game.supported ?? {}, profile = game.profile ?? {}, options = game.options ?? {};
    const displayModes = (Array.isArray(options.displayModes) ? options.displayModes : []).slice(0, 8)
      .filter((mode: any) => (DISPLAY_IDS as readonly string[]).includes(mode?.id))
      .map((mode: any) => ({ id: mode.id as DisplayId, width: int(mode.width, 1, 16384) ?? 0, height: int(mode.height, 1, 16384) ?? 0, refreshHz: int(mode.refreshHz, 1, 1000) ?? 0 }));
    const outputs = (Array.isArray(options.outputs) ? options.outputs : []).slice(0, 16)
      .filter((output: any) => typeof output?.id === "string" && output.id.length > 0 && output.id.length <= 200)
      .map((output: any) => ({ id: output.id as string, name: plain(output.name) || plain(output.id, 24) }));
    const hdrMode: HdrMode = profile.hdrMode === "on" || profile.hdrMode === "off" ? profile.hdrMode : profile.hdr === true ? "on" : "keep";
    return {
      appId, name: plain(game.name, 120), running: game.running === true,
      supported: { display: supported.display === true && displayModes.length > 0, hdr: supported.hdr === true, frameLimit: supported.frameLimit === true,
        audio: supported.audio === true && outputs.length > 0, volume: supported.volume === true },
      profile: {
        enabled: profile.enabled === true,
        display: (DISPLAY_IDS as readonly string[]).includes(profile.display) ? profile.display : null,
        hdrMode, frameLimit: int(profile.frameLimit, 30, 300),
        audioOutput: typeof profile.audioOutput === "string" && profile.audioOutput.length <= 200 ? profile.audioOutput : null,
        audioOutputName: plain(profile.audioOutputName) || null, volume: int(profile.volume, 0, 100),
      },
      displayModes, outputs,
    };
  } catch { return null; }
}

// ---- The rows and the values each one steps through (A on a row moves to the next value; the last goes back to "As it is") ----
export type LivingRowId = "use" | "display" | "hdr" | "frameCap" | "sound" | "volume" | "controller";
export function livingRows(game: LivingGame | null): LivingRowId[] {
  if (!game) return [];
  const rows: LivingRowId[] = ["use"];
  if (game.supported.display) rows.push("display");
  if (game.supported.hdr) rows.push("hdr");
  if (game.supported.frameLimit) rows.push("frameCap");
  if (game.supported.audio) rows.push("sound");
  if (game.supported.volume) rows.push("volume");
  rows.push("controller");
  return rows;
}
export const FRAME_CAPS = [30, 40, 45, 60, 90, 120] as const;
export const VOLUME_STEPS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100] as const;
export const HDR_ORDER: HdrMode[] = ["keep", "on", "off"];
export function nextIn<T>(list: readonly T[], current: T | null): T | null {
  if (current === null) return list.length ? list[0] : null;
  const at = list.indexOf(current);
  return at < 0 ? (list.length ? list[0] : null) : at + 1 < list.length ? list[at + 1] : null;
}
export const nextHdr = (mode: HdrMode): HdrMode => HDR_ORDER[(HDR_ORDER.indexOf(mode) + 1) % HDR_ORDER.length];
// The request one step sends (any change turns the profile on: picking a value means "use it").
export type LivingPatch = { enabled?: boolean; display?: DisplayId | null; hdrMode?: HdrMode; frameLimit?: number | null; audioOutput?: string | null; audioOutputName?: string | null; volume?: number | null };
export function livingStep(game: LivingGame, row: LivingRowId): LivingPatch | null {
  const p = game.profile;
  switch (row) {
    case "use": return { enabled: !p.enabled };
    case "display": return { enabled: true, display: nextIn(game.displayModes.map(mode => mode.id), p.display) };
    case "hdr": return { enabled: true, hdrMode: nextHdr(p.hdrMode) };
    case "frameCap": return { enabled: true, frameLimit: nextIn(FRAME_CAPS as readonly number[], p.frameLimit) };
    case "sound": { const next = nextIn(game.outputs.map(output => output.id), p.audioOutput); return { enabled: true, audioOutput: next, audioOutputName: next ? game.outputs.find(output => output.id === next)?.name ?? null : null }; }
    case "volume": return { enabled: true, volume: nextIn(VOLUME_STEPS as readonly number[], p.volume) };
    default: return null;
  }
}
export function livingRequest(appId: number, patch: LivingPatch): Record<string, unknown> {
  const body: Record<string, unknown> = { appId };
  for (const [key, value] of Object.entries(patch)) if (value !== undefined) body[key] = value;
  return body;
}
export const DISPLAY_LABELS: Record<DisplayId, string> = { "4k120": "4K · 120 Hz", "4k60": "4K · 60 Hz", "1440p120": "1440p · 120 Hz", "1080p120": "1080p · 120 Hz" };
export function livingValue(game: LivingGame, row: LivingRowId, words: LivingWords): string {
  const p = game.profile;
  switch (row) {
    case "use": return p.enabled ? words.on : words.off;
    case "display": return p.display ? DISPLAY_LABELS[p.display] : words.asItIs;
    case "hdr": return p.hdrMode === "on" ? words.on : p.hdrMode === "off" ? words.off : words.asItIs;
    case "frameCap": return p.frameLimit ? `${p.frameLimit} FPS` : words.asItIs;
    case "sound": return p.audioOutput ? (game.outputs.find(output => output.id === p.audioOutput)?.name ?? p.audioOutputName ?? words.asItIs) : words.asItIs;
    case "volume": return p.volume === null ? words.asItIs : `${p.volume}%`;
    default: return "";
  }
}
// The line under the rows: when what was chosen takes effect.
export const livingFooter = (game: LivingGame, words: LivingWords) => game.running ? `${words.appliesNow} ${words.restored}` : `${words.appliesNext} ${words.restored}`;

// ---- Sleep with a game running ----
// Power > Sleep while a game runs goes to the agent (Windows sleep, the game stays open, it comes back on wake); without a
// game, or when the agent does not answer "ok", Steam's own sleep as before.
export type SleepRoute = "game" | "steam";
export const sleepRoute = (runningAppId: unknown): SleepRoute => typeof runningAppId === "number" && Number.isInteger(runningAppId) && runningAppId > 0 ? "game" : "steam";
// Wake toasts (agent MarkIIIHost.LivingRoom.cs): "wakehome-": the game did not survive the sleep, Big Picture goes Home.
export const WAKE_HOME_PREFIX = "wakehome-";
export const wakeToastGoesHome = (id: unknown) => typeof id === "string" && id.startsWith(WAKE_HOME_PREFIX);
// After Steam's resume event the plugin asks the agent at once and a few times after (the heartbeat alone is every 30 s).
export const WAKE_BEATS_MS = [3000, 10000, 20000, 35000] as const;

// ---- Boot into Core (GET/POST /core/boot) ----
export type BootState = { on: boolean; route: "off" | "startup" | "shell" };
export function parseBoot(answer: unknown): BootState | null {
  const value = (answer as any)?.view ?? answer;
  if (!value || typeof value.on !== "boolean") return null;
  const route = value.route === "startup" || value.route === "shell" ? value.route : "off";
  return { on: value.on, route: value.on ? (route === "off" ? "startup" : route) : "off" };
}
export const bootDescription = (state: BootState | null, words: LivingWords) => state?.route === "shell" ? `${words.bootHint} ${words.bootShell}` : words.bootHint;
