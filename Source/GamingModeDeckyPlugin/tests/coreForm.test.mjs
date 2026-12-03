import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

// Eternal Core Mark IV form (docs/eternal/CORE-UI.md, "Mark IV form"): the marks, the boot sequence and the
// screensaver's logic.
const stubs = { "./decky": { SP_REACT: React, DFL: {} } };
const geometry = loadTs("coreMarkGeometry.ts", stubs);
const art = loadTs("coreMarkArt.ts", stubs);
const marks = loadTs("coreMarks.tsx", stubs);
const timeline = loadTs("coreBootTimeline.ts", stubs);
const player = loadTs("coreBootPlayer.ts", stubs);
const boot = loadTs("coreBoot.ts", stubs);
const cards = loadTs("coreSaverCards.ts", stubs);
const look = loadTs("coreLookLocale.ts", stubs);
const saverContext = {}; saverContext.globalThis = saverContext; vm.createContext(saverContext);
vm.runInContext(readFileSync(new URL("../screensaver/logic.js", import.meta.url), "utf8"), saverContext);
const L = saverContext.CoreSaverLogic;

// ---------- marks ----------

test("the generated marks are up to date with the brand masters", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../tools/gen-core-marks.mjs", import.meta.url)), "--check"], { stdio: "pipe" });
});

