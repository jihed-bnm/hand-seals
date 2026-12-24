// Hands drawn in ink from 14 joint angles, so they can move between signs.
// Units: wrist at 0,0, middle knuckle one unit up. Palm side, thumb on the right; flip for the other hand.
const D = Math.PI / 180;
const BASE = { i: [.30, -.95], m: [.06, -1.0], r: [-.17, -.95], p: [-.37, -.82], t: [.27, -.26] };
const LEN = { i: [.50, .30, .24], m: [.55, .34, .24], r: [.50, .32, .23], p: [.38, .23, .2], t: [.38, .36, .30] };
const RAD = { i: [.135, .122, .108, .088], m: [.135, .125, .11, .09], r: [.13, .118, .104, .086], p: [.115, .1, .09, .075], t: [.2, .16, .135, .105] };

// angles are clockwise from straight up; f = how far the finger is folded onto the palm (0..1)
export const POSES = {
  spread: { t: [48, 20, -6], i: [2, 5, 5], m: 1, r: 1, p: 1 },
  pinch: { t: [34, 0, 0], i: [14, 65, 60], m: 1, r: 1, p: 1 },
  open: { t: [46, 4, 4], i: [12, 2, 2], m: [1, 1, 1], r: [-10, -1, -1], p: [-24, -2, -2] },
  fist: { t: [8, -52, -40], i: 1, m: 1, r: 1, p: 1 },
};
export function mix(a, b, k) {
  const o = {};
  for (const n in a) o[n] = typeof a[n] === 'number' && typeof b[n] === 'number' ? a[n] + (b[n] - a[n]) * k
    : Array.isArray(a[n]) && Array.isArray(b[n]) ? a[n].map((v, j) => v + (b[n][j] - v) * k) : k < .5 ? a[n] : b[n];
  return o;
}
function chain(n, ang) {
  const p = [BASE[n]]; let a = 0;
  LEN[n].forEach((l, j) => { a += ang[j] * D; const q = p[j]; p.push([q[0] + Math.sin(a) * l, q[1] - Math.cos(a) * l]); });
  return p;
}
export const joints = pose => Object.fromEntries(['t', 'i', 'm', 'r', 'p'].map(n => [n, Array.isArray(pose[n]) ? chain(n, pose[n]) : null]));

