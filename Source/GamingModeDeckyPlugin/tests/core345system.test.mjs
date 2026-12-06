import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.5: Windows updates and drivers from the TV, Health that fixes from the TV (attention first, Plugins
// not "Decky", renamed plugins' old folders in one press, the server and Home Assistant set with the controller).
const load = file => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, Intl, Date, URL });
  return exports;
};
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];
const DESKTOP = /desktop|escritorio|bureau|scrivania|área de trabalho|робоч|桌面|デスクトップ|데스크톱|डेस्कटॉप|\bPC\b|\bПК\b|电脑|パソコン|컴퓨터|कंप्यूटर|Gaming Mode >|Decky|Playhub/i;
const now = new Date("2026-12-04T21:00:00-05:00");

const health = load("healthReport.ts");
const line = (row, locale = "en") => health.healthLines({ attention: row.level === "attention" ? 1 : 0, rows: [row], alerts: [] }, locale, now)[0];

test("B3: the Decky row reads Plugins in every language", () => {
  for (const language of LANGUAGES) {
    const title = line({ id: "decky-plugins", level: "ok", state: "healthy", data: {} }, language).title;
    assert.ok(title && !/decky/i.test(title) && !/^r_/.test(title), language);
  }
  assert.equal(line({ id: "decky-plugins", level: "ok", state: "healthy", data: {} }).title, "Plugins");
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/CoreText.cs", import.meta.url), "utf8");
  const notices = agent.slice(agent.indexOf('"health.deckyErrorsOne"'), agent.indexOf('"notice.pluginsErrors"'));
  assert.doesNotMatch(notices, /Decky/, "the Health notice says Plugins too");
});

