// Small shop interiors made from boxes and painted canvases: a sundry shop and a gold dealer. Light is painted in, like the baked rooms.
import * as THREE from 'three';
import { rng } from './city.js';
const W = 8,
  D = 9,
  H = 3.2;
const paint = (w, h, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 6;
  return new THREE.MeshBasicMaterial({ map: t, fog: false });
};
const plain = (c) => new THREE.MeshBasicMaterial({ color: c, fog: false });
// soft light: brightest under the tubes, darker into corners
const glow = (g, w, h, x, y, r, c) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, c);
  q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
};
const shade = (g, w, h, top, bottom) => {
  const q = g.createLinearGradient(0, 0, 0, h);
  q.addColorStop(0, `rgba(20,14,8,${top})`);
  q.addColorStop(0.35, 'rgba(20,14,8,0)');
  q.addColorStop(0.75, 'rgba(20,14,8,0)');
  q.addColorStop(1, `rgba(20,14,8,${bottom})`);
  g.fillStyle = q;
  g.fillRect(0, 0, w, h);
};
const COL = ['#c8352b', '#e2a32b', '#2f7a4a', '#2b5ea8', '#e8dfc8', '#8c3b7a', '#d9692a', '#3b3b3b', '#5aa7a0', '#f0d24a'];
// shelves of tins, packets and bottles
const shelf = (seed, rows) =>
  paint(1024, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#4b3a2a';
    g.fillRect(0, 0, w, h);
    const R = h / rows;
    for (let k = 0; k < rows; k++) {
      const y = (k + 1) * R - 12;
      g.fillStyle = '#241a12';
      g.fillRect(0, k * R, w, R - 12);
      for (let x = 4; x < w - 20; ) {
        const kind = r(),
          c = COL[Math.floor(r() * COL.length)],
          bw = kind < 0.4 ? 26 : kind < 0.7 ? 40 : 18,
          bh = (kind < 0.4 ? 0.5 : kind < 0.7 ? 0.68 : 0.8) * (R - 18),
          n = 2 + Math.floor(r() * 4);
        for (let i = 0; i < n && x < w - bw; i++, x += bw + 2) {
          const q = g.createLinearGradient(x, 0, x + bw, 0);
          q.addColorStop(0, 'rgba(0,0,0,.45)');
          q.addColorStop(0.35, 'rgba(255,255,255,.18)');
          q.addColorStop(1, 'rgba(0,0,0,.5)');
          g.fillStyle = c;
          g.fillRect(x, y - bh, bw, bh);
          g.fillStyle = 'rgba(245,238,220,.85)';
          g.fillRect(x + 3, y - bh * 0.72, bw - 6, bh * 0.34);
          g.fillStyle = c;
          g.fillRect(x + 6, y - bh * 0.6, bw - 12, 3);
          g.fillStyle = q;
          g.fillRect(x, y - bh, bw, bh);
        }
        x += 5;
      }
      g.fillStyle = '#8b6b48';
      g.fillRect(0, y, w, 12);
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(0, k * R, w, 16);
    }
    shade(g, w, h, 0.25, 0.5);
  });
