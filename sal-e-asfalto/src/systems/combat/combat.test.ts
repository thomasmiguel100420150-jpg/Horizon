import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import type { Character, Faction } from '../../contracts';

const arena = async (extra: string[] = []) => {
  const game = await createTestGame({ only: ['characters', 'combat', ...extra] });
  const combat = game.get('combat'), characters = game.get('characters');
  const person = (x: number, z: number, faction: Faction = 'civilian', heading = 0): Character =>
    characters.spawn({ pos: { x, y: 0, z }, heading, faction });
  game.advance(0.3);
  return { game, combat, person };
};

const shootAt = (c: Character, t: Character): void => {
  const dx = t.position.x - c.position.x, dz = t.position.z - c.position.z, d = Math.hypot(dx, dz);
  Object.assign(c.intent, { lookX: dx / d, lookY: -0.15, lookZ: dz / d, aim: true, fire: true });
};

describe('combat', () => {
  it('three punches in a row end with the other one on the floor', async () => {
    const { game, person } = await arena();
    const a = person(0, 0), b = person(0, 1.1, 'civilian', Math.PI);
    const after: number[] = [];
    for (let n = 0; n < 3; n++) {
      a.intent.melee = true;
      game.advance(0.45);
      after.push(b.health);
    }
    expect(after[0]).toBeLessThan(100);
    expect(after[1]).toBeLessThan(after[0]);
    expect(after[1] - after[2]).toBeGreaterThan(after[0] - after[1]);
    expect(['ragdoll', 'getup']).toContain(b.state);
    expect(game.errors).toEqual([]);
  });

  it('a salt pistol spends a round, hurts, and reloads', async () => {
    const { game, combat, person } = await arena();
    const a = person(0, 0), b = person(0, 3);
    a.weapon = 'pistol';
    let heard = 0;
    game.events.on('combat:shot', ({ noise }) => { heard = noise; });
    game.advance(0.1);
    shootAt(a, b);
    game.advance(0.1);
    expect(a.ammo.get('pistol')?.mag).toBe(combat.weapons.get('pistol').mag - 1);
    expect(b.health).toBeLessThan(100);
    expect(heard).toBeGreaterThan(0);
    Object.assign(a.intent, { aim: false, fire: false, reload: true });
    game.advance(2);
    expect(a.ammo.get('pistol')?.mag).toBe(combat.weapons.get('pistol').mag);
    expect(game.errors).toEqual([]);
  });

  it('an explosion hurts less the farther away', async () => {
    const { game, combat, person } = await arena();
    const close = person(1.5, 0), far = person(5, 0);
    game.advance(0.1);
    combat.explode({ x: 0, y: 0.2, z: 0 }, { radius: 8, damage: 80 });
    game.advance(0.1);
    expect(close.health).toBeLessThan(far.health);
    expect(far.health).toBeLessThan(100);
  });

  it('switches weapons and helps a thumb aim at an enemy', async () => {
    const { game, person } = await arena(['player', 'input', 'camera', 'npcs']);
    const player = game.get('player'), input = game.get('input'), camera = game.get('camera');
    const me = player.character;
    player.teleport({ x: 0, y: 0, z: 40 }, 0);
    me.give('pistol');
    me.weapon = 'fists';
    game.advance(0.5);
    input.fake({ down: ['weapon_next'] });
    game.advance(0.05);
    input.fake(null);
    expect(me.weapon).toBe('pistol');
    // Off to one side of where the camera looks: only aim help can land this.
    const thumbs = (): void => { (input as unknown as { device: 'touch' }).device = 'touch'; };
    thumbs();
    const yaw = camera.yaw;
    const enemy = person(me.position.x + Math.sin(yaw + 0.3) * 8, me.position.z + Math.cos(yaw + 0.3) * 8, 'crabs');
    game.advance(0.3);
    input.fake({ down: ['fire'] });
    thumbs();
    game.advance(0.5);
    input.fake(null);
    expect(enemy.health).toBeLessThan(100);
    expect(game.errors).toEqual([]);
  });
});
