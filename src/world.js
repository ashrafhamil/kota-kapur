// Builds Ipoh from the compiled map: roads and markings, pavements, the Kinta river, shophouses, trees, lamps, signals and the limestone hills.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { city, CURB, WATER, BED, rng } from './city.js';
import * as M from './materials.js';
import { CityLight } from './bake.js';
import { Mesher, building, facadeMaterial, signMaterial } from './facades.js';
const V3 = THREE.Vector3,
  _m = new THREE.Matrix4(),
  UP = new V3(0, 1, 0);
const mtx = (x, y, z, yaw = 0, s = 1) => new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), new V3(s, s, s));
// Instancing with our own culling + LOD: one draw per distinct shape, however many copies are on screen.
class Batch {
  constructor(mat, shadow = true) {
    this.mat = mat;
    this.geos = [];
    this.inst = [];
    this.shadow = shadow;
  }
  geo(g) {
    g.computeBoundingSphere();
    this.geos.push(g);
    return this.geos.length - 1;
  }
  add(hi, lo, m, col, lodD = 95, maxD = 1e9) {
    const s = this.geos[hi].boundingSphere,
      c = s.center.clone().applyMatrix4(m),
      e = { hi, lo, m, col, lodD, maxD, x: m.elements[12], z: m.elements[14], c, r: s.radius * m.getMaxScaleOnAxis() };
    this.inst.push(e);
    return e;
  }
  build(scene) {
    const n = this.geos.map(() => 0);
    for (const e of this.inst) {
      n[e.hi]++;
      if (e.lo != null && e.lo !== e.hi) n[e.lo]++;
    }
    this.ims = this.geos.map((g, i) => {
      const m = new THREE.InstancedMesh(g, this.mat, Math.max(1, n[i]));
      m.count = 0;
      m.castShadow = this.shadow;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (this.inst[0]?.col) {
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n[i]) * 3), 3);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
      scene.add(m);
      return m;
    });
  }
  cull(cam, planes, shR, far = 1) {
    for (const m of this.ims) m.count = 0;
    const cx = cam.x,
      cz = cam.z;
    for (const e of this.inst) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - cx, e.z - cz) / far;
      if (d > e.maxD) continue;
      const c = e.c,
        r = e.r + 5;
      let vis = this.shadow && d * far < shR + e.r;
      if (!vis) {
        vis = true;
        for (const p of planes)
          if (p.normal.x * c.x + p.normal.y * c.y + p.normal.z * c.z + p.constant < -r) {
            vis = false;
            break;
          }
      }
      if (!vis) continue;
      const m = this.ims[d < e.lodD ? e.hi : (e.lo ?? e.hi)],
        i = m.count++;
      m.instanceMatrix.array.set(e.m.elements, i * 16);
      if (e.col) {
        const k = m.instanceColor.array,
          q = i * 3;
        k[q] = e.col.x;
        k[q + 1] = e.col.y;
        k[q + 2] = e.col.z;
      }
    }
    for (const m of this.ims) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      const u = (a, n) => {
        a.clearUpdateRanges();
        a.addUpdateRange(0, m.count * n);
        a.needsUpdate = true;
      };
      u(m.instanceMatrix, 16);
      if (m.instanceColor) u(m.instanceColor, 3);
    }
  }
  kill(e) {
    e.dead = true;
  }
}
const norm = (g) => {
  const o = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'color']) {
    let a = g.attributes[k];
    if (!a) {
      const n = g.attributes.position.count,
        s = k === 'uv' ? 2 : 3;
      a = new THREE.BufferAttribute(new Float32Array(n * s).fill(k === 'color' ? 1 : 0), s);
    } else if (k === 'color') {
      const n = a.count,
        f = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      a = new THREE.BufferAttribute(f, 3);
    }
    o.setAttribute(k, a);
  }
  o.setIndex(g.index);
  return o;
};
// flat quads just above the road, for wear and decals
const flatQuads = () => {
  const p = [], uv = [], ix = [], f = [];
  return {
    // four corners on the map; u runs from the first edge to the opposite one, v along it; f0 and f1 are the strength at either end
    quad(a, b, c, d, u0, u1, v0, v1, f0 = 1, f1 = 1) {
      const k = p.length / 3;
      for (const q of [a, b, c, d]) p.push(q[0], 0.011, q[1]);
      uv.push(u0, v0, u0, v1, u1, v1, u1, v0);
      f.push(f0, f1, f1, f0);
      (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? ix.push(k, k + 2, k + 1, k, k + 3, k + 2) : ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('fade', new THREE.Float32BufferAttribute(f, 1));
      g.setIndex(ix);
      return g;
    },
  };
};
const STATION = { x: -567, z: -72, yaw: 1.16 };
const CH = 160; // size of one square of merged city geometry
export class World {
  constructor(scene, R, phys) {
    Object.assign(this, { scene, R, phys, buildings: [], seats: [], knock: new Map(), debris: [], fountains: [], near: [], batches: [], lamps: [], bays: [], t: 0 });
  }
  fixed(desc) {
    return this.phys.createCollider(desc.setFriction(0.9));
  }
  mesh(g, m, shadow = false) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = shadow;
    o.receiveShadow = true;
    this.scene.add(o);
    return o;
  }
  async build(A) {
    this.placeLamps();
    this.surfaces();
    this.banks();
    this.markings();
    this.town();
    this.props(A);
    this.nature(A);
    this.landmarks();
    this.beyond();
    for (const b of this.batches) b.build(this.scene);
    this.lighting();
  }
  // ----- lamp pools, sky openness and long sun shadows for the whole map -----
  lighting() {
    const crowns = this.batches.filter((b) => b.mat.customProgramCacheKey?.() === 'leaf').flatMap((b) => b.inst.filter((e) => e.r > 1.2).map((e) => ({ x: e.c.x, z: e.c.z, y: e.c.y, r: e.r * 0.8 })));
    this.light = new CityLight(this.lamps, crowns, city.fronts().filter((_, i) => i % 3));
    M.setCityLight(this.light, city.box);
    // a soft halo round every lamp head
    const p = [], c = [];
    for (const l of this.lamps) p.push(l.x + Math.sin(l.yaw) * 1.7, CURB + 6.85, l.z + Math.cos(l.yaw) * 1.7), c.push(...(l.led ? [0.8, 0.9, 1] : [1, 0.62, 0.3]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const o = (this.halos = new THREE.Points(g, M.haloMaterial()));
    o.frustumCulled = false;
    this.scene.add(o);
  }
  // ----- flat surfaces -----
  surfaces() {
    const all = { p: [], i: [] };
    const sheet = (list, y, mat) => {
      const p = [], ix = [];
      for (const e of list) {
        const V = (r) => r.map((q) => new THREE.Vector2(q[0], q[1])), F = THREE.ShapeUtils.triangulateShape(V(e.o), e.h.map(V)), pts = [e.o, ...e.h].flat(), k = p.length / 3;
        for (const q of pts) p.push(q[0], y, q[1]);
        for (const [a, b, c] of F) {
          const cw = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
          cw > 0 ? ix.push(k + a, k + c, k + b) : ix.push(k + a, k + b, k + c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
      g.setIndex(ix);
      if (mat) this.mesh(g, mat).renderOrder = 1; // after the buildings, which hide most of it
      if (y > BED + 0.1) {
        const k = all.p.length / 3;
        for (const v of p) all.p.push(v);
        for (const v of ix) all.i.push(v + k);
      }
    };
    sheet(city.road, 0, M.roadMaterial());
    sheet(city.walk, CURB, M.pavingMaterial());
    sheet(city.lane, CURB, M.yardMaterial('lane'));
    sheet(city.ground, CURB, M.yardMaterial('yard'));
    sheet(city.green, CURB, M.yardMaterial('green'));
    const { x0, x1, z0, z1 } = city.box, w = this.mesh(new THREE.PlaneGeometry(x1 - x0 + 2400, z1 - z0 + 2400).rotateX(-Math.PI / 2), M.waterMaterial());
    w.renderOrder = 1;
    w.position.set((x0 + x1) / 2, WATER, (z0 + z1) / 2);
    this.fixed(this.R.ColliderDesc.cuboid((x1 - x0) / 2, 1, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, BED - 1, (z0 + z1) / 2));
    this.fixed(this.R.ColliderDesc.trimesh(new Float32Array(all.p), new Uint32Array(all.i)));
    // the edge of the playable city
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, X = (x1 - x0) / 2, Z = (z1 - z0) / 2;
    for (const [x, z, a, b] of [[x0 - 1, cz, 1, Z], [x1 + 1, cz, 1, Z], [cx, z0 - 1, X, 1], [cx, z1 + 1, X, 1]]) this.fixed(this.R.ColliderDesc.cuboid(a, 80, b).setTranslation(x, 0, z));
  }
  // kerb faces, river walls and parapets
  banks() {
    this.wear = flatQuads();
    const kerb = new Mesher(), wall = new Mesher(), phys = { p: [], i: [] }, W = [1, 1, 1];
    const each = (list, f) => list.forEach((e) => [e.o, ...e.h].forEach((r) => r.forEach((a, i) => {
      const b = r[(i + 1) % r.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 0.05) f(a, b, L, (b[1] - a[1]) / L, -(b[0] - a[0]) / L);
    })));
    const side = (q, sx, sz, d) => city.surface(q[0] + sx * d, q[1] + sz * d);
    each(city.road, (a, b, L, nx, nz) => {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (side(m, nx, nz, 0.8) === 3) return;
      // seen from the road, so the face points back at it
      // main roads have the black and white painted kerb; the rest is bare concrete with a stone edge on top
      const main = city.nearest(m[0], m[1], 14)?.e.r, n = main ? Math.max(1, Math.round(L / 1.2)) : 1, y = CURB + 0.004;
      for (let k = 0; k < n; k++) {
        const s = k / n, t = (k + 1) / n, A = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], B = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], c = main ? (Math.floor((A[0] + A[1]) / 1.2 + k) % 2 ? [0.16, 0.16, 0.16] : [1.75, 1.74, 1.68]) : [1.05, 1.04, 1], l = L / n;
        kerb.quad([A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], y, B[1]], [A[0], y, A[1]], [-nx, 0, -nz], l / 2, 0.1, 18, c);
        kerb.quad([A[0], y, A[1]], [B[0], y, B[1]], [B[0] + nx * 0.16, y, B[1] + nz * 0.16], [A[0] + nx * 0.16, y, A[1] + nz * 0.16], [0, 1, 0], l / 2, 0.1, 18, c);
      }
      // grime along the gutter
      this.wear.quad([a[0], a[1]], [b[0], b[1]], [b[0] - nx * 0.95, b[1] - nz * 0.95], [a[0] - nx * 0.95, a[1] - nz * 0.95], 0.504, 0.996, (a[0] + a[1]) / 9, (a[0] + a[1] + L) / 9);
    });
    const bank = (a, b, L, nx, nz) => {
      const n = Math.max(1, Math.round(L / 6));
      for (let k = 0; k < n; k++) {
        const s = k / n, t = (k + 1) / n, A = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], B = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], c = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
        if (side(c, nx, nz, 1.2) !== 3 || Math.abs(c[0] - city.box.x0) < 1 || Math.abs(c[0] - city.box.x1) < 1 || Math.abs(c[1] - city.box.z0) < 1 || Math.abs(c[1] - city.box.z1) < 1) continue;
        const l = L / n, yaw = Math.atan2(nx, nz);
        wall.quad([B[0], BED, B[1]], [A[0], BED, A[1]], [A[0], CURB, A[1]], [B[0], CURB, B[1]], [nx, 0, nz], l / 3, 2, 18, W);
        wall.box(c[0] - nx * 0.14, CURB, c[1] - nz * 0.14, l / 2 + 0.03, 0.12, CURB + 0.5, [nx, nz], 18, [1.15, 1.13, 1.08]);
        wall.box(c[0] - nx * 0.14, CURB + 0.86, c[1] - nz * 0.14, l / 2 + 0.03, 0.05, CURB + 0.96, [nx, nz], 18, [0.35, 0.5, 0.45]);
        wall.box(A[0] - nx * 0.14, CURB, A[1] - nz * 0.14, 0.09, 0.09, CURB + 1.02, [nx, nz], 18, [0.35, 0.5, 0.45]);
        this.fixed(this.R.ColliderDesc.cuboid(l / 2, 3.6, 0.14).setTranslation(c[0] - nx * 0.14, CURB + 1.05 - 3.6, c[1] - nz * 0.14).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
      }
    };
    for (const l of [city.road, city.walk, city.lane, city.ground, city.green]) each(l, bank);
    this.fm = facadeMaterial();
    if (kerb.ix.length) this.mesh(kerb.geometry(), this.fm);
    if (wall.ix.length) this.mesh(wall.geometry(), this.fm, true);
  }
  // ----- paint on the road -----
  markings() {
    const p = [], c = [], ix = [], WH = [0.72, 0.72, 0.7], YE = [0.66, 0.46, 0.05];
    const strip = (path, off, s0, s1, w, col) => {
      const cut = [s0, ...path.d.filter((d) => d > s0 + 0.05 && d < s1 - 0.05), s1];
      for (let i = 1; i < cut.length; i++) {
        const a0 = path.at(cut[i - 1] + 0.01, off - w), a1 = path.at(cut[i - 1] + 0.01, off + w), b0 = path.at(cut[i] - 0.01, off - w), b1 = path.at(cut[i] - 0.01, off + w), k = p.length / 3;
        for (const q of [a0, a1, b1, b0]) p.push(q.x, 0.014, q.z), c.push(...col);
        ix.push(k, k + 2, k + 1, k, k + 3, k + 2);
      }
    };
    const dash = (path, off, s0, s1, on, gap, w, col) => { for (let s = s0; s + on <= s1; s += on + gap) strip(path, off, s, s + on, w, col); };
    for (const e of city.edges) {
      const a = e.ta + 1.5, b = e.path.len - e.tb - 1.5, H = e.w / 2;
      if (b - a < 5) continue;
      if (e.k) e.r ? (strip(e.path, 0.14, a, b, 0.05, WH), strip(e.path, -0.14, a, b, 0.05, WH)) : dash(e.path, 0, a, b, 2.4, 3.6, 0.055, WH);
      for (const arc of [e.fw, e.bw]) if (arc) for (let l = 1; l < arc.lanes; l++) dash(arc.path, city.offset(arc, l) + e.lw / 2, arc.sgn > 0 ? a : e.path.len - b, arc.sgn > 0 ? b : e.path.len - a, 2.4, 4.4, 0.055, WH);
      for (const s of [1, -1]) {
        if (!city.walkable(e, s)) continue;
        if (e.r) strip(e.path, s * (H - 0.28), a, b, 0.045, YE), strip(e.path, s * (H - 0.46), a, b, 0.045, YE);
        else {
          // kerbside bays, some of them taken
          const r = rng(e.i * 131 + s + 7);
          let q = a + 4, k = 0;
          for (; q + 6 < b - 3; q += 6, k++) {
            strip(e.path, s * (H - 1.05), q, q + 0.1, 1, WH);
            const t = r(), c = r(), p = e.path.at(q + 3, s * (H - 1.12)), back = s < 0 && e.k ? Math.PI : 0;
            if (t < 0.5) this.bays.push({ key: `${e.i},${s},${k}`, x: p.x, z: p.z, b: c, yaw: Math.atan2(p.fx, p.fz) + back });
          }
          if (k) strip(e.path, s * (H - 1.05), q, q + 0.1, 1, WH);
        }
      }
      for (const arc of [e.fw, e.bw]) {
        if (!arc?.sig) continue;
        const hi = arc.two ? (arc.lanes * e.lw) : (arc.lanes * e.lw) / 2, lo = arc.two ? 0.2 : -hi, mid = (hi + lo) / 2, end = arc.len - arc.t1 - 0.2;
        strip(arc.path, mid, end - 4.6, end - 4.25, (hi - lo) / 2, WH);
        for (let o = -H + 0.7; o < H - 0.4; o += 1.1) strip(arc.path, o, end - 3.4, end - 0.6, 0.27, WH);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(ix);
    this.mesh(g, M.paintMaterial());
    this.decals();
  }
  // ----- what traffic and years leave on a road: wheel tracks, oil, covers, drains, cracks and repairs -----
  decals() {
    const W = this.wear, D = flatQuads(), r = rng(311), out = (o, g) => { o.renderOrder = g; o.receiveShadow = false; };
    // cell n of the sheet, centred at x,z, turned so its long side runs along f
    const put = (n, x, z, fx, fz, w, l) => {
      const a = w / 2, b = l / 2, P = (i, j) => [x + fz * i * a + fx * j * b, z - fx * i * a + fz * j * b], u = (n % 4) / 4, v = 1 - (n >> 2) / 4;
      D.quad(P(-1, -1), P(-1, 1), P(1, 1), P(1, -1), u + 0.004, u + 0.246, v - 0.246, v - 0.004);
    };
    for (const e of city.edges) {
      const H = e.w / 2;
      for (const arc of [e.fw, e.bw]) {
        if (!arc) continue;
        for (let l = 0; l < arc.lanes; l++) {
          const o = city.offset(arc, l), P = arc.path, w = Math.min(e.lw, 3.6) / 2, s0 = arc.t0 * 0.6, s1 = arc.len - arc.t1 * 0.6, soft = Math.min(8, (s1 - s0) / 2), cut = [s0, s0 + soft, ...P.d.filter((d) => d > s0 + 0.3 && d < s1 - 0.3), s1 - soft, s1].sort((a, b) => a - b), k = (s) => Math.min(1, Math.max(0, Math.min(s - s0, s1 - s) / soft));
          for (let i = 1; i < cut.length; i++) {
            const at = (s, k) => { const q = P.at(s, k); return [q.x, q.z]; }, a = cut[i - 1] + 0.01, b = cut[i] - 0.01;
            if (b > a) W.quad(at(a, o + w), at(b, o + w), at(b, o - w), at(a, o - w), 0.004, 0.496, a / 13 + e.i * 0.37, b / 13 + e.i * 0.37, k(a), k(b));
          }
          // oil collects where cars wait
          if (arc.sig) for (let k = 0; k < 4; k++) { const q = P.at(s1 - 5 - k * 6 - r() * 2, o + (r() - 0.5) * 0.7); put(4 + Math.floor(r() * 3), q.x, q.z, q.fx, q.fz, 1.3 + r(), 1.6 + r() * 1.6); }
          for (let s = s0 + 3 + r() * 14; s < s1 - 3; s += 7 + r() * 17) {
            const k = r(), side = (r() - 0.5) * e.lw, q = P.at(s, o + side * 0.7), c = (n, w, l, t = 0) => { const x = Math.cos(t), y = Math.sin(t); put(n, q.x, q.z, q.fx * x - q.fz * y, q.fz * x + q.fx * y, w, l); };
            if (k < 0.12) c(r() < 0.6 ? 0 : 1, 0.98, 0.98);
            else if (k < 0.17) c(2, 0.9, 1.1);
            else if (k < 0.34) c(r() < 0.6 ? 8 : 9, 0.9 + r() * 1.5, 1.2 + r() * 5);
            else if (k < 0.46) c(10, 1.5 + r() * 1.8, 1.8 + r() * 3);
            else if (k < 0.62) c(11, 1.6, 3 + r() * 4, (r() - 0.5) * 0.8);
            else if (k < 0.72) c(13, 1.4, 4 + r() * 5, r() < 0.4 ? 1.57 : 0.1);
            else if (k < 0.82) c(4 + Math.floor(r() * 4), 0.8 + r() * 1.4, 0.8 + r() * 1.6);
            else if (k < 0.87) c(12, 1.75, 5 + r() * 6, (r() - 0.5) * 0.12);
            else if (k < 0.94) c(14, 1.8, 1.8, r() * 6);
          }
        }
      }
      // drains by the kerb, leaves in the gutter, oil under parked cars
      for (const s of [1, -1]) if (city.walkable(e, s)) for (let q = e.ta + 5 + r() * 9; q < e.path.len - e.tb - 4; q += 9 + r() * 16) {
        const k = r(), n = k < 0.4 ? 3 : k < 0.75 ? 15 : 4 + Math.floor(r() * 3), p = e.path.at(q, s * (H - (n === 3 ? 0.27 : n === 15 ? 0.6 : 1.2)));
        n === 3 ? put(3, p.x, p.z, -p.fz, p.fx, 0.84, 0.62) : put(n, p.x, p.z, p.fx, p.fz, n === 15 ? 1.1 : 1.3, 1.3 + r());
      }
    }
    const w = this.mesh(W.geometry(), M.wearMaterial('road_wear.webp', true)), d = this.mesh(D.geometry(), M.wearMaterial('road_marks.webp'));
    out(w, 1), out(d, 1);
  }
  // ----- buildings, merged per square so whole squares can be skipped -----
  town() {
    const C = new Map(), key = (b) => Math.floor(b.p[0][0] / CH) + ',' + Math.floor(b.p[0][1] / CH), sm = signMaterial(), tri = { p: [], i: [] };
    const front = (x, z) => { const q = city.nearest(x, z, 40); return q ? q.d - q.e.w / 2 : 1e9; };
    for (const b of city.buildings) {
      if (b.p.every((q) => Math.hypot(q[0] - STATION.x, q[1] - STATION.z) < 75)) continue; // built separately in landmarks()
      const k = key(b), c = C.get(k) || C.set(k, { m: new Mesher(), s: new Mesher() }).get(k), r = building(b, c.m, c.s, front, (x, z, w) => this.fixed(this.R.ColliderDesc.cuboid(w, 2, w).setTranslation(x, 2, z)));
      b.top = r.top;
      const n = b.p.length;
      for (let i = 0; i < n; i++) {
        const P = b.p[i], Q = b.p[(i + 1) % n], L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), nx = (Q[1] - P[1]) / (L || 1), nz = -(Q[0] - P[0]) / (L || 1), deep = r.old && !b.w && n < 40 && L > 4 && front((P[0] + Q[0]) / 2 + nx, (P[1] + Q[1]) / 2 + nz) < 9.5 ? 2.3 : 0;
        // two bands: the recessed ground floor, then the upper floors that hang over the five-foot way
        for (const [y0, y1, d] of deep ? [[0, CURB + 3.9, deep], [CURB + 3.9, r.top + 1, 0]] : [[0, r.top + 1, 0]]) {
          const o = tri.p.length / 3;
          tri.p.push(P[0] - nx * d, y0, P[1] - nz * d, Q[0] - nx * d, y0, Q[1] - nz * d, Q[0] - nx * d, y1, Q[1] - nz * d, P[0] - nx * d, y1, P[1] - nz * d);
          tri.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
    }
    this.fixed(this.R.ColliderDesc.trimesh(new Float32Array(tri.p), new Uint32Array(tri.i)));
    for (const { m, s } of C.values()) {
      this.mesh(m.geometry(), this.fm, true);
      if (s.ix.length) this.mesh(s.geometry(), sm);
    }
  }
  // ----- lamp posts; lighting() bakes the light they throw. Main roads have white lamps, the others the old orange ones -----
  placeLamps() {
    for (const e of city.edges) {
      let n = 0;
      for (let s = e.ta + 6; s < e.path.len - e.tb - 4; s += e.r ? 24 : 30) {
        const sd = n++ % 2 ? 1 : -1;
        for (const side of e.w > 13 ? [1, -1] : [sd]) {
          const q = e.path.at(s, side * (e.w / 2 + 0.45));
          if (city.surface(q.x, q.z) !== 2 || this.lamps.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 13)) continue;
          this.lamps.push({ x: q.x, z: q.z, yaw: Math.atan2(-q.fz * side, q.fx * side), led: !!e.r });
        }
      }
    }
  }
  props(A) {
    const pn = (n) => A.props.getObjectByName(n), S = (this.sets = {});
    for (const n of ['hydrant', 'trashcan', 'utilbox', 'trashbag', 'bench']) S[n] = this.nearSet(pn(n));
    const pm = M.patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 }), { key: 'prop' }), PB = (this.PB = new Batch(pm)), BB = (this.BB = new Batch(M.patch(new THREE.MeshStandardMaterial({ color: 0xd8d2c4 }), { key: 'bulb', emis: 'totalEmissiveRadiance+=vec3(1.,.78,.48)*uNight*7.;' }), false));
    this.batches.push(PB, BB);
    const col = { pole: [0.2, 0.21, 0.22], darkpaint: [0.025, 0.028, 0.028], sigyellow: [0.03, 0.03, 0.03], shelter: [0.35, 0.42, 0.45], cone: [0.8, 0.15, 0.02], conew: [0.8, 0.8, 0.8] }, gid = {};
    this.lens = {};
    for (const n of ['lamp', 'signal', 'busstop', 'cone']) {
      const parts = [], o0 = pn(n);
      (o0.isMesh ? [o0] : o0.children).forEach((o) => {
        const mn = o.material.name, g = norm(o.geometry);
        if (mn === 'bulb') return void (gid.bulb = BB.geo(g));
        if (mn.startsWith('sig_')) return void (this.lens[mn[4]] = o.geometry);
        const c = col[mn] || [0.5, 0.5, 0.5], a = g.attributes.color;
        for (let i = 0; i < a.count; i++) a.setXYZ(i, ...c);
        parts.push(g);
      });
      const mg = mergeGeometries(parts);
      gid[n] = PB.geo(mg);
      this[n + 'G'] = mg;
    }
    for (const l of this.lamps) {
      const m = mtx(l.x, CURB, l.z, l.yaw), a = PB.add(gid.lamp, null, m, null, 1e9, 320), b = BB.add(gid.bulb, null, m, null, 1e9, 320);
      this.addKnock({ ...l, y: CURB, r: 0.3, m: 120, hy: 3.6, min: 11, batch: [[PB, a], [BB, b]], geoM: [this.lampG, pm], col: this.fixed(this.R.ColliderDesc.cylinder(3.5, 0.14).setTranslation(l.x, 3.6, l.z)), kind: 'lamp' });
    }
    const KS = { r: 0.4, m: 14, hy: 0.45 }, r = rng(9), busy = (x, z) => this.lamps.some((l) => Math.hypot(l.x - x, l.z - z) < 1.8);
    const add = (set, x, z, yaw, kn) => {
      const e = { x, z, y: CURB, yaw, m: mtx(x, CURB, z, yaw) };
      S[set].items.push(e);
      this.addKnock({ ...KS, ...kn, x, z, y: CURB, yaw, kind: set, near: e, geo: S[set].prims });
    };
    for (const e of city.edges) for (const side of [1, -1]) {
      const w = city.walkable(e, side);
      if (!w) continue;
      for (let s = w[0] + 5; s < w[1] - 4; s += 9 + r() * 14) {
        const q = e.path.at(s, side * (e.w / 2 + 0.55)), yaw = Math.atan2(-q.fz * side, q.fx * side), k = r();
        if (busy(q.x, q.z) || city.surface(q.x, q.z) !== 2) continue;
        if (k < 0.42) add('trashcan', q.x, q.z, yaw);
        else if (k < 0.52) add('hydrant', q.x, q.z, yaw, { m: 40, water: 1 });
        else if (k < 0.66) add('bench', q.x, q.z, yaw + Math.PI, { r: 0.9, m: 45 });
        else if (k < 0.76) add('utilbox', q.x, q.z, yaw, { m: 60 });
        else if (k < 0.88) add('trashbag', q.x, q.z, r() * 6, { m: 5, hy: 0.25 });
        else if (k < 0.91 && e.r && w[1] - w[0] > 40) {
          PB.add(gid.busstop, null, mtx(q.x, CURB, q.z, yaw), null, 1e9, 200);
          this.fixed(this.R.ColliderDesc.cuboid(2, 1.3, 0.3).setTranslation(q.x, 1.4, q.z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
        }
      }
    }
    // signals stand on the left kerb of each approach
    const at = [];
    for (const g of city.signals) for (const a of g.into) {
      const q = a.path.at(a.len - a.t1 - 1.2, a.e.w / 2 + 0.6);
      if (city.surface(q.x, q.z) === 1) continue;
      const m = mtx(q.x, 0.1, q.z, Math.atan2(-q.fx, -q.fz));
      PB.add(gid.signal, null, m, null, 1e9, 260);
      this.fixed(this.R.ColliderDesc.cylinder(3, 0.15).setTranslation(q.x, 3, q.z));
      at.push({ a, m });
    }
    this.sig = at;
    this.sigM = {};
    for (const c of ['r', 'a', 'g']) {
      const m = new THREE.InstancedMesh(this.lens[c], new THREE.MeshBasicMaterial(), Math.max(1, at.length));
      at.forEach((q, i) => (m.setMatrixAt(i, q.m), m.setColorAt(i, new THREE.Color(0, 0, 0))));
      m.count = at.length;
      m.frustumCulled = false;
      this.scene.add(m);
      this.sigM[c] = m;
    }
    const n = 700, g = new THREE.BufferGeometry();
    this.sp = { n, p: new Float32Array(n * 3).fill(-50), v: new Float32Array(n * 3), l: new Float32Array(n), i: 0 };
    g.setAttribute('position', new THREE.BufferAttribute(this.sp.p, 3));
    this.sp.o = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, color: 0xdfeef5, transparent: true, opacity: 0.55, depthWrite: false }));
    this.sp.o.frustumCulled = false;
    this.scene.add(this.sp.o);
  }
  nature(A) {
    const G = {}, bark = new THREE.MeshStandardMaterial({ color: 0x5a4838, roughness: 0.95 });
    M.patch(bark, { key: 'bark', uv: true, map: 'diffuseColor.rgb*=.6+.7*vns(vec2(vU.x*9.,vU.y*2.));' });
    const B = { bark: new Batch(bark), leaf: new Batch(M.leafMaterial(A.leaf)), palm: new Batch(M.leafMaterial(A.palm)) };
    this.batches.push(...Object.values(B));
    A.nature.traverse((o) => {
      if (!o.isMesh) return;
      const nm = (/_(hi|lo)$/.test(o.parent.name) ? o.parent : o).name.replace(/_(\d+)$/, ''), [, n, l] = nm.match(/^(.*)_(hi|lo)$/), role = o.material.name, g = norm(o.geometry);
      g.deleteAttribute('color');
      ((G[n] ||= {})[role] ||= [null, null])[l === 'hi' ? 0 : 1] = B[role].geo(g);
    });
    const put = (n, x, z, s, yaw, solid = true, y = CURB) => {
      const m = mtx(x, y - 0.05, z, yaw, s);
      for (const role in G[n]) B[role].add(G[n][role][0], G[n][role][1], m, null, 42, n === 'bush' ? 90 : 420);
      if (solid) this.fixed(this.R.ColliderDesc.cylinder(2, 0.22 * s).setTranslation(x, y + 2, z));
    };
    this.put = put;
    const r = rng(77), T = ['tree0', 'tree1', 'tree2'], pick = () => T[Math.floor(r() * 3)], shut = (x, z) => city.surface(x, z) === 5 || [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => city.surface(x + a, z + b) === 5);
    // street trees only where no shopfront is in the way
    for (const e of city.edges) for (const side of [1, -1]) {
      const w = city.walkable(e, side);
      if (w) for (let s = w[0] + 8; s < w[1] - 6; s += 14 + r() * 8) {
        const q = e.path.at(s, side * (e.w / 2 + 3.4));
        if (city.surface(q.x, q.z) === 1 || city.surface(q.x, q.z) === 3 || shut(q.x, q.z) || r() < 0.25) continue;
        put(r() < 0.3 ? 'palm0' : pick(), q.x, q.z, 0.85 + r() * 0.4, r() * 6.3);
      }
    }
    // where shops stand close to the road: slim palms at the kerb and potted plants by the pillars
    const clay = new THREE.MeshStandardMaterial({ color: 0x8e4a2f, roughness: 0.85 }), pot = new Batch(M.patch(clay, { key: 'pot', map: 'diffuseColor.rgb*=.7+.5*vns(vWP.xz*9.+vWP.y*7.);' })), pg = pot.geo(norm(new THREE.CylinderGeometry(0.27, 0.19, 0.42, 12).translate(0, 0.21, 0)));
    this.batches.push(pot);
    for (const e of city.edges) for (const side of [1, -1]) {
      const w = city.walkable(e, side);
      if (!w) continue;
      for (let s = w[0] + 6; s < w[1] - 5; s += 13 + r() * 9) {
        const q = e.path.at(s, side * (e.w / 2 + 0.75));
        if (city.surface(q.x, q.z) !== 2 || this.lamps.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 3) || r() < (e.r ? 0.35 : 0.6)) continue;
        put('palm0', q.x, q.z, 0.62 + r() * 0.2, r() * 6.3);
      }
    }
    for (const f of city.fronts()) {
      if (r() < 0.55) continue;
      const c = Math.cos(f.yaw), n = Math.sin(f.yaw), o = r() < 0.5 ? 2.1 : -2.1, x = f.x + c * o + n * 0.35, z = f.z - n * o + c * 0.35;
      if ([1, 3, 5].includes(city.surface(x, z))) continue;
      const k = 0.8 + r() * 0.5;
      pot.add(pg, null, mtx(x, CURB, z, 0, k), null, 1e9, 70);
      for (const role in G.bush) B[role].add(G.bush[role][0], G.bush[role][1], mtx(x, CURB + 0.3 * k, z, r() * 6.3, 0.42 * k), null, 24, 70);
    }
    this.wires();
    const { x0, x1, z0, z1 } = city.box, hall = (x, z) => x > -330 && x < -70 && z > -370 && z < -110; // the Padang stays open
    for (let i = 0; i < 5200; i++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), s = city.surface(x, z), near = city.nearest(x, z, 30);
      if ((s === 4 && !(hall(x, z) && r() < 0.985) && r() < 0.55) || (s === 0 && r() < 0.16 && (!near || near.d > near.e.w / 2 + 5))) if (!shut(x, z) && ![[2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => [1, 3].includes(city.surface(x + a, z + b)))) put(r() < 0.12 ? 'palm1' : r() < 0.25 ? 'bush' : pick(), x, z, 0.85 + r() * 0.7, r() * 6.3, true);
    }
  }
  // power and phone cables sagging from lamp to lamp, now and then across to a shopfront
  wires() {
    const p = [], r = rng(15), L = this.lamps, sag = (a, b, n, d) => {
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * d * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      for (let i = 0; i < n; i++) p.push(...at(i / n), ...at((i + 1) / n));
    };
    for (const l of L) {
      const o = L.filter((q) => q !== l && q.x + q.z * 1e-3 > l.x + l.z * 1e-3 && Math.abs(Math.cos(q.yaw - l.yaw)) > 0.9).map((q) => [Math.hypot(q.x - l.x, q.z - l.z), q]).filter((q) => q[0] > 14 && q[0] < 46).sort((a, b) => a[0] - b[0])[0];
      if (!o) continue;
      for (const [h, d] of [[6.7, 0.7], [6.45, 0.95], [6.1, 0.8]]) sag([l.x, CURB + h, l.z], [o[1].x, CURB + h, o[1].z], 9, d + r() * 0.2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    this.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x14161a, transparent: true, opacity: 0.75 })));
  }
  // ----- places people know -----
  landmarks() {
    const white = M.patch(new THREE.MeshStandardMaterial({ color: 0xe9e4d8, roughness: 0.8 }), { key: 'lmw', map: 'diffuseColor.rgb*=.84+.2*vns(vWP.xz*.6+vWP.y*.8); diffuseColor.rgb*=1.-.2*smoothstep(.6,.95,vns(vec2(vWP.x+vWP.z,vWP.y*.3)));' }), gold = M.patch(new THREE.MeshStandardMaterial({ color: 0xc79a35, roughness: 0.32, metalness: 0.75 }), { key: 'lmg' }), teal = M.patch(new THREE.MeshStandardMaterial({ color: 0x3f8278, roughness: 0.45, metalness: 0.2 }), { key: 'lmt' });
    const add = (g, m, x, y, z, yaw = 0) => { const o = this.mesh(g.rotateY(yaw), m, true); o.position.set(x, y, z); return o; }, box = (a, b, c) => new THREE.BoxGeometry(a, b, c), cyl = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n), dome = (R) => new THREE.LatheGeometry([[0, 1.32], [0.05, 1.18], [0.3, 1.02], [0.62, 0.86], [0.92, 0.58], [1.04, 0.28], [1, 0.05], [0.94, 0]].reverse().map(([a, b]) => new THREE.Vector2(a * R, b * R)), 28);
    for (const b of city.buildings) {
      if (!b.w) continue;
      const cx = b.p.reduce((s, q) => s + q[0], 0) / b.p.length, cz = b.p.reduce((s, q) => s + q[1], 0) / b.p.length, area = Math.abs(b.p.reduce((s, q, i) => { const n = b.p[(i + 1) % b.p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
      if (!/Masjid/.test(b.n || '')) continue;
      const R = Math.min(9, Math.sqrt(area) * 0.17);
      add(cyl(R * 1.05, R * 1.05, R * 0.7, 28), white, cx, b.top + R * 0.35, cz);
      add(dome(R), area > 1500 ? gold : teal, cx, b.top + R * 0.7, cz);
      const q = b.p.reduce((a, p) => (Math.hypot(p[0] - cx, p[1] - cz) > Math.hypot(a[0] - cx, a[1] - cz) ? p : a)), d = Math.hypot(q[0] - cx, q[1] - cz), mx = cx + ((q[0] - cx) / d) * (d - 3), mz = cz + ((q[1] - cz) / d) * (d - 3), h = area > 1500 ? 38 : 22;
      add(cyl(1.3, 1.7, h, 8), white, mx, h / 2, mz);
      add(cyl(2.3, 1.6, 1.1, 8), white, mx, h * 0.8, mz);
      add(dome(1.6), gold, mx, h, mz);
      this.fixed(this.R.ColliderDesc.cylinder(h / 2, 1.7).setTranslation(mx, h / 2, mz));
    }
    // clock tower in the open ground beside the old town mosque
    const [x, z] = [-262, -30], spot = [];
    for (let r = 0; r < 90 && !spot.length; r += 3) for (let a = 0; a < 6.28; a += 0.4) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if ([[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([u, v]) => [0, 4].includes(city.surface(X + u, Z + v)))) { spot.push([X, Z]); break; } }
    if (spot.length) {
      const [X, Z] = spot[0];
      this.clock = { x: X, z: Z };
      add(box(8, 0.5, 8), white, X, CURB + 0.25, Z); add(box(4.6, 5, 4.6), white, X, 3, Z); add(box(3.4, 9, 3.4), white, X, 10, Z); add(box(4.2, 0.4, 4.2), white, X, 14.6, Z); add(box(2.9, 2.6, 2.9), white, X, 16, Z); add(cyl(0.05, 2.3, 2.4, 4), teal, X, 18.5, Z, Math.PI / 4);
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f6f1e2'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#1c1c1c'; g.lineWidth = 5; g.stroke(); for (let i = 0; i < 12; i++) { const a = i * 0.5236; g.beginPath(); g.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46); g.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55); g.stroke(); } g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 24); g.moveTo(64, 64); g.lineTo(92, 74); g.stroke();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const cm = M.patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.4 }), { key: 'clock', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.8;' });
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, o = add(new THREE.CircleGeometry(1.25, 28), cm, X + Math.sin(a) * 1.72, 12.6, Z + Math.cos(a) * 1.72, a); o.castShadow = false; }
      this.fixed(this.R.ColliderDesc.cuboid(2.3, 8, 2.3).setTranslation(X, 8, Z));
    }
    // railway station: a long white front with domes, looking east over the forecourt garden
    const S = STATION, P = (a, y, b) => [S.x + Math.cos(S.yaw) * a + Math.sin(S.yaw) * b, y, S.z - Math.sin(S.yaw) * a + Math.cos(S.yaw) * b], pt = (g, m, a, y, b) => add(g, m, ...P(a, y, b), S.yaw);
    pt(box(112, 9, 13), white, 0, 4.5, -4); pt(box(26, 15, 16), white, 0, 7.5, -4); pt(cyl(6.6, 6.6, 3.6, 28), white, 0, 16.8, -4); pt(dome(6.6), white, 0, 18.6, -4);
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2f31, roughness: 0.6 }), arch = (w, h) => { const s = new THREE.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h - w); s.absarc(0, h - w, w, Math.PI, 0, true); s.lineTo(w, 0); return new THREE.ShapeGeometry(s, 10); };
    for (const s of [-1, 1]) { pt(box(9, 13, 15), white, s * 52, 6.5, -4); pt(cyl(3.4, 3.4, 2, 20), white, s * 52, 14, -4); pt(dome(3.4), white, s * 52, 15, -4); pt(dome(1.7), white, s * 11.5, 15, 2.6); }
    for (let a = -48; a <= 48; a += 6) if (Math.abs(a) > 13) { pt(box(1, 7.5, 1), white, a, 3.75, 6.6); pt(arch(2, 6.4), dark, a + 3, CURB, 2.56); }
    pt(box(112, 0.6, 5), white, 0, 7.6, 4.8); for (const a of [-7, 0, 7]) pt(arch(2.5, 8.5), dark, a, CURB, 4.06);
    this.fixed(this.R.ColliderDesc.cuboid(56, 8, 8).setTranslation(...P(0, 8, -4)).setRotation({ x: 0, y: Math.sin(S.yaw / 2), z: 0, w: Math.cos(S.yaw / 2) }));
  }
  // ----- outside the playable city: low roofs, then limestone hills -----
  beyond() {
    const { x0, x1, z0, z1 } = city.box, r = rng(5), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const s = new THREE.Shape(); s.moveTo(-6000, -6000); s.lineTo(6000, -6000); s.lineTo(6000, 6000); s.lineTo(-6000, 6000);
    const h = new THREE.Path(); h.moveTo(x0 - cx, z0 - cz); h.lineTo(x0 - cx, z1 - cz); h.lineTo(x1 - cx, z1 - cz); h.lineTo(x1 - cx, z0 - cz); s.holes.push(h);
    this.mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).scale(1, 1, 1), M.yardMaterial('far')).position.set(cx, CURB - 0.02, cz);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), M.patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), { key: 'farb', map: 'vec2 fw=vec2(abs(vWN.x)>.5?vWP.z:vWP.x,vWP.y); float wn=step(.35,fract(fw.x/3.4))*step(.4,fract(fw.y/3.5))*step(abs(vWN.y),.5); diffuseColor.rgb*=mix(1.,.35,wn); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.2,.13),step(.5,vWN.y)*.7);', emis: 'totalEmissiveRadiance+=vec3(1.,.75,.45)*wn*uNight*.5*step(.6,h21(floor(fw/vec2(3.4,3.5))));' }), 900), c = new THREE.Color(), q = new THREE.Quaternion();
    let n = 0;
    while (n < 900) {
      const x = cx + (r() - 0.5) * (x1 - x0 + 900), z = cz + (r() - 0.5) * (z1 - z0 + 900);
      if (x > x0 - 14 && x < x1 + 14 && z > z0 - 14 && z < z1 + 14) continue;
      const t = r() < 0.05 ? 25 + r() * 30 : 6 + r() * 7;
      box.setMatrixAt(n, _m.compose(new V3(x, 0, z), q.setFromAxisAngle(UP, 0.24 + Math.floor(r() * 2) * 1.5708), new V3(10 + r() * 22, t, 9 + r() * 10)));
      box.setColorAt(n++, c.setHSL(0.09 + r() * 0.04, 0.18, 0.55 + r() * 0.25));
    }
    box.computeBoundingSphere();
    this.scene.add(box);
    const N = (x, y) => { const f = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (t) => t * t * (3 - 2 * t); return (f(i, j) * (1 - k(u)) + f(i + 1, j) * k(u)) * (1 - k(v)) + (f(i, j + 1) * (1 - k(u)) + f(i + 1, j + 1) * k(u)) * k(v); };
    const rock = M.patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: 'karst', map: 'float st=vns(vec2(vWP.x*.05+vWP.z*.04,vWP.y*.012)),fr=vns(vWP.xz*.03+vWP.y*.02); float gv=smoothstep(.42,.72,normalize(vWN).y+fr*.35-.12); diffuseColor.rgb=mix(vec3(.50,.47,.42)*(.55+.7*st),vec3(.075,.13,.05)*(.6+.9*fr),gv);' }), parts = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * 6.283 + r() * 0.12, D = 1500 + r() * 1300, R = 120 + r() * 190, H = 110 + r() * 210, g = new THREE.CylinderGeometry(0.3, 1, 1, 30, 14, false).translate(0, 0.5, 0), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), b = Math.atan2(z, x), w = 0.72 + 0.55 * N(Math.cos(b) * 2.2 + i * 9, Math.sin(b) * 2.2 + y * 2.5), top = 0.7 + 0.5 * N(Math.cos(b) * 1.4 + i, Math.sin(b) * 1.4 + 7), bulge = 1 + Math.sin(Math.min(1, y) * Math.PI) * 0.55; p.setXYZ(k, x * R * w * bulge, y * H * (y > 0.7 ? top : 1), z * R * w * bulge); }
      g.computeVertexNormals(); parts.push(g.translate(cx + Math.cos(a) * D, -4, cz + Math.sin(a) * D));
    }
    this.mesh(mergeGeometries(parts), rock);
  }
  // textured scans: only the ones near the player are submitted
  nearSet(node, max = 60) {
    const prims = [];
    node.updateMatrixWorld(true);
    node.traverse((o) => {
      if (o.isMesh) {
        const m = M.patch(o.material.clone(), { key: 'std' + (o.material.map ? 1 : 0) });
        const im = new THREE.InstancedMesh(o.geometry, m, max);
        im.castShadow = im.receiveShadow = true;
        im.frustumCulled = false;
        im.count = 0;
        this.scene.add(im);
        prims.push(im);
      }
    });
    const s = { prims, items: [], max };
    this.near.push(s);
    return s;
  }
  key(x, z) {
    return Math.floor(x / 16) + ',' + Math.floor(z / 16);
  }
  addKnock(k) {
    if (k.kind === 'bench' || k.seats)
      for (const [a, b, y] of k.seats || [
        [0.35, 0.02, 0],
        [-0.35, 0.02, 0],
      ]) {
        const s = Math.sin(k.yaw),
          c = Math.cos(k.yaw);
        this.seats.push({ x: k.x + a * c + b * s, z: k.z - a * s + b * c, yaw: k.yaw + y, k });
      }
    const c = this.key(k.x, k.z);
    (this.knock.get(c) || this.knock.set(c, []).get(c)).push(k);
  }
  // cars smash street furniture loose
  smash(car, onHit) {
    const p = car.phys.body.translation(),
      l = car.phys.body.linvel(),
      sp = Math.hypot(l.x, l.z);
    if (sp < 2.5 || p.y > 2.4) return;
    const ex = car.spec.half[0] + 0.25,
      ez = car.spec.half[2] + 0.3 + sp * 0.035,
      f = car.fwd;
    if (!f) return;
    for (let a = -1; a < 2; a++)
      for (let b = -1; b < 2; b++) {
        const L = this.knock.get(this.key(p.x + a * 9, p.z + b * 9));
        if (!L) continue;
        for (let n = L.length - 1; n >= 0; n--) {
          const k = L[n],
            dx = k.x - p.x,
            dz = k.z - p.z,
            al = dx * f.x + dz * f.z,
            la = dx * f.z - dz * f.x;
          if (sp < (k.min || 0) || Math.abs(al) > ez + k.r || Math.abs(la) > ex + k.r) continue;
          L.splice(n, 1);
          k.gone = true;
          this.launch(k, l, sp);
          onHit?.(k, sp, car);
        }
      }
  }
  launch(k, l, sp) {
    const R = this.R,
      b = this.phys.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(k.x, k.y + k.hy, k.z)
          .setRotation({ x: 0, y: Math.sin(k.yaw / 2), z: 0, w: Math.cos(k.yaw / 2) }),
      );
    this.phys.createCollider(
      R.ColliderDesc.cuboid(k.r * 0.7, k.hy, k.r * 0.7)
        .setMass(k.m)
        .setFriction(0.6)
        .setRestitution(0.2),
      b,
    );
    if (k.col) this.phys.removeCollider(k.col, false);
    const f = k.kind === 'lamp' ? 0.45 : 0.95;
    b.setLinvel({ x: l.x * f, y: Math.min(5, 1 + sp * 0.14), z: l.z * f }, true);
    b.setAngvel({ x: l.z * 0.22, y: Math.random() * 4 - 2, z: -l.x * 0.22 }, true);
    const g = new THREE.Group();
    if (k.near) {
      k.near.dead = true;
      k.geo.forEach((im) => {
        const m = new THREE.Mesh(im.geometry, im.material);
        m.position.y = -k.hy;
        m.castShadow = true;
        g.add(m);
      });
      this.dirty = true;
    }
    if (k.batch) {
      k.batch.forEach(([B, e]) => B.kill(e));
      const m = new THREE.Mesh(...k.geoM);
      m.position.y = -k.hy;
      m.castShadow = true;
      g.add(m);
    }
    this.scene.add(g);
    this.debris.push({ b, g, t: 30 });
    if (k.water) this.fountains.push({ x: k.x, y: k.y + 0.3, z: k.z, t: 25, big: 1 });
    if (this.debris.length > 26) this.drop(0);
  }
  drop(i) {
    const d = this.debris[i];
    this.scene.remove(d.g);
    this.phys.removeRigidBody(d.b);
    this.debris.splice(i, 1);
  }
  cull(cam, shR, far) {
    if ((this.cf = (this.cf || 0) + 1) % 2) return;
    const f = (this._fr ||= new THREE.Frustum());
    f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const b of this.batches) b.cull(cam.position, f.planes, shR, far);
  }
  update(dt, pos) {
    this.t += dt;
    if ((this.st = (this.st || 0) - dt) <= 0) {
      this.st = 0.2;
      const C = { r: [3.2, 0.16, 0.1], a: [3.2, 1.6, 0.13], g: [0.16, 3.2, 1.1] }, c = (this._c ||= new THREE.Color());
      this.sig.forEach((q, i) => {
        const on = city.light(q.a, this.t);
        for (const k in C) this.sigM[k].setColorAt(i, c.setRGB(...C[k]).multiplyScalar(k === on ? 1 : 0.02));
      });
      for (const k in C) this.sigM[k].instanceColor.needsUpdate = true;
    }
    this.lt = (this.lt || 0) - dt;
    if (this.lt <= 0 || this.dirty) {
      this.lt = 0.4;
      this.dirty = false;
      for (const s of this.near) {
        const L = s.items.filter((e) => !e.dead && Math.hypot(e.x - pos.x, e.z - pos.z) < 85).slice(0, s.max);
        for (const im of s.prims) {
          L.forEach((e, i) => im.setMatrixAt(i, e.m));
          im.count = L.length;
          im.visible = L.length > 0;
          im.instanceMatrix.needsUpdate = true;
        }
      }
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.g.position.copy(d.b.translation());
      d.g.quaternion.copy(d.b.rotation());
      if ((d.t -= dt) < 0) this.drop(i);
    }
    const s = this.sp;
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      if ((f.t -= dt) < 0) {
        this.fountains.splice(i, 1);
        continue;
      }
      if (Math.hypot(f.x - pos.x, f.z - pos.z) > 90) continue;
      const c = f.big ? 5 : 2;
      for (let n = 0; n < c; n++) {
        const j = (s.i = (s.i + 1) % s.n),
          a = Math.random() * 6.3,
          w = f.big ? 0.9 : 0.5;
        s.p.set([f.x, f.y, f.z], j * 3);
        s.v.set([Math.cos(a) * w * Math.random(), f.big ? 9 + Math.random() * 2.5 : 5.5, Math.sin(a) * w * Math.random()], j * 3);
        s.l[j] = 2;
      }
    }
    for (let i = 0; i < s.n; i++)
      if (s.l[i] > 0) {
        s.l[i] -= dt;
        s.v[i * 3 + 1] -= 11 * dt;
        for (let k = 0; k < 3; k++) s.p[i * 3 + k] += s.v[i * 3 + k] * dt;
        if (s.p[i * 3 + 1] < 0.15 || s.l[i] <= 0) {
          s.l[i] = 0;
          s.p[i * 3 + 1] = -50;
        }
      }
    s.o.geometry.attributes.position.needsUpdate = true;
  }
}
