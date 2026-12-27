/* Real refraction for the glass, where the browser can do it (Chromium today).
   A small picture tells the filter how far to bend each pixel: not at all in the
   middle, more and more towards the rounded edge. */
const NS = 'http://www.w3.org/2000/svg';
let defs, count = 0;

function map(w, h, r, band) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
    const qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
    const d = -(len + Math.min(Math.max(qx, qy), 0) - r);
    let nx = 0, ny = 0;
    if (len > 0) { nx = (ox / len) * Math.sign(px); ny = (oy / len) * Math.sign(py); }
    else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
    const t = Math.max(0, 1 - d / band), bend = t * t * t;
    const i = (y * w + x) * 4;
    img.data[i] = 128 - nx * bend * 127;
    img.data[i + 1] = 128 - ny * bend * 127;
    img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function el(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent?.append(e);
  return e;
}

export function refract(nodes) {
  if (!window.chrome || matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
  if (!defs) { const svg = el('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }, document.body); defs = el('defs', {}, svg); }
  const watch = new ResizeObserver((list) => list.forEach(({ target }) => {
    const w = Math.round(target.offsetWidth), h = Math.round(target.offsetHeight);
    if (!w || !h || w * h > 260000 || target.dataset.g === `${w}x${h}`) return;
    target.dataset.g = `${w}x${h}`;
    const id = (target.dataset.gid ||= `lg${++count}`);
    document.getElementById(id)?.remove();
    const radius = Math.min(parseFloat(getComputedStyle(target).borderRadius) || 0, h / 2, w / 2);
    const f = el('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, defs);
    el('feImage', { href: map(w, h, radius, Math.min(26, h / 2)), x: 0, y: 0, width: w, height: h, result: 'm' }, f);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 3, result: 'b' }, f);
    el('feDisplacementMap', { in: 'b', in2: 'm', scale: 64, xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    target.style.backdropFilter = `url(#${id})`;
  }));
  nodes.forEach((n) => watch.observe(n));
}
