// Reasons to look around: old tin tokens, businesses to buy, and things that happen in the street.
import * as THREE from 'three';
import { city, CURB } from './city.js';
import { shop } from './spots.js';
import { near } from './gang.js';
import { Vehicle } from './vehicles.js';
const money = (n) => 'RM' + Math.round(n).toLocaleString('en-US'),
  int = (v, lo, hi) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : lo);
export const TOKENS = [
  [-516, -20], [-470, 60], [-330, 20], [-380, -230], [-200, -210], [-300, -150], [-115, -290], [-20, -350], [15, -520], [-20, -90],
  [100, 60], [80, 290], [-60, 400], [-250, 400], [-160, 110], [330, -170], [560, -250], [620, 90], [840, 200], [700, 500],
];
// what you can own: income is per minute of play, and the money waits at the door
export const OWN = [
  { id: 'runcit', name: 'Bahagian Kedai Runcit', price: 6000, inc: 60 },
  { id: 'farmasi', name: 'Bahagian Farmasi', price: 11000, inc: 110 },
  { id: 'bar', name: 'Kopitiam Seri Pelangi', price: 20000, inc: 200, plus: 'Makan percuma' },
  { id: 'custom', name: 'Bengkel Abang Lan', price: 28000, inc: 220, plus: 'Nitro lagi panjang' },
  { id: 'jam', name: 'Kedai Jam Waktu', price: 45000, inc: 420 },
];
const FULL = 15, // minutes of income a till can hold
  WALLET = { nitro: [4000, 9000], slots: 12000 };
