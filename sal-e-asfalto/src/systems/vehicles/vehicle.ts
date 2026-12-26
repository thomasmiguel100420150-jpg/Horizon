import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import {
  vehicleSims, type Character, type DamageInfo, type Entity, type Faction, type GameContext, type MutableVehicle,
  type SpawnVehicleOptions, type Vec3Like, type VehicleControls, type VehicleRole, type VehicleSim, type VehicleSpec,
  type VehicleVisual, type WheelState,
} from '../../contracts';
import { headingOfQuat } from '../../core/math';
import type { Rng } from '../../core/rng';
import { createChassis } from './chassis';
import { createVisual } from './boxcar';
import { applyDamage, explode, stopEmitters, takeImpact, updateCondition, type Emitters } from './damage';
import { groundPose } from './pose';

/** What a vehicle needs from the system that owns it. */
export interface VehicleHost {
  readonly ctx: GameContext;
  readonly rng: Rng;
  forget(v: VehicleEntity): void;
  /** A wheel torn off by an explosion becomes a loose prop. */
  throwWheel(v: VehicleEntity, index: number): void;
}

const GRAVITY = 9.81;
const Q = new THREE.Quaternion();
const FWD = new THREE.Vector3();

export class VehicleEntity implements MutableVehicle {
  readonly kind = 'vehicle' as const;
  readonly id: number;
  readonly tags: Set<string>;
  faction: Faction = 'neutral';
  alive = true;
  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  readonly velocity = new THREE.Vector3();
  object3d: THREE.Object3D | null = null;
  health: number;
  maxHealth: number;

