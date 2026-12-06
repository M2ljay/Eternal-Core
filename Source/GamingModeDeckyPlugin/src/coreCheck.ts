// Eternal Core, Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check, an automated smoke test on Vonn's PC.
//
// After every Core update, at an idle moment (nobody at the controller, keyboard or mouse for IDLE_SECONDS, no game,
// Big Picture on screen), and on demand from Core Dashboard > System > Advanced, Core checks itself:
//   agent        the Gaming Mode agent answers (GET /core/smoke/conditions)
//   heartbeat    the plugin's heartbeat reaches it (Decky's verdict Healthy, a beat in the last 90 s)
//   home         Big Picture's Home renders (Core Home's tab row drawn)
//   quick-access Quick Access opens on Core's tab
//   core-tab     Core's tab draws its page
//   game-launch  Core's own no-op "game" starts from Big Picture: a temporary non-Steam shortcut "Core check" to
//                GamingMode.exe smoke-noop, which opens no window and exits by itself after a few seconds, so no real
//                game's saves, playtime or settings change
//   game-return  the game ends and Big Picture is back on a library page
//   restore      the shortcut is gone again and Big Picture is back where it was (page, Home page, menus closed)
// Each step's screenshot is kept like the UI Tour's (quick_settings/core_check.py). The outcome goes to the agent
// (core-smoke-result.json), which the migrations' gate reads (CoreSafetyGate); only a failure raises a notification.
//
// Never in the way: the check stops at once, puts everything back and records nothing (it tries again at the next idle
// moment) when a button is pressed, a key is typed or a game starts. It only navigates, as the UI Tour does: Steam's
// Navigation calls, the Quick Access menu store, Core's own Home page state; it never clicks anything. The engine reuses
// the UI Tour's settle logic (waitForSettle, domSample).
//
// Pure apart from CheckDeps: tests/coreCheck.test.mjs drives whole runs and the scheduler against a fake Steam. The Steam
// wiring is CoreCheckPanel.tsx.

import { waitForSettle, domSample, restoreRoute, SETTLE_DEFAULT, SETTLE_MENU, type Clock, type SettleOptions } from "./coreUiTour";

export type CheckStepKey = "agent" | "heartbeat" | "home" | "quick-access" | "core-tab" | "game-launch" | "game-return" | "restore";
export const CHECK_STEPS: CheckStepKey[] = ["agent", "heartbeat", "home", "quick-access", "core-tab", "game-launch", "game-return", "restore"];
export type CheckTrigger = "update" | "manual";
export type CheckStep = { key: CheckStepKey; ok: boolean; reason?: string; png?: string; ms: number };
export type CheckReport = { ok: boolean; run?: string; version?: string; trigger: CheckTrigger; steps: CheckStep[]; failed: CheckStepKey[]; interrupted: boolean; interruptedBy?: string; error?: string };

export type CheckConditions = { ok?: boolean; version?: string; gameRunning?: boolean; inputIdleSeconds?: number | null; heartbeatAgoSeconds?: number | null; decky?: string };
export type CheckShortcut = { name?: unknown; exe?: unknown; startDir?: unknown; launchOptions?: unknown };

export const SHORTCUT_NAME = "Core check";
export const SHORTCUT_OPTIONS = "smoke-noop";
export const HEARTBEAT_MAX_SECONDS = 90;
export const LAUNCH_TIMEOUT_MS = 30_000;
export const EXIT_TIMEOUT_MS = 45_000;
export const RETURN_TIMEOUT_MS = 15_000;
export const SETTLE_HOME: SettleOptions = { timeoutMs: 15_000, quietMs: 900, minMs: 1200, pollMs: 200 };

