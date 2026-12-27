import type RAPIER from '@dimforge/rapier3d-simd-compat';
import type * as THREE from 'three';
import type { LText } from '../core/i18n';
import type { Entity, GameContext, Vec3Like } from './core';
import type { Character } from './characters';
import type { DistrictId, SurfaceKind } from './world';

export type VehicleClass =
  | 'compact' | 'sedan' | 'sports' | 'classic' | 'pickup' | 'van' | 'truck' | 'bus' | 'buggy' | 'emergency'
  | 'moped' | 'motorcycle' | 'bicycle' | 'boat' | 'jetski' | 'heli';
/** Which physics model drives it. */
export type SimKind = 'car' | 'bike' | 'boat' | 'heli';
export type EngineSound = 'small' | 'four' | 'six' | 'v8' | 'diesel' | 'twostroke' | 'bike' | 'bigbike' | 'electric' | 'outboard' | 'marine' | 'turbine' | 'none';

export interface WheelSpec {
  /** Wheel centre at rest in vehicle space. +x is the LEFT side. y equals radius. */
  x: number; y: number; z: number;
  radius: number;
  width: number;
  steer: boolean;
  drive: boolean;
  handbrake: boolean;
}
export interface SeatSpec {
  /** Hip point in vehicle space. */
  x: number; y: number; z: number;
  /** Where the person stands before getting in. */
  door: { x: number; z: number };
  pose: 'car' | 'moto' | 'bicycle' | 'jetski' | 'boat' | 'stand' | 'heli';
}
/**
 * Static data for one model. ORIGIN: on the ground under the centre of the vehicle at rest
 * (waterline for boats). Faces +Z. All names are invented.
 */
export interface VehicleSpec {
  id: string;
  name: string;
  maker: string;
  class: VehicleClass;
  sim: SimKind;
  /** VehicleModel id. */
  model: string;
  price: number;
  mass: number;
  size: { width: number; height: number; length: number };
  /** Centre of mass in vehicle space. */
  com: { x: number; y: number; z: number };
  engine: { kw: number; torque: number; idle: number; redline: number; sound: EngineSound };
  gears: number[];
  finalDrive: number;
  /** m/s reached on flat asphalt. */
  topSpeed: number;
  brakeG: number;
  steer: { maxDeg: number; highSpeedDeg: number };
  suspension: { travel: number; hz: number; damping: number; antiRoll: number };
  tire: { grip: number; rearBias: number; drift: number };
  aero: { cda: number; down: number };
  wheels: WheelSpec[];
  seats: SeatSpec[];
  health: number;
  colors: number[];
  /** Traffic weight per district. Missing = never spawns there. */
  spawn: Partial<Record<DistrictId, number>>;
  siren?: boolean;
  taxi?: boolean;
  /** Free settings for special sims (boat hull, rotor, trailer, bike lean). */
  extra?: Record<string, number | string | boolean>;
  blurb?: LText;
}

export interface VehicleControls {
  /** -1..1. Negative brakes while rolling forward, then reverses. */
  throttle: number;
  /** 0..1 foot brake without reversing. */
  brake: number;
  /** -1 full left .. +1 full right. */
  steer: number;
  /** 0..1 */
  handbrake: number;
  /** Bikes: -1 lean back (wheelie) .. +1 lean forward. Heli: +1 nose down. */
  pitch: number;
  /** Heli: -1 left .. +1 right. */
  roll: number;
  /** Heli: -1 down .. +1 up. */
  lift: number;
  horn: boolean;
}

export interface WheelState {
  onGround: boolean;
  /** 0 fully extended .. 1 fully compressed. */
  compression: number;
  /** Radians, positive steers left (rotation about +Y). */
  steer: number;
  /** Accumulated roll angle. */
  spin: number;
  /** rad/s */
  omega: number;
  /** 0 = gripping, 1 = fully sliding or spinning. */
  slip: number;
  surface: SurfaceKind;
  point: THREE.Vector3;
  normal: THREE.Vector3;
  /** Burst or missing. */
  flat: boolean;
  detached: boolean;
}

