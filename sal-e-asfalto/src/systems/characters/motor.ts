import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import { Mask, type RayHit, type Vec3Like } from '../../contracts';
import { clamp01, damp, headingOf, headingOfQuat, lerp, turnTowards, wrapAngle } from '../../core/math';
import type { CharacterImpl } from './character';
import { tryClimb } from './climb';
import { QUERY_GROUPS, fits, playSound, waterLevel, type Env } from './env';
import { land } from './health';
import { startSwim } from './swim';
import {
  ACCEL, AIR_ACCEL, BRAKE, COYOTE, GRAVITY_DOWN, GRAVITY_UP, JUMP_BUFFER, JUMP_SPEED, MAX_SLOPE, RADIUS, REFILL_SECONDS, SKIN,
  SPEED, SPRINT_SECONDS, STEP_MAX, STICK, SWIM_IN, TERMINAL,
} from './tuning';

/** What to do this step: the brain's intent, or a scripted walk such as going to a car door. */
export interface Steer { x: number; z: number; pace: 0 | 1 | 2; jump: boolean; crouch: boolean }
const fromBrain: Steer = { x: 0, z: 0, pace: 1, jump: false, crouch: false };
export const intentSteer = (c: CharacterImpl): Steer => {
  const i = c.intent;
  fromBrain.x = i.moveX; fromBrain.z = i.moveZ; fromBrain.pace = i.pace; fromBrain.jump = i.jump; fromBrain.crouch = i.crouch;
  return fromBrain;
};

const DOWN: Vec3Like = { x: 0, y: -1, z: 0 };
const tmp = new THREE.Vector3();
const dest = new THREE.Vector3();
const at = new THREE.Vector3();
const spin = new THREE.Quaternion();
const rot = { x: 0, y: 0, z: 0, w: 1 };

export const locomote = (env: Env, c: CharacterImpl, s: Steer, dt: number): void => {
  const m = c.motion;
  const raw = Math.hypot(s.x, s.z);
  const dx = raw > 1e-4 ? s.x / raw : 0, dz = raw > 1e-4 ? s.z / raw : 0;
  const len = Math.min(1, raw);
  m.buffer = s.jump ? JUMP_BUFFER : Math.max(0, m.buffer - dt);
  setCrouch(env, c, s.crouch && c.grounded);
  c.aiming = c.intent.aim && c.state !== 'entering';
  turn(c, dx, dz, len, dt);
  breathe(c, s.pace, dt);
  if (standing(env, c, len)) return;
  accelerate(c, dx, dz, len, s.pace, dt);
  if (c.state !== 'entering') {
    if (m.buffer > 0 && (c.grounded || m.coyote > 0) && !c.crouching) jumpOrClimb(env, c, dx, dz, len);
    // A jump started a little short of the wall still catches its edge.
    else if (!c.grounded && m.jumped && !m.far && m.airTime < 0.45 && len > 0.5 && (env.ctx.clock.tick + c.id) % 3 === 0) tryClimb(env, c, dx, dz, m.takeoff);
    if (c.state === 'climb') return;
  }
  if (m.far) followGround(env, c, dt);
  else collide(env, c, len, dt);
  m.push.multiplyScalar(Math.exp(-10 * dt));
  footsteps(env, c, dt);
  if (waterLevel(env, c.position.x, c.position.z) - c.position.y > SWIM_IN) startSwim(env, c);
};

/** Someone standing still costs next to nothing: the controller only runs now and then, to notice a floor that left. */
const standing = (env: Env, c: CharacterImpl, len: number): boolean => {
  const m = c.motion;
  if (len > 0 || m.buffer > 0 || !c.grounded || m.platform || Math.abs(m.vx) + Math.abs(m.vz) > 0.05 || m.push.lengthSq() > 1e-4) return false;
  if ((env.ctx.clock.tick + c.id) % 8 === 0) return false;
  m.vx = m.vz = 0;
  c.velocity.set(0, 0, 0);
  c.speed = 0;
  return true;
};

const setCrouch = (env: Env, c: CharacterImpl, want: boolean): void => {
  if (want === c.crouching || (!want && !fits(env, c, c.position, c.appearance.height))) return;
  c.crouching = want;
  c.resize();
};

const turn = (c: CharacterImpl, dx: number, dz: number, len: number, dt: number): void => {
  const i = c.intent;
  if (c.aiming || (i.fire && c.state !== 'entering')) {
    if (Math.hypot(i.lookX, i.lookZ) > 0.1) c.setHeading(turnTowards(c.heading, headingOf(i.lookX, i.lookZ), 16 * dt));
  } else if (len > 0.1) {
    const rate = c.grounded ? lerp(13, 7.5, clamp01(c.speed / SPEED.sprint)) : 4;
    c.setHeading(turnTowards(c.heading, headingOf(dx, dz), rate * dt));
  }
};

