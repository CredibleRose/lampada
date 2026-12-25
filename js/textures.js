// textures.js — библиотека PBR-материалов: 32 слоя запекаются шейдерами на GPU один раз при старте
import { THREE, Q, U, fsMat, fsPass, warm, mix } from './core.js';

const COMMON = /* glsl */`
uniform float uPass, uRes, uStr;
uint hu(ivec2 p,int s){ uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(s)*1440662683u; h=(h^(h>>13))*1274126177u; return h^(h>>16); }
float h21(ivec2 p,int s){ return float(hu(p,s)&0xffffu)/65535.; }
ivec2 wr(ivec2 a,ivec2 m){ return ivec2(((a.x%m.x)+m.x)%m.x,((a.y%m.y)+m.y)%m.y); }
float vn(vec2 p,ivec2 m,int s){ vec2 fl=floor(p),f=p-fl; ivec2 i=ivec2(fl); f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h21(wr(i,m),s),h21(wr(i+ivec2(1,0),m),s),f.x),mix(h21(wr(i+ivec2(0,1),m),s),h21(wr(i+ivec2(1,1),m),s),f.x),f.y); }
float pf(vec2 p,ivec2 m,int oct,int s){ float a=.5,r=0.,n=0.; for(int i=0;i<8;i++){ if(i>=oct)break; r+=a*vn(p*vec2(m),m,s+i*7); n+=a; m*=2; a*=.55; } return r/n; }
float pf1(vec2 p,int m,int oct,int s){ return pf(p,ivec2(m),oct,s); }
vec4 pv(vec2 p,ivec2 m,int s){ p*=vec2(m); ivec2 b=ivec2(floor(p)); float d1=9.,d2=9.,id=0.; vec2 c=vec2(0); for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ ivec2 q=b+ivec2(i,j),w=wr(q,m); vec2 o=vec2(q)+vec2(h21(w,s),h21(w,s+1))*.8+.1-p; float d=dot(o,o); if(d<d1){d2=d1;d1=d;id=h21(w,s+2);c=o;}else if(d<d2)d2=d; } return vec4(sqrt(d1),sqrt(d2)-sqrt(d1),id,c.x); }
float sst(float a,float b,float x){ return smoothstep(a,b,x); }
float edge(float x,float w){ x=fract(x); return smoothstep(0.,w,x)*smoothstep(0.,w,1.-x); }
float disk(vec2 p,float r,float s){ return 1.-smoothstep(r-s,r+s,length(p)); }
float ln(float x,float w){ x=abs(fract(x)-.5); return smoothstep(.5-w,.5,x); }
`;
// name: [масштаб м/повтор, сила нормали, GLSL-код H и M]
const L = {};
const def = (name, size, str, h, m) => L[name] = { size, str, H: `float H(vec2 p){ ${h} }`, M: `vec3 M(vec2 p,float h,out float r,out float mt,out float ao){ mt=1.; ao=1.; r=.8; vec3 c=vec3(.8); ${m} return c; }` };

def('plain', 2, 1.2, `return .5+.18*(pf1(p,8,5,1)-.5)+.06*(pf1(p,64,3,5)-.5);`, `float n=pf1(p,5,5,9); c=vec3(.80+.18*n); c*=mix(.86,1.,sst(.25,.5,pf1(p,14,4,3))); r=.72+.2*n;`);
def('deck', 1.6, 2.6, `float x=p.x*8.; int i=int(floor(x)); float jo=h21(ivec2(i,3),1); float y=p.y+jo; float e=edge(x,.07)*edge(y,.012); float g=pf(vec2(p.x+float(i)*.137,p.y+jo),ivec2(80,5),4,i)*.5+pf(p,ivec2(160,16),2,4)*.2; vec2 q=vec2(fract(x)-.5,fract(y)); float nail=disk(vec2(abs(q.x)-.28,(q.y-.03)*12.),.06,.02)+disk(vec2(abs(q.x)-.28,(q.y-.97)*12.),.06,.02); return e*(.62+.28*g+h21(ivec2(i,9),2)*.08)-nail*.12;`,
 `float x=p.x*8.; int i=int(floor(x)); float jo=h21(ivec2(i,3),1); float g=pf(vec2(p.x+float(i)*.137,p.y+jo),ivec2(80,5),4,i); float t=h21(ivec2(i,int(floor(p.y+jo))+7),5); c=mix(vec3(.26,.135,.055),vec3(.62,.38,.19),sst(.2,.85,g)); c*=.72+.5*t; c=mix(c,c*vec3(.7,.75,.8),pf1(p,4,4,31)*.5); c*=mix(.25,1.,sst(.1,.55,h)); r=.48+.3*(1.-g)+.1*pf1(p,20,3,2); ao=sst(.0,.5,h);`);
def('wood', 1.2, 1.3, `float w=pf(p,ivec2(4,1),3,2)*1.4; float g=pf(p+vec2(w*.04,0.),ivec2(64,3),5,1); float k=pf(p,ivec2(200,20),2,4); return .5+.35*(g-.5)+.12*(k-.5);`,
 `float w=pf(p,ivec2(4,1),3,2); float ri=.5+.5*sin((p.x*6.2831*9.)+w*14.); float g=pf(p,ivec2(64,3),5,1); c=mix(vec3(.19,.115,.066),vec3(.50,.325,.19),g*.7+ri*.3); r=.34+.22*g; ao=.8+.2*h;`);
def('brass', 1, .9, `return .5+.10*(pf1(p,6,3,1)-.5)+.05*(pf(p,ivec2(4,180),3,5)-.5)-.10*sst(.62,.7,pf1(p,30,4,8))*.4;`,
 `float d=sst(.52,.78,pf1(p,7,5,3)); float s=pf(p,ivec2(5,160),3,5); c=mix(vec3(.93,.66,.29),vec3(.62,.39,.15),d*.8); c=mix(c,vec3(.16,.33,.27),sst(.66,.8,pf1(p,12,5,17))*.55); r=.20+.26*d+.12*s; mt=1.-sst(.68,.82,pf1(p,12,5,17))*.6;`);
def('plate', 2, 2.4, `vec2 q=p*2.; float e=edge(q.x,.014)*edge(q.y,.014); vec2 f=fract(q); vec2 a=abs(f-.5); float rv=0.; vec2 g=fract(q*8.)-.5; float bd=max(a.x,a.y); if(bd>.44&&bd<.5) rv=disk(g,.17,.05); return .45+.12*e+.35*rv*e+.05*(pf1(p,8,4,2)-.5)-.03*sst(.6,.7,pf1(p,40,3,6));`,
 `float n=pf1(p,6,5,3); c=mix(vec3(.60),vec3(.86),n); c*=mix(.35,1.,edge(p.x*2.,.02)*edge(p.y*2.,.02)); float ru=sst(.62,.78,pf1(p+vec2(0.,h*.05),9,5,12)); c=mix(c,vec3(.36,.16,.07),ru*.55); r=.36+.24*n+.25*ru; mt=1.-ru*.7;`);
