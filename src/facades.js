// Ipoh shophouses and town blocks, built from the real footprints: five-foot ways, shutters, parapets and signboards.
// Everything is drawn in code. One texture sheet holds the wall, window, shutter and shopfront tiles.
import * as THREE from 'three';
import { patch, tex } from './materials.js';
import { CURB, rng } from './city.js';
const TILE = 256, COLS = 8, ROWS = 4;
// tile numbers on the sheet
export const T = { shutter: 0, arch: 1, louvre: 2, strip: 3, office: 4, flat: 5, plain: 6, vent: 7, shop: 8, roof: 16, tile: 17, conc: 18, soffit: 19, gable: 20 };
// lime-wash colours seen on old Malaysian streets
const LIME = [0xe8dec8, 0xdccba4, 0xb9cbc4, 0xe2c6b4, 0xc3d0d8, 0xefe9dc, 0xd0d6bd, 0xe5d49a, 0xd3a48f, 0x9fb8ae, 0xd6d0c4, 0xefe3c4, 0xe9e4da, 0xc9b9a0];
const MODERN = [0xdedbd3, 0xc8c4ba, 0xb9c0c4, 0xe6dfcf, 0xcdbfa8, 0xa9adb0];
const TIMBER = [0x2f5d50, 0x6b3a26, 0x3b5f7a, 0x7c2f2a, 0x4a4036, 0x86703c];
// invented shop names, none of them a real business
export const NAMES = ['KOPITIAM SERI PELANGI', 'KEDAI RUNCIT PAK MAT', 'NASI KANDAR WAK DIN', 'TAUGE AYAM AH LEK', 'KEDAI EMAS DELIMA', 'FARMASI SIHAT SELALU', 'KEDAI JAM WAKTU', 'BENGKEL MOTOR ABANG LAN', 'KEDAI KAIN MELATI', 'DOBI BERSERI', 'GUNTING RAMBUT SEGAK', 'KEDAI BUKU BAKTI', 'ROTI CANAI SUBUH', 'BISKUT KAMPAR ROAD', 'TELEFON & AKSESORI', 'KEDAI BASIKAL LAJU', 'PUSAT ELEKTRIK TERANG', 'KEDAI KOPI PUTIH LAMA', 'STUDIO GAMBAR KENANGAN', 'PERABOT JATI INDAH', 'KEDAI UBAT TERATAI', 'CENDOL PAK SU', 'HARDWARE KUKUH', 'KEDAI KASUT TAPAK'];
// signs for the shops you can walk into; `src/spots.js` puts them on their buildings
export const OWN = ['RUMAH SEWA ABANG LONG', 'KOPITIAM SERI PELANGI', 'BUTIK MELATI', 'KEDAI SENAPANG RIMBA', 'BENGKEL ABANG LAN', 'KEDAI RUNCIT PAK MAT', 'KEDAI EMAS DELIMA', 'PAJAK GADAI MAJU', 'KEDAI JAM WAKTU', 'FARMASI SIHAT SELALU'];
const ALL = [...NAMES.filter((n) => !OWN.includes(n)), ...OWN], RND = ALL.length - OWN.length;
export const signId = (n) => ALL.indexOf(n);
const SIGNC = [['#8c1f1a', '#ffe7a8'], ['#0f4c3a', '#fff3d0'], ['#1c2f5c', '#ffffff'], ['#e8b923', '#6a1410'], ['#f4efe2', '#9c1f1a'], ['#23262a', '#ffd35c']];

