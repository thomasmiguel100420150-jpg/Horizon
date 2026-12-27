import * as THREE from 'three';
import type { Sandbox } from './types';

/**
 * Light study (?sandbox=w6&q=high): white walls, the district colours, a car shape, glossy and matte spheres,
 * a street with sand and sea. Look west for the sunset: --view 16,4.2,-9,-8,3,0,62
 */
const sandbox: Sandbox = {
  systems: ['render', 'sky'],
  setup(game) {
    const { scene } = game;
    const box = (w: number, h: number, d: number, color: number, x: number, z: number, y = 0, rough = 0.85, metal = 0): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
      mesh.position.set(x, y + h / 2, z);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    };
    const flat = (w: number, d: number, color: number, x: number, z: number, y: number, rough = 0.95): void => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color, roughness: rough }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      scene.add(mesh);
    };
    flat(600, 600, 0xb8a98c, 0, -270, 0);                 // city ground
    flat(600, 9, 0x4a4a50, 0, 1, 0.01);                   // street
    flat(600, 3, 0xd8d0c0, 0, -5, 0.02);                  // pavement
    flat(600, 18, 0xe6cf9a, 0, 39, 0);                    // sand
    flat(2400, 1200, 0x2a9aa0, 0, 648, -0.02, 0.12);      // sea
    flat(600, 24, 0xb8a98c, 0, 18, 0);

    // White colonial fronts and the district colours.
    box(9, 9, 6, 0xf3ead7, -12, -11);
    box(7, 6.5, 6, 0xd9a441, -3, -11);
    box(6, 8, 6, 0xd98c7a, 4.5, -11);
    box(8, 5, 6, 0x4fb3a5, 12.5, -11);
    box(10, 22, 10, 0x38505c, -30, -26, 0, 0.25, 0.4);    // smoked glass tower
    box(8, 14, 8, 0xa39c90, -52, -4);
    box(6, 4, 4, 0xf7f4ee, -13, 11);                      // white kiosk, to check for clipping
    box(6.6, 0.4, 4.6, 0xd8382b, -13, 11, 4);
    box(3, 3, 3, 0x2f6f9f, -22, 9);
    for (let i = 0; i < 6; i++) box(0.22, 4.5, 0.22, 0x6b4a32, 6 - i * 6, 7.5);

    // A car-like shape: glossy paint, dark glass, wheels.
    const car = new THREE.Group();
    const part = (w: number, h: number, d: number, x: number, y: number, color: number, rough: number, metal: number): void => {
      const mesh = box(w, h, d, color, x, 0, y, rough, metal);
      car.add(mesh);
    };
    part(4.2, 0.7, 1.8, 0, 0.35, 0xc8402e, 0.22, 0.35);
    part(2.2, 0.65, 1.66, -0.25, 1.05, 0x223040, 0.08, 0.6);
    part(2.3, 0.08, 1.74, -0.25, 1.7, 0xc8402e, 0.22, 0.35);
    const wheel = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.9 });
    for (const [x, z] of [[-1.35, 0.95], [1.35, 0.95], [-1.35, -0.95], [1.35, -0.95]]) {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 20), wheel);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(x, 0.38, z);
      mesh.castShadow = true;
      car.add(mesh);
    }
    car.position.set(1, 0, 1);
    car.rotation.y = 0.25;
    scene.add(car);

    const ball = (color: number, rough: number, metal: number, x: number, z: number): void => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.8, 32, 20), new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
      mesh.position.set(x, 0.8, z);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    };
    ball(0xffffff, 0.05, 1, 7, -2.5);
    ball(0xffffff, 0.95, 0, 9.2, -1.2);
  },
};
export default sandbox;