test("the family: six branches, one lock, each with its own heart and (but Eternal) its world", () => {
  assert.deepEqual([...art.FAMILY_BRANCHES], ["eternal", "core", "aincrad", "log-pose", "netrunner", "jarvis"]);
  assert.equal(art.FAMILY_BRANCH_PARTS.eternal.world, "", "Eternal has no world");
  for (const branch of art.FAMILY_BRANCHES.slice(1)) assert.match(art.FAMILY_BRANCH_PARTS[branch].world, /r="8\.5" fill="#/);
  assert.deepEqual(geometry.FAMILY_COLOURS, { eternal: "#FF4FB4", core: "#E0314A", aincrad: "#8B6CFF", "log-pose": "#FF8A1F", netrunner: "#8CE43A", jarvis: "#39D0FF" });
  assert.equal(geometry.PLATINUM, "#D6DCE4"); assert.equal(geometry.NIGHT, "#0B0710");
  const p = geometry.orbitPoint(geometry.WORLD_T);
  assert.ok(Math.abs(p.x - 175.58) < 0.05 && Math.abs(p.y - 52.10) < 0.05, "Core's world sits on the measured orbit");
  assert.ok(geometry.isFront(Math.PI / 2) && !geometry.isFront(-Math.PI / 2));
});

test("ids are unique per instance, and the progress ring fills the orbit from Core's world", () => {
  const a = geometry.familyMarkBody("core", { id: "a" }), b = geometry.familyMarkBody("core", { id: "b" });
  assert.match(a, /id="ak"/); assert.match(b, /url\(#bk\)/); assert.doesNotMatch(b, /url\(#ak\)/);
  assert.equal(geometry.prefixIds('<g id="g"><rect fill="url(#g)"/></g>', "x-"), '<g id="x-g"><rect fill="url(#x-g)"/></g>');
  assert.equal(geometry.orbitDash(0.64), "64 36.01"); assert.equal(geometry.orbitDash(-1), "0 100.01"); assert.equal(geometry.orbitDash(NaN), "0 100.01"); assert.equal(geometry.orbitDash(2), "100 0.01");
  const ring = geometry.familyMarkBody("core", { id: "p", progress: 0.5 });
  assert.match(ring, /data-core-orbit-progress="0.5"/); assert.match(ring, /fill="#E0314A"/);
  assert.ok(ring.indexOf('mask="url(#pp)"') < ring.indexOf(art.FAMILY_LOCK.lock), "the far half fills under the lock");
  assert.match(geometry.orbitPath(), /^M175\.58,52\.1 A86,20 -16 0 1 /);
});

test("components: the emblem goes plain below 32 px; the lockup; OrbitProgress; the family row; About", () => {
  const small = renderToStaticMarkup(React.createElement(marks.CoreEmblem, { size: 24 }));
  const big = renderToStaticMarkup(React.createElement(marks.CoreEmblem, { size: 48 }));
  assert.match(small, /data-core-emblem="plain"/); assert.match(big, /data-core-emblem="orbit"/); assert.match(big, /viewBox="-6 -6 212 212"/);
  assert.match(renderToStaticMarkup(React.createElement(marks.CoreLockup, {})), /CORE<\/span>.*by Eternal/s);
  const progress = renderToStaticMarkup(React.createElement(marks.OrbitProgress, { progress: 0.64, label: "Updating Core" }));
  assert.match(progress, /role="progressbar"/); assert.match(progress, /aria-valuenow="64"/); assert.match(progress, /stroke-dasharray="64 36.01"/);
  assert.match(renderToStaticMarkup(React.createElement(marks.OrbitProgress, {})), /data-core-orbit-progress="busy"/);
  const row = renderToStaticMarkup(React.createElement(marks.FamilyRow, {}));
  assert.equal((row.match(/data-core-family=/g) ?? []).length, 6); assert.match(row, /data-core-family="core" data-core-family-highlight="1"/);
  const copy = look.coreLookCopy("en");
  const about = renderToStaticMarkup(React.createElement(marks.CoreAbout, { version: "3.4.3", copy: { title: "CORE", maker: copy.maker, tagline: copy.tagline, credit: copy.credit, family: copy.family, update: copy.update } }));
  assert.match(about, /data-core-about-mark=""[^>]*>Mark IV</); assert.match(about, /Update 3/); assert.match(about, /Playhub · Andrea Sgarro \(LoZazaMastro\)/);
  assert.deepEqual(geometry.markOf("3.4.2"), { mark: "Mark IV", update: 2 }); assert.deepEqual(geometry.markOf("v3.10.0"), { mark: "Mark X", update: 0 });
  assert.equal(geometry.markOf("2.9.1"), undefined); assert.equal(geometry.markOf(undefined), undefined);
});

// ---------- boot sequence ----------

test("the approved timing: 8.7 s in six beats; handoff 4 s; wake about 1.5 s", () => {
  assert.equal(timeline.bootDuration("full"), 8.7);
  assert.deepEqual(timeline.bootBeats("full").map(b => [b.name, b.duration]), [["glint", 0.9], ["eternal", 1.4], ["family", 1.6], ["dive", 0.8], ["core", 3], ["home", 1]]);
  assert.equal(timeline.bootDuration("handoff"), 4); assert.equal(timeline.bootDuration("wake"), 1.5);
  assert.equal(timeline.bootFrame("full", 0.5).beat, "glint"); assert.equal(timeline.bootFrame("full", 4.0).beat, "dive"); assert.equal(timeline.bootFrame("full", 8.0).beat, "home");
  assert.ok(timeline.bootFrame("full", 9).done && timeline.bootFrame("full", 9).home === 1);
});

test("the beats: glint on black, Eternal assembles, Core's world settles front, the dive ends crimson, Core ignites", () => {
  const glint = timeline.bootFrame("full", 0.6);
  assert.ok(glint.glint.alpha > 0.9 && glint.eternal.alpha === 0 && glint.crimson === 0);
  const eternal = timeline.bootFrame("full", 2.29);
  assert.ok(eternal.eternal.alpha > 0.99 && eternal.glint.alpha < 0.01 && eternal.streak.alpha < 0.01);
  assert.ok(timeline.bootFrame("full", 1.3).streak.alpha > 0.5, "the streak runs round the orbit");
  const settled = timeline.bootFrame("full", 3.899);
  assert.equal(settled.worlds[0].branch, "core"); assert.ok(Math.abs(Math.sin(settled.worlds[0].t) - 1) < 1e-3, "front and centre");
  assert.equal(settled.worlds.length, 5);
  assert.ok(timeline.bootFrame("full", 3.2).worlds.some(w => Math.sin(w.t) < 0), "some ride behind the lock");
  const dived = timeline.bootFrame("full", 4.699);
  assert.ok(dived.crimson > 0.99 && dived.camera.scale > 14 && dived.camera.focus === "front");
  const dark = timeline.bootFrame("full", 4.75);
  assert.ok(dark.core.sweep === 0 && dark.core.ignite === 0 && dark.crimson > 0.9, "out of the crimson, reactor dark");
  const sweep = timeline.bootFrame("full", 5.9);
  assert.ok(sweep.core.sweep > 0.3 && sweep.core.sweep < 1 && sweep.core.ignite === 0, "the blades light in a sweep");
  assert.ok(timeline.bootFrame("full", 6.4).core.flash > 0.5, "the core ignites white-hot");
  const full = timeline.bootFrame("full", 7.5);
  assert.ok(full.core.ignite === 1 && full.core.flood === 1 && full.core.breath > 0, "light floods the stem; one breath");
});

test("every hand-off flows: no jump between frames, in every variant", () => {
  for (const variant of ["full", "handoff", "wake"]) for (const reduced of [false, true]) {
    const end = timeline.bootDuration(variant, reduced), step = 1 / 120;
    for (let t = 0; t < end; t += step) {
      const a = timeline.bootFrame(variant, t, reduced), b = timeline.bootFrame(variant, t + step, reduced);
      for (const key of ["crimson", "stars", "home"]) assert.ok(Math.abs(a[key] - b[key]) < 0.2, `${variant}${reduced ? " reduced" : ""} ${key} at ${t.toFixed(3)}`);
      // What shows: a mark behind full crimson is not seen (the dive hands Core's mark over under the crimson).
      const seen = f => [f.eternal.alpha * (1 - f.crimson), f.core.alpha * (1 - f.crimson)];
      const [ea, ca] = seen(a), [eb, cb] = seen(b);
      assert.ok(Math.abs(ea - eb) < 0.2 && Math.abs(ca - cb) < 0.2, `${variant} alpha at ${t.toFixed(3)}`);
      // A visible Core mark never changes size in a jump (the dark frame used to stand larger than the lit ones).
      if (ca > 0.01 && cb > 0.01) assert.ok(Math.abs(a.core.scale - b.core.scale) < 0.01, `${variant} core size at ${t.toFixed(3)}`);
      // A visible zoom is one continuous move.
      if (a.crimson < 1 && b.crimson < 1 && a.beat === b.beat) assert.ok(b.camera.scale / a.camera.scale < 1.25, `${variant} camera at ${t.toFixed(3)}`);
    }
  }
});

// 3.4.3 review of the rendered frames (docs/eternal/brand/mockups/3.4.3): boot-4 ended pale pink, and boot-5 stood the
// mark larger and off to one side of boots 6 to 8.
test("the dive ends inside Core's world on solid crimson, the same frame in the agent's prelude and the plugin", () => {
  const diveStart = 3.9, diveEnd = 4.7;
  for (let t = diveStart + 0.8 * timeline.DIVE_CRIMSON_FULL; t < diveEnd; t += 0.005) {
    assert.equal(timeline.bootFrame("full", t).crimson, 1, `solid crimson at ${t.toFixed(3)}`);
  }
  const last = timeline.bootFrame("full", diveEnd - 1e-6);
  assert.ok(Math.abs(last.camera.scale - timeline.DIVE_ZOOM) < 1e-3 && last.camera.focus === "front");
  // Core's world (radius 7 at the orbit's front) covers the whole scene from where it sits: the dive is "into" it.
  const front = geometry.orbitPoint(Math.PI / 2), vb = player.BOOT_VIEWBOX;
  const corner = Math.max(...[[vb.x, vb.y], [vb.x + vb.width, vb.y], [vb.x, vb.y + vb.height], [vb.x + vb.width, vb.y + vb.height]]
    .map(([x, y]) => Math.hypot(x - front.x, y - front.y)));
  assert.ok(7 * timeline.DIVE_ZOOM > corner, `the world (${7 * timeline.DIVE_ZOOM}) covers the farthest corner (${corner.toFixed(1)})`);
  assert.equal(geometry.CRIMSON, "#E0314A");
  // The drawn frame: the veil is fully opaque and #E0314A.
  const host = new JSDOM("<!doctype html><body></body>").window.document.createElement("div");
  host.innerHTML = player.bootSceneMarkup();
  player.drawBootFrame(host, last);
  const veil = host.querySelector('[data-boot="crimson"]');
  assert.equal(veil.getAttribute("opacity"), "1.000"); assert.equal(veil.getAttribute("fill"), "#E0314A");
  // The handoff's held frame and its first frame are that same solid crimson.
  assert.equal(timeline.bootFrame("handoff", 0).crimson, 1);
  // The agent's prelude uses the very same numbers and curves (BootPreludeTimeline.cs), so the hand-over cannot flash.
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/BootPreludeTimeline.cs", import.meta.url), "utf8");
  const m = /DiveZoom = ([\d.]+), DiveCrimsonStart = ([\d.]+), DiveCrimsonFull = ([\d.]+);/.exec(agent);
  assert.ok(m, "the agent declares the dive's numbers");
  assert.deepEqual(m.slice(1).map(Number), [timeline.DIVE_ZOOM, timeline.DIVE_CRIMSON_START, timeline.DIVE_CRIMSON_FULL]);
  assert.match(agent, /DiveCamera\(double u\) => Math\.Pow\(DiveZoom, Ease\(u\)\);/);
  assert.match(agent, /DiveCrimson\(double u\) => Ease\(\(u - DiveCrimsonStart\) \/ \(DiveCrimsonFull - DiveCrimsonStart\)\);/);
  assert.match(agent, /Worlds\(front, 1, 1 - Ease\(u \/ 0\.45\)\), DiveCamera\(u\), DiveCrimson\(u\)\)/);
  const visual = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/BootSequenceVisual.cs", import.meta.url), "utf8");
  assert.match(visual, /CoreCrimson = Color\.FromRgb\(0xE0, 0x31, 0x4A\)/);
  assert.match(visual, /yield return to;/, "the splash's last key frame is the dive's last frame");
});

test("the Core beat keeps one position and one size from its first frame: no jump between dark, sweep, ignite, full", () => {
  for (const variant of ["full", "handoff", "wake"]) {
    const beat = timeline.bootBeats(variant).find(b => b.name === "core");
    const transforms = new Set();
    const host = new JSDOM("<!doctype html><body></body>").window.document.createElement("div");
    host.innerHTML = player.bootSceneMarkup();
    for (let t = beat.start; t < beat.start + beat.duration; t += 1 / 120) {
      const f = timeline.bootFrame(variant, t);
      assert.equal(f.core.scale, 1, `${variant} core scale at ${t.toFixed(3)}`);
      player.drawBootFrame(host, { ...f, core: { ...f.core, breath: 0 } });
      transforms.add(host.querySelector('[data-boot="core"]').getAttribute("transform"));
    }
    assert.equal(transforms.size, 1, `${variant}: one place for Core's mark through the whole beat`);
  }
  // The rendered key frames (tools/render-core-frames.mjs): boot-5 (dark) stands exactly where 6 to 8 stand.
  const at = t => timeline.bootFrame("full", t).core.scale;
  assert.deepEqual([5.2, 5.9, 6.45].map(at), [1, 1, 1]);
  assert.ok(Math.abs(at(7.4) - 1) < 1e-9);
  // Into Home the mark shrinks continuously from that same size.
  for (let t = 7.7; t + 1 / 120 < 8.7; t += 1 / 120) {
    const a = timeline.bootFrame("full", t).core.scale, b = timeline.bootFrame("full", t + 1 / 120).core.scale;
    assert.ok(Math.abs(a - b) < 0.01, `home at ${t.toFixed(3)}`);
  }
  assert.equal(timeline.bootFrame("full", 7.7).core.scale, 1);
});

test("handoff starts from the agent's crimson; wake starts from black; reduced motion has no movement", () => {
  const h = timeline.bootFrame("handoff", 0);
  assert.ok(h.crimson === 1 && h.core.alpha === 1);
  const w = timeline.bootFrame("wake", 0);
  assert.ok(w.crimson === 0 && w.core.alpha === 0);
  for (let t = 0; t < timeline.bootDuration("full", true); t += 0.05) {
    const f = timeline.bootFrame("full", t, true);
    assert.ok(f.camera.scale === 1 && f.eternal.rise === 0 && f.worlds.length === 0 && f.streak === null, `still at ${t}`);
  }
  assert.ok(timeline.bootDuration("full", true) < 3.5 && timeline.bootDuration("wake", true) <= 1.0);
  assert.deepEqual(timeline.skipPlan("full", 3), { from: 3, fade: 0.25 }); assert.deepEqual(timeline.skipPlan("full", 99), { from: 8.7, fade: 0 });
});

function playerDom() {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
  let now = 0; const queue = [];
  return { dom, doc: dom.window.document, now: () => now, raf: fn => { queue.push(fn); return queue.length; }, cancelRaf: () => {},
    advance(ms) { now += ms; const run = queue.splice(0); for (const fn of run) fn(now); } };
}

test("the player: one overlay from the SVG layers, frames drawn, removed at the end", async () => {
  const p = playerDom();
  const played = player.playBoot("full", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false });
  const overlay = p.doc.getElementById(player.BOOT_OVERLAY_ID);
  assert.ok(overlay); assert.match(overlay.innerHTML, /viewBox="-255.6 -96 711.1 400"/);
  assert.equal(overlay.querySelectorAll("[data-boot-blade]").length, 6);
  for (let i = 0; i < 7.4 * 60; i++) p.advance(1000 / 60);
  assert.equal(overlay.querySelector('[data-boot="crimson"]').getAttribute("opacity"), "0.000");
  assert.notEqual(overlay.querySelector('[data-boot="hot"]').getAttribute("fill"), "#3e0510", "the core is lit by now");
  for (let i = 0; i < 2 * 60; i++) p.advance(1000 / 60);
  assert.equal(await played.done, "finished");
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID), null);
  // The blades light clockwise from twelve o'clock: their order covers the circle.
  assert.deepEqual([...player.BLADE_ORDER].map(v => v >= 0 && v < 1), [true, true, true, true, true, true]);
  assert.equal(player.bladeLight(0, 0.5), 0); assert.equal(player.bladeLight(1, 0.5), 1);
});

