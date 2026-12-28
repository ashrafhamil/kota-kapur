// Jobs around town: markers, targets, the route on the map, timers and pay.
import * as THREE from 'three';
import { city, CURB } from './city.js';
import { shop } from './spots.js';
import { Human, PEDS } from './people.js';
import { Vehicle } from './vehicles.js';
import { LAP, onRoad } from './steps.js';
import { MEDAL } from './story.js';
import { near } from './gang.js';
const FARES = 4;
export class Missions {
  constructor(G) {
    this.G = G;
    this.cur = null;
    this.done = {};
    try {
      const d = JSON.parse(localStorage.getItem('kk_done'));
      if (d && typeof d === 'object' && !Array.isArray(d)) this.done = d;
    } catch {}
    this.route = null;
    const at = (x, z) => {
      const k = city.kerb(x, z);
      return { x: k.px, z: k.pz, k };
    };
    this.starts = [
      { id: 'deliver', name: 'Hantar Tauge Ayam', c: '#53d769', ...at(-10, 40), pay: 900, info: 'Tiga bungkus, satu jam pasir. Kereta apa pun boleh.' },
      { id: 'race', name: 'Pusing Satu Ipoh', c: '#ff9d2e', ...at(-240, 130), pay: 1500, info: 'Lalu semua titik sebelum masa habis.' },
      { id: 'heat', name: 'Kasi Panas', c: '#ff4d4d', ...at(170, 190), pay: 1800, info: 'Naikkan kepanasan sampai tiga, lepas tu hilangkan diri.' },
      { id: 'boost', name: 'Tempahan Khas', c: '#5fb4ff', ...at(90, -60), pay: 3000, info: 'Bawa kereta sport ke bengkel Abang Lan. Jangan calar.' },
      { id: 'taxi', name: 'Syif Teksi', c: '#ffe066', ...at(-420, 40), pay: 1200, info: `${FARES} penumpang. Berhenti tepi mereka, jaga teksi tu.` },
      // these are written as steps, like the story
      { id: 'kopi', name: 'Kopi Penuh', c: '#d9a066', ...at(-20, 75), pay: 1100, info: 'Dua tempat, satu dulang. Jangan tumpah.', script: () => this.kopi() },
      { id: 'foto', name: 'Poskad Ipoh', c: '#b9f0ff', ...at(-300, 20), pay: 1600, info: 'Empat gambar untuk Uncle Seng punya kalendar.', script: () => this.foto() },
      { id: 'gang', name: 'Bersihkan Jalan', c: '#ff7a5c', ...at(300, 200), pay: 2200, info: 'Langgar lima kereta orang Rimau sebelum diorang langgar kau.', script: () => this.gang() },
    ];
    this.way = null;
    const g = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true);
    this.mk = (c) => {
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { c: { value: new THREE.Color(c) } },
          vertexShader: 'varying float h; void main(){ h=position.y+.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'uniform vec3 c; varying float h; void main(){ gl_FragColor=vec4(c*1.2,pow(1.-h,3.)*.45+step(h,.03)*.5); }',
        }),
      );
      G.scene.add(m);
      return m;
    };
    for (const s of this.starts) {
      s.m = this.mk(s.c);
      s.m.position.set(s.x, CURB + 0.6, s.z);
      s.m.scale.set(1.2, 1.2, 1.2);
    }
    this.mark = this.mk('#ffd23f');
    this.mark.visible = false;
  }
  blips() {
    const c = this.cur,
      w = this.way ? [{ ...this.way, c: '#f0a032' }] : [];
    if (!c)
      return w.concat(
        this.starts.map((s) => ({ x: s.x, z: s.z, c: s.c, sq: 1 })),
        this.G.shop.blips(),
        this.G.story.blip(),
        this.G.town.blips(),
      );
    return c.t ? [...w, { x: c.t.x, z: c.t.z, c: '#ffd23f' }] : w;
  }
  target(t, r = 5) {
    this.cur.t = t;
    this.cur.r = r;
    this.mark.visible = !!t;
    if (t) {
      this.mark.position.set(t.x, 2.2, t.z);
      this.mark.scale.set(r, 4.5, r);
    }
    this.rt = 0;
  }
  // the way to the job's target, or to the player's own waypoint
  gps() {
    const t = this.cur?.t || this.way;
    this.route = t ? city.route(this.G.player.pos, t) : null;
  }
  // set a waypoint, or clear it by choosing the same place again; markers close by are picked exactly
  waypoint(x, z) {
    const q = { x, z };
    if (this.way && near(this.way, q, 22)) this.way = null;
    else {
      const m = this.blips().find((b) => near(b, q, 18));
      this.way = m ? { x: m.x, z: m.z } : q;
    }
    this.gps();
    this.G.audio.blip(this.way ? 700 : 400);
  }
  // ----- jobs written as steps -----
  kopi() {
    const a = city.kerbFrom({ x: -20, z: 75 }, 260, 420),
      b = city.kerbFrom(a, 260, 420),
      // far trays stay warm longer, so the pace is the same wherever they go
      on = (p, q) => ({ careful: 'Kopi', time: Math.round(25 + Math.hypot(q.x - p.x, q.z - p.z) * 0.32), late: 'Kopi dah sejuk' });
    return [
      { drive: { x: a.x, z: a.z }, ...on({ x: -20, z: 75 }, a), text: 'Hantar kopi ke pejabat pertama. Pusing perlahan' },
      { drive: { x: b.x, z: b.z }, ...on(a, b), text: 'Dulang kedua, tempat kedua' },
    ];
  }
  foto() {
    const c = this.G.world.clock,
      st = (x, z, y, r, text, say) => ({ photo: [{ x, z, y, range: r, wide: 0.985, say: ['seng', say] }], text });
    return [
      st(-567, -72, 14, [25, 95], 'Ambil gambar stesen keretapi', 'Cantik! Bulan Januari settle.'),
      st(c.x, c.z, 13, [15, 90], 'Ambil gambar menara jam lama', 'Jam tu pernah lambat tiga minit. Uncle pun.'),
      st(-200, -230, 1.6, [20, 130], 'Ambil gambar padang', 'Padang ini uncle jumpa auntie. Dia kejar bola.'),
      st(150, 100, 4, [12, 90], 'Ambil gambar tepi sungai', 'Aiya, ada jari dalam gambar. Tak apa, nampak asli.'),
    ];
  }
  gang() {
    return [
      { take: 'offroad', name: 'Pacuan pinjam', ...this.kerbOf('gang'), paint: 0x28583f, text: 'Naik pacuan empat roda' },
      { wreck: 1, hunt: { total: 5, n: 2, every: 5, wait: 1.5, hp: 50 }, text: 'Langgar dan himpit kereta Rimau sampai rosak' },
    ];
  }
  kerbOf(id) {
    const k = this.starts.find((s) => s.id === id).k;
    return { x: k.x, z: k.z, yaw: k.yaw };
  }
  start(s) {
    if (s.script) return this.G.story.begin({ job: s.id, name: s.name, info: s.info, pay: s.pay, steps: s.script() });
    this.G.town.quit();
    const G = this.G,
      c = (this.cur = { s, id: s.id, n: 0 });
    G.hud.big_(s.name, s.info, 'mis');
    G.audio.blip(520);
    if (s.id === 'deliver') {
      c.stops = [];
      for (let i = 0, a = s; i < 3; i++) c.stops.push((a = city.kerbFrom(a, 180, 420)));
      c.time = 140;
      this.target(c.stops[0], 4);
    } else if (s.id === 'race') {
      c.stops = LAP.map(onRoad);
      c.time = 210;
      this.target(c.stops[0], 9);
    } else if (s.id === 'taxi') this.cab(c, s);
    else {
      c.time = s.id === 'heat' ? 220 : 240;
      c.gar = shop('custom').kerb;
      this.target(null);
    }
  }
  end(win, why) {
    const G = this.G,
      c = this.cur;
    this.cur = null;
    this.mark.visible = false;
    this.rt = 0;
    c.who?.remove();
    if (c.cab && !c.cab.dead) c.cab.keep = false;
    G.hud.obj('');
    G.hud.bar(null);
    const r = c.run ? G.story.over(win) : { bonus: 0 };
    if (win) {
      // going back to an old chapter pays a third
      const n = c.run ? Math.round((c.pay * (r.half ? 0.33 : 1) + r.bonus) / 10) * 10 : c.s.pay + Math.round((c.time || 0) * 8);
      G.pay(n);
      if (c.id !== 'story') this.done[c.id] = (this.done[c.id] || 0) + 1;
      localStorage.setItem('kk_done', JSON.stringify(this.done));
      if (r.opts) G.hud.result(c.s.name, n, MEDAL[r.medal], r.opts, r.medal);
      else G.hud.big_('Settle', '+RM' + n.toLocaleString('en-US'), 'win');
      G.audio.cash();
    } else G.hud.big_('Tak Jadi', why || '', 'bad');
    this.cool = 4;
  }
  // ----- taxi shift -----
  cab(c, s) {
    const G = this.G,
      k = s.k;
    c.time = 110;
    c.fare = 1;
    G.traffic.clear(k.x, k.z);
    const v = (c.cab = new Vehicle(G, 'taxi', k.x, 0.05, k.z, k.yaw));
    v.keep = v.touched = true;
    G.traffic.list.push(v);
    this.call(c, s);
  }
  call(c, from) {
    c.at = city.kerbFrom(from, 150, 420);
    c.riding = false;
    const h = (c.who = new Human(this.G, PEDS[Math.floor(Math.random() * PEDS.length)]));
    h.pos.set(c.at.px, CURB, c.at.pz);
    h.yaw = Math.atan2(c.at.x - c.at.px, c.at.z - c.at.pz);
    h.place();
  }
  fares(c, dt) {
    const G = this.G,
      v = c.cab,
      p = G.player;
    c.who?.locomotion(0, dt);
    if (v.health <= 0 || v.dead) return this.end(false, 'Teksi dah hancur');
    const t = p.car === v ? c.at : v.pos;
    if (c.t !== t) this.target(t, 4.5);
    this.mark.position.x = t.x;
    this.mark.position.z = t.z;
    if (p.car !== v) return 'Naik teksi';
    if (near(v.pos, c.at, 6.5) && Math.abs(v.speed) < 1.5) {
      G.audio.door();
      c.time += 45;
      if (!c.riding) {
        c.who.remove();
        c.who = null;
        c.riding = true;
        c.at = city.kerbFrom(c.at, 200, 480);
      } else {
        G.audio.cash();
        G.pay(90);
        if (++c.fare > FARES) return this.end(true);
        this.call(c, c.at);
      }
    }
    return `${c.riding ? 'Hantar' : 'Ambil'} penumpang ${Math.min(c.fare, FARES)} / ${FARES}`;
  }
  frame(dt) {
    const G = this.G,
      p = G.player,
      c = this.cur,
      T = performance.now() * 0.001;
    this.cool = Math.max(0, (this.cool || 0) - dt);
    for (const s of this.starts) {
      s.m.visible = !c;
      s.m.scale.x = s.m.scale.z = 1.15 + 0.1 * Math.sin(T * 3);
    }
    this.hint = '';
    if (this.way && near(p.pos, this.way, p.car ? 14 : 5)) {
      this.way = null;
      this.rt = 0;
      G.hud.msg('Dah sampai', 2);
    }
    this.rt = (this.rt || 0) - dt;
    if (this.rt <= 0) {
      this.rt = 0.5;
      this.gps();
    }
    if (!c) {
      if (!G.places.in)
        for (const s of this.starts)
          if (!G.story.stuck && near(p.pos, s, p.car ? 5.5 : 2) && !this.cool) {
            this.hint = `<k>E</k> ${s.name}`;
            if (G.I.hit('KeyE')) this.start(s);
          }
      return;
    }
    if (c.run) {
      if (!G.story.scene && G.I.hit('KeyX')) return this.end(false, 'Kau tarik diri');
      return G.story.run(dt);
    }
    c.time -= dt;
    if (c.time <= 0) return this.end(false, 'Masa habis');
    if (G.I.hit('KeyX')) return this.end(false, 'Kau tarik diri');
    const cl = `<em class="${c.time < 20 ? 'low' : ''}">${Math.floor(c.time / 60)}:${String(Math.max(0, Math.floor(c.time % 60))).padStart(2, '0')}</em>`;
    let t = '';
    if (c.id === 'taxi') t = this.fares(c, dt);
    if (c.stops) {
      if (near(p.pos, c.t, c.r + (p.car ? 2 : 0))) {
        c.n++;
        G.audio.blip(880);
        if (c.n >= c.stops.length) return this.end(true);
        c.time += c.id === 'deliver' ? 30 : 16;
        this.target(c.stops[c.n], c.r);
      }
      t = `${c.id === 'race' ? 'Titik' : 'Hantar bungkusan'} ${c.n + 1} / ${c.stops.length}`;
    }
    if (c.id === 'heat') {
      if (!c.hot && G.wanted >= 3) {
        c.hot = 1;
        c.time = Math.max(c.time, 180);
        G.audio.blip(700);
      }
      // trouble adds up while you are making it, and stays at three once you run
      if (!c.hot) G.wanted = c.top = Math.max(c.top || 0, G.wanted);
      else G.wanted = Math.min(G.wanted, 3);
      if (c.hot && G.wanted <= 0) return this.end(true);
      t = c.hot ? 'Hilangkan diri dari polis' : 'Buat kacau sampai kepanasan tiga';
    }
    if (c.id === 'boost') {
      const v = p.car,
        have = !!v?.hero;
      // always one to find
      if (!G.traffic.list.some((x) => x.hero && x.health > 35 && !x.slot)) G.traffic.randomSpawn(30, 190, Math.random() < 0.5 ? 'concept' : 'hypercar');
      if (have !== c.have) {
        c.have = have;
        this.target(have ? c.gar : null, 6);
      }
      if (have && near(p.pos, c.gar, 7) && Math.abs(v.speed) < 4) {
        if (v.health < 35) return this.end(false, 'Kereta dah jadi besi buruk');
        c.time += v.health * 0.8;
        return this.end(true);
      }
      t = have ? `Bawa ${v.name} ke bengkel · keadaan ${Math.round(v.health)}%` : 'Cari kereta sport (titik emas dalam peta)';
    }
    if (this.cur) G.hud.obj(t + ' ' + cl);
  }
}
