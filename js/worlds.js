// worlds.js — рельеф и биомы восьми миров. Каждая функция написана один раз на JS и сама превращается в GLSL,
// поэтому картинка, физика и расстановка деревьев всегда совпадают. Внутри функций координаты в километрах.
import { fbm, ridge, n3, cellF, cellE, cellR, mtn, stp, smoothstep, mix, clamp, abs, min, max, pow, sin, cos, floor, sqrt, exp, fract } from './core.js';

import { LAND } from './land.js';

const V = (r, g, b) => ({ x: r, y: g, z: b });
// ================= Матушка Ло: луга, рощи, каменный лес, террасы, снежный хребет, реки =================
function loM(x, y, z) { return smoothstep(0.03, 0.19, fbm(x * 0.26 + 31, y * 0.26, z * 0.26, 4)); }
function loP(x, y, z) { return smoothstep(0.05, 0.11, fbm(x * 0.42 + 70, y * 0.42 + 9, z * 0.42, 3)) * (1 - loM(x, y, z)); }
function loT(x, y, z) { return smoothstep(0.05, 0.12, fbm(x * 0.5 + 12, y * 0.5 + 44, z * 0.5, 3)) * (1 - loM(x, y, z)) * (1 - loP(x, y, z)); }
function loR(x, y, z) { let w = fbm(x * 1.1, y * 1.1, z * 1.1 + 7, 3) * 0.5; return abs(fbm(x * 0.30 + 3 + w, y * 0.30 - w, z * 0.30 + w, 3)); }
function loPil(x, y, z) { let w = fbm(x * 9, y * 9, z * 9, 3) * 0.55; let f = cellF(x * 6.2 + w, y * 6.2, z * 6.2 - w); let r = cellR(x * 6.2 + w, y * 6.2, z * 6.2 - w); let R1 = 0.27 + 0.16 * r; let t = clamp((R1 + 0.10 - f) / (R1 * 0.86 + 0.10), 0, 1); let p = t * t * (3 - 2 * t); let e = smoothstep(0.03, 0.32, cellE(x * 6.2 + w, y * 6.2, z * 6.2 - w)); return (p * (54 + 118 * r + fbm(x * 30, y * 30, z * 30, 3) * 46 * t) * step2(r, 0.30) + smoothstep(R1 + 0.24, R1, f) * 16) * e; }
function step2(r, a) { return smoothstep(a, a + 0.02, r); }

// ================= Куранты: слоёные каньоны, шестерни, озёра масла =================
function kuC(x, y, z) { let w = fbm(x * 0.8, y * 0.8, z * 0.8, 4) * 0.55; return abs(fbm(x * 0.26 + 11 + w, y * 0.26, z * 0.26 - w, 4)); }
function kuP(x, y, z) { return smoothstep(0.02, 0.12, fbm(x * 0.5 + 51, y * 0.5, z * 0.5, 3)); }
function kuG(x, y, z) { return smoothstep(0.03, 0.12, fbm(x * 0.6 + 20, y * 0.6 + 60, z * 0.6, 3)); }

// ================= Гарь: базальт, лава, пепельные дюны, траншеи, вулканы =================
function gaV(x, y, z) { let f = cellF(x * 0.21 + 0.3, y * 0.21, z * 0.21); return f; }
function gaL(x, y, z) { let w = fbm(x * 1.3, y * 1.3, z * 1.3, 4) * 0.5; return abs(fbm(x * 0.34 + 21 + w, y * 0.34 + w, z * 0.34, 3)); }
function gaD(x, y, z) { return smoothstep(0.0, 0.10, fbm(x * 0.45 + 8, y * 0.45 + 30, z * 0.45, 3)); }
function gaB(x, y, z) { return smoothstep(0.02, 0.09, fbm(x * 0.55 + 90, y * 0.55, z * 0.55 + 4, 3)) * (1 - gaD(x, y, z)); }

// ================= Ливень: чёрные уступы, водопады, затопленные долины =================
function liC(x, y, z) { let w = fbm(x * 0.9, y * 0.9, z * 0.9, 3) * 0.5; return abs(fbm(x * 0.30 + 5, y * 0.30 + w, z * 0.30 + 17 - w, 4)); }
function liJ(x, y, z) { return smoothstep(-0.02, 0.10, fbm(x * 0.6 + 33, y * 0.6, z * 0.6, 3)); }

// ================= Погост: столовые горы, каньон, дюны, солончак =================
function poM(x, y, z) { let w = fbm(x * 1.4, y * 1.4, z * 1.4, 4); return fbm(x * 0.42 + 7, y * 0.42, z * 0.42, 4) + w * 0.06; }
function poS(x, y, z) { return smoothstep(0.05, 0.10, fbm(x * 0.36 + 60, y * 0.36 + 3, z * 0.36, 3)); }
function poC(x, y, z) { let w = fbm(x * 0.9, y * 0.9, z * 0.9, 4) * 0.55; return abs(fbm(x * 0.24 + 41 + w, y * 0.24, z * 0.24 + w, 3)); }

