// Recorded engines, gunshots, street and helicopter; the rest (and anything that fails to load) is synthesised.
const REC = ['eng0', 'eng2', 'eng5', 'shot_cz', 'shot_shotty', 'shot_sks', 'shot_mosin', 'street', 'heli'],
  GUN = { pistol: ['shot_cz', 1], smg: ['shot_cz', 1.22], rifle: ['shot_sks', 1.05], shotgun: ['shot_shotty', 0.92] };
const clamp01 = (x) => Math.min(1, Math.max(0, x));
export class Audio {
  constructor() {
    this.on = false;
    this.vol = 0.7;
  }
  start() {
    if (this.on) {
      this.c.resume();
      return;
    }
    const c = (this.c = new AudioContext()),
      m = (this.m = c.createGain());
    m.gain.value = this.vol;
    const cp = c.createDynamicsCompressor();
    m.connect(cp).connect(c.destination);
    this.on = true;
    const nb = (this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)),
      d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q = 1) => {
      const s = c.createBufferSource();
      s.buffer = nb;
      s.loop = true;
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(b).connect(g).connect(m);
      s.start();
      return { b, g };
    };
    this.city = loop('lowpass', 260);
    this.wind = loop('bandpass', 700, 0.5);
    this.skid = loop('bandpass', 1250, 5);
    this.rain = loop('highpass', 2600, 0.3);
    this.sea = loop('lowpass', 480);
    const e = (this.eng = { o: [], g: c.createGain(), f: c.createBiquadFilter() });
    e.g.gain.value = 0;
    e.f.type = 'lowpass';
    const ws = c.createWaveShaper(),
      cv = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = i / 128 - 1;
      cv[i] = Math.tanh(x * 2.6);
    }
    ws.curve = cv;
    [
      ['sawtooth', 1, 0.3],
      ['square', 0.5, 0.26],
      ['sawtooth', 1.505, 0.12],
      ['triangle', 2.01, 0.16],
    ].forEach(([t, k, a]) => {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = t;
      g.gain.value = a;
      o.connect(g).connect(ws);
      o.start();
      e.o.push([o, k]);
    });
    ws.connect(e.f).connect(e.g).connect(m);
    this.rpm = 900;
    this.gear = 1;
    const s = (this.sir = { o: c.createOscillator(), g: c.createGain() });
    s.o.type = 'sawtooth';
    const sf = c.createBiquadFilter();
    sf.type = 'lowpass';
    sf.frequency.value = 2100;
    s.g.gain.value = 0;
    s.o.connect(sf).connect(s.g).connect(m);
    s.o.start();
    this.radioG = c.createGain();
    this.radioG.gain.value = 0;
    this.radioG.connect(m);
    this.scoreG = c.createGain();
    this.scoreG.gain.value = 0;
    this.scoreG.connect(m);
    this.sb = this.sn = 0;
    this.station = 1;
    this.beat = 0;
    this.next = 0;
    this.record();
  }
  // fetch the recordings once sound is allowed; looping ones start silent
  async record() {
    const c = this.c,
      B = (this.rec = {});
    await Promise.all(
      REC.map(async (n) => {
        try {
          const r = await fetch(`assets/snd/${n}.${n === 'street' || n === 'heli' ? 'ogg' : 'wav'}`);
          if (r.ok) B[n] = await c.decodeAudioData(await r.arrayBuffer());
        } catch {
          /* the synthesised version stays */
        }
      }),
    );
    const loop = (n, a = 0, b = 0) => {
      if (!B[n]) return null;
      const s = c.createBufferSource(),
        g = c.createGain();
      s.buffer = B[n];
      s.loop = true;
      if (b) {
        s.loopStart = a;
        s.loopEnd = b;
      }
      g.gain.value = 0;
      s.connect(g).connect(this.m);
      s.start(0, a);
      return { s, g };
    };
    const E = [loop('eng0'), loop('eng2'), loop('eng5')];
    if (E.every(Boolean)) this.engR = E;
    this.streetR = loop('street');
    if (B.heli) {
      const d = B.heli.duration;
      this.heli = loop('heli', d * 0.42, d * 0.58);
    }
  }
  sample(n, v, rate = 1) {
    const b = this.rec?.[n];
    if (!b) return false;
    const c = this.c,
      s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    g.gain.value = v;
    s.connect(g).connect(this.m);
    s.start();
    return true;
  }
  set(p, v, t = 0.06) {
    p.setTargetAtTime(v, this.c.currentTime, t);
  }
  noise(dur, f, type, g, dec = dur) {
    if (!this.on) return;
    const c = this.c,
      s = c.createBufferSource(),
      b = c.createBiquadFilter(),
      a = c.createGain(),
      t = c.currentTime;
    s.buffer = this.nb;
    b.type = type;
    b.frequency.value = f;
    a.gain.setValueAtTime(g, t);
    a.gain.exponentialRampToValueAtTime(0.001, t + dec);
    s.connect(b).connect(a).connect(this.m);
    s.start(t, Math.random());
    s.stop(t + dur);
  }
  tone(f0, f1, dur, type, g, at = 0, out) {
    if (!this.on) return;
    const c = this.c,
      o = c.createOscillator(),
      a = c.createGain(),
      t = at || c.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    a.gain.setValueAtTime(g, t);
    a.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(a).connect(out || this.m);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  shot(v = 1, w = 'pistol') {
    if (!this.on) return;
    const [n, r] = GUN[w] || GUN.pistol;
    if (this.sample(n, v * 0.95, r)) {
      this.tone(150, 42, 0.14, 'sine', 0.3 * v);
      return;
    }
    this.noise(0.35, 1500, 'lowpass', 0.9 * v, 0.3);
    this.noise(0.08, 3500, 'highpass', 0.5 * v);
    this.tone(190, 45, 0.16, 'square', 0.35 * v);
  }
  thud(v) {
    this.tone(110, 38, 0.2, 'sine', 0.7 * v);
    this.noise(0.12, 500, 'lowpass', 0.5 * v);
  }
  crash(v) {
    this.noise(0.5, 900 + Math.random() * 500, 'lowpass', 0.9 * v, 0.45);
    this.noise(0.7, 3200, 'bandpass', 0.35 * v, 0.5);
    this.tone(150, 40, 0.22, 'square', 0.3 * v);
  }
  step(run) {
    this.noise(0.07, run ? 750 : 520, 'lowpass', run ? 0.16 : 0.09);
  }
  door() {
    this.noise(0.1, 380, 'lowpass', 0.5);
    this.tone(140, 70, 0.09, 'sine', 0.3);
  }
  cash() {
    if (this.on) [880, 1175, 1568].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.16, this.c.currentTime + i * 0.07));
  }
  blip(f = 660) {
    this.tone(f, f, 0.1, 'sine', 0.14);
  }
  // ----- missions -----
  sting() {
    if (this.on) [147, 175, 220].forEach((f, i) => this.tone(f, f * 0.98, 0.9, 'sawtooth', 0.07, this.c.currentTime + i * 0.05));
  }
  shutter() {
    this.noise(0.04, 4200, 'highpass', 0.4);
    if (this.on) setTimeout(() => this.noise(0.05, 2600, 'highpass', 0.3), 70);
  }
  click() {
    this.noise(0.03, 3000, 'bandpass', 0.6);
    this.tone(1300, 700, 0.05, 'square', 0.1);
  }
  alarm() {
    if (this.on) for (let i = 0; i < 10; i++) this.tone(i % 2 ? 740 : 988, i % 2 ? 740 : 988, 0.17, 'square', 0.06, this.c.currentTime + i * 0.18);
  }
  phone() {
    if (this.on) [1319, 1568, 1319, 1568].forEach((f, i) => this.tone(f, f, 0.09, 'sine', 0.13, this.c.currentTime + i * 0.11 + (i > 1 ? 0.12 : 0)));
  }
  thunder() {
    this.noise(1.9, 210, 'lowpass', 1.1, 1.9);
    this.noise(0.25, 1400, 'lowpass', 0.5, 0.25);
  }
  gas() {
    if (!this.on || this.c.currentTime < (this.gasT || 0)) return;
    this.gasT = this.c.currentTime + 0.09;
    this.noise(0.16, 2300, 'bandpass', 0.22, 0.16);
  }
  // music for missions: drums and a driving bass in a chase, a slow pulse when you are hiding
  score() {
    const c = this.c,
      fast = this.mood === 'kejar',
      st = 15 / (fast ? 132 : 84),
      hz = (n) => 440 * 2 ** ((n - 69) / 12),
      out = this.scoreG;
    if (this.sn < c.currentTime) this.sn = c.currentTime + 0.05;
    while (this.sn < c.currentTime + 0.15) {
      const b = this.sb++,
        i = b % 16,
        bar = Math.floor(b / 16) % 8,
        r = [38, 38, 41, 36, 38, 38, 43, 45][bar],
        t = this.sn;
      if (fast) {
        if (i % 4 === 0 || i === 14) this.tone(140, 40, 0.2, 'sine', 0.6, t, out);
        this.tone(hz(r), hz(r), st * 0.9, 'sawtooth', i % 4 === 0 ? 0.1 : 0.06, t, out);
        if (i % 8 === 4) this.tone(260, 120, 0.13, 'square', 0.12, t, out);
        if (i % 2) this.tone(6200, 5200, 0.03, 'square', 0.018, t, out);
        if (bar % 4 === 3 && i >= 8) this.tone(hz(r + 24 + (i % 4) * 3), hz(r + 24 + (i % 4) * 3), st * 1.4, 'triangle', 0.06, t, out);
        if (i === 0 && bar % 2 === 0) [12, 19, 24].forEach((k) => this.tone(hz(r + k), hz(r + k), st * 24, 'triangle', 0.05, t, out));
      } else {
        if (i === 0 || i === 3) this.tone(82, 38, 0.3, 'sine', i ? 0.25 : 0.42, t, out);
        if (i === 0) [12, 15, 22].forEach((k) => this.tone(hz(r + k), hz(r + k), st * 15, 'sine', 0.05, t, out));
        if (i % 4 === 2) this.tone(5200, 4000, 0.03, 'square', 0.01, t, out);
        if (i === 10 && bar % 2) this.tone(hz(r + 36), hz(r + 35), st * 5, 'triangle', 0.045, t, out);
      }
      this.sn += st;
    }
  }
  horn(v, own) {
    if (!this.on) return;
    const g = own ? 0.16 : 0.07;
    [370, 466].forEach((f) => this.tone(f, f, 0.5, 'square', g));
  }
  frame(G, dt) {
    if (!this.on) return;
    const v = G.player.car,
      U = G.sky;
    if (v && v.health > 0) {
      const s = Math.abs(v.speed),
        top = v.spec.top,
        gs = [0, 0.16, 0.3, 0.46, 0.64, 0.82, 1.2].map((x) => x * top);
      while (this.gear < 6 && s > gs[this.gear] * 0.97) this.gear++;
      while (this.gear > 1 && s < gs[this.gear - 1] * 0.82) this.gear--;
      const lo = gs[this.gear - 1] * 0.55,
        r = Math.min(1, Math.max(0, (s - lo) / (gs[this.gear] - lo))),
        th = Math.max(0, Math.abs(v.ctl.t)),
        want = 850 + r * 5200 + th * 500;
      this.rpm += (want - this.rpm) * Math.min(1, dt * 9);
      const f = (this.rpm / 60) * (v.hero ? 2.4 : 1.7);
      this.eng.o.forEach(([o, k]) => this.set(o.frequency, f * k, 0.03));
      this.set(this.eng.f.frequency, 260 + this.rpm * 0.28 + th * 900);
      {
        const R = this.engR,
          l = 0.07 + th * 0.09 + r * 0.03;
        this.set(this.eng.g.gain, R ? l * 0.3 : l);
        if (R) {
          const x = clamp01((this.rpm - 900) / 5400),
            hi = v.spec.bike ? 1.75 : v.hero ? 1.3 : v.spec.boat ? 0.8 : 1;
          [
            [0, 0.55, 1.7],
            [0.45, 0.55, 1.25],
            [1, 0.6, 0.78],
          ].forEach(([c0, w, q], i) => {
            this.set(R[i].g.gain, Math.max(0, 1 - Math.abs(x - c0) / w) * (0.1 + th * 0.13));
            this.set(R[i].s.playbackRate, hi * q * (0.55 + x * 0.95), 0.04);
          });
        }
      }
      this.set(this.skid.g.gain, v.phys.slip * 0.22);
      this.set(this.wind.g.gain, Math.min(0.14, s * s * 0.00006));
    } else {
      this.set(this.eng.g.gain, 0);
      this.engR?.forEach((e) => this.set(e.g.gain, 0));
      this.set(this.skid.g.gain, 0);
      this.set(this.wind.g.gain, 0.012);
    }
    {
      const f = G.focus,
        out = Math.max(Math.abs(f.x), Math.abs(f.z)) - 372,
        k = Math.max(0.12, 1 - Math.max(0, out) / 160),
        ins = G.places.in ? 0.12 : 1,
        n = 0.55 + 0.45 * G.sky.day;
      this.set(this.city.g.gain, (this.streetR ? 0.03 : 0.1) * k * ins);
      if (this.streetR) this.set(this.streetR.g.gain, 0.55 * k * ins * n * (v ? 0.45 : 1), 0.3);
      if (this.heli) {
        this.set(this.heli.g.gain, (this.heliV || 0) * 0.9, 0.15);
        this.heliV = 0;
      }
    }
    this.set(this.rain.g.gain, U.rain * 0.1);
    this.set(this.sea.g.gain, Math.max(0, 1 - Math.abs(G.focus.z - 430) / 130) * 0.2 * (0.7 + 0.3 * Math.sin(this.c.currentTime * 0.7)));
    let cop = 1e9;
    for (const c of G.traffic.list) if (c.siren) cop = Math.min(cop, c.pos.distanceTo(G.focus));
    const t = this.c.currentTime;
    this.set(this.sir.o.frequency, 880 + 420 * Math.sin(t * (cop < 40 ? 13 : 3.2)), 0.01);
    this.set(this.sir.g.gain, cop < 160 ? 0.05 * (1 - cop / 160) : 0);
    this.set(this.radioG.gain, v && this.station && !this.mood ? 0.5 : 0, 0.15);
    this.set(this.scoreG.gain, this.mood ? 0.42 : 0, 0.25);
    if (this.mood) this.score();
    else if (v && this.station) this.radio();
  }
  radio() {
    // tiny step sequencer with three stations
    const c = this.c;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    const S = [
        null,
        { bpm: 92, r: [45, 41, 48, 43], w: 'triangle' },
        { bpm: 122, r: [40, 40, 43, 38], w: 'sawtooth' },
        { bpm: 76, r: [50, 47, 43, 45], w: 'sine' },
      ][this.station],
      st = 15 / S.bpm,
      hz = (n) => 440 * 2 ** ((n - 69) / 12),
      out = this.radioG;
    while (this.next < c.currentTime + 0.15) {
      const b = this.beat++,
        i = b % 16,
        bar = Math.floor(b / 16) % 4,
        t = this.next,
        r = S.r[bar];
      const N_ = (d, f, ty, g) => {
        const s = c.createBufferSource(),
          q = c.createBiquadFilter(),
          a = c.createGain();
        s.buffer = this.nb;
        q.type = ty;
        q.frequency.value = f;
        a.gain.setValueAtTime(g, t);
        a.gain.exponentialRampToValueAtTime(0.001, t + d);
        s.connect(q).connect(a).connect(out);
        s.start(t, Math.random());
        s.stop(t + d);
      };
      if (i % (this.station === 2 ? 4 : 8) === 0 || (this.station === 1 && i === 10)) this.tone(130, 42, 0.22, 'sine', 0.55, t, out);
      if (i % 8 === 4) N_(0.16, 1700, 'bandpass', 0.35);
      if (i % 2 === 0) N_(0.04, 7500, 'highpass', i % 4 === 2 ? 0.16 : 0.08);
      if ([0, 3, 6, 10, 12].includes(i)) this.tone(hz(r - 12), hz(r - 12), st * 1.8, 'triangle', 0.34, t, out);
      if (i % 8 === 0)
        [0, 3, 7, 10].forEach((k) => this.tone(hz(r + 12 + k), hz(r + 12 + k), st * 7, S.w, S.w === 'sawtooth' ? 0.035 : 0.07, t, out));
      const mel = [0, 7, 10, 12, 15, 12, 10, 7];
      if ((b * 7 + bar * 3) % 5 < 2) {
        const n = r + 24 + mel[(b * 5 + bar) % 8];
        this.tone(hz(n), hz(n), st * 2.2, S.w === 'sine' ? 'sine' : 'triangle', 0.07, t, out);
      }
      this.next += st;
    }
  }
}
export const STATIONS = ['Radio mati', 'Kapur FM · santai', 'Kinta 122 · elektronik', 'Senja · tenang'];
