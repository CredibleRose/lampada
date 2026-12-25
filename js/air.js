// air.js — всё, что носит ветер: листья, травинки, пух одуванчиков, лепестки, обрывки бумаги, пепел.
// Тысячи частиц живут в шейдере и зависят от того же порыва, что трава и деревья; брызги из-под ног считаются на CPU
import { THREE, V3, U, Q, RNG, TAU, clamp, damp, mix } from './core.js';
import { WIND, WDIR } from './anime.js';

// ячейки листа sheet_air, 4×4, счёт сверху слева
export const C = { maple: 0, oval: 1, willow: 2, oak: 3, green: 4, green2: 5, blade: 6, blade2: 7, seed: 8, seed2: 9, petal: 10, feather: 11, scrap: 12, burnt: 13, ash: 14, fluff: 15 };
// состав воздуха: [ячейка, размер м, доля, падение м/с, оттенок]
const MIX = {
  lo: { d: 1.5, k: [[C.petal, .032, 3, .42, 0xffffff], [C.seed, .062, 3, .05, 0xffffff], [C.green, .055, 1.6, .5, 0xe8ffd8], [C.blade, .085, 2.2, .34, 0xd8ff98]] },
  bezdon: { d: 1.2, k: [[C.seed, .066, 3, .05, 0xffffff], [C.blade, .09, 3, .34, 0xd8f098], [C.feather, .10, .7, .22, 0xffffff], [C.fluff, .05, 2, .04, 0xffffff]] },
  micel: { d: 1.2, k: [[C.fluff, .055, 3, .03, 0xc8fff0], [C.petal, .036, 2, .3, 0xffc8f0], [C.seed2, .06, 2, .04, 0xd8f0ff], [C.green2, .06, 1, .4, 0xc8ffd0]] },
  stuzhen: { d: .5, k: [[C.ash, .035, 3, .7, 0xffffff], [C.feather, .07, .5, .3, 0xf0f8ff], [C.fluff, .04, 3, .3, 0xffffff], [C.willow, .05, .5, .5, 0xb8c0b0]] },
  pogost: { d: 1.2, k: [[C.blade2, .10, 4, .4, 0xf0d088], [C.fluff, .05, 2, .06, 0xfff0d0], [C.oak, .06, 1.4, .55, 0xe8d0a0], [C.scrap, .05, .3, .45, 0xf0e0c0]] },
  gar: { d: .9, k: [[C.ash, .03, 4, .22, 0xd8d0c8], [C.burnt, .028, 1.4, .24, 0xffffff], [C.scrap, .045, .3, .4, 0xc8b8a0], [C.oak, .034, .4, .5, 0x8a7868]] },
  kuranty: { d: 1.3, k: [[C.maple, .07, 3, .5, 0xffffff], [C.oval, .055, 2.4, .5, 0xffffff], [C.scrap, .05, .35, .42, 0xf0e0c0], [C.oak, .06, 1.6, .5, 0xffffff]] },
  liven: { d: .5, k: [[C.scrap, .05, .5, .5, 0xd8e0e8], [C.willow, .05, 1, .5, 0xb0c8a0], [C.petal, .035, 1.4, .4, 0xffa8d0], [C.ash, .03, 1, .3, 0xffffff]] },
  port: { d: .34, k: [[C.fluff, .05, 3, .04, 0xffe8c8], [C.scrap, .09, 1, .3, 0xf0e0c0], [C.maple, .06, 1.4, .3, 0xffffff], [C.seed, .06, 2, .03, 0xffffff]] },
  room: { d: .10, k: [[C.fluff, .018, 4, .015, 0xffe8c8], [C.ash, .010, 3, .02, 0xffffff], [C.fluff, .012, 3, .012, 0xffffff], [C.scrap, .02, .3, .1, 0xf0e0c0]] },
  dead: { d: .42, k: [[C.ash, .016, 5, .05, 0xa8b0b8], [C.scrap, .050, .35, .10, 0xa8a8a0], [C.burnt, .022, .6, .06, 0xffffff], [C.fluff, .022, 3, .03, 0xb8c0c8]] },
  cave: { d: .36, k: [[C.fluff, .026, 3, .02, 0xfff0d0], [C.ash, .018, 3, .04, 0xffffff], [C.oval, .05, .5, .3, 0xd0b080], [C.fluff, .02, 2, .03, 0xffffff]] },
};
const LIT = /* glsl */`
vec3 lit(vec3 n,vec3 p,float th){ vec3 v=normalize(-p); float sh=1.; if(uShOn>.5){ vec4 c=uM0*vec4(p,1.); vec3 k=c.xyz/c.w,e=abs(k-.5); if(max(e.x,max(e.y,e.z))<.49) sh=texture(tS0,k); }
  float nl=dot(n,uSunDir); float fw=pow(max(dot(-v,uSunDir),0.),6.); vec3 c=uSunCol*sh*(abs(nl)*.24+.05+fw*th*.55)+uFill; for(int i=0;i<${Q.key === 'low' ? 6 : 12};i++){ if(i>=uNl) break; vec3 d=uLp[i].xyz-p; c+=uLc[i]*7./(1.+dot(d,d)*.7); } return c; }`;
