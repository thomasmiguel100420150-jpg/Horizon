import { describe, expect, it } from 'vitest';
import type { ActionId, MenuItem } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';

const start = (): Promise<Game> => createTestGame({ only: ['ui', 'input', 'settings'] });
/** One press and release, with a rendered frame after each. */
const tap = (game: Game, ...ids: ActionId[]): void => {
  game.get('input').fake({ down: ids });
  game.advance(2 / 60);
  game.get('input').fake(null);
  game.advance(2 / 60);
};
/** What the Android back button and ESC send. */
const escape = (game: Game): void => tap(game, 'back', 'pause');

describe('ui', () => {
  it('logs what it says, with the buttons of the device in use', async () => {
    const game = await start(), ui = game.get('ui');
    ui.help({ pt: 'Pule com {action:jump}', en: 'Jump with {action:jump}' });
    ui.objective({ pt: 'Vá até o píer', en: 'Go to the pier' });
    ui.banner({ pt: 'FEITO!', en: 'DONE!' }, 'R$ 500', 'good');
    ui.subtitle({ who: 'cida', text: { pt: 'Ô, menina!', en: 'Hey, girl!' } });
    ui.prompt('Entrar', 'interact', 0.1);
    ui.prompt('Entrar', 'interact', 0.6);
    ui.toast('Trancado');
    expect(ui.log.map((l) => `${l.kind}: ${l.text}`)).toEqual([
      'help: Pule com ESPAÇO', 'objective: Vá até o píer', 'banner: FEITO! · R$ 500', 'subtitle: Ô, menina!', 'prompt: Entrar', 'toast: Trancado',
    ]);
    game.advance(10);
    expect(game.errors).toEqual([]);
    game.dispose();
  });

  it('walks a menu: skips what is off, adjusts, selects and closes', async () => {
    const game = await start(), ui = game.get('ui'), input = game.get('input');
    const did: string[] = [];
    let level = 3;
    const item = (id: string, extra: Partial<MenuItem> = {}): MenuItem => ({ id, label: id, onFocus: () => did.push(`focus ${id}`), onSelect: () => did.push(`select ${id}`), ...extra });
    ui.open({
      id: 'test', title: 'Teste', onClose: () => did.push('closed'),
      items: [item('a'), item('b', { disabled: () => true }), item('c', { value: () => String(level), onAdjust: (d) => { level += d; } })],
    });
    expect(ui.menuOpen).toBe(true);
    expect(input.context).toBe('menu');
    game.advance(2 / 60);
    tap(game, 'down');
    tap(game, 'right');
    tap(game, 'right');
    tap(game, 'left');
    expect(level).toBe(4);
    tap(game, 'confirm');
    tap(game, 'down');
    tap(game, 'back');
    expect(did).toEqual(['focus a', 'focus c', 'select c', 'focus a', 'closed']);
    expect(ui.menuOpen).toBe(false);
    expect(input.context).toBe('foot');
    game.dispose();
  });

  it('asks before acting and answers only once', async () => {
    const game = await start(), ui = game.get('ui');
    const did: string[] = [];
    ui.confirm('Apagar?', () => did.push('yes'), () => did.push('no'));
    game.advance(2 / 60);
    tap(game, 'confirm');
    expect(did).toEqual(['no']);
    ui.confirm('Apagar?', () => did.push('yes'), () => did.push('no'));
    game.advance(2 / 60);
    tap(game, 'left');
    tap(game, 'confirm');
    expect(did).toEqual(['no', 'yes']);
    expect(ui.menuOpen).toBe(false);
    game.dispose();
  });

  it('pauses with the pause button and resumes with back', async () => {
    const game = await start(), ui = game.get('ui');
    escape(game);
    expect(game.flow.state).toBe('paused');
    expect(ui.menuOpen).toBe(true);
    const tick = game.clock.tick;
    game.advance(1);
    expect(game.clock.tick).toBe(tick);
    // Resume, map, settings: there is no map here, so it is skipped.
    tap(game, 'down');
    tap(game, 'confirm');
    expect(ui.log.at(-1)).toEqual({ kind: 'menu', text: 'Ajustes' });
    escape(game);
    expect(game.flow.state).toBe('paused');
    escape(game);
    expect(ui.menuOpen).toBe(false);
    expect(game.flow.state).toBe('playing');
    expect(game.errors).toEqual([]);
    game.dispose();
  });

  it('changes settings from the pause menu', async () => {
    const game = await start();
    tap(game, 'pause');
    tap(game, 'down');
    tap(game, 'confirm');
    // Language is the first setting.
    tap(game, 'right');
    expect(game.get('settings').data.lang).toBe('en');
    tap(game, 'right');
    expect(game.get('settings').data.lang).toBe('pt');
    // The pause button leaves the whole stack at once.
    tap(game, 'pause');
    expect(game.flow.state).toBe('playing');
    game.dispose();
  });
});
