/* The AR section. The page itself only carries a few lines and one window to move;
   the camera, the 3D and the hand tracking arrive when a button is pressed. */
import { whileVisible, calm, clamp, ease, span } from './scroll.js';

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
        facts: [...document.querySelectorAll('.about .scene')].map((n) => [say(n, 'h3'), say(n, 'p')]), me: document.querySelector('.me').src, den: new URL(`${import.meta.env.BASE_URL}ar/${Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio) > 1700 && !handheld ? 'room' : 'room-s'}.webp`, document.baseURI).href,
      };
      room = openRoom({ stream, motion, handheld, content, onClose: () => { room = null; go.focus({ preventScroll: true }); } });
    } catch (e) { console.warn(e); room = null; stream?.then((s) => s.getTracks().forEach((t) => t.stop()), () => {}); line.textContent = 'This browser cannot open the 3D room.'; }
    section.classList.remove('busy');
  }
  go.addEventListener('click', () => enter(true)); plain.addEventListener('click', () => enter(false));

  /* The room on the page. No camera and no AR code: a few hairlines and one real element, hung in perspective. */
  const den = section.querySelector('.den'), walls = den.querySelector('path'), hung = den.querySelector('.hung'), cast = den.querySelector('.cast'), days = den.querySelector('.days30'), money = den.querySelector('strong'), total = money.textContent;
  const shape = [259, 120, 227, 149, 177, 228, 276, 304, 86, 207, 193, 136, 129, 259, 227, 237, 123, 105, 170, 197, 299, 180, 220, 146, 180, 128, 158, 246, 221, 242], sum = shape.reduce((a, b) => a + b); days.replaceChildren(...shape.map((v) => { const i = document.createElement('i'); i.style.height = `${v / 3.04}%`; return i; }));
  const at = { x: 0.5, y: 0.42 }, now = { x: 0.5, y: 0.42, rx: 0, ry: 0, px: 0, py: 0 }; let W = 0, H = 0, w = 0, h = 0, grip = null, look = [0, 0], fit = 1, drawn = '';
  const size = () => { W = den.clientWidth; H = den.clientHeight; w = hung.offsetWidth; h = hung.offsetHeight; fit = Math.min(1, (H - 34) / h); }; new ResizeObserver(size).observe(den);
  /* higher in the picture is further into the room */
  const deep = (y) => 0.72 + 0.5 * clamp((y - 0.2) / 0.5), hold = () => { const s = deep(at.y) * fit, mx = Math.min(0.5, (w * s / 2 + 10) / W), top = Math.min(0.5, (h * s / 2 + 10) / H); at.x = clamp(at.x, mx, 1 - mx); at.y = clamp(at.y, top, Math.max(top, 1 - (h * s / 2 + 22) / H)); };
  hung.addEventListener('pointerdown', (e) => { if (e.button) return; hung.setPointerCapture(e.pointerId); const r = den.getBoundingClientRect(); grip = [at.x - (e.clientX - r.left) / W, at.y - (e.clientY - r.top) / H]; });
  hung.addEventListener('pointermove', (e) => { const r = den.getBoundingClientRect(); if (grip) { at.x = grip[0] + (e.clientX - r.left) / W; at.y = grip[1] + (e.clientY - r.top) / H; hold(); return; } const b = days.getBoundingClientRect(), i = Math.floor((e.clientX - b.left) / b.width * 30), on = e.clientY > b.top - 14 && days.children[i]; for (const d of days.children) d.classList.toggle('on', d === on); money.textContent = on ? `₹${Math.round(shape[i] / sum * 551919).toLocaleString('en-IN')}` : total; });
  for (const t of ['pointerup', 'pointercancel']) hung.addEventListener(t, () => { grip = null; }); hung.addEventListener('pointerleave', () => { if (!grip) { money.textContent = total; days.querySelector('.on')?.classList.remove('on'); } });
  hung.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key]; if (!d) return; e.preventDefault(); at.x += d[0]; at.y += d[1]; hold(); });
  den.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { const r = den.getBoundingClientRect(); look = [(e.clientX - r.left) / W - 0.5, (e.clientY - r.top) / H - 0.5]; } }); den.addEventListener('pointerleave', () => { look = [0, 0]; });
  whileVisible(section, (dt) => {
    if (room || !W) return; const k = (r) => 1 - Math.exp(-dt * r), r = den.getBoundingClientRect(), o = calm.matches ? 1 : ease(span(r.top, innerHeight * 0.72, innerHeight * 0.3)); hold();
    const vx = (at.x - now.x) * W, vy = (at.y - now.y) * H; now.x += (at.x - now.x) * k(13); now.y += (at.y - now.y) * k(13); now.rx += (clamp(vy * 0.06, -12, 12) - now.rx) * k(9); now.ry += (clamp(vx * 0.07, -18, 18) - now.ry) * k(9); if (calm.matches) look = [0, 0]; now.px += (look[0] - now.px) * k(4); now.py += (look[1] - now.py) * k(4);
    /* z is how far back the window hangs; the floor below it is at the same z, so the shadow lands where it should */
    const s = (1 + (deep(now.y) - 1) * o) * fit, z = 1.32 / (s / fit), back = 1 + 1.5 * o, cx = W / 2 - now.px * 60 - (now.x - 0.5) * W * 0.08, cy = H * 0.44 - now.py * 26, X = (v, d) => (cx + (v * W * 0.56 + W / 2 - cx) / d).toFixed(1), Y = (v, d) => (cy + (v * H * 0.6 + H / 2 - cy) / d).toFixed(1), x = now.x * W, y = now.y * H;
    hung.style.transform = `translate(${(x - w / 2).toFixed(2)}px,${(y - h / 2).toFixed(2)}px) perspective(1100px) rotateX(${(-now.rx + now.py * 5).toFixed(2)}deg) rotateY(${((0.5 - now.x) * -26 * o + now.ry - now.px * 7).toFixed(2)}deg) scale(${s.toFixed(4)})`;
    const floor = Math.max(+Y(1, z), y + h * s / 2 + 22); cast.style.transform = `translate(${x.toFixed(1)}px,${Math.min(H - 6, floor).toFixed(1)}px) scale(${(s * w / 320).toFixed(3)},${(s * 0.8).toFixed(3)})`; cast.style.opacity = o.toFixed(2);
    let d = `M${X(-1, back)} ${Y(-1, back)}H${X(1, back)}V${Y(1, back)}H${X(-1, back)}Z`; for (const [a, b] of [[-1, -1], [1, -1]]) d += `M${X(a, back)} ${Y(b, back)}L${X(a, 0.8)} ${Y(b, 0.8)}`; for (let i = -4; i <= 4; i++) d += `M${X(i / 4, back)} ${Y(1, back)}L${X(i / 4, 0.8)} ${Y(1, 0.8)}`; for (const v of [0.18, 0.4, 0.68]) { const q = back + (0.8 - back) * v; d += `M${X(-1, q)} ${Y(1, q)}H${X(1, q)}`; }
    if (d !== drawn) walls.setAttribute('d', drawn = d);
  });
}