export type CheckDeps = Clock & {
  trigger: CheckTrigger;
  agent: {
    conditions: () => Promise<CheckConditions | undefined>;
    shortcut: () => Promise<CheckShortcut | undefined>;
  };
  backend: {
    start: () => Promise<{ ok?: boolean; run?: string; version?: string; error?: string } | undefined>;
    capture: (run: string, index: number, key: CheckStepKey) => Promise<{ ok?: boolean; png?: string; error?: string } | undefined>;
    finish: (run: string, report: CheckReport) => Promise<unknown>;
  };
  steam: {
    route: () => string;
    navigate: (route: string) => void;
    homePage?: () => string;
    setHomePage?: (page: string) => void;
    closeMenus: () => void;
    sideMenu: () => number;
    qamTab: () => number | undefined;
    openQam: (tab: number) => void;
    coreTab: () => number | undefined;
    // The app id of the game running now, 0 when none.
    runningApp: () => number;
    // A non-Steam shortcut with this name and exe (a leftover of a check Steam's interface reloaded on), else undefined.
    findShortcut: (name: string, exe: string) => number | undefined;
    // Adds the shortcut and sets its name, exe, folder and options once Steam has its overview; undefined when it cannot.
    addShortcut: (info: { name: string; exe: string; startDir: string; launchOptions: string }) => Promise<number | undefined>;
    removeShortcut: (appId: number) => void;
    shortcutExists: (appId: number) => boolean;
    launch: (appId: number) => void;
  };
  dom: {
    docs: () => any[];
    homeDrawn: () => boolean;
    qamPageIs: (id: number) => boolean | undefined;
    coreTabDrawn: () => boolean;
  };
  // Why the check must stop now (a button, a key, a game that is not ours), else undefined.
  interrupted: () => string | undefined;
  log?: (line: string) => void;
};

const safe = <T,>(run: () => T, fallback: T): T => { try { return run(); } catch { return fallback; } };

