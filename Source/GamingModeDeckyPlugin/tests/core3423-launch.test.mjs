// Eternal Core 3.4.23 (QUEUE-3.4.15 AC13; Vonn: Warp did not play on the TV at all on 3.4.22; spec update 01:21): every
// launch step logged as "Core launch:", B only closes on B, a blur before the game runs keeps Warp up, the ring, title,
// subtitle, stalled sweep and "Taking longer than usual", the launch probe the tour records.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const cache = new Map();
const launch = loadTs("coreLaunchScreen.ts", {}, cache);
const log = loadTs("coreLaunchLog.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const plain = (value) => JSON.parse(JSON.stringify(value));

// A fake clock, timers and a document just big enough for installLaunchScreen.
function harness(settings = {}, extra = {}) {
  let now = 0; const queue = [];
  const timers = { set: (fn, ms) => { const h = { at: now + ms, fn }; queue.push(h); return h; }, clear: h => { const i = queue.indexOf(h); if (i >= 0) queue.splice(i, 1); } };
  const advance = ms => { const end = now + ms; for (;;) { queue.sort((a, b) => a.at - b.at); const next = queue[0]; if (!next || next.at > end) break; queue.shift(); now = next.at; next.fn(); } now = end; };
  const lines = [];
  const el = () => {
    const node = { children: [], classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } }, attrs: {}, style: { setProperty() {} },
      setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); }, remove() { this.removed = true; },
      querySelector: () => null, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } };
    return node;
  };
  let root;
  const doc = { createElement: () => { const n = el(); root ??= n; return n; }, getElementById: () => null, head: el(), body: { appendChild(n) { root = n; } }, documentElement: el(), defaultView: undefined };
  const screen = launch.installLaunchScreen({
    settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS, ...settings }), standDown: () => false,
    copy: () => ({ close: "Close", steps: { starting: "Starting", waitingGame: "Waiting for the game", controller: "Controller", license: "Licence", files: "Files", cloud: "Saves", stats: "Stats", installing: "Installing", delayed: "Waiting", updating: "Updating", preparing: "Preparing", confirm: "Confirm" } }),
    art: () => ({ logo: [], name: "Persona 3 Reload", subtitle: "Steam", icon: [] }), doc: () => doc, now: () => now, timers, log: line => lines.push(line), reduced: () => true, ...extra,
  });
  return { screen, advance, lines, root: () => root };
}

test("AC13: every launch step is logged as \"Core launch:\", and why Warp was not shown", () => {
  const { screen, lines } = harness();
  screen.start([7, "2161700", "LaunchApp"]);
  screen.task([7, "2161700", "SynchronizingCloud"]);
  screen.task([7, "2161700", "ShowInterstitials"]);
  screen.lifetime(2161700, true);
  assert.ok(lines.every(line => line.startsWith(launch.LAUNCH_LOG_PREFIX)), lines.join(" | "));
  assert.ok(lines.some(line => /start \[7, "2161700", "LaunchApp"\] -> app 2161700/.test(line)));
  assert.ok(lines.some(line => /Warp shown \(app 2161700/.test(line)));
  assert.ok(lines.some(line => /step \[7, "2161700", "ShowInterstitials"\] -> controller/.test(line)), "Steam's interstitial keeps Warp up (Z36)");
  assert.ok(lines.some(line => /app 2161700 running/.test(line)));
  const off = harness({ enabled: false });
  off.screen.start([1, "570", "LaunchApp"]);
  assert.ok(off.lines.some(line => /Warp not shown \(app 570: launch screen off in Settings\)/.test(line)));
  assert.equal(launch.describeArgs([1, "a".repeat(60), { x: 1 }, null]), `[1, "${"a".repeat(40)}", object, null]`);
});

test("AC13: only B closes Warp (Steam's input message: controller, button, pressed), never an A release or a bumper", () => {
  assert.equal(launch.GAMEPAD_BUTTON_B, 1);
  assert.equal(launch.launchCloseVerdict([0, 1, true], []), "B");
  assert.equal(launch.launchCloseVerdict([0, 1, false], []), "", "B released");
  assert.equal(launch.launchCloseVerdict([0, 0, false], []), "", "the launch press's A release (3.4.22 closed Warp on it)");
  assert.equal(launch.launchCloseVerdict([0, 4, true], []), "", "a bumper");
  assert.equal(launch.launchCloseVerdict([], []), "", "no pad and no button: nothing (3.4.22: any input closed)");
  assert.equal(launch.launchCloseVerdict([], [{ buttons: [{}, { pressed: true }] }]), "B");
});

test("AC13: a blur before the game runs keeps Warp; the game running then finishes it", () => {
  let focused = true;
  const { screen, advance, lines } = harness({ exit_delay_seconds: 1 }, { focused: () => focused });
  screen.start(["2161700"]);
  advance(1000);
  focused = false; screen.blur();
  assert.equal(screen.visible(), true, "a launcher took the foreground");
  assert.ok(lines.some(line => /before the game runs \(Warp stays\)/.test(line)));
  screen.lifetime(2161700, true);
  assert.equal(screen.state().phase, "ready", "the game holds the foreground now");
  advance(1100);
  assert.equal(screen.visible(), false);
});

test("AC13 (01:21): the ring, title and subtitle, B · Cancel launch, a stalled step's sweep and the 30 s hint", () => {
  const { screen, advance, root, lines } = harness();
  screen.start(["2161700"]);
  const html = root().html;
  assert.match(html, /class="core-ls-ring"/);
  assert.match(html, /class="core-ls-sub">Steam</);
  assert.match(html, /<span>B · Cancel launch<\/span>/);
  assert.match(html, /class="core-ls-longer" role="status">Taking longer than usual</);
  assert.equal((html.match(/class="core-ls-streak"/g) ?? []).length, launch.WARP_CRIMSON_STREAKS.length, "the occasional crimson streak");
  advance(launch.WARP_STALL_MS + 10);
  assert.equal(root().classList.contains("core-ls-stalled"), true);
  assert.ok(lines.some(line => /stalled \(sweep shown\)/.test(line)));
  screen.task(["2161700", "SynchronizingCloud"]);
  assert.equal(root().classList.contains("core-ls-stalled"), false, "a new step: the progress again");
  advance(launch.WARP_SLOW_MS);
  assert.equal(root().classList.contains("core-ls-slow"), true);
  assert.equal(launch.WARP_FADE_MS, 400);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-out\{opacity:0;transition:opacity 400ms ease-in\}/);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-ring\{[^}]*border:3px solid #E0314A;[^}]*animation:core-ls-pulse/);
  for (const language of launch.warpLanguages) for (const key of ["cancel", "longer"]) assert.ok(launch.warpWords(language)[key], `${language}.${key}`);
  assert.equal(launch.warpLanguages.length, 12);
});

