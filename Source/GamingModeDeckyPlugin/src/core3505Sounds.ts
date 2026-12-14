// Eternal Core 3.5.5 (Mark V wave 2, docs/eternal/CORE-UI.md "3.5.5 UI sounds"): Core's own UI sound set, the pure half.
// Synthesised here, sample by sample, like the toast chimes (coreChimes.ts) and the boot cues (coreBootSound.ts): no audio
// file ships or is downloaded. Same family as the chimes: sine and triangle partials on the chimes' notes (E6, B6, B5,
// G5, D6), a short linear rise and an exponential fall, quiet by design (no cue peaks above UI_PEAK_MAX, under the chimes'
// 0.07). Navigation cues are shorter than NAV_MAX_MS.
//
// Coexistence with Steam (the runtime, core3505SoundsRuntime.ts): Core replaces Steam's navigation sounds one by one.
// Steam's Big Picture plays its UI sounds through one playback manager (GamepadUIAudio, by URL under /sounds/); while
// Core's set is active a navigation URL (steamSoundCue) is not played by Steam and Core's cue for it plays instead, so the
// two never sound together. Every other Steam sound (toasts, messages, achievements, launch, volume, typing, a custom
// sound pack under /sounds_custom/) is Steam's as before. Steam's own enable_ui_sounds switch is never written.
//
// Self-contained (no imports): tests/core3505-sounds.test.mjs loads it alone.

export type UiCue = "focus" | "select" | "back" | "toggleOn" | "toggleOff" | "page" | "qamOpen" | "qamClose" | "error" | "wake";
export const UI_CUES: readonly UiCue[] = ["focus", "select", "back", "toggleOn", "toggleOff", "page", "qamOpen", "qamClose", "error", "wake"];
// The cues that answer a move through the UI (each under NAV_MAX_MS); "wake" is the one accent.
export const NAV_CUES: readonly UiCue[] = ["focus", "select", "back", "toggleOn", "toggleOff", "page", "qamOpen", "qamClose", "error"];
export const NAV_MAX_MS = 120;
export const UI_PEAK_MAX = 0.05;

// One partial: starts at `at` s, glides from f0 to f1 (exponential) over its life, rises linearly over `rise` s to `peak`,
// then falls exponentially to silence at `end` s after its start.
export type UiPartial = { at: number; f0: number; f1?: number; type: "sine" | "triangle"; peak: number; rise: number; end: number };
const p = (at: number, f0: number, type: UiPartial["type"], peak: number, rise: number, end: number, f1?: number): UiPartial => ({ at, f0, f1, type, peak, rise, end });

// The chimes' notes (coreChimes.ts): E6 1318.51, B6 1975.53, B5 987.77; the toggles a fifth G5-D6; the boot's ignite
// chord D4 A4 F#5 (coreBootSound.ts) for the wake accent.
export const UI_SOUNDS: Readonly<Record<UiCue, readonly UiPartial[]>> = Object.freeze({
  // A soft glass tick: E6 with a faint B6 above it, 45 ms.
  focus: Object.freeze([p(0, 1318.51, "sine", 0.018, 0.002, 0.045), p(0, 1975.53, "sine", 0.005, 0.002, 0.03)]),
  // B5 then E6, rising, 95 ms: the system chime's interval, faster and lower.
  select: Object.freeze([p(0, 987.77, "sine", 0.026, 0.003, 0.06), p(0.035, 1318.51, "sine", 0.03, 0.003, 0.06), p(0.035, 2637.02, "sine", 0.004, 0.003, 0.04)]),
  // E6 then B5, falling, 90 ms, a touch quieter.
  back: Object.freeze([p(0, 1318.51, "sine", 0.024, 0.003, 0.055), p(0.035, 987.77, "sine", 0.022, 0.003, 0.055)]),
  // G5 then D6, rising fifth, 85 ms.
  toggleOn: Object.freeze([p(0, 783.99, "sine", 0.022, 0.003, 0.05), p(0.03, 1174.66, "sine", 0.028, 0.003, 0.055), p(0.03, 2349.32, "sine", 0.004, 0.003, 0.035)]),
  // D6 then G5, falling fifth, 85 ms, quieter.
  toggleOff: Object.freeze([p(0, 1174.66, "sine", 0.022, 0.003, 0.05), p(0.03, 783.99, "sine", 0.02, 0.003, 0.055)]),
  // A page opens: B5 in triangle with E6 shimmer, a short upward glide, 110 ms.
  page: Object.freeze([p(0, 987.77, "triangle", 0.018, 0.006, 0.11, 1046.5), p(0.02, 1318.51, "sine", 0.016, 0.006, 0.09)]),
  // Quick Access (or the Steam menu) slides in: a glide A5 to E6, 110 ms.
  qamOpen: Object.freeze([p(0, 880.0, "sine", 0.02, 0.01, 0.11, 1318.51), p(0, 1760.0, "sine", 0.004, 0.01, 0.08, 2637.02)]),
  // It slides out: E6 down to A5, 100 ms, quieter.
  qamClose: Object.freeze([p(0, 1318.51, "sine", 0.018, 0.006, 0.1, 880.0)]),
  // Gentle refusal (the end of a list, an action that cannot run): two soft low triangle thuds, A3, 115 ms.
  error: Object.freeze([p(0, 220.0, "triangle", 0.04, 0.004, 0.05), p(0.06, 207.65, "triangle", 0.032, 0.004, 0.055)]),
  // The wake accent: the boot's ignite chord, quieter and shorter (0.6 s).
  wake: Object.freeze([p(0, 293.66, "sine", 0.03, 0.02, 0.6), p(0.035, 440.0, "triangle", 0.024, 0.02, 0.55), p(0.07, 739.99, "triangle", 0.012, 0.02, 0.5)]),
});

