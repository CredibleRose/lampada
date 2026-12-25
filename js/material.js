// material.js — один «убер-материал» на всю геометрию (слой текстуры, металл, свечение лежат в вершинах),
// каскадные тени, мокрые поверхности с SSR, фасады с параллакс-комнатами, паруса, стекло, голограммы
import { THREE, U, Q, V3 } from './core.js';
import { signTex, LAYERS, LAYER_SIZE } from './textures.js';
import { GLSL_CITY } from './citymap.js';
// мягкие тени без зернистого шума: выборка с постоянным поворотом
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/interleavedGradientNoise\( gl_FragCoord\.xy \)/g, '.11');

// --- два каскада теней от одного светила: ближний и дальний (DirectionalLight 0 и 1) ---
{
  const C = THREE.ShaderChunk, s = C.lights_fragment_begin, a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  C.lights_fragment_begin = s.slice(0, a) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  DirectionalLight directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  float sunShadow = 1.0; vec3 bncI = vec3( 0. );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    vec3 sc0 = vDirectionalShadowCoord[ 0 ].xyz, sc1 = vDirectionalShadowCoord[ 1 ].xyz;
    float in0 = smoothstep( 0.5, 0.44, max( max( abs( sc0.x - .5 ), abs( sc0.y - .5 ) ), abs( sc0.z - .5 ) ) );
    float s0 = 1.0, s1 = 1.0;
    if ( in0 > 0. ) s0 = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
    if ( in0 < 1. ) s1 = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, 1.0, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    sunShadow = receiveShadow ? mix( s1, s0, in0 ) : 1.0;
    // отскок солнца от земли: если площадка перед стеной освещена, стена получает тёплый свет снизу
    if ( uBnK > 0. && in0 > 0. ) { vec3 nW = ( vec4( geometryNormal, 0. ) * viewMatrix ).xyz; float nu = dot( nW, uBnU ), dn = .5 - .5 * nu; if ( dn > .04 ) { vec3 hz = normalize( nW - uBnU * nu + vec3( 1e-3 ) ); mat3 m3 = mat3( uSMat ); float lb = 0.; for ( int i = 0; i < 2; i ++ ) { vec3 of = hz * ( i == 0 ? 1.7 : 4.6 ) + uBnU * .25; lb += getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, 1.0, directionalLightShadows[ 0 ].shadowBias, 1., vec4( sc0 + m3 * of, 1. ) ); } bncI = directLight.color * uBnC * ( dn * lb * .5 * uBnK * in0 ); } }
    #ifndef NO_CLOUD
    sunShadow *= cloudSh( ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz );
    #endif
    directLight.color *= sunShadow;
  #endif
  #ifdef POM_N
  directLight.color *= pomSh;
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + s.slice(b) + `
#if defined( RE_IndirectDiffuse ) && ( NUM_DIR_LIGHTS > 0 )
  irradiance += bncI;
#endif
`;
  C.lights_pars_begin = `uniform mat4 uSMat; uniform float uBnK; uniform vec3 uBnC, uBnU;\n#ifndef CITY_IN\n#ifdef CITY_ON\n${GLSL_CITY}\n#else\nconst float cyK = 0., cyV = 1.; const vec4 cyL = vec4( 0. ); const vec3 uCW = vec3( 1. ); uniform mat4 uCM; uniform vec4 uCS;\n#endif\n#endif
#ifndef NO_CLOUD
// тени облаков: большие тёмные пятна медленно идут по улицам
float cHs( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * .1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float cNs( vec2 p ) { vec2 i = floor( p ), f = p - i; f = f * f * ( 3. - 2. * f ); return mix( mix( cHs( i ), cHs( i + vec2( 1., 0. ) ), f.x ), mix( cHs( i + vec2( 0., 1. ) ), cHs( i + 1. ), f.x ), f.y ); }
float cloudSh( vec3 wp ) { if ( uCS.x <= .01 ) return 1.; vec3 q = ( uCM * vec4( wp, 1. ) ).xyz; vec2 p = ( q.xz + q.y * .6 + uCS.yz ) * .0098 + uCS.w * 17.; float n = cNs( p ) * .62 + cNs( p * 2.3 + 5.7 ) * .28 + cNs( p * 6.1 + 1.3 ) * .10, T = .66 - uCS.x * .34; return 1. - .52 * smoothstep( T - .035, T + .085, n ); }
#endif
` + C.lights_pars_begin;
  // свет улицы: небо видно не всё, стены подкрашивают тень, фонари лежат пятнами
  C.lights_fragment_maps += `
#if defined( RE_IndirectDiffuse )
  #ifdef CITY_ON
  { vec3 nWc = ( vec4( normal, 0. ) * viewMatrix ).xyz; cityAt( ( vec4( - vViewPosition, 0. ) * viewMatrix ).xyz, nWc ); }
  #endif
  if ( cyK > 0. ) { iblIrradiance *= cyV * mix( uCW, vec3( 1. ), cyV ); radiance *= mix( .22, 1., cyV ); irradiance += cyL.rgb; }
#endif
`;
}

const PDEP = {"cobble": 0.026, "paving": 0.016, "ashlar": 0.020, "brick": 0.014, "deck": 0.014, "planks": 0.016, "oldboard": 0.012, "concrete": 0.01, "plaster": 0.01, "rock": 0.11, "basalt": 0.09, "strata": 0.09, "cracked": 0.034, "rooftile": 0.075, "slate": 0.04, "corrug": 0.035, "bark": 0.065, "birch": 0.01, "tiles": 0.012, "panel": 0.018, "plate": 0.01, "rust": 0.012, "grate": 0.05, "scales": 0.03, "crystal": 0.04, "soil": 0.05, "forest": 0.05, "moss": 0.04, "oldwall": 0.018, "oldbrick": 0.03, "tread": 0.01, "filigree": 0.014, "hullw": 0.016, "hulld": 0.022, "hullp": 0.012, "alien": 0.055, "flesh": 0.05, "lava": 0.08, "ice": 0.03, "books": 0.035, "leather": 0.004, "asphalt": 0.012, "snow": 0.03, "sand": 0.03}; // глубина рельефа, м
export const POMG = Q.pom ? `#define POM_N ${Q.pom}\n#define POM_S ${Q.pomS}\n#define POM_R ${Q.pomR}\n` : '';
const sizeArr = Array.from({ length: LAYERS.length }, (_, i) => (1 / LAYER_SIZE[i]).toFixed(4));

