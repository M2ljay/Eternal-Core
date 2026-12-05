import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.6 (docs/eternal/QUEUE-3.4.6.md items 10, 18, 23): Core's own weather (coreWeatherLocale.ts,
// CoreWeatherSettings.tsx, quick_settings/core_weather.py, the top bar and screensaver in main.py) and the Windows
// updates sentences for a pending restart and an outdated helper (windowsUpdates.ts).
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const root = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const weather = loadTs("coreWeatherLocale.ts");
const wu = loadTs("windowsUpdates.ts");
const LANGUAGES = ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"];

test("W1. Weather words in 12 languages, the same keys, no plumbing in what the TV shows", () => {
  assert.deepEqual([...weather.weatherLanguages].sort(), [...LANGUAGES].sort());
  const keys = Object.keys(weather.weatherCopy("en")).sort();
  for (const language of LANGUAGES) {
    const text = weather.weatherCopy(language);
    assert.deepEqual(Object.keys(text).sort(), keys, language);
    for (const [key, value] of Object.entries(text)) {
      assert.ok(typeof value === "string" && value.trim(), `${language}.${key}`);
      assert.doesNotMatch(value, /open-?meteo|plugin|decky|playhub|json|api\b|http/i, `${language}.${key}`);
      assert.doesNotMatch(value, /\bsir\b/i, `${language}.${key}`);
    }
    assert.match(text.now, /\{place\}/); assert.match(text.chosen, /\{place\}/);
  }
  assert.equal(weather.weatherCopy("en-US").title, "Weather");
  assert.equal(weather.weatherCopy("xx").title, "Weather");
  assert.equal(weather.weatherCopy("it").title, "Meteo");
});

test("W2. Places read the way a person reads them", () => {
  assert.equal(weather.placeLabel({ name: "Brooklyn", region: "New York", country: "United States", latitude: 40.65, longitude: -73.95 }), "Brooklyn, New York, United States");
  assert.equal(weather.placeLabel({ name: "Singapore", region: "Singapore", country: "Singapore", latitude: 1.3, longitude: 103.8 }), "Singapore");
  assert.equal(weather.placeLabel(null), "");
  assert.equal(weather.fill("{place} · {temp}", { place: "Milan", temp: "12°C" }), "Milan · 12°C");
});

test("W3. The setting: Dashboard > Settings > Look, keyboard search, °F/°C, one plain sentence with Try again", () => {
  const settings = source("CoreWeatherSettings.tsx");
  for (const callable of ["core_weather_state", "core_weather_search", "core_weather_save"]) assert.match(settings, new RegExp(`"${callable}"`));
  assert.match(settings, /<TextField[^>]*label=\{text\.find\}/);
  assert.match(settings, /data: "fahrenheit"/); assert.match(settings, /data: "celsius"/);
  assert.match(settings, /problem === "offline"[\s\S]*text\.tryAgain/);
  const center = source("ControlCenter.tsx");
  const look = center.slice(center.indexOf("look: <>"), center.indexOf("system: <>"));
  assert.match(look, /<CoreWeatherSettings locale=\{locale\} \/>/);
  const main = root("main.py");
  for (const name of ["core_weather_state", "core_weather_search", "core_weather_save"]) assert.match(main, new RegExp(`async def ${name}\\(`));
});

test("W4. The top bar and the screensaver take Core's weather once it has a place", () => {
  const main = root("main.py");
  assert.match(main, /"coreWeather": bool\(weather and weather\[0\]\)/);
  assert.match(main, /if \(config\.coreWeather\) \{\n    const w = config\.weather;/);
  // Before Core has a place, the Weather plugin's reading as before.
  assert.ok(main.indexOf("if (config.coreWeather)") < main.indexOf("const state = window.__deckyWeatherTopbarState;"));
  assert.match(main, /owns, reading = self\._core_weather_topbar\(\)\n        if owns:\n            state = dict\(state, weatherIcon=/);
  assert.match(main, /await asyncio\.to_thread\(self\._core_weather\(\)\.refresh\)/);
  // The Weather plugin's folder is put away once Core's weather has its place (the agent's FoldedPluginRetirement).
  const retire = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/PluginRetirement.cs", import.meta.url), "utf8");
  assert.match(retire, /new Folded\("core-weather", "weather", "Weather", "Core Weather", "\.core-weather-migration\.json"\)/);
  assert.match(root("quick_settings/core_weather.py"), /MARKER_NAME = "\.core-weather-migration\.json"/);
});

test("U1. Windows updates: a pending restart and an outdated helper have their own plain sentence, without Try again", () => {
  for (const language of LANGUAGES) {
    const pending = wu.errorLine("restart-pending", language), outdated = wu.errorLine("helper-outdated", language);
    assert.notEqual(pending, wu.errorLine("failed", language), language);
    assert.notEqual(outdated, wu.errorLine("failed", language), language);
    assert.equal(outdated, wu.windowsUpdatesCopy(language).limited, `${language}: the one sanctioned desktop step, not a second one`);
    assert.doesNotMatch(pending + outdated, /\bsir\b|PowerShell|schtasks|status\.json/i, language);
  }
  const state = { items: [], checkError: undefined, job: { stage: "failed", progress: 0, error: "restart-pending" } };
  assert.equal(wu.statusLine(state, "en").retry, false);
  assert.equal(wu.statusLine({ ...state, job: { ...state.job, error: "helper-outdated" } }, "en").retry, false);
  assert.equal(wu.statusLine({ ...state, job: { ...state.job, error: "offline" } }, "en").retry, true);
});
