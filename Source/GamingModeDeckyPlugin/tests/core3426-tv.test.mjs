// Eternal Core 3.4.26 (QUEUE-3.4.15 AN10, Vonn 8 Dec 23:20: the alert route reported success and the C9's OLED Light did
// not move): the agent reads every TV picture write back and tries the next route when nothing moved; Quick Access > Core >
// Health offers "Test TV brightness", which steps the brightness through each route and says which one works.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const tv = loadTs("coreQuickTv.ts", {}, new Map());

test("AN10: the brightness test's reply is parsed; unknown routes are dropped", () => {
  const report = tv.parseTvBrightnessTest({ ok: true, outcome: "Done", level: 64, readKey: "backlight", working: "alert-press", brightnessPath: "tv",
    routes: [{ route: "direct", moved: false }, { route: "alert-close", moved: false }, { route: "alert-press", moved: true, restored: true }, { route: "ddc", moved: true }] });
  assert.equal(report.working, "alert-press");
  assert.equal(report.level, 64);
  assert.equal(report.routes.length, 3);
  assert.equal(report.routes[2].restored, true);
  assert.equal(tv.parseTvBrightnessTest({ ok: true, working: "evil", routes: "x" }).working, null);
  assert.equal(tv.parseTvBrightnessTest({ routes: [] }), null);
});

test("AN10: the line Health shows names the working route, the SDR fallback, or a TV that did not answer", () => {
  const ok = tv.tvBrightnessTestLine({ ok: true, level: 50, working: "alert-press", brightnessPath: "tv", routes: [] }, "en");
  assert.deepEqual({ ...ok }, { text: "TV brightness works through a TV notice with OK.", problem: false });
  const sdr = tv.tvBrightnessTestLine({ ok: true, level: 50, working: null, brightnessPath: "windows-sdr", routes: [] }, "en");
  assert.equal(sdr.problem, true);
  assert.match(sdr.text, /Windows SDR brightness/);
  assert.equal(tv.tvBrightnessTestLine({ ok: true, level: 50, working: null, brightnessPath: null, routes: [] }, "en").text, "Nothing changed the TV's brightness.");
  assert.equal(tv.tvBrightnessTestLine(null, "en").text, "The TV isn't answering.");
  assert.equal(tv.tvBrightnessTestLanguages.length, 12);
  for (const language of tv.tvBrightnessTestLanguages) {
    const words = tv.tvBrightnessTestCopy(language);
    assert.ok(words.test && words.testing && words.none && words.noneSdr, language);
    assert.ok(words.works.includes("{route}"), language);
    for (const route of ["direct", "alert-close", "alert-press"]) assert.ok(words.routes[route], `${language} ${route}`);
    assert.doesNotMatch(JSON.stringify(words), /Playhub|Decky|luna|ssap/i, `${language}: no plumbing`);
  }
  assert.equal(tv.tvBrightnessTestCopy("ua").test, tv.tvBrightnessTestCopy("uk").test);
});

test("AN10: offered while the TV is paired and not held", () => {
  assert.equal(tv.tvBrightnessTestable({ rows: [{ id: "tv", state: "reachable" }] }), true);
  assert.equal(tv.tvBrightnessTestable({ rows: [{ id: "tv", state: "unreachable" }] }), true);
  for (const state of ["off", "not-paired", "stream-mode"]) assert.equal(tv.tvBrightnessTestable({ rows: [{ id: "tv", state }] }), false, state);
  assert.equal(tv.tvBrightnessTestable({ rows: [] }), false);
  assert.equal(tv.tvBrightnessTestable(null), false);
});

test("AN10: Health calls the relay; the relay only asks the agent and waits long enough", () => {
  const health = readFileSync(join(here, "..", "src", "HealthSection.tsx"), "utf8");
  assert.match(health, /call<\[\], unknown>\("core_tv_brightness_test"\)/);
  assert.match(health, /tvBrightnessTestable\(answer\) &&/);
  const main = readFileSync(join(here, "..", "main.py"), "utf8");
  const relay = main.slice(main.indexOf("async def core_tv_brightness_test("), main.indexOf("async def core_windows_updates("));
  assert.match(relay, /"POST", "\/core\/tv\/brightness-test", timeout=60/);
  assert.doesNotMatch(relay, /pairing|client[-_]key|dpapi|open\(/i);
  assert.match(main, /"\/core\/tv\/picture", body, timeout=15/, "a write may try three routes on its first run");
});
