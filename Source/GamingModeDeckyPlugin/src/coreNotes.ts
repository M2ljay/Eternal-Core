// Eternal Core 3.3.13: Core's diagnostic lines, kept for the Core UI snapshot.
//
// Console lines from Core's Big Picture code never reach a file on the PC (Decky writes only the Python backend's
// log), so a TV test could not tell us what Core saw: the power menu's tokens, why Steam's game menu was not opened,
// what the Settings guard found. Each note is logged to the console as before and kept here (newest last, at most
// NOTES_MAX); the snapshot writes them under "notes". A key is noted once per session unless its text changes.
//
// Self-contained (no imports): tests load it directly.

export const NOTES_MAX = 80;
export type CoreNote = { at: string; key: string; text: string };

const KEY = Symbol.for("core.ui.notes");
type Store = { list: CoreNote[]; last: Map<string, string> };
function store(): Store {
  const host: any = typeof window === "undefined" ? globalThis : window;
  return (host[KEY] ||= { list: [], last: new Map() });
}

// Notes a line. Answers false when the same key already holds the same text (nothing new to say).
export function coreNote(key: string, text: string, now: () => Date = () => new Date()): boolean {
  const notes = store();
  if (notes.last.get(key) === text) return false;
  notes.last.set(key, text);
  notes.list.push({ at: now().toISOString(), key, text: String(text).slice(0, 600) });
  if (notes.list.length > NOTES_MAX) notes.list.splice(0, notes.list.length - NOTES_MAX);
  try { console.info(text); } catch { /* No console. */ }
  return true;
}

export function coreNotes(): CoreNote[] {
  return store().list.slice();
}

export function clearCoreNotes(): void {
  const notes = store();
  notes.list.length = 0;
  notes.last.clear();
}
