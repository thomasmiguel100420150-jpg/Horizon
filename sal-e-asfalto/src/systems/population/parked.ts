/**
 * Cars left at the kerb and in car parks near the player. Which space is taken, and by what, depends only on the
 * space, so a street looks the same on the way back.
 */
import { vehicleSpecs, type Entity, type ParkingSpot, type Vehicle } from '../../contracts';
import type { Rng } from '../../core/rng';
import { claimed, filling, inZone, type Env } from './env';

const CELL = 40, WITHIN = 95, DROP = 135;

export class Parked {
  private grid = new Map<string, number[]>();
  /** Space index → car. */
  readonly cars = new Map<number, Vehicle>();
  private free: { i: number; d: number }[] = [];
  /** Never drawn from: only forked, so each space always rolls the same. */
  private readonly luck: Rng;

  constructor(private readonly env: Env) {
    this.luck = env.ctx.rng.fork('parked');
    env.world.layout.parking.forEach((s, i) => {
      const key = `${Math.floor(s.pos.x / CELL)},${Math.floor(s.pos.z / CELL)}`;
      const cell = this.grid.get(key);
      if (cell) cell.push(i);
      else this.grid.set(key, [i]);
    });
  }

  get count(): number { return this.cars.size; }

  /** Whether this space has a car, and which. Null if it stays empty. */
  private spawn(i: number, spot: ParkingSpot): Vehicle | null {
    const { env } = this;
    const pos = { x: spot.pos.x, y: env.world.surfaceHeight(spot.pos.x, spot.pos.y + 1, spot.pos.z), z: spot.pos.z };
    if (env.world.isWater(pos.x, pos.z) || inZone(env, pos, 3) || !env.vehicles.clearAt(pos, 2.4)) return null;
    if (!filling(env) && !env.view.hidden(pos)) return null;
    const district = env.world.districtAt(pos.x, pos.z).id;
    const list = vehicleSpecs.all().filter((s) => s.sim === 'car' && !s.siren && (s.spawn[district] ?? 0) > 0);
    if (!list.length) return null;
    const spec = this.luck.fork(`car ${i}`).weighted(list, (s) => s.spawn[district]!);
    return env.vehicles.spawn(spec.id, { pos, heading: spot.heading, role: 'parked' });
  }

  private wants(i: number): boolean {
    return this.luck.fork(i).next() < 0.45;
  }

  /** Twice a second: drops the far ones and fills the near spaces, a few at a time. */
  step(max: number, budget: number): void {
    const { env } = this, { view, world } = env, { focus } = view;
    for (const [i, v] of this.cars) {
      if (claimed(v)) {
        this.cars.delete(i);
        continue;
      }
      const d = view.distance(v.position);
      if (d > DROP || (this.cars.size > max && d > 60 && view.hidden(v.position))) {
        this.cars.delete(i);
        v.dispose();
      }
    }
    if (this.cars.size >= max) return;
    this.free.length = 0;
    const r = Math.ceil(WITHIN / CELL), cx = Math.floor(focus.x / CELL), cz = Math.floor(focus.z / CELL);
    for (let x = cx - r; x <= cx + r; x++) {
      for (let z = cz - r; z <= cz + r; z++) {
        for (const i of this.grid.get(`${x},${z}`) ?? []) {
          const d = view.distance(world.layout.parking[i].pos);
          if (d < WITHIN && !this.cars.has(i) && this.wants(i)) this.free.push({ i, d });
        }
      }
    }
    this.free.sort((a, b) => a.d - b.d);
    for (const { i } of this.free) {
      if (this.cars.size >= max || budget <= 0) break;
      const v = this.spawn(i, world.layout.parking[i]);
      if (!v) continue;
      this.cars.set(i, v);
      budget--;
    }
  }

  private find(v: Entity): number | null {
    for (const [i, car] of this.cars) if (car === v) return i;
    return null;
  }

  /** Someone took it: it is now just a car in the street. */
  taken(v: Vehicle): void {
    const i = this.find(v);
    if (i === null) return;
    this.cars.delete(i);
    this.env.loose.add(v);
  }

  gone(e: Entity): void {
    const i = this.find(e);
    if (i !== null) this.cars.delete(i);
  }

  clear(): void {
    for (const [i, v] of this.cars) {
      if (claimed(v) || !inZone(this.env, v.position)) continue;
      this.cars.delete(i);
      v.dispose();
    }
  }
}
