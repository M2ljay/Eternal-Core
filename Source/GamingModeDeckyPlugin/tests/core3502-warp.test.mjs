// Eternal Core 3.5.2 (Mark V, "Warp" stream; docs/eternal/CORE-UI.md "3.5.2 Warp"). Vonn's TV: the icon in Warp's
// crimson ring looked low resolution (Steam's 32 px community icon stretched at 4K, none for ROMs), and Steam's own
// launch screens showed through on Red Dead Redemption's first launch (the hero view, the controller layout notice,
// the light "Running install script" window). Stage mapping, the cover rule, the fail-open, the never-upscaled icon,
// the agent icon path, the SteamGridDB key field, the backend and the agent's routes.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const repo = (file) => readFileSync(join(here, "..", "..", "..", file), "utf8");
const cache = new Map();
const launch = loadTs("coreLaunchScreen.ts", {}, cache);
const warp = loadTs("core3502Warp.ts", {}, cache);
const locale = loadTs("coreFoldLocale.ts", {}, cache);
const plain = (value) => JSON.parse(JSON.stringify(value));
const step = (name) => [18, "1174180", "LaunchApp", name, ""];

// A fake clock, timers and a document: the ring and the images Warp creates are kept, so a test can load them.
function harness({ settings = {}, dialogInfo, dialog, iconLater, art } = {}) {
  let now = 0; const queue = [];
  const timers = { set: (fn, ms) => { const h = { at: now + ms, fn }; queue.push(h); return h; }, clear: h => { const i = queue.indexOf(h); if (i >= 0) queue.splice(i, 1); } };
  const advance = ms => { const end = now + ms; for (;;) { queue.sort((a, b) => a.at - b.at); const next = queue[0]; if (!next || next.at > end) break; queue.shift(); now = next.at; next.fn(); } now = end; };
  const lines = []; const images = [];
  const ring = { children: [], set innerHTML(v) { this.children = []; }, appendChild(c) { this.children.push(c); } };
  const node = () => ({ children: [], classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } }, attrs: {}, style: { setProperty() {} },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); }, remove() { this.removed = true; },
    querySelector: sel => (sel === ".core-ls-ring" ? ring : sel === ".core-ls-logo" ? {} : null), set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
  let root;
  const doc = {
    createElement: tag => { const n = node(); if (tag === "img") images.push(n); return n; }, getElementById: () => null, head: node(),
    body: { appendChild(n) { root = n; } }, documentElement: node(), defaultView: undefined,
  };
  const steps = { ...locale.launchCopy("en").steps };
  const screen = launch.installLaunchScreen({
    settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS, ...settings }), standDown: () => false,
    copy: () => ({ close: "Close", steps }),
    art: () => art ?? ({ logo: [], name: "Red Dead Redemption 2", subtitle: "Steam", icon: [] }), doc: () => doc, now: () => now, timers, log: line => lines.push(line), reduced: () => true,
    ...(dialogInfo ? { dialogInfo } : {}), ...(dialog ? { dialog } : {}), ...(iconLater ? { iconLater } : {}),
  });
  return { screen, advance, lines, root: () => root, ring, images, now: () => now };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

// ---- Stage mapping ----

test("3.5.2 Warp: Steam's first-run, shader, update-check and question stages map to Core's steps", () => {
  const map = { RunningInstallScript: "firstRun", ProcessingInstallScript: "firstRun", InstallingRedistributables: "installing", CheckShaderDepotManifest: "shaders",
    ProcessingShaderCache: "shaders", UpdatingAppInfo: "checkingUpdates", UpdatingVersion: "checkingUpdates", SynchronizingCloud: "cloud", ShowInterstitials: "controller",
    VerifyingFiles: "files", Updating: "updating", ConnectingToSteam: "starting", RequestingLicense: "license", WaitingGameWindow: "waitingGame" };
  for (const [name, key] of Object.entries(map)) assert.equal(launch.launchTask(step(name)), key, name);
  for (const name of ["ShowEula", "ShowLaunchOption", "WaitingOnUserPrompts", "ShowCDKey", "ShowGameArgs", "ShowVR"]) assert.equal(launch.launchTask(step(name)), "hand-back", name);
  assert.equal(launch.launchTask([18, "1174180", "SomethingNew"]), undefined, "an unknown stage is logged as unknown and changes nothing");
  assert.equal(locale.launchCopy("en").steps.firstRun, "Setting up for first launch");
  assert.equal(locale.launchCopy("en").steps.shaders, "Preparing shaders");
  assert.equal(locale.launchCopy("en").steps.checkingUpdates, "Checking for updates");
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]) {
    const steps = locale.launchCopy(language).steps;
    for (const key of Object.keys(launch.STEP_PROGRESS)) assert.ok(steps[key], `${language}.${key}`);
  }
  assert.ok(launch.STEP_PROGRESS.firstRun < launch.STEP_PROGRESS.waitingGame && launch.STEP_PROGRESS.checkingUpdates < launch.STEP_PROGRESS.license);
});

