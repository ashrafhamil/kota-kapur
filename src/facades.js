// Ipoh shophouses and town blocks, built from the real footprints. Each shop is planned from a seed, then drawn twice:
// a shell with its walls, openings and roof that is always there, and the small things (shutters, pipes, goods) only near the player.
import { CURB, city, rng } from './city.js';
import { Face, FarFace, L, billCell, dateCell, signCell, tallCell } from './facadekit.js';
import { KIND, SIGNS, TALL } from './signs.js';
export { Mesher, T, facadeMaterial, loadFacades } from './facadekit.js';
// signs for the shops you can walk into; `src/spots.js` puts them on their buildings
export const OWN = ['RUMAH SEWA ABANG LONG', 'KOPITIAM SERI PELANGI', 'BUTIK MELATI', 'KEDAI SENAPANG RIMBA', 'BENGKEL ABANG LAN', 'KEDAI RUNCIT PAK MAT', 'KEDAI EMAS DELIMA', 'PAJAK GADAI MAJU', 'KEDAI JAM WAKTU', 'FARMASI SIHAT SELALU'];
export const NAMES = SIGNS.map((s) => s[0]);
export const signId = (n) => NAMES.indexOf(n);
const RND = SIGNS.length - OWN.length;
const seen = new Map(), lin = (h) => seen.get(h) || seen.set(h, [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; })).get(h);
const pal = (...a) => a.map(lin);
// lime wash: mostly creams and whites, some pastels, a few strong colours
const LIME = pal(0xf3ead6, 0xf6f2e8, 0xefe2c4, 0xf4f1ea, 0xd3e4e6, 0xd2e4d6, 0xf0d6ca, 0xf3e4ae, 0xb9d8d2, 0xc9d3e8, 0xf0d2ae, 0xe6e4dc, 0xf7f5f0, 0xe9ddc9, 0xdfe6d4, 0xe3a48c, 0xb3c9ad, 0xe8c479, 0x9fc3cf);
const TRIM = pal(0xf8f6f0, 0xf4eedf, 0xf8f6f0, 0xe9e4d8, 0xc9d8d0);
const SHANG = pal(0xcfc6b4, 0xd8d2c4, 0xc2bcae, 0xe2dccd, 0xd9c9b0);
const TIM = pal(0x3d5c4e, 0x5d4334, 0x536a7a, 0x6e3a33, 0x66777a, 0x56807a, 0xd9d3c4, 0x8a8f86, 0x3a4a40, 0x8d7550);
const MOD = pal(0xe9e6de, 0xdcd8cc, 0xcfd3d3, 0xefe8d8, 0xd9cdb9, 0xc3c7c6, 0xe7d9c8, 0xd6dfe2);
const TILE = pal(0x8fb5b8, 0xd8c58a, 0xc9d6c4, 0xe8e6de, 0xb98a72, 0x7f9fbe);
const METAL = pal(0x9aa0a2, 0x6f8a93, 0x7c8f7a, 0xb9b4a6, 0x5f6f7c, 0x8a5a48);
const W = [1, 1, 1], CON = [0.86, 0.84, 0.8], DARK = [0.018, 0.019, 0.02], ALU = [0.42, 0.44, 0.45], PVC = [0.62, 0.63, 0.62];
export const FH = 3.7, G0 = 3.9, FIVE = 2.3;
const pick = (a, r) => a[Math.floor(r() * a.length)], dim = (c, k) => c.map((v) => v * k), hyp = Math.hypot;

// ----- small things, drawn on the detail mesh -----
function aircon(d, t, y, o, r) {
  const w = 0.42;
  d.box(t - w, t + w, y, y + 0.58, o + 0.08, o + 0.38, L.flat, [0.72, 0.72, 0.69], { gr: 0.3 }, 'lrud');
  d.rect(t - w, t + w, y, y + 0.58, o + 0.38, L.ac, W, { uv: [0, 0, 1, 1], gr: 0.25 });
  for (const s of [-0.3, 0.3]) d.box(t + s - 0.02, t + s + 0.02, y - 0.05, y, o, o + 0.4, L.flat, [0.3, 0.3, 0.3], {}, 'flrd');
  d.pole(t + w - 0.06, o + 0.03, 0.025, y - 1.1 - r() * 1.2, y + 0.1, L.flat, [0.75, 0.74, 0.7], {}, 4);
  // the stain it leaves on the wall
  d.rect(t - 0.3, t + 0.34, y - 1.5, y, o + 0.006, L.plaster, dim(d.col || W, 0.86), { grs: [0.25, 0.25, 1.1, 1.1] });
}
function pipe(d, t, o, y0, y1, c = PVC) {
  d.pole(t, o + 0.08, 0.05, y0, y1, L.flat, c, { gr: 0.4 });
  for (let y = y0 + 1; y < y1; y += 2.6) d.box(t - 0.08, t + 0.08, y, y + 0.05, o, o + 0.14, L.flat, dim(c, 0.7), {}, 'flr');
}
function plant(d, t, y, o, r, s = 1) {
  const g = pick([[0.10, 0.2, 0.05], [0.14, 0.24, 0.06], [0.07, 0.15, 0.04]], r);
  if (!d.m) return void Array.from({ length: 27 }, r);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.3 + r(), l = (0.18 + r() * 0.3) * s, x = Math.cos(a) * l, z = Math.abs(Math.sin(a)) * l, h = (r() - 0.25) * 0.4 * s, P = [d.p(t - 0.03, y, o), d.p(t + 0.03, y, o), d.p(t + x + 0.02, y + h, o + z), d.p(t + x * 0.6, y + h * 0.7 + 0.1 * s, o + z * 0.6)];
    d.m.face(P, [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], L.flat, g, 1, 0);
    d.m.face([...P].reverse(), [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1], L.flat, dim(g, 0.8), 1, 0);
  }
}
const cornice = (f, t0, t1, y, o, steps, c) => { let q = y; for (const [h, p] of steps) f.box(t0, t1, q, (q += h), o, o + p, L.plaster, c, { gr: 0.12 }); };
// what stands outside a shop of this kind
function goods(d, a, b, o, kind, r) {
  const put = (t, w, h, dp, ly, c, y = CURB) => d.box(t - w / 2, t + w / 2, y, y + h, o + 0.04, o + 0.04 + dp, ly, c, { ao: 0.8, gl: 0.7 }, 'flru'), CL = pal(0xc8382c, 0x2f6db0, 0x3a8a4d, 0xe0a326, 0xd9d4c6, 0x7a4a2c);
  for (const [t, dir] of [[a + 0.3, 1], [b - 0.3, -1]]) {
    if (kind === KIND.runcit || kind === KIND.besi || kind === KIND.motor) {
      const n = 1 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) { const c = pick(CL, r), w = 0.34 + r() * 0.14; put(t + dir * (i % 2) * 0.1, w, 0.26, 0.36, i % 2 ? L.flat : L.wood, i % 2 ? c : [0.55, 0.4, 0.26], CURB + 0.02 + i * 0.27); }
      if (kind === KIND.runcit && r() < 0.6) for (const q of [0, 0.36]) d.pole(t + dir * (0.45 + q), o + 0.24, 0.16, CURB, CURB + 0.6, L.flat, pick(CL, r), { ao: 0.8, gl: 0.6 }, 8);
      if (kind === KIND.motor) for (let i = 0; i < 4; i++) d.pole(t + dir * 0.55, o + 0.34, 0.31, CURB + i * 0.19, CURB + i * 0.19 + 0.17, L.flat, [0.03, 0.03, 0.03], { ao: 0.8 }, 10);
      if (kind === KIND.besi) for (let i = 0; i < 4; i++) d.pole(t + dir * (0.3 + i * 0.07), o + 0.1, 0.025, CURB, CURB + 1.7 + r() * 0.6, L.flat, pick([PVC, [0.6, 0.35, 0.1], ALU], r), {}, 4);
    } else if (kind === KIND.kain) {
      const x = t + dir * 0.1; d.pole(x, o + 0.3, 0.02, CURB, CURB + 1.5, L.flat, ALU, {}, 4);
      for (let i = 0; i < 7; i++) { const c = dim(pick(CL, r), 0.6 + r() * 0.6); d.sheet(x - 0.3 + i * 0.1, o + 0.12, x - 0.26 + i * 0.1, o + 0.5, CURB + 0.55 + r() * 0.2, CURB + 1.48, L.flat, c, { ao: 0.85, gl: 0.7 }); }
    } else if (kind === KIND.kopitiam || kind === KIND.makan) {
      if (r() < 0.6) { put(t, 0.7, 0.86, 0.5, L.flat, [0.55, 0.57, 0.57]); put(t, 0.62, 0.42, 0.4, L.flat, [0.3, 0.36, 0.38], CURB + 0.9); }
      else for (let i = 0; i < 3; i++) d.pole(t + dir * i * 0.02, o + 0.3, 0.17, CURB + i * 0.12, CURB + i * 0.12 + 0.42, L.flat, pick(pal(0xc22f26, 0x2f63a8), r), { ao: 0.85 }, 6);
    } else if (r() < 0.4) plant(d, t, CURB + 0.5, o + 0.3, r, 1.8), d.pole(t, o + 0.28, 0.16, CURB, CURB + 0.42, L.flat, [0.42, 0.2, 0.12], {}, 8);
  }
}