function tube(pts, rad, round = false) { // a smooth tapered finger as one closed path
  const S = [], n = pts.length - 1, at = i => pts[Math.max(0, Math.min(n, i))];
  for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) {
    const t = k / 8, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
    S.push([f(0), f(1), rad[i] + (rad[i + 1] - rad[i]) * t]);
  }
  S.push([...pts[n], rad[n]]);
  const L = [], R = []; S.forEach((s, i) => { const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; L.push([s[0] + nx * s[2], s[1] + ny * s[2]]); R.push([s[0] - nx * s[2], s[1] - ny * s[2]]); });
  const P = new Path2D(), e = S[S.length - 1], q = S[S.length - 2], dir = Math.atan2(e[1] - q[1], e[0] - q[0]);
  P.moveTo(...L[0]); L.forEach(p => P.lineTo(...p)); P.arc(e[0], e[1], e[2], dir + Math.PI / 2, dir - Math.PI / 2, true); R.reverse().forEach(p => P.lineTo(...p)); if (round) { const a = S[0], b = S[1], d0 = Math.atan2(b[1] - a[1], b[0] - a[0]); P.arc(a[0], a[1], a[2], d0 - Math.PI / 2, d0 + Math.PI / 2, true); } P.closePath(); return P;
}
function blob(points) { // closed smooth curve
  const P = new Path2D(), n = points.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; P.moveTo(...m(points[n - 1], points[0]));
  points.forEach((p, i) => P.quadraticCurveTo(...p, ...m(p, points[(i + 1) % n]))); P.closePath(); return P;
}
let dots = null;
function tone(ctx, ink) { // screentone
  if (!dots || dots.ink !== ink) { const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); g.fillStyle = ink; for (const [x, y] of [[4, 4], [12, 12]]) { g.beginPath(); g.arc(x, y, 3.3, 0, 7); g.fill(); } dots = { ink, p: ctx.createPattern(c, 'repeat') }; }
  return dots.p;
}
/* x, y: wrist on the canvas · size: wrist to knuckle in pixels · turn: degrees · back: seen from the back of the hand */
export function hand(ctx, pose, { x, y, size, turn = 0, flip = false, back = false, ink = '#0a0a0c', paper = '#fff', line = 3, arm = 5, cuff = null }) {
  const J = joints(pose), w = line / size, T = new DOMMatrix().translate(x, y).rotate(turn).scale(flip ? -size : size, size);
  const shift = new DOMMatrix([1, 0, 0, 1, (flip ? 1 : -1) * .062, -.035]);
  ctx.save(); ctx.transform(T.a, T.b, T.c, T.d, T.e, T.f); ctx.lineJoin = ctx.lineCap = 'round'; ctx.strokeStyle = ink;
  const shape = (P, shade = true) => {
    ctx.lineWidth = w * 2; ctx.stroke(P); ctx.fillStyle = paper; ctx.fill(P);
    if (!shade) return;
    ctx.save(); ctx.clip(P); const N = new Path2D(); N.rect(-20, -20, 40, 40); N.addPath(P, shift); ctx.fillStyle = tone(ctx, ink); const u = 1.15 / size; tonePattern(ctx, u); ctx.fill(N, 'evenodd'); ctx.restore();
  };
  const tonePattern = (c, u) => dots.p.setTransform(new DOMMatrix().scale(u * .42 * Math.max(.8, line / 3.4)));
  const fold = n => { const [bx, by] = BASE[n], r = RAD[n][0], k = n === 'i' ? 1 : 1;
    return back ? tube([[bx, by + .1], [bx, by - .04], [bx, by - .10]], [r * 1.05, r * 1.05, r]) : tube([[bx, by - .02], [bx + .012, by + .12], [bx + .03 * k, by + .31]], [r * 1.08, r * 1.1, r * .92], true); };
  const folded = ['p', 'r', 'm', 'i'].filter(n => !J[n]), out = ['p', 'r', 'm', 'i'].filter(n => J[n]);
  // forearm first
  const A = tube([[0, arm], [0, 1.4], [0, .35], [0, -.1]], [.62, .42, .285, .30]); shape(A);
  if (back) folded.forEach(n => shape(fold(n)));
  const palm = blob([[-.30, .02], [-.44, -.30], [-.50, -.66], [-.47, -.92], [-.18, -1.07], [.08, -1.12], [.33, -1.07], [.45, -.90], [.43, -.62], [.42, -.34], [.33, .04], [0, .14]]);
  if (!back) { out.forEach(n => shape(tube(J[n], RAD[n]))); shape(palm); }
  else { shape(palm); out.forEach(n => shape(tube(J[n], RAD[n]))); }
  const thumb = tube([[.10, -.24], ...J.t], [.17, ...RAD.t], true);
  // melt the joins: paint over the lines where parts belong together
  const melt = (a, r) => { ctx.fillStyle = paper; ctx.beginPath(); ctx.arc(a[0], a[1], r, 0, 7); ctx.fill(); };
  ctx.save(); ctx.fillStyle = paper; ctx.beginPath(); ctx.ellipse(0, .10, .27, .26, 0, 0, 7); ctx.fill(); ctx.restore();
  out.forEach(n => { const [bx, by] = BASE[n]; ctx.save(); ctx.clip(tube(J[n], RAD[n].map(r => r - w * .2))); melt([bx, by - .02], RAD[n][0] * 1.25); ctx.restore(); melt([bx, by + .10], RAD[n][0] * .98); });
  shape(thumb); ctx.save(); ctx.clip(palm); melt([.10, -.22], .30); melt([.22, -.42], .19); ctx.restore();
  if (!back) folded.forEach(n => shape(fold(n)));
  // creases and nails
  ctx.lineWidth = w * .8; const arc = (...a) => { ctx.beginPath(); ctx.arc(...a); ctx.stroke(); }, seg = (...p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]); ctx.stroke(); };
  if (!back) { seg(.16, -.62, -.02, -.44, .03, -.14); if (folded.length < 3) { seg(.40, -.76, .10, -.66, -.22, -.42); seg(-.44, -.62, -.12, -.72, .10, -.90); } folded.forEach(n => { const [bx, by] = BASE[n]; seg(bx - .07, by + .07, bx, by + .10, bx + .08, by + .065); }); }
  const nail = (n) => { const p = J[n], a = p[p.length - 2], b = p[p.length - 1], an = Math.atan2(b[1] - a[1], b[0] - a[0]), r = RAD[n][RAD[n].length - 1]; ctx.save(); ctx.translate(b[0], b[1]); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(-r * 1.0, -r * .55); ctx.quadraticCurveTo(r * .75, -r * .72, r * .72, 0); ctx.quadraticCurveTo(r * .75, r * .72, -r * 1.0, r * .55); ctx.quadraticCurveTo(-r * 1.45, 0, -r * 1.0, -r * .55); ctx.stroke(); ctx.restore(); };
  if (back) { [...out, 't'].forEach(nail); ['m', 'r', 'p'].forEach(n => { const [bx, by] = BASE[n]; seg(bx - .06, by + .06, bx, by + .02, bx + .06, by + .06); }); }
  for (const n of out) { const p = J[n]; for (const j of [1, 2]) { const a = p[j - 1], b = p[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, r = RAD[n][j] * .5; ctx.beginPath(); ctx.moveTo(p[j][0] - nx * r, p[j][1] - ny * r); ctx.lineTo(p[j][0] + nx * r, p[j][1] + ny * r); ctx.stroke(); } }
  if (cuff) { const C = tube([[0, arm + .2], [0, 1.6], [0, cuff]], [.95, .62, .47]); ctx.fillStyle = ink; ctx.lineWidth = w * 2; ctx.save(); ctx.beginPath(); ctx.rect(-3, cuff, 6, 20); ctx.clip(); ctx.fill(C); ctx.restore(); ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(0, cuff, .50, .13, 0, 0, 7); ctx.fill(); ctx.strokeStyle = paper; ctx.lineWidth = w * 1.1; ctx.beginPath(); ctx.ellipse(0, cuff, .50, .13, 0, 0, Math.PI); ctx.stroke(); }
  ctx.restore();
  const at = p => { const q = T.transformPoint(new DOMPoint(p[0], p[1])); return { x: q.x, y: q.y }; };
  return { thumb: at(J.t[3]), index: J.i ? at(J.i[3]) : null, web: at([.44, -.72]), middle: at(BASE.m), size };
}
