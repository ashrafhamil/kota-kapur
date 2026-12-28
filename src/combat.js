// Weapons, officers on foot, roadblocks, the helicopter, and what happens to cars that take too much.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Human } from './people.js';
import { Vehicle } from './vehicles.js';
import { city } from './city.js';
const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp,
  damp = THREE.MathUtils.damp,
  R_ = () => Math.random() - 0.5,
  STATIC = 0xffff0001;
export const WEAPONS = [
  // dmg per pellet, seconds between shots, spread, range, magazine, price, gun length
  { id: 'pistol', name: 'Pistol', dmg: 25, gap: 0.16, spread: 0.004, range: 160, mag: 15, ammo: Infinity, price: 0, len: 1 },
  {
    id: 'smg',
    name: 'Submesingan',
    dmg: 16,
    gap: 0.085,
    spread: 0.022,
    range: 120,
    mag: 32,
    auto: 1,
    price: 2500,
    pack: 160,
    ammoPrice: 250,
    len: 1.7,
  },
  {
    id: 'shotgun',
    name: 'Senapang patah',
    dmg: 13,
    gap: 0.75,
    spread: 0.05,
    range: 45,
    mag: 6,
    pellets: 7,
    price: 4000,
    pack: 36,
    ammoPrice: 300,
    len: 3,
  },
  {
    id: 'rifle',
    name: 'Raifal',
    dmg: 32,
    gap: 0.11,
    spread: 0.01,
    range: 220,
    mag: 30,
    auto: 1,
    price: 9000,
    pack: 150,
    ammoPrice: 450,
    len: 3.4,
  },
];

export class Combat {
  constructor(G) {
    this.G = G;
    this.w = 0;
    this.gap = 0;
    this.reload = 0;
    this.mags = WEAPONS.map((w) => w.mag);
    this.bt = 12;
    this.heli = null;
    this.t = 0;
  }
  get owned() {
    return this.G.shop.d.guns;
  }
  get cur() {
    return WEAPONS[this.w];
  }
  spare(i = this.w) {
    return WEAPONS[i].ammo === Infinity ? Infinity : this.owned[WEAPONS[i].id] || 0;
  }
  has(i) {
    return !i || this.owned[WEAPONS[i].id] !== undefined;
  }
  pick(i) {
    if (!this.has(i) || i === this.w) return;
    this.w = i;
    this.reload = 0;
    this.gap = 0.25;
    const g = this.G.player.gun,
      k = this.cur.len;
    g.children[0].scale.z = k;
    g.children[0].position.z = 0.06 + (k - 1) * 0.075;
    this.G.hud.msg(this.cur.name, 1.2, 'car');
  }

