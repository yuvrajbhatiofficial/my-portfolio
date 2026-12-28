/* iPhone Duo, drawn to its real numbers.
   Each half is 82.3 x 117.8 mm. The inner screen is 951 x 669 CSS pixels, the outer one
   466 x 678 with an 84 pixel strip for the camera and controls, so pages get 382.
   Fold angle f: 0 is open, 180 is closed. */
import { whileVisible, progress, span, ease, lerp, clamp, calm } from './scroll.js';
import { Puzzle } from './chess.js';
import { isDark } from './theme.js';

const HW = 490, HH = 698, T = 30;
const MENU = [['Filter coffee', 120], ['Masala chai', 60], ['Paneer toast', 180], ['Lemon cake', 150], ['Cold brew', 160]];
const PAGES = [
  ['The kitchen wrote the spec', 'A guest scans the code on the table. The order prints in the kitchen. The bill prints at the counter.', 'None of the printing was in my plan. My first café needed it, so I built it.'],
  ['Then the internet drops', 'A café cannot stop billing because the line is down. So the counter keeps taking orders and printing.', 'Everything syncs when the connection is back.'],
  ['And the old photo trick', 'Someone could order from home with a photo of the code. So a scan stops working after three hours, or once the bill is paid.', 'Unusually big orders wait for the staff to say yes.'],
  ['What stayed simple', 'No app for guests to download. No commission on orders. One yearly price.', 'That is Platoria.'],
];
const POSES = { closed: { f: 180, turn: 0, rx: 0 }, book: { f: 66, turn: 0, rx: 10 }, open: { f: 0, turn: 0, rx: 0 }, laptop: { f: 64, turn: 1, rx: 15 } };
const rs = (n) => `₹${n}`;

