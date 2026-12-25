// orbit.js — планеты издалека. С орбиты настоящий рельеф рассыпается в рябь и комки, поэтому вдали планету
// рисует отдельная картина: материки с отмывкой, моря с бирюзовыми отмелями, шапки, вихри облаков с тенью,
// рассветная кайма и огни ночной стороны. Высоты берутся из той же функции, что и вблизи, так что берега совпадают.
import { THREE, V3, U, Q, fsMat, fsPass, clamp, smoothstep, mix, TAU, RNG } from './core.js';

const c = (r, g, b) => V3(r, g, b);
export const orbE = { value: V3(11, 9.2, 6.8) }; // свет светила, один на все планеты
export const orbV = { value: new THREE.Vector4(0, 0, 0, 0) }; // вуаль вечернего неба: цвет и доля
// a, b, c — три больших тона суши; hi — нагорья от h0 до h1; sn — снег от s0 до s1; cap — широта полярной шапки (синус);
// shal/deep, dp — вода у берега и на глубине; cov — сколько облаков; cl/cs — свет и тень облака; rim — воздух на краю;
// nt — тёмная сторона; li — огни (цвет, густота); cy — вихри; ring — кольцо
export const PAL = {
  kuranty: { a: c(.54, .29, .095), b: c(.36, .110, .045), c: c(.64, .43, .20), hi: c(.46, .27, .19), h0: 150, h1: 330, sn: c(.88, .82, .74), s0: 360, s1: 470, cap: .93, sand: c(.78, .62, .38), shal: c(.115, .47, .46), deep: c(.012, .115, .185), dp: 10, rel: 2.2, cov: .78, cl: c(1, .95, .87), cs: c(.50, .42, .62), rim: c(.62, .80, 1.05), nt: c(.050, .044, .110), li: [1.0, .56, .20, .55], cy: 4, ring: { r0: 1.40, r1: 1.86, c1: c(.92, .62, .30), c2: c(.50, .30, .20), tilt: [.42, .16] } },
  lo: { a: c(.170, .360, .062), b: c(.066, .215, .070), c: c(.52, .52, .135), hi: c(.33, .34, .24), h0: 260, h1: 480, sn: c(.93, .95, .98), s0: 440, s1: 620, cap: .92, sand: c(.74, .66, .42), shal: c(.120, .56, .52), deep: c(.012, .155, .270), dp: 6, rel: 1.9, cov: .70, cl: c(1, .98, .94), cs: c(.46, .54, .78), rim: c(.45, .82, 1.15), nt: c(.026, .052, .110), li: [1.0, .82, .36, .40], cy: 5 },
  gar: { a: c(.082, .064, .062), b: c(.150, .100, .088), c: c(.056, .048, .054), hi: c(.21, .092, .056), h0: 200, h1: 460, sn: null, cap: 2, sand: c(.42, .13, .035), shal: c(.95, .30, .045), deep: c(1.0, .50, .10), dp: 8, rel: 2.0, cov: .56, cl: c(.86, .66, .54), cs: c(.32, .22, .28), rim: c(1.10, .55, .32), nt: c(.060, .030, .042), li: [1.0, .42, .12, .60], cy: 3, lava: 1 },
  liven: { a: c(.060, .130, .150), b: c(.120, .090, .220), c: c(.045, .175, .155), hi: c(.170, .170, .270), h0: 150, h1: 340, sn: null, cap: 2, sand: c(.18, .26, .30), shal: c(.050, .36, .42), deep: c(.010, .060, .130), dp: 9, rel: 2.0, cov: .70, cl: c(.86, .90, 1.02), cs: c(.36, .34, .66), rim: c(.55, .62, 1.25), nt: c(.034, .032, .125), li: [1.0, .34, .86, 1.0], li2: [.18, .90, 1.0], cy: 7 },
  pogost: { a: c(.74, .47, .230), b: c(.56, .235, .110), c: c(.84, .66, .42), hi: c(.62, .30, .170), h0: 140, h1: 300, sn: c(.92, .88, .80), s0: 1e5, s1: 1e5 + 1, cap: .95, sand: c(.90, .80, .60), shal: c(.30, .62, .52), deep: c(.060, .250, .250), dp: 7, rel: 2.6, cov: .36, cl: c(1, .94, .84), cs: c(.62, .46, .54), rim: c(.95, .82, .86), nt: c(.070, .040, .090), li: [1.0, .60, .30, .12], cy: 3 },
  bezdon: { a: c(.260, .40, .115), b: c(.120, .280, .100), c: c(.56, .54, .24), hi: c(.34, .33, .30), h0: 60, h1: 130, sn: c(.95, .97, 1), s0: 1e5, s1: 1e5 + 1, cap: .95, sand: c(.94, .86, .66), shal: c(.075, .54, .52), deep: c(.004, .062, .200), dp: 44, rel: 1.8, cov: .62, cl: c(1, .99, .96), cs: c(.44, .56, .86), rim: c(.40, .84, 1.25), nt: c(.016, .046, .125), li: [1.0, .80, .46, .30], cy: 8 },
  stuzhen: { a: c(.34, .48, .70), b: c(.20, .30, .58), c: c(.46, .56, .76), hi: c(.27, .28, .50), h0: 200, h1: 420, sn: c(.70, .78, .92), s0: 380, s1: 520, cap: .84, sand: c(.46, .60, .78), shal: c(.14, .50, .66), deep: c(.030, .160, .330), dp: 9, rel: 3.2, cov: .48, cl: c(.92, .92, 1), cs: c(.40, .42, .80), rim: c(.60, .86, 1.30), nt: c(.040, .050, .150), li: [.55, .85, 1.0, .35], cy: 4, ring: { r0: 1.34, r1: 1.62, c1: c(.80, .90, 1.0), c2: c(.52, .60, .86), tilt: [-.34, .30] } },
  micel: { a: c(.220, .330, .080), b: c(.350, .130, .150), c: c(.130, .300, .210), hi: c(.46, .260, .250), h0: 120, h1: 260, sn: null, cap: 2, sand: c(.52, .46, .26), shal: c(.150, .56, .48), deep: c(.020, .170, .190), dp: 8, rel: 2.0, cov: .56, cl: c(1, .93, .87), cs: c(.60, .44, .58), rim: c(.70, .98, .86), nt: c(.034, .046, .078), li: [.30, 1.0, .72, .70], cy: 4 }
};

