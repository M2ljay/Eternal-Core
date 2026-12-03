import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import vm from "node:vm";
import ts from "typescript";
import { JSDOM } from "jsdom";

// Eternal Core (docs/eternal/DECKY-4.md): every lookup converted for Decky 4 runs against two Steam pages. The
// webpack-shaped page is stable Steam under Decky 3: class strings keep their readable names (gamepadui_Startup_3xkQ)
// and the class map's values contain them. The ES-module-shaped page is the November 2026 beta under Decky 4: the same
// class-map keys map to hashed names (_s7Qp) and no readable fragment is left in the DOM. Fake data only.

function load(file, context = {}) {
  const exports = {};
  const code = ts.transpileModule(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  }).outputText;
  vm.runInNewContext(code, { exports, Proxy, Reflect, Map, Set, Array, Object, JSON, String, RegExp, ...context });
  return exports;
}

const steamModules = load("steamModules.ts");
const classSelectorsModule = load("classSelectors.ts");

// The two Steam pages' class maps (what DFL.classMap holds on each loader).
const WEBPACK_MAPS = [
  { Startup: "gamepadui_Startup_3xkQ", StartupMovie: "gamepadui_StartupMovie_1aB2c" },
  { GuidedTour: "guidedtour_GuidedTour_9Kd2s" },
  { DropDownControlButton: "gamepaddialog_DropDownControlButton_2xYz1", Field: "gamepaddialog_Field_S-_La" },
  { Clock: "_1HhLUvHH6BZLIOyOE80TVh" },
];
const MODULE_MAPS = [
  { Startup: "_s7Qp", StartupMovie: "_m2Lk" },
  { GuidedTour: "_g4Tr" },
  { DropDownControlButton: "_d9Wx", Field: "_f1Ee" },
  { Clock: "_c5Hh" },
];
const decky3 = () => ({ classMap: WEBPACK_MAPS, findModule() {}, findModuleExport() {} });
const decky4 = () => ({ classMap: MODULE_MAPS, findModule() {}, findModuleExport() {}, findVar() {}, findScope() {}, moduleScopes: new Map() });

// What index.tsx builds: decky.ts's DFL (withModuleFallbacks) -> coreClassSelectors -> checkedClassSelectors.
function rewriterFor(ui, dom) {
  const dfl = steamModules.withModuleFallbacks(ui);
  return classSelectorsModule.checkedClassSelectors(css => dfl.coreClassSelectors?.(css) ?? css, dom.window.document);
}

const CLIENTS = [
  { name: "webpack (stable Steam, Decky 3)", ui: decky3, cls: { startup: "gamepadui_Startup_3xkQ", tour: "guidedtour_GuidedTour_9Kd2s", dropdown: "gamepaddialog_DropDownControlButton_2xYz1", field: "gamepaddialog_Field_S-_La", clock: "_1HhLUvHH6BZLIOyOE80TVh" } },
  { name: "ES modules (Steam beta, Decky 4)", ui: decky4, cls: { startup: "_s7Qp", tour: "_g4Tr", dropdown: "_d9Wx", field: "_f1Ee", clock: "_c5Hh" } },
];

// --- steamModules.ts: findModuleChild (used by the store pages, achievements and haptics) ---------------------------

// The finder StoreDigitalPage.tsx / storeInstallRecents.tsx / StoreAchievementsRuntime.ts hand to findModuleChild.
const steamIdFinder = mod => { if (!mod || typeof mod !== "object") return; for (const key of Object.keys(mod)) { const v = mod[key]; if (v?.logged_in === true && typeof v.steamid === "string" && /^7656119\d{10}$/.test(v.steamid)) return v.steamid; } };
const ACCOUNT = { logged_in: true, steamid: "76561190000000001" };

test("findModuleChild (webpack, Decky 3): the loader's own findModuleChild answers", () => {
  const calls = [];
  const ui = { findModuleChild: find => { calls.push("child"); return find({ a: ACCOUNT }); } };
  assert.equal(steamModules.withModuleFallbacks(ui).findModuleChild(steamIdFinder), ACCOUNT.steamid);
  assert.deepEqual(calls, ["child"]);
});

