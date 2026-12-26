import type RAPIER from '@dimforge/rapier3d-simd-compat';
import { Groups, Layer, Mask, groups, type FxKind, type GameContext, type PhysicsService, type QuatLike, type Vec3Like, type WorldService } from '../../contracts';
import type { Rng } from '../../core/rng';
import type { CharacterImpl } from './character';
import { RADIUS, SKIN } from './tuning';

const IDENTITY: QuatLike = { x: 0, y: 0, z: 0, w: 1 };
const DOWN: Vec3Like = { x: 0, y: -1, z: 0 };
/** What a person's movement and clearance checks collide with. */
export const QUERY_GROUPS = Groups.CHARACTER;
/**
 * The capsule itself makes no contact with vehicles: a car must never be stopped by a person as by a wall.
 * Hits are resolved in traffic.ts. Queries still see vehicles, so parked cars block the way.
 */
export const BODY_GROUPS = groups(Layer.CHARACTER, Groups.CHARACTER & 0xffff & ~Layer.VEHICLE);
/** Surfaces that can be climbed or vaulted. */
export const CLIMB_MASK = Layer.TERRAIN | Layer.STATIC | Layer.THIN | Layer.VEHICLE;

/** Everything the movement code needs, built once per game. */
export interface Env {
  ctx: GameContext;
  phys: PhysicsService;
  R: typeof RAPIER;
  world: RAPIER.World;
  land: WorldService;
  rng: Rng;
  kcc: RAPIER.KinematicCharacterController;
  /** Reused outputs of the character controller. */
  hit: RAPIER.CharacterCollision;
  moved: { x: number; y: number; z: number };
  want: { x: number; y: number; z: number };
  list: CharacterImpl[];
}

/** Sea surface height where there is water to swim in, otherwise -Infinity. */
export const waterLevel = (env: Env, x: number, z: number): number =>
  env.land.isWater(x, z) ? env.ctx.tryGet('water')?.height(x, z) ?? 0 : -Infinity;

/** Top of the first solid surface below (x, y, z), or null. */
export const floorBelow = (env: Env, x: number, y: number, z: number, depth: number, exclude?: RAPIER.RigidBody): number | null =>
  env.phys.raycast({ x, y, z }, DOWN, depth, { mask: Mask.SOLID, excludeBody: exclude })?.point.y ?? null;

const shapes = new Map<number, RAPIER.Capsule>();
const capsuleOf = (env: Env, height: number): RAPIER.Capsule => {
  const key = Math.round(height * 100);
  let s = shapes.get(key);
  if (!s) shapes.set(key, (s = new env.R.Capsule(Math.max(0.05, height / 2 - RADIUS), RADIUS - 0.02)));
  return s;
};
const probe = { x: 0, y: 0, z: 0 };
/** True when a person of this height can be with their feet at `feet` without touching anything solid. */
export const fits = (env: Env, c: CharacterImpl, feet: Vec3Like, height: number): boolean => {
  probe.x = feet.x; probe.y = feet.y + height / 2 + SKIN; probe.z = feet.z;
  return env.world.intersectionWithShape(probe, IDENTITY, capsuleOf(env, height), env.R.QueryFilterFlags.EXCLUDE_SENSORS, QUERY_GROUPS, c.collider) === null;
};

export const playSound = (env: Env, id: string, at: Vec3Like, volume = 1, pitch = 1): void =>
  env.ctx.tryGet('audio')?.play(id, { at, volume, pitch });
export const burst = (env: Env, kind: FxKind, at: Vec3Like, scale = 1): void => env.ctx.tryGet('fx')?.burst(kind, at, { scale });
