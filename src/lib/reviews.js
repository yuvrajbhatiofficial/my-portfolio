/* Reviews live in Cloud Firestore and are read and written straight from the page, without its library.
   The project id and key are meant to be public. firestore.rules is what protects the data: anyone can add a review
   that waits, nobody can read a waiting one, and only the owner can approve, from the Firebase console. */
const STORE = { project: 'my-portfolio-fd52c', key: 'AIzaSyAi5Id0LMZOqohLn32svSOZyrW5A1_0Ixo' };
const BASE = `https://firestore.googleapis.com/v1/projects/${STORE.project}/databases/(default)/documents`;
export const INBOX = `https://console.firebase.google.com/project/${STORE.project}/firestore/databases/-default-/data/~2Freviews`;
const FIELDS = ['name', 'role', 'brand', 'text', 'photo'];
export const ready = !!(STORE.project && STORE.key);
export const WORDS = ['', 'Weak signal', 'Patchy', 'Clear', 'Strong', 'Full signal'];

/* Until the store is connected, the local preview shows stand-ins that nobody could take for real reviews. */
const STANDINS = [
  { name: 'Client name', role: 'Founder', brand: 'Brand', text: 'This is where a client\u2019s words will sit. One review at a time, big and quiet.', photo: '', signal: 5 },
  { name: 'Second client', role: 'Designation', brand: 'Brand', text: 'A short one.', photo: '', signal: 4 },
  { name: 'Third client', role: 'Designation', brand: 'Brand', text: 'And this is a longer one, to see how a review looks when someone has a lot to say about how the work went, what changed for them, and whether they would do it again.', photo: '', signal: 5 },
];
const mine = () => { try { return JSON.parse(localStorage.reviews || '[]'); } catch { return []; } };

export async function load() {
  if (!ready) return import.meta.env.DEV ? [...mine(), ...STANDINS] : [];
  const r = await fetch(`${BASE}:runQuery?key=${STORE.key}`, { method: 'POST', body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'reviews' }], limit: 24,
    where: { fieldFilter: { field: { fieldPath: 'approved' }, op: 'EQUAL', value: { booleanValue: true } } },
  } }) });
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).filter((x) => x.document).map(({ document: { fields: f } }) => ({
    ...Object.fromEntries(FIELDS.map((k) => [k, f[k]?.stringValue ?? ''])), signal: +(f.signal?.integerValue ?? 5), at: f.at?.timestampValue ?? '',
  })).sort((a, b) => b.at.localeCompare(a.at));
}

export async function save(review) {
  if (!ready) { if (!import.meta.env.DEV) throw new Error('not connected'); localStorage.reviews = JSON.stringify([review, ...mine()].slice(0, 5)); return; }
  const id = crypto.randomUUID().replaceAll('-', '');
  const r = await fetch(`${BASE}:commit?key=${STORE.key}`, { method: 'POST', body: JSON.stringify({ writes: [{
    update: { name: `projects/${STORE.project}/databases/(default)/documents/reviews/${id}`, fields: {
      ...Object.fromEntries(FIELDS.map((k) => [k, { stringValue: review[k] }])), signal: { integerValue: review.signal }, approved: { booleanValue: false },
    } },
    updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false },
  }] }) });
  if (!r.ok) throw new Error(r.status);
}

/** Five bars, like the ones on a phone. */
export const bars = (n) => Array.from({ length: 5 }, (_, i) => `<i style="--i:${i + 1}"${i < n ? ' data-on' : ''}></i>`).join('');

/** A round face: the photo, or the first letter of the name. */
export function face(el, { photo, name }) {
  const safe = /^data:image\/jpeg;base64,[\w+/=]+$/.test(photo);
  el.textContent = safe ? '' : (name.trim()[0] ?? '').toUpperCase();
  if (safe) { const im = new Image(); im.alt = ''; im.src = photo; el.append(im); }
}

/** The section on the home page. It stays out of the way until there is something to show. */
export async function voices(section) {
  let all; try { all = await load(); } catch { return; }
  if (!all.length) return;
  const stage = section.querySelector('.vo-stage'), faces = section.querySelector('.vo-faces');
  all.forEach((v, i) => {
    const el = document.createElement('figure'); el.className = 'vo-one';
    el.innerHTML = `<div class="signal" role="img" aria-label="${WORDS[v.signal] ?? ''}, ${v.signal} of 5">${bars(v.signal)}</div><blockquote></blockquote><figcaption><strong></strong><span></span></figcaption>`;
    const q = el.querySelector('blockquote'); q.textContent = v.text; q.dataset.size = v.text.length > 220 ? 'long' : v.text.length > 90 ? 'mid' : 'short';
    el.querySelector('strong').textContent = v.name; el.querySelector('span').textContent = [v.role, v.brand].filter(Boolean).join(', ');
    stage.append(el);
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', `Review by ${v.name}`); face(b, v); b.addEventListener('click', () => show(i)); faces.append(b);
  });
  let at = -1;
  const show = (i) => { at = (i + all.length) % all.length; [...stage.children].forEach((el, k) => { el.toggleAttribute('data-on', k === at); el.inert = k !== at; }); [...faces.children].forEach((b, k) => b.setAttribute('aria-pressed', k === at)); };
  let x = null; stage.addEventListener('pointerdown', (e) => { x = e.clientX; }); addEventListener('pointerup', (e) => { if (x !== null && Math.abs(e.clientX - x) > 50) show(at + (e.clientX < x ? 1 : -1)); x = null; }); addEventListener('pointercancel', () => { x = null; });
  section.hidden = false; show(0);
}