def('rust', 2, 2.2, `return .4+.4*pf1(p,7,6,1)+.12*pf1(p,60,3,3)-.25*sst(.6,.75,pf1(p,12,4,9));`,
 `float a=pf1(p,6,6,1),b=pf1(p,24,4,5); c=mix(vec3(.17,.065,.03),vec3(.52,.23,.09),a); c=mix(c,vec3(.70,.38,.16),sst(.55,.8,b)*.6); float mt0=sst(.60,.7,pf1(p,5,6,23)); c=mix(c,vec3(.36,.34,.33),mt0); mt=mix(.15,1.,mt0); r=.88-.35*mt0;`);
def('brick', 1.6, 3, `vec2 q=p*vec2(6.,16.); q.x+=.5*mod(floor(q.y),2.); float e=edge(q.x,.05)*edge(q.y,.12); ivec2 id=ivec2(floor(q)); return e*(.6+.2*h21(ivec2(id.x%6,id.y),1)+.2*pf1(p,40,4,3))+(1.-e)*.16*pf1(p,60,3,5);`,
 `vec2 q=p*vec2(6.,16.); q.x+=.5*mod(floor(q.y),2.); float e=edge(q.x,.05)*edge(q.y,.12); ivec2 id=ivec2(int(floor(q.x))%6,int(floor(q.y))); float t=h21(id,4); c=mix(vec3(.36,.13,.085),vec3(.60,.27,.165),t); c=mix(c,vec3(.20,.12,.11),sst(.8,.95,h21(id,8))); c*=.75+.5*pf1(p,24,4,6); c=mix(vec3(.42,.39,.35)*(.7+.5*pf1(p,30,3,7)),c,e); c*=mix(.6,1.,sst(.2,.5,pf1(p,3,5,15))); r=.86; ao=mix(.55,1.,e);`);
def('cobble', 1.75, 4, `vec4 v=pv(p,ivec2(12),3); float d=sst(.02,.22,v.y); return d*(.55+.3*(1.-v.x)+.15*v.z)+.08*pf1(p,60,3,1);`,
 `vec4 v=pv(p,ivec2(12),3); float d=sst(.02,.16,v.y); c=mix(vec3(.25,.235,.225),vec3(.52,.49,.45),v.z); c*=.75+.4*pf1(p,40,4,5); c=mix(vec3(.10,.09,.075),c,d); r=mix(.95,.62,d); ao=mix(.4,1.,d);`);
def('concrete', 3, 1.8, `float s=edge(p.x*2.,.006)*edge(p.y*2.,.006); vec2 q=fract(p*4.)-.5; float hole=disk(q,.035,.01); float cr=sst(.012,.0,abs(pf1(p,5,6,7)-.5))*sst(.5,.62,pf1(p,3,3,14)); return .5+.1*s+.12*(pf1(p,10,6,1)-.5)-.3*hole-.25*cr-.12*sst(.66,.74,pf1(p,50,3,21));`,
 `float n=pf1(p,4,6,2); c=mix(vec3(.38),vec3(.62),n); c*=mix(vec3(1.),vec3(.86,.80,.70),pf(p,ivec2(18,2),5,9)*.8); c*=mix(.72,1.,sst(.3,.6,pf(p,ivec2(26,1),4,19))); r=.88; ao=.7+.3*sst(.2,.5,h);`);
def('panel', 2, 2.8, `vec2 q=p*2.; ivec2 id=ivec2(floor(q)); float t=h21(id,2); vec2 f=fract(q); float e=edge(q.x,.02)*edge(q.y,.02); float b=.5+.12*e; if(t<.35){ b+=.16*sst(.0,.03,min(min(f.x-.14,.86-f.x),min(f.y-.2,.8-f.y))); } else if(t<.6){ float g=fract(f.y*9.); float in1=step(.15,f.x)*step(f.x,.85)*step(.15,f.y)*step(f.y,.85); b-=in1*.22*sst(.3,.45,g)*sst(1.,.85,g); } else if(t<.8){ b+=.12*step(.5,fract(f.x*1.+.25))*sst(.0,.02,abs(f.x-.5)-.2); b-=.2*disk(f-vec2(.5,.78),.07,.02); } vec2 a=abs(f-.5); b+=.2*disk(a-.44,.022,.01)*e; return b+.03*(pf1(p,20,4,4)-.5);`,
 `vec2 q=p*2.; ivec2 id=ivec2(floor(q)); float t=h21(id,5); float n=pf1(p,6,5,3); c=vec3(.42+.18*t)*(.8+.35*n); c*=mix(.3,1.,edge(q.x,.025)*edge(q.y,.025)); float w=sst(.6,.75,pf1(p,16,5,8)); c=mix(c,vec3(.62,.60,.58),w*.35); c*=mix(.55,1.,sst(.25,.55,pf(p,ivec2(16,3),5,33))); r=.42+.3*n-.12*w; mt=.7+.3*w; ao=.6+.4*sst(.3,.6,h);`);
def('tiles', 1.6, 3.2, `vec2 q=p*vec2(8.,10.); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); float y=f.y; float sh=1.-y; float r2=sst(.5,.44,length(vec2(f.x-.5,max(.0,.42-y)*1.05))); ivec2 id=ivec2(int(floor(q.x))%8,int(floor(q.y))); return (.25+.5*sh)*mix(.5,1.,r2)+.12*h21(id,1)+.05*pf1(p,60,3,2);`,
 `vec2 q=p*vec2(8.,10.); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); ivec2 id=ivec2(int(floor(q.x))%8,int(floor(q.y))); float t=h21(id,3); c=vec3(.62+.3*t)*(.75+.4*pf1(p,20,4,9)); c*=mix(.35,1.,sst(.0,.25,f.y))*mix(.5,1.,edge(q.x,.06)); r=.62+.2*t; mt=1.; ao=mix(.4,1.,sst(.0,.3,f.y));`);
def('cloth', .5, 1.6, `vec2 q=p*64.; float a=sin(q.x*3.14159)*sin(q.y*3.14159); float w=step(.0,a)*abs(sin(q.x*3.14159))+step(a,.0)*abs(sin(q.y*3.14159)); return .4+.4*w+.2*pf1(p,6,4,2);`,
 `float n=pf1(p,5,5,1); c=vec3(.72+.26*n)*(.8+.25*h); r=.92; ao=.7+.3*h;`);
def('leather', .6, 2, `vec4 v=pv(p,ivec2(34),1); return .4+.35*sst(.0,.35,v.y)+.25*pf1(p,7,5,3)-.2*sst(.02,.0,abs(pf1(p,6,5,9)-.5));`,
 `float n=pf1(p,6,5,5); c=mix(vec3(.55),vec3(.95),n); c*=.7+.3*h; c=mix(c,vec3(1.05,.95,.82),sst(.6,.8,pf1(p,14,4,15))*.4); r=.46+.25*n; ao=.75+.25*h;`);
