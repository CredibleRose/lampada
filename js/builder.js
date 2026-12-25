// builder.js — конструктор геометрии: всё сливается в один меш, материал хранится в вершинах.
// Плюс Space — плоский мир столкновений (палуба, станция, город), и SDF-скульптор для органики.
import { THREE, V3, clamp, mix, smoothstep, TAU, PI, RNG, hash1 } from './core.js';
import { LAYER, GRAIN, signUV } from './textures.js';
import { layerGeo } from './layers.js';

class F32 { constructor(n = 4096) { this.a = new Float32Array(n); this.n = 0; } need(k) { if (this.n + k > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } }
class U8 { constructor(n = 4096) { this.a = new Uint8Array(n); this.n = 0; } need(k) { if (this.n + k > this.a.length) { const b = new Uint8Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } }
class U32 { constructor(n = 4096) { this.a = new Uint32Array(n); this.n = 0; } need(k) { if (this.n + k > this.a.length) { const b = new Uint32Array(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } }
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = V3(), _n = V3(), _s = V3(1, 1, 1), _e = new THREE.Euler();
const byte = x => clamp(Math.round(x * 255), 0, 255);

export class Geo {
  constructor(o = {}) {
    this.P = new F32(); this.N = new F32(); this.UV = new F32(); this.T = new U8(); this.M = new U8(); this.I = new U32(); this.S = null;
    this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.st = []; this.lamps = []; this.tess = o.tess || 0; this.sky = o.sky ?? 1; this.col = o.col || null; this.solid = false;
    this.set('plain', 0xffffff); this.k = 1; this.ofs = 0; this.fit = null;
  }
  // материал: слой, цвет, {m металл, e свечение 0..1, r множитель шероховатости}
  set(layer, hex = 0xffffff, o = {}) { this.ly = typeof layer === 'string' ? LAYER[layer] : layer; _c.set(hex); this.tr = byte(Math.sqrt(_c.r)); this.tg = byte(Math.sqrt(_c.g)); this.tb = byte(Math.sqrt(_c.b)); this.me = byte(o.m ?? 0); this.em = byte(o.e ?? 0); this.ro = o.seed !== undefined ? o.seed & 255 : clamp(Math.round((o.r ?? 1) * 128), 0, 255); this.us = o.s || 1; return this; }
  push() { this.st.push(this.m.clone()); return this; }
  pop() { this.m = this.st.pop(); return this; }
  move(x, y, z) { this.m.multiply(_m.makeTranslation(x, y, z)); return this; }
  rot(x, y, z) { this.m.multiply(_m.makeRotationFromEuler(_e.set(x, y, z))); return this; }
  ry(a) { this.m.multiply(_m.makeRotationY(a)); return this; }
  rx(a) { this.m.multiply(_m.makeRotationX(a)); return this; }
  rz(a) { this.m.multiply(_m.makeRotationZ(a)); return this; }
  scale(x, y = x, z = x) { this.m.multiply(_m.makeScale(x, y, z)); return this; }
  at(x, y, z, ry, fn) { this.push().move(x, y, z); if (ry) this.ry(ry); fn(this); return this.pop(); }
  get vc() { return this.P.n / 3; }
  v(x, y, z, nx, ny, nz, u, w) {
    const e = this.m.elements, P = this.P, N = this.N, UV = this.UV, T = this.T, M = this.M;
    P.need(3); N.need(3); UV.need(2); T.need(4); M.need(4);
    P.a[P.n++] = e[0] * x + e[4] * y + e[8] * z + e[12]; P.a[P.n++] = e[1] * x + e[5] * y + e[9] * z + e[13]; P.a[P.n++] = e[2] * x + e[6] * y + e[10] * z + e[14];
    let a = e[0] * nx + e[4] * ny + e[8] * nz, b = e[1] * nx + e[5] * ny + e[9] * nz, c = e[2] * nx + e[6] * ny + e[10] * nz; const l = Math.hypot(a, b, c) || 1;
    N.a[N.n++] = a / l; N.a[N.n++] = b / l; N.a[N.n++] = c / l; UV.a[UV.n++] = u * this.us; UV.a[UV.n++] = w * this.us;
    T.a[T.n++] = this.tr; T.a[T.n++] = this.tg; T.a[T.n++] = this.tb; T.a[T.n++] = byte(this.sky);
    M.a[M.n++] = this.ly; M.a[M.n++] = this.me; M.a[M.n++] = this.em; M.a[M.n++] = this.ro;
    return P.n / 3 - 1;
  }
  tri(a, b, c) { this.I.need(3); const I = this.I; I.a[I.n++] = a; I.a[I.n++] = b; I.a[I.n++] = c; }
  q4(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // прямоугольная грань: центр, полуоси a и b (a×b = нормаль)
  face(cx, cy, cz, ax, ay, az, bx, by, bz, uo = 0, vo = 0, uvFit = null) {
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz); let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const sw = GRAIN.has(this.ly) && la > lb; const na = this.tess ? Math.min(24, Math.ceil(2 * la / this.tess)) : 1, nb = this.tess ? Math.min(24, Math.ceil(2 * lb / this.tess)) : 1; const base = this.vc;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) { const s = i / na * 2 - 1, t = j / nb * 2 - 1; let u, w; if (uvFit) { u = mix(uvFit[0], uvFit[2], i / na); w = mix(uvFit[1], uvFit[3], j / nb); } else { u = (sw ? t * lb : s * la) + uo; w = (sw ? s * la : t * lb) + vo; } this.v(cx + ax * s + bx * t, cy + ay * s + by * t, cz + az * s + bz * t, nx, ny, nz, u, w); }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const a = base + j * (na + 1) + i; this.q4(a, a + 1, a + na + 2, a + na + 1); }
    return [base, base + na, base + (nb + 1) * (na + 1) - 1, base + nb * (na + 1)];
  }
  // бокс с фаской: сглаженные нормали на рёбрах ловят блики
  box(cx, cy, cz, w, h, d, o = {}) {
    const b = Math.min(o.b ?? .02, w * .24, h * .24, d * .24), x = w / 2, y = h / 2, z = d / 2, X = x - b, Y = y - b, Z = z - b; const uo = hash1(cx * 1.7 + cz * 3.1 + this.ofs) * 7, vo = hash1(cy * 2.3 + cx + this.ofs) * 7; this.ofs += .37;
    if (o.ry) { this.push().move(cx, cy, cz).ry(o.ry); cx = cy = cz = 0; }
    const fc = o.facade; const F = (a, ...r) => (o.skip && o.skip.includes(a)) ? null : this.face(...r, fc ? fc[0] : uo, fc ? fc[1] : vo);
    const px = F('px', cx + x, cy, cz, 0, 0, -Z, 0, Y, 0), nxf = F('nx', cx - x, cy, cz, 0, 0, Z, 0, Y, 0), pz = F('pz', cx, cy, cz + z, X, 0, 0, 0, Y, 0), nz = F('nz', cx, cy, cz - z, -X, 0, 0, 0, Y, 0);
    const oly = this.ly, oro = this.ro; if (fc) { this.ly = LAYER[o.roof || 'concrete']; this.ro = 128; }
    const py = F('py', cx, cy + y, cz, X, 0, 0, 0, 0, -Z), ny = F('ny', cx, cy - y, cz, X, 0, 0, 0, 0, Z); this.ly = oly; this.ro = oro;
    // px: [0](z+,y-) [1](z-,y-) [2](z-,y+) [3](z+,y+)   pz: [0](x-,y-) [1](x+,y-) [2](x+,y+) [3](x-,y+)   nz: [0](x+,y-) [1](x-,y-) [2](x-,y+) [3](x+,y+)   nx: [0](z-,y-) [1](z+,y-) [2](z+,y+) [3](z-,y+)
    // py: [0](x-,z+) [1](x+,z+) [2](x+,z-) [3](x-,z-)   ny: [0](x-,z-) [1](x+,z-) [2](x+,z+) [3](x-,z+)
    if (b > .002 && !fc) {
      if (pz && px) this.q4(pz[1], px[0], px[3], pz[2]); if (px && nz) this.q4(px[1], nz[0], nz[3], px[2]); if (nz && nxf) this.q4(nz[1], nxf[0], nxf[3], nz[2]); if (nxf && pz) this.q4(nxf[1], pz[0], pz[3], nxf[2]);
      if (py) { if (pz) this.q4(pz[3], pz[2], py[1], py[0]); if (px) this.q4(px[3], px[2], py[2], py[1]); if (nz) this.q4(nz[3], nz[2], py[3], py[2]); if (nxf) this.q4(nxf[3], nxf[2], py[0], py[3]); if (pz && px) this.tri(pz[2], px[3], py[1]); if (px && nz) this.tri(px[2], nz[3], py[2]); if (nz && nxf) this.tri(nz[2], nxf[3], py[3]); if (nxf && pz) this.tri(nxf[2], pz[3], py[0]); }
      if (ny) { if (pz) this.q4(ny[3], ny[2], pz[1], pz[0]); if (px) this.q4(ny[2], ny[1], px[1], px[0]); if (nz) this.q4(ny[1], ny[0], nz[1], nz[0]); if (nxf) this.q4(ny[0], ny[3], nxf[1], nxf[0]); if (pz && px) this.tri(px[0], pz[1], ny[2]); if (px && nz) this.tri(nz[0], px[1], ny[1]); if (nz && nxf) this.tri(nxf[0], nz[1], ny[0]); if (nxf && pz) this.tri(pz[0], nxf[1], ny[3]); }
    }
    if ((this.solid || o.solid) && o.solid !== false && this.col) this.collide(cx, cy, cz, w, h, d);
    if (o.ry) this.pop();
    return this;
  }
  // бокс, стоящий на основании
  bx(x, y0, z, w, h, d, o) { return this.box(x, y0 + h / 2, z, w, h, d, o); }
  // столкновение текущего бокса с учётом матрицы (сдвиг + поворот вокруг Y)
  collide(cx, cy, cz, w, h, d, extra) { if (!this.col) return; _v.set(cx, cy, cz).applyMatrix4(this.m); const e = this.m.elements; const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]), sz = Math.hypot(e[8], e[9], e[10]); return this.col.box(_v.x, _v.y, _v.z, w * sx, h * sy, d * sz, Math.atan2(-e[2], e[0]), extra); }
  ramp(x, z, w, d, y0, y1, ry = 0) { if (!this.col) return; _v.set(x, 0, z).applyMatrix4(this.m); const e = this.m.elements; this.col.ramp(_v.x, _v.y, _v.z, w, d, y0, y1, Math.atan2(-e[2], e[0]) + ry); }
  cyl(x, y, z, r0, r1, h, seg = 12, o = {}) {
    const base = this.vc, sl = (r0 - r1) / h, hs = this.tess ? Math.max(1, Math.ceil(h / this.tess)) : 1, ca = o.arc || TAU, per = Math.max(r0, r1) * ca;
    for (let j = 0; j <= hs; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * ca + (o.a0 || 0), c = Math.cos(a), s = Math.sin(a), t = j / hs, r = mix(r0, r1, t); this.v(x + c * r, y + t * h, z + s * r, c, sl, s, GRAIN.has(this.ly) || o.facade ? i / seg * per : i / seg * per, t * h); }
    for (let j = 0; j < hs; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; this.q4(a, b, b + 1, a + 1); }
    const oly = this.ly; if (o.facade) { this.ly = LAYER[o.roof || 'concrete']; }
    if (!o.open) for (const [r, yy, n] of [[r1, y + h, 1], [r0, y, -1]]) { if (r < .001 || (n < 0 && o.nobot)) continue; const c = this.v(x, yy, z, 0, n, 0, 0, 0), b2 = this.vc; for (let i = 0; i <= seg; i++) { const a = i / seg * ca + (o.a0 || 0); this.v(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, 0, n, 0, Math.cos(a) * r, Math.sin(a) * r); } for (let i = 0; i < seg; i++) n > 0 ? this.tri(c, b2 + i + 1, b2 + i) : this.tri(c, b2 + i, b2 + i + 1); }
    this.ly = oly;
    if ((this.solid || o.solid) && o.solid !== false && this.col) { _v.set(x, y, z).applyMatrix4(this.m); this.col.cyl(_v.x, _v.y, _v.z, Math.max(r0, r1), h); }
    return this;
  }
  // тело вращения по профилю [[r,y],…] с автоматическими складками
  lathe(prof, seg = 20, o = {}) {
    const ca = o.arc || TAU, a0 = o.a0 || 0; let vv = 0;
    for (let k = 0; k < prof.length - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]; const dl = Math.hypot(r1 - r0, y1 - y0) || 1e-6; const n = i => { const [a, b] = prof[i], [c, d] = prof[i + 1]; const l = Math.hypot(c - a, d - b) || 1e-6; return [(d - b) / l, -(c - a) / l]; };
      const nc = n(k), np = k > 0 ? n(k - 1) : nc, nn = k < prof.length - 2 ? n(k + 1) : nc; const sm = (a, b) => a[0] * b[0] + a[1] * b[1] > .55 && !o.flat ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null; const N0 = sm(np, nc) || nc, N1 = sm(nn, nc) || nc; const base = this.vc, rm = Math.max(r0, r1) * ca;
      for (let i = 0; i <= seg; i++) { const a = i / seg * ca + a0, c = Math.cos(a), s = Math.sin(a); const u = i / seg * Math.max(rm, .2); this.v(c * r0, y0, s * r0, c * N0[0], N0[1], s * N0[0], u, vv); this.v(c * r1, y1, s * r1, c * N1[0], N1[1], s * N1[0], u, vv + dl); }
      for (let i = 0; i < seg; i++) { const a = base + i * 2; if (r0 > 1e-4) this.tri(a, a + 1, a + 2); if (r1 > 1e-4) this.tri(a + 1, a + 3, a + 2); } vv += dl;
    }
    return this;
  }
  sphere(x, y, z, r, sx = 1, sy = 1, sz = 1, seg = 14) {
    const base = this.vc, h = Math.max(4, seg >> 1);
    for (let j = 0; j <= h; j++) for (let i = 0; i <= seg; i++) { const p = j / h * PI, a = i / seg * TAU, nx = Math.sin(p) * Math.cos(a), ny = Math.cos(p), nz = Math.sin(p) * Math.sin(a); this.v(x + nx * r * sx, y + ny * r * sy, z + nz * r * sz, nx / sx, ny / sy, nz / sz, i / seg * TAU * r, j / h * PI * r); }
    for (let j = 0; j < h; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; if (j > 0) this.tri(a, a + 1, b); if (j < h - 1) this.tri(a + 1, b + 1, b); }
    return this;
  }
  torus(R, r, seg = 24, rs = 8, arc = TAU) { // в плоскости XZ
    const base = this.vc;
    for (let i = 0; i <= seg; i++) for (let j = 0; j <= rs; j++) { const a = i / seg * arc, b = j / rs * TAU, c = Math.cos(a), s = Math.sin(a), k = R + r * Math.cos(b); this.v(c * k, r * Math.sin(b), s * k, c * Math.cos(b), Math.sin(b), s * Math.cos(b), j / rs * TAU * r, a * R); }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) { const a = base + i * (rs + 1) + j, b = a + rs + 1; this.q4(a, a + 1, b + 1, b); }
    return this;
  }
  // труба/канат/ветка вдоль точек; r — число или функция t→радиус
  tube(pts, r = .05, seg = 8, o = {}) {
    if (o.smooth) { const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...(p.isVector3 ? [p.x, p.y, p.z] : p))), !!o.closed); pts = c.getPoints(o.smooth); } else pts = pts.map(p => p.isVector3 ? p : V3(...p));
    const n = pts.length, base = this.vc, t = V3(), up = V3(), bi = V3(); let L = 0;
    t.subVectors(pts[1], pts[0]).normalize(); up.set(0, 1, 0); if (Math.abs(t.y) > .9) up.set(1, 0, 0); bi.crossVectors(t, up).normalize(); up.crossVectors(bi, t).normalize();
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; t.subVectors(b, a); if (t.lengthSq() < 1e-12) t.set(0, 1, 0); t.normalize(); up.addScaledVector(t, -up.dot(t)); if (up.lengthSq() < 1e-8) up.set(t.z, t.x, t.y).addScaledVector(t, -up.dot(t)); up.normalize(); bi.crossVectors(t, up); if (i) L += pts[i].distanceTo(pts[i - 1]);
      const R = typeof r === 'function' ? r(i / (n - 1)) : r, p = pts[i];
      for (let j = 0; j <= seg; j++) { const k = j / seg * TAU, c = Math.cos(k), s = Math.sin(k), nx = up.x * c + bi.x * s, ny = up.y * c + bi.y * s, nz = up.z * c + bi.z * s; this.v(p.x + nx * R, p.y + ny * R, p.z + nz * R, nx, ny, nz, j / seg * TAU * Math.max(R, .03), L); }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + seg + 1; this.q4(a, a + 1, b + 1, b); }
    if (!o.open && !o.closed) for (const [k, sg] of [[0, 1], [n - 1, -1]]) { const p = pts[k]; t.subVectors(pts[Math.min(n - 1, k + 1)], pts[Math.max(0, k - 1)]).normalize().multiplyScalar(-sg); const c = this.v(p.x, p.y, p.z, t.x, t.y, t.z, 0, 0); for (let j = 0; j < seg; j++) { const a = base + k * (seg + 1) + j; sg > 0 ? this.tri(c, a + 1, a) : this.tri(c, a, a + 1); } }
    return this;
  }
  // выдавливание плоского контура [[x,y],…] вдоль z на толщину d
  extrude(pts, d, o = {}) {
    const c = pts.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.area(c) < 0) c.reverse(); const holes = (o.holes || []).map(h => { const r = h.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.area(r) > 0) r.reverse(); return r; });
    const tris = THREE.ShapeUtils.triangulateShape(c, holes), all = c.concat(...holes); const z = d / 2;
    const a = this.vc; for (const p of all) this.v(p.x, p.y, z, 0, 0, 1, p.x, p.y); for (const t of tris) this.tri(a + t[0], a + t[1], a + t[2]);
    const b = this.vc; for (const p of all) this.v(p.x, p.y, -z, 0, 0, -1, -p.x, p.y); for (const t of tris) this.tri(b + t[0], b + t[2], b + t[1]);
    for (const ring of [c, ...holes]) { let L = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1e-6; const nx = dy / l, ny = -dx / l; const k = this.vc; this.v(p.x, p.y, z, nx, ny, 0, L, 0); this.v(p.x, p.y, -z, nx, ny, 0, L, d); this.v(q.x, q.y, -z, nx, ny, 0, L + l, d); this.v(q.x, q.y, z, nx, ny, 0, L + l, 0); this.q4(k, k + 1, k + 2, k + 3); L += l; } }
    return this;
  }
  gear(R, teeth, d, o = {}) { // шестерня в плоскости XY
    const p = [], th = o.th || R * .12, hole = o.hole ?? R * .2; for (let i = 0; i < teeth; i++) { const a = i / teeth * TAU, s = TAU / teeth; for (const [k, r] of [[0, R - th], [.22, R - th], [.32, R], [.68, R], [.78, R - th]]) p.push([Math.cos(a + s * k) * r, Math.sin(a + s * k) * r]); }
    const H = []; const circ = (cx, cy, r, n) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]); if (hole) H.push(circ(0, 0, hole, 16)); const sp = o.spokes ?? 6; if (sp) { const r0 = hole + R * .12, r1 = R - th - R * .13; for (let i = 0; i < sp; i++) { const a = i / sp * TAU, w = TAU / sp * .33, q = []; for (let k = 0; k <= 6; k++) q.push([Math.cos(a - w + k / 6 * 2 * w) * r1, Math.sin(a - w + k / 6 * 2 * w) * r1]); for (let k = 6; k >= 0; k--) q.push([Math.cos(a + (-w + k / 6 * 2 * w) * .6) * r0, Math.sin(a + (-w + k / 6 * 2 * w) * .6) * r0]); H.push(q); } }
    return this.extrude(p, d, { holes: H });
  }
  // параметрическая поверхность f(u,v)→[x,y,z]
  surf(f, nu, nv, o = {}) {
    const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv)); const base = this.vc, W = nu + 1, us = o.u || 1, vs = o.v || 1; const a = V3(), b = V3();
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = j * W + i, p = P[k], l = P[j * W + Math.max(0, i - 1)], r = P[j * W + Math.min(nu, i + 1)], d = P[Math.max(0, j - 1) * W + i], t = P[Math.min(nv, j + 1) * W + i]; a.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]); b.set(t[0] - d[0], t[1] - d[1], t[2] - d[2]); a.cross(b); if (a.lengthSq() < 1e-12) a.set(0, 1, 0); a.normalize(); if (o.flip) a.negate(); this.v(p[0], p[1], p[2], a.x, a.y, a.z, i / nu * us, j / nv * vs); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * W + i; o.flip ? this.q4(k, k + W, k + W + 1, k + 1) : this.q4(k, k + 1, k + W + 1, k + W); }
    return this;
  }
  sign(text, x, y, z, w, h, hex, o = {}) { // светящаяся вывеска, смотрит в +z
    const s = [this.ly, this.tr, this.tg, this.tb, this.me, this.em, this.ro, this.us, this.tess]; this.push().move(x, y, z); if (o.ry) this.ry(o.ry); if (o.rz) this.rz(o.rz); this.tess = 0;
    if (o.board !== null) { this.set(o.board || 'panel', o.bc || 0x222226, { m: .6 }); this.box(0, 0, -.06, w + .16, h + .14, .1, { solid: false }); }
    this.set(50, hex, { e: o.e ?? .42, r: o.flick ? 1.7 + hash1(x + y) * .25 : 1 }); this.face(0, 0, .01, w / 2, 0, 0, 0, h / 2, 0, 0, 0, signUV(text)); if (o.two) { this.face(0, 0, -.13, -w / 2, 0, 0, 0, h / 2, 0, 0, 0, signUV(text)); }
    this.pop();[this.ly, this.tr, this.tg, this.tb, this.me, this.em, this.ro, this.us, this.tess] = s; return this;
  }
  lamp(x, y, z, hex, i = 1, range = 9, o) { _v.set(x, y, z).applyMatrix4(this.m); const c = new THREE.Color(hex); if (this.warm && c.r > c.b * 1.6 && c.g > c.r * .16) { const l = Math.max(c.r, c.g, c.b); c.lerp(_c.setRGB(l, l * .80, l * .58), this.warm); } this.lamps.push({ x: _v.x, y: _v.y, z: _v.z, c, i, r: range, ...o }); return this; }
  // лестница: ступени + наклонная поверхность для ходьбы (вдоль −z вверх)
  stairs(x, y0, z, w, h, d, n, o = {}) { const s = this.solid; this.solid = false; for (let i = 0; i < n; i++) { const t = (i + 1) / n; this.box(x, y0 + h * t - .05, z - d * (i + .5) / n, w, .1, d / n + .05); if (o.riser) this.box(x, y0 + h * t - h / n / 2 - .05, z - d * i / n - .02, w, h / n, .04); } this.solid = s; if (this.col) this.ramp(x, z - d / 2, w, d, y0, y0 + h); return this; }
  // печём свет ламп в вершины (дёшево и красиво: сотни фонарей без динамики)
  preBake() { this.G = this.bake(); return this; }
  bake() {
    const n = this.vc, G = new Uint8Array(n * 4); if (this.lamps.length) {
      const cs = 10, H = new Map(); for (const l of this.lamps) { const R = Math.ceil(l.r / cs); const a = Math.floor(l.x / cs), b = Math.floor(l.y / cs), c = Math.floor(l.z / cs); for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) { const key = (a + i) * 73856093 ^ (b + j) * 19349663 ^ (c + k) * 83492791; let q = H.get(key); if (!q) H.set(key, q = []); q.push(l); } }
      const P = this.P.a, N = this.N.a;
      for (let i = 0; i < n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]; const q = H.get(Math.floor(x / cs) * 73856093 ^ Math.floor(y / cs) * 19349663 ^ Math.floor(z / cs) * 83492791); if (!q) continue; let r = 0, g = 0, b = 0;
        for (const l of q) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) || 1e-3, w = 1 - d2 / (l.r * l.r); const nl = (nx * dx + ny * dy + nz * dz) / d; const a = 2 * l.i * (l.bk ?? 1) * w * w / (1 + d2 * .22) * Math.max(0, nl * .72 + .28); r += l.c.r * a; g += l.c.g * a; b += l.c.b * a; }
        const m = Math.max(r, g, b); if (m > 1e-4) { const s = Math.min(1, Math.sqrt(m / 12)); const q2 = 1 / Math.max(s * s * 12, 1e-6); G[i * 4] = byte(Math.min(1, r * q2)); G[i * 4 + 1] = byte(Math.min(1, g * q2)); G[i * 4 + 2] = byte(Math.min(1, b * q2)); G[i * 4 + 3] = Math.max(1, Math.ceil(s * 255)); }
      }
    } return G;
  }
  // «натянуть» плоский город на сферу
  warp(R, R0) { const P = this.P.a, N = this.N.a, n = this.vc; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], l = Math.hypot(x, R, z), k = (R0 + y) / l; P[i * 3] = x * k; P[i * 3 + 1] = R * k - R0; P[i * 3 + 2] = z * k; const a = N[i * 3], b = N[i * 3 + 1], c = N[i * 3 + 2], u = x / R, w = z / R, p = a + b * u, q = b - a * u - c * w, r = c + b * w, m = Math.hypot(p, q, r) || 1; N[i * 3] = p / m; N[i * 3 + 1] = q / m; N[i * 3 + 2] = r / m; } return this; }
  finish() {
    const g = new THREE.BufferGeometry(), n = this.vc; if (!n) return g; const N8 = new Int8Array(n * 4); for (let i = 0; i < n; i++) { N8[i * 4] = Math.round(this.N.a[i * 3] * 127); N8[i * 4 + 1] = Math.round(this.N.a[i * 3 + 1] * 127); N8[i * 4 + 2] = Math.round(this.N.a[i * 3 + 2] * 127); if (!N8[i * 4] && !N8[i * 4 + 1] && !N8[i * 4 + 2]) N8[i * 4 + 1] = 127; } // нулевая нормаль на части видеокарт даёт чёрное пятно
    g.setAttribute('position', new THREE.BufferAttribute(this.P.a.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N8, 4, true)); g.setAttribute('muv', new THREE.BufferAttribute(this.UV.a.slice(0, n * 2), 2)); g.setAttribute('tint', new THREE.BufferAttribute(this.T.a.slice(0, n * 4), 4, true)); g.setAttribute('mat', new THREE.BufferAttribute(this.M.a.slice(0, n * 4), 4, false)); g.setAttribute('glow', new THREE.BufferAttribute(this.G || this.bake(), 4, true)); if (this.S) g.setAttribute('sinfo', new THREE.BufferAttribute(this.S.a.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.I.a.subarray(0, this.I.n)) : this.I.a.slice(0, this.I.n), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); this.P = this.N = this.UV = this.T = this.M = this.I = null; if (!this.S) layerGeo(g, this.lmin); return g;
  }
  mesh(mat, o = {}) { const m = new THREE.Mesh(this.finish(), mat); m.castShadow = o.cast ?? true; m.receiveShadow = true; m.frustumCulled = o.cull ?? true; return m; }
}

