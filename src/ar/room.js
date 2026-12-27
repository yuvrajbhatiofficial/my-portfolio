/* The AR room. The camera is behind, glass windows hang in front of it, and hands, fingers or a mouse all work them the same way:
   point, pinch to choose, pinch and hold to move. Nothing drifts, bounces or flies. Things stay where they are put. */
import './room.css';
import { Hands, draft, BONES } from './gesture.js';
import { build, keyboard, ICON } from './windows.js';
import { clamp, soft, spin, conj, mul, slerp, angle, about, eyeOf, level, matrix } from './space.js';
import { sender } from '../lib/extras.js';

const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const BYTES = 11_632_774; /* both tracking files together, for the progress number */
const ME = [0, 0, 0, 1];

const askCamera = (facing) => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });

export function openRoom({ stream, motion, facing, content, onClose }) {
  const box = el(`<dialog class="room" autofocus tabindex="-1" aria-label="Augmented reality room">
    <video playsinline muted autoplay></video><canvas class="three" aria-hidden="true"></canvas><canvas class="over" aria-hidden="true"></canvas><div class="dots" aria-hidden="true"></div>
    <div class="top"><button type="button" class="round" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><p class="say" role="status" hidden></p><button type="button" class="round" data-flip aria-label="Switch camera"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11a8 8 0 0 1 14-4.5L20 8M20 4v4h-4M20 13a8 8 0 0 1-14 4.5L4 16M4 20v-4h4"/></svg></button></div>
  </dialog>`);
  document.body.append(box); box.showModal(); box.focus();
  const $ = (s) => box.querySelector(s), video = $('video'), over = $('.over'), pen = over.getContext('2d'), dots = $('.dots'), say = $('.say'), flip = $('[data-flip]'); flip.style.visibility = 'hidden';
  const frost = document.querySelector('.frost'); if (frost) box.append(frost);
  const small = document.createElement('canvas'), brush = small.getContext('2d'); small.width = 512; small.height = 288; { const g = brush.createLinearGradient(0, 0, 512, 288); g.addColorStop(0, '#d0d0d0'); g.addColorStop(0.5, '#6a6a6a'); g.addColorStop(1, '#a8a8a8'); brush.fillStyle = g; brush.fillRect(0, 0, 512, 288); }
  const dim = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); dim.canvas.width = dim.canvas.height = 8;
  const mask = document.createElement('canvas'), cut = mask.getContext('2d');

  let live = true, W = 0, H = 0, f = 800, fov = 0.8, cam = null, mirror = false, tracking = false, warm = false, busy = false, shot = -1, worker = null, last = performance.now(), lightAt = 0, bright = 0.5, room = 0.5, eye = null, base = null, turning = false, view = ME, play = null, playing = false, wanted = null, layer = 20;
  const hands = new Hands(), back = () => facing === 'environment' && !mirror;

  /* ---- windows */
  const wins = {};
  function hang(name, node, { bar = true } = {}) {
    const n = el('<div class="win" hidden></div>'); n.append(node); if (bar) n.append(el(`<div class="bar"><button type="button" data-hit data-shut aria-label="Close window"></button><i></i></div>`)); n.dataset.win = name; box.insertBefore(n, over);
    return (wins[name] = { name, n, node, p: [0, 0, -1.25], to: [0, 0, -1], k: 1, kTo: 1, zoom: 1, show: 0, on: false, placed: false, w: 0, h: 0, z: ++layer });
  }
  const views = build(content), nav = hang('nav', el(`<nav class="glas dock" aria-label="AR windows">${[['platoria', 'Platoria'], ['apps', 'Apps'], ['work', 'Work'], ['about', 'About'], ['play', 'Play'], ['contact', 'Contact']].map(([k, t]) => `<button type="button" data-hit data-open="${k}">${k === 'about' ? `<img src="${content.me}" alt="">` : ICON[k]}<span>${t}</span></button>`).join('')}</nav>`), { bar: false });
  for (const k in views) hang(k, views[k]);
  const keys = hang('keys', keyboard(next)); let current = null;
  const show = (w, on = true) => { if (on && !w.on) { w.n.hidden = false; w.w = w.n.offsetWidth; w.h = w.n.offsetHeight; w.fresh = !w.n.offsetParent || w.show < 0.02; } w.on = on; if (on) w.z = ++layer; w.n.inert = !on; };
  const isKeys = () => keys.on;

  function open(name) {
    if (name !== 'contact') type(null);
    if (current && current !== wins[name]) { show(current, false); }
    const was = current; current = wins[name] ?? null; playing = name === 'play'; if (playing) startPlay();
    if (current) { if (was?.placed && !current.placed) { current.to = [...was.to]; current.placed = true; } show(current); }
    nav.n.querySelectorAll('[data-open]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.open === name)); box.classList.toggle('playing', playing); layout();
  }
  function shut(w) { if (w === keys) { type(null); return; } if (w === current) { type(null); current = null; nav.n.querySelectorAll('[aria-pressed=true]').forEach((b) => b.setAttribute('aria-pressed', false)); } show(w, false); layout(); }

  /* Where things rest when nobody has moved them. */
  const spot = (x, y, d = 1) => [(x - W / 2) / f * d, -(y - H / 2) / f * d, -d];
  function layout() {
    if (nav.on !== (started && !keys.on)) show(nav, !nav.on);
    for (const w of Object.values(wins)) if (w.on) { w.w = w.n.offsetWidth; w.h = w.n.offsetHeight; }
    const big = clamp(Math.min(W / 1360, H / 800), 1, 1.9), top = H < 520 ? 12 : 72 * Math.min(big, 1.3), navH = nav.h * big + (H < 480 ? 14 : 30), set = (w, x, y, k) => { w.kTo = k; if (!w.placed) w.to = spot(x, y); };
    set(nav, W / 2, H - nav.h * big / 2 - Math.max(12, H * 0.022), Math.min(big, (W - 16) / nav.w));
    const bar = 34 * big;
    for (const w of [current, wins.ask, wins.load]) { if (!w?.on || (w === current && isKeys())) continue; const room = H - top - (nav.on ? navH : 16) - bar, k = Math.min(big, room / w.h, (W - (H < 520 ? 136 : 16)) / w.w); set(w, W / 2, top + room / 2, k); }
    if (isKeys()) {
      const c = current, need = c.h + keys.h + bar * 2, free = H - top - 12, k = Math.min(big, free / need), side = Math.min(1, (H - 24 - bar) / Math.max(c.h, keys.h), (W - 110) / (c.w + keys.w)), wide = W > H * 1.25 && k < 0.8 && side > k;
      if (wide) { const s = side; set(c, 12 + c.w * s / 2 + (W - 36 - (c.w + keys.w) * s) / 2, (H - bar) / 2, s); set(keys, W - 12 - keys.w * s / 2 - (W - 36 - (c.w + keys.w) * s) / 2, (H - bar) / 2, s); }
      else { const kk = Math.min(big, (W - 12) / keys.w, H < 520 ? k : free * 0.5 / keys.h), rest = Math.min(big, (free - keys.h * kk - bar * 2) / c.h, (W - 12) / c.w), all = c.h * rest + keys.h * kk + bar * 2, y0 = top + Math.max(0, (free - all) / 2); set(c, W / 2, y0 + c.h * rest / 2, rest); if (!keys.placed) { keys.kTo = kk; dock(); } }
      if (c.placed) dock();
    }
    for (const w of Object.values(wins)) if (w.placed) w.to = keep(w, w.to);
  }
  /* under the form, a finger's width below it, and both lifted if that would fall off the screen */
  function dock() { const c = current, s = -1 / c.to[2], gap = 38 * Math.max(1, c.kTo), y = (v) => H / 2 - v[1] * s * f, x = W / 2 + c.to[0] * s * f, half = c.h * c.kTo * c.zoom * s / 2, kh = keys.h * keys.kTo * keys.zoom * s; let cy = y(c.to), ky = cy + half + gap * s + kh / 2; const low = ky + kh / 2 - (H - 14); if (low > 0) { cy -= low; ky -= low; c.to = spot(x, cy, 1 / s); } keys.to = spot(x, ky, 1 / s); keys.placed = false; keys.docked = true; }
  /* Never let a window rest where it cannot be read or reached. */
  function keep(w, p, give = 0) {
    const d = clamp(-p[2], 0.72, 1.7), s = f / d, hw = w.w * w.kTo * w.zoom / d / 2, hh = w.h * w.kTo * w.zoom / d / 2 * (1 + Math.min(0.14, Math.abs(p[0]) * 0.2)), lx = Math.max(W / 2 - hw * 0.65, W / 2 - hw - 8 > 0 ? W / 2 - hw - 8 : 0) + give, top = 10 + hh * (hh * 2 > H - 90 ? 0.6 : 1), low = H - (w === nav || isKeys() || !nav.on || nav.placed ? 34 : nav.h * nav.kTo + 44) - hh * (hh * 2 > H - 90 ? 0.6 : 1);
    const x = clamp(p[0] / d * f, -lx, lx), y = clamp(H / 2 - p[1] / d * f, Math.min(top, low) - give, Math.max(top, low) + give); return [x / s, (H / 2 - y) / s, -d];
  }

  /* ---- typing */
  const form = views.contact.querySelector('form'), fields = [...form.querySelectorAll('input, textarea')], status = form.querySelector('[role=status]');
  form.addEventListener('submit', (e) => { const bad = fields.find((x) => !x.value.trim() || (x.name === 'user_email' && !/^\S+@\S+\.\S+$/.test(x.value.trim()))); if (!bad) { type(null); return; } e.preventDefault(); e.stopImmediatePropagation(); status.textContent = bad.name === 'user_email' && bad.value ? 'That email looks unfinished.' : `Add your ${{ user_name: 'name', user_email: 'email', message: 'message' }[bad.name]} first.`; type(bad); });
  sender(form); new MutationObserver(() => { if (current === wins.contact) layout(); }).observe(status, { childList: true });
  function type(x) { if (!x) { if (keys.on) { show(keys, false); keys.placed = false; if (form.contains(document.activeElement)) document.activeElement.blur(); layout(); } return; } if (document.activeElement !== x) x.focus({ preventScroll: true }); keys.node.aim(x); if (!keys.on) { show(keys); if (wins.contact.placed && !wins.contact.moved) wins.contact.placed = false; layout(); } }
  function next(x) { const i = fields.indexOf(x); if (i < fields.length - 1) type(fields[i + 1]); else type(null); }
  form.addEventListener('focusin', (e) => { if (fields.includes(e.target)) type(e.target); });

  /* ---- choosing */
  function poke(b, byHand) {
    if (b.matches('input, textarea')) { type(b); return; }
    if (b.matches('a[href]') && (byHand || !navigator.userActivation?.isActive)) { leave(b); return; }
    b.click();
  }
  /* Browsers only open a new tab for a real touch or click, so a pinch asks first and then goes there in this one. */
  const ask = hang('ask', el('<section class="glas ask3" aria-label="Leave AR"><h2></h2><p>This closes AR.</p><div class="row3"><button type="button" class="pill" data-hit data-stay>Stay</button><button type="button" class="pill lit" data-hit data-go>Open</button></div></section>'), { bar: false }); let going = '';
  function leave(a) { going = a.href; ask.node.querySelector('h2').textContent = `Open ${new URL(going).hostname.replace('www.', '')}?`; ask.placed = false; show(ask); layout(); ask.since = performance.now(); }
  box.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.dataset.open) { open(b.dataset.open); did('choose'); } else if ('shut' in b.dataset) shut(wins[b.closest('.win').dataset.win]); else if ('stay' in b.dataset) { show(ask, false); layout(); } else if ('go' in b.dataset) { const to = going; close(); location.assign(to); } else if ('mine' in b.dataset) { wanted = 'contact'; ready(true); } else if ('now' in b.dataset) ready(true);
  }, true);

  /* What a pointer is on: the exact thing, or the nearest one within reach. */
  function under(x, y, slack, was) {
    const top = document.elementFromPoint(clamp(x, 1, W - 1), clamp(y, 1, H - 1)), hit = top?.closest?.('[data-hit]'), win = top?.closest?.('.win'); if (hit && box.contains(hit)) return { b: hit, w: wins[win?.dataset.win] };
    let best = null, near = slack; const from = win ? [wins[win.dataset.win]] : Object.values(wins).filter((w) => w.on); for (const w of from) { if (ask.on && w !== ask) continue; for (const b of w.n.querySelectorAll('[data-hit]')) { const r = b.getBoundingClientRect(); if (!r.width) continue; const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) - (b === was ? 8 : 0); if (d < near) { near = d; best = { b, w }; } } }
    return best ?? (win ? { b: null, w: wins[win.dataset.win] } : null);
  }

  /* ---- holding */
  const grips = new Map(); let dragged = false;
  const toRoom = (x, y, d) => spin(view, [(x - W / 2) / f * d, -(y - H / 2) / f * d, -d]);
  function hold(g, w) {
    const mate = [...grips.values()].find((o) => o !== g && o.w === w && o.drag); g.w = w; g.drag = true; w.held = (w.held ?? 0) + 1; w.z = ++layer; g.d = -spin(conj(view), w.p)[2]; g.s = g.size; const a = toRoom(g.x, g.y, g.d); g.off = w.p.map((v, i) => v - a[i]); w.docked = false; w.start = [...w.to];
    if (mate) { g.mate = mate; g.gap = Math.max(60, Math.hypot(g.x - mate.x, g.y - mate.y)); g.zoom = w.zoom; } g.b?.classList.remove('down'); g.b = null;
  }
  function pull(g) {
    const w = g.w; if (g.mate) { if (!grips.has(g.mate.id)) { g.mate = null; } else { w.zoom = clamp(g.zoom * Math.hypot(g.x - g.mate.x, g.y - g.mate.y) / g.gap, 0.7, 1.5); did('size'); return; } } else if ([...grips.values()].some((o) => o.mate === g)) return;
    /* Bring the hand clearly nearer or further to move the window in depth. Small changes are ignored, so it does not wander. */
    const r = Math.log(g.s / Math.max(1, g.size)), push = Math.sign(r) * Math.max(0, Math.abs(r) - 0.14), d = clamp(g.d * Math.exp(push), 0.72, 1.7), a = toRoom(g.x, g.y, d); w.placed = w.moved = true; w.to = keep(w, a.map((v, i) => v + g.off[i]), 46);
  }
  function press(id, x, y, size, byHand, at) {
    const g = { id, x, y, x0: x, y0: y, size, byHand, w: null, b: null }; grips.set(id, g); if (at?.w) { at.w.z = ++layer; } if (at?.b && !at.b.disabled) { g.b = at.b; g.w = at.w; g.b.classList.add('down'); if (g.b.dataset.key && byHand) keys.node.hold(g.b.dataset.key); if ('scrub' in g.b.dataset) g.b.scrub(x); }
    else if (at?.w) { if (byHand) hold(g, at.w); else g.w = at.w; } else if (playing && play?.over(x, y, byHand ? 60 : 24) && !play.grip) { g.ball = true; play.grab(g); } return g;
  }
  function move(g, x, y, size) {
    g.x = x; g.y = y; g.size = size; if (g.ball) return; if (g.drag) { pull(g); return; } if (!g.w) return; if (g.b && 'scrub' in g.b.dataset) { g.b.scrub(x); return; }
    if (Math.hypot(x - g.x0, y - g.y0) > (g.b?.dataset.key ? 60 : g.byHand ? 34 : 9)) { keys.node.free(); hold(g, g.w); }
  }
  function lift(id, lost) {
    const g = grips.get(id); if (!g) return; grips.delete(id); keys.node.free(); if (g.ball) { play.drop(); return; }
    if (g.drag) { const w = g.w; w.held--; if (!w.held) { w.to = keep(w, w.to); if (w === keys && Math.hypot(...rest(keys).map((v, i) => v - w.to[i])) * f < 90) dock(); else if (w === current && keys.on && !keys.placed) dock(); else if (w !== nav) level2(w); did('move'); } return; }
    if (g.b) { if (g.w === ask && performance.now() - ask.since < 700) lost = true; g.b.classList.remove('down'); if (!lost && g.byHand && g.b.isConnected) { poke(g.b, true); did('choose'); } }
  }
  const rest = () => { const [a, b, c, d] = [keys.to, keys.placed, current.to, keys.docked]; dock(); const r = keys.to; keys.to = a; keys.placed = b; current.to = c; keys.docked = d; return r; };
  /* Two open windows never rest on top of each other. */
  function level2(w) { const o = w === keys ? current : keys; if (!keys.on || !o?.on) return; const at = (v) => { const d = -v.to[2]; return [W / 2 + v.to[0] / d * f, H / 2 - v.to[1] / d * f, v.w * v.kTo * v.zoom / d / 2, v.h * v.kTo * v.zoom / d / 2]; }, [ax, ay, aw, ah] = at(w), [bx, by, bw, bh] = at(o), y = ah + bh + 34 - Math.abs(ay - by), x = aw + bw + 16 - Math.abs(ax - bx); if (x <= 0 || y <= 0) return; const d = -w.to[2], side = x < y ? spot(ax + (Math.sign(ax - bx) || 1) * x, ay, d) : spot(ax, ay + (Math.sign(ay - by) || 1) * y, d); w.to = keep(w, side); }

  const surface = box;
  surface.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('.top')) return; dragged = false; const b = e.target.closest('[data-hit]'), n = e.target.closest('.win'); press(`p${e.pointerId}`, e.clientX, e.clientY, 100, false, n ? { b, w: wins[n.dataset.win] } : null); });
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  function onMove(e) { const g = grips.get(`p${e.pointerId}`); if (g) { const was = g.drag; move(g, e.clientX, e.clientY, g.size); if (g.drag && !was) box.classList.add('moving'); } }
  function onUp(e) { const g = grips.get(`p${e.pointerId}`); if (!g) return; dragged = !!g.drag; lift(g.id, e.type === 'pointercancel'); box.classList.remove('moving'); if (dragged) setTimeout(() => { dragged = false; }, 60); }
  box.addEventListener('wheel', (e) => { e.preventDefault(); const n = e.target.closest?.('.win'), w = n && wins[n.dataset.win]; if (w) { w.zoom = clamp(w.zoom * Math.exp(-e.deltaY * 0.0012), 0.7, 1.5); w.to = keep(w, w.to); } }, { passive: false });
  box.addEventListener('dragstart', (e) => e.preventDefault());

  /* ---- a line of help, only until it has been done once */
  let started = false, done = new Set(), note = null, noteTo = 0;
  const steps = () => (tracking ? [['hand', back() ? 'Reach out in front of you' : 'Raise your hand'], ['choose', 'Point, then pinch to choose'], ['move', 'Hold a pinch to move']] : []);
  const tell = () => { const t = !started ? null : note && performance.now() < noteTo ? note : steps().find(([k]) => !done.has(k))?.[1]; say.hidden = !t; if (t && say.textContent !== t) say.textContent = t; };
  const flash = (t, s = 4) => { note = t; noteTo = performance.now() + s * 1000; tell(); }; const did = (k) => { if (!done.has(k)) { done.add(k); tell(); } };

  /* ---- waiting, made worth it */
  const LINES = [['Your product could be here.', 'I build for phones, desktops, and now the room around you.'], ['No app. No headset.', 'This is a website. Your customers would just open a link.'], ['Dashboards, shops, launches.', 'Glass windows people can pick up and place.']];
  const load = hang('load', el(`<section class="glas load3" aria-label="Loading"><div class="dial"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56"/><circle class="go" cx="60" cy="60" r="56" pathLength="100"/></svg><canvas width="240" height="240" aria-hidden="true"></canvas></div><h2></h2><p class="sub"></p><p class="state" role="status">Starting the camera</p><div class="row3"><button type="button" class="pill lit" data-hit data-mine>Build one for me</button><button type="button" class="pill" data-hit data-now>Skip</button></div></section>`), { bar: false });
  const state = load.node.querySelector('.state'), ring = load.node.querySelector('.go'), art = load.node.querySelector('canvas').getContext('2d'); let progress = 0, shown = 0, began = 0, line = -1;
  function wait(now) {
    if (!load.on || started) return; const t = (now - began) / 1000, i = Math.floor(t / 3.2) % LINES.length; if (i !== line) { line = i; const [a, b] = [load.node.querySelector('h2'), load.node.querySelector('.sub')]; a.textContent = LINES[i][0]; b.textContent = LINES[i][1]; if (!calm) for (const x of [a, b]) x.animate([{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 600, easing: 'ease-out' }); layout(); }
    shown += (progress - shown) * 0.08; ring.style.strokeDashoffset = 100 - shown * 100; const p = calm ? 0 : clamp(Math.sin(t * 2.2) * 1.4, 0, 1), P = draft(p); art.clearRect(0, 0, 240, 240); art.lineCap = art.lineJoin = 'round'; const at = ([x, y]) => [128 + x * 84, 196 + y * 84]; art.strokeStyle = 'rgb(255 255 255 / .4)'; art.lineWidth = 4; art.beginPath(); for (const b of BONES) b.forEach((a, k) => art[k ? 'lineTo' : 'moveTo'](...at(P[a]))); art.stroke(); art.fillStyle = '#fff'; for (const a of [4, 8, 12, 16, 20]) { art.beginPath(); art.arc(...at(P[a]), 6, 0, 7); art.fill(); }
    if (warm && t > 3.4) ready();
  }
  function ready(early) { if (started) return; started = true; show(load, false); if (early && !tracking && cam) flash('Hands are still loading. Tap for now.', 5); open(wanted ?? 'platoria'); tell(); }

  /* ---- basketball */
  async function startPlay() { if (play) return; try { const { Play } = await import('./play.js'); if (!live || play) return; play = new Play($('.three'), small); play.on = (n) => flash(n === 1 ? 'In!' : `${n} in`, 1.8); fit(); } catch { flash('This browser cannot show 3D.'); } }

  /* ---- size */
  function fit() { W = box.clientWidth; H = box.clientHeight; if (!W) return; const d = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2), a = W / H, half = Math.tan(24 * Math.PI / 180); fov = 2 * Math.atan(a >= 1 ? half : Math.min(half / a, 0.78)); f = H / 2 / Math.tan(fov / 2); over.width = W * d; over.height = H * d; pen.setTransform(d, 0, 0, d, 0, 0); mask.width = Math.round(W / 2); mask.height = Math.round(H / 2); play?.resize(W, H, d, fov); aim(); layout(); }
  function aim() { const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh); play?.aim(cam ? W / (vw * k) : 1, cam ? H / (vh * k) : 1, mirror ? -1 : 1); }
  const watch = new ResizeObserver(fit); watch.observe(box); fit();

  /* ---- camera */
  const other = touch ? 'Your fingers work too.' : 'Your mouse works too.', WHY = { NotAllowedError: 'Camera is off.', NotFoundError: 'No camera here.', NotReadableError: 'Another app has the camera.' };
  async function useCamera(want) {
    try {
      const s = await want; if (!live) { s.getTracks().forEach((t) => t.stop()); return; } cam = s;
      const set = s.getVideoTracks()[0].getSettings?.() ?? {}; mirror = set.facingMode ? set.facingMode !== 'environment' : !(touch && facing === 'environment'); box.classList.toggle('mirror', mirror);
      video.srcObject = s; video.onloadedmetadata = video.onresize = aim; await video.play().catch(() => {}); aim(); box.classList.add('seeing'); flip.style.visibility = touch ? '' : 'hidden'; if (worker) worker.postMessage({ sure: back() ? 0.4 : 0.55 }); else startHands();
    } catch (e) { if (live) { ready(true); flash(`${WHY[e.name] ?? 'The camera did not start.'} ${other}`, 5); } }
  }
  flip.onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; cam?.getTracks().forEach((t) => t.stop()); hands.list = []; base = null; useCamera(askCamera(facing)); };

  /* ---- hands */
  function startHands() {
    /* iPhone and iPad can stall for a long time preparing the graphics version, so they use the processor */
    const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    worker = new Worker(new URL('./hands.worker.js', import.meta.url), { type: 'module' });
    const lost = () => { if (!live) return; tracking = false; worker?.terminate(); worker = null; ready(true); flash(`Hand tracking did not load. ${other}`, 5); };
    worker.onerror = lost;
    worker.onmessage = ({ data }) => {
      if (!live) return;
      if (data.load !== undefined && !tracking) { progress = data.load * 0.9; state.textContent = 'Learning to see your hands'; }
      if (data.ready) { tracking = true; progress = 0.95; state.textContent = 'Almost there'; box.dataset.tracking = data.ready; tell(); }
      if (data.fail && !tracking) lost();
      if (data.hands) { busy = false; if (!warm) { warm = true; progress = 1; state.textContent = 'Ready'; } read(data.hands); }
    };
    const file = (n) => new URL(`${import.meta.env.BASE_URL}ar/${n}`, document.baseURI).href; worker.postMessage({ start: { wasm: file('hands.wasm.gz'), model: file('hands.task'), bytes: BYTES, gpu: !apple, sure: back() ? 0.4 : 0.55 } });
  }
  function read(list) {
    const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh), m = mirror ? -1 : 1;
    hands.update(list.map(({ image, world: w }) => ({ pts: image.map(([x, y, z]) => [W / 2 + (x - 0.5) * vw * k * m, H / 2 + (y - 0.5) * vh * k, z * vw * k]), world: w.map(([x, y, z]) => [x * m, y, z]) })), performance.now() / 1000, back());
    if (list.length && started) did('hand');
  }
  function look() {
    if (!cam || video.readyState < 2 || video.currentTime === shot || (busy && tracking)) return; shot = video.currentTime;
    const h = Math.round(512 * video.videoHeight / video.videoWidth); if (small.height !== h) { small.height = h; play?.room.dispose(); } brush.drawImage(video, 0, 0, 512, h); if (playing && play) play.room.needsUpdate = true;
    if (tracking) { busy = true; createImageBitmap(small).then((x) => worker?.postMessage({ frame: x }, [x]), () => { busy = false; }); }
    const now = performance.now(); if (now - lightAt > 500) { lightAt = now; dim.drawImage(small, 0, 0, 8, 8); const p = dim.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < 256; i += 4) s += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; bright = s / 64 / 255; }
  }

  const marks = new Map();
  function feel() {
    hands.sweep(performance.now() / 1000); const hot = new Set();
    for (const h of hands.list) {
      const id = `h${h.id}`, g = grips.get(id); h.at = !g || g.b ? under(h.x, h.y, 34, h.at?.b) : h.at;
      if (h.pinch && !g && !h.was) { const [, x, y] = h.past[0]; press(id, h.x, h.y, h.size, true, under(x, y, 34, h.at?.b)); } else if (h.pinch && g) move(g, h.x, h.y, h.size); else if (!h.pinch && g) lift(id); h.was = h.pinch;
      if (h.at?.b && !grips.get(id)?.drag) hot.add(h.at.b); if (h.at?.b && 'scrub' in h.at.b.dataset) h.at.b.scrub(h.x);
      let m = marks.get(id); if (!m) { m = el('<i></i>'); dots.append(m); marks.set(id, m); } const o = clamp((h.tight - 0.25) / 0.6, 0, 1); m.style.transform = `translate(${h.x}px,${h.y}px) scale(${h.pinch ? 0.55 : 0.8 + o * 0.35})`; m.classList.toggle('on', h.pinch);
    }
    for (const id of [...grips.keys()]) if (id[0] === 'h' && !hands.list.some((h) => `h${h.id}` === id)) lift(id, true);
    for (const [id, m] of marks) if (!hands.list.some((h) => `h${h.id}` === id)) { m.remove(); marks.delete(id); }
    for (const b of box.querySelectorAll('.hot')) if (!hot.has(b)) b.classList.remove('hot'); for (const b of hot) b.classList.add('hot');
    if (play) play.hot += ((playing && (play.grip || hands.list.some((h) => play.over(h.x, h.y, 60))) ? 1 : 0) - play.hot) * 0.2;
  }

  /* The visitor's real hand passes in front of the glass, as it would if the glass were there. */
  let painted = false;
  function draw() {
    if (!hands.list.length || !cam) { if (painted) { pen.clearRect(0, 0, W, H); painted = false; } return; } const mw = mask.width, mh = mask.height; cut.globalCompositeOperation = 'source-over'; cut.clearRect(0, 0, mw, mh); cut.save(); cut.scale(mw / W, mh / H); cut.lineCap = cut.lineJoin = 'round'; cut.fillStyle = '#fff';
    for (const h of hands.list) { const p = h.pts, s = h.size; for (const [grow, a] of [[1.35, 0.3], [1.15, 0.45], [0.95, 1]]) { cut.strokeStyle = `rgb(255 255 255 / ${a})`; const line = (ids, w) => { cut.lineWidth = s * w * grow; cut.beginPath(); ids.forEach((i, n) => cut[n ? 'lineTo' : 'moveTo'](p[i][0], p[i][1])); cut.stroke(); }; line([1, 2, 3, 4], 0.24); line([5, 6, 7, 8], 0.21); line([9, 10, 11, 12], 0.21); line([13, 14, 15, 16], 0.2); line([17, 18, 19, 20], 0.18); line([0, 1, 2, 5, 9, 13, 17, 0], 0.3); /* the wrist fades away rather than ending */ const ax = p[0][0] - p[9][0], ay = p[0][1] - p[9][1], end = [p[0][0] + ax * 1.1, p[0][1] + ay * 1.1], g = cut.createLinearGradient(p[0][0], p[0][1], ...end); g.addColorStop(0, `rgb(255 255 255 / ${a * 0.8})`); g.addColorStop(1, 'transparent'); cut.strokeStyle = g; cut.lineCap = 'butt'; cut.lineWidth = s * 0.55 * grow; cut.beginPath(); cut.moveTo(p[0][0], p[0][1]); cut.lineTo(...end); cut.stroke(); cut.lineCap = 'round'; } cut.beginPath(); [0, 1, 2, 5, 9, 13, 17].forEach((i, n) => cut[n ? 'lineTo' : 'moveTo'](p[i][0], p[i][1])); cut.fill(); }
    cut.globalCompositeOperation = 'source-in'; const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh); cut.translate(W / 2, H / 2); if (mirror) cut.scale(-1, 1); if (video.videoWidth) cut.drawImage(video, -vw * k / 2, -vh * k / 2, vw * k, vh * k); cut.restore();
    pen.clearRect(0, 0, W, H); pen.globalAlpha = keys.on ? 0.4 : 0.7; pen.drawImage(mask, 0, 0, W, H); painted = true;
  }

  /* ---- looking around with the phone: windows stay in the room, and come along if you turn right away */
  const onTurn = (e) => { if (e.alpha === null || e.beta === null) return; eye = eyeOf(e, screen.orientation?.angle ?? window.orientation ?? 0); };
  if (touch) Promise.resolve(motion).then((ok) => { if (live && ok !== 'denied') addEventListener('deviceorientation', onTurn); }, () => {});
  function steer(dt) {
    if (!eye || !cam || facing !== 'environment') { view = ME; return; } const a = level(eye); base ??= a; const off = angle(base, a); if (off > 0.42) turning = true; if (off < 0.05) turning = false; if (turning && ![...grips.values()].some((g) => g.drag)) base = slerp(base, a, soft(dt, 2.6)); view = slerp(view, mul(conj(base), eye), soft(dt, 22));
  }

  function place(dt) {
    for (const w of Object.values(wins)) {
      if (!w.on && w.show < 0.01) { if (!w.n.hidden && !w.on) w.n.hidden = true; continue; } if (w.fresh) { w.fresh = false; w.p = [...w.to]; w.k = w.kTo; w.show = calm ? 1 : 0; }
      w.show += ((w.on ? 1 : 0) - w.show) * soft(dt, w.on ? 7 : 14); const s = soft(dt, w.held ? 20 : 8); w.p = w.p.map((v, i) => v + (w.to[i] - v) * s); w.k += (w.kTo * w.zoom - w.k) * soft(dt, 10);
      const [x, y, z] = w.p, q = mul(about(1, -Math.atan2(x, -z) * 0.5), about(0, Math.atan2(y, -z) * 0.35)); w.n.style.transform = matrix(w.p, q, view, W, H, f, w.w, w.h, w.k * (0.94 + 0.06 * w.show)); const fade = w.show > 0.995 ? '' : w.show.toFixed(3); if (w.fade !== fade) { w.fade = fade; for (const c of w.n.children) c.style.opacity = fade; } w.n.style.zIndex = w === ask ? 9000 : w === nav ? 8000 : w.z; w.n.style.setProperty('--lit', `${(50 - x * 60).toFixed(1)}%`); w.n.classList.toggle('held', !!w.held);
    }
  }
  function tick(now) {
    if (!live) return; requestAnimationFrame(tick); const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; look(); steer(dt); feel(); place(dt); draw(); wait(now); if (playing && play) { play.light = 0.5 + room; play.step(dt, now / 1000, view); }
    if (Math.abs(room - bright) > 0.004) { room += (bright - room) * soft(dt, 2); box.style.setProperty('--dim', (0.95 - 0.5 * clamp((room - 0.12) / 0.55, 0, 1)).toFixed(3)); } if (note && now > noteTo) { note = null; tell(); }
  }

  const away = () => { if (document.hidden) close(); };
  function close() {
    if (!live) return; live = false; cam?.getTracks().forEach((t) => t.stop()); video.srcObject = null; worker?.terminate(); watch.disconnect(); keys.node.free(); removeEventListener('deviceorientation', onTurn); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); document.removeEventListener('visibilitychange', away);
    if (frost) document.body.append(frost); play?.end(); if (box.open) box.close(); box.remove(); onClose?.();
  }
  $('[data-x]').onclick = close; box.addEventListener('cancel', (e) => { e.preventDefault(); if (ask.on) { show(ask, false); layout(); } else if (keys.on) type(null); else close(); }); document.addEventListener('visibilitychange', away);
  document.fonts?.ready.then(() => live && layout());
  if (stream) { began = performance.now(); show(load); layout(); useCamera(stream); } else ready(true); requestAnimationFrame(tick);
  if (import.meta.env.DEV) window.__room = { wins, hands, read, grips, close, done, get play() { return play; }, get view() { return view; }, set eye(v) { eye = v; cam ??= { getTracks: () => [] }; facing = 'environment'; }, fake: (rear) => { tracking = true; if (rear) { facing = 'environment'; mirror = false; } tell(); } };
  return { close };
}
