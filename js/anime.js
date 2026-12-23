// anime.js — всё, что делает картинку «кинематографичным аниме»: общий ветер, листва-карточки, деревья, рисованные облака
import { THREE, V3, U, Q, RNG, mix, clamp, smoothstep, fract, PI, TAU, sin, cos } from './core.js';
import { Geo } from './builder.js';
import { mats, patch as patchMat } from './material.js';

// ---------- ветер: один на траву, деревья, воду и дальние луга ----------
export const WDIR = [.86, .51];
// шум одинаковый в JS и GLSL (хэш без синусов — не зависит от точности)
const h3j = (x, y, z) => { x = fract(x * .1031); y = fract(y * .1031); z = fract(z * .1031); const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); x += d; y += d; z += d; return fract((x + y) * z); };
export const vn3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k; u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w); const f = (a, b, c) => h3j(i + a, j + b, k + c); return mix(mix(mix(f(0, 0, 0), f(1, 0, 0), u), mix(f(0, 1, 0), f(1, 1, 0), u), v), mix(mix(f(0, 0, 1), f(1, 0, 1), u), mix(f(0, 1, 1), f(1, 1, 1), u), v), w); };
// где лес, а где поляна: p — точка на сфере в метрах от центра планеты
export const forestAt = (x, y, z) => smoothstep(.455, .54, vn3(x / 170, y / 170, z / 170) * .68 + vn3(x / 58 + 7, y / 58, z / 58) * .32);
export const WIND = /* glsl */`
float wh3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float wh2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wn2(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(wh2(i),wh2(i+vec2(1.,0.)),f.x),mix(wh2(i+vec2(0.,1.)),wh2(i+vec2(1.,1.)),f.x),f.y); }
float wn3(vec3 p){ vec3 i=floor(p),f=p-i; f=f*f*(3.-2.*f); const vec2 e=vec2(0.,1.); return mix(mix(mix(wh3(i),wh3(i+e.yxx),f.x),mix(wh3(i+e.xyx),wh3(i+e.yyx),f.x),f.y),mix(mix(wh3(i+e.xxy),wh3(i+e.yxy),f.x),mix(wh3(i+e.xyy),wh3(i+e.yyy),f.x),f.y),f.z); }
// xy — направление и сила порыва в точке, z — гребень волны 0..1
vec3 windAt(vec2 p,float t){ const vec2 d=vec2(${WDIR[0]},${WDIR[1]}); float a=dot(p,d),b=dot(p,vec2(-d.y,d.x)); float w=wn2(vec2(a*.034-t*.62,b*.013+2.7)); float w2=wn2(vec2(a*.105-t*1.25,b*.06+7.1)); float big=wn2(vec2(a*.006-t*.05,b*.006)); float g=smoothstep(.34,.86,w*.72+w2*.36)*(.45+.75*big); return vec3(d*(.10+g*.95),g); }
float forestAt(vec3 p){ return smoothstep(.455,.54,wn3(p/170.)*.68+wn3(p/58.+vec3(7.,0.,0.))*.32); }`;

