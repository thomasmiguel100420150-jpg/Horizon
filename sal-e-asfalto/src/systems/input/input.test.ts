import { describe, expect, it } from 'vitest';
import { ORDER, type GameSystem } from '../../contracts';
import { createTestGame } from '../../core/testing';
import { Keyboard } from './keyboard';
import { Actions } from './state';

const key = (target: EventTarget, type: 'keydown' | 'keyup', code: string): void => {
  target.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { code }));
};

describe('input', () => {
  it('hands every tap to exactly one fixed step, however fast or slow the frames are', async () => {
    let seen = 0;
    const probe: GameSystem = { id: 'probe', order: ORDER.PLAYER, fixedUpdate: (ctx) => { if (ctx.get('input').pressed('jump')) seen++; } };
    const game = await createTestGame({ only: ['input'], extra: [probe] });
    const input = game.get('input');
    const tap = (): void => { input.fake({ down: ['jump'] }); input.fake(null); };
    tap();
    game.frame(0.1);
    expect(seen).toBe(1);
    tap();
    // Too short to hold a step: the tap waits for the one that follows.
    for (let i = 0; i < 5; i++) game.frame(1 / 240);
    expect(seen).toBe(2);
  });

  it('keeps an action down while any of its keys is, and lets everything go on blur', () => {
    const actions = new Actions(), target = new EventTarget();
    const keyboard = new Keyboard(target, { actions, context: () => 'foot', used: () => {} });
    key(target, 'keydown', 'Enter');
    key(target, 'keydown', 'Space');
    key(target, 'keyup', 'Enter');
    expect(actions.down('confirm')).toBe(true);
    actions.beginStep();
    expect(actions.pressed('confirm')).toBe(true);
    keyboard.reset();
    actions.beginStep();
    expect(actions.down('confirm')).toBe(false);
    expect(actions.released('confirm')).toBe(true);
    expect(keyboard.held.size).toBe(0);
    keyboard.dispose();
  });
});
