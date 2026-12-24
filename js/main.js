import { $, phone, clamp, dist, query } from './util.js';
import * as stage from './stage.js';
import * as camera from './camera.js';
import * as H from './hands.js';
import * as domain from './domain.js';
import * as spheres from './spheres.js';
import * as welcome from './welcome.js';
import * as ui from './ui.js';

const VERSION = 'v10', S = domain.S, lines = $('lines').getContext('2d'); let last = 0, fps = 60, statusAt = 0;

/* ---------- a 165 Hz screen would ask for 165 pictures a second and choke the graphics chip: draw evenly at about 60 ---------- */
let gap = 16.7, step = 16.7, seenAt = 0; const beats = [];
function beat(now) { if (beats.length >= 60) return; if (seenAt) beats.push(now - seenAt); seenAt = now; if (beats.length >= 20) { const a = [...beats].sort((p, q) => p - q)[Math.floor(beats.length * .2)]; gap = clamp(a, 3.5, 34); step = gap * Math.max(1, Math.round(1000 / gap / 62)); } }

/* ---------- phones are meant to be held sideways ---------- */
let upright = false; const flip = $('flip'), isUpright = () => phone && !upright && innerHeight > innerWidth;
$('stay').onclick = () => { upright = true; };
function sideways() { if (!phone || upright) return; try { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => {}); } catch (e) {} } // Android can lock itself; iPhones just need to be turned

const where = () => ({ place: domain.place, scale: domain.shrink(), water: domain.inside() ? domain.body().wl : null });
function tick(dt, now) {
  const f = isUpright(); if (flip.hidden === f) flip.hidden = !f; if (f) return; stage.tickTime(dt); camera.layout(); const covered = welcome.draw(dt); if (covered && !camera.running()) return;
  const balls = spheres.busy(); camera.look(domain.need(balls)); H.follow(dt, now); const list = H.live(now); if (covered) return;
  const framing = !balls && domain.near(list); domain.update(dt, list, balls); const state = S.state, w = where(); spheres.update(dt, now, w, framing || state === 'window' || state === 'closing' || (state === 'open' && S.st < 2)); if (S.leaving && balls) S.leaving = false;
  if (state === 'idle') { stage.settle(); stage.clear(); } else stage.domain(domain.picture(), camera.video, spheres.drawing()); if (state === 'idle' && (balls || list.length || spheres.drawing())) stage.wipe();
  spheres.draw(dt, now, w, state === 'idle' ? (framing ? 0 : 1) : balls ? 1 : 0); spheres.impact(dt); if (ui.options.bones || lines.dirty) skeleton(list);
  const held = list.filter(h => h.orb), pair = spheres.pairOf(); $('bClose').hidden = state !== 'open' || S.leaving; document.body.classList.toggle('sky', domain.inside());
  ui.caption(ui.hint({ ready: H.state.ready, hands: list, domain: state, st: S.st, charge: S.charge, purple: !!pair || held.some(h => h.orb.type === spheres.PURPLE), orbs: held.length, close: list.length === 2 && list.every(h => dist(h.raw[0], h.raw[9]) > innerHeight * .23) }), now);
  if (now - statusAt > 500) { statusAt = now; const i = stage.info(), c = camera.stats; ui.status([VERSION, Math.round(fps) + ' fps', `${i.W}×${i.H}`, `hands ${Math.round(c.hand)} ms`, `cut-out ${Math.round(c.cut)} ms`, c.threads ? 'threads' : 'in page', c.skipped ? c.skipped + ' skipped' : '']); }
}
function loop(now) { beat(now); requestAnimationFrame(loop); if (now - last < step - gap * .5) return; const ms = now - last; last = now; fps += (1000 / Math.max(ms, 1) - fps) * .05; if (S.state === 'open' && S.st > 2) stage.watch(ms, Math.max(step * 1.2, 22)); tick(Math.min(.05, ms / 1000), now); }
function skeleton(list) { const c = lines, w = innerWidth, h = innerHeight; if (c.canvas.width !== w || c.canvas.height !== h) { c.canvas.width = w; c.canvas.height = h; } c.clearRect(0, 0, w, h); c.dirty = ui.options.bones; if (!ui.options.bones) return; c.strokeStyle = '#fff'; c.lineWidth = 2; for (const k of list) { const p = k.pts.map(domain.place); c.beginPath(); for (const l of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]]) l.forEach((i, j) => j ? c.lineTo(p[i].x, p[i].y) : c.moveTo(p[i].x, p[i].y)); c.stroke(); } }

/* ---------- what happened ---------- */
spheres.onEvent((what, type, p) => { if (what === 'call') { ui.learn('orb'); if (S.state === 'open') ui.learn('inside'); ui.sphereName(type, p); } if (what === 'fuse') { ui.learn('purple'); ui.sphereName(type, p); } });
domain.onEvent(what => { if (what === 'sky') { ui.learn('sky'); setTimeout(() => ui.name('天鏡', 'Endless Sky', innerWidth * .5, innerHeight * .84), 650); } if (what === 'closing') ui.learn('leave'); });
ui.setup({ onClose: domain.shut });
let sx = 0, sy = 0; addEventListener('pointermove', e => { if (S.state === 'open' && Math.hypot(e.clientX - sx, e.clientY - sy) > 60) { sx = e.clientX; sy = e.clientY; stage.drop(sx, sy, .5); } }); addEventListener('pointerdown', e => { if (S.state === 'open') stage.drop(e.clientX, e.clientY, 1); });

/* ---------- start ---------- */
const go = $('go'), err = $('err'), fail = m => { err.textContent = m; };
const loaded = stage.load().then(() => { camera.prepare(H.feed, domain.onPerson); requestAnimationFrame(loop); document.body.classList.add('ready'); }); loaded.catch(e => { console.error(e); document.body.classList.add('ready'); fail('Could not load the effects. ' + e.message); });
go.onclick = async () => {
  sideways(); fail(''); go.disabled = true; $('goText').textContent = 'Starting…';
  try { await loaded; await camera.start(); welcome.open(); setTimeout(() => { $('bar').hidden = false; }, 700); }
  catch (e) { fail(e.message === 'no-api' ? 'No camera here. Open the https link in Chrome or Safari.' : e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this page, then press Start again.' : e.name === 'NotFoundError' ? 'No camera found. Plug one in, then press Start again.' : 'The camera did not start (' + (e.message || e.name) + ').'); go.disabled = false; $('goText').textContent = 'Start camera'; }
};
if (query.has('debug')) window.app = { welcome, stage, camera, H, domain, spheres, ui, S, tick, get fps() { return fps; }, step: () => step };
