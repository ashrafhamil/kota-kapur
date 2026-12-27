import * as THREE from 'three';
import { U, HAZE, HAZE_GLSL, tex } from './materials.js';
const C = THREE.Color,
  lerp = THREE.MathUtils.lerp,
  ss = THREE.MathUtils.smoothstep;
// The look of the day by height of the sun (sine of its elevation): sky overhead, haze at the horizon, glow round the sun, and sunlight with its strength.
const DAY = [
  [-0.3, [0.0024, 0.0046, 0.012], [0.014, 0.0155, 0.024], [0, 0, 0], [1, 0.3, 0.1, 0]],
  [-0.12, [0.007, 0.0125, 0.036], [0.052, 0.04, 0.056], [0.13, 0.05, 0.03], [1, 0.3, 0.1, 0]],
  [-0.03, [0.028, 0.048, 0.125], [0.22, 0.155, 0.15], [0.95, 0.34, 0.1], [1, 0.36, 0.12, 0]],
  [0.05, [0.055, 0.11, 0.25], [0.44, 0.35, 0.29], [1.5, 0.66, 0.22], [1, 0.52, 0.22, 2.4]],
  [0.2, [0.082, 0.19, 0.4], [0.5, 0.53, 0.54], [1.0, 0.68, 0.38], [1, 0.74, 0.47, 5.8]],
  [0.5, [0.095, 0.235, 0.48], [0.5, 0.61, 0.7], [0.62, 0.54, 0.42], [1, 0.88, 0.69, 7.8]],
  [1, [0.09, 0.225, 0.47], [0.52, 0.63, 0.73], [0.5, 0.47, 0.41], [1, 0.92, 0.78, 8.4]],
];
const mood = (y, o) => {
  let i = 1;
  while (i < DAY.length - 1 && DAY[i][0] < y) i++;
  const a = DAY[i - 1], b = DAY[i], t = THREE.MathUtils.clamp((y - a[0]) / (b[0] - a[0]), 0, 1);
  for (let k = 0; k < 4; k++) for (let j = 0; j < a[k + 1].length; j++) o[k][j] = lerp(a[k + 1][j], b[k + 1][j], t);
};
export class SkySystem {
  constructor(scene, renderer, q) {
    this.scene = scene;
    this.r = renderer;
    this.hour = 16.6;
    this.speed = 24 / (26 * 60);
    this.rain = 0;
    this.rainTarget = 0;
    // photographed clouds, stored as cover and brightness, coloured here by the time of day
    const ct = tex('clouds.webp');
    ct.wrapT = THREE.ClampToEdgeWrapping;
    ct.anisotropy = 1;
    const st = tex('storm.webp');
    st.wrapT = THREE.ClampToEdgeWrapping;
    this.look = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0, 0]];
    const u = (this.u = {
      tC: { value: ct },
      tO: { value: st },
      Z: { value: new THREE.Vector3() },
      H: { value: new THREE.Vector3() },
      G: { value: new THREE.Vector3() },
      S: { value: new THREE.Vector3() },
      lit: { value: new THREE.Vector3() },
      shade: { value: new THREE.Vector3() },
      rain: { value: 0 },
      turn: { value: 0 },
      disc: { value: 1 },
    });
    const sky = (this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(1, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: u,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: 'varying vec3 d; void main(){ d=mat3(modelMatrix)*position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=gl_Position.w; }',
        fragmentShader: `uniform sampler2D tC,tO; uniform vec3 Z,H,G,S,lit,shade; uniform float rain,turn,disc; varying vec3 d; ${HAZE_GLSL}
        void main(){ vec3 v=normalize(d); float y=max(v.y,0.),mu=dot(v,S),m=max(mu,0.),low=exp(-y*13.),mid=exp(-y*3.4); vec3 hz=hazeCol(H,G,mu),c=mix(Z,hz*.86,mid*.62+low*.38);
          c+=G*(.10*pow(m,9.)+.55*pow(m,90.)+2.2*pow(m,1400.))*(1.-rain);
          float a=atan(v.z,v.x),uu=a*.1591549+turn; vec2 q=vec2(uu,asin(y)*.6366198); vec2 gx=dFdx(q),gy=dFdy(q); gx.x-=floor(gx.x+.5); gy.x-=floor(gy.x+.5); vec3 t=textureGrad(tC,q,gx,gy).rgb;
          float b=t.g*t.g*1.4,k=t.r*smoothstep(.0,.07,y),edge=1.+1.6*pow(m,12.); vec3 cl=mix(shade,lit*edge,smoothstep(.10,.92,b)); cl=mix(cl,hz,.75*exp(-y*7.)); c=mix(c,cl,k*.96*(1.-rain));
          if(rain>.01){ float o=textureGrad(tO,q,gx,gy).r; o*=o*4.; c=mix(c,mix(Z,H,.5+.5*mid)*mix(.42,1.25,smoothstep(.55,1.5,o)),rain*(1.-low*.8)); }
          c+=disc*lit*60.*smoothstep(.99990,.99996,mu)*(1.-k)*(1.-rain);
          c*=1.+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.03; gl_FragColor=vec4(v.y<0.?hz:c,1.); }`,
      }),
    ));
    sky.scale.setScalar(9000);
    sky.frustumCulled = false;
    sky.renderOrder = 2; // after everything solid, so hidden sky costs nothing
    scene.add(sky);
    const sun = (this.sun = new THREE.DirectionalLight(0xffffff, 3));
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(q.shadow);
    const R = (this.R = q.shadowR),
      c = sun.shadow.camera;
    c.left = c.bottom = -R;
    c.right = c.top = R;
    c.near = 1;
    c.far = 620;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 1.9;
    scene.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x554433, 0);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xaabbcc, 0.0006);
    const n = 900,
      p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        y = Math.random() ** 0.8 * 0.98 + 0.02,
        r = Math.sqrt(1 - y * y);
      p.set([Math.cos(a) * r * 4000, y * 4000, Math.sin(a) * r * 4000], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: 1.15, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false, color: 0xcfdcff }),
    );
    scene.add(this.stars);
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(62, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xdfe6f5, fog: false, transparent: true }),
    );
    scene.add(this.moon);
    // reflection probe scene: sky + dark ground + rough skyline so glass and paint reflect a city, not just sky
    const es = (this.envScene = new THREE.Scene());
    this.envSky = new THREE.Mesh(sky.geometry, sky.material);
    this.envSky.scale.setScalar(9000);
    es.add(this.envSky);
    this.envG = new THREE.MeshBasicMaterial();
    const gd = new THREE.Mesh(new THREE.CircleGeometry(4000, 24).rotateX(-Math.PI / 2), this.envG);
    gd.position.y = -3;
    es.add(gd);
    this.envB = new THREE.MeshBasicMaterial();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.283,
        h = 14 + 34 * Math.abs(Math.sin(i * 7.3)) ** 2,
        b = new THREE.Mesh(new THREE.BoxGeometry(17, h, 14), this.envB);
      b.position.set(Math.cos(a) * 85, h / 2 - 3, Math.sin(a) * 85);
      b.lookAt(0, h / 2 - 3, 0);
      es.add(b);
    }
    this.pm = new THREE.PMREMGenerator(renderer);
    this.envHour = -9;
    this.dir = new THREE.Vector3();
    this.day = 1;
    // rain
    const rn = 2600,
      rp = new Float32Array(rn * 6);
    for (let i = 0; i < rn; i++) {
      const x = (Math.random() - 0.5) * 44,
        y = Math.random() * 22,
        z = (Math.random() - 0.5) * 44;
      rp.set([x, y, z, x + 0.05, y + 0.55, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rainM = new THREE.LineSegments(
      rg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { t: U.time, o: { value: 0 }, c: { value: new C(0.7, 0.75, 0.8) } },
        vertexShader:
          'uniform float t; varying float a; void main(){ vec3 p=position; vec3 w=(modelMatrix*vec4(0.,0.,0.,1.)).xyz; p.y=mod(p.y-t*17.-w.y,22.)-9.; p.x=mod(p.x-w.x+22.,44.)-22.; p.z=mod(p.z-w.z+22.,44.)-22.; a=smoothstep(22.,6.,length(p.xz)); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }',
        fragmentShader: 'uniform float o; uniform vec3 c; varying float a; void main(){ gl_FragColor=vec4(c,o*a); }',
      }),
    );
    this.rainM.frustumCulled = false;
    scene.add(this.rainM);
  }
  update(dt, focus, cam) {
    this.hour = (this.hour + dt * this.speed) % 24;
    const h = this.hour;
    U.time.value += dt;
    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * 0.25);
    const rain = this.rain;
    U.wet.value = Math.min(1, U.wet.value + dt * (rain > 0.3 ? 0.06 : -0.012));
    if (U.wet.value < 0) U.wet.value = 0;
    this.rainM.position.copy(cam);
    this.rainM.visible = rain > 0.02;
    const a = ((h - 6) / 12) * Math.PI,
      d = this.dir.set(Math.cos(a) * 0.86, Math.sin(a) * 0.92, 0.46 + 0.12 * Math.cos(a)).normalize(),
      day = (this.day = ss(d.y, -0.06, 0.22)),
      night = 1 - ss(d.y, -0.05, 0.1),
      gold = 1 - ss(d.y, 0.05, 0.5),
      u = this.u,
      [Z, H, G, sl] = this.look;
    U.night.value = Math.max(night, rain * 0.35 * (1 - day * 0.5));
    mood(d.y, this.look);
    // a storm turns the whole sky slate grey
    const grey = (v, r, g, b) => { const l = (v[0] * 0.3 + v[1] * 0.5 + v[2] * 0.2) * 0.72; v[0] = lerp(v[0], l * r, rain); v[1] = lerp(v[1], l * g, rain); v[2] = lerp(v[2], l * b, rain); };
    grey(Z, 1.25, 1.36, 1.5), grey(H, 0.92, 1, 1.08);
    for (let i = 0; i < 3; i++) G[i] *= 1 - rain * 0.95;
    u.Z.value.fromArray(Z);
    u.H.value.fromArray(H);
    u.G.value.fromArray(G);
    u.S.value.copy(d);
    const cl = 0.03 + sl[3] * 0.2;
    u.lit.value.set(sl[0] * cl + H[0] * 0.35, sl[1] * cl + H[1] * 0.35, sl[2] * cl + H[2] * 0.35);
    u.shade.value.set(H[0] * 0.62 + Z[0] * 0.3, H[1] * 0.62 + Z[1] * 0.3, H[2] * 0.62 + Z[2] * 0.3);
    u.rain.value = rain;
    u.turn.value = 0.5951 - Math.atan2(d.z, d.x) / 6.2831853 + U.time.value * 2e-5;
    // key light: sun by day, moon by night, crossfaded through zero at twilight
    const L = this.sun,
      useSun = d.y > -0.02,
      k = (this.key ||= new THREE.Vector3());
    if (useSun) {
      k.copy(d);
      L.color.setRGB(sl[0], sl[1], sl[2]);
      L.intensity = sl[3] * ss(d.y, -0.02, 0.06) * (1 - rain * 0.92);
    } else {
      k.set(-d.x * 0.6, 0.72, -0.42).normalize();
      L.color.setRGB(0.5, 0.66, 1);
      L.intensity = 0.42 * ss(-d.y, 0.02, 0.2) * (1 - rain * 0.7);
    }
    U.sunDir.value.copy(k);
    HAZE.sun.set([d.x, d.y, d.z]);
    HAZE.glow.set(G);
    this.city?.step(k);
    const s = L.shadow;
    s.autoUpdate = false;
    if ((this.odd = !this.odd)) {
      s.needsUpdate = true;
      const px = (this.R * 2) / s.mapSize.x,
        m = (this._m ||= new THREE.Matrix4()),
        f = (this._v ||= new THREE.Vector3());
      m.lookAt(k, f.set(0, 0, 0), THREE.Object3D.DEFAULT_UP);
      f.copy(focus).applyMatrix4((this._i ||= new THREE.Matrix4()).copy(m).invert());
      f.x = Math.round(f.x / px) * px;
      f.y = Math.round(f.y / px) * px;
      f.applyMatrix4(m);
      L.target.position.copy(f);
      L.position.copy(f).addScaledVector(k, 330);
      L.target.updateMatrixWorld();
    }
    const fog = this.scene.fog;
    fog.color.setRGB(H[0], H[1], H[2]);
    // clear afternoons see the hills; early mornings are misty and rain closes in
    fog.density = lerp(0.00055 + 0.0009 * ss(h, 5, 6.5) * (1 - ss(h, 7.5, 9.5)), 0.0024, rain) * (1 + night * 0.5);
    U.amb.value
      .setRGB(1, 1, 1)
      .lerp((this._c ||= new C()).setRGB(1, 0.8, 0.62), gold * 0.5)
      .multiplyScalar(0.04 + 0.96 * day);
    // a little light the sky dome cannot give: sunlit streets bouncing back by day, the glow of the town by night
    this.hemi.intensity = lerp(0.16, 1, night);
    this.hemi.color.setRGB(lerp(0.5, 0.085, night), lerp(0.55, 0.125, night), lerp(0.62, 0.27, night));
    this.hemi.groundColor.setRGB(lerp(0.75, 0.16, night), lerp(0.66, 0.1, night), lerp(0.52, 0.055, night)).multiplyScalar(night + (1 - night) * (0.25 + 0.75 * day));
    this.sky.position.copy(cam);
    this.stars.position.copy(cam);
    this.stars.material.opacity = night * (1 - rain) * 0.8;
    this.stars.visible = night > 0.02;
    this.moon.position.copy(cam).addScaledVector((this._w ||= new THREE.Vector3()).set(-d.x * 0.6, 0.5, -0.62).normalize(), 3800);
    this.moon.material.opacity = night * (1 - rain);
    this.moon.visible = night > 0.05;
    this.rainM.material.uniforms.o.value = rain * 0.3 * (0.35 + 0.65 * day);
    if (Math.abs(h - this.envHour) > 0.2 || Math.abs(rain - (this.envRain ?? -1)) > 0.12) {
      this.envHour = h;
      this.envRain = rain;
      // what the ground and the walls around throw back
      const e = (L.intensity * Math.max(0, k.y)) / Math.PI, g = (c) => e * sl[c] * (useSun ? 1 : 0.5);
      this.envG.color.setRGB(0.2 * (g(0) + H[0]), 0.19 * (g(1) + H[1]), 0.17 * (g(2) + H[2])).add((this._e ||= new C()).setRGB(0.075, 0.045, 0.02).multiplyScalar(night));
      this.envB.color.setRGB(0.34 * (g(0) * 0.7 + H[0]), 0.31 * (g(1) * 0.7 + H[1]), 0.26 * (g(2) * 0.7 + H[2])).add(this._e.setRGB(0.07, 0.044, 0.022).multiplyScalar(night));
      const old = this.rt;
      u.disc.value = 0;
      this.rt = this.pm.fromScene(this.envScene, 0.02, 0.5, 9500);
      u.disc.value = 1;
      this.scene.environment = this.rt.texture;
      old?.dispose();
    }
    this.scene.environmentIntensity = 1;
  }
}
