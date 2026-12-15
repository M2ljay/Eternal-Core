import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.8 (docs/eternal/QUICK-SETTINGS.md): Quick Access > Core's performance overlay levels through Steam's
// own performance monitor (coreQuickOverlay.ts), the relays to the agent's /core/quick endpoints (main.py) and the
// endpoints themselves (agent MarkIIIHost.Quick.cs).
const root = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const agent = file => readFileSync(new URL(`../../GamingModeAgent/GamingMode.Services/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const overlay = loadTs("coreQuickOverlay.ts");

function steam(start = { corner: 0, detail: 1, overlay: false }) {
  const values = { overlay_fps_counter_corner: start.corner, overlay_fps_counter_detail_level: start.detail, enable_overlay: start.overlay };
  const listeners = [];
  return {
    values, listeners,
    host: {
      settingsStore: { GetClientSetting: key => [values[key], async value => { values[key] = value; listeners.forEach(listener => listener()); }] },
      SteamClient: { Settings: { RegisterForSettingsArrayChanges: listener => { listeners.push(listener); return { unregister() {} }; } } },
      localStorage: { getItem: () => null, setItem() {} },
    },
  };
}

test("Q1. Overlay levels map onto Steam's performance monitor and back", () => {
  assert.deepEqual([...overlay.OVERLAY_LEVELS], ["off", "fps", "compact", "full"]);
  assert.deepEqual(overlay.monitorFor("off"), { enabled: false });
  assert.deepEqual(overlay.monitorFor("fps"), { enabled: true, detail: 1 });
  assert.deepEqual(overlay.monitorFor("compact"), { enabled: true, detail: 3 });
  assert.deepEqual(overlay.monitorFor("full"), { enabled: true, detail: 4 });
  assert.equal(overlay.overlayLevelOf({ corner: 0, detail: 4 }), "off");
  assert.equal(overlay.overlayLevelOf({ corner: 1, detail: 1 }), "fps");
  assert.equal(overlay.overlayLevelOf({ corner: 1, detail: 2 }), "compact");
  assert.equal(overlay.overlayLevelOf({ corner: 3, detail: 3 }), "compact");
  assert.equal(overlay.overlayLevelOf({ corner: 1, detail: 4 }), "full");
  assert.equal(overlay.overlayLevelOf(null), null);
  assert.ok(overlay.isOverlayLevel("full") && !overlay.isOverlayLevel("huge"));
});

test("Q2. Applying a level switches Steam's monitor (overlay on, detail, corner) and reads it back", async () => {
  // 3.5.3: Steam's monitor is the "Drawn by: Steam" path (applySteamOverlayLevel); the default drawer is Core's own
  // overlay (tests/core3503-perf.test.mjs).
  const fake = steam();
  assert.equal(await overlay.applySteamOverlayLevel("compact", fake.host), true);
  assert.equal(fake.values.enable_overlay, true);
  assert.equal(fake.values.overlay_fps_counter_detail_level, 3);
  assert.notEqual(fake.values.overlay_fps_counter_corner, 0);
  assert.equal(overlay.readSteamOverlayLevel(fake.host), "compact");
  assert.equal(await overlay.applySteamOverlayLevel("off", fake.host), true);
  assert.equal(fake.values.overlay_fps_counter_corner, 0);
  assert.equal(await overlay.applySteamOverlayLevel("full", fake.host), true);
  assert.equal(overlay.readSteamOverlayLevel(fake.host), "full");
  assert.equal(await overlay.applySteamOverlayLevel("full", {}), false, "no monitor in this Steam: false, never a throw");
  assert.equal(await overlay.applySteamOverlayLevel("huge", fake.host), false);
  const broken = { settingsStore: { GetClientSetting: () => { throw new Error("gone"); } } };
  assert.equal(await overlay.applySteamOverlayLevel("fps", broken), false);
});

test("Q3. A level changed in Steam's own settings is reported once", async () => {
  const fake = steam({ corner: 1, detail: 1, overlay: true });
  const seen = [];
  const stop = overlay.watchOverlayLevel(level => seen.push(level), fake.host);
  await fake.host.settingsStore.GetClientSetting("overlay_fps_counter_detail_level")[1](4);
  await new Promise(resolve => setTimeout(resolve, 5));
  await fake.host.settingsStore.GetClientSetting("overlay_fps_counter_detail_level")[1](4);
  await new Promise(resolve => setTimeout(resolve, 5));
  stop();
  assert.deepEqual(seen, ["full"]);
  assert.equal(typeof overlay.watchOverlayLevel(() => {}, {}), "function");
});

test("Q4. The relays reach the agent's /core/quick endpoints and check what they send", () => {
  const main = root("main.py");
  assert.match(main, /async def core_quick\(self\):\n\s+answer = await asyncio\.to_thread\(self\._agent_local, "GET", "\/core\/quick"/);
  assert.match(main, /async def core_quick_set\(self, hdr=None, overlay=None\):/);
  assert.match(main, /if overlay not in \("off", "fps", "compact", "full"\):/);
  assert.match(main, /self\._agent_local_json, "\/core\/quick", body/);
  assert.match(main, /async def core_quick_game\(self, request=None\):/);
  assert.match(main, /set\(request\) - \{"appId", "enabled", "frameLimit", "antiLag", "lossless", "hdr"\}/);
  assert.match(main, /not 30 <= limit <= 300/);
  assert.match(main, /self\._agent_local_json, "\/core\/quick\/game", body/);
  // The plugin's own per-game profiles: Radeon through AMD's ADLX helper (Chill as the frame limit), Lossless Scaling.
  assert.match(main, /_runtime\._get_amd_status_sync\(\)/);
  assert.match(main, /_runtime\._find_lossless\(\)/);
  assert.match(main, /amd_settings\["chill_min"\] = limit/);
  assert.match(main, /self\._save_lossless_profile_sync\(/);
});

test("Q5. The agent's endpoints: local only, the one answer shape, HDR through Windows' own display API", () => {
  const host = agent("MarkIIIHost.Quick.cs"), policy = agent("QuickSettings.cs"), displays = agent("ConsoleGuards.Windows.cs"), mark = agent("MarkIIIHost.cs");
  for (const route of ['MapGet("/core/quick"', 'MapPost("/core/quick"', 'MapPost("/core/quick/game"']) assert.ok(host.includes(route), route);
  assert.equal((host.match(/if \(!Local\(context\)\) return Results\.StatusCode\(403\);/g) ?? []).length, 2);
  assert.match(host, /MapGet\("\/core\/quick", \(Func<HttpContext, IResult>\)\(context => Local\(context\)/);
  assert.match(policy, /hdr = new \{ supported = hdrSupported, on = hdrSupported && hdrOn \}/);
  assert.match(policy, /overlay = new \{ supported = true, levels = OverlayLevels, level = state\.Overlay, corners = OverlayCorners, corner = state\.OverlayCorner/);
  // 3.5.3 (Living room): the same four answers, now beside display, audio and volume (tests/core3503-living.test.mjs).
  assert.match(policy, /frameLimit = false, antiLag = false, lossless = false, hdr = appId != 0 && hdrSupported,/);
  assert.match(displays, /DeviceInfoGetAdvancedColorInfo2 = 15, DeviceInfoSetHdrState = 16/);
  assert.match(displays, /internal static bool SetPrimaryHdr\(bool enable\)/);
  assert.match(mark, /MapQuick\(app\);/);
  assert.match(mark, /try \{ CheckQuick\(\); \}/);
  assert.doesNotMatch(host + policy, /Process\.Start|runas|Verb\s*=/, "nothing elevated, nothing started");
});

test('3.4.8: choosing an overlay level applies it to Steam\'s performance monitor after the agent answers', () => {
  const api = readFileSync(new URL("../src/api.ts", import.meta.url), "utf8");
  // 3.5.3: the drawer the user chose (Core's overlay by default, or Steam's monitor) is synced to the agent's answer.
  // 3.5.5 (item 3): applyOverlayLevel too (chooseOverlayLevel's fallback); the choice flag gates the sync.
  assert.match(api, /import \{ applyOverlayLevel, syncOverlay \} from "\.\/coreQuickOverlay"/);
  assert.match(api, /if \(choice && answer\?\.overlay\) void syncOverlay\(answer\.overlay\)/);
  // 3.5.6: the strip's position and surface are overlay choices too.
  assert.match(api, /const choice = !!\(change\.overlay \|\| change\.overlayCorner \|\| change\.overlaySource \|\| change\.overlayAlign \|\| change\.overlaySurface\);/);
});
