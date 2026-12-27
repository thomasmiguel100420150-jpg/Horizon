import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { InteractRuntime } from './service';

const running = new WeakMap<GameContext, InteractRuntime>();

const system: GameSystem = {
  id: 'interact',
  // Just after the player, so it sees this step's position and buttons.
  order: ORDER.PLAYER + 1,
  provides: ['interact'],
  uses: ['player', 'input', 'ui'],
  init(ctx) {
    const interact = new InteractRuntime(ctx);
    running.set(ctx, interact);
    ctx.provide('interact', interact);
  },
  fixedUpdate(ctx, dt) { running.get(ctx)?.step(dt); },
  dispose(ctx) { running.delete(ctx); },
};
export default system;
