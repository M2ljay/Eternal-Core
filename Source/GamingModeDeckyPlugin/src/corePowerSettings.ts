// Eternal Core 3.5 (3.4.9 tour 56: Settings > Power was one Sleep / Restart / Shut down bar over an empty page, the same
// three buttons as the Steam menu's Power and Quick Access): Power is the place for how the PC sleeps and wakes.
// - Sleep animation (new, on by default): Core's sleep sequence before Steam's suspend (coreSleepPlayer.ts). Stored as
//   localStorage["core.ui.sleep-sequence"] = "on" | "off"; anything but "off" is on.
// - Sleep after streaming (moved here from Home Assistant; AutomationsSection part "power").
// - Update night: when Windows restarts for its updates (fixed by the agent, UpdateNight.RestartHour), and the offer card.
// - TV power: set on the PC (the desktop app's LG webOS card); the line says where.
// Self-contained: tests/core35.test.mjs.

export const SLEEP_SEQUENCE_KEY = "core.ui.sleep-sequence";
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;
const defaultStore = (): Store => { try { return (globalThis as any).localStorage; } catch { return undefined; } };

export function createSleepSequenceSetting(store: () => Store = defaultStore) {
  const listeners = new Set<() => void>();
  return {
    get(): boolean { try { return store()?.getItem(SLEEP_SEQUENCE_KEY) !== "off"; } catch { return true; } },
    set(on: boolean): void {
      try { store()?.setItem(SLEEP_SEQUENCE_KEY, on ? "on" : "off"); } catch { /* This session only. */ }
      listeners.forEach(listener => { try { listener(); } catch { /* Next. */ } });
    },
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export const sleepSequenceSetting = createSleepSequenceSetting();

// The hour the agent restarts Windows on update night (GamingMode.Services/UpdateNight.cs RestartHour).
export const UPDATE_NIGHT_HOUR = 5;

export type PowerWords = { sleepAnim: string; sleepAnimHint: string; nightTitle: string; nightLine: string; tvTitle: string; tvLine: string };
const WORDS: Record<string, PowerWords> = {
  en: { sleepAnim: "Sleep animation", sleepAnimHint: "Core's short sequence before the PC sleeps. Off: the PC sleeps at once.",
    nightTitle: "Update night", nightLine: "When Windows has updates waiting, Core offers to restart at {time}. It never restarts during a game.",
    tvTitle: "TV power", tvLine: "Turning the TV on with Core and off when Core sleeps is set on the PC: Core > Gaming Mode > LG webOS." },
  it: { sleepAnim: "Animazione di sospensione", sleepAnimHint: "La breve sequenza di Core prima che il PC vada in sospensione. Spenta: il PC si sospende subito.",
    nightTitle: "Notte degli aggiornamenti", nightLine: "Quando Windows ha aggiornamenti in attesa, Core propone di riavviare alle {time}. Non riavvia mai durante un gioco.",
    tvTitle: "Accensione della TV", tvLine: "Accendere la TV con Core e spegnerla quando Core si sospende si imposta sul PC: Core > Gaming Mode > LG webOS." },
  es: { sleepAnim: "Animación de suspensión", sleepAnimHint: "La breve secuencia de Core antes de que el PC se suspenda. Desactivada: el PC se suspende al momento.",
    nightTitle: "Noche de actualizaciones", nightLine: "Cuando Windows tiene actualizaciones pendientes, Core ofrece reiniciar a las {time}. Nunca reinicia durante un juego.",
    tvTitle: "Encendido de la TV", tvLine: "Encender la TV con Core y apagarla cuando Core se suspende se configura en el PC: Core > Gaming Mode > LG webOS." },
  fr: { sleepAnim: "Animation de mise en veille", sleepAnimHint: "La courte séquence de Core avant la mise en veille du PC. Désactivée : le PC se met en veille aussitôt.",
    nightTitle: "Nuit des mises à jour", nightLine: "Quand Windows a des mises à jour en attente, Core propose de redémarrer à {time}. Jamais pendant un jeu.",
    tvTitle: "Alimentation de la TV", tvLine: "Allumer la TV avec Core et l'éteindre quand Core se met en veille se règle sur le PC : Core > Gaming Mode > LG webOS." },
  de: { sleepAnim: "Standby-Animation", sleepAnimHint: "Cores kurze Sequenz, bevor der PC in den Standby geht. Aus: Der PC geht sofort in den Standby.",
    nightTitle: "Update-Nacht", nightLine: "Wenn Windows Updates bereithält, bietet Core einen Neustart um {time} an. Nie während eines Spiels.",
    tvTitle: "TV-Strom", tvLine: "Den Fernseher mit Core ein- und beim Standby ausschalten stellst du am PC ein: Core > Gaming Mode > LG webOS." },
  pt: { sleepAnim: "Animação de suspensão", sleepAnimHint: "A curta sequência do Core antes de o PC suspender. Desligada: o PC suspende de imediato.",
    nightTitle: "Noite de atualizações", nightLine: "Quando o Windows tem atualizações pendentes, o Core oferece reiniciar às {time}. Nunca reinicia durante um jogo.",
    tvTitle: "Energia da TV", tvLine: "Ligar a TV com o Core e desligá-la quando o Core suspende configura-se no PC: Core > Gaming Mode > LG webOS." },
  uk: { sleepAnim: "Анімація сну", sleepAnimHint: "Коротка послідовність Core перед сном ПК. Вимкнено: ПК засинає одразу.",
    nightTitle: "Ніч оновлень", nightLine: "Коли Windows має оновлення, Core пропонує перезапуск о {time}. Ніколи під час гри.",
    tvTitle: "Живлення ТВ", tvLine: "Увімкнення ТВ разом із Core і вимкнення, коли Core засинає, налаштовується на ПК: Core > Gaming Mode > LG webOS." },
  ru: { sleepAnim: "Анимация сна", sleepAnimHint: "Короткая последовательность Core перед сном ПК. Выключено: ПК засыпает сразу.",
    nightTitle: "Ночь обновлений", nightLine: "Когда у Windows есть обновления, Core предлагает перезагрузку в {time}. Никогда во время игры.",
    tvTitle: "Питание ТВ", tvLine: "Включение ТВ вместе с Core и выключение, когда Core засыпает, настраивается на ПК: Core > Gaming Mode > LG webOS." },
  zh: { sleepAnim: "睡眠动画", sleepAnimHint: "电脑睡眠前 Core 的简短动画。关闭：电脑立即睡眠。",
    nightTitle: "更新之夜", nightLine: "Windows 有待安装的更新时，Core 会提议在 {time} 重启。游戏中绝不重启。",
    tvTitle: "电视电源", tvLine: "随 Core 打开电视、Core 睡眠时关闭电视，请在电脑上设置：Core > Gaming Mode > LG webOS。" },
  ja: { sleepAnim: "スリープアニメーション", sleepAnimHint: "PC がスリープする前の Core の短い演出。オフ：すぐにスリープします。",
    nightTitle: "アップデートの夜", nightLine: "Windows に更新があると、Core は {time} の再起動を提案します。ゲーム中は再起動しません。",
    tvTitle: "テレビの電源", tvLine: "Core と一緒にテレビをオンにし、スリープ時にオフにする設定は PC で行います：Core > Gaming Mode > LG webOS。" },
  ko: { sleepAnim: "절전 애니메이션", sleepAnimHint: "PC가 절전되기 전 Core의 짧은 연출. 끄면 바로 절전됩니다.",
    nightTitle: "업데이트의 밤", nightLine: "Windows에 대기 중인 업데이트가 있으면 Core가 {time}에 다시 시작을 제안합니다. 게임 중에는 다시 시작하지 않습니다.",
    tvTitle: "TV 전원", tvLine: "Core와 함께 TV를 켜고 Core가 절전될 때 끄는 설정은 PC에서 합니다: Core > Gaming Mode > LG webOS." },
  hi: { sleepAnim: "स्लीप एनिमेशन", sleepAnimHint: "PC के स्लीप होने से पहले Core का छोटा क्रम। बंद: PC तुरंत स्लीप होता है।",
    nightTitle: "अपडेट की रात", nightLine: "Windows के अपडेट इंतज़ार में हों तो Core {time} बजे रीस्टार्ट का सुझाव देता है। गेम के दौरान कभी नहीं।",
    tvTitle: "TV पावर", tvLine: "Core के साथ TV चालू करना और Core के स्लीप होने पर बंद करना PC पर सेट होता है: Core > Gaming Mode > LG webOS।" },
};
export const POWER_LANGUAGES = Object.keys(WORDS);
export function powerWords(locale: string): PowerWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// The update-night hour in the reader's clock ("5:00 AM", "05:00").
export function updateNightTime(locale: string, hour = UPDATE_NIGHT_HOUR): string {
  const when = new Date(2000, 0, 1, hour, 0, 0, 0);
  try { return when.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" }); } catch { return `${hour}:00`; }
}
