// Rocketbox FBX files -> plain data for tools/people.mjs and tools/people-moves.mjs: node tools/people-read.mjs SRC OUT
// SRC is a folder holding the library's Assets/Avatars and Assets/Animations files (any subset). Output, y up, metres:
//   NAME.json + NAME.bin   bones (world rest matrices), triangles as corners: position, normal, uv, material, 4 weights
//   anim.json + anim.bin   per clip and frame: pelvis position, world rotation of every kept bone, both ankle and toe positions
import fs from 'node:fs'; import path from 'node:path';
// the loader only wants a page for its textures, which are read elsewhere
const img = () => ({ addEventListener() { }, removeEventListener() { }, style: {} }); globalThis.window ??= globalThis; globalThis.document ??= { createElementNS: img, createElement: img };
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const [SRC, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const FACE = ['MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop'], short = (n) => n.replace('Bip01', '').replace(/[ _]/g, '');
const kept = (o) => { const n = short(o.name); if (!o.name.startsWith('Bip01') || !n || /Nub|Footsteps/.test(n)) return false; if (n.includes('Finger')) { const k = n.split('Finger')[1]; return k.length === 1 || (k.length === 2 && k[1] === '1'); } const p = short(o.parent?.name || ''); return FACE.includes(n) || !(p === 'Head' || p === 'MJaw'); };
const files = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { recursive: true }).filter((f) => f.endsWith('.fbx')).map((f) => path.join(d, f)).sort() : []);
const load = (f) => { const b = fs.readFileSync(f), g = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''), w = new THREE.Group(); w.scale.setScalar(0.01); w.add(g); w.updateMatrixWorld(true); const bones = []; g.traverse((o) => kept(o) && bones.push(o)); return { w, g, bones }; };
const up = (o, L) => { let p = o; while (p && !L.includes(p)) p = p.parent; return p; }, save = (n, meta, data) => { fs.writeFileSync(`${OUT}/${n}.json`, JSON.stringify(meta)); fs.writeFileSync(`${OUT}/${n}.bin`, Buffer.from(Float32Array.from(data).buffer)); };
const row = (m) => { const e = m.elements; return [0, 1, 2, 3].flatMap((i) => [e[i], e[i + 4], e[i + 8], e[i + 12]]); };
for (const f of files(`${SRC}/Assets/Avatars`)) {
  const n = path.basename(f, '.fbx'), { g, bones } = load(f); let me; g.traverse((o) => { if (o.isMesh && (!me || o.geometry.attributes.position.count > me.geometry.attributes.position.count)) me = o; });
  // rest pose from the skin itself, which is what the mesh was bound to
  const sk = me.skeleton, bind = (o) => { const i = sk.bones.findIndex((b) => b === o || b.name === o.name); return i < 0 ? o.matrixWorld.clone() : new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).multiply(g.matrix).multiply(new THREE.Matrix4().copy(sk.boneInverses[i]).invert()); };
  const geo = me.geometry, A = geo.attributes, ix = geo.index, nor = new THREE.Matrix3().getNormalMatrix(me.matrixWorld), p = new THREE.Vector3(), q = new THREE.Vector3(), mats = [].concat(me.material).map((m) => m.name.replace(/^[^_]+_/, '').split('.')[0]), ids = new Map(), out = [], to = sk.bones.map((b) => bones.indexOf(up(b, bones)));
  const group = new Uint8Array(A.position.count); for (const u of geo.groups) for (let i = u.start; i < u.start + u.count; i++) group[ix ? ix.getX(i) : i] = u.materialIndex;
  for (let k = 0; k < (ix ? ix.count : A.position.count); k++) {
    const i = ix ? ix.getX(k) : k; p.fromBufferAttribute(A.position, i).applyMatrix4(me.matrixWorld); q.fromBufferAttribute(A.normal, i).applyMatrix3(nor).normalize(); const key = p.toArray().map((x) => x.toFixed(5)).join(); if (!ids.has(key)) ids.set(key, ids.size);
    const w = {}; for (let e = 0; e < 4; e++) { const x = A.skinWeight.getComponent(i, e), b = to[A.skinIndex.getComponent(i, e)]; if (x > 0 && b >= 0) w[b] = (w[b] || 0) + x; } const t = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = t.reduce((a, b) => a + b[1], 0) || 1; while (t.length < 4) t.push([0, 0]);
    out.push(...p.toArray(), ...q.toArray(), A.uv.getX(i), 1 - A.uv.getY(i), group[i], ...t.map((x) => +x[0]), ...t.map((x) => x[1] / s), ids.get(key));
  }
  const m = bones.map((b) => bind(b)); save(n, { name: n, mats, bones: bones.map((b, i) => ({ n: short(b.name), p: bones.indexOf(up(b.parent, bones)), m: row(m[i]) })) }, out);
  console.log(n, 'tris', out.length / 54, mats.join(), 'bones', bones.length, 'pelvis', m[0].elements.slice(12, 15).map((x) => x.toFixed(2)).join(), 'size', new THREE.Box3().setFromArray(out.filter((_, i) => i % 18 < 3)).getSize(p).toArray().map((x) => x.toFixed(2)).join());
}
const clips = [], data = []; let B = null;
for (const f of files(`${SRC}/Assets/Animations`)) {
  const n = path.basename(f, '.max.fbx'), { w, g, bones } = load(f), c = g.animations[0], mx = new THREE.AnimationMixer(g), by = Object.fromEntries(bones.map((b) => [short(b.name), b])); B ||= bones.map((b) => short(b.name)).filter((n) => !FACE.includes(n)); if (!c) { console.log('no motion in', n); continue; } mx.clipAction(c).play();
  const N = Math.round(c.duration * 30) + 1, at = data.length, v = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let i = 0; i < N; i++) { mx.setTime(Math.min(c.duration - 1e-4, i / 30)); w.updateMatrixWorld(true); data.push(...by.Pelvis.getWorldPosition(v).toArray()); for (const b of B) data.push(...(by[b] ? by[b].getWorldQuaternion(q) : q.identity()).toArray()); for (const b of ['LFoot', 'LToe0', 'RFoot', 'RToe0']) data.push(...by[b].getWorldPosition(v).toArray()); }
  clips.push({ n, at, frames: N, fps: 30 }); console.log('clip', n, N, 'pelvis', data.slice(at, at + 3).map((x) => x.toFixed(2)).join(), 'missing', B.filter((b) => !by[b]).join());
}
save('anim', { bones: B, clips }, data);
