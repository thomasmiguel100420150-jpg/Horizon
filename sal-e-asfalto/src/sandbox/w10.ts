/**
 * Police bench: the player at the start of the longest avenue with the law on its way.
 * ?sandbox=w10  &heat=0..5 (default 3)  &foot=1 to start without a car  &hours=h
 */
import * as THREE from 'three';
import { headingOf } from '../core/math';
import type { Sandbox } from './types';

const sandbox: Sandbox = {
  flat: false,
  systems: ['render', 'sky', 'world', 'city', 'vehicles', 'characters', 'npc', 'player', 'input', 'camera', 'combat', 'heat', 'police', 'ui', 'hud', 'audio'],
  setup(game, params) {
    const world = game.get('world'), player = game.get('player');
    const road = world.graph.edges.filter((e) => e.kind === 'avenue' && !e.elevated).reduce((a, b) => (b.length > a.length ? b : a));
    const along = new THREE.Vector3();
    const at = world.graph.laneAt(road, 1, 0, 12, new THREE.Vector3(), along);
    const heading = headingOf(along.x, along.z);
    player.teleport(at, heading);
    player.character.give('pistol');
    if (!params.has('foot')) {
      const car = game.get('vehicles').spawn('gaivota', { pos: at, heading, engineOn: true });
      player.character.enter(car, 0, { instant: true });
    }
    game.get('heat').set(Number(params.get('heat') ?? 3));
    const time = game.tryGet('time');
    time?.set(Number(params.get('hours') ?? 17.5));
    time?.freeze(true);
  },
};
export default sandbox;
