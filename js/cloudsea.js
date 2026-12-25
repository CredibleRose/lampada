// cloudsea.js — вечер над облачным морем: порты висят не в чёрной пустоте, а над светящимися облаками.
// Небо у станции получает цвет сумерек (бирюза, золото у светила), снизу — море кучевых облаков с золотой каймой и холодной тенью
import { orbV } from './orbit.js';
import { THREE, V3, U, Q, fsMat, fsPass, clamp, smoothstep, TAU } from './core.js';

// общая формула неба: ею красится и фон, и дальний край облаков, поэтому шва на горизонте нет
export const DUSK = /* glsl */`
uniform float uDk; uniform vec3 uDu,uDs,uDz,uDm,uDh,uDg;
vec3 duskSky(vec3 d){ float el=dot(d,uDu),mu=dot(d,uDs); vec3 S=normalize(uDs-uDu*dot(uDs,uDu)+1e-5); float az=dot(normalize(d-uDu*el+1e-4),S)*.5+.5,e=max(el,0.);
  vec3 h=mix(uDh,uDg,pow(az,3.2)); vec3 c=mix(h,uDm,smoothstep(0.,.30,e)); c=mix(c,uDz,smoothstep(.16,.80,e)); c+=uDg*vec3(.62,.46,.62)*exp(-e*6.5)*az*az*.45; c+=uDg*(pow(max(mu,0.),22.)*.9+pow(max(mu,0.),160.)*1.6); c+=uDh*.35*exp(-e*16.); return c; }`;
export const duskU = { uDk: { value: 0 }, uDu: { value: V3(0, 1, 0) }, uDs: { value: V3(0, .3, .95) }, uDz: { value: V3() }, uDm: { value: V3() }, uDh: { value: V3() }, uDg: { value: V3() } };
// zen — зенит, mid — середина, hor — холодный горизонт, gold — у светила, sh — тень облака, lit — свет на облаке
export const DUSKS = {
  port: { zen: [.016, .040, .125], mid: [.030, .115, .215], hor: [.155, .225, .330], gold: [1.30, .66, .30], sh: [.330, .450, .900], lit: [2.66, 1.84, 1.24] },
  tavern: { zen: [.012, .050, .090], mid: [.030, .150, .170], hor: [.180, .260, .240], gold: [1.25, .76, .30], sh: [.270, .520, .600], lit: [2.45, 1.78, 1.00] },
  market: { zen: [.050, .020, .110], mid: [.150, .060, .200], hor: [.330, .170, .300], gold: [1.45, .52, .34], sh: [.560, .370, .830], lit: [2.80, 1.36, .98] },
  bell: { zen: [.018, .036, .120], mid: [.060, .130, .280], hor: [.260, .330, .470], gold: [1.10, .74, .62], sh: [.440, .580, .980], lit: [2.20, 1.70, 1.45] }
};

// высота облачной поверхности: у причала низкая и спокойная, дальше клубы, у горизонта башни
const SEA_H = /* glsl */`uniform sampler2D tH; uniform float uT,uLv,uQx;
      float qd(vec2 p){ return length(max(abs(p-vec2(uQx+38.,0.))-vec2(44.,120.),0.)); }
      float gT=0.;
      #define TH(u,per) textureLod(tH,u,max(log2(gT*2./per+1e-6),0.))
      float cH(vec2 p,float far){ vec2 w=vec2(uT*1.1,uT*.5); float q=qd(p); mat2 R=mat2(.8,.6,-.6,.8);
        float a=TH((p+w)/104.+.13,104.).r,g=TH((p+w)/410.+.57,410.).r; float h=uLv+(a-.45)*mix(6.,9.,smoothstep(20.,160.,q))*(.45+1.0*g);
        // дальше от причалов — большие плавные валы с тёмными долинами между ними
        float B=smoothstep(26.,230.,q); if(B>.001){ float m=TH((p*R+w*1.2)/980.+.7,980.).r,s=TH((p+w)/2700.+.21,2700.).g; h=mix(h,uLv-6.+(m-.50)*mix(70.,150.,smoothstep(100.,700.,q))*(.30+1.4*s)+(g-.45)*20.+24.*smoothstep(420.,1300.,q),B); }
        float F=smoothstep(560.,1500.,q); if(F>.001){ float t=TH((p+w*2.)/2300.+.31,2300.).r,m=TH((p*R+w*2.)/620.+.2,620.).r; h+=F*(330.*smoothstep(.40,1.02,t)*(.5+.6*m)); }
        return min(h,mix(-5.2,500.,smoothstep(6.,130.,q))); }`;

