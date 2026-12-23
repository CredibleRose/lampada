// material.js — один «убер-материал» на всю геометрию (слой текстуры, металл, свечение лежат в вершинах),
// каскадные тени, мокрые поверхности с SSR, фасады с параллакс-комнатами, паруса, стекло, голограммы
import { THREE, U, Q, V3 } from './core.js';
import { signTex, LAYERS, LAYER_SIZE } from './textures.js';

// --- два каскада теней от одного светила: ближний и дальний (DirectionalLight 0 и 1) ---
{
  const C = THREE.ShaderChunk, s = C.lights_fragment_begin, a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.lights_fragment_begin = s.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  float sunShadow = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    vec3 sc0 = vDirectionalShadowCoord[ 0 ].xyz, sc1 = vDirectionalShadowCoord[ 1 ].xyz;
    float in0 = smoothstep( 0.5, 0.44, max( max( abs( sc0.x - .5 ), abs( sc0.y - .5 ) ), abs( sc0.z - .5 ) ) );
    float s0 = 1.0, s1 = 1.0;
    if ( in0 > 0. ) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    if ( in0 < 1. ) s1 = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    sunShadow = receiveShadow ? mix( s1, s0, in0 ) : 1.0;
    directLight.color *= sunShadow;
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + s.slice(b);
}

const sizeArr = Array.from({ length: LAYERS.length }, (_, i) => (1 / LAYER_SIZE[i]).toFixed(4));

