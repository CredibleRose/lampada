// citymap.js — «запечённый» свет и следы жизни города: одна карта на город, как лайтмапы в больших играх.
// Слой 0: rgb — свет фонарей и витрин у земли (с тенями от домов), a — сколько неба видно со дна улицы.
// Слой 1: r — высота мостовой, g — высота крыш вокруг, b — где ходят люди, a — близость стены.
import { THREE, U, clamp, mix, smoothstep, RNG } from './core.js';
const N = 512, S = 460, px = S / N; // метров на тексель ≈ .9
export const CITY_S = S;
export const cityTex = new THREE.DataArrayTexture(new Uint8Array(N * N * 8), N, N, 2); cityTex.format = THREE.RGBAFormat; cityTex.type = THREE.UnsignedByteType; cityTex.minFilter = cityTex.magFilter = THREE.LinearFilter; cityTex.wrapS = cityTex.wrapT = THREE.ClampToEdgeWrapping; cityTex.generateMipmaps = false; cityTex.needsUpdate = true;
Object.assign(U, { tCity: { value: cityTex }, uCM: { value: new THREE.Matrix4() }, uCK: { value: new THREE.Vector4(1, 1 / S, 0, 1) }, uCW: { value: new THREE.Color(1, .9, .8) }, uCS: { value: new THREE.Vector4(0, 0, 0, 0) }, uCD: { value: new THREE.Vector4(.1, .1, .05, 0) } });

