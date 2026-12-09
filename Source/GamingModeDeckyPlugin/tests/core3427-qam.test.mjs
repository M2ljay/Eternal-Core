// Eternal Core 3.4.27 (agent m4/3427-qam; queue AV1, AV2, AV11). AV1: the Power menu's confirm is a dialog the controller
// drives (focus on it, D-pad between its two buttons, A presses, B cancels back to the row) and the menu opens without a
// second Starfield popping in or the opening focus animating. AV2 lives in the agent (MarkIII.Tests Core3427QamTests.cs);
// here only that the test project compiles it. AV11: Quick Access > Core's one Brightness slider (the TV's, else the
// software brightness), "Volume", Display and TV picture as one row and one pane, and the panel scrolling with the
// controller (no scroll panel of its own inside Steam's tab).
// Selectors are proven against tour 3.4.25 (ui-tour-3.4.25-20261208-230046) 81-power-menu.json (div.core-power-list
// [data-core-power-list] inside the context menu div.oZw50c4oJ6-r0HP8UWv25, the host canvas
// canvas[data-core-ui-stars="power-menu"] beside the list's div.core-power-backdrop) and the full snapshot
// core-ui-snapshot-20261208-231133.json (qamContent: Steam's tab div._1QO7bWVxsVONFdHDAJGCtF, overflow hidden auto, around
// div.ph-controls.ph-controls-quick, which held Core's ScrollPanel div._29WypCpglgRKsR_fMPsoFX and div.qsRedesign, both
// overflow hidden auto). Source regexes normalise CRLF first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const q = loadTs("coreQam3427.ts", {}, cache);
const quick = loadTs("coreQuickPanel.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const motion = loadTs("coreMotion3425.ts", {}, cache);

// ---- AV1 ----

const ELEMENT = Symbol("element");
function fakeReact() {
  const hooks = { values: [], index: 0, effects: [] };
  const React = {
    Fragment: Symbol.for("fragment"),
    createElement: (type, props, ...children) => ({ $$el: ELEMENT, type, key: props?.key ?? null,
      props: { ...(props ?? {}), ...(children.length ? { children: children.length === 1 ? children[0] : children } : {}) } }),
    isValidElement: value => !!value && value.$$el === ELEMENT,
    cloneElement: (element, props) => ({ ...element, key: props?.key ?? element.key, props: { ...element.props, ...(props ?? {}) } }),
    useState: initial => { const at = hooks.index++; if (!(at in hooks.values)) hooks.values[at] = initial; return [hooks.values[at], next => { hooks.values[at] = typeof next === "function" ? next(hooks.values[at]) : next; }]; },
    useRef: initial => { const at = hooks.index++; if (!(at in hooks.values)) hooks.values[at] = { current: initial }; return hooks.values[at]; },
    useCallback: fn => { const at = hooks.index++; if (!(at in hooks.values)) hooks.values[at] = fn; return hooks.values[at]; },
    useLayoutEffect: fn => { hooks.effects.push(fn); },
  };
  return { React, hooks, render: (component, props) => { hooks.index = 0; hooks.effects = []; return component(props); } };
}
const WORDS = { power: "Power", sleepSub: "s", restartSub: "r", turnOffSub: "t", desktopSub: "d", confirmRestart: "Confirm Restart?", confirmTurnOff: "Confirm Turn off?", cancel: "Cancel" };
const kids = node => (Array.isArray(node?.props?.children) ? node.props.children : [node?.props?.children]).flat().filter(Boolean);

test("AV1: Restart's confirm is a dialog: it stands alone, its confirm button takes the focus, B cancels back to Restart", () => {
  const { React, hooks, render } = fakeReact();
  const power = loadTs("powerMenuPatch.ts", { "./decky": { SP_REACT: React, DFL: { MenuItem: "MenuItem", Focusable: "Focusable", DialogButton: "DialogButton" } }, "./coreNotes": { coreNote: () => {} } }, new Map());
  const calls = [];
  const rows = [{ kind: "sleep", label: "Sleep", action: () => calls.push("sleep") }, { kind: "restart", label: "Restart", action: () => calls.push("restart") },
    { kind: "shutdown", label: "Turn off", action: () => calls.push("shutdown") }, { kind: "desktop", label: "Switch to Desktop Mode", action: () => calls.push("desktop") }];
  const props = { rows, words: WORDS, menuItem: "MenuItem" };
  let tree = render(power.StarfieldPowerList, props);
  assert.equal(typeof tree.props.ref, "function", "the list's ref");
  assert.equal(kids(tree).filter(child => child.props?.["data-core-power-row"] || child.type === "MenuItem").length, 4, "four rows at rest");
  kids(tree).find(child => child.props?.["data-core-power-row"] === "restart").props.onActivate();
  tree = render(power.StarfieldPowerList, props);
  const confirm = kids(tree).find(child => child?.props?.className === "core-power-confirm");
  assert.ok(confirm, "the confirm is up");
  assert.equal(confirm.props.role, "alertdialog");
  assert.equal(confirm.props["flow-children"], "row", "D-pad Left/Right between its buttons");
  assert.equal(kids(tree).filter(child => child.props?.["data-core-power-row"] || child.type === "MenuItem").length, 0, "no row beside it: the D-pad cannot leave it");
  const [title, go, cancel] = kids(confirm);
  assert.equal(title.props.children, "Confirm Restart?");
  assert.equal(go.props.autoFocus, true, "focus on the confirm button");
  assert.equal(cancel.props.autoFocus, undefined);
  assert.equal(typeof go.props.onCancelButton, "function", "B on either button cancels");
  assert.equal(typeof cancel.props.onCancelButton, "function");
  // The commit puts the DOM focus on the confirm button (Steam ignores autoFocus inside an open menu).
  const dom = new JSDOM(`<div class="core-power-list"><div class="core-power-confirm"><button class="core-power-confirm-go">Restart</button><button class="core-power-confirm-cancel">Cancel</button></div></div>`);
  const list = dom.window.document.querySelector(".core-power-list");
  hooks.values.find(value => value && typeof value === "object" && "current" in value && value.current === null).current = list;
  hooks.effects.forEach(effect => effect());
  assert.equal(dom.window.document.activeElement?.className, "core-power-confirm-go");
  let stopped = false;
  go.props.onCancelButton({ stopPropagation: () => { stopped = true; } });
  assert.ok(stopped, "B stops there (the menu stays open)");
  tree = render(power.StarfieldPowerList, props);
  assert.ok(!kids(tree).some(child => child?.props?.className === "core-power-confirm"), "cancelled");
  assert.equal(kids(tree).find(child => child?.props?.["data-core-power-row"] === "restart").props.autoFocus, true, "back on Restart");
  assert.equal(calls.length, 0, "nothing ran");
  kids(tree).find(child => child?.props?.["data-core-power-row"] === "shutdown").props.onActivate();
  tree = render(power.StarfieldPowerList, props);
  kids(kids(tree).find(child => child?.props?.className === "core-power-confirm"))[1].props.onClick();
  assert.deepEqual(calls, ["shutdown"], "A on the confirm button runs Steam's action");
});

test("AV1: focusInside takes the focus now and holds it over the next frames", () => {
  const dom = new JSDOM(`<button id="other">x</button><div id="root"><button class="go">Go</button></div>`);
  const doc = dom.window.document;
  const frames = [];
  assert.equal(q.focusInside(doc.getElementById("root"), ".go", run => frames.push(run)), true);
  assert.equal(doc.activeElement.className, "go");
  doc.getElementById("other").focus();
  while (frames.length) frames.shift()();
  assert.equal(doc.activeElement.className, "go", "taken back when Steam moved it away for a frame");
  assert.equal(q.focusInside(doc.getElementById("root"), ".missing", () => {}), false);
  assert.equal(q.focusInside(null, ".go", () => {}), false);
});

test("AV1: the rows' focus transition starts only after the user moves inside the list", () => {
  const dom = new JSDOM(`<button id="outside">x</button><div class="core-power-list"><div tabindex="0" id="a"></div><div tabindex="0" id="b"></div></div>`);
  const doc = dom.window.document;
  const list = doc.querySelector(".core-power-list");
  const stop = q.watchPowerMoves(list);
  doc.getElementById("outside").focus();
  doc.getElementById("a").focus();
  assert.equal(list.hasAttribute(q.POWER_MOVED_ATTRIBUTE), false, "Steam's opening focus does not count");
  doc.getElementById("b").focus();
  assert.equal(list.hasAttribute(q.POWER_MOVED_ATTRIBUTE), true, "the first move inside the list does");
  stop();
  assert.equal(typeof q.watchPowerMoves(null), "function");
});

test("AV1: one Starfield and no opening focus animation, from the motion sheet (no has-selector, no substring class)", () => {
  const css = q.POWER_3427_CSS;
  assert.match(css, /html\[data-core-power-open\] canvas\[data-core-ui-stars="power-menu"\],html\[data-core-power-open\] canvas\[data-core-ui-stars="power-menu-screen"\]\{display:none!important\}/);
  assert.match(css, /\.core-power-list:not\(\[data-core-power-moved\]\) > \*[^{]*\{transition:none!important;animation:none!important\}/);
  for (const sheet of [css, q.QAM_3427_CSS]) { assert.doesNotMatch(sheet, /:has\(/); assert.doesNotMatch(sheet, /\[class\*=/); }
  assert.ok(motion.MOTION_CSS.includes(q.QAM_3427_CSS), "rides in Core's motion sheet");
  // The host ids are the ones Core's host loop stamps (coreUiStyles.ts CORE_UI_HOSTS).
  const styles = source("coreUiStyles.ts");
  for (const id of q.POWER_HOST_STARS) assert.match(styles, new RegExp(`\\{ id: "${id}",`));
  const patch = source("powerMenuPatch.ts");
  assert.match(patch, /import \{ focusInside, watchPowerMoves \} from "\.\/coreQam3427"; \/\/ 3\.4\.27 \(AV1\)/);
  assert.match(patch, /ref: attachList \},/, "one stable ref for the list");
});

test("AV1: the tour checks the confirm's focus and the single Starfield", () => {
  assert.deepEqual(plain(checks.powerConfirmVerdict({ open: false, focusInside: false, rowsShown: 4 })), []);
  assert.equal(checks.powerConfirmVerdict({ open: true, focusInside: false, rowsShown: 0 })[0].ok, false);
  assert.equal(checks.powerConfirmVerdict({ open: true, focusInside: true, rowsShown: 2 })[0].ok, false);
  assert.equal(checks.powerConfirmVerdict({ open: true, focusInside: true, rowsShown: 0 })[0].ok, true);
  const dom = new JSDOM(`<html data-core-power-open="1"><head><style>${q.POWER_3427_CSS}</style></head><body>
    <div class="core-power-list" data-core-power-list="starfield"><div class="core-power-confirm" data-core-power-confirm="restart"><button class="core-power-confirm-go">R</button></div></div>
    <canvas data-core-ui-stars="power-menu"></canvas></body></html>`);
  const doc = dom.window.document;
  for (const el of doc.querySelectorAll("[data-core-power-list],[data-core-power-confirm]")) el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 100, bottom: 50, width: 100, height: 50 });
  doc.querySelector(".core-power-confirm-go").focus();
  const results = checks.checks3427Qam(doc);
  assert.deepEqual(plain(results.filter(r => r.id === "powerConfirm" || r.id === "powerStars")).map(r => [r.id, r.ok]), [["powerConfirm", true], ["powerStars", true]]);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3427Qam\(doc\), \/\/ 3\.4\.27 \(agent m4\/3427-qam: AV1, AV11\)/, "wired into the page checks");
});

