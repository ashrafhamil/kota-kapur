// Vehicle specs + Rapier raycast-vehicle wrapper. No rendering here so it can be tested headless.
// Local frame: +Z forward, +Y up, +X left.
const W = (hw, f, r, rad, rr = rad) => ({ hw, f, r, rad, rr });
export const SPECS = {
  sedan: {
    name: 'Meridian',
    sit: [-0.12, 0.46], // hips: how far forward, cushion height above the road
    half: [0.9, 0.46, 2.3],
    h: 1.44,
    w: W(0.76, 1.42, -1.42, 0.325),
    mass: 1450,
    power: 6200,
    top: 50,
    grip: 2.1,
    value: 900,
  },
  hatch: {
    name: 'Pip',
    sit: [-0.08, 0.5], // hips: how far forward, cushion height above the road
    half: [0.86, 0.48, 1.97],
    h: 1.47,
    w: W(0.745, 1.3, -1.27, 0.305),
    mass: 1150,
    power: 4600,
    top: 44,
    grip: 2.0,
    value: 500,
  },
  suv: {
    name: 'Ridgeback',
    sit: [-0.1, 0.62], // hips: how far forward, cushion height above the road
    half: [0.93, 0.56, 2.28],
    h: 1.72,
    w: W(0.805, 1.4, -1.4, 0.365),
    mass: 1950,
    power: 8200,
    top: 47,
    grip: 2.0,
    value: 1200,
  },
  van: {
    name: 'Hauler',
    sit: [0.62, 0.72], // hips: how far forward, cushion height above the road
    half: [0.95, 0.7, 2.52],
    h: 2.02,
    w: W(0.828, 1.7, -1.55, 0.335),
    mass: 2200,
    power: 7600,
    top: 39,
    grip: 1.9,
    value: 700,
  },
  coupe: {
    name: 'Vesper',
    sit: [-0.24, 0.38], // hips: how far forward, cushion height above the road
    half: [0.91, 0.42, 2.22],
    h: 1.33,
    w: W(0.782, 1.42, -1.36, 0.34),
    mass: 1400,
    power: 9600,
    top: 62,
    grip: 2.5,
    value: 2600,
  },
  boxy: {
    name: 'Mutiara 1.3',
    sit: [-0.14, 0.44], // hips: how far forward, cushion height above the road
    half: [0.79, 0.45, 2.06],
    h: 1.37,
    w: W(0.693, 1.2, -1.2, 0.28),
    mass: 960,
    power: 3600,
    top: 41,
    grip: 1.85,
    value: 300,
  },
  pickup: {
    name: 'Kancah',
    sit: [0.1, 0.64], // hips: how far forward, cushion height above the road
    half: [0.91, 0.55, 2.5],
    h: 1.72,
    w: W(0.782, 1.56, -1.5, 0.365),
    mass: 2000,
    power: 8000,
    top: 44,
    grip: 1.95,
    value: 1100,
  },
  concept: {
    name: 'Aurion C1',
    half: [0.98, 0.4, 2.15],
    h: 1.21,
    w: W(0.98, 1.49, -1.31, 0.384),
    mass: 1380,
    power: 13500,
    top: 76,
    grip: 2.9,
    value: 9000,
    hero: 1,
  },
  hypercar: {
    name: 'Null Zero',
    half: [0.98, 0.42, 2.3],
    h: 1.26,
    w: W(0.81, 1.47, -1.76, 0.386, 0.414),
    mass: 1350,
    power: 16000,
    top: 84,
    grip: 3.1,
    value: 14000,
    hero: 1,
  },
  offroad: {
    name: 'Dune Baron',
    half: [0.98, 0.55, 2.25],
    h: 1.79,
    w: W(0.87, 1.64, -1.6, 0.521),
    mass: 1900,
    power: 11500,
    top: 56,
    grip: 2.3,
    value: 6000,
    hero: 1,
    soft: 1,
  },
  bike: {
    name: 'Kestrel 110',
    half: [0.3, 0.42, 0.95],
    h: 1.15,
    w: W(0.3, 0.66, -0.66, 0.3),
    mass: 320,
    power: 3300,
    top: 66,
    grip: 2.3,
    value: 1100,
    bike: 1,
  },
};
export class CarBody {
  constructor(R, world, type, x, y, z, yaw) {
    const s = (this.spec = SPECS[type]),
      [hx, hy, hz] = s.half,
      w = s.w;
    this.R = R;
    this.world = world;
    this.type = type;
    // chassis origin sits at wheel-hub height; ground clearance is handled by suspension
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        // a little above the road, so the wheels settle from above
        .setTranslation(x, y + w.rad + 0.2, z)
        .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
        .setLinearDamping(0.03)
        .setAngularDamping(0.6)
        .setCanSleep(false)
        .setCcdEnabled(true),
    );
    const cy = 0.42 - w.rad + hy * 0.55,
      ix = s.mass / 3;
    this.lower = world.createCollider(
      R.ColliderDesc.roundCuboid(hx - 0.1, hy * 0.62 - 0.1, hz - 0.1, 0.1)
        .setTranslation(0, cy, 0)
        .setMass(0)
        .setFriction(0.25)
        .setRestitution(0.12)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
        .setContactForceEventThreshold(s.mass * 14),
      this.body,
    );
    this.upper = world.createCollider(
      R.ColliderDesc.roundCuboid(hx * 0.72 - 0.1, (s.h - w.rad - cy - hy * 0.5) / 2 - 0.05, hz * 0.42 - 0.1, 0.1)
        .setTranslation(0, (cy + hy * 0.5 + s.h - w.rad) / 2, -hz * 0.08)
        .setMass(0)
        .setFriction(0.3),
      this.body,
    );
    this.body.setAdditionalMassProperties(
      s.mass,
      { x: 0, y: s.soft ? -0.02 : -0.08, z: 0.05 },
      { x: ix * (hz * hz + hy * hy) * 1.05, y: ix * (hx * hx + hz * hz) * 1.05, z: ix * (hx * hx + hy * hy) * 1.6 },
      { x: 0, y: 0, z: 0, w: 1 },
      true,
    );
    const v = (this.v = world.createVehicleController(this.body));
    v.indexUpAxis = 1;
    v.setIndexForwardAxis = 2;
    const rest = s.soft ? 0.34 : 0.24;
    [
      [w.hw, w.f, w.rad],
      [-w.hw, w.f, w.rad],
      [w.hw, w.r, w.rr],
      [-w.hw, w.r, w.rr],
    ].forEach(([wx, wz, r], i) => {
      v.addWheel({ x: wx, y: rest - (s.soft ? 0.125 : 0.075) + (r - w.rad), z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, rest, r);
      v.setWheelSuspensionStiffness(i, s.soft ? 26 : 42);
      v.setWheelSuspensionCompression(i, s.soft ? 2.6 : 4.2);
      v.setWheelSuspensionRelaxation(i, s.soft ? 3.2 : 5);
      v.setWheelMaxSuspensionForce(i, s.mass * 40);
      v.setWheelMaxSuspensionTravel(i, s.soft ? 0.28 : 0.16);
      v.setWheelFrictionSlip(i, s.grip);
      v.setWheelSideFrictionStiffness(i, 1);
    });
    this.steer = 0;
    this.speed = 0;
    this.throttle = 0;
    this.brakeIn = 0;
    this.slip = 0;
    this.health = 100;
    this.grounded = 4;
  }
  // throttle -1..1 (negative = brake, then reverse), steer -1..1 (+ = left), handbrake bool
  update(dt, throttle, steer, hand, boost = 1) {
    // on its first ticks the off-roader's suspension can return NaN speeds, and the engine then switches the body off for good
    if (!this.body.isEnabled()) {
      this.woken = (this.woken || 0) + 1;
      this.body.setEnabled(true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    const s = this.spec,
      v = this.v,
      b = this.body,
      q = b.rotation(),
      l = b.linvel();
    const fx = 2 * (q.x * q.z + q.w * q.y),
      fy = 2 * (q.y * q.z - q.w * q.x),
      fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const sp = (this.speed = l.x * fx + l.y * fy + l.z * fz),
      a = Math.abs(sp);
    this.fwd = { x: fx, y: fy, z: fz };
    const upY = (this.upY = 1 - 2 * (q.x * q.x + q.z * q.z));
    const side = (this.lateral = l.x * fz - l.z * fx);
    let drive = 0,
      brake = 0;
    if (throttle > 0) {
      if (sp < -1) brake = throttle;
      else drive = throttle * s.power * boost * Math.max(0, 1 - (a / s.top) ** 2.2) * (a < 14 ? 1 : (14 / a) * 0.55 + 0.45);
    } else if (throttle < 0) {
      if (sp > 1) brake = -throttle;
      else drive = throttle * s.power * 0.5 * Math.max(0, 1 - a / 12);
    } else brake = 0.02;
    const max = 0.62 / (1 + (a / 15) ** 1.35) + 0.025; // less lock at speed
    this.steer += (steer * max - this.steer) * Math.min(1, dt * (steer ? 7 : 10));
    let c = 0;
    for (let i = 0; i < 4; i++) {
      const rear = i > 1;
      if (v.wheelIsInContact(i)) c++;
      v.setWheelSteering(i, rear ? 0 : this.steer);
      v.setWheelEngineForce(i, hand && rear ? 0 : drive * (rear ? 0.52 : 0.3));
      v.setWheelBrake(i, (hand && rear ? s.mass * 0.03 : 0) + brake * s.mass * (rear ? 0.026 : 0.046));
      v.setWheelFrictionSlip(i, s.grip * (rear ? (hand ? 0.42 : 1.06) : 1));
    }
    this.grounded = c;
    // aero: drag, downforce; anti-roll help so arcade driving stays upright; air control
    const m = s.mass;
    b.resetForces(true);
    b.resetTorques(true);
    b.addForce({ x: -l.x * a * m * 0.0006, y: c ? -a * m * 0.1 : 0, z: -l.z * a * m * 0.0006 }, true);
    if (c < 2 && upY < 0.5) this.flipped = (this.flipped || 0) + dt;
    else this.flipped = 0;
    this.slip = c ? Math.min(1, Math.max(0, Math.abs(side) - 1.6) / 5 + (hand && a > 4 ? 0.5 : 0) + (brake > 0.6 && a > 9 ? 0.35 : 0)) : 0;
    this.throttle = throttle;
    this.braking = brake > 0.3 || hand;
    // riders keep a motorbike upright
    if (s.bike) {
      const ly = 2 * (q.x * q.y + q.w * q.z),
        w = b.angvel(),
        wr = w.x * fx + w.y * fy + w.z * fz,
        k = (-ly * 9 - wr) * Math.min(1, dt * 14);
      b.setAngvel({ x: w.x + fx * k, y: w.y + fy * k, z: w.z + fz * k }, true);
    }
    v.updateVehicle(dt);
  }
  remove() {
    this.world.removeVehicleController(this.v);
    this.world.removeRigidBody(this.body);
  }
}
