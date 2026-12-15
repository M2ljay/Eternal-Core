// Eternal Core 3.5.6: performance and fixes from Vonn's 3.5.5 tours and Gemini's review (docs/eternal/CORE-UI.md,
// "3.5.6 performance and fixes"). Regexes that read a source file never use a bare "\n": CI checks out with CRLF (sources
// are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m = loadTs("core3506.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const smoke = loadTs("core3505Smoke.ts", {}, cache);
const starfield = loadTs("coreStarfield.ts", {}, new Map());

// ---- Item 1: the starfield ----

test("item 1: the stars redraw at most 30 times a second and hold still 180 ms after a press or a scroll", () => {
  assert.equal(m.STAR_UI_FPS, 30);
  assert.equal(m.starFrameDue(0, undefined), true, "the first frame draws");
  assert.equal(m.starFrameDue(16.7, 0), false, "a 120 Hz or 60 Hz frame in between does not");
  assert.equal(m.starFrameDue(33.3, 0), true, "the next 30 fps slot does");
  // 115 paints a second at 120 Hz with two surfaces (game-steam-mods-2) becomes at most 60.
  let paints = 0, last;
  for (let t = 0; t < 1000; t += 1000 / 120) if (m.starFrameDue(t, last)) { last = t; paints += 2; }
  assert.ok(paints <= 62, `${paints} paints a second`);
  assert.equal(m.starsHeldByInput({ now: 1000, scrollAt: -Infinity, inputAt: 900 }), true, "a press 100 ms ago holds");
  assert.equal(m.starsHeldByInput({ now: 1000, scrollAt: -Infinity, inputAt: 800 }), false, "200 ms after it flies on");
  assert.equal(m.starsHeldByInput({ now: 1000, scrollAt: 950, inputAt: -Infinity }), true, "a scroll holds as before");
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(!starFrameDue\(now, last, STAR_UI_FPS\)\) \{ loop = deps\.frame\.request\(frame\); return; \}/);
  assert.match(ui, /doc\.addEventListener\("focusin", handler, \{ capture: true, passive: true \} as any\);/, "a press is heard passively");
  assert.match(ui, /doc\.addEventListener\("keydown", handler, \{ capture: true, passive: true \} as any\);/);
  // Unchanged: held still while a game runs, under reduced motion, behind a long grid, and while a window is hidden.
  assert.match(ui, /const held = running \? "still-game" : reduced\(surface\.doc\) \? "still-reduced" : gridOnScreen\(surface\.doc\) \? "still-grid" : undefined;/);
  assert.match(ui, /if \(!element\.isConnected \|\| doc\.visibilityState === "hidden"\) return false;/);
  assert.match(source("CoreStars.tsx"), /1000 \/ STAR_UI_FPS - 1/, "Core's own black pages too");
});

test("item 1: the stars draw the same fills as before, without shadows, from cached colour strings", () => {
  const field = starfield.createStarfield();
  const fills = [];
  const context = { clearRect() {}, beginPath() {}, arc() {}, fill() { fills.push(this.fillStyle); }, fillStyle: "" };
  field.draw(context, 1348, 758);
  assert.ok(fills.length > 300);
  for (const fill of fills) assert.match(fill, /^rgba\(\d+,\d+,\d+,0\.\d{3}\)$/, "the same string form as 3.5.5");
  assert.equal(starfield.rgbaOf("224,49,74", 0.1234), "rgba(224,49,74,0.123)");
  assert.equal(starfield.rgbaOf("224,49,74", 0.1234), starfield.rgbaOf("224,49,74", 0.1231), "one string per step");
  assert.doesNotMatch(source("coreStarfield.ts"), /shadowBlur/);
});

// ---- Items 2 and 4: the pass in slices ----