// объёмный марш: сетка высот подводит луч к поверхности, 3D-шум лепит клубы с нависанием, свет считается по плотности в сторону светила
export const SEA_MARCH = DUSK + SEA_H + /* glsl */`
      uniform mat3 uSM; uniform vec3 uSC,uSl,uShC,uLtC; uniform float uSK;
      float seaM(float q){ return 3.3+12.4*smoothstep(24.,420.,q)+18.*smoothstep(500.,2000.,q); }
      // шум берётся из лестницы постоянных октав: масштаб растёт с расстоянием плавной подменой, без растяжки узора
      float seaD(vec3 p,float H,float M,bool hi){ float g=(p.y-H)/M; if(g>1.5) return 0.; vec3 w=vec3(uT*1.1,-uT*.12,uT*.5),q=p+w; float x=log2(M/2.7)*.63093,i=floor(x),f=x-i,P=45.9*exp2(i*1.58496); float a=textureLod(tN3,q/(P*3.)+.31*(i+1.),0.).g,b=textureLod(tN3,q/P+.31*i,0.).g,c=textureLod(tN3,q*3./P+.31*(i-1.),0.).g; float n1=mix(b,a,f),n2=mix(c,b,f); float v=-g*.9+(n1-.52)*2.3+(n2-.5)*(hi?.85:.6); if(hi) v+=(mix(textureLod(tN3,q*9./P+.31*(i-2.),0.).g,c,f)-.5)*.42; return clamp(v*1.7,0.,1.); }
      vec4 seaMarch(vec3 rd,float zmax,float jit){ vec3 d=uSM*rd,o=uSC; const float Y1=330.; float t=.6,t1=min(zmax,3200.); if(o.y>Y1){ if(d.y>-1e-4) return vec4(0.,0.,0.,1.); t=(Y1-o.y)/d.y; } else if(d.y>1e-4) t1=min(t1,(Y1-o.y)/d.y); if(t>=t1) return vec4(0.,0.,0.,1.);
        vec3 hz=duskSky(normalize(rd-uDu*dot(rd,uDu)+uDu*.004)); float mu=max(dot(rd,uDs),0.),ph=.72+.55*pow(mu,3.)+1.5*pow(mu,14.); vec3 C=vec3(0.); float T=1.,ls=0.; bool first=true; float tn=uSl.y/length(uSl.xz); vec2 sd=normalize(uSl.xz);
        for(int i=0;i<SEA_N;i++){ if(t>t1) break; gT=t; vec3 p=o+d*t; float q=qd(p.xz),M=seaM(q),H=cH(p.xz,0.),g=p.y-H; if(g>M*1.5){ ls=max((g-M*1.35)*SEA_G,(.5+t*.027)*SEA_K); t+=ls; continue; } if(first){ first=false; t-=min(ls,t*.030)*jit+(jit-.5)*M*.22; continue; }
          float fs=(M*.17+t*.0045)*SEA_K; float v=seaD(p,H,M,t<420.); if(v>.004){ float v2=seaD(p+uSl*M*.55,H,M,false),v3=seaD(p+uSl*M*1.5,H+M*.0,M,false); float sh=0.; { float k=M*4.; sh=max(sh,(cH(p.xz+sd*k,0.)-p.y-k*tn)/(M*1.6)); k=M*12.; sh=max(sh,(cH(p.xz+sd*k,0.)-p.y-k*tn)/(M*3.)); }
            float li=exp(-(v2*1.9+v3*2.3))*(1.-clamp(sh,0.,1.)*.86); float up=clamp(g/M*.50+.60,0.,1.); float vl=smoothstep(uLv-26.,uLv+26.,p.y); vec3 e=uLtC*(li*ph*1.12+.03)*mix(vec3(1.,.72,.66),vec3(1.),smoothstep(.15,.75,li))+uShC*(.16+.66*up*up)*(.70+.30*exp(-v2*1.5))*mix(vec3(.42,.40,.62),vec3(1.),vl); float qe=max(abs(p.z)-112.,0.)+abs(p.x-uQx); e+=vec3(1.,.50,.20)*.42*exp(-qe*.05);
            e=mix(e,hz,smoothstep(300.,3000.,t)*.92+.0); float a=1.-exp(-v*fs*2.1/M*3.2); C+=T*a*e; T*=1.-a; if(T<.02){ T=0.; break; } } t+=fs*(1.+2.2*(1.-v)); }
        // у самого горизонта просветов не бывает: дальше всё сливается с дымкой
        float hk=step(3000.,zmax)*max(smoothstep(.004,-.010,d.y),t<t1&&T>.02?smoothstep(.075,.03,d.y):0.); C+=T*hk*mix(uLtC*.36+uShC*.44,hz*.75+uShC*.2,smoothstep(.0,.05,d.y)*.6+.2); T*=1.-hk; return vec4(C,T); }`;

