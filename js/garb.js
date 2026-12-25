// garb.js — одежда мира поверх тел: шляпы, накидки, полы, юбки, фартуки, капюшоны. Силуэт и цвет — от города,
// поэтому прохожие принадлежат этому месту, а не набору моделей. Всё висит на том же скелете, один лишний вызов на человека
import { THREE as T, V3, RNG, clamp, mix, smoothstep, PI, TAU, sin, cos } from './core.js';
import { Geo } from './builder.js';
import { mats } from './material.js';
const S = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, B0 = { b: 0 };
const cache = new Map();
const lerpP = (P, v) => { const f = v * (P.length - 1), i = Math.min(P.length - 2, Math.floor(f)), k = f - i, e = k * k * (3 - 2 * k) * .4 + k * .6; return P[i].map((x, j) => mix(x, P[i + 1][j], e)); };

// тон чуть приглушён: одежда не спорит с городом
const _k = new T.Color(); const soft = c => { _k.setHex(c); const l = _k.r * .3 + _k.g * .55 + _k.b * .15, q = .74, d = l > .55 ? mix(1, .74, (l - .55) / .45) : .94; return _k.setRGB((l + (_k.r - l) * q) * d, (l + (_k.g - l) * q) * d, (l + (_k.b - l) * q) * d).getHex(); };

class Tailor {
  constructor(K, fem) { this.K = K; this.f = fem; this.g = new Geo({ tess: 0 }); this.R = []; const J = K.J; this.top = J[5].y + (fem ? .222 : .213); this.zh = J[5].z + (fem ? -.022 : -.020); this.zn = J[4].z * .4 + (fem ? .012 : 0); this.w = fem ? .86 : 1; this.ny = J[4].y - 1.521; this.py = J[0].y; }
  // кусок одежды и правило, к каким костям он пришит
  part(w, fn) { const a = this.g.vc; fn(this.g); this.R.push([a, this.g.vc, w]); return this; }
  cloth(c, o = {}) { this.g.set(o.l || 'cloth', o.e ? c : soft(c), { r: o.r ?? 1.05, m: o.m, e: o.e || 0, s: o.s || 2.6 }); }
  // полотно вокруг тела: P — [высота, полуширина, полуглубина, сдвиг z], угол 0 — перед
  wrap(P, a0, a1, c, lin, o = {}) { const g = this.g, n = o.n || 42, m = o.m || 8, ph = o.ph || 0, fk = o.fold ?? .05, fn = o.fn || 9; const at = (k = 1) => (u, v) => { const [y, rx, rz, zc] = lerpP(P, v), a = mix(a0, a1, u), r = (1 + fk * v * sin(a * fn + ph) + (o.jag ? o.jag * S(.6, 1, v) * sin(a * 23 + ph * 3) * .4 : 0)) * k; return [sin(a) * rx * r, y + (o.jag ? o.jag * S(.7, 1, v) * sin(a * 17 + ph) * .5 : 0) - (o.dip ? o.dip * v * cos(a) : 0), -cos(a) * rz * r + zc]; }; this.cloth(c, o); g.surf(at(1), n, m); this.cloth(lin, o); g.surf(at(.972), n, m, { flip: 1 });
    if (o.trim) { this.cloth(o.trim, { ...o, l: 'cloth' }); const f = at(1.014); g.surf((u, v) => f(u, mix(1 - (o.tw || .032), 1, v)), n, 1); if (a1 - a0 < TAU - .05) for (const q of [0, 1]) g.surf((u, v) => f(q ? mix(1 - .011, 1, u) : mix(0, .011, u), v), 1, m); } }
  finish() {
    const g = this.g, P = g.P.a, n = g.vc, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4); for (const [a, b, w] of this.R) for (let i = a; i < b; i++) { const L = w(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).filter(q => q[1] > .004).slice(0, 4); let s = 0; for (const q of L) s += q[1]; let left = 255; L.forEach((q, k) => { const v = k === L.length - 1 ? left : Math.min(left, Math.round(q[1] / s * 255)); si[i * 4 + k] = q[0]; sw[i * 4 + k] = v; left -= v; }); }
    const m = g.finish(); m.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); m.setAttribute('skinWeight', new T.BufferAttribute(sw, 4, true)); return m;
  }
}
const HEAD = () => [[5, 1]], CHEST = () => [[3, 1]];

