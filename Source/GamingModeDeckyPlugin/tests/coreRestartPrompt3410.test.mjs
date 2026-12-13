import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.10 (docs/eternal/CORE-UI.md, "Restart to finish (3.4.10)"): a finished Windows update, driver or AMD
// install that needs a restart asks in the middle of the screen: Restart now / Tonight / Later. Once per job, never
// during a game, Later focused by default.

const prompt = loadTs("coreRestartPolicy.ts", {}, new Map());
const wu = loadTs("windowsUpdates.ts", {}, new Map());
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));

const AMD_ID = "11111111-2222-3333-4444-555555555555";
function agent(job, extra = {}) {
  return wu.parseWindowsUpdates({ access: "helper", checking: false, items: [], job: { stage: "idle", progress: 0, ...job }, restartNeeded: false, gameRunning: false, streaming: false, ...extra });
}
const finishedAmd = () => agent({ stage: "restart", progress: 1, step: "install-amd", kind: "graphicsdriver", installed: 1, at: "2026-12-05T15:02:11.0000000+01:00",
  installedItems: [{ kind: "graphics", category: "driver", title: "AMD Software: Adrenalin Edition 26.11.2", provider: "AMD", version: "32.0.21037.1004", source: "amd" }] }, { restartNeeded: true });

test("the agent's finished job is read: when it ended, how many went in, what went in", () => {
  const state = finishedAmd();
  assert.equal(state.job.at, "2026-12-05T15:02:11.0000000+01:00");
  assert.equal(state.job.installed, 1);
  assert.deepEqual(plain(state.job.installedItems), [{ kind: "graphics", category: "driver", title: "AMD Software: Adrenalin Edition 26.11.2", month: undefined, provider: "AMD", version: "32.0.21037.1004", source: "amd" }].map(plain));
  const older = agent({ stage: "restart", progress: 1, installed: 2 }, { restartNeeded: true });
  assert.equal(older.job.at, undefined, "an older agent sends no time");
  assert.deepEqual(plain(older.job.installedItems), []);
  assert.equal(agent({ stage: "done", at: "not a date", installedItems: "x", installed: -3 }).job.at, undefined);
});

test("which job asks: finished needing a restart, keyed by its end (a shape key from an older agent)", () => {
  assert.equal(prompt.restartJobKey(finishedAmd()), "at:2026-12-05T15:02:11.0000000+01:00");
  assert.equal(prompt.restartJobKey(agent({ stage: "restart", installed: 2, step: "install", kind: "windows" }, { restartNeeded: true })), "job:restart:install:windows:2");
  assert.equal(prompt.restartJobKey(agent({ stage: "done", installed: 1, at: "2026-12-05T10:00:00Z" }, { restartNeeded: true })), "at:2026-12-05T10:00:00Z", "done while Windows waits for a restart");
  assert.equal(prompt.restartJobKey(agent({ stage: "failed", installed: 1, at: "2026-12-05T10:00:00Z" }, { restartNeeded: true })), "at:2026-12-05T10:00:00Z", "a partial install still needs it");
  assert.equal(prompt.restartJobKey(agent({ stage: "done", step: "rollback-graphics", at: "2026-12-05T10:00:00Z" }, { restartNeeded: true })), "at:2026-12-05T10:00:00Z", "going back to the previous driver");
  assert.equal(prompt.restartJobKey(agent({ stage: "working", at: "2026-12-05T10:00:00Z" }, { restartNeeded: true })), undefined, "not while it runs");
  assert.equal(prompt.restartJobKey(agent({ stage: "failed", installed: 0 }, { restartNeeded: true })), undefined, "nothing went in");
  assert.equal(prompt.restartJobKey(agent({ stage: "idle" }, { restartNeeded: true })), undefined, "a restart Windows wants with no job of Core's (after an agent restart): the Updates page says it");
  assert.equal(prompt.restartJobKey(agent({ stage: "restart", installed: 1 }, { restartNeeded: false })), undefined, "after the PC restarted");
  assert.equal(prompt.restartJobKey(undefined), undefined);
});

