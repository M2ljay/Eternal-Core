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
export function tvBrightnessLevel(picture: { oledLight?: number | null; backlight?: number | null } | null | undefined): number | null {
  if (!picture) return null;
  const pick = typeof picture.oledLight === "number" ? picture.oledLight : typeof picture.backlight === "number" ? picture.backlight : null;
  return pick === null || !Number.isFinite(pick) ? null : Math.max(0, Math.min(100, Math.round(pick)));
}

export type QamAc12Copy = { tvBrightness: string; gameProfile: string };
const WORDS: Record<string, QamAc12Copy> = {
  en: { tvBrightness: "TV brightness", gameProfile: "Game profile" },
  it: { tvBrightness: "Luminosità TV", gameProfile: "Profilo gioco" },
  es: { tvBrightness: "Brillo de la TV", gameProfile: "Perfil del juego" },
  fr: { tvBrightness: "Luminosité TV", gameProfile: "Profil du jeu" },
  de: { tvBrightness: "TV-Helligkeit", gameProfile: "Spielprofil" },
  pt: { tvBrightness: "Brilho da TV", gameProfile: "Perfil do jogo" },
  uk: { tvBrightness: "Яскравість ТВ", gameProfile: "Профіль гри" },
  ru: { tvBrightness: "Яркость ТВ", gameProfile: "Профиль игры" },
  zh: { tvBrightness: "电视亮度", gameProfile: "游戏配置" },
  ja: { tvBrightness: "テレビの明るさ", gameProfile: "ゲームプロファイル" },
  ko: { tvBrightness: "TV 밝기", gameProfile: "게임 프로필" },
  hi: { tvBrightness: "टीवी चमक", gameProfile: "गेम प्रोफ़ाइल" },
};
export const qamAc12Languages = Object.keys(WORDS);
export function qamAc12Copy(locale: string): QamAc12Copy {
  const language = String(locale || "en").toLowerCase().split(/[-_]/)[0];
  return WORDS[language === "ua" ? "uk" : language] ?? WORDS.en;
}
