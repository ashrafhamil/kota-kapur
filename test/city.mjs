// Checks the map data and lane maths without a browser: node test/city.mjs
import fs from 'node:fs';
import { City, length } from '../src/city.js';
const t0 = performance.now(), c = new City(JSON.parse(fs.readFileSync('public/assets/city/ipoh.json', 'utf8')));
let bad = 0;
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
ok('map builds quickly', performance.now() - t0 < 3000, Math.round(performance.now() - t0) + ' ms');
let on = 0, all = 0; for (const a of c.arcs) for (let l = 0; l < a.lanes; l++) for (let s = a.t0; s < a.len - a.t1; s += 5) { const q = c.lanePt(a, l, s); all++; on += c.surface(q.x, q.z) === 1; }
ok('lanes are on the road', on / all > 0.985, ((100 * on) / all).toFixed(1) + '%');
const two = c.arcs.find((a) => a.two && a.len > 40), m = two.path.at(20), l = c.lanePt(two, 0, 20); ok('traffic keeps left', (l.x - m.x) * m.fz - (l.z - m.z) * m.fx > 0);
ok('no dead ends', c.arcs.every((a) => c.next(a).length));
const sides = c.edges.flatMap((e) => [1, -1].map((s) => [e, s])).filter(([e, s]) => c.walkable(e, s)), stuck = sides.filter(([e, s]) => !c.turns(e, s, 0).length || !c.turns(e, s, 1).length);
ok('pavements exist', sides.length > 350, sides.length); console.log('     pavement ends with nowhere to go:', stuck.length);
let fail = 0; const R = (a) => a[Math.floor(Math.random() * a.length)]; for (let i = 0; i < 200; i++) { const a = R(c.nodes), b = R(c.nodes), r = c.route({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (!isFinite(length(r)) || length(r) > d * 5 + 1200 || r.some((q, j) => j > 1 && j < r.length - 1 && Math.hypot(q[0] - r[j - 1][0], q[1] - r[j - 1][1]) > 330)) fail++; }
ok('routes join up', !fail, fail + ' of 200 failed');
ok('bridges are drivable', c.bridge.length >= 3, c.bridge.length); ok('river is wet', c.river.length > 0 && c.map.includes(3)); console.log('     signals', c.signals.length);
process.exitCode = bad ? 1 : 0;
