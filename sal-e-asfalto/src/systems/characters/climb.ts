import * as THREE from 'three';
import { Layer, type RayHit, type Vec3Like } from '../../contracts';
import { headingOf, lerp, smoothstep } from '../../core/math';
import type { CharacterImpl } from './character';
import { CLIMB_MASK, fits, floorBelow, playSound, type Env } from './env';
import { CROUCH_HEIGHT, LEDGE_MAX, RADIUS, SKIN, SPEED, STEP_MAX, VAULT_MAX } from './tuning';

export interface Climb {
  t: number;
  time: number;
  /** Over a thin obstacle and down the other side, as opposed to up onto a ledge. */
  vault: boolean;
  crouch: boolean;
  from: THREE.Vector3;
  over: THREE.Vector3;
  to: THREE.Vector3;
}

const DOWN: Vec3Like = { x: 0, y: -1, z: 0 };
const at = new THREE.Vector3();
/** Stages of getting onto a ledge, as fractions of the climb, and how far below the top the feet are in them. */
export const CATCH = 0.3, ROLL = 0.72;
const HANG = 1.85, PRESS = 0.75;

/** Looks for a wall ahead and, if its top is in reach, starts going over or onto it. `base` is the floor the jump left from. */
export const tryClimb = (env: Env, c: CharacterImpl, dx: number, dz: number, base: number, vault = true): boolean => {
  const p = c.position;
  const opts = { mask: CLIMB_MASK, excludeBody: c.body };
  const reach = RADIUS + 0.45 + Math.min(0.45, c.speed * 0.07);
  let face: RayHit | null = null;
  for (const h of [0.45, 1.05, 1.65]) {
    const hit = env.phys.raycast({ x: p.x, y: p.y + h, z: p.z }, { x: dx, y: 0, z: dz }, reach, opts);
    if (hit && Math.abs(hit.normal.y) < 0.35 && (!face || hit.distance < face.distance - 0.05)) face = hit;
  }
  if (!face || (face.entity?.kind === 'vehicle' && face.entity.velocity.lengthSq() > 1)) return false;
  const flat = Math.hypot(face.normal.x, face.normal.z);
  const nx = face.normal.x / flat, nz = face.normal.z / flat;
  if (-(dx * nx + dz * nz) < 0.5) return false;

  const highest = base - SKIN + LEDGE_MAX + 0.02;
  const fx = face.point.x, fz = face.point.z;
  // A ray that starts inside the wall (distance 0) means the top is out of reach.
  const top = env.phys.raycast({ x: fx - nx * 0.04, y: highest, z: fz - nz * 0.04 }, DOWN, highest - p.y - 0.2, opts);
  if (!top || top.distance < 0.005 || top.normal.y < 0.7) return false;
  const rise = top.point.y - (base - SKIN);
  const y = top.point.y;
  if (rise < STEP_MAX || y - p.y < 0.2) return false;
  if (env.phys.blocked({ x: p.x, y: p.y + 1, z: p.z }, { x: p.x, y: y + 0.3, z: p.z }, { mask: Layer.TERRAIN | Layer.STATIC, excludeBody: c.body })) return false;

  const from = p.clone();
  if (vault && rise <= VAULT_MAX) {
    for (const depth of [0.3, 0.6, 0.9, 1.2]) {
      const bx = fx - nx * depth, bz = fz - nz * depth;
      const under = floorBelow(env, bx, y + 0.2, bz, 0.45, c.body);
      if (under !== null && under > y - 0.25) continue;
      const lx = bx - nx * (RADIUS + 0.08), lz = bz - nz * (RADIUS + 0.08);
      const floor = floorBelow(env, lx, y + 0.2, lz, rise + 3, c.body);
      const to = new THREE.Vector3(lx, floor === null ? p.y : floor + SKIN, lz);
      const over = new THREE.Vector3(fx - nx * depth * 0.5, y + 0.08, fz - nz * depth * 0.5);
      if (!fits(env, c, to, c.appearance.height) || !fits(env, c, over, CROUCH_HEIGHT)) return false;
      return start(env, c, { t: 0, time: 0.48, vault: true, crouch: false, from, over, to }, nx, nz);
    }
  }
  const tx = fx - nx * (RADIUS + 0.1), tz = fz - nz * (RADIUS + 0.1);
  const to = new THREE.Vector3(tx, (floorBelow(env, tx, y + 0.35, tz, 0.7, c.body) ?? y) + SKIN, tz);
  const crouch = !fits(env, c, to, c.appearance.height);
  if (crouch && !fits(env, c, to, CROUCH_HEIGHT)) return false;
  const over = new THREE.Vector3(fx + nx * (RADIUS + 0.02), y + 0.02, fz + nz * (RADIUS + 0.02));
  return start(env, c, { t: 0, time: 0.4 + rise * 0.24, vault: false, crouch, from, over, to }, nx, nz);
};

