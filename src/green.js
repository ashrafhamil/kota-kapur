// Grass round the player, the limestone hills, the mountains and the town past the edge of the map.
import * as THREE from 'three';
import { city, CURB, rng } from './city.js';
import { patch, tex } from './materials.js';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
// ---------- grass tufts: one instanced mesh that follows the player ----------
export class Grass {
  constructor(scene, mat, geos, green, R, bare = () => false) {
    this.bare = bare; this.green = green; this.R = R; this.x = this.z = 1e9;
    this.ims = geos.map((g, i) => { const m = new THREE.InstancedMesh(g, mat, i ? 700 : 9000); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); scene.add(m); return m; });
  }
  update(x, z) {
    if (Math.hypot(x - this.x, z - this.z) < 1.5) return;
    this.x = x; this.z = z;
    const { R, green, ims } = this, st = 0.6, n = [0, 0], N = Math.ceil(R / st), ci = Math.round(x / st), cj = Math.round(z / st), h = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
    for (let j = -N; j <= N; j++) for (let i = -N; i <= N; i++) {
      const a = ci + i, b = cj + j, px = (a + h(a, b, 1)) * st, pz = (b + h(a, b, 2)) * st, d = Math.hypot(px - x, pz - z); if (d > R) continue;
      const g = green.at(px, pz), s = city.surface(px, pz); if ((s !== 4 && s !== 0) || h(a, b, 3) > g * (0.55 + 0.45 * Math.sin(px * 0.13) * Math.cos(pz * 0.11) + 0.35) || this.bare(px, pz)) continue;
      const w = h(a, b, 4) < (s === 4 ? 0.02 : 0.13) ? 1 : 0, im = ims[w], k = n[w]; if (k >= im.instanceMatrix.count) continue; n[w]++;
      const f = Math.min(1, (R - d) / (R * 0.3)), t = h(a, b, 5) * 6.28, c = Math.cos(t), q = Math.sin(t), y = (s === 4 ? 0.42 : 0.7) * (0.7 + h(a, b, 6) * 0.7) * (0.25 + 0.75 * f), l = 0.5 + h(a, b, 7) * 0.35, T = 0.75 + 0.4 * h(a, b, 8), dry = h(Math.floor(px / 5), Math.floor(pz / 5), 9) * 0.35;
      im.instanceMatrix.array.set([c * l, 0, -q * l, 0, 0, y, 0, 0, q * l, 0, c * l, 0, px, CURB, pz, 1], k * 16); im.instanceColor.array.set([T * (0.95 + dry), T, T * (0.85 - dry * 0.6)], k * 3);
    }
    ims.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
  }
}
// ---------- hills ----------
// Haze for things kilometres away: thinner than the street fog so the shapes stay readable, thicker near the ground.
const HAZE = 'float hzA=length(vWP-cameraPosition)*fogDensity,hzK=1.-exp(-hzA*mix(.62,.40,smoothstep(0.,260.,vWP.y))); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,clamp(hzK,0.,.94));';
const hazy = (m) => { const o = m.onBeforeCompile; m.onBeforeCompile = (s) => { o(s); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', HAZE); }; return m; };
export function karstMaterial() {
  const t = tex('karst.webp', true), n = tex('karst_nor.webp'); t.wrapS = t.wrapT = n.wrapS = n.wrapT = THREE.ClampToEdgeWrapping; for (const q of [t, n]) q.flipY = false;
  const m = hazy(patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: 'karst', uv: true, uniforms: { tK: { value: t }, tKn: { value: n } }, pars: 'uniform sampler2D tK,tKn; varying vec2 vRot;',
    map: 'diffuseColor.rgb=texture2D(tK,vU).rgb;',
    normal: 'vec3 kn=texture2D(tKn,vU).xyz*2.-1.; kn=vec3(kn.x,kn.z,-kn.y); normal=normalize((viewMatrix*vec4(vRot.x*kn.x-vRot.y*kn.z,kn.y,vRot.y*kn.x+vRot.x*kn.z,0.)).xyz);' })), o = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { o(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRot=vec2(1.,0.);\n#ifdef USE_INSTANCING\nvRot=normalize(instanceMatrix[0].xz);\n#endif'); };
  return m;
}
// Where the real ranges stand, seen from old town: Lang and Cheroh to the north-east, Tambun to the east, Rapat and Lanno to the south-east.
// [compass bearing, distance from the middle of the map, shape, size]
export const HILLS = [[8, 1420, 1, 0.8], [14, 1330, 3, 0.72], [21, 1480, 0, 0.9], [38, 1250, 0, 0.62], [43, 1330, 1, 0.66], [58, 1650, 2, 1], [66, 1540, 1, 1], [72, 1500, 3, 1.05], [79, 1720, 0, 1.25], [87, 1480, 1, 0.75], [96, 1600, 2, 0.95], [104, 1420, 0, 0.8], [118, 1300, 3, 0.8], [124, 1240, 1, 0.85], [130, 1380, 2, 1], [137, 1260, 0, 0.95], [143, 1400, 3, 1.05], [151, 1320, 1, 0.9], [160, 1520, 2, 1.05], [168, 1380, 0, 0.85], [181, 1650, 3, 0.9], [332, 1700, 1, 0.75], [341, 1620, 0, 0.8]];
const mid = () => { const { x0, x1, z0, z1 } = city.box; return [(x0 + x1) / 2, (z0 + z1) / 2]; };
export function hills() { const [cx, cz] = mid(), r = rng(31); return HILLS.map(([b, d, n, s]) => { const a = (b * Math.PI) / 180; return { n, x: cx + Math.sin(a) * d, z: cz - Math.cos(a) * d, s: s * 1.05, yaw: r() * 6.28 }; }); }
// Kledang to the west and the Titiwangsa main range far to the east: forest on granite, so long soft ridges
export function ranges() {
  const [cx, cz] = mid(), N = (x, y) => { const f = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (t) => t * t * (3 - 2 * t); return (f(i, j) * (1 - k(u)) + f(i + 1, j) * k(u)) * (1 - k(v)) + (f(i, j + 1) * (1 - k(u)) + f(i + 1, j + 1) * k(u)) * k(v); }, ridge = (x, y) => { let s = 0, a = 1, n = 0; for (let k = 0; k < 4; k++) { s += a * (1 - Math.abs(N(x * 2 ** k + k * 9, y * 2 ** k + k * 5) * 2 - 1)); n += a; a *= 0.5; } return s / n; };
  const p = [], ix = [], one = (b0, b1, d0, deep, H, seed, nu, nv) => { const k0 = p.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, b = ((b0 + (b1 - b0) * u) * Math.PI) / 180, d = d0 + deep * v, x = Math.sin(b) * d, z = -Math.cos(b) * d, end = Math.min(1, Math.min(u, 1 - u) * 5), e = Math.sin(Math.min(1, v * 1.25) * 1.57) ** 1.2; p.push(cx + x, -6 + H * e * end * end * (3 - 2 * end) * (0.25 + 1.05 * ridge(x / 1500 + seed, z / 1500) * (0.5 + 0.7 * N(b * 5 + seed, 3))), cz + z); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = k0 + j * (nu + 1) + i; ix.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } };
  one(205, 322, 1900, 1700, 400, 3, 110, 14); one(25, 172, 4300, 2100, 760, 8, 120, 12); one(-20, 60, 3300, 1500, 430, 15, 70, 9);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals();
  return new THREE.Mesh(g, hazy(patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), { key: 'range', map: 'float rc=vns(vWP.xz*.045+vWP.y*.03),rb=vns(vWP.xz*.0045); diffuseColor.rgb=mix(vec3(.030,.066,.024),vec3(.062,.105,.036),rb)*(.45+1.*rc);' })));
}
// ---------- the town that carries on past the edge ----------
export function suburbs(scene, clear) {
  const { x0, x1, z0, z1 } = city.box, [cx, cz] = mid(), r = rng(5), S = new Map(), c = new THREE.Color(), lin = (h, k = 1) => { c.set(h); return [c.r * k, c.g * k, c.b * k]; };
  const WALL = ['#e7dcc4', '#d9cba8', '#c4d0c6', '#dcc3b0', '#e9e5da', '#cfd6da', '#e3d29a', '#b9c7bd'], ROOF = [['#8f4a34', 1], ['#a05a3e', 1], ['#7d4231', 1], ['#8b8f90', 0], ['#7c8586', 0], ['#96705a', 0], ['#4f6f63', 0], ['#5d6f86', 0]];
  // a pitched or flat block; uv.x says what the surface is (0 wall, 1 tiles, 2 zinc, 3 slab)
  const quad = (o, a, b, d, e, col, k) => { const i = o.p.length / 3, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; o.p.push(...a, ...b, ...d, ...e); for (let q = 0; q < 4; q++) { o.n.push(n[0] / l, n[1] / l, n[2] / l); o.c.push(...col); } const U = Math.hypot(...u), V = Math.hypot(...v); o.u.push(k * 100, 0, k * 100 + U, 0, k * 100 + U, V, k * 100, V); o.i.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const block = (x, z, yaw, w, d, h, col, roof, pitch) => {
    const k = Math.floor((Math.atan2(z - cz, x - cx) + Math.PI) / 0.5236), o = S.get(k) || S.set(k, { p: [], n: [], c: [], u: [], i: [] }).get(k), C = Math.cos(yaw), s = Math.sin(yaw), P = (a, y, b) => [x + C * a + s * b, y, z - s * a + C * b], q = [[-w, d], [w, d], [w, -d], [-w, -d]], y0 = CURB - 0.3;
    for (let i = 0; i < 4; i++) { const A = q[i], B = q[(i + 1) % 4]; quad(o, P(A[0], y0, A[1]), P(B[0], y0, B[1]), P(B[0], h, B[1]), P(A[0], h, A[1]), col, 0); }
    const [rc, tile] = roof, R = lin(rc, 0.75 + r() * 0.45), e = 0.6, K = pitch ? (tile ? 1 : 2) : 3;
    if (!pitch) return quad(o, P(-w, h, d), P(w, h, d), P(w, h, -d), P(-w, h, -d), lin('#8d8a82', 0.6 + r() * 0.5), 3);
    const t = h + d * pitch, y = h - e * pitch, W = w + 0.4; quad(o, P(-W, y, d + e), P(W, y, d + e), P(W, t, 0), P(-W, t, 0), R, K); quad(o, P(W, y, -d - e), P(-W, y, -d - e), P(-W, t, 0), P(W, t, 0), R, K);
    for (const g of [1, -1]) quad(o, P(g * w, h, g * d), P(g * w, h, -g * d), P(g * w, t, 0), P(g * w, t, 0), col, 0);
  };
  const YAW = 0.24, C = Math.cos(YAW), s = Math.sin(YAW), trees = [];
  for (let v = -1500; v < 1500; v += 30) for (let u = -1500; u < 1500; ) {
    const L = 10 + r() * 34, X = cx + C * (u + L / 2) + s * v, Z = cz - s * (u + L / 2) + C * v, out = Math.max(x0 - X, X - x1, z0 - Z, Z - z1), dens = out < 260 ? 0.8 : out < 480 ? 0.55 : 0.18; u += L + (r() < 0.25 ? 14 : 3.5);
    if (out < 8 + L * 0.55 || out > 760) continue;
    const near = clear.some((h) => Math.hypot(h.x - X, h.z - Z) < 215 * h.s);
    if (!near && r() < dens) {
      const t = r(), roof = ROOF[Math.floor(r() * 8)], wall = lin(WALL[Math.floor(r() * 8)], 0.62 + r() * 0.25);
      if (t < 0.035) { const h = 24 + r() * 34; block(X, Z, YAW + (r() < 0.5 ? 1.57 : 0), 9 + r() * 5, 7 + r() * 3, h, wall, roof, 0); block(X, Z, YAW, 3, 3, h + 3.2, wall, roof, 0); }
      else if (t < 0.13) block(X, Z, YAW, L / 2, 8, 9 + r() * 7, wall, roof, 0);
      else { const h = t < 0.5 ? 3.4 + r() : 6.4 + r() * 1.6; block(X, Z, YAW, L / 2, 5.2 + r() * 1.6, h, wall, roof, 0.32 + r() * 0.22); if (r() < 0.6) block(X + s * 8.5, Z + C * 8.5, YAW, L / 2 - 1, 2.4, 2.7, wall, ROOF[3 + Math.floor(r() * 3)], 0.18); }
    }
    for (let k = 0; k < (near ? 2 : 3); k++) if (r() < (out < 480 ? 0.32 : 0.45)) trees.push([X + (r() - 0.5) * L * 1.2 + s * (r() < 0.5 ? 13 : -13), Z + (r() - 0.5) * 9 + C * (r() < 0.5 ? 13 : -13)]);
  }
  const mat = patch(new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true }), { key: 'suburb', uv: true,
    map: `float fk=floor(vU.x/100.+.001); vec2 fw=vec2(vU.x-fk*100.,vU.y); float wn=0.,fz=smoothstep(700.,150.,length(vWP-cameraPosition));
      if(fk<.5){ vec2 q=fract(fw/vec2(3.1,3.3)); wn=step(.3,q.x)*step(q.x,.78)*step(.32,q.y)*step(q.y,.78); diffuseColor.rgb*=(.78+.4*vns(vec2(vWP.x+vWP.z,vWP.y*.4)*.7))*mix(1.,.22,wn*(.4+.6*fz)); }
      else if(fk<1.5) diffuseColor.rgb*=(.72+.5*vns(vWP.xz*.9))*(1.-.28*fz*step(.72,fract(fw.y*2.6)));
      else if(fk<2.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.04),smoothstep(.5,.8,vns(vWP.xz*.35))*.6)*(1.-.22*fz*step(.55,fract(fw.x*1.3)));
      else diffuseColor.rgb*=.7+.5*vns(vWP.xz*.4);`,
    rough: 'if(fk>1.5&&fk<2.5) roughnessFactor=.5;', emis: 'totalEmissiveRadiance+=vec3(1.,.76,.46)*wn*uNight*.8*step(.62,h21(floor(fw/vec2(3.1,3.3))+floor(vWP.xz*.03)));' });
  for (const o of S.values()) { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', o.p, 3], ['normal', o.n, 3], ['color', o.c, 3], ['uv', o.u, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(o.i); scene.add(new THREE.Mesh(g, mat)); }
  return trees;
}
// ---------- street furniture ----------
// all of it shares one material: the paint is in the vertex colour, roughness in u and metalness in v
export function propMaterial() {
  const m = patch(new THREE.MeshStandardMaterial({ vertexColors: true }), { key: 'prop', uv: true,
    map: 'float gd=vns(vWP.xz*7.+vWP.y*5.),gs=vns(vec2((vWP.x+vWP.z)*14.,vWP.y*1.6)); diffuseColor.rgb*=(.80+.26*gd)*(1.-.30*smoothstep(.62,.95,gs))*mix(.66,1.,smoothstep(.1,.55,vWP.y));',
    rough: 'roughnessFactor=clamp(vU.x+(gd-.5)*.22-uWet*.25,.06,1.); metalnessFactor=vU.y;' }), o = m.onBeforeCompile;
  // pure magenta in the model means "the colour of this copy"; everything else keeps its own paint
  m.onBeforeCompile = (s) => { o(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#if defined(USE_COLOR)&&defined(USE_INSTANCING_COLOR)\nvColor.rgb=(color.r>.9&&color.g<.1&&color.b>.9)?instanceColor.rgb:color.rgb;\n#endif'); };
  return m;
}
export function drainMaterial() {
  // u runs along the drain in metres, v across it; v above 2 is the bare soil round a tree
  return patch(new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), { key: 'drain', uv: true,
    map: `float dn=vns(vWP.xz*6.),dm=vns(vWP.xz*.7); float gr=0.; if(vU.y>1.5) diffuseColor.rgb=mix(vec3(.12,.085,.055),vec3(.09,.12,.04),smoothstep(.45,.7,dm))*(.6+.7*dn); else { float sl=vU.x/.62,f=fract(sl),e=min(f,1.-f)*.62; float px=fwidth(vU.x)+.004; gr=step(.84,fract(floor(sl)/6.17)); vec3 cc=vec3(.40,.385,.35)*(.62+.5*dm+.25*dn); float gap=1.-smoothstep(.006,.006+px,e); float slot=(1.-smoothstep(.028,.028+px,e))*step(abs(abs(vU.y-.5)-.2),.09); cc*=1.-.85*max(gap*.7,slot); vec2 b=fract(vec2(vU.x/.05,vU.y*4.)); vec3 st=mix(vec3(.015),vec3(.24,.235,.225)*(.7+.5*dn),max(step(.55,b.x),step(.88,b.y))); st=mix(st,vec3(.12),smoothstep(.02,.06,px)); diffuseColor.rgb=mix(cc,st,gr); diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.06,min(vU.y,1.-vU.y))); } diffuseColor.rgb*=1.-.35*uWet;`,
    rough: 'roughnessFactor=mix(mix(.95,.5,gr),.35,uWet*.8);' });
}
// ---------- road signs and street names ----------
const SG = { stop: [0, 8, 0.38, 2.15], speed: [1, 20, 0.32, 2.2], nopark: [2, 20, 0.3, 2.2], park: [3, 4, 0.4, 2.2], zebra: [4, 4, 0.42, 2.3] }, NW = 384, NH = 36;
export function signs(L) {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 1960; const g = c.getContext('2d'); g.fillStyle = '#8d9294'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle';
  const cell = (n, w, f) => { g.save(); g.translate(n * 192, 1512); g.beginPath(); g.rect(0, 0, w, 192); g.clip(); f(); g.restore(); }, disc = (R, col) => { g.fillStyle = col; g.beginPath(); g.arc(96, 96, R, 0, 7); g.fill(); };
  city.names.forEach((n, i) => { const x = (i % 4) * NW, y = Math.floor(i / 4) * NH; g.fillStyle = '#0c3a78'; g.fillRect(x, y, NW, NH); g.strokeStyle = '#e9edf0'; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, NW - 6, NH - 6); g.fillStyle = '#f4f6f6'; g.font = 'bold 23px Arial'; g.fillText(n.toUpperCase(), x + NW / 2, y + NH / 2 + 1, NW - 26); });
  cell(0, 192, () => { g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, 192, 192); g.fillStyle = '#b3141a'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = 0.3927 + i * 0.7854; g.lineTo(96 + Math.cos(a) * 90, 96 + Math.sin(a) * 90); } g.fill(); g.fillStyle = '#fff'; g.font = 'bold 34px Arial'; g.fillText('BERHENTI', 96, 98, 160); });
  cell(1, 192, () => { disc(97, '#c0161c'); disc(76, '#f5f5f2'); g.fillStyle = '#111'; g.font = 'bold 92px Arial'; g.fillText('50', 96, 102); });
  cell(2, 192, () => { disc(97, '#c0161c'); disc(78, '#144a96'); g.strokeStyle = '#c0161c'; g.lineWidth = 19; g.beginPath(); g.moveTo(38, 38); g.lineTo(154, 154); g.stroke(); });
  cell(3, 192, () => { g.fillStyle = '#144a96'; g.fillRect(0, 0, 192, 192); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(9, 9, 174, 174); g.fillStyle = '#fff'; g.font = 'bold 118px Arial'; g.fillText('P', 96, 84); g.font = 'bold 25px Arial'; g.fillText('BERBAYAR', 96, 160, 150); });
  cell(4, 192, () => { g.fillStyle = '#144a96'; g.fillRect(0, 0, 192, 192); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(96, 18); g.lineTo(176, 160); g.lineTo(16, 160); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(98, 66, 9, 0, 7); g.fill(); g.beginPath(); g.moveTo(97, 82); g.lineTo(93, 112); g.lineTo(76, 144); g.moveTo(93, 112); g.lineTo(112, 144); g.moveTo(72, 100); g.lineTo(97, 88); g.lineTo(116, 104); g.stroke(); });
  g.save(); g.translate(0, 1512 + 192); [['#0b5a35', ['↑  Pusat Bandar', '←  Lumut', '→  Tambun']], ['#0b5a35', ['↑  Kuala Kangsar', '←  Stesen Keretapi', '→  Gopeng']], ['#5a3215', ['↑  Bandar Lama', '←  Muzium', '→  Gua Tempurung']]].forEach(([b, t], i) => { g.fillStyle = b; g.fillRect(i * 512, 0, 512, 256); g.strokeStyle = '#f2f2ee'; g.lineWidth = 7; g.strokeRect(i * 512 + 12, 12, 488, 232); g.fillStyle = '#f6f6f2'; g.textAlign = 'left'; g.font = 'bold 48px Arial'; t.forEach((s, k) => g.fillText(s, i * 512 + 40, 64 + k * 66, 440)); }); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; const p = [], n = [], u = [], ix = [], W = c.width, H = c.height, GREY = [6 * 192 + 40, 1512 + 40];
  const at = (s, x, y, z) => { const C = Math.cos(s.yaw), S = Math.sin(s.yaw); return [s.x + C * x + S * z, y, s.z - S * x + C * z]; }, push = (s, pts, z, N, uv) => { const k = p.length / 3, C = Math.cos(s.yaw), S = Math.sin(s.yaw); pts.forEach(([x, y], i) => { p.push(...at(s, x, y, z)); n.push(S * N, 0, C * N); u.push(uv(i)[0] / W, uv(i)[1] / H); }); for (let i = 1; i < pts.length - 1; i++) N > 0 ? ix.push(k, k + i, k + i + 1) : ix.push(k, k + i + 1, k + i); };
  const post = (s, x, z, h, w = 0.032) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, b = ((i + 1) / 5) * 6.283, k = p.length / 3; for (const [q, y] of [[a, 0], [b, 0], [b, h], [a, h]]) { p.push(...at(s, x + Math.sin(q) * w, y + CURB, z + Math.cos(q) * w)); const Q = at({ x: 0, z: 0, yaw: s.yaw }, Math.sin(q), 0, Math.cos(q)); n.push(...Q); u.push(GREY[0] / W, GREY[1] / H); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); } }, rect = (w, y, h) => [[-w, y], [w, y], [w, y + h], [-w, y + h]], grey = () => GREY;
  for (const s of L.names) { const x = (s.n % 4) * NW, y = Math.floor(s.n / 4) * NH, e = 2, m = rect(0.72, CURB + 1.95, 0.27), uv = [[x + e, y + NH - e], [x + NW - e, y + NH - e], [x + NW - e, y + e], [x + e, y + e]]; push(s, m, 0.022, 1, (i) => uv[i]); push(s, m, -0.022, -1, (i) => uv[[1, 0, 3, 2][i]]); post(s, -0.6, 0, 2.3); post(s, 0.6, 0, 2.3); }
  for (const s of L.signs) {
    if (s.k === 'guide') { const x = s.v * 512, y = 1704, m = rect(1.25, CURB + 2.1, 1.25), uv = [[x + 2, y + 254], [x + 510, y + 254], [x + 510, y + 2], [x + 2, y + 2]]; push(s, m, 0.05, 1, (i) => uv[i]); push(s, m, 0.03, -1, grey); post(s, -0.95, 0, 3.3, 0.05); post(s, 0.95, 0, 3.3, 0.05); continue; }
    const [k, sides, R, y] = SG[s.k], q = Array.from({ length: sides }, (_, i) => { const a = Math.PI / sides + (i / sides) * 6.283; return [Math.cos(a), Math.sin(a)]; }), f = sides === 4 ? 1.414 : 1; push(s, q.map(([a, b]) => [a * R * f, CURB + y + b * R * f]), 0.045, 1, (i) => [k * 192 + 96 + q[i][0] * 94 * (sides === 4 ? f : sides === 8 ? 0.97 : 1), 1608 - q[i][1] * 94 * (sides === 4 ? f : sides === 8 ? 0.97 : 1)]); push(s, q.map(([a, b]) => [a * R * f, CURB + y + b * R * f]), 0.035, -1, grey); post(s, 0, 0, y + R * 0.8);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); o.setIndex(ix);
  return new THREE.Mesh(o, patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.42, metalness: 0.1 }), { key: 'rsign', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.16;' }));
}
