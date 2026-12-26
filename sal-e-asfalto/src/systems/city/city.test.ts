import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { PlayerService } from '../../contracts/characters';
import { ORDER, type GameSystem } from '../../contracts/core';
import { districtStyles } from '../../contracts/registries';
import type { Lot } from '../../contracts/world';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';
import { syntheticLots } from '../../sandbox/w5';
import { isBuilding } from './styles';

districtStyles.add({ id: 'w5-test', district: 'coroa', buildLot: (lot, _rng, s) => s.collideBox(lot.rect.x, lot.ground, lot.rect.z, 4, 77, 4) });

const DOWN = { x: 0, y: -1, z: 0 };
const ORIGIN = { x: 0, y: 0, z: 0 };

const start = async (): Promise<{ game: Game; lots: Lot[]; player: THREE.Vector3 }> => {
  const player = new THREE.Vector3(), lots = syntheticLots();
  const extra: GameSystem[] = [
    { id: 'w5-lots', order: ORDER.WORLD + 1, requires: ['world'], init(ctx) { ctx.get('world').layout.lots.push(...lots); } },
    { id: 'w5-player', provides: ['player'], init(ctx) { ctx.provide('player', { position: player } as unknown as PlayerService); } },
  ];
  const game = await createTestGame({ only: ['city'], extra });
  game.advance(0.5);
  return { game, lots, player };
};

const heightAt = (game: Game, x: number, z: number): number => game.physics.raycast({ x, y: 400, z }, DOWN, 500)?.point.y ?? 0;

/** The real map, everything built; `blocked` only counts what the city put there. */
const realCity = async (): Promise<{ game: Game; blocked: (pos: THREE.Vector3, half: [number, number, number], heading?: number) => boolean }> => {
  const before = new Set<number>();
  const record: GameSystem = {
    id: 'w5-record', requires: ['world'], init(ctx) { ctx.get('physics').world.colliders.forEach((c) => before.add(c.handle)); },
  };
  const game = await createTestGame({ only: ['city'], flat: false, extra: [record] });
  game.get('city').ensure(ORIGIN, 1e5);
  game.fixedStep();
  const blocked = (pos: THREE.Vector3, [x, y, z]: [number, number, number], heading = 0): boolean => game.physics.overlapBox(
    { x: pos.x, y: pos.y + y + 0.3, z: pos.z }, { x, y, z }, { x: 0, y: Math.sin(heading / 2), z: 0, w: Math.cos(heading / 2) },
    { filter: (c) => !before.has(c.handle) },
  ).length > 0;
  return { game, blocked };
};

describe('city in the real map', () => {
  it('leaves places, parking spots, lanes and footpaths clear', async () => {
    const { game, blocked } = await realCity();
    const world = game.get('world'), car: [number, number, number] = [1, 0.6, 2.2], person: [number, number, number] = [0.25, 0.7, 0.25];
    const bad: string[] = [];
    for (const poi of world.layout.pois) {
      if (blocked(poi.pos, person)) bad.push(`poi ${poi.id}`);
      if (blocked(poi.park.pos, car, poi.park.heading)) bad.push(`park ${poi.id}`);
    }
    world.layout.parking.forEach((p, i) => { if (blocked(p.pos, car, p.heading)) bad.push(`parking ${i} lot ${p.lot}`); });
    const pos = new THREE.Vector3(), tangent = new THREE.Vector3();
    for (const e of world.graph.edges) {
      for (const dir of e.oneWay ? [1] as const : [1, -1] as const) {
        for (let at = 4; at < e.length - 4; at += 9) {
          world.graph.laneAt(e, dir, 0, at, pos, tangent);
          if (blocked(pos, car, Math.atan2(tangent.x, tangent.z))) bad.push(`lane ${e.id} ${at.toFixed(0)}`);
        }
      }
    }
    for (const link of world.walk.links) {
      if (link.crossing) continue;
      const a = world.walk.nodes[link.a].pos, b = world.walk.nodes[link.b].pos;
      for (let at = 0; at <= link.length; at += 3) if (blocked(pos.lerpVectors(a, b, at / link.length), person)) bad.push(`walk link ${link.id} at ${pos.x.toFixed(1)},${pos.z.toFixed(1)}`);
    }
    expect(bad.slice(0, 40), `${bad.length} blocked`).toEqual([]);
    expect(game.errors).toEqual([]);
    game.dispose();
  });
});