test("items 2 and 4: a pass that follows the page runs in frame-sized slices; a route change's pass never does", () => {
  assert.equal(m.passSliced("mutation"), true);
  assert.equal(m.passSliced("route-settle"), true);
  assert.equal(m.passSliced("install"), true);
  assert.equal(m.passSliced("route"), false, "the route's own pass runs before the new page's first frame");
  assert.equal(m.passSliced("change"), false);
  let clock = 0;
  const frames = [], ran = [], wrapped = [];
  const slicer = m.createSlicer({ now: () => clock, later: run => { frames.push(run); return frames.length; }, wrap: slice => { wrapped.push(1); slice(); } });
  function* work() { for (let i = 0; i < 10; i++) { ran.push(i); clock += 1.5; yield; } }
  let done = 0;
  slicer.run(work(), () => done++);
  assert.deepEqual(ran, [0, 1, 2], "about PASS_FRAME_BUDGET_MS (4 ms) in this task");
  assert.equal(slicer.pending(), true);
  while (frames.length) frames.shift()();
  assert.equal(ran.length, 10, "the rest on the next frames");
  assert.equal(done, 1, "the end of the pass once");
  assert.ok(wrapped.length >= 2, "each later slice is timed on its own");
  // A newer pass stops the one in flight.
  ran.length = 0; done = 0;
  slicer.run(work(), () => done++);
  slicer.run((function* () { ran.push("new"); })(), () => done++);
  while (frames.length) frames.shift()();
  assert.ok(ran.includes("new"));
  assert.equal(done, 1, "only the newer pass ends");
  // Not sliced: everything at once.
  ran.length = 0;
  slicer.run(work(), undefined, false);
  assert.equal(ran.length, 10);
});

test("items 2 and 4: Core UI's pass gives every document its sheet, attributes and marks first, then slices the rest", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /sync\(deps\.slice === true && passSliced\("install"\)\);/, "Core UI's first pass at install");
  assert.match(ui, /perfTime\("ui-pass", \(\) => sync\(deps\.slice === true && passSliced\(reason\)\)\)/);
  assert.match(ui, /markHas\(doc\);\r?\n\s+heads\.set\(doc, \{ style, route, guardKey, spent: deps\.now\(\) - guardStart \}\);/, "the look first, in this task");
  assert.match(ui, /passSlicer\.run\(docPasses\(\), finish, sliced\);/);
  assert.match(ui, /slice: true, \/\/ 3\.5\.6 \(items 2 and 4\)/, "on in Big Picture");
  assert.match(ui, /if \(passPending \|\| routeChanged\(\)\) \{ passNow\("route", true\); return; \}|if \(routeChanged\(\)\) \{ passNow\("route", true\); return; \}/, "a route change still passes before its first frame");
});

test("item 4: the sheet is built again only when Steam's class maps changed", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(sheet && key === builtMapsKey\) next = sheet;/, "the same maps: the same sheet, no new build");
  assert.match(ui, /if \(sheet && learnedRevision\(\) !== sheetLearned\) \{ sheet = undefined; builds = 0; builtMapsKey = ""; \}/, "a learned class still rebuilds it");
});

// ---- Item 2: the dirty queue and recycled covers ----

function queueFixture() {
  const frames = [], decorated = [];
  let clock = 0;
  const queue = m.createDirtyQueue({ now: () => clock, frame: run => { frames.push(run); return frames.length; },
    keyOf: el => m.capsuleKey(el.appid, el.src), decorate: el => { decorated.push(`${el.id}:${el.appid}`); clock += el.cost ?? 0.5; return el.sized !== false; } });
  const flush = () => { while (frames.length) frames.shift()(); };
  return { queue, frames, decorated, flush };
}

test("item 2: a cover is decorated once per app; a recycled cover showing another app is decorated again", () => {
  const f = queueFixture();
  const tile = { id: "t1", appid: 400, isConnected: true };
  f.queue.add(tile); f.queue.add(tile);
  assert.equal(f.frames.length, 1, "coalesced into one frame");
  f.flush();
  assert.deepEqual(f.decorated, ["t1:400"]);
  f.queue.add(tile); f.flush();
  assert.deepEqual(f.decorated, ["t1:400"], "already decorated for this app: skipped");
  // Steam's virtualised grid reuses the element for another game as the grid scrolls.
  tile.appid = 620;
  assert.equal(f.queue.seen(tile), false);
  f.queue.add(tile); f.flush();
  assert.deepEqual(f.decorated, ["t1:400", "t1:620"], "the recycled cover gets its marks for the new app");
  // A cover still laying out (no size) is not remembered.
  const late = { id: "t2", appid: 10, isConnected: true, sized: false };
  f.queue.add(late); f.flush(); late.sized = true; f.queue.add(late); f.flush();
  assert.deepEqual(f.decorated.slice(-2), ["t2:10", "t2:10"]);
  // A cover gone from the page is skipped.
  f.queue.add({ id: "gone", appid: 5, isConnected: false }); f.flush();
  assert.ok(!f.decorated.includes("gone:5"));
});

