/* Finds hands in each camera frame, away from the page's own thread.
   Frames come in, 21 points per hand go out. Nothing is stored and nothing is sent anywhere:
   MediaPipe would report usage metrics to Google, so that one address is answered here instead. */
const real = self.fetch.bind(self);
self.fetch = (url, init) => (String(url?.url ?? url).startsWith('https://odml.pa.googleapis.com') ? Promise.resolve(new Response(null, { status: 200 })) : real(url, init));

import { HandLandmarker, FaceDetector } from '@mediapipe/tasks-vision';
import loader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';

let hands, faces, faceAt = 0, stamp = 0;

async function pull(url, on) {
  const r = await real(url); if (!r.ok) throw Error(`${url} ${r.status}`);
  const parts = []; let n = 0; const reader = r.body.getReader();
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; on(n); }
  return new Blob(parts);
}

const trust = (sure) => ({ minHandDetectionConfidence: sure, minHandPresenceConfidence: sure, minTrackingConfidence: sure });

async function start({ wasm, model, bytes, gpu, sure, hands: count, face }) {
  const got = [0, 0], tell = (i) => (n) => { got[i] = n; postMessage({ load: Math.min(1, (got[0] + got[1]) / bytes) }); };
  let [zip, task] = await Promise.all([pull(wasm, tell(0)), pull(model, tell(1))]);
  /* some servers unzip .gz files on the way out, so look before unzipping */
  const [a, b] = new Uint8Array(await zip.slice(0, 2).arrayBuffer());
  const bin = a === 0x1f && b === 0x8b ? await new Response(zip.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await zip.arrayBuffer();
  const files = { wasmLoaderPath: new URL(loader, self.location.href).href, wasmBinaryPath: URL.createObjectURL(new Blob([bin], { type: 'application/wasm' })) };
  /* the library uses its engine once and forgets it, so keep a hold of it for the face reader */
  await import(/* @vite-ignore */ files.wasmLoaderPath); const engine = self.ModuleFactory;
  const modelAssetBuffer = new Uint8Array(await task.arrayBuffer());
  const make = (delegate) => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate }, runningMode: 'VIDEO', numHands: count, ...trust(sure) });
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
  } catch (e) { postMessage({ fail: String(e?.message ?? e) }); }
  postMessage({ hands: out });
  if (faces && !out.length && performance.now() - faceAt > 900) {
    faceAt = performance.now(); try { const b = faces.detect(frame).detections.map((d) => d.boundingBox).sort((p, q) => q.width - p.width)[0]; postMessage({ face: b ? [b.originX / frame.width, b.originY / frame.height, b.width / frame.width, b.height / frame.height] : null }); } catch { faces = null; }
  }
  frame.close();
};
