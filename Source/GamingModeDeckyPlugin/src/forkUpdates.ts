// Eternal Core 3.4.2 (Mark IV, "everything updates from inside Core"; docs/eternal/PLUGIN-UPDATES.md): Quick Access >
// Core > System > Your plugins. The agent checks each installed fork's own GitHub releases and, when the user presses
// Update, downloads and checks the release ZIP (its .sha256, single top folder, plugin.json). This hands that file to
// Decky's own install route with the same SHA-256: Eternal-Gauntlet's transactional install stages it, checks the hash
// and the layout again, and swaps it in (rolling back if it cannot).
//
// Before Decky's install route, a plugin that runs helper programs must stop them (Awesome Mix's
// prepare_for_plugin_install: Decky on Windows ends a backend with TerminateProcess, so a helper left running keeps its
// files open and the swap fails). Core asks the installed copy to do so; a plugin without that method is simply
// installed, an answer of { ok: false } stops the update.
//
// Pure on purpose (backend, Decky and the clock are passed in): tests/forkUpdates.test.mjs.

export type ForkState = "update" | "up-to-date" | "no-release" | "unknown" | "not-installed";
export type ForkRow = {
  id: string; name: string; state: ForkState; installedVersion: string; installedName: string; installedFolder: string;
  folder: string; pluginName: string; moves: boolean; latestVersion?: string; checkedAt?: string;
  // 3.4.5: the waiting release's notes (its GitHub release body) as plain text, when the agent carries them.
  notes?: string;
};

const STATES: ForkState[] = ["update", "up-to-date", "no-release", "unknown", "not-installed"];
const ID = /^eternal-[a-z]{2,24}$/;
const VERSION = /^\d{1,9}\.\d{1,9}\.\d{1,9}$/;
const text = (value: unknown, max = 80) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "";

// 3.4.5: release notes as plain text for the TV (the same reduction as coreUpdates.ts plainNotes; this module stays
// self-contained for its tests): Markdown and HTML reduced to lines, bounded.
export function plainNotes(raw: unknown, max = 3000): string {
  let value = typeof raw === "string" ? raw : "";
  value = value.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|h\d|div)>/gi, "\n").replace(/<li[^>]*>/gi, "• ").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "").replace(/^\s*[-*]\s+/gm, "• ").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return value.length > max ? value.slice(0, max).replace(/\s+\S*$/, "") + "…" : value;
}

// The agent's answer (GET /plugins/forks), checked field by field: anything odd is dropped, never shown raw.
export function parseForkRows(answer: unknown): ForkRow[] {
  const forks = Array.isArray((answer as any)?.forks) ? (answer as any).forks as any[] : [];
  const rows: ForkRow[] = [];
  for (const item of forks.slice(0, 16)) {
    const id = text(item?.id, 40);
    const state = STATES.includes(item?.state) ? item.state as ForkState : "unknown";
    if (!ID.test(id) || state === "not-installed" || rows.some(row => row.id === id)) continue;
    const latest = text(item?.latestVersion, 20);
    rows.push({
      id, name: text(item?.name, 40) || id, state,
      installedVersion: text(item?.installedVersion, 40), installedName: text(item?.installedName, 60),
      installedFolder: text(item?.installedFolder, 60), folder: text(item?.folder, 60), pluginName: text(item?.pluginName, 60),
      moves: item?.moves === true,
      ...(VERSION.test(latest) ? { latestVersion: latest } : {}),
      ...(text(item?.checkedAt, 40) ? { checkedAt: text(item?.checkedAt, 40) } : {}),
      ...(state === "update" && VERSION.test(latest) && plainNotes(item?.notes ?? item?.releaseNotes ?? item?.release?.notes, 3000) ? { notes: plainNotes(item?.notes ?? item?.releaseNotes ?? item?.release?.notes, 3000) } : {}),
    });
  }
  // An update first, then the rest by name.
  return rows.sort((a, b) => Number(b.state === "update") - Number(a.state === "update") || a.name.localeCompare(b.name, "en"));
}

