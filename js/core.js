// core.js — общие вещи: качество, глобальные uniform-ы, случайность, шум (одинаковый в JS и GLSL)
import * as THREE from 'three';
export { THREE };

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2, PI = Math.PI;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
export const dampAng = (a, b, k, dt) => a + angDiff(a, b) * (1 - Math.exp(-k * dt));
export const { sin, cos, abs, sqrt, floor, min, max, exp, atan2, hypot, sign, round } = Math;
export const pow = (a, b) => Math.pow(Math.max(a, 0), b);
export const fract = x => x - Math.floor(x);

export function RNG(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  r.range = (p, q) => p + (q - p) * r();
  r.int = (p, q) => Math.floor(p + (q - p + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.sign = () => r() < .5 ? -1 : 1;
  return r;
}
export const hash1 = n => fract(Math.sin(n * 127.1) * 43758.5453);

// ---------- качество ----------
export const QUALITY = {
  ultra: { gi: 1, name: 'Ультра', pom: 36, pomS: 12, pomR: 22, tess: 2, paint: 5, lampSh: 1024, fog: 26, bits: 5200, tex: 1024, scale: 1, msaa: 4, shadow: 4096, shadowFar: 2048, ao: 1, clouds: 1, cloudSteps: 44, lod: 2.6, grass: 1, veg: 1, ssr: 1, slots: 900, tile: 128, bloom: 7, points: 8, atmo: 14 },
  high:  { gi: 1, name: 'Высокое', pom: 14, pomS: 6, pomR: 11, paint: 5, lampSh: 512, fog: 20, bits: 3600, tex: 1024, scale: 1, msaa: 4, shadow: 2048, shadowFar: 2048, ao: 1, clouds: 1, cloudSteps: 30, lod: 2.1, grass: .7, veg: .8, ssr: 1, slots: 700, tile: 128, bloom: 7, points: 8, atmo: 12 },
  medium:{ name: 'Среднее', paint: 4.2, near: 60, farN: 3, lampSh: 0, fog: 14, bits: 1500, tex: 512, scale: .85, msaa: 0, shadow: 2048, shadowFar: 1024, ao: 1, clouds: 1, cloudSteps: 20, lod: 1.7, grass: .4, veg: .55, ssr: 0, slots: 500, tile: 128, bloom: 6, points: 6, atmo: 9 },
  low:   { name: 'Лёгкое', paint: 3.4, near: 32, farN: 5, lampSh: 0, fog: 8, bits: 420, tex: 256, scale: .65, msaa: 0, shadow: 1024, shadowFar: 1024, ao: 0, clouds: 1, cloudSteps: 12, lod: 1.25, grass: .15, veg: .3, ssr: 0, slots: 256, tile: 64, bloom: 5, points: 4, atmo: 7 },
};
export const isTouch = typeof window !== 'undefined' && (('ontouchstart' in window) || navigator.maxTouchPoints > 1) && matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);
export function loadPref(k, d) { try { const v = localStorage.getItem('lampada.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } }
export function savePref(k, v) { try { localStorage.setItem('lampada.' + k, JSON.stringify(v)); } catch { /* хранилище недоступно */ } }
// какая видеокарта досталась браузеру: на ноутбуках Windows часто отдаёт ему встроенную
export const GPU = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('webgl2', { powerPreference: 'high-performance' }); if (!g) return { name: '', weak: false }; const x = g.getExtension('WEBGL_debug_renderer_info'), full = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); g.getExtension('WEBGL_lose_context')?.loseContext(); const m = full.match(/ANGLE \([^,]*, *([^,]*?)(?: *\(0x[0-9A-Fa-f]+\))?(?: Direct3D| \(|,|$)/), name = (m ? m[1] : full).replace(/\((R|TM)\)/g, '').replace(/\s+/g, ' ').trim(); return { name, weak: /(UHD|HD|Iris[^,]*) Graphics|Radeon(\(TM\))? Graphics|Vega \d+ Graphics|Microsoft Basic|SwiftShader|llvmpipe/i.test(full) && !/Arc|RTX|GTX|Radeon(\(TM\))? RX/i.test(full) }; } catch { return { name: '', weak: false }; } })();
export const qName = params.get('q') || loadPref('quality', isTouch || GPU.weak ? 'low' : 'high');
export const Q = { ...(QUALITY[qName] || QUALITY.high), key: QUALITY[qName] ? qName : 'high' };
export const DEBUG = params.has('debug');
if (params.has('tex')) Q.tex = +params.get('tex');

// ---------- глобальные uniform-ы: один объект на все материалы ----------
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: V3(0, 1, 0) },       // направление на светило (мировые оси)
  uSunCol: { value: new THREE.Color(1, 1, 1) },
  uLitK: { value: new THREE.Vector4(1, 1, 1, 0) }, // окна: доля горящих, яркость (днём меньше)
  uSMat: { value: new THREE.Matrix4() }, uBnK: { value: 0 }, uBnC: { value: new THREE.Color(.34, .26, .17) }, uBnU: { value: V3(0, 1, 0) }, // отскок солнца от земли
  uWet: { value: 0 },                     // мокрые поверхности (дождь)
  uSky: { value: 1 },                     // видимость неба для динамических объектов (0 — внутри)
  uAmb: { value: new THREE.Color(0, 0, 0) }, // добавочный рассеянный свет зоны
  tAlb: { value: null }, tNrm: { value: null }, // библиотека материалов
  tNoise3: { value: null },
  uClB: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 1)) }, // облака и просветы, поставленные по месту
  tPrev: { value: null }, tPrevZ: { value: null }, uPrevVP: { value: new THREE.Matrix4() }, uCamDelta: { value: V3() }, uSSR: { value: 0 },
  uFlick: { value: 1 },                   // общее мигание аварийного света
  uUp: { value: V3(0, 1, 0) },            // местная вертикаль
  tSkyA: { value: null }, uSkyR: { value: V3(1, 0, 0) }, uSkyF: { value: V3(0, 0, 1) }, uSkyP: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkyC: { value: V3(1, 1, 1) }, // рисованные облака: базис от светила, (сила, мип, сдвиг, —), цвет
  uSnowK: { value: 0 },
  tWear: { value: null }, tSheet: { value: null }, // износ поверхностей; листы картин, ковров, корешков, листьев и бумаг
  uWearI: { value: new THREE.Vector4(.5, .1, .2, 0) }, uWearO: { value: new THREE.Vector4(.45, .0, .1, 0) }, uFlr: { value: 0 }, // внутри / снаружи: износ, лужи, пыль; высота пола от камеры
  uSparks: { value: 0 },                  // сколько искр вернули (влияет на светило)
};

