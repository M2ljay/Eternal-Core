// Eternal Core 3.4.3 (docs/eternal/UPDATES.md): updates from the TV, never the desktop.
//
// - The agent's answer about Core (GET /core/update/state, MarkIIIHost.CoreUpdate.cs) and the forks' rows
//   (forkUpdates.ts) become one list of what is waiting.
// - One combined notification for everything waiting ("Updates available: Core 3.4.3, The Collector 0.34.0"), once per
//   version per product, never during a game; pressing it opens Core Settings > Updates in Big Picture.
// - Core checks while it runs: shortly after Big Picture starts, every CHECK_INTERVAL_MS (jittered), on wake from sleep
//   (Steam's resume event, or the clock jumping ahead) and on returning to Home after a game.
//
// Pure on purpose (the agent, the clock, Steam and storage are passed in): tests/core343.test.mjs.

import type { ForkRow } from "./forkUpdates";

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
const text = (value: unknown, max = 80) => typeof value === "string" ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, max) : "";

export type CoreUpdateStage = "idle" | "downloading" | "verifying" | "starting" | "failed";
export type CoreUpdateOutcome = { version: string; from?: string; ok: boolean; error?: string; rollback: boolean };
export type CoreUpdateView = {
  current: string; known: boolean; available: boolean; version?: string; notes?: string; size: number;
  installable: boolean; blocked?: string; stage: CoreUpdateStage; progress: number; error?: string; installing?: string;
  gameRunning: boolean; result?: CoreUpdateOutcome; previous?: string;
  // Mark IV safety net (docs/eternal/SAFETY-NET.md): the settings saved while the previous Core was installed (going back
  // can bring them too), and the last restore's outcome.
  previousData?: { at: string }; dataRestore?: { ok: boolean; code: string; at: string; rollback: boolean };
};
const STAGES: CoreUpdateStage[] = ["idle", "downloading", "verifying", "starting", "failed"];
// The codes the agent and the setup answer; anything else is "unexpected" (never raw text on screen).
export const ERROR_CODES = ["none", "game-running", "busy", "offline", "no-installer", "no-digest", "not-newer", "download", "size", "sha256", "not-setup",
  "start-failed", "damaged", "older", "files-in-use", "access-denied", "package", "agent", "unexpected"] as const;
export type ErrorCode = typeof ERROR_CODES[number];
const code = (value: unknown): ErrorCode | undefined => value === undefined || value === null || value === "" ? undefined
  : (ERROR_CODES as readonly string[]).includes(value as string) ? value as ErrorCode : "unexpected";

// Release notes as plain text for the TV: Markdown and the release feed's HTML reduced to lines, bounded.
export function plainNotes(raw: unknown, max = 4000): string {
  let value = typeof raw === "string" ? raw : "";
  value = value.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|h\d|div)>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return value.length > max ? value.slice(0, max).replace(/\s+\S*$/, "") + "…" : value;
}

export function parseCoreUpdate(answer: unknown): CoreUpdateView | undefined {
  const value = answer as any;
  if (!value || typeof value !== "object" || !VERSION.test(text(value.current, 20))) return undefined;
  const version = text(value.version, 20);
  const available = value.available === true && VERSION.test(version);
  const result = value.result && typeof value.result === "object" && VERSION.test(text(value.result.version, 20)) ? {
    version: text(value.result.version, 20), ok: value.result.ok === true, rollback: value.result.rollback === true,
    ...(VERSION.test(text(value.result.from, 20)) ? { from: text(value.result.from, 20) } : {}),
    ...(value.result.ok === true ? {} : { error: code(value.result.error) ?? "unexpected" }),
  } : undefined;
  const previous = text(value.previous?.version, 20);
  const dataAt = text(value.previousData?.at, 40);
  const restore = value.dataRestore && typeof value.dataRestore === "object" && text(value.dataRestore.at, 40) ? {
    ok: value.dataRestore.ok === true, code: /^[a-z-]{1,40}$/.test(text(value.dataRestore.code, 40)) ? text(value.dataRestore.code, 40) : "unexpected",
    at: text(value.dataRestore.at, 40), rollback: value.dataRestore.rollback === true,
  } : undefined;
  const progress = Number(value.progress);
  return {
    current: text(value.current, 20), known: value.known !== false, available,
    ...(available ? { version } : {}),
    ...(available && plainNotes(value.notes) ? { notes: plainNotes(value.notes) } : {}),
    size: available && Number.isFinite(Number(value.size)) ? Math.max(0, Number(value.size)) : 0,
    installable: available && value.installable === true,
    ...(available && code(value.blocked) ? { blocked: code(value.blocked) } : {}),
    stage: STAGES.includes(value.stage) ? value.stage : "idle",
    progress: Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0,
    ...(code(value.error) ? { error: code(value.error) } : {}),
    ...(VERSION.test(text(value.installing, 20)) ? { installing: text(value.installing, 20) } : {}),
    gameRunning: value.gameRunning === true,
    ...(result ? { result } : {}),
    ...(VERSION.test(previous) ? { previous } : {}),
    ...(VERSION.test(previous) && dataAt && !Number.isNaN(Date.parse(dataAt)) ? { previousData: { at: dataAt } } : {}),
    ...(restore ? { dataRestore: restore } : {}),
  };
}

