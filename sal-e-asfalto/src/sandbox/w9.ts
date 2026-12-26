/**
 * Street life bench: the real city with traffic, people and parked cars, the player on a pavement looking along
 * the street. ?sandbox=w9  &spot=x,z  &side=-1|1  &back=1 to face the other way  &hours=h
 */
import { headingOf } from '../core/math';
import type { Sandbox } from './types';

const sandbox: Sandbox = {
  flat: false,
  systems: ['render', 'sky', 'world', 'city', 'vehicles', 'characters', 'npc', 'population', 'player', 'camera'],
  setup(game, params) {
    const world = game.get('world');
    const [x, z] = (params.get('spot') ?? '-200,470').split(',').map(Number);
    const hit = world.graph.nearest({ x, y: world.surfaceHeight(x, 500, z), z }, 200)!;
    const { tangent, point, edge } = hit;
    const side = Number(params.get('side') ?? 1), away = edge.width / 2 + edge.sidewalk * 0.55;
    const px = point.x - tangent.z * away * side, pz = point.z + tangent.x * away * side;
    const turn = params.has('back') ? Math.PI : 0;
    game.get('player').teleport({ x: px, y: world.surfaceHeight(px, point.y + 1, pz), z: pz }, headingOf(tangent.x, tangent.z) + turn);
    const time = game.tryGet('time');
    time?.set(Number(params.get('hours') ?? 16));
    time?.freeze(true);
  },
};
export default sandbox;
