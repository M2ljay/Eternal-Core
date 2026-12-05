"use strict";
// Core Starfield (Mark IV form, 3.4.6). Two modes over Core's one starfield (logic.js has the rules; the look is Gemini's
// working page, docs/eternal/brand/gemini-screensaver-2026-12-04.html):
// - Bounce (default; the DVD theme stays): Core's 2.5D emblem bounces round the screen; each wall it hits gives its
//   world the next family colour, rings a coloured ripple where it touched and recoils a little; a corner glints and
//   sends the stars past in radial streaks.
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
 const lockSize = () => { const size = Math.min(width, height) * 0.52; return { w: size * 1.15, h: size * 0.83 }; };
 function preload() {
  const px = Math.round(emblemSize() * dpr);
  for (let i = 0; i < L.FAMILY.length; i++) decode(image('core-' + i, emblemSvg(i), px, px));
  const lock = lockSize(); decode(image('eternal', M.eternal, Math.round(lock.w * dpr), Math.round(lock.h * dpr)));
 }
 const decode = (img) => { try { if (img && typeof img.decode === 'function') img.decode().catch(() => {}); } catch (_) { /* Drawn when it is ready. */ } };
 function resize() {
  width = innerWidth; height = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  bounce = null; images.clear(); preload();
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
 function drawBounce(dt, now) {
  const size = emblemSize(), speed = Math.min(width, height) * 0.21;
  if (!bounce) bounce = L.createBounce(width, height, size, 7 + Math.floor(Math.random() * 1000));
  const event = L.stepBounce(bounce, reduced ? 0 : dt, speed);
  if (event.hit) {
   recoil = reduced ? 0 : 1;
   // Zero-G spin: each wall flips the turn and kicks it a little, a corner more.
   bounce.spinDir = -bounce.spinDir; bounce.spinBoost = event.corner ? 2.2 : 0.7;
   if (!reduced) ripples.push({ x: event.at.x, y: event.at.y, color: event.colour, born: now, corner: event.corner });
   if (event.corner) corner(now);
  }
  // A faint trail of stardust behind the emblem.
  if (!reduced && (!trail.length || now - trail[trail.length - 1].at > 90)) trail.push({ x: bounce.x, y: bounce.y, at: now, red: trailSeq++ % 5 === 0 });
  while (trail.length && now - trail[0].at > 3600) trail.shift();
  trail.forEach((p) => dot(p.x, p.y + size * 0.1, 1.35, p.red ? CRIMSON : PLAT, 0.22 * (1 - (now - p.at) / 3600)));
  // The wall's ripple rings.
  for (let i = ripples.length - 1; i >= 0; i--) {
   const rp = ripples[i], ring = L.rippleAt(now - rp.born, rp.corner);
   if (!ring) { ripples.splice(i, 1); continue; }
   ctx.save(); ctx.strokeStyle = rp.color; ctx.globalAlpha = ring.alpha; ctx.lineWidth = ring.width;
   ctx.beginPath(); ctx.arc(rp.x, rp.y, ring.radius, 0, TAU); ctx.stroke(); ctx.restore();
  }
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
  // The corner's glint: a four-pointed star of white light at the emblem's heart.
  const lit = flashUntil > now ? (flashUntil - now) / L.GLINT_MS : 0;
  if (lit > 0) {
   const r = size * 0.55 * lit, x = bounce.x, y = bounce.y; ctx.save(); ctx.globalAlpha = lit; ctx.fillStyle = '#FFFFFF';
   ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.07, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.07, y);
   ctx.moveTo(x - r * 0.8, y); ctx.lineTo(x, y - r * 0.07); ctx.lineTo(x + r * 0.8, y); ctx.lineTo(x, y + r * 0.07);
   ctx.fill(); ctx.restore();
  }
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
  if (light <= 0) { text(now, 0); return; } // Black: nothing is drawn at all.
  const warp = boostUntil > now ? (boostUntil - now) / L.WARP_MS : 0;
  if (field) { field.advance(dt, 1 + warp * 6.5); field.draw(ctx, width, height, { warp: reduced ? 0 : warp, clear: false }); }
  const clockShown = constellation(now);
  if (L.mode(state.mode) === 'orbit') drawOrbit(now, clockShown); else drawBounce(dt, now);
  text(now, clockShown);
 }

 function timeText() { return timeParts().time; }
 window.__playhubCircles = {
  update(value) { const before = state.mode; state = { ...state, ...value }; received = performance.now(); if (state.mode !== before) { bounce = null; trail = []; ripples = []; } },
  timeText, state: () => state,
 };
 resize(); frame = requestAnimationFrame(render); window.addEventListener('resize', resize);
 window.addEventListener('pagehide', () => { stopped = true; cancelAnimationFrame(frame); });
 // Paused while the page is hidden; on return the clock steps on without a jump (dt is capped).
 if (typeof document.addEventListener === 'function') document.addEventListener('visibilitychange', () => {
  hidden = document.hidden === true;
  if (hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; }
  else if (!frame && !stopped) { last = null; frame = requestAnimationFrame(render); }
 });
})();
