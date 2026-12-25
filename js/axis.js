// axis.js — главная ось города: ворота, бульвар, фонтан, мост, лестница, ориентир стоят на одной прямой и читаются по очереди.
// Передний план — аллея, средний — фонтан, дальний — башня; дома вдоль оси ниже и одинаковы по карнизу, чтобы вести взгляд
import { THREE, V3, Q, mix, clamp, PI, TAU, sin, cos } from './core.js';
import { Geo } from './builder.js';
import { mats } from './material.js';
import { makeTree } from './anime.js';
import * as K from './kit.js';
const { W, brass, glowM } = K, B0 = { b: 0 }, B1 = { b: .06 }, RX = [62, 131, 165];
const _q = new THREE.Quaternion(), _y = V3(0, 1, 0), _x = V3(1, 0, 0);
export const MIDR = 165; // фонтан на середине бульвара

// band — дорожка по центру, line — светлые линии, lawn — газон под деревьями, flower — цвет в вазонах, water — чаша
const ST = {
  steam: { band: ['paving', 0xdcc69c], line: ['ashlar', 0xfff0d0], lawn: ['moss', 0xd8b86a], stone: ['ashlar', 0xf0e0c0], tread: ['ashlar', 0xf2e4c8], flower: [0xe8682a, 0xf6b23a, 0x7a9a3a], water: 0x1f6f78 },
  solar: { band: ['paving', 0xf6e0b4], line: ['ashlar', 0xffffff], lawn: ['moss', 0xb8d880], stone: ['plaster', 0xfdf6e8], tread: ['ashlar', 0xfff6e2], flower: [0xf0708a, 0xf8d0d8, 0x7ab040], water: 0x2a9aa8 },
  cyber: { band: ['paving', 0x9aa2b2], line: null, lawn: null, stone: ['panel', 0x3a404c], tread: ['concrete', 0x9aa0ac], flower: [0xff5fa8, 0xffa0cc, 0x3a6a5a], water: 0x0c3a4a },
  diesel: { band: ['paving', 0xb0a08c], line: ['rivet', 0x8a7a68], lawn: null, stone: ['concrete', 0xa09484], tread: ['concrete', 0xb0a490], flower: [0xd87a3a, 0x8a7a4a, 0x5a5a3a], water: 0x3a1c0c },
  ruin: { band: ['paving', 0xe0c8a0], line: ['ashlar', 0xe8d4b0], lawn: ['soil', 0xd0b080], stone: ['ashlar', 0xd8c0a0], tread: ['ashlar', 0xe0ccaa], flower: [0xf4e6ec, 0xf0b8c8, 0x8aa050], water: 0x6a7a50 },
  ice: { band: ['ice', 0xb8d8f8], line: ['ashlar', 0xf4f8ff], lawn: ['snow', 0xf6faff], stone: ['ashlar', 0xc8d6ee], tread: ['ashlar', 0xe4ecfa], flower: [0x8fd0ff, 0xc8b8ff, 0xffffff], water: 0x5a9ac8 },
  shroom: { band: ['planks', 0xd8bc8c], line: ['ashlar', 0xe8dcb8], lawn: ['moss', 0x98c890], stone: ['rock', 0xc8bc9c], tread: ['planks', 0xd4b88c], flower: [0x7fe0d0, 0xf0d8a0, 0x6aa05a], water: 0x1f7a78 }
};