// большие слитые модели режем на куски по клеткам: в кадр и в тени идут только видимые
export function splitMesh(m, cell = 13, ch = 9, min = 9000) {
  const g = m.geometry, I = g.index && g.index.array; if (!I || I.length < min * 3) return [m]; const P = g.attributes.position.array, B = new Map();
  for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; const k = Math.floor((P[a] + P[b] + P[c]) / 3 / cell) * 73856093 ^ Math.floor((P[a + 1] + P[b + 1] + P[c + 1]) / 3 / ch) * 19349663 ^ Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / cell) * 83492791; let q = B.get(k); if (!q) B.set(k, q = []); q.push(I[i], I[i + 1], I[i + 2]); }
  const L = [], rest = []; for (const q of B.values()) if (q.length < 900) for (const v of q) rest.push(v); else L.push(q); if (rest.length) L.push(rest); const T = I.constructor, out = [];
  L.forEach((q, n) => { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(new THREE.BufferAttribute(new T(q), 1)); const bx = new THREE.Box3(), v = V3(); for (const i of q) bx.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); h.boundingBox = bx; h.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); if (n === 0) { m.geometry = h; out.push(m); return; } const c = new THREE.Mesh(h, m.material); c.castShadow = m.castShadow; c.receiveShadow = m.receiveShadow; c.layers.mask = m.layers.mask; c.renderOrder = m.renderOrder; c.customDepthMaterial = m.customDepthMaterial; c.matrixAutoUpdate = false; m.add(c); out.push(c); });
  return out;
}

