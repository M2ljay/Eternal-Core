// Eternal Core 3.4.15 (QUEUE-3.4.15 items 27, 28, Vonn's decisions): what Quick Access > Core adds for a TV-first PC.
// - Do not disturb (coreDoNotDisturb.ts): a toggle among the quick toggles.
// - Display mode (4K 120 / 4K 60 / 1440p 120 / 1080p 120, the ones the display offers) and Windows' variable refresh rate:
//   a "Display" row showing the mode now; it opens a small pane (agent: GET/POST /core/quick/display).
// - The paired LG TV's picture mode (Game, Cinema, Filmmaker) and OLED brightness: a "TV picture" row, only while the TV
//   is paired; it opens a small pane (agent: /core/tv/picture, over the TV pairing).
// - The volume slider: while the audio output is the paired LG TV, it drives and shows the TV's own volume over the pairing
//   (agent: /core/tv/audio), read again every few seconds so the TV remote's changes show here, and Windows' volume is held
//   at 100% so the TV is the one volume. Any other output: Windows' volume, as before.
// Pure: tests/core3415.test.mjs.

export const TV_AUDIO_POLL_MS = 2500;
export const WINDOWS_HELD_VOLUME = 100;
export const DISPLAY_MODES = ["4k120", "4k60", "1440p120", "1080p120"] as const;
export type DisplayModeId = typeof DISPLAY_MODES[number];
export const PICTURE_MODES = ["game", "cinema", "filmMaker"] as const;
export type PictureModeId = typeof PICTURE_MODES[number];

export type QuickDisplay = { modes: Array<{ id: DisplayModeId; width: number; height: number; refreshHz: number }>; mode: DisplayModeId | null; width?: number | null; height?: number | null; refreshHz?: number | null; vrr: boolean | null };
export type TvAudio = { ok: boolean; outcome?: string; volume: number | null; muted: boolean | null };
export type TvPicture = { ok: boolean; outcome?: string; mode: string | null; oledLight: number | null; backlight: number | null;
  // 3.4.25 (AL1): the path the TV brightness slider drives ("tv" | "windows-sdr") and Windows' SDR level on that path.
  brightnessPath?: "tv" | "windows-sdr"; sdrLevel?: number | null };

const percent = (value: unknown): number | null => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : null;

export function parseQuickDisplay(raw: any): QuickDisplay | null {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.modes)) return null;
  const modes = raw.modes.filter((mode: any) => (DISPLAY_MODES as readonly unknown[]).includes(mode?.id))
    .map((mode: any) => ({ id: mode.id as DisplayModeId, width: Number(mode.width) || 0, height: Number(mode.height) || 0, refreshHz: Number(mode.refreshHz) || 0 }));
  return { modes, mode: (DISPLAY_MODES as readonly unknown[]).includes(raw.mode) ? raw.mode : null, width: Number(raw.width) || null, height: Number(raw.height) || null,
    refreshHz: Number(raw.refreshHz) || null, vrr: typeof raw.vrr === "boolean" ? raw.vrr : null };
}
export function parseTvAudio(raw: any): TvAudio | null {
  if (!raw || typeof raw !== "object" || typeof raw.ok !== "boolean") return null;
  return { ok: raw.ok, outcome: typeof raw.outcome === "string" ? raw.outcome : undefined, volume: percent(raw.volume), muted: typeof raw.muted === "boolean" ? raw.muted : null };
}
export function parseTvPicture(raw: any): TvPicture | null {
  if (!raw || typeof raw !== "object" || typeof raw.ok !== "boolean") return null;
  const picture: TvPicture = { ok: raw.ok, outcome: typeof raw.outcome === "string" ? raw.outcome : undefined, mode: typeof raw.mode === "string" && raw.mode.length <= 40 ? raw.mode : null,
    oledLight: percent(raw.oledLight), backlight: percent(raw.backlight) };
  // ---- 3.4.25 (AL1) ----
  if (raw.brightnessPath === "tv" || raw.brightnessPath === "windows-sdr") { picture.brightnessPath = raw.brightnessPath; picture.sdrLevel = percent(raw.sdrLevel); }
  // ---- end 3.4.25 (AL1) ----
  return picture;
}

// The output is the paired LG TV: Windows names an LG TV's HDMI audio endpoint after the TV ("3 - LG TV", "LG TV SSCR2",
// "OLED65C9PLA"); the TV must be paired (Core holds its key) for its volume to be Core's to drive.
const LG_OUTPUT = /\b(LG\s*TV|LG\b.*\bTV|webOS|OLED\d{2}[A-Z]\d)/i;
export function isPairedTvOutput(outputName: unknown, tv: { paired?: boolean } | null | undefined): boolean {
  return tv?.paired === true && typeof outputName === "string" && LG_OUTPUT.test(outputName);
}
// Windows' volume to set when the slider becomes the TV's: 100 unless it already is (undefined: leave it).
export function windowsHoldLevel(current: unknown): number | undefined {
  return typeof current === "number" && Math.round(current) === WINDOWS_HELD_VOLUME ? undefined : WINDOWS_HELD_VOLUME;
}

