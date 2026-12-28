import * as THREE from 'three';
// uniforms shared by every custom material
export const U = {
  time: { value: 0 },
  night: { value: 0 },
  wet: { value: 0 },
  amb: { value: new THREE.Color(1, 1, 1) },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
};
const NZ = (() => {
  const n = 256,
    d = new Uint8Array(n * n);
  let a = 12345;
  for (let i = 0; i < d.length; i++) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (a >> 16) & 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return { value: t };
})();
const TL = new THREE.TextureLoader(),
  base = 'assets/tex/';
export const aniso = { v: 4 };
export function tex(n, srgb) {
  const t = TL.load(base + n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso.v;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const NOISE = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
uniform sampler2D uNz; float vns(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return textureLod(uNz,(i+f+.5)/256.,0.).r; }
vec3 bumpN(vec3 n, vec3 tn, vec3 vp, vec2 uv){ vec3 q0=dFdx(vp),q1=dFdy(vp); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 q1p=cross(q1,n),q0p=cross(n,q0); vec3 T=q1p*s0.x+q0p*s1.x,B=q1p*s0.y+q0p*s1.y; float d=max(dot(T,T),dot(B,B)); float s=d==0.?0.:inversesqrt(d); return normalize(T*(tn.x*s)+B*(tn.y*s)+n*tn.z); }
`;
// street light, baked over the whole map into one small texture
const LM = { map: { value: null }, box: { value: new THREE.Vector4(0, 0, 1, 1) } };
export function setLampMap(d, w, h, b) {
  const t = new THREE.DataTexture(d, w, h, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  LM.map.value = t;
  LM.box.value.set(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
}
const LAMP = `
uniform sampler2D uLM; uniform vec4 uLB;
vec3 lampLight(vec3 wp, vec3 n){ if(uNight<.01) return vec3(0.); vec2 u=(wp.xz-uLB.xy)/uLB.zw; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) return vec3(0.); float e=textureLod(uLM,u,0.).r; e*=e*1.5+.35; e*=smoothstep(10.5,5.5,wp.y)*(.42+.58*max(0.,n.y)); return vec3(1.,.72,.44)*e*uNight*2.6; }
`;
const WP_V = (s) =>
  s.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec2 vU;').replace(
    '#include <project_vertex>',
    `#include <project_vertex>
  vec4 wpp=vec4(transformed,1.); vec3 wnn=objectNormal;
  #ifdef USE_BATCHING
  wpp=batchingMatrix*wpp; wnn=mat3(batchingMatrix)*wnn;
  #endif
  #ifdef USE_INSTANCING
  wpp=instanceMatrix*wpp; wnn=mat3(instanceMatrix)*wnn;
  #endif
  wpp=modelMatrix*wpp; vWP=wpp.xyz; vWN=normalize(mat3(modelMatrix)*wnn);
  #ifdef HAS_UV
  vU=uv;
  #else
  vU=wpp.xz;
  #endif
  `,
  );
const FR = (s, pars) =>
  s.replace(
    '#include <common>',
    '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec2 vU; uniform float uTime,uNight,uWet; uniform vec3 uAmb;\n' +
      NOISE +
      LAMP +
      pars,
  );
export function patch(mat, { pars = '', map, rough, normal, emis, end, uniforms = {}, uv = false, key }) {
  if (uv) (mat.defines ||= {}).HAS_UV = 1;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNz: NZ, uLM: LM.map, uLB: LM.box, uTime: U.time, uNight: U.night, uWet: U.wet, uAmb: U.amb }, uniforms);
    sh.vertexShader = WP_V(sh.vertexShader);
    let f = FR(sh.fragmentShader, pars);
    if (map) f = f.replace('#include <map_fragment>', map);
    if (key === 'wall' || key === 'trim' || key === 'facade') f = f.replace('#include <color_fragment>', '');
    if (rough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + rough);
    if (normal) f = f.replace('#include <normal_fragment_maps>', normal);
    if (emis) f = f.replace('#include <emissivemap_fragment>', emis);
    if (end) f = f.replace('#include <opaque_fragment>', end + '\n#include <opaque_fragment>');
    f = f.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      { vec3 wnL=normalize((vec4(normal,0.)*viewMatrix).xyz); vec3 lm=lampLight(vWP,wnL); reflectedLight.directDiffuse+=diffuseColor.rgb*(1.-metalnessFactor)*lm; vec3 rv=reflect(normalize(vWP-cameraPosition),wnL); reflectedLight.directSpecular+=lampLight(vWP+rv*4.,rv)*(1.-roughnessFactor)*(1.-roughnessFactor)*.16; }`,
    );
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ---------- roads: worn asphalt with repairs, cracks and puddles; the paint is separate geometry ----------
export function roadMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    key: 'road',
    uniforms: { tA: { value: tex('asphalt_02_diff.webp', true) }, tAn: { value: tex('asphalt_02_nor.webp') }, tC: { value: tex('clean_asphalt_diff.webp', true) } },
    pars: 'uniform sampler2D tA,tAn,tC; float gPud;',
    map: `float big=vns(vWP.xz*.045),mid=vns(vWP.xz*.35);
    vec3 asp=texture2D(tA,vWP.xz*.23).rgb*.60; asp=mix(asp,texture2D(tC,vWP.xz*.11).rgb*.52,smoothstep(.45,.7,big)*.7); asp*=.80+.34*mid;
    vec2 pc=floor(vWP.xz/7.3); if(h21(pc+3.1)>.92){ vec2 pf=fract(vWP.xz/7.3); float e=min(min(pf.x,1.-pf.x),min(pf.y,1.-pf.y)); asp*=mix(1.,.74,smoothstep(.12,.13,e)); }
    float ck=abs(vns(vWP.xz*.9+vns(vWP.xz*3.)*.6)-.5); asp*=1.-.4*smoothstep(.012,.0,ck)*smoothstep(.45,.65,big);
    gPud=uWet*smoothstep(.50,.66,vns(vWP.xz*.16)*.65+mid*.35); diffuseColor.rgb=asp*(1.-.45*uWet);`,
    rough: 'roughnessFactor=mix(mix(.88,.34,uWet*.8),.03,gPud);',
    normal: `float nd=smoothstep(60.,8.,length(vViewPosition)); vec3 tn=texture2D(tAn,vWP.xz*.23).xyz*2.-1.; tn.xy*=.8*nd*(1.-gPud); normal=bumpN(normal,tn,-vViewPosition,vWP.xz);`,
  });
}
export function paintMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.62, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
    key: 'paint',
    map: 'float pw=vns(vWP.xz*2.3)*.6+vns(vWP.xz*.35)*.5; diffuseColor.a=.35+.55*smoothstep(.25,.6,pw); diffuseColor.rgb*=1.-.3*uWet;',
    rough: 'roughnessFactor=mix(.62,.2,uWet);',
  });
}
export function pavingMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'paving',
    uniforms: { tP: { value: tex('concrete_pavers_diff.webp', true) }, tPn: { value: tex('concrete_pavers_nor.webp') } },
    pars: 'uniform sampler2D tP,tPn;',
    map: `float m=vns(vWP.xz*.4),b=vns(vWP.xz*.07); vec3 pv=texture2D(tP,vWP.xz*.62).rgb*mix(vec3(1.02,.95,.86),vec3(1.04,.78,.64),smoothstep(.55,.75,b)); pv*=.80+.3*m; pv*=1.-.3*smoothstep(.80,.84,vns(vWP.xz*4.3))*step(.5,b); diffuseColor.rgb=pv*(1.-.38*uWet);`,
    rough: 'roughnessFactor=mix(.92,.36,uWet);',
    normal: `vec3 tn=texture2D(tPn,vWP.xz*.62).xyz*2.-1.; tn.xy*=.7*smoothstep(50.,6.,length(vViewPosition)); normal=bumpN(normal,tn,-vViewPosition,vWP.xz);`,
  });
}
// back lanes, yards and car parks, grass, and the land past the edge of the map
// how green the open ground is, from layout.js
const GM = { map: { value: null }, box: { value: new THREE.Vector4() } };
export function setGreen(g, b) {
  const t = new THREE.DataTexture(g.d, g.W, g.H, THREE.RedFormat);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  GM.map.value = t; GM.box.value.set(b.x0, b.z0, g.W * 2, g.H * 2);
}
export function yardMaterial(kind) {
  const far = kind === 'far', all = kind === 'green' || far;
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: 'yard' + kind,
    uniforms: { tI: { value: tex('concrete_pavement_diff.webp', true) }, tG: { value: tex('leafy_grass_diff.webp', true) }, tGn: { value: tex('leafy_grass_nor.webp') }, uGM: GM.map, uGB: GM.box },
    pars: 'uniform sampler2D tI,tG,tGn,uGM; uniform vec4 uGB; float gG;',
    // grass: two scales of the scan so it does not repeat, dry and lush patches, worn earth; elsewhere old concrete
    map: `float m=vns(vWP.xz*.4),b=vns(vWP.xz*.05),f=vns(vWP.xz*2.6); vec3 c;
    ${kind === 'lane' ? 'gG=0.;' : all ? 'gG=1.;' : 'gG=smoothstep(.30,.62,texture2D(uGM,(vWP.xz-uGB.xy)/uGB.zw).r+(m-.5)*.45+(f-.5)*.2);'}
    vec3 cc=texture2D(tI,vWP.xz*.34).rgb*vec3(1.05,1.,.92)*${kind === 'lane' ? '.62' : '.74'}*(.70+.4*m); cc*=1.-.3*smoothstep(.5,.75,b);
    ${kind === 'lane' ? '' : `float gd=length(vWP-cameraPosition); vec3 g0=texture2D(tG,vWP.xz*.27).rgb,g1=texture2D(tG,vWP.zx*.061+.37).rgb; vec3 g=mix(g0,g1,.35+.4*smoothstep(12.,70.,gd));
    float dr=vns(vWP.xz*.021+4.)*.6+vns(vWP.xz*.17+9.)*.4; g*=mix(vec3(.50,.74,.30),vec3(1.02,.95,.50),smoothstep(.35,.75,dr))*(.72+.5*vns(vWP.xz*.9))*1.05;
    float ea=smoothstep(.70,.84,vns(vWP.xz*.11+19.)+f*.10)*.8; g=mix(g,vec3(.215,.150,.092)*(.65+.6*f),ea);`}
    c=${kind === 'lane' ? 'cc' : 'mix(cc,g,gG)'}; diffuseColor.rgb=c*(1.-.3*uWet);`,
    rough: 'roughnessFactor=mix(mix(.94,.4,uWet),.95,gG);',
    normal: kind === 'lane' ? undefined : 'if(gG>.05){ vec3 tn=texture2D(tGn,vWP.xz*.27).xyz*2.-1.; tn.xy*=1.1*gG*smoothstep(45.,6.,length(vViewPosition)); normal=bumpN(normal,tn,-vViewPosition,vWP.xz); }',
  });
}
// ---------- walls: 10 PBR surfaces in texture arrays, layer comes from per-instance alpha ----------
const LAYERS = [
  'red_brick',
  'brown_brick_02',
  'painted_brick',
  'white_plaster_02',
  'grey_plaster',
  'concrete_wall_006',
  'granite_tile',
  'sandstone_brick_wall_01',
  'yellow_brick',
  'brushed_concrete',
];
export const WALL = { red: 0, brown: 1, painted: 2, white: 3, grey: 4, concrete: 5, granite: 6, sand: 7, yellow: 8, smooth: 9 };
async function texArray(suffix, size, srgb) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d', { willReadFrequently: true }),
    data = new Uint8Array(size * size * 4 * LAYERS.length);
  const ims = await Promise.all(LAYERS.map((n) => new THREE.ImageLoader().loadAsync(base + n + suffix)));
  ims.forEach((im, i) => {
    g.drawImage(im, 0, 0, size, size);
    data.set(g.getImageData(0, 0, size, size).data, i * size * size * 4);
  });
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso.v;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export async function wallMaterial() {
  const [d, n, a] = await Promise.all([texArray('_diff.webp', 1024, true), texArray('_nor.webp', 512), texArray('_arm.webp', 512)]);
  return patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    key: 'wall',
    uv: true,
    uniforms: { aD: { value: d }, aN: { value: n }, aR: { value: a } },
    pars: `uniform highp sampler2DArray aD,aN,aR; vec3 wuv;`,
    map: `float ly=floor(vColor.r*.5+.001); vec3 tnt=vec3(vColor.r-ly*2.,vColor.gb); wuv=vec3(vU*.42,ly); vec4 wc=texture(aD,wuv); float gr=vns(vec2(vU.x*.55,vU.y*.10)),g2=vns(vU*.13); wc.rgb*=.80+.28*g2; wc.rgb*=1.-.28*smoothstep(.55,.9,gr); wc.rgb*=.62+.38*smoothstep(0.,2.4,vWP.y); diffuseColor.rgb*=wc.rgb*tnt;`,
    rough: `roughnessFactor=clamp(texture(aR,wuv).g*1.05,.25,1.);`,
    normal: `vec3 tn=texture(aN,wuv).xyz*2.-1.; tn.xy*=.9*smoothstep(90.,10.,length(vViewPosition)); normal=bumpN(normal,tn,-vViewPosition,vU);`,
  });
}
// ---------- windows: parallax rooms behind reflective glass ----------
let ROOMS; // 4x4 sheet of rooms rendered in Blender (tools/blender/rooms.py): 8 shops, then 8 homes and offices
export function glassMaterial(shop) {
  ROOMS ||= { value: tex('rooms.webp', true) };
  ROOMS.value.wrapS = ROOMS.value.wrapT = THREE.ClampToEdgeWrapping;
  return patch(
    new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: shop ? 0.03 : 0.06, metalness: 1, envMapIntensity: shop ? 0.9 : 1.25 }),
    {
      key: 'glass' + shop,
      uv: true,
      uniforms: { tRooms: ROOMS },
      pars: `uniform sampler2D tRooms;
      // find where the view ray meets the room's walls, then look that point up as seen from the camera the room was rendered with
      vec3 room(vec2 uv,vec2 id,vec3 V,out float lit){ vec3 n=normalize(vWN),t=normalize(cross(vec3(0,1,0),n)); float s1=h21(id+floor(vWP.xz*.01)*1.3+.7),s2=h21(id*1.7+4.3),s3=h21(id*2.9+9.1);
        vec3 d=vec3(dot(V,t),V.y,max(.02,-dot(V,n)))*vec3(${shop ? '.24,.36,.20' : '.42,.42,.30'}),ux=dFdx(vWP),uy=dFdy(vWP); if(dFdx(vU.y)*ux.y+dFdy(vU.y)*uy.y<0.) uv.y=1.-uv.y; if(dFdx(vU.x)*dot(ux,t)+dFdy(vU.x)*dot(uy,t)<0.) uv.x=1.-uv.x; // some facades are mapped the other way round
        vec3 p=vec3(uv,0.),k=(step(vec3(0.),d)-p)/(d+sign(d)*1e-5); vec3 h=p+d*min(k.x,min(k.y,k.z));
        float ix=floor(s1*7.99)${shop ? '' : '+8.'}; bool flip=s3>.5; vec2 q=.5+(h.xy-.5)/(1.+h.z); if(k.x<min(k.y,k.z)) q=vec2(d.x>0.?.25+.5*h.z:.75-.5*h.z,.25+.5*h.y); q=clamp(q,.006,.994); if(flip) q.x=1.-q.x; vec2 cell=vec2(mod(ix,4.),3.-floor(ix*.25)); vec2 gx=dFdx(vU)*.25,gy=dFdy(vU)*.25; float lim=.05/max(.05,max(length(gx),length(gy)));
        vec3 c=textureGrad(tRooms,(cell+q)*.25,gx*lim,gy*lim).rgb;
        ${
          shop
            ? 'lit=step(.12,s2)*step(.02,uNight); return c;'
            : `float bl=step(.5,s2)*(.1+.75*s3*s3),cur=step(1.-bl,uv.y); c=mix(c,vec3(.42,.40,.35)*(.8+.2*step(.5,fract(uv.y*22.))),cur*.92); float sd=step(.8,s1)*(step(uv.x,.2)+step(.8,uv.x)); c=mix(c,vec3(.33,.28,.24)*(.7+.3*sin(uv.x*90.)),min(sd,1.)); lit=step(1.-.42*uNight,fract(s1*7.3+s3))*(.35+.65*fract(s2*5.1)); return c*mix(vec3(1.,.80,.58),vec3(.85,.92,1.),step(.74,s2));`
        } }`,
      rough: 'diffuseColor.rgb=vec3(.15,.175,.19); metalnessFactor=1.;',
      emis: `{ vec2 id=floor(vU),fu=fract(vU); vec3 V=normalize(vWP-cameraPosition); float lit; vec3 c=room(fu,id,V,lit); float fr=pow(1.-max(0.,dot(-V,normalize(vWN))),4.); totalEmissiveRadiance+=c*(uAmb*${shop ? '.42' : '.20'}+lit*uNight*${shop ? '.95' : '1.0'})*(1.-.85*fr); }`,
    },
  );
}
export function posterMaterial() {
  // eight printed posters on one sheet
  const P = [
    ['#12253f', '#ffcf5a', 'BAY CITY', 'SUMMER NIGHTS', 'Pier 4 · every Friday'],
    ['#d9412b', '#fff1d6', 'BURGER YARD', 'TWO FOR ONE', 'Tuesdays after 6'],
    ['#f1ead8', '#1d3b34', 'CITY MARATHON', '42 KM', 'Sign up at the plaza'],
    ['#1b1030', '#ff5fc4', 'NEON ARCADE', 'PLAY LATE', 'Open until 3 am'],
    ['#f4c430', '#1a1a1a', 'MOVE', 'BAY TRANSIT', 'Leave the car at home'],
    ['#0f5c55', '#f7ecd0', 'PACIFIC RECORDS', 'VINYL FAIR', 'Buy · sell · swap'],
    ['#e9e4da', '#a0262b', 'LOST CAT', 'ANSWERS TO “BOSS”', 'Reward: one burrito'],
    ['#22262b', '#8fd6ff', 'HARBOUR JAZZ', 'LIVE', 'Bar opens at eight'],
  ];
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  P.forEach(([bg, fg, a, b, d], i) => {
    const x = (i % 4) * 256,
      y = (i >> 2) * 384;
    g.save();
    g.beginPath();
    g.rect(x, y, 256, 384);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(x, y, 256, 384);
    g.fillStyle = fg;
    g.globalAlpha = 0.9;
    if (i % 3 === 0) {
      g.beginPath();
      g.arc(x + 128, y + 215, 74, 0, 7);
      g.fill();
      g.fillStyle = bg;
      for (let k = 0; k < 5; k++) g.fillRect(x + 40, y + 222 + k * 15, 176, 4 + k);
    } else if (i % 3 === 1) for (let k = 0; k < 7; k++) g.fillRect(x + 44 + k * 25, y + 285 - k * 19, 17, k * 19 + 8);
    else {
      g.lineWidth = 11;
      g.strokeStyle = fg;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.arc(x + 128, y + 300, 34 + k * 27, Math.PI, 0);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = fg;
    g.font = 'bold 30px Arial';
    g.fillText(a, x + 128, y + 52, 232);
    g.font = 'bold 38px Georgia';
    g.fillText(b, x + 128, y + 104, 232);
    g.font = '17px Arial';
    g.fillText(d, x + 128, y + 358, 232);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 }), {
    key: 'poster',
    emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.55;',
  });
}
export function trimMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05, vertexColors: true }), {
    key: 'trim',
    uv: true,
    map: `diffuseColor.rgb*=vColor.rgb*(.80+.3*vns(vWP.xz*.6+vWP.y*1.3)); diffuseColor.rgb*=1.-.2*smoothstep(.6,.9,vns(vec2(vWP.x+vWP.z,vWP.y*.3)*1.4));`,
    normal: '',
  });
}
export function roofMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: 'roof',
    uv: true,
    map: `float q=vns(vWP.xz*.2); diffuseColor.rgb=vec3(.23,.225,.215)*(.7+.5*q+.2*vns(vWP.xz*4.)); diffuseColor.rgb*=.85+.15*step(.02,abs(fract(vWP.x*.5)-.5));`,
  });
}
export function signMaterial() {
  const names = [
    'CORNER DELI',
    'LUCKY NOODLE',
    'Marlow & Finch',
    'PHARMACY',
    'Bay City Coffee',
    'NEON ARCADE',
    'PAWN  •  GOLD',
    'Pacific Records',
    'BURGER YARD',
    'Hotel Meridian',
    'TACOS EL SOL',
    'Vinewood Books',
    'GYM 24/7',
    'Laundromat',
    'BANK OF BAY CITY',
    'Rosa’s Flowers',
  ];
  const cols = [
    ['#7d1414', '#ffe9c4'],
    ['#101010', '#ff4a36'],
    ['#1c2b25', '#e7d8b0'],
    ['#f3f3ef', '#0f7a3e'],
    ['#2b1a10', '#f4dfbd'],
    ['#0d0b1f', '#ff3fd0'],
    ['#e2b21c', '#171717'],
    ['#161616', '#f2f2f2'],
    ['#c3341c', '#fff2d2'],
    ['#121a2c', '#e6c37a'],
    ['#0f5c55', '#ffd24a'],
    ['#efe6d2', '#3a2417'],
    ['#111', '#ffe600'],
    ['#dfe9f0', '#1d5fa8'],
    ['#14284a', '#ffffff'],
    ['#f3dfe2', '#a5304f'],
  ];
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 2048;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  names.forEach((n, i) => {
    g.fillStyle = cols[i][0];
    g.fillRect(0, i * 128, 1024, 128);
    g.strokeStyle = cols[i][1];
    g.globalAlpha = 0.5;
    g.lineWidth = 4;
    g.strokeRect(12, i * 128 + 10, 1000, 108);
    g.globalAlpha = 1;
    g.fillStyle = cols[i][1];
    g.font = `${i % 3 ? 'bold' : 'italic bold'} 74px ${['Georgia', 'Impact', 'Arial'][i % 3]}`;
    g.fillText(n, 512, i * 128 + 68, 940);
  });
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; // building models come from glTF, where v runs downwards
  return patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }), {
    key: 'sign',
    emis: `totalEmissiveRadiance+=diffuseColor.rgb*uNight*1.3;`,
  });
}
export function leafMaterial(map) {
  map.flipY = false; // laid out by Blender
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62, vertexColors: true });
  m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 ip=vec3(0.);
      #ifdef USE_INSTANCING
      ip=instanceMatrix[3].xyz;
      #endif
      // the whole crown leans a little, the leaves at its edge flutter more
      float wr=length(position.xz),sw=sin(uTime*1.1+ip.x*.11+ip.z*.07)*.6+sin(uTime*2.3+ip.z*.3+position.x*.7)*.3; transformed.xz+=vec2(sw,sw*.6)*.0085*position.y; transformed.y+=sin(uTime*3.1+position.x*2.1+position.z*1.7+ip.x)*.010*min(wr,4.);`,
    );
    // Cards face outwards on both sides. Thin leaves glow when the sun is behind them, and only where the sun reaches.
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec2 tx=vMapUv*vec2(textureSize(map,0)); float ml=.5*log2(max(dot(dFdx(tx),dFdx(tx)),dot(dFdy(tx),dFdy(tx)))); diffuseColor.a*=1.+max(0.,ml)*.22; }')
      .replace(
        '#include <lights_physical_pars_fragment>',
        `#include <lights_physical_pars_fragment>
      void RE_Direct_Leaf(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
        RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
        float th=.30*saturate(.35-dot(geometryNormal,directLight.direction))+.55*pow(saturate(dot(-geometryViewDir,directLight.direction)),5.);
        reflectedLight.directDiffuse+=directLight.color*material.diffuseContribution*vec3(1.05,1.15,.45)*th*RECIPROCAL_PI;
      }
      #undef RE_Direct
      #define RE_Direct RE_Direct_Leaf`,
      );
  };
  m.customProgramCacheKey = () => 'leaf2';
  return m;
}
export function barkMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }), {
    key: 'bark', uv: true, uniforms: { tB: { value: tex('bark.webp', true) } }, pars: 'uniform sampler2D tB;',
    map: 'vec3 bk=texture2D(tB,vU).rgb; diffuseColor.rgb=bk*1.9; float ms=vns(vWP.xz*2.+vWP.y*1.3);',
    end: 'outgoingLight*=mix(vec3(1.),vec3(.72,.86,.55),smoothstep(.5,.8,ms)*.7);',
  });
}
export function waterMaterial() {
  return patch(new THREE.MeshStandardMaterial({ color: 0x4a4a2c, roughness: 0.1, transparent: true, opacity: 0.94 }), {
    key: 'water',
    map: 'diffuseColor.rgb=mix(vec3(.105,.095,.045),vec3(.055,.075,.040),vns(vWP.xz*.03+uTime*.02)); float fo=smoothstep(.78,.9,vns(vec2(vWP.x*.9+uTime*.1,vWP.z*.25-uTime*.5))); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.4),fo*.18);',
    normal: `{ vec2 q=vWP.xz; float e=.35; float t=uTime;
      #define WV(p) (vns((p)*.3+vec2(t*.1,-t*.4))*.7+vns((p)*.8-vec2(t*.3,t*.7))*.4+vns((p)*2.1+t*.8)*.12)
      float h0=WV(q),hx=WV(q+vec2(e,0.)),hz=WV(q+vec2(0.,e)); float f=.3*smoothstep(300.,15.,length(vViewPosition))+.05; vec3 wn=normalize(vec3((h0-hx)*f/e,1.,(h0-hz)*f/e)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
  });
}
