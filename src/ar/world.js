/* Everything that floats in the room, and how it moves. Knows nothing about cameras or hands:
   it is given "grips" (a point on the screen, how near it is, how it is turned) and does the rest. */
import { Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, Shape, ShapeGeometry, ExtrudeGeometry, SphereGeometry, LatheGeometry, BoxGeometry, TorusGeometry, BufferGeometry, LineSegments, Float32BufferAttribute, Vector2, Vector3, Quaternion, Euler, Matrix4, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, ShaderMaterial, CanvasTexture, TextureLoader, SRGBColorSpace, PMREMGenerator, DirectionalLight, DoubleSide, NoToneMapping } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = (dt, k) => 1 - Math.exp(-dt * k);
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

/* a rounded outline; r is one radius, or four: top left, top right, bottom right, bottom left */
function outline(w, h, r) {
  const [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r], x = w / 2, y = h / 2, s = new Shape(), k = 0.45;
  s.moveTo(-x + a, y); s.lineTo(x - b, y); s.bezierCurveTo(x - b * k, y, x, y - b * k, x, y - b); s.lineTo(x, -y + c); s.bezierCurveTo(x, -y + c * k, x - c * k, -y, x - c, -y);
  s.lineTo(-x + d, -y); s.bezierCurveTo(-x + d * k, -y, -x, -y + d * k, -x, -y + d); s.lineTo(-x, y - a); s.bezierCurveTo(-x, y - a * k, -x + a * k, y, -x + a, y);
  return s;
}
function slab(w, h, r, t, edge = 0.012) {
  const g = new ExtrudeGeometry(outline(w - edge * 2, h - edge * 2, r), { depth: t - edge * 2, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelSegments: 3, curveSegments: 14 });
  g.translate(0, 0, -t / 2 + edge); return g;
}
function face(w, h, r) {
  const g = new ShapeGeometry(outline(w, h, r), 14), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
const canvasTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 4; const go = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; }; go(); t.redraw = go; return t; };

/* Glass that bends the camera picture behind it. */
const GLASS = {
  vertexShader: 'varying vec3 n, e; varying vec4 s; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; s=gl_Position; }',
  fragmentShader: `varying vec3 n, e; varying vec4 s; uniform sampler2D room; uniform vec2 fit; uniform float flip, hot, light;
  void main(){ vec3 N=normalize(n), E=normalize(e); float f=pow(1.-abs(dot(N,E)),2.6); vec2 u=s.xy/s.w; u-=N.xy*(.34+.3*f); u*=fit; u.x*=flip; vec2 uv=clamp(u*.5+.5,.002,.998);
    vec3 c=vec3(texture2D(room,uv+N.xy*.006).r,texture2D(room,uv).g,texture2D(room,uv-N.xy*.006).b); c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.55)*(.82+.3*N.y);
    vec3 h=normalize(E+normalize(vec3(-.5,.9,.6))); float sp=pow(max(dot(N,h),0.),90.)*1.6+pow(max(dot(N,normalize(E+vec3(.8,-.2,.5))),0.),40.)*.35;
    c+=.05+.10*max(N.y,0.); c+=f*(.85+.25*hot)*light+sp+hot*.08; gl_FragColor=vec4(c,.97); }`,
};