  readonly body: RAPIER.RigidBody;
  readonly colliders: RAPIER.Collider[];
  readonly controls: VehicleControls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, pitch: 0, roll: 0, lift: 0, horn: false };
  readonly wheels: WheelState[];
  speed = 0;
  rpm = 0;
  gear = 0;
  heading = 0;
  engineOn: boolean;
  role: VehicleRole;
  persistent: boolean;
  locked: boolean;
  owned = false;
  readonly occupants: (Character | null)[];
  lights: 'auto' | 'on' | 'high' | 'off' = 'auto';
  siren = false;
  blinker: -1 | 0 | 1 = 0;
  braking = false;
  airborne = false;
  submerged = false;
  onFire = false;
  wrecked = false;
  mods = { engine: 0, brakes: 0, tires: 0, armor: 0 };
  style: { stripe: number | null; rims: number; plate: string; tint: number };
  visual: VehicleVisual | null = null;
  sim: VehicleSim | null = null;

  /** Damage state, written by damage.ts. */
  fuse = 0;
  burnLeft = 0;
  lastAttacker: Entity | null = null;
  readonly emitters: Emitters = {};

  /** Contacts of the current crash, filled by the impact listener. */
  readonly hit = { now: false, steps: 0, dv: 0, impulse: 0, other: null as Entity | null, point: new THREE.Vector3(), normal: new THREE.Vector3() };
  private readonly preVelocity = new THREE.Vector3();
  private readonly preAccel = new THREE.Vector3(0, -GRAVITY, 0);
  private lastDriver: Character | null = null;
  private restTime = 0;
  private color: number;

  constructor(private readonly host: VehicleHost, readonly spec: VehicleSpec, opts: SpawnVehicleOptions) {
    const { ctx, rng } = host;
    const physics = ctx.get('physics');
    this.id = ctx.entities.allocId();
    this.tags = new Set(opts.tags);
    this.health = this.maxHealth = spec.health;
    this.role = opts.role ?? 'parked';
    this.persistent = opts.persistent ?? false;
    this.locked = opts.locked ?? false;
    this.engineOn = opts.engineOn ?? (opts.speed ?? 0) !== 0;
    this.color = opts.paint ?? rng.pick(spec.colors);
    this.style = { stripe: null, rims: 0, plate: `SM${rng.pick([...'ABCDEFGHJKLMNPRSTUVXZ'])}-${rng.int(1000, 9999)}`, tint: 0 };
    this.occupants = Array.from({ length: spec.seats.length }, () => null);
    this.wheels = spec.wheels.map(() => ({
      onGround: true, compression: 0.5, steer: 0, spin: 0, omega: 0, slip: 0, surface: 'asphalt' as const,
      point: new THREE.Vector3(), normal: new THREE.Vector3(0, 1, 0), flat: false, detached: false,
    }));

    const at = { x: opts.pos.x, y: groundPose(ctx.get('world'), spec, opts.pos, opts.heading, Q), z: opts.pos.z };
    const chassis = createChassis(physics, spec, at, Q);
    this.body = chassis.body;
    this.colliders = chassis.colliders;
    for (const c of this.colliders) {
      physics.link(c, this);
      // Newtons: about half a metre per second of speed change in one step.
      physics.watchImpacts(c, spec.mass * 30);
    }
    this.position.set(at.x, at.y, at.z);
    this.quaternion.copy(Q);
    this.heading = opts.heading;

    if (!ctx.headless) {
      this.visual = createVisual(ctx, spec, this.color);
      this.object3d = this.visual.root;
      ctx.scene.add(this.object3d);
      physics.bind(this.body, this.object3d);
    }
    const factory = vehicleSims.tryGet(spec.sim);
    if (factory) this.sim = factory.create(ctx, this);
    else console.warn(`[vehicles] no "${spec.sim}" simulation registered: ${spec.id} only rests on its body`);
    if (opts.speed) {
      this.forward(FWD);
      this.body.setLinvel({ x: FWD.x * opts.speed, y: FWD.y * opts.speed, z: FWD.z * opts.speed }, true);
      this.velocity.copy(FWD).multiplyScalar(opts.speed);
      this.speed = opts.speed;
    }
    ctx.entities.add(this);
  }

  get driver(): Character | null { return this.occupants[0] ?? null; }
  get paint(): number { return this.color; }
  set paint(c: number) { this.color = c; this.visual?.setPaint(c); }

  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(0, 0, 1).applyQuaternion(this.quaternion); }
  toWorld(local: Vec3Like, out: THREE.Vector3): THREE.Vector3 {
    return out.set(local.x, local.y, local.z).applyQuaternion(this.quaternion).add(this.position);
  }
  toLocal(world: Vec3Like, out: THREE.Vector3): THREE.Vector3 {
    return out.set(world.x, world.y, world.z).sub(this.position).applyQuaternion(Q.copy(this.quaternion).invert());
  }
  freeSeat(): number { return this.occupants.indexOf(null); }

  setPose(pos: Vec3Like, heading: number): void {
    if (!this.alive) return;
    const { ctx } = this.host;
    const at = { x: pos.x, y: groundPose(ctx.get('world'), this.spec, pos, heading, Q), z: pos.z };
    ctx.get('physics').teleport(this.body, at, Q);
    this.body.wakeUp();
    this.position.set(at.x, at.y, at.z);
    this.quaternion.copy(Q);
    this.velocity.set(0, 0, 0);
    this.speed = 0;
    this.heading = heading;
    this.restTime = 0;
    this.hit.steps = 0;
    this.hit.now = false;
    this.hit.dv = 0;
    this.sim?.reset?.();
  }

  applyDamage(info: DamageInfo): void { if (this.alive) applyDamage(this, info, this.host); }
  explode(source: Entity | null = null): void { if (this.alive) explode(this, source, this.host); }
  throwWheel(index: number): void { this.host.throwWheel(this, index); }

  repair(): void {
    if (!this.alive) return;
    this.health = this.maxHealth;
    this.onFire = false;
    this.wrecked = false;
    this.fuse = this.burnLeft = 0;
    this.lastAttacker = null;
    this.engineOn = this.driver !== null;
    for (const w of this.wheels) { w.flat = false; w.detached = false; }
    stopEmitters(this);
    this.visual?.repair();
    this.body.wakeUp();
  }

  dispose(): void {
    if (!this.alive) return;
    this.alive = false;
    const { ctx } = this.host;
    stopEmitters(this);
    const fx = ctx.tryGet('fx');
    if (fx) for (let i = 0; i < this.wheels.length; i++) fx.skid(this.id * 8 + i, null);
    ctx.get('physics').removeBody(this.body);
    if (this.object3d) ctx.scene.remove(this.object3d);
    this.visual?.dispose();
    ctx.entities.remove(this);
    this.host.forget(this);
  }

  private hasInput(): boolean {
    const c = this.controls;
    return c.throttle !== 0 || c.brake !== 0 || c.steer !== 0 || c.handbrake !== 0 || c.pitch !== 0 || c.roll !== 0 || c.lift !== 0;
  }

  private watchDriver(): void {
    const d = this.driver;
    if (d === this.lastDriver) return;
    this.lastDriver = d;
    if (d) { this.engineOn = !this.wrecked; return; }
    const c = this.controls;
    c.throttle = c.brake = c.steer = c.handbrake = c.pitch = c.roll = c.lift = 0;
    c.horn = false;
    this.engineOn = false;
  }

  private fallAsleep(): boolean {
    const spin = this.body.angvel();
    if (spin.x * spin.x + spin.y * spin.y + spin.z * spin.z > 0.006) return false;
    this.body.resetForces(false);
    this.body.resetTorques(false);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
    this.body.sleep();
    this.rpm = 0;
    this.restTime = 0;
    return true;
  }

  /** A contact of this step. `normal * into` points into this vehicle. */
  touch(impulse: number, other: Entity | null, point: THREE.Vector3, normal: THREE.Vector3, into: 1 | -1): void {
    const h = this.hit;
    h.now = true;
    if (impulse <= h.impulse) return;
    h.impulse = impulse;
    h.other = other;
    h.point.copy(point);
    h.normal.copy(normal).multiplyScalar(into);
  }

  /** Fixed step, before the physics step. Parked vehicles sleep and cost nothing. */
  step(dt: number): void {
    this.watchDriver();
    updateCondition(this, dt, this.host);
    const idle = !this.driver && !this.hasInput();
    if (this.body.isSleeping()) {
      if (idle) { this.preVelocity.set(0, 0, 0); this.preAccel.set(0, -GRAVITY, 0); return; }
      this.body.wakeUp();
    }
    const still = idle && !this.airborne && this.velocity.lengthSq() < 0.006;
    this.restTime = still ? this.restTime + dt : 0;
    if (this.restTime > 1 && this.fallAsleep()) return;
    this.sim?.fixedUpdate(dt);
    // What the velocity will be if nothing is hit: the difference afterwards is the crash.
    this.body.linvel(this.preVelocity);
    this.body.userForce(this.preAccel);
    this.preAccel.multiplyScalar(1 / this.spec.mass).y -= GRAVITY;
  }

  /** Fixed step, after the physics step: read the new pose and settle any crash. */
  after(dt: number): void {
    const b = this.body;
    b.translation(this.position);
    b.rotation(this.quaternion);
    b.linvel(this.velocity);
    this.forward(FWD);
    this.speed = this.velocity.dot(FWD);
    this.heading = headingOfQuat(this.quaternion);
    const h = this.hit;
    if (h.now) {
      h.now = false;
      FWD.copy(this.preAccel).multiplyScalar(dt).add(this.preVelocity);
      h.dv += FWD.distanceTo(this.velocity);
      this.preVelocity.copy(this.velocity);
      if (++h.steps >= 8) this.settleCrash();
    } else if (h.steps) this.settleCrash();
    this.sim?.postPhysics?.(dt);
  }

  private settleCrash(): void {
    const h = this.hit;
    if (h.dv > 1.2) takeImpact(this, this.host);
    h.steps = h.dv = h.impulse = 0;
    h.other = null;
  }

  frame(dt: number): void { this.visual?.update(this, dt); }
}
