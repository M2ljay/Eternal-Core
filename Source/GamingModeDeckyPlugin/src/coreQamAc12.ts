// Eternal Core 3.4.23 (AC12, Vonn's TV review of 3.4.22 and decisions 23:45): Quick Access > Core.
// - The title line keeps only the alert and Jarvis (Settings and Power are in the Steam menu already). The update count
//   stays beside them while updates wait (it is an alert of its own kind, and nothing else in the panel shows it).
// - TV brightness: a slider of its own on the main view while the LG TV is paired, under TV volume. It drives the TV's
//   picture brightness over the agent's TV connection (POST /core/tv/picture oledLight; the agent sends "oledLight" or,
//   on webOS 22 and later and on LCDs, "backlight", whichever the TV takes: TvControl.cs SetOledLightAsync).
// - "Per-game set…" is "Game profile" (short enough for the row beside the game's name).
// Pure (no imports): tests/core3423-qam.test.mjs.

export type QuickHeaderIcon = "jarvis" | "updates" | "alerts";
// Which icons the title line draws, in order. Settings and Power never.
export function quickHeaderIcons(state: { jarvis: boolean; updates: number; alerts: number }): QuickHeaderIcon[] {
  const out: QuickHeaderIcon[] = [];
  if (state.jarvis) out.push("jarvis");
  if (state.updates > 0) out.push("updates");
  if (state.alerts > 0) out.push("alerts");
  return out;
}

// The brightness the TV reported: OLED light on the older OLEDs, backlight on the rest. Null when the TV gave neither.
export function tvBrightnessLevel(picture: { oledLight?: number | null; backlight?: number | null; brightnessPath?: string | null; sdrLevel?: number | null } | null | undefined): number | null {
  if (!picture) return null;
  // ---- 3.4.25 (AL1) ----
  // The agent answers which path the slider drives (TvControl.cs): "tv", or "windows-sdr" while the TV cannot be reached or
  // refuses every picture write and HDR is on, where the slider drives Windows' SDR content brightness (sdrLevel). The
  // path is noted for the slider's label (qamAc12Copy), so the control says quietly what it moves instead of going dead.
  const path = tvBrightnessPath(picture);
  if (path) lastBrightnessPath = path;
  if (path === "windows-sdr") return typeof picture.sdrLevel === "number" && Number.isFinite(picture.sdrLevel) ? Math.max(0, Math.min(100, Math.round(picture.sdrLevel))) : null;
  // ---- end 3.4.25 (AL1) ----
  const pick = typeof picture.oledLight === "number" ? picture.oledLight : typeof picture.backlight === "number" ? picture.backlight : null;
  return pick === null || !Number.isFinite(pick) ? null : Math.max(0, Math.min(100, Math.round(pick)));
}

// ---- 3.4.25 (AL1) ----
export type TvBrightnessPath = "tv" | "windows-sdr";
let lastBrightnessPath: TvBrightnessPath = "tv";
export function tvBrightnessPath(picture: { brightnessPath?: unknown } | null | undefined): TvBrightnessPath | null {
  const path = picture?.brightnessPath;
  return path === "tv" || path === "windows-sdr" ? path : null;
}
export function currentTvBrightnessPath(): TvBrightnessPath { return lastBrightnessPath; }
// ---- end 3.4.25 (AL1) ----

export type QamAc12Copy = { tvBrightness: string; gameProfile: string };
// 3.4.25 (AL1): sdrBrightness is the slider's label while it drives Windows' SDR content brightness.
type Ac12Words = QamAc12Copy & { sdrBrightness: string };
const WORDS: Record<string, Ac12Words> = {
  en: { tvBrightness: "TV brightness", gameProfile: "Game profile", sdrBrightness: "Windows SDR brightness" },
  it: { tvBrightness: "Luminosità TV", gameProfile: "Profilo gioco", sdrBrightness: "Luminosità SDR di Windows" },
  es: { tvBrightness: "Brillo de la TV", gameProfile: "Perfil del juego", sdrBrightness: "Brillo SDR de Windows" },
  fr: { tvBrightness: "Luminosité TV", gameProfile: "Profil du jeu", sdrBrightness: "Luminosité SDR de Windows" },
  de: { tvBrightness: "TV-Helligkeit", gameProfile: "Spielprofil", sdrBrightness: "Windows-SDR-Helligkeit" },
  pt: { tvBrightness: "Brilho da TV", gameProfile: "Perfil do jogo", sdrBrightness: "Brilho SDR do Windows" },
  uk: { tvBrightness: "Яскравість ТВ", gameProfile: "Профіль гри", sdrBrightness: "Яскравість SDR Windows" },
  ru: { tvBrightness: "Яркость ТВ", gameProfile: "Профиль игры", sdrBrightness: "Яркость SDR Windows" },
  zh: { tvBrightness: "电视亮度", gameProfile: "游戏配置", sdrBrightness: "Windows SDR 亮度" },
  ja: { tvBrightness: "テレビの明るさ", gameProfile: "ゲームプロファイル", sdrBrightness: "Windows の SDR の明るさ" },
  ko: { tvBrightness: "TV 밝기", gameProfile: "게임 프로필", sdrBrightness: "Windows SDR 밝기" },
  hi: { tvBrightness: "टीवी चमक", gameProfile: "गेम प्रोफ़ाइल", sdrBrightness: "Windows SDR चमक" },
};
export const qamAc12Languages = Object.keys(WORDS);
// 3.4.25 (AL1): tvBrightness names the path the slider drives now (the last one the agent answered; "tv" until then).
export function qamAc12Copy(locale: string, path: TvBrightnessPath = lastBrightnessPath): QamAc12Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  const words = WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
  return { tvBrightness: path === "windows-sdr" ? words.sdrBrightness : words.tvBrightness, gameProfile: words.gameProfile };
}
