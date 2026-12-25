// rocks.js — камни. Выпуклый многогранник из случайных плоскостей, у каждого ребра снята фаска:
// крупные плоские грани держат свет, на фасках живёт блик. Верхние грани порастают (мох, снег, песок), низ уходит в тень.
import { THREE, V3, RNG, mix, clamp, smoothstep, TAU, sin, cos } from './core.js';
import { Geo } from './builder.js';
const lum = (c, k) => { c.r = Math.min(1, c.r * k); c.g = Math.min(1, c.g * k); c.b = Math.min(1, c.b * k); return c; };
// o: R и sx/sy/sz — размеры, n — граней, b — фаска, col — цвет, top — [цвет, сколько смотреть вверх], ly — слой, flat — плоский верх
export function chisel(g, r, o) {
  const n = o.n || 13, R = o.R || 1, S = [(o.sx || 1) * R, (o.sy || 1) * R, (o.sz || 1) * R], b = o.b ?? .085, P = [];
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, q = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + r.range(-.5, .5); P.push({ n: V3(cos(a) * q, y + r.range(-.24, .24), sin(a) * q).normalize(), h: r.range(.68, 1) }); }
  if (o.flat) P.push({ n: V3(r.range(-.14, .14), 1, r.range(-.14, .14)).normalize(), h: o.flat });
  // грани: квадрат в плоскости режем остальными плоскостями, помним, кто отрезал
  const F = []; P.forEach((p, i) => { const T = V3(Math.abs(p.n.y) < .9 ? 0 : 1, Math.abs(p.n.y) < .9 ? 1 : 0, 0).cross(p.n).normalize(), B = p.n.clone().cross(T), O = p.n.clone().multiplyScalar(p.h); let poly = [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([u, v]) => ({ p: O.clone().addScaledVector(T, u).addScaledVector(B, v), e: -1 }));
    P.forEach((q, j) => { if (j === i || !poly.length) return; const out = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], C = poly[(k + 1) % poly.length], da = A.p.dot(q.n) - q.h, dc = C.p.dot(q.n) - q.h; if (da <= 0) out.push(A); if (da * dc < 0) { const m = A.p.clone().lerp(C.p, da / (da - dc)); out.push({ p: m, e: da <= 0 ? j : A.e }); } } poly = out; });
    if (poly.length > 2 && !poly.some(v => v.e < 0)) F.push({ i, p, T, B, poly }); });
  const id = new Map(F.map(f => [f.i, f])), base = new THREE.Color(o.col), topC = o.top && new THREE.Color(o.top[0]), tc = new THREE.Color(), V = {}, lay = o.ly || 'rock', mt = { r: o.rough ?? 1 };
  const dark = y => mix(.52, 1.06, smoothstep(-.55, .55, y));
  const nrm = v => V3(v.x / S[0], v.y / S[1], v.z / S[2]).normalize();
  for (const f of F) { // грань, сжатая к середине на ширину фаски
    const c = V3(); for (const v of f.poly) c.add(v.p); c.multiplyScalar(1 / f.poly.length); f.N = nrm(f.p.n); f.k = r.range(.84, 1.12); const up = topC ? smoothstep(o.top[1] - .12, o.top[1] + .12, f.N.y) : 0; f.c = base.clone(); lum(f.c, f.k); if (up > 0) f.c.lerp(tc.copy(topC).multiplyScalar(r.range(.9, 1.1)), up); f.up = up; const vb = g.vc; f.vi = [];
    f.poly.forEach((v, k) => { const pr = f.poly[(k + f.poly.length - 1) % f.poly.length], key = [f.i, v.e, pr.e].sort((x, y) => x - y).join(); const d = V3().subVectors(c, v.p), l = d.length(); const q = v.p.clone().addScaledVector(d, Math.min(.42, b * 1.5 / Math.max(l, .05))); f.vi.push({ key, q, e: v.e }); (V[key] = V[key] || {})[f.i] = q; });
    const fl = up > .5 && o.top[2] || lay; for (const w of f.vi) { lum(tc.copy(f.c), fl !== lay ? 1 : dark(w.q.y)); g.set(fl, tc.getHex(), mt); g.v(w.q.x * S[0], w.q.y * S[1], w.q.z * S[2], f.N.x, f.N.y, f.N.z, w.q.dot(f.T) * R, w.q.dot(f.B) * R); } for (let k = 1; k < f.vi.length - 1; k++) g.tri(vb, vb + k, vb + k + 1);
  }
  const TL = o.top && o.top[2], put = (q, f, u, v, hi, F2) => { // на фаске у заросшей грани лежит то же, что и на ней: снег и мох свешиваются через край
    if (F2) { lum(tc.copy(F2.c), f === F2 ? 1.04 : .90); g.set(TL, tc.getHex(), mt); } else { lum(tc.copy(f.c), dark(q.y) * hi); g.set(lay, tc.getHex(), mt); } return g.v(q.x * S[0], q.y * S[1], q.z * S[2], f.N.x, f.N.y, f.N.z, u, v); }, EH = o.edge ?? 1.16, up = L => TL ? L.filter(f => f.up > .5).sort((a, b) => b.up - a.up)[0] : null;
  for (const f of F) f.vi.forEach((w, k) => { const nx = f.vi[(k + 1) % f.vi.length], j = w.e; if (j < f.i) return; const h = id.get(j); if (!h) return; const a = V[w.key][j], c = V[nx.key][j]; if (!a || !c) return; const L = w.q.distanceTo(nx.q) * R, t = up([f, h]), m = put(w.q, f, 0, 0, EH, t); put(nx.q, f, L, 0, EH, t); put(c, h, L, .1, EH, t); put(a, h, 0, .1, EH, t); g.q4(m, m + 3, m + 2, m + 1); });
  for (const key in V) { const L = Object.keys(V[key]); if (L.length !== 3) continue; const f = L.map(k => id.get(+k)), q = L.map(k => V[key][k]); const nn = V3().subVectors(q[1], q[0]).cross(V3().subVectors(q[2], q[0])); const ord = nn.dot(q[0]) > 0 ? [0, 1, 2] : [0, 2, 1], t = up(f); const m = put(q[ord[0]], f[ord[0]], 0, 0, EH, t); put(q[ord[1]], f[ord[1]], .1, 0, EH, t); put(q[ord[2]], f[ord[2]], 0, .1, EH, t); g.tri(m, m + 1, m + 2); }
  return g;
}
// россыпь: большой камень, один-два поменьше у подножия, галька
export function rockPile(seed, col, o = {}) {
  const r = RNG(seed), g = new Geo(); g.ro = 0; const c0 = new THREE.Color(col), cc = k => c0.clone().multiplyScalar(k).getHex(); const O = { top: o.top, ly: o.ly, rough: o.rough };
  g.push().move(0, .26 * (o.sy || 1), 0).ry(r() * 6).rz(r.range(-.12, .12)); chisel(g, r, { ...O, col, R: .72, sx: r.range(.95, 1.25), sy: o.sy || r.range(.7, .95), sz: r.range(.8, 1.05), n: o.n || 17, flat: o.flat ?? .80 }); g.pop();
  const m = o.m ?? 2; for (let i = 0; i < m; i++) { const a = r() * TAU, d = r.range(.72, .98), R = r.range(.24, .40); g.push().move(cos(a) * d, R * .32, sin(a) * d).ry(r() * 6).rz(r.range(-.3, .3)); chisel(g, r, { ...O, col: cc(r.range(.85, 1.1)), R, sx: r.range(.9, 1.3), sy: r.range(.6, .95), sz: 1, n: 10, b: .11 }); g.pop(); }
  for (let i = 0; i < 3; i++) { const a = r() * TAU, d = r.range(.86, 1.16), R = r.range(.07, .13); g.push().move(cos(a) * d, R * .3, sin(a) * d).ry(r() * 6); chisel(g, r, { col: cc(r.range(.8, 1.1)), R, sy: .7, n: 8, b: .14, ly: o.ly }); g.pop(); }
  const q = g.finish(); q.rock = 1; return q;
}
// стоячие камни: тесная группа гранёных столбов, один заметно выше
export function standing(r, H, col, o = {}) {
  const g = new Geo(); g.ro = 0; const c0 = new THREE.Color(col), n = o.n || 5; for (let i = 0; i < n; i++) { const a = i * 2.4 + r.range(-.4, .4), d = i ? H * r.range(.14, .24) : 0, h = i ? H * r.range(.28, .62) : H, w = h * r.range(.17, .23) * (i ? 1.15 : 1); g.push().move(cos(a) * d, h * .42, sin(a) * d).rot(sin(a) * d * .018 + r.range(-.04, .04), r() * 6, -cos(a) * d * .018 + r.range(-.04, .04)); chisel(g, r, { col: c0.clone().multiplyScalar(r.range(.84, 1.1)).getHex(), R: 1, sx: w, sy: h * .62, sz: w * r.range(.8, 1.1), n: 15, b: .06, top: o.top, ly: o.ly, flat: .9 }); g.pop(); }
  for (let i = 0; i < 4; i++) { const a = r() * TAU, d = H * r.range(.24, .36), R = H * r.range(.05, .09); g.push().move(cos(a) * d, R * .2, sin(a) * d).ry(r() * 6); chisel(g, r, { col, R, sy: .7, n: 10, top: o.top, ly: o.ly }); g.pop(); } return g;
}
