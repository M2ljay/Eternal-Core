// Eternal Core 3.5.1 (Mark V, docs/eternal/BRIEF-3.5.1.md Stream A): one toast system. Every toast Core draws, Steam's
// notifications through Core's hook (coreNotify.ts) and Core's own (coreToastSend.ts), leaves the frontend with a `tone`
// that picks its accent and icon in the toast window (quick_settings/helper/core_toast.ps1), and, for achievements, the
// rarity tier (coreRarity.ts), a kicker line, the points and the HARDCORE badge.
//
// The pill (Gemini's compact spec): 270-420 px wide, hugging its content; 12 px corners; rgba(11,13,18,0.94) with a
// 1 px rgba(255,255,255,0.12) border; a 4 px inset left bar in the tone's colour. Tones:
// - core (Core and its plugins, system): crimson #E0314A, Core's Mark V micro orb.
// - download: crimson, the game's art or a ringed chevron.
// - jarvis: cyan #39D0FF, the five voice bars.
// - achievement (Steam): crimson, the trophy (or the achievement's art), the rarity kicker.
// - hardcore (RetroAchievements hardcore): trophy #F5C451 bar, HARDCORE badge, points.
// - mastery: the six-stone Infinity bar and hairline.
// - controller / controller-off: crimson / slate #CBD5E1, the controller's picture from the PC or a drawn glyph.
// Pure apart from its imports (coreRarity, core3501Locale, coreNotifyTypes, also pure): tests/core3501-toasts.test.mjs loads it alone.

import { RARITY_COLOURS, celebratedTier, isRarityTier, rarityPercentText, rarityTier, type RarityTier } from "./coreRarity";
import { toastWords } from "./core3501Locale";
import { classifyNotification } from "./coreNotifyTypes";

export type ToastTone = "core" | "download" | "jarvis" | "achievement" | "hardcore" | "mastery" | "controller" | "controller-off";
export const TOAST_TONES: readonly ToastTone[] = ["core", "download", "jarvis", "achievement", "hardcore", "mastery", "controller", "controller-off"];
export const isToastTone = (value: unknown): value is ToastTone => TOAST_TONES.includes(value as ToastTone);

export const TOAST_PILL = Object.freeze({ minWidthPx: 270, maxWidthPx: 420, radiusPx: 12, background: "rgba(11,13,18,0.94)", border: "rgba(255,255,255,0.12)", barPx: 4 });
export const TOAST_ACCENTS: Readonly<Record<ToastTone, string>> = Object.freeze({
  core: RARITY_COLOURS.crimson, download: RARITY_COLOURS.crimson, jarvis: "#39D0FF", achievement: RARITY_COLOURS.crimson,
  hardcore: RARITY_COLOURS.trophy, mastery: RARITY_COLOURS.infinity[0], controller: RARITY_COLOURS.crimson, "controller-off": RARITY_COLOURS.silver,
});

// The controller pictures Core may read from %APPDATA%\GamingMode\controllers\<name>.png on the PC (product photos:
// never committed, bundled or shipped). The backend takes only these names.
export const CONTROLLER_ART = ["dualsense", "xbox", "steam", "pro3", "n64", "gamecube", "wiimote", "arcade"] as const;
export type ControllerArt = typeof CONTROLLER_ART[number];
const ART_RULES: Array<[RegExp, ControllerArt]> = [
  [/dual\s*sense|dual\s*shock|playstation|\bps[345]\b|sony/i, "dualsense"],
  [/8\s*bit\s*do.*(?:64|n64)|\bn64\b|nintendo 64/i, "n64"],
  [/8\s*bit\s*do.*(?:arcade|stick|leverless)|arcade|fight\s*stick|leverless/i, "arcade"],
  [/8\s*bit\s*do|pro\s*3\b/i, "pro3"],
  [/game\s*cube|\bgc\b/i, "gamecube"],
  [/wii\s*mote|wii remote|\bwii\b/i, "wiimote"],
  [/steam controller|steam deck|valve/i, "steam"],
  [/xbox|xinput|microsoft/i, "xbox"],
];
export function controllerArt(name: unknown): ControllerArt | "" {
  const text = String(name ?? "");
  for (const [rule, art] of ART_RULES) if (rule.test(text)) return art;
  return "";
}

const JARVIS_TITLE = /^jarvis(?:\s|$|·)/i;
const CORE_TITLE = /^core(?:\s|$|·)/i;

// The tone of one of Steam's notifications (or a plugin's toast that went through Steam's store).
export function toneFor(payload: any): ToastTone {
  const kind = String(payload?.kind ?? "");
  const title = String(payload?.title ?? "").trim();
  if (payload?.nova === true) return "mastery";
  if (kind === "achievement") return "achievement";
  if (kind === "download") return "download";
  if (kind === "controller") return /disconnect/i.test(String(payload?.body ?? "")) ? "controller-off" : "controller";
  if (JARVIS_TITLE.test(title)) return "jarvis";
  return "core";
}

export type DecorateContext = {
  locale: string;
  // A Steam achievement's global unlock percentage from Core's rarity cache (coreAchievements.ts), when known.
  steamRarity?: (appid: number, name: string) => number | undefined;
};

