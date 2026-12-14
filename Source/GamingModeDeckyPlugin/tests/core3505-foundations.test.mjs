// Core 3.5.5 (Mark V milestone 2, "Foundations"; docs/eternal/CORE-UI.md "3.5.5 foundations"): the update check after
// every update, the Steam beta check, the switch for smaller updates, the test restore, and the plugin kit's version 2
// (message bus and whenOpened). Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const src = (file) => readFileSync(join(root, "src", file), "utf8");
const repo = (file) => readFileSync(join(root, "..", "..", file), "utf8");
const smoke = loadTs("core3505Smoke.ts");
const lab = loadTs("core3505SteamLab.ts");
const locale = loadTs("core3505Locale.ts");
const bus = loadTs("eternalKitBus.ts");

function clock(start = 1_800_000_000_000) {
  let t = start;
  return { now: () => t, wait: async (ms) => { t += ms; await Promise.resolve(); }, advance: (ms) => { t += ms; } };
}

function smokeDeps(over = {}) {
  const c = clock();
  const state = { menu: 0, tab: undefined, opened: 0, closed: 0 };
  const deps = {
    now: c.now, wait: c.wait, timeout: () => new Promise(() => {}),
    agent: {
      conditions: async () => ({ ok: true, version: "3.5.5", gameRunning: false, inputIdleSeconds: 600, heartbeatAgoSeconds: 5, decky: "Healthy" }),
      facts: async () => ({ ok: true, version: "3.5.5", plugin: "3.5.5", component: false, componentPrevious: false, kept: "3.5.4", frameAccess: "granted", backupConfigured: true }),
      health: async () => ({ rows: [{ id: "plugin-failures", level: "ok" }, { id: "decky-plugins", level: "ok" }] }),
    },
    steam: {
      route: () => "/library/home", runningApp: () => 0, sideMenu: () => state.menu, qamTab: () => state.tab,
      openQam: (tab) => { state.menu = 2; state.tab = tab; state.opened++; }, closeMenus: () => { state.menu = 0; state.closed++; }, coreTab: () => 7,
    },
    dom: { coreUiMarked: () => true, homeDrawn: () => true, qamDrawn: () => true },
    controllerIdleSeconds: () => 300,
    bootCue: () => undefined,
    installedPlugins: () => ["Playhub", "Awesome Mix"],
    ownPluginNames: ["Playhub"],
    interrupted: () => false,
    ...over,
  };
  return { deps, state, c };
}
const meta = { version: "3.5.5", plugin: "3.5.5", from: "3.5.4" };
const step = (report, key) => report.steps.find((item) => item.key === key);

test("update check: a clean run passes every step in order, quietly, under the ten-second budget", async () => {
  const { deps, state } = smokeDeps();
  const { report } = await smoke.runUpdateSmoke(deps, meta);
  assert.equal(report.ok, true);
  assert.deepEqual(report.steps.map((item) => item.key), smoke.SMOKE_STEPS);
  assert.equal(step(report, "quick-access").status, "ok");
  assert.equal(state.opened, 1);
  assert.equal(state.closed, 1, "Quick Access is closed again");
  assert.equal(step(report, "boot-cue").status, "skipped", "an update restart is no power-on");
  assert.ok(report.ms < smoke.SMOKE_BUDGET_MS);
  assert.equal(report.kind, "full");
  assert.equal(report.undoOffered, false);
  assert.equal(smoke.smokeToast(report), "none", "passing is invisible");
});

