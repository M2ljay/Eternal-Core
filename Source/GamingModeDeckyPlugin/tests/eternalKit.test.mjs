// Core 3.5.1 (Mark V, docs/eternal/PLUGIN-KIT.md): Eternal's plugin kit, first part. window.__eternalKit v1 is
// versioned and deep-frozen, no wrapper throws, nothing in it reaches a path, the agent or a credential, its stylesheet
// follows the design brief, and Core draws its own Backup page with it. Regexes that read a source file never use a bare
// "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const doc = () => readFileSync(join(here, "..", "..", "..", "docs", "eternal", "PLUGIN-KIT.md"), "utf8");

function harness() {
  const toasts = [];
  const React = { createElement: (type, props, ...children) => ({ type, props: { ...(props ?? {}), children: children.length <= 1 ? children[0] : children } }), Fragment: "fragment" };
  const decky = { SP_REACT: React, DFL: { Focusable: "Focusable", DialogButton: "DialogButton" }, toaster: { toast: (options) => { toasts.push(options); } } };
  const bridge = loadTs("eternalKitBridge.ts", { "./decky": decky }, new Map());
  return { bridge, toasts };
}
const text = (node) => node == null || typeof node === "boolean" ? "" : typeof node !== "object" ? String(node) : Array.isArray(node) ? node.map(text).join("") : text(node.props?.children);

test("window.__eternalKit v1: published once, versioned, deep-frozen, read-only, removed only if still Core's", () => {
  const { bridge } = harness();
  const host = {};
  const stop = bridge.installEternalKit(host);
  const kit = host.__eternalKit;
  assert.equal(kit.version, 1);
  assert.equal(kit.name, "Eternal Kit");
  assert.deepEqual(Object.keys(kit).sort(), [...bridge.KIT_MEMBERS].sort(), "exactly the documented members");
  assert.deepEqual(Object.keys(kit.components).sort(), [...bridge.KIT_COMPONENTS].sort());
  for (const value of [kit, kit.colors, kit.components, ...Object.values(kit.components)]) assert.ok(Object.isFrozen(value), "frozen all the way down");
  assert.throws(() => { "use strict"; kit.version = 2; }, TypeError);
  assert.throws(() => { kit.components.Row = () => "evil"; }, TypeError);
  assert.throws(() => { host.__eternalKit = { version: 9 }; }, TypeError, "the global cannot be replaced by a companion");
  assert.equal(host.__eternalKit, kit);
  assert.ok(!Object.keys(host).includes("__eternalKit"), "not enumerable on the window");
  stop();
  assert.equal(host.__eternalKit, undefined, "Core's clean-up removes it");
  const other = {};
  const stopOther = bridge.installEternalKit(other);
  Object.defineProperty(other, "__eternalKit", { value: { version: 1, someoneElse: true }, configurable: true });
  stopOther();
  assert.equal(other.__eternalKit.someoneElse, true, "a kit that is no longer Core's is left alone");
  assert.doesNotThrow(() => bridge.installEternalKit(null)(), "no window: nothing, no throw");
  assert.equal(kit.has("toggle"), true);
  assert.equal(kit.has("files"), false);
  assert.equal(kit.has({}), false);
});

