// Plays the game with real key presses: steal, drive, punch, shoot, get chased, get arrested, rob a shop, finish jobs.
import fs from 'fs';
import { fileURLToPath } from 'url';
import { launch, T, until } from './browser.mjs';
const b = await launch({ defaultViewport: process.env.NODRAW ? { width: 480, height: 270 } : { width: 960, height: 540 } }), p = await b.newPage(), errs = [];
p.on('pageerror', (e) => errs.push((e.stack || e.message).slice(0, 500)));
p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text().slice(0, 300)));
await p.goto((process.env.URL || 'http://localhost:5180/') + '?auto=1&q=low&h=11');
await p.waitForFunction('window.READY||window.ERR', { timeout: T(240000) });
let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); };
const ev = (f, ...a) => p.evaluate(f, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = async (k, ms = 60) => { await p.keyboard.down(k); await wait(ms); await p.keyboard.up(k); };
const all = new Map(), exec = async (n, f) => f().catch((e) => ok(n, false, e.message));
// names to run, separated by commas; without any, everything
const only = process.argv[2], run = async (n, f) => { all.set(n, f); if (!only || only.split(',').some((o) => n.includes(o))) await exec(n, f); };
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
// ----- missions: a bot plays them with the real keys, as fast as the machine can step the game -----
const BOT = () => fs.readFileSync(fileURLToPath(new URL('./bot.js', import.meta.url)), 'utf8'), short = [];
let q = null, gone = false;
// a page of its own, because the bot takes over the clock. save: what is in the browser before the game starts
const page = async (save = {}) => {
  if (q) await q.close(); if (!gone) { gone = true; await p.close(); } // one game in memory at a time
  q = await b.newPage(); q.on('pageerror', (e) => errs.push((e.stack || e.message).slice(0, 500))); q.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errs.push(m.text().slice(0, 300)));
  await q.evaluateOnNewDocument((s) => { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); }, save);
  await q.goto(process.env.URL + '?auto=1&q=low&fix=1&h=11'); await q.waitForFunction('window.READY||window.ERR', { timeout: T(90000), polling: 200 });
  await q.evaluate(BOT()); return q;
};
const say = (r) => `${r.t}s, ${r.steps}${r.fails.length ? ' | tries: ' + r.fails.join('; ') : ''}${r.stops ? ' | reversed out ' + r.stops + 'x' : ''}${r.err ? ' | ' + r.err : ''}`,
  tell = (n, r) => { ok(n, r.win && !r.err, say(r)); for (const l of r.diary) console.log('       ' + l); ok(n + ': leaves nothing behind', !r.left, r.left); for (const c of r.cheats) short.push(n + ': ' + c); };
// long games: start it, then ask now and then whether it is done
const bot = async (f, ...a) => {
  if (!q) await page(); const t0 = Date.now(); let b0 = await q.evaluate(() => BOT.t);
  await q.evaluate((f, a) => { window.OUT = null; (0, eval)('(' + f + ')')(...a).then((r) => (window.OUT = { r }), (e) => (window.OUT = { e: String(e.stack || e) })); }, String(f).startsWith('async') ? String(f) : 'async ' + f, a);
  let nl = 0; for (;;) { await wait(400); const o = await q.evaluate(() => OUT || { t: BOT.t, d: BOT.diary }); if (process.env.WATCH && o.d) { if (o.d.length < nl) nl = 0; for (; nl < o.d.length; nl++) console.log('       ~ ' + o.d[nl]); } if ('r' in o) { console.log(`     (${Math.round((Date.now() - t0) / 1000)} s here, ${Math.round((await q.evaluate(() => BOT.t)) - b0)} s in the game)`); return o.r; } if (o.e) throw Error(o.e); if (Date.now() - t0 > 24e5) throw Error('never finished'); }
};
const N = 15;
// the last one twice: once for each ending, and the robbery both ways
for (const [name, i, pick] of [...Array.from({ length: N }, (_, i) => [`story-${String(i + 1).padStart(2, '0')}`, i, {}]), ['story-09-loud', 8, { loud: 1 }], ['story-15-burn', 14, { end: 1 }]])
  await run(name, async () => {
    const r = await bot((i, pick) => { const g = G, S = g.story; BOT.fresh(); BOT.pick = pick; g.shop.d.guns = { smg: 400 }; S.tale.n = i; S.place(); return BOT.mission(() => { S.ring = 0; const c = S.ch, p = g.player; p.teleport(c.at.x, 0.2, c.at.z, 0); p.cur = p.prev = null; g.missions.cool = 0; S.stuck = null; g.I.h.KeyE = 1; }, () => S.n > i, 480); }, i, pick);
    tell(name, r); if (i === N - 1) ok(name + ': ending kept', (await bot(() => JSON.parse(localStorage.kk_save).tale.end)) === (pick.end ? 'bakar' : 'balai'));
  });