test("update check: a failure offers Undo through the right way back (full update: the kept Core; smaller update: the kept payload)", async () => {
  let { deps } = smokeDeps({ dom: { coreUiMarked: () => true, homeDrawn: () => false, qamDrawn: () => true } });
  let { report } = await smoke.runUpdateSmoke(deps, meta);
  assert.equal(report.ok, false);
  assert.equal(step(report, "home").status, "failed");
  assert.equal(report.undoOffered, true);
  assert.equal(smoke.smokeToast(report), "undo");
  ({ deps } = smokeDeps({ agent: { ...smokeDeps().deps.agent, facts: async () => ({ ok: true, version: "3.5.5", plugin: "3.5.6", component: true, componentPrevious: true, frameAccess: "granted", backupConfigured: true }),
    health: async () => ({ rows: [{ id: "plugin-failures", level: "attention" }] }) } }));
  ({ report } = await smoke.runUpdateSmoke(deps, { version: "3.5.5", plugin: "3.5.6", from: "3.5.5" }));
  assert.equal(report.kind, "component", "a smaller update is checked as one");
  assert.equal(step(report, "plugins").status, "failed", "a plugin that failed to load fails the check");
  assert.equal(report.undoOffered, true);
  ({ deps } = smokeDeps({ agent: { ...smokeDeps().deps.agent, facts: async () => ({ ok: true, version: "3.5.5", plugin: "3.5.5", kept: null }) }, dom: { coreUiMarked: () => false, homeDrawn: () => true, qamDrawn: () => true } }));
  ({ report } = await smoke.runUpdateSmoke(deps, meta));
  assert.equal(step(report, "core-ui").status, "failed");
  assert.equal(report.undoOffered, false);
  assert.equal(smoke.smokeToast(report), "details", "no way back: the toast opens the details instead");
});

test("update check: Quick Access is never forced (game, controller in use, menu open, a press) and notes never fail", async () => {
  for (const [over, why] of [
    [{ steam: { ...smokeDeps().deps.steam, runningApp: () => 42, route: () => "/library/home" } }, "a game is running"],
    [{ controllerIdleSeconds: () => 2 }, "the controller is in use"],
    [{ interrupted: () => true }, "a button was pressed"],
  ]) {
    const { deps, state } = smokeDeps(over);
    const { report } = await smoke.runUpdateSmoke(deps, meta);
    assert.equal(step(report, "quick-access").status, "skipped");
    assert.equal(step(report, "quick-access").reason, why);
    assert.equal(state.opened, 0);
  }
  const { deps } = smokeDeps({ agent: { ...smokeDeps().deps.agent, facts: async () => ({ ok: true, version: "3.5.5", plugin: "3.5.5", kept: "3.5.4", frameAccess: "signout", backupConfigured: false }) } });
  const { report } = await smoke.runUpdateSmoke(deps, meta);
  assert.equal(report.ok, true);
  assert.equal(step(report, "frame-counter").status, "warning");
  assert.equal(step(report, "backup").status, "warning");
});

test("update check: a silent agent fails fast (time-boxed calls), a stuck start-up sequence is caught", async () => {
  const never = () => new Promise(() => {});
  const { deps, c } = smokeDeps({ agent: { conditions: never, facts: never, health: never }, bootCue: () => ({ cueAt: 1_800_000_000_000 - 60_000 }) });
  deps.timeout = c.wait;
  const { report } = await smoke.runUpdateSmoke(deps, meta);
  assert.equal(step(report, "agent").status, "failed");
  assert.equal(step(report, "routes").status, "failed");
  assert.equal(step(report, "boot-cue").status, "failed");
  assert.ok(report.ms <= smoke.SMOKE_BUDGET_MS + 1000, `took ${report.ms} ms`);
  assert.deepEqual(smoke.smokeBuild({ version: "3.5.5" }, { version: "3.5.5", plugin: "3.5.6" }), { version: "3.5.5", plugin: "3.5.6" });
  assert.equal(smoke.smokeBuild({ version: "0.0.0" }, undefined), undefined);
});