// Runs one check. Never throws; the end (shortcut removed, Big Picture back where it was, the report) always runs.
export async function runCoreCheck(deps: CheckDeps): Promise<CheckReport> {
  const steps: CheckStep[] = [];
  const report = (extra: Partial<CheckReport> = {}): CheckReport => {
    const interrupted = extra.interrupted ?? false;
    const failed = CHECK_STEPS.filter(key => { const step = steps.find(item => item.key === key); return step ? !step.ok : !interrupted; });
    return { ok: !interrupted && failed.length === 0, trigger: deps.trigger, steps: [...steps], failed, interrupted, ...extra };
  };
  const started = await deps.backend.start().catch(() => undefined);
  if (!started?.ok || !started.run) return { ...report(), ok: false, error: started?.error ?? "start_failed" };
  const run = started.run;
  const log = (line: string) => { try { deps.log?.(`[Core check] ${line}`); } catch { /* Quiet. */ } };
  const startRoute = safe(() => deps.steam.route(), "");
  const startHome = safe(() => deps.steam.homePage?.(), undefined);
  let shots = 0;
  // Where the check last left Big Picture: an interruption puts things back only while the user has not moved since.
  let placed = startRoute;
  let stopped: string | undefined;
  let ours: number | undefined;
  // Input (the panel's own watch) or a game that is not the check's own.
  const gameNotOurs = () => { const app = safe(() => deps.steam.runningApp(), 0); return app !== 0 && app !== ours ? "game" : undefined; };
  const why = () => stopped ?? (stopped = safe(() => deps.interrupted(), undefined) ?? gameNotOurs());
  const cancelled = () => why() !== undefined;

  const record = async (key: CheckStepKey, ok: boolean, began: number, reason?: string, capture = true) => {
    let png: string | undefined;
    if (capture && !cancelled()) {
      const shot = await deps.backend.capture(run, ++shots, key).catch(() => undefined);
      if (shot?.ok && typeof shot.png === "string") png = shot.png;
    }
    steps.push({ key, ok, ms: Math.max(0, deps.now() - began), ...(reason ? { reason: reason.slice(0, 160) } : {}), ...(png ? { png } : {}) });
    log(`${key}: ${ok ? "ok" : `failed (${reason ?? "?"})`}`);
  };
  const until = async (test: () => boolean, ms: number) => {
    const began = deps.now();
    while (!cancelled() && !safe(test, false) && deps.now() - began < ms) await deps.wait(250);
    return safe(test, false);
  };
  const settle = (reached: () => boolean, options: SettleOptions) =>
    waitForSettle(() => domSample(safe(() => deps.dom.docs(), []), safe(reached, false), []), options, deps, cancelled);

  try {
    // 1. The agent, and 2. the heartbeat.
    let began = deps.now();
    const conditions = await deps.agent.conditions().catch(() => undefined);
    await record("agent", conditions?.ok === true, began, conditions?.ok === true ? undefined : "the agent did not answer", false);
    began = deps.now();
    const beat = Number(conditions?.heartbeatAgoSeconds);
    const healthy = conditions?.decky === "Healthy" && Number.isFinite(beat) && beat <= HEARTBEAT_MAX_SECONDS;
    await record("heartbeat", healthy, began, healthy ? undefined : `heartbeat ${conditions?.decky ?? "unknown"}${Number.isFinite(beat) ? `, last ${Math.round(beat)} s ago` : ""}`, false);
    if (cancelled()) return await finish();

    // 3. Home.
    began = deps.now();
    const atHome = () => /^\/library\/home/.test(deps.steam.route()) && deps.dom.homeDrawn();
    safe(() => { deps.steam.closeMenus(); deps.steam.setHomePage?.("home"); deps.steam.navigate("/library/home"); }, undefined);
    let settled = await settle(atHome, SETTLE_HOME);
    if (cancelled()) return await finish();
    placed = safe(() => deps.steam.route(), placed);
    await record("home", safe(atHome, false), began, safe(atHome, false) ? undefined : settled.reason ?? "Home did not draw");

    // 4. Quick Access on Core's tab, and 5. the tab's page.
    began = deps.now();
    const coreTab = safe(() => deps.steam.coreTab(), undefined);
    if (coreTab === undefined) {
      await record("quick-access", false, began, "Core's Quick Access tab is not known", false);
      await record("core-tab", false, began, "Core's Quick Access tab is not known", false);
    } else {
      const open = () => deps.steam.qamTab() === coreTab && deps.steam.sideMenu() !== 0;
      safe(() => deps.steam.openQam(coreTab), undefined);
      settled = await settle(open, SETTLE_MENU);
      if (cancelled()) return await finish();
      await record("quick-access", safe(open, false), began, safe(open, false) ? undefined : settled.reason ?? "Quick Access did not open on Core's tab");
      began = deps.now();
      const drawn = () => open() && deps.dom.qamPageIs(coreTab) !== false && deps.dom.coreTabDrawn();
      settled = await settle(drawn, SETTLE_MENU);
      if (cancelled()) return await finish();
      await record("core-tab", safe(drawn, false), began, safe(drawn, false) ? undefined : settled.reason ?? "Core's tab did not draw");
      safe(() => deps.steam.closeMenus(), undefined);
      await until(() => deps.steam.sideMenu() === 0, 3000);
    }
    if (cancelled()) return await finish();

    // 6. A launch of Core's no-op game, and 7. the way back.
    began = deps.now();
    const info = await deps.agent.shortcut().catch(() => undefined);
    const exe = typeof info?.exe === "string" && /^[A-Za-z]:\\.+\.exe$/i.test(info.exe) ? info.exe : undefined;
    const startDir = typeof info?.startDir === "string" ? info.startDir : "";
    if (!exe || info?.name !== SHORTCUT_NAME || info?.launchOptions !== SHORTCUT_OPTIONS) {
      await record("game-launch", false, began, "the agent did not hand over the check's shortcut", false);
      await record("game-return", false, began, "not run (no launch)", false);
    } else if (safe(() => deps.steam.runningApp(), 0) !== 0) {
      stopped = "game";
      return await finish();
    } else {
      ours = safe(() => deps.steam.findShortcut(SHORTCUT_NAME, exe), undefined);
      if (ours === undefined) ours = await deps.steam.addShortcut({ name: SHORTCUT_NAME, exe, startDir, launchOptions: SHORTCUT_OPTIONS }).catch(() => undefined);
      if (ours === undefined) {
        await record("game-launch", false, began, "the shortcut could not be added", false);
        await record("game-return", false, began, "not run (no launch)", false);
      } else {
        const appId = ours;
        safe(() => deps.steam.launch(appId), undefined);
        // The check's own game running is not an interruption; any other game is.
        const runningOurs = () => deps.steam.runningApp() === appId;
        const launched = await until(runningOurs, LAUNCH_TIMEOUT_MS);
        if (cancelled()) return await finish();
        await record("game-launch", launched, began, launched ? undefined : "Steam did not start the check's game");
        began = deps.now();
        if (!launched) await record("game-return", false, began, "not run (no launch)", false);
        else {
          const ended = await until(() => deps.steam.runningApp() === 0, EXIT_TIMEOUT_MS);
          const back = () => deps.steam.runningApp() === 0 && /^\/library/.test(deps.steam.route());
          const returned = ended && (await until(back, RETURN_TIMEOUT_MS));
          if (cancelled()) return await finish();
          placed = safe(() => deps.steam.route(), placed);
          await record("game-return", returned, began, returned ? undefined : ended ? `Big Picture stayed on ${safe(() => deps.steam.route(), "?") || "?"}` : "the check's game did not end");
        }
      }
    }
    return await finish();
  } catch (error) {
    log(`stopped: ${String((error as any)?.message ?? error).slice(0, 120)}`);
    return await finish();
  }

  // 8. Back where it was: the shortcut gone, the page, Home's page, menus closed. Runs on every way out.
  async function finish(): Promise<CheckReport> {
    const began = deps.now();
    const problems: string[] = [];
    const interruptedBy = stopped;
    // After an interruption the user is in charge: menus stay as they are, and the page and Home's page go back only if
    // Big Picture is still where the check left it.
    const userMoved = interruptedBy !== undefined && safe(() => deps.steam.route(), "") !== placed;
    if (!interruptedBy) safe(() => deps.steam.closeMenus(), undefined);
    if (ours !== undefined) {
      const appId = ours;
      // A game that is still running is never pulled from under Steam: its shortcut goes once it has ended.
      for (const began2 = deps.now(); safe(() => deps.steam.runningApp(), 0) === appId && deps.now() - began2 < EXIT_TIMEOUT_MS;) await deps.wait(250);
      safe(() => deps.steam.removeShortcut(appId), undefined);
      for (let i = 0; i < 20 && safe(() => deps.steam.shortcutExists(appId), false); i++) await deps.wait(250);
      if (safe(() => deps.steam.shortcutExists(appId), false)) problems.push("the check's shortcut is still in the library");
    }
    if (!userMoved) {
      if (startHome && deps.steam.setHomePage) safe(() => deps.steam.setHomePage!(startHome), undefined);
      if (startRoute && safe(() => deps.steam.route(), "") !== startRoute) safe(() => deps.steam.navigate(restoreRoute(startRoute)), undefined);
    }
    if (!interruptedBy) {
      await settle(() => deps.steam.sideMenu() === 0, SETTLE_DEFAULT);
      if (safe(() => deps.steam.sideMenu(), 0) !== 0) problems.push("a menu stayed open");
      const home = restoreRoute(startRoute);
      if (startRoute && !(await until(() => deps.steam.route() === home, 3000))) problems.push(`Big Picture did not go back to ${home}`);
      steps.push({ key: "restore", ok: problems.length === 0, ms: Math.max(0, deps.now() - began), ...(problems.length ? { reason: problems.join("; ") } : {}) });
    }
    const out = report({ run, version: started!.version, interrupted: interruptedBy !== undefined, ...(interruptedBy ? { interruptedBy } : {}) });
    await deps.backend.finish(run, out).catch(() => undefined);
    return out;
  }
}

