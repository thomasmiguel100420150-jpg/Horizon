import type { Character } from '../contracts/characters';
import type { Entity, EntityKind, EntityRegistry, Vec3Like } from '../contracts/core';
import type { Vehicle } from '../contracts/vehicles';
import type { EventBus } from './events';

const CELL = 24;
const key = (x: number, z: number): number => (Math.floor(x / CELL) + 4096) * 8192 + (Math.floor(z / CELL) + 4096);

export class Entities implements EntityRegistry {
  private nextId = 1;
  private byId = new Map<number, Entity>();
  private listAll: Entity[] = [];
  private listV: Vehicle[] = [];
  private listC: Character[] = [];
  private grid = new Map<number, Entity[]>();
  constructor(private events: EventBus) {}

  allocId(): number { return this.nextId++; }
  add(e: Entity): void {
    if (this.byId.has(e.id)) return;
    this.byId.set(e.id, e);
    this.listAll.push(e);
    if (e.kind === 'vehicle') this.listV.push(e as Vehicle);
    else if (e.kind === 'character') this.listC.push(e as Character);
    const k = key(e.position.x, e.position.z);
    const cell = this.grid.get(k);
    if (cell) cell.push(e); else this.grid.set(k, [e]);
    this.events.emit('entity:added', { entity: e });
  }
  remove(e: Entity): void {
    if (!this.byId.delete(e.id)) return;
    const drop = <T>(arr: T[], it: T): void => { const i = arr.indexOf(it); if (i >= 0) arr.splice(i, 1); };
    drop(this.listAll, e);
    if (e.kind === 'vehicle') drop(this.listV, e as Vehicle);
    else if (e.kind === 'character') drop(this.listC, e as Character);
    for (const cell of this.grid.values()) drop(cell, e);
    this.events.emit('entity:removed', { entity: e });
  }
  get(id: number): Entity | undefined { return this.byId.get(id); }
  all(): ReadonlyArray<Entity> { return this.listAll; }
  vehicles(): ReadonlyArray<Vehicle> { return this.listV; }
  characters(): ReadonlyArray<Character> { return this.listC; }

  /** Called by the game after every physics step. */
  rebuildGrid(): void {
    for (const cell of this.grid.values()) cell.length = 0;
    for (const e of this.listAll) {
      const k = key(e.position.x, e.position.z);
      const cell = this.grid.get(k);
      if (cell) cell.push(e); else this.grid.set(k, [e]);
    }
    if (this.grid.size > 4000) for (const [k, cell] of this.grid) if (cell.length === 0) this.grid.delete(k);
  }
  near(pos: Vec3Like, radius: number, kind?: EntityKind, out: Entity[] = []): Entity[] {
    const x0 = Math.floor((pos.x - radius) / CELL), x1 = Math.floor((pos.x + radius) / CELL);
    const z0 = Math.floor((pos.z - radius) / CELL), z1 = Math.floor((pos.z + radius) / CELL);
    const r2 = radius * radius;
    const test = (e: Entity): void => {
      if (kind && e.kind !== kind) return;
      const dx = e.position.x - pos.x, dz = e.position.z - pos.z;
      if (dx * dx + dz * dz <= r2) out.push(e);
    };
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > this.listAll.length) this.listAll.forEach(test);
    else for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) this.grid.get((cx + 4096) * 8192 + (cz + 4096))?.forEach(test);
    return out;
  }
}