test("Steam beta check: what Core relies on, the snapshot, what changed, and the baseline", () => {
  const keys = lab.reliedKeys();
  assert.ok(keys.includes("quickaccess.TabGroupPanel") && keys.includes("gamepaddialog.FieldLabel"), "signature keys are relied on");
  assert.ok(keys.every((name) => /^[a-z]+\.[A-Za-z0-9_-]+$/.test(name)));
  const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8"));
  const maps = Object.fromEntries(Object.entries(fixture.maps).map(([name, map]) => [name, Object.fromEntries(map.keys.map((key) => [key, `_${key}`]))]));
  const good = lab.labSnapshot(maps, { "core-style": true, "core-style-last": true, home: true, "quick-access": true }, { "/library/home": true });
  assert.ok(good.maps.includes("quickaccess") && good.keys.length > 20 && good.targets.length > 0 && good.checks.length === 4 && good.routes.length === 1);
  const steam = { steamVersion: "1765432100", branch: "stable" };
  let record = lab.labRecordAfter(null, steam, good, "2026-12-14T04:00:00.000Z");
  assert.equal(record.last.ok, true, "the first run is the baseline");
  assert.equal(lab.labOwed(record, steam), false);
  const next = { steamVersion: "1765999999", branch: "publicbeta" };
  assert.equal(lab.labOwed(record, next), true, "a new Steam version or branch owes a check");
  const broken = JSON.parse(JSON.stringify(maps));
  delete broken.quickaccess;
  delete broken.gamepaddialog.FieldLabel;
  const now = lab.labSnapshot(broken, { "core-style": true, home: false }, {});
  record = lab.labRecordAfter(record, next, now, "2026-12-15T04:00:00.000Z");
  assert.equal(record.last.ok, false);
  assert.deepEqual(record.last.changes.maps, ["quickaccess"]);
  assert.ok(record.last.changes.keys.includes("gamepaddialog.FieldLabel"));
  assert.ok(record.last.changes.checks.includes("home") && record.last.changes.routes.includes("/library/home"));
  assert.equal(record.good.steamVersion, "1765432100", "a changed run keeps the old baseline");
  assert.equal(record.last.baseline, "1765432100");
  const accepted = lab.labRecordAfter(record, next, now, "2026-12-15T05:00:00.000Z", true);
  assert.equal(accepted.last.ok, true);
  assert.equal(accepted.good.steamVersion, "1765999999", "accepting makes this run the baseline");
  assert.deepEqual(lab.labSteam({ current: "beta", branch: null, version: "1765999999" }, undefined), { steamVersion: "1765999999", branch: "beta" });
  assert.deepEqual(lab.labSteam({ current: "other", branch: "steamdeck_publicbeta" }, { nSteamVersion: 1765 }), { steamVersion: "1765", branch: "steamdeck_publicbeta" });
  assert.equal(lab.labWaitReason({ gameRunning: true, visible: true, busy: false, controllerIdleSeconds: 999, inputIdleSeconds: 999 }), "a game is running");
  assert.equal(lab.labWaitReason({ gameRunning: false, visible: true, busy: false, controllerIdleSeconds: 5, inputIdleSeconds: 999 }), "the controller is in use");
  assert.equal(lab.labWaitReason({ gameRunning: false, visible: true, busy: false, controllerIdleSeconds: 5, inputIdleSeconds: 999 }, true), undefined, "Check now needs no idle wait");
  assert.deepEqual(Object.keys(lab.keyNames({ quickaccess: { Tab: "_a" }, "Bad Name": { x: "y" } })), ["quickaccess"], "only names, never classes");
});

test("Steam beta check never changes Steam's channel", () => {
  const wiring = src("Core3505Foundations.tsx");
  assert.ok(!wiring.includes("core_steam_channel_set") && !/SetSteamBeta|SetBeta|BetaParticipation/.test(wiring));
  assert.ok(wiring.includes("call<[], any>(\"core_steam_channel\")"), "it only reads the channel");
});

