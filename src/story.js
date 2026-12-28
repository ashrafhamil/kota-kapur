// Runs missions: the story's chapters, and the jobs and street events written the same way. Also scenes, checkpoints and medals.
import * as THREE from 'three';
import { Human } from './people.js';
import { Vehicle } from './vehicles.js';
import { city, CURB } from './city.js';
import { CHAPTERS, WHO, BARK, COUNT } from './chapters.js';
import { TYPES } from './steps.js';
import { near, dye, fist, guard, cone, friend, ram, wall } from './gang.js';
import { applyMods } from './shop.js';
export { COUNT };
const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp,
  $ = (s) => document.querySelector(s),
  int = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : lo),
  // steps you do from behind the wheel: a scene before one of these puts you back in the car
  WHEELS = ['drive', 'lose', 'meet', 'breakout', 'wreck', 'chase', 'tail', 'escort', 'race'];
export const MEDAL = ['', 'Gangsa', 'Perak', 'Emas'];
// whatever is in the save, hand back something the story can use. Saves from before the long story start it afresh
export function cleanTale(t) {
  t = t && typeof t === 'object' && !Array.isArray(t) && t.v === 2 ? t : {};
  const medals = {};
  for (let i = 0; i < COUNT; i++) if (t.medals?.[i]) medals[i] = int(t.medals[i], 0, 3);
  return { v: 2, n: int(t.n, 0, COUNT), medals, end: ['balai', 'bakar'].includes(t.end) ? t.end : '', loud: t.loud ? 1 : 0 };
}
export class Story {
  constructor(G) {
    this.G = G;
    this.m = G.missions.mk('#ffe14d');
    this.m.scale.set(1.1, 1.2, 1.1);
    this.list = CHAPTERS(G);
    this.cast = {};
    this.zero();
    this.place();
    this.ring = 9;
  }
  get tale() {
    return this.G.shop.d.tale;
  }
  get n() {
    return this.tale.n;
  }
  get ch() {
    return this.list[this.n];
  }
  // fights, break-ins and foot chases of our own: small noise does not bring the police
  get calm() {
    return !!this.s && !!(this.s.fight || this.s.waves || this.s.sneak || this.s.foot || this.s.wreck || this.s.calm || this.s.chase || this.s.escort || this.s.hunt);
  }
  get ramming() {
    return !!(this.s && (this.s.chase || this.s.wreck || this.s.breakout || this.s.hunt));
  }
  zero() {
    Object.assign(this, { foes: [], rides: [], others: [], friends: [], pax: [], props: [], marks: [], cols: [] });
    this.car = this.prey = this.buddy = this.scene = this.s = this.talk = this.room = this.aimed = null;
    this.lock = this.lens = this.shutter = false;
    this.d = {};
  }
  place() {
    const c = this.ch;
    this.m.visible = !!c;
    if (c) this.m.position.set(c.at.x, CURB + 0.6, c.at.z);
  }
  blip() {
    return this.ch ? [{ x: this.ch.at.x, z: this.ch.at.z, c: '#ffe14d', sq: 1 }] : [];
  }

