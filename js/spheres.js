// Blue, red, purple: pinch to call one, bring both together, open the palm to throw.
import { $, clamp, lerp, dist, unit, calm } from './util.js';
import { hands, alive, live, pinchMid, seat, orbSize } from './hands.js';
import * as stage from './stage.js';

export const BLUE = 0, RED = 1, PURPLE = 2;
const TINT = [[.35, .8, 1], [1, .35, .55], [.75, .45, 1]], AURA = [[.18, .12, .5], [.45, .5, 1]];
const shots = [], booms = [], dying = []; let pair = null, lockUntil = 0, shake = 0, flash = 0, invert = 0, tint = [1, 1, 1], say = () => {};
export const onEvent = f => { say = f; };
export const pairOf = () => pair;
export const busy = () => !!pair || shots.length > 0 || Object.values(hands).some(h => h.orb);
export const drawing = () => busy() || booms.length > 0 || dying.length > 0;
const purpleOut = () => !!pair || shots.some(q => q.type === PURPLE) || Object.values(hands).some(h => h.orb && h.orb.type === PURPLE);
const M = () => Math.min(innerWidth, innerHeight), light = (v, c) => { flash = Math.max(flash, v * (calm ? .35 : 1)); if (c) tint = c; }, jolt = v => { if (!calm) shake = Math.max(shake, v); };
const crush = o => dying.push({ x: o.x, y: o.y, r: o.r, type: o.type, seed: o.seed, t: 0, dur: .25 });
const letPairGo = () => { for (const k of [pair.a, pair.b]) if (hands[k]) hands[k].inPair = false; pair = null; };

