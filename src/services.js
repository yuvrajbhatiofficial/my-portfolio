import { nav } from './lib/theme.js';
import { refract } from './lib/glass.js';
import { cursor } from './lib/cursor.js';
import { tales } from './lib/tales.js';

nav();
cursor();
tales(document.querySelector('.tales'));
refract(document.querySelectorAll('.nav, .back, .btn.glass'));

/* The contact form opens with the service already named. */
document.querySelectorAll('[data-ask]').forEach((a) => a.addEventListener('click', () => {
  try { sessionStorage.ask = a.dataset.ask || document.querySelector('.big [data-on] a').dataset.ask; } catch { /* private mode */ }
}));
