// Everything you can read or press while the camera runs.
import { $, clamp } from './util.js';
import { hand, POSES } from './ink.js';
import { view, video } from './camera.js';
import { chip } from './stage.js';

export const options = { names: true, hints: true, bones: false }; const KANJI = ['蒼', '赫', '紫'], WORD = ['Blue', 'Red', 'Purple'];
const says = $('say'), learned = new Set(); let shown = '', since = 0, close = () => {};
export const learn = what => learned.add(what);
export function caption(text, now) { if (!options.hints) text = ''; if (text === shown) return; if (text && now - since < 350) return; shown = text; since = now; if (text) says.textContent = text; says.classList.toggle('on', !!text); }
export function hint(s) { // the one thing that helps most right now
  if (!s.ready) return 'Getting ready…'; const n = s.hands.length;
  if (s.domain === 'window') return s.charge >= 1 ? 'Now pull your hands apart' : 'Hold it…';
  if (s.purple) return 'Open your palm to throw it';
  if (s.orbs === 2) return 'Bring blue and red together'; if (s.orbs === 1) return learned.has('purple') ? '' : 'Now the other hand. Or open your palm to throw it';
  if (s.domain === 'open') { if (s.st < 4) return ''; if (!learned.has('inside') && s.st < 12) return 'Your spheres work in here too'; if (!learned.has('leave') && s.st < 20) return 'Raise both palms to come closer. Hold two fists to leave'; return ''; }
  if (s.domain !== 'idle') return ''; if (!n) return learned.size > 1 ? '' : 'Show your hands';
  if (n === 2 && s.close) return 'Step back a little, so your chest and arms fit too';
  const todo = [['orb', 'Pinch, then open your thumb and index finger'], ['sky', 'Frame your view with both hands to open the sky']].filter(([k]) => !learned.has(k)); return todo.length ? todo[Math.floor(performance.now() / 6000) % todo.length][1] : '';
}
export function name(kanji, word, x, y) { // the technique's name, lettered beside it
  if (!options.names) return; const e = document.createElement('div'); e.className = 'name'; e.innerHTML = `<b>${kanji}</b><span>${word}</span>`; $('names').append(e); const w = e.offsetWidth, h = e.offsetHeight; e.style.left = clamp(x, w / 2 + 16, innerWidth - w / 2 - 16) + 'px'; e.style.top = clamp(y, h / 2 + 64, innerHeight - h / 2 - 20) + 'px'; e.onanimationend = () => e.remove(); setTimeout(() => e.remove(), 1800);
}
export const sphereName = (type, p) => name(KANJI[type], WORD[type], p.x + [-.1, .1, 0][type] * innerWidth, p.y - Math.min(innerWidth, innerHeight) * .24);

export function setup({ onClose }) {
  close = onClose; $('bClose').onclick = () => close(); const guide = $('guide'), menu = $('menu'), toggle = (el, b, on = el.hidden) => { el.hidden = !on; b.setAttribute('aria-expanded', on); };
  const signs = () => { if (!guide.open) { guide.showModal(); drawGuide(); } }; $('bSigns').onclick = $('seeSigns').onclick = signs; $('guideClose').onclick = () => guide.close(); guide.onclick = e => { if (e.target === guide) guide.close(); };
  $('bMenu').onclick = () => toggle(menu, $('bMenu')); addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !$('bMenu').contains(e.target)) toggle(menu, $('bMenu'), false); });
  const bind = (id, f) => { $(id).onchange = e => f(e.target.checked); }; bind('oFill', v => { view.fill = v; video.style.objectFit = v ? 'cover' : 'contain'; video.style.objectPosition = v ? '50% 28%' : '50% 50%'; }); bind('oNames', v => { options.names = v; }); bind('oHints', v => { options.hints = v; }); bind('oBones', v => { options.bones = v; });
  const film = on => { document.body.classList.toggle('film', on); toggle(menu, $('bMenu'), false); }; let at = 0; $('bFilm').onclick = () => { film(true); at = performance.now(); }; addEventListener('pointerup', () => { if (document.body.classList.contains('film') && performance.now() - at > 500) film(false); });
  addEventListener('keydown', e => { if (e.key === 'h' && !guide.open && !$('bar').hidden) { film(!document.body.classList.contains('film')); at = 0; } if (e.key === 'Escape' && !menu.hidden) toggle(menu, $('bMenu'), false); }); addEventListener('resize', () => guide.open && drawGuide());
}
export function status(parts) { $('status').textContent = [...parts, chip].filter(Boolean).join(', '); }

