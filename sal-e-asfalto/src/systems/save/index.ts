import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { Saves, memoryStore, type Store } from './saves';
import { worldPart } from './world';

/** Private windows may refuse even to hand over localStorage: the game then keeps saves for the session only. */
const browserStore = (): Store => {
  try { return window.localStorage ?? memoryStore(); } catch { return memoryStore(); }
};

/** Tests pass their own store to carry a save from one game into another. */
export const createSaveSystem = (store?: Store): GameSystem => {
  const running = new WeakMap<GameContext, { saves: Saves; off: Array<() => void> }>();
  return {
    id: 'save',
    order: ORDER.MISSIONS + 2,
    provides: ['save'],
    uses: ['time', 'player', 'world', 'camera'],
    init(ctx) {
      const saves = new Saves(ctx, store ?? (ctx.headless ? memoryStore() : browserStore()));
      ctx.provide('save', saves);
      saves.register('world', worldPart(ctx));
      const soon = (): void => saves.touch();
      const off = [
        ctx.events.on('mission:stage', soon), ctx.events.on('mission:completed', soon),
        ctx.events.on('money:changed', soon), ctx.events.on('player:respawned', soon),
      ];
      if (!ctx.headless) {
        const hidden = (): void => { if (document.visibilityState === 'hidden') saves.flush(); };
        const leave = (): void => saves.flush();
        document.addEventListener('visibilitychange', hidden);
        window.addEventListener('pagehide', leave);
        off.push(() => document.removeEventListener('visibilitychange', hidden), () => window.removeEventListener('pagehide', leave));
      }
      running.set(ctx, { saves, off });
    },
    fixedUpdate(ctx, dt) { running.get(ctx)?.saves.step(dt); },
    dispose(ctx) {
      running.get(ctx)?.off.forEach((f) => f());
      running.delete(ctx);
    },
  };
};

export default createSaveSystem();
