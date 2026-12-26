import { clamp, damp, headingOf, turnTowards } from '../../core/math';
import type { CharacterImpl } from './character';
import { tryClimb } from './climb';
import { QUERY_GROUPS, burst, playSound, waterLevel, type Env } from './env';
import { FLOAT_DEPTH, SKIN, SPEED, SPRINT_SECONDS, SWIM_OUT } from './tuning';

export const startSwim = (env: Env, c: CharacterImpl): void => {
  const m = c.motion, hit = Math.max(0, -c.velocity.y);
  c.state = 'swim';
  c.grounded = false;
  c.gesture = null;
  if (c.crouching) { c.crouching = false; c.resize(); }
  m.jumped = false;
  m.platform = null;
  m.vy = Math.max(m.vy, -7) * 0.5;
  m.peak = c.position.y;
  const at = { x: c.position.x, y: waterLevel(env, c.position.x, c.position.z), z: c.position.z };
  burst(env, 'splash', at, 0.6 + Math.min(1.4, hit / 8));
  playSound(env, 'char_splash', at, clamp(hit / 8, 0.35, 1));
};

export const swim = (env: Env, c: CharacterImpl, dt: number): void => {
  const p = c.position, m = c.motion, i = c.intent;
  const level = waterLevel(env, p.x, p.z);
  // Decks do not count: swimming under a pier must not lift anyone onto it.
  const bed = env.land.groundHeight(p.x, p.z);
  if (level - bed < SWIM_OUT) {
    c.state = 'ground';
    c.grounded = true;
    m.floor.set(0, 1, 0);
    m.edge = false;
    p.y = Math.max(p.y, bed + SKIN);
    m.vy = 0;
    m.peak = p.y;
    c.body.setNextKinematicTranslation(p);
    return;
  }
  const raw = Math.hypot(i.moveX, i.moveZ), len = Math.min(1, raw);
  const dx = raw > 1e-4 ? i.moveX / raw : 0, dz = raw > 1e-4 ? i.moveZ / raw : 0;
  if (i.jump) {
    const fx = len > 0.1 ? dx : Math.sin(c.heading), fz = len > 0.1 ? dz : Math.cos(c.heading);
    if (tryClimb(env, c, fx, fz, level - 1.1 + SKIN, false)) return;
  }
  const fast = i.pace === 2 && len > 0.1 && c.stamina > 0 && !m.winded;
  if (fast) {
    c.stamina = Math.max(0, c.stamina - dt / (SPRINT_SECONDS * 0.8));
    if (c.stamina === 0) m.winded = true;
  } else {
    c.stamina = Math.min(1, c.stamina + dt / 14);
    if (c.stamina > 0.3) m.winded = false;
  }
  const speed = (fast ? SPEED.swimFast : SPEED.swim) * len;
  m.vx = damp(m.vx, dx * speed, 3, dt);
  m.vz = damp(m.vz, dz * speed, 3, dt);
  if (len > 0.1) c.setHeading(turnTowards(c.heading, headingOf(dx, dz), 4.5 * dt));
  // Buoyancy: a damped spring towards floating height.
  m.vy += ((level - FLOAT_DEPTH - p.y) * 18 - m.vy * 6) * dt;

  env.want.x = (m.vx + m.push.x) * dt;
  env.want.y = m.vy * dt;
  env.want.z = (m.vz + m.push.y) * dt;
  env.kcc.computeColliderMovement(c.collider, env.want, env.R.QueryFilterFlags.EXCLUDE_SENSORS, QUERY_GROUPS);
  const move = env.kcc.computedMovement(env.moved);
  p.x += move.x; p.y += move.y; p.z += move.z;
  c.velocity.set(move.x / dt, move.y / dt, move.z / dt);
  c.speed = Math.hypot(c.velocity.x, c.velocity.z);
  c.body.setNextKinematicTranslation(p);
  m.push.multiplyScalar(Math.exp(-10 * dt));
  m.peak = p.y;
  m.stride += c.speed * dt;
  if (m.stride > 1.3) {
    m.stride = 0;
    const at = { x: p.x, y: level, z: p.z };
    burst(env, 'splash', at, fast ? 0.45 : 0.25);
    playSound(env, 'char_splash', at, fast ? 0.3 : 0.18, 1.3);
  }
};
