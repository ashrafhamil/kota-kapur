import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPECS, CarBody } from './carphysics.js';
import { Human, PEDS } from './people.js';
import { patch, U } from './materials.js';
import { city, rng } from './city.js';
// role -> colour, roughness, metalness, paint mask, kind. Kinds: 1 headlamp, 2 tail, 3/4 red and blue siren, 5 brake, 6 indicator,
// 7 reverse, 8 daytime strip, 9 grille mesh, 10 number plate, 11 driver, 12 lit roof sign, 13 driver's shirt
const ROLE = {
  paint: [1, 1, 1, 0.2, 0.25, 1, 0],
  glass: [0.012, 0.015, 0.018, 0.04, 0, 0, 0],
  black: [0.016, 0.016, 0.017, 0.55, 0, 0, 0],
  gloss: [0.008, 0.008, 0.009, 0.07, 0, 0, 0],
  frit: [0.006, 0.006, 0.007, 0.06, 0, 0, 0],
  gap: [0.003, 0.003, 0.003, 0.9, 0, 0, 0],
  well: [0.012, 0.011, 0.01, 0.95, 0, 0, 0],
  chrome: [0.78, 0.79, 0.8, 0.1, 1, 0, 0],
  mirror: [0.7, 0.72, 0.74, 0.03, 1, 0, 0],
  rubber: [0.02, 0.02, 0.021, 0.85, 0, 0, 0],
  rim: [0.5, 0.51, 0.53, 0.3, 0.9, 0, 0],
  rimd: [0.035, 0.036, 0.04, 0.3, 0.6, 0, 0],
  disc: [0.32, 0.31, 0.3, 0.35, 1, 0, 0],
  lamp: [0.8, 0.84, 0.9, 0.06, 0.5, 0, 1],
  lens: [0.05, 0.055, 0.06, 0.05, 0.5, 0, 0],
  drl: [0.7, 0.72, 0.75, 0.2, 0, 0, 8],
  bezel: [0.045, 0.047, 0.052, 0.22, 0.5, 0, 0],
  tailb: [0.13, 0.004, 0.004, 0.06, 0, 0, 0],
  red: [0.3, 0.008, 0.008, 0.15, 0, 0, 0],
  tail: [0.34, 0.008, 0.008, 0.08, 0, 0, 2],
  brake: [0.26, 0.006, 0.006, 0.08, 0, 0, 5],
  rev: [0.55, 0.5, 0.5, 0.08, 0, 0, 7],
  amber: [0.62, 0.2, 0.02, 0.12, 0, 0, 6],
  interior: [0.06, 0.057, 0.054, 0.8, 0, 0, 0],
  seat: [0.1, 0.094, 0.088, 0.85, 0, 0, 0],
  seatb: [0.016, 0.016, 0.017, 0.6, 0, 0, 0],
  cloth: [0.02, 0.02, 0.021, 0.8, 0, 0, 0],
  liner: [0.3, 0.29, 0.27, 0.95, 0, 0, 0],
  mesh: [0.03, 0.03, 0.032, 0.35, 0, 0, 9],
  plate: [1, 1, 1, 0.45, 0, 0, 10],
  skin: [0.3, 0.17, 0.1, 0.6, 0, 0, 11],
  hair: [0.014, 0.012, 0.011, 0.7, 0, 0, 11],
  shirt: [0.5, 0.5, 0.5, 0.9, 0, 0, 13],
  sign: [0.85, 0.62, 0.12, 0.35, 0, 0, 12],
  sirenr: [0.42, 0.01, 0.01, 0.08, 0, 0, 3],
  sirenb: [0.01, 0.05, 0.45, 0.08, 0, 0, 4],
};
// what people here really drive: mostly white, silver, grey and black
const PAINTS = [
  0xe8e9e8, 0xb4b8bc, 0x111316, 0xe8e9e8, 0x54585d, 0xb4b8bc, 0x7d1016, 0xe8e9e8, 0x8d9297, 0x17191c, 0xb4b8bc, 0x23324f, 0xdedfdc, 0x6c7176, 0x4b1a1d, 0xa39b8b,
  0xb4b8bc, 0x2f3338, 0xe8e9e8, 0x35586e,
];
const HERO = [0xa80c10, 0xe07a08, 0x0b3f8f, 0x0c0d0f, 0xd6b20a, 0x0e6b4b, 0xdedede];
// metalness, roughness and flake of the base coat: plain white and black are solid, the rest metallic
const finish = (c) => {
  const l = Math.max(c.r, c.g, c.b);
  return l > 0.72 ? new THREE.Vector3(0, 0.42, 0) : l < 0.02 ? new THREE.Vector3(0.1, 0.3, 0.35) : new THREE.Vector3(0.58, 0.36, 1);
};
// one sheet with every number plate and the lettering on service cars
let ATLAS;
const PLATES = 40;
function atlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d'),
    r = rng(77),
    L = 'ABCDEFGHJKLMNPQRSTUVWXY',
    pick = () => L[Math.floor(r() * L.length)],
    num = () => 10 + Math.floor(r() ** 0.6 * 9980);
  g.fillStyle = '#050506';
  g.fillRect(0, 0, 1024, 1024);
  g.fillStyle = '#f4f4f0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 44; i++) {
    const x = (i % 4) * 256,
      y = Math.floor(i / 4) * 64;
    g.font = 'bold 52px "Arial Narrow",Arial,sans-serif';
    g.fillText(i < PLATES ? `A${pick()}${pick()} ${num()}` : `HA ${num()}`, x + 128, y + 35, 236);
  }
  for (let i = 0; i < 8; i++) {
    const x = i * 128 + 64;
    g.font = 'bold 44px "Arial Narrow",Arial,sans-serif';
    g.fillText(`A${pick()}${pick()}`, x, 704 + 27, 112);
    g.fillText(`${num()}`, x, 704 + 71, 112);
  }
  g.font = 'bold italic 150px Arial,sans-serif';
  g.fillText('POLIS', 256, 912, 480);
  g.font = 'bold 140px Arial,sans-serif';
  g.fillText('TEKSI', 768, 912, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return (ATLAS = { value: t });
}
const CAR_PARS = `uniform vec3 uPaint,uFin,uSun; uniform vec4 uLight,uLit,uCar; uniform float uDirt; uniform sampler2D uAtl; varying vec4 vMat; varying vec3 vLP; float ek,cao,cdirt;
  float word(vec2 u,float s){ vec2 c=clamp(u,.02,.98); float i=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); return i*smoothstep(.25,.6,texture2D(uAtl,vec2((s+c.x)*.5,(1.-c.y)*0.+.0156+c.y*.18)).r); }
  vec3 livery(vec3 p){ float sd=step(.66,abs(p.x)),sx=sign(p.x),e=.004+fwidth(p.y); vec3 o;
    if(uCar.y<1.5){ vec3 c=vec3(.80,.81,.81),bl=vec3(.012,.055,.30),ye=vec3(.85,.56,.02),re=vec3(.55,.012,.02); float y=p.y-.02*p.z,s=p.z+p.y*.55;
      float b=smoothstep(-e,e,y-.515)*smoothstep(e,-e,y-.70),q=smoothstep(-e,e,y-.715)*smoothstep(e,-e,y-.745),r=smoothstep(-e,e,y-.465)*smoothstep(e,-e,y-.50); float f=fwidth(s)+.004,cut=smoothstep(-f,f,s+1.0);
      c=mix(c,bl,sd*b*cut); c=mix(c,ye,sd*q*cut); c=mix(c,re,sd*r*cut); float ch=smoothstep(-f,f,abs(fract(s*3.2)-.5)-.25); c=mix(c,mix(bl,ye,ch),sd*smoothstep(-e,e,y-.465)*smoothstep(e,-e,y-.745)*(1.-cut)*smoothstep(-f,f,s+1.75));
      c=mix(c,vec3(.9),sd*word(vec2(.5-sx*(p.z-.02)/.86,(y-.505)/.205),0.)); float up=smoothstep(.76,.80,p.y)*step(1.,p.z)*(1.-sd); c=mix(c,bl,up*word(vec2(.5+p.x/.86,.5-(p.z-1.52)/.30),0.)); float bk=step(p.z,-2.)*step(.75,p.y)*(1.-sd); o=mix(c,bl,bk*word(vec2(.5-(p.x-.0)/.34,(p.y-.83)/.085),0.)); } else {
    vec3 c=mix(vec3(.46,.012,.016),vec3(.78,.78,.76),smoothstep(-e,e,p.y-.815)); c=mix(c,vec3(.85,.55,.03),smoothstep(-e,e,p.y-.79)*smoothstep(e,-e,p.y-.815)); o=mix(c,vec3(.88),sd*word(vec2(.5-sx*(p.z-.36)/.62,(p.y-.50)/.17),1.)); } return o; }`;