test("findModuleChild (ES modules, Decky 4): walks the module map itself, never the deprecated findModuleChild", () => {
  let deprecated = 0;
  const ui = { findVar() {}, findModuleChild: () => { deprecated++; return undefined; },
    modules: new Map([["chunk-a.js", { default: { other: 1 } }], ["chunk-b.js", { x: ACCOUNT }]]), moduleScopes: new Map() };
  assert.equal(steamModules.withModuleFallbacks(ui).findModuleChild(steamIdFinder), ACCOUNT.steamid);
  assert.equal(deprecated, 0, "@decky/ui 5 logs a warning with a stack on every findModuleChild call");
  // Not exported, only a module-scope variable: the scope walk finds it.
  const scoped = { findVar() {}, findModuleChild: () => { deprecated++; }, modules: new Map([["chunk-a.js", {}]]),
    moduleScopes: new Map([["chunk-c.js", { s: ACCOUNT }]]) };
  assert.equal(steamModules.withModuleFallbacks(scoped).findModuleChild(steamIdFinder), ACCOUNT.steamid);
  assert.equal(deprecated, 0);
  // A module map that cannot be walked: nothing found, nothing thrown.
  const broken = { findVar() {}, get modules() { throw new Error("no"); }, findModuleChild: () => undefined };
  assert.equal(steamModules.withModuleFallbacks(broken).findModuleChild(steamIdFinder), undefined);
});

// --- classSelectors.ts -------------------------------------------------------------------------------------------

test("checkedClassSelectors: webpack keeps the selector as written; ES modules adds the hashed names", () => {
  const dom = new JSDOM("");
  const webpack = rewriterFor(decky3(), dom)('[class*="Startup"]');
  assert.equal(webpack, '[class*="Startup"]', "readable names already match: nothing to add");
  const modules = rewriterFor(decky4(), dom)('[class*="Startup"]');
  assert.equal(modules, ':is([class*="Startup"],._s7Qp,._m2Lk)');
});

test("checkedClassSelectors fails soft: no rewriter, a throwing one, nonsense, or an unparsable result", () => {
  const dom = new JSDOM("");
  const doc = dom.window.document;
  const sel = '[class*="Startup"]';
  assert.equal(classSelectorsModule.checkedClassSelectors(undefined, doc)(sel), sel);
  assert.equal(classSelectorsModule.checkedClassSelectors(() => { throw new Error("boom"); }, doc)(sel), sel);
  assert.equal(classSelectorsModule.checkedClassSelectors(() => 42, doc)(sel), sel);
  assert.equal(classSelectorsModule.checkedClassSelectors(() => "", doc)(sel), sel);
  assert.equal(classSelectorsModule.checkedClassSelectors(() => "[[", doc)(sel), sel, "a selector the page cannot parse is never used");
  let calls = 0;
  const counted = classSelectorsModule.checkedClassSelectors(() => { calls++; return ".x"; }, doc);
  counted(sel); counted(sel);
  assert.equal(calls, 1, "each selector is rewritten once");
});

// --- onboardingAnchors.ts: the [class*=] onboarding signals ---------------------------------------------------------

for (const client of CLIENTS) {
  test(`onboarding signals (${client.name}): Steam's startup movie and guided tour count as relevant mutations`, () => {
    const dom = new JSDOM(`<div id="root"><div id="a" class="${client.cls.startup}"></div><div id="b" class="${client.cls.tour}"></div><div id="c" class="Unrelated"></div></div>`);
    const anchors = load("onboardingAnchors.ts", { window: dom.window });
    anchors.setOnboardingSelectorRewriter(rewriterFor(client.ui(), dom));
    const doc = dom.window.document;
    const added = id => ({ type: "childList", target: doc.getElementById("root"), addedNodes: [doc.getElementById(id)], removedNodes: [] });
    assert.equal(anchors.isOnboardingMutationRelevant(added("a")), true, "startup");
    assert.equal(anchors.isOnboardingMutationRelevant(added("b")), true, "guided tour");
    assert.equal(anchors.isOnboardingMutationRelevant(added("c")), false, "an unrelated node stays irrelevant");
    const attr = { type: "attributes", attributeName: "class", target: doc.getElementById("a"), addedNodes: [], removedNodes: [] };
    assert.equal(anchors.isOnboardingMutationRelevant(attr), true);
  });
}

test("onboarding signals: without the rewriter the ES-module client's hashed classes are missed (the gap this closes)", () => {
  const dom = new JSDOM(`<div id="root"><div id="a" class="_s7Qp"></div></div>`);
  const anchors = load("onboardingAnchors.ts", { window: dom.window });
  const doc = dom.window.document;
  const record = { type: "childList", target: doc.getElementById("root"), addedNodes: [doc.getElementById("a")], removedNodes: [] };
  assert.equal(anchors.isOnboardingMutationRelevant(record), false);
  anchors.setOnboardingSelectorRewriter(() => { throw new Error("boom"); });
  assert.equal(anchors.onboardingSignalSelector(), anchors.ONBOARDING_SIGNALS, "a throwing rewriter leaves the signals as written");
  anchors.setOnboardingSelectorRewriter(null);
  assert.equal(anchors.onboardingSignalSelector(), anchors.ONBOARDING_SIGNALS);
});

