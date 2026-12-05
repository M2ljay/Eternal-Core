"use strict";
// Core Starfield (Mark IV form, 3.4.6): the screensaver's logic, without drawing. A classic script (Steam's screensaver
// page loads no modules); main.js draws with it and tests/coreForm.test.mjs runs it in a vm. The look follows Gemini's
// working page (docs/eternal/brand/gemini-screensaver-2026-12-04.html, Vonn: "do it exactly as Gemini did").
//
// The owner's standing rule: the DVD theme is never abandoned. "Bounce" (the default): Core's emblem bounces round the
// starfield like the DVD logo; each wall it hits gives its world the next family colour, with a coloured ripple where
// it touched and a small elastic recoil; a true corner glints and sends the stars past in radial streaks. "Orbit":
// Eternal's lock with the five worlds circling slowly, each with a dark halo so it reads over the platinum.
// Burn-in care: nothing stays on screen. Every minute the stars gather into the time in the middle of the screen, hold,
// and scatter (the date and weather fade in and out beneath it); half a minute later, while a song plays, the Now
// Playing bar fades in and out the same way at the bottom, drifting between offsets. No counter, no static clock.
// Everything drifts, the screen dims after a while, then goes black.
(() => {
 const TAU = Math.PI * 2;
 // Crimson (Core), blue (Aincrad), tangerine (Log Pose), acid green (Netrunner), cyan (Jarvis): the locked hexes.
 const FAMILY = ["#E0314A", "#3E8BFF", "#FF8A1F", "#D9F23A", "#39D0FF"];
 const FAMILY_LIGHT = ["#FF8B9B", "#9CC4FF", "#FFC88A", "#F2FFA3", "#A8EBFF"];
 const FAMILY_DARK = ["#7F1222", "#1A4EA6", "#A84E06", "#7A8C10", "#0D79A3"];
 const MODES = ["bounce", "orbit"];
 // The emblem's box is 180 units (viewBox 0 0 180 180); its drawing reaches 0.46 of the box sideways (the orbit and
 // its world) and 0.34 up and down (the bezel). Walls are hit by the drawing, not by the box.
 const EMBLEM_HALF = { x: 0.46, y: 0.34 };
 // A wall hit this close to the next wall (in px) counts as a corner.
 const CORNER_SLOP = 8;
 // Burn-in: full brightness for DIM_AFTER, then down to DIM_LEVEL over DIM_FADE; black from BLACK_AFTER (over BLACK_FADE).
 const BURN = { DIM_AFTER: 10 * 60e3, DIM_FADE: 60e3, DIM_LEVEL: 0.4, BLACK_AFTER: 30 * 60e3, BLACK_FADE: 60e3 };
 // Cards' older rhythm (cardAt), kept for the plugin's tests and any caller still using it.
 const CARD = { SHOW: 9000, FADE: 1000, GAP: 26000, FIRST: 12000 };
 // The minute's beat (seconds, Gemini's): the clock forms when the minute changes (and CLOCK.FIRST after the saver
 // starts): the stars gather for GATHER, hold the time for HOLD, scatter for SCATTER. The Now Playing bar takes the
 // same beat at CARD_AT seconds into each minute, so the two never share the screen.
 const CLOCK = { GATHER: 2.3, HOLD: 4.0, SCATTER: 2.3, FIRST: 2.2, CARD_AT: 30 };
 const CLOCK_SPAN = CLOCK.GATHER + CLOCK.HOLD + CLOCK.SCATTER;
 // The bar's gentle OLED-safe horizontal offsets (px), one per minute in turn: never in one exact spot.
 const BAR_OFFSETS = [-48, 0, 48, 0];
 // A wall's ripple and a corner's: how long (ms) and how far (px) the ring travels. The corner's glint and warp (ms).
 const RIPPLE = { WALL: { dur: 520, maxR: 44 }, CORNER: { dur: 950, maxR: 110 } };
 const GLINT_MS = 1350, WARP_MS = 1750;
 // The elastic micro-recoil: 3.5% at most, settling at RECOIL_SETTLE per second.
 const RECOIL = { DEPTH: 0.035, SETTLE: 4.2 };

 const mode = (value) => (MODES.includes(value) ? value : "bounce");
 // Frames a second: 60 while awake, 30 once the screen has started to dim.
 const fps = (light) => (light >= 1 ? 60 : 30);

 function createBounce(width, height, size, seed) {
  let s = (seed >>> 0) || 1;
  const rand = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const hx = size * EMBLEM_HALF.x, hy = size * EMBLEM_HALF.y;
  const angle = 0.55 + rand() * 0.45; // never a pure diagonal from the start, never flat
  return { x: hx + rand() * Math.max(1, width - 2 * hx), y: hy + rand() * Math.max(1, height - 2 * hy), vx: Math.cos(angle), vy: Math.sin(angle),
   width, height, size, hx, hy, colour: 0, corners: 0, rot: 0, spinDir: 1, spinBoost: 0 };
 }

 // Moves the emblem by dt seconds at `speed` px/s. Answers what happened: walls hit, whether it was a corner, and the
 // point on the wall it touched (for the ripple).
 function stepBounce(state, dt, speed) {
  state.x += state.vx * speed * dt; state.y += state.vy * speed * dt;
  let hitX = false, hitY = false, rx = state.x, ry = state.y;
  const right = state.width - state.hx, bottom = state.height - state.hy;
  if (state.x <= state.hx) { state.x = state.hx; state.vx = Math.abs(state.vx); hitX = true; rx = 2; }
  else if (state.x >= right) { state.x = Math.max(state.hx, right); state.vx = -Math.abs(state.vx); hitX = true; rx = state.width - 2; }
  if (state.y <= state.hy) { state.y = state.hy; state.vy = Math.abs(state.vy); hitY = true; ry = 2; }
  else if (state.y >= bottom) { state.y = Math.max(state.hy, bottom); state.vy = -Math.abs(state.vy); hitY = true; ry = state.height - 2; }
  if (!hitX && !hitY) return { hit: false, corner: false, colour: FAMILY[state.colour] };
  const nearX = state.x - state.hx <= CORNER_SLOP || right - state.x <= CORNER_SLOP;
  const nearY = state.y - state.hy <= CORNER_SLOP || bottom - state.y <= CORNER_SLOP;
  const corner = (hitX && hitY) || (hitX && nearY) || (hitY && nearX);
  state.colour = (state.colour + 1) % FAMILY.length;
  if (corner) state.corners += 1;
  return { hit: true, corner, colour: FAMILY[state.colour], at: { x: corner ? state.x : rx, y: corner ? state.y : ry } };
 }

 // A ripple's ring at `age` ms: its radius and opacity, or null once it has gone (Gemini's easing).
 function rippleAt(age, corner) {
  const r = corner ? RIPPLE.CORNER : RIPPLE.WALL, k = age / r.dur;
  if (!(k >= 0) || k >= 1) return null;
  const ease = 1 - Math.pow(1 - k, 3);
  return { radius: 6 + r.maxR * ease, alpha: (1 - k) * 0.55, width: 2 * (1 - k * 0.5) };
 }
 // The recoil's scale for a recoil value 1 (just hit) .. 0 (settled).
 const recoilScale = (recoil) => 1 - RECOIL.DEPTH * Math.sin(Math.max(0, Math.min(1, recoil)) * Math.PI);

 // The orbit mode's worlds at t seconds: angle on the orbit, one turn in `period` seconds.
 function orbitWorlds(t, period) {
  const base = Math.PI / 2 + (t / (period || 42)) * TAU;
  return FAMILY.map((colour, j) => {
   const a = base + (j * TAU) / FAMILY.length;
   return { colour, t: a, front: Math.sin(a) > 0, scale: 0.76 + 0.24 * (Math.sin(a) + 1) / 2 };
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

 const titled = (cards) => (Array.isArray(cards) ? cards.filter((card) => card && typeof card.title === "string" && card.title) : []);
 // Only a song that is playing shows (the plugin marks Awesome Mix's card `music: true`; a paused track sends none).
 const musicCards = (cards) => titled(cards).filter((card) => card.music === true);

 // Which card shows at `ms` since the saver started, and how visible it is (fades in and out). Cards rotate in order.
 function cardAt(ms, cards) {
  const list = titled(cards);
  if (!list.length || ms < CARD.FIRST) return null;
  const cycle = CARD.SHOW + CARD.GAP, k = ms - CARD.FIRST, index = Math.floor(k / cycle), into = k % cycle;
  if (into >= CARD.SHOW) return null;
  const alpha = Math.min(1, into / CARD.FADE, (CARD.SHOW - into) / CARD.FADE);
  return { card: list[index % list.length], alpha: Math.max(0, alpha) };
 }

 // Where the clock is `t` seconds after it began to form: gathering (k 0 to 1), holding, scattering (k 0 to 1), or
 // gone (null). `alpha` is how visible the words under it (date, weather) are: in with the stars, out as they leave.
 function clockAt(t) {
  if (!(t >= 0) || t > CLOCK_SPAN) return null;
  if (t < CLOCK.GATHER) { const k = t / CLOCK.GATHER; return { stage: 'gather', k, alpha: k }; }
  if (t < CLOCK.GATHER + CLOCK.HOLD) return { stage: 'hold', k: 1, alpha: 1 };
  const k = Math.min(1, (t - CLOCK.GATHER - CLOCK.HOLD) / CLOCK.SCATTER);
  return { stage: 'scatter', k, alpha: 1 - k };
 }

 // The Now Playing bar on the clock's beat, by the wall clock (`epochMs`): CARD_AT seconds into each minute it fades in
 // with the clock's gather time, holds, and fades out with its scatter time; one card a minute, in turn (only songs
 // that are playing). `spot` (0..3) picks that minute's offset in BAR_OFFSETS.
 function cardOnBeat(epochMs, cards) {
  const list = musicCards(cards);
  if (!list.length || !Number.isFinite(epochMs)) return null;
  const minute = Math.floor(epochMs / 60000), shown = clockAt((epochMs % 60000) / 1000 - CLOCK.CARD_AT);
  if (!shown) return null;
  return { card: list[minute % list.length], alpha: Math.max(0, Math.min(1, shown.alpha)), spot: ((minute % 4) + 4) % 4, stage: shown.stage };
 }

 // A song's time line: elapsed and total seconds (elapsed moving on by `sinceMs` since the plugin pushed it), as text
 // and as a share, or null when the source did not say how long the song is.
 function musicTime(card, sinceMs) {
  const total = Number(card && card.total), start = Number(card && card.elapsed);
  if (!(total > 0) || !(start >= 0)) return null;
  const elapsed = Math.min(total, start + Math.max(0, sinceMs || 0) / 1000);
  const fmt = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  return { elapsed, total, text: `${fmt(elapsed)} / ${fmt(total)}`, share: elapsed / total };
 }

 globalThis.CoreSaverLogic = { FAMILY, FAMILY_LIGHT, FAMILY_DARK, MODES, EMBLEM_HALF, CORNER_SLOP, BURN, CARD, CLOCK, CLOCK_SPAN, BAR_OFFSETS, RIPPLE, GLINT_MS, WARP_MS, RECOIL,
  mode, fps, createBounce, stepBounce, rippleAt, recoilScale, orbitWorlds, brightness, drift, cardAt, clockAt, cardOnBeat, musicCards, musicTime };
})();