for (const id of ['deliver', 'race', 'heat', 'boost', 'taxi', 'kopi', 'foto', 'gang'])
  await run('job-' + id, async () => tell('job-' + id, await bot((id) => { const g = G, m = g.missions, n = m.done[id] || 0, s = m.starts.find((s) => s.id === id); BOT.fresh(); return BOT.mission(() => { const p = g.player; if (p.car) g.exit(); p.teleport(s.x, 0.2, s.z, 0); p.cur = p.prev = null; m.cool = 0; g.story.stuck = null; g.I.h.KeyE = 1; }, () => (m.done[id] || 0) > n, 480); }, id)));
for (const id of ['ragut', 'rosak', 'cabar'])
  await run('event-' + id, async () => tell('event-' + id, await bot((id) => { const g = G, m = g.missions, n = m.done[id] || 0, p = g.player; BOT.fresh(); return BOT.mission(async () => { p.teleport(g.home.x, 0.2, g.home.z, 0); g.money += 1000; for (let i = 0; i < 20 && !g.town.ev; i++) g.town.begin(id); const e = g.town.ev; if (id !== 'ragut') { const k = CITY.kerb(e.x, e.z), v = new g.traffic.list[0].constructor(g, 'coupe', k.x - Math.sin(k.yaw) * 7, 0.05, k.z - Math.cos(k.yaw) * 7, k.yaw); v.touched = true; g.traffic.list.push(v); g.enter(v); BOT.cheat('arrived in a car placed by the test'); } else { const q = CITY.kerbFrom(e, 25, 60); p.teleport(q.px, 0.2, q.pz, 0); p.cur = p.prev = null; } m.cool = 0; BOT.off = 1; await BOT.play(0.3); BOT.off = 0; if (id === 'ragut') { BOT.idle = () => BOT.walk(e); await BOT.play(30, () => !!m.cur); BOT.idle = null; } else g.I.h.KeyE = 1; await BOT.play(0.1); }, () => (m.done[id] || 0) > n, 400); }, id)));
// every way to fail puts you back at the checkpoint, and the street is clean in between
for (const [why, i, step, how] of [
  ['wasted', 0, 'fight', () => G.player.hurt(500)], ['wrecked', 1, 'lose', () => { G.story.car.health = 0; }], ['busted', 1, 'lose', () => G.wasted(true)], ['spilled', 2, 'careful', () => { G.story.d.spill = 100; }], ['timer', 2, 'collect', () => { G.story.d.clock = 0; }],
  ['lost target', 3, 'tail', () => { const S = G.story, p = G.player; S.d.go = 1; p.teleport(G.home.x, 0.3, G.home.z, 0); p.cur = p.prev = null; }], ['spotted', 3, 'photo', () => { const S = G.story, p = G.player, q = S.s.photo.find((q) => q.who) || S.s.photo[0], at = q.who ? S.cast[q.who].pos : q; S.d.n = S.s.photo.indexOf(q); S.d.shy = 0; p.teleport(at.x + 2, 0.3, at.z, 0); p.cur = p.prev = null; }], ['runner escapes', 10, 'foot', () => { G.story.d.h.k = 99; }], ['kopitiam falls', 9, 'waves', () => { G.story.d.hp = 0; }], ['gives up', 6, 'sneak', () => { G.I.h.KeyX = 1; }],
])
  await run('fail-' + why, async () => {
    const r = await bot(async (i, step, how) => {
      const g = G, S = g.story, o = {}; BOT.fresh(); S.tale.n = i; S.place(); S.start(); const at = S.steps.findIndex((s) => s[step] !== undefined && !s.when);
      // straight to the step, as if the ones before it were done
      while (S.i < at) { if (S.scene) S.shut(); else S.next(); } if (S.scene) S.shut(); while (S.i < at) S.next(); S.cp ||= null; if (!S.cp || S.cp.i !== at) S.mark();
      const seats = S.pax.length; BOT.off = 1; await BOT.play(1.5); (0, eval)('(' + how + ')')(); o.failed = await BOT.play(16, () => !g.missions.cur); o.left = BOT.left();
      await BOT.play(6, () => !g.over); o.offer = /Cuba lagi/.test(document.querySelector('#hint').textContent) || !!S.stuck; g.I.h.KeyE = 1; await BOT.play(0.6); o.back = S.i === at && !!g.missions.cur; o.seats = S.pax.length === seats; o.alive = g.player.hp > 50 && !g.wanted === !S.s.wanted; BOT.off = 0; BOT.fresh(); await BOT.play(1); o.clean = BOT.left(); return o;
    }, i, step, String(how));
    ok('fail ' + why, r.failed === true && !r.left && r.offer && r.back && r.seats && r.alive && !r.clean, r); short.push(`fail ${why}: jumped to the step and forced the failure`);
  });
