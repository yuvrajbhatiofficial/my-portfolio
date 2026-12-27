/* The AR room. The camera is behind, glass windows hang in front of it, and hands, fingers or a mouse all work them the same way:
   point, pinch to choose, pinch and hold to move. Nothing drifts, bounces or flies. Things stay where they are put. */
import './room.css';
import { Hands } from './gesture.js';
import { build, keyboard, ICON } from './windows.js';
import { clamp, soft, spin, conj, mul, slerp, angle, about, eyeOf, level, matrix } from './space.js';
import { sender } from '../lib/extras.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const BYTES = 3868086; /* both tracking files together, for the progress number */
const ME = [0, 0, 0, 1];


export function openRoom({ stream, motion, handheld, content, onClose }) {
  const touch = handheld || matchMedia('(pointer: coarse)').matches;
  const box = el(`<dialog class="room" autofocus tabindex="-1" aria-label="Augmented reality room">
    <video playsinline muted autoplay></video><canvas class="sight" aria-hidden="true"></canvas><canvas class="three" aria-hidden="true"></canvas><div class="dots" aria-hidden="true"></div>
    <div class="top"><button type="button" class="round" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button><p class="say" role="status" hidden></p></div>
  </dialog>`);
  document.body.append(box); box.showModal(); box.focus();
  const $ = (s) => box.querySelector(s), video = $('video'), dots = $('.dots'), say = $('.say');
  const frost = document.querySelector('.frost'); if (frost) box.append(frost);
  const small = document.createElement('canvas'), brush = small.getContext('2d'); small.width = 512; small.height = 288; { const g = brush.createLinearGradient(0, 0, 512, 288); g.addColorStop(0, '#d0d0d0'); g.addColorStop(0.5, '#6a6a6a'); g.addColorStop(1, '#a8a8a8'); brush.fillStyle = g; brush.fillRect(0, 0, 512, 288); }
  const dim = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); dim.canvas.width = dim.canvas.height = 8;

  let upright = false, settled = false, steady = 0, yaw = 0, drift = 0, dimmed = '', live = true, W = 0, H = 0, f = 800, fov = 0.8, cam = null, mirror = false, tracking = false, warm = false, busy = false, shot = -1, worker = null, last = performance.now(), lightAt = 0, bright = 0.5, room = 0.5, eye = null, base = null, turning = false, view = ME, front = ME, court = ME, first = null, play = null, playing = false, wanted = null, layer = 20;
  const hands = new Hands(), back = () => handheld, apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

  /* ---- windows */
  const wins = {};
  function hang(name, node, { bar = true } = {}) {
    const n = el('<div class="win" hidden></div>'); n.append(node); n.append(el(`<button type="button" class="lift" data-hit data-front="${name}" aria-label="Bring ${name} forward"></button>`)); if (bar) n.append(el(`<div class="bar"><button type="button" data-hit data-shut aria-label="Close window"></button><i></i></div>`)); n.dataset.win = name; box.insertBefore(n, dots);
    return (wins[name] = { name, n, node, at: front, P: [0, 0, -1.25], Q: ME, p: [0, 0, -1.25], to: [0, 0, -1], k: 1, kTo: 1, zoom: 1, show: 0, on: false, placed: false, w: 0, h: 0, z: ++layer });
  }
  const views = build(content), nav = hang('nav', el(`<nav class="glas dock" aria-label="AR windows">${[['platoria', 'Platoria'], ['apps', 'Apps'], ['work', 'Work'], ['about', 'About'], ['play', 'Play'], ['contact', 'Contact']].map(([k, t]) => `<button type="button" data-hit data-open="${k}">${k === 'about' ? `<img src="${content.me}" alt="">` : ICON[k]}<span>${t}</span></button>`).join('')}</nav>`), { bar: false });
  for (const k in views) hang(k, views[k]);
  const keys = hang('keys', keyboard(next)); let turn = 0, lit = new Set();
  const wake = (w) => { w.n.hidden = false; w.w = w.n.offsetWidth; w.h = w.n.offsetHeight; if (w.show < 0.02) w.fresh = true; w.n.inert = false; };
  const show = (w, on = true) => { if (on && !w.on) wake(w); w.on = on; w.away = false; if (on) w.z = ++layer; else w.n.inert = true; };
  /* out of sight for a moment, while the keyboard or the ball needs the space */
  const tuck = (w, away) => { if (!!w.away === away) return; w.away = away; if (away) w.n.inert = true; else wake(w); }, vis = (w) => w.on && !w.away;
  const isKeys = () => keys.on;

  /* ---- all the way round. Every window belongs to a direction in the room (at) and keeps its place within it.
     Turning the phone only turns the view. New windows open in the direction the visitor faces; the rest stay where they were left. */
  const heading = () => { const [x, y, z] = spin(view, [0, 0, -1]); return mul(about(1, Math.atan2(-x, -z)), about(0, clamp(Math.asin(clamp(y, -1, 1)), -1.1, 1.1))); };
  const onto = (w, at) => { if (w.at === at) return; const c = conj(at), go = (v) => spin(c, spin(w.at, v)); w.p = go(w.p); w.to = go(w.to); w.at = at; }, follows = (w) => w === nav || w === wins.load || w === wins.ask, far = (a, b) => angle(a, b) > 0.6;
  const face = () => { if (eye && far(heading(), front)) front = heading(); }, here = () => mains().filter((w) => w.at === front);

  /* Several windows can be open. Each keeps its place; opening one never closes another until the room is full. */
  const MAIN = ['platoria', 'apps', 'work', 'browser', 'about', 'contact'], mains = () => MAIN.map((k) => wins[k]).filter((w) => w.on).sort((a, b) => a.born - b.born), cosy = () => W < 700 || H < 520;
  const use = (w) => { w.used = ++turn; w.z = ++layer; };
  function open(name) {
    if (name !== 'contact') type(null); playing = name === 'play' && !(playing && !lostHoop()); const w = wins[name]; if (w?.on && !w.out) front = w.at; else face(); if (playing) { court = front; startPlay(); } if (w && w.at !== front) { w.at = front; Object.assign(w, { placed: false, moved: false, main: null, nook: null, free: false, fresh: true }); mini(w, false); }
    if (w) { if (!w.on) { Object.assign(w, { born: ++turn, placed: false, moved: false, zoom: 1, main: null, nook: null, mini: false, free: false }); w.n.classList.remove('nook'); show(w); } use(w); const all = here(); if (all.length > (cosy() ? 3 : 4)) gone(all.filter((o) => o !== w).sort((a, b) => a.used - b.used)[0]); }
    mark(); layout();
  }
  const gone = (w) => { show(w, false); if (w === wins.browser) setTimeout(() => { if (!w.on) w.node.stop(); }, 400); };
  const mark = () => { for (const b of nav.n.querySelectorAll('[data-open]')) { const k = b.dataset.open; b.setAttribute('aria-pressed', k === 'play' ? playing : wins[k].on || (k === 'work' && wins.browser.on)); } box.classList.toggle('playing', playing); };
  function shut(w) { if (w === keys) { type(null); return; } if (w === wins.contact) type(null); gone(w); mark(); layout(); }

  /* Where things rest when nobody has moved them. */
  const spot = (x, y, d = 1) => [(x - W / 2) / f * d, -(y - H / 2) / f * d, -d];
  /* The nav bar hangs at the top on a computer, where the hand is already up in front of the camera, and at the bottom on a phone, near the thumb. */
  const high = !handheld; let roof = 0; box.classList.toggle('high', high);
  function layout() {
    if (nav.on !== (started && !keys.on)) show(nav, !nav.on);
    for (const w of Object.values(wins)) if (vis(w)) { w.w = w.n.offsetWidth; w.h = w.n.offsetHeight; }
    const big = clamp(Math.min(W / 1360, H / 800), 1, 1.9), top = H < 520 ? 12 : 72 * Math.min(big, 1.3), navH = nav.h * big + (H < 480 ? 14 : 30), set = (w, x, y, k) => { w.kTo = k; if (!w.placed) w.to = spot(x, y); };
    const nk = Math.min(big, (W - 16) / nav.w), nh = nav.h * nk, gap = Math.max(12, H * 0.022), under = high ? (W / 2 - nav.w * nk / 2 < 78 ? 70 : gap) : 0;
    set(nav, W / 2, high ? under + nh / 2 : H - nav.h * big / 2 - gap, nk); roof = high && nav.on && !nav.placed ? under + nh + (H < 520 ? 8 : 20) : 0;
    const bar = 34 * big, from = roof || top, to = high ? H - (H < 520 ? 10 : 62) : H - (nav.on ? navH : 16);
    for (const w of [wins.ask, wins.load]) { if (!w?.on) continue; const room = to - from - bar, k = Math.min(big, room / w.h, (W - (H < 520 ? 136 : 16)) / w.w); set(w, W / 2, from + room / 2, k); }
    if (!isKeys()) { for (const w of mains()) tuck(w, playing && w.at === front); if (!playing) arrange(from, to, bar, big); }
    else {
      const c = wins.contact; onto(keys, c.at); mini(c, false); tuck(c, false); const need = c.h + keys.h + bar * 2, free = H - top - 12, k = Math.min(big, free / need), side = Math.min(1, (H - 24 - bar) / Math.max(c.h, keys.h), (W - 110) / (c.w + keys.w)), wide = W > H * 1.25 && k < 0.8 && side > k;
      if (wide) { const s = side; set(c, 12 + c.w * s / 2 + (W - 36 - (c.w + keys.w) * s) / 2, (H - bar) / 2, s); set(keys, W - 12 - keys.w * s / 2 - (W - 36 - (c.w + keys.w) * s) / 2, (H - bar) / 2, s); }
      else { const kk = Math.min(big, (W - 12) / keys.w, H < 520 ? k : free * 0.5 / keys.h), rest = Math.min(big, (free - keys.h * kk - bar * 2) / c.h, (W - 12) / c.w), all = c.h * rest + keys.h * kk + bar * 2, y0 = top + Math.max(0, (free - all) / 2); set(c, W / 2, y0 + c.h * rest / 2, rest); if (!keys.placed) { keys.kTo = kk; dock(); } }
      if (c.placed) dock(); for (const w of mains()) if (w !== c) tuck(w, w.at === c.at && hits(rect(w), rect(c)) || hits(rect(w), rect(keys)));
    }
    for (const w of Object.values(wins)) if (w.placed && !w.free) w.to = keep(w, w.to);
  }
  const rect = (v) => { const d = -v.to[2]; return [W / 2 + v.to[0] / d * f, H / 2 - v.to[1] / d * f, v.w * v.kTo * v.zoom / d / 2, v.h * v.kTo * v.zoom / d / 2]; };
  const hits = ([ax, ay, aw, ah], [bx, by, bw, bh]) => Math.max(0, aw + bw - Math.abs(ax - bx)) * Math.max(0, ah + bh - Math.abs(ay - by));
  /* A window that is out of the way for now: a small live copy at the edge. Press it to bring it back. */
  function mini(w, on) {
    if (!!w.mini === on) return; if (on) { w.main = w.placed ? { to: w.to, zoom: w.zoom } : null; w.placed = !!w.nook; if (w.nook) w.to = w.nook; w.zoom = 1; } else { w.nook = w.placed ? w.to : null; w.placed = !!w.main; w.zoom = w.main?.zoom ?? 1; if (w.main) w.to = w.main.to; }
    w.mini = on; w.n.classList.toggle('nook', on);
  }
  /* Side by side while they stay readable. Windows the visitor has put somewhere are left alone, and new ones look for free space around them. */
  function arrange(top, low, bar, big) {
    const all = here(); if (!all.length) return; const recent = [...all].sort((a, b) => b.used - a.used), tiny = cosy(), beside = !tiny || H < 520, set = (w, x, y, k) => { mini(w, false); w.kTo = k; if (!w.placed) w.to = spot(x, y); };
    const loose = recent.filter((w) => w.mini || !w.placed), pinned = all.filter((w) => !loose.includes(w)), edge = H < 520 ? 118 : 178; let stay, m = tiny ? 16 : 16 + W * 0.035, x0 = m, x1 = W - m, y0 = top;
    const room = () => low - y0 - bar, row = (l) => Math.min(big, room() / Math.max(...l.map((w) => w.h)), (x1 - x0 - 28 * (l.length - 1)) / l.reduce((n, w) => n + w.w, 0));
    if (tiny) { stay = [recent[0]]; if (all.length > 1) { if (beside) { x0 = edge; x1 = W - 16; } else y0 += 100; } else if (H < 520) { x0 = 68; x1 = W - 68; } else { x0 = 8; x1 = W - 8; } }
    else if (!pinned.length) { let n = loose.length; for (; n > 1; n--) { x0 = n < loose.length ? edge + 20 : m; if (row(loose.slice(0, n)) >= 0.62) break; } if (n === 1 && loose.length > 1) x0 = edge; stay = loose.slice(0, n); }
    if (stay) { const line = all.filter((w) => stay.includes(w)), k = row(line); let x = (x0 + x1 - line.reduce((n, w) => n + w.w * k, 28 * (line.length - 1))) / 2; for (const w of line) { const kw = line.length === 1 ? k : Math.min(k * 1.12, room() / w.h, k); set(w, x + w.w * kw / 2, y0 + room() / 2, kw); x += w.w * kw + 28; } }
    else {
      stay = [...pinned]; const taken = pinned.map(rect); for (const w of pinned) mini(w, false);
      for (const w of loose) {
        const fit = Math.min(big, room() / w.h, (W - 32) / w.w); let best = null;
        for (const s of [1, 0.88, 0.76, 0.66]) { const k = fit * s, hw = w.w * k / 2, hh = w.h * k / 2; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 4; j++) { const x = 16 + hw + (W - 32 - hw * 2) * i / 16, y = y0 + hh + Math.max(0, room() - hh * 2) * j / 4, over = taken.reduce((n, t) => n + hits(t, [x, y, hw + 12, hh + 20]), 0) / (hw * hh * 4), cost = over * 12 + (1 - s) * 2 + Math.abs(j - 2) * 0.05 + Math.abs(x - W / 2) / W * 0.1; if (!best || cost < best.cost) best = { x, y, k, over, cost }; } }
        if (best.over > 0.02 && w !== recent[0]) continue; set(w, best.x, best.y, best.k); stay.push(w); taken.push(rect(w));
      }
    }
    let at = beside ? 0 : 16; const aside = all.filter((w) => !stay.includes(w)), sizes = aside.map((w) => (beside ? Math.min((edge - 26) / w.w, 104 / w.h) : Math.min(88 / w.h, 116 / w.w))); if (beside) at = Math.max(H < 520 ? 70 : top, (y0 + low - sizes.reduce((n, k, i) => n + k * aside[i].h + 14, -14)) / 2);
    aside.forEach((w, i) => { const k = sizes[i]; mini(w, true); w.kTo = k; if (!w.placed) w.to = beside ? spot((edge - 10) / 2 + 3, at + w.h * k / 2) : spot(at + w.w * k / 2, top + 44); at += (beside ? w.h : w.w) * k + 14; });
  }
  /* under the form, a finger's width below it, and both lifted if that would fall off the screen */
  function dock() { const c = wins.contact, s = -1 / c.to[2], gap = 38 * Math.max(1, c.kTo), y = (v) => H / 2 - v[1] * s * f, x = W / 2 + c.to[0] * s * f, half = c.h * c.kTo * c.zoom * s / 2, kh = keys.h * keys.kTo * keys.zoom * s; let cy = y(c.to), ky = cy + half + gap * s + kh / 2; const low = ky + kh / 2 - (H - 14); if (low > 0) { cy -= low; ky -= low; c.to = spot(x, cy, 1 / s); } keys.to = spot(x, ky, 1 / s); keys.placed = false; keys.docked = true; }
  /* Never let a window rest where it cannot be read or reached. */
  function keep(w, p, give = 0) {
    const d = clamp(-p[2], 0.72, 1.7), s = f / d, hw = w.w * w.kTo * w.zoom / d / 2, hh = w.h * w.kTo * w.zoom / d / 2 * (1 + Math.min(0.14, Math.abs(p[0]) * 0.2)), lx = Math.max(W / 2 - hw * 0.65, W / 2 - hw - 8 > 0 ? W / 2 - hw - 8 : 0) + give, top = (w === nav || isKeys() || !roof ? 10 : roof - 6) + hh * (hh * 2 > H - 90 ? 0.6 : 1), low = H - (high || w === nav || isKeys() || !nav.on || nav.placed ? 34 : nav.h * nav.kTo + 44) - hh * (hh * 2 > H - 90 ? 0.6 : 1);
    const x = clamp(p[0] / d * f, -lx, lx), y = clamp(H / 2 - p[1] / d * f, Math.min(top, low) - give, Math.max(top, low) + give); return [x / s, (H / 2 - y) / s, -d];
  }

  /* ---- typing */
  const form = views.contact.querySelector('form'), fields = [...form.querySelectorAll('input, textarea')], status = form.querySelector('[role=status]');
  form.addEventListener('submit', (e) => { const bad = fields.find((x) => !x.value.trim() || (x.name === 'user_email' && !/^\S+@\S+\.\S+$/.test(x.value.trim()))); if (!bad) { type(null); return; } e.preventDefault(); e.stopImmediatePropagation(); status.textContent = bad.name === 'user_email' && bad.value ? 'That email looks unfinished.' : `Add your ${{ user_name: 'name', user_email: 'email', message: 'message' }[bad.name]} first.`; type(bad); });
  sender(form); new MutationObserver(() => { if (wins.contact.on) layout(); }).observe(status, { childList: true });
  function type(x) { if (!x) { if (keys.on) { show(keys, false); keys.placed = false; if (form.contains(document.activeElement)) document.activeElement.blur(); layout(); } return; } if (document.activeElement !== x) x.focus({ preventScroll: true }); keys.node.aim(x); if (!keys.on) { front = wins.contact.at; keys.at = front; show(keys); if (wins.contact.placed && !wins.contact.moved) wins.contact.placed = false; layout(); } }
  function next(x) { const i = fields.indexOf(x); if (i < fields.length - 1) type(fields[i + 1]); else type(null); }
  form.addEventListener('focusin', (e) => { if (fields.includes(e.target)) type(e.target); });

  /* ---- choosing */
  function poke(b, byHand) {
    if (b.ownerDocument !== document) { if (b.matches('a[href]') && b.target === '_blank') leave(b); else b.click(); return; }
    if (b.matches('input, textarea')) { type(b); return; }
    if (b.matches('a[href]') && (byHand || !navigator.userActivation?.isActive)) { leave(b); return; }
    b.click();
  }
  /* Browsers only open a new tab for a real touch or click, so a pinch asks first and then goes there in this one. */
  const ask = hang('ask', el('<section class="glas ask3" aria-label="Leave AR"><h2></h2><p>This closes AR.</p><div class="row3"><button type="button" class="pill" data-hit data-stay>Stay</button><button type="button" class="pill lit" data-hit data-go>Open</button></div></section>'), { bar: false }); let going = '';
  function leave(a) { going = a.href; ask.node.querySelector('h2').textContent = `Open ${new URL(going).hostname.replace('www.', '')}?`; ask.placed = false; ask.at = heading(); show(ask); layout(); ask.since = performance.now(); }
  box.addEventListener('click', (e) => {
    if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.dataset.open) { open(b.dataset.open); did('choose'); } else if (b.dataset.front) open(b.dataset.front); else if (b.dataset.read3) { wins.browser.node.go(b.dataset.read3); open('browser'); } else if ('shut' in b.dataset) shut(wins[b.closest('.win').dataset.win]); else if ('stay' in b.dataset) { show(ask, false); layout(); } else if ('go' in b.dataset) { const to = going; close(); location.assign(to); } else if ('mine' in b.dataset) { wanted = 'contact'; ready(true); } else if ('now' in b.dataset) ready(true);
  }, true);

  /* What a pointer is on: the exact thing, or the nearest one within reach. */
  function under(x, y, slack, was) {
    const kw = !ask.on && slack && knobAt(x, y); if (kw) return { b: kw.knob, w: kw };
    const top = document.elementFromPoint(clamp(x, 1, W - 1), clamp(y, 1, H - 1)), hit = top?.closest?.('[data-hit]'), win = top?.closest?.('.win'); if (hit && box.contains(hit)) return { b: hit, w: wins[win?.dataset.win] };
    if (top?.tagName === 'IFRAME') { const w = wins[win.dataset.win], b = top.contentDocument?.elementFromPoint(...local(w, top, x, y))?.closest('a[href], button, [role=tab], [role=switch]'); return { b: b && !b.disabled ? b : null, w }; }
    let best = null, near = slack; const from = win ? [wins[win.dataset.win]] : Object.values(wins).filter((w) => vis(w) && !w.out); for (const w of from) { if (ask.on && w !== ask) continue; for (const b of w.n.querySelectorAll('[data-hit]')) { const r = b.getBoundingClientRect(); if (!r.width || (w.mini && !b.matches('.lift'))) continue; const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) - (b === was ? 8 : 0); if (d < near) { near = d; best = { b, w }; } } }
    return best ?? (win ? { b: null, w: wins[win.dataset.win] } : null);
  }

  /* a point on the screen, as a point inside something that hangs in the room */
  function local(w, node, x, y) {
    const d = spin(view, [(x - W / 2) / f, -(y - H / 2) / f, -1]), n = spin(w.Q, [0, 0, 1]), t = (w.P[0] * n[0] + w.P[1] * n[1] + w.P[2] * n[2]) / (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), o = spin(conj(w.Q), d.map((v, i) => v * t - w.P[i])), k = f / w.kNow; let l = w.w / 2 + o[0] * k, u = w.h / 2 - o[1] * k;
    for (let e = node; e && e !== w.n; e = e.offsetParent) { l -= e.offsetLeft; u -= e.offsetTop; } return [l, u];
  }

  /* ---- reading: a pinch, a finger or a drag moves the page and it glides to a stop. The knob beside it does the same, steadier. */
  const flows = new Map(), can = (e) => e && (e.tagName === 'IFRAME' || e.scrollHeight > e.clientHeight + 4), pages = (w) => (w && vis(w) && !w.mini ? [...w.n.querySelectorAll('[data-scroll]')].find(can) : null);
  const pageAt = (x, y) => { const e = document.elementFromPoint(clamp(x, 1, W - 1), clamp(y, 1, H - 1))?.closest?.('[data-scroll]'); return can(e) ? e : null; };
  const push = (e, d) => { const o = flows.get(e) ?? { owe: 0, v: 0, rem: 0 }; o.owe += d; flows.set(e, o); };
  function glide(dt) {
    for (const [e, o] of flows) {
      const held = [...grips.values()].some((g) => g.flowing && g.page === e); let pay = o.owe * soft(dt, 24); o.owe -= pay; if (held) o.v += (pay / dt - o.v) * soft(dt, 14); else { pay += o.v * dt; o.v *= Math.exp(-dt * 3); }
      o.rem += pay; const n = Math.trunc(o.rem); o.rem -= n; if (n) { if (e.tagName === 'IFRAME') e.contentWindow?.scrollBy({ top: n, behavior: 'instant' }); else e.scrollTop += n; } if (!e.isConnected || (!held && Math.abs(o.v) < 6 && Math.abs(o.owe) < 0.5)) flows.delete(e);
    }
  }
  /* A glass knob at the side of anything that scrolls. It shows when you point at the page or near it; hold it and pull. */
  const extent = (e) => { const d = e.tagName === 'IFRAME' ? e.contentDocument?.scrollingElement : e; return d ? [d.scrollTop, Math.max(0, d.scrollHeight - d.clientHeight)] : [0, 0]; }, KNOB = 76;
  let mouse = null;
  function knobs(dt, now) {
    const points = hands.list.map((h) => [h.x, h.y]); if (mouse) points.push(mouse);
    for (const w of mains()) {
      if (w.out) { w.knob?.classList.remove('near'); continue; } const e = pages(w), g = [...grips.values()].find((o) => o.knob && o.w === w); let k = w.knob; if (!e) { k?.classList.remove('near'); continue; } const [at, max] = extent(e); if (max < 8) { k?.classList.remove('near'); continue; }
      if (!k) { k = w.knob = el('<button type="button" class="knob" data-hit tabindex="-1" aria-hidden="true"><i></i></button>'); w.n.append(k); }
      if (g) { const dy = g.y - g.ky; if (Math.abs(dy) > (g.byHand ? 2.5 : 0)) g.ky += dy - Math.sign(dy) * (g.byHand ? 2.5 : 0); g.now += (clamp(g.top + (g.ky - g.y0) / g.run * max, 0, max) - g.now) * soft(dt, g.byHand ? 11 : 40); const t = Math.round(g.now); if (t !== at) { if (e.tagName === 'IFRAME') e.contentWindow.scrollTo({ top: t, behavior: 'instant' }); else e.scrollTop = t; } }
      if (at !== k.at) { if (k.at !== undefined && k.of === e) k.until = now + 900; k.at = at; k.of = e; }
      const r = e.getBoundingClientRect(), m = 64, near = !!g || now < k.until || points.some(([x, y]) => x > r.left - m / 2 && x < r.right + m && y > r.top - m / 2 && y < r.bottom + m / 2) || (box.classList.contains('reading') && w === wins.browser); k.classList.toggle('near', near); k.classList.toggle('held', !!g); if (!near) continue;
      let x = e.offsetWidth, y = 10; for (let n = e; n && n !== w.n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } const h = e.offsetHeight - 20 - KNOB, t = `translate(${x - 34}px,${(y + at / max * h).toFixed(1)}px)`; k.run = h * r.height / e.offsetHeight; if (k.style.transform !== t) k.style.transform = t;
    }
  }
  /* a hand points less exactly than a mouse, so the knob reaches out a little */
  const knobAt = (x, y) => mains().find((w) => w.knob?.classList.contains('near') && !w.mini && (() => { const r = w.knob.getBoundingClientRect(); return Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) < 22; })());

  /* ---- holding */
  const grips = new Map(); let dragged = false;
  const toRoom = (x, y, d) => spin(view, [(x - W / 2) / f * d, -(y - H / 2) / f * d, -d]);
  function hold(g, w) {
    const mate = [...grips.values()].find((o) => o !== g && o.w === w && o.drag); g.w = w; g.drag = true; w.held = (w.held ?? 0) + 1; w.z = ++layer; g.d = -spin(conj(view), w.P)[2]; g.s = g.size; const a = toRoom(g.x, g.y, g.d); g.off = spin(conj(view), w.P.map((v, i) => v - a[i]));
    if (eye && w.mini) { mini(w, false); w.main = w.nook = null; w.kTo = Math.min(1, H * 0.7 / w.h, W * 0.66 / w.w); } w.docked = false; w.start = [...w.to];
    if (mate) { g.mate = mate; g.gap = Math.max(60, Math.hypot(g.x - mate.x, g.y - mate.y)); g.zoom = w.zoom; } g.b?.classList.remove('down'); g.b = null;
  }
  function pull(g) {
    const w = g.w; if (g.mate) { if (!grips.has(g.mate.id)) { g.mate = null; } else { w.zoom = clamp(g.zoom * Math.hypot(g.x - g.mate.x, g.y - g.mate.y) / g.gap, 0.7, 1.5); did('size'); return; } } else if ([...grips.values()].some((o) => o.mate === g)) return;
    /* Bring the hand clearly nearer or further to move the window in depth. Small changes are ignored, so it does not wander. */
    const r = Math.log(g.s / Math.max(1, g.size)), push = Math.sign(r) * Math.max(0, Math.abs(r) - 0.14), d = clamp(g.d * Math.exp(push), 0.72, 1.7), a = toRoom(g.x, g.y, d); const off = spin(view, g.off), t = a.map((v, i) => v + off[i]); w.placed = w.moved = true;
    /* what is held comes along when the phone turns, and stays where it is let go */
    if (eye && !follows(w)) { onto(w, heading()); w.free = true; } w.to = keep(w, spin(conj(w.at), t), 46);
  }
  function press(id, x, y, size, byHand, at) {
    const g = { id, x, y, x0: x, y0: y, size, byHand, w: null, b: null }; grips.set(id, g); if (at?.w) { if (MAIN.includes(at.w.name) && !at.w.mini) use(at.w); else at.w.z = ++layer; g.page = at.w.mini ? null : pageAt(x, y); if (g.page) flows.delete(g.page); } if (at?.b?.matches('.knob')) { const [top] = extent(g.page = pages(at.w)); flows.delete(g.page); Object.assign(g, { knob: true, w: at.w, b: null, top, now: top, ky: y, run: at.b.run || 200 }); } else if (at?.b && !at.b.disabled) { g.b = at.b; g.w = at.w; g.b.classList.add('down'); if (g.b.dataset.key && byHand) keys.node.hold(g.b.dataset.key); if ('scrub' in g.b.dataset) g.b.scrub(x); }
    else if (at?.w) { if (byHand && !g.page) hold(g, at.w); else g.w = at.w; } else if (playing && play?.over(x, y, byHand ? 60 : 24) && !play.grip) { g.ball = true; play.grab(g); } else if (!at?.w && !at?.b && spins()) { g.spin = true; g.sx = x; g.free = false; drift = 0; } return g;
  }
  function move(g, x, y, size) {
    g.x = x; g.y = y; g.size = size; if (g.ball || g.knob) return; if (g.spin) { if (!g.free && Math.abs(x - g.x0) > (g.byHand ? 26 : 6)) { g.free = true; g.sx = x; } return; } if (g.drag) { pull(g); return; } if (g.flowing) { push(g.page, g.ly - y); g.ly = y; return; } if (!g.w) return; if (g.b && 'scrub' in g.b.dataset) { g.b.scrub(x); return; }
    if (g.page) { if (Math.abs(y - g.y0) > (g.byHand ? 20 : 8)) { g.flowing = true; g.ly = y; g.b?.classList.remove('down'); g.b = null; did('scroll'); } return; }
    if (Math.hypot(x - g.x0, y - g.y0) > (g.b?.dataset.key ? 60 : g.byHand ? 34 : 9)) { keys.node.free(); hold(g, g.w); }
  }
  function lift(id, lost) {
    const g = grips.get(id); if (!g) return; grips.delete(id); keys.node.free(); if (g.ball) { play.drop(); return; } if (g.spin) { if (lost || calm) drift = 0; return; } if (g.knob) { if (Math.abs(g.y - g.y0) > 12) did('scroll'); return; } if (g.flowing) return;
    if (g.drag) { const w = g.w; w.held--; if (!w.held) { w.to = keep(w, w.to); if (eye && !follows(w)) { if (w === keys) onto(w, wins.contact.at); else { const d = spin(conj(front), spin(w.at, w.to)); if (d[2] < 0 && Math.atan2(Math.hypot(d[0], d[1]), -d[2]) < 0.8) onto(w, front); if (w === wins.contact && keys.on) onto(keys, w.at); } } if (w === keys && Math.hypot(...rest(keys).map((v, i) => v - w.to[i])) * f < 90) dock(); else if (w === wins.contact && keys.on && !keys.placed) dock(); else if (w === keys || w === wins.contact) level2(w); did('move'); } return; }
    if (g.b) { if (g.w === ask && performance.now() - ask.since < 700) lost = true; g.b.classList.remove('down'); if (!lost && g.byHand && g.b.isConnected) { poke(g.b, true); did('choose'); } }
  }
  const rest = () => { const [a, b, c, d] = [keys.to, keys.placed, wins.contact.to, keys.docked]; dock(); const r = keys.to; keys.to = a; keys.placed = b; wins.contact.to = c; keys.docked = d; return r; };
  /* Two open windows never rest on top of each other. */
  function level2(w) { const o = w === keys ? wins.contact : keys; if (!keys.on || !o.on) return; const [ax, ay, aw, ah] = rect(w), [bx, by, bw, bh] = rect(o), y = ah + bh + 34 - Math.abs(ay - by), x = aw + bw + 16 - Math.abs(ax - bx); if (x <= 0 || y <= 0) return; const d = -w.to[2], side = x < y ? spot(ax + (Math.sign(ax - bx) || 1) * x, ay, d) : spot(ax, ay + (Math.sign(ay - by) || 1) * y, d); w.to = keep(w, side); }

  const surface = box;
  box.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = [e.clientX, e.clientY]; });
  surface.addEventListener('pointerdown', (e) => { if (e.target.closest('.knob')) { e.preventDefault(); e.target.closest('.knob').setPointerCapture(e.pointerId); } if (e.button || e.target.closest('.top')) return; dragged = false; const b = e.target.closest('[data-hit]'), n = e.target.closest('.win'); press(`p${e.pointerId}`, e.clientX, e.clientY, 100, false, n ? { b, w: wins[n.dataset.win] } : null); });
  addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  function onMove(e) { const g = grips.get(`p${e.pointerId}`); if (g) { const was = g.drag; move(g, e.clientX, e.clientY, g.size); if (g.drag && !was) box.classList.add('moving'); } }
  function onUp(e) { const g = grips.get(`p${e.pointerId}`); if (!g) return; dragged = !!(g.drag || g.flowing || g.knob || g.free); lift(g.id, e.type === 'pointercancel'); box.classList.remove('moving'); if (dragged) setTimeout(() => { dragged = false; }, 60); }
  box.addEventListener('wheel', (e) => { if (can(e.target.closest?.('[data-scroll]'))) return; e.preventDefault(); const n = e.target.closest?.('.win'), w = n && wins[n.dataset.win]; if (!w && spins() && Math.abs(e.deltaX) > Math.abs(e.deltaY)) { drift = 0; swing(-e.deltaX / f); return; } if (w) { w.zoom = clamp(w.zoom * Math.exp(-e.deltaY * 0.0012), 0.7, 1.5); if (!w.free) w.to = keep(w, w.to); } }, { passive: false });
  box.addEventListener('dragstart', (e) => e.preventDefault());

  /* over a page, the browser's own cursor takes over */
  box.addEventListener('mouseover', (e) => box.classList.toggle('reading', e.target.tagName === 'IFRAME')); box.addEventListener('out', () => back1());

  /* ---- a line of help, only until it has been done once */
  let started = false, done = new Set(), note = null, noteTo = 0;
  const steps = () => (tracking ? [...(done.has('hand') && mains().some((w) => w.knob?.classList.contains('near')) ? [['scroll', 'Pinch the round knob and pull it to scroll']] : []), ['hand', back() ? 'Reach out in front of you' : 'Raise your hand'], ['choose', 'Point, then pinch to choose'], ['move', 'Hold a pinch to move'], ...(handheld ? (eye ? [['turn', 'Turn around. There is room all around you']] : []) : [['spin', 'Pinch an empty spot and pull sideways to look around']])] : []);
  const tell = () => { const t = !started ? null : note && performance.now() < noteTo ? note : steps().find(([k]) => !done.has(k))?.[1]; say.hidden = !t; if (t && say.textContent !== t) say.textContent = t; };
  const flash = (t, s = 4) => { note = t; noteTo = performance.now() + s * 1000; tell(); }; const did = (k) => { if (!done.has(k)) { done.add(k); tell(); } };

  /* ---- waiting: one line about what this could be for the visitor, and one line filling up */
  const load = hang('load', el(`<section class="glas load3" aria-label="Loading"><h2>Your product could be here.</h2><div class="fill" aria-hidden="true"><i></i></div><p class="state" role="status">Starting the camera</p><button type="button" data-hit data-mine>Build one for me</button><button type="button" data-hit data-now hidden>Skip</button></section>`), { bar: false });
  const state = load.node.querySelector('.state'), fill = load.node.querySelector('.fill i'), skip = load.node.querySelector('[data-now]'); let progress = 0, shown = 0, began = 0;
  function wait(now, dt) {
    if (!load.on || started) return; const t = (now - began) / 1000; shown += (progress - shown) * soft(dt, 5); fill.style.transform = `scaleX(${shown.toFixed(4)})`;
    if (t > 8 && skip.hidden) { skip.hidden = false; layout(); } if (warm && t > 2.4 && shown > 0.985) ready();
  }
  function ready(early) { if (started) return; started = true; show(load, false); if (eye) { front = heading(); nav.at = front; } if (early && !tracking && cam) flash('Hands are still loading. Tap for now.', 5); if (still) flash('Motion is off, so windows move with the phone.', 5); open(wanted ?? 'platoria'); tell(); }

  /* ---- basketball */
  async function startPlay() { if (play) return; try { const { Play } = await import('./play.js'); if (!live || play) return; play = new Play($('.three'), small); play.on = (n) => flash(n === 1 ? 'In!' : `${n} in`, 1.8); fit(); } catch { flash('This browser cannot show 3D.'); } }

  /* ---- size */
  /* Phones use AR sideways only. While one is upright everything waits behind a short note, laid out for sideways, so nothing is lost on the way. iPads and an open Duo can be held either way. */
  const phone = handheld && Math.min(window.screen.width, window.screen.height) < 600, asker = el('<section class="glas turn3" role="status" hidden><svg viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="8" width="24" height="48" rx="6"/><path d="M29 50h6"/></svg><h2>Turn your phone sideways</h2><p>Not turning? Switch off rotation lock.</p></section>'); if (phone) box.append(asker);
  function fit() { W = box.clientWidth; H = box.clientHeight; if (!W) return; const was = upright; upright = phone && H > W; if (upright) [W, H] = [H, W]; else if (was && !settled) { settled = true; steady = performance.now() + 700; } if (was !== upright) { asker.hidden = !upright; box.classList.toggle('upright', upright); for (const id of [...grips.keys()]) lift(id, true); } const d = Math.min(devicePixelRatio || 1, touch ? 1.5 : 2), a = W / H, half = Math.tan(24 * Math.PI / 180); fov = 2 * Math.atan(a >= 1 ? half : Math.min(half / a, 0.78)); f = H / 2 / Math.tan(fov / 2); if (handheld && cam && video.videoWidth) { /* the windows have to turn exactly as fast as the picture: rear cameras see about 66 degrees along their long side */ const vw = video.videoWidth, vh = video.videoHeight; f = Math.max(vw, vh) * Math.max(W / vw, H / vh) / 2 / Math.tan(33 * Math.PI / 180); fov = 2 * Math.atan(H / 2 / f); } play?.resize(W, H, d, fov); aim(); layout(); }
  function aim() { const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh); play?.aim(cam ? W / (vw * k) : 1, cam ? H / (vh * k) : 1, mirror ? -1 : 1); }
  const watch = new ResizeObserver(fit); watch.observe(box); fit();

  /* ---- no camera: a living room to work in instead. The room itself never moves. */
  let den = null, still = false;
  function indoors() {
    if (den || !content.den) return; den = el(`<img class="den3" src="${content.den}" alt="">`); box.prepend(den);
    den.decode().then(() => { if (!live) return; box.classList.add('home'); const k = Math.max(512 / den.naturalWidth, 288 / den.naturalHeight), w = den.naturalWidth * k, h = den.naturalHeight * k; brush.drawImage(den, (512 - w) / 2, (288 - h) / 2, w, h); if (play) play.room.needsUpdate = true; bright = 0.5; }, () => {});
  }

  /* ---- camera */
  const other = touch ? 'Your fingers work too.' : 'Your mouse works too.', WHY = { NotAllowedError: 'Camera is off.', NotFoundError: 'No camera here.', OverconstrainedError: 'No rear camera here.', NotReadableError: 'Another app has the camera.' };
  async function useCamera(want) {
    try {
      const s = await want; if (!live) { s.getTracks().forEach((t) => t.stop()); return; } cam = s;
      const set = s.getVideoTracks()[0].getSettings?.() ?? {}; /* phones and iPads only ever use the rear camera */ if (handheld && set.facingMode === 'user') { s.getTracks().forEach((t) => t.stop()); throw Object.assign(Error('front'), { name: 'OverconstrainedError' }); } mirror = !handheld; box.classList.toggle('mirror', mirror);
      video.srcObject = s; video.onloadedmetadata = video.onresize = () => live && fit(); await video.play().catch(() => {}); if (!live) return; fit(); box.classList.add('seeing'); startHands();
    } catch (e) { if (live) { indoors(); ready(true); flash(`${WHY[e.name] ?? 'The camera did not start.'} ${other}`, 5); } }
  }

  /* ---- hands */
  function startHands() {
    /* iPhone and iPad can stall for a long time preparing the graphics version, so they use the processor */
    worker = new Worker(new URL('./hands.worker.js', import.meta.url), { type: 'module' });
    const lost = () => { if (!live) return; tracking = false; worker?.terminate(); worker = null; ready(true); flash(`Hand tracking did not load. ${other}`, 5); };
    worker.onerror = lost;
    worker.onmessage = ({ data }) => {
      if (!live) return;
      if (data.load !== undefined && !tracking) { progress = data.load * 0.9; state.textContent = 'Learning to see your hands'; }
      if (data.ready) { tracking = true; progress = 0.95; state.textContent = 'Almost there'; box.dataset.tracking = data.ready; tell(); }
      if (data.fail && (!tracking || data.over)) lost();
      if ('face' in data) seeFace(data.face);
      if (data.hands) { busy = false; if (!warm) { warm = true; progress = 1; state.textContent = 'Ready'; } read(data.hands); }
    };
    const file = (n) => new URL(`${import.meta.env.BASE_URL}ar/${n}`, document.baseURI).href; worker.postMessage({ start: { engine: file('engine.zst'), full: file('engine-full.gz'), model: file('hands.zst'), bytes: BYTES, gpu: !apple, sure: back() ? 0.4 : 0.55, hands: handheld ? 1 : 2, face: handheld ? null : file('face.tflite') } });
  }
  /* How far the pointer travels for a hand's movement, so every corner can be reached without the hand leaving the picture.
     Rear camera: the hand comes up from below, so the lower part of the picture has to reach the nav bar.
     Front camera: a face says where the visitor sits and how far away. Their comfortable space, below and beside the face, becomes the whole screen. */
  let reach = handheld ? { x: 0.5, y: 0.42, gx: 1.25, gy: 1.45 } : { x: 0.5, y: 0.56, gx: 1.25, gy: 1.25 };
  const mapped = (x, y) => [W / 2 + (x - W * reach.x) * reach.gx, H / 2 + (y - H * reach.y) * reach.gy];
  function seeFace(b) {
    if (!b || handheld || hands.list.length) return; const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh), size = b[2] * vw * k, x = W / 2 - (b[0] + b[2] / 2 - 0.5) * vw * k, y = H / 2 + (b[1] + b[3] / 2 - 0.5) * vh * k; if (size < 24) return;
    const to = { x: clamp(0.5 + (x / W - 0.5) * 0.7, 0.32, 0.68), y: clamp((y + size * 1.3) / H, 0.46, 0.64), gx: clamp(W / 2 / (size * 2.4), 1.15, 2.1), gy: clamp(H / 2 / (size * 1.5), 1.15, 2.1) }, a = box.dataset.face ? 0.4 : 1; box.dataset.face = ''; reach = Object.fromEntries(Object.keys(to).map((n) => [n, reach[n] + (to[n] - reach[n]) * a]));
  }
  function read(list) {
    if (upright) list = [];
    const vw = video.videoWidth || 16, vh = video.videoHeight || 9, k = Math.max(W / vw, H / vh), m = mirror ? -1 : 1;
    hands.update(list.map(({ image, world: w }) => ({ pts: image.map(([x, y, z]) => [W / 2 + (x - 0.5) * vw * k * m, H / 2 + (y - 0.5) * vh * k, z * vw * k]), world: w.map(([x, y, z]) => [x * m, y, z]) })), performance.now() / 1000, back(), mapped);
    if (list.length && started) did('hand');
  }
  /* On iPhone and iPad the video itself can stay invisible while its frames arrive (hands were tracked over an empty room), so there each frame is drawn onto a canvas, the same way the tracker gets them. */
  const sight = $('.sight'), paint = apple ? sight.getContext('2d') : null; let drawn = -1, clear = 0; if (!apple) sight.remove();
  function see() {
    if (!paint || !cam || video.readyState < 2 || !video.videoWidth || video.currentTime === drawn) return; drawn = video.currentTime;
    const w = video.videoWidth, h = video.videoHeight; if (sight.width !== w || sight.height !== h) { sight.width = w; sight.height = h; } clear = calm ? 1 : Math.min(1, clear + 0.06); paint.globalAlpha = clear; paint.drawImage(video, 0, 0, w, h);
  }
  function look() {
    if (!cam || video.readyState < 2 || video.currentTime === shot || (busy && tracking)) return; shot = video.currentTime;
    const long = 512 / Math.max(video.videoWidth, video.videoHeight), w = Math.round(video.videoWidth * long), h = Math.round(video.videoHeight * long); if (small.height !== h || small.width !== w) { small.width = w; small.height = h; play?.room.dispose(); } brush.drawImage(video, 0, 0, w, h); if (playing && play) play.room.needsUpdate = true;
    if (tracking) { busy = true; createImageBitmap(small).then((x) => worker?.postMessage({ frame: x }, [x]), () => { busy = false; }); }
    const now = performance.now(); /* a passing hand must not change the glass, so the light is only read when none is in view */ if (now - lightAt > 500 && (!hands.list.length || !lightAt)) { lightAt = now; dim.drawImage(small, 0, 0, 8, 8); const p = dim.getImageData(0, 0, 8, 8).data; let s = 0; for (let i = 0; i < 256; i += 4) s += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; bright = s / 64 / 255; }
  }

  const marks = new Map();
  function feel(dt) {
    hands.sweep(performance.now() / 1000); const hot = new Set();
    for (const h of hands.list) {
      const id = `h${h.id}`;
      const g = grips.get(id); const fresh = h.read !== h.seen; h.read = h.seen; if (fresh && (!g || g.b)) h.at = under(h.x, h.y, 34, h.at?.b); h.sx = (h.sx ?? h.x) + (h.x - (h.sx ?? h.x)) * soft(dt, 30); h.sy = (h.sy ?? h.y) + (h.y - (h.sy ?? h.y)) * soft(dt, 30);
      if (h.pinch && !g && !h.was) { const [, x, y] = h.past[0]; press(id, h.x, h.y, h.size, true, under(x, y, 34, h.at?.b)); } else if (h.pinch && g) move(g, h.x, h.y, h.size); else if (!h.pinch && g) lift(id); h.was = h.pinch;
      if (h.at?.b && !grips.get(id)?.drag) hot.add(h.at.b); if (h.at?.b?.dataset && 'scrub' in h.at.b.dataset) h.at.b.scrub(h.x);
      let m = marks.get(id); if (!m) { m = el('<i></i>'); dots.append(m); marks.set(id, m); } const o = clamp((h.tight - 0.25) / 0.6, 0, 1); m.style.transform = `translate(${h.sx.toFixed(1)}px,${h.sy.toFixed(1)}px) scale(${h.pinch ? 0.55 : 0.8 + o * 0.35})`; m.classList.toggle('on', h.pinch);
    }
    for (const id of [...grips.keys()]) if (id[0] === 'h' && !hands.list.some((h) => `h${h.id}` === id)) lift(id, true);
    for (const [id, m] of marks) if (!hands.list.some((h) => `h${h.id}` === id)) { m.remove(); marks.delete(id); }
    for (const b of lit) if (!hot.has(b)) b.classList.remove('hot'); for (const b of hot) b.classList.add('hot'); lit = hot;
    if (play) play.hot += ((playing && (play.grip || hands.list.some((h) => play.over(h.x, h.y, 60))) ? 1 : 0) - play.hot) * 0.2;
  }

  /* ---- looking around with the phone: the room stays still. Only the nav bar comes along, once you have clearly turned. */
  const onTurn = (e) => { if (e.alpha === null || e.beta === null) return; eye = eyeOf(e, screen.orientation?.angle ?? window.orientation ?? 0); };
  if (touch) Promise.resolve(motion).then((ok) => { if (!live) return; if (ok !== 'denied') addEventListener('deviceorientation', onTurn); else if (cam || stream) still = true; }, () => {});
  /* On a computer the screen stays put, so the space is turned instead: pinch where nothing is and pull sideways. It follows the hand and glides to a stop. */
  const spins = () => !handheld && !!cam && started && !ask.on;
  function swing(by) { yaw += by; base ??= ME; first ??= front; eye = about(1, yaw); if (Math.abs(yaw) > 0.5) did('spin'); }
  function spinning(dt) {
    const g = [...grips.values()].find((o) => o.spin); if (g) { if (!g.free) return; const go = (g.x - g.sx) * soft(dt, g.byHand ? 20 : 60); g.sx += go; const by = go / f * (g.byHand ? 1.5 : 1.15); drift += (clamp(by / dt, -4, 4) - drift) * soft(dt, 14); if (by) swing(by); }
    else if (Math.abs(drift) > 0.02) { swing(drift * dt); drift *= Math.exp(-dt * 2.6); } else drift = 0;
  }
  function steer(dt) {
    if (spins()) spinning(dt); if (!eye || !cam) { view = ME; return; }
    if (!base) { const [x, , z] = spin(eye, [0, 0, -1]); base = conj(about(1, Math.atan2(-x, -z))); view = mul(base, eye); } else view = slerp(view, mul(base, eye), soft(dt, 26));
    const h = heading(); /* the phone needs a moment after its first turn before its direction can be trusted */ if (!first || performance.now() < steady) { const old = front; first = front = h; for (const w of Object.values(wins)) if (w.at === old || follows(w)) w.at = front; if (court === old) court = front; }
    if (!done.has('turn') && done.has('move') && handheld && angle(h, front) > 0.7) did('turn');
    const d = spin(conj(nav.at), spin(h, [0, 0, -1])), yaw = Math.abs(Math.atan2(d[0], -d[2])), tilt = Math.abs(Math.asin(clamp(d[1], -1, 1))); if (yaw > 0.42 || tilt > 0.2) turning = true; if (yaw < 0.012 && tilt < 0.012) turning = false;
    if (turning && ![...grips.values()].some((g) => g.drag && follows(g.w))) { const at = slerp(nav.at, h, soft(dt, 5)); for (const w of [nav, wins.load, wins.ask]) w.at = at; }
    for (const g of grips.values()) if (g.drag && !g.byHand) pull(g);
  }
  /* Is any of it in front of the camera? What is not, is not drawn at all. */
  function seen(w, P, Q) {
    const c = conj(view), hw = w.w * w.kNow / f / 2, hh = w.h * w.kNow / f / 2, pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => { const o = spin(Q, [x, y, 0]); return spin(c, P.map((v, i) => v + o[i])); }); if (pts.some((p) => p[2] > -0.12)) return false;
    const xs = pts.map((p) => p[0] / -p[2] * f), ys = pts.map((p) => p[1] / -p[2] * f), m = 60; return Math.min(...xs) < W / 2 + m && Math.max(...xs) > -W / 2 - m && Math.min(...ys) < H / 2 + m && Math.max(...ys) > -H / 2 - m;
  }
  /* Something open but out of sight leaves a small round marker on the side to turn to. Pressing it brings the window here. */
  const chips = new Map(), lostHoop = () => { if (!eye || !playing) return false; const d = spin(conj(view), spin(court, [0, 0, -1])); return Math.atan2(Math.hypot(d[0], d[1]), -d[2]) > 0.95; };
  function point() {
    const out = eye && started && !upright ? [...mains().filter((w) => vis(w) && w.out && !w.held).map((w) => [w.name, w.P]), ...(lostHoop() ? [['play', spin(court, [0, 0, -1])]] : [])] : [], names = new Set(out.map(([n]) => n));
    for (const [n, c] of chips) if (!names.has(n)) { c.remove(); chips.delete(n); }
    for (const [n, P] of out) { const side = spin(conj(heading()), P)[0] < 0 ? 'left' : 'right'; let c = chips.get(n); if (!c) { c = el(`<button type="button" class="round chip" data-hit data-open="${n}" aria-label="Bring ${n === 'browser' ? 'the case study' : n} here">${n === 'about' ? `<img src="${content.me}" alt="">` : ICON[n === 'browser' ? 'work' : n]}</button>`); chips.set(n, c); } const to = edges[side]; if (c.parentNode !== to) to.append(c); }
  }
  const edges = { left: el('<div class="edge"></div>'), right: el('<div class="edge right"></div>') }; box.append(edges.left, edges.right);

  function place(dt) {
    for (const w of Object.values(wins)) {
      const on = vis(w); if (!on && w.show < 0.01) { if (!w.n.hidden) w.n.hidden = true; continue; } if (w.fresh) { w.fresh = false; w.p = [...w.to]; w.k = w.kTo; w.show = calm ? 1 : 0; }
      w.show += ((on ? 1 : 0) - w.show) * soft(dt, on ? 7 : 14); const s = soft(dt, w.held ? 20 : 8); w.p = w.p.map((v, i) => v + (w.to[i] - v) * s); w.k += (w.kTo * w.zoom - w.k) * soft(dt, 10);
      const [x, y, z] = w.p, q = mul(about(1, -Math.atan2(x, -z) * 0.5), about(0, Math.atan2(y, -z) * 0.35)); w.P = spin(w.at, w.p); const goal = mul(w.at, q); w.Q = eye && w.show > 0.4 ? slerp(w.Q, goal, soft(dt, 14)) : goal; w.kNow = w.k * (0.94 + 0.06 * w.show); if (eye) { const o = !seen(w, w.P, w.Q); if (o !== !!w.out) { w.out = o; w.n.style.visibility = o ? 'hidden' : ''; } if (o) continue; } const m = matrix(w.P, w.Q, view, W, H, f, w.w, w.h, w.kNow); if (w.m !== m) w.n.style.transform = w.m = m; const fade = w.show > 0.995 ? '' : w.show.toFixed(3); if (w.fade !== fade) { w.fade = fade; for (const c of w.n.children) c.style.opacity = fade; } const zi = w === ask ? 9000 : w === nav ? 8000 : w.z, lit = `${Math.round(50 - x * 60)}%`; if (w.zi !== zi) w.n.style.zIndex = w.zi = zi; if (w.lit !== lit) w.n.style.setProperty('--lit', w.lit = lit); w.n.classList.toggle('held', !!w.held);
    }
  }
  function tick(now) {
    if (!live) return; requestAnimationFrame(tick); const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; see(); look(); steer(dt); feel(dt); glide(dt); knobs(dt, now); place(dt); point(); wait(now, dt); if (playing && play) { play.light = 0.5 + room; play.step(dt, now / 1000, mul(conj(court), view)); }
    if (Math.abs(room - bright) > 0.004) { room += (bright - room) * soft(dt, 2); const v = (0.95 - 0.5 * clamp((room - 0.12) / 0.55, 0, 1)).toFixed(2); if (v !== dimmed) box.style.setProperty('--dim', dimmed = v); } if (note && now > noteTo) { note = null; tell(); }
  }

  const away = () => { if (document.hidden) close(); };
  function close() {
    if (!live) return; live = false; cam?.getTracks().forEach((t) => t.stop()); video.srcObject = null; worker?.terminate(); watch.disconnect(); keys.node.free(); removeEventListener('deviceorientation', onTurn); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); document.removeEventListener('visibilitychange', away);
    if (frost) document.body.append(frost); play?.end(); if (box.open) box.close(); box.remove(); onClose?.();
  }
  function back1() { if (ask.on) { show(ask, false); layout(); } else if (keys.on) type(null); else close(); }
  $('[data-x]').onclick = close; box.addEventListener('cancel', (e) => { e.preventDefault(); back1(); }); document.addEventListener('visibilitychange', away);
  document.fonts?.ready.then(() => live && layout());
  if (stream) { began = performance.now(); show(load); layout(); useCamera(stream); } else { indoors(); ready(true); } requestAnimationFrame(tick);
  if (import.meta.env.DEV) window.__room = { get reach() { return reach; }, seeFace, open, mains, local, rect, wins, hands, read, get yaw() { return yaw; }, get front() { return front; }, heading, get W() { return W; }, where: (n) => { const v = spin(conj(view), wins[n].P); return [W / 2 - v[0] / v[2] * f, H / 2 + v[1] / v[2] * f]; }, get f() { return f; }, chips, press, move, lift, under, get playing() { return playing; }, grips, close, done, get play() { return play; }, get view() { return view; }, set eye(v) { eye = v; cam ??= { getTracks: () => [] }; handheld = true; }, fake: (rear) => { tracking = true; handheld = !!rear; mirror = false; if (rear) reach = { x: 0.5, y: 0.42, gx: 1.25, gy: 1.45 }; tell(); } };
  return { close };
}