test("message bus: namespaced topics, plain JSON only, no paths or credentials, capped, rate-limited, never throws", async () => {
  const c = clock();
  const queue = [];
  const b = bus.createBus({ now: c.now, later: (fn) => queue.push(fn) });
  const flush = () => { while (queue.length) queue.shift()(); };
  const mix = b.join("awesome-mix"), collector = b.join("eternal-collector");
  assert.ok(mix && collector && Object.isFrozen(mix));
  assert.equal(b.join("Bad Name"), null);
  assert.equal(b.join(42), null);
  const got = [];
  const off = collector.subscribe("awesome-mix/now-playing", (message) => got.push(message));
  collector.subscribe("awesome-mix/*", () => { throw new Error("a subscriber's own failure"); });
  assert.equal(mix.publish("now-playing", { title: "Song", artist: "A", seconds: 12, tags: ["x"] }), true);
  assert.equal(got.length, 0, "delivered on a later tick, never inside publish");
  flush();
  assert.equal(got.length, 1);
  assert.equal(got[0].topic, "awesome-mix/now-playing");
  assert.equal(got[0].from, "awesome-mix", "the namespace is the publisher's own; it cannot speak for another");
  assert.ok(Object.isFrozen(got[0].payload));
  for (const bad of [{ f: () => 1 }, { token: "abc" }, { apiKey: "x" }, { path: "C:\\Users\\vonn\\a.txt" }, { url: "file:///etc/passwd" }, { auth: "Bearer abc.def" },
    { n: Infinity }, new Date(), { deep: [[[[[[[[[[1]]]]]]]]]] }, { big: "x".repeat(1999) + "y".repeat(0), more: "z".repeat(1999), more2: "q".repeat(1999), more3: "w".repeat(1999), more4: "e".repeat(1999) }, Symbol("s")]) {
    assert.equal(mix.publish("now-playing", bad), false, JSON.stringify(String(bad)));
  }
  assert.equal(mix.publish("Bad/Topic", {}), false);
  assert.equal(mix.publish("x".repeat(60), {}), false);
  let sent = 0;
  c.advance(bus.BUS_LIMITS.publishWindowMs + 1);
  for (let i = 0; i < 30; i++) if (mix.publish("tick", { i })) sent++;
  assert.equal(sent, bus.BUS_LIMITS.publishBurst, "rate-limited per namespace");
  c.advance(bus.BUS_LIMITS.publishWindowMs + 1);
  assert.equal(mix.publish("tick", { i: 99 }), true, "the window moves on");
  off();
  flush();
  mix.publish("now-playing", { title: "Next" });
  flush();
  assert.equal(got.length, 1, "unsubscribed");
  collector.leave();
  assert.equal(collector.publish("ready", {}), false, "a handle that left answers false");
  assert.equal(b.size(), 0, "leaving drops every subscription");
  for (const call of [() => mix.subscribe(null, null), () => mix.subscribe("nope", () => {}), () => mix.publish(undefined), () => b.join(undefined)]) assert.doesNotThrow(call);
  b.close();
  assert.equal(b.join("awesome-mix"), null, "after Core unloads the bus answers nothing");
});

test("whenOpened: runs once when the page opens (at once if open), cancellable, polls only while something waits", async () => {
  let route = "/library/home";
  let polls = 0, stops = 0, tick;
  const queue = [];
  const lazy = bus.createLazyOpen({ route: () => route, every: (fn) => { polls++; tick = fn; return () => { stops++; }; }, later: (fn) => queue.push(fn) });
  const flush = () => { while (queue.length) queue.shift()(); };
  let ran = 0;
  lazy.whenOpened("/eternal-collector", () => { ran++; });
  assert.equal(polls, 1);
  tick(); flush();
  assert.equal(ran, 0);
  route = "/eternal-collector/settings";
  tick(); flush();
  assert.equal(ran, 1);
  tick(); flush();
  assert.equal(ran, 1, "once");
  assert.equal(stops, 1, "the poll stops when nothing waits");
  let now = 0;
  lazy.whenOpened("/eternal-collector", () => { now++; });
  flush();
  assert.equal(now, 1, "already open: runs on the next tick");
  const cancel = lazy.whenOpened("/library/app/", () => { throw new Error("never"); });
  cancel();
  route = "/library/app/123"; if (tick) tick(); flush();
  assert.equal(typeof lazy.whenOpened("../x", () => {}), "function", "a bad page answers a no-op cancel");
  assert.equal(lazy.pending(), 0);
  assert.doesNotThrow(() => lazy.whenOpened("/x", () => { throw new Error("own"); }));
});