// рисованное небо: панорама, развёрнутая от азимута светила (u=.5 — под светилом); a — плотность облака
export const SKYLIB = /* glsl */`
uniform sampler2D tSkyA; uniform vec3 uSkyR,uSkyF,uUp,uSkyC; uniform vec4 uSkyP;
vec4 skyArt(vec3 d,float lod){ if(uSkyP.x<=0.) return vec4(0.); float el=asin(clamp(dot(d,uUp),-1.,1.))*57.29578; float u=atan(dot(d,uSkyR),dot(d,uSkyF))*.1591549+.5+uSkyP.z; vec4 c=textureLod(tSkyA,vec2(u,(el+3.)/64.),lod); c.a*=smoothstep(61.,54.,el)*uSkyP.x; c.rgb*=c.rgb; c.rgb*=mix(vec3(.62,.66,.80),vec3(1.06),smoothstep(.30,.86,dot(c.rgb,vec3(.34)))); return vec4(c.rgb*uSkyC,c.a); }`;

// ---------- шум: одинаковые функции на JS и GLSL ----------
const G = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14) ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
const H = (x, y, z) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return h ^ (h >>> 16); };
export function n3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = G(H(xi, yi, zi), fx, fy, fz), b = G(H(xi + 1, yi, zi), fx - 1, fy, fz);
  const c = G(H(xi, yi + 1, zi), fx, fy - 1, fz), d = G(H(xi + 1, yi + 1, zi), fx - 1, fy - 1, fz);
  const e = G(H(xi, yi, zi + 1), fx, fy, fz - 1), f = G(H(xi + 1, yi, zi + 1), fx - 1, fy, fz - 1);
  const g = G(H(xi, yi + 1, zi + 1), fx, fy - 1, fz - 1), h = G(H(xi + 1, yi + 1, zi + 1), fx - 1, fy - 1, fz - 1);
  const p = a + (b - a) * u, q = c + (d - c) * u, r = e + (f - e) * u, s = g + (h - g) * u;
  const t = p + (q - p) * v, o = r + (s - r) * v;
  return t + (o - t) * w;
}
export function fbm(x, y, z, oct) { let a = .5, s = 0; for (let i = 0; i < oct; i++) { s += a * n3(x, y, z); x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; z = z * 2.03 + 31.3; a *= .5; } return s; }
export function ridge(x, y, z, oct) { let a = .5, s = 0, w = 1; for (let i = 0; i < oct; i++) { let n = 1 - Math.abs(n3(x, y, z)) * 1.4; n = max(n, 0); n *= n; s += a * n * w; w = clamp(n * 1.6, 0, 1); x = x * 2.07 + 11.3; y = y * 2.07 + 23.7; z = z * 2.07 + 5.9; a *= .5; } return s; }
// клеточный шум: 0 — центр ячейки, 1 — далеко; cellE — расстояние до границы ячеек; cellR — случайное число ячейки
let _c1 = 0, _c2 = 0, _cr = 0;
function cell(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let d1 = 9, d2 = 9, id = 0;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const h = H(xi + i, yi + j, zi + k);
    const dx = xi + i + (h & 1023) / 1023 - x, dy = yi + j + ((h >>> 10) & 1023) / 1023 - y, dz = zi + k + ((h >>> 20) & 1023) / 1023 - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; id = h; } else if (d < d2) d2 = d;
  }
  _c1 = Math.sqrt(d1); _c2 = Math.sqrt(d2); _cr = ((id >>> 4) & 4095) / 4095;
}
export const cellF = (x, y, z) => (cell(x, y, z), _c1);
export const cellE = (x, y, z) => (cell(x, y, z), _c2 - _c1);
export const cellR = (x, y, z) => (cell(x, y, z), _cr);