test("B3: rows needing attention come first, as cards with their fix", () => {
  const rows = [
    { id: "pc-disk", level: "ok", state: "ok", data: { freeBytes: 3e11 } },
    { id: "fork-renames", level: "attention", state: "ready", data: { items: [{ folder: "romm-dock", name: "The Collector", ready: true }], fix: "fork-renames-0a1b2c3d" } },
    { id: "server-backup", level: "info", state: "not-configured", data: {} },
    { id: "microphone", level: "info", state: "muted", data: {} },
  ];
  const lines = health.healthLines({ attention: 1, rows, alerts: [] }, "en", now);
  const { attention, rest } = health.attentionFirst(lines);
  assert.deepEqual(plain(attention.map(item => item.id)), ["fork-renames", "microphone"]);
  assert.deepEqual(plain(rest.map(item => item.id)), ["pc-disk", "server-backup"]);
  const section = source("HealthSection.tsx");
  assert.match(section, /attention\.map\(line => <Card /);
  // 3.4.12 (Vonn: a crimson left bar means focus only): an attention card is tinted crimson, with no bar at rest.
  assert.match(section, /core-health-card\{background:transparent;background-image:linear-gradient\(\$\{coreAlpha\(CRIMSON, 0\.08\)\}/);
  assert.doesNotMatch(section, /core-health-card\{[^}]*border-left/);
  assert.match(section, /\.core-health-page\{width:100%;max-width:980px;margin:0 auto 0 0/, "as wide as the Updates and Plugins pages, aligned left");
  assert.match(section, /fork-renames-\|metadata-retire-/);
});

test("B1: renamed plugins' old folders are duplicates, put away with one press while plugins restart", () => {
  const tidy = line({ id: "plugin-tidy", level: "attention", state: "renamed", data: { renamed: 2, fix: "fork-renames-0a1b2c3d",
    items: [{ folder: "romm-dock", kind: "older-fork", kept: "The Collector", renamed: true }, { folder: "Awesome Mix", kind: "older-fork", kept: "Awesome Mix", renamed: true }] } });
  assert.equal(tidy.value, "Duplicate plugins: 2");
  assert.ok(tidy.details.includes("romm-dock: an older folder of The Collector"));
  assert.deepEqual(plain(tidy.actions), [{ id: "fork-renames-0a1b2c3d", label: "Put the old plugin folders away", fix: true }]);
  const renames = line({ id: "fork-renames", level: "attention", state: "ready", data: { items: [{ folder: "romm-dock", name: "The Collector", ready: true }], fix: "fork-renames-0a1b2c3d", attempt: "failed" } });
  assert.equal(renames.actions[0].confirm, undefined, "one press: no dialog");
  assert.ok(renames.details.includes("The last try did not finish. Try again."));
  assert.equal(health.actionResultKind("restarting"), "restarting");
  for (const language of LANGUAGES) assert.doesNotMatch(health.healthCopy(language).rnRestarting, DESKTOP, language);
  const section = source("HealthSection.tsx");
  assert.match(section, /if \(shown\.has\(action\.id\)\) return false/, "a fix two rows share is offered once");
});

test("B2: the server and Home Assistant rows offer a TV fix, never the desktop", () => {
  const server = line({ id: "server-backup", level: "info", state: "not-configured", data: {} });
  assert.equal(server.value, "No server set");
  assert.deepEqual(plain(server.actions), [{ id: "tv:server", label: "Set the server address", fix: true }]);
  const ha = line({ id: "home-assistant", level: "info", state: "not-configured", data: {} });
  assert.equal(ha.value, "Not set up");
  assert.equal(ha.actions[0].id, "tv:home-assistant");
  for (const language of LANGUAGES) {
    const words = health.healthCopy(language);
    for (const key of ["notConfigured", "haNotConfigured", "fxServer", "fxHa", "srvHint", "srvBad", "tdRenamed", "r_decky"]) assert.doesNotMatch(words[key], DESKTOP, `${language}.${key}`);
  }
  const report = load("batchTwoReport.ts");
  for (const language of LANGUAGES) assert.doesNotMatch(report.batchTwoCopy(language).edit, DESKTOP, `${language}.edit`);
  const section = source("HealthSection.tsx");
  assert.match(section, /action\.id === "tv:server"\) \{ void setServer\(\)/);
  assert.match(section, /openDashboardAt\("settings", "home-assistant"\)/);
  const autos = source("AutomationsSection.tsx");
  assert.match(autos, /core_tv_setting/);
  assert.match(autos, /`rule:\$\{rule\.id\}`/);
  assert.match(source("CoreTvSettingsModal.tsx"), /bIsPassword=\{password\}/);
});

test("B2: values are checked before Save", () => {
  const tv = load("coreTvSettings.ts");
  for (const good of ["serverv3", "192.168.1.109", "serverv3:8123", "https://serverv3.tail.ts.net", "http://serverv3:8123/local/x.json", ""]) assert.ok(tv.serverInputOk(good), good);
  for (const bad of ["bad host", "http://user:pw@serverv3", "serverv3:99999", "a\u0007b", "x".repeat(201), "server:1:2"]) assert.ok(!tv.serverInputOk(bad), bad);
  assert.ok(tv.brokerHostOk("serverv3") && !tv.brokerHostOk("mqtt://serverv3") && !tv.brokerHostOk(""));
  assert.ok(tv.portOk("1883") && !tv.portOk("0") && !tv.portOk("70000"));
  assert.equal(tv.nextSleepMinutes(10, 1), 15);
  assert.equal(tv.nextSleepMinutes(10, -1), 5);
  assert.equal(tv.nextSleepMinutes(120, 1), 120);
  const report = load("batchTwoReport.ts");
  const switches = report.ruleSwitches({ rules: [
    { id: "controller-tv", enabled: true, trigger: "controller-connected", actions: ["tv-wake"] },
    { id: "wake-profiles", enabled: false, trigger: "wake", actions: ["display-restore", "sound-restore"] },
    { id: "future", enabled: true, trigger: "something-new", actions: ["tv-wake"] },
  ] }, "en");
  assert.deepEqual(plain(switches), [
    { id: "controller-tv", enabled: true, label: "When a controller connects: wake the TV and switch to Core" },
    { id: "wake-profiles", enabled: false, label: "When Core wakes: restore the display, restore the sound output" },
  ]);
});

const wu = load("windowsUpdates.ts");
const answer = {
  access: "helper", checking: false, checkedAt: "2026-12-04T20:00:00-05:00", checkError: null,
  items: [
    { id: "0b9a3b5e-1111-4c1e-9d0a-000000000001", kind: "windows", category: "security", title: "Cumulative Update for Windows 11 Version 24H2", month: "2026-11", kb: "KB5046617", bytes: 812000000, restart: true, installable: true, inAll: true },
    { id: "0b9a3b5e-1111-4c1e-9d0a-000000000004", kind: "graphics", category: "graphics", title: "NVIDIA - Display - 32.0.15.6614", provider: "NVIDIA", version: "32.0.15.6614", device: "NVIDIA GeForce RTX 4080", bytes: 9e8, installable: true, inAll: false },
    { id: "0b9a3b5e-1111-4c1e-9d0a-000000000005", kind: "driver", category: "driver", title: "NVIDIA - MEDIA - 1.4.2.6", provider: "NVIDIA", version: "1.4.2.6", installable: true, inAll: false },
    { id: "../../x", kind: "windows" },
  ],
  job: { stage: "idle", progress: 0 }, restartNeeded: false, gameRunning: false, streaming: false, rollback: null,
};

test("A: what is waiting, in friendly words, in three groups", () => {
  const state = wu.parseWindowsUpdates(answer);
  assert.equal(state.items.length, 3, "a bad id is dropped");
  const { windows, graphics, drivers } = wu.groups(state);
  assert.equal(wu.headline(windows[0], "en"), "Windows security update · November 2026");
  assert.equal(wu.subline(windows[0], "en"), "Cumulative Update for Windows 11 Version 24H2 · 812 MB · needs a restart");
  assert.equal(wu.headline(graphics[0], "en"), "Graphics driver · NVIDIA 32.0.15.6614");
  assert.equal(wu.headline(drivers[0], "en"), "Driver update · NVIDIA 1.4.2.6");
  assert.equal(wu.parseWindowsUpdates({ items: "x" }), undefined);
});

test("A: progress, pause, failures in one sentence with Try again", () => {
  const working = wu.parseWindowsUpdates({ ...answer, job: { stage: "working", progress: 0.42, current: "0b9a3b5e-1111-4c1e-9d0a-000000000001", step: "install", kind: "windows" } });
  assert.equal(wu.statusLine(working, "en").text, "Installing Windows security update · November 2026… 42%");
  assert.ok(wu.isBusy(working));
  assert.equal(wu.statusLine(wu.parseWindowsUpdates({ ...answer, job: { stage: "working", progress: 0, step: "install", kind: "graphicsdriver" } }), "en").text, "Making a restore point first…");
  assert.equal(wu.statusLine(wu.parseWindowsUpdates({ ...answer, job: { stage: "paused", progress: 0.5 } }), "en").text, "Waiting for your game to end.");
  const failed = wu.statusLine(wu.parseWindowsUpdates({ ...answer, job: { stage: "failed", progress: 0.5, error: "offline" } }), "en");
  assert.deepEqual(plain(failed), { text: "Core couldn't reach Windows Update. Try again.", problem: true, retry: true });
  assert.equal(wu.statusLine(wu.parseWindowsUpdates({ ...answer, job: { stage: "failed", error: "no-previous" } }), "en").retry, false);
  assert.equal(wu.errorLine("0x80070005 raw", "en"), wu.errorLine("failed", "en"), "never raw text");
  assert.equal(wu.statusLine(wu.parseWindowsUpdates({ ...answer, job: { stage: "done", progress: 1, step: "rollback-graphics" } }), "en").text, "Back on the previous graphics driver.");
});

test("A: every language has every line; nothing sends anyone to the desktop", () => {
  const en = wu.windowsUpdatesCopy("en");
  assert.equal(wu.windowsUpdatesLanguages.length, 12);
  for (const language of LANGUAGES) {
    const table = wu.windowsUpdatesCopy(language);
    for (const key of Object.keys({ ...en })) {
      assert.ok(typeof table[key] === "string" && table[key].length > 0, `${language}/${key}`);
      assert.deepEqual((table[key].match(/\{\w+\}/g) ?? []).sort(), (en[key].match(/\{\w+\}/g) ?? []).sort(), `${language}/${key} placeholders`);
      // The one sanctioned desktop step (Vonn, 3.4.5): the limited-mode line names Quiet Windows' Apply, nothing else does.
      if (key !== "limited") assert.doesNotMatch(table[key], DESKTOP, `${language}/${key}`);
      else assert.match(table[key], /Gaming Mode > /, `${language}/limited names the one desktop step`);
      assert.doesNotMatch(table[key], /\bsir\b/i, `${language}/${key}`);
    }
    if (language !== "en") assert.notEqual(table.title, en.title, `${language} is translated`);
  }
});

test("A: the page is under Updates, never installs during a game, restart now or tonight, rollback in two presses", () => {
  const page = source("WindowsUpdatesSection.tsx");
  // 3.4.16 (G8): the Updates page is in Steam Settings > Core.
  assert.match(source("coreSettingsMerge.tsx"), /<CoreUpdatesPanel locale=\{locale\} pluginList=\{false\} \/><Boundary fallback=\{null\}><CorePluginsSection locale=\{locale\} \/><\/Boundary><Boundary fallback=\{null\}><WindowsUpdatesSection locale=\{locale\} \/><\/Boundary>/);
  assert.match(page, /const blocked = state\.gameRunning \? text\.gameBlocks/);
  assert.match(page, /const disabled = busy \|\| working \|\| state\.checking \|\| !!blocked/);
  assert.match(page, /core_windows_updates_restart", when\)/);
  assert.match(page, /if \(!confirmBack\) \{ setConfirmBack\(true\); return; \}/);
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  for (const name of ["core_windows_updates", "core_windows_updates_check", "core_windows_updates_install", "core_windows_updates_restart", "core_windows_updates_rollback", "core_tv_settings", "core_tv_setting"])
    assert.match(main, new RegExp(`async def ${name}\\(`), name);
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/MarkIIIHost.WindowsUpdates.cs", import.meta.url), "utf8");
  for (const route of ["/windows/updates/state", "/windows/updates/check", "/windows/updates/install", "/windows/updates/restart", "/windows/updates/rollback"]) assert.ok(agent.includes(`"${route}"`), route);
  assert.doesNotMatch(agent, /Verb = "runas"|UseShellExecute = true/, "no prompt, no shell");
});

test("B3 follow-up: no Health line names Decky in any language", () => {
  const en = health.healthCopy("en");
  for (const language of LANGUAGES) {
    const table = health.healthCopy(language);
    for (const key of Object.keys({ ...en })) assert.doesNotMatch(table[key], /Decky/, `${language}/${key}`);
  }
});

test("permission: one plain line where it is needed, and a Health row that goes green", () => {
  const needed = line({ id: "windows-updates-permission", level: "info", state: "needed", data: { access: "windowsonly" } });
  assert.equal(needed.title, "Windows updates");
  assert.equal(needed.value, "One-time permission needed");
  assert.deepEqual(plain(needed.details), [wu.windowsUpdatesCopy("en").limited]);
  const ready = line({ id: "windows-updates-permission", level: "ok", state: "ready", data: { access: "helper" } });
  assert.equal(ready.value, "Ready for drivers and single updates");
  assert.deepEqual(plain(ready.details), [], "nothing about the desktop once it is there");
  for (const language of LANGUAGES) assert.equal(health.healthCopy(language).wpDetail, wu.windowsUpdatesCopy(language).limited, `${language}: one sentence, the same in both places`);
  assert.match(source("WindowsUpdatesSection.tsx"), /state\.access === "windows" && \(graphics\.length > 0 \|\| drivers\.length > 0 \|\| windows\.some\(item => !item\.installable\)\)/, "only in limited mode, only when something waits for it");
});

test("AMD Software: Adrenalin Edition shows under its own name, from AMD", () => {
  const state = wu.parseWindowsUpdates({ ...answer, items: [{ id: "0b9a3b5e-1111-4c1e-9d0a-000000000009", kind: "graphics", category: "graphics", title: "AMD Software: Adrenalin Edition 26.11.1", provider: "AMD", version: "26.11.1", restart: true, installable: true, inAll: false, source: "amd" }] });
  assert.equal(wu.headline(state.items[0], "en"), "AMD Software: Adrenalin Edition 26.11.1");
  assert.equal(wu.subline(state.items[0], "en"), "From AMD · needs a restart");
  assert.equal(wu.parseWindowsUpdates(answer).items[0].source, "windows-update");
});
