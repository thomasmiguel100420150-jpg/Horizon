import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import type { Faction } from '../../contracts';

const city = async () => {
  const game = await createTestGame({ only: ['heat', 'characters', 'combat', 'player', 'input', 'camera'] });
  const heat = game.get('heat'), player = game.get('player'), characters = game.get('characters');
  player.teleport({ x: 0, y: 0, z: 60 }, 0);
  game.advance(0.5);
  const person = (x: number, z: number, faction: Faction = 'civilian') => characters.spawn({ pos: { x, y: 0, z }, faction });
  return { game, heat, player, person };
};

describe('heat', () => {
  it('goes unnoticed with nobody about', async () => {
    const { game, heat, player } = await city();
    heat.crime('assault', player.position);
    game.advance(5);
    expect(heat.level).toBe(0);
  });

  it('rises when a civilian reports it, unless they are knocked out first', async () => {
    const { game, heat, player, person } = await city();
    const witness = person(0, 66);
    game.advance(0.2);
    heat.crime('assault', player.position);
    expect(heat.level).toBe(0);
    game.advance(4);
    expect(heat.level).toBe(1);

    heat.clear();
    game.advance(2);
    heat.crime('assault', player.position);
    witness.applyDamage({ amount: 1000, kind: 'script' });
    game.advance(4);
    expect(heat.level).toBe(0);
    expect(game.errors).toEqual([]);
  });

  it('a punch thrown in front of a passer-by counts', async () => {
    const { game, heat, player, person } = await city();
    person(player.position.x, player.position.z + 1.1);
    game.advance(0.2);
    const input = game.get('input');
    input.fake({ down: ['melee'] });
    game.advance(0.3);
    input.fake(null);
    game.advance(4);
    expect(heat.level).toBe(1);
  });

  it('cools out of sight, but not while an officer is looking', async () => {
    const { game, heat, player, person } = await city();
    const officer = person(0, 72, 'police');
    game.advance(0.2);
    heat.set(1);
    game.advance(30);
    expect(heat.seen).toBe(true);
    expect(heat.level).toBe(1);

    officer.teleport({ x: 0, y: 0, z: -200 });
    game.advance(6);
    expect(heat.seen).toBe(false);
    expect(heat.cooling).toBeGreaterThan(0.2);
    expect(heat.level).toBe(1);
    player.teleport({ x: 0, y: 0, z: 200 }, 0);
    game.advance(8);
    expect(heat.level).toBe(0);
    expect(heat.lastKnown).toBeNull();
  });

  it('forces the law on serious crimes, stays when pinned and clears on arrest', async () => {
    const { game, heat, player } = await city();
    heat.crime('kill_police', player.position, { certain: true });
    expect(heat.level).toBe(3);
    heat.lock(2);
    game.advance(60);
    expect(heat.level).toBe(2);
    game.events.emit('player:busted', {});
    expect(heat.level).toBe(0);
  });
});
