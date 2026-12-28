// How people in the story behave: brawlers, guards with a field of view, runners, friends who shoot back, and cars that hunt.
import * as THREE from 'three';
const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp;
export const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r;
// is anything that never moves (a wall, the ground) between two points?
export function wall(G, a, b, short = 0.4) {
  const d = new V3().subVectors(b, a),
    L = d.length();
  if (L <= short) return false;
  d.divideScalar(L);
  return !!G.phys.castRay(new G.R.Ray(a, d), L - short, true, undefined, undefined, undefined, undefined, (c) => !c.parent());
}
export const head = (p, h = 1.1) => new V3(p.pos.x, p.pos.y + h, p.pos.z);

// ----- one gang, one colour: the same few models, with their clothes dyed -----
const DYED = new Map();
export function dye(h, colour) {
  h.group.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || /head|hair|opac|face/i.test(o.material.name)) return;
    const k = o.material.uuid + colour;
    let m = DYED.get(k);
    if (!m) {
      const s = o.material;
      m = s.clone();
      m.onBeforeCompile = s.onBeforeCompile;
      m.customProgramCacheKey = s.customProgramCacheKey;
      m.color.multiply(new THREE.Color(colour));
      DYED.set(k, m);
    }
    o.material = m;
  });
}

// ----- brains: called instead of the police one; return true to fall through to it (stand and shoot) -----
export const fist = (G) => (h, dt) => {
  const p = G.player;
  h.gun.visible = false;
  if (G.over || p.down || p.car) {
    G.life.walk(h, p.pos.x, p.pos.z, p.car && !near(h.pos, p.pos, 5) ? 3 : 0, dt);
    return false;
  }
  const a = (h.ix || 0) * 2.1,
    d = Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z),
    D = d < 1.5 ? G.life.walk(h, p.pos.x, p.pos.z, d > 1.1 ? 1.5 : 0, dt) : G.life.walk(h, p.pos.x + Math.sin(a), p.pos.z + Math.cos(a), 3.7, dt);
  h.hit = Math.max(0, (h.hit ?? 0.7) - dt);
  h.sw = Math.max(0, (h.sw || 0) - dt);
  if (d < 1.55 && !h.hit) {
    h.hit = 1.15 + Math.random() * 0.8;
    h.sw = 0.3;
    p.hurt(6);
    G.audio.thud(0.5);
  }
  if (d < 12) {
    h.group.updateMatrixWorld(true);
    const k = Math.sin((1 - h.sw / 0.3) * Math.PI) * (h.sw ? 1 : 0);
    G.life.arm(h, 'R', [-0.3 + k * 0.2, -0.35 + k * 0.35, 0.6 + k * 0.4], [0.15, 0.8 - k * 0.8, 0.5 + k * 0.5]);
    G.life.arm(h, 'L', [0.3, -0.4, 0.6], [-0.15, 0.85, 0.5]);
  }
  return D < 0;
};
// runs from one point to the next; a little slower than a player with breath left
export const runner = (G, pts, sp) => (h, dt) => {
  const p = G.player,
    k = (h.k ||= 0),
    q = pts[Math.min(k, pts.length - 1)],
    d = Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z);
  h.gun.visible = false;
  h.trip = Math.max(0, (h.trip || 0) - dt);
  if (h.trip <= 0 && Math.random() < dt * 0.07) h.trip = 0.7;
  if (G.life.walk(h, q.x, q.z, h.held ? 0 : sp * clamp(1.12 - d * 0.006, 0.62, 1.1) * (h.trip > 0 ? 0.55 : 1), dt) < 2.2) h.k++;
  return false;
};
// walks a beat and watches a wedge of ground in front; `caught` is told when the alarm goes
const WEDGE = 0.62;
let fan;
export function cone(G) {
  fan ||= new THREE.CircleGeometry(1, 20, Math.PI / 2 - WEDGE, WEDGE * 2).rotateX(-Math.PI / 2).rotateY(Math.PI);
  const m = new THREE.Mesh(
    fan,
    new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  m.renderOrder = 3;
  G.scene.add(m);
  return m;
}
export const guard = (G, beat, caught) => (h, dt) => {
  const p = G.player,
    dx = p.pos.x - h.pos.x,
    dz = p.pos.z - h.pos.z,
    d = Math.hypot(dx, dz) || 1,
    q = beat[(h.k ||= 0) % beat.length];
  h.gun.visible = false;
  h.wait = Math.max(0, (h.wait || 0) - dt);
  h.sus ??= 0;
  if (h.sus > 0.35) {
    // heard something: stop and turn that way
    const y = Math.atan2(h.hear.x - h.pos.x, h.hear.z - h.pos.z);
    h.yaw += Math.atan2(Math.sin(y - h.yaw), Math.cos(y - h.yaw)) * Math.min(1, dt * 3);
    h.locomotion(0, dt);
    h.place();
  } else if (h.wait > 0) {
    h.yaw += Math.sin(G.world.t * 1.3 + (h.ix || 0) * 2) * dt * 0.7;
    h.locomotion(0, dt);
    h.place();
  } else if (G.life.walk(h, q.x, q.z, 1.25, dt) < 0.6) {
    h.k++;
    h.wait = 1.6 + Math.random() * 1.4;
  }
  const reach = p.crouch ? 10 : 16,
    f = (dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) / d,
    loud = !p.crouch && (p.real || 0) > 2.4 && d < 6.5;
  h.look = (h.look || 0) - dt;
  if (h.look <= 0) {
    h.look = 0.12;
    h.sees = d < reach && f > Math.cos(WEDGE) && !G.combat.blocked(new V3(h.pos.x, h.pos.y + 1.5, h.pos.z), new V3(p.pos.x, p.pos.y + (p.crouch ? 0.7 : 1.3), p.pos.z));
  }
  if (h.sees || loud) h.hear = { x: p.pos.x, z: p.pos.z };
  h.sus = clamp(h.sus + dt * (h.sees ? 0.55 + 2.2 * (1 - d / reach) : loud ? 0.5 : -0.4), 0, 1);
  if (h.sees && h.sus > 0.4 && !h.line) G.life.say(h, 'spot');
  const c = h.cone;
  c.position.set(h.pos.x, h.pos.y + 0.06, h.pos.z);
  c.rotation.y = h.yaw;
  c.scale.setScalar(reach);
  c.material.color.setHex(h.sus > 0.6 ? 0xff5a3c : h.sus > 0.15 ? 0xffd34d : 0x7dffb0);
  if (h.sus >= 1) caught(h);
  return false;
};
// attacks a doorway until the player gets close or shoots
export const raider = (G, door, bite) => (h, dt) => {
  const p = G.player,
    d = Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z);
  if (h.hp < h.full || d < 13) {
    h.cross_ = 1;
    return true;
  }
  h.gun.visible = false;
  const a = (h.ix || 0) * 1.7,
    D = G.life.walk(h, door.x + Math.sin(a) * 1.6, door.z + Math.cos(a) * 1.6, near(h.pos, door, 3.4) ? 0 : 3.6, dt);
  if (D < 4.5) {
    bite(dt);
    if (Math.random() < dt * 1.4) {
      G.audio.crash(0.25);
      h.sw = 0.3;
    }
    h.sw = Math.max(0, (h.sw || 0) - dt);
    h.group.updateMatrixWorld(true);
    G.life.arm(h, 'R', [-0.3, h.sw ? 0.1 : 0.7, 0.6], [0.1, h.sw ? -0.2 : 1, 0.8]);
  }
  return false;
};
// a friend on foot: stays close to a post and shoots whoever is nearest
export const friend = (G, post, foes) => (h, dt) => {
  let b = null,
    m = 34;
  for (const q of foes()) {
    if (q.down || q.hp <= 0) continue;
    const d = Math.hypot(q.pos.x - h.pos.x, q.pos.z - h.pos.z);
    if (d < m) ((m = d), (b = q));
  }
  h.gun.visible = false;
  h.fire = (h.fire || 1) - dt;
  if (!b) {
    G.life.walk(h, post.x, post.z, near(h.pos, post, 0.8) ? 0 : 2.6, dt);
    return false;
  }
  h.yaw = Math.atan2(b.pos.x - h.pos.x, b.pos.z - h.pos.z);
  h.locomotion(0, dt);
  h.place();
  h.group.updateMatrixWorld(true);
  h.gun.visible = true;
  h.pose(new V3(b.pos.x - h.pos.x, b.pos.y - h.pos.y - 0.1, b.pos.z - h.pos.z).normalize(), 1, h.gun);
  if (h.fire > 0) return false;
  h.fire = 0.9 + Math.random() * 0.9;
  if (wall(G, head(h, 1.4), head(b))) return false;
  G.audio.shot(0.35);
  G.puff(h.gun.position.x, h.gun.position.y, h.gun.position.z, { c: [8, 5, 2], a: 1, s: 0.3, life: 0.06, g: 0.01, sp: 0 });
  if (Math.random() < 0.38) {
    b.hp -= 14;
    if (b.hp <= 0) b.knock({ x: Math.sin(h.yaw) * 3, y: 1.3, z: Math.cos(h.yaw) * 3 }, 0.7);
  }
  return false;
};

