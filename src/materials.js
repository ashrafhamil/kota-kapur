import * as THREE from 'three';
// uniforms shared by every custom material
export const U = {
  time: { value: 0 },
  night: { value: 0 },
  wet: { value: 0 },
  amb: { value: new THREE.Color(1, 1, 1) },
  sunDir: { value: new THREE.Vector3(0, 1, 0) },
  // 0 low and medium, 1 high, 2 ultra; set before any material is made, so it can also pick shader code
  hq: { value: 0 },
  half: { value: 450 }, // half the height of the drawn picture in pixels, for point sizes
};
// ---------- haze: thickest near the ground, glowing towards the sun, and the same colour as the sky behind it ----------
// Plain arrays, because three.js shares those between all materials instead of copying them.
export const HAZE = { sun: new Float32Array([0, 1, 0]), glow: new Float32Array(3) };
export const HAZE_GLSL = 'vec3 hazeCol(vec3 h,vec3 g,float mu){ float m=max(mu,0.); return h+g*(.30*pow(m,5.)+.16*(mu*.5+.5)); }\n';
{
  const S = THREE.ShaderChunk;
  for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms.fogColor) Object.assign(THREE.ShaderLib[k].uniforms, { hazeSun: { value: HAZE.sun }, hazeGlow: { value: HAZE.glow } });
  S.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogW;\n#endif\n';
  S.fog_vertex = '#ifdef USE_FOG\n vFogW=mvPosition.xyz*mat3(viewMatrix);\n#endif\n';
  S.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor,hazeSun,hazeGlow; uniform float fogDensity; varying vec3 vFogW;
    ${HAZE_GLSL}
  #endif`;
  S.fog_fragment = `#ifdef USE_FOG
    { float d=length(vFogW); vec3 v=vFogW/d; float a=v.y*d*.011,k=exp(-.011*max(cameraPosition.y,0.))*(abs(a)>.001?(1.-exp(-a))/a:1.); gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeCol(fogColor,hazeGlow,dot(v,hazeSun)),1.-exp(-fogDensity*d*k)); }
  #endif`;
}
export const NZ = (() => {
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
// light baked over the whole map: see bake.js
const LM = { map: { value: null }, sun: { value: null }, box: { value: new THREE.Vector4(0, 0, 1, 1) } };
export function setCityLight(L, b) {
  LM.map.value = L.map;
  LM.sun.value = L.sun;
  LM.box.value.set(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0);
}
const LAMP = `
uniform sampler2D uLM,uSM; uniform vec4 uLB;
vec4 cityMap(vec2 p){ vec2 u=(p-uLB.xy)/uLB.zw; return u.x<0.||u.y<0.||u.x>1.||u.y>1.?vec4(0.,1.,0.,0.):textureLod(uLM,u,0.); }
vec3 lampCol(float w){ return mix(vec3(1.,.66,.34),vec3(.86,.94,1.),w); }
// past the edge of the shadow map, shadows come from the baked grid of shadow heights
float farShadow(vec4 c,vec3 wp,vec3 n){ vec2 q=abs(c.xy/c.w-.5)*2.; float m=max(q.x,q.y); if(m<.84) return 1.; vec2 u=(wp.xz+n.xz*2.5-uLB.xy)/uLB.zw; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) return 1.; return mix(1.,clamp(wp.y-textureLod(uSM,u,0.).r*85.+1.3,0.,1.),smoothstep(.84,.97,m)); }
// where rain gathers; the reflection pass asks the alpha channel, so this lives only here
float puddle(vec2 p){ return smoothstep(.50,.64,vns(p*.16)*.62+vns(p*.55)*.36+vns(p*2.3)*.05); }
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
const DIR = THREE.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap[ i ]', 'farShadow( vDirectionalShadowCoord[ i ], vWP, vWN ) * getShadow( directionalShadowMap[ i ]');
// `mirror`: how much of the screen-space reflection the surface shows (0..1), high and ultra only
export function patch(mat, { pars = '', map, rough, normal, emis, end, mirror, uniforms = {}, uv = false, key }) {
  if (uv) (mat.defines ||= {}).HAS_UV = 1;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNz: NZ, uLM: LM.map, uSM: LM.sun, uLB: LM.box, uTime: U.time, uNight: U.night, uWet: U.wet, uAmb: U.amb }, uniforms);
    sh.vertexShader = WP_V(sh.vertexShader);
    let f = FR(sh.fragmentShader, pars);
    if (map) f = f.replace('#include <map_fragment>', map);
    if (key === 'wall' || key === 'trim' || key === 'facade') f = f.replace('#include <color_fragment>', '');
    if (rough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + rough);
    if (normal) f = f.replace('#include <normal_fragment_maps>', normal);
    if (emis) f = f.replace('#include <emissivemap_fragment>', emis);
    if (end) f = f.replace('#include <opaque_fragment>', end + '\n#include <opaque_fragment>');
    if (mirror && U.hq.value) f = f.replace('#include <dithering_fragment>', `#include <dithering_fragment>\ngl_FragColor.a=1.-(${mirror});`);
    f = f.replace('#include <lights_fragment_begin>', DIR).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      { vec3 wnL=normalize((vec4(normal,0.)*viewMatrix).xyz); vec4 cm=cityMap(vWP.xz+vWN.xz*1.1); float sky=mix(1.,cm.g,exp(-.20*max(vWP.y-.3,0.))); reflectedLight.indirectDiffuse*=sky; reflectedLight.indirectSpecular*=mix(1.,sky,.8);
        if(uNight>.01){ float e=cm.r; e=e*e*e*1.7+e*.16; e*=smoothstep(10.5,5.5,vWP.y)*(.42+.58*max(0.,wnL.y)); reflectedLight.directDiffuse+=diffuseColor.rgb*(1.-metalnessFactor)*lampCol(cm.b)*e*uNight*2.7;
          // the lamps themselves, mirrored: follow the reflected ray up to lamp height and see how close it comes to one
          vec3 rv=reflect(normalize(vWP-cameraPosition),wnL); float gl=1.-roughnessFactor; if(rv.y>.04&&gl>.2&&vWP.y<6.){ vec4 b=cityMap(vWP.xz+rv.xz/rv.y*(6.9-vWP.y)); float q=b.r*b.r; q*=q; reflectedLight.directSpecular+=lampCol(b.b)*q*(.05+.95*pow(1.-rv.y,5.))*gl*gl*uNight*7.;
          ${mirror && !U.hq.value ? '// no screen reflections here: look for a lit shopfront where the ray is about shop window height\n float sh=cityMap(vWP.xz+rv.xz/rv.y*1.3).a+.6*cityMap(vWP.xz+rv.xz/rv.y*2.3).a; reflectedLight.directSpecular+=vec3(1.,.74,.46)*sh*sh*(.03+.97*pow(1.-rv.y,5.))*gl*gl*uNight*2.2;' : ''} } } }`,
    );
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ---------- roads: asphalt at its real scale (2 m of road per tile); wear, stains and repairs are decals, paint is separate geometry ----------
let GRAIN;
const grain = () => (GRAIN ||= { tA: { value: tex('asphalt_grain.webp') }, tAn: { value: tex('asphalt_grain_nor.webp') } });
const ASPHALT = `float big=vns(vWP.xz*.021),mid=vns(vWP.xz*.23),fin=vns(vWP.xz*1.7); float g0=texture2D(tA,vWP.xz*.5).r,g1=texture2D(tA,mat2(.8,.6,-.6,.8)*vWP.xz*.117).r;`;
export function roadMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    key: 'road',
    uniforms: grain(),
    pars: 'uniform sampler2D tA,tAn; float gPud;',
    map: `${ASPHALT}
    vec3 asp=mix(vec3(.088,.087,.086),vec3(.146,.141,.133),smoothstep(.25,.75,big*.7+mid*.3)); asp*=(.25+1.5*g0)*(.55+.9*g1)*(.86+.28*fin); asp*=mix(vec3(1.),vec3(1.10,1.02,.88),smoothstep(.55,.8,vns(vWP.xz*.09+40.))*.7);
    gPud=uWet>.01?smoothstep(1.15-uWet,1.45-uWet*.95,puddle(vWP.xz)+.0*g0):0.; diffuseColor.rgb=asp*(1.-.52*uWet)*(1.-.35*gPud);`,
    rough: 'roughnessFactor=mix(mix(.90-.1*g0,.36+.16*g0,uWet),.035,gPud);',
    normal: `float nd=smoothstep(42.,5.,length(vViewPosition)); vec3 tn=texture2D(tAn,vWP.xz*.5).xyz*2.-1.; tn.xy*=.85*nd*(1.-.55*uWet)*(1.-gPud); normal=bumpN(normal,tn,-vViewPosition,vWP.xz);`,
    mirror: 'uWet*mix(.45,1.,gPud)',
  });
}
export function paintMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.62, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
    key: 'paint',
    uniforms: grain(),
    pars: 'uniform sampler2D tA;',
    map: `float g0=texture2D(tA,vWP.xz*.5).r,pw=vns(vWP.xz*2.7)*.45+vns(vWP.xz*.31)*.45+vns(vWP.xz*9.)*.2; diffuseColor.a=.92*smoothstep(.24,.50,pw+(.5-g0)*.55); diffuseColor.rgb*=(.72+.5*g0)*(1.-.35*uWet);`,
    rough: 'roughnessFactor=mix(.72,.22,uWet);',
  });
}
// Wear, oil, covers and patches. Drawn as "twice source times road", so mid grey changes nothing and no lighting is needed.
export function wearMaterial(name, tile) {
  const t = tex(name);
  if (!tile) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: t } },
    vertexShader: 'attribute float fade; varying vec3 v; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); v=vec3(uv,fade*(1.-smoothstep(70.,150.,-p.z))); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform sampler2D t; varying vec3 v; void main(){ gl_FragColor=vec4(vec3(mix(.5,texture2D(t,v.xy).r*.99609,v.z)),1.); }',
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}
// lamp halos: only at night, softer and wider in rain
export function haloMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { n: U.night, w: U.wet, h: U.half },
    vertexShader: 'attribute vec3 color; uniform float n,w,h; varying vec3 c; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); float d=length(p.xyz); c=color*n*(.55+.35*w)*smoothstep(520.,60.,d); gl_Position=n>.02?projectionMatrix*p:vec4(2.,2.,2.,1.); gl_PointSize=min(420.,(2.4+1.6*w)*projectionMatrix[1][1]*h/d+2.); }',
    fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.,a=max(0.,1.-d); gl_FragColor=vec4(c*(a*a*a*.55+pow(a,14.)*3.),0.); }',
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}
export function pavingMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'paving',
    uniforms: { tP: { value: tex('concrete_pavers_diff.webp', true) }, tPn: { value: tex('concrete_pavers_nor.webp') } },
    pars: 'uniform sampler2D tP,tPn; float gPud;',
    map: `float m=vns(vWP.xz*.33),b=vns(vWP.xz*.045),f=vns(vWP.xz*3.7); vec3 pv=texture2D(tP,vWP.xz*.62).rgb; pv=mix(vec3(dot(pv,vec3(.3,.5,.2))),pv,.75)*mix(vec3(1.22,1.18,1.10),vec3(1.30,1.02,.86),smoothstep(.55,.75,b)); pv*=.72+.46*m; pv*=1.-.30*smoothstep(.52,.80,vns(vWP.xz*.8+17.)*.7+f*.3); pv*=1.-.45*smoothstep(.86,.90,vns(vWP.xz*5.3)); gPud=uWet*smoothstep(.62,.80,puddle(vWP.xz+90.)*.6+m*.4); diffuseColor.rgb=pv*(1.-.42*uWet);`,
    rough: 'roughnessFactor=mix(mix(.90,.40,uWet),.05,gPud);',
    normal: `vec3 tn=texture2D(tPn,vWP.xz*.62).xyz*2.-1.; tn.xy*=.9*(1.-gPud)*smoothstep(45.,5.,length(vViewPosition)); normal=bumpN(normal,tn,-vViewPosition,vWP.xz);`,
    mirror: 'uWet*mix(.35,1.,gPud)',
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
  const grass = kind === 'green' || kind === 'far',
    lawn = `vec3 gt=texture2D(tG,vWP.xz*.21).rgb; float gl=dot(gt,vec3(.3,.6,.1)),gb=texture2D(tG,mat2(.8,.6,-.6,.8)*vWP.xz*.037).g; vec3 lawn=mix(vec3(.072,.125,.030),vec3(.125,.145,.058),smoothstep(.3,.75,b*.6+m*.4))*(.25+4.2*gl)*(.55+3.*gb); lawn=mix(lawn,gt,.22);`;
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95 }), {
    key: 'yard' + kind,
    uniforms: { ...(grass ? {} : { tI: kind === 'lane' ? grain().tA : { value: tex('concrete_pavement_diff.webp', true) } }), tG: { value: tex('leafy_grass_diff.webp', true) }, ...(kind === 'yard' ? { uGM: GM.map, uGB: GM.box } : {}) },
    pars: 'uniform sampler2D tI,tG,uGM; uniform vec4 uGB; float gPud;',
    map: `float m=vns(vWP.xz*.4),b=vns(vWP.xz*.05),f=vns(vWP.xz*2.6); gPud=${kind === 'lane' ? 'uWet*smoothstep(.5,.75,puddle(vWP.xz+50.))' : '0.'};
    ${
      grass
        ? `${lawn} vec3 c=mix(lawn,vec3(.17,.115,.066)*(.6+.7*f)*(.5+2.*gl),smoothstep(.70,.84,vns(vWP.xz*.13+9.)+f*.06)*.75);`
        : kind === 'lane'
          ? 'float g0=texture2D(tI,vWP.xz*.5).r,g1=texture2D(tI,mat2(.8,.6,-.6,.8)*vWP.xz*.09).r; vec3 c=mix(vec3(.13,.126,.118),vec3(.27,.255,.225),smoothstep(.45,.6,b*.7+m*.3))*(.4+1.2*g0)*(.5+g1)*(.8+.35*f); c*=1.-.4*smoothstep(.55,.8,vns(vWP.xz*.6+3.));'
          : `vec3 c=texture2D(tI,vWP.xz*.34).rgb*vec3(1.,.97,.91)*.86*(.66+.46*m); c*=1.-.34*smoothstep(.45,.75,vns(vWP.xz*.11+5.)*.7+f*.3); float g=smoothstep(.30,.62,texture2D(uGM,(vWP.xz-uGB.xy)/uGB.zw).r+(m-.5)*.45+(f-.5)*.2); if(g>0.){ ${lawn} c=mix(c,lawn,g); }`
    }
    diffuseColor.rgb=c*(1.-.35*uWet);`,
    rough: grass ? '' : 'roughnessFactor=mix(mix(.94,.42,uWet),.05,gPud);',
    ...(grass ? {} : { mirror: 'uWet*mix(.3,1.,gPud)' }),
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
        // no mirror-like glare off a leaf card facing a low sun
        vec3 sp=reflectedLight.directSpecular; RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight); reflectedLight.directSpecular=mix(sp,reflectedLight.directSpecular,.15);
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
// a slow, silty river: opaque brown-green water, broad swells and wind ripples that fade with distance
export function waterMaterial() {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.07, envMapIntensity: 0.9 }), {
    key: 'water',
    map: 'float sl=vns(vWP.xz*.022+vec2(0.,uTime*.012)),st=vns(vec2(vWP.x*.55+uTime*.02,vWP.z*.07-uTime*.09)); diffuseColor.rgb=mix(vec3(.088,.074,.036),vec3(.048,.060,.032),sl)*(.8+.4*st); float fo=smoothstep(.80,.93,vns(vec2(vWP.x*1.3+uTime*.05,vWP.z*.22-uTime*.3))*.75+vns(vWP.xz*4.+uTime*.1)*.3); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.28,.22),fo*.35);',
    rough: 'roughnessFactor=mix(.05,.24,smoothstep(20.,260.,length(vViewPosition)))+fo*.4;',
    normal: `{ vec2 q=vWP.xz; float t=uTime,D=length(vViewPosition);
      #define WV(p) (vns((p)*vec2(.55,.24)+vec2(t*.07,-t*.22))*.9+vns((p)*vec2(1.7,.9)-vec2(t*.21,t*.46))*.30+vns((p)*4.1+vec2(t*.6,-t*.9))*.07)
      float e=.22,h0=WV(q),k=.10*smoothstep(260.,8.,D)+.015; vec3 wn=normalize(vec3((h0-WV(q+vec2(e,0.)))*k/e,1.,(h0-WV(q+vec2(0.,e)))*k/e)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
    mirror: '1.-fo*.7',
  });
}