function fire(h, o, where) { // where: how a camera point maps to the world we are in (the room, or the domain)
  let dx = 0, dy = 0; const now = performance.now(), m = M(), W = innerWidth, H = innerHeight; if (h.hist.length > 1) { const a = h.hist.find(q => now - q.t <= 260) || h.hist[0], b = h.hist[h.hist.length - 1]; dx = b.x - a.x; dy = b.y - a.y; }
  if (Math.hypot(dx, dy) < m * .07 && h.pts) { dx = h.pts[9].x - h.pts[0].x; dy = h.pts[9].y - h.pts[0].y; } // no throw: it leaves the way the palm points
  const p = where.place(o), k = where.scale, [nx, ny] = unit(dx, dy), big = o.type === PURPLE, sp = m * (big ? 1.9 : 1.6) * lerp(k, 1, .45), floor = where.water === null ? H : where.water - o.r * k * 1.2;
  const tx = nx > 0 ? (W - p.x) / nx : nx < 0 ? -p.x / nx : 1e9, ty = ny > 0 ? (floor - p.y) / ny : ny < 0 ? -p.y / ny : 1e9, dur = clamp(Math.min(tx, ty) * .62 / sp, .3, 1); // the blast stays on screen
  shots.push({ x: p.x, y: p.y, vx: nx * sp, vy: ny * sp, r0: o.r * k, r: o.r * k, type: o.type, seed: o.seed, t: 0, dur, big, trail: [], tt: 0 }); light(.06, TINT[o.type]); jolt(big ? 8 : 4); lockUntil = now + (big ? 1800 : 700); say('fire', o.type, p);
}
function explode(s, where) {
  const big = s.big, m = M(), W = innerWidth, H = innerHeight, e = big ? 0 : m * .3, x = clamp(s.x, Math.min(e, W / 2), Math.max(W - e, W / 2)), y = clamp(s.y, Math.min(e, H / 2), Math.max(H - e, H / 2)), wet = where.water !== null;
  booms.push({ x, y, R: (big ? Math.hypot(W, H) * .62 : m * .85) * (wet ? .74 : 1), t: 0, dur: big ? 2.8 : 2, type: s.type, seed: Math.random() * 50 }); if (booms.length > 2) booms.shift();
  light(big ? .95 : .6, TINT[s.type]); if (big && !calm) setTimeout(() => { invert = 1; }, 90); jolt(big ? 40 : 20); say('boom', s.type, { x, y });
  if (wet) for (let i = 0; i < (big ? 5 : 3); i++) setTimeout(() => stage.drop(x + (Math.random() - .5) * m * .5, where.water + 4 + Math.random() * m * .12, 1), i * 110); // the water answers
}
export function update(dt, now, where, quiet) { // quiet: the frame or the portal is busy, so no new spheres
  const hs = live(now), m = M();
  for (const h of Object.values(hands)) {
    if (!h.pts) continue; if (!alive(h, now)) { if (h.orb) { crush(h.orb); h.orb = null; } h.armed = 0; h.charge = 0; continue; }
    const g = h.gest; if (g === 'pinch' && now > h.cool && !h.orb) h.armed = now; if (quiet || purpleOut()) h.armed = 0;
    if (!h.orb && !h.inPair && now > lockUntil && h.armed && now - h.armed < 1500 && g === 'spread') {
      const p = pinchMid(h); let type = h.label ? (h.label === 'Right' ? BLUE : RED) : p.x < innerWidth / 2 ? BLUE : RED; // the picture is not mirrored for the model, so its 'Right' is your left hand
      if (hs.some(o => o !== h && o.orb && o.orb.type === type)) type = 1 - type;
      h.orb = { x: p.x, y: p.y, r: 0, type, seed: Math.random() * 40, mode: 'pinch', ox: 0, oy: 0 }; h.armed = 0; h.charge = 0; say('call', type, where.place(p));
    }
    const o = h.orb; if (!o) { h.charge = Math.max(0, h.charge - dt * .8); continue; } h.charge = Math.min(1, h.charge + dt / 3);
    if (g === 'pinch' && o.mode === 'pinch') { crush(o); h.orb = null; h.cool = now + 400; continue; }
    if (g === 'fist') { if (!h.fistT) h.fistT = now; if (now - h.fistT > 350) { crush(o); h.orb = null; h.fistT = 0; h.cool = now + 400; continue; } } else h.fistT = 0;
    const A = seat(h, o.r); let size = o.r; if (A) { o.mode = A.mode; o.ox = A.x - h.c.x; o.oy = A.y - h.c.y; size = A.mode === 'pinch' ? orbSize(h, m) : Math.max(o.r, h.scale * .3); }
    const k = 1 - Math.exp(-dt * 16); o.x = lerp(o.x, h.c.x + o.ox, k); o.y = lerp(o.y, h.c.y + o.oy, k); o.r = lerp(o.r, o.type === PURPLE ? Math.max(size, h.scale * .6) : size, 1 - Math.exp(-dt * 9));
    if (g === 'open') { if (!h.openT) h.openT = now; if (now - h.openT > 200) { fire(h, o, where); h.orb = null; h.openT = 0; h.cool = now + 700; } } else h.openT = 0;
  }
  if (!pair) { // blue and red touching become purple, held between both hands
    const w = hs.filter(h => h.orb && h.orb.type !== PURPLE); if (w.length > 1) { const [a, b] = w; if (a.orb.type !== b.orb.type && dist(a.orb, b.orb) < (a.orb.r + b.orb.r) * 1.05) {
      pair = { a: a.key, b: b.key, x: (a.orb.x + b.orb.x) / 2, y: (a.orb.y + b.orb.y) / 2, r: a.orb.r + b.orb.r, seed: 7, born: now, type: PURPLE }; a.orb = b.orb = null; a.inPair = b.inPair = true; light(.35, TINT[PURPLE]); jolt(10); say('fuse', PURPLE, where.place(pair)); } }
  } else {
    const A = hands[pair.a], B = hands[pair.b], la = alive(A, now, 400), lb = alive(B, now, 400), owner = la && !lb ? A : lb && !la ? B : null, opener = [A, B].find(h => alive(h, now, 400) && h.gest === 'open' && now - h.gT > 200);
    if (!la && !lb) { crush(pair); letPairGo(); } else if (opener) { fire(opener, pair, where); letPairGo(); }
    else if (owner && now - pair.born > 250) { owner.orb = { x: pair.x, y: pair.y, r: pair.r, type: PURPLE, seed: pair.seed, mode: '', ox: pair.x - owner.c.x, oy: pair.y - owner.c.y }; owner.charge = .4; letPairGo(); }
    else if (la && lb && A.pts && B.pts) { if (A.gest === 'pinch' && B.gest === 'pinch' && now - pair.born > 400) { crush(pair); letPairGo(); } else { const a = pinchMid(A), b = pinchMid(B), k = 1 - Math.exp(-dt * 14); pair.x = lerp(pair.x, (a.x + b.x) / 2, k); pair.y = lerp(pair.y, (a.y + b.y) / 2, k); pair.r = lerp(pair.r, clamp(dist(a, b) * .42 + m * .05, m * .07, m * .34), 1 - Math.exp(-dt * 8)); } }
  }
  for (let i = shots.length - 1; i >= 0; i--) { const q = shots[i]; q.t += dt; const e = Math.min(1, q.t / q.dur); q.x += q.vx * dt; q.y += q.vy * dt; q.r = q.r0 * (1 + e * (q.big ? .5 : .25)); q.tt += dt; if (q.tt > .025) { q.tt = 0; q.trail.push({ x: q.x, y: q.y, r: q.r }); if (q.trail.length > 9) q.trail.shift(); } if (e >= 1) { explode(q, where); shots.splice(i, 1); } }
}
export function draw(dt, now, where, glow) { // glow: how much of the hand auras to show
  const water = where.water, put = (o, extra) => { const p = where.place(o); stage.orb({ x: p.x, y: p.y, r: o.r * where.scale, type: o.type, seed: o.seed, water, ...extra }); };
  for (const h of live(now)) { const want = (h.inPair ? .75 : h.orb ? .4 + .5 * h.charge : h.gest === 'open' ? .32 : .2) * glow * (water === null ? 1 : h.orb || h.inPair ? 1 : 0); h.glow = lerp(h.glow, want, 1 - Math.exp(-dt * (glow ? 5 : 14))); if (h.glow > .03) aura(h, where); }
  for (const h of live(now)) if (h.orb) put(h.orb, { charge: h.charge }); if (pair) put(pair, { charge: .6 });
  for (const s of shots) { s.trail.forEach((g, j) => { const f = (j + 1) / (s.trail.length + 1); stage.orb({ x: g.x, y: g.y, r: g.r * (.35 + .6 * f), type: s.type, seed: s.seed, charge: 1, fade: f * .8, ghost: true }); }); stage.orb({ ...s, charge: 1, water }); }
  for (let i = dying.length - 1; i >= 0; i--) { const d = dying[i]; d.t += dt; const e = d.t / d.dur; if (e >= 1) { dying.splice(i, 1); continue; } put({ ...d, r: d.r * Math.pow(1 - e, 3) }, { charge: 1, fade: 1 - e * .5 }); }
  for (let i = booms.length - 1; i >= 0; i--) { const b = booms[i]; b.t += dt; if (b.t >= b.dur) { booms.splice(i, 1); continue; } stage.blast(b.slot ??= stage.nextBlast(), b, water); }
}
function aura(h, where) {
  const pts = h.pts.map(where.place), s = h.scale * where.scale, xs = pts.map(p => p.x), ys = pts.map(p => p.y), pad = s * (.5 + .6 * h.glow), fade = Math.min(1, h.glow / .2);
  stage.aura({ pts, size: s, c: where.place(h.c), power: h.glow, seed: h.key.charCodeAt(0) * 1.7, fade, c1: AURA[0], c2: AURA[1], x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad * 1.6, y1: Math.max(...ys) + pad * .7 });
}
const flashEl = $('flash'), stageEl = $('stage');
export function impact(dt) { // the flash, the negative frame and the shake
  if (flash > .004 || flashEl.style.opacity !== '0') { flashEl.style.opacity = flash > .004 ? flash.toFixed(3) : '0'; flashEl.style.background = `rgb(${tint.map(v => Math.round(v * 255)).join(',')})`; } flash *= Math.pow(.0005, dt);
  stageEl.classList.toggle('negative', invert > .5); invert -= dt * 7;
  if (shake > .4) { const r = () => (Math.random() * 2 - 1) * shake; stageEl.style.transform = `translate(${r()}px,${r()}px) scale(${1 + 2.2 * shake / M()})`; } else if (stageEl.style.transform) stageEl.style.transform = ''; shake *= Math.pow(.02, dt);
}
