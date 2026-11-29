// Eternal Core 3.3.12 (second pass, the Notifications board): a toast never shows a raw error, only a short human line.
// Core's toasts that used to print an exception's text (a failed mode switch, a Core command that did not answer) pass
// it through here first; a line that reads as a person wrote it is kept.

const RAW = /(\b(?:error|exception|traceback|errno|econn\w*|etimedout|http\s*\d{3}|status\s*\d{3}|undefined|null|nan)\b|\bat\s+\S+\s*\(|[{}[\]<>]|\w+\.\w+\(|:\d+:\d+|\\|\/[\w.-]+\/|0x[0-9a-f]+)/i;

export function isRawError(text: unknown): boolean {
  const line = String(text ?? "").trim();
  return !line || line.length > 140 || line.includes("\n") || RAW.test(line);
}

// The body a Core toast shows: `text` when it reads as a sentence, otherwise `fallback`.
export function humanToastBody(text: unknown, fallback: string): string {
  if (text instanceof Error) return isRawError(text.message) ? fallback : text.message;
  return isRawError(text) ? fallback : String(text).trim();
}
