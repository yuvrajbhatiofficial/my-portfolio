/* What is inside each glass window. Plain page elements, so text stays sharp, links are links and the form is a form. */
import { DEMOS } from './apps.js';
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICON = {
  platoria: svg('<circle cx="7" cy="7" r="3.4"/><circle cx="17" cy="7" r="3.4"/><circle cx="7" cy="17" r="3.4"/><circle class="dot" cx="17" cy="17" r="2.6"/>'),
  apps: svg('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>'),
  work: svg('<path d="M12 6.5C10 5 7 4.5 3.5 4.8v13.4c3.5-.3 6.5.2 8.5 1.7 2-1.5 5-2 8.5-1.700V4.800C17 4.5 14 5 12 6.500zM12 6.500v13.4"/>'),
  play: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.500v17M6 6c3 3.4 3 8.6 0 12M18 6c-3 3.4-3 8.6 0 12"/>'),
  contact: svg('<path d="M4 6.500A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.500v7a2.5 2.5 0 0 1-2.5 2.500H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.500z"/>'),
};
const link = (href, text, cls = 'pill') => `<a class="${cls}" data-hit href="${href}" target="_blank" rel="noopener">${text}</a>`;
const seg = (name, items) => `<div class="seg3" role="group" aria-label="${name}">${items.map(([k, t], i) => `<button type="button" data-hit data-k="${k}" aria-pressed="${!i}">${t}</button>`).join('')}</div>`;

/* Platoria's analytics screen, with the sample café from its own website */
function platoria() {
  const shape = [259, 120, 227, 149, 177, 228, 276, 304, 86, 207, 193, 136, 129, 259, 227, 237, 123, 105, 170, 197, 299, 180, 220, 146, 180, 128, 158, 246, 221, 242], sum = shape.reduce((a, b) => a + b);
  const revenue = shape.map((v) => Math.round(v / sum * 551919)); revenue[29] += 551919 - revenue.reduce((a, b) => a + b); const orders = revenue.map((v, i) => Math.round(v / (852 * (1 + 0.07 * Math.sin(i * 1.9))))); orders[29] += 648 - orders.reduce((a, b) => a + b);
  const day = (i) => new Date(2026, 10, 15 + i).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), inr = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  const n = el(`<section class="glas plat" aria-label="Platoria analytics">
    <header><div><h2>Platoria</h2><p>Analytics for a sample café</p></div>${seg('Period', [['30', '30 days'], ['7', '7 days']])}${link('https://platoria.in', 'Visit')}</header>
    <div class="tile trend"><div class="top3"><div><p>Performance trend</p><strong></strong><em></em></div>${seg('Measure', [['r', 'Revenue'], ['o', 'Orders'], ['a', 'Avg order']])}</div><div class="bars" data-hit data-scrub role="img" aria-label="Daily bars"></div><div class="days"><span></span><span></span></div></div>
    <div class="tile"><p>Total orders</p><strong data-o></strong></div><div class="tile"><p>Average order</p><strong data-a></strong></div>
    <div class="tile seats"><p>Tables</p><strong></strong><div></div></div>
    <div class="tile live"><p>Live orders</p><ul></ul></div></section>`);
  const $ = (s) => n.querySelector(s), bars = $('.bars'), big = $('.trend strong'), note = $('.trend em'); let span = 30, kind = 'r', at = -1;
  const val = (i) => (kind === 'r' ? revenue[i] : kind === 'o' ? orders[i] : revenue[i] / orders[i]), show = (v) => (kind === 'o' ? String(Math.round(v)) : inr(v)), add = (a) => a.slice(30 - span).reduce((x, y) => x + y);
  function draw() {
    const from = 30 - span, list = Array.from({ length: span }, (_, i) => val(from + i)), top = Math.max(...list); if (bars.children.length !== span) bars.replaceChildren(...list.map(() => document.createElement('i')));
    list.forEach((v, i) => { bars.children[i].style.height = `${v / top * 100}%`; bars.children[i].classList.toggle('on', i === at); });
    const r = add(revenue), o = add(orders), total = kind === 'r' ? r : kind === 'o' ? o : r / o; big.textContent = at < 0 ? show(total) : show(list[at]); note.textContent = at < 0 ? (span === 30 && kind === 'r' ? '+11.8% on the 30 days before' : `Last ${span} days`) : day(from + at); note.classList.toggle('up', at < 0 && span === 30 && kind === 'r');
    $('[data-o]').textContent = o; $('[data-a]').textContent = inr(r / o); const [a, b] = n.querySelectorAll('.days span'); a.textContent = day(from); b.textContent = day(29);
  }
  n.addEventListener('click', (e) => { const b = e.target.closest('.seg3 button'); if (b) { for (const o of b.parentNode.children) o.setAttribute('aria-pressed', o === b); if (b.dataset.k > '0' && b.dataset.k < 'a') span = +b.dataset.k; else kind = b.dataset.k; at = -1; draw(); } const row = e.target.closest('.live button'); if (row) { row.setAttribute('aria-pressed', row.getAttribute('aria-pressed') !== 'true'); row.lastElementChild.textContent = row.getAttribute('aria-pressed') === 'true' ? 'Ready' : 'In kitchen'; seats(); } });
  /* point at a day, or pinch and slide along the days */
  bars.scrub = (x) => { const r = bars.getBoundingClientRect(), i = x === null ? -1 : Math.min(span - 1, Math.max(0, Math.floor((x - r.left) / r.width * span))); if (i !== at) { at = i; draw(); } };
  bars.addEventListener('pointermove', (e) => bars.scrub(e.clientX)); bars.addEventListener('pointerleave', () => bars.scrub(null));
  $('.live ul').innerHTML = [['#654', 'T8', 797], ['#652', 'T1', 1056], ['#650', 'T11', 577]].map(([id, t, v]) => `<li><button type="button" data-hit aria-pressed="false"><b>${t}</b><span>${id}</span><span>${inr(v)}</span><em>In kitchen</em></button></li>`).join('');
  const seats = () => { const free = n.querySelectorAll('.live [aria-pressed=true]').length, busy = 7 - free; $('.seats strong').textContent = `${busy} of 12`; $('.seats div').innerHTML = Array.from({ length: 12 }, (_, i) => `<i class="${i < busy ? 'on' : ''}"></i>`).join(''); };
  seats(); draw(); return n;
}