test("no wrapper throws: junk props draw safely, a failing component draws nothing, focusCss answers a string", () => {
  const { bridge } = harness();
  const kit = bridge.buildKit();
  for (const name of bridge.KIT_COMPONENTS) {
    for (const props of [undefined, null, {}, { label: { toString() { throw new Error("x"); } } }, { label: 42, description: ["a"], value: Symbol.iterator === undefined ? 1 : {} }])
      assert.doesNotThrow(() => kit.components[name](props), `${name} with ${String(props)}`);
  }
  const row = kit.components.Row({ label: "Back up now\u0007", description: { evil: true }, value: "D:\\Backups" });
  assert.equal(text(row), "Back up nowD:\\Backups", "plain text only; an object shows nothing");
  let pressed = 0;
  const pressing = kit.components.Row({ label: "x", onActivate: () => { pressed++; throw new Error("companion bug"); } });
  assert.doesNotThrow(() => pressing.props.onClick(), "a companion's handler that throws stays with it");
  assert.equal(pressed, 1);
  const toggle = kit.components.Toggle({ label: "Shuffle", checked: true, onChange: () => Promise.reject(new Error("x")) });
  assert.equal(toggle.props.role, "switch");
  assert.equal(toggle.props["aria-checked"], true);
  assert.doesNotThrow(() => toggle.props.onClick());
  const failing = bridge.buildKit({ components: { Row: () => { throw new Error("boom"); } } });
  assert.equal(failing.components.Row({ label: "x" }), null, "a component that fails draws nothing");
  assert.equal(failing.components.Toggle({}), null, "a missing component draws nothing");
  assert.match(kit.focusCss("row"), /#4B545D/i);
  assert.equal(kit.focusCss("nope"), "");
  assert.equal(kit.focusCss({}), "");
});

test("toast: Core's toaster, plain text, Core's name first, a burst limit, never a throw", () => {
  const { bridge, toasts } = harness();
  let now = 0;
  const kit = bridge.buildKit({ now: () => now });
  assert.equal(kit.toast({ title: "Now playing", body: "Song\u0000 title" }, "Awesome Mix"), true);
  assert.equal(toasts[0].title, "Core · Awesome Mix · Now playing");
  assert.equal(toasts[0].body, "Song  title".replace("  ", "  "));
  assert.ok(toasts[0].duration >= 2000 && toasts[0].duration <= 12000);
  assert.equal(kit.toast({ body: "" }), false, "no body, no toast");
  assert.equal(kit.toast("text"), false);
  assert.equal(kit.toast(null), false);
  for (let i = 0; i < 3; i++) kit.toast({ body: "b" + i });
  assert.equal(kit.toast({ body: "flood" }), false, "at most four in ten seconds");
  now = 10001;
  assert.equal(kit.toast({ body: "later" }), true);
  const broken = bridge.buildKit({ toast: () => { throw new Error("toaster gone"); } });
  assert.equal(broken.toast({ body: "x" }), false);
  assert.equal(kit.toast({ body: "x", durationMs: 1e9 }), true);
  assert.equal(toasts.at(-1).duration, 12000, "a duration is bounded");
});

test("nothing reaches a path, the agent, a backend call or a credential", () => {
  const { bridge } = harness();
  const kit = bridge.buildKit();
  const strings = [];
  const walk = (value, depth = 0) => {
    if (depth > 4 || value == null) return;
    if (typeof value === "string") strings.push(value);
    else if (typeof value === "object") for (const key of Object.keys(value)) walk(value[key], depth + 1);
  };
  walk(kit);
  const all = strings.join("\n");
  assert.doesNotMatch(all, /127\.0\.0\.1|47991|homebrew|APPDATA|[A-Za-z]:\\|token|secret|password/i);
  for (const file of ["eternalKit.tsx", "eternalKitBridge.ts"]) {
    const code = source(file);
    assert.doesNotMatch(code, /controlBackend|from "\.\/api"|@decky\/api|fetch\(|XMLHttpRequest|127\.0\.0\.1|localStorage|callable|\bcall\(/, `${file} has no way out`);
  }
  assert.ok(Object.values(kit).every(value => ["string", "number", "function", "object"].includes(typeof value)));
});

test("the kit's look follows the design brief: Option B rows, the #4B545D plate, crimson, no Steam blue, no forbidden selectors", () => {
  const { bridge } = harness();
  const css = bridge.buildKit().css;
  assert.match(css, /#4B545D/i);
  assert.match(css, /#E0314A/i);
  assert.doesNotMatch(css, /:has\(|\[class\*=/);
  assert.doesNotMatch(css, /#1a9fff|#67c1f5|#1999ff|#2d73ff|\bblue\b/i, "no Steam blue");
  assert.match(css, /background:transparent!important/, "rows straight on the starfield, no box at rest");
  assert.doesNotMatch(source("eternalKit.tsx") + source("eternalKitBridge.ts"), /gold/i);
  assert.match(css, /prefers-reduced-motion/);
});

test("Core uses the kit for its own Backup page, publishes it at load and documents the contract", () => {
  assert.match(source("CoreBackupPage.tsx"), /import \{ KitHint, KitPage, KitRow, KitSection \} from "\.\/eternalKit"/);
  const index = source("index.tsx");
  assert.match(index, /const stopEternalKit = installOptionalHook\("Eternal kit", \(\) => installEternalKit\(window\)\);/);
  assert.match(index, /stopDeckyIpcRecovery, stopEternalKit,/, "removed when the plugin unloads");
  const contract = doc();
  const { bridge } = harness();
  for (const member of bridge.KIT_MEMBERS) assert.ok(contract.includes("`" + member), `PLUGIN-KIT.md documents ${member}`);
  for (const name of bridge.KIT_COMPONENTS) assert.ok(contract.includes("`" + name), `PLUGIN-KIT.md documents ${name}`);
  assert.match(contract, /window\.__eternalKit/);
  assert.match(contract, /version.*1/i);
});
