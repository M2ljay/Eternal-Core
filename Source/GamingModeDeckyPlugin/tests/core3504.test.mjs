// Eternal Core 3.5.4: the fixes from Vonn's 3.5.3 tours and Library video (docs/eternal/CORE-UI.md, "3.5.4 fixes").
// Regexes that read a source file never use a bare "\n": CI checks out with CRLF (sources are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const m = loadTs("core3504.ts", {}, cache);
const rail = loadTs("coreQamRail.ts", {}, cache);
const m1 = loadTs("core3502M1.ts", {}, cache);
const strip = loadTs("coreFocusStrip.ts", {}, cache);
const capture = loadTs("coreCapture3427.ts", {}, cache);
const perf = loadTs("core3503Perf.ts", {}, cache);

// The titles of Steam's documents in core-ui-snapshot-ingame-20261213-200929.json (the in-game tour's Steam menu).
const SNAPSHOT_TITLES = ["SharedJSContext", "Steam Big Picture Mode", "Menu", "notificationtoasts_uid2", "MainMenu_uid2", "QuickAccess_uid2",
  "SP Overlay: 27832/3932173/0", "MainMenu_uid61", "QuickAccess_uid61"];

// ---- Items 1 and 2: the in-game menu's document ----
test("items 1/2: Big Picture's menu window (lowest popup id) is never the in-game menu; the overlay's is", () => {
  const menus = SNAPSHOT_TITLES.filter(title => title.startsWith("MainMenu"));
  assert.deepEqual(m.menuDocRoles(menus, SNAPSHOT_TITLES), ["bigpicture", "overlay"]);
  assert.equal(m.bigPictureUid(SNAPSHOT_TITLES), 2);
  // Before the overlay window has opened its menu: Big Picture's only.
  assert.deepEqual(m.menuDocRoles(["MainMenu_uid2"], ["notificationtoasts_uid2", "MainMenu_uid2", "QuickAccess_uid2"]), ["bigpicture"]);
  // An older client with no ids: every menu document is measured (3.4.x behaviour).
  assert.deepEqual(m.menuDocRoles(["MainMenu", "MainMenu"], ["MainMenu", "MainMenu"]), ["overlay", "overlay"]);
  // A second game's overlay window: the newest id wins between two closed ones; an open one wins over a focused one.
  assert.equal(m.pickInGameMenu([{ role: "bigpicture", open: true, focused: true, uid: 2 }, { role: "overlay", open: false, focused: false, uid: 48 }, { role: "overlay", open: false, focused: false, uid: 61 }]), 2);
  assert.equal(m.pickInGameMenu([{ role: "overlay", open: true, focused: false, uid: 48 }, { role: "overlay", open: false, focused: true, uid: 61 }]), 0);
  assert.equal(m.pickInGameMenu([{ role: "bigpicture", open: true, focused: true, uid: 2 }]), undefined, "Big Picture's open menu is not the in-game one");
  assert.equal(m.bigPictureMenuLooked(true), false);
  assert.equal(m.bigPictureMenuLooked(false), true);
});

test("items 1/2: the in-game runtime measures, hooks and logs the overlay's document; Big Picture's only while no overlay menu is open", () => {
  const rt = source("coreInGameRuntime.ts");
  assert.match(rt, /const index = pickInGameMenu\(picks\);/);
  assert.match(rt, /if \(entry\.role !== "overlay"\) continue;/);
  assert.match(rt, /if \(role === "bigpicture" && !bigPictureMenuLooked\(overlayOpen\)\) continue;/);
  assert.match(rt, /const line = `\$\{inGameLine3424\(app, measured\)\}; \$\{menuDocWord\(role\)\} menu`;/);
  assert.match(rt, /roleOf\.get\(doc\) !== "bigpicture" \|\| bigPictureMenuLooked\(overlayMenuOpen3504\)/, "a focus move in Big Picture's menu document does not hook it while the overlay's is open");
  assert.match(rt, /elsewhere: \(\) =>/);
});