export function cleanTown(t) {
  t = t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  const own = {};
  for (const o of OWN) if (t.own && t.own[o.id] !== undefined) own[o.id] = int(t.own[o.id], 0, o.inc * FULL);
  return {
    tokens: [...new Set((Array.isArray(t.tokens) ? t.tokens : []).map(Number).filter((i) => Number.isInteger(i) && i >= 0 && i < TOKENS.length))],
    own,
    nitro: int(t.nitro, 0, 2),
    slots: t.slots ? 1 : 0,
  };
}
export class Town {
  constructor(G) {
    this.G = G;
    // old tin money had a square hole; one instanced coin does for all of them
    const s = new THREE.Shape().absarc(0, 0, 0.3, 0, 7),
      h = new THREE.Path();
    h.moveTo(-0.08, -0.08);
    h.lineTo(-0.08, 0.08);
    h.lineTo(0.08, 0.08);
    h.lineTo(0.08, -0.08);
    s.holes.push(h);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2, curveSegments: 28 }).translate(0, 0, -0.025);
    this.coin = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: 0.28, metalness: 0.9, emissive: 0x8a7a3a, emissiveIntensity: 0.55 }), TOKENS.length);
    this.coin.frustumCulled = false;
    this.coin.castShadow = true;
    G.scene.add(this.coin);
    this.at = TOKENS.map(([x, z]) => {
      const s = city.surface(x, z);
      if (s === 0 || s === 4 || s === 2) return { x, z };
      const k = city.pavement(x, z);
      return { x: k.x, z: k.z };
    });
    this.ev = null;
    this.wait = 35;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
  }
  get d() {
    return this.G.shop.d.town;
  }
  // bottles: one from Lan after the second chapter, two more to buy, and owning the workshop makes them last
  get nitro() {
    const d = this.d;
    return (this.G.story.n >= 2 || d.nitro ? 1 : 0) + d.nitro + (d.own.custom !== undefined ? 1 : 0);
  }
  blips() {
    const L = OWN.filter((o) => this.d.own[o.id] > o.inc * 2).map((o) => ({ ...shop(o.id).kerb, c: '#63d08a', sq: 1 })),
      p = this.G.player.pos;
    this.at.forEach((q, i) => !this.d.tokens.includes(i) && near(q, p, 95) && L.push({ ...q, c: '#d8dde2' }));
    if (this.ev) L.push({ x: this.ev.x, z: this.ev.z, c: this.ev.c });
    return L;
  }

  // ----- pages in the rented room -----
  rows(S, page) {
    const G = this.G,
      d = this.d,
      back = ['Balik', 0, () => (S.page = null)];
    if (page === 'own')
      return OWN.map((o) => {
        const has = d.own[o.id] !== undefined;
        return [
          `${o.name} · ${money(o.inc)} seminit${o.plus ? ' · ' + o.plus : ''}${has ? ' (kau punya)' : ''}`,
          has ? 0 : o.price,
          !has &&
            (() => {
              d.own[o.id] = 0;
              S.save();
              G.hud.msg('Tahniah, tauke baru', 2.5);
            }),
        ];
      })
        .concat([
          [d.slots ? 'Garaj besar (dah ada)' : 'Garaj besar · 2 petak lagi', d.slots ? 0 : WALLET.slots, !d.slots && (() => ((d.slots = 1), S.save()))],
          [d.nitro > 1 ? 'Botol nitro (dah maksimum)' : `Botol nitro tahap ${d.nitro + 1}`, d.nitro > 1 ? 0 : WALLET.nitro[d.nitro], d.nitro < 2 && (() => (d.nitro++, S.save()))],
        ])
        .concat([back]);
    if (page === 'again') {
      const n = G.story.n,
        from = this.act * 5,
        L = [];
      for (let i = from; i < Math.min(n, from + 5); i++) {
        const c = G.story.list[i];
        L.push([`${i + 1}. ${c.name} · ${['belum ada', 'Gangsa', 'Perak', 'Emas'][G.story.tale.medals[i] || 0]}`, 0, () => (S.close(), G.places.leave(), G.story.start(i))]);
      }
      if (n > 5) L.push([`Babak seterusnya (${this.act + 1} / ${Math.ceil(n / 5)})`, 0, () => (this.act = (this.act + 1) % Math.ceil(n / 5))]);
      return L.concat([back]);
    }
    return [
      ['Harta dan naik taraf', 0, () => (S.page = 'own')],
      ['Ulang bab cerita', 0, G.story.n > 0 && G.wanted <= 0 && (() => ((this.act = 0), (S.page = 'again')))],
    ];
  }

  // ----- things that happen in the street -----
  quit() {
    const e = this.ev;
    if (!e) return;
    this.ev = null;
    this.wait = 50 + Math.random() * 45;
    for (const h of e.who || []) h.gone = true;
    if (e.car && !e.car.dead && e.car !== this.G.player.car) {
      e.car.keep = false;
      e.car.touched = true;
    }
  }
  begin(kind) {
    const G = this.G,
      p = G.player.pos,
      k = city.kerbFrom(p, 70, 170);
    if (!k) return;
    this.quit();
    const at = { x: k.px, z: k.pz },
      e = (this.ev = { kind, ...at, t: 55, c: '#ff8ad1', who: [] }),
      stand = (skin, line) => {
        const h = G.combat.officer(at.x, at.z, CURB, skin);
        Object.assign(h, { foe: 1, ally: 1, hp: 60, yaw: k.yaw });
        h.brain = (h, dt) => {
          h.gun.visible = false;
          h.yaw = Math.atan2(G.player.pos.x - h.pos.x, G.player.pos.z - h.pos.z);
          h.locomotion(0, dt);
          h.place();
          if (G.near(h.pos, 26)) {
            h.group.updateMatrixWorld(true);
            const s = Math.sin(G.world.t * 6) * 0.3;
            G.life.arm(h, 'R', [-0.4, 0.5 + s, 0.4], [-0.1 + s, 1, 0.2]);
            if (Math.random() < dt * 0.4) G.life.say(h, line);
          }
          return false;
        };
        e.who.push(h);
        return h;
      };
    if (kind === 'ragut') {
      stand('Female_Adult_01', 'Tolong! Beg saya!');
      G.hud.msg('Ada orang kena ragut dekat sini', 3);
    } else if (kind === 'rosak') {
      stand('Construction_Male_01', 'Bos! Tolong tumpang, enjin mati!');
      G.traffic.clear(k.x, k.z);
      e.car = this.car('hatch', k);
      e.car.health = 30;
      G.hud.msg('Ada kereta tersadai dekat sini', 3);
    } else {
      stand('Male_Adult_05', 'Berani lumba tak?');
      G.traffic.clear(k.x, k.z);
      e.car = this.car('coupe', k);
      e.car.paint.setHex(0xc21a72);
      G.hud.msg('Ada kaki lumba cari lawan', 3);
    }
  }
  car(type, k) {
    const G = this.G,
      v = new Vehicle(G, type, k.x, 0.05, k.z, k.yaw);
    v.keep = true;
    G.traffic.list.push(v);
    return v;
  }
  // each one is a small mission written like a chapter
  script(e) {
    const G = this.G,
      out = (lo, hi) => city.kerbFrom(e, lo, hi);
    if (e.kind === 'ragut') {
      const P = [[e.x, e.z]];
      for (let i = 0, q = e; i < 7; i++) P.push([(q = city.kerbFrom(q, 45, 95)).px, q.pz]);
      return {
        job: 'ragut', name: 'Peragut!', info: 'Kejar dia, ambil balik beg', pay: 450, once: 1,
        steps: [
          { foot: P, name: 'Peragut', speed: 4.5, dye: 1, text: 'Kejar peragut' },
          { go: { x: e.x, z: e.z }, r: 3, show: [['victim', e.x, e.z]], text: 'Pulangkan beg pada tuan dia' },
        ],
      };
    }
    if (e.kind === 'rosak') {
      const to = out(260, 520);
      return {
        job: 'rosak', name: 'Tumpang Sekejap', info: 'Hantar dia sebelum temu duga bermula', pay: 500, once: 1,
        steps: [
          { meet: 'rider', x: e.x, z: e.z, text: 'Berhenti tepi dia dengan kereta' },
          { drive: { x: to.x, z: to.z }, time: 75, hot: 1, careful: 'Kemeja dia', text: 'Hantar dia ke temu duga', late: 'Temu duga dah habis', talk: [['rider', 'Baju ni pinjam. Tolong bawa macam bawa telur.'], ['you', 'Kerja apa?'], ['rider', 'Pemandu.']] },
        ],
      };
    }
    const L = [];
    for (let i = 0, q = e; i < 5; i++) ((q = city.kerbFrom(q, 130, 300)), L.push([q.x, q.z]));
    return {
      job: 'cabar', name: 'Cabaran Jalanan', info: 'Taruhan RM400. Siapa sampai dulu', pay: 800, once: 1, bet: 400,
      steps: [{ race: L, rivals: 1, with: 'coupe', names: ['Budak Pink'], speed: 23, text: 'Lawan Budak Pink' }],
    };
  }
  accept() {
    const G = this.G,
      e = this.ev,
      s = this.script(e);
    if (s.bet) {
      if (G.money < s.bet) return G.hud.msg('Duit taruhan tak cukup', 2, 'warn');
      G.pay(-s.bet);
    }
    G.story.begin(s);
  }

  frame(dt) {
    const G = this.G,
      d = this.d,
      p = G.player,
      T = G.world.t;
    // coins
    this.at.forEach((q, i) => {
      const on = !d.tokens.includes(i) && Math.abs(q.x - p.pos.x) < 130 && Math.abs(q.z - p.pos.z) < 130;
      this.m.compose(new THREE.Vector3(q.x, on ? 1.15 + Math.sin(T * 2 + i) * 0.1 : -50, q.z), this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), T * 1.8 + i), new THREE.Vector3(1, 1, 1));
      this.coin.setMatrixAt(i, this.m);
      if (!on || G.places.in || !near(q, p.pos, p.car ? 2.6 : 1.3)) return;
      d.tokens.push(i);
      G.shop.save();
      G.audio.cash();
      const n = d.tokens.length,
        r = n === TOKENS.length ? 15000 : n % 5 ? 150 : 1500;
      G.pay(r);
      G.hud.big_(n === TOKENS.length ? 'Raja Timah' : 'Syiling Timah', `${n} / ${TOKENS.length} · +${money(r)}`, 'win');
    });
    this.coin.instanceMatrix.needsUpdate = true;
    // businesses earn while you play; walk past to collect
    for (const o of OWN) {
      if (d.own[o.id] === undefined) continue;
      d.own[o.id] = Math.min(o.inc * FULL, d.own[o.id] + (o.inc / 60) * dt);
      const n = Math.floor(d.own[o.id]);
      if (n >= 50 && !G.missions.cur && near(shop(o.id).kerb, p.pos, 9)) {
        d.own[o.id] = 0;
        G.pay(n);
        G.shop.save();
        G.audio.cash();
        G.hud.msg(`Untung ${shop(o.id).name}: ${money(n)}`, 2.6);
      }
    }
    // the street
    if (G.missions.cur || G.over || G.wanted > 0 || G.places.in || G.story.stuck) return '';
    if (!this.ev) {
      if ((this.wait -= dt) <= 0) this.begin(['ragut', 'rosak', 'cabar'][(this.turn = ((this.turn ?? Math.floor(Math.random() * 3)) + 1) % 3)]);
      return '';
    }
    const e = this.ev;
    if ((e.t -= dt) <= 0 || !near(e, p.pos, 330)) return this.quit(), '';
    if (e.kind === 'ragut') {
      if (near(e, p.pos, 24)) this.accept();
      return '';
    }
    if (!near(e, p.pos, p.car ? 8 : 3)) return '';
    if (e.kind === 'cabar' && !p.car) return 'Cari kereta dulu kalau nak lumba';
    if (G.I.hit('KeyE')) return this.accept(), '';
    return `<k>E</k> ${e.kind === 'rosak' ? 'Tolong hantar dia' : 'Lumba, taruhan RM400'}`;
  }
}
