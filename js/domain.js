// Endless Sky: idle → window (the sky seen inside your frame) → open → closing.
import { phone, clamp, lerp, dist, mid, smooth, ease } from './util.js';
import { rect, fit, forget } from './camera.js';
import { frame, fist } from './hands.js';
import * as stage from './stage.js';

export const S = { state: 'idle', st: 0, charge: 0, leaving: false, pull: 0, seen: false };
const SMALL = .37, NEAR = 1.22; // how tall you stand at the end, as a share of the screen; and how close the camera starts
let quad = [0, 0, 0, 0].map(() => ({ x: 0, y: 0 })), hold = 0, lost = 0, opening = 0, span0 = 0, spanV = 0, spanL = 0, grow = 0, me = 0, waterline = 0, closeT = 0, nextDrop = 0, tips = [];
let rest = 0, far = 1, tiny = .42, push = 0, pushT = 0, armed = false, letGo = false, round = 0, bend = 0, reach = 20, heal = 0, view = [0, 0, 1], say = () => {};
export const onEvent = f => { say = f; };
export const onPerson = (image, mask) => { if (S.state === 'idle') return; stage.person(image, mask); S.seen = true; };
const go = s => { S.state = s; S.st = 0; };

export function body() { // where the camera picture sits in the domain: it shrinks towards the waterline as the camera flies back
  const c = innerWidth / 2, H = stage.horizon(), wl = view[1] + H * view[2] + (waterline - H) * far, x = c + innerWidth * (innerHeight > innerWidth ? .04 : .10) * ease(S.pull) * (1 - .5 * push), f = waterline - rect.y, q = lerp(waterline, wl, smooth(1, .8, far));
  return { x: x + (rect.x - c) * far, y: q - f * far, w: rect.w * far, h: rect.h * far, wl: q };
}
export const inside = () => S.state === 'open' && grow < 0;
export const shrink = () => S.state === 'open' || S.state === 'closing' ? far : 1;
export function place(p) { if (S.state !== 'open') return { x: p.x, y: p.y }; const b = body(); return { x: b.x + (p.x - rect.x) * far, y: b.y + (p.y - rect.y) * far }; } // from the camera picture to where you now stand
const shown = () => { const c = { x: quad.reduce((s, p) => s + p.x, 0) / 4, y: quad.reduce((s, p) => s + p.y, 0) / 4 }, k = (S.state === 'idle' ? 0 : ease(opening)) * .90; return quad.map(p => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k })); };
export const picture = () => ({ quad: shown(), grow, round, bend, reach, heal, view, me: S.seen ? me : 0, body: body(), sides: rect.w < innerWidth - 2 ? 1 : smooth(1, .8, far) });