const HEAD = `uniform vec3 uE,uN,uUp,uSunDir,uSunCol,uFill; uniform float uTime,uShOn; uniform mat4 uM0; uniform highp sampler2DShadow tS0; uniform vec4 uLp[${Q.key === 'low' ? 6 : 12}]; uniform vec3 uLc[${Q.key === 'low' ? 6 : 12}]; uniform int uNl; out vec2 vU; out vec4 vC; flat out float vK;\n${LIT}
mat3 tum(vec3 a,float t){ float c=cos(t),s=sin(t),o=1.-c; return mat3(o*a.x*a.x+c,o*a.x*a.y+a.z*s,o*a.x*a.z-a.y*s,o*a.x*a.y-a.z*s,o*a.y*a.y+c,o*a.y*a.z+a.x*s,o*a.x*a.z+a.y*s,o*a.y*a.z-a.x*s,o*a.z*a.z+c); }
vec2 cel(float c,vec2 p){ return (vec2(mod(c,4.),3.-floor(c/4.))+p*.47+.5)*.25; }`;
const FRAG = `precision highp float; precision highp sampler2DArray; in vec2 vU; in vec4 vC; flat in float vK; out vec4 o; uniform sampler2DArray tSheet; void main(){ vec4 s=texture(tSheet,vec3(vU,3.)); float a=s.a*vC.a; if(a<.03) discard; o=vec4(s.rgb*s.rgb*vC.rgb+(vK==13.?vec3(2.4,.6,.12)*smoothstep(.45,.8,s.r-s.b):vec3(0.)),a); }`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 0, -1, 0, 1, -1, 0, -1, 1, 0, 0, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4]); return g; };

