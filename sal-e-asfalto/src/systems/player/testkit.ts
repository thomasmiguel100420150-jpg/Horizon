/** Stand-ins for the character and vehicle systems: just enough behaviour to test who controls what. */
import * as THREE from 'three';
import {
  ORDER,
  type Character, type CharacterIntent, type CharacterService, type CharacterState, type DamageInfo, type GameContext, type GameSystem,
  type SpawnCharacterOptions, type Vec3Like, type Vehicle, type VehicleControls, type VehicleService, type VehicleSpec,
} from '../../contracts';

export class FakeCharacter {
  readonly kind = 'character';
  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  readonly velocity = new THREE.Vector3();
  readonly intent: CharacterIntent = { moveX: 0, moveZ: 0, pace: 1, jump: false, melee: false, reload: false, crouch: false, aim: false, fire: false, lookX: 0, lookY: 0, lookZ: 1 };
  readonly tags: Set<string>;
  readonly ammo = new Map();
  readonly id: number;
  readonly archetype: string;
  readonly isPlayer: boolean;
  readonly name;
  readonly appearance;
  readonly object3d = null;
  faction;
  alive = true;
  health = 100;
  maxHealth = 100;
  weapon = 'fists';
  state: CharacterState = 'ground';
  heading: number;
  speed = 0;
  grounded = true;
  crouching = false;
  aiming = false;
  vehicle: Vehicle | null = null;
  seat = -1;

  constructor(private ctx: GameContext, o: SpawnCharacterOptions) {
    this.id = ctx.entities.allocId();
    this.archetype = o.archetype ?? 'civilian';
    this.isPlayer = !!o.isPlayer;
    this.name = o.name ?? null;
    this.faction = o.faction ?? 'civilian';
    this.tags = new Set(o.tags);
    this.appearance = o.appearance as Character['appearance'];
    this.position.copy(o.pos as THREE.Vector3);
    this.heading = o.heading ?? 0;
  }
  enter(v: Vehicle, seat = 0, opts?: { steal?: boolean }): boolean {
    const occupant = v.occupants[seat] as unknown as FakeCharacter | null;
    if (this.vehicle || !this.alive || (occupant && !opts?.steal)) return false;
    occupant?.exit();
    v.occupants[seat] = this as unknown as Character;
    this.vehicle = v;
    this.seat = seat;
    this.state = 'vehicle';
    this.position.copy(v.position);
    this.ctx.events.emit('character:entered', { character: this as unknown as Character, vehicle: v, seat, stolen: !!occupant });
    return true;
  }
  exit(): void {
    const v = this.vehicle;
    if (!v) return;
    v.occupants[this.seat] = null;
    v.toWorld(v.spec.seats[this.seat].door ? { x: v.spec.seats[this.seat].door.x, y: 0, z: v.spec.seats[this.seat].door.z } : { x: 1.5, y: 0, z: 0 }, this.position);
    this.vehicle = null;
    this.seat = -1;
    this.state = this.alive ? 'ground' : 'dead';
  }
  teleport(pos: Vec3Like, heading?: number): void {
    this.exit();
    this.position.set(pos.x, pos.y, pos.z);
    this.heading = heading ?? this.heading;
    this.state = this.alive ? 'ground' : 'dead';
  }
  applyDamage(info: DamageInfo): void {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - info.amount);
    if (this.health > 0) return;
    this.alive = false;
    this.state = 'dead';
    this.ctx.events.emit('entity:died', { entity: this as unknown as Character, info });
  }
  revive(): void { this.alive = true; this.health = this.maxHealth; this.state = this.vehicle ? 'vehicle' : 'ground'; }
  heal(hp: number): void { this.health = Math.min(this.maxHealth, this.health + hp); }
  dispose(): void {}

  step(dt: number): void {
    if (this.vehicle) { this.position.copy(this.vehicle.position); this.velocity.copy(this.vehicle.velocity); this.heading = this.vehicle.heading; return; }
    const i = this.intent, len = Math.hypot(i.moveX, i.moveZ);
    this.speed = this.state === 'ground' && len > 0.01 ? [1.5, 3.6, 6.4][i.pace] * Math.min(1, len) : 0;
    this.velocity.set(len ? (i.moveX / len) * this.speed : 0, 0, len ? (i.moveZ / len) * this.speed : 0);
    if (this.speed) this.heading = Math.atan2(i.moveX, i.moveZ);
    this.position.addScaledVector(this.velocity, dt);
    this.crouching = i.crouch;
  }
}

