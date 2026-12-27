/**
 * Cars on the move. Near the player they are physical cars steered by the autopilot; further off they slide
 * along the same line with their bodies asleep. A driver is only sat in a car the player could reach.
 */
import { Layer, vehicleSpecs, type Character, type Entity, type RoadKind, type Vehicle, type VehicleSpec } from '../../contracts';
import { THIEF } from '../npc/barks';
import { Autopilot } from '../npc/drive/autopilot';
import { claimed, filling, inZone, type Env } from './env';
import { pickPerson } from './looks';

/** Physical inside NEAR, gliding again past FAR. */
const NEAR = 50, FAR = 62;
const SPAWN_MIN = 40, SPAWN_MAX = 135;
/** Unseen cars further than KEEP make way for nearer ones; past DROP they go whatever. */
const KEEP = 150, DROP = 210;
const DRIVER_IN = 22, DRIVER_OUT = 45;
const BUSY: Partial<Record<RoadKind, number>> = { avenue: 1, highway: 1, bridge: 1, street: 0.45, ramp: 0.45, mountain: 0.3, alley: 0.1, dirt: 0.15, runway: 0 };
/** A far car is slid about by hand: it must not feel the ground it slides over, though shots still find it. */
const GROUND = Layer.TERRAIN | Layer.STATIC | Layer.THIN;

const feelGround = (v: Vehicle, on: boolean): void => {
  for (let i = 0; i < v.body.numColliders(); i++) {
    const c = v.body.collider(i), groups = c.collisionGroups();
    c.setCollisionGroups(on ? groups | GROUND : groups & ~GROUND);
  }
};

export interface Car {
  v: Vehicle;
  pilot: Autopilot;
  near: boolean;
  driver: Character | null;
  /** Running from something until this time. */
  panic: number;
  /** Stopped after a bump until this time. */
  hold: number;
}

export class Traffic {
  readonly cars: Car[] = [];
  private byId = new Map<number, Car>();

  constructor(private readonly env: Env, private readonly adopt: (c: Character) => void) {}

  private get now(): number { return this.env.ctx.clock.time; }

  private pickSpec(x: number, z: number): VehicleSpec | null {
    const district = this.env.world.districtAt(x, z).id;
    const list = vehicleSpecs.all().filter((s) => s.sim === 'car' && !s.siren && (s.spawn[district] ?? 0) > 0);
    return list.length ? this.env.rng.weighted(list, (s) => s.spawn[district]!) : null;
  }

  trySpawn(): boolean {
    const { env } = this, { world, rng, view } = env;
    const fill = filling(env);
    const pose = world.randomRoadPose(rng, view.focus, fill ? 14 : SPAWN_MIN, fill ? 130 : SPAWN_MAX);
    if (!pose) return false;
    const { edge, dir, s, pos } = pose;
    // The big roads carry the most.
    if (!rng.chance(BUSY[edge.kind] ?? 0.5)) return false;
    // Never in the middle of a junction.
    const from = world.graph.nodes[dir === 1 ? edge.a : edge.b].radius, to = world.graph.nodes[dir === 1 ? edge.b : edge.a].radius;
    if (s < from + 4 || s > edge.length - to - 9) return false;
    if (!rng.chance(0.3 + 0.7 * world.districtAt(pos.x, pos.z).traffic) || inZone(env, pos, 6)) return false;
    // Mostly towards the player, so that the street in front does not empty.
    if (Math.sin(pose.heading) * (view.focus.x - pos.x) + Math.cos(pose.heading) * (view.focus.z - pos.z) < 0 && rng.chance(0.5)) return false;
    if ((!fill && !view.hidden(pos)) || !env.vehicles.clearAt(pos, 6.5)) return false;
    const spec = this.pickSpec(pos.x, pos.z);
    if (!spec) return false;
    const near = view.distance(pos) < NEAR;
    const v = env.vehicles.spawn(spec.id, { pos, heading: pose.heading, role: 'traffic', engineOn: true, speed: near ? 7 : 0 });
    const pilot = new Autopilot(env.drive, v, { kind: 'cruise' });
    pilot.join({ edge, dir, lane: pose.lane, s });
    const car: Car = { v, pilot, near: true, driver: null, panic: 0, hold: 0 };
    if (!near) {
      this.toFar(car);
      pilot.speed = 7;
    }
    this.cars.push(car);
    this.byId.set(v.id, car);
    return true;
  }

  private forget(car: Car): void {
    if (!car.near && car.v.alive) this.toNear(car);
    car.pilot.release();
    this.byId.delete(car.v.id);
    this.cars.splice(this.cars.indexOf(car), 1);
  }

  private remove(car: Car): void {
    this.forget(car);
    car.driver?.dispose();
    car.v.dispose();
  }

  /** The car stops being traffic but stays in the street. */
  private release(car: Car): void {
    this.forget(car);
    this.env.loose.add(car.v);
    if (car.driver) this.adopt(car.driver);
  }

  /** Someone else got in at the wheel. */
  taken(v: Vehicle, by: Character): void {
    const car = this.byId.get(v.id);
    if (car && by !== car.driver) this.lose(car, by);
  }

