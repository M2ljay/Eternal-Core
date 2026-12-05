"use strict";
// Core Starfield (Mark IV form). Two modes over the same slow flight of stars (logic.js has the rules):
// - Bounce (default; the DVD theme stays): Core's reactor emblem bounces round the screen; each wall it hits gives its
//   world the next family colour; a corner glints and rushes the stars. 3.4.5: no glow round the emblem, no counter.
// - Orbit: Eternal's lock with the five worlds circling slowly.
// Both (3.4.5, burn-in: nothing static): every minute the stars gather into the time in the middle of the screen, hold
// and scatter, the date and weather fading in and out beneath it (logic.js clockAt); half a minute later a card (now
// playing, Jarvis, a recent game) fades in and out on the same beat, somewhere else each time (cardOnBeat). Everything
// drifts, dims after a while, then goes black. The plugin pushes its state through
// window.__playhubCircles.update (the name is kept so older plugin code still reaches it); any button wakes (Steam),
// and the plugin plays the wake beat into Home.
(() => {
 const L = globalThis.CoreSaverLogic, M = globalThis.CoreSaverMarks || {};
 const canvas = document.getElementById('circles'), ctx = canvas.getContext('2d');
 const $ = (id) => (typeof document.getElementById === 'function' ? document.getElementById(id) : null);
 // The star colours and generator are Core UI's Starfield's too (src/coreStarfield.ts makes the same field).
 const CRIMSON = '224,49,74', WHITE = '230,236,242', STEEL = '214,220,228', PLATINUM = STEEL, TAU = Math.PI * 2;
 const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, start = performance.now(), wallStart = Date.now();
 // The wall clock on the frame clock (the minute's beat follows performance.now(), as every other timer here does).
 const wall = (now) => wallStart + (now - start);
 let state = { locale: navigator.language, mode: 'bounce' }, width = 0, height = 0, scale = 1, frame = 0, stopped = false, last = null;
 let seed=23;const rand=()=>{seed=(seed*16807)%2147483647;return(seed-1)/2147483646;};
 const stars=Array.from({length:420},()=>{const c=rand();return{x:rand(),y:rand(),z:rand(),c:c<.04?CRIMSON:c<.3?WHITE:STEEL};});
 let zoff = 0, boost = 0, flash = 0, bounce = null, trail = [];
 // The minute's clock: the stars that form it, when it began, the minute it shows.
 let cons = null, clockStart = null, lastMinute = null, firstFormed = false;

 // The marks as images, redrawn from the brand's SVG at the size they are shown (sharp at 4K).
 const images = new Map();
 function image(key, svg, px) {
  const id = key + '@' + px; let img = images.get(id);
  if (img || typeof Image !== 'function' || !svg) return img;
  img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${px}" height="${px}" `));
  images.set(id, img);
  if (images.size > 24) images.delete(images.keys().next().value);
  return img;
 }
 const ready = (img) => img && img.complete !== false && (img.naturalWidth === undefined || img.naturalWidth > 0);

 function resize() {
  width = innerWidth; height = innerHeight; scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale); ctx.setTransform(scale, 0, 0, scale, 0, 0);
  bounce = null; images.clear();
 }
 function dot(x, y, r, color, alpha) { ctx.fillStyle = 'rgba(' + color + ',' + alpha + ')'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
 function glow(x, y, r, hex, alpha) {
  if (typeof ctx.createRadialGradient !== 'function') { ctx.globalAlpha = alpha * 0.3; dot(x, y, r, '255,255,255', 0.2); ctx.globalAlpha = 1; return; }
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hex + Math.round(alpha * 120).toString(16).padStart(2, '0')); g.addColorStop(1, hex + '00');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
 }

 // ---------- text: clock, date, weather, corners, cards ----------
 function timeParts() {
  const steam = (state.clockText || '').trim();
  if (/\d/.test(steam)) { const m = /^(.*?)(\s*[AaPp]\.?\s?[Mm]\.?)?$/.exec(steam); return { time: m[1].trim(), period: (m[2] || '').trim() }; }
  const parts = new Intl.DateTimeFormat(state.locale || undefined, { hour: 'numeric', minute: '2-digit' }).formatToParts(new Date());
  return { time: parts.filter((p) => p.type !== 'dayPeriod').map((p) => p.value).join('').trim(), period: (parts.find((p) => p.type === 'dayPeriod') || {}).value || '' };
 }
 function dateText() {
  if (state.dateText) return state.dateText;
  const d = new Date(), f = (o) => new Intl.DateTimeFormat(state.locale || undefined, o).format(d);
  return f({ weekday: 'long' }) + '  ·  ' + f({ month: 'long', day: 'numeric' });
 }
 const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
 // The card's places, one per minute in turn (logic.js cardOnBeat spot): the four quarters of the screen, never the
 // middle (the clock's), never the same twice running.
 const SPOTS = [{ left: '8vw', top: '12vh' }, { right: '8vw', bottom: '14vh' }, { right: '8vw', top: '12vh' }, { left: '8vw', bottom: '14vh' }];
 function text(now) {
  const idle = now - start, d = L.drift(idle, 14, 1), c = L.drift(idle, 18, 2);
  const clock = $('clock');
  if (clock) {
   const t = timeParts();
   setText($('time'), t.time); setText($('period'), t.period); setText($('date'), dateText());
   const weather = [state.weatherTemp, state.weatherText || state.weatherIcon].filter(Boolean).join('  ');
   setText($('weather'), weather);
   // Under the stars' time, only while it shows: in with the gather, out with the scatter.
   const shown = clockStart === null ? null : L.clockAt((now - clockStart) / 1000);
   clock.style.opacity = String(shown ? shown.alpha * 0.8 : 0);
   clock.style.transform = `translate(calc(-50% + ${d.x.toFixed(1)}px),${d.y.toFixed(1)}px)`;
  }
  const card = $('card'), beat = L.cardOnBeat(wall(now), state.cards);
  if (card) {
   if (!beat) { card.style.opacity = '0'; return; }
   card.style.opacity = String(beat.alpha * 0.92);
   const spot = SPOTS[beat.spot] || SPOTS[0];
   for (const side of ['left', 'right', 'top', 'bottom']) card.style[side] = spot[side] || 'auto';
   setText($('card-kind'), beat.card.kind || ''); setText($('card-title'), beat.card.title); setText($('card-subtitle'), beat.card.subtitle || '');
   const art = $('card-art');
   if (art) { const src = beat.card.image || ''; if (art.getAttribute('src') !== src) { if (src) art.setAttribute('src', src); else art.removeAttribute('src'); } art.style.display = src ? '' : 'none'; }
   card.style.transform = `translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;
  }
 }

 // ---------- the minute's clock: stars gather into the time, hold, scatter (Mark III's, back in 3.4.5) ----------
 function form(now) {
  clockStart = now;
  if (!width || typeof document.createElement !== 'function') { cons = null; return; }
  const words = timeParts().time, size = Math.round(height * 0.3), off = document.createElement('canvas');
  off.width = Math.ceil(width); off.height = Math.ceil(height); const o = off.getContext && off.getContext('2d'); if (!o) { cons = null; return; }
  o.fillStyle = '#fff'; o.textAlign = 'center'; o.textBaseline = 'middle'; o.font = '600 ' + size + 'px "Core Display", "Motiva Sans", Helvetica, sans-serif';
  o.fillText(words, width / 2, height * 0.44);
  const data = o.getImageData(0, 0, off.width, off.height).data, step = Math.max(3, Math.round(size / 18)), points = [];
  for (let y = 0; y < off.height; y += step) for (let x = 0; x < off.width; x += step) if (data[(y * off.width + x) * 4 + 3] > 140) points.push([x, y]);
  for (let i = points.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [points[i], points[j]] = [points[j], points[i]]; }
  cons = points.slice(0, 380).map(([x, y]) => {
   const a = Math.random() * TAU, r = Math.max(width, height) * (0.6 + Math.random() * 0.5), k = Math.random();
   return { tx: x, ty: y, sx: Math.random() * width, sy: Math.random() * height, ex: width / 2 + Math.cos(a) * r, ey: height / 2 + Math.sin(a) * r,
    r: 0.8 + Math.random() * 1.2, p: Math.random() * TAU, c: k < 0.05 ? CRIMSON : k < 0.35 ? WHITE : STEEL };
  });
 }
 function constellation(now) {
  const minute = Math.floor(wall(now) / 60000);
  if (lastMinute === null) lastMinute = minute;
  if (!firstFormed && now - start > L.CLOCK.FIRST * 1000) { firstFormed = true; form(now); }
  else if (minute !== lastMinute) { lastMinute = minute; form(now); }
  if (clockStart === null) return 0;
  const t = (now - clockStart) / 1000, phase = L.clockAt(t);
  if (!phase) { cons = null; return 0; }
  if (cons) {
   const ease = (v) => (v < 0.5 ? 2 * v * v : 1 - Math.pow(-2 * v + 2, 2) / 2);
   for (const s of cons) {
    let x, y, a;
    if (reduced) { if (phase.stage === 'scatter') continue; x = s.tx; y = s.ty; a = 0.85; }
    else if (phase.stage === 'gather') { const k = ease(phase.k); x = s.sx + (s.tx - s.sx) * k; y = s.sy + (s.ty - s.sy) * k; a = 0.25 + 0.6 * k; }
    else if (phase.stage === 'hold') { x = s.tx; y = s.ty; a = 0.7 + 0.25 * Math.sin(now / 1000 * 2 + s.p); }
    else { const e = phase.k * phase.k; x = s.tx + (s.ex - s.tx) * e; y = s.ty + (s.ey - s.ty) * e; a = 0.85 * (1 - phase.k); }
    dot(x, y, s.r, s.c, a);
   }
  }
  return phase.alpha;
 }

 // ---------- the two modes ----------
 function drawBounce(dt, now) {
  const size = Math.max(64, Math.min(width, height) * 0.2), speed = Math.min(width, height) * 0.2;
  if (!bounce) bounce = L.createBounce(width, height, size, 7 + Math.floor(Math.random() * 1000));
  const event = L.stepBounce(bounce, reduced ? 0 : dt, speed);
  if (event.corner) { flash = now + 1400; boost = now + 1800; }
  if (!reduced && (!trail.length || now - trail[trail.length - 1].at > 120)) trail.push({ x: bounce.x, y: bounce.y, at: now });
  while (trail.length && now - trail[0].at > 4000) trail.shift();
  for (const p of trail) dot(p.x, p.y + size * 0.12, 1.2, PLATINUM, 0.18 * (1 - (now - p.at) / 4000));
  const colour = L.FAMILY[bounce.colour], lit = flash > now ? (flash - now) / 1400 : 0;
  const px = Math.round(size * scale), img = image('emblem' + colour, M.emblemTemplate && M.emblemTemplate.replace('{WORLD}', colour), px);
  if (ready(img)) ctx.drawImage(img, bounce.x - size / 2, bounce.y - size / 2, size, size);
  if (lit > 0) {
   // The corner's glint: a four-pointed star of white light at the emblem's heart.
   const r = size * 0.5 * lit; ctx.save(); ctx.globalAlpha = lit; ctx.fillStyle = '#FFFFFF';
   ctx.beginPath(); ctx.moveTo(bounce.x, bounce.y - r); ctx.lineTo(bounce.x + r * 0.06, bounce.y); ctx.lineTo(bounce.x, bounce.y + r); ctx.lineTo(bounce.x - r * 0.06, bounce.y);
   ctx.moveTo(bounce.x - r * 0.75, bounce.y); ctx.lineTo(bounce.x, bounce.y - r * 0.06); ctx.lineTo(bounce.x + r * 0.75, bounce.y); ctx.lineTo(bounce.x, bounce.y + r * 0.06);
   ctx.fill(); ctx.restore();
  }
 }

 function drawOrbit(now, behind) {
  const idle = now - start, size = Math.min(width, height) * 0.5, d = L.drift(idle, Math.min(width, height) * 0.04, 3);
  const cx = width / 2 + d.x, cy = height * 0.46 + d.y, k = size / 200;
  // The worlds' orbit: Eternal's own ellipse (centre 100,64; 86 x 20; -16 degrees), half again as wide.
  const R = (-16 * Math.PI) / 180, ox = cx + (100 - 100) * k, oy = cy + (64 - 100) * k;
  const at = (a) => { const x = 86 * 1.5 * k * Math.cos(a), y = 20 * 1.9 * k * Math.sin(a); return { x: ox + x * Math.cos(R) - y * Math.sin(R), y: oy + x * Math.sin(R) + y * Math.cos(R) }; };
  const worlds = L.orbitWorlds(reduced ? 0 : idle / 1000, 48);
  const line = (front) => {
   ctx.strokeStyle = 'rgba(' + PLATINUM + ',0.22)'; ctx.lineWidth = 1; ctx.beginPath();
   for (let i = 0; i <= 96; i++) { const a = (front ? 0 : Math.PI) + (i / 96) * Math.PI, p = at(a); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
   ctx.stroke();
  };
  const world = (w) => { const p = at(w.t), r = size * 0.028 * w.scale; glow(p.x, p.y, r * 3.2, w.colour, 0.55); ctx.fillStyle = w.colour; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); };
  // 3.4.5: while the minute's clock shows in the middle, the lock steps back behind it.
  ctx.globalAlpha = 1 - 0.7 * (behind || 0);
  line(false);
  for (const w of worlds.filter((w) => !w.front)) world(w);
  glow(cx, cy - size * 0.2, size * 0.45, '#FF4FB4', 0.28);
  const px = Math.round(size * scale), img = image('eternal', M.eternal, px);
  if (ready(img)) ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  line(true);
  for (const w of worlds.filter((w) => w.front)) world(w);
  ctx.globalAlpha = 1;
 }

 function render() {
  if (stopped) return; frame = requestAnimationFrame(render);
  // performance.now(), not the frame's timestamp: both clocks must agree with `start` (burn-in timers).
  const now = performance.now();
  if (last !== null && now - last < 1000 / 31) return;
  const dt = reduced || last === null ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
  const light = L.brightness(now - start), dim = $('dim');
  if (dim) dim.style.opacity = String(1 - light);
  ctx.clearRect(0, 0, width, height);
  if (light <= 0) { text(now); return; } // Black: nothing is drawn at all.
  zoff += dt * 0.035 * (boost > now ? 7 : 1);
  const cx = width / 2, cy = height / 2, f = Math.min(width, height) * 0.55;
  for (const s of stars) {
   const z = Math.max(0.03, (((s.z - zoff) % 1) + 1) % 1), x = cx + ((s.x - 0.5) * f) / z, y = cy + ((s.y - 0.5) * f) / z;
   if (x < 0 || x > width || y < 0 || y > height) continue;
   dot(x, y, Math.max(0.4, (1 - z) * 1.7), s.c, Math.min(1, (1 - z) * 1.2) * 0.75);
  }
  const clockShown = constellation(now);
  if (L.mode(state.mode) === 'orbit') drawOrbit(now, clockShown); else drawBounce(dt, now);
  text(now);
 }

 function timeText() { return timeParts().time; }
 window.__playhubCircles = { update(value) { const before = state.mode; state = { ...state, ...value }; if (state.mode !== before) { bounce = null; trail = []; } }, timeText, state: () => state };
 resize(); frame = requestAnimationFrame(render); window.addEventListener('resize', resize);
 window.addEventListener('pagehide', () => { stopped = true; cancelAnimationFrame(frame); });
})();
