// Eternal Core 3.5.2 (Mark V, milestone 4): the achievements leftovers of 3.5.1 (CORE-UI.md "3.5.1 toasts and
// achievements", Deferred): the five-tier rarity ladder (coreRarity.ts) on the game page's achievements and the Library >
// Completed cover crest and bar (MARK-V-ACHIEVEMENTS.md, Gemini's spec verbatim).
//
// Evidence. There is no snapshot of either page's markup (the 3.5.1 tour's 25-game-steam-your-stuff.jpg and
// 18-library-completed.jpg are pictures; their JSON keeps shapes, not classes or words), so both passes are built
// defensively, by what the page says rather than by Steam's hashed classes, and each has a tour check that records what
// it found (checks3502Achievements):
// - Steam's achievements on a game page (Your stuff): an unlocked achievement's card says how many players have it
//   ("84.9% of players have this achievement", in the reader's language): a short text with one percentage and no
//   "n/m" count. Its card is the nearest ancestor holding an image, as wide as a card and no taller than one. The card
//   gets data-core-rarity (the tier from rarityTier) and a pill of Core's own after the text (Rare, Ultra rare); the
//   sheet draws the tier's 4 px inset left bar as a background layer (never a pseudo-element: Core's focus line uses
//   them) and, for Ultra rare, its 1 px hairline. The progress line ("You've unlocked 56/56 (100%)") at 100 % carries the
//   Mastered tier's Infinity hairline.
// - The Collector's ROM pane: its rows are The Collector's (.romm-cheevo-row, -earned when unlocked). A row The
//   Collector stamps with data-core-rarity itself keeps it (one sheet for both pages); otherwise an earned row is
//   Standard (its rarity is not on the page: The Collector shows a player count, not a share) and a locked one Progress.
// - Library > Completed: while the open tab is Completed (coreLibraryIcons.ts data-core-tab="completed" on the selected
//   tab), the document's root says so (COMPLETED_ATTRIBUTE) and every cover's art carries the 2.5D six-gem Mastery crest
//   (top right) and the 3 px Infinity bar (bottom), drawn by the sheet on the art's ::after.
// No relational and no class-substring selectors: Core's own attributes and the class maps' selectors only.
// Pure apart from the DOM it is handed: tests/core3502-control.test.mjs loads it alone.
import { RARITY_ATTRIBUTE, RARITY_COLOURS, rarityStyle, rarityTier, RARITY_TIERS, type RarityTier } from "./coreRarity";

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

export const RARITY_CARD_ATTRIBUTE = "data-core-rarity-card";
export const RARITY_PILL_CLASS = "core-rarity-pill-3502";
export const RARITY_HEADER_ATTRIBUTE = "data-core-rarity-header";
export const ROM_ROW_SELECTOR = ".romm-cheevo-row";
export const ROM_EARNED_CLASS = "romm-cheevo-row-earned";
export const COMPLETED_ATTRIBUTE = "data-core-library-completed";
export const CARD_SCAN_LIMIT = 1500;

// "84.9%", "84,9 %", "4 %": the share in a short line. The count of a progress line ("2/56") excludes it.
const PERCENT = /(\d{1,3}(?:[.,]\d{1,2})?)\s?%/;
const COUNT = /(\d+)\s*\/\s*(\d+)/;
export function percentFromText(text: unknown): number | undefined {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!line || line.length > 140 || COUNT.test(line)) return undefined;
  const all = line.match(new RegExp(PERCENT.source, "g"));
  if (!all || all.length !== 1) return undefined;
  const m = PERCENT.exec(line);
  const value = m ? Number(m[1].replace(",", ".")) : NaN;
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
}
// A progress line's count ("You've unlocked 2/56 (4%)"): unlocked and total, or undefined.
export function progressFromText(text: unknown): { unlocked: number; total: number } | undefined {
  const line = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!line || line.length > 140) return undefined;
  const m = COUNT.exec(line);
  if (!m) return undefined;
  const unlocked = Number(m[1]), total = Number(m[2]);
  return total > 0 && unlocked >= 0 && unlocked <= total ? { unlocked, total } : undefined;
}
// The pill's words for a tier (Rare, ✦ Ultra rare, ✦ Mastered); "" for tiers without a pill.
export function pillText(tier: RarityTier, words: { rare: string; ultra: string; mastered: string }): string {
  if (!rarityStyle(tier).pill) return "";
  return tier === "rare" ? words.rare : tier === "ultra" ? `✦ ${words.ultra}` : `✦ ${words.mastered}`;
}

