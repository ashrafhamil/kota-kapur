// A tiny software renderer for checking the people without a browser: front, back and face of every look on one sheet.
import sharp from 'sharp';
const H = 480, W = 230, F = 300;
export async function preview(list, file, tint) {
  const cw = W * 2 + F, cols = Math.min(3, list.length), rows = Math.ceil(list.length / cols), sheet = Buffer.alloc(cw * cols * H * rows * 3, 120), labels = [];
  list.forEach((m, k) => {
    const ox = (k % cols) * cw, oy = ((k / cols) | 0) * H, eye = Math.max(...Array.from({ length: m.P.length / 3 }, (_, i) => m.P[i * 3 + 1])) - 0.13;
    labels.push({ input: Buffer.from(`<svg width="260" height="16"><rect width="260" height="16"/><text x="3" y="12" font-size="12" fill="#fff" font-family="Arial">${m.name}</text></svg>`), left: ox, top: oy });
    draw(m, ox, oy, W, H, 0, 0.93, 0.98); draw(m, ox + W, oy, W, H, Math.PI, 0.93, 0.98); draw(m, ox + W * 2, oy, F, H, 0.45, eye - 0.03, 0.24);
  });
  function draw(m, ox, oy, w, h, yaw, cy, half) {
    const n = m.P.length / 3, c = Math.cos(yaw), s = Math.sin(yaw), sc = h / 2 / half, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), S = new Float32Array(n), zb = new Float32Array(w * h).fill(-1e9);
    for (let i = 0; i < n; i++) { const x = m.P[i * 3], z = m.P[i * 3 + 2]; X[i] = w / 2 + (x * c + z * s) * sc; Y[i] = h / 2 - (m.P[i * 3 + 1] - cy) * sc; Z[i] = -x * s + z * c; const nx = m.N[i * 3] * c + m.N[i * 3 + 2] * s, nz = -m.N[i * 3] * s + m.N[i * 3 + 2] * c; S[i] = (0.45 + 0.75 * Math.max(0, nx * 0.4 + m.N[i * 3 + 1] * 0.45 + nz * 0.75)) * (0.4 + 0.6 * m.K[i * 4 + 3] / 255); }
    const I = m.lods[0];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], d = I[t + 2], D = (X[b] - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (Y[b] - Y[a]); if (D > -1e-6) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[d]))), x1 = Math.min(w - 1, Math.floor(Math.max(X[a], X[b], X[d]))), y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[d]))), y1 = Math.min(h - 1, Math.floor(Math.max(Y[a], Y[b], Y[d])));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const v = ((x - X[a]) * (Y[d] - Y[a]) - (X[d] - X[a]) * (y - Y[a])) / D, q = ((X[b] - X[a]) * (y - Y[a]) - (x - X[a]) * (Y[b] - Y[a])) / D, u = 1 - v - q; if (u < 0 || v < 0 || q < 0) continue;
        const z = Z[a] * u + Z[b] * v + Z[d] * q; if (z <= zb[y * w + x]) continue;
        const tu = m.U[a * 2] * u + m.U[b * 2] * v + m.U[d * 2] * q, tv = m.U[a * 2 + 1] * u + m.U[b * 2 + 1] * v + m.U[d * 2 + 1] * q, i = (Math.min(m.AH - 1, (tv * m.AH) | 0) * m.AW + Math.min(m.AW - 1, (tu * m.AW) | 0)) * 4;
        if (m.K[a * 4 + 1] && m.col[i + 3] < 110) continue; zb[y * w + x] = z; const l = S[a] * u + S[b] * v + S[d] * q, o = ((oy + y) * cw * cols + ox + x) * 3, mk = tint && !m.K[a * 4 + 1] && m.col[i + 3] < 200; for (let e = 0; e < 3; e++) sheet[o + e] = Math.min(255, m.col[i + e] * l * 1.1 * (mk ? [0.5, 1.4, 0.5][e] : 1));
      }
    }
  }
  await sharp(sheet, { raw: { width: cw * cols, height: H * rows, channels: 3 } }).composite(labels).png().toFile(file);
}
