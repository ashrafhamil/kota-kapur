// Who walks around town: which library body and head each look uses, and what is changed to suit Ipoh.
// tone: skin colour; hair: hair colour gain; arms/legs/feet/chest: where the outfit shows skin; patch: paint over a badge
// by copying texture from [x0, y0, x1, y1] + [dx, dy]; robe: one long garment; gear: extra library parts to keep.
export const TONE = { light: [205, 160, 132], kuning: [190, 144, 112], sawo: [165, 119, 89], tan: [143, 99, 72], dark: [112, 76, 55], deep: [92, 62, 46] };
const BLACK = [0.28, 0.27, 0.27];
// checked cotton: broad dark checks with thin light lines
const plaid = (a, b, c) => (u, v, hash) => {
  const x = (u * 14) % 1, y = (v * 9) % 1, m = (x < 0.5 ? 1 : 0) + (y < 0.5 ? 1 : 0), line = Math.abs(x - 0.25) < 0.025 || Math.abs(y - 0.25) < 0.03 || Math.abs(x - 0.75) < 0.018, k = 0.9 + 0.2 * hash(Math.floor(u * 512), Math.floor(v * 220)), q = line ? c : m === 2 ? a : m === 1 ? a.map((p, i) => (p + b[i]) / 2) : b;
  return q.map((p) => p * k);
};
// woven songket: dark ground with small gold figures
const songket = (g, gold) => (u, v, hash) => { const x = (u * 24) % 1, y = (v * 8 + (Math.floor(u * 24) % 2) * 0.5) % 1, d = Math.abs(x - 0.5) * 1.3 + Math.abs(y - 0.5), on = d < 0.3 && d > 0.12, n = 0.85 + 0.3 * hash(Math.floor(u * 512), Math.floor(v * 220)); return (on || v > 0.95 || v < 0.05 ? gold : g).map((p) => p * n); };
// small printed flowers for baju kurung cloth; brightness only, the colour comes from dyeing
const flowers = (d, i, o) => {
  if (o.skin > 0.3) return; const a = Math.atan2(o.x, o.z + 0.02) * 0.17, s = 0.075, gx = a / s, gy = o.y / s, cx = Math.floor(gx), cy = Math.floor(gy); let k = 0;
  for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) { const X = cx + e, Y = cy + f, h = o.hash(X, Y), px = X + 0.5 + (h - 0.5) * 0.6, py = Y + 0.5 + (o.hash(Y, X) - 0.5) * 0.6, dx = gx - px, dy = gy - py, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx) + h * 6, R = 0.2 + 0.18 * h + 0.09 * Math.cos(t * 5); if (r < R) k = Math.max(k, r < 0.07 ? 0.2 : 1 - 0.4 * (r / R)); else if (Math.abs(Math.sin(t * 1.5)) > 0.96 && r < R + 0.16) k = Math.max(k, 0.55); }
  o.paint(d, i, (x) => x * (1 + 1.3 * k));
};
const plain = (l) => (d, i, o) => { if (o.skin < 0.5 && o.slot === 1) { const L = o.lum(d, i); o.paint(d, i, (x) => o.mix(x, L * l, 0.92)); } };
// a plain shirt front: the printed picture gives way to the colour of the cloth around it
const bare = (d, i, o) => { if (o.slot !== 1 || o.skin > 0.3 || o.z < 0) return; const k = o.ss(0, 0.04, o.z) * (0.85 + 0.15 * o.hash(i, 3)); o.paint(d, i, (x, e) => o.mix(x, [0.0125, 0.0125, 0.0165][e] * (0.75 + 0.5 * o.hash(i, 7)), k)); };
export const LOOKS = {
  // names the wardrobe and the story already use
  Male_Adult_09: { body: 'Male_Adult_09', size: 1536, arms: 1, tone: 'kuning', q: 88, cloth: bare },
  Male_Adult_01: { body: 'Male_Adult_01', head: 'Male_Adult_10', arms: 1, legs: 1, tone: 'kuning' },
  Male_Adult_05: { body: 'Male_Adult_17', tone: 'tan', cap: 1, patch: [[0.518, 0.496, 0.565, 0.52, 0, 0.042]] },
  Female_Adult_01: { body: 'Female_Adult_03', arms: 1, chest: 1, feet: 1, tone: 'light' },
  Female_Adult_05: { body: 'Female_Adult_06', scarf: 1, robe: 1, feet: 1, tone: 'sawo', drop: ['opacity'] },
  Female_Adult_10: { body: 'Female_Adult_10', robe: 1, feet: 1, tone: 'kuning', drop: ['opacity'], scarf: 1 },
  Construction_Male_01: { body: 'Construction_Male_08', gear: ['helmet'], tone: 'tan' },
  Business_Male_02: { body: 'Business_Male_02', tone: 'light' },
  Business_Female_01: { body: 'Business_Female_01', chest: 1, feet: 1, tone: 'tan' },
  // men
  Tee: { body: 'Male_Adult_16', head: 'Business_Male_05', arms: 1, tone: 'sawo', hair: BLACK, cloth: plain(1.6) },
  Mekanik: { body: 'Male_Adult_11', head: 'Wood_Male_01', arms: 1, tone: 'tan', cap: 1 },
  Kemeja: { body: 'Male_Adult_08', head: 'Business_Male_06', arms: 1, tone: 'sawo' },
  Pakcik: { body: 'Male_Adult_14', head: 'Male_Adult_05', tone: 'tan' },
  Kopiah: { body: 'Male_Adult_15', robe: 1, feet: 1, tone: 'sawo', cap: 1 },
  BajuMelayu: { body: 'Male_Adult_15', head: 'Male_Adult_07', robe: 1, feet: 1, tone: 'sawo', hair: [0.5, 0.5, 0.5], songkok: 1, sarong: { under: 1, low: 0.52, up: 0.06, weave: songket([26, 22, 40], [168, 132, 62]) } },
  Sarong: { body: 'Male_Adult_16', head: 'Male_Adult_14', arms: 1, feet: 1, tone: 'tan', grey: 0.25, hair: [0.6, 0.6, 0.6], cloth: plain(3.2), sarong: { low: 0.1, up: 0.05, weave: plaid([44, 58, 84], [96, 40, 44], [205, 196, 170]) } },
  Track: { body: 'Male_Adult_10', head: 'Male_Adult_10', face: 'Male_Adult_04', tone: 'dark', hair: BLACK },
  // women
  Bunga: { body: 'Female_Adult_06', face: 'Female_Adult_11', scarf: 1, robe: 1, feet: 1, tone: 'kuning', drop: ['opacity'], cloth: flowers },
  Tudung: { body: 'Female_Adult_09', head: 'Female_Adult_06', face: 'Business_Female_03', scarf: 1, feet: 1, tone: 'sawo', drop: ['opacity'] },
  Kurti: { body: 'Female_Adult_06', head: 'Business_Female_01', shawl: 1, robe: 1, feet: 1, tone: 'dark', cloth: flowers },
  TeeF: { tuck: 0.002, body: 'Female_Adult_17', head: 'Sports_Female_02', arms: 1, chest: 1, feet: 1, tone: 'light', cloth: plain(1.2) },
  Aunty: { tuck: 0.002, body: 'Female_Adult_01', head: 'Business_Female_03', arms: 1, chest: 1, tone: 'kuning', grey: 0.25 },
  Skirt: { body: 'Female_Adult_02', head: 'Female_Adult_11', legs: 1, feet: 1, tone: 'sawo' },
  Chef_Female_01: { body: 'Chef_Female_01', arms: 1, tone: 'light', cap: 1 },
  // police: no real force's flag, crest or lettering
  Police_Male_01: { body: 'Police_Male_01', gear: ['equipment', 'pistol'], tone: 'tan', cap: 1, hat: [30, 38, 62, 0.13], patch: [[0.05, 0.47, 0.25, 0.57, 0, 0.12], [0.77, 0.47, 0.93, 0.57, 0, 0.12]], cloth: (d, i, o) => { if (o.skin < 0.5) { const L = o.lum(d, i), c = L * 0.5; o.paint(d, i, (x, e) => c * [0.42, 0.56, 1][e]); } } },
  Police_Male_05: { body: 'Police_Male_05', arms: 1, tone: 'kuning', cap: 1, hat: [30, 38, 62, 0.6], patch: [[0.327, 0.53, 0.35, 0.556, 0, -0.045], [0.65, 0.53, 0.673, 0.556, 0, -0.045]], wipe: [[0.12, 0.61, 0.232, 0.74, [16, 19, 28]], [0.38, 0.667, 0.62, 0.752, [13, 14, 18]]], star: [0.177, 0.68, 0.026], cloth: (d, i, o) => { if (o.slot === 1 && o.skin < 0.5 && o.lum(d, i) > 0.12) o.paint(d, i, (x, e) => x * [0.36, 0.47, 0.72][e]); } },
};
