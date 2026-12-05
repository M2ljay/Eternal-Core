// Eternal Core 3.4.10 (docs/eternal/CORE-UI.md, "Restart to finish (3.4.10)"; docs/eternal/WINDOWS-UPDATES.md): when a
// Windows update, a driver or AMD's graphics driver finishes and Windows needs a restart, Core asks in the middle of
// the screen, wherever the user is: Restart now, Tonight (update night's 5:00 restart) or Later. Vonn: "That should be a
// prompt in the middle of the screen after a driver update."
//
// The pure half: which finished job asks, when to wait, what the sentence says, how often to look. The dialog and the
// watcher are CoreRestartPrompt.tsx. One import (windowsUpdates.ts, self-contained) so tests load it alone.

import { fill, headline, type WuInstalledItem, type WuState } from "./windowsUpdates";

// The key of the last job the user answered (or that was settled on the Updates page), in Big Picture's localStorage:
// it survives a reload of Steam's interface, so a job asks once. A new job has a new key and asks again; after the PC
// restarts nothing needs a restart, so nothing asks.
export const RESTART_PROMPT_STORAGE_KEY = "core.restartPrompt.answered";
// How often the watcher reads the agent's state: while a job runs (so the prompt follows its end within seconds), while a
// finished job waits for a game to end, and otherwise (the Updates page has its own 2 s / 30 s polling).
export const RESTART_PROMPT_POLL = { busyMs: 4000, waitingMs: 5000, idleMs: 30000, offlineMs: 60000 } as const;

// The finished job that asks for a restart, as a key (undefined: nothing asks). A job asks when it ended needing one:
// the agent's "restart" stage, or a finished job (done, or failed after installing something) while Windows waits for a
// restart, or a graphics driver rollback that needs one. The agent's job.at (its end) names the job; an older agent
// without it falls back to the job's shape.
export function restartJobKey(state: WuState | undefined): string | undefined {
  if (!state || !state.restartNeeded) return undefined;
  const job = state.job, installed = job.installed ?? 0;
  const finished = job.stage === "restart"
    || ((job.stage === "done" || job.stage === "failed") && installed > 0)
    || (job.stage === "done" && job.step === "rollback-graphics");
  if (!finished) return undefined;
  return job.at ? `at:${job.at}` : `job:${job.stage}:${job.step ?? ""}:${job.kind ?? ""}:${installed}`;
}

export type RestartPromptDecision =
  | { show: true; key: string }
  | { show: false; key?: string; reason: "nothing" | "answered" | "chosen" | "game" };

// Whether to show the prompt now. "chosen": the restart was already chosen on the Updates page (Restart now waits for
// the game, or Tonight is set): the caller marks the job answered, never asks. "game": never during a game; the caller
// looks again when it ends.
export function restartPromptDecision(state: WuState | undefined, answered: string | undefined, gameRunning: boolean): RestartPromptDecision {
  const key = restartJobKey(state);
  if (!key || !state) return { show: false, reason: "nothing" };
  if (key === answered) return { show: false, key, reason: "answered" };
  if (state.restartChoice === "now" || state.tonight) return { show: false, key, reason: "chosen" };
  if (gameRunning || state.gameRunning) return { show: false, key, reason: "game" };
  return { show: true, key };
}

// The poll interval after a read.
export function restartPromptDelay(state: WuState | undefined, decision: RestartPromptDecision | undefined): number {
  if (!state) return RESTART_PROMPT_POLL.offlineMs;
  if (state.job.stage === "working" || state.job.stage === "paused" || state.checking) return RESTART_PROMPT_POLL.busyMs;
  if (decision && !decision.show && decision.reason === "game") return RESTART_PROMPT_POLL.waitingMs;
  return RESTART_PROMPT_POLL.idleMs;
}

// What a running job is installing, remembered while it runs (the agent names what went in once it ends; an older agent
// does not, and the list it checks after the job no longer holds the installed items).
export function rememberJobItem(state: WuState | undefined, remembered: WuInstalledItem[]): WuInstalledItem[] {
  const id = state?.job.current;
  const item = id ? state?.items.find(candidate => candidate.id === id) : undefined;
  if (!item) return remembered;
  const entry: WuInstalledItem = { kind: item.kind, category: item.category, title: item.title, month: item.month, provider: item.provider, version: item.version, source: item.source };
  return remembered.some(known => known.title === entry.title && known.kind === entry.kind) ? remembered : [...remembered, entry].slice(-8);
}

type Copy = { title: string; one: string; many: string; now: string; tonight: string; later: string; windows: string; graphics: string; driver: string; failed: string };