// ----- ground floor -----
// f draws the shell, d the detail. a..b is the width of the shop, o the line its front stands on.
function shopfront(f, d, a, b, o, own, col, tim, r) {
  const y0 = CURB, y1 = CURB + G0, id = own ?? Math.floor(r() * RND), kind = KIND[SIGNS[id][3]], q = r(), state = own !== undefined ? (r() < 0.5 ? 'open' : 'glass') : q < 0.42 ? 'open' : q < 0.62 ? 'glass' : q < 0.8 ? 'roller' : q < 0.9 ? 'grille' : 'timber', gl = state === 'open' || state === 'glass' ? 1 : 0.12, seed = Math.floor(r() * 250), w = b - a;
  if (w < 1.6) return f.rect(a, b, y0, y1, o, L.plaster, col, { ao: 0.7 }), { id, kind, gl: 0.12 };
  const deep = o < -1, h = { t0: a + 0.3, t1: b - 0.3, y0, y1: y0 + 2.95, d: 0.16 }, X = { ao: deep ? [0.72, 0.5] : 1, gl: gl * 0.55, gr: deep ? -0.25 : 0 }, m = h.t1 - h.t0, roll = pick(METAL, r), painted = r() < 0.5;
  // lower part of the wall is often tiled or painted darker
  f.wall(a, b, y0, y1, o, [h], L.plaster, col, X);
  if (painted) for (const [x, z] of [[a, h.t0], [h.t1, b]]) f.rect(x, z, y0, y0 + 1.1, o + 0.012, L.tiles, pick(TILE, r), { gl: gl * 0.4, ao: 0.8 });
  // vents over the opening
  if (deep) f.rect(a + w * 0.2, b - w * 0.2, y0 + 3.12, y0 + 3.62, o + 0.015, L.vent, dim(col, 0.9), { ao: 0.6, gl: gl * 0.4 });
  const R = { uv: [0, 0, 1, 1], gl: gl, id: seed };
  if (state === 'open') {
    f.rect(h.t0, h.t1, y0, h.y1, o - 0.16, L.room + kind, W, R);
    // folding doors stacked against each side, or a rolled up shutter box
    if (r() < 0.55) for (const s of [0, 1]) for (let i = 0; i < 3; i++) { const x = s ? h.t1 - 0.05 - i * 0.12 : h.t0 + 0.05 + i * 0.12, z = i % 2 ? 0.36 : -0.1, z1 = i % 2 ? -0.1 : 0.36; (i ? d : f).sheet(x, o + z, x + (s ? -0.1 : 0.1), o + z1, y0 + 0.03, h.y1 - 0.02, L.door, tim, { ao: 0.8, gl: 0.5 }, [0, 0, 1, 0, 1, 1, 0, 1]); }
    else { f.box(h.t0, h.t1, h.y1 - 0.36, h.y1, o - 0.14, o + 0.05, L.roller, roll, { ao: 0.75, gl: 0.4 }, 'fd'); for (const x of [h.t0, h.t1 - 0.07]) d.box(x, x + 0.07, y0, h.y1, o - 0.14, o + 0.03, L.flat, dim(roll, 0.7), { ao: 0.8, gl: 0.4 }, 'flr'); }
    goods(d, h.t0 - 0.1, h.t1 + 0.1, o, kind, r);
  } else if (state === 'glass') {
    f.rect(h.t0, h.t1, y0, h.y1, o - 0.15, L.glass + kind, W, R);
    const door = h.t0 + m * (r() < 0.5 ? 0.12 : 0.62), dw = Math.min(1.1, m * 0.3), riser = pick(TILE, r);
    for (const [x, z] of [[h.t0, door], [door + dw, h.t1]]) f.rect(x, z, y0, y0 + 0.42, o - 0.12, L.tiles, riser, { ao: 0.8, gl: 0.6 });
    const bar = (x, z, y, Y) => d.box(x, z, y, Y, o - 0.15, o - 0.07, L.flat, ALU, { ao: 0.85, gl: 0.4 }, 'flrud');
    for (const x of [h.t0, door, door + dw, h.t1 - 0.05, h.t0 + m * 0.42]) bar(x, x + 0.05, y0, h.y1);
    bar(h.t0, h.t1, y0 + 2.2, y0 + 2.26); bar(h.t0, h.t1, h.y1 - 0.06, h.y1); bar(h.t0, door, y0 + 0.42, y0 + 0.48);
    d.box(door + 0.1, door + 0.14, y0 + 0.9, y0 + 1.3, o - 0.07, o - 0.02, L.flat, [0.7, 0.7, 0.68]);
    if (r() < 0.5) goods(d, h.t0 - 0.1, h.t1 + 0.1, o, kind === KIND.runcit ? kind : -1, r);
  } else {
    if (state === 'roller') f.rect(h.t0, h.t1, y0, h.y1, o - 0.14, L.roller, roll, { ao: [0.9, 0.7], gr: 0.15 });
    else if (state === 'grille') f.rect(h.t0, h.t1, y0, h.y1, o - 0.12, L.grille, pick(TIM, r), { ao: 0.8 });
    else { const n = Math.max(3, Math.round(m / 0.62)); for (let i = 0; i < n; i++) f.rect(h.t0 + (m * i) / n, h.t0 + (m * (i + 1)) / n, y0, h.y1, o - 0.1, L.door, tim, { uv: [0, 0, 1, 1], ao: [0.9, 0.7] }); }
    d.box(h.t0, h.t1, y0, y0 + 0.07, o - 0.14, o, L.conc, CON, {}, 'fu');
    for (let i = 0; i < 3; i++) if (r() < 0.5) { const x = h.t0 + r() * (m - 0.6), y = y0 + 1.1 + r() * 0.7; d.rect(x, x + 0.42, y, y + 0.42, o - 0.09, L.sign, W, { uv: billCell(Math.floor(r() * 8)), gl: 0 }); }
  }
  // tube light under the ceiling, meter boxes and wiring
  if (deep) {
    const c = (a + b) / 2; d.box(c - 0.6, c + 0.6, y1 - 0.14, y1 - 0.08, o + 0.9, o + 0.98, L.lit, [0.95, 0.97, 1], { gl: gl > 0.5 ? 1 : 0.02 });
    d.box(a + 0.03, a + 0.25, y0 + 1.5, y0 + 1.85, o, o + 0.12, L.flat, [0.45, 0.46, 0.44], { ao: 0.8 }); d.pole(a + 0.14, o + 0.03, 0.018, y0 + 1.85, y1, L.flat, [0.5, 0.5, 0.48], {}, 4);
  }
  return { id, kind, gl };
}
function signboard(f, d, c, w, y, o, id, gl) {
  const lit = SIGNS[id][5], h = w / 8, k = lit ? 1 : gl > 0.5 ? 0.4 : 0.1;
  f.rect(c - w / 2, c + w / 2, y, y + h, o + 0.12, L.sign, W, { uv: signCell(id), gl: k });
  f.box(c - w / 2 - 0.03, c + w / 2 + 0.03, y - 0.03, y + h + 0.03, o, o + 0.11, L.flat, lit ? [0.5, 0.5, 0.48] : [0.16, 0.12, 0.09], {}, 'flrud');
  if (!lit) for (const s of [-0.3, 0, 0.3]) { d.box(c + s * w - 0.015, c + s * w + 0.015, y + h + 0.1, y + h + 0.13, o, o + 0.45, L.flat, DARK, {}, 'flru'); d.box(c + s * w - 0.06, c + s * w + 0.06, y + h + 0.03, y + h + 0.13, o + 0.38, o + 0.48, L.flat, DARK, {}, 'flru'); }
}
function blade(f, d, t, y, o, i) {
  const [u0, v0, u1, v1] = tallCell(i), uv = [u0, v1, u0, v0, u1, v0, u1, v1];
  f.sheet(t, o + 0.22, t, o + 0.9, y, y + 2.7, L.sign, W, { gl: i % 3 ? 1 : 0.25 }, uv);
  for (const z of [y + 0.2, y + 2.4]) d.box(t - 0.02, t + 0.02, z, z + 0.04, o, o + 0.95, L.flat, DARK, {}, 'flru');
}

