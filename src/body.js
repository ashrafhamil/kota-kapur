// The visible body of a person: model, skin and cloth material, motion clips, and the joints that reach, point and look.
// Models and clips are made by tools/people.mjs and tools/people-moves.mjs.
import * as THREE from 'three';
import { patch } from './materials.js';
import { loadBytes, loadModel } from './assets.js';
const V3 = THREE.Vector3,
  Q4 = THREE.Quaternion,
  M4 = THREE.Matrix4,
  clamp = THREE.MathUtils.clamp;
const AX = { x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
const v1 = new V3(),
  v2 = new V3(),
  v3 = new V3(),
  v4 = new V3(),
  v5 = new V3(),
  q1 = new Q4(),
  q2 = new Q4(),
  q3 = new Q4(),
  m1 = new M4(),
  m2 = new M4();

// ----- motion clips: one list of small integers, shared by everyone -----
let MOVES = null,
  DATA = null;
export async function loadMoves() {
  const b = await loadBytes('assets/people/moves.bin'),
    n = new DataView(b).getUint32(0, true);
  MOVES = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  DATA = new Int16Array(b, 4 + n);
}
export const clip = (sex, name) => MOVES.clips[sex][name];

// ----- material -----
const dirs = `
  #if NUM_DIR_LIGHTS > 0
  if(gSkin>.02){
    vec3 sl=directionalLights[0].direction; float nl=dot(normal,sl),sh=1.;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    // looks past the head itself, so only things further away switch the glow off
    if(receiveShadow) sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,-uSB,2.,vDirectionalShadowCoord[0]);
    #endif
    vec3 k=vec3(.40,.16,.10),w=max(vec3(0.),(nl+k)/(1.+k))-max(0.,nl);
    outgoingLight+=diffuseColor.rgb*vec3(.95,.62,.5)*w*directionalLights[0].color*sh*gSkin*RECIPROCAL_PI;
  }
  #endif`;
const SB = { value: 0.002 };
export const setShadowDepth = (cam) => (SB.value = 0.16 / Math.max(1, cam.far - cam.near));
function material(src, wear) {
  const m = new THREE.MeshStandardMaterial({ map: src.map, normalMap: src.nor, metalness: 0, roughness: 0.8, envMapIntensity: 0.85 });
  patch(m, {
    key: 'person2',
    uv: true,
    uniforms: {
      uDye: { value: wear.dye },
      uAvg: { value: src.avg },
      uTone: { value: wear.tone },
      uSB: SB,
    },
    pars: `varying vec4 vK; uniform vec4 uDye[3]; uniform vec3 uAvg,uTone; uniform float uSB; float gSkin,gHair,gEye,gGloss;
    float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`,
    map: `vec4 tc=texture2D(map,vMapUv); gHair=step(.5,vK.y); gEye=step(.5,vK.z);
    if(gHair>.5){ float ha=(tc.a-.42)/max(fwidth(tc.a)*1.4,.12)+.5; if(ha<ign(gl_FragCoord.xy)*.86+.07) discard; }
    gSkin=(1.-gHair)*(1.-smoothstep(.55,.92,tc.a));
    int sl=int(vK.x*3.+.5); vec3 cc=tc.rgb;
    if(sl>0){ vec4 dy=uDye[sl-1]; float av=sl==1?uAvg.x:sl==2?uAvg.y:uAvg.z; cc=mix(cc,dy.rgb*min(dot(cc,vec3(.2126,.7152,.0722))/av,2.4),dy.a*(1.-gSkin)); }
    cc*=mix(vec3(1.),uTone,gSkin*(1.-gEye)); cc=mix(cc,vec3(dot(cc,vec3(.2126,.7152,.0722))),.24*gSkin*(1.-gEye)); cc*=1.-.35*uWet*(1.-gSkin);
    diffuseColor=vec4(cc,1.);`,
    rough: `vec4 nt=texture2D(normalMap,vNormalMapUv); gGloss=nt.b; float vd=length(vViewPosition);
    roughnessFactor=gSkin>.5?clamp(.60-gGloss*.42,.32,.7):gHair>.5?.8:clamp(.93-gGloss*1.1,.3,.95); roughnessFactor=mix(roughnessFactor,.07,gEye); roughnessFactor*=1.-.35*uWet;`,
    normal: `{ vec3 mn; mn.xy=(nt.xy*2.-1.)*mix(1.15,.8,gSkin)*(1.-.8*gHair)*(1.-gEye); 
    float cf=(1.-gSkin)*(1.-gHair)*(1.-gEye)*smoothstep(4.5,1.2,vd); if(cf>.01){ vec2 wq=vU*vec2(2560.,1024.)*1.6,wf=fwidth(wq); mn.xy+=cf*.13*smoothstep(1.6,.6,max(wf.x,wf.y))*vec2(sin(wq.x)*step(0.,sin(wq.y*.5)),sin(wq.y)*step(0.,sin(wq.x*.5+1.57))); }
    float pf=gSkin*(1.-gEye)*smoothstep(1.8,.6,vd); if(pf>.01) mn.xy+=pf*.16*(vec2(vns(vU*vec2(2560.,1024.)*.9),vns(vU*vec2(2560.,1024.)*.9+37.))-.5);
    mn.z=sqrt(max(.05,1.-dot(mn.xy,mn.xy))); normal=normalize(tbn*mn); }`,
    end: `${dirs}
    float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); outgoingLight+=diffuseColor.rgb*fr*uAmb*(.10+.08*(1.-gSkin))*vK.w;
    if(gEye>.5){ vec3 rr=reflect(-normalize(vViewPosition),normal),up=normalize((viewMatrix*vec4(.35,.8,.45,0.)).xyz); outgoingLight+=(uAmb*.5+.12)*smoothstep(.93,.985,dot(rr,up)); }`,
  });
  const inner = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    inner(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 _k; varying vec4 vK;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=_k;');
    // shade baked into the folds between body parts
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <aomap_fragment>',
      'float hs=gHair>.5?.18:1.; reflectedLight.directSpecular*=hs; reflectedLight.indirectDiffuse*=vK.w; reflectedLight.indirectSpecular*=vK.w*vK.w*hs; reflectedLight.directDiffuse*=mix(1.,vK.w,.35);',
    );
  };
  return m;
}

