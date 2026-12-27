/* The hero: one lamp, one wall, one person.
   The visitor holds the lamp. Its circle and the shadow it throws move on the wall behind,
   and the name is written so that it is always the opposite of whatever it crosses.
   The portrait itself is never bent or redrawn: depth comes from the layers sliding apart. */
import { whileVisible, calm, clamp, ease, span } from './scroll.js';
import { isDark } from './theme.js';

const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
const FRAG = `#version 300 es
precision highp float; out vec4 o; uniform vec2 res, light, throwBy, body, bodySize, slide; uniform float radius, dark, cover, gone, soft; uniform sampler2D me, word;
float shape(vec2 at, float lod){ vec2 q=(at-body)/bodySize+vec2(.5,1.); if(q.y>.995) q.y=.995; if(q.x<0.||q.x>1.||q.y<0.) return 0.; return textureLod(me,q,lod).a; }
void main(){ vec2 at=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/res.y; float w=res.x/res.y;
  float beam=1.-smoothstep(radius*(1.-soft),radius*(1.+soft),length(at-light));
  /* the shadow is the portrait's own outline, a little bigger, thrown away from the lamp */
  vec2 c=body-vec2(0.,bodySize.y*.62), sh=c+(at-c-throwBy)/1.07; float s=0., n=0., far=.006+length(throwBy)*.035;
  for(int i=0;i<14;i++){ float a=float(i)*2.39996, d=sqrt((float(i)+.5)/14.); s+=shape(sh+vec2(cos(a),sin(a))*d*far,2.5); n+=1.; } s/=n; s*=smoothstep(.02,.1,length(throwBy)); /* a lamp straight ahead hides the shadow, so it never reads as a halo */
  float glow=1.-.16*smoothstep(0.,radius*1.1,length(at-light));
  float lit=mix(mix(.875,1.,beam)*(1.-s*.86),beam*glow*(1.-s*.97),dark); lit=mix(lit,dark,1.-smoothstep(cover*.94,cover*1.06+.001,length(at-light)));
  vec2 q=(at-body)/bodySize+vec2(.5,1.); vec4 m=texture(me,q); float a=(1.-gone)*step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);
  float near=.86+.14*(1.-smoothstep(.1,.9,length(at-light))); float v=lit*(1.-m.a*a)+m.r*near*a;
  float t=texture(word,(gl_FragCoord.xy/res*vec2(1.,-1.)+vec2(0.,1.))+slide).r*(1.-gone);
  v=mix(v,1.-smoothstep(.36,.6,v),t); v+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; o=vec4(vec3(v),1.); }`;

export function lamp(section) {
  const canvas = section.querySelector('canvas'), stage = section.querySelector('.stage'), photo = section.querySelector('.me'), words = [...section.querySelectorAll('[data-ink]')];
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(prog, s); }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const U = new Proxy({}, { get: (t, k) => (t[k] ??= gl.getUniformLocation(prog, k)) });
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const P = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(P); gl.vertexAttribPointer(P, 2, gl.FLOAT, false, 0, 0);
  const tex = (unit, min) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  tex(0, gl.LINEAR_MIPMAP_LINEAR); tex(1, gl.LINEAR); gl.uniform1i(U.me, 0); gl.uniform1i(U.word, 1);

  let W = 0, H = 0, body = null, ready = false;
  function paint() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return;
    const dpr = Math.min(devicePixelRatio || 1, W > 1700 ? 1.5 : 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    const ctx = c.getContext('2d'); ctx.fillRect(0, 0, c.width, c.height); ctx.scale(dpr, dpr); ctx.fillStyle = '#fff';
    const box = stage.getBoundingClientRect(), range = document.createRange();
    for (const n of words) {
      const cs = getComputedStyle(n), node = n.firstChild; ctx.font = `${cs.fontWeight} ${parseFloat(cs.fontSize)}px "Mona Sans"`;
      const m = ctx.measureText('x'), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
      for (let i = 0; i < node.length; i++) { range.setStart(node, i); range.setEnd(node, i + 1); const r = range.getBoundingClientRect(); if (r.width) ctx.fillText(node.data[i], r.left - box.left, r.top - box.top + (r.height - up - down) / 2 + up); }
    }
    gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    body = { x: photo.offsetLeft, y: photo.offsetTop + photo.offsetHeight, w: photo.offsetWidth, h: photo.offsetHeight };
    gl.uniform2f(U.res, canvas.width, canvas.height); gl.uniform2f(U.bodySize, body.w / H, body.h / H);
    ready = true; section.classList.add('live');
  }

  const now = { x: -0.35, y: -0.3 }, vel = { x: 0, y: 0 }, aim = { x: 0, y: 0, t: -9 }; let clock = 0;
  const at = (e) => { const r = stage.getBoundingClientRect(); aim.x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); aim.y = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1); aim.t = clock; };
  stage.addEventListener('pointermove', at, { passive: true }); stage.addEventListener('pointerdown', at, { passive: true });

  whileVisible(section, (dt, t) => {
    if (!ready) return;
    clock = t;
    const p = clamp(-section.getBoundingClientRect().top / Math.max(1, section.offsetHeight - innerHeight));
    const goal = t - aim.t < 4 ? aim : calm.matches ? { x: -0.35, y: -0.3 } : { x: -0.1 + 0.55 * Math.sin(t * 0.5 - 1), y: -0.3 + 0.22 * Math.sin(t * 0.37) };
    const steps = 3, h = dt / steps;
    if (calm.matches) { now.x = goal.x; now.y = goal.y; }
    else for (let i = 0; i < steps; i++) for (const k of ['x', 'y']) { vel[k] += ((goal[k] - now[k]) * 34 - vel[k] * 10.5) * h; now[k] += vel[k] * h; }

    const w = W / H, dark = isDark() ? 1 : 0, cx = body.x / H, head = (body.y - body.h * 0.74) / H, out = ease(span(p, 0.08, 0.72));
    const size = Math.min(body.h / H * 0.46, w * 0.47);
    gl.uniform2f(U.light, cx + now.x * Math.min(w * 0.3, 0.42), head + 0.05 + now.y * 0.2);
    gl.uniform2f(U.throwBy, -now.x * 0.25 * Math.min(1, w), -now.y * 0.11 + 0.02);
    gl.uniform1f(U.radius, size); gl.uniform1f(U.soft, 0.045);
    gl.uniform2f(U.body, cx - now.x * 0.014, body.y / H + p * 0.1); gl.uniform2f(U.slide, now.x * 0.006, now.y * 0.005);
    gl.uniform1f(U.dark, dark); /* scrolling turns the wall into the next section, spreading out from the lamp */ gl.uniform1f(U.cover, out ** 1.6 * 2.3 * Math.max(1, w)); gl.uniform1f(U.gone, ease(span(p, 0.6, 0.92)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  Promise.all([document.fonts.load('680 80px "Mona Sans"'), photo.decode()]).then(() => {
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); /* keeps hair edges clean when the photo is scaled */ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo); gl.generateMipmap(gl.TEXTURE_2D);
    paint(); new ResizeObserver(paint).observe(stage);
  }).catch(() => {});
}