const DIRF = `vec3 dirF(int f,vec2 p){ return normalize(f==0?vec3(1.,-p.y,-p.x):f==1?vec3(-1.,-p.y,p.x):f==2?vec3(p.x,1.,p.y):f==3?vec3(p.x,-1.,-p.y):f==4?vec3(p.x,-p.y,1.):vec3(-p.x,-p.y,-1.)); }\n`;
const SIZE = { low: 256, medium: 384, high: 512, ultra: 768 };
const orbQ = () => { const m = /[?&]orb=(\d+)/.exec(typeof location === 'undefined' ? '' : location.search); return m ? +m[1] : SIZE[Q.key] || 512; };

// картина поверхности: куб 6×S², цвет + (вода 0…0.5 суша 0.5…1 огни)
export function bakeOrbit(p) {
  const T = p.terrain, d = p.d, P = PAL[p.key], S = orbQ(), sea = d.sea, lava = sea && sea.lava ? 1 : 0;
  const hc = new THREE.WebGLCubeRenderTarget(S, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
  const rt = new THREE.WebGLCubeRenderTarget(S, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); rt.texture.anisotropy = 4;
  const uF = { value: 0 };
  const mH = fsMat(T.lib + DIRF + `uniform int uF; void main(){ vec3 d=dirF(uF,vUv*2.-1.); o=vec4(hAt(d),0.,0.,1.); }`, { ...T.bu, uF });
  const v = x => ({ value: x });
  const mP = fsMat(T.lib + DIRF + /* glsl */`uniform int uF; uniform samplerCube tHc; uniform vec3 uSunL,cA,cB,cC,cHi,cSn,cSa,cSh,cDe; uniform vec4 uHh,uLi; uniform vec3 uMi; uniform float uSeaL;
    float HT(vec3 d){ return textureLod(tHc,d,0.).r; }
    void main(){ vec3 d=dirF(uF,vUv*2.-1.); float h=HT(d); vec3 u=abs(d.y)<.95?vec3(0.,1.,0.):vec3(1.,0.,0.); vec3 Tn=normalize(cross(u,d)),Bn=cross(d,Tn);
      float e=${(1.6 / S).toFixed(5)}*1.6; vec2 g1=vec2(HT(d+Tn*e)-HT(d-Tn*e),HT(d+Bn*e)-HT(d-Bn*e))/(2.*e*uR); float e2=e*5.; vec2 g2=vec2(HT(d+Tn*e2)-HT(d-Tn*e2),HT(d+Bn*e2)-HT(d-Bn*e2))/(2.*e2*uR);
      vec3 N=normalize(d-(Tn*g1.x+Bn*g1.y)*1.1-(Tn*g2.x+Bn*g2.y)*2.6); float rl=dot(N,uSunL)-dot(d,uSunL);
      float n1=fbm(d.x*1.05+3.,d.y*1.35,d.z*1.05,3.),n2=fbm(d.x*2.7,d.y*3.3+9.,d.z*2.7,4.),n4=fbm(d.x*15.,d.y*15.,d.z*15.+4.,4.);
      vec3 a=mix(cA,cB,smoothstep(-.20,.24,n1+n4*.12)); a=mix(a,cC,smoothstep(-.02,.30,n2-n1*.30+n4*.12)*.80); a=mix(a,cHi,smoothstep(uHh.x,uHh.y,h+n4*110.)*.85);
      float dh=h-uSeaL; a=mix(a,cSa,smoothstep(16.,1.,dh+n4*8.)*.70); a*=.95+.20*n4+.14*n2;
      float cap=smoothstep(uMi.x,uMi.x+.035,abs(d.y)+n2*.13+n4*.05); float sn=max(smoothstep(uHh.z,uHh.w,h+n4*120.),cap); a=mix(a,cSn,sn);
      a*=clamp(1.+rl*uMi.z,.50,1.55);
      float w=smoothstep(1.2,-1.2,dh); vec3 wc=mix(cSh,cDe,pow(smoothstep(0.,uMi.y,-dh+n4*uMi.y*.35),.62)); a=mix(a,wc,w*(1.-cap));
      float A=mix(.5,0.,w*(1.-cap));
      // поселения: гроздья огней у воды и на равнинах; сами города видно и днём — светлая брусчатка
      vec3 ce=cell3(d*92.),cg=cell3(d*11.+4.); float den=smoothstep(.62,.05,cg.x+n2*.5)*step(1.-uLi.w*.95,cg.z)*(.55+.45*smoothstep(200.,10.,dh)); float sp=smoothstep(.46,.10,ce.x)*step(1.-den*1.05,ce.z)+den*den*.10; float web=${P.li2 ? 'smoothstep(.040,.008,cg.y-cg.x)*.75+smoothstep(.10,.02,ce.y-ce.x)*.42*den' : 'smoothstep(.024,.005,cg.y-cg.x)*.26*smoothstep(1.,.3,cg.x)'}; float L=clamp((sp+web)*(1.-w)*(1.-sn),0.,1.); A=max(A,.5+.5*L*step(w,.5));
      float cw=length(d-uS[0].xyz)*uR; { vec3 cb=cell3(d*260.); vec3 rf=mix(cHi*.9,vec3(.62,.55,.46),step(.5,cb.z)*.7); rf*=.62+.5*smoothstep(.05,.2,cb.y-cb.x); a=mix(a,rf,smoothstep(230.,196.,cw)*.85); } if(cw<215.) A=max(A,.80);
      ${lava ? 'A=mix(A,1.,w); a=mix(a,mix(vec3(1.,.30,.04),vec3(1.,.62,.16),smoothstep(0.,9.,-dh)),w);' : ''}
      o=vec4(sqrt(clamp(a,0.,1.)),A); }`,
    { ...T.bu, uF, tHc: v(hc.texture), uSunL: v(p.sunL.clone()), cA: v(P.a), cB: v(P.b), cC: v(P.c), cHi: v(P.hi), cSn: v(P.sn || c(1, 1, 1)), cSa: v(P.sand), cSh: v(P.shal), cDe: v(P.deep), uHh: v(new THREE.Vector4(P.h0, P.h1, P.sn ? P.s0 : 1e5, P.sn ? P.s1 : 1e5 + 1)), uMi: v(V3(P.cap, P.dp, P.rel)), uLi: v(new THREE.Vector4(...P.li)), uSeaL: v(sea ? sea.level : -1e5) });
  const run = r => {
    for (let f = 0; f < 6; f++) { uF.value = f; fsPass(r, mH, hc, f); }
    rt.texture.generateMipmaps = false; for (let f = 0; f < 6; f++) { uF.value = f; if (f === 5) rt.texture.generateMipmaps = true; fsPass(r, mP, rt, f); }
  r.setRenderTarget(null); mH.dispose(); mP.dispose(); hc.dispose(); return rt;
  }; return { m: [mH, mP], run };
}
export const orbitK = a => smoothstep(.45, 1.05, a), cloudK = a => smoothstep(.17, .40, a);

let SPH = null, SPL = null;
export class Orbit {
  constructor(p) {
    this.p = p; const P = this.P = PAL[p.key], d = p.d, R = p.R; this.k = 0; this.g = new THREE.Group(); this.rt = null;
    SPH = SPH || new THREE.SphereGeometry(1, 144, 90); SPL = SPL || new THREE.SphereGeometry(1, 56, 36);
    const r = RNG(R + 11), cy = Array.from({ length: 8 }, (_, i) => { const y = r.range(-.72, .72), a = r() * TAU, q = Math.sqrt(1 - y * y); const s = i < P.cy ? r.range(.16, .40) * (r() < .5 ? -1 : 1) * (y > 0 ? 1 : -1) : 1e4; return new THREE.Vector4(q * Math.cos(a), y, q * Math.sin(a), s); });
    const v = x => ({ value: x });
    this.u = { tP: v(null), tN3: U.tNoise3, uSunL: v(V3(0, 0, 1)), uCamL: v(V3()), uR: v(R), uE: orbE, uK: v(1), uKc: v(1), uT: U.uTime, uCy: v(cy), uCv: v(P.cov), cCl: v(P.cl), cCs: v(P.cs), cRim: v(P.rim), cNt: v(P.nt), cL1: v(V3(...P.li)), cL2: v(V3(...(P.li2 || P.li))), uLv: v(P.lava || 0), uSx: v(V3()), uRg: v(new THREE.Vector4(0, 0, 0, 0)), uRn: v(V3(0, 1, 0)), uQd: v(1), uVe: orbV, uPs: v(1), uDm: v(1), uSd: v(V3(r(), r(), r())) };
    this.m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `out vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(position,1.)); }`, fragmentShader: /* glsl */`precision highp float; precision highp sampler3D; in vec3 vL; out vec4 o;
      uniform samplerCube tP; uniform sampler3D tN3; uniform vec3 uSunL,uCamL,uE,cCl,cCs,cRim,cNt,cL1,cL2,uSx,uRn; uniform vec3 uSd; uniform vec4 uCy[8],uRg,uVe; uniform float uR,uK,uKc,uT,uCv,uLv,uQd,uPs,uDm;
      vec3 swirl(vec3 d){ for(int i=0;i<8;i++){ vec4 q=uCy[i]; if(q.w>1e3) break; float l=length(d-q.xyz)/abs(q.w); if(l>2.6) continue; float a=sign(q.w)*2.9*exp(-l*l*1.15)/(.30+l)*.55; float cs=cos(a),sn=sin(a); d=d*cs+cross(q.xyz,d)*sn+q.xyz*dot(q.xyz,d)*(1.-cs); } return d; }
      // плотность облаков: крупные гряды вдоль широт, внутри клубы, по краю рвань
      float cl(vec3 q,float det){ vec3 w=textureLod(tN3,q*.31+uSd.zxy,0.).rgb-.5; vec3 p=q*vec3(1.,1.75,1.)+w*.34+uSd; float a=textureLod(tN3,p*.40+.41,0.).r,b=textureLod(tN3,p*.83+.2,0.).g,e=textureLod(tN3,p*2.3+.7,0.).g; float v=a*.62+b*.30+e*.16; if(det>.5) v+=(textureLod(tN3,p*6.1+.3,0.).g-.55)*.07; if(det>1.5) v+=(textureLod(tN3,p*14.3+.1,0.).g-.55)*.055+(textureLod(tN3,p*33.+.6,0.).g-.55)*.032; return v; }
      void main(){ vec3 d=normalize(vL); vec3 Vv=uCamL-d*uR; float D=length(Vv); vec3 V=Vv/D; float nv=clamp(dot(d,V),0.,1.),nl=dot(d,uSunL);
        vec4 T=textureLod(tP,d,max(log2(D*uPs)-.5*log2(max(nv,.2))-.35,0.)); vec3 alb=T.rgb*T.rgb; float wat=smoothstep(.47,.30,T.a),em=smoothstep(.54,1.,T.a);
        float day=smoothstep(-.10,.46,nl); vec3 st=mix(vec3(1.,.30,.13),vec3(1.),smoothstep(-.06,.36,nl)); vec3 E=uE*.3183*day*st;
        float a0=uT*.0011,cs=cos(a0),sn=sin(a0); vec3 q=vec3(d.x*cs-d.z*sn,d.y,d.x*sn+d.z*cs),Ls=vec3(uSunL.x*cs-uSunL.z*sn,uSunL.y,uSunL.x*sn+uSunL.z*cs); vec3 Lt=Ls-q*dot(Ls,q); Lt/=max(length(Lt),.25);
        vec3 qs=swirl(q); float th=mix(.70,.50,uCv); float n0=cl(qs,uQd),n1=cl(swirl(normalize(q+Lt*.020)),0.),n2=cl(swirl(normalize(q+Lt*.045)),0.);
        float cd=smoothstep(th,th+.045,n0),cs1=smoothstep(th-.01,th+.07,n2);
        // земля и вода
        vec3 g=alb*(E*(1.-.62*cs1)+cNt*(.30+.70*day)*.9); g+=alb*cNt*.0;
        if(wat>.001){ vec3 H=normalize(uSunL+V); float sp=pow(max(dot(H,d),0.),42.)*.55+pow(max(dot(H,d),0.),420.)*2.6; g+=wat*E*vec3(1.,.90,.72)*sp*(1.-cs1)*(1.-cd); g+=wat*cRim*E*.10*pow(1.-nv,2.); }
        // облако: освещённый край, холодная тень, внутри мягкая лепка
        float li=clamp(.52+(n0-n1)*7.5,0.,1.); li=mix(li,smoothstep(.30,.70,li),.65); float core=smoothstep(th+.02,th+.20,n0); vec3 cc=mix(cCs*.62,cCl*1.06,li*(.72+.28*core)); vec3 cE=E*1.02+cNt*(.35+.65*day); cc*=cE; float ca=cd*(.90-.12*(1.-core)); g=mix(g,cc,ca);
        // высокая прозрачная пелена
        float ci=textureLod(tN3,qs*vec3(.9,3.6,.9)+vec3(.2,uT*.0004,.6),0.).r; g=mix(g,cCl*E,smoothstep(.56,.80,ci)*.22*(1.-cd));
        // огни ночной стороны
        float ng=smoothstep(.10,-.16,nl)*(1.-cd*.82); vec3 lc=mix(cL1,cL2,step(.5,fract(d.x*17.+d.y*11.+d.z*23.))); g+=lc*em*em*ng*.62*uE*.22; g+=uLv*alb*em*(1.-cd*.75)*uE*.16*(.55+.45*ng);
        // тень кольца на планете
        if(uRg.x>0.){ float dn=dot(uSunL,uRn),h0=dot(d,uRn); float tr=-h0/(abs(dn)<1e-3?1e-3:dn); if(tr>0.){ float rr=length(d+uSunL*tr); float s=smoothstep(uRg.x,uRg.x+.03,rr)*smoothstep(uRg.y,uRg.y-.03,rr); g*=1.-.50*s*day*(.65+.35*sin(rr*61.)); } }
        // воздух: дымка к краю, рассветная полоса, светлый серп
        float f=1.-nv,air=.05+.95*pow(f,2.7); float sk=smoothstep(-.22,.50,nl); vec3 rc=mix(vec3(1.,.42,.26)*.85,cRim,smoothstep(-.04,.40,nl)); g=mix(g,rc*uE*.3183*sk*.92,air*.80*sk); g+=rc*uE*.3183*sk*pow(f,7.)*.9; g+=cRim*cNt*pow(f,3.)*1.4;
        g=mix(g,uVe.rgb*(.55+.45*day)+rc*uE*.3183*sk*.10,uVe.a); if(!(g.r+g.g+g.b<1e6)) g=vec3(0.); g=mix(mix(cc,rc*uE*.3183*sk*.92,air*.6*sk),g,uK); float al=mix(ca*uKc,1.,uK)*mix(smoothstep(.02,.34,nv),1.,smoothstep(.75,.97,uK)); if(al<.004) discard; o=vec4(max(g,0.)*uDm,al); }` });
    this.mesh = new THREE.Mesh(SPH, this.m); this.mesh.frustumCulled = false; this.g.add(this.mesh);
    if (P.ring && Q.key !== 'low') this.ring(P.ring);
  }
  // кольцо: тонкие полосы пыли и осколков, полупрозрачные, с тенью планеты
  ring(o) {
    const n = 220, V = [], I = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU; for (const k of [0, 1]) V.push(Math.cos(a) * mix(o.r0, o.r1, k), 0, Math.sin(a) * mix(o.r0, o.r1, k)); } for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); G.setIndex(I); const u = this.u, v = x => ({ value: x });
    this.qr = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tilt[0], 0, o.tilt[1])); this.rn = V3(0, 1, 0).applyQuaternion(this.qr); u.uRg.value.set(o.r0, o.r1, 0, 0); u.uRn.value.copy(this.rn); this.ur = { uE: u.uE, uSunL: v(V3()), uCam: v(V3()), uR: u.uR, uRr: v(V3(o.r0, o.r1, 0)), c1: v(o.c1), c2: v(o.c2), uK: v(1), uVe: orbV, uDm: this.u.uDm, tN3: U.tNoise3, uT: U.uTime };
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.ur, vertexShader: `out vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*viewMatrix*(modelMatrix*vec4(position,1.)); }`, fragmentShader: /* glsl */`precision highp float; precision highp sampler3D; in vec3 vL; out vec4 o; uniform vec3 uE,uSunL,uCam,uRr,c1,c2; uniform vec4 uVe; uniform float uR,uK,uT,uDm; uniform sampler3D tN3;
      float bnd(float x,float s){ return textureLod(tN3,vec3(x*s,.37,.61),0.).r; }
      void main(){ float r=length(vL.xz),x=(r-uRr.x)/(uRr.y-uRr.x); float px=fwidth(x); float A=smoothstep(.0,.05,x)*smoothstep(1.,.90,x); float b=bnd(x,.62)*.6+bnd(x,1.7)*.4,f=mix(.5,bnd(x,6.3),smoothstep(.03,.004,px)); float gap=smoothstep(.012,.028,abs(x-.63))*smoothstep(.004,.014,abs(x-.27)); A*=(.22+.78*smoothstep(.40,.60,b*.8+f*.28))*gap;
        float an=atan(vL.z,vL.x)+uT*.0008; float cl=textureLod(tN3,vec3(cos(an)*1.4,x*1.3,sin(an)*1.4),0.).g; A*=.62+.6*cl;
        vec3 P=vL; float t=dot(P,uSunL); float bk=length(P-uSunL*t); float sh=t<0.?smoothstep(.965,1.035,bk):1.; vec3 V=normalize(uCam-P); float fw=pow(max(dot(-V,uSunL),0.),6.); float el=abs(uSunL.y); vec3 cc=mix(c2,c1,smoothstep(.36,.62,b*.7+f*.35)); vec3 q=cc*uE*.3183*sh*(.62+.5*el+fw*1.6); q=mix(q,uVe.rgb,uVe.a*.9); float D=length(uCam-P)*uR; A*=smoothstep(120.,900.,D);
        o=vec4(q*uDm,clamp(A*.86,0.,.80)*uK); }` });
    this.rg = new THREE.Mesh(G, m); this.rg.frustumCulled = false; this.rg.renderOrder = 2; this.g.add(this.rg);
  }
  prep() { this.job = this.job || bakeOrbit(this.p); return this.job.m; }
  bake(r) { this.prep(); this.rt = this.job.run(r); this.job = null; this.S = this.rt.width; this.u.tP.value = this.rt.texture; }
  // k: 0 — вблизи работает настоящий рельеф, 1 — только картина
  update(a, r, px = .0007) {
    const p = this.p, u = this.u, k = this.k = orbitK(a), kc = cloudK(a); if (!this.rt) this.bake(r); this.px = px * this.S / (p.R * 1.571); this.g.visible = kc > .002; if (!this.g.visible) return;
    this.g.position.copy(p.rel); this.g.quaternion.copy(p.quat); const R = p.R, rad = R + mix(p.d.maxH * .5 + 520, Math.max(p.sites[0].h, 8) + 2, smoothstep(.1, 1, k)); this.mesh.scale.setScalar(rad); u.uR.value = rad; u.uPs.value = this.px; u.uDm.value = p.terrain.tu.uFarD.value; u.uCamL.value.copy(p.camL); u.uSunL.value.copy(p.sunL); u.uK.value = k; u.uKc.value = kc; const op = k > .999; if (this.m.transparent === op) { this.m.transparent = !op; this.m.depthWrite = op; }
    const far = p.dist / R; this.mesh.geometry = far > 14 ? SPL : SPH; u.uQd.value = far > 9 || Q.key === 'low' ? 0 : a < 1.3 ? 2 : 1;
    if (this.rg) { this.rg.scale.setScalar(R); this.rg.quaternion.copy(this.qr); _q.copy(this.qr).invert(); this.ur.uSunL.value.copy(p.sunL).applyQuaternion(_q); this.ur.uCam.value.copy(p.camL).applyQuaternion(_q).divideScalar(R); this.ur.uK.value = kc; }
  }
}
const _q = new THREE.Quaternion();
