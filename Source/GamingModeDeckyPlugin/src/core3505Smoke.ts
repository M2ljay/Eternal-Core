// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check, an
// automated smoke test on the PC after every update of Core.
//
// When Core's plugin starts on a build it has not checked yet (Core's version and the version of Core's plugin: a full
// update changes the first, a smaller update of Core's plugin alone the second; core-smoke.json remembers the last build
// checked), it checks itself once, with no user action and in under ten seconds:
//   agent          the agent answers (GET /core/smoke/conditions, GET /core/update-check/facts)
//   routes         Health answers (GET /health/report)
//   plugin         Big Picture's plugin side is healthy (Decky's verdict, a heartbeat in the last 90 s) and Core's own
//                  plugin is in the installed list
//   core-ui        Core UI marked the page (data-core-ui on Big Picture's document); skipped while Core UI is off
//   home           Home drew (only when Big Picture is on Home and no game runs)
//   quick-access   Quick Access opens on Core's tab and closes again (only with no game, nobody at the controller,
//                  keyboard or mouse, and no menu open; otherwise skipped, never forced)
//   boot-cue       the start-up sequence handed off when there was one (an update restart is no power-on: skipped)
//   plugins        no plugin failed to load (Health's plugin rows: Gauntlet's failures and the plugins' heartbeat)
//   frame-counter  the frame counter's permission is known (a note, never a failure)
//   backup         backups have a destination (a note, never a failure)
// Passing is invisible. Any failure shows one plain toast that offers Undo update through the existing way back (the
// previous Core kept for a full update, CoreRollback; the previous plugin payload for a smaller update). The result goes
// to core-smoke.json and Health's "After the update" row.
//
// Pure apart from SmokeDeps: tests/core3505-foundations.test.mjs drives it with fakes. Steam wiring: Core3505Foundations.tsx.

import { pluginStep3507 } from "./core3507";
import { pluginsStep } from "./core3506";

export type SmokeStepKey = "agent" | "routes" | "plugin" | "core-ui" | "home" | "quick-access" | "boot-cue" | "plugins" | "frame-counter" | "backup";
export const SMOKE_STEPS: SmokeStepKey[] = ["agent", "routes", "plugin", "core-ui", "home", "quick-access", "boot-cue", "plugins", "frame-counter", "backup"];
export type SmokeStatus = "ok" | "failed" | "skipped" | "warning";
export type SmokeStep = { key: SmokeStepKey; status: SmokeStatus; reason?: string };
export type SmokeKind = "full" | "component" | "install";
export type SmokeReport = { version: string; plugin: string; from: string | null; kind: SmokeKind; at: string; ok: boolean; ms: number; steps: SmokeStep[]; undoOffered: boolean };

export type SmokeConditions = { ok?: boolean; version?: string; gameRunning?: boolean; inputIdleSeconds?: number | null; heartbeatAgoSeconds?: number | null; decky?: string };
export type SmokeFacts = { ok?: boolean; version?: string; plugin?: string; component?: boolean; componentPrevious?: boolean; kept?: string | null;
  frameAccess?: string; backupConfigured?: boolean; gameRunning?: boolean };
export type HealthAnswer = { rows?: Array<{ id?: string; level?: string; state?: string; data?: Record<string, unknown> }> };

export const SMOKE_BUDGET_MS = 9_000;
export const CALL_TIMEOUT_MS = 4_000;
export const HEARTBEAT_MAX_SECONDS = 90;
export const HOME_WAIT_MS = 2_500;
export const QAM_OPEN_MS = 2_500;
export const QAM_CLOSE_MS = 1_500;
export const IDLE_SECONDS = 8;
export const BOOT_HANDOFF_MS = 20_000;
export const FIRST_LOOK_MS = 12_000;
const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

export type SmokeDeps = {
  now: () => number;
  wait: (ms: number) => Promise<void>;
  // The time box for the agent's calls (a timer that runs beside them); `wait` when not given.
  timeout?: (ms: number) => Promise<void>;
  agent: {
    conditions: () => Promise<SmokeConditions | undefined>;
    facts: () => Promise<SmokeFacts | undefined>;
    health: () => Promise<HealthAnswer | undefined>;
  };
  steam: {
    route: () => string;
    runningApp: () => number;
    sideMenu: () => number;
    qamTab: () => number | undefined;
    openQam: (tab: number) => void;
    closeMenus: () => void;
    coreTab: () => number | undefined;
  };
  dom: {
    // true / false; undefined while Core UI is switched off (nothing to mark).
    coreUiMarked: () => boolean | undefined;
    homeDrawn: () => boolean;
    qamDrawn: (tab: number) => boolean;
  };
  // Nobody at the controller in Big Picture for IDLE_SECONDS (Core's own count).
  controllerIdleSeconds: () => number;
  // The boot cue as Core's boot sequence noted it this session (core3502M1.ts noteBootCue), or undefined.
  bootCue: () => { cueAt?: number; handedOffAt?: number } | undefined;
  // Decky's installed plugin names (deckyState), and whether Core's own is among them.
  installedPlugins: () => string[];
  ownPluginNames: string[];
  // A trusted button press or key since the check began (the panel's watch): Quick Access is left alone then.
  interrupted: () => boolean;
};

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };
const reason = (text: string) => text.slice(0, 160);

