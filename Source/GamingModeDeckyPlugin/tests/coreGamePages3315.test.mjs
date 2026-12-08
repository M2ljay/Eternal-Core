import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

// Eternal Core 3.3.15 (docs/eternal/CORE-UI.md, "Next build: Home review", "Game pages: the TV photos"): the Steam game
// page photos of the 3.3.14 build (Persona 3 Reload, QAM closed). The white hue (Steam's blurred backdrop), Steam's
// panels and buttons in Core's palette, the "Scroll to top" pill, focus without a ring, Core's L1 / R1 keys beside the
// game page's tabs, and gamepad navigation handed back after the trackpads moved the pointer. Fake data only.

const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
const cache = new Map();
const local = { "./coreMenuInput": "coreMenuInput.ts", "./coreMarkArt": "coreMarkArt.ts", "./coreWordmarks": "coreWordmarks.ts", "./coreInputPrompts": "coreInputPrompts.ts", "./coreFocus": "coreFocus.ts", "./coreHasMarks": "coreHasMarks.ts" };
function load(file) {
  if (cache.has(file)) return cache.get(file);
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), { compilerOptions }).outputText;
  cache.set(file, exports);
  vm.runInNewContext(code, { exports, require: name => local[name] ? load(local[name]) : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date,
    Promise, Reflect, Symbol, Function, Error, TypeError, setTimeout, clearTimeout, console: { ...console, info: () => {} }, globalThis: {}, localStorage: { getItem: () => null, setItem() {} } });
  return exports;
}
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));
const styles = load("coreUiStyles.ts");
const sheet = maps => styles.buildCoreUiCssSource(maps, {});
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const header = { Header: "_H", Clock: "_C" };

