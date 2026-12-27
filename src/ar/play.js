/* Basketball in the visitor's own room. Loaded only when they choose Play. */
import { Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, Shape, ExtrudeGeometry, SphereGeometry, TorusGeometry, BufferGeometry, LineSegments, Float32BufferAttribute, Vector2, Vector3, Quaternion, MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, ShaderMaterial, DirectionalLight, CanvasTexture, SRGBColorSpace, PMREMGenerator, DoubleSide } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), soft = (dt, k) => 1 - Math.exp(-dt * k), V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), D = 3.3, G = 7.5;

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
/* Glass that bends the camera picture behind it. */
const GLASS = {
  vertexShader: 'varying vec3 n, e; varying vec4 s; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); e=normalize(-p.xyz); gl_Position=projectionMatrix*p; s=gl_Position; }',
  fragmentShader: `varying vec3 n, e; varying vec4 s; uniform sampler2D room; uniform vec2 fit; uniform float flip, light;
  void main(){ vec3 N=normalize(n), E=normalize(e); float f=pow(1.-abs(dot(N,E)),2.6); vec2 u=s.xy/s.w; u-=N.xy*(.34+.3*f); u*=fit; u.x*=flip; vec2 uv=clamp(u*.5+.5,.002,.998);
    vec3 c=vec3(texture2D(room,uv+N.xy*.006).r,texture2D(room,uv).g,texture2D(room,uv-N.xy*.006).b); c=mix(c,vec3(dot(c,vec3(.3,.59,.11))),.55)*(.82+.3*N.y);
    vec3 h=normalize(E+normalize(vec3(-.5,.9,.6))); float sp=pow(max(dot(N,h),0.),90.)*1.6+pow(max(dot(N,normalize(E+vec3(.8,-.2,.5))),0.),40.)*.35;
    c+=.05+.10*max(N.y,0.); c+=f*.85*light+sp; gl_FragColor=vec4(c,.97); }`,
};

/* Orange pebbled leather with black seams, painted once: one picture for colour, one for height. */
function leather() {
  const w = 2048, h = 1024, make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d'); }, skin = make(), bumps = make();
  skin.fillStyle = '#a8430f'; skin.fillRect(0, 0, w, h); bumps.fillStyle = '#6a6a6a'; bumps.fillRect(0, 0, w, h);
  const dot = (rgb, a) => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'), g = x.createRadialGradient(8, 8, 0, 8, 8, 8); g.addColorStop(0, `rgb(${rgb} / ${a})`); g.addColorStop(0.55, `rgb(${rgb} / ${a * 0.8})`); g.addColorStop(1, `rgb(${rgb} / 0)`); x.fillStyle = g; x.fillRect(0, 0, 16, 16); return c; };
  /* pebbles spread evenly over the ball, widened towards the poles where the picture is stretched */
  const high = dot('255 255 255', 1), warm = dot('214 104 40', 0.55), N = 15000, size = 11; for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + 0.5) / N, x = (i * 0.6180339887) % 1 * w, v = Math.acos(y) / Math.PI * h, wide = Math.min(w / 4, size / Math.max(0.03, Math.sqrt(1 - y * y))); for (const c of [[bumps, high], [skin, warm]]) { c[0].drawImage(c[1], x - wide / 2, v - size / 2, wide, size); if (x + wide / 2 > w) c[0].drawImage(c[1], x - wide / 2 - w, v - size / 2, wide, size); } }
  const a = skin.getImageData(0, 0, w, h), b = bumps.getImageData(0, 0, w, h);
  for (let j = 0, i = 0; j < h; j++) { const t = (j + 0.5) / h * Math.PI, y = Math.cos(t), r = Math.sin(t); for (let u = 0; u < w; u++, i += 4) { const f = (u + 0.5) / w * Math.PI * 2, x = -Math.cos(f) * r, z = Math.sin(f) * r, k = Math.min(Math.abs(y), Math.abs(z), Math.abs(Math.abs(x) - 0.6 - 0.16 * y * y)), m = Math.min(1, Math.max(0, (k - 0.018) / 0.01)), e = Math.min(1, Math.max(0, (k - 0.014) / 0.03)); a.data[i] = 20 + (a.data[i] - 20) * m; a.data[i + 1] = 16 + (a.data[i + 1] - 16) * m; a.data[i + 2] = 14 + (a.data[i + 2] - 14) * m; b.data[i] = b.data[i + 1] = b.data[i + 2] = b.data[i] * e; } }
  skin.putImageData(a, 0, 0); bumps.putImageData(b, 0, 0); return [new CanvasTexture(skin.canvas), new CanvasTexture(bumps.canvas)];
}

