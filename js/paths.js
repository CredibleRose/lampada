// paths.js — тропы к ориентирам на вершинах
import { THREE } from './core.js';
// тропа к трём ближайшим вершинам: её рисуют шейдеры земли и травы, вехи стоят по её краям
export const CWU = { uCw: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 9, 0)) }, uCd: { value: [0, 1, 2].map(() => new THREE.Vector4()) } };
export const CW_GLSL = /* glsl */`uniform vec4 uCw[3],uCd[3]; float cwPath(vec3 d,float R){ float q=0.; for(int i=0;i<3;i++){ if(uCd[i].w<20.) continue; vec3 e=(d-uCw[i].xyz)*R; float D=dot(e,uCd[i].xyz); if(D<3.||D>uCd[i].w) continue; float o=dot(e,cross(uCd[i].xyz,uCw[i].xyz))-sin((D-9.)*.04)*uCw[i].w; q=max(q,(1.-smoothstep(.55,1.7,abs(o)))*smoothstep(3.,6.,D)*smoothstep(uCd[i].w,uCd[i].w-16.,D)); } return q; }`;
export function setPaths(L, p) { const near = L.filter(o => o.len > 20).map(o => [(o.x - p.x) ** 2 + (o.y - p.y) ** 2 + (o.z - p.z) ** 2, o]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < 3; i++) { const o = near[i] && near[i][1]; if (o) { CWU.uCw.value[i].set(o.x, o.y, o.z, o.bend); CWU.uCd.value[i].set(o.d[0], o.d[1], o.d[2], o.len); } else CWU.uCd.value[i].set(0, 0, 0, 0); } }