// ---------- картинки ----------
export const LEAF = { oak: 0, birch: 1, linden: 2, pine: 3, cherry: 4, maple: 5, willow: 6, fern: 7, bush: 8, head: 9 }; const NL = 10, LS = 512;
export const art = { leaf: { value: null }, ok: 0 };
const img = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
// запасная листва, если картинки не загрузились
function fallback(l) { const c = document.createElement('canvas'); c.width = c.height = LS; const g = c.getContext('2d'), r = RNG(l + 5), a = document.createElement('canvas'); a.width = a.height = LS; const m = a.getContext('2d'); const col = [['#3f7a22', '#8ab83c'], ['#5a8f35', '#b4d45c'], ['#468526', '#9cc84a'], ['#1f4a3a', '#4f8a5a'], ['#e88fae', '#fff0f4'], ['#b8481c', '#f0a030'], ['#6a8f58', '#b8cf90'], ['#3f8a2a', '#8fd04a'], ['#4a7f2c', '#9cc452'], ['#a89868', '#e8dcb0']][l]; g.fillStyle = col[0]; g.fillRect(0, 0, LS, LS); m.fillStyle = '#000'; m.fillRect(0, 0, LS, LS); for (let i = 0; i < 420; i++) { const t = r() * TAU, d = Math.sqrt(r()) * 215, x = 256 + cos(t) * d, y = 256 + sin(t) * d, s = r.range(13, 26), k = i / 420, an = r() * TAU; for (const [q, f] of [[g, `color-mix(in srgb, ${col[1]} ${Math.round(k * 80 + r() * 20)}%, ${col[0]})`], [m, '#fff']]) { q.save(); q.translate(x, y); q.rotate(an); q.fillStyle = f; q.beginPath(); q.ellipse(0, 0, s, s * .45, 0, 0, TAU); q.fill(); q.restore(); } } return [g, m]; }
export async function loadArt(maxTex) {
  const [lv, sk] = await Promise.all([img('assets/leaves.webp'), img('assets/sky.webp')]); const sz = Q.tex >= 1024 ? 512 : Q.tex >= 512 ? 384 : 256; const D = new Uint8Array(sz * sz * 4 * NL); const c = document.createElement('canvas'); c.width = c.height = sz; const g = c.getContext('2d', { willReadFrequently: true });
  for (let l = 0; l < NL; l++) { let A, B; g.globalCompositeOperation = 'copy'; if (lv) { const w = lv.width / NL; g.drawImage(lv, l * w, 0, w, w, 0, 0, sz, sz); A = g.getImageData(0, 0, sz, sz).data; g.drawImage(lv, l * w, w, w, w, 0, 0, sz, sz); B = g.getImageData(0, 0, sz, sz).data; } else { const [p, q] = fallback(l); g.drawImage(p.canvas, 0, 0, sz, sz); A = g.getImageData(0, 0, sz, sz).data; g.drawImage(q.canvas, 0, 0, sz, sz); B = g.getImageData(0, 0, sz, sz).data; } const o = l * sz * sz * 4; for (let y = 0; y < sz; y++) for (let x = 0; x < sz; x++) { const i = (y * sz + x) * 4, j = o + ((sz - 1 - y) * sz + x) * 4; D[j] = A[i]; D[j + 1] = A[i + 1]; D[j + 2] = A[i + 2]; D[j + 3] = B[i]; } }
  const t = new THREE.DataArrayTexture(D, sz, sz, NL); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; art.leaf.value = t;
  let im = sk; const mx = maxTex || 8192; if (sk && sk.width > mx) { im = document.createElement('canvas'); im.width = mx; im.height = Math.round(sk.height * mx / sk.width); im.getContext('2d').drawImage(sk, 0, 0, im.width, im.height); }
  const s = new THREE.Texture(im || Object.assign(document.createElement('canvas'), { width: 4, height: 8 })); s.premultiplyAlpha = false; s.wrapS = THREE.RepeatWrapping; s.wrapT = THREE.ClampToEdgeWrapping; s.minFilter = THREE.LinearMipmapLinearFilter; s.magFilter = THREE.LinearFilter; s.generateMipmaps = true; s.needsUpdate = true; U.tSkyA.value = s; art.ok = sk ? 1 : 0; leafMats();
}

