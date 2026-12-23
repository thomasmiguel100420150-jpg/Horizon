import type * as THREE from 'three';
import type { Rng } from '../core/rng';
import type { Vec3Like } from './core';
import type { DistrictId, Lot, Point2 } from './world';

/** Procedural surface drawn by the shared city shader. Everything static uses it, so a chunk is only a few draw calls. */
export type SurfacePattern =
  | 'plain' | 'plaster' | 'concrete' | 'brick' | 'block' | 'azulejo' | 'stone' | 'corrugated' | 'metal' | 'wood'
  | 'rooftile' | 'planks' | 'fabric' | 'glass' | 'tiles' | 'gravel' | 'rust' | 'container' | 'foliage' | 'emissive'
  /** Façades: the shader draws a grid of windows, lit at night. */
  | 'win_colonial' | 'win_flat' | 'win_balcony' | 'win_office' | 'win_strip' | 'win_curtain' | 'win_shop' | 'win_house' | 'win_factory';

export interface Mat {
  pattern: SurfacePattern;
  /** sRGB hex. */
  color: number;
  /** Second colour: grout, frames, stripes, shutters. */
  accent?: number;
  /** Pattern cell size multiplier. */
  scale?: number;
  /** Window cell size in metres for win_* patterns. Defaults suit the pattern. */
  cell?: [w: number, h: number];
  rough?: number;
  metal?: number;
  /** Night glow 0..1: share of lit windows, or strength for 'emissive'. */
  glow?: number;
  /** Dirt, stains and salt corrosion 0..1. */
  wear?: number;
}

export interface SignSpec {
  /** Invented names only. */
  text: string;
  sub?: string;
  width: number;
  height: number;
  bg: number;
  fg: number;
  /** 'painted' hand lettering, 'poster' wood type, 'neon' tubes that glow at night, 'plate' plain sans. */
  style: 'painted' | 'poster' | 'neon' | 'plate';
}

/**
 * Collects the static geometry of one chunk. All coordinates are world metres (or relative to the
 * current `at` frame). `lod` 0 is near detail, 1 is the far silhouette: skip anything under about 1.5 m there.
 * Colliders are only kept for lod 0. Headless builds keep colliders and drop geometry.
 */
export interface GeometrySink {
  readonly lod: 0 | 1;
  /** Runs fn with a local frame: origin at pos, local +Z facing `heading`, local +X to its left. */
  at(pos: Vec3Like, heading: number, fn: (s: GeometrySink) => void): void;
  /** Axis-aligned box in the current frame. (x, y, z) is the centre of the BASE. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: Mat, opts?: { rotY?: number; top?: Mat | null; bottom?: boolean; collide?: boolean }): void;
  /** Extruded convex or simple polygon footprint from y0 to y1. `top` null leaves it open. */
  prism(footprint: Point2[], y0: number, y1: number, wall: Mat, top?: Mat | null, opts?: { collide?: boolean }): void;
  quad(a: Vec3Like, b: Vec3Like, c: Vec3Like, d: Vec3Like, mat: Mat, opts?: { doubleSided?: boolean }): void;
  tri(a: Vec3Like, b: Vec3Like, c: Vec3Like, mat: Mat): void;
  cylinder(x: number, y: number, z: number, radius: number, height: number, mat: Mat, opts?: { top?: number; sides?: number; collide?: boolean }): void;
  /** Gabled or hipped roof over a rectangle in the current frame. */
  roof(x: number, y: number, z: number, sx: number, sz: number, height: number, mat: Mat, opts?: { hip?: boolean; overhang?: number; axis?: 'x' | 'z' }): void;
  /** Tube along a path: cables, pipes, railings. */
  tube(path: Vec3Like[], radius: number, mat: Mat, sides?: number): void;
  /** Any geometry with position and normal. */
  mesh(geometry: THREE.BufferGeometry, mat: Mat, matrix?: THREE.Matrix4): void;
  sign(pos: Vec3Like, heading: number, sign: SignSpec): void;
  /** Street lamp, shop glow, window spill: becomes a cheap light pool and, near the player, a real light. */
  lamp(pos: Vec3Like, color: number, radius: number, intensity?: number): void;
  /** Instanced prop from the prop registry, standing on the ground at pos. */
  prop(id: string, pos: Vec3Like, heading?: number, scale?: number): void;
  collideBox(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY?: number): void;
  collideMesh(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): void;
}

export interface ChunkInfo { cx: number; cz: number; minX: number; minZ: number; size: number; lots: Lot[] }

/** How one district looks. Must be deterministic: use only `rng` (seeded per lot or per chunk). */
export interface DistrictStyle {
  district: DistrictId;
  buildLot(lot: Lot, rng: Rng, sink: GeometrySink): void;
  /** Street furniture and details of a chunk: called for chunks that touch the district. */
  dress?(chunk: ChunkInfo, rng: Rng, sink: GeometrySink): void;
}
/** One-off structure (bridge towers, lighthouse, casino). Built with the chunk that contains `pos`. */
export interface Landmark {
  id: string;
  pos: Vec3Like;
  /** Metres. Landmarks above 40 m keep their lod 1 at any distance. */
  radius: number;
  height: number;
  build(sink: GeometrySink, rng: Rng): void;
}

/** Small repeated object: bench, cone, bin, phone booth. Origin on the ground, faces local +Z. */
export interface PropDef {
  id: string;
  build(sink: GeometrySink): void;
  /** Null = no collision. */
  collider: { shape: 'box'; size: [x: number, y: number, z: number] } | { shape: 'cylinder'; radius: number; height: number } | null;
  /** kg. When set, a hard enough hit knocks it loose and it becomes a dynamic body. */
  mass?: number;
  /** Impulse in N·s needed to knock it loose. Default mass * 2. */
  breakImpulse?: number;
  /** Effect when it breaks. */
  onBreak?: 'none' | 'water' | 'sparks' | 'splinters' | 'glass' | 'paper' | 'fruit';
  /** Thin things do not block the camera. */
  thin?: boolean;
  /** Metres. Default 120. */
  drawDistance?: number;
}
export interface PropInstance { index: number; def: PropDef; pos: THREE.Vector3; heading: number; scale: number; hidden: boolean }

export interface CityService {
  readonly chunkSize: number;
  /** Builds everything needed around a point right now (teleports, mission starts, tests). */
  ensure(pos: Vec3Like, radius?: number): void;
  /** Streaming centre. Defaults to the player or the camera. */
  setFocus(pos: Vec3Like): void;
  /** Loaded prop instances near a point. */
  propsNear(pos: Vec3Like, radius: number): PropInstance[];
  /** Hides an instance and removes its collider (it was knocked loose). Comes back when the chunk reloads. */
  detachProp(p: PropInstance): void;
  /** Prop owning a collider, if any. */
  propOf(colliderHandle: number): PropInstance | null;
  /** Builds a prop as a standalone mesh (dynamic debris, carried objects). Null when headless. */
  propMesh(id: string): THREE.Object3D | null;
  /** Building height above ground at a point, 0 if none. */
  roofAt(x: number, z: number): number;
  readonly loading: number;
}