const ownText = (node: any): string => safe(() => Array.from(node.childNodes ?? []).filter((child: any) => child.nodeType === 3).map((child: any) => child.textContent ?? "").join(" "), "");
const rectOf = (node: any) => safe(() => { const r = node?.getBoundingClientRect?.(); return r && r.width > 0 && r.height > 0 ? r : undefined; }, undefined);
// The card of an achievement's share line: the nearest ancestor (at most 6 up) holding an image, at least 200 px wide and
// at most 280 px tall.
export function cardOf(line: any, stop?: any): any {
  let node = line?.parentElement;
  for (let up = 0; node && node !== stop && up < 6; up++, node = node.parentElement) {
    const r = rectOf(node);
    if (r && r.width >= 200 && r.height <= 280 && safe(() => !!node.querySelector("img"), false)) return node;
    if (r && r.height > 280) return undefined;
  }
  return undefined;
}
const setAttr = (node: any, name: string, value: string) => { if (safe(() => node.getAttribute(name), null) !== value) safe(() => node.setAttribute(name, value), undefined); };

export type MarkResult = { cards: number; tiers: Partial<Record<RarityTier, number>>; header: string; rom: number };
// Steam's achievements under `root` (a game page section, or the page): each card on the ladder, its pill after its share
// line, the progress line Mastered at 100 %. Answers what it found (the tour check reads the marks, not this).
export function markSteamAchievements(root: any, words: { rare: string; ultra: string; mastered: string }, limit = CARD_SCAN_LIMIT): MarkResult {
  const out: MarkResult = { cards: 0, tiers: {}, header: "", rom: 0 };
  if (!root) return out;
  const nodes = safe(() => (Array.from(root.querySelectorAll("div, span")) as any[]).slice(0, limit), [] as any[]);
  const seenCards = new Set<any>();
  for (const node of nodes) {
    if (safe(() => node.classList?.contains(RARITY_PILL_CLASS), false)) continue;
    const text = ownText(node);
    if (!text.trim()) continue;
    const progress = progressFromText(text);
    if (progress && /%/.test(text)) {
      const mastered = progress.unlocked === progress.total;
      out.header = `${progress.unlocked}/${progress.total}`;
      const row = node.parentElement ?? node;
      if (mastered) { setAttr(row, RARITY_HEADER_ATTRIBUTE, "1"); setAttr(row, RARITY_ATTRIBUTE, "mastered"); }
      else if (safe(() => row.getAttribute(RARITY_HEADER_ATTRIBUTE), null) !== null) { safe(() => row.removeAttribute(RARITY_HEADER_ATTRIBUTE), undefined); safe(() => row.removeAttribute(RARITY_ATTRIBUTE), undefined); }
      continue;
    }
    const percent = percentFromText(text);
    if (percent === undefined) continue;
    const card = cardOf(node, root);
    if (!card || seenCards.has(card)) continue;
    seenCards.add(card);
    const tier = rarityTier({ percent });
    setAttr(card, RARITY_CARD_ATTRIBUTE, "steam");
    setAttr(card, RARITY_ATTRIBUTE, tier);
    out.cards++; out.tiers[tier] = (out.tiers[tier] ?? 0) + 1;
    const label = pillText(tier, words);
    let pill: any = safe(() => node.parentElement?.querySelector?.(`.${RARITY_PILL_CLASS}`), null);
    if (!label) { if (pill) safe(() => pill.remove(), undefined); continue; }
    if (!pill) {
      pill = safe(() => node.ownerDocument.createElement("span"), null);
      if (!pill) continue;
      pill.className = RARITY_PILL_CLASS;
      safe(() => node.insertAdjacentElement ? node.insertAdjacentElement("afterend", pill) : node.parentElement?.appendChild(pill), undefined);
    }
    if (pill.textContent !== label) pill.textContent = label;
    setAttr(pill, RARITY_ATTRIBUTE, tier);
  }
  return out;
}
// The Collector's ROM rows: a row it stamped keeps its tier; else earned is Standard, locked is Progress.
export function markRomAchievements(root: any, limit = 400): number {
  const rows = safe(() => (Array.from(root?.querySelectorAll?.(ROM_ROW_SELECTOR) ?? []) as any[]).slice(0, limit), [] as any[]);
  let marked = 0;
  for (const row of rows) {
    const own = safe(() => row.getAttribute(RARITY_ATTRIBUTE), null);
    const ours = safe(() => row.getAttribute(RARITY_CARD_ATTRIBUTE), null) === "rom";
    if (own && !ours && RARITY_TIERS.includes(own as RarityTier)) { marked++; continue; }
    const tier: RarityTier = safe(() => row.classList?.contains(ROM_EARNED_CLASS), false) ? "standard" : "progress";
    setAttr(row, RARITY_CARD_ATTRIBUTE, "rom");
    setAttr(row, RARITY_ATTRIBUTE, tier);
    marked++;
  }
  return marked;
}
// Library > Completed: the root carries COMPLETED_ATTRIBUTE while the selected tab is Completed. Answers whether it is.
export function markCompletedLibrary(doc: any, selectedTab: string | undefined, onLibrary: boolean): boolean {
  const root = doc?.documentElement;
  if (!root) return false;
  const tab: any = onLibrary && selectedTab ? safe(() => doc.querySelector(selectedTab), null) : null;
  const completed = !!tab && safe(() => tab.getAttribute("data-core-tab"), null) === "completed";
  const now = safe(() => root.hasAttribute(COMPLETED_ATTRIBUTE), false);
  if (completed !== now) safe(() => root.toggleAttribute(COMPLETED_ATTRIBUTE, completed), undefined);
  return completed;
}