// прячем куски, до которых от камеры дальше lim (сдвиг группы дан относительно камеры)
const _cq = new THREE.Quaternion(), _cv = V3();
export function cullChunks(group, L, lim) { if (!L) return; _cv.copy(group.position).negate().applyQuaternion(_cq.copy(group.quaternion).invert()); for (const c of L) { const b = c.geometry.boundingSphere, on = b.center.distanceTo(_cv) - b.radius < lim; if (on !== (c.layers.mask !== 0)) c.layers.mask = on ? 1 : 0; } }

// ---------- мир столкновений в плоских координатах ----------
const CS = 6; const key = (a, b) => (a + 5000) * 10007 + (b + 5000);
export class Space {
  constructor(name = '') { this.name = name; this.h = new Map(); this.all = []; this.ground = null; this.zones = []; this.acts = []; this.lamps = []; this.bound = null; this._id = 0; }
  put(o, r) { this.all.push(o); o.id = ++this._id; o.on = true; const a = Math.floor((o.x - r) / CS), b = Math.floor((o.x + r) / CS), c = Math.floor((o.z - r) / CS), d = Math.floor((o.z + r) / CS); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = key(i, j); let q = this.h.get(k); if (!q) this.h.set(k, q = []); q.push(o); } return o; }
  box(x, y, z, w, h, d, ry = 0, extra) { return this.put({ t: 0, x, y0: y - h / 2, y1: y + h / 2, z, hw: w / 2, hd: d / 2, c: Math.cos(ry), s: Math.sin(ry), ...extra }, Math.hypot(w, d) / 2 + .6); }
  drop(o) { o.on = false; this.all = this.all.filter(q => q !== o); for (const q of this.h.values()) { const i = q.indexOf(o); if (i >= 0) q.splice(i, 1); } }
  cyl(x, y, z, r, h, extra) { return this.put({ t: 1, x, y0: y, y1: y + h, z, r, ...extra }, r + .6); }
  ramp(x, y, z, w, d, y0, y1, ry = 0) { return this.put({ t: 2, x, z, hw: w / 2, hd: d / 2, y0: y + y0, y1: y + y1, c: Math.cos(ry), s: Math.sin(ry) }, Math.hypot(w, d) / 2 + .6); }
  near(x, z) { return this.h.get(key(Math.floor(x / CS), Math.floor(z / CS))) || none; }
  zone(name, x0, y0, z0, x1, y1, z1, o = {}) { this.zones.push({ name, x0, y0, z0, x1, y1, z1, ...o }); }
  zoneAt(p) { for (const z of this.zones) if (p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1 && p.z > z.z0 && p.z < z.z1) return z; return null; }
  act(x, y, z, label, fn, o = {}) { const a = { x, y, z, label, fn, r: o.r || 2.1, ...o }; this.acts.push(a); return a; }
  // высота опоры под точкой (не выше y+step)
  floor(x, y, z, step = .55, r = .18) {
    let best = this.ground ? this.ground(x, z, y) : -1e9; const q = this.near(x, z);
    for (let i = 0; i < q.length; i++) { const o = q[i]; if (!o.on || o.ghost) continue; const dx = x - o.x, dz = z - o.z; let top;
      if (o.t === 1) { if (dx * dx + dz * dz > (o.r + r) * (o.r + r)) continue; top = o.y1; } else { const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c; if (Math.abs(lx) > o.hw + r || Math.abs(lz) > o.hd + r) continue; top = o.t === 2 ? o.y0 + (o.y1 - o.y0) * clamp(.5 - lz / (2 * o.hd), 0, 1) : o.y1; }
      if (top <= y + step && top > best) best = top; }
    return best;
  }
  // выталкивание цилиндра (r,h) из препятствий; меняет p, возвращает true при касании
  push(p, r, h, step = .5) {
    let hit = false; const q = this.near(p.x, p.z);
    for (let it = 0; it < 2; it++) for (let i = 0; i < q.length; i++) { const o = q[i]; if (!o.on || o.t === 2 || o.ghost) continue; if (p.y + h < o.y0 || p.y + step > o.y1) continue; const dx = p.x - o.x, dz = p.z - o.z;
      if (o.t === 1) { const d2 = dx * dx + dz * dz, R = o.r + r; if (d2 < R * R && d2 > 1e-9) { const d = Math.sqrt(d2), k = (R - d) / d; p.x += dx * k; p.z += dz * k; hit = true; } continue; }
      const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, cx = clamp(lx, -o.hw, o.hw), cz = clamp(lz, -o.hd, o.hd); let ex = lx - cx, ez = lz - cz; const d2 = ex * ex + ez * ez; if (d2 > r * r) continue; let mx, mz;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; mx = ex * k; mz = ez * k; } else { const px = o.hw - Math.abs(lx), pz = o.hd - Math.abs(lz); if (px < pz) { mx = (lx < 0 ? -1 : 1) * (px + r); mz = 0; } else { mx = 0; mz = (lz < 0 ? -1 : 1) * (pz + r); } }
      p.x += mx * o.c + mz * o.s; p.z += -mx * o.s + mz * o.c; hit = true; }
    if (this.bound && this.bound(p, r)) hit = true; return hit;
  }
  // луч: возвращает {t, n, o} или null
  ray(o, d, L) {
    let bt = L, bo = null, bnx = 0, bny = 0, bnz = 0; let cx = Math.floor(o.x / CS), cz = Math.floor(o.z / CS); const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1; const tdx = Math.abs(d.x) > 1e-9 ? CS / Math.abs(d.x) : 1e9, tdz = Math.abs(d.z) > 1e-9 ? CS / Math.abs(d.z) : 1e9; let tx = Math.abs(d.x) > 1e-9 ? ((cx + (sx > 0 ? 1 : 0)) * CS - o.x) / d.x : 1e9, tz = Math.abs(d.z) > 1e-9 ? ((cz + (sz > 0 ? 1 : 0)) * CS - o.z) / d.z : 1e9; let t = 0;
    for (let g = 0; g < 200 && t < bt; g++) {
      const q = this.h.get(key(cx, cz)); if (q) for (let i = 0; i < q.length; i++) { const b = q[i]; if (!b.on || b.t === 2 || b.pass) continue; const ox = o.x - b.x, oz = o.z - b.z;
        if (b.t === 1) { const A = d.x * d.x + d.z * d.z, B = ox * d.x + oz * d.z, C = ox * ox + oz * oz - b.r * b.r, D = B * B - A * C; if (D < 0 || A < 1e-9) continue; const h = (-B - Math.sqrt(D)) / A; if (h > 0 && h < bt) { const y = o.y + d.y * h; if (y > b.y0 && y < b.y1) { bt = h; bo = b; bnx = (ox + d.x * h) / b.r; bny = 0; bnz = (oz + d.z * h) / b.r; } } continue; }
        const lx = ox * b.c - oz * b.s, lz = ox * b.s + oz * b.c, dx = d.x * b.c - d.z * b.s, dz = d.x * b.s + d.z * b.c; let t0 = -1e9, t1 = 1e9, ax = 0; const S = (p, v, lo, hi, a) => { if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) t1 = -1; return; } let u = (lo - p) / v, w = (hi - p) / v; if (u > w) { const k = u; u = w; w = k; } if (u > t0) { t0 = u; ax = a; } if (w < t1) t1 = w; }; S(lx, dx, -b.hw, b.hw, 0); S(o.y, d.y, b.y0, b.y1, 1); S(lz, dz, -b.hd, b.hd, 2);
        if (t0 < t1 && t0 > 0 && t0 < bt) { bt = t0; bo = b; const nx = ax === 0 ? (dx > 0 ? -1 : 1) : 0, nz = ax === 2 ? (dz > 0 ? -1 : 1) : 0; bnx = nx * b.c + nz * b.s; bnz = -nx * b.s + nz * b.c; bny = ax === 1 ? (d.y > 0 ? -1 : 1) : 0; } }
      if (tx < tz) { t = tx; tx += tdx; cx += sx; } else { t = tz; tz += tdz; cz += sz; }
    }
    if (this.ground) { const st = Math.max(1, L / 40); let py = o.y; for (let k = st; k < bt; k += st) { const y = o.y + d.y * k, gy = this.ground(o.x + d.x * k, o.z + d.z * k, y); if (y < gy) { let a = k - st, b = k; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; (o.y + d.y * m < this.ground(o.x + d.x * m, o.z + d.z * m, y)) ? b = m : a = m; } bt = b; bo = 'ground'; bnx = 0; bny = 1; bnz = 0; break; } py = y; } }
    return bo ? { t: bt, o: bo, nx: bnx, ny: bny, nz: bnz } : null;
  }
}
const none = [];