// ----- models -----
// turns a loaded file into something people can be cloned from; the three levels of detail become ranges of one index list
export function prepare(gltf) {
  const S = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => o.isSkinnedMesh && S.push(o));
  const a = S[0],
    g = new THREE.BufferGeometry(),
    n = S.map((s) => s.geometry.index.count),
    ix = new Uint16Array(n.reduce((x, y) => x + y, 0));
  for (const k in a.geometry.attributes) g.setAttribute(k, a.geometry.attributes[k]);
  let at = 0;
  const lods = S.map((s, i) => {
    ix.set(s.geometry.index.array, at);
    at += n[i];
    return [at - n[i], n[i]];
  });
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  const m = a.material,
    X = m.userData.avg || [1, 0.3, 0.3, 0.3],
    bones = a.skeleton.bones,
    src = {
      geo: g,
      lods,
      inverses: a.skeleton.boneInverses,
      map: m.map,
      nor: m.normalMap,
      avg: new V3(X[1], X[2], X[3]).max(new V3(0.004, 0.004, 0.004)),
      bones: bones.map((b) => ({ n: b.name, p: bones.indexOf(b.parent), pos: b.position.clone(), q: b.quaternion.clone() })),
      rq: {},
      rp: {},
      refs: 0,
    };
  src.map.anisotropy = 4;
  // the decoded pictures are not needed once they are on the graphics card
  for (const t of [src.map, src.nor])
    t.onUpdate = () => {
      t.onUpdate = null;
      t.image?.close?.();
    };
  for (const b of bones) {
    src.rq[b.name] = b.getWorldQuaternion(new Q4());
    src.rp[b.name] = b.getWorldPosition(new V3());
  }
  // which way the fingers point, the index-finger side and the palm, for hands that hold things
  src.hand = {};
  for (const s of ['L', 'R']) {
    const p = src.rp,
      F = p[s + 'Finger2'].clone().sub(p[s + 'Hand']).normalize(),
      T = p[s + 'Finger1'].clone().sub(p[s + 'Finger4']);
    T.addScaledVector(F, -T.dot(F)).normalize();
    const P = new V3().crossVectors(F, T);
    if (P.x * (s === 'L' ? -1 : 1) - P.y * 0.5 < 0) P.negate();
    src.hand[s] = { F, T, P, k: new V3().crossVectors(T, F).dot(P) > 0 ? 1 : -1 };
  }
  return src;
}
export const loadBody = async (file) => prepare(await loadModel(`assets/people/${file}.glb`));

class Bone extends THREE.Bone {}
const SPHERE = new THREE.Sphere(new V3(0, 0.95, 0), 1.35);
const FAR = [9, 24]; // metres at which the next level of detail starts