// ---------- материал листвы ----------
const BK = `
#define BENDK(h) (min(h*h*.0065,.9)*1.2)
`;
const LV = /* glsl */`${BK}attribute vec4 lf; attribute vec3 lc; varying vec4 vLf; varying vec3 vLc; varying vec2 vLu; varying float vGu; uniform float uTime; ${WIND}`;
const LVM = /* glsl */`vLf=lf; vLu=uv; vLc=lc; vGu=0.;
#ifdef USE_INSTANCING
{ vec4 ip=instanceMatrix*vec4(transformed,1.); vec3 wd=windAt(instanceMatrix[3].xz,uTime); vGu=wd.z; float sc2=dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz); float hy=max(position.y,0.); vec3 of=vec3(wd.x,0.,wd.y)*BENDK(hy)*(1.+.3*sin(uTime*1.7+instanceMatrix[3].x*.3)); float ph=lf.z*6.28+ip.x+ip.z; of+=vec3(sin(uTime*(3.6+lf.z*2.)+ph),sin(uTime*(4.3+lf.z)+ph*1.7)*.7,cos(uTime*(3.1+lf.z*3.)+ph))*(.012+.075*wd.z)*lf.w; transformed+=of*mat3(instanceMatrix)/sc2; vLc*=.86+.28*wh2(floor(instanceMatrix[3].xz*3.)); vLc.r*=.92+.2*wh2(floor(instanceMatrix[3].zx*5.)); }
#endif
`;
const LA = /* glsl */`uniform highp sampler2DArray tLeaf; float leafA(vec2 u,float l){ vec2 d=vec2(textureSize(tLeaf,0).xy)*u; vec2 a=dFdx(d),b=dFdy(d); float m=.5*log2(max(max(dot(a,a),dot(b,b)),1.)); return texture(tLeaf,vec3(u,l)).a*(1.+.22*m); }`;
function leafMats() {
  mats.trunk = patchMat(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), { key: 'tr', spec: .12, vpars: 'uniform float uTime;' + BK + WIND, vertex: `
#ifdef USE_INSTANCING
{ vec3 wd=windAt(instanceMatrix[3].xz,uTime); float sc2=dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),hy=max(position.y,0.); transformed+=vec3(wd.x,0.,wd.y)*BENDK(hy)*(1.+.3*sin(uTime*1.7+instanceMatrix[3].x*.3))*mat3(instanceMatrix)/sc2; }
#endif
` });
  const m = mats.leaf = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .62, metalness: 0 }); m.alphaToCoverage = Q.msaa > 0;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { tLeaf: art.leaf }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LV).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + LVM);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLf; varying vec3 vLc; varying vec2 vLu; varying float vGu; uniform vec3 uAmb,uSunDir; uniform float uSnowK; ${LA}`)
      .replace('#include <color_fragment>', `float la=leafA(vLu,vLf.x); ${Q.msaa > 0 ? 'la=smoothstep(.5-fwidth(la)*.6-.02,.5+fwidth(la)*.6+.02,la); la*=smoothstep(.7,2.6,vViewPosition.z+fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.9-.4); if(la<.02) discard; diffuseColor.a=la;' : 'if(la<.5||vViewPosition.z<.7+fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*1.9) discard;'} vec3 lt=texture(tLeaf,vec3(vLu,vLf.x)).rgb; lt*=lt; diffuseColor.rgb=mix(lt*vLc*mix(.42,1.12,vLf.y),vec3(.78,.86,.97)*mix(.55,1.,lt.g*2.),uSnowK*smoothstep(.30,.78,vLf.y)*.86);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 { vec3 Lv=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); float nl=dot(normal,Lv); vec3 sc=directionalLights[0].color*sunShadow; vec3 bd=BRDF_Lambert(diffuseColor.rgb);
   // рисованная ступень: свет собирается в пятна, тень остаётся ровной
   float rm=smoothstep(-.12,.38,nl)*.78+.22*smoothstep(.45,.8,nl); reflectedLight.directDiffuse=bd*sc*rm*1.02;
   float tr=pow(max(dot(-geometryViewDir,Lv),0.),3.); reflectedLight.directDiffuse+=bd*vec3(1.25,1.3,.42)*sc*(tr*1.5+.32*smoothstep(.1,-.8,nl))*(.35+.65*vLf.y);
   reflectedLight.directSpecular*=.35*vLf.y; iblIrradiance*=.45+.55*vLf.y; irradiance+=uAmb*vLf.y; radiance*=.22*vLf.y; }`);
  };
  const d = mats.leafD = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = s => { Object.assign(s.uniforms, { uTime: U.uTime, tLeaf: art.leaf }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + LV).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + LVM); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLf; varying vec2 vLu; ${LA}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if(leafA(vLu,vLf.x)<.5) discard;'); };
}

// ---------- деревья ----------
class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.f = []; this.c = []; this.i = []; this.k = 0; }
  // карточка: центр, оси (уже с размером), нормаль освещения
  card(c, a, b, n, l, ao, ph, fl, col, v0 = 0) { const K = this.k; for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const w = v0 ? t : t - .5; this.p.push(c.x + a.x * s * .5 + b.x * w, c.y + a.y * s * .5 + b.y * w, c.z + a.z * s * .5 + b.z * w); this.n.push(n.x, n.y, n.z); this.u.push(s * .5 + .5, t); this.f.push(l, ao, ph, fl); this.c.push(col.r, col.g, col.b); } this.i.push(K, K + 1, K + 2, K, K + 2, K + 3); this.k += 4; }
  geo() { const g = new THREE.BufferGeometry(); const A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('lf', this.f, 4); A('lc', this.c, 3); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
const rv = r => V3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(); const perp = (n, r) => { const a = rv(r); return a.addScaledVector(n, -a.dot(n)).normalize(); };
const T = {
  oak: { H: 10.2, tr: .42, y: 0.7, R: [4.4, 3.0], n: 32, cr: 1.55, m: 17, s: 1.18, col: [0x9fb878, 0xd2e09a], bark: 0x7a6048, lay: 'oak', spread: 1 },
  linden: { H: 12.2, tr: .36, y: 0.67, R: [3.4, 4.0], n: 32, cr: 1.45, m: 17, s: 1.12, col: [0x9cc07a, 0xdcf0a0], bark: 0x6a5a4a, lay: 'linden', spread: .8 },
  birch: { H: 12.8, tr: .19, y: 0.68, R: [1.9, 3.9], n: 20, cr: 1.05, m: 14, s: 1.05, col: [0xb8cc8c, 0xeaf5a8], bark: 0xffffff, lay: 'birch', spread: .6, droop: .5 },
  poplar: { H: 13, tr: .24, y: .56, R: [1.25, 5.8], n: 22, cr: 1.0, m: 13, s: 0.95, col: [0x86a868, 0xc4d890], bark: 0x8a7a68, lay: 'linden', spread: .4 },
  cherry: { H: 6.8, tr: .3, y: 0.72, R: [3.9, 2.0], n: 28, cr: 1.3, m: 16, s: 1.1, col: [0xe8c4d4, 0xffffff], bark: 0x5a4038, lay: 'cherry', spread: 1.2 },
  maple: { H: 9.6, tr: .32, y: 0.7, R: [3.6, 2.9], n: 28, cr: 1.4, m: 16, s: 1.15, col: [0xe0b8a0, 0xffffff], bark: 0x5f4a3c, lay: 'maple', spread: 1 },
  apple: { H: 5, tr: .22, y: 0.68, R: [2.4, 1.6], n: 15, cr: 1.0, m: 14, s: 0.92, col: [0xa8c080, 0xdcf0b0], bark: 0x6f5a48, lay: 'bush', spread: 1 },
};
const cA = new THREE.Color(), cB = new THREE.Color();
const lerpC = (a, b, t, o = new THREE.Color()) => o.copy(cA.set(a)).lerp(cB.set(b), t);
function broad(o, r) {
  const g = new Geo(), hi = new Leaves(), lo = new Leaves(), L = LEAF[o.lay], C = V3(0, o.H * o.y, 0), top = []; g.set(o.lay === 'birch' ? 'birch' : 'bark', o.bark); g.ro = 0; const lean = V3(r.range(-.5, .5), 0, r.range(-.5, .5)); const tp = t => V3(lean.x * t * t * 1.4 + sin(t * 4 + r.s0) * .12, -.4 + t * o.H * .82, lean.z * t * t * 1.4 + cos(t * 3.3) * .12);
  g.tube([0, .08, .2, .4, .6, .8, 1].map(tp), t => o.tr * (t < .1 ? 1.75 - t * 7.5 : 1.02 - t * .86), 10, { open: true, smooth: 12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + r() * .6, q = r.range(1.9, 2.7); g.tube([[cos(a) * o.tr * .55, .62, sin(a) * o.tr * .55], [cos(a) * o.tr * 1.15, .16, sin(a) * o.tr * 1.15], [cos(a) * o.tr * q, -.22, sin(a) * o.tr * q], [cos(a) * o.tr * (q + .8), -.6, sin(a) * o.tr * (q + .8)]], t => o.tr * .34 * (1 - t * .55), 6, { open: true }); }
  for (let i = 0; i < o.n; i++) { // комки кроны по спирали Фибоначчи, чуть сплюснутые снизу
    const y = 1 - (i + .5) / o.n * 1.72, a = i * 2.39996 + r.range(-.35, .35), q = Math.sqrt(Math.max(0, 1 - y * y)), k = r.range(.62, .98); const d = V3(cos(a) * q, y, sin(a) * q); const c = V3(d.x * o.R[0] * k, d.y * o.R[1] * k * (y < 0 ? .72 : 1), d.z * o.R[0] * k).add(C); top.push({ c, d });
    const from = tp(clamp((c.y - .6 - Math.hypot(c.x, c.z) * .55 + .4) / (o.H * .82), .24, .95)); const md = from.clone().lerp(c, .55); md.y -= Math.hypot(c.x - from.x, c.z - from.z) * .12; g.tube([from, md, c.clone().lerp(md, .15)], t => o.tr * mix(.3, .07, t), 6, { open: true });
    const cr = o.cr * r.range(.78, 1.2); const put = (S, m, s, spread) => { for (let j = 0; j < m; j++) { const dd = rv(r); if (dd.dot(d) < -.35) dd.negate(); if (dd.y < -.55) dd.y *= .3; dd.normalize(); const p = c.clone().addScaledVector(dd, cr * r.range(.45, 1) * spread); const n = dd.clone().multiplyScalar(.75).addScaledVector(rv(r), .55).normalize(); const u = perp(n, r), v = n.clone().cross(u); if (o.droop) { v.set(0, 1, 0).addScaledVector(n, -n.y).normalize(); u.copy(v).cross(n); } const z = s * r.range(.8, 1.25); const sn = dd.clone().multiplyScalar(.62).addScaledVector(d, .5).add(V3(0, .16, 0)).normalize(); const ao = clamp(.36 + .4 * (dd.y * .5 + .5) + .3 * (d.y * .5 + .5) - (dd.dot(d) < 0 ? .22 : 0), 0, 1); S.card(p, u.multiplyScalar(z), v.multiplyScalar(z), sn, L, ao, r(), 1, lerpC(o.col[0], o.col[1], clamp(ao + r.range(-.25, .15), 0, 1))); } }; put(hi, o.m, o.s, 1); put(lo, 4, o.s * 2.1, .72);
  }
  const gl = new Geo(); gl.set(o.lay === 'birch' ? 'birch' : 'bark', o.bark); gl.ro = 0; gl.tube([0, .3, .65, 1].map(tp), t => o.tr * (1.05 - t * .86), 5, { open: true }); return { trunk: g.finish(), tlo: gl.finish(), hi: hi.geo(), lo: lo.geo(), r: o.tr };
}
function spruce(o, r) {
  const g = new Geo(), hi = new Leaves(), lo = new Leaves(); g.set('bark', 0x5a4636); g.ro = 0; g.tube([[0, -.4, 0], [.04, o.H * .5, 0], [0, o.H * .97, .03]], t => o.tr * (1 - t * .94), 8, { open: true }); const tiers = o.t;
  for (let i = 0; i < tiers; i++) { const t = i / (tiers - 1), y = mix(o.H * .13, o.H * .97, t ** .92), R = o.R * (1 - t) ** .85 + .35; const k = Math.round(mix(8, 4, t)); for (let j = 0; j < k; j++) { const a = j / k * TAU + i * 1.1 + r.range(-.2, .2), dr = mix(-.32, .25, t) + r.range(-.1, .1); const out = V3(cos(a) * cos(dr), sin(dr), sin(a) * cos(dr)), side = V3(-sin(a), 0, cos(a)), up = out.clone().cross(side).negate(); if (up.y < 0) up.negate(); const L = R * r.range(.85, 1.15), roll = r.range(-.35, .35); const s2 = side.clone().multiplyScalar(cos(roll)).addScaledVector(up, sin(roll)); const n = V3(cos(a) * .6, .75, sin(a) * .6).normalize(), ao = clamp(.45 + t * .4 + r.range(-.1, .15), 0, 1); hi.card(V3(0, y + r.range(-.12, .12), 0), s2.multiplyScalar(L * .78), out.clone().multiplyScalar(L), n, LEAF.pine, ao, r(), .5, lerpC(o.col[0], o.col[1], r()), 1); if (i % 2 === 0 && j % 2 === 0) lo.card(V3(0, y, 0), side.clone().multiplyScalar(L * 1.5), out.clone().multiplyScalar(L * 1.12), n, LEAF.pine, ao, r(), .5, lerpC(o.col[0], o.col[1], r()), 1); } }
  for (let j = 0; j < 3; j++) { const a = j * PI / 3; const c = lerpC(o.col[0], o.col[1], .5); hi.card(V3(0, o.H * .86, 0), V3(cos(a) * .8, 0, sin(a) * .8), V3(0, o.H * .17, 0), V3(-sin(a), .5, cos(a)).normalize(), LEAF.pine, .85, .3, .5, c, 1); for (const S of [lo]) S.card(V3(0, o.H * .1, 0), V3(cos(a) * o.R * 1.5, 0, sin(a) * o.R * 1.5), V3(0, o.H * .93, 0), V3(-sin(a), .4, cos(a)).normalize(), LEAF.pine, .5, .3, .3, c, 1); }
  const gl = new Geo(); gl.set('bark', 0x5a4636); gl.ro = 0; gl.tube([[0, -.4, 0], [0, o.H * .6, 0]], t => o.tr * (1 - t * .6), 5, { open: true }); return { trunk: g.finish(), tlo: gl.finish(), hi: hi.geo(), lo: lo.geo(), r: o.tr };
}
function willow(o, r) {
  const b = broad({ ...T.oak, H: 7.6, tr: .4, y: .66, R: [3.4, 1.9], n: 16, cr: 1.2, m: 5, s: 1.3, col: [0xa8b88c, 0xdce8b8], bark: 0x7a6c58, lay: 'willow' }, r); const hi = new Leaves(), lo = new Leaves(); const c0 = 0x9cb080, c1 = 0xe4f0c0;
  for (let i = 0; i < 120; i++) { const a = r() * TAU, q = Math.sqrt(r.range(.12, 1)), R = 3.9 * q, y = 5 + Math.sqrt(1 - q * q * .9) * 2.5, h = r.range(2.4, 4.6) * (.55 + q * .5), w = r.range(1.1, 1.8); const n = V3(cos(a), .25, sin(a)).normalize(), u = V3(-sin(a), 0, cos(a)).applyAxisAngle(V3(0, 1, 0), r.range(-.7, .7)); const ao = clamp(.35 + q * .5 + r.range(-.12, .12), 0, 1); const put = (S, k) => S.card(V3(cos(a) * R, y - h, sin(a) * R), u.clone().multiplyScalar(w * k), V3(cos(a) * .25, h, sin(a) * .25), n, LEAF.willow, ao, r(), 1.6, lerpC(c0, c1, ao), 1); put(hi, 1); if (i % 4 === 0) put(lo, 2); }
  const cat = (A, B) => { for (const k of ['p', 'n', 'u', 'f', 'c']) A[k].push(...B[k]); A.i.push(...B.i.map(v => v + A.k)); A.k += B.k; return A; }; return { trunk: b.trunk, tlo: b.tlo, hi: hi.geo(), lo: lo.geo(), r: .4 };
}
function bush(o, r) { const hi = new Leaves(), lo = new Leaves(), L = LEAF[o.lay || 'bush']; for (let i = 0; i < 7; i++) { const a = i * 2.4, q = i ? r.range(.35, .8) : 0, c = V3(cos(a) * q, r.range(.35, .75), sin(a) * q); const put = (S, m, s) => { for (let j = 0; j < m; j++) { const d = rv(r); d.y = Math.abs(d.y) * .9 + .05; d.normalize(); const p = c.clone().addScaledVector(d, r.range(.2, .5)), n = d.clone().addScaledVector(rv(r), .5).normalize(), u = perp(n, r), v = n.clone().cross(u), z = s * r.range(.8, 1.2); const ao = clamp(.35 + p.y * .5, 0, 1); S.card(p, u.multiplyScalar(z), v.multiplyScalar(z), d.clone().add(V3(0, .3, 0)).normalize(), L, ao, r(), 1, lerpC(o.col[0], o.col[1], ao)); } }; put(hi, 7, .95); put(lo, 2, 1.5); } return { trunk: null, hi: hi.geo(), lo: lo.geo() }; }
function fern(o, r) { const hi = new Leaves(), lo = new Leaves(); const n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU + r.range(-.2, .2), L = r.range(.9, 1.4), el = r.range(.55, 1.05); const out = V3(cos(a) * cos(el), sin(el), sin(a) * cos(el)), sd = V3(-sin(a), 0, cos(a)); const N = V3(-cos(a) * .3, 1, -sin(a) * .3).normalize(); const col = lerpC(o.col[0], o.col[1], r()); hi.card(V3(0, -.05, 0), sd.clone().multiplyScalar(L * .5), out.multiplyScalar(L), N, LEAF.fern, .8, r(), 1.2, col, 1); if (i % 2) lo.card(V3(0, -.05, 0), sd.clone().multiplyScalar(L * .9), out, N, LEAF.fern, .8, r(), 1, col, 1); } return { trunk: null, hi: hi.geo(), lo: lo.geo() }; }
export function makeTree(kind, seed, tint) {
  const r = RNG(seed); r.s0 = seed; const tc = o => tint ? { ...o, col: o.col.map(c => new THREE.Color(c).multiply(new THREE.Color(tint)).getHex()) } : o; if (T[kind]) return broad(tc(T[kind]), r); if (kind === 'spruce') return spruce(tc({ H: 11, tr: .26, R: 3.1, t: 17, col: [0x9cb8a4, 0xe0f0d8] }), r); if (kind === 'larch') return spruce(tc({ H: 13.5, tr: .24, R: 2.3, t: 20, col: [0xa8c08c, 0xe8f0b0] }), r); if (kind === 'willow') return willow({}, r); if (kind === 'fern') return fern(tc({ col: [0xa0c080, 0xe8ffc0] }), r); return bush(tc({ lay: kind === 'rosebush' ? 'cherry' : 'bush', col: kind === 'rosebush' ? [0xc89cb0, 0xffffff] : [0x9cb47c, 0xdcecb0] }), r);
}

// ---------- дальний лес: каждое дерево — картинка, снятая с настоящей модели ----------
export function impostors(renderer, list) {
  const S = 256, G = 4, rt = new THREE.WebGLRenderTarget(S * G, S * G, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 4 }); const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, .1, 80);
  const vs = `out vec2 vU; out vec4 vL; out vec3 vC; out vec4 vT; in vec4 lf; in vec3 lc; in vec4 tint; void main(){ vU=uv; vL=lf; vC=lc; vT=tint; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
  const ml = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { tLeaf: art.leaf, uSnowK: U.uSnowK }, vertexShader: vs, fragmentShader: `precision highp float; precision highp sampler2DArray; uniform float uSnowK; uniform sampler2DArray tLeaf; in vec2 vU; in vec4 vL; in vec3 vC; out vec4 o; void main(){ vec4 t=texture(tLeaf,vec3(vU,vL.x)); if(t.a<.45) discard; vec3 lt=t.rgb*t.rgb; o=vec4(sqrt(mix(lt*vC*mix(.42,1.12,vL.y),vec3(.78,.86,.97)*mix(.55,1.,lt.g*2.),uSnowK*smoothstep(.30,.78,vL.y)*.86)),1.); }` });
  const mt = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: {}, vertexShader: vs, fragmentShader: `precision highp float; in vec4 vT; out vec4 o; void main(){ o=vec4(vT.rgb*.62,1.); }` });
  const old = renderer.getRenderTarget(), ac = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.autoClear = false; renderer.setRenderTarget(rt); renderer.setClearColor(0x55702a, 0); renderer.clear(); const out = [];
  list.forEach((t, i) => { const L = new THREE.Mesh(t.hi, ml), K = t.trunk && new THREE.Mesh(t.trunk, mt); sc.clear(); sc.add(L); if (K) sc.add(K); for (const m of sc.children) m.frustumCulled = false; t.hi.computeBoundingBox(); const b = t.hi.boundingBox, w = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 1.02, h = b.max.y * 1.02; cam.left = -w; cam.right = w; cam.top = h; cam.bottom = 0; cam.position.set(0, 0, 40); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const x = i % G * S, y = Math.floor(i / G) * S; rt.viewport.set(x, y, S, S); rt.scissor.set(x, y, S, S); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); out.push({ w: w * 2, h, u: i % G / G, v: Math.floor(i / G) / G }); });
  rt.viewport.set(0, 0, S * G, S * G); rt.scissorTest = false; renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setClearColor(cc, ca);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7 }); m.alphaToCoverage = Q.msaa > 0; m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { tImp: { value: rt.texture } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 ia,ib,ic; varying vec3 vIu; varying float vIg; uniform float uTime; ${WIND}`).replace('#include <beginnormal_vertex>', `vec3 cl=-transpose(mat3(modelMatrix))*modelMatrix[3].xyz; vec3 up=ib.xyz,tc=normalize(cl-ia.xyz),sd=normalize(cross(up,tc)); vIu=vec3(ic.xy+uv*.25,uv.y); vec3 wd=windAt(ia.xz,uTime); vIg=wd.z; vec3 objectNormal=normalize(sd*position.x*1.9+up*(position.y-.35)*1.5+tc*.55);`).replace('#include <begin_vertex>', `vec3 transformed=ia.xyz+(sd*position.x*ic.z*(ib.w>0.?1.:-1.)+up*position.y*ic.w)*ia.w+vec3(wd.x,0.,wd.y)*position.y*position.y*.4;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vIu; varying float vIg; uniform sampler2D tImp; uniform vec3 uSunDir;`).replace('#include <color_fragment>', `vec4 it=texture2D(tImp,vIu.xy); float la=it.a*1.3; ${Q.msaa ? 'la=smoothstep(.3,.75,la); if(la<.03) discard; diffuseColor.a=la;' : 'if(la<.5) discard;'} diffuseColor.rgb=it.rgb*it.rgb/max(it.a*it.a,.2);`).replace('#include <normal_fragment_begin>', 'float faceDirection=1.; vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
 { vec3 Lv=normalize((viewMatrix*vec4(uSunDir,0.)).xyz); float nl=dot(normal,Lv); vec3 sc=directionalLights[0].color*mix(sunShadow,1.,.35); vec3 bd=BRDF_Lambert(diffuseColor.rgb); reflectedLight.directDiffuse=bd*sc*smoothstep(-.25,.5,nl)*1.05; reflectedLight.directDiffuse+=bd*vec3(1.25,1.3,.42)*sc*(pow(max(dot(-geometryViewDir,Lv),0.),3.)*1.1+.2*smoothstep(.1,-.8,nl)); reflectedLight.directSpecular*=0.; radiance*=.12; iblIrradiance*=.55+.4*vIu.z; }`); };
  m.customProgramCacheKey = () => 'imp'; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const cap = 16000; for (const n of ['ia', 'ib', 'ic']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); g.instanceCount = 0; const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.receiveShadow = true; return { me, info: out, cap, tex: rt.texture };
}
