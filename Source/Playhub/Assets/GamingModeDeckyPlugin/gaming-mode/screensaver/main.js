"use strict";
// Core Starfield (Mark IV form, 3.4.6). Two modes over Core's one starfield (logic.js has the rules; the look is Gemini's
// working page, docs/eternal/brand/gemini-screensaver-2026-12-04.html):
// - Bounce (default; the DVD theme stays): Core's 2.5D emblem bounces round the screen; each wall it hits gives its
//   world the next family colour, rings a coloured ripple where it touched and recoils a little; a corner glints and
//   sends the stars past in radial streaks. 3.4.8: a corner rings a double shockwave, sprays stardust along the rebound
//   and lights a halo behind the turning glint; each hit corner keeps a small pulsing beacon, and the fourth unique
//   corner plays the Eternal Unlock (6.8 s: the emblem glides into Eternal's lock, a key turns it, the worlds spin up,
//   it bursts, and Core's emblem is reborn and bounces on). The beacons go with the unlock; reduced motion skips it all.
// - Orbit: Eternal's solid platinum lock with the five worlds circling slowly, each on a dark halo.
// Both (burn-in: nothing static): every minute the stars gather into the time in the middle of the screen, hold and
// scatter, the date and weather fading in and out beneath it (logic.js clockAt); half a minute later, while a song
// plays, the Now Playing bar fades in and out at the bottom on the same beat, a little to one side or the other each
// minute (cardOnBeat). Everything drifts, dims after a while, then goes black. 60 fps while awake (30 once dimmed,
// paused while the page is hidden), drawn at the device's pixel ratio; every mark is decoded before it is needed. The plugin pushes its state through window.__playhubCircles.update (the name is kept so older plugin code
// still reaches it): clock, date, weather, cards, locale, mode. Any button wakes (Steam); the plugin plays the wake beat.
(() => {
 const L = globalThis.CoreSaverLogic, M = globalThis.CoreSaverMarks || {}, S = globalThis.CoreStarfield;
 const canvas = document.getElementById('circles'), ctx = canvas.getContext('2d');
 const $ = (id) => (typeof document.getElementById === 'function' ? document.getElementById(id) : null);
 const CRIMSON = '224,49,74', WHITE = '234,240,248', PLAT = '214,220,228', TAU = Math.PI * 2;
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now(), wallStart = Date.now();
 // The wall clock on the frame clock (the minute's beat follows performance.now(), as every other timer here does).
 const wall = (now) => wallStart + (now - start);
 let state = { locale: navigator.language, mode: 'bounce' }, received = performance.now();
 let width = 0, height = 0, dpr = 1, frame = 0, stopped = false, hidden = false, last = null;
 // Core's one starfield (src/coreStarfield.ts, shipped in marks.js), Gemini's depth model and its 4.8% crimson.
 const field = S && S.createStarfield ? S.createStarfield(S.STARFIELD_MAX_COUNT, 'show') : null;
 let boostUntil = 0, flashUntil = 0, bounce = null, trail = [], trailSeq = 0, ripples = [], recoil = 0;
 // The minute's clock: the stars that form it, when it began, the minute it shows.
 let cons = null, clockStart = null, lastMinute = null, firstFormed = false;
 // 3.4.8: the corners hit so far (their beacons), the finale while it plays, its particles. The objects below are
 // reused every frame: only particles and rings are made, when something happens.
 const cornersHit = L.createCorners();
 let unlockAnim = null, sparks = [], shards = [], pendingCorner = null, awake = true, beaconsDrawn = 0, lastCornerAt = 0;
 // 3.4.16: the corners hit today are kept for the whole day (logic.js recordCorner), in localStorage, across closes,
 // wakes and restarts; only the unlock or a new day starts them over.
 const store = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { return null; } })();
 const readStore = () => { try { return store ? L.parseCornerStore(store.getItem(L.CORNER_STORE_KEY)) : null; } catch (_) { return null; } };
 const writeStore = (value) => { try { if (store) store.setItem(L.CORNER_STORE_KEY, JSON.stringify(value)); } catch (_) { /* Kept for this session only. */ } };
 let cornerDay = L.localDay(new Date()), dayCheckedAt = 0;
 function loadCorners() { const today = L.cornersFor(readStore(), cornerDay); for (let i = 0; i < L.CORNER_KEYS.length; i++) cornersHit[L.CORNER_KEYS[i]] = today[L.CORNER_KEYS[i]]; }
 loadCorners();
 // Corners already hit today show for BEACON_START_MS when the screensaver starts, then fade as usual.
 if (L.cornerCount(cornersHit)) lastCornerAt = start - (L.BEACON_SHOW_MS - L.BEACON_START_MS);
 const phase = {}, worldsOut = [], shake = { x: 0, y: 0 }, spot = { x: 0, y: 0 }, ring = {}, pt = { x: 0, y: 0 };

 // The marks as images, redrawn from the brand's SVG at the size they are shown (sharp at 4K).
 const images = new Map();
 function image(key, svg, w, h) {
  const id = key + '@' + w + 'x' + h; let img = images.get(id);
  if (img || typeof Image !== 'function' || !svg) return img;
  img = new Image();
  // The marks are standalone SVGs; drawn at the size they are shown.
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/^<svg([^>]*?) width="[^"]*" height="[^"]*"/, `<svg$1 width="${w}" height="${h}"`));
  images.set(id, img);
  if (images.size > 32) images.delete(images.keys().next().value);
  return img;
 }
 const ready = (img) => img && img.complete !== false && (img.naturalWidth === undefined || img.naturalWidth > 0);
 const emblemSvg = (i) => M.emblemTemplate && M.emblemTemplate.split('{WORLD_LIGHT}').join(L.FAMILY_LIGHT[i]).split('{WORLD_DARK}').join(L.FAMILY_DARK[i]).split('{WORLD}').join(L.FAMILY[i]);

 // Every colour of the emblem and Eternal's lock, decoded at the size they are drawn, as soon as the size is known: a
 // wall hit never waits for a new image.
 const emblemSize = () => Math.max(84, Math.min(width, height) * 0.21);
 const lockSize = () => { const size = Math.min(width, height) * 0.52; return { w: size * 0.95, h: size * 0.95 }; };
 function preload() {
  const px = Math.round(emblemSize() * dpr);
  for (let i = 0; i < L.FAMILY.length; i++) decode(image('core-' + i, emblemSvg(i), px, px));
  const lock = lockSize(); decode(image('eternal', M.eternal, Math.round(lock.w * dpr), Math.round(lock.h * dpr)));
 }
 const decode = (img) => { try { if (img && typeof img.decode === 'function') img.decode().catch(() => {}); } catch (_) { /* Drawn when it is ready. */ } };
 function resize() {
  width = innerWidth; height = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  bounce = null; cancelUnlock(); images.clear(); preload();
 }
 function dot(x, y, r, color, alpha) { ctx.fillStyle = 'rgba(' + color + ',' + alpha.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

 // ---------- text: date and weather under the clock, the Now Playing bar ----------
 // The words are worked out once a minute (and when the plugin's clock or locale changes), never every frame.
 let words = { key: '', time: null, date: '' }, formats = { locale: null };
 function formatters() {
  const locale = state.locale || undefined;
  if (formats.locale !== (locale || '')) {
   formats = { locale: locale || '', time: new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }),
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'long' }), day: new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric' }) };
  }
  return formats;
 }
 function currentWords() {
  const key = Math.floor(Date.now() / 60000) + '|' + (state.locale || '') + '|' + (state.clockText || '') + '|' + (state.dateText || '');
  if (words.key === key) return words;
  const f = formatters(), d = new Date(), steam = (state.clockText || '').trim();
  let time;
  if (/\d/.test(steam)) { const m = /^(.*?)(\s*[AaPp]\.?\s?[Mm]\.?)?$/.exec(steam); time = { time: m[1].trim(), period: (m[2] || '').trim() }; }
  else { const parts = f.time.formatToParts(d); time = { time: parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim(), period: (parts.find((p) => p.type === 'dayPeriod') || {}).value || '' }; }
  words = { key, time, date: state.dateText || (f.weekday.format(d) + '  ·  ' + f.day.format(d)) };
  return words;
 }
 const timeParts = () => currentWords().time;
 const dateText = () => currentWords().date;
 // A style is written only when it changes (the bar's place changes once a minute, its fade a few times a second).
 const setStyle = (el, key, value) => { if (el && el.style[key] !== value) el.style[key] = value; };
 const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
 function text(now, clockAlpha) {
  const idle = now - start, dx = Math.sin(idle / 1000 / 53) * 12, dy = Math.sin(idle / 1000 / 37) * 7;
  const clock = $('clock');
  if (clock) {
   setText($('date'), dateText());
   setText($('weather'), [state.weatherTemp, state.weatherText || state.weatherIcon].filter(Boolean).join('  ·  '));
   clock.style.opacity = (clockAlpha * 0.86).toFixed(3);
   if (clockAlpha > 0) setStyle(clock, 'transform', `translate(calc(-50% + ${dx.toFixed(1)}px), ${dy.toFixed(1)}px)`);
  }
  const card = $('card'), beat = L.cardOnBeat(wall(now), state.cards);
  if (!card) return;
  if (!beat || beat.alpha <= 0.005) { setStyle(card, 'opacity', '0'); return; }
  const song = beat.card;
  setText($('card-kind'), song.kind || ''); setText($('card-title'), song.title); setText($('card-subtitle'), song.subtitle ? '· ' + song.subtitle : '');
  const art = $('card-art'), glyph = $('card-glyph'), src = song.image || '';
  if (art) { if (art.getAttribute('src') !== src) { if (src) art.setAttribute('src', src); else art.removeAttribute('src'); } setStyle(art, 'display', src ? 'block' : 'none'); }
  setStyle(glyph, 'display', src ? 'none' : '');
  const time = L.musicTime(song, now - received);
  setText($('card-time'), time ? time.text : '');
  setStyle($('card-fill'), 'width', time ? (time.share * 100).toFixed(1) + '%' : '0%');
  const slide = (1 - beat.alpha) * 12, x = L.BAR_OFFSETS[beat.spot] + dx * 0.8;
  setStyle(card, 'opacity', (beat.alpha * 0.95).toFixed(3));
  setStyle(card, 'transform', `translate(calc(-50% + ${x.toFixed(0)}px), ${(dy * 0.5 + slide).toFixed(0)}px)`);
 }

 // ---------- the minute's clock: stars gather into the time, hold, scatter ----------
 // The time is drawn once a minute on a small fixed canvas (CLOCK_CANVAS) and its points scaled to the screen: no
 // full-screen (4K) read-back. The text is as tall on screen as before: 28% of the height, centred at 43%.
 const CLOCK_CANVAS = { w: 640, h: 240 };
 let clockCanvas = null;
 function form(now) {
  clockStart = now;
  if (!width || typeof document.createElement !== 'function') { cons = null; return; }
  const text = timeParts().time, size = Math.round(height * 0.28), k = size / (CLOCK_CANVAS.h * 0.7);
  const off = clockCanvas || (clockCanvas = document.createElement('canvas'));
  off.width = CLOCK_CANVAS.w; off.height = CLOCK_CANVAS.h; const o = off.getContext && off.getContext('2d', { willReadFrequently: true }); if (!o) { cons = null; return; }
  o.clearRect(0, 0, CLOCK_CANVAS.w, CLOCK_CANVAS.h);
  o.fillStyle = '#fff'; o.textAlign = 'center'; o.textBaseline = 'middle'; o.font = '600 ' + Math.round(CLOCK_CANVAS.h * 0.7) + 'px "Core Display", "Motiva Sans", Helvetica, sans-serif';
  o.fillText(text, CLOCK_CANVAS.w / 2, CLOCK_CANVAS.h / 2, CLOCK_CANVAS.w - 8);
  const data = o.getImageData(0, 0, CLOCK_CANVAS.w, CLOCK_CANVAS.h).data, step = Math.max(2, Math.round(Math.max(3, size / 20) / k)), points = [];
  for (let y = 0; y < CLOCK_CANVAS.h; y += step) for (let x = 0; x < CLOCK_CANVAS.w; x += step) if (data[(y * CLOCK_CANVAS.w + x) * 4 + 3] > 140)
   points.push([width / 2 + (x - CLOCK_CANVAS.w / 2) * k, height * 0.43 + (y - CLOCK_CANVAS.h / 2) * k]);
  for (let i = points.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [points[i], points[j]] = [points[j], points[i]]; }
  cons = points.slice(0, 420).map(([x, y]) => {
   const a = Math.random() * TAU, r = Math.max(width, height) * (0.55 + Math.random() * 0.45), k = Math.random();
   return { tx: x, ty: y, sx: Math.random() * width, sy: Math.random() * height, ex: width / 2 + Math.cos(a) * r, ey: height / 2 + Math.sin(a) * r,
    r: 0.85 + Math.random() * 1.25, p: Math.random() * TAU, c: k < 0.06 ? CRIMSON : k < 0.36 ? WHITE : PLAT };
  });
 }
 function constellation(now) {
  const minute = Math.floor(wall(now) / 60000);
  if (lastMinute === null) lastMinute = minute;
  if (!firstFormed && now - start > L.CLOCK.FIRST * 1000) { firstFormed = true; form(now); }
  else if (minute !== lastMinute) { lastMinute = minute; form(now); }
  if (clockStart === null) return 0;
  const phase = L.clockAt((now - clockStart) / 1000);
  if (!phase) { cons = null; return 0; }
  if (cons) {
   const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);
   for (const s of cons) {
    let x, y, a;
    if (reduced) { if (phase.stage === 'scatter') continue; x = s.tx; y = s.ty; a = 0.85; }
    else if (phase.stage === 'gather') { const k = ease(phase.k); x = s.sx + (s.tx - s.sx) * k; y = s.sy + (s.ty - s.sy) * k; a = 0.25 + 0.65 * k; }
    else if (phase.stage === 'hold') { x = s.tx; y = s.ty; a = 0.72 + 0.24 * Math.sin(now / 1000 * 2.2 + s.p); }
    else { const e = phase.k * phase.k; x = s.tx + (s.ex - s.tx) * e; y = s.ty + (s.ey - s.ty) * e; a = 0.88 * (1 - phase.k); }
    dot(x, y, s.r, s.c, a);
   }
  }
  return phase.alpha;
 }

 // ---------- the two modes ----------
 function corner(now) { flashUntil = now + L.GLINT_MS; boostUntil = now + L.WARP_MS; }
 // Gradients are made once, at unit size, and placed with translate/scale: nothing new per frame.
 const gradients = new Map();
 const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
 function gradient(key) {
  let g = gradients.get(key);
  if (g || typeof ctx.createRadialGradient !== 'function') return g;
  const stops = (list) => { list.forEach(([at, colour]) => g.addColorStop(at, colour)); return g; };
  if (key.startsWith('halo:')) { const c = rgb(key.slice(5)); g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); stops([[0, `rgba(${c},0.95)`], [0.45, `rgba(${c},0.38)`], [1, `rgba(${c},0)`]]); }
  else if (key === 'overload') { g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); stops([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,214,238,0.8)'], [0.65, 'rgba(255,79,180,0.32)'], [1, 'rgba(255,79,180,0)']]); }
  else if (key === 'flash') { g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); stops([[0, 'rgba(255,255,255,1)'], [0.32, 'rgba(255,236,240,0.92)'], [0.68, `rgba(${CRIMSON},0.5)`], [1, `rgba(${CRIMSON},0)`]]); }
  else if (key === 'beam') { g = ctx.createLinearGradient(0, 0, 1, 0); stops([[0, 'rgba(255,79,180,0)'], [0.35, 'rgba(255,79,180,0.85)'], [1, 'rgba(255,255,255,1)']]); }
  else if (key === 'plat') { g = ctx.createLinearGradient(-14, -50, 14, 12); stops([[0, '#FFFFFF'], [0.35, '#E5ECF5'], [0.7, '#BFCAD9'], [1, '#8795AA']]); }
  else if (key === 'chamfer') { g = ctx.createLinearGradient(-9, -16, 9, 18); stops([[0, '#8B98AC'], [0.4, '#F1F5FB'], [0.7, '#BDC8D8'], [1, '#FFFFFF']]); }
  if (g) gradients.set(key, g);
  return g;
 }
 // A four-pointed star of light at the origin (the glint's shape, Gemini's), filled with the current style.
 function star(r) {
  ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.07, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.07, 0); ctx.closePath();
  ctx.moveTo(-r * 0.8, 0); ctx.lineTo(0, -r * 0.07); ctx.lineTo(r * 0.8, 0); ctx.lineTo(0, r * 0.07); ctx.closePath(); ctx.fill();
 }
 // The corner's glint at (x, y): a soft halo in the new family colour behind a white star that turns as it fades.
 function drawGlint(x, y, size, lit, colour, spinDir) {
  if (!(lit > 0)) return;
  ctx.save(); ctx.translate(x, y);
  if (!reduced) {
   const halo = gradient('halo:' + colour);
   if (halo) {
    const R = size * (L.HALO.R + (1 - lit) * L.HALO.GROW);
    ctx.save(); ctx.globalAlpha = lit * L.HALO.ALPHA; ctx.scale(R, R); ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
   }
   ctx.rotate((1 - lit) * L.HALO.TURN * spinDir);
  }
  ctx.globalAlpha = lit; ctx.fillStyle = '#FFFFFF'; star(size * 0.55 * lit); ctx.restore();
 }
 // A corner hit (a real one or the preview's): two rings, the rebound spray, the corner counted toward the unlock.
 function cornerHit(event, now) {
  const rings = L.CORNER_RINGS;
  for (let i = 0; i < rings.length; i++) L.pushCapped(ripples, { x: event.at.x, y: event.at.y, color: rings[i].color || event.colour, born: now + rings[i].delay, spec: rings[i] }, L.CAPS.RIPPLES);
  L.cornerSpray(sparks, event.at.x, event.at.y, bounce.vx, bounce.vy, event.colour, now, Math.random);
  lastCornerAt = now;
  if (!awake) return false;
  cornerDay = L.localDay(new Date());
  const result = L.recordCorner(readStore() || { day: cornerDay, corners: { ...cornersHit } }, cornerDay, event.key);
  writeStore(result.state);
  // The fourth corner: all four beacons stay lit for the unlock's beams (the stored set has already started over).
  if (result.unlock) { for (let i = 0; i < L.CORNER_KEYS.length; i++) cornersHit[L.CORNER_KEYS[i]] = true; return true; }
  for (let i = 0; i < L.CORNER_KEYS.length; i++) cornersHit[L.CORNER_KEYS[i]] = result.state.corners[L.CORNER_KEYS[i]];
  return false;
 }
 function drawTrail(now, size) {
  while (trail.length && now - trail[0].at > 3600) trail.shift();
  for (let i = 0; i < trail.length; i++) { const p = trail[i]; dot(p.x, p.y + size * 0.1, 1.35, p.red ? CRIMSON : PLAT, 0.22 * (1 - (now - p.at) / 3600)); }
 }
 // The rings: a wall's, a corner's two, the finale's shockwave. A ring waits (undrawn) until it is born.
 function drawRipples(now) {
  for (let i = ripples.length - 1; i >= 0; i--) {
   const rp = ripples[i];
   if (now < rp.born) continue;
   if (!L.rippleAt(now - rp.born, rp.corner, rp.spec, ring)) { ripples.splice(i, 1); continue; }
   ctx.save(); ctx.strokeStyle = rp.color; ctx.globalAlpha = ring.alpha; ctx.lineWidth = ring.width;
   ctx.beginPath(); ctx.arc(rp.x, rp.y, ring.radius, 0, TAU); ctx.stroke(); ctx.restore();
  }
 }
 // Stardust sparks and the explosion's shards: moved on, faded, gone when their time is up.
 function drawParticles(dt, now) {
  if (sparks.length) {
   L.stepParticles(sparks, dt, now, L.SPARK.DRAG); ctx.save();
   for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; ctx.globalAlpha = L.particleAlpha(p, now) * 0.9; ctx.fillStyle = p.colour; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); }
   ctx.restore();
  }
  if (shards.length) {
   L.stepParticles(shards, dt, now, L.SHARD.DRAG); ctx.save();
   for (let i = 0; i < shards.length; i++) {
    const p = shards[i], r = p.size; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = L.particleAlpha(p, now);
    ctx.beginPath();
    if (p.sides === 3) { ctx.moveTo(0, -r); ctx.lineTo(r * 0.82, r * 0.6); ctx.lineTo(-r * 0.7, r * 0.5); }
    else { ctx.moveTo(0, -r); ctx.lineTo(r * 0.42, 0); ctx.lineTo(0, r * 0.7); ctx.lineTo(-r * 0.42, 0); }
    ctx.closePath(); ctx.fillStyle = p.colour; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.restore();
   }
   ctx.restore();
  }
 }
 // A small pulsing star in from each corner hit so far (`fade` 1 shown, 0 gone). Never once motion is reduced.
 function drawBeacons(now, fade) {
  beaconsDrawn = 0;
  if (reduced || !(fade > 0)) return;
  ctx.save(); ctx.fillStyle = '#FFFFFF';
  for (let i = 0; i < L.CORNER_KEYS.length; i++) {
   const key = L.CORNER_KEYS[i];
   if (!cornersHit[key]) continue;
   L.beaconAt(key, width, height, spot);
   const pulse = 0.5 + 0.5 * Math.sin((now / 1000) * 2.4 + i * 1.7);
   ctx.save(); ctx.translate(spot.x, spot.y); ctx.rotate(Math.sin((now / 1000) * 0.6 + i) * 0.35);
   ctx.globalAlpha = (0.3 + 0.42 * pulse) * fade; star(5 + 2.2 * pulse); ctx.restore();
   beaconsDrawn++;
  }
  ctx.restore();
 }
 function drawBounce(dt, now) {
  const size = emblemSize(), speed = Math.min(width, height) * 0.21;
  if (!bounce) bounce = L.createBounce(width, height, size, 7 + Math.floor(Math.random() * 1000));
  let event = L.stepBounce(bounce, reduced ? 0 : dt, speed), unlock = false;
  // The corner-hit preview: a corner where the emblem is now (on the next frame without a real hit).
  if (!event.hit && pendingCorner) { event = L.previewCorner(bounce, pendingCorner === 'auto' ? null : pendingCorner); pendingCorner = null; }
  if (event.hit) {
   recoil = reduced ? 0 : 1;
   // Zero-G spin: each wall flips the turn and kicks it a little, a corner more.
   bounce.spinDir = -bounce.spinDir; bounce.spinBoost = event.corner ? 2.2 : 0.7;
   if (!reduced) {
    if (event.corner) unlock = cornerHit(event, now);
    else L.pushCapped(ripples, { x: event.at.x, y: event.at.y, color: event.colour, born: now, corner: false }, L.CAPS.RIPPLES);
   }
   if (event.corner) corner(now);
  }
  // A faint trail of stardust behind the emblem.
  if (!reduced && (!trail.length || now - trail[trail.length - 1].at > 90)) trail.push({ x: bounce.x, y: bounce.y, at: now, red: trailSeq++ % 5 === 0 });
  drawTrail(now, size);
  // The wall's ripple rings.
  drawRipples(now);
  recoil = Math.max(0, recoil - dt * L.RECOIL.SETTLE);
  const px = Math.round(size * dpr), img = image('core-' + bounce.colour, emblemSvg(bounce.colour), px, px);
  if (!reduced) {
   bounce.spinBoost = Math.max(0, bounce.spinBoost - dt * 1.6);
   bounce.rot = (bounce.rot + bounce.spinDir * (0.42 + bounce.spinBoost * 0.65) * dt) % TAU;
  }
  if (ready(img)) {
   const s = size * L.recoilScale(recoil);
   ctx.save(); ctx.translate(bounce.x, bounce.y); if (!reduced) ctx.rotate(bounce.rot);
   ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore();
  }
  drawParticles(dt, now);
  // The corner's glint: a four-pointed star of white light at the emblem's heart, a halo behind it.
  const lit = flashUntil > now ? (flashUntil - now) / L.GLINT_MS : 0;
  drawGlint(bounce.x, bounce.y, size, lit, L.FAMILY[bounce.colour], bounce.spinDir);
  drawBeacons(now, L.beaconFade(now - lastCornerAt));
  // The fourth unique corner: the unlock starts next frame, from exactly where the emblem was just drawn.
  if (unlock) unlockAnim = { start: null, t: 0, stage: 'glide', blasted: false, fromX: bounce.x, fromY: bounce.y, fromRot: bounce.rot, fromColor: bounce.colour, fromScale: L.recoilScale(recoil), spinDir: bounce.spinDir };
 }

 // ---------- 3.4.8: the Eternal Unlock ----------
 // 3.4.16: the beacons follow what is stored for today (empty after an unlock, which already started the set over).
 function cancelUnlock() { unlockAnim = null; pendingCorner = null; L.resetCorners(cornersHit); loadCorners(); shards.length = 0; beaconsDrawn = 0; }
 // A point on the worlds' orbit (around the origin, tilted -15 degrees as in Orbit), written into `pt`.
 const TILT = (-15 * Math.PI) / 180, TILT_C = Math.cos(TILT), TILT_S = Math.sin(TILT);
 function orbitPoint(a, rx, ry) { const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; pt.x = ex * TILT_C - ey * TILT_S; pt.y = ex * TILT_S + ey * TILT_C; return pt; }
 function drawWorld(w, rx, ry, S, trailK, omega, base) {
  const r = S * 0.026 * w.scale;
  if (trailK > 0) {
   // The motion arc: ten coloured steps behind the world, brighter near it.
   const step = Math.min(0.14, omega * 0.022);
   ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = w.colour;
   for (let i = 1; i <= L.UNLOCK.TRAIL_STEPS; i++) {
    orbitPoint(w.t - i * step, rx, ry); ctx.globalAlpha = base * trailK * 0.6 * (1 - i / (L.UNLOCK.TRAIL_STEPS + 1));
    ctx.beginPath(); ctx.arc(pt.x, pt.y, r * (1 - i * 0.05), 0, TAU); ctx.fill();
   }
   ctx.restore();
  }
  orbitPoint(w.t, rx, ry); ctx.globalAlpha = base;
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.beginPath(); ctx.arc(pt.x, pt.y, r + 3.5, 0, TAU); ctx.fill();
  ctx.fillStyle = w.colour; ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.beginPath(); ctx.arc(pt.x - r * 0.28, pt.y - r * 0.28, r * 0.3, 0, TAU); ctx.fill();
 }
 // The keyhole's outline: a round top and a slot widening downward (local units, about the lock's own), grown by g.
 function keyholePath(g) {
  ctx.beginPath(); ctx.arc(0, -6, 7.2 + g, 0, TAU); ctx.closePath();
  ctx.moveTo(-3.2 - g, -1); ctx.lineTo(3.2 + g, -1); ctx.lineTo(5.4 + g, 16 + g); ctx.lineTo(-5.4 - g, 16 + g); ctx.closePath();
 }
 // The keyhole on the lock's stem, in the lock's frame: a brushed-platinum chamfer round a dark slot.
 function drawKeyhole(a, dh, base) {
  const k = (dh / 256) * L.UNLOCK.KEYHOLE_SCALE * (0.6 + 0.4 * a);
  ctx.save(); ctx.translate(0, dh * L.UNLOCK.KEYHOLE_Y); ctx.scale(k, k); ctx.globalAlpha = base * a;
  keyholePath(1.6); ctx.fillStyle = gradient('chamfer') || '#C8D3E2'; ctx.fill();
  keyholePath(0); ctx.fillStyle = '#06070C'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.restore();
 }
 // The platinum key, in the lock's frame, its collar on the keyhole's mouth: a vertical oval bow with Eternal's pink
 // diamond, a collar, and a shaft that comes toward the slot from the viewer and goes into it (it shortens as it goes).
 function drawKey(P, dh, base) {
  const u = (dh / L.UNLOCK.KEY_UNITS) * P.keyScale, plat = gradient('plat') || '#E5ECF5';
  ctx.save(); ctx.translate(0, dh * L.UNLOCK.KEYHOLE_Y - 6 * (dh / 256) * L.UNLOCK.KEYHOLE_SCALE); ctx.scale(u, u); ctx.globalAlpha = base * P.keyAlpha;
  const len = 30 * (1 - P.keyDepth);
  if (len > 0.5) {
   ctx.fillStyle = plat; ctx.beginPath(); ctx.moveTo(-3.6, 3); ctx.lineTo(3.6, 3); ctx.lineTo(2.6, 3 + len); ctx.lineTo(-2.6, 3 + len); ctx.closePath(); ctx.fill();
   if (len > 9) { ctx.fillRect(2.4, 3 + len - 9, 4.2, 3); ctx.fillRect(2.4, 3 + len - 4.5, 3, 3); }
   ctx.strokeStyle = 'rgba(6,7,12,0.55)'; ctx.lineWidth = 0.8; ctx.stroke();
  }
  ctx.fillStyle = '#5A667A'; ctx.fillRect(-9.8, -3.8, 19.6, 7.6);
  ctx.fillStyle = plat; ctx.fillRect(-9, -3, 18, 6); ctx.fillRect(-3.4, -13, 6.8, 10);
  ctx.save(); ctx.translate(0, -30); ctx.scale(14, 19); ctx.fillStyle = '#5A667A'; ctx.beginPath(); ctx.arc(0, 0, 1.06, 0, TAU); ctx.fill();
  ctx.fillStyle = plat; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#3B0623'; ctx.beginPath(); ctx.moveTo(0, -41.5); ctx.lineTo(-7.2, -30); ctx.lineTo(0, -18.5); ctx.lineTo(7.2, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FF4FB4'; ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(-6, -30); ctx.lineTo(0, -20); ctx.lineTo(6, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFF3FA'; ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(-2.4, -30); ctx.lineTo(0, -26); ctx.lineTo(2.4, -30); ctx.closePath(); ctx.fill();
  ctx.restore();
 }
 // The four beacons become pink-to-white beams that run in to the centre.
 function drawBeams(g, cx, cy) {
  const beam = gradient('beam');
  if (!beam || g >= 1) return;
  const head = L.easeInOutCubic(g / 0.8), tail = L.easeInOutCubic((g - 0.25) / 0.75), alpha = g < 0.85 ? 1 : (1 - g) / 0.15;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = beam;
  for (let i = 0; i < L.CORNER_KEYS.length; i++) {
   L.beaconAt(L.CORNER_KEYS[i], width, height, spot);
   const dx = cx - spot.x, dy = cy - spot.y, len = Math.hypot(dx, dy) * (head - tail);
   if (len < 1) continue;
   ctx.save(); ctx.translate(spot.x + dx * tail, spot.y + dy * tail); ctx.rotate(Math.atan2(dy, dx)); ctx.scale(len, 1);
   ctx.globalAlpha = alpha * 0.35; ctx.fillRect(0, -4.5, 1, 9); ctx.globalAlpha = alpha; ctx.fillRect(0, -1.2, 1, 2.4); ctx.restore();
  }
  ctx.restore();
 }
 function radialAt(key, x, y, R, alpha, lighter) {
  const g = gradient(key);
  if (!g || !(alpha > 0)) return;
  ctx.save(); if (lighter) ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, alpha); ctx.translate(x, y); ctx.scale(R, R);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
 }
 function blast(now, cx, cy, S) {
  L.shardBurst(shards, cx, cy, S * 0.22, now, Math.random);
  L.blastSparks(sparks, cx, cy, S * 0.3, now, Math.random);
  const rings = L.BLAST_RINGS;
  for (let i = 0; i < rings.length; i++) L.pushCapped(ripples, { x: cx, y: cy, color: rings[i].color, born: now + rings[i].delay, spec: rings[i] }, L.CAPS.RIPPLES);
  boostUntil = now + L.UNLOCK.WARP_MS;
 }
 function drawUnlock(dt, now) {
  const u = unlockAnim;
  if (u.start === null) u.start = now;
  const t = now - u.start, size = emblemSize(), cx = width / 2, cy = height * L.UNLOCK.CY;
  if (t >= L.UNLOCK.DUR) {
   // The handoff: the bounce goes on from the centre, turning as the reborn emblem was, the corners back to 0/4.
   bounce.x = cx; bounce.y = cy; bounce.rot = L.rebirthRot(1, u.spinDir) % TAU; bounce.spinBoost = L.UNLOCK.SPIN_BOOST; bounce.colour = 0;
   recoil = 0; cancelUnlock(); drawBounce(0, now); return;
  }
  const P = L.unlockAt(t, phase), { w: dw, h: dh } = lockSize(), S = Math.min(width, height) * 0.52;
  u.t = t; u.stage = P.stage;
  drawTrail(now, size);
  if (P.beams < 1) { drawBeacons(now, 1 - Math.min(1, P.beams * 2.5)); drawBeams(P.beams, cx, cy); } else beaconsDrawn = 0;
  drawRipples(now);
  if (!P.exploded) {
   L.tremorAt(t, P.tremor, Math.min(width, height) * 0.006, shake);
   const ax = cx + shake.x, ay = cy + shake.y, rx = S * 0.66, ry = S * 0.21;
   if (P.lock > 0) {
    // The assembly turns as one: orbit, worlds, lock, keyhole and key.
    ctx.save(); ctx.translate(ax, ay); if (P.turn) ctx.rotate(P.turn); ctx.globalAlpha = P.lock;
    ctx.strokeStyle = 'rgba(214,220,228,0.18)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i <= 96; i++) { orbitPoint((i / 96) * TAU, rx, ry); if (i) ctx.lineTo(pt.x, pt.y); else ctx.moveTo(pt.x, pt.y); }
    ctx.stroke();
    L.worldsAt(P.orbitPhase, worldsOut);
    for (let i = 0; i < worldsOut.length; i++) if (!worldsOut[i].front) drawWorld(worldsOut[i], rx, ry, S, P.trail, P.omega, P.lock);
    const img = image('eternal', M.eternal, Math.round(dw * dpr), Math.round(dh * dpr)), k = 0.7 + 0.3 * P.lock;
    ctx.globalAlpha = P.lock;
    if (ready(img)) ctx.drawImage(img, (-dw * k) / 2, (-dh * k) / 2, dw * k, dh * k);
    // Mark V: the lock is the open keyhole itself (its opening is the slot), so no keyhole is drawn on it; the key
    // still goes into the opening. The unlock's motion is redone with the animation spec (beaming stem glow).
    if (P.keyhole > 0 && L.UNLOCK.DRAW_KEYHOLE) drawKeyhole(P.keyhole, dh, P.lock);
    if (P.key > 0) drawKey(P, dh, P.lock);
    for (let i = 0; i < worldsOut.length; i++) if (worldsOut[i].front) drawWorld(worldsOut[i], rx, ry, S, P.trail, P.omega, P.lock);
    ctx.restore();
   }
   radialAt('overload', ax, ay, dw * (0.28 + 0.36 * P.overload), P.overload * 0.9, true);
   if (P.emblem > 0) {
    // Frame 1 draws the emblem exactly where the bounce left it (glide 0, spin 0, the same scale).
    const g = P.glide, x = u.fromX + (cx - u.fromX) * g, y = u.fromY + (cy - u.fromY) * g, s = size * (u.fromScale + (1 - u.fromScale) * g);
    const px = Math.round(size * dpr), img = image('core-' + u.fromColor, emblemSvg(u.fromColor), px, px);
    if (ready(img)) { ctx.save(); ctx.globalAlpha = P.emblem; ctx.translate(x, y); ctx.rotate(u.fromRot + u.spinDir * P.spin); ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore(); }
    const lit = flashUntil > now ? (flashUntil - now) / L.GLINT_MS : 0;
    drawGlint(x, y, size, lit * P.emblem, L.FAMILY[u.fromColor], u.spinDir);
   }
  } else if (!u.blasted) { u.blasted = true; blast(now, cx, cy, S); }
  drawParticles(dt, now);
  if (P.reborn) {
   const px = Math.round(size * dpr), img = image('core-0', emblemSvg(0), px, px), s = size * P.rebirthScale;
   if (ready(img) && s > 0) { ctx.save(); ctx.globalAlpha = P.rebirthAlpha; ctx.translate(cx, cy); ctx.rotate(L.rebirthRot(P.rebirth, u.spinDir)); ctx.drawImage(img, -s / 2, -s / 2, s, s); ctx.restore(); }
  }
  if (P.flash > 0) radialAt('flash', cx, cy, Math.max(width, height) * (0.2 + 0.7 * (1 - P.flash)), 0.9 * Math.pow(P.flash, 1.5), false);
 }

 function drawOrbit(now, behind) {
  const idle = (now - start) / 1000, m = Math.min(width, height), size = m * 0.52;
  const cx = width / 2 + Math.sin(idle / 53) * m * 0.03, cy = height * 0.46 + Math.sin(idle / 37) * m * 0.02;
  const tilt = (-15 * Math.PI) / 180, rx = size * 0.66, ry = size * 0.21;
  const at = (a) => { const ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; return { x: cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y: cy + ex * Math.sin(tilt) + ey * Math.cos(tilt) }; };
  ctx.save(); ctx.globalAlpha = 1 - 0.72 * (behind || 0);
  ctx.strokeStyle = 'rgba(214,220,228,0.18)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = 0; i <= 96; i++) { const p = at((i / 96) * TAU); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
  ctx.stroke();
  const worlds = L.orbitWorlds(reduced ? 0 : idle, 42);
  const world = (w) => {
   const p = at(w.t), r = size * 0.026 * w.scale;
   // The dark halo keeps cyan and acid green readable where they cross the platinum.
   ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.beginPath(); ctx.arc(p.x, p.y, r + 3.5, 0, TAU); ctx.fill();
   ctx.fillStyle = w.colour; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
   ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.beginPath(); ctx.arc(p.x - r * 0.28, p.y - r * 0.28, r * 0.3, 0, TAU); ctx.fill();
  };
  worlds.filter((w) => !w.front).forEach(world);
  const { w: dw, h: dh } = lockSize(), img = image('eternal', M.eternal, Math.round(dw * dpr), Math.round(dh * dpr));
  if (ready(img)) ctx.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
  worlds.filter((w) => w.front).forEach(world);
  ctx.restore();
 }

 function render(now) {
  if (stopped || hidden) { frame = 0; return; }
  frame = requestAnimationFrame(render);
  now = performance.now();
  const light = L.brightness(now - start);
  // 60 fps while awake; 30 once dimmed (nobody is watching closely, and the GPU rests).
  if (last !== null && now - last < 1000 / L.fps(light) - 1) return;
  const dt = reduced || last === null ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
  const dim = $('dim');
  if (dim) dim.style.opacity = String(1 - light);
  ctx.clearRect(0, 0, width, height);
  // Dimming ends the unlock (3.4.16: the corners hit today are kept; their beacons fade as usual).
  awake = light >= 1;
  if (!awake && unlockAnim) cancelUnlock();
  // A new local day starts the corners over.
  if (now - dayCheckedAt > 30000) { dayCheckedAt = now; const today = L.localDay(new Date()); if (today !== cornerDay) { cornerDay = today; if (!unlockAnim) loadCorners(); } }
  if (light <= 0) { text(now, 0); return; } // Black: nothing is drawn at all.
  const warp = boostUntil > now ? Math.min(1, (boostUntil - now) / L.WARP_MS) : 0;
  if (field) { field.advance(dt, 1 + warp * 6.5); field.draw(ctx, width, height, { warp: reduced ? 0 : warp, clear: false }); }
  const clockShown = constellation(now);
  if (L.mode(state.mode) === 'orbit') drawOrbit(now, clockShown); else if (unlockAnim) drawUnlock(dt, now); else drawBounce(dt, now);
  text(now, clockShown);
 }

 function timeText() { return timeParts().time; }
 window.__playhubCircles = {
  update(value) { const before = state.mode; state = { ...state, ...value }; received = performance.now(); if (state.mode !== before) { bounce = null; trail = []; ripples = []; sparks = []; cancelUnlock(); } },
  timeText, state: () => state,
  // The corner-hit preview (Gemini's "Corner Hit" button): the next Bounce frame is a corner hit ("tl", "tr", "br",
  // "bl", or the nearest), counted toward the unlock like a real one. Nothing while the unlock plays or in Orbit.
  cornerHit(key) { if (L.mode(state.mode) !== 'bounce' || unlockAnim || !awake) return false; pendingCorner = L.CORNER_KEYS.includes(key) ? key : 'auto'; return true; },
  // What the saver is doing, for the preview page and the tests.
  snapshot: () => ({ cornersHit: { ...cornersHit }, corners: L.cornerCount(cornersHit), beacons: beaconsDrawn, sparks: sparks.length, shards: shards.length, ripples: ripples.length,
   unlock: unlockAnim && { t: unlockAnim.t, stage: unlockAnim.stage, fromX: unlockAnim.fromX, fromY: unlockAnim.fromY, fromRot: unlockAnim.fromRot },
   bounce: bounce && { x: bounce.x, y: bounce.y, rot: bounce.rot, spinBoost: bounce.spinBoost, spinDir: bounce.spinDir, colour: bounce.colour } }),
 };
 resize(); frame = requestAnimationFrame(render); window.addEventListener('resize', resize);
 window.addEventListener('pagehide', () => { stopped = true; cancelUnlock(); cancelAnimationFrame(frame); });
 // Paused while the page is hidden; on return the clock steps on without a jump (dt is capped).
 if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => {
  hidden = document.hidden === true;
  if (hidden) { cancelUnlock(); if (frame) cancelAnimationFrame(frame); frame = 0; }
  else if (!frame && !stopped) { last = null; frame = requestAnimationFrame(render); }
 });
})();