export function cueDurationMs(cue: UiCue): number {
  return Math.round(Math.max(...UI_SOUNDS[cue].map(part => part.at + part.end)) * 1000);
}

// The cue rendered to mono samples at `rate` (Hz), so the runtime fills one AudioBuffer per cue, once, and plays it with
// no oscillator graph. Pure and deterministic.
export function renderCue(cue: UiCue, rate = 48000): Float32Array {
  const parts = UI_SOUNDS[cue] ?? [];
  const length = Math.max(1, Math.ceil((cueDurationMs(cue) / 1000 + 0.004) * rate));
  const out = new Float32Array(length);
  for (const part of parts) {
    const start = Math.floor(part.at * rate), frames = Math.ceil(part.end * rate);
    const rise = Math.max(1, Math.floor(part.rise * rate));
    const floor = 0.0001 / part.peak;
    let phase = 0;
    for (let i = 0; i < frames && start + i < length; i++) {
      const life = i / frames;
      const freq = part.f1 === undefined ? part.f0 : part.f0 * Math.pow(part.f1 / part.f0, life);
      phase += (2 * Math.PI * freq) / rate;
      const wave = part.type === "sine" ? Math.sin(phase) : (2 / Math.PI) * Math.asin(Math.sin(phase));
      const env = i < rise ? (i / rise) * part.peak : part.peak * Math.pow(floor, (i - rise) / Math.max(1, frames - rise));
      // The last 2 ms fade to zero so no partial ends on a click.
      const tail = Math.min(1, (frames - i) / Math.max(1, Math.floor(0.002 * rate)));
      out[start + i] += wave * env * tail;
    }
  }
  return out;
}

export function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
}