function bake(renderer) {
  const S = Q.key === 'low' ? 512 : 1024, rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
  const m = fsMat(/* glsl */`
    vec2 hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
    float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); float a=hh(floor(mod(i+.5,per))).x,b=hh(floor(mod(i+vec2(1.,0.)+.5,per))).x,c=hh(floor(mod(i+vec2(0.,1.)+.5,per))).x,d=hh(floor(mod(i+1.+.5,per))).x; return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
    // клубы: полусферы разного размера, большие несут на себе малые
    float puff(vec2 p,float per){ vec2 i=floor(p),f=fract(p); float m=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=hh(floor(mod(i+g+.5,per))+17.); float r=.62+.42*hh(floor(mod(i+g+.5,per))+71.).x; vec2 q=g+.5+(o-.5)*.72-f; float d=dot(q,q)/(r*r); m=max(m,(1.-d)*r); } return max(m,0.); }
    void main(){ vec2 p=vUv; float b=.0,a=.5,k=4.; for(int i=0;i<5;i++){ b+=a*vn(p*k,k); k*=2.; a*=.5; } vec2 w=vec2(b,vn(p*8.+3.,8.))-.5;
      float h=.62*sqrt(puff(p*5.+w*.8,5.))+.25*sqrt(puff(p*12.+w*1.1,12.))+.10*sqrt(puff(p*27.+w*1.3,27.))+.03*puff(p*61.+w*1.6,61.); h=h*.92+b*.08; o=vec4(h,b,0.,1.); }`);
  fsPass(renderer, m, rt); renderer.setRenderTarget(null); m.dispose(); return rt.texture;
}

// свет от неба и облаков для отражений и теней станции
export const duskEnv = k => { const D = DUSKS[k], v = (a, m, b) => V3(...a.map((x, i) => x * m + (b ? b[i] : 0))); return D.env || (D.env = { key: 'dusk_' + k, c: [v(D.mid, 2.6), v(D.gold, 1.05), v(D.sh, .55, D.lit.map(x => x * .10)), v(D.hor, 1.9)], k: 1 }); };

