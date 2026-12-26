import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { CameraRuntime } from './service';

const running = new WeakMap<GameContext, CameraRuntime>();

const system: GameSystem = {
  id: 'camera',
  order: ORDER.CAMERA,
  provides: ['camera'],
  init(ctx) {
    const camera = new CameraRuntime(ctx);
    running.set(ctx, camera);
    ctx.provide('camera', camera);
  },
  ready(ctx) { running.get(ctx)?.reset(); },
  postPhysics(ctx) { running.get(ctx)?.record(); },
  lateUpdate(ctx, dt, alpha) { running.get(ctx)?.frame(dt, alpha); },
  dispose(ctx) { running.get(ctx)?.dispose(); running.delete(ctx); },
};
export default system;
