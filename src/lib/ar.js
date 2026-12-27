/* The AR section. The page itself only carries this drawing of a hand;
   the camera, the 3D and the hand tracking arrive when the button is pressed. */
import { whileVisible, calm, clamp, ease, span } from './scroll.js';
import { isDark } from './theme.js';
import { draft, BONES } from '../ar/gesture.js';

export function ar(section) {
  const [go, plain] = section.querySelectorAll('button'), line = section.querySelector('[role=status]'), rows = [...document.querySelectorAll('.rail li')];
  /* phones and iPads, however they are being pointed at: these get the rear camera and nothing else */
  const handheld = /Android|iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), touch = handheld || matchMedia('(pointer: coarse)').matches; let room = null;
  if (touch) plain.textContent = 'Use your fingers instead';

  async function enter(camera) {
    if (room) return; room = 'opening';
    /* permission has to be asked for inside the press itself */
    let motion, stream; if (camera) {
      if (handheld) try { motion = window.DeviceOrientationEvent?.requestPermission?.(); motion?.catch?.(() => {}); } catch { /* not needed here */ }
      stream = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: handheld ? { exact: 'environment' } : { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }) : Promise.reject(Object.assign(Error('no camera'), { name: 'NotFoundError' })); stream.catch(() => {});
    }
    section.classList.add('busy'); line.textContent = '';
    try {
      const { openRoom } = await import('../ar/room.js'); const say = (n, q) => n.querySelector(q).textContent.trim();
      const content = {
        apps: rows.map((li) => ({ name: say(li, 'h3'), line: say(li, '.tag p'), href: li.querySelector('a').href, icon: li.querySelector('.tag img').src })),
        work: [...document.querySelectorAll('#stories .big a')].map((a) => ({ name: say(a, 'b'), line: say(a, 'span'), href: a.href })),
        facts: [...document.querySelectorAll('.about .scene')].map((n) => [say(n, 'h3'), say(n, 'p')]), me: document.querySelector('.me').src,
      };
      room = openRoom({ stream, motion, handheld, content, onClose: () => { room = null; go.focus({ preventScroll: true }); } });
    } catch (e) { console.warn(e); room = null; stream?.then((s) => s.getTracks().forEach((t) => t.stop()), () => {}); line.textContent = 'This browser cannot open the 3D room.'; }
    section.classList.remove('busy');
  }
  go.addEventListener('click', () => enter(true)); plain.addEventListener('click', () => enter(false));

  /* the drawing: a hand picks an app up, carries it round, and flicks it home */
  const canvas = section.querySelector('canvas'), c = canvas.getContext('2d'), icons = rows.map((li) => Object.assign(new Image(), { src: li.querySelector('.tag img').src })); let W = 0, H = 0, ptr = null, down = false;
  const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * d; canvas.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); }; new ResizeObserver(size).observe(canvas);
  canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); ptr = { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; }); canvas.addEventListener('pointerdown', () => { down = true; }); addEventListener('pointerup', () => { down = false; }); addEventListener('pointercancel', () => { down = false; });
  const tiles = icons.map(() => ({ x: 0, y: 0, vx: 0, vy: 0, held: false, new: true })), hand = { x: 0, y: 0, p: 0 };
  whileVisible(section, (dt, t) => {
    if (room || !W) return; const u = Math.min(W, H * 2.1), s = Math.min(76, u * 0.115), ink = isDark() ? '255,255,255' : '0,0,0', n = tiles.length;
    const home = (i) => { const a = Math.PI * (1.06 + 0.88 * (i / (n - 1))); return [W / 2 + Math.cos(a) * u * 0.41, H * 0.66 + Math.sin(a) * H * 0.46]; };
    const T = 5.2, k = Math.floor(t / T), q = calm.matches ? 0.45 : (t % T) / T, i = (k * 3 + 3) % n; let tx, ty, pinch;
    const [hx, hy] = home(i), mine = ptr && performance.now() - ptr.t < 1800;
    if (mine) { tx = ptr.x; ty = ptr.y; pinch = down ? 1 : 0; }
    else { const to = ease(span(q, 0, 0.2)), loop = ease(span(q, 0.27, 0.72)), a = loop * Math.PI * 2, rest = [W / 2, H * 0.62]; const bx = rest[0] + (hx - rest[0]) * to, by = rest[1] + (hy - rest[1]) * to, mid = Math.sin(loop * Math.PI); tx = bx + (W / 2 - hx) * mid * 1.1 + Math.sin(a) * u * 0.1; ty = by + (H * 0.6 - hy) * mid; const back = ease(span(q, 0.8, 1)); tx += (rest[0] - tx) * back; ty += (rest[1] - ty) * back; pinch = span(q, 0.2, 0.26) * (1 - span(q, 0.72, 0.76)); }
    const f = 1 - Math.exp(-dt * 12); hand.x += (tx - hand.x) * f; hand.y += (ty - hand.y) * f; hand.p += (pinch - hand.p) * (1 - Math.exp(-dt * 20));
    c.clearRect(0, 0, W, H); const holding = tiles.find((o) => o.held);
    if (hand.p > 0.8 && !holding) { let best = null, d = s * 0.95; for (const o of tiles) { const e = Math.hypot(o.x - hand.x, o.y - hand.y); if (e < d) { d = e; best = o; } } if (best) best.held = true; } else if (hand.p < 0.5 && holding) holding.held = false;
    tiles.forEach((o, j) => { const [x, y] = home(j); if (o.new) { o.x = x; o.y = y; o.new = false; } const gx = o.held ? hand.x : x, gy = o.held ? hand.y : y + Math.sin(t + j * 1.7) * 4, stiff = o.held ? 420 : 70; o.vx = (o.vx + (gx - o.x) * stiff * dt) * Math.exp(-dt * (o.held ? 34 : 7)); o.vy = (o.vy + (gy - o.y) * stiff * dt) * Math.exp(-dt * (o.held ? 34 : 7)); o.x += o.vx * dt; o.y += o.vy * dt;
      const big = s * (o.held ? 1.16 : 1), img = icons[j]; c.save(); c.translate(o.x, o.y); c.rotate(clamp(o.vx / 1500, -0.5, 0.5)); c.shadowColor = `rgba(0,0,0,${isDark() ? 0.6 : 0.22})`; c.shadowBlur = o.held ? 34 : 14; c.shadowOffsetY = o.held ? 20 : 8; c.beginPath(); c.roundRect(-big / 2, -big / 2, big, big, big * 0.24); c.fillStyle = '#fff'; c.fill(); c.shadowColor = 'transparent'; c.clip(); if (img.complete && img.naturalWidth) c.drawImage(img, -big / 2, -big / 2, big, big); c.restore(); });
    const L = draft(hand.p, 0), m = Math.min(H * 0.3, u * 0.21), ax = (L[4][0] + L[8][0]) / 2, ay = (L[4][1] + L[8][1]) / 2, at = L.map(([x, y]) => [hand.x + (x - ax) * m, hand.y + (y - ay) * m]);
    c.lineCap = c.lineJoin = 'round'; c.strokeStyle = `rgba(${ink},.3)`; c.lineWidth = m * 0.02; c.beginPath(); for (const b of BONES) b.forEach((a, l) => (l ? c.lineTo(...at[a]) : c.moveTo(...at[a]))); c.stroke();
    c.fillStyle = `rgb(${ink})`; at.forEach(([x, y], j) => { c.beginPath(); c.arc(x, y, m * ([4, 8, 12, 16, 20].includes(j) ? 0.042 : 0.026), 0, 7); c.fill(); });
    c.lineWidth = 1.5 + hand.p * 1.5; c.strokeStyle = `rgba(${ink},.9)`; c.fillStyle = `rgba(${ink},${0.05 + hand.p * 0.2})`; c.beginPath(); c.arc(hand.x, hand.y, m * (0.36 - hand.p * 0.24), 0, 7); c.fill(); c.stroke();
  });
}
