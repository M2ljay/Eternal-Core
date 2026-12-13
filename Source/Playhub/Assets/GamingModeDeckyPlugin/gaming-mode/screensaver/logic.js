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
 // The six worlds (brand master v6.3, Mark V): Core, Aincrad, Sunny, Netrunner, Jarvis, Latveria (colour, highlight, deep).
 const FAMILY = ["#E0314A", "#B44CFF", "#FF7A1A", "#D9F23A", "#22B8FF", "#2EA043"];
 const FAMILY_LIGHT = ["#FF7A8E", "#DFABFF", "#FFB87A", "#F1FF94", "#99E0FF", "#86EFAC"];
 const FAMILY_DARK = ["#6E1021", "#521A96", "#8A3A00", "#5E6E08", "#085680", "#14532D"];
 const MODES = ["bounce", "orbit"];
 // The orb's box is 256 units (viewBox 0 0 256 256); its drawing reaches 0.44 of the box sideways (the ring and its
 // world) and 0.31 up and down (the bezel). Walls are hit by the drawing, not by the box.
 const EMBLEM_HALF = { x: 0.44, y: 0.31 };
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

 // 3.4.8 corner hits (Vonn's spec). Two rings from the hit: a crisp white-platinum one, then 90 ms later a wider one in
 // the new family colour (color null). A spray of stardust sparks inward along the rebound, slowed by drag.
 const CORNER_RINGS = [{ color: "#E8EEF5", delay: 0, dur: 680, maxR: 92, width: 2.2, alpha: 0.7 }, { color: null, delay: 90, dur: 1120, maxR: 158, width: 2.4, alpha: 0.55 }];
 const SPARK = { CORNER: 16, R: [1.0, 2.35], SPREAD: 0.72, SPEED: [110, 330], LIFE: [680, 1100], DRAG: 0.94, COLOURS: ["#E0314A", "#E8EEF5"] };
 // The lens halo behind the corner's glint and the glint's turn as it fades.
 const HALO = { ALPHA: 0.42, R: 0.75, GROW: 0.35, TURN: 0.62 };
 // Caps: particles and rings never pile up, whatever happens.
 const CAPS = { SPARKS: 128, SHARDS: 30, RIPPLES: 32 };
 // The four corners, and the beacon each hit corner shows (px in from the corner) until the unlock.
 const CORNER_KEYS = ["tl", "tr", "br", "bl"];
 const BEACON_INSET = 18;
 // Burn-in: the beacons fade a minute after the last corner hit and come back with the next one (still counted).
 const BEACON_SHOW_MS = 60000, BEACON_FADE_MS = 1500;
 function beaconFade(sinceHitMs) { return sinceHitMs <= BEACON_SHOW_MS ? 1 : Math.max(0, 1 - (sinceHitMs - BEACON_SHOW_MS) / BEACON_FADE_MS); }
 // The 4-corner "Eternal Unlock" finale (ms from its first frame). Spans overlap where the spec overlaps them.
 const UNLOCK = { DUR: 6800, CY: 0.48, GLIDE: [0, 1150], KEYHOLE: [1100, 1650], KEY: [1650, 2450], TURN: [2550, 3650], TURN_TO: -Math.PI / 2,
  SPIN: [3650, 5050], OVERLOAD: [4150, 5050], TREMOR: [4550, 5050], BLAST: 5050, FLASH_MS: 480, REBIRTH: [5190, 6800],
  SPIN_BOOST: 1.4, WARP_MS: 2300, KEY_SCALE: [1.58, 1], KEYHOLE_Y: 0.187, KEYHOLE_SCALE: 0.86, KEY_UNITS: 285, TRAIL_STEPS: 10,
  ORBIT_RATE: 1.6, ORBIT_SPIN: 7.2, ORBIT_POW: 2.4, GLIDE_SPIN: 2.4 };
 // The explosion: platinum/crimson/pink shards, family stardust, a staggered 5-colour + white/pink shockwave.
 const SHARD = { N: 30, SPEED: [160, 520], SIZE: [5, 13], LIFE: [1300, 2100], SPIN: 9, DRAG: 0.95, COLOURS: ["#D6DCE4", "#E0314A", "#FF4FB4", "#F1F5FB"] };
 const BLAST_SPARKS = { N: 54, SPEED: [140, 460], R: [1.0, 2.6], LIFE: [900, 1600], DRAG: 0.94 };
 const BLAST_RINGS = FAMILY.concat(["#FFFFFF", "#FF4FB4"]).map((color, i) => ({ color, delay: i * 60, dur: 1000 + i * 90, maxR: 170 + i * 38, width: 2.6, alpha: 0.6 }));
 // The rebirth's turn rate on the way in (rad/s, decaying) and the bounce's own rate at spinBoost 1.4, so the handoff
 // keeps turning at the same speed.
 const REBIRTH_SPIN = { EXTRA: 2.5, RATE: 0.42 + 1.4 * 0.65 };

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
  return { hit: true, corner, key: corner ? cornerOf(state) : null, colour: FAMILY[state.colour], at: { x: corner ? state.x : rx, y: corner ? state.y : ry } };
 }
 // Which of the four corners ("tl", "tr", "br", "bl") the emblem is nearest: the one a corner hit belongs to.
 const cornerOf = (s) => (s.y - s.hy <= s.height - s.hy - s.y ? "t" : "b") + (s.x - s.hx <= s.width - s.hx - s.x ? "l" : "r");
 // The corner-hit preview: a corner hit where the emblem is now (the colour moves on, as on a real corner).
 function previewCorner(state, key) {
  state.colour = (state.colour + 1) % FAMILY.length; state.corners += 1;
  return { hit: true, corner: true, key: CORNER_KEYS.includes(key) ? key : cornerOf(state), colour: FAMILY[state.colour], at: { x: state.x, y: state.y } };
 }

 // A ripple's ring at `age` ms: its radius and opacity, or null once it has gone (Gemini's easing).
 // `spec` (3.4.8: a corner's two rings, the finale's shockwave) gives its own dur, maxR, width and alpha; `out` is
 // filled instead of a new object (the page draws every frame).
 function rippleAt(age, corner, spec, out) {
  const r = spec || (corner ? RIPPLE.CORNER : RIPPLE.WALL), k = age / r.dur;
  if (!(k >= 0) || k >= 1) return null;
  const ease = 1 - Math.pow(1 - k, 3), o = out || {};
  o.radius = 6 + r.maxR * ease; o.alpha = (1 - k) * (r.alpha || 0.55); o.width = (r.width || 2) * (1 - k * 0.5);
  return o;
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
 // The same worlds for an orbit `phase` (radians), written into `out` (reused every frame by the finale).
 function worldsAt(phase, out) {
  const base = Math.PI / 2 + phase, o = out || [];
  for (let j = 0; j < FAMILY.length; j++) {
   const a = base + (j * TAU) / FAMILY.length, w = o[j] || (o[j] = {});
   w.colour = FAMILY[j]; w.t = a; w.front = Math.sin(a) > 0; w.scale = 0.76 + 0.24 * (Math.sin(a) + 1) / 2;
  }
  o.length = FAMILY.length;
  return o;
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

 // ---------- 3.4.8: corner tracking, particles, the Eternal Unlock ----------
 const clamp01 = (v) => (v > 0 ? (v < 1 ? v : 1) : 0);
 const smooth = (v) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
 const easeInOutCubic = (v) => { const k = clamp01(v); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
 // A gentle spring: 0 at 0, a small overshoot (about 6%), exactly 1 at 1.
 const easeOutBack = (v, c1 = 1.1) => { const k = clamp01(v) - 1; return 1 + (c1 + 1) * k * k * k + c1 * k * k; };
 const lerp = (a, b, k) => a + (b - a) * k;
 const within = (t, span) => clamp01((t - span[0]) / (span[1] - span[0]));

 const createCorners = () => ({ tl: false, tr: false, br: false, bl: false });
 const cornerCount = (c) => (c.tl ? 1 : 0) + (c.tr ? 1 : 0) + (c.br ? 1 : 0) + (c.bl ? 1 : 0);
 // Marks a corner as hit. True only on the hit that completes all four unique corners (a repeat never counts).
 function markCorner(c, key) {
  if (!c || !CORNER_KEYS.includes(key) || c[key]) return false;
  c[key] = true;
  return cornerCount(c) === 4;
 }
 function resetCorners(c) { c.tl = false; c.tr = false; c.br = false; c.bl = false; return c; }
 // 3.4.16 (owner: "corner hits are saved for the whole day"): the corners hit today survive the screensaver closing, a
 // wake and a restart, until the Eternal Unlock plays (all four hit) or the local date changes. The stored state is
 // { day: "YYYY-MM-DD" (local), corners: { tl, tr, br, bl } }; main.js keeps it in localStorage under CORNER_STORE_KEY.
 // Pure: recordCorner takes the stored state, today's date and a hit and answers the new state and whether to unlock.
 const CORNER_STORE_KEY = 'core-saver-corners';
 // How long the corners already hit today show when the screensaver starts again, before they fade as usual (ms).
 const BEACON_START_MS = 4000;
 const pad2 = (n) => (n < 10 ? '0' : '') + n;
 function localDay(date) {
  const d = date instanceof Date ? date : new Date(date);
  return Number.isFinite(d.getTime()) ? d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) : '';
 }
 // Today's corners from what was stored: a copy (only the four known keys, true or false), empty for another day.
 function cornersFor(stored, day) {
  const out = createCorners();
  if (!stored || typeof stored !== 'object' || !day || stored.day !== day || !stored.corners || typeof stored.corners !== 'object') return out;
  for (let i = 0; i < CORNER_KEYS.length; i++) out[CORNER_KEYS[i]] = stored.corners[CORNER_KEYS[i]] === true;
  return out;
 }
 // One corner hit on `day`. A repeat changes nothing; the fourth unique corner unlocks and the stored set starts over.
 function recordCorner(stored, day, key) {
  const corners = cornersFor(stored, day);
  if (!CORNER_KEYS.includes(key) || corners[key]) return { state: { day, corners }, unlock: false, added: false };
  corners[key] = true;
  if (cornerCount(corners) === 4) return { state: { day, corners: createCorners() }, unlock: true, added: true };
  return { state: { day, corners }, unlock: false, added: true };
 }
 // What localStorage held, read safely (anything unreadable is nothing stored).
 function parseCornerStore(text) {
  try { const value = JSON.parse(String(text || '')); return value && typeof value === 'object' && typeof value.day === 'string' ? { day: value.day, corners: cornersFor(value, value.day) } : null; } catch (_) { return null; }
 }
 // Where a corner's beacon sits: BEACON_INSET px in from that corner.
 function beaconAt(key, width, height, out) {
  const o = out || {};
  o.x = key === "tr" || key === "br" ? width - BEACON_INSET : BEACON_INSET;
  o.y = key === "bl" || key === "br" ? height - BEACON_INSET : BEACON_INSET;
  return o;
 }

 // Adds to a list that never grows past `cap` (the oldest go first).
 function pushCapped(list, item, cap) { list.push(item); while (list.length > cap) list.shift(); return item; }
 // A spray of sparks: n of them from (x, y) (within `radius`), heading `angle` ± `spread`, at speed px/s, radius r,
 // living `life` ms, colours taken in turn. Spans are [min, max].
 function spray(list, o) {
  const rand = o.rand || Math.random, cap = o.cap || CAPS.SPARKS;
  for (let i = 0; i < o.n; i++) {
   const a = o.angle + (rand() * 2 - 1) * o.spread, v = lerp(o.speed[0], o.speed[1], rand()), d = (o.radius || 0) * Math.sqrt(rand()), da = rand() * TAU;
   pushCapped(list, { x: o.x + Math.cos(da) * d, y: o.y + Math.sin(da) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: lerp(o.r[0], o.r[1], rand()),
    colour: o.colours[i % o.colours.length], born: o.now, life: lerp(o.life[0], o.life[1], rand()) }, cap);
  }
  return list;
 }
 // A corner's rebound spray: inward along the rebound velocity (vx, vy), in the new family colour, crimson and platinum.
 const cornerSpray = (list, x, y, vx, vy, colour, now, rand) => spray(list, { x, y, angle: Math.atan2(vy, vx), spread: SPARK.SPREAD, n: SPARK.CORNER,
  speed: SPARK.SPEED, r: SPARK.R, life: SPARK.LIFE, colours: [colour, SPARK.COLOURS[0], SPARK.COLOURS[1]], now, rand });
 // The explosion's family stardust, every way from the lock.
 const blastSparks = (list, x, y, radius, now, rand) => spray(list, { x, y, radius, angle: 0, spread: Math.PI, n: BLAST_SPARKS.N, speed: BLAST_SPARKS.SPEED,
  r: BLAST_SPARKS.R, life: BLAST_SPARKS.LIFE, colours: FAMILY, now, rand });
 // The explosion's spinning geometric shards (triangles and kites).
 function shardBurst(list, x, y, radius, now, rand) {
  const r = rand || Math.random;
  for (let i = 0; i < SHARD.N; i++) {
   const a = r() * TAU, v = lerp(SHARD.SPEED[0], SHARD.SPEED[1], r()), d = radius * Math.sqrt(r());
   pushCapped(list, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: r() * TAU, vr: (r() * 2 - 1) * SHARD.SPIN,
    size: lerp(SHARD.SIZE[0], SHARD.SIZE[1], r()), sides: r() < 0.5 ? 3 : 4, colour: SHARD.COLOURS[i % SHARD.COLOURS.length], born: now, life: lerp(SHARD.LIFE[0], SHARD.LIFE[1], r()) }, CAPS.SHARDS);
  }
  return list;
 }
 // Moves particles on by dt seconds with drag `drag` per 60th of a second (Math.pow(drag, dt * 60)); drops the dead.
 function stepParticles(list, dt, now, drag) {
  const k = Math.pow(drag, dt * 60);
  for (let i = list.length - 1; i >= 0; i--) {
   const p = list[i];
   if (!(now - p.born < p.life)) { list.splice(i, 1); continue; }
   p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt;
   if (p.vr) p.rot += p.vr * dt;
  }
  return list;
 }
 const particleAlpha = (p, now) => clamp01(1 - (now - p.born) / p.life);

 // The finale at `ms` from its first frame, written into `out`: each beat's progress (0..1) and the values drawn.
 function unlockAt(ms, out) {
  const o = out || {}, t = Math.max(0, ms), U = UNLOCK;
  o.t = t;
  o.stage = t < U.KEYHOLE[0] ? "glide" : t < U.KEY[0] ? "keyhole" : t < U.TURN[0] ? "key" : t < U.SPIN[0] ? "turn" : t < U.BLAST ? "spin" : t < U.REBIRTH[0] ? "blast" : t < U.DUR ? "rebirth" : "done";
  // 0 to 1.15 s: the emblem glides (cubic ease-in-out) and turns, fading as the lock materialises; the beams converge.
  const g = within(t, U.GLIDE);
  o.beams = g; o.glide = easeInOutCubic(g); o.spin = U.GLIDE_SPIN * o.glide;
  o.emblem = 1 - smooth((g - 0.45) / 0.55); o.lock = smooth((g - 0.3) / 0.7);
  // 1.10 to 1.65 s: the keyhole is carved into the stem.
  o.keyhole = smooth(within(t, U.KEYHOLE));
  // 1.65 to 2.45 s: the key comes in from the viewer (1.58x to 1x) and its shaft goes into the slot.
  const k = within(t, U.KEY);
  o.key = k; o.keyAlpha = clamp01(k * 4);
  o.keyScale = lerp(U.KEY_SCALE[0], U.KEY_SCALE[1], easeInOutCubic(k / 0.7));
  o.keyDepth = easeInOutCubic((k - 0.45) / 0.55);
  // 2.55 to 3.65 s: the whole lock turns 90 degrees to the left.
  o.turn = U.TURN_TO * easeInOutCubic(within(t, U.TURN));
  // 3.65 to 5.05 s: the worlds spin up; trails behind them; the overload builds from 4.15 s, the tremor from 4.55 s.
  const spinUp = within(t, U.SPIN), sec = t / 1000;
  o.spinUp = spinUp;
  o.orbitPhase = sec * U.ORBIT_RATE + U.ORBIT_SPIN * Math.pow(spinUp, U.ORBIT_POW);
  o.omega = U.ORBIT_RATE + (spinUp > 0 && spinUp < 1 ? (U.ORBIT_SPIN * U.ORBIT_POW * Math.pow(spinUp, U.ORBIT_POW - 1)) / ((U.SPIN[1] - U.SPIN[0]) / 1000) : 0);
  o.exploded = t >= U.BLAST;
  o.trail = o.exploded ? 0 : clamp01(spinUp * 3);
  o.overload = o.exploded ? 0 : Math.pow(within(t, U.OVERLOAD), 2);
  o.tremor = o.exploded ? 0 : within(t, U.TREMOR);
  // 5.05 s: the explosion and its 0.48 s flash.
  o.flash = o.exploded && t < U.BLAST + U.FLASH_MS ? 1 - (t - U.BLAST) / U.FLASH_MS : 0;
  // 5.19 to 6.80 s: Core's emblem reforms with a gentle spring into its exact size.
  const r = within(t, U.REBIRTH);
  o.reborn = t >= U.REBIRTH[0]; o.rebirth = r;
  o.rebirthScale = o.reborn ? easeOutBack(r) : 0; o.rebirthAlpha = o.reborn ? clamp01(r * 3) : 0;
  o.done = t >= U.DUR;
  return o;
 }
 // The overload's tremor (px) at `ms` for strength 0..1 and amplitude `amp`: quick, small, never a pattern.
 function tremorAt(ms, strength, amp, out) {
  const o = out || {}, a = amp * clamp01(strength);
  o.x = a * (Math.sin(ms * 0.131) + 0.5 * Math.sin(ms * 0.377 + 1.1)) / 1.5;
  o.y = a * (Math.cos(ms * 0.117) + 0.5 * Math.sin(ms * 0.291 + 2.3)) / 1.5;
  return o;
 }
 // The reborn emblem's turn at rebirth progress k (0..1): upright out of the flash, turning fast and settling to the
 // bounce's own rate at spinBoost 1.4, so the handoff does not jump.
 function rebirthRot(k, spinDir) {
  const span = (UNLOCK.REBIRTH[1] - UNLOCK.REBIRTH[0]) / 1000, q = clamp01(k), dir = spinDir < 0 ? -1 : 1;
  return dir * (REBIRTH_SPIN.RATE * q * span + (REBIRTH_SPIN.EXTRA * span / 3) * (1 - Math.pow(1 - q, 3)));
 }

 globalThis.CoreSaverLogic = { FAMILY, FAMILY_LIGHT, FAMILY_DARK, MODES, EMBLEM_HALF, CORNER_SLOP, BURN, CARD, CLOCK, CLOCK_SPAN, BAR_OFFSETS, RIPPLE, GLINT_MS, WARP_MS, RECOIL,
  CORNER_RINGS, SPARK, HALO, CAPS, CORNER_KEYS, BEACON_INSET, UNLOCK, SHARD, BLAST_SPARKS, BLAST_RINGS, REBIRTH_SPIN,
  mode, fps, createBounce, stepBounce, cornerOf, previewCorner, rippleAt, recoilScale, orbitWorlds, worldsAt, brightness, drift, cardAt, clockAt, cardOnBeat, musicCards, musicTime,
  CORNER_STORE_KEY, BEACON_START_MS, localDay, cornersFor, recordCorner, parseCornerStore,
  clamp01, smooth, easeInOutCubic, easeOutBack, createCorners, cornerCount, markCorner, resetCorners, beaconAt, beaconFade, BEACON_SHOW_MS, BEACON_FADE_MS, pushCapped, spray, cornerSpray, blastSparks,
  shardBurst, stepParticles, particleAlpha, unlockAt, tremorAt, rebirthRot };
})();
