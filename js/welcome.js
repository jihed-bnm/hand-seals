// The cover: a manga page whose panels run the real effects. Ink is drawn here, colour only comes from the powers.
import { $, phone, calm, clamp, lerp, dist, mid, ease } from './util.js';
import { hand, POSES, mix } from './ink.js';
import * as stage from './stage.js';

const back = $('back').getContext('2d'), ink = $('ink').getContext('2d'), title = $('title');
const FRAME = { t: [56, 26, 0], i: [0, 3, 3], m: 1, r: 1, p: 1 }, seg = (t, a, b) => ease((t - a) / (b - a));
let G = null, ta = calm ? 2.4 : 1.7, tb = calm ? 1.9 : 1.3, leave = -1, boil = 0, seed = 1, turn = 0, blown = false; export let done = false;

function geometry() {
  const W = innerWidth, H = innerHeight, g = clamp(Math.min(W, H) * .02, 8, 16), r = Math.min(devicePixelRatio || 1, 2); if (G && G.W === W && G.H === H) return G;
  for (const c of [back.canvas, ink.canvas]) { c.width = Math.round(W * r); c.height = Math.round(H * r); }
  const tall = H > W * 1.05; let A, B, cut, box;
  if (tall) { // stacked, for a phone or window held upright
    const a = H * .30, b = H * .66; A = [[g, a], [W - g, a - H * .03], [W - g, b - H * .03], [g, b]]; B = [[g, b + g], [W - g, b + g - H * .03], [W - g, H - g], [g, H - g]]; cut = null; box = [g * 2, g * 2, W - g * 4, a - H * .03 - g * 3];
  } else {
    const xt = W * .575, xb = W * .475, x = y => lerp(xt, xb, (y - g) / (H - 2 * g)), y0 = H * .535, y1 = H * .495;
    A = [[g, g], [xt, g], [xb, H - g], [g, H - g]]; B = [[x(y0) + g * 1.1, y0], [W - g, y1], [W - g, H - g], [xb + g * 1.1, H - g]]; cut = [[xt + g * .55 + (xt - xb) * g / (H - 2 * g), 0], [xb + g * .55 - (xt - xb) * g / (H - 2 * g), H]]; box = [xt + g * 3, g * 2, W - xt - g * 5, y1 - g * 3.5];
  }
  G = { W, H, g, r, tall, A, B, cut, box }; const [x, y, w, h] = box, s = title.style; s.left = x + 'px'; s.top = y + 'px'; s.width = w + 'px'; s.height = h + 'px'; s.setProperty('--size', clamp(Math.min(w / 5.75, h * .36), 38, 150) + 'px'); return G;
}
const poly = (c, p, dx = 0) => { c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x + dx, y) : c.moveTo(x + dx, y)); c.closePath(); };
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function speedLines(c, x, y, r0, r1, n, colour) { c.fillStyle = colour; for (let i = 0; i < n; i++) { const a = (i + rand()) / n * Math.PI * 2, s = r0 * (1 + rand() * rand() * 1.9), w = .0025 + rand() * .011; c.beginPath(); c.moveTo(x + Math.cos(a) * s, y + Math.sin(a) * s); c.lineTo(x + Math.cos(a - w) * r1, y + Math.sin(a - w) * r1); c.lineTo(x + Math.cos(a + w) * r1, y + Math.sin(a + w) * r1); c.fill(); } }

// left panel: blue and red are called, meet, and purple is thrown
function spheres(t, dx, paint) {
  const { W, H, A, tall } = G, x0 = A[0][0], x1 = tall ? A[1][0] : (A[1][0] + A[2][0]) / 2, y0 = A[0][1], y1 = A[3][1], w = x1 - x0, h = y1 - y0, cx = x0 + w * .5 + dx, s = Math.min(h * .27, w * .20), sway = Math.sin(t * 1.9) * s * .03;
  const call = o => seg(t, .5 + o, 1.2 + o), meet = seg(t, 3.1, 3.8), after = seg(t, 5.7, 5.95), reset = seg(t, 8.2, 8.9), rise = 1 - reset * 0, apart = s * lerp(lerp(2.05, 1.32, meet), 2.05, reset), up = y1 - s * .55 + sway;
  const pose = o => t < 5.6 ? mix(POSES.pinch, POSES.spread, call(o)) : t < 8 ? POSES.open : t < 8.2 ? POSES.fist : POSES.pinch, ln = clamp(s * .022, 2, 5);
  const L = hand(ink, pose(0), { x: cx - apart, y: up, size: s, turn: 8 + after * -10 * (1 - reset), line: ln, arm: 6, ...paint }), R = hand(ink, pose(.25), { x: cx + apart, y: up - sway * 2, size: s, turn: -8 + after * 10 * (1 - reset), flip: true, line: ln, arm: 6, ...paint });
  const orbs = [], at = (h, type, k) => { if (!h.index) return null; const p = mid(h.thumb, h.index); return { x: p.x, y: p.y, r: dist(h.thumb, h.index) * .40 * k, type, seed: type * 9 + 3, charge: .3 }; };
  if (t < 3.8) { if (call(0) > .05) orbs.push(at(L, 0, call(0))); if (call(.25) > .05) orbs.push(at(R, 1, call(.25))); }
  const c = mid(L.index || L.middle, R.index || R.middle); if (t < 5.7 || !purple) purple = { x: cx, y: Math.min(mid(L.thumb, R.thumb).y, up - s * 1.35) }; let focus = { x: cx, y: up - s * 1.4 };
  if (t >= 3.8 && t < 5.7) orbs.push({ ...purple, r: s * (.55 + .32 * seg(t, 3.8, 4.8)), type: 2, seed: 7, charge: .6 });
  if (t >= 5.7 && t < 6.2) { const k = (t - 5.7) / .5; orbs.push({ x: purple.x + w * .12 * k, y: purple.y - h * .30 * k, r: s * .87 * (1 + k * .4), type: 2, seed: 7, charge: 1 }); }
  if (t >= 6.2) focus = { x: purple.x + w * .12, y: purple.y - h * .30 };
  return { orbs, focus, s, blast: t >= 6.2 && t < 8.7 ? { x: focus.x, y: focus.y, R: Math.max(w, h) * .62, t: t - 6.2, dur: 2.5, type: 2, seed: 11, slot: 0 } : null, negative: !calm && ((t > 3.8 && t < 3.88) || (t > 6.2 && t < 6.28)) };
}
let purple = null;

