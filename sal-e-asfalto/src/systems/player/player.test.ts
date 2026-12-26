import { describe, expect, it } from 'vitest';
import type { ActionId } from '../../contracts';
import { createTestGame } from '../../core/testing';
import { fakes } from './testkit';

const setup = async () => {
  const kit = fakes();
  const game = await createTestGame({ only: ['player', 'input', 'camera'], extra: kit.systems });
  const player = game.get('player'), input = game.get('input'), camera = game.get('camera');
  game.advance(0.3);
  const press = (id: ActionId): void => { input.fake({ down: [id] }); game.advance(0.05); input.fake(null); game.advance(0.05); };
  return { game, kit, player, input, camera, press };
};

describe('player', () => {
  it('walks relative to the camera', async () => {
    const { game, player, input, camera } = await setup();
    camera.yaw = Math.PI / 2;
    const from = player.position.clone();
    input.fake({ axes: { move_y: 1 } });
    game.advance(1);
    expect(player.position.x - from.x).toBeGreaterThan(3);
    expect(Math.abs(player.position.z - from.z)).toBeLessThan(0.3);
    camera.yaw = Math.PI;
    const north = player.position.clone();
    input.fake({ axes: { move_x: 1 } });
    game.advance(1);
    // Right of north is east.
    expect(player.position.x - north.x).toBeGreaterThan(3);
    expect(game.errors).toEqual([]);
  });

  it('switches between the two on foot, and the other follows', async () => {
    const { game, player, input, camera, press } = await setup();
    expect(player.character.archetype).toBe('lucia');
    press('special');
    expect(player.character.archetype).toBe('jason');
    game.advance(1);
    press('special');
    expect(player.character.archetype).toBe('lucia');
    const mate = game.get('characters').list().find((c) => c !== player.character)!;
    camera.yaw = 0;
    input.fake({ axes: { move_y: 1 }, down: ['sprint'] });
    game.advance(3);
    input.fake(null);
    game.advance(3);
    expect(player.position.distanceTo(mate.position)).toBeLessThan(3.5);
    expect(mate.intent.moveX).toBe(0);
    expect(mate.intent.moveZ).toBe(0);
  });

  it('enters a car with the partner, drives it and gets out', async () => {
    const { game, kit, player, input, press } = await setup();
    const mate = game.get('characters').list().find((c) => c !== player.character)!;
    const car = kit.addCar({ x: player.position.x + 2.4, y: player.position.y, z: player.position.z }, 0);
    press('enter');
    expect(player.vehicle).toBe(car);
    expect(player.lastVehicle).toBe(car);
    game.advance(0.5);
    expect(mate.vehicle).toBe(car);
    expect(input.context).toBe('vehicle');
    press('special');
    expect(player.character.archetype).toBe('lucia');
    const from = car.position.clone();
    input.fake({ axes: { throttle: 1, steer: 1 } });
    game.advance(2.5);
    expect(car.controls.steer).toBeGreaterThan(0.5);
    expect(car.position.distanceTo(from)).toBeGreaterThan(10);
    input.fake(null);
    press('enter');
    expect(player.vehicle).toBeNull();
    game.advance(0.3);
    expect(mate.vehicle).toBeNull();
    expect(input.context).toBe('foot');
  });

  it('stays blocked until every reason is given back', async () => {
    const { game, player, input } = await setup();
    player.block('cena');
    player.block('loja');
    input.fake({ axes: { move_y: 1 } });
    const from = player.position.clone();
    game.advance(0.5);
    player.unblock('cena');
    game.advance(0.5);
    expect(player.controllable).toBe(false);
    expect(player.position.distanceTo(from)).toBeLessThan(0.01);
    player.unblock('loja');
    game.advance(0.5);
    expect(player.position.distanceTo(from)).toBeGreaterThan(1);
  });

  it('wakes up at the hospital after being knocked out', async () => {
    const { game, player } = await setup();
    const seen: string[] = [];
    game.events.on('player:down', () => seen.push('down'));
    game.events.on('player:respawned', ({ kind }) => seen.push(kind));
    player.character.applyDamage({ amount: 500, kind: 'script' });
    game.advance(0.5);
    expect(game.flow.state).toBe('down');
    expect(player.controllable).toBe(false);
    game.advance(4);
    const hospital = game.get('world').poi('hospital').pos;
    expect(seen).toEqual(['down', 'hospital']);
    expect(game.flow.state).toBe('playing');
    expect(player.character.alive).toBe(true);
    expect(Math.hypot(player.position.x - hospital.x, player.position.z - hospital.z)).toBeLessThan(1);
    expect(player.controllable).toBe(true);
    const mate = game.get('characters').list().find((c) => c !== player.character)!;
    expect(mate.position.distanceTo(player.position)).toBeLessThan(4);
  });

  it('leaves an arrest to a mission that moves the player first', async () => {
    const { game, player } = await setup();
    game.events.emit('player:busted', {});
    game.advance(1);
    expect(game.flow.state).toBe('busted');
    player.teleport({ x: 30, y: 0, z: 30 }, 0);
    game.advance(4);
    expect(game.flow.state).toBe('playing');
    expect(player.controllable).toBe(true);
    expect(Math.hypot(player.position.x - 30, player.position.z - 30)).toBeLessThan(1);
  });
});
