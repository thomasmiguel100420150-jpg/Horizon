import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Clock } from './clock';
import { SkyVisuals } from './visuals';

const games = new WeakMap<GameContext, { clock: Clock; visuals?: SkyVisuals }>();

/** The clock, and the light of Santa Maré that follows it. */
const system: GameSystem = {
  id: 'sky',
  order: ORDER.TIME,
  provides: ['time'],
  requires: ['render'],
  uses: ['weather', 'camera', 'player', 'world'],
  init(ctx) {
    const clock = new Clock((hour, day) => ctx.events.emit('time:hour', { hour, day }));
    ctx.provide('time', clock);
    games.set(ctx, { clock });
  },
  ready(ctx) {
    const game = games.get(ctx)!;
    const render = ctx.get('render');
    if (render.renderer) game.visuals = new SkyVisuals(ctx, game.clock, render);
  },
  fixedUpdate(ctx, dt) { games.get(ctx)?.clock.advance(dt); },
  update(ctx, dt) { games.get(ctx)?.visuals?.update(dt); },
  dispose(ctx) {
    games.get(ctx)?.visuals?.dispose();
    games.delete(ctx);
  },
};
export default system;
