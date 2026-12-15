// Eternal Core 3.5.7 (Mark V milestone 3): the HDR palette (docs/eternal/CORE-UI.md "HDR palette (3.5.7)"): the maths,
// the sheet transform, which documents are lifted, the agent's state and the setting, the live runtime, the words, the
// injected-CSS rules, and the UI Tour's colour probes. Regexes that read a source file never use a bare "\n": CI checks
// out with CRLF (sources are normalised below anyway).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const source = file => readFileSync(join(root, "src", file), "utf8").replace(/\r\n/g, "\n");
const m = loadTs("core3507Hdr.ts", {}, new Map());
const rgbOf = hex => [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16));
// What a lifted surface shows: every channel k times brighter in linear light (clipped at white).
const lift = (rgb, k) => rgb.map(c => Math.round(m.srgbEncode(Math.min(1, m.srgbDecode(c / 255) * k)) * 255));

test("the maths: the sRGB curve round-trips and the scale comes from the SDR white level", () => {
  for (let c = 0; c <= 255; c++) assert.equal(Math.round(m.srgbEncode(m.srgbDecode(c / 255)) * 255), c);
  assert.equal(m.HDR_REFERENCE_WHITE_NITS, 203);
  assert.ok(Math.abs(m.hdrScale(80) - 80 / 203) < 1e-9, "slider 0: 80 / 203");
  assert.ok(Math.abs(m.hdrScale(120) - 120 / 203) < 1e-9);
  assert.equal(m.hdrScale(203), 1, "SDR white at the reference: nothing is lifted, nothing darkened");
  assert.equal(m.hdrScale(480), 1, "never brighter");
  assert.equal(m.hdrScale(null), 80 / 203, "no level from Windows: the 80-nit reference");
  assert.equal(m.hdrScale(10), m.HDR_MIN_SCALE, "bounded below");
  assert.equal(m.predictedLift(80), 2.54);
  assert.equal(m.scaleChannel(0, 0.3), 0, "black stays black");
  assert.equal(m.scaleChannel(200, 1), 200, "scale 1 changes nothing");
});

test("Core's crimson, whites, silver and the focus plate land on their SDR values after the lift", () => {
  for (const white of [80, 100, 150, 180]) {
    const s = m.hdrScale(white), k = 1 / s;
    for (const hex of ["#E0314A", "#FFFFFF", "#E6EAEE", "#D6DCE4", "#4B545D", "#1A1D21", "#9AA4AE", "#EA5A68"]) {
      const shown = lift(rgbOf(m.hdrHex(hex, s)), k);
      const want = rgbOf(hex);
      assert.ok(shown.every((c, i) => Math.abs(c - want[i]) <= 3), `${hex} at ${white} nits shows ${shown} (want ${want})`);
    }
  }
  // Slider 0 (80 nits): the crimson Core draws on a lifted page.
  const dark = rgbOf(m.hdrHex("#E0314A", m.hdrScale(80)));
  assert.ok(dark[0] < 160 && dark[0] > 130, `crimson's red at 80 nits ${dark}`);
  assert.equal(m.hdrHex("#fff", 1), "#FFFFFF");
  assert.equal(m.hdrHex("#E0314A80", 0.5).slice(7), "80", "alpha unchanged");
  assert.equal(m.hdrHex("#XYZ", 0.5), "#XYZ", "not a colour: untouched");
});

