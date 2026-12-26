import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { ActionId } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';

const tap = (game: Game, id: ActionId): void => {
  game.get('input').fake({ down: [id] });
  game.advance(2 / 60);
  game.get('input').fake(null);
  game.advance(2 / 60);
};
const flat = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

describe('map', () => {
  it('draws a road route to the waypoint and drops it on arrival', async () => {
    const game = await createTestGame({ only: ['map'] });
    const map = game.get('map'), graph = game.get('world').graph;
    expect(map.route).toBeNull();
    const goal = new THREE.Vector3(230, 0, 180);
    map.waypoint = goal;
    const route = map.route!;
    expect(flat(route.at(-1)!, goal)).toBeLessThan(4);
    // Every point but the last lies on a road.
    expect(route.length).toBeGreaterThan(5);
    for (const p of route.slice(0, -1)) expect(graph.nearest(p, 10)).not.toBeNull();
    map.waypoint = null;
    expect(map.route).toBeNull();
    map.waypoint = new THREE.Vector3(5, 0, 3);
    game.advance(0.1);
    expect(map.waypoint).toBeNull();
    expect(map.route).toBeNull();
    game.dispose();
  });

  it('routes to the newest blip that asks for it, but the waypoint wins', async () => {
    const game = await createTestGame({ only: ['map'] });
    const map = game.get('map');
    map.set({ id: 'a', at: { x: 200, y: 0, z: 0 }, icon: 'mission' });
    expect(map.route).toBeNull();
    map.set({ id: 'b', at: { x: -240, y: 0, z: 120 }, icon: 'objective', route: true });
    expect(flat(map.route!.at(-1)!, { x: -240, z: 120 })).toBeLessThan(4);
    map.waypoint = new THREE.Vector3(120, 0, -240);
    expect(flat(map.route!.at(-1)!, { x: 120, z: -240 })).toBeLessThan(4);
    map.waypoint = null;
    expect(flat(map.route!.at(-1)!, { x: -240, z: 120 })).toBeLessThan(4);
    map.remove('b');
    expect(map.route).toBeNull();
    expect(map.blips().map((b) => b.id)).toEqual(['a']);
    game.dispose();
  });

  it('marks a destination on the full map with the keys alone', async () => {
    const game = await createTestGame({ only: ['map', 'ui', 'input', 'settings'] });
    const map = game.get('map'), ui = game.get('ui');
    tap(game, 'map');
    expect(ui.menuOpen).toBe(true);
    expect(game.flow.state).toBe('paused');
    game.get('input').fake({ axes: { move_x: 1 } });
    game.advance(0.4);
    game.get('input').fake(null);
    tap(game, 'confirm');
    expect(map.waypoint!.x).toBeGreaterThan(150);
    expect(map.route!.length).toBeGreaterThan(2);
    tap(game, 'map');
    expect(ui.menuOpen).toBe(false);
    expect(game.flow.state).toBe('playing');
    expect(game.errors).toEqual([]);
    game.dispose();
  });
});
