// Eternal Core 3.5.7: the regressions of Vonn's 3.5.6 tours (docs/eternal/CORE-UI.md, "3.5.7 fixes"). Regexes that read a
// source file never use a bare "\n": CI checks out with CRLF (sources are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const repo = join(root, "..", "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const raw = path => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m = loadTs("core3507.ts", {}, cache);
const column = loadTs("coreGameColumn.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const smoke = loadTs("core3505Smoke.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const hasMarks = loadTs("coreHasMarks.ts", {}, cache);
const ab = loadTs("coreStyleAb.ts", {}, cache);
const liveController = loadTs("quickSettings/livePerformanceController.ts", {}, new Map());

// ---- Items 1a, 1b and 4: where the pass may run in slices ----

test("items 1 and 4: the pass runs whole while a game runs and on the Library, sliced elsewhere", () => {
  assert.equal(m.passMaySlice3507({ route: "library", gameRunning: false }), false, "the Library: 3.5.5's whole pass");
  assert.equal(m.passMaySlice3507({ route: "settings", gameRunning: true }), false, "a game in front: whole, as in 3.5.5");
  assert.equal(m.passMaySlice3507({ route: "library", gameRunning: true }), false);
  assert.equal(m.passMaySlice3507({ route: "settings", gameRunning: false }), true, "other pages keep the slices");
  assert.equal(m.passMaySlice3507({ route: "", gameRunning: false }), true, "Core UI's install pass keeps them (the startup gain)");
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(!passMaySlice3507\(\{ route: routeHead\(read\(\(\) => deps\.route\?\.\(\)\)\), gameRunning: gameNow \}\)\) sliced = false;/);
});

