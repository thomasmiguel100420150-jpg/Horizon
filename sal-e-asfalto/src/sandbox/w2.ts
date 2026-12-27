import * as THREE from 'three';
import '../content/vehicle-specs';
import vehicles from '../systems/vehicles';
import type { Sandbox } from './types';

/** The four everyday cars side by side. `?sandbox=w2&drive=1` also sets them rolling. */
const sandbox: Sandbox = {
  systems: ['render'],
  async setup(game, params) {
    // Loaded by hand: a dev server started before this system existed does not list it yet.
    if (!game.tryGet('vehicles')) {
      await vehicles.init?.(game);
      game.systems.push(vehicles);
    }
    const cars = game.get('vehicles');
    for (const v of [...cars.list()]) v.dispose();
    if (!game.tryGet('time')) {
      game.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.visible = false; });
      const sun = new THREE.DirectionalLight(0xffedd0, 2.8);
      sun.position.set(-9, 14, 8);
      sun.castShadow = true;
      Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.bias = -0.0004;
      game.scene.add(sun, new THREE.HemisphereLight(0xbfe0ff, 0x8d7658, 1.15));
      game.scene.background = new THREE.Color(0x9fd3e8);
    }
    const line: [string, number, number, number, number][] = [
      ['marreco', -4.5, 1.4, 0.65, 0xe8503a],
      ['gaivota', -1.6, -1.6, Math.PI - 0.7, 0x2b4a6f],
      ['tucunare', 1.5, 1.6, -0.6, 0xf2b632],
      ['jumento', 4.9, -0.9, -1.2, 0x5d7a46],
    ];
    const [marreco, gaivota, tucunare, jumento] = line.map(([id, x, z, heading, paint]) =>
      cars.spawn(id, { pos: { x, y: 0, z }, heading, paint, role: 'mission', speed: params.has('drive') ? 8 : 0 }));
    marreco.lights = 'on';
    gaivota.controls.brake = 1;
    tucunare.lights = 'on';
    tucunare.controls.steer = -0.8;
    jumento.controls.handbrake = 1;
    if (params.has('drive')) for (const v of [marreco, tucunare]) v.controls.throttle = 0.6;
  },
};
export default sandbox;