// ---- When an automatic check runs ----

export const IDLE_SECONDS = 300;
export const FIRST_LOOK_MS = 90_000;
export const LOOK_EVERY_MS = 60_000;
export const AFTER_INTERRUPT_MS = 10 * 60_000;
export const MAX_INTERRUPTS = 6;

export type SafetyState = { current?: string; check?: { version?: string; ok?: boolean } | null };
// The check this Core still owes: none yet on this version (after an update, or the first start of a Core that has the
// check at all). A failed check is not repeated by itself; Dashboard > System > Advanced runs it again.
export function checkOwed(state: SafetyState | undefined): boolean {
  const current = state?.current;
  if (typeof current !== "string" || !/^\d+\.\d+\.\d+$/.test(current)) return false;
  return state?.check?.version !== current;
}
// Idle enough to borrow the screen for a minute: no game, Big Picture on screen, no Core UI Tour, and nobody at the
// controller (Core's own count) or the keyboard and mouse (the agent's) for IDLE_SECONDS.
export function idleNow(conditions: CheckConditions | undefined, facts: { runningApp: number; controllerIdleSeconds: number; visible: boolean; busy: boolean }): boolean {
  return idleReason(conditions, facts) === undefined;
}
// 3.4.13 polish (Vonn: no Core check line in agent.log after the 3.4.13 update; he ran the UI Tour at once, so the PC
// was never idle for IDLE_SECONDS): why the check is waiting, in a few words for the log, or undefined when it may run.
export function idleReason(conditions: CheckConditions | undefined, facts: { runningApp: number; controllerIdleSeconds: number; visible: boolean; busy: boolean }): string | undefined {
  if (!conditions?.ok) return "the agent did not answer";
  if (conditions.gameRunning === true || facts.runningApp !== 0) return "a game is running";
  if (!facts.visible) return "Big Picture is not on screen";
  if (facts.busy) return "a UI Tour or a check is running";
  if (!(facts.controllerIdleSeconds >= IDLE_SECONDS)) return `controller used ${Math.max(0, Math.round(facts.controllerIdleSeconds))} s ago`;
  // The agent sends null when Windows gave it no last-input time: unknown, not "just now" (Number(null) is 0, which
  // read as someone at the keyboard and kept the check waiting for ever).
  const raw = conditions.inputIdleSeconds;
  const input = raw === null || raw === undefined ? Number.NaN : Number(raw);
  if (Number.isFinite(input) && input < IDLE_SECONDS) return `keyboard or mouse used ${Math.max(0, Math.round(input))} s ago`;
  return undefined;
}
// The kind of a reason, so a deferral is logged once per kind and not once a minute ("controller used 12 s ago" and
// "... 75 s ago" are one kind).
export const reasonKind = (reason: string) => reason.replace(/\d+ s ago$/, "").trim();