// ---- The cover rule ----

test("3.5.2 Warp: Steam's progress windows are covered; only a dialog that needs an answer takes Warp aside", () => {
  const installScript = { visible: true, buttons: 1, progress: false };
  assert.equal(warp.launchDialogVerdict(installScript, "firstRun"), "progress", "\"Running install script\" with its Cancel: covered");
  assert.equal(warp.launchDialogVerdict({ visible: true, buttons: 0, progress: true }, "cloud"), "progress", "a cloud sync's progress: covered");
  assert.equal(warp.launchDialogVerdict({ visible: true, buttons: 1, progress: true }, "shaders"), "progress", "shader processing with Skip: covered");
  assert.equal(warp.launchDialogVerdict({ visible: true, buttons: 3, progress: false }, "cloud"), "answer", "a cloud conflict (download, upload, cancel): answerable");
  assert.equal(warp.launchDialogVerdict({ visible: true, buttons: 2, progress: true }, "firstRun"), "answer", "two choices always ask");
  assert.equal(warp.launchDialogVerdict(installScript, "confirm"), "answer", "after Steam announced a question, a one-button dialog asks");
  assert.equal(warp.launchDialogVerdict({ visible: true, buttons: 1, progress: true }, "confirm"), "progress", "a progress mark is never a question");
  assert.equal(warp.launchDialogVerdict(installScript, "firstRun", true), "answer", "an error dialog is answered");
  assert.equal(warp.launchDialogVerdict({ visible: false, buttons: 4, progress: false }, "cloud"), "");
  assert.equal(warp.launchDialogVerdict(undefined, "cloud"), "");
  for (const key of ["firstRun", "installing", "shaders", "files", "updating", "checkingUpdates", "cloud", "controller"]) assert.ok(warp.PROGRESS_STAGES.includes(key), key);
  assert.equal(warp.PROGRESS_STAGES.includes("confirm"), false);
});

test("3.5.2 Warp: the dialog reader counts buttons and progress marks in Steam's modal", () => {
  const dialogNode = (buttons, progress) => ({
    getBoundingClientRect: () => ({ left: 300, top: 100, right: 1000, bottom: 600, width: 700, height: 500 }), closest: () => null,
    querySelector: sel => (sel === "[data-core-own-dialog]" ? null : sel === warp.DIALOG_PROGRESS_SELECTOR && progress ? {} : null),
    querySelectorAll: sel => (sel === warp.DIALOG_BUTTON_SELECTOR ? Array.from({ length: buttons }, () => ({})) : []),
  });
  const docWith = node => ({ defaultView: { innerWidth: 1348, innerHeight: 758, getComputedStyle: () => ({ visibility: "visible", display: "flex", opacity: "1" }) },
    querySelectorAll: sel => (node && sel === ".GenericConfirmDialog" ? [node] : []) });
  assert.deepEqual(plain(launch.launchDialogInfo(docWith(dialogNode(1, true)))), { visible: true, buttons: 1, progress: true });
  assert.deepEqual(plain(launch.launchDialogInfo(docWith(dialogNode(3, false)))), { visible: true, buttons: 3, progress: false });
  assert.deepEqual(plain(launch.launchDialogInfo(docWith(undefined))), { visible: false, buttons: 0, progress: false });
  assert.match(source("coreFoldRuntime.ts"), /dialogInfo: \(\) => \{ const doc = mainDoc\(\); return doc \? launchDialogInfo\(doc\) : undefined; \}/);
});

