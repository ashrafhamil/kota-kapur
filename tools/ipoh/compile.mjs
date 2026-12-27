// Turns the OpenStreetMap extract into public/assets/city/ipoh.json: road surface, pavements, river, buildings and a drivable road graph.
// World axes: x is east, z is south (so north is -z), metres. Run: node tools/ipoh/compile.mjs [preview.png]
import fs from 'node:fs';
import CL from 'clipper-lib';
import sharp from 'sharp';
const LAT = 4.5968, LON = 101.0785, K = 111320, C = Math.cos((LAT * Math.PI) / 180), S = 100;
const BOX = { x0: -620, z0: -620, x1: 960, z1: 700 };
const els = JSON.parse(fs.readFileSync('data/osm-ipoh.json', 'utf8')).elements;
const xy = p => [(p.lon - LON) * K * C, -(p.lat - LAT) * K], r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const inside = ([x, z], m = 0) => x > BOX.x0 - m && x < BOX.x1 + m && z > BOX.z0 - m && z < BOX.z1 + m;
// ---- polygon helpers (clipper works on integers, so centimetres) ----
const up = p => p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) })), down = p => p.map(q => [r2(q.X / S), r2(q.Y / S)]);
const T = CL.ClipType, NZ = CL.PolyFillType.pftNonZero;
const op = (type, a, b = []) => { const c = new CL.Clipper(), o = new CL.Paths(); if (a.length) c.AddPaths(a, CL.PolyType.ptSubject, true); if (b.length) c.AddPaths(b, CL.PolyType.ptClip, true); c.Execute(type, o, NZ, NZ); return o; };
const tree = (type, a, b = []) => { const c = new CL.Clipper(), o = new CL.PolyTree(); c.AddPaths(a, CL.PolyType.ptSubject, true); if (b.length) c.AddPaths(b, CL.PolyType.ptClip, true); c.Execute(type, o, NZ, NZ); return CL.JS.PolyTreeToExPolygons(o); };
const grow = (paths, d, open = false) => { const o = new CL.ClipperOffset(2, 12), r = new CL.Paths(); o.AddPaths(paths, open ? CL.JoinType.jtRound : CL.JoinType.jtMiter, open ? CL.EndType.etOpenRound : CL.EndType.etClosedPolygon); o.Execute(r, d * S); return r; };
const orient = ps => { for (const p of ps) if (!CL.Clipper.Orientation(p)) p.reverse(); return ps; };
const clean = ps => CL.Clipper.CleanPolygons(ps, 8).filter(p => p.length > 2);
const frame = [up([[BOX.x0, BOX.z0], [BOX.x1, BOX.z0], [BOX.x1, BOX.z1], [BOX.x0, BOX.z1]])];
const ex = l => l.map(e => ({ o: down(e.outer), h: (e.holes || []).map(down) })).filter(e => e.o.length > 2);
// ---- roads ----
const CLASS = { trunk: [3.4, 2], primary: [3.4, 2], secondary: [3.3, 2], tertiary: [3.3, 1], residential: [3.2, 1], unclassified: [3.2, 1], trunk_link: [3.8, 1], primary_link: [3.8, 1], secondary_link: [3.8, 1], tertiary_link: [3.6, 1] };
const ways = els.filter(e => e.type === 'way' && CLASS[e.tags?.highway] && e.geometry), use = new Map(), pos = new Map();
for (const w of ways) w.nodes.forEach((n, i) => { use.set(n, (use.get(n) || 0) + (i === 0 || i === w.nodes.length - 1 ? 2 : 1)); pos.set(n, xy(w.geometry[i])); });
let edges = []; const names = [];
for (const w of ways) {
  const t = w.tags, [lw, dl] = CLASS[t.highway], one = t.oneway === 'yes' || t.oneway === '-1' || t.junction === 'roundabout';
  const lanes = Math.min(4, Math.max(1, +t.lanes || (one ? dl : dl * 2))), fwd = one ? lanes : Math.max(1, Math.ceil(lanes / 2)), back = one ? 0 : Math.max(1, Math.floor(lanes / 2)), ns = t.oneway === '-1' ? [...w.nodes].reverse() : w.nodes;
  let n = -1; if (t.name) { n = names.indexOf(t.name); if (n < 0) n = names.push(t.name) - 1; }
  // extra room at the kerb for parking on ordinary streets
  const side = /link|trunk/.test(t.highway) || t.junction ? .5 : 1.5, width = r1((fwd + back) * lw + side * 2);
  let cur = [ns[0]];
  for (let i = 1; i < ns.length; i++) { cur.push(ns[i]); if (use.get(ns[i]) > 1 || i === ns.length - 1) { edges.push({ a: cur[0], b: ns[i], p: cur.map(q => pos.get(q)), f: fwd, k: back, lw, w: width, n, r: ['residential', 'unclassified', 'tertiary'].includes(t.highway) ? 0 : 1, rb: t.junction === 'roundabout' ? 1 : 0, br: t.bridge ? 1 : 0 }); cur = [ns[i]]; } }
}
edges = edges.filter(e => e.a !== e.b && e.p.every(q => inside(q, 20)));
// keep only the part every car can both reach and leave
{
  const go = (adj, s) => { const seen = new Set([s]), q = [s]; while (q.length) for (const n of adj.get(q.pop()) || []) if (!seen.has(n)) { seen.add(n); q.push(n); } return seen; };
  const F = new Map(), B = new Map(), add = (m, a, b) => (m.get(a) || m.set(a, []).get(a)).push(b); for (const e of edges) { add(F, e.a, e.b); add(B, e.b, e.a); if (e.k) { add(F, e.b, e.a); add(B, e.a, e.b); } }
  let best = new Set(); const done = new Set(); for (const n of F.keys()) { if (done.has(n)) continue; const f = go(F, n), b = go(B, n), c = new Set([...f].filter(x => b.has(x))); for (const x of c) done.add(x); if (c.size > best.size) best = c; }
  const before = edges.length; edges = edges.filter(e => best.has(e.a) && best.has(e.b)); console.log('road pieces', before, '->', edges.length, 'after keeping the connected part');
}
const id = new Map(), nodes = []; const nid = n => { if (!id.has(n)) { id.set(n, nodes.length); nodes.push(pos.get(n).map(r2)); } return id.get(n); };
const E = edges.map(e => ({ a: nid(e.a), b: nid(e.b), p: e.p.map(q => q.map(r2)), f: e.f, k: e.k, lw: e.lw, w: e.w, n: e.n, r: e.r, rb: e.rb, br: e.br }));
let road = []; for (const e of E) road.push(...grow([up(e.p)], e.w / 2, true)); road = op(T.ctUnion, road);
road = grow(grow(road, 2.2), -2.2); road = op(T.ctIntersection, road, frame); // rounds the kerb at every corner
// service lanes are surfaced but carry no traffic
let lane = []; for (const e of els) if (e.type === 'way' && e.tags?.highway === 'service' && e.geometry) lane.push(...grow([up(e.geometry.map(xy))], 2.1, true)); lane = op(T.ctDifference, op(T.ctIntersection, op(T.ctUnion, lane), frame), road);
// ---- river ----
let river = []; for (const e of els) if (e.type === 'way' && e.tags?.waterway === 'river' && e.geometry) river.push(...grow([up(e.geometry.map(xy))], 15, true)); river = op(T.ctIntersection, op(T.ctUnion, river), frame);
let walk = op(T.ctDifference, grow(road, 2.7), road); walk = op(T.ctIntersection, clean(walk), frame); lane = op(T.ctDifference, lane, op(T.ctUnion, walk, river));
const bridge = op(T.ctIntersection, op(T.ctUnion, road, walk), river);
// ---- green ----
let green = []; for (const e of els) if (e.type === 'way' && e.geometry && (['park', 'pitch', 'garden', 'recreation_ground'].includes(e.tags?.leisure) || ['grass', 'recreation_ground', 'cemetery'].includes(e.tags?.landuse) || e.tags?.natural === 'wood')) green.push(...orient([up(e.geometry.map(xy))]));
const solid = op(T.ctUnion, op(T.ctUnion, road, walk), river); green = op(T.ctDifference, op(T.ctIntersection, op(T.ctUnion, green), frame), solid);
// ---- buildings ----
const KEEP = grow(road, 1.2), B = []; const wet = grow(river, 1), hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
const nearRoad = (x, z) => { let d = 1e9; for (const e of E) for (let i = 1; i < e.p.length; i++) { const [ax, az] = e.p[i - 1], [bx, bz] = e.p[i], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t) - e.w / 2); } return d; };
for (const e of els) {
  const t = e.tags || {}; if (!t.building || ['construction', 'roof'].includes(t.building)) continue;
  const rings = e.type === 'way' ? [e.geometry] : (e.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry);
  for (const g of rings) {
    if (!g || g.length < 4) continue; const raw = g.map(xy); if (!raw.every(q => inside(q, -2))) continue;
    const cut = clean(op(T.ctDifference, orient([up(raw)]), op(T.ctUnion, KEEP, wet)));
    for (const c of cut) {
      const area = Math.abs(CL.Clipper.Area(c)) / S / S; if (area < 14 || !CL.Clipper.Orientation(c)) continue; const p = down(c); let per = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; per += Math.hypot(q[0] - n[0], q[1] - n[1]); });
      const h = hash(e.id), lv = +t['building:levels'] || 0, big = area > 1500, cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, old = cx < 40 && cx > -330 && cz > -260 && cz < 520;
      const levels = Math.min(26, lv || (area < 60 ? 1 : big ? 4 + Math.floor(h * 3) : area > 700 ? 3 + Math.floor(h * 2) : old ? (h < .75 ? 2 : 3) : h < .5 ? 2 : h < .88 ? 3 : 4));
      // s: 0 shophouse, 1 modern block, 2 plain house or hall
      const s = levels > 5 || area > 1800 ? 1 : area / per < 2 || area < 60 ? 2 : nearRoad(cx, cz) < 34 ? (h > .86 && !old ? 1 : 0) : 2;
      B.push({ p, l: levels, s, i: Math.floor(h * 1e6), ...(t.name && { n: t.name }), ...(['mosque', 'church', 'temple'].includes(t.building) || t.amenity === 'place_of_worship' ? { w: 1 } : {}) });
    }
  }
}
const rail = els.filter(e => e.type === 'way' && e.tags?.railway === 'rail' && e.geometry).map(e => e.geometry.map(xy).map(q => q.map(r2))).filter(p => p.some(q => inside(q)));
const ground = tree(T.ctDifference, frame, op(T.ctUnion, op(T.ctUnion, op(T.ctUnion, road, walk), op(T.ctUnion, lane, green)), river));
const EX = ps => ex(tree(T.ctUnion, ps));
const out = { box: BOX, names, nodes, edges: E, road: EX(clean(road)), walk: EX(walk), lane: EX(clean(lane)), green: EX(clean(green)), river: EX(clean(river)), bridge: EX(clean(bridge)), ground: ex(ground), buildings: B, rail };
fs.writeFileSync('public/assets/city/ipoh.json', JSON.stringify(out));
console.log('nodes', nodes.length, 'edges', E.length, 'buildings', B.length, 'styles', [0, 1, 2].map(s => B.filter(b => b.s === s).length), 'KB', Math.round(fs.statSync('public/assets/city/ipoh.json').size / 1024));
if (process.argv[2]) {
  const d = (l, c) => l.map(e => `<path fill="${c}" fill-rule="evenodd" d="${[e.o, ...e.h].map(p => 'M' + p.map(q => q.join(' ')).join('L') + 'Z').join('')}"/>`).join(''), w = BOX.x1 - BOX.x0, h = BOX.z1 - BOX.z0;
  const COL = ['#c96', '#79b', '#ba9'], svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 1.2}" height="${h * 1.2}" viewBox="${BOX.x0} ${BOX.z0} ${w} ${h}">${d(out.ground, '#ddd')}${d(out.green, '#8c8')}${d(out.river, '#39c')}${d(out.lane, '#999')}${d(out.walk, '#f4e6c0')}${d(out.road, '#444')}${B.map(b => d([{ o: b.p, h: [] }], b.w ? '#e4c' : COL[b.s])).join('')}${E.map(e => `<path d="M${e.p.map(q => q.join(' ')).join('L')}" stroke="${e.k ? '#fff' : '#fd0'}" fill="none" stroke-width=".7"/>`).join('')}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(process.argv[2]);
}