// The payload Core sends to the toast window: the tone, and for an achievement its tier, kicker and celebration flag.
// Anything the payload already carries (a tone set by Core's own sender) wins.
export function decorateToast<T extends Record<string, any>>(payload: T, context: DecorateContext): T & Record<string, any> {
  const words = toastWords(context.locale);
  const tone: ToastTone = isToastTone(payload?.tone) ? payload.tone : toneFor(payload);
  const out: Record<string, any> = { ...payload, tone };
  if (tone === "achievement" || tone === "mastery" || tone === "hardcore") {
    let percent: number | undefined = typeof payload?.rarity === "number" ? payload.rarity : undefined;
    if (percent === undefined && Number(payload?.appid) > 0 && context.steamRarity) {
      try { percent = context.steamRarity(Number(payload.appid), String(payload?.title ?? "")); } catch { percent = undefined; }
    }
    // 3.5.4: a sender that already placed its toast on the ladder (console trophies by grade, core3504Achieve.ts) keeps its
    // tier and kicker.
    const own = isRarityTier(payload?.tier) && typeof payload?.kicker === "string" && payload.kicker !== "";
    const tier: RarityTier = own ? payload.tier : rarityTier({ percent, mastered: tone === "mastery" || payload?.nova === true });
    out.tier = tier;
    out.kicker = own ? String(payload.kicker).slice(0, 120) : achievementKicker(tier, percent, tone === "hardcore", words);
    out.celebrate = celebratedTier(tier);
    // A RetroAchievements hardcore unlock keeps its badge when it is also the Mastery.
    if (tone === "hardcore" || payload?.hardcore === true) out.badge = words.hardcore;
  } else if (tone === "controller" || tone === "controller-off") {
    const name = String(payload?.title ?? "").trim();
    out.controller = controllerArt(name);
    out.kicker = tone === "controller" ? words.connected : words.disconnected;
    out.title = name && name.toLowerCase() !== "controller" ? name : words.controller;
    const index = Number(payload?.player);
    const player = Number.isInteger(index) && index >= 1 && index <= 8 ? words.player.replace("{n}", String(index)) : "";
    out.body = tone === "controller" ? player : [player, words.reconnect].filter(Boolean).join(" · ");
  }
  return out as T & Record<string, any>;
}

// "Achievement unlocked · Rare 6.1%", "Mastered", "Hardcore": the line above the title.
export function achievementKicker(tier: RarityTier, percent: number | undefined, hardcore: boolean, words = toastWords("en")): string {
  if (tier === "mastered") return words.mastered;
  const pct = rarityPercentText(percent);
  const label = tier === "rare" ? words.rare : tier === "ultra" ? `✦ ${words.ultra}` : "";
  const tail = [label, pct].filter(Boolean).join(" ");
  return [words.unlocked, tail].filter(Boolean).join(" · ");
}

// The chime each tone plays (coreChimes.ts): achievements and masteries their own; Core's own toasts, system notices,
// warnings, downloads and controllers the subtle one. Messages, invites, friends, community and screenshots keep Steam's
// sound (a screenshot has Core's shutter).
export type ChimeName = "system" | "trophy" | "mastery";
export const CHIMED_KINDS: readonly string[] = ["achievement", "download", "controller", "system", "warning"];
export function chimeFor(payload: any): ChimeName | undefined {
  const tone = isToastTone(payload?.tone) ? payload.tone : toneFor(payload);
  if (tone === "mastery" || payload?.tier === "mastered") return "mastery";
  if (tone === "achievement" || tone === "hardcore") return "trophy";
  const kind = payload?.kind === undefined ? "system" : String(payload.kind);
  return CHIMED_KINDS.includes(kind) ? "system" : undefined;
}

// Whether Core's chime replaces Steam's own sound for one of Steam's notifications (its category from the test name).
export function chimeReplacesSteam(testName: unknown): boolean {
  return CHIMED_KINDS.includes(classifyNotification(String(testName ?? ""), {}));
}

// The auto-screenshot (Settings > Notifications): only for a Rare, Ultra Rare or Mastered unlock.
export const wantsAutoShot = (payload: any, enabled: boolean) => enabled === true && payload?.celebrate === true;

// Settings > Notifications' "Try them": after one sample of each kind, one of each 3.5.1 tone and tier, so every look
// can be seen on the TV (decorated like a real toast; `preview` lets the window show it even with a kind turned off).
export function previewSamples(sample: { title: string; body: string }): Array<Record<string, any>> {
  const base = { subtitle: "", image: "", appid: 0, preview: true };
  return [
    { ...base, kind: "achievement", tone: "achievement", rarity: 41, title: sample.title, body: sample.body },
    { ...base, kind: "achievement", tone: "achievement", rarity: 12.4, title: sample.title, body: sample.body },
    { ...base, kind: "achievement", tone: "achievement", rarity: 3.2, title: sample.title, body: sample.body },
    { ...base, kind: "achievement", tone: "hardcore", rarity: 8.7, points: 25, title: sample.title, body: sample.body },
    { ...base, kind: "achievement", tone: "mastery", nova: true, title: sample.title, body: sample.body },
    { ...base, kind: "system", tone: "jarvis", title: "Jarvis", body: sample.body },
    { ...base, kind: "controller", tone: "controller", title: "DualSense Wireless Controller", body: "" },
    { ...base, kind: "controller", tone: "controller-off", title: "DualSense Wireless Controller", body: "" },
  ];
}
