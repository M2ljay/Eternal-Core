// Core 3.5.7 (docs/eternal/REBRAND.md, "Phase 2, layer 6: storage keys"): Core's own plugin keys move from playhub.* to
// core.* with a copy-only migration. The Playhub key is read once, copied to Core's key and kept (a rollback to 3.5.6
// still finds its own); Core's key wins once it exists; nothing is ever removed.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
function load(file, scope = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports, ...scope });
  return exports;
}
const memory = (entries = []) => {
  const items = new Map(entries);
  const removed = [];
  return { items, removed, getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: (key) => { removed.push(key); items.delete(key); } };
};

test("shortcut order: the Playhub key is copied to Core's and kept", () => {
  const api = load("shortcutOrder.ts");
  assert.equal(api.SHORTCUT_ORDER_STORAGE_KEY, "core.dashboard.shortcut-order.v1");
  const storage = memory([["playhub.dashboard.shortcut-order.v1", '["b","a"]']]);
  assert.deepEqual([...api.readShortcutOrder(storage)], ["b", "a"]);
  assert.equal(storage.items.get("core.dashboard.shortcut-order.v1"), '["b","a"]');
  assert.equal(storage.items.get("playhub.dashboard.shortcut-order.v1"), '["b","a"]');
  assert.deepEqual(storage.removed, []);
});

test("shortcut order: Core's key wins once it exists; writes go to Core's key only", () => {
  const api = load("shortcutOrder.ts");
  const storage = memory([["playhub.dashboard.shortcut-order.v1", '["old"]'], ["core.dashboard.shortcut-order.v1", '["new"]']]);
  assert.deepEqual([...api.readShortcutOrder(storage)], ["new"]);
  assert.equal(storage.items.get("playhub.dashboard.shortcut-order.v1"), '["old"]');
});

test("onboarding: a finished guide stays finished across the key move", () => {
  const api = load("onboardingState.ts");
  assert.equal(api.ONBOARDING_STORAGE_KEY, "core.onboarding.2.0.0.v1");
  assert.equal(api.LEGACY_ONBOARDING_STORAGE_KEY, "playhub.onboarding.2.0.0.v1");
  const done = '{"step":"done","paused":false,"completed":true}';
  const storage = memory([["playhub.onboarding.2.0.0.v1", done]]);
  assert.equal(api.readOnboardingStorage(storage), done);
  assert.equal(api.readOnboardingState(api.readOnboardingStorage(storage)).completed, true);
  assert.equal(storage.items.get("core.onboarding.2.0.0.v1"), done);
  assert.equal(storage.items.get("playhub.onboarding.2.0.0.v1"), done);
  assert.equal(api.readOnboardingStorage(null), null);
  assert.equal(api.readOnboardingStorage(memory()), null, "a new console starts the guide");
});

test("onboarding: storage that refuses writes still answers from the old key", () => {
  const api = load("onboardingState.ts");
  const storage = { getItem: (key) => key === "playhub.onboarding.2.0.0.v1" ? "{\"completed\":true}" : null, setItem() { throw Error("quota"); } };
  assert.equal(api.readOnboardingStorage(storage), "{\"completed\":true}");
});

test("onboarding runtime reads through the migration", () => {
  const runtime = source("onboardingRuntime.ts");
  assert.match(runtime, /readOnboardingState\(readOnboardingStorage\(storage\)\)/);
  assert.doesNotMatch(runtime, /getItem\(ONBOARDING_STORAGE_KEY\)/);
});

test("controller profiles: each slot's Playhub profile is copied once", () => {
  const api = load("controllerProfiles.ts");
  const profile = api.defaultControllerProfile();
  profile.leftDeadzone = 0.2;
  const raw = JSON.stringify(profile);
  const storage = memory([["playhub.controller.profile.v1.2", raw]]);
  const loaded = api.loadControllerProfile(storage, 2);
  assert.equal(loaded.status, "saved");
  assert.equal(loaded.profile.leftDeadzone, 0.2);
  assert.equal(storage.items.get("core.controller.profile.v1.2"), raw);
  assert.equal(storage.items.get("playhub.controller.profile.v1.2"), raw);
  assert.equal(api.loadControllerProfile(storage, 1).status, "empty");
  profile.leftDeadzone = 0.3;
  assert.equal(api.saveControllerProfile(storage, 2, profile), "saved");
  assert.equal(JSON.parse(storage.items.get("core.controller.profile.v1.2")).leftDeadzone, 0.3);
  assert.equal(storage.items.get("playhub.controller.profile.v1.2"), raw, "the old key is left as it was");
  assert.equal(api.loadControllerProfile(storage, 2).profile.leftDeadzone, 0.3);
});

test("Quick Access visibility: Core's key, the Playhub key read as a fallback and watched", () => {
  const qam = source("qam.ts");
  assert.match(qam, /const STORAGE = "core\.qam\.visible\.v1";/);
  assert.match(qam, /const LEGACY_STORAGE = "playhub\.qam\.visible\.v1";/);
  assert.match(qam, /event\.key === LEGACY_STORAGE/);
});

test("no moved key is removed anywhere (copy-only)", () => {
  for (const file of ["shortcutOrder.ts", "onboardingState.ts", "onboardingRuntime.ts", "controllerProfiles.ts", "qam.ts"]) {
    assert.doesNotMatch(source(file), /removeItem\(/, file);
  }
});
