import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.18: Quick Access > Core cut at the left once focus moved into an open section (snapshots
// 20261202-125405/125412/125447; fine with focus on Sound: 125434, 125536). Steam's dialog fields carry a negative
// margin on both sides; Core zeroed only the left one, so section rows ran past the tab and Steam scrolled the tab's
// scroller sideways to show a focused one. Both margins zero, overflow-x clipped, and the scroller held at 0.

const source = readFileSync(new URL("../src/coreQamScroll.ts", import.meta.url), "utf8");
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { exports });
const center = readFileSync(new URL("../src/ControlCenter.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("section rows: both of Steam's field margins are zero, so no row is wider than the tab", () => {
  const rule = center.match(/\.ph-control-section-body \[class\*="Field"\]\{([^}]*)\}/);
  assert.ok(rule, "the section-body field rule");
  for (const side of ["margin-left", "margin-right", "padding-left", "padding-right"]) assert.match(rule[1], new RegExp(`${side}:0!important`), side);
});

test("Core's tab content clips sideways overflow (no scroll position), border-box, at most the tab's width", () => {
  const rules = [...center.matchAll(/\n\.ph-controls\{([^}]*)\}/g)].map(match => match[1]).join(";");
  assert.match(rules, /overflow-x:clip/);
  assert.match(rules, /box-sizing:border-box/);
  assert.match(rules, /max-width:100%/);
  assert.ok(!/overflow-x:(auto|scroll)/.test(center), "nothing in Core's tab scrolls sideways");
});

test("pinScrollLeft: the content and its ancestors are held at scrollLeft 0, now and on each scroll, until undone", () => {
  const make = (parent, scrollLeft = 0) => {
    const listeners = new Map();
    return { parentElement: parent, scrollLeft, addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type), listeners };
  };
  const scroller = make(null, 24), column = make(scroller), content = make(column);
  const stop = exports.pinScrollLeft(content, 6);
  assert.equal(scroller.scrollLeft, 0, "reset at once");
  scroller.scrollLeft = 31;
  scroller.listeners.get("scroll")();
  assert.equal(scroller.scrollLeft, 0, "reset on scroll");
  stop();
  assert.equal(scroller.listeners.size, 0, "undone");
  // Only `levels` ancestors; a missing element or one that throws stops nothing.
  const far = make(null, 9);
  let node = far;
  for (let i = 0; i < 8; i++) node = make(node);
  exports.pinScrollLeft(node, 2)();
  assert.equal(far.scrollLeft, 9);
  assert.doesNotThrow(() => exports.pinScrollLeft(undefined)());
  assert.doesNotThrow(() => exports.pinScrollLeft({ get scrollLeft() { throw new Error("x"); }, parentElement: null })());
});

test("ControlCenter pins its tab content while Quick Access shows it", () => {
  assert.match(center, /import \{ holdTopWhileFits, pinScrollLeft \} from "\.\/coreQamScroll";/);
  assert.match(center, /const stopPin=pinScrollLeft\(onboardingRoot\.current, 10\);/);
  assert.match(center, /stopPin\(\);/);
});