test("the sheet: every colour in a declaration through the scale, selectors and the rest byte for byte", () => {
  const css = `#core-ui-orb,.a:hover>.b{color:#E0314A;background:rgba(255,255,255,0.08);border-color:white}` +
    `@media (dynamic-range:high){.c:not(#abc){box-shadow:0 0 0 1px rgb(75 84 93 / 50%) inset;--core-x:#4B545D!important}}` +
    `.d{background-image:url("data:image/svg+xml,%3Csvg fill='%23E0314A'%3E");content:"a{b}";white-space:nowrap;color:#000}`;
  const s = m.hdrScale(80);
  const out = m.hdrCss(css, s);
  assert.equal(m.hdrCss(css, 1), css, "scale 1: the SDR sheet itself");
  assert.ok(out.startsWith("#core-ui-orb,.a:hover>.b{"), "an #id selector is not a colour");
  assert.match(out, /\.c:not\(#abc\)\{/, "an #id inside a selector stays");
  const crimson = m.hdrHex("#E0314A", s);
  assert.ok(out.includes(`color:${crimson};`), out);
  assert.ok(out.includes(`border-color:${m.hdrHex("#FFFFFF", s)}`), "the keyword white");
  assert.ok(out.includes(`rgba(${m.hdrRgb([255, 255, 255], s).join(",")},0.08)`), "rgba keeps its alpha");
  assert.ok(out.includes(`rgba(${m.hdrRgb([75, 84, 93], s).join(",")},50%)`), "space syntax with an alpha");
  assert.ok(out.includes(`--core-x:${m.hdrHex("#4B545D", s)}!important`), "custom properties and !important");
  assert.ok(out.includes(`%23${crimson.slice(1)}`), "an encoded data URI's fill");
  assert.ok(out.includes("white-space:nowrap"), "white-space is a property, not a colour");
  assert.ok(out.includes('content:"a{b}"') && out.includes("color:#000000"), "quoted braces do not end the block");
  assert.ok(out.includes("@media (dynamic-range:high){"), "at-rule preludes stay");
  assert.equal(m.hdrSheetText(css, s), m.hdrSheetText(css, s), "memoised");
  assert.equal(m.hdrSheetText(css, 1), css);
});

test("which documents are lifted: the overlay over a game and Steam's own game page; Core's pages and ROMs are not", () => {
  const L = (title, running, route) => m.hdrSurfaceLifted({ title, running, route });
  assert.equal(L("SP Overlay: 123", true, "/library/home"), true, "the overlay over a game (BB1)");
  assert.equal(L("QuickAccess_uid2", true, "/library/home"), true);
  assert.equal(L("MainMenu_uid2", true, "/library/home"), true);
  assert.equal(L("QuickAccess_uid2", false, "/library/home"), false, "Quick Access over Home is Core's");
  assert.equal(L("Steam Big Picture Mode", false, "/routes/library/app/570"), true, "Steam's game page (AW2)");
  assert.equal(L("Steam Big Picture Mode", false, "/library/app/570/achievements"), true, "and the pages under it");
  assert.equal(L("QuickAccess_uid2", false, "/library/app/570"), true, "Quick Access over Steam's game page");
  assert.equal(L("Steam Big Picture Mode", false, "/library/app/3221225472"), false, "a ROM (a shortcut) is The Collector's page");
  assert.equal(L("Steam Big Picture Mode", false, "/library/home"), false, "Core's Home");
  assert.equal(L("Steam Big Picture Mode", false, "/library"), false, "Core's Library");
  assert.equal(L("Steam Big Picture Mode", false, "/library/app/570x"), false);
});

test("the agent's state and the setting decide the scale; HDR off restores the SDR sheet exactly", () => {
  assert.equal(m.parseHdrDisplay(null), null);
  assert.equal(m.parseHdrDisplay({ ok: false, result: "unread" }), null);
  const on = m.parseHdrDisplay({ ok: true, supported: true, on: true, sdrWhiteLevel: 1000, sdrWhiteNits: 80, sdrBrightness: 0, revision: 3 });
  assert.deepEqual(on, { on: true, supported: true, sdrWhiteNits: 80, sdrBrightness: 0, revision: 3 });
  const off = m.parseHdrDisplay({ ok: true, supported: true, on: false, sdrWhiteNits: null, sdrBrightness: null, revision: 4 });
  assert.equal(off.sdrWhiteNits, null);
  assert.equal(m.hdrChoice("off"), "off");
  assert.equal(m.hdrChoice("bright"), "auto", "Auto is the default");
  assert.equal(m.activeScale("auto", on), 80 / 203);
  assert.equal(m.activeScale("off", on), 1, "Off: the SDR palette");
  assert.equal(m.activeScale("auto", off), 1, "HDR off: the SDR palette");
  assert.equal(m.activeScale("auto", null), 1, "no agent: the SDR palette");
  const css = ".a{color:#E0314A}";
  let state = on, choice = "auto";
  const host = { [m.HDR_HUB_KEY]: { state: () => state, choice: () => choice, subscribe: () => () => {} } };
  const steamPage = { title: "Steam Big Picture Mode", running: false, route: "/library/app/570" };
  assert.notEqual(m.hdrSheetFor(css, steamPage, host), css);
  assert.equal(m.hdrSheetFor(css, { ...steamPage, route: "/library/home" }, host), css, "Home keeps the SDR sheet");
  const signatureOn = m.hdrSignature(host);
  state = off;
  assert.equal(m.hdrSheetFor(css, steamPage, host), css, "HDR off: the very same string");
  assert.notEqual(m.hdrSignature(host), signatureOn, "the pass notices the change");
  state = on; choice = "off";
  assert.equal(m.hdrSheetFor(css, steamPage, host), css);
  assert.equal(m.hdrSheetFor(css, steamPage, {}), css, "no hub: the SDR sheet");
  assert.equal(m.hdrColourFor("#E0314A", steamPage, {}), "#E0314A");
});

test("the runtime follows the agent's long poll and the setting, and publishes the hub", async () => {
  const reads = [];
  let answers = [{ ok: true, supported: true, on: true, sdrWhiteNits: 80, sdrBrightness: 0, revision: 1 }, null,
    { ok: true, supported: true, on: false, sdrWhiteNits: null, sdrBrightness: null, revision: 2 }];
  const store = new Map();
  globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  const rt = loadTs("core3507HdrRuntime.ts", { "./api": { readHdrDisplay: async (since, wait) => { reads.push([since, wait]); return answers.shift() ?? null; } } }, new Map());
  const timers = [];
  const stop = rt.installHdrPalette({ later: (run, ms) => { timers.push({ run, ms }); return timers.length; }, cancel: () => {} });
  await new Promise(resolve => setImmediate(resolve));
  const hub = m.hdrHub(globalThis);
  assert.ok(hub, "the hub is published");
  assert.equal(hub.state().on, true);
  assert.deepEqual(reads[0], [-1, rt.HDR_POLL_WAIT_MS], "the first read answers at once");
  let changes = 0;
  const unsubscribe = hub.subscribe(() => changes++);
  timers.shift().run(); await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(reads[1], [1, rt.HDR_POLL_WAIT_MS], "then it waits on the revision it has");
  assert.equal(timers.at(-1).ms, rt.HDR_RETRY_MS[0], "a failed read backs off");
  timers.shift().run(); await new Promise(resolve => setImmediate(resolve));
  assert.equal(hub.state().on, false);
  assert.equal(changes, 1, "HDR off notified once");
  rt.hdrPalette.setChoice("off");
  assert.equal(store.get(m.HDR_PALETTE_SETTING_KEY), "off");
  assert.equal(hub.choice(), "off");
  assert.equal(changes, 2);
  rt.hdrPalette.setChoice("auto");
  unsubscribe();
  stop();
  assert.equal(m.hdrHub(globalThis), undefined, "the hub goes with the stop");
  delete globalThis.localStorage;
});

test("Core UI wiring: the sheet per document, the signature, the live re-write", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /import \{ hdrHub, hdrSheetFor, hdrSignature \} from "\.\/core3507Hdr";/);
  assert.match(ui, /const docCss = hdrSheetFor\(current\.css, \{ title: String\(read\(\(\) => doc\.title\) \?\? ""\), running: hdrRunning, route: String\(read\(\(\) => deps\.route\?\.\(\)\) \?\? ""\) \}\);/);
  assert.match(ui, /if \(writtenCss\.get\(style\) !== docCss\) \{ if \(style\.textContent !== docCss\) style\.textContent = docCss; writtenCss\.set\(style, docCss\); \}/);
  assert.match(ui, /parts\.push\(`g\$\{running \? 1 : 0\}`, hdrSignature\(\)\);/);
  assert.match(ui, /hdrHub\(\)\?\.subscribe\(/);
  assert.match(source("index.tsx"), /deferHook\("HDR palette", \(\) => installHdrPalette\(/);
  assert.match(source("api.ts"), /\/core\/display\/hdr\?since=/);
});

test("Settings > Core > Display: HDR palette, Auto / Off, in Core's 12 languages", () => {
  assert.deepEqual(m.HDR_PALETTE_CHOICES, ["auto", "off"]);
  assert.equal(m.hdrLanguages.length, 12);
  assert.deepEqual(m.hdrLanguages.sort(), ["de", "en", "es", "fr", "hi", "it", "ja", "ko", "pt", "ru", "uk", "zh"]);
  for (const language of m.hdrLanguages) {
    const words = m.hdrWords(language);
    for (const key of ["title", "hint", "auto", "off", "on", "offState", "white"]) assert.ok(words[key] && words[key].trim().length > 0, `${language}.${key}`);
    assert.ok(words.white.includes("{nits}"), `${language}: the white line names the nits`);
    assert.ok(!/playhub|decky|css loader/i.test(Object.values(words).join(" ")), `${language}: no plumbing`);
  }
  assert.equal(m.hdrWords("pt-BR").title, "Paleta HDR");
  assert.equal(m.hdrWords("xx").title, "HDR palette");
  assert.equal(m.hdrStatusLine("en", { on: true, sdrWhiteNits: 240, supported: true, sdrBrightness: 40, revision: 1 }), "Windows HDR is on · SDR white 240 nits");
  assert.equal(m.hdrStatusLine("en", { on: false, sdrWhiteNits: null, supported: true, sdrBrightness: null, revision: 1 }), "Windows HDR is off");
  assert.equal(m.hdrStatusLine("en", null), "");
  const cc = source("ControlCenter.tsx");
  assert.match(cc, /\{view === "page" && <PerformanceExtras locale=\{locale\} \/>\}\s*\{\/\* 3\.5\.7[^}]*\*\/\}\s*\{view === "page" && <HdrPaletteSetting locale=\{locale\} \/>\}/, "on the Display page under the overlay");
  assert.match(source("Core3507HdrUi.tsx"), /hdrPalette\.setChoice\(value\)/);
});

test("injected-CSS and wording rules hold in the 3.5.7 sources", () => {
  for (const file of ["core3507Hdr.ts", "core3507HdrRuntime.ts", "Core3507HdrUi.tsx"]) {
    const text = source(file);
    assert.ok(!text.includes(":has("), `${file}: no :has()`);
    assert.ok(!text.includes("[class*="), `${file}: no [class*=]`);
    assert.ok(!/\bgold\b/i.test(text), `${file}: the banned word`);
    assert.ok(!/#1a9fff|#1999ff|#67c1f5|rgb\(26,\s*159,\s*255\)/i.test(text), `${file}: no Steam blue`);
    assert.ok(!/\.\_[0-9A-Za-z-]{8,}/.test(text), `${file}: no raw hashed class`);
  }
});

test("the UI Tour: Play's band in physical pixels, the in-game swatch page, the probe in the snapshot", () => {
  const r = m.physicalRect("steam-play", { left: 100, top: 500, width: 126, height: 42 }, { dpr: 2, screenX: 0, screenY: 0 }, m.PLAY_BAND);
  assert.deepEqual(r, { id: "steam-play", x: Math.round((100 + 126 * 0.15) * 2), y: Math.round((500 + 42 * 0.12) * 2), w: Math.round(126 * 0.7 * 2), h: Math.round(42 * 0.16 * 2) });
  const snapshot = JSON.stringify({ checks: { game: { rom: true, play: { left: 10, top: 20, width: 126, height: 42 } } } });
  assert.equal(m.playProbe(snapshot, { dpr: 1, screenX: 0, screenY: 0 }).id, "rom-play");
  assert.equal(m.playProbe(JSON.stringify({ checks: {} }), { dpr: 1, screenX: 0, screenY: 0 }), undefined);
  assert.equal(m.physicalRect("x", { left: 1, top: 1, width: 0, height: 4 }, { dpr: 1, screenX: 0, screenY: 0 }), undefined);
  assert.equal(m.probeQuery([{ id: "steam-play", x: 1, y: 2, w: 3, h: 4 }, { id: "Bad", x: 1, y: 1, w: 1, h: 1 }]), "steam-play:1,2,3,4");
  const state = m.hdrTourState("auto", { on: true, supported: true, sdrWhiteNits: 80, sdrBrightness: 0, revision: 1 }, true);
  assert.deepEqual(state, { on: true, sdrWhiteNits: 80, sdrBrightness: 0, choice: "auto", scale: 0.3941, predictedLift: 2.54, lifted: true });
  const tour = source("coreUiTour.ts");
  assert.match(tour, /colourProbe\?: \(key: string, snapshot: string\) => object \| undefined;/);
  assert.match(tour, /parsed\.hdrProbe = probe;/);
  assert.match(tour, /await page\(INGAME_HDR_KEY, "In game: Core's crimson over the game \(HDR check\)"/);
  assert.match(tour, /finally \{ safe\(\(\) => game\.crimsonSwatch!\.hide\(\), undefined\); \}/, "the swatch never stays on screen");
  const panel = source("CoreUiTourPanel.tsx");
  assert.match(panel, /call<any\[\], any>\("ui_tour_finish", run, wasCancelled, safeLoadCost\(\), tourHdrState\(\)\)/, "the HDR state goes into index.json");
  assert.match(panel, /crimsonSwatch: \{ show: \(\) => showSwatch\(control\.docs\(\) \?\? \[\]\), hide: \(\) => hideSwatch\(\) \}/);
});

test("the in-game swatch is drawn in the overlay's Steam menu window with the palette's crimson, and removed", async () => {
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>");
  const doc = dom.window.document;
  doc.title = "MainMenu_uid2";
  dom.window.devicePixelRatio = 2;
  dom.window.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 72, top: 900, width: 48, height: 48, right: 120, bottom: 948 });
  const rt = loadTs("core3507HdrRuntime.ts", { "./api": { readHdrDisplay: async () => null } }, new Map());
  assert.equal(rt.showSwatch([]), false, "no overlay window: nothing drawn");
  assert.equal(rt.showSwatch([doc]), true);
  const el = doc.getElementById(m.SWATCH_ID);
  assert.ok(el, "drawn");
  assert.match(el.style.cssText, /position: fixed/);
  const probe = rt.tourColourProbe("{}", () => [doc], () => "/library/home");
  assert.equal(probe.rects[0].id, "swatch");
  assert.equal(probe.drawn, "#E0314A", "without HDR the swatch is Core's crimson itself");
  rt.hideSwatch();
  assert.equal(doc.getElementById(m.SWATCH_ID), null, "removed");
  assert.equal(rt.tourColourProbe("{}", () => [doc], () => "/library/home"), undefined, "nothing to measure on a page without Play");
});
