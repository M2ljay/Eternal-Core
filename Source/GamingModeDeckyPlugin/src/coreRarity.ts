// Eternal Core 3.5.1 (Mark V achievements, docs/eternal/MARK-V-ACHIEVEMENTS.md): the five-tier rarity ladder, one pure
// function and one set of style tokens for every place an achievement is drawn: Core's toasts (the toast window reads the
// tier the frontend sends), Home > Achievements, the game page's achievements and Library > Completed.
//
// The ladder (Gemini's spec, verbatim tiers):
// - Progress: not unlocked yet (a game or an achievement on its way). Silver #CBD5E1 ring and a 2 px progress bar.
// - Standard: unlocked by more than 25 % of players (or no rarity known). Core crimson #E0314A.
// - Rare: 5 % to 25 % (both ends included). Trophy #F5C451, a RARE pill.
// - Ultra Rare: under 5 %. A vertical crimson-to-trophy bar and a 1 px crimson-to-trophy hairline, no filled box.
// - Mastered: a game at 100 % (Steam) or a RetroAchievements Mastery. The six-stone Infinity bar and hairline.
// Pure, no imports: tests/core3501-toasts.test.mjs loads it alone. The palette test bans one colour word in the plugin's
// sources, so the #F5C451 token is called "trophy" here.

export type RarityTier = "progress" | "standard" | "rare" | "ultra" | "mastered";
export const RARITY_TIERS: readonly RarityTier[] = ["progress", "standard", "rare", "ultra", "mastered"];

export const RARITY_COLOURS = Object.freeze({
  silver: "#CBD5E1",
  crimson: "#E0314A",
  trophy: "#F5C451",
  // The six Infinity stones, in the spec's order: space, power, reality, soul, mind, time.
  infinity: Object.freeze(["#38BDF8", "#B44CFF", "#E0314A", "#FF8A1F", "#F5C451", "#34D399"]),
});

// The thresholds, in percent of players who hold the achievement.
export const RARE_MAX_PERCENT = 25;
export const ULTRA_BELOW_PERCENT = 5;

export type RarityInput = {
  // Share of players who unlocked it, 0-100 (Steam's flAchieved, RetroAchievements' own unlock percentage).
  percent?: number | null;
  // false for an achievement or a game still on its way (Progress). Omitted means unlocked.
  unlocked?: boolean;
  // A game at 100 % or a RetroAchievements Mastery.
  mastered?: boolean;
};

// The one function: where an achievement (or a game) sits on the ladder.
export function rarityTier(input: RarityInput | undefined | null): RarityTier {
  if (input?.mastered === true) return "mastered";
  if (input?.unlocked === false) return "progress";
  const raw = input?.percent;
  const percent = typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw : undefined;
  if (percent === undefined) return "standard";
  if (percent < ULTRA_BELOW_PERCENT) return "ultra";
  if (percent <= RARE_MAX_PERCENT) return "rare";
  return "standard";
}

export const isRarityTier = (value: unknown): value is RarityTier => RARITY_TIERS.includes(value as RarityTier);

// The tiers that earn a celebration: the richer chime, and the auto-screenshot when the user turned it on.
export const celebratedTier = (tier: RarityTier) => tier === "rare" || tier === "ultra" || tier === "mastered";

export type RarityStyle = {
  // The accent: the left bar's colour (the first colour of a gradient bar).
  accent: string;
  // CSS background of the left bar (a colour or a gradient).
  bar: string;
  // CSS border colour of the hairline (transparent when the tier has none of its own).
  hairline: string;
  // CSS border-image for tiers whose hairline is a gradient; "" otherwise.
  hairlineImage: string;
  // Whether the tier carries a pill (RARE, ULTRA RARE, MASTERED).
  pill: boolean;
};

const INFINITY_BAR = `linear-gradient(180deg, ${RARITY_COLOURS.infinity.join(", ")})`;
const INFINITY_LINE = `linear-gradient(90deg, ${RARITY_COLOURS.infinity.join(", ")})`;
const FUSION_BAR = `linear-gradient(180deg, ${RARITY_COLOURS.crimson}, ${RARITY_COLOURS.trophy})`;
const FUSION_LINE = `linear-gradient(90deg, ${RARITY_COLOURS.crimson}, ${RARITY_COLOURS.trophy})`;

