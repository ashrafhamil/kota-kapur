// Makes the cloud sheet, the asphalt textures and the road decal sheets from CC0 sources.
// node tools/ground.mjs CLOUDS.hdr STORM.hdr asphalt_diff.jpg asphalt_nor_gl.jpg   (Poly Haven files, see CREDITS.md)
import fs from 'fs'; import sharp from 'sharp'; import { FloatType } from 'three'; import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
const out = 'public/assets/tex/', [clouds, storm, diff, nor] = process.argv.slice(2), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hdr = (f) => { const b = fs.readFileSync(f); return new HDRLoader().setDataType(FloatType).parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const pct = (a, p) => { const s = Float32Array.from(a).sort(); return s[Math.floor(p * (s.length - 1))]; };

// ----- clouds: red = how much cloud, green = how bright it is; the overcast has its own small sheet. Upper half of the sky only. -----
if (clouds) {
  const A = hdr(clouds), B = hdr(storm), W = A.width, H = A.height >> 1, px = new Uint8Array(W * H * 3), st = new Uint8Array(W * H);
  let sun = [0, 0, 0]; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 4, l = A.data[k] + A.data[k + 1]; if (l > sun[0]) sun = [l, i, j]; }
  const S = [((sun[1] + 0.5) / W) * 2 * Math.PI, (1 - (sun[2] + 0.5) / A.height * 2) * Math.PI / 2]; console.log('sun u', (sun[1] + 0.5) / W, 'elevation', S[1] * 57.3);
  const L = (d, k) => d[k] * 0.3 + d[k + 1] * 0.5 + d[k + 2] * 0.2;
  // clear sky is the bluest a row gets; those limits are smoothed over neighbouring rows so they leave no bands
  const lim = [[], [], [], []], smooth = (a) => a.map((_, j) => { let s = 0, w = 0; for (let d = -120; d <= 120; d += 4) { const v = a[Math.min(H - 1, Math.max(8, j + d))], g = Math.exp(-d * d / 4000); s += v * g; w += g; } return s / w; });
  for (let j = 0; j < H; j++) { const sat = [], lum = [], dark = []; for (let i = 0; i < W; i += 4) { const k = (j * W + i) * 4; sat.push(A.data[k] / (A.data[k + 2] + 1e-5)); lum.push(L(A.data, k)); dark.push(L(B.data, k)); } lim[0].push(pct(sat, 0.06)); lim[1].push(pct(sat, 0.985)); lim[2].push(pct(lum, 0.985)); lim[3].push(pct(dark, 0.5)); }
  const cap = pct(lim[2], 0.5) * 1.15; lim[2] = lim[2].map((v) => Math.min(v, cap)); // the sun itself must not darken the clouds beside it
  const [blues, whites, tops, mids] = lim.map(smooth);
  for (let j = 0; j < H; j++) {
    const el = (1 - (j + 0.5) / H) * Math.PI / 2, blue = blues[j], white = Math.max(blue + 0.2, whites[j]), top = tops[j], mid = mids[j];
    for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4, az = ((i + 0.5) / W) * 2 * Math.PI, mu = Math.sin(el) * Math.sin(S[1]) + Math.cos(el) * Math.cos(S[1]) * Math.cos(az - S[0]), r = A.data[k] / (A.data[k + 2] + 1e-5), glow = Math.exp(-(1 - mu) * 22) * 0.55 + Math.exp(-(1 - mu) * 3) * 0.12;
      const a = ss(blue + (white - blue) * (0.14 + glow), blue + (white - blue) * (0.66 + glow * 0.5), r), l = L(A.data, k), o = (j * W + i) * 3;
      px[o] = a * 255; px[o + 1] = clamp(Math.sqrt(clamp(l / (top * (1 + glow * 3)), 0, 1.4) / 1.4)) * 255; px[o + 2] = px[o + 1]; st[j * W + i] = clamp(0.5 * Math.sqrt(L(B.data, k) / mid)) * 255;
    }
  }
  await sharp(st, { raw: { width: W, height: H, channels: 1 } }).resize(W / 4, H / 4).blur(0.8).webp({ quality: 84, effort: 6 }).toFile(out + 'storm.webp');
  await sharp(px, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 82, smartSubsample: true, effort: 6 }).toFile(out + 'clouds.webp');
}
// ----- asphalt: brightness around .5 without the photo's own large shading, so it can tint any road -----
if (diff) {
  const n = 1024, a = await sharp(diff).resize(n, n).greyscale().raw().toBuffer(), b = await sharp(await sharp(a, { raw: { width: n, height: n, channels: 1 } }).extend({ top: 200, bottom: 200, left: 200, right: 200, extendWith: 'repeat' }).png().toBuffer()).blur(60).extract({ left: 200, top: 200, width: n, height: n }).greyscale().raw().toBuffer(), c = new Uint8Array(n * n);
  for (let i = 0; i < c.length; i++) c[i] = clamp(127 * Math.pow(a[i] / b[i], 1.15), 0, 255);
  await sharp(c, { raw: { width: n, height: n, channels: 1 } }).webp({ quality: 80, effort: 6 }).toFile(out + 'asphalt_grain.webp'); await sharp(nor).resize(n, n).webp({ quality: 82, effort: 6 }).toFile(out + 'asphalt_grain_nor.webp');
}
// ----- decals: 128 leaves the road as it is, darker darkens it, brighter lightens it -----
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) / (0x7fffff + 1);
const P = Array.from({ length: 65536 }, rnd), v2 = (x, y, w = 256) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), q = (a, b) => P[(((b % w) + w) % w) * 256 + (((a % w) + w) % w)]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; };
const fbm = (x, y, w = 256) => v2(x, y, w) * 0.5 + v2(x * 2 + 9, y * 2, w) * 0.27 + v2(x * 4, y * 4 + 5, w) * 0.15 + v2(x * 8 + 3, y * 8, w) * 0.08;
const N = 1024, C = 256, D = new Uint8Array(N * N).fill(128), cell = (n, f) => { for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = (i + 0.5) / C * 2 - 1, y = (j + 0.5) / C * 2 - 1, e = ss(1, 0.94, Math.max(Math.abs(x), Math.abs(y))); D[((n >> 2) * C + j) * N + (n & 3) * C + i] = clamp(128 + (f(x, y, n * 37) - 1) * 128 * e, 2, 255); } };
const grain = (x, y, s) => 0.86 + 0.28 * fbm(x * 40 + s, y * 40);
// round iron covers with a raised pattern and a tarred ring
const cover = (pat) => (x, y, s) => { const r = Math.hypot(x, y), g = grain(x, y, s); if (r > 0.92) return 1; if (r > 0.74) return 1 - 0.35 * ss(0.92, 0.84, r) * (0.7 + 0.6 * fbm(x * 5 + s, y * 5)); if (r > 0.70) return 0.16; if (r > 0.64) return 0.62 * g; return (pat(x, y, r) ? 0.72 : 0.34) * g * (0.85 + 0.3 * fbm(x * 3, y * 3 + s)); };
cell(0, cover((x, y, r) => r > 0.6 ? 0 : (Math.floor(x * 9 + 50) + Math.floor(y * 9 + 50)) % 2 && Math.abs((x * 9) % 1) > 0.18 && Math.abs((y * 9) % 1) > 0.18)); cell(1, cover((x, y, r) => (r * 9) % 1 > 0.45 || Math.abs((Math.atan2(y, x) * 8) / Math.PI % 1) < 0.14));
cell(2, (x, y, s) => { const m = Math.max(Math.abs(x), Math.abs(y)), g = grain(x, y, s); if (m > 0.86) return 1; if (m > 0.8) return 0.2; const a = Math.abs(x) < 0.02; return (a ? 0.15 : (Math.floor((x + y) * 11 + 50) + Math.floor((x - y) * 11 + 50)) % 2 ? 0.66 : 0.42) * g; });
cell(3, (x, y, s) => { const g = grain(x, y, s); if (Math.abs(x) > 0.92 || Math.abs(y) > 0.62) return 1; if (Math.abs(x) > 0.84 || Math.abs(y) > 0.5) return 0.6 * g; return Math.abs(((x + 1) * 9) % 1 - 0.5) < 0.27 ? 0.05 : 0.55 * g; });
for (const n of [4, 5, 6]) cell(n, (x, y, s) => { const r = Math.hypot(x, y * (1 + 0.2 * (n - 4))) + (fbm(x * 2.2 + s, y * 2.2) - 0.5) * 0.9, d = fbm(x * 9 + s, y * 9); return 1 - 0.62 * ss(0.72, 0.1, r) * (0.55 + 0.6 * d) - 0.45 * ss(0.68, 0.76, fbm(x * 7 + s * 2, y * 7)) * ss(0.95, 0.5, Math.hypot(x, y)); });
cell(7, (x, y, s) => { const r = Math.hypot(x, y) + (fbm(x * 3 + s, y * 3) - 0.5) * 0.7; return 1 - 0.3 * ss(0.8, 0.7, r) + 0.12 * ss(0.62, 0.3, r) * fbm(x * 6, y * 6 + s); });
for (const n of [8, 9]) cell(n, (x, y, s) => { const w = (fbm(x * 3 + s, y * 3) - 0.5) * 0.06, m = Math.max(Math.abs(x), Math.abs(y)) + w, g = 0.8 + 0.4 * fbm(x * 30 + s, y * 30); if (m > 0.9) return 1; if (m > 0.84) return 0.42; return (n === 8 ? 0.62 : 0.80) * g * (0.88 + 0.25 * fbm(x * 2 + s, y * 2)); });
const crack = (x, y, s, f, w) => { const a = fbm(x * f + s, y * f) + 0.35 * (v2(x * f * 7 + s, y * f * 7) - 0.5) * 0.3; return ss(w, w * 0.25, Math.abs(a - 0.5)); };
cell(10, (x, y, s) => { const e = ss(0.95, 0.4, Math.hypot(x, y)); let m = 9, m2 = 9; for (let i = 0; i < 90; i++) { const px = P[i * 2 + 400] * 2 - 1, py = P[i * 2 + 401] * 2 - 1, d = Math.hypot(x - px + (v2(x * 12, y * 12) - 0.5) * 0.07, y - py + (v2(x * 12 + 40, y * 12) - 0.5) * 0.07); if (d < m) (m2 = m), (m = d); else if (d < m2) m2 = d; } return 1 - 0.62 * ss(0.030, 0.004, m2 - m) * e - 0.12 * e; });
cell(11, (x, y, s) => { const c = x + (fbm(y * 3 + s, 3) - 0.5) * 0.9 + (v2(y * 26 + s, 1) - 0.5) * 0.09, e = ss(1, 0.8, Math.abs(y)); return 1 - 0.68 * ss(0.032, 0.008, Math.abs(c) * (1 + 0.8 * v2(y * 9, 4))) * e - 0.10 * ss(0.3, 0, Math.abs(c)) * e; });
cell(12, (x, y, s) => { const e = ss(1, 0.5, Math.abs(y)); let k = 0; for (const o of [-0.62, 0.62]) k += ss(0.17, 0.11, Math.abs(x - o)) * (0.55 + 0.45 * ss(0.2, 0.6, Math.abs(((x - o) * 22 + 50) % 1))); return 1 - 0.5 * k * e * (0.5 + 0.7 * fbm(x * 8 + s, y * 2)); });
cell(13, (x, y, s) => { const c = x + (fbm(y * 2 + s, 7) - 0.5) * 0.6; return 1 - 0.55 * ss(0.075, 0.055, Math.abs(c) + (v2(y * 14 + s, 9) - 0.5) * 0.03) * ss(1, 0.85, Math.abs(y)); });
cell(14, (x, y, s) => { let k = 0; for (let i = 0; i < 46; i++) { const px = P[i * 3 + 900] * 1.7 - 0.85, py = P[i * 3 + 901] * 1.7 - 0.85, r = 0.015 + 0.05 * P[i * 3 + 902] ** 2; k = Math.max(k, ss(r, r * 0.6, Math.hypot(x - px, y - py))); } return 1 - 0.5 * k; });
cell(15, (x, y, s) => { let k = 1; for (let i = 0; i < 70; i++) { const px = P[i * 4 + 1500] * 1.8 - 0.9, py = P[i * 4 + 1501] * 1.8 - 0.9, a = P[i * 4 + 1502] * 6.3, c = Math.cos(a), n = Math.sin(a), u = (x - px) * c + (y - py) * n, w = -(x - px) * n + (y - py) * c; if ((u / 0.045) ** 2 + (w / 0.018) ** 2 < 1) k = 0.55 + 1.35 * P[i * 4 + 1503]; } return k; });
await sharp(D, { raw: { width: N, height: N, channels: 1 } }).webp({ quality: 86, effort: 6 }).toFile(out + 'road_marks.webp');
// ----- strips that repeat along the road: left half a lane (wheel tracks and drips), right half the gutter (kerb at the left edge) -----
const Wx = 256, Wy = 1024, E = new Uint8Array(Wx * Wy);
for (let j = 0; j < Wy; j++) for (let i = 0; i < Wx; i++) {
  const y = j / Wy, g = (a, f, s) => { const n = (q) => fbm(a * f + s, q); return n(y * f * 4) * (1 - y) + n((y - 1) * f * 4) * y; }; let v;
  if (i < 128) { const x = (i + 0.5) / 64 - 1, t = ss(0.27, 0.06, Math.abs(Math.abs(x) - 0.5)), o = ss(0.2, 0.02, Math.abs(x)); v = 1 - 0.26 * t * (0.45 + g(x, 3, 1)) - 0.42 * o * ss(0.32, 0.72, g(x, 5, 20)) + 0.10 * ss(0.7, 0.95, Math.abs(x)) * g(x, 6, 50); v = 1 + (v - 1) * ss(1, 0.86, Math.abs(x)); }
  else { const x = (i - 127.5) / 128, n = g(x * 0.6, 7, 80); v = 1 - 0.62 * ss(0.55, 0.0, x + (n - 0.5) * 0.7) + 0.16 * ss(0.25, 0.5, x) * ss(1, 0.6, x) * g(x, 11, 130); v = 1 + (v - 1) * ss(1, 0.7, x); }
  E[j * Wx + i] = clamp(v * 128, 2, 255); }
await sharp(E, { raw: { width: Wx, height: Wy, channels: 1 } }).webp({ quality: 84, effort: 6 }).toFile(out + 'road_wear.webp');
