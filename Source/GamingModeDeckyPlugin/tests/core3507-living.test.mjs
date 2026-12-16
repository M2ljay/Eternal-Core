// Eternal Core 3.5.7 (Mark V milestones 4 and 5): the "beaming down" stem glow at boot, wake and launch; the v6.1 logo
// polish; Lossless Scaling in game; the living-room timings. Regexes that read a source never use a bare "\n" (CI checks
// out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const repoRoot = join(plugin, "..", "..");
const source = (file) => readFileSync(join(plugin, "src", file), "utf8");
const pluginFile = (file) => readFileSync(join(plugin, file), "utf8");
const repo = (file) => readFileSync(join(repoRoot, file), "utf8");
const stubs = { "./decky": { SP_REACT: React, DFL: {} } };
const living = loadTs("core3507Living.ts", {}, new Map());
const timeline = loadTs("coreBootTimeline.ts", stubs);
const player = loadTs("coreBootPlayer.ts", stubs);
const launch = loadTs("coreLaunchScreen.ts", {}, new Map());

// ---------- 1. Beaming down ----------

test("beam: one fall per window, a sine envelope, nothing outside it", () => {
  const { stemBeam, NO_BEAM, BEAM_PEAK } = living;
  assert.deepEqual(stemBeam(0.5, 1, 0.5), NO_BEAM);
  assert.deepEqual(stemBeam(1, 1, 0.5), NO_BEAM, "not drawn at its very start");
  assert.deepEqual(stemBeam(1.5, 1, 0.5), NO_BEAM, "not drawn at its end");
  assert.deepEqual(stemBeam(Number.NaN, 1, 0.5), NO_BEAM);
  const mid = stemBeam(1.25, 1, 0.5);
  assert.ok(Math.abs(mid.opacity - BEAM_PEAK) < 1e-9 && Math.abs(mid.travel - 0.5) < 1e-9);
  let last = -1;
  for (let t = 1.01; t < 1.5; t += 0.02) { const b = stemBeam(t, 1, 0.5); assert.ok(b.travel >= last, "it only falls"); last = b.travel; }
});

test("beam: the boot's falls inside the keyhole's life, the wake's inside the wake, and neither changes a length", () => {
  const { STEM_BEAM } = living;
  // The keyhole is fully there from 1.12 and starts fading at 3.65; the heart ignites from 2.88.
  assert.ok(STEM_BEAM.boot.start >= 2.88 && STEM_BEAM.boot.start + STEM_BEAM.boot.length <= 3.65);
  assert.ok(STEM_BEAM.wake.start >= 0 && STEM_BEAM.wake.start + STEM_BEAM.wake.length <= 1.0, "before the wake's hand-off starts");
  // Warp's timing and the boot's lengths stay as they were.
  assert.equal(timeline.BOOT_LENGTH, 6.6); assert.equal(timeline.WAKE_LENGTH, 1.7);
  assert.equal(timeline.bootDuration("full"), 6.6); assert.equal(timeline.bootDuration("wake"), 1.7);
  assert.equal(timeline.bootDuration("full", true), 2.8); assert.equal(timeline.bootDuration("wake", true), 1.0);
  assert.equal(launch.WARP_MS, 900);
  assert.deepEqual(launch.warpPlan(3000, false), { startMs: 2100, lengthMs: 900 });
  assert.equal(launch.warpPlan(3000, true), undefined);
});

test("beam: the boot timeline carries it at the right moments; reduced motion has none", () => {
  const during = timeline.bootFrame("full", 3.27);
  assert.ok(during.beam.opacity > 0.5 && during.beam.travel > 0.3 && during.beam.travel < 0.7);
  assert.equal(during.heroBeam.opacity, 0);
  for (const t of [0, 1.5, 2.9, 3.7, 5, 6.6]) assert.equal(timeline.bootFrame("full", t).beam.opacity, 0, `no beam at ${t}`);
  // The handoff variant is the same timeline (its beam too).
  assert.deepEqual(timeline.bootFrame("handoff", 3.27 - 0.42).beam, during.beam);
  const wake = timeline.bootFrame("wake", 0.47);
  assert.ok(wake.heroBeam.opacity > 0.5); assert.equal(wake.beam.opacity, 0);
  for (const t of [0, 0.9, 1.7]) assert.equal(timeline.bootFrame("wake", t).heroBeam.opacity, 0);
  for (let t = 0; t <= 3; t += 0.05) {
    const r = timeline.bootFrame("full", t, true), w = timeline.bootFrame("wake", Math.min(t, 1), true);
    assert.equal(r.beam.opacity + r.heroBeam.opacity + w.beam.opacity + w.heroBeam.opacity, 0, `reduced motion: no beam at ${t}`);
  }
});