const topSpeed = (c: CharacterImpl, pace: 0 | 1 | 2): number => {
  if (c.crouching) return SPEED.crouch;
  if (c.aiming) return SPEED.aim;
  if (pace === 2) return c.motion.winded ? SPEED.jog : SPEED.sprint;
  return pace === 1 ? SPEED.jog : SPEED.walk;
};

const accelerate = (c: CharacterImpl, dx: number, dz: number, len: number, pace: 0 | 1 | 2, dt: number): void => {
  const m = c.motion;
  let top = topSpeed(c, pace) * len;
  if (c.grounded) {
    // Weight: facing away from where you want to go, you swing round before you get up to speed.
    if (!c.aiming) top *= 0.45 + 0.55 * Math.max(0, Math.sin(c.heading) * dx + Math.cos(c.heading) * dz);
  } else {
    if (len < 0.1) return;
    top = Math.max(top, Math.min(m.takeoffSpeed, Math.hypot(m.vx, m.vz)));
  }
  const ex = dx * top - m.vx, ez = dz * top - m.vz;
  const gap = Math.hypot(ex, ez);
  if (gap < 1e-5) return;
  const braking = dx * m.vx + dz * m.vz <= 0 || top < Math.hypot(m.vx, m.vz) - 0.2;
  const k = Math.min(1, ((c.grounded ? (braking ? BRAKE : ACCEL) : AIR_ACCEL) * dt) / gap);
  m.vx += ex * k;
  m.vz += ez * k;
};

const breathe = (c: CharacterImpl, pace: 0 | 1 | 2, dt: number): void => {
  const m = c.motion;
  if (pace === 2 && c.speed > SPEED.jog + 0.4) {
    m.rested = 0;
    c.stamina = Math.max(0, c.stamina - dt / SPRINT_SECONDS);
    if (c.stamina === 0) m.winded = true;
    return;
  }
  m.rested += dt;
  if (m.rested > 0.6) c.stamina = Math.min(1, c.stamina + dt / REFILL_SECONDS);
  if (c.stamina > 0.3) m.winded = false;
};

const jumpOrClimb = (env: Env, c: CharacterImpl, dx: number, dz: number, len: number): void => {
  const m = c.motion;
  m.buffer = 0;
  m.coyote = 0;
  const fx = len > 0.1 ? dx : Math.sin(c.heading), fz = len > 0.1 ? dz : Math.cos(c.heading);
  if (!m.far && tryClimb(env, c, fx, fz, c.position.y)) return;
  m.vy = JUMP_SPEED;
  m.jumped = true;
  m.takeoff = m.peak = c.position.y;
  m.takeoffSpeed = Math.hypot(m.vx, m.vz);
  c.grounded = false;
  c.state = 'air';
  playSound(env, 'char_step', c.position, 0.6, 1.25);
};

/** Momentum of the thing someone was standing on goes with them. */
const leavePlatform = (c: CharacterImpl): void => {
  const m = c.motion;
  if (!m.platform?.isValid()) return;
  m.platform.velocityAtPoint(c.position, tmp);
  m.vx += tmp.x; m.vz += tmp.z; m.vy += Math.max(0, tmp.y);
};

/** Remembers where on the moving floor the feet are, before the physics step moves it. */
const holdOn = (c: CharacterImpl): void => {
  const b = c.motion.platform;
  if (!b) return;
  b.translation(at);
  b.rotation(rot);
  c.motion.local.copy(c.position).sub(at).applyQuaternion(spin.set(rot.x, rot.y, rot.z, rot.w).invert());
  c.motion.yaw = headingOfQuat(rot);
};

/** After the physics step: the floor carried its rider along. Returns true if the feet were moved. */
export const ride = (c: CharacterImpl): boolean => {
  const b = c.motion.platform;
  if (!b?.isValid() || c.vehicle || c.limp) return false;
  b.translation(at);
  b.rotation(rot);
  c.position.copy(c.motion.local).applyQuaternion(spin.set(rot.x, rot.y, rot.z, rot.w)).add(at);
  c.setHeading(wrapAngle(c.heading + headingOfQuat(rot) - c.motion.yaw));
  c.body.setTranslation(c.position, false);
  c.body.setNextKinematicTranslation(c.position);
  b.velocityAtPoint(c.position, tmp);
  c.velocity.add(tmp);
  return true;
};