// ----- upper floors of a shophouse; every style fills the bay a..b between y and y + FH -----
const leafUV = [0, 0, 1, 0, 1, 1, 0, 1];
function shutters(f, d, h, o, tim, r) {
  const w = (h.t1 - h.t0) / 2, c = h.t0 + w, s = h.y1 - (h.rise || 0), q = r();
  if (h.rise) f.rect(h.t0, h.t1, s, h.y1, o - h.d, L.win, tim, { uv: [0, 0.1, 2, 0.6], ao: 0.7 }), f.rect(h.t0, h.t1, s - 0.04, s + 0.06, o - h.d + 0.03, L.wood, tim, { ao: 0.8 });
  if (q < 0.3) { for (const x of [h.t0, c]) f.rect(x, x + w, h.y0, s, o - h.d + 0.02, L.leaf, tim, { uv: [0, 0, 1, 1], ao: [0.85, 0.68] }); return; }
  f.rect(h.t0, h.t1, h.y0, s, o - h.d - 0.05, r() < 0.4 ? L.naco : L.win, [0.8, 0.79, 0.75], { uv: [0, 0, 2, 1], ao: 0.7 });
  for (const e of [0, 1]) {
    const a = q < 0.7 ? 0.25 + r() * 0.5 : 1.0 + r() * 0.75, ca = Math.cos(a) * w, sa = Math.sin(a) * w;
    if (e) d.sheet(h.t1, o + 0.03, h.t1 + ca, o + 0.03 + sa, h.y0, s, L.leaf, tim, {}, leafUV); else d.sheet(h.t0 - ca, o + 0.03 + sa, h.t0, o + 0.03, h.y0, s, L.leaf, tim, {}, leafUV);
  }
}
const sill = (d, h, o, c) => { d.box(h.t0 - 0.09, h.t1 + 0.09, h.y0 - 0.1, h.y0, o, o + 0.13, L.plaster, c, { gr: 0.2 }); d.rect(h.t0 - 0.05, h.t1 + 0.05, h.y0 - 0.75, h.y0 - 0.1, o + 0.005, L.plaster, dim(d.col, 0.97), { grs: [0.1, 0.1, 0.85, 0.85] }); };
const UPPER = {
  // tall shuttered windows between pilasters, plaster swags below
  eclectic(f, d, a, b, y, S, r, top) {
    const n = b - a > 4.4 ? 3 : b - a > 2.6 ? 2 : 1, g = (b - a - 0.5) / n, ww = Math.min(1.12, g * 0.68), rise = S.arch ? ww * (S.arch > 1 ? 0.5 : 0.22) : 0, H = [];
    for (let i = 0; i < n; i++) { const c = a + 0.25 + g * (i + 0.5); H.push({ t0: c - ww / 2, t1: c + ww / 2, y0: y + 0.72, y1: y + 3.05, rise, d: 0.16 }); }
    f.wall(a, b, y, y + FH, 0, H, L.plaster, S.col);
    for (const h of H) {
      shutters(f, d, h, 0, S.tim, r); sill(d, h, 0, S.trim);
      if (rise) d.band(h, 0, 0.06, 0.13, L.plaster, S.trim); else { d.box(h.t0 - 0.12, h.t1 + 0.12, h.y1 + 0.05, h.y1 + 0.19, 0, 0.14, L.plaster, S.trim); d.box(h.t0 - 0.06, h.t1 + 0.06, h.y1, h.y1 + 0.05, 0, 0.07, L.plaster, S.trim); }
      const c = (h.t0 + h.t1) / 2; d.box(c - 0.07, c + 0.07, h.y1 - 0.04, h.y1 + 0.22, 0, 0.12, L.plaster, S.trim);
      if (S.swag) d.rect(h.t0, h.t1, y + 0.14, y + 0.6, 0.015, L.garland, S.trim, { uv: [0, 0, 1, 1] });
    }
    for (const t of [a, b - 0.2]) { f.box(t, t + 0.2, y, y + FH, 0, 0.1, L.plaster, S.trim, {}, 'flr'); d.box(t - 0.04, t + 0.24, y + 3.2, y + 3.32, 0, 0.16, L.plaster, S.trim); d.box(t - 0.07, t + 0.27, y + 3.32, y + 3.42, 0, 0.2, L.plaster, S.trim); d.box(t - 0.04, t + 0.24, y, y + 0.3, 0, 0.14, L.plaster, S.trim); }
  },
  // plain wall, two shuttered windows, coloured vents above
  plain(f, d, a, b, y, S, r) {
    const n = b - a > 5.6 ? 3 : b - a > 2.4 ? 2 : 1, g = (b - a) / n, H = [];
    for (let i = 0; i < n; i++) { const c = a + g * (i + 0.5); H.push({ t0: c - 0.56, t1: c + 0.56, y0: y + 0.95, y1: y + 2.75, d: 0.14 }); }
    f.wall(a, b, y, y + FH, 0, H, L.plaster, S.col);
    for (const h of H) { shutters(f, d, h, 0, S.tim, r); sill(d, h, 0, S.trim); f.rect(h.t0 + 0.1, h.t1 - 0.1, y + 2.98, y + 3.28, 0.012, L.vent, S.vent, {}); }
  },
  // steel windows under a long ledge, banded plaster
  deco(f, d, a, b, y, S, r) {
    const m = 0.55, c = (a + b) / 2, H = [{ t0: a + m, t1: b - m, y0: y + 1.0, y1: y + 2.65, d: 0.2 }], h = H[0], cols = Math.max(2, Math.round((h.t1 - h.t0) / 0.72));
    f.wall(a, b, y, y + FH, 0, H, L.plaster, S.col);
    f.rect(h.t0, h.t1, h.y0, h.y1, -0.2, S.nako ? L.naco : L.win, S.frame, { uv: [0, 0, cols, 1], ao: [1, 0.6] });
    f.box(a + 0.3, b - 0.3, h.y1 + 0.06, h.y1 + 0.18, 0, 0.5, L.plaster, S.trim);
    for (let i = 0; i < 3; i++) d.box(a + 0.02, b - 0.02, y + 0.28 + i * 0.17, y + 0.36 + i * 0.17, 0, 0.04, L.plaster, S.trim, {}, 'fud');
    d.box(h.t0 - 0.06, h.t1 + 0.06, h.y0 - 0.09, h.y0, 0, 0.12, L.plaster, S.trim);
    if (S.fin) for (const s of [-0.34, 0, 0.34]) f.box(c + s - 0.08, c + s + 0.08, y, y + FH, 0, 0.16, L.plaster, S.trim, {}, 'flr');
  },
  // 1960s: a wide band of glass louvres, mosaic below, fins or patterned blocks
  modern(f, d, a, b, y, S, r) {
    const v = S.block ? a + (b - a) * 0.3 : a, h = { t0: v + 0.14, t1: b - 0.14, y0: y + 1.05, y1: y + 2.85, d: 0.24 }, n = Math.max(2, Math.round((h.t1 - h.t0) / 0.62));
    f.wall(v, b, y, y + FH, 0, [h], L.plaster, S.col); if (S.block) f.rect(a, v, y, y + FH, -0.03, L.vent, S.col, { ao: 0.9 });
    f.rect(h.t0, h.t1, h.y0, h.y1, -0.24, L.naco, S.frame, { uv: [0, 0, n, 1], ao: [1, 0.62] }); f.rect(v + 0.14, b - 0.14, y + 0.12, y + 0.98, 0.012, L.tiles, S.tile);
    f.box(a, b, y + 2.95, y + 3.1, 0, 0.6, L.conc, W);
    if (S.fin) for (let i = 0; i <= 4; i++) { const t = h.t0 + ((h.t1 - h.t0) * i) / 4; f.box(t - 0.045, t + 0.045, y + 0.12, y + 2.95, 0, 0.46, L.plaster, S.trim, {}, 'flr'); }
  },
  // a whole wall of timber louvres with green glazed vents at the foot
  timber(f, d, a, b, y, S, r) {
    const h = { t0: a + 0.24, t1: b - 0.24, y0: y + 0.12, y1: y + 3.3, d: 0.18 }, n = Math.max(3, Math.round((h.t1 - h.t0) / 0.7)), g = (h.t1 - h.t0) / n;
    f.wall(a, b, y, y + FH, 0, [h], L.plaster, S.col); f.rect(h.t0, h.t1, h.y0, h.y0 + 0.78, -0.12, L.vent, S.vent, { ao: 0.85 }); f.rect(h.t0, h.t1, h.y0 + 0.78, h.y0 + 0.9, -0.06, L.wood, S.tim, { ao: 0.9 });
    f.rect(h.t0, h.t1, y + 2.75, h.y1, -0.17, L.win, S.tim, { uv: [0, 0.1, n, 0.62], ao: 0.62 });
    for (let i = 0; i < n; i++) { const t = h.t0 + g * i; if (r() < 0.8) f.rect(t, t + g, y + 1.02, y + 2.7, -0.13, L.leaf, S.tim, { uv: [0, 0, 1, 1], ao: [0.9, 0.7] }); else { f.rect(t, t + g, y + 1.02, y + 2.7, -0.18, L.win, S.tim, { uv: [0, 0, 1, 1], ao: 0.6 }); d.sheet(t, -0.1, t + g * 0.35, g * 0.9, y + 1.02, y + 2.7, L.leaf, S.tim, {}, leafUV); } }
    f.rect(h.t0, h.t1, y + 2.66, y + 2.78, -0.08, L.wood, S.tim, { ao: 0.75 }); for (let i = 1; i < n; i += 2) d.box(h.t0 + g * i - 0.05, h.t0 + g * i + 0.05, h.y0, h.y1, -0.15, -0.04, L.wood, S.tim, { ao: 0.8 }, 'flr');
  },
  // an old front hidden behind metal cladding
  clad(f, d, a, b, y, S, r) {
    f.rect(a, b, y, y + FH, 0, L.plaster, S.col); f.box(a + 0.1, b - 0.1, y + 0.1, y + FH - 0.05, 0.02, 0.2, L.zinc, S.tile, {}, 'flrud');
  },
};
// the skyline: a different top for each shop
function parapet(f, d, a, b, top, S, r) {
  const c = (a + b) / 2, w = b - a, cap = (t0, t1, y) => f.box(t0, t1, y, y + 0.09, -0.3, 0.08, L.plaster, S.trim, { gr: 0.25 }, 'flrudb'), date = (y, s = 0.5) => f.rect(c - s, c + s, y, y + s * 1.1, 0.02, L.relief, S.col, { uv: dateCell(S.date) });
  cornice(f, a, b, top - 0.3, 0, [[0.12, 0.12], [0.16, 0.34]], S.trim); d.box(a, b, top - 0.4, top - 0.3, 0, 0.06, L.plaster, S.trim);
  if (S.style === 'eclectic') { const n = Math.round(w / 0.32); for (let i = 0; i < n; i++) { const t = a + ((i + 0.5) * w) / n; d.box(t - 0.06, t + 0.06, top - 0.29, top - 0.18, 0.1, 0.26, L.plaster, S.trim, {}, 'flrd'); } }
  const k = S.crown;
  if (k === 'rail') {
    f.box(a, b, top, top + 0.2, -0.24, 0, L.plaster, S.col, {}, 'fb'); f.box(a, b, top + 0.72, top + 0.86, -0.26, 0.03, L.plaster, S.trim, {}, 'fudb');
    const n = Math.round(w / 0.36); for (let i = 0; i < n; i++) { const t = a + ((i + 0.5) * w) / n; d.box(t - 0.065, t + 0.065, top + 0.2, top + 0.72, -0.18, -0.05, L.plaster, S.trim, {}, 'flrb'); }
    for (const t of [a, c - 0.2, b - 0.4]) f.box(t, t + 0.4, top, top + 1.05, -0.3, 0.05, L.plaster, S.trim, {}, 'flrub');
    if (w > 4) for (const t of [a + 0.2, b - 0.2]) d.pole(t, -0.12, 0.13, top + 1.05, top + 1.3, L.plaster, S.trim, {}, 8);
  } else if (k === 'step') {
    f.box(a, b, top, top + 0.75, -0.24, 0, L.plaster, S.col, {}, 'flrub'); f.box(c - w * 0.3, c + w * 0.3, top + 0.75, top + 1.35, -0.24, 0, L.plaster, S.col, {}, 'flrub'); f.box(c - w * 0.16, c + w * 0.16, top + 0.2, top + 1.95, -0.28, 0.07, L.plaster, S.trim, {}, 'flrub');
    for (const s of [-0.1, 0, 0.1]) d.box(c + s * w - 0.04, c + s * w + 0.04, top + 1.0, top + 1.8, 0.07, 0.12, L.plaster, S.col, {}, 'flru'); if (S.dated) f.rect(c - 0.4, c + 0.4, top + 0.32, top + 0.92, 0.08, L.relief, S.trim, { uv: dateCell(S.date) });
    d.pole(c, -0.12, 0.03, top + 1.9, top + 4.2, L.flat, [0.6, 0.6, 0.58], {}, 5);
  } else if (k === 'curve' || k === 'tri') {
    const g = Math.min(2.1, w * 0.36), O = [[a, top + 0.7], [c - g, top + 0.7]];
    if (k === 'curve') { O.push([c - g, top + 0.95]); for (let i = 0; i <= 6; i++) { const q = (i / 6) * Math.PI; O.push([c - Math.cos(q) * g * 0.8, top + 1.0 + Math.sin(q) * 1.0]); } O.push([c + g, top + 0.95]); } else O.push([c - g, top + 0.9], [c, top + 1.85], [c + g, top + 0.9]);
    O.push([c + g, top + 0.7], [b, top + 0.7]); f.gable(O, top, -0.24, 0, L.plaster, S.col); cap(a, c - g, top + 0.7); cap(c + g, b, top + 0.7);
    for (let i = 2; i < O.length - 1; i++) if (O[i][0] > O[i - 1][0]) d.gable([[O[i - 1][0], O[i - 1][1] + 0.1], [O[i][0], O[i][1] + 0.1]], Math.min(O[i - 1][1], O[i][1]) - 0.03, -0.28, 0.1, L.plaster, S.trim);
    if (S.dated) date(top + 0.85, 0.42);
    if (r() < 0.5) d.pole(c, -0.12, 0.12, top + 1.95, top + 2.25, L.plaster, S.trim, {}, 8);
  } else { const h = S.crownH; f.box(a, b, top, top + h, -0.24, 0, L.plaster, S.col, {}, 'flrub'); cap(a, b, top + h); if (S.dated) date(top + 0.12, 0.34); }
  if (r() < 0.3) plant(d, a + 0.3 + r() * (w - 0.6), top + 0.02, 0.2, r, 1.3);
}
const STYLES = [['eclectic', 0.34], ['plain', 0.2], ['deco', 0.18], ['modern', 0.15], ['timber', 0.09], ['clad', 0.04]];
const draw = (r) => { let q = r(); for (const [n, w] of STYLES) if ((q -= w) < 0) return n; return 'plain'; };
function design(r, style, eave) {
  const deco = style === 'deco', mod = style === 'modern' || style === 'clad';
  return { style, eave, col: deco && r() < 0.6 ? pick(SHANG, r) : mod && r() < 0.5 ? pick(MOD, r) : pick(LIME, r), trim: pick(TRIM, r), tim: pick(TIM, r), tile: pick(TILE, r), vent: r() < 0.5 ? lin(0x4f8f78) : pick(TRIM, r), frame: pick([ALU, [0.75, 0.75, 0.72], [0.12, 0.2, 0.18], [0.35, 0.2, 0.14]], r), arch: Math.floor(r() * 3), swag: r() < 0.6, nako: r() < 0.5, fin: r() < 0.5, block: r() < 0.4, crown: style === 'eclectic' ? pick(['rail', 'curve', 'tri', 'rail', 'flat'], r) : deco ? pick(['step', 'step', 'flat'], r) : style === 'plain' ? pick(['flat', 'curve', 'tri'], r) : 'flat', crownH: 0.5 + r() * 0.8, date: Math.floor(r() * 8), dated: r() < 0.55 };
}
// one shop of a row: bay a..b on face f
function shop(f, d, a, b, B, S, own, r, deep, trimL, trimR, solid) {
  const y1 = CURB + G0, w = b - a, c = (a + b) / 2, o = deep ? -FIVE : 0;
  d.col = S.col;
  const g = shopfront(f, d, Math.max(a, trimL), Math.min(b, f.w - trimR), o, own, r() < 0.7 ? S.col : pick(LIME, r), S.tim, r), arcade = deep && w > 2.4 && (S.style === 'eclectic' || S.style === 'plain') && r() < 0.75;
  if (deep) {
    const X = { ao: [0.75, 0.6], gl: g.gl * 0.4 }, yb = y1 - 0.8, C = S.style === 'eclectic' ? S.trim : S.col, h = { t0: a + 0.25, t1: b - 0.25, y0: yb - 0.75, y1: yb, rise: 0.68, d: 0.28, n: 6, back: 1, gl: g.gl * 0.4 };
    if (arcade) { f.wall(a, b, yb - 0.75, y1, 0, [{ ...h }], L.plaster, S.col); d.band(h, 0, 0.05, 0.16, L.plaster, S.trim, 6); d.box(c - 0.1, c + 0.1, yb - 0.02, yb + 0.24, 0, 0.12, L.plaster, S.trim); }
    else f.box(a, b, yb, y1, -0.28, 0, L.plaster, S.col, {}, 'fdb');
    f.down(a, b, -FIVE, -0.28, y1 - 0.02, L.wood, [0.8, 0.77, 0.7], { ao: 0.55, gl: g.gl * 0.55 });
    f.up(a, b, -FIVE, 0, CURB + 0.02, L.floor, r() < 0.6 ? W : pick([[0.7, 0.75, 0.72], [1, 0.85, 0.75], [0.75, 0.72, 0.7]], r), { gr: 0.1, ao: [0.62, 0.62, 0.62, 0.62].map((v, i) => (i < 2 ? 0.95 : v)), gl: g.gl * 0.75 });
    f.up(a, b, 0, 0.16, CURB + 0.02, L.conc, W, { gr: 0.3 });
    // a thick pillar at each party wall
    const ends = [b]; if (a < 0.01) ends.push(a);
    for (const e of ends) { const t = Math.min(f.w - 0.24, Math.max(0.24, e)); f.box(t - 0.24, t + 0.24, CURB, y1 - 0.7, -0.48, 0, L.plaster, C, { gl: g.gl * 0.15 }, 'flrb'); f.box(t - 0.3, t + 0.3, CURB, CURB + 0.42, -0.54, 0.05, L.conc, CON, { gr: 0.2 }, 'flrub'); d.box(t - 0.29, t + 0.29, yb - 0.78, yb - 0.7, -0.53, 0.05, L.plaster, S.trim); d.box(t - 0.32, t + 0.32, yb - 0.7, yb - 0.6, -0.56, 0.08, L.plaster, S.trim); if (r() < 0.35) d.rect(t - 0.16, t + 0.16, CURB + 1.3, CURB + 1.62, 0.006, L.sign, W, { uv: billCell(Math.floor(r() * 8)) }); const p = f.p(t, 0, -0.24); solid?.(p[0], p[2], 0.25); }
  } else if (own === undefined && r() < 0.35) f.slope(a + 0.1, b - 0.1, 0, y1 - 0.75, 1.5, y1 - 1.2, r() < 0.5 ? L.rust : L.zinc, W, { gr: 0.3 });
  // sign over the shop, sometimes one hanging out over the pavement
  const sw = Math.min(w * 0.88, 5.7), shaded = deep && own === undefined && r() < 0.2;
  if (w > 2.6 && (own !== undefined || r() < 0.88)) signboard(f, d, c, sw, y1 - 0.74, S.style === 'eclectic' ? 0.02 : 0, g.id, g.gl);
  if (shaded) { const z = r() < 0.5 ? L.rust : L.zinc; f.slope(a + 0.1, b - 0.1, 0, y1 - 0.8, 1.45, y1 - 1.2, z, W, { gr: 0.3 }); for (const t of [a + 0.3, b - 0.3]) d.sheet(t, 0, t + 0.02, 1.35, y1 - 1.22, y1 - 1.18, L.flat, DARK); }
  else if (deep && r() < 0.22) { const cl = pick(pal(0x54789a, 0x9a4a40, 0x54806a, 0xc4ab62, 0xd9d4c6), r); f.sheet(a + 0.3, -0.1, b - 0.3, -0.1, CURB + 1.5 + r() * 0.8, y1 - 0.8, L.zinc, cl, { ao: 0.9 }); }
  if (B.l > 1 && r() < 0.2) blade(f, d, b - 0.32, y1 + 0.5, 0.1, Math.floor(r() * TALL.length));
  // upper floors
  for (let k = 0; k < B.l - 1; k++) {
    const y = y1 + k * FH;
    UPPER[S.style](f, d, a, b, y, S, r, f.top);
    if (S.style !== 'clad') f.box(a, b, y - 0.06, y + 0.1, 0, 0.13, L.plaster, S.trim, { gr: 0.1 }, 'fud');
    if (r() < 0.5) aircon(d, a + 0.75 + r() * Math.max(0.1, w - 1.5), y + 0.12, S.style === 'modern' ? 0.02 : 0.03, r);
  }
  if (S.style === 'clad' && B.l > 1 && w > 3) f.rect(c - w * 0.44, c + w * 0.44, y1 + 1.4, y1 + 1.4 + (w * 0.88) / 8, 0.22, L.sign, W, { uv: signCell(g.id), gl: 0.5 });
  if (S.eave) { d.box(a, b, f.top - 0.2, f.top - 0.02, 0.5, 0.62, L.zinc, W, {}, 'fd'); f.down(a, b, 0, 0.62, f.top - 0.03, L.wood, [0.6, 0.5, 0.4], { ao: 0.6 }); } else parapet(f, d, a, b, f.top, S, r);
  if (r() < 0.6) pipe(d, a + 0.28, 0.1, y1 - 0.1, f.top - 0.3);
  // bundles of cable run along the row at first floor level
  for (const [y, z] of [[y1 + 0.16, 0.16], [y1 + 0.2, 0.2], [y1 + 0.13, 0.19]]) d.box(a, b, y, y + 0.022, z - 0.022, z, L.flat, DARK, {}, 'fud');
}