test("any button skips: a short fade, then the overlay is gone", async () => {
  const p = playerDom();
  const played = player.playBoot("full", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false });
  p.advance(500);
  p.doc.dispatchEvent(new p.dom.window.KeyboardEvent("keydown", { key: "Enter" }));
  for (let i = 0; i < 20; i++) p.advance(20);
  assert.equal(await played.done, "skipped");
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID), null);
});

test("handoff holds crimson until the agent has stepped aside, then plays Core and Home", async () => {
  const p = playerDom();
  let ready = false;
  const played = player.playBoot("handoff", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false, ready: () => ready });
  const crimson = () => p.doc.querySelector('[data-boot="crimson"]').getAttribute("opacity");
  for (let i = 0; i < 100; i++) p.advance(20);
  assert.equal(crimson(), "1.000", "held");
  ready = true;
  for (let i = 0; i < 60; i++) p.advance(20);
  assert.ok(Number(crimson()) < 1, "out of the crimson");
  for (let i = 0; i < 200; i++) p.advance(20);
  assert.equal(await played.done, "finished");
  const q = playerDom();
  const timed = player.playBoot("handoff", { doc: q.doc, now: q.now, raf: q.raf, cancelRaf: q.cancelRaf, reduced: false, ready: () => false, maxHoldMs: 1000 });
  for (let i = 0; i < 80; i++) q.advance(20);
  assert.equal(await timed.done, "skipped", "never handed off: it fades away on its own");
});

