// Eternal Core 3.4.23 (AB1, QUEUE-3.4.15 "Tour 3.4.22": the Library's long tasks, ~350 ms/s on long tabs, 99% outside
// Core's own handlers): does Core's STYLESHEET make Steam's own work (style recalc and layout on every focus move)
// expensive? The UI Tour scrolls the same Library tab with Core's sheet as shipped, with it switched off, and with rule
// groups taken out (every :has(), every [class*=] substring match, every universal descendant rule, then halves of
// the sheet's named groups), and records frame timing and long tasks for each. This file holds the pure parts (the
// sheet's numbers, the filtered sheets, the verdict) and the DOM glue that switches a variant on and back off.
// Self-contained (no imports): tests load it alone.

export const CORE_SHEET_ID = "core-ui-style";
export const AB_SHEET_ID = "core-ui-style-ab";
// Steps down (and as many back up) per variant.
export const AB_STEPS = 10;
// How long a variant is left to settle (Steam's style recalc after the sheet changes) before it is measured.
export const AB_SETTLE_MS = 900;
// The verdict's threshold: a variant whose long tasks per second fall below this share of the full sheet's is "cheaper".
export const AB_CHEAPER_SHARE = 0.7;

export type RuleKind = "has" | "substring" | "universal" | "pseudo" | "is";
export type SheetRule = { text: string; selector: string; group: string; media?: string };
export type SheetStats = { bytes: number; rules: number; selectors: number; groups: number;
  kinds: Record<RuleKind, number>; topGroups: string[] };
export type StyleVariant = { name: string; drop?: RuleKind[]; groups?: string[]; off?: boolean };

// ---- Pure ----

// Splits a stylesheet into its style rules (selector + block), each tagged with the named group it sits under (the
// `/* id */` comment buildCoreUiCss writes before each rule group) and its @media condition. Other at-rules (@keyframes,
// @layer, @font-face) are kept whole with an empty selector, so a filtered sheet still holds them.
export function splitRules(css: string): SheetRule[] {
  const out: SheetRule[] = [];
  let group = "", i = 0;
  const text = String(css ?? "");
  const block = (from: number): number => {
    let depth = 0;
    for (let j = from; j < text.length; j++) {
      const c = text[j];
      if (c === "/" && text[j + 1] === "*") { const end = text.indexOf("*/", j + 2); j = end < 0 ? text.length : end + 1; continue; }
      if (c === '"' || c === "'") { const end = text.indexOf(c, j + 1); j = end < 0 ? text.length : end; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) return j; }
    }
    return text.length - 1;
  };
  const scan = (start: number, stop: number, media?: string) => {
    let k = start;
    while (k < stop) {
      while (k < stop && /\s/.test(text[k])) k++;
      if (k >= stop) break;
      if (text[k] === "/" && text[k + 1] === "*") {
        const end = text.indexOf("*/", k + 2);
        const body = text.slice(k + 2, end < 0 ? stop : end).trim();
        if (!media && /^[\w-]+$/.test(body)) group = body;
        k = end < 0 ? stop : end + 2;
        continue;
      }
      const open = text.indexOf("{", k);
      if (open < 0 || open >= stop) break;
      const head = text.slice(k, open).trim();
      const close = block(open);
      if (/^@media/i.test(head)) { scan(open + 1, close, head); k = close + 1; continue; }
      out.push({ text: text.slice(k, close + 1), selector: head.startsWith("@") ? "" : head, group, ...(media ? { media } : {}) });
      k = close + 1;
    }
  };
  i = 0;
  scan(i, text.length);
  return out;
}