export class Rig {
  constructor(src, sex, wear) {
    this.src = src;
    this.sex = sex;
    src.refs++;
    const model = (this.model = new THREE.Group()),
      B = (this.B = src.bones.map((r) => {
        const b = new Bone();
        b.name = r.n;
        b.position.copy(r.pos);
        b.quaternion.copy(r.q);
        return b;
      }));
    this.by = {};
    let root;
    src.bones.forEach((r, i) => {
      this.by[r.n] = B[i];
      if (r.p < 0) root = B[i];
      else B[r.p].add(B[i]);
    });
    this.root = root;
    model.add(root);
    const sk = new THREE.Skeleton(B, src.inverses),
      mesh = (this.mesh = new THREE.SkinnedMesh(src.geo, (this.mat = material(src, wear))));
    mesh.bind(sk, new M4());
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.boundingSphere = SPHERE;
    model.add(mesh);
    this.lod = 0;
    // the level of detail is only a different part of the index list, chosen just before drawing
    const L = src.lods,
      use = (g, i) => ((g.drawRange.start = L[i][0]), (g.drawRange.count = L[i][1]));
    mesh.onBeforeRender = (r, s, c, g) => use(g, this.lod);
    mesh.onBeforeShadow = (r, o, c, s, g) => use(g, this.lod ? 2 : 1);
    // between two updates of the pose the body just slides along with its owner; nothing is recalculated
    this.live = this.fresh = true;
    root.updateMatrixWorld = (f) => this.live && Bone.prototype.updateMatrixWorld.call(root, f);
    mesh.updateMatrixWorld = (f) =>
      this.live ? THREE.SkinnedMesh.prototype.updateMatrixWorld.call(mesh, f) : THREE.Mesh.prototype.updateMatrixWorld.call(mesh, f);
    sk.update = () => {
      if (!this.live) return;
      THREE.Skeleton.prototype.update.call(sk);
      this.live = false;
    };
    this.scale = src.rp.Pelvis.y / MOVES.rest[sex];
    this.order = MOVES.bones.map((n) => this.by[n]);
    this.layers = [];
    this.ph = Math.random();
    this.wait = 0;
    this.skip = Math.floor(Math.random() * 4);
    this.axes = {};
  }
  dispose() {
    this.src.refs--;
    this.mat.dispose();
    this.mesh.skeleton.dispose();
  }
  // is a new pose worth working out this frame? far people move in bigger steps, people out of sight not at all
  due(dt, d, hidden) {
    this.wait += dt;
    this.lod = d < FAR[0] ? 0 : d < FAR[1] ? 1 : 2;
    this.mesh.castShadow = d < 34;
    this.mesh.visible = !hidden;
    if (this.fresh) {
      this.fresh = false;
      return true;
    }
    if (hidden) return false;
    const n = d < 13 || this.always ? 1 : d < 28 ? 2 : d < 50 ? 3 : 5;
    return ++this.skip % n === 0;
  }
  // choose the clips to show: { name: weight }; now = without blending
  blend(W, rate, now) {
    const dt = this.wait,
      k = now ? 1 : 1 - Math.exp(-rate * dt);
    for (const n in W) if (W[n] > 0.001 && !this.layers.some((l) => l.n === n)) {
      const c = clip(this.sex, n) || clip(this.sex, 'idle');
      this.layers.push({ n, c, w: 0, t: Math.random() * c.t });
    }
    let s = 0;
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i];
      l.w += ((W[l.n] || 0) - l.w) * k;
      if (!W[l.n] && l.w < 0.01) this.layers.splice(i, 1);
      else s += l.w;
      if (!l.c.len) l.t = (l.t + dt) % l.c.t;
    }
    this.sum = s || 1;
    this.sample();
    this.wait = 0;
    this.live = true;
  }
  stride(W) {
    let s = 0,
      w = 0;
    for (const n in W) {
      const c = clip(this.sex, n);
      if (c?.len && W[n]) {
        s += c.len * W[n];
        w += W[n];
      }
    }
    return w ? (s / w) * this.scale : 1.4;
  }
  sample() {
    const O = this.order,
      nb = O.length,
      fs = nb * 4 + 3,
      L = this.layers;
    for (const l of L) {
      const f = (l.c.len ? this.ph : l.t / l.c.t) * l.c.n,
        i = Math.floor(f) % l.c.n;
      l.a = l.c.at + i * fs;
      l.b = l.c.at + ((i + 1) % l.c.n) * fs;
      l.f = f - Math.floor(f);
      l.k = l.w / this.sum;
    }
    for (let b = 0; b < nb; b++) {
      let x = 0,
        y = 0,
        z = 0,
        w = 0;
      const o = b * 4;
      for (const l of L)
        for (let e = 0; e < 2; e++) {
          const p = (e ? l.b : l.a) + o,
            qx = DATA[p],
            qy = DATA[p + 1],
            qz = DATA[p + 2],
            qw = DATA[p + 3];
          let k = l.k * (e ? l.f : 1 - l.f);
          if (x * qx + y * qy + z * qz + w * qw < 0) k = -k;
          x += qx * k;
          y += qy * k;
          z += qz * k;
          w += qw * k;
        }
      const n = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1),
        q = O[b].quaternion;
      // written past the setters: those also work out Euler angles nobody reads
      q._x = x * n;
      q._y = y * n;
      q._z = z * n;
      q._w = w * n;
    }
    let x = 0,
      y = 0,
      z = 0;
    for (const l of L)
      for (let e = 0; e < 2; e++) {
        const p = (e ? l.b : l.a) + nb * 4,
          k = (l.k * (e ? l.f : 1 - l.f)) / 8192;
        x += DATA[p] * k;
        y += DATA[p + 1] * k;
        z += DATA[p + 2] * k;
      }
    this.root.position.set(x * this.scale, y * this.src.rp.Pelvis.y, z * this.scale);
  }
  // turn a joint about an axis of the standing body (x across, y up, z forward), carried along with the pose
  twist(n, axis, a) {
    const b = this.by[n],
      k = n + axis,
      A = (this.axes[k] ||= (typeof axis === 'string' ? AX[axis].clone() : axis.clone()).applyQuaternion(q1.copy(this.src.rq[n]).invert()));
    b.quaternion.multiply(q2.setFromAxisAngle(A, a));
  }
  reset(n) {
    const r = this.src.bones[this.B.indexOf(this.by[n])];
    this.by[n].quaternion.copy(r.q);
  }
  // rotate a joint so that its child lies in a world direction
  point(n, child, dir, w = 1) {
    const b = this.by[n],
      c = this.by[child];
    if (!b || !c) return;
    this.live = true;
    b.updateWorldMatrix(true, false);
    v1.setFromMatrixPosition(b.matrixWorld);
    v2.copy(c.position).applyMatrix4(b.matrixWorld).sub(v1).normalize();
    q1.setFromUnitVectors(v2, v3.copy(dir).normalize());
    b.matrixWorld.decompose(v4, q2, v5);
    q1.multiply(q2);
    b.parent.matrixWorld.decompose(v4, q2, v5);
    q2.invert().multiply(q1);
    b.quaternion.slerp(q2, w);
  }
  // two-joint reach: puts the end of a limb at a world position, bending towards the pole direction
  limb(a, b, c, target, pole, w = 1) {
    const A = this.by[a];
    A.updateWorldMatrix(true, false);
    const o = v5.setFromMatrixPosition(A.matrixWorld).clone(),
      sc = this.model.scale.x,
      l1 = this.by[b].position.length() * sc,
      l2 = this.by[c].position.length() * sc,
      d = target.clone().sub(o),
      L = clamp(d.length(), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.998);
    d.normalize();
    const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L),
      h = Math.sqrt(Math.max(0, l1 * l1 - x * x)),
      p = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(),
      el = d.clone().multiplyScalar(x).addScaledVector(p, h);
    this.point(a, b, el, w);
    this.point(b, c, d.multiplyScalar(L).sub(el), w);
  }
  // hold the hand so that the fingers point along f and the index finger is on the t side (world directions)
  palm(s, f, t, w = 1) {
    const H = this.src.hand[s],
      n = s + 'Hand',
      b = this.by[n],
      basis = (F, T, m) => {
        const z = v1.copy(F).normalize(),
          y = v2.copy(T).addScaledVector(z, -T.dot(z)).normalize();
        return m.makeBasis(v3.crossVectors(y, z), y, z);
      };
    q1.setFromRotationMatrix(basis(f, t, m1));
    q2.setFromRotationMatrix(basis(H.F, H.T, m2)).invert();
    q1.multiply(q2).multiply(this.src.rq[n]);
    b.parent.updateWorldMatrix(true, false);
    b.parent.matrixWorld.decompose(v4, q3, v5);
    b.quaternion.slerp(q3.invert().multiply(q1), w);
  }
  // close the fingers: 0 flat, 1 fist
  curl(s, k, thumb = k) {
    const H = this.src.hand[s];
    for (let i = 1; i < 5; i++) {
      this.reset(s + 'Finger' + i);
      this.reset(s + 'Finger' + i + '1');
      this.turn(s + 'Finger' + i, H.T, H.k * k * 1.15);
      this.turn(s + 'Finger' + i + '1', H.T, H.k * k * 1.75);
    }
    this.reset(s + 'Finger0');
    this.reset(s + 'Finger01');
    this.turn(s + 'Finger0', H.P, H.k * thumb * 0.6);
    this.turn(s + 'Finger01', H.P, H.k * thumb);
  }
  turn(n, axis, a) {
    const k = n + '|' + axis.x,
      A = (this.axes[k] ||= axis.clone().applyQuaternion(q1.copy(this.src.rq[n]).invert()));
    this.by[n].quaternion.multiply(q2.setFromAxisAngle(A, a));
  }
}
