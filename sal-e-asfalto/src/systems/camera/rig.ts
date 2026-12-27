import * as THREE from 'three';
import { angleDelta, clamp, damp, smoothstep, wrapAngle } from '../../core/math';
import { Pose } from './pose';
import { followExp, followSpring, type Spring } from './smooth';

/** What the camera follows: a person or a vehicle, in its drawn (interpolated) pose. */
export interface Subject {
  /** Feet, or the vehicle origin on the ground. */
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  kind: 'foot' | 'vehicle' | 'heli';
  height: number;
  length: number;
  crouch: boolean;
  swim: boolean;
}
export interface RigInput {
  /** Look movement this frame, radians: x right, y up. */
  lookX: number;
  lookY: number;
  aim: boolean;
  lookBack: boolean;
  /** Sticks and thumbs like the camera to drift behind the walker by itself. */
  autoCentre: boolean;
}

/** The camera button cycles near, normal and far. */
export const PRESETS = [0.76, 1, 1.4] as const;
export const PITCH = { foot: -0.16, vehicle: -0.17, heli: -0.32 } as const;

/** Third person on foot (with a shoulder view to aim) and a spring chase behind vehicles. */
export class FollowRig {
  yaw = 0;
  pitch: number = PITCH.foot;
  preset = 1;
  readonly pose = new Pose();
  /** Inside the subject, so never inside a wall: collision sweeps start here. */
  readonly anchor = new THREE.Vector3();
  private kind: Subject['kind'] = 'foot';
  private chase: Spring = { x: 0, v: 0 };
  private chaseTarget = 0;
  private orbit = { yaw: 0, pitch: 0 };
  private idle = 10;
  private target = new THREE.Vector3();
  private fresh = true;

  /** Behind the subject, at once. */
  reset(s: Subject): void {
    this.kind = s.kind;
    this.yaw = s.heading;
    this.pitch = PITCH[s.kind];
    this.aimChaseAt(s.heading);
    this.fresh = true;
  }
  /** Looks along a yaw chosen by someone else (a script, a test). */
  turn(yaw: number): void {
    this.yaw = wrapAngle(yaw);
    this.aimChaseAt(this.yaw);
  }
  private aimChaseAt(yaw: number): void {
    this.chase.x = this.chaseTarget = yaw;
    this.chase.v = 0;
    this.orbit.yaw = this.orbit.pitch = 0;
    this.idle = 10;
  }

  update(dt: number, s: Subject, i: RigInput): Pose {
    if (s.kind !== this.kind) {
      // Getting in swings smoothly from the current view to behind the car; getting out keeps the view.
      if (this.kind === 'foot') this.aimChaseAt(this.yaw);
      this.pitch = PITCH[s.kind];
      this.kind = s.kind;
    }
    this.idle = i.lookX || i.lookY ? 0 : this.idle + dt;
    if (s.kind === 'foot') this.walk(dt, s, i); else this.drive(dt, s, i);
    return this.pose;
  }

  private walk(dt: number, s: Subject, i: RigInput): void {
    this.yaw = wrapAngle(this.yaw - i.lookX);
    this.pitch = clamp(this.pitch + i.lookY, -1.25, 0.85);
    const speed = Math.hypot(s.vel.x, s.vel.z);
    if (i.autoCentre && !i.aim && this.idle > 1.2 && speed > 1) {
      const turn = angleDelta(this.yaw, Math.atan2(s.vel.x, s.vel.z));
      // A gentle swing only: walking back toward the camera must not spin it around.
      if (Math.abs(turn) < 2.3) this.yaw = wrapAngle(this.yaw + turn * (1 - Math.exp(-0.8 * Math.min(1, speed / 3) * dt)));
    }
    const h = s.swim ? 0.55 : s.crouch ? s.height * 0.68 : s.height * (i.aim ? 0.94 : 1.02);
    this.anchor.set(s.pos.x, s.pos.y + Math.min(1.05, h), s.pos.z);
    const snap = this.place(dt, s.pos, h, 22, 13);
    this.frame(dt, snap, i.aim ? 2.1 : 4.1 * PRESETS[this.preset], i.aim ? 0.62 : 0.36, i.aim ? 47 : 60);
    this.pose.yaw = this.yaw;
    this.pose.pitch = this.pitch;
  }

  private drive(dt: number, s: Subject, i: RigInput): void {
    const speed = Math.hypot(s.vel.x, s.vel.z);
    let want = s.heading;
    if (s.kind === 'vehicle' && speed > 3) {
      // Look where the car is going, not where its nose points: that shows the slide. Not when reversing.
      const slide = angleDelta(s.heading, Math.atan2(s.vel.x, s.vel.z));
      if (Math.abs(slide) < 1.75) want = s.heading + slide * 0.75;
    }
    const next = this.chaseTarget + angleDelta(this.chaseTarget, want);
    followSpring(this.chase, this.chaseTarget, next, 3.6 + smoothstep(0, 30, speed) * 2.4, dt);
    this.chaseTarget = next;

    this.orbit.yaw = wrapAngle(this.orbit.yaw - i.lookX);
    this.orbit.pitch = clamp(this.orbit.pitch + i.lookY, -0.9, 0.6);
    if (this.idle > 1.3 && speed > 2.5) {
      this.orbit.yaw = damp(this.orbit.yaw, 0, 2.6, dt);
      this.orbit.pitch = damp(this.orbit.pitch, 0, 2.6, dt);
    }
    const h = s.kind === 'heli' ? s.height * 0.75 : Math.max(1.55, s.height + 0.28);
    this.anchor.set(s.pos.x, s.pos.y + s.height * 0.7, s.pos.z);
    const snap = this.place(dt, s.pos, h, 26, 11);
    const dist = (2.9 + s.length * 0.82) * PRESETS[this.preset] + smoothstep(3, 45, speed) * 1.5;
    this.frame(dt, snap, dist, 0, 62 + smoothstep(9, 52, speed) * 17);
    this.yaw = i.lookBack ? wrapAngle(s.heading + Math.PI) : wrapAngle(this.chase.x + this.orbit.yaw);
    this.pitch = i.lookBack ? PITCH[s.kind] : clamp(PITCH[s.kind] + this.orbit.pitch, -1.2, 0.5);
    this.pose.yaw = this.yaw;
    this.pose.pitch = this.pitch;
  }

  /** The point looked at follows the subject closely, softer in height to hide steps and bumps. */
  private place(dt: number, base: THREE.Vector3, h: number, rate: number, rateY: number): boolean {
    const p = this.pose.pivot, t = this.target;
    const x = base.x, y = base.y + h, z = base.z;
    const snap = this.fresh || Math.abs(p.x - x) + Math.abs(p.z - z) + Math.abs(p.y - y) > 18;
    if (snap) p.set(x, y, z);
    else p.set(followExp(p.x, t.x, x, rate, dt), followExp(p.y, t.y, y, rateY, dt), followExp(p.z, t.z, z, rate, dt));
    t.set(x, y, z);
    this.fresh = false;
    return snap;
  }
  private frame(dt: number, snap: boolean, dist: number, side: number, fov: number): void {
    const p = this.pose;
    p.dist = snap ? dist : damp(p.dist, dist, 6, dt);
    p.side = snap ? side : damp(p.side, side, 11, dt);
    p.fov = snap ? fov : damp(p.fov, fov, 6, dt);
  }
}
