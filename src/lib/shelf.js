/* Seven names. Scrolling walks through them, and a pointer or the keyboard can step in at any time. */
import { whileVisible, progress, clamp, calm } from './scroll.js';

export function shelf(section) {
  const items = [...section.querySelectorAll('.rail li')], last = items.length - 1; let at = -1, from = -1, px = 0, py = 0;
  const show = (i) => { if (i === at) return; at = i; items.forEach((el, k) => { el.toggleAttribute('data-on', k === i); el.querySelector('button').setAttribute('aria-expanded', k === i); }); };
  show(0);
  /* a page moving under a still pointer is not someone pointing */
  section.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || (e.clientX === px && e.clientY === py)) return; px = e.clientX; py = e.clientY; const i = items.findIndex((el) => el.firstElementChild.contains(e.target)); if (i >= 0) show(i); });
  items.forEach((el, i) => { const b = el.querySelector('button'); b.addEventListener('click', () => show(i)); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) show(i); }); });
  whileVisible(section, () => { if (calm.matches) return; const i = clamp(Math.floor(progress(section) * items.length), 0, last); if (i !== from) { from = i; show(i); } });
}
