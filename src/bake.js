// Light worked out ahead of time for the whole city, so every quality level gets it for one texture read:
// lamp pools, how much sky the ground sees (dark five-foot ways, lanes and wall feet), and sun shadows past the reach of the shadow map.
import * as THREE from 'three';
import { city, CURB } from './city.js';
const HK = 3, CELL = 2; // shadow heights are stored in thirds of a metre, on a 2 m grid
const blur = (a, W, H, r) => {
  const t = new Float32Array(a.length), k = 1 / (2 * r + 1);
  for (let j = 0; j < H; j++) for (let i = -r, s = 0, o = j * W; i < W + r; i++) {
    s += (i + r < W ? a[o + i + r] : 0) - (i > r ? a[o + i - r - 1] : 0);
    if (i >= 0 && i < W) t[o + i] = s * k;
  }
  for (let i = 0; i < W; i++) for (let j = -r, s = 0; j < H + r; j++) {
    s += (j + r < H ? t[(j + r) * W + i] : 0) - (j > r ? t[(j - r - 1) * W + i] : 0);
    if (j >= 0 && j < H) a[j * W + i] = s * k;
  }
  return a;
};
export class CityLight {
  // lamps: { x, z, yaw, led }; trees: { x, z, r, y } crowns; shops: { x, z, yaw } lit fronts
  constructor(lamps, trees, shops) {
    const { x0, z0, x1, z1 } = city.box, W = (this.W = x1 - x0), H = (this.H = z1 - z0), tall = new Uint8Array(W * H);
    for (const b of city.buildings) {
      const h = b.top || CURB + 3.9 + (b.l - 1) * 3.7;
      this.fill(b.p, x0, z0, (o) => (tall[o] = Math.max(tall[o], Math.min(255, h * HK))));
    }
    const near = new Float32Array(W * H), wide = new Float32Array(W * H), leaf = new Float32Array(W * H);
    for (let i = 0; i < near.length; i++) if (tall[i]) (near[i] = 1), (wide[i] = Math.min(1, tall[i] / HK / 11));
    for (const t of trees) this.disc(t.x - x0, t.z - z0, t.r * 0.8, (o) => (leaf[o] = 1));
    blur(blur(near, W, H, 1), W, H, 1), blur(blur(wide, W, H, 6), W, H, 6), blur(leaf, W, H, 2);
    // red: lamp light, green: open sky, blue: how white the nearest lamps are, alpha: lit shopfronts
    const d = new Uint8Array(W * H * 4);
    for (let i = 0; i < near.length; i++) {
      d[i * 4 + 1] = 255 * (1 - 0.92 * Math.min(1, near[i] * 1.05)) * (1 - 0.42 * wide[i]) * (1 - 0.38 * leaf[i]);
    }
    const glow = (l, out, R, peak, k, cut, white) => {
      const lx = l.x + Math.sin(l.yaw) * out - x0, lz = l.z + Math.cos(l.yaw) * out - z0;
      for (let j = Math.max(0, Math.floor(lz - R)); j < Math.min(H, lz + R); j++) for (let i = Math.max(0, Math.floor(lx - R)); i < Math.min(W, lx + R); i++) {
        const r2 = (i + 0.5 - lx) ** 2 + (j + 0.5 - lz) ** 2, v = peak / (1 + r2 * k) - cut, o = (j * W + i) * 4;
        if (v <= 0) continue;
        d[o + 2] = (d[o + 2] * d[o] + 255 * white * v) / (d[o] + v);
        d[o] = Math.min(255, d[o] + v);
      }
    };
    for (const l of lamps) glow(l, 1.8, 24, 200, 0.03, 9, l.led ? 1 : 0);
    for (const s of shops) {
      glow(s, 0.6, 7, 120, 0.16, 13, 0.4);
      const lx = s.x - x0, lz = s.z - z0;
      for (let j = Math.max(0, Math.floor(lz - 4)); j < Math.min(H, lz + 4); j++) for (let i = Math.max(0, Math.floor(lx - 4)); i < Math.min(W, lx + 4); i++) {
        const o = (j * W + i) * 4 + 3;
        d[o] = Math.max(d[o], 255 * (1 - Math.hypot(i + 0.5 - lx, j + 0.5 - lz) / 3.6));
      }
    }
    const t = (this.map = new THREE.DataTexture(d, W, H, THREE.RGBAFormat));
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    // the coarser grid the sun sweeps over
    const w = (this.w = Math.ceil(W / CELL)), h = (this.h = Math.ceil(H / CELL)), g = (this.g = new Float32Array(w * h));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = tall[Math.min(H - 1, j * CELL + 1) * W + Math.min(W - 1, i * CELL + 1)] / HK;
    for (const t of trees) this.disc((t.x - x0) / CELL, (t.z - z0) / CELL, (t.r * 0.62) / CELL, (o) => (g[o] = Math.max(g[o], t.y + t.r * 0.4)), w, h);
    this.s = new Float32Array(w * h);
    const q = (this.sun = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat));
    q.magFilter = q.minFilter = THREE.LinearFilter;
    q.unpackAlignment = 1;
    q.needsUpdate = true;
    this.at = new THREE.Vector3(9, 0, 0);
    this.row = -1;
  }
  fill(p, x0, z0, f) {
    let lo = 1e9, hi = -1e9;
    for (const q of p) (lo = Math.min(lo, q[1])), (hi = Math.max(hi, q[1]));
    for (let j = Math.max(0, Math.floor(lo - z0)); j <= Math.min(this.H - 1, Math.ceil(hi - z0)); j++) {
      const z = j + 0.5 + z0, X = [];
      for (let i = 0, k = p.length - 1; i < p.length; k = i++) if (p[i][1] > z !== p[k][1] > z) X.push(((p[k][0] - p[i][0]) * (z - p[i][1])) / (p[k][1] - p[i][1]) + p[i][0]);
      X.sort((a, b) => a - b);
      for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.round(X[i] - x0)); x < Math.min(this.W, Math.round(X[i + 1] - x0)); x++) f(j * this.W + x);
    }
  }
  disc(x, z, r, f, W = this.W, H = this.H) {
    for (let j = Math.max(0, Math.floor(z - r)); j <= Math.min(H - 1, z + r); j++) for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(W - 1, x + r); i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - z) ** 2 < r * r) f(j * W + i);
  }
  // share of the ground around a point that lies in shadow, 0..1
  shade(x, z) {
    const { x0, z0 } = city.box, d = this.sun.image.data;
    let n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) n += d[Math.floor((z - z0) / CELL + j * 4) * this.w + Math.floor((x - x0) / CELL + i * 4)] > 4 ? 1 : 0;
    return n / 25;
  }
  // k points at the sun. Each line of the grid takes the shadow height of the line before it, less the drop of the ray. A few lines per frame.
  step(k, all) {
    if (this.row < 0) {
      if (k.y < 0.03 || this.at.distanceToSquared(k) < 2e-4) return;
      this.at.copy(k);
      this.row = 0;
    }
    const { w, h, g, s, at } = this, L = Math.hypot(at.x, at.z) || 1e-4, x = at.x / L, z = at.z / L, tan = at.y / L, flip = Math.abs(x) > Math.abs(z), a = flip ? x : z, b = flip ? z : x, n = flip ? w : h, m = flip ? h : w;
    const up = a > 0, sh = b / Math.abs(a), drop = Math.hypot(1, sh) * CELL * tan, I = flip ? (r, c) => c * w + r : (r, c) => r * w + c, si = Math.floor(sh), sf = sh - si;
    for (let e = all ? n : Math.min(n, this.row + 24); this.row < e; this.row++) {
      const r = up ? n - 1 - this.row : this.row, p = up ? r + 1 : r - 1;
      for (let c = 0; c < m; c++) {
        const o = I(r, c), c0 = c + si;
        let v = 0;
        if (this.row && c0 >= 0 && c0 + 1 < m) v = s[I(p, c0)] * (1 - sf) + s[I(p, c0 + 1)] * sf - drop;
        s[o] = Math.max(g[o], v, 0);
      }
    }
    if (this.row < n) return;
    this.row = -1;
    const d = this.sun.image.data;
    for (let i = 0; i < d.length; i++) d[i] = Math.min(255, s[i] * HK);
    this.sun.needsUpdate = true;
  }
}
