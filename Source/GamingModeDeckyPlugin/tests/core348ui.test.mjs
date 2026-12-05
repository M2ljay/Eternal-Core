import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.8, the UI half (docs/eternal/QUEUE-3.4.8.md and design-3.4.8-gemini-spec.md): pure helpers loaded
// on their own, wiring and styles checked by their shape.
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const repo = file => readFileSync(new URL(`../../../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// Screensaver: the date line copies the top bar's date only, never Core's weather glued onto it ("December 552").
test("screensaver date text leaves the weather out of the date line", () => {
  const stubs = { "./decky": { DFL: {} }, "./controlBackend": { call: async () => ({}) },
    "./coreScreensaverDefault": { applyStarfieldDefault() {}, createScreensaverControl: () => ({}) },
    "./coreSaverCards": { saverModeSetting: {}, saverCards: () => [], readCardSources: () => ({}) },
    "./coreLookLocale": { coreLookCopy: () => ({}) }, "./coreBoot": { previewBoot() {} } };
  const { screensaverDateText } = loadTs("circlesScreensaver.ts", stubs);
  const text = value => ({ nodeType: 3, textContent: value });
  const span = (cls, value, kids = []) => ({ nodeType: 1, className: cls, textContent: value + kids.map(k => k.textContent).join(""), childNodes: kids });
  // main.py's badge: divider, date, weather (icon + temp + H/L).
  const date = span("core-clock-date", "sat, dec 5");
  const weather = span("core-clock-weather", "", [span("core-clock-temp", "52°"), span("core-clock-hl", "H 55 L 40")]);
  const badge = { childNodes: [span("core-clock-divider", ""), date, weather],
    get textContent() { return this.childNodes.map(n => n.textContent).join(""); },
    querySelector: selector => selector === ".core-clock-date" ? date : null };
  assert.match(badge.textContent, /52°/);
  assert.equal(screensaverDateText(badge), "Sat, Dec 5");
  // An older badge with the date as its own text, and a stray weather child.
  const legacy = { childNodes: [text(" december 5 "), span("x", "52°")], querySelector: () => null };
  assert.equal(screensaverDateText(legacy), "December 5");
  assert.equal(screensaverDateText(null), undefined);
  assert.doesNotMatch(source("circlesScreensaver.ts"), /date\?\.textContent/);
});

const styles = loadTs("coreUiStyles.ts", {}, new Map());
const part = (css, id) => (css.split("\n").find(line => line.startsWith(`/* ${id} */`)) ?? "").replaceAll(styles.CORE_UI_BOOST, "");
const sheet = maps => styles.buildCoreUiCss(maps, {});

// Item 18 / spec 1 (the lockup) is pinned in coreUiPhase2; item 58: the power menu.
test("58. Power menu: tighter rows and padding, over the live Starfield (its own host, never nested)", () => {
  const built = sheet({ contextmenu: { contextMenuContents: "_CmC", contextMenuItem: "_CmI", BasicContextMenuHeader: "_CmH", ContextMenuSeparator: "_CmS" } });
  const css = part(built.css, "power-menu");
  const S = styles.CORE_POWER_MENU_SPACING;
  assert.ok(S.padPx < 8 && S.rowPx < 48 && S.insetPx < 22, "every spacing below 3.4.7's");
  assert.match(css, new RegExp(`\\{background-color:#000000 !important;[^}]*padding-top:${S.padPx}px !important;padding-bottom:${S.padPx}px`));
  assert.match(css, new RegExp(`_CmI\\._CmI\\{[^}]*min-height:${S.rowPx}px !important;padding:0 ${S.insetPx}px`));
  const host = JSON.parse(JSON.stringify(built.hosts)).find(entry => entry.id === "power-menu");
  assert.equal(host?.alone, true);
});

// Item 59 / spec 2 (rail part): no divider beside the rail; the rounded fill is inset so it never clips.
test("59. Quick Access rail: no divider line, the open and focused tab's rounded fill drawn inside the tab", () => {
  const css = part(sheet({ quickaccess: { Tab: "_T", Tabs: "_Ts", TabsWithFooter: "_Tw", TabList: "_Tl", Selected: "_S" } }).css, "qam-tabs");
  assert.doesNotMatch(css, /inset 1px 0 0/, "Core's 1 px divider is gone");
  assert.match(css, /_Ts\._Ts,[^{]*_Tw\._Tw,[^{]*_Tl\._Tl\{[^}]*box-shadow:none !important;border:0 !important/);
  assert.match(css, /_Ts\._Ts::before,[^{]*\{[^}]*opacity:0/, "no pseudo-element line on the rail");
  assert.match(css, new RegExp(`_T\\._T::before\\{content:"" !important;[^}]*position:absolute !important;inset:${styles.CORE_QAM_TAB_FILL_INSET_PX}px !important;border-radius:var\\(--core-r-control, 9px\\)`));
  assert.match(css, /_T\._T:is\(\.gpfocus,:focus-visible\)\{background-color:transparent/, "the tab's own box never fills");
  const selected = part(sheet({ quickaccess: { Tab: "_T", Tabs: "_Ts", Selected: "_S" } }).css, "qam-tab-selected");
  assert.match(selected, /_T\._T\._S\._S::before[^{]*\{background-color:#1A1D21/);
  assert.match(selected, /_T\._T\._S\._S,[^{]*\{background-color:transparent/);
});

// Items 60 and 32 / spec 3: Jarvis's family mark in the rail and the header; "Full page".
test("60, 32. Jarvis: the family logo in the rail and the panel header; Full page keeps three buttons on one line", () => {
  const jarvis = source("JarvisSection.tsx");
  assert.match(jarvis, /export function JarvisOrbIcon\(\) \{\n  return <CoreEmblem branch="jarvis" variant="alone"/);
  assert.match(jarvis, /export function JarvisMark\(/);
  assert.doesNotMatch(jarvis, /stroke=\{CRIMSON\}/, "no hand-drawn crimson orb");
  assert.match(jarvis, /\.core-jarvis-buttons \.DialogButton,[^}]*white-space:nowrap/);
  assert.match(source("index.tsx"), /<JarvisMark size=\{28\} \/>Jarvis<\/div>/);
  const art = loadTs("coreMarkArt.ts", {}, new Map());
  assert.match(art.FAMILY_EMBLEMS.jarvis.alone, /#39D0FF/i);
  const { jarvisCopy } = loadTs("jarvisReport.ts", {}, new Map());
  assert.equal(jarvisCopy("en").page, "Full page");
  for (const locale of ["it", "es", "fr", "de", "pt", "uk", "zh", "ja", "ko", "hi", "ru"]) assert.ok(jarvisCopy(locale).page.length <= jarvisCopy("en").page.length + 8, locale);
});
