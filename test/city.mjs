// Checks the map data and lane maths without a browser: node test/city.mjs
import fs from 'node:fs';
import { City, length } from '../src/city.js';
import { layout } from '../src/layout.js';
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
// what stands in the street: nothing inside anything else, no doorway shut, the pavement open to walk on
c.fronts().filter((f, i) => i % 97 === 0).forEach((f) => (f.used = true));
const lamps = [], t1 = performance.now(), L = layout(c, lamps, []), T = Math.round(performance.now() - t1), solid = [...L.trees.filter((t) => !t.pot).map((t) => [t.x, t.z, 0.3, t.n]), ...L.poles.map((p) => [p.x, p.z, 0.2, 'pole']), ...L.names.map((p) => [p.x, p.z, 0.6, 'board']), ...L.signs.map((p) => [p.x, p.z, 0.1, 'sign']), ...L.props.filter((p) => !p.still && !p.seat && !p.y5 && p.y === undefined).map((p) => [p.x, p.z, { busstop: 1.2, poletx: 1.2, stall0: 0.7, stall1: 0.7, planter: 0.4 }[p.n] || 0.15, p.n])];
console.log('     street furniture placed in', T, 'ms');
const hit = []; for (let i = 0; i < solid.length; i++) for (let j = 0; j < i; j++) { const a = solid[i], b = solid[j]; if (Math.abs(a[0] - b[0]) < 3 && Math.hypot(a[0] - b[0], a[1] - b[1]) < a[2] + b[2]) hit.push(a[3] + '/' + b[3]); }
ok('nothing stands inside anything else', !hit.length, hit.length + ' ' + hit.slice(0, 5));
const wet = solid.filter((q) => q[3] !== 'cone' && [1, 3, 5].includes(c.surface(q[0], q[1]))); ok('nothing solid on the road, in the river or in a wall', !wet.length, wet.length + ' ' + [...new Set(wet.map((q) => q[3]))]);
const doors = c.fronts().filter((f) => { const x = f.x + Math.sin(f.yaw) * 0.6, z = f.z + Math.cos(f.yaw) * 0.6; return solid.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.45); }); ok('doorways are open', !doors.length, doors.length);
let shut = 0, steps = 0; for (const [e, s] of sides) { const w = c.walkable(e, s); for (let t = w[0]; t < w[1]; t += 1) { const q = e.path.at(t, s * (e.w / 2 + 1.35)); steps++; if (solid.some((o) => Math.abs(o[0] - q.x) < 2 && Math.hypot(o[0] - q.x, o[1] - q.z) < o[2] + 0.2)) shut++; } }
ok('the walking line is clear', shut / steps < 0.004, ((100 * shut) / steps).toFixed(2) + '% blocked'); console.log('     trees', L.trees.length, 'things', L.props.length, 'poles', L.poles.length);
process.exitCode = bad ? 1 : 0;
