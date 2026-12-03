import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Core Health in Quick Access: the agent's GET /health answer becomes the lines the section shows.
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/healthReport.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports });
const { healthLines, healthSummary, healthCopy, healthLanguages, formatBytes, formatWhen } = exports;
const now = new Date("2026-11-26T20:00:00-05:00");
const ago = hours => new Date(now.getTime() - hours * 3600000).toISOString();

const rows = [
  { id: "server-backup", level: "ok", state: "ok", data: { server: "V3", lastSuccessAt: ago(14), consecutiveFailures: 0, skippedPlatforms: ["ps2", "ngc"] } },
  { id: "restore-check", level: "ok", state: "ok", data: { at: ago(24 * 20) } },
  { id: "server-drive", level: "ok", state: "healthy", data: { label: "Games (E:)", freeBytes: 812e9 } },
  { id: "romm", level: "ok", state: "reachable", data: {} },
  { id: "windows-restart", level: "ok", state: "none", data: {} },
  { id: "update-night", level: "ok", state: "nothing", data: { hour: 5 } },
  { id: "tv", level: "ok", state: "reachable", data: {} },
  { id: "pc-disk", level: "ok", state: "ok", data: { drive: "C:\\", freeBytes: 300e9 } },
  { id: "core-update", level: "ok", state: "current", data: { current: "3.3.0" } },
];

test("all good: one summary line and nine rows in order", () => {
  assert.equal(healthSummary({ attention: 0, rows }, "en").line, "All good");
  const lines = healthLines({ attention: 0, rows, alerts: [] }, "en", now);
  assert.deepEqual([...lines.map(line => line.title)], ["Server backup", "Restore check", "Server drive", "RomM", "Windows restart", "Update night", "TV", "PC disk space", "Core update"]);
  assert.equal(lines[0].value, "OK · 14 hours ago");
  assert.ok(lines[0].details.includes("ROMs skipped: ps2, ngc"));
  assert.equal(lines[2].value, "Healthy · 812 GB free");
  assert.equal(lines[8].value, "Up to date · 3.3.0");
});

test("problems: count, crimson level, details and an alert to dismiss", () => {
  const answer = { attention: 2, alertsEnabled: true, rows: [
    { id: "server-backup", level: "attention", state: "failed", data: { lastSuccessAt: ago(60), consecutiveFailures: 3, message: "Proton Drive: not signed in." } },
    { id: "server-drive", level: "attention", state: "warning", data: { message: "3 uncorrected read/write errors" } },
  ], alerts: [{ id: "backup-failing", rowId: "server-backup", dismissed: false }, { id: "server-drive", rowId: "server-drive", dismissed: true }] };
  assert.equal(healthSummary(answer, "en").line, "Needs attention: 2");
  const [backup, drive] = healthLines(answer, "en", now);
  assert.equal(backup.level, "attention");
  assert.equal(backup.value, "Failed");
  assert.deepEqual([...backup.details], ["Last success 3 days ago", "3 runs in a row not OK", "Proton Drive: not signed in."]);
  assert.equal(backup.alertId, "backup-failing");
  assert.equal(drive.alertId, undefined, "a dismissed alert offers no button");
  assert.equal(healthLines({ ...answer, alertsEnabled: false }, "en", now)[0].alertId, undefined, "alerts off: nothing to dismiss");
});

test("microphone row: muted in crimson without counting as a problem", () => {
  const rowsFor = state => healthLines({ attention: 0, rows: [{ id: "microphone", level: state === "live" ? "ok" : "info", state, data: { state } }] }, "en", now)[0];
  const muted = rowsFor("muted");
  assert.equal(muted.title, "Microphone");
  assert.equal(muted.value, "Muted");
  assert.equal(muted.tone, "crimson");
  assert.equal(muted.level, "info");
  assert.equal(rowsFor("live").value, "Live");
  assert.equal(rowsFor("live").tone, undefined);
  assert.equal(rowsFor("none").value, "No microphone");
  const partial = healthLines({ attention: 1, rows: [{ id: "microphone", level: "attention", state: "partial", data: { state: "partial" } }] }, "en", now)[0];
  assert.equal(partial.value, "Partly muted");
  assert.equal(partial.level, "attention", "partly muted: muted with a warning");
  assert.equal(partial.tone, "crimson");
  assert.equal(healthLines({ rows: [{ id: "microphone", level: "unknown", state: "unknown", data: {} }] }, "it", now)[0].value, "Sconosciuto");
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /\.core-health-row\.crimson \.core-health-value/);
});

