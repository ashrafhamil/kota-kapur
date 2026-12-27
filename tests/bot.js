// A player for the tests, running inside the page. It uses the same inputs a person has: keys, mouse buttons and where the camera looks.
// Anything it cannot do that way (teleports, borrowed cars) is written to BOT.cheats, so the test can say what was not really played.
(() => {
  const g = G,
    I = g.I,
    p = g.player,
    real = g.frame.bind(g),
    C = window.CITY,
    hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
    clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  g.frame = () => {};
  g.composer.render = () => {};
  g.world.cull = () => {};
  // nobody is watching: draw the map now and then
  const hud = g.hud.frame.bind(g.hud);
  let hn = 0;
  g.hud.frame = (dt) => ++hn % 6 === 0 && hud(dt * 6);
  g.sky.update = ((f) => (dt, a, c) => hn % 6 === 0 && f(dt * 6, a, c))(g.sky.update.bind(g.sky));
  const B = (window.BOT = { cheats: [], pick: {}, t: 0, log: [], goal: null, stops: 0 });
  B.cheat = (t) => B.cheats.push(t);
  const press = (k) => (I.h[k] = 1),
    hold = (k, on = 1) => (I.d[k] = on ? 1 : 0);
  // ----- driving: follow the road to a place, slow down for bends, go round what is in the way -----
  // want: speed limit. close: how near to stop (or -1 to run straight into it)
  B.drive = (to, want = 24, close = 3) => {
    const v = p.car,
      f = v.fwd,
      D = hyp(v.pos, to);
    if (!B.path || (B.pt -= 1 / 30) <= 0 || hyp(B.pathTo, to) > 14) {
      B.path = C.route(v.pos, to) || [];
      B.pathTo = { x: to.x, z: to.z };
      B.pt = 1.6;
    }
    // where to steer: a point a little way along the route
    const look = 7 + Math.abs(v.speed) * 0.55;
    let q = { x: to.x, z: to.z },
      left = 0,
      k = 0,
      best = 1e9;
    const P = B.path;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i],
        [bx, bz] = P[i + 1],
        L = Math.hypot(bx - ax, bz - az) || 1,
        t = clamp(((v.pos.x - ax) * (bx - ax) + (v.pos.z - az) * (bz - az)) / (L * L), 0, 1),
        d = Math.hypot(ax + (bx - ax) * t - v.pos.x, az + (bz - az) * t - v.pos.z);
      if (d < best) ((best = d), (k = i), (left = L * t));
    }
    const along = (m) => {
      let i = k,
        s = left + m;
      while (i < P.length - 1) {
        const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
        if (s <= L) {
          const u = s / (L || 1),
            fx = (P[i + 1][0] - P[i][0]) / (L || 1),
            fz = (P[i + 1][1] - P[i][1]) / (L || 1);
          return { x: P[i][0] + (P[i + 1][0] - P[i][0]) * u + fz * 1.7, z: P[i][1] + (P[i + 1][1] - P[i][1]) * u - fx * 1.7, fx, fz };
        }
        s -= L;
        i++;
      }
      return null;
    };
    const a = along(look),
      far = along(look + 6 + Math.abs(v.speed) * 1.3);
    if (a && D > 9) q = a;
    if (a && far && D > 14) want = Math.min(want, 5.5 + 26 * Math.max(0, a.fx * far.fx + a.fz * far.fz) ** 4 + (f.x * a.fx + f.z * a.fz > 0.95 ? 2 : 0));
    if (close >= 0) want = Math.min(want, Math.max(0, Math.sqrt(Math.max(0, D - close) * 7)));
    // cars in the way
    let side = 0;
    if (close >= 0 || D > 25)
      for (const o of g.traffic.list) {
        if (o === v) continue;
        const dx = o.pos.x - v.pos.x,
          dz = o.pos.z - v.pos.z,
          al = dx * f.x + dz * f.z,
          la = dx * f.z - dz * f.x;
        if (al < 1 || al > 9 + v.speed * 1.4 || Math.abs(la) > 2.1) continue;
        side = la > 0 ? -1 : 1;
        if (al < 5 + v.speed * 0.9) want = Math.min(want, Math.max(5, o.vel.x * f.x + o.vel.z * f.z + (al - 5) * 0.8));
      }
    if (side) ((q = { x: q.x + f.z * side * 3, z: q.z - f.x * side * 3 }), (B.side = side));
    const dx = q.x - v.pos.x,
      dz = q.z - v.pos.z,
      ang = Math.atan2(dx * f.z - dz * f.x, dx * f.x + dz * f.z);
    if (Math.abs(ang) > 1.2) want = Math.min(want, 5);
    // stuck: back up, turning
    if (want > 2 && Math.abs(v.speed) < 0.8) B.stuck = (B.stuck || 0) + 1 / 30;
    else B.stuck = Math.max(0, (B.stuck || 0) - 1 / 15);
    if (B.stuck > 1.3) ((B.rev = 1.5), (B.stuck = 0), B.stops++);
    if (B.rev > 0) {
      B.rev -= 1 / 30;
      v.ctl.t = -1;
      v.ctl.s = -Math.sign(ang || 1) * 0.9;
      v.ctl.h = false;
      return D;
    }
    const e = want - v.speed;
    v.ctl.t = want < 0.4 && Math.abs(v.speed) < 1 ? 0 : clamp(e * (e > 0 ? 0.5 : 0.35), -1, 1);
    v.ctl.s = clamp(ang * 2.1, -1, 1);
    v.ctl.h = want < 0.4 && Math.abs(v.speed) < 1.2;
    return D;
  };
  // the game reads the keys into ctl; the bot steers like a pad, so it takes over right after that
  const controls = g.controls.bind(g);
  g.controls = (dt) => {
    controls(dt);
    if (B.at && p.car) B.drive(...B.at);
  };
  // ----- on foot -----
  B.walk = (to, o = {}) => {
    const D = hyp(p.pos, to);
    if (D < (o.close ?? 0.6)) return (hold('KeyW', 0), hold('ShiftLeft', 0), D);
    let q = to;
    if (D > 30 && !g.places.in) {
      if (!B.foot || (B.ft -= 1 / 30) <= 0) ((B.foot = C.route(p.pos, to) || []), (B.ft = 2));
      const n = B.foot.find(([x, z], i) => i && Math.hypot(x - p.pos.x, z - p.pos.z) > 6);
      if (n) q = { x: n[0], z: n[1] };
    }
    B.mvd = (B.mvd || 0) + 1 / 30;
    if (B.mvd > 0.8) {
      if (B.mp && hyp(B.mp, p.pos) < 0.7) ((B.dodge = 0.9), (B.ds = -(B.ds || 1)));
      B.mp = p.pos.clone();
      B.mvd = 0;
    }
    B.dodge = Math.max(0, (B.dodge || 0) - 1 / 30);
    g.camYaw = Math.atan2(q.x - p.pos.x, q.z - p.pos.z) + (B.dodge ? B.ds * 1.25 : 0);
    hold('KeyW');
    hold('ShiftLeft', o.run !== false && D > 3);
    if (B.dodge > 0.6 && B.dodge < 0.65) press('Space');
    return D;
  };
  // turn the camera until the middle of the screen is on a point
  B.look = (x, y, z) => {
    const c = g.cam.position,
      d = Math.hypot(x - c.x, z - c.z);
    const dy = wrap(Math.atan2(x - c.x, z - c.z) - g.camYaw),
      dp = -Math.atan2(y - c.y, d) - g.camPitch;
    g.camYaw += dy * 0.55;
    g.camPitch = clamp(g.camPitch + dp * 0.55, -0.75, 1.15);
    return Math.hypot(dy, dp) * d;
  };
  const open = (h) => !g.phys.castRay(new g.R.Ray(g.cam.position, { x: h.pos.x - g.cam.position.x, y: h.pos.y + 0.95 - g.cam.position.y, z: h.pos.z - g.cam.position.z }), 0.96, true, undefined, undefined, p.col, undefined, (c) => !c.parent());
  // shoot whoever is in sight, otherwise walk towards the nearest
  B.fight = (L, fists) => {
    let b = null,
      m = 1e9;
    for (const h of L) {
      if (h.down || h.hp <= 0 || h.dead || h.gone) continue;
      const d = hyp(h.pos, p.pos) + (fists || open(h) ? 0 : 60);
      if (d < m) ((m = d), (b = h));
    }
    if (!b) return false;
    if (fists) {
      I.mb[2] = 0;
      if (B.walk(b.pos, { close: 1.15, run: false }) < 1.35) {
        hold('KeyW', 1);
        if (p.punchT <= 0) I.mh[0] = 1;
      }
      return true;
    }
    if (m < 38) {
      hold('KeyW', 0);
      hold('ShiftLeft', 0);
      p.crouch = true;
      I.mb[2] = 1;
      const off = B.look(b.pos.x, b.pos.y + 0.95, b.pos.z);
      // about as quick as a decent player
      B.trig = (B.trig || 0) - 1 / 30;
      if (off < 0.22 && p.aim > 0.8 && B.trig <= 0) ((I.mh[0] = 1), (B.trig = 0.3 + Math.random() * 0.15));
    } else {
      I.mb[2] = 0;
      B.walk(b.pos);
    }
    return true;
  };
  // one line about what is going on, for the log when something goes wrong
  B.diary = [];
  B.state = () => {
    const S = g.story,
      a = B.at?.[0] || g.missions.cur?.t;
    return `${Math.round(B.t)}s ${S.scene ? 'scene' : S.s ? S.kind : ''} [${document.querySelector('#obj').textContent}] at ${p.pos.x | 0},${p.pos.z | 0}${p.car ? ` ${p.car.type} ${p.car.speed.toFixed(0)}m/s ${p.car.health | 0}%` : ' foot'} hp${p.hp | 0} w${g.wanted.toFixed(1)}${a ? ` to ${a.x | 0},${a.z | 0}` : ''}${S.foes.length ? ' foes ' + S.foes.filter((h) => h.hp > 0).map((h) => Math.round(hyp(h.pos, p.pos))) : ''}${g.over ? ' OVER' : ''}`;
  };
  B.stop = () => {
    I.d = {};
    I.mb = {};
    B.at = null;
    p.crouch = false;
  };
  // get out, or get into the nearest empty car
  B.out = () => {
    if (Math.abs(p.car.speed) < 2) press('KeyF');
    else B.at = [p.car.pos, 0, 0];
    return true;
  };
  B.car = (v) => {
    if (v) {
      if (p.car === v) return true;
      if (p.car) return B.out(), false;
      if (B.walk(v.pos, { close: 2.4 }) < 2.9 || g.nearestCar() === v) {
        if (g.nearestCar() === v) press('KeyF');
      }
      return false;
    }
    if (p.car && p.car.health > 12) return true;
    if (p.car) return B.out(), false;
    const L = g.traffic.list.filter((q) => !q.driver && q.health > 60 && !q.spec.bike && !q.foe && hyp(q.pos, p.pos) < 70).sort((a, b) => hyp(a.pos, p.pos) - hyp(b.pos, p.pos));
    if (L[0] && (B.carT = (B.carT || 0) + 1 / 30) < 25) return B.car(L[0]) && false;
    // nobody parked here: a person would flag one down
    const k = C.kerb(p.pos.x, p.pos.z);
    g.traffic.clear(k.x, k.z);
    const q = new g.traffic.list[0].constructor(g, 'sedan', k.x, 0.05, k.z, k.yaw);
    q.touched = true;
    g.traffic.list.push(q);
    B.cheat('borrowed a car');
    B.carT = 0;
    return false;
  };
  const LAP = [[-250, -300], [-90, -440], [160, -330], [430, -200], [610, 20], [420, 260], [180, 220], [-60, 330], [-240, 130]];
  B.flee = (v = 27) => {
    B.lk ??= LAP.reduce((b, q, i) => (Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z) < Math.hypot(LAP[b][0] - p.pos.x, LAP[b][1] - p.pos.z) ? i : b), 0);
    const q = LAP[B.lk % 9];
    if (Math.hypot(q[0] - p.pos.x, q[1] - p.pos.z) < 40) B.lk++;
    B.at = [{ x: q[0], z: q[1] }, v, 0];
  };
  // ----- one idea of what to do for every kind of step -----
  const DO = {
    drive(S, s) {
      if (!B.car(S.car && !S.car.dead ? S.car : null)) return;
      if (g.wanted > 0 && !s.hot) return B.flee();
      B.at = [s.drive, s.careful ? 9 : 24, 2.5];
    },
    take: (S) => B.car(S.car),
    meet(S, s) {
      if (B.car()) B.at = [s, 24, 4];
    },
    go(S, s) {
      if (p.car) return hyp(p.car.pos, s.go) > 30 ? (B.at = [s.go, 22, 6]) : B.out();
      if (hyp(p.pos, s.go) > 60 && !s.fire) return B.car() && 0;
      if (B.walk(s.go, { close: 1 }) < (s.r || 3) && !S.d.w) press('KeyE');
    },
    collect(S, s) {
      const q = S.aimed;
      if (!q) return;
      if (s.car) {
        if (!B.car()) return;
        if (g.wanted > 0) g.wanted > 1 && B.flee();
        B.at = [q, 24, 2];
        if (hyp(q, p.pos) < 5 && Math.abs(p.car.speed) < 3 && !S.d.w) press('KeyE');
      } else if (B.walk(q) < 1.8 && !S.d.w) press('KeyE');
    },
    lose: () => B.car() && B.flee(30),
    breakout(S, s) {
      if (B.car(S.car && S.car.health > 0 ? S.car : null)) B.at = [s.to, 28, 4];
    },
    fight(S, s) {
      if (p.car) return hyp(p.car.pos, s) > 24 ? (B.at = [s, 20, 8]) : B.out();
      if (hyp(p.pos, s) > 45) return B.walk(s);
      B.fight(S.foes, s.fists);
    },
    waves(S, s) {
      if (p.car) return B.out();
      if (!B.fight(S.foes)) B.walk({ x: s.x, z: s.z }, { close: 2 });
    },
    wreck(S, s) {
      if (!B.car(S.car && S.car.health > 0 ? S.car : null)) return;
      const v = !s.guns && S.rides.filter((q) => S.up(q)).sort((a, b) => hyp(a.pos, p.pos) - hyp(b.pos, p.pos))[0];
      if (v && hyp(v.pos, p.pos) < 70) B.at = [{ x: v.pos.x + v.vel.x * 0.3, z: v.pos.z + v.vel.z * 0.3 }, 30, -1];
      else B.flee(19);
    },
    chase(S) {
      if (!B.car(S.car && !S.car.dead ? S.car : null)) return;
      const q = S.prey;
      if (!q.driver) return (B.at = [q.pos, 26, 7]);
      B.at = [{ x: q.pos.x + q.vel.x * 0.3, z: q.pos.z + q.vel.z * 0.3 }, 38, -1];
    },
    tail(S) {
      if (!B.car()) return;
      const D = hyp(S.prey.pos, p.pos);
      B.at = [S.prey.pos, D > 60 ? 17 : D > 42 ? 10 : D > 34 ? 6 : 0, 36];
    },
    escort(S) {
      if (!B.car()) return;
      const D = hyp(S.buddy.pos, p.pos);
      B.at = [S.buddy.pos, D > 40 ? 22 : D > 20 ? 14 : 4, 12];
    },
    race(S, s) {
      if (!B.car(S.car && !S.car.dead ? S.car : null)) return;
      const q = S.d.pts[Math.min(S.d.k, S.d.pts.length - 1)];
      B.at = [q, s.storm ? 21 : 30, S.d.k >= S.d.pts.length - 1 ? 0 : -1];
    },
    sneak(S, s) {
      const q = s.goals[S.d.n];
      if (p.car) return hyp(p.car.pos, s) > 70 ? (B.at = [s, 20, 50]) : B.out();
      if (S.f.alert) if (B.fight(S.foes)) return;
      I.mb[2] = 0;
      p.crouch = !S.f.alert;
      // the way a careful player does it: wait while someone is getting suspicious, drop anyone whose back is turned
      const h = S.foes.find((h) => h.guard && !h.down && hyp(h.pos, p.pos) < 1.7);
      if (h) press('KeyE');
      if (!S.f.alert && S.foes.some((h) => h.guard && !h.down && h.sus > 0.25)) return hold('KeyW', 0);
      const D = B.walk(q, { run: !!S.f.alert, close: 0.8 });
      if (D < (q.r || 1.6) && !S.d.w) press('KeyE');
    },
    photo(S, s) {
      if (!S.aimed) return;
      const q = s.photo[S.d.n],
        at = q.who ? { x: S.cast[q.who].pos.x, z: S.cast[q.who].pos.z, y: S.cast[q.who].pos.y + 1.35 } : q,
        [lo, hi] = q.range || [9, 38],
        D = hyp(at, p.pos);
      if (D > hi + 45) return B.car() && (B.at = [at, 24, hi]);
      if (p.car) return B.out();
      if (D > hi - (hi - lo) * 0.35) return (I.mb[2] = 0), B.walk(at, { close: lo + 1 });
      if (D < lo + 1) return (I.mb[2] = 0), B.walk({ x: p.pos.x * 2 - at.x, z: p.pos.z * 2 - at.z });
      hold('KeyW', 0);
      I.mb[2] = 1;
      if (B.look(at.x, at.y, at.z) < D * 0.02 && S.lens) {
        B.sn = (B.sn || 0) + 1 / 30;
        if (B.sn > 0.7) ((I.mh[0] = 1), (B.sn = 0), (B.tries = (B.tries || 0) + 1));
        // something in the way: try from another place
        if (B.tries > 2) ((B.tries = 0), (B.shift = 2.5));
      }
      if ((B.shift = (B.shift || 0) - 1 / 30) > 0) ((I.mb[2] = 0), B.walk({ x: p.pos.x - (at.z - p.pos.z), z: p.pos.z + (at.x - p.pos.x) }));
    },
    foot(S) {
      if (p.car) return B.out();
      // go where they went, corner by corner
      const h = S.d.h,
        T = (B.trail ||= []);
      if (B.th !== h) ((B.th = h), (T.length = 0));
      if (!T.length || hyp(T[T.length - 1], h.pos) > 2.5) T.push({ x: h.pos.x, z: h.pos.z });
      while (T.length > 1 && hyp(T[0], p.pos) < 1.8) T.shift();
      const see = !g.phys.castRay(new g.R.Ray({ x: p.pos.x, y: p.pos.y + 0.6, z: p.pos.z }, { x: h.pos.x - p.pos.x, y: 0, z: h.pos.z - p.pos.z }), 1, true, undefined, undefined, p.col);
      B.walk(see ? h.pos : T[0], { close: 0.3 });
      hold('ShiftLeft');
    },
    enter(S) {
      if (p.car) return hyp(p.car.pos, S.d.q) > 22 ? (B.at = [S.d.q, 20, 6]) : B.out();
      if (B.walk(S.d.q, { close: 0.9 }) < 1.8 && !g.places.busy) press('KeyE');
    },
    holdup() {
      const h = g.places.in?.staff;
      if (!h) return;
      I.mb[2] = 1;
      if (hyp(h.pos, p.pos) > 5) return B.walk(h.pos, { close: 4.5, run: false });
      hold('KeyW', 0);
      B.look(h.pos.x, h.pos.y + 1.2, h.pos.z);
    },
    crack(S) {
      const r = g.places.in,
        d = S.d;
      I.mb[2] = 0;
      if (hyp(r.use, p.pos) > 1.5) return B.walk(r.use, { close: 1, run: false });
      hold('KeyW', 0);
      const n = (d.a + 0.045) % 2,
        x = n > 1 ? 2 - n : n;
      if (Math.abs(x - d.c) < 0.03) press('KeyE');
    },
    sweep(S) {
      I.mb[2] = 0;
      const q = S.d.left.find((q) => hyp(q, p.pos) < 1.5) || S.d.left[0] || g.places.in?.door;
      if (!q) return;
      if (S.d.left.length) B.walk(q, { close: 0.7, run: false });
      else if (B.walk(q, { close: 0.6, run: false }) < 1.1) press('KeyE');
    },
  };
  const old = {
    deliver: (c) => B.car() && (B.at = [c.t, 24, 2]),
    race: (c) => B.car() && (B.at = [c.t, 30, -1]),
    taxi: (c) => B.car(c.cab) && (B.at = [c.at, 22, 2]),
    boost(c) {
      const v = g.traffic.list.find((v) => v.hero && v.health > 35);
      if (p.car?.hero) return g.wanted > 9 ? B.flee() : (B.at = [c.gar, 24, 3]);
      if (!v) return;
      if (hyp(v.pos, p.pos) > 60) return B.car() && (B.at = [v.pos, 28, 5]);
      if (v.driver === 'npc' && v.ai && hyp(v.pos, p.pos) < 25) v.ai.cruise = Math.min(v.ai.cruise, 4); // stands in for a red light
      B.car(v);
    },
    heat(c) {
      if (c.hot) return B.car() && B.flee(30);
      if (!B.car()) return;
      // ram whoever is nearest until the police care
      const v = g.traffic.list.filter((v) => v.driver === 'npc').sort((a, b) => hyp(a.pos, p.pos) - hyp(b.pos, p.pos))[0];
      if (v) B.at = [v.pos, 26, -1];
      else B.flee();
    },
  };
  B.think = () => {
    const S = g.story,
      M = g.missions;
    if (B.off) return;
    B.at = null;
    if (g.over) return B.stop();
    if (S.scene) {
      if (S.scene.ask) {
        if (S.scene.age > 0.5) press(B.pick[S.scene.s.set] ? 'KeyF' : 'KeyE');
      } else if (S.scene.age > 0.6) press('KeyE');
      return;
    }
    if (!M.cur) return;
    if (B.kind !== S.s && M.cur.run) ((B.kind = S.s), B.stop(), (B.lk = undefined), (B.path = B.foot = null), B.log.push(S.kind));
    if (M.cur.run) DO[S.kind](S, S.s);
    else old[M.cur.id]?.(M.cur);
  };
  // play for so many game seconds; stops early when `end` is true
  B.play = async (sec, end) => {
    const t0 = B.t;
    while (B.t - t0 < sec) {
      for (let i = 0; i < 15; i++) {
        g.paused = false;
        if (g.places.busy) break;
        B.think();
        B.t += 1 / 30;
        real(1 / 30);
        if (window.ERR) return 'ERR ' + window.ERR;
        if ((B.tr = (B.tr || 0) - 1 / 30) <= 0) ((B.tr = 20), B.diary.push(B.state()));
        if (end?.()) return true;
      }
      await new Promise((f) => setTimeout(f, g.places.busy ? 40 : 0));
    }
    return false;
  };
  // is the street the way the mission found it?
  B.left = () => {
    const S = g.story,
      o = [];
    if (g.people.peds.some((h) => h.foe && !h.gone && !g.town.ev?.who.includes(h))) o.push('people');
    if (Object.keys(S.cast).length || S.pax.length) o.push('cast');
    if (S.props.length || S.cols.length || S.rides.length) o.push('things');
    const k = g.traffic.list.filter((v) => (v.keep && !v.slot && v !== g.gift && v !== g.town.ev?.car) || v.foe);
    if (k.length) o.push('cars ' + k.map((v) => v.name));
    if (document.querySelector('#cine').className) o.push('scene');
    for (const id of ['mbar', 'sub', 'opts', 'dial', 'view']) if (document.getElementById(id).className.includes('on')) o.push('#' + id);
    if (S.sky0 !== undefined || g.audio.mood || S.lock || S.lens) o.push('mood');
    return o.join(', ');
  };
  // start fresh at home with no police
  B.fresh = () => {
    B.stop();
    if (g.missions.cur) g.missions.end(false);
    g.story.stuck = null;
    g.story.reset();
    g.places.leave(true);
    g.over = 0;
    p.hp = 100;
    g.money = Math.max(g.money, 5000);
    g.missions.cool = 0;
    g.town.quit();
    g.sky.rainTarget = 0;
  };
  // run one mission to the end, trying again from the checkpoint like a person would
  B.mission = async (start, won, max = 420, tries = 6) => {
    B.cheats.length = B.log.length = B.diary.length = B.stops = 0;
    B.tr = 0;
    B.kind = null;
    const fails = [],
      t0 = B.t,
      end = g.missions.end.bind(g.missions);
    let left = '';
    g.missions.end = (win, why) => {
      if (!win) fails.push(`${g.story.s ? g.story.kind + ':' : ''}${why}`);
      end(win, why);
      left ||= B.left();
    };
    start();
    let r = '';
    for (let n = 0; n < tries; n++) {
      r = await B.play(max, () => !g.missions.cur && !g.over);
      if (typeof r === 'string' || won()) break;
      if (r === false) {
        fails.push('TOO SLOW in ' + (g.story.kind || g.missions.cur?.id));
        g.missions.end(false, 'bot ran out of time');
      }
      if (n === tries - 1) break;
      B.stop();
      B.kind = null;
      if (g.story.stuck) press('KeyE');
      else start();
      B.carT = 0;
    }
    g.missions.end = end;
    B.stop();
    return { win: won(), t: Math.round(B.t - t0), fails, left, steps: [...B.log].join(' '), cheats: [...new Set(B.cheats)], stops: B.stops, err: typeof r === 'string' ? r : undefined, diary: won() && fails.length < 2 ? [] : B.diary.slice(-60) };
  };
})();