// ----- blind and back walls -----
function rear(f, d, B, col, r, party, trimL = 0, trimR = 0) {
  const top = f.top, w = f.w, y1 = CURB + G0, open = trimL + trimR > 0;
  d.col = col;
  f.dirt = d.dirt = 0.32;
  // ground floor beside an arcade: a plain wall, with a beam over the way through
  if (open) {
    f.rect(trimL, w - trimR, CURB - 0.2, y1, 0, L.plaster, col);
    for (const [a, b] of [[0, trimL], [w - trimR, w]]) if (b > a) f.rect(a, b, y1 - 0.75, y1, 0, L.plaster, col), f.back(a, b, y1 - 0.75, y1, -0.01, L.plaster, col, { ao: 0.6 }), f.down(a, b, -0.2, 0, y1 - 0.75, L.plaster, col, { ao: 0.6 });
  }
  const base = open ? y1 : CURB - 0.2;
  if (party || w < 2.4) { f.rect(0, w, base, top, 0, L.plaster, col); f.box(0, w, top, top + 0.6, -0.2, 0, L.plaster, col, { gr: 0.2 }, 'fub'); return; }
  const blank = B.s === 0 && r() < 0.35, n = Math.max(1, Math.round(w / 4.2)), g = w / n, pc = pick(METAL, r), low = r() < 0.4;
  if (blank) {
    f.rect(0, w, base, top, 0, L.mossy, col, { gr: 0.05 });
    if (w > 9 && r() < 0.6) { const s = Math.min(w * 0.7, 11), y = CURB + 3.4 + r() * 1.5; f.rect(w / 2 - s / 2, w / 2 + s / 2, y, y + s / 8, 0.012, L.sign, [0.72, 0.7, 0.66], { uv: signCell(Math.floor(r() * RND)), gl: 0 }); }
  } else for (let i = 0; i < n; i++) {
    const a = i * g, b = a + g, c = (a + b) / 2;
    for (let k = open ? 1 : 0; k < B.l; k++) {
      const y = k ? CURB + G0 + (k - 1) * FH : CURB, y1 = k ? y + FH : CURB + G0, q = r(), H = [];
      if (!k && q < 0.4) H.push({ t0: c - 0.55, t1: c + 0.55, y0: y, y1: y + 2.2, d: 0.14 }); else if (q < 0.82) { const s = r() < 0.7 ? 0.62 : 0.34, m = c + (r() - 0.5) * (g - 2.2) * 0.5; H.push({ t0: m - s, t1: m + s, y0: y + (s < 0.5 ? 1.8 : 1.1), y1: y + 2.5, d: 0.14 }); }
      f.wall(a, b, k ? y : y - 0.2, y1, 0, H, L.plaster, col);
      for (const h of H) {
        if (h.y0 === y) f.rect(h.t0, h.t1, h.y0, h.y1, -0.12, L.roller, pc, { ao: 0.8 }); else { f.rect(h.t0, h.t1, h.y0, h.y1, -0.14, r() < 0.6 ? L.naco : L.win, [0.6, 0.6, 0.57], { uv: [0, 0, h.t1 - h.t0 > 1 ? 2 : 1, 1], ao: 0.75 }); if (!k) f.rect(h.t0, h.t1, h.y0, h.y1, -0.05, L.grille, [0.3, 0.32, 0.3], { ao: 0.8 }); sill(d, h, 0, CON); }
        d.box(h.t0 - 0.15, h.t1 + 0.15, h.y1 + 0.05, h.y1 + 0.13, 0, 0.45, L.conc, CON, { gr: 0.2 });
      }
      if (k && r() < 0.35) aircon(d, c + (r() - 0.5) * (g - 1.4), y + 0.2, 0, r);
    }
    if (r() < 0.55) { const t = a + 0.25; pipe(d, t, 0, open ? y1 : CURB, top - 0.2, r() < 0.4 ? [0.28, 0.2, 0.16] : PVC); if (r() < 0.6) pipe(d, t + 0.22, 0, open ? y1 : CURB, top - 0.9 - r() * 3); }
    if (low && !open && r() < 0.4) f.slope(a + 0.2, b - 0.2, 0, CURB + 3, 1.3, CURB + 2.6, r() < 0.6 ? L.rust : L.zinc, W, { gr: 0.3 });
    if (r() < 0.3) plant(d, c, CURB + 2 + r() * (top - 4), 0, r, 1.2);
  }
  if (!blank) for (let k = 1; k < B.l; k++) { const y = CURB + G0 + (k - 1) * FH; f.box(0, w, y - 0.08, y + 0.06, 0, 0.05, L.plaster, col, { gr: 0.2 }, 'fud'); }
  f.box(0, w, top, top + 0.6, -0.2, 0, L.plaster, col, { gr: 0.2 }, 'flrub');
  if (d.m) for (const y of [CURB + 3.2, CURB + 3.3]) d.box(0, w, y, y + 0.02, 0.02, 0.05, L.flat, DARK, {}, 'fud');
}