function base(floor, wall, dado) {
  const s = new THREE.Group(),
    add = (g, m, x, y, z) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      s.add(o);
      return o;
    },
    box = (w, h, d, m, x, y, z) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z);
  const F = paint(1024, 1152, (g, w, h) => {
      const n = 16,
        q = w / n,
        r = rng(5);
      for (let i = 0; i < n; i++)
        for (let j = 0; j < h / q; j++) {
          g.fillStyle = floor[(i + j) % 2];
          g.fillRect(i * q, j * q, q, q);
          g.fillStyle = `rgba(30,20,10,${r() * 0.14})`;
          g.fillRect(i * q, j * q, q, q);
          g.strokeStyle = 'rgba(40,30,20,.35)';
          g.strokeRect(i * q, j * q, q, q);
        }
      for (const y of [0.3, 0.7]) glow(g, w, h, w / 2, h * y, 420, 'rgba(255,240,205,.22)');
      const v = g.createRadialGradient(w / 2, h / 2, 260, w / 2, h / 2, 780);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, 'rgba(15,10,5,.7)');
      g.fillStyle = v;
      g.fillRect(0, 0, w, h);
    }),
    L = paint(1024, 512, (g, w, h) => {
      g.fillStyle = wall;
      g.fillRect(0, 0, w, h);
      g.fillStyle = dado;
      g.fillRect(0, h * 0.62, w, h * 0.38);
      g.fillStyle = 'rgba(0,0,0,.3)';
      g.fillRect(0, h * 0.62, w, 3);
      const r = rng(9);
      for (let i = 0; i < 60; i++) glow(g, w, h, r() * w, r() * h, 20 + r() * 70, 'rgba(60,40,20,.05)');
      shade(g, w, h, 0.3, 0.45);
    }),
    C = plain(0xb9b2a2);
  add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), F, 0, 0, -D / 2);
  add(new THREE.PlaneGeometry(W, D).rotateX(Math.PI / 2), C, 0, H, -D / 2);
  add(new THREE.PlaneGeometry(W, H), L, 0, H / 2, -D);
  add(new THREE.PlaneGeometry(D, H).rotateY(Math.PI / 2), L, -W / 2, H / 2, -D / 2);
  add(new THREE.PlaneGeometry(D, H).rotateY(-Math.PI / 2), L, W / 2, H / 2, -D / 2);
  add(new THREE.PlaneGeometry(W, H).rotateY(Math.PI), L, 0, H / 2, 0);
  // folding grille pulled aside, daylight behind
  const door = paint(512, 640, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#fff6df');
    q.addColorStop(0.7, '#e7d6b4');
    q.addColorStop(1, '#8b7a5e');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2f4a44';
    g.lineWidth = 7;
    for (const [a, b] of [
      [0, 150],
      [w - 150, w],
    ])
      for (let x = a; x <= b; x += 25) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
    g.lineWidth = 22;
    g.strokeRect(0, 0, w, h);
  });
  add(new THREE.PlaneGeometry(2.4, 2.6).rotateY(Math.PI), door, 0, 1.3, -0.02);
  for (const z of [-2.8, -6.2]) {
    box(1.7, 0.07, 0.16, plain(0xffffff), 0, H - 0.08, z);
    box(1.8, 0.05, 0.3, plain(0x8f8a80), 0, H - 0.02, z);
  }
  return { s, box, add };
}
const sign = (text, bg, fg) =>
  paint(1024, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = '700 74px "Segoe UI", Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4, w - 50);
  });