// ---- What is waiting ----

export type WaitingItem = { product: string; name: string; version: string };
export const CORE_PRODUCT = "core";
export function waitingItems(core: CoreUpdateView | undefined, forks: ForkRow[] = []): WaitingItem[] {
  const out: WaitingItem[] = [];
  if (core?.available && core.version) out.push({ product: CORE_PRODUCT, name: "Core", version: core.version });
  for (const row of forks) if (row.state === "update" && row.latestVersion) out.push({ product: row.id, name: row.name, version: row.latestVersion });
  return out;
}

// 3.4.5 (TV: Quick Access > Core still said "Updates available: Armory 1.3.1, …" after each was installed): the agent's
// rows can lag behind an install Decky has just finished (its cache is read again in the background). A row whose
// plugin Decky already has at the release's version (or newer) is up to date, whatever the agent's last answer says.
export function settleForks(rows: ForkRow[], installed: Array<{ name: string; version: string }> = []): ForkRow[] {
  const byName = new Map(installed.filter(plugin => plugin && typeof plugin.name === "string").map(plugin => [plugin.name, String(plugin.version ?? "")]));
  return rows.map(row => {
    if (row.state !== "update" || !row.latestVersion) return row;
    const have = [row.pluginName, row.installedName].map(name => byName.get(name)).find(version => !!version && VERSION.test(version));
    return have && !newer(row.latestVersion, have) ? { ...row, state: "up-to-date", installedVersion: have } : row;
  });
}

// "Core 3.4.3, The Collector 0.34.0".
export const itemList = (items: WaitingItem[]) => items.map(item => `${item.name} ${item.version}`).join(", ");

// Once per version per product: the products' versions already announced, kept as JSON ({ product: version }).
export type Seen = Record<string, string>;
export function readSeen(raw: string | null | undefined): Seen {
  try {
    const value = JSON.parse(String(raw ?? "{}"));
    const out: Seen = {};
    if (value && typeof value === "object" && !Array.isArray(value))
      for (const [key, version] of Object.entries(value).slice(0, 32)) if (/^[a-z-]{2,40}$/.test(key) && typeof version === "string" && VERSION.test(version)) out[key] = version;
    return out;
  } catch { return {}; }
}
const newer = (a: string, b: string) => {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};
// The items not announced yet (a product's version newer than the one last announced).
export function unseen(items: WaitingItem[], seen: Seen): WaitingItem[] {
  return items.filter(item => VERSION.test(item.version) && (!seen[item.product] || newer(item.version, seen[item.product])));
}
export function markSeen(items: WaitingItem[], seen: Seen): Seen {
  const next = { ...seen };
  for (const item of items) next[item.product] = item.version;
  return next;
}

// ---- When to check ----

export const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
export const CHECK_JITTER_MS = 30 * 60 * 1000;
export const FIRST_CHECK_MS = 20_000;
export const TICK_MS = 5_000;
// A tick that comes this much later than it should means the PC slept.
export const WAKE_GAP_MS = 60_000;
// After a wake or a game, the network and Steam need a moment.
export const SETTLE_MS = 15_000;

// The next periodic check: CHECK_INTERVAL_MS, give or take CHECK_JITTER_MS (`random` in [0, 1)).
export const nextCheckDelay = (random: number) => CHECK_INTERVAL_MS + Math.round((Math.min(1, Math.max(0, random)) * 2 - 1) * CHECK_JITTER_MS);

