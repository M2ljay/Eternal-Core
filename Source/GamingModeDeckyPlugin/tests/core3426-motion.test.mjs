// Eternal Core 3.4.26 (agent m4/3426-motion; queue AN1, AN6, AN8, AM5, AM7, AE5/AC7 and AQ1): Warp on the compositor, the
// load-in settle of Home and the Power menu, Quick Access > Notifications holding still, the automatic snapshot spread out,
// the avatar's download ring from Core's download source, and the Steam menu opening with a row focused.
// Selectors come from tour 3.4.25 (ui-tour-3.4.25-20261208-230046): 01-home.json (top bar ._1E_SL1bTibeQ3PQRBZoS_- with
// [data-core-ui-chrome], the avatar div.nibodjvvrm86uCfnnAn4g.avatarHolder), 81-power-menu.json (the context menu's
// ancestors div.BasicUIContextMenu, div.ModalOverlayContent.active, div.FullModalOverlay) and the full snapshot
// core-ui-snapshot-20261208-231133.json (MainMenu_uid74: mainmenu.Menu div._23IDiI-F_FxXotrgpY71r8, rows
// div._2w9TpQwxU7vcwaAbf3KGv_, the Home row's dot div._1uLVHdiiCg78BRnhqLxUID). Source regexes normalise CRLF first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const source = (file) => readFileSync(join(here, "..", "src", file), "utf8").replace(/\r\n/g, "\n");
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const launch = loadTs("coreLaunchScreen.ts", {}, cache);
const dl = loadTs("coreDownloadSource3426.ts", {}, cache);
const ring = loadTs("coreAvatarRing.ts", {}, cache);
const motion = loadTs("coreMotion3425.ts", {}, cache);
const m26 = loadTs("coreMotion3426.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const notif = loadTs("coreQamNotifications.ts", {}, cache);
const snap = loadTs("coreUiSnapshot.ts", {}, cache);

// A host with timers the test drives.
function fakeHost(extra = {}) {
  const intervals = [];
  return { intervals, setInterval(fn, ms) { intervals.push({ fn, ms }); return intervals.length; }, clearInterval() {}, setTimeout(fn) { fn(); return 1; }, clearTimeout() {}, ...extra,
    tick() { for (const { fn } of intervals.slice()) fn(); } };
}

// ---- AN8: Warp ----

test("AN8: Warp's sheet animates transforms and opacities only: the line by translate, the sweep by translate, the ring's glow its own layer", () => {
  const css = launch.LAUNCH_CSS;
  assert.doesNotMatch(css, /transition:width/, "the line never changes width");
  assert.doesNotMatch(css, /@keyframes core-ls-sweep\{0%\{left/, "the sweep never moves by left");
  assert.doesNotMatch(css, /@keyframes core-ls-pulse\{[^}]*box-shadow/, "the ring's pulse is no animated shadow");
  assert.match(css, /\.core-ls-fill\{[^}]*transform:translate3d\(-100%,0,0\);transition:transform 600ms/);
  assert.match(css, /\.core-ls-fill-in\{[^}]*transform:translate3d\(100%,0,0\);transition:transform 600ms/);
  assert.match(css, /@keyframes core-ls-sweep\{0%\{transform:translate3d\(-100%,0,0\)\}100%\{transform:translate3d\(294%,0,0\)\}\}/);
  assert.match(css, /\.core-ls-ring::after\{[^}]*animation:core-ls-halo /);
  assert.match(css, /@keyframes core-ls-halo\{0%\{transform:scale\(1\);opacity:\.55\}100%\{transform:scale\(1\.21\);opacity:0\}\}/);
  // Every keyframe in the sheet moves transform or opacity only.
  for (const [, body] of css.matchAll(/@keyframes [\w-]+\{((?:[^{}]*\{[^}]*\})*)\}/g))
    for (const [, decl] of body.matchAll(/\{([^}]*)\}/g))
      for (const prop of decl.split(";").map(d => d.split(":")[0].trim()).filter(Boolean)) assert.ok(["transform", "opacity"].includes(prop), `keyframes animate ${prop}`);
  assert.deepEqual(plain(checks.warpSheetVerdict(css)), [{ id: "warpComposited", ok: true }]);
  assert.equal(checks.warpSheetVerdict("#x .core-ls-fill{transition:width 600ms}")[0].ok, false, "the old line fails the tour check");
});

test("AN8: the line's two transforms: the fill slides in by (1 - p), its contents slide back by the same amount", () => {
  assert.deepEqual(plain(launch.fillTransforms(0)), { fill: "translate3d(-100.0%,0,0)", inner: "translate3d(100.0%,0,0)" });
  assert.deepEqual(plain(launch.fillTransforms(0.6)), { fill: "translate3d(-40.0%,0,0)", inner: "translate3d(40.0%,0,0)" });
  assert.deepEqual(plain(launch.fillTransforms(1)), { fill: "translate3d(0.0%,0,0)", inner: "translate3d(0.0%,0,0)" });
  assert.deepEqual(plain(launch.fillTransforms(7)), plain(launch.fillTransforms(1)));
});

test("AN8: the sky is WARP_LAYERS canvases drawn once before the screen fades in, zooming on the compositor, offset so the first frame is mid-flight", () => {
  const dom = new JSDOM(`<!doctype html><html><head></head><body></body></html>`, { pretendToBeVisual: true });
  const { window } = dom;
  const draws = [];
  window.HTMLCanvasElement.prototype.getContext = function () { const canvas = this; return { clearRect() {}, beginPath() {}, arc() { draws.push(canvas); }, fill() {}, setTransform() {}, fillStyle: "" }; };
  const frames = [];
  window.requestAnimationFrame = fn => { frames.push(fn); return frames.length; };
  Object.defineProperty(window, "innerWidth", { value: 1348 }); Object.defineProperty(window, "innerHeight", { value: 758 }); Object.defineProperty(window, "devicePixelRatio", { value: 2.85 });
  let t = 0;
  const screen = launch.installLaunchScreen({ settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS }), standDown: () => false, copy: () => ({ steps: { starting: "Starting" } }),
    art: () => ({ logo: [], name: "P3R" }), doc: () => window.document, now: () => t, timers: { set: (fn) => ({ fn }), clear() {} }, reduced: () => false });
  screen.start(["2161700"]);
  const root = window.document.getElementById(launch.LAUNCH_ROOT_ID);
  const layers = [...root.querySelectorAll(".core-ls-layer")];
  assert.equal(layers.length, launch.WARP_LAYERS);
  assert.equal(root.classList.contains("core-ls-in"), false, "not shown yet: the layers are drawn first");
  assert.equal(new Set(draws).size, launch.WARP_LAYERS, "every layer drawn before the first frame");
  assert.equal(layers[0].width, Math.round(1348 * launch.WARP_LAYER_MAX_DPR), "backed at most at WARP_LAYER_MAX_DPR");
  const drawn = draws.length;
  for (const fn of frames.splice(0)) fn(0);
  assert.equal(root.classList.contains("core-ls-in"), true);
  for (let i = 0; i < 5; i++) for (const fn of frames.splice(0)) fn(16 * i);
  assert.equal(draws.length, drawn, "no frame draws");
  const css = launch.LAUNCH_CSS;
  assert.match(css, /\.core-ls-layer:nth-child\(2\)\{animation-delay:-3000ms\}/);
  assert.match(css, /\.core-ls-layer:nth-child\(3\)\{animation-delay:-6000ms\}/);
  assert.match(css, /\.core-ls-layer\{[^}]*will-change:transform,opacity/);
  assert.equal(root.querySelectorAll(".core-ls-wstreak").length, launch.WARP_WHITE_STREAKS);
  assert.deepEqual(plain(checks.warpSheetVerdict(css, layers.length)), [{ id: "warpComposited", ok: true }, { id: "warpLayers", ok: true }]);
  // The step text comes in two frames later, with no forced style read.
  assert.doesNotMatch(source("coreLaunchScreen.ts"), /void \(next as any\)\.offsetWidth/);
});

