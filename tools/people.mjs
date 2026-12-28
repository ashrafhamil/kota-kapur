// Builds the people in public/assets/people from the Rocketbox library: node tools/people.mjs RAW SRC OUT [look...]
//   RAW  the plain data written by tools/people-read.mjs      SRC  the folder with the library's Assets/ (for the textures)
// Each look becomes one mesh with one colour atlas and one normal atlas: body, head, then hair cards or extra gear.
// Heads and bodies can be mixed. Three levels of detail share the same vertices, so they only differ in their index lists.
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib';
import sharp from 'sharp'; import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { LOOKS, TONE } from './people-looks.mjs'; import { preview } from './people-preview.mjs';
const [RAW, SRC, OUT, ...ONLY] = process.argv.slice(2);
const lin = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4), srgb = (x) => (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i / 255)), cl = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;

// ----- reading -----
const folder = (n) => ['Adults', 'Professions'].map((g) => `${SRC}/Assets/Avatars/${g}/${n}/Textures`).find(fs.existsSync);
function tga(p) {
  const b = fs.readFileSync(p), t = b[2], w = b.readUInt16LE(12), h = b.readUInt16LE(14), c = b[16] / 8, top = b[17] & 32; let o = 18 + b[0]; const d = Buffer.alloc(w * h * c);
  if (t < 8) b.copy(d, 0, o, o + w * h * c); else for (let i = 0; i < w * h;) { const k = b[o++], n = (k & 127) + 1; if (k & 128) { for (let j = 0; j < n; j++) b.copy(d, (i + j) * c, o, o + c); o += c; } else { b.copy(d, i * c, o, o + n * c); o += n * c; } i += n; }
  const r = Buffer.alloc(w * h * 4, 255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((top ? y : h - 1 - y) * w + x) * c, q = (y * w + x) * 4; r[q] = d[s + (c > 2 ? 2 : 0)]; r[q + 1] = d[s + (c > 2 ? 1 : 0)]; r[q + 2] = d[s]; if (c > 3) r[q + 3] = d[s + 3]; }
  return { r, w, h };
}
// returns { d: RGBA bytes, w, h } at the size asked for; null when the avatar has no such map
async function image(n, part, kind, w, h) {
  const d = folder(n), f = fs.readdirSync(d).find((f) => f.endsWith('.tga') && f.includes(`_${part}_${kind}`)); if (!f) return null;
  const t = tga(`${d}/${f}`), raw = { width: t.w, height: t.h, channels: 4 };
  if (part !== 'opacity') return { d: await sharp(t.r, { raw }).removeAlpha().ensureAlpha().resize(w, h, { fit: 'fill' }).raw().toBuffer(), w, h };
  // hair: spread the colour under the transparent parts first, otherwise the strands get a dark or light fringe
  const a = await sharp(t.r, { raw }).extractChannel(3).resize(w, h, { fit: 'fill' }).raw().toBuffer(), p = await sharp(t.r, { raw }).resize(w, h, { fit: 'fill' }).raw().toBuffer(), o = Buffer.from(p), known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) known[i] = a[i] > 90 ? 1 : 0; spread(o, known, w, h, 60); for (let i = 0; i < w * h; i++) o[i * 4 + 3] = a[i]; return { d: o, w, h };
}
function spread(d, known, w, h, n) {
  let F = []; for (let i = 0; i < w * h; i++) if (known[i]) F.push(i);
  while (F.length && n--) { const N = []; for (const i of F) { const x = i % w, y = (i / w) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (known[j]) continue; known[j] = 2; d[j * 4] = d[i * 4]; d[j * 4 + 1] = d[i * 4 + 1]; d[j * 4 + 2] = d[i * 4 + 2]; d[j * 4 + 3] = d[i * 4 + 3]; N.push(j); } } F = N; }
}
const inv = (m) => { const [a, b, c, d, e, f, g, h, i, j, k, l] = m, D = a * (f * k - g * j) - b * (e * k - g * i) + c * (e * j - f * i), r = [(f * k - g * j) / D, (c * j - b * k) / D, (b * g - c * f) / D, 0, (g * i - e * k) / D, (a * k - c * i) / D, (c * e - a * g) / D, 0, (e * j - f * i) / D, (b * i - a * j) / D, (a * f - b * e) / D, 0, 0, 0, 0, 1]; r[3] = -(r[0] * d + r[1] * h + r[2] * l); r[7] = -(r[4] * d + r[5] * h + r[6] * l); r[11] = -(r[8] * d + r[9] * h + r[10] * l); return r; };
const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[i * 4 + j] += a[i * 4 + k] * b[k * 4 + j]; return r; };
const pt = (m, x, y, z, w = 1) => [m[0] * x + m[1] * y + m[2] * z + m[3] * w, m[4] * x + m[5] * y + m[6] * z + m[7] * w, m[8] * x + m[9] * y + m[10] * z + m[11] * w];
function read(n) {
  const M = JSON.parse(fs.readFileSync(`${RAW}/${n}.json`)), b = fs.readFileSync(`${RAW}/${n}.bin`), f = new Float32Array(b.buffer, b.byteOffset, b.length / 4), T = [];
  // the source is stored in centimetres; drop the scale from the bone matrices
  for (const b of M.bones) { const s = Math.hypot(b.m[0], b.m[4], b.m[8]) || 1; for (const i of [0, 1, 2, 4, 5, 6, 8, 9, 10]) b.m[i] /= s; }
  for (let i = 0; i < f.length; i += 54) { const t = { mat: M.mats[f[i + 8]].replace(/^A_/, ''), c: [] }; for (let k = 0; k < 3; k++) { const o = i + k * 18; t.c.push({ p: [f[o], f[o + 1], f[o + 2]], n: [f[o + 3], f[o + 4], f[o + 5]], uv: [f[o + 6], f[o + 7]], j: [f[o + 9], f[o + 10], f[o + 11], f[o + 12]], w: [f[o + 13], f[o + 14], f[o + 15], f[o + 16]], v: f[o + 17] }); } const u = Math.floor(Math.min(...t.c.map((c) => c.uv[0])) + 1e-4), v = Math.floor(Math.min(...t.c.map((c) => c.uv[1])) + 1e-4); if (u || v) for (const c of t.c) c.uv = [c.uv[0] - u, c.uv[1] - v]; T.push(t); }
  return { ...M, T, ix: Object.fromEntries(M.bones.map((b, i) => [b.n, i])) };
}
// ----- texture space helpers -----
function islands(T) {
  const par = T.map((_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, seen = new Map();
  T.forEach((t, i) => t.c.forEach((c) => { const k = `${t.mat}|${c.v}|${c.uv[0].toFixed(4)}|${c.uv[1].toFixed(4)}`; if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i); }));
  const G = new Map(); T.forEach((t, i) => { const r = find(i); t.is = r; (G.get(r) || G.set(r, []).get(r)).push(t); }); return [...G.values()];
}
function raster(T, w, h, f) {
  for (const t of T) {
    const [a, b, c] = t.c.map((q) => [q.uv[0] * w - 0.5, q.uv[1] * h - 0.5]), D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))), y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / D, q = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / D, u = 1 - v - q; if (u > -0.02 && v > -0.02 && q > -0.02) f(y * w + x, t, u, v, q); }
  }
}
const median = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1] || 0; };
const chroma = (d, i) => { const r = LIN[d[i]], g = LIN[d[i + 1]], b = LIN[d[i + 2]], s = r + g + b + 1e-4; return [r / s, g / s, b / s, s / 3]; };
const HANDS = /Hand|Finger/, ARM = /Forearm|UpperArm/, LEG = /Calf|Thigh/, FOOT = /Foot|Toe/;
const lum = (d, i) => 0.2126 * LIN[d[i]] + 0.7152 * LIN[d[i + 1]] + 0.0722 * LIN[d[i + 2]];
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };

