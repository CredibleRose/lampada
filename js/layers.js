// layers.js — порядок совпавших поверхностей. Доска на доске, вывеска на стене, плитка на полу лежат ровно в одной плоскости,
// и видеокарта в каждом пикселе «угадывает», что ближе. Находим такие пары при сборке и даём верхней слой: доля расстояния к камере.
import * as THREE from 'three';
let HM = 0, head = new Int32Array(1); const CELL = [2, 8, 32, 128, 512, 4000], TB = .0007, TF = .004; // TB: насколько слой может лежать глубже основы, TF: насколько выше
const SU = [.3333, .6, .2, .2, .1, .45, .45, .06, .88, .06], SV = [.3333, .2, .6, .2, .45, .1, .45, .06, .06, .88];
const hsh = (k, x, y, z) => { let h = Math.imul(k, 1181783497) ^ Math.imul(x, 1376312589) ^ Math.imul(y, 1540483477) ^ Math.imul(z, 50331653); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; return h & HM; };
const NS = 16, DC = Array.from({ length: NS }, (_, i) => Math.cos(i / NS * 2 * Math.PI)), DS = Array.from({ length: NS }, (_, i) => Math.sin(i / NS * 2 * Math.PI)); // стены раскладываем по 16 сторонам света
export const layerStat = { ms: 0, tri: 0, up: 0 };
export function layerGeo(g, amin = .0016) {
  if (!g.index) return 0; const t0 = performance.now(), P = g.attributes.position.array, I = g.index.array, nt = I.length / 3, nv = P.length / 3; if (!nt) return 0;
  // грани, связанные общими вершинами, — одна деталь: слой у неё один на всех
  const up = new Int32Array(nv); for (let i = 0; i < nv; i++) up[i] = i; const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (let i = 0; i < I.length; i += 3) { const a = find(I[i]), b = find(I[i + 1]), c = find(I[i + 2]), m = Math.min(a, b, c); up[a] = up[b] = up[c] = m; }
  const AR = new Float32Array(nv), N = new Float32Array(nt * 4), A = new Float32Array(nt), G = new Int32Array(nt); let n = 0; const id0 = new Int32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z), q = t * 4; if (l < 1e-9) continue; N[q] = x / l; N[q + 1] = y / l; N[q + 2] = z / l; N[q + 3] = (x * ax + y * ay + z * az) / l; A[t] = l / 2; const r = G[t] = find(I[t * 3]); AR[r] += l / 2; if (l > amin) id0[n++] = t;
  }
  const ord = new Float64Array(n); for (let i = 0; i < n; i++) { const t = id0[i]; ord[i] = (40 - Math.round(Math.log2(AR[G[t]]))) * 2 ** 46 + G[t] * 2 ** 22 + t; } ord.sort(); // сперва большие детали, среди равных — раньше построенные
  let hn = 1024; while (hn < n * 2.5) hn *= 2; if (head.length < hn) head = new Int32Array(hn); HM = hn - 1; head.fill(-1, 0, hn); let cap = Math.max(1024, n * 3), nx = new Int32Array(cap), id = new Int32Array(cap), used = 0, any = 0; const lv = new Uint8Array(nv), M22 = 2 ** 22;
  for (let w0 = 0; w0 < n;) {
    const gr = G[ord[w0] % M22]; let w1 = w0, best = 0; while (w1 < n && G[ord[w1] % M22] === gr) w1++;
    for (let w = w0; w < w1; w++) {
      const t = ord[w] % M22, q = t * 4, i0 = I[t * 3] * 3, i1 = I[t * 3 + 1] * 3, i2 = I[t * 3 + 2] * 3, a = N[q], b = N[q + 1], c = N[q + 2], ns = A[t] < .02 ? 1 : A[t] < .2 ? 3 : 10;
      const ax = b > .7 ? 0 : b < -.7 ? 1 : 2 + (Math.round(Math.atan2(c, a) * RK) + NS) % NS, dc = ax > 1 ? DC[ax - 2] : 0, ds = ax > 1 ? DS[ax - 2] : 0;
      for (let s = 0; s < ns; s++) {
        const u = SU[s], v = SV[s], o1 = 1 - u - v, x = P[i0] * o1 + P[i1] * u + P[i2] * v, y = P[i0 + 1] * o1 + P[i1 + 1] * u + P[i2 + 1] * v, z = P[i0 + 2] * o1 + P[i1 + 2] * u + P[i2 + 2] * v, cw = ax < 2 ? y : x * dc + z * ds, cp = ax < 2 ? x : z * dc - x * ds, cq = ax < 2 ? z : y;
        for (let cl = 0; cl < 6; cl++) { if (!(LV[cl] & 1 << ax)) continue; const k = 1 / CELL[cl];
          for (let e = head[hsh(cl * 32 + ax, Math.floor(cw * k * 8), Math.floor(cp * k), Math.floor(cq * k))]; e >= 0; e = nx[e]) {
            const o = id[e], L = lv[G[o]]; if (L < best) continue; const Q = o * 4, na = N[Q], nb = N[Q + 1], nc = N[Q + 2], h = x * na + y * nb + z * nc - N[Q + 3]; if (h > TF || h < -TB || na * a + nb * b + nc * c < .9997) continue;
            const j0 = I[o * 3] * 3, j1 = I[o * 3 + 1] * 3, j2 = I[o * 3 + 2] * 3, X0 = P[j0], Y0 = P[j0 + 1], Z0 = P[j0 + 2], ux = P[j1] - X0, uy = P[j1 + 1] - Y0, uz = P[j1 + 2] - Z0, vx = P[j2] - X0, vy = P[j2 + 1] - Y0, vz = P[j2 + 2] - Z0, px = x - X0, py = y - Y0, pz = z - Z0, m = .5 / A[o];
            const V2 = ((uy * pz - uz * py) * na + (uz * px - ux * pz) * nb + (ux * py - uy * px) * nc) * m; if (V2 < .002 || V2 > .998) continue; const U2 = ((py * vz - pz * vy) * na + (pz * vx - px * vz) * nb + (px * vy - py * vx) * nc) * m; if (U2 > .002 && U2 + V2 < .998) best = L + 1;
          } }
      }
    }
    if (best) { lv[gr] = Math.min(best, 20); any++; }
    // кладём деталь в сетку, клетка по размеру грани; вдоль нормали клетки тоньше
    for (let w = w0; w < w1; w++) {
      const t = ord[w] % M22, q = t * 4, i0 = I[t * 3] * 3, i1 = I[t * 3 + 1] * 3, i2 = I[t * 3 + 2] * 3, b = N[q + 1], S = Math.max(Math.abs(P[i0] - P[i1]), Math.abs(P[i0] - P[i2]), Math.abs(P[i1] - P[i2]), Math.abs(P[i0 + 1] - P[i1 + 1]), Math.abs(P[i0 + 1] - P[i2 + 1]), Math.abs(P[i1 + 1] - P[i2 + 1]), Math.abs(P[i0 + 2] - P[i1 + 2]), Math.abs(P[i0 + 2] - P[i2 + 2]), Math.abs(P[i1 + 2] - P[i2 + 2]));
      let cl = 0; while (cl < 5 && S > CELL[cl]) cl++; const k = 1 / CELL[cl]; let c0, c1; if (Math.abs(b) > .7) c0 = c1 = b > 0 ? 0 : 1; else { const f = Math.atan2(N[q + 2], N[q]) * RK; c0 = 2 + (Math.round(f - .06) + NS) % NS; c1 = 2 + (Math.round(f + .06) + NS) % NS; }
      for (let ax = c0; ; ax = c1) {
        LV[cl] |= 1 << ax; const dc = ax > 1 ? DC[ax - 2] : 0, ds = ax > 1 ? DS[ax - 2] : 0; let w0 = 1e9, w1 = -1e9, p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9;
        for (let j = 0; j < 3; j++) { const i = I[t * 3 + j] * 3, x = P[i], y = P[i + 1], z = P[i + 2], cw = ax < 2 ? y : x * dc + z * ds, cp = ax < 2 ? x : z * dc - x * ds, cq = ax < 2 ? z : y; if (cw < w0) w0 = cw; if (cw > w1) w1 = cw; if (cp < p0) p0 = cp; if (cp > p1) p1 = cp; if (cq < q0) q0 = cq; if (cq > q1) q1 = cq; }
        const W1 = Math.floor((w1 + .005) * k * 8), P1 = Math.floor(p1 * k), Q1 = Math.floor(q1 * k);
        for (let X = Math.floor((w0 - .005) * k * 8); X <= W1; X++) for (let Y = Math.floor(p0 * k); Y <= P1; Y++) for (let Z = Math.floor(q0 * k); Z <= Q1; Z++) {
          if (used === cap) { cap *= 2; const p = new Int32Array(cap), r = new Int32Array(cap); p.set(nx); r.set(id); nx = p; id = r; } const h = hsh(cl * 32 + ax, X, Y, Z); id[used] = t; nx[used] = head[h]; head[h] = used++;
        }
        if (ax === c1) break;
      }
    }
    w0 = w1;
  }
  LV.fill(0); if (any) { const W = new Uint8Array(nv); for (let i = 0; i < nv; i++) W[i] = lv[find(i)]; g.setAttribute('lvl', new THREE.BufferAttribute(W, 1, false)); }
  layerStat.ms += performance.now() - t0; layerStat.tri += nt; layerStat.up += any; return any;
}
const LV = new Uint32Array(6), RK = NS / 2 / Math.PI; // какие оси есть в сетке каждого размера
