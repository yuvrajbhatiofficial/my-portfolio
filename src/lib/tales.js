/* The case studies and the services. The row crossing the reading line is the one shown, and a pointer can pick any other. */
import { whileVisible, clamp, calm } from './scroll.js';

export function tales(section) {
  const walk = section.querySelector('.walk'), rows = [...section.querySelectorAll('.big li')], covers = [...section.querySelectorAll('.leaves > *')], side = section.querySelector('.covers');
  let at = -1, from = -1, px = 0, py = 0;
  const show = (i) => { if (i === at) return; at = i; [rows, covers].forEach((set) => set.forEach((el, k) => el.toggleAttribute('data-on', k === i))); };
  show(0);
  rows.forEach((el, i) => {
    /* a page moving under a still pointer is not someone pointing */
    el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || (e.clientX === px && e.clientY === py)) return; px = e.clientX; py = e.clientY; show(i); });
    el.querySelector('a').addEventListener('focus', (e) => { if (e.target.matches(':focus-visible')) show(i); });
  });
  whileVisible(walk, () => {
    const stacked = getComputedStyle(walk).display === 'flex', first = rows[0].getBoundingClientRect(), h = first.height;
    const line = stacked ? side.offsetHeight + h / 2 : innerHeight / 2 - parseFloat(getComputedStyle(side).paddingBottom) / 2;
    const i = clamp(Math.floor((line - first.top) / h), 0, rows.length - 1); if (i !== from) { from = i; show(i); }
  });
}

/** The earlier builds, as one sentence. It lights up word by word, and names what you point at. */
export function sentence(box) {
  const say = box.querySelector('.say'), line = box.querySelector('.line'), links = [...say.querySelectorAll('a')]; let near = null, held = false;
  [...say.childNodes].forEach((n) => { if (n.nodeType === 3) n.replaceWith(...n.data.split(/(\s+)/).filter(Boolean).map((w) => { if (!w.trim()) return w; const s = document.createElement('span'); s.textContent = w; return s; })); });
  const words = [...say.children];
  const name = (a) => { if (a === near) return; near = a; links.forEach((l) => l.toggleAttribute('data-on', l === a)); line.textContent = a?.dataset.line ?? ''; };
  links.forEach((a) => { a.insertAdjacentHTML('beforeend', `<span class="sr">, ${a.dataset.line}</span>`); a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { held = true; name(a); } }); a.addEventListener('focus', () => { held = true; name(a); }); });
  say.addEventListener('pointerleave', () => { held = false; });
  if (calm.matches) { name(links[0]); return; }
  whileVisible(box, () => {
    const r = say.getBoundingClientRect(), k = clamp((innerHeight * 0.92 - r.top) / (innerHeight * 0.42 + r.height * 0.5)) * (words.length + 3);
    words.forEach((w, i) => w.style.setProperty('--o', clamp((k - i) / 3, 0.16).toFixed(2)));
    if (!held) name(links.findLast((a) => k - words.indexOf(a) > 1.5) ?? null);
  });
}
