import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import {
  Mask, SURFACES, groups, vehicleSims, type GameContext, type MutableVehicle, type VehicleSim, type VehicleSpec, type WheelSpec,
} from '../../contracts';
import { clamp, clamp01, damp, lerp, moveTowards, smoothstep } from '../../core/math';
import { Drivetrain, ROLLING } from './drivetrain';
import { wheelEffects, type WheelFx } from './effects';
import { PEAK_SLIP, surfaceGrip, tyreCurve } from './tyres';

const G = 9.81;
const RHO = 1.225;
const DEG = Math.PI / 180;

/**
 * How far a spring sags under the parked car, in metres. A wheel sits at `spec.y` with this sag, so
 * its centre is at spec.y + compression * travel - restSag.
 */
export const restSag = (spec: VehicleSpec): number => {
  const w = 2 * Math.PI * spec.suspension.hz;
  return clamp(G / (w * w), 0.25 * spec.suspension.travel, 0.7 * spec.suspension.travel);
};

interface Corner {
  wheel: WheelSpec;
  front: boolean;
  /** Mass this corner carries at rest, and its spring and damper. */
  mass: number;
  k: number;
  c: number;
  /** Index of the other wheel of the axle when this one owns the anti-roll bar, else -1. */
  partner: number;
  /** Ray start height in vehicle space and the distance that means "just touching". */
  top: number;
  reach: number;
  /** Metres of compression from full droop. */
  x: number;
  force: number;
  load: number;
  surfaceAge: number;
  fx: WheelFx;
}

// Scratch space: sims run one after another, never re-entrantly.
const pos = new THREE.Vector3(), com = new THREE.Vector3(), vel = new THREE.Vector3(), ang = new THREE.Vector3();
const fwd = new THREE.Vector3(), left = new THREE.Vector3(), up = new THREE.Vector3();
const F = new THREE.Vector3(), T = new THREE.Vector3();
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3();
const rot = new THREE.Quaternion();