const start = (env: Env, c: CharacterImpl, k: Climb, nx: number, nz: number): boolean => {
  const m = c.motion;
  c.climbing = k;
  c.state = 'climb';
  c.grounded = false;
  c.gesture = null;
  c.collider.setEnabled(false);
  c.setHeading(headingOf(-nx, -nz));
  m.takeoffSpeed = Math.hypot(m.vx, m.vz);
  m.vx = m.vz = m.vy = 0;
  m.push.set(0, 0);
  m.platform = null;
  m.jumped = false;
  playSound(env, 'char_step', c.position, 0.7, 0.8);
  return true;
};

export const stepClimb = (c: CharacterImpl, dt: number): void => {
  const k = c.climbing!, p = c.position, t = (k.t = Math.min(1, k.t + dt / k.time));
  at.copy(p);
  if (k.vault) {
    const u = t < 0.5 ? t * 2 : t * 2 - 1;
    const a = t < 0.5 ? k.from : k.over, b = t < 0.5 ? k.over : k.to;
    p.set(lerp(a.x, b.x, u), lerp(a.y, b.y, t < 0.5 ? 1 - (1 - u) ** 2 : u * u), lerp(a.z, b.z, u));
  } else {
    // Catch the edge with the arms stretched, press up until the hips clear it, then roll onto the top.
    const hang = Math.max(k.from.y, k.over.y - HANG), press = Math.max(k.from.y, k.over.y - PRESS);
    if (t < CATCH) {
      const u = smoothstep(0, 1, t / CATCH);
      p.set(lerp(k.from.x, k.over.x, u), lerp(k.from.y, hang, u), lerp(k.from.z, k.over.z, u));
    } else if (t < ROLL) p.set(k.over.x, lerp(hang, press, smoothstep(0, 1, (t - CATCH) / (ROLL - CATCH))), k.over.z);
    else {
      const u = (t - ROLL) / (1 - ROLL), s = smoothstep(0, 1, u);
      p.set(lerp(k.over.x, k.to.x, s), lerp(press, k.to.y, Math.min(1, u * 1.8)), lerp(k.over.z, k.to.z, s));
    }
  }
  c.velocity.subVectors(p, at).divideScalar(dt);
  c.speed = Math.hypot(c.velocity.x, c.velocity.z);
  c.body.setNextKinematicTranslation(p);
  if (t < 1) return;

  const m = c.motion;
  c.climbing = null;
  c.collider.setEnabled(true);
  if (k.crouch) { c.crouching = true; c.resize(); }
  c.state = 'ground';
  c.grounded = true;
  m.floor.set(0, 1, 0);
  m.edge = false;
  m.airTime = 0;
  m.peak = p.y;
  if (k.vault) {
    const keep = Math.max(SPEED.walk, m.takeoffSpeed * 0.7);
    m.vx = Math.sin(c.heading) * keep;
    m.vz = Math.cos(c.heading) * keep;
  }
};