export function* bakeCity(C) {
  const T0 = performance.now(), sp = C.space, P = C.plan, H = new Float32Array(N * N).fill(-1e3), G = new Float32Array(N * N), ix = v => Math.floor((v + S / 2) / px), at = i => (i + .5) * px - S / 2; let t = performance.now(); const slow = () => performance.now() - t > 5;
  // земля и крыши
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const x = at(i), z = at(j), g = P.ground(x, z); G[j * N + i] = g < -200 ? 0 : g; } if (slow()) { yield; t = performance.now(); } }
  for (const o of sp.all) { if (o.t === 2 || o.pass || o.ghost || !o.y1) continue; const R = o.t === 1 ? o.r : Math.hypot(o.hw, o.hd); if (R < .9 || o.y1 - o.y0 < 2.2 || o.t === 0 && Math.min(o.hw, o.hd) < .5) continue; const a = clamp(ix(o.x - R), 0, N - 1), b = clamp(ix(o.x + R), 0, N - 1), c = clamp(ix(o.z - R), 0, N - 1), d = clamp(ix(o.z + R), 0, N - 1); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const dx = at(i) - o.x, dz = at(j) - o.z; if (o.t === 1 ? dx * dx + dz * dz > o.r * o.r : Math.abs(dx * o.c - dz * o.s) > o.hw || Math.abs(dx * o.s + dz * o.c) > o.hd) continue; const k = j * N + i; if (o.y0 > G[k] + 3.4) continue; if (o.y1 > H[k]) H[k] = o.y1; } if (slow()) { yield; t = performance.now(); } }
  const solid = k => H[k] > G[k] + 1.9; const A = new Uint8Array(N * N * 8), V = new Float32Array(N * N), RH = new Float32Array(N * N), WD = new Float32Array(N * N).fill(9);
  // небо со дна улицы: 12 направлений, угол горизонта
  const DIR = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6 + .13), Math.sin(i * Math.PI / 6 + .13)]), ST = [1, 2, 3.2, 4.8, 7, 10, 14, 20, 28];
  for (let j = 0; j < N; j++) { for (let i = 0; i < N; i++) { const k = j * N + i; if (solid(k)) { V[k] = -1; continue; } let v = 0, h = 0, wd = 9; const y0 = G[k] + .1; for (const [cx, cz] of DIR) { let m = 0; for (const s of ST) { const a = i + Math.round(cx * s / px), b = j + Math.round(cz * s / px); if (a < 0 || b < 0 || a >= N || b >= N) break; const q = b * N + a, dh = H[q] - y0; if (dh > 1.5) { if (s < wd) wd = s; const tn = dh / s; if (tn > m) { m = tn; } if (s < 16) h = Math.max(h, dh); } } v += 1 / (1 + m * m); } V[k] = v / 12; RH[k] = h; WD[k] = wd; } if (slow()) { yield; t = performance.now(); } }
  // дома заполняем значениями соседних улиц, чтобы у стен не было тёмной каймы
  const fill = (F, bad) => { for (let it = 0; it < 4; it++) { const Z = F.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (F[k] !== bad) continue; let s = 0, n = 0; for (const q of [k - 1, k + 1, k - N, k + N]) if (Z[q] !== bad) { s += Z[q]; n++; } if (n) F[k] = s / n; } } }; fill(V, -1); yield; for (let k = 0; k < N * N; k++) if (solid(k)) { WD[k] = 0; RH[k] = H[k] - G[k]; } yield;
  // лампы: растекаются по улице, дома отбрасывают тень
  const L3 = new Float32Array(N * N * 3); t = performance.now();
  for (const l of C.lamps) { const R = Math.min(l.r * 1.15, 26), a = clamp(ix(l.x - R), 0, N - 1), b = clamp(ix(l.x + R), 0, N - 1), c = clamp(ix(l.z - R), 0, N - 1), d = clamp(ix(l.z + R), 0, N - 1); const li = ix(l.x), lj = ix(l.z); if (li < 0 || lj < 0 || li >= N || lj >= N) continue;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const k = j * N + i, dx = at(i) - l.x, dz = at(j) - l.z, q2 = dx * dx + dz * dz; if (q2 > R * R || solid(k)) continue; const dy = clamp(l.y - G[k] - .9, 0, 30), d2 = q2 + dy * dy * .6 + .6; if (d2 > R * R) continue; const n = Math.ceil(Math.sqrt(q2) / 1.7); let sh = 1; for (let s = 1; s < n; s++) { const u = s / n, a2 = Math.round(mix(i, li, u)), b2 = Math.round(mix(j, lj, u)), y = mix(G[k] + 1, l.y, u); if (H[b2 * N + a2] > y + .4) { sh = 0; break; } } if (!sh) continue; const w = 1 - d2 / (R * R), e = 2 * l.i * (l.bk ?? 1) * w * w / (1 + d2 * .2) * .62; L3[k * 3] += l.c.r * e; L3[k * 3 + 1] += l.c.g * e; L3[k * 3 + 2] += l.c.b * e; }
    if (slow()) { yield; t = performance.now(); } }
  for (let ch = 0; ch < 3; ch++) { const F = new Float32Array(N * N); for (let k = 0; k < N * N; k++) F[k] = solid(k) ? -1 : L3[k * 3 + ch]; fill(F, -1); for (let k = 0; k < N * N; k++) L3[k * 3 + ch] = Math.max(0, F[k]); yield; }
  // где ходят: дорожки прохожих, пороги дверей, мосты
  const F = new Float32Array(N * N); const dab = (x, z, r, w) => { const a = ix(x - r), b = ix(x + r), c = ix(z - r), d = ix(z + r); for (let j = Math.max(0, c); j <= Math.min(N - 1, d); j++) for (let i = Math.max(0, a); i <= Math.min(N - 1, b); i++) { const q = Math.hypot(at(i) - x, at(j) - z) / r; if (q < 1) { const k = j * N + i; F[k] = Math.min(1, F[k] + w * (1 - q * q) * (1 - F[k])); } } };
  const seg = (a, b, r, w) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.1)); for (let i = 0; i < n; i++) dab(mix(a[0], b[0], i / n), mix(a[1], b[1], i / n), r, w); };
  { const R = RNG(C.p.R + 3); let n = 0; for (const W of C.walks) { const m = Math.ceil(W.length / 2); for (let i = 0; i < m; i++) { const a = W[i], b = W[(i + 1) % W.length]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) seg(a, b, R.range(1.3, 2.1), .30); } if (++n % 20 === 0) yield; } for (const d of P.doors) { const h = P.houses[d.h]; dab(d.x, d.z, 1.5, .8); const sx = Math.sin(h.a), sz = Math.cos(h.a); seg([d.x, d.z], [d.x + sx * 3.4, d.z + sz * 3.4], .9, .45); } }
  yield;
  for (let k = 0; k < N * N; k++) { const o = k * 4, o2 = (N * N + k) * 4; for (let c = 0; c < 3; c++) A[o + c] = clamp(Math.round(Math.sqrt(L3[k * 3 + c] / 6) * 255), 0, 255); A[o + 3] = clamp(Math.round(Math.max(0, V[k]) * 255), 0, 255); A[o2] = clamp(Math.round((G[k] + 40) / 80 * 255), 0, 255); A[o2 + 1] = clamp(Math.round(RH[k] / 64 * 255), 0, 255); A[o2 + 2] = Math.round(F[k] * 255); A[o2 + 3] = clamp(Math.round((1 - Math.min(WD[k], 6) / 6) * 255), 0, 255); }
  C.map = A; C.mapMs = performance.now() - T0;
}
// какая карта сейчас в памяти и где она лежит относительно камеры
let cur = null; const _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
// станция без планеты (порт): плоский пол, те же правила
export function* bakeStation(st) { const C = { space: st.space, lamps: st.lamps, plan: { ground: () => 0, doors: [], houses: [] }, walks: st.npc.filter(d => d.path).map(d => d.path), p: { R: 77 } }; yield* bakeCity(C); st.map = C.map; }
export function useCity(pl, st, dt, time) {
  const C = st && st.map ? st : pl && pl.city; if (!C) { U.uCK.value.z = 0; U.uCS.value.x = 0; return; }
  if (C === st) { _m.compose(_p.copy(st.pos).sub(st.camAt), st.quat, _one); U.uCM.value.copy(_m).invert(); U.uCK.value.x = U.uCK.value.w = 1e6; U.uCS.value.set(0, 0, 0, 0); }
  else { _m.compose(C.group.position, C.group.quaternion, _one); U.uCM.value.copy(_m).invert(); U.uCK.value.x = C.R0; U.uCK.value.w = C.R; const d = pl.d; U.uCS.value.set(d.clouds ? d.clouds.cov : 0, time * 2.6, time * 1.1, pl.R * .013 % 7); }
  if (C.map && cur !== C) { cur = C; cityTex.image.data.set(C.map); cityTex.needsUpdate = true; U.uCK.value.z = 0; const k = CK[C === st ? 'port' : pl.key]; U.uCW.value.setRGB(...k.w); U.uCD.value.set(...k.d, k.m); }
  U.uCK.value.z = C.map && cur === C ? Math.min(1, U.uCK.value.z + dt * 1.5) : 0;
}
// w — цвет света, отражённого стенами; d — цвет того, что растёт и копится в швах; m — сколько его
const CK = { port: { w: [1, 1, 1], d: [.055, .06, .035], m: .5 }, kuranty: { w: [1.02, .98, .96], d: [.07, .06, .035], m: .55 }, liven: { w: [.92, 1, 1.12], d: [.03, .035, .035], m: .45 }, lo: { w: [1.0, 1.0, .98], d: [.085, .14, .03], m: .8 }, gar: { w: [1.0, .98, .97], d: [.03, .028, .026], m: .7 }, micel: { w: [.98, 1.02, .98], d: [.05, .10, .045], m: .8 }, pogost: { w: [1.02, .98, .94], d: [.36, .25, .14], m: .8 }, bezdon: { w: [1.0, 1.0, 1.0], d: [.09, .12, .035], m: .7 }, stuzhen: { w: [.95, 1, 1.1], d: [.75, .80, .88], m: .75 } };

