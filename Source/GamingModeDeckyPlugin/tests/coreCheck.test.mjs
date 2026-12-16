import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Mark IV safety net (docs/eternal/SAFETY-NET.md): the Core check. Whole runs against a fake Steam (every step, a failure,
// the shortcut always removed, an interruption that records nothing and leaves the user where they went), the scheduler
// (only when owed and idle, a failure notified, an interruption retried later), the Health row and the 12 languages.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const local = { "./coreUiTour": "coreUiTour.ts", "./healthReport": "healthReport.ts", "./core3506": "core3506.ts", "./core3508": "core3508.ts", "./core3507Hdr": "core3507Hdr.ts" };
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"), { compilerOptions }).outputText;
  const require = name => local[name] ? load(local[name]) : {};
  vm.runInNewContext(code, { exports, require, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, Date, Intl, Promise, console, Symbol, URL, RegExp, Error, Proxy, isFinite: Number.isFinite });
  cache.set(file, exports);
  return exports;
}
const check = load("coreCheck.ts");
const words = load("coreCheckLocale.ts");
const health = load("healthReport.ts");

const EXE = "C:\\Users\\v\\AppData\\Local\\GamingMode\\GamingMode.exe";
function fakeSteam(options = {}) {
  const state = { route: "/library", sideMenu: 0, qamTab: undefined, homePage: "consoles", running: 0, shortcuts: new Map(), nextId: 3000000001, removed: [], launched: [],
    captures: [], finished: undefined, navigations: [], interrupt: undefined, clock: 0 };
  const deps = {
    now: () => state.clock,
    wait: async ms => { state.clock += ms; options.tick?.(state); },
    trigger: options.trigger ?? "update",
    agent: {
      conditions: async () => options.conditions ?? { ok: true, version: "3.4.12", gameRunning: false, inputIdleSeconds: 900, heartbeatAgoSeconds: 12, decky: "Healthy" },
      shortcut: async () => options.shortcut ?? { name: "Core check", exe: EXE, startDir: "C:\\Users\\v\\AppData\\Local\\GamingMode", launchOptions: "smoke-noop" },
    },
    backend: {
      start: async () => ({ ok: true, run: "core-check-3.4.12-20261205-041500", version: "3.4.12" }),
      capture: async (run, index, key) => { state.captures.push(key); return { ok: true, png: `${String(index).padStart(2, "0")}-${key}.png` }; },
      finish: async (run, report) => { state.finished = report; return { ok: true }; },
    },
    steam: {
      route: () => state.route,
      navigate: route => { state.navigations.push(route); state.route = route; },
      homePage: () => state.homePage,
      setHomePage: page => { state.homePage = page; },
      closeMenus: () => { state.sideMenu = 0; state.qamTab = undefined; },
      sideMenu: () => state.sideMenu,
      qamTab: () => state.qamTab,
      openQam: tab => { if (options.qamBroken) return; state.sideMenu = 2; state.qamTab = tab; },
      coreTab: () => 0x50484B,
      runningApp: () => state.running,
      findShortcut: (name, exe) => { for (const [id, info] of state.shortcuts) if (info.name === name && info.exe === exe) return id; return undefined; },
      addShortcut: async info => { const id = state.nextId++; state.shortcuts.set(id, info); return id; },
      removeShortcut: id => { state.removed.push(id); state.shortcuts.delete(id); },
      shortcutExists: id => state.shortcuts.has(id),
      launch: id => {
        state.launched.push(id);
        if (options.noLaunch) return;
        state.running = id;
        // The no-op game exits by itself after a few seconds; Big Picture comes back to the game's page.
        const end = state.clock + 6000;
        options.tickGame = s => { if (s.running === id && s.clock >= end) { s.running = 0; if (!s.interrupt) s.route = options.stuckRoute ?? `/library/app/${id}`; } };
      },
    },
    dom: {
      docs: () => [],
      homeDrawn: () => !options.homeBroken && state.route.startsWith("/library/home"),
      qamPageIs: id => state.qamTab === id,
      coreTabDrawn: () => state.qamTab === 0x50484B,
    },
    interrupted: () => state.interrupt,
  };
  const tick = options.tick;
  options.tick = s => { tick?.(s); options.tickGame?.(s); };
  return { state, deps };
}