// ----- offices, flats and towers -----
function block(f, d, B, S, r, street, solid) {
  const y1 = CURB + G0, top = f.top, w = f.w, n = Math.max(1, Math.round(w / 5.6)), g = w / n, X = {}, fl = B.l - 1;
  d.col = S.col;
  if (street) for (let i = 0; i < n; i++) {
    const a = w - (i + 1) * g, b = a + g, q = rng(B.i + i * 57 + Math.round(w * 9)), own = B.sign?.[street.i + ',' + i], k = shopfront(f, d, a, b, 0, own, S.col, pick(TIM, q), q);
    if (own !== undefined || q() < 0.8) signboard(f, d, (a + b) / 2, Math.min(g * 0.86, 5.6), y1 - 0.8, 0, k.id, k.gl);
  } else f.wall(0, w, CURB - 0.2, y1, 0, w > 4 ? Array.from({ length: n }, (_, i) => ({ t0: i * g + 1, t1: i * g + g - 1, y0: CURB + 1.5, y1: CURB + 2.7, d: 0.15 })) : [], L.plaster, dim(S.col, 0.9));
  if (!street && w > 4) for (let i = 0; i < n; i++) f.rect(i * g + 1, i * g + g - 1, CURB + 1.5, CURB + 2.7, -0.15, L.naco, S.frame, { uv: [0, 0, 3, 1], ao: 0.8 });
  // a slab over the pavement
  if (street) f.box(0, w, y1 - 0.05, y1 + 0.13, 0, 1.25, L.conc, W, { gr: 0.25 }); else f.box(0, w, y1 - 0.05, y1 + 0.13, 0, 0.12, L.conc, W, {}, 'fud');
  if (fl < 1) return;
  if (S.kind === 'curtain') {
    f.rect(0, w, y1 + 0.13, top, 0, L.curtain, S.glass, { uv: [0, 0, Math.max(1, Math.round(w / 1.45)), fl] });
    for (let i = 0; i <= n; i++) { const t = Math.min(w - 0.2, Math.max(0.2, i * g)); f.box(t - (i % n ? 0.09 : 0.45), t + (i % n ? 0.09 : 0.45), y1, top + 0.4, 0, i % n ? 0.22 : 0.3, i % n ? L.flat : L.plaster, i % n ? ALU : S.col, { gr: -0.2 }, 'flr'); }
  } else for (let k = 0; k < fl; k++) {
    const y = y1 + k * FH, gr = { gr: -0.1 };
    if (w < 3) { f.rect(0, w, y, y + FH, 0, L.plaster, S.col); continue; }
    if (S.kind === 'ribbon') {
      const h = { t0: 0.35, t1: w - 0.35, y0: y + 1.05, y1: y + 2.8, d: 0.2 }; f.wall(0, w, y, y + FH, 0, [h], S.mosaic ? L.tiles : L.plaster, S.mosaic ? S.tile : S.col, gr); f.rect(h.t0, h.t1, h.y0, h.y1, -0.2, S.nako ? L.naco : L.win, S.frame, { uv: [0, 0, Math.round((w - 0.7) / 1.15), 1], ao: [1, 0.65] }); f.box(0.1, w - 0.1, y + 2.86, y + 3.0, 0, 0.55, L.conc, W, { gr: 0.15 });
    } else for (let i = 0; i < n; i++) {
      const a = i * g, b = a + g, c = (a + b) / 2;
      if (S.kind === 'grid') { const H = [0, 1].map((e) => ({ t0: a + g * (0.08 + e * 0.46), t1: a + g * (0.46 + e * 0.46), y0: y + 0.75, y1: y + 2.95, d: 0.42 })); f.wall(a, b, y, y + FH, 0, H, L.plaster, S.col, gr); for (const h of H) f.rect(h.t0, h.t1, h.y0, h.y1, -0.42, L.win, S.frame, { uv: [0, 0, 2, 1], ao: [0.9, 0.5] }); }
      else {
        // flats: a window beside a balcony
        const v = (i + S.flip) % 2, x = v ? a : b - g * 0.52, H = [{ t0: x + 0.15, t1: x + g * 0.52 - 0.15, y0: y + 0.08, y1: y + 2.85, d: 1.15 }], u = v ? b - g * 0.42 : a + 0.2, W1 = { t0: u + 0.1, t1: u + g * 0.42 - 0.35, y0: y + 1.05, y1: y + 2.6, d: 0.14 }, B1 = H[0]; H.push(W1); H.sort((p, q) => p.t0 - q.t0);
        f.wall(a, b, y, y + FH, 0, H, L.plaster, S.col, gr); f.rect(B1.t0, B1.t1, B1.y0, B1.y1, -1.15, L.win, S.frame, { uv: [0, 0, 3, 1], ao: [0.7, 0.45] }); f.rect(W1.t0, W1.t1, W1.y0, W1.y1, -0.14, S.nako ? L.naco : L.win, S.frame, { uv: [0, 0, 2, 1], ao: 0.85 });
        if (S.solid) f.box(B1.t0 - 0.1, B1.t1 + 0.1, y - 0.05, y + 1.05, -0.06, 0.14, L.plaster, S.trim, {}, 'flrudb'); else { f.box(B1.t0 - 0.1, B1.t1 + 0.1, y - 0.06, y + 0.1, -0.06, 0.2, L.plaster, S.trim, {}, 'flrud'); f.box(B1.t0, B1.t1, y + 1.02, y + 1.09, 0.08, 0.14, L.flat, S.frame, {}, 'fudb'); const m = Math.round((B1.t1 - B1.t0) / 0.2); for (let j = 0; j <= m; j++) d.box(B1.t0 + j * 0.2 - 0.012, B1.t0 + j * 0.2 + 0.012, y + 0.1, y + 1.02, 0.1, 0.124, L.flat, S.frame, {}, 'flr'); }
        d.box(W1.t0 - 0.15, W1.t1 + 0.15, W1.y1 + 0.08, W1.y1 + 0.17, 0, 0.45, L.conc, CON);
        const q = r(), C = pal(0xc8382c, 0x2f6db0, 0xe9e4d6, 0x3a8a4d, 0xe0a326, 0x8a5a8c); if (q < 0.5) aircon(d, (W1.t0 + W1.t1) / 2, y + 0.3, 0, r); else if (q < 0.8 && k < 9) for (let j = 0; j < 5; j++) { const t = B1.t0 + 0.2 + j * 0.42; d.sheet(t, 0.3, t + 0.34, 0.3, y + 1.35 + r() * 0.25, y + 2.1, L.flat, pick(C, r)); }
      }
    }
    if (S.kind === 'ribbon' && k < 8) for (let i = 0; i < n; i++) if (r() < 0.3) aircon(d, i * g + 1 + r() * (g - 2), y + 0.2, 0, r);
  }
  if (S.kind !== 'curtain') for (let i = 0; i <= n; i++) if (S.ribs || i % n === 0) { const t = Math.min(w - 0.2, Math.max(0.2, i * g)); f.box(t - 0.2, t + 0.2, y1, top + 0.3, 0, S.ribs ? 0.3 : 0.12, L.plaster, S.trim, {}, 'flru'); }
  f.box(0, w, top, top + 1, -0.22, 0.06, L.plaster, S.trim, { gr: 0.1 }, 'flrub');
}
// houses and walk-up flats away from the main streets
function house(f, d, B, S, r, street) {
  const n = Math.max(1, Math.round(f.w / 4)), g = f.w / n;
  d.col = S.col;
  if (f.w < 2) return void f.rect(0, f.w, CURB - 0.2, f.top, 0, L.plaster, S.col);
  for (let k = 0; k < B.l; k++) {
    const y = k ? CURB + G0 + (k - 1) * FH : CURB, y1 = k ? y + FH : CURB + G0;
    for (let i = 0; i < n; i++) {
      const a = i * g, b = a + g, c = (a + b) / 2, H = [], q = r();
      if (!k && street && i === n >> 1) H.push({ t0: c - 0.9, t1: c + 0.9, y0: y, y1: y + 2.4, d: 0.2 }); else if (q < 0.85) H.push({ t0: c - 0.75, t1: c + 0.75, y0: y + 1.0, y1: y + 2.5, d: 0.16 });
      f.wall(a, b, k ? y : y - 0.2, y1, 0, H, L.plaster, S.col);
      for (const h of H) { if (h.y0 === y) f.rect(h.t0, h.t1, h.y0, h.y1, -0.15, L.grille, S.frame, { ao: 0.8 }); else { f.rect(h.t0, h.t1, h.y0, h.y1, -0.16, S.nako ? L.naco : L.win, S.frame, { uv: [0, 0, 3, 1], ao: 0.8 }); sill(d, h, 0, S.trim); } f.box(h.t0 - 0.2, h.t1 + 0.2, h.y1 + 0.08, h.y1 + 0.18, 0, 0.55, L.plaster, S.trim); }
      if (k && r() < 0.3) aircon(d, a + 0.6, y + 0.3, 0, r);
    }
  }
  if (r() < 0.6) pipe(d, 0.3, 0, CURB, f.top - 0.1);
  if (!S.eave) f.box(0, f.w, f.top, f.top + 0.6, -0.2, 0.05, L.plaster, S.trim, { gr: 0.15 }, 'flrub');
}