def('rock', 6, 4.2, `float a=pf1(p,4,7,1); vec4 v=pv(p+.05*vec2(pf1(p,6,4,5),pf1(p,6,4,6)),ivec2(7),3); float r=1.-abs(pf1(p,9,6,8)*2.-1.); return .35*a+.3*sst(.0,.3,v.y)+.2*v.z+.25*r*r;`,
 `float n=pf1(p,3,7,4); c=mix(vec3(.50),vec3(.86),n); c*=mix(vec3(.80,.76,.72),vec3(1.),sst(.3,.7,h)); c*=.8+.3*pf1(p,60,3,7); r=.86-.1*n; ao=.35+.65*sst(.15,.65,h);`);
def('sand', 4, 1.8, `float w=pf1(p,3,4,1)*1.2; float r=.5+.5*sin((p.y*22.+w*2.2+p.x*3.)*6.28318); return .5+.18*(r*r-.5)+.2*(pf1(p,5,5,3)-.5)+.08*(pf1(p,128,2,5)-.5);`,
 `float n=pf1(p,4,6,2); c=vec3(.84+.14*n)*(.88+.18*h); c*=.93+.1*pf1(p,150,2,9); r=.93; ao=.8+.2*h;`);
def('soil', 4, 3, `vec4 v=pv(p,ivec2(26),2); return .35*pf1(p,6,7,1)+.35*(1.-v.x)*sst(.4,.8,v.z)+.25*pf1(p,40,5,4);`,
 `float n=pf1(p,5,6,6); vec4 v=pv(p,ivec2(26),2); c=mix(vec3(.52),vec3(.92),n); c=mix(c,vec3(.74,.72,.70),sst(.55,.8,v.z)*sst(.45,.3,v.x)*.6); c*=.7+.45*pf1(p,64,3,8); r=.95; ao=.5+.5*sst(.1,.6,h);`);
def('snow', 5, 1.2, `return .5+.35*(pf1(p,3,5,1)-.5)+.12*(pf1(p,30,4,3)-.5)+.05*(pf1(p,200,2,3)-.5);`,
 `float n=pf1(p,4,5,2); c=mix(vec3(.80,.86,.95),vec3(1.),n*.6+h*.4); r=.62-.3*step(.985,h21(ivec2(p*uRes),4)); ao=.85+.15*h; mt=.0;`);
def('lava', 6, 4, `vec4 v=pv(p+.06*vec2(pf1(p,5,5,5),pf1(p,5,5,6)),ivec2(6),3); float c0=sst(.0,.12,v.y); return c0*(.55+.2*v.z)+.25*pf1(p,14,6,1)*c0;`,
 `vec4 v=pv(p+.06*vec2(pf1(p,5,5,5),pf1(p,5,5,6)),ivec2(6),3); c=mix(vec3(.30),vec3(.62),pf1(p,9,6,2)); r=.55+.35*pf1(p,20,4,3); ao=sst(.0,.15,v.y)*.7+.3;`);
def('asphalt', 3, 2, `return .45+.3*pf1(p,130,3,1)+.14*(pf1(p,4,5,2)-.5)-.35*sst(.012,.0,abs(pf1(p,4,6,7)-.5))*sst(.45,.6,pf1(p,3,3,14));`,
 `float n=pf1(p,4,6,2); c=vec3(.30+.22*n)*(.7+.5*pf1(p,130,2,5)); c*=mix(.45,1.,sst(.3,.62,pf1(p,3,6,11))); r=.78+.15*n; ao=.8+.2*h;`);
def('flesh', 1.6, 4, `float w=pf1(p,4,5,1); vec4 v=pv(p+.08*w,ivec2(8),3); float vn2=sst(.05,.0,abs(pf1(p,6,5,8)-.5)); return .3*w+.4*(1.-v.x)*(.5+.5*v.z)+.28*vn2+.1*pf1(p,50,3,5);`,
 `float n=pf1(p,5,6,2); float ve=sst(.06,.0,abs(pf1(p,6,5,8)-.5)); c=mix(vec3(.20,.045,.04),vec3(.52,.21,.15),n); c=mix(c,vec3(.12,.02,.05),ve*.8); c=mix(c,vec3(.60,.50,.32),sst(.62,.8,pf1(p,9,5,19))*.6); r=.22+.35*n; ao=.35+.65*sst(.1,.6,h); mt=0.;`);
def('bark', 1.5, 4.5, `float w=pf(p,ivec2(5,2),4,1); float g=pf(p+vec2(w*.12,0.),ivec2(22,4),5,2); float r=1.-abs(g*2.-1.); return .6*r*r+.35*w+.12*pf1(p,60,3,5);`,
 `float n=pf(p,ivec2(16,5),5,4); c=mix(vec3(.40),vec3(.95),n)*(.45+.7*h); c=mix(c,c*vec3(.75,1.05,.7),sst(.55,.75,pf1(p,5,5,9))*.7); r=.95; ao=.3+.7*sst(.1,.7,h); mt=0.;`);
def('leaf', 1, 2, `vec4 v=pv(p,ivec2(9),3); float l=abs(v.w); return .3+.5*(1.-v.x)*(.6+.4*v.z)-.2*sst(.03,.0,l)+.1*pf1(p,40,3,2);`,
 `vec4 v=pv(p,ivec2(9),3); c=mix(vec3(.55),vec3(1.),v.z)*(.55+.6*(1.-v.x)); c*=mix(vec3(1.),vec3(1.12,1.08,.7),sst(.6,.8,pf1(p,4,4,7))); r=.55+.2*v.z; ao=.4+.6*sst(.1,.6,h); mt=0.;`);
def('marble', 2, 1.4, `vec2 q=p*2.; float e=edge(q.x,.006)*edge(q.y,.006); return .4+.2*e;`,
 `vec2 q=p*2.; ivec2 id=ivec2(floor(q)); float chk=mod(float(id.x+id.y),2.); float ve=abs(pf1(p+.06*pf1(p,4,4,3),4,7,1+id.x*3+id.y*5)-.5); float v2=sst(.05,.0,ve); vec3 a=mix(vec3(.88,.86,.82),vec3(.55,.52,.50),v2); vec3 b=mix(vec3(.17,.20,.21),vec3(.60,.55,.42),v2*.8); c=mix(a,b,chk); c*=mix(.5,1.,edge(q.x,.008)*edge(q.y,.008)); r=.12+.12*pf1(p,20,4,6); mt=0.;`);
def('copper', 1.4, 2, `vec4 v=pv(p,ivec2(16),1); return .45+.25*(1.-v.x)+.12*pf1(p,8,5,2);`,
 `float g=sst(.40,.68,pf(p,ivec2(9,3),6,3)); c=mix(vec3(.80,.40,.24),vec3(.40,.19,.11),pf1(p,7,5,8)); c=mix(c,vec3(.23,.52,.44)*(.7+.5*pf1(p,30,4,5)),g); mt=1.-g*.85; r=.30+.5*g; ao=.7+.3*h;`);
def('filigree', 1.2, 2.6, `vec2 q=fract(p*3.)-.5; float a=atan(q.y,q.x),d=length(q); float f=sst(.02,.0,abs(d-.30-.07*cos(a*6.))-.018)+sst(.02,.0,abs(d-.13-.05*cos(a*3.+1.))-.016)+disk(q,.05,.02); vec2 e=abs(q); f=max(f,sst(.015,.0,abs(max(e.x,e.y)-.47)-.015)); f=max(f,disk(e-.41,.05,.015)); return .3+.5*clamp(f,0.,1.)+.05*pf1(p,30,4,1);`,
 `float f=sst(.45,.7,h); c=mix(vec3(.13,.07,.05),vec3(.95,.70,.33),f); mt=f; r=mix(.7,.24,f)+.1*pf1(p,20,4,3); ao=.5+.5*f;`);
