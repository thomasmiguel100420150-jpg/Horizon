import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Pause } from './pause';
import { UiRuntime } from './service';

const running = new WeakMap<GameContext, { ui: UiRuntime; pause: Pause }>();

const system: GameSystem = {
  id: 'ui',
  order: ORDER.UI,
  provides: ['ui'],
  uses: ['settings', 'input'],
  init(ctx) {
    const ui = new UiRuntime(ctx);
    ui.mount();
    running.set(ctx, { ui, pause: new Pause(ctx, ui) });
    ctx.provide('ui', ui);
  },
  ready(ctx) { running.get(ctx)?.pause.watch(); },
  lateUpdate(ctx, dt) { running.get(ctx)?.ui.frame(dt); },
  dispose(ctx) {
    const it = running.get(ctx);
    it?.pause.dispose();
    it?.ui.dispose();
    running.delete(ctx);
  },
};
export default system;
