// The Ipoh map as the game sees it: surfaces, traffic lanes (driving on the left), pavements, signals and routes.
// x is east, z is south. No three.js in here, so it can be tested without a browser.
export const CURB = 0.15, WATER = -3.4, BED = -6;
export const SURF = { ground: 0, road: 1, walk: 2, water: 3, green: 4, building: 5 };
const hyp = Math.hypot;
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const inRing = (p, x, z) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
export const inPoly = (e, x, z) => inRing(e.o, x, z) && !e.h.some((h) => inRing(h, x, z));
// a polyline that can be sampled by distance
export class Path {
  constructor(p) {
    this.p = p;
    this.d = [0];
    for (let i = 1; i < p.length; i++) this.d.push(this.d[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    this.len = this.d[p.length - 1];
  }
  at(s, left = 0) {
    const { p, d } = this;
    let i = 1;
    while (i < p.length - 1 && d[i] < s) i++;
    const L = d[i] - d[i - 1] || 1, t = (s - d[i - 1]) / L, fx = (p[i][0] - p[i - 1][0]) / L, fz = (p[i][1] - p[i - 1][1]) / L;
    return { x: p[i - 1][0] + fx * L * t + fz * left, z: p[i - 1][1] + fz * L * t - fx * left, fx, fz };
  }
  // nearest place on the line: distance along it, distance from it, and which side (+ is left)
  near(x, z) {
    let b = null;
    for (let i = 1; i < this.p.length; i++) {
      const [ax, az] = this.p[i - 1], dx = this.p[i][0] - ax, dz = this.p[i][1] - az, L2 = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / L2));
      const D = hyp(x - ax - dx * t, z - az - dz * t);
      if (!b || D < b.d) b = { d: D, s: this.d[i - 1] + Math.sqrt(L2) * t, left: (x - ax) * dz - (z - az) * dx > 0 ? 1 : -1 };
    }
    return b;
  }
}
export class City {
  constructor(data) {
    Object.assign(this, data);
    this.arcs = [];
    this.out = this.nodes.map(() => []);
    this.at = this.nodes.map(() => []);
    this.edges.forEach((e, i) => {
      e.i = i;
      e.path = new Path(e.p);
      this.at[e.a].push(e);
      this.at[e.b].push(e);
      const mk = (a, b, p, lanes, sgn) => {
        const arc = { id: this.arcs.length, a, b, e, path: p, lanes, two: !!e.k, sgn, len: p.len };
        this.arcs.push(arc);
        this.out[a].push(arc);
        return arc;
      };
      e.fw = mk(e.a, e.b, e.path, e.f, 1);
      e.bw = e.k ? mk(e.b, e.a, new Path([...e.p].reverse()), e.k, -1) : null;
      if (e.bw) [e.fw.twin, e.bw.twin] = [e.bw, e.fw];
    });
    // how far each road stops short of a junction, so queues and kerbs clear the crossing traffic
    this.edges.forEach((e) => {
      const cut = (n) => {
        const o = this.at[n].filter((q) => q !== e);
        return o.length < 2 ? 0 : Math.min(e.path.len * 0.4, Math.max(...o.map((q) => q.w / 2)) + 1.5);
      };
      e.ta = cut(e.a);
      e.tb = cut(e.b);
    });
    this.arcs.forEach((a) => {
      a.t0 = a.sgn > 0 ? a.e.ta : a.e.tb;
      a.t1 = a.sgn > 0 ? a.e.tb : a.e.ta;
    });
    // signals where at least four roads meet and one is a main road
    this.signals = [];
    this.nodes.forEach((p, n) => {
      const L = this.at[n];
      if (L.length < 4 || !L.some((e) => e.r) || this.signals.some((s) => hyp(s.x - p[0], s.z - p[1]) < 45)) return;
      const into = this.arcs.filter((a) => a.b === n && a.len > 14), f = (a) => a.path.at(a.len);
      if (into.length < 2) return;
      const r = f(into[0]), s = { n, x: p[0], z: p[1], into, off: (n * 7) % 32 };
      for (const a of into) {
        const q = f(a);
        a.sig = { s, g: Math.abs(q.fx * r.fx + q.fz * r.fz) > 0.7 ? 0 : 1 };
      }
      this.signals.push(s);
    });
    this.cells = new Map();
    this.edges.forEach((e) => {
      const seen = new Set();
      for (let s = 0; s <= e.path.len + 10; s += 10) {
        const q = e.path.at(Math.min(s, e.path.len)), k = this.cell(q.x, q.z);
        if (!seen.has(k)) (this.cells.get(k) || this.cells.set(k, []).get(k)).push(e), seen.add(k);
      }
    });
    this.raster();
  }
  cell(x, z) {
    return Math.floor(x / 50) + ',' + Math.floor(z / 50);
  }
  // roads within a square around a point
  around(x, z, r) {
    const o = new Set(), c = (v) => Math.floor(v / 50);
    for (let i = c(x - r); i <= c(x + r); i++) for (let j = c(z - r); j <= c(z + r); j++) for (const e of this.cells.get(i + ',' + j) || []) o.add(e);
    return [...o];
  }
  // one byte per square metre, filled by scanline
  raster() {
    const { x0, z0, x1, z1 } = this.box, W = (this.W = x1 - x0), H = (this.H = z1 - z0), m = (this.map = new Uint8Array(W * H));
    const fill = (rings, v, only) => {
      let lo = 1e9, hi = -1e9;
      for (const r of rings) for (const q of r) (lo = Math.min(lo, q[1])), (hi = Math.max(hi, q[1]));
      for (let j = Math.max(0, Math.floor(lo - z0)); j <= Math.min(H - 1, Math.ceil(hi - z0)); j++) {
        const z = j + 0.5 + z0, X = [];
        for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if (r[i][1] > z !== r[k][1] > z) X.push(((r[k][0] - r[i][0]) * (z - r[i][1])) / (r[k][1] - r[i][1]) + r[i][0]);
        X.sort((a, b) => a - b);
        for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.round(X[i] - x0)); x < Math.min(W, Math.round(X[i + 1] - x0)); x++) if (!only || only(m[j * W + x])) m[j * W + x] = v;
      }
    };
    const L = (l, v, o) => l.forEach((e) => fill([e.o, ...e.h], v, o));
    L(this.green, 4);
    L(this.river, 3);
    L(this.walk, 2);
    L(this.road, 1);
    this.buildings.forEach((b) => fill([b.p], 5, (q) => q === 0 || q === 4));
  }
  surface(x, z) {
    const i = Math.floor(x - this.box.x0), j = Math.floor(z - this.box.z0);
    return i < 0 || j < 0 || i >= this.W || j >= this.H ? 0 : this.map[j * this.W + i];
  }
  height(x, z) {
    const s = this.surface(x, z);
    return s === 1 ? 0 : s === 3 ? BED : CURB;
  }
  // ----- lanes; lane 0 is beside the kerb -----
  offset(arc, lane) {
    const { lw } = arc.e;
    return arc.two ? (arc.lanes - lane - 0.5) * lw : ((arc.lanes - 1) / 2 - lane) * lw;
  }
  lanePt(arc, lane, s) {
    return arc.path.at(s, this.offset(arc, lane));
  }
  // choices at the far end; u-turns only where the road runs out
  next(arc) {
    const l = this.out[arc.b].filter((a) => a !== arc.twin);
    return l.length ? l : arc.twin ? [arc.twin] : [];
  }
  light(arc, t) {
    if (!arc.sig) return 'g';
    const k = (t + arc.sig.s.off) % 32, g = arc.sig.g;
    return g === 0 ? (k < 12 ? 'g' : k < 15 ? 'a' : 'r') : k >= 16 && k < 28 ? 'g' : k >= 28 && k < 31 ? 'a' : 'r';
  }
  nearest(x, z, r = 120) {
    let b = null;
    for (const e of this.around(x, z, r)) {
      const q = e.path.near(x, z);
      if (!b || q.d < b.d) b = { ...q, e };
    }
    return b || (r < 1700 ? this.nearest(x, z, r * 3) : null);
  }
  // ----- pavements: one line along each side of each road -----
  side(e, side, s, off = 0) {
    return e.path.at(s, side * (e.w / 2 + 1.35 + off));
  }
  walkable(e, side) {
    const k = side > 0 ? 'wl' : 'wr';
    if (e[k] !== undefined) return e[k];
    const a = e.ta + 1, b = e.path.len - e.tb - 1;
    let ok = b - a > 6 && !e.rb;
    for (let s = a; ok && s <= b; s += 2) {
      const q = this.side(e, side, s);
      if (this.surface(q.x, q.z) !== 2) ok = false;
    }
    return (e[k] = ok ? [a, b] : null);
  }
  // where someone reaching the end of a pavement can carry on
  turns(e, side, end) {
    const n = end ? e.b : e.a, w = this.walkable(e, side), from = this.side(e, side, w[end ? 1 : 0]), o = [];
    for (const q of this.at[n]) for (const sd of [1, -1]) {
      if (q === e && sd === side) continue;
      const r = this.walkable(q, sd);
      if (!r) continue;
      const start = q.a === n, s = r[start ? 0 : 1], p = this.side(q, sd, s), d = hyp(p.x - from.x, p.z - from.z);
      if (d < 34) o.push({ e: q, side: sd, s, dir: start ? 1 : -1, x: p.x, z: p.z, d });
    }
    return o.sort((a, b) => a.d - b.d);
  }
  // nearest pavement line to a place
  pavement(x, z) {
    let b = null;
    for (const r of [60, 200]) {
      for (const e of this.around(x, z, r)) for (const side of [1, -1]) {
        const w = this.walkable(e, side);
        if (!w) continue;
        const s = Math.min(w[1], Math.max(w[0], e.path.near(x, z).s)), q = this.side(e, side, s), d = hyp(q.x - x, q.z - z);
        if (!b || d < b.d) b = { e, side, s, d, x: q.x, z: q.z, yaw: Math.atan2(q.fz * side, -q.fx * side) };
      }
      if (b) break;
    }
    return b;
  }
  // the edge of the road beside the nearest pavement, and which way traffic runs there
  kerb(x, z) {
    const b = this.pavement(x, z), H = b.e.w / 2 - 1.12, q = b.e.path.at(b.s, b.side * H), back = b.side < 0 && b.e.k ? Math.PI : 0;
    return { x: q.x, z: q.z, yaw: Math.atan2(q.fx, q.fz) + back, px: b.x, pz: b.z, e: b.e, side: b.side, s: b.s };
  }
  // a kerb a proper drive away from somewhere
  kerbFrom(from, lo = 180, hi = 520) {
    let q;
    for (let k = 0; k < 60; k++) {
      const e = this.edges[Math.floor(Math.random() * this.edges.length)], m = e.path.at(e.path.len / 2), d = hyp(m.x - from.x, m.z - from.z);
      if ((!this.walkable(e, 1) && !this.walkable(e, -1)) || d < lo || d > hi) continue;
      q = this.kerb(m.x, m.z);
      break;
    }
    return q || this.kerb(0, 0);
  }
  // every shop bay that faces a street: where its door is and which way it looks
  fronts() {
    if (this.fr) return this.fr;
    const o = (this.fr = []);
    for (const b of this.buildings) if (b.s === 0 && !b.w && b.p.length < 40) b.p.forEach((A, i) => {
      const B = b.p[(i + 1) % b.p.length], L = hyp(B[0] - A[0], B[1] - A[1]);
      if (L <= 4) return;
      const ux = (B[0] - A[0]) / L, uz = (B[1] - A[1]) / L, nx = uz, nz = -ux, q = this.nearest((A[0] + B[0]) / 2 + nx, (A[1] + B[1]) / 2 + nz, 40);
      if (!q || q.d - q.e.w / 2 >= 9.5) return;
      const n = Math.max(1, Math.round(L / 5.6));
      for (let k = 0; k < n; k++) {
        const s = ((k + 0.5) * L) / n, x = A[0] + ux * s, z = A[1] + uz * s;
        if (this.surface(x + nx * 1.2, z + nz * 1.2) !== 5) o.push({ b, i, k, x: x + nx * 0.2, z: z + nz * 0.2, yaw: Math.atan2(nx, nz) });
      }
    });
    return o;
  }
  front(x, z) {
    const f = this.fronts().filter((q) => !q.used).reduce((a, b) => (hyp(b.x - x, b.z - z) < hyp(a.x - x, a.z - z) ? b : a));
    f.used = true;
    return f;
  }
  // ----- the way from one place to another, along the legal direction of each road -----
  route(from, to) {
    const A = this.nearest(from.x, from.z), B = this.nearest(to.x, to.z), ends = [[from.x, from.z], [to.x, to.z]];
    if (!A || !B || hyp(from.x - to.x, from.z - to.z) < 25) return ends;
    const D = new Float64Array(this.nodes.length).fill(Infinity), prev = new Array(D.length).fill(null), done = new Uint8Array(D.length), a = A.e, b = B.e;
    if (a === b && (a.k || B.s >= A.s)) return [ends[0], ...this.cut(a.path, A.s, B.s), ends[1]];
    D[a.b] = a.path.len - A.s;
    if (a.k) D[a.a] = A.s;
    for (;;) {
      let n = -1;
      for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < Infinity && (n < 0 || D[i] < D[n])) n = i;
      if (n < 0) break;
      done[n] = 1;
      for (const q of this.out[n]) if (D[n] + q.len < D[q.b]) (D[q.b] = D[n] + q.len), (prev[q.b] = q);
    }
    let end = b.a;
    if (b.k && D[b.b] + b.path.len - B.s < D[b.a] + B.s) end = b.b;
    const mid = [];
    for (let n = end; prev[n]; n = prev[n].a) mid.unshift(...prev[n].path.p);
    const first = mid.length ? mid[0] : this.nodes[end], out = hyp(first[0] - this.nodes[a.b][0], first[1] - this.nodes[a.b][1]) < 0.1 ? this.cut(a.path, A.s, a.path.len) : this.cut(a.path, A.s, 0);
    return [ends[0], ...out, ...mid, ...(end === b.a ? this.cut(b.path, 0, B.s) : this.cut(b.path, b.path.len, B.s)), ends[1]];
  }
  cut(path, s0, s1) {
    const lo = Math.min(s0, s1), hi = Math.max(s0, s1), q = (s) => { const p = path.at(s); return [p.x, p.z]; }, m = path.p.filter((_, i) => path.d[i] > lo && path.d[i] < hi);
    return s0 <= s1 ? [q(s0), ...m, q(s1)] : [q(s0), ...m.reverse(), q(s1)];
  }
  street(x, z) {
    const q = this.nearest(x, z);
    return q && q.d < 40 && q.e.n >= 0 ? this.names[q.e.n] : '';
  }
}
export let city = null;
export const setCity = (d) => (city = new City(d));
export const length = (r) => r.reduce((s, q, i) => (i ? s + hyp(q[0] - r[i - 1][0], q[1] - r[i - 1][1]) : 0), 0);