await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
fs.mkdirSync(OUT, { recursive: true });

async function build(name, L) {
  const B = read(L.body), Hd = L.head === L.body || !L.head ? B : read(L.head), S = L.size || 1024, bones = B.bones, names = bones.map((b) => b.n);
  let T = B.T.filter((t) => t.mat === 'body' || (Hd === B && t.mat !== 'body') || (L.gear || []).includes(t.mat)).filter((t) => !(L.drop || []).includes(t.mat));
  if (Hd !== B) {
    // carry the other head over by its bones, so it sits right on this neck
    const R = Hd.bones.map((b) => { const k = B.ix[b.n]; return { k, m: mul(bones[k].m, inv(b.m)) }; });
    for (const t of Hd.T) if (t.mat === 'head' || t.mat === 'opacity' || (L.keep || []).includes(t.mat)) T.push({ mat: t.mat, c: t.c.map((c) => { const p = [0, 0, 0], n = [0, 0, 0]; c.j.forEach((j, i) => { if (!c.w[i]) return; const q = pt(R[j].m, ...c.p), m = pt(R[j].m, ...c.n, 0); for (let e = 0; e < 3; e++) { p[e] += q[e] * c.w[i]; n[e] += m[e] * c.w[i]; } }); return { ...c, p, n, j: c.j.map((j) => R[j].k), v: c.v + 1e6 }; }) });
  }
  const neck = bones[B.ix.Neck].m, headM = bones[B.ix.Head].m, eyeY = bones[B.ix.LEye].m[7], waist = bones[B.ix.Pelvis].m[7];
  // the part of the head model that runs under the collar must stay under it
  if (Hd !== B || L.tuck) for (const t of T) if (t.mat === 'head') for (const c of t.c) { const d = neck[7] + 0.005 - c.p[1]; if (d > 0 && !L.scarf) { const k = (L.tuck || 0.012) * cl(d / 0.05); for (let e = 0; e < 3; e++) c.p[e] -= c.n[e] * k; } }

  // ----- body texture -----
  const main = (c) => names[c.j[0]], bc = await image(L.body, 'body', 'color', S, S), bn = await image(L.body, 'body', 'normal', S / 2, S / 2), bs = await image(L.body, 'body', 'specular', S / 2, S / 2);
  const bodyT = T.filter((t) => t.mat === 'body'), nb = S * S, pos = new Float32Array(nb * 3), kind = new Uint8Array(nb), slot = new Uint8Array(nb), SL = { top: 1, bottom: 2, scarf: 3 };
  for (const I of islands(bodyT)) {
    let top = 0, bot = 0, foot = 0, y = 0, n = 0; for (const t of I) for (const c of t.c) { const m = main(c); n++; y += c.p[1]; if (FOOT.test(m)) foot++; else if (/Thigh|Calf|Pelvis/.test(m) || c.p[1] < waist - 0.06) bot++; else top++; }
    const s = foot > n * 0.5 ? 0 : L.robe || top >= bot ? 1 : 2; for (const t of I) t.slot = s;
  }
  raster(bodyT, S, S, (i, t, u, v, q) => { for (let e = 0; e < 3; e++) pos[i * 3 + e] = t.c[0].p[e] * u + t.c[1].p[e] * v + t.c[2].p[e] * q; const m = main(t.c[u > v && u > q ? 0 : v > q ? 1 : 2]); kind[i] = HANDS.test(m) ? 1 : ARM.test(m) ? 2 : LEG.test(m) ? 3 : FOOT.test(m) ? 4 : 5; slot[i] = t.slot; });
  for (const [x0, y0, x1, y1, dx, dy] of L.patch || []) for (let y = Math.round(y0 * S); y < y1 * S; y++) for (let x = Math.round(x0 * S); x < x1 * S; x++) { const a = (y * S + x) * 4, b = (Math.round(y + dy * S) * S + Math.round(x + dx * S)) * 4; bc.d.copy(bc.d, a, b, b + 3); }
  // which texels are bare skin: close to the colour of the hands, on a part of the body where this outfit shows skin
  const hr = [], hg = [], hl = []; for (let i = 0; i < nb; i += 3) if (kind[i] === 1) { const c = chroma(bc.d, i * 4); if (c[3] > 0.06) { hr.push(c[0]); hg.push(c[1]); hl.push(c[3]); } }
  const ref = [median(hr), median(hg), median(hl)], bare = { 1: 1, 2: L.arms ?? 0, 3: L.legs ?? 0, 4: L.feet ?? 0, 5: L.chest ?? 0 }, skin = new Float32Array(nb);
  for (let i = 0; i < nb; i++) if (bare[kind[i]]) { const c = chroma(bc.d, i * 4); skin[i] = L.gloves ? 0 : (1 - ss(0.05, 0.1, Math.hypot(c[0] - ref[0], c[1] - ref[1]) * 1.4)) * ss(0.12, 0.3, c[3] / ref[2]); }
  // close the pinholes and drop stray specks, so cloth colour never lands on an arm
  for (const m of [0, 1]) { const o = Float32Array.from(skin), at = (x, y) => (kind[y * S + x] ? 1 : 0); for (let y = 5; y < S - 5; y++) for (let x = 5; x < S - 5; x++) { const i = y * S + x; if (!bare[kind[i]]) continue; let a = 0, n = 0; for (let v = -5; v <= 5; v += 1) for (let u = -5; u <= 5; u += 1) if (at(x + u, y + v)) { a += o[i + v * S + u]; n++; } skin[i] = m ? ss(0.3, 0.7, a / n) : mix(o[i], ss(0.35, 0.65, a / n), 0.8); } }
  // head: skin is whatever is bright enough and warm enough on the face island
  const hc = await image(L.head || L.body, 'head', 'color', S, S), hn = await image(L.head || L.body, 'head', 'normal', S / 2, S / 2), hs = await image(L.head || L.body, 'head', 'specular', S / 2, S / 2);
  const headT = T.filter((t) => t.mat === 'head'), face = new Uint8Array(nb), HI = islands(headT), fi = HI.find((I) => { let hit = false; raster(I, 64, 64, (i) => { if (i === 27 * 64 + 32) hit = true; }); return hit; });
  for (const I of HI) { let u = 0, v = 0, y = 0, n = 0; for (const t of I) for (const c of t.c) { u += c.uv[0]; v += c.uv[1]; y += c.p[1]; n++; } u /= n; v /= n; y /= n; const eye = I[0].c.some((c) => /LEye$|REye$/.test(main(c))) && I.length < 200, mouth = I[0].c.some((c) => /Jaw|Tongue/.test(main(c))) || (u < 0.12 && v > 0.6); for (const t of I) { t.eye = eye; t.role = I === fi ? 1 : eye ? 2 : mouth && I.length < 400 ? 3 : 4; t.slot = t.role === 4 && L.scarf ? 3 : 0; } }
  raster(headT, S, S, (i, t) => { face[i] = t.role; });
  if (L.face) { // another person's features on the same head shape
    const o = await image(L.face, 'head', 'color', S, S), on = await image(L.face, 'head', 'normal', S / 2, S / 2), mean = (d) => { const s = [0, 0, 0]; let n = 0; for (let y = 0.3 * S; y < 0.44 * S; y += 3) for (let x = 0.4 * S; x < 0.6 * S; x += 3) { const i = ((y | 0) * S + (x | 0)) * 4; for (let e = 0; e < 3; e++) s[e] += LIN[d[i + e]]; n++; } return s.map((x) => x / n); }, a = mean(hc.d), b = mean(o.d);
    const w = (x, y, s) => 1 - ss(0.6, 1, Math.hypot((x / s - 0.5) / 0.15, (y / s - 0.39) / 0.17));
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = w(x, y, S), i = (y * S + x) * 4; if (k > 0) for (let e = 0; e < 3; e++) hc.d[i + e] = mix(hc.d[i + e], 255 * srgb(cl(LIN[o.d[i + e]] * a[e] / b[e])), k); }
    for (let y = 0; y < S / 2; y++) for (let x = 0; x < S / 2; x++) { const k = w(x, y, S / 2), i = (y * S / 2 + x) * 4; if (k > 0) for (let e = 0; e < 3; e++) hn.d[i + e] = mix(hn.d[i + e], on.d[i + e], k); }
  }
  const fl = [[], [], []]; for (let y = 0.28; y < 0.46; y += 0.004) for (let x = 0.42; x < 0.58; x += 0.004) { const i = (((y * S) | 0) * S + ((x * S) | 0)) * 4; for (let e = 0; e < 3; e++) fl[e].push(LIN[hc.d[i + e]]); }
  const fm = fl.map(median), tone = TONE[L.tone], gain = tone ? tone.map((x, e) => lin(x / 255) / fm[e]) : [1, 1, 1], bg = [0, 1, 2, 3, 4, 5].map((part) => [0, 1, 2].map((e) => { const v = []; for (let i = 0; i < nb; i += 5) if (kind[i] === (part || 1) && skin[i] > 0.8) v.push(LIN[bc.d[i * 4 + e]]); return tone && v.length ? (lin(tone[e] / 255) * (part === 5 ? 1 : 0.92)) / median(v) : 1; }));
  const fL = (fm[0] + fm[1] + fm[2]) / 3; const paint = (d, i, f) => { for (let e = 0; e < 3; e++) d[i + e] = 255 * srgb(cl(f(LIN[d[i + e]], e))); };
  const hskin = new Float32Array(nb);
  for (let i = 0; i < nb; i++) {
    const q = i * 4, r = face[i];
    if (r === 1 || (!r && !L.scarf && !L.cap)) { const c = chroma(hc.d, q), warm = ss(0.36, 0.41, c[0]), k = (hskin[i] = warm * ss(0.16, 0.42, c[3] / fL)); paint(hc.d, q, (x, e) => x * mix((L.hair || [1, 1, 1])[e], gain[e], cl(k * 1.6))); if (L.grey) { const l = lum(hc.d, q); paint(hc.d, q, (x, e) => mix(x, (0.05 + l * 3.2) * [1, 0.98, 0.95][e], L.grey * (1 - cl(k * 1.5)))); } } else if (r === 3) hskin[i] = 1;
    if (r === 2) { const l = lum(hc.d, q), k = 1 - ss(0.22, 0.45, l); paint(hc.d, q, (x, e) => mix(x, l * [1.15, 0.66, 0.4][e], k)); }
    if (r === 4 && L.hat) { const l = lum(hc.d, q); paint(hc.d, q, (x, e) => {  return L.hat[3] ? mix(x, cl((l / L.hat[3]) * lin(L.hat[e] / 255)), 1) : x * L.hat[e]; }); }
    if (skin[i] > 0) paint(bc.d, q, (x, e) => x * mix(1, bg[kind[i]][e], skin[i]));
  }
  // cap badges: wiped clean, then a plain star of our own
  for (const [x0, y0, x1, y1, c] of L.wipe || []) for (let y = Math.round(y0 * S); y < y1 * S; y++) for (let x = Math.round(x0 * S); x < x1 * S; x++) { const i = (y * S + x) * 4, g = 0.9 + 0.2 * hash(x, y); for (let e = 0; e < 3; e++) hc.d[i + e] = cl(c[e] * g, 0, 255); const j = ((y >> 1) * (S / 2) + (x >> 1)) * 4; hn.d[j] = hn.d[j + 1] = 128; }
  if (L.star) { const [cx, cy, R] = L.star; for (let y = -R; y <= R; y += 0.4 / S) for (let x = -R; x <= R; x += 0.4 / S) { const a = Math.atan2(x, -y), t = Math.abs(((a / (Math.PI * 0.4) + 10.5) % 1) - 0.5) * 2, r = Math.hypot(x, y); if (r > R * mix(1, 0.42, t)) continue; const i = (Math.round((cy + y) * S) * S + Math.round((cx + x) * S)) * 4, k = 150 + 70 * (1 - t); hc.d[i] = k; hc.d[i + 1] = k * 0.97; hc.d[i + 2] = k * 0.88; } }
  if (L.cloth) for (let i = 0; i < nb; i++) if (slot[i] || kind[i]) L.cloth(bc.d, i * 4, { x: pos[i * 3], y: pos[i * 3 + 1], z: pos[i * 3 + 2], skin: skin[i], slot: slot[i], kind: kind[i], waist, paint, lum, lin, hash, mix, ss, cl });
  // average brightness of each garment, so that dyeing it at run time gives the colour asked for
  const avg = [1, 0, 0, 0]; for (const k of [1, 2]) { const v = []; for (let i = 0; i < nb; i += 7) if (slot[i] === k && kind[i] && skin[i] < 0.2) v.push(lum(bc.d, i * 4)); avg[k] = v.length ? median(v) : 0.2; } { const v = []; for (const t of headT) if (t.slot === 3) raster([t], S, S, (i) => i % 5 || v.push(lum(hc.d, i * 4))); avg[3] = v.length ? median(v) : 0.5; }

  // ----- extra cloth and hats made here -----
  const W3 = S / 2, CH = L.sarong || L.shawl ? S / 4 : S / 16, HH = S - CH, extra = Buffer.alloc(W3 * CH * 4, 255), solid = (n) => [(n + 0.5) / 16, 0.5];
  for (let y = 0; y < CH; y++) for (let x = 0; x < W3; x++) { const i = (y * W3 + x) * 4; let c; if (L.sarong && y >= 32) c = L.sarong.weave(x / W3, (y - 32) / (CH - 32), hash); else { const n = (x / 32) | 0; c = [[11, 11, 13], [230, 228, 220]][n] || [40, 40, 44]; const g = 0.86 + 0.28 * hash(x, y); c = c.map((v) => v * g); } for (let e = 0; e < 3; e++) extra[i + e] = cl(c[e], 0, 255); }
  if (L.shawl) { // the lower part of this body's own headscarf, worn over the shoulders
    const o = await image(L.body, 'head', 'color', W3, CH - 32), top = neck[7] + 0.035, v = []; o.d.copy(extra, W3 * 32 * 4); for (let i = 0; i < W3 * (CH - 32); i += 5) if (o.d[i * 4 + 1] > 120) v.push(lum(o.d, i * 4)); avg[3] = median(v);
    const I = islands(B.T.filter((t) => t.mat === 'head')), f = I.find((I) => { let hit = false; raster(I, 64, 64, (i) => { if (i === 27 * 64 + 32) hit = true; }); return hit; });
    for (const g of I) if (g !== f && g.length > 60) for (const t of g) if (t.c.some((c) => c.p[1] < top)) T.push({ mat: 'extra', slot: 3, both: true, c: t.c.map((c) => ({ ...c, p: [c.p[0], Math.min(c.p[1], top), c.p[2]], uv: [c.uv[0], (33 + c.uv[1] * (CH - 35)) / CH], v: c.v + 3e6 })) });
  }
  const px = (x, y) => [(x * 32 + 16) / W3, 16 / CH];
  const hi = B.ix.Head, pi = B.ix.Pelvis, sp = B.ix.Spine;
  if (L.songkok) {
    const H = T.filter((t) => t.mat === 'head' || t.mat === 'opacity').flatMap((t) => t.c), y0 = eyeY + 0.052, ring = H.filter((c) => c.p[1] > y0 - 0.005 && c.p[1] < y0 + 0.035 && names[c.j[0]] === 'Head' && Math.abs(c.p[0]) < 0.12), xs = ring.map((c) => Math.abs(c.p[0])).sort((a, b) => a - b), zs = ring.map((c) => c.p[2]).sort((a, b) => a - b), rx = xs[(xs.length * 0.93) | 0] + 0.005, zb = zs[(zs.length * 0.04) | 0] - 0.004, zf = zs[(zs.length * 0.97) | 0] + 0.005, zc = (zb + zf) / 2, rz = (zf - zb) / 2, hgt = 0.088;
    const at = (a, h, k) => { const c = Math.cos(a), s = Math.sin(a), e = 0.86, X = Math.sign(c) * Math.abs(c) ** e * rx * k, Z = Math.sign(s) * Math.abs(s) ** e * rz * k; return [X, y0 + h - Z * 0.1 - 0.012 * (Z < 0 ? 1 : 0) * -Z / rz, zc + Z]; };
    for (const c of new Set(H)) if (names[c.j[0]] === 'Head' && c.p[1] > y0 - 0.012) { const X = c.p[0] / (rx * 0.95), Z = (c.p[2] - zc) / (rz * 0.95), r = Math.hypot(X, Z), k = ss(y0 - 0.012, y0 + 0.012, c.p[1]); if (r > 0.93) { const f = mix(1, 0.93 / r, k); c.p[0] *= f; c.p[2] = zc + (c.p[2] - zc) * f; } c.p[1] = Math.min(c.p[1], y0 + hgt * 0.8 - Z * 0.015); }
    const N = 32, rows = [[0, 1], [0.004, 1.012], [hgt * 0.5, 0.99], [hgt - 0.005, 0.965], [hgt, 0.945], [hgt - 0.001, 0.9], [hgt - 0.014, 0.6], [hgt - 0.012, 0.02]], V = rows.map(([h, k]) => Array.from({ length: N }, (_, i) => at((i / N) * Math.PI * 2, h, k)));
    tube(V, () => px(0), () => [[hi, 1]], 4);
  }
  function tube(V, uv, wt, slotN) { // rows of points going up, counter-clockwise seen from above
    const N = V[0].length, nor = V.map((r, j) => r.map((p, i) => { const a = V[j][(i + 1) % N], b = V[j][(i + N - 1) % N], u = V[Math.min(V.length - 1, j + 1)][i], d = V[Math.max(0, j - 1)][i], e = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], f = [u[0] - d[0], u[1] - d[1], u[2] - d[2]], n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], l = Math.hypot(...n) || 1; return n.map((x) => x / l); })), id = 2e6 + T.length;
    const C = (j, i, wrap) => { const w = wt(V[j][i % N], j).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0); while (w.length < 4) w.push([0, 0]); return { p: V[j][i % N], n: nor[j][i % N], uv: uv(j / (V.length - 1), i / N), j: w.map((x) => x[0]), w: w.map((x) => x[1] / s), v: id + j * 100 + i }; };
    for (let j = 0; j < V.length - 1; j++) for (let i = 0; i < N; i++) { const a = C(j, i), b = C(j, i + 1), c = C(j + 1, i + 1), d = C(j + 1, i); T.push({ mat: 'extra', c: [a, c, b], slot: slotN === 4 ? 0 : slotN, both: slotN !== 4 }, { mat: 'extra', c: [a, d, c], slot: slotN === 4 ? 0 : slotN, both: slotN !== 4 }); }
  }
  if (L.sarong) {
    const Y1 = waist + (L.sarong.up ?? 0.09), Y0 = L.sarong.low, Q = T.filter((t) => t.mat === 'body').flatMap((t) => t.c).filter((c) => !/Arm|Hand|Finger|arm/.test(main(c))), N = 36, R = 11, V = [];
    for (let j = 0; j < R; j++) { const y = mix(Y0, Y1, j / (R - 1)), P = Q.filter((c) => Math.abs(c.p[1] - y) < 0.05), mx = Math.max(...P.map((c) => Math.abs(c.p[0]))), z0 = Math.min(...P.map((c) => c.p[2])), z1 = Math.max(...P.map((c) => c.p[2])), k = 1 - j / (R - 1), rx = Math.min(mx, 0.22) + 0.012 + 0.012 * k, rz = Math.max((z1 - z0) / 2, 0.1) + 0.012 + 0.03 * k, zc = mix((z0 + z1) / 2, 0.0, k * 0.4); V.push(Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2, f = 1 + 0.045 * k * Math.sin(a * 7 + 1) + 0.06 * Math.exp(-(((a - 1.9) / 0.12) ** 2)); return [Math.cos(a) * rx * f, y + 0.012 * k * Math.sin(a * 3), zc + Math.sin(a) * rz * f]; })); }
    const [lt, rt, lc, rc] = ['LThigh', 'RThigh', 'LCalf', 'RCalf'].map((n) => B.ix[n]), knee = bones[lc].m[7], hip = bones[lt].m[7];
    tube(V, (v, u) => [0.004 + u * 0.992, (32 + (1 - v) * (CH - 34) + 1) / CH], (p) => { const l = ss(-0.1, 0.1, p[0]), th = ss(hip + 0.03, hip - 0.12, p[1]), ca = ss(knee + 0.12, knee - 0.12, p[1]) * 0.55; return [[pi, 1 - th], [p[0] > 0 ? lt : rt, 0], [0, 0], [0, 0]].slice(0, 0).concat([[lt, l * th * (1 - ca)], [rt, (1 - l) * th * (1 - ca)], [l > 0.5 ? lc : rc, th * ca], [pi, 1 - th]]); }, 2);
    T = T.filter((t) => t.mat !== 'body' || !t.c.every((c) => c.p[1] < Y1 - 0.03 && c.p[1] > Y0 + 0.07 && LEG.test(main(c)) ));
    if (L.sarong.under) T = T.filter((t) => t.mat !== 'body' || !t.c.every((c) => c.p[1] < Y1 - 0.02 && c.p[1] > Y0 + 0.07 && !ARM.test(main(c)) && !HANDS.test(main(c))));
  }
  if (L.flip) T = T.filter((t) => !L.flip(t, names));

  // ----- one atlas -----
  const AW = S * 2 + W3, AH = S, col = Buffer.alloc(AW * AH * 4), nw = AW / 2, nh = AH / 2, nor = Buffer.alloc(nw * nh * 4, 255); for (let i = 0; i < nw * nh; i++) { nor[i * 4] = nor[i * 4 + 1] = 128; nor[i * 4 + 2] = 20; }
  const put = (dst, dw, src, w, h, x, y, f) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = (j * w + i), b = ((y + j) * dw + x + i) * 4; f(b, a * 4, a); } };
  put(col, AW, 0, S, S, 0, 0, (b, a, i) => { bc.d.copy(col, b, a, a + 3); col[b + 3] = 255 - 127 * skin[i]; });
  put(col, AW, 0, S, S, S, 0, (b, a, i) => { hc.d.copy(col, b, a, a + 3); col[b + 3] = 255 - 127 * hskin[i]; });
  const nput = (n, s, x, y, w, h, k = 1) => n && put(nor, nw, 0, w, h, x, y, (b, a) => { nor[b] = n.d[a]; nor[b + 1] = n.d[a + 1]; nor[b + 2] = s ? cl(((s.d[a] + s.d[a + 1] + s.d[a + 2]) / 3) * 2.4 * k, 0, 255) : 20; });
  nput(bn, bs, 0, 0, S / 2, S / 2); nput(hn, hs, S / 2, 0, S / 2, S / 2);
  const gear = [...new Set(T.map((t) => t.mat))].filter((m) => !['body', 'head', 'opacity', 'extra'].includes(m)), place = { body: [0, 0, S, S], head: [S, 0, S, S], extra: [S * 2, HH, W3, CH], opacity: [S * 2, 0, W3, HH] };
  if (T.some((t) => t.mat === 'opacity')) { const o = await image(L.head || L.body, 'opacity', 'color', W3, HH); if (L.hair || L.grey) for (let i = 0; i < W3 * HH; i++) { paint(o.d, i * 4, (x, e) => x * (L.hair || [1, 1, 1])[e]); if (L.grey) { const l = lum(o.d, i * 4); paint(o.d, i * 4, (x, e) => mix(x, (0.05 + l * 3.2) * [1, 0.98, 0.95][e], L.grey)); } } put(col, AW, 0, W3, HH, S * 2, 0, (b, a) => o.d.copy(col, b, a, a + 4)); }
  let gy = 0; for (const g of gear) { const h = Math.min(W3, (HH / gear.length) & ~3), src = B.T.some((t) => t.mat === g) ? L.body : L.head, c = await image(src, g, 'color', W3, h), n = await image(src, g, 'normal', W3 / 2, h / 2), s = await image(src, g, 'specular', W3 / 2, h / 2); place[g] = [S * 2, gy, W3, h]; put(col, AW, 0, W3, h, S * 2, gy, (b, a) => { c.d.copy(col, b, a, a + 3); col[b + 3] = 255; }); nput(n, s, S, gy / 2, W3 / 2, h / 2); gy += h; }
  put(col, AW, 0, W3, CH, S * 2, HH, (b, a) => extra.copy(col, b, a, a + 4));

  // ----- one vertex list -----
  const key = new Map(), P = [], Nn = [], U = [], J = [], W = [], K = [], idx = [], cards = []; const order = { body: 0, head: 1, extra: 2 };
  for (const t of T) {
    const [x, y, w, h] = place[t.mat], hair = t.mat === 'opacity', F = t.c.map((c) => { const uv = [(x + cl(c.uv[0]) * w) / AW, (y + cl(c.uv[1]) * h) / AH], s = hair || gear.includes(t.mat) ? 0 : t.slot || 0, k = `${c.v}|${t.mat}|${uv[0].toFixed(5)}|${uv[1].toFixed(5)}|${c.n.map((q) => q.toFixed(2))}|${s}`; let i = key.get(k); if (i === undefined) { i = P.length / 3; key.set(k, i); P.push(...c.p); Nn.push(...c.n); U.push(...uv); J.push(...c.j); W.push(...c.w); K.push(s * 85, hair ? 255 : 0, t.role === 2 ? 255 : 0, 255); } return i; });
    (hair ? cards : idx).push(...F); if (hair || t.both) (hair ? cards : idx).push(F[0], F[2], F[1]);
  }
  const nv = P.length / 3, fP = new Float32Array(P), fN = new Float32Array(Nn);
  // levels of detail: full, about a third, about a tenth without hair cards
  const attr = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { attr.set([Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * 5); }
  const slim = (I, n, e) => new Uint32Array(MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), fP, 3, attr, 5, [0.25, 0.25, 0.25, 1.5, 1.5], null, Math.min(I.length, n * 3), e, ['LockBorder'].slice(0, 0))[0]);
  const l1 = slim(idx, 2600, 0.03), c1 = cards.length ? slim(cards, 500, 0.05) : [], l2 = slim(idx, 850, 0.12), lods = [[...idx, ...cards], [...l1, ...c1], [...l2]];
  // soft contact darkness in the folds between body parts (chin, armpits, between the legs), from a few rays per vertex
  { const O = l2, dirs = Array.from({ length: 24 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 24, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; }), tri = []; for (let i = 0; i < O.length; i += 3) { const a = O[i] * 3, b = O[i + 1] * 3, c = O[i + 2] * 3; tri.push([fP[a], fP[a + 1], fP[a + 2], fP[b] - fP[a], fP[b + 1] - fP[a + 1], fP[b + 2] - fP[a + 2], fP[c] - fP[a], fP[c + 1] - fP[a + 1], fP[c + 2] - fP[a + 2]]); }
    for (let i = 0; i < nv; i++) { if (K[i * 4 + 1]) continue; const n = [fN[i * 3], fN[i * 3 + 1], fN[i * 3 + 2]], o = [0, 1, 2].map((e) => fP[i * 3 + e] + n[e] * 0.03); let s = 0, tot = 0; for (const d of dirs) { const w = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (w <= 0.05) continue; tot += w; for (const t of tri) { const px = d[1] * t[8] - d[2] * t[7], py = d[2] * t[6] - d[0] * t[8], pz = d[0] * t[7] - d[1] * t[6], D = t[3] * px + t[4] * py + t[5] * pz; if (Math.abs(D) < 1e-9) continue; const tx = o[0] - t[0], ty = o[1] - t[1], tz = o[2] - t[2], u = (tx * px + ty * py + tz * pz) / D; if (u < 0 || u > 1) continue; const qx = ty * t[5] - tz * t[4], qy = tz * t[3] - tx * t[5], qz = tx * t[4] - ty * t[3], v = (d[0] * qx + d[1] * qy + d[2] * qz) / D; if (v < 0 || u + v > 1) continue; const r = (t[6] * qx + t[7] * qy + t[8] * qz) / D; if (r > 0.005 && r < 0.35) { s += w * (1 - r / 0.35); break; } } } K[i * 4 + 3] = Math.round(255 * (1 - 0.62 * cl(s / (tot || 1)))); } }

  // ----- write -----
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(), lo = [1e9, 1e9, 1e9], up = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let e = 0; e < 3; e++) { lo[e] = Math.min(lo[e], P[i * 3 + e]); up[e] = Math.max(up[e], P[i * 3 + e]); }
  const mid = lo.map((a, e) => (a + up[e]) / 2), half = Math.max(...lo.map((a, e) => (up[e] - a) / 2)), acc = (a, type, norm) => doc.createAccessor().setBuffer(buf).setArray(a).setType(type).setNormalized(!!norm);
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  const A = { POSITION: acc(Int16Array.from({ length: nv * 4 }, (_, i) => (i % 4 < 3 ? Math.round(((P[(i >> 2) * 3 + (i % 4)] - mid[i % 4]) / half) * 32767) : 0)).filter((_, i) => i % 4 < 3), 'VEC3', 1), NORMAL: acc(Int8Array.from(Nn, (x) => Math.round(cl(x, -1, 1) * 127)), 'VEC3', 1), TEXCOORD_0: acc(Uint16Array.from(U, (x) => Math.round(cl(x) * 65535)), 'VEC2', 1), JOINTS_0: acc(Uint8Array.from(J), 'VEC4'), WEIGHTS_0: acc(Uint8Array.from({ length: W.length }, (_, i) => { if (i % 4) return Math.round(W[i] * 255); return 255 - Math.round(W[i + 1] * 255) - Math.round(W[i + 2] * 255) - Math.round(W[i + 3] * 255); }), 'VEC4', 1), _K: acc(Uint8Array.from(K), 'VEC4', 1) };
  const webp = async (d, w, h, q, a) => sharp(d, { raw: { width: w, height: h, channels: 4 } }).toFormat('webp', { quality: q, alphaQuality: a, smartSubsample: true, effort: 5, exact: true }).toBuffer();
  doc.createExtension(EXTTextureWebP).setRequired(true); const ci = await webp(col, AW, AH, L.q || 84, 90), ni = await sharp(nor, { raw: { width: nw, height: nh, channels: 4 } }).removeAlpha().webp({ quality: 88, smartSubsample: true, effort: 5 }).toBuffer();
  const mat = doc.createMaterial('skin').setBaseColorTexture(doc.createTexture('c').setImage(ci).setMimeType('image/webp')).setNormalTexture(doc.createTexture('n').setImage(ni).setMimeType('image/webp')).setMetallicFactor(0).setExtras({ avg, waist });
  const mesh = doc.createMesh('body'); for (const l of lods) { const pr = doc.createPrimitive().setMaterial(mat).setIndices(acc(Uint16Array.from(l), 'SCALAR')); for (const k in A) pr.setAttribute(k, A[k]); mesh.addPrimitive(pr); }
  const Tm = (m) => [m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], m[3], m[7], m[11], m[15]], nodes = bones.map((b) => { const n = doc.createNode(b.n), l = b.p < 0 ? b.m : mul(inv(bones[b.p].m), b.m); n.setMatrix(Tm(l)); return n; });
  bones.forEach((b, i) => (b.p < 0 ? scene : nodes[b.p]).addChild(nodes[i])); const dq = [half, 0, 0, mid[0], 0, half, 0, mid[1], 0, 0, half, mid[2], 0, 0, 0, 1], sk = doc.createSkin().setInverseBindMatrices(acc(new Float32Array(bones.flatMap((b) => Tm(mul(inv(b.m), dq)))), 'MAT4')); nodes.forEach((n) => sk.addJoint(n));
  scene.addChild(doc.createNode('mesh').setMesh(mesh).setSkin(sk)); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const z = gzipSync(await io.writeBinary(doc), { level: 9 }); fs.writeFileSync(`${OUT}/${name}.glb.gz`, z);
  console.log(name.padEnd(22), `${(z.length / 1024) | 0} KB (colour ${(ci.length / 1024) | 0}, normal ${(ni.length / 1024) | 0})`, 'verts', nv, 'tris', lods.map((l) => l.length / 3).join('/'), 'waist', waist.toFixed(2), 'avg', avg.map((x) => x.toFixed(2)).join(' '));
  return { name, P: fP, N: fN, U, K, lods, col, AW, AH, avg };
}
const made = []; for (const n of ONLY.length ? ONLY : Object.keys(LOOKS)) made.push(await build(n, LOOKS[n]));
if (process.env.SHOT) await preview(made, process.env.SHOT);
