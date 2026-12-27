// The story: linked chapters built from small steps (scenes, places to reach, cars to take, people to beat).
import * as THREE from 'three';
import { Human } from './people.js';
import { Vehicle } from './vehicles.js';
import { city, CURB } from './city.js';
import { shop } from './spots.js';
const V3 = THREE.Vector3,
  near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r,
  $ = (s) => document.querySelector(s);
const WHO = {
  melati: ['Kak Melati', 'Female_Adult_05'],
  lan: ['Abang Lan', 'Male_Adult_05'],
  mimi: ['Mimi', 'Business_Female_01'],
  rimau: ['Bos Rimau', 'Business_Male_02'],
};
export const COUNT = 6;
// every place is found on the map when the game starts, so the story follows the streets
const CHAPTERS = (G) => {
  const spot = (x, z) => {
      const k = city.kerb(x, z);
      return { x: k.px, z: k.pz, k };
    },
    door = (id, d = 5) => {
      const s = shop(id);
      return spot(s.kerb.x + Math.cos(s.yaw) * d, s.kerb.z - Math.sin(s.yaw) * d);
    },
    kerb = (q) => ({ x: q.k.x, z: q.k.z }),
    HOME = door('safe', 9),
    WEAR = door('wear'),
    YARD = door('custom', 7),
    STN = spot(-505, -20),
    PASAR = spot(330, 120),
    PADANG = { x: -300, z: -30 },
    LOT = spot(-150, 180),
    CAR = spot(120, -200),
    DEN = { x: G.lockup.x, z: G.lockup.z };
  return [
    {
      name: 'Balik Ipoh',
      at: HOME,
      who: 'melati',
      pay: 1000,
      steps: [
        {
          scene: [
            ['melati', 'Balik jugak kau akhirnya. Lima tahun kat KL, lupa kampung?'],
            ['you', 'Aku dengar ada orang kacau kedai kau.'],
            ['melati', 'Bos Rimau. Dia bagi pinjam semua tauke kat sini, lepas tu dia ambik kedai sekali.'],
            ['melati', 'Pergi jumpa Abang Lan kat bengkel. Dia tahu nak mula dari mana.'],
          ],
        },
        { drive: kerb(YARD), text: 'Bawa kereta ke bengkel Abang Lan' },
        {
          scene: [
            ['lan', 'Oh, adik Melati. Bawa kereta pandai tak?'],
            ['you', 'Boleh la.'],
            ['lan', 'Bagus. Sebab lepas ni kau kena bawa laju.'],
          ],
          who: 'lan',
          at: YARD,
        },
      ],
    },
    {
      name: 'Kereta Siapa',
      at: YARD,
      who: 'lan',
      pay: 2500,
      steps: [
        {
          scene: [
            ['lan', 'Rimau tarik kereta aku bulan lepas. Sekarang dia parking tepi jalan, buat macam harta sendiri.'],
            ['you', 'Kau nak balik.'],
            ['lan', 'Ada alarm. Polis mesti datang. Hilangkan diorang dulu, baru balik sini.'],
          ],
        },
        { take: 'concept', x: LOT.k.x, z: LOT.k.z, yaw: LOT.k.yaw, paint: 0xe07a08, text: 'Rembat balik kereta Lan', stars: 2 },
        { lose: 1, text: 'Hilangkan polis' },
        { drive: kerb(YARD), text: 'Hantar kereta ke bengkel' },
        {
          scene: [
            ['lan', 'Ha, bunyi tu la yang aku rindu.'],
            ['you', 'Rimau mesti tahu ni kerja kau.'],
            ['lan', 'Biar dia tahu. Sekarang pergi jumpa Melati. Ada orang dalam nak bercakap.'],
          ],
          who: 'lan',
          at: YARD,
        },
      ],
    },
    {
      name: 'Orang Dalam',
      at: WEAR,
      who: 'melati',
      pay: 4000,
      steps: [
        {
          scene: [
            ['melati', 'Mimi, akauntan Rimau. Dia pegang buku hutang yang betul, dan dia nak keluar.'],
            ['melati', 'Dia tunggu kat stesen keretapi. Ambik dia sebelum orang Rimau sampai.'],
          ],
        },
        { meet: 'mimi', x: STN.x, z: STN.z, text: 'Ambik Mimi kat stesen keretapi' },
        { scene: [['mimi', 'Kau kawan Melati? Jalan, cepat. Ada orang ikut aku dari pejabat.']], who: 'mimi', at: STN },
        { stars: 3, lose: 1, text: 'Hilangkan polis yang cari Mimi', car: 1 },
        { drive: kerb(HOME), text: 'Bawa Mimi ke rumah sewa' },
        {
          scene: [
            ['mimi', 'Semua ada dalam ni. Setiap pinjaman, setiap ugutan.'],
            ['you', 'Cukup ke?'],
            ['mimi', 'Belum. Geran kedai yang asal ada dengan orang dia. Diorang selalu lepak kat padang.'],
          ],
          who: 'mimi',
          at: HOME,
        },
      ],
    },
    {
      name: 'Tengah Padang',
      at: HOME,
      who: 'mimi',
      pay: 6000,
      steps: [
        {
          scene: [
            ['mimi', 'Lima orang, tengah padang. Nampak kau je diorang tembak.'],
            ['you', 'Jadi aku kena nampak diorang dulu.'],
            ['mimi', 'Cangkung belakang peti. Kalau ada duit, beli senjata elok sikit.'],
          ],
        },
        {
          fight: [
            [-9, -9],
            [9, -8],
            [-11, 6],
            [10, 9],
            [0, 12],
          ],
          ...PADANG,
          cover: [
            [-14, -16, 0.3],
            [-4, -18, 1.4],
            [8, -17, -0.2],
            [-17, -2, 1.5],
            [-1, -3, 0.5],
            [15, 0, 1.2],
            [-12, 15, 0.2],
            [6, 17, -0.4],
          ],
          text: 'Selesaikan orang Rimau kat padang',
        },
        { go: { x: PADANG.x - 5, z: PADANG.z + 6 }, r: 3, text: 'Ambik geran kedai' },
        {
          scene: [
            ['rimau', 'Jadi kau la yang curi barang aku.'],
            ['you', 'Pulangkan. Bukan curi.'],
            ['rimau', 'Simpanlah kertas tu. Aku ada kereta lagi laju dari kau.'],
          ],
          who: 'rimau',
          at: { x: PADANG.x - 5, z: PADANG.z + 14 },
        },
      ],
    },
    {
      name: 'Kejar Rimau',
      at: YARD,
      who: 'lan',
      pay: 9000,
      steps: [
        {
          scene: [
            ['lan', 'Rimau tengah pusing bandar, kutip duit terakhir sebelum lari ke utara.'],
            ['you', 'Aku tak bagi dia habis pusing.'],
            ['lan', 'Pakai kereta aku. Langgar, tembak, aku tak kisah. Janji kereta tu berhenti.'],
          ],
        },
        { take: 'hypercar', x: CAR.k.x, z: CAR.k.z, yaw: CAR.k.yaw, paint: 0x0b3f8f, text: 'Ambik kereta laju Abang Lan' },
        { chase: 1, text: 'Hentikan kereta Rimau' },
        {
          scene: [
            ['rimau', 'Okey! Okey! Buku ada kat kau, geran pun ada. Nak apa lagi?'],
            ['you', 'Semua kedai tu. Pulangkan pada tauke dia.'],
            ['melati', 'Dah habis, Rimau. Esok satu bandar baca buku tu.'],
          ],
          who: 'rimau',
          also: 'melati',
          here: 1,
        },
      ],
    },
    {
      name: 'Hutang Terakhir',
      at: { x: PASAR.x, z: PASAR.z },
      who: 'mimi',
      pay: 12000,
      steps: [
        {
          scene: [
            ['mimi', 'Rimau dah masuk lokap, tapi baki orang dia nak buku tu hilang malam ni.'],
            ['you', 'Jadi kita hantar sekarang.'],
            ['mimi', 'Lan tinggalkan kereta yang diorang tak kenal. Bawa buku ni ke balai.'],
          ],
        },
        { take: 'coupe', x: PASAR.k.x, z: PASAR.k.z, yaw: PASAR.k.yaw, paint: 0x5d6b72, text: 'Naik kereta yang Lan tinggalkan' },
        { stars: 4, lose: 1, text: 'Hilangkan semua yang mengejar', car: 1 },
        { drive: kerb(spot(DEN.x, DEN.z)), text: 'Hantar buku ke balai' },
        {
          scene: [
            ['mimi', 'Dah selamat. Semua geran balik pada tuan dia.'],
            ['melati', 'Papan tanda kedai pun aku dah cat baru.'],
            ['you', 'Lepas ni kau nak buat apa, Mimi?'],
            ['mimi', 'Kira duit orang baik pulak. Jom, aku belanja tauge ayam.'],
          ],
          who: 'mimi',
          also: 'melati',
          at: DEN,
        },
      ],
    },
  ];
};

