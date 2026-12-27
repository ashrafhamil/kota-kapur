// Packs the motion clips for the people: node tools/people-moves.mjs RAW OUT
//   RAW  the anim.json / anim.bin written by tools/people-read.mjs
// Walks and runs are cut to one clean cycle that starts with the left foot forward and carries its real stride length, so feet
// can be tied to the ground covered. Standing clips are cut short and their ends blended into a loop.
import fs from 'node:fs'; import { gzipSync } from 'node:zlib';
const [RAW, OUT] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(`${RAW}/anim.json`)), b = fs.readFileSync(`${RAW}/anim.bin`), D = new Float32Array(b.buffer, b.byteOffset, b.length / 4), nb = M.bones.length, FS = 3 + nb * 4 + 12;
const par = JSON.parse(fs.readFileSync(`${RAW}/Male_Adult_09.json`)).bones, P = M.bones.map((n) => { const q = par.find((x) => x.n === n); return q.p < 0 ? -1 : M.bones.indexOf(par[q.p].n); }), rest = { m: par.find((x) => x.n === 'Pelvis').m[7], f: JSON.parse(fs.readFileSync(`${RAW}/Female_Adult_01.json`)).bones.find((x) => x.n === 'Pelvis').m[7] };
const FACE = new Set(['MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop']), USE = M.bones.map((n, i) => i).filter((i) => !FACE.has(M.bones[i]));
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], conj = (a) => [-a[0], -a[1], -a[2], a[3]], norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, lerp = (a, b, t) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return norm(a.map((x, i) => x + (b[i] * s - x) * t)); };
// name in the game: [clip, how, rate, longest]
const GO = 'go', LOOP = 'loop';
const SET = {
  m: { idle: ['m_idle_neutral_01', LOOP, 15, 7], idle2: ['m_idle_neutral_03', LOOP, 15, 7], idle3: ['m_idle_neutral_06', LOOP, 15, 7], look: ['m_idle_look_around_01', LOOP, 15, 7], wait: ['m_idle_waiting_01', LOOP, 15, 9], call: ['m_cell_phone_talk_01', LOOP, 15, 8], text: ['m_cell_phone_textmessage', LOOP, 15, 7], talk: ['m_gestic_talk_neutral_01', LOOP, 15, 8], talk2: ['m_gestic_talk_relaxed_01', LOOP, 15, 8], talk3: ['m_gestic_talk_excited_01', LOOP, 15, 8], listen: ['m_gestic_listen_neutral_01', LOOP, 15, 7], angry: ['m_gestic_talk_angry_01', LOOP, 15, 7], sit: ['m_sit_chair_idle_neutral_01', LOOP, 10, 6], sit2: ['m_sit_chair_idle_relaxed_01', LOOP, 10, 6], walk: ['m_walk_neutral', GO], walk2: ['m_walk_stroll_01', GO], walk3: ['m_walk_cool_01', GO], run: ['m_run_neutral', GO], sprint: ['m_run_fast_01', GO] },
  f: { idle: ['f_idle_neutral_02', LOOP, 15, 7], idle2: ['f_idle_neutral_04', LOOP, 15, 7], idle3: ['f_idle_touch_hair_01', LOOP, 15, 7], look: ['f_idle_look_around_01', LOOP, 15, 7], wait: ['f_idle_waiting_01', LOOP, 15, 9], call: ['f_cell_phone_talk_01', LOOP, 15, 8], text: ['f_cell_phone_textmessage', LOOP, 15, 7], talk: ['f_gestic_talk_neutral_01', LOOP, 15, 8], talk2: ['f_gestic_talk_relaxed_01', LOOP, 15, 8], talk3: ['f_gestic_talk_neutral_02', LOOP, 15, 8], listen: ['f_gestic_listen_neutral_01', LOOP, 15, 7], angry: ['f_gestic_talk_angry_01', LOOP, 15, 7], sit: ['f_sit_chair_idle_neutral_01', LOOP, 10, 6], sit2: ['f_sit_chair_idle_relaxed_01', LOOP, 10, 6], walk: ['f_walk_neutral', GO], walk2: ['f_walk_stroll_01', GO], walk3: ['f_walk_neutral_01', GO], run: ['f_run_neutral', GO] },
};
const head = { rest, bones: USE.map((i) => M.bones[i]), clips: {} }, out = [];
for (const sex in SET) for (const name in SET[sex]) {
  const [src, how, rate = 30, longest] = SET[sex][name], c = M.clips.find((c) => c.n === src); if (!c) { console.log('missing', src); continue; }
  const N = c.frames, step = 30 / rate, F = (i) => { const o = c.at + Math.max(0, Math.min(N - 1, i)) * FS; return { p: [...D.subarray(o, o + 3)], q: Array.from({ length: nb }, (_, k) => [...D.subarray(o + 3 + k * 4, o + 7 + k * 4)]), f: [...D.subarray(o + 3 + nb * 4, o + FS)] }; };
  const all = Array.from({ length: N }, (_, i) => F(i)), diff = (a, b) => { let s = 0; for (const k of USE) { const x = all[a].q[k], y = all[b].q[k]; s += 1 - Math.abs(x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3]); } return s; };
  let from, len, yaw = 0, stride = 0, fade;
  if (how === GO) {
    let best = 1e9; for (let T = 14; T <= Math.min(48, N - 1); T++) for (let i = 0; i + T < N; i++) { let s = 0; for (const o of [0, 2, 4]) s += diff(Math.min(N - 1 - T, i + o), Math.min(N - 1, i + o + T)); if (s < best - 0.0004) { best = s; from = i; len = T; } }
    const a = all[from].p, z = all[from + len].p, dx = z[0] - a[0], dz = z[2] - a[2]; stride = Math.hypot(dx, dz); yaw = -Math.atan2(dx, dz); fade = Math.min(5, from + 1); head.err = best;
    console.log(sex, name, src, 'frames', N, 'cycle', from, len, 'err', best.toFixed(4), 'stride', stride.toFixed(2), 'speed', (stride / (len / 30)).toFixed(2), 'turned', ((yaw * 180) / Math.PI).toFixed(0));
  } else {
    fade = Math.min(18, Math.floor(N / 4)); from = fade; len = Math.min(N - fade - 1, Math.round(longest * 30)); len -= len % step;
    let sx = 0, sz = 0; for (let i = from; i < from + len; i += 5) { const f = all[i].f; sx += f[0] - f[6]; sz += f[2] - f[8]; } yaw = Math.atan2(sz, sx); if (Math.abs(yaw) < 0.35 || name.startsWith('sit')) yaw = 0; console.log(sex, name, src, 'frames', N, 'uses', len, 'turned', ((yaw * 180) / Math.PI).toFixed(0), 'pelvis', all[from].p[1].toFixed(2));
  }
  const Y = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], cs = Math.cos(yaw), sn = Math.sin(yaw), base = all[from].p, end = all[from + len].p; let fr = [];
  for (let i = 0; i < len; i += step) {
    const g = (k) => { const A = all[Math.max(0, Math.min(N - 1, k))], t = how === GO ? (k - from) / len : 0, x = A.p[0] - base[0] - (end[0] - base[0]) * t, z = A.p[2] - base[2] - (end[2] - base[2]) * t; return { q: USE.map((b) => { const p = P[b]; return p < 0 ? mul(Y, A.q[b]) : mul(conj(A.q[p]), A.q[b]); }), p: [x * cs + z * sn, A.p[1] / rest[sex], -x * sn + z * cs], l: (A.f[2] - A.p[2]) * cs - (A.f[0] - A.p[0]) * sn }; };
    let s = g(from + i); const w = (i - (len - fade)) / fade; if (w > 0) { const o = g(from + i - len); s = { l: s.l, q: s.q.map((q, k) => lerp(q, o.q[k], w)), p: s.p.map((x, k) => x + (o.p[k] - x) * w) }; } fr.push(s);
  }
  if (how === GO) { let k = 0; fr.forEach((f, i) => { if (f.l > fr[k].l) k = i; }); fr = [...fr.slice(k), ...fr.slice(0, k)]; }
  let prev = null; const at = out.length; for (const f of fr) { f.q.forEach((q, k) => { q = norm(q); if (prev && prev[k][0] * q[0] + prev[k][1] * q[1] + prev[k][2] * q[2] + prev[k][3] * q[3] < 0) q = q.map((x) => -x); f.q[k] = q; for (const x of q) out.push(Math.round(x * 32767)); }); prev = f.q; for (const x of f.p) out.push(Math.round(x * 8192)); }
  (head.clips[sex] ||= {})[name] = { at, n: fr.length, t: +(len / 30).toFixed(4), ...(stride ? { len: +stride.toFixed(4) } : {}) };
}
const js = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - ((js.length + 4) % 4)) % 4, 32), h = Buffer.alloc(4); h.writeUInt32LE(js.length + pad.length); const z = gzipSync(Buffer.concat([h, js, pad, Buffer.from(Int16Array.from(out).buffer)]), { level: 9 }); fs.writeFileSync(`${OUT}/moves.bin.gz`, z); console.log('moves', (z.length / 1024) | 0, 'KB');