const wood = (c) =>
  paint(512, 128, (g, w, h) => {
    g.fillStyle = c;
    g.fillRect(0, 0, w, h);
    const r = rng(3);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(20,10,0,${r() * 0.16})`;
      g.fillRect(0, r() * h, w, 1 + r() * 2);
    }
    shade(g, w, h, 0, 0.5);
  });
export const KITS = {
  kedai() {
    const { s, box, add } = base(['#b8a98a', '#8f4a38'], '#dcd3b4', '#6f9a86'),
      A = shelf(11, 5),
      B = shelf(23, 5),
      dark = plain(0x3a2c20),
      top = wood('#8a6a48');
    box(0.42, 2.3, 5.6, [B, A, dark, dark, dark, dark], -W / 2 + 0.22, 1.15, -4);
    box(0.42, 2.3, 5.6, [A, B, dark, dark, dark, dark], W / 2 - 0.22, 1.15, -4);
    box(7.4, 2.3, 0.4, [dark, dark, dark, dark, shelf(31, 5), dark], 0, 1.15, -D + 0.22);
    const mid = shelf(47, 3);
    box(0.8, 1.35, 2.6, [mid, mid, dark, dark, dark, dark], -1.9, 0.68, -3.4);
    box(4.2, 0.95, 0.7, top, 0.4, 0.475, -6.5);
    // sweet jars and the till
    COL.slice(0, 6).forEach((c, i) => {
      add(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 14), plain(c), -1.3 + i * 0.26, 1.07, -6.55);
      add(new THREE.CylinderGeometry(0.08, 0.1, 0.06, 14), plain(0xb3372c), -1.3 + i * 0.26, 1.22, -6.55);
    });
    box(0.42, 0.24, 0.36, plain(0x2b2d30), 1.5, 1.07, -6.5);
    box(4.2, 0.5, 0.05, sign('BARANG RUNCIT  ·  JAJAN  ·  AIR SEJUK', '#a92b22', '#fff3cf'), 0, 2.75, -D + 0.45);
    // rice sacks
    for (const [x, z] of [
      [2.6, -1.5],
      [2.2, -1.9],
      [2.75, -2.2],
    ])
      add(new THREE.SphereGeometry(0.34, 14, 10).scale(1, 0.75, 0.8), plain(0xcfc3a4), x, 0.24, z);
    return {
      scene: s,
      info: {
        w: W,
        d: D,
        h: H,
        solid: [
          [-W / 2 + 0.22, 1.15, -4, 0.22, 1.15, 2.8],
          [W / 2 - 0.22, 1.15, -4, 0.22, 1.15, 2.8],
          [0, 1.15, -D + 0.22, 3.7, 1.15, 0.2],
          [-1.9, 0.68, -3.4, 0.4, 0.68, 1.3],
          [0.4, 0.475, -6.5, 2.1, 0.475, 0.35],
          [2.5, 0.25, -1.85, 0.5, 0.25, 0.6],
        ],
      },
    };
  },
  emas() {
    const { s, box } = base(['#d8cdb8', '#cabda4'], '#8e2f2a', '#6d1f1f'),
      gold = paint(1024, 256, (g, w, h) => {
        g.fillStyle = '#7a1418';
        g.fillRect(0, 0, w, h);
        const r = rng(71);
        // chains, bangles and rings on red velvet
        for (let i = 0; i < 26; i++) {
          const x = 20 + i * 39;
          g.strokeStyle = ['#ffd766', '#f1b83a', '#ffe9a0'][Math.floor(r() * 3)];
          g.lineWidth = 3 + r() * 3;
          g.beginPath();
          if (i % 3 === 0) g.arc(x, 70, 15, 0, 7);
          else g.ellipse(x, 40, 13, 60 + r() * 40, 0, 0, Math.PI);
          g.stroke();
          g.beginPath();
          g.arc(x, 200, 8 + r() * 6, 0, 7);
          g.stroke();
        }
        for (const x of [0.2, 0.5, 0.8]) glow(g, w, h, w * x, 90, 220, 'rgba(255,235,170,.4)');
        g.fillStyle = 'rgba(255,255,255,.10)';
        g.beginPath();
        g.moveTo(120, 0);
        g.lineTo(260, 0);
        g.lineTo(120, h);
        g.lineTo(-20, h);
        g.fill();
        shade(g, w, h, 0, 0.35);
      }),
      frame = plain(0xa88748),
      dark = plain(0x3d1512);
    const show = (w, d, x, z) => {
      box(w, 0.5, d, wood('#5a2a20'), x, 0.25, z);
      box(w, 0.46, d, gold, x, 0.73, z);
      box(w + 0.04, 0.05, d + 0.04, frame, x, 0.985, z);
    };
    show(4.6, 0.7, 0.3, -6.5);
    show(0.7, 4, -W / 2 + 0.45, -3.6);
    show(0.7, 4, W / 2 - 0.45, -3.6);
    box(6.4, 1.3, 0.12, [frame, frame, frame, frame, gold, dark], 0, 1.75, -D + 0.1);
    box(3.6, 0.45, 0.06, sign('EMAS 916', '#5a1210', '#ffd766'), 0, 2.75, -D + 0.1);
    box(0.4, 0.22, 0.34, plain(0x2b2d30), 1.5, 1.12, -6.5);
    return {
      scene: s,
      info: {
        w: W,
        d: D,
        h: H,
        solid: [
          [0.3, 0.5, -6.5, 2.3, 0.5, 0.35],
          [-W / 2 + 0.45, 0.5, -3.6, 0.35, 0.5, 2],
          [W / 2 - 0.45, 0.5, -3.6, 0.35, 0.5, 2],
        ],
      },
    };
  },
};