export function axis(C, G, kt, c, r) {
  const P = C.plan, st = C.style, S = ST[st] || ST.steam, Y = (x, z) => P.hr(P.inv(x, z)[0]) + .14, set = (g, m, o) => g.set(m[0], m[1], o); const near = (z, w) => RX.some(R => Math.abs(z - R) < w);
  const inStair = z => P.st.some(([a, b]) => z > a - .4 && z < b + .4), bridge = z => Math.abs(z - 98) < 5.4;
  // полоса мостовой вдоль оси; dy — высота над дорогой
  const strip = (m, x0, x1, z0, z1, dy, side) => { const n = Math.max(1, Math.ceil((z1 - z0) / 2.2)); for (let i = 0; i < n; i++) { const a = mix(z0, z1, i / n), b = mix(z0, z1, (i + 1) / n), g = G((x0 + x1) / 2, (a + b) / 2); set(g, m); const k = g.vc; for (const [x, z] of [[x0, a], [x0, b], [x1, b], [x1, a]]) g.v(x, Y(x, z) + dy, z, 0, 1, 0, x, z); g.q4(k, k + 1, k + 2, k + 3); if (side) for (const [x, s] of [[x0, -1], [x1, 1]]) { const q = g.vc; g.v(x, Y(x, a) - .05, a, s, 0, 0, a, 0); g.v(x, Y(x, b) - .05, b, s, 0, 0, b, 0); g.v(x, Y(x, b) + dy, b, s, 0, 0, b, dy); g.v(x, Y(x, a) + dy, a, s, 0, 0, a, dy); s > 0 ? g.q4(q, q + 3, q + 2, q + 1) : g.q4(q, q + 1, q + 2, q + 3); } } };
  const runs = (z0, z1, stop, f) => { let a = null; for (let z = z0; z <= z1 + .01; z += .5) { const ok = z < z1 && !stop(z); if (ok && a === null) a = z; if (!ok && a !== null) { if (z - a > 1.4) f(a, z - .5); a = null; } } };
  const stop = z => inStair(z) || bridge(z) || Math.abs(z - MIDR) < 6.4;
  runs(31.6, 203, stop, (a, b) => { strip(S.band, -1.9, 1.9, a, b, .022); if (S.line) for (const s of [-1, 1]) { strip(S.line, s * 2.05 - .11, s * 2.05 + .11, a, b, .026); strip(S.line, s * 4.75 - .13, s * 4.75 + .13, a, b, .026); } });
  if (st === 'cyber') runs(31.6, 203, stop, (a, b) => { for (const s of [-1, 1]) for (let z = a + .6; z < b - 1.2; z += 2.4) { const g = G(s, z); glowM(g, s > 0 ? 0x35d6ff : 0xff4f9a, .55); g.box(s * 2.05, Y(2, z + .8) + .02, z + .8, .10, .03, 1.7, B0); } });
  // газоны под аллеей: деревья стоят в зелени, а не в плитке
  if (S.lawn) runs(33, 200, z => near(z, 6.2) || bridge(z), (a, b) => { for (const s of [-1, 1]) { const x0 = s * 6.15 - .72, x1 = s * 6.15 + .72; strip(S.lawn, x0, x1, a, b, .11); for (const x of [x0 - .09, x1 + .09]) strip(S.stone, x - .09, x + .09, a, b, .15, 1); if (kt.T.tuft) for (let z = a + .4; z < b - .3; z += .62) for (const o of [-.34, .34]) { const x = s * 6.15 + o + r.range(-.12, .12), k = r.range(.8, 1.15); kt.add('tuft', x, Y(x, z) + .10, z, r() * TAU, k, k * r.range(.9, 1.5), k); if (kt.T.lit && r() < .10) kt.add('lit', x, Y(x, z) + .13, z, r() * TAU, .8, 1, 1); } } });
  // лестница: широкие дуги ступеней от моста к площади
  for (const [a, b] of P.st) { const SH = .16, h0 = P.hr(b), h1 = P.hr(a), n = Math.max(3, Math.round((h1 - h0) / SH)), at = h => { let lo = a, hi = b; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; P.hr(m) > h ? lo = m : hi = m; } return (lo + hi) / 2; }; const R = Array.from({ length: n + 1 }, (_, i) => i === 0 ? b : i === n ? a : at(mix(h0, h1, i / n))), w = 4.6, m = 8, zz = (x, q) => Math.sqrt(q * q - x * x);
    for (let i = 0; i < n; i++) { const ro = R[i], ri = R[i + 1], yt = mix(h0, h1, (i + 1) / n) + .15, yb = mix(h0, h1, i / n) + .08; for (let j = 0; j < m; j++) { const xa = mix(-w, w, j / m), xb = mix(-w, w, (j + 1) / m), g = G((xa + xb) / 2, ro); set(g, S.tread); let k = g.vc; for (const [x, q] of [[xa, ri], [xa, ro + .03], [xb, ro + .03], [xb, ri]]) g.v(x, yt, zz(x, q), 0, 1, 0, x, q); g.q4(k, k + 1, k + 2, k + 3); set(g, S.stone); k = g.vc; for (const [x, y] of [[xa, yb], [xb, yb], [xb, yt], [xa, yt]]) g.v(x, y, zz(x, ro + .03), x / ro, 0, 1, x, y); g.q4(k, k + 1, k + 2, k + 3); } }
    // щёки лестницы, тумбы с вазонами и лампами на концах маршей
    for (const s of [-1, 1]) { const nn = Math.ceil((b - a) / 1.6); for (let i = 0; i < nn; i++) { const z0 = mix(a, b, i / nn), z1 = mix(a, b, (i + 1) / nn), y0 = Y(4.9, z0), y1 = Y(4.9, z1), g = G(s * 4.9, (z0 + z1) / 2); g.push().move(s * 4.92, (y0 + y1) / 2, (z0 + z1) / 2).rx(Math.atan2(y0 - y1, z1 - z0)); set(g, S.stone); g.box(0, .16, 0, .42, .74, (z1 - z0) * 1.05, B0); set(g, S.tread); g.box(0, .56, 0, .56, .12, (z1 - z0) * 1.06, B0); g.pop(); }
      for (const z of [a - .4, b + .5]) { const y = Y(s * 4.95, z), g = G(s * 4.95, z); g.push().move(s * 4.95, y, z); set(g, S.stone); g.box(0, .5, 0, 1.15, 1.3, 1.15, B1); set(g, S.tread); g.box(0, 1.2, 0, 1.36, .16, 1.36, B1); urn(g, S, st, r, 1.28); g.pop(); C.space.cyl(s * 4.95, y, z, .62, 2); } } }
  // фонтан
  const z = MIDR, g = G(0, z); let y = Y(0, z); for (let i = 0; i < 16; i++) y = Math.max(y, Y(cos(i / 16 * TAU) * 3.4, z + sin(i / 16 * TAU) * 3.4) - .22); // чаша стоит ровно: на склоне земля не должна вылезать над водой
  { const n = 40; set(g, S.band); for (let i = 0; i < n; i++) { const t0 = i / n * TAU, t1 = (i + 1) / n * TAU, k = g.vc; for (const [t, q] of [[t0, 3.2], [t1, 3.2], [t1, 6.1], [t0, 6.1]]) { const x = cos(t) * q, zz = z + sin(t) * q; g.v(x, Y(x, zz) + .024, zz, 0, 1, 0, x, zz); } g.q4(k, k + 1, k + 2, k + 3); g.q4(k, k + 3, k + 2, k + 1); } if (S.line) { set(g, S.line); for (let i = 0; i < n; i++) { const t0 = i / n * TAU, t1 = (i + 1) / n * TAU, k = g.vc; for (const [t, q] of [[t0, 5.95], [t1, 5.95], [t1, 6.25], [t0, 6.25]]) { const x = cos(t) * q, zz = z + sin(t) * q; g.v(x, Y(x, zz) + .032, zz, 0, 1, 0, x, zz); } g.q4(k, k + 1, k + 2, k + 3); g.q4(k, k + 3, k + 2, k + 1); } } }
  g.push().move(0, y, z); set(g, S.stone); g.lathe([[3.55, -1.6], [3.55, .34], [3.72, .44], [3.72, .66], [3.28, .66], [3.2, .2], [0, .2]], 40); set(g, S.tread); g.lathe([[4.1, -1.6], [4.1, .02], [3.5, .02]], 40); if (st !== 'ruin' && st !== 'diesel') { g.set('plain', S.water, { r: .05 }); g.cyl(0, .42, 0, 3.24, 3.24, .06, 40); } C.space.cyl(0, y - 1, z, 3.75, 2.4); MID[st] && MID[st](C, g, r, kt, 0, y, z, S); g.pop();
}
function urn(g, S, st, r, y) { if (st === 'cyber') { glowM(g, 0x35d6ff, .7); g.box(0, y + .3, 0, .5, .6, .5, B0); return; } if (st === 'diesel') { g.set('rust', 0xb08060, { m: .8 }); g.lathe([[.2, y], [.5, y + .5], [.56, y + .54], [.3, y + .4]], 12); return; } g.set(S.tread[0], S.tread[1]); g.lathe([[.26, y], [.2, y + .14], [.46, y + .5], [.58, y + .8], [.64, y + .86], [.5, y + .84], [0, y + .74]], 14); K.plant(g, 0, y + .7, 0, 1.0, r, S.flower); K.plant(g, .08, y + .7, .06, .8, r, S.flower); }
const put = (C, q, mat, x, y, z) => { const m = q.mesh(mat); C.place(m, x, y, z, 0); return m; };
const spinY = (C, m, w) => { const b = m.quaternion.clone(); C.anim.push(t => m.quaternion.copy(b).multiply(_q.setFromAxisAngle(_y, t * w))); };