// ================= Бездонь: острова-клыки, базальт, пляжи, отмели =================
function beI(x, y, z) { let w = fbm(x * 1.1, y * 1.1, z * 1.1, 4) * 0.45; let f = cellF(x * 0.62 + w, y * 0.62 - w, z * 0.62); return f; }
function beA(x, y, z) { let w = fbm(x * 1.1, y * 1.1, z * 1.1, 4) * 0.45; return cellR(x * 0.62 + w, y * 0.62 - w, z * 0.62); }

// ================= Стужень: ледник, озёра, хребты, кристаллы =================
function stM(x, y, z) { return smoothstep(-0.02, 0.18, fbm(x * 0.30 + 14, y * 0.30, z * 0.30, 4)); }
function stL(x, y, z) { let w = fbm(x * 0.8, y * 0.8, z * 0.8, 3) * 0.4; return fbm(x * 0.34 + 50 + w, y * 0.34, z * 0.34 - w, 3); }
function stK(x, y, z) { return smoothstep(0.05, 0.12, fbm(x * 0.6 + 81, y * 0.6, z * 0.6, 3)); }

// ================= Мицелий: болота, арки, грибные леса =================
function miS(x, y, z) { let w = fbm(x * 1.0, y * 1.0, z * 1.0, 3) * 0.5; return fbm(x * 0.4 + 9 + w, y * 0.4, z * 0.4 + w, 4); }
function miC(x, y, z) { return smoothstep(0.02, 0.10, fbm(x * 0.5 + 77, y * 0.5 + 5, z * 0.5, 3)); }

// ================= Бездонь: кольцо скал посреди океана, внутри — провал =================
// l — метры от середины города, ответ — метры относительно площадок у ворот. y=0 у ворот, город спускается к провалу, снаружи встают ярусы и гребень
export function crater(l, x, y, z) {
  x = x * 8.6; y = y * 8.6; z = z * 8.6; let w = fbm(x * 7, y * 7, z * 7, 3); let q = l + w * 34;
  let t = clamp((l - 104) / 96, 0, 1); let h = -26 * (1 - (t * 0.5 + t * t * (3 - 2 * t) * 0.5)) - 0.9 * (1 - smoothstep(203, 209, l)) - 3.2 * (1 - smoothstep(168, 203, l));
  h = mix(h, -230, smoothstep(28.5, 30.5, l) * (1 - smoothstep(97, 99, l)));
  let s = clamp((q - 288) / 112, 0, 1) * 8; let k = floor(s); h = h + (k + smoothstep(0.66, 0.97, s - k)) / 8 * 78;
  let p = smoothstep(386, 424, q); let rg = mtn(x * 6, y * 6, z * 6, 3); h = h + p * (6 + 74 * rg + w * 30);
  let o = smoothstep(428, 575, q + rg * 34 - 10); h = mix(h, -45.5 + fbm(x * 14, y * 14, z * 14, 3) * 9 - 14 * smoothstep(600, 900, l), o * (0.55 + 0.45 * o));
  return h + p * fbm(x * 34, y * 34, z * 34, 4) * 13;
}

