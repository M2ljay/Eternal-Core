import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.5.3 (docs/eternal/CORE-UI.md "3.5.3 Core performance overlay"): Core draws its own performance overlay
// (the agent's HUD in Core's look). Quick Access's Off | FPS | Compact | Full drives it, Steam's monitor is held off while
// it is on (never both), "Drawn by: Steam" keeps the 3.4.8 path, the corner is a setting, Warp hides it, and the in-game
// pass records perfOverlay3503.
const src = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const agent = file => readFileSync(new URL(`../../GamingModeAgent/GamingMode.Services/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const perf = loadTs("core3503Perf.ts");
const cache = new Map();
const overlay = loadTs("coreQuickOverlay.ts", {}, cache);
const perfShared = loadTs("core3503Perf.ts", {}, cache);
const panel = loadTs("coreQuickPanel.ts");

function steam(start = { corner: 0, detail: 1, overlay: false }, stored = null) {
  const values = { overlay_fps_counter_corner: start.corner, overlay_fps_counter_detail_level: start.detail, enable_overlay: start.overlay };
  const saved = new Map(stored ? [["playhub.performance-monitor.source", stored]] : []);
  return {
    values, saved,
    host: {
      settingsStore: { GetClientSetting: key => [values[key], async value => { values[key] = value; }] },
      SteamClient: { Settings: { RegisterForSettingsArrayChanges: () => ({ unregister() {} }) } },
      localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    },
  };
}
function hud(start = { enabled: false, detail: 1, corner: 1 }) {
  const log = [];
  let state = { ...start, status: "Idle", hud: null };
  return {
    log, get state() { return state; },
    driver: {
      read: () => state,
      change: async options => { log.push(["change", options]); state = { ...state, ...options }; return true; },
      refresh: async () => { log.push(["refresh"]); },
      holdSteam: async () => { log.push(["hold"]); },
      releaseSteam: async () => { log.push(["release"]); },
    },
  };
}

test("P1. levels, corners and HUD options", () => {
  assert.deepEqual([...perf.OVERLAY_CORNERS], ["top-left", "top-right", "bottom-left", "bottom-right"]);
  assert.deepEqual([...perf.OVERLAY_SOURCES], ["core", "steam"]);
  assert.deepEqual(perf.OVERLAY_CORNERS.map(perf.cornerNumber), [1, 3, 4, 6]);
  for (const corner of perf.OVERLAY_CORNERS) assert.equal(perf.cornerOf(perf.cornerNumber(corner)), corner);
  assert.equal(perf.cornerOf(2), "top-left"); assert.equal(perf.cornerOf(5), "bottom-left"); assert.equal(perf.cornerOf("x"), "top-left");
  assert.deepEqual(["off", "fps", "compact", "full"].map(perf.detailFor), [null, 1, 3, 4]);
  assert.deepEqual(perf.hudOptionsFor("compact", "bottom-right"), { enabled: true, detail: 3, corner: 6 });
  assert.deepEqual(perf.hudOptionsFor("off", "top-right"), { enabled: false, corner: 3 });
  assert.equal(perf.levelOfHud({ enabled: true, detail: 2 }), "compact");
  assert.equal(perf.levelOfHud({ enabled: false, detail: 4 }), "off");
  assert.equal(perf.levelOfHud(null), null);
  assert.equal(perf.hudMatches({ enabled: true, detail: 4, corner: 1 }, "full", "top-left"), true);
  assert.equal(perf.hudMatches({ enabled: true, detail: 4, corner: 1 }, "full", "top-right"), false);
  assert.equal(perf.hudMatches({ enabled: false, detail: 4, corner: 6 }, "off", "top-left"), true);
});

test("P2. the agent's answer carries corner and source; an older agent's answer gets Core's defaults", () => {
  const answer = panel.parseCoreQuick({ overlay: { supported: true, levels: ["off", "fps", "compact", "full"], level: "full", corners: perf.OVERLAY_CORNERS, corner: "bottom-left", sources: ["core", "steam"], source: "steam" } });
  assert.equal(answer.overlay.corner, "bottom-left"); assert.equal(answer.overlay.source, "steam");
  assert.deepEqual(answer.overlay.corners, ["top-left", "top-right", "bottom-left", "bottom-right"]); assert.deepEqual(answer.overlay.sources, ["core", "steam"]);
  const old = panel.parseCoreQuick({ overlay: { supported: true, levels: ["off", "fps", "compact", "full"], level: "fps" } });
  assert.equal(old.overlay.corner, "top-left"); assert.equal(old.overlay.source, "core"); assert.deepEqual(old.overlay.corners, []);
  const bad = panel.parseCoreQuick({ overlay: { supported: true, levels: ["off", "fps"], level: "fps", corner: "middle", source: "amd" } });
  assert.equal(bad.overlay.corner, "top-left"); assert.equal(bad.overlay.source, "core");
});

test("P3. Core's overlay is the default drawer: Steam's monitor held off, the HUD set to the level and corner", async () => {
  const fake = steam({ corner: 2, detail: 4, overlay: true });
  const h = hud();
  const unregister = perfShared.setCoreOverlayDriver(h.driver);
  try {
    overlay.rememberOverlay({ source: "core", corner: "bottom-right" }, fake.host);
    assert.equal(fake.saved.get("playhub.performance-monitor.source"), "live", "mirrored for the runtime's start");
    assert.equal(await overlay.applyOverlayLevel("compact", fake.host), true);
    // 3.5.5 (item 3): the HUD's state is read fresh before the change.
    assert.deepEqual(h.log.map(entry => entry[0]), ["hold", "refresh", "change"]);
    assert.deepEqual(h.log[2][1], { enabled: true, detail: 3, corner: 6 });
    assert.equal(fake.values.overlay_fps_counter_corner, 0, "Steam's monitor is off while Core's overlay is on (never both)");
    assert.equal(overlay.readOverlayLevel(fake.host), "compact");
    h.log.length = 0;
    assert.equal(await overlay.applyOverlayLevel("compact", fake.host), true);
    assert.deepEqual(h.log.map(entry => entry[0]), ["hold", "refresh"], "already showing: no change sent");
    assert.equal(await overlay.applyOverlayLevel("off", fake.host), true);
    assert.equal(h.state.enabled, false);
    assert.equal(overlay.readOverlayLevel(fake.host), "off");
  } finally { unregister(); }
  assert.equal(await overlay.applyOverlayLevel("fps", fake.host), false, "no driver (HUD runtime not installed): false, never a throw");
});

test("P4. Drawn by Steam: Core's overlay off first, then Steam's monitor (the 3.4.8 path)", async () => {
  const fake = steam();
  const h = hud({ enabled: true, detail: 4, corner: 1 });
  const unregister = perfShared.setCoreOverlayDriver(h.driver);
  try {
    overlay.rememberOverlay({ source: "steam", corner: "top-left" }, fake.host);
    assert.equal(fake.saved.get("playhub.performance-monitor.source"), "steam");
    assert.equal(overlay.overlaySource(fake.host), "steam");
    assert.equal(await overlay.applyOverlayLevel("full", fake.host), true);
    assert.equal(h.state.enabled, false, "Core's overlay off");
    assert.deepEqual(h.log.map(entry => entry[0]), ["change", "release"]);
    assert.equal(fake.values.overlay_fps_counter_detail_level, 4);
    assert.equal(overlay.readOverlayLevel(fake.host), "full");
    assert.equal(overlay.readSteamOverlayLevel(fake.host), "full");
  } finally { unregister(); overlay.rememberOverlay({ source: "core", corner: "top-left" }, fake.host); }
});

test("P5. syncOverlay brings the drawer to the agent's answer and does nothing when it already matches", async () => {
  const fake = steam();
  const h = hud({ enabled: true, detail: 1, corner: 3 });
  const unregister = perfShared.setCoreOverlayDriver(h.driver);
  try {
    assert.equal(await overlay.syncOverlay({ level: "fps", source: "core", corner: "top-right" }, fake.host), true);
    assert.equal(h.log.length, 0);
    assert.equal(await overlay.syncOverlay({ level: "full", source: "core", corner: "top-left" }, fake.host), true);
    assert.deepEqual(h.log.at(-1), ["change", { enabled: true, detail: 4, corner: 1 }]);
    assert.equal(await overlay.syncOverlay({ level: "nope" }, fake.host), false);
  } finally { unregister(); }
});

test("P6. Warp, the words and the store key", () => {
  assert.equal(perf.warpShowing({ getElementById: id => id === "core-launch-screen" ? {} : null }), true);
  assert.equal(perf.warpShowing({ getElementById: () => null }), false);
  assert.equal(perf.warpShowing(undefined), false);
  assert.match(src("coreLaunchScreen.ts"), /export const LAUNCH_ROOT_ID = "core-launch-screen";/);
  assert.match(src("quickSettings/livePerformanceRuntime.ts"), /export const PERFORMANCE_SOURCE = "playhub\.performance-monitor\.source";/);
  assert.equal(perf.PERFORMANCE_SOURCE_KEY, "playhub.performance-monitor.source");
  assert.deepEqual(perf.perfLanguages.sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  assert.equal(perf.perfWords("it-IT").corner, "Angolo");
  assert.equal(perf.perfWords("xx").source, "Drawn by");
  assert.deepEqual(Object.values(perf.perfWords("en").corners), ["↖", "↗", "↙", "↘"]);
});

test("P7. the HUD runtime registers the driver and hides for Warp; Quick Access gets the two controls", () => {
  const rt = src("quickSettings/livePerformanceRuntime.ts");
  assert.match(rt, /suspended: \(\) => menuOpen\(\) \|\| warpShowing\(\),/);
  assert.match(rt, /getElementById\?\.\("core-launch-screen"\)/);
  assert.match(rt, /const CORE_OVERLAY_DRIVER = Symbol\.for\("core\.performanceOverlay\.driver\.v1"\);/);
  assert.equal(perf.CORE_OVERLAY_DRIVER_KEY, Symbol.for("core.performanceOverlay.driver.v1"), "the runtime and core3503Perf share one slot");
  assert.match(rt, /const unregister = publishCoreOverlayDriver\(\{/);
  assert.match(rt, /return \(\) => \{ unregister\(\); stopMenus\(\);/);
  const cc = src("ControlCenter.tsx");
  assert.match(cc, /data-core-quick="overlay-corner"/);
  assert.match(cc, /data-core-quick="overlay-source"/);
  assert.match(cc, /setCoreQuick\(\{ overlayCorner: corner \}\)/);
  assert.match(cc, /setCoreQuick\(\{ overlaySource: source \}\)/);
  const api = src("api.ts");
  // 3.5.5 (item 3): a read syncs only when no overlay choice was made or is in flight since it left.
  assert.match(api, /if \(answer\?\.overlay && overlayPollMaySync\(seen, overlayChoice, overlayChoiceBusy\)\) void syncOverlay\(answer\.overlay\)/);
});

test("P8. perfOverlay3503: the in-game pass records Core's overlay window, rect and sensors", () => {
  const up = perf.parseHud({ visible: true, level: "full", rect: [72, 72, 900, 612], sensors: ["fps", "frametime", "cpu", "gpu", "gpu-temp", "BAD SENSOR"], captureExcluded: true, stage: "Presented" });
  assert.deepEqual(up.sensors, ["fps", "frametime", "cpu", "gpu", "gpu-temp"]);
  const ok = perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "Ready", hud: up });
  assert.equal(ok.ok, true);
  assert.equal(ok.line, "perfOverlay3503: Core's overlay up at full; rect 72,72 900x612; sensors fps,frametime,cpu,gpu,gpu-temp; excluded from capture");
  assert.equal(perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "NoData", hud: { ...up, visible: false, stage: "Concealed" } }).ok, false);
  assert.match(perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "Ready", hud: { ...up, level: "fps" } }).line, /up at fps, asked full/);
  assert.equal(perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "AntiCheat", hud: null }).ok, true);
  assert.equal(perf.perfOverlay3503Verdict({ source: "steam", level: "full", applied: true, status: "steam", hud: null }).ok, true);
  assert.equal(perf.perfOverlay3503Verdict(undefined).ok, false);
  assert.equal(perf.parseHud(null), null);
  assert.equal(perf.parseHud({ rect: [1, 2, 3] }).rect, null);
  const rt = src("coreInGameRuntime.ts");
  assert.match(rt, /core3503 = \{ source, level: "full", applied, status: /);
  assert.match(rt, /hud: parseHud\(state\?\.hud\)/);
  const tour = src("coreUiTour.ts");
  assert.match(tour, /const core = perfOverlay3503Verdict\(seen\?\.core3503\);/);
  assert.match(tour, /failure: core\.ok \? null : core\.line\.slice\(0, 200\)/);
});

test("P9. the agent: Core's look, click-through window, anti-cheat rule, sensors, corner and source in /core/quick", () => {
  const look = agent("LivePerformanceCoreLook.cs");
  assert.match(look, /Panel = \(240, 11, 13, 18\);\s+\/\/ rgba\(11,13,18,0\.94\)/);
  assert.match(look, /Accent = \(255, 0xE0, 0x31, 0x4A\); \/\/ #E0314A/);
  assert.match(look, /Radius = 12, Border = 1/);
  const hudCs = agent("LivePerformanceHud.cs");
  assert.match(hudCs, /Native\.ExTransparent \| Native\.ExNoActivate \| Native\.ExToolWindow/);
  assert.match(hudCs, /AllowsTransparency = true/, "WPF transparency: a layered window");
  assert.match(hudCs, /SetWindowDisplayAffinity\(_hwnd, 0x11\)/, "excluded from capture where Windows allows");
  assert.match(hudCs, /LivePerformanceCoreLook\.Scale\(dpi, bounds\.Height\)/);
  const controller = agent("LivePerformanceController.cs");
  assert.match(controller, /if \(Blocked\(\)\) \{ _hasSource = false; _runtime\.Hide\(\); SetStatus\(AntiCheatStatus\); return; \}/);
  assert.match(controller, /if \(Blocked\(\)\) \{ final = AntiCheatStatus; break; \}/);
  // 3.5.5 (item 3): one probe, also read for the start's log line.
  assert.match(agent("AgentHost.cs"), /blocked: \(\) => antiCheat\.Engaged,[^\r\n]*\r?\n\s*frameAccess: frameAccessProbe\.Read\);/);
  assert.match(agent("AgentHost.cs"), /var frameAccessProbe = new FrameCounterAccessProbe\(\);/);
  const usage = agent("LivePerformanceSystemUsage.cs");
  assert.match(usage, /Processor Information\(_Total\)\\% Processor Performance/);
  assert.match(usage, /GpuTemperature\.ReadSensors\(\)/);
  const gpu = agent("GpuTemperature.cs");
  assert.match(gpu, /GfxClockSensor = 1, AsicPowerSensor = 23, HotspotSensor = 27/);
  assert.match(gpu, /nvmlDeviceGetPowerUsage/);
  const quick = agent("QuickSettings.cs");
  assert.match(quick, /OverlayCorners = \{ "top-left", "top-right", "bottom-left", "bottom-right" \}/);
  assert.match(quick, /OverlaySources = \{ "core", "steam" \}/);
  assert.match(quick, /corner = state\.OverlayCorner, sources = OverlaySources, source = state\.OverlaySource/);
  assert.doesNotMatch(hudCs + controller + usage, /CreateRemoteThread|SetWindowsHookEx|LoadLibrary\(/, "nothing is injected into a game");
});