def('carpet', 2.4, .9, `return .5+.3*(pf1(p,128,2,1)-.5);`,
 `vec2 q=fract(p)-.5; vec2 e=abs(q); float b=max(e.x,e.y); vec2 g=fract(p*6.)-.5; float dm=abs(g.x)+abs(g.y); vec3 A=vec3(.36,.055,.05),B=vec3(.07,.10,.17),C=vec3(.74,.52,.25); c=A; c=mix(c,B,sst(.33,.32,dm)); c=mix(c,C,sst(.05,.03,abs(dm-.30))); c=mix(c,C,disk(g,.08,.02)); if(b>.36){ c=B; vec2 k=fract(p*12.)-.5; c=mix(c,C,disk(k,.22,.03)); c=mix(c,A,disk(k,.12,.03)); } c=mix(c,C,sst(.008,.004,abs(b-.36))+sst(.008,.004,abs(b-.47))); c*=.75+.4*pf1(p,128,2,3); c*=.85+.25*pf1(p,4,4,2); r=.97; mt=0.;`);
def('books', 1.2, 4, `float y=p.y*3.; float x=p.x*26.; ivec2 id=ivec2(floor(x),floor(y)); float t=h21(id,1); float fy=fract(y),fx=fract(x); float top=.62+.24*t; float in1=step(fy,top)*step(.05,fy); float sp=sst(.0,.25,fx)*sst(1.,.75,fx); float sh=1.-step(.05,fy); return max(in1*(.35+.4*sp+.12*h21(id,4)),sh*.95);`,
 `float y=p.y*3.; float x=p.x*26.; ivec2 id=ivec2(floor(x),floor(y)); float t=h21(id,1); float fy=fract(y),fx=fract(x); float top=.62+.24*t; float in1=step(fy,top)*step(.05,fy); float k=h21(id,7); vec3 b=k<.25?vec3(.34,.07,.06):k<.45?vec3(.07,.17,.13):k<.65?vec3(.10,.12,.24):k<.85?vec3(.36,.22,.10):vec3(.50,.43,.32); b*=.7+.6*h21(id,3); float g=sst(.02,.01,abs(fy-.2))+sst(.02,.01,abs(fy-top+.1)); b=mix(b,vec3(.75,.55,.25),g*.8); b*=.5+.6*sst(.0,.3,fx)*sst(1.,.7,fx); c=mix(vec3(.02,.013,.01),b,in1); c=mix(c,vec3(.30,.16,.075),1.-step(.05,fy)); r=.7; mt=0.; ao=mix(.35,1.,in1);`);
def('grate', 1, 4, `vec2 q=fract(p*vec2(16.,5.)); float b=max(sst(.62,.7,q.x),sst(.86,.9,q.y)); return .1+.7*b;`,
 `vec2 q=fract(p*vec2(16.,5.)); float b=max(sst(.62,.7,q.x),sst(.86,.9,q.y)); c=mix(vec3(.012),vec3(.52)*(.7+.5*pf1(p,20,4,2)),b); r=.45; mt=b; ao=mix(.2,1.,b);`);
def('corrug', 1.6, 3, `return .5+.32*sin(p.x*6.28318*14.)+.12*pf1(p,8,5,1)-.1*sst(.6,.7,pf1(p,30,4,4));`,
 `float n=pf(p,ivec2(12,3),6,3); float ru=sst(.45,.66,n); c=mix(vec3(.72),vec3(.40,.17,.07)*(.7+.7*pf1(p,20,4,5)),ru); r=.45+.42*ru; mt=1.-ru*.85; ao=.5+.5*h;`);
def('scales', .8, 3.6, `vec2 q=p*vec2(10.,14.); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q)-vec2(.5,.0); float d=length(f*vec2(1.,.9)); return (1.-d)*.7+.1*pf1(p,40,3,1);`,
 `vec2 q=p*vec2(10.,14.); q.x+=.5*mod(floor(q.y),2.); ivec2 id=ivec2(int(floor(q.x))%10,int(floor(q.y))); float t=h21(id,2); c=vec3(.55+.4*t)*(.5+.6*h); r=.28+.3*t; ao=.4+.6*sst(.1,.6,h); mt=0.;`);
def('macro', 8, 1, `return pf1(p,4,6,1);`, `c=vec3(pf1(p,4,7,1),pf1(p,3,6,20),pf1(p,16,5,40)); r=pf1(p,7,6,60); ao=pf1(p,40,4,80);`);
def('crystal', 2, 3, `vec4 v=pv(p,ivec2(5),3); vec4 w=pv(p,ivec2(13),9); return .4*v.z+.35*v.w+.2*w.z+.15*w.w;`,
 `vec4 v=pv(p,ivec2(5),3); c=vec3(.75+.25*v.z); r=.06+.12*pf1(p,20,4,1); mt=0.; ao=.7+.3*sst(.0,.1,v.y);`);

