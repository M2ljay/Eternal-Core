// Eternal Core 3.5.7 (docs/eternal/GAUNTLET-CONTAINMENT.md, "Containment (3.5.7)"): Gauntlet's plugin containment in
// Core Health (the agent's plugin-containment row), its actions from the TV, and the update check's plugins step.
// Tolerant of a loader without containment: no row means nothing is said, and a router without the routes is "didn't
// work", never a thrown error. Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const read = file => readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
const report = loadTs("healthReport.ts", {}, new Map());
const step = loadTs("core3506.ts", {}, new Map());
const contain = loadTs("gauntletContainment.ts", {}, new Map());
const LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

const item = (plugin, reason, extra = {}) => ({ plugin, name: plugin === "Playhub" ? "Core" : plugin, reason, enforced: true, next: false, strikes: 2, error: "", core: plugin === "Playhub", retry: ["crashed-at-start", "hung-at-start", "boot-loop"].includes(reason), ...extra });
const row = (state, items, extra = {}) => ({
  id: "plugin-containment", level: state === "noted" ? "info" : "attention", state,
  data: { containment: "on", mode: state === "safe" || state === "stand-down" ? state : "normal", wouldBe: "normal", items,
    plugins: state === "noted" ? [] : items.filter(i => !i.next).map(i => i.name), ...extra },
  fix: state === "safe" ? { action: "tv:containment-reset", label: "Load them again" } : state === "stand-down" ? { action: "decky-update", label: "Update plugin support" }
    : state === "skipped" ? { action: "tv:containment-retry-0", label: "Try the plugin again" } : undefined,
});
const line = (r, locale = "en") => report.healthLines({ rows: [r], alerts: [] }, locale)[0];

test("words: every key in Core's 12 languages, and no plumbing in any of them", () => {
  assert.deepEqual(Object.keys(report.CONTAINMENT_WORDS).sort(), [...LANGUAGES].sort());
  for (const language of LANGUAGES) {
    const words = report.CONTAINMENT_WORDS[language];
    assert.equal(words.length, report.CONTAINMENT_KEYS.length, language);
    for (const word of words) {
      assert.ok(word && word.trim() === word, `${language}: ${word}`);
      assert.doesNotMatch(word, /Decky|Gauntlet|Playhub|homebrew|loader|eternal-|gaming-mode|\\/i, `${language}: ${word}`);
    }
    const copy = report.healthCopy(language);
    for (const key of report.CONTAINMENT_KEYS) assert.equal(copy[key], words[report.CONTAINMENT_KEYS.indexOf(key)], `${language}.${key}`);
    for (const key of ["cnSkipped", "cnNoted", "cnNotedNext"]) assert.match(copy[key], /\{names\}/, `${language}.${key}`);
    for (const key of ["cnCrashed", "cnHung", "cnLoop", "cnLeftOut", "cnNext", "cnRetry"]) assert.match(copy[key], /\{name\}/, `${language}.${key}`);
  }
  assert.equal(report.healthCopy("en").cnSafe, "Core started without your other plugins after two failed starts");
  assert.equal(report.healthCopy("en").cnReset, "Load them again");
  assert.equal(report.healthCopy("en").cnRetry, "Try {name} again");
});

test("safe start: attention in Core's voice, names the plugins, Load them again is the fix, the culprit can be tried again", () => {
  const l = line(row("safe", [item("Forge", "boot-loop"), item("Awesome Mix", "safe-start")]));
  assert.equal(l.title, "Plugin starts");
  assert.equal(l.level, "attention");
  assert.equal(l.value, "Core started without your other plugins after two failed starts");
  assert.deepEqual(l.details, ["Forge: was starting when Core failed to start twice", "Awesome Mix: left out this start"]);
  assert.deepEqual(l.actions.map(a => [a.id, a.label]), [["tv:containment-retry-0", "Try Forge again"], ["tv:containment-reset", "Load them again"]]);
  assert.deepEqual([l.fix.action.id, l.fix.action.label], ["tv:containment-reset", "Load them again"]);
  const it = line(row("safe", [item("Forge", "boot-loop")]), "it");
  assert.equal(it.fix.action.label, "Caricali di nuovo", "the fix is in the TV's language");
});