export function duo(section) {
  const bench = section.querySelector('.bench');
  const slabs = (n) => Array.from({ length: n }, (_, i) => `<i style="transform:translateZ(${(-T * i) / (n - 1)}px)"></i>`).join('');
  bench.innerHTML = `<div class="rig">
    <div class="half base">${slabs(6)}<div class="face in"><div class="screen"><div class="ui" data-slot="b"></div></div><b class="shade"></b></div></div>
    <div class="half cover">${slabs(6)}<div class="face in"><div class="screen"><div class="ui" data-slot="a"></div></div><b class="shade"></b></div>
      <div class="face out"><div class="screen"><div class="ui" data-slot="o"></div><div class="strip"><time>9:41</time></div><b class="cam"></b></div><b class="shade"></b></div></div>
  </div>`;
  const rig = bench.firstElementChild;
  const slot = Object.fromEntries([...rig.querySelectorAll('.ui')].map((u) => [u.dataset.slot, u]));

  /* ---- one state, drawn into whichever screen is showing ---- */
  const S = { app: 'site', tab: 'home', night: null, fact: 0, shelf: 3, aware: true, cart: [1, 0, 2, 0, 0], sent: false, page: 0 };
  const game = new Puzzle(['6k1/5ppp/4p1b1/1N1pP3/1P1n4/r7/5PPP/2R2BK1 b', 'd4b5 c1c8']);
  const count = () => S.cart.reduce((a, b) => a + b, 0);
  const total = () => S.cart.reduce((a, n, i) => a + n * MENU[i][1], 0);

  const menu = () => `<ul class="menu">${MENU.map(([n, p], i) => `<li><span>${n}<small>${rs(p)}</small></span><span class="qty">${S.cart[i] ? `<button type="button" data-less="${i}" aria-label="One less ${n}">−</button><em>${S.cart[i]}</em>` : ''}<button type="button" data-more="${i}" aria-label="Add ${n}">+</button></span></li>`).join('')}</ul>`;
  const ticket = () => `<div class="ticket ${S.sent ? 'sent' : ''}"><strong>Table 4</strong><ul>${S.cart.map((n, i) => (n ? `<li><span>${n} × ${MENU[i][0]}</span><span>${rs(n * MENU[i][1])}</span></li>` : '')).join('') || '<li><span>Add something from the menu.</span></li>'}</ul><p><span>Total</span><span>${rs(total())}</span></p></div>`;
  const send = () => (S.sent ? '<button type="button" class="go" data-again>Start a new order</button>' : `<button type="button" class="go" data-send ${count() ? '' : 'disabled'}>Send ${count()} to the kitchen</button>`);
  const page = (i) => { const p = PAGES[i]; return p ? `<article><h4>${p[0]}</h4><p>${p[1]}</p><p>${p[2]}</p><footer>${i + 1}</footer></article>` : ''; };
  const turn = (by) => `<div class="turn"><button type="button" class="go" data-turn="${-by}" ${S.page ? '' : 'disabled'}>Back</button><button type="button" class="go" data-turn="${by}" ${S.page + by < PAGES.length ? '' : 'disabled'}>Next</button></div>`;
  const chessSide = () => `<div class="talk"><h4 aria-live="polite">${game.says}</h4><p>${game.done ? 'Rook to c8. Nothing can block it.' : 'One move wins. Tap the piece, then the square.'}</p>${game.done ? '<button type="button" class="go" data-reset>Play it again</button>' : '<button type="button" class="go" data-hint>Show me a hint</button>'}</div>`;

  const TABS = [['home', 'Home'], ['about', 'About'], ['apps', 'Apps'], ['hello', 'Contact']];
  const FACTS = [['India', 'Made in India.', 'Indie developer. Founder of Platoria.'], ['Chess', 'Thinks a few moves ahead.', 'Chess player. Built a free place to train.'], ['Books', 'Reads the heavy ones.', 'Kafka, Plath, Dostoevsky, Camus, Murakami.'], ['Basketball', 'Always takes the shot.', 'When the laptop is shut.'], ['Sketching', 'Always sketching.', 'Pencil, paper, no undo.']];
  const night = () => S.night ?? isDark();
  /* The same shelf as the page below, read from it, so there is one list to keep. */
  const APPS = [...document.querySelectorAll('.rail li')].map((li) => ({ name: li.querySelector('h3').textContent, line: li.querySelector('.tag p').textContent, href: li.querySelector('a').href, icon: li.querySelector('.tag img').src, lit: li.querySelector('.on-light').src, dusk: li.querySelector('.on-dark').src }));
  const mini = () => `<div class="mini">${TABS.map(([k, n]) => `<button type="button" data-tab="${k}" aria-pressed="${S.tab === k}">${n}</button>`).join('')}<button type="button" data-night aria-label="Switch the phone between light and dark"><span class="lamp"></span></button></div>`;
  const wall = '<div class="wall"><img class="cast" src="/me.webp" alt=""><img src="/me.webp" alt=""></div>'.replaceAll('/me.webp', document.querySelector('.me').src);
  const app = () => APPS[S.shelf];
  const cell = () => `<img class="cell" src="${night() ? app().dusk : app().lit}" alt="${app().name}">`;
  const flick = () => `<div class="flick"><button type="button" data-flick="-1" aria-label="Previous app" ${S.shelf ? '' : 'disabled'}>‹</button><a class="go" href="${app().href}" target="_blank" rel="noopener">Get now</a><button type="button" data-flick="1" aria-label="Next app" ${S.shelf < APPS.length - 1 ? '' : 'disabled'}>›</button></div>`;
  const facts = () => `<div class="hobby">${FACTS.map(([n], i) => `<button type="button" data-fact="${i}" aria-pressed="${S.fact === i}">${n}</button>`).join('')}</div>`;
  const hello = '<a class="go" href="mailto:yuvrajbhatiofficial@gmail.com">Email me</a>';
  const SITE = {
    home: [() => wall, () => '<div class="pane bar"><h4>Yuvraj<br>Singh Bhati</h4><p>I design, build and ship products.</p></div>', () => `${wall}<div class="over"><h4>Yuvraj<br>Singh Bhati</h4><p>I design, build and ship products.</p></div>`],
    about: [() => `<div class="pane"><h4>${FACTS[S.fact][1]}</h4><p>${FACTS[S.fact][2]}</p></div>`, () => `<div class="pane bar">${facts()}</div>`, () => `<div class="pane bar"><h4>${FACTS[S.fact][1]}</h4><p>${FACTS[S.fact][2]}</p>${facts()}</div>`],
    apps: [() => `<div class="pane">${cell()}</div>`, () => `<div class="pane bar shop"><img class="icon" src="${app().icon}" alt=""><h4>${app().name}</h4><p>${app().line}</p>${flick()}</div>`, () => `<div class="pane bar shop">${cell()}<h4>${app().name}</h4>${flick()}</div>`],
    hello: [() => '<div class="pane"><h4>Got something to build?</h4></div>', () => `<div class="pane bar">${hello}</div>`, () => `<div class="pane bar"><h4>Got something to build?</h4>${hello}</div>`],
  };

  const VIEW = {
    site: { a: () => SITE[S.tab][0](), b: () => SITE[S.tab][1]() + mini(), o: () => SITE[S.tab][2]() + mini() },
    order: { a: () => `<h4>Menu</h4>${menu()}`, b: () => `${ticket()}${send()}`, o: () => (S.sent ? `${ticket()}${send()}` : `<h4>Menu</h4>${menu()}${send()}`) },
    play: { a: () => `<div class="fit">${game.html()}</div>`, b: chessSide, o: () => `<h4>${game.says}</h4>${game.html()}${game.done ? '<button type="button" class="go" data-reset>Play it again</button>' : '<button type="button" class="go" data-hint>Hint</button>'}` },
    read: { a: () => page(S.page), b: () => `${page(S.page + 1)}${turn(2)}`, o: () => `${page(S.page)}${turn(1)}` },
  };
  let port = false;
  function draw() {
    const v = VIEW[S.app], hot = document.activeElement?.closest?.('.ui') && document.activeElement;
    const key = hot && [...hot.attributes].find((a) => a.name.startsWith('data-')), from = hot?.closest('.ui').dataset.slot;
    for (const k of ['a', 'b', 'o']) {
      slot[k].className = `ui ${S.app}`;
      if (S.aware || k === 'o') slot[k].innerHTML = v[k]();
      else slot[k].innerHTML = `<div class="plain" inert>${v.o()}</div>`;
    }
    rig.classList.toggle('stretched', !S.aware);
    const flip = S.app === 'site' && S.night !== null && S.night !== isDark(); rig.querySelectorAll('.screen').forEach((s) => s.classList.toggle('flip', flip)); rig.classList.toggle('dusk', night());
    if (key) slot[from].querySelector(`[${key.name}="${key.value}"]`)?.focus({ preventScroll: true });
  }
  addEventListener('theme', () => { S.night = null; draw(); });
  rig.addEventListener('click', (e) => {
    if (moved && e.target.closest('a')) e.preventDefault();
    const b = e.target.closest('button'); if (!b || moved) return;
    const d = b.dataset;
    if (d.tab) S.tab = d.tab;
    if ('night' in d) S.night = !night();
    if (d.fact) S.fact = +d.fact;
    if (d.flick) S.shelf = clamp(S.shelf + +d.flick, 0, APPS.length - 1);
    if (d.more) { S.cart[d.more]++; S.sent = false; }
    if (d.less) S.cart[d.less]--;
    if ('send' in d) S.sent = true;
    if ('again' in d) { S.cart = [0, 0, 0, 0, 0]; S.sent = false; }
    if (d.turn) S.page = clamp(S.page + +d.turn, 0, PAGES.length - 1);
    if (d.sq) game.tap(+d.sq);
    if ('hint' in d) game.hint = true;
    if ('reset' in d) game.reset();
    draw();
  });

  /* ---- the hinge ---- */
  const now = { f: 180, turn: 0, rx: 0, s: 0.5 }, vel = { f: 0, turn: 0, rx: 0 };
  let want = { ...POSES.closed }, mine = false, moved = false, drag = null;
  const tall = () => bench.clientWidth < 700 && bench.clientHeight > bench.clientWidth * 1.15;
  const poseOf = (name) => ({ ...POSES[name], turn: name === 'open' && tall() ? 1 : POSES[name].turn });

  const buttons = [...section.querySelectorAll('[data-pose]')];
  const mark = () => {
    const f = want.f, name = f > 135 ? 'closed' : f < 18 ? 'open' : want.turn && want.rx ? 'laptop' : 'book';
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.pose === name));
    section.dataset.pose = name;
  };
  buttons.forEach((b) => b.addEventListener('click', () => { want = poseOf(b.dataset.pose); mine = true; mark(); }));
  section.querySelectorAll('[data-app]').forEach((b) => b.addEventListener('click', () => {
    S.app = b.dataset.app; draw();
    section.querySelectorAll('[data-app]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  }));
  const aware = section.querySelector('[data-aware]');
  aware.addEventListener('click', () => {
    S.aware = !S.aware; aware.setAttribute('aria-checked', S.aware); draw();
    if (!S.aware && want.f > 90) { want = poseOf('open'); mine = true; mark(); }
  });

  bench.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, f: want.f, id: e.pointerId }; moved = false; });
  bench.addEventListener('pointermove', (e) => { const r = bench.getBoundingClientRect(); rig.style.setProperty('--lx', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3)); rig.style.setProperty('--ly', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3)); }, { passive: true });
  bench.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 7) return;
    if (!moved) { moved = true; bench.setPointerCapture(drag.id); bench.classList.add('held'); }
    want = { ...want, f: clamp(drag.f + (dx / (HW * now.s * 2)) * 180, 0, 180) }; mine = true;
    if (want.f > 120) { want.turn = 0; want.rx = 0; }
    mark();
  });
  const drop = () => {
    if (drag && moved) { if (want.f < 16) want.f = 0; if (want.f > 145) want = { ...POSES.closed }; mark(); setTimeout(() => { moved = false; }, 0); }
    drag = null; bench.classList.remove('held');
  };
  bench.addEventListener('pointerup', drop); bench.addEventListener('pointercancel', drop);

  new IntersectionObserver(([e]) => { if (!e.isIntersecting) mine = false; }).observe(section);
  draw(); mark();

  whileVisible(section, (dt) => {
    if (!mine) {
      const p = progress(section), o = poseOf('open'), k = ease(span(p, 0.12, 0.62));
      want = { f: 180 * (1 - k), turn: o.turn * ease(span(p, 0.2, 0.62)), rx: 14 * Math.sin(Math.PI * k) };
      mark();
    }
    for (const k of ['f', 'turn', 'rx']) {
      if (calm.matches) { now[k] = want[k]; continue; }
      vel[k] += ((want[k] - now[k]) * 130 - vel[k] * 21) * dt; now[k] += vel[k] * dt;
    }
    const f = clamp(now.f, 0, 180), a = (f * Math.PI) / 180, q = clamp(now.turn);
    const wide = HW + Math.max(HW * Math.cos(a), 0) * 1, long = lerp(2 * HW * Math.cos(Math.min(a, 1.4) / 2), HW, span(f, 90, 180));
    const across = f > 90 ? HW : Math.max(wide, long), eW = lerp(across, HH, q), eH = lerp(HH, across, q);
    const lens = 1 + (0.12 + 0.14 * q) * Math.sin(a);
    now.s = Math.min(bench.clientWidth / (eW * lens), bench.clientHeight / (eH * lens), 1);
    const st = rig.style;
    st.setProperty('--f', `${f}deg`);
    st.setProperty('--s', now.s);
    st.setProperty('--ry', `${-45 * Math.sin(a) * (f < 90 ? f / 90 / Math.max(Math.sin(a), 0.001) : 1)}deg`);
    st.setProperty('--rz', `${q * 90}deg`);
    st.setProperty('--rx', `${now.rx}deg`);
    st.setProperty('--tx', `${(-HW / 2) * ease(span(f, 60, 180))}px`);
    st.setProperty('--dim', 0.42 * Math.sin(a));
    st.setProperty('--crease', 0.1 + 0.5 * Math.sin(a));
    const up = q > 0.5; if (up !== port) { port = up; rig.classList.toggle('port', port); }
  });
}