test("item 2: the queue keeps to its frame budget and yields the rest to the next frame", () => {
  const f = queueFixture();
  for (let i = 0; i < 20; i++) f.queue.add({ id: `c${i}`, appid: 100 + i, isConnected: true, cost: 1 });
  f.frames.shift()();
  assert.equal(f.decorated.length, 4, "4 ms of work in one frame");
  assert.equal(f.frames.length, 1, "the rest is asked for on the next frame");
  f.flush();
  assert.equal(f.decorated.length, 20, "no cover misses its marks");
  assert.equal(m.capsuleKey(undefined, "a.jpg"), "art:a.jpg");
  assert.equal(m.capsuleKey("730", "a.jpg"), "app:730");
  assert.equal(m.capsuleKey(0, ""), "");
});

test("item 2: Library covers go through the queue by their art; Quick Access's layers are cleared again only after a change", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /keyOf: box => capsuleKey\(undefined, box\?\.querySelector\?\.\("img"\)\?\.getAttribute\?\.\("src"\)\),/);
  assert.match(ui, /for \(let i = 0; i < record\.addedNodes\.length && i < 32; i\+\+\) queueCapsules\(doc, record\.addedNodes\[i\], capsule\);/, "the covers a change added");
  assert.match(ui, /badgeQueueFor\(doc\)\.add\(box\)/, "and every rendered cover at most once a second (recycled in place)");
  assert.match(ui, /recheckDue\(panelCleared\.get\(element\), deps\.now\(\), PANEL_CLEAR_RECHECK_MS, panelDirty\.has\(element\)\)/);
  assert.match(ui, /notePanelChanges\(doc, records\); \/\/ 3\.5\.6 \(item 2\)/);
  assert.equal(m.recheckDue(undefined, 0, 3000), true);
  assert.equal(m.recheckDue(1000, 2000, 3000), false);
  assert.equal(m.recheckDue(1000, 2000, 3000, true), true, "a change inside the panel");
  assert.equal(m.recheckDue(1000, 4000, 3000), true, "a theme's stylesheet changes no element: read again in time");
});

// ---- Item 3: the sheet's broad selectors ----

test("item 3: Core's sheet gains no subject-universal or substring selector, and no raw hashed Steam class", () => {
  const ab = loadTs("coreStyleAb.ts", {}, new Map());
  const styles = loadTs("coreUiStyles.ts", {}, new Map());
  const anyMap = new Proxy({}, { get: (_, map) => typeof map === "string" ? new Proxy({}, { get: (_, key) => typeof key === "string" ? `M_${map}_${key}` : undefined, has: () => true }) : undefined, has: () => true });
  const css = styles.buildCoreUiCssSource(anyMap, {}).css;
  const split = s => { const out = []; let d = 0, cur = ""; for (const c of s) { if (c === "(" || c === "[") d++; else if (c === ")" || c === "]") d--; if (c === "," && d === 0) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out.map(x => x.trim()); };
  const subject = s => { let d = 0, last = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === "(" || c === "[") d++; else if (c === ")" || c === "]") d--; else if (d === 0 && " >+~".includes(c)) last = i + 1; } return s.slice(last).trim(); };
  let universal = 0;
  for (const rule of ab.splitRules(css)) if (rule.selector) for (const part of split(rule.selector)) if (/^\*/.test(subject(part))) universal++;
  // 3.5.6 measured: 393 selectors whose subject is "*" or a bare :is()/:not(); 206 of them end in "*". Ceilings, never raised.
  assert.ok(universal <= 206, `selectors ending in "*": ${universal}`);
  assert.ok(ab.sheetStats(css).kinds.substring <= 48, "no new [class*=] substring match");
  assert.doesNotMatch(css, /_3sa1NXudhvcc1U7HrlLdNQ|_10UEltu4AI_3DLNZNxiwMb/, "the in-game wrapper is never styled by its hashed class");
  assert.doesNotMatch(source("core3506.ts"), /content-visibility/, "no content-visibility on rows Steam scrolls into view by focus");
});

// ---- Item 5a: the Library strip on Completed ----

