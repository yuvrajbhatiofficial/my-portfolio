/* Finds hands in each camera frame, away from the page's own thread.
   Frames come in, 21 points per hand go out. Nothing is stored and nothing is sent anywhere:
   MediaPipe would report usage metrics to Google, so that one address is answered here instead. */
const real = self.fetch.bind(self);
self.fetch = (url, init) => (String(url?.url ?? url).startsWith('https://odml.pa.googleapis.com') ? Promise.resolve(new Response(null, { status: 200 })) : real(url, init));

import { HandLandmarker, FaceDetector } from '@mediapipe/tasks-vision';
import { decompress } from 'fzstd';
import { unpack } from './unpack.js';
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';

let hands, faces, faceAt = 0, stamp = 0, files, model, engine, setup, whole = false, mending = false;

async function pull(url, on) {
  const r = await real(url); if (!r.ok) throw Error(`${url} ${r.status}`);
  const parts = []; let n = 0; const reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; on(n); }
  const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}

const trust = (sure) => ({ minHandDetectionConfidence: sure, minHandPresenceConfidence: sure, minTrackingConfidence: sure });

async function start(o) {
  const gl = new OffscreenCanvas(1, 1); if (!gl.getContext('webgl2') && !gl.getContext('webgl')) throw Error('no graphics'); /* MediaPipe reads pictures through it, so don't download anything without */
  setup = o; const got = [0, 0], tell = (i) => (n) => { got[i] = n; postMessage({ load: Math.min(1, (got[0] + got[1]) / o.bytes) }); };
  const glue = new URL(loader, self.location.href).href, ready = import(/* @vite-ignore */ glue); ready.catch(() => {});
  const [bin, task] = await Promise.all([pull(o.engine, tell(0)).then(decompress), pull(o.model, tell(1)).then((b) => unpack(decompress(b)))]);
  files = { wasmLoaderPath: glue, wasmBinaryPath: URL.createObjectURL(new Blob([bin], { type: 'application/wasm' })) }; model = task;
  /* the library uses its engine once and forgets it, so keep a hold of it for the face reader */
  await ready; engine = self.ModuleFactory;
  try { await open(); } catch { await mend(); }
}

/* The engine that ships has only the parts this page was seen to use. If a browser ever needs another part it stops at once, and the complete engine takes over. */
async function mend() {
  if (whole) throw Error('hands'); whole = true; let zip = await pull(setup.full, () => {});
  /* some servers unzip .gz files on the way out, so look before unzipping */
  if (zip[0] === 0x1f && zip[1] === 0x8b) zip = await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  files.wasmBinaryPath = URL.createObjectURL(new Blob([zip], { type: 'application/wasm' })); hands = faces = null; await open();
}

async function open() {
  const { gpu, sure, hands: count, face } = setup;
  const make = (delegate) => { self.ModuleFactory = engine; return HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', numHands: count, ...trust(sure) }); };
  let used = gpu ? 'GPU' : 'CPU';
  try { hands = await make(used); } catch (e) { if (!gpu) throw e; used = 'CPU'; hands = await make(used); }
  postMessage({ ready: used });
  /* on computers only: a face shows where the visitor sits. If it cannot load, the hands still work. */
  if (face) try { self.ModuleFactory = engine; faces = await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: face, delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.6 }); } catch { faces = null; }
}

self.onmessage = async ({ data }) => {
  if (data.start) return start(data.start).catch((e) => postMessage({ fail: String(e?.message ?? e) }));
  const { frame } = data; let out = [];
  try {
    stamp = Math.max(stamp + 1, performance.now());
    const r = hands.detectForVideo(frame, stamp);
    out = r.landmarks.map((l, i) => ({ image: l.map((p) => [p.x, p.y, p.z]), world: r.worldLandmarks[i].map((p) => [p.x, p.y, p.z]) }));
  } catch (e) { if (whole || mending) postMessage({ fail: String(e?.message ?? e) }); else { mending = true; frame.close(); return mend().catch((x) => postMessage({ fail: String(x?.message ?? x), over: true })).finally(() => { mending = false; postMessage({ hands: [] }); }); } }
  postMessage({ hands: out });
  if (faces && !out.length && performance.now() - faceAt > 900) {
    faceAt = performance.now(); try { const b = faces.detect(frame).detections.map((d) => d.boundingBox).sort((p, q) => q.width - p.width)[0]; postMessage({ face: b ? [b.originX / frame.width, b.originY / frame.height, b.width / frame.width, b.height / frame.height] : null }); } catch { faces = null; }
  }
  frame.close();
};