// ---- AV2 (agent side; MarkIII.Tests Core3427QamTests.cs runs it) ----

test("AV2: the agent's TV wake is compiled into the Linux test project and the plugin never touches the pairing", () => {
  const csproj = readFileSync(join(here, "..", "..", "MarkIII.Tests", "MarkIII.Tests.csproj"), "utf8");
  assert.match(csproj, /<Compile Include="\.\.\/GamingModeAgent\/GamingMode\.Services\/TvWake\.cs" Link="TvWake\.cs" \/>/);
  assert.match(readFileSync(join(here, "..", "..", "MarkIII.Tests", "Program.cs"), "utf8"), /await Core3427QamTests\.Run\(Check\);/);
  for (const file of ["coreQam3427.ts", "ControlCenter.tsx"]) assert.doesNotMatch(source(file), /tv-pairing|client-key|clientKey/i, file);
});

// ---- AV11 ----

test("AV11: one Brightness slider: the paired TV's, else the software brightness; nothing while the TV is still read", () => {
  const software = { available: true, level: 70 };
  assert.deepEqual(plain(q.quickBrightness({ tvPaired: true, tvLevel: 99, tvPath: "tv", software })), { source: "tv", level: 99 });
  assert.deepEqual(plain(q.quickBrightness({ tvPaired: true, tvLevel: 57.4, tvPath: "windows-sdr", software })), { source: "windows-sdr", level: 57 });
  assert.equal(q.quickBrightness({ tvPaired: true, tvLevel: null, software }), null, "no slider that jumps from one source to the other");
  assert.deepEqual(plain(q.quickBrightness({ tvPaired: true, tvLevel: null, tvFailed: true, software })), { source: "software", level: 70 }, "the TV never answered");
  assert.deepEqual(plain(q.quickBrightness({ tvPaired: false, tvLevel: null, software })), { source: "software", level: 70 });
  assert.equal(q.quickBrightness({ tvPaired: false, tvLevel: null, software: { available: false, level: 0 } }), null);
  assert.deepEqual(plain(q.quickBrightness({ tvPaired: false, tvLevel: 140, software: { available: true, level: 140 } })), { source: "software", level: 100 });
});