export class World {
  constructor(canvas, { apps, me, room }) {
    this.gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = NoToneMapping; this.gl.setClearColor(0, 0);
    this.scene = new Scene(); this.cam = new PerspectiveCamera(50, 1, 0.1, 40); this.scene.add(this.cam);
    const pm = new PMREMGenerator(this.gl); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose();
    this.sun = new DirectionalLight(0xffffff, 1.6); this.sun.position.set(-2, 4, 3); this.scene.add(this.sun);
    this.light = 1; this.bodies = []; this.score = 0; this.court = 0; this.gather = null; this.squeeze = 0; this.time = 0;
    this.on = () => {};
    this.room = new CanvasTexture(room); this.room.colorSpace = SRGBColorSpace;
    this.glass = new ShaderMaterial({ ...GLASS, transparent: true, uniforms: { room: { value: this.room }, fit: { value: new Vector2(1, 1) }, flip: { value: 1 }, hot: { value: 0 }, light: { value: 1 } } });
    const load = new TextureLoader(), pic = (u) => { const t = load.load(u); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; };
    this.metal = new MeshStandardMaterial({ color: 0xd8d8da, metalness: 1, roughness: 0.22 }); this.black = new MeshStandardMaterial({ color: 0x050505, metalness: 0.2, roughness: 0.12 }); this.white = new MeshStandardMaterial({ color: 0xf4f4f4, metalness: 0, roughness: 0.18 });

    const back = slab(0.62, 0.62, 0.15, 0.13, 0.03), front = face(0.565, 0.565, 0.13), shell = slab(0.62, 1.3, 0.11, 0.06), glassFace = face(0.578, 1.256, 0.09);
    apps.forEach((a, i) => {
      const g = new Group(), tile = new Group(), card = new Group();
      const icon = new Mesh(front, new MeshBasicMaterial({ map: pic(a.icon), transparent: true })); icon.position.z = 0.0665; const rear = icon.clone(); rear.position.z = -0.0665; rear.rotation.y = Math.PI; tile.add(new Mesh(back, this.white), icon, rear);
      const screen = new Mesh(glassFace, new MeshBasicMaterial({ color: 0xffffff })); screen.position.z = 0.0315; card.add(new Mesh(shell, this.metal), screen); card.visible = false;
      g.add(tile, card);
      this.add(g, { kind: 'app', app: a, r: 0.36, slot: i, open: 0, want: 0, show: () => { if (!screen.material.map) { screen.material.map = pic(a.shot); screen.material.needsUpdate = true; } }, tile, card });
    });
    this.phone(me); this.king(); this.ball();
    this.ray = V(); this.q = new Quaternion(); this.eye = new Quaternion();
  }

  add(node, o) {
    const b = { node, kind: '', r: 0.4, pos: V(0, 0, -3), vel: V(), rot: new Quaternion(), spin: V(), home: V(), homeRot: new Quaternion(), scale: 0, grow: 1, size: 1, mode: 'home', hot: 0, phase: this.bodies.length * 1.7, wait: this.bodies.length * 0.07, ...o };
    this.scene.add(node); this.bodies.push(b); return b;
  }