test("a whole check: every step passes, screenshots kept, shortcut removed, Big Picture back where it was", async () => {
  const { state, deps } = fakeSteam();
  const report = await check.runCoreCheck(deps);
  assert.equal(report.ok, true, JSON.stringify(report.steps));
  assert.deepEqual(report.steps.map(step => step.key), check.CHECK_STEPS);
  assert.deepEqual(state.captures, ["home", "quick-access", "core-tab", "game-launch", "game-return"]);
  assert.equal(state.launched.length, 1);
  assert.equal(state.shortcuts.size, 0, "the check's shortcut is gone");
  assert.deepEqual(state.removed, state.launched);
  assert.equal(state.route, "/library", "back on the page it started on");
  assert.equal(state.homePage, "consoles", "Home's page as it was");
  assert.equal(state.sideMenu, 0, "menus closed");
  assert.equal(state.finished.ok, true);
});

test("a failed step is reported with its reason, and the rest still runs and is put back", async () => {
  const { state, deps } = fakeSteam({ homeBroken: true });
  const report = await check.runCoreCheck(deps);
  assert.equal(report.ok, false);
  assert.deepEqual([...report.failed], ["home"]);
  assert.ok(report.steps.find(step => step.key === "home").reason);
  assert.equal(state.shortcuts.size, 0);
  assert.equal(state.route, "/library");
});

test("a game that never starts or never comes back fails those steps; the shortcut still goes", async () => {
  let run = fakeSteam({ noLaunch: true });
  let report = await check.runCoreCheck(run.deps);
  assert.deepEqual([...report.failed], ["game-launch", "game-return"]);
  assert.equal(run.state.shortcuts.size, 0);
  run = fakeSteam({ stuckRoute: "/externalweb" });
  report = await check.runCoreCheck(run.deps);
  assert.deepEqual([...report.failed], ["game-return"]);
  assert.equal(run.state.shortcuts.size, 0);
});

test("a heartbeat that stopped, an agent that does not answer, a missing shortcut", async () => {
  let run = fakeSteam({ conditions: { ok: true, decky: "NotLoaded", heartbeatAgoSeconds: 400 } });
  assert.deepEqual([...(await check.runCoreCheck(run.deps)).failed], ["heartbeat"]);
  run = fakeSteam({ shortcut: { name: "Other", exe: EXE, launchOptions: "smoke-noop" } });
  const report = await check.runCoreCheck(run.deps);
  assert.deepEqual([...report.failed], ["game-launch", "game-return"]);
  assert.equal(run.state.launched.length, 0, "never launches anything the agent did not hand over");
});

test("a leftover shortcut from an interrupted check is reused, never duplicated", async () => {
  const { state, deps } = fakeSteam();
  state.shortcuts.set(42, { name: "Core check", exe: EXE });
  const report = await check.runCoreCheck(deps);
  assert.equal(report.ok, true);
  assert.deepEqual(state.launched, [42]);
  assert.equal(state.shortcuts.size, 0);
});

test("an interruption stops at once, records nothing, removes the shortcut and leaves a user who moved where they went", async () => {
  const options = { tick: s => { if (s.running && !s.interrupt) { s.interrupt = "input"; s.route = "/library/app/570"; } } };
  const { state, deps } = fakeSteam(options);
  const report = await check.runCoreCheck(deps);
  assert.equal(report.interrupted, true);
  assert.equal(report.ok, false);
  assert.equal(report.failed.length, 0, "an interruption is not a failure");
  assert.equal(state.shortcuts.size, 0, "the shortcut goes once the check's game has ended");
  assert.equal(state.route, "/library/app/570", "the user's page is left alone");
  assert.equal(state.finished.interrupted, true);
});

test("a game that is not the check's own interrupts it", async () => {
  const options = { tick: s => { if (s.route.startsWith("/library/home") && !s.running) s.running = 570; } };
  const { deps } = fakeSteam(options);
  const report = await check.runCoreCheck(deps);
  assert.equal(report.interrupted, true);
  assert.equal(report.interruptedBy, "game");
});

