import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import type { Game } from '../../core/game';

const city = async () => {
  const game = await createTestGame({ only: ['police', 'heat', 'combat', 'characters', 'vehicles', 'npcs', 'player', 'input', 'camera'] });
  const heat = game.get('heat'), player = game.get('player'), input = game.get('input');
  player.teleport({ x: 0, y: 0, z: 60 }, 0);
  game.advance(0.5);
  let busted = 0;
  game.events.on('player:busted', () => busted++);
  const patrols = () => game.get('vehicles').list().filter((v) => v.spec.id === 'viatura');
  const officers = () => game.get('characters').list().filter((c) => c.faction === 'police' && c.alive);
  return { game, heat, player, input, patrols, officers, busts: () => busted };
};

const drive = (game: Game, at: { x: number; z: number }, heading: number): void => {
  const car = game.get('vehicles').spawn('gaivota', { pos: { x: at.x, y: 0.1, z: at.z }, heading });
  const player = game.get('player');
  player.teleport({ x: at.x + 2, y: 0, z: at.z }, heading);
  player.character.enter(car, 0, { instant: true });
};

const nearest = (from: { x: number; z: number }, list: ReadonlyArray<{ position: { x: number; z: number } }>): number =>
  Math.min(Infinity, ...list.map((e) => Math.hypot(e.position.x - from.x, e.position.z - from.z)));

const sane = (game: Game): boolean =>
  [...game.get('characters').list(), ...game.get('vehicles').list()].every((e) => [e.position.x, e.position.y, e.position.z].every(Number.isFinite));

describe('police', () => {
  it('a patrol comes and arrests someone who stands still', async () => {
    const { game, heat, player, patrols, officers, busts } = await city();
    heat.set(1);
    let arrived = 0, t = 0;
    for (; t < 60 && !busts(); t++) {
      game.advance(1);
      if (!arrived && nearest(player.position, officers()) < 25) arrived = t;
    }
    expect(arrived).toBeGreaterThan(0);
    expect(busts()).toBe(1);
    expect(heat.level).toBe(0);
    game.advance(60);
    expect(patrols()).toHaveLength(0);
    expect(officers()).toHaveLength(0);
    expect(game.errors).toEqual([]);
  });

  it('is easy to lose at level 1 in a car', async () => {
    const { game, heat, input, busts } = await city();
    drive(game, { x: -2, z: 200 }, Math.PI);
    heat.set(1);
    input.fake({ axes: { throttle: 1 } });
    let t = 0;
    for (; t < 90 && heat.level; t++) game.advance(1);
    expect(heat.level).toBe(0);
    expect(busts()).toBe(0);
    expect(game.errors).toEqual([]);
  });

  it('keeps a three minute chase sane, with a roadblock at level 4', async () => {
    const { game, heat, player, input, patrols, officers, busts } = await city();
    drive(game, { x: -2, z: 60 }, Math.PI);
    let blocked = 0, close = 0, most = 0;
    for (let t = 0; t < 180; t++) {
      if (game.flow.state === 'playing') {
        // Arrested: take another car and carry on.
        if (!player.vehicle) drive(game, { x: -2, z: 60 }, Math.PI);
        if (heat.level < 4) heat.set(4);
      }
      // Laps of the block, stopping now and then so that they can catch up.
      const slow = (player.vehicle?.speed ?? 0) < 16;
      input.fake(t % 30 < 22 ? { axes: { throttle: slow ? 0.7 : 0, steer: 0.35 } } : { down: ['handbrake'] });
      game.advance(1);
      expect(sane(game)).toBe(true);
      most = Math.max(most, patrols().length);
      if (patrols().some((v) => v.controls.handbrake === 1)) blocked++;
      if (nearest(player.position, patrols()) < 20) close++;
    }
    expect(blocked).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(20);
    expect(most).toBeLessThanOrEqual(8);
    expect(game.errors).toEqual([]);
  }, 180_000);
});