  // ----- the player's trigger -----
  controls(dt) {
    const G = this.G,
      I = G.I,
      p = G.player,
      w = this.cur;
    this.gap = Math.max(0, this.gap - dt);
    if (this.reload > 0 && (this.reload -= dt) <= 0) this.fill();
    if (!G.shop.at) for (let i = 0; i < WEAPONS.length; i++) if (I.hit('Digit' + (i + 1))) this.pick(i);
    if (p.car || p.down) {
      p.aiming = false;
      return;
    }
    if (I.hit('KeyC')) p.crouch = !p.crouch;
    if (I.hit('KeyR')) this.start();
    p.aiming = !!I.mb[2] && !G.hud.big && !G.story.lens;
    const click = I.click(0);
    if (!p.aiming) {
      if (click && p.punchT <= 0) G.punch();
      return;
    }
    if (!(click || (w.auto && I.mb[0])) || this.gap > 0 || this.reload > 0) return;
    if (this.mags[this.w] <= 0) return this.start();
    this.fire();
  }
  start() {
    const m = this.cur.mag;
    if (this.reload > 0 || this.mags[this.w] >= m) return;
    if (!this.spare()) return this.G.hud.msg('Peluru habis', 1.2, 'warn');
    this.reload = 1.1;
    this.G.audio.door();
  }
  fill() {
    this.reload = 0;
    const need = this.cur.mag - this.mags[this.w],
      n = Math.min(need, this.spare());
    this.mags[this.w] += n;
    if (this.cur.ammo !== Infinity) {
      this.owned[this.cur.id] -= n;
      this.G.shop.save();
    }
  }
  fire() {
    const G = this.G,
      w = this.cur,
      p = G.player;
    this.gap = w.gap;
    this.mags[this.w]--;
    p.shootT = Math.min(0.16, w.gap);
    G.audio.shot(w.pellets ? 1.25 : 1, w.id);
    const o = G.cam.position.clone(),
      d0 = G.cam.getWorldDirection(new V3());
    o.addScaledVector(d0, p.pos.distanceTo(o) * 0.8);
    const g = p.gun.position;
    G.puff(g.x + d0.x * 0.25 * w.len, g.y + 0.05, g.z + d0.z * 0.25 * w.len, {
      c: [9, 6, 2],
      a: 1,
      s: 0.28,
      gr: 1,
      life: 0.06,
      sp: 0,
      vy: 0,
      g: 0.01,
    });
    for (let i = 0; i < (w.pellets || 1); i++) {
      const s = w.spread * (p.crouch ? 0.6 : 1),
        d = d0
          .clone()
          .add(new V3(R_() * 2 * s, R_() * 2 * s, R_() * 2 * s))
          .normalize();
      this.bullet(o, d, w);
    }
    G.people.scare(p.pos.x, p.pos.z, 55);
    G.crime(0.06 / (w.auto ? 3 : 1));
    G.story.heard();
    G.camPitch -= 0.006 + w.dmg * 0.00025;
    G.shake = Math.max(G.shake || 0, 0.12);
    if (this.mags[this.w] <= 0) this.start();
  }
  bullet(o, d, w) {
    const G = this.G,
      hit = G.phys.castRay(new G.R.Ray(o, d), w.range, true, undefined, undefined, G.player.col);
    let t = hit ? hit.timeOfImpact : w.range,
      ped = null;
    for (const h of G.places.in ? G.places.in.people : G.people.peds) {
      if (h.down || h.ally) continue;
      const c = new V3(h.pos.x, h.pos.y + 0.95, h.pos.z).sub(o),
        k = c.dot(d);
      if (k < 0 || k > t) continue;
      c.addScaledVector(d, -k);
      if (Math.hypot(c.x, c.z) < 0.32 && Math.abs(c.y) < 0.95) {
        t = k;
        ped = h;
      }
    }
    const H = this.heli;
    if (H && H.hp > 0) {
      const c = H.g.position.clone().sub(o),
        k = c.dot(d);
      if (k > 0 && k < Math.max(t, 160) && c.addScaledVector(d, -k).length() < 2.6) {
        H.hp -= w.dmg;
        G.crime(0.05);
        G.puff(H.g.position.x, H.g.position.y, H.g.position.z, { c: [0.3, 0.3, 0.3], a: 0.4, s: 0.6 });
        return;
      }
    }
    const p = o.clone().addScaledVector(d, t);
    if (ped) {
      ped.hp -= w.dmg;
      G.crime(ped.cop ? 0.5 : 0.6 / (w.pellets || 1), ped);
      if (ped.hp <= 0) ped.knock({ x: d.x * 3.2, y: 1.4, z: d.z * 3.2 }, 0.7);
      else ped.fear = ped.cop ? 0 : 14;
      return;
    }
    if (!hit) return;
    for (let i = 0; i < 3; i++) G.puff(p.x, p.y, p.z, { c: [0.6, 0.57, 0.52], a: 0.5, s: 0.08, gr: 0.9, life: 0.5, sp: 1.6 });
    const b = hit.collider.parent();
    if (!b) return;
    if (b.isDynamic()) b.applyImpulseAtPoint({ x: d.x * w.dmg * 10, y: 0, z: d.z * w.dmg * 10 }, p, true);
    const v = G.traffic.list.find((q) => q.phys.body.handle === b.handle);
    if (v) {
      v.rest(false);
      v.touched = true;
      v.health = Math.max(0, v.health - w.dmg * 0.36 * (1 - 0.22 * (v.mods?.armor || 0)));
      v.dirt = (100 - v.health) / 90;
      if (v.ai && !v.siren && !v.foe) {
        v.ai.panic = true;
        v.ai.cruise = 23;
      }
      G.crime(v.siren ? 0.5 / (w.pellets || 1) : 0.15 / (w.pellets || 1), v);
    }
  }