/* ---------- the signs, drawn with the same hands as the cover ---------- */
const FRAME = { t: [56, 26, 0], i: [0, 3, 3], m: 1, r: 1, p: 1 }, BLUE = '#1f8fff', RED = '#ff2f55', PURPLE = '#8a3dff';
const PICTURES = [
  (c, w, h, ball) => { const s = Math.min(h * .41, w * .24), a = hand(c, POSES.pinch, { x: w * .24, y: h * .92, size: s }), b = hand(c, POSES.spread, { x: w * .64, y: h * .92, size: s }); ball((b.thumb.x + b.index.x) / 2, (b.thumb.y + b.index.y) / 2, s * .42, BLUE); },
  (c, w, h, ball) => { const s = Math.min(h * .44, w * .20), a = hand(c, POSES.spread, { x: w * .5 - s * 1.62, y: h * .94, size: s }), b = hand(c, POSES.spread, { x: w * .5 + s * 1.62, y: h * .94, size: s, flip: true }), y = (a.thumb.y + a.index.y) / 2; ball(w * .5, y, s * .62, PURPLE); ball((a.thumb.x + a.index.x) / 2 - s * .1, y, s * .3, BLUE); ball((b.thumb.x + b.index.x) / 2 + s * .1, y, s * .3, RED); },
  (c, w, h, ball) => { const s = Math.min(h * .40, w * .25); c.strokeStyle = '#000'; c.lineWidth = 2.5; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(w * .47 + i * 5, h * .52 + i * h * .045); c.lineTo(w * .70 + i * 3, h * .27 + i * h * .035); c.stroke(); } hand(c, POSES.open, { x: w * .33, y: h * .92, size: s, turn: 14 }); ball(w * .78, h * .22, s * .34, RED); },
  (c, w, h, ball, sky) => { const s = Math.min(h * .40, w * .19), L = { x: w * .5 - s * 1.42, y: h * .5 - s * .42, turn: 82 }, R = { x: w * .5 + s * 1.42, y: h * .5 + s * .42, turn: -98 }; sky(w * .5, h * .5, s * .62); hand(c, FRAME, { ...L, size: s, back: true, arm: 7 }); hand(c, FRAME, { ...R, size: s, arm: 7 }); },
  (c, w, h) => { const s = Math.min(h * .52, w * .24); hand(c, POSES.fist, { x: w * .5 - s * 1.0, y: h * .88, size: s }); hand(c, POSES.fist, { x: w * .5 + s * 1.0, y: h * .88, size: s, flip: true }); },
];
function drawGuide() {
  document.querySelectorAll('#guide canvas').forEach((cv, i) => {
    const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight, c = cv.getContext('2d'); cv.width = w * r; cv.height = h * r; c.scale(r, r);
    const ball = (x, y, q, col) => { c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, q + 3, 0, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x - q * .36, y - q * .42, q * .26, q * .15, -.7, 0, 7); c.fill(); };
    const sky = (x, y, s) => { const g = c.createLinearGradient(0, y - s, 0, y + s); g.addColorStop(0, '#1c6fe0'); g.addColorStop(.5, '#cfeaff'); g.addColorStop(.52, '#e9f6ff'); g.addColorStop(1, '#3c86e6'); c.fillStyle = g; c.beginPath(); c.roundRect(x - s * 1.15, y - s * .72, s * 2.3, s * 1.44, s * .16); c.fill(); };
    PICTURES[i](c, w, h, ball, sky);
  });
}