// A promise with a time box: undefined after `ms`, never a rejection.
export function within<T>(promise: Promise<T> | undefined, ms: number, wait: (ms: number) => Promise<void>): Promise<T | undefined> {
  if (!promise) return Promise.resolve(undefined);
  return Promise.race([promise.catch(() => undefined), wait(ms).then(() => undefined)]);
}

// What kind of change this build is: a smaller update makes Core's plugin newer than Core itself.
export function smokeKind(facts: SmokeFacts | undefined, from: string | null): SmokeKind {
  if (facts?.component === true) return "component";
  return from ? "full" : "install";
}

// Whether a way back exists for this kind of change.
export function undoAvailable(kind: SmokeKind, facts: SmokeFacts | undefined): boolean {
  if (kind === "component") return facts?.componentPrevious === true;
  return typeof facts?.kept === "string" && VERSION.test(facts.kept);
}

// Runs the check once. Never throws.
export async function runUpdateSmoke(deps: SmokeDeps, meta: { version: string; plugin: string; from: string | null; kind?: SmokeKind }): Promise<{ report: SmokeReport; facts?: SmokeFacts }> {
  const began = deps.now();
  const steps: SmokeStep[] = [];
  const add = (key: SmokeStepKey, status: SmokeStatus, why?: string) => { steps.push({ key, status, ...(why ? { reason: reason(why) } : {}) }); };
  const left = () => Math.max(500, SMOKE_BUDGET_MS - (deps.now() - began));
  const until = async (test: () => boolean, ms: number) => {
    const start = deps.now();
    while (!safe(test, false) && deps.now() - start < ms) await deps.wait(150);
    return safe(test, false);
  };

  // 1-2. The agent and its answers, all at once.
  const box = deps.timeout ?? deps.wait;
  const [conditions, facts, health] = await Promise.all([
    within(safe(() => deps.agent.conditions(), undefined), CALL_TIMEOUT_MS, box),
    within(safe(() => deps.agent.facts(), undefined), CALL_TIMEOUT_MS, box),
    within(safe(() => deps.agent.health(), undefined), Math.min(CALL_TIMEOUT_MS + 2000, left()), box),
  ]);
  const agentOk = conditions?.ok === true && facts?.ok === true;
  add("agent", agentOk ? "ok" : "failed", agentOk ? undefined : conditions?.ok !== true ? "Core's service did not answer" : "Core's service did not answer the update check");
  const healthOk = !!health && Array.isArray(health.rows);
  add("routes", healthOk ? "ok" : "failed", healthOk ? undefined : "Health did not answer");

  // 3. Core in Big Picture.
  const beat = Number(conditions?.heartbeatAgoSeconds);
  const installed = safe(() => deps.installedPlugins(), [] as string[]);
  const own = installed.some(name => deps.ownPluginNames.includes(name));
  // 3.5.7 (item 3, core3507.ts pluginStep3507): the agent's Decky verdict fails the step only when it says NotLoaded;
  // NotApplicable or Waiting (the agent has not yet observed Gaming Mode) defer to the heartbeat, Core's plugin's own proof.
  if (!conditions?.ok) add("plugin", "skipped", "the agent did not answer");
  else { const step = pluginStep3507({ decky: conditions.decky, heartbeatAgoSeconds: Number.isFinite(beat) ? beat : undefined, maxSeconds: HEARTBEAT_MAX_SECONDS, ownListed: installed.length === 0 || own }); add("plugin", step.status, step.reason); }

  // 4. Core UI's mark.
  const marked = safe(() => deps.dom.coreUiMarked(), false as boolean | undefined);
  add("core-ui", marked === undefined ? "skipped" : marked ? "ok" : "failed", marked === undefined ? "Core UI is off" : marked ? undefined : "Big Picture's page carries no Core UI mark");

  // 5. Home.
  const game = () => safe(() => deps.steam.runningApp(), 0) !== 0 || conditions?.gameRunning === true;
  if (game()) add("home", "skipped", "a game is running");
  else if (!/^\/library\/home/.test(safe(() => deps.steam.route(), ""))) add("home", "skipped", "Big Picture is not on Home");
  else {
    const drawn = await until(() => deps.dom.homeDrawn(), Math.min(HOME_WAIT_MS, left()));
    add("home", drawn ? "ok" : "failed", drawn ? undefined : "Home did not draw");
  }

  // 6. Quick Access, only when nobody is using the PC.
  const input = conditions?.inputIdleSeconds === null || conditions?.inputIdleSeconds === undefined ? Number.NaN : Number(conditions.inputIdleSeconds);
  const tab = safe(() => deps.steam.coreTab(), undefined);
  const idleWhy = game() ? "a game is running"
    : safe(() => deps.steam.sideMenu(), 0) !== 0 ? "a menu is open"
    : !(safe(() => deps.controllerIdleSeconds(), 0) >= IDLE_SECONDS) ? "the controller is in use"
    : Number.isFinite(input) && input < IDLE_SECONDS ? "the keyboard or mouse is in use"
    : safe(() => deps.interrupted(), false) ? "a button was pressed"
    : tab === undefined ? "Core's Quick Access tab is not known" : undefined;
  if (idleWhy) add("quick-access", "skipped", idleWhy);
  else {
    const open = () => deps.steam.sideMenu() !== 0 && deps.steam.qamTab() === tab && deps.dom.qamDrawn(tab!);
    safe(() => deps.steam.openQam(tab!), undefined);
    const opened = await until(() => open() || deps.interrupted(), Math.min(QAM_OPEN_MS, left()));
    const pressed = safe(() => deps.interrupted(), false);
    const wasOpen = opened && safe(open, false);
    // Closed only if it is still the check's own (a user who pressed something is in charge of the menu).
    if (!pressed) safe(() => deps.steam.closeMenus(), undefined);
    const closed = pressed || await until(() => deps.steam.sideMenu() === 0, Math.min(QAM_CLOSE_MS, left()));
    if (pressed) add("quick-access", "skipped", "a button was pressed");
    else if (!wasOpen) add("quick-access", "failed", "Quick Access did not open on Core's tab");
    else if (!closed) add("quick-access", "failed", "Quick Access did not close");
    else add("quick-access", "ok");
  }

  // 7. The start-up sequence.
  const boot = safe(() => deps.bootCue(), undefined);
  if (!boot || !Number.isFinite(boot.cueAt)) add("boot-cue", "skipped", "no start-up sequence this start");
  else if (Number.isFinite(boot.handedOffAt)) add("boot-cue", "ok");
  else if (deps.now() - (boot.cueAt as number) > BOOT_HANDOFF_MS) add("boot-cue", "failed", "the start-up sequence never handed over to Big Picture");
  else add("boot-cue", "warning", "the start-up sequence is still running");

  // 8. Plugins.
  // 3.5.6 (item 6): only Core's own plugins (Core and the Eternal companions) fail the step; another plugin that did not
  // load is a warning naming it, which offers no Undo update (core3506.ts pluginsStep).
  if (!healthOk) add("plugins", "skipped", "Health did not answer");
  else {
    const step = pluginsStep(health!.rows!);
    add("plugins", step.status, step.reason);
  }

  // 9. The frame counter's permission (a note).
  const frames = typeof facts?.frameAccess === "string" ? facts.frameAccess : "unknown";
  add("frame-counter", frames === "granted" ? "ok" : "warning", frames === "granted" ? undefined : `frame counter: ${frames.slice(0, 16)}`);

  // 10. Backups (a note).
  add("backup", facts?.backupConfigured === true ? "ok" : "warning", facts?.backupConfigured === true ? undefined : facts ? "backups have no destination" : "not known");

  const kind = meta.kind ?? smokeKind(facts, meta.from);
  const ok = !steps.some(step => step.status === "failed");
  const report: SmokeReport = {
    version: meta.version, plugin: meta.plugin, from: meta.from, kind, at: new Date(deps.now()).toISOString(), ok,
    ms: Math.max(0, Math.round(deps.now() - began)), steps, undoOffered: !ok && undoAvailable(kind, facts),
  };
  return { report, facts };
}

// The build this plugin runs on: Core's version (the agent) and the version of Core's plugin (the agent's facts: a
// smaller update makes it newer). Undefined when the agent did not say.
export function smokeBuild(conditions: SmokeConditions | undefined, facts: SmokeFacts | undefined): { version: string; plugin: string } | undefined {
  const version = typeof facts?.version === "string" && VERSION.test(facts.version) ? facts.version
    : typeof conditions?.version === "string" && VERSION.test(conditions.version) ? conditions.version : undefined;
  if (!version || version === "0.0.0") return undefined;
  const plugin = typeof facts?.plugin === "string" && VERSION.test(facts.plugin) ? facts.plugin : version;
  return { version, plugin };
}

// The failed steps' names for the toast, at most three.
export function failedSummary(report: SmokeReport, name: (key: SmokeStepKey) => string): string {
  const failed = report.steps.filter(step => step.status === "failed").map(step => name(step.key));
  return failed.length > 3 ? `${failed.slice(0, 3).join(", ")}…` : failed.join(", ");
}

// The toast, once per build: never when the check passed.
export function smokeToast(report: SmokeReport): "none" | "undo" | "details" {
  if (report.ok) return "none";
  return report.undoOffered ? "undo" : "details";
}
