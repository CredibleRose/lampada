// land.js — где стоит город: остров посреди озера, каньона или лавы, мост к причалу на утёсе и дали за ним.
// l — метры от середины города, u — вправо от моста, v — к причалу (мост идёт по v). Ответ — метры относительно ворот.
// Функции пишутся один раз на JS и сами превращаются в GLSL, как весь рельеф.
import { fbm, ridge, n3, cellF, cellE, cellR, mtn, stp, smoothstep, mix, clamp, abs, min, max, pow, sin, cos, floor, sqrt, exp, fract } from './core.js';

export const PZ = 392, PX = -46, EDGE_Z = 338, GATE_Z = 207; // причал главного моста: середина площадки, край утёса, ворота
// 1 — на утёсе причала
function vPad(u, v, w) { let a = u + 16; let b = v - 398; return 1 - smoothstep(54, 72, sqrt(a * a * 0.72 + b * b) + w * 20); }
// 0 — прямо за городом, 1 — по сторонам: горы расступаются, чтобы ориентир стоял на небе
function vGap(l, u, v) { let a = abs(u) / max(l, 1); return mix(1, smoothstep(0.03, 0.34, a), smoothstep(0.1, -0.25, v / max(l, 1))); }
// ближний берег пониже и поположе, за городом выше
function vFar(l, v) { return mix(1, 0.34, smoothstep(0.1, 0.85, v / max(l, 1))); }

