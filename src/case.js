import { nav } from './lib/theme.js';
import { refract } from './lib/glass.js';
import { cursor } from './lib/cursor.js';
import { stand } from './lib/extras.js';
import { whileVisible, clamp, calm } from './lib/scroll.js';
import { Puzzle } from './lib/chess.js';
import { PUZZLES } from './lib/puzzles.js';

const $ = (s) => document.querySelector(s);
nav();
cursor();
stand(document.querySelectorAll('.stand'));
refract(document.querySelectorAll('.nav, .back, .btn.glass'));

/* The title narrows as you leave it. The words arrive as you read them. */
if (!$('.open')) { /* the list page has no story to unfold */ } else if (!calm.matches) {
  const open = $('.open'), h1 = $('h1');
  whileVisible(open, () => h1.style.setProperty('--wide', (0.5 - clamp(scrollY / innerHeight) * 0.5).toFixed(3)));
  document.querySelectorAll('[data-read]').forEach((p) => {
    p.innerHTML = p.textContent.split(' ').map((w) => `<span>${w}</span>`).join(' ');
    const words = [...p.children];
    whileVisible(p, () => {
      const r = p.getBoundingClientRect(), k = clamp((innerHeight * 0.88 - r.top) / (innerHeight * 0.36 + r.height * 0.5)) * (words.length + 5);
      words.forEach((w, i) => w.style.setProperty('--o', clamp((k - i) / 5, 0.16).toFixed(2)));
    });
  });
} else $('h1').style.setProperty('--wide', 0.5);

const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

