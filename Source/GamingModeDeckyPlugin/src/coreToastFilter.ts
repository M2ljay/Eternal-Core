// Eternal Core 3.3.15 (QAM review Q9, Vonn's decisions): what goes into Steam's notification history from Decky toasts.
// Every plugin's toast passes through Decky's one toaster (window.DeckyPluginLoader.toaster); Core wraps its toast():
// - Decky's own "Unsupported Installation! No official support will be provided." (Windows Decky) is never shown;
// - the same title and body again within DUPLICATE_WINDOW_MS is dropped ("3 new VR releases" at 4:13 and 4:17 was Forge
//   toasting its unseen releases again after a reload: Forge's repo is fixed separately, this catches every plugin);
// - a progress line ("Restarting plugin services...", ending in "..." or "…") is shown but not kept: it expires from
//   the history after TRANSIENT_MS, so only outcomes stay;
// - 3.4.6: a routine outcome ("Library up to date", "No changes") is never shown (isRoutineToast).
// Pure decision (toastDecision) plus a guarded installer; nothing here reads more than a toast's own title and body.

export const DUPLICATE_WINDOW_MS = 6 * 60 * 60 * 1000;
export const TRANSIENT_MS = 10_000;
export const TOAST_MEMORY_KEY = "core.toasts.seen";
const UNSUPPORTED_TITLE = /^\s*unsupported installation!?\s*$/i;
const UNSUPPORTED_BODY = /no official support/i;
const PROGRESS = /(\.\.\.|…)\s*$/;
// 3.4.6 (queue 1: "The Collector · Library up to date" again and again): a routine outcome (nothing changed, already up
// to date, nothing to sync) is no news on a console: it is never shown, from any plugin, in any of Core's languages
// that plugins toast in (English is what The Collector and most plugins write).
export const ROUTINE_TOAST = [
  /\b(?:already\s+)?up[\s-]to[\s-]date\b/i,
  /\bno\s+(?:new\s+)?(?:changes|updates?)(?:\s+(?:found|available|needed))?\b/i,
  /\bnothing\s+(?:new|changed|to\s+(?:sync|update|do))\b/i,
  /\b(?:sync|synced|synchronised|synchronized)\b[^.]*\b(?:0|no)\s+(?:changes|games|roms|items)\b/i,
  /(?:^|[\s·:,-])(?:è aggiornat[ao]|nessuna modifica|est à jour|aucun changement|está actualizad[ao]|sin cambios|ist aktuell|keine änderungen|está atualizad[ao]|sem alterações)(?=$|[\s.!,·])/i,
];
export function isRoutineToast(title: string, body: string): boolean {
  const text = `${title} ${body}`.replace(/\s+/g, " ").trim();
  if (!text) return false;
  return ROUTINE_TOAST.some(pattern => pattern.test(text));
}

export function toastText(node: any, depth = 0): string {
  if (depth > 6 || node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(child => toastText(child, depth + 1)).join("");
  return toastText(node?.props?.children, depth + 1);
}

export type ToastDecision = "drop" | "transient" | "keep";
export function toastDecision(data: any, seen: Map<string, number>, now: number): ToastDecision {
  const title = toastText(data?.title).trim(), body = toastText(data?.body).trim();
  if (UNSUPPORTED_TITLE.test(title) && UNSUPPORTED_BODY.test(body)) return "drop";
  if (isRoutineToast(title, body)) return "drop";
  const key = `${title}\n${body}`;
  const last = seen.get(key);
  if (title && last !== undefined && now - last >= 0 && now - last < DUPLICATE_WINDOW_MS) return "drop";
  seen.set(key, now);
  if (PROGRESS.test(body) || (!body && PROGRESS.test(title))) return "transient";
  return "keep";
}

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void } | undefined;
function readSeen(store: Store, now: number): Map<string, number> {
  const seen = new Map<string, number>();
  try {
    const raw = JSON.parse(store?.getItem(TOAST_MEMORY_KEY) ?? "[]");
    for (const [key, at] of Array.isArray(raw) ? raw : []) if (typeof key === "string" && Number.isFinite(at) && now - at < DUPLICATE_WINDOW_MS) seen.set(key, at);
  } catch { /* Nothing remembered. */ }
  return seen;
}
function writeSeen(store: Store, seen: Map<string, number>) {
  try { store?.setItem(TOAST_MEMORY_KEY, JSON.stringify(Array.from(seen.entries()).slice(-50))); } catch { /* Session only. */ }
}

// Wraps the shared toaster's toast(); answers the undo, or undefined when there is no toaster to wrap.
// 3.4.15 (item 27): quiet, Do not disturb (coreDoNotDisturb.ts): while it answers true no plugin toast is shown.
// 3.5.5: `rewrite` (core3505ErrorsRuntime.ts rewritePluginToast) sees every toast that is kept: a raw error in its body comes
// back as Core's plain line, and null drops it (a repeat inside the dedupe window or past the rate limit).
export function installToastFilter(host: any, store: Store, now: () => number = () => Date.now(), quiet: () => boolean = () => false, rewrite?: (data: any) => any): (() => void) | undefined {
  const toaster = host?.DeckyPluginLoader?.toaster;
  const original = toaster?.toast;
  if (!toaster || typeof original !== "function") return undefined;
  const seen = readSeen(store, now());
  const wrapper = function (this: any, data: any) {
    let decision: ToastDecision = "keep";
    try { decision = toastDecision(data, seen, now()); writeSeen(store, seen); } catch { decision = "keep"; }
    try { if (quiet()) decision = "drop"; } catch { /* Shown. */ }
    if (decision === "drop") return { data, dismiss() {} };
    let next = decision === "transient" && data && typeof data === "object" && !data.expiration ? { ...data, expiration: TRANSIENT_MS } : data;
    if (rewrite) { try { next = rewrite(next); } catch { /* As it was. */ } if (next === null) return { data, dismiss() {} }; }
    return original.call(this, next);
  };
  (wrapper as any).__coreToastFilter = true;
  try { toaster.toast = wrapper; } catch { return undefined; }
  return () => { try { if (toaster.toast === wrapper) toaster.toast = original; } catch { /* Gone with the loader. */ } };
}
