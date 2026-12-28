import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SPECS, CarBody } from './carphysics.js';
import { Human, PEDS } from './people.js';
import { patch } from './materials.js';
import { city } from './city.js';
// role -> colour, roughness, metalness, paint mask, emissive kind (1 head, 2 tail)
const ROLE = {
  paint: [1, 1, 1, 0.2, 0.25, 1, 0],
  glass: [0.012, 0.015, 0.018, 0.05, 0, 0, 0],
  black: [0.014, 0.014, 0.015, 0.5, 0, 0, 0],
  chrome: [0.8, 0.8, 0.82, 0.12, 1, 0, 0],
  rubber: [0.022, 0.022, 0.023, 0.9, 0, 0, 0],
  rim: [0.52, 0.53, 0.55, 0.28, 0.9, 0, 0],
  lamp: [0.85, 0.88, 0.92, 0.08, 0.4, 0, 1],
  lens: [0.05, 0.055, 0.06, 0.05, 0.5, 0, 0],
  tail: [0.35, 0.008, 0.008, 0.12, 0, 0, 2],
  interior: [0.05, 0.046, 0.043, 0.85, 0, 0, 0],
  plate: [0.75, 0.75, 0.72, 0.5, 0, 0, 0],
  amber: [0.7, 0.22, 0.02, 0.2, 0, 0, 0],
};
const PAINTS = [0xb9bcc0, 0x101214, 0xe9e9e6, 0x7d0c12, 0x10284f, 0x3b4045, 0x5d6b72, 0x1c3a2c, 0x8a7a62, 0x274d6e, 0x5e1f1a, 0xd9d4c8];
const HERO = [0xa80c10, 0xe07a08, 0x0b3f8f, 0x0c0d0f, 0xd6b20a, 0x0e6b4b, 0xdedede];
const makeCarMat = (uC) => {
  const carMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.15 }), {
    key: 'car',
    uniforms: { uPaint: uC.paint, uLight: uC.light, uDirt: uC.dirt, uDent: uC.dent },
    pars: 'uniform vec3 uPaint; uniform vec4 uLight; uniform float uDirt; varying vec4 vMat;',
    map: 'diffuseColor.rgb*=mix(vec3(1.),uPaint,vMat.z); float dq=uDirt*vns(vWP.xz*3.+vWP.y*5.)*vMat.z; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.04),dq);',
    rough: 'roughnessFactor=vMat.x+dq*.5; metalnessFactor=vMat.y*(1.-dq);',
    emis: 'float ek=floor(vMat.w+.5); if(ek==1.) totalEmissiveRadiance+=vec3(1.,.95,.85)*uLight.x; else if(ek==2.) totalEmissiveRadiance+=vec3(1.,.02,.015)*uLight.y; else if(ek==3.) totalEmissiveRadiance+=vec3(1.,.02,.02)*uLight.z; else if(ek==4.) totalEmissiveRadiance+=vec3(.02,.12,1.)*uLight.w;',
    // clear-coat style fresnel reflection on painted panels
    end: 'float fz=pow(1.-saturate(dot(normal,normalize(vViewPosition))),5.); outgoingLight+=vMat.z*radiance*(.04+.5*fz)*.8;',
  });
  {
    const o = carMat.onBeforeCompile;
    carMat.onBeforeCompile = (s) => {
      o(s);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aMat; varying vec4 vMat; uniform vec4 uDent[5];')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvMat=aMat; for(int i=0;i<5;i++){ vec3 dv=transformed-uDent[i].xyz; float dk=uDent[i].w*exp(-dot(dv,dv)*2.6); transformed+=normalize(vec3(-uDent[i].x*.8,-.06,-uDent[i].z+.001))*dk*smoothstep(.22,.5,position.y)*(.88+.24*sin(position.x*7.+position.y*9.+position.z*5.)); }',
        );
    };
  }
  return carMat;
};
const glassMat = patch(
  new THREE.MeshStandardMaterial({
    color: 0x0a0d10,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.4,
    depthWrite: false,
  }),
  { key: 'carglass', end: 'float fg=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.); diffuseColor.a=mix(.60,.96,fg);' },
);
const MODELS = {};
function roleGeo(meshes, keepGlass) {
  const op = [],
    gl = [];
  for (const m of meshes) {
    const role = m.material.name.replace(/\.\d+$/, ''),
      r = ROLE[role] || ROLE.black,
      g = new THREE.BufferGeometry(),
      n = m.geometry.attributes.position.count;
    g.setAttribute('position', m.geometry.attributes.position.clone());
    g.setAttribute('normal', m.geometry.attributes.normal.clone());
    g.setIndex(m.geometry.index.clone());
    if (role === 'glass' && keepGlass) {
      gl.push(g);
      continue;
    }
    const c = new Float32Array(n * 3),
      a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      c.set(r.slice(0, 3), i * 3);
      a.set(r.slice(3), i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(a, 4));
    op.push(g);
  }
  return [mergeGeometries(op), gl.length ? mergeGeometries(gl) : null];
}
const meshesOf = (o) => {
  const l = [];
  o.traverse((m) => m.isMesh && l.push(m));
  return l;
};
function boxPart(w, h, d, x, y, z, col, kind = 0) {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z),
    n = g.attributes.position.count,
    c = new Float32Array(n * 3),
    a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    c.set(col, i * 3);
    a.set([0.35, 0, 0, kind], i * 4);
  }
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aMat', new THREE.BufferAttribute(a, 4));
  return g;
}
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
  const lowAll = mergeGeometries([low, ...lw]);
  lowAll.computeBoundingSphere();
  const m = (MODELS[type] = { body, glass, low: lowAll, wheel });
  if (type === 'sedan') {
    const H = 1.47,
      bar = [
        boxPart(0.42, 0.11, 0.26, 0.33, H + 0.06, -0.25, [0.3, 0.01, 0.01], 3),
        boxPart(0.42, 0.11, 0.26, -0.33, H + 0.06, -0.25, [0.01, 0.04, 0.4], 4),
        boxPart(1.2, 0.05, 0.3, 0, H + 0.0, -0.25, [0.02, 0.02, 0.02]),
      ];
    MODELS.police = { ...m, body: livery(mergeGeometries([body, ...bar])), low: livery(mergeGeometries([lowAll, ...bar])) };
    const tx = boxPart(0.55, 0.15, 0.2, 0, H + 0.05, -0.2, [0.9, 0.75, 0.2]);
    MODELS.taxi = { ...m, body: mergeGeometries([body, tx]), low: mergeGeometries([lowAll, tx]) };
  }
}
function livery(g) {
  const p = g.attributes.position,
    c = g.attributes.color,
    a = g.attributes.aMat;
  for (let i = 0; i < p.count; i++)
    if (a.getZ(i) > 0.5 && Math.abs(p.getZ(i)) < 1.02 && p.getY(i) > 0.2 && p.getY(i) < 1.5) {
      c.setXYZ(i, 0.78, 0.78, 0.78);
      a.setZ(i, 0);
    }
  return g;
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
          ? 0x07080a
          : type === 'taxi'
            ? 0xe0a010
            : s.hero
              ? HERO[Math.floor(Math.random() * HERO.length)]
              : PAINTS[Math.floor(Math.random() * PAINTS.length)]),
    );
    this.light = new THREE.Vector4(0, 0, 0, 0);
    this.dirt = 0;
    const uC = (this.uC = {
        paint: { value: this.paint },
        light: { value: this.light },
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
    this.glass = mk(m.glass, glassMat, false);
    this.glass.renderOrder = 2;
    this.hi.add(this.glass);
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
        this.quiet = Math.hypot(this.vel.x, this.vel.y, this.vel.z) < 0.08 ? (this.quiet || 0) + dt : 0;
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
    const on = this.driver && this.health > 0;
    this.uC.dirt.value = this.dirt;
    this.light.x = on ? 0.25 + night * 5 : 0;
    this.light.y = on ? (this.phys.braking ? 4.5 : night * 1.1) : 0;
    const f = this.siren ? (t * 5) % 1 : 0;
    this.light.z = this.siren && f < 0.5 ? 9 : 0.1;
    this.light.w = this.siren && f >= 0.5 ? 9 : 0.1;
  }
  remove() {
    this.G.scene.remove(this.group);
    this.mat.dispose();
    this.wheelMat.dispose();
    this.phys.remove();
    if (this.rider) this.rider.remove();
    this.dead = true;
  }
}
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
    const r = Math.random();
    return r < 0.08
      ? 'bike'
      : r < 0.27
        ? 'sedan'
        : r < 0.47
          ? 'hatch'
          : r < 0.67
            ? 'suv'
            : r < 0.78
              ? 'van'
              : r < 0.87
                ? 'taxi'
                : r < 0.96
                  ? 'coupe'
                  : ['concept', 'offroad', 'hypercar'][Math.floor(Math.random() * 3)];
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
      const T =
        w.b < 0.07
          ? 'bike'
          : w.b < 0.3
            ? 'sedan'
            : w.b < 0.5
              ? 'hatch'
              : w.b < 0.7
                ? 'suv'
                : w.b < 0.8
                  ? 'van'
                  : w.b < 0.93
                    ? 'coupe'
                    : ['concept', 'offroad', 'hypercar'][Math.floor(w.b * 1e4) % 3];
      const v = new Vehicle(this.G, T, w.x, 0.05, w.z, w.yaw, {
        parked: w.key,
        paint: SPECS[T].hero ? HERO[Math.floor(w.b * 1e5) % HERO.length] : PAINTS[Math.floor(w.b * 1e5) % PAINTS.length],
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
