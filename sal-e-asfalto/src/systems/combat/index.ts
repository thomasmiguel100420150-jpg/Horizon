import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Combat } from './service';

const games = new WeakMap<GameContext, Combat>();

const system: GameSystem = {
  id: 'combat',
  order: ORDER.COMBAT,
  provides: ['combat'],
  requires: ['characters'],
  uses: ['player', 'camera', 'input', 'settings', 'npcs', 'vehicles', 'fx', 'ui', 'progress'],
  init(ctx) {
    const combat = new Combat(ctx);
    games.set(ctx, combat);
    ctx.provide('combat', combat);
  },
  fixedUpdate(ctx, dt) { games.get(ctx)!.step(dt); },
  update(ctx, dt) { if (!ctx.headless) games.get(ctx)!.frame(dt); },
  dispose(ctx) {
    games.get(ctx)?.dispose();
    games.delete(ctx);
  },
};

export default system;
