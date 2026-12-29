import { nav } from './lib/theme.js';
import { refract } from './lib/glass.js';
import { cursor } from './lib/cursor.js';
import { email } from './lib/extras.js';
import { save, bars, face, WORDS, INBOX } from './lib/reviews.js';

const $ = (s) => document.querySelector(s);
nav();
cursor();
refract(document.querySelectorAll('.nav, .back, .btn.glass'));

const form = $('form'), range = $('.vo-pick input'), pick = $('.vo-pick .signal'), word = $('.vo-word'), text = $('textarea'), say = $('[role=status]'), pic = $('.vo-photo i');
let signal = 0, photo = '';

/* the bars fill as you slide across them */
pick.innerHTML = bars(0);
const set = () => { signal = +range.value; [...pick.children].forEach((b, i) => b.toggleAttribute('data-on', i < signal)); word.textContent = WORDS[signal]; range.setAttribute('aria-valuetext', WORDS[signal]); };
range.addEventListener('input', set); range.addEventListener('pointerup', set); range.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); set(); } });

/* the box grows with the words */
const grow = () => { text.style.height = 'auto'; text.style.height = `${text.scrollHeight}px`; const left = text.maxLength - text.value.length; $('.vo-left').textContent = left < 80 ? `${left} left` : ''; };
text.addEventListener('input', grow); addEventListener('resize', grow); document.fonts.ready.then(grow);

/* a photo of any size leaves here as a small square */
const mark = () => { if (photo || form.elements.name.value.trim()) face(pic, { photo, name: form.elements.name.value }); else pic.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>'; };
form.elements.name.addEventListener('input', mark);
$('.vo-photo input').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const im = await createImageBitmap(file), side = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 192;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 192, 192); g.drawImage(im, (im.width - side) / 2, (im.height - side) / 2, side, side, 0, 0, 192, 192);
    photo = c.toDataURL('image/jpeg', 0.8); say.textContent = '';
  } catch { say.textContent = 'That picture could not be read. Try a JPG or PNG.'; }
  mark();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(['name', 'role', 'brand', 'text'].map((k) => [k, form.elements[k].value.trim()])), send = form.querySelector('[type=submit]');
  if (!f.text || !f.name) { say.textContent = 'Your words and your name are needed.'; form.elements[f.text ? 'name' : 'text'].focus(); return; }
  if (!signal) { say.textContent = 'Slide the bars to show how much you liked it.'; range.focus(); return; }
  if (form.elements.website.value) return; /* only a bot fills this in */
  send.disabled = true; send.textContent = 'Sending'; say.textContent = '';
  try {
    await save({ ...f, photo, signal });
    /* Tells Yuvraj there is one to read. The review is already safe, so a failed email changes nothing here. */
    email({ user_name: `${f.name} (new review)`, user_email: 'yuvrajbhatiofficial@gmail.com', message: `${f.text}\n\n${[f.name, f.role, f.brand].filter(Boolean).join(', ')}\n${WORDS[signal]}, ${signal} of 5\n${photo ? 'With a photo' : 'No photo'}\n\nTo put it on the site, open it here and change approved to true:\n${INBOX}` }).catch(() => {});
    form.hidden = true; $('.vo-hello').hidden = true; $('.vo-done').hidden = false; $('.vo-done h1').focus(); scrollTo({ top: 0 });
  } catch { say.textContent = 'That did not send. Your words are still here, so please try again.'; send.disabled = false; send.textContent = 'Send it'; }
});