test("beam: the boot's stage carries the beams hidden; drawing shows them only while they fall", () => {
  const svg = player.bootSceneMarkup("core");
  assert.match(svg, /<g id="cb-stemBeam" opacity="0" style="display:none" clip-path="url\(#cb-stemBeamClip\)">/);
  assert.match(svg, /<g id="cb-heroBeam" opacity="0" style="display:none">/);
  assert.match(svg, /<linearGradient id="cb-stemBeamFall"[^>]*>.*?stop-color="#E0314A"/s, "Core's beam is crimson");
  assert.match(svg, /<clipPath id="cb-stemBeamClip"><path d="M 111\.35 138\.32 A 43\.62 43\.62 0 1 1 144\.65 138\.32/, "clipped to the locked opening");
  // Over the keyhole (after its group), under the hearts; the wake's beam behind the hero's heart.
  assert.ok(svg.indexOf('id="cb-keyholeStem"') < svg.indexOf('id="cb-stemBeam"') && svg.indexOf('id="cb-stemBeam"') < svg.indexOf('id="cb-eternalHeartSlot"'));
  assert.ok(svg.indexOf('id="cb-heroBeam"') < svg.indexOf('id="cb-branchHeartSlot"'));
  assert.match(player.bootSceneMarkup("aincrad"), /id="cb-stemBeamFall"[^>]*>.*?stop-color="#B44CFF"/s, "each branch's own light");
  const dom = new JSDOM(`<!doctype html><body><div id="root">${svg}</div></body>`);
  const root = dom.window.document.getElementById("root");
  player.drawBootFrame(root, timeline.bootFrame("full", 3.27));
  const stem = root.querySelector("#cb-stemBeam");
  assert.equal(stem.getAttribute("style"), "display:inline");
  assert.ok(Number(stem.getAttribute("opacity")) > 0.5);
  const y = Number(root.querySelector("#cb-stemBeamBand").getAttribute("y"));
  assert.ok(y > living.BEAM_BAND.top && y < living.BEAM_BAND.bottom);
  player.drawBootFrame(root, timeline.bootFrame("full", 4.5));
  assert.equal(stem.getAttribute("style"), "display:none", "after the fall it costs nothing");
  assert.equal(root.querySelector("#cb-heroBeam").getAttribute("style"), "display:none");
});

test("beam: Warp's falls once from the ring, is removed when done, and never shows in reduced motion", () => {
  const css = launch.LAUNCH_CSS;
  assert.match(css, /\.core-ls-stemglow\{[^}]*animation:core-ls-stemglow 820ms [^}]*180ms 1 both/);
  assert.match(css, /@keyframes core-ls-stemglow\{0%\{opacity:0;[^}]*\}50%\{opacity:0\.9\}100%\{opacity:0;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{#core-launch-screen \.core-ls-stemglow\{display:none;animation:none\}\}/);
  assert.match(css, /\.core-ls-vr \.core-ls-stemglow\{--core-beam:180,76,255\}/, "VR Warp's purple");
  assert.doesNotMatch(css.match(/\.core-ls-stemglow\{[^}]*\}/)[0], /#1A9FFF|#1a9fff|rgb\(26, ?159, ?255\)/, "no Steam blue");
  const src = source("coreLaunchScreen.ts");
  assert.match(src, /const beamOn = !reducedNow\(doc\);/);
  assert.match(src, /\$\{beamOn \? LAUNCH_BEAM_MARKUP : ""\}<div class="core-ls-ring"/);
  assert.match(src, /beamEl\?\.addEventListener\?\.\("animationend", \(\) => beamEl\.remove\(\), \{ once: true \}\)/);
});

// ---------- 2. The v6.1 logo polish ----------

test("marks: the v6.1 polish check passes (locked geometry, one-colour mono, one neutral silver orbit front)", () => {
  const out = execFileSync(process.execPath, [join(plugin, "tools", "check-marks-v61.mjs")], { encoding: "utf8" });
  assert.match(out, /^marks v6\.1: OK/m);
});

// ---------- 3. Lossless Scaling in game ----------

test("Lossless Scaling in game: words in Core's 12 languages, no plumbing, no warning about latency", () => {
  const english = living.lsfgCopy("en");
  for (const language of living.LSFG_LANGUAGES) {
    const words = living.lsfgCopy(language);
    for (const key of Object.keys(english)) {
      assert.ok(typeof words[key] === "string" && words[key].length > 0, `${language}.${key}`);
      assert.doesNotMatch(words[key], /Decky|Playhub|Settings\.xml|exception|latency|Latenz|latenza/i, `${language}.${key}`);
    }
  }
});

test("Lossless Scaling in game: the answer read safely, the steps, latency shown only when measured", () => {
  const ok = { appId: 1091500, found: true, on: true, generation: "LSFG3", multiplier: "3x", multipliers: ["2x", "3x", "4x"], pill: "3x", ui: "none", latencyMs: null, ok: true };
  const state = living.parseLsfgQuick(ok);
  assert.deepEqual(state, ok);
  assert.equal(living.nextMultiplier(state), "4x");
  assert.equal(living.nextMultiplier({ ...state, multiplier: "4x" }), "2x", "it wraps");
  const en = living.lsfgCopy("en");
  assert.equal(living.lsfgValue(state, en), "On · 3×");
  assert.equal(living.lsfgValue({ ...state, on: false }, en), "Off");
  assert.equal(living.lsfgValue({ ...state, latencyMs: 9.6 }, en), "On · 3× · +10 ms", "a measured value is shown, never judged");
  assert.deepEqual(living.lsfgRequest(state, "toggle"), { appId: 1091500, on: false });
  assert.deepEqual(living.lsfgRequest(state, "multiplier"), { appId: 1091500, multiplier: "4x" });
  assert.equal(living.lsfgRequest({ ...state, on: false }, "multiplier"), null);
  assert.equal(living.lsfgRequest({ ...state, found: false }, "toggle"), null);
  assert.equal(living.parseLsfgQuick({ ...ok, appId: 0 }), null);
  assert.equal(living.parseLsfgQuick({ ...ok, latencyMs: -1 }).latencyMs, null);
  assert.equal(living.parseLsfgQuick({ ...ok, ui: "<b>" }).ui, "unknown");
  assert.deepEqual(living.parseLsfgQuick({ ...ok, multipliers: ["2x", "huge"] }).multipliers, ["2x"]);
  assert.equal(living.parseLsfgQuick({ ...ok, found: false }).on, false);
});

test("Lossless Scaling in game: Quick Access > Core's rows, the relay, the pill follows, its window hidden, shipped copies", () => {
  const rows = source("Core3507Lsfg.tsx");
  assert.match(rows, /call<\[number\], unknown>\("core_lsfg_quick", appId\)/);
  assert.match(rows, /call<\[Record<string, unknown>\], unknown>\("core_lsfg_quick_set", request\)/);
  assert.match(rows, /recheckOverlayLsfg\(\);/, "the overlay's pill follows the change");
  assert.match(rows, /if \(!state \|\| !state\.found\) return null;/, "only when Lossless Scaling is installed");
  assert.doesNotMatch(rows, /#1A9FFF|#1a9fff|\bgold\b/i);
  assert.match(source("ControlCenter.tsx"), /rows\.includes\("per-game"\) && game && game\.appId !== null \? <LsfgInGameRows appId=\{game\.appId\} locale=\{locale\} \/> : null/);
  const overlay = source("coreQuickOverlay.ts");
  assert.match(overlay, /lsfgRecheck = \(\) => \{ lastApp = -1; void check\(\); \};/);
  const main = pluginFile("main.py");
  assert.match(main, /async def core_lsfg_quick\(self, app_id=None\):/);
  assert.match(main, /async def core_lsfg_quick_set\(self, request=None\):/);
  assert.match(main, /if self\._running_app\(\) != app_id:\r?\n\s+return \{\*\*self\._lsfg_quick_answer\(app_id\), "ok": False, "result": "not-running"\}/, "only the running game");
  assert.match(main, /ctypes\.windll\.user32\.ShowWindow\(wintypes\.HWND\(hwnd\), 0\)/, "its window is hidden, never clicked");
  assert.doesNotMatch(main.slice(main.indexOf("def _ls_windows"), main.indexOf("async def core_lsfg_quick_set")), /SendInput|PostMessage|SendMessage|keybd_event|mouse_event|SetForegroundWindow/);
  assert.match(main, /self\._ls_ui_watch\("game start", delays=\(3\.0, 8\.0, 15\.0\)\)/);
  // The relays ship byte for byte.
  for (const file of ["main.py", "quick_settings/core_game_settings.py"]) {
    assert.ok(readFileSync(join(plugin, file)).equals(readFileSync(join(repoRoot, "Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode", file))), `${file} shipped copy`);
  }
});

test("Lossless Scaling in game: Python rules (tests/test_core3507_lsfg.py)", () => {
  const run = execFileSync("python3", ["-m", "unittest", "tests/test_core3507_lsfg.py"], { cwd: plugin, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  void run;
});

// ---------- 4. Wait for vertical refresh: the AMD helper built from source in CI ----------

test("AMD helper: built from the repository's sources in CI, before the installer, with the pinned in-box compiler", () => {
  const workflow = repo(".github/workflows/eternal-release.yml");
  const step = workflow.indexOf("- name: Build the AMD helper from source");
  assert.ok(step > 0, "the workflow builds the helper");
  assert.ok(step < workflow.indexOf("- name: Build installer") && step < workflow.indexOf("- name: Compile the Gaming Mode agent"));
  assert.match(workflow.slice(step, step + 200), /run: \.\/Source\/tools\/build-adlx-helper\.ps1/);
  const script = repo("Source/tools/build-adlx-helper.ps1");
  assert.match(script, /Microsoft\.NET\\Framework64\\v4\.0\.30319\\csc\.exe/);
  assert.match(script, /-notmatch 'version 4\\\.8\\\.'/, "pinned to the .NET Framework 4.8 compiler");
  assert.match(script, /'\/recurse:\*\.cs'/);
  assert.doesNotMatch(script, /Invoke-WebRequest|Invoke-RestMethod|curl|wget|nuget|https?:\/\//i, "nothing downloaded");
  for (const word of ["status", "set-batch", "wfvr"]) assert.ok(script.includes(`'${word}'`), word);
  assert.match(script, /quick_settings\\amd'/); assert.match(script, /gaming-mode\\quick_settings\\amd'/);
  // The setting is wired: the helper's source answers wfvr and the row reads it.
  const program = pluginFile("quick_settings/amd/Program.cs");
  assert.match(program, /"wfvr"/);
  assert.match(pluginFile("quick_settings/core_game_settings.py"), /\{"id": "wfvr", "section": "wfvr", "feature": "wfvr", "kind": "level", "values": \[0, 1, 2, 3\]\}/);
  // The ADLX binding and its licence are in the repository (nothing fetched from AMD).
  assert.ok(existsSync(join(plugin, "quick_settings/amd/ADLXCSharpBind.dll")) && existsSync(join(plugin, "quick_settings/amd/ADLXDepends/ADLXPINVOKE.cs")));
  assert.match(pluginFile("quick_settings/amd/LICENSES.txt"), /ADLX SDK license/);
});

const roslyn = (() => {
  try {
    const root = "/usr/lib/dotnet";
    const sdk = readdirSync(join(root, "sdk")).find((v) => existsSync(join(root, "sdk", v, "Roslyn/bincore/csc.dll")));
    const ref = readdirSync(join(root, "packs/Microsoft.NETCore.App.Ref")).map((v) => join(root, "packs/Microsoft.NETCore.App.Ref", v, "ref/net8.0")).find(existsSync);
    return sdk && ref ? { csc: join(root, "sdk", sdk, "Roslyn/bincore/csc.dll"), ref } : null;
  } catch { return null; }
})();
test("AMD helper: its sources compile as C# 5 (the in-box compiler's language), checked here with Roslyn", { skip: !roslyn && "no .NET SDK here" }, () => {
  const refs = readdirSync(roslyn.ref).filter((f) => f.endsWith(".dll")).map((f) => `-r:${join(roslyn.ref, f)}`);
  const out = join(plugin, "..", "..", ".tmp-adlx-check.exe");
  try {
    execFileSync("dotnet", [roslyn.csc, "-nologo", "-noconfig", "-nostdlib", "-langversion:5", "-nowarn:1701,1702,0168,0219,0414,0649,0169,0067", `-out:${out}`, "-recurse:*.cs", ...refs], { cwd: join(plugin, "quick_settings/amd"), stdio: "pipe" });
  } finally { try { execFileSync("rm", ["-f", out]); } catch { /* none */ } }
});

// ---------- 5. Living-room timings ----------

test("living timings: the agent's records read safely, and one tour line against the baseline", () => {
  const records = living.parseLivingTimings({ records: [
    { kind: "boot", at: "2026-12-14T20:00:00+00:00", windowsStartToFrameMs: 28_500, frameToBigPictureMs: 12_500, outcome: "big-picture", windowsUi: ["desktop"] },
    { kind: "wake", at: "2026-12-14T21:00:00+00:00", resumeToGameMs: 9_400, outcome: "game-front", windowsUi: [] },
    { kind: "evil", at: "x" }, { kind: "wake", at: 5 },
  ] });
  assert.equal(records.length, 2);
  const line = living.livingLine(records, 13_900);
  assert.equal(line, "Living room: cold boot: Windows to frame 28.5 s, frame to Home 13.9 s (baseline 14.4 s, within), Windows to Home 42.4 s; Windows UI: desktop | wake: resume to game 9.4 s (no target); Windows UI: none");
  assert.ok(line.length <= 200);
  assert.match(living.livingLine(records, 15_000), /\(baseline 14\.4 s, over\)/);
  // 3.5.8 (item 6): what to do, not "no record".
  assert.equal(living.livingLine([]), "Living room: cold boot: none recorded (turn the PC off and on, then run the tour) | wake: none recorded (sleep the PC during a game, wake it, then run the tour)");
  assert.match(living.livingLine(living.parseLivingTimings({ records: [{ kind: "wake", at: "t", outcome: "game-closed", windowsUi: ["<script>"] }] })), /wake: game-closed \(no target\); Windows UI: none/, "labels are only plain words");
  assert.equal(living.parseLivingTimings({ records: [{ kind: "boot", at: "t", windowsStartToFrameMs: -5, windowsUi: [] }] })[0].windowsStartToFrameMs, undefined);
});

test("living timings: the tour records the line on its own page after the baseline; the relay matches the agent's route", () => {
  const tour = source("coreUiTour.ts");
  assert.match(tour, /await h\.record\(LIVING_TOUR_KEY, LIVING_TOUR_TITLE, null, false, living\);/);
  assert.ok(tour.indexOf("await h.record(LIVING_TOUR_KEY") > tour.indexOf("await h.record(BASELINE_KEY, BASELINE_TITLE"));
  assert.match(source("CoreUiTourPanel.tsx"), /livingTimings: \(\) => call<\[\], unknown>\("core_living_timings"\)/);
  assert.match(pluginFile("main.py"), /async def core_living_timings\(self\):\r?\n\s+return await asyncio\.to_thread\(self\._agent_local, "GET", "\/core\/living\/timings", timeout=4, maximum=32768\)/);
  assert.match(repo("Source/GamingModeAgent/GamingMode.Services/MarkIIIHost.LivingRoom.cs"), /app\.MapGet\("\/core\/living\/timings"/);
  assert.ok(readFileSync(join(plugin, "main.py")).equals(readFileSync(join(repoRoot, "Source/Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"))));
});