export class Air {
  constructor(scene, post) {
    const n = this.n = Q.bits, r = RNG(41), S = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) S[i] = r(); const g = quad(); g.setAttribute('s', new THREE.InstancedBufferAttribute(S, 4)); g.instanceCount = n;
    this.post = post; const T = v => ({ value: v }), V = post.V; this.u = { ...U, uE: T(V3(1, 0, 0)), uN: T(V3(0, 0, 1)), uFill: T(V3()), uShOn: T(0), uM0: V.uM0, tS0: V.tS0, uLp: V.uLp, uLc: V.uLc, uNl: V.uNl, uB: T(new THREE.Vector2(44, 15)), uCm: T(new THREE.Vector4()), uAd: T(new THREE.Vector4()), uGp: T(new THREE.Vector2()), uDn: T(0), uCalm: T(0), uKa: T(Array.from({ length: 4 }, () => new THREE.Vector4())), uKb: T(Array.from({ length: 4 }, () => new THREE.Vector4())) };
    const mk = (vs, u) => { const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: vs, fragmentShader: FRAG }); return m; };
    this.m = new THREE.Mesh(g, mk(`in vec4 s; uniform vec2 uB,uGp; uniform vec4 uCm,uAd; uniform float uDn,uCalm; uniform vec4 uKa[4],uKb[4]; ${HEAD} ${WIND}
      void main(){ int k=s.w<uKa[0].w?0:s.w<uKa[1].w?1:s.w<uKa[2].w?2:3; vec4 A=uKa[k],K=uKb[k]; float h=fract(s.w*91.7),h2=fract(s.x*57.3+s.y*13.1),f=.7+.6*h; vec3 q=vec3(s.x-(uCm.x-uAd.x*f)/uB.x,s.y-(uCm.y-uAd.y*f)/uB.x,s.z-(uCm.z+uTime*K.w*f)/uB.y);
        vec3 e=fract(q)-.5; vec2 en=e.xy*uB.x; float up=(e.z+.27)*uB.y; vec3 wd=windAt(uGp+en,uTime)*(1.-uCalm); float t=uTime*(.8+h)+h2*40.; float sw=mix(.35,1.1,wd.z)*(1.-uCalm*.8); en+=vec2(sin(t*.9)+.5*sin(t*2.3+1.),cos(t*.8+2.)+.5*cos(t*1.9))*sw; up+=(sin(t*1.1+h*9.)*.5+wd.z*.9*sin(t*.6))*(1.-uCalm*.7);
        vec3 c=uE*en.x+uN*en.y+uUp*up; float d=length(c); float on=step(h2,uDn*mix(.12+1.1*wd.z,1.,uCalm)); vK=A.x; float fa=smoothstep(uB.x*.5,uB.x*.34,length(en))*mix(smoothstep(1.7,4.6,d),smoothstep(.35,1.1,d),uCalm)*smoothstep(-.27,-.18,e.z)*smoothstep(.5,.38,e.z);
        float tw=A.x==8.||A.x==9.||A.x==15.?.35:1.; mat3 R=tum(normalize(vec3(s.xy-.5,h-.5)+1e-3),t*(1.4+2.*h2+2.*wd.z)*tw+h*9.); if(tw<.5) { vec3 z=normalize(-c),x=normalize(cross(uUp+.3*sin(t),z)); R=mat3(x,cross(z,x),z); } vec3 l=vec3(position.xy,(abs(position.x)*.55-.2)*tw); vec3 nn=normalize(R*normalize(vec3(-position.x*.5*tw,0.,1.)));
        float sz=A.y*(.62+.62*h2)*(1.+.022*d*(1.-uCalm))*on*step(.001,fa); vec3 p=c+R*l*sz; vC=vec4(K.rgb*lit(nn,c,tw<.5?1.5:1.),fa); vU=cel(A.x,position.xy); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, this.u)); this.m.frustumCulled = false; this.m.layers.set(1); this.m.renderOrder = 6; scene.add(this.m);
    // то, что подняли ногами, взрывом или выстрелом
    const N = this.N = 220, g2 = quad(); this.ia = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.ib = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.ia.setUsage(THREE.DynamicDrawUsage); this.ib.setUsage(THREE.DynamicDrawUsage); g2.setAttribute('ia', this.ia); g2.setAttribute('ib', this.ib); g2.instanceCount = 0; this.P = [];
    this.b = new THREE.Mesh(g2, mk(`in vec4 ia,ib; ${HEAD} void main(){ float h=ib.w; vK=ib.x; mat3 R=tum(normalize(vec3(sin(h*40.),cos(h*70.),sin(h*90.))+1e-3),ib.y); vec3 l=vec3(position.xy,abs(position.x)*.5-.2),nn=normalize(R*vec3(0.,0.,1.)); vec3 p=ia.xyz+R*l*ia.w; vC=vec4(vec3(.8+.3*h)*lit(nn,ia.xyz,1.),ib.z); vU=cel(ib.x,position.xy); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, this.u)); this.b.frustumCulled = false; this.b.layers.set(1); this.b.renderOrder = 6; scene.add(this.b); this.key = null; this.den = 0; this.gust = .5;
  }
  // frame — система координат, где лежат крошки
  toss(frame, x, y, z, n, cells, o = {}) { if (Q.key === 'low') n = Math.ceil(n * .4); for (let i = 0; i < n; i++) { if (this.P.length >= this.N) this.P.shift(); const a = Math.random() * TAU, v = (o.v || 1.2) * (.4 + Math.random() * .8), c = cells[Math.random() * cells.length | 0], sd = c === 8 || c === 9 || c === 15; this.P.push({ f: frame, x: x + (Math.random() - .5) * (o.r || .5), y: y + Math.random() * .15, z: z + (Math.random() - .5) * (o.r || .5), vx: Math.cos(a) * v + (o.dx || 0), vy: (o.up || 1.3) * (.5 + Math.random()), vz: Math.sin(a) * v + (o.dz || 0), c, s: (o.s || .05) * (.7 + Math.random() * .6), t: Math.random() * 6, w: 3 + Math.random() * 7, h: Math.random(), a: 0, L: (sd ? 5 : 1.9) * (.7 + Math.random() * .7), g: sd ? .35 : 3.2, fl: y - .02, sd }); } }
  // o: {key состав, up, E, N, ce, cn, alt — координаты камеры по осям, gust, fill, calm, k}
  update(dt, o) {
    const u = this.u, M = MIX[o.key]; if (this.key !== o.key && this.den < .02) { this.key = o.key; if (M) { let s = 0; const w = M.k.reduce((a, q) => a + q[2], 0); M.k.forEach((q, i) => { s += q[2] / w; u.uKa.value[i].set(q[0], q[1], 0, i === 3 ? 2 : s); const c = _c.set(q[4]); u.uKb.value[i].set(c.r, c.g, c.b, q[3]); }); u.uB.value.set(o.calm ? 15 : 36, o.calm ? 7 : 12); } }
    this.den = damp(this.den, this.key === o.key && M ? M.d * o.k : 0, this.key === o.key ? .8 : 5, dt); u.uDn.value = this.den; this.m.visible = this.den > .004; this.gust = damp(this.gust, .35 + .65 * Math.random(), .5, dt); const sp = o.calm ? .06 : (1.5 + 3.4 * this.gust) * (o.wind ?? 1); u.uAd.value.x += WDIR[0] * sp * dt; u.uAd.value.y += WDIR[1] * sp * dt; u.uE.value.copy(o.E); u.uN.value.copy(o.N); const B = u.uB.value; u.uCm.value.set(o.ce % (B.x * 64), o.cn % (B.x * 64), o.alt % (B.y * 64), 0); u.uGp.value.set(o.ce, o.cn); u.uCalm.value = o.calm ? 1 : 0; u.uFill.value.copy(o.fill); u.uShOn.value = o.sun && this.post.V.tS0.value ? 1 : 0;
    let n = 0, j = 0; const A = this.ia.array, D = this.ib.array, wx = o.calm ? 0 : WDIR[0] * this.gust, wz = o.calm ? 0 : WDIR[1] * this.gust; for (const p of this.P) { p.a += dt; if (p.a > p.L) continue; this.P[j++] = p; const k = Math.exp(-dt * (p.sd ? 1.6 : 1.9)); p.vx = p.vx * k + wx * dt * 2.4; p.vz = p.vz * k + wz * dt * 2.4; p.vy = p.vy * k - p.g * dt * (p.vy > -.5 ? 1 : .15); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < p.fl) { p.y = p.fl; p.vx *= .6; p.vz *= .6; p.w *= .7; } p.t += p.w * dt; p.f.rel(_p.set(p.x, p.y, p.z), _o); const i = n++ * 4; A[i] = _o.x; A[i + 1] = _o.y; A[i + 2] = _o.z; A[i + 3] = p.s; D[i] = p.c; D[i + 1] = p.t; D[i + 2] = Math.min(1, (p.L - p.a) * 1.8); D[i + 3] = p.h; } this.P.length = j; this.b.geometry.instanceCount = n; this.b.visible = n > 0; for (const a of [this.ia, this.ib]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(4, n * 4)); a.needsUpdate = true; }
  }
}
const _c = new THREE.Color(), _p = V3(), _o = V3();
