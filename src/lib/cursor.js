/* A circle of frosted glass. It blurs what it passes over, and settles around buttons. */
import { whileVisible, calm } from './scroll.js';

export function cursor() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const el = document.createElement('div'); el.className = 'frost'; el.setAttribute('aria-hidden', 'true'); document.body.append(el);
  const root = document.documentElement;
  const now = { x: 0, y: 0, w: 34, h: 34, r: 17 }; let px = 0, py = 0, on = false, held = false, hot = null, pulled = null;
  const TEXT = 'input, textarea, [contenteditable=true]', PRESS = 'a, button, [role=tab]';

  const let_go = () => { if (pulled) { pulled.style.translate = ''; pulled = null; } };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX; py = e.clientY;
    if (!on) { on = true; now.x = px; now.y = py; root.classList.add('has-frost'); el.classList.add('on'); }
  }, { passive: true });
  root.addEventListener('mouseleave', () => { on = false; el.classList.remove('on'); let_go(); });
  addEventListener('pointerdown', () => { held = true; }); addEventListener('pointerup', () => { held = false; }); addEventListener('pointercancel', () => { held = false; });

  whileVisible(root, (dt) => {
    if (!on) return;
    hot = document.elementFromPoint(px, py);
    const text = hot?.closest(TEXT), b = !text && hot?.closest(PRESS), flat = b && !b.disabled && !b.closest('.bench, .board') ? b : null;
    let want = { x: px, y: py, w: 34, h: 34, r: 17 }, wrap = false;
    if (text) want = { x: px, y: py, w: 3, h: 28, r: 2 };
    else if (flat) {
      const r = flat.getBoundingClientRect();
      if (r.width < 330 && r.height < 90) {
        wrap = true; const dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2);
        want = { x: r.left + r.width / 2 + dx * 0.06, y: r.top + r.height / 2 + dy * 0.06, w: r.width + 10, h: r.height + 10, r: Math.min(parseFloat(getComputedStyle(flat).borderRadius) || 14, r.height / 2) + 5 };
        if (!calm.matches && flat.matches('.btn, .back, .steps button')) { if (pulled !== flat) { let_go(); pulled = flat; } flat.style.translate = `${(dx * 0.12).toFixed(1)}px ${(dy * 0.16).toFixed(1)}px`; }
      } else want = { ...want, w: 60, h: 60, r: 30 };
    } else if (b) want = { ...want, w: 24, h: 24, r: 12 };
    if (pulled && pulled !== flat) let_go();
    if (held) { const s = wrap ? 0.97 : 0.78; want.w *= s; want.h *= s; }
    const follow = calm.matches ? 1 : 1 - Math.exp(-dt * (wrap ? 20 : 34)), morph = calm.matches ? 1 : 1 - Math.exp(-dt * 17);
    now.x += (want.x - now.x) * follow; now.y += (want.y - now.y) * follow;
    for (const k of ['w', 'h', 'r']) now[k] += (want[k] - now[k]) * morph;
    el.classList.toggle('clear', wrap); el.classList.toggle('bar', !!text);
    el.style.cssText = `width:${now.w.toFixed(1)}px;height:${now.h.toFixed(1)}px;border-radius:${now.r.toFixed(1)}px;transform:translate3d(${(now.x - now.w / 2).toFixed(1)}px,${(now.y - now.h / 2).toFixed(1)}px,0)`;
  });
}