// The agent's prepared download (POST /plugins/forks/prepare).
export type PreparedFork = { id: string; path: string; sha256: string; version: string; name: string; folder: string; installedName: string; moves: boolean };
export function parsePrepared(answer: unknown, row: ForkRow): PreparedFork | { ok: false; result: string } {
  const value = answer as any;
  if (!value || value.ok !== true) return { ok: false, result: text(value?.result, 40) || "failed" };
  const path = typeof value.path === "string" ? value.path : "";
  const sha256 = text(value.sha256, 64).toLowerCase();
  const version = text(value.version, 20);
  const name = text(value.name, 60);
  // The file is the agent's own download folder's; its name is the release asset's (no other path is handed to Decky).
  if (!/^[A-Za-z]:\\[^"<>|?*\u0000-\u001f]{1,400}\.zip$/.test(path) || !/\\plugin-updates\\[A-Za-z0-9._-]+\.zip$/.test(path)
    || !/^[0-9a-f]{64}$/.test(sha256) || !VERSION.test(version) || value.id !== row.id || name !== row.pluginName)
    return { ok: false, result: "bad-answer" };
  return { id: row.id, path, sha256, version, name, folder: text(value.folder, 60), installedName: text(value.installedName, 60), moves: value.moves === true };
}

// Decky's artifact for a local file: "file://C:/Users/.../x.zip" (both Gauntlet's local_artifact_path and upstream
// Decky's artifact[7:] read that form as a Windows path).
export const fileArtifact = (path: string) => "file://" + path.replace(/\\/g, "/");

export const DECKY_INSTALL = 0;
export const DECKY_UPDATE = 2;

export type InstallDeps = {
  prepare(id: string): Promise<unknown>;
  // Decky's router (window.DeckyBackend.call).
  decky(route: string, ...args: unknown[]): Promise<unknown>;
  // The plugins Decky has loaded (names).
  loaded(): string[];
  log?(line: string): void;
};
export type InstallOutcome = { ok: true; version: string } | { ok: false; result: string };

// One fork's update: prepared download, the installed copy's helpers stopped, then Decky's install route.
export async function installForkUpdate(row: ForkRow, deps: InstallDeps): Promise<InstallOutcome> {
  if (row.state !== "update") return { ok: false, result: row.state };
  let prepared: ReturnType<typeof parsePrepared>;
  try { prepared = parsePrepared(await deps.prepare(row.id), row); }
  catch { return { ok: false, result: "offline" }; }
  if ("ok" in prepared) return prepared;
  const loaded = safeLoaded(deps);
  // Awesome Mix (and any fork that offers it): stop its helper programs before Decky touches its folder.
  if (prepared.installedName && loaded.includes(prepared.installedName)) {
    try {
      const ready = await deps.decky("loader/call_plugin_method", prepared.installedName, "prepare_for_plugin_install") as any;
      if (ready && typeof ready === "object" && ready.ok === false) return { ok: false, result: "busy" };
    } catch (error) {
      // No such method (most plugins): nothing to stop.
      deps.log?.(`[Core plugin updates] ${prepared.installedName}: no install preparation (${String((error as any)?.message ?? error).slice(0, 80)})`);
    }
  }
  // Same plugin name installed: an update of that folder; a renamed fork (RomM-Dock -> The Collector): a new install
  // beside it (Core Health offers to put the old folder away once the new one has copied its settings).
  const type = loaded.includes(prepared.name) || prepared.installedName === prepared.name ? DECKY_UPDATE : DECKY_INSTALL;
  try { await deps.decky("utilities/install_plugin", fileArtifact(prepared.path), prepared.name, prepared.version, prepared.sha256, type); }
  catch { return { ok: false, result: "decky" }; }
  return { ok: true, version: prepared.version };
}

function safeLoaded(deps: InstallDeps): string[] {
  try { return deps.loaded().filter(name => typeof name === "string"); } catch { return []; }
}

// The row's status line, in the words of forkUpdatesLocale.ts.
export type ForkCopy = Record<string, string>;
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => values[key] === undefined ? match : String(values[key]));
}
export function forkStatusLine(row: ForkRow, copy: ForkCopy): string {
  const installed = row.installedVersion ? fill(copy.installed, { version: row.installedVersion }) : "";
  switch (row.state) {
    case "update": return [installed, fill(copy.available, { version: row.latestVersion ?? "" })].filter(Boolean).join(" · ");
    case "up-to-date": return [installed, copy.upToDate].filter(Boolean).join(" · ");
    case "no-release": return [installed, copy.noRelease].filter(Boolean).join(" · ");
    default: return [installed, copy.notChecked].filter(Boolean).join(" · ");
  }
}

export function installResultLine(row: ForkRow, outcome: InstallOutcome, copy: ForkCopy): string {
  if (outcome.ok) return fill(copy.handedOver, { name: row.name, version: outcome.version });
  const key = ({ busy: "failedBusy", offline: "failedOffline", "sha256-mismatch": "failedCheck", "digest-mismatch": "failedCheck", "sha256-missing": "failedCheck", layout: "failedCheck", "too-large": "failedCheck", "no-release": "noRelease", "up-to-date": "upToDate" } as Record<string, string>)[outcome.result] ?? "failed";
  return fill(copy[key] ?? copy.failed, { name: row.name });
}