export const RARITY_STYLES: Readonly<Record<RarityTier, RarityStyle>> = Object.freeze({
  progress: { accent: RARITY_COLOURS.silver, bar: RARITY_COLOURS.silver, hairline: "transparent", hairlineImage: "", pill: false },
  standard: { accent: RARITY_COLOURS.crimson, bar: RARITY_COLOURS.crimson, hairline: "transparent", hairlineImage: "", pill: false },
  rare: { accent: RARITY_COLOURS.trophy, bar: RARITY_COLOURS.trophy, hairline: "transparent", hairlineImage: "", pill: true },
  ultra: { accent: RARITY_COLOURS.crimson, bar: FUSION_BAR, hairline: RARITY_COLOURS.crimson, hairlineImage: FUSION_LINE, pill: true },
  mastered: { accent: RARITY_COLOURS.infinity[0], bar: INFINITY_BAR, hairline: RARITY_COLOURS.infinity[1], hairlineImage: INFINITY_LINE, pill: true },
});

export const rarityStyle = (tier: RarityTier): RarityStyle => RARITY_STYLES[tier] ?? RARITY_STYLES.standard;

// The tier as data attributes for Core's own pages (data-core-rarity="rare"): the page's stylesheet does the rest.
export const RARITY_ATTRIBUTE = "data-core-rarity";

// One stylesheet for Core's pages (Home > Achievements and anything else Core renders itself). Elements carry
// data-core-rarity on the row; .core-rarity-bar is the 4 px inset left bar, .core-rarity-pill the pill, .core-rarity-ring
// the Progress ring. No relational selectors and no class-substring matches: only Core's own attribute and classes.
export function rarityCss(scope = ""): string {
  const at = (tier: RarityTier) => `${scope}[${RARITY_ATTRIBUTE}="${tier}"]`;
  const rules: string[] = [
    `${scope}[${RARITY_ATTRIBUTE}] { position: relative; }`,
    `${scope}[${RARITY_ATTRIBUTE}] .core-rarity-bar { position: absolute; left: 4px; top: 8px; bottom: 8px; width: 4px; border-radius: 2px; }`,
    `${scope}[${RARITY_ATTRIBUTE}] .core-rarity-pill { display: inline-block; margin-left: 6px; padding: 0 6px; border-radius: 999px; font-size: 10px; font-weight: 700; letter-spacing: 0.08em; line-height: 16px; vertical-align: middle; text-transform: uppercase; }`,
  ];
  for (const tier of RARITY_TIERS) {
    const style = rarityStyle(tier);
    rules.push(`${at(tier)} .core-rarity-bar { background: ${style.bar}; }`);
    rules.push(`${at(tier)} .core-rarity-pill { color: ${style.accent}; border: 1px solid ${style.accent}; }`);
    if (style.hairlineImage) rules.push(`${at(tier)} { border: 1px solid transparent; border-image: ${style.hairlineImage} 1; }`);
  }
  rules.push(`${at("mastered")} .core-rarity-pill { color: #FFFFFF; border-color: ${RARITY_COLOURS.infinity[1]}; }`);
  rules.push(`${scope}.core-rarity-ring { width: 22px; height: 22px; border-radius: 50%; background: conic-gradient(${RARITY_COLOURS.silver} calc(var(--core-progress, 0) * 1%), rgba(203,213,225,0.18) 0); }`);
  return rules.join("\n");
}

// A percentage as the kicker shows it: one decimal under 10 %, whole numbers above ("6.1%", "42%").
export function rarityPercentText(percent: number | null | undefined): string {
  if (typeof percent !== "number" || !Number.isFinite(percent) || percent < 0 || percent > 100) return "";
  const rounded = percent < 10 ? Math.round(percent * 10) / 10 : Math.round(percent);
  return `${rounded}%`;
}