// ---- Words (Core's 12 languages) ----
export type QuickTvCopy = { dnd: string; dndHint: string; display: string; vrr: string; vrrHint: string; tvPicture: string; oled: string; tvVolume: string; back: string;
  modes: Record<DisplayModeId, string>; pictures: Record<PictureModeId, string>; tvBusy: string };
const en: QuickTvCopy = { dnd: "Do not disturb", dndHint: "No pop-ups. Notifications still go to the list.", display: "Display", vrr: "Variable refresh rate",
  vrrHint: "Games pick it up when they start.", tvPicture: "TV picture", oled: "OLED brightness", tvVolume: "TV volume", back: "Back", tvBusy: "The TV isn't answering.",
  modes: { "4k120": "4K 120", "4k60": "4K 60", "1440p120": "1440p", "1080p120": "1080p 120" }, pictures: { game: "Game", cinema: "Cinema", filmMaker: "Filmmaker" } };
const copy: Record<string, Partial<QuickTvCopy>> = {
  it: { dnd: "Non disturbare", dndHint: "Nessun popup. Le notifiche restano nell'elenco.", display: "Schermo", vrr: "Frequenza variabile", vrrHint: "I giochi la usano quando partono.",
    tvPicture: "Immagine TV", oled: "Luminosità OLED", tvVolume: "Volume TV", back: "Indietro", tvBusy: "La TV non risponde.", pictures: { game: "Gioco", cinema: "Cinema", filmMaker: "Filmmaker" } },
  es: { dnd: "No molestar", dndHint: "Sin avisos emergentes. Las notificaciones siguen en la lista.", display: "Pantalla", vrr: "Frecuencia variable", vrrHint: "Los juegos la usan al iniciarse.",
    tvPicture: "Imagen de la TV", oled: "Brillo OLED", tvVolume: "Volumen de la TV", back: "Atrás", tvBusy: "La TV no responde.", pictures: { game: "Juego", cinema: "Cine", filmMaker: "Filmmaker" } },
  fr: { dnd: "Ne pas déranger", dndHint: "Aucune fenêtre. Les notifications restent dans la liste.", display: "Affichage", vrr: "Fréquence variable", vrrHint: "Les jeux l'utilisent au démarrage.",
    tvPicture: "Image de la TV", oled: "Luminosité OLED", tvVolume: "Volume de la TV", back: "Retour", tvBusy: "La TV ne répond pas.", pictures: { game: "Jeu", cinema: "Cinéma", filmMaker: "Filmmaker" } },
  de: { dnd: "Nicht stören", dndHint: "Keine Einblendungen. Benachrichtigungen bleiben in der Liste.", display: "Anzeige", vrr: "Variable Bildwiederholrate", vrrHint: "Spiele übernehmen sie beim Start.",
    tvPicture: "TV-Bild", oled: "OLED-Helligkeit", tvVolume: "TV-Lautstärke", back: "Zurück", tvBusy: "Der Fernseher antwortet nicht.", pictures: { game: "Spiel", cinema: "Kino", filmMaker: "Filmmaker" } },
  pt: { dnd: "Não incomodar", dndHint: "Sem janelas. As notificações ficam na lista.", display: "Ecrã", vrr: "Taxa variável", vrrHint: "Os jogos usam-na quando arrancam.",
    tvPicture: "Imagem da TV", oled: "Brilho OLED", tvVolume: "Volume da TV", back: "Voltar", tvBusy: "A TV não responde.", pictures: { game: "Jogo", cinema: "Cinema", filmMaker: "Filmmaker" } },
  uk: { dnd: "Не турбувати", dndHint: "Без спливних вікон. Сповіщення лишаються в списку.", display: "Екран", vrr: "Змінна частота", vrrHint: "Ігри підхоплюють її під час запуску.",
    tvPicture: "Зображення ТВ", oled: "Яскравість OLED", tvVolume: "Гучність ТВ", back: "Назад", tvBusy: "ТВ не відповідає.", pictures: { game: "Гра", cinema: "Кіно", filmMaker: "Filmmaker" } },
  ru: { dnd: "Не беспокоить", dndHint: "Без всплывающих окон. Уведомления остаются в списке.", display: "Экран", vrr: "Переменная частота", vrrHint: "Игры подхватывают её при запуске.",
    tvPicture: "Изображение ТВ", oled: "Яркость OLED", tvVolume: "Громкость ТВ", back: "Назад", tvBusy: "ТВ не отвечает.", pictures: { game: "Игра", cinema: "Кино", filmMaker: "Filmmaker" } },
  zh: { dnd: "勿扰", dndHint: "不弹出提示。通知仍在列表中。", display: "显示", vrr: "可变刷新率", vrrHint: "游戏启动时生效。", tvPicture: "电视画面", oled: "OLED 亮度", tvVolume: "电视音量",
    back: "返回", tvBusy: "电视没有响应。", pictures: { game: "游戏", cinema: "影院", filmMaker: "电影制作人" } },
  ja: { dnd: "おやすみモード", dndHint: "ポップアップを出しません。通知は一覧に残ります。", display: "ディスプレイ", vrr: "可変リフレッシュレート", vrrHint: "ゲームの起動時に反映されます。",
    tvPicture: "テレビの映像", oled: "OLED の明るさ", tvVolume: "テレビの音量", back: "戻る", tvBusy: "テレビが応答しません。", pictures: { game: "ゲーム", cinema: "シネマ", filmMaker: "フィルムメーカー" } },
  ko: { dnd: "방해 금지", dndHint: "팝업이 뜨지 않습니다. 알림은 목록에 남습니다.", display: "디스플레이", vrr: "가변 주사율", vrrHint: "게임을 시작할 때 적용됩니다.",
    tvPicture: "TV 화면", oled: "OLED 밝기", tvVolume: "TV 볼륨", back: "뒤로", tvBusy: "TV가 응답하지 않습니다.", pictures: { game: "게임", cinema: "시네마", filmMaker: "필름메이커" } },
  hi: { dnd: "परेशान न करें", dndHint: "कोई पॉप-अप नहीं। सूचनाएँ सूची में रहती हैं।", display: "डिस्प्ले", vrr: "वेरिएबल रिफ़्रेश रेट", vrrHint: "गेम शुरू होने पर लागू होता है।",
    tvPicture: "टीवी पिक्चर", oled: "OLED चमक", tvVolume: "टीवी वॉल्यूम", back: "वापस", tvBusy: "टीवी जवाब नहीं दे रहा।", pictures: { game: "गेम", cinema: "सिनेमा", filmMaker: "फ़िल्ममेकर" } },
};
export function quickTvCopy(locale: string): QuickTvCopy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const words = copy[language === "ua" ? "uk" : language] ?? {};
  return { ...en, ...words, modes: { ...en.modes, ...(words.modes ?? {}) }, pictures: { ...en.pictures, ...(words.pictures ?? {}) } };
}
// The Display row's value: the mode now in the row's words ("4K 120"), else its size and refresh.
export function displayValue(display: QuickDisplay | null, words: QuickTvCopy): string {
  if (!display) return "";
  if (display.mode) return words.modes[display.mode];
  return display.width && display.height ? `${display.width} × ${display.height}${display.refreshHz ? ` · ${display.refreshHz} Hz` : ""}` : "";
}

