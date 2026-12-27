// Money and nitro for driving with style: near misses, drifts, jumps and spinning somebody out. Crash and the string is lost.
import { pit } from './gang.js';
const CAP = 600,
  HOLD = 2.6;
export class Style {
  constructor(G) {
    this.G = G;
    this.gas = 1;
    this.clear();
  }
  clear() {
    this.sum = this.n = this.t = this.drift = this.air = 0;
    this.close = new Map();
  }
  get tier() {
    return this.G.town.nitro;
  }
  add(name, cash) {
    this.n++;
    this.sum += cash;
    this.t = HOLD;
    this.best = Math.max(this.best || 0, this.n);
    this.gas = Math.min(1, this.gas + 0.07);
    this.G.hud.combo(name, this.total, Math.min(5, this.n));
  }
  get total() {
    return Math.min(CAP, Math.round((this.sum * (1 + 0.25 * (Math.min(5, this.n) - 1))) / 5) * 5);
  }
  // a hard knock throws the string away
  crash(dv) {
    if (dv < 5 || !this.n) return;
    this.G.hud.combo('Kantoi', 0, 0);
    this.clear();
  }
  frame(dt) {
    const G = this.G,
      v = G.player.car;
    this.t -= dt;
    if (this.n && (this.t <= 0 || !v)) {
      const n = this.total;
      if (n >= 10) {
        G.pay(n);
        G.hud.combo('+RM' + n, 0, 0);
        G.audio.blip(990);
      }
      this.clear();
    }
    this.boost(v, dt);
    if (!v || v.health <= 0) return;
    const sp = Math.hypot(v.vel.x, v.vel.z),
      ph = v.phys;
    // close, fast and untouched
    if (sp > 14)
      for (const o of G.traffic.list) {
        if (o === v || o.dead) continue;
        const f = v.fwd,
          dx = o.pos.x - v.pos.x,
          dz = o.pos.z - v.pos.z,
          al = dx * f.x + dz * f.z,
          la = Math.abs(dx * f.z - dz * f.x) - v.spec.half[0] - o.spec.half[0],
          was = this.close.get(o);
        if (al > 0 && al < 6 && la < 0.95 && la > -0.2 && Math.hypot(o.vel.x - v.vel.x, o.vel.z - v.vel.z) > 9) this.close.set(o, { h: v.health, t: 1 });
        else if (was) {
          if (al < -1) {
            this.close.delete(o);
            if (v.health >= was.h - 0.5) this.add('Nipis!', 12);
          } else if ((was.t -= dt) <= 0) this.close.delete(o);
        }
      }
    if (ph.grounded > 2 && ph.slip > 0.32 && sp > 8 && !(Math.abs(v.ctl.t) > 0.9 && v.ctl.t < 0)) this.drift += dt;
    else {
      if (this.drift > 0.7) this.add(this.drift > 2 ? 'Drift gila!' : 'Drift', Math.min(70, Math.round(this.drift * 22)));
      this.drift = 0;
    }
    if (ph.grounded === 0 && !(ph.flipped > 0.4) && v.pos.y > -1) this.air += dt;
    else {
      if (this.air > 0.55) this.add('Terbang!', Math.min(90, Math.round(this.air * 45)));
      this.air = 0;
    }
    // your own nudge on somebody's rear corner
    this.pt = Math.max(0, (this.pt || 0) - dt);
    if (!this.pt)
      for (const o of G.traffic.list)
        if (o !== v && (o.siren || o.foe) && o.driver === 'npc' && Math.abs(o.pos.x - v.pos.x) < 6 && Math.abs(o.pos.z - v.pos.z) < 6 && pit(v, o)) {
          this.pt = 1.5;
          if (o !== G.story.buddy) {
            o.health = Math.max(o === G.story.prey ? 25 : 0, o.health - 16);
            this.add('Cucuk!', 45);
          }
          break;
        }
  }
  boost(v, dt) {
    const G = this.G,
      on = this.tier && v && v.health > 0 && !v.spec.bike && G.I.k('ShiftLeft') && this.gas > 0.01 && v.phys.grounded > 1;
    this.on = !!on;
    this.gas = Math.min(1, Math.max(0, this.gas + (on ? -dt / (1.6 + this.tier * 0.9) : dt * 0.022)));
    if (!on) return;
    const m = v.spec.mass,
      f = v.fwd,
      a = v.speed < v.spec.top * 1.15 ? 8 : 0;
    v.phys.body.applyImpulse({ x: f.x * m * a * dt, y: 0, z: f.z * m * a * dt }, true);
    G.shake = Math.max(G.shake || 0, 0.16);
    G.audio.gas();
    for (const s of [-0.4, 0.4])
      G.puff(v.pos.x - f.x * v.spec.half[2] + f.z * s, v.pos.y, v.pos.z - f.z * v.spec.half[2] - f.x * s, { c: [0.8, 2.6, 7], a: 0.8, s: 0.18, gr: 0.7, life: 0.13, sp: 0.4, vy: 0, vx: -f.x * 3, vz: -f.z * 3 });
  }
}
