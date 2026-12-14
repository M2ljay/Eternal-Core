// Eternal Core 3.4.28 (agent m4/3428-ingame; QUEUE-3.4.15 BA4/BB1/BB2/BC2, BA5/BC4, BA6/BC1/BC3, BB3): the game overlay's
// Steam menu rail (icons inside the 56 px rail, the focused one compact, no edge lines), no live Starfield over a game,
// Quick Access's opening focus, Left from the rail, scrolling with the focus and one pane at a time, and Steam's own
// focus taken for the in-game pass's Controller settings.
// Selectors are proven against /home/claude/work/ingame3427/core-ui-snapshot-ingame-20261209-173606.json
// (overlayDocuments MainMenu_uid8: Menu div._23IDiI-F_FxXotrgpY71r8 with scroll [0,0,240,798,56,758], rows
// div._1BbM8Qq8OL5N8gL4PYH397 > div._2w9TpQwxU7vcwaAbf3KGv_ > div._3xZ3ZujYllkNRr5UdDfNmz > div._1R9r2OBCxAmtuUVrgBEUBw,
// labels div._3x-ZK1MiNB1Uvo7Aa6qEBs, the divider div._33RkHXjHPoThT-d4uAt-n6, the wrapper div.sfthxkhui6WSgvnbllI_n;
// QuickAccess_uid8: Menu div._1gJzx0OgstpPqW34DFUKC6 > rail div._3Ag1wVkrYOaZyOUNWGLf3Y and content
// div._2BB6uf--jFaAmdnwLOqMU7 > div._2yKG4XpAWPZeSinfRyiqk1 > panes div._32AONYfEkmb0E6cwY31wPP). Source regexes normalise CRLF.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = file => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const cache = new Map();
const ig = loadTs("core3428InGame.ts", {}, cache);
const rail = loadTs("coreQamRail.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const tour = loadTs("coreUiTour.ts", {}, cache);

// The hashed classes of the in-game snapshot, as Core's class-map selectors (one class, Core's boost).
const HASH = {
  "mainmenu.Menu": "_23IDiI-F_FxXotrgpY71r8", "mainmenu.Item": "_2w9TpQwxU7vcwaAbf3KGv_", "mainmenu.ItemOuter": "_1BbM8Qq8OL5N8gL4PYH397",
  "mainmenu.ItemIcon": "_3xZ3ZujYllkNRr5UdDfNmz", "mainmenu.ItemLabel": "_3x-ZK1MiNB1Uvo7Aa6qEBs", "mainmenu.NavigationColumn": "_12NNtyso3nbzJGi2XxHzcN",
};
const s = (map, key) => (HASH[`${map}.${key}`] ? `.${HASH[`${map}.${key}`]}:not(#core-ui-boost)` : "");
const kit = { root: "html[data-core-ui]", imp: block => Object.entries(block).map(([k, v]) => `${k}:${v} !important`).join(";"),
  under: { "background-color": "#4B545D", "background-image": "linear-gradient(#E0314A,#E0314A)" }, control: "6px", divider: "rgba(255, 255, 255, 0.11)",
  railAttribute: "data-core-ingame-rail", wideAttribute: "data-core-wide", railPx: 56 };
const css = ig.inGame3428Css(s, kit);
const CLEAR = /^(transparent|rgba\(0, 0, 0, 0\))$/;

// MainMenu_uid8's rail as the snapshot records it (collapsed, the game row focused).
function overlayMenu({ collapsed = true } = {}) {
  const dom = new JSDOM(`<!doctype html><html data-core-ui ${collapsed ? 'data-core-ingame-rail="collapsed"' : ""}><head></head><body>
    <div class="BasicUI" data-core-wide="1">
      <div class="_23IDiI-F_FxXotrgpY71r8 Panel Focusable" style="box-shadow: rgba(255,255,255,0.06) -1px 0px 0px 0px inset">
        <canvas data-core-ui-stars="menu"></canvas>
        <div class="_1BbM8Qq8OL5N8gL4PYH397" style="width:240px"><div class="_2w9TpQwxU7vcwaAbf3KGv_ _10bq5BppQ3fcLqTNXms8yA Panel Focusable gpfocus" style="width:240px;padding-left:24px">
          <div class="_3xZ3ZujYllkNRr5UdDfNmz"><div class="_1R9r2OBCxAmtuUVrgBEUBw" style="background-color: rgb(14, 20, 27)"><img></div></div>
          <div class="_3x-ZK1MiNB1Uvo7Aa6qEBs">Persona 3 Reload</div></div></div>
        <div class="_33RkHXjHPoThT-d4uAt-n6" style="background-image: linear-gradient(90deg, #fff, transparent)"></div>
        <div class="_1BbM8Qq8OL5N8gL4PYH397"><div class="_2w9TpQwxU7vcwaAbf3KGv_ Panel Focusable"><div class="_3xZ3ZujYllkNRr5UdDfNmz"><svg></svg></div><div class="_3x-ZK1MiNB1Uvo7Aa6qEBs">Home</div></div></div>
        <div class="_3kHmfV9Pej6JhVOBMGhcgq" data-core-ui-host="nested"></div>
      </div>
      <div class="sfthxkhui6WSgvnbllI_n _37a8dECtfsuIJDxkCZuNNg" style="border-right: 2px solid rgba(255,255,255,0.11)">
        <div class="_12NNtyso3nbzJGi2XxHzcN _37a8dECtfsuIJDxkCZuNNg Panel Focusable" style="border-right: 2px solid rgba(255,255,255,0.11)"></div>
      </div>
    </div></body></html>`);
  const style = dom.window.document.createElement("style");
  style.textContent = css;
  dom.window.document.head.appendChild(style);
  return dom.window;
}

test("BA4/BC2: the collapsed rail's rows are the rail's width, so the icons show; labels leave the flow; Steam's slate box is clear", () => {
  const win = overlayMenu();
  const doc = win.document, cs = node => win.getComputedStyle(node);
  const [outer] = doc.querySelectorAll("._1BbM8Qq8OL5N8gL4PYH397");
  const [game, home] = doc.querySelectorAll("._2w9TpQwxU7vcwaAbf3KGv_");
  assert.equal(cs(outer).width, "56px");
  assert.equal(cs(outer).maxWidth, "56px");
  assert.equal(cs(game).width, "48px");
  assert.equal(cs(game).paddingLeft, "0px");
  assert.equal(cs(game).marginLeft, "4px");
  assert.equal(cs(game).justifyContent, "center");
  assert.equal(cs(doc.querySelector("._3x-ZK1MiNB1Uvo7Aa6qEBs")).display, "none");
  assert.match(cs(doc.querySelector("._1R9r2OBCxAmtuUVrgBEUBw")).backgroundColor, CLEAR);
  // The focused rail item is compact: Core's grey plate with the short line underneath, never Steam's.
  assert.equal(cs(game).backgroundColor, "rgb(75, 84, 93)");
  assert.match(cs(game).backgroundImage, /linear-gradient/);
  assert.match(cs(home).backgroundColor, CLEAR);
  assert.equal(cs(game).filter, "none");
});

test("BA4/BC2: the rail rules hold only while the rail is collapsed (the expanded overlay menu keeps its rows)", () => {
  const win = overlayMenu({ collapsed: false });
  const game = win.document.querySelector("._2w9TpQwxU7vcwaAbf3KGv_");
  assert.equal(win.getComputedStyle(game).width, "240px");
  assert.notEqual(win.getComputedStyle(win.document.querySelector("._3x-ZK1MiNB1Uvo7Aa6qEBs")).display, "none");
});

test("BB2: no light line at the rail's or the game column's right edge in the overlay's wide window; the divider is Core's grey", () => {
  const win = overlayMenu();
  const doc = win.document, cs = node => win.getComputedStyle(node);
  assert.equal(cs(doc.querySelector("._23IDiI-F_FxXotrgpY71r8")).boxShadow, "none");
  assert.match(cs(doc.querySelector("._12NNtyso3nbzJGi2XxHzcN")).borderRightColor, CLEAR);
  assert.match(cs(doc.querySelector(".sfthxkhui6WSgvnbllI_n")).borderRightColor, CLEAR);
  const divider = doc.querySelector("._33RkHXjHPoThT-d4uAt-n6");
  assert.equal(cs(divider).backgroundImage, "none");
  assert.equal(cs(divider).backgroundColor, "rgba(255, 255, 255, 0.11)");
  // Core's own host (the MENU footer) and the rows are not the divider.
  assert.notEqual(cs(doc.querySelector("._3kHmfV9Pej6JhVOBMGhcgq")).backgroundColor, "rgba(255, 255, 255, 0.11)");
});

test("BA5/BC4: a game's overlay documents are plain black while it runs: no star canvas drawn", () => {
  assert.equal(ig.ingameStill("MainMenu_uid8", true), true);
  assert.equal(ig.ingameStill("QuickAccess_uid8", true), true);
  assert.equal(ig.ingameStill("SP Overlay: 28668/458758/0", true), true);
  assert.equal(ig.ingameStill("MainMenu_uid8", false), false);
  assert.equal(ig.ingameStill("Steam Big Picture Mode", true), false);
  const win = overlayMenu();
  win.document.documentElement.setAttribute(ig.INGAME_STILL_ATTRIBUTE, "");
  assert.equal(win.getComputedStyle(win.document.querySelector("canvas")).display, "none");
  // coreUi.ts marks the root and gives such a document no canvas at all.
  const ui = source("coreUi.ts");
  assert.match(ui, /still3428 = ingameStill\(doc\.title, gameRunning\) === true/);
  assert.match(ui, /toggleAttribute\(INGAME_STILL_ATTRIBUTE, still3428\)/);
  assert.match(ui, /if \(still\) \{\n\s*if \(surface\) release\(surface\);\n\s*if \(element\.getAttribute\(CORE_UI_HOST_ATTRIBUTE\) !== "1"\) element\.setAttribute\(CORE_UI_HOST_ATTRIBUTE, "1"\);/);
});

test("BB3: the in-game pass's tour checks expect the overlay without a Starfield", () => {
  const menu = { title: "MainMenu_uid8", kind: "menu", sheet: true, stars: false, focused: true, rail: "collapsed" };
  assert.equal(tour.overlayVerdict([menu], "menu", { result: "moved" }).failure, null);
  assert.match(tour.overlayVerdict([{ ...menu, stars: true }], "menu", { result: "moved" }).failure, /a Starfield is drawn in MainMenu_uid8/);
});

// ---- Steam's own focus ----
function fakeElement(doc) {
  const element = doc.createElement("div");
  element.className = "Panel Focusable";
  const node = { m_element: element, calls: [], BTakeFocus(source) { this.calls.push(source); element.classList.add("gpfocus"); return true; } };
  const hook = { memoizedState: { current: node }, next: null };
  const component = { memoizedState: { memoizedState: 1, next: hook }, memoizedProps: {}, return: null, stateNode: null };
  element.__reactFiber$x = { memoizedState: null, memoizedProps: {}, stateNode: element, return: component };
  return { element, node };
}

test("BB3: Steam's focus is taken through the row's own navigation node (a Focusable with no tabindex cannot take a DOM focus)", () => {
  const { window } = new JSDOM("<!doctype html><body></body>");
  const { element, node } = fakeElement(window.document);
  window.document.body.appendChild(element);
  assert.equal(ig.navNodeOf(element), node);
  assert.equal(ig.takeSteamFocus(element, "nav"), "nav");
  assert.deepEqual(node.calls, [1]);
  assert.equal(element.classList.contains("gpfocus"), true);
  // An element that takes the DOM focus keeps Big Picture's way.
  const button = window.document.createElement("button");
  window.document.body.appendChild(button);
  assert.equal(ig.takeSteamFocus(button), "dom");
  // No node and no tabindex: the last resort gives it one.
  const plainDiv = window.document.createElement("div");
  window.document.body.appendChild(plainDiv);
  assert.equal(ig.takeSteamFocus(plainDiv, "nav"), "tabindex");
  assert.equal(plainDiv.getAttribute("tabindex"), "-1");
});

test("BB3: the runtime's focusRow, rail Down and Quick Access scroll use Steam's focus, not a bare DOM focus()", () => {
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /try \{ if \(row\?\.node\) takeSteamFocus\(row\.node, "nav"\); \} catch \{ return false; \}/);
  assert.match(runtime, /takeSteamFocus\(items\[0\], "nav"\)/);
  assert.match(runtime, /takeSteamFocus\(first, "nav"\)/);
  assert.doesNotMatch(runtime, /row\?\.node\?\.focus\?\.\(\)/);
});

// ---- Quick Access over a game ----
function qamWindow() {
  const dom = new JSDOM(`<!doctype html><html><body><div class="_1gJzx0OgstpPqW34DFUKC6 Panel Focusable" id="menu" data-r="0,0,348,758">
    <canvas></canvas>
    <div class="_3Ag1wVkrYOaZyOUNWGLf3Y Panel Focusable" data-r="300,80,48,638"><div class="_1S76C3gQf4oOTbLdTMVH0m Panel Focusable gpfocus" tabindex="0" data-r="300,278,48,64"></div><div class="_1S76C3gQf4oOTbLdTMVH0m Panel Focusable" tabindex="0" data-r="300,342,48,64"></div></div>
    <div class="_2BB6uf--jFaAmdnwLOqMU7 Panel Focusable" data-r="0,80,300,638"><div class="_2yKG4XpAWPZeSinfRyiqk1" data-r="0,94,300,624">
      <div class="_32AONYfEkmb0E6cwY31wPP" style="display:none"><div class="tab_Jarvis"></div></div>
      <div class="_32AONYfEkmb0E6cwY31wPP oIVg-eNHeYCNPq0blN3Dk" data-r="0,94,300,624"><div class="_1QO7bWVxsVONFdHDAJGCtF tab_Notifications" id="scroller" style="overflow-y:auto" data-r="0,128,300,590">
        <div class="Panel Focusable" tabindex="-1" id="second" data-r="0,180,300,36"></div>
        <div class="Panel Focusable" tabindex="-1" id="first" data-r="0,144,300,36"></div>
        <div class="Panel Focusable" tabindex="-1" id="low" data-r="0,900,300,70"></div>
      </div></div>
    </div></div>
  </div></body></html>`);
  const win = dom.window;
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    const raw = this.getAttribute("data-r");
    if (!raw) return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    const [left, top, width, height] = raw.split(",").map(Number);
    return { left, top, width, height, right: left + width, bottom: top + height };
  };
  return win;
}

