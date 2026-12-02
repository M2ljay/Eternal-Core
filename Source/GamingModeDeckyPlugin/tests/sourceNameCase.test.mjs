import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";

// Windows resolves imports case-insensitively: two src files whose names differ only by
// letter case (coreUiTour.ts and CoreUiTour.tsx) break tsc on the release build only.
test("no two src files share a name that differs only by letter case", () => {
  const seen = new Map();
  for (const name of readdirSync(new URL("../src/", import.meta.url))) {
    const key = name.replace(/\.[^.]+$/, "").toLowerCase();
    assert.ok(!seen.has(key), `${name} clashes with ${seen.get(key)} on Windows`);
    seen.set(key, name);
  }
});
