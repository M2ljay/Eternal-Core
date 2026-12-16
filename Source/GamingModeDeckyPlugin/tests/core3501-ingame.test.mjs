// Eternal Core 3.5.1, stream C (QUEUE-3.4.15 BF2, BE3, BE4, BE5; core3501InGame.ts): Walkthrough over a game handed to
// Big Picture (never a web page over the game, one hand-off at a time), the overlay guard that stops a runaway pass in an
// overlay document, the palette reader's walk bounded, Controller settings reached the controller's way, the overlay
// menu's edge lines found and cleared by what draws them, and Quick Access never painted beside the Steam menu.
// Evidence: /home/claude/work/tour3428/g (03/04-ingame-*.jpg), core-ui-snapshot-ingame-20261210-042705.json, the
// 3.4.28 agent log (04:26-04:27). Source regexes normalise CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = file => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const ig = loadTs("core3501InGame.ts", {}, cache);
const dom = loadTs("coreUiDom.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);
const walk = loadTs("coreWalkthroughMenu.ts", {}, cache);

// ---- BF2: the overlay guard ----
test("BF2: the overlay guard holds a document only after two over-budget seconds in a row, for the cooldown", () => {
  const g = ig.createOverlayGuard({ windowMs: 1000, budgetMs: 100, runs: 10, strikes: 2, cooldownMs: 5000 });
  const key = "pass:MainMenu_uid10";
  // One heavy first second (the first pass reads a whole page): no trip.
  assert.equal(g.spend(key, 150, 0), undefined);
  assert.equal(g.allow(key, 500), true);
  // A calm second clears the strike.
  assert.equal(g.spend(key, 10, 1000), undefined);
  assert.equal(g.spend(key, 150, 2000), undefined);
  // The next second over budget again: the second strike trips it.
  const trip = g.spend(key, 150, 3000);
  assert.ok(trip, "tripped");
  assert.equal(trip.key, key);
  assert.equal(g.allow(key, 3001), false);
  assert.equal(g.held(key, 7999), true);
  assert.equal(g.allow(key, 8000), true, "free after the cooldown");
  assert.equal(g.trips().length, 1);
  // Too many runs a second count as over budget too (a pass re-triggering itself).
  const r = ig.createOverlayGuard({ windowMs: 1000, budgetMs: 1000, runs: 5, strikes: 2, cooldownMs: 100 });
  for (let i = 0; i < 6; i++) r.spend("k", 1, i * 10);
  let tripped;
  for (let i = 0; i < 6 && !tripped; i++) tripped = r.spend("k", 1, 1000 + i * 10);
  assert.ok(tripped, "runs alone trip it");
  // Another document is untouched.
  assert.equal(g.allow("pass:QuickAccess_uid10", 3001), true);
});

test("BF2: the guard keys only a game overlay's documents and runGuarded skips held work", () => {
  assert.equal(ig.overlayGuardKey({ title: "MainMenu_uid10" }), "pass:MainMenu_uid10");
  assert.equal(ig.overlayGuardKey({ title: "SP Overlay: 11656/589831/0" }, "layout"), "layout:SP Overlay: 11656/589831/0");
  assert.equal(ig.overlayGuardKey({ title: "Steam Big Picture Mode" }), undefined);
  const g = ig.createOverlayGuard({ windowMs: 1000, budgetMs: 1, runs: 100, strikes: 1, cooldownMs: 1000 });
  let t = 0, ran = 0;
  const now = () => t;
  assert.equal(ig.runGuarded(g, "k", now, () => { ran++; t += 5; }), "tripped");
  assert.equal(ig.runGuarded(g, "k", now, () => { ran++; }), "held");
  assert.equal(ran, 1);
  assert.equal(ig.runGuarded(g, undefined, now, () => { ran++; }), "ran", "no key: no guard");
  const root = { attrs: {}, getAttribute(n) { return this.attrs[n] ?? null; }, setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; } };
  ig.markGuard({ documentElement: root }, true);
  assert.equal(root.attrs[ig.OVERLAY_GUARD_ATTRIBUTE], "held");
  ig.markGuard({ documentElement: root }, false);
  assert.equal(root.attrs[ig.OVERLAY_GUARD_ATTRIBUTE], undefined);
  const shared = {};
  assert.equal(ig.overlayGuard(shared), ig.overlayGuard(shared), "one guard per host");
  assert.match(ig.guardLine({ key: "pass:MainMenu_uid10", ms: 900, runs: 30, at: 0 }), /overlay guard: pass:MainMenu_uid10 spent 900 ms in 30 runs/);
});