test("AV11: the sliders are named Volume and Brightness in Core's twelve languages", () => {
  assert.equal(q.quickSliderLanguages.length, 12);
  assert.deepEqual(plain(q.quickSliderWords("en")), { volume: "Volume", brightness: "Brightness", tvPicture: "TV picture" });
  assert.equal(q.quickSliderWords("de-DE").brightness, "Helligkeit");
  assert.deepEqual(plain(q.quickSliderWords("ua")), plain(q.quickSliderWords("uk")));
  assert.deepEqual(plain(q.quickSliderWords("xx")), plain(q.quickSliderWords("en")));
  for (const language of q.quickSliderLanguages) {
    const words = q.quickSliderWords(language);
    for (const key of ["volume", "brightness", "tvPicture"]) { assert.ok(words[key], `${language}.${key}`); assert.doesNotMatch(words[key], /Playhub|OLED|TV brightness/i, `${language}.${key}`); }
  }
});

test("AV11: Display and TV picture are one row; the Brightness row stands without a TV; it all still fits", () => {
  assert.ok(!quick.QUICK_ROWS.includes("tv"), "TV picture is no row of its own");
  const none = { updates: false, jarvis: false, toggles: false, overlay: false, perGame: false };
  assert.ok(quick.quickRows({ ...none, brightness: true }).includes("brightness"), "the software brightness without a TV");
  assert.ok(!quick.quickRows({ ...none, tv: false }).includes("brightness"));
  assert.ok(quick.quickRows({ ...none, tv: true }).includes("brightness"), "a paired TV alone, as before");
  assert.ok(quick.quickRows({ ...none, display: false, tv: true }).includes("display"), "the TV's picture alone opens Display");
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true, brightness: true });
  for (const [height, scale] of [[1080, quick.TV_SCALE], [2160, 2 * quick.TV_SCALE]]) assert.ok(quick.fitsOnScreen(tallest, height, scale), `${height}`);
  assert.equal(q.displayAndPictureValue("4K · 120", "Game"), "4K · 120 · Game");
  assert.equal(q.displayAndPictureValue("", "Game"), "Game");
  assert.equal(q.displayAndPictureValue("4K · 120", ""), "4K · 120");
});