function completedLibrary() {
  const dom = new JSDOM(`<body><div id="page"><div id="row"><div class="Tab Selected">Completed<span class="TabCount"></span></div></div>` +
    `<div id="grid"><div id="c0" class="cover" tabindex="0"><img alt="Milk inside a bag of milk inside a bag of milk"></div>` +
    `<div id="c1" class="cover" tabindex="0" aria-label="Spy Fox in Dry Cereal"><img></div></div></div></body>`);
  const doc = dom.window.document;
  const box = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height, width, height, x: left, y: top });
  doc.getElementById("row").getBoundingClientRect = () => box(0, 40, 1348, 60);
  doc.getElementById("grid").getBoundingClientRect = () => box(36, 130, 1276, 628);
  return { doc, row: doc.getElementById("row"), grid: doc.getElementById("grid"), page: doc.getElementById("page") };
}
const titleIn = doc => doc.querySelector(`#core-library-strip .${strip.FOCUS_STRIP_TITLE_CLASS}`)?.textContent;

test("item 5a: Completed's late count keeps the title (same tab), a real tab switch still clears it", () => {
  assert.equal(m.stripTabSwitched("Completed|", "Completed|10"), false, "the count arrived: same tab");
  assert.equal(m.stripTabSwitched("Completed|9", "Completed|10"), false);
  assert.equal(m.stripTabSwitched("Completed|10", "All games|1652"), true, "R1: a new tab");
  assert.equal(m.stripTabSwitched("|10", "|12"), true, "no names read: a new count is a new tab, as in 3.5.4");
  assert.equal(m.stripTabSwitched(undefined, "Completed|10"), false);
  const lib = completedLibrary();
  let key = "Completed|";
  const show = tabKey => strip.syncFocusStrip(lib.doc, "core-library-strip", { show: true, row: lib.row, grid: lib.grid, host: lib.page, meta: "", tabKey, keyOf: () => key });
  show(key);
  const cover = lib.doc.getElementById("c0");
  strip.setFocusStripTitle(lib.doc, cover, () => undefined);
  assert.equal(titleIn(lib.doc), "Milk inside a bag of milk inside a bag of milk", "the whole name, never cut");
  // Completed's count fills after the tab shows: the pass and the focus path both see "Completed|10".
  key = "Completed|10";
  show(key);
  assert.equal(titleIn(lib.doc), "Milk inside a bag of milk inside a bag of milk", "3.5.5: \"\" until a re-read 1.6 s later");
  strip.setFocusStripTitle(lib.doc, cover, () => undefined);
  assert.equal(titleIn(lib.doc), "Milk inside a bag of milk inside a bag of milk", "the same cover is not refused as the previous tab's");
  // R1 to another tab: cleared at once, and the old cover is refused.
  key = "All games|1652";
  strip.setFocusStripTitle(lib.doc, cover, () => undefined);
  assert.equal(titleIn(lib.doc), "");
});

test("item 5a: a cover with no overview name and no alt text is named by its own label", () => {
  assert.equal(m.coverLabel({ ariaLabel: "  Spy Fox  in Dry Cereal " }), "Spy Fox in Dry Cereal");
  assert.equal(m.coverLabel({ ariaLabel: "12345", title: "Saints Row" }), "Saints Row", "never an id");
  assert.equal(m.coverLabel({}), "");
  const lib = completedLibrary();
  strip.syncFocusStrip(lib.doc, "core-library-strip", { show: true, row: lib.row, grid: lib.grid, host: lib.page, meta: "", tabKey: "Completed|10" });
  strip.setFocusStripTitle(lib.doc, lib.doc.getElementById("c1"), () => undefined);
  assert.equal(titleIn(lib.doc), "Spy Fox in Dry Cereal");
});

// ---- Item 5b: the Control Map and the stars check ----

test("item 5b: a game overlay's document (plain black by design, the Control Map included) is not asked for stars", () => {
  const dom = new JSDOM(`<body><div class="_3sa1NXudhvcc1U7HrlLdNQ _10UEltu4AI_3DLNZNxiwMb" style="background:#000000;position:fixed;inset:0"></div></body>`);
  const { window } = dom, doc = window.document;
  Object.defineProperty(window, "innerWidth", { value: 1348 });
  Object.defineProperty(window, "innerHeight", { value: 758 });
  doc.elementsFromPoint = () => [doc.querySelector("div"), doc.body, doc.documentElement];
  const unmarked = checks.checkStars(doc);
  assert.equal(unmarked[0].ok, false, "without Core's marker the black wrapper fails, as in the 3.5.5 in-game tour");
  doc.documentElement.setAttribute("data-core-ingame-still", "");
  const marked = checks.checkStars(doc);
  assert.equal(marked[0].ok, true);
  assert.match(marked[0].where, /plain black by design/);
  assert.equal(m.starsExempt3506({ stillMarked: false }), false);
});

