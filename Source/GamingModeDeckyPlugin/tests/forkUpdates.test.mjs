import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.2 (docs/eternal/PLUGIN-UPDATES.md): Quick Access > Core > System > Your plugins. The agent's answer
// becomes rows; Update downloads and checks through the agent, stops a plugin's helpers, then hands the checked file to
// Decky's own install route with its SHA-256.
function load(file) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, String, Number, Array, Object, JSON, Promise, Error });
  return exports;
}
// Values made in the module's own realm compare by structure only.
const deepEqual = (actual, expected, message) => assert.deepEqual(JSON.parse(JSON.stringify(actual ?? null)), expected ?? null, message);
const forks = load("forkUpdates.ts");
const locale = load("forkUpdatesLocale.ts");
const en = locale.forkUpdatesCopy("en");
const sha = "a".repeat(64);
const PATH = "C:\\Users\\Vonn\\AppData\\Roaming\\GamingMode\\plugin-updates\\Eternal-Mix-1.2.0.zip";

const answer = { forks: [
  { id: "eternal-collector", name: "The Collector", state: "no-release", installedVersion: "0.33.0-win.17", installedName: "RomM-Dock", installedFolder: "romm-dock", folder: "eternal-collector", pluginName: "The Collector", moves: true },
  { id: "eternal-mix", name: "Awesome Mix", state: "update", installedVersion: "1.1.7", installedName: "Awesome Mix", installedFolder: "Awesome Mix", folder: "eternal-mix", pluginName: "Awesome Mix", moves: true, latestVersion: "1.2.0" },
  { id: "eternal-forge", name: "Forge", state: "unknown", installedVersion: "1.21.32-anygame.57", installedName: "Nexus Mods", folder: "eternal-forge", pluginName: "Forge" },
  { id: "eternal-armory", name: "Armory", state: "up-to-date", installedVersion: "1.3.0", installedName: "Armory", folder: "eternal-armory", pluginName: "Armory" },
  { id: "eternal-assemble", name: "Assemble", state: "not-installed" },
  { id: "../evil", name: "x", state: "update" },
  { id: "eternal-mix", name: "duplicate", state: "update" },
] };

test("rows: the agent's answer, checked; an update first, then by name; uninstalled and odd entries dropped", () => {
  const rows = forks.parseForkRows(answer);
  deepEqual(rows.map(row => row.id), ["eternal-mix", "eternal-armory", "eternal-forge", "eternal-collector"]);
  assert.equal(rows[0].latestVersion, "1.2.0");
  deepEqual(forks.parseForkRows(undefined), []);
  deepEqual(forks.parseForkRows({ forks: [{ id: "eternal-mix", state: "update", latestVersion: "<script>" }] })[0].latestVersion, undefined);
});

test("status lines: an update, up to date, no release yet (never an error), not checked yet", () => {
  const rows = forks.parseForkRows(answer);
  const line = id => forks.forkStatusLine(rows.find(row => row.id === id), en);
  assert.equal(line("eternal-mix"), "Version 1.1.7 · 1.2.0 available");
  assert.equal(line("eternal-armory"), "Version 1.3.0 · Up to date");
  assert.equal(line("eternal-collector"), "Version 0.33.0-win.17 · No release yet");
  assert.equal(line("eternal-forge"), "Version 1.21.32-anygame.57 · Not checked yet");
  for (const text of [line("eternal-collector"), line("eternal-forge")]) assert.ok(!/error|fail/i.test(text));
});

function fakeDecky(loaded = ["Awesome Mix", "Playhub"], prepareAnswer = { ok: true }, prepareThrows = false) {
  const calls = [];
  return {
    calls,
    deps: {
      prepare: async id => { calls.push(["prepare", id]); return { ok: true, id, path: PATH, sha256: sha, version: "1.2.0", name: "Awesome Mix", folder: "eternal-mix", installedName: "Awesome Mix", moves: true }; },
      decky: async (route, ...args) => {
        calls.push([route, ...args]);
        if (route === "loader/call_plugin_method") { if (prepareThrows) throw new Error("no method"); return prepareAnswer; }
        return null;
      },
      loaded: () => loaded,
    },
  };
}

