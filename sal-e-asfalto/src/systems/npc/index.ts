/**
 * AI people. Every brain writes a character's intent before the characters move; `alarm` and the world's noises
 * make them react. Population traffic and pedestrians, mission cast and companions all go through this service.
 */
import { ORDER, type Attitude, type BrainSpec, type Character, type Entity, type Faction, type GameContext, type GameSystem, type NpcService, type Vec3Like, type Vehicle } from '../../contracts';
import { ANGRY } from './barks';
import { driveEnv } from './drive/autopilot';
import { Mind, type MindEnv } from './mind';
import type { Mover } from './walk';

/** Pairs that fight on sight until a mission says otherwise. */
const FEUDS: [Faction, Faction][] = [['crabs', 'player'], ['crabs', 'ally'], ['crabs', 'police'], ['firma', 'player'], ['firma', 'ally']];
/** Metres from the player within which brains think often. */
const NEAR = 45;
const pair = (a: Faction, b: Faction): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

interface State {
  env: MindEnv;
  minds: Map<number, Mind>;
  list: Mind[];
  honking: Set<number>;
  off: (() => void)[];
}
const games = new WeakMap<GameContext, State>();
const found: Entity[] = [];
const centre = { x: 0, y: 0, z: 0 };

const remove = (g: State, id: number): void => {
  const m = g.minds.get(id);
  if (!m) return;
  m.end();
  g.minds.delete(id);
  g.list.splice(g.list.indexOf(m), 1);
};

/** Lists moving vehicles and has anyone in their way jump aside. */
const watchTraffic = (g: State): void => {
  const { ctx, movers } = g.env;
  const vehicles = ctx.tryGet('vehicles')?.list() ?? [];
  let n = 0;
  for (let i = 0; i < vehicles.length; i++) {
    const v: Vehicle = vehicles[i];
    const vx = v.velocity.x, vz = v.velocity.z, speed = Math.hypot(vx, vz);
    const horn = v.controls.horn;
    if (horn && !g.honking.has(v.id)) honk(g, v);
    if (horn) g.honking.add(v.id);
    else g.honking.delete(v.id);
    if (speed < 1.5) continue;
    const m: Mover = movers[n] ?? (movers[n] = { x: 0, z: 0, vx: 0, vz: 0, halfWidth: 0 });
    n++;
    m.x = v.position.x;
    m.z = v.position.z;
    m.vx = vx;
    m.vz = vz;
    m.halfWidth = v.spec.size.width / 2;
    if (speed > 3.5) frighten(g, v, m, speed);
  }
  movers.length = n;
};

const frighten = (g: State, v: Vehicle, m: Mover, speed: number): void => {
  const ux = m.vx / speed, uz = m.vz / speed, reach = speed * 0.9 + 2;
  centre.x = m.x + ux * reach * 0.5;
  centre.y = v.position.y;
  centre.z = m.z + uz * reach * 0.5;
  found.length = 0;
  for (const e of g.env.ctx.entities.near(centre, reach * 0.5 + 2, 'character', found)) {
    const mind = g.minds.get(e.id);
    if (!mind) continue;
    const c = mind.c;
    if (c.vehicle || mind.active.kind === 'attack' || Math.abs(c.position.y - v.position.y) > 2.5) continue;
    const dx = c.position.x - m.x, dz = c.position.z - m.z;
    const ahead = dx * ux + dz * uz, side = dz * ux - dx * uz;
    if (ahead < 0 || ahead > reach || Math.abs(side) > m.halfWidth + 0.6) continue;
    const s = side >= 0 ? 1 : -1;
    mind.dodge(-uz * s, ux * s);
    if (speed > 7 && g.env.rng.chance(0.08)) c.say(g.env.rng.pick(ANGRY), 2);
  }
};

/** A horn close behind or beside: people on the road hurry, others look round. */
const honk = (g: State, v: Vehicle): void => {
  found.length = 0;
  for (const e of g.env.ctx.entities.near(v.position, 12, 'character', found)) {
    const mind = g.minds.get(e.id);
    if (!mind || mind.c.vehicle) continue;
    const dx = e.position.x - v.position.x, dz = e.position.z - v.position.z;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const side = dz * fx - dx * fz;
    if (dx * fx + dz * fz > 0 && Math.abs(side) < v.spec.size.width) mind.dodge(-fz * Math.sign(side || 1), fx * Math.sign(side || 1), 0.5);
    else if (g.env.rng.chance(0.35)) mind.glance(v.position);
  }
};

