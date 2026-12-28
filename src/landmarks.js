// The buildings everyone in Ipoh knows: station, Town Hall, clock tower, mosques, old banks, river bridges and the Padang.
// Shapes come from tools/blender/marks.py; places, colliders and lettering from src/marks.json, written by the same script.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { city, CURB } from './city.js';
import { loadModel } from './assets.js';
import { patch, tex } from './materials.js';
import MARKS from './marks.json';
const SIGNS = ['STESEN KERETAPI IPOH', 'DEWAN BANDARAN IPOH', 'BANK LEMBAH TIMAH', 'BANK PELANGI TIMUR', 'KELAB PADANG IPOH'];
const GHOST = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // draws nothing, still throws a shadow
const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
const FAR = { square: 330, letters: 260, club: 700 }; // small things stop being drawn

// One material for all of them. Corner data: colour (square root), shade, surface type, glow, and 0..1 across doors and windows.
function markMaterial(t, scale, off) {
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.86, vertexColors: true }), {
    key: 'mark',
    uniforms: { tPl: t.d, tPn: t.n, tLf: t.l, uS: { value: scale }, uOff: { value: off } },
    pars: `uniform sampler2D tPl,tPn,tLf; varying vec4 vMk; varying vec3 vL,vLN; float ty,roughnessFactorM,metalM; vec2 wU; vec3 gN;
      bool is(float t){ return abs(ty-t)<.5; }`,
    map: `ty=floor(vMk.x+.5); float ao=vColor.a; vec3 ln=normalize(vLN),al=abs(ln); wU=al.y>.62?vL.xz:al.x>al.z?vL.zy:vL.xy; gN=vec3(0.,0.,1.);
      float px=length(fwidth(wU)),nr=smoothstep(.09,.02,px); vec3 c=vec3(1.),pl=texture2D(tPl,wU*.31).rgb; roughnessFactorM=.86; metalM=0.;
      if(is(1.)){ c=vec3(.25,.28,.30)/max(vec3(.02),vColor.rgb*vColor.rgb); roughnessFactorM=.07; metalM=1.; }
      else if(is(2.)){ float v=vMk.w/255.*30.,u=vMk.z/255.,f=fract(v),st=step(.09,abs(u-.5))*step(abs(u-.5),.43)*step(.03,abs(vMk.w/255.-.5))*step(vMk.w,240.)*step(12.,vMk.w); float k=smoothstep(.12,.03,fwidth(v)*.25); c*=mix(1.,mix(.72,.30+1.0*f,k),st); gN=normalize(vec3(0.,(f-.5)*1.1*st*k,1.)); c*=.75+.5*vns(wU*vec2(3.,.8)); roughnessFactorM=.62; }
      else if(is(3.)){ vec2 q=vec2(al.x>al.z?vL.z:vL.x,vL.y); if(al.y>.995) q=vL.xz; q/=vec2(.24,.15); q.x+=.5*mod(floor(q.y),2.); vec2 f=fract(q); float k=smoothstep(.5,.12,fwidth(q.x)+fwidth(q.y)); c*=mix(1.,(.55+.6*f.y)*(.72+.42*sin(f.x*3.1416)),k); c*=.68+.62*h21(floor(q))*mix(.45,1.,k); float ms=smoothstep(.5,.8,vns(vL.xz*.5)*.7+vns(vL.xz*2.7)*.4); c=mix(c,vec3(.45,.55,.42),ms*.45); gN=normalize(vec3(cos(f.x*3.1416)*.5*k,-.25*k,1.)); }
      else if(is(4.)){ roughnessFactorM=.3; metalM=.92; c*=1.05; }
      else if(is(5.)){ vec2 q=wU/vec2(.6,.6); vec2 f=abs(fract(q)-.5); float j=smoothstep(.5,.485,max(f.x,f.y)); c*=(.87+.18*h21(floor(q)))*mix(1.,mix(.6,1.,j),nr); c*=.55+.8*pl.g; roughnessFactorM=.72; }
      else if(is(6.)){ c*=.72+.45*vns(vL.xy*5.+vL.z*4.); c*=mix(vec3(.55,.48,.45),vec3(1.),smoothstep(.05,.6,ao)); roughnessFactorM=.7; }
      else if(is(8.)){ float a=dot(textureLod(tLf,wU*.9,log2(max(1.,px*640.))).rgb,vec3(3.,5.,1.)),b=dot(textureLod(tLf,wU*.23+.4,log2(max(1.,px*160.))).rgb,vec3(1.5,2.5,.5)); c=mix(c,vec3(1.,.8,1.),.5)*(.07+.42*a)*(.6+.7*b); gN=normalize(vec3((a-.45)*1.1*nr,(b-.4)*1.1*nr,1.)); roughnessFactorM=.8; }
      else if(is(9.)){ c=vec3(1.); roughnessFactorM=.3; }
      else if(is(11.)) roughnessFactorM=.42;
      else if(is(12.)){ vec2 q=wU/.17; c*=mix(1.,.88+.2*h21(floor(q)),nr); float s=vns(vec2(wU.x*1.6,wU.y*.35)); c*=1.-.16*smoothstep(.5,.9,s); roughnessFactorM=.36; }
      else {
        // lime plaster: the photographed surface, hairline streaks below ledges, dirt in corners and at the foot of the wall
        c=mix(vec3(1.),pl*1.72,.8); float up=step(al.y,.6);
        float s=vns(vec2(wU.x*5.5,wU.y*.42))*vns(vec2(wU.x*1.3,wU.y*.9)+11.); c*=mix(vec3(1.),vec3(.66,.61,.53),smoothstep(.28,.66,s)*.34*up);
        c*=mix(vec3(.72,.67,.58),vec3(1.),smoothstep(.02,.45,ao)); c*=mix(vec3(.82,.78,.70),vec3(1.),smoothstep(0.,1.3,vL.y+.6*pl.g)); if(al.y>.6&&ln.y>0.) c*=vec3(.78,.76,.71);
        if(is(7.)){ float r=wU.y/.46,row=floor(r); vec2 f=vec2(fract(wU.x/.98+.5*mod(row,2.)),fract(r)); float j=smoothstep(0.,.07,f.y)*smoothstep(1.,.93,f.y)*max(smoothstep(0.,.03,f.x)*smoothstep(1.,.97,f.x),0.); c*=mix(.93,mix(.55,1.,j),smoothstep(.2,.03,px)); gN.y+=(smoothstep(.12,.0,f.y)-smoothstep(.88,1.,f.y))*.55*nr; }
        if(is(10.)){ float f=abs(fract((al.x>al.z?vL.z:vL.x)/.34)-.5)*2.; c*=mix(.72,mix(.18,1.,smoothstep(.5,.35,f)),smoothstep(.35,.1,px)); }
      }
      diffuseColor.rgb=c*vColor.rgb*(1.-.12*uWet); diffuseColor.a=1.;`,
    rough: 'roughnessFactor=mix(roughnessFactorM,roughnessFactorM*.6,uWet*step(.4,normalize(vWN).y)); metalnessFactor=metalM;',
    normal: `{ float w=smoothstep(45.,5.,length(vViewPosition)); vec3 tn=gN; if(w>0.&&(ty<.5||ty>6.5&&ty<7.5)) tn.xy+=(textureLod(tPn,wU*.31,log2(max(1.,length(fwidth(wU))*300.))).xy*2.-1.)*.5*w; tn.xy*=.35+.65*w; normal=bumpN(normal,normalize(tn),-vViewPosition,wU); }`,
    emis: `{ float gl=vMk.y/255.,ao=vColor.a; vec3 al=abs(normalize(vLN));
      if(is(9.)) totalEmissiveRadiance+=vec3(1.,.80,.52)*(.12+uNight*3.4);
      else if(is(1.)){ float r=vColor.r*vColor.r,on=step(.42,r); vec2 q=vMk.zw/255.; float cur=smoothstep(.30,.24,min(q.x,1.-q.x))*step(.5,fract(r*7.3)); totalEmissiveRadiance+=vec3(1.,.74,.44)*uNight*(.06+on*gl)*(.55+.6*q.y)*mix(1.,.45,cur)*(.85+.3*vns(q*5.+r*40.))+uAmb*vec3(.022,.020,.017)*(1.-q.y*.5); }
      else {
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.70,.40)*gl*uNight*1.15*(.35+.65*ao);
        // floodlights on the ground, one every six metres, and softer ones up on the roof for domes and towers
        if(uNight>.01&&(ty<.5||ty>5.5||is(2.))&&!is(8.)&&!is(11.)&&gl<.05){ float h=vL.y,s=al.x>al.z?vL.z:vL.x; float ds=(fract(s/6.)-.5)*6.,w=.7+h*.34; float cone=exp(-ds*ds/(w*w))*exp(-max(0.,h-2.)*.085)*smoothstep(-.4,1.2,h); float roof=smoothstep(11.,14.,h)*(.30+.45*clamp(.55-normalize(vLN).y,0.,1.)); totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.74,.45)*uNight*(cone*.72*(1.-al.y*.7)+.08+roof*.85)*(.35+.65*ao); }
      } }`,
  });
  const o = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    o(s);
    // vL is the place on the building in metres, whatever way the building faces
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mk; varying vec4 vMk; varying vec3 vL,vLN; uniform float uS; uniform vec3 uOff;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMk=mk; vLN=normal; vL=position*uS+uOff;');
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '{ float o=is(1.)?1.:.28+.72*vColor.a; reflectedLight.indirectDiffuse*=o; reflectedLight.indirectSpecular*=o*o; }');
  };
  return m;
}
// the dial is drawn in the shader, so its hands can follow the game clock
function dialMaterial(hour) {
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.35 }), {
    key: 'dial', uv: true, uniforms: { uHour: hour },
    pars: `uniform float uHour; float bar(vec2 q,float a,float l0,float l1,float w){ vec2 d=vec2(sin(a),cos(a)); float t=dot(q,d),s=abs(q.x*d.y-q.y*d.x),e=fwidth(q.x)*1.2; return smoothstep(w+e,w-e*.2,s)*smoothstep(l0-e,l0+e,t)*smoothstep(l1+e,l1-e,t); }`,
    map: `vec2 q=(vU-.5)*2.; float r=length(q),a=atan(q.x,q.y),ink=0.; float m5=abs(fract(a/.5235988+.5)-.5)*.5235988*r,m1=abs(fract(a/.1047198+.5)-.5)*.1047198*r,e=fwidth(q.x);
      ink=max(ink,smoothstep(.034+e,.034-e,m5)*step(.66,r)*step(r,.86)); ink=max(ink,smoothstep(.009+e,.009-e,m1)*step(.90,r)*step(r,.955)); ink=max(ink,smoothstep(.012+e,.012-e,abs(r-.885)));
      float mn=fract(uHour); ink=max(ink,bar(q,uHour*.5235988,-.16,.50,.038)); ink=max(ink,bar(q,mn*6.2831853,-.2,.80,.024)); ink=max(ink,smoothstep(.07+e,.07-e,r));
      diffuseColor.rgb=mix(vec3(.80,.77,.68)*(.92+.12*vns(q*4.)),vec3(.012),ink);`,
    emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.90,.70)*uNight*1.25;',
  });
}
const yq = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

