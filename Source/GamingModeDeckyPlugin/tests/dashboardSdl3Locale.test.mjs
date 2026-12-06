// 3.4.17 (G8): the SDL3 app option moved with Apps from the Dashboard to Home's Apps tab (coreApps.tsx); its words to
// coreTasksLocale.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

const locale = loadTs("coreTasksLocale.ts", {}, new Map());
const apps = readFileSync(new URL("../src/coreApps.tsx", import.meta.url), "utf8");
test("SDL3 app option label and description are usable UTF8 in every supported locale", () => {
  for (const language of ["en", "it", "es", "fr", "de", "pt", "uk", "zh", "ja", "ko", "hi", "ru"]) {
    const copy = locale.TASKS_COPY[language];
    assert.ok(copy.sdl3.trim().length > 4, language);
    assert.ok(copy.sdl3Description.length > 20, language);
    assert.match(copy.sdl3Description, /SDL3/, language);
    assert.doesNotMatch(copy.sdl3 + copy.sdl3Description, /�|Ã|Â|Ð|Ñ/, language);
  }
});
test("actual ToggleField uses the selected locale's description with the English fallback", () => {
  assert.match(apps, /<ToggleField label=\{copy\.sdl3\} description=\{copy\.sdl3Description\}/);
  assert.equal(locale.tasksCopy("klingon").sdl3Description, "Launch this game with native SDL3 controller detection.");
  assert.equal(locale.tasksCopy("italian").sdl3, "Controller nativo SDL3");
});