// --- coreSteamSettingsGuard.ts: the beta picker's dropdown ----------------------------------------------------------

for (const client of CLIENTS) {
  test(`Steam settings guard (${client.name}): the client beta picker is found by its dropdown class`, () => {
    // Only the class names a dropdown: no role, no <select>, no global DialogDropDown (the worst case on either client).
    const dom = new JSDOM(`<div class="DialogControlsSection" id="row"><div class="${client.cls.field}"><button class="DialogButton">Check</button></div></div>
      <div class="DialogControlsSection" id="beta"><div class="${client.cls.field}"><div class="${client.cls.dropdown}">Stable</div></div></div>`);
    const guard = load("coreSteamSettingsGuard.ts", { require: name => name === "./coreUiStyles" ? { CORE_STEAM_UPDATER_ATTRIBUTE: "data-core-steam-updater" } : {} });
    guard.setSteamSettingsSelectorRewriter(rewriterFor(client.ui(), dom));
    const doc = dom.window.document;
    assert.equal(guard.betaSectionAfter(doc.getElementById("row").firstElementChild), doc.getElementById("beta"));
  });
}

test("Steam settings guard: a failing rewriter keeps the dropdown selector as written", () => {
  const guard = load("coreSteamSettingsGuard.ts", { require: () => ({ CORE_STEAM_UPDATER_ATTRIBUTE: "data-core-steam-updater" }) });
  guard.setSteamSettingsSelectorRewriter(() => { throw new Error("boom"); });
  assert.equal(guard.steamSettingsDropdownSelector(), guard.DROPDOWN_SELECTOR);
  guard.setSteamSettingsSelectorRewriter(() => undefined);
  assert.equal(guard.steamSettingsDropdownSelector(), guard.DROPDOWN_SELECTOR);
});

// --- JarvisSection.tsx: [class*="Field"] in its stylesheet ---------------------------------------------------------

for (const client of CLIENTS) {
  test(`Jarvis stylesheet (${client.name}): the field rule reaches Steam's field`, () => {
    const css = '.core-jarvis-ask [class*="Field"]{padding-top:0!important}';
    const mapped = steamModules.withModuleFallbacks(client.ui()).coreClassSelectors(css);
    const selector = mapped.slice(0, mapped.indexOf("{"));
    const dom = new JSDOM(`<div class="core-jarvis-ask"><div id="f" class="${client.cls.field}"></div></div>`);
    assert.ok(dom.window.document.querySelector(selector) === dom.window.document.getElementById("f"), selector);
  });
}

test("Jarvis renders its stylesheet through the class map in both places", () => {
  const source = readFileSync(new URL("../src/JarvisSection.tsx", import.meta.url), "utf8");
  assert.equal(source.match(/<style>\{jarvisStyle\(\)\}<\/style>/g)?.length, 2);
  assert.doesNotMatch(source, /<style>\{style\}<\/style>/);
  assert.match(source, /coreClassSelectors\?\.\(style\) \?\? style/);
});

// --- circlesScreensaver.ts: the clock the screensaver copies ---------------------------------------------------------

const screensaverSelector = (() => {
  const source = readFileSync(new URL("../src/circlesScreensaver.ts", import.meta.url), "utf8");
  return source.match(/SCREENSAVER_CLOCK_SELECTOR='([^']+)'/)[1];
})();

test("Starfield screensaver clock: stable Steam's hashed clock and the ES-module client's marked clock", () => {
  const webpack = new JSDOM(`<div id="header"><div id="clock" class="_1HhLUvHH6BZLIOyOE80TVh">12:00 AM</div></div>`);
  assert.equal(webpack.window.document.querySelector(screensaverSelector)?.id, "clock");
  // On the ES-module client the class is hashed differently; main.py's runtime marks the clock it found.
  const modules = new JSDOM(`<div class="_hdr"><div id="clock" class="_c5Hh" data-core-clock="">12:00 AM</div></div>`);
  assert.equal(modules.window.document.querySelector(screensaverSelector)?.id, "clock");
  const unmarked = new JSDOM(`<div class="_hdr"><div class="_c5Hh">12:00 AM</div></div>`);
  assert.equal(unmarked.window.document.querySelector(screensaverSelector), null, "no mark, no guess: the screensaver skips the clock");
});

// --- main.py: the top-bar runtimes' clock finder ---------------------------------------------------------------------

