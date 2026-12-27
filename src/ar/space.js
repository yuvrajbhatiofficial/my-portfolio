/* Just enough 3D maths to hang page elements in a room. Quaternions are [x, y, z, w]; y is up; the camera looks along -z.
   Distances are measured in screens: something 1 away is drawn at its natural size. */
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (dt, k) => 1 - Math.exp(-dt * k);
export const mul = ([a, b, c, d], [x, y, z, w]) => [d * x + a * w + b * z - c * y, d * y - a * z + b * w + c * x, d * z + a * y - b * x + c * w, d * w - a * x - b * y - c * z];
export const conj = ([x, y, z, w]) => [-x, -y, -z, w];
export const spin = ([x, y, z, w], [a, b, c]) => { const i = 2 * (y * c - z * b), j = 2 * (z * a - x * c), k = 2 * (x * b - y * a); return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i]; };
export const about = (axis, r) => { const q = [0, 0, 0, Math.cos(r / 2)]; q[axis] = Math.sin(r / 2); return q; };
export const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1, q = a.map((v, i) => v + (b[i] * s - v) * t), n = Math.hypot(...q); return q.map((v) => v / n); };
export const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));

/* which way the phone is pointing */
export function eyeOf({ alpha, beta, gamma }, screenAngle) { const r = Math.PI / 180; return mul(mul(mul(mul(about(1, alpha * r), about(0, beta * r)), about(2, -gamma * r)), about(0, -Math.PI / 2)), about(2, -screenAngle * r)); }
/* the same direction, with the horizon level */
export function level(q) { const [x, y, z] = spin(q, [0, 0, -1]); return mul(about(1, Math.atan2(-x, -z)), about(0, Math.asin(clamp(y, -1, 1)))); }

/* CSS matrix for an element w by h, at p in the room, turned by q, seen by a camera turned by cam */
export function matrix(p, q, cam, W, H, f, w, h, k) {
  const c = spin(conj(cam), p), [x, y, z, s] = mul(conj(cam), q), n = (v) => +v.toFixed(5);
  const r = [1 - 2 * (y * y + z * z), -2 * (x * y + z * s), 2 * (x * z - y * s), -2 * (x * y - z * s), 1 - 2 * (x * x + z * z), -2 * (y * z + x * s), 2 * (x * z + y * s), -2 * (y * z - x * s), 1 - 2 * (x * x + y * y)].map((v) => n(v * k));
  return `translate(${W / 2}px,${H / 2}px) perspective(${f}px) matrix3d(${r[0]},${r[1]},${r[2]},0,${r[3]},${r[4]},${r[5]},0,${r[6]},${r[7]},${r[8]},0,${n(c[0] * f)},${n(-c[1] * f)},${n(f + c[2] * f)},1) translate(${-w / 2}px,${-h / 2}px)`;
}