test("server status states are distinct", () => {
  const states = ["not-configured", "unreachable", "missing", "unreadable"].map(state =>
    healthLines({ rows: [{ id: "server-backup", level: "attention", state, data: { server: "V3" } }] }, "en", now)[0].value);
  assert.deepEqual(states, ["Set the server in Core > Gaming Mode", "Server not reachable", "No status file on the server", "Status file unreadable"]);
  const stale = healthLines({ rows: [{ id: "server-backup", level: "attention", state: "stale", data: { writtenAt: ago(40) } }] }, "en", now)[0];
  assert.equal(stale.value, "Last news 40 hours ago");
  const drive = healthLines({ rows: [{ id: "server-drive", level: "unknown", state: "missing", data: {} }] }, "en", now)[0];
  assert.equal(drive.value, "Unknown");
});

test("every language has every line, with the same placeholders", () => {
  assert.equal(healthLanguages.length, 12);
  const en = healthCopy("en");
  for (const language of healthLanguages) {
    const table = healthCopy(language);
    for (const key of Object.keys({ ...en })) {
      const value = table[key];
      assert.ok(typeof value === "string" && value.length > 0, `${language}/${key}`);
      assert.deepEqual((value.match(/\{\w+\}/g) ?? []).sort(), (en[key].match(/\{\w+\}/g) ?? []).sort(), `${language}/${key} placeholders`);
      assert.ok(!/Playhub/.test(value), `${language}/${key} says Core, not Playhub`);
    }
  }
  assert.equal(healthCopy("it-IT").title, "Salute");
  assert.equal(healthCopy("xx").title, "Health");
});

test("microphone row: the calls mic's name and connected or not, information only, no battery", () => {
  const row = (data, state = "live", level = "ok") => healthLines({ attention: 0, rows: [{ id: "microphone", level, state, data: { state, ...data } }] }, "en", now)[0];
  const active = row({ callsMic: "Microphone (Wireless Microphone RX)", callsMicStatus: "active" });
  assert.equal(active.value, "Live · Microphone (Wireless Microphone RX)");
  assert.deepEqual([...active.details], ["Calls mic: Microphone (Wireless Microphone RX)", "Connected and used for calls."]);
  const absent = row({ callsMic: "Microphone (Wireless Microphone RX)", callsMicStatus: "absent" });
  assert.equal(absent.value, "Live · calls mic not connected");
  assert.equal(absent.level, "ok", "not connected stays calm");
  assert.equal(absent.tone, undefined);
  assert.ok(absent.details.includes("Not connected. Calls use Windows' default microphone."));
  assert.equal(row({ callsMicStatus: "none" }).value, "Live", "no calls mic chosen: as before");
  assert.equal(row({}).value, "Live");
  assert.equal(row({ callsMic: "X", callsMicStatus: "absent" }, "muted", "info").tone, "crimson", "a muted mic stays crimson");
  assert.ok(!/battery|%/i.test(JSON.stringify(active)), "no battery shown");
});

test("sizes and times", () => {
  assert.equal(formatBytes(2e12, "en"), "2 TB");
  assert.equal(formatBytes(1.5e9, "en"), "1.5 GB");
  assert.equal(formatBytes(undefined, "en"), "?");
  assert.equal(formatWhen(ago(0.5), "en", now), "30 minutes ago");
  assert.equal(formatWhen("garbage", "en", now), "?");
});

test("the section uses the Core palette and no glow", () => {
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /from "\.\/corePalette"/, "colours come from the Core palette");
  for (const token of ["black", "crimson", "steel", "gunmetal"]) assert.match(source, new RegExp(`\\b${token}: [A-Z_]+\\b`), token);
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(source), "no hard-coded colours");
  assert.ok(!/blur\(|drop-shadow|box-shadow:(?!none)|text-shadow:(?!none)/.test(source), "no haze or glow");
  assert.match(source, /Focusable/);
});

