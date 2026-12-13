// Eternal Core 3.5.2 (Mark V, "Warp" stream; docs/eternal/CORE-UI.md "3.5.2 Warp"). Two problems from Vonn's TV:
//
// 1. The game icon in Warp's crimson ring looked low resolution: it was Steam's community icon (32 px, sometimes 64)
//    stretched at 4K, and ROM shortcuts had none. Warp now asks Core's agent for a high-resolution icon (SteamGridDB, then
//    the game's own executable; agent LaunchIcons.cs) through the backend (main.py core_launch_icon) and never shows an
//    icon under WARP_ICON_MIN_PX: Core's emblem stays instead. The agent fills its cache in the background from the
//    recently played and favourite games (warmList, sent at a low rate by coreFoldRuntime.ts).
// 2. Steam's own launch screens showed through (Red Dead Redemption's first launch: the hero view, the controller layout
//    notice, the light "Running install script" dialog). Warp now covers the whole launch: Steam's progress windows
//    (install scripts, cloud sync, shader processing, update checks) are covered, the fail-open waits as long as Steam
//    is still working (longer on first-run stages), and Warp steps aside only for a dialog that needs the user's answer
//    (launchDialogVerdict), coming back when it is answered.
//
// Pure (tests/core3502-warp.test.mjs); the DOM reader launchDialogInfo takes any document-like object.

import type { LaunchSteps } from "./coreFoldLocale";

export type StepKey = keyof LaunchSteps;

// ---- 1. The icon ----

// Never upscaled: an icon smaller than this (in natural pixels, either side) is not shown; Core's emblem stays.
export const WARP_ICON_MIN_PX = 128;
export const iconShowable = (width: unknown, height: unknown): boolean => {
  const w = Number(width), h = Number(height);
  return Number.isFinite(w) && Number.isFinite(h) && Math.min(w, h) >= WARP_ICON_MIN_PX;
};
// What the agent answers is used only when it is a PNG data URL.
export const ICON_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]{64,2000000}$/;
export function launchIconFrom(answer: any): string | undefined {
  const url = typeof answer?.dataUrl === "string" ? answer.dataUrl : "";
  return answer?.ok === true && ICON_DATA_URL.test(url) ? url : undefined;
}
// A launch asks once; an icon the agent is still fetching ("pending") is asked again once, ICON_RETRY_MS later.
export const ICON_RETRY_MS = 3500;

// The games the agent warms in the background: favourites first, then the recently played, each once, at most `limit`.
export type WarmItem = { appid: number; name: string };
export const WARM_LIMIT = 48;
export const WARM_FIRST_MS = 90_000;
export const WARM_EVERY_MS = 30 * 60_000;
export function warmList(favorites: Array<{ appid: number; name: string }>, recent: Array<{ appid: number; name: string; lastPlayed?: number }>, limit = WARM_LIMIT): WarmItem[] {
  const out = new Map<number, WarmItem>();
  const add = (app: any) => {
    const appid = Number(app?.appid);
    if (!Number.isInteger(appid) || appid <= 0 || appid > 0xFFFFFFFF || out.has(appid) || out.size >= limit) return;
    out.set(appid, { appid, name: String(app?.name ?? "").slice(0, 120) });
  };
  for (const app of Array.isArray(favorites) ? favorites : []) add(app);
  const played = (Array.isArray(recent) ? recent : []).filter(app => Number(app?.lastPlayed) > 0).sort((a, b) => Number(b.lastPlayed) - Number(a.lastPlayed));
  for (const app of played) add(app);
  return [...out.values()];
}
// Steam's overviews (any iterable) as the recently played games, newest first.
export function recentApps(apps: any, limit = 24): Array<{ appid: number; name: string; lastPlayed: number }> {
  let list: any[] = [];
  try { list = Array.isArray(apps) ? apps : apps && typeof apps.values === "function" ? Array.from(apps.values()) : []; } catch { list = []; }
  const out: Array<{ appid: number; name: string; lastPlayed: number }> = [];
  for (const raw of list.slice(0, 20000)) {
    const appid = Number(raw?.appid ?? raw?.unAppID), lastPlayed = Number(raw?.rt_last_time_played ?? raw?.rtLastTimePlayed ?? 0) || 0;
    if (Number.isInteger(appid) && appid > 0 && lastPlayed > 0) out.push({ appid, name: String(raw?.display_name ?? raw?.strDisplayName ?? "").trim(), lastPlayed });
  }
  return out.sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, limit);
}

// ---- 2. Covering the whole launch ----