await run('police', async () => {
  // each level brings what it says, for real: stand by the road in a car and let them come
  const r = await bot(async () => {
    const g = G, p = g.player, o = {}; BOT.fresh(); g.god = true; const see = {}; BOT.idle = () => p.car && BOT.flee(22); for (let w = 1; w <= 5; w++) {
      g.wanted = 0; g.law.reset(); await BOT.play(1); if (!p.car || p.car.health < 50) { const k = CITY.kerb(p.pos.x, p.pos.z); g.traffic.clear(k.x, k.z); const v = new g.traffic.list[0].constructor(g, 'coupe', k.x, 0.05, k.z, k.yaw); v.touched = true; g.traffic.list.push(v); g.enter(v); }
      g.combat.bt = 2; g.combat.ht = 0; g.crime(w); const s = (see[w] = { cars: 0, fast: 0, blocks: 0, heli: 0, pits: 0 }); BOT.lk = undefined; let nb = new Set();
      const e = await BOT.play(w < 3 ? 45 : 100, () => { p.car && (p.car.health = 100); g.wanted = Math.max(g.wanted, w - 0.5); const c = g.traffic.list.filter((v) => v.siren && v.health > 0); s.cars = Math.max(s.cars, c.filter((v) => !v.block).length); s.fast = Math.max(s.fast, c.filter((v) => v.type === 'coupe').length); c.forEach((v) => v.block && nb.add(v)); s.blocks = nb.size; if (g.combat.heli) s.heli = 1; if (g.law.nudge > 3.9 && g.law.was > 1) s.pits = 1; return w >= 4 ? s.blocks && s.heli && s.cars > 2 : w === 3 ? s.blocks && s.cars > 1 : 0; }); if (typeof e === 'string') o.err = e; }
    g.god = false; BOT.idle = null; o.see = see; return o; });
  const s = r.see; ok('police: more cars at every level', s[1].cars === 1 && s[2].cars >= 1 && s[5].cars >= s[2].cars, r); ok('police: roadblocks from three', s[3].blocks > 0 && !s[2].blocks); ok('police: helicopter from four', s[4].heli && !s[3].heli); short.push('police: the wanted level was set directly and the player could not be hurt');
});
await run('escape', async () => {
  const r = await bot(async () => { const g = G, p = g.player; BOT.fresh(); await BOT.play(1); const k = CITY.kerb(p.pos.x, p.pos.z); g.traffic.clear(k.x, k.z); const v = new g.traffic.list[0].constructor(g, 'coupe', k.x, 0.05, k.z, k.yaw); v.touched = true; g.traffic.list.push(v); g.enter(v); g.crime(2); BOT.lk = undefined; let ev = 0; BOT.idle = () => BOT.car() && BOT.flee(30); const e = await BOT.play(260, () => { if (g.evading) ev = 1; return !g.wanted || g.over; }); BOT.idle = null; return { e, ev, over: g.over, hp: p.hp, t: BOT.t }; });
  ok('escape: out of sight loses two stars', r.e === true && r.ev && !r.over, r);
});
await run('town', async () => {
  const r = await bot(async () => { const g = G, d = g.shop.d.town, p = g.player, o = {}; BOT.fresh(); BOT.off = 1; for (const [i, q] of g.town.at.entries()) { p.teleport(q.x, 0.3, q.z, 0); p.cur = p.prev = null; await BOT.play(0.2); if (!d.tokens.includes(i)) (o.miss ||= []).push([i, q.x | 0, q.z | 0, p.pos.y.toFixed(1)]); } o.tokens = d.tokens.length;
    g.money = 200000; const rows = g.town.rows(g.shop, 'own'); for (const [, c, f] of rows) if (f && c && g.shop.buy(c)) f(); o.own = Object.keys(d.own).length; o.slots = g.shop.slots; const m = g.money; p.teleport(g.home.x, 0.3, g.home.z, 0); await BOT.play(60); const s = g.shop.places.find((s) => s.id === 'jam'); p.teleport(s.kerb.x, 0.3, s.kerb.z, 0); await BOT.play(0.5); o.earned = g.money - m; o.saved = JSON.parse(localStorage.kk_save).town; BOT.off = 0; return o; });
  ok('town: 20 tokens can be reached', r.tokens === 20, r.miss || ''); ok('town: businesses pay', r.own === 5 && r.earned > 300, { own: r.own, earned: r.earned }); ok('town: garage grows', r.slots === 8); ok('town: saved', r.saved.tokens.length === 20 && Object.keys(r.saved.own).length === 5); short.push('town: walked to tokens and shops by teleport, bought through the menu rows');
});
await run('style', async () => {
  const r = await bot(async () => { const g = G, p = g.player, o = {}; BOT.fresh(); g.shop.d.town.nitro = 1; BOT.off = 1; const k = CITY.kerb(p.pos.x, p.pos.z), v = new g.traffic.list[0].constructor(g, 'coupe', k.x, 0.05, k.z, k.yaw); v.touched = true; g.traffic.clear(k.x, k.z); g.traffic.list.push(v); g.enter(v); const go = async (s) => { v.phys.body.setTranslation({ x: k.x, y: 0.5, z: k.z }, true); v.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true); v.phys.body.setRotation({ x: 0, y: Math.sin(k.yaw / 2), z: 0, w: Math.cos(k.yaw / 2) }, true); g.style.gas = 1; g.I.d.KeyW = 1; g.I.d.ShiftLeft = s; let m = 0; await BOT.play(1.8, () => { m = Math.max(m, v.speed); }); g.I.d = {}; return m; }; o.plain = await go(0); o.nitro = await go(1); o.gas = g.style.gas; const m = g.money; g.style.add('x', 40); g.style.add('y', 40); await BOT.play(4); o.cash = g.money - m; g.style.add('x', 40); g.style.crash(9); o.lost = g.style.n === 0; BOT.off = 0; BOT.fresh(); return o; });
  ok('style: nitro pushes', r.nitro > r.plain * 1.15 && r.gas < 0.7, r); ok('style: combo pays, crash loses it', r.cash >= 80 && r.lost, r);
});
for (const [name, save] of [
  ['old', { kk_money: '4321', kk_save: JSON.stringify({ guns: { smg: 50 }, story: 6, looks: ['Male_Adult_09'], skin: 'Male_Adult_09', cars: [{ type: 'coupe', paint: 255, eng: 1, armor: 0, tires: 0 }] }), kk_done: '{"race":2}' }],
  ['broken', { kk_money: 'abc', kk_save: '{"tale":{"v":2,"n":"x","medals":[9,"a"],"end":5},"town":{"tokens":[1,1,99,"b"],"own":{"jam":"z","no":1},"nitro":-4},"cars":7}', kk_done: '[1' }], ['nonsense', { kk_save: 'null', kk_done: 'null' }],
])
  await run('save-' + name, async () => { await page(save); const r = await q.evaluate(async () => ({ err: window.ERR, play: await BOT.play(2), n: G.story.n, money: G.money, d: G.shop.d, done: G.missions.done })); const o = name === 'old'; ok('save ' + name, !r.err && r.play === false && r.n === 0 && Number.isFinite(r.money) && (!o || (r.money === 4321 && r.d.cars.length === 1 && r.d.guns.smg === 50 && r.done.race === 2)), { n: r.n, money: r.money, town: r.d.town, tale: r.d.tale }); await q.close(); q = null; });
// MORE=file: names added to that file while this runs are played next, with the code as it is by then. Saves waiting for another turn.
for (const F = process.env.MORE; F && fs.existsSync(F); ) {
  const [n, ...rest] = fs.readFileSync(F, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean); if (!n) break; fs.writeFileSync(F, rest.join('\n'));
  if (q) await q.close(); q = null; b.fresh(); console.log('-- again: ' + n); for (const [m, f] of all) if (n.split(',').some((o) => m.includes(o))) await exec(m, f);
}
if (short.length) console.log('\nshortcuts taken (not really played):\n  ' + [...new Set(short)].join('\n  '));
ok('no errors', !errs.length, [...new Set(errs)].slice(0, 5));
await b.close(); process.exit(bad ? 1 : 0);