L.grass = { ...L.leaf }; L.moss = { ...L.leaf }; L.birch = { ...L.bark }; // рисованные слои (ниже подменяются картинками)
// заготовки под рисованные плитки: ровный серый, рисунок ляжет поверх
// камень и кровля, «написанные» шейдером: тёплые кромки сверху, тень снизу, у каждого камня свой тон
def('basalt', 3, 3.4, `vec4 v=pv(p,ivec2(8),3); float d=sst(.0,.12,v.y); return d*(.55+.18*v.z)+.16*pf1(p,24,5,1);`, `vec4 v=pv(p,ivec2(8),3); float d=sst(.0,.10,v.y),n=pf1(p,10,5,2); c=mix(vec3(.36,.37,.42),vec3(.62,.61,.62),v.z*.7+n*.4)*mix(.45,1.,d); c+=.10*sst(.10,.16,v.y)*sst(.26,.16,v.y); c*=.82+.36*pf1(p,40,3,6); r=.82; ao=mix(.45,1.,d);`);
def('strata', 5, 3, `float w=pf1(p,3,5,1)*.35; float y=(p.y+w*.35)*14.; float f=fract(y),b=h21(ivec2(int(mod(floor(y)+.5,14.)),1),4); return .35+.3*b+.22*sst(.0,.25,f)*sst(1.,.86,f)+.18*pf(p,ivec2(6,40),4,7);`, `float w=pf1(p,3,5,1)*.35; float y=(p.y+w*.35)*14.; float f=fract(y),b=h21(ivec2(int(mod(floor(y)+.5,14.)),1),9),n=pf(p,ivec2(5,48),4,3); c=mix(vec3(.38,.36,.35),vec3(.66,.64,.62),b*.75+n*.35); c*=.72+.28*sst(.0,.18,f); c+=.10*sst(.82,.95,f); c*=.86+.28*pf1(p,30,4,5); r=.9; ao=.55+.45*sst(.0,.2,f);`);
def('cracked', 1.86, 3.6, `vec4 v=pv(p+.03*vec2(pf1(p,9,4,5),pf1(p,9,4,6)),ivec2(7),3); float d=sst(.0,.10,v.y); return d*(.62+.16*v.x)+.10*pf1(p,40,4,1);`, `vec4 v=pv(p+.03*vec2(pf1(p,9,4,5),pf1(p,9,4,6)),ivec2(7),3); float d=sst(.0,.075,v.y),n=pf1(p,6,5,2); c=mix(vec3(.44,.42,.40),vec3(.62,.60,.57),v.z*.5+n*.6)*mix(.34,1.,d); c+=.07*sst(.09,.14,v.y)*sst(.24,.14,v.y); c*=.88+.24*pf1(p,60,3,8); r=.94; ao=mix(.4,1.,d);`);
def('ice', 4, 1.4, `return .5+.2*(pf1(p,5,5,1)-.5)-.22*sst(.02,.0,abs(pf1(p,4,6,7)-.5));`, `float n=pf1(p,4,6,2),k=sst(.025,.0,abs(pf1(p,4,6,7)-.5)),k2=sst(.018,.0,abs(pf1(p,7,6,17)-.5)); c=mix(vec3(.38,.50,.62),vec3(.60,.68,.74),n); c=mix(c,vec3(.80,.90,.98),k*.7+k2*.45); r=.14+.35*n; ao=1.;`);
def('ash', 3, 2.2, `vec4 v=pv(p,ivec2(30),4); return .45+.3*(pf1(p,5,6,1)-.5)+.3*sst(.35,.1,v.x)*step(.72,v.z)+.1*pf1(p,90,2,3);`, `vec4 v=pv(p,ivec2(30),4); float n=pf1(p,5,6,2); c=mix(vec3(.40,.38,.38),vec3(.58,.56,.55),n); c=mix(c,vec3(.72,.70,.68)*(.6+.4*h),sst(.36,.2,v.x)*step(.72,v.z)); c*=.84+.3*pf1(p,110,2,9); r=.95; ao=.7+.3*h;`);
def('patina', 3, 1.8, `vec2 q=p*vec2(6.,2.); q.y+=.5*mod(floor(q.x),2.); float s=sst(.05,.0,abs(fract(q.x)-.5)-.44)*.0; float e=edge(q.x,.05)*edge(q.y,.012); return .4+.2*e+.1*pf1(p,20,4,1)+.24*(1.-sst(.0,.05,min(fract(q.x),1.-fract(q.x))));`, `vec2 q=p*vec2(6.,2.); float n=pf(p,ivec2(8,3),5,2),b=sst(.52,.72,pf(p,ivec2(14,4),5,5)); c=mix(vec3(.38,.58,.50),vec3(.62,.78,.68),n); c=mix(c,vec3(.42,.28,.17),b*.65); c*=.78+.22*sst(.0,.08,min(fract(q.x),1.-fract(q.x))); c*=.88+.26*pf1(p,30,3,7); r=.62; mt=.35; ao=.8;`);
def('paving', 2.30, 3, `vec2 q=p*vec2(5.,8.); q.x+=h21(ivec2(int(mod(floor(q.y)+.5,8.)),3),2)*1.; vec2 w=q+.05*vec2(pf1(p,12,3,4)-.5,pf1(p,12,3,5)-.5)*2.; ivec2 id=ivec2(int(mod(floor(w.x)+.5,5.)),int(mod(floor(w.y)+.5,8.))); float e=edge(w.x,.05)*edge(w.y,.08); return e*(.58+.2*h21(id,1))+.12*pf1(p,30,5,3);`, `vec2 q=p*vec2(5.,8.); q.x+=h21(ivec2(int(mod(floor(q.y)+.5,8.)),3),2)*1.; vec2 w=q+.05*vec2(pf1(p,12,3,4)-.5,pf1(p,12,3,5)-.5)*2.; ivec2 id=ivec2(int(mod(floor(w.x)+.5,5.)),int(mod(floor(w.y)+.5,8.))); float e=edge(w.x,.035)*edge(w.y,.055),t=h21(id,6),n=pf1(p,14,5,2); c=mix(vec3(.46,.44,.42),vec3(.70,.67,.63),t*.65+n*.45); c=mix(c,c*vec3(1.06,.98,.88),h21(id,8)); vec2 f=fract(w); c+=.07*sst(.80,.93,f.y)*e; c*=mix(.42,1.,e); c*=.86+.26*pf1(p,50,3,9); r=.84; ao=mix(.5,1.,e);`);
def('plaster', 3, 1.4, `float n=pf1(p,6,6,1); return .5+.26*(n-.5)+.14*(pf(p,ivec2(40,10),3,5)-.5)-.2*sst(.012,.0,abs(pf1(p,4,6,7)-.5))*sst(.5,.62,pf1(p,3,3,14));`, `float n=pf1(p,4,6,2),br=pf(p,ivec2(26,7),4,5),dk=pf(p,ivec2(12,2),4,8); c=mix(vec3(.56,.55,.53),vec3(.70,.69,.67),n*.6+br*.5); c*=mix(.86,1.,sst(.3,.62,dk)); float ch=sst(.66,.70,pf1(p,5,5,21)); c=mix(c,vec3(.46,.40,.35),ch*.55); c*=mix(1.,.72,sst(.010,.0,abs(pf1(p,4,6,7)-.5))*sst(.5,.62,pf1(p,3,3,14))); r=.9; ao=1.-ch*.2;`);
def('ashlar', 2.22, 3.2, `vec2 q=p*vec2(4.,7.); q.x+=.5*mod(floor(q.y),2.)*1.; ivec2 id=ivec2(int(mod(floor(q.x)+.5,4.)),int(mod(floor(q.y)+.5,7.))); float e=edge(q.x,.035)*edge(q.y,.06); return e*(.6+.14*h21(id,1))+.13*pf1(p,20,5,3)-.12*sst(.66,.74,pf1(p,34,3,11))*e;`, `vec2 q=p*vec2(4.,7.); q.x+=.5*mod(floor(q.y),2.); ivec2 id=ivec2(int(mod(floor(q.x)+.5,4.)),int(mod(floor(q.y)+.5,7.))); float e=edge(q.x,.022)*edge(q.y,.04),t=h21(id,5),n=pf1(p,9,6,2); c=mix(vec3(.50,.485,.465),vec3(.70,.68,.65),t*.6+n*.5); vec2 f=fract(q); c+=.08*sst(.84,.95,f.y)*e; c*=1.-.10*sst(.22,.04,f.y); c*=mix(.52,1.,e); c*=.88+.24*pf(p,ivec2(18,5),4,8); r=.86; ao=mix(.55,1.,e);`);
def('slate', 2.2, 3.4, `vec2 q=p*vec2(7.,11.); q.x+=.5*mod(floor(q.y),2.); ivec2 id=ivec2(int(mod(floor(q.x)+.5,7.)),int(mod(floor(q.y)+.5,11.))); vec2 f=fract(q); return (.75-.5*f.y)*sst(.0,.05,min(f.x,1.-f.x))+.16*h21(id,1)+.08*pf1(p,40,3,3);`, `vec2 q=p*vec2(7.,11.); q.x+=.5*mod(floor(q.y),2.); ivec2 id=ivec2(int(mod(floor(q.x)+.5,7.)),int(mod(floor(q.y)+.5,11.))); vec2 f=fract(q); float t=h21(id,4),n=pf1(p,12,5,2); c=mix(vec3(.42,.43,.46),vec3(.70,.69,.68),t*.8+n*.3); c=mix(c,c*vec3(1.1,.95,.82),step(.8,h21(id,7))); c*=mix(.42,1.,sst(1.,.86,f.y))*mix(.6,1.,sst(.0,.06,min(f.x,1.-f.x))); c+=.10*sst(.12,.02,f.y); r=.6+.2*t; ao=mix(.5,1.,sst(1.,.8,f.y));`);
def('planks', 2, 2.6, `float x=p.y*8.; int i=int(mod(floor(x)+.5,8.)); float e=edge(x,.06),g=pf(vec2(p.x+float(i)*.137,p.y),ivec2(4,90),4,i); return e*(.55+.12*h21(ivec2(i,3),2))+.2*g;`, `float x=p.y*8.; int i=int(mod(floor(x)+.5,8.)); float e=edge(x,.045),jn=edge(p.x+h21(ivec2(i,5),6),.006),g=pf(vec2(p.x+float(i)*.137,p.y),ivec2(4,90),4,i),t=h21(ivec2(i,int(floor(p.x+h21(ivec2(i,5),6)))+3),8); c=mix(vec3(.46,.44,.42),vec3(.74,.71,.67),g*.7+t*.45); c*=mix(.38,1.,e*jn); c+=.06*sst(.82,.94,fract(x)); c*=mix(.8,1.,sst(.3,.5,pf(p,ivec2(5,20),4,31))); r=.78; ao=mix(.5,1.,e);`);
def('rooftile', 2, 4, `vec2 q=p*vec2(9.,7.); float f=fract(q.x)-.5,y=fract(q.y); float b=sqrt(max(0.,1.-f*f*4.)); return .5*b+.32*(1.-y)+.06*pf1(p,40,3,2)+.06*h21(ivec2(int(mod(floor(q.x)+.5,9.)),int(mod(floor(q.y)+.5,7.))),2);`, `vec2 q=p*vec2(9.,7.); ivec2 id=ivec2(int(mod(floor(q.x)+.5,9.)),int(mod(floor(q.y)+.5,7.))); float f=fract(q.x)-.5,y=fract(q.y),b=sqrt(max(0.,1.-f*f*4.)),t=h21(id,3); c=mix(vec3(.48,.44,.41),vec3(.76,.72,.68),t*.6+.3*pf1(p,10,4,5)); c=mix(c,vec3(.40,.38,.36),step(.88,h21(id,9))*.6); c*=.38+.62*b; c*=mix(.5,1.,sst(1.,.84,y)); c+=.09*sst(.14,.02,y)*b; r=.7; ao=mix(.45,1.,b)*mix(.6,1.,sst(1.,.85,y));`);
// листы обшивки, кожа чужих и городская реклама рисованы красками: шейдер лишь держит место
for (const [k, sz, r, m] of [['hullw', 9, .5, .15], ['hulld', 7, .55, .5], ['hullp', 11, .55, .1], ['alien', 1.6, .34, 0], ['ads', 1, .4, 0]]) def(k, sz, 2, `return .5+.2*pf1(p,8,3,1);`, `c=vec3(.5); r=${r}; mt=${m.toFixed(2)}; ao=1.;`);
// старые полы и стены: терракота, паркет, корабельная доска, шахматная плитка, штукатурка, обои, кирпич под ней, рифлёная палуба
const OLD = [['terra', 2.2, .62, 0], ['parq', 1.8, .5, 0], ['oldboard', 2, .66, 0], ['checker', 2.6, .42, 0], ['oldwall', 3.2, .86, 0], ['damask', 2.4, .8, 0], ['oldbrick', 1.9, .9, 0], ['tread', 2.2, .46, .75]];
for (const [k, sz, r, m] of OLD) def(k, sz, 2.4, `return .5+.2*pf1(p,8,3,1);`, `c=vec3(.5); r=${r}; mt=${m.toFixed(2)}; ao=1.;`);
export const LAYERS = Object.keys(L);
export const LAYER = Object.fromEntries(LAYERS.map((k, i) => [k, i])); OLD.forEach(([k], i) => LAYER[k] = 70 + i); LAYER.alien = 78; LAYER.ads = 79; // номера 50…67 заняты вывесками, экранами и фасадами
export const SHEET = { pict: 80, rug: 81, spine: 82, air: 83, paper: 84 }; Object.assign(LAYER, SHEET);
export const LAYER_SIZE = LAYERS.map(k => L[k].size);
export const GRAIN = new Set(['wood', 'deck', 'bark'].map(k => LAYER[k])); // текстуры с направлением волокон
// «фасадные» слои: окна с параллакс-комнатами считаются прямо в шейдере
['f_cyber', 'f_steam', 'f_solar', 'f_diesel', 'f_ruin', 'f_ice', 'f_shroom', 'f_port', 'f_abyss', 'f_shop'].forEach((k, i) => { LAYER[k] = 60 + i; LAYER_SIZE[60 + i] = 1; });

