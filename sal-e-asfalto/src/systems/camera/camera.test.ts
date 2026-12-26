import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Groups } from '../../contracts';
import { createTestGame } from '../../core/testing';
import { fakes } from '../player/testkit';

const setup = async () => {
  const kit = fakes();
  const game = await createTestGame({ only: ['player', 'input', 'camera'], extra: kit.systems });
  const player = game.get('player'), input = game.get('input'), camera = game.get('camera');
  camera.yaw = 0;
  game.advance(1);
  return { game, kit, player, input, camera };
};

/** Walks a curve for two seconds, then drives for three, at the given frame rate. */
const session = async (hz: number) => {
  const { game, kit, player, input, camera } = await setup();
  const run = (seconds: number): void => { for (let i = 0; i < seconds * hz; i++) game.frame(1 / hz); };
  input.fake({ axes: { move_y: 1, move_x: 0.4 } });
  run(2);
  const onFoot = camera.position.clone();
  input.fake(null);
  kit.addCar({ x: player.position.x + 2.4, y: player.position.y, z: player.position.z });
  input.fake({ down: ['enter'] });
  run(0.2);
  input.fake({ axes: { throttle: 1, steer: 0.5 } });
  run(3);
  expect(player.vehicle).not.toBeNull();
  return { onFoot, driving: camera.position.clone() };
};

describe('camera', () => {
  it('ends up in the same place at 30 and 144 Hz', async () => {
    const slow = await session(30), fast = await session(144);
    expect(slow.onFoot.distanceTo(fast.onFoot)).toBeLessThan(0.15);
    expect(slow.driving.distanceTo(fast.driving)).toBeLessThan(0.6);
  });

  it('never goes through the walls of a small room', async () => {
    const { game, player, camera } = await setup();
    const p = player.position.clone(), physics = game.get('physics');
    for (const [x, z, hx, hz] of [[0, -2, 2.2, 0.2], [0, 2, 2.2, 0.2], [-2, 0, 0.2, 2.2], [2, 0, 0.2, 2.2]]) {
      physics.addBox({ x: p.x + x, y: p.y + 2, z: p.z + z }, { x: hx, y: 2, z: hz });
    }
    for (let turn = 0; turn < 24; turn++) {
      camera.yaw = (turn / 24) * Math.PI * 2;
      game.advance(0.2);
      expect(Math.max(Math.abs(camera.position.x - p.x), Math.abs(camera.position.z - p.z))).toBeLessThan(1.7);
    }
  });

  it('looks past posts and railings, and cuts after a teleport', async () => {
    const { game, player, camera } = await setup();
    const p = player.position.clone();
    game.get('physics').addBox({ x: p.x, y: p.y + 2, z: p.z - 1.5 }, { x: 3, y: 2, z: 0.05 }, undefined, { groups: Groups.THIN });
    game.advance(0.5);
    expect(camera.position.distanceTo(p)).toBeGreaterThan(3.5);
    player.teleport(new THREE.Vector3(p.x + 200, p.y, p.z + 100), 0);
    game.advance(0.05);
    expect(camera.position.distanceTo(player.position)).toBeLessThan(6);
    expect(game.errors).toEqual([]);
  });
});