// ---- The crest: Core's own drawing (2.5D platinum ring, six faceted gems, a white snap flare) ----
const GEMS = RARITY_COLOURS.infinity;
const gem = (i: number) => {
  const a = (Math.PI * 2 * i) / 6 - Math.PI / 2, cx = 16 + Math.cos(a) * 9.5, cy = 16 + Math.sin(a) * 9.5;
  const p = (dx: number, dy: number) => `${(cx + dx).toFixed(2)},${(cy + dy).toFixed(2)}`;
  return `<polygon points="${p(0, -2.8)} ${p(2.4, 0)} ${p(0, 2.8)} ${p(-2.4, 0)}" fill="${GEMS[i]}" stroke="#FFFFFF" stroke-opacity=".55" stroke-width=".5"/>`;
};
export const MASTERY_CREST_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32">'
  + '<defs><linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F8FAFC"/><stop offset=".5" stop-color="#CBD5E1"/><stop offset="1" stop-color="#7D8791"/></linearGradient></defs>'
  + '<circle cx="16" cy="16" r="14.5" fill="#000000" fill-opacity=".72"/>'
  + '<circle cx="16" cy="16" r="9.5" fill="none" stroke="url(#p)" stroke-width="3"/>'
  + [0, 1, 2, 3, 4, 5].map(gem).join("")
  + '<path d="M16 11.5l1.2 3.3 3.3 1.2-3.3 1.2L16 20.5l-1.2-3.3-3.3-1.2 3.3-1.2z" fill="#FFFFFF"/></svg>';
export const MASTERY_CREST_URI = "data:image/svg+xml," + encodeURIComponent(MASTERY_CREST_SVG);
const INFINITY_LINE = `linear-gradient(90deg, ${GEMS.join(", ")})`;

