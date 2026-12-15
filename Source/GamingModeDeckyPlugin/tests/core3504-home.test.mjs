// Eternal Core 3.5.4, the Home pane (docs/eternal/CORE-UI.md "3.5.4 Home pane"): Quick Access > Home, the house through Home
// Assistant via the agent only. The pure half (core3504Home.ts) loaded alone; the drawing, the backend and the wiring read
// from the sources. Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";
import vm from "node:vm";
import ts from "typescript";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const plugin = (file) => readFileSync(join(here, "..", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", file), "utf8");
const home = loadTs("core3504Home.ts", {}, new Map());

// The agent's answer for a house like Aincrad's (Shared/HomePane.cs HomePaneAnswers.State).
const entity = (id, kind, extra = {}) => ({ id, domain: id.split(".")[0], kind, name: id.split(".")[1].replace(/_/g, " "), state: "off", available: true, controllable: kind !== "sensor" && kind !== "security", security: kind === "security", ...extra });
const answer = (extra = {}) => ({
  status: "ok", haUrl: "http://serverv3:8123", view: "pane", favorites: ["light.living_room", "switch.tv_plug", "lock.front_door"], chosen: true, missing: 0, areas: false,
  entities: [
    entity("light.living_room", "light", { state: "on", on: true, brightness: 60, supportsBrightness: true, supportsColorTemp: true, kelvin: 2700, minKelvin: 2202, maxKelvin: 6535 }),
    entity("light.hall", "light", { on: false }),
    entity("switch.tv_plug", "toggle", { state: "on", on: true }),
    entity("automation.night_lights", "automation", { state: "on", on: true }),
    entity("script.movie_time", "script"),
    entity("scene.cosy", "scene", { state: "2026-12-12T22:00:00+00:00" }),
    entity("sensor.living_room_temperature", "sensor", { state: "21.43", unit: "°C" }),
    entity("sensor.humidity", "sensor", { state: "48", unit: "%" }),
    entity("lock.front_door", "security", { state: "locked" }),
    entity("alarm_control_panel.home", "security", { state: "armed_away" }),
    entity("cover.garage_door", "security", { state: "closed" }),
  ],
  ...extra,
});

test("Home words: every key in Core's 12 languages, no plumbing named", () => {
  assert.deepEqual([...home.HOME_LANGUAGES].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  const english = home.homeCopy("en");
  for (const language of home.HOME_LANGUAGES) {
    const words = home.homeCopy(language);
    for (const key of Object.keys(english)) {
      assert.equal(typeof words[key], "string", `${language}.${key}`);
      assert.ok(words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|homebrew|registry|exception|error|HTTP|401|REST|api\//i, `${language}.${key} names no plumbing`);
    }
    assert.ok(words.unreachableHint.includes("{address}"), `${language}: the address is shown`);
    assert.ok(words.missing.includes("{n}") && words.chosen.includes("{n}") && words.chosen.includes("{max}"), `${language}: counts`);
  }
  assert.equal(home.homeCopy("ua").title, home.homeCopy("uk").title);
  assert.equal(home.homeCopy("xx").title, "Home");
  assert.match(english.notSetUpHint, /Settings > Core > Home Assistant/);
});

test("Home: the agent's answer read safely; a security entity is never controllable, whatever it says", () => {
  const view = home.parseHomeState(answer());
  assert.equal(view.status, "ok");
  assert.equal(view.entities.length, 11);
  assert.deepEqual(view.domains, ["alarm_control_panel", "automation", "cover", "light", "lock", "scene", "script", "sensor", "switch"]);
  const forged = home.parseHomeEntity({ id: "lock.back_door", kind: "light", security: true, controllable: true, state: "unlocked" });
  assert.equal(forged.kind, "security"); assert.equal(forged.controllable, false);
  assert.equal(home.parseHomeEntity({ id: "Bad Id", kind: "light" }), null);
  assert.equal(home.parseHomeEntity({ id: "light.x", kind: "teleporter" }).kind, "sensor", "an unknown kind is read only");
  const odd = home.parseHomeEntity({ id: "light.x", kind: "light", brightness: 900, kelvin: "warm", minKelvin: 7000, maxKelvin: 2000, name: { a: 1 } });
  assert.equal(odd.brightness, null); assert.equal(odd.kelvin, null); assert.equal(odd.minKelvin, 2000); assert.equal(odd.maxKelvin, 7000); assert.equal(odd.name, "light.x");
  assert.equal(home.parseHomeState(null), null);
  assert.equal(home.parseHomeState({ status: "exploded" }), null);
  const notSet = home.parseHomeState({ status: "not-set-up", haUrl: "http://serverv3:8123", favorites: [], entities: [] });
  assert.equal(notSet.chosen, false);
  assert.equal(home.parseHomeState(answer({ favorites: Array.from({ length: 80 }, (_, i) => `light.l${i}`) })).favorites.length, 48);
});

test("Home: groups in Core's order, rows and what a press asks for", () => {
  const view = home.parseHomeState(answer());
  assert.deepEqual(home.homeGroups(view.entities).map(group => group.kind), ["light", "toggle", "automation", "script", "scene", "sensor", "security"]);
  const by = Object.fromEntries(view.entities.map(item => [item.id, item]));
  assert.equal(home.rowPress(by["light.living_room"]), "toggle");
  assert.equal(home.rowPress(by["switch.tv_plug"]), "toggle");
  assert.equal(home.rowPress(by["automation.night_lights"]), "toggle");
  assert.equal(home.rowPress(by["script.movie_time"]), "run");
  assert.equal(home.rowPress(by["scene.cosy"]), "activate");
  assert.equal(home.rowPress(by["sensor.humidity"]), null);
  for (const id of ["lock.front_door", "alarm_control_panel.home", "cover.garage_door"]) assert.equal(home.rowPress(by[id]), null, `${id} is shown, never driven`);
  assert.equal(home.rowPress({ ...by["light.hall"], available: false }), null);
  const words = home.homeCopy("en");
  assert.equal(home.entityValue(by["light.living_room"], words), "60%");
  assert.equal(home.entityValue(by["light.hall"], words), "Off");
  assert.equal(home.entityValue(by["sensor.living_room_temperature"], words), "21.4°C");
  assert.equal(home.entityValue(by["sensor.humidity"], words), "48%");
  assert.equal(home.entityValue(by["lock.front_door"], words), "Locked");
  assert.equal(home.entityValue(by["alarm_control_panel.home"], words), "Armed");
  assert.equal(home.entityValue(by["cover.garage_door"], words), "Closed");
  assert.equal(home.entityValue(by["scene.cosy"], words), "Activate");
  assert.equal(home.entityValue({ ...by["script.movie_time"], state: "on" }, words), "Running");
  assert.equal(home.entityValue({ ...by["switch.tv_plug"], available: false }, words), "Unavailable");
});

test("Home: the picker groups by room when Home Assistant gives rooms, else by kind; favourites capped at 48", () => {
  const words = home.homeCopy("en");
  const view = home.parseHomeState(answer({ view: "picker", areas: true, entities: [
    entity("light.bedroom", "light", { area: "Bedroom" }), entity("fan.bedroom", "toggle", { area: "Bedroom" }),
    entity("light.living_room", "light", { area: "Living Room" }), entity("lock.front_door", "security"),
  ] }));
  assert.deepEqual(home.pickerGroups(view.entities, true, words).map(group => `${group.title}:${group.items.length}`), ["Bedroom:2", "Living Room:1", "Elsewhere:1"]);
  assert.deepEqual(home.pickerGroups(view.entities, false, words).map(group => group.title), ["Lights", "Switches", "Security"]);
  assert.deepEqual(home.toggleFavorite(["light.a"], "light.b"), ["light.a", "light.b"]);
  assert.deepEqual(home.toggleFavorite(["light.a", "light.b"], "light.a"), ["light.b"]);
  assert.deepEqual(home.toggleFavorite(["light.a"], "nonsense"), ["light.a"]);
  const full = Array.from({ length: 48 }, (_, i) => `light.l${i}`);
  assert.equal(home.toggleFavorite(full, "light.extra").length, 48);
});

test("Home states: not set up links to Settings, unreachable shows the address, token refused; no raw errors", () => {
  const words = home.homeCopy("en");
  const notSet = home.homeStatusLines(home.parseHomeState({ status: "not-set-up", haUrl: "http://serverv3:8123", entities: [] }), words);
  assert.equal(notSet.title, "Home Assistant isn't set up"); assert.equal(notSet.settings, true);
  const down = home.homeStatusLines(home.parseHomeState({ status: "unreachable", haUrl: "http://serverv3:8123", entities: [] }), words);
  assert.match(down.hint, /http:\/\/serverv3:8123/); assert.equal(down.title, "Home Assistant isn't answering");
  const refused = home.homeStatusLines(home.parseHomeState({ status: "token-refused", haUrl: "http://serverv3:8123", entities: [] }), words);
  assert.equal(refused.title, "Home Assistant refused Core's token");
  assert.equal(home.homeStatusLines(null, words).title, "Home Assistant isn't answering", "the agent down reads like an unreachable house");
  assert.equal(home.homeStatusLines(home.parseHomeState(answer()), words), null);
  assert.equal(home.serviceNote({ ok: true }, words), "");
  assert.equal(home.serviceNote({ ok: false, error: "security" }, words), "That one needs your phone.");
  assert.equal(home.serviceNote({ ok: false, error: "bad-request" }, words), "That didn't work. Try again.");
  assert.equal(home.serviceNote({}, words), "That didn't work. Try again.");
  assert.equal(home.serviceNote(undefined, words), "Home Assistant isn't answering");
  assert.equal(home.missingLine(home.parseHomeState(answer({ missing: 2 })), words), "2 chosen item(s) are no longer in Home Assistant.");
});

test("Home refresh: every 30 s only while the pane is on screen; stops when it closes", () => {
  let now = 0, visible = true, loads = 0;
  const timers = new Map(); let next = 1; let listener;
  const deps = {
    load: () => { loads++; }, visible: () => visible,
    schedule: (callback, ms) => { const id = next++; timers.set(id, { at: now + ms, callback }); return id; },
    cancel: id => timers.delete(id),
    onVisibility: fn => { listener = fn; return () => { listener = undefined; }; },
  };
  const advance = (ms) => { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.callback(); } };
  const refresh = home.createHomeRefresh(deps);
  assert.equal(home.HOME_REFRESH_MS, 30000);
  assert.equal(loads, 1, "read at once when the pane opens");
  advance(29999); assert.equal(loads, 1);
  advance(1); assert.equal(loads, 2, "again after 30 s");
  advance(30000); assert.equal(loads, 3);
  visible = false; listener(); assert.equal(timers.size, 0, "Quick Access closed: no timer left");
  advance(120000); assert.equal(loads, 3, "nothing read while closed");
  visible = true; listener(); assert.equal(loads, 4, "read at once when it opens again"); assert.equal(timers.size, 1);
  refresh.stop(); assert.equal(timers.size, 0); assert.equal(listener, undefined, "unmounted: the listener is gone");
  advance(60000); assert.equal(loads, 4);
  // Hidden from the start: nothing is read.
  visible = false; loads = 0; const hidden = home.createHomeRefresh(deps); assert.equal(loads, 0); assert.equal(hidden.running(), false); hidden.stop();
  // A throwing load never stops the schedule.
  visible = true; const throwing = home.createHomeRefresh({ ...deps, load: () => { throw new Error("x"); } }); assert.equal(throwing.running(), true); throwing.stop();
});

test("Home fits Quick Access: 12 rows of 48 px under the title in 637 px; Core's sheet rules", () => {
  assert.equal(home.QAM_HEIGHT_PX, 637);
  assert.ok(home.homeRowsBeforeScroll() >= 12, String(home.homeRowsBeforeScroll()));
  const css = home.homeCss("FOCUS-ROW", "FOCUS-UNDER");
  assert.doesNotMatch(css, /:has\(|\[class\*=/);
  assert.doesNotMatch(css, /#1a9fff|#3d4450|#23262e/i, "no Steam blue or Steam's greys");
  assert.match(css, /#E0314A/); assert.match(css, /#4B545D/);
  assert.match(css, /FOCUS-UNDER/);
});

test("Home tour check: homePane3504 records state, count and domains; fails on a security control or a count mismatch", () => {
  const node = (attrs, children = []) => ({
    getAttribute: name => attrs[name] ?? null,
    getBoundingClientRect: () => ({ width: 300, height: 400 }),
    querySelectorAll: selector => selector === "[data-core-home-entity]" ? children : [],
  });
  const row = (kind, control) => node({ "data-core-home-entity": "x", "data-core-home-kind": kind, "data-core-home-control": control });
  const doc = (pane) => ({ querySelectorAll: selector => selector === "[data-core-home-pane]" ? [pane] : [] });
  const ok = home.checksHome3504(doc(node({ "data-core-home-pane": "main", "data-core-home-state": "ok", "data-core-home-count": "2", "data-core-home-domains": "light lock" }, [row("light", "true"), row("security", "false")])));
  assert.deepEqual(ok, [{ id: "homePane3504", ok: true, where: "state ok, 2 entities (light, lock)" }]);
  const armed = home.checksHome3504(doc(node({ "data-core-home-state": "ok", "data-core-home-count": "1" }, [row("security", "true")])));
  assert.equal(armed[0].ok, false); assert.match(armed[0].why, /security/);
  const short = home.checksHome3504(doc(node({ "data-core-home-state": "ok", "data-core-home-count": "3" }, [row("light", "true")])));
  assert.equal(short[0].ok, false);
  const notSet = home.checksHome3504(doc(node({ "data-core-home-state": "not-set-up", "data-core-home-count": "0" })));
  assert.deepEqual(notSet, [{ id: "homePane3504", ok: true, where: "state not-set-up, 0 entities" }]);
  assert.deepEqual(home.checksHome3504({ querySelectorAll: () => [] }), []);
  assert.deepEqual(home.checksHome3504(null), []);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checksHome3504\(doc\)/);
});

test("Home wiring: its own tab after Jarvis's, the tour knows it, Settings > Core > Home Assistant carries the setup", () => {
  const index = source("index.tsx");
  assert.match(index, /\{ id: HOME_TAB_ID, name: "Home", content: withCoreRecovery\("Home tab", <HomePane locale=\{\(\) => currentLocale\} \/>/);
  assert.ok(index.indexOf("id: JARVIS_TAB_ID") < index.indexOf("id: HOME_TAB_ID"), "after Jarvis's tab");
  assert.match(index, /<HomeSettings3504 locale=\{locale\} \/>/);
  assert.equal(home.HOME_TAB_ID, 0x484D45);
  const tour = source("coreUiTour.ts");
  assert.match(tour, /export const HOME_QAM_TAB = 0x484D45;/);
  assert.match(tour, /\[homeId\]: "home"/);
  assert.match(source("CoreUiTourPanel.tsx"), /if \(id === homeId\) return home;/);
  assert.match(source("deckyNativeTabPreference.ts"), /__shortcutsPlugin === "Home"/);
  const pane = source("CoreHome3504.tsx");
  assert.match(pane, /openSettingsLink\("home-assistant"\)/);
  assert.match(pane, /data-core-home-pane="main"/);
  assert.match(pane, /data-core-home-control=\{press \? "true" : "false"\}/);
  assert.match(pane, /createHomeRefresh\(/);
  assert.doesNotMatch(pane, /setInterval/, "no free-running timer: the refresh stops with the pane");
  assert.doesNotMatch(pane, /fetch\(|XMLHttpRequest|\/api\/states|Authorization/, "the pane never talks to Home Assistant itself");
  assert.doesNotMatch(pane, /#1a9fff/i);
});

test("Home backend: core_home_* go to the agent only, checked, and both plugin folders carry the same main.py", () => {
  const main = plugin("main.py");
  const copy = repo("Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py");
  assert.equal(main, copy, "main.py mirrored byte for byte");
  for (const name of ["core_home_state", "core_home_service", "core_home_favorites"]) {
    assert.match(main, new RegExp(`async def ${name}\\(self`), name);
    assert.match(source("CoreHome3504.tsx"), new RegExp(`"${name}"`), `${name} is called by the pane`);
  }
  const block = main.slice(main.indexOf("async def core_home_state"), main.indexOf("async def core_jarvis_type"));
  assert.match(block, /_agent_local\(|_agent_local, "GET", path/);
  assert.match(block, /"\/home\/service"/); assert.match(block, /"\/home\/favorites"/);
  assert.doesNotMatch(block, /jarvis-secrets|8123|Authorization|Bearer/, "the plugin never holds or sends the token");
  assert.match(main, /_HOME_ACTIONS = \("toggle", "on", "off", "brightness", "colorTemp", "trigger", "run", "activate"\)/);
  assert.match(block, /len\(favorites\) > 48/);
});

test("Home agent: routes, the security refusal and Jarvis's token, from the C# sources", () => {
  const host = repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.HomePane.cs");
  const rules = repo("Shared/HomePane.cs");
  for (const route of ["/home/state", "/home/service", "/home/favorites"]) assert.ok(host.includes(`"${route}"`), route);
  assert.match(host, /JarvisSecretStore\.HaToken/);
  assert.match(rules, /SecurityDomains = \{ "lock", "alarm_control_panel", "cover" \}/);
  assert.match(rules, /if \(entity\.Security\) return new\(null, "security"\);/);
  assert.match(repo("GamingModeAgent/GamingMode.Services/MarkIIIHost.cs"), /MapHomePane\(app\);/);
});

test("Quick Access rail: Core's tab, then Jarvis's, then Home's; no duplicates; removed with Core's", () => {
  const compile = file => ts.transpileModule(source(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  class Hook {
    tabs = [{ id: 999, content: {} }];
    render(tabs, visible) {
      if (tabs.filter(tab => tab.decky).length === this.tabs.length) return;
      for (const tab of this.tabs) tabs.push({ key: tab.id, decky: true, panel: tab.content, initialVisibility: visible });
    }
  }
  const host = new EventTarget();
  host.__TABS_HOOK_INSTANCE = new Hook();
  const values = new Map();
  const icons = {};
  vm.runInNewContext(compile("qamIcons.ts"), { exports: icons, require: () => ({ createElement: (type, props) => ({ type, props }) }) });
  const api = {};
  vm.runInNewContext(compile("qam.ts"), { exports: api, window: host, WeakRef, setInterval: () => 1, clearInterval() {},
    localStorage: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
    require: name => {
      if (name === "./qamTabVisibility") return { createQamTabVisibility: () => ({ update() {}, stop() {} }) };
      if (name === "./qamLayoutRuntime") { const layout = {}; vm.runInNewContext(compile("qamLayoutRuntime.ts"), { exports: layout, window: host, WeakRef, require: () => icons }); return layout; }
      const standalone = {}; vm.runInNewContext(compile("deckyHostStandalone.ts"), { exports: standalone, WeakRef, setInterval: () => 1, clearInterval() {} }); return standalone;
    } });
  const JARVIS = 0x4A5256;
  const stop = api.initPlayhubQam({ content: {}, icon: {}, extraTabs: [{ id: JARVIS, name: "Jarvis", content: {}, icon: {} }, { id: home.HOME_TAB_ID, name: "Home", content: {}, icon: {} }] });
  const tabs = [{ key: 1 }, { key: 4 }];
  host.__TABS_HOOK_INSTANCE.render(tabs, true);
  assert.deepEqual(tabs.slice(0, 3).map(tab => tab.key), [0x50484B, JARVIS, home.HOME_TAB_ID]);
  host.__TABS_HOOK_INSTANCE.render(tabs, true);
  assert.equal(tabs.filter(tab => tab.key === home.HOME_TAB_ID).length, 1, "rendering again does not duplicate it");
  assert.deepEqual(tabs.slice(0, 3).map(tab => tab.key), [0x50484B, JARVIS, home.HOME_TAB_ID], "the order holds on a second render");
  stop();
  host.__TABS_HOOK_INSTANCE.render(tabs, true);
  assert.equal(tabs.some(tab => tab.key === home.HOME_TAB_ID), false, "removed with Core's tab");
});
