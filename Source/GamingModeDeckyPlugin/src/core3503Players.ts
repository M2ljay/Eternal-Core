// Eternal Core 3.5.3 (Mark V, MARK-V-PLAN.md "Also on the books": Wave 1 Quick switch, Wave 2 Players page). The pure half
// (core3503PlayersRuntime.ts is the Steam-bound half, CoreQuickSwitch3503.tsx draws both).
//
// Quick switch. Quick Access > Core opens on the last three games played (Steam games and non-Steam shortcuts, The
// Collector's ROMs among them), newest first, from Steam's own overviews (appStore: rt_last_time_played, the field Home's
// recent games and Warp's warm list read; core3502Warp.ts recentApps orders them). A row is the game's landscape art and
// its name; its action reads Resume when it is the game running now, else Switch. Switching while another game runs asks
// first ("Close <game> and start <other>?"): nothing is ever closed without that answer. The close is Steam's own
// TerminateApp (what Exit Game calls, gameExit.ts sees it too) and the start Steam's own RunGame (what Play calls).
//
// Players. A pane of Quick Access > Core (the gamepad icon on Core's title line): P1 to P4 in Steam's order (Steam's order
// is the player order, core3502Control.ts readControllers), each with its picture (only
// %APPDATA%\GamingMode\controllers\<name>.png on the PC, through main.py core_controller_picture; never in the repository
// or a release), else Core's drawn glyph; its battery (RegisterForControllerBatteryChanges, with charging when a message
// says so); its connection (Steam's bWireless: USB or Wireless; bRemoteDevice: Remote Play; Steam does not say Bluetooth
// apart from a wireless dongle, so neither is claimed). Actions on the selected player: Move up, Move down
// (SwapControllerOrder with its neighbour), Test rumble (Steam's haptic event), Rumble on/off (SetControllerRumbleSetting),
// Identify (Steam's IdentifyController, else three pulses), Controller settings (Steam's own page for that controller).
//
// Pure apart from the DOM it is handed: tests/core3503-players.test.mjs loads it alone. Imports only pure modules.
import { recentApps } from "./core3502Warp";
import { nextRumble, readControllers, rumbleOn, type ControllerSeen } from "./core3502Control";
import { quickPanelHeight, ROW_GAP, quickAccessContentHeight, type QuickRow } from "./coreQuickPanel";

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

export const QUICK_SWITCH_LIMIT = 3;
export const PLAYERS_LIMIT = 4;
export const PLAYERS_COLOURS = Object.freeze({ crimson: "#E0314A", plate: "#4B545D", white: "#FFFFFF", steel: "#D6DCE4", hint: "#9AA4AE", hairline: "rgba(255,255,255,0.06)", ok: "#6FA37F", warning: "#C98B4A" });