const flr = (d, k) => k * (.30 * Math.min(d, .45) + .10 * Math.max(0, d - .45));
const PIECE = {
  // накидка: len — докуда (1 — плечо, 0 — пол), open — половина разреза спереди
  cape(t, o) { const f = t.f, w = t.w, dy = t.ny, Y = [1.548, 1.505, 1.455, 1.40, 1.30, 1.10, .80, .42].map(y => y + dy), X = [.090, .146, .222, .268, .312, .352, .382, .408].map(x => x * w), Z = [.097, .127, .157, .181, .203, .229, .262, .292].map(z => z * (f ? .92 : 1)); const end = o.len + dy * (o.len > 1 ? 1 : .5), P = []; for (let i = 0; i < Y.length; i++) { if (Y[i] < end) { const k = (Y[i - 1] - end) / (Y[i - 1] - Y[i]); P.push([end, mix(X[i - 1], X[i], k), mix(Z[i - 1], Z[i], k), t.zn]); break; } P.push([Y[i], X[i], Z[i], t.zn]); }
    t.part((x, y) => { const k = S(1.18, .74, y) * .75; return [[3, 1 - k], [0, k]]; }, () => { t.wrap(P, o.open, TAU - o.open, o.c, o.lin, { fold: o.fold ?? .075, fn: 9, ph: o.ph, trim: o.trim, jag: o.jag, l: o.l, r: o.r, m: 10, n: 42, dip: o.dip }); }); if (o.clasp) t.part(CHEST, g => { g.set('brass', 0xffdc90, { m: 1 }); g.sphere(0, 1.47 + dy, t.zn - (f ? .108 : .118), .022, 1, 1, .6, 10); }); },
  // полы сюртука, юбка или ряса — от пояса вниз
  skirt(t, o) { const f = t.f, dy = t.py - .895, y0 = 1.035 + dy, y1 = o.len, w = f ? .90 : 1, P = []; for (let i = 0; i <= 5; i++) { const v = i / 5, y = mix(y0, y1, v), d = y0 - y, fl = o.flare * (.30 * Math.min(d, .45) + .10 * Math.max(0, d - .45)); P.push([y, (.200 + .036 * S(0, .16, d) + fl) * w, (.182 + .026 * S(0, .16, d) + fl) * (f ? .88 : 1), f ? .012 : -.012]); }
    P.unshift([y0 + .010, .128 * w, .112 * (f ? .88 : 1), f ? .012 : -.012]); // верх полы прижат к телу: сверху не видно пустоты
    t.part((x, y) => { const v = (y0 - y) / .55, k = S(.04, 1, v) * .78, l = S(.13, -.13, x), q = S(.56, .24, y) * .5; return [[0, 1 - k], [14, k * l * (1 - q)], [18, k * (1 - l) * (1 - q)], [l > .5 ? 15 : 19, k * q]]; }, g => { t.wrap(P, o.open, TAU - o.open, o.c, o.lin, { fold: o.fold ?? .075, fn: o.fn || 9, ph: o.ph, trim: o.trim, jag: o.jag, l: o.l, r: o.r, tw: o.tw, m: 12 }); }); },
  belt(t, o) { const dy = t.py - .895, f = t.f, w = f ? .90 : 1; t.part(() => [[0, 1]], g => { t.cloth(o.c, { l: 'leather', r: 1 }); const P = [[1.070 + dy, .128 * w, .112 * (f ? .88 : 1), f ? .012 : -.012], [1.062 + dy, .207 * w, .189 * (f ? .88 : 1), f ? .012 : -.012], [1.012 + dy, .211 * w, .192 * (f ? .88 : 1), f ? .012 : -.012]]; t.wrap(P, 0, TAU, o.c, o.c, { fold: 0, m: 2, l: 'leather', r: 1 }); g.set('brass', 0xffdc90, { m: 1 }); g.box(0, 1.037 + dy, (f ? .012 : -.012) - .192 * (f ? .88 : 1), .052, .046, .012, { b: .004 }); }); },
  apron(t, o) { const f = t.f, dy = t.py - .895, zc = f ? .012 : -.014, w = f ? .92 : 1; const P = [[1.33 + t.ny, .165 * w, .185, zc], [1.12 + dy, .180 * w, .190, zc], [1.0 + dy, .206 * w, .200, zc], [.80 + dy, .235 * w, .222, zc], [o.len, .265 * w, .262, zc]]; if (o.over) for (const p of P) { const d = 1.035 + dy - p[0]; if (d > 0) { p[1] = (.216 + .036 * S(0, .16, d) + flr(d, o.over)) * (f ? .90 : 1) * 1.08; p[2] = (.198 + .026 * S(0, .16, d) + flr(d, o.over)) * (f ? .88 : 1) * 1.08; } } t.part((x, y) => { const c = S(1.0, 1.15, y), k = S(.98, .5, y) * .7, l = S(.12, -.12, x); return [[3, c], [0, (1 - c) * (1 - k)], [14, (1 - c) * k * l], [18, (1 - c) * k * (1 - l)]]; }, g => { t.wrap(P, -.86, .86, o.c, o.lin, { fold: .015, fn: 6, l: o.l || 'cloth', r: .9, n: 12, m: 8 }); t.cloth(o.lin); for (const s of [-1, 1]) g.tube([[s * .11 * w, 1.33 + t.ny, zc - .150], [s * .105 * w, 1.47 + t.ny, zc - .098], [s * .085 * w, 1.505 + t.ny, .02], [s * .10 * w, 1.42 + t.ny, .150]], .011, 5, { smooth: 10 }); }); },
  scarf(t, o) { t.part((x, y, z) => { const k = S(1.44, 1.52, y - t.ny); return [[4, k], [3, 1 - k]]; }, g => { t.cloth(o.c); g.push().move(0, 1.522 + t.ny, t.zn + .006).rx(-.12).scale(1, 1, 1.08).torus(.090 * (t.f ? .84 : 1), .036, 26, 8).pop(); g.push().move(0, 1.492 + t.ny, t.zn + .0).rx(.10).scale(1, .8, 1.06).torus(.100 * (t.f ? .84 : 1), .034, 26, 8).pop(); if (o.tail) { t.cloth(o.c2 || o.c); g.push().move(.052, 1.40 + t.ny, t.zn - (t.f ? .125 : .150)).rx(.10).rz(-.08).box(0, 0, 0, .078, .27, .022, { b: .008 }).pop(); } }); },
  collar(t, o) { t.part((x, y) => { const k = S(1.50, 1.56, y - t.ny); return [[4, k * .5], [3, 1 - k * .5]]; }, () => { const dy = t.ny, w = t.f ? .86 : 1; t.wrap([[1.475 + dy, .150 * w, .125, t.zn], [1.535 + dy, .098 * w, .098, t.zn], [1.582 + dy, .114 * w, .112, t.zn + .006]], .55, TAU - .55, o.c, o.lin || o.c, { fold: 0, l: o.l, m: 4, n: 22 }); }); },
  pads(t, o) { for (const s of [-1, 1]) t.part(() => [[3, .55], [s < 0 ? 7 : 11, .45]], g => { const x = s * (t.f ? .185 : .222), y = 1.468 + t.ny; g.set(o.l || 'leather', o.c, { r: 1, m: o.m }); g.push().move(x, y, .02).rz(s * -.5).scale(1, .55, 1.05).sphere(0, 0, 0, .092, 1, 1, 1, 12).pop(); g.set('brass', 0xe8c078, { m: 1 }); g.push().move(x + s * .02, y - .006, .02).rz(s * -.5).torus(.088, .008, 18, 5).pop(); }); },
  hood(t, o) { const f = t.f, y1 = t.top, zc = t.zh, k = f ? .94 : 1; const at = q => (u, v) => { const a = mix(.86, TAU - .86, u), b = -cos(a), th = mix(.02, 1, v); const y = v < .62 ? y1 + .032 - (1 - cos(th * 2.1)) * .115 : mix(y1 - .118, 1.475 + t.ny, (v - .62) / .38); const r = v < .62 ? sin(Math.min(th * 2.1, 1.5)) : mix(1, 1.12, (v - .62) / .38), back = S(.2, 1, b); return [sin(a) * .134 * k * r * q, y + back * .02 * (1 - v), b * (.142 + back * .035 * (1 - v)) * r * q + zc - (1 - S(0, .5, v)) * 0]; }; t.part((x, y) => { const q = S(1.50, 1.60, y - t.ny); return [[5, q], [3, 1 - q]]; }, g => { t.cloth(o.c, o); g.surf(at(1), 26, 11); t.cloth(o.lin, o); g.surf(at(.955), 26, 11, { flip: 1 }); if (o.trim) { t.cloth(o.trim, { e: o.te || 0 }); const F = at(1.03); for (const q of [0, 1]) g.surf((u, v) => F(q ? mix(.955, 1, u) : mix(0, .045, u), mix(.05, 1, v)), 1, 10); } }); },
  stache(t, o) { t.part(HEAD, g => { const y = t.K.J[5].y + .050, z = t.zh - .118; for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const k = i / 4; g.set('cloth', i % 2 ? o.c : o.c2 || o.c, { r: 1.05, s: 5 }); g.tube([[s * .003, y + .010 - k * .010, z - .004 + k * .004], [s * (.024 + k * .002), y + .008 - k * .016, z - .006 + k * .004], [s * (.046 + k * .003), y - .010 - k * .018, z + .010], [s * (.066 - k * .004), y - .034 - k * .010, z + .026], [s * (.078 - k * .012), y - .040 + (1 - k) * .022, z + .040]], q => (.0088 - .0062 * q * q) * (1.1 - k * .3), 6, { smooth: 12 }); } g.set('cloth', o.c, { r: 1.05, s: 5 }); g.push().move(s * .082, y + .062, z + .078).rz(s * .10).scale(.30, 1.5, .8).sphere(0, 0, 0, .026, 1, 1, 1, 9).pop(); } }); }
};
// головные уборы: y0 — линия лба, rx, rz — обхват
const dome = (g, y, rx, rz, z, h, n = 22, o = {}) => g.surf((u, v) => { const a = u * TAU, b = v * PI / 2, r = Math.pow(cos(b), o.p || 1); return [sin(a) * rx * r * (1 + (o.bulge || 0) * sin(v * PI)), y + sin(b) * h, z - cos(a) * rz * r * (1 + (o.bulge || 0) * sin(v * PI)) + (o.tilt || 0) * v]; }, n, 7, { flip: 1 });
const brim = (g, y, rx, rz, z, wx, wz, dr, n = 30) => { const F = q => (u, v) => { const a = u * TAU, k = v; return [sin(a) * (rx + wx * k), y - (typeof dr === 'function' ? dr(a, k) : dr * k) + q, z - cos(a) * (rz + wz * k)]; }; g.surf(F(.004), n, 3); g.surf(F(-.004), n, 3, { flip: 1 }); };
const HAT = {
  bowler(g, t, o, y, z, x, d) { t.cloth(o.c); dome(g, y + .01, x * 1.02, d * 1.02, z, .115, 22, { p: .72 }); brim(g, y + .012, x, d, z, .040, .036, (a, k) => -.016 * k * k * Math.abs(sin(a))); t.cloth(o.b); band(g, y + .012, x * 1.035, d * 1.035, z, .026); },
  top(g, t, o, y, z, x, d) { t.cloth(o.c); const H = .175, r = v => 1 - .05 * sin(v * PI) + .05 * v; g.surf((u, v) => [sin(u * TAU) * x * r(v), y + v * H, z - cos(u * TAU) * d * r(v)], 24, 5, { flip: 1 }); g.surf((u, v) => { const q = 1.05 * v; return [sin(u * TAU) * x * q, y + H, z - cos(u * TAU) * d * q]; }, 24, 1); g.surf((u, v) => { const q = 1.05 * v; return [sin(u * TAU) * x * q, y + H, z - cos(u * TAU) * d * q]; }, 24, 1, { flip: 1 }); brim(g, y, x, d, z, .050, .044, (a, k) => -.020 * k * k * Math.abs(sin(a))); t.cloth(o.b); band(g, y + .004, x * 1.02, d * 1.02, z, .036); if (o.gog) goggles(g, y + .040, z - d * 1.02); },
  flat(g, t, o, y, z, x, d) { t.cloth(o.c); g.surf((u, v) => { const a = u * TAU, b = v * PI / 2, f = Math.max(0, cos(a)), r = Math.pow(cos(b), .62) * (1 + .16 * sin(v * PI)); return [sin(a) * x * 1.08 * r, y + sin(b) * (.126 - .034 * f * (1 - v * v * v)) + .004, z - cos(a) * d * (1.08 + .10 * f) * r]; }, 24, 7, { flip: 1 }); visor(g, y + .008, z, x, d, .060, .10); },
  peak(g, t, o, y, z, x, d) { t.cloth(o.b); band(g, y, x * 1.03, d * 1.03, z, .042); t.cloth(o.c); g.surf((u, v) => { const a = u * TAU, r = v < .45 ? mix(1.04, 1.40, v / .45) : mix(1.40, .02, (v - .45) / .55); return [sin(a) * x * r, y + .040 + (v < .45 ? v / .45 * .052 : .052 + .022 * sin((v - .45) / .55 * PI / 2)) + .030 * cos(a) * Math.min(1, v * 2) * (v < .5 ? 1 : (1 - v) * 2), z - cos(a) * d * r]; }, 26, 9, { flip: 1 }); g.set('plain', 0x1a1c24, { r: .25 }); visor(g, y + .006, z, x, d, .052, .36); g.set('brass', 0xffdc90, { m: 1 }); g.push().move(0, y + .046, z - d * 1.17).scale(1, 1.1, .4).sphere(0, 0, 0, .017, 1, 1, 1, 10).pop(); },
  knit(g, t, o, y, z, x, d) { t.cloth(o.c, { r: 1.1 }); dome(g, y - .02, x * 1.05, d * 1.05, z, .135, 22, { p: .8 }); t.cloth(o.b, { r: 1.1 }); band(g, y - .024, x * 1.09, d * 1.09, z, .044); if (o.pom) g.sphere(0, y + .125, z, .026, 1, 1, 1, 10); },
  sou(g, t, o, y, z, x, d) { t.cloth(o.c, { r: .5 }); dome(g, y, x * 1.05, d * 1.05, z, .110, 22, { p: .8 }); brim(g, y + .006, x * 1.03, d * 1.03, z, .046, .062, (a, k) => .050 * k * (.35 + .65 * S(.2, 1, -cos(a)))); },
  straw(g, t, o, y, z, x, d) { g.set('cloth', soft(o.c), { r: 1.1, s: 1.6 }); dome(g, y, x * 1.03, d * 1.03, z, .116, 22, { p: .7 }); brim(g, y + .006, x, d, z, o.w || .150, o.w || .150, (a, k) => .034 * k * k + .012 * sin(a * 3) * k, 34); t.cloth(o.b); band(g, y + .004, x * 1.05, d * 1.05, z, .030); if (o.fl) for (let i = 0; i < 5; i++) { const a = -1.2 + i * .34; g.set('cloth', [0xf0b030, 0xf8f4e8, 0xe8788a][i % 3], { r: .9 }); g.sphere(sin(a) * x * 1.12, y + .024, z - cos(a) * d * 1.12, .017, 1, .8, 1, 7); } },
  kasa(g, t, o, y, z, x) { const R = .285, F = q => (u, v) => [sin(u * TAU) * R * v, y + .115 - .150 * Math.pow(v, 1.12) + q, z - cos(u * TAU) * R * v]; g.set('cloth', o.c, { r: 1.05 }); g.surf(F(0), 30, 4); g.set('cloth', o.b, { r: 1.1 }); g.surf(F(-.006), 30, 4, { flip: 1 }); if (o.g) { g.set('plain', o.g, { e: .55, r: .4 }); g.push().move(0, y - .034, z).torus(R, .0055, 40, 5).pop(); } },
  ush(g, t, o, y, z, x, d) { t.cloth(o.c, { r: 1.15 }); dome(g, y, x * 1.10, d * 1.10, z, .120, 22, { p: .7 }); t.cloth(o.b, { r: 1.2 }); band(g, y - .010, x * 1.20, d * 1.18, z, .060); for (const s of [-1, 1]) g.push().move(s * x * 1.14, y - .062, z + .012).rz(s * .06).scale(.42, 1, .92).sphere(0, 0, 0, .062, 1, 1, 1, 12).pop(); },
  leath(g, t, o, y, z, x, d) { g.set('leather', o.c, { r: 1 }); dome(g, y - .022, x * 1.06, d * 1.05, z, .140, 22, { p: .8 }); band(g, y - .026, x * 1.075, d * 1.065, z, .022); for (const s of [-1, 1]) g.push().move(s * x * 1.05, y - .074, z + .010).scale(.32, 1, .78).sphere(0, 0, 0, .056, 1, 1, 1, 12).pop(); goggles(g, y + .020, z - d * 1.06, o.g); },
  cap(g, t, o, y, z, x, d) { const R = o.R || .205; g.set('leather', o.c, { r: .75 }); g.surf((u, v) => { const a = u * TAU, b = v * PI / 2; return [sin(a) * R * cos(b) * (1 + .10 * sin(v * 4)), y - .012 + sin(b) * .150, z - cos(a) * R * cos(b) * (1 + .10 * sin(v * 4)) + .012]; }, 28, 8, { flip: 1 }); g.set('cloth', 0xf4e4c4, { r: 1.1, e: .05 }); g.surf((u, v) => [sin(u * TAU) * mix(x * .8, R, v), y + .020 - .032 * v, z - cos(u * TAU) * mix(d * .8, R, v) + .012], 28, 2, { flip: 1 }); g.set('cloth', 0xfff2d8, { r: 1.05 }); for (let i = 0; i < 9; i++) { const a = i * 2.4 + (o.ph || 0), b = .22 + (i % 3) * .38, r = R * cos(b); g.push().move(sin(a) * r * 1.02, y - .012 + sin(b) * .152, z - cos(a) * r * 1.02 + .012).scale(1, .55, 1).sphere(0, 0, 0, .016 + .008 * (i % 2), 1, 1, 1, 7).pop(); } },
  bonnet(g, t, o, y, z, x, d) { t.cloth(o.c); dome(g, y - .012, x * 1.10, d * 1.10, z + .014, .126, 22, { p: .75, bulge: .05 }); g.surf((u, v) => { const a = mix(-1.35, 1.35, u), k = v; return [sin(a) * (x * 1.08 + .062 * k), y - .008 + .060 * k * (1 - .4 * Math.abs(sin(a))) - .05 * Math.pow(Math.abs(u * 2 - 1), 3), z - cos(a) * (d * 1.04 + .062 * k)]; }, 20, 3); t.cloth(o.b); g.surf((u, v) => { const a = mix(1.35, -1.35, u), k = v; return [sin(a) * (x * 1.06 + .060 * k), y - .012 + .058 * k * (1 - .4 * Math.abs(sin(a))) - .05 * Math.pow(Math.abs(u * 2 - 1), 3), z - cos(a) * (d * 1.02 + .060 * k)]; }, 20, 3); band(g, y + .002, x * 1.12, d * 1.12, z + .014, .024); for (const s of [-1, 1]) g.sphere(s * x * 1.08, y - .008, z + .012, .024, 1, .8, 1, 9); },
  kerch(g, t, o, y, z, x, d) { t.cloth(o.c, { r: 1.1 }); dome(g, y - .006, x * 1.09, d * 1.09, z + .006, .122, 22, { p: .8 }); g.push().move(0, y - .02, z + d * 1.10).scale(1, .8, .7).sphere(0, 0, 0, .034, 1, 1, 1, 9).pop(); for (const s of [-1, 1]) g.push().move(s * .030, y - .085, z + d * 1.10).rz(s * .30).rx(.12).box(0, 0, 0, .040, .110, .010, { b: .004 }).pop(); },
  beret(g, t, o, y, z, x, d) { t.cloth(o.c, { r: 1.1 }); g.surf((u, v) => { const a = u * TAU, r = v < .35 ? mix(1.0, 1.42, v / .35) : mix(1.42, .02, (v - .35) / .65); return [sin(a) * x * r + .020 * v, y + (v < .35 ? v / .35 * .044 : .044 + .078 * sin((v - .35) / .65 * PI / 2)) - .018 * sin(a) * Math.min(1, v * 3) * (1 - v), z - cos(a) * d * r]; }, 24, 8, { flip: 1 }); }
};
const band = (g, y, x, d, z, h) => g.surf((u, v) => [sin(u * TAU) * x, y + (1 - v) * h, z - cos(u * TAU) * d], 24, 1);
const visor = (g, y, z, x, d, L, tilt) => { const F = q => (u, v) => { const a = mix(-1.08, 1.08, u), k = v * L * Math.pow(Math.max(0, cos(a * 1.35)), .5); return [sin(a) * (x * 1.04 + k * .35), y - k * tilt + q, z - cos(a) * (d * 1.04 + k)]; }; g.surf(F(.004), 16, 3); g.surf(F(-.004), 16, 3, { flip: 1 }); };
const goggles = (g, y, z, e) => { for (const s of [-1, 1]) { g.set('brass', 0xd8a860, { m: 1 }); g.push().move(s * .036, y, z - .008).rx(PI / 2 + .12).rz(s * .16).torus(.026, .0085, 18, 6).pop(); g.set('plain', e || 0x2f5a62, { r: .06, e: e ? .5 : .05 }); g.push().move(s * .036, y, z - .006).rx(PI / 2 + .12).rz(s * .16).cyl(0, -.004, 0, .024, .024, .008, 14).pop(); } };