// ---- AE5 / AC7: the download source and the avatar ring ----

// Steam's overview as this client sends it (the shape quickSettings/downloadPowerController.ts reads): a progress list.
const overview = (done, total, extra = {}) => ({ remote_client_id: "0", paused: false, update_appid: 2161700, update_state: "Downloading", update_is_shader: false,
  update_network_bytes_per_second: 1e7, update_disc_bytes_per_second: 1e7, progress: [{ bytes_in_progress: done, bytes_total: total }], ...extra });

test("AC7 (why the ring never showed): this client's overview carries its progress as a list of parts; the ring now reads it", () => {
  assert.equal(ring.downloadProgress(overview(25, 100)), 25);
  assert.deepEqual(plain(ring.downloadRingState(overview(25, 100, { paused: true }))), { percent: 25, paused: true });
  assert.equal(ring.downloadProgress({ ...overview(0, 0), update_state: "None" }), undefined, "nothing downloads");
  assert.match(source("coreAvatarRing.ts"), /Array\.isArray\(overview\.progress\)/);
});

test("AE5/AC7: the combined Steam + ROM value drives the source (window.__coreDownloadProgress), else Steam", () => {
  assert.equal(dl.COMBINED_DOWNLOAD_KEY, "__coreDownloadProgress");
  assert.deepEqual(plain(dl.combinedDownload({ active: true, fraction: 0.425 })), { active: true, percent: 42 });
  assert.deepEqual(plain(dl.combinedDownload({ active: true, fraction: 1 })), { active: true, percent: 99 }, "still running reads 99");
  assert.equal(dl.combinedDownload({ fraction: 0.4 }), undefined, "malformed: fall back to Steam");
  assert.deepEqual(plain(dl.readDownloadState({ active: true, fraction: 0.5 }, overview(10, 100))), { source: "combined", percent: 50, paused: false });
  assert.deepEqual(plain(dl.readDownloadState({ active: false }, overview(10, 100))), { source: "none", paused: false }, "the combined value wins even when idle");
  assert.deepEqual(plain(dl.readDownloadState(undefined, overview(10, 100))), { source: "steam", percent: 10, paused: false, app: 2161700 });
  assert.deepEqual(plain(dl.readDownloadState(undefined, overview(10, 100, { remote_client_id: "77" }))), { source: "none", paused: false }, "another PC's download is not this one");
});