export const FRAG_LIB = /* glsl */`
precision highp sampler2DArray; precision highp sampler3D;
uniform sampler2DArray tAlb, tNrm; uniform sampler2D tPrev, tPrevZ; uniform mat4 uPrevVP; uniform vec3 uCamDelta, uAmb, uUp; uniform float uTime, uWet, uSky, uSSR, uFlick;
float ph(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 perturb(vec3 N,vec3 P,vec2 uv,vec2 n,float k){
  vec3 d1=dFdx(P),d2=dFdy(P); vec2 u1=dFdx(uv),u2=dFdy(uv); vec3 a=cross(d2,N),b=cross(N,d1); vec3 T=a*u1.x+b*u2.x, B=a*u1.y+b*u2.y; float m=max(dot(T,T),dot(B,B));
  if(!(m>1e-20)) return N; m=inversesqrt(m); float z=sqrt(max(1.-dot(n,n),.05)); vec3 r=T*(n.x*k*m)+B*(n.y*k*m)+N*z; float l=dot(r,r); return l>1e-8?r*inversesqrt(l):N; }
void tangents(vec3 N,vec3 P,vec2 uv,out vec3 T,out vec3 B){ vec3 d1=dFdx(P),d2=dFdy(P); vec2 u1=dFdx(uv),u2=dFdy(uv); vec3 a=cross(d2,N),b=cross(N,d1); T=a*u1.x+b*u2.x; B=a*u1.y+b*u2.y; T*=inversesqrt(max(dot(T,T),1e-20)); B*=inversesqrt(max(dot(B,B),1e-20)); }
// отражения в экранном пространстве по прошлому кадру (мокрый асфальт, вода, паркет)
float ssrTh=1.,ssrSt=1.,ssrUp=0.; int ssrN=26;
vec4 ssr(vec3 wp,vec3 rd,float jit){
  if(uSSR<.5) return vec4(0.); float t=.25+length(wp)*.01; float st=(.35+length(wp)*.018)*ssrSt;
  for(int i=0;i<44;i++){ if(i>=ssrN) break; vec3 p=wp+rd*(t+st*jit); vec4 c=uPrevVP*vec4(p+uCamDelta,1.); if(c.w<=.05) break; vec2 s=c.xy/c.w; if(abs(s.x)>1.||abs(s.y)>1.) break; s=s*.5+.5;
    float z=textureLod(tPrevZ,s,0.).r; float dz=c.w-z; if(dz>0.&&(ssrUp<=0.||dot(rd,uUp)*(t+st*jit)>ssrUp)){ if(dz<(st*2.2+.3)*ssrTh){ for(int k=0;k<6;k++){ st*=.5; t+=(dz>0.?-st:st); p=wp+rd*t; c=uPrevVP*vec4(p+uCamDelta,1.); s=c.xy/max(c.w,.05)*.5+.5; dz=c.w-textureLod(tPrevZ,s,0.).r; }
        vec2 e=smoothstep(vec2(0.),vec2(.1),s)*smoothstep(vec2(0.),vec2(.1),1.-s); vec3 h=textureLod(tPrev,s,0.).rgb; h=min(h,vec3(40.)); if(!(h.r+h.g+h.b>=0.)) h=vec3(0.); return vec4(h,e.x*e.y*smoothstep(float(ssrN),float(ssrN)*.7,float(i))); } }
    t+=st; st*=ssrN>30?1.105:1.17; }
  return vec4(0.); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

const FACADE = /* glsl */`
uniform sampler2D tSign;
float sdR(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
// фасад: окна с комнатами внутри. uv — метры, vd — луч взгляда в касательном базисе
void facade(int ty,vec2 uv,vec3 vd,float seed,vec3 tint,inout vec3 alb,inout float ro,inout float me,inout vec3 em,inout vec2 nx,inout float ao,vec2 fw){
  vec2 cs=vec2(2.6,3.3),ws=vec2(.62,.95),of=vec2(0.,.05); float arch=0.,prob=.45,D=3.,fr=.1; vec3 l1=vec3(1.,.62,.28),l2=vec3(1.,.75,.45),l3=vec3(.9,.45,.2),fc=vec3(.16,.09,.05); float fm=0.;
  if(ty==0){ cs=vec2(2.2,3.1); ws=vec2(.98,1.12); prob=.27; D=4.; fr=.05; l1=vec3(.25,.85,1.); l2=vec3(1.,.72,.42); l3=vec3(1.,.22,.62); fc=vec3(.05,.055,.07); fm=1.; }
  else if(ty==1){ arch=1.; prob=.58; ws=vec2(.56,.98); fc=vec3(.10,.06,.035); }
  else if(ty==2){ cs=vec2(3.4,3.4); ws=vec2(1.25,1.0); prob=.35; fr=.09; l1=vec3(1.,.86,.6); l2=vec3(.85,1.,.7); l3=vec3(1.,.8,.5); fc=vec3(.75,.6,.35); fm=1.; }
  else if(ty==3){ cs=vec2(3.2,4.2); ws=vec2(1.05,.42); of=vec2(0.,.5); prob=.42; fr=.14; l1=vec3(1.,.48,.14); l2=vec3(1.,.36,.10); l3=vec3(.8,.85,.6); fc=vec3(.12,.11,.10); fm=1.; }
  else if(ty==4){ cs=vec2(2.8,3.4); ws=vec2(.95,1.05); prob=.03; fr=.07; fc=vec3(.10,.09,.085); D=5.; }
  else if(ty==5){ cs=vec2(3.,5.2); ws=vec2(.62,1.55); arch=2.; prob=.75; l1=vec3(.35,.75,1.); l2=vec3(.62,.5,1.); l3=vec3(.4,1.,.9); fc=vec3(.55,.65,.8); }
  else if(ty==6){ cs=vec2(2.8,3.2); ws=vec2(.55,.55); arch=3.; prob=.7; l1=vec3(1.,.7,.3); l2=vec3(.5,1.,.7); l3=vec3(1.,.55,.8); fc=vec3(.22,.13,.07); }
  else if(ty==7){ cs=vec2(2.6,3.3); ws=vec2(.7,.9); prob=.7; fc=vec3(.55,.36,.14); fm=1.; }
  vec2 q=uv/cs,id=floor(q),f=(fract(q)-.5)*cs-of; float h=ph(id+seed*17.3),h2=ph(id*1.7+seed*9.1+3.),h3=ph(id*2.3+seed*5.+8.);
  float sd; if(arch==1.){ vec2 g=f; g.y-=ws.y-ws.x; sd=f.y>ws.y-ws.x?length(g)-ws.x:sdR(f,ws,.02); } else if(arch==2.){ vec2 g=vec2(abs(f.x)+ws.x*.55,f.y-ws.y+ws.x*1.4); sd=f.y>ws.y-ws.x*1.4?length(g)-ws.x*1.55:sdR(f,ws,.02); } else if(arch==3.) sd=length(f)-ws.x; else sd=sdR(f,ws,ty==2?.45:.04);
  float w=max(fw.x/cs.x,fw.y/cs.y); float far=smoothstep(.10,.45,w); float aa=max(max(fw.x,fw.y),.004);
  float fMask=1.-smoothstep(fr-aa,fr+aa,sd), gl=1.-smoothstep(-aa,aa,sd);
  float mul=(ty==2||ty==0)?min(abs(f.x),1e3):min(abs(f.x),abs(f.y-.12)); if(ty==3) mul=abs(fract(f.x*2.2+.5)-.5)/2.2; if(ty!=0) gl*=smoothstep(.018,.018+aa,mul);
  if(ty==4&&h2>.35){ float br=.25+.5*h3; gl*=1.; }
  float lit=step(h,prob); vec3 lc=h2<.5?l1:(h2<.8?l2:l3); if(ty==0) lit*=.55+.45*step(.04,ph(id+floor(uTime*(1.+3.*h3))*.37)); lc*=.55+.7*h3;
  vec3 room=vec3(0.);
  if(gl>.01&&far<.99){ vec3 d=normalize(vd+vec3(1e-4)); d.z=min(d.z,-.08); vec2 hs=cs*.5; vec2 o0=f+of; vec3 t3=vec3((d.x>0.?hs.x-o0.x:-hs.x-o0.x)/d.x,(d.y>0.?hs.y-o0.y:-hs.y-o0.y)/d.y,-D/d.z); float t=min(t3.x,min(t3.y,t3.z)); vec3 p=vec3(o0,0.)+d*t;
    vec3 wall=mix(vec3(.45,.36,.28),vec3(.35,.40,.42),h3); if(ty==0) wall=mix(vec3(.25,.28,.34),lc,.35); vec3 c=wall; if(t==t3.y) c=d.y>0.?vec3(.6):vec3(.20,.13,.08); 
    if(t==t3.z){ vec2 g=vec2(p.x+h*2.,p.y); float sh=step(.62,fract(g.y*1.3+h2))*step(.2,fract(g.x*.6)); c*=mix(1.,.45,sh*step(.4,h3)); if(h2>.6) c=mix(c,lc*1.2,step(length(vec2(p.x-.3,p.y-.3)),.28)); }
    float tp=(-D*.45)/d.z; if(tp<t){ vec2 g=(vec3(o0,0.)+d*tp).xy; g.x-=(h3-.5)*1.4; g.y+=hs.y; float s=1e3; if(h>.12&&h2<.4){ s=min(length((g-vec2(0.,1.55))/vec2(.9,1.))-.16,sdR(g-vec2(0.,.75),vec2(.24,.72),.18)); s*=1.; } else if(h2<.75) s=sdR(g-vec2(0.,.4),vec2(.8,.4),.05); if(s<0.) c*=.13; }
    float la=1.3/(1.+.35*dot(p-vec3(0.,hs.y-.2,-D*.5),p-vec3(0.,hs.y-.2,-D*.5))); room=c*lc*la*lit*2.2+c*.010;
    float cu=step(.55,h3)*lit; float cx=smoothstep(.0,.02,abs(f.x)-ws.x*(.25+.5*h2)); room=mix(room,lc*vec3(.75,.55,.45)*(.55+.2*sin(f.x*46.)),cu*cx*(ty==0?0.:1.)); }
  vec3 avg=lc*lit*.55; room=mix(room,avg,far); float E=ty==0?2.6:(ty==5||ty==6)?2.2:1.7;
  em+=room*gl*E; alb=mix(alb,fc*(fm>0.?1.4:1.),fMask); me=mix(me,fm*.9,fMask); ro=mix(ro,.4,fMask); nx*=1.-fMask; nx+=(fMask-gl)*sign(f)*vec2(step(ws.x-.03,abs(f.x)),step(ws.y-.03,abs(f.y)))*.45;
  alb=mix(alb,vec3(.012,.015,.018),gl); ro=mix(ro,.06,gl); me=mix(me,0.,gl); ao*=mix(1.,smoothstep(fr,fr+.35,sd)*.35+.65,1.-fMask);
  if(ty==0){ float bl=step(cs.y*.5-.16,abs(f.y+of.y)); float st=step(.93,ph(vec2(id.y,seed*3.)))*bl; em+=st*(h3>.5?l1:l3)*3.*tint; }
}
`;

const VARS = `flat varying vec4 vMat; varying vec4 vTint; varying vec3 vGlow; varying vec2 vUvM; varying vec3 vWP;`;
export function patch(mat, o = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { tSign: { value: signTex } }, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 mat; attribute vec4 glow; attribute vec4 tint; attribute vec2 muv; ${o.sway ? 'uniform float uTime;' : ''} ${VARS} ${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vMat=mat; vTint=tint; vGlow=glow.rgb*glow.a*glow.a*12.; vUvM=muv; ${o.vertex || ''}
${o.sway ? `{ vec4 ip=vec4(transformed,1.);
#ifdef USE_INSTANCING
 ip=instanceMatrix*ip; vTint.rgb*=fract(instanceMatrix[3].x*.37)*.35+.8;
#endif
 float k=tint.a<.0?0.:mat.w/255.; transformed.xz+=k*vec2(sin(uTime*1.3+ip.x*.23+ip.z*.17),cos(uTime*1.1+ip.z*.21))*.10+k*.025*vec2(sin(uTime*4.7+ip.x*2.1+ip.y),cos(uTime*5.3+ip.z*1.7)); }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 wp4=vec4(transformed,1.);
#ifdef USE_INSTANCING
 wp4=instanceMatrix*wp4;
#endif
 vWP=(modelMatrix*wp4).xyz; }`);
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${VARS}\nconst float LS[${sizeArr.length}]=float[](${sizeArr.join(',')}); const int NT[${LAYERS.length}]=int[](${LAYERS.map(k => ['cobble', 'asphalt', 'concrete', 'plaster', 'rock', 'soil', 'paving', 'ashlar', 'cracked', 'moss', 'snow', 'forest', 'grass', 'sand', 'marble'].includes(k) ? 1 : 0).join(',')});\n${FRAG_LIB}\n${FACADE}\n${o.fpars || ''}`);
    f = f.replace('#include <color_fragment>', /* glsl */`
      float sky=vTint.a ${o.dyn ? '*uSky' : ''}; vec3 mEm=vec3(0.); float mRo=.7,mMe=vMat.y/255.,mAo=1.; vec2 mN=vec2(0.); int ly=int(vMat.x+.5); vec2 mUv=vUvM; float roMul=${o.sway ? '1.' : 'vMat.w/128.'};
      vec3 tnt=vTint.rgb*vTint.rgb; float eK=vMat.z/255.; eK=eK*eK*26.;
      if(ly<${LAYERS.length}){ mUv*=LS[ly]; vec4 a=texture(tAlb,vec3(mUv,float(ly))),n=texture(tNrm,vec3(mUv,float(ly))); vec4 ma=texture(tAlb,vec3(mUv*.13+.37,${LAYERS.indexOf('macro')}.)); { float k2=smoothstep(.36,.62,texture(tAlb,vec3(vUvM*.031+.53,${LAYERS.indexOf('macro')}.)).r); if(NT[ly]>0&&k2>.001){ vec2 q2=mUv*.83+vec2(.31,.67); vec4 a2=texture(tAlb,vec3(q2,float(ly))),n2=texture(tNrm,vec3(q2,float(ly))); float w2=smoothstep(.35,.65,k2+(a2.g-a.g)*.6); a=mix(a,a2,w2); n=mix(n,n2,w2); } } a.rgb*=a.rgb;
        diffuseColor.rgb=a.rgb*tnt*(.78+.62*ma.r*ma.r*1.6); mMe*=a.a; mRo=clamp(n.b*roMul*(.82+.4*ma.g),.04,1.); mAo=n.a; mN=n.rg*2.-1.; }
      else if(ly>=60){ vec4 a=texture(tAlb,vec3(vUvM*.45,${LAYERS.indexOf('plain')}.)); int wl=ly==60?${LAYERS.indexOf('panel')}:ly==61?${LAYERS.indexOf('brick')}:ly==63||ly==64?${LAYERS.indexOf('concrete')}:ly==66?${LAYERS.indexOf('bark')}:ly==67?${LAYERS.indexOf('wood')}:${LAYERS.indexOf('plain')};
        float wk=ly==61?1.8:1.; a=texture(tAlb,vec3(vUvM*LS[wl]*wk,float(wl))); vec4 n=texture(tNrm,vec3(vUvM*LS[wl]*wk,float(wl))); { vec4 mb=texture(tAlb,vec3(vUvM*.021+.17,${LAYERS.indexOf('macro')}.)); a.rgb*=.86+.34*mb.r; } diffuseColor.rgb=a.rgb*a.rgb*tnt; mMe=a.a*(ly==60?.6:0.); mRo=n.b; mAo=n.a; mN=n.rg*2.-1.; }
      else if(ly==50){ vec4 s=texture2D(tSign,vUvM); float fl=vMat.w>200.?step(.12,fract(sin(floor(uTime*9.)*12.9+vMat.w)*437.5)):1.; diffuseColor.rgb=vec3(.02); mEm=s.r*tnt*eK*fl; mRo=.35; }
      else if(ly==52){ vec2 p=vUvM; float k=vMat.w; float ln=floor(p.y*18.); float b=step(fract(p.x*2.+ph(vec2(ln,k))*3.),.3+.6*ph(vec2(ln+floor(uTime*1.5+k),k)))*step(.3,fract(p.y*18.)); float wv=smoothstep(.05,.0,abs(p.y-.5-.22*sin(p.x*14.+uTime*3.+k)*sin(p.x*3.+uTime))); float s=k>128.?wv:b*.7; s+=.08; s*=.8+.2*sin(p.y*240.); mEm=s*tnt*eK; diffuseColor.rgb=vec3(.01); mRo=.12; }
      else { diffuseColor.rgb=tnt; mRo=clamp(.6*roMul,.04,1.); }
      if(vMat.z>0.&&ly<50){ mEm+=tnt*eK*(${o.dyn ? '1.' : '.75+.5*diffuseColor.g/max(tnt.g,.05)'}); }
      ${o.color || ''}`);
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mMe;');
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      if(ly>=60){ vec3 T,B; tangents(normal,-vViewPosition,vUvM,T,B); vec3 v=normalize(-vViewPosition); vec2 fw=fwidth(vUvM); facade(ly-60,vUvM,vec3(dot(v,T),dot(v,B),dot(v,normal)),vMat.w,tnt,diffuseColor.rgb,roughnessFactor,metalnessFactor,mEm,mN,mAo,fw); }
      if(ly<50||ly>=60) normal=perturb(normal,-vViewPosition,vUvM,mN,1.);
      float ssrK=0.; vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz);
      if(uWet>.01&&sky>.45){ float up=dot(wN,uUp); float pu=texture(tAlb,vec3(vUvM*.045,${LAYERS.indexOf('macro')}.)).r; float w=uWet*smoothstep(.2,.8,up); float puddle=w*smoothstep(.50,.62,pu*pu*1.3+.12*mAo); diffuseColor.rgb*=mix(1.,.45,uWet*.8*max(up,.25)*(1.-metalnessFactor)); roughnessFactor=mix(roughnessFactor,roughnessFactor*.45,uWet*.8); roughnessFactor=mix(roughnessFactor,.03,puddle);
        vec3 nv=normalize((viewMatrix*vec4(uUp,0.)).xyz); vec2 rp=vUvM*2.5; vec2 ri=vec2(0.); for(int k=0;k<2;k++){ vec2 c=floor(rp)+float(k)*.5,fp=fract(rp)-.5; float hh=ph(c+float(k)*7.); float tt=fract(uTime*1.4+hh); vec2 dd=fp-(vec2(ph(c+1.),ph(c+2.))-.5)*.5; float l=length(dd); ri+=dd/max(l,.01)*sin((l-tt*.5)*60.)*smoothstep(.06,.0,abs(l-tt*.5))*(1.-tt); rp*=1.7; }
        normal=normalize(mix(normal,normalize(nv+vec3(ri*.12,0.)),puddle*.95)); ssrK=max(puddle,w*.35); }
      if(ly==${LAYERS.indexOf('marble')}) ssrK=.6; ${o.normal || ''}`);
    f = f.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=mEm;');
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { float gI=dot(vGlow,vec3(.333)); iblIrradiance*=sky*mAo; irradiance+=(vGlow+uAmb*${o.dyn ? '1.' : '(.35+.65*(1.-sky))'})*mAo*PI*.32;
        vec3 R=reflect(-geometryViewDir,normal); vec3 Rw=(vec4(R,0.)*viewMatrix).xyz; float rs=.5+.5*sin(Rw.x*5.3+vWP.x*.15+1.)*sin(Rw.y*4.1+.7)*sin(Rw.z*5.7+vWP.z*.15); float room=.25+2.6*pow(max(rs,0.),mix(7.,1.5,roughnessFactor));
        radiance=radiance*mix(.05,1.,sky)*mix(.5,1.,mAo)${o.spec ? '*' + o.spec : ''}+(vGlow+uAmb*(1.-sky))*room*.45;
        if(ssrK>.01){ vec4 s=ssr(vWP,normalize(Rw),ign(gl_FragCoord.xy)); radiance=mix(radiance,s.rgb,s.a*ssrK); } }`);
    f = f.replace('#include <opaque_fragment>', `${o.end || ''}
      if(!(outgoingLight.r+outgoingLight.g+outgoingLight.b<1e6)) outgoingLight=vec3(0.);
      #include <opaque_fragment>`);
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => 'uber' + (o.key || '') + (o.dyn ? 'd' : '') + (o.sway ? 's' : '');
  return mat;
}
const std = (p = {}) => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, ...p });
export const mats = {};
export function initMaterials() {
  mats.uber = patch(std());
  mats.uber2 = patch(std({ side: THREE.DoubleSide }), { key: '2' });
  mats.dyn = patch(std(), { dyn: 1, fpars: 'uniform vec3 uSunC;', uniforms: { uSunC: U.uSunCol }, end: `{ float rim=pow(clamp(1.-dot(normal,geometryViewDir),0.,1.),3.); outgoingLight+=diffuseColor.rgb*(uAmb*.6+uSunC*.012*uSky)+rim*(diffuseColor.rgb*.6+.06)*(uAmb*1.2+vec3(.10,.13,.18)*uSky*.6+vGlow); }` });
  mats.veg = patch(std({ side: THREE.DoubleSide }), { sway: 1, key: 'v' });
  mats.glass = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uTintG: { value: new THREE.Color(.5, .7, .8) } },
    vertexShader: `in vec4 tint; in vec4 mat; out vec3 vN,vW; out vec4 vT; out float vE; void main(){ vT=tint; vE=mat.z/255.; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; in vec3 vN,vW; in vec4 vT; in float vE; out vec4 o; uniform vec3 uSunDir,uSunCol; uniform float uTime; void main(){ vec3 n=normalize(vN),v=normalize(-vW); if(dot(n,v)<0.)n=-n; float f=.06+.94*pow(clamp(1.-dot(n,v),0.,1.),4.); vec3 r=reflect(-v,n); float s=pow(max(dot(r,uSunDir),0.),220.)*6.; vec3 sk=mix(vec3(.05,.06,.09),vec3(.35,.42,.55),.5+.5*r.y)*(.3+.4*dot(uSunCol,vec3(.3))); vec3 t=vT.rgb*vT.rgb; float st=.5+.5*sin(dot(vW,vec3(.3,1.7,.2))+r.x*4.); o=vec4(sk*f+t*(.12+vE*vE*9.)*(.8+.2*st)+uSunCol*s*vT.a,clamp(.10+f*.7+vE*.35,0.,.92)); }`
  });
  mats.holo = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime },
    vertexShader: `in vec4 tint; in vec4 mat; out vec3 vN,vW,vP; out vec4 vT; uniform float uTime; void main(){ vT=tint; vP=position; vec3 p=position; float g=step(.985,fract(sin(floor(uTime*7.)*3.3+floor(p.y*2.))*43758.5)); p.x+=g*.4; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; in vec3 vN,vW,vP; in vec4 vT; out vec4 o; uniform float uTime; void main(){ vec3 n=normalize(vN+1e-5),v=normalize(-vW); float f=pow(1.-abs(dot(n,v)),1.6); float sc=.65+.35*sin(vP.y*26.-uTime*6.); float b=.8+.2*sin(uTime*13.+vP.y*.7); o=vec4(vT.rgb*vT.rgb*(f*1.9+.16)*sc*b*2.2,1.); }`
  });
  mats.sail = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, uFill: { value: 0 }, uPower: { value: .4 }, uOpen: { value: 1 }, uSailCol: { value: new THREE.Color(.95, .62, .25) }, uSailCol2: { value: new THREE.Color(.2, .75, .8) } },
    vertexShader: `in vec4 sinfo; uniform float uTime,uFill,uOpen; out vec2 vU; out vec3 vN,vW; out float vK; void main(){ vU=uv; vK=sinfo.w; vec3 p=position; float b=4.*uv.x*(1.-uv.x)*sin(3.1416*clamp(uv.y,0.,1.)); float fl=sin(uv.x*7.+uTime*2.6+sinfo.w*3.)*sin(uv.y*5.-uTime*3.1)*.12*(.4+uFill)+sin(uTime*7.+uv.x*16.)*.03*uv.x; p+=sinfo.xyz*(b*(.25+uFill*1.25)+fl*min(1.,b*2.)); vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; precision highp sampler2DArray; in vec2 vU; in vec3 vN,vW; in float vK; out vec4 o; uniform sampler2DArray tAlb; uniform float uTime,uPower,uFill; uniform vec3 uSunDir,uSunCol,uSailCol,uSailCol2,uAmb;
      float ln(float x,float w){ x=abs(fract(x)-.5); float d=fwidth(x)*1.2+1e-4; return smoothstep(.5-w-d,.5-w+d,x); }
      void main(){ vec2 u=vU; vec3 n=normalize(vN+1e-5),v=normalize(-vW); if(dot(n,v)<0.)n=-n; float cl=texture(tAlb,vec3(u*7.,11.)).r; float ma=texture(tAlb,vec3(u*.6,29.)).r;
        // рисунок крыла мотылька: расходящиеся жилки, перемычки, «глазок»
        float ph=u.y+.12*sin(u.x*3.+vK)*u.x; float fan=ph*(7.+vK*1.); float ve=ln(fan,.035/(0.4+u.x)); ve=max(ve,ln(fan*2.,.03)*smoothstep(.45,.6,u.x)*.8); float cr=ln(u.x*4.5+.35*sin(ph*18.),.02)*.6; ve=max(ve,cr);
        vec2 e=(u-vec2(.70,.55))*vec2(1.35,1.); float d=length(e); float eye=smoothstep(.012,.0,abs(d-.17)-.012)+smoothstep(.012,.0,abs(d-.115)-.006)+smoothstep(.055,.03,d); float pu=smoothstep(.115,.07,d); float bd=smoothstep(.035,.02,min(min(u.y,1.-u.y),min(1.-u.x,u.x+.02)));
        float pulse=.6+.8*pow(.5+.5*sin(u.x*9.-uTime*(2.+3.*uFill)+vK),4.); vec3 base=mix(vec3(.60,.44,.27),vec3(.34,.20,.13),smoothstep(.3,.75,ma)); base=mix(base,vec3(.18,.10,.08),smoothstep(.75,1.,u.x)*.7); base=mix(base,vec3(.05,.05,.07),pu*.8); base*=.6+.6*cl;
        float nl=dot(n,uSunDir); float back=max(-nl,0.),fr=max(nl,0.); vec3 lit=base*uSunCol*(fr*.32+back*.42*vec3(1.2,.8,.45))+base*(uAmb*.6+.02);
        vec3 gl=mix(uSailCol,uSailCol2,clamp(eye+smoothstep(.6,1.,u.x)*.6,0.,1.)); float en=(ve*.9*pulse+eye*1.5+bd*.7)*uPower*1.25+uPower*.05*(.5+ma); o=vec4(lit+gl*en,1.); if(!(o.r+o.g+o.b<1e5)) o=vec4(0.,0.,0.,1.); }`
  });
  return mats;
}
export const lib = { V3 };