// ---- Item 5c: settle and images that never finish ----

test("item 5c: an arrived, still page is captured 3 s after it went quiet, whatever images are still loading", () => {
  const settle = tour.createSettle(tour.SETTLE_SLOW, 0);
  const sample = { reached: true, pendingImages: 13, animations: 0, nodes: 500 };
  let verdict;
  for (let t = 0; t <= 15000; t += 200) { verdict = settle.push(sample, t); if (verdict.state !== "wait") break; }
  assert.equal(verdict.state, "settled");
  assert.ok(verdict.waitedMs <= 4000, `captured after ${verdict.waitedMs} ms (3.5.5: the 15.2 s timeout)`);
  assert.equal(verdict.imagesPending, 13, "the capture says how many were still loading");
  const moving = tour.createSettle(tour.SETTLE_SLOW, 0);
  let nodes = 0, last;
  for (let t = 0; t <= 15000; t += 200) { last = moving.push({ ...sample, nodes: nodes++ }, t); if (last.state !== "wait") break; }
  assert.equal(last.state, "timeout", "a page still changing is not captured early");
  const fine = tour.createSettle(tour.SETTLE_SLOW, 0);
  let ok;
  for (let t = 0; t <= 15000; t += 200) { ok = fine.push({ ...sample, pendingImages: 0 }, t); if (ok.state !== "wait") break; }
  assert.equal(ok.state, "settled");
  assert.equal(ok.imagesPending, undefined, "loaded pages read as before");
  assert.match(source("coreUiTour.ts"), /image\(s\) still loading, not waited for/);
});

// ---- Item 5d: the tour's long tasks and its captures ----

test("item 5d: a long task that overlaps a capture's pause is the capture's, even when it starts just before it", () => {
  const gaps = [[10_000, 11_200]];
  assert.equal(m.overlapsGap({ abs: 9_980, duration: 1_150 }, gaps), true, "starts 20 ms before the pause");
  assert.equal(m.overlapsGap({ abs: 10_500, duration: 300 }, gaps), true);
  assert.equal(m.overlapsGap({ abs: 12_000, duration: 400 }, gaps), false, "a page's own task after the capture counts");
  assert.equal(m.overlapsGap({ abs: 9_000, duration: 100 }, gaps), false);
  assert.match(source("CoreUiTourPanel.tsx"), /const kept = tasks\.filter\(task => !inGap\(task\.start\) && !captureTask\(task\)\);/);
});

// ---- Item 6: the update check's plugins step ----

const healthRows = (...rows) => rows;
test("item 6: only Core's own plugins fail the plugins step; another plugin is a warning that names it", () => {
  const other = m.pluginsStep(healthRows({ id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["cec-remote"] } }));
  assert.deepEqual({ ...other }, { status: "warning", reason: "cec-remote didn't load" });
  const ours = m.pluginsStep(healthRows({ id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["cec-remote", "eternal-assemble"] } }));
  assert.equal(ours.status, "failed");
  assert.equal(ours.reason, "eternal-assemble didn't load");
  for (const name of ["Core", "gaming-mode", "The Collector", "eternal-mix", "Awesome Mix", "Forge", "eternal-forge", "Assemble", "Armory", "eternal-armory"])
    assert.equal(m.isCoreOwnPlugin(name), true, name);
  for (const name of ["cec-remote", "CSS Loader", "SteamGridDB", ""]) assert.equal(m.isCoreOwnPlugin(name), false, name);
  assert.equal(m.pluginsStep(healthRows({ id: "plugin-failures", level: "attention", state: "found", data: { plugins: ["Awesome Mix"] } })).status, "failed");
  assert.equal(m.pluginsStep(healthRows({ id: "plugin-failures", level: "attention" })).status, "failed", "a failure naming no plugin cannot be shown to be another's");
  assert.equal(m.pluginsStep(healthRows({ id: "decky-plugins", level: "attention", state: "not-loaded", data: { plugins: [] } })).status, "failed", "Decky not loaded at all");
  assert.equal(m.pluginsStep(healthRows({ id: "decky-plugins", level: "ok" }, { id: "plugin-failures", level: "ok" })).status, "ok");
  const many = m.pluginsStep(healthRows({ id: "decky-plugins", level: "attention", data: { plugins: ["a1", "b2", "c3", "d4"] } }));
  assert.equal(many.reason, "a1, b2, c3 +1 didn't load");
});