export const GLSL_CITY = /* glsl */`
uniform highp sampler2DArray tCity; uniform highp mat4 uCM; uniform highp vec4 uCK; uniform vec3 uCW; uniform vec4 uCS,uCD;
vec4 cyL=vec4(0.,0.,0.,1.),cyG=vec4(0.); float cyV=1.,cyY=99.,cyK=0.;
void cityAt(vec3 wp,vec3 nW){ if(uCK.z<=0.) return; highp vec3 q=(uCM*vec4(wp+nW*.55,1.)).xyz; highp float k=uCK.w/(q.y+uCK.x); vec2 u=q.xz*k*uCK.y+.5; vec2 e=min(u,1.-u); if(e.x<.002||e.y<.002) return; float fade=uCK.z*smoothstep(.002,.05,min(e.x,e.y)); highp float y=q.y+dot(q.xz,q.xz)*.5/uCK.x;
  cyG=textureLod(tCity,vec3(u,1.),0.); vec4 a=textureLod(tCity,vec3(u,0.),0.); float yy=y-(cyG.r*80.-40.); cyY=yy; float v=mix(a.a,1.,smoothstep(0.,1.,clamp(yy/max(cyG.g*64.,.5),0.,1.))); v=v/(1.-.58*(1.-v)); cyV=mix(1.,v,fade); cyL.rgb=a.rgb*a.rgb*6.*exp(-max(yy-3.2,0.)*.20)*smoothstep(-3.,-.6,yy)*fade; cyK=fade; }`;