// Steam stages whose window (if any) is a progress window Warp covers: install scripts, redistributables, shader
// processing, file checks, updates and update checks, cloud and stats sync, waiting for another operation, the
// controller layout notice. A dialog seen then with at most one button (Steam's Cancel) is Steam working, not asking.
export const PROGRESS_STAGES: StepKey[] = ["firstRun", "installing", "shaders", "files", "updating", "checkingUpdates", "cloud", "stats", "delayed", "controller", "license", "starting", "preparing"];
// Stages that can run for minutes on a first launch: the fail-open waits longer while one is the last thing Steam said.
export const LONG_STAGES: StepKey[] = ["firstRun", "installing", "shaders", "updating", "files", "delayed"];
export const FAIL_OPEN_LONG_MS = 8 * 60_000;
// However busy Steam stays, Warp never stands longer than this.
export const FAIL_OPEN_MAX_MS = 15 * 60_000;

// How long Warp may stand from now with no further word from Steam: the usual fail-open, longer on a long stage, never
// past FAIL_OPEN_MAX_MS from when it showed.
export function failOpenAfter(stage: string, shownForMs: number, failOpenMs: number): number {
  const idle = (LONG_STAGES as string[]).includes(stage) ? Math.max(failOpenMs, FAIL_OPEN_LONG_MS) : failOpenMs;
  return Math.max(0, Math.min(idle, FAIL_OPEN_MAX_MS - Math.max(0, shownForMs)));
}

export type DialogInfo = { visible: boolean; buttons: number; progress: boolean };
export type DialogVerdict = "" | "answer" | "progress";
// One of Steam's dialogs on screen during a launch: "answer" when it needs the user (two or more buttons; `asked`: Steam
// reported an error, so the dialog up is the one asking), "progress" when it is Steam's progress window (a progress bar or spinner with at most a
// Cancel, or any one-button window during a progress stage), "" when none is up.
export function launchDialogVerdict(info: DialogInfo | undefined, stage: string, asked = false): DialogVerdict {
  if (!info?.visible) return "";
  const buttons = Math.max(0, Number(info.buttons) || 0);
  if (buttons >= 2) return "answer";
  if (asked) return "answer";
  if (info.progress) return "progress";
  if ((PROGRESS_STAGES as string[]).includes(stage)) return "progress";
  return "answer";
}

// The buttons and progress marks inside a dialog node (Steam's DialogButton, plain buttons; a progress bar or spinner).
export const DIALOG_BUTTON_SELECTOR = ".DialogButton,button,[role=\"button\"]";
export const DIALOG_PROGRESS_SELECTOR = "[role=\"progressbar\"],progress,.ProgressBar,.DialogProgressBar,.LoadingThrobber,.Throbber";
export function dialogNodeInfo(node: any): DialogInfo {
  let buttons = 0, progress = false;
  try { buttons = Array.from(node?.querySelectorAll?.(DIALOG_BUTTON_SELECTOR) ?? []).filter((button: any) => !button?.disabled && !button?.hidden).length; } catch { buttons = 0; }
  try { progress = !!node?.querySelector?.(DIALOG_PROGRESS_SELECTOR); } catch { progress = false; }
  return { visible: true, buttons, progress };
}

// What Warp's log says when it steps aside for, or covers, a dialog.
export function dialogLine(verdict: DialogVerdict, stage: string): string {
  return verdict === "answer" ? `a Steam dialog needs an answer${stage ? ` during ${stage}` : ""}` : verdict === "progress" ? `Steam's progress window${stage ? ` (${stage})` : ""} is covered` : "no dialog";
}

// ---- Settings > Core > Look > Launch screen: the SteamGridDB key ----

