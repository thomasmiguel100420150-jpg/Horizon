import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Character, DrivePlan, GameSystem, PlayerService, Vehicle } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';

/** Flat test city: nodes every 120 m from -240 to 240; the ones at odd/odd grid places have lights. */
const player = new THREE.Vector3();
const fakePlayer: GameSystem = {
  id: 'player-fake',
  provides: ['player'],
  init(ctx) { ctx.provide('player', { position: player, lastVehicle: null } as unknown as PlayerService); },
};

let game: Game;
const boot = async (...only: string[]): Promise<Game> => {
  game = await createTestGame({ only, extra: [fakePlayer] });
  for (const v of [...game.get('vehicles').list()]) v.dispose();
  return game;
};
afterEach(() => {
  expect(game.errors).toEqual([]);
  game.dispose();
});

/** A car in the right-hand lane of the street that starts at `node` heading east. */
const carAt = (node: number, s: number): Vehicle => {
  const { graph } = game.get('world');
  const edge = graph.edges.find((e) => e.a === node && graph.nodes[e.b].pos.z === graph.nodes[e.a].pos.z)!;
  const tangent = new THREE.Vector3();
  const pos = graph.laneAt(edge, 1, 0, s, new THREE.Vector3(), tangent);
  return game.get('vehicles').spawn('gaivota', { pos, heading: Math.atan2(tangent.x, tangent.z), role: 'mission' });
};
const drive = (v: Vehicle, plan: DrivePlan = { kind: 'cruise' }): Character => {
  const c = game.get('characters').spawn({ pos: v.position, archetype: 'civ_casual' });
  expect(c.enter(v, 0, { instant: true })).toBe(true);
  game.get('npcs').setBrain(c, { kind: 'drive', vehicle: v, plan });
  return c;
};

/** Distance from a point to the nearest stretch of pavement. */
const offPath = (p: THREE.Vector3): number => {
  const { walk } = game.get('world');
  let best = Infinity;
  const line = new THREE.Line3(), q = new THREE.Vector3(), flat = new THREE.Vector3(p.x, 0, p.z);
  for (const l of walk.links) {
    line.set(walk.nodes[l.a].pos, walk.nodes[l.b].pos);
    best = Math.min(best, line.closestPointToPoint(flat, true, q).distanceTo(flat));
  }
  return best;
};

describe('driving', () => {
  it('keeps to the right-hand lane for half a minute, turning at junctions', async () => {
    await boot('vehicles', 'characters', 'npc');
    player.set(-200, 0, -240);
    const v = carAt(0, 20);
    drive(v);
    const { graph } = game.get('world');
    let worst = 0, run = 0, wrongSide = 0, samples = 0;
    const last = v.position.clone();
    game.advance(30, () => {
      run += last.distanceTo(v.position);
      last.copy(v.position);
      const hit = graph.nearest(v.position, 30)!;
      worst = Math.max(worst, hit.distance);
      if (graph.nodes.some((n) => n.pos.distanceTo(v.position) < 22)) return;
      samples++;
      const right = -(v.position.x - hit.point.x) * Math.cos(v.heading) + (v.position.z - hit.point.z) * Math.sin(v.heading);
      if (right < 0.6 || right > 3) wrongSide++;
    });
    expect(run).toBeGreaterThan(170);
    expect(worst).toBeLessThan(4.6);
    expect(wrongSide / samples).toBeLessThan(0.03);
  });

  it('waits at a red light and goes on green', async () => {
    await boot('vehicles', 'characters', 'npc');
    player.set(-160, 0, -120);
    game.advance(11.5);
    const v = carAt(5, 45);
    drive(v);
    game.advance(10);
    expect(Math.abs(v.speed)).toBeLessThan(0.2);
    expect(v.position.x).toBeGreaterThan(-141);
    expect(v.position.x).toBeLessThan(-132);
    const waited = v.position.clone();
    game.advance(9);
    expect(v.position.distanceTo(waited)).toBeGreaterThan(14);
  });

  it('stops short of a stopped car, then goes round it', async () => {
    await boot('vehicles', 'characters', 'npc');
    player.set(-200, 0, -240);
    const stopped = carAt(0, 70), v = carAt(0, 18);
    drive(v);
    let bumps = 0;
    game.events.on('vehicle:impact', () => { bumps++; });
    game.advance(11);
    expect(Math.abs(v.speed)).toBeLessThan(0.3);
    const gap = stopped.position.x - v.position.x - v.spec.size.length;
    expect(gap).toBeGreaterThan(0.6);
    expect(gap).toBeLessThan(6);
    game.advance(14);
    expect(bumps).toBe(0);
    expect(v.position.x).toBeGreaterThan(stopped.position.x + 6);
  });
});

