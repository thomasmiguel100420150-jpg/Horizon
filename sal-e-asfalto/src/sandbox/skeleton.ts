import * as THREE from 'three';
import type { Sandbox } from './types';
import { Groups } from '../contracts';

/** Proof that the pipeline works: boxes fall on the flat world. */
const sandbox: Sandbox = {
  systems: ['render'],
  setup(game) {
    game.scene.background = new THREE.Color(0x9fd3e8);
    game.scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x8a7a60, 1.2));
    const sun = new THREE.DirectionalLight(0xfff0d8, 3);
    sun.position.set(12, 20, 8); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15 }); sun.shadow.mapSize.set(1024, 1024);
    game.scene.add(sun);
    const { R, world } = game.physics;
    for (let i = 0; i < 30; i++) {
      const b = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(Math.sin(i) * 1.5, 1 + i * 1.1, Math.cos(i * 2) * 1.5));
      world.createCollider(R.ColliderDesc.cuboid(0.5, 0.5, 0.5).setCollisionGroups(Groups.PROP), b);
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(i / 30, 0.7, 0.5) }));
      m.castShadow = m.receiveShadow = true;
      game.scene.add(m); game.physics.bind(b, m);
    }
  },
};
export default sandbox;
