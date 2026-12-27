/* Makes the three files in public/ar that hand tracking downloads, from MediaPipe's own files.
     node tools/hands/pack.mjs path/to/hand_landmarker.task
   engine.zst  MediaPipe's engine with every function that hand and face tracking never reach replaced by a stop sign.
               used.json lists the functions that ran in Chrome and in Safari's engine, on the processor and on graphics.
               If a visitor's browser ever reaches a stop sign, hands.worker.js loads engine-full.gz instead.
   hands.zst   the two hand models, with rounded weights (src/ar/unpack.js puts them back together)
   Changing the version of @mediapipe/tasks-vision means used.json has to be measured again. */
import fs from 'node:fs'; import z from 'node:zlib'; import { unpack } from '../../src/ar/unpack.js';
const here = new URL('.', import.meta.url), to = new URL('../../public/ar/', here), STEP = 0.03, FINE = 0.015;
const zst = (b) => z.zstdCompressSync(b, { params: { [z.constants.ZSTD_c_compressionLevel]: 22, [z.constants.ZSTD_c_windowLog]: 23, [z.constants.ZSTD_c_contentSizeFlag]: 1 } });
const leb = (n) => { const o = []; do { let x = n % 128; n = Math.floor(n / 128); if (n) x |= 128; o.push(x); } while (n); return o; };
const reader = (b, p) => ({ p, u() { let r = 0, s = 0, x; do { x = b[this.p++]; r += (x & 127) * 2 ** s; s += 7; } while (x & 128); return r; } });

/* engine */
const full = fs.readFileSync(new URL('../../node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.wasm', here)), used = new Set(JSON.parse(fs.readFileSync(new URL('used.json', here))));
{
  const out = [full.subarray(0, 8)], r = reader(full, 8);
  while (r.p < full.length) {
    const id = full[r.p++], n = r.u(), end = r.p + n; if (id !== 10) { out.push(Buffer.from([id, ...leb(n)]), full.subarray(r.p, end)); r.p = end; continue; }
    const count = r.u(), parts = [Buffer.from(leb(count))]; for (let i = 0; i < count; i++) { const l = r.u(); parts.push(...(used.has(i) ? [Buffer.from(leb(l)), full.subarray(r.p, r.p + l)] : [Buffer.from([3, 0, 0, 0x0b])])); r.p += l; }
    const body = Buffer.concat(parts); out.push(Buffer.from([10, ...leb(body.length)]), body);
  }
  const slim = Buffer.concat(out); if (!WebAssembly.validate(slim)) throw Error('engine'); fs.writeFileSync(new URL('engine.zst', to), zst(slim)); fs.writeFileSync(new URL('engine-full.gz', to), z.gzipSync(full, { level: 9 }));
}