test("AE5: justCompleted changing fires one completion; a stale one on the first read does not", () => {
  const now = 1_000_000;
  const host = fakeHost({ __coreDownloadProgress: { active: false, fraction: 0, justCompleted: now - 60_000 } });
  const source = dl.createDownloadSource(host, () => now);
  const events = [];
  source.subscribe(event => events.push(event));
  host.tick();
  assert.equal(events.filter(e => e.kind === "complete").length, 0, "an old completion is history");
  host.__coreDownloadProgress = { active: true, fraction: 0.3 };
  host.tick();
  assert.deepEqual(plain(source.state()), { source: "combined", percent: 30, paused: false });
  host.__coreDownloadProgress = { active: false, fraction: 1, justCompleted: now };
  host.tick(); host.tick();
  assert.equal(events.filter(e => e.kind === "complete").length, 1, "once per new timestamp");
  assert.equal(source.state().source, "none");
});

test("AE5/AC7 Steam fallback: the store's overview is read when no event came; a download at 95 % or more that stops completes", () => {
  const store = { m_DownloadOverview: overview(50, 100) };
  const host = fakeHost({ downloadsStore: store });
  const source = dl.createDownloadSource(host);
  const events = [];
  source.subscribe(event => events.push(event));
  assert.deepEqual(plain(source.state()), { source: "steam", percent: 50, paused: false, app: 2161700 }, "a download already running when Core loaded");
  store.m_DownloadOverview = overview(97, 100); host.tick();
  store.m_DownloadOverview = { ...overview(100, 100), update_state: "None" }; host.tick();
  assert.equal(events.filter(e => e.kind === "complete" && e.source === "steam").length, 1);
  // The event path: a registered overview listener, local overviews only.
  let listener;
  const host2 = fakeHost({ SteamClient: { Downloads: { RegisterForDownloadOverview: fn => { listener = fn; return { unregister() {} }; } } } });
  const source2 = dl.createDownloadSource(host2);
  listener(overview(20, 100, { remote_client_id: "9" }));
  assert.equal(source2.state().source, "none");
  listener(overview(20, 100));
  assert.equal(source2.state().percent, 20);
  assert.equal(source2.report().registered, true);
  assert.ok(source2.report().firstKeys.includes("progress"));
});