test("BF2: Core UI's passes and has-marks in an overlay document run under the guard; the in-game look too", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /const guardKey = overlayGuardKey\(doc\);\n\s*if \(guardKey && !overlayGuard\(\)\.allow\(guardKey, deps\.now\(\)\)\) \{ markGuard\(doc, true\); continue; \}/);
  // 3.5.6: the time a document's pass spent, across its slices, goes on the guard (the gaps between slices do not).
  assert.match(ui, /if \(guardKey\) spendGuard\(doc, guardKey, spent \+ deps\.now\(\) - mark\);/);
  assert.match(ui, /function markHasSoon[^]*?if \(guardKey && !overlayGuard\(\)\.allow\(guardKey, deps\.now\(\)\)\) return;/);
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /const key = overlayGuardKey\(doc, "layout"\);/);
  // 3.5.3: the cap per document and open lives in ownerHookStep (core3503InGame.ts), handed OWNER_TRIES_PER_OPEN.
  assert.match(rt, /\{ tries: OWNER_TRIES_PER_OPEN, retryMs: OWNER_RETRY_MS, remounts: OWNER_HOOKS\.remounts \}/);
  assert.match(source("core3428InGame.ts"), /at most one look a frame/);
});

test("BF2: the palette reader's walk is bounded by the elements it walks, not only the new ones it reads", () => {
  // 5000 elements already read: 3.4.28 walked all of them on every pass.
  let visits = 0;
  const make = depth => {
    const node = { tagName: "DIV", className: "", children: [], hasAttribute: () => { visits++; return true; }, getAttribute: name => (name === dom.PALETTE_KEY_ATTRIBUTE ? "" : null), matches: () => false };
    if (depth < 4) for (let i = 0; i < 8; i++) node.children.push(make(depth + 1));
    return node;
  };
  const root = make(0);
  dom.markGamePalette(root, { getComputedStyle: () => ({}), innerWidth: 1347, innerHeight: 758 }, 50);
  assert.ok(visits <= Math.max(dom.PALETTE_VISIT_MIN, 50 * dom.PALETTE_VISIT_FACTOR), `walked ${visits}`);
  assert.ok(visits > 0);
});

// ---- BF2: the web hand-off ----
const flush = () => new Promise(resolve => setTimeout(resolve, 5));
test("BF2: Walkthrough from the overlay: the overlay back to the game, Big Picture in front, then the page; a second press refused", async () => {
  const order = [], logs = [];
  let t = 0;
  const handoff = ig.createWebHandoff({ now: () => t, defer: (run, ms) => { setTimeout(run, Math.min(ms, 1)); }, log: line => logs.push(line),
    leaveOverlay: () => { order.push("overlay-back"); return "running-app"; }, bringForward: async () => { order.push("front"); return true; }, openWeb: url => { order.push(`web ${url}`); return true; } });
  assert.deepEqual(handoff("https://www.youtube.com/results?search_query=x", "Walkthrough", true), ["overlay-back", "front", "web"]);
  assert.deepEqual(handoff("https://www.youtube.com/results?search_query=x", "Walkthrough", true), ["busy"]);
  for (let i = 0; i < 6; i++) await flush();
  assert.deepEqual(order, ["overlay-back", "front", "web https://www.youtube.com/results?search_query=x"], "nothing opens before the overlay stepped back and Big Picture came forward");
  assert.ok(logs.some(line => /ignored \(a hand-off is already under way\)/.test(line)));
  assert.ok(logs.some(line => /overlay back to the game \(running-app\), Big Picture in front, page opened there/.test(line)));
  // After the guard: allowed again. Outside a game's overlay: the page opens at once. No URL: nothing.
  t += ig.WEB_HANDOFF_GUARD_MS;
  assert.deepEqual(handoff("u", "Walkthrough", false), ["web"]);
  assert.deepEqual(handoff(undefined, "Walkthrough", true), ["no-url"]);
});