// ----- cars -----
// where a pursuing car should steer: from behind it goes for the rear corner, then turns in once it is there
export function ram(c, q) {
  const sp = Math.hypot(q.vel.x, q.vel.z),
    T = { x: q.pos.x, z: q.pos.z, vx: q.vel.x, vz: q.vel.z, v: Math.max(3, sp) };
  if (!c || sp < 9) return T;
  const f = q.fwd,
    dx = c.pos.x - q.pos.x,
    dz = c.pos.z - q.pos.z,
    al = dx * f.x + dz * f.z,
    la = dx * f.z - dz * f.x;
  if (al > -1.5 || al < -24) return T;
  c.flank ||= la > 0 ? 1 : -1;
  const k = al < -5.2 ? 2 : 0.3;
  T.x += f.z * c.flank * k - f.x * 1.7;
  T.z += -f.x * c.flank * k - f.z * 1.7;
  return T;
}
// follows a list of places at racing speed; `at.k` is the next one
export function along(pts, at, loop) {
  return () => {
    const q = pts[loop ? at.k % pts.length : Math.min(at.k, pts.length - 1)];
    return { x: q.x, z: q.z, vx: 0, vz: 0, v: 9, k: 'r' + at.id };
  };
}
// a nudge on the rear corner at speed turns a car sideways; returns true if that just happened
export function pit(a, b) {
  if (b.spec.bike || a.spec.bike || a.speed < 9 || b.speed < 7) return false;
  const f = b.fwd,
    dx = a.pos.x - b.pos.x,
    dz = a.pos.z - b.pos.z,
    al = dx * f.x + dz * f.z,
    la = dx * f.z - dz * f.x,
    in_ = -(a.vel.x - b.vel.x) * f.z * Math.sign(la) + (a.vel.z - b.vel.z) * f.x * Math.sign(la);
  if (al > -1 || al < -5 || Math.abs(la) < 0.7 || Math.abs(la) > 2.35 || a.fwd.x * f.x + a.fwd.z * f.z < 0.75 || in_ < 0.9) return false;
  const w = b.phys.body.angvel();
  b.phys.body.setAngvel({ x: w.x, y: w.y + Math.sign(la) * 2.5, z: w.z }, true);
  return true;
}
