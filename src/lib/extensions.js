/* Four extensions, each cut down to the one thing it does, running on this page. */
export function extensions(section) {
  const tabs = [...section.querySelectorAll('[role=tab]')], panels = [...section.querySelectorAll('[role=tabpanel]')];
  const show = (i, focus) => {
    tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; panels[k].hidden = k !== i; });
    if (focus) tabs[i].focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) show((i + d + tabs.length) % tabs.length, true); });
  });
  show(0);

  /* Inkbar: finds private text as you type and paints over it, without touching the text. */
  const note = section.querySelector('.ink-note'), sw = section.querySelector('[data-share]');
  const PRIVATE = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+?\d[\d ()-]{8,}\d)|sk_[\w-]{6,}/g;
  let on = true;
  const cover = () => {
    if (!CSS.highlights) { note.classList.toggle('plainink', on); return; }
    CSS.highlights.delete('ink'); if (!on) return;
    const h = new Highlight(), walk = document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) for (const m of walk.currentNode.data.matchAll(PRIVATE)) { const r = new Range(); r.setStart(walk.currentNode, m.index); r.setEnd(walk.currentNode, m.index + m[0].length); h.add(r); }
    CSS.highlights.set('ink', h);
  };
  note.addEventListener('input', cover);
  note.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
  sw.addEventListener('click', () => { on = !on; sw.setAttribute('aria-checked', on); cover(); });
  cover();

  /* Tracery: point at something, get its CSS. */
  const bed = section.querySelector('.trace-bed'), code = section.querySelector('.trace-code code'), copy = section.querySelector('[data-copy-css]');
  const PROPS = ['width', 'height', 'padding', 'font-size', 'font-weight', 'letter-spacing', 'border-radius', 'background-color', 'color'];
  const read = (el) => {
    bed.querySelectorAll('.traced').forEach((e) => e.classList.remove('traced')); el.classList.add('traced');
    const cs = getComputedStyle(el);
    code.textContent = `.${el.dataset.trace} {\n${PROPS.map((p) => [p, cs.getPropertyValue(p)]).filter(([, v]) => v && !['0px', 'normal', 'auto', 'rgba(0, 0, 0, 0)'].includes(v)).map(([p, v]) => `  ${p}: ${v.replace(/(\d+\.\d)\d+/g, '$1')};`).join('\n')}\n}`;
  };
  for (const ev of ['pointerover', 'focusin', 'click']) bed.addEventListener(ev, (e) => { const t = e.target.closest('[data-trace]'); if (t) read(t); });
  copy.addEventListener('click', async () => { await navigator.clipboard?.writeText(code.textContent).catch(() => {}); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy CSS'; }, 1400); });
  const first = () => { if (section.querySelector('.trace-bed').offsetParent) read(bed.querySelector('[data-trace]')); };
  tabs[1].addEventListener('click', first); addEventListener('theme', first);

  /* Bookend: type // and pick a saved prompt. */
  const PROMPTS = [
    ['Reply to a client email', 'Write a reply to this client email. Keep it {friendly and clear}.\n\nWhat I want to say: {my point}'],
    ['Quote for a project', 'Help me write a short quote for a {project type} project.\n\nScope: {scope}\nMy price: {price}'],
    ['Explain this code', 'Explain what this {JavaScript} code does, as if to a developer who knows the basics.\n\n{code}'],
  ];
  const chat = section.querySelector('.chat textarea'), list = section.querySelector('.chat ul');
  list.innerHTML = PROMPTS.map(([t], i) => `<li><button type="button" data-p="${i}">${t}</button></li>`).join('');
  const pop = () => { list.hidden = !/(^|\s)\/\/$/.test(chat.value); };
  chat.addEventListener('input', pop);
  chat.addEventListener('keydown', (e) => {
    if (!list.hidden && e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button').focus(); }
    if (e.key === 'Escape') list.hidden = true;
    if (e.key === 'Tab' && !e.shiftKey) { const m = /\{[^}]+\}/.exec(chat.value.slice(chat.selectionEnd)); if (m) { e.preventDefault(); const s = chat.selectionEnd + m.index; chat.setSelectionRange(s, s + m[0].length); } }
  });
  list.addEventListener('keydown', (e) => { const b = [...list.querySelectorAll('button')], d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); b[(b.indexOf(document.activeElement) + d + b.length) % b.length].focus(); } });
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    chat.value = chat.value.replace(/\/\/$/, '') + PROMPTS[b.dataset.p][1]; list.hidden = true; chat.focus({ preventScroll: true });
    const m = /\{[^}]+\}/.exec(chat.value); if (m) chat.setSelectionRange(m.index, m.index + m[0].length);
  });
  section.querySelector('[data-slash]').addEventListener('click', () => { chat.value = '//'; pop(); });

  /* Hush: the loudest senders first. Quiet them. */
  const box = section.querySelector('.hush ul'), big = section.querySelector('.hush output');
  const START = [['Daily Deals', 214], ['Job Alerts', 168], ['Tech Weekly', 97], ['Travel Club', 61]];
  let left = START;
  const paint = () => {
    big.textContent = left.reduce((a, [, n]) => a + n, 0);
    box.innerHTML = left.length ? left.map(([n, c]) => `<li><span>${n}<small>${c} emails</small></span><i style="--n:${c / 214}"></i><button type="button" class="btn glass" data-hush="${n}" aria-label="Quiet ${n}">Quiet</button></li>`).join('')
      : '<li class="done"><span>Nothing left to read.</span><button type="button" class="btn glass" data-refill>Fill it again</button></li>';
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('refill' in b.dataset) { left = START; paint(); return; }
    b.closest('li').classList.add('bye');
    setTimeout(() => { left = left.filter(([n]) => n !== b.dataset.hush); paint(); box.querySelector('button')?.focus({ preventScroll: true }); }, 380);
  });
  paint();
}