test("cues: a boot cue plays the handoff once, a wake cue the wake beat, a skip nothing", async () => {
  const seen = new Set();
  assert.equal(boot.cueAction({ kind: "boot", id: "1", state: "prelude", ageMs: 1 }, seen), "handoff");
  assert.equal(boot.cueAction({ kind: "wake", id: "2", state: "handedOff", ageMs: 1 }, seen), "wake");
  assert.equal(boot.cueAction({ kind: "boot", id: "3", state: "skipped", ageMs: 1 }, seen), null);
  seen.add("1"); assert.equal(boot.cueAction({ kind: "boot", id: "1", state: "handedOff", ageMs: 1 }, seen), null, "never twice");
  assert.equal(boot.cueAction(null, seen), null);
  // installCoreBoot reads the cue and plays the wake beat on the document it is given.
  const p = playerDom(); const logs = [];
  const stop = boot.installCoreBoot({ cue: async () => ({ kind: "wake", id: "w", state: "handedOff", ageMs: 10 }), doc: () => p.doc, every: () => () => {}, seen: new Set(), log: line => logs.push(line) });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID)?.getAttribute("data-core-boot"), "wake");
  stop();
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID), null, "stopped with the plugin");
});

// ---------- screensaver ----------

test("bounce physics: the emblem stays inside, reflects off walls, and each hit takes the next family colour", () => {
  const s = L.createBounce(1920, 1080, 216, 42), colours = [];
  for (let i = 0; i < 20000; i++) {
    const hit = L.stepBounce(s, 1 / 30, 216);
    assert.ok(s.x >= s.hx - 1e-9 && s.x <= 1920 - s.hx + 1e-9 && s.y >= s.hy - 1e-9 && s.y <= 1080 - s.hy + 1e-9);
    if (hit.hit) colours.push(hit.colour);
  }
  assert.ok(colours.length > 50);
  assert.deepEqual(colours.slice(0, 5), ["#8B6CFF", "#FF8A1F", "#8CE43A", "#39D0FF", "#E0314A"], "crimson, purple, tangerine, green, cyan, round again");
  const wall = { x: 500, y: 500, vx: -1, vy: 0.2, width: 1000, height: 1000, hx: 100, hy: 70, colour: 0, corners: 0 };
  L.stepBounce(wall, 1, 1000);
  assert.ok(wall.vx > 0 && wall.x === 100, "reflects off the left wall");
});