// Two menu windows as the snapshot shows them: Big Picture's (not focused, its own stale .gpfocus on row 0, its DOM focus
// on the last row) and the overlay's (Steam's navigator moves only .gpfocus: the window does not hold the OS focus, so
// no focusin; its DOM focus stays on the last row). `remount`: the overlay's rail draws its rows again after the first
// press (56 px to 240 px), handing over new elements.
function menuWindow({ rows = 10, focused, navigator, remount = false }) {
  const dom = new JSDOM(`<body><div class="_Menu">${Array.from({ length: rows }, (_, i) => `<div class="_Item" tabindex="0">row ${i}</div>`).join("")}</div></body>`);
  const { window } = dom, doc = window.document;
  doc.hasFocus = () => focused;
  const list = doc.querySelector("._Menu");
  const boxes = () => Array.from(doc.querySelectorAll("._Item")).forEach((item, i) => { item.getBoundingClientRect = () => ({ left: 0, right: 56, top: 120 + i * 48, bottom: 168 + i * 48, width: 56, height: 48 }); });
  boxes();
  const items = () => Array.from(doc.querySelectorAll("._Item"));
  const mark = node => { for (const item of items()) item.classList.toggle("gpfocus", item === node); };
  const at = () => items().findIndex(item => item.classList.contains("gpfocus"));
  let presses = 0;
  if (navigator) doc.addEventListener("focusin", event => { if (items().includes(event.target)) mark(event.target); });
  if (navigator) doc.addEventListener("vgp_onbuttondown", event => {
    if (event.defaultPrevented) return;
    const i = at(), button = event.detail?.button;
    const next = button === rail.DIR_DOWN ? i + 1 : button === rail.DIR_UP ? i - 1 : i;
    if (next < 0 || next >= items().length || next === i) return;
    presses++;
    if (remount && presses === 1) { list.innerHTML = list.innerHTML; boxes(); }
    mark(items()[next]);
  });
  const timers = [];
  rail.installWrapNav(doc, () => [{ list: "._Menu", item: "._Item" }], { defer: run => timers.push(run) });
  items()[rows - 1].focus();
  const press = target => {
    target.dispatchEvent(new window.CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail: { button: rail.DIR_DOWN } }));
    while (timers.length) timers.shift()();
  };
  const focusedNode = () => { const marked = Array.from(doc.getElementsByClassName("gpfocus")); return marked.length ? marked[marked.length - 1] : undefined; };
  return { doc, items, mark, at, press, focusedNode, window };
}
const walkIo = (win, extra = {}) => ({
  items: () => win.items(), focused: () => win.focusedNode(), press: target => win.press(target), wait: async () => {},
  area: () => ({ top: 40, bottom: 758 }), scroll: () => ({ top: 0, overflow: false }), focusFirst: row => win.mark(row), ...extra,
});

