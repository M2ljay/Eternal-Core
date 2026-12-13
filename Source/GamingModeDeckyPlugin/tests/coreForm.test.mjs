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
const sound = loadTs("coreBootSound.ts", stubs);
const starfieldModule = loadTs("coreStarfield.ts", stubs);
const saverContext = {}; saverContext.globalThis = saverContext; vm.createContext(saverContext);
vm.runInContext(readFileSync(new URL("../screensaver/logic.js", import.meta.url), "utf8"), saverContext);
const L = saverContext.CoreSaverLogic;

// ---------- marks (3.4.6: the 2.5D family, generated from Vonn's family sheets) ----------

test("the generated marks are up to date with the brand masters", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../tools/gen-core-marks.mjs", import.meta.url)), "--check"], { stdio: "pipe" });
});

test("the family (Mark V): seven branches, brand master v6.3 tokens, keyhole and orb masters, micro below 64 px", () => {
  assert.deepEqual([...art.FAMILY_BRANCHES], ["eternal", "core", "aincrad", "sunny", "netrunner", "jarvis", "latveria"]);
  assert.deepEqual(geometry.FAMILY_COLOURS, { eternal: "#FF4FB4", core: "#E0314A", aincrad: "#B44CFF", sunny: "#FF7A1A", netrunner: "#D9F23A", jarvis: "#22B8FF", latveria: "#2EA043" });
  assert.deepEqual(Object.values(geometry.FAMILY_NAMES), ["Eternal", "Core", "Aincrad", "Sunny", "Netrunner", "Jarvis", "Latveria"]);
  assert.equal(art.FAMILY_INFO.eternal.world, false, "Eternal has no world, by design");
  for (const branch of art.FAMILY_BRANCHES) {
    const e = art.FAMILY_EMBLEMS[branch], lock = geometry.familyMarkSvg(branch, { id: "" });
    for (const v of ["hero", "flat", "mono", "alone", "micro"]) assert.match(e[v], /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="256" height="256" viewBox="0 0 256 256">/, `${branch} ${v}: standalone`);
    assert.match(e.hero, new RegExp(`stroke="url\\(#${branch}-hero-outer\\)"`), `${branch} hero: chrome bezel, ids by branch and variant`);
    assert.match(e.hero, /rotate\(-19\.5 128 146\)/, `${branch}: the orb's ring at -19.5 degrees`);
    assert.doesNotMatch(e.flat + e.mono + e.alone + e.micro, /Gradient/, `${branch}: Flat, Mono, Alone and Micro carry no gradients`);
    assert.doesNotMatch(e.alone + e.micro, /orbit-back|orbit-front/, `${branch}: Alone and Micro have no ring`);
    assert.match(e.micro, /stroke-width="18"/, `${branch} micro: the heavier bezel`);
    assert.match(lock, /viewBox="0 0 256 256"/); assert.match(lock, /-26\.76/, "the keyhole's orbit at -26.76 degrees");
    for (const id of ["orbit-back", "stem-glow", "keyhole-frame", "heart", "orbit-front", "world"]) assert.ok(lock.includes(`<g id="${id}"`), `${branch}: the locked layer #${id}`);
    assert.match(lock, /M 111\.35 138\.32 A 43\.62 43\.62 0 1 1 144\.65 138\.32 L 162\.34 217\.53 L 93\.66 217\.53 Z/, `${branch}: the locked opening`);
    assert.equal(/<g id="world"><circle cx="223\.4" cy="97\.71" r="15\.3" fill="#000000"\/>/.test(lock), art.FAMILY_INFO[branch].world, `${branch}: world on the orbit only where it has one`);
  }
  assert.match(geometry.familyMarkSvg("eternal", { id: "" }), /<g id="world"><\/g>/, "Eternal's world layer is empty, by design");
  assert.match(art.FAMILY_HEARTS.core.hero, /#4A1120[\s\S]*#E0314A[\s\S]*#FF5C77/, "Core's reactor: dark chamber, crimson blades, rose core ring");
  assert.equal((art.FAMILY_HEARTS.jarvis.flat.match(/<rect /g) ?? []).length >= 5, true, "Jarvis: the voice bars");
  assert.equal(art.ALONE_BELOW_PX, 64);
  assert.equal(geometry.emblemStyleAt("hero", 63), "micro"); assert.equal(geometry.emblemStyleAt("hero", 64), "hero"); assert.equal(geometry.emblemStyleAt("mono", 16), "mono");
});

test("ids are unique per instance, and the update ring (v6) sweeps the front half, then the back", () => {
  const a = geometry.familyMarkSvg("core", { id: "a-" }), b = geometry.familyMarkSvg("core", { id: "b-" });
  assert.match(a, /id="a-core-keyhole-hero-outer"/); assert.match(b, /url\(#b-core-keyhole-hero-outer\)/); assert.doesNotMatch(b, /url\(#a-/);
  // Different branches and variants never share a defs id, even without an instance prefix.
  const ids = svg => [...svg.matchAll(/<(?:linearGradient|radialGradient|mask|clipPath)[^>]* id="([^"]+)"/g)].map(m => m[1]);
  const every = art.FAMILY_BRANCHES.flatMap(br => [...Object.values(art.FAMILY_EMBLEMS[br]), ...Object.values(art.FAMILY_KEYHOLES[br]), geometry.familyMarkSvg(br, { id: "" })].flatMap(ids));
  assert.equal(new Set(every).size, every.length, "no defs id is shared across branches and variants");
  assert.equal(geometry.prefixIds('<g id="g"><rect fill="url(#g)"/></g>', "x-"), '<g id="x-g"><rect fill="url(#x-g)"/></g>');
  assert.equal(geometry.orbitDash(0.64), "64 36.01"); assert.equal(geometry.orbitDash(-1), "0 100.01"); assert.equal(geometry.orbitDash(NaN), "0 100.01"); assert.equal(geometry.orbitDash(2), "100 0.01");
  const w = geometry.orbitPoint(geometry.WORLD_T);
  assert.ok(Math.hypot(w.x - geometry.WORLD.x, w.y - geometry.WORLD.y) < 3, "Core's world rides the orbit's tube");
  assert.deepEqual(geometry.ringSpans(0.3), [{ front: true, start: 0, length: 149.1 }], "30%: front half only");
  assert.deepEqual(geometry.ringSpans(0.65), [{ front: true, start: 0, length: 248.5 }, { front: false, start: 0, length: 74.55 }], "65%: front full, back 30%");
  assert.deepEqual(geometry.ringSpans(0.18, 0.4), [{ front: true, start: 198.8, length: 49.7 }, { front: false, start: 0, length: 39.76 }], "unknown: a short arc across the halves");
  const ring = geometry.familyMarkSvg("core", { id: "p-", progress: 0.65 });
  assert.match(ring, /data-core-orbit-progress="0.65"/);
  assert.equal((ring.match(/stroke="#E0314A" stroke-width="6"/g) ?? []).length, 2, "both halves carry crimson");
  const frameAt = ring.indexOf('<g id="p-keyhole-frame">');
  assert.ok(ring.indexOf('stroke="#E0314A"') < frameAt && ring.lastIndexOf('stroke="#E0314A"') > frameAt, "the back half under the keyhole, the front over it");
  assert.ok(ring.lastIndexOf('<g id="p-world">') > ring.lastIndexOf('stroke="#E0314A"'), "the world always on top");
  const none = geometry.familyMarkSvg("core", { id: "n-", progress: 0 });
  assert.doesNotMatch(none, /stroke="#E0314A" stroke-width="6"/); assert.match(none, /<g id="n-orbit-back"/, "the chrome track stays whole at 0%");
});

test("components: the micro orb below 64 px; OrbitProgress; the family row; About with the CORE BY ETERNAL lockup", () => {
  const small = renderToStaticMarkup(React.createElement(marks.CoreEmblem, { size: 40 }));
  const big = renderToStaticMarkup(React.createElement(marks.CoreEmblem, { size: 64 }));
  assert.match(small, /data-core-emblem="micro"/); assert.match(big, /data-core-emblem="orbit"/); assert.match(big, /viewBox="0 0 256 256"/);
  assert.doesNotMatch(small, /orbit-back/, "Micro: no ring");
  assert.match(renderToStaticMarkup(React.createElement(marks.CoreEmblem, { size: 64, branch: "jarvis", variant: "flat" })), /data-core-emblem="flat"/);
  assert.match(renderToStaticMarkup(React.createElement(marks.SmallFamilyMark, { branch: "jarvis", size: 24 })), /data-core-emblem="micro"/);
  const progress = renderToStaticMarkup(React.createElement(marks.OrbitProgress, { progress: 0.64, label: "Updating Core" }));
  assert.match(progress, /role="progressbar"/); assert.match(progress, /aria-valuenow="64"/); assert.match(progress, /data-core-orbit-dash="64 36.01"/); assert.match(progress, /aspect-ratio:1 \/ 1/);
  assert.match(renderToStaticMarkup(React.createElement(marks.OrbitProgress, {})), /data-core-orbit-progress="busy"/);
  const row = renderToStaticMarkup(React.createElement(marks.FamilyRow, {}));
  assert.equal((row.match(/data-core-family=/g) ?? []).length, 7); assert.match(row, /data-core-family="core" data-core-family-highlight="1"/);
  const copy = look.coreLookCopy("en");
  const about = renderToStaticMarkup(React.createElement(marks.CoreAbout, { version: "3.5.0", copy: { title: "CORE", maker: copy.maker, tagline: copy.tagline, credit: copy.credit, family: copy.family, update: copy.update } }));
  assert.match(about, /data-core-about-mark=""[^>]*>Mark V</); assert.match(about, /Update 0/); assert.match(about, /Playhub · Andrea Sgarro \(LoZazaMastro\)/);
  assert.match(about, /data-core-brand-wordmark="coreByEternal"/, "About's title is the CORE BY ETERNAL lockup");
  assert.doesNotMatch(about, /data-core-maker=/, "the lockup carries the maker: no separate maker line");
  assert.doesNotMatch(about, /data-core-family-mark=|data-core-family-row=/, "no family mark and no family row in About");
  assert.match(renderToStaticMarkup(React.createElement(marks.MakerLine, { maker: "by Eternal" })), /data-core-brand-wordmark="eternal"/, "the maker line is the ETERNAL wordmark");
  assert.deepEqual(geometry.markOf("3.4.2"), { mark: "Mark IV", update: 2 }); assert.deepEqual(geometry.markOf("v3.10.0"), { mark: "Mark X", update: 0 });
  assert.equal(geometry.markOf("2.9.1"), undefined); assert.equal(geometry.markOf(undefined), undefined);
});

// ---------- boot sequence (3.4.6: the master's renderBoot, 6.6 s) ----------

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
test("the master's timing: 6.6 s; handoff from 0.42 s; wake about 1.7 s; the stage is 1600 x 900", () => {
  assert.equal(timeline.bootDuration("full"), 6.6); assert.equal(timeline.HANDOFF_AT, 0.42);
  assert.equal(timeline.bootDuration("handoff"), 6.18); assert.equal(timeline.bootDuration("wake"), 1.7);
  assert.deepEqual(player.BOOT_VIEWBOX, { x: 0, y: 0, width: 1600, height: 900 });
  assert.ok(timeline.bootFrame("full", 6.7).done && !timeline.bootFrame("full", 6.5).done);
  // The handoff's clock runs on the master's from HANDOFF_AT: its frame t is the full frame HANDOFF_AT + t.
  for (const t of [0, 0.3, 1.5, 3, 5.9]) assert.deepEqual({ ...timeline.bootFrame("handoff", t), time: 0 }, { ...timeline.bootFrame("full", t + 0.42), time: 0 });
});

test("the beats, number for number: spark, Eternal, worlds, light-arc, ignition, zoom, wordmark, Home", () => {
  const f = t => timeline.bootFrame("full", t);
  assert.equal(f(0).spark.opacity, 0); assert.ok(near(f(0.34).spark.opacity, 1) && near(f(0.34).spark.rotate, 14), "spark in (easeOutExpo), turned 14 degrees");
  assert.ok(f(0.68).spark.opacity < 1e-9 && near(f(0.68).spark.rotate, 42), "pinched to the centre");
  assert.equal(f(0.56).keyhole.opacity, 0); assert.ok(near(f(0.56).keyhole.y, 14) && near(f(1.12).keyhole.y, 0) && near(f(1.12).keyhole.opacity, 1), "the keyhole rises 14 px");
  assert.equal(f(0.66).orbitDraw, 0); assert.ok(near(f(1.36).orbitDraw, 1), "the orbit sweeps in");
  assert.ok(near(f(1.22).eternalHeart.opacity, 1) && near(f(3.05).eternalHeart.opacity, 0), "Eternal's diamond glints in, and gives way");
  const worlds = f(1.45 + 0.06 * 2 + 0.27).worlds;
  assert.equal(worlds.length, 6); assert.ok(worlds[2].opacity > 0.99 && worlds[4].opacity < 0.99, "they stagger in 60 ms apart");
  const a = f(1.48).worlds[1], b = f(2.75).worlds[1], start = timeline.orbitPoint(37), end = timeline.orbitPoint(64);
  assert.ok(near(a.x, start.x, 1e-6) && near(b.x, end.x, 1e-6), "and glide 27 degrees");
  assert.ok(f(2.66).worlds.slice(1).every(w => w.opacity < 1e-9) && f(2.66).worlds[0].opacity > 0.99, "the five others fade by 2.65 s; Core's stays");
  assert.ok(f(2.57).pulse.opacity === 0 && f(2.83).pulse.opacity > 0.99 && f(3.11).pulse.opacity === 0, "the light-arc 2.58-3.08 s");
  assert.ok(f(2.88).heart.opacity === 0 && near(f(3.45).heart.opacity, 1), "the heart ignites 2.88-3.45 s");
  assert.ok(f(3.2).heart.scale > 1.68, "with an easeOutBack pop");
  assert.ok(near(f(3.55).lock.scale, 1) && near(f(4.75).lock.scale, 1.88) && near(f(4.75).lock.pivotY, 388), "the zoom: 1 to 1.88 about the head");
  assert.ok(near(f(4.35).shell, 0) && near(f(3.65).shell, 1), "the keyhole and family orbit fade 3.65-4.35 s");
  assert.ok(f(3.82).bezel === 0 && near(f(4.55).bezel, 1) && f(4.05).heroOrbit === 0 && near(f(4.72).heroOrbit, 1), "hero bezel and orbit emerge");
  assert.ok(f(4.6).heart.scale !== f(4.9).heart.scale && near(f(4.75).heart.scale / timeline.HEART_ON_HERO, 1 + 0.03 * Math.sin(0.15 * 3.8)), "breathing after 4.6 s");
  assert.ok(f(4.35).wordmark.opacity === 0 && near(f(4.95).wordmark.opacity, 1) && near(f(4.35).wordmark.tracking, 0.48) && near(f(5.05).wordmark.tracking, 0.34), "CORE 4.35-4.95 s, 0.48em to 0.34em");
  assert.ok(near(f(6.56).lock.opacity, 0) && near(f(6.56).lock.scale, 1.88 * 0.92), "the emblem recedes 8% and fades by 6.56 s");
  assert.ok(f(6.02).home.opacity === 0 && near(f(6.02).home.y, 18) && near(f(6.6).home.opacity, 1) && near(f(6.6).home.y, 0), "Home slides up 18 px, 6.02-6.60 s");
  assert.deepEqual(timeline.BOOT_CUES.map(c => [c.name, c.at]), [["spark", 0.05], ["eternal", 0.62], ["family", 2.2], ["ignite", 3.05]]);
  assert.deepEqual(timeline.cuesBetween("full", -1, 6.6), ["spark", "eternal", "family", "ignite"]);
  assert.deepEqual(timeline.cuesBetween("handoff", -1, 6.18), ["eternal", "family", "ignite"], "the agent played the spark");
});

test("one continuous frame: no jump between frames, in every variant", () => {
  for (const variant of ["full", "handoff", "wake"]) for (const reduced of [false, true]) {
    const end = timeline.bootDuration(variant, reduced), step = 1 / 120;
    for (let t = 0; t < end; t += step) {
      const a = timeline.bootFrame(variant, t, reduced), b = timeline.bootFrame(variant, t + step, reduced);
      // (The master shows the family orbit once its sweep passes 1%: a jump of an invisible dash, so it is judged with it.)
      assert.ok(Math.abs(a.orbitShown * a.orbitDraw - b.orbitShown * b.orbitDraw) < 0.2, `${variant} orbit at ${t.toFixed(3)}`);
      for (const key of ["backdrop", "shell", "bezel", "heroOrbit"]) assert.ok(Math.abs(a[key] - b[key]) < 0.2, `${variant}${reduced ? " reduced" : ""} ${key} at ${t.toFixed(3)}`);
      for (const [k, sub] of [["lock", "opacity"], ["lock", "scale"], ["heart", "opacity"], ["wordmark", "opacity"], ["home", "opacity"], ["keyhole", "opacity"], ["eternalHeart", "opacity"]])
        assert.ok(Math.abs(a[k][sub] - b[k][sub]) < 0.2, `${variant}${reduced ? " reduced" : ""} ${k}.${sub} at ${t.toFixed(3)}`);
      if (reduced) assert.ok(a.keyhole.y === 0 && a.spark.scale === 1 * (a.spark.opacity > 0 ? 1 : a.spark.scale), `${variant} reduced: no movement`);
    }
  }
});

test("the hand-over is invisible: the agent's held frame is the plugin's first, drawn from the same numbers and stars", () => {
  const held = timeline.bootFrame("handoff", 0), full = timeline.bootFrame("full", 0.42);
  assert.ok(near(held.spark.opacity, 1, 1e-3) && near(held.spark.rotate, 14, 0.02) && near(held.spark.scale, 1, 1e-3), "the spark at its fullest");
  assert.ok(held.keyhole.opacity === 0 && held.orbitDraw === 0 && held.heart.opacity === 0 && held.wordmark.opacity === 0 && held.backdrop === 1, "nothing else but the stars");
  assert.deepEqual(held.spark, full.spark);
  const agent = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/BootPreludeTimeline.cs", import.meta.url), "utf8");
  assert.match(agent, /internal const double HandoffAt = 0\.42;/); assert.match(agent, /SparkX = 800, SparkY = 412;/);
  assert.match(agent, /SparkIn0 = 0\.04, SparkIn1 = 0\.34, SparkTurn = 14;/);
  assert.match(agent, /return new Frame\(sIn, sIn \* SparkTurn, sIn\);/, "opacity, turn and scale: the plugin's sIn curve");
  assert.match(agent, /EaseOutExpo\(double x\) => x >= 1 \? 1 : 1 - Math\.Pow\(2, -10 \* x\);/);
  const prelude = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/BootPreludeArt.cs", import.meta.url), "utf8");
  assert.match(prelude, /Spark = "M 0,-42 L 4\.5,-4\.5/, "the master's spark path");
  const first = starfieldModule.makeStars(1)[0];
  assert.ok(prelude.includes(`(${first.x.toFixed(6)}, ${first.y.toFixed(6)}, ${first.z.toFixed(6)},`), "the agent's stars are the plugin's");
  const visual = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/BootSequenceVisual.cs", import.meta.url), "utf8");
  assert.match(visual, /_stars\.SkyStart = BootHandoffWriter\.StartedAt;/, "the agent's sky runs on the cue's clock");
  const boot = readFileSync(new URL("../src/coreBoot.ts", import.meta.url), "utf8");
  assert.match(boot, /const skyStart = Date\.now\(\) - Math\.max\(0, Number\(latest\.ageMs\) \|\| 0\);/, "and so does the plugin's");
  const cover = readFileSync(new URL("../../GamingModeAgent/GamingMode.Services/SteamThemeStartupCover.cs", import.meta.url), "utf8");
  assert.ok(cover.indexOf("_splash.HideAsync(fade: true, fadeMs: 300)") < cover.indexOf("BootHandoffWriter.HandedOff();"), "the splash fades onto the plugin's identical frame before the plugin carries on");
});

test("wake plays Core's part alone; reduced motion only cross-fades", () => {
  const w0 = timeline.bootFrame("wake", 0), w1 = timeline.bootFrame("wake", 0.8);
  assert.ok(w0.heart.opacity === 0 && w0.spark.opacity === 0 && w0.keyhole.opacity === 0 && w0.worlds.length === 0, "out of the stars, no family");
  assert.ok(w1.heart.opacity > 0.99 && w1.bezel > 0.99 && w1.heroOrbit > 0.99 && near(w1.lock.scale, 1.88), "Core's hero emblem, landed");
  assert.ok(timeline.bootFrame("wake", 1.7).home.opacity > 0.99);
  for (let t = 0; t < timeline.bootDuration("full", true); t += 0.05) {
    const f = timeline.bootFrame("full", t, true);
    assert.ok(f.keyhole.y === 0 && f.worlds.length === 0 && f.pulse.opacity === 0, `still at ${t}`);
  }
  assert.ok(timeline.bootDuration("full", true) <= 3 && timeline.bootDuration("wake", true) <= 1);
  assert.deepEqual(timeline.skipPlan("full", 3), { from: 3, fade: 0.25 }); assert.deepEqual(timeline.skipPlan("full", 99), { from: 6.6, fade: 0 });
});

function playerDom() {
  const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
  let now = 0; const queue = [];
  return { dom, doc: dom.window.document, now: () => now, raf: fn => { queue.push(fn); return queue.length; }, cancelRaf: () => {},
    advance(ms) { now += ms; const run = queue.splice(0); for (const fn of run) fn(now); } };
}
const fakeSound = () => { const heard = []; return { heard, cue: name => heard.push(name), stop: () => heard.push("stop") }; };

test("the player: one overlay with the master's stage, frames drawn, the sound's cues, removed at the end", async () => {
  const p = playerDom(), sound = fakeSound();
  p.doc.body.innerHTML = '<div data-core-home-one="home"></div>';
  const played = player.playBoot("full", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false, sound });
  const overlay = p.doc.getElementById(player.BOOT_OVERLAY_ID);
  assert.ok(overlay); assert.match(overlay.innerHTML, /viewBox="0 0 1600 900"/); assert.match(overlay.innerHTML, /id="cb-keyholeHeadSolid"/);
  assert.equal(overlay.querySelectorAll("[data-boot-world]").length, 6);
  assert.match(overlay.querySelector("#cb-branchHeartSlot").innerHTML, /#4A1120/, "Core's heart");
  assert.equal(overlay.querySelector('[data-boot="wordmark"]').textContent, "CORE");
  for (let i = 0; i < 5.2 * 60; i++) p.advance(1000 / 60);
  assert.equal(overlay.querySelector("#cb-heroBezelBg").getAttribute("opacity"), "1.000");
  assert.deepEqual(sound.heard, ["spark", "eternal", "family", "ignite"]);
  for (let i = 0; i < 0.85 * 60; i++) p.advance(1000 / 60);
  assert.match(p.doc.querySelector("[data-core-home-one]").style.transform, /translateY\(\d/, "Home rises into place");
  for (let i = 0; i < 1 * 60; i++) p.advance(1000 / 60);
  assert.equal(await played.done, "finished");
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID), null);
  assert.equal(p.doc.querySelector("[data-core-home-one]").style.transform, "", "Home is left where it belongs");
  const other = player.bootSceneMarkup("aincrad");
  assert.match(other, /stop-color="#B44CFF"/, "another branch can play: its world and heart"); assert.match(other, /id="cb-heroWorldDot"><g transform="scale\(1\.1\) translate\(-128 -128\)"><g id="cb-world">/, "the landed orb carries its world");
  assert.match(player.bootSceneMarkup("eternal"), /id="cb-heroWorldDot"><\/g>/, "Eternal's orb has no world, by design");
});

test("any button skips: a short fade, the sound stops, then the overlay is gone", async () => {
  const p = playerDom(), sound = fakeSound();
  const played = player.playBoot("full", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false, sound });
  p.advance(500);
  p.doc.dispatchEvent(new p.dom.window.KeyboardEvent("keydown", { key: "Enter" }));
  for (let i = 0; i < 20; i++) p.advance(20);
  assert.equal(await played.done, "skipped");
  assert.ok(sound.heard.includes("stop"));
  assert.equal(p.doc.getElementById(player.BOOT_OVERLAY_ID), null);
});

test("handoff holds the agent's frame until the agent has stepped aside, then plays on", async () => {
  const p = playerDom();
  let ready = false;
  const played = player.playBoot("handoff", { doc: p.doc, now: p.now, raf: p.raf, cancelRaf: p.cancelRaf, reduced: false, ready: () => ready, sound: false });
  const spark = () => p.doc.querySelector("#cb-sparkStar").getAttribute("opacity");
  for (let i = 0; i < 100; i++) p.advance(20);
  assert.equal(spark(), "1.000", "held on the spark");
  assert.equal(p.doc.querySelector("#cb-keyholeGroup").getAttribute("opacity"), "0.000");
  ready = true;
  for (let i = 0; i < 40; i++) p.advance(20);
  assert.ok(Number(spark()) < 1, "carrying on: the spark pinches");
  for (let i = 0; i < 400; i++) p.advance(20);
  assert.equal(await played.done, "finished");
  const q = playerDom();
  const timed = player.playBoot("handoff", { doc: q.doc, now: q.now, raf: q.raf, cancelRaf: q.cancelRaf, reduced: false, ready: () => false, maxHoldMs: 1000, sound: false });
  for (let i = 0; i < 80; i++) q.advance(20);
  assert.equal(await timed.done, "skipped", "never handed off: it fades away on its own");
});

test("the boot sound: the master's four cues; silent during a game and when Core's switch is off", () => {
  const made = [];
  class Osc { constructor() { this.frequency = { setValueAtTime: (f) => made.push(f), exponentialRampToValueAtTime() {} }; } connect(n) { return n; } start() {} stop() {} }
  class Gain { constructor() { this.gain = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }; } connect(n) { return n; } disconnect() {} }
  class Ctx { constructor() { this.state = "running"; this.currentTime = 0; this.destination = {}; } createOscillator() { return new Osc(); } createGain() { return new Gain(); } close() {} }
  const host = (extra = {}) => ({ AudioContext: Ctx, localStorage: { getItem: () => null }, ...extra });
  const s = sound.createBootSound(host());
  for (const cue of ["spark", "eternal", "family", "ignite"]) s.cue(cue);
  assert.deepEqual(made, [1174.66, 587.33, 880, 73.42, 293.66, 440, 739.99]);
  assert.equal(sound.bootSoundAllowed(host({ SteamUIStore: { MainRunningAppID: 570 } })), false, "never while a game runs");
  assert.equal(sound.bootSoundAllowed(host({ localStorage: { getItem: k => (k === sound.BOOT_SOUND_KEY ? "off" : null) } })), false, "Core's off switch");
  made.length = 0; s.stop(); s.cue("spark"); assert.deepEqual(made, [], "stopped with the skip");
});

test("cues: a boot cue plays the handoff once, a wake cue the wake beat, a skip nothing", async () => {
  const seen = new Set();
  assert.equal(boot.cueAction({ kind: "boot", id: "1", state: "prelude", ageMs: 1 }, seen), "handoff");
  assert.equal(boot.cueAction({ kind: "wake", id: "2", state: "handedOff", ageMs: 1 }, seen), "wake");
  assert.equal(boot.cueAction({ kind: "boot", id: "3", state: "skipped", ageMs: 1 }, seen), null);
  seen.add("1"); assert.equal(boot.cueAction({ kind: "boot", id: "1", state: "handedOff", ageMs: 1 }, seen), null, "never twice");
  assert.equal(boot.cueAction(null, seen), null);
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
  assert.deepEqual(colours.slice(0, 6), ["#B44CFF", "#FF7A1A", "#D9F23A", "#22B8FF", "#2EA043", "#E0314A"], "crimson, purple, Sunny's orange, acid green, Jarvis blue, Latveria green, round again");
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
  const worlds = L.orbitWorlds(0, 42);
  assert.equal(JSON.stringify(worlds.map(w => w.colour)), JSON.stringify(["#E0314A", "#B44CFF", "#FF7A1A", "#D9F23A", "#22B8FF", "#2EA043"]));
  assert.ok(worlds[0].front, "Core's world starts in front");
  assert.notEqual(L.orbitWorlds(10, 42)[0].t, worlds[0].t);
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

test("3.4.6 polish: the trail's crimson dots keep their colour; no unused defs in Alone or Eternal marks", async () => {
  const fs = await import("node:fs");
  const main = fs.readFileSync(new URL("../screensaver/main.js", import.meta.url), "utf8");
  assert.match(main, /red: trailSeq\+\+ % 5 === 0/);
  assert.match(main, /p\.red \? CRIMSON : PLAT/);
  for (const [name, svg] of [["core alone", art.FAMILY_EMBLEMS.core.alone], ["core micro", art.FAMILY_EMBLEMS.core.micro], ["eternal hero", art.FAMILY_EMBLEMS.eternal.hero], ["eternal keyhole", geometry.familyMarkSvg("eternal", { id: "" })], ["jarvis micro", art.FAMILY_EMBLEMS.jarvis.micro]]) {
    for (const m of svg.matchAll(/<(?:linearGradient|radialGradient|filter|clipPath)\b[^>]*\bid="([^"]+)"/g))
      assert.ok(svg.includes(`url(#${m[1]})`), `${name}: ${m[1]} is unused`);
  }
});
