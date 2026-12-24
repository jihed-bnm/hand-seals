// Turns raw hand points into steady hands with a recognised sign, and spots the two-handed finger frame.
import { clamp, lerp, dist, mid, unit } from './util.js';
import { rect } from './camera.js';

export const hands = {};
export const state = { ready: false };
const TIPS = [8, 12, 16, 20], PIPS = [6, 10, 14, 18], least = () => Math.min(innerWidth, innerHeight);
const getHand = k => hands[k] || (hands[k] = { key: k, raw: null, vel: null, pts: null, c: { x: 0, y: 0 }, rc: { x: 0, y: 0 }, vx: 0, vy: 0, spd: 0, seen: 0, scale: 1, gest: 'none', pend: '', pendN: 0, gT: 0, gap: 1, up: [0, 0, 0, 0], label: null, hist: [], charge: 0, glow: 0, armed: 0, cool: 0, orb: null, fistT: 0, openT: 0, inPair: false });

function sign(p, s) {
  const w = p[0], up = TIPS.map((t, i) => dist(p[t], w) > dist(p[PIPS[i]], w) * 1.1 ? 1 : 0), n = up[0] + up[1] + up[2] + up[3], gap = dist(p[4], p[8]) / s, thumbOut = dist(p[4], p[5]) / s > .6;
  const g = up[0] && up[1] && !up[2] && !up[3] ? (dist(p[8], p[12]) / s < .34 ? 'twin' : 'two') : gap < .28 && dist(p[8], w) / s > .95 ? 'pinch' : n === 4 ? 'open' : n === 0 ? 'fist' : thumbOut && up[0] && n === 1 ? 'spread' : 'finger';
  return { g, up, gap };
}
export function feed(list) { // a new look at the camera: [{label, points: 21 × {x, y} in 0..1}]
  state.ready = true; const now = performance.now(), used = new Set(), M = least();
  list.forEach(({ label, points }) => {
    const raw = points.map(l => ({ x: rect.x + (1 - l.x) * rect.w, y: rect.y + l.y * rect.h })), c = mid(raw[0], raw[9]); let best = null, bd = Infinity;
    for (const k in hands) { const h = hands[k]; if (used.has(k) || now - h.seen > 500 || !h.raw) continue; const d = dist(h.rc, c); if (d < bd) { bd = d; best = k; } }
    if (!best || bd > M * .45) best = ['A', 'B', 'C', 'D'].find(k => !used.has(k) && (!hands[k] || now - hands[k].seen > 500)) || 'D';
    used.add(best); const h = getHand(best), known = now - h.seen < 300 && h.raw, dt = Math.max(.008, (now - h.seen) / 1000);
    if (known) { h.vel = raw.map((q, i) => ({ x: lerp(h.vel[i].x, (q.x - h.raw[i].x) / dt, .6), y: lerp(h.vel[i].y, (q.y - h.raw[i].y) / dt, .6) })); h.vx = lerp(h.vx, (c.x - h.rc.x) / dt, .6); h.vy = lerp(h.vy, (c.y - h.rc.y) / dt, .6); }
    else { h.vel = raw.map(() => ({ x: 0, y: 0 })); h.vx = h.vy = 0; h.pts = null; h.hist = []; }
    h.raw = raw; h.rc = c; h.seen = now; h.hist.push({ t: now, x: c.x, y: c.y }); while (now - h.hist[0].t > 400) h.hist.shift(); h.spd = Math.hypot(h.vx, h.vy) / M;
    h.scale = Math.max(1, dist(raw[0], raw[9]), dist(raw[5], raw[17]) * 1.35); const A = sign(raw, h.scale); h.gap = A.gap; h.up = A.up; if (label) h.label = label;
    if (A.g === h.pend) h.pendN++; else { h.pend = A.g; h.pendN = 1; } if (h.pendN >= 2 && A.g !== h.gest) { h.gest = A.g; h.gT = now; } // a sign must show up twice in a row: tracking flickers
  });
}
export const alive = (h, now, ms = 350) => h && h.raw && now - h.seen < ms;
export const live = now => Object.values(hands).filter(h => alive(h, now) && h.pts);
export function follow(dt, now) { // positions for drawing: light smoothing when still, none when moving, plus a guess between two looks
  for (const h of Object.values(hands)) {
    if (!alive(h, now)) continue; const age = Math.min((now - h.seen) / 1000, .08); if (!h.pts) h.pts = h.raw.map(q => ({ x: q.x, y: q.y })); const k = h.spd > .6 ? 1 : 1 - Math.exp(-dt * 35);
    for (let i = 0; i < 21; i++) { h.pts[i].x = lerp(h.pts[i].x, h.raw[i].x + h.vel[i].x * age, k); h.pts[i].y = lerp(h.pts[i].y, h.raw[i].y + h.vel[i].y * age, k); } h.c = mid(h.pts[0], h.pts[9]);
  }
}

