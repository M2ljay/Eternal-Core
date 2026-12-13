// Eternal Core 3.4.25 (agent m4/3425-motion; queue AE1-AE7, Gemini's motion polish approved by Vonn): Core's motion pass
// (src/coreMotion3425.ts). Selectors come from the 3.4.24 tour (ui-tour-3.4.24-20261208-041503): the Library's tab row
// ._19z_50-qWZWxcgXfWNtSWb (tabbedpage.TabRow) inside ._ZBBhezbBR4VJYysmVhF3_ (library.GamepadLibrary), its tabs
// ._3eEbSktrstBdLk0dVpnKVI (tabbedpage.Tab) with data-core-tab / data-core-tone, the open one ._3Gp1bACHx__POxmy6Gd3kG
// (tabbedpage.Selected), the label ._1nq0ibcuVEbRv0z_wk9pIQ (tabbedpage.TabTitle), the host's starfield
// canvas[data-core-ui-stars="home"][data-core-ui-live] and the top bar's .avatarHolder (json/09-library.json, 01-home.json).
// Source regexes normalise CRLF first (CI checks out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(join(here, "..", path), "utf8").replace(/\r\n/g, "\n");
const source = (file) => read(join("src", file));
const plain = (value) => JSON.parse(JSON.stringify(value));
const cache = new Map();
const motion = loadTs("coreMotion3425.ts", {}, cache);
const launch = loadTs("coreLaunchScreen.ts", {}, cache);
const checks = loadTs("coreUiChecks.ts", {}, cache);
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

// The Library's tab row as the 3.4.24 tour captured it (json/09-library.json, library-tabs and home surfaces).
const DOM = { tabRow: "._19z_50-qWZWxcgXfWNtSWb", tab: "._3eEbSktrstBdLk0dVpnKVI", tabSelected: "._3Gp1bACHx__POxmy6Gd3kG", tabTitle: "._1nq0ibcuVEbRv0z_wk9pIQ", library: ".ZBBhezbBR4VJYysmVhF3_" };
const TABS = [["all-games", "", 160, 117], ["installed", "", 293, 113], ["vr", "", 423, 61], ["playstation", "playstation", 500, 131], ["completed", "", 1066, 122]];
function library({ reduced = false, open = 0 } = {}) {
  const tabs = TABS.map(([key, tone, x, w], i) => `<div class="_3eEbSktrstBdLk0dVpnKVI${i === open ? " _3Gp1bACHx__POxmy6Gd3kG" : ""} Panel Focusable" data-core-tab="${key}"${tone ? ` data-core-tone="${tone}"` : ""} data-x="${x}" data-w="${w}"><span class="_1nq0ibcuVEbRv0z_wk9pIQ">${key}</span></div>`).join("");
  const dom = new JSDOM(`<!doctype html><html data-core-ui><head></head><body><div class="_3LYP1SIxyoky-yW9Ug_1fq" data-core-ui-host="1"><canvas data-core-ui-stars="home" data-core-ui-live="1"></canvas>`
    + `<div class="ZBBhezbBR4VJYysmVhF3_"><div class="_2JobstxtZVYF3078DblN2M"><div class="_19z_50-qWZWxcgXfWNtSWb"><div class="_1CJeU7emnRNSJ8Xk3Leavm Panel Focusable">${tabs}</div></div></div></div></div>`
    + `<div data-core-ui-header><div class="avatarHolder"></div></div></body></html>`, { pretendToBeVisual: true });
  const { window } = dom;
  const calls = [];
  window.Element.prototype.animate = function (frames, options) { const run = { frames, options, el: this, cancel() { this.cancelled = true; }, onfinish: null, oncancel: null }; calls.push(run); return run; };
  window.Element.prototype.getBoundingClientRect = function () {
    const host = this.closest("[data-x]") ?? this;
    const x = Number(host.getAttribute?.("data-x") ?? 1296), w = Number(host.getAttribute?.("data-w") ?? 32);
    return this.classList.contains("avatarHolder") ? { left: 1296, top: 4, width: 32, height: 32, bottom: 36, right: 1328 } : { left: x - 3, top: 61, width: w + 6, height: 32, bottom: 93, right: x + w + 3 };
  };
  window.matchMedia = () => ({ matches: reduced });
  return { window, doc: window.document, calls };
}
const press = (doc, button) => { const event = new doc.defaultView.Event("vgp_onbuttondown", { bubbles: true }); event.detail = { button }; doc.dispatchEvent(event); };
const openTab = (doc, index) => doc.querySelectorAll(DOM.tab).forEach((tab, i) => tab.classList.toggle("_3Gp1bACHx__POxmy6Gd3kG", i === index));