// ---------- SDF-скульптор: примитивы → гладкая сетка (surface nets) со скелетными весами ----------
// prim: {a:[x,y,z], b:[x,y,z]?, r, r2?, s?:[sx,sy,sz], k сглаживание, bone, c цвет, l слой, m металл, e свечение, cut?, box?:[hx,hy,hz], q?:[rx,ry,rz], ro}
export function sculpt(prims, cell = .02, o = {}) {
  const pr = prims.map(p => { const a = V3(...p.a), b = p.b ? V3(...p.b) : null; const c = _c.set(p.c ?? 0xffffff); const R = Math.max(p.r || 0, p.r2 || 0) + (p.box ? Math.hypot(...p.box) : 0); const s = p.s || null; const rm = s ? Math.max(...s) : 1; let qi = null; if (p.q) qi = new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.q)).invert(); const cc = b ? a.clone().add(b).multiplyScalar(.5) : a.clone(); const cr = (b ? a.distanceTo(b) / 2 : 0) + R * rm; return { ...p, a, b, s, qi, cc, cr, k: p.k ?? .03, cr3: [c.r, c.g, c.b], ly: LAYER[p.l || 'leather'], bone: p.bone ?? 0 }; });
  const lo = V3(1e9, 1e9, 1e9), hi = V3(-1e9, -1e9, -1e9); for (const p of pr) if (!p.cut) { lo.min(_v.copy(p.cc).subScalar(p.cr + p.k)); hi.max(_v.copy(p.cc).addScalar(p.cr + p.k)); } lo.subScalar(cell * 2); hi.addScalar(cell * 2);
  const nx = Math.ceil((hi.x - lo.x) / cell) + 1, ny = Math.ceil((hi.y - lo.y) / cell) + 1, nz = Math.ceil((hi.z - lo.z) / cell) + 1, F = new Float32Array(nx * ny * nz).fill(1); const p0 = V3();
  const prim = (p, x, y, z) => {
    let dx = x - p.a.x, dy = y - p.a.y, dz = z - p.a.z;
    if (p.b) { const bx = p.b.x - p.a.x, by = p.b.y - p.a.y, bz = p.b.z - p.a.z, h = clamp((dx * bx + dy * by + dz * bz) / (bx * bx + by * by + bz * bz), 0, 1); dx -= bx * h; dy -= by * h; dz -= bz * h; if (p.s) { dx /= p.s[0]; dy /= p.s[1]; dz /= p.s[2]; } return (Math.sqrt(dx * dx + dy * dy + dz * dz) - mix(p.r, p.r2 ?? p.r, h)) * (p.s ? Math.min(...p.s) : 1); }
    if (p.qi) { p0.set(dx, dy, dz).applyQuaternion(p.qi); dx = p0.x; dy = p0.y; dz = p0.z; }
    if (p.box) { const r = p.r || 0, ax = Math.abs(dx) - p.box[0] + r, ay = Math.abs(dy) - p.box[1] + r, az = Math.abs(dz) - p.box[2] + r; return Math.min(Math.max(ax, ay, az), 0) + Math.hypot(Math.max(ax, 0), Math.max(ay, 0), Math.max(az, 0)) - r; }
    if (p.tor) { const q = Math.hypot(dx, dz) - p.tor; return Math.hypot(q, dy) - p.r; }
    if (p.s) { const kx = dx / p.s[0], ky = dy / p.s[1], kz = dz / p.s[2], k0 = Math.sqrt(kx * kx + ky * ky + kz * kz), gx = kx / p.s[0], gy = ky / p.s[1], gz = kz / p.s[2], k1 = Math.sqrt(gx * gx + gy * gy + gz * gz); return k1 < 1e-6 ? -p.r * Math.min(...p.s) : k0 * (k0 - p.r) / k1; }
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - p.r;
  };
  const sdf = (L, x, y, z) => { let d = 1; for (let i = 0; i < L.length; i++) { const p = L[i], e = prim(p, x, y, z), k = p.k; if (p.cut) { const h = clamp(.5 - .5 * (e + d) / k, 0, 1); d = mix(d, -e, h) + k * h * (1 - h); } else { const h = clamp(.5 + .5 * (d - e) / k, 0, 1); d = mix(d, e, h) - k * h * (1 - h); } } return d; };
  const B = 8; const lists = new Map();
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const cx = lo.x + (bi + B / 2) * cell, cy = lo.y + (bj + B / 2) * cell, cz = lo.z + (bk + B / 2) * cell, R = B * cell * .9; const L = pr.filter(p => p.cc.distanceTo(_v.set(cx, cy, cz)) < p.cr + R + p.k * 1.5); if (!L.length) continue; if (Math.abs(sdf(L, cx, cy, cz)) > R * 1.6 + .06) { const s = sdf(L, cx, cy, cz) < 0 ? -1 : 1; if (s < 0) for (let k = bk; k < Math.min(bk + B, nz); k++) for (let j = bj; j < Math.min(bj + B, ny); j++) for (let i = bi; i < Math.min(bi + B, nx); i++) F[(k * ny + j) * nx + i] = -1; continue; }
    lists.set((Math.floor(bk / B) * 512 + Math.floor(bj / B)) * 512 + Math.floor(bi / B), L);
    for (let k = bk; k < Math.min(bk + B, nz); k++) for (let j = bj; j < Math.min(bj + B, ny); j++) for (let i = bi; i < Math.min(bi + B, nx); i++) F[(k * ny + j) * nx + i] = sdf(L, lo.x + i * cell, lo.y + j * cell, lo.z + k * cell);
  }
  const idx = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], C = [], M = [], SI = [], SW = [], UV = [], I = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o0 = (k * ny + j) * nx + i; let mask = 0, c = 0, sx = 0, sy = 0, sz = 0; const f = [F[o0], F[o0 + 1], F[o0 + nx], F[o0 + nx + 1], F[o0 + nx * ny], F[o0 + nx * ny + 1], F[o0 + nx * ny + nx], F[o0 + nx * ny + nx + 1]]; for (let q = 0; q < 8; q++) if (f[q] < 0) mask |= 1 << q; if (mask === 0 || mask === 255) continue;
    for (let a = 0; a < 8; a++) for (let ax = 0; ax < 3; ax++) { const b = a | (1 << ax); if (b === a) continue; if ((f[a] < 0) !== (f[b] < 0)) { const t = f[a] / (f[a] - f[b]); sx += (a & 1) + (ax === 0 ? t : 0); sy += ((a >> 1) & 1) + (ax === 1 ? t : 0); sz += ((a >> 2) & 1) + (ax === 2 ? t : 0); c++; } }
    let x = lo.x + (i + sx / c) * cell, y = lo.y + (j + sy / c) * cell, z = lo.z + (k + sz / c) * cell; const L = lists.get((Math.floor(k / B) * 512 + Math.floor(j / B)) * 512 + Math.floor(i / B)) || pr; const e = cell * .7; let gx = sdf(L, x + e, y, z) - sdf(L, x - e, y, z), gy = sdf(L, x, y + e, z) - sdf(L, x, y - e, z), gz = sdf(L, x, y, z + e) - sdf(L, x, y, z - e); const gl = Math.hypot(gx, gy, gz) || 1; gx /= gl; gy /= gl; gz /= gl; const d0 = sdf(L, x, y, z); x -= gx * d0; y -= gy * d0; z -= gz * d0;
    idx[o0] = P.length / 3; P.push(x, y, z); N.push(gx, gy, gz);
    // цвет — от ближайшего примитива, кости — сглаженно
    let bd = 1e9, bp = L[0]; const w = {}; for (const p of L) { if (p.cut) continue; const d = prim(p, x, y, z) - (p.pri || 0); if (d < bd) { bd = d; bp = p; } const g = Math.exp(-Math.max(d, 0) * (o.soft || 26)); w[p.bone] = Math.max(w[p.bone] || 0, g); }
    let r = bp.cr3[0], g = bp.cr3[1], b = bp.cr3[2]; if (bp.fn) { const q = bp.fn(x, y, z, r, g, b); r = q[0]; g = q[1]; b = q[2]; } C.push(byte(Math.sqrt(r)), byte(Math.sqrt(g)), byte(Math.sqrt(b)), 255); M.push(bp.ly, byte(bp.m || 0), byte(bp.e || 0), clamp(Math.round((bp.ro ?? 1) * 128), 0, 255));
    const us = bp.us || 1; const ax = Math.abs(gx), ay = Math.abs(gy), az = Math.abs(gz); az > ax && az > ay ? UV.push(x * us, y * us) : ax > ay ? UV.push(z * us, y * us) : UV.push(x * us, z * us);
    const e4 = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4); let s = 0; for (const q of e4) s += q[1]; for (let q = 0; q < 4; q++) { SI.push(e4[q] ? +e4[q][0] : 0); SW.push(e4[q] ? e4[q][1] / s : 0); }
  }
  const sxy = nx * ny; for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const o0 = (k * ny + j) * nx + i, a = F[o0] < 0; const Qd = (n, A, B2) => { if (a === (F[n] < 0)) return; const v0 = idx[o0], v1 = idx[o0 - A], v2 = idx[o0 - A - B2], v3 = idx[o0 - B2]; if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return; a ? I.push(v0, v1, v2, v0, v2, v3) : I.push(v0, v2, v1, v0, v3, v2); }; Qd(o0 + 1, nx, sxy); Qd(o0 + nx, sxy, 1); Qd(o0 + sxy, 1, nx); }
  const g = new THREE.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); const n8 = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) n8[i * 4 + q] = Math.round(N[i * 3 + q] * 127); for (let i = 0; i < n; i++) if (!n8[i * 4] && !n8[i * 4 + 1] && !n8[i * 4 + 2]) n8[i * 4 + 1] = 127; g.setAttribute('normal', new THREE.BufferAttribute(n8, 4, true)); g.setAttribute('muv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setAttribute('tint', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('mat', new THREE.BufferAttribute(new Uint8Array(M), 4)); g.setAttribute('glow', new THREE.BufferAttribute(new Uint8Array(n * 4), 4, true));
  if (o.skin !== false) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(SI), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(SW), 4)); }
  g.setIndex(I); g.computeBoundingSphere(); return g;
}
export { smoothstep };