// The top bar as tour 3.4.25 captured it (01-home.json, top-bar surface).
function topBar() {
  const dom = new JSDOM(`<!doctype html><html data-core-ui><head></head><body><div class="_1E_SL1bTibeQ3PQRBZoS_- GamepadMode Panel Focusable" data-core-ui-chrome>`
    + `<div class="_2HnVd7wV6yVaTiXfrBe3gq _8sPcK-HDVUh0QbFshamLa Panel Focusable"><div class="_2HXdbihGflFicz2hg8UNEV online"><div>`
    + `<div class="nibodjvvrm86uCfnnAn4g avatarHolder no-drag FillArea online _7-G5YTu1gVYJpidvNYOwX"><img class="_3h-QRJGxnVOIExtHD1R0f2 avatar"></div></div></div></div></div></body></html>`);
  return dom.window;
}
function fakeSource() {
  let state = { source: "none", paused: false };
  const listeners = new Set();
  return { state: () => state, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    set(next) { state = next; for (const fn of listeners) fn({ kind: "state", state: next }); }, complete(source) { for (const fn of listeners) fn({ kind: "complete", source }); } };
}

test("AC7: the avatar ring follows a fake download source: arc with progress while anything downloads, gone after; Steam's indicator stays hidden", () => {
  const window = topBar();
  const source = fakeSource();
  const host = { setInterval: () => 1, clearInterval() {}, setTimeout: (fn) => { fn(); return 1; }, clearTimeout() {}, appStore: undefined };
  const stop = ring.installAvatarRing(host, () => [window.document], () => false, undefined, source);
  const html = window.document.documentElement;
  assert.equal(html.hasAttribute("data-core-dl"), false);
  source.set({ source: "combined", percent: 42, paused: false });
  assert.equal(html.getAttribute("data-core-dl"), "1");
  const arc = window.document.querySelector(".avatarHolder [data-core-avatar-arc] circle");
  assert.ok(arc, "the arc is in the top bar's avatar (div.nibodjvvrm86uCfnnAn4g.avatarHolder)");
  assert.equal(arc.getAttribute("stroke-dasharray"), "42 100");
  source.set({ source: "steam", percent: 60, paused: true, app: 2161700 });
  assert.equal(html.getAttribute("data-core-dl-paused"), "1");
  source.set({ source: "none", paused: false });
  assert.equal(html.hasAttribute("data-core-dl"), false);
  assert.equal(window.document.querySelector("[data-core-avatar-arc]"), null);
  stop();
  // The sheet's rule for Steam's own indicator, and the arc's display rule, are keyed on the marks the ring writes.
  assert.match(source_("coreUiStyles.ts"), /\$\{ROOT\} \[data-core-header-download\]\{\$\{imp\(\{ display: "none" \}\)\}\}/);
  assert.deepEqual(plain(checks.downloadRingVerdict({ combinedActive: true, marked: false, avatar: true }))[0].ok, false);
  assert.deepEqual(plain(checks.downloadRingVerdict({ combinedActive: true, marked: true, avatar: true })), [{ id: "downloadRing", ok: true }]);
  assert.deepEqual(plain(checks.downloadRingVerdict({ combinedActive: false, marked: false, avatar: true })), []);
});
const source_ = source;