test("BA6/BC3: when the overlay opens Quick Access, the focus goes to the open tab's first item, not the rail", () => {
  const win = qamWindow();
  const doc = win.document;
  doc.querySelector(".gpfocus").focus();
  assert.equal(ig.focusQamPanel(doc, { menu: "._1gJzx0OgstpPqW34DFUKC6", rail: "._3Ag1wVkrYOaZyOUNWGLf3Y" }), "moved");
  assert.equal(doc.activeElement.id, "first");
  // Already in the panel: left alone.
  assert.equal(ig.focusQamPanel(doc, { menu: "._1gJzx0OgstpPqW34DFUKC6", rail: "._3Ag1wVkrYOaZyOUNWGLf3Y" }), "panel");
  assert.equal(ig.focusQamPanel(doc, {}), "no panel");
});

test("BA6/BC3: Left on the rail enters the content when the overlay's DOM focus is on its body and Steam's mark is on the tab", () => {
  const win = qamWindow();
  const doc = win.document;
  doc.body.focus();
  rail.installQamRail(doc, () => ({ menu: "._1gJzx0OgstpPqW34DFUKC6", rail: "._3Ag1wVkrYOaZyOUNWGLf3Y", tab: "._1S76C3gQf4oOTbLdTMVH0m" }));
  const event = new win.CustomEvent("vgp_onbuttondown", { bubbles: true, cancelable: true, detail: { button: rail.DIR_LEFT } });
  doc.querySelector(".gpfocus").dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
  assert.ok(["first", "second"].includes(doc.activeElement.id), `focus went to ${doc.activeElement.id}`);
  assert.match(source("coreQamRail.ts"), /const focused: any = focusOf\(doc, event\);/);
  // 3.5.3: the wrap-around reads Steam's .gpfocus mark in the list first, then the pressed element, then focusOf.
  assert.match(source("coreQamRail.ts"), /candidates\.push\(\.\.\.marked\.reverse\(\)\);[\s\S]{0,120}candidates\.push\(eventFocus\(doc, event\)\);[\s\S]{0,120}candidates\.push\(focusOf\(doc, event\)\);/);
});