test("when it shows: once per job, never during a game (it waits), never when the restart was already chosen", () => {
  const state = finishedAmd(), key = prompt.restartJobKey(state);
  assert.deepEqual(plain(prompt.restartPromptDecision(state, undefined, false)), { show: true, key });
  assert.deepEqual(plain(prompt.restartPromptDecision(state, "at:an older job", false)), { show: true, key }, "a new job asks again after Later");
  assert.deepEqual(plain(prompt.restartPromptDecision(state, key, false)), { show: false, key, reason: "answered" }, "once per job");
  assert.deepEqual(plain(prompt.restartPromptDecision(state, undefined, true)), { show: false, key, reason: "game" }, "Steam runs a game");
  const agentGame = agent({ ...plain(state.job) }, { restartNeeded: true, gameRunning: true });
  assert.equal(prompt.restartPromptDecision(agentGame, undefined, false).reason, "game", "the agent sees a game");
  assert.equal(prompt.restartPromptDecision(agent({ ...plain(state.job) }, { restartNeeded: true, restartChoice: "now" }), undefined, false).reason, "chosen");
  assert.equal(prompt.restartPromptDecision(agent({ ...plain(state.job) }, { restartNeeded: true, tonight: "2026-12-06T05:00:00+01:00" }), undefined, false).reason, "chosen");
  assert.equal(prompt.restartPromptDecision(agent({ stage: "idle" }), undefined, false).reason, "nothing");
  // The poll follows: quick while a job runs or a game holds the prompt back, slow otherwise.
  const P = plain(prompt.RESTART_PROMPT_POLL);
  assert.equal(prompt.restartPromptDelay(agent({ stage: "working" }), prompt.restartPromptDecision(agent({ stage: "working" }), undefined, false)), P.busyMs);
  assert.equal(prompt.restartPromptDelay(state, prompt.restartPromptDecision(state, undefined, true)), P.waitingMs);
  assert.equal(prompt.restartPromptDelay(state, prompt.restartPromptDecision(state, key, false)), P.idleMs);
  assert.equal(prompt.restartPromptDelay(undefined, undefined), P.offlineMs);
  assert.ok(P.busyMs <= 5000 && P.idleMs <= 30000);
});

test("the sentence names what was installed, in Core's languages", () => {
  const amd = prompt.restartPromptText(finishedAmd(), "en");
  assert.deepEqual([amd.title, amd.now, amd.tonight, amd.later], ["Restart to finish", "Restart now", "Tonight", "Later"]);
  assert.equal(amd.body, "Restart the PC to finish installing AMD Software: Adrenalin Edition 26.11.2.");
  const two = agent({ stage: "restart", installed: 3, at: "2026-12-05T10:00:00Z", installedItems: [
    { kind: "windows", category: "security", title: "2026-11 Cumulative Update", month: "2026-11", source: "windows-update" },
    { kind: "driver", category: "driver", title: "Realtek audio", provider: "Realtek", version: "6.0.9600.1", source: "windows-update" }] }, { restartNeeded: true });
  assert.match(prompt.restartPromptText(two, "en").body, /^Restart the PC to finish installing Windows security update \([^)]*2026\) and 2 more\.$/);
  // An older agent names nothing: what the watcher saw the job install, else the kind.
  const bare = agent({ stage: "restart", installed: 1, step: "install", kind: "driver" }, { restartNeeded: true });
  assert.equal(prompt.restartPromptText(bare, "en").body, "Restart the PC to finish installing a driver update.");
  assert.equal(prompt.restartPromptText(agent({ stage: "restart", installed: 1, kind: "graphicsdriver" }, { restartNeeded: true }), "en").body, "Restart the PC to finish installing the graphics driver.");
  const running = wu.parseWindowsUpdates({ items: [{ id: AMD_ID, kind: "graphics", category: "driver", title: "Graphics card driver", provider: "NVIDIA", version: "32.0.15.6614", installable: true }],
    job: { stage: "working", progress: 0.4, current: AMD_ID }, restartNeeded: false });
  const remembered = prompt.rememberJobItem(running, []);
  assert.equal(remembered.length, 1);
  assert.deepEqual(prompt.rememberJobItem(running, remembered), remembered, "remembered once");
  assert.equal(prompt.restartPromptText(agent({ stage: "restart", installed: 1 }, { restartNeeded: true }), "en", remembered).body, "Restart the PC to finish installing Graphics driver (NVIDIA 32.0.15.6614).");
  assert.deepEqual(plain(prompt.restartPromptLanguages), plain(wu.windowsUpdatesLanguages), "the Updates page's languages");
  for (const language of prompt.restartPromptLanguages) {
    const text = prompt.restartPromptText(finishedAmd(), language);
    assert.ok(text.title && text.now && text.tonight && text.later && text.failed, language);
    assert.match(text.body, /AMD Software: Adrenalin Edition 26\.11\.2/, language);
    assert.doesNotMatch(text.body, /\{|\}/, language);
  }
  assert.equal(prompt.restartPromptCopy("it-IT").later, "Più tardi");
});

