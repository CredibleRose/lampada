// shipcam.js — камера у штурвала и бортовые залпы. Взгляд живёт отдельно от носа корабля: мышь водит камеру вокруг,
// корабль слушается клавиш, а точка обзора поднята над мачтами, поэтому паруса остаются внизу кадра.
import { THREE, V3, clamp, mix, damp, smoothstep, PI } from './core.js';
const _a = V3(), _b = V3(), _c = V3(), _u = V3(), _r = V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), ID = new THREE.Quaternion();
export class ShipCam {
  constructor(G) { this.G = G; this.F = V3(0, 0, -1); this.L = null; this.h = undefined; this.p = -.10; this.z = 1; this.zs = 1; this.idle = 9; this.aim = 0; this.turn = 0; this.up = V3(0, 1, 0); this.dir = V3(0, 0, -1); this.d = 100; }
  // взять курс камеры с носа корабля
  reset() { const S = this.G.ship; this.F.set(0, 0, -1).applyQuaternion(S.quat); this.up.copy(S.localUp(_a)); this.flat(this.F); this.L = null; this.p = -.10; this.idle = 9; this.turn = 0; this.aim = 0; }
  flat(v) { v.addScaledVector(this.up, -v.dot(this.up)); if (v.lengthSq() < .01) { v.set(0, 0, -1).applyQuaternion(this.G.ship.quat).addScaledVector(this.up, -_a.set(0, 0, -1).applyQuaternion(this.G.ship.quat).dot(this.up)); if (v.lengthSq() < .001) v.set(1, 0, 0); } return v.normalize(); }
  look(mx, my, wheel) { const s = this.G.set.sens * .0021 * mix(1, .5, this.aim), v = this.G.set.inv ? -1 : 1; if (mx || my) { this.idle = 0; this.L = null; } this.F.applyAxisAngle(this.up, -mx * s); this.p = clamp(this.p - my * s * v, -1.25, .62); if (wheel) this.z = clamp(this.z * (wheel > 0 ? 1.18 : .85), .55, 1.9); }
  // угол взгляда относительно носа: 0 вперёд, ±π/2 борта
  side() { const f = _a.copy(this.dir).applyQuaternion(this.G.ship.iq); return Math.atan2(f.x, -f.z); }
  // «курс на взгляд»: корабль сам доворачивает туда, куда смотрит камера
  steer() { if (!(this.turn > 0)) return null; const f = _a.copy(this.dir).applyQuaternion(this.G.ship.iq), y = Math.atan2(-f.x, -f.z), p = Math.asin(clamp(f.y, -1, 1)); if (Math.abs(y) + Math.abs(p) < .035) { this.turn = 0; return null; } return [clamp(y * 2, -1, 1), Math.abs(y) < 1.2 ? clamp(p * 2, -1, 1) : 0]; }
  // корабль со стороны для меню: камера медленно ходит дугой, мышь её подталкивает
  view(H, dt, outW, outQ) { const S = this.G.ship, st = S.dockS; H.v = (H.v || 0) * Math.exp(-dt * 3); H.t = (H.t || 0) + dt; H.a += H.v * dt; const up = _u.copy(S.localUp(_a)).normalize(), nose = _b.set(0, 0, -1).applyQuaternion(S.quat); nose.addScaledVector(up, -nose.dot(up)).normalize(); let a = st ? 0 : 2.2; const base = st ? _c.set(-1, 0, .35).applyQuaternion(st.quat).addScaledVector(up, 0).normalize() : _c.copy(nose); a += Math.sin(H.t * .10) * .30 + H.a; base.applyAxisAngle(up, a); const D = 88, r = _r.copy(base).cross(up).normalize(), asp = innerWidth / innerHeight, fv = 42, sx = Math.tan(fv * PI / 360) * D * asp * (innerWidth > 1100 ? .40 : 0); const at = V3().copy(S.pos).addScaledVector(up, 11).addScaledVector(r, -sx); outW.copy(at).addScaledVector(base, D).addScaledVector(up, 13); _m.lookAt(outW, at, up); outQ.setFromRotationMatrix(_m); return fv; }
  update(dt, outW, outQ, aim) {
    const G = this.G, S = G.ship, H = S.host; const hq = H && H.quat || ID, hi = H && H.iq || ID; if (this.h === H && this.L) this.F.copy(this.L).applyQuaternion(hq); this.h = H;
    this.up.lerp(S.localUp(_u), 1 - Math.exp(-dt * 2.2)).normalize(); this.flat(this.F); this.aim = damp(this.aim, aim ? 1 : 0, 9, dt); this.idle += dt; if (this.turn > 0) this.turn -= dt;
    // корабль поворачивает, а мышь отдыхает: взгляд плавно возвращается за корму
    const nose = _b.set(0, 0, -1).applyQuaternion(S.quat), pitchS = Math.asin(clamp(nose.dot(this.up), -1, 1)); const turning = Math.abs(S.w.y) > .06, go = Math.abs(S.throttle) > .08 || S.auto; const back = this.aim > .2 || this.turn > 0 ? 0 : S.auto && this.idle > 2.5 ? .9 : go && (turning && this.idle > .9 || this.idle > 5) ? 1.1 : 0;
    if (back) { this.flat(_c.copy(nose)); const a = Math.atan2(_a.copy(this.F).cross(_c).dot(this.up), this.F.dot(_c)); this.F.applyAxisAngle(this.up, a * (1 - Math.exp(-dt * back))); this.p = damp(this.p, clamp(-.10 + pitchS * .8, -1, .5), back * .8, dt); }
    this.L = (this.L || V3()).copy(this.F).applyQuaternion(hi); const r = _r.copy(this.F).cross(this.up).normalize(); const d = this.dir.copy(this.F).multiplyScalar(Math.cos(this.p)).addScaledVector(this.up, Math.sin(this.p)).normalize();
    if (G.helm) { S.frame.toW(_a.set(.9, 5.15, 13.0), outW); _m.lookAt(outW, _c.copy(outW).add(d), this.up); outQ.setFromRotationMatrix(_m); return 62 + S.boost * 8 + (S.warp || 0) * 20 - this.aim * 26; }
    this.zs = damp(this.zs, this.z, 7, dt); const b = S.boost + (S.warp || 0) * 1.6, k = this.aim, ab = Math.abs(this.side()), sf = this.sf = damp(this.sf || 0, smoothstep(.4, .75, ab) * (1 - smoothstep(2.35, 2.7, ab)), 6, dt); const D = mix((88 + b * 16) * this.zs, mix(64, 11, sf), k), Hh = mix(30 * mix(.8, 1.12, clamp((this.zs - .55) / 1.35, 0, 1)), mix(31, 12.5, sf), k), X = mix(9 * (1 - sf), mix(14, 0, sf), k);
    const pv = _c.copy(S.pos).addScaledVector(this.up, Hh).addScaledVector(r, X).addScaledVector(nose, -5.5 * k * sf); this.d = damp(this.d, D, k > .05 ? 9 : 5, dt); let L = this.d; const st = S.dockS || (H && H.kindT === 'station' ? H : null);
    if (st && st.frame && st.frame.space) { const p0 = st.toLocal(pv, V3()), q = st.toLocal(_a.copy(pv).addScaledVector(d, -L), V3()).sub(p0), l = q.length(), h = st.frame.space.ray(p0, q.divideScalar(l), l); if (h) L = Math.max(14, h.t - 2.5); }
    outW.copy(pv).addScaledVector(d, -L); if (H && H.kindT !== 'station' && H.surfAt) { const lp = H.toLocal(outW, V3()), g = H.surfAt(lp) + H.R + 3; if (lp.length() < g) H.toWorld(lp.setLength(g), outW); }
    _m.lookAt(outW, _a.copy(pv).addScaledVector(d, 400), this.up); outQ.setFromRotationMatrix(_m); return mix(58 + S.boost * 9 + (S.warp || 0) * 22, 38, k);
  }
}
// ---------- пушки: по бортам залп, вперёд и назад малые орудия ----------
export const RELOAD = S => 2.8 / (1 + S.up2.gun * .12) / (S.G.prog?.X.broad || 1);
export function shipGuns(G, dt) {
  const S = G.ship, R = S.bs || (S.bs = [0, 0]); for (let i = 0; i < 2; i++) R[i] = Math.max(0, R[i] - dt); G.gc = Math.max(0, (G.gc || 0) - dt); const Q = G.salvo || (G.salvo = []);
  const shot = (at, aim, dmg, r, sp, spread) => { const o = S.frame.toW(at, V3()), v = V3().copy(aim).sub(o).normalize(); if (spread) v.add(V3(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(spread)).normalize(); v.multiplyScalar(sp).add(V3().copy(G.traffic.vw()).multiplyScalar(.6)); G.shots.push({ f: G.worldF, space: 1, p: o, v, g: 0, r, dmg, c: 0x70e0ff, life: 2.4 }); };
  for (let i = Q.length - 1; i >= 0; i--) { const q = Q[i]; q.t -= dt; if (q.t > 0) continue; Q.splice(i, 1); shot(q.at, q.aim, q.dmg, 1.5, 900, .012); G.fx.add('muzzle', S.frame, q.at.x + q.s * .8, q.at.y, q.at.z, 0, 0, 0, { s: 5, c: 0xffd090 }); for (let k = 0; k < 3; k++) G.fx.add('smoke', S.frame, q.at.x + q.s * (1.4 + k), q.at.y, q.at.z, q.s * (9 + k * 4), .6, (Math.random() - .5) * 3, { s: 2 + k * .8, life: 1.5 }); G.audio.play('cannon', .55); S.w.z += q.s * .02; G.shakeK = Math.min(1, G.shakeK + .10); }
  if (!G.piloting || G.ui.modal || S.state !== 'fly' || !G.mb[0]) return; const f = V3(0, 0, -1).applyQuaternion(G.camQ), aim = V3().copy(G.camW).addScaledVector(f, 1000); let best = .13; for (const e of G.traffic.pir) { const v = _a.copy(e.p).sub(G.camW), L = v.length(), a = v.angleTo(f); if (a < best && L < 2200) { best = a; aim.copy(e.p).addScaledVector(e.v, L / 900); } }
  const lf = _b.copy(f).applyQuaternion(S.iq), sd = Math.atan2(lf.x, -lf.z), a = Math.abs(sd); const pw = (1 + S.up2.gun * .3) * (G.prog.X.cannon || 1);
  if (a > .66 && a < 2.45) { const i = sd > 0 ? 1 : 0; if (R[i] > 0) return; R[i] = RELOAD(S); const L = S.ports || [-13, -8, -3, 2, 7].map(z => [6.3, -1.4, z]); L.forEach(([x, y, z], k) => Q.push({ t: k * .07 + Math.random() * .05, at: V3((i ? 1 : -1) * x, y, z), aim: aim.clone(), dmg: 30 * pw, s: i ? 1 : -1 })); G.mb[0] = 0; }
  else if (G.gc <= 0) { G.gc = .24; G.gs = -(G.gs || 1); const at = a > 2 ? V3(G.gs * 3, 3.6, 21) : V3(G.gs * 3.4, 1.6, -19); shot(at, aim, 20 * pw, 1.2, 900, 0); G.fx.add('muzzle', S.frame, at.x, at.y, at.z + (a > 2 ? 1 : -1), 0, 0, 0, { s: 4, c: 0x90e8ff }); G.audio.play('cannon', .4); G.shakeK = Math.min(1, G.shakeK + .05); }
}