  // ----- people, cars and things a mission puts in the street -----
  person(id, x, z, yaw = 0) {
    const G = this.G;
    let h = this.cast[id];
    if (!h) {
      h = this.cast[id] = new Human(G, WHO[id][1]);
      h.g_ = 0;
      h.w = Math.random() * 9;
    }
    h.pos.set(x, G.life.ground(x, z), z);
    h.yaw = yaw;
    h.group.visible = true;
    h.group.rotation.set(0, yaw, 0);
    h.model.position.y = 0;
    h.place();
    return h;
  }
  foe(x, z, o = {}) {
    const G = this.G;
    if (city.surface(x, z) === 5) {
      // not inside a building
      const k = city.pavement(x, z);
      x = k.x + Math.random() - 0.5;
      z = k.z + Math.random() - 0.5;
    }
    const h = G.combat.officer(x, z, G.life.ground(x, z), o.skin || (this.foes.length % 2 ? 'Male_Adult_09' : 'Male_Adult_05'));
    if (!o.skin) dye(h, o.dye ?? 0x9c2f26);
    h.foe = 1;
    h.hp = h.full = o.fist ? 26 : o.hp || 60;
    h.ix = o.ix || 0;
    h.yaw = o.yaw || 0;
    h.soft = this.help;
    if (o.fist) h.brain = fist(G);
    if (o.brain) h.brain = o.brain(h);
    this.foes.push(h);
    return h;
  }
  ally(id, x, z) {
    const G = this.G,
      h = G.combat.officer(x, z, G.life.ground(x, z), WHO[id][1]);
    Object.assign(h, { foe: 1, ally: 1, hp: 9999, brain: friend(G, { x, z }, () => this.foes) });
    this.friends.push(h);
    return h;
  }
  // guards who walk a beat until somebody sees you
  watch(L, o) {
    L.forEach((g, i) => {
      const beat = g.map(([x, z]) => ({ x: o.x + x, z: o.z + z })),
        h = this.foe(beat[0].x, beat[0].z, { ix: i, dye: o.dye });
      h.sus = 0;
      h.guard = 1;
      h.cone = cone(this.G);
      this.props.push(h.cone);
      h.brain = guard(this.G, beat, () => this.alarm());
    });
  }
  // a gunshot wakes everybody
  heard() {
    if (this.foes.some((h) => h.guard && !h.down && near(h.pos, this.G.player.pos, 60))) this.alarm();
  }
  alarm() {
    if (this.f.alert) return;
    this.f.alert = 1;
    this.G.audio.alarm();
    this.G.hud.msg('Kau dah kena nampak!', 2.2, 'warn');
    for (const h of this.foes)
      if (h.guard) {
        h.guard = 0;
        h.brain = null;
        h.cone.visible = false;
      }
  }
  crates(L, o, high) {
    if (!L) return;
    const G = this.G,
      big = [new THREE.BoxGeometry(6, 2.5, 2.4), new THREE.MeshStandardMaterial({ color: 0x6f3d2c, roughness: 0.7, metalness: 0.25 })],
      low = [new THREE.BoxGeometry(1.5, 0.95, 1.1), new THREE.MeshStandardMaterial({ color: 0x7d6a45, roughness: 0.85 })];
    for (const [a, b, yaw, tall] of L) {
      const t = tall || high,
        [g, m] = t ? big : low,
        q = new THREE.Mesh(g, m),
        x = o.x + a,
        z = o.z + b,
        [hx, hy, hz] = t ? [3, 1.25, 1.2] : [0.75, 0.475, 0.55],
        y = G.life.ground(x, z) + hy;
      q.position.set(x, y, z);
      q.rotation.y = yaw;
      q.castShadow = q.receiveShadow = true;
      G.scene.add(q);
      this.props.push(q);
      this.cols.push(G.places.solid(x, y, z, hx, hy, hz, yaw));
    }
  }
  marker(q, r) {
    const m = this.G.missions.mk('#ffd34d');
    m.position.set(q.x, (q.y ?? this.G.life.ground(q.x, q.z)) + 0.5, q.z);
    m.scale.set(r, 1, r);
    this.props.push(m);
    return m;
  }
  // tin ingots in the back of a van
  load(v) {
    const g = new THREE.BoxGeometry(0.5, 0.12, 0.2),
      m = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.3, metalness: 0.95 }),
      I = new THREE.InstancedMesh(g, m, 24),
      M = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) I.setMatrixAt(i, M.makeTranslation(((i % 2) - 0.5) * 0.55, v.spec.h - v.spec.w.rad + 0.08 + Math.floor(i / 8) * 0.125, -0.25 - (Math.floor(i / 2) % 4) * 0.25));
    v.group.add(I);
  }
  driver(id, v) {
    const h = this.person(id, v.pos.x, v.pos.z);
    this.pax.push({ id, h, v, wheel: 1 });
  }
  board(id) {
    const h = this.cast[id] || this.person(id, 0, 0);
    delete this.cast[id];
    this.pax.push({ id, h });
    h.locomotion(0, 0.1);
  }
  get seats() {
    return this.pax.some((q) => !q.wheel);
  }
  // friends sit beside you, whatever you drive
  ride() {
    const p = this.G.player;
    let n = 0;
    for (const q of this.pax) {
      const v = q.v || p.car || q.last;
      if (!v || v.dead || v.spec.bike) {
        q.h.group.visible = false;
        continue;
      }
      if (!q.v) q.last = v;
      q.h.group.visible = v.pos.distanceTo(this.G.focus) < 60;
      if (!q.h.group.visible) continue;
      const S = v.spec,
        a = S.seat || [0.36, 0.1, 0.02];
      q.h.model.position.y = 0;
      q.h.seat({ spec: q.wheel ? S : { ...S, seat: [-a[0], a[1], a[2]] }, group: v.group, pos: v.pos, phys: { steer: q.wheel ? v.phys.steer : 0 } });
      n++;
    }
    return n;
  }
  face(v, r, yaw) {
    const q = r[Math.min(2, r.length - 1)],
      y = r.length > 2 ? Math.atan2(q[0] - v.pos.x, q[1] - v.pos.z) : yaw,
      n = city.nearest(v.pos.x, v.pos.z),
      a = n.e.path.at(n.s),
      s = a.fx * Math.sin(y) + a.fz * Math.cos(y) > 0 ? 0 : Math.PI,
      w = Math.atan2(a.fx, a.fz) + s;
    v.phys.body.setRotation({ x: 0, y: Math.sin(w / 2), z: 0, w: Math.cos(w / 2) }, true);
  }
  // clear a shop for a night visit
  empty(r) {
    for (const h of r.people) {
      h.group.visible = false;
      h.pos.x += 500;
    }
    this.emptied = r;
  }
  heat(n) {
    const G = this.G;
    if (G.wanted < n) G.crime(n - G.wanted);
  }

  // ----- small helpers for steps -----
  aim(t, r = 5) {
    const M = this.G.missions;
    if (!M.cur) return;
    if (this.aimed !== t || this.aimR !== r) {
      this.aimed = t;
      this.aimR = r;
      M.target(t, r);
    }
    if (t) {
      M.mark.position.x = t.x;
      M.mark.position.z = t.z;
      M.mark.visible = r > 0.2 && !this.G.places.in;
    }
  }
  // stand still for a moment to do something; true when it is done
  work(o, dt) {
    const d = this.d,
      G = this.G;
    if (!o.work) return true;
    if (!d.w && !o.auto && o.work > 0.05) {
      d.say = '';
      d.hint = `<k>E</k> ${o.act || 'Buat'}`;
      if (!G.I.hit('KeyE')) return false;
    }
    d.w = (d.w || 0) + dt / o.work;
    d.say = o.work > 0.05 ? `${o.act || 'Sapu'} ${Math.min(100, Math.round(d.w * 100))}%` : '';
    return d.w >= 1;
  }
  tell(who, text, t) {
    const [n, , c] = WHO[who] || [who, '', '#fff'];
    this.G.hud.sub(who === 'you' ? 'Kau' : n, text, t || 1.7 + text.length * 0.052, c);
  }
  // friends in the car have an opinion about how you drive
  bark(kind) {
    const q = this.pax.find((q) => !q.wheel);
    if (!q || this.quiet > 0 || this.talk?.length || this.scene) return;
    const L = BARK[q.id]?.[kind];
    if (!L) return;
    this.quiet = 9;
    this.tell(q.id, L[Math.floor(Math.random() * L.length)]);
  }
  clockText(t) {
    return ` <em class="${t < 15 ? 'low' : ''}">${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}</em>`;
  }
  // after a few failures everything gives a little
  get help() {
    return Math.min(3, this.tries || 0);
  }
  get ease() {
    return 1 + this.help * 0.12;
  }
  fail(why) {
    this.G.missions.end(false, why);
    return '';
  }
  up(v) {
    return !v.dead && v.health > 0 && v.driver === 'npc';
  }

  // ----- starting, stopping, trying again -----
  clear() {
    const G = this.G;
    if (this.s) TYPES[this.kind]?.leave?.(this, this.s);
    if (this.room && G.places.in) G.places.leave();
    if (this.emptied) {
      for (const h of this.emptied.people) {
        h.pos.x -= 500;
        h.scared = false;
        h.group.visible = G.places.in === this.emptied;
      }
      this.emptied = null;
    }
    for (const k in this.cast) this.cast[k].remove();
    this.cast = {};
    for (const q of this.pax) q.h.remove();
    for (const h of [...this.foes, ...this.friends]) h.gone = true;
    for (const m of this.props) {
      G.scene.remove(m);
      if (m.isMesh && m.material.type !== 'ShaderMaterial') m.material.dispose();
    }
    for (const c of this.cols) G.phys.removeCollider(c, false);
    for (const v of [this.car, this.prey, this.buddy, ...this.rides, ...this.others]) {
      if (!v || v.dead) continue;
      v.keep = !!v.slot;
      v.touched = true;
      v.foe = 0;
      if (v.driver === 'npc') {
        v.ai = null;
        v.driver = null;
        if (v.rider) G.thrown(v, { x: 0, z: 0 });
      }
    }
    if (this.gripped && !this.gripped.dead) this.grip(this.gripped, 1);
    this.gripped = null;
    this.zero();
    $('#cine').className = '';
    G.hud.bar(null);
    G.hud.sub(null);
    G.hud.opts(null);
    G.hud.view(false);
    G.hud.dial(null);
    G.audio.mood = '';
    if (this.sky0 !== undefined) G.sky.rainTarget = this.sky0;
    this.sky0 = undefined;
  }
  start(no = this.n) {
    const c = this.list[no];
    if (!c) return;
    this.no = no;
    this.again = no < this.n;
    this.begin(c);
  }
  // any list of steps: a chapter, a job or something that happens in the street
  begin(c) {
    const G = this.G;
    G.town.quit();
    this.sc = c;
    this.f = {};
    this.clock = 0;
    this.cp = null;
    this.tries = 0;
    this.stuck = null;
    this.steps = typeof c.steps === 'function' ? c.steps(G) : c.steps;
    this.open();
    this.i = -1;
    G.hud.big_(c.name, c.job ? c.info || '' : 'Bab ' + (this.no + 1) + ' / ' + this.list.length, 'mis');
    this.next();
  }
  open() {
    const G = this.G,
      c = this.sc;
    this.sky0 = G.sky.rainTarget;
    G.missions.cur = { id: c.job || 'story', run: 1, time: 1e9, s: c, pay: c.pay };
    G.hud.opts(c.opt?.map((o) => o.t));
  }
  over(win) {
    const c = this.sc,
      T = this.tale,
      out = { bonus: 0 };
    if (win) {
      const got = (c.opt || []).map((o) => !!o.ok(this, this.G));
      out.opts = (c.opt || []).map((o, i) => [o.t, got[i]]);
      out.medal = c.opt ? 1 + Math.round((got.filter(Boolean).length / got.length) * 2) : 0;
      out.bonus = Math.round(c.pay * 0.25) * got.filter(Boolean).length;
    }
    if (win && !c.job) {
      T.medals[this.no] = Math.max(T.medals[this.no] || 0, out.medal);
      if (this.f.end !== undefined) T.end = this.f.end ? 'bakar' : 'balai';
      if (this.no === T.n) T.n++;
      else out.half = true;
      this.G.shop.save();
      this.ring = 7;
    }
    if (!win && this.cp && !c.once) this.stuck = { cp: this.cp, sc: c, steps: this.steps, no: this.no, again: this.again, tries: (this.tries || 0) + 1 };
    this.clear();
    this.place();
    return out;
  }
  // remember this moment: where, in which car, with whom, and what has been earned so far
  mark() {
    const G = this.G,
      p = G.player,
      // the car you came in is waiting again when you try once more
      left = () => G.traffic.list.filter((q) => q.touched && !q.driver && !q.foe && q.health > 25 && near(q.pos, p.pos, 32)).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0],
      v = p.car || (this.car && !this.car.dead ? this.car : null) || left(),
      yaw = v ? Math.atan2(v.fwd.x, v.fwd.z) : p.yaw;
    this.cp = {
      i: this.i,
      x: p.pos.x,
      z: p.pos.z,
      yaw: p.yaw,
      car: v && !v.siren && { type: v.type, x: v.pos.x, z: v.pos.z, yaw, paint: v.paint.getHex(), name: v.name, mods: v.mods && { ...v.mods }, mine: v === this.car, in: v === p.car, load: v.loaded },
      pax: this.pax.filter((q) => !q.wheel).map((q) => q.id),
      f: { ...this.f },
      clock: this.clock,
      hour: G.sky.hour,
      rain: G.sky.rainTarget,
    };
    if (this.i > 1) G.hud.msg('Titik simpan', 1.4);
  }
  retry() {
    const G = this.G,
      k = this.stuck,
      c = k.cp,
      p = G.player;
    this.stuck = null;
    Object.assign(this, { sc: k.sc, steps: k.steps, no: k.no, again: k.again, tries: k.tries, cp: c, f: { ...c.f }, clock: c.clock });
    this.open();
    this.reset();
    G.places.leave(true);
    G.sky.hour = c.hour;
    G.sky.rainTarget = c.rain;
    p.hp = 100;
    p.teleport(c.x, G.life.ground(c.x, c.z) + 0.05, c.z, c.yaw);
    p.cur = p.prev = null;
    G.camYaw = c.yaw;
    G.focus.copy(p.pos);
    if (c.car) {
      const q = c.car;
      G.traffic.clear(q.x, q.z);
      const v = new Vehicle(G, q.type, q.x, 0.05, q.z, q.yaw, { paint: q.paint });
      v.name = q.name;
      v.keep = v.touched = true;
      if (q.mods) {
        v.mods = { ...q.mods };
        applyMods(v);
      }
      G.traffic.list.push(v);
      if (q.mine) this.car = v;
      else this.others.push(v);
      if (q.load) ((v.loaded = 1), this.load(v));
      if (q.in) G.enter(v);
    }
    for (const id of c.pax) this.board(id);
    this.i = c.i - 1;
    this.next();
  }
  // no police, not lying down, not at the wheel
  reset() {
    const G = this.G,
      p = G.player;
    if (p.car) {
      const v = p.car;
      v.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      v.phys.speed = 0;
      v.vel.set(0, 0, 0);
      G.exit();
    }
    if (p.down) {
      p.rise();
      p.col.setEnabled(true);
    }
    G.wanted = 0;
    for (const h of G.people.peds) if (h.cop && !h.foe) h.gone = true;
    if (G.combat.heli) G.combat.drop();
    for (const v of G.traffic.list)
      if (v.siren) {
        v.siren = false;
        v.touched = true;
        v.ai = null;
        v.driver = null;
      }
  }
  next() {
    const G = this.G,
      last = this.s;
    if (last) TYPES[this.kind]?.leave?.(this, last);
    do this.s = this.steps[++this.i];
    while (this.s?.when && !this.s.when(this));
    const s = this.s;
    this.t = 0;
    this.d = { kills: 0, left: s?.hunt?.total ?? 0, ht: s?.hunt?.wait ?? 1.5, spill: 0 };
    this.lens = this.shutter = false;
    this.aimed = null;
    G.hud.obj('');
    G.hud.bar(null);
    G.missions.target(null);
    if (!s) return G.missions.end(true), '';
    this.kind = Object.keys(TYPES).find((k) => s[k] !== undefined);
    if (s.hour !== undefined) G.sky.hour = s.hour;
    if (s.rain !== undefined) {
      G.sky.rainTarget = s.rain;
      G.sky.rain = Math.max(G.sky.rain, s.rain * 0.6);
    }
    if (s.off) {
      for (const q of this.pax) if (!q.wheel) q.h.remove();
      this.pax = this.pax.filter((q) => q.wheel);
    }
    G.audio.mood = s.mood ?? (s.scene ? '' : s.breakout || s.chase || s.lose || s.race || s.hunt || s.waves || s.fight || s.foot ? 'kejar' : s.sneak || s.tail || s.crack || s.photo || s.sweep || s.holdup ? 'senyap' : '');
    if (s.scene) this.settle();
    if (s.scene) return this.play(s), '';
    for (const k in this.cast) {
      if (s.stay?.includes(k)) continue;
      this.cast[k].remove();
      delete this.cast[k];
    }
    for (const [id, x, z, yaw] of s.show || []) this.person(id, x, z, yaw);
    for (const id of s.pax || []) if (!this.pax.some((q) => q.id === id)) this.board(id);
    if (s.leftover !== 1) for (const h of this.foes) h.hp > 0 ? (h.gone = true) : (h.foe = 0);
    this.foes = [];
    if (s.cp || last?.scene) this.mark();
    this.talk = s.talk ? s.talk.map((l) => [...l]) : null;
    this.talkT = 1;
    if (s.wanted) this.heat(typeof s.wanted === 'function' ? s.wanted(this) : s.wanted);
    // a car that has to ram or run a gauntlet is built for it
    if (this.ramming && this.car) this.car.mods = { eng: 0, tires: 0, ...this.car.mods, armor: 3 };
    TYPES[this.kind].enter?.(this, s, G);
    return '';
  }

  // whoever was still after you gives up
  settle() {
    for (const h of this.foes) h.hp > 0 ? (h.gone = true) : (h.foe = 0);
    for (const v of this.rides) if (!v.dead) Object.assign(v, { ai: null, driver: v.driver === 'player' ? 'player' : null, keep: false, foe: 0, touched: true });
    this.foes = [];
    this.rides = [];
  }
  // ----- scenes -----
  play(s) {
    const G = this.G,
      p = G.player,
      c = this.sc,
      was = p.car;
    this.reset();
    const src = s.here ? (this.prey && !this.prey.dead ? this.prey.pos : p.pos) : s.at || (this.i ? p.pos : c.at),
      k = s.at || (!this.i && c.at) ? null : city.kerb(src.x, src.z),
      ox = k ? k.px : src.x,
      oz = k ? k.pz : src.z,
      yaw = s.yaw ?? 0;
    for (const k in this.cast)
      if (k !== s.who) {
        this.cast[k].remove();
        delete this.cast[k];
      }
    p.aiming = p.crouch = false;
    const X = (a, b) => ox + Math.cos(yaw) * a + Math.sin(yaw) * b,
      Z = (a, b) => oz - Math.sin(yaw) * a + Math.cos(yaw) * b,
      E = Math.PI / 2 + yaw;
    G.traffic.clear(ox, oz, 2.6);
    p.teleport(X(-1, 0.1), G.life.ground(ox - 1, oz) + 0.05, Z(-1, 0.1), E);
    p.cur = p.prev = null;
    p.mv.set(0, 0, 0);
    p.want = E;
    const main = this.person(s.who || c.who, X(0.75, 0), Z(0.75, 0), E + Math.PI);
    [].concat(s.also || []).forEach((id, i) => this.person(id, X(0.45 - i * 0.9, -1.5 - i * 0.25), Z(0.45 - i * 0.9, -1.5 - i * 0.25), yaw + (i ? 0.2 : -0.5)));
    this.scene = { s, k: -1, main, x: ox, z: oz, y: main.pos.y, yaw, was: was && was.health > 0 ? was : null };
    $('#cine').className = 'on';
    $('#cine h3').textContent = !this.i && !c.job ? c.name : '';
    $('#cine h4').textContent = !this.i && !c.job ? 'Bab ' + (this.no + 1) : '';
    for (const q of G.shop.places) q.m.visible = false;
    G.hud.cut();
    this.line();
  }
  line() {
    const c = this.scene,
      l = c.s.scene[++c.k];
    if (!l) return c.s.choice ? this.ask() : this.shut();
    c.who = l[0];
    c.t = 1.9 + l[1].length * 0.05;
    c.age = 0;
    c.shot = l[2] || (c.k === 0 ? 'crane' : ['over', 'close', 'over', 'low', 'two'][(c.k + this.i) % 5]);
    if (c.k) $('#cine h3').textContent = $('#cine h4').textContent = '';
    $('#cine b').textContent = l[0] === 'you' ? 'Kau' : WHO[l[0]][0];
    $('#cine b').style.color = l[0] === 'you' ? '#fff' : WHO[l[0]][2];
    $('#cine span').textContent = l[1];
  }
  // two ways forward; either key works on the keyboard and the pad
  ask() {
    const c = this.scene;
    c.ask = c.s.choice;
    c.shot = 'two';
    c.age = 0;
    $('#cine p').style.display = 'none';
    const e = $('#choice');
    e.style.display = 'flex';
    e.innerHTML = this.G.hud.keys(c.ask.map((o, i) => `<div><k>${'EF'[i]}</k> <b>${o.t}</b><small>${o.info}</small></div>`).join(''));
  }
  pick(i) {
    const c = this.scene;
    this.f[c.s.set] = i;
    if (c.s.set === 'loud') this.tale.loud = i;
    this.G.audio.blip(700);
    this.shut();
  }
  shut() {
    const c = this.scene,
      G = this.G,
      n = this.steps.slice(this.i + 1).find((s) => !s.when || s.when(this));
    this.scene = null;
    $('#cine').className = '';
    $('#cine p').style.display = '';
    $('#choice').style.display = 'none';
    G.camYaw = G.player.yaw;
    G.camPitch = 0.12;
    G.cl = undefined;
    G.hud.cut();
    if (c.was && !c.was.dead && !c.s.walk && n && WHEELS.some((k) => n[k] !== undefined)) G.enter(c.was);
    this.next();
  }
  // the camera for scenes. Every shot keeps clear of walls
  shot(cam, dt) {
    const c = this.scene;
    if (!c) return false;
    c.age += dt;
    const G = this.G,
      you = c.who === 'you',
      A = G.player.pos,
      B = (this.cast[c.who] || c.main).pos,
      f = you ? c.main.pos : A,
      t = you ? A : B,
      dx = t.x - f.x,
      dz = t.z - f.z,
      L = Math.hypot(dx, dz) || 1,
      ux = dx / L,
      uz = dz / L,
      s = you ? -1 : 1,
      a = c.age,
      y = c.y,
      mx = (A.x + c.main.pos.x) / 2,
      mz = (A.z + c.main.pos.z) / 2;
    let P,
      T,
      fov = 34;
    if (c.shot === 'crane') {
      // comes down over the street and settles on the two of them
      const k = 1 - Math.pow(1 - Math.min(1, a / 3.2), 3);
      P = [mx - ux * 1.6 + uz * (9 - 6.2 * k), y + 7.5 - 5.8 * k, mz - uz * 1.6 - ux * (9 - 6.2 * k)];
      T = [mx, y + 1.3, mz];
      fov = 48 - 6 * k;
    } else if (c.shot === 'close') {
      P = [t.x - ux * (1.15 - a * 0.015) + uz * 0.35 * s, y + 1.6, t.z - uz * (1.15 - a * 0.015) - ux * 0.35 * s];
      T = [t.x, y + 1.57, t.z];
      fov = 30;
    } else if (c.shot === 'low') {
      P = [t.x - ux * 1.9 + uz * (0.9 + a * 0.03) * s, y + 0.75, t.z - uz * 1.9 - ux * (0.9 + a * 0.03) * s];
      T = [t.x, y + 1.45, t.z];
      fov = 38;
    } else if (c.shot === 'two') {
      const w = 0.5 + a * 0.035;
      P = [mx + (uz * Math.cos(w) - ux * Math.sin(w)) * 3.1, y + 1.55, mz + (-ux * Math.cos(w) - uz * Math.sin(w)) * 3.1];
      T = [mx, y + 1.3, mz];
      fov = 42;
    } else {
      P = [f.x - ux * 0.35 + uz * (0.62 + a * 0.012) * s, y + 1.62, f.z - uz * 0.35 - ux * (0.62 + a * 0.012) * s];
      T = [t.x, y + 1.52, t.z];
    }
    // pull in front of anything solid
    const o = new V3(...T),
      d = new V3(...P).sub(o),
      D = d.length();
    d.divideScalar(D);
    const hit = G.phys.castRay(new G.R.Ray(o, d), D + 0.25, true, undefined, undefined, undefined, undefined, (q) => !q.parent());
    cam.position.copy(o).addScaledVector(d, hit ? Math.max(0.7, hit.timeOfImpact - 0.25) : D);
    cam.lookAt(o);
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return true;
  }

  // ----- every frame, before the other controls: the marker in the street, trying again, the camera phone -----
  frame(dt) {
    const G = this.G,
      p = G.player,
      M = G.missions,
      I = G.I,
      T = performance.now() * 0.001;
    this.quiet = Math.max(0, (this.quiet || 0) - dt);
    for (const k in this.cast) {
      const h = this.cast[k];
      h.w += dt;
      const talk = this.scene && this.scene.who === k;
      h.locomotion(0, dt);
      if (!this.scene && !this.s?.show) h.yaw = Math.atan2(p.pos.x - h.pos.x, p.pos.z - h.pos.z);
      h.place();
      h.g_ += ((talk ? 0.85 : 0) - h.g_) * Math.min(1, dt * 5);
      if (h.g_ > 0.03) {
        h.group.updateMatrixWorld(true);
        const a = Math.sin(h.w * 2.9) * 0.2,
          b = Math.sin(h.w * 2.1 + 1) * 0.18;
        G.life.arm(h, 'R', [-0.25, -0.8, 0.35 + a], [0.12 + b, 0.3 + a, 0.9], h.g_);
        G.life.arm(h, 'L', [0.25, -0.9, 0.22 - a], [-0.1, 0.05 - a, 0.9], h.g_ * 0.7);
      }
    }
    if (M.cur) {
      this.m.visible = false;
      this.lens = !!this.s?.photo && !p.car && !p.down && !!I.mb[2];
      if (this.lens && I.click(0)) this.shutter = true;
      return this.scene ? '' : this.hintNow || this.takedown();
    }
    if (this.stuck) {
      this.m.visible = false;
      if (G.over) return '';
      if (I.hit('KeyE')) return this.retry(), '';
      if (I.hit('KeyX')) return (this.stuck = null), this.place(), '';
      return `<k>E</k> Cuba lagi dari titik simpan · <k>X</k> Tinggalkan`;
    }
    const c = this.ch;
    this.m.visible = !!c && !G.over;
    this.m.scale.x = this.m.scale.z = 1.25 + 0.12 * Math.sin(T * 3);
    if (c && c.call && this.ring > 0 && (this.ring -= dt) <= 0) {
      G.hud.phone(WHO[c.who][0], c.call, WHO[c.who][2]);
      G.audio.phone();
    }
    if (c && near(p.pos, c.at, p.car ? 5.5 : 2.2) && !M.cool && !G.places.in && !p.down) {
      if (G.wanted >= 1) return 'Hilangkan polis dulu';
      if (I.hit('KeyE')) this.start();
      return `<k>E</k> Cerita: ${c.name}`;
    }
    return '';
  }
  // behind a guard who has not noticed you
  takedown() {
    const G = this.G,
      p = G.player;
    if (p.car || p.down) return '';
    for (const h of this.foes)
      if (h.guard && !h.down && h.sus < 0.9 && near(h.pos, p.pos, 1.7)) {
        const f = ((p.pos.x - h.pos.x) * Math.sin(h.yaw) + (p.pos.z - h.pos.z) * Math.cos(h.yaw)) / (Math.hypot(p.pos.x - h.pos.x, p.pos.z - h.pos.z) || 1);
        if (f > 0.25) continue;
        if (G.I.hit('KeyE')) {
          h.hp = 0;
          h.cone.visible = false;
          h.knock({ x: 0, y: 0.4, z: 0 }, 0.3);
          G.audio.thud(0.4);
          this.f.quiet = (this.f.quiet || 0) + 1;
        }
        return '<k>E</k> Tumbangkan senyap-senyap';
      }
    return '';
  }
  // called by Missions while something is running
  run(dt) {
    const G = this.G,
      p = G.player,
      s = this.s;
    if (!s) return;
    this.t += dt;
    this.hintNow = '';
    const c = this.scene;
    if (c) {
      c.t -= dt;
      const I = G.I;
      if (c.ask) {
        if (c.age < 0.3) return;
        if (I.hit('KeyE') || I.hit('Digit1')) return this.pick(0);
        if (I.hit('KeyF') || I.hit('Digit2')) return this.pick(1);
        return;
      }
      if (I.hit('KeyX')) {
        c.k = c.s.scene.length;
        return c.s.choice ? this.ask() : this.shut();
      }
      if (c.t <= 0 || (c.age > 0.35 && (I.hit('KeyE') || I.hit('Space') || I.click(0)))) this.line();
      return;
    }
    if (G.over) return;
    this.clock += dt;
    this.ride();
    if (this.car && (this.car.health <= 0 || this.car.dead || this.car.sunk) && WHEELS.includes(this.kind)) return this.fail('Kereta dah hancur');
    if (s.time && !s.race) {
      this.d.clock = (this.d.clock ?? s.time * this.ease) - dt;
      if (this.d.clock <= 0) return this.fail(s.late || 'Masa habis');
    }
    if (this.talk?.length && (this.talkT -= dt) <= 0) {
      const l = this.talk.shift();
      this.tell(l[0], l[1]);
      this.talkT = 2.3 + l[1].length * 0.055;
    }
    if (s.careful && !this.carry(s, dt)) return;
    if (s.storm) this.storm(dt);
    if (s.hunt) this.hunt(s.hunt, dt);
    if (s.guns) this.cover(dt);
    if (p.car) this.f.hp = p.car.health;
    const sp = p.car ? Math.abs(p.car.speed) : 0;
    if (sp > 24) this.bark('laju');
    this.d.hint = '';
    const now = this.s,
      txt = TYPES[this.kind].run(this, s, G, dt);
    if (this.s !== now || !G.missions.cur) return;
    this.hintNow = this.d.hint;
    G.hud.obj((txt || '') + (s.time && !s.race ? this.clockText(this.d.clock) : ''));
  }

  // ----- things that can happen during any step -----
  // something on board that does not like being thrown about
  carry(s, dt) {
    const G = this.G,
      v = G.player.car,
      d = this.d;
    if (v) {
      const l = v.vel;
      d.v0 ||= l.clone();
      const a = Math.hypot(l.x - d.v0.x, l.z - d.v0.z) / Math.max(dt, 0.008);
      d.v0.copy(l);
      d.av = (d.av || 0) + (Math.min(a, 60) - (d.av || 0)) * Math.min(1, dt * 7);
      if (d.av > 7.2) d.spill += (d.av - 7.2) * dt * 1.5;
      if (d.av > 11) this.bark('tumpah');
    }
    this.f.spill = d.spill;
    G.hud.bar(s.careful, 1 - d.spill / 100, d.spill > 60 ? '#ff5a4a' : '#d9b48a');
    if (d.spill < 100) return true;
    this.fail('Habis tumpah');
    return false;
  }
  grip(v, k) {
    v.mods ||= { eng: 0, armor: 0, tires: 0 };
    applyMods(v);
    v.phys.spec = { ...v.phys.spec, grip: v.phys.spec.grip * k };
  }
  storm(dt) {
    const G = this.G,
      v = G.player.car;
    if (v && this.gripped !== v) {
      if (this.gripped && !this.gripped.dead) this.grip(this.gripped, 1);
      this.grip(v, 0.74);
      this.gripped = v;
    }
    this.bolt = (this.bolt ?? 3) - dt;
    if (this.bolt <= 0) {
      this.bolt = 5 + Math.random() * 9;
      G.final.uniforms.exposure.value = 3.4;
      G.audio.thunder();
    }
  }
  focus(on) {
    const p = this.G.player,
      v = on === 'buddy' ? this.buddy : p.car;
    return v && !v.dead ? v : { pos: p.pos, vel: { x: 0, z: 0 }, fwd: { x: 0, z: 1 } };
  }
  hunt(H, dt) {
    const G = this.G,
      d = this.d,
      p = G.player,
      now = this.rides.filter((v) => this.up(v));
    d.ht -= dt;
    if (d.left > 0 && now.length < H.n && d.ht <= 0) {
      let v = null; // asked for a target before it exists
      v = G.traffic.randomSpawn(45, 150, H.type || 'sedan', { cop: 1, cruise: H.cruise || 28, target: () => ({ ...ram(v, this.focus(H.on)), k: H.on || 'p' }) });
      if (v) {
        Object.assign(v, { foe: 1, touched: true, keep: true, name: H.name || 'Orang Rimau', counted: false, health: H.hp || 70 });
        v.paint.setHex(H.paint ?? 0x3a0d0b);
        this.rides.push(v);
        d.left--;
        d.ht = H.every ?? 4;
      } else d.ht = 0.4;
    }
    for (const v of this.rides) {
      if (v.counted) continue;
      const D = v.pos.distanceTo(p.pos);
      if (v.phys.flipped > 3) v.health = 0;
      if (!this.up(v)) {
        v.counted = true;
        v.keep = false;
        if (v.dead) d.left++;
        else {
          d.kills++;
          this.f.kills = (this.f.kills || 0) + 1;
          this.bark('kena');
        }
        continue;
      }
      // pressed together: keep your foot down and grind them to scrap
      if (p.car && D < 5.2 && Math.abs(p.car.ctl.t) > 0.4) {
        v.health = Math.max(0, v.health - 9 * dt);
        v.dirt = (100 - v.health) / 90;
        if (Math.random() < dt * 9) G.puff((v.pos.x + p.car.pos.x) / 2, v.pos.y + 0.3, (v.pos.z + p.car.pos.z) / 2, { c: [6, 3.6, 1], a: 0.9, s: 0.07, gr: 0, life: 0.4, sp: 6, vy: 2.5, g: 10 });
      }
      // hopelessly behind: another one takes over
      v.far = D > 150 ? (v.far || 0) + dt : 0;
      if (v.far > 5) {
        v.counted = true;
        v.keep = false;
        v.ai = v.driver = null;
        d.left++;
        continue;
      }
      if (!H.guns || D > 30) continue;
      v.fire = (v.fire ?? 2) - dt;
      if (v.fire <= 0) {
        v.fire = 1.3 + Math.random() * 1.4;
        G.combat.shootAt(new V3(v.pos.x, v.pos.y + 0.75, v.pos.z), 0.3 * (1 - this.help * 0.15), 8);
      }
    }
  }
  // the friend beside you leans out and shoots at the nearest one
  cover(dt) {
    const G = this.G,
      v = G.player.car,
      d = this.d;
    d.gun = (d.gun ?? 1) - dt;
    if (!v || !this.seats || d.gun > 0) return;
    const T = [...this.rides.filter((q) => this.up(q)), ...(this.prey && this.up(this.prey) ? [this.prey] : [])];
    let b = null,
      m = 48;
    for (const q of T) {
      const D = q.pos.distanceTo(v.pos);
      if (D < m) ((m = D), (b = q));
    }
    if (!b) return;
    d.gun = 0.34 + Math.random() * 0.25;
    const from = new V3(v.pos.x + v.fwd.z, v.pos.y + 0.8, v.pos.z - v.fwd.x);
    if (wall(G, from, new V3(b.pos.x, b.pos.y + 0.5, b.pos.z), 1)) return;
    G.audio.shot(0.5);
    G.puff(from.x, from.y, from.z, { c: [8, 5, 2], a: 1, s: 0.3, life: 0.06, g: 0.01, sp: 0 });
    if (Math.random() > 1.05 - m / 58) return;
    G.puff(b.pos.x, b.pos.y + 0.5, b.pos.z, { c: [6, 3.6, 1], a: 0.9, s: 0.08, gr: 0, life: 0.4, sp: 5, vy: 2, g: 9 });
    b.health = Math.max(b === this.prey ? 25 : 0, b.health - (b === this.prey ? 1.8 : 6));
    b.dirt = (100 - b.health) / 90;
  }
}