// ---- Quick switch: the games ----
// Steam's app types a player starts: games (1), demos (8) and non-Steam shortcuts (1073741824, ROMs included). Tools,
// applications, soundtracks and videos never.
export const SHORTCUT_APP_TYPE = 1073741824;
const PLAYABLE_TYPES = new Set([1, 8, SHORTCUT_APP_TYPE]);
export type QuickSwitchGame = { appid: number; name: string; lastPlayed: number; shortcut: boolean; running: boolean };
const listOf = (apps: any): any[] => safe(() => Array.isArray(apps) ? apps : apps && typeof apps.values === "function" ? Array.from(apps.values()) : [], [] as any[]);
const isShortcut = (app: any, appid: number) => Number(app?.app_type) === SHORTCUT_APP_TYPE || appid >= 0x80000000;
export function isPlayable(app: any): boolean {
  const appid = Number(app?.appid ?? app?.unAppID);
  if (!Number.isInteger(appid) || appid <= 0) return false;
  // An overview without a type (none on this client) is taken as a game: Steam's recent list holds little else.
  if (app?.app_type === undefined || app?.app_type === null) return true;
  return PLAYABLE_TYPES.has(Number(app.app_type));
}
// The last `limit` games played, newest first. The game running now is always among them (first when Steam's own times
// put it lower: a game resumed from sleep keeps its old time).
export function quickSwitchGames(apps: any, running: number, limit = QUICK_SWITCH_LIMIT): QuickSwitchGame[] {
  const list = listOf(apps).slice(0, 20000);
  const playable = list.filter(isPlayable);
  const byId = new Map<number, any>();
  for (const app of playable) byId.set(Number(app?.appid ?? app?.unAppID), app);
  const recent = recentApps(playable, Math.max(limit, 1));
  const make = (appid: number, name: string, lastPlayed: number): QuickSwitchGame => ({ appid, name: name || String(appid), lastPlayed, shortcut: isShortcut(byId.get(appid), appid), running: appid === running });
  const out: QuickSwitchGame[] = recent.map(app => make(app.appid, app.name, app.lastPlayed));
  if (running > 0 && !out.some(game => game.appid === running)) {
    const app = byId.get(running) ?? list.find(item => Number(item?.appid ?? item?.unAppID) === running);
    if (app) out.unshift(make(running, String(app?.display_name ?? app?.strDisplayName ?? "").trim(), Number(app?.rt_last_time_played ?? 0) || 0));
  }
  return out.slice(0, Math.max(0, limit));
}
// What A on a row does: Resume the running game, Launch when nothing runs, Confirm first when another game runs.
export type QuickSwitchPlan = "resume" | "launch" | "confirm";
export function quickSwitchPlan(game: { appid: number }, running: number): QuickSwitchPlan {
  if (running > 0 && game.appid === running) return "resume";
  return running > 0 ? "confirm" : "launch";
}
// The confirmation's words with the two names in.
export function confirmText(words: PlayersWords, running: string, next: string): { title: string; body: string; ok: string; cancel: string } {
  const clean = (name: string) => String(name || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80);
  return { title: words.confirmTitle, body: words.confirmBody.replace("{running}", clean(running)).replace("{next}", clean(next)), ok: words.confirmOk, cancel: words.cancel };
}
// The close's outcome while it is waited on: done once Steam says nothing runs (or something else runs: the user started
// a game meanwhile, and Core starts nothing), "timeout" after CLOSE_WAIT_MS.
export const CLOSE_WAIT_MS = 20_000;
export const CLOSE_POLL_MS = 400;
export function closeVerdict(seen: { running: number; closing: number; elapsedMs: number }): "wait" | "closed" | "other" | "timeout" {
  if (!(seen.running > 0)) return "closed";
  if (seen.running !== seen.closing) return "other";
  return seen.elapsedMs >= CLOSE_WAIT_MS ? "timeout" : "wait";
}

// The block's height in Big Picture's logical pixels (coreQuickPanel.ts heights): a 16 px heading and one 44 px row per
// game. The tallest Quick panel plus the block still fits the TV's 1080p screen (tests/core3503-players.test.mjs).
export const QUICK_SWITCH_ROW_PX = 44;
export const QUICK_SWITCH_HEADING_PX = 16;
export const QUICK_SWITCH_ART = Object.freeze({ width: 76, height: 36 });
export function quickSwitchHeight(games: number): number {
  const n = Math.max(0, Math.min(QUICK_SWITCH_LIMIT, Math.floor(games)));
  return n ? QUICK_SWITCH_HEADING_PX + n * QUICK_SWITCH_ROW_PX + n * ROW_GAP + ROW_GAP : 0;
}
export function quickPanelFitsWithSwitch(rows: QuickRow[], games: number, height: number, scale: number): boolean {
  return quickPanelHeight(rows) + quickSwitchHeight(games) <= quickAccessContentHeight(height, scale);
}