test("the scheduler: only when this Core's check is owed and the PC is idle; a failure is notified; an interruption waits", async () => {
  assert.equal(check.checkOwed({ current: "3.4.12", check: { version: "3.4.11", ok: true } }), true);
  assert.equal(check.checkOwed({ current: "3.4.12", check: null }), true);
  assert.equal(check.checkOwed({ current: "3.4.12", check: { version: "3.4.12", ok: false } }), false, "a failed check is not repeated by itself");
  const idleFacts = { runningApp: 0, controllerIdleSeconds: 600, visible: true, busy: false };
  const conditions = { ok: true, gameRunning: false, inputIdleSeconds: 600 };
  assert.equal(check.idleNow(conditions, idleFacts), true);
  assert.equal(check.idleNow(conditions, { ...idleFacts, controllerIdleSeconds: 30 }), false, "someone at the controller");
  assert.equal(check.idleNow({ ...conditions, inputIdleSeconds: 30 }, idleFacts), false, "someone at the keyboard or mouse");
  assert.equal(check.idleNow({ ...conditions, gameRunning: true }, idleFacts), false, "a game");
  assert.equal(check.idleNow(conditions, { ...idleFacts, visible: false }), false, "Big Picture not on screen");
  assert.equal(check.idleNow(conditions, { ...idleFacts, busy: true }), false, "a UI Tour");

  const timers = [];
  let now = 0, runs = 0, notified = 0, result = { ok: false, failed: ["home"], interrupted: false, steps: [] };
  const stop = check.installCoreCheckScheduler({
    state: async () => ({ current: "3.4.12", check: runs > 0 && !result.interrupted ? { version: "3.4.12" } : null }),
    conditions: async () => conditions, facts: () => idleFacts,
    run: async () => { runs++; return result; }, notify: () => { notified++; },
    now: () => now, schedule: (callback, ms) => { timers.push({ callback, ms }); return timers.length; }, cancel: () => {},
  });
  assert.equal(timers[0].ms, check.FIRST_LOOK_MS);
  await timers.shift().callback();
  assert.equal(runs, 1);
  assert.equal(notified, 1, "a failure raises one notification");
  assert.equal(timers.length, 0, "done for this version");
  stop();

  result = { ok: false, failed: [], interrupted: true, steps: [] };
  runs = 0;
  const stop2 = check.installCoreCheckScheduler({
    state: async () => ({ current: "3.4.12", check: null }), conditions: async () => conditions, facts: () => idleFacts,
    run: async () => { runs++; return result; }, notify: () => { notified++; },
    now: () => now, schedule: (callback, ms) => { timers.push({ callback, ms }); return timers.length; }, cancel: () => {},
  });
  await timers.shift().callback();
  assert.equal(runs, 1);
  await timers.shift().callback();
  assert.equal(runs, 1, "not again right after an interruption");
  now += check.AFTER_INTERRUPT_MS;
  await timers.shift().callback();
  assert.equal(runs, 2, "tried again after the pause");
  assert.equal(notified, 1, "an interruption is never notified");
  stop2();
});