// ---------- шум с производной и горы с промоинами: овраги бегут вниз по склону и ветвятся (приём Клэя Джона и runevision) ----------
const GX = new Float32Array(16), GY = new Float32Array(16), GZ = new Float32Array(16); for (let h = 0; h < 16; h++) { const s1 = h & 1 ? -1 : 1, s2 = h & 2 ? -1 : 1; if (h < 8) GX[h] += s1; else GY[h] += s1; if (h < 4) GY[h] += s2; else if (h === 12 || h === 14) GX[h] += s2; else GZ[h] += s2; }
let _dx = 0, _dy = 0, _dz = 0;
function n3d(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi; const w = t => t * t * t * (t * (t * 6 - 15) + 10), dw = t => 30 * t * t * (t * (t - 2) + 1); const u = w(fx), v = w(fy), q = w(fz), du = dw(fx), dv = dw(fy), dq = dw(fz); let s = 0; _dx = _dy = _dz = 0;
  for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const h = H(xi + i, yi + j, zi + k) & 15, a = GX[h] * (fx - i) + GY[h] * (fy - j) + GZ[h] * (fz - k), wx = i ? u : 1 - u, wy = j ? v : 1 - v, wz = k ? q : 1 - q, W = wx * wy * wz; s += a * W; _dx += GX[h] * W + a * (i ? du : -du) * wy * wz; _dy += GY[h] * W + a * (j ? dv : -dv) * wx * wz; _dz += GZ[h] * W + a * (k ? dq : -dq) * wx * wy; }
  return s;
}
export function mtn(x, y, z, oct) { // 0…1: хребты с ветвящимися промоинами; x,y,z — точка сферы, вертикаль — от её центра
  const il = 1 / Math.sqrt(x * x + y * y + z * z), ux = x * il, uy = y * il, uz = z * il; let a = .5, f = 1, h = 0, gx = 0, gy = 0, gz = 0, px = x, py = y, pz = z;
  for (let i = 0; i < 3; i++) { const n = n3d(px, py, pz); if (i < 2) { const r = Math.sqrt(n * n + .004), k = -n / r * a * f * 1.25; h += a * (1 - r * 1.25); gx += _dx * k; gy += _dy * k; gz += _dz * k; } else { h += a * n * .8; const k = a * f * .8; gx += _dx * k; gy += _dy * k; gz += _dz * k; } px = px * 2.03 + 17.1; py = py * 2.03 + 9.7; pz = pz * 2.03 + 31.3; f *= 2.03; a *= .5; }
  h = h * 1.3 - .10; const gd = gx * ux + gy * uy + gz * uz; gx -= ux * gd; gy -= uy * gd; gz -= uz * gd; const mk = smoothstep(.03, .5, h) * (1 - .65 * smoothstep(.62, .95, h)); let F = 5, A = .085;
  for (let o = 0; o < oct; o++) { const gl = Math.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5, sl = Math.min(gl * .9, 1) / gl; const sx = (uy * gz - uz * gy) * sl, sy = (uz * gx - ux * gz) * sl, sz = (ux * gy - uy * gx) * sl; const X = x * F, Y = y * F, Z = z * F, xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z); let c = 0, s = 0, W = 1e-4;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const hh = H(xi + i, yi + j, zi + k); const dx = X - (xi + i + (hh & 1023) / 1023), dy = Y - (yi + j + ((hh >>> 10) & 1023) / 1023), dz = Z - (zi + k + ((hh >>> 20) & 1023) / 1023); let w = 1 - (dx * dx + dy * dy + dz * dz) * .95; if (w <= 0) continue; w *= w; const p = (dx * sx + dy * sy + dz * sz) * 6.2832 * .85; c += w * Math.cos(p); s += w * Math.sin(p); W += w; }
    c /= W; s /= W; h += c * A * mk; const q = -s * A * F * 2.4 * mk; gx += sx * q; gy += sy * q; gz += sz * q; F *= 2.0; A *= .46; }
  return max(h, 0);
}
export const stp = (h, s, k) => { const q = h / s, i = Math.floor(q); return (i + smoothstep(.5 - k, .5 + k, q - i)) * s; }; // уступы