// ---- Players ----
export type Connection = "usb" | "wireless" | "remote" | "";
export type PlayerRow = {
  index: number; player: number; name: string; art: string; family: string; connection: Connection;
  battery: number | undefined; charging: boolean | undefined; rumble: boolean; rumbleSetting: number; up: boolean; down: boolean;
};
const rawList = (list: unknown): any[] => listOf(list).slice(0, 16);
export function connectionOf(raw: any): Connection {
  if (raw?.bRemoteDevice === true) return "remote";
  if (raw?.bWireless === true) return "wireless";
  if (raw?.bWireless === false) return "usb";
  return "";
}
// P1 to P4 from Steam's controller list (its order), with what the battery messages said for each.
export function playersModel(list: unknown, battery: (index: number) => number | undefined, charging: (index: number) => boolean | undefined): PlayerRow[] {
  const raws = rawList(list);
  const seen: ControllerSeen[] = readControllers(raws).slice(0, PLAYERS_LIMIT);
  return seen.map((controller, at) => {
    const raw = raws.find(item => Number(item?.nControllerIndex) === controller.index);
    const level = safe(() => battery(controller.index), undefined);
    return {
      index: controller.index, player: at + 1, name: controller.name, art: controller.art, family: controller.family, connection: connectionOf(raw),
      battery: typeof level === "number" && Number.isFinite(level) && level >= 0 && level <= 100 ? Math.round(level) : undefined,
      charging: safe(() => charging(controller.index), undefined), rumble: rumbleOn(controller.rumble), rumbleSetting: controller.rumble,
      up: at > 0, down: at < seen.length - 1,
    };
  });
}
// Move up / down: the controller and its neighbour in Steam's order, as SwapControllerOrder takes them.
export function movePlan(rows: Array<{ index: number }>, index: number, direction: "up" | "down"): { a: number; b: number } | undefined {
  const at = rows.findIndex(row => row.index === index);
  if (at < 0) return undefined;
  const other = rows[direction === "up" ? at - 1 : at + 1];
  return other ? { a: rows[at].index, b: other.index } : undefined;
}
export const nextRumbleSetting = (setting: number) => nextRumble(setting);
// Charging from a battery message, whatever this client calls it. Undefined when the message does not say.
const CHARGING_KEYS = ["bCharging", "bIsCharging", "charging", "isCharging", "bPluggedIn"];
const STATE_KEYS = ["eBatteryState", "eChargeState", "batteryState", "chargeState"];
const INDEX_KEYS = ["nControllerIndex", "unControllerIndex", "controllerIndex", "nIndex", "index", "unUniqueID"];
export function chargingUpdates(message: unknown): Array<{ index: string; charging: boolean }> {
  const list = Array.isArray(message) ? message : message && typeof message === "object" && Array.isArray((message as any).controllers) ? (message as any).controllers : [message];
  const out: Array<{ index: string; charging: boolean }> = [];
  for (const item of list.slice(0, 16)) {
    if (!item || typeof item !== "object") continue;
    let charging: boolean | undefined;
    for (const key of CHARGING_KEYS) if (typeof (item as any)[key] === "boolean") { charging = (item as any)[key]; break; }
    if (charging === undefined) for (const key of STATE_KEYS) {
      const value = (item as any)[key];
      if (typeof value === "string") { if (/charg/i.test(value)) { charging = !/dis/i.test(value); break; } }
    }
    if (charging === undefined) continue;
    let index = "0";
    for (const key of INDEX_KEYS) { const value = (item as any)[key]; if (value !== undefined && value !== null && String(value) !== "") { index = String(value); break; } }
    out.push({ index, charging });
  }
  return out;
}
// The meta line under a player's name: connection, battery, charging (only what Steam said).
export function playerMeta(row: PlayerRow, words: PlayersWords): string {
  const parts: string[] = [];
  if (row.connection) parts.push(words.connection[row.connection]);
  if (row.battery !== undefined) parts.push(`${row.battery}%`);
  if (row.charging === true) parts.push(words.charging);
  return parts.join(" · ");
}
export const BATTERY_LOW = 20;
export function batteryTone(level: number | undefined): "low" | "ok" | "" {
  return level === undefined ? "" : level <= BATTERY_LOW ? "low" : "ok";
}

