// Eternal Core 3.4.18 (QUEUE-3.4.15 V30/V31): Settings from the Steam menu over a game. The main-window handoff
// (controlledQamFocus.ts) handed the foreground back to the game on every close of the menu, including the close that
// comes with a menu item's navigation (Settings, Media, Downloads, Store, Core's links), so the page flashed and the
// game covered it. A close that ends on another route now keeps Steam in front; a close on the same route restores the
// game as before.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";

const source = name => readFileSync(new URL(`../src/${name}.ts`, import.meta.url), "utf8");
const exports = {};
vm.runInNewContext(ts.transpileModule(source("controlledQamFocus"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports });
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture({ withRoute = true } = {}) {
  const calls = [], timers = [], traces = [];
  let path = "/library/app/42", visible = 0, serial = 0;
  const main = { GetOpenSideMenu: () => visible, OpenQuickAccessMenu: () => { visible = 2; }, OpenSideMenu: side => { visible = side; } };
  const control = exports.createControlledQamFocus({
    runningApp: () => 42, mainMenu: () => main, nativeOverlayAvailable: async () => false,
    acquire: async id => { calls.push(["acquire", id]); return { ok: true }; },
    close: async id => calls.push(["close", id]), release: async id => calls.push(["release", id]),
    requestId: () => `r${++serial}`, warn: () => {}, now: () => 1000,
    ...(withRoute ? { route: () => path, defer: (run, ms) => timers.push({ run, ms }), trace: stage => traces.push(stage) } : {}),
  });
  return { control, calls, timers, traces, main,
    navigate: next => { path = next; }, close: () => { visible = 0; control.closed(); },
    flush: () => { for (const timer of timers.splice(0)) timer.run(); } };
}

test("the pure decision: restore only when the close ends where the menu opened", () => {
  assert.equal(exports.restoresGameAfterClose("/library/app/42", "/library/app/42"), true);
  assert.equal(exports.restoresGameAfterClose("/library/app/42", "/settings"), false);
  assert.equal(exports.restoresGameAfterClose("/library/app/42", "/settings/core-voice"), false);
  // Unreadable routes keep the pre-3.4.18 behaviour (restore).
  for (const [a, b] of [[undefined, "/settings"], ["/library", undefined], ["", ""], [undefined, undefined]])
    assert.equal(exports.restoresGameAfterClose(a, b), true);
  assert.ok(exports.CLOSE_SETTLE_MS > 0 && exports.CLOSE_SETTLE_MS <= 400);
});

test("V30: Settings from the Steam menu over a game keeps Steam in front (navigation before the close)", async () => {
  const f = fixture(); f.control.opened(undefined, 1); await settle();
  assert.deepEqual(f.calls, [["acquire", "r1"]]);
  f.navigate("/settings"); f.close();
  assert.deepEqual(f.calls, [["acquire", "r1"], ["release", "r1"]], "released, never closed (close restores the game)");
  f.flush(); assert.equal(f.calls.length, 2);
  assert.ok(f.traces.some(line => /kept Steam: left \/library\/app\/42 for \/settings/.test(line)));
});

test("V30: a menu item that navigates just after the close keeps Steam in front too", async () => {
  const f = fixture(); f.control.opened(undefined, 1); await settle();
  f.close(); assert.deepEqual(f.calls, [["acquire", "r1"]], "the close waits for the item's navigation");
  assert.equal(f.timers[0].ms, exports.CLOSE_SETTLE_MS);
  f.navigate("/settings/core-voice"); f.flush();
  assert.deepEqual(f.calls, [["acquire", "r1"], ["release", "r1"]]);
});

test("closing the menu without leaving (B, Resume) still restores the game", async () => {
  const f = fixture(); f.control.opened(4, 2); await settle();
  f.close(); f.flush();
  assert.deepEqual(f.calls, [["acquire", "r1"], ["close", "r1"]]);
  assert.ok(f.traces.some(line => /restored the game/.test(line)));
});

test("the menu opened again while a close settles keeps the same handoff", async () => {
  const f = fixture(); f.control.opened(undefined, 1); await settle();
  f.close(); f.control.opened(undefined, 2); f.flush();
  assert.deepEqual(f.calls, [["acquire", "r1"]]);
  f.close(); f.flush(); assert.deepEqual(f.calls.at(-1), ["close", "r1"]);
});

test("unload while a close settles releases without restoring", async () => {
  const f = fixture(); f.control.opened(undefined, 1); await settle();
  f.close(); f.control.dispose(); f.flush();
  assert.deepEqual(f.calls, [["acquire", "r1"], ["release", "r1"]]);
});

test("without a route reader the close restores at once, as before 3.4.18", async () => {
  const f = fixture({ withRoute: false }); f.control.opened(undefined, 1); await settle();
  f.navigate("/settings"); f.close();
  assert.deepEqual(f.calls, [["acquire", "r1"], ["close", "r1"]]);
});

test("the integration reads Big Picture's main-window route and gives the handoff a timer and a log", () => {
  const text = source("controlledQamIntegration");
  assert.match(text, /route: \(\) => \{\r?\n\s+const instance = mainWindow\(\);\r?\n\s+const path = instance\?\.m_history\?\.location\?\.pathname \?\? instance\?\.m_locationPathname;/);
  assert.match(text, /defer: \(run, ms\) => \{ window\.setTimeout\(run, ms\); \},\r?\n\s+trace: stage => logToAgent\(`Controlled QAM focus: \$\{stage\}`\),/);
});
