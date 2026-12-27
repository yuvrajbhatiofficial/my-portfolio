import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { delayRender, continueRender, staticFile, useCurrentFrame, Easing, interpolate, spring } from 'remotion';
import '@site/ar/room.css';
import { build, ICON } from '@site/ar/windows.js';
import { about, mul, matrix } from '@site/ar/space.js';
import { Play } from '@site/ar/play.js';
import { HandRig } from './hand.js';
import content from './content.json';

export const W = 1280, H = 720, FPS = 30, LONG = 432;
const FOV = 0.8, F = H / 2 / Math.tan(FOV / 2), ease = Easing.bezier(0.45, 0, 0.15, 1), mix = (a, b, t) => a + (b - a) * t, clampT = (f, a, b) => Math.min(1, Math.max(0, (f - a) / (b - a)));
const spot = (x, y, d = 1) => [(x - W / 2) / F * d, -(y - H / 2) / F * d, -d];
/* where each window hangs: [frame, x, y, scale]. It glides between them and is still in between. */
const PATH = {
  platoria: [[0, 640, 300, 0.84], [28, 640, 300, 0.84], [58, 338, 300, 0.77], [184, 338, 300, 0.77], [202, 88, 215, 0.17], [330, 88, 215, 0.17], [398, 640, 300, 0.84]],
  apps: [[0, 938, 300, 0.77], [184, 938, 300, 0.77], [202, 88, 345, 0.17]],
  work: [[0, 660, 290, 0.95], [212, 660, 290, 0.95], [230, 346, 290, 0.5]],
  browser: [[0, 852, 296, 0.74]],
};
const LIFE = { platoria: [[-20, 318], [402, 999]], apps: [[96, 318]], work: [[182, 318]], browser: [[212, 318]] };
const TILT = { apps3: 1 };
const PRESS = { apps: 92, flip: 120, got: 148, work: 180, story: 209, grab: 235, play: 314 };
const at = (name, f) => { const p = PATH[name]; let i = p.length - 1; while (i > 0 && f < p[i][0]) i--; const a = p[i], b = p[i + 1]; if (!b) return a.slice(1); const t = ease(clampT(f, a[0], b[0])); return [1, 2, 3].map((k) => mix(a[k], b[k], t)); };
const alive = (name, f) => Math.max(...LIFE[name].map(([a, b = 9999]) => Math.min(spring({ frame: f - a, fps: FPS, config: { damping: 20, stiffness: 170 } }), 1 - clampT(f, b, b + 7))), 0);
const PAGE = 1780, scrollOf = (f) => ease(clampT(f, 240, 288)) * PAGE;

/* everything the hand does, in order: [frame, where, pinched] */
const HAND = [
  [0, [1500, 1000], 0], [22, 'bar', 0], [27, 'bar', 1], [58, 'bar', 1], [63, 'bar', 0], [86, 'nav:apps', 0], [91, 'nav:apps', 1], [96, 'nav:apps', 0], [115, 'show', 0], [119, 'show', 1], [124, 'show', 0], [143, 'show2', 0], [147, 'show2', 1], [152, 'show2', 0],
  [175, 'nav:work', 0], [179, 'nav:work', 1], [184, 'nav:work', 0], [203, 'tile', 0], [208, 'tile', 1], [213, 'tile', 0], [232, 'knob', 0], [237, 'knob', 1], [288, 'knob', 1], [293, 'knob', 0], [309, 'nav:play', 0], [313, 'nav:play', 1], [318, 'nav:play', 0], [336, 'ball', 0], [341, 'ball', 1], [347, 'ball', 1], [357, 'throw', 1], [360, 'throw2', 0], [376, [1010, 640], 0], [402, [1500, 1050], 0], [LONG, [1500, 1050], 0],
];

