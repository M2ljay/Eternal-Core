// Eternal Core 3.4.13 polish: what the 3.4.13 UI Tour and Vonn's photo of its results showed (docs/eternal/CORE-UI.md
// "3.4.13 polish").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const styles = loadTs("coreUiStyles.ts");
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";

// coreUi.ts with every import but the stylesheet module stubbed (only its pure helpers are exercised here).
function loadCoreUi() {
  const compilerOptions = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React };
  const exports = {};
  const code = ts.transpileModule(source("coreUi.ts"), { compilerOptions }).outputText;
  vm.runInNewContext(code, { exports, require: name => name === "./coreUiStyles" ? styles : {}, Map, Set, WeakMap, WeakSet, Array, Object, JSON, Math, Number, String, RegExp, Date,
    Promise, setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {}, console, window: {}, performance: { now: () => 0 } });
  return exports;
}

test("1. the UI Tour's results are a Core dialog: Steam's frame cleared, black + Starfield, Core chips, rows and buttons", () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /<div className="core-tour" ref=\{box\} \{\.\.\.\{ \[CORE_OWN_DIALOG_ATTRIBUTE\]: "ui-tour" \}\}>/);
  assert.match(panel, /background: "transparent", boxShadow: "none" \}\}>/, "the ModalRoot paints nothing of its own");
  assert.match(source("CoreRestartPrompt.tsx"), /\[CORE_OWN_DIALOG_ATTRIBUTE\]: "restart"/, "the restart prompt is one of Core's own dialogs too");
  const css = panel.slice(panel.indexOf("export const resultsCss"), panel.indexOf("function statusWord"));
  // 3.4.19 (W1): never past the window (the margin from coreUiTourFit.ts; the dialog is also measured once drawn).
  assert.match(css, /^\.core-tour\{[^\n]*background:\$\{CORE\.black\}[^\n]*max-height:calc\(100vh - \$\{2 \* RESULTS_MARGIN_PX\}px\)[^\n]*border:\$\{L\.borderPx\}px solid \$\{CORE\.gunmetalRaised\}/m, "black, never past the window, a gunmetal edge");
  assert.match(css, /^\.core-tour \.core-tour-list\{[^\n]*flex:1 1 auto[^\n]*min-height:0/m, "the list takes what is left and scrolls");
  assert.doesNotMatch(css, /52vh/, "no fixed list height that pushed the buttons out of the frame");
  assert.match(css, /^\.core-tour \.core-tour-row\{[^\n]*border-radius:\$\{CORE_RADII\.control\}px/m);
  assert.match(css, /core-tour-row\.gpfocus,\.core-tour \.core-tour-row:focus\{\$\{coreFocus\("row"/);
  // 3.4.19 (W1): Core's primary buttons: gunmetal at rest, crimson with the short white line only on focus.
  assert.match(css, /\$\{corePrimaryCss\("\.core-tour \.core-tour-actions \.DialogButton", \["\.core-tour \.core-tour-actions \.DialogButton\.gpfocus"/);
  // The sheet: Steam's dialog plate never paints around a Core dialog, and its frame is cleared.
  const sheet = part(styles.buildCoreUiCssSource({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", Title: "_TI" } }, {}).css, "steam-dialogs");
  assert.match(sheet, /\.ModalPosition_Content:not\(:has\(\[data-core-own-dialog\]\)\) \.DialogContent:not\(#core-ui-boost\)\{background-color:#1A1D21/);
  assert.match(sheet, /\.ModalPosition_Content:has\(\[data-core-own-dialog\]\):not\(#core-ui-boost\)[,{]/);
  assert.equal(styles.CORE_OWN_DIALOG_ATTRIBUTE, "data-core-own-dialog");
});

test("1. status chips: Core's status colours, tinted and outlined; a zero count dimmed", () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /unchanged: CORE\.ok,\n  changed: CORE\.warning,\n  new: CORE\.steel,\n  failed: CORE\.crimsonText,\n  skipped: CORE\.hint,/);
  assert.match(panel, /const tone = count === 0 \? CORE\.hint : STATUS_TONE\[status\];/, "Failed 0 never reads as an alarm");
  assert.doesNotMatch(panel, /STATUS_STYLE/, "no solid fills left");
});

test("2. tab plates are focus only: no :hover on any tab row; the probe leaves no transition behind", () => {
  const css = styles.libraryTabCss({ scopes: ["html[data-core-ui] ._L"], tab: ["._T"], selected: ["._T._S"], title: ["._Ti"], row: ["._R"] });
  assert.ok(!css.includes(":hover"), "no hover state at all in the tab rows' rule");
  // 3.4.19 (W14a): a tab row's marker is drawn from the open tab alone: the focus adds no plate.
  assert.doesNotMatch(css, /._T:is\(.gpfocus\) ._Ti\{background-color:#4B545D/);
  assert.match(css, /._T:is\(.gpfocus\) ._Ti\{background-color:transparent/);
  assert.match(css, /._T._S ._Ti::after\{opacity:1 !important;background-color:#E0314A/, "the open tab keeps its crimson line");
  const snap = source("coreUiSnapshot.ts");
  const fin = snap.slice(snap.indexOf("export function probeFocus"), snap.indexOf("export function settleProbe"));
  assert.ok(fin.indexOf('classList?.remove?.("gpfocus")') < fin.indexOf("settleProbe(element, view)") && fin.indexOf("settleProbe(element, view)") < fin.indexOf("sheet?.remove?.()"),
    "the rest look is computed after the focus class goes and before the transitions-off sheet goes");
  const probe = loadTs("coreUiSnapshot.ts", { "./decky": {} });
  const reads = [];
  const leaf = { children: [] }, root = { children: [leaf] };
  assert.equal(probe.settleProbe(root, { getComputedStyle: (node, pseudo) => { reads.push([node === root ? "root" : "leaf", pseudo]); return { backgroundColor: "", color: "", opacity: "" }; } }), 2);
  assert.deepEqual(reads, [["root", null], ["root", "::before"], ["root", "::after"], ["leaf", null], ["leaf", "::before"], ["leaf", "::after"]]);
});

test("3. Home's screen two can always reach the top; a page resting with screen one cut is moved", () => {
  const ui = loadCoreUi();
  const style = {};
  const two = { style: { setProperty: (k, v, p) => { style[k] = [v, p]; } }, setAttribute: (k, v) => { style[k] = v; }, getBoundingClientRect: () => ({ top: 600 }) };
  const scroller = { scrollTop: 0, scrollHeight: 1000, clientHeight: 758, getBoundingClientRect: () => ({ top: 0 }) };
  assert.equal(ui.screenTwoGoal(scroller, two), 600);
  assert.deepEqual(style["min-height"], ["758px", "important"], "too short to reach: screen two gets the scroller's height");
  const roomy = { ...scroller, scrollHeight: 2000 };
  const untouched = {};
  ui.screenTwoGoal(roomy, { ...two, style: { setProperty: (k, v) => { untouched[k] = v; } } });
  assert.deepEqual(untouched, {}, "room enough: nothing written");
  const at = { twoTop: 600, maxTop: 900, rowTop: 420, band: 52 };
  assert.equal(ui.homeSnapTarget({ ...at, scrollTop: 0 }), undefined, "screen one at the top");
  assert.equal(ui.homeSnapTarget({ ...at, scrollTop: 600 }), undefined, "screen two at the top");
  assert.equal(ui.homeSnapTarget({ ...at, scrollTop: 300 }), undefined, "the row whole below the band");
  assert.equal(ui.homeSnapTarget({ ...at, scrollTop: 450 }), 600, "the row cut: screen two to the top");
  assert.equal(ui.homeSnapTarget({ ...at, maxTop: 500, scrollTop: 450 }), 368, "cannot reach: back until the row is whole");
  const wiring = source("coreUi.ts");
  assert.match(wiring, /const goal = screenTwoGoal\(scroller, two\);\n\s+smoothScroll\(scroller, goal\);/);
  assert.match(wiring, /doc\.addEventListener\("scroll", onScroll, true\);/);
  assert.match(source("CoreUiTourPanel.tsx"), /if \(scroller && scroller\.contains\(two\)\) \{ scroller\.scrollTop = screenTwoGoal\(scroller, two\); return; \}/);
});

test("4. Search: rows only as tall as the capsule, the Library's spacing between them", () => {
  const maps = { searchresults: { GamepadSearch: "_GS", ResultsRow: "_RR", ResultTemplate: "_RT", ResultTemplateImage: "_RTI" }, tabbedpage: { TabCount: "_TC" } };
  const css = part(styles.buildCoreUiCssSource(maps, {}).css, "search-pages");
  assert.match(css, /_RT:not\(#core-ui-boost\)\{height:auto !important;min-height:0 !important;margin-bottom:0 !important;padding-bottom:0 !important\}/);
  assert.match(css, new RegExp(`_RR:not\\(#core-ui-boost\\)\\{height:auto !important;min-height:0 !important;margin-top:0 !important;margin-bottom:0 !important;padding-top:${styles.SEARCH_ROW_LIFT_ROOM_PX}px !important;padding-bottom:${styles.SEARCH_ROW_GAP_PX - styles.SEARCH_ROW_LIFT_ROOM_PX}px`));
  assert.equal(styles.SEARCH_ROW_GAP_PX, 40);
  assert.ok(styles.SEARCH_ROW_LIFT_ROOM_PX >= styles.CORE_TILE_FOCUS.liftPx + 5, "room for the lift and the ring");
});

test("5. Task manager: cards at the top, Running now right under them; Core's card draws Core's emblem", () => {
  // 3.4.17 (G8): Task manager is a page of Steam Settings > Core (CoreTaskManager.tsx): the open apps' cards first, then
  // Running now right under them.
  const page = source("CoreTaskManager.tsx");
  assert.ok(page.indexOf('data-core-task-rail=""') < page.indexOf("{words.running}"), "cards first, Running now under them");
  assert.match(page, /\{art \? <img src=\{art\} alt="" \/> : core \? <CoreEmblem size=\{56\} \/> :/);
  const tasks = loadTs("dashboardTasks.ts");
  assert.equal(tasks.isCoreProcess("Playhub"), true);
  assert.equal(tasks.isCoreProcess("Playhub.exe"), true);
  assert.equal(tasks.isCoreProcess("brave"), false);
  assert.equal(tasks.isCoreProcess("GamingMode"), false);
});

// 3.4.20 (X22, Gemini's toast spec, approved): the top hairline of 3.4.13 gives way to a 3 px full-height crimson bar at
// the card's left (a flat strip, no focus caps: it reads as the card's edge, not a focused row).
test("6. toasts: Core's accent is a 3 px full-height left bar (the toast window and Steam's toast)", () => {
  const ps = readFileSync(join(here, "..", "quick_settings", "helper", "core_toast.ps1"), "utf8").replace(/\r\n/g, "\n");
  // 3.5.1 (Mark V pill): the bar is 4 px and inset from the card's edge.
  assert.match(ps, /\$accent\.Width = \[Math\]::Max\(3, \[Math\]::Round\(4 \* \$px\)\)/);
  assert.match(ps, /\$accent\.HorizontalAlignment = "Left"; \$accent\.VerticalAlignment = "Stretch"/);
  const css = part(styles.buildCoreUiCssSource({ toasttemplates: { ShortTemplate: "_ST", StandardTemplate: "_STD", Title: "_TI", Body: "_BO" } }, {}).css, "toasts");
  assert.doesNotMatch(css, /radial-gradient/, "a flat strip, no round caps");
  assert.match(css, /background-size:3px 100% !important;background-position:0 0 !important/);
});
