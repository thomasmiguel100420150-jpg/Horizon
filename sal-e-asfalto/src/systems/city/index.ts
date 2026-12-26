import { ORDER, type GameContext, type GameSystem } from '../../contracts/core';
import { City, createLook } from './service';

const cities = new WeakMap<GameContext, City>();

/** Buildings, street furniture, their colliders and the lights of Santa Maré at night. */
const system: GameSystem = {
  id: 'city',
  order: ORDER.PROPS,
  provides: ['city'],
  requires: ['world'],
  uses: ['render', 'player', 'time', 'signals', 'camera'],
  async init(ctx) {
    const city = new City(ctx, await createLook(ctx));
    cities.set(ctx, city);
    ctx.provide('city', city);
  },
  ready(ctx) { cities.get(ctx)?.reload(); },
  fixedUpdate(ctx) { cities.get(ctx)?.step(); },
  update(ctx) { cities.get(ctx)?.frame(); },
  dispose(ctx) {
    cities.get(ctx)?.dispose();
    cities.delete(ctx);
  },
};
export default system;