function apps(list) {
  const n = el(`<section class="glas apps3" aria-label="Apps"><header><div><h2>Apps</h2></div></header><div class="grid3">${list.map((a) => `<button type="button" data-hit aria-pressed="false"><img src="${a.icon}" alt="" width="72" height="72"><span>${a.name}</span></button>`).join('')}</div><div class="app" role="region"></div><div class="pick"><div><strong></strong><p></p></div>${link('#', 'Get now', 'pill lit')}</div></section>`), app = n.querySelector('.app');
  const set = (i) => { n.querySelectorAll('.grid3 button').forEach((b, j) => b.setAttribute('aria-pressed', i === j)); n.querySelector('.pick strong').textContent = list[i].name; n.querySelector('.pick p').textContent = list[i].line; n.querySelector('.pick a').href = list[i].href; app.setAttribute('aria-label', `${list[i].name}, sample data`); DEMOS[i](app); };
  n.querySelectorAll('.grid3 button').forEach((b, i) => b.addEventListener('click', () => set(i))); set(0); return n;
}

const work = (list) => el(`<section class="glas work3" aria-label="Work"><header><div><h2>Work</h2><p>The stories behind the builds.</p></div></header><ul>${list.map((w) => `<li><button type="button" class="tile" data-hit data-read3="${w.href}"><strong>${w.name}</strong><span>${w.line}</span></button></li>`).join('')}</ul></section>`);