export type IconKeyWords = { label: string; hint: string; saved: string; save: string; failed: string; invalid: string; done: string };
const KEY_WORDS: Record<string, IconKeyWords> = {
  en: { label: "Game icons: SteamGridDB key", hint: "Sharper game icons on the launch screen. A free key from steamgriddb.com, Preferences, API.", saved: "saved", save: "Save key", failed: "Couldn't save it. Check Core's service is running, then try again.", invalid: "SteamGridDB didn't accept that key.", done: "Saved. Icons are fetched in the background." },
  it: { label: "Icone dei giochi: chiave SteamGridDB", hint: "Icone dei giochi più nitide nella schermata di avvio. Una chiave gratuita da steamgriddb.com, Preferences, API.", saved: "salvata", save: "Salva chiave", failed: "Impossibile salvarla. Controlla che il servizio di Core sia attivo, poi riprova.", invalid: "SteamGridDB non ha accettato questa chiave.", done: "Salvata. Le icone si scaricano in background." },
  es: { label: "Iconos de juegos: clave de SteamGridDB", hint: "Iconos más nítidos en la pantalla de inicio. Una clave gratuita de steamgriddb.com, Preferences, API.", saved: "guardada", save: "Guardar clave", failed: "No se pudo guardar. Comprueba que el servicio de Core esté en marcha e inténtalo de nuevo.", invalid: "SteamGridDB no aceptó esa clave.", done: "Guardada. Los iconos se descargan en segundo plano." },
  fr: { label: "Icônes des jeux : clé SteamGridDB", hint: "Des icônes plus nettes sur l'écran de lancement. Une clé gratuite sur steamgriddb.com, Preferences, API.", saved: "enregistrée", save: "Enregistrer la clé", failed: "Impossible de l'enregistrer. Vérifie que le service de Core tourne, puis réessaie.", invalid: "SteamGridDB n'a pas accepté cette clé.", done: "Enregistrée. Les icônes se téléchargent en arrière-plan." },
  de: { label: "Spielsymbole: SteamGridDB-Schlüssel", hint: "Schärfere Spielsymbole auf dem Startbildschirm. Ein kostenloser Schlüssel von steamgriddb.com, Preferences, API.", saved: "gespeichert", save: "Schlüssel speichern", failed: "Konnte nicht gespeichert werden. Prüfe, ob der Core-Dienst läuft, und versuche es erneut.", invalid: "SteamGridDB hat diesen Schlüssel nicht angenommen.", done: "Gespeichert. Die Symbole werden im Hintergrund geladen." },
  pt: { label: "Ícones dos jogos: chave do SteamGridDB", hint: "Ícones mais nítidos no ecrã de arranque. Uma chave gratuita em steamgriddb.com, Preferences, API.", saved: "guardada", save: "Guardar chave", failed: "Não foi possível guardar. Verifique se o serviço do Core está em execução e tente de novo.", invalid: "O SteamGridDB não aceitou essa chave.", done: "Guardada. Os ícones são obtidos em segundo plano." },
  uk: { label: "Значки ігор: ключ SteamGridDB", hint: "Чіткіші значки ігор на екрані запуску. Безкоштовний ключ на steamgriddb.com, Preferences, API.", saved: "збережено", save: "Зберегти ключ", failed: "Не вдалося зберегти. Перевірте, чи працює служба Core, і спробуйте ще раз.", invalid: "SteamGridDB не прийняв цей ключ.", done: "Збережено. Значки завантажуються у фоні." },
  ru: { label: "Значки игр: ключ SteamGridDB", hint: "Более чёткие значки игр на экране запуска. Бесплатный ключ на steamgriddb.com, Preferences, API.", saved: "сохранён", save: "Сохранить ключ", failed: "Не удалось сохранить. Проверьте, что служба Core запущена, и повторите.", invalid: "SteamGridDB не принял этот ключ.", done: "Сохранено. Значки загружаются в фоне." },
  zh: { label: "游戏图标：SteamGridDB 密钥", hint: "启动画面上更清晰的游戏图标。在 steamgriddb.com 的 Preferences > API 免费获取密钥。", saved: "已保存", save: "保存密钥", failed: "无法保存。请确认 Core 的服务正在运行，然后重试。", invalid: "SteamGridDB 未接受此密钥。", done: "已保存。图标将在后台获取。" },
  ja: { label: "ゲームアイコン：SteamGridDB のキー", hint: "起動画面のゲームアイコンをより鮮明に。steamgriddb.com の Preferences > API で無料のキーを取得できます。", saved: "保存済み", save: "キーを保存", failed: "保存できませんでした。Core のサービスが動作しているか確認して、もう一度お試しください。", invalid: "SteamGridDB がこのキーを受け付けませんでした。", done: "保存しました。アイコンはバックグラウンドで取得されます。" },
  ko: { label: "게임 아이콘: SteamGridDB 키", hint: "실행 화면의 게임 아이콘을 더 선명하게. steamgriddb.com의 Preferences > API에서 무료 키를 받으세요.", saved: "저장됨", save: "키 저장", failed: "저장하지 못했습니다. Core 서비스가 실행 중인지 확인한 뒤 다시 시도하세요.", invalid: "SteamGridDB가 이 키를 받아들이지 않았습니다.", done: "저장했습니다. 아이콘은 백그라운드에서 받습니다." },
  hi: { label: "गेम आइकन: SteamGridDB कुंजी", hint: "लॉन्च स्क्रीन पर ज़्यादा साफ़ गेम आइकन। steamgriddb.com पर Preferences > API से मुफ़्त कुंजी लें।", saved: "सहेजी गई", save: "कुंजी सहेजें", failed: "सहेजा नहीं जा सका। देखें कि Core की सेवा चल रही है, फिर कोशिश करें।", invalid: "SteamGridDB ने यह कुंजी स्वीकार नहीं की।", done: "सहेज ली गई। आइकन पृष्ठभूमि में लाए जाते हैं।" },
};
export const iconKeyLanguages = Object.keys(KEY_WORDS);
export function iconKeyWords(locale: string): IconKeyWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return KEY_WORDS[language === "ua" ? "uk" : language] ?? KEY_WORDS.en;
}
// A key typed with Steam's keyboard, as the agent accepts it (letters, digits, - and _, 8 to 256), else "".
export const cleanIconKey = (value: unknown): string => {
  const key = String(value ?? "").trim();
  return /^[A-Za-z0-9_-]{8,256}$/.test(key) ? key : "";
};
