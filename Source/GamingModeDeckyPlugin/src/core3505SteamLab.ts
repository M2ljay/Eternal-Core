// Core 3.5.5 (Mark V milestone 2, "Steam test lab"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the Steam beta check.
//
// Core cannot move Vonn's Steam to the beta by itself, and never does: Steam's channel is the user's choice (Quick Access
// > Core > Power > Steam channel, with a backup and a rollback; or Steam's own settings). What Core does is notice every
// Steam client update (its version or branch changed since the last check) and, at an idle moment with no game, run the
// UI tour's quick subset against it:
//   maps     every class map Core UI looks for (CORE_UI_MAP_SIGNATURES) that resolved
//   keys     every class map key Core relies on ("map.Key": the signatures' keys and the selector table's {map.Key})
//   targets  every selector target that resolves through a class map, and every Core UI rule that applies
//   checks   key checks on screen: Core UI's stylesheet is in Big Picture's document (and last), Home drew, Quick Access
//            opened on Core's tab
//   routes   the Steam pages the checks visit (Home) were reached
// and compares it with the last good run. Anything the good run had and this one lacks is named in Health's "Steam beta
// check" row (attention) and in one toast. A run with nothing missing becomes the new good run; a changed run keeps the
// old one until the user says the new state is right ("Use this check as the new baseline"), or a later run is clean.
//
// The class maps' key names (never their hashed classes) are also exported for CI (diagnostics\steam-lab\, the format
// of tests/fixtures/steam-class-maps.json): tools/steam-lab-ci.mjs diffs recorded snapshots against what Core relies on.
// Pure apart from LabDeps; tests: tests/core3505-foundations.test.mjs.
import { CORE_UI_MAP_SIGNATURES, CORE_UI_TARGETS, buildCoreUiCss, targetSelectors, type CoreUiMaps } from "./coreUiStyles";

export type LabSnapshot = { maps: string[]; keys: string[]; targets: string[]; checks: string[]; routes: string[] };
export type LabChanges = LabSnapshot;
export type LabSteam = { steamVersion: string | null; branch: string };
export type LabRun = LabSteam & { at: string; ok: boolean; maps: number; targets: number; changes: LabChanges; baseline?: string };
export type LabGood = LabSteam & { at: string; snapshot: LabSnapshot };
export type LabRecord = { format?: number; last?: LabRun; good?: LabGood };
export const LAB_KINDS: Array<keyof LabSnapshot> = ["maps", "keys", "targets", "checks", "routes"];
export const LAB_CHECKS = ["core-style", "core-style-last", "home", "quick-access"] as const;
export const LAB_ROUTES = ["/library/home"] as const;
export const LAB_IDLE_SECONDS = 120;
export const LAB_FIRST_LOOK_MS = 3 * 60_000;
export const LAB_LOOK_EVERY_MS = 5 * 60_000;
const NAME = /^[A-Za-z0-9_.:/-]{1,96}$/;
const empty = (): LabSnapshot => ({ maps: [], keys: [], targets: [], checks: [], routes: [] });

// Every class map key Core relies on, as "map.Key", sorted: the signature keys and the selector table's references.
export function reliedKeys(): string[] {
  const out = new Set<string>();
  for (const [map, signature] of Object.entries(CORE_UI_MAP_SIGNATURES)) {
    for (const key of [...signature.all, ...(signature.any ?? []).flat(), ...(signature.prefer ?? [])]) out.add(`${map}.${key}`);
  }
  for (const templates of Object.values(CORE_UI_TARGETS)) {
    for (const template of templates) for (const match of template.matchAll(/\{([a-z]+)\.([A-Za-z0-9_-]+)\}/g)) out.add(`${match[1]}.${match[2]}`);
  }
  return [...out].filter(name => NAME.test(name)).sort();
}

// Targets that go through a class map at all (a plain-CSS target says nothing about Steam's class maps).
export function mappedTargets(): string[] {
  return Object.entries(CORE_UI_TARGETS).filter(([, list]) => list.some(template => template.includes("{"))).map(([id]) => id).sort();
}

// The quick subset's snapshot from Core UI's resolved maps (window[Symbol.for("core.ui.classMaps")]) and the checks run.
export function labSnapshot(maps: Record<string, Record<string, string> | undefined> | undefined, checks: Partial<Record<string, boolean>>, routes: Partial<Record<string, boolean>>): LabSnapshot {
  const snap = empty();
  const resolved: CoreUiMaps = {};
  for (const [name, map] of Object.entries(maps ?? {})) {
    if (!map || typeof map !== "object" || !(name in CORE_UI_MAP_SIGNATURES) || Object.keys(map).length === 0) continue;
    (resolved as any)[name] = map;
    snap.maps.push(name);
  }
  for (const relied of reliedKeys()) {
    const [map, key] = relied.split(".");
    const found = (resolved as any)[map];
    if (found && typeof found[key] === "string" && found[key]) snap.keys.push(relied);
  }
  for (const id of mappedTargets()) {
    let ok = false;
    try { ok = (CORE_UI_TARGETS[id] ?? []).some(template => template.includes("{") && targetSelectors(resolved, id).some(selector => !!selector) ); } catch { ok = false; }
    if (ok) snap.targets.push(id);
  }
  try { for (const rule of buildCoreUiCss(resolved).applied) if (NAME.test(`rule:${rule}`)) snap.targets.push(`rule:${rule}`); } catch { /* No rules counted. */ }
  for (const name of LAB_CHECKS) if (checks[name] === true) snap.checks.push(name);
  for (const route of LAB_ROUTES) if (routes[route] === true) snap.routes.push(route);
  for (const kind of LAB_KINDS) snap[kind] = [...new Set(snap[kind])].sort();
  return snap;
}