test("kit version 2: published beside version 1, which is unchanged; deep-frozen; removed on unload", () => {
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children } }), Fragment: "fragment" };
  const decky = { SP_REACT: React, DFL: { Focusable: "Focusable", DialogButton: "DialogButton" }, toaster: { toast: () => {} } };
  const bridge = loadTs("eternalKitBridge.ts", { "./decky": decky }, new Map());
  const host = {};
  const stop1 = bridge.installEternalKit(host);
  const stop2 = bridge.installEternalKit2(host, { route: () => "/library/home", every: () => () => {}, later: (fn) => fn() });
  assert.equal(host.__eternalKit.version, 1);
  assert.deepEqual(Object.keys(host.__eternalKit).sort(), [...bridge.KIT_MEMBERS].sort(), "version 1 keeps exactly its members");
  assert.equal(host.__eternalKit.has("bus"), false);
  const kit = host.__eternalKit2;
  assert.equal(kit.version, 2);
  assert.deepEqual(Object.keys(kit).sort(), [...bridge.KIT2_MEMBERS].sort());
  assert.ok(kit.has("bus") && kit.has("lazy") && kit.has("row"));
  assert.ok(Object.isFrozen(kit) && Object.isFrozen(kit.bus));
  assert.throws(() => { host.__eternalKit2 = {}; }, TypeError);
  const handle = kit.bus.join("forge");
  assert.equal(handle.namespace, "forge");
  let opened = 0;
  kit.whenOpened("/library/home", () => { opened++; });
  assert.equal(opened, 1);
  stop2();
  assert.equal(host.__eternalKit2, undefined);
  assert.equal(handle.publish("x", {}), false, "unloading Core's plugin closes the bus");
  assert.equal(host.__eternalKit.version, 1, "version 1 stays until its own clean-up");
  stop1();
  const sources = src("eternalKitBus.ts");
  assert.ok(!/^import /m.test(sources), "the bus imports nothing: no backend, no Decky API, no storage");
  assert.ok(!/fetch\(|XMLHttpRequest|localStorage|callable|backendCall/.test(sources));
});

