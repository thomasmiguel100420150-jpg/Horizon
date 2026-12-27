import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import {
  Groups, Layer, ORDER, vehicleSpecs, type GameContext, type GameSystem, type Impact, type SpawnVehicleOptions, type Vec3Like,
  type VehicleService, type VehicleSpec,
} from '../../contracts';
import type { Rng } from '../../core/rng';
import { disposeSharedLooks } from './boxcar';
import './car';
import { spawnParked } from './parked';
import { VehicleEntity, type VehicleHost } from './vehicle';

export { restSag } from './car';

const DEBRIS_SECONDS = 15;
const DEBRIS_MAX = 12;
/** Beyond this the camera cannot make out wheels turning. */
const ANIMATE_WITHIN = 220;
const BLOCKERS = Layer.STATIC | Layer.THIN | Layer.VEHICLE | Layer.PROP | Layer.CHARACTER;

interface Debris { body: RAPIER.RigidBody; mesh: THREE.Object3D | null; life: number }

class Garage implements VehicleService, VehicleHost {
  private readonly vehicles: VehicleEntity[] = [];
  private readonly turn: VehicleEntity[] = [];
  private readonly debris: Debris[] = [];
  readonly rng: Rng;
  private readonly offImpact: () => void;

  constructor(readonly ctx: GameContext) {
    this.rng = ctx.rng.fork('vehicles');
    this.offImpact = ctx.get('physics').onImpact((i) => this.impact(i));
  }

  spawn(specId: string, opts: SpawnVehicleOptions): VehicleEntity {
    const v = new VehicleEntity(this, vehicleSpecs.get(specId), opts);
    this.vehicles.push(v);
    return v;
  }
  list(): ReadonlyArray<VehicleEntity> { return this.vehicles; }
  spec(id: string): VehicleSpec { return vehicleSpecs.get(id); }

  nearest(pos: Vec3Like, radius: number, filter?: (v: VehicleEntity) => boolean): VehicleEntity | null {
    let best: VehicleEntity | null = null, range = radius * radius;
    for (const v of this.vehicles) {
      const d = v.position.distanceToSquared(pos as THREE.Vector3);
      if (d <= range && (!filter || filter(v))) { best = v; range = d; }
    }
    return best;
  }

  clearAt(pos: Vec3Like, radius: number): boolean {
    // Vehicles by distance too: ones spawned this step are not in the physics query tree yet.
    for (const v of this.vehicles) {
      if (Math.abs(v.position.y - pos.y) < 3 && Math.hypot(v.position.x - pos.x, v.position.z - pos.z) < radius + v.spec.size.length / 2) return false;
    }
    const half = radius * 0.75;
    return this.ctx.get('physics').overlapBox({ x: pos.x, y: pos.y + 1.05, z: pos.z }, { x: half, y: 0.75, z: half }, undefined, { mask: BLOCKERS }).length === 0;
  }

  forget(v: VehicleEntity): void {
    const i = this.vehicles.indexOf(v);
    if (i >= 0) this.vehicles.splice(i, 1);
  }

  throwWheel(v: VehicleEntity, index: number): void {
    const wheel = v.spec.wheels[index];
    const physics = this.ctx.get('physics');
    const { R, world } = physics;
    const at = v.toWorld(wheel, new THREE.Vector3());
    const out = new THREE.Vector3(Math.sign(wheel.x) || 1, 0, 0).applyQuaternion(v.quaternion);
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y, at.z)
      .setRotation(v.quaternion)
      .setLinvel(v.velocity.x + out.x * 5, v.velocity.y + 6, v.velocity.z + out.z * 5)
      .setAngvel({ x: this.rng.range(-8, 8), y: this.rng.range(-3, 3), z: this.rng.range(-8, 8) }));
    world.createCollider(R.ColliderDesc.cylinder(wheel.width / 2, wheel.radius)
      .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 })
      .setMass(18).setFriction(0.9).setRestitution(0.4).setCollisionGroups(Groups.PROP), body);
    const mesh = v.visual?.detach(`wheel_${index}`) ?? null;
    if (mesh) { this.ctx.scene.add(mesh); physics.bind(body, mesh); }
    this.debris.push({ body, mesh, life: DEBRIS_SECONDS });
    if (this.debris.length > DEBRIS_MAX) this.dropDebris(0);
  }

  private dropDebris(i: number): void {
    const [d] = this.debris.splice(i, 1);
    this.ctx.get('physics').removeBody(d.body);
    if (d.mesh) this.ctx.scene.remove(d.mesh);
  }

  private impact(hit: Impact): void {
    const { entityA: a, entityB: b, impulse, point, normal } = hit;
    if (a instanceof VehicleEntity) a.touch(impulse, b, point, normal, -1);
    if (b instanceof VehicleEntity) b.touch(impulse, a, point, normal, 1);
  }

  /** A copy to walk, since a vehicle may be disposed (or spawned) while it is stepped. */
  private snapshot(): VehicleEntity[] {
    this.turn.length = 0;
    for (const v of this.vehicles) this.turn.push(v);
    return this.turn;
  }

  step(dt: number): void {
    for (const v of this.snapshot()) if (v.alive) v.step(dt);
    for (let i = this.debris.length - 1; i >= 0; i--) if ((this.debris[i].life -= dt) <= 0) this.dropDebris(i);
  }
  after(dt: number): void {
    for (const v of this.snapshot()) if (v.alive) v.after(dt);
  }
  frame(dt: number): void {
    const camera = this.ctx.tryGet('render')?.camera.position;
    for (const v of this.vehicles) {
      if (!camera || v.position.distanceToSquared(camera) < ANIMATE_WITHIN ** 2) v.frame(dt);
    }
  }

  dispose(): void {
    this.offImpact();
    while (this.debris.length) this.dropDebris(0);
    for (const v of [...this.vehicles]) v.dispose();
    disposeSharedLooks();
  }
}

const garages = new WeakMap<GameContext, Garage>();

const system: GameSystem = {
  id: 'vehicles',
  order: ORDER.VEHICLES,
  provides: ['vehicles'],
  requires: ['world'],
  uses: ['water', 'settings', 'fx'],
  init(ctx) {
    const garage = new Garage(ctx);
    garages.set(ctx, garage);
    ctx.provide('vehicles', garage);
  },
  ready(ctx) { const g = garages.get(ctx)!; spawnParked(ctx, g, g.rng); },
  fixedUpdate(ctx, dt) { garages.get(ctx)!.step(dt); },
  postPhysics(ctx, dt) { garages.get(ctx)!.after(dt); },
  update(ctx, dt) { if (!ctx.headless) garages.get(ctx)!.frame(dt); },
  dispose(ctx) { garages.get(ctx)?.dispose(); },
};
export default system;