export const FRAG_LIB = /* glsl */`
precision highp sampler2DArray; precision highp sampler3D;
uniform sampler2DArray tAlb, tNrm, tSheet; uniform sampler2D tWear; uniform vec4 uWearI, uWearO; uniform float uFlr; uniform sampler2D tPrev, tPrevZ; uniform mat4 uPrevVP; uniform vec3 uCamDelta, uAmb, uUp; uniform float uTime, uWet, uSky, uSSR, uFlick;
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
// фактура сжата к своему среднему тону: форма и свет важнее узора
vec3 calm(vec3 c,vec3 q){ vec3 m=textureLod(tAlb,q,7.).rgb; vec3 d=c-m; float l=dot(d,vec3(.3,.55,.15)); c=m+d*(l<0.?.34:.52); float hi=max(c.r,max(c.g,c.b)),sa=(hi-min(c.r,min(c.g,c.b)))/max(hi,.01); return mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.-.42*smoothstep(.28,.75,sa)); }
float hao(float h){ return mix(.62,1.,smoothstep(.02,.48,h)); }
float pomSh=1.;
#ifdef POM_N
// параллакс с перекрытием: луч идёт по карте высот, потом от точки попадания к солнцу — тень от рельефа
vec2 pom(vec2 uv,float l,vec2 dx,vec2 dy,vec3 v,vec3 s,float dep,float k){
  float n=mix(float(POM_N),float(POM_N)*.45,clamp(v.z,0.,1.)),st=1./n,r=1.; vec2 P=v.xy/max(v.z,.2)*dep*k,o=vec2(0.),po=o; float h=textureGrad(tNrm,vec3(uv,l),dx,dy).a,ph=h;
  for(int i=0;i<POM_N;i++){ if(h>=r) break; po=o; ph=h; r-=st; o-=P*st; h=textureGrad(tNrm,vec3(uv+o,l),dx,dy).a; }
  float a=h-r,b=r+st-ph,t=clamp(a/max(a+b,1e-4),0.,1.); o=mix(o,po,t); float hr=min(r+st*t,1.);
  if(s.z>.03){ vec2 S=s.xy/max(s.z,.22)*dep*k*(1.-hr); float oc=0.; for(int i=1;i<=POM_S;i++){ float f=float(i)/float(POM_S); oc=max(oc,(textureGrad(tNrm,vec3(uv+o+S*f,l),dx,dy).a-mix(hr,1.,f)-.02)*(1.-.5*f)); } pomSh=1.-.85*smoothstep(0.,.14,oc); }
  return o; }
#endif
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

const FACADE = /* glsl */`
uniform sampler2D tSign; uniform vec4 uLitK;
float sdR(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
// комната первого этажа с настоящей глубиной: пол, полки с товаром, прилавок, лампы под потолком, люди внутри
vec3 shopRoom(vec2 uv,vec3 d,float seed,vec3 lc,float blur){
  vec2 cs=vec2(3.4,2.95); float id=floor(uv.x/cs.x); vec3 o=vec3(uv.x-(id+.5)*cs.x,uv.y,0.); float h=ph(vec2(id*1.7+seed*13.1,3.7)),h2=ph(vec2(id*2.9+seed*7.3,9.1)),h3=ph(vec2(id*.7+seed*5.9,1.3)); float D=3.1+1.6*h; d.z=min(d.z,-.06);
  vec3 t3=vec3(((d.x>0.?1.7:-1.7)-o.x)/(abs(d.x)<1e-4?1e-4:d.x),((d.y>0.?cs.y:0.)-o.y)/(abs(d.y)<1e-4?1e-4:d.y),-D/d.z); float t=min(abs(t3.x),min(abs(t3.y),t3.z)); vec3 p=o+d*t; int k=t==t3.z?2:t==abs(t3.y)?1:0;
  vec3 wc=mix(mix(vec3(.42,.27,.17),vec3(.50,.44,.34),h2),vec3(.20,.30,.30),step(.72,h3)),c=wc;
  if(k==1){ if(d.y>0.){ c=vec3(.42,.38,.33); } else { vec2 q=floor(p.xz*2.2); c=mix(vec3(.16,.10,.065),vec3(.30,.21,.14),step(.5,fract((q.x+q.y)*.5))*(1.-blur)+.5*blur); } }
  else { float s=k==2?p.x+h*3.:p.z+7.; c*=p.y<.95?.62:1.; bool sv=k==2||h2>.45; if(sv&&p.y>.34&&p.y<2.36){ float v=(p.y-.34)/.46,r=floor(v),fy=fract(v)*.46; float w=.17+.10*ph(vec2(r,seed+(k==2?1.:4.))),n=floor(s/w),fx=fract(s/w)-.5; float a=ph(vec2(n+id*9.,r*3.1+seed)),b=ph(vec2(n*1.9+3.,r+seed*2.+id)); vec3 ic=.5+.42*cos(6.2831*(a*.8+vec3(.02,.12,.24)))-.08; ic=mix(ic,vec3(dot(ic,vec3(.33))),.45); float it=step(fy,.12+.24*b)*step(abs(fx),.26+.20*a)*step(.14,a); ic*=.55+.75*smoothstep(-.5,.35,-abs(fx-.12)); vec3 bk=wc*.34; c=mix(mix(bk,ic,it),mix(bk,ic,.45),blur); c=mix(c,wc*.75,step(.425,fy)*(1.-blur)); c*=mix(.55,1.,smoothstep(.46,.18,fy)); } }
  // свет: две лампы в глубине
  float x0=(h-.5)*1.1; vec3 L1=vec3(x0,2.42,-1.05),L2=vec3(-x0,2.42,-D+.75); vec3 n=k==2?vec3(0.,0.,1.):k==1?vec3(0.,d.y>0.?-1.:1.,0.):vec3(d.x>0.?-1.:1.,0.,0.); float e=.10; vec3 q1=L1-p,q2=L2-p; e+=1.5*(.35+.65*max(dot(n,normalize(q1)),0.))/(.55+dot(q1,q1))+1.2*(.35+.65*max(dot(n,normalize(q2)),0.))/(.55+dot(q2,q2)); vec3 col=c*lc*e*1.5;
  // прилавок и человек за ним
  float zc=-1.35-.7*h2,tc=(zc-o.z)/d.z; if(tc<t){ vec3 g=o+d*tc; float side=h>.5?1.:-1.; float gx=g.x*side; float lt=1.3/(.7+dot(L1-g,L1-g)); if(h3>.25&&g.y<1.02&&gx>-.35){ float pn=abs(fract(g.x*1.25)-.5); col=lc*(g.y>.95?vec3(.62,.44,.28):vec3(.26,.155,.09)*(.75+.5*smoothstep(.03,.07,pn)))*lt*1.35; t=tc; }
    else if(h2>.30){ vec2 m=g.xy-vec2(side*(.55+.35*h),0.); float sd=min(length((m-vec2(.0,1.60))/vec2(.86,1.))-.125,sdR(m-vec2(0.,1.06),vec2(.23,.40),.17)); if(sd<0.){ vec3 cl=.5+.4*cos(6.2831*(h*1.7+vec3(0.,.15,.3))); cl=mix(cl,vec3(dot(cl,vec3(.33))),.5)*.5; float hd=step(1.475,m.y); cl=mix(cl,mix(vec3(.50,.33,.24),vec3(.09,.055,.04),step(1.62,m.y+.4*abs(m.x))),hd); col=cl*lc*lt*(.6+.9*smoothstep(-.02,-.14,sd)); t=tc; } } }
  // подвесные лампы: абажур и светящийся шар
  for(int i=0;i<2;i++){ vec3 lp=i==0?L1:L2; lp.y-=.14; float tl=dot(lp-o,d); if(tl<t){ float r=length(o+d*tl-lp); col=mix(col,lc*3.2,smoothstep(.105,.075,r)); col+=lc*.10/(1.+90.*r*r); } }
  return col; }
// фасад: окна с комнатами внутри. uv — метры, vd — луч взгляда в касательном базисе
float h8(float s){ return fract(s*7.31+.17); }
void facade(int ty,vec2 uv,vec3 vd,float seed,vec3 tint,inout vec3 alb,inout float ro,inout float me,inout vec3 em,inout vec2 nx,inout float ao,vec2 fw){
  if(ty==9){ float blur=smoothstep(.02,.11,max(fw.x,fw.y)); float dk=step(seed,.5); vec3 rc=shopRoom(uv,normalize(vd+vec3(1e-4)),seed,tint,blur); em+=rc*mix(1.55*uLitK.y,.10,dk); alb=mix(vec3(.012,.014,.017),vec3(.17,.25,.31),dk); ro=.05; me=.55*dk; nx=vec2(0.); ao=1.; return; }
  vec2 cs=vec2(2.6,3.3),ws=vec2(.62,.95),of=vec2(0.,.05); float arch=0.,prob=.45,D=3.,fr=.1; vec3 l1=vec3(1.,.62,.28),l2=vec3(1.,.75,.45),l3=vec3(.9,.45,.2),fc=vec3(.16,.09,.05); float fm=0.;
  if(ty==0){ cs=vec2(2.2,3.1); ws=vec2(.98,1.12); prob=.30; D=4.; fr=.05; l1=vec3(.50,.84,1.); l2=vec3(1.,.70,.40); l3=vec3(1.,.36,.56); fc=vec3(.05,.055,.07); fm=1.; }
  else if(ty==1){ arch=1.; prob=.58; ws=vec2(.56,.98); fc=vec3(.10,.06,.035); }
  else if(ty==2){ cs=vec2(3.4,3.4); ws=vec2(1.25,1.0); prob=.35; fr=.09; l1=vec3(1.,.86,.6); l2=vec3(.85,1.,.7); l3=vec3(1.,.8,.5); fc=vec3(.75,.6,.35); fm=1.; }
  else if(ty==3){ cs=vec2(3.2,4.2); ws=vec2(1.05,.42); of=vec2(0.,.5); prob=.42; fr=.14; l1=vec3(1.,.48,.14); l2=vec3(1.,.36,.10); l3=vec3(.8,.85,.6); fc=vec3(.12,.11,.10); fm=1.; }
  else if(ty==4){ cs=vec2(2.8,3.4); ws=vec2(.95,1.05); prob=.03; fr=.07; fc=vec3(.10,.09,.085); D=5.; }
  else if(ty==5){ cs=vec2(3.,5.2); ws=vec2(.62,1.55); arch=2.; prob=.62; l1=vec3(1.,.64,.30); l2=vec3(1.,.76,.44); l3=vec3(.45,.75,1.); fc=vec3(.55,.65,.8); }
  else if(ty==6){ cs=vec2(2.8,3.2); ws=vec2(.55,.55); arch=3.; prob=.7; l1=vec3(1.,.7,.3); l2=vec3(.5,1.,.7); l3=vec3(1.,.55,.8); fc=vec3(.22,.13,.07); }
  else if(ty==7){ cs=vec2(2.6,3.3); ws=vec2(.7,.9); prob=.7; fc=vec3(.55,.36,.14); fm=1.; }
  else if(ty==8){ cs=vec2(2.6,3.3); ws=vec2(.7,.9); prob=.34; fr=.13; l1=vec3(1.,.72,.40); l2=vec3(1.,.82,.55); l3=vec3(1.,.6,.32); fc=h8(seed)>.5?vec3(.10,.30,.32):vec3(.62,.54,.42); }
  vec2 q=uv/cs,id=floor(q),f=(fract(q)-.5)*cs-of; float h=ph(id+seed*17.3),h2=ph(id*1.7+seed*9.1+3.),h3=ph(id*2.3+seed*5.+8.);
  float sd; if(arch==1.){ vec2 g=f; g.y-=ws.y-ws.x; sd=f.y>ws.y-ws.x?length(g)-ws.x:sdR(f,ws,.02); } else if(arch==2.){ vec2 g=vec2(abs(f.x)+ws.x*.55,f.y-ws.y+ws.x*1.4); sd=f.y>ws.y-ws.x*1.4?length(g)-ws.x*1.55:sdR(f,ws,.02); } else if(arch==3.) sd=length(f)-ws.x; else sd=sdR(f,ws,ty==2?.45:.04);
  float w=max(fw.x/cs.x,fw.y/cs.y); float far=smoothstep(.10,.45,w); float aa=max(max(fw.x,fw.y),.004);
  float fMask=1.-smoothstep(fr-aa,fr+aa,sd), gl=1.-smoothstep(-aa,aa,sd);
  float mul=(ty==2||ty==0)?min(abs(f.x),1e3):min(abs(f.x),abs(f.y-.12)); if(ty==3) mul=abs(fract(f.x*2.2+.5)-.5)/2.2; if(ty!=0) gl*=smoothstep(.018,.018+aa,mul);
  if(ty==4&&h2>.35){ float br=.25+.5*h3; gl*=1.; }
  float lit=step(h,prob*uLitK.x); vec3 lc=ty==0?(h2<.34?l1:(h2<.93?l2:l3)):h2<.5?l1:(h2<.8?l2:l3); { float g=ph(floor(id/vec2(3.,2.))+seed*3.); if(ty==0&&g>.55) lc=mix(lc,l2,.8); } if(ty==0) lit*=.55+.45*step(.04,ph(id+floor(uTime*(1.+3.*h3))*.37)); lc*=.55+.7*h3;
  vec3 room=vec3(0.);
  if(gl>.01&&far<.99){ vec3 d=normalize(vd+vec3(1e-4)); d.z=min(d.z,-.08); vec2 hs=cs*.5; vec2 o0=f+of; vec3 t3=vec3((d.x>0.?hs.x-o0.x:-hs.x-o0.x)/d.x,(d.y>0.?hs.y-o0.y:-hs.y-o0.y)/d.y,-D/d.z); float t=min(t3.x,min(t3.y,t3.z)); vec3 p=vec3(o0,0.)+d*t;
    vec3 wall=mix(vec3(.45,.36,.28),vec3(.35,.40,.42),h3); if(ty==0) wall=mix(vec3(.25,.28,.34),lc,.35); vec3 c=wall; if(t==t3.y) c=d.y>0.?vec3(.6):vec3(.20,.13,.08); 
    if(t==t3.z){ vec2 g=vec2(p.x+h*2.,p.y); float sh=step(.62,fract(g.y*1.3+h2))*step(.2,fract(g.x*.6)); c*=mix(1.,.45,sh*step(.4,h3)); if(h2>.6) c=mix(c,lc*1.2,step(length(vec2(p.x-.3,p.y-.3)),.28)); }
    float tp=(-D*.45)/d.z; if(tp<t){ vec2 g=(vec3(o0,0.)+d*tp).xy; g.x-=(h3-.5)*1.4; g.y+=hs.y; float s=1e3; if(h>.12&&h2<.4){ s=min(length((g-vec2(0.,1.55))/vec2(.9,1.))-.16,sdR(g-vec2(0.,.75),vec2(.24,.72),.18)); s*=1.; } else if(h2<.75) s=sdR(g-vec2(0.,.4),vec2(.8,.4),.05); if(s<0.) c*=.13; }
    float la=1.3/(1.+.35*dot(p-vec3(0.,hs.y-.2,-D*.5),p-vec3(0.,hs.y-.2,-D*.5))); room=c*lc*la*lit*2.2+c*.010;
    float cu=step(.55,h3)*lit; float cx=smoothstep(.0,.02,abs(f.x)-ws.x*(.25+.5*h2)); room=mix(room,lc*vec3(.75,.55,.45)*(.55+.2*sin(f.x*46.)),cu*cx*(ty==0?0.:1.)); }
  float yy=f.y/ws.y, bl=ty==0?step(.34,h3):step(.62,h3), sl=.42+.58*smoothstep(.30,.42,abs(fract(f.y*11.)-.5)); if(ty==0) room*=mix(1.,mix(1.,sl,1.-smoothstep(.01,.05,fw.y)),bl*step(mix(-.9,.7,h2),yy));
  vec3 avg=lc*lit*(.20+.62*smoothstep(-1.1,.9,yy))*mix(1.,.5,bl*step(mix(-.9,.7,h2),yy)); avg*=1.-.55*step(.3,h)*step(length(vec2(f.x-(h2-.5)*ws.x,(f.y+ws.y*.55)*.7)),.34)*step(.5,h3); room=mix(room,avg,far); float E=(ty==0?1.9:(ty==5||ty==6)?2.2:1.7)*uLitK.y;
  { float u=-(f.y+ws.y+fr); float in1=smoothstep(ws.x+.12,ws.x-.02,abs(f.x))*smoothstep(-.02,.05,u); if(in1>0.&&ty!=5){ float s=texture(tWear,vec2(uv.x*.83,uv.y*.045+seed)).r*.6+texture(tWear,vec2(uv.x*2.1+.3,uv.y*.09)).b*.4; float k=in1*exp(-u*1.25)*smoothstep(.38,.72,s+.12*smoothstep(ws.x-.22,ws.x,abs(f.x))); alb*=1.-.46*k; ro=mix(ro,.9,k*.5); } }
  em+=room*gl*E; alb=mix(alb,fc*(fm>0.?1.4:1.),fMask); me=mix(me,fm*.9,fMask); ro=mix(ro,.4,fMask); nx*=1.-fMask; nx+=(fMask-gl)*sign(f)*vec2(step(ws.x-.03,abs(f.x)),step(ws.y-.03,abs(f.y)))*.45;
  { float dy=1.-lit*.75; vec3 gc=mix(vec3(.15,.22,.28),vec3(.27,.37,.44),smoothstep(-1.,1.,yy+.35*sign(f.x)*smoothstep(.0,.5,abs(f.x)))); if(ty==4) gc*=.35; if(ty==0) gc*=.30; alb=mix(alb,mix(vec3(.012,.015,.018),gc,dy),gl); ro=mix(ro,.06,gl); me=mix(me,.58*dy,gl); } ao*=mix(1.,smoothstep(fr,fr+.35,sd)*.35+.65,1.-fMask);
  if(ty==0){ float bl=step(cs.y*.5-.16,abs(f.y+of.y)); float st=step(.93,ph(vec2(id.y,seed*3.)))*bl; em+=st*(h3>.5?l1:l3)*3.*tint; }
}
`;

// чем материал является под краской и временем: 1 камень и штукатурка, 2 дерево, 3 металл, 4 крашеный лист
const KIND = { deck: 2, wood: 2, planks: 2, parq: 2, oldboard: 2, plate: 3, brass: 3, copper: 3, rust: 3, grate: 3, tread: 3, corrug: 3, panel: 4, hullw: 4, hulld: 4, plain: 1, brick: 1, cobble: 1, concrete: 1, tiles: 1, marble: 1, paving: 1, plaster: 1, ashlar: 1, terra: 1, checker: 1, oldwall: 1, damask: 1, oldbrick: 1 };
const UNDER = { plaster: 'oldbrick', oldwall: 'oldbrick', damask: 'oldwall' }; // что видно в сколах
const WEAR = /* glsl */`
void wear(int ly,vec2 uvm,vec3 gN,float inn,float glow,inout vec3 alb,inout float ro,inout float me,inout vec2 nx,inout float ao,inout float wet,inout float pool){
  vec4 W=mix(uWearO,uWearI,inn); int k=KN[ly]; vec2 w1=uvm*.31+.13,w2=mat2(.8,.6,-.6,.8)*uvm*.087+.57; vec4 a=texture(tWear,w1),b=texture(tWear,w2); if(k==0||W.x<.01) return;
  float up=dot(gN,uUp),fl=smoothstep(.72,.95,up),wl=1.-smoothstep(.15,.55,abs(up)); float lum=dot(alb,vec3(.3,.5,.2));
  int un=UN[ly]; if(un>=0){ float ix=1./1024.; float m=b.b,m1=texture(tWear,w2+vec2(ix*3.,0.)).b-m,m2=texture(tWear,w2+vec2(0.,ix*3.)).b-m; float e=smoothstep(.42,.62,m+(a.r-.5)*.24-(.5-W.x)*.5)*smoothstep(.34,.62,W.x); vec3 q=vec3(uvm*LS[un],float(un)); vec4 ua=texture(tAlb,q),un4=texture(tNrm,q); alb=mix(alb,ua.rgb*ua.rgb*.85,e); nx=mix(nx,un4.rg*2.-1.,e)-vec2(m1,m2)*2.4*e*(1.-e)*4.; ao*=mix(1.,hao(un4.a)*.8,e)*(1.-.45*4.*e*(1.-e)); ro=mix(ro,.95,e); }
  float st=a.r*.45+b.r*.55,dk=smoothstep(.54,.80,st),lt=smoothstep(.46,.2,st); alb*=1.-W.x*dk*(.24+.12*fl); alb*=1.+W.x*lt*.22;
  float sc=max(a.g,b.g*.75)*W.x;
  if(k==1){ float cr=max(a.a*.9,b.a)*smoothstep(.35,.7,b.r+.18)*W.x; alb*=1.-.40*cr; ao*=1.-.5*cr; ro=mix(ro,ro*.62,W.x*fl*smoothstep(.45,.75,1.-b.r)); alb*=1.-.12*sc*fl; }
  else if(k==2){ alb=mix(alb,alb*1.55+.03*smoothstep(.004,.05,lum),sc*(.30+.45*fl)); ro=clamp(ro+.22*sc-W.x*fl*.42*smoothstep(.42,.72,1.-b.r)*ro,.05,1.); nx+=(a.g-.2)*vec2(.10,.04)*sc; }
  else if(k==3){ alb=mix(alb,vec3(.62,.60,.57)*(.6+lum)*mix(.28,1.,smoothstep(.02,.18,lum)),sc*.6); ro=mix(ro,.26,sc*.6); float rs=smoothstep(.60,.98,a.r*.6+b.r*.5)*W.x; vec4 rt=texture(tAlb,vec3(uvm*.5,${LAYERS.indexOf('rust')}.)); alb=mix(alb,rt.rgb*rt.rgb*.62,rs*.85); me*=1.-rs*.85; ro=mix(ro,.92,rs); }
  else { float ch=smoothstep(.28,.62,a.g*b.r*1.5+b.b*.55-(1.-W.x)*.25-(1.-a.r)*.10); vec4 rt=texture(tAlb,vec3(uvm*.5,${LAYERS.indexOf('rust')}.)); alb=mix(alb,mix(rt.rgb*rt.rgb*.6,vec3(.20,.195,.19),smoothstep(.5,.75,a.r)),ch*.85); ro=mix(ro,.7,ch); me=mix(me,.5,ch*.5); alb*=1.-.25*W.x*wl*smoothstep(.5,.85,texture(tWear,vec2(uvm.x*.37,uvm.y*.035)).r); }
  if(k==1) alb*=1.-.30*W.x*wl*smoothstep(.52,.9,texture(tWear,vec2(uvm.x*.29+.3,uvm.y*.03)).r); // подтёки
  float h=dot(vWP,uUp)-uFlr; if(inn>.5){ float low=exp(-max(h,0.)*3.2)*step(-.4,h); alb*=1.-.55*W.x*wl*low*(.4+.8*a.r); alb*=1.-.22*W.x*wl*smoothstep(1.9,3.6,h)*(.3+a.r); }
  alb=mix(alb,vec3(.42,.38,.33)*(.55+.45*lum),W.z*smoothstep(.45,.9,up)*smoothstep(.25,.7,st)*.42); ro=mix(ro,.95,W.z*fl*.3*lt); // пыль
  float pm=b.r*.62+a.r*.38-(1.-ao)*.10,T=1.-W.y; float dm=fl*smoothstep(T-.16,T-.01,pm)*step(.01,W.y); pool=fl*smoothstep(T,T+.035,pm)*step(.01,W.y); float por=k==3?.12:k==4?.25:.55; alb*=1.-por*dm; ro=mix(ro,max(ro*.42,.24),dm); wet=dm; ro=mix(ro,.05,pool); me*=1.-pool*.6; nx*=1.-max(pool,dm*.72); ao=mix(ao,1.,pool);
}
`;
// следы по месту: протоптанное светлее и глаже, в швах у стен — мох, песок или снег, цоколь забрызган
const PLACE = /* glsl */`if(cyK>.01&&sky>.4&&vMat.z<.5){ float up=dot(gN0,uUp),tr=cyG.b,nw=cyG.a,m1=texture(tWear,vUvM*.23+.2).r,m2=texture(tWear,vUvM*.061+.4).b; vec3 gc=uCD.rgb*(.65+.8*m1);
  if(up>.85&&abs(cyY)<.7&&ly<180){ float jt=1.-smoothstep(.46,.98,mAo); float gk=smoothstep(.36,.80,(1.-tr)*(.30+.72*m2)+nw*.30+jt*.46-.20)*uCD.w*cyK; float mk=gk*(.10+.90*jt); diffuseColor.rgb=mix(diffuseColor.rgb,gc*1.5,mk); mAo=mix(mAo,.88,mk); roughnessFactor=mix(roughnessFactor,.95,gk*.8); float pt=smoothstep(.05,.75,tr)*cyK; diffuseColor.rgb*=mix(.84,1.12,pt); roughnessFactor*=mix(1.05,.70,pt); mAo=mix(mAo,1.,pt*.25); }
  else if(abs(up)<.45&&cyY<3.5){ float b=smoothstep(1.25,-.05,cyY+(m2-.55)*1.5)*(.4+.6*smoothstep(.35,.65,m1)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.45,gc,.45),b*.70*uCD.w*cyK); roughnessFactor=mix(roughnessFactor,.95,b*.6); } }`;
const VARS = `flat varying vec4 vMat; varying vec4 vTint; varying vec3 vGlow; varying vec2 vUvM; varying vec3 vWP;`;
export function patch(mat, o = {}) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, { tSign: { value: signTex } }, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 mat; attribute vec4 glow; attribute vec4 tint; attribute vec2 muv; attribute float lvl; ${o.sway ? 'uniform float uTime;' : ''} ${VARS} ${o.vpars || ''}`)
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
 vWP=(modelMatrix*wp4).xyz; }`)
      .replace('#include <logdepthbuf_vertex>', `#include <logdepthbuf_vertex>
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
 vFragDepth*=1.-lvl*1.5e-4;