describe('city', () => {
  it('builds the same colliders and props every time', async () => {
    const snapshot = async (): Promise<unknown> => {
      const { game } = await start();
      const props = game.get('city').propsNear(ORIGIN, 150).map((p) => `${p.def.id} ${p.pos.x.toFixed(2)} ${p.pos.z.toFixed(2)}`).sort();
      const result = { colliders: game.physics.world.colliders.len(), props };
      expect(game.errors).toEqual([]);
      game.dispose();
      return result;
    };
    const first = await snapshot();
    expect(first).toEqual(await snapshot());
    expect((first as { props: string[] }).props.length).toBeGreaterThan(20);
  });

  it('is solid where the buildings are, headless', async () => {
    const { game, lots } = await start();
    const city = game.get('city');
    city.ensure(ORIGIN, 130);
    game.advance(0.1);
    const near = lots.filter((l) => ['centro', 'torres', 'orla', 'morro'].includes(l.district) && isBuilding(l.use) && Math.hypot(l.rect.x, l.rect.z) < 120);
    expect(near.length).toBeGreaterThan(30);
    for (const lot of near) expect(heightAt(game, lot.rect.x, lot.rect.z), `lot ${lot.id} ${lot.district} ${lot.use}`).toBeGreaterThan(2);
    expect(city.roofAt(near[0].rect.x, near[0].rect.z)).toBeGreaterThan(2);
    expect(city.propMesh('bench')).toBeNull();
    expect(game.errors).toEqual([]);
    game.dispose();
  });

  it('streams with the player and ensure() builds at once', async () => {
    const { game, lots, player } = await start();
    const lot = lots.find((l) => l.district === 'torres' && l.use === 'office')!;
    player.set(3000, 0, 3000);
    // Long enough for the hold of the initial ensure() to run out.
    game.advance(5);
    expect(heightAt(game, lot.rect.x, lot.rect.z)).toBeLessThan(1);
    expect(game.get('city').propsNear(ORIGIN, 200)).toHaveLength(0);
    game.get('city').ensure({ x: lot.rect.x, y: 0, z: lot.rect.z }, 20);
    game.fixedStep();
    expect(heightAt(game, lot.rect.x, lot.rect.z)).toBeGreaterThan(20);
    expect(game.errors).toEqual([]);
    game.dispose();
  });

  it('lets a district style replace the default look', async () => {
    const { game, lots } = await start();
    const lot = lots.find((l) => l.district === 'coroa' && isBuilding(l.use))!;
    game.get('city').ensure({ x: lot.rect.x, y: 0, z: lot.rect.z }, 20);
    game.fixedStep();
    expect(heightAt(game, lot.rect.x, lot.rect.z)).toBeCloseTo(77, 0);
    game.dispose();
  });

  it('detaches a prop: collider gone, hidden, no owner', async () => {
    const { game } = await start();
    const city = game.get('city');
    const prop = city.propsNear(ORIGIN, 150).find((p) => p.def.id === 'street_lamp')!;
    const hit = game.physics.raycast({ x: prop.pos.x, y: prop.pos.y + 1, z: prop.pos.z }, DOWN, 2)!;
    expect(city.propOf(hit.collider.handle)).toBe(prop);
    const before = game.physics.world.colliders.len();
    city.detachProp(prop);
    expect(prop.hidden).toBe(true);
    expect(city.propOf(hit.collider.handle)).toBeNull();
    expect(game.physics.world.colliders.len()).toBe(before - 1);
    expect(city.propsNear(prop.pos, 1)).not.toContain(prop);
    game.dispose();
  });
});
