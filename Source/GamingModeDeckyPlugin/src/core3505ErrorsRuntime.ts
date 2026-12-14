// Eternal Core 3.5.5: plain-English error toasts, the wiring (core3505Errors.ts holds the pure half). The one place a
// raw error becomes a toast: reportError(raw, context) classifies it, dedupes and rate-limits it, and shows Core's line
// through Core's toast sender (coreFoldRuntime.ts showCoreToast), or Steam's toaster with a press that asks Jarvis when
// Core does not draw toasts. A plugin's own raw-error toast is rewritten on its way through Decky's toaster
// (coreToastFilter.ts, rewritePluginToast). Ask Jarvis sends Jarvis the code, the page, what Core was doing and the last
// log lines, redacted twice (main.py core_error_context, then redactLines here), opens Jarvis's Quick Access tab where
// the answer shows, and toasts the first line of his suggestion.
import { DFL, toaster } from "./decky";
import { call } from "./controlBackend";
import { logToAgent } from "./api";
import { showCoreToast } from "./coreFoldRuntime";
import { jarvisMenuStore } from "./jarvisPresence";
import { createErrorReporter, registerRecentErrors, errorLine3505, errorToastPayload, errorWords3505, isRawPluginError, jarvisErrorPrompt, type ErrorContext, type ErrorEntry, type ErrorReporter } from "./core3505Errors";

const host = () => window as any;
const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };
const JARVIS_TAB = 0x4A5256;
let localeOf: () => string = () => "en";
let jarvisReady: () => boolean = () => false;

// The route on screen (Big Picture's history), else the document's own path.
export function currentPage(): string {
  return safe(() => String((DFL as any)?.Router?.WindowStore?.GamepadUIMainWindowInstance?.m_history?.location?.pathname ?? ""), "") || safe(() => String(window.location.pathname ?? ""), "");
}
let reporter: ErrorReporter | undefined;
export function errorReporter(): ErrorReporter {
  reporter ??= createErrorReporter({
    now: () => Date.now(),
    page: currentPage,
    log: line => { try { logToAgent(line); } catch { /* Diagnostics only. */ } },
    show: entry => { void showEntry(entry); },
  });
  return reporter;
}
async function showEntry(entry: ErrorEntry) {
  const locale = safe(localeOf, "en");
  const jarvis = safe(jarvisReady, false);
  const payload = errorToastPayload(entry, locale, jarvis);
  let result = "failed";
  try { result = await showCoreToast(payload); } catch { result = "failed"; }
  if (result === "shown" || result === "fallback") return;
  // Core's toast window is not drawing: Steam's toaster, where a press asks Jarvis.
  try {
    toaster.toast({ title: payload.title, body: `${errorLine3505(entry.key, entry.code, locale)} · ${entry.code}`, duration: 6000, coreError: true,
      ...(jarvis ? { onClick: () => { void askJarvisAbout(entry); } } : {}) } as any);
  } catch { /* The entry is in Health's list. */ }
}
export function reportError(raw: unknown, context: ErrorContext = {}) {
  try { return errorReporter().report(raw, context); } catch { return undefined; }
}
export function installErrorToasts(locale: () => string, jarvis: () => boolean): () => void {
  localeOf = locale; jarvisReady = jarvis;
  const reporter = errorReporter();
  const stopRecent = registerRecentErrors(() => reporter.recent());
  return () => { stopRecent(); localeOf = () => "en"; jarvisReady = () => false; };
}

// Decky's toaster, for every plugin (coreToastFilter.ts calls this on each toast it keeps): a raw error in the body becomes
// Core's line with its code, counted with Core's own; a repeat inside the dedupe window, or past the rate limit, is
// dropped (null). Anything else passes untouched.
export function rewritePluginToast(data: any, text: (node: any) => string): any | null {
  try {
    if (!data || typeof data !== "object") return data;
    // Core's own error toast (Steam's toaster while Core's window is not drawing) is already in Core's words.
    if (data.coreError === true) return data;
    const body = text(data.body).trim();
    if (!isRawPluginError(body)) return data;
    const title = text(data.title).trim().slice(0, 40);
    const outcome = errorReporter().report(body, { source: "plugin", action: title ? `${title} toast` : "plugin toast" }, { external: true });
    if (outcome.toast !== "shown") return null;
    const locale = safe(localeOf, "en");
    const line = errorLine3505(outcome.entry.key, outcome.entry.code, locale);
    const jarvis = safe(jarvisReady, false);
    return { ...data, body: `${line} · ${outcome.entry.code}`, ...(jarvis && typeof data.onClick !== "function" ? { onClick: () => { void askJarvisAbout(outcome.entry); } } : {}) };
  } catch { return data; }
}

// ---- Ask Jarvis about an error ----

export type ErrorContextAnswer = { ok?: boolean; lines?: unknown; home?: unknown };
export async function askJarvisAbout(entry: ErrorEntry): Promise<string | undefined> {
  const words = errorWords3505(safe(localeOf, "en"));
  let context: ErrorContextAnswer | undefined;
  try { context = await Promise.race([call<[], ErrorContextAnswer>("core_error_context"), new Promise<undefined>(done => setTimeout(() => done(undefined), 4000))]); } catch { context = undefined; }
  const home = typeof context?.home === "string" ? context.home : undefined;
  const prompt = jarvisErrorPrompt(entry, context?.lines ?? [], home);
  try {
    const store = jarvisMenuStore(host().SteamUIStore?.WindowStore ?? (DFL as any).Router?.WindowStore, 0);
    if (typeof store?.OpenQuickAccessMenu === "function") store.OpenQuickAccessMenu(JARVIS_TAB);
    else (DFL as any).Navigation?.OpenQuickAccessMenu?.(JARVIS_TAB);
  } catch { /* The toast below still answers. */ }
  try {
    const answer: any = await call<[string, boolean], any>("core_jarvis_chat", prompt, false);
    const text = typeof answer?.text === "string" ? answer.text.replace(/\s+/g, " ").trim() : "";
    if (text) {
      void showCoreToast({ title: words.jarvisSays, body: text.slice(0, 220), tone: "jarvis", kind: "system" }).catch(() => {});
      return text;
    }
  } catch { /* Below. */ }
  void showCoreToast({ title: words.jarvisSays, body: words.askFailed, tone: "jarvis", kind: "system" }).catch(() => {});
  return undefined;
}
