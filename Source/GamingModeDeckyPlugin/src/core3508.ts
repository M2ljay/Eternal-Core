// Eternal Core 3.5.8: the regressions of Vonn's 3.5.7 tours (docs/eternal/CORE-UI.md, "3.5.8 fixes" and "Tour safety").
// Evidence: work/tour357/a (UI tour), work/tour357/g (in-game tour), agent.log of 15 Dec (20:05-20:18 -05:00).
//
// Pure: no imports, no DOM types at run time; tests/core3508.test.mjs loads it alone.

// ---- Tour safety: how the in-game pass ends ----
// 15 Dec 20:17:06 (agent.log): the in-game pass ended with Red Dead Redemption running; the tour's own `finally` then put
// Big Picture back on the route the run started from (/settings/core-health) with Navigation.Navigate. With the game in
// front that route lands in the game overlay's window, whose Settings watch (coreInGame.ts createSettingsHandoff) handed
// off: the overlay stepped back to the game and Big Picture was forced in front of the running game ("hand-off taken ...
// Big Picture's /settings/core-health in front", 20:17:07). Vonn could not exit Steam or the game and restarted the PC;
// Decky went NotLoaded at 20:18:24. The 3.5.5 pass ended the same way on 14 Dec 02:04:13 (/settings), followed by 90 s of
// Windows key presses and NotLoaded at 02:05:40. The 3.5.6 pass, which ended with Exit Game and no hand-off, did not.
// So: the pass closes the game it launched itself through Steam's own Exit Game, waits until Steam says it has closed,
// and Big Picture is put back only once no game runs. A game that did not close is left in front, untouched.

// How long the pass waits for Steam to report the game closed after Exit Game.
export const INGAME_EXIT_WAIT_MS = 45_000;
export const INGAME_EXIT_POLL_MS = 500;

export type TourEndPlan = { restore: boolean; line: string };
// What the tour's end may do. The in-game pass puts Big Picture's route, its Home page and the Decky panel back only with
// no game running: with the game in front a navigation lands in the game overlay and hands Big Picture in front of the
// game, so nothing is navigated and the menus are closed. The full tour runs in Big Picture itself (a game may run behind
// it for the Core game settings page) and restores as before.
export function tourEndPlan3508(seen: { running: number; inGame?: boolean }): TourEndPlan {
  const running = Number(seen.running) || 0;
  if (seen.inGame && running > 0) return { restore: false, line: `end: app ${running} still runs: Big Picture not navigated, the game stays in front` };
  return { restore: true, line: "end: no game runs: Big Picture back where the run started" };
}

export type ExitOutcome = "exited" | "timeout" | "unavailable" | "not-ours" | "already";
export type ExitSeen = { outcome: ExitOutcome; waitedMs: number };
export type ExitDeps = {
  running(): number;
  // Steam's own Exit Game (SteamClient.Apps.TerminateApp(gameId, false)): the call Steam's Exit Game in the Steam menu
  // and Quick Access make. Answers whether Steam took the call.
  exit(appid: number): boolean;
  wait(ms: number): Promise<void>;
  now(): number;
};
// The pass exits the game only when it launched that game itself and it is still the running game. Never a kill: Steam's
// Exit Game, then the wait.
export async function exitTourGame3508(deps: ExitDeps, launched: number | undefined, maxMs = INGAME_EXIT_WAIT_MS): Promise<ExitSeen> {
  const read = () => { try { return Number(deps.running()) || 0; } catch { return 0; } };
  const appid = Number(launched) || 0;
  if (!(appid > 0)) return { outcome: "not-ours", waitedMs: 0 };
  const now = read();
  if (now === 0) return { outcome: "already", waitedMs: 0 };
  if (now !== appid) return { outcome: "not-ours", waitedMs: 0 };
  let taken = false;
  try { taken = deps.exit(appid) === true; } catch { taken = false; }
  if (!taken) return { outcome: "unavailable", waitedMs: 0 };
  const start = deps.now();
  for (;;) {
    const waited = Math.max(0, deps.now() - start);
    if (read() !== appid) return { outcome: "exited", waitedMs: waited };
    if (waited >= maxMs) return { outcome: "timeout", waitedMs: waited };
    await deps.wait(INGAME_EXIT_POLL_MS);
  }
}
// The page's verdict. Only "exited" and "already" pass; anything else tells the user what to do, never "left running".
export function exitVerdict3508(seen: ExitSeen | undefined, appid: number): { failure: string | null; warning: string | null } {
  const s = Math.round((seen?.waitedMs ?? 0) / 100) / 10;
  switch (seen?.outcome) {
    case "exited": return { failure: null, warning: `the game (app ${appid}) exited through Steam's Exit Game after ${s} s` };
    case "already": return { failure: null, warning: `the game (app ${appid}) had already closed` };
    case "not-ours": return { failure: null, warning: "another game is running (not the one this pass started): left as it is; exit it from the Steam menu" };
    case "unavailable": return { failure: `Steam's Exit Game could not be called: the game (app ${appid}) still runs; open the Steam menu and choose Exit game`, warning: null };
    case "timeout": return { failure: `the game (app ${appid}) still runs ${s} s after Steam's Exit Game: open the Steam menu and choose Exit game`, warning: null };
    default: return { failure: `the game (app ${appid}) was not exited: open the Steam menu and choose Exit game`, warning: null };
  }
}

