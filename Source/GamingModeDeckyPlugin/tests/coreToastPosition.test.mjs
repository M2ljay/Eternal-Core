import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.18 (Vonn's decision): where pop-up notifications appear. Steam's toast window (notificationtoasts,
// 320 x 80 CSS px) is placed by Steam bottom right, flush right, 30 px above the bottom (snapshot 20261202-125504:
// (1028, 648) on 1348 x 758). Core moves that one window, so Steam's, Decky's and Core's toasts move together.

function load(file, extra = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: () => ({}), Math, Number, String, Set, Object, ...extra });
  return exports;
}
const place = load("coreToastPosition.ts");
const words = load("coreToastPlaceLocale.ts");
const view = { width: 1348, height: 758 }, size = { width: 320, height: 80 }, insets = { top: 56, bottom: 41 };

test("six places; bottom right (Steam's own) is the default; anything unknown reads as the default", () => {
  assert.deepEqual([...place.TOAST_POSITIONS].sort(), ["bottom-center", "bottom-left", "bottom-right", "top-center", "top-left", "top-right"]);
  assert.equal(place.DEFAULT_TOAST_POSITION, "bottom-right");
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const setting = place.createToastPositionSetting(storage);
  assert.equal(setting.get(), "bottom-right");
  let heard = 0;
  setting.subscribe(() => heard++);
  setting.set("top-center");
  assert.deepEqual([setting.get(), store.get(place.TOAST_POSITION_KEY), heard], ["top-center", "top-center", 1]);
  setting.set("middle");
  assert.equal(setting.get(), "bottom-right");
  store.set(place.TOAST_POSITION_KEY, "nonsense");
  assert.equal(place.createToastPositionSetting(storage).get(), "bottom-right");
});

test("bounds: each place clear of the top bar and the footer's hints, bottom right where Steam puts it", () => {
  const at = position => ({ ...place.toastBounds(position, view, size, insets) });
  // 3.4.14: EDGE_GAP (8 px) of air above the footer band (758 - 41 - 8 - 80).
  assert.deepEqual(at("bottom-right"), { x: 1028, y: 629, width: 320, height: 80 });
  assert.deepEqual(at("bottom-left"), { x: 0, y: 629, width: 320, height: 80 });
  assert.deepEqual(at("bottom-center"), { x: 514, y: 629, width: 320, height: 80 });
  assert.deepEqual(at("top-right"), { x: 1028, y: 64, width: 320, height: 80 });
  assert.deepEqual(at("top-left"), { x: 0, y: 64, width: 320, height: 80 });
  assert.deepEqual(at("top-center"), { x: 514, y: 64, width: 320, height: 80 });
  for (const position of place.TOAST_POSITIONS) {
    const box = at(position);
    assert.ok(box.y >= insets.top || box.y + box.height <= view.height - insets.bottom, position);
    if (position.startsWith("bottom")) assert.ok(box.y + box.height <= view.height - insets.bottom - place.EDGE_GAP, `${position} above the hints, with air`);
    if (position.startsWith("top")) assert.ok(box.y >= insets.top, `${position} under the top bar`);
  }
  // Never closer to the bottom than Steam's own 30 px, even with no footer measured.
  assert.equal(place.toastBounds("bottom-right", view, size, { top: 0, bottom: 0 }).y, 758 - 30 - 80);
});

test("bounds: inside the window at any resolution, also when the bars leave no room", () => {
  for (const [width, height] of [[1348, 758], [1920, 1080], [3840, 2160], [1280, 800], [800, 600], [400, 120], [300, 60]]) {
    for (const position of place.TOAST_POSITIONS) {
      const box = place.toastBounds(position, { width, height }, size, insets);
      assert.ok(box.x >= 0 && box.y >= 0, `${position} ${width}x${height} starts on screen`);
      assert.ok(box.x + box.width <= width && box.y + box.height <= height, `${position} ${width}x${height} ends on screen`);
    }
  }
});

