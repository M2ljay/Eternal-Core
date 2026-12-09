// Eternal Core 3.4.28 (agent m4/3428-pages): queue AW1, AW3, AW4, AW6, AZ1, BA3/BC5, each against the 3.4.27 tour
// (ui-tour-3.4.27-20261209-161323: 38-media.jpg, 39-media-steam-menu, 17-library-retro, 51-settings-core-controller-2)
// and Vonn's videos 9079 / 9080. Sources are normalised to LF before any regex (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const pages = loadTs("corePages3428.ts", {}, new Map());
const dom = loadTs("coreUiDom.ts", {}, new Map());
const styles = loadTs("coreUiStyles.ts", {}, new Map());
const core27 = loadTs("core3427Core.ts", {}, new Map());

const fixture = JSON.parse(readFileSync(join(here, "fixtures", "steam-class-maps.json"), "utf8")).maps;
const liveMaps = Object.fromEntries(Object.entries(fixture).map(([map, entry]) => [map, Object.fromEntries((entry.keys ?? []).map((key, i) => [key, `_h${map.length}${i}x${key.length}`]))]));
const withMaps = { ...liveMaps, header: { Header: "_Hd" }, library: { GamepadLibrary: "_Lib" }, portrait: { LibraryItemBox: "_Box" }, gamepaddialog: { ...(liveMaps.gamepaddialog ?? {}), Field: "_Fld" } };
const sheet = styles.buildCoreUiCssSource(withMaps, {});
const part = (id) => { const css = sheet.css; const at = css.indexOf(`/* ${id} */`); assert.ok(at >= 0, `${id} applied`); const next = css.indexOf("/* ", at + 5); return css.slice(at, next < 0 ? undefined : next); };

// ---- AW1 ----

test("AW1: a page-sized element is 'page' (39-media-steam-menu: ClipManager 1348x678 in 1348x758), a tile is not", () => {
  assert.equal(pages.isPageSized3428(1348, 678, 1348, 758), true);
  assert.equal(pages.isPageSized3428(176, 264, 1348, 758), false);
  assert.equal(pages.isPageSized3428(1002, 64, 1348, 758), false, "a wide settings row keeps its row focus");
  assert.equal(dom.CORE_PAGE_SHAPE, pages.PAGE_SHAPE_3428);
  assert.equal(dom.CORE_PAGE_SHARE, pages.PAGE_SHARE_3428);
  assert.equal(dom.isCompactShape(1348, 678), true, "the 3.4.27 cause: 'compact' alone took the whole Media page");
});

test("AW1: the palette reader marks Media's empty ClipManager 'page', never 'compact'", () => {
  const { window } = new JSDOM(`<body><div id="root"><div class="_3nWSY9HJwc9HWeByKWggV6 ClipManager Panel Focusable"></div><div class="Panel Focusable small"></div></div></body>`);
  const sizes = new Map([["ClipManager", { width: "1348px", height: "678px" }], ["small", { width: "48px", height: "48px" }]]);
  const view = { innerWidth: 1348, innerHeight: 758, getComputedStyle: (el) => {
    const key = [...sizes.keys()].find(name => el.classList.contains(name));
    return { ...(key ? sizes.get(key) : { width: "0px", height: "0px" }), backgroundColor: "rgba(0, 0, 0, 0)", backgroundImage: "none", borderTopLeftRadius: "0px", boxShadow: "none", position: "static", color: "rgb(255,255,255)" };
  } };
  dom.markGamePalette(window.document.getElementById("root"), view, 50);
  assert.equal(window.document.querySelector(".ClipManager").getAttribute("data-core-pal-shape"), "page");
  assert.equal(window.document.querySelector(".small").getAttribute("data-core-pal-shape"), "compact");
});