  // ----- wrecks -----
  explode(v) {
    const G = this.G,
      x = v.pos.x,
      y = v.pos.y,
      z = v.pos.z;
    v.blown = true;
    v.dirt = 1;
    v.paint.setHex(0x0b0b0b);
    v.siren = false;
    if (v.driver === 'npc') {
      v.driver = null;
      v.ai = null;
    }
    v.touched = true;
    for (let i = 0; i < 26; i++)
      G.puff(
        x + R_() * 2,
        y + 0.6,
        z + R_() * 2,
        i < 14
          ? { c: [7, 2.6, 0.5], a: 0.95, s: 1.3, gr: 5, life: 0.55, sp: 9, vy: 3 }
          : { c: [0.05, 0.05, 0.05], a: 0.75, s: 1.6, gr: 3.2, life: 3.2, sp: 4, vy: 3.2 },
      );
    const dp = G.player.pos.distanceTo(v.pos);
    if (dp < 140) {
      G.audio.crash(clamp(1.6 - dp / 100, 0.1, 1.5));
      G.audio.thud(clamp(1.5 - dp / 80, 0.1, 1.5));
      G.shake = Math.max(G.shake || 0, clamp(1.1 - dp / 60, 0, 1));
    }
    v.dent({ x: x - v.fwd.x, y, z: z - v.fwd.z }, 0.5);
    v.phys.body.applyImpulse({ x: 0, y: v.spec.mass * 5, z: 0 }, true);
    const push = (q, r) => {
      const dx = q.x - x,
        dz = q.z - z,
        d = Math.hypot(dx, dz) || 0.1;
      return d < r && Math.abs(q.y - y) < 5 ? { k: 1 - d / r, x: dx / d, z: dz / d } : null;
    };
    if (v.driver === 'player') {
      G.player.hurt(200);
    } else {
      const e = !G.player.car && push(G.player.pos, 8);
      if (e) {
        G.player.hurt(e.k * 130);
        if (G.player.hp > 0 && !G.player.down) G.player.knock({ x: e.x * 7 * e.k, y: 4 * e.k, z: e.z * 7 * e.k });
      }
    }
    for (const h of G.people.peds) {
      const e = !h.down && push(h.pos, 8);
      if (e) {
        h.hp -= e.k * 120;
        h.knock({ x: e.x * 8 * e.k, y: 4, z: e.z * 8 * e.k });
      }
    }
    for (const o of G.traffic.list) {
      if (o === v) continue;
      const e = push(o.pos, 7.5);
      if (e) {
        o.rest(false);
        o.touched = true;
        o.health = Math.max(0, o.health - e.k * 85);
        o.phys.body.applyImpulse({ x: e.x * e.k * o.spec.mass * 5, y: e.k * o.spec.mass * 3, z: e.z * e.k * o.spec.mass * 5 }, true);
      }
    }
    G.people.scare(x, z, 60);
    if (dp < 70 && this.G.wanted > 0) G.crime(0.5);
  }