/** Bumping into things: loose props get pushed, people give a little. */
const touch = (env: Env, collider: RAPIER.Collider, body: RAPIER.RigidBody | null, nx: number, nz: number, into: number): void => {
  if (body?.isDynamic()) {
    const mass = body.mass();
    if (mass > 150) return;
    body.linvel(tmp);
    const gain = into + (tmp.x * nx + tmp.z * nz);
    if (gain <= 0) return;
    const j = Math.min(mass, 40) * gain * 0.6;
    body.applyImpulse({ x: -nx * j, y: j * 0.05, z: -nz * j }, true);
    return;
  }
  const other = env.phys.entityOf(collider);
  if (other?.kind !== 'character') return;
  const push = (other as CharacterImpl).motion.push;
  push.x -= nx * into * 0.12;
  push.y -= nz * into * 0.12;
  push.clampLength(0, 1.2);
};

const FLOOR_NY = Math.cos(MAX_SLOPE);
const under = { y: 0, body: null as RAPIER.RigidBody | null };
/** Reused arguments of the rays cast every step. */
const from = { x: 0, y: 0, z: 0 };
const solid = { mask: Mask.SOLID, excludeBody: null as RAPIER.RigidBody | null };
const rayDown = (env: Env, c: CharacterImpl, x: number, y: number, z: number, length: number): RayHit | null => {
  from.x = x; from.y = y; from.z = z;
  solid.excludeBody = c.body;
  return env.phys.raycast(from, DOWN, length, solid);
};

/**
 * Walkable floor under the middle of the body, at most `reach` below the feet. The controller alone is not precise
 * enough on very large colliders to say how high the feet are.
 */
const floorUnder = (env: Env, c: CharacterImpl, reach: number): boolean => {
  const p = c.position;
  const hit = rayDown(env, c, p.x, p.y + 0.5, p.z, 0.7 + reach);
  if (!hit || hit.normal.y < FLOOR_NY) return false;
  // Where a round bottom comes to rest on a slope this steep.
  const rest = hit.point.y + (RADIUS + SKIN) / hit.normal.y - RADIUS;
  if (rest < p.y - reach || rest > p.y + 0.25) return false;
  under.y = rest;
  under.body = hit.collider.parent();
  c.motion.floor.copy(hit.normal);
  return true;
};

/** Something heavy or scripted that carries whoever stands on it. */
const carrier = (body: RAPIER.RigidBody | null): RAPIER.RigidBody | null =>
  body && !body.isFixed() && (body.isKinematic() || body.mass() > 150) ? body : null;

/** Lifts the feet onto a ledge no higher than a step, the same at any speed. */
const stepUp = (env: Env, c: CharacterImpl, nx: number, nz: number): boolean => {
  const p = c.position, reach = RADIUS + SKIN + 0.07;
  const top = rayDown(env, c, p.x - nx * reach, p.y - SKIN + STEP_MAX + 0.02, p.z - nz * reach, STEP_MAX);
  if (!top || top.distance < 0.005 || top.normal.y < 0.7) return false;
  dest.set(p.x - nx * 0.2, top.point.y + SKIN, p.z - nz * 0.2);
  if (top.point.y - (p.y - SKIN) > STEP_MAX + 0.005 || !fits(env, c, dest, c.height)) return false;
  c.smooth.add(p).sub(dest);
  p.copy(dest);
  return true;
};

