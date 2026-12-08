// Eternal Core 3.4.23 (AC13, Vonn: Warp did not play on the TV at all on 3.4.22, and nothing on the PC said why).
// Every "Core launch:" line the launch screen writes (coreLaunchScreen.ts trace) goes to Core's notes (coreNotes.ts), so
// the next Core UI snapshot (Settings > Core UI > Save snapshot, or the UI Tour) carries the whole launch, and to a small
// ring in Big Picture's localStorage, so the lines of a launch survive Steam reloading its page: on the next start they
// are noted again as "Core launch (before reload): ...". Console lines from Big Picture never reach a file on the PC on
// their own (Decky writes only the Python backend's log), and main.py must stay byte-identical, so this is the way out.
//
// Self-contained apart from the store it is handed: tests/core3423-launch.test.mjs.

export const LAUNCH_LOG_KEY = "core.launch.log.v1";
export const LAUNCH_LOG_MAX = 40;
export type LaunchLogStore = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export type LaunchLogLine = { at: string; text: string };

export function readLaunchLog(store: LaunchLogStore | undefined): LaunchLogLine[] {
  try {
    const raw = store?.getItem(LAUNCH_LOG_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter(line => line && typeof line.text === "string" && typeof line.at === "string").slice(-LAUNCH_LOG_MAX) : [];
  } catch { return []; }
}

// Keeps a line (newest last, at most LAUNCH_LOG_MAX). Answers the list kept.
export function appendLaunchLog(store: LaunchLogStore | undefined, text: string, now: () => Date = () => new Date()): LaunchLogLine[] {
  const list = [...readLaunchLog(store), { at: now().toISOString(), text: String(text).slice(0, 300) }].slice(-LAUNCH_LOG_MAX);
  try { store?.setItem(LAUNCH_LOG_KEY, JSON.stringify(list)); } catch { /* Notes only. */ }
  return list;
}

// The logger the launch screen is given: each line noted under its own key (a launch's lines never replace each other),
// kept in the ring, and on the console.
export function createLaunchLogger(note: (key: string, text: string) => unknown, store: () => LaunchLogStore | undefined, now: () => Date = () => new Date()) {
  let seq = 0;
  const previous = readLaunchLog(store());
  // The last launch before this page started (the ring as it was), noted once, so a snapshot shows it even after a reload.
  previous.slice(-12).forEach((line, index) => { try { note(`launch-before:${index}`, `${line.text.replace(/^Core launch:/, "Core launch (before reload):")} @ ${line.at}`); } catch { /* Notes only. */ } });
  return (line: string) => {
    seq = (seq + 1) % 1000;
    try { note(`launch:${seq}`, `${line} @ ${now().toISOString()}`); } catch { /* Notes only. */ }
    appendLaunchLog(store(), line, now);
  };
}