// ---- Tour safety: the overlay's Settings hand-off ----
// A Settings route in a game overlay is handed to Big Picture only when the user chose it. While the UI Tour runs, the
// route can only be the tour's own navigation, so it is held: the overlay steps back to the game and Big Picture stays
// behind it. Answers why the hand-off is held, or undefined when it may run.
export function handoffHeld3508(seen: { tourRunning: boolean }): string | undefined {
  return seen.tourRunning ? "the UI Tour is running (its navigation, not the user's choice)" : undefined;
}

// ---- Item 2: the in-game crimson swatch read (0,0,0) ----
// 15 Dec 20:16 (work/tour357/g, 07-ingame-hdr-crimson.jpg): the capture holds the overlay's Steam menu (its rows are in
// the picture), but no swatch. showSwatch took the first MainMenu_ document, MainMenu_uid2, which is Big Picture's own menu
// window behind the game (the lowest popup id, core3504.ts menuDocRoles), not the overlay's MainMenu_uid13 (focused). The
// swatch was drawn in a window nobody sees, and the probe measured the black under the menu. The overlay is not left out of
// the capture: only Core's performance overlay (the agent's HUD) is, by WDA_EXCLUDEFROMCAPTURE.
// The swatch's document: the game overlay's menu window (a MainMenu_ document that is not Big Picture's, the one with the
// lowest popup id when two or more ids exist), the focused one first, then the newest; else the overlay's SP Overlay
// window. -1 when there is none (never Big Picture's own menu while an overlay's id is there; a single menu window is
// taken as it was in 3.5.7).
const POPUP_UID_3508 = /_uid(\d+)$/;
export function swatchDocIndex3508(docs: Array<{ title: unknown; focused?: boolean }>): number {
  const list = Array.isArray(docs) ? docs : [];
  const uid = (title: unknown) => { const match = POPUP_UID_3508.exec(String(title ?? "")); return match ? Number(match[1]) : undefined; };
  const ids = new Set<number>();
  for (const doc of list) { const id = uid(doc?.title); if (id !== undefined) ids.add(id); }
  const big = ids.size >= 2 ? Math.min(...ids) : undefined;
  let best = -1, bestScore = -1, bestUid = -1;
  list.forEach((doc, index) => {
    const title = String(doc?.title ?? "");
    if (!/^MainMenu(?:_|$)/.test(title)) return;
    const id = uid(title);
    if (ids.size >= 2 && (id === undefined || id === big)) return;
    const score = doc?.focused ? 1 : 0;
    if (score > bestScore || (score === bestScore && (id ?? -1) > bestUid)) { best = index; bestScore = score; bestUid = id ?? -1; }
  });
  if (best >= 0) return best;
  return list.findIndex(doc => /^SP Overlay/.test(String(doc?.title ?? "")));
}
// A swatch sample that is black (every channel at most SWATCH_BLACK) was not in the capture: "not measurable", never a
// colour delta (3.5.7 reported delta 224 for it).
export const SWATCH_BLACK = 12;

