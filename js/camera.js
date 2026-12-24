// The camera, and the two models that watch it: one finds the hands, one cuts you out of the room.
import { $, phone, clamp, lerp, query } from './util.js';

export const video = $('v');
export const rect = { x: 0, y: 0, w: 1, h: 1 };          // where the camera picture sits on the screen
export const fit = { feet: 1, crown: .1 };               // your lowest point and the top of your head, as shares of the picture
export const stats = { hand: 0, cut: 0, skipped: 0, threads: false };
export const view = { fill: true };
let source = null, onHands = () => {}, onPerson = () => {};
export const running = () => !!source;
export function layout() {
  const w = innerWidth, h = innerHeight, vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = (view.fill ? Math.max : Math.min)(w / vw, h / vh);
  rect.w = vw * k; rect.h = vh * k; rect.x = (w - rect.w) / 2; rect.y = (h - rect.h) * (view.fill ? .28 : .5); // full screen trims more below than above, so heads stay in
}
export async function start() {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('no-api');
  const ask = v => navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', ...v }, audio: false });
  const stream = await ask({ width: { ideal: 1280 }, height: { ideal: 720 } }).catch(e => { if (e.name === 'OverconstrainedError') return ask({}); throw e; });
  video.srcObject = stream; await video.play();
  try { const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities?.(); if (cap && cap.zoom) await tr.applyConstraints({ advanced: [{ zoom: cap.zoom.min }] }); } catch (e) {} // some phones open slightly zoomed in
  source = video; if (!stats.threads) frameCutter();
}

/* ---------- is this outline believable? ---------- */
let cover = -1, odd = 0; export const forget = () => { cover = -1; odd = 0; };
const small = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); small.canvas.width = 24; small.canvas.height = 48;
function measure(mask) {
  small.globalCompositeOperation = 'copy'; small.drawImage(mask, 0, 0, 24, 48); const d = small.getImageData(0, 0, 24, 48).data; let all = 0, top = -1, low = -1;
  for (let y = 0; y < 48; y++) { let n = 0; for (let x = 0; x < 24; x++) if (d[(y * 24 + x) * 4 + 3] > 140) n++; all += n; if (n >= 2) { if (top < 0) top = y; low = y; } } return { all, top, low };
}
function sane({ all, top, low }) { // refuses an outline that suddenly fills the picture or vanishes; follows head height and lowest point
  const c = all / 1152; if (c > .93 || cover > .02 && (c - cover > .30 || c < cover * .4)) { if (c > .93 || ++odd < 6) { stats.skipped++; return false; } }
  odd = 0; cover = cover < 0 ? c : lerp(cover, c, .3); if (low >= 0) { fit.crown = lerp(fit.crown, top / 48, .2); fit.feet = lerp(fit.feet, (low + 1) / 48, .12); } return true;
}

/* ---------- the models ---------- */
// Each runs in its own thread. On a computer they also use the processor instead of the graphics chip, which is busy drawing.
// Safari keeps them in the page, because it copies pictures late between threads; ?threads=1 tries threads there anyway.
const HANDS = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/', cpu = query.has('cpu') ? query.get('cpu') === '1' : !phone && (navigator.hardwareConcurrency || 4) >= 6;
const settings = { maxNumHands: 2, modelComplexity: phone ? 0 : 1, minDetectionConfidence: .55, minTrackingConfidence: .5 };
stats.threads = !!window.Worker && !!window.OffscreenCanvas && !!window.createImageBitmap && (query.has('threads') ? query.get('threads') === '1' : !('GestureEvent' in window));
let handT = null, cutT = null, handsModel = null, cutter = null, paged = false, busy = false, lastHand = 0, lastCut = 0, fails = 0;
function thread(kind, setup, most, got) {
  const w = new Worker('js/track-worker.js?' + kind), t = { w, ready: false, busy: false, at: 0, seen: -1, ms: 0, fails: 0,
    send(now) { t.busy = true; t.at = now; t.seen = video.currentTime; createImageBitmap(video).then(b => w.postMessage({ image: b }, [b])).catch(() => { t.busy = false; }); } };
  w.onerror = e => { e.preventDefault?.(); inPage(e.message || 'thread'); };
  w.onmessage = ({ data: d }) => { t.busy = false; if (d.error) { console.warn(kind + ' thread: ' + d.error); if (!t.ready || ++t.fails > 5) inPage(d.error); return; } if (d.ready) { t.ready = true; return; } t.fails = 0; t.ms = lerp(t.ms || d.ms, d.ms, .2); got(d); };
  w.postMessage({ setup, most }); return t;
}
export function prepare(hands, person) {
  onHands = hands; onPerson = person;
  if (stats.threads) try {
    handT = thread('hands', { ...settings, useCpuInference: cpu }, 1280, d => { stats.hand = handT ? handT.ms : 0; onHands(d.hands); });
    cutT = thread('person', { modelSelection: 0, selfieMode: false, useCpuInference: cpu }, 512, d => { if (!d.mask) return; stats.cut = cutT ? cutT.ms : 0; if (sane(d.size)) onPerson(d.image, d.mask); d.image.close(); d.mask.close(); }); return;
  } catch (e) { console.warn(e); }
  inPage();
}
function inPage(why) { // the older way: slower, but works everywhere
  if (paged) return; paged = true; if (why) console.warn('tracking in the page: ' + why); stats.threads = false; for (const t of [handT, cutT]) t && t.w.terminate(); handT = cutT = null;
  const s = document.createElement('script'); s.src = HANDS + 'hands.js'; s.crossOrigin = 'anonymous';
  s.onload = () => { handsModel = new window.Hands({ locateFile: f => HANDS + f }); handsModel.setOptions(settings); handsModel.onResults(r => onHands((r.multiHandLandmarks || []).slice(0, 2).map((points, i) => ({ label: r.multiHandedness?.[i]?.label, points })))); }; document.head.append(s); if (source) frameCutter();
}
function frameCutter() { if (cutter) return; const f = document.createElement('iframe'); f.src = 'person.html'; f.title = 'Cut-out model'; f.tabIndex = -1; f.ariaHidden = 'true'; f.onload = () => { cutter = f.contentWindow; cutter.cut && cutter.cut(video)?.catch(() => {}); /* load the model early */ }; document.body.append(f); }

// need: how urgently each model is wanted right now, as milliseconds between looks (Infinity = not at all)
export async function look(need) {
  if (!source || video.readyState < 2) return; const now = performance.now();
  if (stats.threads) { // never the same camera picture twice
    const again = (t, every) => t && t.ready && !t.busy && now - t.at >= every && video.currentTime !== t.seen;
    if (again(cutT, cpu ? need.cutFast : need.cut)) cutT.send(now); if (again(handT, cpu ? need.handFast : need.hand)) handT.send(now); return;
  }
  if (busy) return; const wantCut = cutter && cutter.cut && now - lastCut > need.cut, wantHand = handsModel && now - lastHand >= need.hand; if (!wantCut && !wantHand) return; busy = true; // in the page: one model at a time, spaced out
  try {
    if (wantCut) { const r = await cutter.cut(video); if (sane(measure(r.segmentationMask))) onPerson(r.image, r.segmentationMask); lastCut = performance.now(); stats.cut = lerp(stats.cut || lastCut - now, lastCut - now, .2); }
    else { await handsModel.send({ image: video }); lastHand = performance.now(); stats.hand = lerp(stats.hand || lastHand - now, lastHand - now, .2); }
  } catch (e) { console.error(e); if (++fails > 5) cutter = null; }
  busy = false;
}