// 3.4.19 (W18, Vonn's video: holding the D-pad on the TV volume slider rubber-banded: the slider ran ahead, webOS lagged
// behind, and a stale status echo pulled the slider back before it jumped on again). The slider moves at once on every
// tick; the TV is written at most once per TV_VOLUME_WRITE_MS, leading and trailing, one write in flight at a time (the
// backend runs each call on its own thread, so two at once could land out of order), and the last value is always sent
// once input stops. While the user is moving the slider or a write is in flight, and for TV_VOLUME_LOCKOUT_MS after the
// last move, the TV's own reports (the poll and each write's echo) are not taken: they are older than the slider.
export const TV_VOLUME_WRITE_MS = 120;
export const TV_SLIDER_GLIDE = "90ms cubic-bezier(0.22,0.9,0.3,1)";
export const TV_VOLUME_LOCKOUT_MS = 600;
export type TvVolumeWriterDeps = { send: (level: number) => Promise<unknown>; now: () => number; schedule: (run: () => void, ms: number) => unknown; cancel: (timer: unknown) => void };
export function createTvVolumeWriter(deps: TvVolumeWriterDeps) {
  let lastInput = -Infinity, lastSend = -Infinity, inFlight = false, pending: number | undefined, timer: unknown;
  const flush = () => {
    timer = undefined;
    if (inFlight || pending === undefined) return;
    const wait = lastSend + TV_VOLUME_WRITE_MS - deps.now();
    if (wait > 0) { timer = deps.schedule(flush, wait); return; }
    const level = pending;
    pending = undefined;
    inFlight = true;
    lastSend = deps.now();
    let done = false;
    const finish = () => { if (done) return; done = true; inFlight = false; if (pending !== undefined && timer === undefined) timer = deps.schedule(flush, Math.max(0, lastSend + TV_VOLUME_WRITE_MS - deps.now())); };
    try { Promise.resolve(deps.send(level)).then(finish, finish); } catch { finish(); }
  };
  return {
    // A slider tick: the value to reach.
    input(level: number) {
      lastInput = deps.now();
      pending = level;
      if (timer === undefined) flush();
    },
    // Whether a report from the TV may be shown now.
    accepts(): boolean {
      return !inFlight && pending === undefined && deps.now() - lastInput >= TV_VOLUME_LOCKOUT_MS;
    },
    dispose() { if (timer !== undefined) deps.cancel(timer); timer = undefined; pending = undefined; },
  };
}
