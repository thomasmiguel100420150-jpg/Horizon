import type { GameContext, GameSystem } from '../../contracts';
import { GameRenderer } from './service';

const running = new WeakMap<GameContext, GameRenderer>();

/** The WebGL renderer, quality tiers and screen effects. Lights and sky belong to the 'sky' system. */
const system: GameSystem = {
  id: 'render',
  provides: ['render'],
  init(ctx) {
    const renderer = new GameRenderer(ctx);
    running.set(ctx, renderer);
    ctx.provide('render', renderer);
  },
  update(ctx) {
    const renderer = running.get(ctx);
    if (!renderer) return;
    renderer.uniforms.uTime.value = ctx.clock.time;
    renderer.frame(ctx.clock.realDt);
  },
  dispose(ctx) {
    running.get(ctx)?.dispose();
    running.delete(ctx);
  },
};
export default system;
