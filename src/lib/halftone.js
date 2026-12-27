/* The about section: one field of dots that turns into the next thing as you scroll. */
import { whileVisible, progress, clamp, calm, span } from './scroll.js';

const N = 58;
const g = (d, w) => Math.exp(-(d * d) / (w * w));
const step = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const box = (x, y, w, h, r) => { const a = Math.abs(x) - w + r, b = Math.abs(y) - h + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };

function raster(draw) {
  const c = document.createElement('canvas'); c.width = c.height = N * 4;
  const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.scale(N * 4 / 100, N * 4 / 100); draw(x);
  const d = x.getImageData(0, 0, N * 4, N * 4).data, out = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) s += d[((j * 4 + v) * N * 4 + i * 4 + u) * 4]; out[j * N + i] = s / 4080; }
  return (x2, y2, t, k) => out[k];
}

export const KNIGHT = 'M30 90h46c2-16-1-24-3-33C70 38 62 24 45 19l-4-9-7 11c-9 6-12 15-16 25-2 5-7 9-5 14 2 6 9 8 14 5 5-3 8-5 14-5-1 11-13 15-11 30z';

const SHAPES = [
  // India: a sun over the dunes
  (x, y, t) => {
    const sun = 1 - step(0.36, 0.4, Math.hypot(x, y + 0.2));
    const d1 = 0.22 + 0.13 * Math.sin(x * 2.6 + t * 0.25), d2 = 0.5 + 0.1 * Math.sin(x * 3.4 - t * 0.2 + 2);
    const edge = 1 - step(0.86, 1, Math.hypot(x, y));
    if (y > d2) return edge * (0.95 - (y - d2) * 0.9);
    if (y > d1) return edge * Math.max(0, 0.62 - (y - d1) * 1.7);
    return sun * (1 - step(0.02, 0.4, y + 0.05) * 0.5) * edge;
  },
  // Biology: a turning helix
  (x, y, t) => {
    const a = y * 4.6 + t * 1.1, s = Math.sin(a), c = Math.cos(a), r = 0.42;
    let v = Math.max(g(x - s * r, 0.085) * (0.66 + 0.34 * c), g(x + s * r, 0.085) * (0.66 - 0.34 * c));
    const q = ((y * 6.5 + 100) % 1) - 0.5;
    if (Math.abs(x) < Math.abs(s) * r) v = Math.max(v, g(q, 0.17) * 0.5);
    return v * (1 - step(0.82, 0.98, Math.abs(y)));
  },
  // Hardware: a chip with current running through it
  (x, y, t) => {
    const ax = Math.abs(x), ay = Math.abs(y), m = Math.max(ax, ay), n = Math.min(ax, ay);
    if (m < 0.2) return 0.95;
    if (m < 0.27) return 0;
    const lane = g(((n * 7.2 + 0.5) % 1) - 0.5, 0.2), pulse = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(m * 11 - t * 3 + Math.floor(n * 7.2 + 0.5) * 2), 3);
    if (m > 0.56 && m < 0.64) return 0.95;
    if (n < 0.5 && m < 0.9) return lane * (m > 0.64 ? 0.9 : pulse * 0.8);
    return 0;
  },
  // Chess
  raster((c) => { c.fill(new Path2D(KNIGHT)); }),
  // Literature: a book whose page keeps turning
  (x, y, t) => {
    const ax = Math.abs(x); if (ax > 0.92) return 0;
    const bow = -0.13 * Math.sin(Math.min(1, ax / 0.92) * 2.6), q = y - bow - 0.02, ph = (t * 0.32) % 1, reach = Math.cos(ph * Math.PI) * 0.9;
    if (x * reach > 0 && ax < Math.abs(reach)) { const f = q + Math.sin(ph * Math.PI) * 0.3 * (ax / Math.abs(reach)); if (Math.abs(f) < 0.52 && (Math.abs(f) > 0.47 || ax > Math.abs(reach) - 0.05)) return 1; if (Math.abs(f) < 0.47) return ((f + 0.5) * 9) % 1 < 0.42 && ax > 0.1 && ax < Math.abs(reach) - 0.13 ? 0.62 : 0.12; }
    if (Math.abs(q) > 0.56) return 0;
    if (ax < 0.022) return 0.1;
    if (Math.abs(q) > 0.5 || ax > 0.87) return 0.95;
    return ((q + 0.5) * 9) % 1 < 0.42 && ax > 0.12 && ax < (Math.floor((q + 0.5) * 9) % 4 === 3 ? 0.5 : 0.76) && Math.abs(q) < 0.44 ? 0.72 : 0.09;
  },
  // Basketball
  (x, y, t) => {
    const up = Math.abs(Math.sin(t * 2.4)) * 0.22 - 0.1, Y0 = (y + up) / 0.72, X0 = x / 0.72, r2 = X0 * X0 + Y0 * Y0;
    if (r2 > 1) return y > 0.78 && y < 0.86 ? g(x, 0.5 - up) * 0.4 : 0;
    const Z0 = Math.sqrt(1 - r2), a = t * 0.9, X = X0 * Math.cos(a) + Z0 * Math.sin(a), Z = Z0 * Math.cos(a) - X0 * Math.sin(a), Y = Y0;
    const seam = Math.min(Math.abs(X), Math.abs(Y), Math.abs(Math.abs(X) - 0.5 - 0.32 * Y * Y));
    return (0.35 + 0.65 * clamp(-0.45 * X0 - 0.6 * Y0 + 0.65 * Z0)) * step(0.02, 0.09, Z > -2 ? seam : 1);
  },
  // Sketching: a pencil and the line it is drawing
  (x, y, t) => {
    const f = (u) => 0.5 + 0.2 * Math.sin(u * 7) * Math.cos(u * 2.2), ph = (t * 0.16) % 1, X = -0.86 + 1.25 * Math.min(1, ph * 1.12), Y = f(X), fade = 1 - step(0.93, 1, ph);
    const dx = x - X, dy = y - Y, u = dx * 0.5 - dy * 0.866, w = Math.abs(dx * 0.866 + dy * 0.5);
    if (u > 0 && u < 1.25) { const wide = Math.min(0.13, u * 0.5); if (w < wide) return u < 0.09 ? 1 : u < 0.26 ? 0.3 : u > 1.13 ? 0.45 : u > 1.05 ? 0.05 : w < 0.045 ? 0.95 : 0.62; }
    const slope = (f(x + 0.01) - f(x - 0.01)) / 0.02;
    return x > -0.87 && x < X ? g((y - f(x)) / Math.sqrt(1 + slope * slope), 0.032) * fade : 0;
  },
  // iPhone Duo, open
  (x, y) => {
    const d = box(x, y, 0.9, 0.633, 0.13);
    if (d > 0) return 0;
    if (d > -0.05) return 1;
    if (Math.abs(x) < 0.02) return 0.05;
    if (x < 0) { const k = ((y + 0.633) * 5.2) % 1; return x < -0.6 ? (k < 0.62 ? 0.7 : 0) : (k < 0.3 && x < -0.2 ? 0.6 : k > 0.42 && k < 0.6 && x < -0.32 ? 0.28 : 0); }
    return box(x - 0.44, y + 0.12, 0.3, 0.3, 0.06) < 0 ? 0.85 : box(x - 0.44, y - 0.42, 0.3, 0.07, 0.06) < 0 ? 0.55 : 0;
  },
];

