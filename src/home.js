import { nav } from './lib/theme.js';
import { refract } from './lib/glass.js';
import { lamp } from './lib/lamp.js';
import { cursor } from './lib/cursor.js';
import { halftone } from './lib/halftone.js';
import { duo } from './lib/duo.js';
import { ar } from './lib/ar.js';
import { shelf } from './lib/shelf.js';
import { tales, sentence } from './lib/tales.js';
import { extensions } from './lib/extensions.js';
import { stand, weigh, contact } from './lib/extras.js';
import { voices } from './lib/reviews.js';

const $ = (s) => document.querySelector(s);
nav();
cursor();
lamp($('.hero'));
halftone($('.about'));
duo($('.duo'));
ar($('.ar'));
shelf($('.shelf'));
extensions($('.ext'));
tales($('.tales'));
sentence($('.before'));
stand(document.querySelectorAll('.stand'));
weigh($('.tools ul'));
voices($('.voices'));
contact($('form'));
/* Coming from the services page, the message is already started. */
try { if (sessionStorage.ask) { $('form textarea').value = `Hi Yuvraj, I'd like to talk about ${sessionStorage.ask}. `; sessionStorage.removeItem('ask'); } } catch { /* private mode */ }
refract(document.querySelectorAll('.nav, .btn.glass, .seg.glass, .tag .glass'));
