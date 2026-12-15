// Eternal Core 3.5.7 (Mark V resilience, docs/eternal/ROADMAP.md: "a crash lands on a branded recovery screen with one
// fix"): the pure half of Core's recovery screen (CoreRecovery.tsx). When one of Core's own pages or Quick Access tabs
// throws while drawing, Steam's raw error page (stack trace, "Something went wrong") never shows: Core draws its own
// screen in its palette with one plain sentence and exactly one fix. No error text, stack, file or plugin name ever
// reaches the screen; the error goes to the log only.
//
// The one fix: "Open it again" (the page is drawn afresh). If the same page fails again within REPEAT_MS of being opened
// again, opening it again cannot help, so the one fix becomes "Go to Home".
// Pure, no imports (tests/core3507-recovery.test.mjs loads it alone).

export const RECOVERY_LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"] as const;
export const REPEAT_MS = 10_000;
export type RecoveryFix = "retry" | "home";
type Words = { title: string; line: string; retry: string; home: string; again: string };

const WORDS: Record<(typeof RECOVERY_LANGUAGES)[number], Words> = {
  en: { title: "This page stopped", line: "Core caught the problem. Nothing was lost.", retry: "Open it again", home: "Go to Home", again: "It stopped again. Home is a safe place to start from." },
  it: { title: "Questa pagina si è fermata", line: "Core ha bloccato il problema. Non si è perso nulla.", retry: "Riaprila", home: "Vai alla Home", again: "Si è fermata di nuovo. Riparti dalla Home." },
  es: { title: "Esta página se detuvo", line: "Core detectó el problema. No se ha perdido nada.", retry: "Abrirla de nuevo", home: "Ir al inicio", again: "Se detuvo otra vez. Empieza desde el inicio." },
  fr: { title: "Cette page s'est arrêtée", line: "Core a intercepté le problème. Rien n'est perdu.", retry: "La rouvrir", home: "Aller à l'accueil", again: "Elle s'est encore arrêtée. Repars de l'accueil." },
  de: { title: "Diese Seite wurde angehalten", line: "Core hat das Problem abgefangen. Nichts ist verloren.", retry: "Erneut öffnen", home: "Zur Startseite", again: "Sie wurde erneut angehalten. Starte von der Startseite." },
  pt: { title: "Esta página parou", line: "O Core apanhou o problema. Nada se perdeu.", retry: "Abrir de novo", home: "Ir para o início", again: "Parou outra vez. Comece pelo início." },
  uk: { title: "Ця сторінка зупинилася", line: "Core перехопив проблему. Нічого не втрачено.", retry: "Відкрити знову", home: "На головну", again: "Вона знову зупинилася. Почніть із головної." },
  ru: { title: "Эта страница остановилась", line: "Core перехватил проблему. Ничего не потеряно.", retry: "Открыть снова", home: "На главную", again: "Она снова остановилась. Начните с главной." },
  zh: { title: "此页面已停止", line: "Core 已拦截问题，没有丢失任何内容。", retry: "重新打开", home: "回到主页", again: "页面再次停止。请从主页重新开始。" },
  ja: { title: "このページが停止しました", line: "Core が問題を受け止めました。失われたものはありません。", retry: "もう一度開く", home: "ホームへ", again: "再び停止しました。ホームから始めてください。" },
  ko: { title: "이 페이지가 멈췄습니다", line: "Core가 문제를 잡았습니다. 잃어버린 것은 없습니다.", retry: "다시 열기", home: "홈으로", again: "다시 멈췄습니다. 홈에서 시작하세요." },
  hi: { title: "यह पेज रुक गया", line: "Core ने समस्या को संभाल लिया। कुछ भी नहीं खोया।", retry: "फिर से खोलें", home: "होम पर जाएँ", again: "यह फिर रुक गया। होम से शुरू करें।" },
};

export function recoveryWords(locale: string | undefined): Words {
  const key = String(locale ?? "en").toLowerCase().split(/[-_]/)[0] as keyof typeof WORDS;
  return WORDS[key] ?? WORDS.en;
}

// The one fix for a failure at `failedAt`, given when the page was last opened again by the user (undefined: never).
export function recoveryFix(failedAt: number, retriedAt: number | undefined): RecoveryFix {
  return retriedAt !== undefined && Number.isFinite(retriedAt) && failedAt - retriedAt >= 0 && failedAt - retriedAt < REPEAT_MS ? "home" : "retry";
}

// The log line: the page's name and the error's type only (never its message, which may hold a path or a key).
export function recoveryLogLine(page: string, error: unknown): string {
  const safePage = /^[A-Za-z0-9 _.-]{1,40}$/.test(page) ? page : "page";
  const kind = error && typeof error === "object" && typeof (error as any).name === "string" && /^[A-Za-z]{1,40}$/.test((error as any).name) ? (error as any).name : "Error";
  return `[Core] ${safePage} stopped (${kind}); Core's recovery screen is shown`;
}