test("AV11: the panel as drawn: Volume, Brightness, one Display row and pane, no TV brightness or OLED slider left", () => {
  const center = source("ControlCenter.tsx");
  assert.equal((center.match(/label=\{sliderWords\.volume\}/g) ?? []).length, 2, "TV volume and Windows' volume are both \"Volume\"");
  assert.match(center, /data-core-quick-volume="brightness" data-core-brightness-source=\{brightness\.source\}>\s*<div className="ph-quick-slider" data-core-quick-toggle="brightness">\s*<SliderField bottomSeparator="none" label=\{sliderWords\.brightness\}/);
  assert.match(center, /if \(brightness\.source === "software"\) \{ try \{ parts\.quick\.brightness\?\.set\?\.\(level\); \}/);
  assert.match(center, /setTvBrightness\(level\);/, "the TV's route (core_tv_picture_set, the agent picks backlight on the C9)");
  assert.doesNotMatch(center, /label=\{ac12\.tvBrightness\}|label=\{words\.oled\}|data-core-quick-toggle="oled"|data-core-quick-toggle="tv-brightness"/);
  assert.doesNotMatch(center, /row\("tv",/, "no TV picture row");
  assert.doesNotMatch(center, /function TvPicturePane\(/);
  assert.match(center, /\{tv \? <TvPictureModes locale=\{locale\} onPicture=\{onPicture\} \/> : null\}/, "TV picture's modes inside Display");
  assert.match(center, /if \(\(pane === "display" \|\| pane === "tv"\) && \(display \|\| tvPaired\)\) return <DisplayPane/);
  assert.match(center, /displayAndPictureValue\(display \? displayRowValue\(display\) \|\| displayValue\(display, tvWords\) : "", tvPaired \? pictureValue : ""\)/);
  const parts = source("quickSettings/index.tsx");
  assert.match(parts, /brightness: \{ available: dimmer\.available === true, level: dimmerToBrightness\(dimmer\.level\), set: onBrightness \} \}/);
});

test("AV11: the panel scrolls with the controller: no scroll panel of its own in Quick Access, the focus followed", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /<PanelScroller quick=\{origin === "qam" && view === "qam"\}><Focusable flow-children="column">/);
  assert.match(center, /function PanelScroller\(\{ quick, children \}[^)]*\) \{\s*return quick \? <>\{children\}<\/> : <ScrollPanel>\{children\}<\/ScrollPanel>;/);
  assert.match(center, /\.ph-controls \.qsRedesign\.qsRedesign\{overflow-x:clip!important;overflow-y:visible!important\}/);
  assert.match(center, /const stopFollow=followQuickFocus\(onboardingRoot\.current\);/);
  // The distance to scroll.
  const view = { top: 100, bottom: 700 };
  assert.equal(q.quickScrollDelta({ top: 300, bottom: 350 }, view), 0, "already shown");
  assert.equal(q.quickScrollDelta({ top: 690, bottom: 740 }, view), 740 - (700 - q.QUICK_SCROLL_PAD), "below the fold: down by what is hidden");
  assert.equal(q.quickScrollDelta({ top: 60, bottom: 110 }, view), 60 - (100 + q.QUICK_SCROLL_PAD), "above: up");
  assert.equal(q.quickScrollDelta({ top: 50, bottom: 900 }, view), 50 - 112, "taller than the view: its top");
  assert.equal(q.quickScrollDelta({ top: NaN, bottom: 1 }, view), 0);
  // Following the focus in a DOM (rects given by hand: jsdom does no layout).
  const dom = new JSDOM(`<div id="tab" style="overflow-y:auto"><div class="ph-controls" id="root"><button id="low">Low</button></div></div>`);
  const doc = dom.window.document, tab = doc.getElementById("tab");
  tab.getBoundingClientRect = () => ({ top: 100, bottom: 700, left: 0, right: 300 });
  doc.getElementById("low").getBoundingClientRect = () => ({ top: 720, bottom: 772, left: 0, right: 300 });
  tab.scrollTop = 0;
  const stop = q.followQuickFocus(doc.getElementById("root"));
  doc.getElementById("low").focus();
  assert.equal(tab.scrollTop, 772 - (700 - q.QUICK_SCROLL_PAD));
  stop();
});

