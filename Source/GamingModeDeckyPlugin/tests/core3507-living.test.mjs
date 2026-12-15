// Eternal Core 3.5.7 (Mark V milestones 4 and 5): the "beaming down" stem glow at boot, wake and launch; the v6.1 logo
// polish; Lossless Scaling in game; the living-room timings. Regexes that read a source never use a bare "\n" (CI checks
// out with CRLF).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { JSDOM } from "jsdom";
import { loadTs } from "./coreTsLoader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const plugin = join(here, "..");
const repoRoot = join(plugin, "..", "..");
const source = (file) => readFileSync(join(plugin, "src", file), "utf8");
const pluginFile = (file) => readFileSync(join(plugin, file), "utf8");
const repo = (file) => readFileSync(join(repoRoot, file), "utf8");
const stubs = { "./decky": { SP_REACT: React, DFL: {} } };
const living = loadTs("core3507Living.ts", {}, new Map());
const timeline = loadTs("coreBootTimeline.ts", stubs);
const player = loadTs("coreBootPlayer.ts", stubs);
const launch = loadTs("coreLaunchScreen.ts", {}, new Map());

// ---------- 1. Beaming down ----------

test("beam: one fall per window, a sine envelope, nothing outside it", () => {
  const { stemBeam, NO_BEAM, BEAM_PEAK } = living;
  assert.deepEqual(stemBeam(0.5, 1, 0.5), NO_BEAM);
  assert.deepEqual(stemBeam(1, 1, 0.5), NO_BEAM, "not drawn at its very start");
  assert.deepEqual(stemBeam(1.5, 1, 0.5), NO_BEAM, "not drawn at its end");
  assert.deepEqual(stemBeam(Number.NaN, 1, 0.5), NO_BEAM);
  const mid = stemBeam(1.25, 1, 0.5);
  assert.ok(Math.abs(mid.opacity - BEAM_PEAK) < 1e-9 && Math.abs(mid.travel - 0.5) < 1e-9);
  let last = -1;
  for (let t = 1.01; t < 1.5; t += 0.02) { const b = stemBeam(t, 1, 0.5); assert.ok(b.travel >= last, "it only falls"); last = b.travel; }
});

test("beam: the boot's falls inside the keyhole's life, the wake's inside the wake, and neither changes a length", () => {
  const { STEM_BEAM } = living;
  // The keyhole is fully there from 1.12 and starts fading at 3.65; the heart ignites from 2.88.
  assert.ok(STEM_BEAM.boot.start >= 2.88 && STEM_BEAM.boot.start + STEM_BEAM.boot.length <= 3.65);
  assert.ok(STEM_BEAM.wake.start >= 0 && STEM_BEAM.wake.start + STEM_BEAM.wake.length <= 1.0, "before the wake's hand-off starts");
  // Warp's timing and the boot's lengths stay as they were.
  assert.equal(timeline.BOOT_LENGTH, 6.6); assert.equal(timeline.WAKE_LENGTH, 1.7);
  assert.equal(timeline.bootDuration("full"), 6.6); assert.equal(timeline.bootDuration("wake"), 1.7);
  assert.equal(timeline.bootDuration("full", true), 2.8); assert.equal(timeline.bootDuration("wake", true), 1.0);
  assert.equal(launch.WARP_MS, 900);
  assert.deepEqual(launch.warpPlan(3000, false), { startMs: 2100, lengthMs: 900 });
  assert.equal(launch.warpPlan(3000, true), undefined);
});

test("beam: the boot timeline carries it at the right moments; reduced motion has none", () => {
  const during = timeline.bootFrame("full", 3.27);
  assert.ok(during.beam.opacity > 0.5 && during.beam.travel > 0.3 && during.beam.travel < 0.7);
  assert.equal(during.heroBeam.opacity, 0);
  for (const t of [0, 1.5, 2.9, 3.7, 5, 6.6]) assert.equal(timeline.bootFrame("full", t).beam.opacity, 0, `no beam at ${t}`);
  // The handoff variant is the same timeline (its beam too).
  assert.deepEqual(timeline.bootFrame("handoff", 3.27 - 0.42).beam, during.beam);
  const wake = timeline.bootFrame("wake", 0.47);
  assert.ok(wake.heroBeam.opacity > 0.5); assert.equal(wake.beam.opacity, 0);
  for (const t of [0, 0.9, 1.7]) assert.equal(timeline.bootFrame("wake", t).heroBeam.opacity, 0);
  for (let t = 0; t <= 3; t += 0.05) {
    const r = timeline.bootFrame("full", t, true), w = timeline.bootFrame("wake", Math.min(t, 1), true);
    assert.equal(r.beam.opacity + r.heroBeam.opacity + w.beam.opacity + w.heroBeam.opacity, 0, `reduced motion: no beam at ${t}`);
  }
});