test("3.3.12: stale or duplicate plugins, with a confirmed move", () => {
  const items = [
    { folder: "Now Playing", kind: "replaced", kept: "Awesome Mix" },
    { folder: "Now Playing Plus", kind: "older-fork", kept: "Awesome Mix" },
    { folder: "Now Playing - Copy", kind: "copy", kept: "Now Playing" },
  ];
  const [found] = healthLines({ attention: 1, rows: [{ id: "plugin-tidy", level: "attention", state: "found", data: { items, fix: "plugins-tidy-0a1b2c3d" } }] }, "en", now);
  assert.equal(found.title, "Plugin folders");
  assert.equal(found.value, "Stale or duplicate: 3");
  assert.deepEqual([...found.details], ["Now Playing: replaced by Awesome Mix", "Now Playing Plus: an older folder of Awesome Mix", "Now Playing - Copy: a copy of Now Playing"]);
  assert.equal(found.actions.length, 1);
  const action = found.actions[0];
  assert.equal(action.id, "plugins-tidy-0a1b2c3d");
  assert.equal(action.fix, true);
  assert.ok(action.confirm, "moving folders always asks first");
  assert.match(action.confirm.text, /plugins-removed/);
  assert.match(action.confirm.text, /Nothing is deleted/);
  assert.equal(action.confirm.items.length, 3);
  const [clean] = healthLines({ attention: 0, rows: [{ id: "plugin-tidy", level: "ok", state: "none", data: { items: [] } }] }, "en", now);
  assert.equal(clean.value, "No stale or duplicate plugins");
  assert.equal(clean.actions, undefined);
  const [forged] = healthLines({ attention: 1, rows: [{ id: "plugin-tidy", level: "attention", state: "found", data: { items, fix: "display-restore" } }] }, "en", now);
  assert.equal(forged.actions, undefined, "only a plugins-tidy id becomes the button");
  for (const language of healthLanguages) {
    const [line] = healthLines({ attention: 1, rows: [{ id: "plugin-tidy", level: "attention", state: "found", data: { items, fix: "plugins-tidy-0a1b2c3d" } }] }, language, now);
    assert.ok(line.title && !/^r_/.test(line.title) && line.actions?.[0]?.confirm?.text && !/^td/.test(line.actions[0].confirm.text), language);
    if (language !== "en") assert.notEqual(line.actions[0].confirm.text, action.confirm.text, `${language} is translated`);
  }
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /ConfirmModal/, "the section shows Steam's confirmation dialog");
  assert.match(source, /onClick=\{\(\) => ask\(action\)\}/, "buttons go through the confirmation");
});

test("3.3.18: orphan plugin folders with sizes; the confirmation names each folder; folders Decky runs are explained", () => {
  const { tidySkipped, loadedPluginNames } = exports;
  const items = [
    { folder: "Now Playing Plus", kind: "older-fork", kept: "Awesome Mix", bytes: 41_200_000 },
    { folder: "yes", kind: "orphan", kept: "", bytes: 22_000_000 },
    { folder: "Mystery", kind: "unknown", kept: "x" },
  ];
  const [line] = healthLines({ attention: 1, rows: [{ id: "plugin-tidy", level: "attention", state: "found", data: { items, fix: "plugins-tidy-0a1b2c3d" } }] }, "en", now);
  assert.deepEqual([...line.details], ["Now Playing Plus: an older folder of Awesome Mix · 41.2 MB", "yes: not a plugin (no plugin.json) · 22 MB"]);
  assert.equal(line.value, "Stale or duplicate: 2");
  const confirm = line.actions[0].confirm;
  assert.deepEqual([...confirm.items], [...line.details], "the confirmation names every folder it moves");
  assert.equal(line.actions[0].label, "Move stale plugins away");
  for (const language of healthLanguages) {
    const text = healthCopy(language);
    assert.ok(!/^td/.test(text.tdOrphan) && text.tdOrphan.includes("{folder}") && text.tdSkipped.includes("{names}"), language);
  }
  assert.deepEqual([...tidySkipped("skipped-loaded:Now Playing Plus|Old")], ["Now Playing Plus", "Old"]);
  assert.deepEqual([...tidySkipped("partial:Now Playing Plus")], ["Now Playing Plus"]);
  assert.deepEqual([...tidySkipped("moved")], []);
  assert.deepEqual([...tidySkipped("weird:x")], []);
  assert.deepEqual([...loadedPluginNames({ plugins: [{ name: "Awesome Mix" }, { name: " Forge " }, {}, { name: 5 }] })], ["Awesome Mix", "Forge"]);
  assert.deepEqual([...loadedPluginNames(undefined)], []);
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /"core_health_action", action\.id, deckyLoadedPlugins\(\)/, "the move carries the plugins Decky has loaded");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /async def core_health_action\(self, action, loaded=None\)/);
  assert.match(main, /path \+= _plugin_tidy_loaded_query\(loaded\)/);
});