test("AV11: the tour checks the sliders and the scroller", () => {
  assert.deepEqual(plain(checks.quickSlidersVerdict({ panel: false, brightness: 0, old: [], tvRow: false })), []);
  assert.equal(checks.quickSlidersVerdict({ panel: true, brightness: 1, old: ["tv-brightness"], tvRow: false })[0].ok, false);
  assert.equal(checks.quickSlidersVerdict({ panel: true, brightness: 2, old: [], tvRow: false })[0].ok, false);
  assert.equal(checks.quickSlidersVerdict({ panel: true, brightness: 1, old: [], tvRow: true })[0].ok, false);
  assert.equal(checks.quickSlidersVerdict({ panel: true, brightness: 1, old: [], tvRow: false })[0].ok, true);
  const dom = new JSDOM(`<div class="ph-controls ph-controls-quick"><div class="scroll" style="overflow-y:auto"></div></div>`);
  const doc = dom.window.document;
  doc.querySelector(".ph-controls").getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 500 });
  assert.equal(checks.checks3427Qam(doc).find(r => r.id === "quickScroller").ok, false, "a nested scroller is found");
  doc.querySelector(".scroll").style.overflowY = "visible";
  assert.equal(checks.checks3427Qam(doc).find(r => r.id === "quickScroller").ok, true);
});
