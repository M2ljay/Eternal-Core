// Eternal Core 3.4.25 (QUEUE-3.4.15 AL1, agent.log 8 Dec: the C9 answered every TV brightness write "401 insufficient
// permissions"): the agent writes through the TV's settings service and, when the TV cannot be reached or refuses every
// path, hands the slider to Windows' SDR content brightness; the slider says which path it drives.
import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./coreTsLoader.mjs";

const cache = new Map();
const ac12 = loadTs("coreQamAc12.ts", {}, cache);
const tv = loadTs("coreQuickTv.ts", {}, cache);

test("AL1: the reply keeps the live brightness path and Windows' SDR level; older replies parse as before", () => {
  const sdr = tv.parseTvPicture({ ok: true, outcome: "Done", mode: null, oledLight: null, backlight: null, brightnessPath: "windows-sdr", sdrLevel: 41.6 });
  assert.equal(sdr.brightnessPath, "windows-sdr");
  assert.equal(sdr.sdrLevel, 42);
  const old = tv.parseTvPicture({ ok: true, mode: "game", oledLight: 80, backlight: null });
  assert.equal("brightnessPath" in old, false);
  assert.equal(tv.parseTvPicture({ ok: true, mode: null, oledLight: 1, backlight: null, brightnessPath: "ddc" }).brightnessPath, undefined);
});

test("AL1: the slider shows Windows' level and names the path it drives", () => {
  assert.equal(ac12.qamAc12Copy("en", "tv").tvBrightness, "TV brightness");
  assert.equal(ac12.qamAc12Copy("en", "windows-sdr").tvBrightness, "Windows SDR brightness");
  for (const language of ac12.qamAc12Languages) assert.ok(ac12.qamAc12Copy(language, "windows-sdr").tvBrightness, language);
  assert.equal(ac12.tvBrightnessLevel({ oledLight: null, backlight: null, brightnessPath: "windows-sdr", sdrLevel: 57 }), 57);
  assert.equal(ac12.currentTvBrightnessPath(), "windows-sdr");
  assert.equal(ac12.qamAc12Copy("de").tvBrightness, "Windows-SDR-Helligkeit");
  assert.equal(ac12.tvBrightnessLevel({ oledLight: 48, backlight: null, brightnessPath: "tv" }), 48);
  assert.equal(ac12.currentTvBrightnessPath(), "tv");
  assert.equal(ac12.qamAc12Copy("en").tvBrightness, "TV brightness");
  // A reply without a path (an older agent) leaves the label as it was.
  assert.equal(ac12.tvBrightnessLevel({ oledLight: 30, backlight: null }), 30);
  assert.equal(ac12.currentTvBrightnessPath(), "tv");
});