test("item 6: the update check passes with another plugin's failure and offers no Undo", async () => {
  let now = 0;
  const deps = {
    now: () => now, wait: async ms => { now += ms; },
    agent: {
      conditions: async () => ({ ok: true, version: "3.5.6", decky: "Healthy", heartbeatAgoSeconds: 5, inputIdleSeconds: 0, gameRunning: false }),
      facts: async () => ({ ok: true, version: "3.5.6", plugin: "3.5.6", kept: "3.5.5", frameAccess: "granted", backupConfigured: true }),
      health: async () => ({ rows: [{ id: "decky-plugins", level: "attention", state: "errors", data: { plugins: ["cec-remote"] } }, { id: "plugin-failures", level: "ok" }] }),
    },
    steam: { route: () => "/library/home", runningApp: () => 0, sideMenu: () => 0, coreTab: () => undefined, qamTab: () => undefined, openQam: () => {}, closeMenus: () => {} },
    dom: { coreUiMarked: () => true, homeDrawn: () => true, qamDrawn: () => false },
    controllerIdleSeconds: () => 0, bootCue: () => undefined, installedPlugins: () => ["Core"], ownPluginNames: ["Playhub", "Core", "gaming-mode"], interrupted: () => false,
  };
  const { report } = await smoke.runUpdateSmoke(deps, { version: "3.5.6", plugin: "3.5.6", from: "3.5.5" });
  const step = report.steps.find(s => s.key === "plugins");
  assert.equal(step.status, "warning");
  assert.equal(step.reason, "cec-remote didn't load");
  assert.equal(report.ok, true);
  assert.equal(report.undoOffered, false);
  assert.equal(smoke.smokeToast(report), "none");
});

