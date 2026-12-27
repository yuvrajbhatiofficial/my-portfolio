/* The AR room: camera behind, 3D on top, and hands, fingers or a mouse to move things with. */
import { World, turnOf, eyeOf, Quaternion, Euler, Vector3 } from './world.js';
import { Hands, BONES } from './gesture.js';

const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const BYTES = 11_632_774; /* both tracking files together, for the progress number */

export const askCamera = (facing) => navigator.mediaDevices?.getUserMedia
  ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } })
  : Promise.reject(Object.assign(Error('no camera'), { name: 'NotFoundError' }));

export function openRoom({ stream, motion, facing, apps, me, onClose }) {
  const box = el(`<dialog class="room" autofocus tabindex="-1" aria-label="Augmented reality room">
    <video playsinline muted autoplay></video><canvas class="three"></canvas><canvas class="ink" aria-hidden="true"></canvas>
    <div class="top"><button type="button" class="glass" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><button type="button" class="glass" data-flip aria-label="Switch camera" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 0 1 14-4.5L20 8M20 4v4h-4M20 13a8 8 0 0 1-14 4.5L4 16M4 20v-4h4"/></svg></button></div>
    <div class="foot"><div class="card glass" hidden><img alt="" width="44" height="44"><b></b><a class="btn solid" target="_blank" rel="noopener">Get now</a></div><p class="say glass" role="status"></p></div>
  </dialog>`);
  document.body.append(box); box.showModal();
  const $ = (s) => box.querySelector(s), video = $('video'), ink = $('.ink'), pen = ink.getContext('2d'), say = $('.say'), card = $('.card');
  const frost = document.querySelector('.frost'); if (frost) box.append(frost);
  const small = document.createElement('canvas'), brush = small.getContext('2d'); small.width = 512; small.height = 288;
  const dim = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); dim.canvas.width = dim.canvas.height = 8;
  { const g = brush.createRadialGradient(256, 120, 20, 256, 140, 330); g.addColorStop(0, '#8a8a8a'); g.addColorStop(0.55, '#2b2b2b'); g.addColorStop(1, '#050505'); brush.fillStyle = g; brush.fillRect(0, 0, 512, 288); }

  const world = new World($('.three'), { apps, me, room: small }), hands = new Hands();
  let live = true, W = 0, H = 0, cam = null, mirror = false, tracking = false, busy = false, shot = -1, worker = null, last = performance.now(), lightAt = 0, eye = null, base = null, turning = false, seenHand = 0;

  /* ---- what to try next, one line at a time */
  const steps = (byHand) => byHand ? [['hand', 'Show me your hand'], ['grab', 'Pinch an app to pick it up'], ['throw', 'Now flick it away'], ['open', 'Quick pinch an app to open it'], ['gather', 'Open your palm and hold it still'], ['burst', 'Make a fist, then open it'], ['score', 'Grab the ball and shoot'], facing === 'environment' ? ['fold', 'Quick pinch the phone to unfold it'] : ['unfold', 'Pinch the phone with both hands and pull']]
    : [['grab', touch ? 'Drag an app' : 'Drag an app with your mouse'], ['throw', 'Now flick it away'], ['open', touch ? 'Tap an app to open it' : 'Click an app to open it'], ['burst', 'Press and hold an empty spot, then let go'], ['score', 'Throw the ball up at the hoop'], ['fold', `${touch ? 'Tap' : 'Click'} the phone to unfold it`]];
  let plan = steps(false), did = new Set(), note = null, noteTo = 0;
  const tell = () => { const t = note && performance.now() < noteTo ? note : (plan.find(([k]) => !did.has(k))?.[1] ?? 'That is everything. Keep playing.'); if (say.textContent !== t) { say.textContent = t; say.animate?.([{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], { duration: 350, easing: 'cubic-bezier(.22,1,.36,1)' }); } };
  const flash = (t, s = 2.6) => { note = t; noteTo = performance.now() + s * 1000; tell(); };
  world.on = (what, b) => {
    did.add(what); if (what === 'score') flash(world.score === 1 ? 'In!' : `${world.score} in`, 1.6);
    if (what === 'fold' || what === 'unfold') { did.add('fold'); did.add('unfold'); }
    if (what === 'open') { card.querySelector('img').src = b.app.icon; card.querySelector('b').textContent = b.app.name; card.querySelector('a').href = b.app.href; card.hidden = false; }
    if (what === 'close') card.hidden = true;
    if (what === 'grab' || what === 'score') navigator.vibrate?.(what === 'grab' ? 8 : [10, 40, 14]);
    tell();
  };

  /* ---- size */
  function fit() { W = box.clientWidth; H = box.clientHeight; const d = Math.min(devicePixelRatio || 1, touch ? 1.75 : 2); world.resize(W, H, d); ink.width = W * d; ink.height = H * d; pen.setTransform(d, 0, 0, d, 0, 0); aim(); }
  function aim() { const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh); world.glass.uniforms.fit.value.set(cam ? W / (vw * k) : 1, cam ? H / (vh * k) : 1); world.glass.uniforms.flip.value = mirror ? -1 : 1; }
  const watch = new ResizeObserver(fit); watch.observe(box); fit();

  /* ---- camera */
  const WHY = { NotAllowedError: 'Camera is off. Your fingers work too.', NotFoundError: 'No camera here. Your fingers work too.', NotReadableError: 'Another app has the camera. Your fingers work too.' };
  const mouse = (t) => (touch ? t : t.replace('Your fingers work', 'Your mouse works'));
  async function useCamera(ask) {
    try {
      const s = await ask; if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
      const was = cam; cam = s; was?.getTracks().forEach((t) => t.stop());
      const set = s.getVideoTracks()[0].getSettings?.() ?? {}; mirror = set.facingMode ? set.facingMode !== 'environment' : !(touch && facing === 'environment'); box.classList.toggle('mirror', mirror);
      video.srcObject = s; video.onloadedmetadata = video.onresize = aim; await video.play().catch(() => {}); aim(); box.classList.add('seeing');
      $('[data-flip]').hidden = !touch; if (!worker) startHands();
    } catch (e) { if (live) flash(mouse(WHY[e.name] ?? 'The camera did not start. Your fingers work too.'), 4.5); }
  }
  $('[data-flip]').onclick = async () => { const next = facing === 'environment' ? 'user' : 'environment'; cam?.getTracks().forEach((t) => t.stop()); facing = next; hands.list = []; if (tracking) plan = steps(true); await useCamera(askCamera(next)); };

  /* ---- hands */
  function startHands() {
    /* iPhone and iPad turn the graphics version into minutes of shader work, so they use the processor */
    const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    worker = new Worker(new URL('./hands.worker.js', import.meta.url), { type: 'module' });
    const lost = () => { if (!live) return; tracking = false; worker?.terminate(); worker = null; flash(mouse('Hand tracking did not load. Your fingers work too.'), 5); };
    worker.onerror = lost;
    worker.onmessage = ({ data }) => {
      if (!live) return;
      if (data.load !== undefined && !tracking) { const t = `Learning to see hands, ${Math.round(data.load * 100)}%`; note = t; noteTo = performance.now() + 60000; say.textContent = t; }
      if (data.ready) { tracking = true; note = null; plan = steps(true); did.delete('hand'); tell(); box.dataset.tracking = data.ready; }
      if (data.fail && !tracking) lost();
      if (data.hands) { busy = false; read(data.hands); }
    };
    worker.postMessage({ start: { wasm: new URL(`${import.meta.env.BASE_URL}ar/hands.wasm.gz`, document.baseURI).href, model: new URL(`${import.meta.env.BASE_URL}ar/hands.task`, document.baseURI).href, bytes: BYTES, gpu: !apple } });
  }
  function read(list) {
    const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh), m = mirror ? -1 : 1, now = performance.now() / 1000;
    hands.update(list.map(({ image, world: w }) => ({ pts: image.map(([x, y, z]) => [W / 2 + (x - 0.5) * vw * k * m, H / 2 + (y - 0.5) * vh * k, z * vw * k]), world: w.map(([x, y, z]) => [x * m, y, z]) })), now);
    if (list.length && !did.has('hand')) { did.add('hand'); tell(); }
  }
  function look() {
    if (!cam || video.readyState < 2 || video.currentTime === shot) return;
    if (busy && tracking) return; shot = video.currentTime;
    const h = Math.round(512 * video.videoHeight / video.videoWidth); if (small.height !== h) { small.height = h; world.room.dispose(); }
    brush.drawImage(video, 0, 0, 512, h); world.room.needsUpdate = true;
    if (tracking) { busy = true; createImageBitmap(small).then((f) => worker?.postMessage({ frame: f }, [f]), () => { busy = false; }); }
    const now = performance.now(); if (now - lightAt > 500) { lightAt = now; dim.drawImage(small, 0, 0, 8, 8); const p = dim.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < 256; i += 4) s += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; bright = 0.45 + s / 64 / 255 * 1.25; }
  }
  let bright = 1;

  /* ---- grips: pinches and pointers both become one of these */
  const grips = new Map();
  const press = (id, x, y, size, turn, slack) => {
    const g = { id, x, y, size, turn, x0: x, y0: y, t0: performance.now(), far: 0, body: null }; grips.set(id, g);
    for (const o of grips.values()) if (o !== g && o.body?.hold?.length === 1) { const s = world.seen(o.body); if (Math.hypot(s.x - x, s.y - y) < s.r * 2.1 + slack) { g.body = o.body; o.far = 99; world.second(o.body, g); return g; } }
    const b = world.pick(x, y, slack); if (b) { g.body = b; g.was = { mode: b.mode, home: b.home.clone(), placed: b.placed }; world.grab(b, g); did.add('grab'); tell(); }
    return g;
  };
  const drag = (g, x, y) => { g.x = x; g.y = y; g.far = Math.max(g.far, Math.hypot(x - g.x0, y - g.y0)); };
  let letGo = -9;
  const lift = (id, room) => {
    const g = grips.get(id); if (!g) return; letGo = performance.now() / 1000; grips.delete(id); const b = g.body, quick = performance.now() - g.t0 < 380 && g.far < room;
    if (b) { world.release(b, id); if (quick && !b.hold) { b.mode = 'home'; b.home.copy(g.was.home); b.placed = g.was.placed; world.playing = false; world.tap(b); } }
  };

  const ptr = world.at.bind(world); let palmPtr = null;
  const surface = ink;
  surface.addEventListener('pointerdown', (e) => { surface.setPointerCapture(e.pointerId); const g = press(`p${e.pointerId}`, e.clientX, e.clientY, 100, undefined, e.pointerType === 'mouse' ? 6 : 26); if (!g.body && grips.size === 1) palmPtr = { id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY }; });
  surface.addEventListener('pointermove', (e) => { const g = grips.get(`p${e.pointerId}`); if (g) drag(g, e.clientX, e.clientY); if (palmPtr?.id === e.pointerId) { palmPtr.x = e.clientX; palmPtr.y = e.clientY; } hoverAt = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; });
  const up = (e) => { lift(`p${e.pointerId}`, 9); if (palmPtr?.id === e.pointerId) { palmPtr = null; if (world.gather) world.burst(); } };
  surface.addEventListener('pointerup', up); surface.addEventListener('pointercancel', up);
  let hoverAt = null;
  box.addEventListener('wheel', (e) => { e.preventDefault(); for (const g of grips.values()) g.size = Math.min(320, Math.max(40, g.size * (1 + e.deltaY * 0.0012))); }, { passive: false });
  box.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  let idle = 0;
  function feel(dt) {
    const now = performance.now() / 1000; hands.sweep(now); let palm = null, fist = null;
    for (const h of hands.list) {
      const id = `h${h.id}`, g = grips.get(id);
      if (h.pinch && !g && !world.gather) press(id, h.x, h.y, h.size, turnOf(h.world), 46); else if (h.pinch && g) { drag(g, h.x, h.y); g.size = h.size; g.turn = turnOf(h.world, g.turn); } else if (!h.pinch && g) lift(id, 34);
      if (!grips.has(id)) { /* an open hand right after a throw is just a follow-through, so a palm has to rest first */ const move = Math.hypot(h.cx - (h.lx ?? h.cx), h.cy - (h.ly ?? h.cy)) / dt; h.lx = h.cx; h.ly = h.cy; h.pace = (h.pace ?? 0) * 0.85 + move * 0.15; if (h.pose === 'palm' && (world.gather || (h.held > 0.55 && h.pace < h.size * 2.2 && now - letGo > 1.5 && !world.playing))) palm = h; if (h.pose === 'fist' && h.held > 0.08) fist = h; }
    }
    for (const id of [...grips.keys()]) if (id[0] === 'h' && !hands.list.some((h) => `h${h.id}` === id)) lift(id, 0);
    const busyHand = [...grips.values()].some((g) => g.body);
    if (palmPtr && performance.now() - palmPtr.t > 320) { const s = Math.min(1, (performance.now() - palmPtr.t - 320) / 1300); world.call(ptr(palmPtr.x, palmPtr.y, 2.9)); world.squeeze = s; }
    else if (palm && !busyHand) { if (world.squeeze > 0.5) { world.burst(); palm.pose = null; palm.poseAt = now; } else { world.call(ptr(palm.cx, palm.cy - palm.size * 0.75, 2.7)); world.squeeze *= 1 - Math.min(1, dt * 6); } idle = 0; }
    else if (fist && world.gather) { world.call(ptr(fist.cx, fist.cy - fist.size * 0.3, 2.7)); world.squeeze = Math.min(1, world.squeeze + dt * 2.6); idle = 0; }
    else if (world.gather && !palmPtr && (idle += dt) > 0.3) { idle = 0; world.burst(); }
    const spots = hands.list.filter((h) => !grips.has(`h${h.id}`) && !h.pose).map((h) => [h.x, h.y, 46]); if (hoverAt && !grips.size) spots.push([...hoverAt, 6]);
    const near = new Set(spots.map(([x, y, s]) => world.pick(x, y, s)).filter(Boolean)); for (const b of world.bodies) b.hot += ((near.has(b) || b.hold ? 1 : 0) - b.hot) * Math.min(1, dt * 12);
  }

  /* thin white lines over each hand, with a ring that closes as the fingers do */
  function draw() {
    pen.clearRect(0, 0, W, H); pen.lineCap = pen.lineJoin = 'round';
    for (const h of hands.list) {
      const p = h.pts, r = Math.max(7, h.size * 0.05), on = h.pinch; pen.shadowColor = 'rgba(0,0,0,.45)'; pen.shadowBlur = 5;
      pen.strokeStyle = 'rgba(255,255,255,.42)'; pen.lineWidth = Math.max(1.2, r * 0.2); pen.beginPath(); for (const b of BONES) b.forEach((i, n) => (n ? pen.lineTo(p[i][0], p[i][1]) : pen.moveTo(p[i][0], p[i][1]))); pen.stroke();
      pen.fillStyle = '#fff'; for (const i of [4, 8, 12, 16, 20]) { pen.beginPath(); pen.arc(p[i][0], p[i][1], r * 0.42, 0, 7); pen.fill(); }
      if (h.pose !== 'fist') { const open = Math.min(1, Math.max(0, (h.tight - 0.22) / 0.6)); pen.lineWidth = on ? 3 : 1.5; pen.strokeStyle = '#fff'; pen.fillStyle = `rgba(255,255,255,${on ? 0.5 : 0.1})`; pen.beginPath(); pen.arc(h.x, h.y, r * (on ? 0.95 : 1.3 + open * 2.4), 0, 7); pen.fill(); if (open < 0.98 || on) pen.stroke(); }
      pen.shadowBlur = 0;
    }
  }

  /* ---- looking around with the phone */
  const onTurn = (e) => { if (e.alpha === null || e.beta === null) return; eye = eyeOf(e, screen.orientation?.angle ?? window.orientation ?? 0, eye ?? new Quaternion()); };
  if (touch) Promise.resolve(motion).then((ok) => { if (live && ok !== 'denied') addEventListener('deviceorientation', onTurn); }, () => {});
  const ahead = new Vector3(), facingOf = (q) => { ahead.set(0, 0, -1).applyQuaternion(q); return new Quaternion().setFromEuler(new Euler(Math.asin(Math.max(-1, Math.min(1, ahead.y))), Math.atan2(-ahead.x, -ahead.z), 0, 'YXZ')); };
  function steer(dt) {
    if (!eye || facing !== 'environment') { world.cam.quaternion.identity(); return; }
    const f = facingOf(eye); base ??= f; const off = base.angleTo(f); if (off > 0.6) turning = true; if (off < 0.12) turning = false; if (turning) base.slerp(f, Math.min(1, dt * 2.4));
    world.cam.quaternion.slerp(base.clone().invert().multiply(eye), Math.min(1, dt * 24));
  }

  function tick(now) {
    if (!live) return; requestAnimationFrame(tick); const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    world.light += (bright - world.light) * Math.min(1, dt * 2); look(); steer(dt); world.cam.updateMatrixWorld(); feel(dt); world.step(dt, calm); draw(); if (note && now > noteTo) { note = null; tell(); }
  }

  const away = () => { if (document.hidden) close(); };
  function close() {
    if (!live) return; live = false; cam?.getTracks().forEach((t) => t.stop()); video.srcObject = null; worker?.terminate(); watch.disconnect(); removeEventListener('deviceorientation', onTurn); document.removeEventListener('visibilitychange', away);
    if (frost) document.body.append(frost); world.end(); if (box.open) box.close(); box.remove(); onClose?.();
  }
  $('[data-x]').onclick = close; box.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); document.addEventListener('visibilitychange', away);
  tell(); requestAnimationFrame(tick); if (stream) useCamera(stream);
  if (import.meta.env.DEV) window.__room = { world, hands, read, grips, close, did, fake: () => { tracking = true; plan = steps(true); tell(); } };
  return { close };
}
