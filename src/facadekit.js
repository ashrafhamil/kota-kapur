// The material and the building blocks that shopfronts are made of. src/facades.js decides what goes where.
import * as THREE from 'three';
import { patch, tex, aniso } from './materials.js';
import { CURB } from './city.js';
import { SIGNS, TALL, ROWS } from './signs.js';
// layers of the surface sheet (tools/facade/sheet.mjs), then the ones worked out in the shader. room + n and glass + n look into shop n.
export const L = { plaster: 0, mossy: 1, roof: 2, clay: 3, zinc: 4, rust: 5, roller: 6, wood: 7, conc: 8, tiles: 9, floor: 10, leaf: 11, vent: 12, ac: 13, grille: 14, garland: 15, door: 16, flat: 18, sign: 20, relief: 21, win: 22, naco: 23, curtain: 24, lit: 25, room: 30, glass: 40 };
// metres covered by one repeat of each layer
const SC = [2.6, 3.2, 2.2, 1.7, 1.7, 1.5, 1.6, 1.3, 3, 1.2, 1, 1, 0.9, 1, 1.1, 1, 1, 1], NL = 18, PX = 512;
const sheets = { d: { value: null }, n: { value: null } };
async function sheet(name, srgb) {
  const im = await new THREE.ImageLoader().loadAsync('assets/tex/' + name), c = document.createElement('canvas'), n = PX * PX * 4, d = new Uint8Array(n * NL);
  c.width = c.height = PX;
  const g = c.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < NL; i++) {
    g.drawImage(im, 0, i * PX, PX, PX, 0, 0, PX, PX);
    const q = g.getImageData(0, 0, PX, PX).data;
    // bottom row first, as WebGL wants it
    for (let y = 0; y < PX; y++) d.set(q.subarray(y * PX * 4, (y + 1) * PX * 4), i * n + (PX - 1 - y) * PX * 4);
  }
  const t = new THREE.DataArrayTexture(d, PX, PX, NL);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso.v;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