export class Landmarks {
  constructor(world) {
    this.w = world;
    this.own = new Set();
    this.list = [];
    for (const [name, k] of Object.entries(MARKS)) {
      const B = k.ids.map((i) => city.buildings[i]);
      if (B.some((b) => b.sign)) continue; // a shop the player can enter moved in: leave it alone
      for (const b of B) this.own.add(b), (b.w = 1);
      const c = Math.cos(k.yaw), s = Math.sin(k.yaw);
      this.list.push({ name, ...k, c, s, far: FAR[name] || 1e9 });
    }
    // `fronts()` was worked out before these stopped being shops
    city.fr = city.fronts().filter((f) => !this.own.has(f.b));
    // the food court beside the clock tower is a single-storey shed
    for (const i of [33, 34]) if (!city.buildings[i].sign) city.buildings[i].l = 1;
  }
  local(e, x, z) {
    const a = x - e.at[0], b = z - e.at[1];
    return [a * e.c - b * e.s, a * e.s + b * e.c];
  }
  place(e, x, z) {
    return [e.at[0] + x * e.c + z * e.s, e.at[1] - x * e.s + z * e.c];
  }
  // distance on the ground from a point to the edge of a landmark
  dist(e, x, z) {
    const [a, b] = this.local(e, x, z), [lo, hi] = e.box;
    return Math.hypot(Math.max(lo[0] - a, 0, a - hi[0]), Math.max(lo[2] - b, 0, b - hi[2]));
  }
  // no trees through the buildings, nor in front of the station
  blocked(x, z) {
    return !this.planting && this.list.some((e) => !e.name.startsWith('bridge') && this.dist(e, x, z) < (e.name === 'square' ? 1 : 3));
  }
  // the station garden brings its own paving
  paved(x, z) {
    return this.list.some((e) => !e.name.startsWith('bridge') && this.dist(e, x, z) < 0.4);
  }
  // the bridges bring their own sides
  span(x, z) {
    return this.list.some((e) => e.name.startsWith('bridge') && this.dist(e, x, z) < 0.8);
  }
  build() {
    const { w } = this, C = w.R.ColliderDesc, scene = w.scene;
    this.tex = { d: { value: tex('white_plaster_02_diff.webp', true) }, n: { value: tex('white_plaster_02_nor.webp') }, l: { value: tex('leafy_grass_diff.webp', true) } };
    for (const e of this.list) for (const [x, y, z, a, b, c, yaw] of e.solids) {
      const [X, Z] = this.place(e, x, z);
      w.fixed(C.cuboid(a, b, c).setTranslation(X, CURB + y, Z).setRotation(yq(e.yaw + yaw)));
    }
    // the plainer blocks are solid right up to their footprint
    const P = [], I = [];
    for (const e of this.list) if (e.walls) for (const i of e.ids) city.buildings[i].p.forEach((a, j, p) => {
      const b = p[(j + 1) % p.length], o = P.length / 3;
      P.push(a[0], 0, a[1], b[0], 0, b[1], b[0], e.walls, b[1], a[0], e.walls, a[1]);
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    w.fixed(C.trimesh(new Float32Array(P), new Uint32Array(I)));
    const k = this.list.find((e) => e.name === 'clock');
    w.clock = { x: k.at[0], z: k.at[1] };
    this.dials(k);
    this.lettering();
    this.padang();
    this.palms();
    this.ready = Promise.all(this.list.map((e) => this.load(e, 'lo').catch((x) => console.warn('landmark', e.name, x))));
  }
  async load(e, lod) {
    const g = await loadModel(`assets/marks/${e.name}${lod === 'lo' ? '_lo' : ''}.glb`), src = g.scene.getObjectByProperty('isMesh', true), geo = src.geometry;
    geo.setAttribute('mk', geo.attributes._mk);
    geo.deleteAttribute('_mk');
    g.scene.updateMatrixWorld(true);
    const p = new THREE.Vector3().setFromMatrixPosition(src.matrixWorld), k = src.matrixWorld.getMaxScaleOnAxis(), m = markMaterial(this.tex, k, p);
    const o = new THREE.Mesh(geo, m), q = this.place(e, p.x, p.z);
    o.position.set(q[0], CURB + p.y, q[1]);
    o.rotation.y = e.yaw;
    o.scale.setScalar(k);
    // the light model throws the shadow for both
    o.castShadow = lod === 'lo';
    o.receiveShadow = true;
    o.userData.m = m;
    // depth first, so arcades and columns do not shade the walls hidden behind them
    const z = (o.userData.z = new THREE.Mesh(geo, DEPTH));
    z.renderOrder = -1;
    o.add(z);
    o.visible = false;
    this.w.scene.add(o);
    o.updateMatrixWorld();
    o.matrixAutoUpdate = false;
    e[lod] = o;
  }
  // near model close by, light one far off
  update(cam) {
    const R = (window.G?.q?.scale ?? 1) < 1 ? 45 : 80; // metres; shorter on the lighter settings
    for (const e of this.list) {
      const d = this.dist(e, cam.x, cam.z);
      if (d < 260 && !e.asked && e.lo) {
        e.asked = true;
        this.busy = (this.busy || Promise.resolve()).then(() => this.load(e, 'hi')).catch((x) => console.warn('landmark', e.name, x));
      }
      const near = e.hi && d < (e.near ? R + 12 : R);
      e.near = near;
      if (e.hi) e.hi.visible = near;
      if (!e.lo) continue;
      e.lo.visible = d < e.far;
      e.lo.material = near ? GHOST : e.lo.userData.m;
      e.lo.userData.z.visible = !near;
    }
  }
  dials(k) {
    const hour = { value: 0 }, L = [];
    for (let i = 0; i < 4; i++) L.push(new THREE.CircleGeometry(1.31, 40).translate(0, 9.25, 2.13).rotateY((i * Math.PI) / 2));
    const o = this.w.mesh(mergeGeometries(L), dialMaterial(hour));
    o.position.set(k.at[0], CURB, k.at[1]);
    o.rotation.y = k.yaw;
    o.onBeforeRender = () => (hour.value = window.G?.sky?.hour ?? 0);
  }
  lettering() {
    const c = document.createElement('canvas'), H = 96;
    c.width = 1024;
    c.height = H * SIGNS.length;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.font = '600 74px Georgia';
    g.letterSpacing = '8px';
    SIGNS.forEach((n, i) => g.fillText(n, 512, H * (i + 0.54), 1000));
    const t = new THREE.CanvasTexture(c), L = [];
    t.anisotropy = 6;
    for (const e of this.list) for (const [n, x, y, z, w, h, yaw] of e.signs) {
      const q = new THREE.PlaneGeometry(w, h), u = q.attributes.uv, [X, Z] = this.place(e, x, z);
      for (let i = 0; i < 4; i++) u.setY(i, 1 - (n + 1 - u.getY(i)) / SIGNS.length);
      L.push(q.rotateY(e.yaw + yaw).translate(X, CURB + y, Z));
    }
    this.w.mesh(mergeGeometries(L), patch(new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 0.4, metalness: 0.3, alphaMap: t, alphaTest: 0.4 }), { key: 'markSign' }));
  }
  // white fence round the field, football goals and chalk lines
  padang() {
    const { w } = this, C = w.R.ColliderDesc, PB = w.PB, field = city.green.reduce((a, b) => (span(b.o) > span(a.o) ? b : a)).o, paint = (g, c) => {
      const n = g.attributes.position.count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return g;
    }, box = (x, y, z, a, b, c) => new THREE.BoxGeometry(a, b, c).translate(x, y, z), WH = [0.78, 0.77, 0.73], mtx = (x, z, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, CURB, z), S = 3;
    const pg = PB.geo(paint(mergeGeometries([box(0, 0.5, 0, 0.13, 1.1, 0.13), new THREE.ConeGeometry(0.11, 0.12, 4, 1).rotateY(0.785).translate(0, 1.11, 0), box(S / 2, 0.86, 0, S, 0.1, 0.045), box(S / 2, 0.46, 0, S, 0.1, 0.045)]), WH));
    let k = 0;
    // the outline, pulled in clear of the pavement
    const n = field.length, cx = field.reduce((s, q) => s + q[0], 0) / n, cz = field.reduce((s, q) => s + q[1], 0) / n;
    this.field = { x: cx, z: cz };
    field.forEach((a, i) => {
      const b = field[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, sg = (cx - a[0]) * -uz + (cz - a[1]) * ux > 0 ? 1 : -1, ix = -uz * sg * 1.3, iz = ux * sg * 1.3, yaw = Math.atan2(-uz, ux);
      for (let s = 0; s + S <= L; s += S) {
        // an opening every so often to walk or drive through
        if (k++ % 12 > 9) continue;
        const x = a[0] + ux * s + ix, z = a[1] + uz * s + iz, X = x + ux * S, Z = z + uz * S;
        if ([[x, z], [X, Z]].some(([p, q]) => city.surface(p, q) !== 4) || this.list.some((e) => this.dist(e, x, z) < 2)) continue;
        PB.add(pg, null, mtx(x, z, yaw), null, 1e9, 230);
        w.fixed(C.cuboid(S / 2, 0.5, 0.06).setTranslation((x + X) / 2, CURB + 0.5, (z + Z) / 2).setRotation(yq(yaw)));
      }
    });
    const bar = (l, r) => new THREE.CylinderGeometry(r, r, l, 8), G = 3.66, goal = PB.geo(paint(mergeGeometries([bar(2.5, 0.06).translate(-G, 1.25, 0), bar(2.5, 0.06).translate(G, 1.25, 0), bar(2 * G + 0.12, 0.06).rotateZ(Math.PI / 2).translate(0, 2.44, 0), ...[-G, G].flatMap((x) => [bar(2.9, 0.03).rotateX(0.55).translate(x, 1.22, -0.8), bar(1.55, 0.03).rotateX(Math.PI / 2).translate(x, 0.05, -0.8)]), bar(2 * G, 0.03).rotateZ(Math.PI / 2).translate(0, 0.05, -1.55)]), WH)), net = [];
    const yaw = 1.31, dx = Math.sin(yaw), dz = Math.cos(yaw);
    for (const s of [-1, 1]) {
      const x = cx + dx * 50 * s, z = cz + dz * 50 * s, y = yaw + (s > 0 ? Math.PI : 0), m = mtx(x, z, y), p = (a, b, c) => new THREE.Vector3(a, b, c).applyMatrix4(m).toArray();
      PB.add(goal, null, m, null, 1e9, 420);
      for (const t of [-G, G]) w.fixed(C.cylinder(1.25, 0.08).setTranslation(x + Math.cos(y) * t, CURB + 1.25, z - Math.sin(y) * t));
      for (let i = 0; i <= 36; i++) net.push(...p(-G + (i / 36) * 2 * G, 2.44, 0), ...p(-G + (i / 36) * 2 * G, 0.05, -1.55));
      for (let i = 0; i <= 14; i++) net.push(...p(-G, 2.44 - (i / 14) * 2.39, (-i / 14) * 1.55), ...p(G, 2.44 - (i / 14) * 2.39, (-i / 14) * 1.55));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(net, 3));
    w.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xd8d8d2, transparent: true, opacity: 0.35 })));
    // chalk lines, a little worn
    const q = [], line = (a, b, c, d, t = 0.06) => {
      const L = Math.hypot(c - a, d - b), nx = (-(d - b) / L) * t, nz = ((c - a) / L) * t, P = (u, v) => [cx + dx * v + dz * u, CURB + 0.02, cz + dz * v - dx * u];
      const [A, B, E, F] = [P(a + nx, b + nz), P(c + nx, d + nz), P(c - nx, d - nz), P(a - nx, b - nz)];
      q.push(...A, ...E, ...B, ...A, ...F, ...E, ...A, ...B, ...E, ...A, ...E, ...F);
    }, R = (a, b, c, d) => (line(a, b, c, b), line(c, b, c, d), line(c, d, a, d), line(a, d, a, b));
    R(-32, -50, 32, 50); line(-32, 0, 32, 0);
    for (const s of [-1, 1]) R(-20, 50 * s, 20, 33.5 * s), R(-9.2, 50 * s, 9.2, 44.5 * s);
    for (let i = 0; i < 40; i++) line(Math.cos(i * 0.15708) * 9.15, Math.sin(i * 0.15708) * 9.15, Math.cos((i + 1) * 0.15708) * 9.15, Math.sin((i + 1) * 0.15708) * 9.15);
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    l.setAttribute('normal', new THREE.Float32BufferAttribute(q.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    w.mesh(l, patch(new THREE.MeshStandardMaterial({ color: 0xc9ccc0, roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { key: 'chalk', map: 'diffuseColor.a=.25+.5*smoothstep(.3,.7,vns(vWP.xz*1.7)*.6+vns(vWP.xz*9.)*.4);' }));
  }
  // rows of palms leading up to the station
  palms() {
    const e = this.list.find((q) => q.name === 'square');
    if (!e) return;
    this.planting = true;
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const [x, z] = this.place(e, s * (13 + i * 6.2), 5.4), [X, Z] = this.place(e, s * (13 + i * 6.2), -5.4);
      if (city.surface(x, z) === 4) this.w.put('palm0', x, z, 1.15, i * 1.7 + s);
      if (city.surface(X, Z) === 4) this.w.put('palm0', X, Z, 1.15, i * 2.3 + s);
    }
    this.planting = false;
  }
}
const span = (p) => Math.abs(p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0));