// ---- The sheet (coreUiStyles.ts rule "achievements-3502") ----
export function achievements3502Css(k: { root: string; imp: (block: Record<string, string>) => string; library?: string; box?: string }): string {
  const z = ":not(#core-3502-ach):not(#core-3502-ach-b):not(#core-3502-ach-c)";
  const card = (tier: RarityTier) => `${k.root} [${RARITY_CARD_ATTRIBUTE}][${RARITY_ATTRIBUTE}="${tier}"]${z}`;
  let css = "";
  for (const tier of RARITY_TIERS) {
    const style = rarityStyle(tier);
    const bar = style.bar.startsWith("linear-gradient") ? style.bar : `linear-gradient(${style.bar}, ${style.bar})`;
    css += `${card(tier)}{${k.imp({ "background-image": bar, "background-size": "4px calc(100% - 16px)", "background-position": "4px 8px", "background-repeat": "no-repeat" })}}`;
    if (style.hairlineImage) css += `${card(tier)}{${k.imp({ border: "1px solid transparent", "border-image": `${style.hairlineImage} 1` })}}`;
  }
  css += `${k.root} .${RARITY_PILL_CLASS}${z}{${k.imp({ display: "inline-block", "margin-left": "8px", padding: "0 6px", "border-radius": "999px", "font-size": "10px", "font-weight": "700",
    "letter-spacing": "0.08em", "line-height": "16px", "vertical-align": "middle", "text-transform": "uppercase", "background-color": "transparent" })}}`;
  for (const tier of ["rare", "ultra", "mastered"] as RarityTier[]) {
    const accent = tier === "mastered" ? "#FFFFFF" : rarityStyle(tier).accent;
    const border = tier === "mastered" ? RARITY_COLOURS.infinity[1] : rarityStyle(tier).accent;
    css += `${k.root} .${RARITY_PILL_CLASS}[${RARITY_ATTRIBUTE}="${tier}"]${z}{${k.imp({ color: accent, border: `1px solid ${border}` })}}`;
  }
  css += `${k.root} [${RARITY_HEADER_ATTRIBUTE}][${RARITY_ATTRIBUTE}="mastered"]${z}{${k.imp({ border: "1px solid transparent", "border-image": `${INFINITY_LINE} 1` })}}`;
  if (k.library && k.box) {
    // 3.5.3: the root's marker on the root's own compound (3.5.2 wrote `:first-child:is(html[marker] *)`: an ancestor walk
    // for every first child in the document on every style pass, Library > Completed's 34 ms/s in the 3.5.2 tour).
    const art = `${k.root}[${COMPLETED_ATTRIBUTE}] ${k.library} ${k.box} > :first-child${z}`;
    css += `${art}{${k.imp({ position: "relative" })}}`
      + `${art}::after{${k.imp({ content: '""', position: "absolute", left: "0", right: "0", top: "0", bottom: "0", "pointer-events": "none", "z-index": "3", "border-radius": "inherit",
        background: `url(${JSON.stringify(MASTERY_CREST_URI)}) top 6px right 6px / 30px 30px no-repeat, ${INFINITY_LINE} left bottom / 100% 3px no-repeat` })}}`;
  }
  return css;
}

