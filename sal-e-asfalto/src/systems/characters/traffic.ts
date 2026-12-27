import * as THREE from 'three';
import type { Vehicle } from '../../contracts';
import { clamp } from '../../core/math';
import type { CharacterImpl } from './character';
import { burst, playSound, type Env } from './env';
import { goLimp } from './ragdoll';
import { KNOCK_SPEED, RADIUS } from './tuning';

const local = new THREE.Vector3();
const point = new THREE.Vector3();
const vel = new THREE.Vector3();
const out = new THREE.Vector3();

/** Vehicles against people on foot. The capsule has no physical contact with them, so this decides what happens. */
export const resolveTraffic = (env: Env, c: CharacterImpl, dt: number): void => {
  const m = c.motion, now = env.ctx.clock.time;
  for (const v of env.ctx.entities.vehicles()) {
    const reach = v.spec.size.length / 2 + 3;
    const dx = c.position.x - v.position.x, dz = c.position.z - v.position.z;
    if (dx * dx + dz * dz > reach * reach) continue;
    if ((v === m.spare && now < m.spareUntil) || m.platform === v.body || c.boarding?.v === v) continue;
    if (contact(env, c, v, dt)) return;
  }
};

const contact = (env: Env, c: CharacterImpl, v: Vehicle, dt: number): boolean => {
  const { width, length, height } = v.spec.size;
  v.toLocal(c.position, local);
  // Standing on it, or well below it.
  if (local.y > height - 0.3 || local.y < -1.4) return false;
  const cx = clamp(local.x, -width / 2, width / 2), cz = clamp(local.z, -length / 2, length / 2);
  let nx = local.x - cx, nz = local.z - cz, d = Math.hypot(nx, nz);
  if (d > 1e-4) {
    nx /= d;
    nz /= d;
  } else {
    // Already inside the outline: out through the nearest side.
    const px = width / 2 - Math.abs(local.x), pz = length / 2 - Math.abs(local.z);
    nx = px < pz ? Math.sign(local.x) || 1 : 0;
    nz = px < pz ? 0 : Math.sign(local.z) || 1;
    d = -Math.min(px, pz);
  }
  out.set(nx, 0, nz).applyQuaternion(v.quaternion).setY(0).normalize();
  local.set(cx, Math.max(0.5, local.y + 0.8), cz);
  v.toWorld(local, point);
  v.body.velocityAtPoint(point, vel);
  const car = vel.x * out.x + vel.z * out.z;
  const closing = car - (c.velocity.x * out.x + c.velocity.z * out.z);
  const gap = d - RADIUS;
  if (gap > Math.max(0, closing) * dt * 1.5) return false;
  // Running into a parked car is not being hit by one.
  if (closing > KNOCK_SPEED && car > 1.5) {
    knockDown(env, c, v, closing);
    return true;
  }
  const shove = Math.max(car, 0) + Math.max(0, -gap) * 8;
  if (shove > 0) c.motion.push.set(out.x * shove, out.z * shove);
  return false;
};

const knockDown = (env: Env, c: CharacterImpl, v: Vehicle, speed: number): void => {
  c.motion.spare = v;
  c.motion.spareUntil = env.ctx.clock.time + 1.5;
  const velocity = { x: vel.x * 1.1 + out.x * 1.5, y: clamp(speed * 0.25, 1.2, 4.5), z: vel.z * 1.1 + out.z * 1.5 };
  goLimp(env, c, clamp(0.6 + speed * 0.12, 1.2, 3), { velocity });
  burst(env, 'puff', point);
  playSound(env, 'char_thud', point, clamp(speed / 15, 0.4, 1), 0.8);
  c.applyDamage({ amount: (speed - KNOCK_SPEED) * 7 + 4, kind: 'vehicle', source: v, point: point.clone(), dir: vel.clone().normalize() });
};