const DEMOS = {
  platoria() {
    const MENU = [['Filter coffee', 120], ['Paneer toast', 180], ['Lemon cake', 150]];
    const cart = [1, 1, 0], bill = [0, 0, 0]; let online = true, waiting = 0, no = 648;
    const list = $('.counter ul'), paper = $('.paper'), say = $('.printer [role=status]');
    const draw = () => {
      list.innerHTML = MENU.map(([n, p], i) => `<li><span>${n}, ₹${p}</span><div><button type="button" data-i="${i}" data-by="-1" aria-label="One less ${n}" ${cart[i] ? '' : 'disabled'}>−</button><b>${cart[i]}</b><button type="button" data-i="${i}" data-by="1" aria-label="One more ${n}">+</button></div></li>`).join('');
      $('[data-order]').disabled = !cart.some(Boolean); $('[data-bill]').disabled = !bill.some(Boolean);
      say.textContent = online ? 'Online. Everything is synced.' : `Offline. Still printing. ${waiting} waiting to sync.`;
    };
    const print = (html) => paper.insertAdjacentHTML('afterbegin', `<div class="kot">${html}</div>`);
    list.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cart[b.dataset.i] = Math.max(0, cart[b.dataset.i] + +b.dataset.by); const { i, by } = b.dataset; draw(); const n = list.querySelector(`[data-i="${i}"][data-by="${by}"]`); (n.disabled ? n.parentElement.lastElementChild : n).focus({ preventScroll: true }); });
    $('[data-order]').addEventListener('click', () => {
      print(`<h3>Table 4</h3><small>Kitchen ticket ${no++}</small>${cart.map((n, i) => (n ? `<p><span>${MENU[i][0]}</span><b>${n}</b></p>` : '')).join('')}`);
      cart.forEach((n, i) => { bill[i] += n; cart[i] = 0; }); if (!online) waiting++; draw();
    });
    $('[data-bill]').addEventListener('click', () => {
      print(`<h3>Bill</h3><small>Table 4</small>${bill.map((n, i) => (n ? `<p><span>${n} × ${MENU[i][0]}</span><span>₹${n * MENU[i][1]}</span></p>` : '')).join('')}<p class="sum"><span>Total</span><span>₹${bill.reduce((a, n, i) => a + n * MENU[i][1], 0)}</span></p>`);
      bill.fill(0); if (!online) waiting++; draw();
    });
    $('[data-net]').addEventListener('click', (e) => { online = !online; e.currentTarget.setAttribute('aria-checked', online); const n = waiting; if (online) waiting = 0; draw(); if (online && n) say.textContent = `Back online. ${n} synced.`; });
    print('<h3>Table 2</h3><small>Kitchen ticket 647</small><p><span>Lemon cake</span><b>2</b></p>'); draw();
  },

  qylos() {
    const FILES = {
      'pay.js': "const key = 'sk_live_notarealkey42';\nconst password = 'chai-and-toast';\n\nexport function pay(order) {\n  return charge(order.total, key);\n}",
      'menu.js': "export const menu = [\n  { name: 'Filter coffee', price: 120 },\n  { name: 'Lemon cake', price: 150 },\n];",
      '.env': 0, '.env.example': 0, 'server.pem': 0,
    };
    /* A short version of the rules Qylos really uses. */
    const KNOWN = [/\b(?:sk|rk|pk)_(?:live|test)_\w{10,}/g, /\bsk-[\w-]{20,}/g, /\bgh[pousr]_\w{20,}/g, /\bAKIA[0-9A-Z]{16}\b/g, /\bAIza[\w-]{30,}/g];
    const NAMED = /((?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|private[_-]?key)\w*["']?\s*[:=]\s*)(["'`])([^"'`\s]{6,})\2/gi;
    const RANDOM = /(["'`])[\w+/=-]{32,}\1/g;
    const box = $('.twin textarea'), out = $('.twin pre'), files = $('.files');
    const hide = () => {
      let t = box.value; for (const k of KNOWN) t = t.replace(k, '\u0001');
      t = t.replace(NAMED, '$1$2\u0001$2').replace(RANDOM, '$1\u0001$1');
      out.innerHTML = esc(t).replaceAll('\u0001', '<mark>hidden secret</mark>');
    };
    const open = (name) => {
      const shut = !FILES[name]; box.disabled = shut; out.classList.toggle('shut', shut);
      box.value = shut ? '' : FILES[name]; box.placeholder = shut ? `${name} stays closed.` : '';
      if (shut) out.textContent = 'Never opened.'; else hide();
      files.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.textContent === name));
    };
    files.innerHTML = Object.keys(FILES).map((f) => `<li><button type="button">${f}</button></li>`).join('');
    files.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) open(b.textContent); });
    box.addEventListener('input', hide); open('pay.js');
  },

  chesson() {
    const arena = $('.arena'), next = $('[data-next]'), solved = new Set();
    let i = 0, game;
    try { i = Math.min(+localStorage.chessPlace || 0, PUZZLES.length - 1); } catch { /* private mode */ }
    const draw = () => {
      const hot = document.activeElement?.dataset?.sq;
      if (game.done) solved.add(i);
      arena.innerHTML = game.html(); $('[data-says]').textContent = game.says; $('[data-hint]').disabled = game.done;
      $('[data-score]').textContent = `Puzzle ${i + 1} of ${PUZZLES.length}, rated ${game.rating}. ${solved.size} solved.`;
      if (hot) arena.querySelector(`[data-sq="${hot}"]`)?.focus({ preventScroll: true });
    };
    const load = () => { game = new Puzzle(PUZZLES[i]); try { localStorage.chessPlace = i; } catch { /* private mode */ } draw(); };
    arena.addEventListener('click', (e) => { const b = e.target.closest('[data-sq]'); if (b) { game.tap(+b.dataset.sq); draw(); } });
    $('[data-hint]').addEventListener('click', () => { game.hint = true; draw(); });
    next.addEventListener('click', () => { i = (i + 1) % PUZZLES.length; load(); });
    load();
  },

  dns() {
    const TABLE = { 'yuvrajbhati.dev': ['A', '1.2.3.4'], 'contact.yuvrajbhati.dev': ['CNAME', 'hashnode.network'] };
    const hex = (n, w = 2) => n.toString(16).padStart(w, '0').replace(/(..)(?=.)/g, '$1 ');
    const labels = (name) => name.split('.').filter(Boolean);
    const packed = (name) => `${labels(name).map((l) => `${hex(l.length)} ${[...l].map((c) => hex(c.charCodeAt(0))).join(' ')}`).join(' ')} 00`;
    const input = $('.ask input'), mean = $('.mean');
    const lay = (el, parts) => {
      el.innerHTML = parts.map(([b], i) => `<button type="button" style="--i:${i}" aria-pressed="false">${b}</button>`).join('');
      [...el.children].forEach((b, i) => { const on = () => { document.querySelectorAll('.bytes button').forEach((x) => x.setAttribute('aria-pressed', x === b)); mean.textContent = parts[i][1]; }; for (const ev of ['pointerenter', 'focus', 'click']) b.addEventListener(ev, on); });
    };
    const ask = () => {
      const name = input.value.trim().toLowerCase().replace(/\.$/, ''); if (!labels(name).length || labels(name).some((l) => l.length > 63) || /[^\x21-\x7e]/.test(name)) { mean.textContent = 'Type a name like yuvrajbhati.dev.'; return; }
      const id = hex(Math.floor(Math.random() * 65536), 4), hit = Object.hasOwn(TABLE, name) && TABLE[name];
      const question = labels(name).map((l) => [`${hex(l.length)} ${[...l].map((c) => hex(c.charCodeAt(0))).join(' ')}`, `“${l}”, with its length, ${l.length}, in front.`]);
      const q = [[id, 'The id. The answer has to repeat it.'], ['01 00', 'Flags. This is a question.'], ['00 01', 'One question inside.'], ['00 00 00 00 00 00', 'No answers yet.'], ...question, ['00', 'End of the name.'], ['00 01', 'Type A. Give me an address.'], ['00 01', 'Class IN, for internet.']];
      lay($('[data-q]'), q);
      if (!hit) { $('[data-a]').textContent = 'Not in its table.'; mean.textContent = `It only knows two names, and ${name} is not one of them.`; return; }
      const [type, data] = hit, body = type === 'A' ? data.split('.').map((n) => hex(+n)).join(' ') : packed(data), size = body.split(' ').length;
      lay($('[data-a]'), [[id, 'The same id, so your computer can match the two.'], ['84 00', 'Flags. This is an answer, from the server in charge of the name.'], ['00 01', 'One question, repeated back.'], ['00 01', 'One answer.'], ['00 00 00 00', 'Nothing extra.'], ...question, ['00', 'End of the name.'], ['00 01 00 01', 'The question again, type and class.'], ['c0 0c', 'The name again, as a pointer to byte 12. Two bytes in place of a full copy.'], [type === 'A' ? '00 01' : '00 05', type === 'A' ? 'Type A, an address.' : 'Type CNAME, another name for this one.'], ['00 01', 'Class IN.'], ['00 00 00 00', 'Keep it for zero seconds. Always ask again.'], [hex(size, 4), `${size} bytes of answer follow.`], [body, `The answer: ${data}`]]);
      mean.textContent = `${name} is ${data}.`;
    };
    $('.ask').addEventListener('submit', (e) => { e.preventDefault(); ask(); });
    $('.names').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { input.value = b.textContent; ask(); } });
    ask();
  },
};
DEMOS[document.body.dataset.case]?.();