function fakeSteam(start = { x: 1028, y: 648, width: 320, height: 80 }) {
  const calls = [];
  let bounds = { ...start };
  const view = { GetBounds: () => ({ ...bounds }), SetBounds: (x, y, width, height) => { bounds = { x, y, width, height }; calls.push([x, y, width, height]); } };
  const toast = { GetViewWindow: () => ({ closed: false, document: { title: "notificationtoasts_uid31" } }), GetBrowserView: () => view };
  const qam = { GetViewWindow: () => ({ closed: false, document: { title: "QuickAccess_uid31" } }), GetBrowserView: () => ({ GetBounds: () => ({ x: 1000, y: 0, width: 348, height: 758 }), SetBounds: () => calls.push("qam moved") }) };
  const store = new Map();
  const setting = place.createToastPositionSetting({ getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) });
  const deps = { setting, main: () => ({ defaultView: { innerWidth: 1348, innerHeight: 758 } }), owners: () => [qam, toast], insets: () => ({ top: 56, bottom: 41 }),
    every: { start: () => 1, stop: () => {} } };
  return { deps, calls, setting, steamPlaces: next => { bounds = { ...next }; } };
}

test("the toast window: untouched at bottom right, moved for another place, moved back after Steam places it again", () => {
  const { deps, calls, setting, steamPlaces } = fakeSteam();
  const memory = {};
  assert.equal(place.applyToastPosition(deps, memory), "steam");
  assert.deepEqual(calls, [], "Steam's own place is left alone");
  setting.set("top-left");
  assert.equal(place.applyToastPosition(deps, memory), "placed");
  assert.deepEqual(calls.at(-1), [0, 64, 320, 80]);
  assert.equal(place.applyToastPosition(deps, memory), "kept");
  // Steam places the window again for the next toast: Core moves it back.
  steamPlaces({ x: 1028, y: 648, width: 320, height: 80 });
  assert.equal(place.applyToastPosition(deps, memory), "placed");
  assert.deepEqual(calls.at(-1), [0, 64, 320, 80]);
  // Back to bottom right: Steam's last bounds come back.
  setting.set("bottom-right");
  assert.equal(place.applyToastPosition(deps, memory), "restored");
  assert.deepEqual(calls.at(-1), [1028, 648, 320, 80]);
  assert.ok(!calls.includes("qam moved"), "only the toast window is ever moved");
});

test("the toast window: no window, no BrowserView API, or a hidden one: nothing is done", () => {
  const { deps } = fakeSteam();
  deps.setting.set("top-right");
  assert.equal(place.applyToastPosition({ ...deps, owners: () => [] }, {}), "none");
  assert.equal(place.applyToastPosition({ ...deps, main: () => undefined }, {}), "none");
  const hidden = fakeSteam({ x: 0, y: 0, width: 0, height: 0 });
  hidden.deps.setting.set("top-right");
  assert.equal(place.applyToastPosition(hidden.deps, {}), "none");
  assert.equal(place.toastOwner([{ GetViewWindow: () => ({ closed: true, document: { title: "notificationtoasts_uid1" } }) }]), undefined);
});

test("12 languages, every place named, and the setting is in Quick Access > Core > Look", () => {
  assert.equal(words.toastPlaceLanguages.length, 12);
  for (const language of words.toastPlaceLanguages) {
    const text = words.toastPlaceCopy(language);
    assert.ok(text.label && text.hint, language);
    assert.deepEqual(Object.keys(text.options).sort(), [...place.TOAST_POSITIONS].sort(), language);
    assert.ok(!/playhub/i.test(JSON.stringify(text)), language);
  }
  const center = readFileSync(new URL("../src/ControlCenter.tsx", import.meta.url), "utf8");
  // 3.4.3: Look's body (bodies.look), shown by the Core Dashboard's Settings > Look.
  const look = center.slice(center.indexOf("look: <>"), center.indexOf("system: <>"));
  assert.match(look, /<ToastPositionRow locale=\{locale\} \/>/);
  const index = readFileSync(new URL("../src/index.tsx", import.meta.url), "utf8");
  assert.match(index, /installOptionalHook\("Toast position", \(\) => installToastPosition\(/);
});