// ---- Steam's own navigation sounds ----
// The cue that replaces one of Steam's UI sounds, by its file name (Steam Big Picture's steamui/sounds/deck_ui_*.wav);
// undefined: the sound stays Steam's. Only Steam's own files (/sounds/); a custom sound pack (/sounds_custom/) is the
// user's choice and is never replaced.
const STEAM_CUES: ReadonlyArray<[RegExp, UiCue]> = [
  [/navigation|slider_(up|down)/, "focus"],
  [/default_activation|activation/, "select"],
  [/switch_toggle_on|toggle_on/, "toggleOn"],
  [/switch_toggle_off|toggle_off/, "toggleOff"],
  [/hide_modal|out_of_game_detail/, "back"],
  [/show_modal|into_game_detail|tab_transition/, "page"],
  [/side_menu_fly_in|fly_in/, "qamOpen"],
  [/side_menu_fly_out|fly_out/, "qamClose"],
  [/bumper_end/, "error"],
];
export function steamSoundCue(url: unknown): UiCue | undefined {
  const text = String(url ?? "");
  if (!text) return undefined;
  let path = text;
  try { path = new URL(text, "https://steamloopback.host/").pathname; } catch { path = text; }
  if (!/(^|\/)sounds\//.test(path) || /(^|\/)sounds_custom\//.test(path)) return undefined;
  const name = (path.split("/").pop() ?? "").toLowerCase().replace(/\.(wav|ogg|mp3|m4a|flac)$/, "");
  if (!name.startsWith("deck_ui_")) return undefined;
  for (const [pattern, cue] of STEAM_CUES) if (pattern.test(name)) return cue;
  return undefined;
}

// ---- Settings ----
// localStorage["core.ui.sounds.v1"] (Steam's): JSON. Master on, navigation sounds on, volume 60 %, haptic tick off, in
// the game overlay off.
export const UI_SOUNDS_KEY = "core.ui.sounds.v1";
export type UiSoundSettings = { on: boolean; volume: number; navigation: boolean; haptic: boolean; overlay: boolean };
export const UI_SOUND_DEFAULTS: Readonly<UiSoundSettings> = Object.freeze({ on: true, volume: 60, navigation: true, haptic: false, overlay: false });
export function normalizeUiSoundSettings(value: unknown): UiSoundSettings {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const volume = Number(source.volume);
  return {
    on: source.on !== false,
    volume: Number.isFinite(volume) ? Math.max(0, Math.min(100, Math.round(volume / 5) * 5)) : UI_SOUND_DEFAULTS.volume,
    navigation: source.navigation !== false,
    haptic: source.haptic === true,
    overlay: source.overlay === true,
  };
}
type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;
const defaultStore = (): Store => { try { return (globalThis as any).localStorage; } catch { return undefined; } };
export type UiSoundSetting = { get(): UiSoundSettings; set(change: Partial<UiSoundSettings>): void; subscribe(listener: () => void): () => void };
export function createUiSoundSetting(store: () => Store = defaultStore): UiSoundSetting {
  const listeners = new Set<() => void>();
  const read = (): UiSoundSettings => { try { return normalizeUiSoundSettings(JSON.parse(store()?.getItem(UI_SOUNDS_KEY) ?? "{}")); } catch { return { ...UI_SOUND_DEFAULTS }; } };
  let value = read();
  return {
    get: () => value,
    set(change) {
      value = normalizeUiSoundSettings({ ...value, ...change });
      try { store()?.setItem(UI_SOUNDS_KEY, JSON.stringify(value)); } catch { /* This session only. */ }
      for (const listener of [...listeners]) { try { listener(); } catch { /* The others still hear it. */ } }
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export const uiSoundSetting: UiSoundSetting = createUiSoundSetting();

// ---- When Core's set speaks ----
// `replace`: Steam's navigation sound is not played (Core owns it); `play`: Core's cue plays. Replace without play is
// silence on purpose (Do Not Disturb, the focus limit): never Steam's sound then, or the two systems would alternate.
export type SoundContext = { settings: UiSoundSettings; coreUi: boolean; gameRunning: boolean; dnd: boolean };
export function soundDecision(cue: UiCue | undefined, context: SoundContext): { replace: boolean; play: boolean } {
  const { settings, coreUi, gameRunning, dnd } = context;
  if (!cue || !coreUi || !settings.on) return { replace: false, play: false };
  // Over a running game Core stays out unless the user opted in to the overlay: Steam's own sounds as Steam plays them.
  if (gameRunning && !settings.overlay) return { replace: false, play: false };
  const navigation = cue !== "wake";
  if (navigation && !settings.navigation) return { replace: false, play: false };
  return { replace: true, play: !dnd && settings.volume > 0 };
}

// Holding a direction makes Steam repeat its navigation sound; Core's tick must not buzz. At most one focus tick every
// FOCUS_MIN_MS; inside a held run (ticks closer than FOCUS_RUN_MS) every tick is quieter and at most one per
// FOCUS_RUN_GAP_MS.
export const FOCUS_MIN_MS = 45;
export const FOCUS_RUN_MS = 160;
export const FOCUS_RUN_GAP_MS = 110;
export type FocusGate = { last: number; run: number };
export function focusGate(state: FocusGate, now: number): { play: boolean; gain: number; state: FocusGate } {
  const since = now - state.last;
  if (since < FOCUS_MIN_MS) return { play: false, gain: 0, state };
  const run = since < FOCUS_RUN_MS ? state.run + 1 : 0;
  if (run >= 2 && since < FOCUS_RUN_GAP_MS) return { play: false, gain: 0, state: { last: state.last, run } };
  return { play: true, gain: run >= 2 ? 0.6 : 1, state: { last: now, run } };
}

// The haptic tick: one light pulse on a focus move or a toggle, at most one per HAPTIC_MIN_MS. Off by default; not while
// Core's older Navigation haptics (Quick Access > Controller) already pulses every move.
export const HAPTIC_MIN_MS = 80;
export const HAPTIC_CUES: readonly UiCue[] = ["focus", "toggleOn", "toggleOff"];
export function hapticDue(cue: UiCue, settings: UiSoundSettings, navigationHaptics: boolean, last: number, now: number): boolean {
  return settings.haptic && !navigationHaptics && HAPTIC_CUES.includes(cue) && now - last >= HAPTIC_MIN_MS;
}

// ---- Words (Core's 12 languages) ----
export type UiSoundWords = {
  title: string; on: string; onHint: string; volume: string; navigation: string; navigationHint: string;
  haptic: string; hapticHint: string; overlay: string; overlayHint: string; samples: string; samplesHint: string;
};
const WORDS: Record<string, UiSoundWords> = {
  en: { title: "UI sounds", on: "UI sounds", onHint: "Core's own sounds as you move around. They replace Steam's navigation sounds, never play over them.",
    volume: "Volume", navigation: "Navigation sounds", navigationHint: "A soft tick when the focus moves, and the sounds for select, back and switches.",
    haptic: "Haptic tick", hapticHint: "A light pulse on the controller when the focus moves or a switch changes.",
    overlay: "In games", overlayHint: "Also in the menus over a running game. Off: no Core sounds while a game runs.",
    samples: "Play samples", samplesHint: "Plays every sound once: move, select, back, switches, pages, Quick Access, a refusal and the wake accent." },
  it: { title: "Suoni dell'interfaccia", on: "Suoni dell'interfaccia", onHint: "I suoni di Core mentre ti muovi. Sostituiscono quelli di navigazione di Steam, senza mai sovrapporsi.",
    volume: "Volume", navigation: "Suoni di navigazione", navigationHint: "Un tic leggero quando il focus si sposta, e i suoni per seleziona, indietro e interruttori.",
    haptic: "Vibrazione al tic", hapticHint: "Un leggero impulso del controller quando il focus si sposta o un interruttore cambia.",
    overlay: "Nei giochi", overlayHint: "Anche nei menu sopra un gioco in corso. Disattivato: nessun suono di Core durante il gioco.",
    samples: "Ascolta i suoni", samplesHint: "Riproduce ogni suono una volta: spostamento, seleziona, indietro, interruttori, pagine, Accesso rapido, un rifiuto e il risveglio." },
  es: { title: "Sonidos de la interfaz", on: "Sonidos de la interfaz", onHint: "Los sonidos de Core al moverte. Sustituyen a los de navegación de Steam, nunca suenan encima.",
    volume: "Volumen", navigation: "Sonidos de navegación", navigationHint: "Un tic suave al mover el foco, y los sonidos de seleccionar, volver e interruptores.",
    haptic: "Vibración al tic", hapticHint: "Un pulso ligero en el mando cuando el foco se mueve o cambia un interruptor.",
    overlay: "En juegos", overlayHint: "También en los menús sobre un juego en curso. Desactivado: ningún sonido de Core durante el juego.",
    samples: "Escuchar sonidos", samplesHint: "Reproduce cada sonido una vez: mover, seleccionar, volver, interruptores, páginas, Acceso rápido, un rechazo y el despertar." },
  fr: { title: "Sons de l'interface", on: "Sons de l'interface", onHint: "Les sons de Core quand vous naviguez. Ils remplacent ceux de Steam, sans jamais s'y superposer.",
    volume: "Volume", navigation: "Sons de navigation", navigationHint: "Un léger tic quand le focus se déplace, et les sons pour valider, retour et interrupteurs.",
    haptic: "Vibration au tic", hapticHint: "Une légère impulsion de la manette quand le focus se déplace ou qu'un interrupteur change.",
    overlay: "En jeu", overlayHint: "Aussi dans les menus par-dessus un jeu en cours. Désactivé : aucun son de Core pendant le jeu.",
    samples: "Écouter les sons", samplesHint: "Joue chaque son une fois : déplacement, valider, retour, interrupteurs, pages, Accès rapide, un refus et le réveil." },
  de: { title: "Bedienklänge", on: "Bedienklänge", onHint: "Cores eigene Klänge beim Navigieren. Sie ersetzen Steams Navigationsklänge und spielen nie darüber.",
    volume: "Lautstärke", navigation: "Navigationsklänge", navigationHint: "Ein leises Ticken, wenn der Fokus wandert, und die Klänge für Auswählen, Zurück und Schalter.",
    haptic: "Haptisches Ticken", hapticHint: "Ein leichter Impuls am Controller, wenn der Fokus wandert oder ein Schalter umspringt.",
    overlay: "In Spielen", overlayHint: "Auch in den Menüs über einem laufenden Spiel. Aus: keine Core-Klänge, während ein Spiel läuft.",
    samples: "Klänge anhören", samplesHint: "Spielt jeden Klang einmal: Bewegen, Auswählen, Zurück, Schalter, Seiten, Schnellzugriff, eine Ablehnung und das Aufwachen." },
  pt: { title: "Sons da interface", on: "Sons da interface", onHint: "Os sons do Core enquanto navega. Substituem os sons de navegação do Steam, nunca tocam por cima.",
    volume: "Volume", navigation: "Sons de navegação", navigationHint: "Um tique suave quando o foco se move, e os sons de selecionar, voltar e interruptores.",
    haptic: "Vibração no tique", hapticHint: "Um impulso leve no comando quando o foco se move ou um interruptor muda.",
    overlay: "Nos jogos", overlayHint: "Também nos menus sobre um jogo a decorrer. Desligado: nenhum som do Core durante o jogo.",
    samples: "Ouvir os sons", samplesHint: "Toca cada som uma vez: mover, selecionar, voltar, interruptores, páginas, Acesso rápido, uma recusa e o despertar." },
  uk: { title: "Звуки інтерфейсу", on: "Звуки інтерфейсу", onHint: "Власні звуки Core під час навігації. Вони замінюють звуки навігації Steam і ніколи не грають поверх них.",
    volume: "Гучність", navigation: "Звуки навігації", navigationHint: "Тихий клац, коли фокус рухається, і звуки вибору, назад і перемикачів.",
    haptic: "Вібрація при клацанні", hapticHint: "Легкий імпульс контролера, коли фокус рухається або змінюється перемикач.",
    overlay: "В іграх", overlayHint: "Також у меню поверх запущеної гри. Вимкнено: жодних звуків Core під час гри.",
    samples: "Прослухати звуки", samplesHint: "Відтворює кожен звук один раз: рух, вибір, назад, перемикачі, сторінки, Швидкий доступ, відмову і пробудження." },
  ru: { title: "Звуки интерфейса", on: "Звуки интерфейса", onHint: "Собственные звуки Core при навигации. Они заменяют звуки навигации Steam и никогда не звучат поверх них.",
    volume: "Громкость", navigation: "Звуки навигации", navigationHint: "Тихий щелчок, когда фокус перемещается, и звуки выбора, назад и переключателей.",
    haptic: "Вибрация при щелчке", hapticHint: "Лёгкий импульс контроллера, когда фокус перемещается или меняется переключатель.",
    overlay: "В играх", overlayHint: "Также в меню поверх запущенной игры. Выключено: никаких звуков Core во время игры.",
    samples: "Прослушать звуки", samplesHint: "Проигрывает каждый звук один раз: перемещение, выбор, назад, переключатели, страницы, Быстрый доступ, отказ и пробуждение." },
  zh: { title: "界面声音", on: "界面声音", onHint: "浏览时 Core 自己的声音。它们替换 Steam 的导航声音，绝不叠加播放。",
    volume: "音量", navigation: "导航声音", navigationHint: "焦点移动时轻轻一响，以及选择、返回和开关的声音。",
    haptic: "触感反馈", hapticHint: "焦点移动或开关切换时，手柄轻轻一震。",
    overlay: "游戏中", overlayHint: "在运行中的游戏上方的菜单里也播放。关闭：游戏运行时没有 Core 的声音。",
    samples: "试听声音", samplesHint: "每个声音播放一次：移动、选择、返回、开关、页面、快速访问、拒绝和唤醒。" },
  ja: { title: "UI サウンド", on: "UI サウンド", onHint: "操作中に鳴る Core のサウンド。Steam のナビゲーション音と置き換わり、重ねて鳴ることはありません。",
    volume: "音量", navigation: "ナビゲーション音", navigationHint: "フォーカスの移動時の小さなティック音と、決定・戻る・スイッチの音。",
    haptic: "触覚ティック", hapticHint: "フォーカスが動いたりスイッチが切り替わったりするとコントローラーが軽く振動します。",
    overlay: "ゲーム中", overlayHint: "実行中のゲームの上のメニューでも鳴らします。オフ：ゲーム中は Core の音を鳴らしません。",
    samples: "サウンドを試聴", samplesHint: "移動、決定、戻る、スイッチ、ページ、クイックアクセス、拒否、ウェイクの各音を一度ずつ再生します。" },
  ko: { title: "UI 사운드", on: "UI 사운드", onHint: "이동할 때 나는 Core 고유의 소리. Steam의 탐색 소리를 대신하며 겹쳐 재생되지 않습니다.",
    volume: "음량", navigation: "탐색 소리", navigationHint: "포커스가 움직일 때의 부드러운 틱, 그리고 선택, 뒤로, 스위치 소리.",
    haptic: "햅틱 틱", hapticHint: "포커스가 움직이거나 스위치가 바뀔 때 컨트롤러가 가볍게 진동합니다.",
    overlay: "게임 중", overlayHint: "실행 중인 게임 위의 메뉴에서도 재생합니다. 끔: 게임 중에는 Core 소리가 없습니다.",
    samples: "소리 들어보기", samplesHint: "이동, 선택, 뒤로, 스위치, 페이지, 빠른 액세스, 거절, 깨우기 소리를 한 번씩 재생합니다." },
  hi: { title: "इंटरफ़ेस ध्वनियाँ", on: "इंटरफ़ेस ध्वनियाँ", onHint: "चलते समय Core की अपनी ध्वनियाँ। ये Steam की नेविगेशन ध्वनियों की जगह लेती हैं, उनके ऊपर कभी नहीं बजतीं।",
    volume: "आवाज़", navigation: "नेविगेशन ध्वनियाँ", navigationHint: "फ़ोकस हिलने पर हल्की टिक, और चुनने, वापस जाने और स्विच की ध्वनियाँ।",
    haptic: "हैप्टिक टिक", hapticHint: "फ़ोकस हिलने या स्विच बदलने पर कंट्रोलर में हल्का कंपन।",
    overlay: "गेम में", overlayHint: "चल रहे गेम के ऊपर के मेनू में भी। बंद: गेम चलते समय Core की कोई ध्वनि नहीं।",
    samples: "ध्वनियाँ सुनें", samplesHint: "हर ध्वनि एक बार बजाता है: हिलना, चुनना, वापस, स्विच, पेज, क्विक एक्सेस, अस्वीकार और जागना।" },
};
export const UI_SOUND_LANGUAGES = Object.keys(WORDS);
export function uiSoundWords(locale: string): UiSoundWords {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}

// ---- UI tour (coreUiChecks.ts pageChecks) ----
//   uiSounds3505  records whether the set is on, whether Steam's sound manager was found and patched, how many Steam
//                 navigation sounds Core replaced (by cue) and how many it let through while it was active. Fails when
//                 the set is on and active but a Steam navigation sound still played (a double), or when the set is on
//                 and the manager was never found (Steam's own sounds then, and Core is silent).
export type UiSoundStats = { on: boolean; patched: boolean; replaced: Partial<Record<UiCue, number>>; played: number; doubled: number; passed: number };
export type UiSoundCheck = { id: string; ok: boolean; why?: string; where?: string };
export function checksUiSounds3505(stats: UiSoundStats | undefined): UiSoundCheck[] {
  if (!stats) return [];
  const replaced = Object.entries(stats.replaced).filter(([, n]) => (n ?? 0) > 0).map(([cue, n]) => `${cue} ${n}`).join(", ");
  const where = `${stats.on ? "on" : "off"}, manager ${stats.patched ? "patched" : "not found"}, replaced ${replaced || "none"}, played ${stats.played}, passed ${stats.passed}`;
  if (!stats.on) return [{ id: "uiSounds3505", ok: true, where }];
  if (!stats.patched) return [{ id: "uiSounds3505", ok: false, why: "Steam's UI sound manager was not found: Steam's own sounds, none of Core's", where }];
  if (stats.doubled > 0) return [{ id: "uiSounds3505", ok: false, why: `${stats.doubled} Steam navigation sound(s) played while Core's set was active`, where }];
  return [{ id: "uiSounds3505", ok: true, where }];
}