  // ----- police -----
  // is there anything solid between two points?
  blocked(a, b) {
    const d = new V3().subVectors(b, a),
      L = d.length();
    if (L < 0.5) return false;
    d.divideScalar(L);
    const p = this.G.player;
    return !!this.G.phys.castRay(new this.G.R.Ray(a, d), L - 0.4, true, undefined, undefined, p.col, p.car?.phys.body);
  }
  shootAt(from, hit, dmg) {
    const G = this.G,
      p = G.player,
      to = new V3(p.pos.x, p.pos.y + (p.car ? 0.5 : p.crouch ? 0.55 : 1.15), p.pos.z),
      d = from.distanceTo(to);
    G.audio.shot(clamp(0.6 - d / 140, 0.08, 0.5), 'pistol');
    G.puff(from.x, from.y, from.z, { c: [8, 5, 2], a: 1, s: 0.3, life: 0.06, g: 0.01, sp: 0 });
    if (this.blocked(from, to)) return false;
    if (Math.random() > hit * clamp(1.25 - d / 60, 0.2, 1) * (p.crouch ? 0.6 : 1) * ((p.real || 0) > 4 && !p.car ? 0.55 : 1)) return false;
    if (p.car) {
      p.car.health = Math.max(0, p.car.health - dmg * 0.5 * (1 - 0.22 * (p.car.mods?.armor || 0)));
      p.hurt(dmg * 0.25);
    } else p.hurt(dmg);
    return true;
  }
  officer(x, z, y = 0, skin = 'Police_Male_01') {
    const G = this.G,
      h = new Human(G, skin);
    Object.assign(h, { cop: 1, hp: 70, dir: 1, off: 0, walk: 1, fire: 0.8 + Math.random() });
    h.pos.set(x, y, z);
    h.gun = h.makeGun();
    G.people.peds.push(h);
    return h;
  }
  // one officer: run at the suspect, stop to shoot from three stars up, arrest at close range below that
  cop(h, dt) {
    const G = this.G,
      p = G.player;
    // people in the story think for themselves; true means: carry on below, stand and shoot
    if (h.brain && !h.brain(h, dt)) return;
    const dx = p.pos.x - h.pos.x,
      dz = p.pos.z - h.pos.z,
      d = Math.hypot(dx, dz) || 1,
      w = h.foe ? (d < 42 || h.hp < 60 ? 3 : 0) : Math.ceil(G.wanted);
    if (!w || G.over) {
      h.gun.visible = false;
      h.idle = (h.idle || 0) + dt;
      h.locomotion(0, dt);
      h.place();
      if (h.idle > 12 && d > 25 && !h.foe) h.gone = true;
      return;
    }
    h.idle = 0;
    const eye = new V3(h.pos.x, h.pos.y + 1.45, h.pos.z);
    h.see = (h.see || 0) - dt;
    if (h.see <= 0) {
      h.see = 0.3;
      h.clear = !this.blocked(eye, new V3(p.pos.x, p.pos.y + 1.1, p.pos.z));
    }
    const armed = w >= 3,
      hold = armed && h.clear && d < 17 && d > 3,
      sp = d < 1.3 || hold ? 0 : p.car && Math.abs(p.car.speed) > 6 ? 2.4 : 4.7;
    G.life.walk(h, p.pos.x, p.pos.z, sp, dt);
    h.gun.visible = false;
    if (armed && h.clear && d < 45) {
      h.group.updateMatrixWorld(true);
      h.gun.visible = true;
      h.pose(new V3(dx, p.pos.y - h.pos.y - 0.1, dz).normalize(), 1, h.gun);
      h.fire -= dt;
      if (h.fire <= 0) {
        h.fire = 0.55 + Math.random() * 0.9;
        this.shootAt(h.gun.position.clone(), h.foe ? 0.2 - 0.03 * (h.soft || 0) : 0.42, 9);
      }
    }
  }
  update(dt) {
    const G = this.G,
      p = G.player,
      w = Math.ceil(G.wanted),
      T = G.traffic,
      tgt = () => {
        const v = p.car;
        return { x: p.pos.x, z: p.pos.z, vx: v ? v.vel.x : 0, vz: v ? v.vel.z : 0, v: v ? Math.hypot(v.vel.x, v.vel.z) : 0 };
      };
    for (const v of T.list)
      if (v.health <= 0 && !v.blown && !v.sunk) {
        v.burn = (v.burn || 0) + dt;
        if (G.near(v.pos, 90) && Math.random() < dt * 22)
          G.puff(v.pos.x + v.fwd.x * 1.5 + R_(), v.pos.y + 0.6, v.pos.z + v.fwd.z * 1.5 + R_(), {
            c: [5, 1.7, 0.3],
            a: 0.8,
            s: 0.4,
            gr: 0.8,
            vy: 2,
            life: 0.5,
          });
        if (v.driver === 'player') G.hud.msg('Keluar cepat!', 0.3, 'warn');
        if (v.burn > 4) this.explode(v);
      }
    const feet = G.people.peds.filter((h) => h.cop && !h.foe && !h.down);
    G.foot = w && !G.over ? feet.reduce((m, h) => Math.min(m, h.pos.distanceTo(p.pos)), 1e9) : 1e9;
    if (w && !G.over) {
      // officers get out once their car has caught up with someone slow or on foot
      if (!p.car || Math.abs(p.car.speed) < 3)
        for (const c of T.list)
          if (c.siren && !c.crewOut && c.health > 0 && Math.abs(c.speed) < 4 && c.pos.distanceTo(p.pos) < 26 && feet.length < 2 + w) {
            c.crewOut = true;
            for (const s of w >= 3 ? [-1, 1] : [-1]) {
              const h = this.officer(c.pos.x + c.fwd.z * 1.9 * s, c.pos.z - c.fwd.x * 1.9 * s);
              h.yaw = Math.atan2(c.fwd.x, c.fwd.z);
            }
            G.audio.door();
          }
      if (w >= 3 && p.car && Math.hypot(p.car.vel.x, p.car.vel.z) > 9 && (this.bt -= dt) <= 0) this.bt = this.block(tgt) ? 34 - w * 3 : 1.5;
      if (w >= 4 && !this.heli && (this.ht = (this.ht || 0) + dt) > 4) this.scramble();
    }
    if (this.heli) this.fly(dt, w);
  }
  // cars parked across the road, a little way ahead of where the player is driving
  block(tgt) {
    const G = this.G,
      v = G.player.car,
      sp = Math.hypot(v.vel.x, v.vel.z) || 1,
      n = city.nearest(v.pos.x, v.pos.z);
    if (!n || n.d > n.e.w / 2 + 2) return false;
    const q = n.e.path.at(n.s),
      fwd = q.fx * v.vel.x + q.fz * v.vel.z > 0;
    let e = n.e,
      node = fwd ? e.b : e.a,
      left = 125 - (fwd ? e.path.len - n.s : n.s),
      d = [((fwd ? 1 : -1) * v.vel.x) / sp, ((fwd ? 1 : -1) * v.vel.z) / sp],
      at = null;
    d = [v.vel.x / sp, v.vel.z / sp];
    for (let k = 0; k < 12 && !at; k++) {
      const L = city.at[node]
        .filter((o) => o !== e)
        .map((o) => {
          const out = o.a === node,
            p = o.path.at(out ? 0.5 : o.path.len - 0.5),
            s = out ? 1 : -1;
          return { o, out, f: [p.fx * s, p.fz * s], k: (p.fx * d[0] + p.fz * d[1]) * s };
        })
        .sort((x, y) => y.k - x.k);
      if (!L.length || L[0].k < 0.2) return false;
      const b = L[0];
      if (left < b.o.path.len && b.o.path.len > 26) {
        const s = Math.min(b.o.path.len - 13, Math.max(13, left)),
          p = b.o.path.at(b.out ? s : b.o.path.len - s),
          m = b.out ? 1 : -1;
        at = { x: p.x, z: p.z, f: [p.fx * m, p.fz * m], w: b.o.w };
      }
      left -= b.o.path.len;
      e = b.o;
      node = b.out ? e.b : e.a;
      d = b.f;
    }
    if (!at) return false;
    const D = Math.hypot(at.x - v.pos.x, at.z - v.pos.z);
    if (D < 55 || (!G.hidden(at.x, at.z) && D < 85)) return false;
    const [fx, fz] = at.f,
      m = Math.max(1, Math.min(Math.ceil(G.wanted) - 2, Math.floor((at.w + 1.5) / 5)));
    let c = 0;
    for (let i = 0; i < m; i++) {
      const o = (i - (m - 1) / 2) * 5.2,
        x = at.x - fz * o,
        z = at.z + fx * o;
      if (G.traffic.list.some((q) => Math.hypot(q.pos.x - x, q.pos.z - z) < 4.5)) continue;
      const u = new Vehicle(G, 'police', x, 0.05, z, Math.atan2(-fz, fx) + R_() * 0.3);
      Object.assign(u, { siren: true, block: true, crewOut: true, touched: true, ai: { cop: 1, target: tgt, cruise: 0 } });
      G.traffic.list.push(u);
      this.officer(x + fx * 2.4, z + fz * 2.4);
      c++;
    }
    if (c) G.hud.msg('Sekatan jalan di depan', 2.2, 'warn');
    return c > 0;
  }
  // ----- helicopter -----
  scramble() {
    const G = this.G,
      mat = (c, r = 0.4, m = 0.3) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }),
      g = new THREE.Group(),
      add = (geo, m, x, y, z) => {
        const q = new THREE.Mesh(geo, m);
        q.position.set(x, y, z);
        q.castShadow = true;
        g.add(q);
        return q;
      },
      dark = mat(0x0c1118),
      white = mat(0xd9dde0);
    add(new THREE.SphereGeometry(1, 24, 16).scale(1.05, 1.1, 1.9), dark, 0, 0, 0.2);
    add(new THREE.SphereGeometry(0.92, 20, 14).scale(1, 0.95, 1.2), mat(0x1b2a38, 0.05, 0.8), 0, 0.08, 1.12);
    add(new THREE.CylinderGeometry(0.16, 0.42, 4.6, 12).rotateX(-Math.PI / 2), dark, 0, 0.3, -3.6);
    add(new THREE.BoxGeometry(0.08, 1.3, 0.7), white, 0, 0.85, -5.7);
    add(new THREE.BoxGeometry(2.12, 0.28, 1.5), white, 0, -0.15, 0);
    add(new THREE.CylinderGeometry(0.12, 0.16, 0.5, 10), dark, 0, 1.25, 0);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8).rotateX(Math.PI / 2), dark, s * 0.95, -1.4, 0.2);
      for (const z of [-0.6, 0.9]) add(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), dark, s * 0.85, -1.05, z);
    }
    const blade = new THREE.BoxGeometry(0.26, 0.04, 10.4),
      rot = add(mergeGeometries([blade, blade.clone().rotateY(Math.PI / 2)]), dark, 0, 1.52, 0),
      tail = add(new THREE.BoxGeometry(0.03, 1.7, 0.14), dark, 0.14, 0.9, -5.75);
    const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 1, 1, 28, 1, true).translate(0, -0.5, 0),
        new THREE.MeshBasicMaterial({
          color: 0xcfe2ff,
          transparent: true,
          opacity: 0.06,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        }),
      ),
      spot = new THREE.Mesh(
        new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({
          color: 0xcfe2ff,
          transparent: true,
          opacity: 0.11,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -4,
        }),
      );
    G.scene.add(g, cone, spot);
    const a = Math.random() * 6.28;
    g.position.set(G.focus.x + Math.cos(a) * 190, 70, G.focus.z + Math.sin(a) * 190);
    this.heli = { g, rot, tail, cone, spot, hp: 420, vel: new V3(), a, fire: 3 };
    this.ht = 0;
    G.hud.msg('Helikopter polis dah sampai', 2.5, 'warn');
  }
  fly(dt, w) {
    const G = this.G,
      H = this.heli,
      g = H.g,
      p = G.player.pos;
    H.rot.rotation.y += dt * 38;
    H.tail.rotation.x += dt * 50;
    H.a += dt * 0.22;
    const leave = w < 4;
    if (H.hp <= 0) {
      H.fall = (H.fall || 0) + dt;
      H.vel.y -= 9 * dt;
      g.rotation.y += dt * 5;
      g.position.addScaledVector(H.vel, dt);
      H.cone.visible = H.spot.visible = false;
      if (Math.random() < dt * 40)
        G.puff(g.position.x, g.position.y, g.position.z, { c: [0.05, 0.05, 0.05], a: 0.7, s: 1.2, gr: 3, life: 2.5 });
      if (g.position.y < 1.2 || H.fall > 9) {
        const q = g.position;
        for (let i = 0; i < 30; i++)
          G.puff(
            q.x,
            1,
            q.z,
            i < 16
              ? { c: [7, 2.6, 0.5], a: 1, s: 2, gr: 6, life: 0.7, sp: 12, vy: 4 }
              : { c: [0.05, 0.05, 0.05], a: 0.8, s: 2, gr: 4, life: 3.5, sp: 5, vy: 4 },
          );
        G.audio.crash(1.4);
        G.shake = 1;
        G.crime(1);
        const d = q.distanceTo(p);
        if (d < 9 && !G.player.car) G.player.hurt(90);
        this.drop();
      }
      return;
    }
    const want = new V3(p.x + Math.cos(H.a) * (leave ? 400 : 26), leave ? 120 : 34, p.z + Math.sin(H.a) * (leave ? 400 : 26)).sub(
        g.position,
      ),
      L = want.length();
    want.multiplyScalar(Math.min(34, L * 0.8) / (L || 1));
    H.vel.lerp(want, Math.min(1, dt * 1.1));
    g.position.addScaledVector(H.vel, dt);
    const y = Math.atan2(p.x - g.position.x, p.z - g.position.z);
    g.rotation.order = 'YXZ';
    g.rotation.y += Math.atan2(Math.sin(y - g.rotation.y), Math.cos(y - g.rotation.y)) * Math.min(1, dt * 2);
    g.rotation.x = clamp(H.vel.length() * 0.009, 0, 0.3);
    if (leave && g.position.distanceTo(p) > 260) return this.drop();
    H.aim ||= p.clone();
    H.aim.lerp(p, Math.min(1, dt * 2.2));
    const night = G.sky.day < 0.5,
      o = g.position,
      dir = H.aim.clone().sub(o),
      D = dir.length();
    H.cone.visible = H.spot.visible = night && !leave;
    H.cone.position.copy(o);
    H.cone.scale.set(4.2, D, 4.2);
    H.cone.quaternion.setFromUnitVectors(new V3(0, -1, 0), dir.divideScalar(D));
    H.spot.position.set(H.aim.x, H.aim.y + 0.06, H.aim.z);
    H.spot.scale.setScalar(4.2);
    if (G.audio.heli) G.audio.heliV = Math.max(0, 1 - o.distanceTo(G.cam.position) / 230);
    this.chop = (this.chop || 0) - dt;
    if (G.audio.heli) this.chop = 1;
    if (this.chop <= 0) {
      this.chop = 0.085;
      const d = o.distanceTo(G.cam.position);
      if (d < 220) G.audio.noise(0.07, 190, 'lowpass', 0.28 * (1 - d / 220));
    }
    if (w >= 5 && (H.fire -= dt) <= 0 && L < 60) {
      H.fire = 0.28 + (Math.random() < 0.12 ? 2.2 : 0);
      this.shootAt(o.clone().add(new V3(0, -1.5, 0)), 0.2, 7);
    }
  }
  drop() {
    const H = this.heli;
    if (!H) return;
    for (const o of [H.g, H.cone, H.spot]) {
      this.G.scene.remove(o);
      o.traverse((m) => {
        m.geometry?.dispose();
        m.material?.dispose();
      });
    }
    this.heli = null;
    this.ht = -20;
  }
}