export type NoticeReason = "start" | "interval" | "wake" | "home";
export type NoticeDeps = {
  core: () => Promise<unknown>;
  forks: () => Promise<unknown>;
  parseForks: (answer: unknown) => ForkRow[];
  // A game runs: never a notice then (it waits for the next trigger after the game).
  inGame: () => boolean;
  // Big Picture's main window is up (not the desktop, not an overlay).
  ready: () => boolean;
  read: () => string | null;
  write: (value: string) => void;
  notify: (items: WaitingItem[]) => void;
  now: () => number;
  random: () => number;
  schedule: (callback: () => void, ms: number) => unknown;
  cancel: (timer: unknown) => void;
  // Steam's resume-from-sleep event, when available.
  onWake?: (listener: () => void) => (() => void) | undefined;
  log?: (line: string) => void;
};

// Runs the combined notice. Answers the stop function.
export function installUpdateNotice(deps: NoticeDeps): () => void {
  let disposed = false, busy = false, timer: unknown;
  let lastTick = deps.now();
  let dueAt = lastTick + FIRST_CHECK_MS;
  let reason: NoticeReason = "start";
  let wasInGame = safe(deps.inGame, false);
  let pending = false; // a check that came during a game: runs when the game ends
  const log = (line: string) => { try { deps.log?.(`[Core updates] ${line}`); } catch { /* Quiet. */ } };
  const plan = (at: number, why: NoticeReason) => { if (at < dueAt || reason === "interval") { dueAt = at; reason = why; } };

  async function check(why: NoticeReason) {
    busy = true;
    try {
      const [core, forks] = await Promise.all([
        deps.core().catch(() => undefined),
        deps.forks().catch(() => undefined),
      ]);
      if (disposed) return;
      let rows: ForkRow[] = [];
      try { rows = deps.parseForks(forks); } catch { rows = []; }
      const items = waitingItems(parseCoreUpdate(core), rows);
      if (safe(deps.inGame, true) || !safe(deps.ready, false)) { if (items.length) pending = true; return; }
      const seen = readSeen(safe(deps.read, null));
      const fresh = unseen(items, seen);
      log(`${why}: ${items.length} waiting, ${fresh.length} new`);
      if (!fresh.length) return;
      // The notice names everything waiting; the products it names count as announced.
      deps.notify(items);
      try { deps.write(JSON.stringify(markSeen(items, seen))); } catch { /* This session still remembers below. */ }
    } catch { /* Offline: the next trigger tries again. */ }
    finally { busy = false; }
  }

  function tick() {
    if (disposed) return;
    const now = deps.now();
    if (now - lastTick > TICK_MS + WAKE_GAP_MS) { log("wake (clock)"); plan(now + SETTLE_MS, "wake"); }
    lastTick = now;
    const inGame = safe(deps.inGame, true);
    if (wasInGame && !inGame) plan(now + SETTLE_MS, "home");
    if (!inGame && pending) { pending = false; plan(now + SETTLE_MS, "home"); }
    wasInGame = inGame;
    if (!busy && now >= dueAt) {
      const why = reason;
      dueAt = now + nextCheckDelay(safe(deps.random, 0.5));
      reason = "interval";
      if (inGame) pending = true;
      else void check(why);
    }
    timer = deps.schedule(tick, TICK_MS);
  }
  let stopWake: (() => void) | undefined;
  try { stopWake = deps.onWake?.(() => { log("wake (Steam)"); plan(deps.now() + SETTLE_MS, "wake"); }) ?? undefined; } catch { stopWake = undefined; }
  timer = deps.schedule(tick, TICK_MS);
  return () => { disposed = true; deps.cancel(timer); try { stopWake?.(); } catch { /* Gone. */ } };
}

function safe<T>(run: () => T, fallback: T): T { try { const value = run(); return value === undefined ? fallback : value; } catch { return fallback; } }

// ---- The update screen's plan ----