export const GLSL_NOISE = /* glsl */`
uint H3(ivec3 p){ uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(p.z)*1440662683u; h=(h^(h>>13))*1274126177u; return h^(h>>16); }
float G3(uint h, vec3 f){ h&=15u; float u=h<8u?f.x:f.y; float v=h<4u?f.y:((h==12u||h==14u)?f.x:f.z); return ((h&1u)!=0u?-u:u)+((h&2u)!=0u?-v:v); }
float n3(float x,float y,float z){ vec3 p=vec3(x,y,z); vec3 fl=floor(p); ivec3 i=ivec3(fl); vec3 f=p-fl; vec3 w=f*f*f*(f*(f*6.-15.)+10.);
 float a=G3(H3(i),f), b=G3(H3(i+ivec3(1,0,0)),f-vec3(1,0,0));
 float c=G3(H3(i+ivec3(0,1,0)),f-vec3(0,1,0)), d=G3(H3(i+ivec3(1,1,0)),f-vec3(1,1,0));
 float e=G3(H3(i+ivec3(0,0,1)),f-vec3(0,0,1)), g=G3(H3(i+ivec3(1,0,1)),f-vec3(1,0,1));
 float h=G3(H3(i+ivec3(0,1,1)),f-vec3(0,1,1)), k=G3(H3(i+ivec3(1,1,1)),f-vec3(1,1,1));
 return mix(mix(mix(a,b,w.x),mix(c,d,w.x),w.y),mix(mix(e,g,w.x),mix(h,k,w.x),w.y),w.z); }
float fbm(float x,float y,float z,float o){ float a=.5,s=0.; for(int i=0;i<12;i++){ if(float(i)>=o)break; s+=a*n3(x,y,z); x=x*2.03+17.1; y=y*2.03+9.7; z=z*2.03+31.3; a*=.5; } return s; }
float ridge(float x,float y,float z,float o){ float a=.5,s=0.,w=1.; for(int i=0;i<12;i++){ if(float(i)>=o)break; float n=max(1.-abs(n3(x,y,z))*1.4,0.); n*=n; s+=a*n*w; w=clamp(n*1.6,0.,1.); x=x*2.07+11.3; y=y*2.07+23.7; z=z*2.07+5.9; a*=.5; } return s; }
vec3 cell3(vec3 p){ vec3 fl=floor(p); ivec3 b=ivec3(fl); float d1=9.,d2=9.; uint id=0u;
 for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ ivec3 q=b+ivec3(i,j,k); uint h=H3(q); vec3 o=vec3(q)+vec3(float(h&1023u),float((h>>10)&1023u),float((h>>20)&1023u))/1023.-p; float d=dot(o,o); if(d<d1){d2=d1;d1=d;id=h;}else if(d<d2)d2=d; }
 return vec3(sqrt(d1),sqrt(d2),float((id>>4)&4095u)/4095.); }
float cellF(float x,float y,float z){ return cell3(vec3(x,y,z)).x; }
float cellE(float x,float y,float z){ vec3 c=cell3(vec3(x,y,z)); return c.y-c.x; }
float cellR(float x,float y,float z){ return cell3(vec3(x,y,z)).z; }
vec3 gV(uint h){ h&=15u; float a=(h&1u)!=0u?-1.:1.,b=(h&2u)!=0u?-1.:1.; vec3 g=h<8u?vec3(a,0.,0.):vec3(0.,a,0.); if(h<4u) g.y+=b; else if(h==12u||h==14u) g.x+=b; else g.z+=b; return g; }
vec4 n3d(vec3 p){ vec3 fl=floor(p); ivec3 b=ivec3(fl); vec3 f=p-fl,w=f*f*f*(f*(f*6.-15.)+10.),dw=30.*f*f*(f*(f-2.)+1.); vec4 s=vec4(0.); for(int k=0;k<2;k++)for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec3 o=vec3(i,j,k); vec3 g=gV(H3(b+ivec3(i,j,k))); float a=dot(g,f-o); vec3 q=mix(1.-w,w,o),d=mix(-dw,dw,o); float W=q.x*q.y*q.z; s.w+=a*W; s.xyz+=g*W+a*vec3(d.x*q.y*q.z,q.x*d.y*q.z,q.x*q.y*d.z); } return s; }
float mtn(float x,float y,float z,float oct){ vec3 P=vec3(x,y,z),up=normalize(P),p=P,G=vec3(0.); float a=.5,f=1.,h=0.; for(int i=0;i<3;i++){ vec4 n=n3d(p); if(i<2){ float r=sqrt(n.w*n.w+.004); h+=a*(1.-r*1.25); G+=n.xyz*(-n.w/r*a*f*1.25); } else { h+=a*n.w*.8; G+=n.xyz*(a*f*.8); } p=p*2.03+vec3(17.1,9.7,31.3); f*=2.03; a*=.5; }
 h=h*1.3-.10; G-=up*dot(G,up); float mk=smoothstep(.03,.5,h)*(1.-.65*smoothstep(.62,.95,h)); float F=5.,A=.085; for(int o=0;o<5;o++){ if(float(o)>=oct) break; float gl=length(G)+1e-5; vec3 S=cross(up,G)*(min(gl*.9,1.)/gl); vec3 X=P*F,fl=floor(X); ivec3 b=ivec3(fl); float c=0.,s=0.,W=1e-4;
  for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ ivec3 q=b+ivec3(i,j,k); uint hh=H3(q); vec3 d=X-(vec3(q)+vec3(float(hh&1023u),float((hh>>10)&1023u),float((hh>>20)&1023u))/1023.); float w=1.-dot(d,d)*.95; if(w<=0.) continue; w*=w; float ph=dot(d,S)*6.2832*.85; c+=w*cos(ph); s+=w*sin(ph); W+=w; }
  c/=W; s/=W; h+=c*A*mk; G+=S*(-s*A*F*2.4*mk); F*=2.; A*=.46; } return max(h,0.); }
float stp(float h,float s,float k){ float q=h/s,i=floor(q); return (i+smoothstep(.5-k,.5+k,q-i))*s; }
float spow(float a,float b){ return pow(max(a,1e-6),b); }
`;
// Превращает простую JS-функцию (только числа, let/const, if, вызовы) в GLSL — рельеф описан один раз, и физика с картинкой совпадают
export function jsToGLSL(fn, name) {
  let s = fn.toString();
  const args = s.slice(s.indexOf('(') + 1, s.indexOf(')')).split(',').map(a => 'float ' + a.trim()).join(',');
  let body = s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1);
  body = body.replace(/\/\/.*$/gm, '').replace(/\b(let|const)\b/g, 'float').replace(/===/g, '==').replace(/\bpow\(/g, 'spow(')
    .replace(/(?<![\w.])(\d+)(?![\w.])/g, '$1.0');
  return `float ${name}(${args})${body}\n`;
}

