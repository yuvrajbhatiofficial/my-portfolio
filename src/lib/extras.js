import { whileVisible, clamp, calm } from './scroll.js';

/** Screenshots lie flat, then stand up as they arrive. */
export function stand(figures) {
  figures.forEach((f) => whileVisible(f.parentElement, () => {
    const r = f.parentElement.getBoundingClientRect();
    f.style.setProperty('--up', calm.matches ? 1 : clamp((innerHeight - r.top) / (innerHeight * 0.62)).toFixed(3));
  }));
}

/** Words get heavier near the pointer. On touch, a slow wave does it. */
export function weigh(el) {
  const words = [...el.querySelectorAll('li')]; let p = null;
  el.addEventListener('pointermove', (e) => { p = [e.clientX, e.clientY]; });
  el.addEventListener('pointerleave', () => { p = null; });
  if (calm.matches) return;
  const w = words.map(() => 0);
  whileVisible(el, (dt, t) => {
    const box = el.getBoundingClientRect();
    words.forEach((n, i) => {
      const x = box.left + n.offsetLeft + n.offsetWidth / 2, y = box.top + n.offsetTop + n.offsetHeight / 2;
      const want = p ? Math.exp(-((x - p[0]) ** 2 + (y - p[1]) ** 2) / 26000) : Math.max(0, Math.sin(t * 0.9 - (x - box.left) / 260 - (y - box.top) / 170)) ** 6 * 0.8;
      w[i] += (want - w[i]) * 0.14;
      n.style.fontVariationSettings = `"wght" ${Math.round(260 + w[i] * 600)}`;
      n.style.opacity = (0.55 + w[i] * 0.45).toFixed(2);
    });
  });
}

/** The old site's EmailJS account, called directly, without its library. */
/* Both contact forms, on the page and in AR, send through here. */
export function sender(form) {
  const say = form.querySelector('[role=status]'), send = form.querySelector('[type=submit]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    send.disabled = true; send.textContent = 'Sending'; say.textContent = '';
    try {
      const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: 'service_7reejjq', template_id: 'template_lgrfhsr', user_id: 'RdqRvlUm8_Vlr3-TD', template_params: Object.fromEntries(new FormData(form)) }),
      });
      if (!r.ok) throw new Error(await r.text());
      form.reset(); say.textContent = 'Sent. I will write back to the address you gave.';
    } catch { say.textContent = 'That did not send. Email me at yuvrajbhatiofficial@gmail.com instead.'; }
    send.disabled = false; send.textContent = 'Send message';
  });
}

export function contact(form) {
  sender(form);
  document.querySelector('[data-copy-mail]')?.addEventListener('click', async (e) => {
    const b = e.currentTarget, was = b.textContent;
    try { await navigator.clipboard.writeText('yuvrajbhatiofficial@gmail.com'); b.textContent = 'Copied'; } catch { location.href = 'mailto:yuvrajbhatiofficial@gmail.com'; }
    setTimeout(() => { b.textContent = was; }, 1500);
  });
}
