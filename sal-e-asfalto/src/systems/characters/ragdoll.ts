import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import { Groups, type BoneName, type Character, type GameContext, type Vec3Like } from '../../contracts';
import { clamp, headingOf } from '../../core/math';
import { cancelBoarding, exitVehicle } from './boarding';
import type { CharacterImpl } from './character';
import { burst, fits, floorBelow, waterLevel, type Env } from './env';
import { startSwim } from './swim';
import { FALL_DAMAGE, FALL_SAFE, FLOAT_DEPTH, SKIN } from './tuning';

export interface BoneTransform { pos: THREE.Vector3; quat: THREE.Quaternion }
export interface RagdollStart {
  /** Middle of the body. */
  center: THREE.Vector3;
  rotation: THREE.Quaternion;
  velocity: THREE.Vector3;
  height: number;
}
/** One limp body being simulated. The character controller only ever talks to this. */
export interface RagdollRig {
  /** After each physics step, before readPose. */
  step(dt: number): void;
  /** Middle of the body, its orientation (local +Y runs from feet to head) and its velocity. */
  readPose(center: THREE.Vector3, rotation: THREE.Quaternion, velocity: THREE.Vector3): void;
  /** Push in N·s; a person weighs 75 kg. */
  impulse(j: Vec3Like): void;
  setVelocity(v: Vec3Like): void;
  /** World transforms per bone for CharacterVisual.drive. Return false (or omit) to let the figure follow the body as one piece. */
  pose?(alpha: number, out: Map<BoneName, BoneTransform>): boolean;
  dispose(): void;
}
export type RagdollDriver = (ctx: GameContext, who: Character, start: RagdollStart) => RagdollRig | null;

let custom: RagdollDriver | null = null;
/**
 * Plug-in point for a richer ragdoll, such as a jointed skeleton. The driver gets the character and how the body
 * starts, and returns a rig that simulates it (colliders in Groups.RAGDOLL, linked to the character with
 * physics.link). Returning null keeps the built-in single tumbling body; passing null restores the default.
 * Get-up, water, fall damage and the camera-facing pose all keep working through the rig.
 */
export const setRagdollDriver = (driver: RagdollDriver | null): void => { custom = driver; };

export interface Limp {
  rig: RagdollRig;
  /** Clock time before which the body stays down. */
  until: number;
  /** Seconds lying still. */
  calm: number;
  /** Previous and current pose, for drawing between steps. */
  c0: THREE.Vector3;
  c1: THREE.Vector3;
  q0: THREE.Quaternion;
  q1: THREE.Quaternion;
  v: THREE.Vector3;
  peak: number;
}
export interface Rising {
  t: number;
  center: THREE.Vector3;
  rotation: THREE.Quaternion;
}

const MASS = 75;
const GIRTH = 0.26;
const RISE_SECONDS = 1.1;
const up = new THREE.Vector3();
const ahead = new THREE.Vector3();

class TumblingBody implements RagdollRig {
  private body: RAPIER.RigidBody;
  constructor(private env: Env, who: CharacterImpl, start: RagdollStart) {
    const { R, world } = env;
    const { center: at, velocity: v } = start;
    // Tip over the way the body is travelling; from standing still, fall backwards.
    const speed = Math.hypot(v.x, v.z);
    const dx = speed > 0.5 ? v.x / speed : -Math.sin(who.heading), dz = speed > 0.5 ? v.z / speed : -Math.cos(who.heading);
    const spin = clamp(2 + speed * 0.25, 2, 6);
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y, at.z).setRotation(start.rotation).setLinvel(v.x, v.y, v.z)
      .setAngvel({ x: dz * spin + env.rng.range(-0.6, 0.6), y: env.rng.range(-1, 1), z: -dx * spin + env.rng.range(-0.6, 0.6) })
      .setCcdEnabled(true).setLinearDamping(0.1).setAngularDamping(1.6);
    this.body = world.createRigidBody(desc);
    const collider = world.createCollider(
      R.ColliderDesc.capsule(Math.max(0.2, start.height / 2 - GIRTH), GIRTH)
        .setMass(MASS).setFriction(1).setRestitution(0.1).setCollisionGroups(Groups.RAGDOLL),
      this.body,
    );
    env.phys.link(collider, who);
  }
  step(): void {}
  readPose(center: THREE.Vector3, rotation: THREE.Quaternion, velocity: THREE.Vector3): void {
    const t = this.body.translation(), r = this.body.rotation();
    center.set(t.x, t.y, t.z);
    rotation.set(r.x, r.y, r.z, r.w);
    this.body.linvel(velocity);
  }
  impulse(j: Vec3Like): void { this.body.applyImpulse(j, true); }
  setVelocity(v: Vec3Like): void { this.body.setLinvel(v, true); }
  dispose(): void { this.env.phys.removeBody(this.body); }
}

