// Core 3.5.1 (Mark V, docs/eternal/BACKUP.md): the pure half of Steam Settings > Core > Backup. What the agent answers
// (GET /core/backup/state through main.py core_backup_state) becomes the lines the page shows; every code the agent can
// answer has one plain sentence, and anything else reads as "Something went wrong", never as raw text.
import type { CoreBackupCopy } from "./coreBackupLocale";
import { fillBackup } from "./coreBackupLocale";

export type BackupInfo = { name: string; at: string; files: number; bytes: number; coreVersion?: string | null; cleaned?: number; leftOut?: number; unreadable?: number };
export type BackupState = {
  ok?: boolean; destination?: string | null; keep?: number; destinationProblem?: string | null;
  stage?: string; job?: string | null; progress?: number; error?: string | null;
  last?: BackupInfo | null; backups?: BackupInfo[]; gameRunning?: boolean;
  restore?: { name: string; ok: boolean; code: string; at: string; restored: number; unchanged: number; keptCurrent: number; safetyCopy: boolean } | null;
};

export const KEEP_CHOICES = [3, 5, 10] as const;
export const BACKUP_NAME = /^\d{8}-\d{6}-console$/;
export const RUNNING_STAGES = ["planning", "copying", "verifying", "stopping-steam", "handing-over"] as const;

// The sentence for an agent code.
export function backupErrorText(code: string | null | undefined, words: CoreBackupCopy): string {
  switch (code) {
    case "game-running": return words.gameRunning;
    case "busy": return words.busy;
    case "no-destination": return words.noPlace;
    case "empty": case "not-absolute": case "device-path": case "bad-characters": case "too-long": case "inside-source": return words.badPlace;
    case "unreachable": return words.unreachable;
    case "too-large": case "no-space": return words.noRoom;
    case "exists": case "verify-failed": case "write-failed": return words.copyFailed;
    case "damaged": case "unknown-backup": case "bad-manifest": return words.damaged;
    case "steam-running": case "agent-running": return words.steamOpen;
    case "partial": case "no-safety-copy": return words.partial;
    default: return words.unexpected;
  }
}

// "1.4 GB" in the user's language's digits.
export function formatBytes(bytes: number, locale = "en"): string {
  const value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const units = ["B", "KB", "MB", "GB", "TB"];
  let index = 0, amount = value;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index++; }
  const digits = index === 0 || amount >= 100 ? 0 : 1;
  let text: string;
  try { text = amount.toLocaleString(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }); } catch { text = amount.toFixed(digits); }
  return `${text} ${units[index]}`;
}

export function formatWhen(at: string | undefined | null, locale = "en"): string {
  const time = at ? Date.parse(at) : NaN;
  if (!Number.isFinite(time)) return "";
  try { return new Date(time).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }); } catch { return new Date(time).toISOString().slice(0, 16).replace("T", " "); }
}

export const isRunning = (state: BackupState | undefined) => !!state && (RUNNING_STAGES as readonly string[]).includes(String(state.stage));

// The header's line: the newest backup at the destination, else "No backup yet".
export function headerLine(state: BackupState | undefined, words: CoreBackupCopy, locale = "en"): string {
  const newest = state?.backups?.[0] ?? state?.last ?? null;
  return newest ? fillBackup(words.last, { date: formatWhen(newest.at, locale) }) : words.never;
}

// What the job line under "Back up now" says right now; empty when there is nothing to say.
export function jobLine(state: BackupState | undefined, words: CoreBackupCopy, locale = "en"): string {
  if (!state) return "";
  const pct = Math.round(Math.max(0, Math.min(1, Number(state.progress) || 0)) * 100);
  if (state.job === "restore") {
    if (state.stage === "verifying") return fillBackup(words.preparing, { pct });
    if (state.stage === "stopping-steam" || state.stage === "handing-over") return words.closingSteam;
  }
  if (state.stage === "planning" || state.stage === "copying") return fillBackup(words.copying, { pct: state.stage === "planning" ? 0 : pct });
  if (state.stage === "verifying") return fillBackup(words.checking, { pct });
  if (state.stage === "done" && state.last) return fillBackup(words.made, { files: state.last.files, size: formatBytes(state.last.bytes, locale) });
  if (state.stage === "failed") return backupErrorText(state.error, words);
  if (state.restore) return state.restore.ok ? fillBackup(words.restored, { n: state.restore.restored }) : backupErrorText(state.restore.code, words);
  return "";
}

export function backupLine(info: BackupInfo, words: CoreBackupCopy, locale = "en"): string {
  return fillBackup(words.backupLine, { files: info.files, size: formatBytes(info.bytes, locale), version: info.coreVersion ?? "?" });
}

// Whether "Back up now" can be pressed, and why not.
export function runBlock(state: BackupState | undefined): string | null {
  if (!state || state.ok !== true) return "unexpected";
  if (state.gameRunning) return "game-running";
  if (isRunning(state)) return "busy";
  if (!state.destination) return "no-destination";
  if (state.destinationProblem) return state.destinationProblem;
  return null;
}

// The next retention choice (the row cycles 3, 5, 10).
export function nextKeep(keep: number | undefined): number {
  const index = KEEP_CHOICES.indexOf(keep as any);
  return KEEP_CHOICES[(index + 1) % KEEP_CHOICES.length];
}