test("BF2: the dry-run verdict and the tour's line", () => {
  assert.deepEqual(ig.webHandoffVerdict({ order: ["overlay-back", "front", "web"], second: ["busy"] }), { ok: true });
  assert.match(ig.webHandoffVerdict({ order: ["web", "front"], second: ["busy"] }).why, /ran web > front/);
  assert.match(ig.webHandoffVerdict({ order: ["overlay-back", "front", "web"], second: ["overlay-back"] }).why, /not refused/);
  assert.match(ig.webHandoffVerdict(undefined).why, /no web hand-off/);
  assert.match(tour.webHandoffLine3501({ order: ["overlay-back", "front", "web"], second: ["busy"] }), /: ok$/);
  assert.match(tour.webHandoffLine3501({ order: ["web"], second: [] }), /: wrong$/);
});

test("BF2: no path opens a web page over the game: column rows and the menu row go through the hand-off", () => {
  const rt = source("coreInGameRuntime.ts");
  const wt = rt.slice(rt.indexOf("function walkthroughFromColumn"), rt.indexOf("// A ROM's Achievements from the game column"));
  assert.match(wt, /if \(!overlay\) \{ openWalkthrough\(name\); return; \}\n\s*webHandoff\(walkthroughUrl\(name\), "Walkthrough", true, instance\);/);
  assert.doesNotMatch(wt, /bringBigPictureForward/);
  const guides = rt.slice(rt.indexOf("function guidesFromColumn"), rt.indexOf("// ---- 3.5.1 (BF2): every web page"));
  assert.match(guides, /if \(overlay\) \{ webHandoff\(url, "ROM Guides", true, instance\); return; \}/);
  assert.match(rt, /leaveOverlay: \(\) => \{\n\s*const target = handoffInstance;/);
  assert.match(rt, /\(globalThis as any\)\[WEB_HANDOFF_KEY\] = /);
  assert.match(source("coreGuides.tsx"), /if \(typeof handoff === "function" && isOverlayView\(view\)\) \{ try \{ handoff\(walkthroughUrl\(name\), "Walkthrough \(menu row\)"\); return true; \}/);
});

test("BF2: the menu row's watcher leaves the window alone when the hand-off took it off the route", async () => {
  const later = [];
  let backs = 0;
  const history = { pushState() {}, replaceState() {}, back() { backs++; } };
  const view = { history, document: { title: "MainMenu_uid10" } };
  walk.watchWalkthroughHistory(view, v => v === view, run => later.push(run));
  view.history.pushState({}, "", "/routes/core/walkthrough");
  later.splice(0).forEach(run => run());
  assert.equal(backs, 0, "the overlay stepped back to the game itself");
  const view2 = { history: { pushState() {}, replaceState() {}, back() { backs++; } } };
  walk.watchWalkthroughHistory(view2, () => {}, run => later.push(run));
  view2.history.pushState({}, "", "/routes/core/walkthrough");
  later.splice(0).forEach(run => run());
  assert.equal(backs, 1, "Big Picture's window steps back as before");
  assert.equal(walk.isOverlayView({ document: { title: "QuickAccess_uid10" }, SteamUIStore: { MainRunningAppID: 2161700 } }), true);
  assert.equal(walk.isOverlayView({ document: { title: "QuickAccess_uid10" }, SteamUIStore: { MainRunningAppID: 0 } }), false);
  assert.equal(walk.isOverlayView({ document: { title: "Steam Big Picture Mode" }, SteamUIStore: { MainRunningAppID: 7 } }), false);
});

// ---- BE3: Controller settings focused like the controller does it ----
test("BE3: the focus walk: Steam's request when it lands, else the first row and Down until the row holds it", async () => {
  const rows = ["resume", "controller-settings", "details"];
  const make = ({ navLands }) => {
    let focus = -1;
    return {
      target: () => rows[1], first: () => rows[0], holds: node => rows[focus] === node,
      take: node => { if (node === rows[0] || navLands) focus = rows.indexOf(node); }, press: (_node, button) => { if (button === ig.PAD_DOWN) focus = Math.min(rows.length - 1, focus + 1); },
      focused: () => rows[focus], wait: async () => {}, max: 4,
    };
  };
  assert.deepEqual(await ig.walkFocusToRow(make({ navLands: true })), { result: "nav", presses: 0 });
  assert.deepEqual(await ig.walkFocusToRow(make({ navLands: false })), { result: "pad", presses: 1 });
  const stuck = { ...make({ navLands: false }), press: () => {} };
  assert.equal((await ig.walkFocusToRow(stuck)).result, "lost");
  assert.deepEqual(await ig.walkFocusToRow({ ...make({ navLands: true }), target: () => undefined }), { result: "no row", presses: 0 });
});

test("BE3: a row holds the focus when it or something in it is .gpfocus, or it holds the DOM focus", () => {
  const doc = { body: {}, documentElement: {}, activeElement: undefined };
  const row = { matches: sel => sel === ".gpfocus" && row.cls, querySelector: () => null, contains: n => n === row.child, ownerDocument: doc, cls: false, child: {} };
  assert.equal(ig.rowHoldsFocus(row, doc), false);
  row.cls = true;
  assert.equal(ig.rowHoldsFocus(row, doc), true);
  row.cls = false; doc.activeElement = row.child;
  assert.equal(ig.rowHoldsFocus(row, doc), true);
  doc.activeElement = doc.body;
  assert.equal(ig.rowHoldsFocus(row, doc), false);
  assert.equal(ig.rowHoldsFocus(undefined, doc), false);
});

test("BE3: the in-game pass reaches Controller settings with the walk and records how", async () => {
  let walked = "", menuOpen = false;
  const game = {
    launch: () => ({ appid: 7, name: "Game" }), runningApp: () => 7, warp: () => ({ appid: 7, shownAt: 0, aside: 0, runningAt: 1, closedAt: 2, reason: "game ready" }), warpVisible: () => true,
    openMenu: () => { menuOpen = true; return true; }, focusRow: () => true, closeMenu: () => { menuOpen = false; },
    state: () => ({ open: menuOpen, railWidth: 56, railRight: 56, listLeft: 58, rows: ["resume", "controller-settings", "guides", "core-game:walkthrough"], walkthrough: { present: true, afterGuides: true, anchor: "guides" }, focus: walked ? "controller" : "", cardShown: !!walked }),
    focusRowWalk: async key => { walked = key; return { result: "pad", presses: 1 }; },
    overlay: () => [{ title: "MainMenu_uid9", kind: "menu", sheet: true, stars: false, focused: true, rail: "collapsed" }, { title: "QuickAccess_uid9", kind: "qam", sheet: true, stars: false, focused: true, rail: "" }],
    railDown: async () => ({ result: "moved", from: "a", to: "b" }), openQuickAccess: () => true, qamScroll: async () => ({ result: "fits", focus: "row" }),
    webHandoffDryRun: async () => ({ order: ["overlay-back", "front", "web"], second: ["busy"] }),
  };
  let running = 0;
  const steps = [], lines = [];
  // 3.5.8 (Tour safety): the pass ends with Steam's Exit Game for the game it launched.
  const deps = { inGame: { ...game, launch: () => { running = 7; return { appid: 7, name: "Game" }; }, runningApp: () => running, exitGame: () => { running = 0; return true; } }, cancelled: () => false, wait: async () => {}, steam: { closeMenus() {} }, keepAlive() {} };
  const h = { begin: async () => true, log: line => lines.push(line), until: async test => { test(); }, record: async (key, title, failure, capture, warning) => { steps.push({ key, failure, warning }); return key; } };
  await tour.inGameSteps(deps, h);
  assert.equal(walked, "controller-settings");
  for (const step of steps) assert.equal(step.failure, null, `${step.key}: ${step.failure}`);
  assert.ok(lines.includes("in-game pass: Controller settings focus pad (1 Down)"));
  assert.match(steps.find(step => step.key === "ingame-overlay").warning, /Walkthrough hand-off overlay-back > front > web, second press busy: ok/);
  // A wrong hand-off fails the overlay page.
  steps.length = 0; running = 0;
  await tour.inGameSteps({ ...deps, inGame: { ...deps.inGame, webHandoffDryRun: async () => ({ order: ["web"], second: [] }) } }, h);
  assert.match(steps.find(step => step.key === "ingame-overlay").failure, /Walkthrough hand-off web, second press none: wrong/);
  assert.match(source("CoreUiTourPanel.tsx"), /focusRowWalk: \(key: string\) => control\.focusRowWalk\(key\)/);
  assert.match(source("CoreUiTourPanel.tsx"), /webHandoffDryRun: \(\) => control\.webHandoffDryRun\(\)/);
});

// ---- BE4: the edge lines ----
// A fake menu document: the rail (0-56), the game column (56-360, a 2 px right border), its list, a thin ::after line on
// the wrapper, a 40 px row (never a column), all with the computed styles a browser would answer.
function edgeDoc({ border = true, after = true, shadow = false } = {}) {
  const R = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const node = (cls, rect, cs, pseudo = {}) => ({ tagName: "DIV", classList: [cls], attrs: {}, getBoundingClientRect: () => rect, cs, pseudo,
    hasAttribute(n) { return n in this.attrs; }, getAttribute(n) { return this.attrs[n] ?? null; }, setAttribute(n, v) { this.attrs[n] = v; } });
  const none = { display: "flex", visibility: "visible", backgroundColor: "rgb(0, 0, 0)", backgroundImage: "none", boxShadow: "none", outlineStyle: "none", outlineWidth: "0px",
    borderLeftWidth: "0px", borderLeftStyle: "none", borderLeftColor: "rgb(150, 150, 150)", borderRightWidth: "0px", borderRightStyle: "none", borderRightColor: "rgb(150, 150, 150)" };
  const rail = node("_23IDiI-F_FxXotrgpY71r8", R(0, 40, 56, 718), { ...none, boxShadow: shadow ? "rgba(255, 255, 255, 0.06) -1px 0px 0px 0px inset" : "none" });
  const column = node("_12NNtyso3nbzJGi2XxHzcN", R(56, 40, 304, 678), border ? { ...none, borderRightWidth: "2px", borderRightStyle: "solid", borderRightColor: "rgba(255, 255, 255, 0.11)" } : none);
  const wrapper = node("sfthxkhui6WSgvnbllI_n", R(56, 40, 1303, 678), none, after ? { after: { content: '""', width: "1px", height: "678px", backgroundColor: "rgba(255, 255, 255, 0.2)", backgroundImage: "none", boxShadow: "none" } } : {});
  const row = node("_2b6L36XnXUqFHHkGE4_2mv", R(56, 265, 304, 40), { ...none, borderRightWidth: "1px", borderRightStyle: "solid", borderRightColor: "rgb(255, 255, 255)" });
  const all = [rail, column, wrapper, row];
  const view = { innerWidth: 1347, innerHeight: 758, getComputedStyle: (el, pseudo) => (pseudo ? (el.pseudo[pseudo.replace(/^::/, "")] ?? { content: "none" }) : el.cs) };
  const rootAttrs = { "data-core-ingame-pass": "menu" };
  const doc = { title: "MainMenu_uid10", defaultView: view, body: { querySelectorAll: () => all },
    documentElement: { getAttribute: n => rootAttrs[n] ?? null, hasAttribute: n => n in rootAttrs },
    querySelectorAll: sel => (sel === `[${ig.INGAME_EDGE_ATTRIBUTE}]` ? all.filter(n => ig.INGAME_EDGE_ATTRIBUTE in n.attrs) : []) };
  return { doc, rail, column, wrapper, row, rootAttrs };
}

test("BE4: the lines at the menu's column edges are found by what draws them, never on a row", () => {
  const { doc, column, wrapper, row, rail } = edgeDoc({ shadow: true });
  const lines = ig.edgeLines(doc);
  const by = new Map(lines.map(line => [line.node, line.sources]));
  assert.deepEqual(by.get(column), ["border-right"]);
  assert.deepEqual(by.get(wrapper), ["after"]);
  assert.deepEqual(by.get(rail), ["shadow"]);
  assert.equal(by.has(row), false, "a 40 px row is no column");
  ig.markEdges3501(doc);
  assert.equal(column.attrs[ig.INGAME_EDGE_ATTRIBUTE], "border-right");
  assert.equal(wrapper.attrs[ig.INGAME_EDGE_ATTRIBUTE], "after");
  // A wide ::after is a panel's backdrop, not a line.
  assert.equal(ig.thinPseudo({ content: '""', width: "300px", height: "678px", backgroundColor: "rgb(0, 0, 0)" }, 678), false);
  assert.equal(ig.thinPseudo({ content: "none", width: "1px", height: "678px", backgroundColor: "rgb(255, 255, 255)" }, 678), false);
});

test("BE4: the sheet clears exactly what was marked, with plain attribute selectors (no :has(), no [class*=])", () => {
  const css = ig.inGame3501Css({ root: "html[data-core-ui]", imp: block => Object.entries(block).map(([k, v]) => `${k}:${v} !important`).join(";") });
  assert.doesNotMatch(css, /:has\(/);
  assert.doesNotMatch(css, /\[class\*=/);
  assert.match(css, /\[data-core-ingame-edge~="border-right"\][^{]*\{border-right-color:transparent !important\}/);
  assert.match(css, /\[data-core-ingame-edge~="after"\][^{]*::after\{[^}]*background-color:transparent !important/);
  assert.match(css, /\[data-core-ingame-edge~="shadow"\][^{]*\{box-shadow:none !important\}/);
  assert.doesNotMatch(source("core3501InGame.ts"), /\bgold\b/i);
  assert.match(source("coreUiStyles.ts"), /\{ id: "ingame-3501", needs: \[\["mainmenu", "Menu"\]\], css: \(\) => inGame3501Css\(\{ root: ROOT, imp \}\) \}/);
  assert.match(source("coreInGameRuntime.ts"), /if \(measured\.open && start - \(edgeScan\.get\(doc\) \?\? 0\) >= EDGE_SCAN_MS\) \{ edgeScan\.set\(doc, start\); try \{ markEdges3501\(doc\); \}/);
});

test("BE4: the tour check fails on a line left and names what Core cleared", () => {
  const left = edgeDoc();
  const failed = ig.checks3501InGame(left.doc, {}, {}).find(r => r.id === "ingameEdges3501");
  assert.equal(failed.ok, false);
  assert.match(failed.why, /2 vertical line\(s\)/);
  assert.match(failed.why, /_12NNtyso3nbzJGi2XxHzcN border-right @360/);
  const clean = edgeDoc({ border: false, after: false });
  clean.column.attrs[ig.INGAME_EDGE_ATTRIBUTE] = "border-right";
  const ok = ig.checks3501InGame(clean.doc, {}, {}).find(r => r.id === "ingameEdges3501");
  assert.equal(ok.ok, true);
  assert.match(ok.where, /cleared: div\._12NNtyso3nbzJGi2XxHzcN border-right/);
});

test("BF2, BE3: the tour checks the guard, Controller settings' focus and the hand-off on the pass's menu", () => {
  const { doc, rootAttrs } = edgeDoc({ border: false, after: false });
  const id = name => ig.checks3501InGame(doc, {}, host).find(r => r.id === name);
  let host = {};
  assert.equal(id("ingameGuard3501").ok, true);
  assert.equal(id("ingameController3501"), undefined, "not walked: not checked");
  rootAttrs[ig.INGAME_CONTROLLER_ATTRIBUTE] = "pad";
  assert.equal(id("ingameController3501").ok, true);
  rootAttrs[ig.INGAME_CONTROLLER_ATTRIBUTE] = "lost";
  assert.match(id("ingameController3501").why, /did not take the focus \(lost\)/);
  rootAttrs[ig.INGAME_WEB_ATTRIBUTE] = "ok";
  assert.equal(id("ingameWalkthrough3501").ok, true);
  rootAttrs[ig.INGAME_WEB_ATTRIBUTE] = "Walkthrough's hand-off ran web";
  assert.equal(id("ingameWalkthrough3501").ok, false);
  host = { [ig.OVERLAY_GUARD_KEY]: { trips: () => [{ key: "pass:MainMenu_uid10", ms: 640, runs: 31, at: 1 }] } };
  assert.match(id("ingameGuard3501").why, /ran away \(640 ms in 31 runs a second\)/);
  host = {};
  rootAttrs[ig.OVERLAY_GUARD_ATTRIBUTE] = "held";
  assert.equal(id("ingameGuard3501").ok, false);
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3501InGame\(doc, dom as \{ qamPanel\?: string; qamMenu\?: string \}\)/);
});

// ---- BE5: Quick Access beside the Steam menu ----
test("BE5: Quick Access's hosts are not live while the Steam menu is open outside a game", () => {
  assert.equal(ig.qamHostLive("qam-container", "menu", false), false);
  assert.equal(ig.qamHostLive("qam-panel", "menu", false), false);
  assert.equal(ig.qamHostLive("qam", "menu", false), false);
  assert.equal(ig.qamHostLive("qam", "qam", false), true);
  assert.equal(ig.qamHostLive("qam", "", false), true);
  assert.equal(ig.qamHostLive("qam", "menu", true), true, "in a game the overlay's menus answer to their own store");
  assert.equal(ig.qamHostLive("menu", "menu", false), true);
  assert.match(source("coreUi.ts"), /if \(!qamHostLive\(surface\.host\.id, read\(\(\) => doc\.documentElement\.getAttribute\(CORE_SIDE_OPEN_ATTRIBUTE\)\) as string \| null \| undefined, read\(\(\) => doc\.documentElement\.hasAttribute\(CORE_GAME_RUNNING_ATTRIBUTE\)\) !== false\)\) return false;/);
});

test("BE5: the tour check fails when Core's Starfield is live in Quick Access beside the open Steam menu", () => {
  const attrs = { "data-core-side-open": "menu" };
  const host = {};
  const canvas = { closest: sel => (sel.includes("._3DHXr5yONRuNdsrNwBiEm5") ? host : null), parentElement: { tagName: "DIV", classList: ["_3DHXr5yONRuNdsrNwBiEm5"] } };
  let live = [canvas];
  const doc = { title: "Steam Big Picture Mode", defaultView: { getComputedStyle: () => ({ display: "block" }) },
    documentElement: { getAttribute: n => attrs[n] ?? null, hasAttribute: n => n in attrs }, querySelectorAll: () => live };
  const dom = { qamPanel: "._3DHXr5yONRuNdsrNwBiEm5", qamMenu: "._1gJzx0OgstpPqW34DFUKC6" };
  const verdict = () => ig.checks3501InGame(doc, dom, {}).find(r => r.id === "qamBesideMenu3501");
  assert.match(verdict().why, /Quick Access is painted beside the open Steam menu \(1 live Starfield\)/);
  live = [];
  assert.equal(verdict().ok, true);
  attrs["data-core-game-running"] = "";
  assert.equal(verdict(), undefined, "in a game: not this check");
  assert.match(source("coreUiSnapshot.ts"), /qamPanel: anyOf\(maps, \["\{quickaccess\.Container\}", "\{quickaccess\.QuickAccessMenu\}"\]\)/);
});
