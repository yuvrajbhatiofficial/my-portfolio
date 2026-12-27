/* Turns 21 points per hand into what the hand is doing: pinching, open, or closed. */
const d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* One Euro filter: steady when the hand is still, quick when it moves. */
class Euro {
  constructor(cut = 1.6, beta = 0.012) { this.cut = cut; this.beta = beta; this.v = null; this.d = 0; }
  next(x, dt) {
    if (this.v === null) { this.v = x; return x; }
    const a = (c) => 1 / (1 + 1 / (2 * Math.PI * c * dt)), d = (x - this.v) / dt;
    this.d += (d - this.d) * a(1); this.v += (x - this.v) * a(this.cut + this.beta * Math.abs(this.d));
    return this.v;
  }
}

export class Hand {
  constructor(id) { this.id = id; this.fx = new Euro(); this.fy = new Euro(); this.fs = new Euro(0.9, 0.002); this.pinch = false; this.pose = null; this.poseAt = 0; this.tight = 1; this.seen = 0; this.pts = []; }

  /** pts: screen pixels. world: metres, already mirrored to match the screen. */
  update(pts, world, t) {
    const dt = Math.min(0.12, Math.max(0.008, t - this.seen)); this.seen = t; this.pts = pts; this.world = world;
    const w = world, palm = d3(w[0], w[9]), gap = d3(w[4], w[8]) / palm;
    /* the picture is steadier than the 3D guess when thumb and finger overlap, so use the smaller of the two */
    const flat = Math.hypot(pts[4][0] - pts[8][0], pts[4][1] - pts[8][1]) / Math.max(1, Math.hypot(pts[0][0] - pts[9][0], pts[0][1] - pts[9][1], pts[0][2] - pts[9][2]));
    const g = gap * 0.6 + flat * 0.4; this.tight = g;
    const fold = [8, 12, 16, 20].map((i) => d3(w[i], w[0]) / d3(w[i - 2], w[0]));
    const out = fold.map((f) => f > 1.2), curled = fold.filter((f) => f < 1.06).length;
    const fist = curled >= 3 && fold[0] < 1.1;
    this.pinch = fist ? false : this.pinch ? g < 0.44 : g < 0.27;
    const pose = this.pinch ? null : fist ? 'fist' : out.every(Boolean) && g > 0.6 ? 'palm' : null;
    if (pose !== this.pose) { this.pose = pose; this.poseAt = t; }
    this.held = t - this.poseAt;
    this.x = this.fx.next((pts[4][0] + pts[8][0]) / 2, dt); this.y = this.fy.next((pts[4][1] + pts[8][1]) / 2, dt);
    const span = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1], pts[a][2] - pts[b][2]);
    this.size = this.fs.next(Math.max(span(0, 9), span(5, 17) * 1.45), dt);
    this.cx = (pts[0][0] + pts[5][0] + pts[17][0]) / 3; this.cy = (pts[0][1] + pts[5][1] + pts[17][1]) / 3;
  }
}

/** Keeps the same hand the same from frame to frame, and forgives short drop-outs. */
export class Hands {
  constructor() { this.list = []; this.n = 0; }
  update(raw, t) {
    const free = new Set(this.list);
    for (const { pts, world } of raw) {
      let best = null, far = Infinity;
      for (const h of free) { const d = Math.hypot(h.pts[0][0] - pts[0][0], h.pts[0][1] - pts[0][1]); if (d < far) { far = d; best = h; } }
      if (!best || far > 420) { best = new Hand(++this.n); this.list.push(best); }
      free.delete(best); best.update(pts, world, t);
    }
  }
  sweep(t) { this.list = this.list.filter((h) => t - h.seen < 0.26); }
}

/* A right hand drawn from memory, for the picture on the page and for tests. Wrist at 0,0, one unit is a palm and a half. */
const OPEN = [[0, 0], [-0.22, -0.15], [-0.42, -0.36], [-0.58, -0.56], [-0.7, -0.74], [-0.2, -0.68], [-0.26, -1], [-0.29, -1.2], [-0.31, -1.38], [0, -0.72], [0, -1.08], [0, -1.32], [0, -1.52], [0.18, -0.66], [0.21, -1], [0.23, -1.22], [0.24, -1.4], [0.34, -0.55], [0.42, -0.8], [0.46, -0.96], [0.5, -1.1]];
const PINCH = { 3: [-0.5, -0.66], 4: [-0.44, -0.88], 6: [-0.4, -0.98], 7: [-0.5, -1.02], 8: [-0.46, -0.9], 12: [0.02, -1.44], 16: [0.27, -1.33], 20: [0.52, -1.04] };
const FIST = Object.fromEntries([5, 9, 13, 17].flatMap((m) => [[m + 1, [OPEN[m][0] * 1.05, OPEN[m][1] - 0.16]], [m + 2, [OPEN[m][0] * 0.9, OPEN[m][1] + 0.05]], [m + 3, [OPEN[m][0] * 0.85, OPEN[m][1] + 0.18]]]).concat([[3, [-0.3, -0.5]], [4, [-0.1, -0.5]]]));
export function draft(pinch = 0, fist = 0) {
  return OPEN.map((p, i) => { const a = PINCH[i] ?? p, b = FIST[i] ?? p; return [p[0] + (a[0] - p[0]) * pinch + (b[0] - p[0]) * fist, p[1] + (a[1] - p[1]) * pinch + (b[1] - p[1]) * fist]; });
}
export const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
