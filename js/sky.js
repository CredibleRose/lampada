// sky.js — туманность, звёзды, Лампада (умирающая звезда внутри гигантского разбитого фонаря), пыль, кометы, пояс осколков
import { THREE, V3, U, Q, RNG, fsMat, fsPass, GLSL_NOISE, TAU, PI, mix, clamp, col } from './core.js';
import { DUSK, duskU } from './cloudsea.js';
import { Geo } from './builder.js';
import { mats } from './material.js';

export const STAR_R = 3000, CAGE_R = 6600;
export const PANE_COL = [0xffa040, 0xff3fa0, 0x8dff5a, 0xff5a20, 0xffd890, 0x30b8ff, 0xa8d8ff, 0xb070ff];

export function makeNebula(renderer) {
  const S = Q.key === 'low' ? 512 : 1024, rt = new THREE.WebGLCubeRenderTarget(S, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  const m = fsMat(GLSL_NOISE + /* glsl */`uniform int uF; void main(){ vec2 u=vUv*2.-1.; vec3 d=uF==0?vec3(1.,-u.y,-u.x):uF==1?vec3(-1.,-u.y,u.x):uF==2?vec3(u.x,1.,u.y):uF==3?vec3(u.x,-1.,-u.y):uF==4?vec3(u.x,-u.y,1.):vec3(-u.x,-u.y,-1.); d=normalize(d);
    vec3 ax=normalize(vec3(.35,.86,.28)); float b=dot(d,ax); vec3 q=d*1.6; vec3 w=vec3(fbm(q.x,q.y,q.z,4.),fbm(q.x+5.,q.y+1.,q.z,4.),fbm(q.x,q.y+7.,q.z+3.,4.)); vec3 p=d*1.9+w*1.5;
    float f=fbm(p.x,p.y,p.z,8.)*1.25+.5; float f2=ridge(p.x*1.4+3.,p.y*1.4,p.z*1.4,7.); float f3=fbm(p.x*2.6+9.,p.y*2.6,p.z*2.6,7.)+.5; float band=exp(-b*b*7.);
    float a=smoothstep(.36,.98,f+band*.34-.06), c=smoothstep(.42,.95,f3*.75+f*.35); vec3 col=vec3(.0012,.0017,.0042);
    col+=mix(vec3(.012,.030,.075),vec3(.020,.105,.125),c)*a*1.3; float hot=smoothstep(.50,.98,f2+band*.18)*a; col+=mix(vec3(.24,.055,.13),vec3(.40,.17,.055),smoothstep(-.4,.6,w.y*2.+d.x))*hot*hot*1.05; col+=vec3(.55,.42,.28)*pow(hot,5.)*1.1;
    float dust=smoothstep(.40,.74,fbm(p.x*1.9+20.,p.y*1.9,p.z*1.9,8.)+.5)*band; col*=1.-.84*dust; col+=vec3(.045,.036,.030)*band*(1.-dust)*smoothstep(.3,.8,f3);
    col=pow(max(col,0.),vec3(1.12))*.62; o=vec4(col,1.); }`, { uF: { value: 0 } });
  for (let i = 0; i < 6; i++) { rt.texture.generateMipmaps = i === 5; m.uniforms.uF.value = i; fsPass(renderer, m, rt, i); } m.dispose(); renderer.setRenderTarget(null); return rt.texture;
}

// добавляем свет, не трогая альфу: альфа кадра — это покрытие пикселя предметами (по ней сглаживаются кромки на фоне неба)
export const ADD = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export class Sky {
  constructor(renderer, scene) {
    this.group = new THREE.Group(); scene.add(this.group); this.nebula = makeNebula(renderer);
    const box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { ...duskU, tN: { value: this.nebula }, uK: { value: 1 } },
      vertexShader: `out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*10.,1.); gl_Position=p; }`, fragmentShader: `precision highp float; in vec3 vD; out vec4 o; uniform samplerCube tN; uniform float uK; ${DUSK} void main(){ vec3 d=normalize(vD),n=texture(tN,d).rgb; vec3 c=n*uK; if(uDk>.002) c=mix(c,duskSky(d)+n*(1.2+2.2*smoothstep(.05,.6,dot(d,uDu))),uDk); o=vec4(c,0.); }`
    })); box.frustumCulled = false; box.renderOrder = -100; this.bg = box; this.group.add(box);
    // звёзды
    const r = RNG(77), n = Q.key === 'low' ? 3500 : 9000, P = new Float32Array(n * 3), C = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const v = V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); if (r() < .45) { const ax = V3(.35, .86, .28).normalize(); v.addScaledVector(ax, -v.dot(ax) * r.range(.75, 1)).normalize(); } P.set([v.x, v.y, v.z], i * 3); const t = r(), m = Math.pow(r(), 14) * 5 + .10 + .25 * Math.pow(r(), 4); const c = t < .25 ? [1, .72, .48] : t < .5 ? [1, .92, .8] : t < .8 ? [.8, .88, 1] : [.55, .72, 1]; C.set([c[0] * m, c[1] * m, c[2] * m, r()], i * 4); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(P, 3)); sg.setAttribute('sc', new THREE.BufferAttribute(C, 4));
    this.stars = new THREE.Points(sg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, ...ADD, uniforms: { uTime: U.uTime, uK: { value: 1 }, uPx: { value: 1 } },
      vertexShader: `in vec4 sc; uniform float uTime,uPx; out vec3 vC; void main(){ vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*10.,1.); gl_Position=p; float l=max(sc.r,sc.b); gl_PointSize=clamp(1.3+sqrt(l)*1.7,1.4,7.)*uPx; vC=sc.rgb*(.75+.25*sin(uTime*(1.+sc.a*4.)+sc.a*60.)); }`, fragmentShader: `precision highp float; in vec3 vC; out vec4 o; uniform float uK; void main(){ vec2 p=gl_PointCoord*2.-1.; float d=dot(p,p); float s=exp(-d*5.)+.25*exp(-abs(p.x)*9.-abs(p.y)*2.5)+.25*exp(-abs(p.y)*9.-abs(p.x)*2.5); o=vec4(vC*s*uK*.9,1.); }` }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -99; this.group.add(this.stars);
    this.makeLantern(scene); this.makeDust(scene); this.makeComets(scene); this.makeBelt(scene);
  }
  makeLantern(scene) {
    const g = this.lantern = new THREE.Group(); scene.add(g);
    this.starMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uTime: U.uTime, uSparks: U.uSparks },
      vertexShader: `out vec3 vP,vN,vW; void main(){ vP=normalize(position); vN=mat3(modelMatrix)*normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; precision highp int; in vec3 vP,vN,vW; out vec4 o; uniform float uTime,uSparks; ${GLSL_NOISE} void main(){ float t=uTime*.03; vec3 p=vP*3.2; float w=fbm(p.x+t,p.y-t*.7,p.z+t*.4,4.); float a=ridge(p.x+w*1.7,p.y+w+t*1.3,p.z-w,6.); float cr=fbm(p.x*3.+w*2.,p.y*3.-t*2.,p.z*3.,5.)+.5; float mu=clamp(dot(normalize(vN),normalize(-vW)),0.,1.);
        float heat=smoothstep(.15,.95,a*1.15+cr*.25+uSparks*.03); vec3 c=mix(vec3(.55,.045,.01),vec3(1.,.30,.05),smoothstep(.0,.5,heat)); c=mix(c,vec3(1.,.72,.32),smoothstep(.4,.8,heat)); c=mix(c,vec3(1.,.95,.8),smoothstep(.75,1.,heat)); float crust=smoothstep(.42,.30,cr)*(1.-uSparks*.1); c*=mix(1.,.10,crust); o=vec4(c*(1.5+uSparks*.35+4.2*heat*heat)*(.35+.65*mu)+vec3(1.,.36,.08)*pow(1.-mu,3.)*2.2,1.); }` });
    this.star = new THREE.Mesh(new THREE.SphereGeometry(STAR_R, 64, 40), this.starMat); g.add(this.star);
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, ...ADD, uniforms: { uTime: U.uTime, uSparks: U.uSparks, uK: { value: 1 } },
      vertexShader: `out vec2 vU; void main(){ vU=position.xy; vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*${(STAR_R * 13).toFixed(1)}; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `precision highp float; precision highp int; in vec2 vU; out vec4 o; uniform float uTime,uSparks,uK; ${GLSL_NOISE} void main(){ float d=length(vU)*13.; float a=atan(vU.y,vU.x); float st=.55+.75*max(fbm(cos(a)*3.,sin(a)*3.,uTime*.03,4.)+.4,0.)*smoothstep(1.,3.,d); float k=1./(1.+d*d*.55)*1.6+exp(-max(d-1.,0.)*.42)*.42*st; k*=smoothstep(13.,5.,d); vec3 c=mix(vec3(1.,.72,.42),vec3(.95,.28,.09),clamp(d*.14,0.,1.)); o=vec4(c*k*(.26+uSparks*.05)*uK,1.); }` }));
    this.corona.frustumCulled = false; this.corona.renderOrder = -60; g.add(this.corona);
    // клетка фонаря
    const b = new Geo(), R = CAGE_R; b.set('brass', 0xffffff, { m: 1, s: .003 });
    const prof = t => { const a = t * PI; const bulge = Math.sin(a); return [R * (Math.pow(bulge, .62) * .98 + .02), R * 1.35 * Math.cos(a)]; };
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const pts = []; const miss = i === 5 ? .60 : 9; for (let k = 0; k <= 40; k++) { const t = .06 + .88 * k / 40; if (t > miss && t < miss + .09) { if (pts.length > 2) b.tube(pts.splice(0), 190, 8); continue; } const [r, y] = prof(t); pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); } b.tube(pts, t => 170 + 60 * Math.sin(t * PI), 8);
      for (let k = 0; k <= 26; k++) { const t = .09 + .82 * k / 26; if (t > miss - .02 && t < miss + .1) continue; const [r, y] = prof(t); b.push().move(Math.cos(a) * (r + 90), y, Math.sin(a) * (r + 90)).ry(-a); b.sphere(0, 0, 0, 260, 1, .55, 1, 8); b.pop(); } }
    for (const [t, th] of [[.09, 300], [.24, 170], [.5, 330], [.76, 170], [.91, 300]]) { const [r, y] = prof(t); b.push().move(0, y, 0).torus(r, th, 96, 8).pop(); if (t === .5) for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; b.push().ry(a).move(r + 330, 0, 0).box(0, 0, 0, 260, i % 8 === 0 ? 1500 : 620, 180, { b: 40 }).pop(); } }
    const cap = s => { b.push().scale(1, s, 1); if (s < 0) b.push(); b.lathe([[2900, 8250], [3300, 8500], [3000, 8800], [2100, 9200], [1700, 9900], [900, 10500], [700, 11100], [260, 11400], [240, 12000], [0, 12050]], 40); if (s < 0) b.pop(); b.pop(); };
    cap(1); b.push().rx(PI); b.lathe([[2900, 8250], [3300, 8500], [3000, 8800], [2100, 9200], [1200, 9700], [900, 10800], [300, 11600], [0, 13800]], 40); b.pop();
    b.push().move(0, 13600, 0).rx(PI / 2).torus(1700, 210, 48, 8).pop(); b.push().move(1500, 15600, 600).rx(PI / 2).ry(.4).torus(1100, 170, 36, 8, 5).pop();
    const cageMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U },
      vertexShader: `in vec2 muv; out vec2 vU; out vec3 vN,vP,vW; void main(){ vU=muv; vP=position; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; precision highp sampler2DArray; in vec2 vU; in vec3 vN,vP,vW; out vec4 o; uniform sampler2DArray tAlb; uniform float uSparks,uTime; void main(){ vec3 n=normalize(vN); vec3 l=normalize(-vP); float nl=dot(n,l); vec3 a=texture(tAlb,vec3(vU,3.)).rgb; a*=a; vec3 v=normalize(-vW); float inn=smoothstep(-.35,1.,nl); float rim=pow(1.-abs(dot(n,v)),3.); float d=length(vP)/${R.toFixed(1)}; vec3 c=a*vec3(1.,.62,.32)*(inn*inn*(1.9+uSparks*.35)/(d*d)+.035)+vec3(1.,.55,.25)*rim*.35*smoothstep(-.8,.4,nl); c+=a*vec3(.10,.14,.25)*(.5+.5*n.y)*.35; o=vec4(c,1.); }` });
    this.cage = new THREE.Mesh(b.finish(), cageMat); g.add(this.cage);
    // витражи: каждая возвращённая искра зажигает своё стекло
    this.paneU = { value: new Float32Array(8) };
    const pb = new Geo(); for (let i = 0; i < 8; i++) for (const [t0, t1] of [[.105, .23], [.255, .485], [.515, .745], [.77, .895]]) { pb.set('plain', PANE_COL[i], { seed: i }); const a0 = i / 8 * TAU + .035, a1 = (i + 1) / 8 * TAU - .035; pb.surf((u, v) => { const [r, y] = prof(mix(t0, t1, v)), a = mix(a0, a1, u); return [Math.cos(a) * r, y, Math.sin(a) * r]; }, 14, 10, { u: 6, v: 8 }); }
    this.panes = new THREE.Mesh(pb.finish(), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: false, ...ADD, depthWrite: false, uniforms: { uTime: U.uTime, uP: this.paneU },
      vertexShader: `in vec2 muv; in vec4 tint; in vec4 mat; out vec2 vU; out vec3 vN,vW,vP; out vec4 vT; flat out int vI; void main(){ vU=muv; vT=tint; vI=int(mat.w+.5); vN=normal; vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `precision highp float; precision highp int; in vec2 vU; in vec3 vN,vW,vP; in vec4 vT; flat in int vI; out vec4 o; uniform float uTime,uP[8]; ${GLSL_NOISE} void main(){ float k=uP[vI]; vec3 c=cell3(vec3(vU*1.3,float(vI)*3.)); float keep=.10+.18*step(.5,fract(float(vI)*.37))+k*2.; if(c.z>keep) discard; float ed=smoothstep(.02,.07,c.y-c.x); vec3 v=normalize(-vW); float thru=pow(max(dot(normalize(vP-vW*0.),v),0.),2.); vec3 t=vT.rgb*vT.rgb; float pulse=.85+.15*sin(uTime*1.7+c.z*9.+float(vI)); o=vec4(t*ed*(.18+.9*c.z)*(.5+1.1*thru)*mix(.35,2.6,k)*pulse,1.); }` }));
    this.panes.renderOrder = 5; g.add(this.panes); this.panes.frustumCulled = false;
  }
  makeDust(scene) {
    const n = 900, P = new Float32Array(n * 6), E = new Float32Array(n * 2), r = RNG(3); for (let i = 0; i < n; i++) { const p = [r(), r(), r()]; P.set(p, i * 6); P.set(p, i * 6 + 3); E[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('e', new THREE.BufferAttribute(E, 1));
    this.dust = new THREE.LineSegments(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, ...ADD, uniforms: { uCam: { value: V3() }, uVel: { value: V3() }, uK: { value: 1 }, uBox: { value: 500 } },
      vertexShader: `in float e; uniform vec3 uCam,uVel; uniform float uBox; out float vA; void main(){ vec3 p=(fract(position-uCam)-.5)*uBox; float d=length(p); vA=smoothstep(uBox*.5,uBox*.2,d)*smoothstep(8.,30.,d)*(1.-e*.8); p+=uVel*e+vec3(0.,e*.12,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `precision highp float; in float vA; out vec4 o; uniform float uK; void main(){ o=vec4(vec3(1.,.82,.6)*vA*uK*.55,1.); }` })); this.dust.frustumCulled = false; this.dust.layers.set(1); scene.add(this.dust);
  }
  makeComets(scene) {
    this.comets = []; for (let i = 0; i < 3; i++) { const g = new THREE.Group(); const n = 26, P = [], I = [], UVs = []; for (let k = 0; k <= n; k++) for (const s of [-1, 1]) { P.push(k / n, s, 0); UVs.push(k / n, s); } for (let k = 0; k < n; k++) I.push(k * 2, k * 2 + 1, k * 2 + 3, k * 2, k * 2 + 3, k * 2 + 2); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UVs), 2)); geo.setIndex(I);
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, transparent: true, depthWrite: false, ...ADD, uniforms: { uTime: U.uTime, uDir: { value: V3(1, 0, 0) }, uL: { value: 16000 }, uC: { value: col([0x7fd8ff, 0xffb070, 0xc090ff][i]) } }, vertexShader: `out vec2 vU; uniform vec3 uDir; uniform float uL; void main(){ vU=uv; vec3 c=modelMatrix[3].xyz+uDir*position.x*uL; vec3 s=normalize(cross(uDir,normalize(-c)))*(260.+position.x*1500.)*position.y; gl_Position=projectionMatrix*viewMatrix*vec4(c+s,1.); }`, fragmentShader: `precision highp float; in vec2 vU; out vec4 o; uniform vec3 uC; uniform float uTime; void main(){ float a=exp(-vU.y*vU.y*4.)*pow(1.-vU.x,2.2)*(.75+.25*sin(vU.x*40.-uTime*3.+vU.y*4.)); o=vec4(uC*a*1.6+vec3(1.)*exp(-vU.x*60.)*exp(-vU.y*vU.y*3.)*4.,1.); }` })); m.frustumCulled = false; m.layers.set(1); g.add(m); scene.add(g); this.comets.push({ g, m, a: 60000 + i * 45000, e: .55 + i * .1, inc: .25 + i * .4, ph: i * 2.1, sp: .010 - i * .002, p: V3() }); }
  }
  makeBelt(scene) { // пояс осколков — битое стекло и латунь от клетки
    const g = new Geo(); g.set('crystal', 0xffffff, {}); const r = RNG(9); const v = []; g.push(); for (const [y, k] of [[-1, .15], [-.35, .75], [.3, 1], [1, .1]]) { const ring = []; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + y; ring.push([Math.cos(a) * k * (.6 + r() * .5), y * (.8 + r() * .5), Math.sin(a) * k * (.4 + r() * .6)]); } v.push(ring); } for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) { const a = v[j][i], b = v[j][(i + 1) % 7], c = v[j + 1][(i + 1) % 7], d = v[j + 1][i]; const n = V3(...d).sub(V3(...a)).cross(V3(...b).sub(V3(...a))).normalize(); const k = [a, d, c, b].map((p, q) => g.v(...p, n.x, n.y, n.z, q & 1, q >> 1)); g.q4(...k); } g.pop();
    const n = Q.key === 'low' ? 700 : 2200; const im = this.belt = new THREE.InstancedMesh(g.finish(), mats.uber, n); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.beltR = 79000; for (let i = 0; i < n; i++) { const a = r() * TAU, R = this.beltR + (r() + r() - 1) * 5200, s = Math.pow(r(), 3) * 190 + 14; m.compose(V3(Math.cos(a) * R, (r() + r() - 1) * 1500, Math.sin(a) * R), q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), V3(s, s * (1 + r() * 2), s)); im.setMatrixAt(i, m); } im.frustumCulled = false; im.castShadow = false; scene.add(im);
  }
  update(dt, cam, velRel, atmoFade, inSpace) {
    const t = U.uTime.value; this.lantern.position.set(-cam.x, -cam.y, -cam.z); this.cage.rotation.y = this.panes.rotation.y = t * .006; this.belt.position.copy(this.lantern.position); this.belt.visible = inSpace > .35 || !this.b1; this.b1 = 1; this.belt.rotation.y = t * .0002;
    this.stars.material.uniforms.uK.value = atmoFade * (1 - .45 * duskU.uDk.value); this.bg.material.uniforms.uK.value = mix(.06, 1, atmoFade);
    const du = this.dust.material.uniforms; du.uCam.value.set((cam.x / 500) % 1, (cam.y / 500) % 1, (cam.z / 500) % 1); du.uVel.value.copy(velRel).multiplyScalar(-.03).clampLength(0, 60); du.uK.value = inSpace * clamp(.15 + velRel.length() / 260, 0, 1.4); this.dust.visible = inSpace > .02;
    for (const c of this.comets) { const M = t * c.sp + c.ph; let E = M; for (let i = 0; i < 4; i++) E = M + c.e * Math.sin(E); const x = c.a * (Math.cos(E) - c.e), z = c.a * Math.sqrt(1 - c.e * c.e) * Math.sin(E); c.p.set(x, z * Math.sin(c.inc), z * Math.cos(c.inc)); c.g.position.copy(c.p).sub(cam); const d = c.p.length(); c.m.material.uniforms.uDir.value.copy(c.p).normalize(); c.m.material.uniforms.uL.value = clamp(1.6e9 / d, 6000, 42000); }
  }
}