test("corners: both walls at once, or one wall within the slop of the other, count; a plain wall does not", () => {
  const corner = { x: 110, y: 80, vx: -1, vy: -1, width: 1000, height: 800, hx: 100, hy: 70, colour: 0, corners: 0 };
  assert.equal(L.stepBounce(corner, 0.1, 200).corner, true); assert.equal(corner.corners, 1);
  const near = { x: 104, y: 500, vx: -1, vy: 0, width: 1000, height: 800, hx: 100, hy: 70, colour: 0, corners: 0 };
  near.y = 70 + L.CORNER_SLOP - 1;
  assert.equal(L.stepBounce(near, 0.1, 100).corner, true, "a near miss within the slop");
  const plain = { x: 104, y: 400, vx: -1, vy: 0, width: 1000, height: 800, hx: 100, hy: 70, colour: 0, corners: 0 };
  assert.deepEqual([L.stepBounce(plain, 0.1, 100).corner, plain.corners], [false, 0]);
});

test("burn-in: full, then dim after 10 min, black from 30 min; drift never stands still", () => {
  assert.equal(L.brightness(0), 1); assert.equal(L.brightness(10 * 60e3), 1);
  assert.ok(Math.abs(L.brightness(10.5 * 60e3) - 0.7) < 1e-9); assert.equal(L.brightness(20 * 60e3), 0.4);
  assert.equal(L.brightness(31 * 60e3), 0); assert.equal(L.brightness(10 * 3600e3), 0);
  const a = L.drift(0, 14, 1), b = L.drift(60e3, 14, 1);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 1, "moves within a minute");
  for (let t = 0; t < 3600e3; t += 60e3) { const d = L.drift(t, 14, 1); assert.ok(Math.abs(d.x) <= 14 && Math.abs(d.y) <= 14); }
});