// ---- Words (Core's 12 languages; no plumbing words) ----
export type PlayersWords = {
  quickSwitch: string; resume: string; switchTo: string; playing: string; confirmTitle: string; confirmBody: string; confirmOk: string; cancel: string;
  closeFailed: string; players: string; noController: string; player: string; charging: string; connection: Record<Exclude<Connection, "">, string>;
  moveUp: string; moveDown: string; rumbleTest: string; rumble: string; on: string; off: string; identify: string; settings: string; back: string;
};
const P = (connection: [string, string, string], rest: Omit<PlayersWords, "connection">): PlayersWords => ({ connection: { usb: connection[0], wireless: connection[1], remote: connection[2] }, ...rest });
const WORDS: Record<string, PlayersWords> = {
  en: P(["USB", "Wireless", "Remote Play"], { quickSwitch: "Quick switch", resume: "Resume", switchTo: "Switch", playing: "Playing now", confirmTitle: "Switch games?", confirmBody: "Close {running} and start {next}?", confirmOk: "Close and start", cancel: "Cancel",
    closeFailed: "{running} is still open, so nothing else was started.", players: "Players", noController: "No controller connected", player: "P{n}", charging: "Charging",
    moveUp: "Move up", moveDown: "Move down", rumbleTest: "Test rumble", rumble: "Rumble", on: "On", off: "Off", identify: "Identify", settings: "Controller settings", back: "Back" }),
  it: P(["USB", "Wireless", "Remote Play"], { quickSwitch: "Cambio rapido", resume: "Riprendi", switchTo: "Passa", playing: "In gioco", confirmTitle: "Cambiare gioco?", confirmBody: "Chiudere {running} e avviare {next}?", confirmOk: "Chiudi e avvia", cancel: "Annulla",
    closeFailed: "{running} è ancora aperto, quindi non è stato avviato altro.", players: "Giocatori", noController: "Nessun controller collegato", player: "G{n}", charging: "In carica",
    moveUp: "Sposta su", moveDown: "Sposta giù", rumbleTest: "Prova vibrazione", rumble: "Vibrazione", on: "Sì", off: "No", identify: "Identifica", settings: "Impostazioni controller", back: "Indietro" }),
  es: P(["USB", "Inalámbrico", "Remote Play"], { quickSwitch: "Cambio rápido", resume: "Reanudar", switchTo: "Cambiar", playing: "Jugando ahora", confirmTitle: "¿Cambiar de juego?", confirmBody: "¿Cerrar {running} e iniciar {next}?", confirmOk: "Cerrar e iniciar", cancel: "Cancelar",
    closeFailed: "{running} sigue abierto, así que no se ha iniciado nada más.", players: "Jugadores", noController: "Ningún mando conectado", player: "J{n}", charging: "Cargando",
    moveUp: "Subir", moveDown: "Bajar", rumbleTest: "Probar vibración", rumble: "Vibración", on: "Sí", off: "No", identify: "Identificar", settings: "Ajustes del mando", back: "Atrás" }),
  fr: P(["USB", "Sans fil", "Remote Play"], { quickSwitch: "Changement rapide", resume: "Reprendre", switchTo: "Changer", playing: "En cours", confirmTitle: "Changer de jeu ?", confirmBody: "Fermer {running} et lancer {next} ?", confirmOk: "Fermer et lancer", cancel: "Annuler",
    closeFailed: "{running} est toujours ouvert, rien d'autre n'a été lancé.", players: "Joueurs", noController: "Aucune manette connectée", player: "J{n}", charging: "En charge",
    moveUp: "Monter", moveDown: "Descendre", rumbleTest: "Tester la vibration", rumble: "Vibration", on: "Oui", off: "Non", identify: "Identifier", settings: "Paramètres de la manette", back: "Retour" }),
  de: P(["USB", "Kabellos", "Remote Play"], { quickSwitch: "Schnellwechsel", resume: "Fortsetzen", switchTo: "Wechseln", playing: "Läuft gerade", confirmTitle: "Spiel wechseln?", confirmBody: "{running} schließen und {next} starten?", confirmOk: "Schließen und starten", cancel: "Abbrechen",
    closeFailed: "{running} ist noch offen, daher wurde nichts anderes gestartet.", players: "Spieler", noController: "Kein Controller verbunden", player: "S{n}", charging: "Lädt",
    moveUp: "Nach oben", moveDown: "Nach unten", rumbleTest: "Vibration testen", rumble: "Vibration", on: "An", off: "Aus", identify: "Erkennen", settings: "Controller-Einstellungen", back: "Zurück" }),
  pt: P(["USB", "Sem fios", "Remote Play"], { quickSwitch: "Troca rápida", resume: "Retomar", switchTo: "Trocar", playing: "A jogar agora", confirmTitle: "Trocar de jogo?", confirmBody: "Fechar {running} e iniciar {next}?", confirmOk: "Fechar e iniciar", cancel: "Cancelar",
    closeFailed: "{running} continua aberto, por isso nada mais foi iniciado.", players: "Jogadores", noController: "Nenhum comando ligado", player: "J{n}", charging: "A carregar",
    moveUp: "Subir", moveDown: "Descer", rumbleTest: "Testar vibração", rumble: "Vibração", on: "Sim", off: "Não", identify: "Identificar", settings: "Definições do comando", back: "Voltar" }),
  uk: P(["USB", "Бездротовий", "Remote Play"], { quickSwitch: "Швидка зміна", resume: "Продовжити", switchTo: "Змінити", playing: "Грає зараз", confirmTitle: "Змінити гру?", confirmBody: "Закрити {running} і запустити {next}?", confirmOk: "Закрити й запустити", cancel: "Скасувати",
    closeFailed: "{running} досі відкрита, тому нічого іншого не запущено.", players: "Гравці", noController: "Контролер не під’єднано", player: "Г{n}", charging: "Заряджається",
    moveUp: "Вище", moveDown: "Нижче", rumbleTest: "Перевірити вібрацію", rumble: "Вібрація", on: "Увімк.", off: "Вимк.", identify: "Знайти", settings: "Налаштування контролера", back: "Назад" }),
  ru: P(["USB", "Беспроводной", "Remote Play"], { quickSwitch: "Быстрая смена", resume: "Продолжить", switchTo: "Сменить", playing: "Играет сейчас", confirmTitle: "Сменить игру?", confirmBody: "Закрыть {running} и запустить {next}?", confirmOk: "Закрыть и запустить", cancel: "Отмена",
    closeFailed: "{running} всё ещё открыта, поэтому ничего другого не запущено.", players: "Игроки", noController: "Контроллер не подключён", player: "И{n}", charging: "Заряжается",
    moveUp: "Выше", moveDown: "Ниже", rumbleTest: "Проверить вибрацию", rumble: "Вибрация", on: "Вкл.", off: "Выкл.", identify: "Найти", settings: "Настройки контроллера", back: "Назад" }),
  zh: P(["USB", "无线", "远程畅玩"], { quickSwitch: "快速切换", resume: "继续", switchTo: "切换", playing: "正在游玩", confirmTitle: "切换游戏？", confirmBody: "关闭 {running} 并启动 {next}？", confirmOk: "关闭并启动", cancel: "取消",
    closeFailed: "{running} 仍在运行，因此未启动其他游戏。", players: "玩家", noController: "未连接控制器", player: "P{n}", charging: "正在充电",
    moveUp: "上移", moveDown: "下移", rumbleTest: "测试震动", rumble: "震动", on: "开", off: "关", identify: "识别", settings: "控制器设置", back: "返回" }),
  ja: P(["USB", "ワイヤレス", "Remote Play"], { quickSwitch: "クイック切り替え", resume: "再開", switchTo: "切り替え", playing: "プレイ中", confirmTitle: "ゲームを切り替えますか？", confirmBody: "{running} を閉じて {next} を起動しますか？", confirmOk: "閉じて起動", cancel: "キャンセル",
    closeFailed: "{running} がまだ開いているため、ほかのゲームは起動しませんでした。", players: "プレイヤー", noController: "コントローラーが接続されていません", player: "P{n}", charging: "充電中",
    moveUp: "上へ", moveDown: "下へ", rumbleTest: "振動テスト", rumble: "振動", on: "オン", off: "オフ", identify: "識別", settings: "コントローラー設定", back: "戻る" }),
  ko: P(["USB", "무선", "Remote Play"], { quickSwitch: "빠른 전환", resume: "계속하기", switchTo: "전환", playing: "플레이 중", confirmTitle: "게임을 전환할까요?", confirmBody: "{running}을(를) 닫고 {next}을(를) 시작할까요?", confirmOk: "닫고 시작", cancel: "취소",
    closeFailed: "{running}이(가) 아직 열려 있어 다른 게임을 시작하지 않았습니다.", players: "플레이어", noController: "연결된 컨트롤러 없음", player: "P{n}", charging: "충전 중",
    moveUp: "위로", moveDown: "아래로", rumbleTest: "진동 테스트", rumble: "진동", on: "켬", off: "끔", identify: "식별", settings: "컨트롤러 설정", back: "뒤로" }),
  hi: P(["USB", "वायरलेस", "Remote Play"], { quickSwitch: "क्विक स्विच", resume: "जारी रखें", switchTo: "स्विच करें", playing: "अभी चल रहा है", confirmTitle: "गेम बदलें?", confirmBody: "{running} बंद करके {next} शुरू करें?", confirmOk: "बंद करें और शुरू करें", cancel: "रद्द करें",
    closeFailed: "{running} अभी भी खुला है, इसलिए कुछ और शुरू नहीं किया गया।", players: "खिलाड़ी", noController: "कोई कंट्रोलर कनेक्ट नहीं", player: "P{n}", charging: "चार्ज हो रहा है",
    moveUp: "ऊपर ले जाएँ", moveDown: "नीचे ले जाएँ", rumbleTest: "कंपन जाँचें", rumble: "कंपन", on: "चालू", off: "बंद", identify: "पहचानें", settings: "कंट्रोलर सेटिंग्स", back: "वापस" }),
};
export const playersLanguages = Object.keys(WORDS);
export function playersWords(locale: string): PlayersWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// ---- The sheet (drawn by CoreQuickSwitch3503.tsx inside Core's tab): Core's own classes and attributes only ----
// Option B rows on the starfield: a hairline between rows, the #4B545D plate with the crimson bar on focus (Steam's
// .gpfocus or the DOM's :focus-visible), sharp art (no filter, no opacity, no scaling blur: object-fit cover at the art's
// own box), crimson for the action word and the player tag. No Steam class, no substring class selector, no relational (has) selector.
export const QS_ROW_CLASS = "core-qs-row";
export const PLAYERS_PANE = "players";
export function players3503Css(k: { focusRow: string; focusUnder: string; gutterPx: number }): string {
  const C = PLAYERS_COLOURS;
  const z = ":not(#core-3503-a):not(#core-3503-b):not(#core-3503-c)";
  const at = (tail: string) => `html .ph-controls ${tail}${z}`;
  return [
    `${at(".core-qs")}{display:flex;flex-direction:column;gap:${ROW_GAP}px;margin:0 0 ${ROW_GAP}px}`,
    `${at(".core-qs-heading")}{height:${QUICK_SWITCH_HEADING_PX}px;line-height:${QUICK_SWITCH_HEADING_PX}px;font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:${C.hint};padding:0 4px}`,
    `${at(`.${QS_ROW_CLASS}`)}{display:flex!important;align-items:center;gap:10px;width:100%!important;min-width:0!important;height:${QUICK_SWITCH_ROW_PX}px!important;min-height:${QUICK_SWITCH_ROW_PX}px!important;margin:0!important;padding:0 10px 0 ${k.gutterPx}px!important;`
      + `background:transparent!important;background-color:transparent!important;border:0!important;border-bottom:1px solid ${C.hairline}!important;border-radius:5px!important;box-shadow:none!important;color:${C.white}!important;font-size:15px!important;text-align:left}`,
    `${at(`.${QS_ROW_CLASS}.gpfocus`)}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(`.${QS_ROW_CLASS}:focus-visible`)}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(".core-qs-art")}{flex:0 0 ${QUICK_SWITCH_ART.width}px;width:${QUICK_SWITCH_ART.width}px;height:${QUICK_SWITCH_ART.height}px;border-radius:3px;overflow:hidden;background:#000000;display:flex;align-items:center;justify-content:center}`,
    `${at(".core-qs-art > img")}{width:100%;height:100%;object-fit:cover;object-position:center;display:block;filter:none;opacity:1;image-rendering:auto;transform:none}`,
    `${at(".core-qs-art > svg")}{width:22px;height:22px;color:${C.hint}}`,
    `${at(".core-qs-text")}{display:flex;flex-direction:column;justify-content:center;flex:1 1 auto;min-width:0;line-height:1.2}`,
    `${at(".core-qs-name")}{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
    `${at(".core-qs-meta")}{font-size:11.5px;color:${C.crimson};white-space:nowrap}`,
    `${at(".core-qs-action")}{flex:none;font-size:12.5px;font-weight:700;letter-spacing:.04em;color:${C.steel}}`,
    `${at(`.${QS_ROW_CLASS}[data-core-quick-switch-plan="resume"] .core-qs-action`)}{color:${C.crimson}}`,
    `${at(`.${QS_ROW_CLASS}.gpfocus .core-qs-action`)}{color:${C.white}}`,
    // The Players pane.
    `${at(".core-pl")}{display:flex;flex-direction:column;gap:${ROW_GAP}px}`,
    `${at(".core-pl-row")}{display:flex!important;align-items:center;gap:12px;width:100%!important;min-width:0!important;min-height:56px!important;margin:0!important;padding:6px 10px 6px ${k.gutterPx}px!important;`
      + `background:transparent!important;background-color:transparent!important;border:0!important;border-bottom:1px solid ${C.hairline}!important;border-radius:5px!important;box-shadow:none!important;color:${C.white}!important;text-align:left}`,
    `${at(".core-pl-row.gpfocus")}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(".core-pl-row:focus-visible")}{${k.focusRow};border-bottom-color:transparent!important}`,
    `${at(".core-pl-tag")}{flex:none;min-width:30px;font-size:13px;font-weight:800;color:${C.crimson};letter-spacing:.04em}`,
    `${at(".core-pl-pic")}{flex:0 0 40px;width:40px;height:40px;display:flex;align-items:center;justify-content:center}`,
    `${at(".core-pl-pic > img")}{width:40px;height:40px;object-fit:contain;filter:none}`,
    `${at(".core-pl-pic > span > svg")}{width:40px;height:40px;display:block}`,
    `${at(".core-pl-text")}{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;line-height:1.25}`,
    `${at(".core-pl-name")}{font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
    `${at(".core-pl-meta")}{font-size:12px;color:${C.hint};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
    `${at(`.core-pl-row[data-core-battery-tone="low"] .core-pl-meta`)}{color:${C.warning}}`,
    `${at(".core-pl-actions")}{display:flex;flex-wrap:wrap;gap:6px;padding:4px 0 10px ${k.gutterPx}px}`,
    `${at(".core-pl-action")}{flex:0 0 auto;width:auto!important;min-width:0!important;height:34px!important;min-height:34px!important;padding:0 12px!important;margin:0!important;font-size:13px!important;`
      + `background:transparent!important;background-color:rgba(255,255,255,0.05)!important;border:0!important;border-radius:6px!important;box-shadow:none!important;color:${C.steel}!important}`,
    `${at(".core-pl-action.gpfocus")}{${k.focusUnder};color:${C.white}!important}`,
    `${at(".core-pl-action:focus-visible")}{${k.focusUnder};color:${C.white}!important}`,
    `${at(".core-pl-action[aria-checked=\"true\"]")}{color:${C.crimson}!important}`,
    `${at(".core-pl-empty")}{padding:14px 4px;font-size:14px;color:${C.hint}}`,
    `${at(".core-pl-icon")}{color:${C.steel}}`,
  ].join("\n");
}

// ---- Tour checks (coreUiChecks.ts pageChecks; the UI tour's Quick Access pass) ----
//   quickSwitch3503  Quick Access > Core's main panel: the Quick switch block is there (data-core-quick-switch) with one
//                    row per recent game Steam gave (at most three); `where` records the rows, how many arts loaded
//                    (a decoded image) or fell back to the glyph, and which row is the running game. Fails only when the
//                    block is missing, has more than three rows, or a row's art failed to decode with no glyph in its place.
//   players3503      Quick Access > Core > Players: one row per controller Steam lists (at most four, data-core-players-steam
//                    on the pane), each with a P number in order; `where` records name, picture (photo or glyph),
//                    battery and connection per player, so the TV run says what Steam gave.
export type CheckResult3503 = { id: string; ok: boolean; why?: string; where?: string };
const all = (root: any, selector: string): any[] => safe(() => Array.from(root.querySelectorAll(selector)) as any[], [] as any[]);
const shown = (node: any) => safe(() => { const r = node.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, false);
export function checks3503Players(doc: any): CheckResult3503[] {
  const out: CheckResult3503[] = [];
  try {
    const panel = all(doc, '[data-core-quick-layout="x23"]').find(shown);
    if (panel) {
      const block = safe(() => panel.querySelector("[data-core-quick-switch]"), null) as any;
      if (!block) out.push({ id: "quickSwitch3503", ok: false, why: "Quick Access > Core has no Quick switch block" });
      else {
        const rows = all(block, `.${QS_ROW_CLASS}`);
        const given = Number(block.getAttribute("data-core-quick-switch")) || 0;
        let loaded = 0, glyph = 0, broken = 0, running = "";
        for (const row of rows) {
          const img = safe(() => row.querySelector(".core-qs-art > img"), null) as any;
          if (img) { if (img.complete && Number(img.naturalWidth) > 0) loaded++; else if (img.complete) broken++; }
          else glyph++;
          if (row.getAttribute("data-core-quick-switch-plan") === "resume") running = String(row.getAttribute("data-core-quick-switch-app") ?? "");
        }
        const where = `${rows.length} row(s) of ${given} given, art ${loaded} loaded, ${glyph} glyph${broken ? `, ${broken} not decoded` : ""}${running ? `, running ${running}` : ""}`;
        if (rows.length > QUICK_SWITCH_LIMIT) out.push({ id: "quickSwitch3503", ok: false, why: `${rows.length} Quick switch rows (at most ${QUICK_SWITCH_LIMIT})`, where });
        else if (rows.length !== Math.min(given, QUICK_SWITCH_LIMIT)) out.push({ id: "quickSwitch3503", ok: false, why: `${rows.length} Quick switch rows drawn for ${given} recent game(s)`, where });
        else if (broken) out.push({ id: "quickSwitch3503", ok: false, why: `${broken} Quick switch art(s) did not decode and no glyph took their place`, where });
        else out.push({ id: "quickSwitch3503", ok: true, where });
      }
    }
    const pane = all(doc, `[data-core-quick-panel="${PLAYERS_PANE}"]`).find(shown);
    if (pane) {
      const steam = Number(pane.getAttribute("data-core-players-steam")) || 0;
      const rows = all(pane, "[data-core-player-row]");
      const tags = rows.map(row => Number(row.getAttribute("data-core-player")) || 0);
      const where = rows.map(row => `P${row.getAttribute("data-core-player")} ${String(row.getAttribute("data-core-player-name") ?? "").slice(0, 30) || "?"} (${row.getAttribute("data-core-player-picture") ?? "?"}, battery ${row.getAttribute("data-core-player-battery") || "?"}, ${row.getAttribute("data-core-player-connection") || "?"})`).join("; ") || "no controller";
      if (rows.length !== Math.min(steam, PLAYERS_LIMIT)) out.push({ id: "players3503", ok: false, why: `${rows.length} player row(s) for ${steam} controller(s) Steam lists`, where });
      else if (tags.some((tag, at) => tag !== at + 1)) out.push({ id: "players3503", ok: false, why: `the players are not numbered P1 to P${rows.length} in order`, where });
      else out.push({ id: "players3503", ok: true, where });
    }
  } catch { /* No verdict. */ }
  return out;
}