/* The real case study pages, in a glass browser. Only the frame is glass. */
function browser(list) {
  const n = el(`<section class="glas web" aria-label="Case study"><header><button type="button" data-hit data-step="-1" aria-label="Back" disabled>${svg('<path d="M14.5 5.500 8 12l6.500 6.500"/>')}</button><button type="button" data-hit data-step="1" aria-label="Forward" disabled>${svg('<path d="M9.500 5.500 16 12l-6.500 6.500"/>')}</button><p class="addr"></p></header><div class="page"></div></section>`);
  const page = n.querySelector('.page'), bar = n.querySelector('.addr'), steps = n.querySelectorAll('[data-step]'), file = (u) => new URL(u, location.href).pathname.split('/').pop(); let past = [], at = -1, frame = null;
  const TIDY = '.nav,.back,.skip,.frost{display:none!important}.has-frost,.has-frost *{cursor:auto!important}html{scrollbar-width:thin}.open{min-height:78svh!important;padding-bottom:4rem!important}.beat,.shot{min-height:0!important;padding-block:3.5rem!important}.hot{outline:2px solid currentColor!important;outline-offset:4px}';
  function load(url) {
    bar.textContent = `${list.find((w) => file(w.href) === file(url))?.name ?? 'Case study'}`; steps[0].disabled = at < 1; steps[1].disabled = at >= past.length - 1;
    if (frame) { frame.style.opacity = 0; frame.contentWindow.location.replace(url); return; }
    frame = el(`<iframe data-scroll title="Case study" src="${url}"></iframe>`); frame.style.opacity = 0; page.append(frame);
    frame.addEventListener('load', () => { const d = frame?.contentDocument; if (!d) return; const st = d.createElement('style'); st.textContent = TIDY; d.head.append(st); frame.style.opacity = 1;
      d.addEventListener('click', (e) => { const a = e.target.closest?.('a[href]'); if (!a || a.target === '_blank' || a.getAttribute('href')[0] === '#') return; e.preventDefault(); if (/\/work\//.test(a.href)) n.go(a.href); }, true);
      d.addEventListener('keydown', (e) => { if (e.key === 'Escape') n.dispatchEvent(new CustomEvent('out', { bubbles: true })); }); });
  }
  n.go = (url) => { if (at >= 0 && file(past[at]) === file(url)) return; past = [...past.slice(0, at + 1), url]; at++; load(url); };
  n.stop = () => { frame?.remove(); frame = null; past = []; at = -1; };
  steps.forEach((b) => b.addEventListener('click', () => { at += +b.dataset.step; load(past[at]); })); return n;
}

function about(me, facts) {
  const n = el(`<section class="glas me3" aria-label="About"><div class="mug"><img alt="Yuvraj" src="${me}"></div><div><h2>Yuvraj Singh Bhati</h2><p>I design, build and ship products.</p><button type="button" class="tile" data-hit><strong></strong><span></span><i></i></button><div class="row3">${link('https://www.linkedin.com/in/yuvraj-singh-bhati-57528928a/', 'LinkedIn')}${link('https://x.com/_Yuvraj_Bhati_', 'X')}${link('https://github.com/yuvrajbhatiofficial', 'GitHub')}</div></div></section>`);
  let i = -1; const b = n.querySelector('button'), next = () => { i = (i + 1) % facts.length; b.querySelector('strong').textContent = facts[i][0]; b.querySelector('span').textContent = facts[i][1]; b.querySelector('i').style.width = `${(i + 1) / facts.length * 100}%`; }; b.addEventListener('click', next); next(); return n;
}

const contact = () => el(`<section class="glas talk3" aria-label="Contact"><header><div><h2>Got something to build?</h2></div></header><form novalidate>
  <label>Name<input data-hit name="user_name" inputmode="none" autocomplete="off" placeholder="Your name" required></label><label>Email<input data-hit name="user_email" inputmode="none" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Your email" required></label>
  <label class="wide">Message<textarea data-hit name="message" inputmode="none" rows="3" placeholder="What are we making?" required></textarea></label><p role="status"></p><button class="pill lit" data-hit type="submit">Send message</button></form></section>`);

export function build({ apps: a, work: w, me, facts }) { return { platoria: platoria(), apps: apps(a), work: work(w), browser: browser(w), about: about(me, facts), contact: contact() }; }

/* The keyboard types into whichever field is chosen. */
/* words people use when they write to someone who builds things */
const WORDS = 'hello hi hey I the and a an my our we you your to for with is it in on of that this can could would like need want have help build building built make making design designer develop developer website web app apps mobile phone iPhone iPad Android product products project projects portfolio online store shop restaurant café menu order orders ordering booking dashboard analytics landing page brand business company startup team client customers users idea launch deadline budget quote timeline week weeks month months soon start started starting tomorrow today call chat talk meeting email message send share details more about looking love great work working world thanks thank please let know get back best regards redesign improve faster simple AR 3D camera hands Chrome extension software platform tool tools feature features'.split(' ');
export function keyboard(done) {
  const n = el('<section class="glas typer" aria-label="Keyboard"><p class="echo" aria-hidden="true"><span></span><i></i><span></span></p><div class="hints"></div><div class="keybed"></div></section>'); let field = null, shift = false, page = 'abc', timer = 0;
  const [before, after] = n.querySelectorAll('.echo span'), hints = n.querySelector('.hints'), board = n.querySelector('.keybed'), esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const PAGES = { abc: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], num: ['1234567890', '-/:;()&@"', '.,?!\'+%'], emo: ['😀😄😊😍🤩😎🤔🙌👏👍', '🙏💪👋🤝✨🔥🚀🎉💡', '📱💻🎨📅☕✅❤'] };
  const NAME = { '⌫': 'Delete', '⇧': 'Shift', ' ': 'Space', '\n': 'Return', next: 'Next field', done: 'Done', emo: 'Emoji', gmail: '@gmail.com' };
  const key = (k, t, cls = '') => `<button type="button" tabindex="-1" data-hit data-key="${esc(k)}" class="${cls}" aria-label="${esc(NAME[k] ?? k)}"><span>${t}</span></button>`;
  const send = () => field.dispatchEvent(new Event('input', { bubbles: true })), at = () => field.selectionStart ?? field.value.length;
  const put = (t) => { field.setRangeText(t, at(), field.selectionEnd ?? field.value.length, 'end'); send(); };
  const word = () => (field.name === 'user_email' ? field.value : field.value.slice(0, at()).match(/[^\s.,!?]*$/)[0]);
  function draw() {
    const mail = field?.name === 'user_email', many = field?.tagName === 'TEXTAREA', up = (c) => (shift && page === 'abc' ? c.toUpperCase() : c);
    board.innerHTML = PAGES[page].map((r, i) => `<div>${i === 2 ? key('⇧', svg('<path d="M12 4.5 4.5 12H8.500v6.500h7V12h4z"/>'), `dim${shift && page === 'abc' ? ' on' : ''}`) : ''}${[...r].map((c) => key(up(c), esc(up(c)))).join('')}${i === 2 ? key('⌫', svg('<path d="M9 6h9.500A1.5 1.5 0 0 1 20 7.500v9a1.5 1.5 0 0 1-1.5 1.500H9l-5.5-6zM11.5 9.500l4.5 5M16 9.500l-4.5 5"/>'), 'dim') : ''}</div>`).join('')
      + `<div>${key('123', page === 'abc' ? '123' : 'abc', 'dim side')}${mail ? key('@', '@', 'dim') : many ? key('emo', svg('<circle cx="12" cy="12" r="8"/><path d="M8.800 14a3.700 3.700 0 0 0 6.400 0M9.300 9.800v.4M14.700 9.800v.4"/>'), `dim${page === 'emo' ? ' on' : ''}`) : key('.', '.', 'dim')}${mail ? key('gmail', '@gmail.com', 'space') : key(' ', 'space', 'space')}${mail ? key('.com', '.com', 'dim side') : ''}${many ? key('\n', 'return', 'dim side') : key('next', 'next', 'dim side')}</div>`;
  }
  /* the strip shows what is being typed, the pills finish the word */
  function show() {
    if (!field) return; const a = at(), v = field.value.replace(/\n/g, ' '), w = word(), low = w.toLowerCase(); let list;
    before.textContent = v.slice(Math.max(0, a - 26), a); after.textContent = v.slice(a, a + 12);
    if (field.name === 'user_email') { const [me, host] = w.split('@'); list = me ? ['outlook.com', 'icloud.com', 'yahoo.com', 'gmail.com'].filter((d) => !host || (d.startsWith(host) && d !== host)).map((d) => [`${me}@${d}`, `@${d}`]) : []; }
    else if (field.name === 'user_name') list = w ? [[w, `“${w}”`]] : [];
    else if (!w) list = (v.trim() ? ['and', 'for', 'with'] : ['Hello', 'I need', 'Can you']).map((t) => [t, t]);
    else list = [[w, `“${w}”`], ...WORDS.filter((t) => t.length > w.length && t.toLowerCase().startsWith(low)).slice(0, 2).map((t) => (/^[A-Z]/.test(w) ? t[0].toUpperCase() + t.slice(1) : t)).map((t) => [t, t])];
    const html = [0, 1, 2].map((i) => (list[i] ? key(`+${list[i][0]}`, esc(list[i][1])) : '<button type="button" tabindex="-1" disabled aria-hidden="true"><span></span></button>')).join('') + (field.tagName === 'TEXTAREA' ? key('done', svg('<path d="m6 12.500 4 4 8-9"/>'), 'end') : '');
    if (hints.dataset.html !== html) { hints.dataset.html = html; hints.innerHTML = html; }
  }
  const caps = () => { const b = field && field.name !== 'user_email' && /(^|[.!?]\s+|\n)$/.test(field.value.slice(0, field.selectionStart ?? 0)) || (field?.name === 'user_name' && /\s$/.test(field.value)); if (b !== shift && page === 'abc') { shift = b; draw(); } };
  n.press = (k) => {
    if (!field) return; field.focus({ preventScroll: true });
    if (k === '⇧') { shift = !shift; draw(); return; } if (k === '123') { page = page === 'abc' ? 'num' : 'abc'; draw(); return; } if (k === 'emo') { page = page === 'emo' ? 'abc' : 'emo'; draw(); return; }
    if (k === 'next' || k === 'done') { done(field); return; }
    if (k === '⌫') { const a = at(), b = field.selectionEnd ?? a, last = [...field.value.slice(0, a)].pop()?.length ?? 0; field.setRangeText('', a === b ? a - last : a, b, 'end'); send(); }
    else if (k[0] === '+' && k.length > 1) { const mail = field.name === 'user_email', a = at(), w = word(); field.setRangeText(k.slice(1) + (mail ? '' : ' '), mail ? 0 : a - w.length, mail ? field.value.length : a, 'end'); send(); }
    else put(k === 'gmail' ? '@gmail.com' : k);
    caps(); show();
  };
  n.aim = (f) => { if (f === field) return; field?.removeEventListener('input', show); field = f; if (!f) return; f.addEventListener('input', show); page = 'abc'; shift = false; draw(); caps(); show(); };
  /* holding delete keeps deleting */
  n.hold = (k) => { clearInterval(timer); if (k === '⌫') { const t = performance.now(); timer = setInterval(() => { if (performance.now() - t > 450) n.press(k); }, 90); } }; n.free = () => clearInterval(timer);
  n.addEventListener('mousedown', (e) => e.preventDefault()); n.addEventListener('click', (e) => { const b = e.target.closest('[data-key]'); if (b) n.press(b.dataset.key); }); n.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-key]'); if (b) n.hold(b.dataset.key); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) n.addEventListener(t, n.free);
  return n;
}