export type VehicleRole = 'player' | 'traffic' | 'parked' | 'police' | 'mission' | 'service';
export interface Vehicle extends Entity {
  readonly kind: 'vehicle';
  readonly spec: VehicleSpec;
  readonly body: RAPIER.RigidBody;
  readonly controls: VehicleControls;
  readonly wheels: WheelState[];
  /** Signed forward speed, m/s. */
  readonly speed: number;
  /** 0..1 of redline. */
  readonly rpm: number;
  /** -1 reverse, 0 neutral, 1.. */
  readonly gear: number;
  readonly heading: number;
  engineOn: boolean;
  role: VehicleRole;
  /** Population code never removes a persistent vehicle. */
  persistent: boolean;
  locked: boolean;
  /** Bought or saved by the player. */
  owned: boolean;
  readonly occupants: (Character | null)[];
  readonly driver: Character | null;
  paint: number;
  lights: 'auto' | 'on' | 'high' | 'off';
  siren: boolean;
  blinker: -1 | 0 | 1;
  readonly braking: boolean;
  readonly airborne: boolean;
  readonly submerged: boolean;
  onFire: boolean;
  wrecked: boolean;
  /** Upgrades 0..3 per part. */
  mods: { engine: number; brakes: number; tires: number; armor: number };
  /** Decorative choices of the workshop. */
  style: { stripe: number | null; rims: number; plate: string; tint: number };
  visual: VehicleVisual | null;
  setPose(pos: Vec3Like, heading: number): void;
  /** Vehicle space to world. */
  toWorld(local: Vec3Like, out: THREE.Vector3): THREE.Vector3;
  toLocal(world: Vec3Like, out: THREE.Vector3): THREE.Vector3;
  freeSeat(): number;
  repair(): void;
  explode(source?: Entity | null): void;
}

export interface SpawnVehicleOptions {
  pos: Vec3Like;
  heading: number;
  paint?: number;
  role?: VehicleRole;
  persistent?: boolean;
  engineOn?: boolean;
  locked?: boolean;
  /** Initial forward speed, m/s. */
  speed?: number;
  tags?: string[];
}
export interface VehicleService {
  spawn(specId: string, opts: SpawnVehicleOptions): Vehicle;
  list(): ReadonlyArray<Vehicle>;
  /** Closest vehicle to pos within radius that passes the filter. */
  nearest(pos: Vec3Like, radius: number, filter?: (v: Vehicle) => boolean): Vehicle | null;
  /** True if nothing blocks a vehicle of this size there. */
  clearAt(pos: Vec3Like, radius: number): boolean;
  spec(id: string): VehicleSpec;
}

/**
 * Physics of one SimKind. The vehicle service owns the body, wheels array and lifecycle and calls the sim
 * each fixed step before the physics step.
 */
export interface VehicleSim {
  fixedUpdate(dt: number): void;
  /** After the physics step. */
  postPhysics?(dt: number): void;
  reset?(): void;
}
export interface VehicleSimFactory {
  id: SimKind;
  /** Extra colliders beyond the default chassis box are added here. */
  create(ctx: GameContext, v: MutableVehicle): VehicleSim;
}
/** What a sim may write. */
export type MutableVehicle = Vehicle & {
  speed: number; rpm: number; gear: number; braking: boolean; airborne: boolean; submerged: boolean; heading: number;
};

/** The look of a vehicle. Built by the vehicle kit from a VehicleModel. */
export interface VehicleVisual {
  readonly root: THREE.Object3D;
  /** Every rendered frame: wheels, steering, lights, blinkers, siren, dirt. */
  update(v: Vehicle, dt: number): void;
  /** Dents the body around a point in vehicle space. depth in metres. */
  dent(local: Vec3Like, dir: Vec3Like, depth: number): void;
  setPaint(color: number): void;
  repair(): void;
  /** Removes a named part (bumper_f, hood, door_l, wheel_0) and returns it for a debris body, or null. */
  detach(part: string): THREE.Object3D | null;
  /** Burnt-out look. */
  char(): void;
  dispose(): void;
}
export interface VehicleModel { id: string; build(spec: VehicleSpec, paint: number): VehicleVisual }
