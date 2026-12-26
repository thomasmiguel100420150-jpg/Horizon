import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Device } from './device';
import { Pager } from './pager';

const running = new WeakMap<GameContext, { pager: Pager; device: Device | null }>();

const system: GameSystem = {
  id: 'pager',
  order: ORDER.UI + 1,
  provides: ['pager'],
  uses: ['ui', 'input', 'save', 'time', 'audio'],
  init(ctx) {
    const pager = new Pager(ctx), ui = ctx.tryGet('ui'), layer = ui?.layer('panel');
    const device = ui && layer ? new Device(layer, (id, text) => ui.css(id, text), () => pager.open()) : null;
    pager.onMessage = device ? (from, text) => device.show(from, text) : undefined;
    running.set(ctx, { pager, device });
    ctx.provide('pager', pager);
    ctx.tryGet('save')?.register('pager', { save: () => pager.save(), load: (d) => { device?.hide(); pager.load(d); } });
  },
  lateUpdate(ctx) {
    const { pager, device } = running.get(ctx)!, menu = !!ctx.tryGet('ui')?.menuOpen;
    if (ctx.tryGet('input')?.tapped('pager') && !menu) pager.open();
    device?.frame(ctx.clock.realDt, ctx.flow.state === 'playing' && !menu, pager.unread);
  },
  dispose(ctx) {
    running.get(ctx)?.device?.dispose();
    running.delete(ctx);
  },
};
export default system;
