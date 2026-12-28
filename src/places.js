// Rooms you can walk into, and the people inside them.
import * as THREE from 'three';
import { loadModel } from './assets.js';
import { CURB } from './city.js';
import { Human, PEDS } from './people.js';
const V3 = THREE.Vector3;

export class Places {
  constructor(G) {
    this.G = G;
    this.rooms = {};
    this.fade = document.querySelector('#fade');
  }
  solid(x, y, z, hx, hy, hz, yaw = 0) {
    const R = this.G.R;
    return this.G.world.fixed(
      R.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
    );
  }
  // ----- rooms -----
  // rooms sit high above the city, so nothing outside can be seen or reach in
  async enter(p) {
    const G = this.G;
    if (this.busy || G.player.car) return;
    this.busy = true;
    this.fade.style.opacity = 1;
    try {
      const r = (this.rooms[p.id] ||= await this.load(p));
      await new Promise((f) => setTimeout(f, 260));
      this.show(r, true);
      G.player.teleport(r.x, 300.05, r.z - 1.5, Math.PI);
      G.player.cur = G.player.prev = null;
      G.player.crouch = false;
      G.camYaw = Math.PI;
      G.camPitch = 0.1;
      this.in = r;
      G.audio.door();
      if (r.staff && !r.staff.down) G.life.say(r.staff, 'hello');
    } catch (e) {
      G.hud.msg('Pintu berkunci', 2, 'warn');
      console.warn(e);
    }
    this.fade.style.opacity = 0;
    this.busy = false;
  }
  show(r, on) {
    r.g.visible = on;
    for (const h of r.people) h.group.visible = on;
  }
  // quiet: just put the room away, somebody else is moving the player
  leave(quiet) {
    const G = this.G,
      r = this.in;
    if (!r) return;
    this.in = null;
    this.show(r, false);
    if (quiet) return;
    const p = r.p;
    G.player.teleport(p.x + Math.sin(p.yaw) * 1.2, CURB + 0.05, p.z + Math.cos(p.yaw) * 1.2, p.yaw);
    G.player.cur = G.player.prev = null;
    G.camYaw = p.yaw;
    G.audio.door();
  }
  // rooms with their light baked in by tools/blender/interiors.py
  async model(kind) {
    const u = 'assets/rooms/room_' + kind,
      [gl, info] = await Promise.all([
        loadModel(u + '.glb'),
        fetch(u + '.json').then((r) => {
          if (!r.ok) throw Error('room ' + r.status);
          return r.json();
        }),
      ]),
      // the light is in a picture, or for the small shops in the colours of the mesh itself
      map = info.light === 'vertex' ? null : await new THREE.TextureLoader().loadAsync(u + '.jpg');
    if (map) {
      map.flipY = false;
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 6;
    }
    gl.scene.traverse((o) => {
      if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ map, vertexColors: !map, fog: false, side: THREE.DoubleSide });
      if (!map && o.isMesh) o.material.onBeforeCompile = (q) => (q.fragmentShader = q.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb*=vColor.rgb*vColor.rgb;'));
    });
    return { scene: gl.scene, info };
  }
  async load(p) {
    const G = this.G,
      { scene, info } = await this.model(p.room),
      g = new THREE.Group(),
      x = p.x,
      z = p.z,
      Y = 300,
      { w, d, h } = info;
    g.add(scene);
    g.position.set(x, Y, z);
    g.visible = false;
    G.scene.add(g);
    this.solid(x, Y - 0.5, z - d / 2, w / 2 + 1, 0.5, d / 2 + 1);
    this.solid(x, Y + h + 0.5, z - d / 2, w / 2 + 1, 0.5, d / 2 + 1);
    for (const s of [-1, 1]) this.solid(x + s * (w / 2 + 0.5), Y + h / 2, z - d / 2, 0.5, h / 2, d / 2 + 1);
    this.solid(x, Y + h / 2, z + 0.5, w / 2, h / 2, 0.5);
    this.solid(x, Y + h / 2, z - d - 0.5, w / 2, h / 2, 0.5);
    for (const [a, b, c, i, j, k] of info.solid) this.solid(x + a, Y + b, z + c, i, j, k);
    const S = {
        safe: { use: [1.35, -7.3] },
        wear: { use: [0.4, -8.0], staff: [0.4, -9.85, 'Female_Adult_05'] },
        arms: { use: [0, -5.8], staff: [0, -7.4, 'Male_Adult_05'] },
        kedai: { use: [1.2, -5.5], staff: [0.2, -7.3, 'Male_Adult_01'] },
        emas: { use: [1.2, -5.5], staff: [0.2, -7.3, 'Business_Female_01'] },
        ubat: { use: [1.2, -5.5], staff: [0.2, -7.3, 'Female_Adult_05'] },
        bar: {
          use: [2.1, -7.2],
          staff: [0.6, -9.35, 'Male_Adult_01'],
          sit: [
            [-1.18, -2.6, -Math.PI / 2],
            [-2.62, -2.6, Math.PI / 2],
            [0.28, -5.4, Math.PI / 2],
            [1.32, -2.9, -Math.PI / 2],
          ],
        },
      }[p.room],
      r = { p, g, x, z, use: { x: x + S.use[0], z: z + S.use[1] }, people: [] };
    const person = (n, X, Z, yaw, act) => {
      const o = new Human(G, n);
      o.pos.set(x + X, Y, z + Z);
      o.yaw = yaw;
      o.hp = 60;
      o.sits = !!act;
      o.group.visible = false;
      o.w = Math.random() * 9;
      r.people.push(o);
      return o;
    };
    if (S.staff) r.staff = person(S.staff[2], S.staff[0], S.staff[1], 0, null);
    for (const [i, [X, Z, a]] of (S.sit || []).entries()) person(PEDS[(i * 3 + 1) % PEDS.length], X, Z, a, { k: 'sit' });
    for (const [q, c] of [
      [r.use, p.c],
      [{ x, z: z - 0.75 }, '#ffffff'],
    ]) {
      const k = G.missions.mk(c);
      G.scene.remove(k);
      g.add(k);
      k.position.set(q.x - x, 0.25, q.z - z);
      k.scale.set(0.45, 0.5, 0.45);
    }
    r.door = { x, z: z - 0.75 };
    return r;
  }
  frame(dt) {
    const G = this.G,
      r = this.in;
    if (!r) return;
    for (const h of r.people) {
      if (h.down) {
        h.downUpdate(dt);
        continue;
      }
      h.w += dt;
      h.locomotion(0, dt);
      h.group.position.set(h.pos.x, 300, h.pos.z);
      h.group.rotation.set(0, h.yaw, 0);
      h.group.updateMatrixWorld(true);
      const s = Math.sin(h.w * 1.7) * 0.1;
      if (h.sits) {
        h.model.position.y = 0;
        h.sit();
        h.group.updateMatrixWorld(true);
        h.drop ??= 300.56 - h.bone('Pelvis').getWorldPosition(new V3()).y;
        h.model.position.y = h.drop;
        h.group.updateMatrixWorld(true);
        G.life.arm(h, 'R', [-0.25, -0.8, 0.45], [0.1, 0.25 + s, 0.95]);
        G.life.arm(h, 'L', [0.22, -0.85, 0.42], [-0.1, -0.1, 0.95]);
      } else {
        const d = G.player.pos,
          y = Math.atan2(d.x - h.pos.x, d.z - h.pos.z);
        h.yaw += Math.atan2(Math.sin(y - h.yaw), Math.cos(y - h.yaw)) * Math.min(1, dt * 3);
        // hands go up when a gun is pointed at them
        h.up = (h.up || 0) + ((h.scared ? 1 : 0) - (h.up || 0)) * Math.min(1, dt * 7);
        const m = (a, b) => a.map((q, i) => q + (b[i] - q) * h.up);
        G.life.arm(h, 'R', m([-0.28, -0.85, 0.3], [-0.55, 0.15, 0.25]), m([0.12, -0.05 + s, 0.9], [-0.02, 1, 0.12 + s * 0.4]));
        G.life.arm(h, 'L', m([0.28, -0.85, 0.3], [0.55, 0.15, 0.25]), m([-0.12, -0.05 - s, 0.9], [0.02, 1, 0.12 - s * 0.4]));
      }
    }
  }
}
