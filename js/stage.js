// The one graphics canvas: the sky, the water, the portal, and the spheres on top.
import { $, phone, clamp, smooth, query } from './util.js';
import * as SH from './shaders.js';
import { waves } from './waves.js';

const cv = $('gl');
const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, depth: false, stencil: false, powerPreference: 'high-performance' });
export const chip = (() => { if (!gl) return ''; const x = gl.getExtension('WEBGL_debug_renderer_info'), n = x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; return (n.match(/RTX \d+|GTX \d+|Radeon[^,(]*|Intel|Adreno[^,)]*|Mali[^,)]*|Apple|SwiftShader/) || [''])[0]; })();

const BUDGET = phone ? 1.5e6 : 3.6e6, MW = phone ? 320 : 448; let BLAST = phone ? 512 : 896, slow = phone, skip = false;
let P = {}, imgs = [], skyT, mirT, sceT, liveT, camT, maskT, skyF, mirF, sceF, matT = [], matF = [], mi = 0, blastT = [], blastF = [];
let W = 0, H = 0, hz = 0, dpr = 1, frame = 0, ready = false, fresh = true, clean = false, T = 6, drops = [], liveAt = -1;
let scale = 1, using = 1, floor = .62, drawMs = 0, first = true;
export const info = () => ({ W, H, scale, drawMs, ready });
export const time = () => T;
export const tickTime = dt => { T += dt; };

/* ---------- programs: ask for all of them first, so the browser can build them side by side ---------- */
const LIST = { sky: ['skyVS', 'skyFS'], water: ['skyVS', 'waterFS'], portal: ['coverVS', 'portalFS'], matte: ['coverVS', 'matteFS'], orb: ['fxVS', 'orbFS'], aura: ['fxVS', 'auraFS'], blast: ['fxVS', 'blastFS'], pic: ['fxVS', 'picFS'], poly: ['polyVS', 'polyFS'] };
const UNITS = ['wav', 'nearT', 'midT', 'farT', 'high', 'sky', 'mirror', 'cam', 'matte', 'mask', 'prev', 'scene', 'live', 'pic'];
function programs() {
  const made = Object.entries(LIST).map(([name, [vs, fs]]) => {
    const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, s]) => { const h = gl.createShader(k); gl.shaderSource(h, SH[s]); gl.compileShader(h); gl.attachShader(p, h); return h; });
    gl.linkProgram(p); return { name, p, sh };
  });
  for (const { name, p, sh } of made) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + (sh.map(h => gl.getShaderInfoLog(h)).join(' ') || gl.getProgramInfoLog(p)));
    gl.useProgram(p); const u = { p }, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[a] = gl.getUniformLocation(p, a); }
    UNITS.forEach((s, i) => u[s] && gl.uniform1i(u[s], i)); P[name] = u;
  }
}
function tex(unit, s, t, min) { gl.activeTexture(gl.TEXTURE0 + unit); const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); for (const [k, v] of [[gl.TEXTURE_WRAP_S, s], [gl.TEXTURE_WRAP_T, t], [gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; }
const bind = (unit, x) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); };
const target = (t, w, h) => { const f = gl.createFramebuffer(); if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
function setup() {
  programs(); const C = gl.CLAMP_TO_EDGE, L = gl.LINEAR, mm = gl.LINEAR_MIPMAP_LINEAR, U = gl.UNSIGNED_BYTE, none = new Uint8Array(4);
  const [D, N] = waves(); tex(0, gl.REPEAT, gl.REPEAT, mm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, U, D); gl.generateMipmap(gl.TEXTURE_2D);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, phone ? 2 : 4);
  imgs.forEach((m, i) => { tex(i + 1, gl.REPEAT, i < 3 ? C : gl.REPEAT, mm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, U, m); gl.generateMipmap(gl.TEXTURE_2D); });
  skyT = tex(5, C, C, L); mirT = tex(6, C, C, L); sceT = tex(11, C, C, mm); skyF = gl.createFramebuffer(); mirF = gl.createFramebuffer(); sceF = gl.createFramebuffer();
  const dot = unit => { const t = tex(unit, C, C, L); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, U, none); return t; }; camT = dot(7); liveT = dot(12); maskT = dot(9);
  for (let i = 0; i < 2; i++) { matT[i] = tex(10, C, C, L); matF[i] = target(matT[i], MW, MW); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); blastT[i] = tex(13, C, C, L); blastF[i] = target(blastT[i], BLAST, BLAST); }
  W = 0; ready = true;
}
export async function load() {
  if (!gl) throw Error('This browser has no WebGL 2, which the effects need.');
  imgs = await Promise.all(['near', 'mid', 'far', 'high'].map(n => new Promise((ok, no) => { const m = new Image(); m.onload = () => ok(m); m.onerror = () => no(Error(n + '.jpg is missing')); m.src = 'assets/' + n + '.jpg'; })));
  setup(); size(); sky(); aura({ x0: 0, y0: 0, x1: 9, y1: 9, pts: Array(21).fill({ x: 4, y: 4 }), size: 5, c: { x: 4, y: 4 }, power: 0, c1: [0, 0, 0], c2: [0, 0, 0] }); orb({ x: -99, y: 0, r: 1, type: 0, seed: 0 }); blast(0, { t: 0, dur: 1, seed: 0, type: 0 }); clear();
  await judge();
}
cv.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
cv.addEventListener('webglcontextrestored', () => { first = true; setup(); });