const PY = [
  "import json, re, sys",
  "src = open(sys.argv[1], encoding='utf-8').read()",
  "ns = {}",
  "exec(re.search(r'^_TOPBAR_CLOCK_SELECTORS = .*$', src, re.M).group(0), ns)",
  "start = src.index('_TOPBAR_FIND_CLOCK_JS = r\"\"\"')",
  "exec(src[start:src.index('\"\"\"', start + 30) + 3], ns)",
  "sys.stdout.write(json.dumps({'js': ns['_TOPBAR_FIND_CLOCK_JS'], 'selectors': ns['_TOPBAR_CLOCK_SELECTORS']}))",
].join("\n");
const clockSource = (() => {
  for (const python of ["python3", "python"]) {
    const run = spawnSync(python, ["-c", PY, new URL("../main.py", import.meta.url).pathname], { encoding: "utf8" });
    if (run.status === 0 && run.stdout) return JSON.parse(run.stdout);
    if (run.status) throw new Error(run.stderr);
  }
  throw new Error("python not found");
})();

function clockPage(html, { maps, opener, width = 1920, height = 1080, boxes = {} } = {}) {
  const dom = new JSDOM(`<body>${html}</body>`, { runScripts: "outside-only" });
  const win = dom.window;
  Object.defineProperty(win, "innerWidth", { value: width });
  Object.defineProperty(win, "innerHeight", { value: height });
  // jsdom has no layout: each element's box comes from its data-box attribute (left,top,width,height).
  win.Element.prototype.getBoundingClientRect = function () {
    const [left, top, w, h] = (this.getAttribute("data-box") || "0,0,0,0").split(",").map(Number);
    return { left, top, width: w, height: h, right: left + w, bottom: top + h };
  };
  if (maps) win.DFL = { classMap: maps };
  if (opener) Object.defineProperty(win, "opener", { value: opener });
  win.eval(clockSource.js);
  return { win, find: () => win.coreFindClock(clockSource.selectors) };
}

test("main.py clock finder (webpack, stable Steam): the hashed clock class, as before", () => {
  const { find } = clockPage(`<div id="header"><span id="decoy">10:00 downloads</span><div id="clock" class="_1HhLUvHH6BZLIOyOE80TVh">12:00 AM</div></div>`,
    { maps: WEBPACK_MAPS });
  assert.equal(find()?.id, "clock");
});

test("main.py clock finder (ES modules): [class*=\"Clock\"] through the page's class map beats a time-like decoy", () => {
  const html = `<div id="header"><span id="decoy">10:00 downloads</span><div id="clock" class="_c5Hh">12:00 AM</div></div>`;
  assert.equal(clockPage(html, { maps: MODULE_MAPS }).find()?.id, "clock", "DFL on the page");
  assert.equal(clockPage(html, { opener: { DFL: { classMap: MODULE_MAPS } } }).find()?.id, "clock", "DFL on the opener (SharedJSContext)");
  assert.equal(clockPage(html).find()?.id, "decoy", "no class map: the header's first H:MM text, as before");
});

test("main.py clock finder (ES modules, no #header): an H:MM node in the top-right band only", () => {
  const html = `<div class="_hdr"><div id="body-time" data-box="200,600,80,20">11:11</div><div id="left" data-box="100,10,80,20">9:30</div>
    <div id="clock" data-box="1700,20,90,24">12:00 AM</div></div>`;
  assert.equal(clockPage(html).find()?.id, "clock");
  const none = `<div class="_hdr"><div data-box="200,600,80,20">11:11</div><div data-box="100,10,80,20">9:30</div></div>`;
  assert.equal(clockPage(none).find(), null, "a time elsewhere on the page is never taken for the clock");
});

test("main.py clock finder fails soft: a class map that throws, broken maps, no window size", () => {
  const html = `<div id="header"><div id="clock" class="_1HhLUvHH6BZLIOyOE80TVh">12:00 AM</div></div>`;
  const throwing = { get DFL() { throw new Error("cross-origin"); } };
  assert.equal(clockPage(html, { opener: throwing }).find()?.id, "clock");
  assert.equal(clockPage(html, { maps: [null, 42, { Clock: 7 }, { get Clock() { throw new Error("x"); } }] }).find()?.id, "clock");
  assert.equal(clockPage(`<div class="_hdr"><div data-box="1700,20,90,24">12:00</div></div>`, { width: 0, height: 0 }).find(), null);
});

test("main.py: both top-bar runtimes use the shared clock finder", () => {
  const source = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.equal(source.match(/""" \+ _TOPBAR_FIND_CLOCK_JS \+ r"""/g)?.length, 2);
  assert.equal(source.match(/function findClock\(\) \{ return coreFindClock\(config\.selectors\); \}/g)?.length, 2);
});