export class Story {
  constructor(G) {
    this.G = G;
    this.m = G.missions.mk('#ffe14d');
    this.list = CHAPTERS(G);
    this.m.scale.set(1.1, 1.2, 1.1);
    this.cast = {};
    this.foes = [];
    this.crates = [];
    this.place();
  }
  get n() {
    return this.G.shop.d.story;
  }
  get ch() {
    return this.list[this.n];
  }
  place() {
    const c = this.ch;
    this.m.visible = !!c;
    if (c) this.m.position.set(c.at.x, CURB + 0.6, c.at.z);
  }
  blip() {
    return this.ch ? [{ x: this.ch.at.x, z: this.ch.at.z, c: '#ffe14d', sq: 1 }] : [];
  }
  person(id, x, z, yaw = 0) {
    const G = this.G;
    let h = this.cast[id];
    if (!h) {
      h = this.cast[id] = new Human(G, WHO[id][1]);
      h.g_ = 0;
      h.w = Math.random() * 9;
    }
    h.pos.set(x, G.life.ground(x, z), z);
    h.yaw = yaw;
    h.group.visible = true;
    h.place();
    return h;
  }
  clear() {
    for (const k in this.cast) this.cast[k].remove();
    this.cast = {};
    for (const h of this.foes) h.gone = true;
    this.foes = [];
    for (const c of this.crates) {
      this.G.scene.remove(c.m);
      if (c.col) this.G.phys.removeCollider(c.col, false);
    }
    this.crates = [];
    if (this.car && !this.car.dead) {
      this.car.keep = false;
      this.car.touched = true;
    }
    if (this.prey && !this.prey.dead) {
      this.prey.keep = false;
      this.prey.touched = true;
      this.prey.driver = this.prey.driver === 'npc' ? null : this.prey.driver;
      this.prey.ai = null;
    }
    this.car = this.prey = null;
    this.scene = null;
    $('#cine').className = '';
  }
  start() {
    const G = this.G,
      c = this.ch;
    if (!c) return;
    G.missions.cur = { id: 'story', time: 1e9, s: c, pay: c.pay };
    this.i = -1;
    G.hud.big_(c.name, 'Bab ' + (this.n + 1) + ' / ' + this.list.length, 'mis');
    this.next();
  }
  over(win) {
    this.clear();
    if (win) {
      this.G.shop.d.story++;
      this.G.shop.save();
    }
    this.place();
  }
  next() {
    const G = this.G,
      c = this.ch,
      s = (this.s = c.steps[++this.i]),
      M = G.missions;
    this.t = 0;
    G.hud.obj('');
    M.target(null);
    if (!s) return M.end(true);
    if (s.scene) return this.play(s, c);
    for (const k in this.cast)
      if (!s.meet) {
        this.cast[k].remove();
        delete this.cast[k];
      }
    if (s.take) {
      G.traffic.clear(s.x, s.z);
      const v = (this.car = new Vehicle(G, s.take, s.x, 0.2, s.z, s.yaw, { paint: s.paint }));
      v.keep = v.touched = true;
      G.traffic.list.push(v);
      M.target({ x: s.x, z: s.z }, 3.5);
    }
    if (s.drive) M.target(s.drive, s.r || 5.5);
    if (s.go) M.target(s.go, s.r || 3);
    if (s.stars) G.crime(s.stars - Math.min(G.wanted, s.stars));
    if (s.meet) {
      this.person(s.meet, s.x - 1.5, s.z, -Math.PI / 2);
      M.target({ x: s.x - 6, z: s.z }, 6);
    }
    if (s.fight) {
      this.foes = s.fight.map(([x, z], i) => {
        const h = G.combat.officer(
          s.x + x,
          s.z + z,
          G.life.ground(s.x + x, s.z + z),
          ['Business_Male_02', 'Male_Adult_05', 'Male_Adult_01'][i % 3],
        );
        h.foe = 1;
        h.hp = 60;
        h.yaw = Math.atan2(x, z);
        return h;
      });
      M.target({ x: s.x, z: s.z }, 14);
    }
    // cargo to hide behind, low enough to shoot over when crouched
    if (s.cover) {
      const g = new THREE.BoxGeometry(1.5, 0.95, 1.1),
        m = new THREE.MeshStandardMaterial({ color: 0x7d6a45, roughness: 0.85 });
      this.crates = s.cover.map(([a, b, yaw]) => {
        const o = new THREE.Mesh(g, m),
          x = s.x + a,
          z = s.z + b,
          y = G.life.ground(x, z) + 0.475;
        o.position.set(x, y, z);
        o.rotation.y = yaw;
        o.castShadow = o.receiveShadow = true;
        G.scene.add(o);
        return { m: o, x, z, col: G.places.solid(x, y, z, 0.75, 0.475, 0.55, yaw) };
      });
    }
    if (s.chase) {
      const k = city.kerbFrom(G.player.pos, 90, 170),
        arc = k.side < 0 && k.e.bw ? k.e.bw : k.e.fw,
        at = Math.min(arc.len - arc.t1 - 6, Math.max(arc.t0 + 2, arc === k.e.fw ? k.s : arc.len - k.s));
      G.traffic.clear(k.x, k.z);
      const v = (this.prey = G.traffic.spawn('concept', arc, 0, at, { cruise: 0, panic: true }) || G.traffic.randomSpawn(60, 190, 'concept', { cruise: 0, panic: true }));
      if (!v) return M.end(false, 'Dia dah hilang');
      v.keep = true;
      v.paint.setHex(0x0c0d0f);
      v.name = 'Kereta Rimau';
      this.off = false;
    }
  }
  // ----- scenes -----
  play(s, c) {
    const G = this.G,
      p = G.player;
    if (p.car) {
      const v = p.car;
      v.phys.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      v.phys.speed = 0;
      v.vel.set(0, 0, 0);
      G.exit();
    }
    if (p.down) {
      p.rise();
      p.col.setEnabled(true);
    }
    G.wanted = 0;
    for (const h of G.people.peds) if (h.cop && !h.foe) h.gone = true;
    for (const v of G.traffic.list)
      if (v.siren) {
        v.siren = false;
        v.touched = true;
        v.ai = null;
        v.driver = null;
      }
    const at = s.here ? { x: this.prey ? this.prey.pos.x : p.pos.x, z: this.prey ? this.prey.pos.z : p.pos.z } : s.at || c.at;
    let ox = at.x,
      oz = at.z;
    if (s.here) {
      const k = city.kerb(ox, oz);
      ox = k.px;
      oz = k.pz;
    }
    for (const k in this.cast)
      if (k !== s.who) {
        this.cast[k].remove();
        delete this.cast[k];
      }
    p.aiming = false;
    p.crouch = false;
    p.teleport(ox - 1, G.life.ground(ox - 1, oz) + 0.05, oz + 0.1, Math.PI / 2);
    p.cur = p.prev = null;
    p.mv.set(0, 0, 0);
    p.want = Math.PI / 2;
    const a = this.person(s.who || c.who, ox + 0.75, oz, -Math.PI / 2);
    if (s.also) this.person(s.also, ox + 0.5, oz - 1.6, -Math.PI / 2 + 0.6);
    this.scene = { s, k: -1, main: a, x: ox, z: oz, y: a.pos.y };
    $('#cine').className = 'on';
    for (const q of G.shop.places) q.m.visible = false;
    this.line();
  }
  line() {
    const c = this.scene,
      l = c.s.scene[++c.k];
    if (!l) {
      this.scene = null;
      $('#cine').className = '';
      const p = this.G.player;
      this.G.camYaw = p.yaw;
      this.G.camPitch = 0.12;
      this.G.cl = undefined;
      return this.next();
    }
    c.who = l[0];
    c.t = 1.9 + l[1].length * 0.05;
    c.age = 0;
    $('#cine b').textContent = l[0] === 'you' ? 'Kau' : WHO[l[0]][0];
    $('#cine span').textContent = l[1];
  }
  // camera for scenes: over the listener's shoulder, slowly drifting; the first line opens wide
  shot(cam, dt) {
    const c = this.scene;
    if (!c) return false;
    c.age += dt;
    const you = c.who === 'you',
      A = this.G.player.pos,
      B = (this.cast[c.who] || c.main).pos,
      f = you ? B : A,
      t = you ? A : B,
      dx = t.x - f.x,
      dz = t.z - f.z,
      L = Math.hypot(dx, dz) || 1,
      ux = dx / L,
      uz = dz / L,
      s = you ? -1 : 1,
      w = c.k === 0 && c.s === this.ch.steps[0];
    const d = w ? 2.6 - c.age * 0.12 : 0.35,
      o = w ? 2.3 : 0.62 + c.age * 0.012;
    cam.position.set(f.x - ux * d + uz * o * s, c.y + (w ? 1.75 : 1.62), f.z - uz * d - ux * o * s);
    const T = w ? [(A.x + B.x) / 2, c.y + 1.35, (A.z + B.z) / 2] : [t.x, c.y + 1.52, t.z];
    cam.lookAt(...T);
    cam.fov = w ? 46 : 34;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return true;
  }
  frame(dt) {
    const G = this.G,
      p = G.player,
      M = G.missions,
      T = performance.now() * 0.001;
    for (const k in this.cast) {
      const h = this.cast[k];
      h.w += dt;
      const talk = this.scene && this.scene.who === k;
      h.locomotion(0, dt);
      if (!this.scene) h.yaw = Math.atan2(p.pos.x - h.pos.x, p.pos.z - h.pos.z);
      h.place();
      h.g_ += ((talk ? 0.85 : 0) - h.g_) * Math.min(1, dt * 5);
      if (h.g_ > 0.03) {
        h.group.updateMatrixWorld(true);
        const a = Math.sin(h.w * 2.9) * 0.2,
          b = Math.sin(h.w * 2.1 + 1) * 0.18;
        G.life.arm(h, 'R', [-0.25, -0.8, 0.35 + a], [0.12 + b, 0.3 + a, 0.9], h.g_);
        G.life.arm(h, 'L', [0.25, -0.9, 0.22 - a], [-0.1, 0.05 - a, 0.9], h.g_ * 0.7);
      }
    }
    const c = this.ch;
    if (!M.cur) {
      this.m.visible = !!c && !G.over;
      this.m.scale.x = this.m.scale.z = 1.25 + 0.12 * Math.sin(T * 3);
      if (c && near(p.pos, c.at, p.car ? 5.5 : 2.2) && !M.cool && !G.places.in && !p.down) {
        if (G.wanted > 0) return 'Hilangkan polis dulu';
        if (G.I.hit('KeyE')) this.start();
        return `<k>E</k> Cerita: ${c.name}`;
      }
      return '';
    }
    this.m.visible = false;
    return '';
  }
  // called by Missions while a chapter is running
  run(dt) {
    const G = this.G,
      p = G.player,
      v = p.car,
      s = this.s,
      M = G.missions;
    if (!s) return;
    this.t += dt;
    if (this.scene) {
      this.scene.t -= dt;
      if (this.scene.t <= 0 || (this.scene.age > 0.35 && (G.I.hit('KeyE') || G.I.hit('Space') || G.I.click(0)))) this.line();
      return;
    }
    let txt = s.text;
    const wreck = this.car && this.car.health <= 0 && !s.fight && !s.go;
    if (wreck) return M.end(false, 'Kereta dah hancur');
    if (s.take) {
      if (v === this.car) {
        if (s.stars) G.crime(s.stars);
        return this.next();
      }
      M.cur.t = this.car.pos;
    } else if (s.drive) {
      const need = this.car ? v === this.car : true;
      if (this.car && !need) {
        txt = 'Naik balik ' + this.car.name;
        if (M.cur.t !== this.car.pos) M.target(this.car.pos, 3);
      } else {
        if (M.cur.t !== s.drive) M.target(s.drive, s.r || 5.5);
        if (G.wanted > 0) txt = 'Hilangkan polis dulu';
        else if (need && near(p.pos, s.drive, (s.r || 5.5) + 1.5) && (!v || Math.abs(v.speed) < 6)) return this.next();
      }
    } else if (s.lose) {
      if (s.car && !v && this.t < 12) txt = 'Cari kereta, lepas tu lari dari polis';
      if (G.wanted <= 0 && this.t > 2) return this.next();
    } else if (s.go) {
      if (!v && near(p.pos, s.go, s.r || 3)) return this.next();
    } else if (s.meet) {
      if (near(p.pos, s, 9) && (!v || Math.abs(v.speed) < 3)) return this.next();
    } else if (s.fight) {
      const n = this.foes.filter((h) => h.hp > 0 && !h.dead).length;
      if (!n) return this.next();
      txt += ` (tinggal ${n})`;
      if (M.cur.t && near(p.pos, s, 32)) M.target(null);
    } else if (s.chase) {
      const q = this.prey,
        d = q.pos.distanceTo(p.pos);
      M.cur.t = q.pos;
      M.mark.visible = true;
      M.mark.position.set(q.pos.x, 2.2, q.pos.z);
      M.mark.scale.set(2.6, 4.5, 2.6);
      if (q.ai) {
        if (!this.off && (d < 60 || this.t > 90)) this.off = true;
        q.ai.cruise = this.off ? Math.max(9, Math.min(19, 26 - d * 0.1)) : 0;
        q.ai.panic = true;
      }
      q.touched = true;
      txt += ` · kereta dia ${Math.max(0, Math.round((q.health - 25) / 0.75))}%`;
      if (q.health <= 25 || !q.driver || q.driver === 'player') {
        q.driver = q.driver === 'player' ? 'player' : null;
        q.ai = null;
        q.health = Math.max(q.health, 12);
        this.off = false;
        if (d < 45 && (!v || Math.abs(v.speed) < 12)) return this.next();
        txt = 'Berhenti sebelah kereta dia';
      } else if (this.off && d > 420) return M.end(false, 'Rimau dah lepas');
    }
    G.hud.obj(txt);
  }
}
