import * as THREE from 'three';
import { city, WATER, CURB } from './city.js';
import { Rig, clip, loadBody, loadMoves, setShadowDepth } from './body.js';
import { gunMesh, HOLD } from './guns.js';
const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp,
  damp = THREE.MathUtils.damp,
  smooth = THREE.MathUtils.smoothstep,
  any = (a) => a[(Math.random() * a.length) | 0],
  wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  col = (h) => new THREE.Color(h);
// everyday colours for shirts, trousers and headscarves; null leaves the cloth as it is
const SHIRT = [null, '#d8d2c4', '#2f3d52', '#7a2f2a', '#3f5a46', '#c9a45a', '#23262b', '#6f8aa3', '#a9563c', '#59506e', '#b9c4c0'],
  TROUSER = [null, null, '#2a2c31', '#4a4438', '#33415a', '#6a6458'],
  SOFT = ['#8f3f55', '#2f5f63', '#c98f7c', '#6b5a8c', '#3e6b4b', '#b4873f', '#304a7a', '#a8b7a0', '#7d2f35', '#c7b6a2'],
  SCARF = ['#e9e2d6', '#c9a7a0', '#2c2d33', '#6d7f8c', '#8a5a64', '#a99a7e', '#3c4f49', '#d7c3b8', '#54486a'],
  DARKS = [null, '#20242e', '#2c2a35', '#33262a', '#253029', '#3a352d'];
// f woman; top, bottom, scarf: colours to pick from; set: top and bottom match; walk: which walk suits them
const LOOK = {
  Male_Adult_09: { top: [null] },
  Male_Adult_01: { top: [null, '#c9d2da', '#d9c79a', '#9fb7a4'], bottom: [null, '#4a4f58', '#6b6350'] },
  Male_Adult_05: { top: [null], bottom: TROUSER },
  Female_Adult_01: { f: 1, top: [null] },
  Female_Adult_05: { f: 1, top: SOFT, scarf: SCARF },
  Female_Adult_10: { f: 1, top: [null, null, '#23304a', '#3d2430', '#33383a', '#4a3a30'] },
  Construction_Male_01: { top: [null] },
  Business_Male_02: { top: DARKS, set: 1 },
  Business_Female_01: { f: 1, top: DARKS, set: 1 },
  Tee: { top: SHIRT.slice(1), bottom: TROUSER },
  Mekanik: { top: ['#23262b', '#2f3d52', '#4b5a4a', '#6a2f28', '#8a8f94'], bottom: TROUSER },
  Kemeja: { top: [null, '#d9dcdf', '#c9b7a0', '#a7b8a8', '#b7a3b4', '#5c6f86'], bottom: [null, '#24262b', '#4a4438'] },
  Pakcik: { top: [null, '#c7bfa8', '#8a9aa6', '#7f6a55', '#a7b09a'], bottom: [null, '#3a3a3c', '#5b5344'], walk: 'walk2' },
  Kopiah: { top: [null, null, '#cfd8dc', '#b9c7b4', '#8f9db0', '#d9c9a8'], walk: 'walk2' },
  BajuMelayu: { top: ['#1f5a55', '#5a1f2e', '#27406e', '#3f6b3a', '#6a4a86', '#b8903a'] },
  Sarong: { top: ['#e4e1d8', '#d5dbe0', '#c9bfa6', '#9db0b8'], walk: 'walk2' },
  Track: { top: [null, '#22355c', '#2f2f34', '#1f5a45'], bottom: [null] },
  Bunga: { f: 1, top: SOFT, scarf: SCARF },
  Tudung: { f: 1, top: ['#6f665a', '#5b6b78', '#7d5560', '#4e5a4b', '#b3a48e'], bottom: [null], scarf: SCARF },
  Kurti: { f: 1, top: ['#b0402f', '#c98a24', '#1f6b6b', '#7a2a5c', '#2f7a4a', '#2a4a8c'] },
  TeeF: { f: 1, top: SHIRT.slice(1), bottom: [null, null, '#2a2c31', '#4f5f78'] },
  Aunty: { f: 1, top: ['#8f4f5f', '#5f7f86', '#c2a37a', '#6c5a80', '#9a9f8c'], bottom: [null, '#2a2c31'], walk: 'walk2' },
  Skirt: { f: 1, top: [null, '#c9b7a8', '#8fa3b0', '#b88a86'], bottom: [null, '#2c2d33', '#4a3a44'] },
  Chef_Female_01: { f: 1, top: [null] },
  Police_Male_01: { top: [null] },
  Police_Male_05: { top: [null] },
};
export const SKINS = ['Male_Adult_09', 'Male_Adult_01', 'Male_Adult_05', 'Female_Adult_01', 'Female_Adult_05', 'Female_Adult_10', 'Construction_Male_01', 'Business_Male_02', 'Business_Female_01'];
// who can turn up on the street right now; the list changes as models arrive and, on weaker settings, take turns
export const PEDS = [];
const FIRST = ['Tee', 'Female_Adult_05', 'Kemeja', 'TeeF', 'Kopiah', 'Bunga'],
  STREET = [...FIRST, 'Mekanik', 'Kurti', 'Pakcik', 'Female_Adult_10', 'Sarong', 'Aunty', 'Male_Adult_01', 'Tudung', 'BajuMelayu', 'Female_Adult_01', 'Male_Adult_05', 'Skirt', 'Track', 'Business_Female_01', 'Business_Male_02', 'Construction_Male_01'],
  COPS = ['Police_Male_01', 'Police_Male_05'];
