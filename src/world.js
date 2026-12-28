// Builds Ipoh from the compiled map: roads and markings, pavements, the Kinta river, shophouses, trees, lamps, signals and the limestone hills.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { city, CURB, WATER, BED, rng } from './city.js';
import * as M from './materials.js';
import { CityLight } from './bake.js';
import { Mesher, building, facadeMaterial, loadFacades } from './facades.js';
import { loadModel } from './assets.js';
import { layout, greenMap } from './layout.js';
import { Grass, karstMaterial, hills, ranges, suburbs, propMaterial, drainMaterial, signs } from './green.js';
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
  // far: a flat picture that turns to the camera beyond farD (null: nothing is drawn there)
  add(hi, lo, m, col, lodD = 95, maxD = 1e9, far, farD = 1e9) {
    const s = this.geos[hi].boundingSphere,
      c = s.center.clone().applyMatrix4(m),
      e = { hi, lo, m, col, lodD, maxD, far, farD, x: m.elements[12], z: m.elements[14], c, r: s.radius * m.getMaxScaleOnAxis() };
    this.inst.push(e);
    return e;
  }
  build(scene) {
    const n = this.geos.map(() => 0),
      cells = new Map();
    // squares of 48 m, so most of the city is skipped without looking at each copy
    for (const e of this.inst) {
      const k = Math.floor(e.x / 48) * 4096 + Math.floor(e.z / 48);
      (cells.get(k) || cells.set(k, []).get(k)).push(e);
    }
    this.cells = [...cells.values()].map((l) => {
      const x = (Math.floor(l[0].x / 48) + 0.5) * 48, z = (Math.floor(l[0].z / 48) + 0.5) * 48;
      return { l, x, z, y: l.reduce((a, e) => a + e.c.y, 0) / l.length, r: Math.max(...l.map((e) => Math.hypot(e.c.x - x, e.c.z - z) + e.r)), maxD: Math.max(...l.map((e) => e.maxD)) };
    });
    for (const c of this.cells) c.r += Math.max(...c.l.map((e) => Math.abs(e.c.y - c.y)));
    for (const e of this.inst) {
      n[e.hi]++;
      if (e.lo != null && e.lo !== e.hi) n[e.lo]++;
      if (e.far != null && e.far !== e.hi) n[e.far]++;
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
  cull(cam, planes, shR, vf = 1) {
    for (const m of this.ims) m.count = 0;
    const cx = cam.x,
      cz = cam.z;
    for (const q of this.cells) {
      const D = Math.hypot(q.x - cx, q.z - cz);
      if (D - 34 > q.maxD * vf) continue;
      // 1: every copy is inside the view, 0: some may be, and squares wholly outside it are left out
      let all = 1;
      for (const p of planes) {
        const h = p.normal.x * q.x + p.normal.y * q.y + p.normal.z * q.z + p.constant;
        if (h < -q.r - 5) { all = -1; break; }
        if (h < q.r) all = 0;
      }
      if (all < 0 && !(this.shadow && D < shR + q.r)) continue;
      for (const e of q.l) {
        if (e.dead) continue;
        const dw = Math.hypot(e.x - cx, e.z - cz), d = dw / vf;
        const far = d > e.farD;
        if (d > e.maxD || (far && e.far == null)) continue;
        const c = e.c,
          r = e.r + 5;
        let vis = all > 0 || (this.shadow && dw < shR + e.r);
        if (!vis) {
          vis = true;
          for (const p of planes)
            if (p.normal.x * c.x + p.normal.y * c.y + p.normal.z * c.z + p.constant < -r) {
              vis = false;
              break;
            }
        }
        if (!vis) continue;
        const m = this.ims[far ? e.far : d < e.lodD ? e.hi : (e.lo ?? e.hi)],
          i = m.count++;
        if (far) {
          const M = m.instanceMatrix.array, j = i * 16, E = e.m.elements, q = E[5], k = q / (dw || 1), S = (cx - e.x) * k, C = (cz - e.z) * k;
          M[j] = C; M[j + 1] = 0; M[j + 2] = -S; M[j + 3] = 0; M[j + 4] = 0; M[j + 5] = q; M[j + 6] = 0; M[j + 7] = 0;
          M[j + 8] = S; M[j + 9] = 0; M[j + 10] = C; M[j + 11] = 0; M[j + 12] = E[12]; M[j + 13] = E[13]; M[j + 14] = E[14]; M[j + 15] = 1;
        } else m.instanceMatrix.array.set(e.m.elements, i * 16);
        if (e.col) {
          const k = m.instanceColor.array,
            q = i * 3;
          k[q] = e.col.x;
          k[q + 1] = e.col.y;
          k[q + 2] = e.col.z;
        }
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
  constructor(scene, R, phys, q = {}) {
    const k = q.scale ?? 1;
    Object.assign(this, { scene, R, phys, dk: k >= 1 ? 1 : k > 0.7 ? 0.8 : 0.55, buildings: [], seats: [], knock: new Map(), debris: [], fountains: [], near: [], batches: [], lamps: [], bays: [], t: 0 });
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
    this.green = greenMap(city);
    M.setGreen(this.green, city.box);
    this.surfaces();
    this.banks();
    this.markings();
    await this.town();
    this.props(A);
    this.nature(A);
    this.landmarks();
    await this.beyond();
    for (const b of this.batches) b.build(this.scene);
    this.lighting();
  }
  // ----- lamp pools, sky openness and long sun shadows for the whole map -----
  lighting() {
    const crowns = this.batches.filter((b) => b.mat.customProgramCacheKey?.() === 'leaf2').flatMap((b) => b.inst.filter((e) => e.r > 1.2).map((e) => ({ x: e.c.x, z: e.c.z, y: e.c.y, r: e.r * 0.8 })));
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
      const y = CURB + 0.004;
      kerb.quad([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], y, b[1]], [a[0], y, a[1]], [-nx, 0, -nz], L / 2, 0.1, 18, W);
      kerb.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0] + nx * 0.16, y, b[1] + nz * 0.16], [a[0] + nx * 0.16, y, a[1] + nz * 0.16], [0, 1, 0], L / 2, 0.1, 18, W);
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
  // ----- buildings: a flat version merged per square, swapped near the player for one with real depth, then its small details -----
  async town() {
    await loadFacades();
    const C = new Map(), key = (b) => Math.floor(b.p[0][0] / CH) + ',' + Math.floor(b.p[0][1] / CH), tri = { p: [], i: [] };
    const front = (this.kerbTo = (x, z) => { const q = city.nearest(x, z, 40); return q ? q.d - q.e.w / 2 : 1e9; });
    this.detail = [];
    for (const b of city.buildings) {
      if (b.p.every((q) => Math.hypot(q[0] - STATION.x, q[1] - STATION.z) < 75)) continue; // built separately in landmarks()
      const k = key(b), m = C.get(k) || C.set(k, new Mesher()).get(k), i0 = m.ix.length, r = building(b, m, null, front, (x, z, w) => this.fixed(this.R.ColliderDesc.cuboid(w, 2, w).setTranslation(x, 2, z)), true);
      b.top = r.top;
      const xs = b.p.map((q) => q[0]), zs = b.p.map((q) => q[1]);
      this.detail.push({ b, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), m, i0, i1: m.ix.length, o: [null, null] });
      b.p.forEach((P, i) => {
        const Q = b.p[(i + 1) % b.p.length], { nx, nz, deep, l, trim } = r.wall[i], ux = (Q[0] - P[0]) / (l || 1), uz = (Q[1] - P[1]) / (l || 1);
        // two bands: the recessed ground floor, then the upper floors that hang over the five-foot way
        for (const [y0, y1, d, s0, s1] of deep || trim[0] + trim[1] ? [[0, CURB + 3.9, deep ? 2.3 : 0, ...trim], [CURB + 3.9, r.top + 1, 0, 0, 0]] : [[0, r.top + 1, 0, 0, 0]]) {
          const o = tri.p.length / 3, ax = P[0] - nx * d + ux * s0, az = P[1] - nz * d + uz * s0, bx = Q[0] - nx * d - ux * s1, bz = Q[1] - nz * d - uz * s1;
          tri.p.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
          tri.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      });
    }
    this.fixed(this.R.ColliderDesc.trimesh(new Float32Array(tri.p), new Uint32Array(tri.i)));
    for (const m of C.values()) m.far = this.mesh(m.geometry(), this.fm, true).geometry.index;
    for (const e of this.detail) e.ix = e.m.far.array.slice(e.i0, e.i1), (e.far = e.m.far), (e.m = null);
  }
  // shows or hides one building in the flat version of its square
  flat(e, on) {
    const a = e.far.array;
    if (on) a.set(e.ix, e.i0);
    else a.fill(0, e.i0, e.i1);
    e.far.addUpdateRange(e.i0, e.i1 - e.i0);
    e.far.needsUpdate = true;
  }
  // builds what is missing nearest the player, a little each frame, and drops what is left behind
  details(pos) {
    const D = [this.shellR || 100, this.detailR || 55], t = performance.now(), want = [];
    for (const e of this.detail) {
      const d = Math.hypot(Math.max(e.x0 - pos.x, 0, pos.x - e.x1), Math.max(e.z0 - pos.z, 0, pos.z - e.z1));
      for (let k = 0; k < 2; k++) {
        if (e.o[k] && d > D[k] + 20) {
          if (e.o[k].geometry) this.scene.remove(e.o[k]), e.o[k].geometry.dispose();
          e.o[k] = null;
          if (!k) this.flat(e, true);
        } else if (!e.o[k] && d < D[k]) want.push([d + k * 12, e, k]);
      }
    }
    if (!want.length) return;
    want.sort((a, b) => a[0] - b[0]);
    for (const [d, e, k] of want) {
      const m = new Mesher();
      building(e.b, k ? null : m, k ? m : null, this.kerbTo);
      e.o[k] = m.n ? this.mesh(m.geometry(), this.fm, !k || !!this.detailShadow) : {};
      if (!k) this.flat(e, false);
      if (performance.now() - t > (d < 25 ? 9 : 3)) break;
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
    const pn = (n) => A.props.getObjectByName(n), S = (this.sets = {}), L = (this.L = layout(city, this.lamps, this.bays, this.green)), F = this.R.ColliderDesc, K = this.dk;
    this.bays = this.bays.filter((b) => !L.taken.has(b.key));
    for (const n of ['trashbag', 'chair']) S[n] = this.nearSet(pn(n));
    const pm = propMaterial(), PB = (this.PB = new Batch(pm)), BB = (this.BB = new Batch(M.patch(new THREE.MeshStandardMaterial({ color: 0xd8d2c4 }), { key: 'bulb', emis: 'totalEmissiveRadiance+=vec3(1.,.78,.48)*uNight*7.;' }), false));
    this.batches.push(PB, BB);
    const gid = {}, geo = {}, GREY = new V3(0.5, 0.5, 0.5);
    this.lens = {};
    for (const o0 of [...A.props.children]) {
      const parts = [], n = o0.name;
      if (n === 'trashbag' || n === 'chair') continue;
      (o0.isMesh ? [o0] : o0.children).forEach((o) => {
        const mn = o.material.name, g = norm(o.geometry);
        if (mn === 'bulb') return void (gid.bulb = BB.geo(g));
        if (mn.startsWith('sig_')) return void (this.lens[mn[4]] = o.geometry);
        parts.push(g);
      });
      gid[n] = PB.geo((geo[n] = parts.length > 1 ? mergeGeometries(parts) : parts[0]));
    }
    // paint for the parts that differ from one copy to the next; a loose copy gets the colour baked in
    const TINT = Object.fromEntries(Object.entries({ red: 0xa8231c, blue: 0x1d4c93, green: 0x1f6b3f, yellow: 0xd29a1c, black: 0x15171a, silver: 0x9fa4a6 }).map(([k, h]) => { const c = new THREE.Color(h); return [k, new V3(c.r, c.g, c.b)]; })), baked = {};
    const loose = (n, c = 'red') => (baked[n + c] ||= (() => { const g = geo[n].clone(), a = g.attributes.color, t = TINT[c]; for (let i = 0; i < a.count; i++) if (a.getX(i) > 0.9 && a.getY(i) < 0.1 && a.getZ(i) > 0.9) a.setXYZ(i, t.x, t.y, t.z); return [g, pm]; })());
    const Q = (y) => ({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }), box = (p, y, a, b, c) => this.fixed(F.cuboid(a, b, c).setTranslation(p.x, y + b, p.z).setRotation(Q(p.yaw)));
    for (const l of this.lamps) {
      const m = mtx(l.x, CURB, l.z, l.yaw), a = PB.add(gid.lamp, null, m, GREY, 1e9, 320), b = BB.add(gid.bulb, null, m, null, 1e9, 320);
      this.addKnock({ ...l, y: CURB, r: 0.3, m: 120, hy: 3.6, min: 11, batch: [[PB, a], [BB, b]], geoM: () => loose('lamp'), col: this.fixed(F.cylinder(3.5, 0.14).setTranslation(l.x, 3.6, l.z)), kind: 'lamp' });
    }
    // [weight, radius, half height, seen from, half size of what you bump into]
    const KIND = { bin: [12, 0.36, 0.5, 130], binsteel: [30, 0.45, 0.5, 130], hydrant: [40, 0.3, 0.4, 110], bollard: [40, 0.12, 0.45, 100], cone: [3, 0.2, 0.35, 110], planter: [160, 0.7, 0.3, 140, [0.75, 0.28, 0.3]], utilbox: [90, 0.55, 0.6, 150, [0.5, 0.6, 0.2]], newsstand: [30, 0.6, 0.8, 110, [0.6, 0.8, 0.3]], shrine: [40, 0.35, 0.65, 100, [0.3, 0.6, 0.25]], table: [14, 0.45, 0.38, 80, [0.3, 0.37, 0.3]], stool: [1.5, 0.17, 0.22, 60], stall0: [90, 1, 1, 170, [0.95, 0.5, 0.42]], stall1: [80, 0.9, 1, 170, [0.8, 0.5, 0.4]], crates: [12, 0.5, 0.45, 90, [0.4, 0.4, 0.3]], gas: [15, 0.17, 0.33, 70], kapcai: [95, 0.45, 0.5, 95, [0.22, 0.5, 0.85]], bicycle: [14, 0.4, 0.5, 100] };
    for (const p of L.props) {
      const y = p.y ?? CURB;
      if (S[p.n]) {
        const e = { x: p.x, z: p.z, y, yaw: p.yaw, m: mtx(p.x, y, p.z, p.yaw) };
        S[p.n].items.push(e);
        this.addKnock({ ...p, y, r: 0.35, m: 4, hy: p.seat ? 0.43 : 0.25, kind: p.n, near: e, geo: S[p.n].prims, seats: p.seat && [[0, 0, 0]] });
        continue;
      }
      const k = KIND[p.n], e = PB.add(gid[p.n], null, mtx(p.x, y, p.z, p.yaw), TINT[p.c] || TINT.red, 1e9, (k?.[3] ?? 260) * K);
      if (p.n === 'busstop') { box({ ...p, x: p.x - Math.sin(p.yaw) * 0.5, z: p.z - Math.cos(p.yaw) * 0.5 }, y, 1.95, 1.3, 0.08); continue; }
      if (p.n === 'poletx') { box(p, y, 1.35, 4, 0.3); continue; }
      if (!k) continue;
      this.addKnock({ x: p.x, z: p.z, y, yaw: p.yaw, m: k[0], r: k[1], hy: k[2], batch: [[PB, e]], geoM: () => loose(p.n, p.c), kind: p.n, water: p.n === 'hydrant', col: k[4] && box(p, y, ...k[4]), seats: p.seat && [[0, 0, 0]] });
    }
    // the cross-arms stand across the street, the cables run along it
    for (const p of L.poles) PB.add(gid.pole, null, mtx(p.x, CURB, p.z, p.yaw + Math.PI / 2), GREY, 1e9, 340 * K), this.fixed(F.cylinder(3.5, 0.17).setTranslation(p.x, 3.6, p.z));
    const post = signs(L);
    this.scene.add(post);
    for (const q of L.signs) this.fixed(F.cylinder(1.2, 0.06).setTranslation(q.x, 1.3, q.z));
    // drain covers behind the pavement, bare soil round the trunks
    const dp = [], du = [], di = [], quad = (P, U) => { const k = dp.length / 3; P.forEach((q, i) => (dp.push(q[0], CURB + 0.012, q[1]), du.push(...U[i]))); di.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
    for (const d of L.drains) for (let i = 1; i < d.length; i++) { const a = d[i - 1], b = d[i], f = [[a[0], a[1]], [a[2], a[3]], [b[0], b[1]], [b[2], b[3]]], U = [[a[4], 0], [a[4], 1], [b[4], 0], [b[4], 1]], up = (f[1][0] - f[0][0]) * (f[2][1] - f[0][1]) - (f[1][1] - f[0][1]) * (f[2][0] - f[0][0]) > 0; up ? quad(f, U) : quad([f[1], f[0], f[3], f[2]], [U[1], U[0], U[3], U[2]]); }
    for (const [x, z, w] of L.pits) quad([[x - w, z - w], [x + w, z - w], [x - w, z + w], [x + w, z + w]], [[0, 2], [1, 2], [0, 2], [1, 2]]);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(du, 2)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(dp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); dg.setIndex(di);
    this.mesh(dg, drainMaterial());
    // signals stand on the left kerb of each approach
    const at = [];
    for (const g of city.signals) for (const a of g.into) {
      const q = a.path.at(a.len - a.t1 - 1.2, a.e.w / 2 + 0.6);
      if (city.surface(q.x, q.z) === 1) continue;
      const m = mtx(q.x, 0.1, q.z, Math.atan2(-q.fx, -q.fz));
      PB.add(gid.signal, null, m, GREY, 1e9, 260);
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
    const G = {}, K = this.dk, leaf = M.leafMaterial(A.leaf), B = (this.B = { bark: new Batch(M.barkMaterial()), leaf: new Batch(leaf) });
    this.batches.push(...Object.values(B));
    A.nature.traverse((o) => {
      if (!o.isMesh) return;
      const nm = (/_(hi|lo|far)$/.test(o.parent.name) ? o.parent : o).name.replace(/_(\d+)$/, ''), [, n, l] = nm.match(/^(.*)_(hi|lo|far)$/), role = o.material.name, g = norm(o.geometry), t = ((G[n] ||= {})[role] ||= [null, null, null]);
      if (n === 'grass0' || n === 'weed0') return void (t[0] = g);
      t[{ hi: 0, lo: 1, far: 2 }[l]] = B[role].geo(g);
    });
    this.G = G;
    const r = rng(78), WARM = { flame0: [1, 0.96, 0.8] };
    const put = (n, x, z, s, yaw, solid, y = CURB, maxD = 1e9) => {
      const m = mtx(x, y - 0.03, z, yaw, s), q = 0.80 + r() * 0.34, w = (r() - 0.5) * 0.16, c = WARM[n] || [1, 1, 1], col = new V3(q * (1 + w) * c[0], q * c[1], q * (1 - w) * c[2]), small = maxD < 1e9;
      for (const role in G[n]) { const [hi, lo, far] = G[n][role]; B[role].add(hi, lo, m, col, (small ? 16 : 34) * K, maxD, role === 'leaf' ? far : null, small && far == null ? 1e9 : 105 * K); }
      if (solid) this.fixed(this.R.ColliderDesc.cylinder(2, solid * s).setTranslation(x, y + 2, z));
    };
    this.put = put;
    const TRUNK = { rain0: 0.55, rain1: 0.45, angsana0: 0.28, angsana1: 0.24, flame0: 0.24, royal0: 0.24, coco0: 0.2, coco1: 0.2, frang0: 0.16 };
    const clay = new THREE.MeshStandardMaterial({ color: 0x8e4a2f, roughness: 0.85 }), pot = new Batch(M.patch(clay, { key: 'pot', map: 'diffuseColor.rgb*=.7+.5*vns(vWP.xz*9.+vWP.y*7.);' })), pg = pot.geo(norm(new THREE.CylinderGeometry(0.24, 0.17, 0.38, 12).translate(0, 0.19, 0)));
    this.batches.push(pot);
    for (const t of this.L.trees) {
      if (t.pot) { pot.add(pg, null, mtx(t.x, CURB, t.z, 0, t.s), null, 1e9, 70 * K); put(t.n, t.x, t.z, t.s, t.yaw, 0, CURB + 0.33 * t.s, 60 * K); } else put(t.n, t.x, t.z, t.s, t.yaw, TRUNK[t.n], CURB, t.n === 'hedge0' ? 130 * K : 1e9);
    }
    for (const p of this.L.props) if (p.plant) put(p.plant, p.x, p.z, p.plant === 'bush0' ? 0.62 : 0.5, p.yaw, 0, CURB + 0.42, 120 * K);
    if (K > 0.6) this.grass = new Grass(this.scene, leaf, [G.grass0.leaf[0], G.weed0.leaf[0]], this.green, K >= 1 ? 26 : 17);
    this.wires();
  }
  // power and phone cables sagging from pole to pole, and down to the shops
  wires() {
    const p = [], r = rng(15), sag = (a, b, n, d) => {
      const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * d * t * (1 - t), a[2] + (b[2] - a[2]) * t];
      for (let i = 0; i < n; i++) p.push(...at(i / n), ...at((i + 1) / n));
    };
    const P = (q, o, h) => [q.x + Math.sin(q.yaw) * o, CURB + h, q.z + Math.cos(q.yaw) * o];
    for (const [a, b] of this.L.spans) {
      const f = Math.cos(a.yaw - b.yaw) < 0 ? -1 : 1;
      for (const o of [-0.75, 0, 0.75]) sag(P(a, o, 9.24), P(b, o * f, 9.24), 8, 0.45 + r() * 0.12);
      for (const o of [-0.5, 0.5]) sag(P(a, o, 8.6), P(b, o * f, 8.6), 8, 0.6 + r() * 0.2);
      for (const h of [7.3, 7.24, 6.7]) sag(P(a, 0.1, h), P(b, 0.1 * f, h), 8, 0.7 + r() * 0.5);
    }
    const F = city.fronts();
    for (const q of this.L.poles) {
      let n = 0;
      for (const f of F) { const d = Math.hypot(f.x - q.x, f.z - q.z); if (d > 13 || r() < 0.55 || n > 3) continue; n++; sag(P(q, 0.1, 7.2 - r() * 0.4), [f.x, CURB + 4.5 + r() * 0.8, f.z], 6, 0.3 + r() * 0.5); }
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
  // ----- outside the playable city: low roofs and trees, then limestone hills, then the mountains -----
  async beyond() {
    const { x0, x1, z0, z1 } = city.box, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = rng(6);
    const s = new THREE.Shape(); s.moveTo(-6000, -6000); s.lineTo(6000, -6000); s.lineTo(6000, 6000); s.lineTo(-6000, 6000);
    const h = new THREE.Path(); h.moveTo(x0 - cx, z0 - cz); h.lineTo(x0 - cx, z1 - cz); h.lineTo(x1 - cx, z1 - cz); h.lineTo(x1 - cx, z0 - cz); s.holes.push(h);
    this.mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2).scale(1, 1, 1), M.yardMaterial('far')).position.set(cx, CURB - 0.02, cz);
    const H = hills(), G = this.G, N = ['rain0', 'rain1', 'angsana0', 'angsana1', 'flame0', 'coco0', 'royal0', 'banana0'];
    // trees out there never move or change shape: crossed pictures, one mesh per slice of the horizon
    const cut = new Map(), pair = {};
    for (const [x, z] of suburbs(this.scene, H)) {
      const n = N[Math.floor(r() * r() * 8)], k = n + Math.floor((Math.atan2(z - cz, x - cx) + Math.PI) / 1.05);
      (cut.get(k) || cut.set(k, { n, l: [] }).get(k)).l.push([x, z]);
    }
    for (const { n, l } of cut.values()) {
      const f = this.B.leaf.geos[G[n].leaf[2]], g = (pair[n] ||= mergeGeometries([f, f.clone().rotateY(Math.PI / 2)])), m = new THREE.InstancedMesh(g, this.B.leaf.mat, l.length), c = new THREE.Color();
      l.forEach(([x, z], i) => { const q = 0.62 + r() * 0.42, w = (r() - 0.5) * 0.2; m.setMatrixAt(i, mtx(x, CURB - 0.1, z, r() * 6.3, 0.8 + r() * 0.5)); m.setColorAt(i, c.setRGB(q * (1 + w), q, q * (1 - w))); });
      m.computeBoundingSphere();
      this.scene.add(m);
    }
    const K = new Batch(karstMaterial(), false), id = {};
    (await loadModel('assets/city/karst.glb')).scene.traverse((o) => { if (o.isMesh) { const g = norm(o.geometry); g.deleteAttribute('color'); id[o.name] = K.geo(g); } });
    for (const q of H) K.add(id[`karst${q.n}_hi`], id[`karst${q.n}_lo`], mtx(q.x, -3, q.z, q.yaw, q.s), null, 1500 * this.dk);
    this.batches.push(K);
    this.scene.add(ranges());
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
      const m = new THREE.Mesh(...k.geoM());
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
    this.grass?.update(cam.position.x, cam.position.z);
  }
  update(dt, pos) {
    this.t += dt;
    this.details(pos);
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
        const L = s.items.filter((e) => !e.dead && Math.hypot(e.x - pos.x, e.z - pos.z) < 60).slice(0, s.max);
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
