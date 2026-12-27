// How hard the police try. Every level adds something new, and nobody can chase what they cannot see.
import * as THREE from 'three';
import { city } from './city.js';
import { wall, head, ram, pit } from './gang.js';
const V3 = THREE.Vector3;
// cars: how many at once. hide: seconds out of sight before they give up. fast: how many are pursuit cars
export const LEVELS = [
  null,
  { cars: 1, cruise: 21, hide: 7, say: 'Peronda dah nampak kau' },
  { cars: 2, cruise: 24, hide: 11, pit: 9, say: 'Bantuan sampai. Diorang akan cucuk kereta kau' },
  { cars: 3, cruise: 26, hide: 16, pit: 7, guns: 1, say: 'Polis dah angkat senjata. Ada sekatan jalan' },
  { cars: 5, cruise: 29, hide: 22, pit: 6, guns: 1, fast: 1, say: 'Unit laju dan helikopter dah keluar' },
  { cars: 6, cruise: 32, hide: 28, pit: 5, guns: 1, fast: 3, say: 'Satu Ipoh tengah cari kau' },
];
export class Police {
  constructor(G) {
    this.G = G;
    this.was = 0;
    this.reset();
  }
  reset() {
    this.met = false; // has anyone laid eyes on the player yet?
    this.lost = 0;
    this.look = 0;
    this.grace = 40;
    this.last = null;
    this.radius = 0;
    this.G.evT = 0;
  }
  // where one car should go: at the player, at the corner of their bumper, or round the streets where they were last seen
  where(c) {
    const G = this.G,
      p = G.player,
      v = p.car;
    if (G.evading && this.last && c) {
      if (!c.beat || (c.beatT -= 1 / 60) <= 0 || Math.hypot(c.beat.x - c.pos.x, c.beat.z - c.pos.z) < 14) {
        const L = city.around(this.last.x, this.last.z, 45 + this.radius * 0.4),
          e = L[Math.floor(Math.random() * L.length)],
          q = e ? e.path.at(Math.random() * e.path.len) : this.last;
        c.beat = { x: q.x, z: q.z, vx: 0, vz: 0, v: 4, k: 'c' + c.id };
        c.beatT = 9;
      }
      return c.beat;
    }
    if (!v) return { x: p.pos.x, z: p.pos.z, vx: 0, vz: 0, v: 0 };
    if (Math.ceil(G.wanted) < 2) return { x: p.pos.x, z: p.pos.z, vx: v.vel.x, vz: v.vel.z, v: Math.hypot(v.vel.x, v.vel.z) };
    const T = ram(c, v);
    T.v = Math.hypot(v.vel.x, v.vel.z);
    return T;
  }
  spawn(L, cops) {
    const T = this.G.traffic,
      fast = cops.filter((c) => c.type === 'coupe').length < (L.fast || 0);
    let c = null;
    c = T.randomSpawn(55, 170, fast ? 'coupe' : 'police', { cop: 1, target: () => this.where(c), cruise: L.cruise });
    if (!c) return;
    c.siren = true;
    if (fast) {
      c.paint.setHex(0x0a0c12);
      c.name = 'Peronda Laju';
    }
  }
  frame(dt) {
    const G = this.G,
      p = G.player,
      w = Math.ceil(G.wanted),
      L = LEVELS[w],
      cops = G.traffic.list.filter((v) => v.siren);
    if (!w) {
      for (const c of cops) {
        c.siren = false;
        if (c.ai) Object.assign(c.ai, { cop: 0, target: null, cruise: 11 });
      }
      if (this.was) this.reset();
      this.was = 0;
      G.evading = false;
      G.cool = 0;
      return;
    }
    if (G.over) return;
    if (w > this.was) {
      G.hud.msg(L.say, 2.8, 'warn');
      G.story.bark('cop');
    }
    if (!this.was) this.start = p.pos.clone();
    this.was = w;
    this.ct = (this.ct || 0) - dt;
    if (this.ct <= 0 && !G.evading && cops.filter((c) => c.health > 0 && !c.block).length < L.cars) {
      this.ct = 1.5;
      this.spawn(L, cops);
    }
    // ----- who can see you -----
    if ((this.look -= dt) <= 0) {
      this.look = 0.25;
      const eye = head(p, p.car ? 0.7 : p.crouch ? 0.7 : 1.4);
      this.cl = 1e9;
      this.eyes = false;
      for (const c of cops) {
        if (c.health <= 0) continue;
        const d = c.pos.distanceTo(p.pos);
        c.sees = d < 16 || (d < 95 && !wall(G, eye, new V3(c.pos.x, c.pos.y + 0.9, c.pos.z), 1));
        if (d < 95 && c.sees) this.eyes = true;
        this.cl = Math.min(this.cl, d);
      }
      for (const h of G.people.peds)
        if (h.cop && !h.foe && !h.down) {
          const d = h.pos.distanceTo(p.pos);
          if (d < 8 || (d < 60 && !wall(G, eye, head(h, 1.5), 0.5))) this.eyes = true;
        }
      const H = G.combat.heli;
      if (H && H.hp > 0 && w >= 4 && H.g.position.distanceTo(p.pos) < 130 && !wall(G, H.g.position, eye, 1)) this.eyes = true;
      if (this.eyes) this.met = true;
    }
    const inside = !!G.places.in;
    if (this.eyes || G.story.lock) {
      if (G.evading) G.audio.blip(300);
      this.lost = 0;
      this.last = p.pos.clone();
      G.evT = 0;
    } else this.lost += dt;
    // waiting where it happened is not getting away: the first cars get time to arrive
    this.grace -= dt;
    this.last ||= this.start;
    const held = !this.met && this.grace > 0 && this.start.distanceTo(p.pos) < 40;
    G.evading = !inside && !held && this.lost > 1.6;
    this.radius = 60 + w * 22;
    if (G.evading) {
      G.evT += dt * (this.last.distanceTo(p.pos) > this.radius ? 1.7 : 1);
      if (G.evT > L.hide) {
        G.wanted = 0;
        G.hud.msg('Polis dah hilang jejak', 3);
        G.audio.blip(880);
      }
    }
    G.cool = G.evading ? Math.min(1, G.evT / L.hide) : 0;
    // ----- what they do about it -----
    this.nudge = Math.max(0, (this.nudge ?? 4) - dt);
    for (const c of cops) {
      if (c.health <= 0) continue;
      if (c.ai && !c.block) c.ai.cruise = G.evading ? 15 : L.cruise;
      const d = c.pos.distanceTo(p.pos);
      if (L.pit && p.car && !this.nudge && d < 5.5 && pit(c, p.car)) {
        this.nudge = L.pit;
        G.shake = Math.max(G.shake || 0, 0.4);
        G.audio.crash(0.4);
      }
      if (!L.guns || d > 32 || !c.sees) continue;
      c.fire = (c.fire ?? 1.5) - dt;
      if (c.fire > 0) continue;
      c.fire = 1 + Math.random() * 1.3 - w * 0.06;
      G.audio.shot(0.45);
      G.puff(c.pos.x, c.pos.y + 0.8, c.pos.z, { c: [8, 5, 2], a: 1, s: 0.3, life: 0.06, g: 0.01, sp: 0 });
      if (Math.random() < 0.4) {
        if (p.car) {
          p.car.health = Math.max(0, p.car.health - 3.4 * (1 - 0.22 * (p.car.mods?.armor || 0)));
          p.hurt(2);
        } else p.hurt(8);
      }
    }
    const spd = p.car ? Math.abs(p.car.speed) : 0;
    if (((w < 3 && this.cl < 6.5 && p.car) || G.foot < 2.1) && spd < 1.5 && !p.down) {
      this.bust = (this.bust || 0) + dt;
      G.hud.msg('Polis tengah gari kau. Lari!', 0.3, 'warn');
      if (this.bust > 3.2) {
        this.bust = 0;
        G.wasted(true);
      }
    } else this.bust = Math.max(0, (this.bust || 0) - dt * 2);
  }
}