function build(K, fem, L) {
  const t = new Tailor(K, fem); for (const o of L) { if (o.k === 'hat') { const y = t.top - (fem ? .092 : .096), x = fem ? .097 : .094, d = fem ? .116 : .114; t.part(HEAD, g => HAT[o.h](g, t, o, y + (o.dy || 0), t.zh + .014, x * (o.s || 1), d * (o.s || 1))); } else PIECE[o.k](t, o); } return t.finish();
}
// надеть: L — список кусков; одинаковые наряды делят геометрию
export function wear(h, L) {
  if (h.garb) { h.garb.parent && h.garb.parent.remove(h.garb); h.garb = null; } if (!L || !L.length) return; const fem = h.A.k[0] === 'f', key = (fem ? 'f' : 'm') + JSON.stringify(L); let g = cache.get(key); if (!g) { g = build(h.K, fem, L); if (cache.size > 90) { const k = cache.keys().next().value; cache.get(k).dispose(); cache.delete(k); } cache.set(key, g); }
  const m = h.garb = new T.SkinnedMesh(g, mats.wear); m.castShadow = m.receiveShadow = true; m.boundingSphere = new T.Sphere(V3(0, .95, 0), 1.7); m.bind(h.sk, new T.Matrix4()); h.tilt.add(m);
}

