import Lenis from 'lenis';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
/** Progress of v between a and b, 0 to 1. */
export const span = (v, a, b) => clamp((v - a) / (b - a));

const jobs = new Set();
let last = 0;
let lenis;

if (!calm.matches) lenis = new Lenis({ lerp: 0.085, anchors: { offset: 0 }, autoRaf: false });

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  lenis?.raf(now);
  for (const job of jobs) if (job.on) job.fn(dt, now / 1000);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

/** Runs fn every frame, but only while el is near the screen. */
export function whileVisible(el, fn, margin = '10%') {
  const job = { on: false, fn };
  jobs.add(job);
  new IntersectionObserver(([e]) => { job.on = e.isIntersecting; el.toggleAttribute('data-seen', e.isIntersecting); }, { rootMargin: margin }).observe(el);
  return job;
}

/** 0 when the tall section reaches the top, 1 when its pinned stage lets go. */
export function progress(el) {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
}
