// Decides where trees, poles, stalls and street furniture stand. No three.js in here, so test/city.mjs can check it.
// Every object claims a circle of ground first, so nothing ends up inside anything else, in a doorway or in the way of people walking.
import { rng } from './city.js';
const hyp = Math.hypot;
// species: room the crown needs from walls, room the trunk needs from other things
export const TREES = { rain0: [8.4, 1.3], rain1: [6.4, 1.1], angsana0: [3.7, 0.9], angsana1: [2.7, 0.8], flame0: [3.8, 0.8], frang0: [1.6, 0.8], coco0: [2.3, 0.6], coco1: [2.1, 0.6], royal0: [2.1, 0.6], banana0: [1.3, 1], boug0: [0.9, 1], bush0: [0.7, 0.8] };
const STATION = [-567, -72], CLOCK = [-262, -30], PADANG = (x, z) => x > -330 && x < -70 && z > -370 && z < -110;
// How green the ground is, one byte per 2 m: greens and parks, and open land away from walls and roads.
export function greenMap(city) {
  const k = 2, W = Math.ceil(city.W / k), H = Math.ceil(city.H / k), d = new Float32Array(W * H).fill(99), o = new Uint8Array(W * H), { x0, z0 } = city.box, S = (i, j) => city.map[Math.min(city.H - 1, j * k + 1) * city.W + Math.min(city.W - 1, i * k + 1)];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const s = S(i, j); if (s === 1 || s === 5 || s === 2) d[j * W + i] = 0; }
  // distance to the nearest wall or road: once down the map, once back up
  for (const st of [1, -1]) for (let y = st > 0 ? 1 : H - 2; y > 0 && y < H - 1; y += st) for (let x = st > 0 ? 1 : W - 2; x > 0 && x < W - 1; x += st) { const n = y * W + x, u = n - st * W; d[n] = Math.min(d[n], d[n - st] + 1, d[u] + 1, d[u - 1] + 1.41, d[u + 1] + 1.41); }
  for (let n = 0; n < o.length; n++) { const s = S(n % W, (n / W) | 0); o[n] = s === 4 ? 255 : s === 0 || s === 3 ? 255 * Math.min(1, Math.max(0, (d[n] - 1.6) / 2.6)) : 0; }
  return { d: o, W, H, at: (x, z) => { const i = Math.floor((x - x0) / k), j = Math.floor((z - z0) / k); return i < 0 || j < 0 || i >= W || j >= H ? 1 : o[j * W + i] / 255; } };
}
export function layout(city, lamps, bays, green = greenMap(city), taken = () => false) {
  const L = { trees: [], props: [], poles: [], spans: [], names: [], signs: [], drains: [], pits: [], taken: new Set() }, r = rng(77);
  const cells = new Map(), key = (x, z) => Math.floor(x / 6) * 4096 + Math.floor(z / 6), at = (x, z) => city.surface(x, z);
  const claim = (x, z, q, id = 1) => { const k = key(x, z); (cells.get(k) || cells.set(k, []).get(k)).push([x, z, q, id]); };
  const free = (x, z, q) => { if (taken(x, z)) return false; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const c of cells.get(key(x + i * 6, z + j * 6)) || []) if (hyp(c[0] - x, c[1] - z) < c[2] + q) return false; return true; };
  const ring = (x, z, q, bad, n = 10) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; if (bad(at(x + Math.cos(a) * q, z + Math.sin(a) * q))) return false; } return true; };
  const dry = (s) => s === 1 || s === 3 || s === 5, wall = (s) => s === 5;
  const tops = new Map(), top = (x, z) => Math.floor(x / 18) * 4096 + Math.floor(z / 18), crown = (x, z, q) => { const k = top(x, z); (tops.get(k) || tops.set(k, []).get(k)).push([x, z, q]); };
  const room = (x, z, q) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const c of tops.get(top(x + i * 18, z + j * 18)) || []) if (hyp(c[0] - x, c[1] - z) <= (c[2] + q) * 0.72) return false; return true; };
  // ----- fixed points first -----
  for (const l of lamps) claim(l.x, l.z, 0.45);
  for (const g of city.signals) for (const a of g.into) { const q = a.path.at(a.len - a.t1 - 1.2, a.e.w / 2 + 0.6); claim(q.x, q.z, 0.6); }
  claim(...CLOCK, 5); // the clock tower and its steps
  const fronts = city.fronts().map((f) => { const c = Math.cos(f.yaw), s = Math.sin(f.yaw), q = city.nearest(f.x + s, f.z + c, 40), P = (o, d) => [f.x + c * o + s * d, f.z - s * o + c * d]; return { f, P, deep: q ? q.d - q.e.w / 2 + 1 : 0, own: f.used }; });
  for (const q of fronts) { claim(...q.P(0, 0.7), q.own ? 1.5 : 0.75); if (q.own) claim(...q.P(0, 2.6), 1.1); }
  const add = (n, x, z, yaw, q, o = {}) => { claim(x, z, q); L.props.push({ n, x, z, yaw, ...o }); return true; };
  const sides = [];
  for (const e of city.edges) for (const side of [1, -1]) { const w = city.walkable(e, side); if (w) sides.push({ e, side, w }); }
  // a place beside the road: `off` metres in from the kerb, facing the road
  const spot = (s, t, off) => { const q = s.e.path.at(t, s.side * (s.e.w / 2 + off)); return { x: q.x, z: q.z, yaw: Math.atan2(-q.fz * s.side, q.fx * s.side), fx: q.fx, fz: q.fz }; };
  const flat = (q, a, b) => [[a, b], [-a, b], [a, -b], [-a, -b]].every(([u, v]) => !dry(at(q.x + q.fx * u + Math.sin(q.yaw) * v, q.z + q.fz * u + Math.cos(q.yaw) * v)));
  // ----- street-name boards and road signs -----
  const boards = [];
  for (const { e, side, w } of sides) for (const end of [0, 1]) {
    const n = end ? e.b : e.a; if (e.n < 0 || city.at[n].length < 3) continue;
    const q = spot({ e, side }, end ? w[1] - 0.4 : w[0] + 0.4, 0.5); if (boards.some((b) => hyp(b.x - q.x, b.z - q.z) < (b.n === e.n ? 38 : 5)) || !free(q.x, q.z, 0.75) || at(q.x, q.z) !== 2) continue;
    claim(q.x, q.z, 0.75); boards.push({ x: q.x, z: q.z, n: e.n }); L.names.push({ x: q.x, z: q.z, yaw: Math.atan2(q.fz, -q.fx), n: e.n });
  }
  const sign = (s, t, k) => { const q = spot(s, t, 0.42); if (!free(q.x, q.z, 0.3) || at(q.x, q.z) !== 2) return; claim(q.x, q.z, 0.3); const back = s.e.k && s.side < 0 ? -1 : 1; L.signs.push({ x: q.x, z: q.z, k, yaw: Math.atan2(-q.fx * back, -q.fz * back) }); };
  for (const s of sides) {
    const { e, side, w } = s, len = w[1] - w[0], fwd = !(e.k && side < 0), n = fwd ? e.b : e.a, sig = city.signals.some((g) => g.n === n); // the end this side's traffic drives towards
    if (!sig && !e.r && city.at[n].some((q) => q.r) && city.at[n].length > 2) sign(s, fwd ? w[1] - 1.4 : w[0] + 1.4, 'stop');
    if (len > 60 && e.r && r() < 0.5) sign(s, w[0] + len * (0.25 + r() * 0.2), 'speed');
    if (len > 40 && e.r && r() < 0.6) sign(s, w[0] + len * (0.55 + r() * 0.2), 'nopark');
    if (len > 30 && !e.r && r() < 0.5) sign(s, w[0] + len * 0.5, 'park');
    if (sig && len > 45 && r() < 0.6) sign(s, fwd ? w[1] - 22 : w[0] + 22, 'zebra');
    if (len > 90 && e.r && r() < 0.5) { const q = spot(s, w[0] + len * 0.72, 3.4); if (free(q.x, q.z, 1.5) && flat(q, 1.6, 0.6)) { claim(q.x, q.z, 1.5, 2); L.signs.push({ x: q.x, z: q.z, k: 'guide', v: Math.floor(r() * 3), yaw: Math.atan2(-q.fx * (fwd ? 1 : -1), -q.fz * (fwd ? 1 : -1)) }); } }
  }
  // ----- electricity: poles down one side of the smaller streets, strung together -----
  for (const e of city.edges) {
    const a = sides.find((s) => s.e === e && s.side === 1), b = sides.find((s) => s.e === e && s.side === -1), s = (e.i % 2 ? a : b) || a || b; if (!s || (e.r && e.i % 3)) continue;
    let last = null, n = 0;
    for (let t = s.w[0] + 7; t < s.w[1] - 3; ) {
      let q = null; for (const d of [0, 1.5, -1.5, 3, 4.5]) { const p = spot(s, t + d, 0.42); if (t + d < s.w[1] - 1 && at(p.x, p.z) === 2 && free(p.x, p.z, 0.35)) { q = p; break; } }
      if (q) { claim(q.x, q.z, 0.3); const p = { x: q.x, z: q.z, yaw: q.yaw }; L.poles.push(p); if (last) L.spans.push([last, p]); last = p; n++; }
      t += 31 + r() * 5;
    }
  }
  const ends = new Map(), link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) (ends.get(p) || ends.set(p, []).get(p)).push(q); };
  for (const [a, b] of L.spans) link(a, b);
  for (const p of L.poles) { // across junctions
    if ((ends.get(p) || []).length > 1) continue; let o = null, d = 44; for (const q of L.poles) { const l = hyp(q.x - p.x, q.z - p.z); if (l > 9 && l < d && !(ends.get(p) || []).includes(q)) (o = q), (d = l); }
    if (!o) continue; let ok = true; for (let i = 1; i < 12; i++) if (at(p.x + ((o.x - p.x) * i) / 12, p.z + ((o.z - p.z) * i) / 12) === 5) ok = false;
    if (ok) L.spans.push([p, o]), link(p, o);
  }
  // transformers on twin poles, set back from the street
  let tx = 0; for (const s of sides) { if (tx > 26 || r() < 0.72) continue; const q = spot(s, s.w[0] + (s.w[1] - s.w[0]) * (0.3 + r() * 0.4), 3.6); if (!flat(q, 1.9, 0.8) || !free(q.x, q.z, 1.7) || L.props.some((p) => p.n === 'poletx' && hyp(p.x - q.x, p.z - q.z) < 160)) continue; add('poletx', q.x, q.z, q.yaw, 1.7); tx++; const o = L.poles.map((p) => [hyp(p.x - q.x, p.z - q.z), p]).sort((a, b) => a[0] - b[0])[0]; if (o && o[0] < 40) L.spans.push([o[1], { x: q.x, z: q.z, yaw: q.yaw }]); }
  // ----- bus stops -----
  for (const s of sides) { if (!s.e.r || s.w[1] - s.w[0] < 38 || r() < 0.45) continue; const q = spot(s, (s.w[0] + s.w[1]) / 2, 3.2); if (L.props.some((p) => p.n === 'busstop' && hyp(p.x - q.x, p.z - q.z) < 170) || !flat(q, 2.4, 1.1) || !free(q.x, q.z, 2.1)) continue; add('busstop', q.x, q.z, q.yaw, 2.3); }
  // ----- in front of the shops -----
  const TINT = ['red', 'blue', 'green'], big = (q) => q.deep > 4.4;
  const seat = (P, o, d, n, c, yaw) => { const k = n, chair = r() < 0.35; for (let i = 0; i < k; i++) { const a = yaw + 0.5 + (i * 6.283) / k, x = P(o, d)[0] + Math.sin(a) * 0.68, z = P(o, d)[1] + Math.cos(a) * 0.68; L.props.push({ n: chair ? 'chair' : 'stool', c, x, z, yaw: a + Math.PI, seat: 1 }); } };
  for (const [i, q] of fronts.entries()) {
    const { P, f } = q, t = r(), c = TINT[Math.floor(r() * 3)], shop = i % 7;
    if (q.own) continue;
    // kopitiam: tables under the five-foot way, and outside where the pavement is wide
    if (shop === 0 ? t < 0.55 : t < 0.03) {
      for (const [o, d] of [[1.15, -1.15], [-1.15, -1.15], ...(big(q) ? [[1.3, 1.35], [-1.3, 1.35]] : [])]) { const [x, z] = P(o, d); if (d > 0 ? !free(x, z, 0.9) || !ring(x, z, 0.9, dry) : at(x, z) !== 5) continue; add('table', x, z, r() * 6, 0.9, { y5: d < 0 }); seat(P, o, d, 3 + Math.floor(r() * 2), c, f.yaw + r()); }
      if (big(q)) { const [x, z] = P(2.6, 1.0); if (free(x, z, 0.5) && ring(x, z, 0.5, dry)) add('gas', x, z, r() * 6, 0.3, { c: r() < 0.5 ? 'green' : 'yellow' }); }
    } else if (t < 0.2 && big(q)) { const [x, z] = P(0, 1.5); if (free(x, z, 1.0) && ring(x, z, 1.1, dry)) add('stall' + Math.floor(r() * 2), x, z, f.yaw, 1.15, { c: ['red', 'blue', 'green', 'yellow'][Math.floor(r() * 4)] }); }
    else if (t < 0.26) { const [x, z] = P(1.9, 0.42); if (free(x, z, 0.5) && ![1, 3, 5].includes(at(x, z)) && q.deep > 3) add('newsstand', x, z, f.yaw, 0.65, { c: 'blue' }); }
    else if (t < 0.36) { const [x, z] = P(-1.9, 0.5); if (free(x, z, 0.45) && ![1, 3].includes(at(x, z)) && q.deep > 2.6) add('crates', x, z, f.yaw + r() * 0.3, 0.55, { c }); }
    else if (t < 0.41) { const [x, z] = P(2.35, 0.55); if (free(x, z, 0.4) && ![1, 3].includes(at(x, z)) && q.deep > 2.8) add('shrine', x, z, f.yaw, 0.45); }
    else if (t < 0.5 && q.deep > 3.4) for (let k = 0; k < 3; k++) { const [x, z] = P(-1 + k * 0.85, 1.15); if (free(x, z, 0.32) && ![1, 3, 5].includes(at(x, z))) add('kapcai', x, z, f.yaw + 0.25, 0.38, { c: ['red', 'blue', 'black', 'silver'][Math.floor(r() * 4)] }); }
    else if (t < 0.55 && q.deep > 2.7) { const [x, z] = P(1.5, 0.35); if (free(x, z, 0.4) && ![1, 3, 5].includes(at(x, z))) add('bicycle', x, z, f.yaw + 1.57, 0.55, { c: r() < 0.5 ? 'green' : 'black' }); }
    if (r() < 0.42) for (const o of r() < 0.4 ? [2.25, 1.75] : [r() < 0.5 ? 2.2 : -2.2]) { const [x, z] = P(o, 0.42); if (free(x, z, 0.22) && ![1, 3, 5].includes(at(x, z))) { claim(x, z, 0.28); L.trees.push({ n: r() < 0.6 ? 'pot0' : 'pot1', x, z, s: 0.8 + r() * 0.45, yaw: r() * 6.3, pot: 1 }); } }
    if (r() < 0.05 && f.b.l > 1) L.props.push({ n: 'dish', x: P(1.2, 0.02)[0], z: P(1.2, 0.02)[1], y: 4.6 + 3.7 * Math.floor(r() * (f.b.l - 1)), yaw: f.yaw + (r() - 0.5) * 0.8, still: 1 });
  }
  // hawker corners: a row of stalls with tables in front, on open ground beside the road
  const courts = [];
  for (const s of sides) for (let t = s.w[0] + 12; t < s.w[1] - 12 && courts.length < 26; t += 9) {
    const q = spot(s, t, 9.2); if (courts.some((c) => hyp(c.x - q.x, c.z - q.z) < 85)) continue;
    const C = Math.cos(q.yaw), S = Math.sin(q.yaw), P = (o, d) => [q.x + C * o + S * d, q.z - S * o + C * d]; let ok = true;
    for (let o = -7; o <= 7 && ok; o += 1.4) for (let d = -2; d <= 6.2 && ok; d += 1.4) { const [x, z] = P(o, d); ok = [0, 4].includes(at(x, z)) && free(x, z, 0.5); }
    if (!ok) continue; courts.push(q);
    for (let i = 0; i < 4; i++) { const [x, z] = P(-4.8 + i * 3.2, 0); add('stall' + Math.floor(r() * 2), x, z, q.yaw + (r() - 0.5) * 0.12, 1.4, { c: ['red', 'blue', 'green', 'yellow'][Math.floor(r() * 4)] }); if (r() < 0.6) { const [u, v] = P(-3.2 + i * 3.2, -0.8); if (free(u, v, 0.25)) add('gas', u, v, r() * 6, 0.25, { c: r() < 0.5 ? 'green' : 'yellow' }); } }
    const c = TINT[Math.floor(r() * 3)]; for (const d of [2.9, 5.3]) for (let i = 0; i < 4; i++) { const o = -4.6 + i * 3.05 + (r() - 0.5) * 0.5, [x, z] = P(o, d + (r() - 0.5) * 0.3); if (r() < 0.12) continue; add('table', x, z, r() * 6, 1.05); seat(P, o, d, 3 + Math.floor(r() * 2), c, r() * 6); }
  }
  L.courts = courts;
  // rows of kapcai in some of the kerbside bays
  for (const [i, b] of bays.entries()) if (i % 9 === 4) { L.taken.add(b.key); const s = Math.sin(b.yaw), c = Math.cos(b.yaw), n = 4 + Math.floor(r() * 3); for (let k = 0; k < n; k++) L.props.push({ n: 'kapcai', x: b.x + s * (k - (n - 1) / 2) * 0.82, z: b.z + c * (k - (n - 1) / 2) * 0.82, y: 0, yaw: b.yaw - 1.57 + (r() - 0.5) * 0.2, c: ['red', 'blue', 'black', 'silver', 'green'][Math.floor(r() * 5)] }); }
  // ----- along the kerb: small things only, so the path behind stays clear -----
  for (const s of sides) for (let t = s.w[0] + 4 + r() * 4; t < s.w[1] - 3; t += 8 + r() * 13) {
    const q = spot(s, t, 0.48), k = r(); if (at(q.x, q.z) !== 2 || !free(q.x, q.z, 0.4)) continue;
    if (k < 0.24) add('bin', q.x, q.z, q.yaw + (r() - 0.5) * 0.3, 0.36); else if (k < 0.34) add('binsteel', q.x, q.z, q.yaw, 0.5); else if (k < 0.42) add('hydrant', q.x, q.z, q.yaw, 0.35);
    else if (k < 0.54) for (let i = 0; i < 4; i++) { const p = spot(s, t + i * 1.5, 0.36); if (t + i * 1.5 < s.w[1] && free(p.x, p.z, 0.2) && at(p.x, p.z) === 2) add('bollard', p.x, p.z, 0, 0.15); }
    else if (k < 0.62) add('utilbox', q.x, q.z, q.yaw + Math.PI, 0.55); else if (k < 0.70) { add('trashbag', q.x, q.z, r() * 6, 0.35); if (r() < 0.6) { const p = spot(s, t + 0.7, 0.5); if (free(p.x, p.z, 0.3) && at(p.x, p.z) === 2) add('trashbag', p.x, p.z, r() * 6, 0.35); } }
    else if (k < 0.74 && s.e.w < 11) for (let i = 0; i < 3; i++) { const p = spot(s, t + i * 1.6, -0.45); L.props.push({ n: 'cone', x: p.x, z: p.z, y: 0, yaw: r() }); }
    else if (k < 0.92) { const p = spot(s, t, 2.55); if (free(p.x, p.z, 0.95) && flat(p, 1, 0.5)) { add('planter', p.x, p.z, p.yaw, 0.95, { plant: r() < 0.35 ? 'boug0' : 'bush0' }); } }
  }
  // ----- drains with slab covers behind the pavement -----
  for (const s of sides) { let run = []; const push = () => { if (run.length > 2) L.drains.push(run); run = []; }; for (let t = s.w[0]; t <= s.w[1]; t += 2) { const a = spot(s, t, 2.12), b = spot(s, t, 2.6), ok = [a, b].every((p) => [0, 2, 4].includes(at(p.x, p.z))); if (ok) run.push([a.x, a.z, b.x, b.z, t]); else push(); } push(); }
  // ----- trees -----
  const plant = (n, x, z, o = {}) => {
    const [R, q] = TREES[n], s = o.s || 0.86 + r() * 0.3; if (dry(at(x, z)) || !free(x, z, q) || !ring(x, z, R * s, wall, 12) || !ring(x, z, R * s * 0.55, wall, 8) || (!o.kerb && !ring(x, z, 0.9, (v) => v === 1 || v === 3)) || !room(x, z, R * s * (o.tight || 1))) return false;
    claim(x, z, q * 0.8); crown(x, z, R * s * (o.tight || 1)); L.trees.push({ n, x, z, s, yaw: r() * 6.3, ...o }); return true;
  };
  const best = (list, x, z, o) => list.some((n) => plant(n, x, z, o));
  // round the greens: rain trees shoulder to shoulder, as on the Padang
  for (const g of city.green) {
    const p = g.o, area = Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2; if (area < 500) continue;
    let d = 6; p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = hyp(b[0] - a[0], b[1] - a[1]); for (; d < l; d += area > 6000 ? 26 : 13) { const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; for (const sg of [1, -1]) { const x = a[0] + u[0] * d - u[1] * 6 * sg, z = a[1] + u[1] * d + u[0] * 6 * sg; if (at(x, z) === 4) { best(area > 2500 ? ['rain0', 'rain1', 'flame0', 'angsana1'] : ['flame0', 'angsana1', 'frang0'], x, z); break; } } } d -= l; if (d < 0) d = 0; });
    // hibiscus hedge with gaps
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = hyp(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; for (let t = 1.2; t < l - 1; t += 1.95) { if (Math.floor((t + i * 7) / 17) % 3 === 0) continue; for (const sg of [1, -1]) { const x = a[0] + u[0] * t - u[1] * 1.1 * sg, z = a[1] + u[1] * t + u[0] * 1.1 * sg; if (at(x, z) === 4 && ring(x, z, 0.7, dry, 6) && free(x, z, 0.5)) { claim(x, z, 0.5); L.trees.push({ n: 'hedge0', x, z, s: 0.95 + r() * 0.12, yaw: Math.atan2(-u[1], u[0]), soft: 1 }); break; } } } });
  }
  // the station forecourt
  for (let i = 0; i < 26; i++) { const a = 1.16 + (i - 13) * 0.115, d = 44 + (i % 3) * 17; best(i % 2 ? ['royal0'] : ['royal0', 'frang0'], STATION[0] + Math.sin(a) * d, STATION[1] + Math.cos(a) * d); }
  // the river: coconuts and bananas lean over the water
  for (const g of city.river) g.o.forEach((a, i) => { const b = g.o[(i + 1) % g.o.length], l = hyp(b[0] - a[0], b[1] - a[1]); if (l < 2) return; for (let t = r() * 5; t < l; t += 4.5 + r() * 5) for (const sg of [1, -1]) { const w = 2.6 + r() * 5, x = a[0] + ((b[0] - a[0]) * t - (b[1] - a[1]) * w * sg) / l, z = a[1] + ((b[1] - a[1]) * t + (b[0] - a[0]) * w * sg) / l; if (![0, 4, 2].includes(at(x, z)) || (at(x, z) === 2 && r() < 0.7)) continue; const k = r(); best(k < 0.3 ? ['coco0', 'coco1'] : k < 0.45 ? ['banana0'] : k < 0.62 ? ['rain1', 'angsana0', 'coco1'] : k < 0.78 ? ['flame0', 'angsana1'] : ['bush0'], x, z, { tight: 0.8 }); } });
  // the streets: big crowns where there is sky, slim ones where there is not
  for (const s of sides) for (let t = s.w[0] + 6 + r() * 6; t < s.w[1] - 5; t += 11 + r() * 9) {
    const q = spot(s, t, 3.6 + r()), k = r(), kind = s.e.i % 4, x = q.x, z = q.z; if (r() < 0.14) continue;
    const ok = best(kind === 0 ? ['rain1', 'angsana0', 'angsana1', 'frang0'] : kind === 1 ? ['flame0', 'angsana1', 'royal0', 'frang0'] : kind === 2 ? ['angsana0', 'royal0', 'frang0'] : [k < 0.5 ? 'royal0' : 'angsana0', 'angsana1', 'boug0'], x, z);
    if (!ok && s.e.r) { const p = spot(s, t, 0.5); if (at(p.x, p.z) === 2 && room(p.x, p.z, 3)) plant(k < 0.6 ? 'royal0' : 'angsana1', p.x, p.z, { s: k < 0.6 ? 0.72 : 0.78, kerb: 1 }); }
  }
  // gardens and back yards
  const { x0, x1, z0, z1 } = city.box;
  for (let i = 0; i < 15000; i++) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), s = at(x, z), k = r(); if (s !== 0 && s !== 4) continue; if (PADANG(x, z) && s === 4) continue;
    if (s === 0 && r() * 0.9 + 0.1 > green.at(x, z)) continue;
    best(k < 0.22 ? ['angsana0', 'angsana1'] : k < 0.36 ? ['flame0', 'frang0'] : k < 0.5 ? ['coco0', 'coco1'] : k < 0.64 ? ['banana0'] : k < 0.72 ? ['rain0', 'rain1'] : k < 0.8 ? ['royal0'] : k < 0.88 ? ['boug0'] : ['bush0'], x, z, { tight: 0.9 });
  }
  for (const t of L.trees) if (!t.pot && !t.soft && at(t.x, t.z) === 2 && !['bush0', 'boug0', 'banana0'].includes(t.n)) L.pits.push([t.x, t.z, t.kerb ? 0.42 : 0.75]);
  return L;
}