test("AE5: a completion from the source plays the flash and the ripple on the avatar (300 ms crimson to white, one 650 ms ripple)", () => {
  const window = topBar();
  const runs = [];
  window.Element.prototype.animate = function (frames, options) { const run = { frames, options, onfinish: null, oncancel: null }; runs.push(run); return run; };
  window.Element.prototype.getBoundingClientRect = () => ({ left: 1296, top: 4, width: 32, height: 32, right: 1328, bottom: 36 });
  motion.installCoreMotion3425(window.document, {});
  const source = fakeSource();
  const stop = motion.installMotion3425Events({ host: { setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {} }, mainDoc: () => window.document, listening: () => false, downloads: source });
  source.complete("combined");
  assert.equal(window.document.querySelectorAll(".core-motion-ring").length, 1);
  assert.deepEqual(runs.map(r => r.options.duration), [300, 300, 650]);
  stop();
  assert.match(source_("index.tsx"), /downloads: downloads\.source \}\);/, "index.tsx hands the shared source to the motion events");
  assert.match(source_("index.tsx"), /installAvatarRing\(window, [^\n]*, undefined, downloads\.source\)/);
});

// ---- AN1: Home ----

test("AN1: Home's first art and title are in the first render and never fade in on load; only a change crossfades", () => {
  const home = source("coreHomeScreen.tsx");
  assert.match(home, /React\.useState<Array<\{ id: number; sources: string\[\] \}>>\(\(\) => \[\{ id: 1, sources \}\]\)/);
  assert.match(home, /React\.useState<Array<\{ id: number; title: string; still\?: boolean \}>>\(\(\) => \[\{ id: 1, title, still: true \}\]\)/);
  assert.match(home, /\.core-screen-hero img\.core-art-wait\{opacity:0\}/);
  assert.doesNotMatch(home, /const rect = image\.getBoundingClientRect\(\)/, "no layout read to decide the softening");
  // The crossfade rule, pure.
  const decide = (layers, i) => (layers.length > 1 && i === layers.length - 1 && layers[layers.length - 2].sources.length > 0);
  const cases = [[[{ sources: ["a"] }], 0], [[{ sources: [] }, { sources: ["a"] }], 1], [[{ sources: ["a"] }, { sources: ["b"] }], 1]];
  assert.deepEqual(cases.map(([layers, i]) => decide(layers, i)), [false, false, true]);
  assert.match(home, /export function heroCrossfades\(prior: Array<\{ sources: string\[\] \}>, index: number, all: number\): boolean \{\n  return index === all - 1 && prior\.length > 1 && prior\[prior\.length - 2\]\?\.sources\.length > 0;/);
  assert.deepEqual(plain(checks.homeSettledVerdict({ fading: 0, titleIn: 0, waiting: 0 })), [{ id: "homeSettled", ok: true }]);
  assert.equal(checks.homeSettledVerdict({ fading: 1, titleIn: 0, waiting: 0 })[0].ok, false);
});

// ---- AN6: the Power menu ----

// The context menu's place as 81-power-menu.json captured it (the surface's ancestors, nearest last here).
function powerMenu(open = true) {
  const dom = new JSDOM(`<!doctype html><html data-core-ui${open ? " data-core-power-open=\"1\"" : ""}><head></head><body><div class="_3LYP1SIxyoky-yW9Ug_1fq"><div class="_34EufgHrrmvt164EDrO1LB GamepadMode FullModalOverlay">`
    + `<div class="ModalOverlayContent ModalOverlayBackground"></div><div class="ModalOverlayContent active"><div data-react-nav-root><div class="_3A5ujtARm6atH4phJ5i1i6 Panel Focusable">`
    + `<div class="BasicUIContextMenu uWT-cMCXkxiyxcSs9UA-0"><div class="_3ctisZH6WXgLVlYQqADdfR Panel Focusable"><div class="oZw50c4oJ6-r0HP8UWv25 Panel Focusable">`
    + `<div class="core-power-list" data-core-power-list="starfield"><div class="_34o03-8cUc3fQX1u650c0L contextMenuItem Panel Focusable gpfocus" id="row"></div></div>`
    + `</div></div></div></div></div></div></div></div></body></html>`);
  return dom.window.document;
}

test("AN6: while Core's power list is mounted the overlay and the menu's layers neither animate nor transform; Core's rows keep their focus transitions", () => {
  const css = m26.POWER_SETTLE_CSS;
  assert.doesNotMatch(css, /:has\(/);
  const [motionRule, transformRule] = css.split("\n").map(rule => rule.slice(0, rule.indexOf("{")));
  const doc = powerMenu(true);
  const still = new Set(doc.querySelectorAll(motionRule));
  for (const cls of [".FullModalOverlay", ".ModalOverlayContent.active", ".ModalOverlayBackground", ".BasicUIContextMenu", "._3A5ujtARm6atH4phJ5i1i6", "._3ctisZH6WXgLVlYQqADdfR", ".oZw50c4oJ6-r0HP8UWv25"])
    assert.ok(still.has(doc.querySelector(cls)), `${cls} is held still`);
  assert.equal(still.has(doc.getElementById("row")), false, "a row in Core's list keeps its transitions");
  assert.equal(still.has(doc.querySelector(".core-power-list")), false);
  const flat = new Set(doc.querySelectorAll(transformRule));
  assert.ok(flat.has(doc.querySelector(".BasicUIContextMenu")) && flat.has(doc.querySelector("._3ctisZH6WXgLVlYQqADdfR")));
  assert.equal(powerMenu(false).querySelectorAll(motionRule).length, 0, "nothing applies with the menu closed");
  assert.equal(m26.POWER_OPEN_ATTRIBUTE, loadTs("powerMenuPatch.ts", { "./decky": { DFL: {}, SP_REACT: { createElement: () => ({}) } } }, new Map()).POWER_OPEN_ATTRIBUTE ?? "data-core-power-open");
  // 3.4.27 (AV1): through the list's one stable ref, which also watches the first focus move.
  assert.match(source("powerMenuPatch.ts"), /"data-core-power-list": "starfield", ref: attachList \}/, "the list marks <html> in React's commit");
  assert.match(source("powerMenuPatch.ts"), /const attachList = hooks\.useCallback \? hooks\.useCallback\(\(node: any\) => \{\n    markPowerOpen\(node\);/);
  assert.ok(motion.MOTION_CSS.includes(m26.POWER_SETTLE_CSS), "rides in Core's motion sheet");
});

// ---- AM5: Quick Access > Notifications ----

test("AM5: the list holding the entries is marked and nothing in it animates (Steam's other rows and wrappers included)", () => {
  const dom = new JSDOM(`<!doctype html><html data-core-ui><head></head><body><div id="menu"><div class="_34nl5vUoFCDYYnmHNL7axB">Notifications</div><div id="list">`
    + `<div class="Panel Focusable"><div class="_2yhmcyeUOyM8lt__Skbk9O">Core</div></div><div class="_1VRx9qVxigUC4qeM0NWNMR _2macs5lWMPN5NfDpGE3Iyh" id="summary"></div>`
    + `<div class="Panel Focusable"><div class="_2yhmcyeUOyM8lt__Skbk9O">Steam</div></div></div></div></body></html>`);
  const doc = dom.window.document;
  const words = notif.notifWords("en");
  notif.syncQamNotifications(doc, { row: "._2yhmcyeUOyM8lt__Skbk9O", menu: "#menu", qamTitle: "._34nl5vUoFCDYYnmHNL7axB" }, words, 0);
  assert.equal(doc.getElementById("list").hasAttribute(m26.NOTIF_LIST_ATTRIBUTE), true);
  assert.equal(notif.NOTIF_LIST_ATTRIBUTE, m26.NOTIF_LIST_ATTRIBUTE);
  const selector = m26.NOTIF_STILL_CSS.slice(0, m26.NOTIF_STILL_CSS.indexOf("{")).split(",").filter(s => !s.includes("::")).join(",");
  const still = new Set(doc.querySelectorAll(selector));
  assert.ok(still.has(doc.getElementById("summary")), "the unmarked summary row (the kind that kept animating) is held");
  assert.ok(still.has(doc.querySelector("._2yhmcyeUOyM8lt__Skbk9O")));
  assert.match(m26.NOTIF_STILL_CSS, /\{animation:none!important\}$/, "animations only: focus transitions stay");
  assert.ok(motion.MOTION_CSS.includes(m26.NOTIF_STILL_CSS));
});

// ---- AM7: the automatic snapshot ----

test("AM7: the automatic snapshot does nothing inside Core UI's tick and gives the thread back after every surface", async () => {
  let now = 0;
  const writes = [];
  let yields = 0;
  const el = (cls, rect) => ({ tagName: "DIV", className: cls, classList: { contains: c => cls.split(" ").includes(c) }, getBoundingClientRect: () => ({ left: rect[0], top: rect[1], width: rect[2], height: rect[3], right: rect[0] + rect[2], bottom: rect[1] + rect[3] }),
    getAttribute: () => null, hasAttribute: () => false, attributes: [], children: [], querySelectorAll: () => [], closest: () => null, parentElement: null });
  const tabs = el("_TpRow", [0, 0, 1920, 60]);
  const doc = { title: "Steam Big Picture Mode", defaultView: { innerWidth: 1920, innerHeight: 1080, getComputedStyle: () => ({ getPropertyValue: () => "" }) }, querySelectorAll: sel => (sel.includes("_TpRow") ? [tabs] : []), querySelector: () => null,
    documentElement: { getAttribute: () => null, hasAttribute: () => false }, getElementsByTagName: () => [] };
  const probe = snap.createSnapshotProbe({ now: () => now, version: "", styleId: "x", main: () => doc, sheet: () => ({ maps: { tabbedpage: { TabRow: "_TpRow" } }, ruleTargets: {} }),
    yieldTask: () => { yields++; return Promise.resolve(); }, write: async json => { writes.push(json); return { ok: true }; } });
  probe.tick([doc]);
  now = 5000; probe.tick([doc]);
  assert.equal(writes.length, 0, "nothing written inside the tick");
  assert.equal(yields, 1, "it starts by handing the thread back");
  for (let i = 0; i < 20; i++) await Promise.resolve();
  assert.equal(writes.length, 1);
  assert.ok(yields >= 2, "and again before it is assembled");
  assert.match(source("coreUiSnapshot.ts"), /if \(typeof host\?\.requestIdleCallback === "function"\) \{ host\.requestIdleCallback\(\(\) => resolve\(\), \{ timeout: SNAPSHOT_IDLE_TIMEOUT_MS \}\)/);
});

// ---- AQ1: the Steam menu ----

// MainMenu_uid74 as the full snapshot captured it (the menu closed there; open here: no row focused).
function steamMenu({ focused = false, activeOn = "Media" } = {}) {
  const rows = ["Home", "Library", "Media", "Downloads"].map(name => `<div class="_1BbM8Qq8OL5N8gL4PYH397"><div class="_2w9TpQwxU7vcwaAbf3KGv_ Panel Focusable${focused && name === "Library" ? " gpfocus" : ""}" tabindex="0" data-name="${name}">`
    + `${name === activeOn ? `<div class="_1uLVHdiiCg78BRnhqLxUID"></div>` : ""}<div class="_3x-ZK1MiNB1Uvo7Aa6qEBs">${name}</div></div></div>`).join("");
  const dom = new JSDOM(`<!doctype html><html data-core-ui data-core-side-open="menu"><head></head><body><div class="BasicUI _3vzvOyI0h9mIihOEtO6wZ2" data-react-nav-root>`
    + `<div class="_23IDiI-F_FxXotrgpY71r8 Panel Focusable" data-core-ui-host="1"><canvas data-core-ui-stars="menu"></canvas>${rows}</div></div></body></html>`);
  return dom.window.document;
}
const MENU_SEL = { menu: "._23IDiI-F_FxXotrgpY71r8", item: "._2w9TpQwxU7vcwaAbf3KGv_", active: "._1uLVHdiiCg78BRnhqLxUID" };

test("AQ1: opened with no row focused, the Steam menu focuses the current page's row (the one holding Steam's dot), else the first; never moves a focus", () => {
  const doc = steamMenu();
  assert.equal(m26.menuRowToFocus(doc, MENU_SEL).getAttribute("data-name"), "Media");
  assert.equal(m26.focusMenuRow([doc], MENU_SEL), 1);
  assert.equal(doc.activeElement.getAttribute("data-name"), "Media");
  assert.equal(m26.menuRowToFocus(steamMenu({ activeOn: "" }), MENU_SEL).getAttribute("data-name"), "Home");
  assert.equal(m26.menuRowToFocus(steamMenu({ focused: true }), MENU_SEL), undefined, "a focused row stays");
  assert.deepEqual([...m26.MENU_FOCUS_DELAYS_MS], [120, 400]);
  assert.match(source("coreUi.ts"), /if \(now === "menu"\) \{[\s\S]{0,900}focusMenuRow\(all, sel\)/);
});

test("AQ1: the Steam menu is an opaque, isolated layer, promoted only while open; the tour checks a focused row and no shift behind it", () => {
  const styles = loadTs("coreUiStyles.ts", {}, new Map());
  const css = styles.menuBacking3426Css("._23IDiI-F_FxXotrgpY71r8");
  assert.doesNotMatch(css, /:has\(/);
  assert.match(css, /\._23IDiI-F_FxXotrgpY71r8:not\(\[data-core-wide\]\)\{background-color:#000000 !important;isolation:isolate !important;backface-visibility:hidden !important\}/);
  assert.match(css, /:is\(\.gpfocuswithin\),html\[data-core-ui\] \._23IDiI-F_FxXotrgpY71r8:not\(\[data-core-wide\]\):is\(html\[data-core-side-open="menu"\] \*\)\{will-change:transform !important\}/);
  assert.equal(styles.menuBacking3426Css(""), "");
  // Tour checks.
  assert.deepEqual(plain(checks.checkMenuFocus3426(steamMenu())), [], "a menu with no box (closed, or not laid out) is not checked");
  const open = steamMenu();
  open.defaultView.Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 40, width: 240, height: 679, right: 240, bottom: 719 });
  assert.equal(checks.checkMenuFocus3426(open)[0].ok, false);
  const focused = steamMenu({ focused: true });
  focused.defaultView.Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 40, width: 240, height: 679, right: 240, bottom: 719 });
  assert.equal(checks.checkMenuFocus3426(focused)[0].ok, true);
  assert.deepEqual(plain(checks.shiftVerdict([{ at: 9000, value: 0.002, where: "" }], 10000)), [{ id: "menuNoShift", ok: true }]);
  const shifted = checks.shiftVerdict([{ at: 9000, value: 0.05, where: "div._3T1iFy2maYycwqgFuzERyf" }, { at: 1000, value: 0.5, where: "old" }], 10000)[0];
  assert.equal(shifted.ok, false); assert.equal(shifted.where, "div._3T1iFy2maYycwqgFuzERyf");
});

// ---- Wiring ----

test("tour checks: checks3426Motion is one line in pageChecks; its names equal the modules'", () => {
  const src = source("coreUiChecks.ts");
  assert.equal((src.match(/\.\.\.checks3426Motion\(doc\),/g) ?? []).length, 1);
  assert.equal(checks.MOTION_3426.launch, launch.LAUNCH_ROOT_ID);
  assert.equal(checks.MOTION_3426.powerOpen, m26.POWER_OPEN_ATTRIBUTE);
  assert.equal(checks.MOTION_3426.notifList, m26.NOTIF_LIST_ATTRIBUTE);
  assert.equal(checks.MOTION_3426.combined, dl.COMBINED_DOWNLOAD_KEY);
  assert.equal(checks.MOTION_3426.layers, launch.WARP_LAYERS);
  assert.doesNotMatch(m26.MOTION_3426_CSS, /:has\(/);
  // The sleep sequence is not touched by this pass.
  assert.doesNotMatch(source("coreMotion3426.ts") + source("coreDownloadSource3426.ts"), /coreSleepPlayer|To Be Continued/);
});