const waiting = {};
export const FILES = FIRST.length + 3;
// one model, loaded once however many people ask for it
function need(A, name) {
  return A.people[name] ? Promise.resolve(A.people[name]) : (waiting[name] ||= loadBody(name).then((b) => ((A.people[name] = b), delete waiting[name], b)));
}
// enough to start with: the clips, the player, an officer and a handful of people for the street
export async function loadPeople(A, step) {
  await Promise.all([loadMoves().then(step), ...['Male_Adult_09', COPS[0], ...FIRST].map((n) => need(A, n).then(step))]);
  PEDS.push(...FIRST);
}
const inRiver = (x, z) => city.surface(x, z) === 3;
export class Human {
  constructor(G, name) {
    this.G = G;
    this.group = new THREE.Group();
    G.scene.add(this.group);
    this.pos = new V3();
    this.yaw = 0;
    this.v = 0;
    this.gait = Math.random();
    this.seed = Math.random() * 100;
    this.dress(name);
  }
  // (re)build the visible body; used at start and when changing clothes
  dress(name) {
    const A = this.G.assets,
      g = this.group;
    this.name = name;
    let file = name === COPS[0] && Math.random() < 0.4 && A.people[COPS[1]] ? COPS[1] : name;
    if (!A.people[file]) {
      // not here yet: wear something similar until it arrives
      need(A, file).then(
        () => !this.dead && this.name === name && this.dress(name),
        (e) => console.warn(e.message),
      );
      const f = !!LOOK[file]?.f;
      file = [this.look, ...PEDS, 'Male_Adult_09'].find((n) => n && A.people[n] && !!LOOK[n]?.f === f) || 'Male_Adult_09';
    }
    const L = LOOK[file] || {},
      dye = (a) => {
        const c = a?.length ? any(a) : null,
          q = c ? col(c) : null;
        return q ? new THREE.Vector4(q.r, q.g, q.b, 0.94) : new THREE.Vector4(1, 1, 1, 0);
      },
      me = this instanceof Player,
      top = dye(me ? null : L.top),
      t = me ? 0 : Math.random() - 0.5,
      old = this.rig,
      y = this.model?.position.y || 0;
    this.look = file;
    this.female = !!L.f;
    this.rig = new Rig(A.people[file], L.f ? 'f' : 'm', {
      dye: [top, L.set ? top : dye(me ? null : L.bottom), dye(me ? [SCARF[0]] : L.scarf)],
      tone: new V3(1 + t * 0.3, 1 + t * 0.34, 1 + t * 0.36),
    });
    if (old) {
      g.remove(old.model);
      old.dispose();
    }
    this.model = this.rig.model;
    this.meshes = [this.rig.mesh];
    this.model.position.y = y;
    const s = me ? 1 : 0.96 + Math.random() * 0.07;
    this.model.scale.setScalar(s);
    this.phone = null;
    this.gaitClip = L.walk || (this.gait < 0.6 ? 'walk' : this.gait < 0.8 ? 'walk2' : 'walk3');
    this.idles = this.gait < 0.4 ? 'idle' : this.gait < 0.75 ? 'idle2' : 'idle3';
    this.mode = '';
    g.add(this.model);
    this.rig.wait = 0.1;
    this.rig.always = me;
    this.rig.blend({ [this.idles]: 1 }, 1, true);
  }
  // how far from the camera, and is it worth moving at all?
  seen() {
    const c = this.G.cam,
      e = c.matrixWorld.elements,
      p = this.group.position,
      dx = this.pos.x - e[12],
      dy = this.pos.y + 1 - e[13],
      dz = this.pos.z - e[14],
      d = Math.hypot(dx, dy, dz);
    this.far = d;
    // people behind the camera are kept only while their shadow could fall into the picture
    this.off = d > 12 && -(dx * e[8] + dy * e[9] + dz * e[10]) < -2;
    return p;
  }
  // what someone standing still is doing
  still() {
    const a = this.act;
    this.mocap = false;
    if (!a && this.g_ > 0.3) {
      // speaking in a story scene
      this.talking = this.mocap = true;
      return this.gait < 0.5 ? 'talk' : 'talk2';
    }
    if (!a) return this.idleT > 0 ? 'wait' : this.idles;
    if (a.k === 'phone') {
      this.mocap = true;
      return this.gait < 0.5 ? 'call' : 'text';
    }
    if (a.k === 'chat') {
      const talk = (Math.floor(a.w / 3.2) % 2 === 0) === !!a.lead;
      this.talking = talk;
      this.mocap = true;
      return talk ? (this.gait < 0.35 ? 'talk' : this.gait < 0.7 ? 'talk2' : 'talk3') : 'listen';
    }
    if (a.k === 'argue') {
      this.mocap = true;
      return 'angry';
    }
    return a.k === 'look' ? 'look' : this.idles;
  }
  // blend standing / walking / running by speed; the step cycle advances with the ground really covered, so feet stay put
  locomotion(v, dt) {
    const r = this.rig,
      p = this.pos;
    let d = v && this.lx !== undefined ? Math.hypot(p.x - this.lx, p.z - this.lz) : 0;
    if (d > 1) d = 0;
    this.lx = p.x;
    this.lz = p.z;
    this.v = damp(this.v, v, v > this.v ? 9 : 11, dt);
    if (v === 0 && this.v < 0.05) this.v = 0;
    this.talking = false;
    this.mode = '';
    const s = this.v,
      men = r.sex === 'm',
      turn = Math.abs(wrap(this.yaw - (this.ly ?? this.yaw))) / Math.max(dt, 1e-3);
    this.ly = this.yaw;
    this.spin = damp(this.spin || 0, turn > 0.7 && s < 0.4 ? 1 : 0, 9, dt);
    const go = Math.max(smooth(s, 0, 0.75), this.spin * 0.45),
      run = smooth(s, 1.9, 3),
      fast = men ? smooth(s, 4, 6) : 0,
      W = {
        [this.still()]: 1 - go,
        [this.aimed ? 'walk' : this.gaitClip]: go * (1 - run),
        run: go * run * (1 - fast),
      };
    if (men) W.sprint = go * run * fast;
    if (!s) d = turn * dt * 0.3 * this.spin;
    r.ph = (r.ph + ((this.back ? -d : d) / r.stride(W)) + 1) % 1;
    this.seen();
    this.react(dt);
    if (!r.due(dt, this.far, this.off)) return;
    r.blend(W, go > 0.02 && s > 0.3 ? 11 : 6);
    if (this.far < 16) this.detail(r);
  }
  // small signs of life, only worked out up close: blinking, talking, looking at whoever is near, flinching
  react(dt) {
    this.hurtT = Math.max(0, (this.hurtT || 0) - dt);
    if (this.hpWas > this.hp) this.hurtT = 0.45;
    this.hpWas = this.hp;
    if (this.far > 16) return;
    let y = 0,
      x = 0;
    const p = this.G.player;
    if (this === p) {
      y = clamp(wrap(this.G.camYaw - this.yaw), -1.6, 1.6);
      if (Math.abs(y) > 1.5) y = 0;
      x = clamp(this.G.camPitch - 0.1, -0.4, 0.4) * (y ? 0.6 : 0);
      if (this.v > 2) y *= 0.4;
    } else if (p && !this.down && !this.fear && this.act?.k !== 'chat' && this.act?.k !== 'phone') {
      const dx = p.pos.x - this.pos.x,
        dz = p.pos.z - this.pos.z,
        d = Math.hypot(dx, dz);
      if (d < 5.5 && d > 0.3) {
        const a = wrap(Math.atan2(dx, dz) - this.yaw);
        if (Math.abs(a) < 1.35) ((y = a), (x = Math.atan2(this.pos.y - p.pos.y, d) * 0.6));
      }
    }
    this.gy = damp(this.gy || 0, clamp(y, -1.15, 1.15), 5, dt);
    this.gx = damp(this.gx || 0, x, 5, dt);
  }
  detail(r) {
    const t = performance.now() * 0.001 + this.seed;
    if (Math.abs(this.gy || 0) > 0.01) {
      r.twist('Neck', 'y', this.gy * 0.35);
      r.twist('Head', 'y', this.gy * 0.5);
    }
    if (this.gx) r.twist('Head', 'x', this.gx * 0.7);
    if (this.hurtT > 0) {
      const k = Math.sin((this.hurtT / 0.45) * Math.PI);
      r.twist('Spine1', 'x', -0.35 * k);
      r.twist('Spine1', 'y', 0.4 * k * (this.gait < 0.5 ? 1 : -1));
      r.twist('Head', 'x', 0.3 * k);
    }
    if (this.far > 7) return;
    const b = t % (2.6 + (this.seed % 2.2)),
      k = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0;
    for (const s of ['L', 'R']) {
      r.reset(s + 'EyeBlinkTop');
      if (k > 0.02) r.twist(s + 'EyeBlinkTop', 'x', 0.42 * k);
      r.reset(s + 'Eye');
      r.twist(s + 'Eye', 'y', clamp((this.gy || 0) * 0.25, -0.3, 0.3) + Math.sin(t * 0.7) * Math.sin(t * 1.9) * 0.05);
    }
    r.reset('MJaw');
    if (this.line || this.talking) r.twist('MJaw', 'x', 0.05 + 0.07 * Math.max(0, Math.sin(t * 13) * Math.sin(t * 5.3 + 1)));
  }
  sit() {
    const r = this.rig,
      now = performance.now(),
      dt = Math.min(0.1, (now - (this.satAt || now)) / 1000),
      first = this.mode !== 'sit';
    this.satAt = now;
    this.mode = 'sit';
    this.v = 0;
    this.lx = undefined;
    this.mocap = !!this.act && !this.act.phone;
    this.seen();
    this.react(dt);
    if (!r.due(dt, this.far, this.off) && !first) return;
    r.blend({ [this.gait < 0.5 || this.car ? 'sit' : 'sit2']: 1 }, 6, first);
    if (this.far < 16) this.detail(r);
  }
  bone(n) {
    return this.rig.by[n];
  }
  // rotate a bone so its child points along a world direction
  point(n, child, dir, w = 1) {
    if (this.rig.live) this.rig.point(n, child, dir, w);
  }
  // put a hand at a world position with the elbow hanging down and out
  reach(s, at, w = 1, out = 0.5) {
    const k = s === 'L' ? 1 : -1;
    this.rig.limb(s + 'UpperArm', s + 'Forearm', s + 'Hand', at, new V3(k * out, -0.8, -0.35).applyQuaternion(this.group.quaternion), w);
  }
  // lower the hips by h while both feet stay where the clip put them
  squat(h) {
    const r = this.rig;
    if (h < 0.004) return;
    this.group.updateMatrixWorld(true);
    const F = ['L', 'R'].map((s) => ({ s, p: r.by[s + 'Foot'].getWorldPosition(new V3()), q: r.by[s + 'Foot'].getWorldQuaternion(new THREE.Quaternion()) }));
    this.model.position.y -= h;
    this.group.updateMatrixWorld(true);
    for (const f of F) {
      const k = f.s === 'L' ? 1 : -1;
      r.limb(f.s + 'Thigh', f.s + 'Calf', f.s + 'Foot', f.p, new V3(k * 0.3, 0.1, 1).applyQuaternion(this.group.quaternion));
      const b = r.by[f.s + 'Foot'];
      b.parent.updateWorldMatrix(true, false);
      b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(f.q));
    }
  }
  // the phone sits in the hand, not next to it
  holdPhone(m) {
    const b = this.bone('RHand'),
      H = this.rig.src.hand.R,
      q = this.rig.src.rq.RHand.clone().invert(),
      L = (v) => v.applyQuaternion(q);
    b.add(m);
    m.position.copy(L(H.F.clone().multiplyScalar(0.095).addScaledVector(H.P, 0.028)));
    const y = L(H.F.clone().multiplyScalar(0.75).addScaledVector(H.T, 0.65)).normalize(),
      z = L(H.P.clone()).normalize(),
      x = new V3().crossVectors(y, z).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z.crossVectors(x, y)));
  }
  // used by the player, officers and other online players: sitting at the wheel, holding a gun
  seat(v) {
    const s = v.spec;
    if (s.bike) return this.ride(v);
    this.group.quaternion.copy(v.group.quaternion);
    const seat = s.seat || [0.36, 0.1, 0.02],
      low = s.hero ? -0.17 : 0;
    const o = new V3(-seat[0], -0.12 + (s.h - 1.44) * 0.5 + low - 0.28, -0.12).applyQuaternion(v.group.quaternion);
    this.group.position.copy(v.group.position).add(o);
    this.pos.copy(v.pos);
    this.sit();
    if (s.sit) {
      // hips on the cushion, whatever the size of the car or the person
      const p = this.hipsAt();
      this.group.position.copy(v.group.position).add(new V3(-Math.sign(seat[0]) * 0.37 - p.x, s.sit[1] + 0.02 - s.w.rad - p.y, s.sit[0] - 0.14 - p.z).applyQuaternion(v.group.quaternion));
    }
    if (!this.rig.live) return;
    this.group.updateMatrixWorld(true);
    if (s.sit) this.point('Spine', 'Spine1', new V3(0, 1, -0.22).applyQuaternion(v.group.quaternion), 0.8);
    const q = v.group.quaternion,
      st = v.phys.steer,
      f = new V3(0, 0.35, 1).applyQuaternion(q);
    for (const [L, x] of [
      ['L', 0.16],
      ['R', -0.16],
    ]) {
      this.point(L + 'UpperArm', L + 'Forearm', new V3(x * 0.8, -0.55, 0.75).applyQuaternion(q));
      this.point(L + 'Forearm', L + 'Hand', new V3(-x * 0.5, 0.35 + (L === 'L' ? -st : st) * 0.5, 0.9).applyQuaternion(q));
      this.rig.palm(L, f, new V3(-x * 3, 0.9, -0.2).applyQuaternion(q));
      this.rig.curl(L, 0.75, 0.5);
    }
  }
  // where the seated hips are, measured once from the body's own origin
  hipsAt() {
    if (!this.hipsP) {
      this.model.position.y = 0;
      this.group.updateMatrixWorld(true);
      this.hipsP = this.group.worldToLocal(this.bone('Pelvis').getWorldPosition(new V3()));
    }
    return this.hipsP;
  }
  ride(v) {
    const q = v.group.quaternion;
    this.group.quaternion.copy(q);
    this.group.position.copy(v.group.position);
    this.model.position.y = 0;
    this.pos.copy(v.pos);
    this.sit();
    if (this.rideY === undefined) {
      this.group.updateMatrixWorld(true);
      this.rideY = this.group.worldToLocal(this.bone('Pelvis').getWorldPosition(new V3())).y;
    }
    this.group.position.add(new V3(0, 0.6 - this.rideY, -0.34).applyQuaternion(q));
    if (!this.rig.live) return;
    this.group.updateMatrixWorld(true);
    const D = (x, y, z) => new V3(x, y, z).applyQuaternion(q);
    this.point('Spine', 'Spine1', D(0, 0.95, 0.2), 1);
    this.rig.twist('Neck', 'x', -0.25);
    this.rig.twist('Head', 'x', -0.3);
    for (const [L, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      this.point(L + 'Thigh', L + 'Calf', D(s * 0.32, -0.42, 0.86));
      this.point(L + 'Calf', L + 'Foot', D(-s * 0.08, -0.86, -0.52));
      this.reach(L, D(s * 0.33, 1.03 - v.spec.w.rad, 0.2).add(v.group.position), 1, 0.35);
      this.rig.palm(L, D(0, -0.25, 1), D(-s, 0.1, 0));
      this.rig.curl(L, 0.9, 0.7);
    }
  }
  // aim along d (world direction) with weight w: both hands on the gun, shoulder turned in for long guns
  pose(d, w, gun) {
    const r = this.rig;
    if (!r.live && this !== this.G.player) return;
    const H = HOLD[gun.userData.id] || HOLD.pistol,
      flat = new V3(d.x, 0, d.z).normalize(),
      right = new V3(-flat.z, 0, flat.x),
      up = new V3().crossVectors(right, d).normalize(),
      kick = (this.shootT || 0) * (H.long ? 0.22 : 0.3);
    if (H.long) {
      r.twist('Spine1', 'y', -0.42 * w);
      // cheek down to the stock
      r.twist('Neck', 'x', 0.14 * w);
      r.twist('Head', 'z', 0.16 * w);
    }
    r.twist('Spine2', 'x', -Math.asin(clamp(d.y, -1, 1)) * 0.45 * w);
    this.group.updateMatrixWorld(true);
    // hands are placed from the shoulders, so the pose fits every build
    const sh = this.bone('RUpperArm').getWorldPosition(new V3()),
      c = sh.clone().add(this.bone('LUpperArm').getWorldPosition(new V3())).multiplyScalar(0.5),
      at = H.long
        ? sh.clone().addScaledVector(d, H.long - kick).addScaledVector(up, 0.02).addScaledVector(right, -0.05)
        : c.clone().addScaledVector(d, 0.52 - kick * 0.5).addScaledVector(up, 0.1 + kick * 0.5).addScaledVector(right, 0.015),
      dir = d.clone().addScaledVector(up, kick * (H.long ? 0.25 : 0.9)).normalize(),
      wrist = at.clone().addScaledVector(dir, -0.075).addScaledVector(up, -0.03).addScaledVector(right, 0.012);
    this.reach('R', wrist, w, H.long ? 0.9 : 0.45);
    r.palm('R', dir.clone().addScaledVector(up, -0.25), up.clone().addScaledVector(dir, 0.25), w);
    const o = H.off,
      l = at.clone().addScaledVector(dir, o[2]).addScaledVector(up, o[1]).addScaledVector(right, o[0]);
    if (H.long) {
      this.reach('L', l.clone().addScaledVector(dir, -0.07).addScaledVector(up, -0.045).addScaledVector(right, -0.02), w, 0.25);
      r.palm('L', dir.clone().addScaledVector(right, 0.45).addScaledVector(up, 0.25), dir.clone().multiplyScalar(0.4).addScaledVector(right, -0.7).addScaledVector(up, 0.5), w);
    } else {
      this.reach('L', wrist.clone().addScaledVector(right, -0.055).addScaledVector(up, -0.02).addScaledVector(dir, 0.01), w, 0.45);
      r.palm('L', dir.clone().addScaledVector(right, 0.55).addScaledVector(up, -0.2), up.clone().addScaledVector(dir, 0.3), w);
    }
    if (w > 0.4) {
      r.curl('R', 0.85, 0.5);
      r.reset('RFinger11');
      r.curl('L', H.long ? 0.62 : 0.8, 0.4);
    }
    // the gun itself follows the hand
    const h = this.bone('RHand').getWorldPosition(new V3());
    gun.position.copy(h).addScaledVector(dir, 0.058).addScaledVector(up, 0.028).addScaledVector(right, -0.012);
    gun.up.copy(up);
    gun.lookAt(gun.position.clone().add(dir));
  }
  makeGun() {
    const g = new THREE.Group();
    // stands where combat.js expects the part it stretches; the models below have their own lengths
    g.add(new THREE.Object3D());
    g.visible = false;
    this.G.scene.add(g);
    this.arm(g, 'pistol');
    return g;
  }
  // show the model that matches the weapon
  arm(g, id) {
    if (g.userData.id === id) return;
    g.userData.id = id;
    for (const c of [...g.children]) if (c.isMesh) g.remove(c);
    g.add(gunMesh(id));
  }
  place() {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
    const u = this.rising;
    if (!u) return;
    // getting up from the ground: roll upright through a crouch
    const dt = Math.min(0.05, (performance.now() - u.at) / 1000);
    u.at = performance.now();
    u.t += dt / 0.95;
    if (u.t >= 1) {
      this.rising = null;
      this.model.position.y = 0;
      return;
    }
    const k = smooth(u.t, 0.1, 0.95),
      Q = this.group.quaternion.clone();
    this.group.quaternion.copy(u.q).slerp(Q, k);
    this.group.position.addScaledVector(u.o, 1 - k);
    if (!this.rig.live) return;
    this.group.updateMatrixWorld(true);
    const b = Math.sin(Math.min(1, u.t * 1.15) * Math.PI);
    for (const [s, x] of [
      ['L', 0.15],
      ['R', -0.15],
    ]) {
      const W = (X, Y, Z) => new V3(X, Y, Z).applyQuaternion(this.group.quaternion);
      this.point(s + 'Thigh', s + 'Calf', W(x, -0.5, 0.8 * (s === 'L' ? 1 : 0.4)), b * 0.8);
      this.point(s + 'Calf', s + 'Foot', W(x * 0.5, -0.8, -0.6), b * 0.8);
      this.point(s + 'UpperArm', s + 'Forearm', W(x * 2.5, -0.7, 0.6), b * 0.7);
    }
  }
  // tumble as a rigid body after a hit
  knock(v, spin = 1) {
    if (this.rb) return;
    if (this.act) {
      if (this.act.k === 'argue') {
        const c = this.act.v;
        c.argue = null;
        c.driver = null;
        c.touched = true;
      }
      this.G.life.stop(this);
    }
    if (this.gun) this.gun.visible = false;
    this.rising = null;
    this.model.position.y = 0;
    const R = this.G.R;
    this.down = true;
    this.tDown = 0;
    const b = (this.rb = this.G.phys.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(this.pos.x, this.pos.y + 0.95, this.pos.z)
        .setRotation({ x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2) })
        .setAngularDamping(1.6)
        .setLinearDamping(0.25),
    ));
    this.G.phys.createCollider(
      R.ColliderDesc.capsule(0.58, 0.24).setMass(75).setFriction(0.9).setRestitution(0.05).setCollisionGroups(0x00020001),
      b,
    );
    b.setLinvel(v, true);
    b.setAngvel({ x: v.z * 0.5 * spin, y: (Math.random() - 0.5) * 4, z: -v.x * 0.5 * spin }, true);
  }
  downUpdate(dt) {
    this.tDown += dt;
    const t = this.rb.translation(),
      wet = t.y < WATER + 0.6 && t.y > -20 && inRiver(t.x, t.z);
    if (wet && t.y < WATER) {
      const l = this.rb.linvel(),
        k = Math.exp(-dt * 2.5);
      this.rb.setLinvel({ x: l.x * k, y: l.y * k + Math.min(1, WATER - t.y) * 16 * dt, z: l.z * k }, true);
    }
    const r = this.rb.rotation();
    this.group.position.set(t.x, t.y, t.z);
    this.group.quaternion.copy(r);
    this.model.position.y = -0.95;
    const l = this.rb.linvel(),
      sp = Math.hypot(l.x, l.y, l.z);
    this.locomotion(0, dt);
    if (!this.rig.live) return this.sunk(t, wet);
    this.group.updateMatrixWorld(true);
    const w = clamp(sp / 5, 0, 1),
      ti = performance.now() * 0.012;
    const limb = (a, c, x, y, z, k, m = 0.85) =>
      this.point(a, c, new V3(x + Math.sin(ti + k) * w, y + Math.cos(ti * 1.3 + k) * w, z).applyQuaternion(this.group.quaternion), m);
    // limp, and never the same way twice
    const g = this.gait;
    limb('LUpperArm', 'LForearm', 0.9, 0.5 - g, 0.2, 0);
    limb('LForearm', 'LHand', 0.4, 0.9 - g, 0.35, 1);
    limb('RUpperArm', 'RForearm', -0.9, g - 0.6, 0.25, 2);
    limb('RForearm', 'RHand', -0.2, g - 0.8, 0.45, 3);
    limb('LThigh', 'LCalf', 0.25, -1, 0.15 + g * 0.6, 4);
    limb('LCalf', 'LFoot', 0.1, -1, -0.2 - g * 0.7, 5);
    limb('RThigh', 'RCalf', -0.2, -1, 0.5 - g * 0.5, 1);
    limb('RCalf', 'RFoot', -0.1, -1, g * 0.4 - 0.5, 2);
    this.rig.twist('Head', 'y', (g - 0.5) * 1.6);
    this.sunk(t, wet);
  }
  sunk(t, wet) {
    this.pos.set(t.x, wet || t.y < 0 ? t.y - 0.3 : Math.max(0, t.y - 0.3), t.z);
  }
  rise() {
    const t = this.rb.translation(),
      lie = this.group.quaternion.clone();
    this.G.phys.removeRigidBody(this.rb);
    this.rb = null;
    this.down = false;
    this.model.position.y = 0;
    this.group.quaternion.identity();
    const wet = t.y < WATER + 0.6 && inRiver(t.x, t.z);
    this.pos.set(t.x, wet ? Math.max(t.y - 0.24, WATER - 1.35) : t.y > 100 ? 300.05 : Math.max(city.height(t.x, t.z), 0), t.z);
    if (!wet) this.rising = { q: lie, o: new V3(0, -0.95, 0).applyQuaternion(lie).add(t).sub(this.pos), t: 0, at: performance.now() };
  }
  remove() {
    if (this.gun) this.G.scene.remove(this.gun);
    if (this.rb) this.G.phys.removeRigidBody(this.rb);
    this.G.scene.remove(this.group);
    this.rig.dispose();
    this.dead = true;
  }
}
export class People {
  constructor(G) {
    this.G = G;
    this.peds = [];
    this.t = 0;
    this.next = 3;
    // each look takes about 17 MB of graphics memory
    this.cap = G.q.peds < 15 ? 6 : G.q.peds < 25 ? 9 : 14;
    setShadowDepth(G.sky.sun.shadow.camera);
  }
  // fetch more looks once the game is running, one at a time; weaker settings keep a limited number in memory and swap them
  async cast(dt) {
    if ((this.next -= dt) > 0 || this.busy) return;
    const A = this.G.assets,
      rest = STREET.filter((n) => !PEDS.includes(n));
    this.busy = true;
    try {
      if (!A.people[COPS[1]]) await need(A, COPS[1]);
      else if (rest.length) {
        const n = PEDS.length < this.cap ? rest[0] : any(rest);
        await need(A, n);
        PEDS.push(n);
        if (PEDS.length > this.cap) PEDS.shift();
        for (const k in A.people)
          if (!A.people[k].refs && !PEDS.includes(k) && !COPS.includes(k) && k !== SKINS[0]) {
            for (const t of [A.people[k].map, A.people[k].nor]) t.dispose();
            A.people[k].geo.dispose();
            delete A.people[k];
          }
      }
    } catch (e) {
      console.warn(e.message);
    }
    this.busy = false;
    this.next = PEDS.length < Math.min(this.cap, STREET.length) ? 1.5 : 70;
  }
  // everyone on foot belongs to one side of one street: e, side, s (distance along it), dir and a little sideways offset
  spawn(minD, maxD) {
    const c = this.G.focus,
      L = city.around(c.x, c.z, maxD);
    for (let n = 0; n < 24 && L.length; n++) {
      const e = L[Math.floor(Math.random() * L.length)],
        side = Math.random() < 0.5 ? 1 : -1,
        w = city.walkable(e, side);
      if (!w) continue;
      const s = w[0] + Math.random() * (w[1] - w[0]),
        off = Math.random() * 1.5 - 0.3,
        p = this.pt(e, side, s, off),
        d = Math.hypot(p.x - c.x, p.z - c.z);
      if (d < minD || d > maxD || (d < 45 && !this.G.hidden(p.x, p.z))) continue;
      const h = new Human(this.G, this.pick());
      Object.assign(h, { e, side, s, dir: Math.random() < 0.5 ? 1 : -1, off, walk: 1.15 + Math.random() * 0.5, hp: 40, idleT: Math.random() < 0.14 ? 8 : 0 });
      h.pos.copy(p);
      h.yaw = Math.random() * 6;
      this.peds.push(h);
      this.G.life.settle(h);
      return h;
    }
  }
  // prefer a look that is not already on show nearby
  pick() {
    let best = null,
      m = 1e9;
    for (let i = 0; i < 4; i++) {
      const n = any(PEDS),
        k = this.peds.reduce((c, h) => c + (h.name === n), 0);
      if (k < m) ((best = n), (m = k));
    }
    return best;
  }
  pt(e, side, s, off) {
    const q = city.side(e, side, s, off);
    return new V3(q.x, CURB, q.z);
  }
  scare(x, z, r) {
    for (const h of this.peds)
      if (!h.down && Math.hypot(h.pos.x - x, h.pos.z - z) < r) {
        h.fear = 7 + Math.random() * 5;
        if (h.cross || !h.e) continue;
        const p2 = this.pt(h.e, h.side, h.s + h.dir * 2, h.off);
        if (Math.hypot(p2.x - x, p2.z - z) < Math.hypot(h.pos.x - x, h.pos.z - z)) h.dir *= -1;
      }
  }
  update(dt) {
    const G = this.G,
      c = G.focus;
    if (!this.boot) this.cast(dt);
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.25;
      if (this.peds.reduce((n, h) => n + !h.cop, 0) < G.q.peds) this.spawn(this.boot ? 8 : 26, 85);
      for (let i = this.peds.length - 1; i >= 0; i--) {
        const h = this.peds[i],
          D = Math.hypot(h.pos.x - c.x, h.pos.z - c.z);
        if (h.gone || (D > 110 && !h.foe) || (h.down && h.tDown > 14 && (D > 30 || h.tDown > 30))) {
          if (h.act) {
            if (h.act.k === 'argue' && h.act.v.argue === h) h.act.v.argue = null;
            G.life.stop(h);
          }
          h.remove();
          this.peds.splice(i, 1);
        }
      }
    }
    for (const h of this.peds) {
      if (h.down) {
        h.downUpdate(dt);
        if (h.hp > 0 && h.tDown > 4.5 && h.rb && Math.abs(h.rb.linvel().y) < 0.5) {
          h.rise();
          if (!h.cop) G.life.rejoin(h);
          h.fear = 12;
        }
        continue;
      }
      if (h.cop) {
        G.combat.cop(h, dt);
        continue;
      }
      h.fear = Math.max(0, (h.fear || 0) - dt);
      if (G.life.ped(h, dt)) continue;
      if (h.idleT > 0 && !h.fear) {
        h.idleT -= dt;
        h.locomotion(0, dt);
        h.place();
        continue;
      }
      if (!h.e) G.life.rejoin(h);
      let sp = h.fear ? 3.9 : h.walk,
        tx,
        tz;
      if (h.cross) {
        const k = h.cross;
        tx = k.x;
        tz = k.z;
        const d = Math.hypot(tx - h.pos.x, tz - h.pos.z);
        h.pos.y = damp(h.pos.y, city.surface(h.pos.x, h.pos.z) === 1 ? 0 : CURB, 12, dt);
        if (d < 0.3) {
          Object.assign(h, { e: k.e, side: k.side, s: k.s, dir: k.dir ?? h.dir, cross: null });
        }
        if (!h.fear) sp = 1.7;
      } else {
        h.pos.y = CURB;
        h.s += h.dir * sp * dt;
        const w = city.walkable(h.e, h.side) || [0, h.e.path.len];
        if (h.s < w[0] || h.s > w[1]) {
          // at a corner: mostly carry on along the nearest pavement, sometimes over the road, else turn back
          const end = h.s > w[1],
            L = city.turns(h.e, h.side, end),
            t = L.length && L[Math.random() < 0.6 ? 0 : Math.floor(Math.random() * Math.min(4, L.length))];
          h.s = end ? w[1] : w[0];
          if (t && Math.random() < 0.9) {
            const q = this.pt(t.e, t.side, t.s, h.off);
            h.cross = { x: q.x, z: q.z, e: t.e, side: t.side, s: t.s, dir: t.dir };
            tx = q.x;
            tz = q.z;
          } else h.dir *= -1;
        }
        if (!h.cross) {
          const q = this.pt(h.e, h.side, h.s, h.off);
          tx = q.x;
          tz = q.z;
        }
      }
      const dx = tx - h.pos.x,
        dz = tz - h.pos.z,
        d = Math.hypot(dx, dz) || 1,
        st = Math.min(d, sp * dt * 1.15);
      let blocked = false;
      if (!h.fear) {
        const q = G.player;
        if (!q.car && Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z) < 0.75) blocked = true;
      }
      if (!blocked) {
        h.pos.x += (dx / d) * st;
        h.pos.z += (dz / d) * st;
      } else if (!h.cross) h.s -= h.dir * sp * dt;
      if (d > 0.004) {
        const y = Math.atan2(dx, dz);
        h.yaw += Math.atan2(Math.sin(y - h.yaw), Math.cos(y - h.yaw)) * Math.min(1, dt * 8);
      }
      h.locomotion(blocked ? 0 : sp, dt);
      h.place();
    }
  }
  // cars hitting pedestrians
  collide() {
    const G = this.G;
    for (const v of G.traffic.list) {
      const sp = Math.hypot(v.vel.x, v.vel.z);
      if (sp < 1.5) continue;
      const f = v.fwd,
        ex = v.spec.half[0] + 0.28,
        ez = v.spec.half[2] + 0.35;
      const test = (h) => {
        const dx = h.pos.x - v.pos.x,
          dz = h.pos.z - v.pos.z;
        return Math.abs(dx * f.x + dz * f.z) < ez && Math.abs(dx * f.z - dz * f.x) < ex && Math.abs(v.pos.y - h.pos.y) < 2;
      };
      for (const h of this.peds)
        if (!h.down && test(h)) {
          h.hp -= sp * 3.2;
          h.knock({ x: v.vel.x * 0.95, y: 1.5 + sp * 0.22, z: v.vel.z * 0.95 });
          G.onPedHit(h, v, sp);
        }
      const q = G.player;
      if (!q.car && !q.down && sp > 3.5 && test(q)) {
        q.hurt(sp * 2.6);
        q.knock({ x: v.vel.x * 0.9, y: 1.5 + sp * 0.2, z: v.vel.z * 0.9 });
        G.audio.thud(1);
      }
    }
  }
}
export class Player extends Human {
  constructor(G) {
    super(G, 'Male_Adult_09');
    const R = G.R;
    this.body = G.phys.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 0));
    this.col = G.phys.createCollider(R.ColliderDesc.capsule(0.6, 0.28).setCollisionGroups(0x00040001), this.body);
    const k = (this.kcc = G.phys.createCharacterController(0.02));
    k.enableAutostep(0.35, 0.15, true);
    k.enableSnapToGround(0.35);
    k.setMaxSlopeClimbAngle(0.9);
    k.setApplyImpulsesToDynamicBodies(true);
    k.setCharacterMass(80);
    this.vy = 0;
    this.hp = 100;
    this.car = null;
    this.ground = true;
    this.punchT = 0;
    this.mv = new V3();
    this.aim = 0;
    this.gun = this.makeGun();
    this.shootT = 0;
    this.stam = 1;
  }
  setSkin(name) {
    this.dress(name);
    this.place();
  }
  teleport(x, y, z, yaw) {
    this.pos.set(x, y, z);
    this.body.setTranslation({ x, y: y + 0.9, z }, true);
    this.body.setNextKinematicTranslation({ x, y: y + 0.9, z });
    this.vy = 0;
    if (yaw !== undefined) this.yaw = yaw;
    this.place();
  }
  hurt(d) {
    if (this.G.god) return;
    this.hp -= d;
    this.lastHurt = 0;
    this.G.hud.flash();
    if (this.hp <= 0) {
      this.hp = 0;
      this.G.wasted();
    }
  }
  knock(v) {
    if (this.car) return;
    super.knock(v);
    this.col.setEnabled(false);
    this.gun.visible = false;
  }
  step(dt, I, camYaw) {
    // fixed step movement
    if (this.car || this.down) return;
    const f = (I.k('KeyW') ? 1 : 0) - (I.k('KeyS') ? 1 : 0),
      s = (I.k('KeyD') ? 1 : 0) - (I.k('KeyA') ? 1 : 0),
      mv = Math.hypot(f, s) > 0;
    const feet = this.body.translation().y - 0.89,
      was = this.swim;
    this.swim = feet < WATER - 1.2 && inRiver(this.pos.x, this.pos.z);
    if (this.swim) {
      this.crouch = this.aiming = false;
      if (!was) this.G.splash?.(this.pos.x, this.pos.z, -this.vy);
    }
    if (I.k('ShiftLeft') && mv) this.crouch = false;
    const sprint = I.k('ShiftLeft') && !this.aiming && this.stam > 0.02,
      sp = !mv ? 0 : this.swim ? (sprint ? 3.4 : 2) : this.crouch ? 1.7 : this.aiming ? 1.6 : sprint ? 6.6 : I.k('AltLeft') ? 1.4 : 3.3;
    this.stam = clamp(this.stam + (sprint && mv ? -dt * 0.07 : dt * 0.12), 0, 1);
    let wx = 0,
      wz = 0;
    if (mv) {
      const a = camYaw + Math.atan2(-s, f);
      wx = Math.sin(a);
      wz = Math.cos(a);
      if (!this.aiming) this.want = a;
    }
    if (this.aiming) this.want = camYaw;
    if (this.want !== undefined && (mv || this.aiming))
      this.yaw += Math.atan2(Math.sin(this.want - this.yaw), Math.cos(this.want - this.yaw)) * Math.min(1, dt * 12);
    const ac = this.swim ? 3 : this.ground ? 12 : 2.5;
    this.mv.x = damp(this.mv.x, wx * sp, ac, dt);
    this.mv.z = damp(this.mv.z, wz * sp, ac, dt);
    if (this.ground && !this.swim && I.hit('Space')) {
      this.vy = 5.4;
      this.ground = false;
      this.jumpT = 0;
    }
    if (this.swim) this.vy = damp(this.vy, clamp((WATER - 1.35 - feet) * 4, -2, 2.2), 7, dt);
    else this.vy -= 14 * dt;
    this.kcc.computeColliderMovement(this.col, { x: this.mv.x * dt, y: this.vy * dt, z: this.mv.z * dt }, undefined, 0x00040001);
    const m = this.kcc.computedMovement(),
      t = this.body.translation();
    const g = this.kcc.computedGrounded();
    if (g) {
      if (this.vy < -11) this.hurt((-this.vy - 10) * 9);
      this.vy = Math.max(this.vy, -1);
      if (this.vy < 0) this.vy = -1;
    }
    this.air = g ? 0 : (this.air || 0) + dt;
    this.ground = !this.swim && (g || this.air < 0.1);
    const n = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    this.body.setNextKinematicTranslation(n);
    this.prev = this.cur || n;
    this.cur = n;
    this.real = Math.hypot(m.x, m.z) / dt;
  }
  // front crawl when moving, treading water when still; the head stays above the surface
  stroke(dt) {
    const k = this.sw,
      m = (this.mvk = damp(this.mvk || 0, clamp((this.real || 0) / 1.8, 0, 1), 4, dt)),
      L = m * 1.22 * k;
    this.gun.visible = false;
    this.aim = 0;
    this.low = 0;
    this.locomotion(0, dt);
    this.st = (this.st || 0) + dt * (2.2 + m * 2.6);
    const c = this.st,
      b = 1.62 * (1 - Math.cos(L)),
      f = 1.1 * Math.sin(L);
    this.model.position.y = 0;
    this.group.rotation.order = 'YXZ';
    this.group.rotation.x = L;
    this.group.position.y += b + Math.sin(c * 0.7) * 0.03 * k;
    this.group.position.x -= Math.sin(this.yaw) * f;
    this.group.position.z -= Math.cos(this.yaw) * f;
    this.group.updateMatrixWorld(true);
    const W = (x, y, z) => new V3(x, y, z).applyQuaternion(this.group.quaternion);
    for (const [s, x, o] of [
      ['L', 1, 0],
      ['R', -1, Math.PI],
    ]) {
      const a = c + o,
        u = [x * 0.9, -0.35 + Math.sin(a) * 0.1, 0.45 + Math.cos(a) * 0.3],
        v = [x * 0.25, Math.cos(a), Math.sin(a) * 0.9 + 0.1],
        q = u.map((e, i) => e + (v[i] - e) * m);
      this.point(s + 'UpperArm', s + 'Forearm', W(...q), k);
      this.point(s + 'Forearm', s + 'Hand', W(q[0] * 0.5, q[1] + 0.1, q[2] + 0.35), k);
      const h = Math.sin(c * 1.9 + o) * 0.28;
      this.point(s + 'Thigh', s + 'Calf', W(x * 0.12, -1, h + 0.25 * (1 - m)), k);
      this.point(s + 'Calf', s + 'Foot', W(x * 0.05, -1, h * 0.5 - 0.25), k);
    }
  }
  frame(dt, a, cam) {
    if (!(this.sw > 0.02)) this.group.rotation.x = 0;
    this.lastHurt = (this.lastHurt ?? 9) + dt;
    if (this.lastHurt > 6 && this.hp > 0 && this.hp < 60) this.hp = Math.min(60, this.hp + dt * 5);
    this.punchT = Math.max(0, this.punchT - dt);
    this.shootT = Math.max(0, this.shootT - dt);
    if (this.down) {
      this.downUpdate(dt);
      if (this.hp > 0 && this.tDown > 2.4) {
        this.rise();
        this.col.setEnabled(true);
        this.teleport(this.pos.x, this.pos.y + 0.05, this.pos.z);
        this.cur = this.prev = null;
      }
      return;
    }
    if (this.car) {
      this.seat(this.car);
      return;
    }
    if (this.cur)
      this.pos.set(
        this.prev.x + (this.cur.x - this.prev.x) * a,
        this.prev.y + (this.cur.y - this.prev.y) * a - 0.89,
        this.prev.z + (this.cur.z - this.prev.z) * a,
      );
    this.place();
    this.sw = damp(this.sw || 0, this.swim ? 1 : 0, 6, dt);
    if (this.sw > 0.02) {
      this.stroke(dt);
      return;
    }
    const speed = this.ground ? this.real || 0 : Math.min(this.v, 2.5);
    // while aiming the hips turn towards the way you walk and the chest stays on the target; backwards plays in reverse
    let side = this.aiming && speed > 0.3 ? wrap(Math.atan2(this.mv.x, this.mv.z) - this.yaw) : 0;
    this.back = Math.abs(side) > 1.75;
    if (this.back) side = wrap(side + Math.PI);
    this.hips = damp(this.hips || 0, side, 9, dt);
    this.aimed = this.aim > 0.3;
    this.locomotion(speed, dt);
    if (Math.abs(this.hips) > 0.02) {
      this.rig.twist('Pelvis', 'y', this.hips);
      this.rig.twist('Spine1', 'y', -this.hips);
    }
    // lean into turns and speed
    const lean = damp(this.lean || 0, clamp(wrap(this.yaw - (this.yw ?? this.yaw)) / Math.max(dt, 1e-3), -4, 4) * Math.min(this.v, 6) * 0.012, 7, dt);
    this.lean = lean;
    this.yw = this.yaw;
    if (Math.abs(lean) > 0.005) this.rig.twist('Pelvis', 'z', -lean);
    this.group.updateMatrixWorld(true);
    const Q = this.group.quaternion,
      W = (x, y, z) => new V3(x, y, z).applyQuaternion(Q);
    if (!this.ground) {
      this.point('LThigh', 'LCalf', W(0.1, -0.7, 0.7), 0.7);
      this.point('RThigh', 'RCalf', W(-0.1, -1, -0.2), 0.7);
      this.point('LUpperArm', 'LForearm', W(0.7, -0.2, 0.4), 0.6);
      this.point('RUpperArm', 'RForearm', W(-0.7, -0.2, 0.4), 0.6);
    }
    this.low = damp(this.low || 0, this.crouch && this.ground ? 1 : 0, 10, dt);
    this.model.position.y = 0;
    if (this.low > 0.02) {
      this.rig.twist('Spine', 'x', 0.3 * this.low);
      for (const s of ['L', 'R']) this.rig.twist(s + 'Thigh', 'x', -0.3 * this.low);
      this.squat(0.36 * this.low);
    }
    // knees give a little on landing
    if (this.ground && this.wasAir > 0.25) this.land = Math.min(1, this.wasAir * 1.4);
    this.wasAir = this.ground ? 0 : (this.wasAir || 0) + dt;
    this.land = damp(this.land || 0, 0, 8, dt);
    if (this.land > 0.03 && this.low < 0.1) this.squat(0.2 * this.land);
    this.aim = damp(this.aim, this.aiming ? 1 : 0, 14, dt);
    this.gun.visible = this.aim > 0.3;
    this.arm(this.gun, this.G.combat?.cur.id || 'pistol');
    if (this.aim > 0.02) {
      const d = new V3();
      cam.getWorldDirection(d);
      d.y += 0.03;
      this.pose(d, this.aim, this.gun);
    }
    // fists up around a punch: the shoulder drives it, the other hand guards the chin
    this.guard = damp(this.guard || 0, this.punchT > 0 ? 1 : 0, this.punchT > 0 ? 22 : 5, dt);
    if (this.guard > 0.03 && this.aim < 0.1) {
      const t = 1 - this.punchT / 0.38,
        k = this.punchT > 0 ? (t < 0.2 ? -t * 1.2 : t < 0.48 ? smooth(t, 0.2, 0.48) * 1.24 - 0.24 : 1 - smooth(t, 0.55, 1)) : 0,
        sx = this.punchSide ? -1 : 1,
        S = sx < 0 ? 'R' : 'L',
        O = sx < 0 ? 'L' : 'R',
        g = this.guard,
        at = (x, y, z) => W(x, y, z).add(this.group.position);
      this.rig.twist('Spine', 'y', -sx * 0.18 * k * g);
      this.rig.twist('Spine1', 'y', -sx * 0.45 * k * g);
      this.rig.twist('Spine1', 'x', 0.12 * g);
      this.group.updateMatrixWorld(true);
      this.reach(S, at(sx * (0.13 - 0.1 * k), 1.3 + 0.12 * k, 0.3 + 0.36 * k), g, 0.8);
      this.reach(O, at(-sx * 0.11, 1.36, 0.26), g, 0.5);
      this.rig.palm(S, W(-sx * 0.1, 0, 1), W(-sx * k, 1 - k * 0.7, 0), g);
      this.rig.palm(O, W(sx * 0.35, 0.7, 0.7), W(-sx * 0.3, 0.6, -0.6), g);
      this.rig.curl(S, g);
      this.rig.curl(O, g);
    }
  }
}