const collide = (env: Env, c: CharacterImpl, len: number, dt: number): void => {
  const m = c.motion, kcc = env.kcc, p = c.position;
  const was = c.grounded;
  const fall = m.vy;
  const vx = m.vx + m.push.x, vz = m.vz + m.push.y;
  let dy: number;
  if (was && m.vy <= 0) {
    // Walk along the slope of the floor rather than into it; off the rim of a ledge, slide down.
    m.vy = 0;
    dy = m.edge ? -STICK * dt : (-(m.floor.x * vx + m.floor.z * vz) / m.floor.y) * dt;
  } else {
    const g = m.vy > 0 ? GRAVITY_UP : GRAVITY_DOWN;
    dy = m.vy * dt - 0.5 * g * dt * dt;
    m.vy = Math.max(-TERMINAL, m.vy - g * dt);
  }
  env.want.x = vx * dt;
  env.want.y = dy;
  env.want.z = vz * dt;
  kcc.computeColliderMovement(c.collider, env.want, env.R.QueryFilterFlags.EXCLUDE_SENSORS, QUERY_GROUPS);
  const move = kcc.computedMovement(env.moved);

  let wx = 0, wz = 0, facing = 0;
  for (let i = 0, n = kcc.numComputedCollisions(); i < n; i++) {
    const hit = kcc.computedCollision(i, env.hit);
    if (!hit?.collider) continue;
    const { x, y, z } = hit.normal1;
    if (y > 0.6) continue;
    if (y < -0.5) { m.vy = Math.min(m.vy, 0); continue; }
    const flat = Math.hypot(x, z);
    if (flat < 0.1) continue;
    const nx = x / flat, nz = z / flat;
    const body = hit.collider.parent();
    const into = -(m.vx * nx + m.vz * nz);
    if (into > 0.2) touch(env, hit.collider, body, nx, nz, into);
    const toward = -(env.want.x * nx + env.want.z * nz) / (Math.hypot(env.want.x, env.want.z) || 1);
    if (toward > facing && !(body?.isDynamic() && body.mass() <= 150)) { facing = toward; wx = nx; wz = nz; }
  }

  const stepped = facing > 0.35 && was && m.vy <= 0 && len > 0.1 && stepUp(env, c, wx, wz);
  if (!stepped) {
    // Speed pushed into a wall is lost, the part along it is kept.
    const into = facing > 0 ? m.vx * wx + m.vz * wz : 0;
    if (into < 0) { m.vx -= wx * into; m.vz -= wz * into; }
    p.x += move.x; p.y += move.y; p.z += move.z;
    const terrain = env.land.groundHeight(p.x, p.z);
    if (p.y < terrain - 0.4) p.y = terrain + SKIN;
  }
  c.velocity.set(move.x / dt, stepped ? 0 : move.y / dt, move.z / dt);
  c.speed = stepped ? Math.hypot(m.vx, m.vz) : Math.hypot(move.x, move.z) / dt;

  // A ray says what is underfoot and how high; the controller's own test covers the rim of a ledge.
  const found = m.vy <= 0 && floorUnder(env, c, was ? STEP_MAX : 0.02);
  if (found) p.y = under.y;
  const onGround = found || stepped || (m.vy <= 0 && kcc.computedGrounded());
  m.edge = onGround && !found && !stepped;
  c.body.setNextKinematicTranslation(p);

  if (onGround) {
    if (!was) land(env, c, -fall, m.peak - p.y);
    m.airTime = 0;
    m.coyote = COYOTE;
    m.jumped = false;
    m.peak = p.y;
    m.vy = 0;
  } else {
    m.airTime += dt;
    m.coyote = Math.max(0, m.coyote - dt);
    m.peak = Math.max(m.peak, p.y);
  }
  const platform = found ? carrier(under.body) : onGround ? m.platform : null;
  if (!platform) leavePlatform(c);
  m.platform = platform;
  holdOn(c);
  c.grounded = onGround;
  if (c.state === 'ground' || c.state === 'air') c.state = onGround || (!m.jumped && m.airTime < 0.1) ? 'ground' : 'air';
};

/** Far from the player nobody can tell: follow the walkable surface and skip collisions. */
const followGround = (env: Env, c: CharacterImpl, dt: number): void => {
  const m = c.motion, p = c.position;
  const x = p.x + (m.vx + m.push.x) * dt, z = p.z + (m.vz + m.push.y) * dt;
  const floor = env.land.surfaceHeight(x, p.y + 0.5, z) + SKIN;
  let y: number;
  if (floor < p.y - 0.6) {
    m.vy = Math.max(-TERMINAL, m.vy - GRAVITY_DOWN * dt);
    y = Math.max(floor, p.y + m.vy * dt);
    c.grounded = y === floor;
  } else {
    y = damp(p.y, floor, 20, dt);
    m.vy = 0;
    c.grounded = true;
  }
  c.velocity.set((x - p.x) / dt, (y - p.y) / dt, (z - p.z) / dt);
  c.speed = Math.hypot(c.velocity.x, c.velocity.z);
  p.set(x, y, z);
  c.body.setNextKinematicTranslation(p);
  m.peak = y;
  m.floor.set(0, 1, 0);
  m.edge = false;
  m.platform = null;
  if (c.state === 'ground' || c.state === 'air') c.state = c.grounded ? 'ground' : 'air';
};

const footsteps = (env: Env, c: CharacterImpl, dt: number): void => {
  const m = c.motion;
  if (!c.grounded || m.far || c.speed < 0.6) return;
  m.stride += c.speed * dt;
  if (m.stride < (c.speed < 2 ? 0.72 : c.speed < 5 ? 1.15 : 1.5)) return;
  m.stride = 0;
  playSound(env, 'char_step', c.position, c.isPlayer ? 0.5 : 0.25, c.crouching ? 0.75 : 1);
};