  phone(me) {
    const w = 0.78, h = 1.1, t = 0.05, r = 0.12, g = new Group(), right = new Group(), left = new Group();
    const paint = (who, words) => (c, W, H) => {
      c.fillStyle = who ? '#000' : '#fff'; c.fillRect(0, 0, W, H);
      if (who) { c.save(); c.filter = 'blur(5px)'; c.fillStyle = '#ececec'; c.beginPath(); c.arc(W / 2, H * 0.42, W * 0.42, 0, 7); c.fill(); c.restore(); if (me.complete && me.naturalWidth) { const ph = H * 0.84, pw = ph * me.naturalWidth / me.naturalHeight; c.drawImage(me, (W - pw) / 2, H - ph, pw, ph); } }
      if (words) { c.fillStyle = who ? '#fff' : '#000'; c.textAlign = 'center'; c.font = `680 ${W * 0.155}px "Mona Sans"`; const y = who ? H * 0.72 : H * 0.47; c.letterSpacing = `${-W * 0.007}px`; c.fillText('Yuvraj', W / 2, y); c.fillText('Singh Bhati', W / 2, y + W * 0.145); c.letterSpacing = '0px'; c.font = `480 ${W * 0.05}px "Mona Sans"`; c.fillText('I design, build and ship products.', W / 2, y + W * 0.25); }
    };
    const map = [[1, 0], [0, 1], [1, 1]].map(([a, b]) => canvasTexture(624, 880, paint(a, b))); me.decode?.().then(() => map.forEach((m) => m.redraw())).catch(() => {});
    const glass = (tex, rad) => new Mesh(face(w - 0.04, h - 0.05, rad), new MeshBasicMaterial({ map: tex }));
    const R = [0.004, r, r, 0.004], L = [r, 0.004, 0.004, r], bodyR = new Mesh(slab(w, h, R, t), [this.black, this.metal]), bodyL = new Mesh(slab(w, h, L, t), [this.black, this.metal]);
    bodyR.position.set(w / 2, 0, -t / 2); bodyL.position.set(-w / 2, 0, -t / 2);
    const sr = glass(map[1], [0.004, r * 0.8, r * 0.8, 0.004]), sl = glass(map[0], [r * 0.8, 0.004, 0.004, r * 0.8]), so = glass(map[2], [0.004, r * 0.8, r * 0.8, 0.004]);
    sr.position.set(w / 2 - 0.012, 0, 0.0015); sl.position.set(-w / 2 + 0.012, 0, 0.0015); so.position.set(-w / 2, 0, -t - 0.0015); so.rotation.y = Math.PI;
    right.add(bodyR, sr); left.add(bodyL, sl, so); g.add(right, left);
    this.duo = this.add(g, { kind: 'duo', r: 0.62, fold: 1, want: 1, left, right, w });
  }

  king() {
    const p = [[0, 0], [0.3, 0], [0.31, 0.05], [0.26, 0.1], [0.27, 0.14], [0.2, 0.2], [0.13, 0.34], [0.105, 0.55], [0.12, 0.66], [0.19, 0.69], [0.19, 0.725], [0.13, 0.75], [0.16, 0.86], [0.2, 0.97], [0.17, 1], [0.07, 1.05], [0.045, 1.09], [0, 1.1]].map(([x, y]) => new Vector2(x, y - 0.6));
    const g = new Group(); g.add(new Mesh(new LatheGeometry(p, 56), this.glass)); const a = new Mesh(new BoxGeometry(0.055, 0.2, 0.05), this.glass), b = new Mesh(new BoxGeometry(0.15, 0.055, 0.05), this.glass); a.position.y = 0.57; b.position.y = 0.585; g.add(a, b);
    this.add(g, { kind: 'king', r: 0.45, grow: 0.9 });
  }