const copy: Record<string, Copy> = {
  en: { title: "Restart to finish", one: "Restart the PC to finish installing {what}.", many: "Restart the PC to finish installing {what} and {n} more.",
    now: "Restart now", tonight: "Tonight", later: "Later", windows: "Windows updates", graphics: "the graphics driver", driver: "a driver update", failed: "That didn't work. Try again." },
  it: { title: "Riavvia per completare", one: "Riavvia il PC per completare l'installazione di {what}.", many: "Riavvia il PC per completare l'installazione di {what} e di altri {n}.",
    now: "Riavvia ora", tonight: "Stanotte", later: "Più tardi", windows: "aggiornamenti di Windows", graphics: "driver grafico", driver: "un aggiornamento driver", failed: "Non ha funzionato. Riprova." },
  es: { title: "Reinicia para terminar", one: "Reinicia el PC para terminar de instalar {what}.", many: "Reinicia el PC para terminar de instalar {what} y {n} más.",
    now: "Reiniciar ahora", tonight: "Esta noche", later: "Más tarde", windows: "las actualizaciones de Windows", graphics: "el controlador gráfico", driver: "una actualización de controlador", failed: "No funcionó. Vuelve a intentarlo." },
  fr: { title: "Redémarrer pour terminer", one: "Redémarre le PC pour terminer l'installation de {what}.", many: "Redémarre le PC pour terminer l'installation de {what} et de {n} autres.",
    now: "Redémarrer maintenant", tonight: "Cette nuit", later: "Plus tard", windows: "mises à jour de Windows", graphics: "pilote graphique", driver: "une mise à jour de pilote", failed: "Ça n'a pas marché. Réessaie." },
  de: { title: "Zum Abschließen neu starten", one: "Starte den PC neu, um die Installation von {what} abzuschließen.", many: "Starte den PC neu, um die Installation von {what} und {n} weiteren abzuschließen.",
    now: "Jetzt neu starten", tonight: "Heute Nacht", later: "Später", windows: "Windows-Updates", graphics: "Grafiktreiber", driver: "einem Treiberupdate", failed: "Das hat nicht geklappt. Versuche es erneut." },
  pt: { title: "Reinicie para concluir", one: "Reinicie o PC para concluir a instalação de {what}.", many: "Reinicie o PC para concluir a instalação de {what} e mais {n}.",
    now: "Reiniciar agora", tonight: "Esta noite", later: "Mais tarde", windows: "atualizações do Windows", graphics: "driver gráfico", driver: "uma atualização de driver", failed: "Não funcionou. Tente de novo." },
  uk: { title: "Перезапустіть, щоб завершити", one: "Перезапустіть ПК, щоб завершити встановлення: {what}.", many: "Перезапустіть ПК, щоб завершити встановлення: {what} та ще {n}.",
    now: "Перезапустити зараз", tonight: "Уночі", later: "Пізніше", windows: "оновлення Windows", graphics: "графічний драйвер", driver: "оновлення драйвера", failed: "Не вдалося. Спробуйте ще раз." },
  ru: { title: "Перезапустите, чтобы завершить", one: "Перезапустите ПК, чтобы завершить установку: {what}.", many: "Перезапустите ПК, чтобы завершить установку: {what} и ещё {n}.",
    now: "Перезапустить сейчас", tonight: "Ночью", later: "Позже", windows: "обновления Windows", graphics: "графический драйвер", driver: "обновление драйвера", failed: "Не получилось. Попробуйте снова." },
  zh: { title: "重新启动以完成", one: "重新启动电脑以完成安装：{what}。", many: "重新启动电脑以完成安装：{what} 和另外 {n} 项。",
    now: "立即重新启动", tonight: "今晚", later: "稍后", windows: "Windows 更新", graphics: "显卡驱动程序", driver: "驱动程序更新", failed: "没有成功。请重试。" },
  ja: { title: "再起動して完了", one: "PC を再起動すると {what} のインストールが完了します。", many: "PC を再起動すると {what} とほか {n} 件のインストールが完了します。",
    now: "今すぐ再起動", tonight: "今夜", later: "後で", windows: "Windows の更新プログラム", graphics: "グラフィックスドライバー", driver: "ドライバーの更新", failed: "うまくいきませんでした。もう一度お試しください。" },
  ko: { title: "다시 시작하여 완료", one: "PC를 다시 시작하면 {what} 설치가 완료됩니다.", many: "PC를 다시 시작하면 {what} 외 {n}개의 설치가 완료됩니다.",
    now: "지금 다시 시작", tonight: "오늘 밤", later: "나중에", windows: "Windows 업데이트", graphics: "그래픽 드라이버", driver: "드라이버 업데이트", failed: "실패했습니다. 다시 시도하세요." },
  hi: { title: "पूरा करने के लिए रीस्टार्ट करें", one: "{what} का इंस्टॉलेशन पूरा करने के लिए PC रीस्टार्ट करें।", many: "{what} और {n} अन्य का इंस्टॉलेशन पूरा करने के लिए PC रीस्टार्ट करें।",
    now: "अभी रीस्टार्ट करें", tonight: "आज रात", later: "बाद में", windows: "Windows अपडेट", graphics: "ग्राफ़िक्स ड्राइवर", driver: "ड्राइवर अपडेट", failed: "यह नहीं हुआ। फिर कोशिश करें।" },
};
export const restartPromptLanguages = Object.keys(copy);

export function restartPromptCopy(locale: string): Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return copy[language === "ua" ? "uk" : language] ?? copy.en;
}

// One item by name: AMD's product name, else the Updates page's headline with its detail in brackets
// ("Graphics driver (NVIDIA 32.0.15.6614)", "Windows security update (November 2026)").
function itemName(item: WuInstalledItem, locale: string): string {
  const name = headline(item, locale);
  const [base, ...detail] = name.split(" · ");
  return detail.length ? `${base} (${detail.join(" · ")})` : base;
}

// The prompt's words: the title, one sentence naming what was installed, the three buttons.
export function restartPromptText(state: WuState, locale: string, remembered: WuInstalledItem[] = []): { title: string; body: string; now: string; tonight: string; later: string; failed: string } {
  const text = restartPromptCopy(locale);
  const items = state.job.installedItems?.length ? state.job.installedItems : remembered;
  const kind = state.job.step === "rollback-graphics" || state.job.step === "install-amd" || state.job.kind === "graphicsdriver" ? "graphics" : state.job.kind === "driver" ? "driver" : "windows";
  const what = items.length ? itemName(items[0], locale) : text[kind];
  const more = Math.max(items.length, state.job.installed ?? 0) - 1;
  const body = items.length && more > 0 ? fill(text.many, { what, n: more }) : fill(text.one, { what });
  return { title: text.title, body, now: text.now, tonight: text.tonight, later: text.later, failed: text.failed };
}