const DENT = `for(int i=0;i<5;i++){ vec3 dv=transformed-uDent[i].xyz; float dk=uDent[i].w*exp(-dot(dv,dv)*2.6); transformed+=normalize(vec3(-uDent[i].x*.8,-.06,-uDent[i].z+.001))*dk*smoothstep(.22,.5,position.y)*(.88+.24*sin(position.x*7.+position.y*9.+position.z*5.)); }`;
const bend_ = (mat, frag, extra = '') => {
  const o = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    o(s);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat; varying vec3 vLP; uniform vec4 uDent[5],uCar;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvMat=aMat; vLP=position; ${DENT} ${extra}`);
    s.fragmentShader = frag(s.fragmentShader);
  };
  return mat;
};
const makeCarMat = (uC) =>
  bend_(
    patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.1 }), {
      key: 'car',
      uniforms: { uPaint: uC.paint, uFin: uC.fin, uSun: U.sunDir, uLight: uC.light, uLit: uC.lit, uCar: uC.car, uDirt: uC.dirt, uDent: uC.dent, uAtl: atlas() },
      pars: CAR_PARS,
      map: `ek=floor(vMat.w); cao=clamp((vMat.w-ek-.05)/.9,0.,1.); vec3 lp=vLP; vec3 pc=uPaint; if(uCar.y>.5&&vMat.z>.5) pc=livery(lp);
      vec3 fq=lp*900.; float nearK=smoothstep(1.1,.3,max(length(fwidth(lp))*900.,.3)); pc*=1.+(h21(floor(fq.xy)+floor(fq.z)*7.31)-.5)*.16*uFin.z*nearK*vMat.z;
      diffuseColor.rgb*=mix(vec3(1.),pc,vMat.z);
      // road dust gathers low down, scratches and soot come with damage
      float gr=vns(lp.zy*vec2(2.2,5.)+lp.x*3.+uCar.w*40.),low=smoothstep(.70,.16,lp.y)*(.25+.75*gr)*(.25+.5*fract(uCar.w*7.3)); cdirt=clamp(low*step(uCar.z,1.5)+uDirt*vns(lp.xz*3.+lp.y*5.),0.,1.)*max(vMat.z,.55*step(ek,.5)*step(.012,vColor.r));`,
      rough: `roughnessFactor=mix(vMat.x,uFin.y,vMat.z)+cdirt*.45; metalnessFactor=mix(vMat.y,uFin.x,vMat.z)*(1.-cdirt);
      if(ek==9.){ vec2 q=lp.xy*vec2(46.,62.); float w=max(fwidth(q.x),fwidth(q.y)),d=min(abs(fract(q.x+q.y)-.5),abs(fract(q.x-q.y)-.5)); diffuseColor.rgb=mix(vec3(.0015),vec3(.035),mix(smoothstep(.16,.10,d),.3,smoothstep(.3,.9,w))); }
      float flute=1.; if(ek==2.||(ek>4.5&&ek<7.5)){ vec2 q=lp.xy*vec2(70.,95.); float w=max(fwidth(q.x),fwidth(q.y)); flute=mix(.45+1.1*sin(3.14*fract(q.x))*sin(3.14*fract(q.y)),1.,smoothstep(.25,.7,w)); diffuseColor.rgb*=flute; }
      if(ek==13.) diffuseColor.rgb=(.5+.45*cos(6.28*(uCar.w*5.+vec3(0.,.33,.67))))*.45;`,
      emis: `{ vec3 R=vec3(1.,.016,.010); if(ek==1.) totalEmissiveRadiance+=vec3(1.,.96,.88)*uLight.x; else if(ek==2.) totalEmissiveRadiance+=R*uLight.y*flute; else if(ek==3.) totalEmissiveRadiance+=vec3(1.,.02,.02)*uLight.z; else if(ek==4.) totalEmissiveRadiance+=vec3(.02,.12,1.)*uLight.w; else if(ek==5.) totalEmissiveRadiance+=R*(uLit.z+uLight.y*.35)*flute; else if(ek==6.) totalEmissiveRadiance+=vec3(1.,.30,.012)*(lp.x>0.?uLit.x:uLit.y)*flute; else if(ek==7.) totalEmissiveRadiance+=vec3(.9,.95,1.)*uLit.w*flute; else if(ek==8.) totalEmissiveRadiance+=vec3(.86,.93,1.)*step(.01,uLight.x)*(1.1+1.3*uNight); else if(ek==12.) totalEmissiveRadiance+=vec3(1.,.72,.16)*uNight*.8; }`,
      // lacquer: a sharp reflection over the softer base coat, plus the sun's own glint
      end: `{ vec3 cv=normalize(vViewPosition); float nv=saturate(dot(normal,cv)),cF=(.045+.955*pow(1.-nv,5.))*max(vMat.z,.0)*(1.-cdirt*.85);
      #ifdef USE_ENVMAP
      outgoingLight=outgoingLight*(1.-cF)+getIBLRadiance(cv,normal,.03)*cF*cao*(1.-.6*uNight);
      #endif
      vec3 sv=normalize((viewMatrix*vec4(uSun,0.)).xyz); float nh=saturate(dot(normal,normalize(cv+sv))),lit=clamp(dot(reflectedLight.directDiffuse,vec3(1.))/(dot(diffuseColor.rgb,vec3(1.))*(1.-metalnessFactor)*1.2+.004),0.,1.); outgoingLight+=vec3(1.,.93,.82)*lit*(1.-uNight)*vMat.z*(1.-cdirt)*(pow(nh,1400.)*9.+pow(nh,90.)*.12); }`,
    }),
    (f) =>
      f
        .replace(
          '#include <color_fragment>',
          `if(ek==10.){ vec2 u=vColor.rg; vec2 q=uCar.x<99.5?vec2((mod(uCar.x,4.)+u.x)*.25,1.-(floor(uCar.x*.25)+1.-u.y)*.0625):vec2((uCar.x-100.+u.x)*.125,1.-(704.+(1.-u.y)*96.)/1024.); diffuseColor.rgb=texture2D(uAtl,q).rgb*.8+.004; } else diffuseColor.rgb*=vColor.rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.17,.135,.10),vec3(.03),uDirt),cdirt*.75);`,
        )
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=cao; reflectedLight.indirectSpecular*=cao*cao*(1.-.75*uNight); reflectedLight.directDiffuse*=.45+.55*cao; reflectedLight.directSpecular*=cao;'),
    // the driver folds away to nothing unless someone is driving
    'if(uCar.z<.5&&((aMat.w>=11.&&aMat.w<12.)||aMat.w>=13.)) transformed=vec3(0.,.6,0.);',
  );
// tinted glass you can see into: reflections keep their full strength however clear the pane is
const makeGlassMat = (uC) =>
  bend_(
    patch(new THREE.MeshStandardMaterial({ color: 0x0b0e10, roughness: 0.03, metalness: 0, transparent: true, envMapIntensity: 1.2, depthWrite: false }), {
      key: 'carglass',
      uniforms: { uDent: uC.dent, uCar: uC.car },
      pars: 'varying vec4 vMat; varying vec3 vLP;',
      end: `{ float fg=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.); diffuseColor.a=mix(vMat.x,.95,fg); outgoingLight=totalDiffuse+totalSpecular*(1.9-1.2*uNight)/max(diffuseColor.a,.05); }`,
    }),
    (f) => f,
  );
const MODELS = {};
function roleGeo(meshes, keepGlass) {
  const op = [],
    gl = [];
  for (const m of meshes) {
    const role = m.material.name.replace(/\.\d+$/, ''),
      r = ROLE[role] || ROLE.black,
      g = new THREE.BufferGeometry(),
      P = m.geometry.attributes.position,
      N = m.geometry.attributes.normal,
      A = m.geometry.attributes.color,
      n = P.count,
      a = new Float32Array(n * 4);
    g.setAttribute('position', P.clone());
    g.setAttribute('normal', N.clone());
    g.setIndex(m.geometry.index.clone());
    if (keepGlass && (role === 'glass' || role === 'cover')) {
      // screens are clearer than the tinted side and rear windows
      for (let i = 0; i < n; i++) a[i * 4] = role === 'cover' ? 0.05 : N.getZ(i) > 0.3 ? 0.3 : 0.56;
      g.setAttribute('aMat', new THREE.BufferAttribute(a, 4));
      gl.push(g);
      continue;
    }
    if (role === 'cover') continue;
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      c.set(r.slice(0, 3), i * 3);
      a.set(r.slice(3), i * 4);
      a[i * 4 + 3] += 0.05 + 0.9 * (A ? A.getX(i) : 1);
    }
    if (role === 'plate')
      // lettering coordinates travel in the colour: each plate is read from outside the car
      for (const s of [1, -1]) {
        const I = [...Array(n).keys()].filter((i) => P.getZ(i) * s > 0),
          X = I.map((i) => P.getX(i)),
          Y = I.map((i) => P.getY(i)),
          x0 = Math.min(...X),
          y0 = Math.min(...Y),
          w = Math.max(...X) - x0,
          h = Math.max(...Y) - y0;
        for (const i of I) c.set([s > 0 ? (P.getX(i) - x0) / w : 1 - (P.getX(i) - x0) / w, (P.getY(i) - y0) / h, 0], i * 3);
      }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(a, 4));
    op.push(g);
  }
  return [mergeGeometries(op), gl.length ? mergeGeometries(gl) : null];
}
const meshesOf = (o) => {
  const l = [];
  o?.traverse((m) => m.isMesh && l.push(m));
  return l;
};
// the detailed model carries the simple one behind it, to cast the shadow with
function withShadow(hi, low) {
  const g = mergeGeometries([hi, low]);
  g.userData = { n: hi.index.count, s: low.index.count };
  g.setDrawRange(0, hi.index.count);
  g.boundingSphere = low.boundingSphere;
  return g;
}
const shadowOn = function () {
    const g = this.geometry;
    g.setDrawRange(g.userData.n, g.userData.s);
  },
  shadowOff = function () {
    const g = this.geometry;
    g.setDrawRange(0, g.userData.n);
  };
export function prepModel(type, gltf) {
  const s = gltf.scene,
    w = SPECS[type].w,
    K = SPECS[type],
    [body, glass] = roleGeo(meshesOf(s.getObjectByName('Body')), true),
    [low] = roleGeo(meshesOf(s.getObjectByName('BodyLow')), false);
  const [wheel] = roleGeo(meshesOf(s.getObjectByName('Wheel_FL')), false),
    [wl] = roleGeo(meshesOf(s.getObjectByName('WheelLow')), false);
  const lw = (
    K.bike
      ? [
          [0, w.f, w.rad, 0],
          [0, w.r, w.rr, 0],
        ]
      : [
          [w.hw, w.f, w.rad, 0],
          [-w.hw, w.f, w.rad, Math.PI],
          [w.hw, w.r, w.rr, 0],
          [-w.hw, w.r, w.rr, Math.PI],
        ]
  ).map(([x, z, r, a]) =>
    wl
      .clone()
      .scale(1, r / w.rr, r / w.rr)
      .rotateY(a)
      .translate(x, r, z),
  );
  // where the glow of the lamps belongs: the middle of the lamps on one side
  const spot = (role) => {
    const v = [0, 0, 0, 0];
    for (const m of meshesOf(s.getObjectByName('Body'))) {
      if (m.material.name.replace(/\.\d+$/, '') !== role) continue;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) if (P.getX(i) > -0.001) [P.getX(i), P.getY(i), P.getZ(i), 1].forEach((x, k) => (v[k] += x));
    }
    return v[3] ? v.slice(0, 3).map((x) => x / v[3]) : null;
  };
  const lamps = { head: spot('lamp'), tail: spot('brake') || spot('tail') };
  const build = (b, l) => {
    const lowAll = mergeGeometries([l, ...lw]);
    lowAll.computeBoundingSphere();
    return { body: withShadow(b, lowAll), glass, low: lowAll, wheel, lamps };
  };
  MODELS[type] = build(body, low);
  for (const [t, n] of [
    ['police', 'PoliceBar'],
    ['taxi', 'TaxiSign'],
  ]) {
    const [x] = s.getObjectByName(n) ? roleGeo(meshesOf(s.getObjectByName(n)), false) : [];
    if (x) MODELS[t] = build(mergeGeometries([body, x]), mergeGeometries([low, x]));
  }
}
let NID = 1;
const LQ = new THREE.Quaternion(),
  ZA = new THREE.Vector3(0, 0, 1),
  LO = new THREE.Vector3();
function g_lean(g, a, r) {
  LO.set(-Math.sin(a) * r, 0, 0).applyQuaternion(g.quaternion);
  g.position.add(LO);
  g.quaternion.multiply(LQ.setFromAxisAngle(ZA, a));
}
const NODENT = { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) };
export class Vehicle {
  constructor(G, type, x, y, z, yaw, o = {}) {
    this.G = G;
    this.id = NID++;
    const base = type === 'police' || type === 'taxi' ? 'sedan' : type;
    this.type = type;
    this.base = base;
    this.phys = new CarBody(G.R, G.phys, base, x, y, z, yaw);
    const s = (this.spec = this.phys.spec),
      m = MODELS[type];
    this.hero = s.hero;
    this.name = type === 'police' ? 'Kereta Peronda' : type === 'taxi' ? 'Teksi' : s.name;
    this.paint = new THREE.Color(
      o.paint ??
        (type === 'police'
          ? 0xe8e9e8
          : type === 'taxi'
            ? 0x8a1216
            : s.hero
              ? HERO[Math.floor(Math.random() * HERO.length)]
              : PAINTS[Math.floor(Math.random() * PAINTS.length)]),
    );
    this.light = new THREE.Vector4(0, 0, 0, 0);
    this.lit = new THREE.Vector4(0, 0, 0, 0); // left and right indicators, brake, reverse
    this.dirt = 0;
    const n = this.id,
      uC = (this.uC = {
        paint: { value: this.paint },
        fin: { value: finish(this.paint) },
        light: { value: this.light },
        lit: { value: this.lit },
        // number plate, livery, who is at the wheel (0 nobody, 1 driver), a random number for dirt and clothes
        car: {
          value: new THREE.Vector4(
            s.bike ? 100 + (n % 8) : type === 'taxi' ? PLATES + (n % 4) : (n * 7) % PLATES,
            type === 'police' ? 1 : type === 'taxi' ? 2 : 0,
            0,
            (n * 0.618) % 1,
          ),
        },
        dirt: { value: 0 },
        dent: { value: Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, 0, 0)) },
      }),
      carMat = (this.mat = makeCarMat(uC)),
      wheelMat = (this.wheelMat = makeCarMat({ ...uC, dent: NODENT }));
    const g = (this.group = new THREE.Group()),
      mk = (geo, mat, sh) => {
        const q = new THREE.Mesh(geo, mat);
        q.castShadow = sh;
        q.receiveShadow = true;
        return q;
      };
    this.hi = new THREE.Group();
    this.hi.add(mk(m.body, carMat, true));
    this.hi.children[0].onBeforeShadow = shadowOn;
    this.hi.children[0].onAfterShadow = shadowOff;
    if (m.glass) {
      this.glass = mk(m.glass, (this.glassMat = makeGlassMat(uC)), false);
      this.glass.renderOrder = 2;
      this.hi.add(this.glass);
    }
    this.low = mk(m.low, carMat, true);
    this.hi.children.forEach((c) => (c.position.y = -s.w.rad));
    this.low.position.y = -s.w.rad;
    this.wn = s.bike ? [0, 2] : [0, 1, 2, 3];
    this.wheels = this.wn.map((i) => {
      const w = mk(m.wheel, wheelMat, false),
        rr = i < 2 ? s.w.rad / s.w.rr : 1;
      w.scale.set(1, rr, rr);
      this.hi.add(w);
      return w;
    });
    g.add(this.hi, this.low);
    G.scene.add(g);
    this.driver = o.driver || null;
    this.ctl = { t: 0, s: 0, h: false };
    this.health = 100;
    this.q = [];
    this.stuck = 0;
    this.pos = new THREE.Vector3(x, y, z);
    this.prev = null;
    this.cur = null;
    this.age = 0;
    this.parked = o.parked || null;
    this.vel = new THREE.Vector3();
    this.sync(1);
    this.sync(1);
  }
  get speed() {
    return this.phys.speed;
  }
  get fwd() {
    return this.phys.fwd || { x: 0, z: 1 };
  }
  // settled kerbside cars become static until something fast comes near
  rest(on) {
    if (on === !!this.frozen) return;
    this.frozen = on;
    this.phys.body.setBodyType(on ? this.G.R.RigidBodyType.Fixed : this.G.R.RigidBodyType.Dynamic, true);
    this.prev = this.cur;
  }
  step(dt) {
    if (this.parked && !this.driver && !this.touched) {
      if (this.frozen) {
        let w = false;
        for (const o of this.G.traffic.list)
          if (o !== this && !o.frozen && Math.abs(o.speed) > 1) {
            const dx = o.pos.x - this.pos.x,
              dz = o.pos.z - this.pos.z,
              r = o.driver === 'player' ? 14 : 7;
            if (dx * dx + dz * dz < r * r && (o.driver === 'player' || o.siren || o.ai?.panic)) {
              w = true;
              break;
            }
          }
        if (!w) return;
        this.rest(false);
        this.quiet = 0;
      } else {
        // a car standing on its springs still reports about 0.15 m/s
        this.quiet = Math.hypot(this.vel.x, this.vel.y, this.vel.z) < 0.2 ? (this.quiet || 0) + dt : 0;
        if (this.quiet > 0.8) {
          this.rest(true);
          return;
        }
      }
    } else if (this.frozen) this.rest(false);
    this.phys.update(dt, this.health > 0 ? this.ctl.t : 0, this.ctl.s, this.ctl.h);
    const b = this.phys.body,
      t = b.translation(),
      r = b.rotation();
    this.prev = this.cur;
    this.cur = { x: t.x, y: t.y, z: t.z, r: new THREE.Quaternion(r.x, r.y, r.z, r.w) };
    this.prev ||= this.cur;
    const l = b.linvel();
    const dv = Math.hypot(l.x - this.vel.x, l.z - this.vel.z);
    this.last = this.last ? this.last.copy(this.vel) : this.vel.clone();
    this.vel.set(l.x, l.y, l.z);
    if (dv > 3.2 && this.age > 1) this.crash(dv);
    this.age += dt;
    this.rot = (this.rot || 0) + (this.speed * dt) / this.spec.w.rr;
  }
  // push the bodywork in at a world position
  dent(at, depth) {
    if (this.spec.bike) return;
    const D = this.uC.dent.value,
      q = this.group.quaternion.clone().invert(),
      l = new THREE.Vector3(at.x - this.pos.x, at.y - this.pos.y, at.z - this.pos.z).applyQuaternion(q),
      h = this.spec.half;
    l.set(
      THREE.MathUtils.clamp(l.x, -h[0], h[0]),
      this.spec.w.rad + THREE.MathUtils.clamp(l.y, 0, 0.5),
      THREE.MathUtils.clamp(l.z, -h[2], h[2]),
    );
    let s = D.find((d) => d.w > 0 && Math.hypot(d.x - l.x, d.z - l.z) < 0.6) || D.find((d) => !d.w) || D[Math.floor(Math.random() * 5)];
    s.set(l.x, l.y, l.z, Math.min(0.42, (s.w && Math.hypot(s.x - l.x, s.z - l.z) < 0.6 ? s.w : 0) + depth));
  }
  fixed() {
    for (const d of this.uC.dent.value) d.set(0, 0, 0, 0);
  }
  crash(dv) {
    if (this.spec.bike && this.driver && dv > 6.5) this.G.thrown(this, null, dv);
    this.health = Math.max(0, this.health - (dv - 2) * 1.5 * (this.hero ? 0.8 : 1) * (1 - 0.22 * (this.mods?.armor || 0)));
    this.dirt = Math.min(1, (100 - this.health) / 90);
    const v = this.last || this.vel,
      sp = Math.hypot(v.x, v.z),
      f = this.fwd,
      k = sp > 2 ? [v.x / sp, v.z / sp] : [-f.x, -f.z],
      L = Math.abs(k[0] * f.x + k[1] * f.z) > 0.6 ? this.spec.half[2] : this.spec.half[0];
    this.dent(
      {
        x: this.pos.x + k[0] * L + (Math.random() - 0.5) * 0.9 * f.z,
        y: this.pos.y + 0.2,
        z: this.pos.z + k[1] * L - (Math.random() - 0.5) * 0.9 * f.x,
      },
      Math.min(0.3, dv * 0.02),
    );
    this.G.onCrash(this, dv);
  }
  sync(a) {
    const c = this.cur,
      p = this.prev;
    if (c) {
      const g = this.group;
      g.position.set(p.x + (c.x - p.x) * a, p.y + (c.y - p.y) * a, p.z + (c.z - p.z) * a);
      g.quaternion.copy(p.r).slerp(c.r, a);
    } else this.group.position.copy(this.pos);
    if (this.spec.bike) {
      const v = Math.abs(this.speed),
        want = this.driver ? -Math.max(-0.72, Math.min(0.72, this.phys.steer * v * v * 0.055)) : 0.16;
      this.lean = (this.lean || 0) + (want - (this.lean || 0)) * 0.12;
      g_lean(this.group, this.lean, this.spec.w.rad);
    }
    this.pos.copy(this.group.position);
    const s = this.spec.w,
      bk = this.spec.bike;
    this.wheels.forEach((w, n) => {
      const i = this.wn[n],
        L = this.phys.v.wheelSuspensionLength(i) ?? 0.2,
        h = this.phys.v.wheelChassisConnectionPointCs(i);
      w.position.set(bk ? 0 : h.x, h.y - L, h.z);
      const left = i % 2 === 0;
      w.rotation.set(0, 0, 0);
      w.rotation.order = 'YXZ';
      w.rotation.y = (left ? 0 : Math.PI) + (i < 2 ? this.phys.steer : 0);
      w.rotation.x = (left ? 1 : -1) * this.rot || 0;
    });
  }
  view(cam, night, t) {
    const d = cam.distanceTo(this.pos),
      hi = d < (this.driver === 'player' ? 60 : this.G.q.carHi);
    this.hi.visible = hi;
    this.low.visible = !hi;
    const on = this.driver && this.health > 0,
      b = on && this.phys.braking,
      dark = night > 0.25,
      side = on ? this.turning(t) : 0,
      blink = (t * 1.45 + this.id * 0.37) % 1 < 0.5 ? 1.7 : 0;
    this.uC.dirt.value = this.dirt;
    this.uC.car.value.z = this.driver === 'npc' && this.health > 0 ? 1 : 0;
    this.light.x = on ? (dark ? 4.2 : 0.02) : 0;
    this.light.y = (on && dark ? 0.55 : 0) + (b ? (this.hero ? 1.6 : 0.5) : 0);
    this.lit.set(side > 0 ? blink : 0, side < 0 ? blink : 0, b ? 1.7 : 0, on && this.speed < -0.3 ? 1.3 : 0);
    const f = this.siren ? (t * 5) % 1 : 0;
    this.light.z = this.siren && f < 0.5 ? 7 : 0.05;
    this.light.w = this.siren && f >= 0.5 ? 7 : 0.05;
  }
  // which way the car is about to turn: 1 left, -1 right
  turning(t) {
    if (t - (this.tt || 0) < 0.4 && t >= this.tt) return this.side || 0;
    this.tt = t;
    if (this.driver === 'player') {
      const s = this.phys.steer;
      return (this.side = Math.abs(s) > 0.28 && Math.abs(this.speed) < 13 ? Math.sign(s) : 0);
    }
    const f = this.fwd,
      i = this.q.findIndex((w) => w.slow);
    if (this.siren || i < 0) return (this.side = 0);
    const a = this.q[i];
    let e = a;
    for (let k = i; k < this.q.length && this.q[k].slow; k++) e = this.q[k];
    if (Math.hypot(a.x - this.pos.x, a.z - this.pos.z) > 26) return (this.side = 0);
    const x = (e.x - this.pos.x) * f.z - (e.z - this.pos.z) * f.x;
    return (this.side = Math.abs(x) > 1.6 ? Math.sign(x) : this.side || 0);
  }
  remove() {
    this.G.scene.remove(this.group);
    this.mat.dispose();
    this.wheelMat.dispose();
    this.glassMat?.dispose();
    this.phys.remove();
    if (this.rider) this.rider.remove();
    this.dead = true;
  }
}
// the street mix: mostly small hatchbacks, compact saloons and motorbikes
const MIX = [
  ['bike', 0.15],
  ['hatch', 0.3],
  ['sedan', 0.2],
  ['boxy', 0.09],
  ['suv', 0.08],
  ['van', 0.06],
  ['pickup', 0.05],
  ['taxi', 0.04],
  ['coupe', 0.02],
];
function mix(r, k) {
  for (const [t, p] of MIX) if ((r -= p) < 0) return t;
  return ['concept', 'offroad', 'hypercar'][Math.floor(k * 3)];
}
// halos round lamps at night and the patch of light each car throws on the road, all in two draws
class Glow {
  constructor(G) {
    const mk = (geo, n, vs, fs, order, blending = THREE.AdditiveBlending) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = geo.index;
      g.setAttribute('position', geo.attributes.position);
      const A = ['iP', 'iC', 'iD'].map((k) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(k, a);
        return a;
      });
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, vertexShader: 'attribute vec4 iP,iC,iD; varying vec2 u; varying vec3 c; ' + vs, fragmentShader: 'varying vec2 u; varying vec3 c; ' + fs }),
      );
      m.frustumCulled = false;
      m.renderOrder = order;
      G.scene.add(m);
      return { m, g, A, n: 0, max: n };
    };
    this.G = G;
    this.halo = mk(
      new THREE.PlaneGeometry(2, 2),
      200,
      'void main(){ u=position.xy; vec3 to=cameraPosition-iP.xyz; float d=length(to),f=smoothstep(.0,.85,dot(to/d,iD.xyz)); c=iC.rgb*f*exp(-d*.004); vec4 v=viewMatrix*vec4(iP.xyz+to/d*min(.35,d*.5),1.); v.xy+=position.xy*iP.w*(.5+.5*f)*(1.+d*.012); gl_Position=projectionMatrix*v; }',
      'void main(){ float r=length(u); if(r>1.) discard; float a=pow(1.-r,3.)*.55+pow(max(0.,1.-r*3.2),2.)*.9; gl_FragColor=vec4(c*a,1.); }',
      6,
    );
    this.pool = mk(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      40,
      'void main(){ u=vec2(position.x,-position.z); c=iC.rgb; vec3 p=iP.xyz+vec3(iD.z,0.,-iD.x)*position.x*iD.w+vec3(iD.x,0.,iD.z)*(-position.z)*iP.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      'void main(){ float y=u.y*.5+.5,w=.30+.62*y; float a=smoothstep(w,w*.25,abs(abs(u.x)-.20*(1.-y)-.06))*smoothstep(0.,.10,y)*pow(1.-y,1.6)*smoothstep(1.,.86,abs(u.x)); gl_FragColor=vec4(c*a,1.); }',
      1,
    );
    // what little light gets under a car, darkest between the wheels
    this.shade = mk(
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      60,
      'void main(){ u=vec2(position.x,-position.z); c=iC.rgb; vec3 p=iP.xyz+vec3(iD.z,0.,-iD.x)*position.x*iD.w+vec3(iD.x,0.,iD.z)*(-position.z)*iP.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
      'void main(){ vec2 q=max(abs(u)*vec2(1.,c.y)-vec2(1.,c.y)+c.x,0.); float r=length(q)/c.x; gl_FragColor=vec4(0.,0.,0.,.80*pow(1.-smoothstep(0.,1.,r),1.4)); }',
      1,
      THREE.NormalBlending,
    );
  }
  put(k, x, y, z, w, r, g, b, dx, dy, dz, dw = 0) {
    if (k.n >= k.max) return;
    k.A[0].setXYZW(k.n, x, y, z, w);
    k.A[1].setXYZW(k.n, r, g, b, 1);
    k.A[2].setXYZW(k.n++, dx, dy, dz, dw);
  }
  frame(list) {
    const { halo: H, pool: P, shade: S } = this,
      N = U.night.value;
    H.n = P.n = S.n = 0;
    for (const v of list) {
      const c = this.G.focus,
        D = Math.hypot(v.pos.x - c.x, v.pos.z - c.z);
      GF.set(0, 1, 0).applyQuaternion(v.group.quaternion);
      if (D < 90 && GF.y > 0.95 && Math.abs(v.pos.y - v.spec.w.rad) < 0.25) {
        const h = v.spec.half,
          w = v.spec.bike ? 0.34 : h[0] + 0.24,
          l = h[2] + 0.26,
          y = v.pos.y - v.spec.w.rad + 0.032;
        GF.set(0, 0, 1).applyQuaternion(v.group.quaternion);
        this.put(S, v.pos.x, y, v.pos.z, l, 0.62, l / w, 0, GF.x, 0, GF.z, w);
      }
      if (!v.driver || v.health <= 0) continue;
      if (D > 190) continue;
      const s = v.spec,
        g = v.group,
        L = s.half[2],
        W = s.bike ? 0 : s.half[0] * 0.74,
        on = N > 0.25,
        f = GF.set(0, 0, 1).applyQuaternion(g.quaternion),
        y = (s.bike ? 0.93 : s.h * 0.31 + 0.17) - s.w.rad,
        { head, tail } = MODELS[v.type].lamps,
        lamp = (x, h, z, w, r, gg, b, k) => {
          GP.set(x, h, z).applyQuaternion(g.quaternion).add(g.position);
          this.put(H, GP.x, GP.y, GP.z, w, r, gg, b, f.x * k, f.y * k, f.z * k);
        };
      for (const q of s.bike ? [0] : [1, -1]) {
        if (on) head && !s.bike ? lamp(q * head[0], head[1] - s.w.rad, head[2] + 0.05, 0.42, 1.2 * N, 1.12 * N, 0.96 * N, 1) : lamp(q * W, y, L, 0.42, 1.2 * N, 1.12 * N, 0.96 * N, 1);
        const br = v.lit.z > 0 ? 0.8 : 0;
        if (on || br) {
          const r = (0.35 + br) * (0.25 + 0.75 * N);
          tail && !s.bike ? lamp(q * tail[0], tail[1] - s.w.rad, tail[2] - 0.04, 0.4, r, 0.008, 0.004, -1) : lamp(q * W, y - 0.13, -L, 0.4, r, 0.008, 0.004, -1);
        }
        const t = q > 0 ? v.lit.x : q < 0 ? v.lit.y : 0;
        if (t && N > 0.1) for (const k of [1, -1]) {
          const m = k > 0 ? head : tail;
          m && !s.bike ? lamp(q * (m[0] + 0.06), m[1] - s.w.rad, m[2], 0.35, 0.8 * N, 0.26 * N, 0.01, k) : lamp(q * (W + 0.1), y, L * k, 0.35, 0.8 * N, 0.26 * N, 0.01, k);
        }
      }
      if (v.siren) {
        const r = v.light.z > 1;
        GP.set(r ? 0.33 : -0.33, 1.52 - s.w.rad, -0.36).applyQuaternion(g.quaternion).add(g.position);
        const k = 0.35 + 0.65 * N;
        for (const d of [1, -1]) this.put(H, GP.x, GP.y, GP.z, 0.95, r ? 1.9 * k : 0.03, 0.05 * k, r ? 0.03 : 2.2 * k, f.x * d, 0.5, f.z * d);
      }
      if (on && v.driver !== 'player' && D < 85) this.put(P, v.pos.x + f.x * (L + 5.6), v.pos.y - s.w.rad + 0.045, v.pos.z + f.z * (L + 5.6), 5.6, 0.3 * N, 0.27 * N, 0.21 * N, f.x, 0, f.z, s.bike ? 1.5 : 2.6);
    }
    for (const k of [H, P, S]) {
      k.g.instanceCount = k.n;
      k.m.visible = k.n > 0;
      if (k.n) for (const a of k.A) a.needsUpdate = true;
    }
  }
}
const GP = new THREE.Vector3(),
  GF = new THREE.Vector3();
// ---------------- AI driving along the lanes of the real streets ----------------
const heading = (q) => Math.atan2(q.fx, q.fz),
  bend = (a, b) => Math.atan2(a.fx * b.fz - a.fz * b.fx, a.fx * b.fx + a.fz * b.fz); // below zero is a left turn
export class Traffic {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.max = G.q.traffic;
    this.pk = new Map();
    this.t = 0;
    this.glow = new Glow(G);
  }
  // extend a car's queue of way-points to the end of its road and through the next junction
  extend(v) {
    const a = v.ai,
      arc = a.arc,
      end = arc.len - arc.t1;
    for (let s = a.s0 ?? arc.t0; s < end - 2; s += 7) v.q.push(city.lanePt(arc, a.lane, s));
    a.s0 = undefined;
    const A = city.lanePt(arc, a.lane, end);
    v.q.push({ x: A.x, z: A.z, stop: arc });
    const opts = city.next(arc);
    let n;
    if (a.target) {
      // chasing: whichever road leads there soonest
      const D = this.field(a.target());
      n = opts.reduce((x, y) => (y.len + D[y.b] < x.len + D[x.b] ? y : x));
    } else {
      const w = opts.map((o) => 0.35 + Math.max(0, Math.cos(bend(A, o.path.at(o.t0))))),
        k = w.reduce((x, y) => x + y, 0);
      let r = Math.random() * k;
      n = opts[w.findIndex((x) => (r -= x) <= 0)] || opts[0];
    }
    const start = n.path.at(n.t0),
      turn = bend(A, start),
      lane = Math.max(0, turn < -0.6 ? 0 : turn > 0.6 ? n.lanes - 1 : Math.min(a.lane, n.lanes - 1)),
      B = city.lanePt(n, lane, n.t0),
      den = A.fx * B.fz - A.fz * B.fx,
      gap = Math.hypot(B.x - A.x, B.z - A.z);
    if (gap > 1.5) {
      // a curve that leaves along one lane and joins along the other
      const k = Math.abs(den) > 0.25 ? ((B.x - A.x) * B.fz - (B.z - A.z) * B.fx) / den : gap / 2,
        t = Math.min(gap, Math.max(0, k)),
        C = n === arc.twin ? { x: (A.x + B.x) / 2 + A.fx * 7, z: (A.z + B.z) / 2 + A.fz * 7 } : { x: A.x + A.fx * t, z: A.z + A.fz * t },
        m = Math.max(2, Math.ceil(gap / 3.5));
      for (let i = 1; i <= m; i++) {
        const q = i / m,
          u = 1 - q;
        v.q.push({ x: u * u * A.x + 2 * u * q * C.x + q * q * B.x, z: u * u * A.z + 2 * u * q * C.z + q * q * B.z, slow: Math.abs(turn) > 0.45 });
      }
    }
    a.arc = n;
    a.lane = lane;
  }
  // driving distance from every junction to a place, shared by all the cars going there
  field(T) {
    // every destination keeps its own answer for a little while
    const M = (this.fl ||= new Map()),
      k = T.k || 'player',
      F = M.get(k),
      now = this.G.world.t;
    if (F && now - F.t < 1.2) return F.D;
    if (M.size > 24) M.clear();
    const q = city.nearest(T.x, T.z),
      D = new Float64Array(city.nodes.length).fill(1e9),
      into = (this.into ||= city.nodes.map((_, n) => city.arcs.filter((a) => a.b === n))),
      open = [q.e.a];
    D[q.e.a] = q.s;
    if (q.e.k) ((D[q.e.b] = q.e.path.len - q.s), open.push(q.e.b));
    while (open.length) {
      const n = open.shift();
      for (const a of into[n]) if (D[n] + a.len < D[a.a] - 0.01) ((D[a.a] = D[n] + a.len), open.push(a.a));
    }
    M.set(k, { t: now, D });
    return D;
  }
  spawn(type, arc, lane, s, ai = {}) {
    const p = city.lanePt(arc, lane, s);
    for (const v of this.list) if (Math.hypot(v.pos.x - p.x, v.pos.z - p.z) < 11) return null;
    const v = new Vehicle(this.G, type, p.x, 0.05, p.z, heading(p), { driver: 'npc' });
    v.ai = { arc, lane, s0: s + 5, cruise: (arc.e.r ? 11 : 7.5) + Math.random() * 3, ...ai };
    this.extend(v);
    this.mount(v);
    v.phys.body.setLinvel({ x: p.fx * 6, y: 0, z: p.fz * 6 }, true);
    this.list.push(v);
    return v;
  }
  // make room for a car that has to stand in one exact place
  clear(x, z, r = 5.5) {
    const G = this.G;
    for (const v of [...this.list])
      if (v !== G.player.car && Math.hypot(v.pos.x - x, v.pos.z - z) < r) {
        if (v.parked) this.pk.delete(v.parked);
        v.remove();
        this.list.splice(this.list.indexOf(v), 1);
        if (v === G.gift) G.gift = null;
      }
  }
  mount(v) {
    if (v.spec.bike) {
      v.rider = new Human(this.G, PEDS[Math.floor(Math.random() * PEDS.length)]);
      v.rider.seat(v);
    }
  }
  randomSpawn(minD, maxD, type, ai) {
    const c = this.G.focus,
      L = city.around(c.x, c.z, maxD);
    if (!L.length) return null;
    for (let n = 0; n < 16; n++) {
      const e = L[Math.floor(Math.random() * L.length)],
        arc = e.bw && Math.random() < 0.5 ? e.bw : e.fw,
        a = arc.t0 + 3,
        b = arc.len - arc.t1 - 7;
      if (b < a || (!e.r && Math.random() < 0.35)) continue;
      const s = a + Math.random() * (b - a),
        lane = Math.floor(Math.random() * arc.lanes),
        p = city.lanePt(arc, lane, s),
        D = Math.hypot(p.x - c.x, p.z - c.z);
      if (D < minD || D > maxD || (D < 120 && !this.G.hidden(p.x, p.z))) continue;
      return this.spawn(type || this.pick(), arc, lane, s, ai);
    }
    return null;
  }
  pick() {
    return mix(Math.random(), Math.random());
  }
  parkedUpdate() {
    // the same cars always stand in the same bays
    const c = this.G.focus,
      want = [];
    for (const w of this.G.world.bays) {
      const D = Math.hypot(w.x - c.x, w.z - c.z);
      if (D < 105) want.push({ ...w, D });
    }
    want.sort((a, b) => a.D - b.D);
    const keep = new Set(want.slice(0, this.G.q.parked).map((w) => w.key));
    for (const [k, v] of this.pk)
      if (v && !keep.has(k)) {
        if (v.driver || v.touched) continue;
        v.remove();
        this.list.splice(this.list.indexOf(v), 1);
        this.pk.delete(k);
      }
    let n = 0;
    for (const w of want.slice(0, this.G.q.parked)) {
      if (this.pk.has(w.key) || n > 2) continue;
      if (this.list.some((v) => Math.hypot(v.pos.x - w.x, v.pos.z - w.z) < 5)) continue;
      const T = mix(w.b, (w.b * 1e4) % 1);
      const v = new Vehicle(this.G, T, w.x, 0.05, w.z, w.yaw, {
        parked: w.key,
        paint: SPECS[T]?.hero ? HERO[Math.floor(w.b * 1e5) % HERO.length] : PAINTS[Math.floor(w.b * 1e5) % PAINTS.length],
      });
      this.pk.set(w.key, v);
      this.list.push(v);
      n++;
    }
  }
  // side streets wait for whoever is already coming along the main road
  giveWay(v, arc) {
    if (arc.e.r || !city.at[arc.b].some((e) => e.r) || (v.held || 0) > 7) return false;
    const [x, z] = city.nodes[arc.b];
    for (const o of this.list)
      if (o !== v && Math.abs(o.speed) > 2 && !o.parked) {
        const dx = x - o.pos.x,
          dz = z - o.pos.z,
          d = Math.hypot(dx, dz);
        if (d < 9 + o.speed * 1.5 && (d < 7 || (dx * o.fwd.x + dz * o.fwd.z) / d > 0.7) && Math.abs(o.fwd.x * v.fwd.x + o.fwd.z * v.fwd.z) < 0.8) {
          v.held = (v.held || 0) + 1 / 60;
          return true;
        }
      }
    v.held = Math.max(0, (v.held || 0) - 1 / 240);
    return false;
  }
  drive(v, dt) {
    const G = this.G,
      a = v.ai,
      p = v.pos,
      f = v.fwd,
      sp = v.speed,
      c = v.ctl;
    if (!a || v.health <= 0 || v.argue) {
      c.t = 0;
      c.s = 0;
      c.h = true;
      return;
    }
    let block = null,
      bw = 1e9;
    const dg = v.dodge;
    while (
      v.q.length &&
      (() => {
        const w = v.q[0],
          dx = w.x - p.x,
          dz = w.z - p.z;
        return dx * dx + dz * dz < 9 || (dx * f.x + dz * f.z < 0 && dx * dx + dz * dz < 200);
      })()
    )
      v.q.shift();
    if (v.q.length < 14) this.extend(v);
    let tgt = v.q[0],
      want = a.cruise,
      cop = a.cop;
    const T = cop && a.target(),
      Dt = T ? Math.hypot(T.x - p.x, T.z - p.z) : 1e9;
    let look = 4.5 + Math.abs(sp) * 0.55,
      acc = 0,
      lx = p.x,
      lz = p.z;
    for (const w of v.q) {
      acc += Math.hypot(w.x - lx, w.z - lz);
      lx = w.x;
      lz = w.z;
      tgt = w;
      if (w.slow && acc < 7 + sp * 1.4) want = Math.min(want, cop ? 11 : 6);
      if (acc > look) break;
    }
    if (cop && Dt < 42) {
      tgt = { x: T.x + T.vx * 0.35, z: T.z + T.vz * 0.35 };
      want = Dt < 9 && T.v < 3 ? 0 : Math.max(9, T.v + 7);
    }
    if (!cop && !a.panic) {
      let s = 0,
        qx = p.x,
        qz = p.z;
      for (const w of v.q) {
        s += Math.hypot(w.x - qx, w.z - qz);
        qx = w.x;
        qz = w.z;
        if (s > 45) break;
        if (w.stop !== undefined) {
          const g = city.light(w.stop, G.world.t);
          if (g === 'r' || (g === 'a' && s > sp * 1.3) || (g === 'g' && !w.stop.sig && s < 16 && this.giveWay(v, w.stop)))
            want = Math.min(want, Math.max(0, (s - 4.4) * 0.55));
          if (s > 3) break;
        }
      }
    }
    if (!(cop && Dt < 42)) {
      const R = 7 + Math.max(0, sp) * 1.25,
        chk = (x, z, r, o) => {
          if (dg && dg.o === o) return;
          const dx = x - p.x,
            dz = z - p.z,
            al = dx * f.x + dz * f.z;
          if (al < 0.5 || al > R + 4) return;
          if (Math.abs(dx * f.z - dz * f.x) < r) {
            const w = Math.max(0, (al - 6.2) * 0.75);
            if (w < bw) {
              bw = w;
              block = o;
            }
            want = Math.min(want, w);
          }
        };
      for (const o of this.list) if (o !== v) chk(o.pos.x, o.pos.z, a.panic || dg ? 1.3 : 1.75, o);
      if (!cop) {
        for (const o of G.people.peds) if (!o.down) chk(o.pos.x, o.pos.z, 1.5, o);
        if (!G.player.car) chk(G.player.pos.x, G.player.pos.z, 1.5, G.player);
      }
    }
    {
      G.life.driver(v, bw < 0.6 ? block : null, dt);
      if (dg && !(cop && Dt < 42)) {
        want = Math.min(want, dg.slow ? 3 : cop ? 9 : 5);
        tgt = { x: tgt.x + f.z * dg.s * 3.1, z: tgt.z - f.x * dg.s * 3.1 };
      }
    }
    const dx = tgt.x - p.x,
      dz = tgt.z - p.z,
      ang = Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z);
    if (want > 1.5 && Math.abs(sp) < 0.6) v.stuck += dt;
    else v.stuck = Math.max(0, v.stuck - dt * 2);
    if (v.stuck > (cop ? 1.6 : 5)) {
      v.rev = cop ? 1.3 : 1.1;
      v.stuck = 0;
      if (!cop && G.near(v.pos, 40)) G.audio.horn(v);
    }
    if (v.rev > 0) {
      v.rev -= dt;
      c.t = -0.8;
      c.s = dg?.back ? 0 : -Math.sign(ang) * 0.8;
      c.h = false;
      return;
    }
    if (Math.abs(ang) > 1.9 && cop && Dt < 42) {
      c.t = sp > 6 ? -0.6 : 0.5;
      c.s = Math.sign(ang);
      c.h = sp > 8;
      return;
    }
    c.s = THREE.MathUtils.clamp(ang * 2.1, -1, 1);
    c.h = false;
    const e = want - sp;
    c.t = want < 0.3 && sp < 1.2 ? (sp > 0.15 ? -0.5 : 0) : THREE.MathUtils.clamp(e * (e > 0 ? 0.25 : 0.3), -1, cop ? 1 : 0.55);
    if (want < 0.3 && Math.abs(sp) < 0.2) c.h = true;
  }
  update(dt) {
    // per frame bookkeeping (not physics)
    const G = this.G,
      c = G.focus;
    this.glow.frame(this.list);
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.35;
      this.parkedUpdate();
      let n = 0;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const v = this.list[i];
        if (v.driver === 'player') continue;
        const D = Math.hypot(v.pos.x - c.x, v.pos.z - c.z);
        if (v.driver === 'npc' && !v.ai?.cop) n++;
        if (
          (D > 230 ||
            ((v.touched || v.health <= 0) && D > 130) ||
            (v.left && !v.driver && D > 40 && G.hidden(v.pos.x, v.pos.z)) ||
            v.pos.y < -8 ||
            (v.phys.flipped > 6 && D > 50)) &&
          !v.keep
        ) {
          if (v.parked) this.pk.delete(v.parked);
          v.remove();
          this.list.splice(i, 1);
        }
      }
      if (n < this.max) this.randomSpawn(this.boot ? 25 : 30, 190);
    }
  }
}
export { MODELS };