const createState = (ctx: GameContext): State => {
  const attitudes = new Map<string, Attitude>([[pair('player', 'ally'), 'friendly'], ...FEUDS.map(([a, b]): [string, Attitude] => [pair(a, b), 'hostile'])]);
  const g: State = {
    env: {
      ctx, world: ctx.get('world'), signals: ctx.tryGet('signals'), rng: ctx.rng.fork('npc'), movers: [],
      attitude: (a, b) => attitudes.get(pair(a, b)) ?? (a === b ? 'friendly' : 'neutral'),
      setBrain: () => undefined,
      clearBrain: () => undefined,
    },
    minds: new Map(), list: [], honking: new Set(), off: [],
  };
  const service: NpcService = {
    setBrain(c: Character, brain: BrainSpec) {
      remove(g, c.id);
      const m = new Mind(g.env, c, brain);
      m.last = ctx.clock.time;
      g.minds.set(c.id, m);
      g.list.push(m);
    },
    clearBrain: (c) => remove(g, c.id),
    attitude: g.env.attitude,
    setAttitude: (a, b, value) => void attitudes.set(pair(a, b), value),
    alarm(pos: Vec3Like, radius: number, source: Entity | null = null) {
      const out: Entity[] = [];
      for (const e of ctx.entities.near(pos, radius, 'character', out)) {
        if (e !== source) g.minds.get(e.id)?.hear(pos, Math.hypot(e.position.x - pos.x, e.position.z - pos.z) / radius, source);
      }
    },
  };
  g.env.setBrain = (c, b) => service.setBrain(c, b);
  g.env.clearBrain = (c) => service.clearBrain(c);
  ctx.provide('npcs', service);
  g.off.push(
    ctx.events.on('combat:shot', ({ shooter, from, noise }) => { if (noise > 0) service.alarm(from, noise, shooter); }),
    ctx.events.on('combat:explosion', ({ pos, radius, source }) => service.alarm(pos, Math.max(45, radius * 7), source)),
    ctx.events.on('vehicle:impact', ({ vehicle, point, dv }) => { if (dv > 3) service.alarm(point, 16 + dv, vehicle.driver); }),
    ctx.events.on('entity:damaged', ({ entity, info }) => {
      if (entity.kind !== 'character') return;
      g.minds.get(entity.id)?.hurt(info.source ?? null, info.kind === 'vehicle');
      if (info.kind === 'melee' || info.kind === 'bullet') service.alarm(entity.position, 11, info.source);
    }),
    ctx.events.on('entity:died', ({ entity, info }) => { if (entity.kind === 'character') service.alarm(entity.position, 24, info.source); }),
    ctx.events.on('entity:removed', ({ entity }) => {
      if (entity.kind === 'character') remove(g, entity.id);
      else if (entity.kind === 'vehicle') driveEnv(ctx).pilots.get(entity.id)?.release();
    }),
  );
  return g;
};

const npcSystem: GameSystem = {
  id: 'npc',
  order: ORDER.AI,
  provides: ['npcs'],
  requires: ['world', 'characters'],
  uses: ['vehicles', 'signals', 'player', 'physics'],
  init(ctx) {
    games.set(ctx, createState(ctx));
  },
  fixedUpdate(ctx) {
    const g = games.get(ctx)!;
    const { tick, time } = ctx.clock;
    if (tick % 6 === 0) watchTraffic(g);
    const focus = ctx.tryGet('player')?.position;
    for (let i = 0; i < g.list.length; i++) {
      const m = g.list[i], kind = m.active.kind;
      if (kind !== 'drive' && kind !== 'attack') {
        const far = focus && Math.abs(m.c.position.x - focus.x) + Math.abs(m.c.position.z - focus.z) > NEAR;
        if ((tick + m.c.id) % (far ? 12 : 3) && m.next !== 0) continue;
      }
      m.next = 1;
      m.update(time - m.last);
      m.last = time;
    }
  },
  dispose(ctx) {
    const g = games.get(ctx);
    if (!g) return;
    for (const off of g.off) off();
    for (const m of [...g.list]) remove(g, m.c.id);
    games.delete(ctx);
  },
};

export default npcSystem;