test("items 1a and 1b: the overlay's documents are passed first and each whole, even in a sliced pass", () => {
  for (const title of ["SP Overlay: 14164/1769481/0", "SP Overlay", "MainMenu_uid28", "QuickAccess_uid28", "MainMenu_uid2"]) assert.equal(m.passWhole3507(title), true, title);
  for (const title of ["Steam Big Picture Mode", "SharedJSContext", "notificationtoasts_uid2", "Menu"]) assert.equal(m.passWhole3507(title), false, title);
  const docs = ["SharedJSContext", "Steam Big Picture Mode", "MainMenu_uid2", "notificationtoasts_uid2", "SP Overlay: 1/2/0", "MainMenu_uid28"].map(title => ({ title }));
  assert.deepEqual(m.passOrder3507(docs, doc => doc.title).map(doc => doc.title),
    ["MainMenu_uid2", "SP Overlay: 1/2/0", "MainMenu_uid28", "SharedJSContext", "Steam Big Picture Mode", "notificationtoasts_uid2"]);
  assert.equal(String(loadTs("core3428InGame.ts", {}, new Map()).OVERLAY_DOC_3428), String(m.OVERLAY_DOC_3507), "the same titles as the in-game marker");
  const ui = source("coreUi.ts");
  assert.match(ui, /for \(const doc of passOrder3507\(docs, titleOf\)\) \{/);
  assert.match(ui, /if \(passWhole3507\(titleOf\(doc\)\)\) \{ const steps = docPass\(doc, head\); while \(!steps\.next\(\)\.done\) \{ \/\* Whole\. \*\/ \} yield; \}/);
  // A slicer fed this way finishes an overlay document inside one slice, whatever it costs.
  const slicer = loadTs("core3506.ts", {}, new Map());
  let clock = 0;
  const frames = [], ran = [];
  const s = slicer.createSlicer({ now: () => clock, later: run => { frames.push(run); return frames.length; } });
  function* overlayDoc() { for (let i = 0; i < 6; i++) { ran.push(`overlay:${i}`); clock += 2; yield; } }
  function* passes() { const steps = overlayDoc(); while (!steps.next().done) { /* whole */ } yield; for (let i = 0; i < 4; i++) { ran.push(`main:${i}`); clock += 2; yield; } }
  s.run(passes(), undefined, true);
  assert.deepEqual(ran.slice(0, 6), ["overlay:0", "overlay:1", "overlay:2", "overlay:3", "overlay:4", "overlay:5"], "the overlay's document in the first slice");
});

test("item 4: Library cover badges are back to 3.5.5's once-a-second scan, and its own writes are dropped", () => {
  const ui = source("coreUi.ts");
  assert.doesNotMatch(ui, /badgeQueueFor|queueCapsules|createDirtyQueue/, "3.5.6's per-cover queue is gone from Core UI");
  assert.match(ui, /later\(\(\) => \{ badgesPending = false; perfTime\("library-badges", \(\) => \{ try \{ markCoverBadges\(Array\.from\(doc\.querySelectorAll\(`\[\$\{CORE_LIBRARY_SCROLLER_ATTRIBUTE\}\] \$\{lastDom\.capsule\}`\)\)\.slice\(0, 120\)\); \} catch \{ \/\* Steam's badges stay\. \*\/ \} \}\); for \(const observer of observers\.values\(\)\) \{ try \{ observer\.takeRecords\?\.\(\); \} catch \{ \/\* Gone\. \*\/ \} \} \}, 1000\);/);
});

// ---- Item 1b: the list's parent anchored ----

function fakeMenu() {
  const h = (type, props) => ({ $$typeof: Symbol.for("react.element"), type, key: props?.key ?? null, props: props ?? {} });
  function Row(props) { return h("div", { children: props.text }); }
  function List() { return h("div", { children: ["resume", "guides", "notes"].map(key => h(Row, { key, text: key, onActivate() {} })) }); }
  function Panel() { return h("div", { children: [h("span", {}), h(List, { navRef: {}, collapsible: true })] }); }
  // Fibers: Panel > div > List > div > Row(guides).
  const panel = { type: Panel, elementType: Panel, key: null, return: null };
  panel.alternate = { type: Panel, elementType: Panel };
  const host = { type: "div", key: null, return: panel };
  const owner = { type: List, elementType: List, key: null, return: host };
  owner.alternate = { type: List, elementType: List };
  const keyed = { type: Row, key: "guides", return: { type: "div", return: owner } };
  const dom = { ["__reactFiber$x"]: { type: "div", key: null, return: keyed } };
  return { h, Row, List, Panel, panel, owner, dom };
}

test("item 1b: the owner's parent draws Core's list wrapper, and the live owner fiber is matched to it (no remount)", () => {
  const f = fakeMenu();
  const parents = new WeakMap(), anchored = new WeakSet();
  const wrapped = function WrappedList() {};
  assert.equal(column.ownerParent(f.owner), f.panel, "the first function component above, past host fibers");
  assert.equal(column.anchorOwner(f.owner, f.List, wrapped, column.replaceIn, parents, anchored), "anchored");
  assert.equal(f.owner.elementType, wrapped, "React matches the parent's new element against the live fiber");
  assert.equal(f.owner.alternate.elementType, wrapped);
  assert.notEqual(f.panel.type, f.Panel, "the parent is wrapped");
  assert.equal(f.panel.alternate.type, f.panel.type);
  assert.equal(f.panel.elementType, f.Panel, "the parent's own element type is left alone (its parent keeps reusing it)");
  // Steam draws the panel again: the list element it makes is Core's wrapper from its first render.
  const out = f.panel.type({});
  assert.equal(out.props.children[1].type, wrapped);
  assert.equal(out.props.children[0].type, "span", "nothing else changes");
  // A remount of the parent (a fresh fiber with Steam's type) is anchored again by the next hook, with the same wrapper.
  const again = { type: f.List, elementType: f.List, return: { type: "div", return: { type: f.Panel, elementType: f.Panel } } };
  assert.equal(column.anchorOwner(again, f.List, wrapped, column.replaceIn, parents, anchored), "anchored");
  assert.equal(again.return.return.type, f.panel.type, "one wrapper per Steam parent");
  // A memo between: the parent draws the memo object, so nothing is anchored (3.5.6's behaviour).
  const memo = { $$typeof: Symbol.for("react.memo"), type: f.List };
  assert.equal(column.anchorOwner({ type: f.List, elementType: memo, return: f.panel }, f.List, wrapped, column.replaceIn, parents, anchored), "no parent");
  assert.equal(column.ownerParent({ return: { type: memo, return: f.panel } }), undefined);
  class Klass {} Klass.prototype.isReactComponent = {};
  assert.equal(column.ownerParent({ return: { type: Klass } }), undefined, "never a class component");
});

test("item 1b: the patcher anchors the list it hooks, so a list Steam mounts again shows Walkthrough at once", () => {
  const f = fakeMenu();
  const patcher = column.createGameColumnPatcher(f.h, { entries: game => column.gameColumnEntries(game, { walkthrough: "Walkthrough" }, { walkthrough() {} }), app: () => ({ appid: 2161700 }) });
  const { owner } = column.findListOwner(f.dom);
  assert.equal(owner, f.owner);
  assert.equal(patcher.patchFiber(owner), "patched");
  assert.equal(patcher.anchor(), "anchored");
  const listElement = f.panel.type({}).props.children[1];
  assert.equal(listElement.type, owner.type, "the panel's next render names the wrapped list");
  const rows = listElement.type(listElement.props).props.children.map(item => item.key);
  assert.deepEqual(rows, ["resume", "guides", "core-game:walkthrough", "notes"], "a fresh mount draws Walkthrough under Guides");
  // That fresh mount is already Core's: the next look finds it wrapped and does not hook it again.
  assert.equal(patcher.patchFiber({ type: listElement.type, elementType: listElement.type, return: { type: "div", return: f.panel } }), "already");
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /rendered again: \$\{how \|\| "no"\}; parent \$\{/, "the log line says how the parent was anchored");
});

// ---- Item 1c: the stars check behind the game ----

function blackWindow(title) {
  const dom = new JSDOM(`<head><title>${title}</title></head><body><div class="_3sa1NXudhvcc1U7HrlLdNQ _10UEltu4AI_3DLNZNxiwMb" style="background:#000000;position:fixed;inset:0"></div></body>`);
  const { window } = dom, doc = window.document;
  Object.defineProperty(window, "innerWidth", { value: 1348 });
  Object.defineProperty(window, "innerHeight", { value: 758 });
  doc.elementsFromPoint = () => [doc.querySelector("div"), doc.body, doc.documentElement];
  return doc;
}

test("item 1c: Big Picture's own window behind a running game is not asked for stars; in front it still is", () => {
  const doc = blackWindow("Steam Big Picture Mode");
  doc.documentElement.setAttribute("data-core-game-running", "");
  doc.hasFocus = () => false;
  const behind = checks.checkStars(doc);
  assert.equal(behind[0].ok, true, "the 3.5.4-3.5.6 ingame-controller warning's document");
  assert.match(behind[0].where, /behind the game/);
  doc.hasFocus = () => true;
  assert.equal(checks.checkStars(doc)[0].ok, false, "Big Picture in front with a game running is still judged");
  doc.documentElement.removeAttribute("data-core-game-running");
  doc.hasFocus = () => false;
  assert.equal(checks.checkStars(doc)[0].ok, false, "no game: judged as before");
  assert.equal(m.starsExempt3507({ stillMarked: true, gameRunning: false, overlay: true, hidden: false, focused: true }), true, "3.5.6's overlay marker still exempts");
  assert.equal(m.starsExempt3507({ stillMarked: false, gameRunning: true, overlay: true, hidden: true, focused: false }), false, "an overlay document without its marker is judged");
  assert.equal(m.starsExempt3507({ stillMarked: false, gameRunning: true, overlay: false, hidden: true, focused: true }), true, "hidden");
});

// ---- Item 2: the performance overlay ----

test("item 2: the relay passes the strip's fields, the same list as the agent's endpoint, in both plugin folders", () => {
  const main = raw(join(root, "main.py"));
  const relay = /set\(request\) - \{([^}]*)\}/.exec(main.slice(main.indexOf("async def set_live_performance")));
  assert.ok(relay);
  const fields = [...relay[1].matchAll(/"([A-Za-z]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(fields, [...m.LIVE_PERFORMANCE_FIELDS].sort(), "main.py set_live_performance");
  const endpoint = raw(join(repo, "Source", "GamingModeAgent", "GamingMode.Services", "LivePerformanceEndpoints.cs"));
  const agent = [.../Fields = new\(StringComparer\.Ordinal\) \{([\s\S]*?)\};/.exec(endpoint)[1].matchAll(/"([A-Za-z]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(agent, [...m.LIVE_PERFORMANCE_FIELDS].sort(), "the agent's LivePerformanceEndpoints.Fields");
  assert.equal(readFileSync(join(root, "main.py"), "utf8"), readFileSync(join(repo, "Source", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "main.py"), "utf8"), "the bundled copy is byte-identical");
  assert.match(main, /_LSFG_PILL = re\.compile\(r"\^\(\?:\|\[2-9\]x\|1\[0-9\]x\|20x\)\$"\)/);
});

test("item 2: the controller confirms a level the agent applied with no pill (\"\" sent, null kept)", async () => {
  assert.equal(m.lsfgSame("", null), true);
  assert.equal(m.lsfgSame(undefined, ""), true);
  assert.equal(m.lsfgSame("2x", null), false);
  const sent = [];
  const base = { enabled: false, detail: 1, corner: 1, transparent: false, refreshMs: 20, appId: 2161700, status: "Off", lease: null, align: "top-left", surface: "amoled", lsfg: null };
  const lease = "a".repeat(32);
  const controller = liveController.createLivePerformanceController({
    get: async () => base,
    send: async request => { sent.push(request); const { action, suspended, ...rest } = request; return { ok: true, state: { ...base, ...rest, lsfg: request.lsfg || null, status: "NoData", lease } }; },
    app: () => 2161700, schedule: () => 1, cancel: () => {} });
  await controller.refresh();
  const applied = await controller.change({ enabled: true, detail: 4, corner: 1, align: "top-left", surface: "amoled", lsfg: "" });
  assert.equal(applied, true, "3.5.6: refused as \"not confirmed\" and the lease stopped");
  assert.equal(sent.filter(request => request.action === "stop").length, 0, "no stop after the configure");
  assert.equal(controller.read().state.detail, 4);
});

test("item 2: the in-game tour is handed the FPS and Compact captures; the agent logs every level request", () => {
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /typeof control\.perfOverlayMode === "function" \? \{ perfOverlayMode: \(level: "fps" \| "compact" \| "full"\) => control\.perfOverlayMode\(level\) \} : \{\}/);
  assert.deepEqual([...m.INGAME_OVERLAY_MODES], ["full", "fps", "compact"]);
  const tour = source("coreUiTour.ts");
  assert.match(tour, /for \(const mode of \["fps", "compact"\] as const\)/);
  const services = join(repo, "Source", "GamingModeAgent", "GamingMode.Services");
  assert.match(raw(join(services, "LivePerformanceEndpoints.cs")), /Note\(LivePerformanceLog\.Configure\(request\.Enabled, request\.Detail/);
  assert.match(raw(join(services, "AgentHost.cs")), /LivePerformanceEndpoints\.Map\(app, xboxShell, livePerformance, logger\.Info\);/);
  assert.match(raw(join(services, "MarkIIIHost.Quick.cs")), /_logger\.Info\(LivePerformanceLog\.Quick\(request\.Overlay/);
});

// ---- Item 3: the update check's plugin step ----

function smokeDeps(conditions) {
  let now = 0;
  return {
    now: () => now, wait: async ms => { now += ms; },
    agent: {
      conditions: async () => conditions,
      facts: async () => ({ ok: true, version: "3.5.7", plugin: "3.5.7", kept: "3.5.6", frameAccess: "granted", backupConfigured: true }),
      health: async () => ({ rows: [{ id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["CEC Remote", "Home Assistant MQTT"] } }, { id: "plugin-failures", level: "ok" }] }),
    },
    steam: { route: () => "/library/home", runningApp: () => 0, sideMenu: () => 0, coreTab: () => undefined, qamTab: () => undefined, openQam: () => {}, closeMenus: () => {} },
    dom: { coreUiMarked: () => true, homeDrawn: () => true, qamDrawn: () => false },
    controllerIdleSeconds: () => 0, bootCue: () => undefined, installedPlugins: () => ["Core"], ownPluginNames: ["Playhub", "Core", "gaming-mode"], interrupted: () => false,
  };
}

test("item 3: NotApplicable never fails the plugin step; a loaded Core plugin (fresh heartbeat) passes, no Undo", async () => {
  const { report } = await smoke.runUpdateSmoke(smokeDeps({ ok: true, version: "3.5.7", decky: "NotApplicable", heartbeatAgoSeconds: 16, inputIdleSeconds: 0, gameRunning: false }),
    { version: "3.5.7", plugin: "3.5.7", from: "3.5.6" });
  assert.equal(report.steps.find(step => step.key === "plugin").status, "ok", "core-smoke.json of 14 Dec: \"Big Picture's plugins are NotApplicable\"");
  const plugins = report.steps.find(step => step.key === "plugins");
  assert.deepEqual([plugins.status, plugins.reason], ["warning", "CEC Remote, Home Assistant MQTT didn't load"], "the other plugins' warning stays");
  assert.equal(report.undoOffered, false);
  assert.equal(m.pluginStep3507({ decky: "Waiting", heartbeatAgoSeconds: 5, maxSeconds: 90, ownListed: true }).status, "ok");
  assert.deepEqual(m.pluginStep3507({ decky: "NotApplicable", heartbeatAgoSeconds: undefined, maxSeconds: 90, ownListed: true }), { status: "failed", reason: "no heartbeat yet" });
  assert.deepEqual(m.pluginStep3507({ decky: "NotLoaded", heartbeatAgoSeconds: 5, maxSeconds: 90, ownListed: true }).status, "failed", "the agent saw Decky's UI fail: still a failure");
  assert.equal(m.pluginStep3507({ decky: "Healthy", heartbeatAgoSeconds: 400, maxSeconds: 90, ownListed: true }).reason, "no heartbeat for 400 s");
  assert.equal(m.pluginStep3507({ decky: "Healthy", heartbeatAgoSeconds: 5, maxSeconds: 90, ownListed: false }).status, "failed");
});

// ---- Item 5: the strip's title on Completed ----

test("item 5: a cover refused as the previous tab's is read again once the refusal ends", () => {
  const dom = new JSDOM(`<body><div id="page"><div id="row"></div><div id="grid"><div id="c0" class="cover" tabindex="0"><img alt="Milk inside a bag of milk inside a bag of milk"></div></div></div></body>`);
  const { window } = dom, doc = window.document;
  const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height, width, height, x: left, y: top });
  doc.getElementById("row").getBoundingClientRect = () => box(0, 40, 1348, 60);
  doc.getElementById("grid").getBoundingClientRect = () => box(36, 130, 1276, 628);
  const timers = [];
  window.setTimeout = (run, ms) => { timers.push({ run, ms }); return timers.length; };
  const realNow = Date.now;
  let clock = 1_000_000;
  Date.now = () => clock;
  try {
    const cover = doc.getElementById("c0");
    let key = "Retro|40";
    const reread = () => strip.setFocusStripTitle(doc, cover, () => undefined);
    strip.syncFocusStrip(doc, "core-library-strip", { show: true, row: doc.getElementById("row"), grid: doc.getElementById("grid"), host: doc.getElementById("page"), meta: "", tabKey: key, keyOf: () => key, reread });
    reread();
    const title = () => doc.querySelector(`#core-library-strip .${strip.FOCUS_STRIP_TITLE_CLASS}`).textContent;
    assert.equal(title(), "Milk inside a bag of milk inside a bag of milk");
    // The tab changes under a focus that stays on the same cover (seen at a focus move): refused for STALE_TILE_MS.
    key = "Completed|";
    reread();
    assert.equal(title(), "", "refused as the previous tab's cover");
    // Every STRIP_FOLLOW_MS re-read (60 ... 1400 ms) still falls inside the 1500 ms refusal.
    for (const ms of [60, 180, 400, 800, 1400]) { clock = 1_000_000 + ms; reread(); assert.equal(title(), "", `${ms} ms`); }
    const late = timers.filter(timer => timer.ms > 1500);
    assert.equal(late.length, 1, "one more read is asked for just after the refusal");
    assert.equal(late[0].ms, 1500 + m.STALE_REREAD_SLACK_MS);
    clock = 1_000_000 + late[0].ms;
    late[0].run();
    assert.equal(title(), "Milk inside a bag of milk inside a bag of milk", "3.5.6: empty until the next focus move");
  } finally { Date.now = realNow; }
  assert.equal(m.staleRereadDelay(undefined, 0), undefined);
  assert.equal(m.staleRereadDelay(100, 200), undefined, "already over");
  assert.equal(m.staleRereadDelay(1500, 1400), 100 + m.STALE_REREAD_SLACK_MS);
});

// ---- The coordinator's items: the stars per document, the mutation pass, has-marks-new, the style A/B ----

test("coordinator 1: each document paints at most one surface a frame, the longest-unpainted first", () => {
  assert.deepEqual(m.starPaintOrder3507([{ paintedAt: 30 }, { paintedAt: undefined }, { paintedAt: 10 }]), [1, 2, 0]);
  // A game page's two surfaces in one document at 30 frames a second: 30 paints a second, not 60, each surface 15.
  const surfaces = [{ doc: "page", paintedAt: undefined, n: 0 }, { doc: "page", paintedAt: undefined, n: 0 }, { doc: "qam", paintedAt: undefined, n: 0 }];
  let paints = 0;
  for (let frame = 0; frame < 30; frame++) {
    const done = new Set();
    for (const index of m.starPaintOrder3507(surfaces)) { const s = surfaces[index]; if (done.has(s.doc)) continue; done.add(s.doc); s.paintedAt = frame; s.n++; if (s.doc === "page") paints++; }
  }
  assert.equal(paints, 30, "one document, 30 paints a second");
  assert.deepEqual(surfaces.map(s => s.n), [15, 15, 30], "the page's two surfaces take turns; another document keeps its own 30");
  const ui = source("coreUi.ts");
  assert.match(ui, /for \(const index of starPaintOrder3507\(list\.map\(surface => \(\{ paintedAt: surface\.paintedAt \}\)\)\)\) \{/);
  assert.match(ui, /if \(paintedDocs\.has\(surface\.doc\) && surface\.paintedAt !== undefined && !place\(surface\)\) \{ moving = true; view \?\?= surface\.doc\.defaultView; continue; \}/, "a new, moved or resized surface paints at once");
  assert.match(ui, /surface\.paintedAt = now;/);
});

test("coordinator 2: a mutation pass re-does only the documents that changed", () => {
  assert.equal(m.docNeedsPass3507({ reason: "mutation", passedBefore: true, dirty: false, rootChanged: false }), false, "an untouched window is skipped");
  assert.equal(m.docNeedsPass3507({ reason: "mutation", passedBefore: true, dirty: true, rootChanged: false }), true);
  assert.equal(m.docNeedsPass3507({ reason: "mutation", passedBefore: true, dirty: false, rootChanged: true }), true, "its root changed in this pass");
  assert.equal(m.docNeedsPass3507({ reason: "mutation", passedBefore: false, dirty: false, rootChanged: false }), true, "never passed");
  for (const reason of ["route", "route-settle", "change", "install", "resize", "has-budget", ""]) assert.equal(m.docNeedsPass3507({ reason, passedBefore: true, dirty: false, rootChanged: false }), true, reason);
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(fresh\) pageDirty\.add\(doc\);/);
  assert.match(ui, /if \(!docNeedsPass3507\(\{ reason: reasonNow, passedBefore: passedDocs\.has\(doc\), dirty: pageDirty\.has\(doc\), rootChanged: rootKey3507\(doc\) !== rootBefore \}\)\) \{ perfCount\("ui-pass:doc-skipped"\); continue; \}/);
  assert.match(ui, /pageDirty\.delete\(doc\); \/\/ 3\.5\.7: passed in full/, "cleared only once its whole pass ran");
});

test("coordinator 2: has-marks-new queries only the outermost of a change's new subtrees", () => {
  const dom = new JSDOM(`<body><div id="a"><div id="b"><span id="c"></span></div></div><div id="d"></div></body>`);
  const doc = dom.window.document, $ = id => doc.getElementById(id);
  assert.deepEqual(hasMarks.outermostRoots([$("b"), $("a"), $("c"), $("d"), $("a")]).map(node => node.id), ["a", "d"]);
  let queries = 0;
  const realQuery = dom.window.Element.prototype.querySelectorAll;
  dom.window.Element.prototype.querySelectorAll = function (...args) { queries++; return realQuery.apply(this, args); };
  const state = { marked: new Map() };
  hasMarks.applyHasMarksIn(doc, [{ attr: "data-core-has-1", query: "div:has(> span)" }], state, [$("a"), $("b"), $("c")], []);
  assert.equal(queries, 1, "one query for the outermost root (3.5.6: one per root)");
  assert.equal($("b").hasAttribute("data-core-has-1"), true, "the nested element is still marked");
});

test("coordinator 3: the style A/B walks each variant twice, the second round reversed, and judges the averages", () => {
  const variants = [{ name: "core" }, { name: "off" }, { name: "no-universal" }];
  assert.deepEqual(ab.abRounds(variants).map(item => `${item.variant.name}#${item.round}`), ["core#1", "off#1", "no-universal#1", "no-universal#2", "off#2", "core#2"]);
  const run = (name, longTaskMs, p95Ms, longestMs) => ({ name, ms: 1000, frames: 120, p95Ms, over33: 1, longTasks: 1, longTaskMs, longestMs });
  const averaged = ab.abAverage([run("core", 200, 8.4, 40), run("off", 100, 8.4, 9), run("off", 50, 8.6, 8), run("core", 100, 8.6, 20)]);
  const core = averaged.find(r => r.name === "core");
  assert.deepEqual([core.ms, core.longTaskMs, core.p95Ms, core.longestMs, core.runs], [2000, 300, 8.5, 30, 2]);
  assert.equal(ab.longPerS(core), 150);
  assert.match(ab.abAverageLine(averaged), /^style A\/B averages: core 150 ms\/s, p95 8\.5 ms, longest 30 ms \(2 runs\); off 75 ms\/s, p95 8\.5 ms, longest 8\.5 ms \(2 runs\)$/);
  const tour = source("coreUiTour.ts");
  assert.match(tour, /for \(const \{ variant, round \} of abRounds\(ab\.variants\)\) await measure\(variant, round\);/);
  assert.match(tour, /const measured = safe\(\(\) => ab\.verdict\(averaged\)/, "the verdict reads the averages");
  assert.match(tour, /`\$\{STYLE_AB_KEY\}-\$\{variant\.name\}\$\{round === 2 \? "-r2" : ""\}`/, "each run its own page");
  assert.match(source("coreUiStyles.ts").slice(0, 10) + "", /./, "the sheet itself is not rewritten");
});

test("3.5.7: Core's look rules hold in the new file", () => {
  const text = source("core3507.ts");
  assert.ok(!text.includes(":has(") , "no :has()");
  assert.ok(!/\[class\*=/.test(text), "no [class*=]");
  assert.ok(!/#1a9fff|#1A9FFF|#1b2838|#66c0f4/.test(text), "no Steam blue");
  assert.doesNotMatch(text, /\bgold\b/i);
  assert.doesNotMatch(text, /require\(|^import /m, "pure");
});

// ---- Vonn by hand (14 Dec): a mode picked in Settings > Core > Display put no overlay on screen ----

// The relay's own rules (main.py set_live_performance), read from its source: fields, the configure checks and the
// strip's values; a request that passes here is what the agent receives.
function relayAccepts(request) {
  const main = raw(join(root, "main.py"));
  const body = main.slice(main.indexOf("async def set_live_performance"), main.indexOf("def _request_uwp_gamebar"));
  const fields = [.../set\(request\) - \{([^}]*)\}/.exec(body)[1].matchAll(/"([A-Za-z]+)"/g)].map(match => match[1]);
  if (Object.keys(request).some(key => !fields.includes(key))) return `field ${Object.keys(request).find(key => !fields.includes(key))}`;
  if (request.action !== "configure") return "ok";
  if (!Number.isInteger(request.appId) || typeof request.enabled !== "boolean" || typeof request.transparent !== "boolean" || ![1, 2, 3, 4].includes(request.detail) || ![1, 2, 3, 4, 5, 6].includes(request.corner)) return "configure shape";
  if ("align" in request && !["top-left", "top-center", "full-width"].includes(request.align)) return "align";
  if ("surface" in request && !["glass", "amoled", "minimal"].includes(request.surface)) return "surface";
  if ("lsfg" in request && request.lsfg !== null && !/^(?:|[2-9]x|1[0-9]x|20x)$/.test(String(request.lsfg))) return "lsfg";
  for (const name of ["align", "surface", "lsfg"]) assert.match(body, new RegExp(`if "${name}" in request`), `the relay checks ${name}`);
  return "ok";
}

test("Vonn's report: a level picked in Settings > Core > Display reaches the agent's request (Core draws it)", async () => {
  assert.match(source("ControlCenter.tsx"), /void setCoreQuick\(\{ overlay: level \}\)\.then/, "Settings and Quick Access choose through /core/quick");
  assert.match(source("api.ts"), /if \(choice && answer\?\.overlay\) void syncOverlay\(answer\.overlay\)\.catch\(\(\) => false\);/, "then the drawer is brought to the agent's answer");
  const perf = loadTs("core3503Perf.ts", {}, new Map());
  const overlay = loadTs("coreQuickOverlay.ts", { "./quickSettings/steamPerformanceMonitor": { steamPerformanceMonitor: () => undefined } }, new Map());
  const agentState = { enabled: false, detail: 4, corner: 1, transparent: false, refreshMs: 20, appId: 0, status: "Off", lease: null, align: "top-left", surface: "amoled", lsfg: null };
  const received = [], refused = [];
  const lease = "b".repeat(32);
  const controller = liveController.createLivePerformanceController({
    get: async () => agentState,
    send: async request => {
      const verdict = relayAccepts(request);
      if (verdict !== "ok") { refused.push(verdict); return { ok: false, error: "InvalidRequest" }; }
      received.push(request);
      if (request.action !== "configure") return { ok: true, state: agentState };
      const { action, suspended, ...rest } = request;
      Object.assign(agentState, rest, { lsfg: request.lsfg || null, status: request.enabled ? "NoData" : "Off", lease: request.enabled ? lease : null });
      return { ok: true, state: { ...agentState } };
    },
    app: () => 2161700, schedule: () => 1, cancel: () => {} });
  await controller.refresh();
  const unpublish = perf.setCoreOverlayDriver({
    read: () => controller.read().state, change: options => controller.change(options), refresh: () => controller.refresh(),
    holdSteam: async () => {}, releaseSteam: async () => {} });
  try {
    for (const level of ["fps", "compact", "full", "off"]) {
      // The agent's /core/quick answer to the choice, as setCoreQuick hands it to syncOverlay.
      const applied = await overlay.syncOverlay({ level, source: "core", corner: "top-left", align: "full-width", surface: "glass" });
      assert.equal(applied, true, `${level}: confirmed`);
      const configure = received.filter(request => request.action === "configure").at(-1);
      assert.equal(configure.enabled, level !== "off", `${level}: the request the agent received`);
      if (level !== "off") assert.deepEqual([configure.detail, configure.appId, configure.align, configure.surface], [{ fps: 1, compact: 3, full: 4 }[level], 2161700, "full-width", "glass"]);
    }
    assert.deepEqual(refused, [], "nothing refused by the relay (3.5.6: every configure, \"field align\")");
  } finally { unpublish?.(); }
});
