// Holding up a shop: keep the gun on whoever is behind the counter. The first bag is quick; staying for more pays better and gets hotter.
const STAGE = [3.4, 3, 3.4], // seconds with the gun on them for each bag
  SHARE = [0.45, 0.4, 0.55], // of the till; more than all of it for those who stay
  EMPTY = 300, // seconds before the till is worth anything again
  NERVE = 2.6; // seconds you can look away before they reach for the alarm
export class Robbery {
  constructor(G) {
    this.G = G;
    this.last = {};
    this.clear();
  }
  clear() {
    this.t = this.away = this.bag = 0;
    this.on = this.rang = false;
    this.G.hud?.bar(null);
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
    if (G.missions.cur?.run) return ''; // the story has its own robbery
    if (this.room !== r) {
      if (this.bag) this.last[this.room.p.id] = G.world.t;
      this.room = r;
      this.clear();
    }
    if (!h || !r.p.till || G.shop.at) return '';
    const now = G.world.t,
      dry = this.last[r.p.id] !== undefined && now - this.last[r.p.id] < EMPTY,
      near = Math.hypot(r.use.x - G.player.pos.x, r.use.z - G.player.pos.z) < 1.9;
    if (h.down) {
      // nobody left to hand it over: help yourself
      h.scared = false;
      if (dry || !near) return '';
      if (G.I.hit('KeyE')) {
        this.pay(r, 1 - SHARE.slice(0, this.bag).reduce((a, b) => a + b, 0));
        this.done(r);
      }
      return '<k>E</k> Sapu duit dalam laci';
    }
    const on = this.aimed(h);
    h.scared = on || (this.on && !dry);
    if (!on) {
      if (!this.on || dry) return '';
      this.away += dt;
      if (this.away > NERVE && !this.rang) {
        this.rang = true;
        G.life.say(h, 'brave');
        G.audio.alarm();
        G.crime(1);
      }
      // at the door, let the way out be the thing on offer
      if (Math.hypot(r.door.x - G.player.pos.x, r.door.z - G.player.pos.z) < 1.1) return '';
      return this.rang ? 'Dia dah tekan loceng! Acu balik atau lari' : 'Terus acu senjata';
    }
    if (dry) return 'Laci dah kosong';
    if (!this.on) {
      this.on = true;
      G.life.say(h, 'rob');
      G.crime(1);
    }
    this.away = 0;
    this.t += dt;
    const need = STAGE[this.bag];
    G.hud.bar(`Beg ${this.bag + 1} / ${STAGE.length}`, this.t / need, '#ffd34d');
    if (this.t >= need) {
      this.t = 0;
      this.pay(r, SHARE[this.bag++]);
      if (this.bag >= STAGE.length) this.done(r);
      else G.life.say(h, 'more');
    }
    return this.bag ? 'Cukup? Lari sekarang, atau terus acu untuk beg lagi' : `Rompak ${r.p.name}`;
  }
  pay(r, share) {
    const G = this.G,
      [a, b] = r.p.till,
      n = Math.max(10, Math.round(((a + Math.random() * (b - a)) * share) / 10) * 10);
    G.pay(n);
    G.audio.cash();
    G.crime(Math.max(0.5, (r.p.heat || 2) - G.wanted));
    G.hud.msg('+RM' + n.toLocaleString('en-US') + (this.bag < 2 ? '. Polis dah dipanggil' : ''), 3, 'warn');
  }
  done(r) {
    this.last[r.p.id] = this.G.world.t;
    this.clear();
  }
}