  /** The car is someone else's now: its driver, if it had one, shouts and runs. */
  private lose(car: Car, from: Entity): void {
    const driver = car.driver;
    this.release(car);
    if (!driver?.alive) return;
    this.env.npcs.setBrain(driver, { kind: 'flee', from });
    driver.say(this.env.rng.pick(THIEF), 2.5);
  }

  gone(e: Entity): void {
    const car = this.byId.get(e.id);
    if (car) this.forget(car);
    else if (e.kind === 'character') for (const c of this.cars) if (c.driver === e) c.driver = null;
  }

  private panic(car: Car, from: Entity, seconds: number): void {
    const already = car.panic > this.now;
    car.panic = this.now + seconds;
    car.hold = 0;
    if (!already) car.pilot.setPlan({ kind: 'flee', from });
  }

  /** A knock: a small one stops them to complain, a hard one sends them off. */
  hit(v: Vehicle, other: Entity | null, dv: number): void {
    const car = this.byId.get(v.id);
    if (!car || dv < 2.5) return;
    if (!car.near) this.toNear(car);
    if (dv > 6) this.panic(car, other ?? v, 12);
    else if (car.panic < this.now) car.hold = this.now + this.env.rng.range(2, 4);
  }

  /** Shots and blasts. */
  frighten(pos: { x: number; z: number }, radius: number, source: Entity | null): void {
    for (const car of this.cars) {
      if (Math.hypot(car.v.position.x - pos.x, car.v.position.z - pos.z) < radius) this.panic(car, source ?? car.v, 10);
    }
  }

  clear(): void {
    for (const car of [...this.cars]) if (!claimed(car.v) && inZone(this.env, car.v.position)) this.remove(car);
  }

  private seatDriver(car: Car): void {
    const { env } = this, { v } = car;
    const d = env.world.districtAt(v.position.x, v.position.z).id;
    const c = env.characters.spawn({ pos: v.position, archetype: pickPerson(d, env.ctx.tryGet('time')?.hours ?? 12, env.rng), tags: ['ambient', 'driver'] });
    // Known as the driver before getting in, so that getting in is not taken for theft.
    car.driver = c;
    if (!c.enter(v, 0, { instant: true })) {
      car.driver = null;
      c.dispose();
    }
  }

  private toFar(car: Car): void {
    const { v, pilot } = car, c = v.controls;
    car.near = false;
    pilot.speed = Math.max(0, v.speed);
    c.throttle = c.brake = c.steer = c.handbrake = 0;
    c.horn = false;
    feelGround(v, false);
    v.body.sleep();
  }

  private toNear(car: Car): void {
    const { v, pilot } = car, speed = pilot.speed;
    car.near = true;
    feelGround(v, true);
    v.setPose(v.position, v.heading);
    v.body.setLinvel({ x: Math.sin(v.heading) * speed, y: 0, z: Math.cos(v.heading) * speed }, true);
  }

  /** Twice a second or so per car: clean-up and drivers. False when the car is gone. */
  private review(car: Car, excess: boolean): boolean {
    const { view } = this.env, { v, pilot } = car;
    const d = view.distance(v.position);
    if (d > DROP || v.position.y < -2 || (d > 70 && (excess || d > KEEP || pilot.stuck > 20 || pilot.lost) && view.hidden(v.position)) ||
      (pilot.stuck > 45 && d > 25 && view.hidden(v.position))) {
      this.remove(car);
      return false;
    }
    if (car.driver) {
      if (d > DRIVER_OUT) {
        car.driver.dispose();
        car.driver = null;
      }
    } else if (car.near && d < DRIVER_IN) this.seatDriver(car);
    return true;
  }

  step(dt: number, target: number): void {
    const { env } = this, { tick } = env.ctx.clock, now = this.now;
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i], { v, pilot } = car;
      // Wrecked, or claimed by a mission or another driver: no longer ours to drive.
      if (v.wrecked || v.role !== 'traffic' || claimed(v) || env.drive.pilots.get(v.id) !== pilot || (car.driver && !car.driver.alive)) {
        this.release(car);
        continue;
      }
      // Dragged out: the thief takes a moment to sit down.
      if (car.driver && car.driver.vehicle !== v) {
        this.lose(car, v);
        continue;
      }
      if ((tick + v.id) % 30 === 0 && !this.review(car, this.cars.length > target)) continue;
      if (car.near) {
        if (!car.driver && env.view.distance(v.position) > FAR) this.toFar(car);
      } else if (env.view.distance(v.position) < NEAR) this.toNear(car);
      if (car.panic && now >= car.panic) {
        car.panic = 0;
        pilot.setPlan({ kind: 'cruise' });
      }
      v.engineOn = true;
      const held = now < car.hold;
      if (car.near) {
        pilot.drive(dt);
        if (held) {
          v.controls.throttle = 0;
          v.controls.brake = 0.8;
          v.controls.horn = car.hold - now > 1.5 && car.hold - now < 2.1;
        }
      } else if (!held) pilot.glide(dt);
      else if (pilot.speed) {
        pilot.speed = 0;
        v.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      }
    }
  }
}
