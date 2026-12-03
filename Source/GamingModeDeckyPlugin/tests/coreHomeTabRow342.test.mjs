import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.4.2 (3.4.1 TV, snapshot 20261203-153246): on Home, scrolling the recently played row made the tab row
// (Favorites, Achievements, Club, L1/R1) disappear and come back. The row was never unmounted or hidden: it sits under the
// button-hint bar, and the bar turned solid black over it whenever Steam's Home hero was plain black for a moment (the
// hero swapping to the next game). These tests replay that: focus moving along the row above must never black the bar
// over the tab row, and a hero swap must never flash it black anywhere.
const code = ts.transpileModule(readFileSync(new URL("../src/coreUiDom.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const dom = {};
vm.runInNewContext(code, { exports: dom, require: () => ({}), Map, Set, WeakMap, Array, Object, JSON, Math, Number, String, RegExp, Error });

// The TV's layout (1348 x 758): the hint bar 717-758, Home's tab row 709-767 under it.
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const bar = box(0, 717, 1348, 41);
const tabRow = box(45, 709, 1258, 58);
const view = { innerWidth: 1348, innerHeight: 758, getComputedStyle: element => element.style };
// What lies under the bar: the tab row's transparent elements, then the hero (a picture, or plain black mid-swap).
function page(heroArt) {
  const footer = { tagName: "DIV", contains: () => false, getBoundingClientRect: () => bar, style: {} };
  const tab = { tagName: "DIV", getAttribute: () => null, style: { backgroundColor: "rgba(0, 0, 0, 0)" } };
  const hero = heroArt ? { tagName: "IMG", getAttribute: () => null, style: {} } : { tagName: "DIV", getAttribute: () => null, style: { backgroundColor: "rgb(0, 0, 0)" } };
  return { footer, doc: { elementsFromPoint: () => [footer, tab, hero] } };
}
// Core's pass, as coreUi.ts runs it for the hint bar.
function pass(memory, heroArt, now, rows = [tabRow]) {
  const { footer, doc } = page(heroArt);
  let state = dom.chromeState(footer, doc, view);
  if (state === "black" && dom.chromeOverTabs(bar, rows)) state = "clear";
  const settled = dom.settleChrome(memory.value, state, now);
  memory.value = settled.memory;
  return settled.state;
}

test("the cause: mid-swap, Steam's hero is plain black and chromeState alone answers black", () => {
  assert.equal(dom.chromeState(page(true).footer, page(true).doc, view), "clear");
  assert.equal(dom.chromeState(page(false).footer, page(false).doc, view), "black");
});

test("focus moving along the recently played row never blacks the hint bar over Home's tab row", () => {
  const memory = { value: { state: "clear" } };
  const seen = new Set();
  // 40 focus moves, each a hero swap with a black gap of up to 3 seconds (a slow load), checked every 150 ms.
  let now = 0;
  for (let move = 0; move < 40; move++) {
    const gap = 150 * (1 + (move % 20));
    for (let t = 0; t < gap; t += 150) { seen.add(pass(memory, false, now)); now += 150; }
    seen.add(pass(memory, true, now)); now += 150;
  }
  assert.deepEqual([...seen], ["clear"], "the tab row is never covered");
});

test("the bar over a tab row stays clear even on a plain page; tab rows elsewhere change nothing", () => {
  assert.equal(dom.chromeOverTabs(bar, [tabRow]), true);
  assert.equal(dom.chromeOverTabs(bar, [box(45, 40, 1258, 58)]), false, "the Library's tab row at the top");
  assert.equal(dom.chromeOverTabs(bar, [box(45, 709, 0, 0)]), false, "a collapsed row is not on screen");
  assert.equal(dom.chromeOverTabs(bar, [undefined]), false);
  assert.equal(dom.chromeOverTabs(undefined, [tabRow]), false);
});

test("without a tab row under it, a hero swap never flashes the bar black; a plain page still turns it black", () => {
  const memory = { value: { state: "clear" } };
  assert.equal(pass(memory, false, 0, []), "clear");
  assert.equal(pass(memory, false, 1000, []), "clear");
  assert.equal(pass(memory, true, 1200, []), "clear", "the art came back in time");
  assert.equal(pass(memory, false, 2000, []), "clear");
  assert.equal(pass(memory, false, 2000 + dom.CHROME_BLACK_HOLD_MS, []), "black", "a page that stays plain turns the bar black");
  assert.equal(pass(memory, true, 4000, []), "clear", "back to art at once");
  const first = { value: {} };
  assert.equal(pass(first, false, 0, []), "black", "a page first seen plain is black at once (no clear flash)");
});

test("wiring: Core's hint bar pass uses both rules, for the hint bar only", () => {
  const core = readFileSync(new URL("../src/coreUi.ts", import.meta.url), "utf8");
  assert.match(core, /if \(state === "black" && selector === dom\.footer && chromeOverTabs\(element\.getBoundingClientRect\(\) as any, rows\)\) state = "clear";/);
  assert.match(core, /const settled = settleChrome\(chromeMemory\.get\(element\) \?\? \{\}, state as "black" \| "clear", Date\.now\(\)\);/);
});
