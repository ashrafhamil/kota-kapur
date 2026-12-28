// Everything drawn over the game: map, health, police heat, messages.
import { city } from './city.js';
const $ = (s) => document.querySelector(s),
  SPAN = 1340; // metres across the big map
// one colour per surface: ground, road, pavement, water, green, building
const INK = [[74, 74, 66], [205, 199, 184], [98, 96, 88], [58, 108, 122], [76, 104, 62], [46, 47, 48]];
export class Hud {
  constructor(G) {
    this.G = G;
    this.c = $('#map');
    this.x = this.c.getContext('2d');
    this.shown = 0;
    this.big = false;
    // the map is the same one-metre survey the game drives on
    const { W, H, map, box } = city,
      m = (this.m = document.createElement('canvas')),
      d = new ImageData(W, H);
    for (let i = 0; i < map.length; i++) d.data.set([...INK[map[i]], 255], i * 4);
    m.width = W;
    m.height = H;
    m.getContext('2d').putImageData(d, 0, 0);
    this.mid = { x: (box.x0 + box.x1) / 2, z: (box.z0 + box.z1) / 2 };
  }
  keys(t) {
    const G = this.G;
    return G.pad.on ? G.pad.text(t) : G.settings.text(t);
  }
  msg(t, s = 3.5, cls = '') {
    const e = $('#msg');
    e.innerHTML = this.keys(t);
    e.className = 'on ' + cls;
    clearTimeout(this.mt);
    this.mt = setTimeout(() => (e.className = ''), s * 1000);
  }
  big_(t, sub, cls) {
    const e = $('#big');
    e.innerHTML = `<b>${t}</b><span>${sub || ''}</span>`;
    e.className = 'on ' + cls;
    clearTimeout(this.bt);
    this.bt = setTimeout(() => (e.className = ''), 3600);
  }
  // the big map: north is up
  toggle() {
    this.big = !this.big;
    $('#map').classList.toggle('big', this.big);
    this.c.width = this.c.height = this.big ? 720 : 230;
    $('#street').style.visibility = this.big ? 'hidden' : '';
    const p = this.G.player.pos;
    this.cur = { x: p.x, z: p.z };
  }
  point(dx, dy) {
    const k = SPAN / (this.c.clientWidth || 720),
      q = this.cur;
    q.x = Math.min(this.mid.x + SPAN / 2, Math.max(this.mid.x - SPAN / 2, q.x + dx * k));
    q.z = Math.min(this.mid.z + SPAN / 2, Math.max(this.mid.z - SPAN / 2, q.z + dy * k));
  }
  flash() {
    const e = $('#hurt');
    e.style.opacity = 0.55;
    clearTimeout(this.ht);
    this.ht = setTimeout(() => (e.style.opacity = 0), 130);
  }
  obj(t) {
    if (t !== this._o) {
      this._o = t;
      $('#obj').innerHTML = t || '';
      $('#obj').style.display = t ? 'block' : 'none';
    }
  }
  hint(t) {
    t = this.keys(t);
    if (t !== this._h) {
      this._h = t;
      $('#hint').innerHTML = t || '';
      $('#hint').style.opacity = t ? 1 : 0;
    }
  }
  // ----- missions -----
  put(id, html, show = !!html) {
    const e = $(id);
    this._p ||= {};
    if (this._p[id] === html) return e;
    this._p[id] = html;
    if (html) e.innerHTML = this.keys(html);
    e.classList.toggle('on', show);
    return e;
  }
  // one bar at the top: a health, how suspicious somebody is, how much coffee is left
  bar(label, k = 0, c = '#63b96b') {
    if (!label) return this.put('#mbar', '');
    const e = this.put('#mbar', `<span>${label}</span><div><i></i></div>`).querySelector('i');
    e.style.width = Math.round(Math.min(1, Math.max(0, k)) * 100) + '%';
    e.style.background = c;
  }
  // what somebody says while you play
  sub(who, text, t, c) {
    this.subT = who ? t : 0;
    this.put('#sub', who ? `<b style="color:${c}">${who}</b>${text}` : '');
  }
  // a message on the phone
  phone(who, text, c) {
    this.phT = 9;
    this.put('#phone', `<small>Mesej baru</small><b style="color:${c}">${who}</b><p>${text}</p>`);
  }
  // what earns a medal, for the first few seconds
  opts(L) {
    this.opT = L ? 16 : 0;
    this.put('#opts', L?.length ? L.map((t) => `<div>${t}</div>`).join('') : '');
  }
  cut() {
    this.sub(null);
    this.put('#opts', '');
    this.put('#phone', '');
    this.combo('', 0, 0);
  }
  combo(name, cash, x) {
    this.coT = name ? 2 : 0;
    this.put('#combo', name ? `<b>${name}</b>${cash ? `<span>RM${cash}${x > 1 ? ' · x' + x : ''}</span>` : ''}` : '');
  }
  // the phone's camera
  view(on, ok) {
    $('#view').className = on ? (ok ? 'on ok' : 'on') : '';
  }
  snap() {
    const f = $('#fade');
    f.style.background = '#fff';
    f.style.transition = 'none';
    f.style.opacity = 0.9;
    this.snT = 0.08;
  }
  // the dial of a safe: x where the needle is, c and w the part to stop it in
  dial(d) {
    const e = $('#dial');
    e.className = d ? 'on' : '';
    if (!d) return;
    e.querySelector('i').style.cssText = `left:${(d.c - d.w) * 100}%;width:${d.w * 200}%`;
    e.querySelector('u').style.left = d.x * 100 + '%';
    const t = '●'.repeat(d.n) + '○'.repeat(d.of - d.n);
    if (this._d !== t) e.querySelector('span').textContent = this._d = t;
  }
  result(name, cash, medal, L, k) {
    this.reT = 7;
    this.put(
      '#result',
      `<small>Bab selesai</small><h2>${name}</h2><b class="m${k}">${medal}</b>${L.map(([t, ok]) => `<div class="${ok ? 'ok' : ''}">${t}</div>`).join('')}<strong>+RM${cash.toLocaleString('en-US')}</strong>`,
    );
  }
  fades(dt) {
    for (const [t, id] of [
      ['subT', '#sub'],
      ['phT', '#phone'],
      ['opT', '#opts'],
      ['coT', '#combo'],
      ['reT', '#result'],
    ])
      if (this[t] > 0 && (this[t] -= dt) <= 0) this.put(id, '');
    if (this.snT > 0 && (this.snT -= dt) <= 0) {
      const f = $('#fade');
      f.style.transition = '';
      f.style.opacity = 0;
      this.blk = 0.3;
    }
    if (this.blk > 0 && (this.blk -= dt) <= 0) $('#fade').style.background = '';
  }
  frame(dt) {
    this.fades(dt);
    const G = this.G,
      p = G.player,
      v = p.car,
      x = this.x,
      W = this.c.width,
      H = this.c.height;
    this.shown += (G.money - this.shown) * Math.min(1, dt * 6);
    $('#money').textContent = 'RM' + Math.round(this.shown).toLocaleString('en-US');
    const st = Math.ceil(G.wanted);
    if (st !== this._s || G.evading !== this._e) {
      this._s = st;
      this._e = G.evading;
      $('#heat').innerHTML = [1, 2, 3, 4, 5].map((i) => `<i class="${i <= st ? 'a' : ''}"></i>`).join('');
      $('#heat').className = st ? (G.evading ? 'ev' : 'on') : '';
    }
    // fills up while nobody can see you; full means they give up
    $('#cool').style.opacity = G.evading ? 1 : 0;
    $('#cool i').style.width = (G.cool || 0) * 100 + '%';
    if ((this.nt = (this.nt || 0) - dt) <= 0) {
      this.nt = 0.5;
      const n = G.places.in ? G.places.in.p.name : city.street(p.pos.x, p.pos.z);
      if (n && n !== this._n) $('#street').textContent = this._n = n;
    }
    const h = G.sky.hour;
    $('#clock').textContent = String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0');
    $('#hp i').style.width = p.hp + '%';
    $('#hp').classList.toggle('low', p.hp < 30);
    $('#st i').style.width = p.stam * 100 + '%';
    $('#car').style.display = v ? 'flex' : 'none';
    if (v) {
      $('#kmh').textContent = Math.round(Math.abs(v.speed) * 3.6);
      $('#cn').textContent = v.name;
      $('#ch i').style.width = v.health + '%';
      $('#ch').className = v.health < 30 ? 'low' : '';
      $('#gas').style.display = G.style.tier && !v.spec.bike ? '' : 'none';
      $('#gas i').style.width = G.style.gas * 100 + '%';
    }
    {
      const C = G.combat,
        a = p.aiming && !v ? (C.reload > 0 ? 'Isi peluru' : `${C.mags[C.w]} / ${C.spare() === Infinity ? '∞' : C.spare()}`) : '';
      if (a !== this._a) {
        this._a = a;
        $('#ammo').textContent = a;
      }
    }
    $('#cross').style.display = p.aiming && !v ? 'block' : 'none';
    // rotating minimap
    const big = this.big,
      z = big ? W / SPAN : v ? 0.95 - Math.min(0.35, Math.abs(v.speed) * 0.008) : 1.25,
      a = big ? Math.PI : G.camYaw,
      px = big ? this.mid.x : p.pos.x,
      pz = big ? this.mid.z : p.pos.z;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#4a4a42';
    x.fillRect(0, 0, W, H);
    x.translate(W / 2, H / 2);
    x.rotate(a + Math.PI);
    x.scale(z, z);
    x.translate(-px, -pz);
    x.drawImage(this.m, city.box.x0, city.box.z0);
    const R = (big ? W : W / 2 - 12) / z,
      dot = (q, c, r, clampIt, sq) => {
        let dx = q.x - px,
          dz = q.z - pz;
        const d = Math.hypot(dx, dz);
        if (d > R) {
          if (!clampIt) return;
          dx *= R / d;
          dz *= R / d;
        }
        x.fillStyle = c;
        x.strokeStyle = '#000a';
        x.lineWidth = 1.5 / z;
        x.beginPath();
        sq ? x.rect(px + dx - r / z, pz + dz - r / z, (r * 2) / z, (r * 2) / z) : x.arc(px + dx, pz + dz, r / z, 0, 7);
        x.fill();
        x.stroke();
      };
    if (G.missions.route) {
      x.strokeStyle = '#f0a032';
      x.lineWidth = 5 / z;
      x.lineJoin = 'round';
      x.beginPath();
      G.missions.route.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])));
      x.stroke();
    }
    for (const c of G.traffic.list)
      if (c.siren) dot(c.pos, performance.now() % 400 < 200 ? '#ff3a3a' : '#3a78ff', 4.5, true);
      else if (c.foe && c.driver === 'npc') dot(c.pos, c === G.story.buddy ? '#63d08a' : '#ff5a4a', 4.5, c === G.story.prey);
      else if (c.hero && c.driver !== 'player') dot(c.pos, '#ffd75e', 3.5);
    for (const h of G.people.peds) if (h.cop && !h.down && (h.foe || G.wanted > 0)) dot(h.pos, h.ally ? '#63d08a' : h.foe ? '#ff5a4a' : '#6aa0ff', 3);
    if (G.combat.heli) dot(G.combat.heli.g.position, '#fff', 5, true);
    for (const m of G.missions.blips()) dot(m, m.c, 6, true, m.sq);
    x.save();
    x.translate(p.pos.x, p.pos.z);
    x.rotate(-(v ? Math.atan2(v.fwd.x, v.fwd.z) : p.yaw) + Math.PI);
    x.scale(1 / z, 1 / z);
    x.fillStyle = '#fff';
    x.strokeStyle = '#000';
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(0, -9);
    x.lineTo(6.5, 7);
    x.lineTo(0, 3.5);
    x.lineTo(-6.5, 7);
    x.closePath();
    x.fill();
    x.stroke();
    x.restore();
    if (big) {
      const { x: cx, z: cz } = this.cur,
        r = 13 / z;
      for (const [c, w] of [
        ['#000c', 5],
        ['#fff', 2],
      ]) {
        x.strokeStyle = c;
        x.lineWidth = w / z;
        x.beginPath();
        x.arc(cx, cz, r * 0.55, 0, 7);
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          x.moveTo(cx + a * r * 0.55, cz + b * r * 0.55);
          x.lineTo(cx + a * r * 1.3, cz + b * r * 1.3);
        }
        x.stroke();
      }
    }
  }
}