export const WORLDS = {
  lo: {
    R: 7500, maxH: 900, fn: [step2, loM, loP, loT, loR, loPil],
    height(x, y, z) {
      x = x * 7.5; y = y * 7.5; z = z * 7.5; let M = loM(x, y, z); let rv = loR(x, y, z);
      let h = 26 + fbm(x * 0.55, y * 0.55, z * 0.55, 3) * 90 + fbm(x * 2.4 + 4, y * 2.4, z * 2.4, 4) * 44;
      h = max(h, 5 + h * 0.12); h = h * mix(0.30, 1, smoothstep(0.0, 0.13, rv)) + 2.2;
      if (M > 0.001) { h = h + M * (mtn(x * 0.62, y * 0.62, z * 0.62, 4) * 660 + 26) * smoothstep(0.004, 0.09, rv); }
      let P = loP(x, y, z); if (P > 0.001) { h = h + P * loPil(x, y, z) * smoothstep(0.012, 0.05, rv); }
      let T = loT(x, y, z); if (T > 0.001) { let hh = h * 1.35 + 8; h = mix(h, stp(hh, 3.6, 0.10), T * smoothstep(0.02, 0.05, rv)); }
      let c = smoothstep(0.004, 0.024, rv); h = mix(-4.2 - 3 * smoothstep(0.006, 0, rv), h, c);
      return h + fbm(x * 14, y * 14, z * 14, 4) * 3.4 * (1 - T) * smoothstep(0.012, 0.05, rv) + fbm(x * 70, y * 70, z * 70, 3) * 0.6;
    },
    biome(x, y, z, h) { x *= 7.5; y *= 7.5; z *= 7.5; const M = loM(x, y, z); if (h < 2.5) return 'shore'; if (M > .35 && h > 250) return 'peaks'; if (M > .35) return 'foothill'; if (loP(x, y, z) > .5) return 'pillars'; if (loT(x, y, z) > .5) return 'terrace'; return 'meadow'; },
    names: { meadow: 'Луга', shore: 'Излучина', peaks: 'Снежный хребет', foothill: 'Предгорья', pillars: 'Каменный лес', terrace: 'Рисовые террасы' },
    map: { meadow: [140, 190, 80], shore: [220, 200, 150], peaks: [235, 240, 250], foothill: [120, 140, 90], pillars: [70, 130, 70], terrace: [150, 200, 160] },
    sea: { level: 0, deep: 0x06405a, shallow: 0x2a9c9e, foam: 0xffffff, amp: .4, crest: 9, chop: .6 },
    // трава, почва, песок/галька, снег, скала
    layers: ['grass', 'soil', 'sand', 'snow', 'rock'],
    surf: `x*=7.5;y*=7.5;z*=7.5; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*16.,y*16.,z*16.,4.)+.5; float M=loM(x,y,z),P=loP(x,y,z),T=loT(x,y,z);
      alb=mix(vec3(.10,.20,.035),vec3(.22,.33,.075),n); alb=mix(alb,vec3(.36,.36,.10),smoothstep(.55,.8,fbm(x*1.3+4.,y*1.3,z*1.3,4.)+.5)*.7);
      float al=smoothstep(150.,240.,h+f*60.)*M; alb=mix(alb,vec3(.25,.26,.13),al*.8); third=al*.34;
      float sn=smoothstep(430.,500.,h+(f-.5)*110.-slope*70.); alb=mix(alb,vec3(.86,.90,.97),sn); third=mix(third,1.,sn);
      float dk=T*smoothstep(.06,.16,slope)*(1.-step(.5,sn)); alb=mix(alb,vec3(.22,.15,.09),dk*.7); third=mix(third,.34,dk); // бровки террас
      float q=fract((h*1.35+8.)/3.6); vec3 wp=mix(vec3(.10,.17,.08),vec3(.17,.30,.06),step(.45,n)); alb=mix(alb,wp,T*(1.-smoothstep(.02,.07,slope))*(1.-sn));
      float be=smoothstep(3.2,1.2,h+(f-.5)*1.2); alb=mix(alb,vec3(.55,.46,.32),be); third=mix(third,.67,be); alb=mix(alb,vec3(.20,.22,.16),smoothstep(-.5,-3.,h));
      vec3 rk=mix(vec3(.30,.27,.23),vec3(.46,.42,.36),fbm(x*30.,y*30.+h*.02,z*30.,4.)+.5); rk=mix(rk,vec3(.17,.26,.09),smoothstep(.45,.70,f)*.7*(1.-sn)); steep=smoothstep(.42,.64,slope+(f-.5)*.16); alb=mix(alb,rk,steep*(1.-sn*.4)); alb=mix(alb,vec3(.27,.30,.14),siteW(d,0)*.35);`
  },
  kuranty: {
    R: 7800, maxH: 520, fn: [kuC, kuP, kuG], cityLift: 40,
    height(x, y, z) {
      x = x * 7.8; y = y * 7.8; z = z * 7.8; let c = kuC(x, y, z); let P = kuP(x, y, z);
      let b = 60 + fbm(x * 0.5, y * 0.5, z * 0.5, 3) * 200 + fbm(x * 2.2, y * 2.2, z * 2.2, 4) * 40; b = max(b, 24); let up = smoothstep(0.012, 0.15, c + fbm(x * 3, y * 3, z * 3, 3) * 0.02);
      let h = mix(-16, b + 60, up); let s = 26; let k = stp(h + fbm(x * 6, y * 6, z * 6, 3) * 14, s, 0.17); h = mix(h, k, 0.86);
      h = h + P * smoothstep(0.1, 0.22, c) * (mtn(x * 0.9 + 3, y * 0.9, z * 0.9, 3) * 190);
      let e = cellE(x * 11, y * 11, z * 11); h = h - (1 - smoothstep(0.02, 0.08, e)) * 5 * smoothstep(0.08, 0.2, c);
      return h + fbm(x * 16, y * 16, z * 16, 4) * 4 + fbm(x * 90, y * 90, z * 90, 2) * 0.5;
    },
    biome(x, y, z, h) { x *= 7.8; y *= 7.8; z *= 7.8; if (h < 4) return 'oil'; const c = kuC(x, y, z); if (kuP(x, y, z) > .5 && c > .15) return 'crags'; if (c < .10) return 'canyon'; if (kuG(x, y, z) > .5) return 'pipes'; return 'mesa'; },
    names: { oil: 'Медное озеро', crags: 'Медные кручи', canyon: 'Медный каньон', pipes: 'Лес труб', mesa: 'Плато шестерён' }, map: { oil: [50, 120, 130], crags: [180, 120, 90], canyon: [200, 110, 70], pipes: [150, 130, 80], mesa: [210, 160, 110] },
    sea: { level: -7, deep: 0x073044, shallow: 0x2a8a8c, foam: 0xe8f8f4, amp: .3, crest: 12, chop: .5, rough: .05 },
    layers: ['grass', 'soil', 'sand', 'plate', 'strata'], emis: V(6, 2.4, .5), metal: 0,
    surf: `x*=7.8;y*=7.8;z*=7.8; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*18.,y*18.,z*18.,4.)+.5; float c=kuC(x,y,z); float st=.5+.5*sin(h*.075+n*3.); vec3 a1=mix(vec3(.36,.20,.14),vec3(.47,.29,.20),st*.6+.4*f); alb=mix(vec3(.43,.29,.12),vec3(.56,.40,.18),n); alb=mix(alb,vec3(.50,.26,.09),smoothstep(.58,.78,fbm(x*5.+3.,y*5.,z*5.,4.)+.5)*.55);
      steep=smoothstep(.16,.34,slope); alb=mix(alb,a1,steep); third=0.; float sh=smoothstep(-1.,-6.,h); alb=mix(alb,vec3(.52,.43,.30),sh*(1.-steep)); third=mix(third,.67,sh); alb=mix(alb,vec3(.16,.34,.29),smoothstep(1.6,.4,abs(h+5.6))*steep*.6); em=0.; alb=mix(alb,vec3(.52,.44,.34),siteW(d,0)*.8);`
  },
  gar: {
    R: 7200, maxH: 760, fn: [gaV, gaL, gaD, gaB], cityLift: 34,
    height(x, y, z) {
      x = x * 7.2; y = y * 7.2; z = z * 7.2; let v = gaV(x, y, z); let L = gaL(x, y, z); let D = gaD(x, y, z); let B = gaB(x, y, z);
      let h = 34 + fbm(x * 0.6, y * 0.6, z * 0.6, 4) * 110 + fbm(x * 3, y * 3, z * 3, 4) * 26; h = max(h, 9);
      let w = fbm(x * 1.6, y * 1.6, z * 1.6, 3); let du = 1 - abs(sin((x * 0.62 + z * 0.78 + w * 0.32 + y * 0.3) * 34)); h = h + D * du * du * 15 + D * 6;
      h = h + B * (stp(ridge(x * 1.8, y * 1.8, z * 1.8, 4) * 90, 11, 0.12) + 4);
      let cone = 1 - smoothstep(0.02, 0.30, v); let cr = smoothstep(0.055, 0.02, v); h = h + pow(cone, 1.7) * (560 + mtn(x * 1.6, y * 1.6, z * 1.6, 3) * 90) * (1 - cr) + cr * 400;
      let g = smoothstep(0.004, 0.030, L + fbm(x * 9, y * 9, z * 9, 3) * 0.010); h = mix(-9, h, g);
      return h + fbm(x * 15, y * 15, z * 15, 4) * 4 * (1 - D * 0.7) + fbm(x * 80, y * 80, z * 80, 2) * 0.6 * (1 - D);
    },
    biome(x, y, z, h) { x *= 7.2; y *= 7.2; z *= 7.2; if (gaV(x, y, z) < .27) return 'volcano'; if (h < 3) return 'lava'; if (gaD(x, y, z) > .5) return 'dunes'; if (gaB(x, y, z) > .5) return 'basalt'; return 'front'; },
    names: { volcano: 'Склон вулкана', lava: 'Лавовая река', dunes: 'Пепельные дюны', basalt: 'Базальтовый лес', front: 'Старый фронт' }, map: { volcano: [120, 70, 60], lava: [255, 120, 30], dunes: [150, 145, 150], basalt: [70, 70, 80], front: [110, 95, 85] },
    sea: { level: 0, deep: 0x1a0400, shallow: 0x301008, foam: 0x201010, amp: .2, crest: 30, chop: .2, lava: 1 },
    layers: ['ash', 'soil', 'lava', 'asphalt', 'basalt'], emis: V(20, 4.6, .7),
    surf: `x*=7.2;y*=7.2;z*=7.2; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; float D=gaD(x,y,z),v=gaV(x,y,z); alb=mix(vec3(.16,.135,.125),vec3(.30,.26,.235),n); alb=mix(alb,vec3(.40,.375,.365),D*.8); alb=mix(alb,vec3(.33,.17,.10),smoothstep(.62,.85,f+n*.3-.1)*.5*(1.-D)); third=mix(.34,0.,D); third=mix(third,.34,smoothstep(.6,.7,f)*(1.-D));
      steep=smoothstep(.24,.42,slope); alb=mix(alb,mix(vec3(.085,.082,.090),vec3(.16,.15,.155),f),steep); alb=mix(alb,vec3(.42,.36,.10),smoothstep(.74,.9,f)*steep*.5); float lv=smoothstep(4.,.3,h); alb=mix(alb,vec3(.07,.055,.05),lv*.9); third=mix(third,.67,lv);
      float cn=1.-smoothstep(.02,.30,v); float vein=smoothstep(.030,.0,abs(fbm(x*2.6+7.,y*2.6,z*2.6,4.)))*cn*smoothstep(.9,.5,slope); em=vein*.95+smoothstep(.05,.03,v)*.9; float ck=cellE(x*16.,y*16.,z*16.); em+=smoothstep(.05,.0,ck)*smoothstep(8.,1.,h)*.7; alb=mix(alb,vec3(.045),vein); alb=mix(alb,vec3(.16,.15,.145),siteW(d,0)*.6);`
  },
  liven: {
    R: 8000, maxH: 520, fn: [liC, liJ], cityLift: 30,
    height(x, y, z) {
      x = x * 8; y = y * 8; z = z * 8; let c = liC(x, y, z); let b = 70 + fbm(x * 0.5, y * 0.5, z * 0.5, 4) * 170 + fbm(x * 2.4, y * 2.4, z * 2.4, 4) * 46; b = max(b, 30);
      let up = smoothstep(0.022, 0.14, c + fbm(x * 4, y * 4, z * 4, 3) * 0.03); let h = mix(-5, b + 40, up); let q = stp(h + fbm(x * 5, y * 5, z * 5, 3) * 26, 46, 0.09); h = mix(h, q, 0.78);
      let is = smoothstep(0.16, 0.24, fbm(x * 5 + 8, y * 5, z * 5, 4)); h = h + is * 9 * (1 - up);
      return h + fbm(x * 17, y * 17, z * 17, 4) * 4.6 + fbm(x * 80, y * 80, z * 80, 2) * 0.5;
    },
    biome(x, y, z, h) { x *= 8; y *= 8; z *= 8; if (h < 2.4) return 'flood'; const c = liC(x, y, z); if (c < .09) return 'panels'; return liJ(x, y, z) > .5 ? 'mangrove' : 'ledge'; },
    names: { flood: 'Затопленная долина', panels: 'Поле солнечных обломков', mangrove: 'Проволочные мангры', ledge: 'Мокрые уступы' }, map: { flood: [60, 130, 140], panels: [120, 130, 120], mangrove: [60, 110, 70], ledge: [90, 95, 105] },
    sea: { level: 0, deep: 0x052326, shallow: 0x1c6a66, foam: 0xd8f0f0, amp: .3, crest: 9, chop: .8, rough: .05 },
    layers: ['moss', 'soil', 'basalt', 'asphalt', 'basalt'], emis: V(1.2, 2.6, 2.4),
    surf: `x*=8.;y*=8.;z*=8.; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; float J=liJ(x,y,z); alb=mix(vec3(.050,.095,.035),vec3(.13,.20,.065),n); alb=mix(alb,vec3(.12,.125,.13),(1.-J)*.55); third=(1.-J)*smoothstep(.45,.62,f)*.67; steep=smoothstep(.22,.38,slope); alb=mix(alb,mix(vec3(.075,.080,.090),vec3(.15,.155,.165),f),steep); alb=mix(alb,vec3(.07,.13,.04),steep*smoothstep(.55,.72,n)*.7); float be=smoothstep(3.,.4,h); alb=mix(alb,vec3(.13,.12,.10),be); third=mix(third,.34,be); em=0.; alb=mix(alb,vec3(.10,.105,.12),siteW(d,0)*.7);`
  },
  pogost: {
    R: 8400, maxH: 480, fn: [poM, poS, poC], cityLift: 18,
    height(x, y, z) {
      x = x * 8.4; y = y * 8.4; z = z * 8.4; let m = poM(x, y, z); let S = poS(x, y, z); let c = poC(x, y, z);
      let h = 62 + fbm(x * 0.5, y * 0.5, z * 0.5, 3) * 70 + fbm(x * 2.6, y * 2.6, z * 2.6, 4) * 22; let w = fbm(x * 1.3, y * 1.3, z * 1.3, 3); let du = 1 - abs(sin((x * 0.6 + z * 0.8 + w * 0.42 + y * 0.3) * 21)); let dm = smoothstep(0.02, -0.08, m) * (1 - S); h = h + dm * du * du * 24;
      h = mix(h, 46 + fbm(x * 0.5, y * 0.5, z * 0.5, 3) * 12, S * smoothstep(0.08, 0.04, m));
      let t1 = smoothstep(0.085, 0.105, m); let t2 = smoothstep(0.15, 0.165, m); let t3 = smoothstep(0.215, 0.225, m); h = h + (t1 * 74 + t2 * 62 + t3 * 66) + (t1 - t2) * smoothstep(0.105, 0.15, m) * 16;
      let g = smoothstep(0.010, 0.030, c) * 0.42 + smoothstep(0.040, 0.050, c) * 0.30 + smoothstep(0.068, 0.078, c) * 0.28; h = mix(-5, h, g);
      return h + fbm(x * 18, y * 18, z * 18, 4) * 3 * (1 - S * 0.8) * (1 - dm * 0.7) + fbm(x * 90, y * 90, z * 90, 2) * 0.4;
    },
    biome(x, y, z, h) { x *= 8.4; y *= 8.4; z *= 8.4; const m = poM(x, y, z), c = poC(x, y, z); if (c < .078) return h < 3 ? 'river' : 'canyon'; if (m > .085) return 'mesa'; if (poS(x, y, z) > .5) return 'salt'; if (m < -.03) return 'dunes'; return 'steppe'; },
    names: { river: 'Река в каньоне', canyon: 'Красный каньон', mesa: 'Столовые горы', salt: 'Солончак', dunes: 'Дюны затонувшего города', steppe: 'Сухая степь' }, map: { river: [90, 140, 130], canyon: [200, 100, 70], mesa: [190, 90, 60], salt: [235, 230, 220], dunes: [230, 190, 120], steppe: [190, 160, 110] },
    sea: { level: 0, deep: 0x1c4a44, shallow: 0x5a9a80, foam: 0xf4f0e0, amp: .3, crest: 9, chop: .7 },
    layers: ['sand', 'soil', 'cracked', 'asphalt', 'strata'],
    surf: `x*=8.4;y*=8.4;z*=8.4; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; float S=poS(x,y,z),m=poM(x,y,z); alb=mix(vec3(.50,.34,.19),vec3(.68,.50,.30),n); float gy=smoothstep(-.03,.03,m)*(1.-S); alb=mix(alb,vec3(.42,.30,.19),gy*.6); third=gy*.34*smoothstep(.4,.6,f+.1); alb=mix(alb,vec3(.40,.38,.17),gy*smoothstep(.6,.8,fbm(x*6.,y*6.,z*6.,4.)+.5)*.5);
      float sl=S*(1.-smoothstep(.03,.1,slope))*smoothstep(.075,.03,m); alb=mix(alb,vec3(.80,.77,.72),sl); third=mix(third,.67,sl); steep=smoothstep(.20,.36,slope); float st=.5+.5*sin(h*.42+n*3.+f*1.4),s2=.5+.5*sin(h*.13+n*2.); vec3 rk=mix(vec3(.42,.145,.075),vec3(.62,.32,.18),st); rk=mix(rk,vec3(.66,.50,.36),s2*s2*.5); alb=mix(alb,rk,steep); float wt=smoothstep(4.,.5,h); alb=mix(alb,vec3(.33,.27,.16),wt*.7); alb=mix(alb,vec3(.14,.22,.07),smoothstep(5.,1.5,h)*smoothstep(.2,1.4,h)*.8); em=0.; alb=mix(alb,vec3(.42,.32,.22),siteW(d,0)*.5);`
  },
  bezdon: {
    R: 8600, maxH: 420, fn: [beI, beA], islandCity: 1, crater,
    height(x, y, z) {
      x = x * 8.6; y = y * 8.6; z = z * 8.6; let f = beI(x, y, z); let r = beA(x, y, z); let q = fbm(x * 2.6, y * 2.6, z * 2.6, 4);
      let h = -46 + smoothstep(0.62, 0.30, f + q * 0.16) * 34; let R1 = 0.17 + 0.15 * r; let a = smoothstep(R1 + 0.12, R1 - 0.10, f + q * 0.22) * smoothstep(0.80, 0.90, r); h = h + a * 20;
      let fang = smoothstep(R1 + 0.0, R1 - 0.16, f + q * 0.2); let tilt = 0.55 + 0.9 * (fbm(x * 1.2 + r * 30, y * 1.2, z * 1.2, 2) + 0.35); let rg = mtn(x * 1.5 + 4, y * 1.5, z * 1.5, 3); h = h + fang * smoothstep(0.84, 0.93, r + q * 0.3) * (40 + 90 * r) * tilt * (0.45 + 0.75 * rg);
      let ck = smoothstep(0.02, 0.10, a) * (1 - smoothstep(0.9, 1, a)); let cl = smoothstep(0.10, 0.26, fbm(x * 3.2 + 40, y * 3.2, z * 3.2, 4) + 0.12); h = h + ck * cl * 14; h = h + smoothstep(0.17, 0.24, fbm(x * 4 + 9, y * 4, z * 4, 4)) * 9 * smoothstep(0.60, 0.40, f);
      return h + fbm(x * 15, y * 15, z * 15, 4) * 4.4 + fbm(x * 80, y * 80, z * 80, 2) * 0.5;
    },
    biome(x, y, z, h) { x *= 8.6; y *= 8.6; z *= 8.6; if (h < 0) return h > -14 ? 'reef' : 'sea'; if (h < 5) return 'beach'; return h > 60 ? 'fang' : 'downs'; },
    names: { sea: 'Открытое море', reef: 'Коралловая отмель', beach: 'Белый пляж', fang: 'Базальтовые клыки', downs: 'Ветреные склоны' }, map: { sea: [30, 80, 130], reef: [60, 170, 170], beach: [240, 225, 190], fang: [90, 130, 70], downs: [120, 170, 80] },
    sea: { level: 0, deep: 0x053a56, shallow: 0x2cc4be, foam: 0xf6fcff, rough: .07, amp: 9, crest: 5, chop: 1.1, fade: 60, wave(x, y, z, t) { let a = sin((x * 0.8 + z * 0.5 + y * 0.33) * 0.0165 + t * 0.42); let b = sin((x * -0.4 + z * 0.85 + y * 0.3) * 0.027 - t * 0.53 + a * 0.6); let c1 = sin((x * 0.3 - z * 0.6 + y * 0.74) * 0.063 + t * 0.9); let p = 1 - abs(a); let q = 1 - abs(b); return (p * p * 1.5 + q * q * 0.8 - 0.75) * 4.6 + c1 * 0.7 + sin((x + z * 0.7) * 0.13 + t * 1.6) * 0.25; } },
    layers: ['grass', 'soil', 'sand', 'moss', 'strata'],
    surf: `x*=8.6;y*=8.6;z*=8.6; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; alb=mix(vec3(.105,.15,.05),vec3(.20,.24,.085),n); alb=mix(alb,vec3(.34,.36,.12),smoothstep(.6,.8,fbm(x*6.,y*6.,z*6.,4.)+.5)*.5); steep=smoothstep(.26,.42,slope); alb=mix(alb,mix(vec3(.10,.105,.115),vec3(.21,.215,.225),f),steep); alb=mix(alb,vec3(.14,.22,.06),steep*smoothstep(.62,.8,n)*.6); { float cw=siteW(d,0); alb=mix(alb,mix(vec3(.50,.41,.28),vec3(.70,.60,.44),f)*(.8+.4*n),steep*cw); float pt=smoothstep(.50,.66,fbm(x*40.,y*40.,z*40.,3.)*.7+f*.55+.1); alb=mix(alb,vec3(.40,.31,.19),pt*cw*(1.-steep)*.75); third=max(third,pt*cw*.34*(1.-steep)); } float be=smoothstep(5.,2.6,h+(f-.5)*2.5); alb=mix(alb,vec3(.80,.74,.60),be*(1.-steep*.8)); third=be*.67*(1.-steep*.5); alb=mix(alb,vec3(.62,.60,.50),smoothstep(-1.,-6.,h)*(1.-steep)); float co=smoothstep(.62,.70,fbm(x*26.,y*26.,z*26.,4.)+.5)*smoothstep(-1.5,-3.,h)*smoothstep(-15.,-9.,h); alb=mix(alb,mix(vec3(.80,.22,.24),vec3(.85,.42,.55),f),co); alb=mix(alb,vec3(.10,.13,.12),smoothstep(2.4,.2,h)*steep*.7);`
  },
  stuzhen: {
    R: 7800, maxH: 900, fn: [stM, stL, stK], cityLift: 46,
    height(x, y, z) {
      x = x * 7.8; y = y * 7.8; z = z * 7.8; let M = stM(x, y, z); let L = stL(x, y, z); let K = stK(x, y, z);
      let h = 30 + fbm(x * 0.6, y * 0.6, z * 0.6, 3) * 70 + fbm(x * 2.6, y * 2.6, z * 2.6, 4) * 34; h = max(h, 4); h = h + M * mtn(x * 0.52 + 2, y * 0.52, z * 0.52, 4) * 720;
      let gl = smoothstep(0.10, 0.2, fbm(x * 0.5 + 5, y * 0.5 + 70, z * 0.5, 3)) * (1 - K); let e = cellE(x * 9 + fbm(x * 3, y * 3, z * 3, 2), y * 26, z * 9); h = h + gl * (34 - (1 - smoothstep(0.0, 0.16, e)) * 15);
      h = mix(h, -7, smoothstep(-0.045, -0.10, L + fbm(x * 5, y * 5, z * 5, 3) * 0.05) * (1 - M * 0.7)); h = h + K * ridge(x * 3.2, y * 3.2, z * 3.2, 4) * 40;
      let r2 = h + fbm(x * 15, y * 15, z * 15, 4) * 4.4 + fbm(x * 80, y * 80, z * 80, 2) * 0.4; return max(r2, 0.02 + smoothstep(0.5, -2, r2) * 0.0);
    },
    biome(x, y, z, h) { x *= 7.8; y *= 7.8; z *= 7.8; if (h < .5) return 'lake'; if (stM(x, y, z) > .4 && h > 210) return 'peaks'; if (stK(x, y, z) > .5) return 'crystal'; if (fbm(x * .5 + 5, y * .5 + 70, z * .5, 3) > .15) return 'glacier'; return 'taiga'; },
    names: { lake: 'Замёрзшее озеро', peaks: 'Белые пики', crystal: 'Кристальные гряды', glacier: 'Синий ледник', taiga: 'Заиндевелая тайга' }, map: { lake: [90, 150, 200], peaks: [245, 248, 255], crystal: [200, 180, 240], glacier: [150, 210, 240], taiga: [170, 195, 200] },
    layers: ['snow', 'snow', 'ice', 'ice', 'rock'], emis: V(.25, 1.5, 2.6),
    surf: `x*=7.8;y*=7.8;z*=7.8; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; float K=stK(x,y,z); alb=mix(vec3(.72,.79,.90),vec3(.90,.94,.985),n); float gl=smoothstep(.12,.2,fbm(x*.5+5.,y*.5+70.,z*.5,3.))*(1.-K); steep=smoothstep(.34,.52,slope); vec3 rk=mix(vec3(.20,.22,.28),vec3(.36,.38,.46),f); vec3 ic=mix(vec3(.18,.50,.74),vec3(.46,.76,.92),f); alb=mix(alb,mix(rk,ic,gl),steep); third=gl*smoothstep(.12,.3,slope)*.67; float ge=cellE(x*9.+fbm(x*3.,y*3.,z*3.,2.),y*26.,z*9.); alb=mix(alb,vec3(.08,.36,.62),gl*smoothstep(.12,.02,ge)); em=gl*smoothstep(.05,.0,ge)*.22;
      float lk=smoothstep(.45,.12,h)*(1.-smoothstep(.02,.06,slope)); vec3 lc=mix(vec3(.055,.16,.28),vec3(.16,.34,.50),smoothstep(.3,.8,n)); float ck=min(cellE(x*13.,y*13.,z*13.),cellE(x*41.+3.,y*41.,z*41.)*1.6); lc=mix(lc,vec3(.70,.84,.94),smoothstep(.045,.0,ck)*.8); lc=mix(lc,vec3(.80,.88,.96),smoothstep(.60,.72,fbm(x*8.,y*8.,z*8.,4.)+.5)*.8); alb=mix(alb,lc,lk); third=mix(third,1.,lk); steep*=1.-lk;`
  },
  micel: {
    R: 7000, maxH: 420, fn: [miS, miC], cityLift: 26,
    height(x, y, z) {
      x = x * 7; y = y * 7; z = z * 7; let s = miS(x, y, z); let C = miC(x, y, z); let h = 18 + fbm(x * 0.6, y * 0.6, z * 0.6, 3) * 60 + s * 120 + fbm(x * 3, y * 3, z * 3, 4) * 24; h = mix(h, h * 0.16 + 0.4, smoothstep(16, 2, h));
      let b = 1 - cellF(x * 4.6 + s, y * 4.6, z * 4.6); h = h + max(b, 0) * 12 * smoothstep(2, 10, h); h = h + smoothstep(0.08, 0.24, s) * mtn(x * 0.9, y * 0.9, z * 0.9, 3) * 260;
      let hm = smoothstep(0.14, 0.24, fbm(x * 9, y * 9, z * 9, 3) + 0.12); h = h + hm * 1.7 * smoothstep(3.5, 0.5, h);
      return h + fbm(x * 18, y * 18, z * 18, 4) * 3.2 * smoothstep(-2, 6, h) + fbm(x * 80, y * 80, z * 80, 2) * 0.5;
    },
    biome(x, y, z, h) { x *= 7; y *= 7; z *= 7; if (h < 1.8) return 'bog'; if (miC(x, y, z) > .5) return 'coral'; if (h > 85) return 'heights'; return 'shroomwood'; },
    names: { bog: 'Споровые болота', coral: 'Коралловые заросли', heights: 'Корневые гряды', shroomwood: 'Грибной лес' }, map: { bog: [60, 130, 130], coral: [220, 120, 110], heights: [130, 150, 130], shroomwood: [90, 140, 80] },
    sea: { level: 0, deep: 0x07383c, shallow: 0x2aa398, glow: 0x02221f, foam: 0xd8fff4, rough: .06, amp: .25, crest: 9, chop: .5 },
    layers: ['moss', 'soil', 'leaf', 'moss', 'rock'], emis: V(.05, .9, .75),
    surf: `x*=7.;y*=7.;z*=7.; float n=fbm(x*3.,y*3.,z*3.,5.)+.5,f=fbm(x*20.,y*20.,z*20.,4.)+.5; float C=miC(x,y,z); alb=mix(vec3(.075,.15,.05),vec3(.17,.27,.07),n); alb=mix(alb,vec3(.30,.20,.17),C*smoothstep(.45,.65,f)*.55); third=smoothstep(.62,.75,f)*.34; steep=smoothstep(.26,.44,slope); alb=mix(alb,mix(vec3(.17,.165,.15),vec3(.32,.31,.28),f),steep); alb=mix(alb,vec3(.10,.17,.05),steep*smoothstep(.5,.7,n)*.7); float be=smoothstep(1.6,.2,h); alb=mix(alb,vec3(.10,.11,.07),be); third=mix(third,.34,be); em=smoothstep(.03,.0,abs(fbm(x*7.,y*7.,z*7.,4.)))*smoothstep(.55,.75,n)*.35*(1.-steep);`
  }
};
for (const k in LAND) { WORLDS[k].land = LAND[k]; WORLDS[k].fn = [...WORLDS[k].fn, ...LAND[k].fn]; }
export const biomeOf = (key, v, h) => { const w = WORLDS[key]; return w ? w.biome(v.x, v.y, v.z, h) : ''; };
