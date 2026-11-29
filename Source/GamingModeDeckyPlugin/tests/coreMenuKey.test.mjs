import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// 3.3.12: the Windows key's tap opens or closes Core's menu (the Steam menu) through Steam's MenuStore.
const exports = {};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/coreMenuKey.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports, String });
const { toggleCoreMenu, STEAM_MENU } = exports;

function store(open = 0, methods = ["OpenMainMenu", "OpenSideMenu", "CloseSideMenus"]) {
  const calls = [];
  const value = { GetOpenSideMenu: () => open };
  for (const name of methods) value[name] = (...args) => calls.push([name, ...args]);
  return { value, calls };
}

test("a tap opens the Steam menu when no menu is open", () => {
  const s = store(0);
  assert.equal(toggleCoreMenu(s.value), "opened");
  assert.deepEqual(s.calls, [["OpenMainMenu"]]);
});

test("a tap over Quick Access switches to the Steam menu", () => {
  const s = store(2);
  assert.equal(toggleCoreMenu(s.value), "opened");
  assert.deepEqual(s.calls, [["OpenMainMenu"]]);
});

test("a second tap closes the Steam menu", () => {
  const s = store(STEAM_MENU);
  assert.equal(toggleCoreMenu(s.value), "closed");
  assert.deepEqual(s.calls, [["CloseSideMenus"]]);
});

test("older Steam: OpenSideMenu(1) when OpenMainMenu is missing", () => {
  const s = store(0, ["OpenSideMenu"]);
  assert.equal(toggleCoreMenu(s.value), "opened");
  assert.deepEqual(s.calls, [["OpenSideMenu", 1]]);
});

test("no store, no methods or a throwing Steam: unavailable, never thrown", () => {
  const lines = [];
  assert.equal(toggleCoreMenu(undefined, line => lines.push(line)), "unavailable");
  assert.equal(toggleCoreMenu({ GetOpenSideMenu: () => 0 }), "unavailable");
  assert.equal(toggleCoreMenu({ GetOpenSideMenu: () => { throw new Error("gone"); } }, line => lines.push(line)), "unavailable");
  assert.equal(lines.length, 2);
});