// живописные текстуры поверх процедурных: средний цвет слоя сохраняется, поэтому раскраска миров не ломается
const PAINT = { grass: ['grass', 1, 2.2], moss: ['forest', 1, 2.2], rock: ['rock', 1, 2.6], sand: ['sand', 1, 1], bark: ['bark', 1, 3], birch: ['birch', 0, .8], hullw: ['hullw', 0, 1.6, .5, .15], hulld: ['hulld', 0, 3.4, .52, .5], hullp: ['hullp', 0, 1.5, .55, .1], alien: ['alien', 0, 3, .30, 0], ads: ['ads', 0, .0, .45, 0], terra: ['terra', 0, 2.6, .66, 0], parq: ['parq', 0, 1.6, .56, 0], oldboard: ['oldboard', 0, 2.4, .60, 0], checker: ['checker', 0, 1.6, .46, 0], oldwall: ['oldwall', 0, 1.6, .92, 0], damask: ['damask', 0, .6, .84, 0], oldbrick: ['oldbrick', 0, 3, .96, 0], tread: ['tread', 0, 3, .52, .8] };
async function paint(r, A, B, N) {
  const ims = await Promise.all(Object.entries(PAINT).map(([k, p]) => new Promise(ok => { const i = new Image(); i.onload = () => ok([k, p, i]); i.onerror = () => ok([k, p, null]); i.src = `assets/tile_${p[0]}.webp`; })));
  const one = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false }), px = new Uint8Array(4); const mean = (tex, l) => { const m = fsMat(`uniform sampler2DArray t; uniform float l; void main(){ vec3 s=vec3(0.); for(int j=0;j<16;j++)for(int i=0;i<16;i++){ vec3 c=textureLod(t,vec3((vec2(i,j)+.5)/16.,l),6.).rgb; s+=c*c; } o=vec4(sqrt(s/256.),1.); }`, { t: { value: tex }, l: { value: l } }); fsPass(r, m, one); r.readRenderTargetPixels(one, 0, 0, 1, 1, px); m.dispose(); return [px[0] / 255, px[1] / 255, px[2] / 255].map(v => v * v); };
  const L0 = Object.fromEntries(ims.map(([k]) => [k, mean(A.texture, LAYERS.indexOf(k))])); const list = ims.filter(q => q[2]);
  list.forEach(([k, p, im], i) => {
    const T = new THREE.Texture(im); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.needsUpdate = true; const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; const s = [0, 0, 0]; for (let q = 0; q < d.length; q += 4) for (let j = 0; j < 3; j++) s[j] += (d[q + j] / 255) ** 2 / 1024; const o = L0[k], lo = (o[0] + o[1] + o[2]) / 3, ls = (s[0] + s[1] + s[2]) / 3; const K = p[1] ? s.map((v, j) => mix(lo / ls, o[j] / v, p[1] === 2 ? .35 : .8)) : [1, 1, 1];
    const m = fsMat(`uniform sampler2D t; uniform vec3 k; uniform float p,st,ra,rg,mt; float h(vec2 u){ vec3 c=textureLod(t,u,ra).rgb; return dot(c,vec3(.35,.5,.15)); } void main(){ vec3 c=texture(t,vUv).rgb; if(p<.5){ o=vec4(sqrt(clamp(c*c*k,0.,1.)),mt); return; } float e=1.5/${N}.; vec2 g=vec2(h(vUv+vec2(e,0.))-h(vUv-vec2(e,0.)),h(vUv+vec2(0.,e))-h(vUv-vec2(0.,e))); vec3 n=normalize(vec3(-g*st*2.2,1.)); float l=h(vUv),b=textureLod(t,vUv,5.).g; o=vec4(n.xy*.5+.5,clamp(rg-.18*l+.12*(1.-smoothstep(0.,.25,l))*step(rg,.8),0.,1.),clamp(.60+(l-b)*1.7,0.,1.)); }`, { t: { value: T }, k: { value: new THREE.Vector3(...K) }, p: { value: 0 }, st: { value: p[2] }, rg: { value: p[3] ?? .92 }, mt: { value: p[4] ?? 0 }, ra: { value: Math.max(0, Math.log2(1024 / N)) } });
    A.texture.generateMipmaps = B.texture.generateMipmaps = i === list.length - 1; fsPass(r, m, A, LAYERS.indexOf(k)); m.uniforms.p.value = 1; fsPass(r, m, B, LAYERS.indexOf(k)); m.dispose(); T.dispose();
  }); A.texture.generateMipmaps = B.texture.generateMipmaps = true; one.dispose();
}
// износ (пятна, царапины, сколы, трещины) одной картинкой и листы мелочей: картины, ковры, корешки, листья, бумаги
async function loadDecor(r) {
  const im = u => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; }); const [w, ...sh] = await Promise.all(['wear', 'sheet_pict', 'sheet_rug', 'sheet_spine', 'sheet_air', 'sheet_paper'].map(k => im(`assets/${k}.webp`)));
  const cv = (i, x, y, sw, n, m = n) => { const c = document.createElement('canvas'); c.width = n; c.height = m; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, x, y, sw, sw, 0, 0, n, m); return g.getImageData(0, 0, n, m).data; };
  { const n = Math.min(1024, Q.tex * 2), D = new Uint8Array(n * n * 4).fill(128); if (w) { const h = w.height, a = cv(w, 0, 0, h, n), b = cv(w, h, 0, h, n); for (let i = 0; i < n * n * 4; i += 4) { D[i] = a[i]; D[i + 1] = a[i + 1]; D[i + 2] = a[i + 2]; D[i + 3] = b[i]; } } else for (let i = 0; i < n * n * 4; i += 4) { D[i + 1] = D[i + 2] = D[i + 3] = 0; } const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.tWear.value = t; }
  { const n = Q.tex >= 1024 ? 2048 : Q.tex >= 512 ? 1024 : 512, D = new Uint8Array(n * n * 4 * 5).fill(110); sh.forEach((i, l) => { if (!i) { for (let k = 3; k < n * n * 4; k += 4) D[l * n * n * 4 + k] = l < 3 ? 255 : 0; return; } const a = cv(i, 0, 0, i.width, n), o = l * n * n * 4; if (l > 2) { const b = cv(i, 0, i.width, i.width, n); for (let k = 0; k < n * n * 4; k += 4) a[k + 3] = b[k]; } for (let y = 0; y < n; y++) D.set(a.subarray(y * n * 4, (y + 1) * n * 4), o + (n - 1 - y) * n * 4); }); const t = new THREE.DataArrayTexture(D, n, n, 5); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; U.tSheet.value = t; }
}
export const cloudNoise = () => fsMat(/* glsl */`uniform float uZ;
    uint hh(ivec3 p){ uint h=uint(p.x)*374761393u+uint(p.y)*668265263u+uint(p.z)*1440662683u; h=(h^(h>>13))*1274126177u; return h^(h>>16); }
    ivec3 w3(ivec3 a,int m){ return ((a%m)+m)%m; }
    float vn(vec3 p,int m){ vec3 f=fract(p); ivec3 i=ivec3(floor(p)); f=f*f*(3.-2.*f); float r=0.; for(int k=0;k<8;k++){ ivec3 c=ivec3(k&1,(k>>1)&1,k>>2); vec3 w=mix(1.-f,f,vec3(c)); r+=w.x*w.y*w.z*float(hh(w3(i+c,m))&0xffffu)/65535.; } return r; }
    float wo(vec3 p,int m){ ivec3 b=ivec3(floor(p)); float d=9.; for(int k=-1;k<2;k++)for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){ ivec3 q=b+ivec3(i,j,k); uint h=hh(w3(q,m)); vec3 o=vec3(q)+vec3(float(h&1023u),float((h>>10)&1023u),float((h>>20)&1023u))/1023.-p; d=min(d,dot(o,o)); } return 1.-min(sqrt(d),1.); }
    void main(){ vec3 p=vec3(vUv,uZ); float pe=0.,a=.5; int m=4; for(int i=0;i<4;i++){ pe+=a*vn(p*float(m),m); m*=2; a*=.5; }
      float w1=wo(p*4.,4)*.6+wo(p*8.,8)*.3+wo(p*16.,16)*.1, w2=wo(p*8.,8)*.6+wo(p*16.,16)*.4;
      o=vec4(clamp(pe/.94,0.,1.),w1,w2,vn(p*24.,24)); }`, { uZ: { value: 0 } });
