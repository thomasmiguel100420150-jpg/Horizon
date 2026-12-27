import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { onLangChange } from '../../core/i18n';
import { Settings, type Store } from './store';

const browserStore = (): Store | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};

/** The input system vibrates on its own, so the player's switch is enforced at the browser call. */
const guardVibration = (settings: Settings): (() => void) => {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const real = nav?.vibrate;
  if (!nav || !real) return () => {};
  Object.defineProperty(nav, 'vibrate', { configurable: true, value: (pattern: Parameters<Navigator['vibrate']>[0]) => settings.data.vibration && real.call(nav, pattern) });
  return () => { delete (nav as { vibrate?: unknown }).vibrate; };
};

const running = new WeakMap<GameContext, { settings: Settings; offs: Array<() => void> }>();

const system: GameSystem = {
  id: 'settings',
  order: ORDER.TIME - 10,
  provides: ['settings'],
  init(ctx) {
    const settings = new Settings(ctx.headless ? null : browserStore());
    const offs: Array<() => void> = [];
    running.set(ctx, { settings, offs });
    ctx.provide('settings', settings);
    if (ctx.headless) return;
    const tag = (): void => { document.documentElement.lang = settings.data.lang === 'pt' ? 'pt-BR' : 'en'; };
    tag();
    offs.push(onLangChange(tag), guardVibration(settings));
  },
  ready(ctx) {
    const render = ctx.tryGet('render'), it = running.get(ctx);
    if (!render || !it) return;
    const apply = (): void => render.setTier(it.settings.data.quality);
    // ?q= in the address wins at start: tools rely on it.
    if (!ctx.params.has('q')) apply();
    it.offs.push(it.settings.onChange((key) => { if (key === 'quality') apply(); }));
  },
  dispose(ctx) {
    for (const off of running.get(ctx)?.offs ?? []) off();
    running.delete(ctx);
  },
};
export default system;