test("3.4.13 polish: the scheduler logs when it is scheduled, owed, deferred (once per reason) and started", async () => {
  const idleFacts = { runningApp: 0, controllerIdleSeconds: 600, visible: true, busy: false };
  const conditions = { ok: true, gameRunning: false, inputIdleSeconds: 600 };
  assert.equal(check.idleReason(conditions, idleFacts), undefined);
  assert.equal(check.idleReason(conditions, { ...idleFacts, controllerIdleSeconds: 12.4 }), "controller used 12 s ago");
  assert.equal(check.idleReason({ ...conditions, inputIdleSeconds: 3 }, idleFacts), "keyboard or mouse used 3 s ago");
  assert.equal(check.idleReason({ ...conditions, inputIdleSeconds: null }, idleFacts), undefined, "null is unknown, never 'just now'");
  assert.equal(check.idleNow({ ...conditions, inputIdleSeconds: null }, idleFacts), true);
  assert.equal(check.idleReason(conditions, { ...idleFacts, busy: true }), "a UI Tour or a check is running");
  assert.equal(check.reasonKind("controller used 12 s ago"), check.reasonKind("controller used 75 s ago"));
  const lines = [], timers = [];
  let facts = { ...idleFacts, busy: true }, runs = 0;
  const stop = check.installCoreCheckScheduler({
    state: async () => ({ current: "3.4.13", check: runs ? { version: "3.4.13", ok: true } : null }),
    conditions: async () => conditions, facts: () => facts,
    run: async () => { runs++; return { ok: true, failed: [], interrupted: false, steps: [] }; }, notify: () => {},
    now: () => 0, schedule: (callback, ms) => { timers.push({ callback, ms }); return timers.length; }, cancel: () => {},
    log: line => lines.push(line),
  });
  assert.match(lines[0], /^\[Core check\] scheduled: first look in 90 s$/);
  await timers.shift().callback();
  assert.match(lines[1], /owed for Core 3\.4\.13: runs after 5 idle minutes/);
  assert.match(lines[2], /deferred: a UI Tour or a check is running/);
  await timers.shift().callback();
  assert.equal(lines.length, 3, "the same reason is not logged again");
  facts = { ...idleFacts, controllerIdleSeconds: 20 };
  await timers.shift().callback();
  assert.match(lines[3], /deferred: controller used 20 s ago/);
  facts = idleFacts;
  await timers.shift().callback();
  assert.match(lines[4], /starting \(idle\)/);
  assert.match(lines[5], /passed/);
  assert.equal(runs, 1);
  stop();
  const wiring = readFileSync(new URL("../src/CoreCheckPanel.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(wiring, /log: checkLog,\n  \}\);/, "the scheduler's lines reach agent.log");
  assert.match(wiring, /function checkLog\(line: string\) \{[\s\S]*?logToAgent\(line\);/);
});

test("words: the notification, the Health row and going back with the settings, in 12 languages", () => {
  assert.equal(words.problemLine(1, "en"), "Core checked itself after the update: 1 problem");
  assert.equal(words.problemLine(3, "en"), "Core checked itself after the update: 3 problems");
  assert.equal(words.coreCheckLanguages.length, 12);
  assert.equal(health.safetyLanguages.length, 12);
  const keys = Object.keys(words.coreCheckCopy("en"));
  for (const language of words.coreCheckLanguages) {
    const copy = words.coreCheckCopy(language);
    assert.deepEqual(Object.keys(copy).sort(), [...keys].sort(), language);
    for (const value of Object.values(copy)) assert.doesNotMatch(value, /Playhub|Decky|desktop|on your PC/i, `${language}: ${value}`);
    assert.match(copy.backWithData, /\{version\}/); assert.match(copy.backWithData, /\{date\}/);
    const steps = health.safetyWords(language).steps;
    assert.deepEqual(Object.keys(steps).sort(), [...check.CHECK_STEPS].sort(), language);
  }
  const line = health.safetyLine("check-failed", { checkSteps: ["home", "game-return"], kept: "3.4.11" }, "en", () => "today");
  assert.equal(line.value, "Last Core check: 2 problems");
  assert.ok(line.details.includes("Core 3.4.11 kept for going back"));
  assert.ok(line.details.some(detail => detail.includes("Home") && detail.includes("Coming back from a game")));
  assert.equal(health.safetyLine("ready", {}, "it", () => "").value, "Pronto per tornare indietro");
  assert.equal(health.healthCopy("en").r_safety, "Safety net");
});

test("wiring: installed at Core's start, a row in Dashboard > System > Advanced, the Updates page offers going back with the settings", () => {
  const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(source("index.tsx"), /(?:installOptionalHook|deferHook)\("Core check", \(\) => installCoreCheck\(/);
  // 3.4.16 (G8): System > Advanced is a page of Steam Settings > Core (CoreSystemPage.tsx).
  assert.match(source("CoreSystemPage.tsx"), /<CoreCheckRow locale=\{locale\} \/>/);
  assert.match(source("CoreUpdatesPanel.tsx"), /call<\[number, boolean\], unknown>\("core_update_rollback", 1, true\)/);
  const panel = source("CoreCheckPanel.tsx");
  assert.match(panel, /event\.preventDefault\(\); event\.stopPropagation\(\);\s*onInput\(\);/, "the press that stops the check is swallowed");
  assert.doesNotMatch(panel, /\.click\(\)/, "the check never clicks anything");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  for (const method of ["core_safety_state", "core_smoke_conditions", "core_smoke_shortcut", "core_check_start", "core_check_capture", "core_check_finish"])
    assert.match(main, new RegExp(`async def ${method}\\(`), method);
  const updates = load("coreUpdates.ts");
  const view = updates.parseCoreUpdate({ current: "3.4.12", previous: { version: "3.4.11" }, previousData: { name: "x", at: "2026-12-05T04:15:00Z" }, dataRestore: { ok: true, code: "restored", at: "2026-12-05T04:20:00Z", rollback: true } });
  assert.equal(view.previousData.at, "2026-12-05T04:15:00Z");
  assert.equal(view.dataRestore.code, "restored");
  assert.equal(updates.parseCoreUpdate({ current: "3.4.12", previousData: { at: "2026-12-05T04:15:00Z" } }).previousData, undefined, "no settings to go back to without a kept Core");
});
