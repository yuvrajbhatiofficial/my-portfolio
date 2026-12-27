const root = document.documentElement;
export const isDark = () => root.dataset.theme === 'dark';

export function setTheme(dark, { x, y, instant } = {}) {
  const apply = () => {
    root.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.theme = root.dataset.theme; } catch { /* private mode */ }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000' : '#fff');
    dispatchEvent(new CustomEvent('theme'));
  };
  if (instant || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply();
  root.style.setProperty('--lx', `${x}px`);
  root.style.setProperty('--ly', `${y}px`);
  root.classList.add('lights');
  document.startViewTransition(apply).finished.finally(() => root.classList.remove('lights'));
}

/** The bar at the bottom: light switch, moving bead, and wearing the theme of whatever is behind it. */
export function nav() {
  const bar = document.querySelector('.nav');
  const bead = bar.querySelector('.bead');
  const links = [...bar.querySelectorAll('a')];

  bar.querySelector('button').addEventListener('click', (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTheme(!isDark(), { x: r.x + r.width / 2, y: r.y + r.height / 2 });
  });

  const move = (link) => {
    bead.style.opacity = link ? 1 : 0;
    links.forEach((l) => (l === link ? l.setAttribute('aria-current', 'true') : l.removeAttribute('aria-current')));
    if (!link) return;
    bead.style.setProperty('--x', `${link.offsetLeft}px`);
    bead.style.setProperty('--w', `${link.offsetWidth}px`);
  };
  move(null);

  const zones = [...document.querySelectorAll('main > section, footer')];
  let queued = false;
  const look = () => {
    queued = false;
    const r = bar.getBoundingClientRect();
    const y = r.top + r.height / 2;
    let under = null;
    for (const z of zones) { const b = z.getBoundingClientRect(); if (b.top <= y && b.bottom > y) under = z; }
    const inner = under && [...under.querySelectorAll('[data-zone]')].filter((z) => z.getBoundingClientRect().top <= y).pop();
    bar.classList.toggle('flip', !!(inner || under)?.classList.contains('flip'));
    move(links.find((l) => under?.dataset.nav && (l.dataset.for || l.hash.slice(1)) === under.dataset.nav));
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(look); } };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  document.fonts.ready.then(ask);
  ask();
}