test("stand-down: Update plugin support (Core Repair's Update Decky) is offered, and Load them again beside it", () => {
  const l = line(row("stand-down", [item("Forge", "stand-down"), item("Playhub", "stand-down")]));
  assert.equal(l.value, "Core started without any plugins after three failed starts");
  assert.ok(l.details.includes("If it happens again, update plugin support."));
  assert.ok(l.details.includes("Core: left out this start"), "Core's own plugin reads Core");
  assert.deepEqual([l.fix.action.id, l.fix.action.label], ["decky-update", "Update plugin support"]);
  assert.ok(l.actions.some(a => a.id === "tv:containment-reset"));
  assert.equal(report.CONTAINMENT_UPDATE, "decky-update");
});

test("held back: names them; each one that failed its starts can be tried again by name", () => {
  const r = row("skipped", [item("Forge", "crashed-at-start", { error: "ModuleNotFoundError: No module named 'x'" }), item("Assemble", "hung-at-start")]);
  const l = line(r);
  assert.equal(l.value, "Held back after failed starts: Forge, Assemble");
  assert.equal(l.details[0], "Forge: stopped while starting, twice · ModuleNotFoundError: No module named 'x'");
  assert.equal(l.details[1], "Assemble: didn't finish starting, twice");
  assert.deepEqual(l.actions.map(a => a.label), ["Try Forge again", "Try Assemble again"]);
  assert.equal(l.fix.action.label, "Try Forge again");
  const answer = { rows: [r] };
  assert.equal(report.containmentRetryPlugin(answer, "tv:containment-retry-1"), "Assemble", "the route gets the loader's plugin name");
  assert.equal(report.containmentRetryPlugin(answer, "tv:containment-retry-7"), undefined);
  assert.equal(report.containmentRetryPlugin(answer, "tv:containment-reset"), undefined);
  assert.equal(report.containmentRetryPlugin(undefined, "tv:containment-retry-0"), undefined);
});

test("record mode: what would have been held back is a quiet note, not an alarm", () => {
  const would = row("noted", [item("Forge", "crashed-at-start", { enforced: false, retry: false })], { containment: "record" });
  const l = line(would);
  assert.equal(l.level, "info");
  assert.equal(l.value, "All plugins loaded · Forge would have been held back");
  assert.ok(l.details.includes("Core is only watching for now: nothing was held back."));
  assert.equal(l.actions, undefined, "nothing to press");
  assert.equal(l.fix, undefined);
  assert.equal(line(row("noted", [], { containment: "record", wouldBe: "safe" })).value, "All plugins loaded · the next start would have left your other plugins out");
  assert.equal(line(row("noted", [item("Forge", "crashed-at-start", { next: true, retry: false })])).value, "Forge: held back at the next start");
  assert.equal(report.attentionFirst([l]).attention.length, 0, "never an attention card");
});

test("no containment report (a loader without it): no row is drawn and the Health page is unchanged", () => {
  assert.deepEqual(report.healthLines({ rows: [], alerts: [] }, "en"), []);
  const strip = read("src/coreHealthStrip.ts");
  assert.match(strip, /"plugin-failures", "plugin-containment"/, "the strip's Core column counts the row");
});

test("update check: a safe start or stand-down fails the plugins step; Core's own held back fails; others warn by name; record never counts", () => {
  const ok = { id: "decky-plugins", level: "ok", state: "healthy" };
  assert.equal(step.pluginsStep([ok, row("safe", [item("Forge", "boot-loop")])]).status, "failed");
  assert.equal(step.pluginsStep([ok, row("stand-down", [])]).status, "failed");
  assert.match(step.pluginsStep([ok, row("stand-down", [])]).reason, /without plugins/);
  const own = step.pluginsStep([ok, row("skipped", [item("Playhub", "crashed-at-start")])]);
  assert.equal(own.status, "failed", "Core's own plugin held back");
  const companion = step.pluginsStep([ok, row("skipped", [item("The Collector", "hung-at-start")])]);
  assert.equal(companion.status, "failed", "an Eternal companion held back");
  const other = step.pluginsStep([ok, row("skipped", [item("cec-remote", "crashed-at-start")])]);
  assert.deepEqual(other, { status: "warning", reason: "cec-remote didn't load" });
  assert.equal(step.pluginsStep([ok, row("noted", [item("Forge", "crashed-at-start", { enforced: false })], { containment: "record" })]).status, "ok");
  // The rule that only Core and the companions can fail it is unchanged.
  assert.equal(step.pluginsStep([{ id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["cec-remote"] } }]).status, "warning");
});