test("item 1: Down walks the overlay's menu one row per press with Steam's focus moving only by .gpfocus (no focusin, stale DOM focus)", async () => {
  const overlay = menuWindow({ focused: false, navigator: true });
  overlay.mark(overlay.items()[0]);
  const walk = await m1.walkMenuDown(walkIo(overlay));
  const verdict = m1.menuWalkVerdict(walk, "overlay Steam menu");
  assert.equal(verdict.failure, null, verdict.failure);
  assert.equal(walk.steps.length, 9);
  assert.deepEqual(walk.steps.map(step => step.to), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test("item 1: a rail that draws its rows again after the first press still walks (3.5.3 read the first elements only)", async () => {
  const overlay = menuWindow({ focused: false, navigator: true, remount: true });
  overlay.mark(overlay.items()[0]);
  const walk = await m1.walkMenuDown(walkIo(overlay));
  assert.equal(m1.menuWalkVerdict(walk, "overlay Steam menu").failure, null);
});

test("item 1: walking Big Picture's hidden menu window (what 3.5.3's measureOverlay could pick) fails; the failure says where the focus went", async () => {
  const big = menuWindow({ focused: false, navigator: false });
  big.mark(big.items()[0]);
  const walk = await m1.walkMenuDown(walkIo(big));
  assert.match(m1.menuWalkVerdict(walk, "overlay Steam menu").failure, /Down did not move/);
  const lost = { result: "walked", rows: 10, steps: [{ from: 0, to: -1, label: "", top: NaN, bottom: NaN, areaTop: 40, areaBottom: 758, where: "bigpicture" }], scrolled: 0, overflow: false };
  assert.equal(m1.menuWalkVerdict(lost, "overlay Steam menu").failure, "overlay Steam menu: the focus left the menu after row 1 (Steam's focus went to Big Picture's menu)");
});

test("item 1: the wrap never takes Steam's focus into a window behind the overlay (stale DOM focus on the last row, no .gpfocus)", () => {
  const big = menuWindow({ focused: false, navigator: false });
  // No Steam mark in Big Picture's menu; its DOM focus on the last row (Power). A Down dispatched there:
  big.press(big.items()[9]);
  assert.equal(big.at(), -1, "nothing was focused in Big Picture's menu");
  assert.equal(m.rowStillHolds(big.items()[9], big.doc), false);
  // With Steam's mark the wrap still works (the overlay's own last row).
  const overlay = menuWindow({ focused: false, navigator: true });
  overlay.mark(overlay.items()[9]);
  overlay.press(overlay.items()[9]);
  assert.equal(overlay.at(), 0, "Down on the last row goes to the first");
  // The DOM focus counts only in a window that holds the OS focus.
  const focusedWin = menuWindow({ focused: true, navigator: false });
  assert.equal(m.rowStillHolds(focusedWin.items()[9], focusedWin.doc), true);
});

// ---- Item 5: Media / Downloads readers ----
test("item 5: only the main, non-overlay window judges Media's hold; hidden popups no longer restart its wait", () => {
  assert.equal(m.holdReaderDoc({ main: true, overlay: false, title: "Steam Big Picture Mode" }), true);
  for (const title of ["MainMenu_uid2", "QuickAccess_uid2", "notificationtoasts_uid2"]) assert.equal(m.holdReaderDoc({ main: true, overlay: false, title }), false, title);
  assert.equal(m.holdReaderDoc({ main: true, overlay: true, title: "SP Overlay: 1/2/0" }), false);
  // 3.5.3's way: the main window (no tiles) then a hidden popup, every pass: never "empty".
  const shared = capture.createEmptyHold();
  let verdict = "";
  for (let t = 0; t < 5000; t += 500) { verdict = shared.judge({ visit: "media", content: false, now: t }); shared.judge({ visit: "media", content: false, hidden: true, now: t }); }
  assert.equal(verdict, "hold", "the 3.5.3 behaviour reproduced");
  const main = capture.createEmptyHold();
  for (let t = 0; t < 5000; t += 500) verdict = main.judge({ visit: "media", content: false, now: t });
  assert.equal(verdict, "empty");
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(page === "media" && reader\) \{/);
  assert.match(ui, /if \(!readerDoc3504\(doc\)\) return true;/);
});

// ---- Item 5: the kit toggle, the Control Map ----
test("item 5: Eternal's kit switch is an approved toggle (crimson on, #4B545D off); a foreign switch still fails", () => {
  const checks = loadTs("coreUiChecks.ts", { "./decky": {} }, new Map());
  const colours = { onTrack: "#E0314A", offTrack: "#2A3038" };
  const kitOn = { steam: false, kit: true, on: true, track: "224,49,74", width: 44, height: 24, where: "button.eternal-kit-row.DialogButton" };
  const kitOff = { ...kitOn, on: false, track: "75,84,93" };
  assert.deepEqual(checks.toggleVerdict([kitOn, kitOff], colours), [{ id: "toggles", ok: true }]);
  assert.equal(checks.toggleVerdict([{ ...kitOff, track: "26,159,255" }], colours)[0].ok, false, "Steam blue on a kit switch fails");
  assert.equal(checks.toggleVerdict([{ steam: false, on: false, track: "", width: 40, height: 20, where: ".ph-switch" }], colours)[0].why, "a toggle that is not Steam's own");
  // Steam's toggles beside the kit's are checked among themselves (the kit's own size is not Steam's).
  assert.deepEqual(checks.toggleVerdict([kitOn, { steam: true, on: true, track: "224,49,74", width: 40, height: 20 }, { steam: true, on: false, track: "42,48,56", width: 40, height: 20 }], colours), [{ id: "toggles", ok: true }]);
  assert.match(source("coreUiChecks.ts"), /if \(insideBox\(width \* fx, height \* fy, controlMap\)\) continue;/);
  assert.equal(m.insideBox(674, 227, { left: 360, top: 40, right: 1347, bottom: 718 }), true);
  assert.equal(m.insideBox(10, 227, { left: 360, top: 40, right: 1347, bottom: 718 }), false);
  assert.equal(m.insideBox(10, 10, undefined), false);
});

// ---- Item 4: Core's top costs during the Library scroll ----
test("item 4: the tour names Core's top three Library costs, the pass's unaccounted part as ui-pass (rest)", () => {
  const windows = [
    { key: "library-completed-2", core: { "ui-pass": { perS: 1.6, msPerS: 41.9 }, "has-marks": { perS: 9.8, msPerS: 9 }, "pass-attach": { perS: 9.8, msPerS: 1.3 }, "pass-library-idle": { perS: 0.8, msPerS: 0.7 } } },
    { key: "library-all-games-6", core: { "library-badges": { perS: 0.6, msPerS: 4 }, "ui-pass": { perS: 0, msPerS: 0.6 } } },
    { key: "home-favorites-2", core: { "ui-pass": { perS: 1, msPerS: 99 } } },
  ];
  const top = m.libraryTopCosts(windows);
  assert.deepEqual(top.items.map(item => item.name), ["ui-pass (rest)", "has-marks", "library-badges"]);
  assert.equal(top.items[0].msPerS, 31.6);
  assert.equal(top.line, "Core's top costs during the Library scroll: ui-pass (rest) 31.6 ms/s (library-completed), has-marks 9 ms/s (library-completed), library-badges 4 ms/s (library-all-games)");
  assert.equal(m.libraryTopCosts([]).line, "Core's top costs during the Library scroll: none measured");
  // Every part of Core UI's pass is timed on its own now.
  const ui = source("coreUi.ts");
  for (const part of ["labels", "chrome", "watchers", "media", "qam", "achievements", "qam-size", "sweep", "probe", "game-hero"]) assert.match(ui, new RegExp(`phase\\("${part}"`), part);
  // The tour's backend writes the same line, and keeps the costliest 60 counters.
  const py = readFileSync(join(root, "quick_settings", "ui_tour.py"), "utf8").replace(/\r\n/g, "\n");
  assert.match(py, /def library_top_costs\(pages, top=3\):/);
  assert.match(py, /total\["line"\] \+= "\. " \+ top\["line"\]/);
  assert.match(py, /for name, counter in ordered\[:60\]:/);
  const asset = join(root, "..", "Playhub", "Assets", "GamingModeDeckyPlugin", "gaming-mode", "quick_settings", "ui_tour.py");
  if (existsSync(asset)) assert.ok(readFileSync(asset).equals(readFileSync(join(root, "quick_settings", "ui_tour.py"))), "ui_tour.py mirrored byte for byte");
});

test("item 4: the 3.5.3 tour's own numbers name the pass's unaccounted part on Library > Completed", { skip: !existsSync("/home/claude/work/tour353/a/index.json") }, () => {
  const index = JSON.parse(readFileSync("/home/claude/work/tour353/a/index.json", "utf8"));
  const top = m.libraryTopCosts(index.pages.map(page => ({ key: page.key, core: page.perf?.core })));
  assert.equal(top.items[0].name, "ui-pass (rest)");
  assert.match(top.items[0].where, /^library-completed/);
});

// ---- Item 3: Core's overlay without frame data ----
test("item 3: frames refused keep Core's overlay up with the sensors, and Core says why in its own words", () => {
  assert.equal(m.parseFrameAccess("signout"), "signout");
  assert.equal(m.parseFrameAccess("<b>"), "unknown");
  assert.equal(m.frameAccessLine("Ready", "granted", "en"), "");
  assert.equal(m.frameAccessLine("PermissionDenied", "signout", "en"), "Sign out of Windows and back in to turn on the frame rate.");
  assert.match(m.frameAccessLine("PermissionDenied", "missing", "it"), /Core Setup/);
  assert.match(m.frameAccessLine("PermissionDenied", "declined", "en"), /not allowed in Core Setup/);
  assert.equal(m.frameToastDue("signout", "2026-12-14T03:00:00.0000000+00:00", null), true);
  assert.equal(m.frameToastDue("signout", "2026-12-14T03:00:00.0000000+00:00", "2026-12-14T03:00:00.0000000+00:00"), false, "once per marker");
  assert.equal(m.frameToastDue("granted", "x", null), false);
  const hud = { visible: true, level: "full", rect: [24, 24, 600, 400], sensors: ["cpu", "gpu", "gpu-temp"], captureExcluded: true, stage: "Presented" };
  const up = perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "PermissionDenied", hud, frameAccess: "signout" });
  assert.equal(up.ok, true);
  assert.match(up.line, /frame rate unavailable \(Windows applies the frame counter's group at the next sign-in\); sensors shown/);
  const down = perf.perfOverlay3503Verdict({ source: "core", level: "full", applied: true, status: "PermissionDenied", hud: { ...hud, visible: false, stage: "OnRender" }, frameAccess: "missing" });
  assert.equal(down.ok, false);
  assert.match(down.line, /the user is not in Performance Log Users/);
  // The words carry no product plumbing, and the Quick Access line and the toast are wired.
  for (const words of ["en", "it", "es", "fr", "de"].map(m.frameWords)) for (const text of Object.values(words)) assert.doesNotMatch(text, /PresentMon|ETW|Playhub|Decky|S-1-5/);
  assert.match(source("ControlCenter.tsx"), /data-core-frame-access="true"/);
  assert.match(source("index.tsx"), /deferHook\("Frame counter notice"/);
  assert.match(source("quickSettings/livePerformanceRuntime.ts"), /frameAccess: \(state as any\)\.frameAccess/);
});

// ---- Item 6: the Library strip's title ----
function libraryPage({ viewWidth = 1348 } = {}) {
  const dom = new JSDOM(`<body><div id="host"><div id="row"></div><div id="grid"><div class="cap" id="a"><img alt="Batman: Arkham Asylum Game of the Year Edition"></div><div class="cap" id="b"></div></div><div id="old"><div class="cap" id="z"><img alt="Among Us 3D: VR"></div></div></div></body>`);
  const { window } = dom, doc = window.document;
  Object.defineProperty(window, "innerWidth", { value: viewWidth });
  Object.defineProperty(window, "innerHeight", { value: 758 });
  const rect = (left, top, width, height) => () => ({ left, top, right: left + width, bottom: top + height, width, height });
  doc.getElementById("row").getBoundingClientRect = rect(0, 40, 1348, 60);
  doc.getElementById("grid").getBoundingClientRect = rect(60, 130, 1228, 600);
  doc.getElementById("a").getBoundingClientRect = rect(80, 140, 200, 300);
  doc.getElementById("b").getBoundingClientRect = rect(300, 140, 200, 300);
  doc.getElementById("z").getBoundingClientRect = rect(80, 140, 200, 300);
  return { doc, window, host: doc.getElementById("host"), row: doc.getElementById("row"), grid: doc.getElementById("grid") };
}
const titleText = doc => doc.querySelector(`#core-library-strip .${strip.FOCUS_STRIP_TITLE_CLASS}`)?.textContent;

test("item 6a: a tab switch clears the title at once; the old tab's cover never names the new tab", () => {
  const page = libraryPage();
  const sync = tabKey => strip.syncFocusStrip(page.doc, "core-library-strip", { show: true, row: page.row, grid: page.grid, host: page.host, meta: "10 games", tabKey });
  assert.equal(sync(m.stripTabKey("Completed", 10)), true);
  strip.setFocusStripTitle(page.doc, page.doc.getElementById("a"), () => undefined);
  assert.equal(titleText(page.doc), "Batman: Arkham Asylum Game of the Year Edition");
  assert.equal(strip.focusStripTabChanged(page.doc, "core-library-strip"), false, "the first sync is not a change");
  // COMPLETED -> ALL GAMES: the count changes in the same frame; the title is cleared in that frame.
  sync(m.stripTabKey("All games", 1652));
  assert.equal(titleText(page.doc), "", "no stale title from the previous tab");
  assert.equal(strip.focusStripTabChanged(page.doc, "core-library-strip"), true);
  assert.equal(strip.focusStripTabChanged(page.doc, "core-library-strip"), false, "the change is taken once");
  // The previous tab's cover (the one that named it, still connected for a frame) names nothing.
  strip.setFocusStripTitle(page.doc, page.doc.getElementById("a"), () => undefined);
  assert.equal(titleText(page.doc), "");
  // 3.5.5 (item 1, core3505.test.mjs): the off-screen and outside-the-recorded-grid refusals are withdrawn (the focus
  // handler measured a cover Steam had not yet scrolled in, and the recorded grid could be the previous tab's: the
  // title stayed empty). A cover of the open tab off screen at its focus names the strip.
  page.doc.getElementById("b").getBoundingClientRect = () => ({ left: 1400, top: 140, right: 1600, bottom: 440, width: 200, height: 300 });
  page.doc.getElementById("b").innerHTML = '<img alt="Outlast">';
  strip.setFocusStripTitle(page.doc, page.doc.getElementById("b"), () => undefined);
  assert.equal(titleText(page.doc), "Outlast");
  const ui = source("coreUi.ts");
  assert.match(ui, /if \(shown && dom\.capsule && libraryStripTabChanged\(doc\)\) \{/);
  assert.match(ui, /for \(const ms of STRIP_REREAD_MS\) later\(again, ms\);/);
});

test("item 6b: a leading \"100% \" is kept, a long title ellipsises at its end only, and the strip stays inside the window", () => {
  const page = libraryPage();
  strip.syncFocusStrip(page.doc, "core-library-strip", { show: true, row: page.row, grid: page.grid, host: page.host, meta: "50 games", tabKey: "Nintendo|50" });
  const tile = page.doc.getElementById("a");
  const overview = { appid: 282800, display_name: "100% Orange Juice" };
  assert.equal(strip.titleOf([{ overview }], () => undefined, ""), "100% Orange Juice");
  assert.equal(strip.titleOf([{ appid: 282800 }], () => overview, ""), "100% Orange Juice");
  strip.setFocusStripTitle(page.doc, tile, () => undefined);
  assert.equal(titleText(page.doc), "Batman: Arkham Asylum Game of the Year Edition", "no prefix stripped");
  const css = strip.FOCUS_STRIP_CSS;
  assert.match(css, /\.core-strip-title\{order:0;flex:1 1 auto;min-width:0;text-align:left;direction:ltr;unicode-bidi:isolate;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;/);
  assert.match(css, /\.core-strip-meta\{order:1;flex:0 0 auto;flex-shrink:0;white-space:nowrap;/);
  assert.match(css, /justify-content:space-between;align-items:baseline;gap:24px/);
  assert.doesNotMatch(css, /direction:rtl|text-overflow:clip|:has\(|\[class\*=/);
  // Kept inside the window; a containing block's offset corrected by what the strip measures after placing.
  assert.deepEqual(m.clampStrip(-120, 1400, 1348), { left: 0, width: 1280 });
  assert.deepEqual(m.clampStrip(60, 1228, 1348), { left: 60, width: 1228 });
  assert.equal(strip.stripPlace({ left: 0, width: 1348, bottom: 100 }, { left: -120, width: 1400 }, 1348), "top:100px;left:0px;width:1280px");
  assert.equal(m.stripCorrection(60, -240, 0), 300, "a layer 300 px to the left of the window: the strip is moved right by 300");
  assert.equal(m.stripCorrection(60, 60.5, 300), 300, "landed where asked: the correction stays");
  const placed = page.doc.getElementById("core-library-strip");
  assert.match(placed.getAttribute("style"), /^top:100px;left:60px;width:1228px$/);
});

test("item 6: the tour checks the title against the focused cover of the open tab after each tab switch", () => {
  assert.deepEqual(m.stripTitleVerdict({ title: "Outlast", expected: "Outlast", titleLeft: 60, stripLeft: 60 }), { ok: true });
  assert.match(m.stripTitleVerdict({ title: "50 Cent: Bulletproof", expected: "Super Mario Odyssey", titleLeft: 60, stripLeft: 60 }).why, /title "50 Cent: Bulletproof" but the focused cover is "Super Mario Odyssey"/);
  assert.match(m.stripTitleVerdict({ title: "Juice", expected: null, titleLeft: -180, stripLeft: 0 }).why, /starts 180 px left of the screen/);
  const checks = source("coreUiChecks.ts");
  assert.match(checks, /\.\.\.checkStars\(doc\), \.\.\.checkLibraryStrip3504\(doc, dom\),/);
  assert.match(checks, /id: "libraryStrip3504"/);
});

// ---- Rules ----
test("3.5.4: the design brief in new code (no Steam blue, no relational or substring selectors, no 'gold')", () => {
  for (const file of ["core3504.ts", "coreFocusStrip.ts"]) {
    const text = source(file);
    assert.doesNotMatch(text, /\bgold\b/i, file);
    assert.doesNotMatch(text, /:has\(|\[class\*=/, file);
    assert.doesNotMatch(text, /#1a9fff|#1999ff|#00ccff/i, file);
  }
});
