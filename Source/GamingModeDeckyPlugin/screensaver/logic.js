"use strict";
// Core Starfield (Mark IV form): the screensaver's logic, without drawing. A classic script (Steam's screensaver page
// loads no modules); main.js draws with it and tests/coreScreensaver.test.mjs runs it in a vm.
//
// The owner's standing rule: the DVD theme is never abandoned. "Bounce" (the default): Core's reactor emblem bounces
// round the starfield like the DVD logo; each wall it hits gives its world the next family colour; a true corner
// glints. "Orbit": Eternal's lock with the five worlds circling slowly (the boot's family beat as a loop).
// Burn-in care (3.4.5): nothing stays on screen. Every minute the stars gather into the time in the middle of the
// screen, hold, and scatter (the date and weather fade in and out beneath it); half a minute later a card (now
// playing, Jarvis, a recent game) fades in and out the same way, somewhere else each time. No counter, no static clock.
// Everything drifts, the screen dims after a while, then goes black.
(() => {
 const TAU = Math.PI * 2;
 // Crimson (Core), purple (Aincrad), tangerine (Log Pose), green (Netrunner), cyan (Jarvis).
 const FAMILY = ["#E0314A", "#8B6CFF", "#FF8A1F", "#8CE43A", "#39D0FF"];
 const MODES = ["bounce", "orbit"];
 // The emblem's box is 212 units (viewBox -6 -6 212 212); its drawing reaches 0.475 of the box sideways (the orbit and
 // its world) and 0.36 up and down (the housing). Walls are hit by the drawing, not by the box.
 const EMBLEM_HALF = { x: 0.475, y: 0.36 };
 // A wall hit this close to the next wall (in px) counts as a corner, as the DVD logo's near-misses never did.
 const CORNER_SLOP = 6;
 // Burn-in: full brightness for DIM_AFTER, then down to DIM_LEVEL over DIM_FADE; black from BLACK_AFTER (over BLACK_FADE).
 const BURN = { DIM_AFTER: 10 * 60e3, DIM_FADE: 60e3, DIM_LEVEL: 0.4, BLACK_AFTER: 30 * 60e3, BLACK_FADE: 60e3 };
 // Cards: one at a time, CARD_SHOW in all (fades included), CARD_GAP of nothing between two (cardAt, the old rhythm).
 const CARD = { SHOW: 9000, FADE: 1000, GAP: 26000, FIRST: 12000 };
 // 3.4.5: the minute's beat (seconds). The clock forms when the minute changes (and CLOCK.FIRST after the saver starts):
 // the stars gather for GATHER, hold the time for HOLD, scatter for SCATTER. The card takes the same beat at CARD_AT
 // seconds into each minute, so the two never share the screen.
 const CLOCK = { GATHER: 2.4, HOLD: 3.8, SCATTER: 2.4, FIRST: 2.5, CARD_AT: 30 };
 const CLOCK_SPAN = CLOCK.GATHER + CLOCK.HOLD + CLOCK.SCATTER;

 const mode = (value) => (MODES.includes(value) ? value : "bounce");

 function createBounce(width, height, size, seed) {
  let s = (seed >>> 0) || 1;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const hx = size * EMBLEM_HALF.x, hy = size * EMBLEM_HALF.y;
  const angle = 0.55 + rand() * 0.45; // never a pure diagonal from the start, never flat
  return { x: hx + rand() * Math.max(1, width - 2 * hx), y: hy + rand() * Math.max(1, height - 2 * hy), vx: Math.cos(angle), vy: Math.sin(angle),
   width, height, size, hx, hy, colour: 0, corners: 0 };
 }

 // Moves the emblem by dt seconds at `speed` px/s. Answers what happened: walls hit, whether it was a corner.
 function stepBounce(state, dt, speed) {
  state.x += state.vx * speed * dt; state.y += state.vy * speed * dt;
  let hitX = false, hitY = false;
  const right = state.width - state.hx, bottom = state.height - state.hy;
  if (state.x <= state.hx) { state.x = state.hx; state.vx = Math.abs(state.vx); hitX = true; }
  else if (state.x >= right) { state.x = Math.max(state.hx, right); state.vx = -Math.abs(state.vx); hitX = true; }
  if (state.y <= state.hy) { state.y = state.hy; state.vy = Math.abs(state.vy); hitY = true; }
  else if (state.y >= bottom) { state.y = Math.max(state.hy, bottom); state.vy = -Math.abs(state.vy); hitY = true; }
  if (!hitX && !hitY) return { hit: false, corner: false, colour: FAMILY[state.colour] };
  const nearX = state.x - state.hx <= CORNER_SLOP || right - state.x <= CORNER_SLOP;
  const nearY = state.y - state.hy <= CORNER_SLOP || bottom - state.y <= CORNER_SLOP;
  const corner = (hitX && hitY) || (hitX && nearY) || (hitY && nearX);
  state.colour = (state.colour + 1) % FAMILY.length;
  if (corner) state.corners += 1;
  return { hit: true, corner, colour: FAMILY[state.colour] };
 }

 // The orbit mode's worlds at t seconds: angle on the orbit (the boot's family beat, slowed to a calm loop).
 function orbitWorlds(t, period) {
  const base = Math.PI / 2 + (t / (period || 40)) * TAU;
  return FAMILY.map((colour, j) => {
   const a = base + (j * TAU) / FAMILY.length;
   return { colour, t: a, front: Math.sin(a) > 0, scale: 0.75 + 0.25 * (Math.sin(a) + 1) / 2 };
  });
 }

 // Brightness (0..1) after `idle` ms of screensaver.
 function brightness(idle) {
  if (idle >= BURN.BLACK_AFTER) return Math.max(0, BURN.DIM_LEVEL * (1 - (idle - BURN.BLACK_AFTER) / BURN.BLACK_FADE));
  if (idle <= BURN.DIM_AFTER) return 1;
  const k = Math.min(1, (idle - BURN.DIM_AFTER) / BURN.DIM_FADE);
  return 1 - (1 - BURN.DIM_LEVEL) * k;
 }

 // A slow drift (px) for anything that would otherwise stay in one place: a Lissajous path, never still for long.
 function drift(ms, amplitude, phase) {
  const t = ms / 1000 + (phase || 0) * 97;
  return { x: amplitude * Math.sin(t / 53 + (phase || 0)), y: amplitude * 0.6 * Math.sin(t / 37 + 1.3 * (phase || 0)) };
 }

 // Which card shows at `ms` since the saver started, and how visible it is (fades in and out). Cards rotate in order.
 function cardAt(ms, cards) {
  const list = Array.isArray(cards) ? cards.filter((card) => card && typeof card.title === "string" && card.title) : [];
  if (!list.length || ms < CARD.FIRST) return null;
  const cycle = CARD.SHOW + CARD.GAP, k = ms - CARD.FIRST, index = Math.floor(k / cycle), into = k % cycle;
  if (into >= CARD.SHOW) return null;
  const alpha = Math.min(1, into / CARD.FADE, (CARD.SHOW - into) / CARD.FADE);
  return { card: list[index % list.length], alpha: Math.max(0, alpha) };
 }

 // 3.4.5: where the clock is `t` seconds after it began to form: gathering (k 0 to 1), holding, scattering (k 0 to 1),
 // or gone (null). `alpha` is how visible the words under it (date, weather) are: in with the stars, out as they leave.
 function clockAt(t) {
  if (!(t >= 0) || t > CLOCK_SPAN) return null;
  if (t < CLOCK.GATHER) { const k = t / CLOCK.GATHER; return { stage: 'gather', k, alpha: k }; }
  if (t < CLOCK.GATHER + CLOCK.HOLD) return { stage: 'hold', k: 1, alpha: 1 };
  const k = Math.min(1, (t - CLOCK.GATHER - CLOCK.HOLD) / CLOCK.SCATTER);
  return { stage: 'scatter', k, alpha: 1 - k };
 }

 // 3.4.5: the card on the clock's beat, by the wall clock (`epochMs`): CARD_AT seconds into each minute it fades in with
 // the clock's gather time, holds, and fades out with its scatter time; one card a minute, in turn. `spot` (0..3) is
 // where it shows that minute: never the same place twice in a row.
 function cardOnBeat(epochMs, cards) {
  const list = Array.isArray(cards) ? cards.filter((card) => card && typeof card.title === "string" && card.title) : [];
  if (!list.length || !Number.isFinite(epochMs)) return null;
  const minute = Math.floor(epochMs / 60000), shown = clockAt((epochMs % 60000) / 1000 - CLOCK.CARD_AT);
  if (!shown) return null;
  return { card: list[minute % list.length], alpha: Math.max(0, Math.min(1, shown.alpha)), spot: ((minute % 4) + 4) % 4, stage: shown.stage };
 }

 globalThis.CoreSaverLogic = { FAMILY, MODES, EMBLEM_HALF, CORNER_SLOP, BURN, CARD, CLOCK, CLOCK_SPAN, mode, createBounce, stepBounce, orbitWorlds, brightness, drift, cardAt, clockAt, cardOnBeat };
})();