export function expand() { go('open'); opening = 1; S.pull = push = pushT = 0; far = 1; S.leaving = armed = false; letGo = true; nextDrop = stage.time() + 3; say('sky'); }
export function shut() { if (S.state === 'open' && !S.leaving) S.leaving = true; } // fly back in first, then the domain closes
// the small view always holds the whole domain and stays on screen, so it becomes the full scene by itself as the opening grows
function lookThrough(dt, k, max = 1, centre = 0) {
  const w = innerWidth, h = innerHeight, q = shown(), xs = q.map(p => p.x), ys = q.map(p => p.y), e = grow + round, x0 = Math.min(...xs) - e, x1 = Math.max(...xs) + e, y0 = Math.min(...ys) - e, y1 = Math.max(...ys) + e, s = clamp(Math.max((x1 - x0) / w, (y1 - y0) / (h * .94)) * 1.18, .24, max);
  const X = clamp(lerp((x0 + x1) / 2, w / 2, centre) - w * .5 * s, Math.min(0, w - w * s), Math.max(0, w - w * s)), Y = clamp(lerp((y0 + y1) / 2, h / 2, centre) - h * lerp(.48, .5, centre) * s, Math.min(0, h - h * s), Math.max(0, h - h * s)), g = k ? 1 - Math.exp(-dt * k) : 1;
  view = [lerp(view[0], X, g), lerp(view[1], Y, g), lerp(view[2], s, g)];
}
export function update(dt, list, spheres) { // spheres: true while one is held or flying, so its signs are not mistaken for ours
  const F = spheres && S.state === 'idle' ? null : frame(list), k = 1 - Math.exp(-dt * 16), M = Math.min(innerWidth, innerHeight), W = innerWidth, H = innerHeight, D0 = Math.hypot(W, H) * 1.05, T = stage.time(); S.st += dt; const st = S.st;
  const rise = t => { me = clamp(me + (S.seen ? dt / t : 0), 0, 1); };
  if (S.state === 'idle') {
    rest = Math.max(0, rest - dt); hold = clamp(hold + (F && F.ok && !rest ? dt / .16 : -dt / .3), 0, 1);
    if (F && F.ok && hold >= 1) { quad = F.Q.map(p => ({ ...p })); opening = .02; S.charge = lost = grow = me = 0; S.seen = false; stage.forgetPerson(); forget(); span0 = spanL = F.span; spanV = 0; go('window'); lookThrough(0, 0); say('window'); }
  } else if (S.state === 'window') {
    if (F) { for (let i = 0; i < 4; i++) { quad[i].x = lerp(quad[i].x, F.Q[i].x, k); quad[i].y = lerp(quad[i].y, F.Q[i].y, k); } spanV = lerp(spanV, (F.span - spanL) / Math.max(dt, .008), .2); spanL = F.span; }
    const held = F && F.keep; lost = held ? 0 : lost + dt; if (held) S.charge = clamp(S.charge + dt / .55, 0, 1); const full = S.charge >= 1, gone = lost > (full ? 1.2 : .7);
    opening = clamp(opening + (gone ? -dt / .3 : dt / .55), 0, 1); heal = 0; rise(.12); round = bend = M * .022 * opening; grow = 0; reach = M * .05; lookThrough(dt, 12);
    if (full) { if (F) span0 = Math.min(span0, F.span); if ((F && F.span > span0 * 1.28) || (!F && spanV > 1 && lost < .6)) { expand(); return; } } else if (F) span0 = F.span;
    if (gone && opening <= 0) { hold = 0; go('idle'); }
  } else if (S.state === 'open') {
    const x = clamp(st / 1.7, 0, 1), e = .22 * x + .78 * ease(x); opening = 1;
    if (x < 1) { grow = D0 * Math.pow(e, 1.35); reach = M * (.05 + .27 * x); bend = Math.min(reach * .72, M * (.022 + .20 * Math.max(0, Math.sin(Math.PI * Math.min(1, x * 1.15))))); } else grow = -1;
    { const q = shown(), c = mid(q[0], q[2]); heal = smooth(.10, .52, x) * (Math.max(...q.map(p => dist(p, c))) + round + 12); }
    if (grow >= 0) lookThrough(dt, 30, NEAR, smooth(.45, .95, x));
    else { // the camera flies back, and glides closer while both open hands are raised
      if (!S.pull && !S.leaving) tiny = clamp(SMALL * H / Math.max(60, waterline - rect.y - rect.h * fit.crown), .3, 1);
      S.pull = clamp(S.pull + (S.leaving ? -dt / 1.0 : dt / 2.4), 0, 1); const up = !spheres && list.length === 2 && list.every(({ raw: h }) => !fist(h) && h[9].y < H * .52 && h[12].y < h[0].y);
      if (S.pull >= 1 && !up) armed = true; pushT = clamp(pushT + (armed && up && !S.leaving ? dt / .3 : -dt / 1.8), 0, 1); push = lerp(push, pushT >= .99 || (push > .5 && pushT > .05) ? 1 : 0, 1 - Math.exp(-dt * 2.2)); if (S.leaving) push *= Math.exp(-dt * 5);
      const p = ease(S.pull); far = lerp(1, lerp(tiny, Math.max(tiny, .74), push), p); const z = 1 + (NEAR - 1) * (1 - p) + .10 * push * p; view = [W * (1 - z) / 2, H * (1 - z) / 2, z];
      if (S.leaving && S.pull <= 0) { S.leaving = false; go('closing'); say('closing'); return; }
    }
    rise(.12); const fists = list.length === 2 && list.every(h => fist(h.raw)); if (spheres) letGo = true; else if (!fists) letGo = false; // fists that just crushed a sphere don't also close the sky
    if (st > 4 && !S.leaving && fists && !letGo) { closeT += dt; if (closeT > .9) shut(); } else closeT = Math.max(0, closeT - dt * 3);
    list.forEach(({ raw: h }, i) => { const p = h[8], q = tips[i]; if (!q || dist(p, q) > H * .07) { tips[i] = p; if (st > 1.9) { const s = place(p); stage.drop(s.x, Math.max(s.y, body().wl + 3), .5); } } }); // fingertips stir the water
    if (T > nextDrop) { nextDrop = T + 3 + Math.random() * 3; if (S.seen && Math.random() < .6) { const b = body(); stage.drop(b.x + b.w * (.46 + .08 * Math.random()), b.wl + 3, .6); } else stage.drop(W * (.1 + .8 * Math.random()), H * (.74 + .2 * Math.random()), .4); }
  } else {
    far = 1; const x = clamp(st / 1.25, 0, 1), e = 1 - ease(x); grow = D0 * Math.pow(e, 1.35); opening = clamp((1 - x) * 4, 0, 1); round = M * .022 * opening; reach = M * (.05 + .27 * e); bend = Math.min(reach * .72, M * (.012 + .18 * Math.sin(Math.PI * x))) * opening; heal = 1e3; lookThrough(dt, 30, NEAR, smooth(.35, 0, x));
    if (x >= 1) { hold = 0; rest = 1.5; go('idle'); }
  }
  const wl = Math.max(Math.min(H * .86, rect.y + rect.h * Math.min(.985, fit.feet) - 2), H * .66); waterline = waterline && st > .05 ? lerp(waterline, wl, 1 - Math.exp(-dt * 4)) : wl;
}
export const near = list => { const F = list.length === 2 && frame(list); return !!(F && F.ok); };
export function need(spheres) { // how often to look at the camera now, in milliseconds
  const s = S.state, opening = s === 'open' && S.st < 1.7 || s === 'closing', off = Infinity, shown = s === 'open' || s === 'closing';
  return { cutFast: shown ? 28 : s === 'window' && S.charge > .5 ? 60 : off, cut: shown ? (opening ? 90 : 45) : s === 'window' && S.charge > .5 ? 140 : off, handFast: opening ? off : s === 'open' ? (spheres ? 28 : 60) : 28, hand: opening ? off : s === 'open' ? (spheres ? 60 : 130) : phone ? 0 : 0 };
}