test("item 1: Steam's blurred backdrop (the white hue) is not drawn on either page; the scrim is in the contract", () => {
  const css = part(sheet({ header, mainmenu: { Menu: "_MM" }, appheader: { TopCapsule: "_TC", HeaderBackgroundImage: "_HB", ImgSrc: "_IS", ImgBlurBackdrop: "_BB", BoxSizer: "_BS" } }).css, "game-hero");
  assert.match(css, /\._BB\._BB:not\(#core-ui-boost\)\{display:none !important;opacity:0/, "by its class key");
  const fallback = part(sheet({ header, mainmenu: { Menu: "_MM" }, appheader: { TopCapsule: "_TC", HeaderBackgroundImage: "_HB", ImgSrc: "_IS", BoxSizer: "_BS" } }).css, "game-hero");
  assert.match(fallback, /\._HB[^{ ]* > img\._IS[^{ ]* ~ img\._IS[^{ ]*\{display:none/, "without the key: the header's second art image (the mirrored copy)");
  const none = part(sheet({ header, mainmenu: { Menu: "_MM" }, appheader: { TopCapsule: "_TC", ImgSrc: "_IS", BoxSizer: "_BS" } }).css, "game-hero");
  assert.doesNotMatch(none, /\}\{display:none|^\{|[^\w\]\)>~ -]\{display:none/, "no rule without a selector");
  const S = plain(load("coreGameView.ts").CORE_GAME_VIEW_STYLE);
  assert.deepEqual(S.backdrop, { steamBlur: "hidden", scrim: "rgba(0,0,0,0.72)", page: "#000000", starfield: true });
  assert.equal(S.version, 3, "3.4.15: version 3 (the short line, no ring on art, no large boxes)");
});

test("items 2 and 3: buttons and the Scroll to top pill raised and steel; white text and white icons steel; the tab row and play bar never read", () => {
  const dom = load("coreUiDom.ts");
  const m = (value, hint) => plain(dom.paletteMarks(value, hint));
  assert.deepEqual(m({ backgroundColor: "rgba(255, 255, 255, 0.15)", height: "36px" }, { tag: "DIV", classes: "DialogButton _DialogLayout Secondary Focusable" }), { pal: "button" }, "Game Info's Store Page, DLC, ...");
  assert.deepEqual(m({ backgroundColor: "rgb(255, 255, 255)", height: "36px" }, { tag: "BUTTON" }), { pal: "button" }, "View all my reviews (white)");
  assert.deepEqual(m({ backgroundImage: "linear-gradient(to right, rgb(71, 191, 255), rgb(26, 159, 255))" }, { tag: "DIV", role: "button" }), { pal: "button", flat: true }, "a gradient button");
  assert.deepEqual(m({ backgroundColor: "rgb(26, 159, 255)", position: "fixed", height: "28px" }), { pal: "button" }, "the floating Scroll to top pill: raised, never crimson");
  assert.deepEqual(m({ backgroundColor: "rgb(26, 159, 255)", position: "relative", height: "10px" }), { pal: "accent" }, "a progress fill stays crimson");
  assert.deepEqual(m({ backgroundColor: "rgba(255, 255, 255, 0.1)", height: "37px" }, { tag: "TEXTAREA" }), { pal: "panel" }, "the Say something box gunmetal");
  assert.deepEqual(m({ color: "rgb(255, 255, 255)" }), { ink: "steel" }, "Steam's white headings and names steel");
  assert.deepEqual(m({ fill: "rgb(255, 255, 255)", color: "rgb(255, 255, 255)" }, { tag: "SVG" }), { ink: "steel" }, "a feature icon steel");
  assert.deepEqual(m({ fill: "rgb(215, 38, 61)", color: "rgb(255, 255, 255)" }, { tag: "SVG" }), {}, "a coloured icon stays");
  assert.deepEqual(m({ backgroundColor: "rgb(58, 64, 72)" }), {}, "Core's focused raised stays");
  // The sweep skips the subtrees it is told to (the tab row, the play bar) and never walks into an SVG.
  const el = (tag, styleOf, children = [], className = "", skipMe = false) => { const attrs = new Map(); return { tagName: tag, className, children, style: styleOf, attrs, skipMe,
    setAttribute: (k, v) => attrs.set(k, v), hasAttribute: k => attrs.has(k), getAttribute: k => attrs.get(k) ?? null, matches: () => skipMe }; };
  const tabTitle = el("SPAN", { color: "rgb(255, 255, 255)" });
  const tabRow = el("DIV", {}, [tabTitle], "_TR", true);
  const path = el("PATH", { fill: "rgb(255, 255, 255)" });
  const icon = el("SVG", { fill: "rgb(255, 255, 255)", color: "rgb(255, 255, 255)" }, [path]);
  const button = el("DIV", { backgroundColor: "rgba(255, 255, 255, 0.15)", height: "36px" }, [], "DialogButton");
  const root = el("DIV", {}, [tabRow, icon, button]);
  dom.markGamePalette(root, { getComputedStyle: element => element.style }, 50, "._TR");
  assert.equal(tabTitle.attrs.size, 0, "the open tab's white is Core's: the tab row is never read");
  assert.equal(icon.attrs.get(dom.CORE_INK_ATTRIBUTE), "steel"); assert.equal(path.attrs.size, 0);
  assert.equal(button.attrs.get(dom.CORE_PALETTE_ATTRIBUTE), "button");
  const ui = source("coreUi.ts");
  assert.match(ui, /const skip = \[dom\.tabRow, dom\.playSection\]\.filter\(Boolean\)\.join\(","\)/);
  assert.match(ui, /doc\.querySelectorAll\(dom\.appContainer\)/, "read from the app page's container (the pill is outside the tabs)");
});

test("items 2 and 4: the marks painted; focus raised with a crimson bar, never a ring; panels show their own focus only", () => {
  const css = part(sheet({ header, mainmenu: { Menu: "_MM" } }).css, "game-palette");
  assert.match(css, /\[data-core-pal="button"\]\{background-color:#2A2F36 !important;background-image:none !important;color:#D6DCE4 !important;border-radius:var\(--core-r-control, 9px\)/);
  // 3.4.10: buttons take the focus standard's line underneath, panels its left bar.
  assert.match(css, /\[data-core-pal="button"\]:is\(\.gpfocus,:focus-visible\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at calc\(50% - 12\.5px\) calc\(100% - 5\.5px\), #E0314A 1\.5px/);
  // 3.4.15 (item 18): a panel takes focus styling only when it holds nothing focusable (an item, never a container).
  assert.match(css, /\[data-core-pal="panel"\]:is\(\.gpfocus,:focus-visible\):not\(:has\(\.Focusable\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/);
  assert.doesNotMatch(css, /\[data-core-pal="panel"\]:is\(\.gpfocus,\.gpfocuswithin/, "one bar, not one per nested panel");
  assert.match(css, /\[data-core-pal-seen\]:not\(\[data-core-pal\]\):is\(\.gpfocus,:focus-visible\):not\(:has\(\.Focusable\)\)\{background-color:#4B545D !important;background-image:radial-gradient\(circle at 7\.5px 9\.5px, #E0314A 1\.5px/, "any other focused element: the standard's row, no ring");
  assert.match(css, /\[data-core-pal-seen\]:is\(\.gpfocus,:focus-visible\)::before,[^{]*::after\{outline:none !important;box-shadow:none/);
  assert.match(css, /svg\[data-core-ink="steel"\] \*\{fill:#D6DCE4/);
  assert.equal(styles.PALETTE_SEEN_ATTR, load("coreUiDom.ts").PALETTE_SEEN_ATTRIBUTE);
  const sections = part(sheet({ header, mainmenu: { Menu: "_MM" }, appsection: { AppDetailsSectionContainer: "_AS" } }).css, "game-sections");
  assert.doesNotMatch(sections, /outline:2px solid/, "the crimson ring of 3.3.14 is gone (d4d0f1b)");
  const S = plain(load("coreGameView.ts").CORE_GAME_VIEW_STYLE);
  assert.deepEqual([S.button.background, S.button.color, S.button.radiusPx, S.button.focus.background, S.button.focus.bottomBarPx, S.button.focus.outline], ["#2A2F36", "#D6DCE4", 9, "#4B545D", 3, "none"]);
});

test("item 5: the game page's tab row gets Core's L1 / R1 keys beside the names; Steam's pills hidden", () => {
  const maps = { header, mainmenu: { Menu: "_MM" }, appdetails: { AppDetailsContainer: "_AC" }, tabbedpage: { GamepadTabbedPage: "_GTP", TabRow: "_TR", Tab: "_T", TabTitle: "_TT", Selected: "_S" }, library: { GamepadLibrary: "_L" } };
  const rule = part(sheet(maps).css, "game-screen-two");
  assert.match(rule, /\._AC[^{]*> :has\(> img:only-child\)\{display:none/, "Steam's white pills");
  // 3.4.19 (W19, the owner's decision): no L1 / R1 keys on a game page's tab row any more.
  assert.doesNotMatch(rule, /content:"L1"|content:"R1"/);
  assert.match(rule, /::before,[^{]*::after\{content:none !important;display:none !important\}/);
});

// ---- item 6: the trackpads as a mouse, then the D-pad --------------------------------------------------------------

test("item 6: navigation presses are edges of A/B/X/Y, bumpers, D-pad, View/Menu, L4/R4 or the stick leaving its centre", () => {
  const input = load("coreMenuInput.ts");
  const pad = (lower = 0, upper = 0, sx = 0, sy = 0) => ({ lower, upper, lx: 0, ly: 0, rx: 0, ry: 0, sx, sy });
  const DOWN = 1 << 11, A = 1 << 7, LB = 1 << 3, MENU = 1 << 14, STEAM = 1 << 13;
  assert.equal(input.navigationPress(pad(), pad(DOWN)), true, "D-pad down");
  assert.equal(input.navigationPress(pad(DOWN), pad(DOWN)), false, "held: once");
  assert.equal(input.navigationPress(pad(), pad(A)), true); assert.equal(input.navigationPress(pad(), pad(LB)), true); assert.equal(input.navigationPress(pad(), pad(MENU)), true);
  assert.equal(input.navigationPress(pad(), pad(STEAM)), false, "the Steam button is Steam's");
  assert.equal(input.navigationPress(pad(), pad(input.MENU_INPUT.RIGHT_PAD_CLICK | input.MENU_INPUT.RIGHT_PAD_TOUCH)), false, "a pad click is the pointer's");
  assert.equal(input.navigationPress(pad(), pad(0, input.MENU_INPUT.L4)), true, "L4 (A)");
  assert.equal(input.navigationPress(pad(), pad(0, 0, 0, -20000)), true, "the stick leaves its centre");
  assert.equal(input.navigationPress(pad(0, 0, 0, -20000), pad(0, 0, 0, -25000)), false, "already out");
  assert.equal(input.navigationPress(pad(), pad(0, 0, 4000, 0)), false, "inside the dead zone");
});

test("item 6: pointer mode starts with pad movement or a click and hands navigation back once, on the first press", () => {
  const input = load("coreMenuInput.ts");
  const step = (pointer, pointerUsed, navPress) => plain(input.pointerModeStep(pointer, { pointerUsed, navPress }));
  assert.deepEqual(step(false, true, false), { pointer: true, restore: false });
  assert.deepEqual(step(true, false, true), { pointer: false, restore: true }, "the first D-pad press restores");
  assert.deepEqual(step(false, false, true), { pointer: false, restore: false }, "no pointer use: Steam's own navigation, untouched");
  assert.deepEqual(step(true, true, true), { pointer: true, restore: false }, "the hand still on the pad");
  assert.equal(input.restoreTarget({ usable: true }, { usable: true }), "under", "the element under the pointer first");
  assert.equal(input.restoreTarget({ usable: false }, { usable: true }), "last");
  assert.equal(input.restoreTarget(undefined, undefined), "none");
});

test("item 6: the input loop calls pointerStarted once and restoreNavigation before a back button acts", () => {
  const input = load("coreMenuInput.ts");
  let handler; const calls = [];
  const stop = input.installMenuInput({
    input: () => ({ RegisterForControllerStateChanges: fn => { handler = fn; return { unregister() {} }; } }),
    enabled: () => true, runningAppId: () => 0,
    navController: () => ({ OnButtonActionInternal: (down, button) => calls.push(`nav ${button} ${down}`) }),
    send: async () => {}, now: () => 0, setTimer: () => 0,
    pointerStarted: () => calls.push("pointer"), restoreNavigation: () => calls.push("restore"),
  });
  const T = input.MENU_INPUT.LEFT_PAD_TOUCH, L4 = input.MENU_INPUT.L4;
  const packet = (ulButtons, ulUpperButtons, sLeftPadX) => ({ unControllerIndex: 0, ulButtons, ulUpperButtons, sLeftPadX, sLeftPadY: 0, sRightPadX: 0, sRightPadY: 0 });
  handler([packet(T, 0, 0)]); handler([packet(T, 0, 3000)]); handler([packet(T, 0, 6000)]);
  handler([packet(0, L4, 0)]);
  handler([packet(0, 0, 0)]); handler([packet(1 << 11, 0, 0)]);
  assert.deepEqual(calls, ["pointer", "restore", "nav 1 true", "nav 1 false"], "pointer once; restore before L4 acts; a later D-pad press is Steam's alone");
  stop();
});

test("item 6: the source resync makes Steam see the change the pin hid, and the hints stay the controller's", () => {
  const prompts = load("coreInputPrompts.ts");
  const sets = [];
  const source = { m_currentValue: { eActivationSourceType: 4, nActiveGamepadIndex: 0, nLastActiveGamepadIndex: 0 } };
  source.Set = function (value) { sets.push({ ...value }); this.m_currentValue = value; };
  const changes = [];
  const controller = { m_navigationSource: source, ChangeNavigationSource(type, index) { changes.push([type, index, this.m_navigationSource.m_currentValue.eActivationSourceType]); this.m_navigationSource.Set({ eActivationSourceType: type, nActiveGamepadIndex: index, nLastActiveGamepadIndex: index }); } };
  const host = { FocusNavController: controller };
  const undo = prompts.pinControllerPrompts(host);
  source.Set({ eActivationSourceType: 2, nActiveGamepadIndex: -1, nLastActiveGamepadIndex: 0 });
  assert.equal(source.m_currentValue.eActivationSourceType, 4, "the pin: the mouse becomes the controller");
  sets.length = 0;
  const done = plain(prompts.resyncControllerSource(host));
  assert.deepEqual(done, ["pointer source restored", "ChangeNavigationSource(controller)"]);
  assert.deepEqual(changes, [[4, 0, 2]], "Steam's change ran from the mouse source to the controller");
  assert.equal(source.m_currentValue.eActivationSourceType, 4, "ends on the controller");
  undo();
  assert.deepEqual(plain(prompts.resyncControllerSource(host)), [], "without the pin: nothing to do");
});

test("item 6: the restore focuses Big Picture, then the element under the pointer, else the last focused one; one note", () => {
  const restore = load("coreNavRestore.ts");
  const listeners = {};
  const focused = [];
  const mk = (name, rect = { width: 10, height: 10 }) => ({ name, isConnected: true, getBoundingClientRect: () => rect, focus: () => focused.push(name), closest() { return this; } });
  const button = mk("button"), last = mk("last");
  const doc = {
    body: {}, documentElement: {}, hasFocus: () => false, contains: () => true,
    addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {},
    querySelector: sel => sel === ".gpfocus" ? last : null, activeElement: null,
    elementFromPoint: (x, y) => x === 100 && y === 50 ? button : null,
  };
  let windowFocused = 0;
  const host = { SteamUIStore: { WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: { document: doc, focus: () => { windowFocused++; } } } } } };
  const notes = [];
  const nav = restore.installNavRestore(host, line => notes.push(line));
  nav.pointerStarted();
  listeners.mousemove({ clientX: 100, clientY: 50 });
  assert.deepEqual(plain(nav.restoreNavigation()), ["Big Picture focused", "focus under the pointer"]);
  assert.equal(windowFocused, 1); assert.deepEqual(focused, ["button"]);
  nav.pointerStarted();
  listeners.mousemove({ clientX: 5, clientY: 5 });
  nav.restoreNavigation();
  assert.deepEqual(focused, ["button", "last"], "empty space under the pointer: back where it was");
  assert.match(notes[0], /^\[Core\] gamepad navigation back after the trackpads: Big Picture focused, focus under the pointer$/);
  assert.equal(restore.usableTarget(mk("hidden", { width: 0, height: 0 }), doc), false, "never an element that is not drawn");
  assert.equal(restore.usableTarget(doc.body, doc), false, "never the page itself");
  assert.match(source("index.tsx"), /pointerStarted: \(\) => navRestore\?\.pointerStarted\(\),\s*restoreNavigation: \(\) => \{ navRestore\?\.restoreNavigation\(\); \},/);
});