test("cards: none at first, one at a time with fades, in turn; Orbit's worlds circle in family order", () => {
  const list = [{ title: "A" }, { title: "B" }, { title: "" }];
  assert.equal(L.cardAt(5000, list), null);
  const first = L.cardAt(L.CARD.FIRST + 500, list); assert.equal(first.card.title, "A"); assert.ok(first.alpha > 0.4 && first.alpha < 0.6);
  assert.equal(L.cardAt(L.CARD.FIRST + 4000, list).alpha, 1);
  assert.equal(L.cardAt(L.CARD.FIRST + L.CARD.SHOW + 100, list), null, "a gap between cards");
  assert.equal(L.cardAt(L.CARD.FIRST + L.CARD.SHOW + L.CARD.GAP + 4000, list).card.title, "B");
  assert.equal(L.cardAt(L.CARD.FIRST + 4000, []), null);
  const worlds = L.orbitWorlds(0, 40);
  assert.equal(JSON.stringify(worlds.map(w => w.colour)), JSON.stringify(["#E0314A", "#8B6CFF", "#FF8A1F", "#8CE43A", "#39D0FF"]));
  assert.ok(worlds[0].front, "Core's world starts in front");
  assert.notEqual(L.orbitWorlds(10, 40)[0].t, worlds[0].t);
  assert.equal(L.mode("orbit"), "orbit"); assert.equal(L.mode("dvd"), "bounce");
});