// ================= ГАРДЕРОБ МИРОВ =================
// dye — [верх, низ, обувь]. Цвета взяты из палитры города: 2–3 на толпу и один яркий акцент
const cp = (len, c, lin, o = {}) => ({ k: 'cape', len, open: .42, c, lin, ...o }), sk = (len, c, lin, o = {}) => ({ k: 'skirt', len, open: .16, flare: 1, c, lin, ...o }), ht = (h, c, b, o = {}) => ({ k: 'hat', h, c, b, ...o }), bl = c => ({ k: 'belt', c }), sf = (c, tail, c2) => ({ k: 'scarf', c, tail, c2 }), hd = (c, lin, o = {}) => ({ k: 'hood', c, lin, ...o });
const W = {
  // осенние суконные тона, часовая латунь
  kuranty: { m: [
    { dye: [0x6a4a3a, 0x3c3a44, 0x2c211c], L: [sk(.60, 0x5a3c34, 0xb08a50), bl(0x4a3020), ht('bowler', 0x3a2c2c, 0x8a4a34), sf(0xd8b878)] },
    { dye: [0x4a5a62, 0x35363e, 0x241c1a], L: [cp(.98, 0x2f5560, 0xc8a860, { clasp: 1, trim: 0xc8a050 }), ht('top', 0x2a3038, 0xa8573a, { gog: 1 })] },
    { dye: [0xd8c8a8, 0x5a4636, 0x33241c], L: [{ k: 'apron', len: .55, c: 0x7a5236, lin: 0x5a3a26 }, ht('flat', 0x7a6248, 0x5a4634)] },
    { dye: [0x7a3a34, 0x3e3838, 0x2a1e1a], L: [sk(.52, 0x7e3a36, 0xe0c890, { trim: 0xc8a050 }), bl(0x3a2820), { k: 'collar', c: 0x7e3a36, lin: 0xe8d8b0 }, ht('flat', 0x4a4a50, 0x3a3a40)] }],
  f: [
    { dye: [0xe8dcc0, 0x7a3b38, 0x33241c], L: [sk(.10, 0x8a3f3a, 0x5a2826, { flare: 1.15, open: 0, trim: 0xd8b070, tw: .022 }), bl(0x4a3020), cp(1.18, 0xe6d2a6, 0xb89a68, { open: .3, clasp: 1 }), ht('bonnet', 0x8a3f3a, 0xf0dca8)] },
    { dye: [0x4a6a6a, 0x3a4a50, 0x2a2120], L: [sk(.12, 0x3f6468, 0x2a4448, { flare: 1.1, open: 0 }), { k: 'apron', len: .42, c: 0xf0e4c8, lin: 0xd8c8a4, l: 'cloth', over: 1.1 }, ht('kerch', 0xd89a3a, 0xd89a3a)] },
    { dye: [0x6a4a5a, 0x4a3a44, 0x2a2020], L: [cp(.62, 0x5e3f52, 0xc89858, { clasp: 1, trim: 0xc89858 }), sk(.14, 0x4a3644, 0x33252f, { open: 0 }), ht('beret', 0xb8603a, 0xb8603a)] }] },
  // тёмные плащи от дождя, светящаяся кромка
  liven: { m: [
    { dye: [0x30364a, 0x242836, 0x14161e], L: [cp(.72, 0x39415c, 0x1c2030, { r: .35, trim: 0x2fc8e8 }), ht('kasa', 0x8a7a5c, 0x3a3446, { g: 0x35d6ff })] },
    { dye: [0x4a3560, 0x262534, 0x14141c], L: [sk(.46, 0x4a3560, 0x241c34, { r: .4 }), cp(1.12, 0x4a3560, 0x241c34, { r: .4 }), hd(0x4a3560, 0x1c1628, { r: .4, trim: 0xff4f9a, te: .6 })] },
    { dye: [0x2f4a50, 0x262a34, 0x16181e], L: [cp(.86, 0x2c5a62, 0x14282c, { r: .3 }), hd(0x2c5a62, 0x14282c, { r: .3, trim: 0x35d6ff, te: .5 })] },
    { dye: [0x54483a, 0x2a2a32, 0x18161a], L: [sk(.58, 0x5a4c3c, 0x2c2620), bl(0x20222a), { k: 'collar', c: 0x5a4c3c, lin: 0xe8a040 }, ht('flat', 0x2c2e38, 0x2c2e38)] }],
  f: [
    { dye: [0x3a3450, 0x262838, 0x15151e], L: [cp(.76, 0xd8426e, 0x5a1a34, { r: .35 }), hd(0xd8426e, 0x4a162c, { r: .35, trim: 0xffc0d8, te: .3 })] },
    { dye: [0x2c3848, 0x232836, 0x14161c], L: [sk(.42, 0x34506a, 0x1a2836, { r: .5 }), cp(1.16, 0x34506a, 0x1a2836, { r: .5, trim: 0x35d6ff }), ht('kasa', 0x9a8a68, 0x4a3a4a, { g: 0xff4f9a })] },
    { dye: [0x4a3a5a, 0x2a2838, 0x16161e], L: [cp(1.0, 0x6a4a9a, 0x2a1e40, { r: .35, trim: 0xb08aff }), ht('beret', 0x2a2c3a, 0x2a2c3a)] }] },
  // белёный лён, соломенные поля, живые цветы
  lo: { m: [
    { dye: [0xf4ead4, 0xb8a47c, 0x7a5a3c], L: [sk(.62, 0xf2e6cc, 0xd8c89c, { trim: 0x7aa84a }), bl(0x8a6236), ht('straw', 0xf0d490, 0x6a9a44)] },
    { dye: [0xb8c88a, 0xa8966a, 0x7a5a3c], L: [cp(1.12, 0xfaf4e4, 0xe0d0a0, { trim: 0xe8b43a }), ht('straw', 0xe8c878, 0xd8783a, { w: .12 })] },
    { dye: [0xf0dca8, 0x7a8a5a, 0x6a4c32], L: [{ k: 'apron', len: .60, c: 0x6f9a48, lin: 0x54783a, l: 'cloth' }, ht('straw', 0xf0d490, 0x4a7a3a, { fl: 1 })] }],
  f: [
    { dye: [0xfcf4e4, 0xf0e2c0, 0x8a6a44], L: [sk(.12, 0xfaf2e0, 0xe0d0a8, { open: 0, flare: 1.2, trim: 0xf0b83a, tw: .022 }), bl(0x9a7040), ht('straw', 0xf0d490, 0xe8788a, { fl: 1 })] },
    { dye: [0xf6e6b8, 0x9ab060, 0x7a5a3c], L: [sk(.16, 0x9cb85c, 0x7a9648, { open: 0, flare: 1.15 }), cp(1.20, 0xfaf4e4, 0xe8dcb8, { open: .3 }), ht('kerch', 0xf4c24a, 0xf4c24a)] },
    { dye: [0xe8a878, 0xf0e2c0, 0x7a5a3c], L: [sk(.14, 0xe8a06a, 0xc87a48, { open: 0, flare: 1.15, trim: 0xfaf4e4, tw: .022 }), ht('straw', 0xe8c878, 0xfaf4e4)] }] },
  // копоть, кожа, шинели
  gar: { m: [
    { dye: [0x6a5a4c, 0x3e3631, 0x211a17], L: [{ k: 'apron', len: .46, c: 0x5a3c2a, lin: 0x3a2619 }, ht('leath', 0x5e4030, 0, { g: 0xff8a3a }), sf(0xa83a24)] },
    { dye: [0x54504a, 0x3a3733, 0x1e1a18], L: [sk(.36, 0x5a564c, 0x2e2b27, { flare: .9 }), bl(0x2a201a), { k: 'collar', c: 0x5a564c, lin: 0xa83a24 }, { k: 'pads', c: 0x4a3c30 }, ht('peak', 0x4a463e, 0x8a2c1e)] },
    { dye: [0x7a4a34, 0x3e3631, 0x211a17], L: [cp(.90, 0x6e4430, 0x3a2419, { jag: .03 }), ht('leath', 0x4a3628, 0)] }],
  f: [
    { dye: [0x8a5a44, 0x3e3631, 0x211a17], L: [{ k: 'apron', len: .44, c: 0x4e382b, lin: 0x33241b }, ht('kerch', 0xb8402a, 0xb8402a)] },
    { dye: [0x5a5048, 0x3a3430, 0x1e1a18], L: [sk(.30, 0x5e4a3e, 0x33271f, { flare: .95 }), bl(0x2a201a), sf(0xd87a34, 1), ht('leath', 0x5e4030, 0)] }] },
  // выгоревшие лоскуты, платки от пыли
  pogost: { m: [
    { dye: [0xb89a74, 0x7a6248, 0x4a3626], L: [cp(.80, 0xc87a48, 0x7a4628, { jag: .05, trim: 0xe8c890 }), hd(0xc87a48, 0x7a4628), sf(0x5a8a88)] },
    { dye: [0xa88a68, 0x6a5844, 0x463426], L: [cp(1.05, 0xd8b888, 0x9a7a50, { jag: .04 }), ht('straw', 0xc8a870, 0x9a4a2c, { w: .11 }), sf(0xb0503a, 1)] },
    { dye: [0x8a8a74, 0x6a5844, 0x463426], L: [sk(.55, 0x7e8468, 0x4a4e3c, { jag: .05 }), bl(0x5a3c26), ht('leath', 0x7a5236, 0), sf(0xe0c08a)] }],
  f: [
    { dye: [0xc8a878, 0x7a6248, 0x4a3626], L: [cp(.70, 0x4f8480, 0x2c4c4a, { jag: .04, trim: 0xe8c890 }), ht('kerch', 0xd88a4a, 0xd88a4a)] },
    { dye: [0xd0b088, 0x7a5a48, 0x4a3626], L: [sk(.20, 0xb8603c, 0x7a3c24, { open: 0, jag: .04 }), bl(0x5a3c26), cp(1.15, 0xe0c898, 0xa88a58, { jag: .03 }), hd(0xe0c898, 0xa88a58)] }] },
  // рыбацкая клеёнка, морская шерсть
  bezdon: { m: [
    { dye: [0xe8e0cc, 0x3e5a68, 0x2a3036], L: [sk(.52, 0xf0b63a, 0xb87e20, { r: .7 }), cp(1.20, 0xf0b63a, 0xb87e20, { r: .7, open: .3 }), ht('sou', 0xf0b63a, 0xb87e20)] },
    { dye: [0x2f5468, 0x34404a, 0x232a30], L: [sf(0xe8dcc0), ht('knit', 0xc8503a, 0xe8dcc0, { pom: 1 }), { k: 'apron', len: .50, c: 0xd8c8a4, lin: 0xb0a07c, l: 'cloth' }] },
    { dye: [0x31506a, 0x34404c, 0x232a30], L: [sk(.58, 0x2f4f68, 0xc8a050, { trim: 0xe0b860 }), bl(0x3a2a20), { k: 'collar', c: 0x2f4f68, lin: 0xe8dcc0 }, ht('peak', 0xf4f0e4, 0x24384a)] }],
  f: [
    { dye: [0xf4ecdc, 0x3a7a80, 0x2a3036], L: [sk(.13, 0x3f8890, 0x2a5c62, { open: 0, trim: 0xf4ecdc, tw: .026, flare: 1.15 }), bl(0x5a3c28), ht('kerch', 0xe06a48, 0xe06a48)] },
    { dye: [0xc8e0dc, 0x34505e, 0x2a3036], L: [sk(.15, 0x34586a, 0x223a46, { open: 0 }), { k: 'apron', len: .40, c: 0xf4ecdc, lin: 0xd8ccb0, l: 'cloth', over: 1 }, cp(1.20, 0xe06a48, 0xa84428, { open: .3 }), ht('straw', 0xf0d890, 0x3a7a80, { w: .10 })] }] },
  // рясы, мех, капюшоны
  stuzhen: { m: [
    { dye: [0x4a5078, 0x3a3f60, 0x2a2a3c], L: [sk(.09, 0x4a5488, 0x2c3258, { open: 0, flare: .8, trim: 0xe8eefc, tw: .022 }), bl(0x7a6a50), cp(1.10, 0x4a5488, 0xe8eefc, { trim: 0xf0f4ff }), hd(0x4a5488, 0x232848, { trim: 0xf0f4ff })] },
    { dye: [0xc8d0e4, 0x5a5f80, 0x33334a], L: [cp(.66, 0xe6ecf8, 0xa8b4d4, { trim: 0x8a94c8 }), ht('ush', 0x5a5f88, 0xf0f4ff), sf(0xb05a4a)] },
    { dye: [0x7a5a5a, 0x3e3c54, 0x2a2838], L: [sk(.40, 0x7a4a58, 0x4a2c36, { trim: 0xf0e8e0 }), bl(0x3a2a30), { k: 'collar', c: 0xf4eee8, lin: 0xf4eee8 }, ht('ush', 0x7a4a58, 0xf4eee8)] }],
  f: [
    { dye: [0xd8def0, 0x6a6f98, 0x33334a], L: [sk(.10, 0x8a90c8, 0x5a5f92, { open: 0, trim: 0xf4f6ff, tw: .026 }), cp(1.02, 0xeef2fc, 0xb0bad8, { trim: 0xf8faff, clasp: 1 }), hd(0xeef2fc, 0xa0acd0, { trim: 0xf8faff })] },
    { dye: [0xb08a98, 0x4a4660, 0x2a2838], L: [sk(.12, 0x9a5a70, 0x6a3a4c, { open: 0, trim: 0xf4eee8, tw: .026 }), ht('ush', 0x9a5a70, 0xf8f2ee), sf(0xe8ecf8, 1)] }] },
  // грибные шляпы и плащи цвета шляпок
  micel: { m: [
    { dye: [0xe8d8b0, 0x7a6a4a, 0x4a3a28], L: [cp(.94, 0xb8483a, 0x7a2c24, { trim: 0xf4e4c4 }), ht('cap', 0xc0453a, 0)] },
    { dye: [0x54887e, 0x6a5c42, 0x4a3a28], L: [sk(.55, 0x4f8a80, 0x2f5a54), bl(0x6a4a2c), ht('cap', 0x3f948c, 0, { R: .185, ph: 1 })] },
    { dye: [0xd8a868, 0x6a5a42, 0x4a3a28], L: [{ k: 'apron', len: .52, c: 0x7a5a3a, lin: 0x5a4028 }, ht('cap', 0xd8893e, 0, { R: .23, ph: 2 })] }],
  f: [
    { dye: [0xf0e0b8, 0xb05a48, 0x4a3a28], L: [sk(.13, 0xc05a48, 0x8a3a2e, { open: 0, trim: 0xf4e4c4, tw: .026, flare: 1.2 }), bl(0x6a4a2c), ht('cap', 0xd8893e, 0, { R: .20 })] },
    { dye: [0xe8d8b0, 0x5a8a7a, 0x4a3a28], L: [sk(.15, 0x5a9a88, 0x3a6a5c, { open: 0, flare: 1.15 }), cp(1.16, 0xf0e0b8, 0xc8b080, { open: .3, clasp: 1 }), ht('cap', 0x9a4f9a, 0, { R: .19, ph: 3 })] }] }
};
// в порту сходятся моряки и путники со всех миров
W.port = { m: [W.bezdon.m[2], W.kuranty.m[0], W.bezdon.m[1], W.kuranty.m[1], W.pogost.m[1], W.lo.m[0]], f: [W.kuranty.f[0], W.bezdon.f[0], W.kuranty.f[2], W.lo.f[1]] };
W.tavern = { m: [W.bezdon.m[1], W.gar.m[2], W.micel.m[1], W.bezdon.m[2]], f: [W.bezdon.f[1], W.kuranty.f[1]] };
W.market = { m: [W.liven.m[0], W.pogost.m[0], W.liven.m[3], W.pogost.m[2]], f: [W.liven.f[1], W.pogost.f[0]] };
W.fuel = { m: [W.gar.m[0], W.liven.m[3], W.gar.m[2]], f: [W.gar.f[0], W.liven.f[2]] }; W.bell = W.stuzhen; W.ship = W.port;
// роли с обязательным нарядом
const ROLE = { sailor: { m: W.bezdon.m[2] }, fisher: { m: W.bezdon.m[0] }, monk: { m: W.stuzhen.m[0], f: W.stuzhen.f[0] }, gent: { m: W.kuranty.m[1] }, soldier: { m: W.gar.m[1] }, raider: { m: W.pogost.m[2], f: W.pogost.f[0] } };
export const WARDROBE = W;
const NAMED = { 'Боцман Ус': { dye: [0x2b4560, 0xe0d6c0, 0x231c1c], L: [sk(.50, 0x27405a, 0xd8b060, { trim: 0xe8bc5a }), bl(0x3a261c), { k: 'collar', c: 0x27405a, lin: 0xe8d8b0 }, ht('peak', 0xf6f1e4, 0x1f3246), { k: 'stache', c: 0xe6d8c0, c2: 0xc8b496 }] } };

const ha = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export function garbOf(a, look, o = {}) {
  const fem = a[0] === 'f', s = fem ? 'f' : 'm'; if (o.who && NAMED[o.who]) return NAMED[o.who]; const R = ROLE[look] && ROLE[look][s]; const T2 = W[o.town] || W.port, L = T2[s], h = o.who ? ha(o.who) : (o.seed ?? (Math.random() * 1e6 | 0)); return R && (h % 3 || !o.town) ? R : L[h % L.length];
}
