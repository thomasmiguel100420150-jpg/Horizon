import type { DamageInfo, DamageKind } from '../../contracts';
import { clamp } from '../../core/math';
import { cancelBoarding } from './boarding';
import type { CharacterImpl } from './character';
import { burst, playSound, type Env } from './env';
import { goLimp } from './ragdoll';
import { FALL_DAMAGE, FALL_RAGDOLL, FALL_SAFE, REGEN_CAP, REGEN_DELAY, REGEN_PER_SECOND } from './tuning';

/** A vest stops what is aimed at you, not the ground or a bumper. */
const ARMOURED = new Set<DamageKind>(['bullet', 'melee', 'explosion']);
const SOAK = 0.75;

export const damage = (env: Env, c: CharacterImpl, info: DamageInfo): void => {
  if (!c.alive || c.invulnerable || !(info.amount > 0)) return;
  let amount = info.amount;
  if (c.armor > 0 && ARMOURED.has(info.kind)) {
    const soaked = Math.min(c.armor, amount * SOAK);
    c.armor -= soaked;
    amount -= soaked;
  }
  c.health = Math.max(0, c.health - amount);
  c.lastHurt = env.ctx.clock.time;
  const behind = info.dir && info.dir.x * Math.sin(c.heading) + info.dir.z * Math.cos(c.heading) > 0;
  c.visual?.pulse(behind ? 'hit_b' : 'hit_f', clamp(amount / 30, 0.4, 1));
  if (c.health <= 0) return die(env, c, info);
  env.ctx.events.emit('entity:damaged', { entity: c, info });
  if (info.kind === 'explosion') goLimp(env, c, 1.6, { impulse: push(info, 200 + info.amount * 6) });
  else if (info.kind === 'melee' && info.dir) {
    const stagger = Math.min(3, (info.impulse ?? 60) / 60);
    c.motion.push.set(info.dir.x * stagger, info.dir.z * stagger);
  }
};

/** The hit's push in N·s, along its direction, or straight up when it has none. */
const push = (info: DamageInfo, fallback: number): { x: number; y: number; z: number } => {
  const j = Math.min(900, info.impulse ?? fallback);
  const d = info.dir;
  return d ? { x: d.x * j, y: Math.max(0.35, d.y) * j, z: d.z * j } : { x: 0, y: j, z: 0 };
};

const die = (env: Env, c: CharacterImpl, info: DamageInfo): void => {
  c.alive = false;
  c.gesture = null;
  c.speech = null;
  c.intent.moveX = c.intent.moveZ = 0;
  c.intent.jump = c.intent.fire = c.intent.aim = false;
  cancelBoarding(c);
  // At the wheel they slump in the seat; anywhere else they go down and stay down.
  if (c.vehicle) c.state = 'dead';
  else goLimp(env, c, 0, info.impulse ? { impulse: push(info, 0) } : {});
  burst(env, 'puff', c.position);
  playSound(env, 'char_thud', c.position, 0.6);
  env.ctx.events.emit('entity:damaged', { entity: c, info });
  env.ctx.events.emit('entity:died', { entity: c, info });
};

/** Touching the ground again after `drop` metres at `speed` m/s. */
export const land = (env: Env, c: CharacterImpl, speed: number, drop: number): void => {
  if (speed > 3) {
    env.ctx.events.emit('character:landed', { character: c, speed });
    c.visual?.pulse('land', clamp(speed / 10, 0.3, 1));
    playSound(env, 'char_thud', c.position, clamp(speed / 16, 0.15, 0.9), 1.3);
  }
  if (speed > 7) burst(env, 'dust', c.position, clamp(speed / 12, 0.5, 1.4));
  if (drop <= FALL_SAFE) return;
  if (drop > FALL_RAGDOLL) goLimp(env, c, 1.4);
  c.applyDamage({ amount: (drop - FALL_SAFE) * FALL_DAMAGE, kind: 'fall' });
};

export const heal = (c: CharacterImpl, hp: number): void => {
  if (c.alive && hp > 0) c.health = Math.min(c.maxHealth, c.health + hp);
};

export const revive = (c: CharacterImpl, hp = c.maxHealth): void => {
  c.health = clamp(hp, 1, c.maxHealth);
  if (c.alive) return;
  c.alive = true;
  if (c.vehicle) c.state = 'vehicle';
  else if (c.limp) {
    c.state = 'ragdoll';
    c.limp.until = 0;
  } else c.state = 'ground';
};

/** The player shakes off light injuries by keeping out of trouble. */
export const recover = (env: Env, c: CharacterImpl, dt: number): void => {
  if (!c.isPlayer || !c.alive || c.health >= REGEN_CAP || env.ctx.clock.time - c.lastHurt < REGEN_DELAY) return;
  c.health = Math.min(REGEN_CAP, c.health + REGEN_PER_SECOND * dt);
};