test("BA6/BC3: a focus below the tab's visible part scrolls its scroller (as outside games)", () => {
  const win = qamWindow();
  const doc = win.document;
  const scroller = doc.getElementById("scroller");
  Object.defineProperty(scroller, "scrollHeight", { value: 1200 });
  Object.defineProperty(scroller, "clientHeight", { value: 590 });
  scroller.scrollTop = 0;
  const delta = ig.followFocus(doc.getElementById("low"), doc.getElementById("menu"));
  assert.ok(delta > 0, `delta ${delta}`);
  assert.equal(scroller.scrollTop, delta);
  assert.equal(ig.followFocus(doc.getElementById("first"), doc.getElementById("menu")), 0);
});

test("BC1: while Steam switches tabs, only the arriving pane stays drawn (the leaving one is display none)", () => {
  const before = new Set(["jarvis"]);
  assert.deepEqual(ig.choosePane(["jarvis", "core"], before, "jarvis"), { keep: "core", hide: ["jarvis"] });
  assert.deepEqual(ig.choosePane(["core"], new Set(["jarvis", "core"]), "core"), { keep: "core", hide: [] });
  assert.deepEqual(ig.choosePane(["jarvis", "core"], new Set(["jarvis", "core"]), "core"), { keep: "core", hide: ["jarvis"] });
  // In a document: two panes shown by Steam, the later shown one kept.
  const win = qamWindow();
  const doc = win.document;
  const style = doc.createElement("style");
  style.textContent = css;
  doc.head.appendChild(style);
  doc.documentElement.setAttribute("data-core-ui", "");
  const [jarvis, notifications] = doc.querySelectorAll("._32AONYfEkmb0E6cwY31wPP");
  const stop = ig.guardPanes(doc, "._32AONYfEkmb0E6cwY31wPP");
  assert.equal(jarvis.getAttribute(ig.QAM_PANE_ATTRIBUTE), null);
  jarvis.style.display = "flex";
  return new Promise(resolve => setTimeout(resolve, 0)).then(() => {
    assert.equal(jarvis.getAttribute(ig.QAM_PANE_ATTRIBUTE), null);
    assert.equal(notifications.getAttribute(ig.QAM_PANE_ATTRIBUTE), "inactive");
    assert.equal(win.getComputedStyle(notifications).display, "none");
    stop();
    assert.equal(notifications.getAttribute(ig.QAM_PANE_ATTRIBUTE), null);
  });
});

