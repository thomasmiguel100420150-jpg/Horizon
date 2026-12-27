import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Title } from './title';

const running = new WeakMap<GameContext, Title>();

const system: GameSystem = {
  id: 'title',
  order: ORDER.UI + 2,
  uses: ['ui', 'save', 'time', 'weather', 'settings', 'audio', 'world', 'player'],
  init(ctx) { running.set(ctx, new Title(ctx)); },
  lateUpdate(ctx) { running.get(ctx)?.frame(); },
  dispose(ctx) {
    running.get(ctx)?.hide();
    running.delete(ctx);
  },
};
export default system;