test("beam: the boot's stage carries the beams hidden; drawing shows them only while they fall", () => {
  const svg = player.bootSceneMarkup("core");
  assert.match(svg, /<g id="cb-stemBeam" opacity="0" style="display:none" clip-path="url\(#cb-stemBeamClip\)">/);
  assert.match(svg, /<g id="cb-heroBeam" opacity="0" style="display:none">/);
  assert.match(svg, /<linearGradient id="cb-stemBeamFall"[^>]*>.*?stop-color="#E0314A"/s, "Core's beam is crimson");
  assert.match(svg, /<clipPath id="cb-stemBeamClip"><path d="M 111\.35 138\.32 A 43\.62 43\.62 0 1 1 144\.65 138\.32/, "clipped to the locked opening");
  // Over the keyhole (after its group), under the hearts; the wake's beam behind the hero's heart.
  assert.ok(svg.indexOf('id="cb-keyholeStem"') < svg.indexOf('id="cb-stemBeam"') && svg.indexOf('id="cb-stemBeam"') < svg.indexOf('id="cb-eternalHeartSlot"'));
  assert.ok(svg.indexOf('id="cb-heroBeam"') < svg.indexOf('id="cb-branchHeartSlot"'));
  assert.match(player.bootSceneMarkup("aincrad"), /id="cb-stemBeamFall"[^>]*>.*?stop-color="#B44CFF"/s, "each branch's own light");
  const dom = new JSDOM(`<!doctype html><body><div id="root">${svg}</div></body>`);
  const root = dom.window.document.getElementById("root");
  player.drawBootFrame(root, timeline.bootFrame("full", 3.27));
  const stem = root.querySelector("#cb-stemBeam");
  assert.equal(stem.getAttribute("style"), "display:inline");
  assert.ok(Number(stem.getAttribute("opacity")) > 0.5);
  const y = Number(root.querySelector("#cb-stemBeamBand").getAttribute("y"));
  assert.ok(y > living.BEAM_BAND.top && y < living.BEAM_BAND.bottom);
  player.drawBootFrame(root, timeline.bootFrame("full", 4.5));
  assert.equal(stem.getAttribute("style"), "display:none", "after the fall it costs nothing");
  assert.equal(root.querySelector("#cb-heroBeam").getAttribute("style"), "display:none");
});

test("beam: Warp's falls once from the ring, is removed when done, and never shows in reduced motion", () => {
  const css = launch.LAUNCH_CSS;
  assert.match(css, /\.core-ls-stemglow\{[^}]*animation:core-ls-stemglow 820ms [^}]*180ms 1 both/);
  assert.match(css, /@keyframes core-ls-stemglow\{0%\{opacity:0;[^}]*\}50%\{opacity:0\.9\}100%\{opacity:0;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\{#core-launch-screen \.core-ls-stemglow\{display:none;animation:none\}\}/);
  assert.match(css, /\.core-ls-vr \.core-ls-stemglow\{--core-beam:180,76,255\}/, "VR Warp's purple");
  assert.doesNotMatch(css.match(/\.core-ls-stemglow\{[^}]*\}/)[0], /#1A9FFF|#1a9fff|rgb\(26, ?159, ?255\)/, "no Steam blue");
  const src = source("coreLaunchScreen.ts");
  assert.match(src, /const beamOn = !reducedNow\(doc\);/);
  assert.match(src, /\$\{beamOn \? LAUNCH_BEAM_MARKUP : ""\}<div class="core-ls-ring"/);
  assert.match(src, /beamEl\?\.addEventListener\?\.\("animationend", \(\) => beamEl\.remove\(\), \{ once: true \}\)/);
});

// ---------- 2. The v6.1 logo polish ----------

test("marks: the v6.1 polish check passes (locked geometry, one-colour mono, one neutral silver orbit front)", () => {
  const out = execFileSync(process.execPath, [join(plugin, "tools", "check-marks-v61.mjs")], { encoding: "utf8" });
  assert.match(out, /^marks v6\.1: OK/m);
});
