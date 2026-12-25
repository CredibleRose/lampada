// intro.js — первый взгляд на город: камера спускается с высоты, показывает дорогу, мост и ориентир и садится герою за плечо.
// Один раз на город за игру, прерывается любой кнопкой
import { THREE, V3, mix, clamp, smoothstep, PI, sin, cos } from './core.js';
const SUB = { kuranty: 'Город, который опаздывает на две минуты', lo: 'Белые террасы под большим подсолнухом', gar: 'Здесь не гасят печи с самой войны', liven: 'Дождь идёт сто сорок лет', pogost: 'Колесо обозрения ещё помнит людей', bezdon: 'Крыши над самой глубокой водой', stuzhen: 'Скит под вечным сиянием', micel: 'Город, который вырос сам' };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), a = V3(), b = V3(), c = V3(), up = V3();
const ez = t => t * t * t * (t * (t * 6 - 15) + 10);
export class Arrival {
  constructor(G) {
    this.G = G; this.on = null; const st = document.createElement('style'); st.textContent = `#arrT{position:fixed;left:7vw;bottom:15vh;z-index:6;pointer-events:none;color:#fff4dc;text-shadow:0 2px 18px rgba(20,14,30,.55),0 0 2px rgba(20,14,30,.6);opacity:0;transition:opacity .9s}#arrT.on{opacity:1}#arrT b{display:block;font:400 clamp(38px,6.4vw,92px)/1 "Yeseva One",Georgia,serif;letter-spacing:.01em}#arrT i{display:block;width:0;height:2px;margin:.9em 0 .7em;background:linear-gradient(90deg,#f0c060,rgba(240,192,96,0));transition:width 1.8s .3s cubic-bezier(.2,.7,.2,1)}#arrT.on i{width:min(46vw,420px)}#arrT span{font:400 clamp(17px,1.7vw,24px)/1.3 "Oranienbaum",serif;letter-spacing:.02em}.bars{position:fixed;left:0;right:0;height:0;background:#0b0810;z-index:5;pointer-events:none;transition:height .8s cubic-bezier(.3,.1,.2,1)}.bars.t{top:0}.bars.b{bottom:0}body.arr .bars{height:8.5vh}body.arr #hud,body.arr #touch{opacity:0!important}#hud{transition:opacity .5s}`; document.head.append(st);
    const e = this.el = document.createElement('div'); e.id = 'arrT'; e.innerHTML = '<b></b><i></i><span></span>'; const t = document.createElement('div'), d = document.createElement('div'); t.className = 'bars t'; d.className = 'bars b'; document.body.append(t, d, e);
    const stop = ev => { if (this.on && this.on.t > .5) { this.on.t = Math.max(this.on.t, this.on.T - 1.1); } }; addEventListener('keydown', stop); addEventListener('pointerdown', stop);
  }
  title(name, sub, sec = 4.6) { const e = this.el; e.children[0].textContent = name; e.children[2].textContent = sub || ''; e.classList.add('on'); clearTimeout(this.tm); this.tm = setTimeout(() => e.classList.remove('on'), sec * 1000); }
  // подходящий момент: герой только что сошёл на причал города
  check() {
    const G = this.G, P = G.player, F = P.frame; if (this.on || !G.run || G.piloting || G.ui.modal || F.kind !== 'chart' || G.combat > 0) return; const pl = F.pl; if (!pl || F !== pl.frames[0] || !pl.city.ready || G.flags['arr_' + pl.key]) return; const p0 = pl.pads[0]; if (Math.hypot(P.pos.x - p0.x, P.pos.z - p0.z) > 46) { if (Math.hypot(P.pos.x, P.pos.z) < 200) G.flags['arr_' + pl.key] = 1; return; }
    G.flags['arr_' + pl.key] = 1; const L = pl.d.land, y = F.space.ground(P.pos.x, P.pos.z); P.cy = P.yaw = Math.atan2(P.pos.x, P.pos.z - 40); P.cp = -.02;
    // точки пути: высоко справа от причала, дуга вниз, к плечу
    const K = L ? [[118, y + 70, 476], [70, y + 46, 446], [22, y + 17, 412]] : (() => { const r = Math.hypot(p0.x, p0.z), ux = p0.x / r, uz = p0.z / r, sx = -uz, sz = ux; return [[330, 84, 120], [296, 56, 78], [262, 20, 24]].map(([q, h, s]) => [ux * q + sx * s, y + h, uz * q + sz * s]); })();
    this.on = { t: 0, T: 8.2, F, pl, K, L }; document.body.classList.add('arr'); this.title(pl.d.name, SUB[pl.key], 5.6); G.audio.play('bell', .35);
  }
  // начало игры: камера уходит с титульного кадра и садится герою за плечо
  start() {
    const G = this.G, P = G.player, F = P.frame; if (F.kind !== 'station' || F.st.key !== 'port' || Math.hypot(P.pos.x + 5, P.pos.z - 38) > 6) return; const c = F.fromW(G.camW, V3()); if (c.length() > 260) c.set(-24, 10, 70);
    this.on = { t: 0, T: 6.6, F, K: [[c.x, c.y, c.z], [-15.5, 7.4, 60], [-7.4, 2.9, 47.5]], A: [-37, 9.5, 2], B: [-15, 5.4, 0], f0: 48 }; document.body.classList.add('arr'); this.title('Семь Ветров', 'Порт над облаками Курантов', 5.2);
  }
  // возвращает fov или 0, если показ закончен; camW/camQ — камера героя, к которой нужно прийти
  camera(dt, W, Qt, fov) {
    const o = this.on; if (!o) return 0; o.t += dt; const G = this.G; if (o.t >= o.T || G.player.frame !== o.F || G.combat > 0) { this.on = null; document.body.classList.remove('arr'); return 0; }
    const s = clamp(o.t / (o.T - 1.6), 0, 1), k = mix(s, ez(s), .75) * 2, i = Math.min(1, Math.floor(k)), f = k - i, K = o.K, p = (j, q) => K[clamp(j, 0, 2)][q]; const cr = q => { const p0 = p(i - 1, q), p1 = p(i, q), p2 = p(i + 1, q), p3 = p(i + 2, q); return .5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f); };
    a.set(cr(0), cr(1), cr(2)); if (o.A) b.set(mix(o.A[0], o.B[0], s), mix(o.A[1], o.B[1], s), mix(o.A[2], o.B[2], s)); else b.set(mix(-18, 0, s), mix(8, 30, s) + (o.L ? 0 : -6), mix(120, 0, s)); o.F.toW(a, c); o.F.toW(b, up); a.y += 1; const u = o.F.toW(a, V3()).sub(c).normalize(); _m.lookAt(c, up, u); _q.setFromRotationMatrix(_m);
    const e = ez(clamp((o.t - (o.T - 2.3)) / 2.3, 0, 1)); W.copy(c.lerp(W, e)); Qt.copy(_q.slerp(Qt, e)); if (o.t > o.T - 1.5) document.body.classList.remove('arr'); return mix(o.f0 || 44, fov, e);
  }
}
