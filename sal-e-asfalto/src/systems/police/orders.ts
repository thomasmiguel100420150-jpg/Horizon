/**
 * What a patrol does next. The npc brains do the walking and the driving; this only chooses their orders:
 * drive at the player (or to where they were last seen), get out, walk up to arrest, shoot from level 3, or
 * get back in the car.
 */
import type { BrainSpec, Character, DrivePlan, GameContext, HeatService, NpcService, PlayerService } from '../../contracts';
import type { Officer, Unit } from './unit';

export interface Beat {
  ctx: GameContext;
  heat: HeatService;
  player: PlayerService;
  npcs: NpcService;
  /** An officer calls out, if nobody has just done so. */
  shout(c: Character, line: { pt: string; en: string }): void;
}

const HALT = { pt: 'Parado aí!', en: 'Stop right there!' };
const PULL = { pt: 'Encosta o carro!', en: 'Pull over!' };
const HANDS = { pt: 'Mão na cabeça!', en: 'Hands on your head!' };

const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Too slow to get away: standing about, crawling in a car, or on the ground. */
export const catchable = (p: Character): boolean =>
  p.state === 'ragdoll' || p.state === 'getup' || (p.vehicle ? Math.abs(p.vehicle.speed) < 2 : p.speed < 2);

const give = (b: Beat, o: Officer, order: string, brain: BrainSpec): void => {
  o.order = order;
  o.still = 0;
  b.npcs.setBrain(o.c, brain);
};

const stalled = (o: Officer, dt: number, shouldMove: boolean): boolean => {
  o.still = shouldMove && o.c.speed < 0.3 ? o.still + dt : 0;
  return o.still > 1.5;
};

export const dismount = (b: Beat, u: Unit): void => {
  u.afoot = true;
  u.order = '';
  u.stuck = u.waiting = 0;
  for (const o of u.officers) {
    if (!o.c.alive || !o.c.vehicle) continue;
    give(b, o, 'out', { kind: 'idle' });
    o.c.exit();
  }
  if (u.car) u.car.controls.brake = 1;
};

const steer = (b: Beat, u: Unit): void => {
  const car = u.car!, driver = car.driver!, { heat, player } = b;
  const pv = player.character.vehicle, target = pv ?? player.character, now = b.ctx.clock.time;
  let plan: DrivePlan, order: string;
  if (!heat.seen && heat.lastKnown) {
    if (u.order === 'search' && flat(u.aim, heat.lastKnown) < 15) return;
    order = 'search';
    u.aim.copy(heat.lastKnown);
    plan = { kind: 'to', target: u.aim.clone(), speed: 16, reckless: true };
  } else if (heat.level >= 4 && pv && u.id % 3 === 1 && flat(car.position, pv.position) > 30) {
    // One car runs ahead to box them in.
    if (u.order === 'cut' && now < u.until) return;
    order = 'cut';
    u.until = now + 3;
    plan = { kind: 'to', target: pv.position.clone().addScaledVector(pv.velocity, 2.5), speed: 30, reckless: true, stopAtEnd: false };
  } else {
    const ram = heat.level >= 4 && !!pv;
    order = `chase ${target.id} ${ram}`;
    if (u.order === order) return;
    plan = { kind: 'chase', target, ram };
  }
  u.order = order;
  b.npcs.setBrain(driver, { kind: 'drive', vehicle: car, plan });
};

export const driveUnit = (b: Beat, u: Unit, dt: number): void => {
  const car = u.car!, p = b.player.character, pv = p.vehicle;
  if (!car.driver?.alive || car.wrecked) return dismount(b, u);
  const d = flat(car.position, p.position), speed = Math.abs(car.speed);
  u.stuck = speed < 1 ? u.stuck + dt : 0;
  const { seen, lastKnown } = b.heat;
  if (!seen) {
    // As near to where the player was lost as the road goes: get out and look.
    if (u.stuck > 2.5 && lastKnown && flat(car.position, lastKnown) < 120) return dismount(b, u);
  } else if (speed < 5) {
    const arrived = pv ? Math.abs(pv.speed) < 3 && d < 13 : d < 22;
    if (arrived || (u.stuck > 2.5 && d < 60)) return dismount(b, u);
  }
  steer(b, u);
};