// The sheet in its own <style> (Core UI's sheet carries no colour ramps; the ladder's tiers need them), still scoped to
// Core UI's root so it is inert without Core UI. Written only when it changes.
// 3.5.3: placed before Core UI's own sheet (`before`). 3.5.2 appended it after, so Core UI's next pass found a stylesheet
// after its own (laterStylesheet) and moved its sheet of hundreds of KB to the end of <head>: a full re-parse and restyle
// of the document the first time each window opened Library > Completed or a game page.
export const ACHIEVEMENTS_SHEET_ID = "core-achievements-3502";
export function ensureAchievementsSheet(doc: any, css: string, before?: any): boolean {
  const head = doc?.head ?? doc?.documentElement;
  if (!head || !css) return false;
  let style: any = safe(() => doc.getElementById(ACHIEVEMENTS_SHEET_ID), null);
  if (!style) {
    style = safe(() => doc.createElement("style"), null);
    if (!style) return false;
    style.id = ACHIEVEMENTS_SHEET_ID;
    if (before && safe(() => before.parentNode === head, false)) safe(() => head.insertBefore(style, before), undefined);
    else safe(() => head.appendChild(style), undefined);
  } else if (before && safe(() => before.parentNode === head && !!(style.compareDocumentPosition(before) & 2), false)) {
    // Ours after Core UI's (an older build put it there): moved in front once, never Core UI's own sheet.
    safe(() => head.insertBefore(style, before), undefined);
  }
  if (style.textContent !== css) style.textContent = css;
  return true;
}
// The sheet's text for one pair of class-map selectors, built once (3.5.2 built it on every pass of a game page).
const sheetCache = new Map<string, string>();
export function achievementsSheetFor(k: { root: string; imp: (block: Record<string, string>) => string; library?: string; box?: string }): string {
  const key = `${k.root}|${k.library ?? ""}|${k.box ?? ""}`;
  let css = sheetCache.get(key);
  if (css === undefined) { css = achievements3502Css(k); if (sheetCache.size > 8) sheetCache.clear(); sheetCache.set(key, css); }
  return css;
}

// ---- Tour checks (coreUiChecks.ts pageChecks) ----
//   rarity3502     on a game page: what the ladder found (Steam cards and their tiers, the progress line, ROM rows). It
//                  never fails on an empty find (the markup is unproven); it records it, so the TV run says what Steam drew.
//   completed3502  on Library > Completed: the covers' art carries the crest and the Infinity bar (its ::after paints the
//                  bar); fails when covers are there and none paints it.
export type CheckResult3502A = { id: string; ok: boolean; why?: string; where?: string };
export function checks3502Achievements(doc: any, dom: { library?: string; capsule?: string } = {}): CheckResult3502A[] {
  const out: CheckResult3502A[] = [];
  try {
    const root = doc?.documentElement, view = doc?.defaultView;
    if (!root || !view) return out;
    if (safe(() => root.getAttribute("data-core-page"), null) === "game") {
      const tab = safe(() => root.getAttribute("data-core-game-tab"), null) ?? "";
      const cards = safe(() => Array.from(doc.querySelectorAll(`[${RARITY_CARD_ATTRIBUTE}]`)) as any[], [] as any[]);
      const count = (kind: string) => cards.filter(card => card.getAttribute(RARITY_CARD_ATTRIBUTE) === kind);
      const tiers = (list: any[]) => RARITY_TIERS.map(tier => [tier, list.filter(card => card.getAttribute(RARITY_ATTRIBUTE) === tier).length] as const).filter(([, n]) => n).map(([tier, n]) => `${tier} ${n}`).join(", ");
      const steam = count("steam"), rom = count("rom");
      const header = safe(() => !!doc.querySelector(`[${RARITY_HEADER_ATTRIBUTE}]`), false);
      if (tab === "yourstuff" || steam.length || rom.length)
        out.push({ id: "rarity3502", ok: true, where: `tab ${tab || "?"}: Steam cards ${steam.length}${steam.length ? ` (${tiers(steam)})` : ""}, ROM rows ${rom.length}${rom.length ? ` (${tiers(rom)})` : ""}${header ? ", 100% line" : ""}${!steam.length && !rom.length ? "; no achievement share line found on this page" : ""}`.slice(0, 220) });
    }
    if (safe(() => root.hasAttribute(COMPLETED_ATTRIBUTE), false) && dom.library && dom.capsule) {
      const arts = safe(() => (Array.from(doc.querySelectorAll(`${dom.library} ${dom.capsule} > :first-child`)) as any[]).slice(0, 24), [] as any[]);
      const painted = arts.filter(art => /gradient/i.test(String(safe(() => view.getComputedStyle(art, "::after").backgroundImage, "") ?? "")));
      if (arts.length) out.push(painted.length ? { id: "completed3502", ok: true, where: `${painted.length}/${arts.length} covers crowned` } : { id: "completed3502", ok: false, why: `none of ${arts.length} Completed covers carries the crest and Infinity bar` });
    }
  } catch { /* Checks only. */ }
  return out;
}