// ----- roofs -----
// a tiled roof that slopes away from the two long sides; walls between shops stand proud of the tiles
function tiled(M, P, top, eave, tone, layer, walls) {
  const len = (i) => hyp(P[(i + 1) % 4][0] - P[i][0], P[(i + 1) % 4][1] - P[i][1]), s = len(0) + len(2) >= len(1) + len(3) ? 0 : 1, Q = [0, 1, 2, 3].map((i) => P[(i + s) % 4]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const D = (hyp(Q[1][0] - Q[2][0], Q[1][1] - Q[2][1]) + hyp(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1])) / 4, l = hyp(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), ins = Math.min(D, l * 0.33) / l, rise = Math.min(4.2, D * 0.42), y0 = top + (eave ? -0.02 : 0.1), over = eave ? 0.62 : 0;
  // push the long edges out over the street
  const out = (a, b, q) => { const x = b[0] - a[0], z = b[1] - a[1], m = hyp(x, z); return [q[0] + (z / m) * over, q[1] - (x / m) * over]; }, A = out(Q[0], Q[1], Q[0]), B = out(Q[0], Q[1], Q[1]), C = out(Q[2], Q[3], Q[2]), E = out(Q[2], Q[3], Q[3]), m1 = mix(Q[0], Q[3], 0.5), m2 = mix(Q[1], Q[2], 0.5), R1 = mix(m1, m2, ins), R2 = mix(m1, m2, 1 - ins);
  const plane = (pts) => {
    // horizontal along the eaves, up the slope
    const v = pts.map(([q, y]) => [q[0], y, q[1]]), e = [v[1][0] - v[0][0], v[1][2] - v[0][2]], m = hyp(...e) || 1, X = [e[0] / m, e[1] / m], n = [X[1], 0, -X[0]], uv = [], base = v[0], S = layer === L.roof ? 2.2 : 1.7, last = v[v.length - 1], run = Math.abs((last[0] - base[0]) * n[0] + (last[2] - base[2]) * n[2]) || 1, sl = hyp(run, last[1] - base[1]) / run;
    for (const p of v) uv.push(((p[0] - base[0]) * X[0] + (p[2] - base[2]) * X[1]) / S, (-((p[0] - base[0]) * n[0] + (p[2] - base[2]) * n[2]) * sl) / S);
    const u = last[1] - base[1], N = [n[0] * u, run, n[2] * u], k = hyp(...N);
    // seen from above the map runs the other way round
    const F = v.map((_, i) => i).reverse(); M.face(F.map((i) => v[i]), N.map((q) => q / k), F.flatMap((i) => [uv[i * 2], uv[i * 2 + 1]]), layer, tone, 1, 0.35);
  };
  plane([[A, y0], [B, y0], [R2, y0 + rise], [R1, y0 + rise]]); plane([[C, y0], [E, y0], [R1, y0 + rise], [R2, y0 + rise]]); plane([[B, y0], [C, y0], [R2, y0 + rise]]); plane([[E, y0], [A, y0], [R1, y0 + rise]]);
  if (!walls || !M.face) return;
  const n = Math.max(1, Math.round(l / 5.6));
  for (let i = 1; i < n; i++) {
    const t = i / n; if (t < ins || t > 1 - ins) continue;
    for (const [a, b] of [[Q[0], Q[1]], [Q[3], Q[2]]]) {
      const p = mix(a, b, t), q = mix(R1, R2, (t - ins) / (1 - 2 * ins)), x = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = 0.26, c = [0.5, 0.47, 0.42], z = 0.1, V = (e, y, s2) => [e[0] + x[0] * s2, y, e[1] + x[1] * s2], uv = [0, 0, 1, 0, 1, 1, 0, 1];
      for (const s2 of [z, -z]) { const f = [V(p, y0, s2), V(q, y0 + rise, s2), V(q, y0 + rise + h, s2), V(p, y0 + h, s2)]; M.face(f, [x[0] * Math.sign(s2), 0, x[1] * Math.sign(s2)], uv, L.plaster, c, 1, 0.7); M.face([...f].reverse(), [x[0] * Math.sign(s2), 0, x[1] * Math.sign(s2)], uv, L.plaster, c, 1, 0.7); }
      const f = [V(p, y0 + h, z), V(q, y0 + rise + h, z), V(q, y0 + rise + h, -z), V(p, y0 + h, -z)]; M.face(f, [0, 1, 0], uv, L.plaster, c, 1, 0.75); M.face([...f].reverse(), [0, 1, 0], uv, L.plaster, c, 1, 0.75);
    }
  }
}
// water tanks, stair heads and plant on flat roofs
function rooftop(M, P, top, b, r, col, far) {
  M.flat(P, top, L.conc, [0.8, 0.78, 0.74], 0.75);
  const cx = P.reduce((s, q) => s + q[0], 0) / P.length, cz = P.reduce((s, q) => s + q[1], 0) / P.length, e = P.reduce((a, q, i) => { const n = P[(i + 1) % P.length], l = hyp(n[0] - q[0], n[1] - q[1]); return l > a.l ? { l, q, n } : a; }, { l: 0 }), size = Math.sqrt(P.reduce((m, q) => Math.min(m, (q[0] - cx) ** 2 + (q[1] - cz) ** 2), 1e9));
  if (size < 4 || (far && b.l < 10)) return;
  const ux = (e.n[0] - e.q[0]) / e.l, uz = (e.n[1] - e.q[1]) / e.l, at = (t, o, w, h, dp, ly, c, a, y = top) => { const A = [cx + ux * (t - w / 2) + uz * (o + dp / 2), cz + uz * (t - w / 2) - ux * (o + dp / 2)], F = new Face(M, A, [A[0] + ux * w, A[1] + uz * w], y + h, 0.4, 3); F.box(0, w, y, y + h, -dp, 0, ly, c, {}, a || 'flrub'); return F; };
  if (b.l > 3) { at(0, 0, 4.2, 2.8, 3.4, L.plaster, col); at(0, 0, 4.6, 0.2, 3.8, L.conc, W, 'flrudb', top + 2.8); }
  const F = new Face(M, [cx, cz], [cx + ux, cz + uz], top + 3, 0.2, 3), k = Math.min(size * 0.55, 6);
  for (let i = 0; i < Math.min(4, b.l > 2 ? 3 : 1); i++) { const t = (r() - 0.5) * k * 2, o = 2.6 + r() * Math.max(0, k - 2.6); F.box(t - 0.7, t + 0.7, top, top + 0.5, o - 0.7, o + 0.7, L.conc, W, {}, 'flrb'); F.pole(t, o, 0.62, top + 0.5, top + 1.75, L.flat, r() < 0.5 ? [0.05, 0.12, 0.3] : [0.55, 0.56, 0.55], {}, 10); }
  if (b.l > 9) { at(0, 0, 9, 3.4, 6, L.plaster, col); F.pole(2, 0, 0.08, top + 3, top + 11, L.flat, [0.6, 0.1, 0.08], {}, 5); }
}

