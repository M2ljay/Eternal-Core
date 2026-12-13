import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.5: Playhub Notifications and Launch Curtain folded into Core (coreNotify*.ts, coreLaunchScreen.ts,
// coreFoldState.ts, coreFoldLocale.ts, CoreFoldSettings.tsx, quick_settings/core_notifications.py, core_launch_screen.py).
const source = file => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const root = file => readFileSync(new URL(`../${file}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const plain = value => JSON.parse(JSON.stringify(value ?? null));
const notify = loadTs("coreNotify.ts");
const types = loadTs("coreNotifyTypes.ts");
const launch = loadTs("coreLaunchScreen.ts");
const locale = loadTs("coreFoldLocale.ts");
const state = loadTs("coreFoldState.ts");

// ---- A. Notifications ----

test("A1. Steam's categories are classified as upstream does; the payload never shows markup", () => {
  assert.equal(types.classifyNotification("Achievement", {}), "achievement");
  assert.equal(types.classifyNotification("Friend Message", {}), "message");
  assert.equal(types.classifyNotification("Friend In Game", {}), "friend");
  assert.equal(types.classifyNotification("Download Complete", {}), "download");
  assert.equal(types.classifyNotification("", { controller_name: "DualSense" }), "controller");
  assert.equal(types.classifyNotification("Something", {}), "system");
  const p = types.makeDisplayPayload("Friend Message", { friend_name: "Angel", message: "<b>hi</b> there" }, {});
  assert.equal(p.kind, "message");
  assert.equal(p.title, "Angel");
  assert.equal(p.body, "hi there");
});

test("A2. settings: per-category durations clamped to 2-12 s in half seconds, every kind present, positions checked", () => {
  const s = plain(notify.normalizeNotifySettings({ position: "middle", duration_by_kind: { achievement: 900, message: 7300, invite: "x" }, visible_kinds: { system: false } }));
  assert.equal(s.position, "bottom-center", "3.5.1: Bottom center is the default place");
  assert.equal(s.duration_by_kind.achievement, 2000);
  assert.equal(s.duration_by_kind.message, 7500);
  assert.equal(s.duration_by_kind.invite, 5000);
  assert.equal(s.duration_by_kind.community, 5000);
  assert.equal(s.visible_kinds.system, false);
  assert.equal(s.visible_kinds.achievement, true);
  assert.deepEqual(Object.keys(s.duration_by_kind), [...notify.NOTIFY_KINDS]);
  assert.equal(s.enabled && s.sounds && s.volume_overlay, true);
});

test("A3. Core stands down while the standalone plugin is loaded or its hook is on Steam's store", () => {
  assert.equal(notify.standaloneNotifyRunning({ plugins: [{ name: "Playhub Notifications" }] }, {}), true);
  assert.equal(notify.standaloneNotifyRunning({ plugins: [{ name: "Playhub Notifications" }], disabledPlugins: ["Playhub Notifications"] }, {}), false);
  assert.equal(notify.standaloneNotifyRunning({ plugins: [{ name: "Playhub" }] }, {}), false);
  const wrapped = () => true; wrapped.__playhubNotificationsWrapped = true;
  assert.equal(notify.standaloneNotifyRunning({}, { BShowToast: wrapped }), true);
});

test("A4. the duplicate and burst guards", () => {
  const guard = notify.newNotifyGuard();
  const p = { kind: "message", title: "a", body: "b" };
  assert.equal(notify.shouldForward(p, guard, 1000), "ok");
  assert.equal(notify.shouldForward(p, guard, 2000), "duplicate");
  assert.equal(notify.shouldForward(p, guard, 6000), "ok");
  let last = "";
  for (let i = 0; i < 25; i++) last = notify.shouldForward({ kind: "system", title: String(i) }, guard, 7000);
  assert.equal(last, "burst");
});

function fakeStore() {
  const store = { shown: 0, BShowToast(target, n) { this.shown++; return true; }, ChooseSound() { return "sound"; } };
  return store;
}

test("A5. the hook takes over Steam's toast only while active, keeps Steam's sound unless turned off, and restores Steam's methods", () => {
  const store = fakeStore();
  const originalShow = store.BShowToast, originalSound = store.ChooseSound;
  const emitted = [];
  let active = true, sounds = true;
  const hook = notify.installNotifyHook({ store: () => store, active: () => active, sounds: () => sounds, emit: p => emitted.push(p), now: () => 1 });
  assert.equal(hook.install(), true);
  assert.notEqual(store.BShowToast, originalShow);
  const target = { strTest: "Achievement" };
  const data = { name: () => "First Blood", description: () => "Win once", image_url: () => "https://cdn.steamstatic.com/a.jpg", appid: () => 570 };
  assert.equal(store.BShowToast(target, { data }), false, "Core draws it; Steam's toast is not shown");
  assert.equal(emitted.length, 1);
  assert.equal(emitted[0].kind, "achievement");
  assert.equal(emitted[0].title, "First Blood");
  assert.equal(emitted[0].image, "https://cdn.steamstatic.com/a.jpg");
  // 3.5.1 (Mark V chimes): Core's trophy chime replaces Steam's achievement sound; a message keeps Steam's sound.
  assert.equal(store.ChooseSound(target, {}), null, "Core's chime instead of Steam's achievement sound");
  assert.equal(store.ChooseSound({ strTest: "Friend Message" }, {}), "sound", "Steam's sound stays for a message");
  sounds = false;
  assert.equal(store.ChooseSound(target, {}), null);
  active = false;
  assert.equal(store.BShowToast({ strTest: "Friend Message" }, { data: { message: "x" } }), true, "standing down: Steam's own toast");
  assert.equal(store.ChooseSound(target, {}), "sound");
  hook.uninstall();
  assert.equal(store.BShowToast, originalShow);
  assert.equal(store.ChooseSound, originalSound);
});

test("A6. the hook never stacks on the standalone plugin's wrapper, and replaces an earlier Core layer", () => {
  const store = fakeStore();
  const theirs = function () { return true; }; theirs.__playhubNotificationsWrapped = true;
  store.BShowToast = theirs;
  const hook = notify.installNotifyHook({ store: () => store, active: () => true, sounds: () => true, emit: () => {} });
  assert.equal(hook.install(), false);
  assert.equal(store.BShowToast, theirs);
  const fresh = fakeStore(), original = fresh.BShowToast;
  notify.installNotifyHook({ store: () => fresh, active: () => true, sounds: () => true, emit: () => {} }).install();
  const second = notify.installNotifyHook({ store: () => fresh, active: () => true, sounds: () => true, emit: () => {} });
  assert.equal(second.install(), true);
  second.uninstall();
  assert.equal(fresh.BShowToast, original, "one layer only, Steam's method back");
});

test("A7. a friend's name is never a bare Steam ID; a Steam failure leaves Steam's toast", () => {
  const p = notify.buildNotifyPayload({ strTest: "Friend Online" }, { data: { steamid: "76561198000000000", persona_name: "76561198000000000" } });
  assert.doesNotMatch(String(p.title), /^\d+$/);
  const store = { BShowToast() { throw new Error("changed"); }, ChooseSound() { return null; } };
  const hook = notify.installNotifyHook({ store: () => store, active: () => true, sounds: () => true, emit: () => assert.fail("nothing emitted") });
  hook.install();
  assert.equal(store.BShowToast({}, {}), true);
});

// ---- B. Launch screen ----

test("B1. Steam's launch steps map to Core's words; prompts hand the screen back", () => {
  assert.equal(launch.launchTask(["SynchronizingCloud"]), "cloud");
  assert.equal(launch.launchTask([12, "570", "VerifyingFiles"]), "files");
  assert.equal(launch.launchTask(["WaitingOnUserPrompts"]), "hand-back");
  // 3.4.22 (Z36): Warp stays up through Steam's interstitials.
  assert.equal(launch.launchTask(["ShowInterstitials"]), "controller");
  assert.equal(launch.launchTask(["Mystery"]), undefined);
  assert.deepEqual(plain(launch.launchStart([7, "570", "LaunchApp"])), { appid: 570, launch: true });
  assert.equal(launch.launchStart([7, "570", "Uninstall"]).launch, false);
  assert.equal(launch.launchCurtainRunning({ installedPlugins: [{ name: "Launch Curtain" }] }), true);
  assert.equal(launch.launchCurtainRunning({ installedPlugins: [{ name: "Launch Curtain" }], disabledPlugins: [{ name: "Launch Curtain" }] }), false);
  assert.equal(launch.launchCurtainRunning({}, { __playhubLaunchCurtainPlayHook: {} }), true);
});

test("B2. settings carried over are clamped", () => {
  const s = plain(launch.normalizeLaunchSettings({ timeout_seconds: 2, exit_delay_seconds: 3.3, timeout_enabled: true }));
  assert.equal(s.timeout_seconds, 5);
  assert.equal(s.exit_delay_seconds, 3.5);
  assert.equal(s.enabled, true);
});

// `parts`: elements the screen looks up by selector (a canvas with a 2D context, say). `view`: the window's extras.
function fakeDom({ parts = {}, view = {} } = {}) {
  const make = tag => {
    const el = { tag, id: "", attrs: {}, children: [], parts: {}, hidden: false, style: {}, textContent: "", removed: false,
      classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
      appendChild(child) { this.children.push(child); child.parent = this; return child; },
      remove() { this.removed = true; if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); },
      querySelector(sel) { return this.parts[sel] ??= parts[sel] ?? make("part"); } };
    Object.defineProperty(el, "innerHTML", { set(v) { el.html = v; }, get() { return el.html; } });
    return el;
  };
  const body = make("body"), head = make("head");
  class Img { set src(v) { this._src = v; (this.onerror ?? (() => {}))(); } }
  const doc = { body, head, documentElement: body, createElement: make, defaultView: { Image: Img, requestAnimationFrame: fn => fn(), ...view },
    getElementById(id) { return [...head.children, ...body.children].find(c => c.id === id) ?? null; } };
  return doc;
}
function clock() {
  let t = 0; const queue = [];
  return { now: () => t, timers: { set(fn, ms) { const h = { fn, at: t + ms }; queue.push(h); return h; }, clear(h) { const i = queue.indexOf(h); if (i >= 0) queue.splice(i, 1); } },
    advance(ms) { t += ms; for (;;) { queue.sort((a, b) => a.at - b.at); const next = queue[0]; if (!next || next.at > t) break; queue.shift(); next.fn(); } } };
}
function screenWith(settings = {}, standDown = false, extra = {}) {
  const doc = fakeDom(extra), c = clock();
  const screen = launch.installLaunchScreen({
    settings: () => ({ ...launch.DEFAULT_LAUNCH_SETTINGS, ...settings }), standDown: () => standDown, copy: () => locale.launchCopy("en"),
    art: () => ({ hero: ["h.jpg"], logo: ["l.png"], name: "Dota 2" }), doc: () => doc, now: c.now, timers: c.timers,
    ...(extra.reduced !== undefined ? { reduced: () => extra.reduced } : {}),
  });
  return { doc, c, screen, root: () => doc.getElementById(launch.LAUNCH_ROOT_ID) };
}
// The step line's words now (the one span fading in), and every span still there.
const stepNow = el => el.querySelector(".core-ls-step").getAttribute("data-step");
const stepSpans = el => el.querySelector(".core-ls-step").children;

test("B3. a launch shows Warp (stars, the name when no logo loads, the diamond Close) and it closes once the game takes the foreground plus the exit delay", () => {
  const { c, screen, root } = screenWith({ exit_delay_seconds: 2 });
  screen.start([1, "570", "LaunchApp"]);
  assert.equal(screen.visible(), true);
  const el = root();
  assert.match(el.html, /<canvas class="core-ls-stars[ "]/); // 3.4.26 (AN8): the first of the sky's layers
  assert.match(el.html, /Dota 2/);
  assert.match(el.html, /core-ls-line"><div class="core-ls-fill">/);
  assert.equal(el.classList.contains("core-ls-in"), true);
  assert.equal(stepNow(el), "Starting");
  screen.task([1, "570", "SynchronizingCloud"]);
  assert.equal(stepNow(el), "Syncing your saves");
  c.advance(1000);
  screen.lifetime(570, true);
  screen.blur();
  c.advance(1900);
  assert.equal(screen.visible(), true, "the exit delay holds it");
  c.advance(200);
  assert.equal(screen.visible(), false);
  c.advance(500);
  assert.equal(root(), null, "removed after the cut");
});

test("B3a. no hero art and no Core emblem on the launch screen (Warp is the game and the stars)", () => {
  const { screen, root } = screenWith();
  screen.start(["570"]);
  const el = root();
  assert.doesNotMatch(el.html, /core-ls-hero|core-ls-shade|core-ls-emblem|<svg[^>]*core-mark|h\.jpg/);
  assert.doesNotMatch(launch.LAUNCH_CSS, /core-ls-hero|core-ls-emblem|background-image/);
  assert.doesNotMatch(source("coreLaunchScreen.ts"), /^\s*emblem\??:|art\.hero|tryHero/m);
  assert.doesNotMatch(source("coreFoldRuntime.ts"), /emblemMarkup|emblem:/);
});

test("B3b. Close is Core's four-dot diamond: the right dot lit #E8EEF5, the other three rgba(154,164,174,.38); no B letter", () => {
  const { screen, root } = screenWith();
  screen.start(["570"]);
  const html = root().html;
  assert.match(html, /core-ls-hint"><svg class="core-ls-glyph"/);
  // 3.4.23 (AC13, Vonn and Gemini 01:21): the muted hint reads "B · Cancel launch" beside the diamond.
  assert.match(html, /<span>B · Cancel launch<\/span>/);
  assert.doesNotMatch(html, /core-ls-b/);
  const dots = [...launch.CLOSE_GLYPH_SVG.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="3" fill="([^"]+)"\/>/g)].map(m => ({ x: +m[1], y: +m[2], fill: m[3] }));
  assert.equal(dots.length, 4);
  const right = dots.reduce((a, b) => (b.x > a.x ? b : a));
  assert.equal(right.fill, "#E8EEF5");
  assert.deepEqual(dots.filter(d => d !== right).map(d => d.fill), Array(3).fill("rgba(154,164,174,.38)"));
  // A diamond: top, left, right, bottom around one centre.
  assert.deepEqual(dots.map(d => `${d.x},${d.y}`).sort(), ["12,19.5", "12,4.5", "19.5,12", "4.5,12"]);
});

test("B4. Steam asking the user, a cancel, the game stopping, the timeout and B all close it; the launching press does not", () => {
  // 3.4.24 (AD14): Steam's ask-the-user step takes Warp down only while one of its dialogs is on screen
  // (tests/core3424-ingame.test.mjs); with no way to see one it stays up.
  let s = screenWith(); s.screen.start(["570", "LaunchApp"]); s.screen.task(["WaitingOnUserPrompts"]); assert.equal(s.screen.visible(), true);
  s = screenWith(); s.screen.start(["570"]); s.screen.end(["Cancelled"]); assert.equal(s.screen.visible(), false);
  s = screenWith(); s.screen.start(["570"]); s.screen.lifetime(570, false); assert.equal(s.screen.visible(), false);
  s = screenWith({ timeout_enabled: true, timeout_seconds: 10 }); s.screen.start(["570"]); s.c.advance(9999); assert.equal(s.screen.visible(), true); s.c.advance(2); assert.equal(s.screen.visible(), false);
  s = screenWith(); s.screen.start(["570"]); s.screen.close("B"); assert.equal(s.screen.visible(), true, "the press that launched"); s.c.advance(1000); s.screen.close("B"); assert.equal(s.screen.visible(), false);
  s = screenWith(); s.screen.start(["570"]); s.c.advance(launch.FAIL_OPEN_MS); assert.equal(s.screen.visible(), false, "fail-open");
  // Closes other than the hand-off fade as before (no warp, no cut).
  s = screenWith(); s.screen.start(["570"]); const el = s.root(); s.c.advance(1000); s.screen.close("B");
  assert.equal(el.classList.contains("core-ls-out"), true); assert.equal(el.classList.contains("core-ls-cutting"), false);
});

test("B5. off, or the standalone plugin still loaded: no screen; launch steps off: no text", () => {
  let s = screenWith({ enabled: false }); s.screen.start(["570"]); assert.equal(s.screen.visible(), false);
  s = screenWith({}, true); s.screen.start(["570"]); assert.equal(s.screen.visible(), false);
  s = screenWith({ launch_info: false }); s.screen.start(["570"]); assert.equal(stepNow(s.root()), ""); assert.equal(stepSpans(s.root()).length, 0);
});

test("B6. the curtain is Core's look: black, a 2 px rgba(255,255,255,.12) track, a 3 px #E0314A sweep, grey caps, no Launch Curtain yellow", () => {
  const css = launch.LAUNCH_CSS;
  assert.match(css, /#core-launch-screen\{[^}]*background:#000;/);
  assert.match(css, /\.core-ls-line::before\{[^}]*height:2px;[^}]*background:rgba\(255,255,255,\.12\)\}/);
  assert.match(css, /\.core-ls-fill\{[^}]*height:3px;[^}]*background:#E0314A;/);
  // 3.4.26 (AN8): the sweep is its own element, moved by transform.
  assert.match(css, /\.core-ls-sweep\{[^}]*width:34%;[^}]*animation:core-ls-sweep /);
  assert.match(css, /\.core-ls-step-text\{[^}]*text-transform:uppercase;[^}]*color:#9AA4AE;/);
  assert.match(css, /#D6DCE4/);
  assert.doesNotMatch(css, /FCCC01/i);
});

test("B7. the steps crossfade over 180 ms: the new words fade in as the old fade out, then the old are removed", () => {
  assert.equal(launch.STEP_FADE_MS, 180);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-step-text\{[^}]*transition:opacity 180ms ease-in-out\}/);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-step-text\.core-ls-step-on\{opacity:1\}/);
  const { c, screen, root } = screenWith();
  screen.start(["570"]);
  const el = root();
  const [first] = stepSpans(el);
  assert.equal(first.textContent, "Starting");
  assert.equal(first.classList.contains("core-ls-step-on"), true);
  screen.task(["VerifyingFiles"]);
  const spans = stepSpans(el);
  assert.equal(spans.length, 2, "both words on screen while they cross");
  assert.equal(spans[0].classList.contains("core-ls-step-on"), false, "the old words fade out");
  assert.equal(spans[1].textContent, "Checking files");
  assert.equal(spans[1].classList.contains("core-ls-step-on"), true, "the new words fade in");
  c.advance(launch.STEP_FADE_MS + 40);
  assert.deepEqual(stepSpans(el).map(s => s.textContent), ["Checking files"]);
  screen.task(["VerifyingFiles"]);
  assert.equal(stepSpans(el).length, 1, "the same step does not crossfade again");
});

test("B8. the line advances with Steam's steps and never goes back; the hand-off fills it", () => {
  assert.equal(launch.launchProgress(0, "starting"), launch.STEP_PROGRESS.starting);
  assert.equal(launch.launchProgress(0.6, "license"), 0.6, "never back");
  const order = ["starting", "license", "files", "cloud", "waitingGame"].map(k => launch.STEP_PROGRESS[k]);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(order.every(v => v > 0 && v < 1));
  const { screen, root } = screenWith();
  screen.start(["570"]);
  // 3.4.26 (AN8): drawn by transforms (the fill slid in, its contents slid back), never by width.
  const fill = root().querySelector(".core-ls-fill"), inner = root().querySelector(".core-ls-fill-in");
  assert.equal(fill.style.transform, "translate3d(-92.0%,0,0)"); assert.equal(inner.style.transform, "translate3d(92.0%,0,0)");
  assert.equal(fill.style.width, undefined);
  screen.task(["SynchronizingCloud"]); assert.equal(fill.style.transform, "translate3d(-40.0%,0,0)");
  screen.task(["UpdatingAppTicket"]); assert.equal(fill.style.transform, "translate3d(-40.0%,0,0)");
  assert.equal(screen.state().progress, 0.6);
});

test("B9. at the hand-off the stars warp in the last 900 ms of the exit delay, then the screen cuts to black", () => {
  assert.equal(launch.WARP_MS, 900);
  assert.deepEqual(plain(launch.warpPlan(3000, false)), { startMs: 2100, lengthMs: 900 });
  assert.deepEqual(plain(launch.warpPlan(500, false)), { startMs: 0, lengthMs: 500 }, "a short delay warps all of it");
  assert.equal(launch.warpPlan(3000, true), undefined, "reduced motion: no warp");
  assert.equal(launch.warpFrame(0).boost, 1);
  assert.equal(launch.warpFrame(1).boost, 47);
  assert.equal(launch.warpFrame(0.1).streak, 0, "the stars speed up before they streak");
  assert.equal(launch.warpFrame(1).streak, 1);
  const { c, screen, root } = screenWith({ exit_delay_seconds: 3 });
  screen.start(["570"]);
  const el = root();
  c.advance(1000); screen.blur();
  assert.equal(screen.state().phase, "ready");
  assert.equal(screen.state().progress, 1, "ready fills the line");
  assert.equal(root().querySelector(".core-ls-fill").style.transform, "translate3d(0.0%,0,0)");
  c.advance(2099);
  assert.equal(el.classList.contains("core-ls-warp"), false);
  c.advance(1);
  assert.equal(screen.state().phase, "warp");
  assert.equal(el.classList.contains("core-ls-warp"), true);
  screen.blur();
  assert.equal(screen.state().phase, "warp", "a later blur does not restart a running warp");
  c.advance(900);
  assert.equal(screen.visible(), false);
  assert.equal(el.classList.contains("core-ls-cutting"), true, "cut to black");
  assert.equal(el.classList.contains("core-ls-out"), false, "no fade after the warp");
  c.advance(60);
  assert.equal(el.removed, true);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-cutting \.core-ls-cut\{opacity:1\}/);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-cut\{[^}]*background:#000;/);
});

test("B10. reduced motion: no warp and no settle; it fades", () => {
  const { c, screen, root } = screenWith({ exit_delay_seconds: 3 }, false, { reduced: true });
  screen.start(["570"]);
  const el = root();
  c.advance(1000); screen.blur(); c.advance(2500);
  assert.notEqual(screen.state().phase, "warp");
  assert.equal(el.classList.contains("core-ls-warp"), false);
  c.advance(500);
  assert.equal(screen.visible(), false);
  assert.equal(el.classList.contains("core-ls-out"), true, "the plain fade");
  assert.equal(el.classList.contains("core-ls-cutting"), false);
  // The logo's settle (0.985 to 1) is off under reduced motion; the sweep stands still.
  assert.equal(launch.LOGO_SETTLE, 0.985);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-logo\{[^}]*transform:scale\(0\.985\);[^}]*transition:opacity 700ms[^}]*transform 700ms/);
  assert.match(launch.LAUNCH_CSS, /\.core-ls-in \.core-ls-logo\.core-ls-loaded,[^{]*\{opacity:1;transform:scale\(1\)\}/);
  assert.match(launch.LAUNCH_CSS, /@media \(prefers-reduced-motion: reduce\)\{[^\n]*\.core-ls-logo,[^{]*\{transform:none!important;transition:opacity 300ms\}[^\n]*\.core-ls-sweep\{animation:none\}/);
});

test("B11. the stars are Core's starfield (show profile), drawn once at the device pixel ratio (at most 2); the motion is the compositor's (3.4.26 AN8)", () => {
  const run = reduced => {
    const calls = { arc: 0, stroke: 0, transform: [] };
    const context = { clearRect() {}, beginPath() {}, arc() { calls.arc++; }, fill() {}, moveTo() {}, lineTo() {}, stroke() { calls.stroke++; },
      setTransform(...m) { calls.transform.push(m); }, fillStyle: "", strokeStyle: "", lineWidth: 1 };
    const canvas = { width: 0, height: 0, getContext: () => context };
    let t = 0; const frames = [];
    const view = { innerWidth: 1348, innerHeight: 758, devicePixelRatio: 2, performance: { now: () => t },
      requestAnimationFrame: fn => { frames.push(fn); return frames.length; }, cancelAnimationFrame() {} };
    const s = screenWith({ exit_delay_seconds: 1 }, false, { parts: { ".core-ls-stars": canvas }, view, reduced });
    const step = ms => { t += ms; const queued = frames.splice(0); for (const fn of queued) fn(); };
    s.screen.start(["570"]);
    return { s, canvas, calls, step, frames };
  };
  const live = run(false);
  assert.equal(live.canvas.width, 2696, "backed at devicePixelRatio 2");
  assert.equal(live.canvas.height, 1516);
  assert.deepEqual(live.calls.transform[0], [2, 0, 0, 2, 0, 0], "drawn in CSS pixels");
  assert.ok(live.calls.arc > 50, "the seeded field is drawn");
  const drawn = live.calls.arc;
  for (let i = 0; i < 10; i++) live.step(16);
  assert.equal(live.calls.arc, drawn, "no frame draws: the layers move on the compositor");
  live.s.c.advance(1000); live.s.screen.blur(); live.s.c.advance(100);
  assert.equal(live.s.screen.state().phase, "warp");
  for (let i = 0; i < 40; i++) live.step(16);
  assert.equal(live.calls.stroke, 0, "the warp is CSS (core-ls-jump and the white streaks), not canvas strokes");
  assert.equal(live.calls.arc, drawn);
  const still = run(true);
  assert.ok(still.calls.arc > 50, "drawn once under reduced motion too");
  const css = launch.LAUNCH_CSS;
  assert.match(css, /\.core-ls-in \.core-ls-layer\{animation:core-ls-drift 9000ms linear infinite\}/);
  assert.match(css, /\.core-ls-warp \.core-ls-sky\{animation:core-ls-jump /);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{[^\n]*\.core-ls-layer\{animation:none!important;opacity:1\}/);
  const src = source("coreLaunchScreen.ts");
  assert.match(src, /createStarfield\(STARFIELD_MAX_COUNT, "show"\)/);
  assert.match(src, /prepareSurface\(canvas, width, height, dpr\)/);
});

// ---- State, words and wiring ----

test("C1. the fold state: active only when loaded, on and not standing down; saves are optimistic and settled by the backend", async () => {
  const calls = [];
  const fold = state.createFoldState({ call: async (method, ...args) => { calls.push([method, ...args]);
    if (method === "core_notify_settings") return { enabled: true, position: "top-left" };
    if (method === "core_launch_settings") return { enabled: true };
    if (method === "core_notify_save") return { ...args[0], enabled: false };
    return undefined; } });
  assert.equal(fold.notifyActive(), false, "not before the settings are read");
  await fold.load();
  assert.equal(fold.get().notify.position, "top-left");
  assert.equal(fold.notifyActive(), true);
  fold.setStandDown(true, false);
  assert.equal(fold.notifyActive(), false);
  assert.equal(fold.launchActive(), true);
  await fold.saveNotify({ enabled: false });
  assert.equal(fold.get().notify.enabled, false);
  assert.deepEqual(calls.map(c => c[0]).sort(), ["core_launch_settings", "core_notify_save", "core_notify_settings"]);
});

test("C2. every word in Core's 12 languages, no plumbing words", () => {
  assert.equal(locale.foldLanguages.length, 12);
  const en = locale.notifyCopy("en"), len = locale.launchCopy("en");
  for (const language of locale.foldLanguages) {
    const n = locale.notifyCopy(language), l = locale.launchCopy(language);
    assert.deepEqual(Object.keys(n).sort(), Object.keys(en).sort(), language);
    assert.deepEqual(Object.keys(n.kinds).sort(), Object.keys(en.kinds).sort(), language);
    assert.deepEqual(Object.keys(l.steps).sort(), Object.keys(len.steps).sort(), language);
    const all = JSON.stringify([n, l]);
    assert.doesNotMatch(all, /Decky|Playhub|homebrew|\bsir\b/i, language);
  }
  assert.equal(locale.secondsText("{n} s", 2.5), "2.5 s");
});

test("C3. wiring: Settings > Notifications, Look > Launch screen, installed at start, backend callables exist", () => {
  const hub = loadTs("dashboardSections.ts");
  assert.ok(hub.SETTINGS_CATEGORIES.includes("notifications"));
  assert.ok(hub.SETTINGS_CATEGORIES.indexOf("notifications") < hub.SETTINGS_CATEGORIES.indexOf("look"));
  for (const language of hub.hubLanguages) assert.ok(hub.hubCopy(language).notifications);
  const center = source("ControlCenter.tsx");
  assert.match(center, /notifications: <NotificationsSettings locale=\{locale\} \/>/);
  assert.match(center, /<LaunchScreenSettings locale=\{locale\} \/>/);
  assert.match(source("index.tsx"), /installCoreFold\(\(\) => currentLocale, toast => toaster\.toast\(/);
  const main = root("main.py");
  for (const name of ["core_notify_settings", "core_notify_save", "core_notify_emit", "core_notify_active", "core_launch_settings", "core_launch_save"]) assert.match(main, new RegExp(`async def ${name}\\(`));
  assert.match(main, /notify\.stop_volume\(\)/, "the volume helper ends with the backend");
});

test("C4. credits: the MIT notices of both plugins are carried", () => {
  const notices = root("THIRD-PARTY-NOTICES.md");
  assert.match(notices, /Playhub Notifications/);
  assert.match(notices, /Launch Curtain/);
  assert.match(notices, /Copyright \(c\) 2026 LoZazaMastro/);
  assert.match(notices, /Copyright \(c\) 2026 Andrea Sgarro \(ZazaMastro\)/);
  assert.match(notices, /JokerVerse/);
  const build = root("build-plugin.bat");
  for (const file of ["core_toast.ps1", "core_volume_overlay.ps1", "CoreVolumeEvents.cs"]) assert.ok(build.includes(`'quick_settings\\helper\\${file}'`), file);
});

// ---- Hand-over after the put-away (fold step 2) ----

test("D1. with Decky's list readable, the list decides; a hook the put-away plugin left behind is released", () => {
  const original = () => true, sound = () => "s";
  const theirs = () => false; theirs.__playhubNotificationsWrapped = true;
  const theirSound = () => null; theirSound.__playhubNotificationsWrapped = true;
  const store = { BShowToast: theirs, ChooseSound: theirSound, __playhubNotificationsOriginal_BShowToast: original, __playhubNotificationsOriginal_ChooseSound: sound };
  assert.equal(notify.standaloneNotifyRunning({ plugins: [{ name: "Playhub" }] }, store), false, "not in the list: stale");
  assert.equal(notify.standaloneNotifyRunning(undefined, store), true, "no list: its hook says it runs");
  assert.equal(notify.reclaimStandaloneHook(store), 2);
  assert.equal(store.BShowToast, original);
  assert.equal(store.ChooseSound, sound);
  const hook = notify.installNotifyHook({ store: () => store, active: () => true, sounds: () => true, emit: () => {} });
  assert.equal(hook.install(), true, "Core's hook goes on right after");
});

test("D2. Launch Curtain's leftover listeners are released through its own cleanups", () => {
  const ran = [];
  const host = { __playhubLaunchCurtainPlayHook: { cleanup() { ran.push("hook"); } },
    SteamClient: { Apps: { __playhubLaunchCurtainLaunchInfoCleanup: () => ran.push("info") }, Input: { __playhubLaunchCurtainControllerCleanup: () => ran.push("input") } } };
  assert.equal(launch.launchCurtainRunning({ plugins: [] }, host), false);
  assert.equal(launch.reclaimLaunchCurtain(host), 3);
  assert.deepEqual(ran, ["hook", "info", "input"]);
  assert.equal("__playhubLaunchCurtainPlayHook" in host, false);
  assert.match(source("coreFoldRuntime.ts"), /if \(!notifyDown\) \{[\s\S]*reclaimStandaloneHook[\s\S]*hook\.install\(\)/);
});

// ---- Settings > Sound: the agent's mixer ----

test("E1. the agent's mixer: apps with icons, system sounds last in Core's words; writes throttled, last value sent", () => {
  const mixer = loadTs("CoreAppMixer.tsx", { "./decky": { DFL: {}, SP_REACT: {} }, "./api": {}, "react-icons/tb": {} });
  const apps = plain(mixer.parseAgentMixer({ apps: [
    { pid: 0, name: "System", volume: 40, muted: false, system: true, iconBase64: "" },
    { pid: 812, name: "Hades II", volume: 75, muted: true, system: false, iconBase64: "iVBORw0KGgoAAAANSUhEUgAA" },
    { pid: -1, name: "bad", volume: 10 }, { pid: 9, name: "", volume: 10 } ] }, mixer.systemSoundsName("it")));
  assert.deepEqual(apps.map(app => [app.id, app.name, app.volume, app.muted, app.source]), [[812, "Hades II", 0.75, true, "agent"], [0, "Suoni di sistema", 0.4, false, "agent"]]);
  assert.match(apps[0].icon, /^data:image\/png;base64,/);
  const sent = []; let t = 0; const queue = [];
  const throttle = mixer.createThrottle((key, value) => sent.push([key, value]), 120, { set: (fn, ms) => { queue.push({ fn, at: t + ms }); return queue.length; }, clear() {} }, () => t);
  throttle("agent:812", 0.1); throttle("agent:812", 0.2); throttle("agent:812", 0.3);
  assert.deepEqual(sent, [["agent:812", 0.1]]);
  t = 130; queue.shift().fn();
  assert.deepEqual(sent, [["agent:812", 0.1], ["agent:812", 0.3]], "the last value goes out");
  const api = source("api.ts");
  assert.match(api, /request<\{ apps: AgentMixerApp\[\] \}>\("\/dash\/mixer"\)/);
  assert.match(api, /post<\{ ok: boolean \}>\("\/dash\/mixer\/volume", \{ pid, volume/);
  assert.match(api, /post<\{ ok: boolean \}>\("\/dash\/mixer\/mute", \{ pid, muted \}\)/);
});