/** One officer on foot. */
const pursue = (b: Beat, o: Officer, dt: number): void => {
  const { heat, player } = b, c = o.c, p = player.character, pv = p.vehicle;
  const d = flat(c.position, p.position);
  if (heat.seen && heat.level >= 3 && !catchable(p)) {
    c.weapon = 'pistol';
    if (o.order !== 'attack' || stalled(o, dt, d > 24)) give(b, o, 'attack', { kind: 'attack', target: p });
    return;
  }
  c.weapon = 'fists';
  let order = 'approach';
  if (!heat.seen && heat.lastKnown) {
    if (o.order === 'search') return;
    if (flat(c.position, heat.lastKnown) < 6) return give(b, o, 'search', { kind: 'wander', radius: 14 });
    order = 'sweep';
    o.goal.copy(heat.lastKnown);
  } else if (pv) {
    // Beside the driver's door.
    pv.toWorld({ x: pv.spec.size.width / 2 + 0.7, y: 0, z: pv.spec.seats[0].z }, o.goal);
  } else {
    o.goal.set(c.position.x - p.position.x, 0, c.position.z - p.position.z).setLength(Math.min(1.1, d)).add(p.position);
  }
  if (o.order !== order || stalled(o, dt, flat(c.position, o.goal) > 2.5)) {
    give(b, o, order, { kind: 'goto', target: o.goal, pace: order === 'sweep' || heat.level < 2 ? 1 : 2 });
  }
  if (heat.seen && d < 25) b.shout(c, d < 4 ? HANDS : pv ? PULL : HALT);
};

/** Is it time to get back in the car? Officers searching range farther from it than officers in a chase. */
const escaped = (b: Beat, u: Unit): boolean => {
  const p = b.player.character, { seen, lastKnown } = b.heat;
  const focus = seen || !lastKnown ? p.position : lastKnown;
  let nearest = Infinity;
  for (const o of u.officers) if (o.c.alive) nearest = Math.min(nearest, flat(o.c.position, focus));
  if (!seen) return nearest > 140;
  return nearest > 45 || (!!p.vehicle && Math.abs(p.vehicle.speed) > 6 && nearest > 12);
};

const remount = (b: Beat, u: Unit, dt: number): void => {
  const car = u.car!;
  u.waiting += dt;
  let seat = 0, aboard = true;
  for (const o of u.officers) {
    const c = o.c;
    if (!c.alive) continue;
    const mine = seat++;
    if (c.vehicle === car) continue;
    aboard = false;
    if (c.state === 'ground' && flat(c.position, car.position) < 7) c.enter(car, mine);
    else if (o.order !== 'car') {
      o.goal.copy(car.position);
      give(b, o, 'car', { kind: 'goto', target: o.goal, pace: 2 });
    }
  }
  if (car.driver?.alive && (aboard || u.waiting > 5)) {
    u.afoot = false;
    u.order = '';
    u.waiting = 0;
  }
};

export const footUnit = (b: Beat, u: Unit, dt: number): void => {
  if (u.car && !u.car.wrecked && escaped(b, u)) return remount(b, u, dt);
  u.waiting = 0;
  for (const o of u.officers) if (o.c.alive && !o.c.vehicle) pursue(b, o, dt);
};

/** Officers at a roadblock stand their ground (the guard brain fights); they only walk up to someone who stops. */
export const holdLine = (b: Beat, u: Unit, dt: number): void => {
  const p = b.player.character;
  if (!catchable(p)) return;
  for (const o of u.officers) if (o.c.alive && !o.c.vehicle && flat(o.c.position, p.position) < 14) pursue(b, o, dt);
};