// ---- The sheet ----

test("the motion sheet: its own id, no :has(), every item's rule, injected once", () => {
  const css = motion.MOTION_CSS;
  assert.equal(motion.MOTION_SHEET_ID, "core-motion-3425");
  assert.doesNotMatch(css, /:has\(/);
  assert.doesNotMatch(source("coreMotion3425.ts"), /:has\(/, "not even in a comment (core3424-perf scans every source)");
  assert.match(css, /\.core-motion-glide\{position:fixed;[^}]*width:28px;height:3px;/);
  assert.match(css, /\[data-core-glide\]:not\(#core-motion-3425-none\)::after,\[data-core-glide\]:not\(#core-motion-3425-none\)>\*::after\{opacity:0!important\}/, "the landing tab's own line waits");
  assert.match(css, /#core-launch-screen\.core-ls-vr \.core-ls-streak\{background:#B44CFF\}/);
  assert.match(css, /#core-launch-screen\.core-ls-vr \.core-ls-streak:nth-of-type\(even\)\{background:#D46BFF\}/);
  assert.match(css, /border:2px solid #5B1FA8/);
  assert.match(css, /rgba\(180,76,255,0\.08\) 0 1px/, "the visor grid");
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\{#core-launch-screen\.core-ls-vr \.core-ls-ring\{animation:/, "VR Warp's motion only without reduced motion");
  assert.match(css, /\.core-jarvis-orb\[data-core-amp\]::after\{[^}]*width:440px;height:440px;[^}]*#39D0FF/, "the cyan tint reaches 220 px");
  assert.match(css, /\.core-jarvis-orb\[data-core-amp\] \.core-jarvis-orb-bar\{animation:none!important;transform:scaleY\(/);
  // Only transform and opacity are animated.
  for (const frames of css.match(/@keyframes [^{]+\{(?:[^{}]*\{[^}]*\})+\}/g) ?? []) assert.doesNotMatch(frames.replace(/@keyframes [^{]+/, ""), /(?:^|[{;])(?!transform|opacity)[a-z-]+:/, frames);
  const { doc } = library();
  motion.ensureMotionSheet(doc); motion.ensureMotionSheet(doc);
  assert.equal(doc.querySelectorAll("#core-motion-3425").length, 1);
});

// ---- AE4 / AE6 ----

test("AE4: the marker's numbers: 28 x 3, 160 ms, cubic-bezier(0.22,1,0.36,1), 42 px held ~85 ms mid-flight", () => {
  assert.equal(motion.GLIDE.ms, 160);
  assert.equal(motion.GLIDE.ease, "cubic-bezier(0.22, 1, 0.36, 1)");
  assert.equal(motion.GLIDE.restPx, 28); assert.equal(motion.GLIDE.heightPx, 3); assert.equal(motion.GLIDE.stretchPx, 42);
  const frames = plain(motion.glideFrames({ x: 100, y: 80 }, { x: 300, y: 80 }));
  assert.equal(frames.move[0].transform, "translate3d(100px, 80px, 0)");
  assert.equal(frames.move[1].transform, "translate3d(300px, 80px, 0)");
  assert.deepEqual(frames.stretch.map(f => f.transform), ["scaleX(1)", "scaleX(1.5)", "scaleX(1.5)", "scaleX(1)"]);
  assert.equal(Math.round((frames.stretch[2].offset - frames.stretch[1].offset) * 160), 85);
  // The line's place from a label rect (centred, 4 px up from the label's bottom, as libraryTabCss draws it).
  assert.deepEqual(plain(motion.markerSpot({ left: 157, top: 61, width: 123, height: 32, bottom: 93 })), { x: 157 + 61.5 - 14, y: 93 - 4 - 3 });
  assert.equal(motion.markerSpot({ left: 0, top: 0, width: 0, height: 0 }), undefined);
});

test("AE4 + AE6: R1 on the Library glides the line and drifts the stars, with the brand bloom", async () => {
  const { doc, calls } = library();
  const stop = motion.installCoreMotion3425(doc, DOM);
  press(doc, 6);
  openTab(doc, 3);
  await tick();
  const ghost = doc.querySelector(".core-motion-glide");
  assert.ok(ghost, "the gliding line");
  const move = calls.find(run => run.el === ghost);
  assert.equal(move.options.duration, 160);
  assert.equal(move.frames[0].transform, `translate3d(${157 + 61.5 - 14}px, 86px, 0)`, "from ALL GAMES' line");
  assert.equal(move.frames[1].transform, `translate3d(${497 + 68.5 - 14}px, 86px, 0)`, "to PLAYSTATION's line");
  const target = doc.querySelectorAll(DOM.tab)[3];
  assert.ok(target.hasAttribute("data-core-glide"), "PLAYSTATION's own line waits for the glide");
  move.onfinish();
  assert.ok(!target.hasAttribute("data-core-glide"), "and shows when it lands");
  const drift = calls.find(run => run.el.tagName === "CANVAS");
  assert.equal(drift.options.duration, 900);
  assert.equal(drift.frames[1].transform, "translate3d(-28px, 0, 0)", "a move right drifts the stars left (parallax)");
  const bloom = calls.find(run => run.el.classList?.contains("core-motion-bloom"));
  assert.equal(bloom.options.duration, 320);
  assert.equal(bloom.el.style.getPropertyValue("--core-bloom"), "#3E8BFF", "PlayStation's brand colour");
  assert.equal(bloom.el.previousElementSibling.tagName, "CANVAS", "behind the page, beside the stars");
  stop();
  assert.equal(doc.getElementById("core-motion-3425"), null, "the sheet leaves with Core UI");
});

test("AE6: Completed blooms gold and VR purple; a move left drifts right", () => {
  const tab = (key, tone = "") => ({ getAttribute: name => (name === "data-core-tab" ? key : name === "data-core-tone" ? tone || null : null) });
  assert.equal(motion.bloomColour(tab("completed")), "#F5C451");
  assert.equal(motion.bloomColour(tab("vr")), "#B44CFF");
  assert.equal(motion.bloomColour(tab("nintendo", "nintendo")), "#E60012");
  assert.equal(motion.bloomColour(tab("all-games")), "#E0314A", "Core crimson for a tab without a brand");
  assert.equal(plain(motion.driftFrames(-1))[1].transform, "translate3d(28px, 0, 0)");
});

test("X12: no glide on a tab change without the user's press, under reduced motion, or outside the Library for the drift", async () => {
  {
    const { doc, calls } = library();
    motion.installCoreMotion3425(doc, DOM);
    openTab(doc, 2);
    await tick();
    assert.equal(calls.length, 0, "a load or the tour switching tabs: nothing moves");
  }
  {
    const { doc, calls } = library({ reduced: true });
    motion.installCoreMotion3425(doc, DOM);
    press(doc, 6); openTab(doc, 1); await tick();
    assert.equal(calls.length, 0, "reduced motion");
  }
  {
    const { doc, calls } = library();
    motion.installCoreMotion3425(doc, { ...DOM, library: ".not-the-library" });
    press(doc, 6); openTab(doc, 1); await tick();
    assert.equal(calls.filter(run => run.el.tagName === "CANVAS").length, 0, "the drift is the Library's only");
    assert.equal(calls.filter(run => run.el.classList?.contains("core-motion-glide")).length, 1, "the glide is every row's");
  }
});

test("AE4 perf: a press in the grid reads no geometry; only a press on the row or L1 / R1 does", () => {
  const { doc } = library();
  let reads = 0;
  const real = doc.defaultView.Element.prototype.getBoundingClientRect;
  doc.defaultView.Element.prototype.getBoundingClientRect = function () { reads++; return real.call(this); };
  motion.installCoreMotion3425(doc, DOM);
  press(doc, 13);
  assert.equal(reads, 0, "a D-pad press with the focus in the grid");
  doc.querySelectorAll(DOM.tab)[1].classList.add("gpfocus");
  press(doc, 13);
  assert.equal(reads, TABS.length, "a press on the row: one rect per label");
  const src = source("coreMotion3425.ts");
  assert.doesNotMatch(src, /requestAnimationFrame\([^)]*getBoundingClientRect/);
  assert.match(src, /attributeFilter: \["class", "aria-selected"\]/, "the row's own attributes only");
});

// ---- AE1 ----

test("AE1: the wake bloom plays on Steam's resume, over a still starfield, and leaves", async () => {
  const { doc, calls, window } = library();
  window.HTMLCanvasElement.prototype.getContext = () => null;
  assert.equal(motion.playWakeBloom(doc), true);
  const veil = doc.getElementById("core-wake-bloom");
  assert.ok(veil && veil.querySelector("canvas") && veil.querySelector(".core-wake-spark"));
  const run = calls.find(r => r.el === veil);
  assert.equal(run.options.duration, 1200);
  run.onfinish();
  assert.equal(doc.getElementById("core-wake-bloom"), null);
  doc.documentElement.setAttribute("data-core-game-running", "");
  assert.equal(motion.playWakeBloom(doc), false, "not over a game");
  // The event: Steam's resume registration, only in a document Core UI styles.
  let resume;
  const host = { SteamClient: { System: { RegisterForOnResumeFromSuspend: fn => { resume = fn; return { unregister() {} }; } } }, setInterval: () => 1, clearInterval() {}, setTimeout, clearTimeout };
  const { doc: main } = library();
  main.defaultView.HTMLCanvasElement.prototype.getContext = () => null;
  const stopRow = motion.installCoreMotion3425(main, DOM);
  const stop = motion.installMotion3425Events({ host, mainDoc: () => main, listening: () => false });
  resume();
  await new Promise(r => setTimeout(r, 120));
  assert.ok(main.getElementById("core-wake-bloom"), "two frames after the resume");
  stop(); stopRow();
  assert.doesNotMatch(source("coreSleepPlayer.ts"), /coreMotion3425|core-wake-bloom/, "the sleep sequence is untouched");
});

// ---- AE5 ----

test("AE5: a download that completes flashes the avatar ring and sends one ripple", () => {
  const near = { percent: 99, app: 570 };
  assert.equal(motion.downloadCompleted(near, { update_appid: 570, update_state: "None" }), true);
  assert.equal(motion.downloadCompleted(near, undefined), true);
  assert.equal(motion.downloadCompleted(near, { update_appid: 570, paused: true }), false, "a pause is no completion");
  assert.equal(motion.downloadCompleted({ percent: 40, app: 570 }, undefined), false, "cancelled mid-way");
  assert.equal(motion.downloadCompleted(undefined, undefined), false);
  assert.equal(motion.downloadCompleted(near, { update_appid: 730, update_bytes_downloaded: 1, update_bytes_to_download: 100 }), true, "the next in the queue started");
  const frames = plain(motion.ringFrames());
  assert.deepEqual(frames.ripple, [{ transform: "scale(1)", opacity: 0.95 }, { transform: "scale(2.4)", opacity: 0 }]);
  const { doc, calls } = library();
  assert.equal(motion.playDownloadFlash(doc), true);
  const box = doc.querySelector(".core-motion-ring");
  assert.equal(box.style.left, "1296px"); assert.equal(box.style.width, "32px");
  const ripple = calls.find(run => run.el.classList.contains("core-ring-ripple"));
  assert.equal(ripple.options.duration, 650);
  assert.equal(calls.find(run => run.el.classList.contains("core-ring-white")).options.duration, 300);
  ripple.onfinish();
  assert.equal(doc.querySelector(".core-motion-ring"), null);
});

// ---- AE7 ----

test("AE7: Jarvis's level drives the orb while he listens and clears after", async () => {
  assert.equal(motion.ampFromLevel(0), 0);
  assert.equal(motion.ampFromLevel(1), 1);
  assert.ok(motion.ampFromLevel(0.04) > 0.4 && motion.ampFromLevel(0.04) < 0.6);
  assert.ok(motion.smoothAmp(0, 1) > motion.smoothAmp(1, 0) - 0.5, "quick up");
  const { doc } = library();
  doc.body.insertAdjacentHTML("beforeend", `<span class="core-jarvis-orb" data-listening="true"><span class="core-jarvis-orb-bar"></span></span>`);
  const stopRow = motion.installCoreMotion3425(doc, DOM);
  let listening = true, checkFn;
  const host = { setInterval: fn => { checkFn = fn; return 1; }, clearInterval() {}, setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout };
  const stop = motion.installMotion3425Events({ host, mainDoc: () => doc, listening: () => listening, listenState: async () => ({ recording: true, level: 0.09 }) });
  checkFn();
  await tick(); await tick();
  const orb = doc.querySelector(".core-jarvis-orb");
  assert.ok(orb.hasAttribute("data-core-amp"));
  assert.ok(Number(orb.style.getPropertyValue("--core-amp")) > 0.3);
  listening = false; checkFn();
  assert.ok(!orb.hasAttribute("data-core-amp"), "back to rest");
  stop(); stopRow();
  // The agent answers the level with the listen state; an older agent without it leaves the bars' own loop.
  const host3 = read("../GamingModeAgent/GamingMode.Services/MarkIIIHost.Jarvis.cs");
  assert.match(host3, /float level = recording \? JarvisIndicator\.LastLevel : 0f;\n\s+return Results\.Json\(new \{ recording, ended, level \}\);/);
  assert.match(read("../GamingModeAgent/GamingMode.Services/Jarvis.Windows.cs"), /internal static float LastLevel \{ get \{ lock \(Levels\)/);
  assert.match(source("index.tsx"), /listenState: \(\) => controlCall<\[\], any>\("core_jarvis_listen_state"\)(?:, downloads: downloads\.source)? \}\);/);
});

// ---- AE3 ----

test("AE3: Gold Nova for a 100 % or a Mastery; ordinary achievements stay crimson", async () => {
  const ach = { kind: "achievement", title: "The End", body: "Finish", appid: 570 };
  motion.setNovaProgress3425({ cached: () => ({ unlocked: 10, total: 10 }) });
  assert.equal((await motion.withNova3425(ach)).nova, true);
  motion.setNovaProgress3425({ cached: () => ({ unlocked: 5, total: 10 }), fetch: async () => { throw new Error("not asked"); } });
  assert.equal((await motion.withNova3425(ach)).nova, undefined, "five short: no question asked");
  motion.setNovaProgress3425({ cached: () => ({ unlocked: 9, total: 10 }), fetch: async () => ({ unlocked: 10, total: 10 }) });
  assert.equal((await motion.withNova3425(ach)).nova, true, "one short: Steam is asked (the cache may lag the unlock)");
  motion.setNovaProgress3425({ cached: () => undefined, fetch: () => new Promise(() => {}) });
  const started = Date.now();
  assert.equal((await motion.withNova3425(ach)).nova, undefined, "Steam silent: the toast goes as it is");
  assert.ok(Date.now() - started < 1500);
  assert.equal((await motion.withNova3425({ kind: "system", title: "Super Mario World", body: "Mastered (hardcore)" })).nova, true, "RetroAchievements Mastery");
  assert.equal((await motion.withNova3425({ kind: "message", title: "Ana", body: "I mastered it" })).nova, undefined, "never a chat");
  assert.equal((await motion.withNova3425({ kind: "download", title: "Done" })).nova, undefined);
  motion.setNovaProgress3425(undefined);
  // The wiring: the emit keeps its avoid side, the backend passes nova on, the toast window draws gold.
  // 3.5.1: through the one sender (coreToastSend.ts), which keeps the avoid side; a mastery is the Infinity toast.
  assert.match(source("coreFoldRuntime.ts"), /emit: payload => \{ void withNova3425\(payload\)\.then\(payload => sendCoreToast\(payload, \{ \.\.\.deps, active: \(\) => true \}\)\)\.catch\(\(\) => undefined\); \}/);
  assert.match(source("coreToastSend.ts"), /deps\.call\("core_notify_emit", \{ \.\.\.item, avoid: side \}\)/);
  const py = read("quick_settings/core_notifications.py");
  assert.match(py, /"nova": data\.get\("nova"\) is True or tone == "mastery",/);
  const ps = read("quick_settings/helper/core_toast.ps1");
  assert.match(ps, /\$nova = \$Payload\.nova -eq \$true -or \$tone -eq "mastery" -or \$tier -eq "mastered"/);
  assert.match(ps, /\$barBrush = if \(\$nova\) \{ Gradient \$Infinity \$true \}/);
  assert.match(ps, /\$shimmer = \[System\.Windows\.Shapes\.Ellipse\]::new\(\)/);
  assert.match(ps, /if \(\$motion\) \{[\s\S]*if \(\$shimmer\) \{/, "the shimmer plays only with Windows' animations on");
  assert.equal(read("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/helper/core_toast.ps1"), ps, "the shipped toast window matches");
  assert.equal(read("../Playhub/Assets/GamingModeDeckyPlugin/gaming-mode/quick_settings/core_notifications.py"), py, "the shipped backend matches");
});

// ---- AE2 ----

test("AE2: a VR title's Warp is Aincrad Link Start: the VR class, the visor and Core's motion sheet", () => {
  assert.equal(motion.isVrApp({ vr_only: true }), true);
  assert.equal(motion.isVrApp({ vr_supported: true }), true);
  assert.equal(motion.isVrApp({ display_name: "Persona 3 Reload" }), false);
  assert.equal(motion.isVrApp(undefined), false);
  const el = () => ({ children: [], classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } }, attrs: {}, style: { setProperty() {} },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(c) { this.children.push(c); }, remove() {}, querySelector: () => null, set innerHTML(v) { this.html = v; }, get innerHTML() { return this.html; } });
  for (const vr of [true, false]) {
    let root; const sheets = [];
    const doc = { createElement: () => { const n = el(); root ??= n; return n; }, getElementById: () => null, head: el(), body: { appendChild(n) { root = n; } }, documentElement: el() };
    const screen = launch.installLaunchScreen({ settings: () => launch.DEFAULT_LAUNCH_SETTINGS, standDown: () => false, copy: () => ({ close: "Close", steps: {} }),
      art: () => ({ logo: [], name: "Beat Saber", vr }), doc: () => doc, timers: { set: () => 0, clear() {} }, reduced: () => true, motionSheet: d => sheets.push(d) });
    screen.start(["620980"]);
    const shown = [root, ...root.children].find(n => n.attrs?.["data-core-launch-screen"]) ?? root;
    assert.equal(shown.classList.contains("core-ls-vr"), vr);
    assert.equal(/class="core-ls-visor"/.test(shown.html ?? ""), vr);
    assert.equal(sheets.length, vr ? 1 : 0);
  }
  const fold = source("coreFoldRuntime.ts");
  assert.match(fold, /\.\.\.launchArtExtras\(appid, overview\), vr: isVrApp\(overview\) \};/);
  assert.match(fold, /motionSheet: doc => \{ ensureMotionSheet\(doc\); \},/);
});

// ---- Wiring and the tour's checks ----

test("wiring: one install per Core UI document next to the tab follow, the events in index.tsx, the tour's aggregator", () => {
  const ui = source("coreUi.ts");
  assert.match(ui, /try \{ if \(!motionWatch\.has\(doc\)\) motionWatch\.set\(doc, installCoreMotion3425\(doc, dom\)\); \} catch/);
  assert.match(ui, /for \(const stop of motionWatch\.values\(\)\) \{ try \{ stop\(\); \} catch \{\} \}/, "torn down with Core UI");
  const index = source("index.tsx");
  assert.match(index, /installMotion3425Events\(\{ host: window, mainDoc: bigPictureDoc,/);
  assert.match(index, /stopAvatarRing, stopMotion3425,/);
  assert.match(source("coreUiChecks.ts"), /\n    \.\.\.checks3425Motion\(doc\),\n/);
  assert.deepEqual(plain(checks.MOTION_3425), { sheet: motion.MOTION_SHEET_ID, glide: motion.GLIDE_ATTRIBUTE, wake: motion.WAKE_ID, amp: motion.AMP_ATTRIBUTE });
});

test("checks3425Motion: the sheet in every Core UI document, nothing of the motion left at rest", () => {
  const make = (html) => new JSDOM(`<!doctype html><html data-core-ui><head></head><body>${html}</body></html>`).window.document;
  const missing = checks.checks3425Motion(make(""));
  assert.equal(missing.find(r => r.id === "motionSheet").ok, false);
  const ok = make("");
  motion.ensureMotionSheet(ok);
  assert.ok(checks.checks3425Motion(ok).every(r => r.ok), JSON.stringify(checks.checks3425Motion(ok)));
  const stuck = make(`<div class="_3eEbSktrstBdLk0dVpnKVI" data-core-glide></div><div class="core-motion-bloom"></div>`);
  motion.ensureMotionSheet(stuck);
  const rest = checks.checks3425Motion(stuck).find(r => r.id === "motionAtRest");
  assert.equal(rest.ok, false);
  assert.match(rest.why, /1 tab\(s\) with the line held back, 1 bloom/);
  assert.deepEqual(checks.checks3425Motion(new JSDOM("<!doctype html><html><body></body></html>").window.document), [], "Core UI off: no checks");
});
