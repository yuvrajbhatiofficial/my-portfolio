/* The app carousel. One number, pos, glides to where it should be, and every phone is placed from it. */
import { whileVisible, clamp, calm } from './scroll.js';

export function shelf(section) {
  const rail = section.querySelector('.rail'), items = [...rail.children], last = items.length - 1;
  const [back, next] = section.querySelectorAll('[data-go]');
  let pos = 3, speed = 0, goal = 3, W = 1, drawn = -9, held = null, far = false, idle = 0, front = -1;
  const to = (i) => { goal = clamp(Math.round(i), 0, last); };
  const size = () => { W = items[0].offsetWidth || 1; drawn = -9; };
  new ResizeObserver(size).observe(rail); size();

  back.addEventListener('click', () => to(goal - 1)); next.addEventListener('click', () => to(goal + 1));
  items.forEach((el, i) => el.querySelector('.phone').addEventListener('click', () => { if (!far) to(i); }));
  rail.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); to(goal + d); } });

  rail.addEventListener('pointerdown', (e) => { if (e.button) return; held = { x: e.clientX, y: e.clientY, pos, id: e.pointerId, trail: [] }; far = false; });
  rail.addEventListener('pointermove', (e) => {
    if (!held) return;
    const d = e.clientX - held.x;
    if (!far) { if (Math.abs(d) < 6) return; far = true; held.x = e.clientX; rail.setPointerCapture(held.id); return; }
    let p = held.pos - d / (W * 0.7); if (p < 0) p *= 0.3; if (p > last) p = last + (p - last) * 0.3;
    goal = p; held.trail.push([e.timeStamp, p]); if (held.trail.length > 6) held.trail.shift();
  });
  const drop = () => {
    if (!held) return;
    if (far) { const t = held.trail, a = t[0], b = t.at(-1), v = a && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) * 1000 : 0; to(pos + clamp(v * 0.22, -2, 2)); setTimeout(() => { far = false; }, 0); }
    held = null;
  };
  rail.addEventListener('pointerup', drop); rail.addEventListener('pointercancel', drop);
  rail.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); goal = clamp(goal + e.deltaX / (W * 0.7), -0.2, last + 0.2);
    clearTimeout(idle); idle = setTimeout(() => to(goal), 110);
  }, { passive: false });

  whileVisible(section, (dt) => {
    if (calm.matches) pos = goal;
    else { const k = held && far ? 900 : 120, c = 2 * Math.sqrt(k); for (let i = 0; i < 4; i++) { speed += ((goal - pos) * k - speed * c) * dt / 4; pos += speed * dt / 4; } }
    if (Math.abs(pos - drawn) < 0.0004) return; drawn = pos;
    const at = clamp(Math.round(pos), 0, last);
    items.forEach((el, i) => {
      const d = i - pos, k = Math.abs(d), side = Math.sign(d), tag = el.lastElementChild;
      el.firstElementChild.style.transform = `translate3d(${(side * W * (0.62 * k + (k < 1 ? 0.18 * Math.sin(Math.PI * k) : 0) - 0.05 * Math.max(0, k - 1))).toFixed(2)}px,0,0) scale(${(1 - 0.11 * Math.min(k, 4)).toFixed(4)})`;
      el.style.visibility = k > 4.6 ? 'hidden' : '';
      tag.style.opacity = clamp(1 - k * 2.4).toFixed(3); tag.style.transform = `translate3d(${(d * 90).toFixed(1)}px,0,0)`; tag.style.visibility = k > 0.45 ? 'hidden' : '';
    });
    if (at !== front) { front = at; items.forEach((el, i) => { el.style.zIndex = 20 - Math.abs(i - at); el.toggleAttribute('data-on', i === at); }); back.disabled = at === 0; next.disabled = at === last; }
  });
}