test("Mark IV: plugin failures recorded by the loader, named with their stage", () => {
  const items = [
    { plugin: "Awesome Mix", stage: "start", count: 2, error: "ModuleNotFoundError: No module named 'ytmusicapi'", time: "2026-12-03T17:52:24Z" },
    { plugin: "Forge", stage: "install", count: 1, error: "", time: "2026-12-03T16:00:00Z" },
    { plugin: "Odd", stage: "teleport", count: 1 },
  ];
  const [line] = healthLines({ attention: 1, rows: [{ id: "plugin-failures", level: "attention", state: "found", data: { read: "ok", count: 3, items } }] }, "en", now);
  assert.equal(line.title, "Plugin problems");
  assert.equal(line.value, "Not working: Awesome Mix, Forge · +1 more");
  assert.deepEqual([...line.details], ["Awesome Mix: its background part did not start · ModuleNotFoundError: No module named 'ytmusicapi' · ×2", "Forge: install failed"]);
  assert.equal(line.actions, undefined, "information only: no button");
  const [none] = healthLines({ attention: 0, rows: [{ id: "plugin-failures", level: "ok", state: "none", data: { read: "missing" } }] }, "en", now);
  assert.equal(none.value, "None recorded");
  assert.deepEqual([...none.details], []);
  const [unread] = healthLines({ attention: 0, rows: [{ id: "plugin-failures", level: "ok", state: "none", data: { read: "unreadable" } }] }, "en", now);
  assert.equal(unread.value, "None recorded");
  assert.equal(unread.details.length, 1, "an unreadable file is no data, said once");
  for (const language of healthLanguages) {
    const [translated] = healthLines({ attention: 1, rows: [{ id: "plugin-failures", level: "attention", state: "found", data: { items } }] }, language, now);
    assert.ok(translated.title && !/^r_/.test(translated.title) && !/^(pf|st_)/.test(translated.value) && translated.details.every(item => !/^st_/.test(item)), language);
  }
});

test("Mark IV: the old Playhub Artworks beside Armory, put away only after a confirmation", () => {
  const items = [{ kind: "plugin", folder: "Playhub-Artworks" }, { kind: "settings", folder: "Playhub-Artworks" }, { kind: "data", folder: "Playhub-Artworks" }, { kind: "weird", folder: "x" }];
  const [line] = healthLines({ attention: 1, rows: [{ id: "armory-tidy", level: "attention", state: "old-plugin", data: { items, keptUntilMigrated: [], fix: "armory-tidy-0a1b2c3d" } }] }, "en", now);
  assert.equal(line.title, "Armory");
  assert.equal(line.value, "Old Core Artworks still installed");
  assert.deepEqual([...line.details], ["Playhub-Artworks: the old plugin (Armory replaces it)", "Playhub-Artworks: its settings", "Playhub-Artworks: its data (shortcut icons stay)"]);
  const action = line.actions[0];
  assert.equal(action.id, "armory-tidy-0a1b2c3d");
  assert.ok(action.fix && action.confirm, "always asks first");
  assert.match(action.confirm.text, /plugins-removed/);
  assert.match(action.confirm.text, /Nothing is deleted/);
  assert.deepEqual([...action.confirm.items], [...line.details]);
  const [waiting] = healthLines({ attention: 1, rows: [{ id: "armory-tidy", level: "attention", state: "old-plugin", data: { items: items.slice(0, 1), keptUntilMigrated: ["settings\\Playhub-Artworks"], fix: "armory-tidy-0a1b2c3d" } }] }, "en", now);
  assert.match(waiting.details.at(-1), /until Armory has finished/);
  const [forged] = healthLines({ attention: 1, rows: [{ id: "armory-tidy", level: "attention", state: "old-plugin", data: { items, fix: "plugins-tidy-0a1b2c3d" } }] }, "en", now);
  assert.equal(forged.actions, undefined, "only an armory-tidy id becomes the button");
  for (const language of healthLanguages) {
    const [translated] = healthLines({ attention: 1, rows: [{ id: "armory-tidy", level: "attention", state: "old-plugin", data: { items, fix: "armory-tidy-0a1b2c3d" } }] }, language, now);
    assert.ok(translated.actions?.[0]?.confirm?.text && !/^ar/.test(translated.actions[0].confirm.text) && !/^ar/.test(translated.value), language);
    if (language !== "en") assert.notEqual(translated.actions[0].confirm.text, action.confirm.text, `${language} is translated`);
  }
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /\(plugins\|armory\)-tidy-/, "the move carries the plugins Decky has loaded, as for the plugin tidy");
});

