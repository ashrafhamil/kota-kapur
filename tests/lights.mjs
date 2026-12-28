// Watches four signalled junctions: cars must queue at red and hardly ever cross on it.
import { launch, T } from './browser.mjs';
const b = await launch({ defaultViewport: { width: 640, height: 360 } }), p = await b.newPage();
await p.goto((process.env.URL || 'http://localhost:5180/') + '?auto=1&h=12&q=medium');
await p.waitForFunction('window.READY||window.ERR', { timeout: T(240000) });
const r = await p.evaluate(() => {
  const g = G, C = CITY, pl = g.player, real = g.frame.bind(g), o = { crossed: 0, onRed: 0, queued: 0, stuck: 0 };
  g.frame = () => {}; g.composer.render = () => {}; g.god = true;
  for (const s of C.signals.slice(0, 4)) {
    const a = s.into[0], q = a.path.at(a.len * 0.7), k = C.kerb(q.x, q.z), L = new Map(), W = new Map();
    pl.teleport(k.px, 0.2, k.pz, 0); pl.cur = pl.prev = null;
    for (let i = 0; i < 30 * 60; i++) {
      real(1 / 30);
      for (const v of g.traffic.list) if (v.driver === 'npc' && !v.siren && !v.ai.panic) {
        const w = v.q.find((w) => w.stop), old = L.get(v), n = Math.abs(v.speed) < 0.3 ? (W.get(v) || 0) + 1 / 30 : 0;
        if (old && old !== w && old.stop.sig) { o.crossed++; if (C.light(old.stop, g.world.t) === 'r') o.onRed++; }
        if (n > 3 && (W.get(v) || 0) <= 3 && w?.stop.sig) o.queued++;
        if (n > 40 && (W.get(v) || 0) <= 40) o.stuck++;
        L.set(v, w); W.set(v, n);
      }
    }
  }
  return o;
});
console.log(JSON.stringify(r)); await b.close(); process.exit(r.onRed > r.crossed * 0.05 || r.stuck || !r.queued ? 1 : 0);
