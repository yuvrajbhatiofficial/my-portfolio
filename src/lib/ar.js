/* The AR section. The page itself only carries a few lines and a short film;
   the camera, the 3D and the hand tracking arrive when a button is pressed. */
import { calm } from './scroll.js';

export function ar(section) {
  const [go, plain] = section.querySelectorAll('button'), line = section.querySelector('[role=status]'), rows = [...document.querySelectorAll('.rail li')];
  /* phones and iPads, however they are being pointed at: these get the rear camera and nothing else */
  const handheld = /Android|iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), touch = handheld || matchMedia('(pointer: coarse)').matches; let room = null;
  if (touch) plain.textContent = 'Use your fingers instead';

  async function enter(camera) {
    if (room) return; room = 'opening';
    /* permission has to be asked for inside the press itself */
    let motion, stream; if (camera) {
      if (handheld) try { motion = window.DeviceOrientationEvent?.requestPermission?.(); motion?.catch?.(() => {}); } catch { /* not needed here */ }
      stream = navigator.mediaDevices?.getUserMedia ? navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: handheld ? { exact: 'environment' } : { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } }) : Promise.reject(Object.assign(Error('no camera'), { name: 'NotFoundError' })); stream.catch(() => {});
    }
    /* Android can be held sideways by the page itself. iPhone cannot, so the room asks the visitor to turn it. */
    const lock = handheld && Math.min(screen.width, screen.height) < 600 && document.fullscreenEnabled && screen.orientation?.lock; if (lock) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation.lock('landscape')).catch(() => {});
    section.classList.add('busy'); line.textContent = '';
    try {
      const { openRoom } = await import('../ar/room.js'); const say = (n, q) => n.querySelector(q).textContent.trim();
      const content = {
        apps: rows.map((li) => ({ name: say(li, 'h3'), line: say(li, '.tag p'), href: li.querySelector('a').href, icon: li.querySelector('.tag img').src })),
        work: [...document.querySelectorAll('#stories .big a')].map((a) => ({ name: say(a, 'b'), line: say(a, 'span'), href: a.href })),
        facts: [...document.querySelectorAll('.about .scene')].map((n) => [say(n, 'h3'), say(n, 'p')]), me: document.querySelector('.me').src, den: new URL(`${import.meta.env.BASE_URL}ar/${Math.max(innerWidth, innerHeight) * Math.min(2, devicePixelRatio) > 1700 && !handheld ? 'room' : 'room-s'}.webp`, document.baseURI).href,
      };
      room = openRoom({ stream, motion, handheld, content, onClose: () => { room = null; if (lock) { screen.orientation.unlock?.(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } roll(); go.focus({ preventScroll: true }); } });
    } catch (e) { console.warn(e); room = null; if (lock && document.fullscreenElement) document.exitFullscreen().catch(() => {}); stream?.then((s) => s.getTracks().forEach((t) => t.stop()), () => {}); line.textContent = 'This browser cannot open the 3D room.'; }
    section.classList.remove('busy'); roll();
  }
  go.addEventListener('click', () => enter(true)); plain.addEventListener('click', () => enter(false));

  /* The film on the page: a still picture until the section is near, then a short silent loop that stops when it leaves. */
  const film = section.querySelector('video'); let near = false;
  const roll = () => {
    if (!near || room || calm.matches || navigator.connection?.saveData) { film.pause(); return; }
    if (!film.src) film.src = film.clientWidth * Math.min(2, devicePixelRatio) > 1300 && !handheld ? film.dataset.wide : film.dataset.small;
    film.play().catch(() => {});
  };
  new IntersectionObserver(([e]) => { near = e.isIntersecting; roll(); }, { rootMargin: '25% 0px' }).observe(film);
  calm.addEventListener?.('change', () => { roll(); if (calm.matches && film.src) { film.removeAttribute('src'); film.load(); } });
}