export class Play {
  constructor(canvas, room) {
    this.gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); this.gl.setClearColor(0, 0);
    this.scene = new Scene(); this.cam = new PerspectiveCamera(50, 1, 0.1, 40); const pm = new PMREMGenerator(this.gl); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose();
    this.room = new CanvasTexture(room); this.room.colorSpace = SRGBColorSpace; this.light = 1; this.score = 0; this.on = () => {};
    const glass = () => new ShaderMaterial({ ...GLASS, transparent: true, uniforms: { room: { value: this.room }, fit: { value: new Vector2(1, 1) }, flip: { value: 1 }, light: { value: 1 } } });
    this.mats = [glass()]; const [skin, bumps] = leather(); skin.colorSpace = SRGBColorSpace; skin.anisotropy = bumps.anisotropy = 4; this.skin = new MeshStandardMaterial({ map: skin, bumpMap: bumps, bumpScale: 1.6, roughness: 0.58, metalness: 0, envMapIntensity: 0.3, emissive: 0xff7a30, emissiveIntensity: 0 }); this.maps = [skin, bumps]; this.sun = new DirectionalLight(0xfff4e6, 2.8); this.sun.position.set(-2.2, 4, 2.4); this.scene.add(this.sun);
    this.ball = new Mesh(new SphereGeometry(0.27, 64, 48), this.skin); this.ball.quaternion.setFromAxisAngle(V(0.55, 0.75, 0.3).normalize(), 0.75); this.scene.add(this.ball);
    this.home = V(); this.vel = V(); this.spin = V(); this.trail = []; this.mode = 'home'; this.life = 0; this.hot = 0;
    const metal = new MeshStandardMaterial({ color: 0xe8e8ea, metalness: 1, roughness: 0.2 }), hoop = new Group(), rim = new Mesh(new TorusGeometry(0.44, 0.022, 12, 56), metal); rim.rotation.x = Math.PI / 2;
    const net = [], N = 12, at = (j, l) => { const a = (j + l * 0.5) / N * Math.PI * 2, r = 0.43 - l * 0.055; return [Math.cos(a) * r, -l * 0.13, Math.sin(a) * r]; }; for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) net.push(...at(i, k), ...at(i, k + 1), ...at(i, k), ...at(i - 1, k + 1));
    this.net = new LineSegments(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(net, 3)), new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    const board = new Mesh(slab(1.7, 1.05, 0.08, 0.04), this.mats[0]), mark = new Mesh(new TorusGeometry(0.26, 0.012, 4, 4, Math.PI * 2), new MeshBasicMaterial({ color: 0xffffff, side: DoubleSide })); board.position.set(0, 0.42, -0.52); mark.rotation.z = Math.PI / 4; const box = new Group(); box.add(mark); box.scale.set(1.25, 0.95, 1); box.position.set(0, 0.3, -0.49);
    hoop.add(rim, this.net, board, box); this.scene.add(hoop); this.hoop = hoop; this.grow = 0;
  }
  resize(w, h, dpr, fov) { this.W = w; this.H = h; this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = fov * 180 / Math.PI; this.cam.updateProjectionMatrix(); this.th = Math.tan(fov / 2); const hh = D * this.th, hw = hh * w / h; this.k = Math.min(1, hw / 1.25, hh / 1.3); this.big = w > h ? 1.3 : 1; this.home.set(0, -hh * 0.36, -D); if (this.mode === 'home') this.ball.position.copy(this.home); this.hoop.position.set(0, hh * 0.56, -D - 1.9); }
  aim(fx, fy, flip) { for (const m of this.mats) { m.uniforms.fit.value.set(fx, fy); m.uniforms.flip.value = flip; } }
  at(x, y, d = D) { return V((x / this.W * 2 - 1) * this.th * this.cam.aspect, (1 - y / this.H * 2) * this.th, -1).multiplyScalar(d).applyQuaternion(this.cam.quaternion); }
  over(x, y, slack) { const p = this.ball.position.clone().project(this.cam), r = 0.27 * this.k * this.big / this.ball.position.length() / this.th * this.H / 2; return Math.hypot((p.x + 1) / 2 * this.W - x, (1 - p.y) / 2 * this.H - y) < r + slack; }
  grab(g) { this.grip = g; this.mode = 'held'; this.trail = []; this.off = this.ball.position.clone().sub(this.at(g.x, g.y)); }
  drop() {
    this.grip = null; const a = this.trail[0], z = this.trail.at(-1), dt = a && z ? z.t - a.t : 0, v = dt > 0.02 ? z.p.clone().sub(a.p).divideScalar(dt) : V(); if (v.length() < 0.9) { this.mode = 'home'; this.vel.set(0, 0, 0); return; }
    /* a fair throw at the hoop is nudged onto the right arc */
    const b = this.ball.position, to = this.hoop.position.clone(); to.y += 0.05; const rise = Math.max(0.55, to.y + 0.75 - b.y), vy = Math.sqrt(2 * G * rise), T = vy / G + Math.sqrt(2 * Math.max(0.05, rise - (to.y - b.y)) / G), side = clamp(v.x / Math.max(1.4, v.y), -1.2, 1.2), up = v.y > 0.6, want = (to.x - b.x) / Math.max(1.4, to.y - b.y + 1), miss = up ? clamp((side - want) * 0.55, -1, 1) : side;
    this.vel.set((to.x - b.x) / T + (Math.abs(miss) < 0.42 ? 0 : miss * 1.1), up ? vy : v.y, up ? (to.z - b.z) / T : v.z - 1.5); this.spin.set(-7, 0, side * 2); this.mode = 'free'; this.life = 2.8; this.above = false;
  }
  step(dt, t, cam) {
    this.cam.quaternion.fromArray(cam); this.cam.updateMatrixWorld(); const b = this.ball.position, v = this.vel; this.grow += (1 - this.grow) * soft(dt, 6); this.hoop.scale.setScalar(this.k * this.grow); this.ball.scale.setScalar(this.k * this.big * this.grow * (1 + this.hot * 0.05)); this.net.scale.y += (1 - this.net.scale.y) * soft(dt, 6);
    if (this.grip) { this.off.multiplyScalar(1 - soft(dt, 6)); b.lerp(this.at(this.grip.x, this.grip.y).add(this.off), soft(dt, 24)); this.trail.push({ p: b.clone(), t }); while (this.trail.length > 2 && t - this.trail[0].t > 0.11) this.trail.shift(); }
    else if (this.mode === 'free') {
      v.y -= G * dt; b.addScaledVector(v, dt); const o = b.clone().sub(this.hoop.position), wy = Math.abs(b.z) * this.th * 0.9; if (b.y < -wy && v.y < 0) v.y *= -0.62; if (b.z < -6.4 && v.z < 0) v.z *= -0.6;
      if (o.y > 0) this.above = true; else if (this.above && v.y < 0) { this.above = false; if (Math.hypot(o.x, o.z) < 0.42) { this.score++; this.net.scale.y = 1.5; v.x *= 0.2; v.z = 0.5; this.on(this.score); } }
      if (o.z < -0.42 && Math.abs(o.x) < 0.9 && o.y > -0.1 && o.y < 1 && v.z < 0) v.z *= -0.5; if (this.spin.length() > 0.01) this.ball.quaternion.premultiply(new Quaternion().setFromAxisAngle(this.spin.clone().normalize(), this.spin.length() * dt)); if ((this.life -= dt) < 0) this.mode = 'home';
    } else b.lerp(this.home, soft(dt, 6));
    for (const m of this.mats) m.uniforms.light.value = this.light; this.skin.emissiveIntensity = this.hot * 0.07; this.sun.intensity = 1.5 + this.light * 1.1; this.gl.render(this.scene, this.cam);
  }
  end() { this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.room.dispose(); this.maps.forEach((m) => m.dispose()); this.gl.dispose(); this.gl.forceContextLoss(); }
}
