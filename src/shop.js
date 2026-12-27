// Places to spend money, the garage, and the saved game. Menus are keyboard driven so the mouse stays locked to the camera.
import { SPECS } from './carphysics.js';
import { Vehicle } from './vehicles.js';
import { CURB } from './city.js';
import { shops } from './spots.js';
import { SKINS } from './people.js';
import { WEAPONS } from './combat.js';
import { cleanTale } from './story.js';
import { cleanTown } from './town.js';
const near = (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r,
  money = (n) => 'RM' + Math.round(n).toLocaleString('en-US'),
  KEY = 'kk_save',
  SLOTS = 6;
const PAINT = [
  ['Merah cili', 0xa80c10],
  ['Hitam pekat', 0x0c0d0f],
  ['Putih mutiara', 0xe9e9e6],
  ['Biru tua', 0x0b3f8f],
  ['Jingga', 0xe07a08],
  ['Hijau pandan', 0x0e6b4b],
  ['Kuning emas', 0xc79a12],
  ['Merah jambu', 0xc21a72],
];
const LOOKS = {
  Male_Adult_09: ['Baju-T hitam', 0],
  Male_Adult_01: ['Santai hujung minggu', 300],
  Male_Adult_05: ['Gaya jalanan', 450],
  Female_Adult_01: ['Santai bandar', 300],
  Female_Adult_05: ['Baju jalan-jalan', 450],
  Female_Adult_10: ['Hari cuti', 400],
  Construction_Male_01: ['Topi keledar tapak', 650],
  Business_Male_02: ['Sut kemas', 1500],
  Business_Female_01: ['Sut pejabat', 1500],
};
const UP = { eng: ['Enjin', [1500, 3500, 8000]], armor: ['Perisai', [1200, 3000, 7000]], tires: ['Tayar', [800, 2000, 4500]] };
const TYPES = Object.keys(SPECS),
  int = (v, lo, hi, d = 0) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : d);