export async function loadFacades() {
  [sheets.d.value, sheets.n.value] = await Promise.all([sheet('fac_diff.webp', true), sheet('fac_nor.webp')]);
}
export function facadeMaterial() {
  const rooms = tex('shoprooms.webp', true), signs = tex('signs.webp', true);
  for (const t of [rooms, signs]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  signs.anisotropy = Math.max(8, aniso.v);
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 0.9 }), {
    key: 'shophouse', uv: true, uniforms: { aF: sheets.d, aN: sheets.n, tRooms: { value: rooms }, tSign: { value: signs } },
    pars: `uniform highp sampler2DArray aF,aN; uniform sampler2D tRooms,tSign; varying vec4 vC,vX; vec3 gE=vec3(0.),gT=vec3(0.,0.,1.); vec2 gU; float gR=.9,gM=0.;
      // where the view ray meets the walls of the room behind the opening, looked up in a sheet of painted rooms
      vec3 inside(vec2 uv,vec3 V,float ix,vec3 size,bool flip){ vec3 n=normalize(vWN),t=normalize(cross(vec3(0.,1.,0.),n)); vec3 d=vec3(dot(V,t),V.y,max(.02,-dot(V,n)))/size,p=vec3(uv,0.),k=(step(vec3(0.),d)-p)/(d+sign(d)*1e-5),h=p+d*min(k.x,min(k.y,k.z)); vec2 q=.5+(h.xy-.5)/(1.+h.z); if(k.x<min(k.y,k.z)) q=vec2(d.x>0.?.25+.5*h.z:.75-.5*h.z,.25+.5*h.y); q=clamp(q,.006,.994); if(flip) q.x=1.-q.x;
        return textureLod(tRooms,(vec2(mod(ix,4.),3.-floor(ix*.25))+q)*.25,clamp(log2(length(vWP-cameraPosition)*.12),0.,4.)).rgb; }`,
    map: `{ int ly=int(vX.x*255.+.5); float id=floor(vX.w*255.+.5),night=vX.z*uNight; vec3 n0=normalize(vWN),tint=vC.rgb*vC.rgb,col=tint,V=normalize(vWP-cameraPosition),wt=normalize(cross(vec3(0.,1.,0.),n0)+vec3(1e-4,0.,0.));
      vec2 W=abs(n0.y)>.6?vWP.xz:vec2(dot(vWP,wt),vWP.y); gU=(ly<2||ly==8)?W/(ly==1?3.2:ly==8?3.:2.6):vU; vec2 gx=dFdx(gU),gy=dFdy(gU); vec3 st=texture(aF,vec3(W.x*.31,W.y*.17,17.)).rgb;
      if(ly<18){ vec3 c=textureGrad(aF,vec3(gU,float(ly)),gx,gy).rgb,m=distance(vWP,cameraPosition)<72.?textureGrad(aN,vec3(gU,float(ly)),gx,gy).rgb:vec3(.5,.5,.8); col*=c; gR=mix(.45,1.,m.b); gT=vec3(m.xy*2.-1.,0.); if(ly==4) gM=.35;
        // mould and rain marks: heaviest where the building says so
        float g=vC.a,dr=st.r*.75+(st.g-.5)*.55+st.b*.55; col*=mix(vec3(1.),vec3(.40,.385,.335),smoothstep(.95-g,1.65-g,dr)*.85); col*=.84+.16*st.b; }
      else if(ly==18){ col*=.92+.12*st.b; gR=.5; }
      else if(ly==20){ vec3 c=textureGrad(tSign,vU,gx,gy).rgb; col*=c*(.86+.2*st.b); gR=.42; gE+=c*night*.95; }
      else if(ly==21){ col*=mix(1.,.42,textureGrad(tSign,vU,gx,gy).r); }
      else if(ly==25){ gE+=tint*(uAmb*.35+uNight*3.2*vX.z); }
      else if(ly>=30){ bool gl=ly>=40; float k=float(ly-(gl?40:30)); vec3 c=inside(vU,V,k,vec3(4.6,2.95,5.4),mod(id,2.)>.5); gE+=c*(uAmb*.30+vec3(1.,.93,.82)*night*1.25); col=vec3(gl?.10:.012); gM=1.; gR=gl?.05:.9; }
      else { // windows: panes, frames, and a room behind the lit ones
        vec2 f=fract(vU),c=floor(vU); float a=h21(c+id*.37+.7),b=h21(c*1.7+id+4.3); bool cur=ly==24; float e=min(min(f.x,1.-f.x)*(cur?1.:.8),min(f.y,1.-f.y)*1.3),fr=ly==22?min(e,abs(f.y-.68)*1.3):e; float w=fwidth(vU.x)*.5;
        float frame=1.-smoothstep((cur?.018:.04)-w,(cur?.018:.04)+w,fr); vec3 gc=cur?tint*(.75+.35*b):vec3(.13,.15,.16);
        if(ly==23){ float s=fract(f.y*9.); gc*=.55+.9*s; gT=vec3(0.,(s-.35)*.45,0.); gR=.12; } else { gT=vec3((a-.5)*.05,(b-.5)*.05,0.); gR=.04; }
        bool band=cur&&f.y<.26; if(band) gc*=.45;
        float cu=step(a,.42)*step(b*.8,abs(f.x-.5)*2.); // curtains drawn part of the way
        gM=1.; col=gc; vec3 back=mix(vec3(.02,.022,.025),mix(vec3(.55,.52,.45),vec3(.35,.42,.44),b)*(.75+.25*sin(f.x*70.)),cur?0.:cu); gE+=back*uAmb*.16;
        float lit=step(1.-(cur?.30:.42),fract(a*7.3+b*3.1)); if(!band&&uNight>.01&&lit>.5){ vec3 r=inside(f,V,10.+floor(b*5.99),vec3(cur?3.:2.2,2.4,3.3),a>.5); gE+=mix(r,vec3(.62,.5,.34),cu*.8)*uNight*(.35+.5*b)*mix(vec3(1.,.82,.6),vec3(.84,.93,1.),step(.7,b)); }
        col=mix(col,cur?vec3(.35,.37,.38):tint,frame); gM=mix(gM,cur?.6:0.,frame); gR=mix(gR,.5,frame); gE*=1.-frame; }
      gE+=col*(1.-gM)*vec3(1.,.80,.55)*(ly<20?night*.9:0.); diffuseColor.rgb=col*(1.-.18*uWet*step(.6,n0.y)); }`,
    rough: 'roughnessFactor=gR; metalnessFactor=gM;',
    normal: `{ float w=smoothstep(70.,12.,length(vViewPosition)); if(gT.z<.5&&w>.01){ vec3 tn=vec3(gT.xy*w,1.); tn.z=sqrt(max(.05,1.-dot(tn.xy,tn.xy))); normal=bumpN(normal,tn,-vViewPosition,gU); } }`,
    emis: 'totalEmissiveRadiance+=gE;',
  });
  const o = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    o(s);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC,aX; varying vec4 vC,vX;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC=aC; vX=aX;');
    // shade painted into the corners dims sky light fully and lamps a little
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=vX.y; reflectedLight.indirectSpecular*=vX.y; reflectedLight.directDiffuse*=.55+.45*vX.y;');
  };
  return m;
}
// tiles other builders ask for by their old names
export const T = { shutter: 0, arch: 1, louvre: 2, strip: 3, office: 4, flat: 5, plain: 6, vent: 7, shop: 8, roof: 16, tile: 17, conc: 18, soffit: 19, gable: 20 };
const OLD = { 0: L.leaf, 1: L.leaf, 2: L.naco, 3: L.win, 4: L.curtain, 5: L.win, 6: L.plaster, 7: L.vent, 16: L.conc, 17: L.roof, 18: L.conc, 19: L.wood, 20: L.plaster };
const UP = [0, 1, 0], DN = [0, -1, 0];
const B = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
// growing vertex buffers: 32 bytes a corner
export class Mesher {
  constructor() {
    this.n = 0;
    this.ix = [];
    this.f = new Float32Array(5 * 2048);
    this.b = new Uint8Array(12 * 2048);
  }
  // corners run anticlockwise seen from outside, starting bottom left; uv holds a pair for each.
  // ao (shade in corners) and gr (dirt) may be one value for each corner; gl is the glow of a lit shop at night
  face(P, n, uv, ly, c, ao = 1, gr = 0.2, gl = 0, id = 0) {
    const i = this.n, m = P.length, sa = typeof ao === 'number', sg = typeof gr === 'number', r = B(Math.sqrt(c[0])), g = B(Math.sqrt(c[1])), l = B(Math.sqrt(c[2])), w = B(gl);
    if ((i + m) * 5 > this.f.length) {
      const f = new Float32Array(this.f.length * 2), b = new Uint8Array(this.b.length * 2);
      f.set(this.f);
      b.set(this.b);
      this.f = f;
      this.b = b;
    }
    const { f, b, ix } = this;
    for (let j = 0, a = i * 5, k = i * 12; j < m; j++, a += 5, k += 12) {
      const p = P[j];
      f[a] = p[0]; f[a + 1] = p[1]; f[a + 2] = p[2]; f[a + 3] = uv[j * 2]; f[a + 4] = uv[j * 2 + 1];
      b[k] = n[0] * 127; b[k + 1] = n[1] * 127; b[k + 2] = n[2] * 127;
      b[k + 4] = r; b[k + 5] = g; b[k + 6] = l; b[k + 7] = B(sg ? gr : gr[j]);
      b[k + 8] = ly; b[k + 9] = B(sa ? ao : ao[j]); b[k + 10] = w; b[k + 11] = id;
    }
    this.n += m;
    ix.push(i, i + 1, i + 2);
    if (m > 3) ix.push(i, i + 2, i + 3);
  }
  quad(a, b, c, d, n, uw, uh, tile, col, tim, u0 = 0, v0 = 0) {
    const ly = OLD[tile] ?? L.plaster, s = 3 / (SC[ly] || 3), l = Math.hypot(...n) || 1;
    this.face([a, b, c, d], n.map((q) => q / l), [u0 * s, v0 * s, (u0 + uw) * s, v0 * s, (u0 + uw) * s, (v0 + uh) * s, u0 * s, (v0 + uh) * s], ly, col, 1, 0.35);
  }
  box(cx, y0, cz, hx, hz, y1, f, tile, col) {
    // f is the direction the box faces; hx runs along it sideways, hz towards it
    const [fx, fz] = f, sx = fz, sz = -fx, P = (a, y, b) => [cx + sx * a + fx * b, y, cz + sz * a + fz * b], H = (y1 - y0) / 3;
    this.quad(P(-hx, y0, hz), P(hx, y0, hz), P(hx, y1, hz), P(-hx, y1, hz), [fx, 0, fz], hx / 1.5, H, tile, col);
    this.quad(P(hx, y0, -hz), P(-hx, y0, -hz), P(-hx, y1, -hz), P(hx, y1, -hz), [-fx, 0, -fz], hx / 1.5, H, tile, col);
    this.quad(P(hx, y0, hz), P(hx, y0, -hz), P(hx, y1, -hz), P(hx, y1, hz), [sx, 0, sz], hz / 1.5, H, tile, col);
    this.quad(P(-hx, y0, -hz), P(-hx, y0, hz), P(-hx, y1, hz), P(-hx, y1, -hz), [-sx, 0, -sz], hz / 1.5, H, tile, col);
    this.quad(P(-hx, y1, hz), P(hx, y1, hz), P(hx, y1, -hz), P(-hx, y1, -hz), [0, 1, 0], hx / 1.5, hz / 1.5, tile, col);
  }
  flat(poly, y, ly, col, gr = 0.4) {
    const F = THREE.ShapeUtils.triangulateShape(poly.map((q) => new THREE.Vector2(q[0], q[1])), []), i = this.n;
    this.face(poly.map((q) => [q[0], y, q[1]]), UP, poly.flatMap((q) => [q[0] / SC[ly], q[1] / SC[ly]]), ly, col, 1, gr);
    this.ix.length -= poly.length > 3 ? 6 : 3;
    for (const [a, b, c] of F) {
      const A = poly[a], C = poly[b], D = poly[c], cw = (C[0] - A[0]) * (D[1] - A[1]) - (C[1] - A[1]) * (D[0] - A[0]) > 0;
      cw ? this.ix.push(i + a, i + c, i + b) : this.ix.push(i + a, i + b, i + c);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n, f = new THREE.InterleavedBuffer(this.f.slice(0, n * 5), 5), raw = this.b.slice(0, n * 12), b = new THREE.InterleavedBuffer(raw, 12), s = new THREE.InterleavedBuffer(new Int8Array(raw.buffer), 12);
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0));
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(f, 2, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(s, 3, 0, true));
    g.setAttribute('aC', new THREE.InterleavedBufferAttribute(b, 4, 4, true));
    g.setAttribute('aX', new THREE.InterleavedBufferAttribute(b, 4, 8, true));
    g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(this.ix, 1) : new THREE.Uint16BufferAttribute(this.ix, 1));
    g.computeBoundingSphere();
    return g;
  }
}
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
// uv of a cell on the sign sheet
const cell = (row, x, w) => { const h = 0.5 / (ROWS * 128), e = 0.5 / 2048, v = 1 - row / ROWS; return [x / 2048 + e, v - 1 / ROWS + h, (x + w) / 2048 - e, v - h]; };
export const signCell = (i) => cell(i >> 1, (i % 2) * 1024, 1024), tallCell = (i) => cell(SIGNS.length / 2 + (i >> 2), (i % 4) * 512, 512), dateCell = (i) => cell(SIGNS.length / 2 + TALL.length / 4, i * 128, 128), billCell = (i) => dateCell(8 + i);
// One side of a building. t runs left to right as seen from the street, y up, o outwards from the wall line.
export class Face {
  constructor(m, A, B_, top, dirt, id) {
    const dx = B_[0] - A[0], dz = B_[1] - A[1], w = (this.w = Math.hypot(dx, dz)), ux = dx / w, uz = dz / w;
    // footprints run clockwise on the map (x right, z down), so outwards is to the right of travel seen from above
    Object.assign(this, { m, A, ux, uz, top, dirt, id, N: [uz, 0, -ux], Q: [-uz, 0, ux], R: [-ux, 0, -uz], K: [ux, 0, uz] });
  }
  p(t, y, o) {
    const s = this.w - t, n = this.N;
    return [this.A[0] + this.ux * s + n[0] * o, y, this.A[1] + this.uz * s + n[2] * o];
  }
  // how dirty the plaster is: rain marks from the top, splashes from the pavement
  g(y) {
    return cl(Math.max(0.66 - (this.top - y) * 0.24, 0.5 - (y - CURB) * 0.45, this.dirt));
  }
  go(P, n, uv, ly, c, x, y0, y1) {
    const a = this.g(y0) + (x.gr || 0), b = this.g(y1) + (x.gr || 0), ao = x.ao ?? 1;
    this.m.face(P, n, uv, ly, c, ao.length === 2 ? [ao[0], ao[0], ao[1], ao[1]] : ao, x.grs || [a, a, b, b], x.gl || 0, x.id ?? this.id);
  }
  uv(ly, u0, v0, u1, v1, x) {
    if (x.uv) { const [a, b, c, d] = x.uv; return [a, b, c, b, c, d, a, d]; }
    const s = SC[ly] || 1;
    return [u0 / s, v0 / s, u1 / s, v0 / s, u1 / s, v1 / s, u0 / s, v1 / s];
  }
  rect(t0, t1, y0, y1, o, ly, c, x = {}) {
    if (this.m && t1 - t0 > 0.004 && y1 - y0 > 0.004) this.go([this.p(t0, y0, o), this.p(t1, y0, o), this.p(t1, y1, o), this.p(t0, y1, o)], this.N, this.uv(ly, t0, y0, t1, y1, x), ly, c, x, y0, y1);
  }
  // the same seen from behind
  back(t0, t1, y0, y1, o, ly, c, x = {}) {
    if (this.m) this.go([this.p(t1, y0, o), this.p(t0, y0, o), this.p(t0, y1, o), this.p(t1, y1, o)], this.Q, this.uv(ly, t0, y0, t1, y1, x), ly, c, x, y0, y1);
  }
  // faces across the wall: r looks right, l looks left
  side(t, y0, y1, o0, o1, right, ly, c, x = {}) {
    if (this.m) this.go(right ? [this.p(t, y0, o1), this.p(t, y0, o0), this.p(t, y1, o0), this.p(t, y1, o1)] : [this.p(t, y0, o0), this.p(t, y0, o1), this.p(t, y1, o1), this.p(t, y1, o0)], right ? this.R : this.K, this.uv(ly, o0, y0, o1, y1, x), ly, c, x, y0, y1);
  }
  up(t0, t1, o0, o1, y, ly, c, x = {}) {
    if (this.m) this.go([this.p(t0, y, o1), this.p(t1, y, o1), this.p(t1, y, o0), this.p(t0, y, o0)], UP, this.uv(ly, t0, o0, t1, o1, x), ly, c, x, y, y);
  }
  down(t0, t1, o0, o1, y, ly, c, x = {}) {
    if (this.m) this.go([this.p(t0, y, o0), this.p(t1, y, o0), this.p(t1, y, o1), this.p(t0, y, o1)], DN, this.uv(ly, t0, o0, t1, o1, x), ly, c, x, y, y);
  }
  // a: which of front, left, right, up, down, back to draw
  box(t0, t1, y0, y1, o0, o1, ly, c, x = {}, a = 'flrud') {
    if (!this.m) return;
    if (a.includes('f')) this.rect(t0, t1, y0, y1, o1, ly, c, x);
    if (a.includes('l')) this.side(t0, y0, y1, o0, o1, false, ly, c, x);
    if (a.includes('r')) this.side(t1, y0, y1, o0, o1, true, ly, c, x);
    if (a.includes('u')) this.up(t0, t1, o0, o1, y1, ly, c, x);
    if (a.includes('d')) this.down(t0, t1, o0, o1, y0, ly, c, { ...x, ao: 0.55 });
    if (a.includes('b')) this.back(t0, t1, y0, y1, o0, ly, c, x);
  }
  // a thin sheet between two points on plan, seen from both sides: open shutters, blinds, blade signs
  sheet(t0, o0, t1, o1, y0, y1, ly, c, x = {}, uv) {
    if (!this.m) return;
    const l = Math.hypot(t1 - t0, o1 - o0) || 1, a = (t1 - t0) / l, b = (o1 - o0) / l, N = this.N, R = this.R, n = [0, 1, 2].map((i) => N[i] * a - R[i] * b), P = [this.p(t0, y0, o0), this.p(t1, y0, o1), this.p(t1, y1, o1), this.p(t0, y1, o0)], U = uv || this.uv(ly, 0, y0, l, y1, x);
    this.go(P, n, U, ly, c, x, y0, y1);
    this.go([P[1], P[0], P[3], P[2]], n.map((q) => -q), uv ? U : [U[2], U[3], U[0], U[1], U[6], U[7], U[4], U[5]], ly, c, x, y0, y1);
  }
  // a slope from (o0, y0) out to (o1, y1), top and underside
  slope(t0, t1, o0, y0, o1, y1, ly, c, x = {}) {
    if (!this.m) return;
    const l = Math.hypot(o1 - o0, y0 - y1), u = (y0 - y1) / l, v = (o1 - o0) / l, n = [this.N[0] * u, v, this.N[2] * u], P = [this.p(t0, y1, o1), this.p(t1, y1, o1), this.p(t1, y0, o0), this.p(t0, y0, o0)], U = this.uv(ly, t0, 0, t1, l, x);
    this.go(P, n, U, ly, c, x, y1, y0);
    this.go([P[3], P[2], P[1], P[0]], n.map((q) => -q), [U[6], U[7], U[4], U[5], U[2], U[3], U[0], U[1]], ly, c, { ...x, ao: 0.5 }, y0, y1);
  }
  // upright pole or pipe
  pole(t, o, r, y0, y1, ly, c, x = {}, n = 6) {
    if (!this.m) return;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283, m = (a + b) / 2, N = [0, 1, 2].map((k) => this.N[k] * Math.sin(m) + this.R[k] * Math.cos(m)), P = (q, y) => this.p(t + Math.cos(q) * r, y, o + Math.sin(q) * r);
      this.go([P(b, y0), P(a, y0), P(a, y1), P(b, y1)], N, this.uv(ly, 0, y0, r, y1, x), ly, c, x, y0, y1);
    }
    this.m.face([this.p(t - r, y1, o + r), this.p(t + r, y1, o + r), this.p(t + r, y1, o - r), this.p(t - r, y1, o - r)], UP, [0, 0, 1, 0, 1, 1, 0, 1], ly, c, 1, 0.3);
  }
  arc(h, n) {
    const c = (h.t0 + h.t1) / 2, w = (h.t1 - h.t0) / 2, s = h.y1 - h.rise;
    return Array.from({ length: n + 1 }, (_, i) => [c - Math.cos((i / n) * Math.PI) * w, s + Math.sin((i / n) * Math.PI) * h.rise]);
  }
  // a wall with holes. h: { t0, t1, y0, y1, rise, d }: rise > 0 makes an arched head, d is how deep the hole goes
  wall(t0, t1, y0, y1, o, holes, ly, c, x = {}) {
    if (!this.m) return;
    let t = t0;
    for (const h of holes) {
      this.rect(t, h.t0, y0, y1, o, ly, c, x);
      this.rect(h.t0, h.t1, y0, h.y0, o, ly, c, x);
      const d = o - h.d, s = h.y1 - (h.rise || 0), rc = h.c || c, r = { gr: 0.05 };
      this.side(h.t0, h.y0, s, d, o, true, ly, rc, { ...r, ao: 0.75 });
      this.side(h.t1, h.y0, s, d, o, false, ly, rc, { ...r, ao: 0.75 });
      if (h.y0 > CURB + 0.01 && h.y0 < 11) this.up(h.t0, h.t1, d, o, h.y0, ly, rc, { gr: 0.25 });
      if (h.rise) {
        const P = this.arc(h, h.n || 4);
        for (let i = 1; i < P.length; i++) {
          const [a, b] = P[i - 1], [e, f] = P[i], q = [this.p(a, b, o), this.p(e, f, o), this.p(e, y1, o), this.p(a, y1, o)], m = [(a + e) / 2 - (h.t0 + h.t1) / 2, (b + f) / 2 - s], l = Math.hypot(...m) || 1, n = [0, 1, 2].map((k) => (k === 1 ? -m[1] / l : (-this.R[k] * m[0]) / l)), S = SC[ly] || 1;
          this.go(q, this.N, [a / S, b / S, e / S, f / S, e / S, y1 / S, a / S, y1 / S], ly, c, x, b, y1);
          this.go([this.p(a, b, d), this.p(e, f, d), this.p(e, f, o), this.p(a, b, o)], n, [0, 0, 1, 0, 1, 1, 0, 1], ly, rc, { ao: 0.6 }, b, f);
          if (h.back) this.go([this.p(e, f, d), this.p(a, b, d), this.p(a, y1, d), this.p(e, y1, d)], this.Q, [e / S, f / S, a / S, b / S, a / S, y1 / S, e / S, y1 / S], ly, c, { ao: 0.55, gl: h.gl }, b, y1);
        }
      } else {
        this.down(h.t0, h.t1, d, o, h.y1, ly, rc, { ...r });
        this.rect(h.t0, h.t1, h.y1, y1, o, ly, c, x);
      }
      t = h.t1;
    }
    this.rect(t, t1, y0, y1, o, ly, c, x);
  }
  // a raised band that follows an arch
  band(h, o, d, w, ly, c, n = 4) {
    if (!this.m) return;
    const P = this.arc(h, n), s = h.y1 - h.rise, c0 = (h.t0 + h.t1) / 2, W = (h.t1 - h.t0) / 2, O = P.map(([t, y]) => [c0 + ((t - c0) * (W + w)) / W, s + ((y - s) * (h.rise + w)) / h.rise]);
    for (let i = 1; i < P.length; i++) {
      this.go([this.p(...P[i - 1], o + d), this.p(...P[i], o + d), this.p(...O[i], o + d), this.p(...O[i - 1], o + d)], this.N, [0, 0, 1, 0, 1, 1, 0, 1], ly, c, {}, P[i][1], O[i][1]);
      const m = [(O[i - 1][0] + O[i][0]) / 2 - c0, (O[i - 1][1] + O[i][1]) / 2 - s], l = Math.hypot(...m) || 1, N = [0, 1, 2].map((k) => (k === 1 ? m[1] / l : (this.R[k] * m[0]) / l));
      this.go([this.p(...O[i - 1], o + d), this.p(...O[i], o + d), this.p(...O[i], o), this.p(...O[i - 1], o)], N, [0, 0, 1, 0, 1, 1, 0, 1], ly, c, { gr: 0.25 }, O[i][1], O[i][1]);
    }
  }
  // a wall with a shaped top: outline is a list of [t, y], left to right
  gable(outline, y0, o0, o1, ly, c, x = {}) {
    if (!this.m) return;
    const S = SC[ly] || 1;
    for (let i = 1; i < outline.length; i++) {
      const [a, b] = outline[i - 1], [e, f] = outline[i];
      if (e - a > 0.004) {
        this.go([this.p(a, y0, o1), this.p(e, y0, o1), this.p(e, f, o1), this.p(a, b, o1)], this.N, [a / S, y0 / S, e / S, y0 / S, e / S, f / S, a / S, b / S], ly, c, x, y0, f);
        this.go([this.p(e, y0, o0), this.p(a, y0, o0), this.p(a, b, o0), this.p(e, f, o0)], this.Q, [e / S, y0 / S, a / S, y0 / S, a / S, b / S, e / S, f / S], ly, c, { ...x, gr: 0.2 }, y0, f);
      }
      const l = Math.hypot(e - a, f - b) || 1, n = [0, 1, 2].map((k) => (k === 1 ? (e - a) / l : (-this.R[k] * (f - b)) / l));
      this.go([this.p(a, b, o1), this.p(e, f, o1), this.p(e, f, o0), this.p(a, b, o0)], n, [0, 0, 1, 0, 1, 1, 0, 1], ly, c, { gr: 0.3 }, b, f);
    }
  }
}
// The same calls for buildings far away: openings painted on flat walls, ledges as strips, small things left out.
export class FarFace extends Face {
  rect(t0, t1, y0, y1, o, ly, c, x) {
    super.rect(t0, t1, y0, y1, o < -2 ? o + 0.4 : o < 0 ? 0.09 : o, ly, c, x);
  }
  wall(t0, t1, y0, y1, o, holes, ly, c, x) {
    Face.prototype.rect.call(this, t0, t1, y0, y1, o, ly, c, x);
  }
  box(t0, t1, y0, y1, o0, o1, ly, c, x) {
    if ((t1 - t0) * (y1 - y0) > 0.4) this.rect(t0, t1, y0, y1, Math.max(o1, 0.1), ly, c, x);
  }
  sheet(t0, o0, t1, o1, y0, y1, ly, c, x, uv) {
    if (ly === L.sign) super.sheet(t0, o0, t1, o1, y0, y1, ly, c, x, uv);
  }
  gable(O, y0, o0, o1, ly, c, x) {
    if (O.length > 3) super.gable(O.length > 9 ? O.filter((_, i) => i < 3 || i % 2 || i > O.length - 4) : O, y0, o0, o1, ly, c, x);
  }
  side() {}
  up() {}
  down() {}
  back() {}
  band() {}
  pole() {}
}
