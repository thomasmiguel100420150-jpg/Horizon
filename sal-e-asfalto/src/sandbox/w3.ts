/**
 * People on the flat world: walking, jogging, sprinting, vaulting, climbing, gesturing, getting into a car and being
 * run over by one. `?sandbox=w3`
 */
import * as THREE from 'three';
import { ORDER, type Character, type CharacterAppearance, type GameSystem, type GestureId, type Vehicle } from '../contracts';
import type { Game } from '../core/game';
import type { Sandbox } from './types';

const LUCIA: Partial<CharacterAppearance> = {
  height: 1.68, build: 0.3, curve: 0.6, skin: 0xa06a45, hair: { style: 'ponytail', color: 0x17100d },
  top: { style: 'jacket', color: 0xf2b632, accent: 0x14202b }, bottom: { style: 'cargo', color: 0x4d5a3c }, shoes: 0xf4f1e8,
};
const JASON: Partial<CharacterAppearance> = {
  height: 1.82, build: 0.5, curve: 0.1, skin: 0x5e3b27, hair: { style: 'buzz', color: 0x120d0b }, beard: true,
  top: { style: 'shirt', color: 0x1f8a7d, accent: 0xf4ead2 }, bottom: { style: 'shorts', color: 0xcbab72 }, shoes: 0x6b4a30,
};
const GESTURES: GestureId[] = ['wave', 'dance', 'phone', 'sit', 'handsup', 'dance2', 'smokebreak', 'cower'];

/** A solid box that can be seen. */
const solid = (game: Game, x: number, z: number, w: number, h: number, d: number, color: number): void => {
  game.physics.addBox({ x, y: h / 2, z }, { x: w / 2, y: h / 2, z: d / 2 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = mesh.receiveShadow = true;
  game.scene.add(mesh);
};

const stage = (game: Game): void => {
  if (!game.tryGet('time')) {
    game.scene.traverse((o) => { if ((o as THREE.Light).isLight) o.visible = false; });
    const sun = new THREE.DirectionalLight(0xffedd0, 2.6);
    sun.position.set(-7, 14, 10);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    game.scene.add(sun, new THREE.HemisphereLight(0xbfe0ff, 0x8d7658, 1.2));
    game.scene.background = new THREE.Color(0x9fd3e8);
  }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: 0xcdbb98, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const grid = new THREE.GridHelper(120, 120, 0xb4a27f, 0xbfad8a);
  grid.position.y = 0.002;
  game.scene.add(ground, grid);
  solid(game, -2.5, -4.5, 3, 1, 0.3, 0xd8382b);
  solid(game, 3, -5.5, 3, 2.2, 2.4, 0x1f8a7d);
  solid(game, 7, -3, 1.6, 0.3, 1.6, 0xf2b632);
};

const sandbox: Sandbox = {
  systems: ['render', 'characters', 'characters-speech', 'vehicles'],
  setup(game) {
    stage(game);
    const cars = game.get('vehicles'), people = game.get('characters');
    for (const v of [...cars.list()]) v.dispose();
    const spawn = (x: number, z: number, heading = 0, appearance?: Partial<CharacterAppearance>): Character =>
      people.spawn({ pos: { x, y: 0, z }, heading, appearance, persistent: true });
    const car = (x: number, z: number, heading: number, paint: number): Vehicle =>
      cars.spawn('marreco', { pos: { x, y: 0, z }, heading, paint, role: 'mission' });

    const steps: ((t: number) => void)[] = [];
    // Three gaits crossing the front of the stage.
    [LUCIA, JASON, undefined].forEach((look, pace) => {
      const c = spawn(-7 + pace * 2.5, 3.6 - pace * 1.2, Math.PI / 2, look);
      steps.push(() => {
        if (c.position.x > 7.5) c.teleport({ x: -7.5, y: 0, z: c.position.z }, Math.PI / 2);
        c.intent.moveX = 1;
        c.intent.pace = pace as 0 | 1 | 2;
      });
    });
    // One vaults the low wall, one climbs the block; both start over every few seconds.
    for (const [x, jumpAt, restart] of [[-2.5, -3.6, 4], [3, -3.6, 5]]) {
      const c = spawn(x, -1.2, Math.PI);
      let next = 0, jumped = false;
      steps.push((t) => {
        if (t > next) {
          next = t + restart;
          jumped = false;
          c.teleport({ x, y: 0, z: -1.2 }, Math.PI);
        }
        const over = c.position.z < jumpAt - 1.6;
        c.intent.moveZ = over ? 0 : -1;
        if (!jumped && c.position.z < jumpAt) jumped = c.intent.jump = true;
      });
    }
    // Gestures along the back.
    GESTURES.forEach((g, i) => {
      const c = spawn(-8.4 + i * 1.25 + (i > 5 ? 5.6 : 0), i > 3 ? -1.6 : -2.2, 0);
      c.playGesture(g);
    });
    // Someone steps into the road again and again.
    const victim = spawn(8.5, 0, -Math.PI / 2);
    const bumper = car(-30, 0, Math.PI / 2, 0xf2b632);
    let launch = 0.4;
    steps.push((t) => {
      bumper.controls.handbrake = victim.state === 'ragdoll' ? 1 : 0;
      if (t < launch) return;
      launch = t + 8;
      bumper.setPose({ x: -1.5, y: 0, z: 0 }, Math.PI / 2);
      bumper.body.setLinvel({ x: 9, y: 0, z: 0 }, true);
      victim.revive();
      victim.teleport({ x: 8.5, y: 0, z: 0 }, -Math.PI / 2);
    });
    // A driver and a passenger in a parked car.
    const taxi = car(-7.5, -5, 0.5, 0x2b4a6f);
    const driver = spawn(-5.5, -4), rider = spawn(-9.5, -4);
    steps.push((t) => {
      if (t > 0.3 && !driver.vehicle && driver.state === 'ground') driver.enter(taxi, 0);
      if (t > 0.3 && !rider.vehicle && rider.state === 'ground') rider.enter(taxi, 1);
    });
    spawn(1.2, 4.6, 0.2).say({ pt: 'Ó o caranguejo!', en: 'Mind the crab!' }, 600);

    const script: GameSystem = {
      id: 'w3-script',
      order: ORDER.PLAYER,
      fixedUpdate: (ctx) => { for (const step of steps) step(ctx.clock.time); },
    };
    game.systems.unshift(script);
  },
};
export default sandbox;
