import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core 3.4.8: the sleep sequence ("TO BE CONTINUED", coreSleepPlayer.ts). Fake clock, fake canvas.
const sleep = loadTs("coreSleepPlayer.ts");
const art = loadTs("coreMarkArt.ts");
const fonts = loadTs("coreFonts.ts");

function rig({ context = "fake", fontsApi } = {}) {
  sleep.resetCoreSleepForTests();
  const dom = new JSDOM("<!doctype html><head></head><body></body>", { pretendToBeVisual: true });
  const win = dom.window, doc = win.document;
  const calls = [];
  const fakeCtx = new Proxy({ calls }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "measureText") return (text) => ({ width: String(text).length * 50 });
      if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop() {} });
      return (...args) => { calls.push([key, ...args]); };
    },
    set(target, key, value) { calls.push(["=" + String(key), value]); target[key] = value; return true; },
  });
  win.HTMLCanvasElement.prototype.getContext = () => (context === "fake" ? fakeCtx : context === "null" ? null : context);
  if (fontsApi) Object.defineProperty(doc, "fonts", { value: fontsApi, configurable: true });
  let now = 0, wall = 1_000_000;
  const frames = [], timers = [];
  const deps = {
    now: () => now, wall: () => wall,
    raf: fn => { frames.push(fn); return frames.length; }, cancelRaf: () => {},
    setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
    clearTimer: t => { if (t) t.live = false; },
  };
  const advance = (ms, { raf = true } = {}) => {
    const end = now + ms;
    while (now < end) {
      now = Math.min(end, now + 1000 / 60); wall += 1000 / 60;
      if (raf) for (const fn of frames.splice(0)) fn(now);
      for (const t of timers) if (t.live && t.at <= now) { t.live = false; t.fn(); }
    }
  };
  return { dom, win, doc, calls, deps, advance, overlay: () => doc.getElementById(sleep.SLEEP_OVERLAY_ID), jumpWall: ms => { wall += ms; } };
}

test("the timeline: 3.85 s Cinematic, the collapse line in its last 0.38 s, pure black at the end; reduced is 0.65 s", () => {
  assert.equal(sleep.sleepDuration(), 3.85);
  assert.equal(sleep.sleepDuration(true), 0.65);
  assert.equal(sleep.SLEEP_CINEMATIC.holdEnd, 2.8);
  assert.equal(sleep.sleepFrame(3.4).collapse, undefined);
  assert.ok(sleep.sleepFrame(3.6).collapse > 0 && sleep.sleepFrame(3.6).collapse < 1);
  assert.equal(sleep.sleepFrame(3.85).black, true);
  assert.equal(sleep.sleepFrame(3.84).black, false);
  assert.ok(sleep.sleepFrame(0.5).shock > 0 && sleep.sleepFrame(1.2).shock === undefined);
  assert.ok(sleep.sleepFrame(1.5).textAlpha > 0.99, "the words held");
  assert.ok(sleep.sleepFrame(3.7).textAlpha < 0.01 && sleep.sleepFrame(3.75).starFade === 0, "gone before the line resolves");
  assert.ok(sleep.sleepFrame(0).starSpeed > sleep.sleepFrame(1.3).starSpeed, "the stars decelerate");
  for (let t = 0; t <= 0.7; t += 0.05) {
    const f = sleep.sleepFrame(t, true);
    assert.ok(f.shock === undefined && f.collapse === undefined && f.starSpeed === 0 && f.stampScale === 1 && f.oSpin === 0, `still at ${t}`);
  }
  assert.ok(sleep.sleepFrame(0.325, true).textAlpha > 0.99 && sleep.sleepFrame(0.65, true).black);
});

test("Core Display, Core's emblem unchanged, 240 seeded stars", () => {
  assert.equal(fonts.CORE_FONT_DISPLAY_FAMILY, "Core Display");
  assert.match(sleep.SLEEP_FONT(120), /^600 120px "Core Display", "Rajdhani", "Motiva Sans", sans-serif$/);
  assert.equal(decodeURIComponent(sleep.SLEEP_EMBLEM_URI.slice("data:image/svg+xml,".length)), art.FAMILY_EMBLEMS.core.hero);
  const a = sleep.createSleepStars(), b = sleep.createSleepStars();
  assert.equal(a.stars.length, 240);
  assert.deepEqual(a.stars, b.stars, "seeded");
  const crimson = a.stars.filter(s => s.crimson).length;
  assert.ok(crimson > 2 && crimson < 30, `about 4.8 % crimson (${crimson})`);
});

