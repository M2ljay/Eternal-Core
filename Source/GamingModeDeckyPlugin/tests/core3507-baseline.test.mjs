// Core 3.5.7 (Mark V milestone 1, the baseline): the three measures the tour's Baseline page named "n/a" until now,
// power-on to the boot frame, the full update's size and days clean after a Steam update, read by the backend
// (core_baseline_facts, quick_settings/core_baseline.py; tests/test_core_baseline.py) and written on the same line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m1 = loadTs("core3502M1.ts", {}, cache);
const measured = { bootToHomeMs: 14_400, handOffMs: 12_500, homeMs: 208, qamMs: 1, longTasks: 39, longTaskMs: 1200 };

test("the line carries all three measures, with nothing left n/a, within 200 characters", () => {
  const line = m1.baselineLine({ ...measured, powerOnMs: 23_140, updateBytes: 552 * 1048576, daysClean: 3 });
  assert.equal(line, "Baseline: boot to Home 14.4 s (hand-off 12.5 s) | Home 208 ms | Quick Access 1 ms | Library 39 long tasks (1200 ms) | power-on 23.1 s | update 552 MB | 3 days clean");
  assert.ok(line.length <= 200);
  assert.match(m1.baselineLine({ ...measured, daysClean: 1 }), /\| 1 day clean \| n\/a: power-on to boot frame, update size$/);
});

test("a measure the backend could not read says why; one never asked stays n/a", () => {
  const line = m1.baselineLine({ ...measured, powerOnWhy: "fast startup", updateWhy: "no installer", daysWhy: "no Steam check" });
  // 3.5.8 (item 6): the line says what to do for a cold start.
  assert.match(line, /power-on: fast startup, not a cold start \(turn the PC off and on, then run the tour, or choose Restart\) \| update: no installer \| clean: no Steam check$/);
  assert.doesNotMatch(line, /n\/a:/);
  assert.ok(line.length <= 300);
  assert.match(m1.baselineLine(measured), /\| n\/a: power-on to boot frame, update size, days clean after a Steam update$/);
});

test("the backend's answer becomes fields; anything malformed is left out", () => {
  assert.deepEqual({ ...m1.baselineFromFacts({ powerOn: { ms: 23140, firmwareMs: 9000 }, update: { bytes: 5, source: "installed" }, daysClean: { days: 3.9, steamVersion: "1765" } }) },
    { powerOnMs: 23140, updateBytes: 5, daysClean: 3 });
  assert.deepEqual({ ...m1.baselineFromFacts({ powerOn: { why: "no firmware time" }, update: { why: "<script>" }, daysClean: { days: -1 } }) }, { powerOnWhy: "no firmware time" });
  assert.deepEqual({ ...m1.baselineFromFacts(undefined) }, {});
  assert.deepEqual({ ...m1.baselineFromFacts({ powerOn: { ms: Infinity } }) }, {});
});

test("the tour asks the backend with the boot frame's time and never fails the page on it", () => {
  const tour = source("src/coreUiTour.ts");
  assert.match(tour, /baselineFacts\?: \(cueAt\?: number\) => Promise<unknown>;/);
  assert.match(tour, /Object\.assign\(out, baselineFromFacts\(await deps\.steam\.baselineFacts\(Number\.isFinite\(boot\?\.cueAt\) \? boot!\.cueAt : undefined\)\)\); \} catch/);
  assert.ok(tour.indexOf("baselineFromFacts(await") < tour.indexOf("const line = baselineLine(out);"));
  const panel = source("src/CoreUiTourPanel.tsx");
  assert.match(panel, /baselineFacts: cueAt => call<\[number \| null\], \{ facts\?: unknown \}>\("core_baseline_facts", cueAt \?\? null\)/);
  const main = source("main.py");
  assert.match(main, /async def core_baseline_facts\(self, cue_at=None\):/);
  assert.equal(main, source("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/main.py"), "the backend's shipped copy matches");
});
