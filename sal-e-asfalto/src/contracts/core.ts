import type * as THREE from 'three';
import type { EventBus } from '../core/events';
import type { Rng } from '../core/rng';
import type { Services, ServiceKey } from './services';
import type { Vehicle } from './vehicles';
import type { Character } from './characters';

/** Simulation step in seconds. fixedUpdate always receives exactly this. */
export const FIXED_DT = 1 / 60;

export type Vec3Like = { x: number; y: number; z: number };
export type QuatLike = { x: number; y: number; z: number; w: number };

export type FlowState = 'boot' | 'title' | 'playing' | 'paused' | 'cutscene' | 'down' | 'busted';
export interface FlowController {
  readonly state: FlowState;
  /** playing or cutscene: the simulation runs. In 'title' it also runs (attract mode) but the player has no control. */
  readonly simulating: boolean;
  to(next: FlowState): void;
}

export interface GameClock {
  /** Fixed steps since boot. */
  readonly tick: number;
  /** Simulated seconds since boot. */
  readonly time: number;
  /** Unscaled seconds of the last rendered frame (keeps running while paused). */
  readonly realDt: number;
  /** Unscaled seconds since boot. */
  readonly realTime: number;
  /** 1 = normal. Slow motion uses < 1. Never set 0: use flow.to('paused'). */
  timeScale: number;
  readonly paused: boolean;
}

export type Faction = 'player' | 'civilian' | 'police' | 'crabs' | 'firma' | 'ally' | 'neutral';
export type EntityKind = 'character' | 'vehicle' | 'prop' | 'pickup' | 'projectile' | 'animal';

export type DamageKind = 'bullet' | 'melee' | 'explosion' | 'vehicle' | 'fall' | 'fire' | 'drown' | 'script';
export interface DamageInfo {
  /** Hit points. Characters have 100, cars about 1000. */
  amount: number;
  kind: DamageKind;
  source?: Entity | null;
  weapon?: string;
  /** World hit point and travel direction of the hit. */
  point?: THREE.Vector3;
  dir?: THREE.Vector3;
  /** Physical push in N·s. */
  impulse?: number;
  headshot?: boolean;
}

/** Anything alive in the world that other systems can find, hit or remove. */
export interface Entity {
  readonly id: number;
  readonly kind: EntityKind;
  readonly tags: Set<string>;
  faction: Faction;
  alive: boolean;
  /** Simulation pose (not interpolated). Live references: read, copy, never write. */
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  readonly velocity: THREE.Vector3;
  /** Visual root, already in the scene and interpolated. Null when headless. */
  readonly object3d: THREE.Object3D | null;
  health: number;
  maxHealth: number;
  applyDamage(info: DamageInfo): void;
  /** Removes physics, visuals and registry entry. Safe to call twice. */
  dispose(): void;
}

export interface EntityRegistry {
  allocId(): number;
  add(e: Entity): void;
  remove(e: Entity): void;
  get(id: number): Entity | undefined;
  all(): ReadonlyArray<Entity>;
  vehicles(): ReadonlyArray<Vehicle>;
  characters(): ReadonlyArray<Character>;
  /** Entities whose position is within radius (horizontal distance). Fresh array unless `out` is given. */
  near(pos: Vec3Like, radius: number, kind?: EntityKind, out?: Entity[]): Entity[];
}

export interface GameContext {
  /** True in Node tests: no DOM, no WebGL, no audio. Every system must still simulate. */
  readonly headless: boolean;
  /** True when a test drives the loop by hand (?test=1 or Node). */
  readonly testMode: boolean;
  readonly scene: THREE.Scene;
  readonly events: EventBus;
  readonly rng: Rng;
  readonly entities: EntityRegistry;
  readonly clock: GameClock;
  readonly flow: FlowController;
  readonly params: URLSearchParams;
  /** Throws if nobody provides it. Call in init or later, never at import time. */
  get<K extends ServiceKey>(key: K): Services[K];
  tryGet<K extends ServiceKey>(key: K): Services[K] | undefined;
  provide<K extends ServiceKey>(key: K, impl: Services[K]): void;
  /** Logs an error once per `where` and counts it. Tests fail if any were reported. */
  reportError(err: unknown, where: string): void;
}

/**
 * One feature. Files at src/systems/<name>/index.ts and src/content/<name>/index.ts that
 * `export default` a GameSystem (or an array) are found and loaded automatically.
 */
export interface GameSystem {
  readonly id: string;
  /** Update order, lower first. See ORDER. */
  readonly order?: number;
  readonly provides?: ServiceKey[];
  /** Must exist before init. If one is missing this system is skipped and an error is reported. */
  readonly requires?: ServiceKey[];
  /** Initialise after these when they exist, but work without them (use ctx.tryGet). */
  readonly uses?: ServiceKey[];
  init?(ctx: GameContext): void | Promise<void>;
  /** After every system finished init, in update order. */
  ready?(ctx: GameContext): void | Promise<void>;
  /** Fixed step, before the physics step. dt is always FIXED_DT. Not called while paused. */
  fixedUpdate?(ctx: GameContext, dt: number): void;
  /** Fixed step, after the physics step: read new body poses here. */
  postPhysics?(ctx: GameContext, dt: number): void;
  /** Once per rendered frame. dt is simulated seconds (0 while paused). alpha blends the last two fixed steps. */
  update?(ctx: GameContext, dt: number, alpha: number): void;
  /** After every update: camera first, then UI, audio listener and so on. */
  lateUpdate?(ctx: GameContext, dt: number, alpha: number): void;
  dispose?(ctx: GameContext): void;
}

export const ORDER = {
  TIME: 0,
  INPUT: 10,
  MISSIONS: 20,
  AI: 30,
  PLAYER: 40,
  VEHICLES: 50,
  CHARACTERS: 60,
  COMBAT: 70,
  WORLD: 80,
  PROPS: 90,
  CAMERA: 200,
  FX: 220,
  AUDIO: 240,
  UI: 300,
} as const;
