// Plays the game with real key presses: steal, drive, punch, shoot, get chased, get arrested, rob a shop, finish jobs.
import { launch, T, until } from './browser.mjs';
const b = await launch({ defaultViewport: { width: 960, height: 540 } }), p = await b.newPage(), errs = [];
p.on('pageerror', (e) => errs.push((e.stack || e.message).slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text().slice(0, 300)));
await p.goto((process.env.URL || 'http://localhost:5180/') + '?auto=1&q=low&h=11');
await p.waitForFunction('window.READY||window.ERR', { timeout: T(60000) });
let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); };
const ev = (f, ...a) => p.evaluate(f, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = async (k, ms = 60) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); };
const only = process.argv[2], run = async (n, f) => { if (!only || n.includes(only)) await f().catch((e) => ok(n, false, e.message)); };
ok('starts', await ev(() => !window.ERR), await ev(() => window.ERR || ''));
const reset = () => ev(() => { const g = G; if (g.player.car) g.exit(); g.wanted = 0; g.spot = null; g.over = 0; g.player.hp = 100; for (const h of g.people.peds) if (h.cop) h.gone = true; for (const v of g.traffic.list) if (v.siren) { v.siren = false; v.ai = null; v.driver = null; v.touched = true; } g.player.teleport(g.home.x, 0.2, g.home.z, g.home.yaw); g.player.cur = g.player.prev = null; });