test("3.4.2: a renamed plugin's old folder, put away only after its new folder has copied the settings, and after a confirmation", () => {
  const items = [
    { folder: "romm-dock", fork: "eternal-collector", name: "The Collector", oldName: "RomM-Dock", newFolder: "eternal-collector", migration: "done", ready: true },
    { folder: "Discord", fork: "eternal-assemble", name: "Assemble", oldName: "Discord", newFolder: "eternal-assemble", migration: "missing", ready: false },
  ];
  const [line] = healthLines({ attention: 1, rows: [{ id: "fork-renames", level: "attention", state: "ready", data: { items, fix: "fork-renames-0a1b2c3d" } }] }, "en", now);
  assert.equal(line.title, "Renamed plugins");
  assert.equal(line.value, "Old folders to put away: 1");
  assert.deepEqual([...line.details], ["romm-dock: the old The Collector (the new The Collector replaces it)", "Discord: the old Assemble, kept until the new Assemble has copied its settings"]);
  const action = line.actions[0];
  assert.equal(action.id, "fork-renames-0a1b2c3d");
  assert.ok(action.fix && action.confirm, "always asks first");
  assert.deepEqual([...action.confirm.items], ["romm-dock: the old The Collector (the new The Collector replaces it)"], "only the ready folder is listed to move");
  assert.match(action.confirm.text, /plugins-removed/);
  assert.match(action.confirm.text, /Nothing is deleted/);
  const [waiting] = healthLines({ attention: 0, rows: [{ id: "fork-renames", level: "info", state: "waiting", data: { items: items.slice(1) } }] }, "en", now);
  assert.equal(waiting.value, "Waiting for Assemble to copy their settings");
  assert.equal(waiting.actions, undefined, "no button while it waits");
  const [forged] = healthLines({ attention: 1, rows: [{ id: "fork-renames", level: "attention", state: "ready", data: { items, fix: "armory-tidy-0a1b2c3d" } }] }, "en", now);
  assert.equal(forged.actions, undefined, "only a fork-renames id becomes the button");
  for (const language of healthLanguages) {
    const [translated] = healthLines({ attention: 1, rows: [{ id: "fork-renames", level: "attention", state: "ready", data: { items, fix: "fork-renames-0a1b2c3d" } }] }, language, now);
    assert.ok(translated.title && !/^r_/.test(translated.title) && !/^rn/.test(translated.value) && translated.details.every(item => !/^rn/.test(item)), language);
    assert.ok(translated.details[0].includes("romm-dock") && translated.details[0].includes("The Collector"), language);
    assert.ok(translated.actions?.[0]?.confirm?.text.includes("plugins-removed"), language);
    if (language !== "en") assert.notEqual(translated.actions[0].confirm.text, action.confirm.text, `${language} is translated`);
  }
});

test("3.4.2: the retired Playhub Metadata shows as Core Metadata, put away only after a confirmation", () => {
  const [line] = healthLines({ attention: 0, rows: [{ id: "metadata-retire", level: "info", state: "installed", data: { items: [{ kind: "plugin", folder: "Playhub-Metadata", name: "Playhub Metadata" }], fix: "metadata-retire-0a1b2c3d" } }] }, "en", now);
  assert.equal(line.title, "Core Metadata");
  assert.equal(line.value, "Retired, still installed");
  assert.deepEqual([...line.details], ["Core Metadata is retired and nothing replaces it.", "Playhub-Metadata: the retired plugin"]);
  assert.equal(line.actions[0].id, "metadata-retire-0a1b2c3d");
  assert.equal(line.actions[0].label, "Put Core Metadata away");
  assert.ok(line.actions[0].confirm.text.includes("plugins-removed"));
  for (const language of healthLanguages) {
    const [translated] = healthLines({ attention: 0, rows: [{ id: "metadata-retire", level: "info", state: "installed", data: { items: [{ kind: "plugin", folder: "Playhub-Metadata" }], fix: "metadata-retire-0a1b2c3d" } }] }, language, now);
    assert.ok(!/^(md|a[A-Z])/.test(translated.value) && !/^md/.test(translated.actions[0].label) && translated.title === "Core Metadata", language);
    assert.ok(!/playhub/i.test([translated.value, translated.actions[0].label, translated.actions[0].confirm.title, translated.actions[0].confirm.text].join(" ")), `${language}: no product name in the words`);
  }
  const source = readFileSync(new URL("../src/HealthSection.tsx", import.meta.url), "utf8");
  assert.match(source, /fork-renames-\|metadata-retire-/, "both moves carry the plugins Decky has loaded");
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /_RETIRE_ACTION = r"\(\?:fork-renames\|metadata-retire\)-\[0-9a-f\]\{8\}"/);
});