test("AW1: a focused page-sized element or Media's ClipManager draws no plate, line or bar (id weight over game-palette)", () => {
  const css = part("page-plate-3428");
  assert.match(css, /\[data-core-pal-shape="page"\](:not\(#core-ui-boost\)){4}:is\(\.gpfocus,:focus-visible\)/);
  assert.match(css, /\.ClipManager(:not\(#core-ui-boost\)){4}:is\(/);
  assert.match(css, /::after/);
  assert.match(css, /\{background-color:transparent !important;background-image:none !important;box-shadow:none !important/);
});

test("AW1: bigPlate fails a focused element over half the screen with the plate or Core's line", () => {
  assert.deepEqual(pages.bigPlateVerdict3428([{ share: 0.9, fill: "rgb(75, 84, 93)", image: "none" }]).map(r => r.ok), [false]);
  assert.deepEqual(pages.bigPlateVerdict3428([{ share: 0.9, fill: "rgba(0, 0, 0, 0)", image: "radial-gradient(a), radial-gradient(b), linear-gradient(c)" }]).map(r => r.ok), [false]);
  assert.deepEqual(pages.bigPlateVerdict3428([{ share: 0.9, fill: "rgba(0, 0, 0, 0)", image: "none" }]).map(r => r.ok), [true]);
  assert.deepEqual(pages.bigPlateVerdict3428([{ share: 0.05, fill: "rgb(75, 84, 93)", image: "none" }]), [], "a tile with the plate is right");
});

// ---- AW3 ----

test("AW3: every Settings field row, and one a wrapper down, is flat at rest from the stylesheet", () => {
  const css = part("settings-rows-3428");
  assert.match(css, /html\[data-core-ui\] \._Fld[^,{]*:is\(\[data-core-route="settings"\] \*\)(:not\(#core-ui-boost\)){2}:not\(\.gpfocus\):not\(\.gpfocuswithin\):not\(:focus-visible\)/);
  assert.match(css, /\.DialogControlsSection > \* > \.Panel\.Focusable/, "51-settings: the row under div._3Q8Vc4HcvrUZVLqnC1hTXT");
  assert.match(css, /background-color:transparent !important/);
});

test("AW3: Steam's section inside Core's merged page is read (the blue 'Active' becomes a marked word)", () => {
  const html = `<div class="DialogContent_InnerWidth"><div class="core-settings-merged" data-core-settings-page="controller"><section class="core-settings-card core-settings-steam" data-core-settings-steam="">
    <div class="DialogControlsSection"><div class="_2TFwkTHFarPR6odqac3Cp Panel Focusable"><div class="_223285Dy0k1D6k12cLntfx _1ho9h4BUEDODxwgDLQIUxv" style="color: rgb(26, 159, 255)">Active</div></div></div>
    </section><div class="ph-controls"><div class="own" style="color: rgb(26, 159, 255)">Mine</div></div></div></div>`;
  const { window } = new JSDOM(`<body>${html}</body>`);
  core27.markSettings3427(window.document);
  assert.equal(window.document.querySelector("._223285Dy0k1D6k12cLntfx").getAttribute("data-core-steam-blue-text"), "1");
  assert.equal(window.document.querySelector(".own").getAttribute("data-core-steam-blue-text"), null, "Core's own controls stay Core's");
});

test("AW3: settingsRowRest fails a wide dark plate at rest (rgb(35, 38, 46)) and passes clear rows", () => {
  assert.equal(pages.restingRowVerdict3428([{ fill: "rgb(35, 38, 46)", width: 1002, columnWidth: 1002, height: 64 }])[0].ok, false);
  assert.equal(pages.restingRowVerdict3428([{ fill: "rgba(0, 0, 0, 0)", width: 1002, columnWidth: 1002, height: 64 }])[0].ok, true);
});

// ---- AW4 ----

test("AW4: a hit test answered by the cover's ancestor (17-library-retro: the grid div._3vHkm...) is a fall-through", () => {
  const { window } = new JSDOM(`<div class="_3vHkmRShhzwd67_MtEq8-n"><div class="cell"><div class="WYgDg9NyCcMIVuMyZ_NBC"></div></div><div class="next"></div></div>`);
  const d = window.document;
  assert.equal(pages.fellThrough3428(d.querySelector("._3vHkmRShhzwd67_MtEq8-n"), d.querySelector(".WYgDg9NyCcMIVuMyZ_NBC")), true);
  assert.equal(pages.fellThrough3428(d.querySelector(".next"), d.querySelector(".WYgDg9NyCcMIVuMyZ_NBC")), false, "a sibling over the line is still a paint-over");
  assert.match(source("coreUiChecks.ts"), /fellThrough3428\(top, cover\)/);
});

test("AW4: libraryLineStack: the focused cover (z 20) over the next row (z auto) and no clipping ancestor passes", () => {
  assert.equal(pages.lineStackVerdict3428({ coverZ: 20, below: [{ z: 0 }, { z: 0 }], lineBottom: 434 })[0].ok, true);
  assert.equal(pages.lineStackVerdict3428({ coverZ: 20, below: [{ z: 25, where: "x" }], lineBottom: 434 })[0].ok, false);
  assert.equal(pages.lineStackVerdict3428({ coverZ: 20, below: [], clip: "div.cell", lineBottom: 434 })[0].ok, false);
});

// ---- AW6 ----

test("AW6: a title change before the user moved is still (opacity 1 on first paint); after a move it crossfades", () => {
  assert.equal(pages.titleStill3428("", true), true, "first title");
  assert.equal(pages.titleStill3428("Persona 3 Reload", false), true, "the row reordering on load");
  assert.equal(pages.titleStill3428("Persona 3 Reload", true), false, "the user's move");
  const { window } = new JSDOM(`<html data-core-moved=""><body><div id="t"></div></body></html>`);
  assert.equal(pages.userMoved3428(window.document.getElementById("t")), true);
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /titleStill3428\(last, moved\)/);
  assert.match(home, /<div ref=\{box\} className="core-hero-title"/);
});

// ---- AZ1 ----

test("AZ1: the tools Vonn named are utilities; the couch apps are not", () => {
  for (const name of ["Lossless Scaling", "OBS Studio", "SAO Utils 2", "Start11", "Start11 v2", "SteamVR", "Wallpaper Engine", "MSI Afterburner", "Steam ROM Manager"]) assert.equal(pages.isUtilityApp3428(name), true, name);
  for (const name of ["Claude", "Nuvio", "Stremio", "YouTube", "XBPlay", "Plex", "Moonlight"]) assert.equal(pages.isUtilityApp3428(name), false, name);
});

test("AZ1: a shortcut counts unless it is a utility; Steam software only when it is a media app", () => {
  const media = (name) => /^(stremio|nuvio|youtube|plex)\b/i.test(name);
  const keep = (name, kind) => pages.isCouchApp3428({ name, kind }, media);
  assert.equal(keep("XBPlay", "shortcut"), true);
  assert.equal(keep("Start11 v2", "shortcut"), false);
  assert.equal(keep("Wallpaper Engine", "steam"), false);
  assert.equal(keep("Lossless Scaling", "steam"), false);
  assert.equal(keep("Plex", "steam"), true);
  assert.equal(keep("Claude", "steam"), true);
  assert.equal(keep("Aseprite", "steam"), false, "Steam software that is no media app");
});

test("AZ1: hidden apps persist in localStorage, deduplicated, and come back", () => {
  const box = new Map();
  const store = { getItem: (k) => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, v) };
  let list = pages.writeHiddenApps3428(store, pages.hideApp3428([], { id: "steam:431960", name: "Wallpaper Engine" }));
  list = pages.writeHiddenApps3428(store, pages.hideApp3428(list, { id: "steam:431960", name: "Wallpaper Engine" }));
  assert.equal(pages.readHiddenApps3428(store).length, 1);
  assert.equal(box.has(pages.APPS_HIDDEN_KEY_3428), true);
  list = pages.writeHiddenApps3428(store, pages.showApp3428(list, "steam:431960"));
  assert.deepEqual(JSON.parse(JSON.stringify(pages.readHiddenApps3428(store))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(pages.readHiddenApps3428({ getItem: () => "{bad" }))), []);
});

test("AZ1: the words exist in Core's 12 languages, and the Apps tab uses the rule and the hidden list", () => {
  assert.deepEqual([...pages.APPS_WORDS_LANGUAGES_3428].sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const lang of pages.APPS_WORDS_LANGUAGES_3428) for (const key of ["hide", "hidden", "none", "shown", "save"]) assert.ok(pages.appsWords3428(lang)[key], `${lang}.${key}`);
  assert.equal(pages.appsWords3428("fr-FR").hide, "Masquer des Apps");
  const apps = source("coreApps.tsx");
  assert.match(apps, /\.filter\(app => isCouchApp3428\(app, isMediaAppName\) && !hiddenIds\.has\(`steam:\$\{app\.appid\}`\)\)/);
  assert.match(apps, /onOptions=\{\(\) => hideOptions\(/);
  assert.match(apps, /onOptions=\{showHidden\}/);
  assert.doesNotMatch(JSON.stringify(pages.appsWords3428("en")), /Playhub|Decky/);
});

// ---- BA3 / BC5 ----

function fakePage() {
  const handlers = {};
  const attrs = new Set();
  const scroller = { scrollTop: 0, scrollHeight: 2000, clientHeight: 758, isConnected: true, parentElement: null, contains: (n) => n === bar || n === play || n === icon || n === tab };
  const bar = { parentElement: scroller, isConnected: true, setAttribute: (k) => attrs.add(k), removeAttribute: (k) => attrs.delete(k), closest: () => null };
  const at = (parent, inBar) => ({ parentElement: parent, closest: (sel) => (inBar && sel === "._3scbHORkYB7utTUGfkMCC_" ? bar : null) });
  const play = at(bar, true), icon = at(bar, true), tab = at(scroller, false);
  const doc = { defaultView: { getComputedStyle: (n) => ({ overflowY: n === scroller ? "auto" : "visible" }) }, addEventListener: (type, fn) => { handlers[type] = fn; }, removeEventListener() {} };
  return { doc, handlers, attrs, scroller, play, icon, tab };
}

test("BA3: Right along the play bar on screen one: Steam's reveal scroll is undone in the same frame", () => {
  const p = fakePage();
  let undone = 0;
  pages.installPlayBarStill3428(p.doc, () => "._3scbHORkYB7utTUGfkMCC_", (name) => { if (name === "playbar-still") undone++; });
  p.handlers.focusin({ target: p.play });
  assert.equal(p.attrs.has(pages.PLAYBAR_STILL_ATTRIBUTE_3428), true);
  p.handlers.focusin({ target: p.icon });
  p.scroller.scrollTop = 8;
  p.handlers.scroll({ target: p.scroller });
  assert.equal(p.scroller.scrollTop, 0);
  assert.equal(undone, 1);
});

test("BA3: Down to the tabs lifts the hold first, so screen two's slide runs; Up from screen two is not held", () => {
  const p = fakePage();
  pages.installPlayBarStill3428(p.doc, () => "._3scbHORkYB7utTUGfkMCC_");
  p.handlers.focusin({ target: p.play });
  p.handlers.focusin({ target: p.tab });
  assert.equal(p.attrs.has(pages.PLAYBAR_STILL_ATTRIBUTE_3428), false);
  p.scroller.scrollTop = 620;
  p.handlers.scroll({ target: p.scroller });
  assert.equal(p.scroller.scrollTop, 620, "the slide to screen two stands");
  p.handlers.focusin({ target: p.play });
  assert.equal(p.attrs.has(pages.PLAYBAR_STILL_ATTRIBUTE_3428), false, "page not at its top: the slide back to screen one is not held");
  p.scroller.scrollTop = 300;
  p.handlers.scroll({ target: p.scroller });
  assert.equal(p.scroller.scrollTop, 300);
});

test("BA3: installed per document, published to The Collector, checked by the tour", () => {
  assert.match(source("coreUi.ts"), /installPlayBarStill3428\(doc, \(\) => sheet\?\.dom\?\.playSection, perfCount\)/);
  assert.match(source("coreGamePage.tsx"), /playBarStill: PLAYBAR_STILL_3428,/);
  assert.equal(pages.PLAYBAR_STILL_3428.attribute, "data-core-playbar-still");
  assert.equal(pages.playBarStillVerdict3428({ scrollTop: 40 })[0].ok, false);
  assert.equal(pages.playBarStillVerdict3428({ scrollTop: 0 })[0].ok, true);
});

// ---- Shared rules ----

test("3.4.28 pages: wired once into pageChecks; no has-selector or class-substring selector in the module or its CSS", () => {
  assert.match(source("coreUiChecks.ts"), /\.\.\.checks3428Pages\(doc, dom\), \/\/ 3\.4\.28/);
  const code = source("corePages3428.ts").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(code, /:has\(|\[class\*=/);
  for (const id of ["page-plate-3428", "settings-rows-3428"]) assert.doesNotMatch(part(id), /:has\(|\[class\*=/);
  assert.equal(typeof pages.checks3428Pages, "function");
  const { window } = new JSDOM(`<body><div class="gpfocus">x</div></body>`);
  assert.ok(Array.isArray(pages.checks3428Pages(window.document, {})));
});