  ball() {
    const skin = canvasTexture(1024, 512, (c, W, H) => {
      const px = c.createImageData(W, H), d = px.data, line = (v, w) => Math.min(1, Math.max(0, (w - Math.abs(v)) * 90));
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const u = i / W * Math.PI * 2, v = j / H * Math.PI, x = Math.cos(u) * Math.sin(v), y = Math.cos(v), z = Math.sin(u) * Math.sin(v);
        const seam = Math.max(line(y, 0.018), line(z, 0.018), line(Math.abs(x) - 0.62 - 0.12 * y * y, 0.02)), grain = Math.sin(x * 95) * Math.sin(y * 95) * Math.sin(z * 95) * 9, k = 26 + grain + (242 - 26) * seam, o = (j * W + i) * 4; d[o] = d[o + 1] = d[o + 2] = k; d[o + 3] = 255;
      }
      c.putImageData(px, 0, 0);
    });
    const m = new Mesh(new SphereGeometry(0.27, 40, 28), new MeshStandardMaterial({ map: skin, roughness: 0.5 })), g = new Group(); g.add(m);
    this.hoopball = this.add(g, { kind: 'ball', r: 0.3 });
    const hoop = new Group(), rim = new Mesh(new TorusGeometry(0.44, 0.022, 12, 56), this.metal); rim.rotation.x = Math.PI / 2;
    const net = [], N = 12; for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) { const at = (j, l) => { const a = (j + l * 0.5) / N * Math.PI * 2, r = 0.43 - l * 0.055; return [Math.cos(a) * r, -l * 0.13, Math.sin(a) * r]; }; net.push(...at(i, k), ...at(i, k + 1), ...at(i, k), ...at(i - 1, k + 1)); }
    const mesh = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(net, 3)), new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    const board = new Mesh(slab(1.7, 1.05, 0.08, 0.04), this.glass); board.position.set(0, 0.42, -0.52); const mark = new Mesh(new TorusGeometry(0.26, 0.012, 4, 4), new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })); mark.rotation.z = Math.PI / 4; mark.scale.set(1.2, 0.95, 1); mark.position.set(0, 0.3, -0.49);
    hoop.add(rim, mesh, board, mark); hoop.visible = false; this.scene.add(hoop); this.hoop = hoop; this.net = mesh;
  }

  resize(w, h, dpr) {
    this.W = w; this.H = h; this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false);
    const a = w / h, half = Math.tan(24 * Math.PI / 180); this.cam.aspect = a; this.cam.fov = 2 * Math.atan(a >= 1 ? half : Math.min(half / a, 0.78)) * 180 / Math.PI; this.cam.updateProjectionMatrix();
    this.th = Math.tan(this.cam.fov * Math.PI / 360); const D = 3.3, hh = D * this.th, hw = hh * a; this.hh = hh; this.hw = hw; this.D = D;
    const wide = a > 1, k = wide ? Math.min(1, hh / 1.45) : Math.min(1, hw / 1.25), sit = (b, x, y, z = 0) => { b.home0 = V(x, y, -D + z); if (!b.placed) b.home.copy(b.home0); b.size = k * b.grow; };
    for (const b of this.bodies) {
      if (b.kind === 'app') { const i = b.slot; if (wide) { const u = i / 6 * 2 - 1; sit(b, u * hw * 0.8, hh * (0.62 - 0.5 * u * u), -0.25 * (1 - u * u)); } else { const row = i < 4 ? 0 : 1, n = row ? 3 : 4, j = row ? i - 4 : i; sit(b, ((j + 0.5) / n * 2 - 1) * hw * 0.84, hh * (0.7 - row * 0.27), 0); b.size = k * 0.78; } }
      if (b.kind === 'duo') sit(b, 0, wide ? -hh * 0.1 : -hh * 0.02, 0.1);
      if (b.kind === 'king') sit(b, -hw * (wide ? 0.55 : 0.62), -hh * (wide ? 0.36 : 0.4));
      if (b.kind === 'ball') sit(b, hw * (wide ? 0.55 : 0.62), -hh * (wide ? 0.36 : 0.4));
    }
    this.hoop.position.set(0, hh * 0.62, -D - 1.9); this.hoop.userData.k = k;
  }

  /* screen pixel and distance to a place in the room */
  at(x, y, d, out = V()) { out.set((x / this.W * 2 - 1) * this.th * this.cam.aspect, (1 - y / this.H * 2) * this.th, -1).multiplyScalar(d); return out.applyQuaternion(this.cam.quaternion); }
  seen(b, out = V()) { out.copy(b.pos).project(this.cam); return { x: (out.x + 1) / 2 * this.W, y: (1 - out.y) / 2 * this.H, r: b.r * b.scale / Math.max(0.4, b.pos.length()) / this.th * this.H / 2 }; }

  pick(x, y, slack) {
    let best = null, score = 1;
    for (const b of this.bodies) { if (b.scale < 0.2 || b.hold) continue; const s = this.seen(b), d = Math.hypot(s.x - x, s.y - y) / (s.r * (b.open > 0.5 ? 1.7 : 1) + slack); if (d < score) { score = d; best = b; } }
    return best;
  }

  /* grips: { id, x, y, size, turn } */
  grab(b, g) { if (b.hold) return; b.hold = [g]; b.mode = 'held'; b.d0 = b.pos.length(); b.s0 = g.size; b.rot0 = b.rot.clone(); b.turn0 = g.turn?.clone(); b.at0 = b.pos.clone().sub(this.at(g.x, g.y, b.d0)); b.trail = []; b.zoom0 = b.zoom ?? 1; b.fold0 = b.fold; if (b.kind === 'ball') this.playing = true; this.on('grab', b); }
  second(b, g) { const [a] = b.hold; b.hold = [a, g]; b.gap0 = Math.max(40, Math.hypot(a.x - g.x, a.y - g.y)); b.ang0 = Math.atan2(g.y - a.y, g.x - a.x); b.rot0 = b.kind === 'duo' ? this.cam.quaternion.clone() : b.rot.clone(); b.zoom0 = b.zoom ?? 1; b.fold0 = b.want; b.at0 = b.pos.clone().sub(this.at((a.x + g.x) / 2, (a.y + g.y) / 2, b.pos.length())); b.d0 = b.pos.length(); b.s0 = (a.size + g.size) / 2; }

  release(b, id) {
    if (!b.hold) return; const left = b.hold.filter((h) => h.id !== id);
    if (left.length) { const g = left[0]; b.hold = null; const m = b.mode; this.grab(b, g); b.mode = m; b.zoom0 = b.zoom ?? 1; b.trail = []; return; }
    b.hold = null; const tr = b.trail, a = tr[0], z = tr[tr.length - 1], dt = a && z ? z.t - a.t : 0, v = dt > 0.02 ? z.p.clone().sub(a.p).divideScalar(dt) : V(), sp = v.length();
    if (b.kind === 'ball') {
      if (sp > 1) { this.shoot(b, v); return; }
      this.playing = false;
    }
    if (sp > 2.1) { b.mode = 'free'; b.life = 2.4; b.vel.copy(v).clampLength(0, 9); b.vel.z -= Math.max(0, v.y) * 0.35; b.spin.set(-v.y, v.x, (Math.random() - 0.5) * 4).multiplyScalar(1.3); this.on('throw', b); } else { b.mode = 'home'; b.placed = true; b.home.copy(b.pos); b.homeRot.copy(b.rot); this.on('place', b); }
  }

  /* Always takes the shot: a fair throw at the hoop is nudged onto the right arc. */
  shoot(b, v) {
    const G = 7.5, to = this.hoop.position.clone(); to.y += 0.05; const rise = Math.max(0.55, to.y + 0.75 - b.pos.y), vy = Math.sqrt(2 * G * rise), T = vy / G + Math.sqrt(2 * Math.max(0.05, rise - (to.y - b.pos.y)) / G);
    const sideways = clamp(v.x / Math.max(1.4, v.y), -1.2, 1.2), up = v.y > 0.7, want = (to.x - b.pos.x) / Math.max(1.4, to.y - b.pos.y + 1), miss = up ? clamp((sideways - want) * 0.55, -1, 1) : sideways;
    b.vel.set((to.x - b.pos.x) / T + (Math.abs(miss) < 0.42 ? 0 : miss * 1.1), up ? vy : v.y, up ? (to.z - b.pos.z) / T : v.z - 1.5); b.spin.set(-7, 0, sideways * 2); b.mode = 'free'; b.life = 3; b.shot = true; b.wasAbove = false; this.on('shoot', b);
  }

  tap(b) {
    if (b.kind === 'app') { const o = !b.want; this.bodies.forEach((x) => { if (x.kind === 'app' && x.want) { x.want = 0; x.home.copy(x.home0); } }); b.want = o ? 1 : 0; if (o) { b.show(); b.home.set(0, 1.75 * this.th * 0.17, -1.75); } else b.home.copy(b.home0); b.homeRot.identity(); this.duo.home.z = o ? -this.D - 0.9 : this.duo.home0.z; this.on(o ? 'open' : 'close', b); }
    if (b.kind === 'duo') { b.want = b.want > 0.5 ? 0 : 1; this.on('fold', b); }
    if (b.kind === 'king' || b.kind === 'ball') { b.spin.y += 9; this.on('spin', b); }
  }

  /* An open palm calls everything in, a fist squeezes it, letting go sends it flying. */
  call(p) { if (!this.gather) { this.on('gather'); this.bodies.forEach((b) => { if (!b.hold) { b.mode = 'orbit'; b.want = b.kind === 'duo' ? 1 : 0; b.placed = false; b.home.copy(b.home0); b.homeRot.identity(); } }); this.on('close'); } this.gather = p; this.calm = this.time; }
  burst() {
    if (!this.gather) return; const c = this.gather, hard = 2.6 + this.squeeze * 4.6; this.gather = null;
    for (const b of this.bodies) if (b.mode === 'orbit') { const d = b.pos.clone().sub(c); if (d.length() < 0.02) d.set(Math.random() - 0.5, Math.random() - 0.5, 0); d.normalize(); d.z -= 0.25; b.vel.copy(d.multiplyScalar(hard)); b.spin.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(8 + hard * 2); b.mode = 'free'; b.life = 0.75 + Math.random() * 0.5; }
    this.on(this.squeeze > 0.5 ? 'burst' : 'letgo'); this.squeeze = 0;
  }

  step(dt, still) {
    this.time += dt; const t = this.time, tmp = V(), q = new Quaternion(), e = new Euler();
    this.court += ((this.playing ? 1 : 0) - this.court) * soft(dt, 5); this.hoop.visible = this.court > 0.02; this.hoop.scale.setScalar(Math.max(0.001, this.court * this.hoop.userData.k)); this.net.scale.y += (1 - this.net.scale.y) * soft(dt, 6);
    const orbiters = this.bodies.filter((b) => b.mode === 'orbit'), rad = mix(0.62, 0.1, this.squeeze) * Math.min(1, this.hw / 1.3);
    for (const b of this.bodies) {
      if ((b.wait -= dt) > 0) continue;
      const own = b.kind === 'app' && b.open > 0.02 ? mix(1, 1.05, b.open) : 1; let size = b.size * own * (b.zoom ?? 1) * (1 + b.hot * 0.07);
      if (b.hold) {
        const [a, c] = b.hold, two = !!c, x = two ? (a.x + c.x) / 2 : a.x, y = two ? (a.y + c.y) / 2 : a.y, s = two ? (a.size + c.size) / 2 : a.size, d = clamp(b.d0 * (b.s0 / Math.max(1, s)) ** 1.15, 1.25, 6.5);
        b.at0.multiplyScalar(1 - soft(dt, 5)); this.at(x, y, d, tmp).add(b.at0); b.pos.lerp(tmp, soft(dt, 26));
        if (two) { const gap = Math.hypot(a.x - c.x, a.y - c.y) / b.gap0, turn = Math.atan2(c.y - a.y, c.x - a.x) - b.ang0; q.setFromAxisAngle(V(0, 0, 1), -turn).multiply(b.rot0); b.rot.slerp(q, soft(dt, 18)); if (b.kind === 'duo') { b.want = clamp(b.fold0 - (gap - 1) * 0.9, 0, 1); if (Math.abs(b.want - b.fold0) > 0.5 && !b.told) { b.told = true; this.on('unfold', b); } } else { b.zoom = clamp(b.zoom0 * gap, 0.5, 2.6); if (Math.abs(b.zoom / b.zoom0 - 1) > 0.3) this.on('scale', b); } }
        else if (a.turn && b.turn0) { q.copy(this.cam.quaternion).multiply(a.turn).multiply(b.turn0.clone().invert()).multiply(this.cam.quaternion.clone().invert()).multiply(b.rot0); b.rot.slerp(q, soft(dt, 14)); if (b.rot.angleTo(b.rot0) > 0.7) this.on('turn', b); }
        else { const v = b.trail.length > 1 ? b.pos.clone().sub(b.trail[0].p).multiplyScalar(2.2) : tmp.set(0, 0, 0); q.setFromEuler(e.set(-v.y * 0.8, v.x * 0.8, -v.x * 0.25)); b.rot.slerp(q, soft(dt, 9)); }
        b.trail.push({ p: b.pos.clone(), t }); while (b.trail.length > 2 && t - b.trail[0].t > 0.11) b.trail.shift(); b.vel.set(0, 0, 0);
      } else if (b.mode === 'orbit' && this.gather) {
        const i = orbiters.indexOf(b), a = i / orbiters.length * Math.PI * 2 + t * mix(1.5, 9, this.squeeze); tmp.set(Math.cos(a) * rad, Math.sin(a) * rad * 0.34 + 0.1 * Math.sin(a * 2 + t), Math.sin(a) * rad * 0.8).applyQuaternion(this.cam.quaternion).add(this.gather); b.vel.set(0, 0, 0);
        b.pos.lerp(tmp, soft(dt, 7)); q.setFromEuler(e.set(0.15, Math.cos(a) * 0.5, Math.sin(a * 2) * 0.12)); q.premultiply(this.cam.quaternion); b.rot.slerp(q, soft(dt, 6)); size *= mix(0.42, 0.2, this.squeeze);
      } else if (b.mode === 'free') {
        if (b.kind === 'ball' && b.shot) b.vel.y -= 7.5 * dt; else b.vel.multiplyScalar(1 - soft(dt, 0.7));
        b.pos.addScaledVector(b.vel, dt); const wx = Math.abs(b.pos.z) * this.th * this.cam.aspect * 0.94, wy = Math.abs(b.pos.z) * this.th * 0.9;
        if (Math.abs(b.pos.x) > wx && b.pos.x * b.vel.x > 0) { b.vel.x *= -0.72; b.spin.y *= -1; } if (!b.shot && b.pos.y > wy && b.vel.y > 0) b.vel.y *= -0.72; if (b.pos.y < -wy && b.vel.y < 0) { b.vel.y *= b.shot ? -0.68 : -0.72; b.shot = b.shot && Math.abs(b.vel.y) > 1.2; } if (b.pos.z < -6.4 && b.vel.z < 0) b.vel.z *= -0.6; if (b.pos.z > -1.3 && b.vel.z > 0) b.vel.z *= -0.6;
        if (b.shot) { const o = b.pos.clone().sub(this.hoop.position), flat = Math.hypot(o.x, o.z); if (o.y > 0) b.wasAbove = true; else if (b.wasAbove && b.vel.y < 0) { b.wasAbove = false; if (flat < 0.42) { this.score++; this.net.scale.y = 1.5; b.vel.x *= 0.2; b.vel.z = 0.5; this.on('score', b); } } if (o.z < -0.42 && Math.abs(o.x) < 0.9 && o.y > -0.1 && o.y < 1 && b.vel.z < 0) b.vel.z *= -0.5; }
        if (b.spin.length() > 0.01) { q.setFromAxisAngle(tmp.copy(b.spin).normalize(), b.spin.length() * dt); b.rot.premultiply(q); }
        if ((b.life -= dt) < 0) { b.mode = 'home'; b.vel.multiplyScalar(0.2); if (b.kind === 'ball') { this.playing = false; b.shot = false; } b.home.copy(b.home0); b.homeRot.identity(); b.placed = false; b.zoom = 1; b.spin.set(0, 0, 0); b.yaw = 0; }
      } else {
        tmp.copy(b.home); const away = this.court * (b.kind === 'ball' ? 0 : 1); if (away > 0.01) { /* clear the court: everything else steps to the sides */ const side = b.kind === 'app' ? (b.slot < 3.5 ? -1 : 1) : -1, row = b.kind === 'app' ? (b.slot < 3.5 ? b.slot : b.slot - 4) : b.kind === 'king' ? 4 : 5; tmp.x = mix(tmp.x, side * this.hw * 0.92, away); tmp.y = mix(tmp.y, this.hh * (0.62 - row * 0.3), away); size *= 1 - away * 0.55; }
        const bob = still ? 0 : 0.035; tmp.y += Math.sin(t * 0.9 + b.phase) * bob; b.vel.addScaledVector(tmp.sub(b.pos), 46 * dt).multiplyScalar(1 - soft(dt, 9.5)); b.pos.addScaledVector(b.vel, dt);
        b.spin.y *= 1 - soft(dt, 1.6); q.copy(b.homeRot); if (!b.placed) { b.yaw = ((b.yaw ?? 0) + b.spin.y * dt) % (Math.PI * 2); if (Math.abs(b.spin.y) < 0.6) b.yaw *= 1 - soft(dt, 3); const look = still || b.open > 0.5 ? 0.02 : 0.16; q.setFromEuler(e.set(Math.sin(t * 0.7 + b.phase) * look * 0.6 - b.pos.y * 0.07, Math.sin(t * 0.55 + b.phase * 2) * look + b.pos.x * 0.09 + b.yaw, 0)); } b.rot.slerp(q, soft(dt, b.spin.y > 0.6 ? 30 : 5));
      }
      b.scale += (size - b.scale) * soft(dt, 9);
      if (b.kind === 'app') { b.open += (b.want - b.open) * soft(dt, 8); const k = clamp((b.open - 0.5) * 2, 0, 1), m = clamp(1 - b.open * 2, 0, 1); b.card.visible = k > 0.01; b.tile.visible = m > 0.01; b.card.scale.setScalar(Math.max(0.001, mix(0.5, Math.min(1.45, 1.75 * this.th * 1.34 / (1.3 * b.size * 1.05), 1.75 * this.th * this.cam.aspect * 1.3 / (0.62 * b.size * 1.05)), k))); b.card.rotation.y = (1 - k) * -Math.PI / 2; b.tile.rotation.y = (1 - m) * Math.PI / 2; b.r = mix(0.36, 0.7, b.open); }
      if (b.kind === 'duo') { b.fold += (b.want - b.fold) * soft(dt, 7); b.left.rotation.y = b.fold * Math.PI; b.left.position.x = b.right.position.x = -b.w / 2 * b.fold; }
      b.node.position.copy(b.pos); b.node.quaternion.copy(b.rot); b.node.scale.setScalar(Math.max(0.001, b.scale));
    }
    this.sun.intensity = 1.5 * this.light; this.scene.environmentIntensity = 0.35 + 0.65 * this.light; this.glass.uniforms.light.value = this.light;
    this.gl.render(this.scene, this.cam);
  }

  end() { this.scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.(); } }); this.room.dispose(); this.gl.dispose(); this.gl.forceContextLoss(); }
}

/* How a hand is turned, from its knuckles and wrist. */
export function turnOf(w, out = new Quaternion()) {
  const p = (i) => V(w[i][0], -w[i][1], -w[i][2]), x = p(17).sub(p(5)).normalize(), y = p(9).sub(p(0)); y.addScaledVector(x, -y.dot(x)).normalize(); const z = V().crossVectors(x, y);
  return out.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}
/* Which way the phone is pointing, so the room stays put when you look around. */
const FIX = new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), UP = V(0, 0, 1);
export function eyeOf({ alpha, beta, gamma }, screenAngle, out) { const r = Math.PI / 180; return out.setFromEuler(new Euler(beta * r, alpha * r, -gamma * r, 'YXZ')).multiply(FIX).multiply(new Quaternion().setFromAxisAngle(UP, -screenAngle * r)); }
export { Quaternion, Euler, Vector3 };
