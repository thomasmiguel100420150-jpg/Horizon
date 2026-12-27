import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Heat } from './service';

const games = new WeakMap<GameContext, Heat>();

const system: GameSystem = {
  id: 'heat',
  order: ORDER.AI - 2,
  provides: ['heat'],
  requires: ['characters'],
  uses: ['player', 'map', 'progress', 'vehicles'],
  init(ctx) {
    const heat = new Heat(ctx);
    games.set(ctx, heat);
    ctx.provide('heat', heat);
  },
  fixedUpdate(ctx, dt) { games.get(ctx)!.step(dt); },
  dispose(ctx) {
    games.get(ctx)?.dispose();
    games.delete(ctx);
  },
};

export default system;