test("3.5.6: Core's look rules hold in the new files", () => {
  for (const file of ["core3506.ts"]) {
    const text = source(file);
    assert.ok(!text.includes(":has(") || /no :has\(\)/.test(text), `${file}: no :has()`);
    assert.ok(!/\[class\*=/.test(text), `${file}: no [class*=]`);
    assert.ok(!/#1a9fff|#1A9FFF|#1b2838|#66c0f4/.test(text), `${file}: no Steam blue`);
    assert.doesNotMatch(text, /\bgold\b/i);
  }
});

// ---- The performance overlay's top-edge strip (the coordinator's 3.5.6 addition; Gemini's bundle, section 3) ----

const panel = loadTs("coreQuickPanel.ts", {}, new Map());
const perf3503 = loadTs("core3503Perf.ts", {}, new Map());
const liveController = loadTs("quickSettings/livePerformanceController.ts", {}, new Map());

test("overlay: position and surface are one store with the mode; an agent before 3.5.6 shows no new control", () => {
  assert.deepEqual([...panel.OVERLAY_ALIGNS_3506], [...m.OVERLAY_ALIGNS], "the pure panel's lists equal core3506's");
  assert.deepEqual([...panel.OVERLAY_SURFACES_3506], [...m.OVERLAY_SURFACES]);
  const answer = panel.parseCoreQuick({ overlay: { supported: true, levels: ["off", "fps", "compact", "full"], level: "compact", corner: "top-left", source: "core",
    corners: ["top-left"], sources: ["core", "steam"], aligns: ["top-left", "top-center", "full-width", "sideways"], align: "full-width", surfaces: ["glass", "amoled", "minimal"], surface: "glass" } });
  assert.deepEqual({ align: answer.overlay.align, surface: answer.overlay.surface, aligns: [...answer.overlay.aligns], surfaces: [...answer.overlay.surfaces] },
    { align: "full-width", surface: "glass", aligns: ["top-left", "top-center", "full-width"], surfaces: ["glass", "amoled", "minimal"] });
  const old = panel.parseCoreQuick({ overlay: { supported: true, levels: ["off", "fps", "compact", "full"], level: "fps", corner: "bottom-right", source: "core", corners: [], sources: [] } });
  assert.deepEqual([old.overlay.align, old.overlay.surface, old.overlay.aligns.length], ["top-left", "amoled", 0], "AMOLED, top-left; no control");
  assert.ok(panel.quickRows({ toggles: true, overlay: true, perGame: false, overlayLook: true }).includes("overlay-look"));
  assert.ok(!panel.quickRows({ toggles: true, overlay: true, perGame: false }).includes("overlay-look"), "only while the strip is drawn by Core and on");
  assert.equal(panel.ROW_HEIGHT["overlay-look"], 44, "counted in Quick Access's fit");
  const cc = source("ControlCenter.tsx");
  assert.match(cc, /if \(pane === "overlay-look" && quick\?\.overlay\) return <OverlayLookPane/, "Quick Access > Core: its pane");
  assert.match(cc, /quick\.overlay\.aligns\.length > 1 \? <OverlayLookRows locale=\{locale\} overlay=\{quick\.overlay\} onChange=\{setQuick\} \/> : null/, "Settings > Core > Display: the same rows");
  assert.match(source("api.ts"), /change\.overlayAlign \|\| change\.overlaySurface/, "a look choice is an overlay choice (the 5 s read does not undo it)");
});

test("overlay: words in Core's 12 languages; AMOLED by default", () => {
  assert.equal(m.overlayLookLanguages.length, 12);
  for (const language of m.overlayLookLanguages) {
    const words = m.overlayLookWords(language);
    for (const value of [words.look, words.align, words.surface, ...Object.values(words.aligns), ...Object.values(words.surfaces)]) assert.ok(value && value.length < 40, `${language}: ${value}`);
  }
  assert.equal(m.overlayLookWords("en").aligns["top-center"], "Top centre");
  assert.equal(m.DEFAULT_OVERLAY_SURFACE, "amoled");
  assert.deepEqual({ ...m.overlayLookOf({ align: "x", surface: "minimal" }) }, { align: "top-left", surface: "minimal" });
});

test("overlay: the HUD options carry position, surface and the LSFG pill; a match needs all of them", () => {
  const look = { align: "top-center", surface: "glass", lsfg: "2x" };
  assert.deepEqual({ ...perf3503.hudOptionsFor("compact", "top-left", look) }, { enabled: true, detail: 3, corner: 1, align: "top-center", surface: "glass", lsfg: "2x" });
  assert.deepEqual({ ...perf3503.hudOptionsFor("fps", "top-left") }, { enabled: true, detail: 1, corner: 1 }, "no look: the 3.5.5 options");
  const state = { enabled: true, detail: 3, corner: 1, align: "top-center", surface: "glass", lsfg: "2x" };
  assert.equal(perf3503.hudMatches(state, "compact", "top-left", look), true);
  assert.equal(perf3503.hudMatches({ ...state, surface: "amoled" }, "compact", "top-left", look), false, "a new surface is applied");
  assert.equal(perf3503.hudMatches({ ...state, lsfg: null }, "compact", "top-left", look), false, "a new pill is applied");
  assert.equal(perf3503.hudMatches({ enabled: true, detail: 3, corner: 1 }, "compact", "top-left", look), true, "an agent before the strip is not asked");
  assert.equal(m.lsfgPill("3x"), "3x");
  assert.equal(m.lsfgPill("1x"), "");
  assert.equal(m.lsfgPill("<b>"), "");
});

test("overlay: the controller sends the new fields only to an agent that knows them", async () => {
  assert.ok(liveController.livePerformanceState({ enabled: true, detail: 3, corner: 1, transparent: false, refreshMs: 20, appId: 1, status: "Running", align: "full-width", surface: "minimal", lsfg: "2x" }));
  assert.equal(liveController.livePerformanceState({ enabled: true, detail: 3, corner: 1, transparent: false, refreshMs: 20, appId: 1, status: "Running", align: "bottom" }), null);
  for (const agentKnows of [true, false]) {
    const sent = [];
    const base = { enabled: true, detail: 3, corner: 1, transparent: false, refreshMs: 20, appId: 1, status: "Running", lease: null, ...(agentKnows ? { align: "top-left", surface: "amoled", lsfg: null } : {}) };
    const controller = liveController.createLivePerformanceController({
      get: async () => base, send: async request => { sent.push(request); return { ok: true, state: { ...base, ...request, status: "Running" } }; },
      app: () => 1, schedule: () => 1, cancel: () => {} });
    await controller.refresh();
    await controller.change({ align: "full-width", surface: "glass", lsfg: "2x" });
    const configure = sent.filter(request => request.action === "configure").at(-1);
    assert.ok(configure, "configured");
    if (agentKnows) assert.deepEqual([configure.align, configure.surface, configure.lsfg], ["full-width", "glass", "2x"]);
    else assert.ok(!("align" in configure) && !("surface" in configure) && !("lsfg" in configure), "a 3.5.5 agent refuses unknown fields");
  }
});

test("overlay: the LSFG pill follows the running game's profile, asked only when the game changes", async () => {
  const quickOverlay = loadTs("coreQuickOverlay.ts", { "./quickSettings/steamPerformanceMonitor": { steamPerformanceMonitor: () => null } }, new Map());
  const changes = [];
  const driver = { read: () => ({ enabled: true, detail: 3, corner: 1, align: "top-left", surface: "amoled", lsfg: null }), change: async options => { changes.push(options); return true; }, refresh: async () => {}, holdSteam: async () => {}, releaseSteam: async () => {} };
  const slot = Symbol.for("core.performanceOverlay.driver.v1");
  globalThis[slot] = driver;
  let app = 0, asked = 0, tick;
  const stop = quickOverlay.watchOverlayLsfg({ runningApp: () => app, lsfg: async id => { asked++; return { lsfg: id === 42 ? "3x" : "" }; }, every: run => { tick = run; return () => {}; } });
  await new Promise(r => setTimeout(r, 0));
  assert.equal(asked, 0, "no game: nothing asked");
  app = 42; tick(); await new Promise(r => setTimeout(r, 0));
  assert.equal(asked, 1);
  assert.equal(quickOverlay.overlayLsfgNow(), "3x");
  assert.equal(changes.at(-1)?.lsfg, "3x", "the pill reaches Core's overlay");
  tick(); await new Promise(r => setTimeout(r, 0));
  assert.equal(asked, 1, "the same game: not asked again");
  app = 0; tick(); await new Promise(r => setTimeout(r, 0));
  assert.equal(quickOverlay.overlayLsfgNow(), "", "the game ended: no pill");
  assert.equal(changes.at(-1)?.lsfg, "");
  stop();
  delete globalThis[slot];
  assert.match(source("index.tsx"), /lsfg: appId => controlCall<\[number\], any>\("core_overlay_lsfg", appId\)/);
  assert.match(readFileSync(join(root, "main.py"), "utf8"), /async def core_overlay_lsfg\(self, app_id=0\):/);
});

test("overlay: the in-game pass captures FPS and Compact (Full already) and checks the strip docks at the top edge", () => {
  assert.deepEqual({ ...m.stripModeVerdict("fps", { visible: true, level: "fps", rect: [48, 0, 400, 52] }) }, { ok: true, line: "overlay fps: 400x52 at top 0 (docked), scale 2.00" });
  assert.equal(m.stripModeVerdict("compact", { visible: true, level: "compact", rect: [72, 72, 900, 660] }).ok, false, "3.5.5's floating box fails");
  assert.equal(m.stripModeVerdict("full", { visible: false, level: null, rect: null }).ok, false);
  const t = source("coreUiTour.ts");
  assert.match(t, /for \(const mode of \["fps", "compact"\] as const\) \{/);
  assert.match(t, /await page\(`\$\{INGAME_PERF_KEY\}-\$\{mode\}`/);
  assert.match(source("coreInGameRuntime.ts"), /async perfOverlayMode\(level: "fps" \| "compact" \| "full"\) \{/);
});

test("overlay: Core's look in the new code (crimson, no Steam blue, no :has() or [class*=], tabular digits)", () => {
  const agent = file => readFileSync(join(root, "..", "GamingModeAgent", "GamingMode.Services", file), "utf8");
  const look = agent("LivePerformanceCoreLook.cs"), surface = agent("LivePerformanceHudSurface.cs");
  assert.match(look, /internal static double Height\(CoreOverlayLevel level\) => level switch \{\r?\n\s+CoreOverlayLevel\.Fps => 26, CoreOverlayLevel\.Compact => 28, CoreOverlayLevel\.Full => 50/);
  assert.match(look, /CoreOverlaySurface\.Glass => \(199, 0, 0, 0\), CoreOverlaySurface\.Amoled => \(255, 0, 0, 0\)/);
  assert.match(look, /internal static readonly double\[\] GuideMs = \{ 8\.3, 16\.6 \};/);
  assert.match(surface, /private static string Template\(string text\)/, "widths from every digit as 0: no jitter");
  assert.match(surface, /internal bool Animates => false;/, "no per-frame redraw");
  for (const text of [look, surface, source("ControlCenter.tsx")]) {
    assert.doesNotMatch(text, /#1a9fff|#1A9FFF|#66c0f4|#1b2838/);
  }
  assert.doesNotMatch(look, /new\("latency/, "added latency is not measured, so it has no cell");
});