test("the plugin's cards: Awesome Mix, Jarvis and a recent game; unsafe images dropped; the mode setting", () => {
  const labels = { nowPlaying: "Now playing", jarvis: "Jarvis", recentGame: "Recently played" };
  const now = Date.UTC(2026, 11, 3);
  const list = cards.saverCards({
    nowPlaying: { title: "Mr. Blue Sky", artist: "ELO", art: "javascript:alert(1)" },
    notices: [{ title: "Door unlocked", body: "Front door" }, { title: "Two" }, { title: "Three" }],
    apps: [{ appid: 10, display_name: "Old", rt_last_time_played: now / 1000 - 90 * 86400 }, { appid: 20, display_name: "Hades", rt_last_time_played: now / 1000 - 3600 }],
    store: {}, now }, labels);
  assert.deepEqual(list.map(c => c.kind), ["Now playing", "Jarvis", "Jarvis", "Recently played"]);
  assert.equal(list[0].image, undefined, "only https images");
  assert.equal(list[3].title, "Hades"); assert.match(list[3].image, /^https:\/\/steamloopback\.host\//);
  assert.deepEqual(cards.saverCards({ nowPlaying: { title: "Paused", playing: false } }, labels), []);
  const store = new Map(); const setting = cards.createSaverModeSetting(() => ({ getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }));
  assert.equal(setting.get(), "bounce", "the DVD theme is the default");
  let heard = 0; setting.subscribe(() => heard++); setting.set("orbit");
  assert.equal(setting.get(), "orbit"); assert.equal(heard, 1); assert.equal(store.get(cards.SAVER_MODE_KEY), "orbit");
  assert.equal(cards.normalizeSaverMode("anything"), "bounce");
});

test("Look's text in Core's 12 languages; the Playhub credit stays in every one", () => {
  assert.deepEqual(look.coreLookLanguages, ["en", "it", "es", "fr", "de", "pt", "uk", "ru", "zh", "ja", "ko", "hi"]);
  const keys = Object.keys(look.coreLookCopy("en")).sort();
  for (const language of look.coreLookLanguages) {
    const copy = look.coreLookCopy(language);
    assert.deepEqual(Object.keys(copy).sort(), keys, language);
    for (const key of keys) assert.ok(copy[key].trim(), `${language}.${key}`);
    assert.match(copy.credit, /Playhub · Andrea Sgarro \(LoZazaMastro\)/, language);
    assert.match(copy.update, /\{n\}/, language);
  }
  assert.equal(look.coreLookCopy("ua").bounce, look.coreLookCopy("uk").bounce);
  assert.equal(look.coreLookCopy("xx").bounce, "Bounce");
});

test("the screensaver ships its logic, the marks and Core's face; the backend installs all of them", () => {
  const html = readFileSync(new URL("../screensaver/index.html", import.meta.url), "utf8");
  assert.ok(html.indexOf('src="logic.js"') < html.indexOf('src="marks.js"') && html.indexOf('src="marks.js"') < html.indexOf('src="main.js"'));
  const main = readFileSync(new URL("../main.py", import.meta.url), "utf8");
  assert.match(main, /for name in \("index\.html", "logic\.js", "marks\.js", "main\.js", "core-display\.woff"\):/);
  assert.match(main, /async def core_boot_cue\(self\):/); assert.match(main, /async def core_about\(self\):/);
});