export type SchedulerDeps = {
  state: () => Promise<SafetyState | undefined>;
  conditions: () => Promise<CheckConditions | undefined>;
  facts: () => { runningApp: number; controllerIdleSeconds: number; visible: boolean; busy: boolean };
  run: () => Promise<CheckReport | undefined>;
  notify: (report: CheckReport) => void;
  now: () => number;
  schedule: (callback: () => void, ms: number) => unknown;
  cancel: (timer: unknown) => void;
  // 3.4.13 polish: one line in the agent's log (agent.log) when the check is scheduled, owed, deferred (once per reason),
  // started and finished, so its absence after an update can be read instead of guessed.
  log?: (line: string) => void;
};

// Looks once FIRST_LOOK_MS after Core's plugin starts, then every LOOK_EVERY_MS, until this Core's check has run. An
// interrupted check waits AFTER_INTERRUPT_MS before the next try, and gives up for this session after MAX_INTERRUPTS.
export function installCoreCheckScheduler(deps: SchedulerDeps): () => void {
  let alive = true, timer: unknown, interrupts = 0, notBefore = 0, running = false, owedLogged = false, lastKind = "";
  const log = (line: string) => { try { deps.log?.(`[Core check] ${line}`); } catch { /* Quiet. */ } };
  const next = (ms: number) => { if (alive) timer = deps.schedule(look, ms); };
  async function look() {
    if (!alive || running) return;
    try {
      if (deps.now() < notBefore) return next(LOOK_EVERY_MS);
      const state = await deps.state().catch(() => undefined);
      if (!checkOwed(state)) {
        if (!owedLogged) log(state?.current ? `not owed: Core ${state.current} already has its check (${state?.check?.ok === false ? "failed" : "passed"})` : "not owed: no version from the agent");
        owedLogged = true;
        return;
      }
      if (!owedLogged) { log(`owed for Core ${state?.current}: runs after ${IDLE_SECONDS / 60} idle minutes (no game, Big Picture on screen, no controller, keyboard or mouse input)`); owedLogged = true; }
      const reason = idleReason(await deps.conditions().catch(() => undefined), deps.facts());
      if (reason !== undefined) {
        const kind = reasonKind(reason);
        if (kind !== lastKind) { log(`deferred: ${reason}; looking again every ${LOOK_EVERY_MS / 1000} s`); lastKind = kind; }
        return next(LOOK_EVERY_MS);
      }
      lastKind = "";
      log("starting (idle)");
      running = true;
      const report = await deps.run().catch(() => undefined);
      running = false;
      if (!report) { log("did not start; trying again later"); return next(LOOK_EVERY_MS); }
      if (report.interrupted) {
        log(`interrupted${report.interruptedBy ? ` by ${report.interruptedBy}` : ""}`);
        if (++interrupts >= MAX_INTERRUPTS) { log(`given up for this session after ${MAX_INTERRUPTS} interruptions`); return; }
        notBefore = deps.now() + AFTER_INTERRUPT_MS;
        return next(LOOK_EVERY_MS);
      }
      log(report.ok ? "passed" : report.error ? `could not run: ${String(report.error).slice(0, 80)}` : `failed: ${(report.failed ?? []).join(", ")}`);
      if (!report.ok && !report.error) deps.notify(report);
      // A check that could not even start (no folder, no agent) is tried again later.
      if (report.error) return next(AFTER_INTERRUPT_MS);
    } catch { running = false; next(LOOK_EVERY_MS); }
  }
  log(`scheduled: first look in ${FIRST_LOOK_MS / 1000} s`);
  next(FIRST_LOOK_MS);
  return () => { alive = false; deps.cancel(timer); };
}