export async function bakeTextures(renderer, onProgress) {
  const N = Q.tex, D = LAYERS.length;
  const mk = () => {
    const rt = new THREE.WebGLArrayRenderTarget(N, N, D, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.wrapS = rt.texture.wrapT = THREE.RepeatWrapping; rt.texture.anisotropy = 8; rt.texture.generateMipmaps = true; return rt;
  };
  const A = mk(), B = mk();
  // высота считается отдельным проходом, нормаль берётся из готовой высоты: шейдеры короче и собираются быстро
  const tH = new THREE.WebGLRenderTarget(N, N, { type: THREE.FloatType, format: THREE.RedFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const jobs = LAYERS.map(k => { const l = L[k]; return [fsMat(COMMON + l.H + ' void main(){ o=vec4(H(vUv),0.,0.,1.); }'), fsMat(COMMON + l.M + /* glsl */`
      uniform sampler2D tH; ivec2 I; float hh(int a,int b){ int n=int(uRes); return texelFetch(tH,ivec2((I.x+a+n)%n,(I.y+b+n)%n),0).r; }
      void main(){ I=ivec2(gl_FragCoord.xy); vec2 p=vUv; float h=hh(0,0); float r,mt,ao; vec3 c=M(p,h,r,mt,ao);
        if(uPass<.5){ o=vec4(sqrt(clamp(c,0.,1.)),clamp(mt,0.,1.)); return; }
        float e=1./uRes; float hx=hh(1,0)-hh(-1,0), hy=hh(0,1)-hh(0,-1);
        vec3 n=normalize(vec3(-hx*uStr,-hy*uStr,2.*e*${l.size.toFixed(2)}*22.)); o=vec4(n.xy*.5+.5,clamp(r,.04,1.),clamp(h,0.,1.)); }`,
      { uPass: { value: 0 }, uRes: { value: N }, uStr: { value: l.str }, tH: { value: tH.texture } })]; });
  const m3 = cloudNoise(); await warm(renderer, [...jobs.flat(), m3], A, p => onProgress?.(p * .8));
  for (let i = 0; i < D; i++) {
    const [mh, mat] = jobs[i], last = i === D - 1;
    A.texture.generateMipmaps = B.texture.generateMipmaps = last || i === 0;
    fsPass(renderer, mh, tH); mat.uniforms.uPass.value = 0; fsPass(renderer, mat, A, i); mat.uniforms.uPass.value = 1; fsPass(renderer, mat, B, i);
    mh.dispose(); mat.dispose();
    if (i % 4 === 3) { onProgress?.(.8 + .2 * i / D); await new Promise(r => setTimeout(r)); }
  }
  tH.dispose();
  await paint(renderer, A, B, N); U.tAlb.value = A.texture; U.tNrm.value = B.texture; await loadDecor(renderer);

  // 3D-шум для облаков: перлин-ворли
  const S = Q.key === 'low' ? 48 : 96;
  const n3d = new THREE.WebGL3DRenderTarget(S, S, S, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  n3d.texture.wrapS = n3d.texture.wrapT = n3d.texture.wrapR = THREE.RepeatWrapping;
  for (let z = 0; z < S; z++) { m3.uniforms.uZ.value = (z + .5) / S; fsPass(renderer, m3, n3d, z); if (z % 24 === 23) await new Promise(r => setTimeout(r)); }
  m3.dispose(); U.tNoise3.value = n3d.texture;
  renderer.setRenderTarget(null);
}

// ---------- атлас надписей и вывесок (canvas) ----------
const SIGNS = ['СЕМЬ ВЕТРОВ', 'ТАВЕРНА', 'ЗАПРАВКА', 'КАССА', 'СПРАВОЧНАЯ', 'ВОКЗАЛ', 'ЧАСОВАЯ', 'ЛИВЕНЬ', 'ЛАПША', 'РЕМОНТ', 'ДРЕМА 24', 'ПАМЯТЬ ОПТОМ', 'СНЫ В КРЕДИТ', 'НЕБО·БАР', 'КАРПЫ', 'ОРУЖЕЙНАЯ', 'ВЕРСТАК', 'БАСТИОН-44', 'НЕ КУРИТЬ', 'ПОГОСТ', 'ТРОЛЛЕЙБУС', 'ГЕКАТА-9', 'ЛАСТОЧКА', 'ВЫХОДА НЕТ', 'ШЛЮЗ', 'МЕДОТСЕК', 'РЕАКТОР', 'ЧАЙ', 'РЫНОК', 'ПОДСОЛНУХ', 'МАЯК', 'ГРИБНИЦА', 'СКИТ', 'ОНИ ПОЮТ', 'НЕ ВКЛЮЧАЙ СВЕТ', 'ФОНАРЩИК', '§◊Ж8', 'ЯЩЕР', 'ГОРЯЧИЙ ПАР', 'ПИРОЖКИ', 'ОПТИКА', 'ЗУБЫ', 'РОК И РОЛЛ', 'ПРИЧАЛ 1', 'ПРИЧАЛ 2', 'ВХОД', 'ТОПЛИВО', 'МОЛОТОЧНАЯ', 'СТОЙ!', 'ВЕЗЁТ ВСЕМ', 'ЭХО', 'ТИХИЙ КОЛОКОЛ', 'ПОКОЙ', 'АРХИВ', 'КАЮТА', 'ТРЮМ', 'МАШИННОЕ', 'МОТЫЛЁК', 'БОЛТ', 'ЦИРК', 'РЕМБАЗА', 'ДОЖДЬ', '404', 'КОФЕ'];
export const SIGN_IDX = Object.fromEntries(SIGNS.map((s, i) => [s, i]));
export const SIGN_COUNT = SIGNS.length;
export let signTex = null;
let signG = null; const SIGN_ROWS = 64;
function drawSign(s, i) { const g = signG, fonts = ['Oranienbaum', '"Russo One"', '"Yeseva One"', '"Poiret One"'], x = (i % 4) * 512, y = Math.floor(i / 4) * 64; g.fillStyle = '#000'; g.fillRect(x, y, 512, 64); g.fillStyle = '#fff'; let sz = 54; const f = fonts[i % 4 === 3 ? 1 : i % 3]; g.font = `${sz}px ${f}, Georgia, serif`; const w = g.measureText(s).width; if (w > 480) { sz *= 480 / w; g.font = `${sz}px ${f}, Georgia, serif`; } g.fillText(s, x + 256, y + 34, 490); }
export function makeSigns() { // 4 колонки, ячейка 512×64; незнакомая надпись дописывается при первом обращении
  const c = document.createElement('canvas'); c.width = 2048; c.height = SIGN_ROWS * 64; signG = c.getContext('2d'); signG.fillStyle = '#000'; signG.fillRect(0, 0, c.width, c.height); signG.textAlign = 'center'; signG.textBaseline = 'middle'; SIGNS.forEach(drawSign);
  signTex = new THREE.CanvasTexture(c); signTex.anisotropy = 8; signTex.colorSpace = THREE.NoColorSpace; return signTex;
}
export function signUV(name) { let i = SIGN_IDX[name]; if (i === undefined) { i = SIGNS.length; if (i >= SIGN_ROWS * 4) i = 0; else { SIGNS.push(name); SIGN_IDX[name] = i; if (signG) { drawSign(name, i); signTex.needsUpdate = true; } } } const x = (i % 4) / 4, y = Math.floor(i / 4) / SIGN_ROWS; return [x, 1 - y - 1 / SIGN_ROWS, x + .25, 1 - y]; }