export class CloudSea {
  constructor(renderer) {
    this.k = 0; const nr = Q.key === 'low' ? 64 : 132, na = Q.key === 'low' ? 96 : 240, P = [], I = []; P.push(0, 0, 0); for (let i = 1; i <= nr; i++) { const t = i / nr, r = 3 + 190 * t + 3000 * Math.pow(t, 3.4); for (let j = 0; j < na; j++) { const a = (j + (i % 2) * .5) / na * TAU; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); } } for (let j = 0; j < na; j++) I.push(0, 1 + (j + 1) % na, 1 + j); for (let i = 1; i < nr; i++) for (let j = 0; j < na; j++) { const a = 1 + (i - 1) * na + j, b = 1 + (i - 1) * na + (j + 1) % na, c = a + na, d = b + na; if (i % 2) I.push(a, b, c, b, d, c); else I.push(a, d, c, a, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
    this.u = { ...duskU, tH: { value: bake(renderer) }, uC: { value: new THREE.Vector2() }, uT: U.uTime, uSl: { value: V3(0, .3, .95) }, uShC: { value: V3() }, uLtC: { value: V3() }, uLv: { value: -12.5 }, uQx: { value: -14 } };
    this.v = { uSM: { value: new THREE.Matrix3() }, uSC: { value: V3() } }; this.vol = true; const H = SEA_H;
    const mt = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: H + /* glsl */`uniform vec2 uC; out vec3 vP,vW; void main(){ vec3 p=position; p.xz+=uC; p.y=cH(p.xz,0.); vP=p; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'precision highp float; precision highp int;\n' + DUSK + H + /* glsl */`
      in vec3 vP,vW; out vec4 o; uniform vec3 uSl,uShC,uLtC;
      void main(){ float D=length(vW); vec2 p=vP.xz; float e=max(.35,D*.006); float fine=1.-smoothstep(60.,260.,D);
        float h=cH(p,0.),hx=cH(p+vec2(e,0.),0.),hz=cH(p+vec2(0.,e),0.); vec2 g=vec2(hx-h,hz-h)/e; if(fine>.01){ float s=23.,k=.20; vec2 q=p+vec2(uT*1.6,uT*.7); float c=texture(tH,q/s).r; g+=vec2(texture(tH,(q+vec2(.12,0.))/s).r-c,texture(tH,(q+vec2(0.,.12))/s).r-c)/.12*k*fine; }
        vec3 N=normalize(vec3(-g.x,1.,-g.y)); float nl=dot(N,uSl); vec2 sd=normalize(uSl.xz); float tn=uSl.y/length(uSl.xz),sh=0.; for(int i=1;i<=5;i++){ float d=float(i*i)*(2.2+D*.016); sh=max(sh,(cH(p+sd*d,0.)-h-d*tn)/(2.+d*.30)); }
        // впадины темнее и холоднее, макушки ловят свет
        float cv=0.; { float r=4.+D*.03; cv=(cH(p+vec2(r,r*.4),0.)+cH(p+vec2(-r*.4,r),0.)+cH(p-vec2(r,r*.4),0.)+cH(p+vec2(r*.4,-r),0.))*.25-h; cv=clamp(cv/r,-1.,1.); }
        float lit=smoothstep(-.30,.85,nl)*(1.-clamp(sh,0.,1.)*.80),occ=1.-.55*smoothstep(-.10,.55,cv); vec3 V=normalize(-vW); vec3 Sw=uDs;
        vec3 am=uShC*(.70+.30*N.y)*occ; vec3 c=am*.66+uLtC*lit*(.70+.30*occ); float back=pow(max(dot(-V,Sw),0.),4.); c+=uLtC*back*(1.-clamp(sh,0.,1.)*.7)*(.30+.55*smoothstep(.1,-.5,cv)); float up=smoothstep(-6.,7.,h-uLv);
        // фонари набережной ложатся на ближние клубы
        float qd=max(abs(p.y)-112.,0.)+abs(p.x-uQx); c+=vec3(1.,.52,.22)*.34*exp(-qd*.045)*(.35+.65*up);
        vec3 dir=normalize(vW); float f=smoothstep(520.,2700.,D); vec3 hz2=duskSky(normalize(dir-uDu*min(dot(dir,uDu),0.))); c=mix(c,hz2,f*f*(3.-2.*f)*.96); c=mix(c,hz2*.75+uShC*.35,(1.-exp(-D*.0011))*.55);
        if(uDk<.995){ vec2 q=floor(gl_FragCoord.xy); if(fract(52.9829*fract(dot(q,vec2(.06711,.00583))))>uDk) discard; } o=vec4(c,1.); }` });
    const mist = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { ...this.u, uH: { value: 1 } },
      vertexShader: H + /* glsl */`uniform vec2 uC; uniform float uH; out vec3 vP,vW; void main(){ vec3 p=position; p.xz+=uC; p.y=min(cH(p.xz,0.)+uH,-2.2+max(0.,length(position.xz)-60.)*.1); vP=p; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: 'precision highp float; precision highp int;\n' + DUSK + H + /* glsl */`in vec3 vP,vW; out vec4 o; uniform vec3 uShC,uLtC; uniform float uH; void main(){ float D=length(vW); vec2 p=vP.xz,w=vec2(uT*2.4,uT*1.1); float n=texture(tH,(p+w)/120.+uH*.17).g*.6+texture(tH,(p-w*.5)/47.+uH*.31).g*.4; float a=smoothstep(.40,.66,n)*.62*smoothstep(3.,16.,D)*(1.-smoothstep(300.,700.,D))*uDk; if(a<.01) discard; float az=dot(normalize(vW),uDs)*.5+.5; o=vec4(uShC*.72+uLtC*(.26+.40*az*az),a); }` });
    this.mist = [1.5, 3.1].map((h, i) => { const mm = i ? mist.clone() : mist; if (i) mm.uniforms = { ...this.u, uH: { value: h } }; else mist.uniforms.uH.value = h; const q = new THREE.Mesh(g, mm); q.frustumCulled = false; q.layers.set(1); q.renderOrder = 3 + i; return q; });
    this.mesh = new THREE.Mesh(g, mt); for (const q of this.mist) this.mesh.add(q); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2; this.st = null;
  }
  // st — станция рядом, k — насколько герой в её вечере, up и sun — в мировых осях, cam — камера в осях станции
  update(dt, st, k, camW) {
    const u = this.u, C = st && DUSKS[st.key]; const want = C ? k : 0; this.k += (want - this.k) * (1 - Math.exp(-dt * 2.2)); if (this.k < .004 && !want) this.k = 0; if (C && this.st !== st) { this.st = st; st.group.add(this.mesh); for (const [a, b] of [['uDz', 'zen'], ['uDm', 'mid'], ['uDh', 'hor'], ['uDg', 'gold'], ['uShC', 'sh'], ['uLtC', 'lit']]) u[a].value.set(...C[b]); }
    { const D = this.st && DUSKS[this.st.key]; if (D) orbV.value.set(D.mid[0] * 1.7 + D.hor[0] * .55, D.mid[1] * 1.7 + D.hor[1] * .55, D.mid[2] * 1.7 + D.hor[2] * .55, .60 * this.k); else orbV.value.w = 0; } u.uDk.value = this.k; this.on = this.k > .01 && !!this.st; this.mesh.visible = this.on && !this.vol; if (!this.st) return; const s = this.st; u.uDu.value.set(0, 1, 0).applyQuaternion(s.quat); u.uDs.value.copy(U.uSunDir.value); u.uSl.value.copy(U.uSunDir.value).applyQuaternion(s.iq); const c = s.toLocal(camW, _c); u.uC.value.set(Math.round(c.x / 2) * 2, Math.round(c.z / 2) * 2); this.v.uSC.value.copy(c); this.v.uSM.value.setFromMatrix4(_m.makeRotationFromQuaternion(s.iq));
  }
}
const _c = V3(), _m = new THREE.Matrix4();
