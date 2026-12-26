import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { PlayerRuntime } from './service';

const running = new WeakMap<GameContext, PlayerRuntime>();

const system: GameSystem = {
  id: 'player',
  order: ORDER.PLAYER,
  provides: ['player'],
  requires: ['characters'],
  uses: ['world', 'city', 'vehicles', 'input'],
  init(ctx) {
    const player = new PlayerRuntime(ctx);
    running.set(ctx, player);
    ctx.provide('player', player);
  },
  fixedUpdate(ctx, dt) { running.get(ctx)?.step(dt); },
  dispose(ctx) { running.get(ctx)?.dispose(); running.delete(ctx); },
};
export default system;