// what each wall of a footprint faces: a street, a neighbour or open ground
function survey(b, front) {
  const P = b.p, n = P.length, wall = P.map((A, i) => {
    const B = P[(i + 1) % n], l = hyp(B[0] - A[0], B[1] - A[1]), nx = (B[1] - A[1]) / (l || 1), nz = -(B[0] - A[0]) / (l || 1), face = l > 3.2 && !b.w && front((A[0] + B[0]) / 2 + nx, (A[1] + B[1]) / 2 + nz) < 9.5;
    return { A, B, l, nx, nz, face, deep: face && b.s === 0 && n < 40 && l > 4, party: [0.2, 0.5, 0.8].every((t) => city.surface(A[0] + (B[0] - A[0]) * t + nx * 1.3, A[1] + (B[1] - A[1]) * t + nz * 1.3) === 5) };
  });
  // the ground floor stops short of an arcade it runs into, so you can walk along the whole row and round corners: [at the start, at the end]
  for (const [i, q] of wall.entries()) q.trim = [wall[(i + n - 1) % n], wall[(i + 1) % n]].map((p) => (p.deep && q.l > 5.2 && Math.abs(p.nx * q.nx + p.nz * q.nz) < 0.4 ? FIVE : 0));
  return wall;
}
// Builds one footprint: M takes the shell, D the detail, either may be missing. `front(x,z)` says how far a point is from the nearest carriageway edge.
// far: draw the shell flat, for squares at a distance
export function building(b, M, D, front, solid, far) {
  const R = rng(b.i), old = b.s === 0, P = b.p, n = P.length, top = CURB + G0 + (b.l - 1) * FH, main = draw(R), quad = n === 4, eave = quad && !b.w && (old ? (main === 'plain' && R() < 0.7) || main === 'timber' : b.s === 2 && b.l < 4), base = design(R, main, eave), hue = old ? pick(LIME, R) : pick(MOD, R);
  const S = { ...base, col: b.s === 2 ? pick(LIME, R) : hue, eave, trim: pick(pal(0xf4f1ea, 0xe6e0d2, 0xd5d8d8, 0xb9a48c, 0x9fb0b4), R), kind: b.l > 9 ? (R() < 0.55 ? 'curtain' : 'flats') : pick(['ribbon', 'ribbon', 'grid', 'flats'], R), mosaic: R() < 0.35, glass: pick([[0.30, 0.40, 0.44], [0.22, 0.32, 0.40], [0.34, 0.38, 0.36], [0.40, 0.36, 0.28]], R), flip: R() < 0.5 ? 1 : 0, solid: R() < 0.5, ribs: R() < 0.4, frame: pick([ALU, [0.75, 0.75, 0.72], [0.2, 0.2, 0.2]], R) };
  const wall = (b.wall ||= survey(b, front));
  wall.forEach((q, i) => {
    if (q.l < 0.3) return;
    const id = (b.i + i * 7) % 251, f = new (far ? FarFace : Face)(M, q.A, q.B, top, old ? 0.2 : 0.12, id), d = new Face(D, q.A, q.B, top, old ? 0.2 : 0.12, id), r = rng(b.i + i * 7919);
    if (b.w) return worship(f, d, b, S, r);
    if (old && !q.face) return rear(f, d, b, dim(R() < 0.6 ? hue : [0.86, 0.84, 0.78], 0.86), r, q.party, q.trim[1], q.trim[0]);
    if (b.s === 1) return q.party ? rear(f, d, b, S.col, r, true) : block(f, d, b, S, r, q.face ? { i } : null, solid);
    if (b.s === 2) return house(f, d, b, S, r, q.face);
    const bays = Math.max(1, Math.round(q.l / 5.6)), w = q.l / bays;
    for (let k = 0; k < bays; k++) {
      const s = rng(b.i + i * 131 + k * 17), style = !eave && s() < 0.38 ? draw(s) : main, Z = design(s, style, eave), own = b.sign?.[i + ',' + k];
      if (eave) Z.style = main;
      shop(f, d, q.l - (k + 1) * w, q.l - k * w, b, Z, own, s, q.deep, q.trim[1], q.trim[0], solid);
    }
  });
  if (M) {
    const t = pick(pal(0xffffff, 0xf0d8c8, 0xd8cfc6, 0xffe6d6), R);
    if (quad && (old || b.s === 2) && !b.w) { if (!eave) M.flat(P, top, L.conc, [0.7, 0.68, 0.64], 0.6); tiled(M, P, top, eave, t, R() < 0.75 ? L.roof : L.clay, old && !eave && !far); } else rooftop(M, P, top, b, R, S.col, far);
  }
  return { top, old, wall };
}
// mosques, temples and churches: tall arched windows in white walls
function worship(f, d, b, S, r) {
  const n = Math.max(1, Math.round(f.w / 3.6)), g = f.w / n, H = [], c = lin(0xf6f3ea), h = f.top - CURB;
  if (f.w > 2.4) for (let i = 0; i < n; i++) { const m = (i + 0.5) * g; H.push({ t0: m - 0.7, t1: m + 0.7, y0: CURB + 0.9, y1: CURB + Math.min(h - 0.9, 5.2), rise: 0.7, d: 0.3 }); }
  f.wall(0, f.w, CURB - 0.2, f.top, 0, H, L.plaster, c);
  for (const q of H) { f.rect(q.t0, q.t1, q.y0, q.y1, -0.3, L.win, [0.5, 0.45, 0.3], { uv: [0, 0, 2, 2], ao: 0.7 }); d.band(q, 0, 0.07, 0.16, L.plaster, W); sill(Object.assign(d, { col: c }), q, 0, W); }
  f.box(0, f.w, f.top - 0.25, f.top, 0, 0.35, L.plaster, W); f.box(0, f.w, f.top, f.top + 0.8, -0.25, 0, L.plaster, c, {}, 'flrub');
}