// "Install all": the plugins first (each through Decky's install route, with its confirmation), then Core, which
// restarts Core's own parts. Never during a game.
export type InstallStep = { kind: "fork"; row: ForkRow } | { kind: "core"; version: string };
export function installPlan(core: CoreUpdateView | undefined, forks: ForkRow[]): InstallStep[] {
  const steps: InstallStep[] = forks.filter(row => row.state === "update" && row.latestVersion).map(row => ({ kind: "fork" as const, row }));
  if (core?.available && core.installable && core.version) steps.push({ kind: "core", version: core.version });
  return steps;
}

// Whether the screen is mid-install (the agent downloading or starting the setup).
export const coreBusy = (core: CoreUpdateView | undefined) => !!core && (core.stage === "downloading" || core.stage === "verifying" || core.stage === "starting");

// What the screen says about Core's install, as a copy key and values (coreUpdatesLocale.ts words it).
export type StatusLine = { key: string; values: Record<string, string | number>; problem: boolean; retry: boolean };
export function coreStatus(core: CoreUpdateView | undefined): StatusLine | undefined {
  if (!core) return undefined;
  if (core.stage === "downloading") return { key: "downloading", values: { version: core.installing ?? core.version ?? "", percent: `${Math.round(core.progress * 100)}%` }, problem: false, retry: false };
  if (core.stage === "verifying") return { key: "verifying", values: {}, problem: false, retry: false };
  if (core.stage === "starting") return { key: "starting", values: { version: core.installing ?? core.version ?? "" }, problem: false, retry: false };
  if (core.stage === "failed" && core.error) return { key: errorKey(core.error), values: { version: core.installing ?? core.version ?? "" }, problem: true, retry: retryable(core.error) };
  if (core.result && !core.result.ok) return { key: errorKey(core.result.error ?? "unexpected"), values: { version: core.result.version }, problem: true, retry: retryable(core.result.error ?? "unexpected") };
  if (core.result?.ok) return { key: core.result.rollback ? "rolledBack" : "updated", values: { version: core.result.version }, problem: false, retry: false };
  return undefined;
}
// 3.5 (3.4.9 tour 62: "Core is up to date." over "Core updated to 3.4.9."): when Core has just updated (or gone back)
// and nothing newer waits, the success line says it all, so the up-to-date line is not drawn as well. One line.
export function upToDateFolded(core: CoreUpdateView | undefined, checking: boolean, status: StatusLine | undefined): boolean {
  return !checking && !!core && !(core.available && core.version) && !!status && !status.problem && (status.key === "updated" || status.key === "rolledBack");
}
export const errorKey = (error: string) => "error_" + error.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase());
export const retryable = (error: string) => !["older", "no-installer", "no-digest", "not-newer", "damaged", "none"].includes(error);

// 3.4.6 (queue 7: What's new did not scroll and cut long notes off): with the notes focused, up and down scroll them a
// step at a time (NOTES_STEP of their height) and the D-pad leaves the notes only at their top or bottom edge. Answers
// the new scrollTop, or undefined when the press should move the focus instead.
export const NOTES_STEP = 0.6;
export function notesScrollTarget(scrollTop: number, clientHeight: number, scrollHeight: number, direction: "up" | "down", step = NOTES_STEP): number | undefined {
  const top = Math.max(0, Number(scrollTop) || 0), view = Math.max(0, Number(clientHeight) || 0), full = Math.max(0, Number(scrollHeight) || 0);
  const max = Math.max(0, full - view);
  if (max <= 1) return undefined;
  const by = Math.max(24, Math.round(view * step));
  if (direction === "down") return top >= max - NOTES_EDGE_PX ? undefined : Math.min(max, top + by);
  return top <= NOTES_EDGE_PX ? undefined : Math.max(0, top - by);
}
// 3.4.9 (N1, Vonn: "the cursor gets stuck in What's new and can't scroll below it"): at Big Picture's scale scrollHeight
// and clientHeight are rounded while scrollTop is not, so the browser's real end can sit more than a pixel short of
// scrollHeight - clientHeight: every Down then asked for a scroll that could not happen and never let the focus go.
// The edge is now 2 px, and a press that finds the notes where the last press in the same direction left them (the
// scroll did not move) always lets the focus move on.
export const NOTES_EDGE_PX = 2;
export type NotesPress = { direction: "up" | "down"; top: number };
export function notesStalled(last: NotesPress | undefined, direction: "up" | "down", scrollTop: number): boolean {
  return !!last && last.direction === direction && Math.abs((Number(scrollTop) || 0) - last.top) < 1;
}