describe('people', () => {
  it('run from a blast and then carry on', async () => {
    await boot('vehicles', 'characters', 'npc');
    player.set(-200, 0, -240);
    const npcs = game.get('npcs');
    const c = game.get('characters').spawn({ pos: { x: -180, y: 0, z: -234.8 }, archetype: 'civ_casual' });
    npcs.setBrain(c, { kind: 'wander' });
    game.advance(2);
    const blast = c.position.clone().add(new THREE.Vector3(2, 0, 0));
    npcs.alarm(blast, 30);
    game.advance(6);
    expect(c.position.distanceTo(blast)).toBeGreaterThan(12);
    expect(offPath(c.position)).toBeLessThan(2);
    game.advance(12);
    expect(c.speed).toBeLessThan(2);
  });
});

describe('population', () => {
  it('fills the streets, keeps people on the pavements, and nothing jams or breaks', async () => {
    await boot('population');
    player.set(-120, 0, -120);
    game.advance(3);
    const population = game.get('population');
    expect(population.counts.cars).toBeGreaterThan(10);
    expect(population.counts.peds).toBeGreaterThan(15);
    expect(population.counts.cars).toBeLessThanOrEqual(30);
    expect(population.counts.peds).toBeLessThanOrEqual(40);
    const stood = new Map<number, { at: THREE.Vector3; since: number }>();
    let longest = 0, astray = 0, seen = 0, broken = 0;
    for (let i = 1; i <= 30; i++) {
      game.advance(2);
      const now = game.clock.time;
      for (const v of game.get('vehicles').list()) {
        if (!Number.isFinite(v.position.x + v.position.y + v.position.z) || v.position.y < -1) broken++;
        if (v.role !== 'traffic') continue;
        const s = stood.get(v.id);
        if (!s || s.at.distanceTo(v.position) > 3) stood.set(v.id, { at: v.position.clone(), since: now });
        else longest = Math.max(longest, now - s.since);
      }
      for (const c of game.get('characters').list()) {
        if (!Number.isFinite(c.position.x + c.position.y + c.position.z)) broken++;
        if (c.vehicle || !c.alive || !c.tags.has('ambient')) continue;
        seen++;
        if (offPath(c.position) > 2.5) astray++;
      }
    }
    expect(broken).toBe(0);
    expect(longest).toBeLessThan(40);
    expect(astray / seen).toBeLessThan(0.03);
  });

  it('gives up a stolen car, and its driver runs off', async () => {
    await boot('population');
    player.set(-120, 0, -120);
    game.advance(3);
    const vehicles = game.get('vehicles'), characters = game.get('characters');
    const car = vehicles.list().find((v) => v.role === 'traffic' && !v.body.isSleeping())!;
    // Bring the player to it, so that it has someone at the wheel.
    player.copy(car.position);
    game.advance(1.5);
    const driver = car.driver!;
    expect(driver).toBeTruthy();
    const thief = characters.spawn({ pos: car.position, faction: 'player', tags: ['thief'] });
    expect(thief.enter(car, 0, { instant: true, steal: true })).toBe(true);
    const from = car.position.clone();
    game.advance(6);
    expect(car.driver).toBe(thief);
    // Nobody but the thief drives it now.
    expect(car.controls.throttle).toBe(0);
    expect(driver.position.distanceTo(from)).toBeGreaterThan(8);
  });

  it('moves with the player and respects a cleared area', async () => {
    await boot('population');
    player.set(-200, 0, -200);
    game.advance(3);
    const population = game.get('population');
    player.set(200, 0, 200);
    game.events.emit('player:teleported', { pos: player });
    game.advance(3);
    const ambient = () => [
      ...game.get('vehicles').list().filter((v) => v.role === 'traffic'),
      ...game.get('characters').list().filter((c) => c.tags.has('ambient')),
    ];
    for (const e of ambient()) expect(Math.hypot(e.position.x - 200, e.position.z - 200)).toBeLessThan(230);
    expect(population.counts.cars).toBeGreaterThan(8);
    const undo = population.clearArea(player, 80);
    for (const e of ambient()) expect(Math.hypot(e.position.x - 200, e.position.z - 200)).toBeGreaterThan(80);
    let intruders = 0;
    const off = game.events.on('entity:added', ({ entity }) => {
      if (Math.hypot(entity.position.x - 200, entity.position.z - 200) < 80) intruders++;
    });
    game.advance(4);
    expect(intruders).toBe(0);
    off();
    undo();
    population.trafficScale = population.pedScale = 0;
    player.set(-200, 0, -200);
    game.events.emit('player:teleported', { pos: player });
    game.advance(3);
    expect(population.counts).toEqual({ cars: 0, peds: 0, parked: 0 });
  });

  it('works in the city: cars stay on the road and people cross when the light lets them', async () => {
    game = await createTestGame({ only: ['population'], extra: [fakePlayer], flat: false });
    player.set(-200, 3, 492);
    const world = game.get('world'), signals = game.get('signals'), population = game.get('population');
    const crossings = world.walk.links.filter((l) => l.crossing && l.roadNode !== null && l.roadEdge !== null && world.graph.nodes[l.roadNode].signal);
    const line = new THREE.Line3(), q = new THREE.Vector3();
    const on = new Set<string>();
    let started = 0, jumped = 0, offRoad = 0, cars = 0;
    game.advance(2);
    expect(population.counts.cars).toBeGreaterThan(10);
    expect(population.counts.peds).toBeGreaterThan(15);
    game.advance(40, () => {
      if (game.clock.tick % 12) return;
      for (const c of game.get('characters').list()) {
        if (c.vehicle || !c.tags.has('ambient')) continue;
        for (const l of crossings) {
          const a = world.walk.nodes[l.a].pos;
          if (Math.abs(a.x - c.position.x) > 30 || Math.abs(a.z - c.position.z) > 30) continue;
          line.set(a, world.walk.nodes[l.b].pos);
          const t = line.closestPointToPointParameter(c.position, true);
          const key = `${c.id}:${l.id}`;
          if (t < 0.15 || t > 0.85 || line.at(t, q).distanceTo(c.position) > 1) continue;
          if (!on.has(key)) {
            started++;
            // Just stepped on: the light was right a moment ago.
            if (!signals.walkOpen(l.roadNode!, l.roadEdge!) && (t < 0.3 || t > 0.7)) jumped++;
          }
          on.add(key);
        }
      }
      for (const v of game.get('vehicles').list()) {
        if (v.role !== 'traffic') continue;
        cars++;
        const hit = world.graph.nearest(v.position, 40);
        if (!hit || hit.distance > hit.edge.width / 2 + 2.5) offRoad++;
      }
    });
    expect(offRoad / cars).toBeLessThan(0.01);
    expect(started).toBeGreaterThan(0);
    expect(jumped / started).toBeLessThan(0.1);
  });
});