function sheet() {
  const c = document.createElement('canvas'), h = document.createElement('canvas');
  c.width = h.width = COLS * TILE; c.height = h.height = ROWS * TILE;
  const g = c.getContext('2d'), b = h.getContext('2d'), R = rng(41);
  // alpha 1 means "tint with the building colour"; the second canvas is height, for the bump map
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); b.fillStyle = '#808080'; b.fillRect(0, 0, h.width, h.height);
  const mask = document.createElement('canvas'); mask.width = c.width; mask.height = c.height; const k = mask.getContext('2d'); k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height);
  const at = (n, f) => { const x = (n % COLS) * TILE, y = Math.floor(n / COLS) * TILE; for (const q of [g, b, k]) { q.save(); q.beginPath(); q.rect(x, y, TILE, TILE); q.clip(); q.translate(x, y); } f(); for (const q of [g, b, k]) q.restore(); };
  // paint a rectangle: colour, height 0..255, tintable (1), timber (.5) or neither (0)
  const box = (x, y, w, H, col, z = 128, t = 0) => { g.fillStyle = col; g.fillRect(x, y, w, H); b.fillStyle = `rgb(${z},${z},${z})`; b.fillRect(x, y, w, H); const m = Math.round(t * 255); k.fillStyle = `rgb(${m},${m},${m})`; k.fillRect(x, y, w, H); };
  const stain = (n = 26) => { for (let i = 0; i < n; i++) { const x = R() * TILE, w = 3 + R() * 16, y = R() * 90, H = 40 + R() * 160, q = g.createLinearGradient(0, y, 0, y + H); q.addColorStop(0, `rgba(60,52,40,${0.05 + R() * 0.13})`); q.addColorStop(1, 'rgba(60,52,40,0)'); g.fillStyle = q; g.fillRect(x, y, w, H); } };
  const glass = (x, y, w, H) => { const q = g.createLinearGradient(x, y, x + w, y + H); q.addColorStop(0, '#26343b'); q.addColorStop(0.5, '#3d525c'); q.addColorStop(1, '#182126'); g.fillStyle = q; g.fillRect(x, y, w, H); b.fillStyle = '#404040'; b.fillRect(x, y, w, H); k.fillStyle = '#404040'; k.fillRect(x, y, w, H); };
  const louvres = (x, y, w, H) => { box(x, y, w, H, '#fff', 150, 0.5); for (let j = 5; j < H - 5; j += 6) box(x + 4, y + j, w - 8, 3, '#8b8b8b', 95, 0.5); };
  const wall = () => { box(0, 0, TILE, TILE, '#fff', 128, 1); stain(); };
  at(T.shutter, () => { wall(); for (const x of [24, 98, 172]) { box(x - 5, 44, 70, 152, '#f4f0e6', 170, 1); louvres(x, 52, 28, 136); louvres(x + 32, 52, 28, 136); box(x - 9, 192, 78, 9, '#e8e2d4', 205, 1); } box(0, 236, TILE, 10, '#efe9dc', 200, 1); });
  at(T.arch, () => { wall(); for (const x of [18, 96, 174]) { g.fillStyle = '#f6f2e8'; g.beginPath(); g.arc(x + 32, 78, 37, Math.PI, 0); g.fill(); b.fillStyle = '#b0b0b0'; b.beginPath(); b.arc(x + 32, 78, 37, Math.PI, 0); b.fill(); glass(x + 5, 78, 54, 2); g.fillStyle = '#2f4148'; g.beginPath(); g.arc(x + 32, 78, 28, Math.PI, 0); g.fill(); k.fillStyle = '#404040'; k.beginPath(); k.arc(x + 32, 78, 28, Math.PI, 0); k.fill(); box(x, 80, 64, 120, '#f6f2e8', 176, 1); louvres(x + 5, 82, 26, 116); louvres(x + 33, 82, 26, 116); box(x - 4, 200, 72, 8, '#e6dfcf', 205, 1); } });
  at(T.louvre, () => { wall(); box(20, 58, 216, 130, '#efeae0', 165, 1); for (let i = 0; i < 4; i++) { glass(26 + i * 53, 64, 45, 118); for (let j = 0; j < 12; j++) box(26 + i * 53, 66 + j * 10, 45, 2, '#9fb0b5', 120); } box(14, 188, 228, 8, '#ddd6c8', 205, 1); box(6, 40, 244, 14, '#e9e3d6', 215, 1); });
  at(T.strip, () => { wall(); glass(0, 70, TILE, 104); for (let i = 0; i < 6; i++) box(i * 43, 70, 4, 104, '#c9cdcf', 160); box(0, 120, TILE, 3, '#c9cdcf', 160); box(0, 62, TILE, 8, '#d9d4c8', 200, 1); box(0, 174, TILE, 8, '#d9d4c8', 200, 1); });
  at(T.office, () => { glass(0, 0, TILE, TILE); for (let i = 0; i < 4; i++) box(i * 64, 0, 7, TILE, '#aeb4b6', 185); box(0, 216, TILE, 40, '#c9c5ba', 170, 1); });
  at(T.flat, () => { wall(); box(20, 66, 90, 112, '#efeae0', 165, 1); glass(26, 72, 38, 100); glass(68, 72, 38, 100); box(146, 62, 88, 134, '#cfc9bc', 90, 1); glass(152, 68, 76, 128); box(138, 150, 104, 46, '#e4dece', 210, 1); for (let i = 0; i < 9; i++) box(143 + i * 11, 156, 4, 38, '#7d786c', 90, 1); });
  at(T.plain, () => { wall(); stain(24); });
  at(T.vent, () => { wall(); for (const x of [52, 148]) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) box(x + i * 15, 88 + j * 15, 9, 9, '#3b372f', 60); });
  // shopfronts: folding doors, roller shutters, glass, open kopitiam
  for (let n = 0; n < 8; n++) at(T.shop + n, () => {
    box(0, 0, TILE, TILE, '#fff', 128, 1); stain(10); box(0, 0, TILE, 34, '#d8d2c4', 170, 1);
    if (n % 4 === 0) { box(18, 40, 220, 216, '#6f7577', 120); for (let j = 42; j < 256; j += 9) box(18, j, 220, 4, '#949a9b', 160); }
    else if (n % 4 === 1) for (let i = 0; i < 6; i++) { box(14 + i * 38, 40, 36, 216, '#fff', 150, 0.5); box(20 + i * 38, 50, 24, 90, '#9a9a9a', 95, 0.5); box(20 + i * 38, 152, 24, 92, '#b5b5b5', 100, 0.5); }
    else {
      // open to the shop behind: alpha .25 lets the shader look into a room
      box(8, 36, 240, 220, '#6b5a45', 175, 1); box(16, 44, 224, 212, '#0c0a08', 30, 0.25);
      if (n % 4 === 3) { for (const x of [16, 88, 164, 235]) box(x, 44, 5, 212, '#8d9294', 185); box(16, 84, 224, 5, '#8d9294', 185); box(16, 232, 72, 24, '#7d8284', 160); box(169, 232, 66, 24, '#7d8284', 160); }
      else for (const x of [16, 28, 40, 206, 218, 230]) { box(x, 44, 10, 212, '#fff', 165, 0.5); box(x + 2, 56, 6, 80, '#8f8f8f', 95, 0.5); box(x + 2, 150, 6, 92, '#a8a8a8', 100, 0.5); }
    }
  });
  at(T.roof, () => { box(0, 0, TILE, TILE, '#6f6a62', 128); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,18,15' : '190,180,165'},.10)`; g.fillRect(R() * TILE, R() * TILE, 4 + R() * 30, 3 + R() * 20); } });
  at(T.tile, () => { box(0, 0, TILE, TILE, '#8a4430', 110); for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const v = R() * 34; box(i * 16 + 1, j * 16, 13, 13, `rgb(${134 + v},${62 + v * 0.6},${42 + v * 0.4})`, 185); box(i * 16, j * 16 + 13, 16, 3, '#4a2419', 60); } });
  at(T.conc, () => { box(0, 0, TILE, TILE, '#a5a096', 128); stain(40); });
  at(T.soffit, () => { box(0, 0, TILE, TILE, '#cfc8b8', 128, 1); for (let i = 0; i < 8; i++) box(i * 32, 0, 7, TILE, '#8d7a5e', 190); });
  at(T.gable, () => { wall(); box(88, 70, 80, 80, '#f2ede1', 190, 1); box(98, 80, 60, 60, '#d9d1c0', 110, 1); });
  // pack the mask into alpha
  const A = g.getImageData(0, 0, c.width, c.height), Mk = k.getImageData(0, 0, c.width, c.height); for (let i = 3; i < A.data.length; i += 4) A.data[i] = Mk.data[i - 3];
  const N = (d, srgb) => { const t = new THREE.DataTexture(d, c.width, c.height, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return [N(new Uint8Array(A.data.buffer), true), N(new Uint8Array(b.getImageData(0, 0, c.width, c.height).data.buffer))];
}
export function facadeMaterial() {
  const [map, bump] = sheet(), rooms = tex('rooms.webp', true);
  rooms.wrapS = rooms.wrapT = THREE.ClampToEdgeWrapping;
  // uv counts tiles, aTile picks one, so a wall can repeat a tile without extra triangles
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true }), {
    key: 'facade', uv: true, uniforms: { tF: { value: map }, tB: { value: bump }, tPl: { value: tex('white_plaster_02_diff.webp', true) }, tPn: { value: tex('white_plaster_02_nor.webp') }, tRooms: { value: rooms } },
    pars: `uniform sampler2D tF,tB,tPl,tPn,tRooms; varying vec4 vTile; float fA; vec2 fU,wU; bool isShop;
      // where the view ray meets the walls of the room behind the opening, looked up in a sheet of painted rooms
      vec3 inside(vec2 uv,vec3 V){ vec3 n=normalize(vWN),t=normalize(cross(vec3(0.,1.,0.),n)); vec2 id=floor(vU)+floor(vWP.xz*.12); float s1=h21(id+.7),s3=h21(id*2.9+9.1);
        vec3 d=vec3(dot(V,t),V.y,max(.02,-dot(V,n)))*vec3(.19,.29,.17); if(dFdx(vU.x)*dot(dFdx(vWP),t)+dFdy(vU.x)*dot(dFdy(vWP),t)<0.) uv.x=1.-uv.x;
        vec3 p=vec3(uv,0.),k=(step(vec3(0.),d)-p)/(d+sign(d)*1e-5),h=p+d*min(k.x,min(k.y,k.z)); vec2 q=.5+(h.xy-.5)/(1.+h.z); if(k.x<min(k.y,k.z)) q=vec2(d.x>0.?.25+.5*h.z:.75-.5*h.z,.25+.5*h.y); q=clamp(q,.006,.994);
        float r=s1*6.; float ix=r<1.8?0.:r<3.6?2.:r<4.3?1.:r<5.?5.:3.; vec2 c=vec2(mod(ix,4.),3.-floor(ix*.25)); return textureLod(tRooms,(c+q)*.25,clamp(log2(length(vWP-cameraPosition)*.12),0.,4.)).rgb*(.75+.5*s3); }
      vec4 fT(sampler2D s,vec2 u,vec2 o){ vec2 f=clamp(fract(u),.006,.994); vec2 c=vec2(mod(vTile.x,8.),floor(vTile.x/8.+.01)); vec2 k=vec2(1./8.,1./4.); return textureGrad(s,(c+vec2(f.x,1.-f.y)+o)*k,dFdx(u)*k,-dFdy(u)*k); }`,
    map: `fU=vU; vec4 ft=fT(tF,fU,vec2(0.)); fA=ft.a; vec3 tim=vec3(vTile.y,vTile.z,vTile.w); float wl=smoothstep(.62,.85,fA),tm=smoothstep(.30,.36,fA)*(1.-wl); diffuseColor.rgb=ft.rgb*mix(mix(vec3(1.),tim,tm),vColor.rgb,wl); float gm=vns(vWP.xz*.7+vWP.y*.9),g2=vns(vec2(vWP.x+vWP.z,vWP.y*.35)*1.7); vec3 wt=normalize(cross(vec3(0.,1.,0.),vWN)+vec3(1e-4,0.,0.)); wU=vec2(dot(vWP,wt),vWP.y)*.33; if(abs(vWN.y)>.5) wU=vWP.xz*.33; vec3 pl=texture2D(tPl,wU).rgb; diffuseColor.rgb*=mix(vec3(1.),pl*1.45,wl); float stk=vns(vec2(wU.x*9.,wU.y*.7))*vns(vec2(wU.x*2.,wU.y*2.)+7.); diffuseColor.rgb*=mix(vec3(1.),vec3(.62,.58,.50),smoothstep(.22,.62,stk)*wl*.75); diffuseColor.rgb*=.86+.22*gm; isShop=vTile.x>7.5&&vTile.x<15.5&&fA>.2&&fA<.32; if(isShop) diffuseColor.rgb=vec3(.02); diffuseColor.rgb*=.66+.34*smoothstep(.1,1.6,vWP.y);`,
    rough: `float gl=1.-smoothstep(.27,.34,fA); gl*=step(.2,fA); roughnessFactor=mix(.88,.12,gl*step(vTile.x,5.5)); metalnessFactor=0.;`,
    normal: `{ float e=1./256.; float w=smoothstep(55.,6.,length(vViewPosition)); if(w>.01){ vec3 pn=texture2D(tPn,wU).xyz*2.-1.; pn.xy*=.55*w*step(.8,fA); normal=bumpN(normal,pn,-vViewPosition,wU); float h0=fT(tB,fU,vec2(0.)).r,hx=fT(tB,fU+vec2(e*1.5,0.),vec2(0.)).r,hy=fT(tB,fU+vec2(0.,e*1.5),vec2(0.)).r; normal=bumpN(normal,normalize(vec3((h0-hx)*2.2*w,(h0-hy)*2.2*w,1.)),-vViewPosition,vU); } }`,
    emis: `if(isShop) totalEmissiveRadiance+=inside(vec2((fract(vU.x)-.06)/.88,fract(vU.y)/.83),normalize(vWP-cameraPosition))*(uAmb*.34+vec3(1.,.86,.66)*uNight*1.1); else { float lit=step(.45,h21(floor(vU)+floor(vWP.xz*.2))); float sh=step(7.5,vTile.x)*step(vTile.x,15.5); totalEmissiveRadiance+=ft.rgb*step(.2,fA)*(1.-smoothstep(.27,.34,fA))*(sh>.5?vec3(1.,.82,.58)*(.10+uNight*1.5):vec3(1.,.78,.5)*lit*uNight*1.1*step(vTile.x,5.5)); }`,
  });
  const o = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { o(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTile; varying vec4 vTile;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile=aTile;'); };
  return m;
}
export function signMaterial() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = ALL.length * 64; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  ALL.forEach((n, i) => { const [bg, fg] = SIGNC[i % 6], y = i * 64; g.fillStyle = bg; g.fillRect(0, y, 1024, 64); g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(7, y + 6, 1010, 52); g.fillStyle = fg; g.font = `bold 42px ${['Georgia', 'Arial', 'Trebuchet MS'][i % 3]}`; g.fillText(n, 512, y + 34, 960); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 6;
  return patch(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), { key: 'fsign', emis: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.9;' });
}
// growing vertex buffers for one square of the city
export class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.t = []; this.ix = []; }
  // corners run anticlockwise seen from outside, starting bottom left
  quad(a, b, c, d, n, uw, uh, tile, col, tim = [1, 1, 1], u0 = 0, v0 = 0) {
    const i = this.p.length / 3; this.p.push(...a, ...b, ...c, ...d); for (let k = 0; k < 4; k++) { this.n.push(...n); this.c.push(...col); this.t.push(tile, ...tim); }
    this.u.push(u0, v0, u0 + uw, v0, u0 + uw, v0 + uh, u0, v0 + uh); this.ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  box(cx, y0, cz, hx, hz, y1, f, tile, col) {
    // f is the direction the box faces; hx runs along it sideways, hz towards it
    const [fx, fz] = f, sx = fz, sz = -fx, P = (a, y, b) => [cx + sx * a + fx * b, y, cz + sz * a + fz * b], H = (y1 - y0) / 3;
    this.quad(P(-hx, y0, hz), P(hx, y0, hz), P(hx, y1, hz), P(-hx, y1, hz), [fx, 0, fz], hx / 1.5, H, tile, col); this.quad(P(hx, y0, -hz), P(-hx, y0, -hz), P(-hx, y1, -hz), P(hx, y1, -hz), [-fx, 0, -fz], hx / 1.5, H, tile, col);
    this.quad(P(hx, y0, hz), P(hx, y0, -hz), P(hx, y1, -hz), P(hx, y1, hz), [sx, 0, sz], hz / 1.5, H, tile, col); this.quad(P(-hx, y0, -hz), P(-hx, y0, hz), P(-hx, y1, hz), P(-hx, y1, -hz), [-sx, 0, -sz], hz / 1.5, H, tile, col);
    this.quad(P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), P(-hx, y1, -hz), [0, 1, 0], hx / 1.5, hz / 1.5, tile, col);
  }
  flat(poly, y, tile, col, scale = 4, up = 1) {
    const v = poly.map((q) => new THREE.Vector2(q[0], q[1])), F = THREE.ShapeUtils.triangulateShape(v, []), i = this.p.length / 3; for (const q of poly) { this.p.push(q[0], y, q[1]); this.n.push(0, up, 0); this.c.push(...col); this.t.push(tile, 1, 1, 1); this.u.push(q[0] / scale, q[1] / scale); }
    for (const [a, b, c] of F) { const A = poly[a], B = poly[b], C = poly[c], cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0; cw === up > 0 ? this.ix.push(i + a, i + c, i + b) : this.ix.push(i + a, i + b, i + c); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', this.p, 3); F('normal', this.n, 3); F('uv', this.u, 2); F('color', this.c, 3); F('aTile', this.t, 4); g.setIndex(this.ix); g.computeBoundingSphere(); return g;
  }
}
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const FH = 3.7, G0 = 3.9, FIVE = 2.3;
// Builds one footprint. `front(x,z)` says how far a point is from the nearest carriageway edge.
export function building(b, M, S, front, solid) {
  const R = rng(b.i), old = b.s === 0, P = b.p, n = P.length, top = CURB + G0 + (b.l - 1) * FH, base = lin((old ? LIME : MODERN)[Math.floor(R() * (old ? LIME.length : MODERN.length))]), upper = old ? [T.shutter, T.arch, T.louvre, T.shutter][Math.floor(R() * 4)] : b.s === 1 ? [T.strip, T.office, T.flat][Math.floor(R() * 3)] : T.flat;
  M.flat(P, top, b.s === 2 || (old && R() < 0.55) ? T.tile : T.roof, [1, 1, 1], b.s === 0 ? 3 : 5);
  for (let i = 0; i < n; i++) {
    const A = P[i], B = P[(i + 1) % n], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz); if (L < 0.3) continue; const ux = dx / L, uz = dz / L;
    // footprints run clockwise on the map (x right, z down), so outwards is to the right of travel seen from above
    const nx = uz, nz = -ux, mx = (A[0] + B[0]) / 2 + nx, mz = (A[1] + B[1]) / 2 + nz, face = L > 3.2 && front(mx, mz) < 9.5, bays = Math.max(1, Math.round(L / 5.6)), w = L / bays, N = [nx, 0, nz];
    const at = (s, y, inn = 0) => [A[0] + ux * s - nx * inn, y, A[1] + uz * s - nz * inn];
    // walls are drawn right to left so they face outwards
    const wall = (s0, s1, y0, y1, inn, tile, col, tim, rx, ry) => M.quad(at(s1, y0, inn), at(s0, y0, inn), at(s0, y1, inn), at(s1, y1, inn), N, rx, ry, tile, col, tim);
    if (!face || b.w) { const r = Math.max(1, Math.round(L / 4.5)); wall(0, L, CURB - 0.2, top, 0, b.s === 1 && L > 6 ? upper : L > 9 && R() < 0.3 ? T.vent : T.plain, base, undefined, r, Math.max(1, b.l)); if (old || b.s === 1) wall(0, L, top, top + 0.7, 0, T.plain, base, undefined, r, 0.3); continue; }
    const deep = old && b.p.length < 40 && L > 4, inn = deep ? FIVE : 0;
    for (let k = 0; k < bays; k++) {
      const s0 = k * w, s1 = s0 + w, q = rng(b.i + i * 131 + k * 17), col = old ? lin(LIME[Math.floor(q() * LIME.length)]) : base, tim = lin(TIMBER[Math.floor(q() * TIMBER.length)]), up = old && q() < 0.35 ? [T.shutter, T.arch, T.louvre][Math.floor(q() * 3)] : upper, y1 = CURB + G0;
      wall(s0, s1, CURB - 0.2, y1, inn, b.sign?.[i + ',' + k] !== undefined ? T.shop + 3 : T.shop + Math.floor(q() * 8), col, tim, 1, 1);
      if (b.l > 1) wall(s0, s1, y1, top, 0, up, col, tim, Math.max(1, Math.round(w / 5.6)), b.l - 1);
      if (deep) { const a = at(s0, y1), c = at(s1, y1), d = at(s1, y1, inn), e = at(s0, y1, inn); M.quad(a, c, d, e, [0, -1, 0], 1, 1, T.soffit, col); wall(s0, s1, y1 - 0.75, y1, 0, T.plain, col, undefined, 1, 0.2); const p = at(s0, 0, 0.24); M.box(p[0], CURB, p[2], 0.24, 0.24, y1 - 0.7, [nx, nz], T.plain, col); M.box(p[0], CURB, p[2], 0.32, 0.32, CURB + 0.45, [nx, nz], T.conc, [1, 1, 1]); solid?.(p[0], p[2], 0.25); }
      // pilaster, cornice and a parapet that changes from shop to shop
      if (old) { const p = at(s0, 0, -0.06); M.box(p[0], y1, p[2], 0.2, 0.12, top + 0.5, [nx, nz], T.plain, col); const m = at(s0 + w / 2, 0, -0.1), h = 0.7 + Math.floor(q() * 3) * 0.45; M.box(m[0], top - 0.18, m[2], w / 2, 0.2, top + 0.06, [nx, nz], T.plain, col); const r = at(s0 + w / 2, 0, 0.12); M.box(r[0], top, r[2], w / 2, 0.12, top + h, [nx, nz], T.plain, col); if (q() < 0.5) M.box(r[0], top + h, r[2], w * 0.28, 0.12, top + h + 0.8, [nx, nz], T.gable, col); }
      else if (b.l > 1) { const m = at(s0 + w / 2, 0, -0.12); M.box(m[0], top - 0.1, m[2], w / 2, 0.14, top + 0.75, [nx, nz], T.plain, col); if (upper !== T.office) for (let f = 1; f < b.l; f++) { const y = CURB + G0 + (f - 1) * FH, l = at(s0 + w / 2, 0, -0.35); if (f < 9) M.box(l[0], y - 0.12, l[2], w / 2, 0.36, y + 0.02, [nx, nz], T.conc, [1, 1, 1]); } }
      // signboard over the shop, sometimes a striped awning or an air-conditioner
      const own = b.sign?.[i + ',' + k]; if (own !== undefined || (q() < 0.86 && w > 3)) { const id = own ?? Math.floor(q() * RND), o = -0.16, y = y1 - 0.72, hw = w * 0.44, c0 = s0 + w / 2, a = at(c0 + hw, y, o), d = at(c0 - hw, y, o), e = at(c0 - hw, y + 0.78, o), f = at(c0 + hw, y + 0.78, o), v0 = 1 - (id + 1) / ALL.length, j = S.p.length / 3; S.p.push(...a, ...d, ...e, ...f); for (let z = 0; z < 4; z++) S.n.push(...N); S.u.push(0, v0, 1, v0, 1, v0 + 1 / ALL.length, 0, v0 + 1 / ALL.length); S.ix.push(j, j + 1, j + 2, j, j + 2, j + 3); }
      if (!deep && q() < 0.6) { const c1 = lin([0xa33328, 0x2c6a52, 0x2f5684, 0xc9962e][Math.floor(q() * 4)]), a = at(s1 - 0.2, y1 - 1.35, -1.7), d = at(s0 + 0.2, y1 - 1.35, -1.7), e = at(s0 + 0.2, y1 - 0.8, 0), f = at(s1 - 0.2, y1 - 0.8, 0); M.quad(a, d, e, f, [nx * 0.3, 0.95, nz * 0.3], 1, 1, T.plain, c1); M.quad(d, a, f, e, [0, -1, 0], 1, 1, T.plain, c1.map((v) => v * 0.6)); }
      if (b.l > 1 && q() < 0.4) { const p = at(s0 + w * (0.2 + q() * 0.6), 0, -0.3); M.box(p[0], y1 + 0.25, p[2], 0.4, 0.17, y1 + 0.85, [nx, nz], T.conc, [1.5, 1.5, 1.5]); }
    }
  }
  return { top, old };
}