test("3.5.2 Warp: Red Dead Redemption's first launch: Warp covers the install script, the controller notice and the sync, steps aside for a cloud conflict and comes back", () => {
  let dialogUp = { visible: false, buttons: 0, progress: false };
  const { screen, advance, lines, root } = harness({ dialogInfo: () => dialogUp });
  screen.start(step("LaunchApp").slice(0, 3));
  advance(1000);
  screen.task(step("WaitingOnUserPrompts"));
  advance(300);
  // The photo: Steam's first-run step and its light "Running install script" window (one Cancel) opening right after.
  screen.task(step("RunningInstallScript"));
  dialogUp = { visible: true, buttons: 1, progress: false };
  advance(launch.HANDBACK_WINDOW_MS + 500);
  assert.equal(screen.visible(), true, "the install script's window is covered, never taken for the question");
  assert.equal(screen.state().step, "firstRun");
  assert.ok(lines.some(line => /Warp shows step firstRun/.test(line)), lines.join(" | "));
  assert.ok(lines.some(line => /Warp stays: Steam's progress window \(firstRun\) is covered/.test(line)), lines.join(" | "));
  // A slow first run: five minutes of install scripts with no further word from Steam; the fail-open waits.
  advance(5 * 60_000);
  assert.equal(screen.visible(), true, "a long install script does not trip the fail-open");
  dialogUp = { visible: false, buttons: 0, progress: false };
  screen.task(step("ShowInterstitials"));
  assert.equal(screen.visible(), true, "the controller layout notice is covered");
  screen.task(step("SynchronizingCloud"));
  // A real question in the middle of the sync: Steam's cloud conflict (three choices).
  dialogUp = { visible: true, buttons: 3, progress: false };
  advance(launch.GUARD_POLL_MS + 10);
  assert.equal(screen.visible(), false, "aside for the cloud conflict: B and A belong to Steam's dialog");
  assert.ok(lines.some(line => /Warp steps aside \(Steam asks during cloud: a Steam dialog is on screen\) and comes back once it is answered/.test(line)), lines.join(" | "));
  advance(launch.ASIDE_POLL_MS * 3);
  assert.equal(screen.visible(), false, "still asking");
  dialogUp = { visible: false, buttons: 0, progress: false };
  advance(launch.ASIDE_POLL_MS + 10);
  assert.equal(screen.visible(), true, "back once it is answered");
  assert.ok(lines.some(line => /Warp back \(the dialog was answered\)/.test(line)));
  screen.task(step("CreatingProcess"));
  screen.lifetime(1174180, true);
  screen.blur();
  assert.equal(screen.state().phase, "ready");
  advance(launch.DEFAULT_LAUNCH_SETTINGS.exit_delay_seconds * 1000 + 10);
  assert.equal(screen.visible(), false);
  assert.ok(lines.some(line => /Warp closed \(game ready, app 1174180/.test(line)));
  assert.equal(launch.readWarpReport().aside, 1);
});

test("3.5.2 Warp: Steam's question steps take Warp aside only for a real question, never for the install script's window already up", () => {
  let dialogUp = { visible: false, buttons: 0, progress: false };
  const { screen, advance, lines } = harness({ dialogInfo: () => dialogUp });
  screen.start(step("LaunchApp").slice(0, 3)); advance(1000);
  screen.task(step("RunningInstallScript"));
  dialogUp = { visible: true, buttons: 1, progress: false };
  screen.task(step("WaitingOnUserPrompts"));
  advance(launch.HANDBACK_WINDOW_MS + 200);
  assert.equal(screen.visible(), true, "the install script's one-button window is not Steam's question");
  // The launch options chooser (several choices) is.
  dialogUp = { visible: true, buttons: 3, progress: false };
  screen.task(step("ShowLaunchOption"));
  assert.equal(screen.visible(), false, "aside for the launch options");
  assert.ok(lines.some(line => /Warp steps aside \(ShowLaunchOption: a Steam dialog is on screen\) and comes back once it is answered/.test(line)), lines.join(" | "));
  dialogUp = { visible: true, buttons: 1, progress: false };
  advance(launch.ASIDE_POLL_MS + 10);
  assert.equal(screen.visible(), true, "answered: only Steam's progress window is left, which Warp covers");
});

test("3.5.2 Warp: Steam's error dialog is answerable: Warp steps aside, then closes once it is answered; a retry brings it back", () => {
  let dialogUp = { visible: false, buttons: 0, progress: false };
  let s = harness({ dialogInfo: () => dialogUp });
  s.screen.start(step("LaunchApp").slice(0, 3)); s.advance(1000);
  s.screen.task(step("RunningInstallScript"));
  s.screen.error();
  assert.equal(s.screen.visible(), true, "waiting for the error's dialog");
  dialogUp = { visible: true, buttons: 1, progress: false };
  s.advance(launch.HANDBACK_POLL_MS + 10);
  assert.equal(s.screen.visible(), false, "aside for the error, even on a progress stage");
  assert.ok(s.lines.some(line => /Warp steps aside \(Steam reports an error: a Steam dialog is on screen\)/.test(line)), s.lines.join(" | "));
  dialogUp = { visible: false, buttons: 0, progress: false };
  s.advance(launch.ASIDE_POLL_MS + 10);
  assert.ok(s.lines.some(line => /Warp closed \(error answered/.test(line)), s.lines.join(" | "));

  dialogUp = { visible: true, buttons: 1, progress: false };
  s = harness({ dialogInfo: () => dialogUp });
  s.screen.start(step("LaunchApp").slice(0, 3)); s.advance(1000);
  s.screen.error();
  assert.equal(s.screen.visible(), false);
  s.screen.task(step("VerifyingFiles"));
  assert.equal(s.screen.visible(), true, "Steam went on: Warp is back");
  dialogUp = { visible: false, buttons: 0, progress: false };
  s.advance(launch.ASIDE_POLL_MS * 2);
  assert.equal(s.screen.visible(), true, "and stays");

  // No dialog shows within the window: closed as before. No way to see one: closed at once.
  dialogUp = { visible: false, buttons: 0, progress: false };
  s = harness({ dialogInfo: () => dialogUp });
  s.screen.start(step("LaunchApp").slice(0, 3)); s.advance(1000); s.screen.error(); s.advance(launch.HANDBACK_WINDOW_MS + 300);
  assert.equal(s.screen.visible(), false);
  s = harness();
  s.screen.start(step("LaunchApp").slice(0, 3)); s.advance(1000); s.screen.error();
  assert.equal(s.screen.visible(), false);
});

test("3.5.2 Warp: the fail-open counts from Steam's last word, longer on first-run stages, never past 15 minutes", () => {
  assert.equal(warp.failOpenAfter("starting", 0, launch.FAIL_OPEN_MS), launch.FAIL_OPEN_MS);
  assert.equal(warp.failOpenAfter("firstRun", 0, launch.FAIL_OPEN_MS), warp.FAIL_OPEN_LONG_MS);
  assert.equal(warp.failOpenAfter("cloud", 0, launch.FAIL_OPEN_MS), launch.FAIL_OPEN_MS);
  assert.equal(warp.failOpenAfter("firstRun", warp.FAIL_OPEN_MAX_MS - 1000, launch.FAIL_OPEN_MS), 1000);
  assert.equal(warp.failOpenAfter("firstRun", warp.FAIL_OPEN_MAX_MS + 1, launch.FAIL_OPEN_MS), 0);
  let s = harness();
  s.screen.start(step("LaunchApp").slice(0, 3)); s.advance(launch.FAIL_OPEN_MS);
  assert.equal(s.screen.visible(), false, "no word from Steam at all: the usual fail-open");
  s = harness();
  s.screen.start(step("LaunchApp").slice(0, 3));
  for (let minute = 0; minute < 14; minute++) { s.screen.task(step(minute % 2 ? "VerifyingFiles" : "SynchronizingCloud")); s.advance(60_000); }
  assert.equal(s.screen.visible(), true, "Steam still working after 14 minutes: Warp holds");
  s.screen.task(step("RunningInstallScript")); s.advance(70_000);
  assert.equal(s.screen.visible(), false, "never past FAIL_OPEN_MAX_MS");
  assert.ok(s.lines.some(line => /Warp closed \(fail-open/.test(line)));
});

test("3.5.2 Warp: the 3.4.24 probe still decides alone when no dialog reader is given", () => {
  let dialog = false;
  const { screen, advance } = harness({ dialog: () => dialog });
  screen.start(step("LaunchApp").slice(0, 3)); advance(1000);
  screen.task(step("RunningInstallScript"));
  dialog = true; advance(launch.GUARD_POLL_MS * 3);
  assert.equal(screen.visible(), true, "no guard without dialogInfo: Steam's windows during a stage never take Warp aside");
  screen.task(step("ShowEula"));
  assert.equal(screen.visible(), false, "an announced question with a dialog up: aside, as in 3.4.24");
});

// ---- The icon ----

test("3.5.2 Warp: never upscaled: Steam's 32 px icon is not shown; the agent's 256 px icon replaces Core's emblem when it arrives", async () => {
  let resolveIcon;
  const asked = [];
  const { screen, ring, images, lines } = harness({
    art: { logo: [], name: "Red Dead Redemption 2", subtitle: "Steam", icon: ["https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/1174180/abc.jpg"] },
    iconLater: (appid, name) => { asked.push([appid, name]); return new Promise(resolve => { resolveIcon = resolve; }); },
  });
  screen.start(step("LaunchApp").slice(0, 3));
  assert.deepEqual(asked, [[1174180, "Red Dead Redemption 2"]], "asked once Warp shows; the launch did not wait");
  const steamIcon = images[0];
  steamIcon.naturalWidth = 32; steamIcon.naturalHeight = 32; steamIcon.onload();
  assert.equal(ring.children.length, 0, "the 32 px icon is not shown: Core's emblem stays");
  assert.ok(lines.some(line => /Steam's icon is 32 px, under the 128 px floor: not shown \(never upscaled\)/.test(line)), lines.join(" | "));
  resolveIcon("data:image/png;base64," + "A".repeat(80));
  await flush();
  const agentIcon = images[1];
  assert.ok(agentIcon && agentIcon.src.startsWith("data:image/png;base64,"));
  agentIcon.naturalWidth = 256; agentIcon.naturalHeight = 256; agentIcon.onload();
  assert.deepEqual(ring.children, [agentIcon]);
  assert.ok(lines.some(line => /the high-resolution icon shown \(256 px\)/.test(line)));
  assert.equal(warp.iconShowable(128, 128), true);
  assert.equal(warp.iconShowable(64, 256), false);
  assert.equal(warp.iconShowable(undefined, undefined), false);
});

test("3.5.2 Warp: an icon the agent is still fetching is asked again once; ROMs ask by their shortcut name", async () => {
  const asked = [];
  const answers = ["pending", undefined];
  const { screen, advance } = harness({ art: { logo: [], name: "Chrono Trigger (SNES)", subtitle: "SNES", icon: [] }, iconLater: (appid, name) => { asked.push([appid, name]); return Promise.resolve(answers.shift()); } });
  screen.start([18, "3000000001", "LaunchApp"]);
  await flush();
  advance(warp.ICON_RETRY_MS + 10);
  await flush();
  advance(warp.ICON_RETRY_MS + 10);
  assert.deepEqual(asked, [[3000000001, "Chrono Trigger (SNES)"], [3000000001, "Chrono Trigger (SNES)"]]);
});

test("3.5.2 Warp: the runtime asks the backend, keeps found icons for the session and accepts only PNG data URLs", async () => {
  const fold = loadTs("coreFoldRuntime.ts", { "./controlBackend": { call: async () => ({}) }, "./api": { logToAgent() {} } }, new Map());
  const calls = [];
  const png = "data:image/png;base64," + "B".repeat(100);
  assert.equal(await fold.launchIcon(570, "Dota 2", async (...args) => { calls.push(args); return { ok: true, dataUrl: png, size: 256 }; }), png);
  assert.equal(await fold.launchIcon(570, "Dota 2", async () => assert.fail("remembered")), png);
  assert.equal(await fold.launchIcon(571, "X", async () => ({ ok: false, error: "pending" })), "pending");
  assert.equal(await fold.launchIcon(572, "X", async () => ({ ok: true, dataUrl: "https://evil.example/x.png" })), undefined);
  assert.equal(await fold.launchIcon(573, "X", async () => { throw new Error("down"); }), undefined);
  assert.deepEqual(calls, [[570, "Dota 2"]]);
  // The ring keeps Steam's CDN icon as a candidate (shown only at 128 px or more); ROMs have none of their own.
  assert.equal(fold.launchArtExtras(570, { icon_hash: "a".repeat(40) }).icon.length, 1);
  assert.deepEqual(plain(fold.launchArtExtras(0x80000001, { display_name: "Chrono Trigger (SNES)" })), { icon: [], subtitle: "SNES" });
  const runtime = source("coreFoldRuntime.ts");
  assert.match(runtime, /iconLater: \(appid, name\) => launchIcon\(appid, name\),/);
  assert.match(runtime, /call\("core_launch_icons_warm", items\)/);
  assert.match(runtime, /window\.setInterval\(\(\) => warmLaunchIcons\(host\), WARM_EVERY_MS\)/);
});

test("3.5.2 Warp: the background list: favourites first, then the recently played, each once", () => {
  const favorites = [{ appid: 570, name: "Dota 2" }, { appid: 3000000001, name: "Chrono Trigger (SNES)" }];
  const recent = warp.recentApps([{ appid: 10, display_name: "Old", rt_last_time_played: 5 }, { appid: 570, display_name: "Dota 2", rt_last_time_played: 9 }, { appid: 20, display_name: "Never" }, { appid: 30, display_name: "New", rt_last_time_played: 99 }]);
  assert.deepEqual(recent.map(app => app.appid), [30, 570, 10]);
  assert.deepEqual(warp.warmList(favorites, recent).map(item => item.appid), [570, 3000000001, 30, 10]);
  assert.equal(warp.warmList(Array.from({ length: 100 }, (_, i) => ({ appid: i + 1, name: "G" })), []).length, warp.WARM_LIMIT);
  assert.equal(warp.launchIconFrom({ ok: true, dataUrl: "data:image/jpeg;base64," + "A".repeat(80) }), undefined, "PNG only");
});

// ---- The key, from Big Picture ----

test("3.5.2 Warp: the SteamGridDB key is typed in Settings > Core > Look > Launch screen, masked, marked saved, never shown again", () => {
  const settings = source("CoreFoldSettings.tsx");
  assert.match(settings, /<LaunchIconKey locale=\{locale\} \/>/);
  assert.match(settings, /bIsPassword=\{true\}/);
  assert.match(settings, /data-core-icon-key-saved=\{saved \? "true" : "false"\}/);
  assert.match(settings, /call\("core_steamgriddb_key", key\)/);
  assert.match(settings, /if \(answer\?\.ok\) \{ setValue\(""\); setSaved\(true\);/);
  assert.match(settings, /setSaved\(state\?\.keySaved === true\)/);
  for (const language of warp.iconKeyLanguages) for (const key of ["label", "hint", "saved", "save", "failed", "invalid", "done"]) assert.ok(warp.iconKeyWords(language)[key], `${language}.${key}`);
  assert.equal(warp.iconKeyLanguages.length, 12);
  assert.equal(warp.iconKeyWords("en").saved, "saved");
  assert.equal(warp.cleanIconKey(" 0123456789abcdef0123456789abcdef "), "0123456789abcdef0123456789abcdef");
  assert.equal(warp.cleanIconKey("not a key"), "");
});

test("3.5.2 Warp: the backend's four calls, mirrored byte for byte; the key is never logged or answered back", () => {
  const main = repo("Source/GamingModeDeckyPlugin/main.py");
  assert.equal(main, repo("Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"), "main.py mirrored into the app's assets");
  for (const name of ["core_launch_icon", "core_launch_icons_warm", "core_launch_icons_state", "core_steamgriddb_key"]) assert.match(main, new RegExp(`async def ${name}\\(`));
  assert.match(main, /"\/launch\/icon\?appid=" \+ str\(appid\)/);
  assert.match(main, /maximum=_LAUNCH_ICON_MAXIMUM/);
  const keyCall = main.slice(main.indexOf("async def core_steamgriddb_key"), main.indexOf("async def core_steamgriddb_key") + 700);
  assert.doesNotMatch(keyCall, /logger|log\(|print\(/);
  assert.match(keyCall, /"\/launch\/icons\/key", \{"value": value\.strip\(\)\}/);
  const host = repo("Source/GamingModeAgent/GamingMode.Services/MarkIIIHost.LaunchIcons.cs");
  for (const route of ["/launch/icon\"", "/launch/icons/warm\"", "/launch/icons/state\"", "/launch/icons/key\""]) assert.ok(host.includes(route), route);
  assert.match(host, /keySaved = SteamGridDbKey\(\) is not null/);
  assert.match(repo("Source/GamingModeAgent/GamingMode.Services/MarkIIIHost.cs"), /MapLaunchIcons\(app\);/);
  assert.match(repo("Source/MarkIII.Tests/MarkIII.Tests.csproj"), /GamingMode\.Services\/LaunchIcons\.cs/);
});

test("3.5.2 Warp: the design brief: no :has(), no [class*=], no Steam blue, never the word gold", () => {
  for (const file of ["core3502Warp.ts", "coreLaunchScreen.ts"]) {
    const text = source(file);
    assert.doesNotMatch(text, /:has\(/, file);
    assert.doesNotMatch(text, /\[class\*=/, file);
    assert.doesNotMatch(text, /#1a9fff|#1999ff|#66c0f4/i, file);
    assert.doesNotMatch(text, /\bgold\b/i, file);
  }
  assert.doesNotMatch(source("CoreFoldSettings.tsx"), /\bgold\b/i);
});