/* ---------- size ---------- */
export function size() {
  const cw = innerWidth, ch = innerHeight, d = Math.min(devicePixelRatio || 1, Math.sqrt(BUDGET / (cw * ch))) * using, w = Math.round(cw * d), h = Math.round(ch * d); if (w === W && h === H) return false;
  W = cv.width = w; H = cv.height = h; dpr = w / cw; hz = h - 2 * Math.round(h * (h > w ? .40 : .38) / 2); // even row: a 2x2 pixel block must not straddle the horizon
  for (const [u, x, f, k] of [[5, skyT, skyF, 1], [6, mirT, mirF, 2], [11, sceT, sceF, 0]]) { bind(u, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, k ? Math.ceil(w / k) : w, k ? Math.ceil(hz / k) : h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (!k) gl.generateMipmap(gl.TEXTURE_2D); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); }
  fresh = true; clean = false; return true;
}
// Time a few real pictures before the start, then pick the sharpest size this device can hold at a steady 60.
async function judge() {
  if (query.has('scale')) { scale = using = +query.get('scale'); size(); return; }
  const px = new Uint8Array(4), want = phone ? 12 : 10.5, t = [], end = performance.now() + 700;
  for (let i = 0; i < 26 && performance.now() < end; i++) { const a = performance.now(); sky(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); if (i % 6 === 5) await new Promise(r => setTimeout(r)); }
  const s = t.slice(t.length >> 1).sort((a, b) => a - b); drawMs = (s[s.length >> 2] || 0) * 1.12; // the portal pass on top
  if (drawMs > want) { scale = clamp(Math.sqrt(want / drawMs), phone ? .62 : .66, 1); floor = Math.max(.5, scale * .7); }
  using = scale; size(); if (drawMs > 5 && !phone) { slow = true; BLAST = 640; blastT.forEach(t => { bind(13, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, BLAST, BLAST, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }); }
}
// If it still turns out too slow, the next opening uses a smaller picture.
let sum = 0, cnt = 0, steps = 0;
export function watch(ms, limit) { if (ms > 200) return; sum += ms; if (++cnt < 45) return; const avg = sum / cnt; sum = cnt = 0; if (avg > limit && using === scale && steps < 3) { steps++; scale = Math.max(floor, scale * .84); } }
export function settle() { if (using !== scale) { using = scale; size(); } } // only called while nothing is open

/* ---------- passes ---------- */
function use(u) { gl.useProgram(u.p); u.R && gl.uniform2f(u.R, W, H); u.H && gl.uniform4f(u.H, hz, W * (H > W ? .54 : .6), H > W ? .70 : .94, H > W ? 1 : 0); u.t && gl.uniform1f(u.t, T); u.dpr && gl.uniform1f(u.dpr, dpr); }
const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
export function sky() { // the whole domain into its own picture; only half of the slow sky is repainted each time
  gl.disable(gl.BLEND); const all = size() || fresh; fresh = false;
  gl.bindFramebuffer(gl.FRAMEBUFFER, skyF); gl.viewport(0, 0, W, hz); use(P.sky); const cut = Math.round(hz * .42);
  if (!all) { gl.enable(gl.SCISSOR_TEST); if (frame & 1) gl.scissor(0, cut, W, hz - cut); else gl.scissor(0, 0, W, cut); } tri(); gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, skyF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, mirF); gl.blitFramebuffer(0, 0, W, hz, 0, 0, Math.ceil(W / 2), Math.ceil(hz / 2), gl.COLOR_BUFFER_BIT, gl.LINEAR);
  bind(11, null); gl.bindFramebuffer(gl.FRAMEBUFFER, sceF); gl.viewport(0, 0, W, H); use(P.water); drops = drops.filter(d => T - d[2] < 6); gl.uniform1i(P.water.nr, drops.length); if (drops.length) gl.uniform4fv(P.water.rip, drops.flat()); tri();
  bind(11, sceT); frame++;
}
function screen() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); }
export function clear() { size(); if (clean) return; screen(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); clean = true; }
export function person(image, mask) { // a camera picture with its cut-out: always used together, so they never drift apart
  gl.disable(gl.BLEND); bind(7, camT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); bind(9, maskT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
  gl.useProgram(P.matte.p); const o = 1 - mi; bind(10, matT[mi]); bind(8, null); gl.bindFramebuffer(gl.FRAMEBUFFER, matF[o]); gl.viewport(0, 0, MW, MW); gl.uniform4f(P.matte.k, 1 / (mask.width || 256), 1 / (mask.height || 256), first ? 1 : .92, 0); tri(); mi = o; first = false;
}
export const forgetPerson = () => { first = true; };
// v: the portal between the room and the domain (see domain.js)
export function domain(v, video, crowded) { // crowded: spheres are out, so a slow chip repaints the sky every second time only
  skip = crowded && slow && !skip && !fresh; if (!skip) sky(); else size(); if (v.grow >= 0) { if (v.view[2] < .98) gl.generateMipmap(gl.TEXTURE_2D); if (video.readyState > 1 && video.currentTime !== liveAt) { liveAt = video.currentTime; bind(12, liveT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); } }
  screen(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); clean = false; const u = P.portal, b = v.body; use(u); bind(10, null); bind(7, camT); bind(8, matT[mi]);
  gl.uniform4f(u.cr, b.x * dpr, b.y * dpr, b.w * dpr, b.h * dpr); gl.uniform4f(u.me, v.me, b.wl * dpr, v.heal * dpr, v.sides);
  gl.uniform2fv(u.quad, v.quad.flatMap(p => [p.x * dpr, p.y * dpr])); gl.uniform4f(u.win, v.grow < 0 ? -1 : v.grow * dpr, v.round * dpr, v.bend * dpr, v.reach * dpr); gl.uniform4f(u.view, v.view[0] * dpr, v.view[1] * dpr, v.view[2], smooth(.86, 1, v.view[2])); tri();
}
export const horizon = () => innerHeight * (innerHeight > innerWidth ? .60 : .62);
export function drop(x, y, s) { const w = innerWidth, h = innerHeight, tall = h > w, dy = y - horizon(); if (dy < h * .012) return; drops.push([(x - w * (tall ? .54 : .6)) / dy, h * .9 / dy, T, s]); if (drops.length > 8) drops.shift(); }
// the sky inside a slanted panel of the welcome page
export function panel(poly) {
  const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = Math.max(w / innerWidth, h / innerHeight), bw = innerWidth * k, bh = innerHeight * k;
  bind(11, sceT); gl.generateMipmap(gl.TEXTURE_2D); screen(); gl.disable(gl.BLEND); use(P.poly); gl.uniform4f(P.poly.box, (x0 + (w - bw) * .5) * dpr, (y0 + (h - bh) * .6) * dpr, bw * dpr, bh * dpr); gl.uniform2fv(P.poly.poly, [poly[0], poly[1], poly[3], poly[2]].flatMap(p => [p[0] * dpr, p[1] * dpr])); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); clean = false;
}