/** Knocks someone down (or keeps them down) for at least `seconds`, with an optional push or starting velocity. */
export const goLimp = (env: Env, c: CharacterImpl, seconds: number, kick: { impulse?: Vec3Like; velocity?: Vec3Like } = {}): void => {
  if (c.disposed) return;
  if (c.vehicle) exitVehicle(env, c, { bail: true });
  cancelBoarding(c);
  const until = env.ctx.clock.time + seconds;
  if (c.limp) {
    c.limp.until = Math.max(c.limp.until, until);
    if (!c.alive) c.state = 'dead';
    if (kick.velocity) c.limp.rig.setVelocity(kick.velocity);
    if (kick.impulse) c.limp.rig.impulse(kick.impulse);
    return;
  }
  const height = c.height;
  const center = new THREE.Vector3(c.position.x, c.position.y + height / 2, c.position.z);
  const rotation = c.quaternion.clone();
  const velocity = new THREE.Vector3().copy(kick.velocity ?? c.velocity);
  const start = { center, rotation, velocity, height };
  const rig = custom?.(env.ctx, c, start) ?? new TumblingBody(env, c, start);
  if (kick.impulse) rig.impulse(kick.impulse);
  c.limp = {
    rig, until, calm: 0, c0: center.clone(), c1: center.clone(), q0: rotation.clone(), q1: rotation.clone(), v: velocity.clone(), peak: center.y,
  };
  c.rising = c.climbing = null;
  c.gesture = null;
  if (c.crouching) { c.crouching = false; c.resize(); }
  c.collider.setEnabled(false);
  c.state = c.alive ? 'ragdoll' : 'dead';
  c.grounded = false;
  const m = c.motion;
  m.vx = m.vz = m.vy = 0;
  m.push.set(0, 0);
  m.platform = null;
  m.jumped = false;
};

/** Fixed step while limp: bodies float, and the living get up once they have stopped. */
export const updateLimp = (env: Env, c: CharacterImpl, dt: number): void => {
  const L = c.limp!;
  const depth = waterLevel(env, L.c1.x, L.c1.z) - L.c1.y;
  if (depth > -0.2) {
    const lift = clamp(depth * 2.5 + 0.5, 0, 1.4) * 9.81;
    L.rig.impulse({ x: -L.v.x * MASS * dt * 1.5, y: MASS * (lift - L.v.y * 2.5) * dt, z: -L.v.z * MASS * dt * 1.5 });
  }
  if (!c.alive) return;
  L.calm = L.v.lengthSq() < 0.7 ? L.calm + dt : 0;
  const now = env.ctx.clock.time;
  if (now < L.until) return;
  if (depth > 0.3) {
    // Come to the surface swimming instead of standing on the sea bed.
    const level = L.c1.y + depth;
    L.rig.dispose();
    c.limp = null;
    c.collider.setEnabled(true);
    c.place(L.c1.x, level - FLOAT_DEPTH, L.c1.z);
    startSwim(env, c);
  } else if (L.calm > 0.2 || now > L.until + 6) getUp(env, c);
};

/** After the physics step: the character goes wherever the body went, and hard landings hurt. */
export const followLimp = (env: Env, c: CharacterImpl, dt: number): void => {
  const L = c.limp!;
  L.rig.step(dt);
  L.c0.copy(L.c1);
  L.q0.copy(L.q1);
  const before = L.v.y;
  L.rig.readPose(L.c1, L.q1, L.v);
  c.position.set(L.c1.x, L.c1.y - GIRTH, L.c1.z);
  c.velocity.copy(L.v);
  c.speed = Math.hypot(L.v.x, L.v.z);
  c.body.setTranslation(c.position, false);
  if (before < -6 && L.v.y > before * 0.4) {
    const drop = L.peak - L.c1.y;
    L.peak = L.c1.y;
    burst(env, 'dust', c.position, 0.8);
    if (drop > FALL_SAFE) c.applyDamage({ amount: (drop - FALL_SAFE) * FALL_DAMAGE, kind: 'fall' });
  } else if (L.v.y > -0.5) L.peak = L.c1.y;
};

const getUp = (env: Env, c: CharacterImpl): void => {
  const L = c.limp!;
  const at = L.c1;
  const height = c.appearance.height;
  const stand = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, (floorBelow(env, x, at.y + 0.6, z, 5) ?? at.y - GIRTH) + SKIN, z);
  let feet = stand(at.x, at.z);
  // Under a car or against a wall: get up beside it.
  for (let i = 0; i < 24 && !fits(env, c, feet, height); i++) {
    const a = (i % 8) * (Math.PI / 4), r = 0.6 * (1 + Math.floor(i / 8));
    feet = stand(at.x + Math.sin(a) * r, at.z + Math.cos(a) * r);
  }
  up.set(0, 1, 0).applyQuaternion(L.q1);
  ahead.set(0, 0, 1).applyQuaternion(L.q1);
  let heading = c.heading;
  // On the back you sit up facing your feet; on the front you push up facing where the head points.
  if (Math.hypot(up.x, up.z) > 0.3) heading = ahead.y > 0 ? headingOf(-up.x, -up.z) : headingOf(up.x, up.z);
  c.rising = { t: 0, center: L.c1.clone(), rotation: L.q1.clone() };
  L.rig.dispose();
  c.limp = null;
  c.collider.setEnabled(true);
  c.face(heading);
  c.place(feet.x, feet.y, feet.z);
  c.state = 'getup';
  c.grounded = true;
};

export const updateRising = (c: CharacterImpl, dt: number): void => {
  const r = c.rising!;
  r.t += dt / RISE_SECONDS;
  if (r.t < 1) return;
  c.rising = null;
  if (c.state === 'getup') c.state = 'ground';
};
