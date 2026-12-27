import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import { fakes } from '../player/testkit';

describe('interact', () => {
  it('offers what is in front, honours hold times and lets go when removed', async () => {
    const game = await createTestGame({ only: ['player', 'input', 'interact'], extra: fakes().systems });
    const interact = game.get('interact'), input = game.get('input'), player = game.get('player');
    game.advance(0.3);
    const used: string[] = [];
    const p = player.position, h = player.character.heading;
    const thing = (id: string, ahead: number, more: { hold?: number; priority?: number } = {}) => interact.add({
      id, at: { x: p.x + Math.sin(h) * ahead, y: p.y, z: p.z + Math.cos(h) * ahead }, radius: 2,
      label: { pt: id, en: id }, onUse: () => used.push(id), ...more,
    });
    thing('behind', -1);
    thing('front', 1);
    game.advance(0.1);
    expect(interact.current?.id).toBe('front');
    input.fake({ down: ['interact'] });
    game.advance(0.2);
    input.fake(null);
    game.advance(0.1);
    expect(used).toEqual(['front']);

    const remove = thing('crank', -0.5, { hold: 1, priority: 1 });
    input.fake({ down: ['interact'] });
    game.advance(0.6);
    expect(used).toEqual(['front']);
    game.advance(2);
    expect(used).toEqual(['front', 'crank']);
    remove();
    game.advance(0.2);
    expect(interact.current?.id).toBe('front');
    // The finger that held the crank does not also press what comes next.
    expect(used).toEqual(['front', 'crank']);
  });
});