test("words: every key in Core's 12 languages; no plumbing, no Steam blue, no 'gold'; Health's copies match", () => {
  const en = locale.foundationsCopy("en");
  assert.equal(locale.FOUNDATIONS_LANGUAGES.length, 12);
  for (const language of locale.FOUNDATIONS_LANGUAGES) {
    const words = locale.foundationsCopy(language);
    for (const key of Object.keys(en)) assert.ok(words[key], `${language}.${key}`);
    for (const key of Object.keys(en.steps)) assert.ok(words.steps[key], `${language}.steps.${key}`);
    const all = JSON.stringify(words);
    assert.ok(!/Decky|Playhub|CSS Loader|gaming-mode|homebrew/i.test(all), `${language}: no plumbing in the words`);
    assert.ok(!/\bgold\b/i.test(all));
  }
  const health = loadTs("healthReport.ts", { "./decky": {} });
  for (const language of locale.FOUNDATIONS_LANGUAGES) {
    const words = locale.foundationsCopy(language);
    const row = health.FOUNDATION_ROW_WORDS[language];
    assert.equal(row.words.r_update, words.checkTitle);
    assert.equal(row.words.labChanged, words.labChanged);
    assert.deepEqual(row.steps, words.steps);
  }
  for (const file of ["Core3505Foundations.tsx", "core3505Smoke.ts", "core3505SteamLab.ts", "eternalKitBus.ts", "core3505Locale.ts"]) {
    const text = src(file);
    assert.ok(!text.includes(":has(") && !text.includes("[class*="), `${file}: no :has() or [class*=]`);
    assert.ok(!/#1a9fff|#1A9FFF|#1b2838|#66c0f4/.test(text), `${file}: no Steam blue`);
  }
});

test("Health: the two rows read in Core's words", () => {
  const health = loadTs("healthReport.ts", { "./decky": {} });
  const report = { rows: [
    { id: "update-check", level: "attention", state: "failed", data: { version: "3.5.5", plugin: "3.5.6", kind: "component", from: "3.5.5", at: new Date().toISOString(), failed: ["home", "plugins"], warnings: [], undoOffered: true } },
    { id: "steam-lab", level: "attention", state: "changed", data: { steamVersion: "1765999999", branch: "publicbeta", missingMaps: ["quickaccess"], missingKeys: ["gamepaddialog.FieldLabel"], brokenTargets: [], failedChecks: ["home"], missingRoutes: [] } },
  ] };
  const lines = health.healthLines(report, "en");
  const flat = JSON.stringify(lines);
  assert.ok(flat.includes("After the update") && flat.includes("Didn't work: Home, Plugins") && flat.includes("small update"), flat.slice(0, 400));
  assert.ok(flat.includes("Steam beta check") && flat.includes("Steam changed 3 things Core relies on") && flat.includes("Class maps gone: quickaccess"), flat.slice(0, 600));
});

test("wiring: hooks, pages, backend calls and the agent's routes agree", () => {
  const index = src("index.tsx");
  assert.ok(index.includes("installUpdateCheck(() => currentLocale)") && index.includes("installSteamLab(() => currentLocale)") && index.includes("installEternalKit2(window"));
  assert.ok(/stopEternalKit2, stopUpdateCheck, stopSteamLab/.test(index), "all three are undone on unload");
  assert.ok(src("CoreSettings3420.tsx").includes("<SteamLabRow locale={locale} />") && src("CoreSettings3420.tsx").includes("<SmallUpdatesRows locale={locale} />"));
  assert.ok(src("CoreBackupPage.tsx").includes("<TestRestoreRow"));
  const main = readFileSync(join(root, "main.py"), "utf8");
  const copy = readFileSync(join(root, "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py"), "utf8");
  assert.equal(main, copy, "main.py is mirrored byte for byte");
  const wiring = src("Core3505Foundations.tsx");
  for (const name of [...wiring.matchAll(/call<[^>]*>\("([a-z_]+)"/g)].map((match) => match[1])) assert.ok(main.includes(`async def ${name}(`), `main.py has ${name}`);
  for (const route of ["/core/component/settings?enabled=", "/core/component/rollback?confirm=1", "/core/update-check/facts", "/core/backup/test-restore"]) assert.ok(main.includes(route), route);
  const agent = (file) => repo(join("Source", "GamingModeAgent", "GamingMode.Services", file));
  assert.ok(agent("MarkIIIHost.ComponentUpdate.cs").includes("\"/core/component/rollback\""));
  assert.ok(agent("MarkIIIHost.ConsoleBackup.cs").includes("\"/core/backup/test-restore\""));
  assert.ok(agent("MarkIIIHost.Foundations.cs").includes("\"/core/update-check/facts\""));
  assert.ok(main.includes("async def core_component_rollback(self, confirm=0):") && main.includes("if isinstance(confirm, bool) or confirm != 1:"), "Undo needs confirm=1");
});

test("docs: CORE-UI.md, UPDATES.md, BACKUP.md, PLUGIN-KIT.md and GAUNTLET-CONTAINMENT.md carry 3.5.5", () => {
  const doc = (name) => repo(join("docs", "eternal", name));
  assert.ok(doc("CORE-UI.md").includes("## 3.5.5 foundations"));
  assert.ok(doc("UPDATES.md").includes("Small updates for Core's plugin"));
  assert.ok(doc("BACKUP.md").includes("Test restore"));
  assert.ok(doc("PLUGIN-KIT.md").includes("__eternalKit2") && doc("PLUGIN-KIT.md").includes("whenOpened"));
  assert.ok(doc("GAUNTLET-CONTAINMENT.md").includes("boot-loop"));
});

test("CI: the Steam beta check's offline half runs against the recorded snapshots and is a release step", async () => {
  const { spawnSync } = await import("node:child_process");
  const run = spawnSync(process.execPath, [join(root, "tools", "steam-lab-ci.mjs")], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.ok(run.stdout.includes("recorded snapshot"));
  const workflow = repo(join(".github", "workflows", "eternal-release.yml"));
  assert.ok(workflow.includes("node --test tests/core3505-foundations.test.mjs") && workflow.includes("node tools/steam-lab-ci.mjs") && workflow.includes("tests.test_core_foundations"));
  const backend = readFileSync(join(root, "quick_settings", "core_foundations.py"), "utf8");
  assert.ok(backend.includes("steam-class-maps-") && backend.includes("\"partial\": False"), "the PC's export matches the CI tool's file pattern");
});
