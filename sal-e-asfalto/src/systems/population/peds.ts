/**
 * People in the street: most walk the pavements, a few stand about. One who is left far behind is moved ahead
 * of the player rather than built anew.
 */
import type { Character, Entity, GestureId, Vec3Like } from '../../contracts';
import { filling, inZone, type Env } from './env';
import { pickPerson } from './looks';

const SPAWN_MIN = 18, SPAWN_MAX = 68, LEFT_BEHIND = 72, DROP = 100;
const PASTIMES: GestureId[] = ['phone', 'phone', 'smokebreak', 'drink'];

interface Ped {
  c: Character;
  /** Seconds since they stopped being alive. */
  dead: number;
}

export class Peds {
  readonly list: Ped[] = [];

  constructor(private readonly env: Env) {}

  /** A free spot on a pavement, unseen unless the streets are being filled. */
  private spot(): Vec3Like | null {
    const { env } = this, { world, rng, view } = env;
    const fill = filling(env);
    const p = world.randomWalkPoint(rng, view.focus, fill ? 6 : SPAWN_MIN, SPAWN_MAX);
    if (!p || world.isWater(p.x, p.z) || inZone(env, p, 2)) return null;
    if (!rng.chance(0.3 + 0.7 * world.districtAt(p.x, p.z).peds)) return null;
    if ((!fill && !view.hidden(p)) || env.characters.nearest(p, 1.3)) return null;
    return p;
  }

  private occupy(c: Character, loiter: boolean): void {
    const { rng, npcs } = this.env;
    npcs.setBrain(c, loiter ? { kind: 'idle', gesture: rng.pick(PASTIMES) } : { kind: 'wander' });
  }

  private make(pos: Vec3Like, heading: number): Character {
    const { env } = this;
    const district = env.world.districtAt(pos.x, pos.z).id;
    const archetype = pickPerson(district, env.ctx.tryGet('time')?.hours ?? 12, env.rng);
    const c = env.characters.spawn({ pos, heading, archetype, tags: ['ambient'] });
    this.list.push({ c, dead: 0 });
    return c;
  }

  trySpawn(room: number): boolean {
    const p = this.spot();
    if (!p) return false;
    const { env } = this, { rng } = env;
    const heading = rng.range(-Math.PI, Math.PI);
    // Now and then two people stop for a chat.
    if (room > 1 && rng.chance(0.07)) {
      const q = { x: p.x + Math.sin(heading) * 1.1, y: p.y, z: p.z + Math.cos(heading) * 1.1 };
      q.y = env.world.surfaceHeight(q.x, p.y + 0.5, q.z);
      if (Math.abs(q.y - p.y) < 0.3) {
        env.npcs.setBrain(this.make(p, heading), { kind: 'idle', gesture: 'talk' });
        env.npcs.setBrain(this.make(q, heading + Math.PI), { kind: 'idle', gesture: 'talk' });
        return true;
      }
    }
    this.occupy(this.make(p, heading), rng.chance(0.08));
    return true;
  }

  /** Someone who got out of a car and is now just another person. */
  adopt(c: Character): void {
    this.list.push({ c, dead: 0 });
  }

  gone(e: Entity): void {
    const i = this.list.findIndex((p) => p.c === e);
    if (i >= 0) this.list.splice(i, 1);
  }

  private remove(i: number): void {
    const [p] = this.list.splice(i, 1);
    p.c.dispose();
  }

  clear(): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (inZone(this.env, this.list[i].c.position)) this.remove(i);
  }

  /** Called every tick; each person is looked at twice a second. */
  step(target: number): void {
    const { env } = this, { view, ctx, rng } = env;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const ped = this.list[i], { c } = ped;
      if ((ctx.clock.tick + c.id) % 30) continue;
      const d = view.distance(c.position), excess = this.list.length > target;
      if (c.vehicle) continue;
      if (!c.alive) {
        ped.dead += 0.5;
        if (d > DROP || (ped.dead > 20 && view.hidden(c.position))) this.remove(i);
        continue;
      }
      const lost = c.position.y < -0.8 || env.world.isWater(c.position.x, c.position.z);
      if (d <= LEFT_BEHIND && !lost && !excess) continue;
      if (d <= DROP && !view.hidden(c.position)) continue;
      if (excess || c.state !== 'ground') {
        this.remove(i);
        continue;
      }
      const p = this.spot();
      if (p) {
        c.teleport(p, rng.range(-Math.PI, Math.PI));
        this.occupy(c, rng.chance(0.08));
      } else if (d > DROP) this.remove(i);
    }
  }
}