export function halftone(section) {
  const canvas = section.querySelector('canvas'), ctx = canvas.getContext('2d');
  const lines = [...section.querySelectorAll('.scene')];
  const n = SHAPES.length, noise = new Float32Array(N * N);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.random();
  let S = 0, dpr = 1, ink = '#fff', near = null, seen = -1;
  const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); S = canvas.clientWidth; canvas.width = canvas.height = Math.round(S * dpr); };
  const colour = () => { ink = getComputedStyle(section).color; };
  new ResizeObserver(size).observe(canvas); addEventListener('theme', colour); colour();
  canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); near = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; });
  canvas.addEventListener('pointerleave', () => { near = null; });
  let force = 0, nx = 0, ny = 0;

  whileVisible(section, (dt, now) => {
    if (!S) return;
    const t = calm.matches ? 1 : now, raw = progress(section) * n, i = Math.min(n - 1, Math.floor(raw)), f = raw - i;
    const morph = i < n - 1 ? span(f, 0.62, 1) : 0, A = SHAPES[i], B = SHAPES[Math.min(n - 1, i + 1)];
    if (near) { nx += (near[0] - nx) * 0.2; ny += (near[1] - ny) * 0.2; }
    force += ((near ? 1 : 0) - force) * 0.1;

    ctx.setTransform(S * dpr / 2, 0, 0, S * dpr / 2, S * dpr / 2, S * dpr / 2);
    ctx.clearRect(-1, -1, 2, 2); ctx.fillStyle = ink; ctx.beginPath();
    const cell = 2 / N, R = cell * 0.56;
    for (let j = 0, k = 0; j < N; j++) for (let c = 0; c < N; c++, k++) {
      let x = (c + 0.5) * cell - 1, y = (j + 0.5) * cell - 1, v;
      if (morph <= 0) v = A(x, y, t, k);
      else {
        const m = clamp(morph * 1.7 - noise[k] * 0.7), q = m * m * (3 - 2 * m);
        v = A(x, y, t, k) * (1 - q) + B(x, y, t, k) * q;
        const lift = Math.sin(m * Math.PI) * 0.09; v = v * (1 - lift * 3);
        const a = noise[k] * 6.283; x += Math.cos(a) * lift; y += Math.sin(a) * lift;
      }
      if (force > 0.01) {
        const dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy) || 1, push = Math.exp(-d * d * 22) * force;
        x += dx / d * push * 0.09; y += dy / d * push * 0.09; v = Math.max(v * (1 + push * 0.6), push * 0.16);
      }
      if (v < 0.04) continue;
      const r = R * Math.sqrt(Math.min(v, 1.25)); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
    }
    ctx.fill();

    const show = Math.min(n - 1, Math.floor(raw + 0.18));
    if (show !== seen) { lines.forEach((l, q) => { l.dataset.at = q < show ? 'past' : q > show ? 'next' : 'now'; }); seen = show; }
  });
}