await run('steal', async () => {
  const s = await ev(() => { const g = G, v = g.traffic.list.find((v) => v.driver === 'npc' && !v.siren && Math.abs(v.pos.y) < 2); if (!v) return 0; const f = v.fwd; v.ai.cruise = 0; g.player.teleport(v.pos.x - f.z * 1.7, 0.2, v.pos.z + f.x * 1.7, 0); g.player.cur = g.player.prev = null; window.V = v; return v.name; });
  await wait(400); await key('KeyF');
  ok('steal: in the car', await until(() => ev(() => G.player.car === V), 4000), s);
  ok('steal: driver thrown out', await ev(() => G.people.peds.some((h) => h.down || h.fear || h.act)));
  const d0 = await ev(() => V.pos.toArray()); await key('KeyW', 3000);
  ok('drive: moves', await ev((q) => Math.hypot(V.pos.x - q[0], V.pos.z - q[2]) > 12, d0), await ev(() => (V.speed * 3.6).toFixed(0) + ' km/h'));
  ok('steal: police know', await ev(() => G.wanted > 0)); await key('Space', 900); await wait(600); await key('KeyF'); await wait(500);
  ok('leave car', await ev(() => !G.player.car));
});
await run('punch', async () => {
  await reset(); await wait(500);
  const r = await ev(() => { const g = G, h = g.people.peds.find((h) => !h.down && !h.cop); if (!h) return 0; const p = g.player; h.idleT = 9; p.teleport(h.pos.x, 0.2, h.pos.z - 1, 0); p.cur = p.prev = null; p.yaw = 0; p.want = 0; window.H = h; return 1; });
  await wait(250); await ev(() => { const h = H, p = G.player; h.pos.set(p.pos.x, p.pos.y, p.pos.z + 1); p.yaw = 0; G.punch(); }); await wait(500);
  ok('punch: knocked down', r && (await ev(() => H.down && H.hp < 40)), await ev(() => ({ hp: H.hp, wanted: G.wanted })));
});
await run('cop', async () => {
  await reset(); await ev(() => { const p = G.player; window.H = G.combat.officer(p.pos.x, p.pos.z + 1.1, p.pos.y); p.yaw = p.want = 0; G.punch(); }); await wait(500);
  ok('cop: can be punched', await ev(() => H.down && G.wanted >= 1), await ev(() => G.wanted));
  await wait(6000); ok('cop: gets up again', await ev(() => !H.down || H.gone));
});
await run('shoot', async () => {
  await reset(); await wait(500);
  await ev(() => { const g = G, p = g.player, h = g.people.peds.find((h) => !h.down && !h.cop); window.H = h; });
  const r = await ev(() => { const h = H, g = G; for (let i = 0; i < 16 && !h.down; i++) { const o = h.pos.clone(); o.x += 3 * Math.sin(i * 1.57); o.z += 3 * Math.cos(i * 1.57); o.y += 1; const d = h.pos.clone().sub(o); d.y = 0; d.normalize(); o.addScaledVector(d, 1.2); g.combat.bullet(o, d, g.combat.cur); } return { hp: h.hp, down: h.down, w: g.wanted }; });
  ok('shoot: hurts people', r.hp < 40 && r.w > 0, r);
});
await run('chase', async () => {
  await reset(); await ev(() => G.crime(2));
  ok('chase: police cars come', await until(() => ev(() => G.traffic.list.some((v) => v.siren)), 15000));
  const near = await until(() => ev(() => G.traffic.list.some((v) => v.siren && v.pos.distanceTo(G.player.pos) < 30)), 45000);
  ok('chase: they reach you', near, await ev(() => G.traffic.list.filter((v) => v.siren).map((v) => Math.round(v.pos.distanceTo(G.player.pos)))));
  ok('chase: arrested', await until(() => ev(() => G.over > 0 && G.busted), 40000), await ev(() => ({ foot: G.foot, w: G.wanted, hp: G.player.hp })));
  ok('chase: wake at the station', await until(() => ev(() => !G.over && Math.hypot(G.player.pos.x - G.lockup.x, G.player.pos.z - G.lockup.z) < 6), 12000));
});
await run('rob', async () => {
  for (const id of await ev(() => G.shop.places.filter((q) => q.room).map((q) => q.id))) {
    await reset(); await ev((id) => { const q = G.shop.places.find((q) => q.id === id); G.player.teleport(q.x + Math.sin(q.yaw) * 1.1, 0.2, q.z + Math.cos(q.yaw) * 1.1, q.yaw); G.player.cur = G.player.prev = null; }, id);
    await wait(500); const h = await ev(() => document.querySelector('#hint').textContent); await key('KeyE');
    ok('enter ' + id, await until(() => ev(() => !!G.places.in), 6000), h); await wait(700);
    if (await ev(() => !!G.places.in?.p.till)) {
      const m = await ev(() => { const g = G, s = g.places.in.staff, p = g.player; p.teleport(g.places.in.use.x, 300.05, g.places.in.use.z + 0.6, Math.PI); p.cur = p.prev = null; g.camYaw = Math.atan2(s.pos.x - p.pos.x, s.pos.z - p.pos.z); g.I.mb[2] = true; return g.money; });
      const got = await until(() => ev((m) => G.money > m, m), 9000); await ev(() => (G.I.mb[2] = false));
      ok('rob ' + id, got && (await ev(() => G.wanted >= 1.9)), await ev((m) => ({ got: G.money - m, wanted: G.wanted }), m));
    }
    await ev(() => { const g = G, r = g.places.in; if (r) { g.player.teleport(r.door.x, 300.05, r.door.z - 0.3, 0); g.player.cur = g.player.prev = null; } }); await wait(300); await key('KeyE');
    ok('leave ' + id, await until(() => ev(() => !G.places.in && G.player.pos.y < 5), 4000));
  }
});
await run('river', async () => {
  await reset(); const s = await ev(() => { const c = CITY; for (let z = -100; z < 200; z += 3) for (let x = 60; x < 300; x += 3) if ([0, 4, -4].every((d) => c.surface(x + d, z) === 3)) { G.player.teleport(x, 0.5, z, 0); G.player.cur = G.player.prev = null; return [x, z]; } });
  ok('river: swims', await until(() => ev(() => G.player.swim), 6000), s);
  await ev(() => { for (let r = 1; r < 40; r++) { const p = G.player.pos; if (CITY.surface(p.x + r, p.z) !== 3) { G.player.teleport(p.x + r - 1, p.y, p.z, 0); break; } } }); await wait(400); await key('KeyF'); await wait(500);
  ok('river: climbs out', await ev(() => !G.player.swim && G.player.pos.y > -0.5), await ev(() => G.player.pos.toArray().map((x) => +x.toFixed(1))));
});
await run('jobs', async () => {
  for (const id of ['deliver', 'race', 'taxi']) {
    await reset(); await ev((id) => { const m = G.missions; if (m.cur) m.end(false); m.start(m.starts.find((s) => s.id === id)); }, id);
    let n = 0; const win = await until(async () => { n++; return ev((id) => { const m = G.missions, c = m.cur; if (!c) return !!m.done[id]; const t = c.t, p = G.player; if (id === 'taxi') { if (p.car !== c.cab) { c.cab.driver = null; G.enter(c.cab); return false; } if (t && t !== c.cab.pos) c.cab.phys.body.setTranslation({ x: t.x, y: 0.6, z: t.z }, true), c.cab.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true); } else if (t) p.teleport(t.x, 0.3, t.z, 0); return false; }, id); }, 40000);
    ok('job ' + id, win); await wait(300);
  }
});
await run('story', async () => {
  await reset(); await ev(() => { G.god = true; if (G.missions.cur) G.missions.end(false); G.shop.d.story = 0; G.story.place(); });
  const n = await ev(() => G.story.list.length);
  for (let i = 0; i < n; i++) {
    await ev(() => { G.wanted = 0; if (G.player.car) G.exit(); G.story.start(); });
    const seen = new Set(), win = await until(async () => { seen.add(await ev((i) => { const S = G.story, m = G.missions, s = S.s, p = G.player; if (S.n > i || !m.cur) return 'end'; G.wanted = 0; if (S.scene) { S.scene.t = 0; return 'scene'; } if (s.fight) S.foes.forEach((h) => { h.hp = 0; }); if (s.take && p.car !== S.car) { if (p.car) G.exit(); G.enter(S.car); } if (s.chase && S.prey) { S.prey.health = 20; if (p.car) G.exit(); p.teleport(S.prey.pos.x + 3, 0.3, S.prey.pos.z, 0); } const t = s.drive || s.go || s.meet && s; if (t) { if (p.car && !s.go) p.car.phys.body.setTranslation({ x: t.x, y: 0.6, z: t.z }, true), p.car.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true); else { if (p.car) G.exit(); p.teleport(t.x, 0.3, t.z, 0); } } return Object.keys(s)[0]; }, i)); return ev((i) => G.story.n > i, i); }, 40000);
    ok('story chapter ' + (i + 1), win, [...seen].join()); if (!win) break;
  }
});
ok('no errors', !errs.length, [...new Set(errs)].slice(0, 5));
await b.close(); process.exit(bad ? 1 : 0);