test("the sequence: overlay up, Core Display drawn, suspend once at 3.85 s, black held 600 ms, then gone", async () => {
  const loaded = [];
  const r = rig({ fontsApi: { load: spec => { loaded.push(spec); return Promise.resolve([{}]); } } });
  let suspends = 0;
  const player = sleep.playCoreSleep({ doc: r.doc, onSuspend: () => { suspends++; }, reduced: false, ...r.deps });
  const overlay = r.overlay();
  assert.ok(overlay, "overlay mounted");
  assert.match(overlay.getAttribute("style"), /position:fixed;inset:0;z-index:2147483647;background:#000;pointer-events:all;contain:strict/);
  assert.ok(overlay.querySelector("canvas"));
  assert.ok(r.doc.getElementById(fonts.CORE_FONTS_STYLE_ID), "Core's font face injected");
  assert.deepEqual(loaded, ['600 120px "Core Display"']);
  r.advance(3800);
  assert.equal(suspends, 0, "not before the end");
  assert.ok(r.calls.some(([k, v]) => k === "=font" && /"Core Display"/.test(v)), "the words in Core Display");
  assert.ok(r.calls.some(([k]) => k === "strokeText") && r.calls.some(([k]) => k === "fillText"));
  r.advance(100);
  assert.equal(suspends, 1, "suspend at the black frame");
  assert.ok(r.overlay(), "black held");
  r.advance(550);
  assert.ok(r.overlay(), "still held before 600 ms");
  r.advance(100);
  assert.equal(r.overlay(), null, "removed after the hold");
  assert.equal(await player.done, "finished");
  assert.equal(sleep.coreSleepActive(), false, "lock released");
  r.advance(5000);
  assert.equal(suspends, 1, "the watchdog and the hard timeout stood down");
});

test("mashing A: one sequence, one suspend; a request within the cooldown is ignored; a later one plays", () => {
  const r = rig();
  let suspends = 0;
  const suspend = () => { suspends++; };
  sleep.triggerCoreSleep(r.doc, suspend, undefined, r.deps);
  for (let i = 0; i < 10; i++) { sleep.triggerCoreSleep(r.doc, suspend, undefined, r.deps); sleep.playCoreSleep({ doc: r.doc, onSuspend: suspend, ...r.deps }); }
  assert.equal(r.doc.querySelectorAll(`#${sleep.SLEEP_OVERLAY_ID}`).length, 1);
  r.advance(4600);
  assert.equal(suspends, 1);
  assert.equal(r.overlay(), null);
  sleep.triggerCoreSleep(r.doc, suspend, undefined, r.deps);
  sleep.triggerCoreSleep(undefined, suspend, undefined, r.deps);
  assert.equal(r.overlay(), null, "inside the cooldown: nothing");
  assert.equal(suspends, 1);
  r.jumpWall(60_000); // the PC slept and woke
  sleep.triggerCoreSleep(r.doc, suspend, undefined, r.deps);
  assert.ok(r.overlay(), "after a wake, Sleep plays again");
  r.advance(4600);
  assert.equal(suspends, 2);
});

test("reduced motion: 0.65 s, then suspend", () => {
  const r = rig();
  let suspends = 0;
  sleep.playCoreSleep({ doc: r.doc, onSuspend: () => { suspends++; }, reduced: true, ...r.deps });
  assert.equal(r.overlay().getAttribute("data-core-sleep"), "reduced");
  r.advance(600); assert.equal(suspends, 0);
  r.advance(100); assert.equal(suspends, 1);
  r.advance(700); assert.equal(r.overlay(), null);
});

test("sleep always happens: no document, no canvas, a failed font or a drawing error suspend at once", async () => {
  let n = 0;
  const r0 = rig();
  sleep.triggerCoreSleep(undefined, () => { n++; }, undefined, r0.deps);
  assert.equal(n, 1, "no document");

  const r1 = rig({ context: "null" });
  let s1 = 0;
  sleep.triggerCoreSleep(r1.doc, () => { s1++; }, undefined, r1.deps);
  assert.equal(s1, 1, "no canvas");
  assert.ok(r1.overlay(), "black during the hold");
  r1.advance(700);
  assert.equal(r1.overlay(), null);

  const r2 = rig({ fontsApi: { load: () => Promise.reject(new Error("blocked")) } });
  let s2 = 0;
  sleep.triggerCoreSleep(r2.doc, () => { s2++; }, undefined, r2.deps);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(s2, 1, "font failed");
  r2.advance(700);
  assert.equal(r2.overlay(), null);

  const broken = new Proxy({}, { get: (_t, key) => (key === "measureText" ? () => ({ width: 1 }) : () => { throw new Error("lost context"); }), set: () => true });
  const r3 = rig({ context: broken });
  let s3 = 0;
  sleep.triggerCoreSleep(r3.doc, () => { s3++; }, undefined, r3.deps);
  assert.equal(s3, 1, "drawing failed");
  r3.advance(700);
  assert.equal(r3.overlay(), null);
  assert.equal(sleep.coreSleepActive(), false);

  const r4 = rig();
  let s4 = 0;
  sleep.triggerCoreSleep(r4.doc, () => { s4++; throw new Error("Steam said no"); }, undefined, r4.deps);
  r4.advance(4600);
  assert.equal(s4, 1);
  assert.equal(r4.overlay(), null, "a throwing suspend still clears the screen");
});

test("the watchdog: no animation frames at all, suspend at 3.85 + 1.5 s, overlay gone 600 ms later", () => {
  const r = rig();
  let suspends = 0;
  sleep.playCoreSleep({ doc: r.doc, onSuspend: () => { suspends++; }, reduced: false, ...r.deps });
  r.advance(5300, { raf: false });
  assert.equal(suspends, 0);
  r.advance(100, { raf: false });
  assert.equal(suspends, 1);
  r.advance(700, { raf: false });
  assert.equal(r.overlay(), null);
});

test("input is swallowed and never cancels the sleep", () => {
  const r = rig();
  const quick = new JSDOM("<!doctype html><body><button>x</button></body>").window.document;
  let suspends = 0, reached = 0;
  r.doc.body.addEventListener("keydown", () => { reached++; });
  r.doc.body.addEventListener("vgp_onbuttondown", () => { reached++; });
  quick.body.addEventListener("vgp_onbuttondown", () => { reached++; });
  sleep.triggerCoreSleep(r.doc, () => { suspends++; }, undefined, { ...r.deps, inputDocs: [quick] });
  r.advance(500);
  r.doc.body.dispatchEvent(new r.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  r.doc.body.dispatchEvent(new r.win.CustomEvent("vgp_onbuttondown", { detail: { button: 2 }, bubbles: true }));
  quick.body.dispatchEvent(new quick.defaultView.CustomEvent("vgp_onbuttondown", { detail: { button: 1 }, bubbles: true }));
  assert.equal(reached, 0, "B and A do not reach Steam");
  assert.ok(r.overlay(), "still playing");
  r.advance(4100);
  assert.equal(suspends, 1);
  r.doc.body.dispatchEvent(new r.win.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(reached, 1, "input is Steam's again once the overlay is gone");
});

test("stop() (plugin unload) and wake both clear the screen; stop() before the end still suspends", async () => {
  const r = rig();
  let suspends = 0;
  const player = sleep.playCoreSleep({ doc: r.doc, onSuspend: () => { suspends++; }, ...r.deps });
  r.advance(1000);
  sleep.stopCoreSleep();
  assert.equal(r.overlay(), null);
  assert.equal(suspends, 1);
  assert.equal(await player.done, "stopped");
  assert.equal(sleep.coreSleepActive(), false);

  const w = rig();
  let wake;
  sleep.playCoreSleep({ doc: w.doc, onSuspend: () => {}, onWake: listener => { wake = listener; return () => { wake = undefined; }; }, ...w.deps });
  w.advance(3900);
  assert.ok(w.overlay(), "held");
  wake();
  assert.equal(w.overlay(), null, "Steam's resume event clears it at once");
  assert.equal(wake, undefined, "and unregisters");

  const f = rig();
  sleep.playCoreSleep({ doc: f.doc, onSuspend: () => {}, ...f.deps });
  f.win.dispatchEvent(new f.win.Event("blur")); f.win.dispatchEvent(new f.win.Event("focus"));
  assert.ok(f.overlay(), "focus changes before the suspend do not end it");
  f.advance(3900);
  f.win.dispatchEvent(new f.win.Event("focus"));
  assert.ok(f.overlay(), "focus without having lost it: still held");
  f.win.dispatchEvent(new f.win.Event("blur")); f.win.dispatchEvent(new f.win.Event("focus"));
  assert.equal(f.overlay(), null, "focus back after the PC went away: gone");
});
