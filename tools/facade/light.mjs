// Evens out the grain in light that was baked into mesh corners: node tools/facade/light.mjs in.glb out.glb
// Corners at one point of one flat surface are averaged, then blended a few times with their neighbours along long edges.
import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO(), doc = await io.read(process.argv[2]), root = doc.getRoot(), buf = root.listBuffers()[0];
for (const mesh of root.listMeshes()) for (const pr of mesh.listPrimitives()) {
  const P = pr.getAttribute('POSITION'), C = pr.getAttribute('COLOR_0'), I = pr.getIndices(), n = I ? I.getCount() : P.getCount(), at = (i) => (I ? I.getScalar(i) : i), K = new Map(), pos = [], col = [], w = [], near = [], ix = [];
  for (let i = 0; i < n; i += 3) {
    const v = [0, 1, 2].map((j) => P.getElement(at(i + j), [])), a = v[1].map((q, k) => q - v[0][k]), b = v[2].map((q, k) => q - v[0][k]), N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...N);
    if (l < 1e-9) continue;
    const t = v.map((p, j) => {
      const c = C.getElement(at(i + j), []), k = [...p.map((q) => Math.round(q * 1000)), ...N.map((q) => Math.round((q / l) * 20))].join();
      let g = K.get(k);
      if (g === undefined) K.set(k, (g = pos.length)), pos.push(p), col.push([0, 0, 0]), w.push(0), near.push(new Set());
      for (let q = 0; q < 3; q++) col[g][q] += c[q] * l;
      w[g] += l;
      return g;
    });
    for (let j = 0; j < 3; j++) { const x = t[j], y = t[(j + 1) % 3]; if (Math.hypot(...pos[x].map((q, k) => q - pos[y][k])) > 0.16) near[x].add(y), near[y].add(x); }
    ix.push(...t);
  }
  let c = col.map((q, i) => q.map((v) => v / w[i]));
  for (let r = 0; r < 4; r++) c = c.map((q, i) => (near[i].size < 2 ? q : q.map((v, k) => { let s = 0; for (const j of near[i]) s += c[j][k]; return v * 0.4 + (s / near[i].size) * 0.6; })));
  const rgba = new Uint8Array(c.length * 4);
  // stored as square roots so dark corners keep their steps; places.js squares them again
  c.forEach((q, i) => { for (let k = 0; k < 3; k++) rgba[i * 4 + k] = Math.round(Math.sqrt(Math.min(1, Math.max(0, q[k]))) * 255); rgba[i * 4 + 3] = 255; });
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  pr.setAttribute('POSITION', acc('VEC3', new Float32Array(pos.flat()))).setAttribute('COLOR_0', acc('VEC4', rgba).setNormalized(true)).setIndices(acc('SCALAR', new Uint32Array(ix)));
  for (const a of [P, C, I]) a?.dispose();
  console.log('corners', n, '->', pos.length);
}
await io.write(process.argv[3], doc);