// Куранты: скала с городом в бирюзовом медном озере, вокруг столовые горы каньона
function ldKu(l, u, v, x, y, z) {
  x = x * 7.8; y = y * 7.8; z = z * 7.8; let w = fbm(x * 6, y * 6, z * 6, 3); let c = v / max(l, 1);
  let h = -24 * smoothstep(208, 217, l); let S = 338 + 120 * (1 - c * c) + w * 70; let t = clamp((l - S) / 760, 0, 1);
  let g = -9 + 13 * smoothstep(0, 0.03, t) + fbm(x * 2.4 + 5, y * 2.4, z * 2.4, 4) * 46 * smoothstep(0.02, 0.25, t) + 30 * t; let k = stp(g + 200, 13, 0.16) - 200; g = mix(g, k, 0.7 * smoothstep(0.03, 0.12, t));
  let m = mtn(x * 0.95 + 1.7, y * 0.95, z * 0.95 + 4.1, 3); let r = m * 430 * smoothstep(0.10, 0.80, t) * vGap(l, u, v) * vFar(l, v); let q = stp(r + w * 40, 82, 0.20) - w * 40; g = g + mix(r, q, 0.5);
  h = mix(h, g, smoothstep(S - 44, S, l)); h = mix(h, 12, vPad(u, v, w)); return h + fbm(x * 20, y * 20, z * 20, 3) * 5 * smoothstep(0.0, 0.05, t) * (1 - vPad(u, v, w));
}
// Матушка Ло: белый город в озере с лилиями, террасы, каменные столбы и снежный хребет вдали
function ldLo(l, u, v, x, y, z) {
  x = x * 7.5; y = y * 7.5; z = z * 7.5; let w = fbm(x * 5, y * 5, z * 5, 3); let c = v / max(l, 1);
  let h = -17 * smoothstep(208, 220, l); let S = 342 + 95 * (1 - c * c) + w * 90; let t = clamp((l - S) / 900, 0, 1);
  let g = -7 + 9 * smoothstep(0, 0.035, t) + (fbm(x * 1.9 + 3, y * 1.9, z * 1.9 + 8, 3) + 0.25) * 84 * smoothstep(0.03, 0.42, t) * mix(0.55, 1, vFar(l, v)); let te = smoothstep(0.02, 0.14, fbm(x * 1.4 + 40, y * 1.4, z * 1.4, 2) + 0.05) * smoothstep(0.05, 0.12, t) * (1 - smoothstep(0.42, 0.6, t)); g = mix(g, stp(g + 60, 4.2, 0.10) - 60, te);
  let a = cellF(x * 5.1, y * 5.1, z * 5.1); let r = cellR(x * 5.1, y * 5.1, z * 5.1); let e = cellE(x * 5.1, y * 5.1, z * 5.1); let pl = smoothstep(0.41 + 0.12 * r, 0.07, a + w * 0.12) * smoothstep(0.03, 0.32, e) * smoothstep(0.52, 0.56, r) * smoothstep(0.16, 0.3, t) * (1 - smoothstep(0.62, 0.8, t)) * vGap(l, u, v); g = g + pl * (54 + 120 * r + fbm(x * 30, y * 30, z * 30, 3) * 34);
  g = g + mtn(x * 0.62 + 6, y * 0.62, z * 0.62 + 2, 4) * 560 * smoothstep(0.50, 1, t) * mix(0.30, 1, vGap(l, u, v)) * vFar(l, v);
  h = mix(h, g, smoothstep(S - 60, S, l)); return mix(h, 11, vPad(u, v, w));
}
// Гарь: бастион на базальте среди лавы, за ним вулкан
function ldGa(l, u, v, x, y, z) {
  x = x * 7.2; y = y * 7.2; z = z * 7.2; let w = fbm(x * 6, y * 6, z * 6, 3); let c = v / max(l, 1);
  let h = -26 * smoothstep(208, 218, l); let S = 326 + 70 * (1 - c * c) + w * 80; let t = clamp((l - S) / 820, 0, 1);
  let co = cellR(x * 34, y * 34, z * 34); let g = -12 + 17 * smoothstep(0, 0.02, t) + (co * 13 + 4) * smoothstep(0.01, 0.05, t) * smoothstep(0.30, 0.08, t) + (fbm(x * 2.2, y * 2.2, z * 2.2, 4) + 0.1) * 90 * smoothstep(0.05, 0.5, t) * vFar(l, v);
  let du = 1 - abs(sin((x * 0.62 + z * 0.78 + w * 0.3) * 30)); g = g + du * du * 9 * smoothstep(0.1, 0.25, t);
  let vu = u + 760; let vv = v + 1130; let vd = sqrt(vu * vu + vv * vv) + w * 60; let co2 = 1 - smoothstep(60, 940, vd); let cr = smoothstep(120, 60, vd); g = g + pow(co2, 1.75) * (590 + 100 * mtn(x * 1.7, y * 1.7, z * 1.7, 3)) * (1 - cr * 0.22);
  let rv = abs(fbm(x * 1.5 + 9 + w * 0.4, y * 1.5, z * 1.5 - w * 0.4, 3)); let ch = 1 - smoothstep(0.010, 0.034, rv); g = mix(g, -15, ch * smoothstep(0.0, 0.05, t) * (1 - smoothstep(0.4, 0.62, t)) * (1 - smoothstep(0.55, 0.9, c)));
  g = g + mtn(x * 1.0 + 3, y * 1.0, z * 1.0, 3) * 300 * smoothstep(0.35, 1, t) * vGap(l, u, v) * vFar(l, v) * (1 - co2);
  h = mix(h, g, smoothstep(S - 34, S, l)); return mix(h, 12, vPad(u, v, w));
}
// Ливень: кварталы на затопленной равнине, вокруг чёрные уступы плато
function ldLi(l, u, v, x, y, z) {
  x = x * 8; y = y * 8; z = z * 8; let w = fbm(x * 5, y * 5, z * 5, 3); let c = v / max(l, 1);
  let h = -20 * smoothstep(208, 215, l); let S = 340 + 150 * (1 - c * c) + w * 80; let t = clamp((l - S) / 760, 0, 1);
  let g = -7 + 10 * smoothstep(0, 0.04, t) + (fbm(x * 2.6, y * 2.6, z * 2.6, 4) + 0.2) * 34 * smoothstep(0.04, 0.3, t); let r = (fbm(x * 0.9 + 7, y * 0.9, z * 0.9, 4) * 1.7 + 0.62) * 230 * smoothstep(0.12, 0.62, t) * vGap(l, u, v) * vFar(l, v); r = max(r, 0); let q = stp(r, 52, 0.09); g = g + mix(r, q, 0.9) + mtn(x * 1.1, y * 1.1, z * 1.1 + 5, 3) * 170 * smoothstep(0.6, 1, t) * vGap(l, u, v);
  h = mix(h, g, smoothstep(S - 40, S, l)); return mix(h, 10, vPad(u, v, w));
}
// Погост: город на обломке плато, вокруг сухой каньон с рекой на дне, дальше столовые горы
function ldPo(l, u, v, x, y, z) {
  x = x * 8.4; y = y * 8.4; z = z * 8.4; let w = fbm(x * 5, y * 5, z * 5, 3); let c = v / max(l, 1);
  let w2 = fbm(x * 15 + 4, y * 15, z * 15, 3); let st = clamp((l + max(w * 44 + w2 * 26, -6) * smoothstep(209, 222, l) - 210) / 52, 0, 1); let a1 = 0.30 + w2 * 0.5; let h = -41 * (smoothstep(0, 0.16, st) * a1 + smoothstep(0.34 + w * 0.3, 0.50 + w * 0.3, st) * (0.62 - a1) + smoothstep(0.66 + w2 * 0.2, 0.9, st) * 0.38); let S = 332 + 80 * (1 - c * c) + w * 60;
  let ri = clamp((S - l - w * 20) / 62, 0, 1); let g0 = -41 * (smoothstep(0, 0.22, ri) * 0.4 + smoothstep(0.4, 0.62, ri) * 0.33 + smoothstep(0.72, 0.95, ri) * 0.27); let t = clamp((l - S) / 900, 0, 1);
  let g = fbm(x * 1.6, y * 1.6, z * 1.6, 3) * 30 * smoothstep(0, 0.3, t) + 3; let du = 1 - abs(sin((x * 0.5 + z * 0.85 + w * 0.35) * 42)); g = g + du * du * 6 * smoothstep(0.02, 0.2, t);
  let m = fbm(x * 0.8 + 12, y * 0.8, z * 0.8 + 3, 4) + 0.10; let me = smoothstep(0.02, 0.05, m) * 0.5 + smoothstep(0.10, 0.125, m) * 0.5; g = g + me * (205 + 50 * w) * smoothstep(0.14, 0.42, t) * vGap(l, u, v) * vFar(l, v);
  h = l < 268 ? h : g0 + g * step1(l, S); return mix(h, 8, vPad(u, v, w));
}
function step1(a, b) { return smoothstep(b - 2, b + 6, a); }
// Стужень: скит на скале посреди замёрзшего озера, вокруг острые белые пики
function ldSt(l, u, v, x, y, z) {
  x = x * 7.8; y = y * 7.8; z = z * 7.8; let w = fbm(x * 5, y * 5, z * 5, 3); let c = v / max(l, 1);
  let h = -13 * smoothstep(208, 219, l); let S = 338 + 130 * (1 - c * c) + w * 80; let t = clamp((l - S) / 880, 0, 1);
  let g = -13 + 16 * smoothstep(0, 0.05, t) + (fbm(x * 2, y * 2, z * 2, 4) + 0.2) * 60 * smoothstep(0.03, 0.4, t) * vFar(l, v); g = g + mtn(x * 0.8 + 8, y * 0.8, z * 0.8 + 1, 4) * 820 * smoothstep(0.16, 0.9, t) * mix(0.16, 1, vGap(l, u, v)) * vFar(l, v);
  h = mix(h, max(g, -13), smoothstep(S - 30, S, l)); return mix(h, 13, vPad(u, v, w));
}
// Мицелий: грибной город в тёплой лагуне, кругом холмы и корни
function ldMi(l, u, v, x, y, z) {
  x = x * 7; y = y * 7; z = z * 7; let w = fbm(x * 5, y * 5, z * 5, 3); let c = v / max(l, 1);
  let h = -13 * smoothstep(208, 222, l); let S = 340 + 100 * (1 - c * c) + w * 90; let t = clamp((l - S) / 820, 0, 1); let is = smoothstep(0.17, 0.25, fbm(x * 8 + 3, y * 8, z * 8, 3)) * smoothstep(262, 290, l) * 7.4 * (1 - smoothstep(0.3, 0.8, c)); h = h + is;
  let g = -8 + 10 * smoothstep(0, 0.04, t) + (fbm(x * 2.4, y * 2.4, z * 2.4, 4) + 0.22) * 76 * smoothstep(0.03, 0.4, t) * vFar(l, v); let b = 1 - cellF(x * 4.6, y * 4.6, z * 4.6); g = g + max(b, 0) * 20 * smoothstep(0.08, 0.3, t); g = g + mtn(x * 0.9 + 2, y * 0.9, z * 0.9, 3) * 330 * smoothstep(0.3, 1, t) * vGap(l, u, v) * vFar(l, v);
  h = mix(h, g, smoothstep(S - 50, S, l)); return mix(h, 10, vPad(u, v, w));
}
// f — рельеф, fn — помощники, rise — ворота над водой, pad — утёс над воротами, el/az — высота светила и откуда оно светит (0 — в спину с причала, 90 — слева, 180 — навстречу)
// острова запасных причалов: по бокам от города, у самой воды
export function vIs(u, v) { let a = abs(u) - 206; let b = v + 119; return 1 - smoothstep(36, 47, sqrt(a * a + b * b)); }
const H = [vPad, vGap, vFar, vIs];
export const LAND = {
  kuranty: { f: ldKu, fn: H, rise: 13, pad: 12, el: 26, az: -50 }, lo: { f: ldLo, fn: H, rise: 9, pad: 11, el: 40, az: -48 }, gar: { f: ldGa, fn: H, rise: 12, pad: 12, el: 7, az: -152 }, liven: { f: ldLi, fn: H, rise: 10, pad: 10, el: -4, az: -168 },
  pogost: { f: ldPo, fn: [...H, step1], rise: 40, pad: 8, el: 15, az: -104 }, stuzhen: { f: ldSt, fn: H, rise: 13.02, pad: 13, el: 5, az: -146 }, micel: { f: ldMi, fn: H, rise: 8, pad: 10, el: 27, az: -122 }
};
// относительная высота с островами причалов: одна и та же формула для физики и (в terrain.js) для GPU
export const landAt = (L, l, u, v, x, y, z) => mix(L.f(l, u, v, x, y, z), -.35, vIs(u, v));
// где можно сажать лес: не в городе, не на площадке, не на дороге и не поперёк вида на город
export const landFree = (u, v) => { const l = Math.hypot(u, v); if (l < 224) return false; if (vIs(u, v) > .01) return false; if (Math.hypot(u - PX, v - PZ) < 42) return false; if (abs(u) < 9 && v > 0 && v < 520) return false; if (v > 294 && v < 412 && u > -70 && u < 42) return false; return true; };
