import * as THREE from 'three';
import { Groups } from '../contracts';
import type { Sandbox } from './types';

/**
 * Controls and camera playground (?sandbox=w4): the two protagonists, two parked cars, a wall to push the
 * camera against and a row of posts it should look straight past.
 */
const sandbox: Sandbox = {
  systems: ['render', 'sky', 'input', 'camera', 'player', 'characters', 'vehicles'],
  setup(game) {
    const player = game.get('player'), vehicles = game.get('vehicles');
    const x = 4, z = 20, y = game.get('world').surfaceHeight(x, 2, z);
    player.teleport({ x, y, z }, 0);
    vehicles.spawn('gaivota', { pos: { x: x - 3, y: y + 0.6, z: z + 3 }, heading: 0, persistent: true });
    vehicles.spawn('tucunare', { pos: { x: x + 4, y: y + 0.6, z: z + 10 }, heading: Math.PI / 2, persistent: true });

    const paint = new THREE.MeshStandardMaterial({ color: 0xd97b5a });
    const block = (dx: number, dz: number, width: number, height: number, depth: number, groups?: number): void => {
      const centre = { x: x + dx, y: y + height / 2, z: z + dz };
      game.physics.addBox(centre, { x: width / 2, y: height / 2, z: depth / 2 }, undefined, groups ? { groups } : undefined);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), paint);
      mesh.position.set(centre.x, centre.y, centre.z);
      mesh.castShadow = mesh.receiveShadow = true;
      game.scene.add(mesh);
    };
    block(8, 0, 0.6, 3, 10);
    for (let i = 0; i < 8; i++) block(3, i * 1.2 - 5, 0.12, 1.1, 0.12, Groups.THIN);
  },
};
export default sandbox;
