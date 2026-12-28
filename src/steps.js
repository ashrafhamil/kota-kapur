// The building blocks of missions. A step has enter (set it up), run (every frame: returns what to do, or moves on) and leave.
// S is the running story, s the step as written in chapters.js, S.d scratch data that is thrown away with the step.
import * as THREE from 'three';
import { city, CURB } from './city.js';
import { Vehicle } from './vehicles.js';
import { near, fist, runner, guard, cone, raider, friend, along, wall, head } from './gang.js';
const V3 = THREE.Vector3,
  clamp = THREE.MathUtils.clamp,
  slow = (v, k = 6) => !v || Math.abs(v.speed) < k,
  alive = (L) => L.filter((h) => h.hp > 0 && !h.dead && !h.gone),
  pct = (x) => Math.round(clamp(x, 0, 1) * 100);
// the road and lane beside a place, and where along it
export function lane(x, z, back = 0) {
  const n = city.nearest(x, z),
    e = n.e,
    arc = e.bw && n.left < 0 ? e.bw : e.fw,
    s = arc === e.fw ? n.s : arc.len - n.s;
  return { arc, s: clamp(s - back, arc.t0 + 1, Math.max(arc.t0 + 2, arc.len - arc.t1 - 6)) };
}
export const onRoad = ([x, z]) => {
  const n = city.nearest(x, z),
    q = n.e.path.at(n.s);
  return { x: q.x, z: q.z, fx: q.fx, fz: q.fz };
};
// a lap of both halves of town, for people who only want to get away
export const LAP = [
  [-250, -300], [-90, -440], [160, -330], [430, -200], [610, 20], [420, 260], [180, 220], [-60, 330], [-240, 130],
];
export function drop(S, type, x, z, yaw, o = {}) {
  const G = S.G;
  G.traffic.clear(x, z);
  const v = new Vehicle(G, type, x, 0.05, z, yaw, o);
  v.keep = v.touched = true;
  G.traffic.list.push(v);
  return v;
}
// a car with a driver at a place in the lane, or a little further along when somebody is standing there
function join(G, type, k, ai) {
  const at = k.arc.path.at(k.s),
    tries = [k];
  for (let r = 14; r < 60; r += 9) for (let a = 0; a < 6; a++) tries.push(lane(at.x + Math.cos(a * 1.05) * r, at.z + Math.sin(a * 1.05) * r));
  for (const q of tries) {
    const c = city.lanePt(q.arc, 0, q.s);
    if (Math.hypot(c.x - G.focus.x, c.z - G.focus.z) < 12) continue;
    G.traffic.clear(c.x, c.z, 11.5);
    const v = G.traffic.spawn(type, q.arc, 0, q.s, ai);
    if (v) return v;
  }
  return null;
}
export const TYPES = {
  // ----- moving about -----
  drive: {
    enter: (S, s) => S.aim(s.drive, s.r || 5.5),
    run(S, s, G) {
      const p = G.player,
        v = p.car;
      if (S.car && v !== S.car) return S.aim(S.car.pos, 3), 'Naik balik ' + S.car.name;
      S.aim(s.drive, s.r || 5.5);
      if (S.seats && !v) return 'Cari kereta';
      if (G.wanted >= 1 && !s.hot) return 'Hilangkan polis dulu';
      if (!near(p.pos, s.drive, (s.r || 5.5) + 1.5)) return s.text;
      if (!s.hot && S.rides.some((q) => S.up(q) && near(q.pos, p.pos, 40))) return 'Ada lagi yang mengejar. Hilangkan dulu';
      return slow(v) ? S.next() : 'Berhenti kat sini';
    },
  },
  take: {
    enter(S, s) {
      S.car = drop(S, s.take, s.x, s.z, s.yaw, { paint: s.paint });
      if (s.name) S.car.name = s.name;
      if (s.guards) S.watch(s.guards, s);
    },
    run(S, s, G) {
      if (G.player.car === S.car) return S.next();
      S.aim(S.car.pos, 3.5);
      return s.text;
    },
  },
  meet: {
    enter: (S, s) => S.person(s.meet, s.x, s.z),
    run(S, s, G) {
      const v = G.player.car;
      S.aim(s, 5);
      if (!v || v.spec.bike) return near(G.player.pos, s, 14) ? 'Cari kereta dulu, bukan motor' : s.text;
      if (!near(v.pos, s, 10)) return s.text;
      if (!slow(v, 3)) return 'Berhenti kat sini';
      G.audio.door();
      S.board(s.meet);
      return S.next();
    },
  },
  go: {
    enter: (S, s) => S.aim(s.go, s.r || 3),
    run(S, s, G, dt) {
      const p = G.player;
      S.aim(s.go, s.r || 3);
      if (p.car || !near(p.pos, s.go, (s.r || 3) + 0.4)) return (S.d.w = 0), p.car && near(p.pos, s.go, 25) ? 'Keluar kereta' : s.text;
      // something is burning in a drum
      if (s.fire && S.d.w) G.puff(s.go.x, 0.9, s.go.z, { c: [5, 1.9, 0.4], a: 0.8, s: 0.4, gr: 0.9, vy: 2.2, life: 0.6 });
      return S.work(s, dt) ? S.next() : S.d.say || s.text;
    },
  },
  collect: {
    enter: (S, s) => (S.d.left = s.collect.map((q) => ({ ...q, m: S.marker(q, s.car ? 4 : 1.1) }))),
    run(S, s, G, dt) {
      const p = G.player,
        L = S.d.left,
        q = L.reduce((a, b) => (Math.hypot(b.x - p.pos.x, b.z - p.pos.z) < Math.hypot(a.x - p.pos.x, a.z - p.pos.z) ? b : a));
      if (S.aimed !== q) S.d.w = 0;
      S.aim(q, 0.1);
      S.aimed = q;
      if (near(p.pos, q, s.car ? 5 : 1.9) && Math.abs(p.pos.y - (q.y ?? p.pos.y)) < 3 && (s.car ? slow(p.car, 3) : !p.car) && S.work({ work: q.work ?? s.work ?? 0.01, act: q.act || s.act }, dt)) {
        q.m.visible = false;
        L.splice(L.indexOf(q), 1);
        G.audio.blip(880);
        if (q.say) S.tell(...q.say);
        S.d.w = 0;
        S.d.say = '';
        if (!L.length) return S.next();
      }
      return S.d.say || `${s.text} (${s.collect.length - L.length} / ${s.collect.length})`;
    },
  },

  // ----- the law -----
  lose: {
    enter: (S, s) => s.lose > 1 && S.heat(s.lose),
    run(S, s, G) {
      // a getaway never gets worse than it began, and friends closing roads slowly thin the chase out
      const top = (S.d.top ??= Math.ceil(G.wanted)),
        now = s.help ? Math.max(2, top - Math.floor(S.t / 35)) : top;
      if (S.d.now > now) {
        G.hud.msg(s.help, 2.8);
        G.audio.blip(660);
      }
      S.d.now = now;
      if (G.wanted > now) G.wanted = now;
      if (G.wanted <= 0 && S.t > 2) return S.next();
      return G.evading ? 'Diorang tak nampak kau. Teruskan' : !G.player.car && S.t < 14 ? 'Cari kereta, lepas tu lari' : s.text;
    },
  },
  // the whole force is after you and nobody gives up: reach the way out
  breakout: {
    enter(S, s) {
      S.heat(s.breakout);
      S.lock = true;
      S.aim(s.to, 7);
      S.G.combat.bt = 3;
    },
    run(S, s, G) {
      const p = G.player;
      if (G.wanted < s.breakout) G.wanted = s.breakout;
      S.aim(s.to, 7);
      if (near(p.pos, s.to, 8.5) && slow(p.car, 9)) {
        S.lock = false;
        G.wanted = 0;
        return S.next();
      }
      return p.car ? s.text : 'Cari kereta!';
    },
    leave: (S) => (S.lock = false),
  },

  // ----- fighting -----
  fight: {
    enter(S, s, G) {
      s.fight.forEach(([x, z, k], i) => S.foe(s.x + x, s.z + z, { ix: i, dye: s.dye, fist: s.fists || k === 'fist', hp: s.hp, yaw: Math.atan2(-x, -z) }));
      S.crates(s.cover, s);
      if (s.friends) s.friends.forEach(([id, x, z]) => S.ally(id, s.x + x, s.z + z));
      S.aim(s, 14);
    },
    run(S, s, G) {
      const n = alive(S.foes).length;
      if (!n) return S.next();
      if (near(G.player.pos, s, 32)) S.aim(null);
      return `${s.text} (tinggal ${n})`;
    },
  },
  // hold a doorway against one wave after another
  waves: {
    enter(S, s) {
      Object.assign(S.d, { n: -1, rest: 3, hp: 100 });
      S.crates(s.cover, s);
      (s.friends || []).forEach(([id, x, z]) => S.ally(id, s.x + x, s.z + z));
      S.aim(s, 5);
    },
    run(S, s, G, dt) {
      const d = S.d,
        L = alive(S.foes);
      G.hud.bar('Kopitiam', d.hp / 100, d.hp < 35 ? '#ff5a4a' : '#63b96b');
      S.f.shop = d.hp;
      if (d.hp <= 0) return S.fail('Kopitiam dah hancur');
      if (L.length) return `Pertahankan kopitiam · gelombang ${d.n + 1} / ${s.waves.length} (tinggal ${L.length})`;
      if (d.n >= s.waves.length - 1) return S.next();
      if ((d.rest -= dt) > 0) return `Gelombang seterusnya dalam ${Math.ceil(d.rest)}`;
      d.n++;
      d.rest = 7;
      if (d.n) {
        d.hp = Math.min(100, d.hp + 15);
        G.player.hp = Math.min(100, G.player.hp + 35);
      }
      G.audio.sting();
      const W = s.waves[d.n];
      for (let i = 0; i < W; i++) {
        const q = s.from[i % s.from.length];
        S.foe(q.x + (i % 3) * 1.4 - 1.4, q.z + Math.floor(i / 3) * 1.5, {
          ix: i,
          dye: s.dye,
          hp: 45 + d.n * 6,
          brain: (h) => raider(G, s, (t) => (d.hp -= t * 1.5)),
        });
      }
      if (s.lines?.[d.n]) S.tell(...s.lines[d.n]);
      return '';
    },
  },
  // cars keep coming at you while a friend shoots out of the window
  wreck: {
    run(S, s) {
      const n = s.hunt.total - S.d.kills;
      return n <= 0 ? S.next() : `${s.text} (tinggal ${n})`;
    },
  },

  // ----- cars that matter -----
  chase: {
    enter(S, s, G) {
      const v = s.keep && S.prey;
      if (!v) {
        const at = s.at || { x: G.player.pos.x, z: G.player.pos.z },
          k = lane(at.x, at.z, s.at ? 0 : -70);
        S.prey = join(G, s.chase, k, { cruise: 0 }) || G.traffic.randomSpawn(60, 190, s.chase, { cruise: 0 });
      }
      if (!S.prey) return S.fail('Dia dah hilang');
      const q = S.prey;
      Object.assign(q, { keep: true, foe: 1, touched: true });
      if (!s.keep) q.mods = { eng: 0, tires: 0, ...q.mods, armor: s.tough ?? 2 };
      if (s.paint !== undefined) q.paint.setHex(s.paint);
      if (s.name) q.name = s.name;
      // away from the player first, then round and round
      const pts = (s.route || LAP).map(onRoad);
      let k = 0;
      if (!s.route) pts.forEach((c, i) => Math.hypot(c.x - q.pos.x, c.z - q.pos.z) < Math.hypot(pts[k].x - q.pos.x, pts[k].z - q.pos.z) && (k = i));
      S.d.at = { k: s.route ? 0 : k + 1, id: 'p' };
      S.d.pts = pts;
      Object.assign(q.ai, { cop: 1, target: along(pts, S.d.at, true), cruise: 0 });
      S.d.off = false;
    },
    run(S, s, G) {
      const q = S.prey,
        p = G.player,
        d = S.d,
        D = q.pos.distanceTo(p.pos),
        hp = clamp((q.health - 25) / 75, 0, 1);
      S.aim(q.pos, 2.6);
      if (!d.off && (D < 60 || S.t > 20)) d.off = true;
      if (near(q.pos, d.pts[d.at.k % d.pts.length], 60)) d.at.k++;
      if (q.ai) q.ai.cruise = d.off ? clamp((s.speed || 29) - D * 0.09, 10, 30) : 0;
      if (q.dead) return S.fail('Dia dah lepas');
      if (hp <= 0 || !q.driver || q.driver === 'player') {
        if (q.driver !== 'player') q.driver = null;
        q.ai = null;
        q.health = Math.max(q.health, 12);
        G.hud.bar(null);
        if (D < 40 && slow(p.car, 12)) return S.next();
        return 'Berhenti sebelah ' + q.name;
      }
      G.hud.bar(q.name, hp, '#ff9d2e');
      if (d.off && D > (s.far || 330)) return S.fail(s.gone || 'Dia dah lepas');
      return s.text;
    },
  },
  // keep a car in sight without the driver noticing
  tail: {
    enter(S, s, G) {
      const k = lane(s.at.x, s.at.z);
      S.prey = join(G, s.tail, k, { cruise: 9, target: () => ({ x: s.to.x, z: s.to.z, k: 't' }) });
      if (!S.prey) return S.fail('Kereta tu dah pergi');
      Object.assign(S.prey, { keep: true, foe: 1, touched: true });
      S.prey.paint.setHex(s.paint ?? 0x20242a);
      S.prey.name = s.name || 'Kereta tu';
      Object.assign(S.d, { sus: 0, gone: 0 });
    },
    run(S, s, G, dt) {
      const q = S.prey,
        p = G.player,
        d = S.d,
        D = q.pos.distanceTo(p.pos),
        f = q.fwd,
        ahead = ((p.pos.x - q.pos.x) * f.x + (p.pos.z - q.pos.z) * f.z) / (D || 1),
        noise = p.car ? Math.abs(p.car.speed) > 19 || G.I.k('KeyH') : 0;
      if (q.dead || !q.ai) return S.fail('Kau dah kacau rancangan');
      // it only sets off once you are there to see it
      if (D < 62 || S.t > 40) d.go = 1;
      q.ai.cruise = !d.go ? 0 : D > 75 ? 6.5 : 9.5;
      q.health = Math.max(q.health, 60);
      S.aim(q.pos, 2.4);
      let k = -0.1;
      if (D < 15) k = 0.42;
      else if (D < 34 && ahead > 0.6) k = 0.25;
      else if (D < 28 && noise) k = 0.3;
      if (q.health < (d.h0 ?? 100) - 4) k = 9;
      d.h0 = q.health;
      d.sus = clamp(d.sus + k * dt, 0, 1);
      d.gone = D > 115 && d.go ? d.gone + dt : 0;
      G.hud.bar('Curiga', d.sus, d.sus > 0.6 ? '#ff5a4a' : '#ffd34d');
      if (d.sus > 0.55) S.f.seen = 1;
      if (d.sus >= 1) return S.fail('Dia perasan kau ekor dia');
      if (d.gone > 9) return S.fail('Kau hilang jejak dia');
      if (near(q.pos, s.to, 38) || S.t > 240) {
        q.ai.cruise = 0;
        G.hud.bar(null);
        return S.next();
      }
      return d.gone ? 'Rapat sikit, dah nak hilang' : D < 20 ? 'Jauh sikit, dia nampak kau' : s.text;
    },
  },
  escort: {
    enter(S, s, G) {
      const k = lane(s.at.x, s.at.z);
      const v = (S.buddy = join(G, s.escort, k, { cruise: 0, panic: true, target: () => ({ x: s.to.x, z: s.to.z, k: 'b' }) }));
      if (!v) return S.fail('Lori tak dapat jalan');
      Object.assign(v, { keep: true, touched: true, foe: 1, name: s.name || v.name });
      if (s.paint !== undefined) v.paint.setHex(s.paint);
      if (s.load) S.load(v);
      if (s.who) S.driver(s.who, v);
    },
    run(S, s, G) {
      const v = S.buddy,
        p = G.player,
        D = v.pos.distanceTo(p.pos);
      S.aim(v.pos, 2.6);
      S.f.lori = v.health;
      if (v.dead || v.health <= 8 || !v.ai) return S.fail((s.name || 'Lori') + ' dah hancur');
      G.hud.bar(s.name || v.name, v.health / 100, v.health < 40 ? '#ff5a4a' : '#63b96b');
      v.ai.cruise = S.d.go ? (D > 90 ? 5 : 13.5) : 0;
      if (!S.d.go && D < 30 && p.car) {
        S.d.go = 1;
        G.audio.horn(v);
      }
      if (near(v.pos, s.to, 26) || (S.t > 330 && near(v.pos, s.to, 90))) {
        v.ai.cruise = 0;
        return S.next();
      }
      return D > 90 ? 'Jangan jauh sangat dari lori' : S.d.go ? s.text : 'Naik kereta, rapat dengan lori';
    },
  },
  race: {
    enter(S, s, G) {
      const d = S.d,
        P = (d.pts = s.race.map(onRoad)),
        first = Math.atan2(P[0].x - G.player.pos.x, P[0].z - G.player.pos.z);
      Object.assign(d, { k: 0, go: s.rivals ? 3.4 : 0, left: s.time ? s.time * S.ease : 0, R: [] });
      const v = G.player.car;
      if (v && s.rivals) S.face(v, city.route(v.pos, P[0]), first);
      // fewer ordinary cars on the course
      if (s.rivals || s.storm) {
        S.max0 = G.traffic.max;
        G.traffic.max = Math.round(S.max0 * 0.4);
        for (const q of [...G.traffic.list]) if (q.driver === 'npc' && !q.keep && !q.siren && G.hidden(q.pos.x, q.pos.z)) G.traffic.clear(q.pos.x, q.pos.z, 0.5);
      }
      if (v?.spec.bike) v.mods = { eng: 0, tires: 0, ...v.mods, armor: 2 };
      let n = 0;
      for (let i = 0; i < (s.rivals || 0); i++) {
        const k = lane(G.player.pos.x, G.player.pos.z),
          at = { k: 0, id: 'v' + i },
          back = k.arc.path.at(k.s),
          same = v ? back.fx * Math.sin(first) + back.fz * Math.cos(first) > 0 : true,
          arc = same || !k.arc.twin ? k.arc : k.arc.twin,
          s0 = same || !k.arc.twin ? k.s : k.arc.len - k.s,
          // ahead of you while the road is long enough, otherwise behind
          far = s0 + 12 + i * 11.5,
          at0 = far < arc.len - arc.t1 - 2 ? far : Math.max(1, s0 - 12 - (n++) * 11.5),
          q = city.lanePt(arc, Math.min(i % 2, arc.lanes - 1), at0);
        G.traffic.clear(q.x, q.z, 11.5);
        const r = G.traffic.spawn(s.with || 'coupe', arc, Math.min(i % 2, arc.lanes - 1), at0, { cop: 1, cruise: 0, target: along(P, at) });
        if (!r) continue;
        r.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        Object.assign(r, { keep: true, touched: true, foe: 1, race: at, name: s.names?.[i] || 'Lawan ' + (i + 1) });
        r.paint.setHex([0xc21a72, 0x0e6b4b, 0xd6b20a][i % 3]);
        d.R.push(r);
        S.others.push(r);
      }
      S.aim(P[0], 8);
    },
    run(S, s, G, dt) {
      const d = S.d,
        p = G.player,
        P = d.pts,
        v = p.car;
      if (d.go > 0) {
        const a = Math.ceil(d.go);
        d.go -= dt;
        const b = Math.ceil(d.go);
        if (v) v.phys.body.setLinvel({ x: 0, y: Math.min(0, v.vel.y), z: 0 }, true);
        if (a !== b && b < 4) {
          G.hud.big_(b > 0 ? String(b) : 'Jalan!', '', 'win');
          G.audio.blip(b > 0 ? 440 : 880);
        }
        return 'Sedia';
      }
      const prog = (k, q) => (k >= P.length ? 1e6 - k : k * 1000 - Math.hypot(P[k].x - q.x, P[k].z - q.z)),
        me = prog(d.k, p.pos);
      let place = 1;
      for (const r of d.R) {
        const at = r.race;
        if (at.k < P.length && near(r.pos, P[at.k], 45)) at.k++;
        const out = r.dead || !r.ai || r.health <= 0,
          q = prog(at.k, r.pos);
        if (at.k >= P.length && !out && !at.done) at.done = S.t;
        if (!out) r.ai.cruise = clamp((s.speed || 22) + (me - q) * 0.02, 13, (s.speed || 22) + 5);
        if ((!out && q > me) || at.done) place++;
      }
      if (near(p.pos, P[d.k], v ? 12 : 4)) {
        d.k++;
        G.audio.blip(880);
        d.left += s.more || 0;
        if (v) v.health = Math.min(100, v.health + 8);
        if (d.k >= P.length) {
          S.f.place = place;
          S.f.spare = d.left;
          if (s.rivals && place > (s.place || 1)) return S.fail(`Kau dapat tempat ${place}`);
          return S.next();
        }
      }
      if (S.car && v !== S.car) return S.aim(S.car.pos, 3), 'Naik balik ' + S.car.name;
      S.aim(P[d.k], 9);
      if (s.time) {
        d.left -= dt;
        if (d.left <= 0) return S.fail('Masa habis');
      }
      return `${s.text} · titik ${d.k + 1} / ${P.length}${s.rivals ? ` · tempat ${place} / ${d.R.length + 1}` : ''}${s.time ? S.clockText(d.left) : ''}`;
    },
    leave(S) {
      if (S.max0) S.G.traffic.max = S.max0;
      S.max0 = 0;
    },
  },

  // ----- on foot -----
  sneak: {
    enter(S, s) {
      S.crates(s.cover, s, s.high);
      S.watch(s.sneak, s);
      S.d.n = 0;
      S.aim(s.goals[0], 1.6);
    },
    run(S, s, G, dt) {
      const g = s.goals[S.d.n],
        p = G.player;
      S.aim(g, g.r || 1.6);
      if (!p.car && near(p.pos, g, (g.r || 1.6) + 0.5) && S.work(g, dt)) {
        S.d.w = 0;
        S.d.say = '';
        G.audio.blip(880);
        if (g.say) S.tell(...g.say);
        if (++S.d.n >= s.goals.length) return S.next();
      }
      return S.d.say || (S.f.alert ? 'Diorang dah nampak! ' : '') + g.text;
    },
  },
  photo: {
    enter(S, s) {
      S.d.n = 0;
    },
    run(S, s, G, dt) {
      const L = s.photo,
        q = L[S.d.n],
        p = G.player,
        at = q.x !== undefined ? new V3(q.x, q.y ?? CURB + 1.3, q.z) : head(S.cast[q.who], 1.35),
        d = at.distanceTo(head(p, 1.5)),
        [lo, hi] = q.range || [9, 38];
      S.aim({ x: at.x, z: at.z }, q.r || 2);
      G.missions.mark.visible = d > hi;
      if (p.car) return near(p.pos, at, hi) ? 'Keluar kereta, lepas tu tahan klik kanan' : s.text;
      if (S.d.shy !== undefined || q.who) {
        // get too close and they walk off
        S.d.shy = clamp((S.d.shy || 0) + (d < lo ? 0.7 : -0.3) * dt, 0, 1);
        G.hud.bar(S.d.shy > 0.02 ? 'Curiga' : null, S.d.shy, '#ffd34d');
        if (S.d.shy >= 1) return S.fail('Diorang nampak kau');
      }
      const cam = G.cam,
        to = at.clone().sub(cam.position),
        ok = S.lens && d >= lo && d <= hi && to.normalize().dot(cam.getWorldDirection(new V3())) > (q.wide || 0.993) && (q.y > 3 || !wall(G, cam.position.clone(), at, 1.5));
      G.hud.view(S.lens, ok);
      if (S.shutter) {
        S.shutter = false;
        G.audio.shutter();
        G.hud.snap();
        if (ok) {
          if (q.say) S.tell(...q.say);
          if (++S.d.n >= L.length) return S.next();
        } else G.hud.msg(d > hi ? 'Jauh sangat' : 'Tak jelas. Letak dalam bingkai', 1.6, 'warn');
      }
      return d > hi ? s.text : (S.lens ? 'Klik kiri untuk ambil gambar' : 'Tahan klik kanan untuk buka kamera') + (L.length > 1 ? ` (${S.d.n + 1} / ${L.length})` : '');
    },
    leave: (S) => S.G.hud.view(false),
  },
  foot: {
    enter(S, s, G) {
      const P = s.foot.map(([x, z]) => city.pavement(x, z)),
        h = S.foe(P[0].x, P[0].z, { hp: 999, skin: s.skin || 'Male_Adult_05', name: s.name });
      h.brain = runner(G, P.slice(1), s.speed || 4.9);
      S.d.h = h;
    },
    run(S, s, G) {
      const h = S.d.h,
        p = G.player,
        d = Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z);
      S.aim(h.pos, 1);
      G.hud.bar('Jarak', 1 - d / 70, d < 12 ? '#63b96b' : '#ffd34d');
      if (h.down || (d < 1.75 && !p.car && !p.down)) {
        if (!h.down) h.knock({ x: Math.sin(p.yaw) * 3, y: 1.2, z: Math.cos(p.yaw) * 3 }, 0.6);
        h.hp = 0;
        S.f.caught = S.t;
        G.audio.thud(0.8);
        return S.next();
      }
      if (d > 70) return S.fail((s.name || 'Dia') + ' dah hilang');
      if (h.k >= s.foot.length - 1) return S.fail((s.name || 'Dia') + ' dah terlepas');
      return s.text;
    },
  },

  // ----- inside shops -----
  enter: {
    enter(S, s, G) {
      const q = G.shop.places.find((q) => q.id === s.enter);
      S.d.q = q;
      S.room = s.enter;
      S.aim(q, 1.4);
    },
    run(S, s, G) {
      const p = G.player,
        q = S.d.q;
      if (G.places.in) {
        if (s.empty) S.empty(G.places.in);
        return S.next();
      }
      S.aim(q, 1.4);
      if (p.car) return near(p.pos, q, 18) ? 'Keluar kereta' : s.text;
      if (!near(p.pos, q, 1.9)) return s.text;
      S.d.hint = `<k>E</k> ${s.act || 'Masuk'}`;
      if (G.I.hit('KeyE') && !G.places.busy) G.places.enter(q);
      return s.text;
    },
  },
  // keep the gun on whoever is behind the counter
  holdup: {
    enter: (S) => (S.d.k = 0),
    run(S, s, G, dt) {
      const r = G.places.in,
        h = r?.staff;
      if (!h) return S.fail('Kau keluar awal sangat');
      const on = h.down || G.rob.aimed(h);
      h.scared = on || S.d.k > 0;
      if (on && !S.d.k) G.life.say(h, 'rob');
      S.d.k = clamp(S.d.k + dt * (on ? 1 / s.holdup : -0.06), 0, 1);
      G.hud.bar('Tauke buka peti', S.d.k, '#ffd34d');
      if (S.d.k >= 1) return S.next();
      return on ? 'Terus acu. Jangan tembak' : s.text;
    },
    leave: (S) => S.G.places.in?.staff && (S.G.places.in.staff.scared = true),
  },
  // turn the dial: press when the needle crosses the gold part
  crack: {
    enter: (S) => Object.assign(S.d, { n: 0, a: 0, c: 0.3 + Math.random() * 0.4, miss: 0 }),
    run(S, s, G, dt) {
      const r = G.places.in,
        d = S.d,
        at = r ? r.use : G.player.pos;
      if (r && !near(G.player.pos, at, 1.9)) return S.aim(at, 0.6), G.hud.dial(null), 'Pergi ke peti besi';
      S.aim(null);
      d.a = (d.a + dt * (0.42 + d.n * 0.1)) % 2;
      const x = d.a > 1 ? 2 - d.a : d.a,
        w = 0.085 - d.n * 0.012;
      G.hud.dial({ x, c: d.c, w, n: d.n, of: s.crack });
      S.d.hint = '<k>E</k> Kunci nombor';
      if (G.I.hit('KeyE')) {
        if (Math.abs(x - d.c) < w) {
          G.audio.click();
          d.c = 0.15 + Math.random() * 0.7;
          if (++d.n >= s.crack) return S.next();
        } else {
          G.audio.thud(0.4);
          S.f.noise = (S.f.noise || 0) + 1;
          G.hud.msg(S.f.noise > 2 ? 'Penggera dah berbunyi!' : 'Salah. Jangan bising', 1.4, 'warn');
        }
      }
      return `Buka peti besi · nombor ${d.n + 1} / ${s.crack}`;
    },
    leave: (S) => S.G.hud.dial(null),
  },
  // sweep the display cases against the clock
  sweep: {
    enter(S, s, G) {
      const r = G.places.in;
      if (!r) return S.fail('Kau keluar awal sangat');
      const m = (r.use.z + r.door.z) / 2;
      S.d.left = [
        [r.use.x, r.use.z],
        [r.x - 2.5, m],
        [r.x + 2.5, m],
      ].map(([x, z]) => ({ x, z, m: S.marker({ x, z, y: 300 }, 0.5) }));
      S.d.c = s.sweep * S.ease;
      S.d.got = 0;
    },
    run(S, s, G, dt) {
      const r = G.places.in,
        d = S.d,
        p = G.player.pos;
      if (!r) return S.fail('Kau keluar awal sangat');
      d.c -= dt;
      const L = d.left,
        out = near(p, r.door, 1.2),
        q = L.find((q) => near(p, q, 1.5));
      if (q && S.work({ work: 2, auto: 1 }, dt)) {
        q.m.visible = false;
        L.splice(L.indexOf(q), 1);
        d.got++;
        d.w = 0;
        d.say = '';
        G.audio.cash();
      } else if (!q) ((d.w = 0), (d.say = ''));
      if (d.c <= 0 && !S.f.late) {
        S.f.late = 1;
        G.hud.msg('Penggera! Keluar sekarang', 2, 'warn');
        G.audio.alarm();
      }
      if (d.got && out) {
        S.d.hint = '<k>E</k> Keluar';
        if (G.I.hit('KeyE')) {
          S.f.bags = d.got;
          G.places.leave();
          return S.next();
        }
      }
      S.aim(L.length ? L[0] : r.door, 0.6);
      return `${d.say || (L.length ? 'Sapu rak emas' : 'Keluar cepat')} · beg ${d.got} / 3${S.clockText(Math.max(0, d.c))}`;
    },
  },
};
export { near, friend, cone, guard, fist };