/* ---------- the finger frame ---------- */
const path = (h, a) => { let s = 0; for (let i = 1; i < a.length; i++) s += dist(h[a[i - 1]], h[a[i]]); return s || 1; };
function ell(h) { // thumb and index straight and apart, the other fingers folded
  const s = dist(h[0], h[9]) || 1, idx = dist(h[5], h[8]) / path(h, [5, 6, 7, 8]), th = dist(h[2], h[4]) / path(h, [2, 3, 4]), a = { x: h[8].x - h[5].x, y: h[8].y - h[5].y }, b = { x: h[4].x - h[2].x, y: h[4].y - h[2].y }, cos = (a.x * b.x + a.y * b.y) / ((Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y)) || 1);
  let folded = 0; for (const [t, p, m] of [[12, 10, 9], [16, 14, 13], [20, 18, 17]]) if (dist(h[t], h[m]) < dist(h[p], h[m]) * 1.25 || dist(h[t], h[0]) < dist(h[p], h[0])) folded++;
  return { s, ok: idx > .86 && dist(h[5], h[8]) > s * .45 && th > .86 && dist(h[4], h[5]) > s * .38 && cos < .86 && folded >= 2, corner: mid(mid(h[2], h[3]), mid(h[5], h[6])), i: h[8], t: h[4] };
}
export const fist = h => [[8, 5], [12, 9], [16, 13], [20, 17]].every(([t, m]) => dist(h[t], h[0]) < dist(h[m], h[0]) * 1.05) && dist(h[5], h[8]) < dist(h[0], h[9]) * .45 && dist(h[4], h[5]) < dist(h[0], h[9]) * .62; // really curled, thumb tucked in
export function frame(list) {
  if (list.length < 2) return null; let [a, b] = list.map(h => ell(h.raw)); if (a.corner.x > b.corner.x) [a, b] = [b, a];
  const cross = dist(a.i, b.t) + dist(a.t, b.i) <= dist(a.i, b.i) + dist(a.t, b.t), p = cross ? b.t : b.i, q = cross ? b.i : b.t, s = (a.s + b.s) / 2;
  const Q = [a.corner, mid(a.i, p), b.corner, mid(a.t, q)], gap = Math.max(dist(a.i, p), dist(a.t, q)), area = Math.abs((Q[2].x - Q[0].x) * (Q[3].y - Q[1].y) - (Q[3].x - Q[1].x) * (Q[2].y - Q[0].y)) / 2;
  return { Q, ok: a.ok && b.ok && gap < s * 1.9 && area > s * s * .3, keep: (a.ok || b.ok) && gap < s * 2.6, span: dist(a.corner, b.corner) / s, s };
}

/* ---------- where a held sphere sits for the hand's current pose ---------- */
export const pinchMid = h => mid(h.pts[4], h.pts[8]);
export function seat(h, r) {
  const p = h.pts, g = h.gest; if (g === 'spread') return { ...pinchMid(h), mode: 'pinch' };
  if (g === 'twin') { const t = mid(p[8], p[12]), [dx, dy] = unit(t.x - p[5].x, t.y - p[5].y); return { x: t.x + dx * r * 1.05, y: t.y + dy * r * 1.05, mode: 'twin' }; }
  if (g === 'finger' || g === 'two') { // the longest raised finger carries it
    const ax = unit(p[9].x - p[0].x, p[9].y - p[0].y); let bi = -1, bv = -1e9; h.up.forEach((u, i) => { if (!u) return; const v = (p[TIPS[i]].x - p[0].x) * ax[0] + (p[TIPS[i]].y - p[0].y) * ax[1]; if (v > bv) { bv = v; bi = i; } });
    if (bi >= 0) { const T = p[TIPS[bi]], P = p[PIPS[bi]], [dx, dy] = unit(T.x - P.x, T.y - P.y); return { x: T.x + dx * r * 1.08, y: T.y + dy * r * 1.08, mode: 'finger' }; }
  }
  return null;
}
export const orbSize = (h, M) => clamp(h.scale * clamp(.32 + (h.gap - .5) * .5, .3, .85), 12, M * .3);