test("BC1: Core's own CSS sets no display on a Quick Access pane (an inactive pane is never kept visible by Core)", () => {
  const styles = source("coreUiStyles.ts");
  const qamClear = styles.slice(styles.indexOf('{ id: "qam-clear"'), styles.indexOf('{ id: "qam-title"'));
  assert.ok(qamClear.length > 0);
  assert.doesNotMatch(qamClear, /display/);
});

test("BA6/BC3: the runtime puts the focus into the panel when the overlay opens Quick Access, follows focus and guards panes", () => {
  const runtime = source("coreInGameRuntime.ts");
  assert.match(runtime, /opened: \(\) => \{ qamOpened3428\(\); \},/);
  assert.match(runtime, /if \(which === "qam"\) qamOpened3428\(\);/);
  assert.match(runtime, /const result = focusQamPanel\(doc, qamSelectors3428\(\)\);/);
  assert.match(runtime, /guardPanes\(doc, panes\)/);
  assert.match(runtime, /followFocus\(target, menu\)/);
  assert.match(source("coreInGame.ts"), /if \(opened && deps\.opened\) \{ try \{ deps\.opened\(\); \}/);
});

// ---- Stylesheet hygiene and wiring ----
test("3.4.28 in-game: no :has() and no substring class selectors in what this round injects; one tagged rule and one check line", () => {
  assert.doesNotMatch(css, /:has\(/);
  assert.doesNotMatch(css, /\[class\*=/);
  assert.doesNotMatch(source("core3428InGame.ts"), /:has\(/);
  const styles = source("coreUiStyles.ts");
  assert.equal(styles.match(/\{ id: "ingame-3428"/g)?.length, 1);
  assert.match(styles, /\/\/ ---- 3\.4\.28 \(agent m4\/3428-ingame: BA4\/BB1\/BB2\/BC2, BA5\/BC4, BC1; core3428InGame\.ts\) ----/);
  const file = source("coreUiChecks.ts");
  assert.equal(file.match(/\.\.\.checks3428InGame\(doc, dom as \{ menu\?: string; menuItem\?: string \}\),/g)?.length, 1);
});

// ---- checks3428InGame ----
function checkDoc({ title = "MainMenu_uid8", pass = "menu", stars = false, rail = "collapsed", icon = [10, 30], shadow = "none", open, panes = 1 } = {}) {
  const attrs = { "data-core-ingame-pass": pass, "data-core-ingame-rail": rail, [ig.QAM_OPEN_ATTRIBUTE]: open };
  const rect = (left, width, top = 0, height = 40) => ({ left, top, width, height, right: left + width, bottom: top + height });
  const glyph = { getBoundingClientRect: () => rect(icon[0], icon[1] - icon[0]) };
  const row = { querySelector: () => glyph };
  const menu = { getBoundingClientRect: () => rect(0, 56, 0, 700), querySelectorAll: () => [row] };
  const canvas = { getBoundingClientRect: () => rect(0, 56, 0, 700) };
  const pane = { classList: ["tab_Core"], getBoundingClientRect: () => rect(0, 300, 0, 600) };
  return { title, documentElement: { getAttribute: name => attrs[name] ?? null },
    defaultView: { getComputedStyle: node => (node === menu ? { boxShadow: shadow, borderRightWidth: "0px", borderRightColor: "transparent", display: "flex" } : { display: "block" }) },
    querySelectorAll: selector => (/data-core-ui-stars/.test(selector) ? (stars ? [canvas] : []) : selector === "div" ? Array(panes).fill(pane) : selector === ".menu" ? [menu] : []) };
}
test("checks3428InGame: still overlay, rail icons inside the rail, no edge line, the panel focused on open, one pane", () => {
  const ids = list => list.map(result => `${result.id}:${result.ok}`);
  const dom = { menu: ".menu", menuItem: ".item" };
  assert.deepEqual(checks.checks3426InGame({ title: "x" }), []);
  assert.deepEqual(ig.checks3428InGame(checkDoc({ pass: null }), dom), []);
  assert.deepEqual(ids(ig.checks3428InGame(checkDoc(), dom)), ["ingameStill3428:true", "ingameRailIcons3428:true", "ingameLines3428:true"]);
  assert.deepEqual(ids(ig.checks3428InGame(checkDoc({ stars: true, icon: [100, 132], shadow: "rgba(255, 255, 255, 0.06) -1px 0px 0px 0px inset" }), dom)),
    ["ingameStill3428:false", "ingameRailIcons3428:false", "ingameLines3428:false"]);
  assert.deepEqual(ids(ig.checks3428InGame(checkDoc({ title: "QuickAccess_uid8", pass: "qam", open: "moved" }), dom)), ["ingameStill3428:true", "ingameQamOpen3428:true", "ingameQamPanes3428:true"]);
  assert.deepEqual(ids(ig.checks3428InGame(checkDoc({ title: "QuickAccess_uid8", pass: "qam", open: "failed", panes: 2 }), dom)), ["ingameStill3428:true", "ingameQamOpen3428:false", "ingameQamPanes3428:false"]);
});
