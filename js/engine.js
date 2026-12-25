// engine.js — рендер, плавающее начало координат (камера всегда в нуле), свет, тени, окружение, планеты
import { orbitK, cloudK, orbE } from './orbit.js';
import { THREE, V3, U, Q, clamp, mix, smoothstep, damp, FS_VERT, isTouch, warm } from './core.js';
import { bakeTextures, makeSigns } from './textures.js';
import { initMaterials, mats } from './material.js';
import { loadArt, art } from './anime.js';
import { Post } from './post.js';
import { Sky, STAR_R } from './sky.js';
import { TileStore } from './terrain.js';
import { PLANETS, Planet } from './planets.js';
import { useCity } from './citymap.js';

export const SUN_I = 11;
const chap = (X, h, cz) => { const c = Math.sqrt(X + h); if (cz >= 0) return c / (c * cz + 1) * Math.exp(-h); const x0 = Math.sqrt(1 - cz * cz) * (X + h), c0 = Math.sqrt(x0); return 2 * c0 * Math.exp(Math.min(X - x0, 40)) - c / (1 - c * cz) * Math.exp(-h); };

export class Engine {
  constructor(canvas) {
    const gl2 = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false }); if (!gl2) throw new Error('WebGL2 недоступен');
    const clip = !!gl2.getExtension('EXT_clip_control');
    this.r = new THREE.WebGLRenderer({ canvas, context: gl2, antialias: false, reversedDepthBuffer: clip, logarithmicDepthBuffer: !clip }); this.log = !clip; const r = this.r;
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.info.autoReset = false; r.setClearColor(0, 1);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(62, 1, .12, 600000); this.scene.add(this.cam); this.camW = V3(0, 0, 60000); this.velRel = V3();
    this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.spaceK = 1; this.near = null; this.focus = V3(); this.shadowR = 42; this.time = 0;
  }
  async init(onP) {
    const r = this.r; onP(.03, 'Строгаю доски и лью латунь'); await bakeTextures(r, p => onP(.03 + p * .5, 'Строгаю доски и лью латунь')); makeSigns(); initMaterials(); await loadArt(r.capabilities.maxTextureSize); onP(.56, 'Развешиваю звёзды'); await tick();
    this.sky = new Sky(r, this.scene); this.post = new Post(r, this.scene, this.cam); onP(.62, 'Леплю планеты'); await tick();
    this.store = new TileStore(r); this.planets = []; for (const d of PLANETS) { this.planets.push(new Planet(d, this.store, this.scene)); } this.byKey = Object.fromEntries(this.planets.map(p => [p.key, p]));
    await warm(r, [...this.planets.flatMap(p => [p.terrain.mH, p.terrain.mA, p.terrain.mB]), this.store.copyH, ...Object.values(this.post).filter(m => m && m.isMaterial)], this.store.tmp, p => onP(.62 + .05 * p, 'Леплю планеты'));
    await warm(r, this.planets.flatMap(p => p.orb.prep()), this.store.tmp, p => onP(.67 + .02 * p, 'Рисую планеты')); for (const p of this.planets) { p.orb.bake(r); await tick(); }
    this.lights(); this.envs = {}; this.pmrem = new THREE.PMREMGenerator(r); this.setEnv('space', [V3(.035, .05, .11), V3(.20, .13, .10), V3(.02, .025, .06)], 1.5);
    if (this.log) this.scene.traverse(o => o.material && o.material.isShaderMaterial && logPatch(o.material));
    this.scene.onBeforeRender = () => { }; return this;
  }
  lights() {
    const mk = (sz, R, near, far) => { const l = new THREE.DirectionalLight(0xffffff, SUN_I); l.castShadow = true; l.shadow.mapSize.set(sz, sz); const c = l.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.near = near; c.far = far; l.shadow.radius = 1.6; l.layers.enableAll(); this.scene.add(l, l.target); return l; };
    this.sun = mk(Q.shadow, 42, 1, 600); this.sun2 = mk(Q.shadowFar, 420, 1, 3000); this.sun.shadow.bias = -.00012; this.sun.shadow.normalBias = .03; this.sun2.shadow.bias = -.0006; this.sun2.shadow.normalBias = .5; this.sun2.shadow.radius = 1.2;
    this.post.suns = [this.sun, this.sun2]; this.pts = Array.from({ length: Q.points }, () => { const p = new THREE.PointLight(0xffffff, 0, 14, 1.8); p.layers.enableAll(); p.userData = { want: null, cur: null, k: 0 }; this.scene.add(p); return p; });
    if (Q.lampSh) { const k = this.pts[0]; k.castShadow = true; k.shadow.mapSize.set(Q.lampSh, Q.lampSh); k.shadow.camera.near = .12; k.shadow.camera.far = 22; k.shadow.bias = -.004; k.shadow.normalBias = .03; k.shadow.radius = 2.2; k.shadow.autoUpdate = false; } this.flash = new THREE.SpotLight(0xdfeaff, 0, 46, .5, .55, 1.5); this.flash.castShadow = true; this.flash.shadow.mapSize.set(1024, 1024); this.flash.shadow.camera.near = .3; this.flash.shadow.camera.far = 46; this.flash.shadow.bias = -.0008; this.flash.shadow.normalBias = .02; this.flash.shadow.autoUpdate = false; this.flash.layers.enableAll(); this.scene.add(this.flash, this.flash.target);
  }
  // небо для отражений: градиент верх/горизонт/низ
  setEnv(key, c, k = 1) {
    if (this.envKey === key) return; this.envKey = key; if (!this.envs[key]) { const s = new THREE.Scene(); const m = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, glslVersion: THREE.GLSL3, uniforms: { a: { value: c[0] }, b: { value: c[1] }, c: { value: c[2] }, e: { value: c[3] || c[1].clone().multiplyScalar(.35) }, n: { value: this.sky.nebula }, k: { value: key === 'space' ? 6 : 0 } }, vertexShader: `out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `precision highp float; in vec3 d; out vec4 o; uniform vec3 a,b,c,e; uniform samplerCube n; uniform float k; void main(){ vec3 v=normalize(d); float y=v.y; float sun=pow(max(dot(v,normalize(vec3(0.,.12,1.))),0.),5.); vec3 h=e+b*1.1*sun; vec3 s=mix(h,a,pow(clamp(y,0.,1.),.5)); vec3 g=mix(h*.5+c*.5,c,clamp(-y*3.,0.,1.)); o=vec4(mix(g,s,smoothstep(-.05,.05,y))+texture(n,v).rgb*k,1.); }` })); s.add(m); this.envs[key] = this.pmrem.fromScene(s, 0, .1, 50).texture; m.geometry.dispose(); m.material.dispose(); }
    this.scene.environment = this.envs[key]; this.envK = k;
  }
  resize() { const w = innerWidth, h = innerHeight; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post.resize(w, h, Math.min(devicePixelRatio || 1, Q.key === 'ultra' ? 1.5 : Q.key === 'high' ? 1.25 : 1)); }
  tickWorld(dt) { this.time += dt; U.uTime.value = this.time; for (const p of this.planets) p.tick(this.time); }
  // camW — мировая позиция камеры (double), focusW — вокруг чего держать тени
  frame(dt, camW, camQ, focusW, budget = 5) {
    if (this.log && (this.lpN = (this.lpN || 0) + 1) % 12 === 1) this.scene.traverse(o => o.material && o.material.isShaderMaterial && logPatch(o.material)); // без EXT_clip_control глубина логарифмическая
    const cam = this.cam; this.camW.copy(camW); cam.position.set(0, 0, 0); cam.quaternion.copy(camQ); cam.updateMatrixWorld(true); if (!cam.reversedDepth && !this.log) { cam._reversedDepth = true; cam.updateProjectionMatrix(); }
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.pm, THREE.WebGLCoordinateSystem, cam.reversedDepth); const planes = this.fr.planes.filter((_, i) => i < 4);
    // ближайшая планета
    let near = null, nd = 1e12; for (const p of this.planets) { const d = p.pos.distanceTo(camW) - p.R; p.cd = d; if (d / p.R < nd) { nd = d / p.R; near = p; } } this.near = near; const ak = smoothstep(9, 5, nd) * (1 - orbitK(nd)); this.atmK = ak; const pxK = 2 * Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1) / Math.max(this.post.h || 1080, 1);
    this.store.frame++; const ord = [...this.planets].sort((a, b) => a.cd - b.cd); ord.forEach((p, i) => p.terrain.tu.uFarD.value = p === near ? 1 : mix(1, .30, this.inAtmo || 0)); ord.forEach((p, i) => p.update(camW, planes, i === 0 ? budget : (i < 3 ? 1 : (this.store.frame + i) % 4 === 0 ? 1 : 0), p === near ? ak : 0, this.r, pxK));
    // свет: направление от светила, ослабление атмосферой
    const sd = U.uSunDir.value.copy(camW).negate().normalize(); const at = near.at; const rc = camW.distanceTo(near.pos); _u.copy(camW).sub(near.pos).divideScalar(rc); this.up = near.up = _u.clone(); const alt = rc - near.R; const inA = smoothstep(at.top * 1.1, at.top * .3, alt); this.inAtmo = inA; const cz = _u.dot(sd); this.sunEl = cz;
    const o1 = chap(near.R / at.hr, Math.max(alt, 0) / at.hr, cz) * at.hr, o2 = chap(near.R / at.hm, Math.max(alt, 0) / at.hm, cz) * at.hm; const t = V3(Math.exp(-Math.min(at.br.x * o1 + at.bm.x * 1.1 * o2, 50)), Math.exp(-Math.min(at.br.y * o1 + at.bm.y * 1.1 * o2, 50)), Math.exp(-Math.min(at.br.z * o1 + at.bm.z * 1.1 * o2, 50))); const cs = near.d.clouds ? 1 - .35 * near.d.clouds.cov * smoothstep(near.d.clouds.hi, near.d.clouds.lo, alt) : 1;
    // тени от рёбер клетки медленно проходят по мирам
    const az = Math.atan2(camW.z, camW.x) - this.sky.cage.rotation.y; const rib = 1 - .22 * Math.pow(Math.max(0, Math.cos(az * 8)), 26); const sp = U.uSparks.value; const pw = SUN_I * (.8 + sp * .06) * rib; const c = this.sunCol = V3(1, .84, .62).multiplyScalar(pw); orbE.value.copy(c); const cl = c.clone().multiply(V3(mix(1, t.x, inA), mix(1, t.y, inA), mix(1, t.z, inA)).multiplyScalar(mix(1, cs, inA)));
    const L = Math.max(cl.x, cl.y, cl.z, 1e-4); this.sun.color.setRGB(cl.x / L, cl.y / L, cl.z / L); this.sun.intensity = L * (this.sunBlock ?? 1); this.sun2.color.copy(this.sun.color); this.sun2.intensity = this.sun.intensity; U.uSunCol.value.setRGB(cl.x, cl.y, cl.z);
    { const sk = at.sky, P = U.uSkyP.value; P.x = sk && art.ok ? sk.k * smoothstep(1100, 420, alt) * smoothstep(-.1, .02, cz) : 0; P.z = (sk ? sk.turn || 0 : 0) + Math.sin(this.time * .004) * .008; const F = U.uSkyF.value.copy(sd).addScaledVector(_u, -cz); if (F.lengthSq() < 1e-5) F.set(1, 0, 0).addScaledVector(_u, -_u.x); F.normalize(); U.uSkyR.value.copy(F).cross(_u); if (sk) U.uSkyC.value.set(cl.x * sk.tint[0], cl.y * sk.tint[1], cl.z * sk.tint[2]).multiplyScalar(.36); }
    at.pc.copy(near.pos).sub(camW); at.k = ak; at.ck = 1 - cloudK(nd); at.sunE.copy(c).multiplyScalar(mix(.95,2.1,inA)); this.post.setAtmo(ak > 0 ? at : null); this.spaceK = 1 - inA; U.uUp.value.copy(this.upOverride || _u);
    // тени: привязка к текселям
    const f = _f.copy(focusW).sub(camW); for (const [l, R] of [[this.sun, this.shadowR], [this.sun2, clamp(alt * .8, 420, 1400)]]) { const sc = l.shadow.camera; if (Math.abs(sc.right - R) > R * .02) { sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.updateProjectionMatrix(); } const tx = 2 * R / l.shadow.mapSize.x; _r.set(0, 1, 0).cross(sd).normalize(); _w.copy(sd).cross(_r); const a = focusW.dot(_r), b = focusW.dot(_w); _p.copy(f).addScaledVector(_r, Math.round(a / tx) * tx - a).addScaledVector(_w, Math.round(b / tx) * tx - b); l.target.position.copy(_p); const D = l === this.sun ? 260 : 1500; l.position.copy(_p).addScaledVector(sd, D); l.target.updateMatrixWorld(); }
    // дальние тени на слабых картах рисуем не каждый кадр, а матрицу сдвигаем вслед за миром
    if (Q.farN) { const sh = this.sun2.shadow, H = this.host, o = this.fs || (this.fs = { n: 0, M: new THREE.Matrix4(), S: new THREE.Matrix4(), h: null }); if (H) { _m.compose(_x.copy(H.pos).sub(camW), H.quat, _z.set(1, 1, 1)); const keep = sh.map && o.h === H && o.ok && ++o.n % Q.farN; if (keep) { sh.autoUpdate = false; sh.matrix.copy(o.S).multiply(o.M).multiply(_m.invert()); } else { sh.autoUpdate = true; o.h = H; o.M.copy(_m); o.n = 0; o.ok = 0; o.wait = 1; } } else { sh.autoUpdate = true; o.h = null; } }
    // окружение
    if (this.zoneEnv) this.setEnv(this.zoneEnv.key, this.zoneEnv.c, this.zoneEnv.k); else if (inA > .4) this.setEnv(near.key, near.d.env, 1); else this.setEnv('space', null, 1.5);
    const day = smoothstep(-.12, .25, cz), cd = smoothstep(-.12, .25, near.sites[0].dir.dot(near.sunL)); const dk = inA > .4 ? clamp((.12 + day) / (.12 + cd), .25, 1.6) : 1; this.scene.environmentIntensity = damp(this.scene.environmentIntensity, this.envK * dk, 3, dt);
    _z.copy(sd).addScaledVector(_u, -sd.dot(_u)); if (_z.lengthSq() < 1e-6) _z.set(0, 0, 1); _z.normalize(); if (inA > .4) { _x.copy(_u).cross(_z); _m.makeBasis(_x, _u, _z); this.scene.environmentRotation.setFromRotationMatrix(_m); } else if (this.duskOn) { const q = this.upOverride || _u; _z.copy(sd).addScaledVector(q, -sd.dot(q)).normalize(); _x.copy(q).cross(_z); _m.makeBasis(_x, q, _z); this.scene.environmentRotation.setFromRotationMatrix(_m); } else this.scene.environmentRotation.set(0, 0, 0);
    if (!this.zoneAmb) { const am = near.d.amb; U.uAmb.value.setRGB(am.x, am.y, am.z).multiplyScalar(inA * (1 + (this.wildK || 0))); if (inA < 1) U.uAmb.value.r += .012 * (1 - inA), U.uAmb.value.g += .014 * (1 - inA), U.uAmb.value.b += .03 * (1 - inA); } else U.uAmb.value.copy(this.zoneAmb);
    this.sky.update(dt, camW, this.velRel, clamp(1 - inA * (.12 + 2.2 * smoothstep(-.2, .02, cz)), 0, 1), this.spaceK * (this.inside ? 0 : 1));
    U.uCamDelta.value.copy(camW).sub(this.prevCam || camW); this.prevCam = (this.prevCam || V3()).copy(camW);
    { const h = this.host, st = h && h.map && h.d && h.space ? h : null; if (st) st.camAt = camW; useCity(inA > .25 ? near : null, st, dt, this.time); } { const d = near.d.wet ? .45 : smoothstep(-.02, .22, cz) * inA, L = U.uLitK.value; L.x = mix(1, near.d.litDay ?? .45, d); L.y = mix(1, .62, d); { const H = this.host, on = H && H.map && H.d && H.space; L.z = near.d.wet || on ? 1 : mix(1, .20, smoothstep(.02, .30, cz) * inA); } }
    U.uSMat.value = this.sun.shadow.matrix; U.uBnU.value = U.uUp.value; U.uBnK.value = Q.gi ? clamp(U.uUp.value.dot(U.uSunDir.value) * 1.5, 0, 1.2) : 0;
    this.post.render(dt, _p.copy(this.sky.lantern.position)); if (this.fs && this.fs.wait) { this.fs.wait = 0; this.fs.S.copy(this.sun2.shadow.matrix); this.fs.ok = 1; } this.r.info.reset();
  }
  // пул точечных источников: переезжают к ближайшим фонарям. list: [{x,y,z (отн. камеры), c, i, r}]
  poolLights(list, dt) {
    // первая лампа пула бросает тени: выбираем самую яркую рядом с героем и держимся за неё, пока другая не станет заметно лучше
    if (Q.lampSh) { const P0 = this.pts[0], u = P0.userData, sc = l => l.i * 4 / (3 + (l.px - this.hx) ** 2 + (l.py - this.hy) ** 2 + (l.pz - this.hz) ** 2) * (l.fast || l.noSh ? 0 : 1); let b = null, bs = .05; for (const l of list) { const q = sc(l); if (q > bs) { bs = q; b = l; } } const cs = u.cur && list.includes(u.cur) ? sc(u.cur) : 0; if (u.cur !== b && bs > cs * 1.35) u.drop = 1; if (u.drop || !u.cur) { u.k = Math.max(0, u.k - dt * 5); if (u.k <= 0) { u.cur = b; u.drop = 0; P0.shadow.needsUpdate = true; } } else u.k = Math.min(1, u.k + dt * 4); const l = u.cur; if (l && u.k > 0) { P0.position.set(l.px, l.py, l.pz); P0.color.copy(l.c); P0.distance = l.r * 1.7; P0.intensity = l.i * 9.5 * u.k * (l.fl ? l.fl() : 1); if ((this.shN = (this.shN || 0) + 1) % 2 === 0) P0.shadow.needsUpdate = true; P0.shadow.intensity = .92; } else P0.intensity = 0; list = list.filter(q => q !== l); }
    const pts = Q.lampSh ? this.pts.slice(1) : this.pts, L = list.slice(0, pts.length); const used = new Set(); for (const p of pts) { const u = p.userData; if (u.cur && L.includes(u.cur)) used.add(u.cur); else if (u.cur) u.drop = true; }
    const free = L.filter(l => !used.has(l)); if (free[0] && free[0].fast) { const v = pts[pts.length - 1].userData; if (!v.cur || !v.cur.fast) { v.cur = free.shift(); v.k = 1; v.drop = false; } } for (const p of pts) { const u = p.userData; if (u.drop || !u.cur) { u.k = Math.max(0, u.k - dt * 5); if (u.k <= 0) { u.cur = free.shift() || null; u.drop = false; } } else u.k = Math.min(1, u.k + dt * 4); if (u.cur && u.cur.fast) u.k = 1; const l = u.cur; if (l) { p.position.set(l.px, l.py, l.pz); p.color.copy(l.c); p.distance = l.r * 1.5; p.intensity = l.i * 5 * u.k * (l.fl ? l.fl() : 1); } else p.intensity = 0; }
  }
}
const _u = V3(), _f = V3(), _r = V3(), _w = V3(), _p = V3(), _x = V3(), _z = V3(), _m = new THREE.Matrix4();
export const tick = () => new Promise(r => setTimeout(r));
export function logPatch(m) { if (m.userData.lp || !m.vertexShader || m.depthTest === false) return; m.userData.lp = 1; const v = m.vertexShader, i = v.lastIndexOf('}'); m.vertexShader = 'out float vLgD;\n' + v.slice(0, i) + ' vLgD=1.+gl_Position.w; }'; const f = m.fragmentShader, k = f.indexOf('void main(){'); if (k < 0) return; m.fragmentShader = f.slice(0, k) + 'uniform float logDepthBufFC; in float vLgD; void main(){ gl_FragDepth=log2(vLgD)*logDepthBufFC*.5; ' + f.slice(k + 12); m.needsUpdate = true; }
