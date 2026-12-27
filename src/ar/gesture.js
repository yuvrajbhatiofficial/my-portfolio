/* Turns 21 points per hand into a pointer and a pinch. */
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* One Euro filter: steady when the hand is still, quick when it moves. */
class Euro {
  constructor(cut, beta) { this.cut = cut; this.beta = beta; this.v = null; this.d = 0; }
  next(x, dt) {
    if (this.v === null) { this.v = x; return x; }
    const a = (c) => 1 / (1 + 1 / (2 * Math.PI * c * dt)), d = (x - this.v) / dt;
    this.d += (d - this.d) * a(1); this.v += (x - this.v) * a(this.cut + this.beta * Math.abs(this.d));
    return this.v;
  }
}

export class Hand {
  constructor(id) { this.id = id; this.fx = new Euro(1, 0.009); this.fy = new Euro(1, 0.009); this.fs = new Euro(0.7, 0.002); this.fc = new Euro(1.4, 0.012); this.palm = false; this.still = 0; this.pinch = false; this.tight = 1; this.open = 0.8; this.run = 0; this.seen = 0; this.pts = []; this.past = []; }

  /** pts: screen pixels. world: metres. back: the camera is on the visitor's side, so it sees the back of the hand. */
  update(pts, world, t, back, map) {
    const dt = Math.min(0.12, Math.max(0.008, t - this.seen)); this.seen = t; this.pts = pts; const w = world, palm = d3(w[0], w[9]);
    const flat = Math.hypot(pts[4][0] - pts[8][0], pts[4][1] - pts[8][1]) / Math.max(1, Math.hypot(pts[0][0] - pts[9][0], pts[0][1] - pts[9][1], pts[0][2] - pts[9][2]));
    const g = (d3(w[4], w[8]) / palm) * 0.6 + flat * 0.4; this.tight = g;
    /* From behind, the fingertips are partly hidden and the measured gap rarely reaches zero,
       so "closed" is judged against how wide this same hand was open a moment ago. */
    this.open = Math.min(1.2, Math.max(0.6, g, this.open - 0.12 * dt));
    const on = back ? Math.min(0.42, Math.max(0.28, this.open * 0.42)) : 0.28, off = back ? on * 1.4 : 0.44;
    const fist = !back && [8, 12, 16, 20].filter((i) => d3(w[i], w[0]) < d3(w[i - 2], w[0]) * 1.04).length === 4;
    const want = this.pinch ? g < off : g < on && !fist; this.run = want === this.pinch ? 0 : this.run + 1;
    if (this.run >= (back ? 2 : 1) + (this.pinch && back ? 1 : 0)) { this.pinch = want; this.run = 0; }
    /* A flat palm: four straight fingers held side by side, nowhere near a pinch. A relaxed hand fans out, so it does not count. */
    const straight = [8, 12, 16, 20].every((i) => d3(w[i], w[0]) > d3(w[i - 2], w[0]) * 1.1), fan = d3(w[8], w[20]) / d3(w[5], w[17]), flatHand = straight && !this.pinch && g > off && fan < (this.palm ? 1.42 : 1.22);
    this.still = flatHand === this.palm ? 0 : this.still + dt; if (this.still > (this.palm ? 0.09 : 0.14)) { this.palm = flatHand; this.still = 0; } this.cy = this.fc.next((pts[0][1] + pts[5][1] + pts[9][1] + pts[17][1]) / 4, dt);
    const span = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1], pts[a][2] - pts[b][2]);
    this.size = this.fs.next(Math.max(span(0, 9), span(5, 17) * 1.45), dt);
    /* Aim from the knuckle, which holds still while the fingers close, and point past the fingertips
       so the hand does not cover what it is choosing. */
    const mx = (pts[4][0] + pts[8][0]) / 2, my = (pts[4][1] + pts[8][1]) / 2, kx = (pts[5][0] * 2 + pts[2][0]) / 3, ky = (pts[5][1] * 2 + pts[2][1]) / 3, dx = pts[5][0] - pts[0][0], dy = pts[5][1] - pts[0][1], n = Math.hypot(dx, dy) || 1, reach = this.size * (back ? 0.95 : 0.75), blend = back ? 0.35 : 0.6;
    const tip = this.size * (back ? 0.25 : 0), [x, y] = map((kx + dx / n * reach) * (1 - blend) + (mx + dx / n * tip) * blend, (ky + dy / n * reach) * (1 - blend) + (my + dy / n * tip) * blend);
    this.x = this.fx.next(x, dt); this.y = this.fy.next(y, dt);
    this.past.push([t, this.x, this.y]); while (this.past.length > 2 && t - this.past[0][0] > 0.12) this.past.shift();
  }
}

/** Keeps the same hand the same from frame to frame. */
export class Hands {
  constructor() { this.list = []; this.n = 0; }
  update(raw, t, back, map) {
    const free = new Set(this.list);
    for (const { pts, world } of raw) {
      let best = null, far = Infinity;
      for (const h of free) { const d = Math.hypot(h.pts[0][0] - pts[0][0], h.pts[0][1] - pts[0][1]); if (d < far) { far = d; best = h; } }
      if (!best || far > 420) { best = new Hand(++this.n); this.list.push(best); }
      free.delete(best); best.update(pts, world, t, back, map);
    }
  }
  /* a hand in the middle of moving something is given longer to reappear */
  sweep(t) { this.list = this.list.filter((h) => t - h.seen < (h.pinch ? 0.6 : 0.25)); }
}

/* A right hand drawn from memory, for tests. Wrist at 0,0. */
const OPEN = [[0, 0], [-0.22, -0.15], [-0.42, -0.36], [-0.58, -0.56], [-0.7, -0.74], [-0.2, -0.68], [-0.26, -1], [-0.29, -1.2], [-0.31, -1.38], [0, -0.72], [0, -1.08], [0, -1.32], [0, -1.52], [0.18, -0.66], [0.21, -1], [0.23, -1.22], [0.24, -1.4], [0.34, -0.55], [0.42, -0.8], [0.46, -0.96], [0.5, -1.1]];
const PINCH = { 3: [-0.5, -0.66], 4: [-0.44, -0.88], 6: [-0.4, -0.98], 7: [-0.5, -1.02], 8: [-0.46, -0.9], 12: [0.02, -1.44], 16: [0.27, -1.33], 20: [0.52, -1.04] };
const FLAT = { 6: [-0.2, -1.03], 7: [-0.21, -1.24], 8: [-0.2, -1.42], 12: [0, -1.55], 14: [0.18, -1.03], 15: [0.17, -1.26], 16: [0.16, -1.45], 18: [0.34, -0.86], 19: [0.33, -1.04], 20: [0.32, -1.2] };
export const draft = (pinch = 0, flat = false) => OPEN.map((p, i) => { const a = (flat ? FLAT : PINCH)[i] ?? p; if (flat) return a; return [p[0] + (a[0] - p[0]) * pinch, p[1] + (a[1] - p[1]) * pinch]; });