/* models */
const f16 = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * (1 + m / 1024) * 2 ** (e - 15) : s * m * 2 ** -24; };
function weights(b, base) {
  const d = new DataView(b.buffer, b.byteOffset + base), i = (p) => p + d.getUint32(p, true), f = (t, k) => { const v = t - d.getInt32(t, true), o = 4 + 2 * k < d.getUint16(v, true) ? d.getUint16(v + 4 + 2 * k, true) : 0; return o ? t + o : 0; };
  const vec = (p) => { p = i(p); return { n: d.getUint32(p, true), at: p + 4 }; }, tabs = (p) => { const v = vec(p); return Array.from({ length: v.n }, (_, k) => i(v.at + 4 * k)); }, ints = (p) => { const v = vec(p); return Array.from({ length: v.n }, (_, k) => d.getInt32(v.at + 4 * k, true)); };
  const m = i(0), bufs = tabs(f(m, 4)).map((t) => (f(t, 0) ? vec(f(t, 0)) : { n: 0 })), sg = tabs(f(m, 2))[0], codes = tabs(f(m, 1)).map((t) => Math.max(f(t, 0) ? d.getInt8(f(t, 0)) : 0, f(t, 3) ? d.getInt32(f(t, 3), true) : 0));
  const wide = new Map(), deep = new Set(); for (const o of tabs(f(sg, 3))) { const c = codes[f(o, 0) ? d.getUint32(f(o, 0), true) : 0], a = ints(f(o, 1)); if (c === 6) wide.set(a[0], ints(f(o, 2))[0]); if (c === 4) deep.add(a[1]); }
  return tabs(f(sg, 0)).flatMap((t, k) => { const type = f(t, 1) ? d.getInt8(f(t, 1)) : 0, v = bufs[f(t, 2) ? d.getUint32(f(t, 2), true) : 0]; if (type !== 1 || v.n < 1024) return []; const s = ints(f(t, 0)); if (s.length < 2) return []; const dw = deep.has(wide.get(k)), C = dw ? s.at(-1) : s[0]; return [{ at: base + v.at, C, per: v.n / 2 / C, dw }]; });
}
{
  const src = fs.readFileSync(process.argv[2]), starts = []; for (let p = src.indexOf('TFL3'); p > 0; p = src.indexOf('TFL3', p + 1)) starts.push(p - 4);
  const T = starts.flatMap((p) => weights(src, p)).sort((a, b) => a.at - b.at), head = [src.length, T.length], steps = [], sym = [], big = [], keep = []; let done = 0;
  for (const { at, C, per, dw } of T) {
    keep.push(src.subarray(done, at)); done = at + C * per * 2;
    for (let c = 0; c < C; c++) { const w = Array.from({ length: per }, (_, i) => f16(src.readUInt16LE(at + 2 * (dw ? i * C + c : c * per + i)))), st = Math.fround((dw ? FINE : STEP) * Math.sqrt(w.reduce((a, x) => a + x * x, 0) / per)); steps.push(st); for (const x of w) { const q = st ? Math.round(x / st) : 0; if (Math.abs(q) > 127) { sym.push(-128); big.push(q); } else sym.push(q); } }
    head.push(at, C, per, dw ? 1 : 0);
  }
  keep.push(src.subarray(done)); head[head.length - 1] |= big.length * 2;
  const raw = Buffer.concat([Buffer.from(new Uint32Array(head).buffer), Buffer.from(new Float32Array(steps).buffer), Buffer.from(new Int8Array(sym).buffer), Buffer.from(new Int16Array(big).buffer), ...keep]);
  const back = Buffer.from(unpack(new Uint8Array(raw)));
  /* the models travel in a zip, so its checksums have to match the rounded weights */
  const sums = [], end = back.lastIndexOf('PK\x05\x06', back.length, 'latin1'); let p = end - back.readUInt32LE(end + 12); while (p < end) {
    const n = back.readUInt32LE(p + 20), name = back.readUInt16LE(p + 28); let l = back.readUInt32LE(p + 42); while (back.readUInt32LE(l) !== 0x04034b50) l++;
    const at = l + 30 + back.readUInt16LE(l + 26) + back.readUInt16LE(l + 28), v = z.crc32(back.subarray(at, at + n)); sums.push([l + 14, v], [p + 16, v]); p += 46 + name + back.readUInt16LE(p + 30) + back.readUInt16LE(p + 32);
  }
  const fixed = Buffer.from(src); for (const [o, v] of sums) fixed.writeUInt32LE(v >>> 0, o); keep.length = 0; done = 0; for (const { at, C, per } of T) { keep.push(fixed.subarray(done, at)); done = at + C * per * 2; } keep.push(fixed.subarray(done));
  const last = Buffer.concat([raw.subarray(0, raw.length - keep.reduce((a, b) => a + b.length, 0)), ...keep]); fs.writeFileSync(new URL('hands.zst', to), zst(last)); if (process.argv[3]) fs.writeFileSync(process.argv[3], unpack(new Uint8Array(last)));
  console.log('weights rounded', sym.length, 'of', src.length / 2 | 0, 'wide', big.length);
}
for (const f of ['engine.zst', 'hands.zst', 'engine-full.gz']) console.log(f, fs.statSync(new URL(f, to)).size);