test("Try again and Load them again go to the loader's own routes; a loader without them is 'didn't work'", async () => {
  const calls = [];
  const router = async (route, ...args) => { calls.push([route, ...args]); return route === contain.RETRY_ROUTE ? args[0] === "Forge" : ["Forge", "Awesome Mix"]; };
  assert.equal(await contain.retryPlugin("Forge", router), true);
  assert.equal(await contain.retryPlugin("Gone", router), false, "false when the plugin is not installed");
  assert.deepEqual(await contain.loadThemAgain(router), ["Forge", "Awesome Mix"]);
  assert.deepEqual(calls, [["eternal/retry_plugin", "Forge"], ["eternal/retry_plugin", "Gone"], ["eternal/containment_reset"]]);
  const missing = async () => { throw new Error("no route"); };
  assert.equal(await contain.retryPlugin("Forge", missing), false);
  assert.equal(await contain.loadThemAgain(missing), undefined);
  assert.equal(await contain.retryPlugin("Forge", undefined), false);
  assert.equal(await contain.loadThemAgain(async () => "odd"), undefined);
  assert.equal(contain.deckyRouter({}), undefined);
  assert.equal(typeof contain.deckyRouter({ DeckyBackend: { call: async () => true } }), "function");
});

test("wiring: Health runs the three actions; Update plugin support is Core Repair's job; the bundled backend matches", () => {
  const section = read("src/HealthSection.tsx");
  assert.match(section, /if \(action\.id === CONTAINMENT_RESET \|\| action\.id === CONTAINMENT_UPDATE \|\| containmentRetryPlugin\(answer, action\.id\)\) \{ void containment\(action\); return; \}/);
  assert.match(section, /call<\[\], \{ ok\?: boolean \}>\("core_repair_update_decky"\)/);
  assert.match(section, /plugin \? await retryPlugin\(plugin\) : \(await loadThemAgain\(\)\) !== undefined/);
  const main = read("main.py");
  assert.match(main, /async def core_repair_update_decky\(self\):\n {8}return await asyncio\.to_thread\(self\._agent_local, "POST", "\/core\/repair\/run\?action=update-decky", timeout=8\)/);
  const bundled = join(root, "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py");
  if (existsSync(bundled)) assert.equal(readFileSync(bundled, "utf8").replace(/\r\n/g, "\n"), main, "the bundled main.py matches");
});

test("switches and paths (C# sources, when this checkout has them): record mode, no home move, one resolver", () => {
  const shared = join(root, "..", "Shared");
  const switches = join(shared, "GauntletSwitches.cs");
  if (!existsSync(switches)) return;
  const text = readFileSync(switches, "utf8");
  assert.match(text, /public const string Containment = "record";/);
  assert.match(text, /new KeyValuePair<string, string>\("DECKY_CONTAINMENT", Containment\)/);
  assert.doesNotMatch(text, /KeyValuePair<string, string>\("DECKY_HOME"/);
  assert.doesNotMatch(text, /KeyValuePair<string, string>\("DECKY_ESSENTIAL_PLUGINS"/);
  const failures = join(root, "..", "GamingModeAgent", "GamingMode.Services", "GauntletFailures.cs");
  if (existsSync(failures)) assert.match(readFileSync(failures, "utf8"), /DefaultPath\(\) => global::Playhub\.Shared\.GauntletHome\.SettingsFile\(FileName\)/);
  const tools = join(root, "..", "GamingModeAgent", "GamingMode.Services", "ProcessTools.cs");
  if (existsSync(tools)) {
    const source = readFileSync(tools, "utf8");
    assert.equal((source.match(/DeckyProcessTree\.StopInstallation\(/g) ?? []).length, 1, "every agent stop of Decky goes through StopDeckyOnPurpose");
    assert.match(source, /GauntletStartLedger\.MarkStopped\(Playhub\.Shared\.GauntletHome\.SettingsFolder\(\)/);
  }
});