test("AC13: the ring's icon and subtitle (a Steam game's library icon, a ROM's console)", () => {
  const fold = source("coreFoldRuntime.ts");
  assert.match(fold, /export function launchArtExtras\(appid: number, overview: any\)/);
  assert.match(fold, /log: launchLogAll,/);
  assert.match(fold, /const launchLogAll = \(line: string\) => \{ launchLog\(line\); logToAgent\(line\); \};/);
  assert.match(fold, /focused: \(\) => \{ const doc = mainDoc\(\);/);
});

test("AC13: the launch log ring survives a reload and is noted again", () => {
  const store = new Map();
  const local = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const notes = [];
  const first = log.createLaunchLogger((key, text) => notes.push([key, text]), () => local, () => new Date("2026-12-08T01:00:00Z"));
  first("Core launch: Warp shown (app 1)");
  first("Core launch: Warp closed (game ready, app 1)");
  assert.equal(log.readLaunchLog(local).length, 2);
  assert.notEqual(notes[0][0], notes[1][0], "each line its own note");
  const again = [];
  log.createLaunchLogger((key, text) => again.push(text), () => local);
  assert.equal(again.length, 2);
  assert.match(again[0], /^Core launch \(before reload\): Warp shown/);
  for (let i = 0; i < 60; i++) log.appendLaunchLog(local, `line ${i}`);
  assert.equal(log.readLaunchLog(local).length, log.LAUNCH_LOG_MAX);
  assert.deepEqual(plain(log.readLaunchLog({ getItem: () => "nope", setItem() {} })), []);
});

test("AC13: the tour's launch probe (Warp's hooks, no game needed)", () => {
  assert.equal(tour.launchProbeOutcome(undefined).failure !== null, true);
  const all = { GameActionStart: true, GameActionTaskChange: true, GameActionEnd: true, GameActionShowError: true, AppLifetime: true, ControllerInput: true };
  assert.equal(tour.launchProbeOutcome({ hooks: all, wiredAt: "t" }).failure, null);
  assert.match(tour.launchProbeOutcome({ hooks: { ...all, AppLifetime: false }, wiredAt: "t" }).failure, /AppLifetime hook did not register/);
  assert.match(tour.launchProbeOutcome({ hooks: all, wiredAt: "t" }).warning, /GameActionStart on/);
  // The wiring records them.
  let probe;
  const steam = { Apps: { RegisterForGameActionStart: () => ({ unregister() {} }) } };
  const lines = [];
  const undo = launch.wireLaunchScreen({ start() {}, task() {}, end() {}, error() {}, lifetime() {}, blur() {}, close() {}, visible: () => false }, steam, () => undefined, () => [], line => lines.push(line));
  probe = launch.readLaunchProbe();
  undo();
  assert.equal(probe.hooks.GameActionStart, true);
  assert.equal(probe.hooks.AppLifetime, false);
  assert.ok(lines.some(line => /hooks GameActionStart=on .*AppLifetime=MISSING/.test(line)));
});