// What the good run had and this one lacks, per kind (at most 40 names each, the rest counted by the caller).
export function labChanges(good: LabSnapshot | undefined, now: LabSnapshot): LabChanges {
  const out = empty();
  if (!good) return out;
  for (const kind of LAB_KINDS) {
    const have = new Set(now[kind]);
    out[kind] = (good[kind] ?? []).filter(name => !have.has(name)).slice(0, 40);
  }
  return out;
}
export const changeCount = (changes: LabChanges) => LAB_KINDS.reduce((sum, kind) => sum + changes[kind].length, 0);

// The Steam client this runs on: the agent's channel answer (version from Steam's folder, branch from package\beta),
// else Steam's own system info for the version.
export function labSteam(channel: any, systemInfo: any): LabSteam | undefined {
  const raw = typeof channel?.version === "string" ? channel.version : systemInfo?.nSteamVersion ?? systemInfo?.sSteamVersion;
  const version = raw === undefined || raw === null ? null : String(raw).trim();
  const steamVersion = version && /^[0-9][0-9.]{0,23}$/.test(version) ? version : null;
  const branch = typeof channel?.branch === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(channel.branch) ? channel.branch
    : channel?.current === "beta" ? "beta" : channel?.current === "stable" ? "stable" : undefined;
  if (!branch && !steamVersion) return undefined;
  return { steamVersion, branch: branch ?? "unknown" };
}

export const labFingerprint = (steam: LabSteam | undefined) => steam ? `${steam.steamVersion ?? "?"}|${steam.branch}` : "";

// A check is owed when Steam's version or branch differs from the last run's (or there was none).
export function labOwed(record: LabRecord | null | undefined, steam: LabSteam | undefined): boolean {
  if (!steam || !steam.steamVersion) return false;
  const last = record?.last;
  return !last || labFingerprint({ steamVersion: last.steamVersion, branch: last.branch }) !== labFingerprint(steam);
}

// The file after a run: `last` always, `good` replaced when the run is clean (or there was none, or `accept`).
export function labRecordAfter(record: LabRecord | null | undefined, steam: LabSteam, snapshot: LabSnapshot, at: string, accept = false): LabRecord {
  const good = record?.good;
  const changes = labChanges(good?.snapshot, snapshot);
  const ok = changeCount(changes) === 0;
  const last: LabRun = { steamVersion: steam.steamVersion, branch: steam.branch, at, ok: ok || accept, maps: snapshot.maps.length, targets: snapshot.targets.length,
    changes: ok || accept ? empty() : changes, ...(good?.steamVersion ? { baseline: good.steamVersion } : {}) };
  const nextGood: LabGood | undefined = ok || accept || !good ? { steamVersion: steam.steamVersion, branch: steam.branch, at, snapshot } : good;
  return { format: 1, last, ...(nextGood ? { good: nextGood } : {}) };
}

// The resolved maps' key names for the CI export (names only; the hashed classes never leave).
export function keyNames(maps: Record<string, Record<string, string> | undefined> | undefined): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, map] of Object.entries(maps ?? {})) if (map && typeof map === "object" && /^[a-z]{2,32}$/.test(name)) out[name] = Object.keys(map).filter(key => NAME.test(key)).sort();
  return out;
}

// Whether a run may start now: a check owed (or asked for), no game, Big Picture on screen, nothing else of Core's running,
// nobody at the controller, keyboard or mouse for LAB_IDLE_SECONDS. Undefined when it may, else why not.
export function labWaitReason(facts: { gameRunning: boolean; visible: boolean; busy: boolean; controllerIdleSeconds: number; inputIdleSeconds: number | null | undefined }, manual = false): string | undefined {
  if (facts.gameRunning) return "a game is running";
  if (!facts.visible) return "Big Picture is not on screen";
  if (facts.busy) return "Core is busy";
  if (manual) return undefined;
  if (!(facts.controllerIdleSeconds >= LAB_IDLE_SECONDS)) return "the controller is in use";
  const input = facts.inputIdleSeconds === null || facts.inputIdleSeconds === undefined ? Number.NaN : Number(facts.inputIdleSeconds);
  if (Number.isFinite(input) && input < LAB_IDLE_SECONDS) return "the keyboard or mouse is in use";
  return undefined;
}
