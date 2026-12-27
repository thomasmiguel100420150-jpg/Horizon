/** Santa Maré: terrain, roads, lots, places, footpaths, traffic lights and their physics. */
import type RAPIER from '@dimforge/rapier3d-simd-compat';
import { ORDER, type GameSystem } from '../../contracts/core';
import { buildColliders } from './colliders';
import { generateCity } from './generate';
import { createSignals } from './signals';
import { createView, type CityView } from './view/view';
import { createWorld } from './world';

let colliders: RAPIER.Collider[] = [];
let view: CityView | null = null;

const system: GameSystem = {
  id: 'world',
  order: ORDER.WORLD,
  provides: ['world', 'signals'],
  uses: ['render', 'water'],
  init(ctx) {
    const city = generateCity();
    ctx.provide('world', createWorld(city));
    ctx.provide('signals', createSignals(city.roads, ctx.clock));
    colliders = buildColliders(ctx.get('physics'), city);
    if (!ctx.headless && ctx.tryGet('render')) view = createView(ctx, city);
  },
  update() {
    view?.update();
  },
  dispose(ctx) {
    const physics = ctx.get('physics');
    for (const c of colliders) physics.removeCollider(c);
    colliders = [];
    view?.dispose();
    view = null;
  },
};
export default system;
