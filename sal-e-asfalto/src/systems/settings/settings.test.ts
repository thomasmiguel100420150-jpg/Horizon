import { afterAll, describe, expect, it } from 'vitest';
import { getLang, setLang } from '../../core/i18n';
import { createTestGame } from '../../core/testing';
import { DEFAULTS, Settings, STORAGE_KEY, type Store } from './store';

const memory = (seed: Record<string, string> = {}): Store => {
  const map = new Map(Object.entries(seed));
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); } };
};

afterAll(() => setLang('pt'));

describe('settings', () => {
  it('keeps the choices between visits and applies the language', () => {
    const store = memory(), first = new Settings(store);
    const changed: string[] = [];
    first.onChange((k) => changed.push(k));
    first.set('lang', 'en');
    first.set('touchLayout', 'left');
    first.set('volMusic', 7);
    first.set('vibration', false);
    expect(changed).toEqual(['lang', 'touchLayout', 'volMusic', 'vibration']);
    expect(getLang()).toBe('en');
    setLang('pt');
    const again = new Settings(store);
    expect(again.data).toMatchObject({ lang: 'en', touchLayout: 'left', volMusic: 1, vibration: false });
    expect(getLang()).toBe('en');
  });

  it('survives broken, foreign and refused storage', () => {
    expect(new Settings(memory({ [STORAGE_KEY]: '{oops' })).data).toEqual(DEFAULTS);
    const odd = new Settings(memory({ [STORAGE_KEY]: JSON.stringify({ quality: 'insane', volSfx: 'loud', sensTouch: -4, extra: 1 }) }));
    expect(odd.data).toEqual({ ...DEFAULTS, sensTouch: 0.2 });
    const full = new Settings({ getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } });
    full.set('units', 'mph');
    expect(full.data.units).toBe('mph');
  });

  it('is provided to the game and drives the graphics tier', async () => {
    const game = await createTestGame({ only: ['settings', 'render'] });
    const settings = game.get('settings'), render = game.get('render');
    expect(settings.data.touchLayout).toBe('right');
    settings.set('quality', 'low');
    expect(render.quality.tier).toBe('low');
    settings.set('quality', 'auto');
    expect(render.quality.tier).toBe('high');
    game.dispose();
  });
});
