/* Rebuilds the hand models from their packed form (see tools/hands).
   Most weights were stored as small whole numbers with one step size per channel. Multiplying them back gives the
   original file layout, byte for byte in everything but the last digits of those weights. */
const half = (v) => {
  const s = v < 0 ? 0x8000 : 0; let a = Math.abs(v); if (a < 2 ** -14) return s | Math.round(a * 2 ** 24);
  let e = Math.floor(Math.log2(a)); if (a >= 2 ** (e + 1)) e++; if (a < 2 ** e) e--;
  return s | (((e + 15) << 10) + Math.round((a / 2 ** e - 1) * 1024));
};
export function unpack(raw) {
  const v = new DataView(raw.buffer, raw.byteOffset, raw.length), u = (i) => v.getUint32(i * 4, true);
  const size = u(0), count = u(1), steps = 8 + count * 16; let chan = 0, n = 0;
  for (let t = 0; t < count; t++) { chan += u(3 + t * 4); n += u(3 + t * 4) * u(4 + t * 4); }
  let step = steps, sym = steps + chan * 4, big = sym + n; const wide = u(5 + (count - 1) * 4) >>> 1; let keep = big + wide * 2;
  const out = new Uint8Array(size), o = new DataView(out.buffer); let done = 0;
  for (let t = 0; t < count; t++) {
    const at = u(2 + t * 4), C = u(3 + t * 4), per = u(4 + t * 4), last = u(5 + t * 4) & 1;
    out.set(raw.subarray(keep, keep + at - done), done); keep += at - done; done = at + C * per * 2;
    for (let c = 0; c < C; c++) {
      const st = v.getFloat32(step, true), seen = new Int32Array(255).fill(-1); step += 4;
      for (let i = 0; i < per; i++) {
        let q = v.getInt8(sym++), h; if (q === -128) { h = half(v.getInt16(big, true) * st); big += 2; } else { h = seen[q + 127]; if (h < 0) h = seen[q + 127] = half(q * st); }
        o.setUint16(at + 2 * (last ? i * C + c : c * per + i), h, true);
      }
    }
  }
  out.set(raw.subarray(keep), done); return out;
}
