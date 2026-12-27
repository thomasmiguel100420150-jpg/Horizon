import type RAPIER from '@dimforge/rapier3d-simd-compat';
import type * as THREE from 'three';
import type { Entity, QuatLike, Vec3Like } from './core';

/** Collision membership bits. */
export const Layer = {
  TERRAIN: 1 << 0, // ground, roads, bridges
  STATIC: 1 << 1, // buildings, walls, fixed props
  VEHICLE: 1 << 2,
  CHARACTER: 1 << 3,
  PROP: 1 << 4, // loose dynamic props
  RAGDOLL: 1 << 5,
  SENSOR: 1 << 6,
  PROJECTILE: 1 << 7,
  BOUNDS: 1 << 8, // invisible world limits: stop vehicles and people, ignored by camera and bullets
  THIN: 1 << 9, // posts, railings, fences: ignored by the camera
  ALL: 0xffff,
} as const;

/** Rapier interaction groups from membership and filter bits. */
export const groups = (member: number, filter: number): number => (((member & 0xffff) << 16) | (filter & 0xffff)) >>> 0;

const L = Layer;
export const Groups = {
  TERRAIN: groups(L.TERRAIN, L.ALL),
  STATIC: groups(L.STATIC, L.ALL),
  THIN: groups(L.THIN, L.ALL),
  VEHICLE: groups(L.VEHICLE, L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.CHARACTER | L.PROP | L.RAGDOLL | L.BOUNDS | L.PROJECTILE | L.SENSOR),
  CHARACTER: groups(L.CHARACTER, L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.CHARACTER | L.PROP | L.BOUNDS | L.PROJECTILE | L.SENSOR),
  PROP: groups(L.PROP, L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.CHARACTER | L.PROP | L.RAGDOLL | L.PROJECTILE),
  RAGDOLL: groups(L.RAGDOLL, L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.PROP),
  SENSOR: groups(L.SENSOR, L.VEHICLE | L.CHARACTER),
  PROJECTILE: groups(L.PROJECTILE, L.TERRAIN | L.STATIC | L.VEHICLE | L.CHARACTER | L.PROP),
  BOUNDS: groups(L.BOUNDS, L.VEHICLE | L.CHARACTER),
} as const;

/** Masks for queries (`opts.mask`). */
export const Mask = {
  GROUND: L.TERRAIN | L.STATIC,
  SOLID: L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.PROP,
  SIGHT: L.TERRAIN | L.STATIC | L.VEHICLE,
  BULLET: L.TERRAIN | L.STATIC | L.THIN | L.VEHICLE | L.CHARACTER | L.PROP | L.RAGDOLL,
  CAMERA: L.TERRAIN | L.STATIC,
  WHEEL: L.TERRAIN | L.STATIC,
} as const;

export interface RayHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  distance: number;
  collider: RAPIER.Collider;
  entity: Entity | null;
}
export interface QueryOptions {
  /** Layer bits to hit. Default Mask.SOLID. */
  mask?: number;
  excludeBody?: RAPIER.RigidBody | null;
  excludeCollider?: RAPIER.Collider | null;
  filter?: (c: RAPIER.Collider) => boolean;
  /** If true a ray starting inside a shape hits at distance 0. Default true. */
  solid?: boolean;
}

export interface Impact {
  colliderA: RAPIER.Collider;
  colliderB: RAPIER.Collider;
  entityA: Entity | null;
  entityB: Entity | null;
  /** Approximate N·s during this step. Divide by mass for the speed change in m/s. */
  impulse: number;
  point: THREE.Vector3;
  /** Points from A to B. */
  normal: THREE.Vector3;
}

export interface PhysicsService {
  readonly R: typeof RAPIER;
  readonly world: RAPIER.World;
  /** Body whose pose is copied (interpolated) onto object3d every frame until unbound. */
  bind(body: RAPIER.RigidBody, object3d: THREE.Object3D): void;
  unbind(body: RAPIER.RigidBody): void;
  /** Moves a body without a visual smear between the old and the new place. Also zeroes velocity unless keepVelocity. */
  teleport(body: RAPIER.RigidBody, pos: Vec3Like, rot?: QuatLike, keepVelocity?: boolean): void;

  /** Which entity owns a collider. Needed for hits, impacts and `entityOf`. */
  link(collider: RAPIER.Collider, entity: Entity): void;
  entityOf(collider: RAPIER.Collider | number): Entity | null;

  /** Static world geometry. Returned collider can be removed with removeCollider. */
  addBox(center: Vec3Like, halfExtents: Vec3Like, rot?: QuatLike, opts?: StaticOptions): RAPIER.Collider;
  addCylinder(center: Vec3Like, halfHeight: number, radius: number, opts?: StaticOptions): RAPIER.Collider;
  addTrimesh(vertices: Float32Array, indices: Uint32Array, opts?: StaticOptions): RAPIER.Collider;
  removeCollider(c: RAPIER.Collider): void;
  removeBody(b: RAPIER.RigidBody): void;

  raycast(origin: Vec3Like, dir: Vec3Like, maxDist: number, opts?: QueryOptions): RayHit | null;
  /** Fast yes/no line of sight between two points. */
  blocked(from: Vec3Like, to: Vec3Like, opts?: QueryOptions): boolean;
  sphereCast(origin: Vec3Like, radius: number, dir: Vec3Like, maxDist: number, opts?: QueryOptions): RayHit | null;
  overlapSphere(center: Vec3Like, radius: number, opts?: QueryOptions): RAPIER.Collider[];
  overlapBox(center: Vec3Like, halfExtents: Vec3Like, rot?: QuatLike, opts?: QueryOptions): RAPIER.Collider[];

  /** Pushes dynamic bodies away and returns the entities touched with falloff 0..1. Deals no damage. */
  pushSphere(center: Vec3Like, radius: number, impulse: number, upward?: number): Array<{ entity: Entity; falloff: number }>;

  /** Report contacts of this collider above `minForce` newtons through onImpact. */
  watchImpacts(collider: RAPIER.Collider, minForce: number): void;
  onImpact(fn: (i: Impact) => void): () => void;
  /** `collider` must be a sensor. Fires when another collider enters or leaves. */
  onSensor(collider: RAPIER.Collider, fn: (other: RAPIER.Collider, entered: boolean) => void): () => void;
  readonly stats: { bodies: number; colliders: number; stepMs: number };
}
export interface StaticOptions {
  groups?: number;
  friction?: number;
  restitution?: number;
  /** Put the collider on this body in place of the shared static body. */
  body?: RAPIER.RigidBody;
}
