/**
 * Ambient life round the player: traffic, people on foot and parked cars, spawned and removed out of sight,
 * thinned by district and hour and capped by the render quality.
 */
import { ORDER, type GameContext, type GameSystem, type PopulationService, type QualitySettings, type Vec3Like, type Vehicle } from '../../contracts';
import { driveEnv } from '../npc/drive/autopilot';
import { peopleAt, trafficAt } from './density';
import { claimed, type Env, type Zone } from './env';
import { Parked } from './parked';
import { Peds } from './peds';
import { Traffic } from './traffic';
import { View } from './view';

const DEFAULT_CAPS = { trafficMax: 30, pedMax: 40 } as QualitySettings;
/** Parked cars for every car allowed on the move. */
const PARKED_SHARE = 0.6;

interface State {
  env: Env;
  traffic: Traffic;
  peds: Peds;
  parked: Parked;
  service: PopulationService;
  off: (() => void)[];
}
const games = new WeakMap<GameContext, State>();

const sweep = (g: State): void => {
  const { loose, view, ctx } = g.env;
  const player = ctx.tryGet('player');
  for (const v of loose) {
    if (!v.alive) loose.delete(v);
    else if (!v.driver && !claimed(v) && v !== player?.lastVehicle && view.distance(v.position) > 150 && view.hidden(v.position)) {
      loose.delete(v);
      v.dispose();
    }
  }
};

const create = (ctx: GameContext): State => {
  const env: Env = {
    ctx, world: ctx.get('world'), vehicles: ctx.get('vehicles'), characters: ctx.get('characters'), npcs: ctx.get('npcs'),
    drive: driveEnv(ctx), view: new View(ctx), rng: ctx.rng.fork('population'), zones: [], loose: new Set(), fill: -1,
  };
  const peds = new Peds(env);
  const traffic = new Traffic(env, (c) => peds.adopt(c));
  const parked = new Parked(env);
  const service: PopulationService = {
    trafficScale: 1,
    pedScale: 1,
    clearArea(center: Vec3Like, radius: number) {
      const zone: Zone = { x: center.x, z: center.z, radius };
      env.zones.push(zone);
      traffic.clear();
      peds.clear();
      parked.clear();
      for (const v of env.loose) {
        if (v.alive && !v.driver && !claimed(v) && Math.hypot(v.position.x - zone.x, v.position.z - zone.z) < radius) v.dispose();
      }
      return () => {
        const i = env.zones.indexOf(zone);
        if (i >= 0) env.zones.splice(i, 1);
      };
    },
    get counts() { return { cars: traffic.cars.length, peds: peds.list.length, parked: parked.count }; },
  };
  ctx.provide('population', service);
  const gameplayVehicle = (v: Vehicle): boolean => v.persistent || v.role === 'mission';
  const off = [
    ctx.events.on('character:entered', ({ character, vehicle, seat }) => {
      if (seat !== 0) return;
      traffic.taken(vehicle, character);
      if (!character.tags.has('ambient')) parked.taken(vehicle);
    }),
    ctx.events.on('vehicle:impact', ({ vehicle, other, dv }) => {
      if (!gameplayVehicle(vehicle)) traffic.hit(vehicle, other, dv);
    }),
    ctx.events.on('combat:shot', ({ shooter, from, noise }) => { if (noise > 0) traffic.frighten(from, Math.min(noise, 45), shooter); }),
    ctx.events.on('combat:explosion', ({ pos, source }) => traffic.frighten(pos, 70, source)),
    ctx.events.on('entity:damaged', ({ entity, info }) => {
      if (entity.kind === 'vehicle' && info.kind === 'bullet') traffic.frighten(entity.position, 4, info.source ?? null);
    }),
    ctx.events.on('player:teleported', () => { env.fill = ctx.clock.time + 1.5; }),
    ctx.events.on('entity:removed', ({ entity }) => {
      traffic.gone(entity);
      peds.gone(entity);
      parked.gone(entity);
      if (entity.kind === 'vehicle') env.loose.delete(entity as Vehicle);
    }),
  ];
  return { env, traffic, peds, parked, service, off };
};

const populationSystem: GameSystem = {
  id: 'population',
  order: ORDER.AI + 1,
  provides: ['population'],
  requires: ['world', 'vehicles', 'characters', 'npcs'],
  uses: ['signals', 'player', 'render', 'time', 'physics'],
  init(ctx) {
    games.set(ctx, create(ctx));
  },
  fixedUpdate(ctx, dt) {
    const g = games.get(ctx)!;
    const { env, traffic, peds, parked, service } = g;
    const { tick, time } = ctx.clock;
    env.view.update();
    // The first seconds fill the streets around the player, who has not looked yet.
    if (env.fill < 0) env.fill = time + 1.5;
    const caps = ctx.tryGet('render')?.quality ?? DEFAULT_CAPS;
    const hours = ctx.tryGet('time')?.hours ?? 12;
    const district = env.world.districtAt(env.view.focus.x, env.view.focus.z);
    const cars = Math.round(caps.trafficMax * service.trafficScale * trafficAt(hours) * (0.2 + 0.8 * district.traffic));
    const people = Math.round(caps.pedMax * service.pedScale * peopleAt(hours) * (0.2 + 0.8 * district.peds));
    const still = Math.round(caps.trafficMax * PARKED_SHARE * Math.min(1, service.trafficScale));
    traffic.step(dt, cars);
    peds.step(people);
    const burst = time < env.fill;
    // At most one new thing of each kind per tick, so no step ever stalls.
    if (tick % (burst ? 1 : 6) === 0 && traffic.cars.length < cars) traffic.trySpawn();
    if (tick % (burst ? 1 : 8) === 3 % (burst ? 1 : 8) && peds.list.length < people) peds.trySpawn(people - peds.list.length);
    if (tick % (burst ? 2 : 30) === 1) parked.step(still, burst ? 1 : 2);
    if (tick % 90 === 7) sweep(g);
  },
  dispose(ctx) {
    const g = games.get(ctx);
    if (!g) return;
    for (const off of g.off) off();
    games.delete(ctx);
  },
};

export default populationSystem;
