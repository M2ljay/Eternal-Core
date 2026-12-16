// Eternal Core 3.5.8: the regressions of Vonn's 3.5.7 tours and of the in-game trap of 15 Dec (docs/eternal/CORE-UI.md,
// "3.5.8 fixes" and "Tour safety"). Regexes that read a source file never use a bare "\n": CI checks out with CRLF
// (sources are normalised below anyway).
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
const m = loadTs("core3508.ts", {}, cache);
const m1 = loadTs("core3502M1.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const living = loadTs("core3507Living.ts", {}, cache);
const ab = loadTs("coreStyleAb.ts", {}, cache);
const inGame = loadTs("coreInGame.ts", {}, new Map());
const plain = value => JSON.parse(JSON.stringify(value));

// ---- Tour safety: how the in-game pass ends ----

test("tour safety: the tour's end navigates Big Picture only with no game running", () => {
  assert.equal(m.tourEndPlan3508({ running: 2668510, inGame: true }).restore, false, "15 Dec 20:17:06: a navigation over RDR handed Big Picture in front");
  assert.match(m.tourEndPlan3508({ running: 2668510, inGame: true }).line, /app 2668510 still runs: Big Picture not navigated/);
  assert.equal(m.tourEndPlan3508({ running: 0, inGame: true }).restore, true, "the game exited: Big Picture back where the run started");
  assert.equal(m.tourEndPlan3508({ running: 1091500 }).restore, true, "the full tour runs in Big Picture: restored as before");
  const tour = source("coreUiTour.ts");
  assert.match(tour, /const end = tourEndPlan3508\(\{ running: safe\(\(\) => deps\.inGame\?\.runningApp\(\) \?\? deps\.steam\.runningGame\?\.\(\) \?\? 0, 0\), inGame: !!deps\.inGame \}\);/);
  assert.match(tour, /if \(end\.restore\) \{[^}]*navigate\(restoreRoute\(startRoute\)\)/, "the route is put back only inside the restore branch");
});

test("tour safety: the pass exits the game it launched through Steam's Exit Game and checks that it closed", async () => {
  let now = 0, running = 2668510;
  const exits = [];
  const deps = { running: () => running, exit: appid => { exits.push(appid); return true; }, wait: async ms => { now += ms; if (now >= 3000) running = 0; }, now: () => now };
  const seen = await m.exitTourGame3508(deps, 2668510);
  assert.equal(seen.outcome, "exited");
  assert.deepEqual(exits, [2668510], "one Exit Game, never a second call or a kill");
  assert.equal(m.exitVerdict3508(seen, 2668510).failure, null);
  // Steam never reports it closed: a failure that tells the user what to do.
  running = 2668510; now = 0;
  const stuck = await m.exitTourGame3508({ ...deps, wait: async ms => { now += ms; } }, 2668510, 2000);
  assert.equal(stuck.outcome, "timeout");
  assert.match(m.exitVerdict3508(stuck, 2668510).failure, /still runs 2 s after Steam's Exit Game: open the Steam menu and choose Exit game/);
  // Another game, no game, Steam's call missing.
  assert.equal((await m.exitTourGame3508({ ...deps, running: () => 570 }, 2668510)).outcome, "not-ours");
  assert.equal((await m.exitTourGame3508({ ...deps, running: () => 0 }, 2668510)).outcome, "already");
  assert.equal((await m.exitTourGame3508({ ...deps, exit: () => false }, 2668510)).outcome, "unavailable");
  assert.equal((await m.exitTourGame3508({ ...deps, exit: () => { throw new Error("x"); } }, 2668510)).outcome, "unavailable");
  assert.equal((await m.exitTourGame3508(deps, undefined)).outcome, "not-ours");
  // Wiring: Steam's own TerminateApp (the call Steam's Exit Game makes), nothing that ends a process.
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /exitGame: appid => \{[^}]*apps\.TerminateApp\(String\(appid\), false\); return true;/);
  for (const file of ["CoreUiTourPanel.tsx", "coreUiTour.ts", "core3508.ts", "core3508Runtime.ts"]) assert.doesNotMatch(source(file), /TerminateProcess|taskkill|process\.kill/, file);
  assert.match(source("coreUiTour.ts"), /await page\(INGAME_KEYS\.close, "In game: exited through Steam's Exit Game"/);
});

test("tour safety: the overlay's Settings route is held while the UI Tour runs (no Big Picture over the game)", async () => {
  assert.match(m.handoffHeld3508({ tourRunning: true }), /UI Tour is running/);
  assert.equal(m.handoffHeld3508({ tourRunning: false }), undefined);
  const calls = [], forwarded = [], lines = [], timers = [];
  const instance = { MenuStore: { CloseSideMenus: () => calls.push("close") }, NavigateToRunningApp: flag => calls.push(["running-app", flag]) };
  const handOff = inGame.createSettingsHandoff({ running: () => 2668510, now: () => 0, defer: run => timers.push(run), log: line => lines.push(line),
    bringForward: path => { forwarded.push(path); return true; }, held: () => m.handoffHeld3508({ tourRunning: true }) });
  assert.equal(handOff("/settings/core-health", instance), true);
  for (const run of timers) run();
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.deepEqual(forwarded, [], "Big Picture is never brought in front");
  assert.deepEqual(plain(calls), ["close", ["running-app", true]], "the overlay steps back to the game");
  assert.ok(lines.some(line => /held: the UI Tour is running/.test(line)));
  assert.match(source("coreInGameRuntime.ts"), /held: \(\) => handoffHeld3508\(\{ tourRunning: tourRunning\(Date\.now\(\)\) \}\)/);
});

// ---- Item 2: the in-game crimson swatch ----

test("item 2: the swatch goes into the overlay's own menu window, never Big Picture's menu behind the game", () => {
  const docs = [{ title: "SP Overlay: 31920/786436/0" }, { title: "MainMenu_uid2" }, { title: "QuickAccess_uid2" }, { title: "MainMenu_uid13", focused: true }, { title: "QuickAccess_uid13" }];
  assert.equal(m.swatchDocIndex3508(docs), 3, "15 Dec: 3.5.7 drew it in MainMenu_uid2 (Big Picture's, behind the game)");
  assert.equal(m.swatchDocIndex3508([{ title: "MainMenu_uid2" }, { title: "MainMenu_uid9" }, { title: "MainMenu_uid13" }]), 2, "no focus: the newest overlay window");
  assert.equal(m.swatchDocIndex3508([{ title: "MainMenu_uid2" }, { title: "QuickAccess_uid9" }, { title: "SP Overlay: 1/2/0" }]), 2, "only Big Picture's menu: the overlay window");
  assert.equal(m.swatchDocIndex3508([{ title: "MainMenu_uid2" }]), 0, "a single menu window: as in 3.5.7");
  assert.equal(m.swatchDocIndex3508([{ title: "MainMenu_uid2" }, { title: "QuickAccess_uid13" }]), -1, "never Big Picture's menu while an overlay window exists");
  assert.equal(m.swatchDocIndex3508([{ title: "MainMenu" }]), 0, "an older client without ids: as before");
  assert.match(source("core3507HdrRuntime.ts"), /const index = swatchDocIndex3508\(/);
});

// ---- In-game bug 2: the Steam menu follows its focus ----

test("in-game menu: the scroller is the nearest clipped box taller than itself; a row below the fold scrolls in", () => {
  // A list of 12 rows of 52 px in a 360 px column (taller than the rail's box): the column clips (overflow hidden).
  const chain = [{ overflowY: "visible", scrollHeight: 52, clientHeight: 52 }, { overflowY: "hidden", scrollHeight: 624, clientHeight: 360 }, { overflowY: "auto", scrollHeight: 1080, clientHeight: 1080 }];
  assert.equal(m.menuScrollerIndex3508(chain), 1, "a clipped column scrolls through scrollTop too (followFocus took only auto/scroll)");
  assert.equal(m.menuScrollerIndex3508([{ overflowY: "visible", scrollHeight: 900, clientHeight: 300 }]), -1);
  assert.equal(m.menuScrollerIndex3508([{ overflowY: "auto", scrollHeight: 300, clientHeight: 300 }]), -1, "nothing to scroll");
  const view = { top: 100, bottom: 460 };
  assert.equal(m.menuScrollDelta3508({ top: 200, bottom: 252 }, view), 0, "on screen: no move");
  assert.equal(m.menuScrollDelta3508({ top: 464, bottom: 516 }, view), 68, "row 8 below the fold: down until it shows with the margin");
  assert.equal(m.menuScrollDelta3508({ top: 60, bottom: 112 }, view), -52, "above: up");
});

test("in-game menu: the tour's walk fails when rows below the fold were reached and the list never scrolled", async () => {
  // A fake menu: 10 rows of 50 px in a 300 px scroller at the top of the window; Down moves the focus one row.
  const walk = async follow => {
    let focus = 0, scrollTop = 0;
    const rows = Array.from({ length: 10 }, (_, i) => ({ i, getBoundingClientRect: () => ({ top: i * 50 - scrollTop, bottom: i * 50 + 50 - scrollTop, height: 50 }), contains: other => other === rows[i] }));
    return m1.walkMenuDown({
      items: () => rows, focused: () => rows[focus], press: () => {
        focus = Math.min(rows.length - 1, focus + 1);
        if (follow) scrollTop += m.menuScrollDelta3508(rows[focus].getBoundingClientRect(), { top: 0, bottom: 300 }, 0);
      },
      wait: async () => {}, area: () => ({ top: 0, bottom: 300 }), scroll: () => ({ top: scrollTop, overflow: true }), label: node => `row ${node.i + 1}`,
    }, 0);
  };
  const stuck = await walk(false);
  assert.equal(stuck.belowFold, 4, "rows 7 to 10 started below the fold");
  const failed = m1.menuWalkVerdict(stuck, "overlay Steam menu");
  assert.match(failed.failure, /started below the fold and were focused, but the list never scrolled|below the visible part/);
  assert.doesNotMatch(failed.line, /every row stayed on screen without scrolling$/);
  const moved = await walk(true);
  const ok = m1.menuWalkVerdict(moved, "overlay Steam menu");
  assert.equal(ok.failure, null, JSON.stringify(moved));
  assert.match(ok.line, /scrolled 200 px to keep the focus on screen/);
  assert.equal(m.foldVerdict3508({ overflow: true, scrolled: 0, reachedBelowFold: 0 }), null, "a list that fits needs no scroll");
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /menuWatch\.set\(doc, watchMenuScroll3508\(doc, \(\) => inGameSelectors\(\)\.menu\)\)/, "every overlay Steam menu follows its focus, by the class map's Menu");
  assert.match(runtime, /entry\.role === "overlay"/, "the overlay's menu windows, never Big Picture's");
});

test("in-game menu: the follow scrolls Steam's column in a real DOM (a list taller than the rail)", () => {
  const dom = new JSDOM(`<div class="Menu"><div class="AppColumn" style="overflow:hidden"><div class="Item" id="r1"></div></div></div>`);
  const doc = dom.window.document;
  const runtime = loadTs("core3508Runtime.ts", { "./corePalette": { CORE: { black: "#000000", white: "#FFFFFF", crimson: "#E0314A", steel: "#D6DCE4", hint: "#9AA4AE", gunmetalRaised: "#2A2F36" } } }, new Map([...cache]));
  const column = doc.querySelector(".AppColumn"), row = doc.getElementById("r1");
  Object.defineProperty(column, "scrollHeight", { value: 700 });
  Object.defineProperty(column, "clientHeight", { value: 300 });
  column.getBoundingClientRect = () => ({ top: 0, bottom: 300 });
  row.getBoundingClientRect = () => ({ top: 400, bottom: 450 });
  assert.equal(runtime.menuScrollerOf3508(row, doc.querySelector(".Menu").parentElement), column);
  const delta = runtime.followMenuFocus3508(row, doc.querySelector(".Menu").parentElement);
  assert.equal(delta, 450 - (300 - 12));
  assert.equal(column.scrollTop, delta);
});

// ---- In-game bug 1: the Walkthrough's watch and fallback ----

test("in-game Walkthrough: a spinner, then the page once it held, else Core's fallback; never a dead screen", () => {
  const step = s => m.webWatchStep3508(s);
  assert.equal(step({ elapsedMs: 300, route: "/library/app/2668510", front: true }), "spinner");
  assert.equal(step({ elapsedMs: 900, route: "/externalweb/https%3A", front: true, browserSince: 600 }), "spinner", "the browser route has not held yet");
  assert.equal(step({ elapsedMs: 2200, route: "/externalweb/https%3A", front: true, browserSince: 600 }), "loaded");
  // Vonn on RDR: the toolbar showed 1-2 s, then the page went away.
  assert.equal(step({ elapsedMs: 3500, route: "/library/home", front: true, browserSince: 600, loadedAt: 2200 }), "fallback");
  assert.equal(step({ elapsedMs: 3500, route: "/externalweb/x", front: false, browserSince: 600, loadedAt: 2200 }), "fallback", "Big Picture lost the front");
  assert.equal(step({ elapsedMs: m.WEB_FALLBACK_MS, route: "/library/home", front: true }), "fallback", "never arrived");
  assert.equal(step({ elapsedMs: m.WEB_WATCH_MS, route: "/externalweb/x", front: true, browserSince: 600, loadedAt: 2200 }), "done");
  assert.equal(m.webWatchLanguages.length, 12);
  for (const code of m.webWatchLanguages) { const words = m.webWords3508(code); assert.ok(words.opening && words.failed && words.hint && words.back, code); }
  assert.equal(m.webWords3508("xx").failed, "Couldn't open the walkthrough");
  assert.equal(m.walkthroughLiveVerdict3508({ state: "loaded", route: "/externalweb/x", ms: 2400 }).failure, null);
  assert.match(m.walkthroughLiveVerdict3508({ state: "fallback", route: "/library/home", ms: 12000 }).failure, /Core's fallback showed/);
  assert.match(m.walkthroughLiveVerdict3508({ state: "spinner", route: "", ms: 15000 }).failure, /no page and no fallback/);
});

test("in-game Walkthrough: the watch draws Core's fallback with Back, and B closes it", () => {
  const dom = new JSDOM(`<body></body>`);
  const doc = dom.window.document;
  const runtime = loadTs("core3508Runtime.ts", { "./corePalette": { CORE: { black: "#000000", white: "#FFFFFF", crimson: "#E0314A", steel: "#D6DCE4", hint: "#9AA4AE", gunmetalRaised: "#2A2F36" } } }, new Map([...cache]));
  let now = 0, tick, backs = 0;
  const lines = [];
  runtime.startWebWatch3508({ doc: () => doc, route: () => "/library/app/2668510", front: () => true, locale: () => "en", now: () => now,
    every: run => { tick = run; return 1; }, stop: () => { tick = undefined; }, back: () => { backs++; }, log: line => lines.push(line) }, "Walkthrough");
  assert.equal(doc.getElementById(runtime.WEB_WATCH_ID).getAttribute("data-core-web-watch"), "spinner");
  now = m.WEB_FALLBACK_MS; tick();
  const el = doc.getElementById(runtime.WEB_WATCH_ID);
  assert.equal(el.getAttribute("data-core-web-watch"), "fallback");
  assert.match(el.textContent, /Couldn't open the walkthrough/);
  assert.ok(el.querySelector("button"), "Back");
  assert.equal(runtime.webWatchState3508(), "fallback");
  doc.dispatchEvent(new dom.window.CustomEvent("vgp_onbuttondown", { detail: { button: 2 } }));
  assert.equal(doc.getElementById(runtime.WEB_WATCH_ID), null, "B closes it");
  assert.equal(backs, 1, "and goes back to the game's page");
  assert.ok(lines.some(line => /Walkthrough page fallback after 12000 ms/.test(line)));
  const source3508 = source("core3508Runtime.ts");
  assert.doesNotMatch(source3508, /:has\(|\[class\*=/);
  assert.match(source("coreInGameRuntime.ts"), /openWeb: url => \{ const ok = openExternalWeb\(url\); if \(ok && runningApp\(\) > 0\) watchWalkthroughPage\(\); return ok; \}/);
  assert.match(source("coreUiTour.ts"), /await page\(INGAME_WALKTHROUGH_KEY_3508, "In game: Walkthrough page \(loaded, not blank\)"/);
});

// ---- Item 3: the Completed strip ----

test("item 3: a cover whose name reads empty never names the strip; it is read again", () => {
  const dom = new JSDOM(`<div id="host"><div id="row"></div></div><div class="tile" id="t"></div>`);
  const doc = dom.window.document;
  const row = doc.getElementById("row");
  row.getBoundingClientRect = () => ({ left: 0, width: 800, bottom: 120, top: 80, right: 800 });
  const rereads = [];
  strip.syncFocusStrip(doc, "s", { show: true, row, host: doc.getElementById("host"), tabKey: "completed|10", reread: () => rereads.push(1) });
  const tile = doc.getElementById("t");
  strip.setFocusStripTitle(doc, tile, () => undefined);
  const el = doc.getElementById("s");
  assert.equal(el.querySelector(".core-strip-title").textContent, "");
  assert.equal(strip.focusStripWhy(el), "empty-name", "the check's line names why");
  // A deeper focus element: the app's props past the 12th fiber are read (3.5.7 read 12).
  const chain = [...Array.from({ length: 15 }, () => ({})), { app: { display_name: "Milk inside a bag of milk inside a bag of milk" } }];
  assert.equal(strip.titleOf(chain, () => undefined), "Milk inside a bag of milk inside a bag of milk");
  assert.match(source("coreUiChecks.ts"), /\(strip: \$\{last\}\)/);
});

// ---- Item 4: the style A/B averages ----

test("item 4: the style A/B line keeps its averages (the backend kept 200 characters, the verdict ran to 180)", () => {
  const run = (name, longestMs, longTasks = 0, longTaskMs = 0) => ({ name, ms: 4000, frames: 450, p95Ms: 8.4, over33: 0, longTasks, longTaskMs, longestMs });
  const results = [run("core", 41.7, 1, 65), run("off", 24.9), run("no-universal", 8.5), run("no-universal", 16.6), run("off", 8.5), run("core", 24.9)];
  const line = ab.abAverageLine(ab.abAverage(results));
  assert.match(line, /core [\d.]+ ms\/s, p95 8\.4 ms, longest 33\.3 ms \(2 runs\)/);
  assert.match(line, /off 0 ms\/s, p95 8\.4 ms, longest 16\.7 ms \(2 runs\)/);
  assert.match(line, /no-universal 0 ms\/s, p95 8\.4 ms, longest 12\.6 ms \(2 runs\)/);
  const verdict = "style A/B (0 :has() in the sheet): long tasks 8 ms/s with Core's sheet, 0 ms/s without (p95 9 vs 8 ms): Core's sheet makes Steam's work expensive; cheapest without no-has: 0 ms/s";
  const warning = m.styleAbWarning3508(line, verdict);
  assert.ok(warning.startsWith(line), "the averages first");
  assert.ok(warning.length <= 600);
  assert.match(readFileSync(join(root, "quick_settings", "ui_tour.py"), "utf8"), /WARNING_MAX = 600/);
});

// ---- Item 6: the Living room and power-on lines ----

test("item 6: the lines say what the user does, not 'no record'", () => {
  assert.equal(m.coldStartWhy3508("no boot cue", "power-on"), "no cold start (turn the PC off and on, then run the tour)");
  assert.equal(m.coldStartWhy3508("no boot cue this session", "boot"), "no cold start this session");
  assert.match(m.coldStartWhy3508("fast startup", "power-on"), /not a cold start/);
  assert.equal(m.coldStartWhy3508("no firmware time", "power-on"), "no firmware time");
  assert.equal(living.LIVING_COLD_START_DO, m.COLD_START_DO);
  assert.equal(living.LIVING_WAKE_DO, m.WAKE_DO);
  assert.doesNotMatch(living.livingLine([]), /no record/);
  const line = m1.baselineLine({ bootWhy: "no boot cue this session", powerOnWhy: "no boot cue", homeMs: 210, qamMs: 1, longTasks: 4, longTaskMs: 319, updateBytes: 552 * 1048576, daysClean: 0 });
  assert.match(line, /power-on: no cold start \(turn the PC off and on, then run the tour\)/);
  assert.ok(line.length <= m1.BASELINE_LINE_MAX);
});

// ---- The injected-CSS rules and the banned word ----

test("3.5.8 sources: no :has(), no [class*=], no raw hashed class, no Steam blue, no banned word", () => {
  for (const file of ["core3508.ts", "core3508Runtime.ts"]) {
    const text = source(file);
    assert.doesNotMatch(text, /:has\(|\[class\*=/, file);
    assert.doesNotMatch(text, /["'`\s]\.[_A-Za-z0-9-]*[0-9][_A-Za-z0-9-]*[A-Z][_A-Za-z0-9-]{12,}/, `${file}: no raw hashed class in a selector`);
    assert.doesNotMatch(text, /#1a9fff|#1A9FFF|26, ?159, ?255/, file);
    assert.doesNotMatch(text, /\bgold/i, file);
  }
});

// ---- Vonn's additions ----

test("Home > Apps: both Start11 entries are hidden (Start11 and Start11 v2, and their spellings)", () => {
  const pages = loadTs("corePages3428.ts", {}, new Map());
  for (const name of ["Start11", "Start11 v2", "Start11v2", "Stardock Start11", "Start11 v2.exe"]) {
    assert.equal(pages.isUtilityApp3428(name), true, name);
    assert.equal(pages.isCouchApp3428({ name, kind: "shortcut" }, () => false), false, `${name} (shortcut)`);
    assert.equal(pages.isCouchApp3428({ name, kind: "steam" }, () => true), false, `${name} (Steam)`);
  }
  for (const name of ["Stremio", "Nuvio", "Startup Game", "Start"]) assert.equal(pages.isUtilityApp3428(name), false, name);
});

test("the small-mark rule stays at 64 px (ringless micro orb below 64): pinned, unchanged", () => {
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  const geometry = loadTs("coreMarkGeometry.ts", {}, new Map());
  assert.equal(art.ALONE_BELOW_PX, 64);
  assert.equal(geometry.emblemStyleAt("hero", 63), "micro");
  assert.equal(geometry.emblemStyleAt("hero", 64), "hero");
});

// ---- The SoulCalibur III freeze (15 Dec 20:59:55) ----

test("SoulCalibur III freeze: the in-game loop stands still once Exit Game is chosen, for that game only", () => {
  const app = 2656731421;
  assert.equal(m.exitQuiet3508({ exitAt: 1000, exitApp: app, now: 1500, app }), true);
  assert.equal(m.exitQuiet3508({ exitAt: 1000, exitApp: app, now: 1000 + m.EXIT_QUIET_MS, app }), false, "then as before");
  assert.equal(m.exitQuiet3508({ exitAt: 1000, exitApp: app, now: 1500, app: 570 }), false, "another game started");
  assert.equal(m.exitQuiet3508({ exitAt: undefined, now: 1500, app }), false);
  assert.equal(m.exitQuiet3508({ exitAt: 1000, exitApp: app, now: 1500, app: 0 }), false, "no game: the loop clears as before");
  assert.match(source("coreInGameRuntime.ts"), /if \(exitQuiet3508\(\{ exitAt: exit\?\.at, exitApp: exit\?\.app, now: Date\.now\(\), app \}\)\) return;/);
  assert.match(source("index.tsx"), /\[EXIT_CHOSEN_KEY_3508\] = \{ at: Date\.now\(\), app:/);
});