export function applyMods(v) {
  const m = v.mods,
    s = SPECS[v.base];
  v.phys.spec = { ...s, power: s.power * (1 + 0.16 * m.eng), top: s.top * (1 + 0.05 * m.eng), grip: s.grip + 0.16 * m.tires };
}
export class Shop {
  constructor(G) {
    this.G = G;
    this.places = shops.map((s) => ({ ...s }));
    for (const p of this.places) {
      p.m = G.missions.mk(p.c);
      p.m.position.set(p.x, CURB + 0.4, p.z);
      p.m.scale.set(p.room ? 0.7 : 2.6, 0.8, p.room ? 0.7 : 2.6);
    }
    this.load();
    this.page = null;
  }
  // a damaged or edited save must never stop the game from starting
  load() {
    let d = {};
    try {
      d = JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {}
    this.d = this.clean(d);
  }
  clean(d) {
    const guns = {};
    for (const w of WEAPONS) if (w.price && d.guns && d.guns[w.id] !== undefined) guns[w.id] = int(d.guns[w.id], 0, 9999);
    const o = {
      guns,
      tale: cleanTale(d.tale),
      town: cleanTown(d.town),
      looks: [SKINS[0], ...(Array.isArray(d.looks) ? d.looks : []).filter((l) => SKINS.includes(l) && l !== SKINS[0])],
      skin: SKINS.includes(d.skin) ? d.skin : SKINS[0],
      cars: (Array.isArray(d.cars) ? d.cars : [])
        .filter((c) => c && TYPES.includes(c.type))
        .slice(0, SLOTS + 2)
        .map((c) => ({
          type: c.type,
          paint: int(c.paint, 0, 0xffffff),
          eng: int(c.eng, 0, 3),
          armor: int(c.armor, 0, 3),
          tires: int(c.tires, 0, 3),
        })),
    };
    if (!o.looks.includes(o.skin)) o.skin = SKINS[0];
    o.story = o.tale.n;
    return o;
  }
  get slots() {
    return SLOTS + (this.d.town.slots ? 2 : 0);
  }
  save() {
    this.d.story = this.d.tale.n;
    localStorage.setItem(KEY, JSON.stringify(this.d));
    localStorage.setItem('kk_skin', this.d.skin);
  }
  buy(n) {
    const G = this.G;
    if (G.money < n) {
      G.hud.msg('Kurang ' + money(n - G.money) + ' lagi', 2, 'warn');
      G.audio.blip(220);
      return false;
    }
    if (n) {
      G.pay(-n);
      G.audio.cash();
    }
    return true;
  }
  record(v) {
    if (!v.slot) return;
    Object.assign(v.slot, { paint: v.paint.getHex(), ...v.mods });
    this.save();
  }
  blips() {
    return this.places.map((p) => ({ x: p.x, z: p.z, c: p.c, sq: 1 }));
  }

  rows(p) {
    const G = this.G,
      v = G.player.car,
      out = [];
    if (p.id === 'custom') {
      if (!v) return [['Bawa kereta masuk dulu', null]];
      v.mods ||= { eng: 0, armor: 0, tires: 0 };
      if (this.page === 'paint')
        return PAINT.map(([n, c]) => [
          n,
          200,
          () => {
            v.paint.setHex(c);
            this.record(v);
          },
        ]).concat([
          [
            'Balik',
            0,
            () => {
              this.page = null;
            },
          ],
        ]);
      const fix = Math.ceil((100 - v.health) * 6);
      out.push([
        fix > 0 ? 'Baiki' : 'Baiki (elok lagi)',
        fix,
        fix > 0 &&
          (() => {
            v.health = 100;
            v.dirt = 0;
            v.fixed?.();
          }),
      ]);
      out.push([
        'Cat',
        0,
        () => {
          this.page = 'paint';
        },
      ]);
      for (const k in UP) {
        const [n, c] = UP[k],
          l = v.mods[k];
        out.push([
          l < 3 ? `${n} tahap ${l + 1}` : `${n} (dah maksimum)`,
          l < 3 ? c[l] : 0,
          l < 3 &&
            (() => {
              v.mods[k]++;
              applyMods(v);
              this.record(v);
            }),
        ]);
      }
      const val = Math.round(((SPECS[v.base].value * v.health) / 100) * (v.slot ? 0.8 : 0.35));
      out.push([
        `Jual ${v.name}`,
        -val,
        () => {
          G.pay(val);
          G.audio.cash();
          if (v.slot) {
            this.d.cars.splice(this.d.cars.indexOf(v.slot), 1);
            this.save();
          }
          G.exit();
          v.health = 0;
          v.keep = false;
          const L = G.traffic.list;
          if (v.parked) G.traffic.pk.delete(v.parked);
          v.remove();
          L.splice(L.indexOf(v), 1);
          if (v === G.gift) G.gift = null;
        },
      ]);
    }
    if (p.id === 'bar') {
      const hp = G.player.hp,
        free = this.d.town.own.bar !== undefined;
      out.push(
        [
          'Hor fun dan white coffee (sihat penuh)',
          free ? 0 : 25,
          hp < 100 &&
            (() => {
              G.player.hp = 100;
            }),
        ],
        [
          'Teh ais (sihat sikit)',
          free ? 0 : 8,
          hp < 100 &&
            (() => {
              G.player.hp = Math.min(100, hp + 30);
            }),
        ],
        [
          'Belanja semua orang',
          120,
          () => {
            for (const h of G.places.in?.people || []) G.life.say(h, 'cheers');
            G.hud.msg('Satu kedai bersorak', 2);
          },
        ],
      );
    }
    if (p.id === 'runcit')
      out.push(
        ['Air mineral dan roti (sihat sikit)', 6, G.player.hp < 100 && (() => (G.player.hp = Math.min(100, G.player.hp + 25)))],
        ['Biskut kering satu tin (sihat separuh)', 14, G.player.hp < 100 && (() => (G.player.hp = Math.min(100, G.player.hp + 50)))],
      );
    if (p.id === 'farmasi')
      out.push(['Ubat dan balut luka (sihat penuh)', 30, G.player.hp < 100 && (() => (G.player.hp = 100))]);
    if (p.id === 'arms')
      for (const w of WEAPONS)
        if (w.price) {
          const own = this.d.guns[w.id];
          out.push([
            own === undefined ? w.name : `${w.name}: ${w.pack} butir peluru (ada ${own})`,
            own === undefined ? w.price : w.ammoPrice,
            () => {
              this.d.guns[w.id] = (own || 0) + w.pack;
              this.save();
              if (own === undefined) G.combat.pick(WEAPONS.indexOf(w));
            },
          ]);
        }
    if (p.id === 'wear')
      for (const k of SKINS) {
        const [n, c] = LOOKS[k],
          own = this.d.looks.includes(k);
        out.push([
          n + (this.d.skin === k ? ' (tengah pakai)' : own ? ' (dah ada)' : ''),
          own ? 0 : c,
          this.d.skin !== k &&
            (() => {
              if (!own) this.d.looks.push(k);
              this.wear(k);
            }),
        ]);
      }
    if (p.id === 'safe') {
      if (this.page === 'own' || this.page === 'again') return G.town.rows(this, this.page);
      if (this.page === 'cars')
        return this.d.cars
          .map((c) => [
            `${SPECS[c.type].name}${c.eng + c.armor + c.tires ? '  +' + (c.eng + c.armor + c.tires) : ''}`,
            0,
            () => this.fetch(c, p),
          ])
          .concat([
            [
              'Balik',
              0,
              () => {
                this.page = null;
              },
            ],
          ]);
      out.push([
        'Tidur sampai pagi',
        0,
        G.wanted <= 0 &&
          (() => {
            G.player.hp = 100;
            G.sky.hour = 8;
            this.save();
            G.hud.msg('Dah simpan', 2);
          }),
      ]);
      out.push([
        `Garaj (${this.d.cars.length} / ${this.slots})`,
        0,
        this.d.cars.length > 0 &&
          (() => {
            this.page = 'cars';
          }),
      ]);
      const own = this.nearCar(p);
      if (own)
        out.push([
          own.slot ? `${own.name} dah ada dalam garaj` : `Simpan ${own.name}`,
          0,
          !own.slot &&
            this.d.cars.length < this.slots &&
            !['police', 'taxi'].includes(own.type) &&
            (() => {
              own.mods ||= { eng: 0, armor: 0, tires: 0 };
              const s = { type: own.type, paint: 0, eng: 0, armor: 0, tires: 0 };
              this.d.cars.push(s);
              own.slot = s;
              own.keep = true;
              own.touched = true;
              this.record(own);
              G.hud.msg(own.name + ' dah jadi milik kau', 2.5, 'car');
            }),
        ]);
      out.push(...G.town.rows(this));
    }
    return out;
  }
  nearCar(p) {
    p = this.places.find((q) => q.id === p.id);
    const G = this.G;
    if (G.player.car) return G.player.car;
    let b = null,
      m = 14;
    for (const v of G.traffic.list)
      if (!v.driver && v.touched && v.health > 0) {
        const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z);
        if (d < m) {
          m = d;
          b = v;
        }
      }
    return b;
  }
  wear(k) {
    this.d.skin = k;
    this.G.player.setSkin(k);
    this.save();
  }
  // bring a stored car to the kerb; the same car is never on the street twice
  fetch(c, p) {
    p = this.places.find((q) => q.id === p.id);
    const G = this.G,
      L = G.traffic.list;
    if (G.player.car) return G.hud.msg('Keluar kereta dulu', 2, 'warn');
    const { x, z, yaw } = p.kerb;
    for (let i = L.length - 1; i >= 0; i--) {
      const v = L[i];
      if (v.slot === c || (Math.hypot(v.pos.x - x, v.pos.z - z) < 5.2 && !v.driver)) {
        if (v.parked) G.traffic.pk.delete(v.parked);
        v.remove();
        L.splice(i, 1);
        if (v === G.gift) G.gift = null;
      }
    }
    const v = new Vehicle(G, c.type, x, 0.05, z, yaw, { paint: c.paint });
    v.slot = c;
    v.keep = v.touched = true;
    v.mods = { eng: c.eng, armor: c.armor, tires: c.tires };
    applyMods(v);
    L.push(v);
    this.close();
    G.audio.door();
    if (G.places.in) G.hud.msg('Kereta kau ada kat luar', 2.5, 'car');
  }
  close() {
    this.at = this.page = null;
    this.draw();
  }
  draw(rows) {
    const e = document.querySelector('#shop'),
      h = rows ? JSON.stringify([this.at.name, this.page, rows.map((r) => [r[0], r[1], !!r[2]])]) : '';
    if (h === this._h) return;
    this._h = h;
    e.style.display = rows ? 'block' : 'none';
    if (!rows) return;
    e.replaceChildren();
    const T = document.createElement('h2');
    T.textContent = this.at.name;
    e.append(T);
    rows.forEach(([n, c, f], i) => {
      const d = document.createElement('div'),
        k = document.createElement('k'),
        s = document.createElement('span'),
        b = document.createElement('b');
      d.className = f ? '' : 'no';
      if (f !== null && f !== undefined) k.textContent = i + 1;
      s.textContent = n;
      b.textContent = c > 0 ? money(c) : c < 0 ? '+' + money(-c) : '';
      d.append(k, s, b);
      e.append(d);
    });
    const f = document.createElement('small');
    f.textContent = `Tekan nombor untuk pilih, ${this.G.settings.name('KeyE')} untuk tutup`;
    e.append(f);
  }
  // returns the hint to show, and swallows the keys it uses
  frame() {
    const G = this.G,
      p = G.player,
      busy = G.missions.cur || G.over;
    for (const q of this.places) q.m.visible = !busy;
    if (this.at && (busy || !near(p.pos, this.at, 7) || p.down)) this.close();
    if (busy) return '';
    if (this.at) {
      const rows = this.rows(this.at);
      this.draw(rows);
      if (G.I.hit('KeyE') || G.I.hit('KeyX')) {
        this.close();
        return '';
      }
      for (let i = 0; i < Math.min(9, rows.length); i++)
        if (G.I.hit('Digit' + (i + 1))) {
          const [, c, f] = rows[i];
          if (f && this.buy(Math.max(0, c))) f();
          break;
        }
      return '';
    }
    const r = G.places.in;
    if (r) {
      if (near(p.pos, r.door, 1.1)) {
        if (G.I.hit('KeyE')) G.places.leave();
        return '<k>E</k> Keluar';
      }
      if (near(p.pos, r.use, 1.5) && !(p.aiming && r.p.till)) {
        if (G.I.hit('KeyE') && this.rows(r.p).length) {
          this.at = { ...r.p, ...r.use };
          this.page = null;
        }
        if (!this.rows(r.p).length) return '';
        return `<k>E</k> ${r.p.id === 'safe' ? 'Katil dan garaj' : r.p.name}`;
      }
      return '';
    }
    for (const q of this.places)
      if (near(p.pos, q, p.car ? 5.5 : q.room ? 1.7 : 3)) {
        if (G.wanted > 0) return 'Hilangkan polis dulu';
        if (q.room && p.car) continue;
        if (G.I.hit('KeyE')) {
          if (q.room) G.places.enter(q);
          else {
            this.at = q;
            this.page = null;
          }
        }
        return `<k>E</k> ${q.room ? 'Masuk ' : ''}${q.name}`;
      }
    return '';
  }
}