export function Film() {
  const f = useCurrentFrame(), box = useRef(), kit = useRef(), [ready, setReady] = useState(null), [hold] = useState(() => delayRender('kit'));
  useEffect(() => { (async () => {
    const c = JSON.parse(JSON.stringify(content)); c.apps.forEach((a) => { a.icon = staticFile(a.icon); }); c.me = staticFile('me.webp');
    const font = new FontFace('Mona Sans', `url(${staticFile('fonts/mona-sans.woff2')})`, { weight: '200 900', stretch: '75% 125%' }); document.fonts.add(await font.load());
    const root = box.current, k = kit.current = { wins: {}, c }; const views = build(c);
    const hang = (name, node, bar = true) => { const n = document.createElement('div'); n.className = 'win'; n.append(node); if (bar) { const b = document.createElement('div'); b.className = 'bar'; b.innerHTML = '<button type="button" data-shut></button><i></i>'; n.append(b); } root.querySelector('.stage').append(n); return k.wins[name] = { n, node }; };
    const nav = document.createElement('nav'); nav.className = 'glas dock'; nav.innerHTML = [['platoria', 'Platoria'], ['apps', 'Apps'], ['work', 'Work'], ['about', 'About'], ['play', 'Play'], ['contact', 'Contact']].map(([a, t]) => `<button type="button" data-open="${a}">${a === 'about' ? `<img src="${c.me}" alt="">` : ICON[a]}<span>${t}</span></button>`).join('');
    for (const n of ['platoria', 'apps', 'work', 'browser']) hang(n, views[n]); hang('nav', nav, false);
    const pg = views.browser.querySelector('.page'); pg.style.overflow = 'hidden'; pg.innerHTML = `<img src="${staticFile('story.png')}" style="width:100%;max-width:none;display:block">`; views.browser.querySelector('.addr').textContent = 'Platoria';
    const knob = document.createElement('button'); knob.className = 'knob near'; knob.innerHTML = '<i></i>'; k.wins.browser.n.append(knob); k.knob = knob;
    k.story = pg.firstChild; k.hand = new HandRig(root.querySelector('.hand'), W, H); await k.hand.load(staticFile('right.glb')); k.hand.turn = [Math.PI, Math.PI / 2 - 0.8, 0];
    const back = new Image(); back.src = staticFile('room.png'); await back.decode(); const small = document.createElement('canvas'); small.width = 512; small.height = 288; small.getContext('2d').drawImage(back, 0, 16, 512, 288);
    k.play = new Play(root.querySelector('.three'), small); k.play.resize(W, H, 1.25, FOV); k.play.aim(1, 1, 1); k.home = k.play.home.clone(); k.q0 = k.play.ball.quaternion.clone(); k.b0 = k.play.ball.position.clone();
    await Promise.all([...root.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))); await document.fonts.ready; setReady(true);
  })(); }, []);
  useLayoutEffect(() => {
    if (!ready) return; const k = kit.current, root = box.current;
    /* the app, replayed up to this frame */
    const st = (f >= PRESS.flip) + (f >= PRESS.got); if (k.st !== st) { k.st = st; k.wins.apps.node.querySelector('.grid3 button').click(); const app = k.wins.apps.node.querySelector('.app'); if (st > 0) app.querySelector('[data-do=flip]').click(); if (st > 1) app.querySelector('[data-do=got]').click(); }
    const open = { platoria: f < 318 || f >= 402, apps: f >= PRESS.apps && f < 402, work: f >= PRESS.work && f < 402, play: f >= PRESS.play && f < 396 }; for (const b of k.wins.nav.node.children) { b.setAttribute('aria-pressed', !!open[b.dataset.open]); b.classList.remove('hot', 'down'); }
    k.wins.nav.at = [640, 648, 0.92]; k.wins.nav.a = 1; for (const n of ['platoria', 'apps', 'work', 'browser']) { k.wins[n].at = at(n, f); k.wins[n].a = alive(n, f); }
    k.wins.apps.a = Math.min(k.wins.apps.a, 1);
    const z = { platoria: 1, apps: 2, work: 3, browser: 4, nav: 5 };
    for (const n in k.wins) { const w = k.wins[n], [x, y, s] = w.at; w.n.style.display = w.a < 0.01 ? 'none' : ''; w.n.style.zIndex = z[n]; const p = spot(x, y), q = mul(about(1, -Math.atan2(p[0], -p[2]) * 0.5), about(0, Math.atan2(p[1], -p[2]) * 0.35)), a = Math.min(1, w.a); w.n.style.transform = matrix(p, q, [0, 0, 0, 1], W, H, F, w.n.offsetWidth, w.n.offsetHeight, s * (0.92 + 0.08 * w.a)); for (const c of w.n.children) c.style.opacity = c === k.knob ? Math.min(a, clampT(f, 218, 226) * (1 - clampT(f, 298, 306))) : a; const small = s < 0.4; const b = w.n.querySelector('.bar'); if (b) b.style.display = small ? 'none' : ''; }
    const pg = k.story.parentNode, sc = scrollOf(f); k.story.style.transform = `translateY(${-sc}px)`; { const run = pg.offsetHeight - 96, x = pg.offsetLeft + pg.offsetWidth - 84; k.knob.style.transform = `translate(${x}px,${pg.offsetTop + 10 + sc / PAGE * run * 0.62}px)`; k.knob.classList.toggle('held', f >= PRESS.grab && f < 290); k.knob.classList.toggle('hot', f > 228 && f < 294); }
    const o = root.getBoundingClientRect(), u = o.width / W, mid = (e, fx = 0.5, fy = 0.5) => { const r = e.getBoundingClientRect(); return [(r.left - o.left + r.width * fx) / u, (r.top - o.top + r.height * fy) / u]; };
    const app = k.wins.apps.node.querySelector('.app'), spots = { bar: () => mid(k.wins.platoria.n.querySelector('.bar i')), show: () => mid(app.querySelector('.pair button:last-child') ?? app), show2: () => mid(app.querySelector('.pair button:last-child') ?? app), tile: () => mid(k.wins.work.node.querySelector('.tile'), 0.6, 0.6), knob: () => mid(k.knob, 1.2, 0.62), ball: () => [640, k.by ?? 520], throw: () => [640, 270], throw2: () => [655, 215] };
    const where = (s) => (Array.isArray(s) ? s : s.startsWith('nav:') ? mid(k.wins.nav.node.querySelector(`[data-open=${s.slice(4)}] :is(svg, img)`)) : spots[s]());
    { const P = k.play, v = k.b0.clone().project(P.cam); k.by = (1 - P.home.clone().project(P.cam).y) / 2 * H || 520; }
    const pose = (fr) => { let i = HAND.length - 2; while (i > 0 && fr < HAND[i][0]) i--; const [fa, a, pa] = HAND[i], [fb, b, pb] = HAND[i + 1], t = clampT(fr, fa, fb), e = b === 'throw' || b === 'throw2' ? t * (b === 'throw' ? t : 1) : ease(t), A = where(a), B = where(b), hop = a !== b && !pa && !pb ? Math.sin(e * Math.PI) * -18 : 0; return { x: mix(A[0], B[0], e), y: mix(A[1], B[1], e) + hop, pinch: mix(pa, pb, ease(t)) }; };
    const h = pose(f); for (const [name, fr] of [['apps', PRESS.apps], ['work', PRESS.work], ['play', PRESS.play]]) if (f >= fr - 8 && f < fr + 6) k.wins.nav.node.querySelector(`[data-open=${name}]`).classList.add(f >= fr - 3 && f < fr + 2 ? 'down' : 'hot');
    { const b = app.querySelector('.pair button:last-child'); b?.classList.toggle('hot', (f > 112 && f < 126) || (f > 140 && f < 154)); const t = k.wins.work.node.querySelector('.tile'); t.classList.toggle('hot', f > 200 && f < 214); k.wins.platoria.n.classList.toggle('held', f >= 26 && f < 60); }
    k.hand.draw({ ...h, size: 2.15, roll: -0.42 + (h.x - 640) / 640 * 0.16 });
    /* the ball: the real throw, simulated from the moment Play opens */
    const three = root.querySelector('.three'); three.style.opacity = clampT(f, 318, 326) * (1 - clampT(f, 398, 406));
    if (f >= 316 && f < 407) { const P = k.play, draw = P.gl.render; P.ball.position.copy(k.b0); P.ball.quaternion.copy(k.q0); P.vel.set(0, 0, 0); P.spin.set(0, 0, 0); P.mode = 'home'; P.grip = null; P.trail = []; P.grow = 0; P.score = 0; P.hot = 0; P.net.scale.y = 1; P.light = 1; P.gl.render = () => {}; const N = (f - 316) * 4; for (let i = 0; i <= N; i++) { const fr = 316 + i / 4, t = fr / FPS; if (i === (340 - 316) * 4) { const g = pose(fr); P.grab({ x: g.x, y: g.y }); } if (P.grip) { const g = pose(fr); P.grip.x = g.x; P.grip.y = g.y; } if (i === (357 - 316) * 4) P.drop(); if (i === N) P.gl.render = draw; P.step(1 / FPS / 4, t, [0, 0, 0, 1]); } P.gl.render = draw; if (typeof window !== 'undefined') window.__score = P.score; }
    continueRender(hold); k.once = true;
  }, [f, ready]);
  return <div ref={box} className="film" style={{ position: 'absolute', width: W, height: H, overflow: 'hidden', background: '#777' }}>
    <style>{`.film *{box-sizing:border-box;margin:0;animation:none!important;transition:none!important} .film button{font:inherit;color:inherit;border:0} .film .room{position:absolute!important;width:100%;height:100%;font:420 17px/1.5 'Mona Sans';text-align:start;-webkit-font-smoothing:antialiased;background:none} .film img{display:block} .film .stage{position:absolute;inset:0} .film .lift{display:none}`}</style>
    <div className="room home"><img src={staticFile('room.png')} style={{ position: 'absolute', left: 0, top: -58, width: W, height: 800, maxWidth: 'none' }} /><div className="stage" /><canvas className="three" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} /><canvas className="hand" style={{ position: 'absolute', inset: 0, zIndex: 50, width: '100%', height: '100%', filter: 'drop-shadow(0 14px 22px rgb(0 0 0 / .32))' }} /></div>
  </div>;
}
