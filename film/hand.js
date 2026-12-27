/* A 3D hand in black and white, posed by how closed the pinch is. */
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
const CH = { thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'] }; for (const n of ['index', 'middle', 'ring', 'pinky']) CH[n] = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((k) => `${n}-finger-${k}`);
const v = (...a) => new T.Vector3(...a);
export class HandRig {
  constructor(canvas, w, h) {
    this.w = w; this.h = h; const g = this.gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); g.setPixelRatio(1.25); g.setSize(w, h, false); g.toneMapping = T.ACESFilmicToneMapping; g.toneMappingExposure = 0.95; g.shadowMap.enabled = true; g.shadowMap.type = T.PCFShadowMap;
    this.scene = new T.Scene(); this.scene.environment = new T.PMREMGenerator(g).fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.35;
    this.cam = new T.PerspectiveCamera(30, w / h, 0.05, 10); this.cam.position.z = 1.3; this.cam.updateMatrixWorld();
    const sun = new T.DirectionalLight(0xffffff, 3.1); sun.position.set(-1.1, 1.5, 1.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -0.4, right: 0.4, top: 0.4, bottom: -0.4, near: 0.1, far: 5 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.002; this.scene.add(sun); this.sun = sun;
    this.root = new T.Group(); this.scene.add(this.root);
  }
  async load(url) {
    const g = (await new GLTFLoader().loadAsync(url)).scene; this.root.add(g); this.j = {}; g.traverse((o) => { if (o.isBone || /finger|thumb|wrist/.test(o.name)) this.j[o.name] = o; if (o.isMesh) { this.mesh = o; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.material = new T.MeshPhysicalMaterial({ color: 0x9c9c9c, roughness: 0.55, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0xffffff }); } });
    this.rest = Object.fromEntries(Object.entries(this.j).map(([k, o]) => [k, [o.position.clone(), o.quaternion.clone()]]));
    const sl = new T.Mesh(new T.CylinderGeometry(0.052, 0.031, 0.62, 48, 1), new T.MeshStandardMaterial({ color: 0x17171a, roughness: 0.95 })); sl.scale.z = 0.8; sl.castShadow = sl.receiveShadow = true; this.sleeve = sl; g.add(sl);
    const cuff = new T.Mesh(new T.TorusGeometry(0.029, 0.005, 16, 48), sl.material); cuff.rotation.x = Math.PI / 2; cuff.scale.y = 0.8; this.cuff = cuff; g.add(cuff); this.g = g;
  }
  bend(chain, from, axis, a) { const b = this.j[chain[from]], q = new T.Quaternion().setFromAxisAngle(v(...axis).applyQuaternion(b.quaternion).normalize(), a), c = b.position.clone(); for (let i = from; i < chain.length; i++) { const o = this.j[chain[i]]; o.position.sub(c).applyQuaternion(q).add(c); o.quaternion.premultiply(q); } }
  /* pinch 0 to 1, tip at x, y on screen */
  draw({ x, y, pinch, size = 1, roll = 0 }) {
    for (const k in this.rest) { this.j[k].position.copy(this.rest[k][0]); this.j[k].quaternion.copy(this.rest[k][1]); }
    const F = (n, a, b, c) => { this.bend(CH[n], 0, [1, 0, 0], -a); this.bend(CH[n], 1, [1, 0, 0], -b); this.bend(CH[n], 2, [1, 0, 0], -c); };
    const p = pinch; F('index', 0.3 + p * 0.52, 0.42 + p * 0.5, 0.18 + p * 0.22); F('middle', 0.42 + p * 0.1, 0.5 + p * 0.05, 0.25); F('ring', 0.58 + p * 0.08, 0.62, 0.3); F('pinky', 0.62 + p * 0.06, 0.66, 0.3);
    /* the thumb goes to meet the index finger */
    const T4 = CH.thumb.map((k) => this.j[k]), tip = T4[3], goal = this.j['index-finger-tip'].position.clone().add(v(0, 0, 0.0)), start = tip.position.clone(), pad = v(0, -0.011, 0).applyQuaternion(this.j['index-finger-tip'].quaternion), want = start.lerp(goal.add(pad), 0.25 + 0.75 * p);
    for (let n = 0; n < 24; n++) for (let i = 2; i >= 0; i--) { const c = T4[i].position.clone(), a = tip.position.clone().sub(c).normalize(), b = want.clone().sub(c).normalize(), q = new T.Quaternion().setFromUnitVectors(a, b); q.slerp(new T.Quaternion(), [0.35, 0.6, 0.75][i]); for (let k = i; k < 4; k++) { T4[k].position.sub(c).applyQuaternion(q).add(c); T4[k].quaternion.premultiply(q); } }
    const wr = this.rest.wrist[0]; this.sleeve.position.copy(wr).add(v(0, 0.328, 0)); this.cuff.position.copy(wr).add(v(0, 0.019, 0));
    this.root.rotation.set(...(this.turn ?? [0, 0, 0])); this.root.rotation.z += roll; this.root.scale.setScalar(size); this.root.position.set(0, 0, 0); this.root.updateMatrixWorld(true);
    const a = this.j['index-finger-tip'].getWorldPosition(v()), b = this.j['thumb-tip'].getWorldPosition(v()), m = a.add(b).multiplyScalar(0.5), th = Math.tan(15 * Math.PI / 180) * 1.3; this.root.position.set((x / this.w * 2 - 1) * th * this.w / this.h - m.x, (1 - y / this.h * 2) * th - m.y, -m.z); this.gap = 0; this.root.updateMatrixWorld(true); this.sun.target.position.copy(this.root.position); this.sun.target.updateMatrixWorld(); this.gl.render(this.scene, this.cam);
  }
}