const carSpec = {
  id: 'fake', sim: 'car', size: { width: 1.8, height: 1.45, length: 4.4 },
  seats: [1, -1].map((side) => ({ x: side * 0.4, y: 0.5, z: 0, door: { x: side * 1.5, z: 0 }, pose: 'car' })),
} as unknown as VehicleSpec;

export class FakeVehicle {
  readonly kind = 'vehicle';
  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  readonly velocity = new THREE.Vector3();
  readonly controls: VehicleControls = { throttle: 0, brake: 0, steer: 0, handbrake: 0, pitch: 0, roll: 0, lift: 0, horn: false };
  readonly occupants: (Character | null)[] = [null, null];
  readonly wheels = [];
  readonly spec = carSpec;
  readonly tags = new Set<string>();
  alive = true;
  wrecked = false;
  locked = false;
  onFire = false;
  airborne = false;
  siren = false;
  lights = 'auto';
  speed = 0;
  heading: number;

  constructor(readonly id: number, pos: Vec3Like, heading: number) {
    this.position.set(pos.x, pos.y, pos.z);
    this.heading = heading;
  }
  get driver(): Character | null { return this.occupants[0]; }
  freeSeat(): number { return this.occupants.indexOf(null); }
  setPose(pos: Vec3Like, heading: number): void { this.position.set(pos.x, pos.y, pos.z); this.heading = heading; this.speed = 0; }
  toWorld(local: Vec3Like, out: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(this.heading), c = Math.cos(this.heading);
    return out.set(this.position.x + local.x * c + local.z * s, this.position.y + local.y, this.position.z - local.x * s + local.z * c);
  }
  step(dt: number): void {
    const k = this.controls;
    this.speed += k.throttle * 8 * dt;
    this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), (k.brake * 10 + k.handbrake * 6 + 0.4) * dt);
    this.heading -= k.steer * 0.9 * dt * Math.min(1, Math.abs(this.speed) / 6);
    this.velocity.set(Math.sin(this.heading) * this.speed, 0, Math.cos(this.heading) * this.speed);
    this.position.addScaledVector(this.velocity, dt);
  }
}

export interface Fakes {
  systems: GameSystem[];
  people: FakeCharacter[];
  cars: FakeVehicle[];
  addCar(pos: Vec3Like, heading?: number): FakeVehicle;
}

export const fakes = (): Fakes => {
  const people: FakeCharacter[] = [], cars: FakeVehicle[] = [];
  let ids = 1000;
  const systems: GameSystem[] = [
    {
      id: 'fake-characters', order: ORDER.CHARACTERS, provides: ['characters'],
      init(ctx) {
        ctx.provide('characters', {
          spawn: (o) => { const c = new FakeCharacter(ctx, o); people.push(c); return c as unknown as Character; },
          list: () => people as unknown as Character[],
          nearest: () => null,
        } satisfies CharacterService);
      },
      fixedUpdate(_ctx, dt) { for (const c of people) c.step(dt); },
    },
    {
      id: 'fake-vehicles', order: ORDER.VEHICLES, provides: ['vehicles'],
      init(ctx) {
        ctx.provide('vehicles', {
          list: () => cars as unknown as Vehicle[],
          spawn: () => { throw new Error('use addCar'); },
          nearest: () => null,
          clearAt: () => true,
          spec: () => carSpec,
        } satisfies VehicleService);
      },
      fixedUpdate(_ctx, dt) { for (const v of cars) v.step(dt); },
    },
  ];
  return {
    systems, people, cars,
    addCar(pos, heading = 0) { const v = new FakeVehicle(ids++, pos, heading); cars.push(v); return v; },
  };
};