test("update: prepared by the agent, the plugin's helpers stopped, then Decky's install route with the file and its SHA-256", async () => {
  const row = forks.parseForkRows(answer)[0];
  const { calls, deps } = fakeDecky();
  const outcome = await forks.installForkUpdate(row, deps);
  deepEqual(outcome, { ok: true, version: "1.2.0" });
  deepEqual(calls, [
    ["prepare", "eternal-mix"],
    ["loader/call_plugin_method", "Awesome Mix", "prepare_for_plugin_install"],
    ["utilities/install_plugin", "file://C:/Users/Vonn/AppData/Roaming/GamingMode/plugin-updates/Eternal-Mix-1.2.0.zip", "Awesome Mix", "1.2.0", sha, forks.DECKY_UPDATE],
  ]);
  assert.equal(forks.installResultLine(row, outcome, en), "Awesome Mix 1.2.0 is ready: confirm to install it.");
});

test("update: a plugin without install preparation is simply installed; one that answers busy stops the update", async () => {
  const row = forks.parseForkRows(answer)[0];
  const quiet = fakeDecky(["Awesome Mix"], undefined, true);
  assert.equal((await forks.installForkUpdate(row, quiet.deps)).ok, true);
  const busy = fakeDecky(["Awesome Mix"], { ok: false, reason: "helpers" });
  const outcome = await forks.installForkUpdate(row, busy.deps);
  deepEqual(outcome, { ok: false, result: "busy" });
  assert.ok(!busy.calls.some(call => call[0] === "utilities/install_plugin"), "Decky is never asked while helpers run");
  assert.equal(forks.installResultLine(row, outcome, en), "Awesome Mix is busy. Try again in a moment.");
  // Not loaded (turned off): nothing to stop.
  const off = fakeDecky([]);
  await forks.installForkUpdate(row, off.deps);
  assert.ok(!off.calls.some(call => call[0] === "loader/call_plugin_method"));
});

test("update: a renamed fork installs as a new plugin beside the old one (The Collector beside RomM-Dock)", async () => {
  const row = { ...forks.parseForkRows(answer).find(item => item.id === "eternal-collector"), state: "update", latestVersion: "1.0.0" };
  const calls = [];
  const deps = {
    prepare: async id => ({ ok: true, id, path: PATH.replace("Eternal-Mix-1.2.0", "Eternal-Collector-1.0.0"), sha256: sha, version: "1.0.0", name: "The Collector", folder: "eternal-collector", installedName: "RomM-Dock", moves: true }),
    decky: async (route, ...args) => { calls.push([route, ...args]); return {}; },
    loaded: () => ["RomM-Dock"],
  };
  assert.equal((await forks.installForkUpdate(row, deps)).ok, true);
  deepEqual(calls.at(-1), ["utilities/install_plugin", "file://C:/Users/Vonn/AppData/Roaming/GamingMode/plugin-updates/Eternal-Collector-1.0.0.zip", "The Collector", "1.0.0", sha, forks.DECKY_INSTALL]);
});