/** ang × r as a matrix, rebuilt once per vehicle per step. */
const SPIN = new THREE.Matrix3();
const velocityAt = (p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => out.subVectors(p, com).applyMatrix3(SPIN).add(vel);
const push = (force: THREE.Vector3, at: THREE.Vector3): void => {
  F.add(force);
  T.add(d.subVectors(at, com).cross(force));
};

class CarSim implements VehicleSim {
  private readonly corners: Corner[];
  private readonly engine: Drivetrain;
  private readonly ray: RAPIER.Ray;
  private readonly rayGroups = groups(0xffff, Mask.WHEEL);
  private readonly wheelbase: number;
  private readonly driven: number;
  private readonly inertia: { pitch: number; yaw: number };
  private steer = 0;
  private loose = 0;
  private airTime = 0;
  private readonly takeoff = new THREE.Vector3();
  private upsideTime = 0;
  private wet = false;

  constructor(private readonly ctx: GameContext, private readonly v: MutableVehicle) {
    const spec = v.spec;
    const { travel, damping, hz } = spec.suspension;
    const sag = restSag(spec);
    const fronts = spec.wheels.filter((w) => w.z > spec.com.z), rears = spec.wheels.filter((w) => w.z <= spec.com.z);
    const mean = (list: WheelSpec[]): number => list.reduce((s, w) => s + w.z, 0) / Math.max(1, list.length);
    const zf = mean(fronts), zr = mean(rears);
    const frontShare = fronts.length && rears.length ? clamp01((spec.com.z - zr) / (zf - zr)) : fronts.length ? 1 : 0;
    this.wheelbase = Math.max(0.5, zf - zr);
    this.driven = Math.max(1, spec.wheels.filter((w) => w.drive).length);
    this.corners = spec.wheels.map((wheel, i) => {
      const front = wheel.z > spec.com.z;
      const mass = (spec.mass * (front ? frontShare : 1 - frontShare)) / (front ? fronts.length : rears.length);
      // A soft spec still sags no further than the travel allows.
      const k = (mass * G) / Math.min(sag, G / (2 * Math.PI * hz) ** 2);
      const lift = wheel.radius * 0.8 + 0.1;
      const top = wheel.y - sag + travel + lift;
      const partner = spec.wheels.findIndex((o, j) => j > i && Math.abs(o.z - wheel.z) < 0.05 && o.x * wheel.x < 0);
      return {
        wheel, front, mass, k, c: 2 * damping * Math.sqrt(k * mass), partner, top, reach: travel + lift,
        x: sag, force: 0, load: 0, surfaceAge: i, fx: { skidding: false, puff: 0 },
      };
    });
    for (let i = 0; i < v.wheels.length; i++) v.wheels[i].compression = sag / travel;
    this.engine = new Drivetrain(spec, spec.wheels.find((w) => w.drive)?.radius ?? 0.3);
    this.ray = new (ctx.get('physics').R.Ray)({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    const k = spec.mass / 12;
    const { width, height, length } = spec.size;
    this.inertia = { pitch: k * (height * height + length * length), yaw: k * (width * width + length * length) };
  }

  reset(): void {
    this.steer = this.loose = this.airTime = this.upsideTime = 0;
    this.engine.reset();
    for (const k of this.corners) k.x = restSag(this.v.spec);
  }

  /** 0..1 help for this driver: the player's setting, or a steady hand for everybody else. */
  private assist(): number {
    const player = this.ctx.tryGet('player');
    if (player && this.v.driver && this.v.driver !== player.character) return 0.85;
    return this.ctx.tryGet('settings')?.data.driveAssist ?? 0.5;
  }

  private read(): void {
    const body = this.v.body;
    body.translation(pos);
    body.rotation(rot);
    body.linvel(vel);
    body.angvel(ang);
    fwd.set(0, 0, 1).applyQuaternion(rot);
    left.set(1, 0, 0).applyQuaternion(rot);
    up.set(0, 1, 0).applyQuaternion(rot);
    const centre = this.v.spec.com;
    com.set(centre.x, centre.y, centre.z).applyQuaternion(rot).add(pos);
    SPIN.set(0, -ang.z, ang.y, ang.z, 0, -ang.x, -ang.y, ang.x, 0);
    F.set(0, 0, 0);
    T.set(0, 0, 0);
  }

  /** Distance to the ground below a point of the vehicle, filling `hitNormal`. Negative when nothing is there. */
  private probe(x: number, y: number, z: number, reach: number, hitNormal: THREE.Vector3): number {
    const o = this.ray.origin, dir = this.ray.dir;
    o.x = pos.x + left.x * x + up.x * y + fwd.x * z;
    o.y = pos.y + left.y * x + up.y * y + fwd.y * z;
    o.z = pos.z + left.z * x + up.z * y + fwd.z * z;
    dir.x = -up.x; dir.y = -up.y; dir.z = -up.z;
    const phys = this.ctx.get('physics');
    const hit = phys.world.castRayAndGetNormal(this.ray, reach, true, phys.R.QueryFilterFlags.EXCLUDE_SENSORS, this.rayGroups, undefined, this.v.body);
    if (!hit) return -1;
    hitNormal.set(hit.normal.x, hit.normal.y, hit.normal.z);
    return hit.timeOfImpact;
  }

  /** Ray under each wheel, plus one ahead of it so kerbs are climbed and not hit. */
  private contact(i: number, speed: number): void {
    const k = this.corners[i], state = this.v.wheels[i], { wheel } = k;
    const travel = this.v.spec.suspension.travel;
    const radius = wheel.radius * (state.flat ? 0.74 : 1);
    let x = -1, dist = 0;
    if (!state.detached) {
      dist = this.probe(wheel.x, k.top, wheel.z, k.reach + radius, state.normal);
      if (dist >= 0) x = k.reach + radius - dist;
      if (Math.abs(speed) > 1) {
        const ahead = Math.sign(speed) * radius * 0.7;
        const far = this.probe(wheel.x, k.top, wheel.z + ahead, k.reach + radius, e);
        // The tyre is round: ahead of the axle it rides 0.29 radius higher.
        const xa = far >= 0 ? k.reach + radius * 0.714 - far : -1;
        if (xa > x && e.dot(up) > 0.5) { x = xa; dist = far + radius * 0.286; state.normal.copy(e); }
      }
    }
    state.onGround = x > 0;
    k.x = clamp(x, 0, k.reach);
    // A hanging wheel reports the bottom of its tyre, so point + normal * radius is always its centre.
    if (!state.onGround) { dist = k.reach + radius; state.normal.copy(up); }
    state.point.set(pos.x + left.x * wheel.x + fwd.x * wheel.z, pos.y + left.y * wheel.x + fwd.y * wheel.z, pos.z + left.z * wheel.x + fwd.z * wheel.z)
      .addScaledVector(up, k.top - dist);
    state.compression = clamp01(k.x / travel);
    if (state.onGround && --k.surfaceAge <= 0) {
      k.surfaceAge = 6;
      state.surface = this.ctx.get('world').surfaceAt(state.point.x, state.point.y, state.point.z);
    }
  }

  private suspension(dt: number, speed: number): { grounded: number; load: number } {
    const travel = this.v.spec.suspension.travel;
    const antiRoll = this.v.spec.suspension.antiRoll;
    for (let i = 0; i < this.corners.length; i++) {
      this.contact(i, speed);
      const k = this.corners[i], state = this.v.wheels[i];
      k.force = 0;
      if (!state.onGround) continue;
      const closing = clamp(-velocityAt(state.point, a).dot(state.normal), -3, 4);
      k.force = k.k * Math.min(k.x, travel) + k.c * closing * (closing > 0 ? 0.8 : 1.3);
      // A rubber bump stop gives back little of what it takes, so hard landings do not bounce.
      const bump = k.x - travel * 0.86;
      if (bump > 0) k.force += k.k * 7 * Math.min(bump, travel) * (closing > 0 ? 1 : 0.15);
    }
    for (let i = 0; i < this.corners.length; i++) {
      const k = this.corners[i];
      if (k.partner < 0 || !this.v.wheels[i].onGround || !this.v.wheels[k.partner].onGround) continue;
      const o = this.corners[k.partner];
      const bar = antiRoll * 0.5 * (k.k + o.k) * (k.x - o.x);
      k.force += bar;
      o.force -= bar;
    }
    let grounded = 0, load = 0;
    for (let i = 0; i < this.corners.length; i++) {
      const k = this.corners[i], state = this.v.wheels[i];
      k.load = 0;
      if (!state.onGround) continue;
      grounded++;
      k.force = clamp(k.force, 0, k.mass * G * 9);
      const n = state.normal.dot(up) > 0.6 ? state.normal : up;
      push(a.copy(n).multiplyScalar(k.force), state.point);
      // Bottomed out: take the rest of the fall in one go, as a solid stop would.
      const closing = -velocityAt(state.point, b).dot(n);
      if (k.x > travel && closing > 0) this.v.body.applyImpulseAtPoint(a.copy(n).multiplyScalar(k.mass * closing * Math.min(1, dt * 30)), state.point, true);
      k.load = Math.min(k.force, k.mass * G * 2.6);
      load += k.load;
    }
    return { grounded, load };
  }

  /** Steering angle in radians (positive = left), and what the driver asked for without any help. */
  private steering(dt: number, speed: number, assist: number, handbrake: number, grounded: number): number {
    const { maxDeg, highSpeedDeg } = this.v.spec.steer;
    const limit = lerp(maxDeg, highSpeedDeg, smoothstep(3, 30, Math.abs(speed))) * DEG;
    const asked = -clamp(this.v.controls.steer, -1, 1) * limit;
    let target = asked;
    if (speed > 4 && handbrake < 0.3 && grounded > 1) {
      // Countersteer help: point the front wheels where the car is actually going.
      const drift = Math.atan2(vel.dot(left), speed);
      if (Math.abs(drift) > 0.04) target += assist * 0.7 * clamp(drift, -0.6, 0.6);
    }
    this.steer = moveTowards(this.steer, clamp(target, -maxDeg * DEG, maxDeg * DEG), 3.2 * dt);
    return asked;
  }

  fixedUpdate(dt: number): void {
    const v = this.v, spec = v.spec, controls = v.controls;
    this.read();
    const speed = vel.dot(fwd);
    const assist = this.assist();
    const throttle = clamp(controls.throttle, -1, 1);
    const handbrake = clamp01(controls.handbrake);
    const running = !v.wrecked && !v.submerged && (v.engineOn || Math.abs(throttle) > 0.05);
    v.engineOn = running;

    // Throttle against the motion brakes first; once stopped it drives the other way.
    let dir: -1 | 0 | 1 = 0, pedal = 0, brake = clamp01(controls.brake);
    if (Math.abs(throttle) > 0.02) {
      if (speed * Math.sign(throttle) < -0.8) brake = Math.max(brake, Math.abs(throttle));
      else { dir = throttle > 0 ? 1 : -1; pedal = Math.abs(throttle); }
    }
    const coasting = pedal === 0 && brake === 0;
    const hold = (coasting && Math.abs(speed) < 1.2) || (!v.driver && coasting && handbrake === 0 && controls.steer === 0 && Math.abs(speed) < 1.5);

    const { grounded, load } = this.suspension(dt, speed);
    const asked = this.steering(dt, speed, assist, handbrake, grounded);
    this.loose = handbrake > this.loose ? handbrake : Math.max(handbrake, this.loose - dt * 2);

    let spinSpeed = speed;
    for (let i = 0; i < this.corners.length; i++) {
      if (this.corners[i].wheel.drive && v.wheels[i].slip > 0.95 && pedal > 0) { spinSpeed = v.wheels[i].omega * this.corners[i].wheel.radius; break; }
    }
    this.engine.step(dt, {
      dir, pedal, speed, wheelSpeed: spinSpeed, running, grounded: grounded > 0, tune: 1 + 0.1 * v.mods.engine,
    });
    const brakeForce = brake * spec.brakeG * (1 + 0.08 * v.mods.brakes) * G * spec.mass;
    this.tyres(dt, assist, pedal, brakeForce, handbrake, hold, coasting, load);

    this.assistYaw(speed, asked, handbrake, assist, grounded);
    this.aero(speed, grounded);
    if (grounded === 0 && this.airTime > 0.15) this.airControl(assist);
    this.water();

    v.body.resetForces(false);
    v.body.resetTorques(false);
    v.body.addForce(F, true);
    v.body.addTorque(T, true);

    v.speed = speed;
    v.gear = this.engine.gear;
    v.rpm = clamp01(this.engine.rpm / spec.engine.redline);
    v.braking = brake > 0.1;
    this.flight(dt, grounded);
    this.selfRight(dt);
  }

  private tyres(dt: number, assist: number, pedal: number, brakeForce: number, handbrake: number, hold: boolean, coasting: boolean, totalLoad: number): void {
    const v = this.v, spec = v.spec;
    const weather = this.ctx.tryGet('weather')?.wetness ?? 0;
    const fx = this.ctx.tryGet('fx');
    const comHeight = spec.com.y;
    // Traction control trims the drive force before the tyre gives up.
    const traction = lerp(1.6, 0.93, clamp01(assist * 1.3));
    for (let i = 0; i < this.corners.length; i++) {
      const k = this.corners[i], state = v.wheels[i], { wheel } = k;
      const radius = wheel.radius;
      if (!state.onGround || k.load <= 0) {
        const target = wheel.drive && pedal > 0 ? this.engine.force > 0 ? 40 : -20 : state.omega * 0.97;
        state.omega = damp(state.omega, target, 3, dt);
        state.spin = (state.spin + state.omega * dt) % (Math.PI * 2);
        state.slip = 0;
        state.steer = wheel.steer ? this.steer : 0;
        if (fx) wheelEffects(fx, v.id * 8 + i, state, 0, wheel.width, k.fx, dt);
        continue;
      }
      let angle = wheel.steer ? this.steer : 0;
      if (angle !== 0) {
        // Ackermann: the inner wheel turns a little more.
        const turn = Math.tan(angle) / this.wheelbase;
        angle = Math.atan((this.wheelbase * turn) / (1 - turn * wheel.x));
      }
      state.steer = angle;
      const n = state.normal;
      const long = a.copy(fwd).multiplyScalar(Math.cos(angle)).addScaledVector(left, Math.sin(angle));
      long.addScaledVector(n, -long.dot(n)).normalize();
      const side = b.crossVectors(n, long);
      // Side forces act part of the way up to the centre of mass: some lean, no tipping over.
      const height = d.subVectors(state.point, pos).dot(up);
      const high = c.copy(state.point).addScaledVector(up, Math.max(0, comHeight * 0.55 - height));
      const vLong = velocityAt(state.point, e).dot(long);
      const vLat = velocityAt(high, e).dot(side);

      const share = (spec.mass * k.load) / totalLoad;
      const rest = k.mass * G;
      const mu = spec.tire.grip * surfaceGrip(state.surface, weather) * (1 + 0.05 * v.mods.tires) * (k.front ? 1 : spec.tire.rearBias)
        * (state.flat ? 0.55 : 1) * (1 - 0.08 * clamp(k.load / rest - 1, -0.5, 1.5));
      const max = mu * k.load;

      // Slow: cancel the slide outright (static friction, holds on slopes). Fast: a tyre curve.
      const slipAngle = Math.atan2(Math.abs(vLat), Math.max(1, Math.abs(vLong)));
      const x = slipAngle / (k.front ? PEAK_SLIP.front : PEAK_SLIP.rear);
      const still = clamp(-(0.8 * vLat * share) / dt + share * G * side.y, -max, max);
      const sliding = -Math.sign(vLat) * max * tyreCurve(x, 0.86);
      let lat = lerp(still, sliding, smoothstep(1.5, 5, Math.hypot(vLong, vLat)));

      let drive = wheel.drive ? this.engine.force / this.driven : 0;
      drive = clamp(drive, -max * traction, max * traction);
      const locked = wheel.handbrake && handbrake > 0;
      let resist = (brakeForce * k.load) / totalLoad + (wheel.drive ? this.engine.braking / this.driven : 0)
        + ROLLING * SURFACES[state.surface].rolling * k.load * (state.flat ? 6 : 1);
      if (locked) resist += handbrake * max * 0.7;
      // Left in gear: a car someone bailed out of rolls on for a while, not for a whole avenue.
      if (!v.driver && coasting && handbrake === 0) resist += 0.12 * k.load;
      // Auto-hold: eases the last metre per second in, then grips outright.
      if (hold) resist = Math.max(resist, Math.abs(vLong) < 0.35 ? max : max * 0.3);
      let along = drive + clamp(-((vLong * share) / dt - share * G * long.y + drive), -resist, resist);

      const spinning = Math.abs(drive) > max * 1.02;
      if (spinning) { along = Math.sign(drive) * max * 0.9; lat *= lerp(0.55, 0.9, assist); }
      if (wheel.handbrake && this.loose > 0) lat *= lerp(1, lerp(0.55, 0.3, spec.tire.drift), this.loose);
      if (locked) along = clamp(along, -max * 0.72, max * 0.72);
      else if (!spinning) {
        const total = Math.hypot(along, lat);
        if (total > max) { along *= max / total; lat *= max / total; }
      }

      push(e.copy(long).multiplyScalar(along), state.point);
      push(e.copy(side).multiplyScalar(lat), high);

      const fast = Math.abs(vLong) > 1.5;
      state.omega = locked && handbrake > 0.5 && fast ? 0 : spinning ? (vLong + Math.sign(drive) * 7) / radius : vLong / radius;
      state.spin = (state.spin + state.omega * dt) % (Math.PI * 2);
      state.slip = spinning || (locked && handbrake > 0.5 && fast) ? 1 : clamp01((x - 1) / 1.5) * smoothstep(3, 7, Math.abs(vLong) + Math.abs(vLat));
      if (fx) wheelEffects(fx, v.id * 8 + i, state, Math.hypot(vLong, vLat), wheel.width, k.fx, dt);
    }
  }

  /** Arcade help on the yaw axis: handbrake turns swing round, and a sliding car does not spin out. */
  private assistYaw(speed: number, asked: number, handbrake: number, assist: number, grounded: number): void {
    if (grounded < 2 || speed < 3) return;
    const yaw = ang.dot(up);
    const steer = clamp(this.v.controls.steer, -1, 1);
    if (handbrake > 0.3) {
      const target = -steer * 1.85;
      if (Math.abs(steer) > 0.2 && yaw * Math.sign(target) < Math.abs(target)) {
        T.addScaledVector(up, (target - yaw) * this.inertia.yaw * 1.7 * handbrake * smoothstep(3, 9, speed));
      }
      return;
    }
    const wanted = clamp((speed * Math.tan(asked)) / this.wheelbase, -11 / speed, 11 / speed);
    const excess = yaw - wanted;
    if (Math.abs(yaw) > Math.abs(wanted) + 0.25 && excess * yaw > 0) T.addScaledVector(up, -excess * this.inertia.yaw * 3.5 * assist);
  }

  private aero(speed: number, grounded: number): void {
    F.addScaledVector(vel, -0.5 * RHO * this.engine.cda * vel.length());
    if (grounded > 0) F.addScaledVector(up, -0.5 * RHO * this.v.spec.aero.down * speed * speed);
  }

  /** A little say over the car in mid-air, and a nudge towards landing on the wheels. */
  private airControl(assist: number): void {
    const { pitch, yaw } = this.inertia;
    T.addScaledVector(left, pitch * 0.7 * clamp(this.v.controls.throttle, -1, 1));
    T.addScaledVector(up, -yaw * 0.7 * clamp(this.v.controls.steer, -1, 1));
    T.addScaledVector(a.set(-up.z, 0, up.x), pitch * 4 * assist);
    T.addScaledVector(ang, -pitch * 0.5);
  }

  /** Cars float for a moment, drag hard and go under. */
  private water(): void {
    const v = this.v, world = this.ctx.get('world');
    let depth = 0;
    if (world.isWater(pos.x, pos.z)) depth = (this.ctx.tryGet('water')?.height(pos.x, pos.z) ?? 0) - pos.y;
    v.submerged = depth > v.spec.size.height * 0.45;
    if (depth <= 0) { this.wet = false; return; }
    const under = clamp01(depth / v.spec.size.height);
    F.y += v.spec.mass * G * under * 0.92;
    F.addScaledVector(vel, -v.spec.mass * 2 * under);
    T.addScaledVector(ang, -this.inertia.yaw * 2 * under);
    if (!this.wet && depth > 0.25) {
      this.wet = true;
      this.ctx.tryGet('fx')?.burst('splash', pos, { scale: 1 + vel.length() * 0.08 });
    }
  }

  private flight(dt: number, grounded: number): void {
    this.v.airborne = grounded === 0;
    if (grounded === 0) {
      if (this.airTime === 0) this.takeoff.copy(pos);
      this.airTime += dt;
      return;
    }
    if (this.airTime > 0.35) {
      const distance = Math.hypot(pos.x - this.takeoff.x, pos.z - this.takeoff.z);
      this.ctx.events.emit('vehicle:landed', { vehicle: this.v, airTime: this.airTime, distance });
    }
    this.airTime = 0;
  }

  private selfRight(dt: number): void {
    const stuck = up.y < 0.3 && vel.lengthSq() < 6 && !this.v.wrecked;
    this.upsideTime = stuck ? this.upsideTime + dt : 0;
    if (this.upsideTime < 3) return;
    this.upsideTime = 0;
    this.v.setPose({ x: pos.x, y: pos.y + 0.8, z: pos.z }, Math.atan2(fwd.x, fwd.z));
  }
}

vehicleSims.add({ id: 'car', create: (ctx, v) => new CarSim(ctx, v) });