test("the dialog: Core's look, the focus standard, Later focused, B is Later, Tonight is update night's restart", () => {
  const dialog = source("CoreRestartPrompt.tsx");
  assert.match(dialog, /background:\$\{CORE\.black\};border:1px solid \$\{CORE\.gunmetal\};border-radius:\$\{CORE_RADII\.panel\}px/, "black panel, gunmetal edge");
  assert.match(dialog, /<CoreStars \/>/, "the Starfield behind it");
  assert.match(dialog, /\.DialogButton:is\(\.gpfocus,:focus-visible,:hover\)\{\$\{coreFocus\("under", \{ important: true \}\)\}\}/, "buttons in a row: the line underneath");
  // 3.4.16 (G2): gunmetal at rest, crimson with the white line only with focus (corePrimaryCss).
  assert.match(dialog, /corePrimaryCss\(`\[\$\{RESTART_PROMPT_ATTRIBUTE\}\] \.DialogButton\.core-primary`, `\[\$\{RESTART_PROMPT_ATTRIBUTE\}\] \.DialogButton\.core-primary:is\(\.gpfocus,:focus-visible\)`\)/);
  assert.match(dialog, /<DialogButton ref=\{later\} autoFocus=\{true\}[^>]*onClick=\{\(\) => \{ void answer\("later"\); \}\}>\{text\.later\}/, "Later has the focus");
  assert.doesNotMatch(dialog, /className="core-primary" [^>]*autoFocus/, "never Restart now");
  assert.match(dialog, /onCancel=\{\(\) => \{ void answer\("later"\); \}\}/, "B is Later");
  assert.match(dialog, /call<\[string\], any>\("core_windows_updates_restart", choice\)/, "Restart now and Tonight go through the agent (now waits for a game; tonight is update night)");
  assert.match(dialog, /if \(choice !== "later"\)/, "Later restarts nothing");
  assert.match(dialog, /writeAnswered\(key\)/);
  assert.match(dialog, /if \(!decision\.show && decision\.reason === "chosen" && decision\.key\) writeAnswered\(decision\.key\)/, "a choice made on the Updates page settles it");
  assert.match(dialog, /SteamUIStore\?\.MainRunningAppID/, "Steam's running game holds it back too");
  const index = source("index.tsx");
  // 3.5.2 (speed): installed by the deferred start, a moment after Core is ready (a restart prompt is never needed sooner).
  assert.match(index, /const stopRestartPrompt = deferHook\("Restart prompt", \(\) => startRestartPrompt\(\(\) => currentLocale\)\);/, "watched from plugin load, wherever the user is");
  assert.match(index, /stopRestartPrompt, uninstallPlayhubQam,/, "stopped on unload");
  assert.match(source("../main.py"), /async def core_windows_updates_restart\(self, when\):\s*\n\s*if when not in \("now", "tonight", "cancel"\):/);
});

test("the agent names the finished job and what went in (job.at, job.installedItems)", () => {
  const host = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/MarkIIIHost.WindowsUpdates.cs", import.meta.url), "utf8");
  assert.match(host, /at = _wuJob\.At\?\.ToString\("o"\),/);
  assert.match(host, /installedItems = _wuJob\.Installed\.Select\(id => _wuJobItems\.TryGetValue\(id, out WuItem\? item\) \? item : null\)\.OfType<WuItem>\(\)\.Take\(8\)/);
  assert.match(host, /lock \(_wuSync\) \{ _wuJob = job; _wuJobItems = jobItems; \}/, "captured when the job starts");
  assert.match(host, /_wuJobItems = new Dictionary<string, WuItem>\(StringComparer\.OrdinalIgnoreCase\); \}/, "a rollback starts with none");
  assert.ok(host.split("\n").every(line => line.endsWith("\r") || line === ""), "CRLF kept");
});