const MID = {
  // небесная сфера часовщиков: кольца медленно ходят вокруг тёплого солнца
  steam(C, g, r, kt, x, y, z, S) {
    g.set(S.stone[0], S.stone[1]); g.lathe([[1.5, .2], [1.35, .8], [.9, 1.1], [.66, 2.1], [.8, 2.5], [1.1, 2.66], [1.1, 2.9], [0, 2.94]], 24); brass(g); for (let i = 0; i < 4; i++) g.push().ry(i * PI / 2 + PI / 4).tube([[.5, 2.9, 0], [1.6, 3.1, 0], [2.5, 4.0, 0], [2.62, 5.3, 0]], t => .13 - .04 * t, 7, { smooth: 14 }).pop();
    g.push().move(0, 5.4, 0); g.torus(2.62, .13, 56, 7); g.push().rx(PI / 2).torus(2.46, .11, 56, 7).pop(); g.push().rz(.41).tube([[0, -3.3, 0], [0, 3.3, 0]], .05, 6).lathe([[0, 3.9], [.16, 3.3], [.05, 3.2]], 8).lathe([[.05, -3.2], [.18, -3.5], [0, -3.7]], 8).pop(); g.pop();
    const q = new Geo({}); brass(q); for (const [R, a, b] of [[2.2, .41, 0], [1.9, -.5, .7], [1.55, 1.1, .2]]) { q.push().rot(a, b, 0).torus(R, .075, 48, 6); q.set('plain', [0x3a8a9a, 0xd8693a, 0xe8d8b0][R > 2 ? 0 : R > 1.7 ? 1 : 2], { r: .3 }); q.sphere(R, 0, 0, .26, 1, 1, 1, 12); brass(q); q.pop(); } glowM(q, 0xffd890, .42); q.sphere(0, 0, 0, .74, 1, 1, 1, 20); spinY(C, put(C, q, mats.uber2, x, y + 5.4, z), .12); g.lamp(0, 4.6, 0, 0xffc878, 2.6, 14); C.space.cyl(x, y, z, 1.3, 6); jets(C, x, y, z);
  },
  // росток: три больших листа держат каплю света
  solar(C, g, r, kt, x, y, z, S) {
    g.set(S.stone[0], S.stone[1]); g.lathe([[1.3, .2], [1.1, 1.0], [.7, 1.5], [0, 1.6]], 20); for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, H = 4.8 - (i % 2) * 1.0; g.set('plaster', 0xfffaf0); g.push().ry(a); const lf = (u, v) => { const t = u, w = 1.05 * sin(PI * Math.pow(t, .72)) * (1 - .25 * t), k = v * 2 - 1; return [.35 + 2.1 * sin(t * 1.75) * (1 - .42 * t * t), 1.3 + H * t, k * w]; }; g.surf(lf, 14, 6); g.surf(lf, 14, 6, { flip: 1 }); g.pop(); }
    const q = new Geo({}); glowM(q, 0xffd36a, .55); q.lathe([[0, -1.0], [.5, -.72], [.8, -.2], [.72, .3], [.36, .9], [0, 1.7]], 20); q.set('brass', 0xf4c860, { m: 1 }); q.push().rx(.3).torus(1.5, .08, 40, 6).pop(); spinY(C, put(C, q, mats.uber2, x, y + 5.0, z), .25); g.lamp(0, 5, 0, 0xffdf9a, 3, 15); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; K.plant(g, cos(a) * 1.7, .3, sin(a) * 1.7, .8, r, S.flower); } C.space.cyl(x, y, z, 1.6, 6); jets(C, x, y, z);
  },
  // неоновая сакура: кабели вместо ствола, розовый свет вместо цветов
  cyber(C, g, r, kt, x, y, z) {
    g.set('panel', 0x2a303c, { m: .7 }); g.lathe([[1.7, .2], [1.6, 1.1], [1.75, 1.16], [1.75, 1.3], [0, 1.3]], 6, { flat: 1 }); glowM(g, 0x35d6ff, .8); g.push().move(0, 1.0, 0).torus(1.72, .04, 6, 4).pop(); g.push().move(0, .7, 0).torus(3.74, .05, 40, 4).pop();
    const br = [[[0, 1.2, 0], [.5, 2.6, .2], [-.1, 4.0, .1], [.3, 5.4, -.1]]]; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, k = r.range(1.8, 2.9), h = r.range(4.6, 6.0); br.push([[.1, 3.2 + i * .18, 0], [cos(a) * k * .45, h - .8, sin(a) * k * .45], [cos(a) * k, h, sin(a) * k]]); } br.forEach((p, i) => { g.set('panel', 0x1c212b, { m: .5 }); const T = i ? .13 : .34; g.tube(p, t => T * (1.15 - .7 * t), 8, { smooth: 14 }); glowM(g, 0xff5fa8, .6); g.tube(p.map(e => [e[0] + (i ? .10 : .3), e[1] + .03, e[2] + (i ? .06 : .12)]), .025, 4, { smooth: 14 }); });
    for (const p of br) { const e = p[p.length - 1]; for (let i = 0; i < 26; i++) { const a = r() * TAU, k = Math.sqrt(r()) * 1.5, h = r.range(-.5, .8) * (1.2 - k * .5); glowM(g, r.pick([0xff5fa8, 0xff86c0, 0xffb4d8, 0xf0409a]), r.range(.22, .5)); g.push().move(e[0] + cos(a) * k, e[1] + h, e[2] + sin(a) * k).rot(r() * 3, r() * 3, 0).box(0, 0, 0, r.range(.22, .46), .03, r.range(.18, .34), B0).pop(); } } g.lamp(0, 4.6, 0, 0xff6fb0, 4.5, 20); C.space.cyl(x, y, z, 1.7, 6);
  },
  // вечный огонь: чаша в короне из литых плавников
  diesel(C, g, r, kt, x, y, z) {
    g.set('concrete', 0x9a8e80); g.lathe([[2.9, .2], [2.9, .8], [2.3, .8], [2.3, 1.4], [1.7, 1.4], [1.7, 2.0], [0, 2.0]], 8, { flat: 1 }); for (let i = 0; i < 8; i++) { g.push().ry(i / 8 * TAU + PI / 8); g.set('rivet', 0x6a5c50, { m: .8 }); g.push().move(1.75, 3.6, 0).rz(-.20).box(0, 0, 0, .7, i % 2 ? 3.6 : 4.8, .22, { b: .05 }).pop(); glowM(g, 0xff6a24, .5); g.push().move(1.42, 3.5, 0).rz(-.20).box(0, 0, 0, .04, 2.6, .1, B0).pop(); g.pop(); } g.set('copper', 0xd89060, { m: 1 }); g.lathe([[.4, 2.0], [.7, 2.8], [1.35, 3.5], [1.5, 3.62], [1.3, 3.6], [0, 3.1]], 20); glowM(g, 0xff7a28, .9); g.cyl(0, 3.3, 0, 1.15, 1.15, .06, 16); g.lamp(0, 5, 0, 0xff8a3a, 6, 24, { flick: 1 }); C.emit.push({ x, y: y + 3.7, z, t: 'fire', rate: 16, vy: 2.6, s: 1.5 }, { x, y: y + 5.6, z, t: 'smoke', rate: 1.1, vy: 2.2, s: 1.5 }); C.space.cyl(x, y, z, 2.6, 6);
  },
  // дерево проросло через разбитый фонтан: единственный цветущий мазок в мёртвом городе
  ruin(C, g, r, kt, x, y, z, S) {
    g.set('soil', 0xb89468); g.lathe([[3.2, .4], [1.6, .8], [0, .9]], 24); const T = makeTree('cherry', 77); kt.def('axL', [T.lo], 420, { mat: mats.leaf, depth: 1, cap: 4 }); kt.def('axT', [T.tlo || T.trunk], 420, { mat: mats.trunk, cap: 4 }); kt.add('axL', x, y + .6, z, 1.1, 1.05, 1.05, 1.05); kt.add('axT', x, y + .6, z, 1.1, 1.05, 1.05, 1.05); for (let i = 0; i < 16; i++) { const a = r() * TAU, k = r.range(1, 2.9); K.plant(g, cos(a) * k, .5, sin(a) * k, r.range(.5, .9), r, S.flower); } g.set('ashlar', 0xe0ccaa); g.push().move(2.6, .5, 1.6).rot(.3, .5, 1.3).lathe([[.5, 0], [.42, .3], [.36, 2.2], [.5, 2.5]], 14).pop(); C.space.cyl(x, y, z, .7, 5); g.lamp(0, 2.2, 0, 0xffd0b0, 1.6, 9);
  },
  // ледяная звезда: медленно поворачивается и ловит сияние
  ice(C, g, r, kt, x, y, z, S) {
    g.set(S.stone[0], S.stone[1]); g.lathe([[1.4, .2], [1.2, .9], [.7, 1.3], [.5, 2.4], [.9, 2.8], [0, 2.86]], 6, { flat: 1 }); const q = new Geo({}); for (const Y0 of [0, PI / 2]) { q.push().ry(Y0).scale(Y0 ? .82 : 1); for (let i = 0; i < 12; i++) { const L = i % 2 ? 1.5 : 2.7, R = i % 2 ? .2 : .32; q.set('crystal', i % 2 ? 0xc8b8ff : 0x9fdcff, { e: .30, r: .2 }); q.push().rz(i / 12 * TAU).lathe([[0, 0], [R, L * .34], [0, L]], 4, { flat: 1 }); if (!(i % 2)) for (const s of [-1, 1]) q.push().move(0, L * .55, 0).rz(s * .95).lathe([[0, 0], [.13, .35], [0, 1.0]], 4, { flat: 1 }).pop(); q.pop(); } q.pop(); } glowM(q, 0xdff4ff, .5); q.sphere(0, 0, 0, .36, 1, 1, 1, 12); spinY(C, put(C, q, mats.uber2, x, y + 5.3, z), .22); g.lamp(0, 4.6, 0, 0x90d0ff, 4, 18); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.set('crystal', i % 2 ? 0xb8a8ff : 0x8fd8ff, { e: .2, r: .3 }); g.push().move(cos(a) * 2.2, .3, sin(a) * 2.2).rot(sin(a) * .3, 0, -cos(a) * .3).lathe([[.22, 0], [.26, .7], [0, r.range(1.1, 1.9)]], 6, { flat: 1 }).pop(); } C.space.cyl(x, y, z, 1.4, 6);
  },
  // семья светящихся грибов: холодный свет против тёплых шляп города
  shroom(C, g, r, kt, x, y, z) {
    for (const [a, k, H, R] of [[.4, .5, 5.6, 1.9], [2.5, 1.35, 4.0, 1.4], [4.5, 1.5, 3.0, 1.1], [5.6, 2.3, 1.6, .7], [1.5, 2.3, 1.9, .75]]) { const X = cos(a) * k, Z = sin(a) * k; g.set('bark', 0xf0ecd8, { e: .04 }); g.tube([[X * .8, .2, Z * .8], [X + .12, H * .5, Z], [X, H, Z]], t => R * (.24 - .1 * t), 10, { smooth: 14 }); g.push().move(X, H - .1, Z).rot(sin(a) * .1, 0, -cos(a) * .1); g.set('leather', 0x2f9a94, { r: .5 }); g.lathe([[R, -.14], [R * 1.03, .06], [R * .86, R * .36], [R * .5, R * .6], [0, R * .68]], 26); glowM(g, 0x8ff4e0, .5); g.lathe([[R * .16, R * .10], [R * .98, -.12]], 26); for (let i = 0; i < 8; i++) { const t = r() * TAU, q = r.range(.25, .8); g.push().move(cos(t) * R * q, R * (.66 - .62 * q * q), sin(t) * R * q).sphere(0, 0, 0, R * .09, 1, .4, 1, 7).pop(); } g.pop(); } g.lamp(0, 3.6, 0, 0x7fe8d0, 4, 18); C.space.cyl(x, y, z, 1.9, 5);
  }
};
// струи: дуги из чаши внутрь
// струи: к концу рассыпаются на капли
function jets(C, x, y, z) { const q = new Geo({}); q.set('plain', 0xcfe8ee, { r: .1, e: .05 }); const P = t => [mix(3.1, 1.75, t), .5 + 4.8 * t * (1 - t), 0], fr = i => { const v = sin(i * 127.1) * 43758.5; return v - Math.floor(v); }; for (let i = 0; i < 8; i++) { q.push().ry(i / 8 * TAU).tube([0, .15, .3, .45, .6].map(P), t => .021 - .009 * t, 5, { smooth: 10 }); for (let k = 0; k < 13; k++) { const p = P(.58 + k * .034), s = .016 - k * .0004, j = (a, w) => (fr(i * 31 + k * 7 + a) - .5) * w * (.3 + k / 13); q.sphere(p[0] + j(1, .07), p[1] + j(2, .05), j(3, .09), s, 1, 1.7, 1, 5); } q.pop(); } const m = q.mesh(mats.uber2, { cast: false }); C.place(m, x, y, z, 0); }