// ---- In-game bug 2: the in-game Steam menu does not scroll ----
// Down moves Steam's focus through the rows, but nothing scrolls the box that holds them, so lower rows leave the screen
// (3.5.6's "the focus left the menu after row 1"). Quick Access already follows its focus (core3428InGame.ts followFocus);
// the Steam menu did not, and that helper only takes an `overflow-y: auto|scroll` box, while the menu's column clips
// (overflow hidden) once Core's layout fixes its height. The box that scrolls is the nearest ancestor of the row, up to
// the menu's root, whose content is taller than itself and whose overflow is not `visible` (a clipped box scrolls through
// scrollTop too). Answers its index in `chain` (nearest first), or -1.
export type ScrollFacts = { overflowY: string; scrollHeight: number; clientHeight: number };
export function menuScrollerIndex3508(chain: ScrollFacts[]): number {
  const list = Array.isArray(chain) ? chain : [];
  return list.findIndex(item => !!item && String(item.overflowY ?? "") !== "visible" && String(item.overflowY ?? "") !== ""
    && (Number(item.scrollHeight) || 0) > (Number(item.clientHeight) || 0) + 1);
}
// How far the scroller moves so the row shows whole with `margin` px to spare (positive: down); 0 when it already shows.
export const MENU_SCROLL_MARGIN_PX = 12;
export function menuScrollDelta3508(row: { top: number; bottom: number }, view: { top: number; bottom: number }, margin = MENU_SCROLL_MARGIN_PX): number {
  const top = Number(row?.top), bottom = Number(row?.bottom), vTop = Number(view?.top), vBottom = Number(view?.bottom);
  if (![top, bottom, vTop, vBottom].every(Number.isFinite) || !(bottom > top) || !(vBottom > vTop)) return 0;
  if (bottom - top > vBottom - vTop - 2 * margin) return Math.round(top - vTop - margin);
  if (bottom > vBottom - margin) return Math.round(bottom - (vBottom - margin));
  if (top < vTop + margin) return Math.round(top - (vTop + margin));
  return 0;
}
// The walk's fold check: a row that started below the scroller's visible part was reached, so the scroller must have
// moved. 3.5.7's line "every row stayed on screen without scrolling" passed on a list that never moved.
export function foldVerdict3508(seen: { overflow: boolean; scrolled: number; reachedBelowFold: number }): string | null {
  if (!seen.overflow || !(seen.reachedBelowFold > 0)) return null;
  if (Math.abs(Number(seen.scrolled) || 0) >= 1) return null;
  return `${seen.reachedBelowFold} row(s) started below the fold and were focused, but the list never scrolled`;
}

