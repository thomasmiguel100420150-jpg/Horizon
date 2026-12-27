import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { InputRuntime } from './service';

const running = new WeakMap<GameContext, InputRuntime>();

const system: GameSystem = {
  id: 'input',
  order: ORDER.INPUT,
  provides: ['input'],
  init(ctx) {
    const input = new InputRuntime(ctx);
    input.attach();
    running.set(ctx, input);
    ctx.provide('input', input);
  },
  // After every init: the UI, if there is one, owns the layer the thumb controls go in.
  ready(ctx) { running.get(ctx)?.attachTouch(); },
  fixedUpdate(ctx) { running.get(ctx)?.step(); },
  update(ctx) { running.get(ctx)?.frame(); },
  dispose(ctx) { running.get(ctx)?.dispose(); running.delete(ctx); },
};
export default system;