// The kinds a selector list holds (one rule can be several kinds).
export function selectorKinds(selector: string): RuleKind[] {
  const kinds: RuleKind[] = [];
  if (/:has\(/.test(selector)) kinds.push("has");
  if (/\[class[*^$]=/.test(selector)) kinds.push("substring");
  // A universal descendant: "X *", "X > *", "X *::after" (never "*" inside an attribute value).
  if (/(^|[\s>+~,(])\*(?=$|[\s,:)>+~.[#])/.test(selector.replace(/\[[^\]]*\]/g, "[]"))) kinds.push("universal");
  if (/::(before|after|placeholder|-webkit-)/.test(selector)) kinds.push("pseudo");
  if (/:(is|where|not)\(/.test(selector)) kinds.push("is");
  return kinds;
}
const countSelectors = (selector: string) => {
  let depth = 0, n = selector.trim() ? 1 : 0;
  for (const c of selector) { if (c === "(" || c === "[") depth++; else if (c === ")" || c === "]") depth--; else if (c === "," && depth === 0) n++; }
  return n;
};

// The sheet's size and its selectors by kind (a selector list counts once per selector in it).
export function sheetStats(css: string): SheetStats {
  const rules = splitRules(css);
  const kinds: Record<RuleKind, number> = { has: 0, substring: 0, universal: 0, pseudo: 0, is: 0 };
  let selectors = 0;
  const bySize = new Map<string, number>();
  for (const rule of rules) {
    if (!rule.selector) continue;
    const n = countSelectors(rule.selector);
    selectors += n;
    for (const kind of selectorKinds(rule.selector)) kinds[kind] += n;
    bySize.set(rule.group || "(none)", (bySize.get(rule.group || "(none)") ?? 0) + rule.text.length);
  }
  return { bytes: new TextEncoder().encode(String(css ?? "")).length, rules: rules.length, selectors, groups: bySize.size, kinds,
    topGroups: [...bySize.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, size]) => `${name} ${Math.round(size / 1024)} KB`) };
}

// The named groups of a sheet, in order.
export function sheetGroups(css: string): string[] {
  const seen: string[] = [];
  for (const rule of splitRules(css)) if (rule.group && !seen.includes(rule.group)) seen.push(rule.group);
  return seen;
}

// The sheet without the rules a variant drops (by kind, or by group). Kept rules keep their @media.
export function filterSheet(css: string, variant: StyleVariant): string {
  const drop = new Set(variant.drop ?? []), groups = new Set(variant.groups ?? []);
  const kept = splitRules(css).filter(rule => {
    if (rule.group && groups.has(rule.group)) return false;
    if (rule.selector && selectorKinds(rule.selector).some(kind => drop.has(kind))) return false;
    return true;
  });
  return kept.map(rule => rule.media ? `${rule.media}{${rule.text}}` : rule.text).join("");
}

export const AB_KIND_VARIANTS: StyleVariant[] = [
  { name: "core" },
  { name: "off", off: true },
  { name: "no-has", drop: ["has"] },
  { name: "no-substring", drop: ["substring"] },
  { name: "no-universal", drop: ["universal"] },
];

export type AbResult = { name: string; ms: number; frames: number; p95Ms: number; over33: number; longTasks: number; longTaskMs: number; longTaskCoreMs?: number; groups?: string[];
  // 3.5.7: the longest frame, and how many runs an averaged result stands for.
  longestMs?: number; runs?: number };
// 3.5.7 (coordinator item 3): the A/B gave the same answer twice (3.5.5 and 3.5.6: "no-universal" and "off" with the
// cleanest longest frame, 8.5 ms), but the first variant walked pays a penalty (covers loaded for the first time), so one
// run in one order proves nothing. Each variant is now walked twice, the second round in the reverse order, and judged on
// the average of its two runs. The rounds, in order (each variant with its round, 1 or 2):
export function abRounds<T extends { name: string }>(variants: T[]): Array<{ variant: T; round: 1 | 2 }> {
  return [...variants.map(variant => ({ variant, round: 1 as const })), ...[...variants].reverse().map(variant => ({ variant, round: 2 as const }))];
}
// One result per variant name: the runs' times, frames and long tasks summed, p95 and the longest frame averaged.
export function abAverage(results: AbResult[]): AbResult[] {
  const byName = new Map<string, AbResult[]>();
  for (const result of results) { const list = byName.get(result.name) ?? []; list.push(result); byName.set(result.name, list); }
  return [...byName.entries()].map(([name, runs]) => {
    const measured = runs.filter(run => run.frames > 0);
    const use = measured.length ? measured : runs;
    const mean = (pick: (r: AbResult) => number | undefined) => { const values = use.map(pick).filter((v): v is number => typeof v === "number" && Number.isFinite(v)); return values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length * 10) / 10 : undefined; };
    const sum = (pick: (r: AbResult) => number) => use.reduce((total, r) => total + (pick(r) || 0), 0);
    const core = use.some(r => r.longTaskCoreMs !== undefined) ? { longTaskCoreMs: sum(r => r.longTaskCoreMs ?? 0) } : {};
    const longest = mean(r => r.longestMs);
    return { name, ms: sum(r => r.ms), frames: sum(r => r.frames), p95Ms: mean(r => r.p95Ms) ?? 0, over33: sum(r => r.over33), longTasks: sum(r => r.longTasks), longTaskMs: sum(r => r.longTaskMs),
      ...core, ...(longest !== undefined ? { longestMs: longest } : {}), ...(use[0]?.groups ? { groups: use[0].groups } : {}), runs: use.length };
  });
}
// The averages in one line: each variant's long tasks a second, p95 and longest frame over its runs.
export function abAverageLine(averaged: AbResult[]): string {
  const parts = averaged.filter(r => r.frames > 0).map(r => `${r.name} ${longPerS(r)} ms/s, p95 ${r.p95Ms} ms${r.longestMs !== undefined ? `, longest ${r.longestMs} ms` : ""}${r.runs ? ` (${r.runs} runs)` : ""}`);
  return parts.length ? `style A/B averages: ${parts.join("; ")}` : "style A/B averages: none measured";
}
// Long-task time per second of a measured variant.
export const longPerS = (r: AbResult) => r.ms > 0 ? Math.round(r.longTaskMs / (r.ms / 1000)) : 0;

// The verdict, in one plain line. `core` is the full sheet's run (the first, and the last again when measured twice).
export function abVerdict(results: AbResult[]): { line: string; steams: boolean; cheapest?: string } {
  const core = results.filter(r => r.name === "core" && r.frames > 0);
  const off = results.find(r => r.name === "off" && r.frames > 0);
  if (!core.length || !off) return { line: "style A/B: not measured (no walk with and without Core's sheet)", steams: false };
  const base = Math.round(core.reduce((sum, r) => sum + longPerS(r), 0) / core.length);
  const offRate = longPerS(off);
  const others = results.filter(r => r.name !== "core" && r.name !== "off" && r.frames > 0);
  const cheapest = others.sort((a, b) => longPerS(a) - longPerS(b))[0];
  const steams = !(offRate < base * AB_CHEAPER_SHARE);
  const head = `style A/B: long tasks ${base} ms/s with Core's sheet, ${offRate} ms/s without (p95 ${Math.round(core[0].p95Ms)} vs ${Math.round(off.p95Ms)} ms)`;
  if (steams) return { line: `${head}: the long tasks are Steam's own (they stay with Core's sheet off)`, steams: true };
  const named = cheapest && longPerS(cheapest) < base * AB_CHEAPER_SHARE ? `; cheapest without ${cheapest.groups?.length ? cheapest.groups.slice(0, 4).join(", ") + (cheapest.groups.length > 4 ? ` (+${cheapest.groups.length - 4})` : "") : cheapest.name}: ${longPerS(cheapest)} ms/s` : "; no single group explains it";
  return { line: `${head}: Core's sheet makes Steam's work expensive${named}`, steams: false, cheapest: cheapest?.name };
}

// The next bisection: of two halves of `groups`, the one whose removal was cheaper (a lower long-task rate) is split
// again. Pure; undefined when the halves were not both measured or differ by too little to tell.
export function bisectNext(groups: string[], left: AbResult | undefined, right: AbResult | undefined): string[] | undefined {
  if (!left || !right || groups.length < 2) return undefined;
  const a = longPerS(left), b = longPerS(right);
  if (Math.abs(a - b) < Math.max(10, Math.max(a, b) * 0.15)) return undefined;
  return a < b ? left.groups : right.groups;
}

// ---- DOM ----

// Switches a variant on in `doc`: "off" disables Core's sheet; a filtered variant disables it and puts the filtered copy
// just before it. Answers false when Core's sheet is not in the document. `restoreStyleVariant` always undoes it.
export function applyStyleVariant(doc: any, variant: StyleVariant): boolean {
  try {
    const sheet = doc?.getElementById?.(CORE_SHEET_ID);
    if (!sheet) return false;
    restoreStyleVariant(doc);
    if (!variant.off && !variant.drop?.length && !variant.groups?.length) return true;
    sheet.media = "not all";
    if (variant.off) return true;
    const copy = doc.createElement("style");
    copy.id = AB_SHEET_ID;
    copy.textContent = filterSheet(String(sheet.textContent ?? ""), variant);
    sheet.parentNode?.insertBefore(copy, sheet);
    return true;
  } catch { return false; }
}
export function restoreStyleVariant(doc: any): void {
  try { doc?.getElementById?.(AB_SHEET_ID)?.remove?.(); } catch { /* Gone. */ }
  try { const sheet = doc?.getElementById?.(CORE_SHEET_ID); if (sheet && sheet.media) sheet.media = ""; } catch { /* Gone. */ }
}
export function coreSheetText(doc: any): string {
  try { return String(doc?.getElementById?.(CORE_SHEET_ID)?.textContent ?? ""); } catch { return ""; }
}