// right panel: a room in ink, and the sky opening inside a finger frame
function room(c, x, y, w, h, lw) {
  c.fillStyle = '#fff'; c.fillRect(x - w, y - 4, w * 3, h + 8); c.strokeStyle = c.fillStyle = '#000'; c.lineWidth = lw; c.lineCap = 'round'; const X = k => x + w * k, Y = k => y + h * k, L = (...p) => { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(X(p[i]), Y(p[i + 1])) : c.moveTo(X(p[i]), Y(p[i + 1])); c.stroke(); }, box = (a, b, d, e, f) => { c.beginPath(); c.rect(X(a), Y(b), w * d, h * e); f && c.fill(); c.stroke(); };
  L(-.6, .74, 1.6, .74); L(-.6, .77, 1.6, .77); for (const k of [-.5, -.18, .14, .46, .78, 1.1, 1.4]) L(.5 + (k - .5) * .55, .77, .5 + (k - .5) * 1.7, 1.05);           // floor
  box(.06, .10, .22, .46, true); c.fillStyle = '#fff'; c.beginPath(); c.arc(X(.21), Y(.23), h * .05, 0, 7); c.fill(); c.strokeStyle = '#fff'; L(.17, .10, .17, .56); L(.06, .33, .28, .33); c.strokeStyle = c.fillStyle = '#000'; box(.045, .56, .25, .035);   // night window
  box(.70, .08, .26, .66); for (const k of [.27, .46, .62]) L(.70, k, .96, k); let q = 7; const rn = () => (q = (q * 16807) % 2147483647) / 2147483647;                                 // bookshelf
  for (const k of [.27, .46, .62]) { let a = .708; while (a < .93) { const bw = .010 + rn() * .014, bh = .09 + rn() * .05; box(a, k - bh, bw, bh, rn() < .38); a += bw + (rn() < .12 ? .03 : .002); } }
  box(.36, .60, .26, .025, true); L(.38, .625, .37, .86); L(.60, .625, .61, .86); L(.52, .60, .50, .50); c.beginPath(); c.moveTo(X(.475), Y(.50)); c.lineTo(X(.49), Y(.43)); c.lineTo(X(.53), Y(.43)); c.lineTo(X(.545), Y(.50)); c.closePath(); c.fill();   // desk and lamp
}
function sky(t, dx) {
  const { B, H, tall } = G, x0 = tall ? B[0][0] : B[3][0] * .5 + B[0][0] * .5, w = B[1][0] - x0, y0 = Math.max(B[0][1], B[1][1]), h = B[3][1] - y0, s = Math.min(h * .40, w * .19), lw = clamp(h * .006, 1.4, 3), cx = x0 + w * .5 + dx, cy = y0 + h * .50;
  const small = seg(t, .3, 1), part = seg(t, 2.5, 3.2), shut = seg(t, 7.3, 8.3), grow = Math.pow(ease((t - 2.65) / 1.35) * (1 - shut), 1.6) * Math.hypot(w, h) * .72, away = part * (1 - seg(t, 7.8, 8.6)), sway = Math.sin(t * 1.6) * s * .025;
  ink.save(); poly(ink, B, dx); ink.clip(); const covered = grow > Math.hypot(w, h) * .68; if (!covered) room(ink, x0 + dx, y0 - h * .04, w, h * 1.04, lw);
  const hl = { x: cx - s * (1.42 + away * .55), y: cy - s * .42 + sway + away * s * .12, turn: 82 - away * 10 }, hr = { x: cx + s * (1.42 + away * .55), y: cy + s * .42 - sway - away * s * .12, turn: -98 - away * 10 }, fake = new OffCtx();
  const L0 = hand(fake.c, FRAME, { ...hl, size: s, line: 1 }), R0 = hand(fake.c, FRAME, { ...hr, size: s, line: 1 }), Q = [L0.web, mid(L0.index, R0.thumb), R0.web, mid(L0.thumb, R0.index)], qc = { x: Q.reduce((a, p) => a + p.x, 0) / 4, y: Q.reduce((a, p) => a + p.y, 0) / 4 }, k = small * .80 * (t > 7.3 ? 1 - seg(t, 8.0, 8.5) : 1);
  if (k > .02) { const hole = () => { ink.beginPath(); Q.forEach((p, i) => { const x = lerp(qc.x, p.x, k), y = lerp(qc.y, p.y, k); i ? ink.lineTo(x, y) : ink.moveTo(x, y); }); ink.closePath(); }; ink.lineJoin = 'round'; const e = Math.max(2, s * .05 + grow) * 2; hole(); ink.strokeStyle = '#000'; ink.lineWidth = e + lw * 2.4; if (!covered) ink.stroke(); ink.globalCompositeOperation = 'destination-out'; ink.lineWidth = e; ink.stroke(); ink.fill(); ink.globalCompositeOperation = 'source-over'; }
  const ln = clamp(s * .024, 1.8, 4.5); hand(ink, FRAME, { ...hl, size: s, line: ln, arm: 7, back: true }); hand(ink, FRAME, { ...hr, size: s, line: ln, arm: 7 }); ink.restore();
  return t > .3 && k > .02;
}
class OffCtx { get c() { return OffCtx.ctx ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d'); })(); } } // to ask where fingertips are without drawing

export function open() { if (leave < 0) leave = 0; }
export function draw(dt) { // returns true while the cover is on screen
  if (done) return false; const g = geometry(), { W, H, r } = g; if (phone && (turn ^= 1) && leave < 0) return true; const step = phone && leave < 0 ? dt * 2 : dt; if (!calm) { ta = (ta + step) % 9; tb = (tb + step) % 9; }
  if (leave >= 0) { leave += dt / .85; if (leave >= 1) { done = true; for (const c of [back, ink]) c.canvas.remove(); $('cover').hidden = true; stage.clear(); return false; } } const k = leave < 0 ? 0 : Math.pow(leave, 2.4), dl = -k * W * .72, dr = k * W * .72;
  title.style.transform = k ? `translateX(${dr}px)` : ''; ink.setTransform(r, 0, 0, r, 0, 0); ink.clearRect(0, 0, W, H); ink.fillStyle = '#fff';
  if (g.cut) { const [[a], [b]] = g.cut; poly(ink, [[-W, 0], [a, 0], [b, H], [-W, H]], dl); ink.fill(); poly(ink, [[a, 0], [W * 2, 0], [W * 2, H], [b, H]], dr); ink.fill(); if (!k) { ink.lineWidth = 2; ink.strokeStyle = '#fff'; ink.beginPath(); ink.moveTo(a, 0); ink.lineTo(b, H); ink.stroke(); } } else ink.fillRect(0, 0, W, H);
  ink.save(); ink.globalCompositeOperation = 'destination-out'; poly(ink, g.A, dl); ink.fill(); ink.restore();
  ink.save(); poly(ink, g.A, dl); ink.clip(); const neg = !calm && ((ta > 3.8 && ta < 3.88) || (ta > 6.2 && ta < 6.28)), a = spheres(ta, dl, neg ? { ink: '#fff', paper: '#000' } : {}); ink.restore();
  boil -= step; if (boil <= 0 || k || neg) { boil = .1; seed = 1 + Math.floor(performance.now()) % 99991; back.setTransform(r, 0, 0, r, 0, 0); back.clearRect(0, 0, W, H); back.save(); poly(back, g.A, dl); back.clip(); back.fillStyle = neg ? '#fff' : '#000'; back.fillRect(-W, 0, W * 2, H); if (calm) seed = 5; speedLines(back, a.focus.x, a.focus.y, Math.max(a.s * 2.1, H * .33), Math.hypot(W, H), 110, neg ? '#000' : '#fff'); back.restore(); }
  const lit = sky(tb, dr); ink.lineJoin = 'miter'; ink.strokeStyle = '#000'; ink.lineWidth = clamp(H * .005, 2, 5); poly(ink, g.A, dl); ink.stroke(); poly(ink, g.B, dr); ink.stroke();
  if (lit) stage.sky(); stage.wipe(); a.orbs.forEach(o => o && stage.orb(o)); if (a.blast) stage.blast(0, a.blast); if (lit) stage.panel(g.B.map(([x, y]) => [x + dr, y])); return true;
}