// ---- In-game bug 1: Walkthrough on a blank starfield ----
// The in-game Walkthrough hands off to Big Picture's browser (core3501InGame.ts createWebHandoff: the overlay back to the
// game, Big Picture in front, then Navigation.NavigateToExternalWeb). Vonn on RDR: the browser's toolbar and the MENU hint
// showed for 1-2 s, then Big Picture fell back to an empty starfield with nothing to press. Big Picture's window with the
// page lost the front to the running game's helpers or the game itself, which Core had restyled (CORE-UI.md "Tour
// safety"), or the browser view was closed: the agent.log of that test is not in the evidence, so which one is not proven.
// Whatever ends the page, Core now watches it: a spinner from the hand-off until the browser route has held for
// WEB_LOADED_MS with Big Picture in front, then nothing; if the route never arrives within WEB_FALLBACK_MS, or the page
// goes away within WEB_WATCH_MS of opening (a route that is not the browser, or Big Picture losing the front while it is
// on screen), Core's own "Couldn't open the walkthrough" with Back. B always closes it.
export const WEB_LOADED_MS = 1500;
export const WEB_FALLBACK_MS = 12_000;
export const WEB_WATCH_MS = 20_000;
export const WEB_POLL_MS = 250;
export const isBrowserRoute3508 = (route: unknown): boolean => /^\/(?:externalweb|steamweb)(?:\/|$)/.test(String(route ?? ""));
export type WebWatchState = "spinner" | "loaded" | "fallback" | "done";
export type WebWatchSeen = { elapsedMs: number; route: string; front: boolean; browserSince?: number; loadedAt?: number };
// One look: what the watch shows now. `browserSince`: when the browser route was first seen (with Big Picture in front)
// in this hand-off; `loadedAt`: when the spinner was taken down.
export function webWatchStep3508(seen: WebWatchSeen): WebWatchState {
  const t = Number(seen.elapsedMs) || 0;
  const browser = isBrowserRoute3508(seen.route) && seen.front;
  if (seen.loadedAt !== undefined) {
    if (!browser) return "fallback";
    return t >= WEB_WATCH_MS ? "done" : "loaded";
  }
  if (browser && seen.browserSince !== undefined && t - seen.browserSince >= WEB_LOADED_MS) return "loaded";
  if (t >= WEB_FALLBACK_MS) return "fallback";
  return "spinner";
}
// The tour's live page: a walkthrough capture whose small grey picture is almost all black is the empty starfield, not a
// page. ui_tour.py computes the lit share; here only the words.
export const WEB_LIT_MIN = 0.03;
export type WebWords = { opening: string; failed: string; hint: string; back: string };
const WEB_WORDS: Record<string, WebWords> = {
  en: { opening: "Opening the walkthrough", failed: "Couldn't open the walkthrough", hint: "The page did not load. Your game is still running.", back: "Back" },
  it: { opening: "Apertura della guida", failed: "Impossibile aprire la guida", hint: "La pagina non si è caricata. Il gioco è ancora in esecuzione.", back: "Indietro" },
  es: { opening: "Abriendo la guía", failed: "No se pudo abrir la guía", hint: "La página no se cargó. Tu juego sigue en marcha.", back: "Atrás" },
  fr: { opening: "Ouverture de la soluce", failed: "Impossible d'ouvrir la soluce", hint: "La page ne s'est pas chargée. Votre jeu tourne toujours.", back: "Retour" },
  de: { opening: "Komplettlösung wird geöffnet", failed: "Komplettlösung konnte nicht geöffnet werden", hint: "Die Seite wurde nicht geladen. Dein Spiel läuft weiter.", back: "Zurück" },
  pt: { opening: "A abrir o guia", failed: "Não foi possível abrir o guia", hint: "A página não carregou. O teu jogo continua a correr.", back: "Voltar" },
  ja: { opening: "攻略を開いています", failed: "攻略を開けませんでした", hint: "ページを読み込めませんでした。ゲームは実行中です。", back: "戻る" },
  ko: { opening: "공략을 여는 중", failed: "공략을 열 수 없습니다", hint: "페이지를 불러오지 못했습니다. 게임은 계속 실행 중입니다.", back: "뒤로" },
  zh: { opening: "正在打开攻略", failed: "无法打开攻略", hint: "页面未能加载。游戏仍在运行。", back: "返回" },
  ru: { opening: "Открываем прохождение", failed: "Не удалось открыть прохождение", hint: "Страница не загрузилась. Игра всё ещё запущена.", back: "Назад" },
  uk: { opening: "Відкриваємо проходження", failed: "Не вдалося відкрити проходження", hint: "Сторінка не завантажилася. Гра й далі запущена.", back: "Назад" },
  hi: { opening: "वॉकथ्रू खुल रहा है", failed: "वॉकथ्रू नहीं खुल सका", hint: "पेज लोड नहीं हुआ। आपका गेम अब भी चल रहा है।", back: "वापस" },
};
export const webWatchLanguages = Object.keys(WEB_WORDS);
export function webWords3508(locale: unknown): WebWords {
  const code = String(locale ?? "en").toLowerCase().slice(0, 2);
  return WEB_WORDS[code] ?? WEB_WORDS.en;
}
// The tour's live Walkthrough page: the watch's outcome. "loaded" passes here; the backend then checks the capture is
// not a blank screen (ui_tour.py walkthrough_page). Anything else fails with what was seen.
export const INGAME_WALKTHROUGH_KEY_3508 = "ingame-walkthrough";
export function walkthroughLiveVerdict3508(seen: { state: string; route: string; ms: number } | undefined): { failure: string | null; line: string } {
  if (!seen) return { failure: "the Walkthrough could not be started", line: "Walkthrough: not started" };
  const line = `Walkthrough page ${seen.state} after ${Math.round(Number(seen.ms) || 0)} ms (route ${String(seen.route ?? "").slice(0, 40) || "?"})`;
  if (seen.state === "loaded") return { failure: null, line };
  if (seen.state === "fallback") return { failure: `${line}: the page never held, Core's fallback showed`, line };
  return { failure: `${line}: no page and no fallback`, line };
}