#else
 gl_Position.z*=1.+lvl*1.5e-4;
#endif`); // совпавшие поверхности: верхний слой чуть ближе к камере
    let f = sh.fragmentShader;
    f = f.replace('#include <common>', `#include <common>\n${o.dyn || o.sway ? '' : POMG}\n${VARS}\nconst float LS[${sizeArr.length}]=float[](${sizeArr.join(',')}); const int NT[${LAYERS.length}]=int[](${LAYERS.map(k => ['cobble', 'asphalt', 'concrete', 'plaster', 'rock', 'soil', 'paving', 'ashlar', 'cracked', 'moss', 'snow', 'forest', 'grass', 'sand', 'marble', 'terra', 'oldwall', 'oldbrick', 'oldboard', 'parq'].includes(k) ? 1 : 0).join(',')});\nconst float PD[${LAYERS.length}]=float[](${LAYERS.map(k => (PDEP[k] || 0).toFixed(4)).join(',')}); const int KN[${LAYERS.length}]=int[](${LAYERS.map(k => KIND[k] || 0).join(',')}); const int UN[${LAYERS.length}]=int[](${LAYERS.map(k => UNDER[k] ? LAYERS.indexOf(UNDER[k]) : -1).join(',')});\n${FRAG_LIB}\n#define CITY_IN\n${GLSL_CITY}\n${FACADE}\n${o.dyn || o.sway ? '' : WEAR}\n${o.fpars || ''}`);
    f = f.replace('#include <color_fragment>', /* glsl */`
      float sky=vTint.a ${o.dyn ? '*uSky' : ''}; vec3 mEm=vec3(0.); float mRo=.7,mMe=vMat.y/255.,mAo=1.; vec2 mN=vec2(0.); int id=int(vMat.x+.5),ly=id>=80?id+100:id==78?${LAYERS.indexOf('alien')}:id==79?${LAYERS.indexOf('ads')}:id>=70?id-70+${LAYERS.indexOf('terra')}:id<50?id:id+100; vec2 mUv=vUvM; float roMul=${o.sway ? '1.' : 'vMat.w/128.'};
      vec3 tnt=vTint.rgb*vTint.rgb; float eK=vMat.z/255.; eK=eK*eK*26.*mix(1.,uLitK.z,smoothstep(.5,.85,vTint.a));
      vec2 pU=vUvM,pgx=dFdx(vUvM),pgy=dFdy(vUvM);
#ifdef POM_N
      float pFar=1.-smoothstep(float(POM_R)*.55,float(POM_R),length(vViewPosition)); vec3 pV=vec3(0.,0.,1.),pS=vec3(0.); { vec3 e1=dFdx(vViewPosition),e2=dFdy(vViewPosition),ng=cross(e1,e2); float nl=dot(ng,ng); if(nl<1e-20) pFar=0.; else { ng*=inversesqrt(nl); vec3 vv=normalize(vViewPosition); if(dot(ng,vv)<0.) ng=-ng; vec3 T,B; tangents(ng,-vViewPosition,vUvM,T,B); pV=vec3(dot(vv,T),dot(vv,B),dot(vv,ng));
#if NUM_DIR_LIGHTS > 0
        vec3 sd=directionalLights[0].direction; pS=vec3(dot(sd,T),dot(sd,B),dot(sd,ng));
#endif
      } }
#endif
      if(ly<${LAYERS.length}){ mUv*=LS[ly]; vec2 gx=pgx*LS[ly],gy=pgy*LS[ly]; float k2=smoothstep(.36,.62,texture(tAlb,vec3(vUvM*.031+.53,${LAYERS.indexOf('macro')}.)).r); if(NT[ly]<1) k2=0.;
#ifdef POM_N
        if(pFar>0.&&PD[ly]>0.){ float kk=abs(k2*2.-1.); bool al=k2>.5; vec2 u0=al?mUv*.83+vec2(.31,.67):mUv; float sc=al?.83:1.; pU+=pom(u0,float(ly),gx*sc,gy*sc,pV,pS,PD[ly]*pFar*kk,LS[ly]*sc)/(LS[ly]*sc); mUv=pU*LS[ly]; }
#endif
        vec4 a=textureGrad(tAlb,vec3(mUv,float(ly)),gx,gy),n=textureGrad(tNrm,vec3(mUv,float(ly)),gx,gy); if(ly!=${LAYERS.indexOf('ads')}) a.rgb=calm(a.rgb,vec3(mUv,float(ly))); vec4 ma=texture(tAlb,vec3(mUv*.13+.37,${LAYERS.indexOf('macro')}.)); { if(k2>.001){ vec2 q2=mUv*.83+vec2(.31,.67); vec4 a2=textureGrad(tAlb,vec3(q2,float(ly)),gx*.83,gy*.83),n2=textureGrad(tNrm,vec3(q2,float(ly)),gx*.83,gy*.83); float w2=smoothstep(.35,.65,k2+(a2.g-a.g)*.6); a=mix(a,a2,w2); n=mix(n,n2,w2); } } a.rgb*=a.rgb;
        diffuseColor.rgb=a.rgb*tnt*(.78+.62*ma.r*ma.r*1.6); mMe*=a.a; mRo=clamp(n.b*roMul*(.82+.4*ma.g),.04,1.); mAo=hao(n.a); mN=n.rg*2.-1.; }
      else if(ly>=180){ vec4 s=texture(tSheet,vec3(vUvM,float(ly-180))); ${o.cut ? 'if(s.a<.42) discard;' : ''} diffuseColor.rgb=s.rgb*s.rgb*tnt; mRo=clamp(.82*roMul,.04,1.); mAo=1.; mMe=0.; if(vMat.z>0.) mEm+=diffuseColor.rgb*eK*1.4; }
      else if(ly>=160){ vec4 a=texture(tAlb,vec3(vUvM*.45,${LAYERS.indexOf('plain')}.)); int wl=ly==160?${LAYERS.indexOf('panel')}:ly==161?(vMat.w<44.?${LAYERS.indexOf('brick')}:${LAYERS.indexOf('plaster')}):ly==163||ly==164?${LAYERS.indexOf('concrete')}:ly==166?${LAYERS.indexOf('bark')}:ly==167?${LAYERS.indexOf('wood')}:ly==168?${LAYERS.indexOf('plaster')}:ly==169?${LAYERS.indexOf('plain')}:${LAYERS.indexOf('plain')};
        float wk=ly==161&&vMat.w<44.?1.8:1.; float lk=LS[wl]*wk;
#ifdef POM_N
        if(pFar>0.&&PD[wl]>0.) pU+=pom(vUvM*lk,float(wl),pgx*lk,pgy*lk,pV,pS,PD[wl]*pFar,lk)/lk;
#endif
        a=textureGrad(tAlb,vec3(pU*lk,float(wl)),pgx*lk,pgy*lk); a.rgb=calm(a.rgb,vec3(pU*lk,float(wl))); vec4 n=textureGrad(tNrm,vec3(pU*lk,float(wl)),pgx*lk,pgy*lk); { vec4 mb=texture(tAlb,vec3(vUvM*.021+.17,${LAYERS.indexOf('macro')}.)); a.rgb*=.86+.34*mb.r; } diffuseColor.rgb=a.rgb*a.rgb*tnt; mMe=a.a*(ly==160?.6:0.); mRo=n.b; mAo=hao(n.a); mN=n.rg*2.-1.; }
      else if(ly==150){ vec4 s=texture2D(tSign,vUvM); float fl=vMat.w>200.?step(.12,fract(sin(floor(uTime*9.)*12.9+vMat.w)*437.5)):1.; diffuseColor.rgb=vec3(.02); mEm=s.r*tnt*eK*fl; mRo=.35; }
      else if(ly==152){ vec2 p=vUvM; float k=vMat.w; float ln=floor(p.y*18.); float b=step(fract(p.x*2.+ph(vec2(ln,k))*3.),.3+.6*ph(vec2(ln+floor(uTime*1.5+k),k)))*step(.3,fract(p.y*18.)); float wv=smoothstep(.05,.0,abs(p.y-.5-.22*sin(p.x*14.+uTime*3.+k)*sin(p.x*3.+uTime))); float s=k>128.?wv:b*.7; s+=.08; s*=.8+.2*sin(p.y*240.); mEm=s*tnt*eK; diffuseColor.rgb=vec3(.01); mRo=.12; }
      else { diffuseColor.rgb=tnt; mRo=clamp(.6*roMul,.04,1.); }
      if(vMat.z>0.&&ly<${LAYERS.length}){ mEm+=tnt*eK*(${o.dyn ? '1.' : '.75+.5*diffuseColor.g/max(tnt.g,.05)'}); }
      ${o.color || ''}`);
    f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=mMe;');
    f = f.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      if(!(dot(normal,normal)>.25)) normal=normalize(vViewPosition);`); // битая нормаль смотрит на камеру, а не чернеет
    f = f.replace('#include <normal_fragment_maps>', /* glsl */`
      if(ly>=160&&ly<170){ vec3 T,B; tangents(normal,-vViewPosition,vUvM,T,B); vec3 v=normalize(-vViewPosition); vec2 fw=fwidth(vUvM); facade(ly-160,vUvM,vec3(dot(v,T),dot(v,B),dot(v,normal)),vMat.w,tnt,diffuseColor.rgb,roughnessFactor,metalnessFactor,mEm,mN,mAo,fw); }
      { vec3 gN0=normalize((vec4(normal,0.)*viewMatrix).xyz); cityAt(vWP,gN0); ${o.dyn || o.sway ? '' : PLACE} cyL.rgb=max(cyL.rgb-vGlow,0.); }
      float ssrK=0.; ${o.dyn || o.sway ? '' : `float wDm=0.,wPl=0.; if(ly<${LAYERS.length}&&vMat.z<.5) wear(ly,pU,normalize((vec4(normal,0.)*viewMatrix).xyz),1.-smoothstep(.3,.62,vTint.a),0.,diffuseColor.rgb,roughnessFactor,metalnessFactor,mN,mAo,wDm,wPl);`}
      if(ly<${LAYERS.length}||ly>=160&&ly<170) normal=perturb(normal,-vViewPosition,vUvM,mN,NT[min(ly,${LAYERS.length-1})]>0?.72:.85);
      ${o.dyn || o.sway ? '' : `if(wPl>.01){ vec3 nv=normalize((viewMatrix*vec4(uUp,0.)).xyz); vec4 rn=texture(tNrm,vec3(vUvM*.35+uTime*vec2(.006,.004),0.)); normal=normalize(mix(normal,nv+vec3((rn.rg*2.-1.)*.05,0.),wPl*.94)); } ssrK=max(wPl,wDm*.22);`} vec3 wN=normalize((vec4(normal,0.)*viewMatrix).xyz);
      if(uWet>.01&&sky>.45){ float up=dot(wN,uUp); float pu=texture(tAlb,vec3(vUvM*.045,${LAYERS.indexOf('macro')}.)).r; float w=uWet*smoothstep(.2,.8,up); float puddle=w*smoothstep(.50,.62,pu*pu*1.3+.12*mAo); diffuseColor.rgb*=mix(1.,.45,uWet*.8*max(up,.25)*(1.-metalnessFactor)); roughnessFactor=mix(roughnessFactor,roughnessFactor*.45,uWet*.8); roughnessFactor=mix(roughnessFactor,.03,puddle);
        vec3 nv=normalize((viewMatrix*vec4(uUp,0.)).xyz); vec2 rp=vUvM*2.5; vec2 ri=vec2(0.); for(int k=0;k<2;k++){ vec2 c=floor(rp)+float(k)*.5,fp=fract(rp)-.5; float hh=ph(c+float(k)*7.); float tt=fract(uTime*1.4+hh); vec2 dd=fp-(vec2(ph(c+1.),ph(c+2.))-.5)*.5; float l=length(dd); ri+=dd/max(l,.01)*sin((l-tt*.5)*60.)*smoothstep(.06,.0,abs(l-tt*.5))*(1.-tt); rp*=1.7; }
        normal=normalize(mix(normal,normalize(nv+vec3(ri*.12,0.)),puddle*.95)); ssrK=max(ssrK,max(puddle,w*.35)); }
      if(ly==${LAYERS.indexOf('marble')}||ly==${LAYERS.indexOf('checker')}) ssrK=max(ssrK,.6*(1.-smoothstep(.2,.5,roughnessFactor))); ${o.normal || ''}`);
    f = f.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=mEm;');
    f = f.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      { float dk=mix(1.,mix(.16,1.,smoothstep(.006,.05,dot(diffuseColor.rgb,vec3(.3333)))),(1.-metalnessFactor)*smoothstep(.5,.7,roughnessFactor)); material.specularColor*=dk; material.specularColorBlended*=dk; material.specularF90*=dk; }`); // смолёное дерево и чёрная ткань пористые: не седеют на солнце
    f = f.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { float gI=dot(vGlow,vec3(.333)); iblIrradiance*=sky*mAo; irradiance+=(vGlow+uAmb*${o.dyn ? '1.' : '(.35+.65*(1.-sky))'})*mAo*PI*.32;
        vec3 R=reflect(-geometryViewDir,normal); vec3 Rw=(vec4(R,0.)*viewMatrix).xyz; float rs=.5+.5*sin(Rw.x*5.3+vWP.x*.15+1.)*sin(Rw.y*4.1+.7)*sin(Rw.z*5.7+vWP.z*.15); float room=.25+2.6*pow(max(rs,0.),mix(7.,1.5,roughnessFactor));
        radiance=radiance*mix(.05,1.,sky)*mix(.5,1.,mAo)${o.spec ? '*' + o.spec : ''}+(vGlow+uAmb*(1.-sky))*room*.45;
        if(ssrK>.01){ vec4 s=ssr(vWP,normalize(Rw),ign(gl_FragCoord.xy)); radiance=mix(radiance,s.rgb,s.a*ssrK); } }`);
    f = f.replace('#include <opaque_fragment>', `${o.end || ''}
      if(!(outgoingLight.r+outgoingLight.g+outgoingLight.b<1e6)) outgoingLight=tnt*(uAmb+vec3(.12));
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
  // одежда поверх людей: в помещении добираем тот же заполняющий свет, что и у тела, иначе полы темнее рукавов
  mats.wear = patch(std(), { dyn: 1, key: 'w', fpars: 'uniform vec3 uSunC;', uniforms: { uSunC: U.uSunCol }, end: `{ float rim=pow(clamp(1.-dot(normal,geometryViewDir),0.,1.),3.); outgoingLight+=diffuseColor.rgb*(uAmb*.6+uSunC*.012*uSky+(1.-uSky)*(uAmb*4.2+vec3(.055)))+rim*(diffuseColor.rgb*.6+.06)*(uAmb*1.2+vec3(.10,.13,.18)*uSky*.6+vGlow); }` });
  mats.cut = patch(std({ side: THREE.DoubleSide }), { cut: 1, key: 'c', normal: 'if(ly==183) normal=normalize(mix(normal,normalize((viewMatrix*vec4(uUp,0.)).xyz),.85));' });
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
  // солнечная ткань: графитовые фотоячейки, медные жилы по швам, рифы, заплаты. На свету по жилам к рею идёт заряд
  mats.sail = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...U, uFill: { value: 0 }, uPower: { value: 0 }, uFurl: { value: 0 } },
    vertexShader: `in vec4 sinfo; in vec4 fur; uniform float uTime,uFill,uFurl; out vec2 vU; out vec3 vN,vW; out float vK,vWg; void main(){ vU=uv; vK=sinfo.w; vWg=step(.5,fur.w); vec3 p=position; float b=4.*uv.x*(1.-uv.x)*sin(3.1416*clamp(uv.y,0.,1.)); float fl=(sin(uv.x*7.+uTime*2.6+sinfo.w*3.)*sin(uv.y*5.-uTime*3.1)*.12*(.4+uFill)+sin(uTime*7.+uv.x*16.)*.03*uv.x)*(1.-.6*vWg); p+=sinfo.xyz*(b*(.25+uFill*1.25)*(1.-vWg)+fl*min(1.,b*2.)); if(fur.w<.5){ float a=uv.y*18.; vec3 q=fur.xyz+vec3(0.,-.32-.05*sin(uv.x*22.),0.)+vec3(0.,sin(a),cos(a))*(.20+.07*abs(sin(uv.x*14.)))*(.4+.6*uv.y); p=mix(p,q,smoothstep(0.,1.,uFurl)); } vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `precision highp float; precision highp sampler2DArray; in vec2 vU; in vec3 vN,vW; in float vK,vWg; out vec4 o; uniform sampler2DArray tAlb; uniform float uTime,uPower,uFill,uFurl; uniform vec3 uSunDir,uSunCol,uAmb;
      float ln(float x,float w){ float d=fwidth(x); x=abs(fract(x)-.5); d=d*1.1+1e-4; return smoothstep(.5-w-d,.5-w+d*.5,x)*clamp(1.6-d*3.2,0.,1.); }
      float bar(float x,float w){ float d=fwidth(x)*1.1+1e-5; return smoothstep(w+d,w-d*.5,abs(x)); }
      float h2(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
      void main(){ vec2 u=vU; vec3 n0=cross(dFdx(vW),dFdy(vW)); vec3 n=normalize(mix(normalize(vN+1e-5),normalize(n0+1e-9)*sign(dot(n0,vN)+1e-9),.35)),v=normalize(-vW); if(dot(n,v)<0.) n=-n; float wg=vWg;
        vec2 cells=mix(vec2(30.,15.),vec2(54.,11.),wg),g=u*cells; vec2 id=floor(g); float hh=h2(id+floor(vK*7.)); float cl=texture(tAlb,vec3(u*mix(vec2(6.,4.),vec2(9.,2.),wg),11.)).r,ma=texture(tAlb,vec3(u*vec2(.9,.6)+vK*.13,29.)).r;
        // ткань и сетка ячеек
        vec3 c=mix(vec3(.0110,.0130,.0225),vec3(.0185,.0205,.0315),smoothstep(.25,.85,ma)); c*=.88+.24*hh; c*=.72+.46*cl; float gr=max(ln(g.x,.028),ln(g.y,.028)); c=mix(c,vec3(.036,.038,.050),gr*.38);
        float cell=1.-gr, met=0., cu=0., hem=0.;
        if(wg<.5){ // полотнища: швы с медной жилой, два ряда рифов со штертами, подгиб
          float sx=(u.x*6.); float wob=.004*sin(u.y*23.+floor(sx)); float seam=bar(fract(sx+.5)-.5+wob*6.,.0105)*step(.04,u.x)*step(u.x,.96); float r1=bar(u.y-.66+.004*sin(u.x*31.),.0055),r2=bar(u.y-.34+.004*sin(u.x*27.+2.),.0075); cu=seam; float ti=(bar(fract(u.x*17.+.2)-.5,.060)*step(u.y,.66)*step(.605-.02*h2(vec2(floor(u.x*17.+.2),vK)),u.y)+bar(fract(u.x*17.+.6)-.5,.055)*step(u.y,.34)*step(.295,u.y)); c=mix(c,vec3(.050,.038,.028)*(.6+.7*cl),clamp(max(max(r1,r2),ti),0.,1.)*.85); cell*=1.-max(max(seam,r1),max(r2,ti)); hem=1.-smoothstep(.016,.024,min(min(u.x,1.-u.x)*1.4,min(u.y,1.-u.y))); c=mix(c,vec3(.020,.019,.020)*(.7+.6*cl),hem); cell*=1.-hem;
          // заплаты: серая парусина, стежки по кромке
          for(int k=0;k<2;k++){ float s=floor(vK*2.)*3.7+float(k)*17.3; if(h2(vec2(s,9.))<.30+.35*float(k)) continue; vec2 pc=vec2(.16+.68*h2(vec2(s,1.)),.16+.62*h2(vec2(s,2.))),hs=vec2(.055+.040*h2(vec2(s,3.)),.060+.045*h2(vec2(s,4.))); float an=(h2(vec2(s,5.))-.5)*.5; vec2 q=mat2(cos(an),-sin(an),sin(an),cos(an))*(u-pc); vec2 dq=abs(q)-hs; float dd=max(dq.x,dq.y*.62); float aa=fwidth(dd)+1e-5; float inn=smoothstep(aa,-aa,dd+.002*sin(q.x*140.)+.002*sin(q.y*170.)); c=mix(c,mix(vec3(.070,.069,.068),vec3(.088,.086,.083),ma)*(.80+.3*cl),inn); cell*=1.-inn; cu*=1.-inn; float st=smoothstep(.007+aa,.007-aa,abs(dd))*step(.45,fract((dq.x>dq.y*.62?q.y:q.x)*62.)); c=mix(c,vec3(.016,.014,.013),st*.9); }
        } else { // крыло: жилы вдоль рёбер и по кромке-руке
          float rb=bar(fract(u.x*9.+.5)-.5,.020); cu=max(rb,bar(u.y-.05,.014)); cu=max(cu,bar(u.y-.52+.02*sin(u.x*40.),.008)*.8); hem=1.-smoothstep(.020,.034,1.-u.y); c=mix(c,vec3(.020,.019,.020),hem); cell*=(1.-cu)*(1.-hem); }
        c=mix(c,vec3(.120,.060,.033)*(.62+.55*cl),cu*.85);
        // свет: матовая ткань, стеклянный отблеск ячеек, просвет против солнца
        float nl=dot(n,uSunDir),fr=max(nl,0.),bk=max(-nl,0.); float nv=clamp(dot(n,v),0.,1.),fz=pow(1.-nv,4.); vec3 hf=normalize(v+uSunDir); float nh=max(dot(n,hf),0.),sp=pow(nh,34.)*.55+pow(nh,150.)*1.3; vec3 sun=uSunCol;
        vec3 L=c*sun*(fr*.62+bk*.14*vec3(1.1,.92,.78))+c*(uAmb*1.7+vec3(.045,.050,.070)); L+=sun*sp*mix(vec3(.012,.011,.010),vec3(.022,.024,.052)*(.55+.9*hh),cell)*step(0.,nl); L+=(uAmb+.03*sun)*fz*vec3(.12,.13,.20)*(.5+.5*cell); L+=sun*vec3(.11,.055,.028)*cu*pow(nh,18.)*.5;
        // заряд бежит по меди: ярче на освещённых полотнах, от нижней шкаторины к рею и от законцовки к борту
        float lit=smoothstep(.02,.45,max(fr,bk*.7)); float way=wg>.5?u.x*7.+vK:-u.y*5.+vK*1.7+floor(u.x*6.+.5)*.37; float pu=.35+.65*pow(.5+.5*sin(way*2.6+uTime*2.4),3.); float ch=uPower*lit; L+=vec3(1.,.46,.13)*cu*ch*pu*.52+vec3(1.,.50,.18)*gr*ch*.012*pu;
        o=vec4(L*(1.-.25*uFurl*(1.-wg)),1.); if(!(o.r+o.g+o.b<1e5)) o=vec4(0.,0.,0.,1.); }`
  });
  return mats;
}
export const lib = { V3 };