// ---------- мелкие помощники ----------
export const tmpV = Array.from({ length: 12 }, () => V3());
export const tmpQ = Array.from({ length: 6 }, () => new THREE.Quaternion());
export const tmpM = Array.from({ length: 4 }, () => new THREE.Matrix4());
export const UP = V3(0, 1, 0), FWD = V3(0, 0, -1);
export const col = h => new THREE.Color(h);
export function hsl(h, s, l) { return new THREE.Color().setHSL(h, s, l); }
// задачи «чуть-чуть за кадр»: генераторы, чтобы ничего не подвешивало игру
const jobs = [];
export function addJob(gen, prio = 0) { return new Promise(res => { jobs.push({ gen, res, prio }); jobs.sort((a, b) => b.prio - a.prio); }); }
export function runJobs(ms) {
  const t0 = performance.now();
  while (jobs.length && performance.now() - t0 < ms) {
    const j = jobs[0]; let r;
    try { r = j.gen.next(); } catch (e) { console.error('job', e.stack || e); r = { done: true }; }
    if (r.done) { jobs.splice(jobs.indexOf(j), 1); j.res(r.value); }
  }
  return jobs.length;
}
export const jobsLeft = () => jobs.length;

// Полноэкранный проход
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const fsMesh = new THREE.Mesh(fsGeo); fsMesh.frustumCulled = false;
const fsScene = new THREE.Scene(); fsScene.add(fsMesh); fsScene.matrixAutoUpdate = false;
export const FS_VERT = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export function fsMat(frag, uniforms = {}, opt = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VERT, fragmentShader: 'precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler3D;\nin vec2 vUv; ' + (opt.outs || 'layout(location=0) out vec4 o;') + '\n' + frag, uniforms, depthTest: false, depthWrite: false, ...(opt.mat || {}) });
}
// прогрев: все шейдеры уходят на сборку разом, драйвер собирает их параллельно, страница не замирает
export async function warm(renderer, what, target, onP) {
  let scene = what, cam = fsCam; if (Array.isArray(what)) { scene = new THREE.Scene(); for (const m of what) { const o = new THREE.Mesh(fsGeo, m); o.frustumCulled = false; scene.add(o); } } else { scene = what.scene; cam = what.cam; }
  const old = renderer.getRenderTarget(); renderer.setRenderTarget(target); const set = [...renderer.compile(scene, cam)]; renderer.setRenderTarget(old);
  const wait = new Set(set.map(m => renderer.properties.get(m).currentProgram).filter(Boolean)), n = wait.size, t0 = performance.now();
  while (wait.size && performance.now() - t0 < 90000) { for (const p of wait) if (p.isReady()) wait.delete(p); onP?.(1 - wait.size / Math.max(n, 1)); if (wait.size) await new Promise(r => setTimeout(r, 16)); }
}
export function fsPass(renderer, mat, target, layer = 0) {
  fsMesh.material = mat; renderer.setRenderTarget(target, layer); renderer.render(fsScene, fsCam);
}
