import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Police } from './force';

const games = new WeakMap<GameContext, Police>();

const system: GameSystem = {
  id: 'police',
  order: ORDER.AI - 1,
  requires: ['characters', 'vehicles', 'npcs', 'heat', 'player'],
  uses: ['world', 'camera', 'map', 'progress', 'render'],
  init(ctx) { games.set(ctx, new Police(ctx)); },
  fixedUpdate(ctx, dt) { games.get(ctx)!.step(dt); },
  dispose(ctx) {
    games.get(ctx)?.dispose();
    games.delete(ctx);
  },
};

export default system;
