// Holding up a shop: point a gun at whoever is behind the counter and keep it there until the bag is full.
const HOLD = 4.5, // seconds with the gun on them
  EMPTY = 300; // seconds before the till is worth anything again
export class Robbery {
  constructor(G) {
    this.G = G;
    this.t = 0;
    this.last = {};
  }
  // is the gun (or the fist, up close) on this person?
  aimed(h) {
    const p = this.G.player,
      dx = h.pos.x - p.pos.x,
      dz = h.pos.z - p.pos.z,
      d = Math.hypot(dx, dz) || 1,
      y = this.G.camYaw;
    return p.aiming && d < 8 && (dx * Math.sin(y) + dz * Math.cos(y)) / d > 0.93;
  }
  frame(dt) {
    const G = this.G,
      r = G.places.in,
      h = r?.staff;
    if (this.room !== r) {
      this.room = r;
      this.t = 0;
      this.on = false;
    }
    if (!h || !r.p.till || G.shop.at) return '';
    const now = performance.now() / 1000,
      dry = this.last[r.p.id] && now - this.last[r.p.id] < EMPTY,
      near = Math.hypot(r.use.x - G.player.pos.x, r.use.z - G.player.pos.z) < 1.9;
    if (h.down) {
      // nobody left to hand it over: help yourself
      h.scared = false;
      if (dry || !near) return '';
      if (G.I.hit('KeyE')) this.take(r);
      return '<k>E</k> Sapu duit dalam laci';
    }
    const on = this.aimed(h);
    h.scared = on || (this.on && !dry);
    if (!on) return this.on && !dry ? 'Terus acu senjata' : '';
    if (dry) return 'Laci dah kosong';
    if (!this.on) {
      this.on = true;
      G.life.say(h, 'rob');
      G.crime(1);
    }
    this.t += dt;
    if (this.t >= HOLD) this.take(r);
    return `Rompak ${r.p.name} · ${Math.min(100, Math.round((this.t / HOLD) * 100))}%`;
  }
  take(r) {
    const G = this.G,
      [a, b] = r.p.till,
      n = Math.round((a + Math.random() * (b - a)) / 10) * 10;
    this.last[r.p.id] = performance.now() / 1000;
    this.t = 0;
    this.on = false;
    G.pay(n);
    G.audio.cash();
    G.crime(Math.max(0.5, (r.p.heat || 2) - G.wanted));
    G.hud.msg('+RM' + n.toLocaleString('en-US') + '. Polis dah dipanggil', 3, 'warn');
  }
}