/* ---------- spheres, auras and explosions, drawn over everything ---------- */
function box(u, x, y, w, h, flip) { gl.uniform4f(u.box, x * dpr, y * dpr, w * dpr, h * dpr); gl.uniform2f(u.R, W, H); gl.uniform1f(u.flipY, flip ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
const over = () => { screen(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); clean = false; };
const inWater = fn => { const y = Math.round(H - horizon() * dpr); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, W, Math.max(0, y)); fn(); gl.disable(gl.SCISSOR_TEST); };
// water: where the reflection starts (null = no water)
export function orb({ x, y, r, type, seed, charge = 0, fade = 1, ghost = false, water = null }) {
  if (r < 1) return; over(); const u = P.orb; gl.useProgram(u.p); gl.uniform1f(u.uT, T); gl.uniform1f(u.uSeed, seed); gl.uniform1f(u.uType, type); gl.uniform1f(u.uPow, 1); gl.uniform1f(u.uCh, charge); gl.uniform1f(u.uFade, fade); gl.uniform1f(u.uGhost, ghost ? 1 : 0); gl.uniform1f(u.uMir, 0);
  box(u, x - r * 3, y - r * 3, r * 6, r * 6);
  if (water !== null && !ghost) { const far = Math.max(0, water - y), y2 = water + far; gl.uniform1f(u.uMir, .5 * Math.exp(-far / (innerHeight * .45))); inWater(() => box(u, x - r * 3, y2 - r * 3, r * 6, r * 6, true)); }
}
export function aura(a) {
  over(); const u = P.aura; gl.useProgram(u.p); gl.uniform4fv(u.uSeg, SEGS.flatMap(([i, j]) => [a.pts[i].x, a.pts[i].y, a.pts[j].x, a.pts[j].y])); gl.uniform1fv(u.uR, THICK.map(r => r * a.size));
  gl.uniform2f(u.uMin, a.x0, a.y0); gl.uniform2f(u.uMax, a.x1, a.y1); gl.uniform2f(u.uC, a.c.x, a.c.y); gl.uniform1f(u.uT, T); gl.uniform1f(u.uI, a.power); gl.uniform1f(u.uS, a.size); gl.uniform1f(u.uSeed, a.seed || 3); gl.uniform1f(u.uA, a.fade ?? 1); gl.uniform3fv(u.uC1, a.c1); gl.uniform3fv(u.uC2, a.c2);
  box(u, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
}
const SEGS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17], [5, 13], [9, 17], [0, 9]];
const THICK = [.11, .1, .09, .085, .2, .09, .085, .08, .2, .09, .085, .08, .2, .085, .08, .075, .2, .08, .075, .07, .22, .26, .26, .3];
// An explosion covers the whole screen, so it is painted once at a fixed size and then stretched: same cost on every screen.
export function blast(slot, b, water = null) {
  const i = slot & 1, u = P.blast; gl.disable(gl.BLEND); bind(13, null); gl.bindFramebuffer(gl.FRAMEBUFFER, blastF[i]); gl.viewport(0, 0, BLAST, BLAST); gl.useProgram(u.p); gl.uniform1f(u.uP, b.t / b.dur); gl.uniform1f(u.uT, T); gl.uniform1f(u.uSeed, b.seed); gl.uniform1f(u.uType, b.type);
  gl.uniform4f(u.box, 0, 0, BLAST, BLAST); gl.uniform2f(u.R, BLAST, BLAST); gl.uniform1f(u.flipY, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  over(); const q = P.pic; bind(13, blastT[i]); gl.useProgram(q.p); gl.uniform1f(q.uT, T); gl.uniform1f(q.uMir, 0); gl.uniform1f(q.uBody, water === null ? 0 : .88); if (!b.R) return; box(q, b.x - b.R, b.y - b.R, b.R * 2, b.R * 2);
  if (water !== null) { const y2 = water + Math.max(0, water - b.y); gl.uniform1f(q.uMir, .42); inWater(() => box(q, b.x - b.R, y2 - b.R * .8, b.R * 2, b.R * 1.6, true)); }
}
let slot = 0; export const nextBlast = () => slot++ & 1;
export const wipe = () => { clean = false; clear(); };