// ---- Item 4: the style A/B averages were empty ----
// The page's warning was `${verdict}; ${averages}` and ui_tour.py kept the first 200 characters of every warning: the
// 3.5.7 verdict ran to 180, so the line ended "style A/B averages: " (exactly 200). The averages now come first, and the
// backend keeps up to 600 characters.
export const STYLE_AB_WARNING_MAX = 600;
export function styleAbWarning3508(averages: string, verdict: string): string {
  return `${String(averages ?? "")}; ${String(verdict ?? "")}`.slice(0, STYLE_AB_WARNING_MAX);
}

// ---- Item 6: "no record" on the Living room and power-on lines ----
// 15 Dec: the agent started at 20:05:08 with Windows up for 42 h (agent.log "uptimeMs=152455203", the 3.5.7 update's
// restart), so there was no cold boot to time, and the PC's last wake (19:59:07) came with no game noted before the
// sleep, under the 3.5.6 agent that did not record wakes yet. Both records are written and read as designed
// (LivingTimings.cs: a cold boot only within 10 min of Windows' start; a wake only with a game noted). The lines now say
// what the user does to get one.
export const COLD_START_DO = "turn the PC off and on, then run the tour";
export const WAKE_DO = "sleep the PC during a game, wake it, then run the tour";
export function coldStartWhy3508(why: string | undefined, part: "boot" | "power-on"): string | undefined {
  if (!why) return why;
  if (/no boot cue/i.test(why)) return part === "boot" ? "no cold start this session" : `no cold start (${COLD_START_DO})`;
  if (/fast startup/i.test(why)) return `fast startup, not a cold start (${COLD_START_DO}, or choose Restart)`;
  return why;
}

// ---- The SoulCalibur III freeze (15 Dec 20:59:55): nothing in the game's overlay once Exit Game is chosen ----
// After Exit Game, Core's in-game loop kept measuring, hooking and re-installing its sheet into the overlay's windows of the
// game that was closing (agent.log 20:59:56: "overlay opened (Steam menu) ... Core installed into ..."), and Steam then
// stopped answering. Whether that work is why is not proven (Steam's own logs of that minute are not in the evidence), but
// nothing Core does in those windows is needed once the user chose Exit Game: for EXIT_QUIET_MS after it, while the same
// game is still the running one, the in-game loop does nothing. The key is set by index.tsx's exitChosen.
export const EXIT_CHOSEN_KEY_3508 = Symbol.for("core.inGame.exitChosen3508");
export const EXIT_QUIET_MS = 20_000;
export function exitQuiet3508(seen: { exitAt?: number; exitApp?: number; now: number; app: number }): boolean {
  const at = Number(seen.exitAt);
  if (!Number.isFinite(at) || !(seen.app > 0)) return false;
  if (seen.exitApp !== undefined && seen.exitApp > 0 && seen.exitApp !== seen.app) return false;
  return seen.now >= at && seen.now - at < EXIT_QUIET_MS;
}
