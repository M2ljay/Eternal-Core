// Eternal Core 3.4.22 (QUEUE-3.4.15 Z13, Gemini: Health's badge read "1 need attention"): "N need(s) attention" with the
// plural form each of Core's 12 languages takes for N (Intl.PluralRules categories: one, few, many, other). Used by the
// Health header in Steam Settings (CoreSettings3420.tsx healthHeaderState) and by Quick Access's alert icon label
// (ControlCenter.tsx). English is the fallback; within a language, "other" is the fallback category. Self-contained:
// tests load it directly.

export type PluralForms = { one?: string; few?: string; many?: string; other: string };

export const ATTENTION_FORMS: Record<string, PluralForms> = {
  en: { one: "{n} needs attention", other: "{n} need attention" },
  it: { one: "{n} da controllare", other: "{n} da controllare" },
  es: { one: "{n} necesita atención", other: "{n} necesitan atención" },
  fr: { one: "{n} à vérifier", other: "{n} à vérifier" },
  de: { one: "{n} braucht Aufmerksamkeit", other: "{n} brauchen Aufmerksamkeit" },
  pt: { one: "{n} precisa de atenção", other: "{n} precisam de atenção" },
  // Ukrainian and Russian: one (1, 21, 31...), few (2-4, 22-24...), many (0, 5-20, 25-30...).
  uk: { one: "{n} потребує уваги", few: "{n} потребують уваги", many: "{n} потребують уваги", other: "{n} потребують уваги" },
  ru: { one: "{n} требует внимания", few: "{n} требуют внимания", many: "{n} требуют внимания", other: "{n} требуют внимания" },
  // Chinese, Japanese and Korean have no plural form; Hindi's verb does not change.
  zh: { other: "{n} 项需要注意" },
  ja: { other: "要確認 {n} 件" },
  ko: { other: "확인 필요 {n}개" },
  hi: { one: "{n} पर ध्यान दें", other: "{n} पर ध्यान दें" },
};

export const languageOf = (locale: string) => { const language = String(locale || "en").toLowerCase().split(/[-_]/)[0]; return language === "ua" ? "uk" : language; };

// The plural category of `n` in `language` (Intl), "other" when Intl cannot tell.
export function pluralCategory(language: string, n: number): keyof PluralForms {
  try { const category = new Intl.PluralRules(language).select(n); return (["one", "few", "many", "other"].includes(category) ? category : "other") as keyof PluralForms; }
  catch { return n === 1 ? "one" : "other"; }
}

export function pluralText(forms: Record<string, PluralForms>, locale: string, n: number): string {
  const language = languageOf(locale);
  const set = forms[language] ?? forms.en;
  const template = set[pluralCategory(forms[language] ? language : "en", n)] ?? set.other;
  return template.replace(/\{n\}/g, String(n));
}

export const attentionText = (locale: string, n: number) => pluralText(ATTENTION_FORMS, locale, n);
