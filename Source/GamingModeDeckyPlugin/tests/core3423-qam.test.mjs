// Eternal Core 3.4.23 (QUEUE-3.4.15 AC9, AC12, AB5, AB10; Vonn's TV review of 3.4.22, photos 66e26d30 and 7094646c):
// Quick Access's rail markers, Notifications' one emblem and Clear all on the title row, Quick Access > Core's title line,
// TV brightness, "Game profile", the slider knob on its track and the focused tile; the tour checks that catch each.
// Regexes that read a source file never use a bare "\n" (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8");
const cache = new Map();
const styles = loadTs("coreUiStyles.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const notif = loadTs("coreQamNotifications.ts", {}, cache);
const ac12 = loadTs("coreQamAc12.ts", {}, cache);
const quick = loadTs("coreQuickPanel.ts", {}, cache);
const part = (css, id) => css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "";
const plain = (value) => JSON.parse(JSON.stringify(value));

test("AC9: a Quick Access rail tab never gets the palette's compact line on its own box (one marker, the ::before's)", () => {
  // The 3.4.22 snapshot: the rail tab is _1S76C3gQf4oOTbLdTMVH0m, read by the palette as compact (data-core-pal-shape).
  const maps = { quickaccess: { Tab: "_1S76C3gQf4oOTbLdTMVH0m", Tabs: "_3Ag1wVkrYOaZyOUNWGLf3Y", Menu: "_QM", Selected: "_2QHMua1-KysYKpszTPAW_O" }, tabbedpage: { Tab: "_TT" } };
  const css = styles.buildCoreUiCssSource(maps, {}).css;
  const palette = part(css, "game-palette");
  const compact = palette.split("}").find(rule => rule.includes('[data-core-pal-shape="compact"]:not([data-core-pal])'));
  assert.ok(compact, "the compact focus rule");
  const tab = "._1S76C3gQf4oOTbLdTMVH0m._1S76C3gQf4oOTbLdTMVH0m:not(#core-ui-boost)";
  assert.ok(compact.includes(`:not(${tab}):not(${tab} *)`), "the rail tab is excluded");
  // qam-tabs still draws the plate and the line on the tab's ::before.
  assert.match(part(css, "qam-tabs"), /_1S76C3gQf4oOTbLdTMVH0m[^{]*:is\(\.gpfocus,:focus-visible\)::before\{background-color:#4B545D/);
});

test("AC9 tour check: more than one crimson marker under a rail icon fails", () => {
  const line = "radial-gradient(circle at calc(50% - 12.5px) calc(100% - 5.5px), rgb(224, 49, 74) 1.5px, transparent 1.6px)";
  assert.equal(checks.markerCount([{ backgroundImage: line }, { content: '""', backgroundImage: line }, { content: "none" }]), 2);
  assert.equal(checks.markerCount([{ backgroundImage: "none", backgroundColor: "rgb(75, 84, 93)" }, { content: '""', backgroundImage: line }, { content: "none" }]), 1);
  assert.equal(checks.markerCount([{}, { content: '""', backgroundColor: "rgb(224, 49, 74)" }, { content: '""', backgroundColor: "rgb(224, 49, 74)" }]), 2);
  assert.equal(checks.markerCount([{}, { content: '""', backgroundColor: "rgb(224, 49, 74)", display: "none" }]), 0);
});

// Steam's Notifications tab, shaped like the 3.4.22 tour's capture: Core's rows carry the toast's own 44 px emblem
// ([data-core-toast-logo], an inline SVG) in the template.
function notifDoc(entries) {
  const rows = entries.map(([title, logo]) => `<div class="Focusable"><div class="_STC">${logo ? '<div class="_LG"><span data-core-toast-logo="core"><svg></svg></span></div>' : ""}<div class="_TI">${title}</div></div></div>`).join("");
  return new JSDOM(`<body><div class="_QM"><div class="_COL"><div class="_QT">Notifications</div><div class="list">${rows}</div></div></div></body>`).window.document;
}
const SEL = { row: "._STC", newIndicator: "._NI", title: "._TI", qamTitle: "._QT", content: "._COL", menu: "._QM" };

test("AB5: a Core row that already shows the toast's emblem gets no second Core mark; one without still gets the tile", () => {
  const doc = notifDoc([["Core", true], ["Core · updates", false]]);
  notif.syncQamNotifications(doc, SEL, notif.notifWords("en"), 0);
  const [first, second] = [...doc.querySelectorAll("[data-core-notif]")];
  assert.equal(first.querySelectorAll("[data-core-notif-icon]").length, 0, "the toast's emblem is the row's one mark");
  assert.equal(second.querySelectorAll('[data-core-notif-icon="core"]').length, 1, "a row with no art keeps Core's tile");
  assert.equal(notif.TOAST_LOGO_ATTRIBUTE, "data-core-toast-logo");
  assert.match(source("decky.ts"), /"data-core-toast-logo": "core"/, "Core's toast logo carries the attribute the reader looks for");
  // The tour check: two marks in one Core row fail.
  const twice = new JSDOM('<body><div data-core-notif-kind="core"><span data-core-notif-icon="core"></span><span data-core-toast-logo="core"></span></div></body>').window.document;
  for (const node of twice.querySelectorAll("*")) node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 20, bottom: 20, width: 20, height: 20 });
  assert.equal(checks.checkNotifEmblems(twice)[0].ok, false);
  twice.querySelector("[data-core-notif-icon]").remove();
  assert.equal(checks.checkNotifEmblems(twice)[0].ok, true);
});

test("AB10: the title row at id strength (3.5.3: Clear all gone, notifUntouched replaces notifClearRow)", () => {
  const css = styles.buildCoreUiCssSource({ toasttemplates: { StandardTemplate: "_ST", NewIndicator: "_NI", Timestamp: "_TS" } }, {}).css;
  const rules = part(css, "notifications").replaceAll(styles.CORE_UI_BOOST, "<b>");
  assert.match(rules, /:has\(> \[data-core-notif-pill\]\)<b><b>[^{]*\{[^}]*flex-wrap:nowrap !important/);
  assert.doesNotMatch(rules, /data-core-notif-clear/);
  assert.match(rules, /font-size:20px !important/);
  assert.equal(checks.notifClearVerdict, undefined, "the Clear all check is gone");
  const shown = (doc) => { for (const node of doc.querySelectorAll("*")) node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 400, width: 300, height: 400 }); return doc; };
  const clean = shown(new JSDOM('<body><div class="title">Notifications</div><div class="tab_Notifications"><div>entry</div></div></body>').window.document);
  assert.deepEqual(checks.checkNotifUntouched(clean).map(r => r.ok), [true]);
  const wrapped = shown(new JSDOM('<body><div class="title">Notifications<div data-core-notif-clear="header">Clear all</div></div><div class="tab_Notifications"></div></body>').window.document);
  assert.equal(checks.checkNotifUntouched(wrapped)[0].ok, false);
  assert.match(checks.checkNotifUntouched(wrapped)[0].why, /data-core-notif-clear/);
});

test("AC12: the title line keeps only the alert and Jarvis (and the update count); Settings and Power are gone", () => {
  assert.deepEqual(plain(ac12.quickHeaderIcons({ jarvis: true, updates: 0, alerts: 1 })), ["jarvis", "alerts"]);
  assert.deepEqual(plain(ac12.quickHeaderIcons({ jarvis: false, updates: 2, alerts: 0 })), ["updates"]);
  assert.deepEqual(plain(ac12.quickHeaderIcons({ jarvis: false, updates: 0, alerts: 0 })), []);
  const center = source("ControlCenter.tsx");
  const panel = center.slice(center.indexOf("function QuickPanel("), center.indexOf("function QuickHeaderRow("));
  assert.doesNotMatch(panel, /data-core-quick-icon="(settings|power)"/);
  assert.match(panel, /data-core-quick-icon="jarvis"/);
  assert.match(panel, /data-core-quick-icon="alerts"/);
  // The tour check.
  const doc = new JSDOM('<body><div data-core-quick-layout="x23"></div><div data-core-qam-title-buttons="core"><button data-core-quick-icon="power"></button></div></body>').window.document;
  for (const node of doc.querySelectorAll("*")) node.getBoundingClientRect = () => ({ left: 0, top: 0, right: 30, bottom: 30, width: 30, height: 30 });
  assert.equal(checks.checkQuickHeader(doc)[0].ok, false);
  doc.querySelector('[data-core-quick-icon="power"]').setAttribute("data-core-quick-icon", "jarvis");
  assert.equal(checks.checkQuickHeader(doc)[0].ok, true);
});

test("AC12: TV brightness on the main view (OLED light or backlight), written coalesced; it fits the screen", () => {
  assert.equal(ac12.tvBrightnessLevel({ oledLight: 80, backlight: null }), 80);
  assert.equal(ac12.tvBrightnessLevel({ oledLight: null, backlight: 61.4 }), 61);
  assert.equal(ac12.tvBrightnessLevel({ oledLight: null, backlight: null }), null);
  assert.equal(ac12.tvBrightnessLevel(null), null);
  assert.ok(quick.QUICK_ROWS.includes("brightness"));
  assert.deepEqual(plain(quick.quickRows({ updates: false, jarvis: false, toggles: false, overlay: false, perGame: false, tv: false })).includes("brightness"), false, "only with the TV paired");
  const tallest = quick.quickRows({ updates: true, jarvis: true, toggles: true, overlay: true, perGame: true, display: true, tv: true });
  for (const [height, scale] of [[1080, quick.TV_SCALE], [2160, 2 * quick.TV_SCALE]]) assert.ok(quick.fitsOnScreen(tallest, height, scale), `${height}`);
  const center = source("ControlCenter.tsx");
  assert.match(center, /call<\[string, number\], unknown>\("core_tv_picture_set", "oledLight", level\)/);
  // 3.4.27 (AV11): the one "Brightness" slider (the TV's while paired: tests/core3427-qam.test.mjs).
  assert.match(center, /data-core-quick-toggle="brightness"/);
  assert.match(center, /label=\{sliderWords\.brightness\}/);
  // The agent picks the key the TV takes (MarkIII.Tests TvTests: oledLight, else backlight).
  const tv = readFileSync(join(here, "..", "..", "GamingModeAgent", "GamingMode.Services", "TvControl.cs"), "utf8");
  // 3.4.26 (AN10): each route tries the read key, then the other (TvControl.cs WriteBrightnessAsync).
  assert.match(tv, /foreach \(bool writeOled in new\[\] \{ firstKey, !firstKey \}\)/);
  assert.match(tv, /SetOledLightMessage\(id, wanted, writeOled\)/);
  assert.match(tv, /_brightnessIsOled/);
});

test("AC12: \"Per-game set...\" is \"Game profile\" in all twelve languages", () => {
  assert.equal(ac12.qamAc12Copy("en").gameProfile, "Game profile");
  assert.equal(ac12.qamAc12Languages.length, 12);
  for (const language of ac12.qamAc12Languages) for (const key of ["tvBrightness", "gameProfile"]) assert.ok(ac12.qamAc12Copy(language)[key], `${language}.${key}`);
  assert.equal(ac12.qamAc12Copy("ua").gameProfile, ac12.qamAc12Copy("uk").gameProfile);
  assert.match(source("ControlCenter.tsx"), /row\("per-game", <TbAdjustments \/>, ac12\.gameProfile,/);
});

test("AC12: the slider knob centred on its track (rule and tour check)", () => {
  const maps = { slider: { SliderControl: "_SC", SliderTrack: "_ST", SliderHandle: "_SH", SliderHandleContainer: "_SHC" } };
  const css = part(styles.buildCoreUiCssSource(maps, {}).css, "quick-slider-3423");
  assert.match(css, /\.ph-quick-slider:not\(#core-ac12\) \._SC[^{]*\{position:relative !important;height:16px/);
  assert.match(css, /\._ST[^{]*\{position:absolute !important;left:0 !important;right:0 !important;width:auto !important;top:6px !important;bottom:auto !important;height:4px/);
  assert.match(css, /\._SHC[^{]*\{top:0 !important;bottom:0 !important;height:auto !important;margin-top:0 !important;margin-bottom:0 !important;display:flex !important;align-items:center/);
  assert.match(css, /\._SH[^C][^{]*\{top:auto !important;bottom:auto !important/);
  assert.deepEqual(plain(styles.AC12_SLIDER), { bandPx: 16, trackPx: 4, knobPx: 15 });
  // The photo: the knob ~4 px above the track fails; within 2 px passes.
  assert.equal(checks.sliderKnobVerdict({ top: 10, bottom: 14 }, { top: 2.5, bottom: 17.5 - 4 }).ok, false);
  assert.equal(checks.sliderKnobVerdict({ top: 10, bottom: 14 }, { top: 4.5, bottom: 19.5 }).ok, true);
});

test("AC12: a focused quick tile is the grey plate with the line, never white (rule and tour check)", () => {
  const center = source("ControlCenter.tsx");
  assert.match(center, /\.DialogButton:not\(#core-ac12\):not\(#core-ac12-tile\):not\(#core-ac12-focus\)\.ph-quick-tile\.on:is\(\.gpfocus,:focus-visible\)\{\$\{coreFocus\("under", \{ important: true \}\)\};\$\{X23_LINE\(26, 3, 4\)\}/);
  assert.equal(checks.isWhiteFill("rgb(255, 255, 255)"), true);
  assert.equal(checks.isWhiteFill("rgba(240, 244, 248, 0.9)"), true);
  assert.equal(checks.isWhiteFill("rgb(75, 84, 93)"), false);
  assert.equal(checks.isWhiteFill("rgba(255, 255, 255, 0.06)"), false);
});

test("tour checks: titles cut, two lit tabs and large slabs in a Quick Access page", () => {
  assert.equal(checks.cutBox({ scrollWidth: 140, clientWidth: 90, overflowX: "hidden", textOverflow: "ellipsis" }), true);
  assert.equal(checks.cutBox({ scrollWidth: 90, clientWidth: 90, overflowX: "hidden" }), false);
  assert.equal(checks.cutBox({ scrollWidth: 140, clientWidth: 90, overflowX: "visible", textOverflow: "clip" }), false);
  assert.equal(checks.slabVerdict({ width: 280, height: 200, alpha: 0.9, dark: false }, 300), true);
  assert.equal(checks.slabVerdict({ width: 280, height: 200, alpha: 0.9, dark: true }, 300), false, "the panel's black is no slab");
  assert.equal(checks.slabVerdict({ width: 120, height: 200, alpha: 0.9, dark: false }, 300), false);
  // Wired into every capture.
  const pages = source("coreUiChecks.ts");
  assert.match(pages, /\.\.\.checks3423\(doc, dom\),/);
  assert.match(source("coreUiSnapshot.ts"), /qamTab: resolveTemplate\(maps, "\{quickaccess\.Tab\}", true\)/);
});