test("update: anything odd in the agent's answer never reaches Decky", async () => {
  const row = forks.parseForkRows(answer)[0];
  for (const [bad, why] of [
    [{ ok: false, result: "sha256-mismatch" }, "a failed check"],
    [{ ok: true, id: "eternal-mix", path: "C:\\Windows\\evil.zip", sha256: sha, version: "1.2.0", name: "Awesome Mix" }, "a file outside plugin-updates"],
    [{ ok: true, id: "eternal-mix", path: "\\\\server\\share\\plugin-updates\\x.zip", sha256: sha, version: "1.2.0", name: "Awesome Mix" }, "a network path"],
    [{ ok: true, id: "eternal-mix", path: PATH, sha256: "nothex", version: "1.2.0", name: "Awesome Mix" }, "no SHA-256"],
    [{ ok: true, id: "eternal-mix", path: PATH, sha256: sha, version: "1.2", name: "Awesome Mix" }, "an odd version"],
    [{ ok: true, id: "eternal-forge", path: PATH, sha256: sha, version: "1.2.0", name: "Awesome Mix" }, "another fork"],
    [{ ok: true, id: "eternal-mix", path: PATH, sha256: sha, version: "1.2.0", name: "Now Playing" }, "another plugin name"],
  ]) {
    const calls = [];
    const outcome = await forks.installForkUpdate(row, { prepare: async () => bad, decky: async (...args) => { calls.push(args); }, loaded: () => [] });
    assert.equal(outcome.ok, false, why);
    assert.equal(calls.length, 0, why);
  }
  const failed = await forks.installForkUpdate(row, { prepare: async () => ({ ok: false, result: "sha256-mismatch" }), decky: async () => {}, loaded: () => [] });
  assert.equal(forks.installResultLine(row, failed, en), "Awesome Mix's download did not pass Core's checks, so nothing was installed.");
  const offline = await forks.installForkUpdate(row, { prepare: async () => { throw new Error("down"); }, decky: async () => {}, loaded: () => [] });
  deepEqual(offline, { ok: false, result: "offline" });
  deepEqual(await forks.installForkUpdate({ ...row, state: "up-to-date" }, fakeDecky().deps), { ok: false, result: "up-to-date" });
});

test("locale: every language has every line with the same placeholders, and no old product name", () => {
  assert.equal(locale.forkUpdatesLanguages.length, 12);
  const placeholders = text => (text.match(/\{\w+\}/g) ?? []).sort().join(",");
  for (const language of locale.forkUpdatesLanguages) {
    const table = locale.forkUpdatesCopy(language);
    for (const key of Object.keys(en)) {
      assert.ok(typeof table[key] === "string" && table[key].length > 0, `${language}.${key}`);
      assert.equal(placeholders(table[key]), placeholders(en[key]), `${language}.${key} placeholders`);
      assert.ok(!/playhub|decky|github/i.test(table[key]), `${language}.${key}: no plumbing in the words`);
    }
  }
});

test("wiring: Quick Access > Core > System shows Your plugins; the backend relays and the agent's routes exist", () => {
  // 3.4.3: Your plugins is the Core Dashboard's Plugins section (and the Updates page lists them too).
  // 3.4.16 (G8): the Plugins page is in Steam Settings > Core (coreSettingsMerge.tsx SectionPage).
  const dashboard = readFileSync(new URL("../src/coreSettingsMerge.tsx", import.meta.url), "utf8");
  // 3.4.8 (queue 69): the Plugins page lists every installed plugin; the forks still update from their releases there.
  assert.ok(dashboard.includes("<CorePluginsSection locale={locale} />"));
  const plugins = readFileSync(new URL("../src/CorePluginsSection.tsx", import.meta.url), "utf8");
  assert.match(plugins, /installForkUpdate\(row\.fork,/);
  assert.match(plugins, /call<\[string\], unknown>\("core_plugin_update_prepare", id\)/);
  const updates = readFileSync(new URL("../src/CoreUpdatesPanel.tsx", import.meta.url), "utf8");
  assert.match(updates, /installForkUpdate\(row,/);
  const section = readFileSync(new URL("../src/ForkUpdatesSection.tsx", import.meta.url), "utf8");
  assert.match(section, /call<\[boolean\], unknown>\("core_plugin_updates", refresh\)/);
  assert.match(section, /call<\[string\], unknown>\("core_plugin_update_prepare", id\)/);
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def core_plugin_updates\(self, refresh=False\):/);
  assert.match(main, /async def core_plugin_update_prepare\(self, fork_id\):/);
  assert.match(main, /_FORK_ID = r"eternal-\[a-z\]\{2,24\}"/);
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/MarkIIIHost.PluginUpdates.cs", import.meta.url), "utf8");
  assert.match(agent, /app\.MapGet\("\/plugins\/forks"/);
  assert.match(agent, /app\.MapPost\("\/plugins\/forks\/prepare"/);
});
